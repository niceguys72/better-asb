// Run after building: node scripts/test-mining-browser.mjs
// Install Chromium first: cd vendor/yomitan && npx playwright install chromium
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'vendor/yomitan/package.json'));
const { chromium } = require('playwright');
const JSZip = require('jszip');
const extension = path.join(root, 'extension/.output/chrome-mv3');
fs.mkdirSync(path.join(root, '.cache'), { recursive: true });
const profileDir = fs.mkdtempSync(path.join(root, '.cache/browser-test-'));
const fields = ['Front', 'Back', 'Add Reverse', 'Sentence', 'Sentence No word', 'Reading', 'Kanji', 'Audio'];
const notes = [];
const availableModels = ['Test note type'];
let createdModel;
function respond(action, params = {}) {
    switch (action) {
        case 'version':
            return 6;
        case 'deckNames':
            return ['Test vocabulary', 'Another existing deck'];
        case 'modelNames':
            return availableModels;
        case 'createModel':
            createdModel = params;
            availableModels.push(params.modelName);
            return { name: params.modelName };
        case 'modelFieldNames':
            return fields;
        case 'canAddNotes':
            return params.notes.map(() => true);
        case 'canAddNotesWithErrorDetail':
            return params.notes.map(() => ({ canAdd: true }));
        case 'findNotes':
        case 'notesInfo':
        case 'findCards':
            return [];
        case 'addNote':
            notes.push(params.note);
            return 123456;
        case 'multi':
            return params.actions.map((item) => respond(item.action, item.params));
        case 'apiReflect':
            return { actions: ['canAddNotesWithErrorDetail'], scopes: [] };
        case 'storeMediaFile':
            return params.filename;
        default:
            return null;
    }
}
const server = http.createServer(async (request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (request.method === 'OPTIONS') {
        response.end();
        return;
    }
    if (request.method === 'GET') {
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.end(
            '<!doctype html><html><body><div class="asbplayer-subtitles" style="font-size:40px;margin:100px">今日は<span id="word">日本語</span>を勉強します。</div></body></html>'
        );
        return;
    }
    let body = '';
    for await (const chunk of request) body += chunk;
    const { action, params, version } = JSON.parse(body);
    response.setHeader('Content-Type', 'application/json');
    const result = respond(action, params);
    response.end(JSON.stringify(version < 5 ? result : { result, error: null }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let context;
try {
    context = await chromium.launchPersistentContext(profileDir, {
        headless: true,
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
            ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
            : { channel: 'chromium' }),
        args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
        viewport: { width: 1440, height: 1100 },
    });
    const errors = [];
    context.on('console', (message) => {
        if (message.type() === 'error') console.error('BROWSER:', message.text().slice(0, 1000));
    });
    context.on('page', (page) => page.on('pageerror', (error) => errors.push(error.message)));
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const id = new URL(worker.url()).host;
    // A real fresh installation must open the guided setup without the user finding a popup button.
    const welcomeDeadline = Date.now() + 10000;
    let welcome;
    while (!welcome && Date.now() < welcomeDeadline) {
        welcome = context.pages().find((p) => p.url().includes('/mining-setup.html?welcome=1'));
        if (!welcome) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(welcome, 'Fresh installation should open the setup walkthrough');
    await welcome.locator('#save:not([disabled])').waitFor({ state: 'attached' });
    assert.equal(await welcome.locator('#jimaku-section').isVisible(), true);
    assert.equal(await welcome.locator('#dictionary-section').isVisible(), false);
    await Promise.all([welcome.waitForEvent('close'), welcome.locator('#skip-setup').click()]);
    assert.equal(welcome.isClosed(), true, 'Skip setup should close the welcome tab');
    welcome = await context.newPage();
    await welcome.goto(`chrome-extension://${id}/mining-setup.html?welcome=1`);
    await welcome.locator('#save:not([disabled])').waitFor({ state: 'attached' });
    await welcome.evaluate(async () => {
        await chrome.storage.local.set({
            onlineSubtitleSourceConfig: {
                jimakuApiKey: '',
                jimakuSearchCategory: 'anime',
                jimakuRecentWorks: ['keep-this-choice'],
                jimakuShowMappings: { remembered: 1 },
                jimakuAutoLoad: true,
            },
        });
    });
    await welcome.locator('#jimaku-key').fill('test-key');
    await welcome.locator('#setup-next').click();
    await welcome.locator('#dictionary-section').waitFor();
    const jimaku = await welcome.evaluate(
        async () => (await chrome.storage.local.get('onlineSubtitleSourceConfig')).onlineSubtitleSourceConfig
    );
    assert.equal(jimaku.jimakuApiKey, 'test-key');
    assert.deepEqual(jimaku.jimakuRecentWorks, ['keep-this-choice']);
    assert.deepEqual(jimaku.jimakuShowMappings, { remembered: 1 });
    assert.match(await welcome.locator('#dictionaries').textContent(), /No dictionaries installed/);
    await welcome.locator('#skip-step').click();
    await welcome.locator('#anki-section').waitFor();
    assert.match(await welcome.locator('#anki-section').textContent(), /2055492159/);
    await welcome.locator('#anki-enabled').check();
    await welcome.locator('#skip-step').click();
    await welcome.locator('#lookup-section').waitFor();
    await welcome.getByText(/Dictionary status: No dictionaries installed/).waitFor();
    await Promise.all([welcome.waitForEvent('close'), welcome.locator('#setup-next').click()]);
    assert.equal(welcome.isClosed(), true, 'Finish should close the walkthrough');
    const page = await context.newPage();
    await page.goto(`chrome-extension://${id}/mining-setup.html`);
    await page.locator('#save:not([disabled])').waitFor();
    assert.equal(await page.locator('#anki-enabled').isChecked(), false, 'Skipping Anki leaves unsaved settings alone');
    assert.match(await page.locator('#status').textContent(), /ready/);
    assert.equal(await page.locator('#deck').inputValue(), 'PC: 語彙収集');
    assert.match(await page.locator('#preview').textContent(), /今日は\(日本語\)を勉強します/);
    await page.frameLocator('#card-front').getByText('今日は(日本語)を勉強します。').waitFor();
    await page.frameLocator('#card-back').getByText('Japanese (language)', { exact: true }).waitFor();
    if (process.env.SETUP_SCREENSHOT) {
        await page.locator('#card-front').scrollIntoViewIfNeeded();
        await page.locator('.card-faces').screenshot({ path: process.env.SETUP_SCREENSHOT });
    }
    const exported = process.env.YOMITAN_SETTINGS_TEST_FILE
        ? JSON.parse(fs.readFileSync(process.env.YOMITAN_SETTINGS_TEST_FILE, 'utf8'))
        : await page.evaluate(async () => {
              const { result: options } = await chrome.runtime.sendMessage({ action: 'optionsGetFull' });
              const anki = options.profiles[options.profileCurrent].options.anki;
              anki.enable = true;
              anki.cardFormats[0].deck = 'Test vocabulary';
              anki.cardFormats[0].model = 'Test note type';
              anki.cardFormats[0].fields = {
                  Front: { value: '{expression}', overwriteMode: 'coalesce' },
                  Back: { value: '{glossary-brief}', overwriteMode: 'coalesce' },
                  Sentence: { value: '{cloze-prefix}({cloze-body}){cloze-suffix}', overwriteMode: 'coalesce' },
                  'Sentence No word': { value: '{cloze-prefix} ( . . . ) {cloze-suffix}', overwriteMode: 'coalesce' },
                  Audio: { value: '{audio}', overwriteMode: 'coalesce' },
              };
              return { version: 0, options };
          });
    exported.options.profiles[exported.options.profileCurrent].options.anki.enable = false;
    await page.locator('#import').setInputFiles({
        name: 'settings.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(exported)),
    });
    await page.getByText('Imported profiles are ready to review.', { exact: false }).waitFor();
    const expected = exported.options.profiles[exported.options.profileCurrent].options.anki.cardFormats[0];
    assert.equal(await page.locator('#deck').inputValue(), expected.deck);
    assert.equal(await page.locator('#model').inputValue(), expected.model);
    assert.match(await page.locator('#preview').textContent(), /今日は\(日本語\)を勉強します/);
    await page.locator('#server').fill(origin);
    await page.locator('#connect').click();
    await page.getByText('Connected · AnkiConnect 6', { exact: false }).waitFor();
    assert.equal(
        await page.locator('#anki-enabled').isChecked(),
        true,
        'Connecting should enable Anki in the settings to be saved'
    );
    assert.equal(await page.locator('#deck option').filter({ hasText: 'Another existing deck' }).count(), 1);
    await page.locator('#install-layout').click();
    await page.getByText('Vocabulary layout ready in Anki.', { exact: false }).waitFor();
    assert.match(createdModel.css, /#18adab/);
    assert.equal(createdModel.inOrderFields.length, 8);
    assert.match(createdModel.cardTemplates[0].Front, /edit:Sentence/);
    await page.locator('#deck').selectOption('Another existing deck');
    await page.locator('#deck').selectOption('Test vocabulary');
    await page.locator('#model').selectOption('Test note type');
    await page.locator('#load-fields').click();
    await page.getByRole('combobox', { name: 'Reading content', exact: true }).waitFor();
    await page.locator('#save').click();
    await page.getByText('Saved locally', { exact: true }).waitFor();
    const zip = new JSZip();
    zip.file(
        'index.json',
        JSON.stringify({ title: 'Browser test dictionary', format: 3, revision: '1', sequenced: true })
    );
    zip.file('term_bank_1.json', JSON.stringify([['日本語', 'にほんご', '', '', 0, ['Japanese language'], 1, '']]));
    const archive = await zip.generateAsync({ type: 'base64' });
    const dropped = await page.evaluateHandle((archive) => {
        const bytes = Uint8Array.from(atob(archive), (c) => c.charCodeAt(0));
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes], 'dictionary.zip', { type: 'application/zip' }));
        return transfer;
    }, archive);
    await page.locator('#dictionary-drop').dispatchEvent('drop', { dataTransfer: dropped });
    await page.getByText('Browser test dictionary imported and enabled.', { exact: true }).waitFor({ timeout: 30000 });
    assert.match(await page.locator('#dictionaries').textContent(), /1 installed · 1 enabled/);
    await page.getByRole('combobox', { name: 'Front content', exact: true }).selectOption('{reading}');
    await page.locator('#save').click();
    await page.getByText('Saved locally', { exact: true }).waitFor();
    assert.equal(
        await page.evaluate(async () => {
            const { result } = await chrome.runtime.sendMessage({ action: 'optionsGetFull' });
            return result.profiles[result.profileCurrent].options.anki.cardFormats[0].fields.Front.value;
        }),
        '{reading}'
    );
    await page.getByRole('combobox', { name: 'Front content', exact: true }).selectOption('{expression}');
    await page.locator('#save').click();
    await page.getByText('Saved locally', { exact: true }).waitFor();
    await page
        .locator('#dictionary-files')
        .setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('invalid zip') });
    await page.locator('#dictionary-import-status').filter({ hasText: 'broken.zip:' }).waitFor();
    await page.evaluate(async () => {
        const { result: options } = await chrome.runtime.sendMessage({ action: 'optionsGetFull' });
        options.profiles[options.profileCurrent].options.audio.enabled = false;
        await chrome.runtime.sendMessage({ action: 'setAllSettings', params: { value: options, source: 'test' } });
    });
    const lookup = await page.evaluate(
        async () =>
            await chrome.runtime.sendMessage({
                action: 'termsFind',
                params: { text: '日本語', details: {}, optionsContext: { current: true } },
            })
    );
    assert.equal(lookup.result.dictionaryEntries.length, 1);
    const offscreenContexts = await worker.evaluate(
        async () => await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })
    );
    assert.equal(offscreenContexts.length, 1);
    assert.match(offscreenContexts[0].documentUrl, /offscreen-audio-service\.html$/);
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${id}/popup-ui.html`);
    await panel.getByText('better-asb On').waitFor({ timeout: 10000 });
    if (process.env.PANEL_SCREENSHOT) {
        await panel.locator('#root > :first-child').screenshot({ path: process.env.PANEL_SCREENSHOT });
    }
    const shortcuts = await panel.evaluate(async () => {
        const commands = await chrome.commands.getAll();
        return ['load-jimaku-subtitles', 'toggle-video-select'].map(
            (name) => commands.find((command) => command.name === name)?.shortcut || 'Unassigned'
        );
    });
    assert.deepEqual(await panel.locator('kbd').allTextContents(), shortcuts);
    await panel.getByText('better-asb On').click();
    await panel.getByText('better-asb Off').waitFor();
    await panel.reload();
    await panel.getByText('better-asb Off').waitFor();
    const paused = await context.newPage();
    await paused.goto(origin);
    await paused.keyboard.down('Shift');
    await paused.locator('#word').hover({ position: { x: 3, y: 20 } });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.ok(!paused.frames().some((frame) => frame.url().startsWith(`chrome-extension://${id}/popup.html`)));
    await paused.close();
    await panel.getByText('better-asb Off').click();
    await panel.getByText('better-asb On').waitFor();
    await panel.close();
    const video = await context.newPage();
    await video.goto(origin);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await video.keyboard.down('Shift');
    await video.locator('#word').hover({ position: { x: 3, y: 20 } });
    // Yomitan deliberately uses a closed shadow root for its iframe.
    const frameDeadline = Date.now() + 10000;
    let popup;
    while (!popup && Date.now() < frameDeadline) {
        popup = video.frames().find((frame) => frame.url().startsWith(`chrome-extension://${id}/popup.html`));
        if (!popup) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(popup, 'Shift-hover should create a dictionary popup');
    try {
        await popup.getByText('Japanese language', { exact: false }).first().waitFor({ timeout: 10000 });
    } catch (error) {
        console.log(
            'FRAMES',
            video.frames().map((f) => f.url())
        );
        for (const frame of video.frames())
            console.log(
                'FRAME BODY',
                (
                    await frame
                        .locator('body')
                        .innerText()
                        .catch(() => '')
                ).slice(0, 2000)
            );
        console.log('PAGE ERRORS', errors);
        await video.screenshot({ path: path.join(root, '.cache/lookup-failure.png') });
        throw error;
    }
    assert.equal(await video.evaluate(() => window.getSelection().toString()), '日本語');
    await page.evaluate(async () => {
        const { result: options } = await chrome.runtime.sendMessage({ action: 'optionsGetFull' });
        options.profiles[options.profileCurrent].options.anki.enable = false;
        await chrome.runtime.sendMessage({ action: 'setAllSettings', params: { value: options, source: 'test' } });
    });
    await popup.locator('.better-asb-anki-setup').waitFor();
    await page.evaluate(async () => {
        const { result: options } = await chrome.runtime.sendMessage({ action: 'optionsGetFull' });
        options.profiles[options.profileCurrent].options.anki.enable = true;
        await chrome.runtime.sendMessage({ action: 'setAllSettings', params: { value: options, source: 'test' } });
    });
    await popup.locator('.better-asb-anki-setup').waitFor({ state: 'hidden' });
    await video.keyboard.up('Shift');
    await popup.locator('[data-action="save-note"][data-card-format-index="0"]').first().click();
    // The mock server receives the actual note produced by the upstream template renderer.
    const deadline = Date.now() + 10000;
    while (notes.length === 0 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(notes.length, 1, 'Anki popup should send one note');
    assert.match(notes[0].fields.Front, /日本語/);
    assert.match(notes[0].fields.Back, /Japanese language/);
    assert.match(notes[0].fields.Sentence, /\(日本語\)/);
    assert.match(notes[0].fields['Sentence No word'], /\. \. \./);
    assert.equal(notes[0].deckName, 'Test vocabulary');
    assert.deepEqual(errors, []);
    const closing = await context.newPage();
    await closing.goto(`chrome-extension://${id}/mining-setup.html?welcome=1`);
    await closing.locator('#save:not([disabled])').waitFor({ state: 'attached' });
    await closing.locator('[data-go-step="anki"]').click();
    await closing.locator('#tags').fill('unsaved-onboarding-draft');
    let closePrompts = 0;
    closing.on('dialog', async (dialog) => {
        closePrompts++;
        await dialog.dismiss();
    });
    await Promise.all([closing.waitForEvent('close'), closing.locator('#skip-setup').click()]);
    assert.equal(closing.isClosed(), true);
    assert.equal(closePrompts, 0, 'Skipping must not trap users in an unsaved-changes prompt');
    const savedTags = await page.evaluate(async () => {
        const { result } = await chrome.runtime.sendMessage({ action: 'optionsGetFull' });
        return result.profiles[result.profileCurrent].options.anki.tags;
    });
    assert.equal(savedTags.includes('unsaved-onboarding-draft'), false);
    console.log(
        'PASS: popup shortcuts and on/off switch, first-install walkthrough, skip/finish, Jimaku settings preservation, dictionary/Anki guidance, settings import, Shift-hover lookup, and rendered Anki note.'
    );
    if (process.env.MINING_SCREENSHOT) await video.screenshot({ path: process.env.MINING_SCREENSHOT });
} finally {
    await context?.close();
    await new Promise((resolve) => server.close(resolve));
    if (!path.resolve(profileDir).startsWith(path.resolve(root, '.cache') + path.sep)) {
        throw new Error('Refusing to remove a browser profile outside the test cache.');
    }
    fs.rmSync(profileDir, { recursive: true, force: true });
}
