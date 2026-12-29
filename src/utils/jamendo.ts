/**
 * Jamendo integration (Creative Commons music).
 *
 * Streams play directly from Jamendo's servers into the <audio> element
 * (no proxy, no caching, no rehosting). Remote tracks are never routed
 * through Web Audio, so Jamendo's missing CORS headers are not a problem.
 *
 * API terms: free for non-commercial use with a registered client_id.
 * Every track must be shown with artist, CC license and a link back to Jamendo.
 */

export const JAMENDO_API_BASE = 'https://api.jamendo.com/v3.0/tracks/';
export const JAMENDO_SITE_URL = 'https://www.jamendo.com/';
export const JAMENDO_DEVPORTAL_URL = 'https://devportal.jamendo.com/';
export const JAMENDO_TERMS_URL = 'https://devportal.jamendo.com/api_terms_of_use';
export const DEFAULT_JAMENDO_CLIENT_ID = 'f73d8d22';
export const JAMENDO_PAGE_SIZE = 30;

const PREF_KEY = 'sapira.desktop.jamendo.v1';

export const JAMENDO_TAGS = [
  'lounge',
  'electronic',
  'ambient',
  'rock',
  'pop',
  'jazz',
  'hiphop',
  'classical',
  'chillout',
  'synthwave',
] as const;

// Keep these discovery presets aligned with the Sapira Web player.
export const JAMENDO_MIXES = [
  { id: 'focus', icon: '◎', color: '#5d70a4', tags: 'ambient+piano+classical', speed: 'verylow+low', vocal: 'instrumental',
    label: { ro: 'Focus', en: 'Focus', it: 'Focus' }, description: { ro: 'Instrumental', en: 'Instrumental', it: 'Strumentale' } },
  { id: 'chill', icon: '≈', color: '#337f85', tags: 'chillout+ambient+downtempo', speed: 'verylow+low+medium',
    label: { ro: 'Relaxare', en: 'Chill', it: 'Relax' }, description: { ro: 'Calm · ambient', en: 'Calm · ambient', it: 'Calma · ambient' } },
  { id: 'energy', icon: 'ϟ', color: '#b15f47', tags: 'dance+electronic+funk', speed: 'high+veryhigh',
    label: { ro: 'Energie', en: 'Energy', it: 'Energia' }, description: { ro: 'Dance · funk', en: 'Dance · funk', it: 'Dance · funk' } },
  { id: 'night', icon: '☾', color: '#775d9c', tags: 'ambient+chillout+jazz', speed: 'verylow+low',
    label: { ro: 'Noapte', en: 'Night', it: 'Notte' }, description: { ro: 'Ambient · jazz', en: 'Ambient · jazz', it: 'Ambient · jazz' } },
  { id: 'acoustic', icon: '♬', color: '#8a7651', tags: 'folk+acoustic+guitar', acoustic: 'acoustic',
    label: { ro: 'Acustic', en: 'Acoustic', it: 'Acustico' }, description: { ro: 'Folk · chitară', en: 'Folk · guitar', it: 'Folk · chitarra' } },
  { id: 'road', icon: '↗', color: '#537d63', tags: 'rock+pop+indie', speed: 'medium+high',
    label: { ro: 'La drum', en: 'Road Trip', it: 'In viaggio' }, description: { ro: 'Indie · rock · pop', en: 'Indie · rock · pop', it: 'Indie · rock · pop' } },
  { id: 'jazz', icon: '♪', color: '#9c657b', tags: 'jazz+blues', speed: 'low+medium',
    label: { ro: 'Jazz Lounge', en: 'Jazz Lounge', it: 'Jazz Lounge' }, description: { ro: 'Jazz · blues', en: 'Jazz · blues', it: 'Jazz · blues' } },
] as const;

export type JamendoMix = (typeof JAMENDO_MIXES)[number];
export const JAMENDO_MIX_QUEUE_LIMIT = 24;

export interface JamendoPrefs {
  enabled: boolean;
  clientId: string;
}

export interface JamendoLicense {
  url: string;
  type: string; // e.g. "BY-SA", "BY-NC-ND"
}

export interface JamendoTrack {
  id: string;
  name: string;
  artist: string;
  album: string;
  duration: number;
  audioUrl: string;
  imageUrl?: string;
  artworkUrl?: string;
  pageUrl: string;
  license: JamendoLicense | null;
  downloadAllowed: boolean;
}

export type JamendoErrorKind = 'api' | 'network';

export class JamendoError extends Error {
  kind: JamendoErrorKind;
  constructor(message: string, kind: JamendoErrorKind) {
    super(message);
    this.kind = kind;
  }
}

export function loadJamendoPrefs(): JamendoPrefs {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<JamendoPrefs>) : {};
    return {
      enabled: parsed.enabled !== false,
      clientId: typeof parsed.clientId === 'string' ? parsed.clientId.trim() : '',
    };
  } catch {
    return { enabled: true, clientId: '' };
  }
}

export function saveJamendoPrefs(prefs: JamendoPrefs): void {
  try {
    localStorage.setItem(
      PREF_KEY,
      JSON.stringify({ enabled: prefs.enabled, clientId: prefs.clientId.trim() })
    );
  } catch {
    // ignore quota / private mode errors
  }
}

export function isJamendoClientId(value: string): boolean {
  return /^[a-z0-9]{6,64}$/i.test(value.trim());
}

export type JamendoBrowseOrder = 'popularity_total' | 'popularity_week' | 'releasedate_desc';

/** Only accept creativecommons.org license URLs (data comes from the network). */
export function parseJamendoLicense(rawUrl: unknown): JamendoLicense | null {
  const url = String(rawUrl || '').replace(/^http:/i, 'https:');
  if (!/^https:\/\/(www\.)?creativecommons\.org\//i.test(url)) return null;
  const match = url.match(/\/licenses\/([a-z-]+)\//i);
  return { url, type: match ? match[1].toUpperCase() : 'CC' };
}

function safeHttpsUrl(raw: unknown, hostSuffix?: string): string | undefined {
  try {
    const url = new URL(String(raw || '').replace(/^http:/i, 'https:'));
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    if (hostSuffix && url.hostname !== hostSuffix && !url.hostname.endsWith(`.${hostSuffix}`)) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

function decodeEntities(value: unknown): string {
  const str = String(value ?? '');
  if (!str.includes('&')) return str;
  const el = document.createElement('textarea');
  el.innerHTML = str;
  return el.value;
}

interface RawJamendoTrack {
  id?: string | number;
  name?: string;
  artist_name?: string;
  album_name?: string;
  duration?: number | string;
  audio?: string;
  image?: string;
  album_image?: string;
  shareurl?: string;
  license_ccurl?: string;
  audiodownload_allowed?: boolean;
}

function normalizeTrack(raw: RawJamendoTrack): JamendoTrack | null {
  const audioUrl = safeHttpsUrl(raw.audio, 'jamendo.com');
  if (!audioUrl || raw.id == null) return null;
  const id = String(raw.id);
  const imageUrl = safeHttpsUrl(raw.image, 'jamendo.com') || safeHttpsUrl(raw.album_image, 'jamendo.com');
  const artwork = imageUrl ? new URL(imageUrl) : undefined;
  if (artwork?.hostname === 'usercontent.jamendo.com' && artwork.searchParams.has('width')) {
    artwork.searchParams.set('width', '600');
  }
  return {
    id,
    name: decodeEntities(raw.name) || `Jamendo #${id}`,
    artist: decodeEntities(raw.artist_name),
    album: decodeEntities(raw.album_name),
    duration: Math.max(0, Number(raw.duration) || 0),
    audioUrl,
    imageUrl,
    artworkUrl: artwork?.href,
    pageUrl: safeHttpsUrl(raw.shareurl, 'jamendo.com') || `${JAMENDO_SITE_URL}track/${encodeURIComponent(id)}`,
    license: parseJamendoLicense(raw.license_ccurl),
    downloadAllowed: raw.audiodownload_allowed === true,
  };
}

const JAMENDO_CACHE_TTL_MS = 10 * 60 * 1000;
const JAMENDO_PERSIST_TTL_MS = 24 * 60 * 60 * 1000;
const JAMENDO_PERSIST_KEY = 'sapira.desktop.jamendo.cache.v1';
const JAMENDO_FETCH_TIMEOUT_MS = 8000;

type JamendoSearchValue = { tracks: JamendoTrack[]; nextOffset: number | null };
type JamendoCacheEntry = { ts: number; value: JamendoSearchValue };

const jamendoSearchCache = new Map<string, JamendoCacheEntry>();
let jamendoPersistLoaded = false;

function hydrateJamendoCache(): void {
  if (jamendoPersistLoaded) return;
  jamendoPersistLoaded = true;
  try {
    const raw = localStorage.getItem(JAMENDO_PERSIST_KEY);
    if (!raw) return;
    const entries = JSON.parse(raw) as Array<[string, JamendoCacheEntry]>;
    if (!Array.isArray(entries)) return;
    const now = Date.now();
    for (const [k, v] of entries) {
      if (typeof k === 'string' && v && typeof v.ts === 'number' && now - v.ts < JAMENDO_PERSIST_TTL_MS && Array.isArray(v.value?.tracks)) {
        jamendoSearchCache.set(k, v);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistJamendoCache(): void {
  try {
    const recent = Array.from(jamendoSearchCache.entries()).slice(-12);
    localStorage.setItem(JAMENDO_PERSIST_KEY, JSON.stringify(recent));
  } catch {
    // ignore quota errors
  }
}

function buildJamendoParams(opts: {
  clientId: string;
  query?: string;
  tag?: string;
  offset?: number;
  order?: JamendoBrowseOrder;
  mix?: JamendoMix;
}): { cacheKey: string; offset: number } {
  const offset = Math.max(0, opts.offset ?? 0);
  const params = new URLSearchParams({
    client_id: opts.clientId,
    format: 'json',
    limit: String(JAMENDO_PAGE_SIZE),
    offset: String(offset),
    audioformat: 'mp32',
    type: 'single albumtrack',
    imagesize: '200',
  });
  if (opts.mix) {
    const { mix } = opts;
    params.set('fuzzytags', mix.tags);
    if ('speed' in mix) params.set('speed', mix.speed);
    if ('vocal' in mix) params.set('vocalinstrumental', mix.vocal);
    if ('acoustic' in mix) params.set('acousticelectric', mix.acoustic);
  } else {
    const query = opts.query?.trim();
    if (opts.tag) params.set('tags', opts.tag);
    if (query) params.set('search', query);
    else params.set('order', opts.order ?? 'popularity_total');
  }
  return { cacheKey: params.toString(), offset };
}

/** Synchronously returns a cached Jamendo result (even if stale) for instant 0ms UI rendering. */
export function getCachedJamendoTracks(opts: {
  clientId: string;
  query?: string;
  tag?: string;
  offset?: number;
  order?: JamendoBrowseOrder;
  mix?: JamendoMix;
}): { value: JamendoSearchValue; fresh: boolean } | null {
  hydrateJamendoCache();
  const { cacheKey } = buildJamendoParams(opts);
  const cached = jamendoSearchCache.get(cacheKey);
  if (!cached) return null;
  const age = Date.now() - cached.ts;
  if (age >= JAMENDO_PERSIST_TTL_MS) return null;
  return { value: cached.value, fresh: age < JAMENDO_CACHE_TTL_MS };
}

export async function searchJamendoTracks(opts: {
  clientId: string;
  query?: string;
  tag?: string;
  offset?: number;
  order?: JamendoBrowseOrder;
  mix?: JamendoMix;
  signal?: AbortSignal;
}): Promise<JamendoSearchValue> {
  hydrateJamendoCache();
  const { cacheKey, offset } = buildJamendoParams(opts);
  const cached = jamendoSearchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < JAMENDO_CACHE_TTL_MS) {
    return cached.value;
  }

  const controller = new AbortController();
  const abort = () => controller.abort();
  opts.signal?.addEventListener('abort', abort, { once: true });
  const timer = window.setTimeout(abort, JAMENDO_FETCH_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${JAMENDO_API_BASE}?${cacheKey}`, { signal: controller.signal });
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    if (cached) return cached.value;
    throw new JamendoError('Network error', 'network');
  } finally {
    window.clearTimeout(timer);
    opts.signal?.removeEventListener('abort', abort);
  }
  if (!res.ok) {
    if (cached && res.status >= 500) return cached.value;
    throw new JamendoError(`HTTP ${res.status}`, res.status === 401 || res.status === 403 ? 'api' : 'network');
  }
  const data = (await res.json().catch(() => null)) as {
    headers?: { status?: string; error_message?: string };
    results?: RawJamendoTrack[];
  } | null;
  if (!data || data.headers?.status === 'failed') {
    throw new JamendoError(data?.headers?.error_message || 'Jamendo API error', 'api');
  }
  const rawResults = Array.isArray(data.results) ? data.results : [];
  const tracks = rawResults
    .map(normalizeTrack)
    .filter((t): t is JamendoTrack => t !== null);
  const value = {
    tracks,
    nextOffset: rawResults.length >= JAMENDO_PAGE_SIZE ? offset + rawResults.length : null,
  };
  if (jamendoSearchCache.size > 60) {
    const oldestKey = jamendoSearchCache.keys().next().value;
    if (oldestKey) jamendoSearchCache.delete(oldestKey);
  }
  jamendoSearchCache.set(cacheKey, { ts: Date.now(), value });
  persistJamendoCache();
  return value;
}

export function warmJamendoCache(): void {
  const prefs = loadJamendoPrefs();
  if (!prefs.enabled) return;
  const clientId = prefs.clientId || DEFAULT_JAMENDO_CLIENT_ID;
  const cached = getCachedJamendoTracks({ clientId, order: 'popularity_total' });
  if (cached?.fresh) return;
  void searchJamendoTracks({ clientId, order: 'popularity_total' }).catch(() => {});
}

export function formatJamendoDuration(sec: number): string {
  const total = Math.floor(sec || 0);
  if (total <= 0) return '';
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
