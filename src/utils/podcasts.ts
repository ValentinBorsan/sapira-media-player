import type { SapiraLanguage } from './i18n';

export interface PodcastShow {
  id: string;
  feedUrl: string;
  title: string;
  author: string;
  artworkUrl: string;
  genre?: string;
  description?: string;
  episodeCount?: number;
  subscribedAt?: number;
}

export interface PodcastEpisode {
  id: string;
  title: string;
  audioUrl: string;
  mimeType?: string;
  pubDate: string;
  timestamp: number;
  durationSec: number;
  description: string;
  artworkUrl?: string;
}

export interface ParsedPodcastFeed {
  show: PodcastShow;
  episodes: PodcastEpisode[];
}

export interface PodcastCategory {
  id: string;
  query: string;
  country?: string;
  label: { ro: string; en: string; it: string };
}

export const PODCAST_CATEGORIES: PodcastCategory[] = [
  { id: 'ro', query: 'podcast romania', country: 'ro', label: { ro: 'România', en: 'Romania', it: 'Romania' } },
  { id: 'tech', query: 'technology', label: { ro: 'Tehnologie', en: 'Tech', it: 'Tecnologia' } },
  { id: 'science', query: 'science', label: { ro: 'Știință', en: 'Science', it: 'Scienza' } },
  { id: 'culture', query: 'culture society', label: { ro: 'Cultură', en: 'Culture', it: 'Cultura' } },
  { id: 'music', query: 'music history', label: { ro: 'Muzică', en: 'Music', it: 'Musica' } },
  { id: 'history', query: 'history', label: { ro: 'Istorie', en: 'History', it: 'Storia' } },
  { id: 'business', query: 'business', label: { ro: 'Business', en: 'Business', it: 'Business' } },
  { id: 'comedy', query: 'comedy', label: { ro: 'Comedie', en: 'Comedy', it: 'Commedia' } },
];

const SUBS_STORAGE_KEY = 'sapira.podcasts.subs.v1';

export function loadPodcastSubscriptions(): PodcastShow[] {
  try {
    const raw = localStorage.getItem(SUBS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PodcastShow =>
        Boolean(item) &&
        typeof item.feedUrl === 'string' &&
        typeof item.title === 'string'
    );
  } catch {
    return [];
  }
}

export function savePodcastSubscriptions(subs: PodcastShow[]): void {
  try {
    localStorage.setItem(SUBS_STORAGE_KEY, JSON.stringify(subs));
  } catch {
    // Ignore storage quota errors
  }
}

interface ItunesResult {
  collectionId?: number;
  feedUrl?: string;
  collectionName?: string;
  trackName?: string;
  artistName?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  trackCount?: number;
}

export async function searchPodcasts(
  query: string,
  language: SapiraLanguage,
  countryOverride?: string,
  limit = 24
): Promise<PodcastShow[]> {
  const term = query.trim();
  if (!term) return [];
  const country = countryOverride || (language === 'ro' ? 'ro' : language === 'it' ? 'it' : 'us');
  const url = `https://itunes.apple.com/search?media=podcast&entity=podcast&country=${encodeURIComponent(
    country
  )}&limit=${limit}&term=${encodeURIComponent(term)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { results?: ItunesResult[] };
  const results = Array.isArray(data.results) ? data.results : [];
  const seen = new Set<string>();
  const shows: PodcastShow[] = [];

  for (const item of results) {
    const feedUrl = (item.feedUrl || '').trim();
    if (!feedUrl || !/^https?:\/\//i.test(feedUrl) || seen.has(feedUrl)) continue;
    seen.add(feedUrl);
    shows.push({
      id: item.collectionId ? `itunes-${item.collectionId}` : `feed-${feedUrl}`,
      feedUrl,
      title: (item.collectionName || item.trackName || 'Podcast').trim(),
      author: (item.artistName || '').trim(),
      artworkUrl: (item.artworkUrl600 || item.artworkUrl100 || '').trim(),
      genre: (item.primaryGenreName || '').trim() || undefined,
      episodeCount: typeof item.trackCount === 'number' ? item.trackCount : undefined,
    });
  }
  return shows;
}

function stripHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseDurationToSeconds(raw: string): number {
  const s = (raw || '').trim();
  if (!s) return 0;
  if (/^\d+(\.\d+)?$/.test(s)) {
    return Math.max(0, Math.round(Number(s)));
  }
  const parts = s.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  return 0;
}

function getFirstTagText(parent: Element, names: string[]): string {
  for (const name of names) {
    const el = parent.getElementsByTagName(name)[0];
    if (el?.textContent?.trim()) return el.textContent.trim();
  }
  return '';
}

function getItunesImageHref(parent: Element): string {
  const byTag = parent.getElementsByTagName('itunes:image')[0];
  if (byTag?.getAttribute('href')) return byTag.getAttribute('href')!.trim();
  const ns = parent.getElementsByTagNameNS('*', 'image');
  for (let i = 0; i < ns.length; i++) {
    const href = ns[i].getAttribute('href');
    if (href && /^https?:\/\//i.test(href.trim())) return href.trim();
  }
  const imageEl = parent.getElementsByTagName('image')[0];
  const urlEl = imageEl?.getElementsByTagName('url')[0];
  if (urlEl?.textContent?.trim()) return urlEl.textContent.trim();
  return '';
}

export function parsePodcastFeedXml(
  xml: string,
  feedUrl: string,
  fallback?: Partial<PodcastShow>
): ParsedPodcastFeed {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  const parseError = doc.getElementsByTagName('parsererror')[0];
  if (parseError) {
    throw new Error('Invalid RSS/XML feed');
  }

  const channel = doc.getElementsByTagName('channel')[0] || doc.documentElement;
  const showTitle =
    getFirstTagText(channel, ['title']) || fallback?.title || new URL(feedUrl).hostname;
  const showAuthor =
    getFirstTagText(channel, ['itunes:author', 'author', 'managingEditor']) ||
    fallback?.author ||
    '';
  const showDescription = stripHtml(
    getFirstTagText(channel, ['itunes:summary', 'description', 'subtitle'])
  ).slice(0, 420);
  const showArtwork = getItunesImageHref(channel) || fallback?.artworkUrl || '';

  const itemNodes = Array.from(channel.getElementsByTagName('item'));
  const episodes: PodcastEpisode[] = [];

  for (let i = 0; i < itemNodes.length; i++) {
    const item = itemNodes[i];
    const enclosure = item.getElementsByTagName('enclosure')[0];
    let audioUrl = enclosure?.getAttribute('url')?.trim() || '';
    const mimeType = enclosure?.getAttribute('type')?.trim() || '';

    if (!audioUrl) {
      const mediaContents = item.getElementsByTagNameNS('*', 'content');
      for (let j = 0; j < mediaContents.length; j++) {
        const u = mediaContents[j].getAttribute('url')?.trim() || '';
        const t = mediaContents[j].getAttribute('type')?.trim() || '';
        if (u && (!t || t.startsWith('audio/') || /\.(mp3|m4a|ogg|opus|aac)(\?|$)/i.test(u))) {
          audioUrl = u;
          break;
        }
      }
    }

    if (!audioUrl || !/^https?:\/\//i.test(audioUrl)) continue;
    if (mimeType && mimeType.startsWith('video/')) continue;

    const title = getFirstTagText(item, ['title']) || `Episode ${i + 1}`;
    const pubDateRaw = getFirstTagText(item, ['pubDate', 'published', 'dc:date']);
    const parsedTime = pubDateRaw ? Date.parse(pubDateRaw) : 0;
    const timestamp = Number.isFinite(parsedTime) && parsedTime > 0 ? parsedTime : 0;
    const durationRaw = getFirstTagText(item, ['itunes:duration', 'duration']);
    const durationSec = parseDurationToSeconds(durationRaw);
    const description = stripHtml(
      getFirstTagText(item, ['itunes:summary', 'description', 'content:encoded'])
    ).slice(0, 320);
    const guid = getFirstTagText(item, ['guid']) || audioUrl;
    const epArtwork = getItunesImageHref(item) || showArtwork;

    episodes.push({
      id: guid,
      title,
      audioUrl,
      mimeType: mimeType || undefined,
      pubDate: pubDateRaw,
      timestamp,
      durationSec,
      description,
      artworkUrl: epArtwork || undefined,
    });
  }

  const show: PodcastShow = {
    id: fallback?.id || `feed-${feedUrl}`,
    feedUrl,
    title: showTitle,
    author: showAuthor,
    artworkUrl: showArtwork,
    genre: fallback?.genre,
    description: showDescription || fallback?.description,
    episodeCount: episodes.length || fallback?.episodeCount,
    subscribedAt: fallback?.subscribedAt,
  };

  return { show, episodes };
}

export async function fetchAndParsePodcastFeed(
  feedUrl: string,
  fallback?: Partial<PodcastShow>
): Promise<ParsedPodcastFeed> {
  const cleanUrl = feedUrl.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new Error('Invalid RSS URL');
  }

  let xml = '';
  if (window.sapira?.fetchPodcastFeed) {
    const res = await window.sapira.fetchPodcastFeed(cleanUrl);
    if (!res.ok || !res.xml) {
      throw new Error(res.error || 'Could not load podcast feed');
    }
    xml = res.xml;
  } else {
    const res = await fetch(cleanUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    xml = await res.text();
  }

  return parsePodcastFeedXml(xml, cleanUrl, fallback);
}
