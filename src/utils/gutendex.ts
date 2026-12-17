export const GUTENDEX_API_BASE = 'https://gutendex.com/books/';
export const GUTENBERG_SITE_URL = 'https://www.gutenberg.org/';

export type GutendexLanguage = 'all' | 'ro' | 'en' | 'it' | 'fr' | 'de' | 'es';
export type GutendexSort = 'popular' | 'ascending';

export interface GutendexPerson {
  name: string;
  birth_year: number | null;
  death_year: number | null;
}

export interface GutendexRawBook {
  id: number;
  title: string;
  authors: GutendexPerson[];
  summaries?: string[];
  subjects?: string[];
  bookshelves?: string[];
  languages: string[];
  copyright: boolean | null;
  media_type?: string;
  formats: Record<string, string>;
  download_count: number;
}

export interface GutendexBook {
  id: number;
  title: string;
  author: string;
  summary: string;
  subjects: string[];
  languages: string[];
  downloadCount: number;
  coverUrl?: string;
  epubUrl: string;
  pageUrl: string;
}

export interface GutendexSearchOptions {
  search?: string;
  language?: GutendexLanguage;
  sort?: GutendexSort;
  page?: number;
  signal?: AbortSignal;
}

export interface GutendexSearchResponse {
  count: number;
  hasMore: boolean;
  page: number;
  results: GutendexBook[];
}

interface GutendexApiPayload {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: GutendexRawBook[];
}

export function formatGutendexAuthor(authors: GutendexPerson[] | undefined): string {
  if (!authors || authors.length === 0) return 'Unknown author';
  return authors
    .slice(0, 2)
    .map((person) => {
      const parts = person.name.split(',').map((p) => p.trim()).filter(Boolean);
      if (parts.length === 2) return `${parts[1]} ${parts[0]}`;
      return person.name;
    })
    .join(', ');
}

function normalizeBook(raw: GutendexRawBook): GutendexBook | null {
  if (raw.copyright === true) return null;
  const epubUrl =
    raw.formats?.['application/epub+zip'] ||
    Object.entries(raw.formats || {}).find(([mime]) => mime.toLowerCase().includes('epub'))?.[1] ||
    `https://www.gutenberg.org/ebooks/${raw.id}.epub3.images`;

  const coverUrl =
    raw.formats?.['image/jpeg'] ||
    Object.entries(raw.formats || {}).find(([mime]) => mime.toLowerCase().startsWith('image/'))?.[1];

  return {
    id: raw.id,
    title: raw.title || `Book #${raw.id}`,
    author: formatGutendexAuthor(raw.authors),
    summary: raw.summaries?.[0] || '',
    subjects: (raw.subjects || []).slice(0, 3),
    languages: raw.languages || [],
    downloadCount: raw.download_count || 0,
    coverUrl,
    epubUrl,
    pageUrl: `https://www.gutenberg.org/ebooks/${raw.id}`,
  };
}

export async function searchGutendexBooks(
  options: GutendexSearchOptions = {}
): Promise<GutendexSearchResponse> {
  const page = Math.max(1, options.page ?? 1);
  const params = new URLSearchParams();
  if (options.search && options.search.trim()) {
    params.set('search', options.search.trim());
  }
  if (options.language && options.language !== 'all') {
    params.set('languages', options.language);
  }
  if (options.sort && options.sort !== 'popular') {
    params.set('sort', options.sort);
  }
  if (page > 1) {
    params.set('page', String(page));
  }

  const qs = params.toString();
  const url = qs ? `${GUTENDEX_API_BASE}?${qs}` : GUTENDEX_API_BASE;

  let payload: GutendexApiPayload;
  if (window.sapira?.fetchPodcastFeed) {
    const res = await window.sapira.fetchPodcastFeed(url);
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (!res.ok || !res.xml) {
      throw new Error(res.error || 'gutendex-fetch-failed');
    }
    payload = JSON.parse(res.xml) as GutendexApiPayload;
  } else {
    const response = await fetch(url, { signal: options.signal });
    if (!response.ok) {
      throw new Error(`http-${response.status}`);
    }
    payload = (await response.json()) as GutendexApiPayload;
  }

  const results = (payload.results || [])
    .map(normalizeBook)
    .filter((book): book is GutendexBook => book !== null);

  return {
    count: payload.count || results.length,
    hasMore: Boolean(payload.next),
    page,
    results,
  };
}

export async function downloadGutendexEpub(
  book: GutendexBook
): Promise<{ name: string; data: Uint8Array }> {
  const safeName = `${book.title.replace(/[<>:"/\\|?*]+/g, ' ').trim() || `book-${book.id}`}.epub`;

  if (window.sapira?.fetchEpub) {
    const res = await window.sapira.fetchEpub(book.epubUrl);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Failed to download EPUB');
    }
    const bytes = res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data);
    return { name: safeName, data: bytes };
  }

  const response = await fetch(book.epubUrl);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const buf = await response.arrayBuffer();
  return { name: safeName, data: new Uint8Array(buf) };
}
