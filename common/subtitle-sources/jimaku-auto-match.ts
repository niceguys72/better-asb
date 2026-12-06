import { EPISODE_PATTERNS, isValidEpisodeRegex } from '@project/common/subtitle-sources/jimaku-episode-patterns';
import type { JimakuEntry, JimakuFile } from '@project/common/subtitle-sources/subtitle-sources';

/**
 * Helpers that let asbplayer pick a Jimaku entry and subtitle file without asking the user.
 *
 * The flow is:
 * 1. Parse the page's title hint into a show title, season and episode ({@link parseShowHint}).
 * 2. Resolve the Jimaku entry, preferring a remembered mapping for the show ({@link showKey}),
 *    otherwise a confident match among search results ({@link pickEntry}).
 * 3. Pick a file for the episode, preferring one shaped like the file the user chose last time
 *    for this show ({@link fileTemplate}, {@link pickFile}).
 */

export interface JimakuShowMapping {
    entryId: number;
    entryName: string;
    // Shape of the file name the user last chose for this show, with numbers replaced by '#'
    fileTemplate?: string;
    updatedAt: number;
}

export type JimakuShowMappings = { [showKey: string]: JimakuShowMapping };

export const MAX_SHOW_MAPPINGS = 200;

export interface ParsedShowHint {
    // Best guess at the show's title, suitable as a Jimaku search query
    title: string;
    season?: number;
    episode?: number;
}

const parsePositiveInt = (s: string | undefined) => {
    if (s === undefined) return undefined;
    const n = Number(s);
    return Number.isInteger(n) && n > 0 ? n : undefined;
};

// Additional episode markers beyond the ones in jimaku-episode-patterns, which only cover
// SxxExx, EPxx and CJK markers. These handle web page titles and fansub-style file names.
const EXTRA_EPISODE_PATTERNS: { regex: RegExp; parse: (capture: string) => number | undefined }[] = [
    // "Episode 5", "Ep. 5", "Ep 5"
    { regex: /\b(?:Episode|Ep\.?)\s*(\d{1,4})\b/i, parse: parsePositiveInt },
    // "[Group] Show - 05 [1080p]", "Show - 05v2"
    { regex: /\s[-–—]\s(\d{1,4})(?:v\d)?(?=$|[\s[(.])/, parse: parsePositiveInt },
    // "Show #05"
    { regex: /#(\d{1,4})\b/, parse: parsePositiveInt },
];

const SEASON_PATTERNS: RegExp[] = [
    /\bS(\d{1,2})\.?E\d{1,4}\b/i,
    /\bSeason\s*(\d{1,2})\b/i,
    /\b(\d{1,2})(?:st|nd|rd|th)\s+Season\b/i,
    /第(\d{1,2})期/,
    /\bS(\d{1,2})\b/,
];

const ROMAN_SEASONS: { [roman: string]: number } = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };

const VIDEO_EXTENSION = /\.(mkv|mp4|avi|webm|m4v|mov|ts)$/i;
const LEADING_BRACKETS = /^\s*(?:[[【(（][^\]】)）]*[\]】)）]\s*)+/;
const TRAILING_SEPARATORS = /[\s\-–—:·|.,_/]+$/;
const LEADING_SEPARATORS = /^[\s\-–—:·|.,_/]+/;
const LEADING_NOISE = /^(?:watch|stream|ver|regarder)\s+/i;
const SEASON_SUFFIX = /\s*(?:\bSeason\s*\d{1,2}\b|\b\d{1,2}(?:st|nd|rd|th)\s+Season\b|第\d{1,2}期|\bS\d{1,2}\b)\s*$/i;

/**
 * Extracts the show title, season and episode from a hint such as a page title,
 * a streaming site's "basename" ("Show S01E05 Episode Title") or a file name
 * ("[Group] Show - 05 (1080p).mkv").
 *
 * Unlike prepareHint (which strips the episode marker and keeps the rest), the title here is
 * the text *before* the episode marker, since episode titles after the marker break searches.
 */
export const parseShowHint = (hint: string | undefined, customEpisodeRegex?: string): ParsedShowHint => {
    let text = (hint ?? '').normalize('NFKC').trim();
    if (text.length === 0) return { title: '' };

    text = text.replace(VIDEO_EXTENSION, '').replace(LEADING_BRACKETS, '').replace(/_/g, ' ').trim();

    // Scene-style names ("The.Ramparts.of.Ice.S02E05.1080p") use dots instead of spaces
    if (!/\s/.test(text) && (text.match(/\./g)?.length ?? 0) >= 2) {
        text = text.replace(/\./g, ' ').trim();
    }

    let season: number | undefined;
    for (const regex of SEASON_PATTERNS) {
        const match = regex.exec(text);
        const parsed = parsePositiveInt(match?.[1]);
        if (parsed !== undefined) {
            season = parsed;
            break;
        }
    }

    const customSource = customEpisodeRegex?.trim() ?? '';
    const patterns = [
        ...(customSource.length > 0 && isValidEpisodeRegex(customSource)
            ? [{ regex: new RegExp(customSource), parse: parsePositiveInt }]
            : []),
        ...EPISODE_PATTERNS,
        ...EXTRA_EPISODE_PATTERNS,
    ];

    let episode: number | undefined;
    let title = text;

    for (const { regex, parse } of patterns) {
        const match = regex.exec(text);
        if (match?.[1] === undefined) continue;
        const parsed = parse(match[1]);
        if (parsed === undefined) continue;
        episode = parsed;
        const before = text.slice(0, match.index).replace(TRAILING_SEPARATORS, '').trim();
        // Some titles put the episode first ("#5 Show"): fall back to the text after it
        title =
            before.length > 0
                ? before
                : text
                      .slice(match.index + match[0].length)
                      .replace(LEADING_SEPARATORS, '')
                      .trim();
        break;
    }

    if (episode === undefined) {
        // No episode marker: drop " - Site name" or " - Episode title" style suffixes
        const parts = title.split(/\s[-–—|]\s/);
        title = parts[0].trim();
    }

    title = title
        .replace(LEADING_NOISE, '')
        .replace(/\s*[([（][^)\]）]*[)\]）]\s*$/, '') // trailing "(1080p)" / "[Dub]"
        .replace(TRAILING_SEPARATORS, '')
        .trim();

    // A trailing season marker belongs in `season`, not in the search query
    const withoutSeason = title.replace(SEASON_SUFFIX, '').replace(TRAILING_SEPARATORS, '').trim();
    if (withoutSeason.length > 0) title = withoutSeason;

    return { title, season, episode };
};

/** Lower-cased, punctuation-free form used for comparing titles. */
export const normalizeTitle = (s: string): string =>
    s
        .normalize('NFKC')
        .toLowerCase()
        .replace(/['’‘`´]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();

/** Key under which a show's Jimaku entry is remembered. Seasons are kept apart since Jimaku splits them. */
export const showKey = (parsed: ParsedShowHint): string | undefined => {
    const title = normalizeTitle(parsed.title);
    if (title.length === 0) return undefined;
    return parsed.season !== undefined && parsed.season > 1 ? `${title}|s${parsed.season}` : title;
};

const ordinal = (n: number) => {
    if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
    switch (n % 10) {
        case 1:
            return `${n}st`;
        case 2:
            return `${n}nd`;
        case 3:
            return `${n}rd`;
        default:
            return `${n}th`;
    }
};

const mentionsSeason = (normalizedName: string, season: number) => {
    const roman = Object.entries(ROMAN_SEASONS).find(([, n]) => n === season)?.[0];
    const patterns = [
        `season ${season}`,
        `${ordinal(season)} season`,
        `s${season}`,
        `part ${season}`,
        `第${season}期`,
        ...(roman ? [roman] : []),
    ];
    return (
        patterns.some((p) => new RegExp(`(^|\\s)${p}($|\\s)`).test(normalizedName)) ||
        new RegExp(`\\s${season}$`).test(normalizedName)
    );
};

const mentionsAnySeason = (normalizedName: string) =>
    /(^|\s)(season \d+|\d+(st|nd|rd|th) season|s\d+|part \d+|ii|iii|iv)($|\s)/.test(normalizedName) ||
    /第\d+期/.test(normalizedName);

const entryNames = (entry: JimakuEntry) =>
    [entry.name, entry.english_name, entry.japanese_name]
        .filter((n): n is string => typeof n === 'string' && n.length > 0)
        .map(normalizeTitle);

/**
 * Picks the Jimaku entry for a show from search results, or returns undefined when the
 * choice is not clear enough to make without asking.
 *
 * With `guess`, always returns the most likely entry when there are any results: the best
 * name and season match, or Jimaku's own top result when no name matches.
 */
export const pickEntry = (
    entries: JimakuEntry[],
    parsed: ParsedShowHint,
    { guess = false }: { guess?: boolean } = {}
): JimakuEntry | undefined => {
    if (entries.length === 0) return undefined;

    const query = normalizeTitle(parsed.title);
    const season = parsed.season;
    const wantsLaterSeason = season !== undefined && season > 1;

    const scored = entries.map((entry) => {
        const names = entryNames(entry);
        const exact = names.some((n) => n === query);
        const prefix = names.some((n) => n.startsWith(query) || query.startsWith(n));
        const seasonMatch = wantsLaterSeason
            ? names.some((n) => mentionsSeason(n, season))
            : !names.some(mentionsAnySeason);
        let score = 0;
        if (exact) score += 4;
        else if (prefix) score += 2;
        if (seasonMatch) score += wantsLaterSeason ? 3 : 1;
        return { entry, score, exact, prefix, seasonMatch };
    });

    if (guess) {
        // Stable sort keeps Jimaku's own ranking between equally good matches
        return [...scored].sort((a, b) => b.score - a.score)[0].entry;
    }

    if (entries.length === 1) {
        const only = scored[0];
        // A single result is almost certainly right unless it's clearly another season
        return !wantsLaterSeason || only.seasonMatch || only.exact ? only.entry : undefined;
    }

    const plausible = scored.filter((s) => s.exact || s.prefix).sort((a, b) => b.score - a.score);
    if (plausible.length === 0) return undefined;
    if (plausible.length === 1) return plausible[0].entry;
    if (plausible[0].score > plausible[1].score && (plausible[0].exact || plausible[0].seasonMatch)) {
        return plausible[0].entry;
    }

    return undefined;
};

const stripExtension = (name: string) => name.replace(/\.[a-z0-9]{2,4}$/i, '');

/** File name with every number replaced by '#', so e.g. episode 4 and episode 5 of the same release look identical. */
export const fileTemplate = (fileName: string): string =>
    stripExtension(fileName.normalize('NFKC').toLowerCase())
        .replace(/\d+/g, '#')
        .replace(/[\s_.]+/g, ' ')
        .trim();

const templateTokens = (template: string) =>
    new Set(
        template
            .split(/[^\p{L}\p{N}#]+/u)
            .map((t) => t.trim())
            .filter((t) => t.length > 0 && t !== '#')
    );

const leadingGroup = (template: string) => /^\s*[[【(]([^\]】)]+)[\]】)]/.exec(template)?.[1];

export const templateSimilarity = (a: string, b: string): number => {
    if (a === b) return 1;
    const ta = templateTokens(a);
    const tb = templateTokens(b);
    if (ta.size === 0 || tb.size === 0) return 0;
    let shared = 0;
    for (const t of ta) if (tb.has(t)) shared++;
    let score = shared / (ta.size + tb.size - shared);
    // Same release group is a strong signal even when episode titles differ
    const ga = leadingGroup(a);
    if (ga !== undefined && ga === leadingGroup(b)) score = Math.min(0.99, score + 0.3);
    return score;
};

/**
 * Pulls the episode number out of a subtitle file name, or undefined when it can't be
 * determined unambiguously.
 */
export const episodeFromFileName = (fileName: string): number | undefined => {
    const name = stripExtension(fileName.normalize('NFKC')).replace(LEADING_BRACKETS, ' ').replace(/_/g, ' ');
    for (const { regex, parse } of [...EPISODE_PATTERNS, ...EXTRA_EPISODE_PATTERNS]) {
        const match = regex.exec(name);
        if (match?.[1] === undefined) continue;
        const parsed = parse(match[1]);
        if (parsed !== undefined) return parsed;
    }

    // Fall back to a lone 1-3 digit number that isn't a resolution, codec, bit depth or similar
    const candidates = [...name.matchAll(/(?<![\p{L}\d.])(\d{1,3})(?![\d.]|p\b|bit|fps|ch\b|k\b)/giu)]
        .map((m) => parsePositiveInt(m[1]))
        .filter((n): n is number => n !== undefined);
    const distinct = [...new Set(candidates)];
    return distinct.length === 1 ? distinct[0] : undefined;
};

/** Files whose name clearly belongs to the given episode. Files with no detectable episode are dropped. */
export const filesForEpisode = <T extends { name: string }>(files: T[], episode: number): T[] =>
    files.filter((f) => episodeFromFileName(f.name) === episode);

export interface FilePick<T> {
    file: T;
    // True when the pick doesn't rely on guessing between several unrelated files
    confident: boolean;
}

const extensionRank = (name: string) => (name.toLowerCase().endsWith('.srt') ? 0 : 1);

/**
 * Picks which of an episode's files to load. Prefers the file most like the one the user
 * chose last time for this show; otherwise prefers .srt, then the shortest name (usually the
 * "plain" release rather than a variant with extra tags).
 */
export const pickFile = <T extends JimakuFile | { name: string; url: string }>(
    files: T[],
    preferredTemplate?: string
): FilePick<T> | undefined => {
    if (files.length === 0) return undefined;
    if (files.length === 1) return { file: files[0], confident: true };

    if (preferredTemplate !== undefined && preferredTemplate.length > 0) {
        const ranked = files
            .map((file) => ({ file, similarity: templateSimilarity(fileTemplate(file.name), preferredTemplate) }))
            .sort((a, b) => b.similarity - a.similarity || extensionRank(a.file.name) - extensionRank(b.file.name));
        if (ranked[0].similarity >= 0.5) {
            return { file: ranked[0].file, confident: true };
        }
    }

    // Same subtitles in several formats count as one choice
    const distinctReleases = new Set(files.map((f) => fileTemplate(f.name)));
    const sorted = [...files].sort(
        (a, b) => extensionRank(a.name) - extensionRank(b.name) || a.name.length - b.name.length
    );
    return { file: sorted[0], confident: distinctReleases.size === 1 };
};

/** Adds or refreshes a show mapping, dropping the least recently used ones past the limit. */
export const upsertShowMapping = (
    mappings: JimakuShowMappings | undefined,
    key: string,
    mapping: Omit<JimakuShowMapping, 'updatedAt'>,
    now: number = Date.now()
): JimakuShowMappings => {
    const next: JimakuShowMappings = { ...(mappings ?? {}), [key]: { ...mapping, updatedAt: now } };
    const keys = Object.keys(next);
    if (keys.length > MAX_SHOW_MAPPINGS) {
        keys.sort((a, b) => next[a].updatedAt - next[b].updatedAt)
            .slice(0, keys.length - MAX_SHOW_MAPPINGS)
            .forEach((k) => delete next[k]);
    }
    return next;
};
