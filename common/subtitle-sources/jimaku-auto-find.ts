import { JimakuClient } from '@project/common/subtitle-sources/subtitle-sources';
import type { JimakuFile } from '@project/common/subtitle-sources/subtitle-sources';
import {
    filesForEpisode,
    parseShowHint,
    pickEntry,
    pickFile,
    showKey,
} from '@project/common/subtitle-sources/jimaku-auto-match';
import type { ParsedShowHint } from '@project/common/subtitle-sources/jimaku-auto-match';
import type { OnlineSubtitleSourceConfig } from '@project/common/global-state';

export const SUPPORTED_JIMAKU_EXTENSIONS = ['.srt', '.ass'];

export const isSupportedJimakuFile = (name: string) =>
    SUPPORTED_JIMAKU_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));

export type JimakuAutoFindResult =
    | {
          status: 'found';
          parsed: ParsedShowHint;
          key: string;
          entry: { id: number; name: string };
          // Whether the entry came from a remembered mapping rather than a fresh search
          entryWasRemembered: boolean;
          file: JimakuFile;
          // False when several different releases were available and one was guessed
          confident: boolean;
      }
    | { status: 'no-api-key' | 'no-title' | 'no-entry' | 'no-file'; parsed?: ParsedShowHint; key?: string };

/**
 * Finds the Jimaku subtitle file for the episode described by `hint` without user input.
 * Uses the remembered entry for the show if there is one, otherwise searches Jimaku and only
 * accepts a clear match.
 */
export const findJimakuSubtitle = async ({
    hint,
    config,
    clientId,
}: {
    hint: string;
    config: OnlineSubtitleSourceConfig;
    clientId: string;
}): Promise<JimakuAutoFindResult> => {
    if (config.jimakuApiKey.trim().length === 0) return { status: 'no-api-key' };

    const parsed = parseShowHint(hint, config.jimakuEpisodeRegex);
    const key = showKey(parsed);
    if (key === undefined) return { status: 'no-title', parsed };

    const client = new JimakuClient({ apiKey: config.jimakuApiKey, clientId });
    const mapping = config.jimakuShowMappings?.[key];
    let entry: { id: number; name: string } | undefined = mapping
        ? { id: mapping.entryId, name: mapping.entryName }
        : undefined;
    const entryWasRemembered = entry !== undefined;

    if (entry === undefined) {
        const anime = config.jimakuSearchCategory === 'drama' ? false : undefined;
        const results = (await client.searchEntries(parsed.title, anime)).data;
        const picked = pickEntry(results, parsed);
        if (picked === undefined) return { status: 'no-entry', parsed, key };
        entry = { id: picked.id, name: picked.name };
    }

    const supported = (files: JimakuFile[]) => files.filter((f) => isSupportedJimakuFile(f.name));
    let files: JimakuFile[];

    if (parsed.episode !== undefined) {
        files = supported((await client.getFiles(entry.id, { episode: parsed.episode })).data);
        if (files.length === 0) {
            // Jimaku's own episode detection missed; try ours on the full list
            files = filesForEpisode(supported((await client.getFiles(entry.id)).data), parsed.episode);
        }
    } else {
        files = supported((await client.getFiles(entry.id)).data);
    }

    const pick = pickFile(files, mapping?.fileTemplate);
    if (pick === undefined) return { status: 'no-file', parsed, key };

    // Without an episode number, a guess could be any episode of the show
    if (!pick.confident && parsed.episode === undefined) return { status: 'no-file', parsed, key };

    return {
        status: 'found',
        parsed,
        key,
        entry,
        entryWasRemembered,
        file: pick.file,
        confident: pick.confident,
    };
};
