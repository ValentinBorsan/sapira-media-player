import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { app } from 'electron';

export type OnlineSubtitleProvider = 'podnapisi' | 'opensubtitles';

export interface OnlineSubtitleResult {
  id: string;
  provider: OnlineSubtitleProvider;
  title: string;
  release: string;
  language: string;
  downloads: number;
  hashMatch: boolean;
  fileId?: number;
  downloadUrl?: string;
}

export interface OnlineSubtitlesConfig {
  openSubtitlesApiKey: string;
}

export interface OnlineSubtitleSearchResponse {
  ok: boolean;
  query: string;
  movieHash: string | null;
  hasOpenSubtitlesKey: boolean;
  results: OnlineSubtitleResult[];
  warnings: string[];
}

export interface OnlineSubtitleDownloadResponse {
  ok: boolean;
  name?: string;
  content?: string;
  savedPath?: string;
  error?: string;
}

const USER_AGENT = `SapiraMediaPlayer v${app?.getVersion?.() || '0.6.4'}`;
const SAPIRA_HUB_BASE = 'https://hybrid.sapiraplayer.com/hub';
const MAX_SUBTITLE_BYTES = 4 * 1024 * 1024; // 4 MB safety cap
const SUBTITLE_EXT_RE = /\.(srt|vtt|ass|ssa)$/i;

let configPath: string | null = null;
let cachedConfig: OnlineSubtitlesConfig = { openSubtitlesApiKey: '' };

export function initOnlineSubtitlesStore(userDataDir: string): void {
  configPath = path.join(userDataDir, 'sapira-subtitles-config.json');
  try {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<OnlineSubtitlesConfig>;
      cachedConfig = {
        openSubtitlesApiKey: typeof parsed.openSubtitlesApiKey === 'string' ? parsed.openSubtitlesApiKey.trim() : '',
      };
    }
  } catch {
    cachedConfig = { openSubtitlesApiKey: '' };
  }
}

export function getOnlineSubtitlesConfig(): OnlineSubtitlesConfig {
  return { ...cachedConfig };
}

export function saveOnlineSubtitlesConfig(patch: Partial<OnlineSubtitlesConfig>): OnlineSubtitlesConfig {
  if (typeof patch.openSubtitlesApiKey === 'string') {
    cachedConfig = { openSubtitlesApiKey: patch.openSubtitlesApiKey.trim().slice(0, 128) };
  }
  if (configPath) {
    try {
      fs.writeFileSync(configPath, JSON.stringify(cachedConfig, null, 2), 'utf8');
    } catch {
      // ignore disk errors
    }
  }
  return { ...cachedConfig };
}

/**
 * Standard OpenSubtitles (OSDB) 64-bit movie hash:
 * fileSize + sum of 64-bit little-endian uints from first 64KB and last 64KB.
 */
export async function computeOpenSubtitlesHash(filePath: string): Promise<string | null> {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile() || stat.size < 65536) return null;

    const chunkSize = 65536;
    const headBuf = Buffer.alloc(chunkSize);
    const tailBuf = Buffer.alloc(chunkSize);

    const handle = await fs.promises.open(filePath, 'r');
    try {
      await handle.read(headBuf, 0, chunkSize, 0);
      await handle.read(tailBuf, 0, chunkSize, Math.max(0, stat.size - chunkSize));
    } finally {
      await handle.close();
    }

    const mask64 = 0xffffffffffffffffn;
    let hash = BigInt(stat.size) & mask64;

    for (let offset = 0; offset + 8 <= chunkSize; offset += 8) {
      hash = (hash + headBuf.readBigUInt64LE(offset)) & mask64;
      hash = (hash + tailBuf.readBigUInt64LE(offset)) & mask64;
    }

    return hash.toString(16).padStart(16, '0');
  } catch {
    return null;
  }
}

export function cleanMediaTitleForSearch(rawName: string): {
  query: string;
  season?: number;
  episode?: number;
} {
  let base = rawName.trim();
  // Strip file extension if it looks like a media filename
  base = base.replace(/\.[a-z0-9]{2,4}$/i, '');
  // Extract S01E02 or 1x02 before stripping
  let season: number | undefined;
  let episode: number | undefined;
  const seMatch = base.match(/\bS(\d{1,2})[\s._-]*E(\d{1,2})\b/i) || base.match(/\b(\d{1,2})x(\d{2})\b/i);
  if (seMatch) {
    season = Number.parseInt(seMatch[1], 10);
    episode = Number.parseInt(seMatch[2], 10);
    base = base.slice(0, seMatch.index);
  }
  // Remove bracketed tags like [YTS], (1080p), etc.
  base = base.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ');
  // Replace dots/underscores with spaces
  base = base.replace(/[._]+/g, ' ');
  // Strip common release/codec tags and everything after them
  base = base.replace(
    /\b(2160p|1080p|720p|480p|4k|uhd|hdr10?|dv|bluray|bdrip|brrip|web-?dl|webrip|hdtv|dvdrip|remux|x264|x265|h\.?264|h\.?265|hevc|av1|aac|ac3|eac3|dts|atmos|truehd|10bit|proper|repack)\b.*$/i,
    ''
  );
  base = base.replace(/\s+/g, ' ').trim();
  return { query: base || rawName.trim(), season, episode };
}

export function decodeSubtitleBuffer(raw: Buffer): string {
  if (raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(raw.subarray(2));
  }
  if (raw.length >= 2 && raw[0] === 0xfe && raw[1] === 0xff) {
    const swapped = Buffer.allocUnsafe(raw.length - 2);
    for (let i = 2; i + 1 < raw.length; i += 2) {
      swapped[i - 2] = raw[i + 1];
      swapped[i - 1] = raw[i];
    }
    return new TextDecoder('utf-16le').decode(swapped);
  }
  const body =
    raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf
      ? raw.subarray(3)
      : raw;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(body);
  } catch {
    try {
      return new TextDecoder('windows-1250').decode(body);
    } catch {
      return body.toString('latin1');
    }
  }
}

/**
 * Pure Node.js ZIP subtitle extractor (zero external dependencies).
 * Safely locates the first .srt/.vtt/.ass/.ssa entry via Central Directory.
 */
function extractSubtitleFromZip(buf: Buffer): { name: string; content: string } | null {
  if (buf.length < 22) return null;
  // Find End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const searchStart = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= searchStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  let pos = cdOffset;

  for (let i = 0; i < totalEntries && pos + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const uncompressedSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const entryName = buf.toString('utf8', pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;

    if (
      !SUBTITLE_EXT_RE.test(entryName) ||
      entryName.startsWith('__MACOSX/') ||
      uncompressedSize > MAX_SUBTITLE_BYTES ||
      compressedSize > MAX_SUBTITLE_BYTES
    ) {
      continue;
    }

    if (localHeaderOffset + 30 > buf.length) continue;
    if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const lNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buf.length) continue;

    const compressedData = buf.subarray(dataStart, dataEnd);
    let rawSub: Buffer;
    if (method === 0) {
      rawSub = compressedData;
    } else if (method === 8) {
      rawSub = zlib.inflateRawSync(compressedData, { maxOutputLength: MAX_SUBTITLE_BYTES });
    } else {
      continue;
    }

    return {
      name: path.basename(entryName),
      content: decodeSubtitleBuffer(rawSub),
    };
  }
  return null;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function xmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? decodeXmlEntities(m[1]) : '';
}

async function searchPodnapisi(
  query: string,
  language: string,
  season?: number,
  episode?: number
): Promise<OnlineSubtitleResult[]> {
  const url = new URL('https://www.podnapisi.net/subtitles/search/old');
  url.searchParams.set('sXML', '1');
  url.searchParams.set('sK', query);
  if (language && language !== 'all') {
    url.searchParams.set('sL', language.toLowerCase());
  }
  if (season && season > 0) url.searchParams.set('sTS', String(season));
  if (episode && episode > 0) url.searchParams.set('sTE', String(episode));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/xml, text/xml' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const blocks = xml.match(/<subtitle>[\s\S]*?<\/subtitle>/gi) || [];
    const results: OnlineSubtitleResult[] = [];
    for (const block of blocks.slice(0, 20)) {
      const pid = xmlTag(block, 'pid');
      if (!pid) continue;
      const title = xmlTag(block, 'title') || query;
      const release = xmlTag(block, 'release') || title;
      const lang = (xmlTag(block, 'language') || language || 'en').toLowerCase();
      const downloads = Number.parseInt(xmlTag(block, 'downloads') || '0', 10) || 0;
      results.push({
        id: pid,
        provider: 'podnapisi',
        title,
        release,
        language: lang,
        downloads,
        hashMatch: false,
        downloadUrl: `https://www.podnapisi.net/subtitles/${encodeURIComponent(pid)}/download`,
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchOpenSubtitles(
  query: string,
  language: string,
  movieHash: string | null,
  apiKey: string,
  season?: number,
  episode?: number
): Promise<{ results: OnlineSubtitleResult[]; warning?: string }> {
  if (!apiKey) return { results: [] };
  const url = new URL('https://api.opensubtitles.com/api/v1/subtitles');
  if (movieHash) url.searchParams.set('moviehash', movieHash);
  if (query) url.searchParams.set('query', query);
  if (language && language !== 'all') url.searchParams.set('languages', language.toLowerCase());
  if (season && season > 0) url.searchParams.set('season_number', String(season));
  if (episode && episode > 0) url.searchParams.set('episode_number', String(episode));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url.toString(), {
      headers: {
        'Api-Key': apiKey,
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (res.status === 401 || res.status === 403) {
      return { results: [], warning: 'OpenSubtitles API Key invalid sau expirat.' };
    }
    if (!res.ok) {
      return { results: [], warning: `OpenSubtitles HTTP ${res.status}` };
    }
    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        attributes?: {
          language?: string;
          download_count?: number;
          moviehash_match?: boolean;
          release?: string;
          feature_details?: { title?: string; movie_name?: string };
          files?: Array<{ file_id?: number; file_name?: string }>;
        };
      }>;
    };
    const items = Array.isArray(json.data) ? json.data : [];
    const results: OnlineSubtitleResult[] = [];
    for (const item of items.slice(0, 20)) {
      const attrs = item.attributes;
      const firstFile = attrs?.files?.[0];
      if (!attrs || !firstFile?.file_id) continue;
      results.push({
        id: String(item.id || firstFile.file_id),
        provider: 'opensubtitles',
        title: attrs.feature_details?.movie_name || attrs.feature_details?.title || query,
        release: attrs.release || firstFile.file_name || query,
        language: (attrs.language || language || 'en').toLowerCase(),
        downloads: Number(attrs.download_count || 0),
        hashMatch: Boolean(attrs.moviehash_match),
        fileId: firstFile.file_id,
      });
    }
    return { results };
  } catch {
    return { results: [], warning: 'OpenSubtitles nu a răspuns la timp.' };
  } finally {
    clearTimeout(timer);
  }
}

export async function searchOnlineSubtitles(params: {
  query: string;
  filePath?: string;
  language: string;
}): Promise<OnlineSubtitleSearchResponse> {
  const parsed = cleanMediaTitleForSearch(params.query || (params.filePath ? path.basename(params.filePath) : ''));
  const movieHash = params.filePath ? await computeOpenSubtitlesHash(params.filePath) : null;
  const apiKey = cachedConfig.openSubtitlesApiKey;
  const warnings: string[] = [];

  // Try Sapira Aruba Hub first when no personal OpenSubtitles key is configured locally
  if (!apiKey) {
    try {
      const hubUrl = new URL(`${SAPIRA_HUB_BASE}/api/subtitles/search`);
      if (parsed.query) hubUrl.searchParams.set('query', parsed.query);
      if (movieHash) hubUrl.searchParams.set('moviehash', movieHash);
      if (params.language) hubUrl.searchParams.set('language', params.language.toLowerCase());
      if (parsed.season) hubUrl.searchParams.set('season', String(parsed.season));
      if (parsed.episode) hubUrl.searchParams.set('episode', String(parsed.episode));

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(hubUrl.toString(), {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as OnlineSubtitleSearchResponse;
          if (data?.ok && Array.isArray(data.results)) {
            return {
              ok: true,
              query: parsed.query,
              movieHash,
              hasOpenSubtitlesKey: Boolean(data.hasOpenSubtitlesKey),
              results: data.results,
              warnings: Array.isArray(data.warnings) ? data.warnings : [],
            };
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Hub unavailable or not deployed yet -> fall back silently to direct search
    }
  }

  const [podResults, osOut] = await Promise.all([
    searchPodnapisi(parsed.query, params.language, parsed.season, parsed.episode),
    searchOpenSubtitles(parsed.query, params.language, movieHash, apiKey, parsed.season, parsed.episode),
  ]);

  if (osOut.warning) warnings.push(osOut.warning);

  const merged = [...osOut.results, ...podResults].sort((a, b) => {
    if (a.hashMatch !== b.hashMatch) return a.hashMatch ? -1 : 1;
    return b.downloads - a.downloads;
  });

  return {
    ok: true,
    query: parsed.query,
    movieHash,
    hasOpenSubtitlesKey: Boolean(apiKey),
    results: merged.slice(0, 30),
    warnings,
  };
}

export async function downloadOnlineSubtitle(params: {
  provider: OnlineSubtitleProvider;
  id: string;
  fileId?: number;
  language: string;
  videoPath?: string;
  saveAlongside?: boolean;
}): Promise<OnlineSubtitleDownloadResponse> {
  try {
    let subName = `subtitle.${params.language || 'ro'}.srt`;
    let subContent = '';

    if (params.provider === 'opensubtitles' && !cachedConfig.openSubtitlesApiKey && params.fileId) {
      // Download via Sapira Aruba Hub (uses server-side API key + 24h cache)
      const hubDl = new URL(`${SAPIRA_HUB_BASE}/api/subtitles/download`);
      hubDl.searchParams.set('provider', 'opensubtitles');
      hubDl.searchParams.set('fileId', String(params.fileId));
      hubDl.searchParams.set('language', params.language || 'ro');
      const hubRes = await fetch(hubDl.toString(), {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      });
      if (!hubRes.ok) {
        return { ok: false, error: `Sapira Hub HTTP ${hubRes.status}` };
      }
      const hubJson = (await hubRes.json()) as { ok?: boolean; name?: string; content?: string; error?: string };
      if (!hubJson.ok || !hubJson.content) {
        return { ok: false, error: hubJson.error || 'Nu am putut descărca subtitrarea de pe Hub.' };
      }
      subName = hubJson.name || subName;
      subContent = hubJson.content;
    } else if (params.provider === 'podnapisi') {
      const safeId = encodeURIComponent(params.id);
      const url = `https://www.podnapisi.net/subtitles/${safeId}/download`;
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'follow',
      });
      if (!res.ok) {
        return { ok: false, error: `Podnapisi HTTP ${res.status}` };
      }
      const arrBuf = await res.arrayBuffer();
      if (arrBuf.byteLength > MAX_SUBTITLE_BYTES * 2) {
        return { ok: false, error: 'Arhiva de subtitrare depășește limita admisă.' };
      }
      const buf = Buffer.from(arrBuf);
      // Podnapisi serves ZIP archives (PK\x03\x04)
      if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b) {
        const extracted = extractSubtitleFromZip(buf);
        if (!extracted) {
          return { ok: false, error: 'Nu am găsit un fișier .srt/.vtt/.ass în arhivă.' };
        }
        subName = extracted.name;
        subContent = extracted.content;
      } else {
        subContent = decodeSubtitleBuffer(buf);
      }
    } else if (params.provider === 'opensubtitles') {
      const apiKey = cachedConfig.openSubtitlesApiKey;
      if (!apiKey || !params.fileId) {
        return { ok: false, error: 'Lipsește cheia OpenSubtitles API sau file_id.' };
      }
      const dlRes = await fetch('https://api.opensubtitles.com/api/v1/download', {
        method: 'POST',
        headers: {
          'Api-Key': apiKey,
          'User-Agent': USER_AGENT,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ file_id: params.fileId }),
      });
      if (!dlRes.ok) {
        return { ok: false, error: `OpenSubtitles download HTTP ${dlRes.status}` };
      }
      const dlJson = (await dlRes.json()) as { link?: string; file_name?: string };
      if (!dlJson.link || !/^https:\/\//i.test(dlJson.link)) {
        return { ok: false, error: 'Link de descărcare OpenSubtitles invalid.' };
      }
      const fileRes = await fetch(dlJson.link, { headers: { 'User-Agent': USER_AGENT } });
      if (!fileRes.ok) {
        return { ok: false, error: `Eroare la descărcarea subtitrării (HTTP ${fileRes.status}).` };
      }
      const buf = Buffer.from(await fileRes.arrayBuffer());
      if (buf.byteLength > MAX_SUBTITLE_BYTES) {
        return { ok: false, error: 'Fișierul de subtitrare este prea mare.' };
      }
      subName = dlJson.file_name || subName;
      subContent = decodeSubtitleBuffer(buf);
    }

    if (!subContent.trim()) {
      return { ok: false, error: 'Subtitrarea descărcată este goală.' };
    }

    let savedPath: string | undefined;
    if (params.saveAlongside && params.videoPath && fs.existsSync(params.videoPath)) {
      try {
        const st = fs.statSync(params.videoPath);
        if (st.isFile()) {
          const dir = path.dirname(params.videoPath);
          const base = path.basename(params.videoPath, path.extname(params.videoPath));
          const ext = path.extname(subName).toLowerCase();
          const finalExt = SUBTITLE_EXT_RE.test(ext) ? ext : '.srt';
          const langTag = (params.language || 'sub').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'sub';
          const dest = path.join(dir, `${base}.${langTag}${finalExt}`);
          fs.writeFileSync(dest, subContent, 'utf8');
          savedPath = dest;
        }
      } catch {
        // non-fatal: still load subtitle in memory
      }
    }

    return {
      ok: true,
      name: subName,
      content: subContent,
      savedPath,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Eroare la descărcarea subtitrării.',
    };
  }
}
