# Embedded Yomitan

better-asb includes the Yomitan runtime in the same extension package. It does not communicate with a separately installed Yomitan extension or require its HTTP API.

## Source and build

The `vendor/yomitan` Git submodule is pinned to `a169a10e0f92094f4845a4730068561b184d3273` from <https://github.com/yomidevs/yomitan>. Initialize it with `git submodule update --init --recursive`, or clone better-asb with `--recurse-submodules`.

The WXT build hook runs `scripts/prepare-yomitan.mjs`. It installs upstream dependencies from their lockfile and compiles the upstream library entry points with the extension's Vite bundler, then generates the upstream AJV validators and copies the rendering WASM. Dependencies and build products remain ignored. `extension/yomitan-integration.ts` copies the runtime assets into the extension root, preserving upstream absolute asset URLs.

The background entry loads both engines. Their message protocols remain separate: asbplayer uses `sender`/`message`, and Yomitan uses `action`/`params`. A compatibility guard makes Yomitan ignore non-Yomitan messages even during startup. The toolbar badge belongs to better-asb.

Chrome permits one offscreen document per extension. The engines share `offscreen-audio-service.html`, its recording and clipboard permissions, and a creation promise. The document loads both the existing recorder and the upstream dictionary/clipboard entry point. Yomitan's sandboxed template renderer and dictionary workers are included. All compatibility patches apply only to build output and fail explicitly if the upstream source changes unexpectedly.

## Settings and privacy

The new panel is `mining-setup.html`, linked from the extension popup. It uses the upstream options schema and backend, not a second configuration store. Imported JSON is configuration data. The diagnostic wrapper (`manifest`, environment and permissions) is not executed or used as instructions. The panel stages imports until Save, preserves all profile settings and field overwrite modes, and uses text nodes for illustrative previews. Full card rendering continues through Yomitan's template renderer.

Settings exports contain dictionary preferences, not dictionary entries. Users must import dictionary ZIPs into this extension's own IndexedDB database. The panel never creates Anki cards while testing a connection; it reads decks, models and field names. Dictionary popup actions create cards through upstream AnkiConnect support. Personal settings exports, API keys and dictionary data must not be committed.

The simplified panel maps word, reading, glossary, sentence, cloze context and pronunciation audio. Custom marker expressions stay editable. The preview is illustrative rather than a replacement for Yomitan's complete template rendering. Video-recorded audio and screenshots remain part of the existing better-asb mining flow.

## Verification

Run the extension tests and TypeScript checks, then build:

```sh
pnpm --filter @project/extension run test
pnpm --filter @project/extension run compile
pnpm --filter @project/extension run build
```

The browser integration check starts an isolated Chromium profile and a mock Anki server. It imports a small generated dictionary, imports settings, preserves custom sentence fields, tests the Anki connection, scans a subtitle word with Shift, verifies selection and its definition popup, and checks the actual rendered note submitted from the popup. It does not touch a real Anki collection.

```sh
cd vendor/yomitan
npx playwright install chromium
cd ../..
node scripts/test-mining-browser.mjs
```

`PLAYWRIGHT_CHROMIUM_EXECUTABLE` can select an existing Chromium executable. `YOMITAN_SETTINGS_TEST_FILE` optionally checks a local settings export; it is never copied into the repository. `MINING_SCREENSHOT` optionally saves the lookup screenshot.

Chrome is the tested integration target. Firefox output is retained for development, but requires separate browser validation before release.

## Licensing

better-asb retains its AGPL-3.0-or-later license. Yomitan source and notices remain under GPL-3.0-or-later in the submodule. The package includes `YOMITAN-LICENSE.txt` plus upstream `legal.html` and `legal-npm.html`. The library preparation logic is adapted from upstream `dev/build-libs.js` under the same GPL terms. Distributed combined source is available from this repository and its pinned public submodule.
