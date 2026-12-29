import type { UserPluginFeedItem, UserPluginManifest } from '../../electron/pluginGuard';
import {
  PLUGIN_ID_LIBRIVOX,
  PLUGIN_ID_YOUTUBE_STREAM,
} from '../utils/plugins';
import {
  loadLibriVoxChapters,
  searchLibriVoxBooks,
  searchLibriVoxBooksPage,
  type LibriVoxBook,
} from './librivoxPlugin';
import { fetchAndParsePodcastFeed } from '../utils/podcasts';
import type { PodcastEpisode } from '../utils/podcasts';
import {
  resolveCuratedStationStreams,
  searchRadioStations,
  type CuratedPublicStation,
  type RadioStationItem,
} from '../utils/radioBrowser';
import {
  searchJamendoTracks,
  type JamendoTrack,
} from '../utils/jamendo';
import type { MediaKind } from '../types/media';
import { openverseAudioToLaunch, searchOpenverse } from '../utils/openverse';
import { searchGutendexBooks } from '../utils/gutendex';

export type BuiltinSourcePanel =
  | 'audiobooks'
  | 'youtube-stream'
  | 'radio'
  | 'jamendo'
  | 'openverse'
  | 'ebooks';

export interface BuiltinSourcePlugin {
  id: string;
  pluginId?: string;
  panel: BuiltinSourcePanel;
  name: { ro: string; en: string; it: string };
  description: { ro: string; en: string; it: string };
}

export const BUILTIN_SOURCE_PLUGINS: readonly BuiltinSourcePlugin[] = [
  {
    id: 'librivox',
    pluginId: PLUGIN_ID_LIBRIVOX,
    panel: 'audiobooks',
    name: { ro: 'LibriVox', en: 'LibriVox', it: 'LibriVox' },
    description: { ro: 'Cărți audio din domeniul public', en: 'Public domain audiobooks', it: 'Audiolibri di pubblico dominio' },
  },
  {
    id: 'youtube',
    pluginId: PLUGIN_ID_YOUTUBE_STREAM,
    panel: 'youtube-stream',
    name: { ro: 'YouTube', en: 'YouTube', it: 'YouTube' },
    description: { ro: 'Clipuri și transmisiuni live', en: 'Videos and live streams', it: 'Video e dirette' },
  },
  {
    id: 'radio',
    panel: 'radio',
    name: { ro: 'Radio online', en: 'Internet Radio', it: 'Radio online' },
    description: { ro: 'Posturi radio din toată lumea', en: 'Stations from around the world', it: 'Stazioni da tutto il mondo' },
  },
  {
    id: 'jamendo',
    panel: 'jamendo',
    name: { ro: 'Jamendo', en: 'Jamendo', it: 'Jamendo' },
    description: { ro: 'Muzică independentă cu licențe Creative Commons', en: 'Independent music under Creative Commons licenses', it: 'Musica indipendente con licenze Creative Commons' },
  },
  {
    id: 'openverse',
    panel: 'openverse',
    name: { ro: 'Openverse', en: 'Openverse', it: 'Openverse' },
    description: { ro: 'Muzică și imagini cu licențe deschise', en: 'Openly licensed music and images', it: 'Musica e immagini con licenze aperte' },
  },
  {
    id: 'gutendex',
    panel: 'ebooks',
    name: { ro: 'E-Books (Gutendex)', en: 'E-Books (Gutendex)', it: 'E-Books (Gutendex)' },
    description: { ro: 'Cărți EPUB gratuite din Project Gutenberg', en: 'Free Public Domain EPUB books from Project Gutenberg', it: 'Libri EPUB gratuiti da Project Gutenberg' },
  },
];

export function getBuiltinSourcePlugin(pluginId: string): BuiltinSourcePlugin | undefined {
  return BUILTIN_SOURCE_PLUGINS.find((source) => source.pluginId === pluginId);
}

export interface SourcePlaybackItem {
  url: string;
  title: string;
  artist?: string;
  duration?: number;
  kind?: MediaKind;
  fallbacks?: string[];
  country?: string;
  coverUrl?: string;
  source?: 'podcast' | 'jamendo' | 'openverse';
  licenseUrl?: string;
  licenseType?: string;
  pageUrl?: string;
}

export const USER_FEED_SOURCE_ADAPTER = {
  async resolve(
    plugin: UserPluginManifest,
    feed: UserPluginFeedItem
  ): Promise<SourcePlaybackItem | null> {
    if (feed.kind === 'stream') {
      return {
        url: feed.url,
        title: feed.title,
        artist: feed.author || plugin.name,
      };
    }

    const parsed = await fetchAndParsePodcastFeed(feed.url, {
      title: feed.title,
      author: feed.author || plugin.name,
    });
    const first = parsed.episodes[0];
    if (!first) return null;
    return episodeToPlaybackItem(first, parsed.show.title || feed.title);
  },
};

export interface LibriVoxSourceAdapter {
  search(params: { title?: string; genre?: string; limit?: number; offset?: number }): Promise<LibriVoxBook[]>;
  searchPage(params: { title?: string; genre?: string; limit?: number; offset?: number }): Promise<{ books: LibriVoxBook[]; rawCount: number }>;
  loadItems(book: LibriVoxBook): Promise<PodcastEpisode[]>;
}

export const LIBRIVOX_SOURCE_ADAPTER: LibriVoxSourceAdapter = {
  search: searchLibriVoxBooks,
  searchPage: searchLibriVoxBooksPage,
  loadItems: loadLibriVoxChapters,
};

export const RADIO_SOURCE_ADAPTER = {
  search: searchRadioStations,
  resolveCurated: resolveCuratedStationStreams,
  toPlaybackItem(station: RadioStationItem, artist?: string): SourcePlaybackItem {
    return {
      url: station.url,
      title: station.name,
      kind: station.kind,
      artist: artist || [station.country, station.tags].filter(Boolean).join(' · ') || 'Live Radio',
      fallbacks: station.fallbacks,
      country: station.country,
      coverUrl: station.favicon,
    };
  },
  toCuratedPlaybackItem(
    preset: CuratedPublicStation,
    urls: string[],
    artist: string
  ): SourcePlaybackItem | null {
    const [url, ...fallbacks] = urls;
    if (!url) return null;
    return {
      url,
      title: preset.name,
      kind: 'audio',
      artist,
      fallbacks,
      country: preset.country,
    };
  },
};

export const JAMENDO_SOURCE_ADAPTER = {
  search: searchJamendoTracks,
  toPlaybackItem(track: JamendoTrack): SourcePlaybackItem {
    return {
      url: track.audioUrl,
      title: track.name,
      kind: 'audio',
      artist: [track.artist, track.album].filter(Boolean).join(' · ') || 'Jamendo',
      coverUrl: track.artworkUrl || track.imageUrl,
      duration: track.duration || undefined,
      source: 'jamendo',
      licenseUrl: track.license?.url,
      licenseType: track.license?.type,
      pageUrl: track.pageUrl,
    };
  },
};

export const OPENVERSE_SOURCE_ADAPTER = {
  search: searchOpenverse,
  toPlaybackItem: openverseAudioToLaunch,
};

export const GUTENDEX_SOURCE_ADAPTER = {
  search: searchGutendexBooks,
};

export const AUDIO_SOURCE_ADAPTERS = {
  userFeed: USER_FEED_SOURCE_ADAPTER,
  librivox: LIBRIVOX_SOURCE_ADAPTER,
  radio: RADIO_SOURCE_ADAPTER,
  jamendo: JAMENDO_SOURCE_ADAPTER,
  openverse: OPENVERSE_SOURCE_ADAPTER,
  gutendex: GUTENDEX_SOURCE_ADAPTER,
} as const;

function episodeToPlaybackItem(episode: PodcastEpisode, artist?: string): SourcePlaybackItem {
  return {
    url: episode.audioUrl,
    title: episode.title,
    artist,
    duration: episode.durationSec > 0 ? episode.durationSec : undefined,
    source: 'podcast',
  };
}
