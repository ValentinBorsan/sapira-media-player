export type MediaKind = 'video' | 'audio' | 'image';
export type RepeatMode = 'off' | 'all' | 'one';
export type AspectMode = 'fit' | 'fill' | '16:9' | '21:9';
export type SubtitleSize = 'sm' | 'md' | 'lg';

export interface AudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  year?: string;
  coverDataUrl?: string;
}

export type AdaptivePipelineMode =
  | 'direct'
  | 'remux'
  | 'hw-transcode'
  | 'sw-transcode'
  | 'lossless-audio';

export interface SapiraEngineConfig {
  videoCodec: string;
  audioCodec: string;
  profile: 'auto' | 'studio' | 'eco';
  hdrTonemap: boolean;
  cinemaDownmix: boolean;
  customFfmpegPath: string | null;
}

export interface CodecLibraryEntry {
  id: string;
  name: string;
  kind: 'video' | 'audio';
  tier: 'adaptive' | 'gpu' | 'cpu' | 'lossless' | 'lossy';
  available: boolean;
  note: string;
}

export interface CodecLibrarySnapshot {
  ffmpegPath: string | null;
  config: SapiraEngineConfig;
  videoCodecs: CodecLibraryEntry[];
  audioCodecs: CodecLibraryEntry[];
}

export interface TvRemoteSessionInfo {
  running: boolean;
  url: string;
  host: string;
  port: number;
  qrDataUrl: string;
}

export interface AdaptiveEngineCapabilities {
  engineName: 'Sapira Adaptive Engine';
  engineVersion: string;
  ffmpegAvailable: boolean;
  platform: string;
  preferredVideoEncoder: string;
  preferredEncoderLabel: string;
  availableHwEncoders: string[];
  hwDecodeAccel?: string | null;
  nativeHevcSupported: boolean;
  hdrTonemapSupported?: boolean;
  flacEncoderAvailable: boolean;
  cinemaDownmixAvailable?: boolean;
}

export interface ProbedAudioTrack {
  trackIndex: number;
  streamIndex: number;
  codec: string;
  channels: number;
  sampleRate?: number;
  bitDepth?: number;
  language?: string;
  title?: string;
}

export interface ProbedSubtitleTrack {
  trackIndex: number;
  streamIndex: number;
  codec: string;
  language?: string;
  title?: string;
}

export interface ProbedChapter {
  start: number;
  end: number;
  title: string;
}

export interface VideoAdjustments {
  brightness: number; // 50..150 (%)
  contrast: number;   // 50..150 (%)
  saturation: number; // 0..200 (%)
  zoom: number;       // 1..2 (x)
  rotation: 0 | 90 | 180 | 270;
  mirror: boolean;
  ambilight: boolean;
}

export interface MediaProbeResult {
  ffmpegAvailable: boolean;
  duration: number;
  formatName?: string;
  bitRate?: number;
  videoCodec?: string;
  width?: number;
  height?: number;
  fps?: number;
  hdrFormat?: 'HDR10' | 'HLG' | '10-bit';
  hiResBadge?: string;
  audioTracks: ProbedAudioTrack[];
  subtitleTracks: ProbedSubtitleTrack[];
  chapters: ProbedChapter[];
  needsTranscode: boolean;
  canCopyVideo: boolean;
  useLosslessAudio?: boolean;
  cinemaDownmix?: boolean;
  targetBitrateKbps?: number;
  targetSampleRate?: number;
  pipelineMode?: AdaptivePipelineMode;
  videoReason?: string;
  audioReason?: string;
  engineReason?: string;
  encoderLabel?: string;
}

export interface AbLoopState {
  a: number | null;
  b: number | null;
}

export interface ResolvedExternalStream {
  ok: boolean;
  streamUrl?: string;
  muxKey?: string;
  copyVideo?: boolean;
  title?: string;
  artist?: string;
  thumbnail?: string;
  duration?: number;
  isHls?: boolean;
  kind?: MediaKind;
  missingYtDlp?: boolean;
  error?: string;
}

export interface LyricLine {
  time: number;
  text: string;
}

export type SleepTimerOption = 0 | 15 | 30 | 45 | 60 | 'eot';

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

export interface SubtitleFilePayload {
  path: string;
  name: string;
  content: string;
}

export interface OnlineSubtitleResult {
  id: string;
  provider: 'podnapisi' | 'opensubtitles';
  title: string;
  release: string;
  language: string;
  downloads: number;
  hashMatch: boolean;
  fileId?: number;
  downloadUrl?: string;
}

export interface OnlineSubtitleSearchResponse {
  ok: boolean;
  query: string;
  movieHash: string | null;
  hasOpenSubtitlesKey: boolean;
  results: OnlineSubtitleResult[];
  warnings: string[];
}

export interface OnlineSubtitleDownloadResponse {
  ok: boolean;
  name?: string;
  content?: string;
  savedPath?: string;
  error?: string;
}

export interface ScannedFolder {
  path: string;
  name: string;
  items: ScannedMediaFile[];
}

export interface ScannedMediaFile {
  path: string;
  name: string;
  ext: string;
  kind: MediaKind;
  size: number;
}

export interface MediaTrack {
  id: string;
  name: string;
  path: string;
  url: string;
  ext: string;
  kind: MediaKind;
  size: number;
  isObjectUrl?: boolean;
  isRemote?: boolean;
  isHls?: boolean;
  sourceUrl?: string;
  resolvedAt?: number;
  muxKey?: string;
  muxCopyVideo?: boolean;
  remoteDuration?: number;
  remoteArtist?: string;
  remoteCoverUrl?: string;
  remoteFallbacks?: string[];
  remoteCountry?: string;
  /** On-demand catalog source (finite tracks, not live radio). */
  remoteSource?: 'jamendo' | 'podcast' | 'audiobook' | 'openverse';
  remoteLicenseUrl?: string;
  remoteLicenseType?: string;
  remotePageUrl?: string;
  /** Optional Stories metadata (Podcast / Audiobook) — populated strictly from real provider fields */
  remoteShowTitle?: string;
  remoteDescription?: string;
  remotePublishedAt?: number;
  remoteNarrator?: string;
  remoteBookId?: string;
  remoteChapterIndex?: number;
  remoteChapterCount?: number;
  remoteBookTotalDurationSec?: number;
}

export interface ScannedPdfFile {
  path: string;
  name: string;
  size: number;
}

export interface ScannedLibraryBatch {
  media: ScannedMediaFile[];
  pdfs: ScannedPdfFile[];
  limitReached: boolean;
}

export interface ScannedLibraryFolder extends ScannedLibraryBatch {
  path: string;
  name: string;
}

export interface SapiraBridge {
  platform: string;
  isWindowsStore?: boolean;
  getAppVersion: () => Promise<string>;
  getAppIdentity?: () => Promise<{ standaloneDesk: boolean; version: string }>;
  checkUpdate: () => Promise<import('../../electron/appUpdates').UpdateStatus>;
  openUpdate: () => Promise<void>;
  installUpdate?: () => Promise<{ ok: boolean; error?: string }>;
  onUpdateProgress?: (
    callback: (ev: import('../../electron/appUpdates').UpdateProgressEvent) => void
  ) => () => void;
  openFiles: () => Promise<ScannedMediaFile[]>;
  openFolder: () => Promise<ScannedFolder | null>;
  openLibraryFiles: () => Promise<ScannedLibraryBatch>;
  openLibraryFolder: () => Promise<ScannedLibraryFolder | null>;
  loadLibrary: () => Promise<{
    records: unknown[];
    order: string[];
    folders: Array<{ path: string; name: string }>;
  }>;
  saveLibrary: (payload: {
    records: unknown[];
    order: string[];
    folders: Array<{ path: string; name: string }>;
  }) => Promise<boolean>;
  rescanLibraryFolders: (folderPaths: string[]) => Promise<ScannedLibraryBatch>;
  inspectDroppedMedia: () => Promise<ScannedMediaFile[]>;
  toMediaUrl: (filePath: string) => string;
  probeMedia: (filePath: string) => Promise<MediaProbeResult>;
  getEngineCapabilities?: () => Promise<AdaptiveEngineCapabilities>;
  getCodecLibrary?: () => Promise<CodecLibrarySnapshot>;
  setEngineConfig?: (patch: Partial<SapiraEngineConfig>) => Promise<CodecLibrarySnapshot>;
  pickCustomFfmpeg?: () => Promise<CodecLibrarySnapshot | null>;
  getTranscodeUrl: (params: {
    filePath: string;
    kind: MediaKind;
    startSeconds?: number;
    audioTrackIndex?: number;
    copyVideo?: boolean;
    losslessAudio?: boolean;
    cinemaDownmix?: boolean;
    targetBitrateKbps?: number;
    targetSampleRate?: number;
    hdrFormat?: string;
    isHdr?: boolean;
  }) => Promise<string>;
  extractEmbeddedSubtitle: (
    filePath: string,
    subTrackIndex: number
  ) => Promise<string | null>;
  toggleFullscreen: () => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  toggleAlwaysOnTop: () => Promise<boolean>;
  isAlwaysOnTop: () => Promise<boolean>;
  toggleMiniMode: () => Promise<boolean>;
  isMiniMode: () => Promise<boolean>;
  readAudioMetadata: (filePath: string) => Promise<AudioMetadata>;
  openSubtitle: () => Promise<SubtitleFilePayload | null>;
  findSubtitleForVideo: (videoPath: string, preferredLang?: string) => Promise<SubtitleFilePayload | null>;
  searchOnlineSubtitles?: (payload: {
    query: string;
    filePath?: string;
    language: string;
  }) => Promise<OnlineSubtitleSearchResponse>;
  downloadOnlineSubtitle?: (payload: {
    provider: 'podnapisi' | 'opensubtitles';
    id: string;
    fileId?: number;
    language: string;
    videoPath?: string;
    saveAlongside?: boolean;
  }) => Promise<OnlineSubtitleDownloadResponse>;
  getOnlineSubtitlesConfig?: () => Promise<{ openSubtitlesApiKey: string }>;
  saveOnlineSubtitlesConfig?: (patch: {
    openSubtitlesApiKey?: string;
  }) => Promise<{ openSubtitlesApiKey: string }>;
  openLyrics: () => Promise<SubtitleFilePayload | null>;
  openPdf: () => Promise<{ path: string; name: string; data: Uint8Array } | null>;
  openPptx?: () => Promise<{ path: string; name: string; data: Uint8Array } | null>;
  openEpub?: () => Promise<{ path: string; name: string; data: Uint8Array } | null>;
  readApprovedPdf: (pdfPath: string) => Promise<{ path: string; name: string; data: Uint8Array } | null>;
  fetchPodcastFeed: (feedUrl: string) => Promise<{ ok: boolean; xml?: string; error?: string }>;
  fetchEpub?: (epubUrl: string) => Promise<{ ok: boolean; data?: Uint8Array; error?: string }>;
  listUserPlugins: () => Promise<import('../../electron/pluginGuard').UserPluginManifest[]>;
  installUserPlugin: () => Promise<
    import('../../electron/pluginGuard').PluginValidationResult & { canceled?: boolean }
  >;
  uninstallUserPlugin: (pluginId: string) => Promise<boolean>;
  exportPluginTemplate: () => Promise<boolean>;
  findLyricsForAudio: (audioPath: string) => Promise<SubtitleFilePayload | null>;
  saveEditedImage: (payload: { data: Uint8Array; name: string; format: 'png' | 'jpg' | 'webp' }) => Promise<boolean>;
  scanListSessions?: () => Promise<Array<{ id: string; title: string; revision: number; pageCount: number; updatedAt: number }>>;
  scanLoadSession?: (sessionId: string) => Promise<string>;
  scanSaveSession?: (payload: { sessionId: string; json: string; expectedSha256?: string }) => Promise<{ sha256: string }>;
  scanDeleteSession?: (sessionId: string) => Promise<boolean>;
  scanSaveAsset?: (payload: { sessionId: string; assetId: string; data: Uint8Array }) => Promise<{ sha256: string; byteLength: number }>;
  scanGetOcrStatus?: () => Promise<{ available: boolean; languages: string[]; engineVersion: string }>;
  scanRunOcr?: (payload: { imageData: Uint8Array; languages: string[] }) => Promise<{ engineVersion: string; languages: string[]; meanConfidence: number | null; rawWords: Array<{ text: string; confidence: number | null; bbox: { x0: number; y0: number; x1: number; y1: number }; blockIndex: number; lineIndex: number }> }>;
  scanCancelOcr?: () => Promise<boolean>;
  scanSaveExport?: (payload: { data: Uint8Array; name: string; format: 'pdf' | 'txt' }) => Promise<{ canceled: true } | { canceled: false; filePath: string; fileName: string; byteLength: number; sha256: string }>;
  scanSaveExportImages?: (payload: { files: Array<{ name: string; data: Uint8Array }> }) => Promise<{ canceled: true } | { canceled: false; directoryPath: string; files: Array<{ fileName: string; byteLength: number; sha256: string }> }>;
  scanReadAsset?: (payload: { sessionId: string; assetId: string }) => Promise<Uint8Array>;
  readBundledPdfFont?: (fileName: string) => Promise<Uint8Array>;
  publishingArtifact?: (id: string, action: 'check' | 'open' | 'reveal') => Promise<'ok' | 'missing' | 'changed' | 'unavailable'>;
  saveBooksPublishingExport?: (payload: { data: Uint8Array; name: string; format: 'epub' | 'pdf' | 'json' }) => Promise<{ canceled: true } | { canceled: false; filePath: string; size: number; sha256: string; receiptId?: string }>;
  saveScreenshot: (payload: {
    dataUrl: string;
    trackName: string;
    timestamp: string;
  }) => Promise<{ ok: boolean; filePath?: string }>;
  exportM3u: (payload: {
    name: string;
    paths: string[];
  }) => Promise<{ ok: boolean; filePath?: string }>;
  importM3u: () => Promise<{ name: string; items: ScannedMediaFile[] } | null>;
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  close: () => Promise<void>;
  clipboardReadText: () => Promise<string>;
  clipboardWriteText: (text: string) => Promise<void>;
  checkYtDlp: () => Promise<boolean>;
  resolveExternalStream: (
    url: string,
    preferAudio?: boolean
  ) => Promise<ResolvedExternalStream>;
  onFullscreenChange: (callback: (isFullscreen: boolean) => void) => () => void;
  startTvRemote?: () => Promise<TvRemoteSessionInfo | { error: string }>;
  stopTvRemote?: () => Promise<boolean>;
  getTvRemoteStatus?: () => Promise<TvRemoteSessionInfo | null>;
  updateTvRemoteState?: (state: Record<string, unknown>) => Promise<boolean>;
  onTvRemoteCommand?: (callback: (action: string) => void) => () => void;
  onOpenFiles: (callback: (items: ScannedMediaFile[]) => void) => () => void;
  onOpenSapiraBookProject: (callback: (payload: SapiraBookProjectOpenPayload) => void) => () => void;
  updateDeskMenuContext?: (ctx: Record<string, unknown>) => Promise<boolean>;
  onDeskMenuCommand?: (callback: (commandId: string) => void) => () => void;
  printListPrinters?: () => Promise<Array<{
    deviceId: string;
    displayName: string;
    isDefault: boolean;
    availability: 'available' | 'unknown';
    capabilities: {
      duplex: 'supported' | 'unsupported' | 'unknown';
      color: 'supported' | 'unsupported' | 'unknown';
      hardwareMargins: 'supported' | 'unsupported' | 'unknown';
    };
  }>>;
  printDispatchPdf?: (payload: {
    pdfBytes: Uint8Array;
    pageImages: string[];
    pageRects: { x:number; y:number; width:number; height:number }[];
    sheetWidthMm?: number;
    sheetHeightMm?: number;
    deviceName?: string;
    copies: number;
    landscape: boolean;
  }) => Promise<{ status: 'accepted' | 'cancelled' | 'unknown' | 'failed'; message?: string }>;
}

export interface SapiraBookProjectOpenPayload {
  name: string;
  bytes?: Uint8Array;
  error?: 'file-too-large' | 'file-unreadable';
}

declare global {
  interface Window {
    sapira?: SapiraBridge;
  }
}
