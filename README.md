<p align="center">
    <img src="https://raw.githubusercontent.com/asbplayer/asbplayer/main/extension/public/icon/icon128.png" width="75" height="75" style="border-radius: 16px" alt="asbplayer" />
</p>

<div align="center">

[![GitHub Workflow Status (with event)](https://img.shields.io/github/actions/workflow/status/asbplayer/asbplayer/verify.yml)](https://github.com/asbplayer/asbplayer/actions/workflows/verify.yml)
[![Github All Releases](https://img.shields.io/github/downloads/asbplayer/asbplayer/total.svg)](https://github.com/asbplayer/asbplayer/releases)
[![GitHub License](https://img.shields.io/github/license/asbplayer/asbplayer)](LICENSE)
[![Discord](https://img.shields.io/discord/962412001810849814?color=%237785cc)](https://discord.gg/ad7VAQru7m)

</div>

# better-asb

**better-asb** is a fork of [asbplayer](https://github.com/asbplayer/asbplayer) that loads Japanese subtitles from [Jimaku](https://jimaku.cc) by itself. In the original extension, getting Jimaku subtitles onto an episode takes about eight steps: open the extension, open the side panel, load subtitles, search online, enter the API key, fix the search term, pick a file and confirm. In better-asb you set it up once, and after that subtitles load on their own when an episode starts. All of asbplayer's other features work as before.

## What's different from asbplayer

- **Automatic loading.** When an episode starts, better-asb works out the show, season and episode from the page, finds the matching subtitle file on Jimaku and loads it. A short "Jimaku: <file name>" message appears on the video.
- **It remembers your choices.** The first time you pick a show and a subtitle file, better-asb remembers both. Later episodes use the same Jimaku entry and the same release (for example, the same subtitle group's files) without searching.
- **One shortcut, no windows.** If nothing loaded by itself, press **Alt+Shift+J** (or use the **Load subtitles from Jimaku** button in the extension popup, or **Load from Jimaku** in the side panel). It loads the best match it can find without opening any window, and a message on the video says what happened.
- **Press again to switch files.** If Jimaku has several subtitle files for the episode, pressing Alt+Shift+J again loads the next one. The one you settle on is remembered for the rest of the show.
- **Better search terms.** Searches use only the show's name, without the episode title or the site's name. Dotted file-style names such as `The.Ramparts.of.Ice.S02E05` are understood, and the tab's title and the page heading are tried too.
- **API key in the popup.** Enter your Jimaku API key by clicking the extension's icon.

## Setup guide

On a fresh install, better-asb opens a walkthrough for the Jimaku key, dictionaries, Anki, and the first word lookup. Skip any step, skip the whole walkthrough, or close the tab. To reopen it later, choose **Dictionary & Anki setup → Setup walkthrough**.

You don't need any developer tools. Download the ready-made extension and load it into Chrome.

### 1. Download

Download **[better-asb-chrome.zip](https://github.com/niceguys72/better-asb/releases/latest/download/better-asb-chrome.zip)** from the [latest release](https://github.com/niceguys72/better-asb/releases/latest).

Unzip it into a folder you'll keep, for example `Documents/better-asb`. Chrome loads the extension from this folder every time it starts, so don't delete or move it.

### 2. Load it into Chrome

1. If you have the official asbplayer from the Chrome Web Store, turn it off first: open `chrome://extensions` and switch asbplayer off. better-asb uses the same extension ID, so having both on at once causes conflicts.
2. On `chrome://extensions`, turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the folder you unzipped into: the one that contains `manifest.json`.
4. Click the puzzle-piece icon in Chrome's toolbar and pin better-asb, so its popup is one click away.
5. Open `chrome://extensions/shortcuts` and check that **Load Japanese subtitles for this episode from Jimaku** is set to **Alt+Shift+J**. If it's blank, click the pencil and press Alt+Shift+J.

Chrome may show a "Disable developer mode extensions" message when it starts. Click the X to dismiss it; the extension keeps working.

### 3. Connect Jimaku (once)

1. Create a free account on [jimaku.cc](https://jimaku.cc), then copy your API key from [your account page](https://jimaku.cc/account).
2. Click the better-asb icon in Chrome's toolbar. Paste your key into the **Jimaku API key** field at the top and click **Done**. It's saved straight away.
3. Make sure **Auto-load** is switched on in the same place. It's on by default.

That's it. Open an episode and its subtitles load by themselves. If they don't, press **Alt+Shift+J**.

### 4. Everyday use

| You want to… | Do this |
| --- | --- |
| Watch with Japanese subtitles | Open the episode. Subtitles load by themselves. |
| Load subtitles when nothing loaded | Press **Alt+Shift+J**, or use the popup or side panel button. |
| Swap to a different subtitle file | Press **Alt+Shift+J** again on the same episode. Each press loads the next file. |
| Turn automatic loading off | Click the extension icon and switch off **Auto-load**. |
| Change your API key | Click the extension icon and click **Change key**. |
| Search Jimaku yourself | Use **Ctrl+Shift+F** (or **Load subtitles**), then **Search online subtitles**. |

To change the shortcut, open `chrome://extensions/shortcuts` and find **Load Japanese subtitles for this episode from Jimaku**.

### Updating

1. Download the newest `better-asb-chrome.zip` from the [latest release](https://github.com/niceguys72/better-asb/releases/latest).
2. Unzip it into the same folder as before, replacing the old files.
3. Open `chrome://extensions` and click the **reload** (circular arrow) icon on the better-asb card.

Your API key, settings and remembered shows are kept.

### Troubleshooting

- **Nothing loads automatically.** Automatic loading only runs when the page shows an episode number, or for shows you've already loaded from Jimaku. Press Alt+Shift+J the first time you watch a show. Also check in the popup that your key is saved and **Auto-load** is on.
- **"Couldn't find … on Jimaku".** The message shows the name that was searched. Search for the show yourself with Ctrl+Shift+F → **Search online subtitles** and pick it once; it's remembered for later episodes.
- **The wrong file was loaded.** Press Alt+Shift+J again to step through the other files for the episode.
- **The wrong show or season was loaded.** Use Ctrl+Shift+F → **Search online subtitles**, press the back arrow next to the show's name and pick the right entry. better-asb remembers the correction.
- **Alt+Shift+J does nothing.** Another extension may already use that shortcut. Set a different one at `chrome://extensions/shortcuts`.

### Built-in dictionary and Anki setup

better-asb now embeds [Yomitan](https://github.com/yomidevs/yomitan), so you can look up subtitle words and create vocabulary cards with one extension.

1. Click the extension icon and open **Dictionary & Anki setup**.
2. Click **Import Yomitan settings** and choose your settings JSON. This preserves profiles, Anki decks and note types, custom field templates, tags and pronunciation sources. Review the example card contents and click **Save changes**. Imports remain staged until you save; export your current settings first if you want a backup.
3. Drop dictionary ZIP files onto the Dictionaries section, or click **Choose ZIP files**. Each import is enabled automatically for the selected profile. Settings exports contain preferences, so import the dictionary ZIPs once into better-asb.
4. Open Anki with AnkiConnect installed. In the setup panel, test the connection, choose a deck and note type, and load its fields. Assign each field from the menus or retain custom Yomitan marker expressions. Missing note-type fields are flagged; remove an unused mapping or choose the matching note type. Save your changes.
5. Reload an open video page. Hold **Shift** over a Japanese subtitle word: it is selected and a definition popup appears. Click the popup's **+** button to add that word to Anki.

The panel includes a scan-key choice, text highlighting, popup theme, Anki connection status, tags and field previews. **Advanced dictionary settings** retains the complete Yomitan controls, including dictionary import, audio sources and custom card templates. Pronunciation audio comes from those sources; the existing better-asb subtitle-mining shortcuts still provide video audio and screenshots.

Lookup works on selectable text subtitles, including fullscreen. Image subtitles need OCR before their words can be scanned. Anki must be running when you add cards. Settings import does not install AnkiConnect or create a note type in Anki.

### Building from source (optional)

Only needed if you want to change the code. You need [Git](https://git-scm.com/downloads), [Node.js](https://nodejs.org/) 24 or newer, and pnpm 11 (`npm install -g pnpm@11`).

```bash
git clone --recurse-submodules https://github.com/niceguys72/better-asb.git
cd better-asb
pnpm install
pnpm --filter @project/extension run build
```

Existing checkouts can run `git submodule update --init --recursive`. Builds initialize the pinned Yomitan submodule when needed and prepare its browser libraries using its lockfile and the extension's Vite bundler. This needs network access on the first build; dictionary lookup itself runs locally. See [the integration notes](docs/better-asb-yomitan.md) for architecture, licensing and browser checks.

The built extension is in `extension/.output/chrome-mv3`; load that folder with **Load unpacked**. For Firefox, run `pnpm --filter @project/extension run build:firefox` instead and load `extension/.output/firefox-mv2` from `about:debugging#/runtime/this-firefox` with **Load Temporary Add-on**. The Firefox build hasn't been tested with the Jimaku changes.

---

# asbplayer

**asbplayer** is a browser-based media player and Chrome extension developed for language learners who learn their target language through subtitled media. With asbplayer, you can:

- **Easily create high-quality, multimedia flashcards** out of subtitled videos.
- **Load text-selectable subtitles onto most video sources**, including streaming sources. You can use **auto-detected subtitles** on popular streaming services like Netflix and YouTube, or your own **subtitle files**. A generic fallback subtitle detection algorithm allows asbplayer to detect subtitles on 85% of all other streaming services.
- **Seek through subtitles** using a **navigable subtitle list**.
- **Utilize customizable keyboard shortcuts** to access most of asbplayer's features.
- **Optimize language acquisition** with **playback modes** like:
    - **Condensed playback**: Skip unsubtitled sections of video.
    - **Fast-forward playback**: Fast-forward through unsubtitled sections of video.
    - **Auto-pause**: Automatically pause at the beginning or end of every subtitle.
    - **Repeat**: Automatically repeat subtitles indefinitely or for a specified number of times.
- **Use customizable recipes** to create and import immersion presets with asbplayer's rich playback features.
- **Annotate subtitles** with the help of tools such as [Yomitan](https://yomitan.wiki/)
    - **Word styling** (color/underline/outline, etc.) based on a word's status (uncollected/unknown/learning, etc.) synced from Anki, WaniKani, and/or tracked locally in asbplayer.
    - **Reading annotation** for reading displayed above each word or based on status.
    - **Accent annotation** such as pitch accent.
    - **Frequency annotation** for rank-based frequency displayed below each word or based on status.
    - **Glossary annotation** for a short definition or explanation of the word.
    - **Statistics and Comprehension** on your known words for the current media.
    - **Adaptive Playback** that uses **playback modes** and the annotation data to optimize your learning experience.
    - **Word browser** to manage local and view words synced from external sources.
    - Many more features for future releases! Some planned features include:
        - **Auto mining** on uncollected/unknown/learning words.
        - **Rich Anki Card Creation** for generating high-quality flashcards from annotated subtitles.
        - **Statistics and Comprehension** on your known words across media.

## Thanks

Thank you to everyone who has sponsored the project:

[@vivekchoksi](https://www.github.com/vivekchoksi),
[@nzarbayezid](https://www.github.com/nzarbayezid),
[@ManuJapan](https://www.github.com/ManuJapan),
AdamM,
realgoodsmiley,
Alex,
[@m4eko](https://github.com/m4eko),
Simon,
Attenius,
medyas,
[@zaerald](https://github.com/zaerald),
Suna,
[@tony7253](https://github.com/tony7253),
[@voothi](https://github.com/voothi),
kibo,
[@genericdave](https://github.com/genericdave),
Daniel,
Cristian,
Joey Potter,
[@InteractiveNinja](https://github.com/InteractiveNinja),
[@agloo](https://github.com/agloo),
[@Venous771](https://github.com/Venous771),
[@Viterkim](https://github.com/Viterkim),
Julian,
DanglingSabSuu,
[@nikkovc](https://github.com/nikkovc),
[@ganqqwerty](https://github.com/ganqqwerty),
[@mathiaslovnes](https://github.com/mathiaslovnes),
[@MF-Billings](https://github.com/MF-Billings),
[@festivity9139](https://github.com/festivity9139),
Phos,
AstralDice,
[@east825](https://github.com/east825),
[@Astr0ddity](https://github.com/Astr0ddity),
[@NirDafnai](https://github.com/NirDafnai),
[@henryfl](https://github.com/henryfl),
トム,
Peter,
[@825i](https://github.com/825i),
ags,
Vannde3,
Champ,
marcman3001,
[@vladysor](https://github.com/vladysor),
[@Otto-Deviant1904](https://github.com/Otto-Deviant1904),
[@Ayase-the-Dark](https://github.com/Ayase-the-Dark),
shiki,
kansha-gratitude

and to those who have donated privately.

Thank you to all those who have contributed to asbplayer:

[@Renji-XD](https://www.github.com/Renji-XD),
[@MatiasIslaA](https://www.github.com/MatiasIslaA),
[@cyphar](https://www.github.com/cyphar),
[@alexbofa](https://www.github.com/alexbofa),
[@Zyphdoz](https://github.com/Zyphdoz),
[@artjomsR](https://github.com/artjomsR),
[@iam6lake](https://github.com/iam6lake),
[@bpwhelan](https://github.com/bpwhelan),
[@pooksh](https://github.com/pooksh),
[@m-edlund](https://github.com/m-edlund),
[@nekorushi](https://github.com/nekorushi),
[@Viterkim](https://github.com/Viterkim),
[@s-cork](https://github.com/s-cork),
[@shekhirin](https://github.com/shekhirin),
[@ShanaryS](https://github.com/ShanaryS),
[@kayden1940](https://github.com/kayden1940),
[@eltociear](https://github.com/eltociear),
[@MarvNC](https://github.com/MarvNC),
[@mcgrizzz](https://github.com/mcgrizzz),
[@mwojick](https://github.com/mwojick),
[@kowasaur](https://github.com/kowasaur),
[@NirDafnai](https://github.com/NirDafnai),
[@miroshQa](https://github.com/miroshQa),
[@RicBent](https://github.com/RicBent),
[@fuyuka1d3su](https://github.com/fuyuka1d3su),
[@SpazzTL](https://github.com/SpazzTL),
[@mseh1128](https://github.com/mseh1128),
[@LuqueDaniel](https://github.com/LuqueDaniel),
[@agloo](https://github.com/agloo),
[@Bennycopter](https://github.com/Bennycopter),
[@extremq](https://github.com/extremq),
[@iamllama](https://github.com/iamllama),
[@danthemango](https://github.com/danthemango),
[@L-M-Sherlock](https://github.com/L-M-Sherlock),
[@Hit2Skill](https://github.com/Hit2Skill),
[@khajiitvaper2017](https://github.com/khajiitvaper2017),
[@saifkaral](https://github.com/saifkaral),
[@xwxb](https://github.com/xwxb),
[@yqmmm](https://github.com/yqmmm),
[@jprostko](https://github.com/jprostko),
[@rodrigo-suarezmajor](https://github.com/rodrigo-suarezmajor),
[@Roka20012](https://github.com/Roka20012),
[@RonzyOnGIT](https://github.com/RonzyOnGIT),
[@Dr-TNineS](https://github.com/Dr-TNineS),
[@thntx](https://github.com/thntx),
[@Otto-Deviant1904](https://github.com/Otto-Deviant1904),
[@Ayase-the-Dark](https://github.com/Ayase-the-Dark),
[@aramrw](https://github.com/aramrw),
[@steckums](https://github.com/steckums),
[@eXaminator](https://github.com/eXaminator),
[@rajpiskala](https://github.com/rajpiskala),
[@gpressutto5](https://github.com/gpressutto5),
[@chadzimmerman](https://github.com/chadzimmerman),
[@awelotta](https://github.com/awelotta),
[@0xSm0ky](https://github.com/0xSm0ky),
[@Hawkheart](https://github.com/Hawkheart),
[@JSchoreels](https://github.com/JSchoreels),
[@JayXT](https://github.com/JayXT),
[@MironPascalCaseFan](https://github.com/MironPascalCaseFan),
[@N-akashiya](https://github.com/N-akashiya),
[@NalinGHub](https://github.com/NalinGHub),
[@cbgmvinicius](https://github.com/cbgmvinicius),
[@dajiaohuang](https://github.com/dajiaohuang),
[@ilyankin](https://github.com/ilyankin),
[@joaquinmuzzi](https://github.com/joaquinmuzzi),
[@mvanhorn](https://github.com/mvanhorn),
[@5upernova-heng](https://github.com/5upernova-heng),
[@a-mcmasters](https://github.com/a-mcmasters),
[@phallander](https://github.com/phallander)

Thank you to all those who have translated asbplayer:

**Mana Tsutsumi** (Japanese, initial translation),
**kasader** (Japanese),
**Kai Böse** (German),
**Triline**, **[@nekorushi](https://github.com/nekorushi)** (Polish),
**NeverWinterSwor** (Simplified Chinese),
**[@AkihaZhang](https://github.com/AkihaZhang)** (Simplified Chinese),
**senorli** (Simplified Chinese),
**Yagxter**, **[@chatterine](https://github.com/chatterine)** (Brazilian Portuguese),
**Leo Gonzalez** (Spanish),
**[@NovaKing007](https://github.com/NovaKing007)** (Spanish),
**Yuri ([@ganqqwerty](https://github.com/ganqqwerty))** (Russian),
**Kellen (kputuhuk)** (Russian),
**Vladislav Kochetkov (vakochetkov)** (Russian),
**[@825i](https://github.com/825i)** (Finnish),
**[@Jaybird1291](https://github.com/jaybird1291)** (French),
**Tigerbabe aka Gyaru Jinsei Juku** (Korean),
**[@yaaacha](https://github.com/yaaacha)** (Indonesian),
**[@NeriSal](https://github.com/nerisal)** (Italian)

If you are a non-English native, and would like to help translate asbplayer, join the [Crowdin project](https://crowdin.com/project/asbplayer). If your language isn't there, feel free to create an issue to add it on the [issues page](https://github.com/asbplayer/asbplayer/issues).

## Contributing

Before contributing, please read the [contribution guidelines](https://github.com/asbplayer/asbplayer/blob/main/CONTRIBUTING.md).

## User guide

asbplayer's complete user guide is [here](https://docs.asbplayer.dev/docs/intro).

## Getting Started

> [!NOTE]  
> asbplayer is both a subtitle control and flashcard creation tool. If you are not interested in flashcards, and only want to use asbplayer's subtitle features, just follow step 5.

1. Install and set up a dictionary tool for your target language that allows you to do instant lookups such as [Yomitan](https://chromewebstore.google.com/detail/yomitan/likgccmbimhjbgkjambclfkhldnlhbnn).
2. Install [Anki](https://apps.ankiweb.net/), and create a deck and note type. More details on [Refold's guide](https://refold.la/roadmap/stage-1/a/anki-setup).
3. Install the [AnkiConnect](https://ankiweb.net/shared/info/2055492159) plugin for Anki.
4. [Configure](https://app.asbplayer.dev/?view=settings) asbplayer to create cards via AnkiConnect using your deck and note type.
5. Enhance a video using asbplayer and subtitle files.
    - **For streaming video:** After installing the [browser extension](https://github.com/asbplayer/asbplayer/releases/latest), drag-and-drop a subtitle file into the streaming video you want to mine.
    - **For local files:** Drag-and-drop media/subtitle files into the [asbplayer website](https://app.asbplayer.dev).

    You may have to [adjust the subtitle offset](https://docs.asbplayer.dev/docs/guides/subtitle-timing) to get the subtitles in sync.

6. When a subtitle appears that you want to mine, use <kbd>Ctrl + Shift + X</kbd> to open the flashcard creator.
7. Fill in the definition and word fields and then export the card. To fill in the definition field you may use the dictionary you installed in step 1.

## Contact

Submit bugs or feature requests from the [issues page](https://github.com/asbplayer/asbplayer/issues). Join the [Discord](https://discord.gg/ad7VAQru7m) server to talk with me and other language learners.

## Notes for AMO source code reviewers

### Environment

Use the Node.js and pnpm versions specified by `development.node` and `development.pnpm` in [`project.json`](./project.json).

### Building

```sh
# Install dependencies
pnpm install

# Builds Firefox extension to extension/.output/asbplayer-<version>-firefox.zip
pnpm --filter @project/extension exec wxt zip -b firefox

# Builds Firefox for Android extension to extension/.output/asbplayer-<version>-firefox-android.zip
pnpm --filter @project/extension exec wxt zip -b firefox-android --mv2
```

## License

asbplayer is licensed under the GNU Affero General Public License version 3 or later (AGPL-3.0-or-later). Portions of this software are licensed under the MIT License.
