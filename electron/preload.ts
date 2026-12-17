/// <reference lib="dom" />
import { contextBridge, ipcRenderer, webUtils } from 'electron';

export interface ScannedMediaFile {
  path: string;
  name: string;
  ext: string;
  kind: 'video' | 'audio' | 'image';
  size: number;
}

interface ScannedFolder {
  path: string;
  name: string;
  items: ScannedMediaFile[];
}

export interface AudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  year?: string;
  coverDataUrl?: string;
}

export interface SubtitleFilePayload {
  path: string;
  name: string;
  content: string;
}

let droppedMedia: Promise<ScannedMediaFile[]> = Promise.resolve([]);
window.addEventListener('drop', (event) => {
  if (!event.isTrusted || !event.dataTransfer) return;
  const paths = Array.from(event.dataTransfer.files, (file) => webUtils.getPathForFile(file)).filter(Boolean);
  droppedMedia = paths.length
    ? ipcRenderer.invoke('media:inspectDroppedPaths', paths).catch(() => [])
    : Promise.resolve([]);
}, true);

const sapiraApi = {
  platform: process.platform,
  isWindowsStore: Boolean(process.windowsStore),
  getAppVersion: () => ipcRenderer.invoke('app:version'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  openUpdate: () => ipcRenderer.invoke('update:open'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateProgress: (callback: (ev: Record<string, unknown>) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: Record<string, unknown>) =>
      callback(payload);
    ipcRenderer.on('update:progress', listener);
    return () => {
      ipcRenderer.removeListener('update:progress', listener);
    };
  },
  openFiles: (): Promise<ScannedMediaFile[]> => ipcRenderer.invoke('dialog:openFiles'),
  openFolder: (): Promise<ScannedFolder | null> => ipcRenderer.invoke('dialog:openFolder'),
  openLibraryFiles: (): Promise<{
    media: ScannedMediaFile[];
    pdfs: Array<{ path: string; name: string; size: number }>;
    limitReached: boolean;
  }> => ipcRenderer.invoke('dialog:openLibraryFiles'),
  openLibraryFolder: (): Promise<{
    path: string;
    name: string;
    media: ScannedMediaFile[];
    pdfs: Array<{ path: string; name: string; size: number }>;
    limitReached: boolean;
  } | null> => ipcRenderer.invoke('dialog:openLibraryFolder'),
  loadLibrary: (): Promise<{
    records: unknown[];
    order: string[];
    folders: Array<{ path: string; name: string }>;
  }> => ipcRenderer.invoke('library:load'),
  saveLibrary: (payload: {
    records: unknown[];
    order: string[];
    folders: Array<{ path: string; name: string }>;
  }): Promise<boolean> => ipcRenderer.invoke('library:save', payload),
  rescanLibraryFolders: (folderPaths: string[]): Promise<{
    media: ScannedMediaFile[];
    pdfs: Array<{ path: string; name: string; size: number }>;
    limitReached: boolean;
  }> => ipcRenderer.invoke('library:rescanFolders', folderPaths),
  inspectDroppedMedia: (): Promise<ScannedMediaFile[]> => droppedMedia,
  toMediaUrl: (filePath: string): string =>
    `sapira-media://local/?path=${encodeURIComponent(filePath)}`,
  probeMedia: (filePath: string) => ipcRenderer.invoke('media:probe', filePath),
  getEngineCapabilities: () => ipcRenderer.invoke('media:getEngineCapabilities'),
  getCodecLibrary: () => ipcRenderer.invoke('media:getCodecLibrary'),
  setEngineConfig: (patch: Record<string, unknown>) =>
    ipcRenderer.invoke('media:setEngineConfig', patch),
  pickCustomFfmpeg: () => ipcRenderer.invoke('media:pickCustomFfmpeg'),
  getTranscodeUrl: (params: {
    filePath: string;
    kind: 'video' | 'audio';
    startSeconds?: number;
    audioTrackIndex?: number;
    copyVideo?: boolean;
    losslessAudio?: boolean;
    cinemaDownmix?: boolean;
    targetBitrateKbps?: number;
    targetSampleRate?: number;
    hdrFormat?: string;
    isHdr?: boolean;
  }): Promise<string> => ipcRenderer.invoke('media:getTranscodeUrl', params),
  extractEmbeddedSubtitle: (
    filePath: string,
    subTrackIndex: number
  ): Promise<string | null> =>
    ipcRenderer.invoke('subtitle:extractEmbedded', { filePath, subTrackIndex }),
  toggleFullscreen: (): Promise<boolean> => ipcRenderer.invoke('window:toggleFullscreen'),
  isFullscreen: (): Promise<boolean> => ipcRenderer.invoke('window:isFullscreen'),
  toggleAlwaysOnTop: (): Promise<boolean> => ipcRenderer.invoke('window:toggleAlwaysOnTop'),
  isAlwaysOnTop: (): Promise<boolean> => ipcRenderer.invoke('window:isAlwaysOnTop'),
  toggleMiniMode: (): Promise<boolean> => ipcRenderer.invoke('window:toggleMiniMode'),
  isMiniMode: (): Promise<boolean> => ipcRenderer.invoke('window:isMiniMode'),
  readAudioMetadata: (filePath: string): Promise<AudioMetadata> =>
    ipcRenderer.invoke('media:readAudioMetadata', filePath),
  openSubtitle: (): Promise<SubtitleFilePayload | null> =>
    ipcRenderer.invoke('dialog:openSubtitle'),
  findSubtitleForVideo: (videoPath: string, preferredLang?: string): Promise<SubtitleFilePayload | null> =>
    ipcRenderer.invoke('subtitle:findForVideo', { videoPath, preferredLang }),
  searchOnlineSubtitles: (payload: { query: string; filePath?: string; language: string }) =>
    ipcRenderer.invoke('subtitles:onlineSearch', payload),
  downloadOnlineSubtitle: (payload: {
    provider: 'podnapisi' | 'opensubtitles';
    id: string;
    fileId?: number;
    language: string;
    videoPath?: string;
    saveAlongside?: boolean;
  }) => ipcRenderer.invoke('subtitles:onlineDownload', payload),
  getOnlineSubtitlesConfig: () => ipcRenderer.invoke('subtitles:getConfig'),
  saveOnlineSubtitlesConfig: (patch: { openSubtitlesApiKey?: string }) =>
    ipcRenderer.invoke('subtitles:saveConfig', patch),
  openLyrics: (): Promise<SubtitleFilePayload | null> =>
    ipcRenderer.invoke('dialog:openLyrics'),
  openPdf: (): Promise<{ path: string; name: string; data: Uint8Array } | null> =>
    ipcRenderer.invoke('dialog:openPdf'),
  openPptx: (): Promise<{ path: string; name: string; data: Uint8Array } | null> =>
    ipcRenderer.invoke('dialog:openPptx'),
  openEpub: (): Promise<{ path: string; name: string; data: Uint8Array } | null> =>
    ipcRenderer.invoke('dialog:openEpub'),
  readApprovedPdf: (pdfPath: string): Promise<{ path: string; name: string; data: Uint8Array } | null> =>
    ipcRenderer.invoke('pdf:readApproved', pdfPath),
  fetchPodcastFeed: (feedUrl: string): Promise<{ ok: boolean; xml?: string; error?: string }> =>
    ipcRenderer.invoke('podcast:fetchFeed', feedUrl),
  fetchEpub: (epubUrl: string): Promise<{ ok: boolean; data?: Uint8Array; error?: string }> =>
    ipcRenderer.invoke('ebook:fetchEpub', epubUrl),
  listUserPlugins: () => ipcRenderer.invoke('plugins:list'),
  installUserPlugin: () => ipcRenderer.invoke('plugins:install'),
  uninstallUserPlugin: (pluginId: string): Promise<boolean> =>
    ipcRenderer.invoke('plugins:uninstall', pluginId),
  exportPluginTemplate: (): Promise<boolean> => ipcRenderer.invoke('plugins:exportTemplate'),
  findLyricsForAudio: (audioPath: string): Promise<SubtitleFilePayload | null> =>
    ipcRenderer.invoke('lyrics:findForAudio', audioPath),
  saveEditedImage: (payload: { data: Uint8Array; name: string; format: 'png' | 'jpg' | 'webp' }): Promise<boolean> => ipcRenderer.invoke('media:saveEditedImage', payload),
  saveScreenshot: (payload: {
    dataUrl: string;
    trackName: string;
    timestamp: string;
  }): Promise<{ ok: boolean; filePath?: string }> =>
    ipcRenderer.invoke('media:saveScreenshot', payload),
  exportM3u: (payload: {
    name: string;
    paths: string[];
  }): Promise<{ ok: boolean; filePath?: string }> =>
    ipcRenderer.invoke('playlist:exportM3u', payload),
  importM3u: (): Promise<{ name: string; items: ScannedMediaFile[] } | null> =>
    ipcRenderer.invoke('playlist:importM3u'),
  minimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  maximize: (): Promise<void> => ipcRenderer.invoke('window:maximize'),
  close: (): Promise<void> => ipcRenderer.invoke('window:close'),
  clipboardReadText: (): Promise<string> => ipcRenderer.invoke('clipboard:readText'),
  clipboardWriteText: (text: string): Promise<void> =>
    ipcRenderer.invoke('clipboard:writeText', text),
  checkYtDlp: (): Promise<boolean> => ipcRenderer.invoke('stream:checkYtDlp'),
  resolveExternalStream: (url: string, preferAudio?: boolean) =>
    ipcRenderer.invoke('stream:resolveExternal', { url, preferAudio }),
  onFullscreenChange: (callback: (isFullscreen: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: boolean) => callback(value);
    ipcRenderer.on('window:fullscreenChanged', listener);
    return () => {
      ipcRenderer.removeListener('window:fullscreenChanged', listener);
    };
  },
  startTvRemote: () => ipcRenderer.invoke('remote:start'),
  stopTvRemote: () => ipcRenderer.invoke('remote:stop'),
  getTvRemoteStatus: () => ipcRenderer.invoke('remote:status'),
  updateTvRemoteState: (state: Record<string, unknown>) =>
    ipcRenderer.invoke('remote:updateState', state),
  onTvRemoteCommand: (callback: (action: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, action: string) => callback(action);
    ipcRenderer.on('remote:command', listener);
    return () => {
      ipcRenderer.removeListener('remote:command', listener);
    };
  },
  onOpenFiles: (callback: (items: ScannedMediaFile[]) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, items: ScannedMediaFile[]) =>
      callback(items);
    ipcRenderer.on('media:openFiles', listener);
    return () => {
      ipcRenderer.removeListener('media:openFiles', listener);
    };
  },
};

contextBridge.exposeInMainWorld('sapira', sapiraApi);
