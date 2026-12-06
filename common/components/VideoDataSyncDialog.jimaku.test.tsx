import { afterEach, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import VideoDataSyncDialog from '@project/common/components/VideoDataSyncDialog';
import { VideoDataUiOpenReason } from '@project/common';
import type { ConfirmedVideoDataSubtitleTrack } from '@project/common';
import { DefaultFileSelector } from '@project/common/file-selector';
import type { OnlineSubtitleSourceConfig } from '@project/common/global-state';
import { fileTemplate } from '@project/common/subtitle-sources/jimaku-auto-match';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
    Trans: () => null,
}));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const entries = [
    { id: 1, name: 'Sousou no Frieren' },
    { id: 2, name: 'Sousou no Frieren 2nd Season' },
];
const files = [
    { id: 10, name: 'Frieren.S01E05.WEBRip.Netflix.ja[cc].srt', url: 'https://jimaku.cc/a.srt' },
    { id: 11, name: '[Erai-raws] Sousou no Frieren - 05 [1080p].ja.srt', url: 'https://jimaku.cc/b.srt' },
];

const requests: string[] = [];
const mockJimaku = () => {
    requests.length = 0;
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            requests.push(url);
            const body = url.includes('/search') ? entries : url.includes('/files') ? files : {};
            return new Response(JSON.stringify(body), { status: 200 });
        })
    );
};

let root: Root | undefined;
afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
});

const render = async (config: Partial<OnlineSubtitleSourceConfig>, props: Record<string, unknown> = {}) => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const onConfirm = vi.fn<(tracks: ConfirmedVideoDataSubtitleTrack[]) => void>();
    const onCancel = vi.fn();
    const onOnlineSourceConfigChanged = vi.fn();
    await act(async () => {
        root!.render(
            <VideoDataSyncDialog
                open={true}
                disabled={false}
                isLoading={false}
                suggestedName="Sousou no Frieren S01E05 - Phantoms of the Dead"
                subtitleTracks={[{ id: '-', label: 'Empty', extension: 'srt' }]}
                selectedSubtitleTrackIds={['-', '-', '-']}
                defaultCheckboxState={false}
                error=""
                openReason={VideoDataUiOpenReason.userRequested}
                profiles={[]}
                onlineSubtitleSourceConfig={{
                    jimakuApiKey: 'key',
                    jimakuSearchCategory: 'anime',
                    ...config,
                }}
                clientId="test"
                hasSeenFtue={true}
                hideRememberTrackPreferenceToggle={true}
                fileSelector={new DefaultFileSelector(() => {})}
                onCancel={onCancel}
                onOpenSettings={() => {}}
                onConfirm={onConfirm}
                onSetActiveProfile={() => {}}
                onOnlineSourceConfigChanged={onOnlineSourceConfigChanged}
                onDismissFtue={() => {}}
                onOpenFiles={() => {}}
                onSubtitleTracks={() => {}}
                onSelectedSubtitleTrackIds={() => {}}
                openOnlineSearch={true}
                {...props}
            />
        );
    });
    // Let the searches and file requests settle
    for (let i = 0; i < 5; ++i) {
        await act(async () => {
            await new Promise((r) => setTimeout(r, 0));
        });
    }
    return { onConfirm, onCancel, onOnlineSourceConfigChanged };
};

const listItemTexts = () => [...document.querySelectorAll('.MuiListItemButton-root')].map((e) => e.textContent ?? '');

it('searches the series title, enters the clear match and lists the episode files', async () => {
    mockJimaku();
    await render({});

    expect(requests[0]).toContain('entries/search?query=Sousou+no+Frieren');
    expect(requests.some((r) => r.includes('entries/1/files?episode=5'))).toBe(true);
    const items = listItemTexts();
    expect(items).toHaveLength(2);
    expect(items.every((i) => i.endsWith('.srt') || i.includes('.srt'))).toBe(true);
});

it('goes straight to a remembered show and puts the usual release first', async () => {
    mockJimaku();
    await render({
        jimakuShowMappings: {
            'sousou no frieren': {
                entryId: 1,
                entryName: 'Sousou no Frieren',
                fileTemplate: fileTemplate('[Erai-raws] Sousou no Frieren - 04 [1080p].ja.srt'),
                updatedAt: 0,
            },
        },
    });

    expect(requests.some((r) => r.includes('/search'))).toBe(false);
    const items = listItemTexts();
    expect(items[0]).toContain('[Erai-raws]');
    expect(items[0]).toContain('Suggested');
});

it('loads the picked file and remembers the show without a second confirmation', async () => {
    mockJimaku();
    const { onConfirm, onCancel, onOnlineSourceConfigChanged } = await render({});

    const erai = [...document.querySelectorAll<HTMLElement>('.MuiListItemButton-root')].find((e) =>
        e.textContent?.includes('[Erai-raws]')
    )!;
    await act(async () => erai.click());
    await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
    });

    expect(onConfirm).toHaveBeenCalledTimes(1);
    const confirmed = onConfirm.mock.calls[0][0];
    expect(confirmed.some((t) => t.url === 'https://jimaku.cc/b.srt')).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();
    const mappingUpdate = onOnlineSourceConfigChanged.mock.calls.find((c) => c[0].jimakuShowMappings)?.[0];
    expect(mappingUpdate.jimakuShowMappings['sousou no frieren']).toMatchObject({
        entryId: 1,
        fileTemplate: fileTemplate(files[1].name),
    });
});

it('keeps the regular picker flow when not opened for online search', async () => {
    mockJimaku();
    await render({}, { openOnlineSearch: false });
    expect(requests).toHaveLength(0);
});
