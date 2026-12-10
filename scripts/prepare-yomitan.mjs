// Portions adapted from Yomitan dev/build-libs.js, Copyright (C) 2020-2026 Yomitan/Yomichan Authors.
// SPDX-License-Identifier: GPL-3.0-or-later
import { existsSync, readdirSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vendor = resolve(root, 'vendor/yomitan');
if (!existsSync(resolve(vendor, 'package-lock.json'))) {
    const result = spawnSync('git', ['submodule', 'update', '--init', '--recursive'], { cwd: root, stdio: 'inherit' });
    if (result.error || result.status !== 0) {
        throw new Error('Initialize the pinned dictionary engine: git submodule update --init --recursive');
    }
}
function run(args) {
    const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
        cwd: vendor,
        stdio: 'inherit',
        shell: process.platform === 'win32',
        env: { ...process.env, npm_config_cache: resolve(root, '.cache/npm-yomitan') },
    });
    if (result.error || result.status !== 0) throw result.error ?? new Error(`npm ${args[0]} failed`);
}
// Keep upstream's lockfile and build tools intact. The runtime source and all license notices
// are copied without bundling; only the small compatibility patches below are applied.
const lockHash =
    createHash('sha256')
        .update(readFileSync(resolve(vendor, 'package-lock.json')))
        .digest('hex') + ':dev';
const stamp = resolve(vendor, 'node_modules/.better-asb-lock');
if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== lockHash) {
    run(['ci', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund']);
    writeFileSync(stamp, lockHash);
}
// Use the extension's existing Vite bundler for upstream library entry points. This also
// works on managed Windows machines where esbuild cannot enumerate ancestor directories.
const extensionRequire = createRequire(resolve(root, 'extension/package.json'));
const vendorRequire = createRequire(resolve(vendor, 'package.json'));
const { build } = await import(pathToFileURL(extensionRequire.resolve('vite')).href);
const out = resolve(vendor, 'ext/lib');
mkdirSync(out, { recursive: true });
for (const name of readdirSync(resolve(vendor, 'dev/lib'))) {
    if (!name.endsWith('.js')) continue;
    await build({
        configFile: false,
        root: vendor,
        logLevel: 'warn',
        build: {
            target: 'es2020',
            minify: false,
            sourcemap: true,
            emptyOutDir: false,
            outDir: out,
            lib: { entry: resolve(vendor, 'dev/lib', name), formats: ['es'], fileName: () => name },
            rolldownOptions: { external: ['fs'] },
        },
    });
}
// Adapted from Yomitan dev/build-libs.js (GPL-3.0-or-later); preserve its generated validators.
const { default: Ajv } = await import(pathToFileURL(vendorRequire.resolve('ajv')).href);
const { default: standaloneCode } = await import(
    pathToFileURL(vendorRequire.resolve('ajv/dist/standalone/index.js')).href
);
const { parseJson } = await import(pathToFileURL(resolve(vendor, 'dev/json.js')).href);
const schemaDir = resolve(vendor, 'ext/data/schemas');
const schemas = readdirSync(schemaDir).map((name) => parseJson(readFileSync(resolve(schemaDir, name), 'utf8')));
const ajv = new Ajv({ schemas, code: { source: true, esm: true }, allowUnionTypes: true });
writeFileSync(
    resolve(out, 'validate-schemas.js'),
    "// @ts-nocheck\nimport {ucs2length} from './ucs2length.js';" +
        standaloneCode(ajv).replaceAll('require("ajv/dist/runtime/ucs2length").default', 'ucs2length')
);
copyFileSync(resolve(dirname(vendorRequire.resolve('@resvg/resvg-wasm')), 'index_bg.wasm'), resolve(out, 'resvg.wasm'));
