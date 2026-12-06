import { afterEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import type { OnlineSubtitleSourceConfig } from '@project/common/global-state';

const stored: { config: OnlineSubtitleSourceConfig } = {
    config: { jimakuApiKey: '', jimakuSearchCategory: 'anime' },
};

vi.mock('@/services/extension-global-state-provider', () => ({
    ExtensionGlobalStateProvider: class {
        async get() {
            return { onlineSubtitleSourceConfig: { ...stored.config } };
        }
        onUpdated() {
            return () => {};
        }
        async updateWithLocking(_key: string, mutate: (state: OnlineSubtitleSourceConfig) => boolean) {
            const next = { ...stored.config };
            if (mutate(next)) stored.config = next;
        }
    },
}));

const { default: JimakuPopupSettings } = await import('@/ui/components/JimakuPopupSettings');

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = '';
});

const render = async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root!.render(<JimakuPopupSettings shortcut="Alt+Shift+J" />));
    await act(async () => {});
};

const typeInto = async (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
};

const button = (label: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent === label) as HTMLButtonElement;

it('asks for the key, keeps the field open while typing, and saves it', async () => {
    stored.config = { jimakuApiKey: '', jimakuSearchCategory: 'anime' };
    await render();

    const input = document.querySelector('input') as HTMLInputElement;
    expect(input.type).toBe('password');
    await typeInto(input, 'a');
    // Still editing after the first character
    expect(document.querySelector('input[type="password"]')).not.toBeNull();
    await typeInto(input, 'abc123');
    expect(stored.config.jimakuApiKey).toBe('abc123');

    await act(async () => button('Done').click());
    expect(document.body.textContent).toContain('Jimaku connected · Alt+Shift+J loads subtitles');
});

it('shows a connected line with the auto-load switch when a key is saved', async () => {
    stored.config = { jimakuApiKey: 'saved', jimakuSearchCategory: 'anime', jimakuAutoLoad: true };
    await render();

    expect(document.body.textContent).toContain('Jimaku connected');
    const autoLoad = document.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(autoLoad.checked).toBe(true);
    await act(async () => autoLoad.click());
    expect(stored.config.jimakuAutoLoad).toBe(false);

    await act(async () => button('Change key').click());
    expect((document.querySelector('input[type="password"]') as HTMLInputElement).value).toBe('saved');
});
