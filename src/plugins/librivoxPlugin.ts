import { parsePodcastFeedXml, type PodcastEpisode } from '../utils/podcasts';

export interface LibriVoxBook {
  id: string;
  title: string;
  author: string;
  description: string;
  language: string;
  totalTime: string;
  numSections: number;
  rssUrl: string;
  bookUrl: string;
  coverUrl?: string;
}

export interface LibriVoxCategory {
  id: string;
  queryType: 'title' | 'genre' | 'catalog';
  value: string;
  label: { ro: string; en: string; it: string };
}

export const LIBRIVOX_CATEGORIES: LibriVoxCategory[] = [
  { id: 'catalog', queryType: 'catalog', value: '', label: { ro: 'Tot catalogul', en: 'All books', it: 'Tutto il catalogo' } },
  { id: 'scifi', queryType: 'genre', value: 'Science Fiction', label: { ro: 'Sci-Fi', en: 'Sci-Fi', it: 'Fantascienza' } },
  { id: 'philosophy', queryType: 'genre', value: 'Philosophy', label: { ro: 'Filosofie', en: 'Philosophy', it: 'Filosofia' } },
  { id: 'adventure', queryType: 'genre', value: 'Action & Adventure Fiction', label: { ro: 'Aventură', en: 'Adventure', it: 'Avventura' } },
  { id: 'history', queryType: 'genre', value: 'History', label: { ro: 'Istorie', en: 'History', it: 'Storia' } },
  { id: 'poetry', queryType: 'genre', value: 'Poetry', label: { ro: 'Poezie', en: 'Poetry', it: 'Poesia' } },
  { id: 'mystery', queryType: 'genre', value: 'Detective Fiction', label: { ro: 'Mister', en: 'Mystery', it: 'Giallo' } },
];

interface RawLibriVoxAuthor {
  first_name?: string;
  last_name?: string;
}

interface RawLibriVoxBook {
  id?: string | number;
  title?: string;
  description?: string;
  language?: string;
  totaltime?: string;
  num_sections?: string | number;
  url_rss?: string;
  url_librivox?: string;
  coverart_jpg?: string;
  coverart_thumbnail?: string;
  authors?: RawLibriVoxAuthor[];
}

function safeCoverUrl(value: unknown): string | undefined {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

function stripTags(html: string): string {
  return (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchLibriVoxText(url: string, accept: string): Promise<string> {
  let directError: unknown;
  try {
    const response = await fetch(url, { headers: { Accept: accept } });
    if (response.ok) {
      const body = await response.text();
      if (body.trim()) return body;
    }
    directError = new Error(`LibriVox HTTP ${response.status}`);
  } catch (error) {
    directError = error;
  }

  if (typeof window !== 'undefined' && window.sapira?.fetchPodcastFeed) {
    const res = await window.sapira.fetchPodcastFeed(url);
    if (res.ok && res.xml) return res.xml;
    throw new Error(res.error || (directError instanceof Error ? directError.message : 'LibriVox request failed'));
  }
  throw directError instanceof Error ? directError : new Error('LibriVox request failed');
}

export interface LibriVoxSearchParams {
  title?: string;
  genre?: string;
  limit?: number;
  offset?: number;
}

export async function searchLibriVoxBooksPage(params: LibriVoxSearchParams): Promise<{
  books: LibriVoxBook[];
  rawCount: number;
}> {
  const qs = new URLSearchParams({ format: 'json', limit: String(params.limit ?? 24), coverart: '1', sort_order: 'desc' });
  if (params.offset) qs.set('offset', String(params.offset));
  if (params.title?.trim()) {
    qs.set('title', `^${params.title.trim()}`);
  } else if (params.genre?.trim()) {
    qs.set('genre', params.genre.trim());
  }
  const url = `https://librivox.org/api/feed/audiobooks/?${qs.toString()}`;
  let text: string;
  try {
    text = await fetchLibriVoxText(url, 'application/json');
  } catch (error) {
    if (error instanceof Error && /\b404\b/.test(error.message)) return { books: [], rawCount: 0 };
    throw error;
  }
  const parsed = JSON.parse(text) as { books?: RawLibriVoxBook[] | Record<string, RawLibriVoxBook> };
  const rawList: RawLibriVoxBook[] = Array.isArray(parsed.books)
    ? parsed.books
    : parsed.books && typeof parsed.books === 'object'
      ? Object.values(parsed.books)
      : [];

  const books = rawList
    .filter((b) => Boolean(b.url_rss && /^https?:\/\//i.test(b.url_rss)))
    .map((b) => {
      const authors = Array.isArray(b.authors)
        ? b.authors
            .map((a) => [a.first_name, a.last_name].filter(Boolean).join(' ').trim())
            .filter(Boolean)
            .join(', ')
        : '';
      return {
        id: String(b.id ?? b.url_rss),
        title: (b.title || 'Audiobook').trim(),
        author: authors || 'Public Domain',
        description: stripTags(b.description || '').slice(0, 320),
        language: (b.language || 'English').trim(),
        totalTime: (b.totaltime || '').trim(),
        numSections: Number(b.num_sections) || 0,
        rssUrl: b.url_rss!.trim(),
        bookUrl: (b.url_librivox || '').trim(),
        coverUrl: safeCoverUrl(b.coverart_thumbnail) || safeCoverUrl(b.coverart_jpg),
      };
    });
  return { books, rawCount: rawList.length };
}

export async function searchLibriVoxBooks(params: LibriVoxSearchParams): Promise<LibriVoxBook[]> {
  return (await searchLibriVoxBooksPage(params)).books;
}

export async function loadLibriVoxChapters(book: LibriVoxBook): Promise<PodcastEpisode[]> {
  const text = await fetchLibriVoxText(book.rssUrl, 'application/rss+xml, application/xml, text/xml, */*');
  const feed = parsePodcastFeedXml(text, book.rssUrl, {
    id: `librivox-${book.id}`,
    title: book.title,
    author: book.author,
  });
  return feed.episodes;
}
