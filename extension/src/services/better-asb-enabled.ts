// Shared with the bundled dictionary content script in yomitan-integration.ts.
export async function betterAsbEnabled() {
    return (await browser.storage.local.get('betterAsbEnabled')).betterAsbEnabled !== false;
}
