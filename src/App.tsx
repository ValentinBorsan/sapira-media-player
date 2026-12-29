import { canEditLocalTrack, openLocalEditor } from './utils/localEditors';
import { resolveRadioFailoverUrls } from './utils/radioBrowser';
import { warmJamendoCache } from './utils/jamendo';
import { SapiraNoticeBus, SapiraNoticeHost } from './components/SapiraNoticeHost';
import { AppUpdate } from './components/AppUpdate';
import { WhatsNewModal } from './components/WhatsNewModal';
import { CURRENT_FALLBACK_VERSION, shouldAutoShowWhatsNew } from './utils/releaseNotes';
import { imageExtensions } from '../electron/imageFormats';
import type { ScannedFolder, ScannedMediaFile } from './types/media';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type Hls from 'hls.js';
import { AmbilightCanvas } from './components/AmbilightCanvas';
import { ContextMenu } from './components/ContextMenu';
import { EmptyStage } from './components/EmptyStage';
import { LyricsOverlay } from './components/LyricsOverlay';
import { MiniPlayer } from './components/MiniPlayer';
import { PlayerControls } from './components/PlayerControls';
import { SapiraLogo } from './components/SapiraLogo';
import type { StreamLaunchOptions } from './components/StreamModal';
import { SAPIRA_THEMES } from './utils/i18n';
import { TitleBar } from './components/TitleBar';
import { SapiraSeasonsOverlay } from './components/SapiraSeasonsOverlay';
import {
  createSavedSession,
  EXT_ID_SEASONS,
  EXT_ID_SESSIONS,
  loadSeasonsSettings,
  loadSessionsStore,
  saveSeasonsSettings,
  saveSessionsStore,
  trackToSessionItem,
  type SavedSession,
  type SeasonSurface,
  type SeasonsSettings,
  type SessionSnapshot,
  type SessionsStoreData,
} from './utils/officialExtensions';
import type { ResonanceSceneId } from './utils/settings';
import {
  recordStoriesHistory,
  updateAudiobookChapterProgress,
  type StoriesHistoryEntry,
  type StoriesSubtab,
} from './utils/storiesStore';

const DesktopMusicStage = lazy(() =>
  import('./components/DesktopMusicStage').then((m) => ({ default: m.DesktopMusicStage }))
);
const ImageStage = lazy(() => import('./components/ImageStage').then((m) => ({ default: m.ImageStage })));
const QueueDrawer = lazy(() => import('./components/QueueDrawer').then((m) => ({ default: m.QueueDrawer })));
const CommandPalette = lazy(() => import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })));
const CinemaCatalog = lazy(() => import('./components/CinemaCatalog').then((m) => ({ default: m.CinemaCatalog })));
const JamendoPanel = lazy(() => import('./components/JamendoPanel').then((m) => ({ default: m.JamendoPanel })));
const OpenverseModal = lazy(() => import('./components/OpenverseModal').then((m) => ({ default: m.OpenverseModal })));
const EbookModal = lazy(() => import('./components/EbookModal').then((m) => ({ default: m.EbookModal })));
const StreamModal = lazy(() => import('./components/StreamModal').then((m) => ({ default: m.StreamModal })));
const MediaInfoModal = lazy(() => import('./components/MediaInfoModal').then((m) => ({ default: m.MediaInfoModal })));
const SettingsModal = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const ShortcutsModal = lazy(() => import('./components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal })));
const AudioLabModal = lazy(() => import('./components/AudioLabModal').then((m) => ({ default: m.AudioLabModal })));
const CinemaPlusModal = lazy(() => import('./components/CinemaPlusModal').then((m) => ({ default: m.CinemaPlusModal })));
const MomentsModal = lazy(() => import('./components/MomentsModal').then((m) => ({ default: m.MomentsModal })));
const PdfReaderModal = lazy(() => import('./components/PdfReaderModal').then((m) => ({ default: m.PdfReaderModal })));
const PptxViewerModal = lazy(() => import('./components/PptxViewerModal').then((m) => ({ default: m.PptxViewerModal })));
const EpubReaderModal = lazy(() => import('./components/EpubReaderModal').then((m) => ({ default: m.EpubReaderModal })));
const SapiraWorkModal = lazy(() => import('./components/SapiraWorkModal').then((m) => ({ default: m.SapiraWorkModal })));
const VoiceMemoModal = lazy(() => import('./components/VoiceMemoModal').then((m) => ({ default: m.VoiceMemoModal })));
const VideoRecorderModal = lazy(() => import('./components/VideoRecorderModal').then((m) => ({ default: m.VideoRecorderModal })));
const YouTubeStreamModal = lazy(() => import('./components/YouTubeStreamModal').then((m) => ({ default: m.YouTubeStreamModal })));
const BigScreenHub = lazy(() => import('./components/BigScreenHub').then((m) => ({ default: m.BigScreenHub })));
const CodecLibraryModal = lazy(() => import('./components/CodecLibraryModal').then((m) => ({ default: m.CodecLibraryModal })));
const LibraryModal = lazy(() => import('./components/LibraryModal').then((m) => ({ default: m.LibraryModal })));
const StoriesModal = lazy(() => import('./components/StoriesModal').then((m) => ({ default: m.StoriesModal })));
const PluginManagerModal = lazy(() => import('./components/PluginManagerModal').then((m) => ({ default: m.PluginManagerModal })));
import type { PdfDocumentSource } from './components/PdfReaderModal';
import type { PptxDocumentSource } from './components/PptxViewerModal';
import type { EpubDocumentSource } from './components/EpubReaderModal';
import { markLibraryPlayed, type LibraryRecord } from './utils/library';
import type { PodcastEpisode, PodcastShow } from './utils/podcasts';
import type { LibriVoxBook } from './plugins/librivoxPlugin';
import { installUiSfxRuntime } from './plugins/uiSfxPlugin';
import { VideoStatsHud } from './components/VideoStatsHud';
import { captureVideoSnapshot, generateVideoContactSheet, stepVideoFrame } from './utils/videoSnapshot';
import {
  loadEnabledPluginMap,
  PLUGIN_ID_CONSOLE_DOCK,
  PLUGIN_ID_SOLARIS_THEME,
  PLUGIN_ID_UI_SFX,
  PLUGIN_ID_VIDEO_STATS_HUD,
  PLUGIN_ID_VOICE_MEMO,
  PLUGIN_ID_VIDEO_RECORDER,
  PLUGIN_ID_YOUTUBE_STREAM,
  PLUGIN_ID_PRISMATIC_DOCK,
  PRISMATIC_DOCK_PALETTES,
  loadPrismaticDockConfig,
  savePrismaticDockConfig,
  type PrismaticDockConfig,
  saveEnabledPluginMap,
  SOLARIS_AURORA_THEME_VARS,
} from './utils/plugins';
import {
  applyAmbientCssVars,
  extractPaletteFromDrawable,
  extractPaletteFromImageUrl,
} from './utils/ambientPalette';
import {
  type AudioLabState,
  createDesktopAudioLabController,
  type DesktopAudioLabController,
  loadAudioLabState,
  saveAudioLabState,
} from './utils/audioLab';
import {
  addBookmarkForTrack,
  type BookmarksMap,
  loadBookmarksMap,
  loadLastStation,
  loadSavedClips,
  parseM3U,
  removeBookmarkForTrack,
  type SavedAbClip,
  saveLastStation,
  saveSavedClips,
  serializeM3U,
} from './utils/bookmarksAndClips';
import {
  captionColorHex,
  captionFontFamily,
  type CinemaPlusSettings,
  loadCinemaSettings,
  loadManualChaptersMap,
  type ManualChaptersMap,
  saveCinemaSettings,
  saveManualChaptersMap,
} from './utils/cinemaPlus';
import type { StoredRadioStation } from './components/EmptyStage';
import type {
  AbLoopState,
  AspectMode,
  AudioMetadata,
  LyricLine,
  MediaProbeResult,
  MediaTrack,
  RepeatMode,
  ResolvedExternalStream,
  SleepTimerOption,
  SubtitleCue,
  SubtitleSize,
  VideoAdjustments,
} from './types/media';
import {
  EQ_BANDS,
  EQ_PRESETS,
  loadEqState,
  saveEqState,
  type EqPresetId,
  type EqState,
} from './utils/equalizer';
import {
  createTrackFromBrowserFile,
  createTrackFromScanned,
  createTrackFromStreamUrl,
  formatTime,
  isExternalPlatformUrl,
  PLAYBACK_RATES,
} from './utils/format';
import {
  clearAllPlaybackPositions,
  clearPlaybackPosition,
  getSavedPosition,
  savePlaybackPosition,
} from './utils/playbackMemory';
import {
  loadPlaylists,
  makePlaylistId,
  savePlaylists,
  trackToStoredRef,
  type SavedPlaylist,
  type StoredTrackRef,
} from './utils/playlists';
import {
  clearRecents,
  loadRecents,
  pushRecentEntry,
  type RecentMediaEntry,
} from './utils/recents';
import { navigateRemoteDialog } from './utils/remoteDialogNavigation';
import {
  applyDesktopDesignTokens,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type SapiraSettings,
} from './utils/settings';
import { findActiveCue, parseSubtitles } from './utils/subtitles';
import { fetchOnlineLyrics, findActiveLyricIndex, parseLrc } from './utils/lyrics';

const ASPECT_ORDER: AspectMode[] = ['fit', 'fill', '16:9', '21:9'];

const DEFAULT_VIDEO_FX: VideoAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  zoom: 1,
  rotation: 0,
  mirror: false,
  ambilight: true,
};

export function App() {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const subInputRef = useRef<HTMLInputElement | null>(null);
  const lrcInputRef = useRef<HTMLInputElement | null>(null);
  const m3uInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const lastSavedTimeRef = useRef<number>(0);
  const lastUiTimeUpdateRef = useRef<number>(0);
  const dragDepthRef = useRef(0);

  // Web Audio analyser + 200% Preamp Gain + 5-band EQ refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const preampGainRef = useRef<GainNode | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const connectedElementRef = useRef<HTMLMediaElement | null>(null);
  const mediaSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const isRemoteTrackRef = useRef(false);
  const activeTrackIdRef = useRef<string | null>(null);
  const seekRequestIdRef = useRef(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const audioLabControllerRef = useRef<DesktopAudioLabController | null>(null);
  const [audioLabState, setAudioLabState] = useState<AudioLabState>(() => loadAudioLabState());
  const [audioLabOpen, setAudioLabOpen] = useState(false);
  const [cinemaPlusOpen, setCinemaPlusOpen] = useState(false);
  const [cinemaSettings, setCinemaSettings] = useState<CinemaPlusSettings>(() => loadCinemaSettings());
  const [manualChaptersMap, setManualChaptersMap] = useState<ManualChaptersMap>(() => loadManualChaptersMap());
  const [secondarySubtitleCues, setSecondarySubtitleCues] = useState<SubtitleCue[]>([]);
  const [secondarySubtitleName, setSecondarySubtitleName] = useState<string | null>(null);
  const [secondarySubtitleOffset, setSecondarySubtitleOffset] = useState(0);
  const [bookmarksMap, setBookmarksMap] = useState<BookmarksMap>(() => loadBookmarksMap());
  const [savedClips, setSavedClips] = useState<SavedAbClip[]>(() => loadSavedClips());
  const [momentsModal, setMomentsModal] = useState<{ open: boolean; tab: 'jump' | 'bookmarks' | 'clips' }>({
    open: false,
    tab: 'jump',
  });
  const [workOpen, setWorkOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfSource, setPdfSource] = useState<PdfDocumentSource | null>(null);
  const [pptxOpen, setPptxOpen] = useState(false);
  const [pptxSource, setPptxSource] = useState<PptxDocumentSource | null>(null);
  const pptxInputRef = useRef<HTMLInputElement | null>(null);
  const [epubOpen, setEpubOpen] = useState(false);
  const [epubSource, setEpubSource] = useState<EpubDocumentSource | null>(null);
  const epubInputRef = useRef<HTMLInputElement | null>(null);
  const [voiceMemoOpen, setVoiceMemoOpen] = useState(false);
  const [videoRecorderOpen, setVideoRecorderOpen] = useState(false);
  const [youTubeStreamOpen, setYouTubeStreamOpen] = useState(false);
  const [bigScreenMode, setBigScreenMode] = useState(false);
  const [bigScreenHubOpen, setBigScreenHubOpen] = useState(false);
  const closeBigScreenHub = useCallback(() => setBigScreenHubOpen(false), []);
  const [remoteNavigation, setRemoteNavigation] = useState<{
    action: 'navUp' | 'navDown' | 'navLeft' | 'navRight' | 'navSelect' | 'navBack';
    sequence: number;
  } | null>(null);
  useEffect(() => {
    if (!bigScreenHubOpen) setRemoteNavigation(null);
  }, [bigScreenHubOpen]);
  const [codecLibraryOpen, setCodecLibraryOpen] = useState(false);
  const [jumpBack, setJumpBack] = useState<{ time: number; trackId: string } | null>(null);
  const jumpBackTimerRef = useRef<number | null>(null);
  const [lastStation, setLastStation] = useState<StoredRadioStation | null>(() => loadLastStation());
  const [stageCoverUrl, setStageCoverUrl] = useState<string | null>(null);
  const [smartShuffle, setSmartShuffle] = useState(true);
  const [queueUndoStack, setQueueUndoStack] = useState<MediaTrack[][]>([]);
  const [queueRedoStack, setQueueRedoStack] = useState<MediaTrack[][]>([]);
  const lastLocalMusicTrackRef = useRef<MediaTrack | null>(null);
  const pendingEditorOpenRef = useRef(false);
  const [eqState, setEqState] = useState<EqState>(() => loadEqState());
  const [audioMeta, setAudioMeta] = useState<AudioMetadata>({});
  const [miniMode, setMiniMode] = useState(false);

  const [settings, setSettings] = useState<SapiraSettings>(() => loadSettings());

  useLayoutEffect(() => {
    applyDesktopDesignTokens(settings);
  }, [settings.interfaceMode, settings.theme, settings.typography, settings.motionLevel, settings.language]);

  // Idle pre-warming: preload frequent modal chunks + warm Jamendo cache so Radio/Jamendo open instantaneously
  useEffect(() => {
    const warm = () => {
      void import('./components/StreamModal');
      void import('./components/JamendoPanel');
      void import('./components/LibraryModal');
      warmJamendoCache();
    };
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(warm, { timeout: 2500 });
      } else {
        warm();
      }
    }, 1100);
    return () => window.clearTimeout(timer);
  }, []);
  const [updateCheck, setUpdateCheck] = useState(0);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [appVersion, setAppVersion] = useState<string>(CURRENT_FALLBACK_VERSION);

  useEffect(() => {
    let cancelled = false;
    const resolveVersion = async () => {
      let ver = CURRENT_FALLBACK_VERSION;
      try {
        const fetched = await window.sapira?.getAppVersion?.();
        if (typeof fetched === 'string' && fetched.trim()) {
          ver = fetched.trim().replace(/^v/i, '');
        }
      } catch {
        // keep fallback version
      }
      if (cancelled) return;
      setAppVersion(ver);
      if (shouldAutoShowWhatsNew(ver)) {
        window.setTimeout(() => {
          if (!cancelled) setWhatsNewOpen(true);
        }, 1200);
      }
    };
    void resolveVersion();
    return () => {
      cancelled = true;
    };
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [remoteMusicLibrary, setRemoteMusicLibrary] = useState(false);
  const [podcastOpen, setPodcastOpen] = useState(false);
  const [storiesInitialSubtab, setStoriesInitialSubtab] = useState<StoriesSubtab | null>(null);
  const openStories = useCallback((subtab?: StoriesSubtab) => {
    setStoriesInitialSubtab(subtab ?? null);
    setPodcastOpen(true);
  }, []);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [audiobooksOpen, setAudiobooksOpen] = useState(false);
  const [openverseOpen, setOpenverseOpen] = useState(false);
  const [ebookCatalogOpen, setEbookCatalogOpen] = useState(false);
  const [enabledPlugins, setEnabledPlugins] = useState<Record<string, boolean>>(() =>
    loadEnabledPluginMap()
  );
  const [seasonsSettings, setSeasonsSettings] = useState<SeasonsSettings>(() =>
    loadSeasonsSettings()
  );
  const [sessionsStore, setSessionsStore] = useState<SessionsStoreData>(() =>
    loadSessionsStore()
  );
  const pendingPausedRestoreRef = useRef<{ trackId: string; positionSeconds: number } | null>(null);
  const [prismaticDockConfig, setPrismaticDockConfig] = useState<PrismaticDockConfig>(() =>
    loadPrismaticDockConfig()
  );
  const [activeUserThemeVars, setActiveUserThemeVars] = useState<Record<string, string> | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [openedFolder, setOpenedFolder] = useState<ScannedFolder | null>(null);
  const [streamModalOpen, setStreamModalOpen] = useState<boolean | 'radio' | 'jamendo'>(false);
  const [jamendoMounted, setJamendoMounted] = useState(false);
  const [cinemaCatalogOpen, setCinemaCatalogOpen] = useState(false);
  const openJamendo = useCallback(() => {
    setJamendoMounted(true);
    setStreamModalOpen('jamendo');
  }, []);
  const [mediaInfoOpen, setMediaInfoOpen] = useState(false);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [playlists, setPlaylists] = useState<SavedPlaylist[]>(() => loadPlaylists());
  const [recents, setRecents] = useState<RecentMediaEntry[]>(() => loadRecents());

  // Universal FFmpeg + HLS + A-B Loop state
  const hlsRef = useRef<Hls | null>(null);
  const transcodeFallbackTriedRef = useRef(false);
  const refreshedStreamTrackRef = useRef<string | null>(null);
  const [streamRetry, setStreamRetry] = useState(0);
  const [probe, setProbe] = useState<MediaProbeResult | null>(null);
  const [isTranscoding, setIsTranscoding] = useState(false);
  const [transcodeOffset, setTranscodeOffset] = useState(0);
  const [selectedAudioTrack, setSelectedAudioTrack] = useState(0);
  const [abLoop, setAbLoop] = useState<AbLoopState>({ a: null, b: null });
  const [videoFx, setVideoFx] = useState<VideoAdjustments>(() => ({ ...DEFAULT_VIDEO_FX }));
  const [videoFlipY, setVideoFlipY] = useState(false);
  const [videoPan, setVideoPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [videoPreviewSrc, setVideoPreviewSrc] = useState<string | null>(null);
  const [contactSheetBusy, setContactSheetBusy] = useState(false);
  const panDragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Synchronized Lyrics + Sleep Timer state
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricLines, setLyricLines] = useState<LyricLine[]>([]);
  const [lyricsSynced, setLyricsSynced] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsSource, setLyricsSource] = useState<string | null>(null);

  const [sleepTimer, setSleepTimer] = useState<SleepTimerOption>(0);
  const [sleepDeadlineMs, setSleepDeadlineMs] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [sleepFadeFactor, setSleepFadeFactor] = useState(1);

  const [queue, setQueue] = useState<MediaTrack[]>([]);
  const [slideshow, setSlideshow] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(() => settings.defaultPlaybackRate);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [aspectMode, setAspectMode] = useState<AspectMode>(() => settings.defaultAspectMode);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [queueOpen, setQueueOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [shutterKey, setShutterKey] = useState<number | null>(null);

  // Subtitles state
  const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>([]);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [subtitleSize, setSubtitleSize] = useState<SubtitleSize>(
    () => settings.defaultSubtitleSize
  );
  const [subtitleOffset, setSubtitleOffset] = useState(0);

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const isVideoMode = currentTrack?.kind === 'video';
  isRemoteTrackRef.current = Boolean(currentTrack?.isRemote);
  activeTrackIdRef.current = currentTrack?.id ?? null;

  const activeCue = useMemo(() => {
    if (!isVideoMode || !subtitlesEnabled || subtitleCues.length === 0) return null;
    return findActiveCue(subtitleCues, currentTime, subtitleOffset);
  }, [isVideoMode, subtitlesEnabled, subtitleCues, currentTime, subtitleOffset]);

  const activeSecondaryCue = useMemo(() => {
    if (!isVideoMode || !subtitlesEnabled || secondarySubtitleCues.length === 0) return null;
    return findActiveCue(secondarySubtitleCues, currentTime, secondarySubtitleOffset);
  }, [isVideoMode, subtitlesEnabled, secondarySubtitleCues, currentTime, secondarySubtitleOffset]);

  const trackBookmarkKey = currentTrack ? currentTrack.sourceUrl || currentTrack.path : '';
  const currentBookmarks = useMemo(
    () => (trackBookmarkKey ? bookmarksMap[trackBookmarkKey]?.items ?? [] : []),
    [bookmarksMap, trackBookmarkKey]
  );

  const manualChaptersForTrack = useMemo(
    () => (trackBookmarkKey ? manualChaptersMap[trackBookmarkKey] ?? [] : []),
    [manualChaptersMap, trackBookmarkKey]
  );

  const combinedChapters = useMemo(() => {
    const emb = probe?.chapters ?? [];
    if (manualChaptersForTrack.length === 0) return emb;
    return [...emb, ...manualChaptersForTrack].sort((a, b) => a.start - b.start);
  }, [probe?.chapters, manualChaptersForTrack]);

  useEffect(() => {
    if (currentTrack && !currentTrack.isRemote && currentTrack.kind === 'audio') {
      lastLocalMusicTrackRef.current = currentTrack;
    }
  }, [currentTrack]);

  // Clear any legacy ambient CSS vars when using the 5 official themes
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    if ((settings.theme as string) !== 'ambient') {
      applyAmbientCssVars(shell, null);
      return;
    }
    let cancelled = false;
    const cover = audioMeta.coverDataUrl || currentTrack?.remoteCoverUrl || stageCoverUrl;
    if (cover && !isVideoMode) {
      extractPaletteFromImageUrl(cover).then((pal) => {
        if (!cancelled) applyAmbientCssVars(shell, pal);
      });
      return () => {
        cancelled = true;
      };
    }
    if (isVideoMode) {
      const sampleVideo = () => {
        const v = mediaRef.current;
        if (v && v.videoWidth > 0) {
          applyAmbientCssVars(shell, extractPaletteFromDrawable(v));
        }
      };
      sampleVideo();
      const id = window.setInterval(sampleVideo, 2200);
      return () => window.clearInterval(id);
    }
    applyAmbientCssVars(shell, null);
  }, [settings.theme, audioMeta.coverDataUrl, currentTrack?.remoteCoverUrl, stageCoverUrl, isVideoMode]);

  const activeLyricIndex = useMemo(() => {
    if (isVideoMode || !lyricsSynced || lyricLines.length === 0) return -1;
    return findActiveLyricIndex(lyricLines, currentTime);
  }, [isVideoMode, lyricsSynced, lyricLines, currentTime]);

  const showOsd = useCallback(
    (text: string, isError = false) => {
      if (!isError && !settings.showOsd) return;
      SapiraNoticeBus.show(text, isError ? 'warning' : 'info', isError ? 3400 : 1850);
    },
    [settings.showOsd]
  );

  const handleSettingChange = useCallback(
    <K extends keyof SapiraSettings>(key: K, value: SapiraSettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        saveSettings(next);
        return next;
      });
      if (key === 'defaultPlaybackRate') {
        setPlaybackRate(value as number);
      } else if (key === 'defaultAspectMode') {
        setAspectMode(value as AspectMode);
      } else if (key === 'theme') {
        setActiveUserThemeVars(null);
        setEnabledPlugins((prev) => {
          if (prev[PLUGIN_ID_SOLARIS_THEME] !== true) return prev;
          const next = { ...prev, [PLUGIN_ID_SOLARIS_THEME]: false };
          saveEnabledPluginMap(next);
          return next;
        });
      } else if (key === 'defaultSubtitleSize') {
        setSubtitleSize(value as SubtitleSize);
      }
    },
    []
  );

  const handleResetSettings = useCallback(() => {
    const fresh = { ...DEFAULT_SETTINGS };
    setSettings(fresh);
    saveSettings(fresh);
    setPlaybackRate(fresh.defaultPlaybackRate);
    setAspectMode(fresh.defaultAspectMode);
    setSubtitleSize(fresh.defaultSubtitleSize);
    showOsd('Settings reset to defaults');
  }, [showOsd]);

  const handleClearResumeHistory = useCallback(() => {
    clearAllPlaybackPositions();
    showOsd('Resume history cleared');
  }, [showOsd]);

  const ensureAudioAnalyser = useCallback(() => {
    const el = mediaRef.current;
    // Never bind cross-origin / remote stream elements to Web Audio in plain browsers:
    // MediaElementAudioSourceNode zeroes audio output for non-CORS streams.
    // In Electron (window.sapira), main process injects ACAO on media responses so real analysis works safely.
    if (!el || (isRemoteTrackRef.current && !window.sapira)) return;

    if (connectedElementRef.current === el) {
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return;
    }

    try {
      if (audioCtxRef.current && preampGainRef.current) {
        mediaSourceNodeRef.current?.disconnect();
        const source = audioCtxRef.current.createMediaElementSource(el);
        source.connect(preampGainRef.current);
        mediaSourceNodeRef.current = source;
        connectedElementRef.current = el;
        if (audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(el);
      const preamp = ctx.createGain();
      preamp.gain.value = volume > 1 ? volume : 1;

      const filters = EQ_BANDS.map((band, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type = band.type;
        filter.frequency.value = band.freq;
        if (band.type === 'peaking') filter.Q.value = 1.1;
        filter.gain.value = eqState.enabled ? (eqState.gains[idx] ?? 0) : 0;
        return filter;
      });
      const node = ctx.createAnalyser();
      node.fftSize = 256;
      node.smoothingTimeConstant = 0.82;

      source.connect(preamp);
      let prev: AudioNode = preamp;
      for (const filter of filters) {
        prev.connect(filter);
        prev = filter;
      }
      const labCtrl = createDesktopAudioLabController(ctx);
      labCtrl.apply(audioLabState, true);
      prev.connect(labCtrl.input);
      labCtrl.output.connect(node);
      node.connect(ctx.destination);

      audioCtxRef.current = ctx;
      preampGainRef.current = preamp;
      eqFiltersRef.current = filters;
      audioLabControllerRef.current = labCtrl;
      mediaSourceNodeRef.current = source;
      connectedElementRef.current = el;
      setAnalyser(node);
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      // Fallback gracefully if Web Audio is unavailable
    }
  }, [audioLabState, eqState.enabled, eqState.gains, volume]);

  useEffect(() => {
    saveAudioLabState(audioLabState);
    if ((audioLabState.enabled || audioLabState.nightMode || audioLabState.studioFx !== 'normal') && (!isRemoteTrackRef.current || window.sapira)) {
      ensureAudioAnalyser();
    }
    audioLabControllerRef.current?.apply(audioLabState);
  }, [audioLabState, ensureAudioAnalyser]);

  // Apply live EQ gains & persist state
  useEffect(() => {
    saveEqState(eqState);
    const filters = eqFiltersRef.current;
    if (filters.length === EQ_BANDS.length) {
      filters.forEach((f, idx) => {
        f.gain.value = eqState.enabled ? (eqState.gains[idx] ?? 0) : 0;
      });
    }
  }, [eqState]);

  const applySubtitlePayload = useCallback(
    (name: string, content: string, silent = false) => {
      const parsed = parseSubtitles(content);
      if (parsed.length === 0) {
        if (!silent) showOsd('No valid cues found in subtitle', true);
        return;
      }
      setSubtitleCues(parsed);
      setSubtitleName(name);
      setSubtitlesEnabled(true);
      setSubtitleOffset(0);
      if (!silent) showOsd(`Subtitles: ${name}`);
    },
    [showOsd]
  );

  const handleLoadSubtitle = useCallback(async () => {
    if (window.sapira) {
      const payload = await window.sapira.openSubtitle();
      if (payload) {
        applySubtitlePayload(payload.name, payload.content);
      }
      return;
    }
    subInputRef.current?.click();
  }, [applySubtitlePayload]);

  const handleBrowserSubtitleInput = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        const text = await file.text();
        applySubtitlePayload(file.name, text);
      }
      e.target.value = '';
    },
    [applySubtitlePayload]
  );

  const appendTracks = useCallback((newTracks: MediaTrack[], autoplayIfIdle = true) => {
    if (newTracks.length === 0) return;
    setQueue((prev) => {
      const wasEmpty = prev.length === 0;
      const next = [...prev, ...newTracks];
      if (wasEmpty && autoplayIfIdle) {
        setCurrentIndex(0);
      }
      return next;
    });
  }, []);

  const startSlideshow = (items: ScannedMediaFile[]) => {
    if (items.length < 2) return;
    const nextQueue = [...queue];
    const ids = items.map((item) => {
      const existing = nextQueue.find((track) => track.path === item.path && track.kind === 'image');
      if (existing) return existing.id;
      const track = createTrackFromScanned(item);
      nextQueue.push(track);
      return track.id;
    });
    setQueue(nextQueue);
    setCurrentIndex(nextQueue.findIndex((track) => track.id === ids[0]));
    setSlideshow(ids);
    setQueueOpen(false);
  };

  useEffect(() => {
    if (slideshow.length === 0) return;
    const position = currentTrack ? slideshow.indexOf(currentTrack.id) : -1;
    if (position < 0) {
      setSlideshow([]);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextId = slideshow[position + 1];
      const nextIndex = queue.findIndex((track) => track.id === nextId);
      if (nextIndex < 0) setSlideshow([]);
      else setCurrentIndex(nextIndex);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [slideshow, currentTrack?.id, queue]);

  const handleOpenFiles = useCallback(async () => {
    if (window.sapira) {
      const items = await window.sapira.openFiles();
      const tracks = items.map(createTrackFromScanned);
      if (tracks.length > 0) {
        appendTracks(tracks);
        showOsd(`Added ${tracks.length} ${tracks.length === 1 ? 'file' : 'files'}`);
      }
      return;
    }
    fileInputRef.current?.click();
  }, [appendTracks, showOsd]);

  const handleOpenFolder = useCallback(async () => {
    if (window.sapira) {
      const folder = await window.sapira.openFolder();
      if (!folder) return;
      setOpenedFolder(folder);
      if (folder.items.some((item) => item.kind === 'image')) setQueueOpen(true);
      const tracks = folder.items.map(createTrackFromScanned);
      if (tracks.length > 0) {
        appendTracks(tracks);
        showOsd(`Added ${tracks.length} ${tracks.length === 1 ? 'file' : 'files'}`);
      } else {
        showOsd('No supported media found in folder');
      }
      return;
    }
    fileInputRef.current?.click();
  }, [appendTracks, showOsd]);

  const handleBrowserFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      const tracks = files
        .map(createTrackFromBrowserFile)
        .filter((t): t is MediaTrack => t !== null);
      if (tracks.length > 0) {
        appendTracks(tracks);
        showOsd(`Added ${tracks.length} ${tracks.length === 1 ? 'file' : 'files'}`);
      }
      e.target.value = '';
    },
    [appendTracks, showOsd]
  );

  // Sync theme attribute onto :root so top-level <dialog> modals inherit active Aurora Glass theme
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    if (!pendingEditorOpenRef.current || !currentTrack) return;
    if (canEditLocalTrack(currentTrack) && mediaRef.current) {
      pendingEditorOpenRef.current = false;
      window.setTimeout(() => {
        if (mediaRef.current) {
          void openLocalEditor(currentTrack, settings.language, abLoop, mediaRef.current);
        }
      }, 120);
    }
  }, [currentTrack, settings.language, abLoop]);

  // Sync Electron events (fullscreen, always-on-top & macOS open-file)
  useEffect(() => {
    if (!window.sapira) {
      const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
      document.addEventListener('fullscreenchange', onFs);
      return () => document.removeEventListener('fullscreenchange', onFs);
    }

    window.sapira.isFullscreen().then(setIsFullscreen).catch(() => {});
    window.sapira.isAlwaysOnTop().then(setAlwaysOnTop).catch(() => {});
    const offFs = window.sapira.onFullscreenChange(setIsFullscreen);
    const offOpen = window.sapira.onOpenFiles((items) => {
      const tracks = items.map(createTrackFromScanned);
      appendTracks(tracks);
    });
    return () => {
      offFs();
      offOpen();
    };
  }, [appendTracks]);

  // Load track into unified media element + probe codecs, HLS, sidecar/embedded subtitles
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;

    // Immediately stop any previous stream/media on this element so two streams never overlap
    if (hlsRef.current) {
      try {
        hlsRef.current.stopLoad();
        hlsRef.current.detachMedia();
      } catch {
        // Ignore
      }
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    el.pause();
    el.removeAttribute('src');
    el.load();

    setSubtitleCues([]);
    setSubtitleName(null);
    setSubtitleOffset(0);
    setLyricLines([]);
    setLyricsSynced(false);
    setLyricsSource(null);
    setLyricsLoading(false);
    setAudioMeta({});
    setProbe(null);
    setIsTranscoding(false);
    setTranscodeOffset(0);
    setSelectedAudioTrack(0);
    setAbLoop({ a: null, b: null });
    transcodeFallbackTriedRef.current = false;
    if (refreshedStreamTrackRef.current !== currentTrack?.id) {
      refreshedStreamTrackRef.current = null;
    }
    lastSavedTimeRef.current = 0;
    lastUiTimeUpdateRef.current = 0;

    // Invalidate any in-flight transcode seek requests from previous track
    seekRequestIdRef.current += 1;

    if (!currentTrack) {
      el.pause();
      el.removeAttribute('src');
      el.load();
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setBuffered(0);
      return;
    }

    if (!currentTrack.isObjectUrl && currentTrack.remoteSource !== 'jamendo') {
      const canonicalPath = currentTrack.sourceUrl || currentTrack.path;
      setRecents((prev) =>
        pushRecentEntry(prev, {
          path: canonicalPath,
          url: currentTrack.sourceUrl ? undefined : currentTrack.url,
          sourceUrl: currentTrack.sourceUrl,
          artist: currentTrack.remoteArtist,
          coverUrl: currentTrack.remoteCoverUrl,
          name: currentTrack.name,
          ext: currentTrack.ext,
          kind: currentTrack.kind,
          size: currentTrack.size,
          isRemote: currentTrack.isRemote,
        })
      );
    }

    if (currentTrack.kind === 'image') {
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setBuffered(0);
      return;
    }

    let cancelled = false;

    const startPlayback = async () => {
      el.playbackRate = playbackRate;
      el.volume = Math.max(0, Math.min(1, muted ? 0 : volume * sleepFadeFactor));
      el.muted = muted;

      let playUrl = currentTrack.url;
      let playIsHls = Boolean(currentTrack.isHls);
      let muxKey = currentTrack.muxKey;
      let muxCopyVideo = currentTrack.muxCopyVideo;
      let remoteDur = currentTrack.remoteDuration;
      let remoteArtist = currentTrack.remoteArtist;
      let remoteCover = currentTrack.remoteCoverUrl;
      let displayTitle = currentTrack.name;

      // Re-resolve expiring YouTube / SoundCloud / Twitch URLs when opened from Recents or Playlists
      const platformSource =
        currentTrack.sourceUrl ||
        (currentTrack.isRemote && isExternalPlatformUrl(currentTrack.path)
          ? currentTrack.path
          : undefined);
      const STREAM_TTL_MS = 45 * 60 * 1000;
      const needsFreshResolve =
        Boolean(platformSource) &&
        (refreshedStreamTrackRef.current === currentTrack.id ||
          !currentTrack.resolvedAt ||
          Date.now() - currentTrack.resolvedAt > STREAM_TTL_MS ||
          currentTrack.url === platformSource);

      if (platformSource && needsFreshResolve && window.sapira) {
        showOsd('Resolving stream…');
        const resolved: ResolvedExternalStream = await window.sapira
          .resolveExternalStream(platformSource, currentTrack.kind === 'audio')
          .catch((): ResolvedExternalStream => ({
            ok: false,
            error: 'Failed to resolve external link',
          }));
        if (cancelled) return;
        if (!resolved.ok || !resolved.streamUrl) {
          showOsd(resolved.error || 'Could not resolve stream link', true);
          setIsPlaying(false);
          return;
        }
        playUrl = resolved.streamUrl;
        playIsHls = Boolean(resolved.isHls);
        muxKey = resolved.muxKey;
        muxCopyVideo = resolved.copyVideo;
        remoteDur = resolved.duration ?? remoteDur;
        remoteArtist = resolved.artist || remoteArtist;
        remoteCover = resolved.thumbnail || remoteCover;
        if (resolved.title && (displayTitle === 'Network Stream' || displayTitle === 'Web Stream')) {
          displayTitle = resolved.title;
        }
        const now = Date.now();
        setQueue((prev) =>
          prev.map((t) =>
            t.id === currentTrack.id
              ? {
                  ...t,
                  name: displayTitle,
                  url: playUrl,
                  isHls: playIsHls,
                  sourceUrl: platformSource,
                  resolvedAt: now,
                  muxKey,
                  muxCopyVideo,
                  remoteDuration: remoteDur,
                  remoteArtist,
                  remoteCoverUrl: remoteCover,
                }
              : t
          )
        );
      }

      if (currentTrack.isRemote && (remoteArtist || remoteCover)) {
        setAudioMeta({
          title: displayTitle,
          artist: remoteArtist,
          coverDataUrl: remoteCover,
        });
      }

      if (currentTrack.isRemote && remoteDur && remoteDur > 0) {
        setDuration(remoteDur);
      }
      if (currentTrack.isRemote && muxKey) {
        setIsTranscoding(true);
        setTranscodeOffset(0);
      }

      const pausedRestore =
        pendingPausedRestoreRef.current &&
        pendingPausedRestoreRef.current.trackId === currentTrack.id
          ? pendingPausedRestoreRef.current
          : null;
      if (pausedRestore) {
        pendingPausedRestoreRef.current = null;
      }

      // 1. Remote HLS (.m3u8) stream (lazy-loaded so startup bundle stays lean)
      if (playIsHls) {
        const { default: HlsLib } = await import('hls.js');
        if (cancelled) return;
        if (HlsLib.isSupported()) {
          const hls = new HlsLib({
            enableWorker: true,
            lowLatencyMode: true,
            startFragPrefetch: true,
            liveSyncDurationCount: 2,
            maxBufferLength: 8,
            maxMaxBufferLength: 20,
            manifestLoadingTimeOut: 4000,
            manifestLoadingMaxRetry: 1,
            levelLoadingTimeOut: 4000,
            fragLoadingTimeOut: 5500,
          });
          hlsRef.current = hls;
          hls.loadSource(playUrl);
          hls.attachMedia(el);
          hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
            if (!cancelled) {
              if (pausedRestore) {
                setIsPlaying(false);
              } else {
                el.play().catch(() => setIsPlaying(false));
              }
            }
          });
          hls.on(HlsLib.Events.ERROR, (_evt, data) => {
            if (data.fatal && !cancelled) {
              const pendingFallbacks = currentTrack.remoteFallbacks ?? [];
              if (pendingFallbacks.length > 0) {
                const [nextMirror, ...restMirrors] = pendingFallbacks;
                const trackId = currentTrack.id;
                setQueue((prev) =>
                  prev.map((item) =>
                    item.id === trackId
                      ? {
                          ...item,
                          url: nextMirror,
                          isHls: /\.m3u8(\?|$)/i.test(nextMirror),
                          remoteFallbacks: restMirrors,
                        }
                      : item
                  )
                );
                return;
              }
              showOsd('HLS stream error', true);
            }
          });
          return;
        }
      }

      // 2. Local file in Electron: start native containers IMMEDIATELY (0ms wait)
      // and run ffprobe asynchronously in the background!
      const LEGACY_TRANSCODE_EXTS = new Set([
        'AVI', 'FLV', 'WMV', 'MPG', 'MPEG', 'VOB', 'M2TS', 'MTS', 'TS',
        'ASF', 'DIVX', 'RMVB', '3GP', 'WMA', 'APE', 'WV', 'MKA', 'AC3', 'DTS', 'AMR',
      ]);
      const isLocalElectronFile = Boolean(
        window.sapira && !currentTrack.isRemote && !currentTrack.isObjectUrl && currentTrack.path
      );
      const mustAwaitProbeBeforePlay =
        isLocalElectronFile && LEGACY_TRANSCODE_EXTS.has(currentTrack.ext.toUpperCase());

      // Ensure CORS mode is configured BEFORE setting el.src so Web Audio
      // MediaElementAudioSourceNode receives CORS-clean PCM samples under webSecurity: true
      const useAnonymousCors = (!currentTrack.isRemote || Boolean(window.sapira)) && !currentTrack.isObjectUrl;
      if (useAnonymousCors) {
        if (el.crossOrigin !== 'anonymous') {
          el.crossOrigin = 'anonymous';
        }
      } else if (el.crossOrigin !== null) {
        el.removeAttribute('crossorigin');
      }

      if (!currentTrack.isRemote || window.sapira) {
        ensureAudioAnalyser();
      }

      if (!mustAwaitProbeBeforePlay) {
        // Assigning el.src already triggers Chromium's resource fetch;
        // calling el.load() right after aborts and doubles the TCP/TLS handshake on live radio.
        if (el.src !== playUrl) {
          el.src = playUrl;
        } else {
          el.load();
        }
        if (pausedRestore) {
          setIsPlaying(false);
          const targetPos = pausedRestore.positionSeconds;
          if (targetPos > 0) {
            const applyPausedSeek = () => {
              if (cancelled) return;
              const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : targetPos;
              const isLive = currentTrack.isRemote && (!Number.isFinite(el.duration) || el.duration <= 0);
              const clamped = isLive ? 0 : Math.max(0, Math.min(targetPos, Math.max(0, maxDur - 0.5)));
              if (clamped > 0) {
                try {
                  el.currentTime = clamped;
                  setCurrentTime(clamped);
                } catch {
                  // Ignore seek errors on unseekable streams
                }
              }
            };
            if (el.readyState >= 1) {
              applyPausedSeek();
            } else {
              el.addEventListener('loadedmetadata', applyPausedSeek, { once: true });
            }
          }
        } else {
          el.play().catch(() => setIsPlaying(false));

          // Fast-connect watchdog for live radio: if primary stream stalls > 4.5s
          // without audio data and a fallback mirror exists, switch immediately.
          const isLiveRadio =
            currentTrack.isRemote &&
            currentTrack.kind === 'audio' &&
            !currentTrack.sourceUrl &&
            !currentTrack.remoteSource;
          const pendingFallbacks = currentTrack.remoteFallbacks ?? [];
          if (isLiveRadio && pendingFallbacks.length > 0) {
            const trackId = currentTrack.id;
            const clearWatchdog = () => {
              window.clearTimeout(watchdogTimer);
              el.removeEventListener('playing', clearWatchdog);
              el.removeEventListener('canplay', clearWatchdog);
              el.removeEventListener('error', clearWatchdog);
            };
            const watchdogTimer = window.setTimeout(() => {
              clearWatchdog();
              if (cancelled || activeTrackIdRef.current !== trackId) return;
              if (el.readyState < 2 && el.currentTime === 0) {
                const [nextMirror, ...restMirrors] = pendingFallbacks;
                setQueue((prev) =>
                  prev.map((item) =>
                    item.id === trackId
                      ? {
                          ...item,
                          url: nextMirror,
                          isHls: /\.m3u8(\?|$)/i.test(nextMirror),
                          remoteFallbacks: restMirrors,
                        }
                      : item
                  )
                );
              }
            }, 2800);
            el.addEventListener('playing', clearWatchdog, { once: true });
            el.addEventListener('canplay', clearWatchdog, { once: true });
            el.addEventListener('error', clearWatchdog, { once: true });
          }
        }
      }

      let probeRes: MediaProbeResult | null = null;
      if (isLocalElectronFile && window.sapira) {
        try {
          probeRes = await window.sapira.probeMedia(currentTrack.path);
          if (cancelled) return;
          setProbe(probeRes);
          if (probeRes.duration > 0) {
            setDuration((prev) => (prev > 0 ? prev : probeRes!.duration));
          }
        } catch {
          // Ignore probe errors
        }
      }

      if (cancelled) return;

      if (probeRes?.needsTranscode && window.sapira && !transcodeFallbackTriedRef.current) {
        transcodeFallbackTriedRef.current = true;
        const resumePos =
          settings.autoResume && probeRes.duration > 20
            ? getSavedPosition(currentTrack.path) ?? 0
            : 0;
        const safeStart = resumePos > 0 && resumePos < probeRes.duration - 10 ? resumePos : 0;
        const streamUrl = await window.sapira.getTranscodeUrl({
          filePath: currentTrack.path,
          kind: currentTrack.kind,
          startSeconds: safeStart,
          audioTrackIndex: 0,
          copyVideo: probeRes.canCopyVideo,
          losslessAudio: probeRes.useLosslessAudio,
          cinemaDownmix: probeRes.cinemaDownmix,
          targetBitrateKbps: probeRes.targetBitrateKbps,
          targetSampleRate: probeRes.targetSampleRate,
          hdrFormat: probeRes.hdrFormat,
          isHdr: Boolean(probeRes.hdrFormat),
        });
        if (cancelled) return;
        setIsTranscoding(true);
        setTranscodeOffset(safeStart);
        setCurrentTime(safeStart);
        el.src = streamUrl;
        el.load();
        el.play().catch(() => setIsPlaying(false));
        if (safeStart > 0) {
          showOsd(`Resumed at ${formatTime(safeStart)}`);
        }
      } else if (mustAwaitProbeBeforePlay) {
        el.src = playUrl;
        el.load();
        el.play().catch(() => setIsPlaying(false));
      }

      // 3. Auto-Subtitles (language-ranked sidecar in folder & Subs/ subfolders, then language-matched embedded track)
      if (currentTrack.kind === 'video' && settings.autoLoadSubtitles && window.sapira && !currentTrack.isRemote) {
        const sidecar = await window.sapira
          .findSubtitleForVideo(currentTrack.path, settings.language)
          .catch(() => null);
        if (cancelled) return;
        if (sidecar) {
          applySubtitlePayload(sidecar.name, sidecar.content, true);
          showOsd(`Auto-Sub: ${sidecar.name}`);
        } else if (probeRes && probeRes.subtitleTracks.length > 0) {
          const langAliases: Record<string, string[]> = {
            ro: ['ro', 'rum', 'ron', 'romanian', 'romana'],
            it: ['it', 'ita', 'italian', 'italiano'],
            en: ['en', 'eng', 'english'],
          };
          const wanted = langAliases[settings.language] || [];
          const preferredSub =
            probeRes.subtitleTracks.find((s) => {
              const lang = (s.language || '').toLowerCase();
              const title = (s.title || '').toLowerCase();
              return wanted.some((w) => lang === w || title.includes(w));
            }) || probeRes.subtitleTracks[0];
          const extracted = await window.sapira
            .extractEmbeddedSubtitle(currentTrack.path, preferredSub.trackIndex)
            .catch(() => null);
          if (!cancelled && extracted) {
            const label =
              preferredSub.title ||
              (preferredSub.language
                ? `Embedded (${preferredSub.language.toUpperCase()})`
                : `Embedded Track #${preferredSub.trackIndex + 1}`);
            applySubtitlePayload(label, extracted, true);
            showOsd(`Auto-Sub: ${label}`);
          }
        }
      }

      // 4. Audio metadata, album art & automatic Lyrics (.lrc sidecar -> LRCLIB online!)
      if (currentTrack.kind === 'audio') {
        let resolvedMeta: AudioMetadata = {};
        if (window.sapira && !currentTrack.isRemote && currentTrack.path) {
          const meta = await window.sapira.readAudioMetadata(currentTrack.path).catch(() => null);
          if (!cancelled && meta) {
            resolvedMeta = meta;
            setAudioMeta(meta);
          }
          const sidecarLrc = await window.sapira
            .findLyricsForAudio(currentTrack.path)
            .catch(() => null);
          if (!cancelled && sidecarLrc) {
            const parsed = parseLrc(sidecarLrc.content);
            if (parsed.lines.length > 0) {
              setLyricLines(parsed.lines);
              setLyricsSynced(parsed.synced);
              setLyricsSource(sidecarLrc.name);
              return;
            }
          }
        }

        // Try open-source LRCLIB automatic lookup only when explicitly enabled by the user
        if (!cancelled && !currentTrack.isRemote && settings.autoFetchOnlineLyrics) {
          setLyricsLoading(true);
          const online = await fetchOnlineLyrics({
            title: resolvedMeta.title || currentTrack.name,
            artist: resolvedMeta.artist,
            album: resolvedMeta.album,
            duration: probeRes?.duration,
          });
          if (!cancelled) {
            setLyricsLoading(false);
            if (online && online.lines.length > 0) {
              setLyricLines(online.lines);
              setLyricsSynced(online.synced);
              setLyricsSource(online.sourceLabel);
            }
          }
        }
      }
    };

    startPlayback();

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        try {
          hlsRef.current.stopLoad();
          hlsRef.current.detachMedia();
        } catch {
          // Ignore
        }
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup errors on detached element
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, streamRetry]);

  // Live Radio ICY "Now Playing" metadata via Sapira Hub (hybrid.sapiraplayer.com/hub)
  useEffect(() => {
    if (!currentTrack || !currentTrack.isRemote || currentTrack.remoteSource || !isPlaying) return;
    const streamUrl = currentTrack.sourceUrl || currentTrack.url;
    if (!streamUrl || !/^https?:\/\//i.test(streamUrl) || /\.m3u8(\?|$)/i.test(streamUrl)) return;

    let cancelled = false;
    let activeController: AbortController | null = null;

    const pollNowPlaying = async () => {
      try {
        activeController?.abort();
        activeController = new AbortController();
        const res = await fetch(
          `https://hybrid.sapiraplayer.com/hub/api/radio/now-playing?url=${encodeURIComponent(streamUrl)}`,
          { signal: activeController.signal }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { ok?: boolean; title?: string };
        const raw = (data?.title || '').trim();
        const isJunk = !raw || raw.length < 3 || /^[-–—\s.]+$/.test(raw) || /^(unknown|stream)$/i.test(raw);
        if (cancelled) return;
        setAudioMeta((prev) => {
          const nextAlbum = isJunk ? undefined : `♪ ${raw}`;
          if (prev.album === nextAlbum) return prev;
          return {
            ...prev,
            title: prev.title || currentTrack.name,
            artist: prev.artist || currentTrack.remoteArtist,
            album: nextAlbum,
          };
        });
      } catch {
        // silent fallback if station has no ICY metadata or hub unreachable
      }
    };

    void pollNowPlaying();
    const intervalId = window.setInterval(() => {
      void pollNowPlaying();
    }, 20_000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      activeController?.abort();
    };
  }, [currentTrack?.id, currentTrack?.isRemote, currentTrack?.remoteSource, currentTrack?.sourceUrl, currentTrack?.url, currentTrack?.name, currentTrack?.remoteArtist, isPlaying]);

  // Persist position before window closes
  useEffect(() => {
    const onBeforeUnload = () => {
      const el = mediaRef.current;
      if (el && currentTrack && Number.isFinite(el.duration)) {
        savePlaybackPosition(currentTrack.path, el.currentTime, el.duration);
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [currentTrack]);

  // Keep volume (0–200% boost + sleep fade-out), muted, playbackRate synced
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    const effective = muted ? 0 : volume * sleepFadeFactor;
    el.volume = Math.max(0, Math.min(1, effective));
    el.muted = muted;
    if (preampGainRef.current) {
      preampGainRef.current.gain.value = effective > 1 ? effective : 1;
    }
  }, [volume, muted, sleepFadeFactor]);

  // Sleep Timer countdown & 10-second gentle audio fade-out
  useEffect(() => {
    if (!sleepDeadlineMs) {
      setSleepRemainingSec(null);
      setSleepFadeFactor(1);
      return;
    }
    const tick = () => {
      const remMs = sleepDeadlineMs - Date.now();
      if (remMs <= 0) {
        mediaRef.current?.pause();
        setSleepTimer(0);
        setSleepDeadlineMs(null);
        setSleepRemainingSec(null);
        setSleepFadeFactor(1);
        showOsd('Sleep Timer — Playback paused');
        return;
      }
      const remSec = Math.ceil(remMs / 1000);
      setSleepRemainingSec(remSec);
      if (remMs <= 10_000) {
        setSleepFadeFactor(Math.max(0.02, remMs / 10_000));
      } else {
        setSleepFadeFactor(1);
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [sleepDeadlineMs, showOsd]);

  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    const fx = audioLabState.studioFx;
    const fxFactor =
      fx === '432hz' ? 432 / 440 : fx === 'slowed' ? 0.86 : fx === 'nightcore' ? 1.22 : 1;
    const preserve = fx === 'normal';
    if ('preservesPitch' in el) {
      (el as HTMLMediaElement & { preservesPitch: boolean }).preservesPitch = preserve;
    }
    el.playbackRate = Math.max(0.25, Math.min(4, playbackRate * fxFactor));
  }, [playbackRate, audioLabState.studioFx]);

  const hasBlockingOverlay = Boolean(
    queueOpen ||
      shortcutsOpen ||
      settingsOpen ||
      cinemaPlusOpen ||
      audioLabOpen ||
      codecLibraryOpen ||
      openverseOpen ||
      ebookCatalogOpen ||
      mediaInfoOpen ||
      commandPaletteOpen ||
      streamModalOpen ||
      libraryOpen ||
      pluginsOpen ||
      contextMenuPos ||
      bigScreenMode
  );

  // Auto-hide HUD in video mode while playing, and always in fullscreen video mode after inactivity
  const bumpHud = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    const delayMs =
      settings.hudHideDelayMs > 0
        ? settings.hudHideDelayMs
        : isFullscreen
          ? 3000
          : 0;
    const shouldAutoHide =
      isVideoMode && !hasBlockingOverlay && delayMs > 0 && (isFullscreen || isPlaying);
    if (shouldAutoHide) {
      hudTimerRef.current = window.setTimeout(() => {
        setHudVisible(false);
      }, delayMs);
    }
  }, [isVideoMode, isFullscreen, isPlaying, hasBlockingOverlay, settings.hudHideDelayMs]);

  useEffect(() => {
    const delayMs =
      settings.hudHideDelayMs > 0
        ? settings.hudHideDelayMs
        : isFullscreen
          ? 3000
          : 0;
    if (!isVideoMode || hasBlockingOverlay || delayMs === 0 || (!isFullscreen && !isPlaying)) {
      setHudVisible(true);
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      return;
    }
    bumpHud();
    return () => {
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    };
  }, [isVideoMode, isFullscreen, isPlaying, hasBlockingOverlay, settings.hudHideDelayMs, bumpHud]);

  const togglePlay = useCallback(() => {
    const el = mediaRef.current;
    if (!el || !currentTrack || currentTrack.kind === 'image') return;
    if (!currentTrack.isRemote) {
      ensureAudioAnalyser();
    }
    if (el.paused) {
      el.play().catch(() => {});
      showOsd('Play');
    } else {
      el.pause();
      if (!currentTrack.isRemote && Number.isFinite(el.duration)) {
        savePlaybackPosition(currentTrack.path, el.currentTime, el.duration);
      }
      showOsd('Paused');
    }
  }, [currentTrack, ensureAudioAnalyser, showOsd]);

  const seekTranscodeStream = useCallback(
    async (targetTime: number, nextAudioTrackIdx?: number) => {
      const el = mediaRef.current;
      if (!el || !currentTrack || !window.sapira) return;
      const reqTrackId = currentTrack.id;
      const reqId = ++seekRequestIdRef.current;
      const totalDur = duration || probe?.duration || currentTrack.remoteDuration || 0;
      const clamped = totalDur > 0 ? Math.max(0, Math.min(totalDur - 0.5, targetTime)) : Math.max(0, targetTime);
      const audioIdx = nextAudioTrackIdx ?? selectedAudioTrack;
      const wasPaused = el.paused;
      const targetFilePath = currentTrack.muxKey || currentTrack.path;
      const canCopy = currentTrack.muxKey
        ? Boolean(currentTrack.muxCopyVideo)
        : Boolean(probe?.canCopyVideo);

      const streamUrl = await window.sapira.getTranscodeUrl({
        filePath: targetFilePath,
        kind: currentTrack.kind,
        startSeconds: clamped,
        audioTrackIndex: audioIdx,
        copyVideo: canCopy,
        losslessAudio: probe?.useLosslessAudio,
        cinemaDownmix: probe?.cinemaDownmix,
        targetBitrateKbps: probe?.targetBitrateKbps,
        targetSampleRate: probe?.targetSampleRate,
        hdrFormat: probe?.hdrFormat,
        isHdr: Boolean(probe?.hdrFormat),
      });

      const latestEl = mediaRef.current;
      if (
        !latestEl ||
        !streamUrl ||
        reqId !== seekRequestIdRef.current ||
        activeTrackIdRef.current !== reqTrackId
      ) {
        return;
      }

      setIsTranscoding(true);
      setTranscodeOffset(clamped);
      setCurrentTime(clamped);
      latestEl.src = streamUrl;
      latestEl.playbackRate = playbackRate;
      latestEl.load();
      if (!wasPaused) {
        latestEl.play().catch(() => {});
      }
    },
    [currentTrack, duration, playbackRate, probe?.canCopyVideo, probe?.duration, selectedAudioTrack]
  );

  const handleSeek = useCallback(
    (time: number) => {
      const el = mediaRef.current;
      if (!el) return;
      if (isTranscoding) {
        seekTranscodeStream(time);
        return;
      }
      if (!Number.isFinite(el.duration)) return;
      const clamped = Math.max(0, Math.min(el.duration, time));
      el.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [isTranscoding, seekTranscodeStream]
  );

  const handleSeekRelative = useCallback(
    (delta: number) => {
      const el = mediaRef.current;
      if (!el) return;
      if (isTranscoding) {
        const totalDur = duration || probe?.duration || 0;
        const nextT = Math.max(0, totalDur > 0 ? Math.min(totalDur - 0.5, currentTime + delta) : currentTime + delta);
        seekTranscodeStream(nextT);
        showOsd(`${delta > 0 ? '+' : ''}${delta}s`);
        return;
      }
      if (!Number.isFinite(el.duration)) return;
      const clamped = Math.max(0, Math.min(el.duration, el.currentTime + delta));
      el.currentTime = clamped;
      setCurrentTime(clamped);
      showOsd(`${delta > 0 ? '+' : ''}${delta}s`);
    },
    [currentTime, duration, isTranscoding, probe?.duration, seekTranscodeStream, showOsd]
  );

  const handleSelectAudioTrack = useCallback(
    async (audioIdx: number) => {
      setSelectedAudioTrack(audioIdx);
      await seekTranscodeStream(currentTime, audioIdx);
      showOsd(`Audio Track #${audioIdx + 1}`);
    },
    [currentTime, seekTranscodeStream, showOsd]
  );

  const handleSelectEmbeddedSubtitle = useCallback(
    async (subTrackIndex: number, label: string) => {
      if (!window.sapira || !currentTrack) return;
      showOsd(`Extracting ${label}…`);
      const content = await window.sapira.extractEmbeddedSubtitle(currentTrack.path, subTrackIndex);
      if (content) {
        applySubtitlePayload(label, content);
      } else {
        showOsd('Could not extract subtitle track', true);
      }
    },
    [applySubtitlePayload, currentTrack, showOsd]
  );

  const handleCycleAbLoop = useCallback(() => {
    setAbLoop((prev) => {
      if (prev.a === null) {
        showOsd(`Loop A: ${formatTime(currentTime)}`);
        return { a: currentTime, b: null };
      }
      if (prev.b === null) {
        if (currentTime <= prev.a + 0.5) {
          showOsd('Point B must be after Point A', true);
          return prev;
        }
        showOsd(`Loop A–B: ${formatTime(prev.a)} → ${formatTime(currentTime)}`);
        return { a: prev.a, b: currentTime };
      }
      showOsd('A–B Loop cleared');
      return { a: null, b: null };
    });
  }, [currentTime, showOsd]);

  const handleVideoFxChange = useCallback(
    <K extends keyof VideoAdjustments>(key: K, value: VideoAdjustments[K]) => {
      setVideoFx((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const handleVideoFxReset = useCallback(() => {
    setVideoFx((prev) => ({ ...DEFAULT_VIDEO_FX, ambilight: prev.ambilight }));
    showOsd('Video adjustments reset');
  }, [showOsd]);

  const handleFrameStep = useCallback(
    (dir: -1 | 1) => {
      const el = mediaRef.current;
      if (!el || !isVideoMode) return;
      if (!el.paused) el.pause();
      const fps = probe?.fps && probe.fps > 0 ? probe.fps : 24;
      const stepSec = dir / fps;
      handleSeek(Math.max(0, currentTime + stepSec));
      showOsd(`Frame ${dir > 0 ? '+1' : '-1'} (${Math.round(fps)} fps)`);
    },
    [currentTime, handleSeek, isVideoMode, probe?.fps, showOsd]
  );

  const buildStreamTrack = useCallback(
    (opts: StreamLaunchOptions) =>
      createTrackFromStreamUrl(opts.url, opts.title, opts.kind, {
        artist: opts.artist,
        coverUrl: opts.coverUrl,
        forceHls: opts.forceHls,
        sourceUrl: opts.sourceUrl,
        resolvedAt: opts.resolvedAt,
        muxKey: opts.muxKey,
        muxCopyVideo: opts.muxCopyVideo,
        duration: opts.duration,
        fallbacks: opts.fallbacks,
        country: opts.country,
        source: opts.source,
        licenseUrl: opts.licenseUrl,
        licenseType: opts.licenseType,
        pageUrl: opts.pageUrl,
        showTitle: opts.showTitle,
        description: opts.description,
        publishedAt: opts.publishedAt,
        narrator: opts.narrator,
        bookId: opts.bookId,
        chapterIndex: opts.chapterIndex,
        chapterCount: opts.chapterCount,
        bookTotalDurationSec: opts.bookTotalDurationSec,
      }),
    []
  );

  const handleOpenStreamSubmit = useCallback(
    (opts: StreamLaunchOptions) => {
      const track = buildStreamTrack(opts);
      if (!track) {
        showOsd('Invalid stream URL (use http:// or https://)', true);
        return;
      }
      if (track.isRemote && track.kind === 'audio' && !track.remoteSource) {
        const st: StoredRadioStation = {
          name: track.name,
          url: opts.sourceUrl || opts.url,
          artist: opts.artist,
        };
        setLastStation(st);
        saveLastStation(st);
      }
      setQueue((prev) => {
        const next = [...prev, track];
        setCurrentIndex(next.length - 1);
        return next;
      });
      showOsd(`Streaming: ${track.name}`);
    },
    [buildStreamTrack, showOsd]
  );

  const handleSwitchSourceMode = useCallback(
    (target: 'music' | 'radio' | 'jamendo') => {
      if (target === 'jamendo') {
        openJamendo();
        return;
      }
      if (target === 'radio') {
        setStreamModalOpen('radio');
        return;
      }

      // target === 'music'
      if (lastLocalMusicTrackRef.current) {
        const prevIdx = queue.findIndex((t) => t.id === lastLocalMusicTrackRef.current?.id);
        if (prevIdx >= 0) {
          setCurrentIndex(prevIdx);
          return;
        }
      }
      const anyMusicIdx = queue.findIndex((t) => !t.isRemote && t.kind === 'audio');
      if (anyMusicIdx >= 0) {
        setCurrentIndex(anyMusicIdx);
        return;
      }
      handleOpenFiles();
    },
    [queue, openJamendo]
  );

  const handlePlayRecent = useCallback(
    (entry: RecentMediaEntry) => {
      const canonical = entry.sourceUrl || entry.path;
      const existingIdx = queue.findIndex((t) => (t.sourceUrl || t.path) === canonical);
      if (existingIdx !== -1) {
        setCurrentIndex(existingIdx);
        return;
      }
      const track = entry.isRemote
        ? createTrackFromStreamUrl(canonical, entry.name, entry.kind, {
            sourceUrl: entry.sourceUrl || (isExternalPlatformUrl(canonical) ? canonical : undefined),
            artist: entry.artist,
            coverUrl: entry.coverUrl,
          })
        : createTrackFromScanned({
            path: entry.path,
            name: entry.name,
            ext: entry.ext,
            kind: entry.kind,
            size: entry.size,
          });
      if (!track) return;
      setQueue((prev) => {
        const next = [...prev, track];
        setCurrentIndex(next.length - 1);
        return next;
      });
    },
    [queue]
  );

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      let candidates = queue.map((_, i) => i).filter((i) => i !== currentIndex);
      if (smartShuffle && currentIndex >= 0 && queue[currentIndex]) {
        const currArtist = (audioMeta.artist || queue[currentIndex].remoteArtist || '').trim().toLowerCase();
        if (currArtist) {
          const diffArtist = candidates.filter(
            (i) => (queue[i].remoteArtist || '').trim().toLowerCase() !== currArtist
          );
          if (diffArtist.length > 0) candidates = diffArtist;
        }
      }
      const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
      setCurrentIndex(pick);
      return;
    }
    if (currentIndex < queue.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else if (repeatMode === 'all') {
      setCurrentIndex(0);
    }
  }, [queue, shuffle, smartShuffle, audioMeta.artist, currentIndex, repeatMode]);

  const handlePrev = useCallback(() => {
    const el = mediaRef.current;
    if (el && el.currentTime > 3) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queue.length === 0) return;
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    } else if (repeatMode === 'all') {
      setCurrentIndex(queue.length - 1);
    }
  }, [queue.length, currentIndex, repeatMode]);

  const handleEnded = useCallback(() => {
    const el = mediaRef.current;
    if (currentTrack) {
      clearPlaybackPosition(currentTrack.path);
    }
    if (sleepTimer === 'eot') {
      setSleepTimer(0);
      setIsPlaying(false);
      showOsd('Sleep Timer — Stopped at end of track');
      return;
    }
    if (repeatMode === 'one' && el) {
      el.currentTime = 0;
      el.play().catch(() => {});
      return;
    }
    if (shuffle && queue.length > 1) {
      handleNext();
      return;
    }
    if (currentIndex < queue.length - 1 || repeatMode === 'all') {
      handleNext();
    } else {
      setIsPlaying(false);
    }
  }, [currentTrack, sleepTimer, repeatMode, shuffle, queue.length, currentIndex, handleNext, showOsd]);

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(2, Math.round(nextVol * 100) / 100));
      if (clamped > 1 && !currentTrack?.isRemote) {
        ensureAudioAnalyser();
      }
      setVolume(clamped);
      if (clamped > 0 && muted) setMuted(false);
      const pct = Math.round(clamped * 100);
      showOsd(pct > 100 ? `Volume Boost ${pct}%` : `Volume ${pct}%`);
    },
    [currentTrack?.isRemote, ensureAudioAnalyser, muted, showOsd]
  );

  const handleSelectSleepTimer = useCallback(
    (opt: SleepTimerOption) => {
      setSleepTimer(opt);
      if (opt === 0) {
        setSleepDeadlineMs(null);
        setSleepFadeFactor(1);
        showOsd('Sleep Timer Off');
      } else if (opt === 'eot') {
        setSleepDeadlineMs(null);
        setSleepFadeFactor(1);
        showOsd('Sleep Timer: End of Track');
      } else {
        setSleepDeadlineMs(Date.now() + opt * 60 * 1000);
        setSleepFadeFactor(1);
        showOsd(`Sleep Timer: ${opt} min`);
      }
    },
    [showOsd]
  );

  const handleLoadLyricsFile = useCallback(async () => {
    if (window.sapira) {
      const payload = await window.sapira.openLyrics();
      if (payload) {
        const parsed = parseLrc(payload.content);
        if (parsed.lines.length > 0) {
          setLyricLines(parsed.lines);
          setLyricsSynced(parsed.synced);
          setLyricsSource(payload.name);
          setLyricsOpen(true);
          showOsd(`Lyrics: ${payload.name}`);
        } else {
          showOsd('No lyrics found in file', true);
        }
      }
      return;
    }
    lrcInputRef.current?.click();
  }, [showOsd]);

  const handleBrowserLrcInput = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        const text = await file.text();
        const parsed = parseLrc(text);
        if (parsed.lines.length > 0) {
          setLyricLines(parsed.lines);
          setLyricsSynced(parsed.synced);
          setLyricsSource(file.name);
          setLyricsOpen(true);
          showOsd(`Lyrics: ${file.name}`);
        }
      }
      e.target.value = '';
    },
    [showOsd]
  );

  const handleSearchLyricsOnline = useCallback(async () => {
    if (!currentTrack) return;
    setLyricsOpen(true);
    setLyricsLoading(true);
    const res = await fetchOnlineLyrics({
      title: audioMeta.title || currentTrack.name,
      artist: audioMeta.artist,
      album: audioMeta.album,
      duration: duration || probe?.duration,
    });
    setLyricsLoading(false);
    if (res && res.lines.length > 0) {
      setLyricLines(res.lines);
      setLyricsSynced(res.synced);
      setLyricsSource(res.sourceLabel);
      showOsd('Synced lyrics loaded');
    } else {
      showOsd('No matching online lyrics found', true);
    }
  }, [audioMeta, currentTrack, duration, probe?.duration, showOsd]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      showOsd(next ? 'Muted' : `Volume ${Math.round(volume * 100)}%`);
      return next;
    });
  }, [volume, showOsd]);

  const handleRateChange = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      showOsd(`${rate}×`);
    },
    [showOsd]
  );

  const stepPlaybackRate = useCallback(
    (dir: -1 | 1) => {
      const idx = PLAYBACK_RATES.indexOf(playbackRate as (typeof PLAYBACK_RATES)[number]);
      const baseIdx = idx === -1 ? 2 : idx;
      const nextIdx = Math.max(0, Math.min(PLAYBACK_RATES.length - 1, baseIdx + dir));
      handleRateChange(PLAYBACK_RATES[nextIdx]);
    },
    [playbackRate, handleRateChange]
  );

  const handleToggleFullscreen = useCallback(async () => {
    if (window.sapira) {
      await window.sapira.toggleFullscreen();
      return;
    }
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Sync Sapira TV Remote (LAN QR phone controller) commands & live playback state
  useEffect(() => {
    const unsub = window.sapira?.onTvRemoteCommand?.((action) => {
      const closeRemoteSections = () => {
        setRemoteMusicLibrary(false);
        setBigScreenHubOpen(false);
        setStreamModalOpen(false);
        setPodcastOpen(false);
        setAudiobooksOpen(false);
        setCinemaCatalogOpen(false);
        setLibraryOpen(false);
      };
      if (action === 'togglePlay') togglePlay();
      else if (action === 'prev') handlePrev();
      else if (action === 'next') handleNext();
      else if (action === 'seekBack') handleSeekRelative(-10);
      else if (action === 'seekForward') handleSeekRelative(10);
      else if (action === 'volDown') handleVolumeChange(Math.max(0, Math.round((volume - 0.08) * 100) / 100));
      else if (action === 'volUp') handleVolumeChange(Math.min(1, Math.round((volume + 0.08) * 100) / 100));
      else if (action === 'toggleMute') handleToggleMute();
      else if (action === 'toggleFullscreen') void handleToggleFullscreen();
      else if (action === 'toggleBigScreen') {
        setBigScreenMode((prev) => {
          const next = !prev;
          setBigScreenHubOpen(next);
          return next;
        });
      } else if (action === 'openRadio') {
        closeRemoteSections();
        setStreamModalOpen('radio');
      } else if (action === 'openJamendo') {
        closeRemoteSections();
        openJamendo();
      } else if (action === 'openMusic') {
        closeRemoteSections();
        setRemoteMusicLibrary(true);
        setLibraryOpen(true);
      } else if (action === 'openStories') {
        closeRemoteSections();
        openStories();
      } else if (action === 'openPodcasts') {
        closeRemoteSections();
        openStories('podcast');
      } else if (action === 'openCinema') {
        closeRemoteSections();
        setCinemaCatalogOpen(true);
      } else if (
        action === 'navUp' ||
        action === 'navDown' ||
        action === 'navLeft' ||
        action === 'navRight' ||
        action === 'navSelect' ||
        action === 'navBack'
      ) {
        if (action === 'navBack' && !bigScreenHubOpen && queueOpen &&
            !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) {
          setQueueOpen(false);
        } else if (!bigScreenHubOpen && navigateRemoteDialog(action, queueOpen)) {
          if (action === 'navBack' && cinemaCatalogOpen) setCinemaCatalogOpen(false);
        } else if (action !== 'navBack' || bigScreenHubOpen) {
          setBigScreenHubOpen(true);
          setRemoteNavigation((previous) => ({ action, sequence: (previous?.sequence ?? 0) + 1 }));
        }
      } else if (action === 'subDelayMinus') {
        setSubtitleOffset((prev) => {
          const next = Math.round((prev - 0.1) * 10) / 10;
          showOsd(`Subtitles ${next >= 0 ? '+' : ''}${next.toFixed(1)}s`);
          return next;
        });
      } else if (action === 'subDelayPlus') {
        setSubtitleOffset((prev) => {
          const next = Math.round((prev + 0.1) * 10) / 10;
          showOsd(`Subtitles ${next >= 0 ? '+' : ''}${next.toFixed(1)}s`);
          return next;
        });
      }
    });
    return () => {
      unsub?.();
    };
  }, [
    togglePlay,
    handlePrev,
    handleNext,
    handleSeekRelative,
    handleVolumeChange,
    handleToggleMute,
    handleToggleFullscreen,
    openJamendo,
    openStories,
    bigScreenHubOpen,
    queueOpen,
    cinemaCatalogOpen,
    volume,
    showOsd,
  ]);

  useEffect(() => {
    void window.sapira?.updateTvRemoteState?.({
      title: audioMeta.title || currentTrack?.name || 'Sapira Media Player',
      subtitle: audioMeta.artist || probe?.engineReason || (bigScreenMode ? 'Big Screen TV Mode' : 'Sapira Desktop'),
      isPlaying,
      currentTime: Math.floor(currentTime),
      duration: Math.floor(duration),
      volume,
      muted,
      isFullscreen,
      bigScreen: bigScreenMode,
      subDelayMs: Math.round(subtitleOffset * 1000),
      theme: settings.theme,
      interfaceMode: settings.interfaceMode,
      language: settings.language,
    });
  }, [
    audioMeta.title,
    audioMeta.artist,
    currentTrack?.name,
    probe?.engineReason,
    isPlaying,
    Math.floor(currentTime),
    Math.floor(duration),
    volume,
    muted,
    isFullscreen,
    bigScreenMode,
    subtitleOffset,
    settings.theme,
    settings.interfaceMode,
    settings.language,
  ]);

  const handleToggleAlwaysOnTop = useCallback(async () => {
    if (!window.sapira) return;
    const next = await window.sapira.toggleAlwaysOnTop();
    setAlwaysOnTop(next);
    showOsd(next ? 'Pinned on top' : 'Unpinned');
  }, [showOsd]);

  const handleToggleMiniMode = useCallback(async () => {
    if (window.sapira) {
      const next = await window.sapira.toggleMiniMode();
      setMiniMode(next);
      if (next) {
        setQueueOpen(false);
        setShortcutsOpen(false);
      }
      return;
    }
    setMiniMode((prev) => !prev);
  }, []);

  const handleEqToggle = useCallback(() => {
    ensureAudioAnalyser();
    setEqState((prev) => {
      const next = { ...prev, enabled: !prev.enabled };
      showOsd(next.enabled ? `EQ On (${EQ_PRESETS[next.preset as Exclude<EqPresetId, 'custom'>]?.label ?? 'Custom'})` : 'EQ Bypassed');
      return next;
    });
  }, [ensureAudioAnalyser, showOsd]);

  const handleEqPreset = useCallback(
    (preset: Exclude<EqPresetId, 'custom'>) => {
      ensureAudioAnalyser();
      setEqState({
        enabled: true,
        preset,
        gains: [...EQ_PRESETS[preset].gains],
      });
      showOsd(`EQ: ${EQ_PRESETS[preset].label}`);
    },
    [ensureAudioAnalyser, showOsd]
  );

  const handleEqBandChange = useCallback(
    (index: number, gain: number) => {
      ensureAudioAnalyser();
      setEqState((prev) => {
        const nextGains = [...prev.gains];
        nextGains[index] = gain;
        return { enabled: true, preset: 'custom', gains: nextGains };
      });
    },
    [ensureAudioAnalyser]
  );

  // OS Media Controls & Now Playing (MediaSession API)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    if (!currentTrack) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }

    const artworkSrc = currentTrack.remoteCoverUrl || audioMeta.coverDataUrl;
    const artwork = artworkSrc
      ? { src: artworkSrc }
      : { src: new URL('./sapira-logo.png', window.location.href).href, type: 'image/png' };
    ms.metadata = new MediaMetadata({
      title: audioMeta.title || currentTrack.name,
      artist: audioMeta.artist || 'Sapira Media Player',
      album: audioMeta.album || currentTrack.ext,
      artwork: [artwork],
    });
    ms.playbackState = isPlaying ? 'playing' : 'paused';

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on platform
      }
    };

    safeSetHandler('play', () => {
      mediaRef.current?.play().catch(() => {});
    });
    safeSetHandler('pause', () => {
      mediaRef.current?.pause();
    });
    safeSetHandler('previoustrack', () => handlePrev());
    safeSetHandler('nexttrack', () => handleNext());
    safeSetHandler('seekbackward', () => handleSeekRelative(-10));
    safeSetHandler('seekforward', () => handleSeekRelative(10));
    safeSetHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        handleSeek(details.seekTime);
      }
    });
  }, [
    currentTrack,
    audioMeta,
    isPlaying,
    handlePrev,
    handleNext,
    handleSeekRelative,
    handleSeek,
  ]);

  const handleCycleAspect = useCallback(() => {
    setAspectMode((prev) => {
      const idx = ASPECT_ORDER.indexOf(prev);
      const next = ASPECT_ORDER[(idx + 1) % ASPECT_ORDER.length];
      showOsd(`Aspect: ${next.toUpperCase()}`);
      return next;
    });
  }, [showOsd]);

  const handleTogglePip = useCallback(async () => {
    const el = mediaRef.current;
    if (!el || !isVideoMode) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        showOsd('Exited PiP');
      } else if (document.pictureInPictureEnabled) {
        await el.requestPictureInPicture();
        showOsd('Picture-in-Picture');
      } else {
        showOsd('Picture-in-Picture unavailable', true);
      }
    } catch {
      showOsd('Unable to toggle Picture-in-Picture', true);
    }
  }, [isVideoMode, showOsd]);

  const handleScreenshot = useCallback(async () => {
    const el = mediaRef.current;
    if (!el || !isVideoMode || !currentTrack || el.videoWidth === 0) {
      showOsd('No video frame to capture', true);
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = el.videoWidth;
      canvas.height = el.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');

      setShutterKey(Date.now());
      window.setTimeout(() => setShutterKey(null), 320);

      if (window.sapira) {
        const res = await window.sapira.saveScreenshot({
          dataUrl,
          trackName: currentTrack.name,
          timestamp: formatTime(el.currentTime),
        });
        if (res.ok) {
          showOsd('Screenshot saved to Pictures/Sapira');
        } else {
          showOsd('Failed to save screenshot', true);
        }
      } else {
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `Sapira_${currentTrack.name}_${formatTime(el.currentTime).replace(/:/g, '-')}.png`;
        link.click();
        showOsd('Screenshot downloaded');
      }
    } catch {
      showOsd('Failed to capture frame', true);
    }
  }, [isVideoMode, currentTrack, showOsd]);

  const handleToggleSubtitles = useCallback(() => {
    if (subtitleCues.length === 0) {
      handleLoadSubtitle();
      return;
    }
    setSubtitlesEnabled((prev) => {
      const next = !prev;
      showOsd(next ? 'Subtitles On' : 'Subtitles Off');
      return next;
    });
  }, [subtitleCues.length, handleLoadSubtitle, showOsd]);

  const handleSubtitleOffsetStep = useCallback(
    (delta: number) => {
      setSubtitleOffset((prev) => {
        const next = Math.round((prev + delta) * 10) / 10;
        showOsd(`Sub sync: ${next >= 0 ? '+' : ''}${next.toFixed(1)}s`);
        return next;
      });
    },
    [showOsd]
  );

  const recordQueueSnapshot = useCallback((snapshot: MediaTrack[]) => {
    setQueueUndoStack((prev) => [...prev.slice(-11), snapshot]);
    setQueueRedoStack([]);
  }, []);

  const handleUndoQueue = useCallback(() => {
    setQueueUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setQueue((curr) => {
        setQueueRedoStack((r) => [...r.slice(-11), curr]);
        return target;
      });
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedoQueue = useCallback(() => {
    setQueueRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setQueue((curr) => {
        setQueueUndoStack((u) => [...u.slice(-11), curr]);
        return target;
      });
      return prev.slice(0, -1);
    });
  }, []);

  const handlePlayNextInQueue = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= queue.length || idx === currentIndex) return;
      recordQueueSnapshot(queue);
      const targetPos = currentIndex < 0 ? 0 : idx < currentIndex ? currentIndex : currentIndex + 1;
      setQueue((prev) => {
        const next = [...prev];
        const [item] = next.splice(idx, 1);
        const insertAt = currentIndex < 0 ? 0 : idx < currentIndex ? currentIndex : currentIndex + 1;
        next.splice(insertAt, 0, item);
        return next;
      });
      if (idx < currentIndex) {
        setCurrentIndex((c) => Math.max(0, c - 1));
      }
      showOsd(`Up next: ${queue[idx].name}`);
      void targetPos;
    },
    [queue, currentIndex, recordQueueSnapshot, showOsd]
  );

  const handleExportQueueM3U = useCallback(async () => {
    const tracks = queue.filter((track) => track.remoteSource !== 'jamendo');
    if (!tracks.length) {
      if (queue.length) showOsd('Jamendo tracks are available in the session queue only', true);
      return;
    }
    const message = tracks.length === queue.length
      ? 'Exported queue to .m3u'
      : 'Exported queue to .m3u without Jamendo tracks';
    if (window.sapira) {
      const res = await window.sapira.exportM3u({
        name: 'Sapira-Queue',
        paths: tracks.map((t) => t.sourceUrl || t.path),
      });
      if (res.ok) showOsd(message);
      return;
    }
    const content = serializeM3U(tracks.map((t) => ({ path: t.sourceUrl || t.path, name: t.name })));
    const blob = new Blob([content], { type: 'audio/x-mpegurl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sapira-queue.m3u';
    a.click();
    showOsd(message);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, [queue, showOsd]);

  const handleImportQueueM3U = useCallback(async () => {
    if (window.sapira) {
      const res = await window.sapira.importM3u();
      if (res && res.items.length > 0) {
        recordQueueSnapshot(queue);
        const tracks = res.items.map(createTrackFromScanned);
        setQueue((prev) => [...prev, ...tracks]);
        if (currentIndex === -1) setCurrentIndex(queue.length);
        showOsd(`Imported ${tracks.length} tracks from .m3u`);
      }
      return;
    }
    m3uInputRef.current?.click();
  }, [queue, currentIndex, recordQueueSnapshot, showOsd]);

  const handleAddBookmarkQuick = useCallback(
    (label?: string) => {
      if (!currentTrack || duration <= 0) return;
      const key = currentTrack.sourceUrl || currentTrack.path;
      setBookmarksMap((prev) => addBookmarkForTrack(prev, key, currentTrack.name, currentTime, label));
      showOsd(`★ Bookmark ${formatTime(currentTime)}`);
    },
    [currentTrack, currentTime, duration, showOsd]
  );

  const handleJumpWithUndo = useCallback(
    (targetSec: number) => {
      if (currentTrack && Math.abs(targetSec - currentTime) > 2) {
        setJumpBack({ time: currentTime, trackId: currentTrack.id });
        if (jumpBackTimerRef.current) window.clearTimeout(jumpBackTimerRef.current);
        jumpBackTimerRef.current = window.setTimeout(() => setJumpBack(null), 8000);
      }
      handleSeek(targetSec);
    },
    [currentTrack, currentTime, handleSeek]
  );

  const handleRemoveTrack = useCallback((idx: number) => {
    setQueue((prev) => {
      recordQueueSnapshot(prev);
      const target = prev[idx];
      if (target?.isObjectUrl) URL.revokeObjectURL(target.url);
      const next = prev.filter((_, i) => i !== idx);
      setCurrentIndex((curr) => {
        if (next.length === 0) return -1;
        if (idx < curr) return curr - 1;
        if (idx === curr) return Math.min(curr, next.length - 1);
        return curr;
      });
      return next;
    });
  }, []);

  const handleClearQueue = useCallback(() => {
    setQueue((prev) => {
      prev.forEach((t) => {
        if (t.isObjectUrl) URL.revokeObjectURL(t.url);
      });
      return [];
    });
    setCurrentIndex(-1);
  }, []);

  const handleMoveTrack = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      recordQueueSnapshot(prev);
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    setCurrentIndex((curr) => {
      if (curr === fromIndex) return toIndex;
      if (fromIndex < curr && toIndex >= curr) return curr - 1;
      if (fromIndex > curr && toIndex <= curr) return curr + 1;
      return curr;
    });
  }, []);

  // Persist playlists automatically
  useEffect(() => {
    savePlaylists(playlists);
  }, [playlists]);

  const handleCreatePlaylist = useCallback(
    (name: string, fromQueue = false): string => {
      const id = makePlaylistId();
      const tracks: StoredTrackRef[] = fromQueue
        ? queue.filter((track) => track.remoteSource !== 'jamendo').map(trackToStoredRef)
        : [];
      const created: SavedPlaylist = {
        id,
        name,
        createdAt: Date.now(),
        tracks,
      };
      setPlaylists((prev) => [created, ...prev]);
      showOsd(fromQueue && tracks.length < queue.length
        ? `Playlist "${name}" created without Jamendo tracks`
        : `Playlist "${name}" created`);
      return id;
    },
    [queue, showOsd]
  );

  const handleDeletePlaylist = useCallback(
    (id: string) => {
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
      showOsd('Playlist deleted');
    },
    [showOsd]
  );

  const handleAddFilesToPlaylist = useCallback(
    async (playlistId: string) => {
      if (!window.sapira) {
        showOsd('Desktop file picker required for persistent playlists', true);
        return;
      }
      const items = await window.sapira.openFiles();
      if (items.length === 0) return;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const existingPaths = new Set(pl.tracks.map((t) => t.path));
          const uniqueNew = items.filter((item) => !existingPaths.has(item.path));
          return { ...pl, tracks: [...pl.tracks, ...uniqueNew] };
        })
      );
      showOsd(`Added ${items.length} ${items.length === 1 ? 'item' : 'items'} to playlist`);
    },
    [showOsd]
  );

  const handleAddFolderToPlaylist = useCallback(
    async (playlistId: string) => {
      if (!window.sapira) {
        showOsd('Desktop folder picker required for persistent playlists', true);
        return;
      }
      const folder = await window.sapira.openFolder();
      if (!folder) return;
      const { items } = folder;
      if (items.length === 0) {
        showOsd('No supported media found in folder');
        return;
      }
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const existingPaths = new Set(pl.tracks.map((t) => t.path));
          const uniqueNew = items.filter((item) => !existingPaths.has(item.path));
          return { ...pl, tracks: [...pl.tracks, ...uniqueNew] };
        })
      );
      showOsd(`Added ${items.length} ${items.length === 1 ? 'item' : 'items'} to playlist`);
    },
    [showOsd]
  );

  const handleRemoveTrackFromPlaylist = useCallback((playlistId: string, trackIndex: number) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        return { ...pl, tracks: pl.tracks.filter((_, idx) => idx !== trackIndex) };
      })
    );
  }, []);

  const storedRefToTrack = useCallback((ref: StoredTrackRef): MediaTrack => {
    if (/^https?:\/\//i.test(ref.path)) {
      const streamTrack = createTrackFromStreamUrl(ref.sourceUrl || ref.path, ref.name, ref.kind, {
        sourceUrl: ref.sourceUrl || (isExternalPlatformUrl(ref.path) ? ref.path : undefined),
        artist: ref.artist,
        coverUrl: ref.coverUrl,
      });
      if (streamTrack) return streamTrack;
    }
    return createTrackFromScanned(ref);
  }, []);

  const handlePlayPlaylist = useCallback(
    (playlistId: string, startIndex = 0) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target || target.tracks.length === 0) return;
      const tracks = target.tracks.map(storedRefToTrack);
      setQueue((prev) => {
        prev.forEach((t) => {
          if (t.isObjectUrl) URL.revokeObjectURL(t.url);
        });
        return tracks;
      });
      setCurrentIndex(Math.max(0, Math.min(tracks.length - 1, startIndex)));
      showOsd(`Playing "${target.name}"`);
    },
    [playlists, showOsd, storedRefToTrack]
  );

  const handleAppendPlaylistToQueue = useCallback(
    (playlistId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target || target.tracks.length === 0) return;
      const tracks = target.tracks.map(storedRefToTrack);
      appendTracks(tracks);
      showOsd(`Queued "${target.name}" (${tracks.length})`);
    },
    [playlists, appendTracks, showOsd, storedRefToTrack]
  );

  const handleExportPlaylist = useCallback(
    async (playlistId: string) => {
      if (!window.sapira) return;
      const target = playlists.find((p) => p.id === playlistId);
      if (!target || target.tracks.length === 0) return;
      const res = await window.sapira.exportM3u({
        name: target.name,
        paths: target.tracks.map((t) => t.path),
      });
      if (res.ok) showOsd(`Exported "${target.name}.m3u"`);
    },
    [playlists, showOsd]
  );

  const handleImportPlaylist = useCallback(async () => {
    if (!window.sapira) return;
    const res = await window.sapira.importM3u();
    if (!res || res.items.length === 0) {
      if (res) showOsd('No playable local files found in .m3u', true);
      return;
    }
    const created: SavedPlaylist = {
      id: makePlaylistId(),
      name: res.name,
      createdAt: Date.now(),
      tracks: res.items,
    };
    setPlaylists((prev) => [created, ...prev]);
    showOsd(`Imported "${res.name}" (${res.items.length})`);
  }, [showOsd]);

  const handlePlayLibraryMedia = useCallback(
    (record: LibraryRecord) => {
      if (record.kind === 'pdf') return;
      const existingIdx = queue.findIndex((t) => !t.isRemote && t.path === record.path);
      if (existingIdx >= 0) {
        setCurrentIndex(existingIdx);
      } else {
        const track = createTrackFromScanned({
          path: record.path,
          name: record.name,
          ext: record.ext,
          kind: record.kind,
          size: record.size,
        });
        const nextIndex = queue.length;
        setQueue((prev) => [...prev, track]);
        setCurrentIndex(nextIndex);
      }
      void markLibraryPlayed(record.key);
    },
    [queue]
  );

  const handlePlayNextLibraryMedia = useCallback(
    (record: LibraryRecord): (() => void) | null => {
      if (record.kind === 'pdf') return null;
      const prevQueue = queue.slice();
      const prevIndex = currentIndex;
      const track = createTrackFromScanned({
        path: record.path,
        name: record.name,
        ext: record.ext,
        kind: record.kind,
        size: record.size,
      });
      const existingIdx = prevQueue.findIndex((t) => !t.isRemote && t.path === record.path);
      if (existingIdx === prevIndex && prevIndex >= 0) return null;

      let nextQueue = prevQueue.slice();
      let nextCurrentIndex = prevIndex;
      if (existingIdx >= 0) {
        const [moved] = nextQueue.splice(existingIdx, 1);
        if (existingIdx < nextCurrentIndex) nextCurrentIndex -= 1;
        const insertAt = nextCurrentIndex >= 0 ? nextCurrentIndex + 1 : 0;
        nextQueue.splice(insertAt, 0, moved);
      } else {
        const insertAt = nextCurrentIndex >= 0 ? nextCurrentIndex + 1 : 0;
        nextQueue.splice(insertAt, 0, track);
        if (nextCurrentIndex < 0) nextCurrentIndex = 0;
      }
      setQueue(nextQueue);
      setCurrentIndex(nextCurrentIndex);
      return () => {
        setQueue(prevQueue);
        setCurrentIndex(prevIndex);
      };
    },
    [currentIndex, queue]
  );

  const handleQueueLaterLibraryMedia = useCallback(
    (record: LibraryRecord): (() => void) | null => {
      if (record.kind === 'pdf') return null;
      const prevQueue = queue.slice();
      const prevIndex = currentIndex;
      const existingIdx = prevQueue.findIndex((t) => !t.isRemote && t.path === record.path);
      if (existingIdx >= 0 && existingIdx === prevQueue.length - 1) return null;
      const track =
        existingIdx >= 0
          ? prevQueue[existingIdx]
          : createTrackFromScanned({
              path: record.path,
              name: record.name,
              ext: record.ext,
              kind: record.kind,
              size: record.size,
            });
      let nextQueue = prevQueue.slice();
      let nextCurrentIndex = prevIndex;
      if (existingIdx >= 0) {
        if (existingIdx === prevIndex) return null;
        nextQueue.splice(existingIdx, 1);
        if (existingIdx < nextCurrentIndex) nextCurrentIndex -= 1;
      }
      nextQueue.push(track);
      if (nextCurrentIndex < 0) nextCurrentIndex = 0;
      setQueue(nextQueue);
      setCurrentIndex(nextCurrentIndex);
      return () => {
        setQueue(prevQueue);
        setCurrentIndex(prevIndex);
      };
    },
    [currentIndex, queue]
  );

  const handleOpenLibraryPdf = useCallback(async (record: LibraryRecord): Promise<boolean> => {
    if (!window.sapira?.readApprovedPdf) return false;
    const loaded = await window.sapira.readApprovedPdf(record.path);
    if (!loaded) return false;
    setPdfSource({
      name: loaded.name,
      key: loaded.path,
      data: loaded.data,
    });
    setPdfOpen(true);
    return true;
  }, []);

  const handlePlayPodcastEpisode = useCallback(
    (show: PodcastShow, episode: PodcastEpisode) => {
      handleOpenStreamSubmit({
        url: episode.audioUrl,
        title: episode.title,
        kind: 'audio',
        artist: show.author || show.title,
        showTitle: show.title,
        description: episode.description || show.description || undefined,
        publishedAt: episode.timestamp || undefined,
        coverUrl: episode.artworkUrl || show.artworkUrl || undefined,
        duration: episode.durationSec > 0 ? episode.durationSec : undefined,
        source: 'podcast',
      });
      recordStoriesHistory({
        id: episode.id,
        kind: 'podcast',
        title: episode.title,
        subtitle: show.title || show.author || 'Podcast',
        bookOrShowTitle: show.title,
        audioUrl: episode.audioUrl,
        coverUrl: episode.artworkUrl || show.artworkUrl || undefined,
        durationSec: episode.durationSec > 0 ? episode.durationSec : undefined,
        positionSec: 0,
        feedUrl: show.feedUrl,
      });
    },
    [handleOpenStreamSubmit]
  );

  const handleQueuePodcastEpisode = useCallback(
    (show: PodcastShow, episode: PodcastEpisode) => {
      const track = buildStreamTrack({
        url: episode.audioUrl,
        title: episode.title,
        kind: 'audio',
        artist: show.author || show.title,
        showTitle: show.title,
        description: episode.description || show.description || undefined,
        publishedAt: episode.timestamp || undefined,
        coverUrl: episode.artworkUrl || show.artworkUrl || undefined,
        duration: episode.durationSec > 0 ? episode.durationSec : undefined,
        source: 'podcast',
      });
      if (!track) return;
      appendTracks([track]);
      showOsd(`Queued "${episode.title}"`);
    },
    [appendTracks, buildStreamTrack, showOsd]
  );

  const handleTogglePlugin = useCallback((pluginId: string) => {
    setEnabledPlugins((prev) => {
      const next = { ...prev, [pluginId]: !(prev[pluginId] === true) };
      saveEnabledPluginMap(next);
      return next;
    });
  }, []);

  const handleChangeSeasonsSettings = useCallback((next: SeasonsSettings) => {
    setSeasonsSettings(next);
    saveSeasonsSettings(next);
  }, []);

  const handleChangeSessionsStore = useCallback((next: SessionsStoreData) => {
    setSessionsStore(next);
    saveSessionsStore(next);
  }, []);

  const captureSessionSnapshot = useCallback((): SessionSnapshot => {
    const isLive = Boolean(currentTrack?.isRemote && (!Number.isFinite(duration) || duration <= 0));
    return {
      queue: queue.map((track) => trackToSessionItem(track)),
      currentIndex: currentIndex >= 0 && currentIndex < queue.length ? currentIndex : null,
      positionSeconds: isLive ? 0 : currentTime,
      speed: playbackRate,
      shuffle,
      repeat: repeatMode,
      sceneId: settings.resonanceArtwork,
    };
  }, [queue, currentIndex, currentTrack?.isRemote, duration, currentTime, playbackRate, shuffle, repeatMode, settings.resonanceArtwork]);

  const restoreSessionPaused = useCallback(
    (session: SavedSession): { ok: boolean; missingCount: number; message: string } => {
      const VALID_ARTWORKS = new Set<ResonanceSceneId>([
        'signature',
        'analog-vu',
        'studio-master',
        'vinyl',
        'master-reel',
        'resonance',
        'spectral-core',
      ]);
      const snap = session.snapshot;
      const restoredTracks: MediaTrack[] = [];
      let missingCount = 0;
      const stamp = Date.now();
      snap.queue.forEach((item, idx) => {
        const hasLocal = Boolean(item.path && item.source === 'local');
        const hasRemote = Boolean(item.source !== 'local' && item.publicUrl && /^https?:\/\//i.test(item.publicUrl));
        if (!hasLocal && !hasRemote) {
          missingCount += 1;
          return;
        }
        const pathOrUrl = hasRemote ? item.publicUrl! : item.path!;
        const url = hasRemote
          ? item.publicUrl!
          : window.sapira
            ? `sapira-file://local${encodeURI(item.path!.startsWith('/') ? item.path! : `/${item.path!}`)}`
            : item.path!;
        const ext = item.ext || (pathOrUrl.split('.').pop()?.toUpperCase() || 'AUDIO');
        restoredTracks.push({
          id: `session-${stamp}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          name: item.name,
          path: pathOrUrl,
          url,
          ext,
          kind: item.kind,
          size: 0,
          isRemote: hasRemote,
          remoteSource: item.source !== 'local' && item.source !== 'radio' ? item.source : undefined,
          remoteArtist: item.remoteArtist,
          remoteCountry: item.remoteCountry,
          isHls: hasRemote && /\.m3u8(\?|$)/i.test(pathOrUrl),
        });
      });

      if (restoredTracks.length === 0) {
        return {
          ok: false,
          missingCount,
          message:
            settings.language === 'en'
              ? 'No restorable items found in this session.'
              : settings.language === 'it'
                ? 'Nessun elemento ripristinabile trovato in questa sessione.'
                : 'Nu există elemente restaurabile în această sesiune.',
        };
      }

      const rawIdx = snap.currentIndex ?? 0;
      const safeIdx = Math.max(0, Math.min(rawIdx, restoredTracks.length - 1));
      const targetTrack = restoredTracks[safeIdx];
      pendingPausedRestoreRef.current = {
        trackId: targetTrack.id,
        positionSeconds: snap.positionSeconds > 0 ? snap.positionSeconds : 0,
      };

      const el = mediaRef.current;
      if (el) {
        try {
          el.pause();
        } catch {
          // ignore
        }
      }
      setIsPlaying(false);
      recordQueueSnapshot(queue);
      setQueue(restoredTracks);
      setCurrentIndex(safeIdx);
      setPlaybackRate(Math.max(0.25, Math.min(4, snap.speed || 1)));
      setShuffle(Boolean(snap.shuffle));
      setRepeatMode(snap.repeat);
      if (snap.sceneId && VALID_ARTWORKS.has(snap.sceneId)) {
        handleSettingChange('resonanceArtwork', snap.sceneId);
      }

      const msg =
        missingCount > 0
          ? settings.language === 'en'
            ? `Session "${session.title}" restored (paused, ${missingCount} unavailable skipped).`
            : settings.language === 'it'
              ? `Sessione "${session.title}" ripristinata (in pausa, ${missingCount} non disponibili saltati).`
              : `Sesiunea „${session.title}” restaurată (în pauză, ${missingCount} indisponibile omise).`
          : settings.language === 'en'
            ? `Session "${session.title}" restored (paused).`
            : settings.language === 'it'
              ? `Sessione "${session.title}" ripristinata (in pausa).`
              : `Sesiunea „${session.title}” restaurată (în pauză).`;
      showOsd(msg);
      return { ok: true, missingCount, message: msg };
    },
    [queue, recordQueueSnapshot, settings.language, showOsd, handleSettingChange]
  );

  // Opt-in throttled autosave for Sapira Sessions (zero timers when disabled)
  useEffect(() => {
    if (enabledPlugins[EXT_ID_SESSIONS] !== true) return;
    if (!sessionsStore.autosave.enabled) return;
    if (queue.length === 0) return;
    const intervalMs = Math.max(15, sessionsStore.autosave.intervalSeconds) * 1000;
    const timer = window.setTimeout(() => {
      const snap = captureSessionSnapshot();
      const auto = createSavedSession('Autosave', snap, 'autosave');
      setSessionsStore((prev) => {
        const next: SessionsStoreData = { ...prev, autoSession: auto };
        saveSessionsStore(next);
        return next;
      });
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [
    enabledPlugins,
    sessionsStore.autosave.enabled,
    sessionsStore.autosave.intervalSeconds,
    queue.length,
    currentIndex,
    playbackRate,
    shuffle,
    repeatMode,
    settings.resonanceArtwork,
    captureSessionSnapshot,
  ]);

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>('.sapira-shell');
    if (!shell) return;
    const managedVars = [
      '--bg',
      '--surface-1',
      '--surface-2',
      '--surface-3',
      '--accent',
      '--accent-rgb',
      '--accent-2',
      '--accent-2-rgb',
      '--art',
      '--wash',
    ];
    const isPureMode = settings.interfaceMode === 'pure';
    const solarisOn = !isPureMode && enabledPlugins[PLUGIN_ID_SOLARIS_THEME] === true;
    const activeVars = isPureMode ? null : (solarisOn ? SOLARIS_AURORA_THEME_VARS : activeUserThemeVars);
    for (const cssVar of managedVars) {
      const val = activeVars?.[cssVar];
      if (val) shell.style.setProperty(cssVar, val);
      else shell.style.removeProperty(cssVar);
    }
    if (enabledPlugins[PLUGIN_ID_CONSOLE_DOCK] === true) {
      shell.dataset.pluginConsoleDock = 'true';
    } else {
      delete shell.dataset.pluginConsoleDock;
    }
    if (enabledPlugins[PLUGIN_ID_PRISMATIC_DOCK] === true) {
      const pal =
        PRISMATIC_DOCK_PALETTES.find((p) => p.id === prismaticDockConfig.paletteId) ||
        PRISMATIC_DOCK_PALETTES[0];
      shell.dataset.pluginPrismaticStyle = prismaticDockConfig.style;
      shell.style.setProperty('--dock-c1', pal.c1);
      shell.style.setProperty('--dock-c2', pal.c2);
      shell.style.setProperty('--dock-rgb', pal.rgb);
    } else {
      delete shell.dataset.pluginPrismaticStyle;
      shell.style.removeProperty('--dock-c1');
      shell.style.removeProperty('--dock-c2');
      shell.style.removeProperty('--dock-rgb');
    }
  }, [enabledPlugins, activeUserThemeVars, prismaticDockConfig, settings.interfaceMode]);

  useEffect(() => {
    if (enabledPlugins[PLUGIN_ID_UI_SFX] !== true) return;
    return installUiSfxRuntime();
  }, [enabledPlugins]);

  const handlePlayLibriVoxChapter = useCallback(
    (
      book: LibriVoxBook,
      chapter: PodcastEpisode,
      allChapters?: PodcastEpisode[],
      chapterIndex?: number
    ) => {
      const list = allChapters && allChapters.length > 0 ? allChapters : [chapter];
      const startIdx =
        typeof chapterIndex === 'number' && chapterIndex >= 0 && chapterIndex < list.length
          ? chapterIndex
          : Math.max(0, list.findIndex((c) => c.audioUrl === chapter.audioUrl));
      const allHaveDur = list.length > 0 && list.every((c) => Number.isFinite(c.durationSec) && c.durationSec > 0);
      const totalBookDur = allHaveDur ? list.reduce((sum, c) => sum + c.durationSec, 0) : undefined;

      // Queue selected chapter + remaining chapters in order for seamless auto-advance
      const tracksToQueue = list
        .slice(startIdx)
        .map((ch, offset) =>
          buildStreamTrack({
            url: ch.audioUrl,
            title: ch.title,
            kind: 'audio',
            artist: book.author,
            showTitle: book.title,
            description: book.description || undefined,
            coverUrl: book.coverUrl || undefined,
            duration: ch.durationSec > 0 ? ch.durationSec : undefined,
            source: 'audiobook',
            bookId: book.id,
            chapterIndex: startIdx + offset,
            chapterCount: list.length,
            bookTotalDurationSec: totalBookDur,
          })
        )
        .filter((t): t is MediaTrack => Boolean(t));

      if (tracksToQueue.length === 0) return;

      setQueue((prev) => {
        const next = [...prev, ...tracksToQueue];
        setCurrentIndex(prev.length);
        return next;
      });
      showOsd(`${book.title} · ${chapter.title}`);

      recordStoriesHistory({
        id: `${book.id}:${chapter.id}`,
        kind: 'audiobook',
        title: chapter.title,
        subtitle: `${book.title} · ${book.author}`,
        bookOrShowTitle: book.title,
        audioUrl: chapter.audioUrl,
        coverUrl: book.coverUrl || undefined,
        durationSec: chapter.durationSec > 0 ? chapter.durationSec : undefined,
        positionSec: 0,
        bookId: book.id,
        chapterIndex: startIdx,
        chapterCount: list.length,
      });
    },
    [buildStreamTrack, showOsd]
  );

  const handleQueueLibriVoxChapter = useCallback(
    (book: LibriVoxBook, chapter: PodcastEpisode) => {
      const track = buildStreamTrack({
        url: chapter.audioUrl,
        title: chapter.title,
        kind: 'audio',
        artist: book.author,
        showTitle: book.title,
        description: book.description || undefined,
        coverUrl: book.coverUrl || undefined,
        duration: chapter.durationSec > 0 ? chapter.durationSec : undefined,
        source: 'audiobook',
        bookId: book.id,
      });
      if (!track) return;
      appendTracks([track]);
      showOsd(`Queued "${chapter.title}"`);
    },
    [appendTracks, buildStreamTrack, showOsd]
  );

  const handleResumeStoriesHistory = useCallback(
    (entry: StoriesHistoryEntry) => {
      handleOpenStreamSubmit({
        url: entry.audioUrl,
        title: entry.title,
        kind: 'audio',
        artist: entry.subtitle,
        showTitle: entry.bookOrShowTitle,
        coverUrl: entry.coverUrl,
        duration: entry.durationSec,
        source: entry.kind,
        bookId: entry.bookId,
        chapterIndex: entry.chapterIndex,
        chapterCount: entry.chapterCount,
      });
    },
    [handleOpenStreamSubmit]
  );

  // Persist real audiobook chapter progress & Stories history while playing
  useEffect(() => {
    if (!currentTrack || !isPlaying) return;
    if (currentTrack.remoteSource !== 'podcast' && currentTrack.remoteSource !== 'audiobook') return;
    if (currentTime < 2) return;
    const bucket = Math.floor(currentTime / 5);
    if (bucket <= 0) return;

    recordStoriesHistory({
      id: currentTrack.id,
      kind: currentTrack.remoteSource,
      title: currentTrack.name,
      subtitle: currentTrack.remoteShowTitle || currentTrack.remoteArtist || '',
      bookOrShowTitle: currentTrack.remoteShowTitle,
      audioUrl: currentTrack.url,
      coverUrl: currentTrack.remoteCoverUrl,
      durationSec: duration > 0 ? duration : currentTrack.remoteDuration,
      positionSec: currentTime,
      bookId: currentTrack.remoteBookId,
      chapterIndex: currentTrack.remoteChapterIndex,
      chapterCount: currentTrack.remoteChapterCount,
    });

    if (currentTrack.remoteSource === 'audiobook' && currentTrack.remoteBookId) {
      updateAudiobookChapterProgress({
        bookId: currentTrack.remoteBookId,
        title: currentTrack.remoteShowTitle || currentTrack.name,
        author: currentTrack.remoteArtist || '',
        coverUrl: currentTrack.remoteCoverUrl,
        totalChapters: currentTrack.remoteChapterCount || 1,
        chapterUrl: currentTrack.url,
        chapterIndex: currentTrack.remoteChapterIndex ?? 0,
        positionSec: currentTime,
        durationSec: duration > 0 ? duration : (currentTrack.remoteDuration ?? 0),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, isPlaying, Math.floor(currentTime / 5)]);

  useEffect(() => {
    if (isPlaying && currentTrack && !currentTrack.isRemote && currentTrack.path) {
      void markLibraryPlayed(currentTrack.path);
    }
  }, [currentTrack, isPlaying]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog.image-editor[open], dialog.app-update-dialog[open]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenFiles();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setStreamModalOpen(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        if (currentTrack) {
          e.preventDefault();
          setMediaInfoOpen((v) => !v);
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((v) => !v);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'F10') {
        e.preventDefault();
        setBigScreenMode(true);
        setBigScreenHubOpen((prev) => !prev);
        return;
      }
      if (document.querySelector('dialog.local-editor[open]') || pdfOpen || pptxOpen || epubOpen || voiceMemoOpen || videoRecorderOpen || youTubeStreamOpen || bigScreenHubOpen || codecLibraryOpen) return;

      if (currentTrack?.kind === 'image' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        if (e.key === 'ArrowLeft' && currentIndex > 0) setCurrentIndex(currentIndex - 1);
        if (e.key === 'ArrowRight' && currentIndex < queue.length - 1) setCurrentIndex(currentIndex + 1);
        return;
      }

      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlay();
          bumpHud();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          handleSeekRelative(-settings.seekStepSeconds);
          bumpHud();
          break;
        case 'ArrowRight':
          e.preventDefault();
          handleSeekRelative(settings.seekStepSeconds);
          bumpHud();
          break;
        case 'j':
        case 'J':
          e.preventDefault();
          handleSeekRelative(-10);
          bumpHud();
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          handleSeekRelative(10);
          bumpHud();
          break;
        case 'ArrowUp':
          e.preventDefault();
          handleVolumeChange(volume + 0.05);
          bumpHud();
          break;
        case 'ArrowDown':
          e.preventDefault();
          handleVolumeChange(volume - 0.05);
          bumpHud();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          handleToggleMute();
          bumpHud();
          break;
        case '[':
          e.preventDefault();
          stepPlaybackRate(-1);
          bumpHud();
          break;
        case ']':
          e.preventDefault();
          stepPlaybackRate(1);
          bumpHud();
          break;
        case 'n':
        case 'N':
          e.preventDefault();
          handleNext();
          bumpHud();
          break;
        case 'p':
        case 'P':
          e.preventDefault();
          handlePrev();
          bumpHud();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          handleToggleFullscreen();
          break;
        case 't':
        case 'T':
          e.preventDefault();
          handleToggleAlwaysOnTop();
          break;
        case 'w':
        case 'W':
          if (currentTrack) {
            e.preventDefault();
            handleToggleMiniMode();
          }
          break;
        case 'e':
        case 'E':
          e.preventDefault();
          handleEqToggle();
          bumpHud();
          break;
        case 'a':
        case 'A':
          if (isVideoMode) {
            e.preventDefault();
            handleCycleAspect();
            bumpHud();
          }
          break;
        case 'd':
        case 'D':
          if (isVideoMode) {
            e.preventDefault();
            setVideoFx((prev) => {
              const next = !prev.ambilight;
              showOsd(next ? 'Ambilight Glow On' : 'Ambilight Glow Off');
              return { ...prev, ambilight: next };
            });
          }
          break;
        case 'r':
        case 'R':
          if (isVideoMode) {
            e.preventDefault();
            setVideoFx((prev) => {
              const nextRot = ((prev.rotation + 90) % 360) as 0 | 90 | 180 | 270;
              showOsd(`Rotate ${nextRot}°`);
              return { ...prev, rotation: nextRot };
            });
          }
          break;
        case '.':
          if (isVideoMode) {
            e.preventDefault();
            handleFrameStep(1);
            bumpHud();
          }
          break;
        case '/':
          if (isVideoMode) {
            e.preventDefault();
            handleFrameStep(-1);
            bumpHud();
          }
          break;
        case 'i':
        case 'I':
          if (isVideoMode) {
            e.preventDefault();
            handleTogglePip();
          }
          break;
        case 's':
        case 'S':
          if (isVideoMode) {
            e.preventDefault();
            handleScreenshot();
          }
          break;
        case 'c':
        case 'C':
          if (isVideoMode) {
            e.preventDefault();
            handleToggleSubtitles();
            bumpHud();
          }
          break;
        case 'g':
        case 'G':
          if (isVideoMode && subtitleCues.length > 0) {
            e.preventDefault();
            handleSubtitleOffsetStep(e.shiftKey ? -0.5 : -0.1);
          }
          break;
        case 'h':
        case 'H':
          if (isVideoMode && subtitleCues.length > 0) {
            e.preventDefault();
            handleSubtitleOffsetStep(e.shiftKey ? 0.5 : 0.1);
          }
          break;
        case 'b':
        case 'B':
          if (currentTrack) {
            e.preventDefault();
            handleCycleAbLoop();
            bumpHud();
          }
          break;
        case 'y':
        case 'Y':
          if (currentTrack && !isVideoMode) {
            e.preventDefault();
            setLyricsOpen((v) => !v);
          }
          break;
        case 'z':
        case 'Z':
          if (currentTrack) {
            e.preventDefault();
            const order: SleepTimerOption[] = [0, 15, 30, 60, 'eot'];
            const idx = order.indexOf(sleepTimer);
            handleSelectSleepTimer(order[(idx + 1) % order.length]);
          }
          break;
        case 'u':
        case 'U':
          e.preventDefault();
          setStreamModalOpen(true);
          break;
        case 'q':
        case 'Q':
          e.preventDefault();
          setQueueOpen((v) => !v);
          break;
        case 'o':
        case 'O':
          e.preventDefault();
          handleOpenFiles();
          break;
        case 'x':
        case 'X':
          if (currentTrack && duration > 0) {
            e.preventDefault();
            handleAddBookmarkQuick();
            bumpHud();
          }
          break;
        case ',':
          e.preventDefault();
          setSettingsOpen((v) => !v);
          break;
        case '?':
          e.preventDefault();
          setShortcutsOpen((v) => !v);
          break;
        case 'Escape':
          if (commandPaletteOpen) {
            setCommandPaletteOpen(false);
          } else if (streamModalOpen) {
            setStreamModalOpen(false);
          } else if (mediaInfoOpen) {
            setMediaInfoOpen(false);
          } else if (settingsOpen) {
            setSettingsOpen(false);
          } else if (shortcutsOpen) {
            setShortcutsOpen(false);
          } else if (queueOpen) {
            setQueueOpen(false);
          } else if (isFullscreen) {
            handleToggleFullscreen();
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    bumpHud,
    commandPaletteOpen,
    currentIndex,
    queue.length,
    currentTrack,
    handleCycleAbLoop,
    handleCycleAspect,
    handleEqToggle,
    handleFrameStep,
    handleNext,
    handleOpenFiles,
    handlePrev,
    handleScreenshot,
    handleSeekRelative,
    handleSelectSleepTimer,
    handleSubtitleOffsetStep,
    handleToggleAlwaysOnTop,
    handleToggleFullscreen,
    handleToggleMiniMode,
    handleToggleMute,
    handleTogglePip,
    handleToggleSubtitles,
    handleVolumeChange,
    isFullscreen,
    isVideoMode,
    mediaInfoOpen,
    queueOpen,
    settings.seekStepSeconds,
    settingsOpen,
    shortcutsOpen,
    showOsd,
    sleepTimer,
    stepPlaybackRate,
    streamModalOpen,
    subtitleCues.length,
    togglePlay,
    volume,
  ]);

  // Drag & drop handlers (supports media files, folders, AND .srt/.vtt subtitles)
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    // Check if any dropped file is an .epub e-book
    const epubFile = files.find((f) => /\.epub$/i.test(f.name));
    if (epubFile) {
      const buf = await epubFile.arrayBuffer().catch(() => null);
      if (buf && buf.byteLength > 0) {
        setEpubSource({
          name: epubFile.name,
          data: new Uint8Array(buf),
        });
        setEpubOpen(true);
        return;
      }
    }

    // Check if any dropped file is a .pptx presentation
    const pptxFile = files.find((f) => /\.pptx$/i.test(f.name));
    if (pptxFile) {
      const buf = await pptxFile.arrayBuffer().catch(() => null);
      if (buf && buf.byteLength > 0) {
        setPptxSource({
          name: pptxFile.name,
          data: new Uint8Array(buf),
        });
        setPptxOpen(true);
        return;
      }
    }

    // Check if any dropped file is a .pdf document
    const pdfFile = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
    if (pdfFile) {
      const buf = await pdfFile.arrayBuffer().catch(() => null);
      if (buf && buf.byteLength > 0) {
        setPdfSource({
          name: pdfFile.name,
          key: `${pdfFile.name}:${pdfFile.size}`,
          data: new Uint8Array(buf),
        });
        setPdfOpen(true);
      }
      if (files.length === 1) return;
    }

    // Check if any dropped file is .lrc lyrics
    const lrcFile = files.find((f) => /\.lrc$/i.test(f.name));
    if (lrcFile) {
      const content = await lrcFile.text().catch(() => '');
      if (content) {
        const parsed = parseLrc(content);
        if (parsed.lines.length > 0) {
          setLyricLines(parsed.lines);
          setLyricsSynced(parsed.synced);
          setLyricsSource(lrcFile.name);
          setLyricsOpen(true);
          showOsd(`Lyrics: ${lrcFile.name}`);
        }
      }
      if (files.length === 1) return;
    }

    // Check if any dropped file is a subtitle (.srt / .vtt / .ass / .ssa / .sub)
    const subFile = files.find((f) => /\.(srt|vtt|ass|ssa|sub)$/i.test(f.name));
    const nonSubFiles = files.filter((f) => !/\.(srt|vtt|ass|ssa|sub|lrc)$/i.test(f.name));

    if (subFile) {
      const text = await subFile.text().catch(() => '');
      if (text) applySubtitlePayload(subFile.name, text);
      if (nonSubFiles.length === 0) return;
    }

    if (window.sapira) {
      const scanned = await window.sapira.inspectDroppedMedia();
      const tracks = scanned.map(createTrackFromScanned);
      if (tracks.length > 0) {
        appendTracks(tracks);
        showOsd(`Added ${tracks.length} ${tracks.length === 1 ? 'file' : 'files'}`);
        return;
      }
    }

    const browserTracks = nonSubFiles
      .map(createTrackFromBrowserFile)
      .filter((t): t is MediaTrack => t !== null);
    if (browserTracks.length > 0) {
      appendTracks(browserTracks);
      showOsd(`Added ${browserTracks.length} ${browserTracks.length === 1 ? 'file' : 'files'}`);
    } else if (!subFile) {
      showOsd('Unsupported file format', true);
    }
  };

  const cycleRepeat = () => {
    setRepeatMode((prev) => {
      const next: RepeatMode = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      showOsd(`Repeat: ${next}`);
      return next;
    });
  };

  const toggleShuffle = () => {
    setShuffle((prev) => {
      const next = !prev;
      showOsd(next ? 'Shuffle On' : 'Shuffle Off');
      return next;
    });
  };

  const handleOpenCommandPalette = useCallback(() => setCommandPaletteOpen(true), []);
  const handleOpenStreamModal = useCallback(() => setStreamModalOpen(true), []);
  const handleOpenMediaInfoModal = useCallback(() => setMediaInfoOpen(true), []);
  const handleToggleQueueDrawer = useCallback(() => setQueueOpen((v) => !v), []);
  const handleToggleSettingsModal = useCallback(() => setSettingsOpen((v) => !v), []);
  const handleToggleShortcutsModal = useCallback(() => setShortcutsOpen((v) => !v), []);
  const handleCloseLyrics = useCallback(() => setLyricsOpen(false), []);

  const effectiveHudVisible = !currentTrack || !isVideoMode || hudVisible;
  const aspectClass =
    aspectMode === 'fill'
      ? 'aspect-fill'
      : aspectMode === '16:9'
        ? 'aspect-16-9'
        : aspectMode === '21:9'
          ? 'aspect-21-9'
          : '';

  const rotScale = videoFx.rotation % 180 !== 0 ? 0.72 : 1;
  const mirrorX = videoFx.mirror ? -1 : 1;
  const flipYScale = videoFlipY ? -1 : 1;
  const panX = videoFx.zoom > 1 ? videoPan.x : 0;
  const panY = videoFx.zoom > 1 ? videoPan.y : 0;
  const videoStyle = isVideoMode
    ? {
        filter: `brightness(${videoFx.brightness}%) contrast(${videoFx.contrast}%) saturate(${videoFx.saturation}%)`,
        transform: `translate(${panX}px, ${panY}px) rotate(${videoFx.rotation}deg) scale(${(videoFx.zoom * rotScale * mirrorX).toFixed(3)}, ${(videoFx.zoom * rotScale * flipYScale).toFixed(3)})`,
        cursor: !effectiveHudVisible ? 'none' : videoFx.zoom > 1 ? 'grab' : undefined,
      }
    : undefined;

  const isQueueDocked = Boolean(
    settings.queuePinned && !isVideoMode && !miniMode && !isFullscreen
  );

  return (
    <div
      ref={shellRef}
      className={[
        'sapira-shell',
        !effectiveHudVisible ? 'cursor-hidden' : '',
        isFullscreen && isVideoMode && !effectiveHudVisible ? 'fullscreen-clean' : '',
        isQueueDocked ? 'has-pinned-queue' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-theme={settings.theme}
      data-interface={settings.interfaceMode}
      data-typography={settings.typography}
      data-big-screen={bigScreenMode ? 'true' : undefined}
      onMouseMove={bumpHud}
      onPointerDown={bumpHud}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
          // Let Electron's native Cut / Copy / Paste / Select All menu handle inputs
          return;
        }
        e.preventDefault();
        bumpHud();
        setContextMenuPos({ x: e.clientX, y: e.clientY });
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="grain-overlay" aria-hidden="true" />
      <SapiraSeasonsOverlay
        enabled={enabledPlugins[EXT_ID_SEASONS] === true}
        settings={seasonsSettings}
        interfaceMode={settings.interfaceMode}
        surface={
          (!currentTrack
            ? 'home'
            : isVideoMode || currentTrack.kind === 'image'
              ? 'other'
              : currentTrack.remoteSource === 'podcast'
                ? 'podcast'
                : currentTrack.remoteSource === 'audiobook'
                  ? 'audiobook'
                  : currentTrack.remoteSource === 'jamendo'
                  ? 'indie'
                  : currentTrack.isRemote
                    ? 'radio'
                    : 'music') as SeasonSurface
        }
        fullscreen={isFullscreen}
        bigScreen={bigScreenMode || bigScreenHubOpen}
        zen={miniMode}
        modalOpen={Boolean(
          hasBlockingOverlay ||
            podcastOpen ||
            audiobooksOpen ||
            cinemaCatalogOpen ||
            pdfOpen ||
            pptxOpen ||
            epubOpen ||
            voiceMemoOpen ||
            videoRecorderOpen ||
            youTubeStreamOpen ||
            bigScreenHubOpen
        )}
      />
      <input
        ref={m3uInputRef}
        type="file"
        accept=".m3u,.m3u8"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const entries = parseM3U(await f.text());
          const streamTracks = entries
            .filter((x) => /^https?:\/\//i.test(x.path))
            .map((x) => createTrackFromStreamUrl(x.path, x.title))
            .filter((x): x is MediaTrack => Boolean(x));
          if (streamTracks.length > 0) {
            recordQueueSnapshot(queue);
            setQueue((prev) => [...prev, ...streamTracks]);
            if (currentIndex === -1) setCurrentIndex(queue.length);
            showOsd(`Imported ${streamTracks.length} streams from .m3u`);
          }
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={`video/*,audio/*,${imageExtensions.map((ext) => `.${ext}`).join(',')}`}
        style={{ display: 'none' }}
        onChange={handleBrowserFileInput}
      />
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt,.ass,.ssa,.sub"
        style={{ display: 'none' }}
        onChange={handleBrowserSubtitleInput}
      />

      <input
        ref={lrcInputRef}
        type="file"
        accept=".lrc,.txt"
        style={{ display: 'none' }}
        onChange={handleBrowserLrcInput}
      />

      <input
        ref={epubInputRef}
        type="file"
        accept=".epub,application/epub+zip"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const buf = await f.arrayBuffer().catch(() => null);
          if (buf && buf.byteLength > 0) {
            setEpubSource({
              name: f.name,
              data: new Uint8Array(buf),
            });
            setEpubOpen(true);
          }
        }}
      />

      <input
        ref={pptxInputRef}
        type="file"
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const buf = await f.arrayBuffer().catch(() => null);
          if (buf && buf.byteLength > 0) {
            setPptxSource({
              name: f.name,
              data: new Uint8Array(buf),
            });
            setPptxOpen(true);
          }
        }}
      />

      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const buf = await f.arrayBuffer().catch(() => null);
          if (buf && buf.byteLength > 0) {
            setPdfSource({
              name: f.name,
              key: `${f.name}:${f.size}`,
              data: new Uint8Array(buf),
            });
            setPdfOpen(true);
          }
        }}
      />

      {!miniMode && (
        <TitleBar
          currentTrack={currentTrack}
          displayTitle={audioMeta.title || currentTrack?.name || null}
          isPlaying={isPlaying}
          isVideoMode={isVideoMode}
          isTranscoding={isTranscoding}
          alwaysOnTop={alwaysOnTop}
          libraryOpen={libraryOpen}
          queueCount={queue.length}
          queueOpen={queueOpen}
          queuePinned={isQueueDocked}
          settingsOpen={settingsOpen}
          isFullscreen={isFullscreen}
          hudVisible={effectiveHudVisible}
          language={settings.language}
          theme={settings.theme}
          interfaceMode={settings.interfaceMode}
          onToggleInterfaceMode={() =>
            handleSettingChange('interfaceMode', settings.interfaceMode === 'pure' ? 'classic' : 'pure')
          }
          onSwitchSourceMode={handleSwitchSourceMode}
          onOpenPodcast={() => openStories()}
          isPodcastActive={
            podcastOpen ||
            currentTrack?.remoteSource === 'podcast' ||
            currentTrack?.remoteSource === 'audiobook'
          }
          onOpenCinemaCatalog={() => setCinemaCatalogOpen(true)}
          onOpenWork={() => setWorkOpen(true)}
          workOpen={workOpen}
          onOpenCommandPalette={handleOpenCommandPalette}
          onOpenFiles={handleOpenFiles}
          onOpenFolder={handleOpenFolder}
          onOpenLibrary={() => setLibraryOpen(true)}
          onOpenStream={handleOpenStreamModal}
          onOpenMediaInfo={handleOpenMediaInfoModal}
          onOpenLocalEditor={() => {
            if (currentTrack && canEditLocalTrack(currentTrack) && mediaRef.current) {
              void openLocalEditor(currentTrack, settings.language, abLoop, mediaRef.current);
              return;
            }
            if (window.sapira) {
              void window.sapira.openFiles().then((items) => {
                const avItems = items.filter((it) => it.kind === 'audio' || it.kind === 'video');
                if (avItems.length === 0) return;
                const tracks = avItems.map(createTrackFromScanned);
                pendingEditorOpenRef.current = true;
                appendTracks(tracks);
              });
            } else {
              pendingEditorOpenRef.current = true;
              fileInputRef.current?.click();
            }
          }}
          onOpenAudioLab={() => setAudioLabOpen(true)}
          onOpenPlugins={() => setPluginsOpen(true)}
          onOpenPdfReader={async () => {
            if (window.sapira) {
              const picked = await window.sapira.openPdf();
              if (picked) {
                setPdfSource({
                  name: picked.name,
                  key: picked.path,
                  data: picked.data,
                });
                setPdfOpen(true);
              }
            } else {
              pdfInputRef.current?.click();
            }
          }}
          onOpenPptxViewer={async () => {
            if (window.sapira?.openPptx) {
              const picked = await window.sapira.openPptx();
              if (picked) {
                setPptxSource({
                  name: picked.name,
                  path: picked.path,
                  data: picked.data,
                });
                setPptxOpen(true);
              }
            } else {
              pptxInputRef.current?.click();
            }
          }}
          onOpenEpubReader={async () => {
            if (window.sapira?.openEpub) {
              const picked = await window.sapira.openEpub();
              if (picked) {
                setEpubSource({
                  name: picked.name,
                  path: picked.path,
                  data: picked.data,
                });
                setEpubOpen(true);
              }
            } else {
              epubInputRef.current?.click();
            }
          }}
          onOpenVoiceMemo={
            enabledPlugins[PLUGIN_ID_VOICE_MEMO] === true ? () => setVoiceMemoOpen(true) : undefined
          }
          onOpenVideoRecorder={
            enabledPlugins[PLUGIN_ID_VIDEO_RECORDER] === true ? () => setVideoRecorderOpen(true) : undefined
          }
          onOpenYouTubeStream={
            enabledPlugins[PLUGIN_ID_YOUTUBE_STREAM] === true ? () => setYouTubeStreamOpen(true) : undefined
          }
          onOpenBigScreen={() => {
            setBigScreenMode(true);
            setBigScreenHubOpen(true);
          }}
          bigScreenActive={bigScreenMode}
          onOpenCodecLibrary={window.sapira?.getCodecLibrary ? () => setCodecLibraryOpen(true) : undefined}
          onOpenCinemaPlus={() => setCinemaPlusOpen(true)}
          onOpenClips={() => setMomentsModal({ open: true, tab: 'clips' })}
          onOpenBackup={() => setSettingsOpen(true)}
          onOpenWhatsNew={() => setWhatsNewOpen(true)}
          onCheckUpdates={() => setUpdateCheck((n) => n + 1)}
          onSetLanguage={(lang) => handleSettingChange('language', lang)}
          onSetTheme={(th) => handleSettingChange('theme', th)}
          onToggleAlwaysOnTop={handleToggleAlwaysOnTop}
          onToggleMiniMode={handleToggleMiniMode}
          onToggleQueue={handleToggleQueueDrawer}
          onToggleSettings={handleToggleSettingsModal}
          onToggleShortcuts={handleToggleShortcutsModal}
        />
      )}

      <main className="media-stage">
        <AmbilightCanvas
          videoRef={mediaRef}
          active={Boolean(isVideoMode && !miniMode && videoFx.ambilight)}
          isPlaying={isPlaying}
        />

        <VideoStatsHud
          videoRef={mediaRef}
          visible={Boolean(isVideoMode && !miniMode && enabledPlugins[PLUGIN_ID_VIDEO_STATS_HUD] === true)}
          trackName={currentTrack?.name || ''}
          fileSize={currentTrack?.size}
          playbackRate={playbackRate}
          zoom={videoFx.zoom}
          rotation={videoFx.rotation}
          nightVoiceBoost={audioLabState.nightMode}
          engineRoute={
            currentTrack?.isHls
              ? 'HLS Adaptive Live'
              : probe?.engineReason || (isTranscoding ? 'Adaptive Transcode' : 'Direct Play')
          }
        />

        <video
          key={currentTrack?.isRemote ? 'remote-media' : 'local-media'}
          ref={mediaRef}
          preload="auto"
          crossOrigin={(!currentTrack?.isRemote || Boolean(window.sapira)) && !currentTrack?.isObjectUrl ? 'anonymous' : undefined}
          className={`video-element ${aspectClass} ${!isVideoMode || miniMode ? 'hidden-audio' : ''}`}
          style={videoStyle}
          playsInline
          onPointerDown={(e) => {
            if (!isVideoMode || videoFx.zoom <= 1 || e.button !== 0) return;
            panDragRef.current = {
              active: true,
              moved: false,
              startX: e.clientX,
              startY: e.clientY,
              origX: videoPan.x,
              origY: videoPan.y,
            };
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          onPointerMove={(e) => {
            if (!panDragRef.current.active) return;
            const dx = e.clientX - panDragRef.current.startX;
            const dy = e.clientY - panDragRef.current.startY;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
              panDragRef.current.moved = true;
            }
            const maxPan = Math.round((videoFx.zoom - 1) * 320);
            setVideoPan({
              x: Math.max(-maxPan, Math.min(maxPan, panDragRef.current.origX + dx)),
              y: Math.max(-maxPan, Math.min(maxPan, panDragRef.current.origY + dy)),
            });
          }}
          onPointerUp={(e) => {
            if (!panDragRef.current.active) return;
            panDragRef.current.active = false;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          onClick={() => {
            if (panDragRef.current.moved) {
              panDragRef.current.moved = false;
              return;
            }
            if (isVideoMode) {
              togglePlay();
              bumpHud();
            }
          }}
          onDoubleClick={() => {
            if (isVideoMode) {
              handleToggleFullscreen();
            }
          }}
          onPlay={() => {
            setIsPlaying(true);
            if ((!isRemoteTrackRef.current || window.sapira) && audioCtxRef.current?.state === 'suspended') {
              audioCtxRef.current.resume().catch(() => {});
            }
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={handleEnded}
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            setVideoPreviewSrc(
              currentTrack && currentTrack.kind === 'video' && !currentTrack.isRemote && !isTranscoding
                ? el.currentSrc || el.src || null
                : null
            );
            setVideoPan({ x: 0, y: 0 });
            if (isTranscoding) {
              const knownDur = probe?.duration || currentTrack?.remoteDuration;
              if (knownDur) setDuration(knownDur);
              return;
            }
            const dur = Number.isFinite(el.duration)
              ? el.duration
              : probe?.duration || currentTrack?.remoteDuration || 0;
            setDuration(dur);

            if (currentTrack && !currentTrack.isRemote && settings.autoResume && dur > 20) {
              const saved = getSavedPosition(currentTrack.path);
              if (saved !== null && saved < dur - 10) {
                el.currentTime = saved;
                setCurrentTime(saved);
                showOsd(`Resumed at ${formatTime(saved)}`);
                return;
              }
            }
            setCurrentTime(el.currentTime || 0);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            const t = isTranscoding ? transcodeOffset + el.currentTime : el.currentTime;
            const totalDur = isTranscoding ? probe?.duration || duration : el.duration;
            if (abLoop.a !== null && abLoop.b !== null && t >= abLoop.b) {
              handleSeek(abLoop.a);
              return;
            }
            const now = performance.now();
            const needsTightSync =
              (isVideoMode && subtitlesEnabled && subtitleCues.length > 0) ||
              (!isVideoMode && lyricsOpen && lyricsSynced && lyricLines.length > 0);
            const minIntervalMs = needsTightSync ? 65 : 150;
            if (now - lastUiTimeUpdateRef.current >= minIntervalMs) {
              lastUiTimeUpdateRef.current = now;
              setCurrentTime(t);
              if (!isTranscoding && el.buffered.length > 0) {
                setBuffered(el.buffered.end(el.buffered.length - 1));
              }
            }
            if (
              currentTrack &&
              !currentTrack.isRemote &&
              settings.autoResume &&
              Number.isFinite(totalDur) &&
              totalDur > 20 &&
              Math.abs(t - lastSavedTimeRef.current) >= 3
            ) {
              lastSavedTimeRef.current = t;
              savePlaybackPosition(currentTrack.path, t, totalDur);
            }
          }}
          onError={async () => {
            const errTrackId = currentTrack?.id;
            if (!errTrackId || currentTrack.kind === 'image') return;

            if (currentTrack?.isRemote) {
              // Automatic HTTPS mirror failover for Live Radio streams
              if (currentTrack.kind === 'audio' && !currentTrack.sourceUrl && !currentTrack.remoteSource) {
                const pendingFallbacks = currentTrack.remoteFallbacks ?? [];
                if (pendingFallbacks.length > 0) {
                  const [nextMirror, ...restMirrors] = pendingFallbacks;
                  setQueue((prev) =>
                    prev.map((item) =>
                      item.id === errTrackId
                        ? {
                            ...item,
                            url: nextMirror,
                            isHls: /\.m3u8(\?|$)/i.test(nextMirror),
                            remoteFallbacks: restMirrors,
                          }
                        : item
                    )
                  );
                  showOsd('Switched to alternate radio mirror');
                  return;
                }
                if (refreshedStreamTrackRef.current !== errTrackId && currentTrack.name) {
                  refreshedStreamTrackRef.current = errTrackId;
                  const freshMirrors = await resolveRadioFailoverUrls({
                    stationName: currentTrack.name,
                    countryCode: currentTrack.remoteCountry,
                    excludeUrl: currentTrack.url,
                  });
                  if (activeTrackIdRef.current !== errTrackId) return;
                  if (freshMirrors.length > 0) {
                    const [firstMirror, ...otherMirrors] = freshMirrors;
                    setQueue((prev) =>
                      prev.map((item) =>
                        item.id === errTrackId
                          ? {
                              ...item,
                              url: firstMirror,
                              isHls: /\.m3u8(\?|$)/i.test(firstMirror),
                              remoteFallbacks: otherMirrors,
                            }
                          : item
                      )
                    );
                    showOsd('Switched to verified radio mirror');
                    return;
                  }
                }
              }

              const el = mediaRef.current;
              if (el && window.sapira && !transcodeFallbackTriedRef.current) {
                transcodeFallbackTriedRef.current = true;
                const originalSrc = el.currentSrc;
                const streamUrl = await window.sapira
                  .getTranscodeUrl({
                    filePath: currentTrack.muxKey || currentTrack.url,
                    kind: currentTrack.kind,
                    copyVideo: false,
                  })
                  .catch(() => null);
                const latestEl = mediaRef.current;
                if (
                  !latestEl ||
                  activeTrackIdRef.current !== errTrackId ||
                  latestEl.currentSrc !== originalSrc
                ) {
                  return;
                }
                if (streamUrl) {
                  hlsRef.current?.destroy();
                  hlsRef.current = null;
                  setIsTranscoding(true);
                  setTranscodeOffset(0);
                  latestEl.src = streamUrl;
                  latestEl.load();
                  latestEl.play().catch(() => setIsPlaying(false));
                  return;
                }
              }
              if (activeTrackIdRef.current === errTrackId) {
                const hasOriginalLink =
                  currentTrack.sourceUrl || isExternalPlatformUrl(currentTrack.path);
                if (
                  window.sapira &&
                  hasOriginalLink &&
                  el &&
                  el.currentTime < 1 &&
                  refreshedStreamTrackRef.current !== errTrackId
                ) {
                  refreshedStreamTrackRef.current = errTrackId;
                  setStreamRetry((attempt) => attempt + 1);
                  return;
                }
                showOsd('Unable to play this online stream. Reopen the original link to try again.', true);
                setIsPlaying(false);
              }
              return;
            }

            // Automatic FFmpeg universal transcode fallback when native Chromium decode fails!
            if (
              currentTrack &&
              !currentTrack.isRemote &&
              !currentTrack.isObjectUrl &&
              window.sapira &&
              !transcodeFallbackTriedRef.current
            ) {
              transcodeFallbackTriedRef.current = true;
              const p = probe ?? (await window.sapira.probeMedia(currentTrack.path).catch(() => null));
              if (activeTrackIdRef.current !== errTrackId) return;
              if (p?.ffmpegAvailable) {
                setProbe(p);
                if (p.duration > 0) setDuration(p.duration);
                const streamUrl = await window.sapira.getTranscodeUrl({
                  filePath: currentTrack.path,
                  kind: currentTrack.kind,
                  startSeconds: 0,
                  audioTrackIndex: selectedAudioTrack,
                  copyVideo: false,
                  losslessAudio: p.useLosslessAudio,
                  cinemaDownmix: p.cinemaDownmix,
                  targetBitrateKbps: p.targetBitrateKbps,
                  targetSampleRate: p.targetSampleRate,
                  hdrFormat: p.hdrFormat,
                  isHdr: Boolean(p.hdrFormat),
                });
                const el = mediaRef.current;
                if (el && streamUrl && activeTrackIdRef.current === errTrackId) {
                  setIsTranscoding(true);
                  setTranscodeOffset(0);
                  el.src = streamUrl;
                  el.load();
                  el.play().catch(() => {});
                  showOsd('FFmpeg Universal Decoder activated');
                  return;
                }
              }
            }
            if (activeTrackIdRef.current === errTrackId) {
              showOsd(
                probe?.ffmpegAvailable === false
                  ? 'Unable to decode this file. Install FFmpeg for legacy codecs.'
                  : 'Unable to decode this file.',
                true
              );
              setIsPlaying(false);
            }
          }}
        />

        {currentTrack?.kind === 'image' && (
      <Suspense fallback={null}>
            <ImageStage
              key={currentTrack.id}
              track={currentTrack}
              onStopSlideshow={slideshow.length ? () => setSlideshow([]) : undefined}
              language={settings.language}
              isFullscreen={isFullscreen}
              onPrev={currentIndex > 0 ? () => setCurrentIndex(currentIndex - 1) : undefined}
              onNext={currentIndex < queue.length - 1 ? () => setCurrentIndex(currentIndex + 1) : undefined}
              onFullscreen={handleToggleFullscreen}
            />
          </Suspense>
        )}

        {activeCue && !miniMode && (
          <div
            className={[
              'subtitle-layer',
              cinemaSettings.position === 'top'
                ? 'pos-top'
                : cinemaSettings.position === 'middle'
                  ? 'pos-middle'
                  : effectiveHudVisible
                    ? 'hud-raised'
                    : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span
              className={`subtitle-text size-${subtitleSize}`}
              style={{
                color: captionColorHex(cinemaSettings.color),
                backgroundColor: `rgba(4, 6, 12, ${cinemaSettings.bgOpacity / 100})`,
                fontFamily: captionFontFamily(cinemaSettings.font),
                transform:
                  cinemaSettings.scalePct !== 100
                    ? `scale(${(cinemaSettings.scalePct / 100).toFixed(2)})`
                    : undefined,
              }}
            >
              {activeCue.text}
            </span>
          </div>
        )}

        {activeSecondaryCue && !miniMode && (
          <div
            className={[
              'subtitle-layer',
              cinemaSettings.position === 'top'
                ? effectiveHudVisible
                  ? 'hud-raised'
                  : ''
                : 'pos-top',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span
              className={`subtitle-text size-${subtitleSize}`}
              style={{
                color: '#fde047',
                backgroundColor: `rgba(4, 6, 12, ${cinemaSettings.bgOpacity / 100})`,
                fontFamily: captionFontFamily(cinemaSettings.font),
              }}
            >
              {activeSecondaryCue.text}
            </span>
          </div>
        )}

        {!currentTrack && !miniMode && (
          <EmptyStage
            language={settings.language}
            showTelemetry={settings.showHudTelemetry}
            showBass={Boolean(
              settings.showBassOnWelcome &&
                !isFullscreen &&
                !isPlaying &&
                !hasBlockingOverlay &&
                !podcastOpen &&
                !audiobooksOpen &&
                !cinemaCatalogOpen &&
                !pdfOpen &&
                !pptxOpen &&
                !epubOpen &&
                !voiceMemoOpen &&
                !videoRecorderOpen &&
                !youTubeStreamOpen &&
                !bigScreenHubOpen &&
                !whatsNewOpen
            )}
            recentItem={
              recents.find(
                (r) =>
                  !lastStation ||
                  (r.path !== lastStation.url &&
                    r.sourceUrl !== lastStation.url &&
                    r.name !== lastStation.name)
              ) ?? null
            }
            lastStation={lastStation}
            onOpenFiles={handleOpenFiles}
            onOpenFolder={handleOpenFolder}
            onOpenLibrary={() => setLibraryOpen(true)}
            onOpenStream={() => setStreamModalOpen(true)}
            onResumeRecent={handlePlayRecent}
            onPlayLastStation={(st) =>
              handleOpenStreamSubmit({
                url: st.url,
                title: st.name,
                artist: st.artist,
                kind: 'audio',
              })
            }
          />
        )}

        {currentTrack && currentTrack.kind === 'audio' && !miniMode && (
      <Suspense fallback={null}>
            <DesktopMusicStage
              track={currentTrack}
              metadata={audioMeta}
              audioProbe={probe?.audioTracks?.[0] ?? null}
              isPlaying={isPlaying}
              progressRatio={duration > 0 ? currentTime / duration : 0}
              showAlbumCover={settings.showAlbumCover}
              analyser={currentTrack.isRemote && !window.sapira ? null : analyser}
              audioLabController={currentTrack.isRemote && !window.sapira ? null : audioLabControllerRef.current}
              language={settings.language}
              interfaceMode={settings.interfaceMode}
              sceneId={settings.resonanceArtwork}
              motionLevel={settings.motionLevel}
              onSelectScene={(scene) => handleSettingChange('resonanceArtwork', scene)}
              onTogglePlay={togglePlay}
              onOpenAudioLab={() => setAudioLabOpen(true)}
              onCoverChange={setStageCoverUrl}
            />
            <LyricsOverlay
              open={lyricsOpen}
              lines={lyricLines}
              synced={lyricsSynced}
              activeIndex={activeLyricIndex}
              isPlaying={isPlaying}
              loading={lyricsLoading}
              sourceLabel={lyricsSource}
              onClose={handleCloseLyrics}
              onSeek={handleSeek}
              onLoadFile={handleLoadLyricsFile}
              onSearchOnline={handleSearchLyricsOnline}
            />
          </Suspense>
        )}

        {miniMode && currentTrack?.kind !== 'image' && (
          <MiniPlayer
            track={currentTrack}
            metadata={audioMeta}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            canStepTrack={queue.length > 1 || repeatMode === 'all'}
            onTogglePlay={togglePlay}
            onPrev={handlePrev}
            onNext={handleNext}
            onSeek={handleSeek}
            onExitMiniMode={handleToggleMiniMode}
          />
        )}
      </main>

      {currentTrack && currentTrack.kind !== 'image' && !miniMode && (
        <PlayerControls
          visible={effectiveHudVisible}
          isVideoMode={isVideoMode}
          isSpokenContent={
            currentTrack.remoteSource === 'podcast' ||
            currentTrack.remoteSource === 'audiobook'
          }
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          buffered={buffered}
          volume={volume}
          muted={muted}
          playbackRate={playbackRate}
          shuffle={shuffle}
          repeatMode={repeatMode}
          aspectMode={aspectMode}
          isFullscreen={isFullscreen}
          queueOpen={queueOpen}
          canStepTrack={queue.length > 1 || repeatMode === 'all'}
          hasSubtitles={subtitleCues.length > 0}
          subtitleName={subtitleName}
          subtitlesEnabled={subtitlesEnabled}
          subtitleSize={subtitleSize}
          subtitleOffset={subtitleOffset}
          embeddedSubtitles={probe?.subtitleTracks ?? []}
          audioTracks={probe?.audioTracks ?? []}
          chapters={combinedChapters}
          selectedAudioTrack={selectedAudioTrack}
          abLoop={abLoop}
          videoFx={videoFx}
          lyricsOpen={lyricsOpen}
          hasLyrics={lyricLines.length > 0}
          sleepTimer={sleepTimer}
          sleepRemainingSec={sleepRemainingSec}
          eqState={eqState}
          onTogglePlay={togglePlay}
          onSeek={handleSeek}
          onSeekRelative={handleSeekRelative}
          onPrev={handlePrev}
          onNext={handleNext}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onRateChange={handleRateChange}
          onToggleShuffle={toggleShuffle}
          onCycleRepeat={cycleRepeat}
          onCycleAspect={handleCycleAspect}
          onTogglePip={handleTogglePip}
          onScreenshot={handleScreenshot}
          onLoadSubtitle={handleLoadSubtitle}
          onToggleSubtitles={handleToggleSubtitles}
          onClearSubtitles={() => {
            setSubtitleCues([]);
            setSubtitleName(null);
            setSubtitleOffset(0);
            showOsd('Subtitles cleared');
          }}
          onSubtitleSizeChange={setSubtitleSize}
          onSubtitleOffsetStep={handleSubtitleOffsetStep}
          onSubtitleOffsetReset={() => {
            setSubtitleOffset(0);
            showOsd('Sub sync: 0.0s');
          }}
          onSelectEmbeddedSubtitle={handleSelectEmbeddedSubtitle}
          onSelectAudioTrack={handleSelectAudioTrack}
          onCycleAbLoop={handleCycleAbLoop}
          onVideoFxChange={handleVideoFxChange}
          onVideoFxReset={handleVideoFxReset}
          onFrameStep={handleFrameStep}
          onToggleLyrics={() => setLyricsOpen((v) => !v)}
          onSelectSleepTimer={handleSelectSleepTimer}
          onEqToggle={handleEqToggle}
          onEqPreset={handleEqPreset}
          onEqBandChange={handleEqBandChange}
          onToggleQueue={() => setQueueOpen((v) => !v)}
          onToggleFullscreen={handleToggleFullscreen}
          onInteraction={bumpHud}
          language={settings.language}
          bookmarks={currentBookmarks}
          jumpBackLabel={
            jumpBack && jumpBack.trackId === currentTrack.id ? formatTime(jumpBack.time) : null
          }
          onJumpBack={() => {
            if (!jumpBack) return;
            handleSeek(jumpBack.time);
            setJumpBack(null);
          }}
          onOpenJumpPanel={() => setMomentsModal({ open: true, tab: 'jump' })}
          onAddBookmark={() => handleAddBookmarkQuick()}
          onSaveAbClip={() => setMomentsModal({ open: true, tab: 'clips' })}
          onOpenAudioLab={() => setAudioLabOpen(true)}
          onOpenCinemaPlus={() => setCinemaPlusOpen(true)}
          previewVideoSrc={isVideoMode && !isTranscoding ? videoPreviewSrc : null}
        />
      )}

      {(queueOpen || isQueueDocked || openedFolder !== null) && (
      <Suspense fallback={null}>
          <QueueDrawer
            open={queueOpen}
            pinned={isQueueDocked}
            onTogglePin={() => {
              const nextPin = !settings.queuePinned;
              handleSettingChange('queuePinned', nextPin);
              if (nextPin) setQueueOpen(false);
            }}
            canUndoQueue={queueUndoStack.length > 0}
            canRedoQueue={queueRedoStack.length > 0}
            onUndoQueue={handleUndoQueue}
            onRedoQueue={handleRedoQueue}
            smartShuffle={smartShuffle}
            onToggleSmartShuffle={() => setSmartShuffle((v) => !v)}
            onPlayNext={handlePlayNextInQueue}
            onExportM3U={handleExportQueueM3U}
            onImportM3U={handleImportQueueM3U}
            queue={queue}
            currentIndex={currentIndex}
            isPlaying={isPlaying}
            playlists={playlists}
            recents={recents}
            folder={openedFolder}
            onStartSlideshow={startSlideshow}
            language={settings.language}
            onSelectFolderItem={(item) => handlePlayRecent({ ...item, playedAt: Date.now() })}
            onClose={() => setQueueOpen(false)}
            onSelect={(idx) => setCurrentIndex(idx)}
            onMoveTrack={handleMoveTrack}
            onRemove={handleRemoveTrack}
            onClear={handleClearQueue}
            onAddFiles={handleOpenFiles}
            onAddFolder={handleOpenFolder}
            onCreatePlaylist={handleCreatePlaylist}
            onDeletePlaylist={handleDeletePlaylist}
            onAddFilesToPlaylist={handleAddFilesToPlaylist}
            onAddFolderToPlaylist={handleAddFolderToPlaylist}
            onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
            onPlayPlaylist={handlePlayPlaylist}
            onAppendPlaylistToQueue={handleAppendPlaylistToQueue}
            onExportPlaylist={handleExportPlaylist}
            onImportPlaylist={handleImportPlaylist}
            onPlayRecent={handlePlayRecent}
            onClearRecents={() => {
              clearRecents();
              setRecents([]);
              showOsd('Recent history cleared');
            }}
          />
        </Suspense>
      )}

      <ContextMenu
        position={contextMenuPos}
        hasTrack={Boolean(currentTrack)}
        isVideoMode={isVideoMode}
        isPlaying={isPlaying}
        miniMode={miniMode}
        alwaysOnTop={alwaysOnTop}
        language={settings.language}
        theme={settings.theme}
        onChangeLanguage={(lang) => {
          setSettings((prev) => {
            const next = { ...prev, language: lang };
            saveSettings(next);
            return next;
          });
          showOsd(lang === 'ro' ? 'Limbă: Română' : lang === 'it' ? 'Lingua: Italiano' : 'Language: English');
        }}
        onChangeTheme={(nextTheme) => {
          setSettings((prev) => {
            const next = { ...prev, theme: nextTheme };
            saveSettings(next);
            return next;
          });
          const meta = SAPIRA_THEMES.find((t) => t.id === nextTheme);
          if (meta) {
            showOsd(
              settings.language === 'ro'
                ? `Temă: ${meta.labelRo}`
                : settings.language === 'it'
                  ? `Tema: ${meta.labelIt}`
                  : `Theme: ${meta.labelEn}`
            );
          }
        }}
        onClose={() => setContextMenuPos(null)}
        onOpenFiles={handleOpenFiles}
        onOpenFolder={handleOpenFolder}
        onOpenStream={() => {
          if (miniMode) handleToggleMiniMode();
          setStreamModalOpen(true);
        }}
        onOpenMediaInfo={() => {
          if (miniMode) handleToggleMiniMode();
          setMediaInfoOpen(true);
        }}
        onTogglePlay={togglePlay}
        onLoadSubtitle={handleLoadSubtitle}
        onCycleAspect={handleCycleAspect}
        onScreenshot={handleScreenshot}
        onToggleMiniMode={handleToggleMiniMode}
        onToggleAlwaysOnTop={handleToggleAlwaysOnTop}
        onToggleQueue={() => setQueueOpen((v) => !v)}
        onOpenPlugins={() => {
          if (miniMode) handleToggleMiniMode();
          setPluginsOpen(true);
        }}
        onOpenSettings={() => {
          if (miniMode) handleToggleMiniMode();
          setSettingsOpen(true);
        }}
        onOpenShortcuts={() => {
          if (miniMode) handleToggleMiniMode();
          setShortcutsOpen(true);
        }}
      />

      <SapiraNoticeHost />
      <Suspense fallback={null}>
        {pluginsOpen && (
          <PluginManagerModal
            open={pluginsOpen}
            language={settings.language}
            enabledMap={enabledPlugins}
            prismaticDockConfig={prismaticDockConfig}
            onChangePrismaticDock={(next) => {
              setPrismaticDockConfig(next);
              savePrismaticDockConfig(next);
            }}
            seasonsSettings={seasonsSettings}
            onChangeSeasonsSettings={handleChangeSeasonsSettings}
            sessionsStore={sessionsStore}
            onChangeSessionsStore={handleChangeSessionsStore}
            onCaptureSessionSnapshot={captureSessionSnapshot}
            onRestoreSessionPaused={restoreSessionPaused}
            currentTrack={currentTrack}
            currentProbe={probe}
            currentAudioMeta={audioMeta}
            currentDuration={duration}
            onOpenMediaInfo={() => {
              setPluginsOpen(false);
              setMediaInfoOpen(true);
            }}
            onTogglePlugin={handleTogglePlugin}
            onOpenBuiltinSource={(panel) => {
              if (panel === 'audiobooks') openStories('audiobook');
              if (panel === 'youtube-stream') setYouTubeStreamOpen(true);
              if (panel === 'radio') setStreamModalOpen('radio');
              if (panel === 'jamendo') openJamendo();
              if (panel === 'openverse') setOpenverseOpen(true);
              if (panel === 'ebooks') setEbookCatalogOpen(true);
            }}
            onPlayUserPluginAudio={(payload) => {
              handleOpenStreamSubmit({
                url: payload.url,
                title: payload.title,
                kind: 'audio',
                artist: payload.artist,
                duration: payload.duration,
                source: payload.source,
              });
            }}
            onApplyUserPluginTheme={(plugin) => {
              if (!plugin.theme) return;
              const hexToRgb = (hex: string) => {
                const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
                return m
                  ? `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}`
                  : undefined;
              };
              const vars: Record<string, string> = { '--accent': plugin.theme.accent };
              const accentRgb = hexToRgb(plugin.theme.accent);
              if (accentRgb) vars['--accent-rgb'] = accentRgb;
              if (plugin.theme.accent2) {
                vars['--accent-2'] = plugin.theme.accent2;
                const a2Rgb = hexToRgb(plugin.theme.accent2);
                if (a2Rgb) vars['--accent-2-rgb'] = a2Rgb;
              }
              if (plugin.theme.bg) vars['--bg'] = plugin.theme.bg;
              if (plugin.theme.surface1) vars['--surface-1'] = plugin.theme.surface1;
              if (plugin.theme.surface2) vars['--surface-2'] = plugin.theme.surface2;
              setEnabledPlugins((prev) => {
                if (prev[PLUGIN_ID_SOLARIS_THEME] !== true) return prev;
                const next = { ...prev, [PLUGIN_ID_SOLARIS_THEME]: false };
                saveEnabledPluginMap(next);
                return next;
              });
              setActiveUserThemeVars(vars);
              showOsd(`Theme: ${plugin.name}`);
            }}
            onClose={() => setPluginsOpen(false)}
          />
        )}

        {(podcastOpen || audiobooksOpen) && (
          <StoriesModal
            open={podcastOpen || audiobooksOpen}
            initialSubtab={audiobooksOpen ? 'audiobook' : storiesInitialSubtab}
            language={settings.language}
            activeStreamUrl={
              currentTrack?.remoteSource === 'podcast' || currentTrack?.remoteSource === 'audiobook'
                ? currentTrack.url
                : null
            }
            isPlaying={isPlaying}
            onClose={() => {
              setPodcastOpen(false);
              setAudiobooksOpen(false);
              setStoriesInitialSubtab(null);
            }}
            onPlayEpisode={handlePlayPodcastEpisode}
            onQueueEpisode={handleQueuePodcastEpisode}
            onPlayChapter={handlePlayLibriVoxChapter}
            onQueueChapter={handleQueueLibriVoxChapter}
            onResumeHistoryEntry={handleResumeStoriesHistory}
          />
        )}

        {libraryOpen && (
          <LibraryModal
            open={libraryOpen}
            initialFilter={remoteMusicLibrary ? 'audio' : undefined}
            language={settings.language}
            queue={queue}
            currentIndex={currentIndex}
            isPlaying={isPlaying}
            playlists={playlists}
            onClose={() => {
              setLibraryOpen(false);
              setRemoteMusicLibrary(false);
            }}
            onOpenQueue={() => setQueueOpen(true)}
            onSelectQueueIndex={(idx) => setCurrentIndex(idx)}
            onRemoveFromQueue={handleRemoveTrack}
            onClearQueue={handleClearQueue}
            onPlayLibraryMedia={handlePlayLibraryMedia}
            onPlayNextLibraryMedia={handlePlayNextLibraryMedia}
            onQueueLaterLibraryMedia={handleQueueLaterLibraryMedia}
            onOpenLibraryPdf={handleOpenLibraryPdf}
            onPlayPlaylist={(pl, replaceQueue) => {
              if (replaceQueue) handlePlayPlaylist(pl.id, 0);
              else handleAppendPlaylistToQueue(pl.id);
            }}
            onImportM3u={() => void handleImportPlaylist()}
            onExportM3u={(pl) => void handleExportPlaylist(pl.id)}
          />
        )}

        {commandPaletteOpen && (
          <CommandPalette
            open={commandPaletteOpen}
            language={settings.language}
            interfaceMode={settings.interfaceMode}
            queue={queue}
            playlists={playlists}
            recents={recents}
            lastStation={lastStation}
            onClose={() => setCommandPaletteOpen(false)}
            onSelectQueueTrack={(idx) => setCurrentIndex(idx)}
            onPlayPlaylist={(plId) => handlePlayPlaylist(plId, 0)}
            onPlayRecent={handlePlayRecent}
            onPlayRadioStation={(st) =>
              handleOpenStreamSubmit({
                url: st.url,
                title: st.name,
                artist: st.subtitle,
              })
            }
            onOpenFiles={handleOpenFiles}
            onOpenFolder={handleOpenFolder}
            onOpenLibrary={() => setLibraryOpen(true)}
            onOpenQueue={handleToggleQueueDrawer}
            onOpenAudioLab={() => setAudioLabOpen(true)}
            onOpenCinemaPlus={() => setCinemaPlusOpen(true)}
            onOpenPodcast={() => openStories('podcast')}
            onOpenAudiobooks={() => openStories('audiobook')}
            onOpenPlugins={() => setPluginsOpen(true)}
            onOpenStream={() => setStreamModalOpen(true)}
            onOpenLocalEditor={() => {
              if (currentTrack && canEditLocalTrack(currentTrack) && mediaRef.current) {
                void openLocalEditor(currentTrack, settings.language, abLoop, mediaRef.current);
                return;
              }
              pendingEditorOpenRef.current = true;
              handleOpenFiles();
            }}
            onOpenWork={() => setWorkOpen(true)}
            onOpenPdfReader={async () => {
              if (window.sapira) {
                const picked = await window.sapira.openPdf();
                if (picked) {
                  setPdfSource({
                    name: picked.name,
                    key: picked.path,
                    data: picked.data,
                  });
                  setPdfOpen(true);
                }
              } else {
                pdfInputRef.current?.click();
              }
            }}
            onOpenEpubReader={async () => {
              if (window.sapira?.openEpub) {
                const picked = await window.sapira.openEpub();
                if (picked) {
                  setEpubSource({
                    name: picked.name,
                    path: picked.path,
                    data: picked.data,
                  });
                  setEpubOpen(true);
                }
              } else {
                epubInputRef.current?.click();
              }
            }}
            onOpenPptxViewer={async () => {
              if (window.sapira?.openPptx) {
                const picked = await window.sapira.openPptx();
                if (picked) {
                  setPptxSource({
                    name: picked.name,
                    path: picked.path,
                    data: picked.data,
                  });
                  setPptxOpen(true);
                }
              } else {
                pptxInputRef.current?.click();
              }
            }}
            onOpenEbookCatalog={() => setEbookCatalogOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenWhatsNew={() => setWhatsNewOpen(true)}
            onCheckUpdates={() => setUpdateCheck((n) => n + 1)}
            onToggleInterfaceMode={() =>
              handleSettingChange('interfaceMode', settings.interfaceMode === 'pure' ? 'classic' : 'pure')
            }
            onToggleEq={handleEqToggle}
            onToggleAmbilight={() =>
              setVideoFx((prev) => {
                const next = !prev.ambilight;
                showOsd(next ? 'Ambilight Glow On' : 'Ambilight Glow Off');
                return { ...prev, ambilight: next };
              })
            }
            onSetTheme={(th) => {
              handleSettingChange('theme', th);
              showOsd(`Theme: ${th.toUpperCase()}`);
            }}
            onSetLanguage={(lang) => {
              handleSettingChange('language', lang);
              showOsd(
                lang === 'ro'
                  ? 'Limbă: Română'
                  : lang === 'it'
                    ? 'Lingua: Italiano'
                    : 'Language: English'
              );
            }}
          />
        )}

        {cinemaCatalogOpen && (
          <CinemaCatalog
            language={settings.language}
            onClose={() => setCinemaCatalogOpen(false)}
            onPlayPeerTube={() => mediaRef.current?.pause()}
            onPlay={(options) => {
              handleOpenStreamSubmit(options);
              setCinemaCatalogOpen(false);
            }}
          />
        )}

        {jamendoMounted && streamModalOpen === 'jamendo' && (
          <div className="modal-backdrop" onClick={() => setStreamModalOpen(false)}>
            <section
              className="settings-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Jamendo"
              style={{ width: 'min(760px, 100%)', maxHeight: 'min(88vh, 820px)', overflow: 'auto' }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="shortcuts-header">
                <h2>Jamendo</h2>
                <button type="button" className="icon-btn" onClick={() => setStreamModalOpen(false)} aria-label="Close">×</button>
              </div>
      <Suspense fallback={null}>
                <JamendoPanel
                  language={settings.language}
                  activeStreamUrl={currentTrack?.remoteSource === 'jamendo' ? currentTrack.url : null}
                  queuedJamendoUrls={new Set(queue.filter((track) => track.remoteSource === 'jamendo').map((track) => track.url))}
                  onPlay={(options) => {
                    handleOpenStreamSubmit(options);
                    setStreamModalOpen(false);
                  }}
                  onQueue={(items, playFirst) => {
                    const tracks = items.map(buildStreamTrack).filter((track): track is MediaTrack => Boolean(track));
                    if (tracks.length === 0) return;
                    if (playFirst) {
                      handleOpenStreamSubmit(items[0]);
                      appendTracks(tracks.slice(1), false);
                      setStreamModalOpen(false);
                    } else {
                      appendTracks(tracks, false);
                    }
                  }}
                />
              </Suspense>
            </section>
          </div>
        )}

        {openverseOpen && (
      <Suspense fallback={null}>
            <OpenverseModal
              open={openverseOpen}
              language={settings.language}
              onClose={() => setOpenverseOpen(false)}
              onPlay={handleOpenStreamSubmit}
            />
          </Suspense>
        )}

        {ebookCatalogOpen && (
      <Suspense fallback={null}>
            <EbookModal
              open={ebookCatalogOpen}
              language={settings.language}
              interfaceMode={settings.interfaceMode}
              onToggleInterfaceMode={() =>
                handleSettingChange('interfaceMode', settings.interfaceMode === 'pure' ? 'classic' : 'pure')
              }
              hasActiveEpub={Boolean(epubSource)}
              onReturnToReader={() => {
                setEbookCatalogOpen(false);
                setEpubOpen(true);
              }}
              onClose={() => setEbookCatalogOpen(false)}
              onOpenEpub={(source) => {
                setEpubSource(source);
                setEpubOpen(true);
              }}
            />
          </Suspense>
        )}

        {streamModalOpen && streamModalOpen !== 'jamendo' && (
          <StreamModal
            key={String(streamModalOpen)}
            open
            language={settings.language}
            activeStreamUrl={currentTrack?.isRemote ? currentTrack.url : null}
            activeStation={
              currentTrack?.isRemote && currentTrack.kind === 'audio' && !currentTrack.remoteSource
                ? {
                    name: currentTrack.name,
                    url: currentTrack.url,
                    country: currentTrack.remoteCountry,
                  }
                : null
            }
            onClose={() => setStreamModalOpen(false)}
            onSubmit={handleOpenStreamSubmit}
            onOpenJamendo={openJamendo}
            initialTab="radio"
          />
        )}

        {mediaInfoOpen && (
          <MediaInfoModal
            open={mediaInfoOpen}
            track={currentTrack}
            probe={probe}
            isTranscoding={isTranscoding}
            duration={duration}
            onClose={() => setMediaInfoOpen(false)}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            settings={settings}
            onClose={() => setSettingsOpen(false)}
            onChange={handleSettingChange}
            onReset={handleResetSettings}
            onClearResumeHistory={handleClearResumeHistory}
            onCheckUpdates={window.sapira ? () => { setSettingsOpen(false); setUpdateCheck((n) => n + 1); } : undefined}
            onBackupImported={(res) => {
              if (res.theme) handleSettingChange('theme', res.theme);
              if (res.language) handleSettingChange('language', res.language);
              setBookmarksMap(loadBookmarksMap());
              setSavedClips(loadSavedClips());
              setLastStation(loadLastStation());
              setAudioLabState(loadAudioLabState());
              setCinemaSettings(loadCinemaSettings());
            }}
          />
        )}

        {audioLabOpen && (
          <AudioLabModal
            open={audioLabOpen}
            language={settings.language}
            state={audioLabState}
            controller={audioLabControllerRef.current}
            isRemoteStream={Boolean(currentTrack?.isRemote)}
            onOpenAudioEditor={
              currentTrack && canEditLocalTrack(currentTrack) && currentTrack.kind === 'audio'
                ? () => {
                    if (mediaRef.current) {
                      void openLocalEditor(currentTrack, settings.language, abLoop, mediaRef.current);
                    }
                  }
                : undefined
            }
            onClose={() => setAudioLabOpen(false)}
            onChange={setAudioLabState}
          />
        )}

        {cinemaPlusOpen && (
          <CinemaPlusModal
            open={cinemaPlusOpen}
            language={settings.language}
            currentTime={currentTime}
            duration={duration}
            settings={cinemaSettings}
            primaryCues={subtitleCues}
            primaryOffset={subtitleOffset}
            secondaryCues={secondarySubtitleCues}
            secondaryName={secondarySubtitleName}
            secondaryOffset={secondarySubtitleOffset}
            embeddedChapters={probe?.chapters ?? []}
            manualChapters={manualChaptersForTrack}
            videoZoom={videoFx.zoom}
            videoRotation={videoFx.rotation}
            videoMirror={videoFx.mirror}
            videoFlipY={videoFlipY}
            isUltrawideCrop={aspectMode === '21:9'}
            nightVoiceBoost={audioLabState.nightMode}
            contactSheetBusy={contactSheetBusy}
            onChangeZoom={(z) => {
              setVideoFx((prev) => ({ ...prev, zoom: z }));
              if (z <= 1) setVideoPan({ x: 0, y: 0 });
            }}
            onRotateVideo={() =>
              setVideoFx((prev) => ({ ...prev, rotation: ((prev.rotation + 90) % 360) as 0 | 90 | 180 | 270 }))
            }
            onToggleMirror={() => setVideoFx((prev) => ({ ...prev, mirror: !prev.mirror }))}
            onToggleFlipY={() => setVideoFlipY((prev) => !prev)}
            onToggleUltrawide={() => setAspectMode((prev) => (prev === '21:9' ? 'fit' : '21:9'))}
            onResetFraming={() => {
              setVideoFx((prev) => ({ ...prev, zoom: 1, rotation: 0, mirror: false }));
              setVideoFlipY(false);
              setVideoPan({ x: 0, y: 0 });
              setAspectMode('fit');
              showOsd('Framing Reset');
            }}
            onStepFrame={(delta) => {
              const v = mediaRef.current;
              if (!v || !isVideoMode) return;
              const next = stepVideoFrame(v, delta);
              setCurrentTime(next);
              showOsd(delta > 0 ? '+1 Frame' : '-1 Frame');
            }}
            onCaptureSnapshot={() => {
              const v = mediaRef.current;
              if (!v || !currentTrack) return;
              void captureVideoSnapshot(v, currentTrack.name).then((ok) => {
                showOsd(ok ? 'Snapshot PNG salvat' : 'Snapshot indisponibil');
              });
            }}
            onGenerateContactSheet={() => {
              if (!videoPreviewSrc || !currentTrack || contactSheetBusy) return;
              setContactSheetBusy(true);
              void generateVideoContactSheet(videoPreviewSrc, currentTrack.name, duration, 3, 3)
                .then((ok) => {
                  showOsd(ok ? 'Contact Sheet 3×3 salvat' : 'Contact Sheet indisponibil');
                })
                .catch(() => {
                  showOsd('Contact Sheet indisponibil');
                })
                .finally(() => setContactSheetBusy(false));
            }}
            onToggleNightVoiceBoost={() => {
              setAudioLabState((prev) => {
                const nextNight = !prev.nightMode;
                showOsd(nextNight ? 'Night Cinema Voice Boost: ON' : 'Night Cinema Voice Boost: OFF');
                return { ...prev, enabled: prev.enabled || nextNight, nightMode: nextNight };
              });
            }}
            onOpenVideoEditor={
              currentTrack && canEditLocalTrack(currentTrack) && currentTrack.kind === 'video'
                ? () => {
                    if (mediaRef.current) {
                      void openLocalEditor(currentTrack, settings.language, abLoop, mediaRef.current);
                    }
                  }
                : undefined
            }
            onClose={() => setCinemaPlusOpen(false)}
            onChangeSettings={(next) => {
              setCinemaSettings(next);
              saveCinemaSettings(next);
            }}
            onApplyPicturePreset={(_preset, vals) => {
              setVideoFx((prev) => ({ ...prev, ...vals }));
            }}
            onLoadPrimarySubtitle={handleLoadSubtitle}
            activeMediaName={currentTrack?.name ?? null}
            activeMediaPath={currentTrack && !currentTrack.isRemote ? currentTrack.path : null}
            onSetPrimarySubtitle={(cues, name) => {
              setSubtitleCues(cues);
              setSubtitleName(name);
              setSubtitleOffset(0);
              setSubtitlesEnabled(true);
              showOsd(`Subtitrare: ${name}`);
            }}
            onPrimaryOffsetChange={setSubtitleOffset}
            onSetSecondarySubtitle={(cues, name) => {
              setSecondarySubtitleCues(cues);
              setSecondarySubtitleName(name);
              setSecondarySubtitleOffset(0);
              if (cues.length > 0) setSubtitlesEnabled(true);
            }}
            onSecondaryOffsetChange={setSecondarySubtitleOffset}
            onAddManualChapter={(title) => {
              if (!trackBookmarkKey) return;
              const entry = {
                start: Math.round(currentTime * 10) / 10,
                end: duration || currentTime + 60,
                title,
              };
              setManualChaptersMap((prev) => {
                const list = [...(prev[trackBookmarkKey] ?? []), entry].sort(
                  (a, b) => a.start - b.start
                );
                const next = { ...prev, [trackBookmarkKey]: list };
                saveManualChaptersMap(next);
                return next;
              });
            }}
            onRemoveManualChapter={(start) => {
              if (!trackBookmarkKey) return;
              setManualChaptersMap((prev) => {
                const list = (prev[trackBookmarkKey] ?? []).filter(
                  (c) => Math.abs(c.start - start) > 0.05
                );
                const next = { ...prev, [trackBookmarkKey]: list };
                saveManualChaptersMap(next);
                return next;
              });
            }}
            onSeekTo={handleJumpWithUndo}
            onLoopCue={(start, end) => {
              setAbLoop({ a: start, b: end });
              handleSeek(start);
              mediaRef.current?.play().catch(() => {});
            }}
          />
        )}

        {momentsModal.open && (
          <MomentsModal
            open={momentsModal.open}
            initialTab={momentsModal.tab}
            language={settings.language}
            track={currentTrack}
            currentTime={currentTime}
            duration={duration}
            abLoop={abLoop}
            subtitleCues={subtitleCues}
            subtitleOffset={subtitleOffset}
            bookmarks={currentBookmarks}
            savedClips={savedClips}
            onClose={() => setMomentsModal((m) => ({ ...m, open: false }))}
            onJumpTo={handleJumpWithUndo}
            onLoopCue={(start, end) => {
              setAbLoop({ a: start, b: end });
              handleSeek(start);
              mediaRef.current?.play().catch(() => {});
            }}
            onAddBookmark={(label) => handleAddBookmarkQuick(label)}
            onRemoveBookmark={(time) => {
              if (!trackBookmarkKey) return;
              setBookmarksMap((prev) => removeBookmarkForTrack(prev, trackBookmarkKey, time));
            }}
            onSaveCurrentClip={(name) => {
              if (!currentTrack || abLoop.a === null || abLoop.b === null) return;
              const entry: SavedAbClip = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                path: currentTrack.sourceUrl || currentTrack.path,
                fileName: currentTrack.name,
                name,
                a: abLoop.a,
                b: abLoop.b,
                createdAt: Date.now(),
              };
              const next = [entry, ...savedClips].slice(0, 100);
              setSavedClips(next);
              saveSavedClips(next);
              showOsd(`Saved clip: ${name}`);
            }}
            onPlaySavedClip={(clip) => {
              const idx = queue.findIndex((t) => (t.sourceUrl || t.path) === clip.path);
              if (idx >= 0) {
                setCurrentIndex(idx);
                window.setTimeout(() => {
                  setAbLoop({ a: clip.a, b: clip.b });
                  handleSeek(clip.a);
                  mediaRef.current?.play().catch(() => {});
                }, 120);
              } else {
                showOsd('Open the original file in queue first to play this clip', true);
              }
            }}
            onRemoveSavedClip={(clipId) => {
              const next = savedClips.filter((c) => c.id !== clipId);
              setSavedClips(next);
              saveSavedClips(next);
            }}
            onNotify={showOsd}
          />
        )}

        {shortcutsOpen && (
          <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        )}

        {workOpen && (
          <SapiraWorkModal
            open={workOpen}
            language={settings.language}
            activePdfName={pdfSource?.name ?? null}
            activeEpubName={epubSource?.name ?? null}
            activePptxName={pptxSource?.name ?? null}
            onOpenPdfReader={async () => {
              if (pdfSource) {
                setPdfOpen(true);
                return;
              }
              if (window.sapira) {
                const picked = await window.sapira.openPdf();
                if (picked) {
                  setPdfSource({ name: picked.name, key: picked.path, data: picked.data });
                  setPdfOpen(true);
                }
              } else {
                pdfInputRef.current?.click();
              }
            }}
            onOpenEpubReader={async () => {
              if (epubSource) {
                setEpubOpen(true);
                return;
              }
              if (window.sapira?.openEpub) {
                const picked = await window.sapira.openEpub();
                if (picked) {
                  setEpubSource({ name: picked.name, path: picked.path, data: picked.data });
                  setEpubOpen(true);
                }
              } else {
                epubInputRef.current?.click();
              }
            }}
            onOpenEbookCatalog={() => setEbookCatalogOpen(true)}
            onOpenPptxViewer={async () => {
              if (pptxSource) {
                setPptxOpen(true);
                return;
              }
              if (window.sapira?.openPptx) {
                const picked = await window.sapira.openPptx();
                if (picked) {
                  setPptxSource({ name: picked.name, path: picked.path, data: picked.data });
                  setPptxOpen(true);
                }
              } else {
                pptxInputRef.current?.click();
              }
            }}
            onOpenAudioLab={() => setAudioLabOpen(true)}
            onOpenVoiceMemo={() => setVoiceMemoOpen(true)}
            onOpenVideoRecorder={() => setVideoRecorderOpen(true)}
            onOpenClips={() => setMomentsModal({ open: true, tab: 'clips' })}
            onPreviewGeneratedPdf={(name, data) => {
              setPdfSource({ name, key: `work:${name}:${Date.now()}`, data });
              setPdfOpen(true);
            }}
            onClose={() => setWorkOpen(false)}
          />
        )}

        {pdfOpen && (
          <PdfReaderModal
            open={pdfOpen}
            source={pdfSource}
            language={settings.language}
            interfaceMode={settings.interfaceMode}
            onToggleInterfaceMode={() =>
              handleSettingChange('interfaceMode', settings.interfaceMode === 'pure' ? 'classic' : 'pure')
            }
            activeTrackTitle={currentTrack ? audioMeta.title || currentTrack.name : null}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            onPickAnotherPdf={async () => {
              if (window.sapira) {
                const picked = await window.sapira.openPdf();
                if (picked) {
                  setPdfSource({
                    name: picked.name,
                    key: picked.path,
                    data: picked.data,
                  });
                }
              } else {
                pdfInputRef.current?.click();
              }
            }}
            onClose={() => setPdfOpen(false)}
          />
        )}

        {pptxOpen && (
          <PptxViewerModal
            open={pptxOpen}
            source={pptxSource}
            language={settings.language}
            interfaceMode={settings.interfaceMode}
            onToggleInterfaceMode={() =>
              handleSettingChange('interfaceMode', settings.interfaceMode === 'pure' ? 'classic' : 'pure')
            }
            fontLoaderEnabled
            onOpenAnother={async () => {
              if (window.sapira?.openPptx) {
                const picked = await window.sapira.openPptx();
                if (picked) {
                  setPptxSource({
                    name: picked.name,
                    path: picked.path,
                    data: picked.data,
                  });
                }
              } else {
                pptxInputRef.current?.click();
              }
            }}
            onClose={() => setPptxOpen(false)}
          />
        )}

        {epubOpen && (
          <EpubReaderModal
            open={epubOpen}
            source={epubSource}
            language={settings.language}
            interfaceMode={settings.interfaceMode}
            onToggleInterfaceMode={() =>
              handleSettingChange('interfaceMode', settings.interfaceMode === 'pure' ? 'classic' : 'pure')
            }
            activeTrackTitle={currentTrack ? audioMeta.title || currentTrack.name : null}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            onOpenCatalog={() => {
              setEpubOpen(false);
              setEbookCatalogOpen(true);
            }}
            onOpenAnother={async () => {
              if (window.sapira?.openEpub) {
                const picked = await window.sapira.openEpub();
                if (picked) {
                  setEpubSource({
                    name: picked.name,
                    path: picked.path,
                    data: picked.data,
                  });
                }
              } else {
                epubInputRef.current?.click();
              }
            }}
            onClose={() => setEpubOpen(false)}
          />
        )}

        {voiceMemoOpen && (
          <VoiceMemoModal
            open={voiceMemoOpen}
            language={settings.language}
            onPlayTake={(blob, name) => {
              const url = URL.createObjectURL(blob);
              const track: MediaTrack = {
                id: `memo_${Date.now().toString(36)}`,
                name,
                ext: '.webm',
                path: url,
                url,
                kind: 'audio',
                size: blob.size,
                isObjectUrl: true,
              };
              appendTracks([track], true);
              setVoiceMemoOpen(false);
            }}
            onClose={() => setVoiceMemoOpen(false)}
          />
        )}

        {videoRecorderOpen && (
          <VideoRecorderModal
            open={videoRecorderOpen}
            language={settings.language}
            activeVideoElement={mediaRef.current instanceof HTMLVideoElement ? mediaRef.current : null}
            canCaptureActiveVideo={Boolean(isVideoMode && currentTrack && !currentTrack.isRemote)}
            onAddClipToQueue={(blob, name) => {
              const url = URL.createObjectURL(blob);
              const track: MediaTrack = {
                id: `vrec_${Date.now().toString(36)}`,
                name,
                ext: '.webm',
                path: url,
                url,
                kind: 'video',
                size: blob.size,
                isObjectUrl: true,
              };
              appendTracks([track], true);
            }}
            onClose={() => setVideoRecorderOpen(false)}
          />
        )}

        {youTubeStreamOpen && (
          <YouTubeStreamModal
            open={youTubeStreamOpen}
            language={settings.language}
            onPauseMainPlayer={() => {
              if (mediaRef.current && !mediaRef.current.paused) {
                mediaRef.current.pause();
              }
            }}
            onClose={() => setYouTubeStreamOpen(false)}
          />
        )}

        {bigScreenHubOpen && (
          <BigScreenHub
            open={bigScreenHubOpen}
            remoteNavigation={remoteNavigation}
            language={settings.language}
            currentTrackTitle={audioMeta.title || currentTrack?.name || null}
            isPlaying={isPlaying}
            isFullscreen={isFullscreen}
            queueCount={queue.length}
            recents={recents}
            onTogglePlay={togglePlay}
            onOpenFiles={handleOpenFiles}
            onOpenMusic={() => {
              setRemoteMusicLibrary(true);
              setLibraryOpen(true);
            }}
            onOpenLibrary={() => {
              setRemoteMusicLibrary(false);
              setLibraryOpen(true);
            }}
            onOpenRadio={() => {
              setStreamModalOpen('radio');
            }}
            onOpenJamendo={() => {
              openJamendo();
            }}
            onOpenCinema={() => {
              setCinemaCatalogOpen(true);
            }}
            onOpenPodcast={() => {
              openStories();
            }}
            onOpenQueue={handleToggleQueueDrawer}
            onCycleTheme={() => {
              const idx = SAPIRA_THEMES.findIndex((t) => t.id === settings.theme);
              const next = SAPIRA_THEMES[(idx + 1) % SAPIRA_THEMES.length];
              if (next) handleSettingChange('theme', next.id);
            }}
            onToggleFullscreen={handleToggleFullscreen}
            onOpenRecent={(entry) => {
              void handlePlayRecent(entry);
            }}
            onExitBigScreen={() => {
              setBigScreenMode(false);
              setBigScreenHubOpen(false);
            }}
            onCloseHub={closeBigScreenHub}
          />
        )}
        {codecLibraryOpen && (
          <CodecLibraryModal
            open={codecLibraryOpen}
            language={settings.language}
            onClose={() => setCodecLibraryOpen(false)}
          />
        )}
      </Suspense>

      <AppUpdate
        language={settings.language}
        interfaceMode={settings.interfaceMode}
        busy={isPlaying || isFullscreen || settingsOpen || whatsNewOpen}
        manual={updateCheck}
        onOpenWhatsNew={() => setWhatsNewOpen(true)}
      />

      <WhatsNewModal
        open={whatsNewOpen}
        version={appVersion}
        language={settings.language}
        interfaceMode={settings.interfaceMode}
        showBass={Boolean(settings.showBassOnWelcome)}
        onOpenUpdates={() => setUpdateCheck((n) => n + 1)}
        onClose={() => setWhatsNewOpen(false)}
      />

      {shutterKey && <div key={shutterKey} className="shutter-flash" />}


      {dragActive && (
        <div className="drop-overlay">
          <SapiraLogo size={54} />
          <div className="drop-overlay-title">Drop media or subtitles into Sapira Media Player</div>
          <div className="drop-overlay-sub">
            MP4 · MKV · AVI · MOV · WMV · FLAC · MP3 · WAV · .SRT / .VTT / .ASS
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
