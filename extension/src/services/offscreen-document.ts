let documentPromise: Promise<void> | undefined = undefined;

export const ensureOffscreenAudioServiceDocument = async () => {
    if (documentPromise === undefined) {
        documentPromise = offscreenAudioServiceDocumentPromise();
    }

    const promise = documentPromise;
    try {
        await promise;
    } finally {
        if (promise === documentPromise) {
            documentPromise = undefined;
        }
    }
};

// The embedded dictionary engine uses the same promise to avoid two concurrent createDocument calls.
Object.assign(globalThis, { __betterAsbEnsureOffscreen: ensureOffscreenAudioServiceDocument });

const offscreenAudioServiceDocumentPromise = async () => {
    const contexts = await browser.runtime.getContexts({
        contextTypes: [browser.runtime.ContextType.OFFSCREEN_DOCUMENT],
    });

    if (contexts.length === 0) {
        await browser.offscreen.createDocument({
            url: 'offscreen-audio-service.html',
            reasons: [browser.offscreen.Reason.USER_MEDIA, browser.offscreen.Reason.CLIPBOARD],
            justification: 'Audio recording, dictionary lookup and clipboard access',
        });
    }
};
