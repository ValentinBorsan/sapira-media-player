import type { SapiraLanguage } from './i18n';

const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons';

interface BlenderFilm {
  title: string;
  year: number;
  duration: number;
  director?: string;
  license: `by/${string}` | `by-sa/${string}`;
  credit?: string;
  url: string;
  poster: string;
  posterCredit: string;
  posterPage: string;
  page: string;
}

export const BLENDER_FILMS: BlenderFilm[] = [
  {
    title: 'Spring', year: 2019, duration: 464, director: 'Andy Goralczyk', license: 'by/4.0',
    url: `${COMMONS}/transcoded/a/a5/Spring_-_Blender_Open_Movie.webm/Spring_-_Blender_Open_Movie.webm.720p.vp9.webm`,
    poster: `${COMMONS}/0/05/Spring2019PillarPosterBlender.jpg`,
    posterCredit: 'Francesco Siddi · Blender Cloud',
    page: 'https://studio.blender.org/projects/spring/',
    posterPage: 'https://commons.wikimedia.org/wiki/File:Spring2019PillarPosterBlender.jpg',
  },
  {
    title: 'Sintel', year: 2010, duration: 888, director: 'Colin Levy', license: 'by/3.0',
    url: `${COMMONS}/transcoded/f/f1/Sintel_movie_4K.webm/Sintel_movie_4K.webm.720p.vp9.webm`,
    poster: `${COMMONS}/8/8f/Sintel_poster.jpg`,
    posterCredit: 'Blender Foundation · Project Durian',
    page: 'https://studio.blender.org/projects/sintel/',
    posterPage: 'https://commons.wikimedia.org/wiki/File:Sintel_poster.jpg',
  },
  {
    title: 'Big Buck Bunny', year: 2008, duration: 635, director: 'Sacha Goedegebure', license: 'by/3.0',
    url: `${COMMONS}/transcoded/c/c0/Big_Buck_Bunny_4K.webm/Big_Buck_Bunny_4K.webm.720p.vp9.webm`,
    poster: `${COMMONS}/c/c5/Big_buck_bunny_poster_big.jpg`,
    posterCredit: 'Blender Foundation · Project Peach',
    page: 'https://peach.blender.org/',
    posterPage: 'https://commons.wikimedia.org/wiki/File:Big_buck_bunny_poster_big.jpg',
  },
  {
    title: "Wing It!", year: 2023, duration: 238, license: 'by/4.0',
    url: `${COMMONS}/transcoded/3/38/WING_IT%21_-_Blender_Open_Movie-full_movie.webm/WING_IT%21_-_Blender_Open_Movie-full_movie.webm.720p.vp9.webm`,
    poster: './cinema/wing-it.webp',
    posterCredit: 'Blender Studio',
    page: 'https://commons.wikimedia.org/wiki/File:WING_IT%21_-_Blender_Open_Movie-full_movie.webm',
    posterPage: 'https://studio.blender.org/projects/wing-it/',
  },
  {
    title: "Charge", year: 2022, duration: 263, license: 'by/4.0',
    url: `${COMMONS}/transcoded/7/7a/Charge_-_Blender_Open_Movie-full_movie.webm/Charge_-_Blender_Open_Movie-full_movie.webm.720p.vp9.webm`,
    poster: './cinema/charge.webp',
    posterCredit: 'Blender Studio',
    page: 'https://commons.wikimedia.org/wiki/File:Charge_-_Blender_Open_Movie-full_movie.webm',
    posterPage: 'https://studio.blender.org/projects/charge/',
  },
  {
    title: "Sprite Fright", year: 2021, duration: 630, license: 'by/4.0',
    url: `${COMMONS}/transcoded/7/76/Sprite_Fright_-_Blender_Open_Movie-full_movie.webm/Sprite_Fright_-_Blender_Open_Movie-full_movie.webm.720p.vp9.webm`,
    poster: './cinema/sprite-fright.webp',
    posterCredit: 'Blender Studio',
    page: 'https://commons.wikimedia.org/wiki/File:Sprite_Fright_-_Blender_Open_Movie-full_movie.webm',
    posterPage: 'https://studio.blender.org/projects/sprite-fright/',
  },
  {
    title: "Coffee Run", year: 2020, duration: 185, license: 'by/4.0',
    url: `${COMMONS}/transcoded/3/3f/Coffee_Run_-_Blender_Open_Movie-full_movie.webm/Coffee_Run_-_Blender_Open_Movie-full_movie.webm.720p.vp9.webm`,
    poster: './cinema/coffee-run.webp',
    posterCredit: 'Blender Studio',
    page: 'https://commons.wikimedia.org/wiki/File:Coffee_Run_-_Blender_Open_Movie-full_movie.webm',
    posterPage: 'https://studio.blender.org/projects/coffee-run/',
  },
  {
    title: "Cosmos Laundromat: First Cycle", year: 2015, duration: 731, license: 'by-sa/3.0',
    url: `${COMMONS}/transcoded/3/36/Cosmos_Laundromat_-_First_Cycle_-_Official_Blender_Foundation_release.webm/Cosmos_Laundromat_-_First_Cycle_-_Official_Blender_Foundation_release.webm.720p.vp9.webm`,
    poster: './cinema/cosmos-laundromat.webp',
    posterCredit: 'Blender Studio',
    page: 'https://commons.wikimedia.org/wiki/File:Cosmos_Laundromat_-_First_Cycle_-_Official_Blender_Foundation_release.webm',
    posterPage: 'https://studio.blender.org/projects/cosmos-laundromat/',
  },
  {
    title: "Caminandes: Gran Dillama", year: 2013, duration: 146, license: 'by-sa/3.0',
    credit: "(CC) caminandes.com",
    url: `${COMMONS}/transcoded/7/7c/Caminandes_-_Gran_Dillama_-_Blender_Foundation%27s_new_Open_Movie.webm/Caminandes_-_Gran_Dillama_-_Blender_Foundation%27s_new_Open_Movie.webm.720p.vp9.webm`,
    poster: './cinema/caminandes-2.webp',
    posterCredit: 'Blender Studio',
    page: 'https://commons.wikimedia.org/wiki/File:Caminandes_-_Gran_Dillama_-_Blender_Foundation%27s_new_Open_Movie.webm',
    posterPage: 'https://studio.blender.org/projects/caminandes-2/',
  },
  {
    title: "Tears of Steel", year: 2012, duration: 734, license: 'by/3.0',
    url: `https://download.blender.org/demo/movies/ToS/tears_of_steel_720p.mov`,
    poster: './cinema/tears-of-steel.webp',
    posterCredit: 'Blender Studio',
    page: 'https://commons.wikimedia.org/wiki/File:Tears_of_Steel_in_4k_-_Official_Blender_Foundation_release.webm',
    posterPage: 'https://studio.blender.org/projects/tears-of-steel/',
  },
  {
    title: "Elephants Dream", year: 2006, duration: 658, license: 'by/2.5',
    credit: "© Blender Foundation · Netherlands Media Art Institute",
    url: `${COMMONS}/transcoded/2/28/Elephants_Dream_%282006%29_1080p24.webm/Elephants_Dream_%282006%29_1080p24.webm.720p.vp9.webm`,
    poster: './cinema/elephants-dream.webp',
    posterCredit: 'Blender Studio',
    page: 'https://commons.wikimedia.org/wiki/File:Elephants_Dream_%282006%29_1080p24.webm',
    posterPage: 'https://studio.blender.org/projects/elephants-dream/',
  },
];
BLENDER_FILMS.sort((a, b) => b.year - a.year);

export const TMDB_SITE = 'https://www.themoviedb.org';
export const TMDB_LOGO = `${TMDB_SITE}/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg`;
export const DEFAULT_WATCH_REGIONS = ['RO', 'IT', 'US', 'GB', 'DE', 'FR', 'ES', 'CA', 'AU'];
export const OFFER_TYPES = ['flatrate', 'free', 'ads', 'rent', 'buy'] as const;

export type WatchTitle = {
  id: number;
  type: 'movie' | 'tv';
  title: string;
  year?: string;
  poster?: string;
};

interface Provider {
  id: number;
  name: string;
  logo?: string;
}

export type WatchAvailability = Record<string, {
  link?: string;
  offers: Partial<Record<(typeof OFFER_TYPES)[number], Provider[]>>;
}>;


export class CinemaApiError extends Error {
  constructor(public readonly status: number) {
    super(`TMDB request failed (${status})`);
  }
}

async function tmdb<T>(
  path: string, token: string, signal: AbortSignal, params: Record<string, string> = {}
): Promise<T> {
  const url = new URL(`https://api.themoviedb.org/3/${path}`);
  const headers: Record<string, string> = { Accept: 'application/json' };
  const query = new URLSearchParams(params);
  if (/^[a-f0-9]{32}$/i.test(token)) query.set('api_key', token);
  else headers.Authorization = `Bearer ${token}`;
  url.search = query.toString();
  const response = await fetch(url, { signal, headers, redirect: 'error', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new CinemaApiError(response.status);
  return response.json();
}

function imageUrl(path: unknown, size: 'w185' | 'w92'): string | undefined {
  return typeof path === 'string' && /^\/[a-z\d_-]+\.(jpg|jpeg|png|webp)$/i.test(path)
    ? `https://image.tmdb.org/t/p/${size}${path}`
    : undefined;
}

export async function searchWatchTitles(query: string, token: string, language: SapiraLanguage, signal: AbortSignal) {
  interface SearchResult {
    media_type: string;
    id: number;
    title?: string;
    name?: string;
    release_date?: string;
    first_air_date?: string;
    poster_path?: string;
  }
  const tmdbLang =
    language === 'ro' ? 'ro-RO'
    : language === 'it' ? 'it-IT'
    : language === 'fr' ? 'fr-FR'
    : language === 'es' ? 'es-ES'
    : language === 'de' ? 'de-DE'
    : language === 'ar' ? 'ar-SA'
    : 'en-US';
  const { results } = await tmdb<{ results: SearchResult[] }>('search/multi', token, signal, {
    query, language: tmdbLang, include_adult: 'false',
  });
  return results.flatMap((result): WatchTitle[] => {
    const { media_type, id } = result;
    if ((media_type !== 'movie' && media_type !== 'tv') || !Number.isSafeInteger(id) || id < 1) return [];
    const title = media_type === 'movie' ? result.title : result.name;
    if (typeof title !== 'string' || !title.trim()) return [];
    const date = media_type === 'movie' ? result.release_date : result.first_air_date;
    return [{ id, type: media_type, title, year: date?.match(/^\d{4}/)?.[0], poster: imageUrl(result.poster_path, 'w185') }];
  });
}

export async function fetchWatchRegions(token: string, signal: AbortSignal) {
  const { results } = await tmdb<{ results: { iso_3166_1: string }[] }>('watch/providers/regions', token, signal);
  return results.map((item) => item.iso_3166_1).filter((code) => /^[A-Z]{2}$/.test(code));
}

export async function fetchWatchAvailability(title: WatchTitle, token: string, signal: AbortSignal): Promise<WatchAvailability> {
  interface RawProvider { provider_id: number; provider_name: string; logo_path?: string }
  type Region = { link?: string } & Partial<Record<(typeof OFFER_TYPES)[number], RawProvider[]>>;
  const { results } = await tmdb<{ results: Record<string, Region> }>(
    `${title.type}/${title.id}/watch/providers`, token, signal
  );
  return Object.fromEntries(Object.entries(results).map(([region, entry]) => {
    const offers: WatchAvailability[string]['offers'] = {};
    for (const type of OFFER_TYPES) {
      const known = new Set<number>();
      offers[type] = entry[type]?.flatMap(({ provider_id: id, provider_name: name, logo_path: logo }): Provider[] => {
        if (!Number.isSafeInteger(id) || !name?.trim() || known.has(id)) return [];
        known.add(id);
        return [{ id, name, logo: imageUrl(logo, 'w92') }];
      });
    }
    const link = /^https:\/\/www\.themoviedb\.org\/(movie|tv)\/[\w-]+\/watch(?:\?|$)/i.test(entry.link ?? '')
      ? entry.link : undefined;
    return [region, { link, offers }];
  }));
}
