import { afterEach, describe, expect, it, vi } from 'vitest';
import { findJimakuSubtitle } from '@project/common/subtitle-sources/jimaku-auto-find';
import type { OnlineSubtitleSourceConfig } from '@project/common/global-state';
import { fileTemplate } from '@project/common/subtitle-sources/jimaku-auto-match';

const config = (overrides: Partial<OnlineSubtitleSourceConfig> = {}): OnlineSubtitleSourceConfig => ({
    jimakuApiKey: 'key',
    jimakuSearchCategory: 'anime',
    ...overrides,
});

const mockApi = (routes: { [pathAndQuery: string]: unknown }) => {
    const requests: string[] = [];
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            const path = url.replace('https://jimaku.cc/api/', '');
            requests.push(path);
            const body = routes[path];
            return body === undefined
                ? new Response(JSON.stringify({ error: 'not found' }), { status: 404 })
                : new Response(JSON.stringify(body), { status: 200 });
        })
    );
    return requests;
};

afterEach(() => vi.unstubAllGlobals());

describe('findJimakuSubtitle', () => {
    it('needs an API key and a title', async () => {
        expect(
            (await findJimakuSubtitle({ hints: ['Show E01'], config: config({ jimakuApiKey: ' ' }), clientId: 't' }))
                .status
        ).toBe('no-api-key');
        expect((await findJimakuSubtitle({ hints: [''], config: config(), clientId: 't' })).status).toBe('no-title');
    });

    it('searches, picks the clear entry and the episode file', async () => {
        const requests = mockApi({
            'entries/search?query=Kusuriya+no+Hitorigoto': [
                { id: 7, name: 'Kusuriya no Hitorigoto' },
                { id: 8, name: 'Kusuriya no Hitorigoto 2nd Season' },
            ],
            'entries/7/files?episode=3': [{ id: 1, name: 'Kusuriya no Hitorigoto - 03.srt', url: 'u3' }],
        });
        const result = await findJimakuSubtitle({
            hints: ['Kusuriya no Hitorigoto S01E03 - Title'],
            config: config(),
            clientId: 't',
        });
        expect(result).toMatchObject({ status: 'found', entry: { id: 7 }, file: { url: 'u3' }, confident: true });
        expect(requests).toEqual(['entries/search?query=Kusuriya+no+Hitorigoto', 'entries/7/files?episode=3']);
    });

    it('skips the search for a remembered show and prefers the remembered release', async () => {
        const requests = mockApi({
            'entries/8/files?episode=4': [
                { id: 1, name: 'Kusuriya.S02E04.Netflix.ja.srt', url: 'netflix' },
                { id: 2, name: '[Group] Kusuriya no Hitorigoto S2 - 04.srt', url: 'group' },
            ],
        });
        const result = await findJimakuSubtitle({
            hints: ['Kusuriya no Hitorigoto S02E04'],
            config: config({
                jimakuShowMappings: {
                    'kusuriya no hitorigoto|s2': {
                        entryId: 8,
                        entryName: 'Kusuriya no Hitorigoto 2nd Season',
                        fileTemplate: fileTemplate('[Group] Kusuriya no Hitorigoto S2 - 03.srt'),
                        updatedAt: 0,
                    },
                },
            }),
            clientId: 't',
        });
        expect(result).toMatchObject({ status: 'found', entryWasRemembered: true, file: { url: 'group' } });
        expect(requests).toEqual(['entries/8/files?episode=4']);
    });

    it("falls back to its own episode detection when Jimaku's finds nothing", async () => {
        mockApi({
            'entries/search?query=Show': [{ id: 1, name: 'Show' }],
            'entries/1/files?episode=2': [],
            'entries/1/files': [
                { id: 1, name: 'Show_01.srt', url: 'one' },
                { id: 2, name: 'Show_02.srt', url: 'two' },
            ],
        });
        const result = await findJimakuSubtitle({ hints: ['Show Episode 2'], config: config(), clientId: 't' });
        expect(result).toMatchObject({ status: 'found', file: { url: 'two' } });
    });

    it('reports unclear entries and missing files', async () => {
        mockApi({
            'entries/search?query=Show': [
                { id: 1, name: 'Show A' },
                { id: 2, name: 'Show B' },
            ],
        });
        expect((await findJimakuSubtitle({ hints: ['Show E01'], config: config(), clientId: 't' })).status).toBe(
            'no-entry'
        );

        mockApi({
            'entries/search?query=Show': [{ id: 1, name: 'Show' }],
            'entries/1/files?episode=9': [],
            'entries/1/files': [{ id: 1, name: 'Show_01.srt', url: 'one' }],
        });
        expect((await findJimakuSubtitle({ hints: ['Show E09'], config: config(), clientId: 't' })).status).toBe(
            'no-file'
        );
    });

    it('handles a scene-style name and falls back to the page heading (Re:Anime case)', async () => {
        const requests = mockApi({
            // The English title on its own matches nothing
            'entries/search?query=The+Ramparts+of+Ice': [],
            'entries/search?query=Koori+no+Jouheki': [
                { id: 1, name: 'Koori no Jouheki', english_name: 'The Ramparts of Ice' },
                { id: 2, name: 'Koori no Jouheki 2nd Season', english_name: 'The Ramparts of Ice Season 2' },
            ],
            'entries/2/files?episode=5': [{ id: 9, name: 'Koori no Jouheki 2nd Season - 05.srt', url: 's2e5' }],
        });
        const result = await findJimakuSubtitle({
            hints: ['The.Ramparts.of.Ice.S02E05.1080p.WEB-DL', 'Koori no Jouheki 2nd Season'],
            config: config(),
            clientId: 't',
        });
        expect(result).toMatchObject({
            status: 'found',
            entry: { id: 2 },
            file: { url: 's2e5' },
            keys: ['koori no jouheki|s2'],
        });
        expect(requests).toEqual([
            'entries/search?query=The+Ramparts+of+Ice',
            'entries/search?query=Koori+no+Jouheki',
            'entries/2/files?episode=5',
        ]);
    });

    it('recognises a show remembered under any of its hints', async () => {
        const requests = mockApi({ 'entries/2/files?episode=6': [{ id: 1, name: 'ep6.srt', url: 'u6' }] });
        const result = await findJimakuSubtitle({
            hints: ['The.Ramparts.of.Ice.S02E06', 'Koori no Jouheki 2nd Season'],
            config: config({
                jimakuShowMappings: {
                    'koori no jouheki|s2': { entryId: 2, entryName: 'Koori no Jouheki 2nd Season', updatedAt: 0 },
                },
            }),
            clientId: 't',
        });
        expect(result).toMatchObject({ status: 'found', entry: { id: 2 }, file: { url: 'u6' } });
        expect(requests).toEqual(['entries/2/files?episode=6']);
    });

    it('guesses the entry only when asked to', async () => {
        const routes = {
            'entries/search?query=Show': [
                { id: 1, name: 'Show A' },
                { id: 2, name: 'Show B' },
            ],
            'entries/1/files?episode=1': [{ id: 1, name: 'a1.srt', url: 'a1' }],
        };
        mockApi(routes);
        expect((await findJimakuSubtitle({ hints: ['Show E01'], config: config(), clientId: 't' })).status).toBe(
            'no-entry'
        );
        mockApi(routes);
        expect(
            await findJimakuSubtitle({ hints: ['Show E01'], config: config(), clientId: 't', guess: true })
        ).toMatchObject({ status: 'found', entry: { id: 1 }, confident: false });
    });
});
