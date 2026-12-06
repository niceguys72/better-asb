import { JimakuClient } from '@project/common/subtitle-sources/subtitle-sources';
import type { JimakuEntry, JimakuFile } from '@project/common/subtitle-sources/subtitle-sources';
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
          // The hint the show was identified from
          parsed: ParsedShowHint;
          // Keys to remember the show under: the hint that identified it. Generic hints (such as
          // an embedded player's title) are left out so they can't later match another show.
          keys: string[];
          entry: { id: number; name: string };
          // Whether the entry came from a remembered mapping rather than a fresh search
          entryWasRemembered: boolean;
          file: JimakuFile;
          // Every file for the episode, best first (starts with `file`)
          files: JimakuFile[];
          // False when the file or entry was a guess among several options
          confident: boolean;
      }
    | {
          status: 'no-api-key' | 'no-title' | 'no-entry' | 'no-file';
          parsed?: ParsedShowHint;
      };

/**
 * Turns the hints into candidate shows. The episode and season are shared between hints, since
 * one hint (e.g. a video file name) may have the episode while another (e.g. the page heading)
 * has the cleaner title.
 */
export const showCandidates = (hints: (string | undefined)[], customEpisodeRegex?: string): ParsedShowHint[] => {
    const parsed = hints
        .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
        .map((h) => parseShowHint(h, customEpisodeRegex))
        .filter((p) => showKey(p) !== undefined);
    const episode = parsed.find((p) => p.episode !== undefined)?.episode;
    const season = parsed.find((p) => p.season !== undefined)?.season;
    const seen = new Set<string>();
    const candidates: ParsedShowHint[] = [];

    for (const p of parsed) {
        const candidate = { title: p.title, season: p.season ?? season, episode: p.episode ?? episode };
        const key = showKey(candidate)!;
        if (seen.has(key)) continue;
        seen.add(key);
        candidates.push(candidate);
    }

    return candidates;
};

/**
 * Finds the Jimaku subtitle file for the episode described by `hints` (most reliable first)
 * without user input. Uses the remembered entry for the show if there is one, otherwise searches
 * Jimaku for each hint's title and accepts only a clear match, unless `guess` is set.
 */
export const findJimakuSubtitle = async ({
    hints,
    config,
    clientId,
    guess = false,
}: {
    hints: (string | undefined)[];
    config: OnlineSubtitleSourceConfig;
    clientId: string;
    guess?: boolean;
}): Promise<JimakuAutoFindResult> => {
    if (config.jimakuApiKey.trim().length === 0) return { status: 'no-api-key' };

    const candidates = showCandidates(hints, config.jimakuEpisodeRegex);
    if (candidates.length === 0) return { status: 'no-title' };

    const client = new JimakuClient({ apiKey: config.jimakuApiKey, clientId });

    let parsed = candidates[0];
    let entry: { id: number; name: string } | undefined;
    let fileTemplate: string | undefined;
    let entryWasRemembered = false;
    let entryIsGuess = false;

    for (const candidate of candidates) {
        const mapping = config.jimakuShowMappings?.[showKey(candidate)!];
        if (mapping !== undefined) {
            parsed = candidate;
            entry = { id: mapping.entryId, name: mapping.entryName };
            fileTemplate = mapping.fileTemplate;
            entryWasRemembered = true;
            break;
        }
    }

    if (entry === undefined) {
        const anime = config.jimakuSearchCategory === 'drama' ? false : undefined;
        const searchResults = new Map<string, JimakuEntry[]>();
        const search = async (title: string) => {
            let results = searchResults.get(title);
            if (results === undefined) {
                results = (await client.searchEntries(title, anime)).data;
                searchResults.set(title, results);
            }
            return results;
        };

        for (const candidate of candidates) {
            const picked = pickEntry(await search(candidate.title), candidate);
            if (picked !== undefined) {
                parsed = candidate;
                entry = { id: picked.id, name: picked.name };
                break;
            }
        }

        if (entry === undefined && guess) {
            for (const candidate of candidates) {
                const picked = pickEntry(await search(candidate.title), candidate, { guess: true });
                if (picked !== undefined) {
                    parsed = candidate;
                    entry = { id: picked.id, name: picked.name };
                    entryIsGuess = true;
                    break;
                }
            }
        }
    }

    if (entry === undefined) return { status: 'no-entry', parsed };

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

    const pick = pickFile(files, fileTemplate);
    if (pick === undefined) return { status: 'no-file', parsed };

    // Without an episode number, a guess could be any episode of the show
    if (!pick.confident && parsed.episode === undefined) return { status: 'no-file', parsed };

    return {
        status: 'found',
        parsed,
        keys: [showKey(parsed)!],
        entry,
        entryWasRemembered,
        file: pick.file,
        files: [pick.file, ...files.filter((f) => f !== pick.file)],
        confident: pick.confident && !entryIsGuess,
    };
};
