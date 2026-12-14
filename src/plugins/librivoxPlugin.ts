import { fetchAndParsePodcastFeed, type PodcastEpisode } from '../utils/podcasts';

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
}

export interface LibriVoxCategory {
  id: string;
  queryType: 'title' | 'genre' | 'recent';
  value: string;
  label: { ro: string; en: string; it: string };
}

export const LIBRIVOX_CATEGORIES: LibriVoxCategory[] = [
  { id: 'recent', queryType: 'recent', value: '', label: { ro: 'Recente', en: 'Recent', it: 'Recenti' } },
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
  authors?: RawLibriVoxAuthor[];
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

async function fetchJsonText(url: string): Promise<string> {
  if (window.sapira?.fetchPodcastFeed) {
    const res = await window.sapira.fetchPodcastFeed(url);
    if (!res.ok || !res.xml) throw new Error(res.error || 'Request failed');
    return res.xml;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function searchLibriVoxBooks(params: {
  title?: string;
  genre?: string;
  limit?: number;
}): Promise<LibriVoxBook[]> {
  const qs = new URLSearchParams({ format: 'json', limit: String(params.limit ?? 24) });
  if (params.title?.trim()) {
    qs.set('title', `^${params.title.trim()}`);
  } else if (params.genre?.trim()) {
    qs.set('genre', params.genre.trim());
  }
  const url = `https://librivox.org/api/feed/audiobooks/?${qs.toString()}`;
  const text = await fetchJsonText(url);
  const parsed = JSON.parse(text) as { books?: RawLibriVoxBook[] | Record<string, RawLibriVoxBook> };
  const rawList: RawLibriVoxBook[] = Array.isArray(parsed.books)
    ? parsed.books
    : parsed.books && typeof parsed.books === 'object'
      ? Object.values(parsed.books)
      : [];

  return rawList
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
      };
    });
}

export async function loadLibriVoxChapters(book: LibriVoxBook): Promise<PodcastEpisode[]> {
  const feed = await fetchAndParsePodcastFeed(book.rssUrl, {
    id: `librivox-${book.id}`,
    title: book.title,
    author: book.author,
  });
  return feed.episodes;
}
