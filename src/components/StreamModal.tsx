import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Film,
  Globe,
  Loader2,
  Music2,
  Play,
  Radio,
  Scissors,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { MediaKind } from '../types/media';
import { type SapiraLanguage, tr } from '../utils/i18n';
import {
  CURATED_PUBLIC_STATIONS,
  DEFAULT_RADIO_COUNTRIES,
  fetchRadioCountries,
  type CuratedPublicStation,
  getCuratedSubtitle,
  loadFavoriteStreams,
  type RadioGenreFilter,
  type RadioStationItem,
  toggleFavoriteStream,
} from '../utils/radioBrowser';
import { AUDIO_SOURCE_ADAPTERS } from '../plugins/sourceRegistry';
import {
  loadRadioSlots,
  type RadioQuickSlot,
  saveRadioSlots,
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
  source?: 'jamendo' | 'podcast' | 'openverse';
  licenseUrl?: string;
  licenseType?: string;
  pageUrl?: string;
}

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

export type StreamTab = 'url' | 'radio' | 'favorites';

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

export function StreamModal({
  open,
  language = 'en',
  activeStreamUrl = null,
  activeStation = null,
  onClose,
  onSubmit,
  onOpenJamendo,
  initialTab = 'radio',
}: StreamModalProps) {
  const isWindowsStore = Boolean(window.sapira?.isWindowsStore);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<StreamTab>(initialTab);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'auto' | 'video' | 'audio'>('auto');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [hasYtDlp, setHasYtDlp] = useState<boolean | null>(null);

  const [radioPreset, setRadioPreset] = useState<RadioGenreFilter>('top');
  const [countryCode, setCountryCode] = useState(() => (language === 'it' ? 'IT' : 'RO'));
  const [countryCodes, setCountryCodes] = useState(DEFAULT_RADIO_COUNTRIES);
  const [countryDirectoryLoaded, setCountryDirectoryLoaded] = useState(false);
  const [radioError, setRadioError] = useState(false);
  const [radioRetry, setRadioRetry] = useState(0);
  const [radioQuery, setRadioQuery] = useState('');
  const [stations, setStations] = useState<RadioStationItem[]>([]);
  const [radioLoading, setRadioLoading] = useState(true);
  const [resolvingPresetId, setResolvingPresetId] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  // Keyboard & TV Remote D-Pad navigation across Radio stations and tabs
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const root = modalRef.current;
        if (!root) return;
        const items = Array.from(root.querySelectorAll<HTMLElement>('[data-radio-nav="1"]'));
        if (items.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        const curIdx = items.findIndex((el) => el === document.activeElement);
        const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = curIdx < 0 ? 0 : (curIdx + step + items.length) % items.length;
        const target = items[nextIdx];
        if (target) {
          target.focus({ preventScroll: false });
          target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      } else if (e.key === 'Enter') {
        const el = document.activeElement as HTMLElement | null;
        if (el && el.dataset.radioNav === '1') {
          e.preventDefault();
          e.stopPropagation();
          el.click();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);
  const [favorites, setFavorites] = useState<RadioStationItem[]>(() => loadFavoriteStreams());
  const [quickSlots, setQuickSlots] = useState<Array<RadioQuickSlot | null>>(() => loadRadioSlots());
  const [assigningSlot, setAssigningSlot] = useState<RadioQuickSlot | null>(null);

  const saveStationToNextSlot = (item: RadioQuickSlot) => {
    const existingIdx = quickSlots.findIndex((s) => s?.url === item.url);
    if (existingIdx >= 0) return;
    const emptyIdx = quickSlots.findIndex((s) => !s);
    const targetIdx = emptyIdx >= 0 ? emptyIdx : 5;
    const next = [...quickSlots];
    next[targetIdx] = item;
    setQuickSlots(next);
    saveRadioSlots(next);
  };

  const radioPresets: Array<{ id: RadioGenreFilter; label: string }> = useMemo(
    () => [
      { id: 'top', label: tr(language, { ro: 'Toate', en: 'All', it: 'Tutti' }) },
      { id: 'news', label: tr(language, { ro: 'Știri & Public', en: 'Public & News', it: 'Pubbliche & News' }) },
      { id: 'pop', label: 'Pop & Hits' },
      { id: 'rock', label: 'Rock & Indie' },
      { id: 'jazz', label: 'Jazz' },
      { id: 'classical', label: tr(language, { ro: 'Clasică', en: 'Classical', it: 'Classica' }) },
      { id: 'dance', label: 'Dance & Club' },
      { id: 'chill', label: 'Chill & Ambient' },
      { id: 'synthwave', label: 'Synthwave' },
    ],
    [language]
  );

  useEffect(() => {
    if (!open) return;
    setResolveError(null);
    setAssigningSlot(null);
    if (window.sapira && !isWindowsStore) {
      window.sapira.checkYtDlp().then(setHasYtDlp).catch(() => setHasYtDlp(false));
    }
  }, [open, isWindowsStore]);

  const countryNames = useMemo(() => new Intl.DisplayNames([language], { type: 'region' }), [language]);
  const priorityCodes = useMemo(
    () => (language === 'it' ? ['IT', 'RO', 'CH', 'FR', 'GB', 'DE', 'ES', 'US'] : ['RO', 'MD', 'IT', 'GB', 'FR', 'DE', 'ES', 'CH', 'US']),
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

  useEffect(() => {
    if (!open || tab !== 'radio' || countryDirectoryLoaded) return;
    const controller = new AbortController();
    void fetchRadioCountries(controller.signal).then((codes) => {
      if (controller.signal.aborted) return;
      setCountryCodes(codes);
      setCountryDirectoryLoaded(codes.length > DEFAULT_RADIO_COUNTRIES.length);
    });
    return () => controller.abort();
  }, [open, tab, countryDirectoryLoaded, radioRetry]);

  useEffect(() => {
    if (!open || tab !== 'radio') return;
    const controller = new AbortController();
    const query = radioQuery.trim();
    const timer = window.setTimeout(async () => {
      setRadioLoading(true);
      const res = await AUDIO_SOURCE_ADAPTERS.radio.search({
        query,
        preset: radioPreset,
        countryCode,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setStations(res ?? []);
        setRadioError(res === null);
        setRadioLoading(false);
      }
    }, query ? 280 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, tab, radioPreset, countryCode, radioQuery, radioRetry]);

  const filteredCurated = useMemo(() => {
    const fold = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const query = fold(radioQuery.trim());
    return CURATED_PUBLIC_STATIONS.filter((station) => {
      const countryMatch = countryCode ? station.country === countryCode : true;
      if (!countryMatch) return false;
      if (radioPreset !== 'top' && station.genre !== radioPreset) return false;
      if (query) {
        return fold(`${station.name} ${station.badge} ${getCuratedSubtitle(station, language)}`).includes(query);
      }
      // When browsing "All countries" with no query, show flagship highlights (up to 10)
      return true;
    }).slice(0, countryCode ? 20 : 10);
  }, [countryCode, radioPreset, radioQuery, language]);

  if (!open) return null;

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
      const input = urlInputRef.current;
      if (
        input &&
        input.selectionStart !== null &&
        input.selectionEnd !== null &&
        url.length > 0
      ) {
        setUrl(url.slice(0, input.selectionStart) + clip + url.slice(input.selectionEnd));
      } else {
        setUrl(clip);
      }
      input?.focus();
    } catch {
      // Ignore
    }
  };

  const handleCopy = async () => {
    if (!url) return;
    try {
      const input = urlInputRef.current;
      const hasSel =
        input &&
        input.selectionStart !== null &&
        input.selectionEnd !== null &&
        input.selectionEnd > input.selectionStart;
      await writeClipboard(hasSel ? url.slice(input.selectionStart!, input.selectionEnd!) : url);
      input?.focus();
    } catch {
      // Ignore
    }
  };

  const handleCut = async () => {
    if (!url) return;
    try {
      const input = urlInputRef.current;
      const hasSel =
        input &&
        input.selectionStart !== null &&
        input.selectionEnd !== null &&
        input.selectionEnd > input.selectionStart;
      if (hasSel) {
        const s = input.selectionStart!;
        const e = input.selectionEnd!;
        await writeClipboard(url.slice(s, e));
        setUrl(url.slice(0, s) + url.slice(e));
      } else {
        await writeClipboard(url);
        setUrl('');
      }
      input?.focus();
    } catch {
      // Ignore
    }
  };

  const isFavorite = (stationUrl: string, stationId?: string) =>
    favorites.some((f) => f.url === stationUrl || (stationId && f.id === stationId));

  const playStation = (st: RadioStationItem) => {
    const countryDisp = /^[A-Z]{2}$/.test(st.country)
      ? countryNames.of(st.country) || st.country
      : st.country;
    onSubmit(AUDIO_SOURCE_ADAPTERS.radio.toPlaybackItem(st, [countryDisp, st.tags].filter(Boolean).join(' · ') || 'Live Radio'));
    onClose();
  };

  const playCurated = async (preset: CuratedPublicStation) => {
    if (resolvingPresetId) return;
    setResolvingPresetId(preset.id);
    try {
      const urls = await AUDIO_SOURCE_ADAPTERS.radio.resolveCurated(preset);
      const countryDisp = countryNames.of(preset.country) || preset.country;
      const item = AUDIO_SOURCE_ADAPTERS.radio.toCuratedPlaybackItem(
        preset,
        urls,
        `${countryDisp} · ${getCuratedSubtitle(preset, language)}`
      );
      if (!item) return;
      onSubmit(item);
      onClose();
    } finally {
      setResolvingPresetId(null);
    }
  };

  const toggleCuratedFavorite = async (preset: CuratedPublicStation) => {
    const existing = favorites.find((f) => f.id === preset.id || (preset.streams[0] && f.url === preset.streams[0]));
    if (existing) {
      setFavorites((prev) => toggleFavoriteStream(prev, existing));
      return;
    }
    const urls = await AUDIO_SOURCE_ADAPTERS.radio.resolveCurated(preset);
    const streamUrl = urls[0];
    if (!streamUrl) return;
    const item: RadioStationItem = {
      id: preset.id,
      name: preset.name,
      url: streamUrl,
      fallbacks: urls.slice(1),
      country: preset.country,
      tags: getCuratedSubtitle(preset, language),
      bitrate: 128,
      homepage: preset.homepage,
      kind: 'audio',
    };
    setFavorites((prev) => toggleFavoriteStream(prev, item));
  };

  const curatedSectionTitle = useMemo(() => {
    if (!countryCode) {
      return tr(language, {
        ro: 'Selecție Editorială Internațională (Posturi Publice & Audiophile)',
        en: 'International Editorial Picks (Public & Audiophile Broadcasters)',
        it: 'Selezione Editoriale Internazionale (Radio Pubbliche & Audiophile)',
      });
    }
    const cName = countryNames.of(countryCode) || countryCode;
    return tr(language, {
      ro: `Posturi Oficiale & Naționale — ${cName}`,
      en: `Official Public & National Broadcasters — ${cName}`,
      it: `Emittenti Ufficiali e Nazionali — ${cName}`,
    });
  }, [countryCode, countryNames, language]);

  const installCmd =
    window.sapira?.platform === 'win32' ? 'winget install yt-dlp' : 'brew install yt-dlp';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        className="settings-modal stream-modal-refined"
        style={{ width: 'min(640px, 100%)', maxHeight: 'min(86vh, 760px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shortcuts-header">
          <div className="drawer-tabs">
            <button
              type="button"
              className={`drawer-tab ${tab === 'radio' ? 'active' : ''}`}
              onClick={() => setTab('radio')}
            >
              <Radio size={13} />
              {tr(language, { ro: 'Radio Live', en: 'Live Radio', it: 'Radio Live' })}
            </button>
            <button
              type="button"
              className="drawer-tab"
              onClick={onOpenJamendo}
            >
              <Music2 size={13} />
              Jamendo
            </button>
            <button
              type="button"
              className={`drawer-tab ${tab === 'url' ? 'active' : ''}`}
              onClick={() => setTab('url')}
            >
              <Globe size={13} />
              {isWindowsStore ? 'Direct URL / HLS' : 'URL / YouTube'}
            </button>
            <button
              type="button"
              className={`drawer-tab ${tab === 'favorites' ? 'active' : ''}`}
              onClick={() => setTab('favorites')}
            >
              <Star size={13} />
              {tr(language, { ro: 'Salvate', en: 'Favorites', it: 'Salvati' })}
              <span className="drawer-count">{favorites.length}</span>
            </button>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close stream dialog">
            <X size={16} />
          </button>
        </div>

        {/* TAB 1: URL / YOUTUBE / VERIFIED STREAMS */}
        {tab === 'url' && (
          <>
            <div className="settings-body" style={{ gap: 14 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span className="setting-label">
                    {isWindowsStore
                      ? tr(language, {
                          ro: 'Flux Direct (.m3u8 / .mp4 / .mp3 / Icecast)',
                          en: 'Direct Stream (.m3u8 / .mp4 / .mp3 / Icecast)',
                          it: 'Flusso Diretto (.m3u8 / .mp4 / .mp3 / Icecast)',
                        })
                      : tr(language, {
                          ro: 'Flux Direct (.m3u8 / .mp4 / .mp3) sau YouTube / Twitch / SoundCloud',
                          en: 'Direct Stream (.m3u8 / .mp4 / .mp3) or YouTube / Twitch / SoundCloud',
                          it: 'Flusso Diretto (.m3u8 / .mp4 / .mp3) o YouTube / Twitch / SoundCloud',
                        })}
                  </span>
                  <div style={{ display: 'inline-flex', gap: 5, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="drawer-chip-btn accent"
                      style={{ height: 25, padding: '0 9px', fontSize: 11.5 }}
                      onClick={handlePaste}
                    >
                      <ClipboardPaste size={12} />
                      {tr(language, { ro: 'Lipește', en: 'Paste', it: 'Incolla' })}
                    </button>
                    <button
                      type="button"
                      className="drawer-chip-btn"
                      style={{ height: 25, padding: '0 9px', fontSize: 11.5 }}
                      onClick={handleCopy}
                      disabled={!url}
                    >
                      <Copy size={12} />
                      {tr(language, { ro: 'Copiază', en: 'Copy', it: 'Copia' })}
                    </button>
                    <button
                      type="button"
                      className="drawer-chip-btn"
                      style={{ height: 25, padding: '0 9px', fontSize: 11.5 }}
                      onClick={handleCut}
                      disabled={!url}
                    >
                      <Scissors size={12} />
                      {tr(language, { ro: 'Taie', en: 'Cut', it: 'Taglia' })}
                    </button>
                  </div>
                </div>

                <input
                  ref={urlInputRef}
                  type="url"
                  className="drawer-input"
                  style={{ height: 36 }}
                  placeholder={
                    isWindowsStore
                      ? 'https://.../stream.m3u8 or https://.../live.mp3'
                      : 'https://youtube.com/watch?v=... or https://.../stream.m3u8'
                  }
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setResolveError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handlePlayUrl();
                  }}
                  autoFocus
                />

                {!isWindowsStore && hasYtDlp === false && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: 11.5,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>
                      {tr(language, {
                        ro: 'Opțional: instalează yt-dlp pentru linkuri YouTube / Twitch / SoundCloud',
                        en: 'Optional: install yt-dlp to resolve YouTube / Twitch / SoundCloud links',
                        it: 'Opzionale: installa yt-dlp per link YouTube / Twitch / SoundCloud',
                      })}
                    </span>
                    <button
                      type="button"
                      className="pill-opt"
                      onClick={() => writeClipboard(installCmd)}
                      title="Copy install command"
                    >
                      {installCmd}
                    </button>
                  </div>
                )}

                {resolveError && (
                  <div style={{ fontSize: 12, color: '#fca5a5' }}>{resolveError}</div>
                )}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  gap: 10,
                  alignItems: 'end',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span className="setting-label">
                    {tr(language, {
                      ro: 'Titlu personalizat (opțional)',
                      en: 'Custom Title (optional)',
                      it: 'Titolo personalizzato (opzionale)',
                    })}
                  </span>
                  <input
                    type="text"
                    className="drawer-input"
                    style={{ height: 32 }}
                    placeholder={tr(language, {
                      ro: 'ex. Canal Live / Podcast',
                      en: 'e.g. Live Channel / Podcast',
                      it: 'es. Canale Live / Podcast',
                    })}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handlePlayUrl();
                    }}
                  />
                </div>

                <div className="pill-group" style={{ height: 32 }}>
                  {(['auto', 'video', 'audio'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`pill-opt ${mode === m ? 'selected' : ''}`}
                      onClick={() => setMode(m)}
                    >
                      {m.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-section" style={{ marginTop: 2 }}>
                <div className="settings-section-title">
                  {tr(language, {
                    ro: 'Fluxuri Verificate (Redare 1-Click)',
                    en: 'Verified Working Streams (1-Click Play)',
                    it: 'Flussi Verificati (Riproduzione 1-Click)',
                  })}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {VERIFIED_STREAMS.map((preset) => {
                    const asStation: RadioStationItem = {
                      id: preset.url,
                      name: preset.title,
                      url: preset.url,
                      country: '',
                      tags: preset.subtitle,
                      bitrate: 0,
                      kind: preset.kind,
                    };
                    const fav = isFavorite(preset.url);
                    return (
                      <div
                        key={preset.url}
                        className="playlist-card"
                        style={{ padding: '8px 10px' }}
                        onClick={() => {
                          setUrl(preset.url);
                          setTitle(preset.title);
                          setMode(preset.kind);
                        }}
                      >
                        <div className="queue-item-icon" style={{ width: 28, height: 28 }}>
                          {preset.kind === 'video' ? <Film size={14} /> : <Radio size={14} />}
                        </div>
                        <div className="playlist-card-info">
                          <span className="queue-item-name" style={{ fontSize: 12.5 }}>
                            {preset.title}
                          </span>
                          <span className="queue-item-meta">{preset.subtitle}</span>
                        </div>
                        <button
                          type="button"
                          className={`queue-mini-btn ${fav ? 'accent' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setFavorites((prev) => toggleFavoriteStream(prev, asStation));
                          }}
                          title="Save to Favorites"
                        >
                          <Star size={13} fill={fav ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className="drawer-chip-btn accent"
                          style={{ height: 26, padding: '0 10px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSubmit({
                              url: preset.url,
                              title: preset.title,
                              kind: preset.kind,
                            });
                            onClose();
                          }}
                        >
                          <Play size={11} fill="currentColor" />
                          Play
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="settings-footer" style={{ justifyContent: 'flex-end' }}>
              <button className="drawer-chip-btn" onClick={onClose}>
                {tr(language, { ro: 'Anulează', en: 'Cancel', it: 'Annulla' })}
              </button>
              <button
                className="btn-primary"
                style={{ height: 34, padding: '0 18px' }}
                onClick={handlePlayUrl}
                disabled={resolving}
              >
                {resolving ? <Loader2 size={14} /> : <Play size={14} fill="currentColor" />}
                {resolving
                  ? tr(language, { ro: 'Se rezolvă…', en: 'Resolving…', it: 'Risoluzione…' })
                  : tr(language, { ro: 'Redă URL', en: 'Play URL', it: 'Riproduci URL' })}
              </button>
            </div>
          </>
        )}

        {/* TAB 2: PUBLIC RADIO HUB (GLOBAL · 150+ COUNTRIES · CURATED & DEDUPLICATED) */}
        {tab === 'radio' && (
          <div className="settings-body" style={{ gap: 11 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: 11.5,
                  color: 'var(--text-dim)',
                }}
              >
                <strong>
                  {assigningSlot
                    ? tr(language, {
                        ro: `Alege poziția (1–6) pentru ${assigningSlot.name}`,
                        en: `Pick a slot (1–6) for ${assigningSlot.name}`,
                        it: `Scegli uno slot (1–6) per ${assigningSlot.name}`,
                      })
                    : tr(language, {
                        ro: 'Memorii rapide (1–6) · Click pentru redare · Click dreapta pt. ștergere',
                        en: 'Quick presets (1–6) · Click to play · Right-click to clear',
                        it: 'Memorie rapide (1–6) · Clic per riprodurre · Clic destro per svuotare',
                      })}
                </strong>
                {(activeStation || assigningSlot) && (
                  <button
                    type="button"
                    className={`drawer-chip-btn ${assigningSlot ? '' : 'accent'}`}
                    style={{ height: 24, padding: '0 9px', fontSize: 11 }}
                    onClick={() => setAssigningSlot((cur) => (cur ? null : activeStation))}
                  >
                    <BookmarkPlus size={12} />
                    {assigningSlot
                      ? tr(language, { ro: 'Anulează', en: 'Cancel', it: 'Annulla' })
                      : tr(language, {
                          ro: 'Memorează postul activ',
                          en: 'Save active station',
                          it: 'Memorizza attiva',
                        })}
                  </button>
                )}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                  gap: 5,
                }}
              >
                {quickSlots.map((slot, idx) => {
                  const isCurrent = Boolean(slot && activeStreamUrl && slot.url === activeStreamUrl);
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`drawer-chip-btn ${slot || assigningSlot ? 'accent' : ''}`}
                      style={{
                        height: 44,
                        padding: '3px 6px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 1,
                        minWidth: 0,
                        borderColor: isCurrent ? 'var(--accent)' : undefined,
                        boxShadow: isCurrent ? '0 0 0 1px var(--accent)' : undefined,
                      }}
                      title={
                        assigningSlot
                          ? `${idx + 1} ← ${assigningSlot.name}`
                          : slot
                            ? `${slot.name} — Click to play · Right-click to clear`
                            : tr(language, {
                                ro: 'Slot liber — click pentru a prelua din Favorite',
                                en: 'Empty slot — click to assign from Favorites',
                                it: 'Slot vuoto — clic per assegnare dai Preferiti',
                              })
                      }
                      onClick={() => {
                        if (assigningSlot) {
                          const next = [...quickSlots];
                          next[idx] = assigningSlot;
                          setQuickSlots(next);
                          saveRadioSlots(next);
                          setAssigningSlot(null);
                          return;
                        }
                        if (slot) {
                          onSubmit({ url: slot.url, country: slot.country, title: slot.name, kind: 'audio' });
                          onClose();
                        } else if (favorites[idx]) {
                          const fav = favorites[idx];
                          saveStationToNextSlot({ name: fav.name, url: fav.url, country: fav.country });
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        if (!slot) return;
                        const next = [...quickSlots];
                        next[idx] = null;
                        setQuickSlots(next);
                        saveRadioSlots(next);
                      }}
                    >
                      <strong style={{ fontSize: 11.5 }}>{idx + 1}</strong>
                      <small
                        style={{
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontSize: 9.5,
                          opacity: 0.85,
                        }}
                      >
                        {slot ? slot.name : '—'}
                      </small>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1.35fr) minmax(165px, 0.9fr)',
                gap: 8,
                alignItems: 'center',
              }}
            >
              <div className="search-input-wrap">
                <Search size={14} className="search-icon" />
                <input
                  type="text"
                  className="drawer-input search"
                  style={{ height: 34 }}
                  aria-label={tr(language, { ro: 'Numele postului', en: 'Station name', it: 'Nome della stazione' })}
                  placeholder={tr(language, {
                    ro: 'Caută un post după nume…',
                    en: 'Search station by name…',
                    it: 'Cerca stazione per nome…',
                  })}
                  value={radioQuery}
                  onChange={(e) => setRadioQuery(e.target.value)}
                  autoFocus
                />
              </div>

              <select
                className="drawer-input"
                style={{ height: 34 }}
                aria-label={tr(language, { ro: 'Țară', en: 'Country', it: 'Paese' })}
                value={countryCode}
                onChange={(event) => setCountryCode(event.target.value)}
              >
                <option value="">
                  {tr(language, {
                    ro: '🌍 Toate țările (Top Global)',
                    en: '🌍 All countries (Global Top)',
                    it: '🌍 Tutti i paesi (Top Globale)',
                  })}
                </option>
                {countries.map(({ code, name }) => (
                  <option key={code} value={code}>
                    {name} ({code})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {radioPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`pill-opt ${radioPreset === p.id ? 'selected' : ''}`}
                  aria-pressed={radioPreset === p.id}
                  onClick={() => setRadioPreset(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Curated Official Public & National Broadcasters */}
            {filteredCurated.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <div className="settings-section-title" style={{ marginBottom: 0 }}>
                  {curatedSectionTitle}
                </div>

                <div className="desktop-curated-radio-grid">
                  {filteredCurated.map((preset) => {
                    const isBusy = resolvingPresetId === preset.id;
                    const fav = isFavorite(preset.streams[0] || '', preset.id);
                    const isPlayingPreset = Boolean(
                      activeStreamUrl && preset.streams.includes(activeStreamUrl)
                    );
                    return (
                      <div
                        key={preset.id}
                        data-radio-nav="1"
                        tabIndex={0}
                        className="desktop-radio-card"
                        style={
                          {
                            '--preset-accent': preset.color,
                            borderColor: isPlayingPreset ? 'var(--accent)' : undefined,
                          } as React.CSSProperties
                        }
                        onClick={() => playCurated(preset)}
                      >
                        <div className="desktop-radio-card-top">
                          <span className="desktop-radio-badge">
                            {countryCode ? preset.badge : `${preset.country} · ${preset.badge}`}
                          </span>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <button
                              type="button"
                              className={`queue-mini-btn ${fav ? 'accent' : ''}`}
                              style={{ width: 22, height: 22 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleCuratedFavorite(preset);
                              }}
                              title={fav ? 'Remove from Favorites' : 'Save to Favorites'}
                            >
                              <Star size={11} fill={fav ? 'currentColor' : 'none'} />
                            </button>
                            <a
                              href={preset.homepage}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="desktop-radio-ext"
                              title={preset.homepage}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <ExternalLink size={11} />
                            </a>
                          </div>
                        </div>
                        <strong className="desktop-radio-name">{preset.name}</strong>
                        <span className="desktop-radio-sub">
                          {isBusy
                            ? tr(language, {
                                ro: 'Se conectează fluxul oficial…',
                                en: 'Connecting official stream…',
                                it: 'Connessione al flusso ufficiale…',
                              })
                            : getCuratedSubtitle(preset, language)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="settings-section-title" style={{ marginTop: 2, marginBottom: 0 }}>
              {tr(language, {
                ro: 'Director Verificat Radio Browser (HTTPS · Fără duplicate)',
                en: 'Verified Radio Browser Directory (HTTPS · Deduplicated)',
                it: 'Directory Verificata Radio Browser (HTTPS · Senza duplicati)',
              })}
            </div>

            {radioLoading ? (
              <div className="queue-empty" style={{ minHeight: 150 }}>
                <p>
                  {tr(language, {
                    ro: 'Se încarcă posturile radio live…',
                    en: 'Loading live radio directory…',
                    it: 'Caricamento stazioni radio live…',
                  })}
                </p>
              </div>
            ) : radioError ? (
              <div className="queue-empty" role="status">
                <p>
                  {tr(language, {
                    ro: 'Directorul radio este momentan indisponibil.',
                    en: 'The radio directory is temporarily unavailable.',
                    it: 'La directory radio è temporaneamente indisponibile.',
                  })}
                </p>
                <button
                  type="button"
                  className="pill-opt"
                  onClick={() => setRadioRetry((value) => value + 1)}
                >
                  {tr(language, { ro: 'Încearcă din nou', en: 'Retry', it: 'Riprova' })}
                </button>
              </div>
            ) : stations.length === 0 ? (
              <div className="queue-empty" style={{ minHeight: 150 }}>
                <p>
                  {tr(language, {
                    ro: 'Nicio stație găsită. Încearcă alt termen, gen sau țară.',
                    en: 'No stations found. Try another keyword, genre, or country.',
                    it: 'Nessuna stazione trovata. Prova un altro filtro o paese.',
                  })}
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {stations.map((st) => {
                  const fav = isFavorite(st.url, st.id);
                  const isActiveRow = Boolean(activeStreamUrl && activeStreamUrl === st.url);
                  return (
                    <div
                      key={st.id}
                      data-radio-nav="1"
                      tabIndex={0}
                      className="playlist-card"
                      style={{
                        padding: '8px 10px',
                        borderColor: isActiveRow ? 'var(--accent)' : undefined,
                      }}
                      onClick={() => playStation(st)}
                    >
                      <div className="queue-item-icon" style={{ width: 28, height: 28, overflow: 'hidden' }}>
                        {st.favicon ? (
                          <img
                            src={st.favicon}
                            alt=""
                            referrerPolicy="no-referrer"
                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6 }}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <Radio size={14} />
                        )}
                      </div>
                      <div className="playlist-card-info">
                        <span className="queue-item-name" style={{ fontSize: 12.5 }}>
                          {st.name}
                        </span>
                        <span className="queue-item-meta">
                          {[
                            /^[A-Z]{2}$/.test(st.country) ? countryNames.of(st.country) : st.country,
                            st.codec || '',
                            st.bitrate > 0 ? `${st.bitrate} kbps` : '',
                            st.tags,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                      {st.homepage && (
                        <a
                          href={st.homepage}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="queue-mini-btn"
                          title={st.homepage}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ExternalLink size={12} />
                        </a>
                      )}
                      <button
                        type="button"
                        className={`queue-mini-btn ${fav ? 'accent' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setFavorites((prev) => toggleFavoriteStream(prev, st));
                        }}
                        title={fav ? 'Remove from Favorites' : 'Add to Favorites'}
                      >
                        <Star size={13} fill={fav ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        className="drawer-chip-btn accent"
                        style={{ height: 26, padding: '0 10px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          playStation(st);
                        }}
                      >
                        <Play size={11} fill="currentColor" />
                        Play
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="desktop-radio-legal">
              {tr(language, {
                ro: 'Redare directă din fluxurile publice free-to-air ale radiodifuzorilor (fără găzduire, retransmitere sau înregistrare). Mărcile aparțin titularilor.',
                en: 'Streams play directly from each broadcaster’s public free-to-air feed (no hosting, rebroadcasting, or recording). All trademarks belong to their owners.',
                it: 'I flussi vengono riprodotti direttamente dai server pubblici free-to-air delle emittenti (nessun hosting, ritrasmissione o registrazione).',
              })}
            </p>
          </div>
        )}

        {/* TAB 3: SAVED FAVORITE STREAMS & STATIONS */}
        {tab === 'favorites' && (
          <div className="settings-body" style={{ gap: 8 }}>
            {favorites.length === 0 ? (
              <div className="queue-empty" style={{ minHeight: 220 }}>
                <p>
                  {tr(language, {
                    ro: 'Nu ai salvat încă posturi favorite.',
                    en: 'No favorite stations saved yet.',
                    it: 'Nessuna stazione preferita salvata.',
                  })}
                </p>
                <p>
                  {tr(language, {
                    ro: 'Apasă pe ★ lângă orice post radio sau flux pentru a-l păstra aici.',
                    en: 'Click the ★ icon next to any Live Radio station or stream to pin it here.',
                    it: 'Clicca su ★ accanto a qualsiasi stazione radio o flusso per salvarlo qui.',
                  })}
                </p>
              </div>
            ) : (
              favorites.map((st) => (
                <div
                  key={st.url}
                  className="playlist-card"
                  style={{ padding: '8px 10px' }}
                  onClick={() => playStation(st)}
                >
                  <div className="queue-item-icon" style={{ width: 28, height: 28 }}>
                    {st.kind === 'video' ? <Film size={14} /> : <Radio size={14} />}
                  </div>
                  <div className="playlist-card-info">
                    <span className="queue-item-name" style={{ fontSize: 12.5 }}>
                      {st.name}
                    </span>
                    <span className="queue-item-meta">
                      {[
                        /^[A-Z]{2}$/.test(st.country) ? countryNames.of(st.country) : st.country,
                        st.bitrate > 0 ? `${st.bitrate} kbps` : '',
                        st.tags,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="queue-mini-btn accent"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFavorites((prev) => toggleFavoriteStream(prev, st));
                    }}
                    title="Remove from Favorites"
                  >
                    <Star size={13} fill="currentColor" />
                  </button>
                  <button
                    type="button"
                    className="drawer-chip-btn accent"
                    style={{ height: 26, padding: '0 10px' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      playStation(st);
                    }}
                  >
                    <Play size={11} fill="currentColor" />
                    Play
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
