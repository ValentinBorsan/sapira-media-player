import type { StreamLaunchOptions } from '../components/StreamModal';

const OPENVERSE_API = 'https://api.openverse.org/v1';
const REUSABLE_LICENSES = ['cc0', 'by', 'by-sa', 'pdm'] as const;

export type OpenverseMediaType = 'audio' | 'images';
export type OpenverseFilterMode = 'best' | 'all';

export interface OpenverseResult {
  id: string;
  title: string;
  url: string;
  creator: string | null;
  creator_url: string | null;
  license: string;
  license_version: string | null;
  license_url: string | null;
  provider: string;
  source: string;
  foreign_landing_url: string;
  thumbnail?: string | null;
  attribution?: string;
  duration?: number;
  filesize?: number | null;
  filetype?: string | null;
  width?: number | null;
  height?: number | null;
  category?: string | null;
  bit_rate?: number | null;
}

export interface OpenverseSearchResponse {
  result_count: number;
  page_count: number;
  page?: number;
  results: OpenverseResult[];
}

export interface OpenverseSearchOptions {
  page?: number;
  filter?: OpenverseFilterMode;
  signal?: AbortSignal;
}

function scoreOpenverseResult(item: OpenverseResult, mediaType: OpenverseMediaType): number {
  let score = 0;
  if (item.title && item.title.trim().length > 2) score += 10;
  if (item.creator && item.creator.trim().length > 0) score += 10;

  if (mediaType === 'images') {
    const w = item.width || 0;
    const h = item.height || 0;
    const pixels = w * h;
    if (pixels >= 1_920 * 1_080) score += 45;
    else if (pixels >= 1_000 * 700) score += 35;
    else if (pixels >= 600 * 400) score += 20;
    else if (pixels > 0) score += 5;

    if (w > 0 && h > 0) {
      const ratio = Math.max(w / h, h / w);
      if (ratio <= 2.2) score += 10;
    }
    if (item.category === 'photograph') score += 8;
  } else {
    const durationSec = item.duration ? item.duration / 1000 : 0;
    if (durationSec >= 90 && durationSec <= 600) score += 35;
    else if (durationSec >= 30 && durationSec < 90) score += 20;
    else if (durationSec > 600) score += 15;

    if (item.category === 'music') score += 20;
    if (item.bit_rate && item.bit_rate >= 192000) score += 15;
    else if (item.bit_rate && item.bit_rate >= 128000) score += 10;
  }

  return score;
}

export function rankOpenverseResults(
  results: OpenverseResult[],
  mediaType: OpenverseMediaType
): OpenverseResult[] {
  return results
    .map((item, index) => ({ item, index, score: scoreOpenverseResult(item, mediaType) }))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index))
    .map((entry) => entry.item);
}

export async function searchOpenverse(
  mediaType: OpenverseMediaType,
  query: string,
  optionsOrSignal?: OpenverseSearchOptions | AbortSignal
): Promise<OpenverseSearchResponse> {
  const options: OpenverseSearchOptions =
    optionsOrSignal && 'aborted' in optionsOrSignal
      ? { signal: optionsOrSignal }
      : optionsOrSignal || {};

  const page = Math.max(1, options.page ?? 1);
  const filter: OpenverseFilterMode = options.filter ?? 'best';

  const params = new URLSearchParams({
    q: query.trim(),
    page_size: '20',
    page: String(page),
    license: REUSABLE_LICENSES.join(','),
    mature: 'false',
  });

  if (filter === 'best') {
    if (mediaType === 'images') {
      params.set('size', 'large,medium');
    } else {
      params.set('category', 'music');
    }
  }

  const response = await fetch(`${OPENVERSE_API}/${mediaType}/?${params}`, {
    signal: options.signal,
  });
  if (!response.ok) {
    throw new Error(response.status === 429 ? 'rate-limit' : `http-${response.status}`);
  }
  const data = (await response.json()) as OpenverseSearchResponse;
  return {
    ...data,
    results: filter === 'best' ? rankOpenverseResults(data.results || [], mediaType) : data.results || [],
  };
}

export function openverseAudioToLaunch(item: OpenverseResult): StreamLaunchOptions {
  return {
    url: item.url,
    title: item.title || 'Openverse audio',
    kind: 'audio',
    artist: item.creator || 'Openverse creator',
    duration: item.duration && item.duration > 0 ? Math.round(item.duration / 1000) : undefined,
    coverUrl: item.thumbnail || undefined,
    source: 'openverse',
    licenseUrl: item.license_url || undefined,
    licenseType: formatOpenverseLicense(item),
    pageUrl: item.foreign_landing_url,
  };
}

export function formatOpenverseLicense(item: OpenverseResult): string {
  if (item.license === 'pdm') return 'Public Domain';
  if (item.license === 'cc0') return 'CC0';
  return `CC ${item.license.toUpperCase()}${item.license_version ? ` ${item.license_version}` : ''}`;
}
