import type { AudioMetadata, MediaProbeResult, MediaTrack } from '../types/media';
import type { SapiraLanguage } from './i18n';
import type { ResonanceSceneId } from './settings';

// ── Official Extension IDs (v1.1.0 — Graphite removed) ────────────────────
export const EXT_ID_SESSIONS = 'org.sapira.sessions';
export const EXT_ID_SEASONS = 'org.sapira.seasons';
export const EXT_ID_MEDIA_INSPECTOR = 'org.sapira.media-inspector';

export type OfficialExtensionId =
  | typeof EXT_ID_SESSIONS
  | typeof EXT_ID_SEASONS
  | typeof EXT_ID_MEDIA_INSPECTOR;

export const OFFICIAL_EXTENSION_IDS: readonly OfficialExtensionId[] = [
  EXT_ID_SESSIONS,
  EXT_ID_SEASONS,
  EXT_ID_MEDIA_INSPECTOR,
];

// ── 1. Sapira Seasons — Calendar, Preferences & Safe Layout ───────────────
export type SeasonEdition = 'spring' | 'summer' | 'autumn' | 'winter' | 'christmas';
export type SeasonMode = 'auto' | 'manual';
export type SeasonIntensity = 'subtle' | 'normal' | 'festive';
export type SeasonSurface = 'home' | 'music' | 'radio' | 'indie' | 'podcast' | 'audiobook' | 'other';
export type SeasonAnchor = 'top-right' | 'bottom-left' | 'top-left';

export interface SeasonsSettings {
  mode: SeasonMode;
  season: SeasonEdition;
  intensity: SeasonIntensity;
  animated: boolean;
  christmas: boolean;
}

export interface SeasonPlacement {
  asset: string;
  anchor: SeasonAnchor;
}

export interface ResolvedSeasons {
  season: SeasonEdition;
  visible: boolean;
  intensity: SeasonIntensity;
  animated: boolean;
  placements: SeasonPlacement[];
}

export const SEASONS_EDITIONS: readonly SeasonEdition[] = [
  'spring',
  'summer',
  'autumn',
  'winter',
  'christmas',
];

export const DEFAULT_SEASONS_SETTINGS: SeasonsSettings = {
  mode: 'auto',
  season: 'winter',
  intensity: 'subtle',
  animated: false,
  christmas: true,
};

export const SEASONS_LAYOUT: Record<SeasonEdition, readonly [string, string, string]> = {
  spring: ['spring-blossom-sprig.webp', 'spring-magnolia.webp', 'spring-green-sprig.webp'],
  summer: ['summer-parasol.webp', 'summer-shells.webp', 'summer-sun.webp'],
  autumn: ['autumn-maple.webp', 'autumn-oak.webp', 'autumn-leaf-sprig.webp'],
  winter: ['winter-snowflake.webp', 'winter-fir.webp', 'winter-crystal.webp'],
  christmas: ['christmas-bauble.webp', 'christmas-bauble-cluster.webp', 'christmas-evergreen.webp'],
};

const SAFE_SURFACES = new Set<SeasonSurface>([
  'home',
  'music',
  'radio',
  'indie',
  'podcast',
  'audiobook',
]);
const SEASON_ANCHORS: readonly SeasonAnchor[] = ['top-right', 'bottom-left', 'top-left'];
const INTENSITY_COUNTS: Record<SeasonIntensity, number> = { subtle: 1, normal: 2, festive: 3 };

const SEASONS_STORAGE_KEY = 'sapira.seasons.v1';

/** Northern hemisphere meteorological seasons using local system calendar (not UTC). */
export function getSeasonForDate(date: Date = new Date(), christmas = true): SeasonEdition {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  if (christmas && (m === 12 || (m === 1 && d <= 6))) return 'christmas';
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

export function loadSeasonsSettings(): SeasonsSettings {
  try {
    const raw = localStorage.getItem(SEASONS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SEASONS_SETTINGS };
    const parsed = JSON.parse(raw) as { schemaVersion?: number; settings?: Partial<SeasonsSettings> };
    const s = parsed?.settings ?? (parsed as Partial<SeasonsSettings>);
    return {
      mode: s.mode === 'manual' ? 'manual' : 'auto',
      season: SEASONS_EDITIONS.includes(s.season as SeasonEdition)
        ? (s.season as SeasonEdition)
        : DEFAULT_SEASONS_SETTINGS.season,
      intensity:
        s.intensity === 'normal' || s.intensity === 'festive' ? s.intensity : 'subtle',
      animated: s.animated === true,
      christmas: typeof s.christmas === 'boolean' ? s.christmas : true,
    };
  } catch {
    return { ...DEFAULT_SEASONS_SETTINGS };
  }
}

export function saveSeasonsSettings(settings: SeasonsSettings): SeasonsSettings {
  try {
    localStorage.setItem(
      SEASONS_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 1, settings })
    );
  } catch {
    // ignore quota errors
  }
  return settings;
}

export function resetSeasonsSettings(): SeasonsSettings {
  return saveSeasonsSettings({ ...DEFAULT_SEASONS_SETTINGS });
}

export function resolveSeasonsDecoration(
  settings: SeasonsSettings,
  context: {
    surface: SeasonSurface;
    fullscreen?: boolean;
    bigScreen?: boolean;
    zen?: boolean;
    modalOpen?: boolean;
    reducedMotion?: boolean;
  },
  now: Date = new Date()
): ResolvedSeasons {
  const season =
    settings.mode === 'manual' ? settings.season : getSeasonForDate(now, settings.christmas);
  const visible =
    SAFE_SURFACES.has(context.surface) &&
    !context.fullscreen &&
    !context.bigScreen &&
    !context.zen &&
    !context.modalOpen;
  const count = INTENSITY_COUNTS[settings.intensity];
  return {
    season,
    visible,
    intensity: settings.intensity,
    animated: visible && settings.animated && !context.reducedMotion,
    placements: visible
      ? SEASONS_LAYOUT[season]
          .slice(0, count)
          .map((asset, i) => ({ asset, anchor: SEASON_ANCHORS[i] }))
      : [],
  };
}

export function getSeasonEditionLabel(edition: SeasonEdition, lang: SapiraLanguage): string {
  const map: Record<SeasonEdition, { ro: string; en: string; it: string }> = {
    spring: { ro: 'Primăvară', en: 'Spring Edition', it: 'Primavera' },
    summer: { ro: 'Vară', en: 'Summer Edition', it: 'Estate' },
    autumn: { ro: 'Toamnă', en: 'Autumn Edition', it: 'Autunno' },
    winter: { ro: 'Iarnă', en: 'Winter Edition', it: 'Inverno' },
    christmas: { ro: 'Christmas Edition', en: 'Christmas Edition', it: 'Christmas Edition' },
  };
  return lang === 'ro' ? map[edition].ro : lang === 'it' ? map[edition].it : map[edition].en;
}

// ── 2. Sapira Sessions — Atomic Snapshot, Validation & Persistence ────────
export interface SessionQueueItem {
  id: string;
  name: string;
  ext: string;
  kind: 'audio' | 'video' | 'image';
  source: 'local' | 'radio' | 'jamendo' | 'podcast' | 'audiobook' | 'openverse';
  /** Local filesystem path (never exported with credentials/tokens) */
  path?: string;
  /** Public stream URL (stripped of query tokens/auth on export) */
  publicUrl?: string;
  remoteArtist?: string;
  remoteCountry?: string;
}

export interface SessionSnapshot {
  queue: SessionQueueItem[];
  currentIndex: number | null;
  positionSeconds: number;
  speed: number;
  shuffle: boolean;
  repeat: 'off' | 'one' | 'all';
  sceneId: ResonanceSceneId | null;
}

export interface SavedSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  snapshot: SessionSnapshot;
}

export interface SessionsStoreData {
  schemaVersion: 1;
  autosave: {
    enabled: boolean;
    intervalSeconds: number;
  };
  autoSession: SavedSession | null;
  sessions: SavedSession[];
}

const SESSIONS_STORAGE_KEY = 'sapira.sessions.v1';
const MAX_SESSIONS = 40;
const MAX_QUEUE_ITEMS = 2000;
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

function sanitizePublicUrl(raw?: string): string | undefined {
  if (!raw || !/^https?:\/\//i.test(raw)) return undefined;
  try {
    const u = new URL(raw);
    if (u.username || u.password) return undefined;
    // Strip common auth/token query params
    for (const k of [...u.searchParams.keys()]) {
      if (/(token|auth|key|sig|secret|pass|cookie|session)/i.test(k)) {
        u.searchParams.delete(k);
      }
    }
    return u.toString();
  } catch {
    return undefined;
  }
}

export function trackToSessionItem(track: MediaTrack): SessionQueueItem {
  const source: SessionQueueItem['source'] = track.remoteSource
    ? track.remoteSource
    : track.isRemote
      ? 'radio'
      : 'local';
  return {
    id: track.id,
    name: track.name,
    ext: track.ext,
    kind: track.kind,
    source,
    path: !track.isRemote && !track.isObjectUrl ? track.path : undefined,
    publicUrl: track.isRemote ? sanitizePublicUrl(track.sourceUrl || track.url) : undefined,
    remoteArtist: track.remoteArtist,
    remoteCountry: track.remoteCountry,
  };
}

export function defaultSessionsStore(): SessionsStoreData {
  return {
    schemaVersion: 1,
    autosave: { enabled: false, intervalSeconds: 120 },
    autoSession: null,
    sessions: [],
  };
}

export function loadSessionsStore(): SessionsStoreData {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return defaultSessionsStore();
    const parsed = JSON.parse(raw) as Partial<SessionsStoreData>;
    if (parsed.schemaVersion !== 1) return defaultSessionsStore();
    const interval = Number(parsed.autosave?.intervalSeconds ?? 120);
    return {
      schemaVersion: 1,
      autosave: {
        enabled: parsed.autosave?.enabled === true,
        intervalSeconds: Number.isFinite(interval) ? Math.min(3600, Math.max(30, Math.round(interval))) : 120,
      },
      autoSession: parsed.autoSession ?? null,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions.slice(0, MAX_SESSIONS) : [],
    };
  } catch {
    return defaultSessionsStore();
  }
}

export function saveSessionsStore(store: SessionsStoreData): void {
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export function createSavedSession(
  title: string,
  snapshot: SessionSnapshot,
  existingId?: string
): SavedSession {
  const now = new Date().toISOString();
  const cleanTitle = title.trim().slice(0, 80) || 'Session';
  const clampedSpeed = Math.min(4, Math.max(0.25, Number.isFinite(snapshot.speed) ? snapshot.speed : 1));
  const cleanQueue = snapshot.queue.slice(0, MAX_QUEUE_ITEMS);
  const idx =
    snapshot.currentIndex !== null &&
    snapshot.currentIndex >= 0 &&
    snapshot.currentIndex < cleanQueue.length
      ? snapshot.currentIndex
      : null;
  const activeItem = idx !== null ? cleanQueue[idx] : null;
  const pos = activeItem?.source === 'radio' ? 0 : Math.max(0, Number(snapshot.positionSeconds) || 0);

  return {
    id: existingId || `sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanTitle,
    createdAt: now,
    updatedAt: now,
    snapshot: {
      queue: cleanQueue,
      currentIndex: idx,
      positionSeconds: pos,
      speed: clampedSpeed,
      shuffle: Boolean(snapshot.shuffle),
      repeat: snapshot.repeat === 'one' || snapshot.repeat === 'all' ? snapshot.repeat : 'off',
      sceneId: snapshot.sceneId ?? null,
    },
  };
}

export function exportSessionJson(session: SavedSession): string {
  // Never export private local paths or auth tokens
  const portable = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    title: session.title,
    snapshot: {
      ...session.snapshot,
      queue: session.snapshot.queue.map((item) => ({
        id: item.id,
        name: item.name,
        ext: item.ext,
        kind: item.kind,
        source: item.source,
        publicUrl: item.publicUrl ? sanitizePublicUrl(item.publicUrl) : undefined,
        remoteArtist: item.remoteArtist,
        remoteCountry: item.remoteCountry,
      })),
    },
  };
  return JSON.stringify(portable, null, 2);
}

export function parseImportedSessionJson(raw: string): { ok: true; session: SavedSession } | { ok: false; error: string } {
  if (raw.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'Session file exceeds 2 MiB limit.' };
  }
  try {
    const parsed = JSON.parse(raw) as {
      schemaVersion?: number;
      title?: string;
      snapshot?: Partial<SessionSnapshot>;
    };
    if (!parsed || typeof parsed !== 'object' || !parsed.snapshot || !Array.isArray(parsed.snapshot.queue)) {
      return { ok: false, error: 'Invalid session JSON format.' };
    }
    const queue: SessionQueueItem[] = [];
    for (const entry of parsed.snapshot.queue.slice(0, MAX_QUEUE_ITEMS)) {
      if (!entry || typeof entry !== 'object' || typeof entry.name !== 'string') continue;
      // Never inject arbitrary local filesystem paths from imported files
      queue.push({
        id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `imp-${queue.length}`,
        name: entry.name.slice(0, 200),
        ext: typeof entry.ext === 'string' ? entry.ext.slice(0, 12) : 'MP3',
        kind: entry.kind === 'video' || entry.kind === 'image' ? entry.kind : 'audio',
        source:
          entry.source === 'radio' ||
          entry.source === 'jamendo' ||
          entry.source === 'podcast' ||
          entry.source === 'openverse'
            ? entry.source
            : 'local',
        publicUrl: sanitizePublicUrl(entry.publicUrl),
        remoteArtist: typeof entry.remoteArtist === 'string' ? entry.remoteArtist.slice(0, 140) : undefined,
        remoteCountry: typeof entry.remoteCountry === 'string' ? entry.remoteCountry.slice(0, 12) : undefined,
      });
    }
    const session = createSavedSession(parsed.title || 'Imported Session', {
      queue,
      currentIndex: typeof parsed.snapshot.currentIndex === 'number' ? parsed.snapshot.currentIndex : null,
      positionSeconds: Number(parsed.snapshot.positionSeconds) || 0,
      speed: Number(parsed.snapshot.speed) || 1,
      shuffle: Boolean(parsed.snapshot.shuffle),
      repeat: parsed.snapshot.repeat === 'one' || parsed.snapshot.repeat === 'all' ? parsed.snapshot.repeat : 'off',
      sceneId: (parsed.snapshot.sceneId as ResonanceSceneId | null) ?? null,
    });
    return { ok: true, session };
  } catch {
    return { ok: false, error: 'Could not parse JSON.' };
  }
}

// ── 3. Sapira Media Inspector — Normalized Local Report & Export ──────────
export interface NormalizedMediaReport {
  fileName: string;
  container: string | null;
  durationSeconds: number | null;
  fileSizeBytes: number | null;
  bitrateBps: number | null;
  videoCodec: string | null;
  resolution: string | null;
  fps: number | null;
  audioCodec: string | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  channels: number | null;
  audioTracksCount: number;
  subtitleTracksCount: number;
  chaptersCount: number;
  metadata: {
    title: string | null;
    artist: string | null;
    album: string | null;
    year: string | null;
  };
  compatibility: 'supported' | 'transcode' | 'unknown';
  inspectedAt: string;
}

export function buildNormalizedMediaReport(
  track: MediaTrack,
  probe: MediaProbeResult | null,
  audioMeta: AudioMetadata,
  duration: number
): NormalizedMediaReport {
  const firstAudio = probe?.audioTracks?.[0] ?? null;
  const dur = probe?.duration && probe.duration > 0 ? probe.duration : duration > 0 ? duration : null;
  const res = probe?.width && probe?.height ? `${probe.width} × ${probe.height}` : null;
  const compatibility: NormalizedMediaReport['compatibility'] = probe
    ? probe.needsTranscode
      ? 'transcode'
      : 'supported'
    : 'unknown';

  return {
    fileName: track.name,
    container: probe?.formatName || (track.ext ? track.ext.toUpperCase() : null),
    durationSeconds: dur !== null ? Number(dur.toFixed(2)) : null,
    fileSizeBytes: track.size > 0 ? track.size : null,
    bitrateBps: probe?.bitRate && probe.bitRate > 0 ? probe.bitRate : null,
    videoCodec: probe?.videoCodec ? probe.videoCodec.toUpperCase() : null,
    resolution: res,
    fps: probe?.fps && probe.fps > 0 ? Number(probe.fps.toFixed(2)) : null,
    audioCodec: firstAudio?.codec ? firstAudio.codec.toUpperCase() : null,
    sampleRateHz: firstAudio?.sampleRate && firstAudio.sampleRate > 0 ? firstAudio.sampleRate : null,
    bitDepth: firstAudio?.bitDepth && firstAudio.bitDepth > 0 ? firstAudio.bitDepth : null,
    channels: firstAudio?.channels && firstAudio.channels > 0 ? firstAudio.channels : null,
    audioTracksCount: probe?.audioTracks?.length ?? 0,
    subtitleTracksCount: probe?.subtitleTracks?.length ?? 0,
    chaptersCount: probe?.chapters?.length ?? 0,
    metadata: {
      title: audioMeta.title?.trim() || null,
      artist: audioMeta.artist?.trim() || null,
      album: audioMeta.album?.trim() || null,
      year: audioMeta.year ? String(audioMeta.year) : null,
    },
    compatibility,
    inspectedAt: new Date().toISOString(),
  };
}

export function formatMediaReportTxt(report: NormalizedMediaReport): string {
  const v = (x: string | number | null) => (x === null || x === undefined ? '—' : String(x));
  return [
    'SAPIRA MEDIA INSPECTOR REPORT',
    `File: ${report.fileName}`,
    `Container: ${v(report.container)}`,
    `Duration (s): ${v(report.durationSeconds)}`,
    `File Size (bytes): ${v(report.fileSizeBytes)}`,
    `Bitrate (kbps): ${report.bitrateBps ? Math.round(report.bitrateBps / 1000) : '—'}`,
    `Video Codec: ${v(report.videoCodec)}`,
    `Resolution: ${v(report.resolution)}`,
    `Frame Rate (fps): ${v(report.fps)}`,
    `Audio Codec: ${v(report.audioCodec)}`,
    `Sample Rate (Hz): ${v(report.sampleRateHz)}`,
    `Bit Depth: ${v(report.bitDepth)}`,
    `Channels: ${v(report.channels)}`,
    `Audio Tracks: ${report.audioTracksCount}`,
    `Subtitle Tracks: ${report.subtitleTracksCount}`,
    `Chapters: ${report.chaptersCount}`,
    `Title: ${v(report.metadata.title)}`,
    `Artist: ${v(report.metadata.artist)}`,
    `Album: ${v(report.metadata.album)}`,
    `Year: ${v(report.metadata.year)}`,
    `Engine Compatibility: ${report.compatibility}`,
    `Inspected At: ${report.inspectedAt}`,
  ].join('\n');
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
