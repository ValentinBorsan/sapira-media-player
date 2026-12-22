/**
 * Sapira Stories Edition — Persistent state for Podcasts & Audiobooks.
 * Stores: last active subtab, listening history, podcast favorites,
 * audiobook chapter progress, and real duration-based book progress.
 * Never fabricates durations, chapters, or progress percentages.
 */

export type StoriesSubtab = 'podcast' | 'audiobook';

export interface StoriesHistoryEntry {
  id: string;
  kind: StoriesSubtab;
  title: string;
  subtitle: string; // show name or book author
  bookOrShowTitle?: string;
  audioUrl: string;
  coverUrl?: string;
  durationSec?: number;
  positionSec: number;
  updatedAt: number;
  chapterIndex?: number;
  chapterCount?: number;
  bookId?: string;
  feedUrl?: string;
}

export interface AudiobookChapterProgress {
  audioUrl: string;
  positionSec: number;
  durationSec: number;
  completed: boolean;
  updatedAt: number;
}

export interface AudiobookProgressRecord {
  bookId: string;
  title: string;
  author: string;
  coverUrl?: string;
  totalChapters: number;
  lastChapterUrl: string;
  lastChapterIndex: number;
  lastPositionSec: number;
  updatedAt: number;
  chapters: Record<string, AudiobookChapterProgress>;
}

const LAST_TAB_KEY = 'sapira.stories.lastTab.v1';
const HISTORY_KEY = 'sapira.stories.history.v1';
const PODCAST_FAVS_KEY = 'sapira.stories.podcastFavs.v1';
const AUDIOBOOK_PROGRESS_KEY = 'sapira.stories.audiobookProgress.v1';

export function loadLastStoriesSubtab(): StoriesSubtab {
  try {
    const v = localStorage.getItem(LAST_TAB_KEY);
    return v === 'audiobook' ? 'audiobook' : 'podcast';
  } catch {
    return 'podcast';
  }
}

export function saveLastStoriesSubtab(tab: StoriesSubtab): void {
  try {
    localStorage.setItem(LAST_TAB_KEY, tab);
  } catch {
    // ignore storage quota errors
  }
}

export function loadStoriesHistory(): StoriesHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoriesHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordStoriesHistory(entry: Omit<StoriesHistoryEntry, 'updatedAt'>): StoriesHistoryEntry[] {
  const list = loadStoriesHistory().filter((item) => item.audioUrl !== entry.audioUrl);
  const next: StoriesHistoryEntry[] = [
    { ...entry, updatedAt: Date.now() },
    ...list,
  ].slice(0, 60);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadPodcastFavorites(): string[] {
  try {
    const raw = localStorage.getItem(PODCAST_FAVS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function togglePodcastFavorite(feedUrl: string): string[] {
  const cur = loadPodcastFavorites();
  const exists = cur.includes(feedUrl);
  const next = exists ? cur.filter((u) => u !== feedUrl) : [feedUrl, ...cur].slice(0, 120);
  try {
    localStorage.setItem(PODCAST_FAVS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadAudiobookProgressMap(): Record<string, AudiobookProgressRecord> {
  try {
    const raw = localStorage.getItem(AUDIOBOOK_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, AudiobookProgressRecord>) : {};
  } catch {
    return {};
  }
}

export function updateAudiobookChapterProgress(params: {
  bookId: string;
  title: string;
  author: string;
  coverUrl?: string;
  totalChapters: number;
  chapterUrl: string;
  chapterIndex: number;
  positionSec: number;
  durationSec: number;
}): Record<string, AudiobookProgressRecord> {
  const map = loadAudiobookProgressMap();
  const prev = map[params.bookId];
  const safeDur = Number.isFinite(params.durationSec) && params.durationSec > 0 ? params.durationSec : 0;
  const safePos = Number.isFinite(params.positionSec) && params.positionSec >= 0 ? params.positionSec : 0;
  const completed = safeDur > 15 && safePos >= safeDur - 8;

  const chapters: Record<string, AudiobookChapterProgress> = {
    ...(prev?.chapters ?? {}),
    [params.chapterUrl]: {
      audioUrl: params.chapterUrl,
      positionSec: safePos,
      durationSec: safeDur || prev?.chapters?.[params.chapterUrl]?.durationSec || 0,
      completed: completed || Boolean(prev?.chapters?.[params.chapterUrl]?.completed),
      updatedAt: Date.now(),
    },
  };

  map[params.bookId] = {
    bookId: params.bookId,
    title: params.title,
    author: params.author,
    coverUrl: params.coverUrl ?? prev?.coverUrl,
    totalChapters: Math.max(params.totalChapters, prev?.totalChapters ?? 0),
    lastChapterUrl: params.chapterUrl,
    lastChapterIndex: params.chapterIndex,
    lastPositionSec: safePos,
    updatedAt: Date.now(),
    chapters,
  };

  try {
    localStorage.setItem(AUDIOBOOK_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
  return map;
}

/**
 * Computes real book progress strictly from real chapter durations.
 * Returns null if chapter durations are missing so we never fabricate percentages.
 */
export function computeRealBookProgress(
  chapters: Array<{ audioUrl: string; durationSec: number }>,
  record?: AudiobookProgressRecord
): { ratio: number; listenedSec: number; totalSec: number } | null {
  if (!chapters.length) return null;
  // Require real positive duration for every chapter to compute an accurate total
  if (chapters.some((ch) => !Number.isFinite(ch.durationSec) || ch.durationSec <= 0)) {
    return null;
  }
  let totalSec = 0;
  let listenedSec = 0;
  for (const ch of chapters) {
    totalSec += ch.durationSec;
    const saved = record?.chapters?.[ch.audioUrl];
    if (saved) {
      if (saved.completed) {
        listenedSec += ch.durationSec;
      } else {
        listenedSec += Math.min(ch.durationSec, Math.max(0, saved.positionSec));
      }
    }
  }
  if (totalSec <= 0) return null;
  return {
    ratio: Math.min(1, Math.max(0, listenedSec / totalSec)),
    listenedSec,
    totalSec,
  };
}
