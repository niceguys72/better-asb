import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type { ResolvedPublicFile, Wxt } from 'wxt';

export const yomitanRoot = path.resolve(import.meta.dirname, '../vendor/yomitan');

export function prepareYomitan() {
    const result = spawnSync(process.execPath, [path.resolve(import.meta.dirname, '../scripts/prepare-yomitan.mjs')], {
        cwd: path.resolve(import.meta.dirname, '..'),
        stdio: 'inherit',
    });
    if (result.error || result.status !== 0) throw result.error ?? new Error('Failed to prepare Yomitan libraries.');
}

export function collectYomitanAssets(files: ResolvedPublicFile[]) {
    const root = path.join(yomitanRoot, 'ext');
    if (!fs.existsSync(path.join(root, 'lib/validate-schemas.js'))) {
        throw new Error('Run node scripts/prepare-yomitan.mjs before building the extension.');
    }
    const walk = (directory: string) => {
        for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
            const absoluteSrc = path.join(directory, item.name);
            if (item.isDirectory()) walk(absoluteSrc);
            else {
                const relativeDest = path.relative(root, absoluteSrc).replaceAll('\\', '/');
                if (['manifest.json', 'sw.js', 'background.html'].includes(relativeDest)) continue;
                if (files.some((file) => file.relativeDest === relativeDest)) {
                    throw new Error(`Yomitan asset conflicts with better-asb: ${relativeDest}`);
                }
                files.push({ absoluteSrc, relativeDest });
            }
        }
    };
    walk(root);
    files.push({ absoluteSrc: path.join(yomitanRoot, 'LICENSE'), relativeDest: 'YOMITAN-LICENSE.txt' });
}

/** Applied to the output only: the pinned upstream checkout stays unchanged. */
export function finishYomitanBundle(wxt: Wxt) {
    const out = wxt.config.outDir;
    const patch = (file: string, from: string, to: string) => {
        const target = path.join(out, file);
        const source = fs.readFileSync(target, 'utf8');
        if (!source.includes(from)) throw new Error(`Yomitan compatibility patch no longer matches: ${file}`);
        fs.writeFileSync(target, source.replace(from, to));
    };
    patch(
        'js/app/content-script-wrapper.js',
        'const src = chrome.runtime.getURL',
        "if ((await chrome.storage.local.get('betterAsbEnabled')).betterAsbEnabled === false) return; const src = chrome.runtime.getURL"
    );
    // Both engines share one Chrome offscreen document, including recording + clipboard reasons.
    patch('js/background/offscreen-proxy.js', "url: 'offscreen.html'", "url: 'offscreen-audio-service.html'");
    patch('js/background/offscreen-proxy.js', "getURL('offscreen.html')", "getURL('offscreen-audio-service.html')");
    patch('js/background/offscreen-proxy.js', "('CLIPBOARD'),", "('CLIPBOARD'), 'USER_MEDIA',");
    patch(
        'js/background/offscreen-proxy.js',
        'this._creatingOffscreen = chrome.offscreen.createDocument({',
        'this._creatingOffscreen = globalThis.__betterAsbEnsureOffscreen ? globalThis.__betterAsbEnsureOffscreen() : chrome.offscreen.createDocument({'
    );
    const offscreen = path.join(out, 'offscreen-audio-service.html');
    fs.appendFileSync(
        offscreen,
        '\n<textarea id="clipboard-paste-target"></textarea>\n<div id="clipboard-rich-content-paste-target" contenteditable="true"></div>\n<script type="module" src="/js/background/offscreen-main.js"></script>\n'
    );
    // Ignore asbplayer messages even while Yomitan is starting, so it cannot claim their response channels.
    patch(
        'js/background/backend.js',
        '_onMessageWrapper(message, sender, sendResponse) {',
        '_onMessageWrapper(message, sender, sendResponse) {\n        if (!message || !this._apiMap.has(message.action)) return false;'
    );
    // better-asb owns its toolbar badge; retain Yomitan status in its own settings pages.
    patch('js/background/backend.js', '_updateBadge() {', '_updateBadge() { return;');
    patch(
        'js/background/backend.js',
        'const action = manifest.action;',
        'const action = manifest.action ?? manifest.browser_action;'
    );
    // Suppress Yomitan's separate welcome tab; better-asb links to the integrated setup.
    patch('js/background/backend.js', 'if (options.general.showGuide) {', 'if (false && options.general.showGuide) {');
    const manifestPath = path.join(out, 'manifest.json');
    patch(
        'popup.html',
        '</body>',
        '<a class="better-asb-anki-setup" href="/mining-setup.html#anki-section" target="_blank" rel="noopener">Enable Anki to show add buttons ↗</a>\n</body>'
    );
    fs.appendFileSync(
        path.join(out, 'css/display.css'),
        '\n.better-asb-anki-setup { display:block; padding:8px 12px; color:var(--link-color,#43a7c9); font-size:13px; }\n:root:not([data-anki-enabled="false"]) .better-asb-anki-setup { display:none; }\n'
    );
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.manifest_version === 3) {
        const background = manifest.background.service_worker;
        const original = background.replace(/\.js$/, '-asb.js');
        fs.renameSync(path.join(out, background), path.join(out, original));
        fs.writeFileSync(
            path.join(out, background),
            `import './${original}';\nimport './js/background/background-main.js';\n`
        );
        manifest.background.type = 'module';
    } else {
        const scripts: string[] = manifest.background.scripts;
        fs.writeFileSync(
            path.join(out, 'combined-background.html'),
            fs
                .readFileSync(path.join(yomitanRoot, 'ext/background.html'), 'utf8')
                .replace('</head>', scripts.map((src) => `<script src="/${src}"></script>`).join('\n') + '</head>')
        );
        manifest.background = { page: 'combined-background.html', persistent: true };
        delete manifest.sandbox;
    }
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}
