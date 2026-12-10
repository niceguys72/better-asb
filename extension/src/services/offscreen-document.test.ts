import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensureOffscreenAudioServiceDocument } from '@/services/offscreen-document';

afterEach(() => vi.unstubAllGlobals());

describe('shared offscreen document', () => {
    it('coalesces concurrent dictionary and recording requests', async () => {
        const createDocument = vi.fn(async () => undefined);
        vi.stubGlobal('browser', {
            runtime: { getContexts: vi.fn(async () => []), ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' } },
            offscreen: { createDocument, Reason: { USER_MEDIA: 'USER_MEDIA', CLIPBOARD: 'CLIPBOARD' } },
        });
        await Promise.all([ensureOffscreenAudioServiceDocument(), ensureOffscreenAudioServiceDocument()]);
        expect(createDocument).toHaveBeenCalledTimes(1);
        expect(createDocument).toHaveBeenCalledWith(
            expect.objectContaining({
                url: 'offscreen-audio-service.html',
                reasons: ['USER_MEDIA', 'CLIPBOARD'],
            })
        );
    });
    it('recreates a document discarded by Chrome instead of retaining a completed promise', async () => {
        const createDocument = vi.fn(async () => undefined);
        const getContexts = vi
            .fn()
            .mockResolvedValueOnce([{ documentUrl: 'offscreen-audio-service.html' }])
            .mockResolvedValueOnce([]);
        vi.stubGlobal('browser', {
            runtime: { getContexts, ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' } },
            offscreen: { createDocument, Reason: { USER_MEDIA: 'USER_MEDIA', CLIPBOARD: 'CLIPBOARD' } },
        });
        await ensureOffscreenAudioServiceDocument();
        await ensureOffscreenAudioServiceDocument();
        expect(createDocument).toHaveBeenCalledTimes(1);
    });
});
