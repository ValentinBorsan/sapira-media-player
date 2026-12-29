import { imageExtensions } from '../../electron/imageFormats';
import type { MediaKind, MediaTrack, ScannedMediaFile } from '../types/media';

export const VIDEO_EXTS = new Set([
  'mp4',
  'mkv',
  'webm',
  'mov',
  'm4v',
  'avi',
  'flv',
  'wmv',
  'mpg',
  'mpeg',
  'm2ts',
  'mts',
  'ts',
  'vob',
  '3gp',
  'ogv',
  'asf',
  'divx',
  'rmvb',
]);

export const AUDIO_EXTS = new Set([
  'mp3',
  'flac',
  'wav',
  'ogg',
  'oga',
  'm4a',
  'aac',
  'opus',
  'wma',
  'aiff',
  'aif',
  'alac',
  'ape',
  'wv',
  'mka',
  'ac3',
  'dts',
  'amr',
]);

const IMAGE_EXTS = new Set(imageExtensions);

export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function inferMediaKind(filename: string, mimeType = ''): MediaKind | null {
  const cleanName = filename.split('?')[0].split('#')[0];
  const parts = cleanName.split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
  if (ext === 'm3u8') return 'video';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return null;
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const EXTERNAL_PLATFORM_RE =
  /(^|\.)(youtube\.com|youtu\.be|twitch\.tv|soundcloud\.com|vimeo\.com|dailymotion\.com|bandcamp\.com|tiktok\.com|twitter\.com|x\.com)$/i;

export function isExternalPlatformUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (!/^https?:$/i.test(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return EXTERNAL_PLATFORM_RE.test(host);
  } catch {
    return false;
  }
}

export function createTrackFromScanned(
  item: ScannedMediaFile & { sourceUrl?: string; artist?: string; coverUrl?: string }
): MediaTrack {
  const isRemote = /^https?:\/\//i.test(item.path);
  const url = isRemote
    ? item.path
    : window.sapira
      ? window.sapira.toMediaUrl(item.path)
      : `file://${encodeURI(item.path)}`;
  const sourceUrl =
    item.sourceUrl || (isRemote && isExternalPlatformUrl(item.path) ? item.path : undefined);
  return {
    id: makeId(),
    name: item.name,
    path: item.path,
    url,
    ext: item.ext,
    kind: item.kind,
    size: item.size,
    isRemote,
    sourceUrl,
    remoteArtist: item.artist,
    remoteCoverUrl: item.coverUrl,
  };
}

export function createTrackFromBrowserFile(file: File): MediaTrack | null {
  const kind = inferMediaKind(file.name, file.type);
  if (!kind) return null;
  const dotIdx = file.name.lastIndexOf('.');
  const name = dotIdx > 0 ? file.name.slice(0, dotIdx) : file.name;
  const ext = dotIdx > 0 ? file.name.slice(dotIdx + 1).toUpperCase() : kind.toUpperCase();
  return {
    id: makeId(),
    name,
    path: file.name,
    url: URL.createObjectURL(file),
    ext,
    kind,
    size: file.size,
    isObjectUrl: true,
  };
}

export function createTrackFromStreamUrl(
  rawUrl: string,
  customTitle?: string,
  forceKind?: MediaKind,
  extra?: {
    artist?: string;
    coverUrl?: string;
    forceHls?: boolean;
    sourceUrl?: string;
    resolvedAt?: number;
    muxKey?: string;
    muxCopyVideo?: boolean;
    duration?: number;
    fallbacks?: string[];
    country?: string;
    source?: 'jamendo' | 'podcast' | 'audiobook' | 'openverse';
    licenseUrl?: string;
    licenseType?: string;
    pageUrl?: string;
    showTitle?: string;
    description?: string;
    publishedAt?: number;
    narrator?: string;
    bookId?: string;
    chapterIndex?: number;
    chapterCount?: number;
    bookTotalDurationSec?: number;
  }
): MediaTrack | null {
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    const pathname = decodeURIComponent(parsed.pathname);
    const base = pathname.split('/').filter(Boolean).pop() || parsed.hostname;
    const dotIdx = base.lastIndexOf('.');
    const rawExt = dotIdx > 0 ? base.slice(dotIdx + 1).toLowerCase() : '';
    const isHls = Boolean(extra?.forceHls) || rawExt === 'm3u8' || /\.m3u8(\?|$)/i.test(trimmed);
    const inferred = forceKind || inferMediaKind(base) || 'video';
    const cleanSource = extra?.sourceUrl?.trim();
    const canonicalSource =
      cleanSource || (isExternalPlatformUrl(trimmed) ? trimmed : undefined);
    const ext = isHls
      ? 'HLS'
      : extra?.source === 'jamendo'
        ? 'MP3'
        : extra?.source === 'podcast'
          ? (rawExt ? rawExt.toUpperCase() : 'PODCAST')
          : extra?.source === 'audiobook'
            ? (rawExt ? rawExt.toUpperCase() : 'BOOK')
            : canonicalSource
        ? 'WEB'
        : rawExt
          ? rawExt.toUpperCase().slice(0, 5)
          : 'STREAM';
    const defaultName = dotIdx > 0 ? base.slice(0, dotIdx) : base;

    return {
      id: makeId(),
      name: customTitle?.trim() || defaultName || 'Network Stream',
      path: canonicalSource || trimmed,
      url: trimmed,
      ext,
      kind: inferred,
      size: 0,
      isRemote: true,
      isHls,
      sourceUrl: canonicalSource,
      resolvedAt: extra?.resolvedAt,
      muxKey: extra?.muxKey,
      muxCopyVideo: extra?.muxCopyVideo,
      remoteDuration: extra?.duration,
      remoteArtist: extra?.artist?.trim() || undefined,
      remoteCoverUrl: extra?.coverUrl?.trim() || undefined,
      remoteFallbacks: extra?.fallbacks?.length ? [...extra.fallbacks] : undefined,
      remoteCountry: extra?.country || undefined,
      remoteSource: extra?.source,
      remoteLicenseUrl: extra?.licenseUrl,
      remoteLicenseType: extra?.licenseType,
      remotePageUrl: extra?.pageUrl,
      remoteShowTitle: extra?.showTitle,
      remoteDescription: extra?.description,
      remotePublishedAt: extra?.publishedAt,
      remoteNarrator: extra?.narrator,
      remoteBookId: extra?.bookId,
      remoteChapterIndex: extra?.chapterIndex,
      remoteChapterCount: extra?.chapterCount,
      remoteBookTotalDurationSec: extra?.bookTotalDurationSec,
    };
  } catch {
    return null;
  }
}

const QUALITY_RE = /\b(2160p|4K|1080p|720p|480p|UHD|HDR10\+?|HDR)\b/i;
const RELEASE_TAG_RE =
  /(?:[\s._-]+(?:2160p|1080p|720p|480p|4K|UHD|HDR10\+?|HDR|BLURAY|Blu-?Ray|BRRip|BDRip|WEBRip|WEB-?DL|HDTV|DVDRip|REMUX|x264|x265|H\.?264|H\.?265|HEVC|AV1|10bit|AAC\d*\.?\d*|DDP\d*\.?\d*|AC3|DTS(?:-HD)?|ATMOS|YTS(?:\.[A-Z]+)?|YIFY|RARBG|AMZN|NF|PROPER|REPACK|EXTENDED|UNRATED|DIRECTORS?\.?CUT|\[[^\]]*$)).*$/i;

/**
 * Normalizes dot-separated scene/movie filenames (e.g. "Avatar.The.Way.Of.Water.2022.BLURAY.720p.x264-[YTS")
 * into crisp human titles ("Avatar The Way Of Water (2022)") plus an optional resolution badge ("720p").
 * Leaves normal music/radio/photo titles untouched.
 */
export function cleanMediaDisplayTitle(raw: string): { title: string; qualityBadge: string | null } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { title: '', qualityBadge: null };

  const qualityMatch = trimmed.match(QUALITY_RE);
  const qualityBadge = qualityMatch ? qualityMatch[1].toUpperCase().replace('P', 'p') : null;

  // Only run scene-filename cleanup when the name clearly looks like a release filename
  const dotCount = (trimmed.match(/\./g) || []).length;
  const hasReleaseSignal = qualityMatch !== null || RELEASE_TAG_RE.test(trimmed);
  if (dotCount < 2 && !hasReleaseSignal) {
    return { title: trimmed, qualityBadge: null };
  }

  let cleaned = trimmed.replace(RELEASE_TAG_RE, '');
  cleaned = cleaned.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
  cleaned = cleaned.replace(/\s+\b((?:19|20)\d{2})\b$/, ' ($1)');
  cleaned = cleaned.replace(/[\s\-–—\[({]+$/, '').trim();

  return {
    title: cleaned.length >= 2 ? cleaned : trimmed,
    qualityBadge,
  };
}
