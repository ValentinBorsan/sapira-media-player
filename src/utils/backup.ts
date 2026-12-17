import { AUDIO_LAB_KEY, AUDIO_LAB_PRESETS_KEY } from './audioLab';
import {
  BOOKMARKS_STORAGE_KEY,
  CLIPS_STORAGE_KEY,
  LAST_STATION_KEY,
  RADIO_SLOTS_KEY,
} from './bookmarksAndClips';
import { CINEMA_SETTINGS_KEY, MANUAL_CHAPTERS_KEY } from './cinemaPlus';
import type { SapiraLanguage, SapiraTheme } from './i18n';
import { loadSettings, saveSettings } from './settings';

const RADIO_FAVS_DESKTOP_KEY = 'sapira.radio.favorites.v1';
const RESUME_DESKTOP_KEY = 'sapira.playbackMemory.v1';
const RECENTS_DESKTOP_KEY = 'sapira.recents.v1';
const DECK_DESKTOP_KEY = 'sapira.desktop.stageDeck';
const RPM_DESKTOP_KEY = 'sapira.desktop.vinylRpm';
const GEN_COVER_DESKTOP_KEY = 'sapira.desktop.genCover';

export interface SapiraPortableBackup {
  schema: 'sapira-sync-v1';
  updatedAt: number;
  scalars: Record<string, string>;
  radioFavs: unknown[];
  bookmarks: Record<string, unknown>;
  positions: unknown[];
  recent: unknown[];
  desktop?: {
    settings?: unknown;
    savedClips?: unknown[];
    radioSlots?: unknown[];
    lastStation?: unknown;
  };
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

const HUB_TRANSFER_BASE = 'https://hybrid.sapiraplayer.com/hub/api/transfer';

export function buildPortableBackupPayload(): SapiraPortableBackup {
  const settings = loadSettings();
  const scalars: Record<string, string> = {
    'sapira.web.theme': settings.theme,
    'sapira.web.lang': settings.language,
  };

  const mappedPairs: Array<[string, string]> = [
    ['sapira.web.stageDeck', DECK_DESKTOP_KEY],
    ['sapira.web.vinylRpm', RPM_DESKTOP_KEY],
    ['sapira.web.genCoverStyle', GEN_COVER_DESKTOP_KEY],
    ['sapira.web.audioLab.v1', AUDIO_LAB_KEY],
    ['sapira.web.audioLab.presets.v1', AUDIO_LAB_PRESETS_KEY],
    ['sapira.web.cinema.settings.v1', CINEMA_SETTINGS_KEY],
    ['sapira.web.cinema.chapters.v1', MANUAL_CHAPTERS_KEY],
  ];

  for (const [webKey, deskKey] of mappedPairs) {
    const val = localStorage.getItem(deskKey);
    if (val !== null) scalars[webKey] = val;
  }

  const resumeObj = safeParse<Record<string, unknown>>(localStorage.getItem(RESUME_DESKTOP_KEY), {});
  return {
    schema: 'sapira-sync-v1',
    updatedAt: Date.now(),
    scalars,
    radioFavs: safeParse<unknown[]>(localStorage.getItem(RADIO_FAVS_DESKTOP_KEY), []),
    bookmarks: safeParse<Record<string, unknown>>(localStorage.getItem(BOOKMARKS_STORAGE_KEY), {}),
    positions: Object.entries(resumeObj),
    recent: safeParse<unknown[]>(localStorage.getItem(RECENTS_DESKTOP_KEY), []),
    desktop: {
      settings,
      savedClips: safeParse<unknown[]>(localStorage.getItem(CLIPS_STORAGE_KEY), []),
      radioSlots: safeParse<unknown[]>(localStorage.getItem(RADIO_SLOTS_KEY), []),
      lastStation: safeParse<unknown>(localStorage.getItem(LAST_STATION_KEY), null),
    },
  };
}

export function exportPortableBackupJson(): void {
  const payload = buildPortableBackupPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `sapira-backup-${stamp}.json`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function createQuickTransferCode(): Promise<{
  ok: boolean;
  code?: string;
  error?: string;
}> {
  try {
    const payload = buildPortableBackupPayload();
    const res = await fetch(`${HUB_TRANSFER_BASE}/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { ok?: boolean; code?: string; error?: string };
    if (!res.ok || !data?.ok || !data.code) {
      return { ok: false, error: data?.error || 'Nu am putut genera codul.' };
    }
    return { ok: true, code: data.code };
  } catch {
    return { ok: false, error: 'Serverul de transfer nu a răspuns.' };
  }
}

export async function claimQuickTransferCode(rawCode: string): Promise<{
  ok: boolean;
  theme?: SapiraTheme;
  language?: SapiraLanguage;
  error?: string;
}> {
  const code = rawCode.replace(/\D/g, '');
  if (code.length !== 6) {
    return { ok: false, error: 'Introdu un cod din 6 cifre.' };
  }
  try {
    const res = await fetch(`${HUB_TRANSFER_BASE}/claim?code=${encodeURIComponent(code)}`);
    const data = (await res.json()) as { ok?: boolean; payload?: unknown; error?: string };
    if (!res.ok || !data?.ok || !data.payload) {
      return { ok: false, error: data?.error || 'Cod expirat sau inexistent.' };
    }
    const applied = importPortableBackupJson(JSON.stringify(data.payload));
    if (!applied.ok) {
      return { ok: false, error: 'Datele primite nu sunt valide.' };
    }
    return applied;
  } catch {
    return { ok: false, error: 'Serverul de transfer nu a răspuns.' };
  }
}

export function importPortableBackupJson(rawText: string): {
  ok: boolean;
  theme?: SapiraTheme;
  language?: SapiraLanguage;
} {
  try {
    const parsed = JSON.parse(rawText) as Partial<SapiraPortableBackup>;
    if (!parsed || parsed.schema !== 'sapira-sync-v1') return { ok: false };

    const currentSettings = loadSettings();
    let nextTheme: SapiraTheme | undefined;
    let nextLang: SapiraLanguage | undefined;

    if (parsed.scalars && typeof parsed.scalars === 'object') {
      const th = parsed.scalars['sapira.web.theme'] as SapiraTheme | undefined;
      if (
        th &&
        ['sapphire', 'violet', 'emerald', 'amber', 'cybernova', 'monochrome', 'ambient'].includes(th)
      ) {
        nextTheme = th;
      }
      const lg = parsed.scalars['sapira.web.lang'] as SapiraLanguage | undefined;
      if (lg && ['ro', 'en', 'it'].includes(lg)) {
        nextLang = lg;
      }

      const copyPair = (webKey: string, deskKey: string) => {
        const val = parsed.scalars?.[webKey];
        if (typeof val === 'string') localStorage.setItem(deskKey, val);
      };
      copyPair('sapira.web.stageDeck', DECK_DESKTOP_KEY);
      copyPair('sapira.web.vinylRpm', RPM_DESKTOP_KEY);
      copyPair('sapira.web.genCoverStyle', GEN_COVER_DESKTOP_KEY);
      copyPair('sapira.web.audioLab.v1', AUDIO_LAB_KEY);
      copyPair('sapira.web.audioLab.presets.v1', AUDIO_LAB_PRESETS_KEY);
      copyPair('sapira.web.cinema.settings.v1', CINEMA_SETTINGS_KEY);
    }

    if (Array.isArray(parsed.radioFavs) && parsed.radioFavs.length > 0) {
      const localFavs = safeParse<Array<{ url?: string; id?: string }>>(
        localStorage.getItem(RADIO_FAVS_DESKTOP_KEY),
        []
      );
      const merged = new Map<string, unknown>();
      for (const item of [...parsed.radioFavs, ...localFavs] as Array<{
        url?: string;
        key?: string;
        name?: string;
      }>) {
        const key = item?.url || item?.key;
        if (key && !merged.has(key)) {
          merged.set(key, {
            id: key,
            name: item.name || key,
            url: item.url || key,
            country: '',
            tags: '',
            bitrate: 0,
          });
        }
      }
      localStorage.setItem(
        RADIO_FAVS_DESKTOP_KEY,
        JSON.stringify([...merged.values()].slice(0, 100))
      );
    }

    if (parsed.bookmarks && typeof parsed.bookmarks === 'object') {
      const localBm = safeParse<Record<string, unknown>>(
        localStorage.getItem(BOOKMARKS_STORAGE_KEY),
        {}
      );
      localStorage.setItem(
        BOOKMARKS_STORAGE_KEY,
        JSON.stringify({ ...parsed.bookmarks, ...localBm })
      );
    }

    if (parsed.desktop?.savedClips && Array.isArray(parsed.desktop.savedClips)) {
      localStorage.setItem(CLIPS_STORAGE_KEY, JSON.stringify(parsed.desktop.savedClips));
    }
    if (parsed.desktop?.radioSlots && Array.isArray(parsed.desktop.radioSlots)) {
      localStorage.setItem(RADIO_SLOTS_KEY, JSON.stringify(parsed.desktop.radioSlots));
    }
    if (parsed.desktop?.lastStation) {
      localStorage.setItem(LAST_STATION_KEY, JSON.stringify(parsed.desktop.lastStation));
    }

    const updated = {
      ...currentSettings,
      ...(parsed.desktop?.settings && typeof parsed.desktop.settings === 'object'
        ? (parsed.desktop.settings as Record<string, unknown>)
        : {}),
      ...(nextTheme ? { theme: nextTheme } : {}),
      ...(nextLang ? { language: nextLang } : {}),
    };
    saveSettings(updated);

    return { ok: true, theme: updated.theme, language: updated.language };
  } catch {
    return { ok: false };
  }
}
