/* Sapira Podcast Worker — iTunes Search + Podcast Index + safe RSS parser.
 * Deploy: cd workers/podcast && npx wrangler deploy
 * Optional secrets (for Podcast Index Trending & Search):
 *   npx wrangler secret put PODCASTINDEX_KEY
 *   npx wrangler secret put PODCASTINDEX_SECRET
 */

const ALLOWED_ORIGINS = new Set([
  'https://sapiraplayer.com',
  'https://www.sapiraplayer.com',
  'http://localhost:4321',
  'http://127.0.0.1:4321',
]);

const LANG_CONFIG = {
  ro: { country: 'RO', piLang: 'ro', fallbackQueries: ['podcast romania', 'stiri cultura tehnologie romania'] },
  it: { country: 'IT', piLang: 'it', fallbackQueries: ['podcast italia', 'scienza cultura storia italia'] },
  en: { country: 'US', piLang: 'en', fallbackQueries: ['technology science stories', 'world news documentary'] },
};

const MAX_FEED_BYTES = 4 * 1024 * 1024;
const USER_AGENT = 'SapiraPodcast/1.0 (+https://sapiraplayer.com/podcast/)';

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://sapiraplayer.com';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Content-Type',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type',
    'Vary': 'Origin',
  };
}

function json(data, request, status = 200, cacheControl = 'public, max-age=300, s-maxage=900') {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(request),
    },
  });
}

function isPublicHttpsUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h === '::1' ||
      h.startsWith('[') ||
      /^127\./.test(h) ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^169\.254\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      /^0\./.test(h)
    ) {
      return null;
    }
    return u.href;
  } catch {
    return null;
  }
}

async function sha1Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function podcastIndexFetch(path, env) {
  if (!env?.PODCASTINDEX_KEY || !env?.PODCASTINDEX_SECRET) return null;
  const authTime = Math.floor(Date.now() / 1000);
  const authHash = await sha1Hex(`${env.PODCASTINDEX_KEY}${env.PODCASTINDEX_SECRET}${authTime}`);
  const res = await fetch(`https://api.podcastindex.org/api/1.0${path}`, {
    headers: {
      'User-Agent': USER_AGENT,
      'X-Auth-Key': env.PODCASTINDEX_KEY,
      'X-Auth-Date': String(authTime),
      'Authorization': authHash,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  return res.json();
}

function normalizePodcastIndexItem(item) {
  const feedUrl = isPublicHttpsUrl(item?.url || '');
  if (!feedUrl) return null;
  return {
    id: `pi:${item.id}`,
    source: 'podcastindex',
    title: String(item.title || '').trim(),
    author: String(item.author || item.ownerName || '').trim(),
    artwork: isPublicHttpsUrl(item.artwork || item.image || '') || '',
    feedUrl,
    website: isPublicHttpsUrl(item.link || '') || '',
    language: String(item.language || '').slice(0, 5).toLowerCase(),
    categories: item.categories && typeof item.categories === 'object' ? Object.values(item.categories).slice(0, 3) : [],
    description: stripHtml(item.description || '').slice(0, 240),
  };
}

async function itunesSearch(term, country, limit = 20) {
  const url = `https://itunes.apple.com/search?media=podcast&entity=podcast&country=${encodeURIComponent(country)}&limit=${Math.min(40, limit)}&term=${encodeURIComponent(term)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data?.results)) return [];
  return data.results
    .map((r) => {
      const feedUrl = isPublicHttpsUrl(r?.feedUrl || '');
      if (!feedUrl) return null;
      return {
        id: `it:${r.collectionId || r.trackId}`,
        source: 'itunes',
        title: String(r.collectionName || r.trackName || '').trim(),
        author: String(r.artistName || '').trim(),
        artwork: isPublicHttpsUrl(r.artworkUrl600 || r.artworkUrl100 || '') || '',
        feedUrl,
        website: isPublicHttpsUrl(r.collectionViewUrl || '') || '',
        language: country.toLowerCase(),
        categories: Array.isArray(r.genres) ? r.genres.filter((g) => g !== 'Podcasts').slice(0, 3) : [],
        description: '',
      };
    })
    .filter(Boolean);
}

function dedupeShows(items, limit = 24) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item || !item.title || !item.feedUrl) continue;
    const key = item.feedUrl.replace(/\/+$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

function decodeEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripHtml(str) {
  return decodeEntities(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]).trim() : '';
}

function extractAttr(block, tag, attr) {
  const re = new RegExp(`<${tag}\\b[^>]*\\b${attr}=["']([^"']+)["'][^>]*>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]).trim() : '';
}

function parseDuration(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (/^\d+$/.test(s)) return Number(s);
  const parts = s.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

export function parseRssFeed(xml, feedUrl) {
  const channelSplit = xml.split(/<item\b/i);
  const header = channelSplit[0] || '';
  const showTitle = stripHtml(extractTag(header, 'title')) || 'Podcast';
  const showAuthor = stripHtml(extractTag(header, 'itunes:author') || extractTag(header, 'managingEditor'));
  const showDesc = stripHtml(extractTag(header, 'description') || extractTag(header, 'itunes:summary')).slice(0, 500);
  const showLink = isPublicHttpsUrl(extractTag(header, 'link')) || '';
  const showArt =
    isPublicHttpsUrl(extractAttr(header, 'itunes:image', 'href')) ||
    isPublicHttpsUrl(extractTag(extractTag(header, 'image'), 'url')) ||
    '';

  const episodes = [];
  for (let i = 1; i < channelSplit.length && episodes.length < 80; i++) {
    const chunk = '<item' + channelSplit[i].split(/<\/item>/i)[0];
    const audioUrl = isPublicHttpsUrl(extractAttr(chunk, 'enclosure', 'url'));
    if (!audioUrl) continue;
    const title = stripHtml(extractTag(chunk, 'title')) || `Episode ${i}`;
    const desc = stripHtml(
      extractTag(chunk, 'itunes:summary') || extractTag(chunk, 'description') || extractTag(chunk, 'content:encoded')
    ).slice(0, 420);
    const pubDate = extractTag(chunk, 'pubDate');
    const duration = parseDuration(extractTag(chunk, 'itunes:duration'));
    const image = isPublicHttpsUrl(extractAttr(chunk, 'itunes:image', 'href')) || showArt;
    const guid = stripHtml(extractTag(chunk, 'guid')) || audioUrl;
    const link = isPublicHttpsUrl(extractTag(chunk, 'link')) || showLink;
    episodes.push({ guid, title, audioUrl, duration, pubDate, description: desc, image, link });
  }

  return {
    title: showTitle,
    author: showAuthor,
    description: showDesc,
    artwork: showArt,
    website: showLink,
    feedUrl,
    episodes,
  };
}

async function handleTrending(url, env, request) {
  const lang = LANG_CONFIG[url.searchParams.get('lang')] ? url.searchParams.get('lang') : 'en';
  const limit = Math.max(6, Math.min(30, Number(url.searchParams.get('limit')) || 18));
  const cfg = LANG_CONFIG[lang];

  const [piData, itList] = await Promise.all([
    podcastIndexFetch(`/podcasts/trending?lang=${cfg.piLang}&max=${limit}`, env).catch(() => null),
    itunesSearch(cfg.fallbackQueries[0], cfg.country, limit).catch(() => []),
  ]);

  const piItems = Array.isArray(piData?.feeds) ? piData.feeds.map(normalizePodcastIndexItem).filter(Boolean) : [];
  const shows = dedupeShows([...piItems, ...itList], limit);
  return json({
    lang,
    providers: { podcastIndex: piItems.length > 0, itunes: itList.length > 0 },
    shows,
  }, request, 200, 'public, max-age=600, s-maxage=1800');
}

async function handleSearch(url, env, request) {
  const q = (url.searchParams.get('q') || '').trim().slice(0, 120);
  const lang = LANG_CONFIG[url.searchParams.get('lang')] ? url.searchParams.get('lang') : 'en';
  const limit = Math.max(6, Math.min(30, Number(url.searchParams.get('limit')) || 24));
  if (!q) return json({ lang, q, shows: [] }, request, 400, 'no-store');
  const cfg = LANG_CONFIG[lang];

  const [piData, itList] = await Promise.all([
    podcastIndexFetch(`/search/byterm?q=${encodeURIComponent(q)}&max=${limit}`, env).catch(() => null),
    itunesSearch(q, cfg.country, limit).catch(() => []),
  ]);

  const piItems = Array.isArray(piData?.feeds) ? piData.feeds.map(normalizePodcastIndexItem).filter(Boolean) : [];
  const shows = dedupeShows([...piItems, ...itList], limit);
  return json({
    lang,
    q,
    providers: { podcastIndex: piItems.length > 0, itunes: itList.length > 0 },
    shows,
  }, request, 200, 'public, max-age=300, s-maxage=900');
}

async function handleFeed(url, request) {
  const feedUrl = isPublicHttpsUrl(url.searchParams.get('url') || '');
  if (!feedUrl) return json({ error: 'Invalid or non-HTTPS feed URL' }, request, 400, 'no-store');

  const res = await fetch(feedUrl, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1' },
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return json({ error: `Upstream HTTP ${res.status}` }, request, 502, 'no-store');

  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_FEED_BYTES) return json({ error: 'Feed too large' }, request, 413, 'no-store');

  const text = await res.text();
  if (text.length > MAX_FEED_BYTES) return json({ error: 'Feed too large' }, request, 413, 'no-store');

  const parsed = parseRssFeed(text, feedUrl);
  return json(parsed, request, 200, 'public, max-age=300, s-maxage=900');
}

async function handleAudio(url, request) {
  const target = isPublicHttpsUrl(url.searchParams.get('url') || '');
  if (!target) return json({ error: 'Invalid or non-HTTPS audio URL' }, request, 400, 'no-store');

  const upstreamHeaders = new Headers({ 'User-Agent': USER_AGENT });
  const range = request.headers.get('Range');
  if (range) upstreamHeaders.set('Range', range);

  const upstream = await fetch(target, {
    method: request.method,
    headers: upstreamHeaders,
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });
  if (!upstream.ok && upstream.status !== 206) {
    return json({ error: `Upstream HTTP ${upstream.status}` }, request, 502, 'no-store');
  }

  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  if (ct && !ct.startsWith('audio/') && !ct.includes('octet-stream') && !ct.includes('mpeg') && !ct.includes('mp4') && !ct.includes('ogg')) {
    return json({ error: 'Unsupported media type' }, request, 415, 'no-store');
  }

  const resHeaders = new Headers();
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
    const v = upstream.headers.get(h);
    if (v) resHeaders.set(h, v);
  }
  resHeaders.set('Cache-Control', 'public, max-age=3600');
  resHeaders.set('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(corsHeaders(request))) resHeaders.set(k, v);

  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: resHeaders,
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json({ error: 'Method Not Allowed' }, request, 405, 'no-store');
    }

    const url = new URL(request.url);
    try {
      if (url.pathname === '/health') {
        return json({
          ok: true,
          providers: {
            itunes: true,
            podcastIndex: Boolean(env?.PODCASTINDEX_KEY && env?.PODCASTINDEX_SECRET),
          },
        }, request, 200, 'no-store');
      }
      if (url.pathname === '/trending') return await handleTrending(url, env, request);
      if (url.pathname === '/search') return await handleSearch(url, env, request);
      if (url.pathname === '/feed') return await handleFeed(url, request);
      if (url.pathname === '/audio') return await handleAudio(url, request);
      return json({ error: 'Not Found' }, request, 404, 'no-store');
    } catch (err) {
      console.error(JSON.stringify({ level: 'error', path: url.pathname, message: String(err?.message || err) }));
      return json({ error: 'Upstream error' }, request, 502, 'no-store');
    }
  },
};
