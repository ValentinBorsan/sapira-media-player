import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Film,
  FolderPlus,
  Globe,
  Heart,
  History,
  Layers,
  Loader2,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Scissors,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { MediaKind } from '../types/media';
import { type SapiraLanguage, tr } from '../utils/i18n';
import {
  clearRecentRadios,
  CURATED_PUBLIC_STATIONS,
  DEFAULT_RADIO_COUNTRIES,
  fetchRadioCountries,
  getCuratedSubtitle,
  loadFavoriteStreams,
  loadRadioCollections,
  loadRadioFilterPrefs,
  loadRecentRadios,
  moveFavoriteStream,
  recordRecentRadio,
  removeRecentRadio,
  resolveCuratedStationStreams,
  saveRadioCollections,
  saveRadioFilterPrefs,
  toggleFavoriteStream,
  type CuratedPublicStation,
  type RadioCollection,
  type RadioGenreFilter,
  type RadioStationItem,
} from '../utils/radioBrowser';
import { AUDIO_SOURCE_ADAPTERS } from '../plugins/sourceRegistry';
import {
  loadRadioSlots,
  saveRadioSlots,
  type RadioQuickSlot,
} from '../utils/bookmarksAndClips';

export interface StreamLaunchOptions {
  url: string;
  fallbacks?: string[];
  country?: string;
  sourceUrl?: string;
  resolvedAt?: number;
  muxKey?: string;
  muxCopyVideo?: boolean;
  duration?: number;
  title?: string;
  kind?: MediaKind;
  artist?: string;
  coverUrl?: string;
  forceHls?: boolean;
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

export type StreamTab = 'radio' | 'favorites' | 'presets' | 'recent' | 'collections' | 'url';

interface StreamModalProps {
  open: boolean;
  language?: SapiraLanguage;
  activeStreamUrl?: string | null;
  activeStation?: { name: string; url: string; country?: string } | null;
  onClose: () => void;
  onSubmit: (opts: StreamLaunchOptions) => void;
  onOpenJamendo: () => void;
  initialTab?: StreamTab;
}

interface VerifiedStreamPreset {
  title: string;
  subtitle: string;
  url: string;
  kind: Exclude<MediaKind, 'image'>;
}

const VERIFIED_STREAMS: VerifiedStreamPreset[] = [
  {
    title: 'Tears of Steel — Sci-Fi HD',
    subtitle: 'HLS Video (.m3u8) · Blender Open Movie',
    url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    kind: 'video',
  },
  {
    title: 'Big Buck Bunny — 1080p HD',
    subtitle: 'HLS Video (.m3u8) · Mux Reference',
    url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    kind: 'video',
  },
  {
    title: 'SomaFM — DEF CON Radio',
    subtitle: '24/7 Live Radio · Cyber / Electronic',
    url: 'https://ice2.somafm.com/defcon-128-mp3',
    kind: 'audio',
  },
  {
    title: 'SomaFM — Groove Salad',
    subtitle: '24/7 Live Radio · Downtempo / Chill',
    url: 'https://ice2.somafm.com/groovesalad-128-mp3',
    kind: 'audio',
  },
  {
    title: 'SomaFM — Drone Zone',
    subtitle: '24/7 Live Radio · Atmospheric Ambient',
    url: 'https://ice2.somafm.com/dronezone-128-mp3',
    kind: 'audio',
  },
  {
    title: 'SomaFM — Vaporwaves',
    subtitle: '24/7 Live Radio · Future Funk / Synth',
    url: 'https://ice2.somafm.com/vaporwaves-128-mp3',
    kind: 'audio',
  },
];

const WEB_PLATFORM_RE =
  /(youtube\.com|youtu\.be|twitch\.tv|soundcloud\.com|vimeo\.com|dailymotion\.com|bandcamp\.com|tiktok\.com|twitter\.com|x\.com)/i;

async function readClipboard(): Promise<string> {
  if (window.sapira) return window.sapira.clipboardReadText();
  return navigator.clipboard.readText();
}

async function writeClipboard(text: string): Promise<void> {
  if (window.sapira) {
    await window.sapira.clipboardWriteText(text);
    return;
  }
  await navigator.clipboard.writeText(text);
}

function curatedToStation(spec: CuratedPublicStation, language: SapiraLanguage): RadioStationItem {
  return {
    id: spec.id,
    name: spec.name,
    url: spec.streams[0] || '',
    fallbacks: spec.streams.slice(1),
    country: spec.country,
    tags: getCuratedSubtitle(spec, language),
    codec: spec.badge,
    bitrate: 0,
    homepage: spec.homepage,
    kind: 'audio',
  };
}

export function StreamModal({
  open,
  language = 'ro',
  activeStreamUrl = null,
  activeStation = null,
  onClose,
  onSubmit,
  initialTab = 'radio',
}: StreamModalProps) {
  const isWindowsStore = Boolean(window.sapira?.isWindowsStore);
  const defaultCountry = language === 'it' ? 'IT' : 'RO';
  const initialPrefs = useMemo(() => loadRadioFilterPrefs(defaultCountry), [defaultCountry]);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<StreamTab>(initialTab);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'auto' | 'video' | 'audio'>('auto');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [hasYtDlp, setHasYtDlp] = useState<boolean | null>(null);

  // Android-adapted Radio Hub state
  const [query, setQuery] = useState('');
  const [countryCode, setCountryCode] = useState(initialPrefs.country);
  const [genre, setGenre] = useState<RadioGenreFilter>(initialPrefs.genre);
  const [languageFilter, setLanguageFilter] = useState(initialPrefs.languageFilter);
  const [alphabetical, setAlphabetical] = useState(initialPrefs.alphabetical);
  const [favoritesOnly, setFavoritesOnly] = useState(initialPrefs.favoritesOnly);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [countryCodes, setCountryCodes] = useState(DEFAULT_RADIO_COUNTRIES);
  const [countryDirectoryLoaded, setCountryDirectoryLoaded] = useState(false);
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');

  const [stations, setStations] = useState<RadioStationItem[]>([]);
  const [radioLoading, setRadioLoading] = useState(true);
  const [radioError, setRadioError] = useState(false);
  const [radioRetry, setRadioRetry] = useState(0);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  // Persisted Favorites, Presets (1-6), Recents, Collections
  const [favorites, setFavorites] = useState<RadioStationItem[]>(() => loadFavoriteStreams());
  const [quickSlots, setQuickSlots] = useState<Array<RadioQuickSlot | null>>(() => loadRadioSlots());
  const [recentRadios, setRecentRadios] = useState<RadioStationItem[]>(() => loadRecentRadios());
  const [collections, setCollections] = useState<RadioCollection[]>(() => loadRadioCollections());

  // Popovers & secondary actions
  const [actionStation, setActionStation] = useState<RadioStationItem | null>(null);
  const [assigningPresetIdx, setAssigningPresetIdx] = useState<number | null>(null);
  const [collectionTarget, setCollectionTarget] = useState<RadioStationItem | null>(null);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [editingCollectionId, setEditingCollectionId] = useState<string | null>(null);
  const [editingCollectionName, setEditingCollectionName] = useState('');
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    saveRadioFilterPrefs({ country: countryCode, genre, languageFilter, alphabetical, favoritesOnly });
  }, [countryCode, genre, languageFilter, alphabetical, favoritesOnly]);

  useEffect(() => {
    if (open && !isWindowsStore && window.sapira) {
      window.sapira.checkYtDlp().then(setHasYtDlp).catch(() => setHasYtDlp(false));
    }
  }, [open, isWindowsStore]);

  // Escape & Arrow navigation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (countryPickerOpen) setCountryPickerOpen(false);
        else if (actionStation) setActionStation(null);
        else if (assigningPresetIdx !== null) setAssigningPresetIdx(null);
        else if (collectionTarget) setCollectionTarget(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose, countryPickerOpen, actionStation, assigningPresetIdx, collectionTarget]);

  const countryNames = useMemo(() => new Intl.DisplayNames([language], { type: 'region' }), [language]);
  const priorityCodes = useMemo(
    () =>
      language === 'it'
        ? ['IT', 'RO', 'CH', 'FR', 'GB', 'DE', 'ES', 'US']
        : ['RO', 'MD', 'IT', 'GB', 'FR', 'DE', 'ES', 'CH', 'US'],
    [language]
  );

  const countries = useMemo(() => {
    const mapped = countryCodes.map((code) => ({
      code,
      name: countryNames.of(code) ?? code,
      priority: priorityCodes.indexOf(code),
    }));
    return mapped.sort((a, b) => {
      if (a.priority !== -1 && b.priority !== -1) return a.priority - b.priority;
      if (a.priority !== -1) return -1;
      if (b.priority !== -1) return 1;
      return a.name.localeCompare(b.name, language);
    });
  }, [countryCodes, countryNames, language, priorityCodes]);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [countries, countrySearch]);

  useEffect(() => {
    if (!open || (tab !== 'radio' && tab !== 'presets') || countryDirectoryLoaded) return;
    const controller = new AbortController();
    void fetchRadioCountries(controller.signal).then((codes) => {
      if (controller.signal.aborted) return;
      setCountryCodes(codes);
      setCountryDirectoryLoaded(codes.length > DEFAULT_RADIO_COUNTRIES.length);
    });
    return () => controller.abort();
  }, [open, tab, countryDirectoryLoaded, radioRetry]);

  useEffect(() => {
    if (!open || (tab !== 'radio' && tab !== 'presets')) return;
    const controller = new AbortController();
    const q = query.trim();
    const timer = window.setTimeout(async () => {
      setRadioLoading(true);
      const res = await AUDIO_SOURCE_ADAPTERS.radio.search({
        query: q,
        preset: genre,
        countryCode,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setStations(res ?? []);
        setRadioError(res === null);
        setRadioLoading(false);
      }
    }, q ? 280 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, tab, genre, countryCode, query, radioRetry]);

  const curatedMatches = useMemo(() => {
    const fold = (v: string) => v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const q = fold(query.trim());
    return CURATED_PUBLIC_STATIONS.filter((s) => {
      if (countryCode && s.country !== countryCode) return false;
      if (genre !== 'top' && s.genre !== genre) return false;
      if (q) return fold(`${s.name} ${s.badge} ${getCuratedSubtitle(s, language)}`).includes(q);
      return true;
    }).map((s) => curatedToStation(s, language));
  }, [countryCode, genre, query, language]);

  const languageOptions = useMemo(() => {
    const set = new Map<string, string>();
    for (const s of stations) {
      if (!s.language) continue;
      for (const raw of s.language.split(/[,;]/)) {
        const clean = raw.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!set.has(key)) set.set(key, clean.charAt(0).toUpperCase() + clean.slice(1));
      }
    }
    return [...set.values()].sort((a, b) => a.localeCompare(b, language)).slice(0, 12);
  }, [stations, language]);

  const isFavorite = (st: RadioStationItem) =>
    favorites.some((f) => (st.url && f.url === st.url) || f.id === st.id);

  const visibleExploreStations = useMemo(() => {
    const seen = new Set<string>();
    const merged: RadioStationItem[] = [];
    for (const item of [...curatedMatches, ...stations]) {
      const key = (item.url || item.name.toLowerCase()).trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    const filtered = merged.filter((st) => {
      if (languageFilter && !(st.language || '').toLowerCase().includes(languageFilter.toLowerCase())) {
        return false;
      }
      if (favoritesOnly && !favorites.some((f) => (st.url && f.url === st.url) || f.id === st.id)) {
        return false;
      }
      return true;
    });
    return alphabetical
      ? [...filtered].sort((a, b) => a.name.localeCompare(b.name, language))
      : filtered;
  }, [curatedMatches, stations, languageFilter, favoritesOnly, favorites, alphabetical, language]);

  const filteredFavorites = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? favorites.filter((s) => `${s.name} ${s.tags} ${s.country}`.toLowerCase().includes(q))
      : favorites;
    return alphabetical ? [...list].sort((a, b) => a.name.localeCompare(b.name, language)) : list;
  }, [favorites, query, alphabetical, language]);

  const filteredRecents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? recentRadios.filter((s) => `${s.name} ${s.tags} ${s.country}`.toLowerCase().includes(q))
      : recentRadios;
  }, [recentRadios, query]);

  const genreOptions: Array<{ id: RadioGenreFilter; label: string }> = useMemo(
    () => [
      { id: 'top', label: tr(language, { ro: 'Toate', en: 'All', it: 'Tutte' }) },
      { id: 'news', label: tr(language, { ro: 'Public & Știri', en: 'Public & News', it: 'Notizie & Talk' }) },
      { id: 'pop', label: tr(language, { ro: 'Pop & Hituri', en: 'Pop & Hits', it: 'Pop & Hit' }) },
      { id: 'rock', label: tr(language, { ro: 'Rock & Indie', en: 'Rock & Indie', it: 'Rock & Indie' }) },
      { id: 'jazz', label: tr(language, { ro: 'Jazz & Soul', en: 'Jazz & Soul', it: 'Jazz & Soul' }) },
      { id: 'classical', label: tr(language, { ro: 'Clasic', en: 'Classical', it: 'Classica' }) },
      { id: 'dance', label: tr(language, { ro: 'Dance & Club', en: 'Dance & Club', it: 'Dance & Club' }) },
      { id: 'chill', label: tr(language, { ro: 'Chill & Ambient', en: 'Chill & Ambient', it: 'Chill & Ambient' }) },
      { id: 'synthwave', label: 'Synthwave' },
    ],
    [language]
  );

  const activeFilterCount = [
    Boolean(countryCode),
    genre !== 'top',
    Boolean(languageFilter),
    !alphabetical,
    favoritesOnly,
  ].filter(Boolean).length;

  const filterSummary = [
    countryCode || tr(language, { ro: 'Global', en: 'Global', it: 'Globale' }),
    genre !== 'top' ? genreOptions.find((g) => g.id === genre)?.label : null,
    languageFilter || null,
    favoritesOnly ? tr(language, { ro: 'Doar favorite', en: 'Favorites only', it: 'Solo preferiti' }) : null,
    alphabetical ? 'A–Z' : tr(language, { ro: 'Populare', en: 'Popular', it: 'Popolari' }),
  ]
    .filter(Boolean)
    .join(' · ');

  if (!open) return null;

  // Pre-warm hls.js chunk while the user browses stations so HLS radio starts with 0ms JS load delay
  void import('hls.js').catch(() => {});

  const playStation = async (station: RadioStationItem) => {
    let targetUrl = station.url;
    let fallbacks = station.fallbacks ?? [];

    // Resolve curated station stream on demand if direct URL is empty
    if (!targetUrl) {
      const spec = CURATED_PUBLIC_STATIONS.find((c) => c.id === station.id);
      if (spec) {
        setResolvingId(station.id);
        const urls = await resolveCuratedStationStreams(spec);
        setResolvingId(null);
        if (urls.length === 0) return;
        targetUrl = urls[0];
        fallbacks = urls.slice(1);
      } else {
        return;
      }
    }

    const resolvedStation: RadioStationItem = { ...station, url: targetUrl, fallbacks };
    setRecentRadios((prev) => recordRecentRadio(prev, resolvedStation));
    onSubmit({
      url: targetUrl,
      fallbacks,
      country: station.country,
      title: station.name,
      artist: [
        station.country ? countryNames.of(station.country) ?? station.country : '',
        station.tags,
      ]
        .filter(Boolean)
        .join(' · '),
      coverUrl: station.favicon,
      kind: 'audio',
    });
    onClose();
  };

  const assignPreset = (idx: number, station: RadioStationItem | null) => {
    const next = [...quickSlots];
    next[idx] = station
      ? { name: station.name, url: station.url, country: station.country }
      : null;
    setQuickSlots(next);
    saveRadioSlots(next);
  };

  const handleCreateCollection = (nameRaw: string, initialStation?: RadioStationItem) => {
    const name = nameRaw.trim().slice(0, 40);
    if (!name) return;
    const col: RadioCollection = {
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      stations: initialStation ? [initialStation] : [],
    };
    const next = [col, ...collections];
    setCollections(next);
    saveRadioCollections(next);
    setNewCollectionName('');
  };

  const handleToggleStationInCollection = (colId: string, station: RadioStationItem) => {
    const next = collections.map((col) => {
      if (col.id !== colId) return col;
      const exists = col.stations.some((s) => s.url === station.url || s.id === station.id);
      return {
        ...col,
        stations: exists
          ? col.stations.filter((s) => s.url !== station.url && s.id !== station.id)
          : [...col.stations, station],
      };
    });
    setCollections(next);
    saveRadioCollections(next);
  };

  const handleRenameCollection = (colId: string, nameRaw: string) => {
    const name = nameRaw.trim().slice(0, 40);
    if (!name) return;
    const next = collections.map((c) => (c.id === colId ? { ...c, name } : c));
    setCollections(next);
    saveRadioCollections(next);
    setEditingCollectionId(null);
  };

  const handleDeleteCollection = (colId: string) => {
    const next = collections.filter((c) => c.id !== colId);
    setCollections(next);
    saveRadioCollections(next);
    if (editingCollectionId === colId) setEditingCollectionId(null);
  };

  // URL tab handlers (preserved from Desktop)
  const handlePlayUrl = async () => {
    const trimmed = url.trim();
    if (!trimmed || resolving) return;
    setResolveError(null);

    if (!isWindowsStore && WEB_PLATFORM_RE.test(trimmed) && window.sapira) {
      setResolving(true);
      const res = await window.sapira.resolveExternalStream(trimmed, mode === 'audio');
      setResolving(false);

      if (!res.ok || !res.streamUrl) {
        setResolveError(
          res.error ||
            tr(language, {
              ro: 'Linkul extern nu a putut fi rezolvat',
              en: 'Could not resolve external link',
              it: 'Impossibile risolvere il link esterno',
            })
        );
        return;
      }

      onSubmit({
        url: res.streamUrl,
        sourceUrl: trimmed,
        resolvedAt: Date.now(),
        muxKey: res.muxKey,
        muxCopyVideo: res.copyVideo,
        duration: res.duration,
        title: title.trim() || res.title || 'Web Stream',
        kind: mode === 'auto' ? res.kind : mode,
        artist: res.artist,
        coverUrl: res.thumbnail,
        forceHls: res.isHls,
      });
      setUrl('');
      setTitle('');
      onClose();
      return;
    }

    onSubmit({
      url: trimmed,
      title: title.trim() || undefined,
      kind: mode === 'auto' ? undefined : mode,
    });
    setUrl('');
    setTitle('');
    onClose();
  };

  const handlePaste = async () => {
    try {
      const clip = (await readClipboard()).trim();
      if (!clip) return;
      setUrl(clip);
      urlInputRef.current?.focus();
    } catch {
      // Ignore
    }
  };

  const handleCopy = async () => {
    if (!url) return;
    try {
      await writeClipboard(url);
    } catch {
      // Ignore
    }
  };

  const handleCut = async () => {
    if (!url) return;
    try {
      await writeClipboard(url);
      setUrl('');
    } catch {
      // Ignore
    }
  };

  const renderStationRow = (
    st: RadioStationItem,
    idx: number,
    listLen: number,
    options?: { allowReorder?: boolean; isRecent?: boolean }
  ) => {
    const active = Boolean(activeStreamUrl && st.url && st.url === activeStreamUrl);
    const fav = isFavorite(st);
    const isBusy = resolvingId === st.id;
    const countryLabel =
      st.country && st.country.length === 2 ? countryNames.of(st.country) ?? st.country : st.country;
    const detail = [
      countryLabel,
      st.tags,
      st.codec,
      st.bitrate > 0 ? `${st.bitrate} kbps` : '',
    ]
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .join(' · ');

    return (
      <div
        key={`${st.id}-${st.url}-${idx}`}
        className={`sradio-row ${active ? 'is-active' : ''}`}
      >
        <button
          type="button"
          className="sradio-row-main"
          data-remote-item="station"
          data-radio-nav="1"
          onClick={() => void playStation(st)}
        >
          <div className={`sradio-logo ${active ? 'is-active' : ''}`}>
            {st.favicon && !brokenLogos[st.favicon] ? (
              <img
                src={st.favicon}
                alt=""
                loading="lazy"
                onError={() => setBrokenLogos((p) => ({ ...p, [st.favicon!]: true }))}
              />
            ) : (
              <Radio size={18} />
            )}
          </div>
          <div className="sradio-row-info">
            <div className="sradio-row-title-line">
              <span className="sradio-row-title">{st.name}</span>
              {isBusy && <Loader2 size={13} className="spin" />}
              {active && <span className="sradio-live-pill">LIVE</span>}
            </div>
            <span className="sradio-row-meta">{detail || 'Radio'}</span>
          </div>
        </button>

        <div className="sradio-row-actions">
          {options?.allowReorder && (
            <>
              <button
                type="button"
                className="sradio-icon-btn"
                disabled={idx === 0}
                onClick={() => setFavorites((prev) => moveFavoriteStream(prev, st, -1))}
                title={tr(language, { ro: 'Mută mai sus', en: 'Move up', it: 'Sposta su' })}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className="sradio-icon-btn"
                disabled={idx === listLen - 1}
                onClick={() => setFavorites((prev) => moveFavoriteStream(prev, st, 1))}
                title={tr(language, { ro: 'Mută mai jos', en: 'Move down', it: 'Sposta giù' })}
              >
                <ArrowDown size={14} />
              </button>
            </>
          )}
          <button
            type="button"
            className={`sradio-icon-btn ${fav ? 'is-accent' : ''}`}
            onClick={() => setFavorites((prev) => toggleFavoriteStream(prev, st))}
            title={
              fav
                ? tr(language, { ro: 'Elimină de la favorite', en: 'Remove favorite', it: 'Rimuovi preferito' })
                : tr(language, { ro: 'Adaugă la favorite', en: 'Add to favorites', it: 'Aggiungi ai preferiti' })
            }
          >
            <Heart size={15} fill={fav ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className="sradio-icon-btn"
            onClick={() => setActionStation(st)}
            title={tr(language, { ro: 'Mai multe acțiuni', en: 'More actions', it: 'Altre azioni' })}
          >
            <MoreHorizontal size={16} />
          </button>
        </div>
      </div>
    );
  };

  const presetCandidatePool = useMemo(() => {
    const seen = new Set<string>();
    const list: RadioStationItem[] = [];
    for (const s of [...favorites, ...recentRadios, ...visibleExploreStations]) {
      if (!s.url || seen.has(s.url)) continue;
      seen.add(s.url);
      list.push(s);
    }
    return list;
  }, [favorites, recentRadios, visibleExploreStations]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        className="sradio-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Sapira Radio"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — Android Sapira Radio editorial identity */}
        <header className="sradio-header">
          <div className="sradio-header-title">
            <div className="sradio-header-badge">
              <Radio size={18} />
            </div>
            <div>
              <h2>Sapira Radio</h2>
              <p>
                {tr(language, {
                  ro: 'Posturi live · favorite · preseturi · colecții',
                  en: 'Live stations · favorites · presets · collections',
                  it: 'Stazioni live · preferiti · preset · raccolte',
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="sradio-close-btn"
            onClick={onClose}
            aria-label={tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
          >
            <X size={16} />
          </button>
        </header>

        {/* Hub Navigation Tabs */}
        <nav className="sradio-tabs" role="tablist">
          {(
            [
              { id: 'radio', label: tr(language, { ro: 'Explorează', en: 'Explore', it: 'Esplora' }) },
              {
                id: 'favorites',
                label: tr(language, { ro: 'Favorite', en: 'Favorites', it: 'Preferiti' }),
                count: favorites.length,
              },
              { id: 'presets', label: tr(language, { ro: 'Preseturi', en: 'Presets', it: 'Preset' }) },
              {
                id: 'recent',
                label: tr(language, { ro: 'Ascultate', en: 'Recent', it: 'Recenti' }),
                count: recentRadios.length,
              },
              {
                id: 'collections',
                label: tr(language, { ro: 'Colecții', en: 'Collections', it: 'Raccolte' }),
                count: collections.length,
              },
              { id: 'url', label: tr(language, { ro: 'URL & Stream', en: 'URL & Stream', it: 'URL & Stream' }) },
            ] as Array<{ id: StreamTab; label: string; count?: number }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`sradio-tab ${tab === t.id ? 'is-active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              <span>{t.label}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span className="sradio-tab-count">{t.count}</span>
              )}
            </button>
          ))}
        </nav>

        {/* Search + Country + Collapsible Filters bar (Explore / Favorites / Recent) */}
        {(tab === 'radio' || tab === 'favorites' || tab === 'recent') && (
          <div className="sradio-toolbar">
            <div className="sradio-search-wrap">
              <Search size={15} className="sradio-search-ico" />
              <input
                type="search"
                className="sradio-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr(language, {
                  ro: 'Caută posturi radio…',
                  en: 'Search radio stations…',
                  it: 'Cerca stazioni radio…',
                })}
              />
              {query && (
                <button
                  type="button"
                  className="sradio-search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {tab === 'radio' && (
              <>
                <button
                  type="button"
                  className="sradio-country-btn"
                  onClick={() => {
                    setCountrySearch('');
                    setCountryPickerOpen(true);
                  }}
                >
                  <Globe size={14} />
                  <span>{countryCode || tr(language, { ro: 'Global', en: 'Global', it: 'Globale' })}</span>
                  <ChevronDown size={13} />
                </button>

                <button
                  type="button"
                  className={`sradio-filter-toggle ${filtersOpen ? 'is-open' : ''}`}
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen((v) => !v)}
                >
                  <SlidersHorizontal size={14} />
                  <span>{tr(language, { ro: 'Filtre', en: 'Filters', it: 'Filtri' })}</span>
                  {activeFilterCount > 0 && <span className="sradio-filter-badge">{activeFilterCount}</span>}
                </button>
              </>
            )}

            {tab === 'recent' && recentRadios.length > 0 && (
              <button
                type="button"
                className="sradio-text-btn"
                onClick={() => setRecentRadios(clearRecentRadios())}
              >
                <Trash2 size={13} />
                <span>{tr(language, { ro: 'Șterge istoricul', en: 'Clear history', it: 'Cancella cronologia' })}</span>
              </button>
            )}
          </div>
        )}

        {/* Active filter summary + Collapsible Android-style filter drawer */}
        {tab === 'radio' && (
          <div className="sradio-filter-strip">
            <span className="sradio-filter-summary">{filterSummary}</span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="sradio-reset-btn"
                onClick={() => {
                  setCountryCode(defaultCountry);
                  setGenre('top');
                  setLanguageFilter('');
                  setAlphabetical(true);
                  setFavoritesOnly(false);
                }}
              >
                <RotateCcw size={12} />
                <span>{tr(language, { ro: 'Resetează', en: 'Reset', it: 'Reimposta' })}</span>
              </button>
            )}
          </div>
        )}

        {tab === 'radio' && filtersOpen && (
          <div className="sradio-filters-panel">
            <div className="sradio-filter-group">
              <span className="sradio-filter-label">
                {tr(language, { ro: 'Sortare', en: 'Sort order', it: 'Ordinamento' })}
              </span>
              <div className="sradio-chip-row">
                <button
                  type="button"
                  className={`sradio-chip ${alphabetical ? 'is-active' : ''}`}
                  onClick={() => setAlphabetical(true)}
                >
                  A–Z
                </button>
                <button
                  type="button"
                  className={`sradio-chip ${!alphabetical ? 'is-active' : ''}`}
                  onClick={() => setAlphabetical(false)}
                >
                  {tr(language, { ro: 'Populare', en: 'Popular', it: 'Popolari' })}
                </button>
                <button
                  type="button"
                  className={`sradio-chip ${favoritesOnly ? 'is-active' : ''}`}
                  onClick={() => setFavoritesOnly((v) => !v)}
                >
                  <Heart size={12} fill={favoritesOnly ? 'currentColor' : 'none'} />
                  <span>{tr(language, { ro: 'Doar favorite', en: 'Favorites only', it: 'Solo preferiti' })}</span>
                </button>
              </div>
            </div>

            <div className="sradio-filter-group">
              <span className="sradio-filter-label">
                {tr(language, { ro: 'Categorie', en: 'Category', it: 'Categoria' })}
              </span>
              <div className="sradio-chip-row">
                {genreOptions.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`sradio-chip ${genre === g.id ? 'is-active' : ''}`}
                    onClick={() => setGenre(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {languageOptions.length > 0 && (
              <div className="sradio-filter-group">
                <span className="sradio-filter-label">
                  {tr(language, { ro: 'Limbă', en: 'Language', it: 'Lingua' })}
                </span>
                <div className="sradio-chip-row">
                  <button
                    type="button"
                    className={`sradio-chip ${!languageFilter ? 'is-active' : ''}`}
                    onClick={() => setLanguageFilter('')}
                  >
                    {tr(language, { ro: 'Toate limbile', en: 'All languages', it: 'Tutte le lingue' })}
                  </button>
                  {languageOptions.map((langOpt) => (
                    <button
                      key={langOpt}
                      type="button"
                      className={`sradio-chip ${languageFilter.toLowerCase() === langOpt.toLowerCase() ? 'is-active' : ''}`}
                      onClick={() => setLanguageFilter(langOpt)}
                    >
                      {langOpt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main Scrollable Content Area */}
        <div className="sradio-body">
          {/* TAB: EXPLORE */}
          {tab === 'radio' && (
            <>
              {radioLoading && visibleExploreStations.length === 0 ? (
                <div className="sradio-empty">
                  <Loader2 size={22} className="spin" />
                  <span>{tr(language, { ro: 'Se încarcă posturile…', en: 'Loading stations…', it: 'Caricamento stazioni…' })}</span>
                </div>
              ) : radioError && visibleExploreStations.length === 0 ? (
                <div className="sradio-empty">
                  <span>
                    {tr(language, {
                      ro: 'Nu am putut încărca catalogul radio.',
                      en: 'The station catalog could not be loaded.',
                      it: 'Impossibile caricare il catalogo radio.',
                    })}
                  </span>
                  <button type="button" className="sradio-accent-btn" onClick={() => setRadioRetry((n) => n + 1)}>
                    {tr(language, { ro: 'Reîncearcă', en: 'Retry', it: 'Riprova' })}
                  </button>
                </div>
              ) : visibleExploreStations.length === 0 ? (
                <div className="sradio-empty">
                  <span>
                    {tr(language, {
                      ro: 'Nu există posturi pentru aceste filtre.',
                      en: 'No stations match these filters.',
                      it: 'Nessuna stazione corrisponde ai filtri.',
                    })}
                  </span>
                </div>
              ) : (
                <div className="sradio-list">
                  {visibleExploreStations.map((st, idx) =>
                    renderStationRow(st, idx, visibleExploreStations.length)
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB: FAVORITES */}
          {tab === 'favorites' && (
            <>
              {filteredFavorites.length === 0 ? (
                <div className="sradio-empty">
                  <Heart size={24} />
                  <span>
                    {tr(language, {
                      ro: 'Posturile tale favorite apar aici. Apasă pe inimă pentru a salva un post.',
                      en: 'Your favorite stations appear here. Click the heart on any station to save it.',
                      it: 'Le tue stazioni preferite appaiono qui. Tocca il cuore su qualsiasi stazione per salvarla.',
                    })}
                  </span>
                </div>
              ) : (
                <div className="sradio-list">
                  {filteredFavorites.map((st, idx) =>
                    renderStationRow(st, idx, filteredFavorites.length, { allowReorder: !alphabetical })
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB: PRESETS (6 quick slots adapted to Desktop 3×2 grid) */}
          {tab === 'presets' && (
            <div className="sradio-presets-wrap">
              <div className="sradio-presets-head">
                <p>
                  {tr(language, {
                    ro: 'Șase preseturi pentru posturile ascultate des. Click pentru redare sau atribuire rapidă.',
                    en: 'Six presets for stations you listen to often. Click to play or assign quickly.',
                    it: 'Sei preset per le stazioni che ascolti più spesso. Clic per riprodurre o assegnare.',
                  })}
                </p>
                {activeStation && (
                  <button
                    type="button"
                    className="sradio-chip is-active"
                    onClick={() => {
                      const emptyIdx = quickSlots.findIndex((s) => !s);
                      assignPreset(emptyIdx >= 0 ? emptyIdx : 5, {
                        id: activeStation.url,
                        name: activeStation.name,
                        url: activeStation.url,
                        country: activeStation.country || '',
                        tags: '',
                        bitrate: 0,
                        kind: 'audio',
                      });
                    }}
                  >
                    <BookmarkPlus size={13} />
                    <span>{tr(language, { ro: 'Salvează postul activ', en: 'Save active station', it: 'Salva attiva' })}</span>
                  </button>
                )}
              </div>

              <div className="sradio-presets-grid">
                {quickSlots.map((slot, idx) => {
                  const isCurrent = Boolean(slot && activeStreamUrl && slot.url === activeStreamUrl);
                  return (
                    <div
                      key={idx}
                      className={`sradio-preset-card ${slot ? 'has-station' : ''} ${isCurrent ? 'is-active' : ''}`}
                    >
                      <button
                        type="button"
                        className="sradio-preset-main"
                        data-remote-item={slot ? 'station' : undefined}
                        onClick={() => {
                          if (slot) {
                            void playStation({
                              id: slot.url,
                              name: slot.name,
                              url: slot.url,
                              country: slot.country || '',
                              tags: '',
                              bitrate: 0,
                              kind: 'audio',
                            });
                          } else {
                            setAssigningPresetIdx(idx);
                          }
                        }}
                      >
                        <div className="sradio-preset-top">
                          <span className="sradio-preset-num">{idx + 1}</span>
                          {isCurrent && <span className="sradio-live-pill">LIVE</span>}
                        </div>
                        <span className="sradio-preset-name">
                          {slot?.name ||
                            tr(language, { ro: 'Atribuie post', en: 'Assign station', it: 'Assegna stazione' })}
                        </span>
                        <span className="sradio-preset-sub">
                          {slot?.country
                            ? countryNames.of(slot.country) ?? slot.country
                            : tr(language, { ro: 'Slot liber', en: 'Empty slot', it: 'Slot vuoto' })}
                        </span>
                      </button>
                      <div className="sradio-preset-actions">
                        <button
                          type="button"
                          className="sradio-icon-btn"
                          onClick={() => setAssigningPresetIdx(idx)}
                          title={tr(language, { ro: 'Schimbă postul', en: 'Change station', it: 'Cambia stazione' })}
                        >
                          <Pencil size={13} />
                        </button>
                        {slot && (
                          <button
                            type="button"
                            className="sradio-icon-btn"
                            onClick={() => assignPreset(idx, null)}
                            title={tr(language, { ro: 'Eliberează slotul', en: 'Clear slot', it: 'Svuota slot' })}
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: RECENT */}
          {tab === 'recent' && (
            <>
              {filteredRecents.length === 0 ? (
                <div className="sradio-empty">
                  <History size={24} />
                  <span>
                    {tr(language, {
                      ro: 'Posturile radio ascultate recent vor apărea aici.',
                      en: 'Recently played radio stations will appear here.',
                      it: 'Le stazioni radio ascoltate di recente appariranno qui.',
                    })}
                  </span>
                </div>
              ) : (
                <div className="sradio-list">
                  {filteredRecents.map((st, idx) =>
                    renderStationRow(st, idx, filteredRecents.length, { isRecent: true })
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB: COLLECTIONS */}
          {tab === 'collections' && (
            <div className="sradio-collections-wrap">
              <form
                className="sradio-create-col"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateCollection(newCollectionName);
                }}
              >
                <input
                  type="text"
                  className="sradio-search-input"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value.slice(0, 40))}
                  placeholder={tr(language, {
                    ro: 'Nume colecție nouă (ex. Dimineață, Jazz)…',
                    en: 'New collection name (e.g. Morning, Jazz)…',
                    it: 'Nome nuova raccolta (es. Mattina, Jazz)…',
                  })}
                />
                <button
                  type="submit"
                  className="sradio-accent-btn"
                  disabled={!newCollectionName.trim()}
                >
                  <Plus size={14} />
                  <span>{tr(language, { ro: 'Creează', en: 'Create', it: 'Crea' })}</span>
                </button>
              </form>

              {collections.length === 0 ? (
                <div className="sradio-empty">
                  <Layers size={24} />
                  <span>
                    {tr(language, {
                      ro: 'Creează colecții proprii de posturi radio. Ștergerea unei colecții nu elimină posturile din Favorite.',
                      en: 'Create personal radio collections. Deleting a collection never removes stations from Favorites.',
                      it: 'Crea raccolte personali. Eliminare una raccolta non rimuove le stazioni dai Preferiti.',
                    })}
                  </span>
                </div>
              ) : (
                <div className="sradio-col-list">
                  {collections.map((col) => (
                    <div key={col.id} className="sradio-col-card">
                      <div className="sradio-col-head">
                        {editingCollectionId === col.id ? (
                          <form
                            className="sradio-col-rename"
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleRenameCollection(col.id, editingCollectionName);
                            }}
                          >
                            <input
                              type="text"
                              className="sradio-search-input"
                              value={editingCollectionName}
                              onChange={(e) => setEditingCollectionName(e.target.value.slice(0, 40))}
                              autoFocus
                            />
                            <button type="submit" className="sradio-icon-btn is-accent">
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              className="sradio-icon-btn"
                              onClick={() => setEditingCollectionId(null)}
                            >
                              <X size={14} />
                            </button>
                          </form>
                        ) : (
                          <div>
                            <strong>{col.name}</strong>
                            <span>
                              {col.stations.length}{' '}
                              {tr(language, { ro: 'posturi', en: 'stations', it: 'stazioni' })}
                            </span>
                          </div>
                        )}
                        <div className="sradio-row-actions">
                          <button
                            type="button"
                            className="sradio-icon-btn"
                            onClick={() => {
                              setEditingCollectionId(col.id);
                              setEditingCollectionName(col.name);
                            }}
                            title={tr(language, { ro: 'Redenumește', en: 'Rename', it: 'Rinomina' })}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="sradio-icon-btn"
                            onClick={() => handleDeleteCollection(col.id)}
                            title={tr(language, { ro: 'Șterge colecția', en: 'Delete collection', it: 'Elimina raccolta' })}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      {col.stations.length > 0 && (
                        <div className="sradio-col-stations">
                          {col.stations.map((st) => (
                            <div key={st.url || st.id} className="sradio-col-station-row">
                              <button
                                data-remote-item="station"
                                type="button"
                                className="sradio-col-play"
                                onClick={() => void playStation(st)}
                              >
                                <Play size={12} fill="currentColor" />
                                <span>{st.name}</span>
                              </button>
                              <button
                                type="button"
                                className="sradio-icon-btn"
                                onClick={() => handleToggleStationInCollection(col.id, st)}
                                title={tr(language, { ro: 'Elimină din colecție', en: 'Remove from collection', it: 'Rimuovi dalla raccolta' })}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: URL & STREAM (Desktop preserved direct stream launcher) */}
          {tab === 'url' && (
            <div className="sradio-url-wrap">
              <div className="sradio-url-field">
                <label className="sradio-filter-label">
                  {tr(language, { ro: 'URL Stream (HLS, MP3, AAC, MP4)', en: 'Stream URL (HLS, MP3, AAC, MP4)', it: 'URL Stream (HLS, MP3, AAC, MP4)' })}
                </label>
                <div className="sradio-url-row">
                  <input
                    ref={urlInputRef}
                    type="url"
                    className="sradio-search-input"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handlePlayUrl();
                    }}
                    placeholder="https://stream.example.com/live.m3u8"
                    autoFocus
                  />
                  <button type="button" className="sradio-icon-btn" onClick={() => void handlePaste()} title="Paste">
                    <ClipboardPaste size={14} />
                  </button>
                  <button type="button" className="sradio-icon-btn" onClick={() => void handleCopy()} title="Copy">
                    <Copy size={14} />
                  </button>
                  <button type="button" className="sradio-icon-btn" onClick={() => void handleCut()} title="Cut">
                    <Scissors size={14} />
                  </button>
                </div>
              </div>

              <div className="sradio-url-meta-row">
                <input
                  type="text"
                  className="sradio-search-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={tr(language, { ro: 'Titlu opțional…', en: 'Optional title…', it: 'Titolo opzionale…' })}
                />
                <div className="sradio-chip-row">
                  {(['auto', 'audio', 'video'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`sradio-chip ${mode === m ? 'is-active' : ''}`}
                      onClick={() => setMode(m)}
                    >
                      {m === 'auto' ? 'Auto' : m === 'audio' ? 'Audio' : 'Video'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="sradio-accent-btn"
                  onClick={() => void handlePlayUrl()}
                  disabled={!url.trim() || resolving}
                >
                  {resolving ? <Loader2 size={14} className="spin" /> : <Play size={14} fill="currentColor" />}
                  <span>{tr(language, { ro: 'Redă URL', en: 'Play URL', it: 'Riproduci URL' })}</span>
                </button>
              </div>

              {resolveError && <p className="sradio-error-text">{resolveError}</p>}
              {!isWindowsStore && hasYtDlp === false && WEB_PLATFORM_RE.test(url) && (
                <p className="sradio-hint-text">
                  {tr(language, {
                    ro: 'Pentru platforme web externe, instalează yt-dlp în sistem.',
                    en: 'Install yt-dlp on your system to resolve external web platform URLs.',
                    it: 'Installa yt-dlp sul sistema per risolvere URL di piattaforme esterne.',
                  })}
                </p>
              )}

              <div className="sradio-filter-group">
                <span className="sradio-filter-label">
                  {tr(language, { ro: 'Fluxuri verificate', en: 'Verified streams', it: 'Stream verificati' })}
                </span>
                <div className="sradio-list">
                  {VERIFIED_STREAMS.map((preset) => (
                    <div key={preset.url} className="sradio-row">
                      <button
                        type="button"
                        className="sradio-row-main"
                        onClick={() => {
                          onSubmit({ url: preset.url, title: preset.title, kind: preset.kind });
                          onClose();
                        }}
                      >
                        <div className="sradio-logo">
                          {preset.kind === 'video' ? <Film size={16} /> : <Radio size={16} />}
                        </div>
                        <div className="sradio-row-info">
                          <span className="sradio-row-title">{preset.title}</span>
                          <span className="sradio-row-meta">{preset.subtitle}</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="sradio-chip is-active"
                        onClick={() => {
                          onSubmit({ url: preset.url, title: preset.title, kind: preset.kind });
                          onClose();
                        }}
                      >
                        <Play size={11} fill="currentColor" />
                        <span>Play</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Country Picker Sub-Dialog (Android SapiraSearchableSelector adapted) */}
        {countryPickerOpen && (
          <div className="sradio-suboverlay" onClick={() => setCountryPickerOpen(false)}>
            <div className="sradio-subdialog" onClick={(e) => e.stopPropagation()}>
              <div className="sradio-subhead">
                <h3>{tr(language, { ro: 'Selectează țara', en: 'Choose country', it: 'Scegli paese' })}</h3>
                <button type="button" className="sradio-icon-btn" onClick={() => setCountryPickerOpen(false)}>
                  <X size={15} />
                </button>
              </div>
              <input
                type="search"
                className="sradio-search-input"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder={tr(language, { ro: 'Caută țară…', en: 'Search country…', it: 'Cerca paese…' })}
                autoFocus
              />
              <div className="sradio-sublist">
                <button
                  type="button"
                  className={`sradio-suboption ${!countryCode ? 'is-active' : ''}`}
                  onClick={() => {
                    setCountryCode('');
                    setCountryPickerOpen(false);
                  }}
                >
                  <span>{tr(language, { ro: 'Global (Toate țările)', en: 'Global (All countries)', it: 'Globale (Tutti i paesi)' })}</span>
                  {!countryCode && <Check size={14} />}
                </button>
                {filteredCountries.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    className={`sradio-suboption ${countryCode === c.code ? 'is-active' : ''}`}
                    onClick={() => {
                      setCountryCode(c.code);
                      setCountryPickerOpen(false);
                    }}
                  >
                    <span>
                      {c.name} <small>({c.code})</small>
                    </span>
                    {countryCode === c.code && <Check size={14} />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Station Action Dialog (Android RadioStationActionSheet adapted) */}
        {actionStation && (
          <div className="sradio-suboverlay" onClick={() => setActionStation(null)}>
            <div className="sradio-subdialog" onClick={(e) => e.stopPropagation()}>
              <div className="sradio-subhead">
                <div style={{ minWidth: 0 }}>
                  <h3>{actionStation.name}</h3>
                  <p className="sradio-submeta">{actionStation.tags || actionStation.country || 'Radio'}</p>
                </div>
                <button type="button" className="sradio-icon-btn" onClick={() => setActionStation(null)}>
                  <X size={15} />
                </button>
              </div>

              <div className="sradio-action-list">
                <button
                  type="button"
                  className="sradio-suboption"
                  onClick={() => {
                    const s = actionStation;
                    setActionStation(null);
                    void playStation(s);
                  }}
                >
                  <Play size={14} />
                  <span>{tr(language, { ro: 'Redă acum', en: 'Play now', it: 'Riproduci ora' })}</span>
                </button>
                <button
                  type="button"
                  className="sradio-suboption"
                  onClick={() => {
                    setFavorites((prev) => toggleFavoriteStream(prev, actionStation));
                    setActionStation(null);
                  }}
                >
                  <Heart size={14} fill={isFavorite(actionStation) ? 'currentColor' : 'none'} />
                  <span>
                    {isFavorite(actionStation)
                      ? tr(language, { ro: 'Elimină de la favorite', en: 'Remove favorite', it: 'Rimuovi preferito' })
                      : tr(language, { ro: 'Adaugă la favorite', en: 'Add to favorites', it: 'Aggiungi ai preferiti' })}
                  </span>
                </button>
                <button
                  type="button"
                  className="sradio-suboption"
                  onClick={() => {
                    setCollectionTarget(actionStation);
                    setActionStation(null);
                  }}
                >
                  <FolderPlus size={14} />
                  <span>{tr(language, { ro: 'Adaugă la colecție', en: 'Add to collection', it: 'Aggiungi alla raccolta' })}</span>
                </button>

                <div className="sradio-preset-inline">
                  <span>{tr(language, { ro: 'Atribuie preset:', en: 'Assign preset:', it: 'Assegna preset:' })}</span>
                  <div className="sradio-chip-row">
                    {[0, 1, 2, 3, 4, 5].map((i) => {
                      const assigned = Boolean(quickSlots[i]?.url && quickSlots[i]?.url === actionStation.url);
                      return (
                        <button
                          key={i}
                          type="button"
                          className={`sradio-chip ${assigned ? 'is-active' : ''}`}
                          onClick={() => {
                            assignPreset(i, actionStation);
                            setActionStation(null);
                          }}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {actionStation.url && (
                  <button
                    type="button"
                    className="sradio-suboption"
                    onClick={async () => {
                      await writeClipboard(actionStation.url);
                      setCopiedId(actionStation.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                  >
                    <Copy size={14} />
                    <span>
                      {copiedId === actionStation.id
                        ? tr(language, { ro: 'URL copiat', en: 'URL copied', it: 'URL copiato' })
                        : tr(language, { ro: 'Copiază URL stream', en: 'Copy stream URL', it: 'Copia URL stream' })}
                    </span>
                  </button>
                )}

                {actionStation.homepage && (
                  <button
                    type="button"
                    className="sradio-suboption"
                    onClick={() => {
                      window.open(actionStation.homepage, '_blank', 'noopener,noreferrer');
                      setActionStation(null);
                    }}
                  >
                    <ExternalLink size={14} />
                    <span>{tr(language, { ro: 'Deschide site-ul oficial', en: 'Open official website', it: 'Apri il sito ufficiale' })}</span>
                  </button>
                )}

                {tab === 'recent' && (
                  <button
                    type="button"
                    className="sradio-suboption is-danger"
                    onClick={() => {
                      setRecentRadios((prev) => removeRecentRadio(prev, actionStation));
                      setActionStation(null);
                    }}
                  >
                    <Trash2 size={14} />
                    <span>{tr(language, { ro: 'Elimină din istoric', en: 'Remove from history', it: 'Rimuovi dalla cronologia' })}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Assign Preset Picker Dialog */}
        {assigningPresetIdx !== null && (
          <div className="sradio-suboverlay" onClick={() => setAssigningPresetIdx(null)}>
            <div className="sradio-subdialog" onClick={(e) => e.stopPropagation()}>
              <div className="sradio-subhead">
                <h3>
                  {tr(language, { ro: 'Alege post pentru Preset', en: 'Choose station for Preset', it: 'Scegli stazione per Preset' })}{' '}
                  {assigningPresetIdx + 1}
                </h3>
                <button type="button" className="sradio-icon-btn" onClick={() => setAssigningPresetIdx(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="sradio-sublist">
                {presetCandidatePool.slice(0, 40).map((st) => (
                  <button
                    key={st.url}
                    type="button"
                    className="sradio-suboption"
                    onClick={() => {
                      assignPreset(assigningPresetIdx, st);
                      setAssigningPresetIdx(null);
                    }}
                  >
                    <span>{st.name}</span>
                    {quickSlots[assigningPresetIdx]?.url === st.url && <Check size={14} />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Add to Collection Dialog */}
        {collectionTarget && (
          <div className="sradio-suboverlay" onClick={() => setCollectionTarget(null)}>
            <div className="sradio-subdialog" onClick={(e) => e.stopPropagation()}>
              <div className="sradio-subhead">
                <h3>{tr(language, { ro: 'Adaugă la o colecție', en: 'Add to collection', it: 'Aggiungi alla raccolta' })}</h3>
                <button type="button" className="sradio-icon-btn" onClick={() => setCollectionTarget(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="sradio-sublist">
                {collections.map((col) => {
                  const has = col.stations.some(
                    (s) => s.url === collectionTarget.url || s.id === collectionTarget.id
                  );
                  return (
                    <button
                      key={col.id}
                      type="button"
                      className={`sradio-suboption ${has ? 'is-active' : ''}`}
                      onClick={() => {
                        handleToggleStationInCollection(col.id, collectionTarget);
                        setCollectionTarget(null);
                      }}
                    >
                      <span>
                        {col.name} <small>({col.stations.length})</small>
                      </span>
                      {has ? <Check size={14} /> : <Star size={13} />}
                    </button>
                  );
                })}
              </div>
              <form
                className="sradio-create-col"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newCollectionName.trim()) return;
                  handleCreateCollection(newCollectionName, collectionTarget);
                  setCollectionTarget(null);
                }}
              >
                <input
                  type="text"
                  className="sradio-search-input"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value.slice(0, 40))}
                  placeholder={tr(language, { ro: 'Sau creează o colecție nouă…', en: 'Or create a new collection…', it: 'Oppure crea una nuova raccolta…' })}
                />
                <button type="submit" className="sradio-accent-btn" disabled={!newCollectionName.trim()}>
                  <Plus size={14} />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
