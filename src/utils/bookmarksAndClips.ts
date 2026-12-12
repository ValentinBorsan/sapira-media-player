import type { StoredRadioStation } from '../components/EmptyStage';
import type { TimelineBookmark } from '../components/PlayerControls';

export const BOOKMARKS_STORAGE_KEY = 'sapira.desktop.bookmarks.v1';
export const CLIPS_STORAGE_KEY = 'sapira.desktop.savedSegments.v1';
export const LAST_STATION_KEY = 'sapira.desktop.lastStation.v1';
export const RADIO_SLOTS_KEY = 'sapira.desktop.radioSlots.v1';

export interface FileBookmarkGroup {
  name: string;
  items: TimelineBookmark[];
}

export type BookmarksMap = Record<string, FileBookmarkGroup>;

export interface SavedAbClip {
  id: string;
  path: string;
  fileName: string;
  name: string;
  a: number;
  b: number;
  createdAt: number;
}

export interface RadioQuickSlot {
  name: string;
  url: string;
  country?: string;
  artist?: string;
}

export function loadBookmarksMap(): BookmarksMap {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as BookmarksMap;
  } catch {
    return {};
  }
}

export function saveBookmarksMap(map: BookmarksMap): void {
  try {
    localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function addBookmarkForTrack(
  map: BookmarksMap,
  trackKey: string,
  trackName: string,
  time: number,
  label?: string
): BookmarksMap {
  const existing = map[trackKey]?.items ?? [];
  if (existing.some((x) => Math.abs(x.time - time) < 0.8)) {
    return map;
  }
  const items = [...existing, { time: Math.round(time * 10) / 10, label }]
    .sort((a, b) => a.time - b.time)
    .slice(0, 30);
  const next: BookmarksMap = {
    ...map,
    [trackKey]: { name: trackName, items },
  };
  saveBookmarksMap(next);
  return next;
}

export function removeBookmarkForTrack(
  map: BookmarksMap,
  trackKey: string,
  time: number
): BookmarksMap {
  const group = map[trackKey];
  if (!group) return map;
  const items = group.items.filter((x) => Math.abs(x.time - time) > 0.05);
  const next = { ...map };
  if (items.length === 0) delete next[trackKey];
  else next[trackKey] = { ...group, items };
  saveBookmarksMap(next);
  return next;
}

export function loadSavedClips(): SavedAbClip[] {
  try {
    const raw = localStorage.getItem(CLIPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SavedAbClip[]) : [];
  } catch {
    return [];
  }
}

export function saveSavedClips(clips: SavedAbClip[]): void {
  try {
    localStorage.setItem(CLIPS_STORAGE_KEY, JSON.stringify(clips.slice(0, 100)));
  } catch {
    // ignore
  }
}

export function loadLastStation(): StoredRadioStation | null {
  try {
    const raw = localStorage.getItem(LAST_STATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredRadioStation;
    return parsed?.name && parsed?.url ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLastStation(station: StoredRadioStation): void {
  try {
    localStorage.setItem(LAST_STATION_KEY, JSON.stringify(station));
  } catch {
    // ignore
  }
}

export function loadRadioSlots(): Array<RadioQuickSlot | null> {
  try {
    const raw = localStorage.getItem(RADIO_SLOTS_KEY);
    if (!raw) return Array.from({ length: 6 }, () => null);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return Array.from({ length: 6 }, () => null);
    return Array.from({ length: 6 }, (_, i) => {
      const s = parsed[i];
      return s && typeof s.name === 'string' && typeof s.url === 'string' ? s : null;
    });
  } catch {
    return Array.from({ length: 6 }, () => null);
  }
}

export function saveRadioSlots(slots: Array<RadioQuickSlot | null>): void {
  try {
    localStorage.setItem(RADIO_SLOTS_KEY, JSON.stringify(slots.slice(0, 6)));
  } catch {
    // ignore
  }
}

export function serializeM3U(tracks: Array<{ path: string; name: string }>): string {
  const lines = ['#EXTM3U'];
  for (const t of tracks) {
    lines.push(`#EXTINF:-1,${t.name.replace(/\r?\n/g, ' ')}`);
    lines.push(t.path);
  }
  return lines.join('\n') + '\n';
}

export function parseM3U(content: string): Array<{ path: string; title?: string }> {
  const out: Array<{ path: string; title?: string }> = [];
  let pendingTitle: string | undefined;
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const comma = line.indexOf(',');
      if (comma >= 0) pendingTitle = line.slice(comma + 1).trim();
      continue;
    }
    if (line.startsWith('#')) continue;
    out.push({ path: line, title: pendingTitle });
    pendingTitle = undefined;
  }
  return out;
}

export async function exportAudioSegmentToWav(
  sourceUrl: string,
  startSec: number,
  endSec: number,
  baseName: string
): Promise<boolean> {
  try {
    const dur = Math.min(180, Math.max(0.2, endSec - startSec));
    const resp = await fetch(sourceUrl);
    if (!resp.ok) return false;
    const arrayBuf = await resp.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const decodeCtx = new AudioCtx();
    let decoded: AudioBuffer;
    try {
      decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
    } finally {
      await decodeCtx.close().catch(() => {});
    }

    const sr = decoded.sampleRate;
    const numCh = Math.min(2, decoded.numberOfChannels);
    const startSample = Math.max(0, Math.min(decoded.length - 1, Math.floor(startSec * sr)));
    const frameCount = Math.max(1, Math.min(decoded.length - startSample, Math.floor(dur * sr)));

    const dataSize = frameCount * numCh * 2;
    const wav = new ArrayBuffer(44 + dataSize);
    const view = new DataView(wav);
    const writeStr = (off: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * numCh * 2, true);
    view.setUint16(32, numCh * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    const channels = Array.from({ length: numCh }, (_, c) => decoded.getChannelData(c));
    let offset = 44;
    for (let i = 0; i < frameCount; i++) {
      for (let c = 0; c < numCh; c++) {
        const s = Math.max(-1, Math.min(1, channels[c][startSample + i] ?? 0));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }

    const blob = new Blob([wav], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const clean = baseName.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 48) || 'sapira_clip';
    a.href = url;
    a.download = `${clean}_${Math.round(startSec)}s-${Math.round(endSec)}s.wav`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  } catch {
    return false;
  }
}
