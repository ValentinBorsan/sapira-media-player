export const PEER_TUBE_SEARCH = 'https://sepiasearch.org';
const PAGE_SIZE = 18;

export interface PeerTubeFilters {
  query: string;
  category: string;
  language: string;
  duration: string;
  licence: string;
}

export interface PeerTubeVideo {
  id: string;
  title: string;
  channel?: string;
  host: string;
  duration: number;
  isLive: boolean;
  licence?: string;
  language?: string;
  watchUrl: string;
  embedUrl: string;
  thumbnail?: string;
}

interface SearchVideo {
  uuid?: string;
  name?: string;
  url?: string;
  embedPath?: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  thumbnailPath?: string;
  duration?: number;
  isLive?: boolean;
  nsfw?: boolean;
  privacy?: { id?: number };
  channel?: { displayName?: string };
  licence?: { id?: number | null; label?: string };
  language?: { id?: string | null; label?: string };
}

function httpsUrl(value: unknown): URL | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        /^[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z\d-]*[a-z][a-z\d-]*$/i.test(url.hostname) &&
        !/\.(localhost|local|internal|test|invalid|lan|home)$/i.test(url.hostname)) return url;
  } catch { /* Invalid remote address. */ }
}

function normalizeVideo(video: SearchVideo): PeerTubeVideo | null {
  const watch = httpsUrl(video.url);
  const title = video.name?.trim();
  const id = video.uuid;
  if (!watch || !title || !id || video.nsfw || (video.privacy?.id != null && video.privacy.id !== 1) ||
      !/^\/(?:w|videos\/watch)\/[a-z\d-]+\/?$/i.test(watch.pathname) ||
      !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) return null;

  const embed = httpsUrl(video.embedUrl);
  const embedPath = (embed?.origin === watch.origin ? embed.pathname : undefined) ?? video.embedPath;
  const path = embedPath && /^\/videos\/embed\/[a-z\d-]+\/?$/i.test(embedPath)
    ? embedPath : `/videos/embed/${id}`;
  const embedUrl = new URL(path, watch.origin);
  embedUrl.search = 'autoplay=1&p2p=0';
  watch.search = '';
  watch.hash = '';

  const thumbnail = httpsUrl(video.thumbnailUrl);
  const thumbnailUrl = thumbnail?.origin === PEER_TUBE_SEARCH || thumbnail?.origin === watch.origin
    ? thumbnail?.href
    : video.thumbnailPath && /^\/lazy-static\/[a-z\d/._-]+\.(jpg|jpeg|png|webp)$/i.test(video.thumbnailPath)
      ? new URL(video.thumbnailPath, watch.origin).href : undefined;

  return {
    id, title,
    channel: video.channel?.displayName,
    host: watch.hostname,
    duration: Number.isFinite(video.duration) ? Math.max(0, video.duration ?? 0) : 0,
    isLive: video.isLive === true,
    language: video.language?.id ? video.language.label : undefined,
    licence: video.licence?.id ? video.licence.label : undefined,
    thumbnail: thumbnailUrl,
    watchUrl: watch.href,
    embedUrl: embedUrl.href,
  };
}

export async function searchPeerTube(filters: PeerTubeFilters, start: number, signal: AbortSignal) {
  const params = new URLSearchParams({ count: String(PAGE_SIZE), start: String(start), nsfw: 'false' });
  if (filters.query) params.set('search', filters.query);
  else params.set('sort', '-publishedAt');
  if (filters.category) params.set('categoryOneOf[]', filters.category);
  if (filters.language) params.set('languageOneOf[]', filters.language);
  if (filters.licence) params.set('licenceOneOf[]', filters.licence);
  if (filters.duration === 'short') params.set('durationMax', '900');
  if (filters.duration === 'long') params.set('durationMin', '901');

  const response = await fetch(`${PEER_TUBE_SEARCH}/api/v1/search/videos?${params}`, {
    signal, credentials: 'omit', referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error(`SepiaSearch HTTP ${response.status}`);
  const result = await response.json() as { data: SearchVideo[]; total: number };
  const videos = result.data.map(normalizeVideo).filter((video): video is PeerTubeVideo => video !== null);
  const next = start + result.data.length;
  return { videos, next: result.data.length && next < result.total ? next : null };
}
