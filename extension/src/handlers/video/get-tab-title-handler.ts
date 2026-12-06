import type { Command, Message } from '@project/common';

/**
 * Tells a video's content script the title of the tab it's in. Videos are often inside
 * embedded players whose own document title says nothing about what's playing.
 */
export default class GetTabTitleHandler {
    get sender() {
        return 'asbplayer-video';
    }

    get command() {
        return 'get-tab-title';
    }

    handle(_command: Command<Message>, sender: Browser.runtime.MessageSender, sendResponse: (response?: any) => void) {
        sendResponse({ title: sender.tab?.title });
        return false;
    }
}
