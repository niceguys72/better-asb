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
            (await findJimakuSubtitle({ hint: 'Show E01', config: config({ jimakuApiKey: ' ' }), clientId: 't' }))
                .status
        ).toBe('no-api-key');
        expect((await findJimakuSubtitle({ hint: '', config: config(), clientId: 't' })).status).toBe('no-title');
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
            hint: 'Kusuriya no Hitorigoto S01E03 - Title',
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
            hint: 'Kusuriya no Hitorigoto S02E04',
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
        const result = await findJimakuSubtitle({ hint: 'Show Episode 2', config: config(), clientId: 't' });
        expect(result).toMatchObject({ status: 'found', file: { url: 'two' } });
    });

    it('reports unclear entries and missing files', async () => {
        mockApi({
            'entries/search?query=Show': [
                { id: 1, name: 'Show A' },
                { id: 2, name: 'Show B' },
            ],
        });
        expect((await findJimakuSubtitle({ hint: 'Show E01', config: config(), clientId: 't' })).status).toBe(
            'no-entry'
        );

        mockApi({
            'entries/search?query=Show': [{ id: 1, name: 'Show' }],
            'entries/1/files?episode=9': [],
            'entries/1/files': [{ id: 1, name: 'Show_01.srt', url: 'one' }],
        });
        expect((await findJimakuSubtitle({ hint: 'Show E09', config: config(), clientId: 't' })).status).toBe(
            'no-file'
        );
    });
});
