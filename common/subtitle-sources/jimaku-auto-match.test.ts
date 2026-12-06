import { describe, expect, it } from 'vitest';
import {
    episodeFromFileName,
    fileTemplate,
    filesForEpisode,
    MAX_SHOW_MAPPINGS,
    parseShowHint,
    pickEntry,
    pickFile,
    showKey,
    upsertShowMapping,
} from '@project/common/subtitle-sources/jimaku-auto-match';
import type { JimakuEntry } from '@project/common/subtitle-sources';

describe('parseShowHint', () => {
    it('keeps only the series title from streaming site basenames', () => {
        expect(parseShowHint('Sousou no Frieren S01E05 - Phantoms of the Dead')).toEqual({
            title: 'Sousou no Frieren',
            season: 1,
            episode: 5,
        });
        // Netflix style: episode title follows the marker without a separator
        expect(parseShowHint('Vivy S01E05 Sing My Pleasure')).toEqual({ title: 'Vivy', season: 1, episode: 5 });
        // Plex style
        expect(parseShowHint('Dandadan · S02E03 · Title')).toEqual({ title: 'Dandadan', season: 2, episode: 3 });
    });

    it('handles fansub file names', () => {
        expect(parseShowHint('[SubsPlease] Kusuriya no Hitorigoto - 05 (1080p) [ABCD1234].mkv')).toEqual({
            title: 'Kusuriya no Hitorigoto',
            season: undefined,
            episode: 5,
        });
    });

    it('handles page titles', () => {
        expect(parseShowHint('Watch One Piece Episode 1100 English Sub - SomeSite')).toEqual({
            title: 'One Piece',
            season: undefined,
            episode: 1100,
        });
        expect(parseShowHint('Oshi no Ko Season 2 Ep. 4')).toEqual({ title: 'Oshi no Ko', season: 2, episode: 4 });
    });

    it('handles scene-style dotted names', () => {
        expect(parseShowHint('The.Ramparts.of.Ice.S02E05.1080p.WEB-DL.AAC2.0.H.264')).toEqual({
            title: 'The Ramparts of Ice',
            season: 2,
            episode: 5,
        });
        // Titles with spaces keep their dots
        expect(parseShowHint('Dr. Stone S01E02').title).toBe('Dr. Stone');
    });

    it('takes the season from a heading without an episode', () => {
        expect(parseShowHint('Koori no Jouheki 2nd Season')).toEqual({
            title: 'Koori no Jouheki',
            season: 2,
            episode: undefined,
        });
    });

    it('handles CJK titles', () => {
        expect(parseShowHint('薬屋のひとりごと 第5話')).toEqual({
            title: '薬屋のひとりごと',
            season: undefined,
            episode: 5,
        });
    });

    it('drops suffixes when there is no episode', () => {
        expect(parseShowHint('Your Name - Netflix')).toEqual({
            title: 'Your Name',
            season: undefined,
            episode: undefined,
        });
    });

    it('returns empty title for empty input', () => {
        expect(parseShowHint(undefined)).toEqual({ title: '' });
        expect(parseShowHint('  ')).toEqual({ title: '' });
    });
});

describe('showKey', () => {
    it('normalizes punctuation and case', () => {
        expect(showKey({ title: "Frieren: Beyond Journey's End" })).toBe('frieren beyond journeys end');
    });

    it('separates later seasons', () => {
        expect(showKey({ title: 'Oshi no Ko', season: 1 })).toBe('oshi no ko');
        expect(showKey({ title: 'Oshi no Ko', season: 2 })).toBe('oshi no ko|s2');
    });

    it('is undefined for empty titles', () => {
        expect(showKey({ title: ' - ' })).toBeUndefined();
    });
});

const entry = (id: number, name: string, extra: Partial<JimakuEntry> = {}): JimakuEntry => ({ id, name, ...extra });

describe('pickEntry', () => {
    it('picks the only result', () => {
        expect(pickEntry([entry(1, 'Sousou no Frieren')], { title: 'Frieren' })?.id).toBe(1);
    });

    it('picks an exact match among several', () => {
        const entries = [
            entry(1, 'Sousou no Frieren'),
            entry(2, 'Sousou no Frieren 2nd Season'),
            entry(3, 'Sousou no Frieren Mini Anime'),
        ];
        expect(pickEntry(entries, { title: 'Sousou no Frieren', season: 1, episode: 3 })?.id).toBe(1);
    });

    it('matches english names', () => {
        const entries = [
            entry(1, 'Sousou no Frieren', { english_name: "Frieren: Beyond Journey's End" }),
            entry(2, 'Something Else'),
        ];
        expect(pickEntry(entries, { title: "Frieren: Beyond Journey's End" })?.id).toBe(1);
    });

    it('picks the right later season', () => {
        const entries = [entry(1, 'Oshi no Ko'), entry(2, 'Oshi no Ko 2nd Season'), entry(3, 'Oshi no Ko 3rd Season')];
        expect(pickEntry(entries, { title: 'Oshi no Ko', season: 2 })?.id).toBe(2);
        expect(pickEntry(entries, { title: 'Oshi no Ko', season: 3 })?.id).toBe(3);
    });

    it('gives up when unclear', () => {
        const entries = [entry(1, 'Show A'), entry(2, 'Show B')];
        expect(pickEntry(entries, { title: 'Show' })).toBeUndefined();
        expect(pickEntry([], { title: 'Show' })).toBeUndefined();
    });

    it('does not pick a single result that is clearly a different season', () => {
        expect(pickEntry([entry(1, 'Oshi no Ko')], { title: 'Oshi no Ko', season: 2 })?.id).toBe(1);
        expect(pickEntry([entry(1, 'Oshi no Ko Movie')], { title: 'Oshi', season: 2 })).toBeUndefined();
    });
});

describe('episodeFromFileName', () => {
    it.each([
        ['[SubsPlease] Frieren - 05 (1080p) [ABCD].ja.srt', 5],
        ['Frieren.S01E12.WEBRip.Netflix.ja[cc].srt', 12],
        ['葬送のフリーレン 第3話.ass', 3],
        ['Frieren_07.srt', 7],
        ['Frieren 08 [1080p][x265][10bit].ass', 8],
        ['Frieren - 05v2.srt', 5],
    ])('%s -> %s', (name, episode) => {
        expect(episodeFromFileName(name)).toBe(episode);
    });

    it('returns undefined when ambiguous', () => {
        expect(episodeFromFileName('Frieren 01-28 batch.zip')).toBeUndefined();
        expect(episodeFromFileName('Frieren.srt')).toBeUndefined();
    });

    it('filters files for an episode', () => {
        const files = [{ name: 'Show - 01.srt' }, { name: 'Show - 02.srt' }, { name: 'Show batch.srt' }];
        expect(filesForEpisode(files, 2)).toEqual([{ name: 'Show - 02.srt' }]);
    });
});

describe('pickFile', () => {
    const f = (name: string) => ({ name, url: `https://jimaku.cc/${encodeURIComponent(name)}` });

    it('returns undefined for no files and picks the only file', () => {
        expect(pickFile([])).toBeUndefined();
        expect(pickFile([f('a.srt')])).toEqual({ file: f('a.srt'), confident: true });
    });

    it('prefers the release the user picked last time', () => {
        const template = fileTemplate('[Erai-raws] Frieren - 04 [1080p][Multiple Subtitle].ja.srt');
        const files = [
            f('Frieren.S01E05.WEBRip.Netflix.ja[cc].srt'),
            f('[Erai-raws] Frieren - 05 [1080p][Multiple Subtitle].ja.srt'),
            f('Frieren 05.ass'),
        ];
        expect(pickFile(files, template)).toEqual({ file: files[1], confident: true });
    });

    it('treats the same release in several formats as one confident choice, preferring srt', () => {
        const files = [f('Frieren - 05.ass'), f('Frieren - 05.srt')];
        expect(pickFile(files)).toEqual({ file: files[1], confident: true });
    });

    it('guesses without confidence between different releases', () => {
        const files = [f('Frieren.S01E05.WEBRip.Netflix.ja[cc].srt'), f('Frieren 05.srt')];
        expect(pickFile(files)).toEqual({ file: files[1], confident: false });
    });
});

describe('upsertShowMapping', () => {
    it('adds and refreshes mappings', () => {
        const a = upsertShowMapping(undefined, 'show', { entryId: 1, entryName: 'Show' }, 10);
        expect(a).toEqual({ show: { entryId: 1, entryName: 'Show', updatedAt: 10 } });
        const b = upsertShowMapping(a, 'show', { entryId: 1, entryName: 'Show', fileTemplate: 'x' }, 20);
        expect(b.show).toEqual({ entryId: 1, entryName: 'Show', fileTemplate: 'x', updatedAt: 20 });
    });

    it('evicts the oldest mappings past the limit', () => {
        let mappings = {};
        for (let i = 0; i <= MAX_SHOW_MAPPINGS; ++i) {
            mappings = upsertShowMapping(mappings, `show${i}`, { entryId: i, entryName: `${i}` }, i);
        }
        expect(Object.keys(mappings)).toHaveLength(MAX_SHOW_MAPPINGS);
        expect(mappings).not.toHaveProperty('show0');
    });
});
