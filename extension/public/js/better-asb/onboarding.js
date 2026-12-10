export const welcomeMode = new URLSearchParams(location.search).get('welcome') === '1';
const $ = (id) => document.getElementById(id);

export async function initializeJimaku() {
    const { onlineSubtitleSourceConfig: config = {} } = await chrome.storage.local.get('onlineSubtitleSourceConfig');
    $('jimaku-key').value = config.jimakuApiKey ?? '';
    $('jimaku-auto').checked = config.jimakuAutoLoad !== false;
    $('jimaku-status').textContent = config.jimakuApiKey
        ? 'A Jimaku key is saved on this device.'
        : 'No key saved yet — this step is optional.';
    async function saveJimaku() {
        $('save-jimaku').disabled = true;
        try {
            await navigator.locks.request('asbplayer-global-state:onlineSubtitleSourceConfig', async () => {
                const { onlineSubtitleSourceConfig: current = {} } =
                    await chrome.storage.local.get('onlineSubtitleSourceConfig');
                await chrome.storage.local.set({
                    onlineSubtitleSourceConfig: {
                        jimakuApiKey: '',
                        jimakuSearchCategory: 'anime',
                        jimakuRecentWorks: [],
                        jimakuShowMappings: {},
                        ...current,
                        jimakuApiKey: $('jimaku-key').value.trim(),
                        jimakuAutoLoad: $('jimaku-auto').checked,
                    },
                });
            });
            $('jimaku-status').textContent = $('jimaku-key').value.trim()
                ? 'Jimaku key saved. Automatic subtitles are ready when auto-load is on.'
                : 'Saved without a key. Automatic Jimaku subtitles will wait until you add one.';
        } catch (error) {
            $('jimaku-status').textContent = `Could not save: ${error.message}`;
            throw error;
        } finally {
            $('save-jimaku').disabled = false;
        }
    }
    $('save-jimaku').addEventListener('click', () => void saveJimaku().catch(() => {}));
    return saveJimaku;
}

export function initializeWalkthrough({ save, saveJimaku, isDirty, refresh, report }) {
    if (!welcomeMode) return;
    document.body.classList.add('welcome-mode');
    $('onboarding').hidden = false;
    $('onboarding-actions').hidden = false;
    $('restart-setup').hidden = true;
    $('intro-title').textContent = 'Welcome to better-asb.';
    $('intro-description').textContent =
        'A few optional steps to get automatic subtitles, Shift-hover definitions and Anki cards working together.';
    const steps = ['jimaku', 'dictionary', 'anki', 'try'];
    let index = 0;
    async function showStep(nextIndex) {
        index = nextIndex;
        const step = steps[index];
        for (const section of document.querySelectorAll('[data-setup-step]'))
            section.hidden = section.dataset.setupStep !== step;
        for (const button of document.querySelectorAll('[data-go-step]')) {
            if (button.dataset.goStep === step) button.setAttribute('aria-current', 'step');
            else button.removeAttribute('aria-current');
        }
        document.querySelector('main > .toolbar').hidden = step === 'jimaku';
        $('dirty').hidden = step === 'jimaku';
        $('status').hidden = step === 'jimaku';
        $('setup-back').disabled = index === 0;
        $('setup-next').textContent = {
            jimaku: 'Save & continue',
            dictionary: 'Continue',
            anki: 'Save & continue',
            try: 'Finish setup',
        }[step];
        $('skip-step').hidden = index === steps.length - 1;
        $('welcome-summary').hidden = step !== 'try';
        if (step === 'try') {
            await refresh();
            $('welcome-summary').textContent =
                `Dictionary status: ${$('dictionaries').textContent} Reload an open video tab after setup, then hold your scan key over a subtitle word. Keep Anki open to add cards. Any skipped step can be completed later from the extension popup.`;
        }
        $('intro-title').focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
    async function closeSetup() {
        const tab = await chrome.tabs.getCurrent();
        if (tab?.id !== undefined) await chrome.tabs.remove(tab.id);
        else window.close();
    }
    async function run(action) {
        try {
            await action();
        } catch (error) {
            $('status').hidden = false;
            report(error.message, true);
        }
    }
    $('skip-setup').addEventListener('click', () => void run(closeSetup));
    $('skip-step').addEventListener('click', () => void run(() => showStep(Math.min(index + 1, steps.length - 1))));
    $('setup-back').addEventListener('click', () => void run(() => showStep(Math.max(index - 1, 0))));
    for (const button of document.querySelectorAll('[data-go-step]')) {
        button.addEventListener('click', () => void run(() => showStep(steps.indexOf(button.dataset.goStep))));
    }
    $('setup-next').addEventListener(
        'click',
        () =>
            void run(async () => {
                $('setup-next').disabled = true;
                try {
                    const step = steps[index];
                    const next = index + 1;
                    if (step === 'try') {
                        await closeSetup();
                        return;
                    }
                    if (step === 'jimaku') await saveJimaku();
                    if (step === 'anki' && isDirty()) await save();
                    if (steps[index] === step) await showStep(next);
                } finally {
                    $('setup-next').disabled = false;
                }
            })
    );
    void run(() => showStep(0));
}
