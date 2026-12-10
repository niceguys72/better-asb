import { OptionsUtil } from '../data/options-util.js';
import { fieldChoices, previewField, reconcileFields, settingsFromExport } from './model.js';
import { initializeJimaku, initializeWalkthrough, welcomeMode } from './onboarding.js';
import { applyDefaultCard, vocabularyFields } from './defaults.js';
import { DictionaryWorker } from '../dictionary/dictionary-worker.js';

const $ = (id) => document.getElementById(id);
let options;
let dirty = false;
let modelFields = new Map();
let importPending = false;
let connectionVerified = false;
let deckNames = [];
let noteTypes = [];
let cardDesign;
const presetDesign = await fetch('/js/better-asb/card-preset.json').then((r) => r.json());
cardDesign = presetDesign;
const util = new OptionsUtil();
const profile = () => options.profiles[options.profileCurrent].options;
const format = () => profile().anki.cardFormats[Number($('format').value) || 0];
async function api(action, params) {
    const response = await chrome.runtime.sendMessage({ action, params });
    if (!response || response.error)
        throw new Error(
            response?.error?.message ?? 'Dictionary engine did not respond. Reload the extension and this page.'
        );
    return response.result;
}
function status(message, error = false) {
    $('status').textContent = message;
    $('status').classList.toggle('error', error);
}
function markDirty() {
    dirty = true;
    $('dirty').textContent = importPending
        ? 'Imported profiles are ready to review. Click Save changes to apply them.'
        : 'Unsaved changes';
    $('dirty').classList.add('unsaved');
}
function option(text, value = text) {
    const node = document.createElement('option');
    node.textContent = text;
    node.value = value;
    return node;
}
function renderPreview() {
    $('preview').replaceChildren();
    for (const [name, field] of Object.entries(format().fields)) {
        const term = document.createElement('dt');
        const definition = document.createElement('dd');
        term.textContent = name;
        definition.textContent = previewField(field.value) || '—';
        $('preview').append(term, definition);
    }
    renderCardFaces();
}
function fillPicker(id, names, current) {
    const values = [...new Set([current, ...names].filter(Boolean))];
    $(id).replaceChildren(option('Choose…', ''), ...values.map((name) => option(name)));
    $(id).value = current;
}
function escapeHtml(value) {
    const node = document.createElement('span');
    node.textContent = value;
    return node.innerHTML;
}
function renderCardFaces() {
    if (!cardDesign) return;
    const values = Object.fromEntries(
        Object.entries(format().fields).map(([name, field]) => [name, escapeHtml(previewField(field.value))])
    );
    values.Reading = (values.Reading ?? '').replace(/日本語【にほんご】/g, '<ruby>日本語<rt>にほんご</rt></ruby>');
    const card = Object.values(cardDesign.templates)[0];
    if (!card) return;
    function renderTemplate(template) {
        return template
            .replace(/\{\{([#^])([^{}]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g, (_, type, key, body) =>
                Boolean(values[key]) === (type === '#') ? body : ''
            )
            .replace(/\{\{([^{}]+)\}\}/g, (_, field) => values[field.split(':').at(-1)] ?? '');
    }
    const front = renderTemplate(card.Front);
    values.FrontSide = front;
    for (const [id, html] of [
        ['card-front', front],
        ['card-back', renderTemplate(card.Back)],
    ]) {
        $(id).srcdoc =
            `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><style>body{margin:0;padding:14px;overflow-wrap:anywhere}${cardDesign.css}</style><body class="card">${html}</body>`;
    }
}
function renderFields() {
    $('fields').replaceChildren();
    for (const [name, field] of Object.entries(format().fields)) {
        const label = document.createElement('label');
        label.textContent = name;
        const select = document.createElement('select');
        select.setAttribute('aria-label', `${name} content`);
        for (const [text, value] of fieldChoices) select.append(option(text, value));
        select.append(option('Custom template', '__custom__'));
        const custom = document.createElement('textarea');
        custom.setAttribute('aria-label', `${name} template`);
        select.value = fieldChoices.some(([, value]) => value === field.value) ? field.value : '__custom__';
        custom.value = field.value;
        custom.hidden = select.value !== '__custom__';
        select.addEventListener('change', () => {
            custom.hidden = select.value !== '__custom__';
            field.value = custom.hidden ? select.value : custom.value;
            markDirty();
            renderPreview();
        });
        custom.addEventListener('input', () => {
            field.value = custom.value;
            markDirty();
            renderPreview();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Remove field mapping';
        remove.setAttribute('aria-label', `Remove ${name} field mapping`);
        remove.addEventListener('click', () => {
            delete format().fields[name];
            markDirty();
            renderFields();
        });
        label.append(select, custom, remove);
        $('fields').append(label);
    }
    renderPreview();
    warnFields();
}
function warnFields() {
    const names = modelFields.get(format().model);
    const missing = names ? Object.keys(format().fields).filter((name) => !names.includes(name)) : [];
    $('field-warning').textContent = missing.length
        ? `These fields are missing from “${format().model}”: ${missing.join(', ')}. Choose the matching note type in Anki or remove these fields in Advanced dictionary settings. Your mappings have been kept.`
        : '';
    return missing;
}
function renderFormat() {
    fillPicker('deck', deckNames, format().deck);
    fillPicker('model', noteTypes, format().model);
    renderFields();
}
function render() {
    const p = profile();
    $('profile').replaceChildren(...options.profiles.map((p, i) => option(p.name, String(i))));
    $('profile').value = String(options.profileCurrent);
    $('enabled').checked = p.general.enable;
    const mouse = p.scanning.inputs.find((input) => input.types.mouse);
    $('modifier').value = ['shift', 'ctrl', 'alt'].includes(mouse?.include) ? mouse.include : 'shift';
    $('theme').value = p.general.popupTheme;
    $('select-text').checked = p.scanning.selectText;
    $('anki-enabled').checked = p.anki.enable;
    $('server').value = p.anki.server;
    $('api-key').value = p.anki.apiKey;
    $('tags').value = p.anki.tags.join(' ');
    $('format').replaceChildren(...p.anki.cardFormats.map((f, i) => option(f.name, String(i))));
    renderFormat();
}
async function dictionaries() {
    const installed = await api('getDictionaryInfo');
    const enabled = profile()
        .dictionaries.filter((d) => d.enabled)
        .map((d) => d.name);
    const active = installed.filter((d) => enabled.includes(d.title));
    $('dictionaries').textContent =
        installed.length === 0
            ? 'No dictionaries installed yet. Import at least one term dictionary to look up words.'
            : `${installed.length} installed · ${active.length} enabled for this profile${active.length ? ': ' + active.map((d) => d.title).join(', ') : '. Enable a dictionary in Advanced dictionary settings.'}`;
}
async function anki(action, params = {}) {
    const url = new URL($('server').value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use an http:// or https:// AnkiConnect address.');
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ action, version: 6, params, key: $('api-key').value || undefined }),
    });
    if (!response.ok) throw new Error(`AnkiConnect returned HTTP ${response.status}`);
    const body = await response.json();
    if (body.error) throw new Error(body.error);
    return body.result;
}
function bind(id, event, handler) {
    $(id).addEventListener(event, async (e) => {
        try {
            await handler(e);
        } catch (error) {
            status(error.message, true);
        }
    });
}
bind('profile', 'change', async () => {
    options.profileCurrent = Number($('profile').value);
    connectionVerified = false;
    modelFields.clear();
    render();
    markDirty();
    await dictionaries();
});
bind('enabled', 'change', () => {
    profile().general.enable = $('enabled').checked;
    markDirty();
});
bind('modifier', 'change', () => {
    const inputs = profile().scanning.inputs;
    const mouse =
        inputs.find((input) => input.types.mouse) ??
        structuredClone(util.getDefault().profiles[0].options.scanning.inputs[0]);
    if (!inputs.includes(mouse)) inputs.push(mouse);
    mouse.include = $('modifier').value;
    // One mouse scan rule makes the selected key unambiguous; touch and pen inputs remain intact.
    for (const input of inputs) if (input !== mouse) input.types.mouse = false;
    markDirty();
});
bind('theme', 'change', () => {
    profile().general.popupTheme = $('theme').value;
    markDirty();
});
bind('select-text', 'change', () => {
    profile().scanning.selectText = $('select-text').checked;
    markDirty();
});
bind('anki-enabled', 'change', () => {
    profile().anki.enable = $('anki-enabled').checked;
    markDirty();
});
for (const [id, key] of [
    ['server', 'server'],
    ['api-key', 'apiKey'],
]) {
    bind(id, 'input', () => {
        profile().anki[key] = $(id).value;
        connectionVerified = false;
        modelFields.clear();
        markDirty();
    });
}
bind('tags', 'input', () => {
    profile().anki.tags = $('tags').value.split(/\s+/).filter(Boolean);
    markDirty();
});
bind('format', 'change', renderFormat);
bind('deck', 'change', () => {
    format().deck = $('deck').value;
    markDirty();
});
bind('model', 'change', () => {
    format().model = $('model').value;
    warnFields();
    markDirty();
});
async function refreshSetup() {
    if (!dirty) {
        options = await api('optionsGetFull');
        render();
    } else {
        // Dictionary import happens in the advanced settings tab. Preserve newly added
        // dictionary configurations while keeping the user's staged card/profile edits.
        const saved = await api('optionsGetFull');
        const installed = new Set((await api('getDictionaryInfo')).map((d) => d.title));
        const savedProfile = saved.profiles.find((p) => p.name === options.profiles[options.profileCurrent].name);
        for (const dictionary of savedProfile?.options.dictionaries ?? []) {
            if (installed.has(dictionary.name) && !profile().dictionaries.some((d) => d.name === dictionary.name)) {
                profile().dictionaries.push(structuredClone(dictionary));
            }
        }
    }
    await dictionaries();
}
bind('refresh', 'click', refreshSetup);
let dictionaryImportRunning = false;
async function importDictionaries(files) {
    if (dictionaryImportRunning) return;
    dictionaryImportRunning = true;
    $('dictionary-files').disabled = true;
    const messages = [];
    try {
        for (const file of files) {
            try {
                if (!file.name.toLowerCase().endsWith('.zip')) throw new Error('Choose a dictionary ZIP file.');
                $('dictionary-import-status').textContent = `Importing ${file.name}…`;
                const worker = new DictionaryWorker();
                const imported = await worker.importDictionary(
                    await file.arrayBuffer(),
                    { prefixWildcardsSupported: true },
                    (progress) => {
                        const percent = progress.count > 0 ? Math.round((100 * progress.index) / progress.count) : 0;
                        $('dictionary-import-status').textContent =
                            `Importing ${file.name}… ${Math.min(percent, 100)}%`;
                    }
                );
                const title = imported.result.title;
                const saved = await api('optionsGetFull');
                const savedProfile = saved.profiles.find(
                    (p) => p.name === options.profiles[options.profileCurrent].name
                );
                if (!savedProfile)
                    throw new Error('The selected profile changed. Refresh setup to enable this dictionary.');
                for (const dictionaries of [savedProfile.options.dictionaries, profile().dictionaries]) {
                    let entry = dictionaries.find((d) => d.name === title);
                    if (!entry) {
                        entry = { name: title, enabled: true };
                        dictionaries.push(entry);
                    }
                    entry.enabled = true;
                }
                await api('setAllSettings', {
                    value: await util.update(saved),
                    source: 'better-asb-dictionary-import',
                });
                // Fill dictionary schema defaults in the staged settings as well.
                options = await util.update(options);
                const selectedFormat = $('format').value;
                render();
                $('format').value = selectedFormat;
                renderFormat();
                await api('triggerDatabaseUpdated', { type: 'dictionary', cause: 'import' });
                messages.push(
                    `${title} imported and enabled${imported.errors.length ? ` (${imported.errors.length} import warnings)` : ''}.`
                );
            } catch (error) {
                messages.push(`${file.name}: ${error.message}`);
            }
        }
        await dictionaries();
    } finally {
        dictionaryImportRunning = false;
        $('dictionary-files').disabled = false;
        $('dictionary-files').value = '';
        $('dictionary-import-status').textContent = messages.join(' ');
    }
}
bind('dictionary-files', 'change', (event) => importDictionaries([...event.target.files]));
for (const eventName of ['dragenter', 'dragover']) {
    $('dictionary-drop').addEventListener(eventName, (event) => {
        event.preventDefault();
        $('dictionary-drop').classList.add('drag-over');
    });
}
$('dictionary-drop').addEventListener('dragleave', () => $('dictionary-drop').classList.remove('drag-over'));
bind('dictionary-drop', 'drop', async (event) => {
    event.preventDefault();
    $('dictionary-drop').classList.remove('drag-over');
    await importDictionaries([...event.dataTransfer.files]);
});
bind('connect', 'click', async () => {
    $('connect').disabled = true;
    $('connection').textContent = 'Connecting…';
    try {
        const version = await anki('version');
        const [decks, models] = await Promise.all([anki('deckNames'), anki('modelNames')]);
        deckNames = decks;
        noteTypes = models;
        fillPicker('deck', decks, format().deck);
        fillPicker('model', models, format().model);
        $('connection').textContent =
            `Connected · AnkiConnect ${version} · ${decks.length} decks · ${models.length} note types`;
        status('Anki connected. Choose a deck and note type, then load its fields.');
        connectionVerified = true;
        profile().anki.enable = true;
        $('anki-enabled').checked = true;
        markDirty();
        $('save').textContent = 'Save & enable Anki';
        status('Anki connected. Choose your deck and note type, then save to enable the add buttons in word popups.');
    } catch (error) {
        connectionVerified = false;
        $('connection').textContent =
            `Connection failed: ${error.message}. Check Anki is open, AnkiConnect is installed, and its address/API key match.`;
        throw error;
    } finally {
        $('connect').disabled = false;
    }
});
bind('card-layout', 'change', async () => {
    if ($('card-layout').value === 'preset') {
        cardDesign = presetDesign;
        $('layout-status').textContent = 'Your original vocabulary card design with example contents.';
    } else {
        const [templates, styling] = await Promise.all([
            anki('modelTemplates', { modelName: format().model }),
            anki('modelStyling', { modelName: format().model }),
        ]);
        cardDesign = { templates, css: styling.css };
        $('layout-status').textContent = `Preview of ${format().model} with example contents.`;
    }
    renderCardFaces();
});
bind('install-layout', 'click', async () => {
    const modelName = 'better-asb Vocabulary';
    const models = await anki('modelNames');
    if (!models.includes(modelName)) {
        await anki('createModel', {
            modelName,
            inOrderFields: Object.keys(vocabularyFields()),
            css: presetDesign.css,
            cardTemplates: Object.entries(presetDesign.templates).map(([Name, template]) => ({ Name, ...template })),
        });
    }
    noteTypes = await anki('modelNames');
    format().model = modelName;
    format().fields = vocabularyFields();
    profile().anki.enable = true;
    $('anki-enabled').checked = true;
    cardDesign = presetDesign;
    $('card-layout').value = 'preset';
    renderFormat();
    markDirty();
    $('layout-status').textContent = 'Vocabulary layout ready in Anki. Choose a destination deck and save changes.';
});
bind('load-fields', 'click', async () => {
    const model = format().model;
    if (!model) throw new Error('Choose a note type first.');
    const names = await anki('modelFieldNames', { modelName: model });
    modelFields.set(model, names);
    format().fields = reconcileFields(format().fields, names).fields;
    renderFields();
    markDirty();
});
bind('import', 'change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
        if (file.size > 20 * 1024 * 1024) throw new Error('Settings file is too large (maximum 20 MB).');
        const imported = settingsFromExport(JSON.parse(await file.text()));
        options = await util.update(imported);
        modelFields = new Map();
        connectionVerified = false;
        importPending = true;
        render();
        markDirty();
        await dictionaries();
        status(
            'Settings imported for review. Your deck, custom sentence fields, audio sources and templates are preserved. Save changes to apply. Dictionary ZIPs must be imported separately.'
        );
    } finally {
        event.target.value = '';
    }
});
async function saveSettings() {
    $('save').disabled = true;
    try {
        if (profile().anki.enable && !profile().anki.cardFormats.some((f) => f.deck && f.model)) {
            throw new Error('Choose a deck and note type for at least one card format before enabling Anki cards.');
        }
        // Check every configured term format, including custom fields retained on import.
        for (const f of profile().anki.cardFormats) {
            if (!profile().anki.enable || !f.deck || !f.model) continue;
            if (!modelFields.has(f.model)) {
                try {
                    modelFields.set(f.model, await anki('modelFieldNames', { modelName: f.model }));
                } catch (error) {
                    if (connectionVerified) throw error;
                    /* Offline setup is supported; connection status remains explicit. */
                }
            }
            const names = modelFields.get(f.model);
            if (names && Object.keys(f.fields).some((name) => !names.includes(name))) {
                warnFields();
                throw new Error(
                    `“${f.name}” has fields missing from the Anki note type. Choose the matching note type or fix the fields in Advanced dictionary settings.`
                );
            }
        }
        await api('setAllSettings', { value: options, source: 'better-asb-setup' });
        dirty = false;
        importPending = false;
        $('dirty').textContent = 'Saved locally';
        $('dirty').classList.remove('unsaved');
        $('save').textContent = 'Save changes';
        status(
            'Saved. Reload an open video page, hold your scan key over a subtitle word, then click + in the popup to add it to Anki.'
        );
        if (profile().anki.enable && !connectionVerified) {
            status('Saved locally. Anki has not been verified: open Anki and use Test connection before adding cards.');
        }
        if (!profile().anki.enable) {
            status('Saved. Anki card buttons are disabled. Enable Anki cards and save to show the add buttons.');
        }
    } finally {
        $('save').disabled = false;
    }
}
bind('save', 'click', saveSettings);
bind('export', 'click', () => {
    const url = URL.createObjectURL(
        new Blob([JSON.stringify({ version: 0, options }, null, 2)], { type: 'application/json' })
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'better-asb-yomitan-settings.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});
let demoRunning = false;
async function demo(event) {
    const held =
        $('modifier').value === 'ctrl' ? event.ctrlKey : $('modifier').value === 'alt' ? event.altKey : event.shiftKey;
    if (!held || demoRunning) return;
    demoRunning = true;
    try {
        if (dirty) {
            status('Save your changes to test them in the dictionary popup.');
            return;
        }
        // Search uses the same dictionary backend and real Anki buttons as subtitle popups.
        await chrome.tabs.create({ url: chrome.runtime.getURL('/search.html?query=日本語') });
    } finally {
        setTimeout(() => {
            demoRunning = false;
        }, 1500);
    }
}
bind('demo-word', 'pointerenter', demo);
bind('demo-word', 'pointermove', demo);
window.addEventListener('beforeunload', (event) => {
    if (dirty && !welcomeMode) {
        event.preventDefault();
        event.returnValue = '';
    }
});
try {
    const saveJimaku = await initializeJimaku();
    initializeWalkthrough({
        save: saveSettings,
        saveJimaku,
        isDirty: () => dirty,
        refresh: refreshSetup,
        report: status,
    });
    await util.prepare();
    options = await api('optionsGetFull');
    if (applyDefaultCard(options)) await api('setAllSettings', { value: options, source: 'better-asb-card-defaults' });
    render();
    await dictionaries();
    $('save').disabled = false;
    status('Dictionary engine ready. Import your Yomitan settings or configure a profile below.');
    window.addEventListener('focus', () => {
        if (welcomeMode) void refreshSetup().catch((error) => status(error.message, true));
    });
} catch (error) {
    status(error.message, true);
}
