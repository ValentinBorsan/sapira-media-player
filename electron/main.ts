import { showConnect } from './connect';
import {
  listInstalledUserPlugins,
  SAMPLE_USER_PLUGIN_TEMPLATE,
  validateUserPluginRaw,
} from './pluginGuard';
import { checkAppUpdate, openAppUpdate } from './appUpdates';
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, protocol, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { readAudioMetadata } from './audioMetadata';
import { decodeImage } from './imageDecoder';
import { browserImageTypes, convertedImageExtensions, imageExtensions } from './imageFormats';
import {
  buildTranscodeStreamUrl,
  extractEmbeddedSubtitle,
  probeMediaFile,
  getFfmpegPath,
  isResolvedStream,
  registerResolvedStream,
  stopTranscodeEngine,
} from './ffmpegEngine';
import { findYtDlpPath, resolveExternalStream } from './streamResolver';

const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mkv',
  '.webm',
  '.mov',
  '.m4v',
  '.avi',
  '.flv',
  '.wmv',
  '.mpg',
  '.mpeg',
  '.m2ts',
  '.mts',
  '.ts',
  '.vob',
  '.3gp',
  '.ogv',
  '.asf',
  '.divx',
  '.rmvb',
]);

const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.ogg',
  '.oga',
  '.m4a',
  '.aac',
  '.opus',
  '.wma',
  '.aiff',
  '.aif',
  '.alac',
  '.ape',
  '.wv',
  '.mka',
  '.ac3',
  '.dts',
  '.amr',
]);

const SUBTITLE_EXTENSIONS = new Set(['.srt', '.vtt', '.ass', '.ssa', '.sub']);

const IMAGE_EXTENSIONS = imageExtensions.map((ext) => `.${ext}`);

const MIME_TYPES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(browserImageTypes).map(([ext, mime]) => [`.${ext}`, mime])),
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.flv': 'video/x-flv',
  '.wmv': 'video/x-ms-wmv',
  '.mpg': 'video/mpeg',
  '.mpeg': 'video/mpeg',
  '.m2ts': 'video/mp2t',
  '.mts': 'video/mp2t',
  '.ts': 'video/mp2t',
  '.vob': 'video/mpeg',
  '.3gp': 'video/3gpp',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.wma': 'audio/x-ms-wma',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.mka': 'audio/x-matroska',
  '.ac3': 'audio/ac3',
};

interface ScannedMediaFile {
  path: string;
  name: string;
  ext: string;
  kind: 'video' | 'audio' | 'image';
  size: number;
}

const STREAM_HIGH_WATER_MARK = 512 * 1024; // 512 KB chunks for fast 4K/FLAC seeking & buffering

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
if (process.platform === 'win32') {
  app.setAppUserModelId('org.sapira.mediaplayer');
}
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  app.commandLine.appendSwitch(
    'enable-features',
    'VaapiVideoDecodeLinuxGL,VaapiVideoDecoder,PlatformHEVCDecoderSupport'
  );
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'sapira-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,

    },
  },
]);

let mainWindow: BrowserWindow | null = null;
const pendingOpenPaths: string[] = [];
let isMiniMode = false;
let savedNormalBounds: Electron.Rectangle | null = null;
let savedAlwaysOnTopBeforeMini = false;

function getMediaKind(filePath: string): ScannedMediaFile['kind'] | null {
  const ext = path.extname(filePath).toLowerCase();
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (AUDIO_EXTENSIONS.has(ext)) return 'audio';
  if (IMAGE_EXTENSIONS.includes(ext)) return 'image';
  return null;
}

const approvedMedia = new Map<string, string>();
const verifiedMediaCache = new Map<string, { filePath: string; size: number; expiresAt: number }>();
let approvalsReady: Promise<void> = Promise.resolve();
let persistChain: Promise<void> = Promise.resolve();

function normalizePathKey(filePath: string): string {
  const resolved = path.resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function sameFilePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function mediaApprovalFile() {
  return path.join(app.getPath('userData'), 'approved-media.json');
}

function libraryStoreFile() {
  return path.join(app.getPath('userData'), 'sapira-library.json');
}

function userPluginsDir() {
  return path.join(app.getPath('userData'), 'plugins');
}

let libraryWriteChain: Promise<void> = Promise.resolve();
const approvedLibraryFolders = new Set<string>();

async function restoreMediaApprovals(): Promise<void> {
  try {
    const raw = await fs.promises.readFile(mediaApprovalFile(), 'utf8');
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (Array.isArray(entry) && entry.length === 2 &&
          typeof entry[0] === 'string' && typeof entry[1] === 'string' &&
          path.isAbsolute(entry[0]) && path.isAbsolute(entry[1])) {
        const key = normalizePathKey(entry[0]);
        if (!approvedMedia.has(key)) {
          approvedMedia.set(key, entry[1]);
        }
      }
    }
  } catch {
    // First launch or an unreadable approvals file.
  }
}

function persistMediaApprovalsAsync(): void {
  const snapshot = JSON.stringify([...approvedMedia]);
  persistChain = persistChain
    .catch(() => {})
    .then(async () => {
      try {
        const target = mediaApprovalFile();
        const tmp = `${target}.tmp`;
        await fs.promises.writeFile(tmp, snapshot, { mode: 0o600 });
        await fs.promises.rename(tmp, target);
      } catch (error) {
        console.warn('[media] could not persist file approvals', error);
      }
    });
}

function authorizedMediaPath(filePath: string): string | null {
  const key = normalizePathKey(filePath);
  const approved = approvedMedia.get(key);
  if (!approved) return null;
  try {
    const real = fs.realpathSync(path.resolve(filePath));
    return sameFilePath(real, approved) && fs.statSync(approved).isFile() ? approved : null;
  } catch {
    return null;
  }
}

async function authorizedMediaStatAsync(filePath: string): Promise<{ filePath: string; size: number } | null> {
  await approvalsReady;
  const key = normalizePathKey(filePath);
  const approved = approvedMedia.get(key);
  if (!approved) return null;

  const now = Date.now();
  const cached = verifiedMediaCache.get(key);
  if (cached && cached.expiresAt > now && sameFilePath(cached.filePath, approved)) {
    return { filePath: cached.filePath, size: cached.size };
  }

  try {
    const real = await fs.promises.realpath(path.resolve(filePath));
    if (!sameFilePath(real, approved)) return null;
    const stat = await fs.promises.stat(approved);
    if (!stat.isFile()) return null;
    if (verifiedMediaCache.size >= 512) {
      const oldest = verifiedMediaCache.keys().next().value;
      if (oldest) verifiedMediaCache.delete(oldest);
    }
    verifiedMediaCache.set(key, { filePath: approved, size: stat.size, expiresAt: now + 5000 });
    return { filePath: approved, size: stat.size };
  } catch {
    verifiedMediaCache.delete(key);
    return null;
  }
}

function inspectSingleFile(filePath: string): ScannedMediaFile | null {
  const kind = getMediaKind(filePath);
  if (!kind) return null;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return null;
    const ext = path.extname(filePath).toLowerCase();
    const name = path.basename(filePath, ext);
    return {
      path: filePath,
      name,
      ext: ext.slice(1).toUpperCase(),
      kind,
      size: stat.size,
    };
  } catch {
    return null;
  }
}

function approveFilePath(filePath: string): boolean {
  const resolved = path.resolve(filePath);
  const key = normalizePathKey(resolved);
  let canonical: string;
  try {
    canonical = fs.realpathSync(resolved);
  } catch {
    return false;
  }
  const existing = approvedMedia.get(key);
  if (!existing || !sameFilePath(existing, canonical)) {
    approvedMedia.set(key, canonical);
    return true;
  }
  return false;
}

interface ScannedPdfFile {
  path: string;
  name: string;
  size: number;
}

function collectLibraryFromPaths(
  inputPaths: string[],
  maxDepth = 8,
  maxItems = 2000
): { media: ScannedMediaFile[]; pdfs: ScannedPdfFile[]; limitReached: boolean } {
  const media: ScannedMediaFile[] = [];
  const pdfs: ScannedPdfFile[] = [];
  const seen = new Set<string>();
  let approvalsChanged = false;
  let limitReached = false;

  const walk = (targetPath: string, depth: number) => {
    if (media.length + pdfs.length >= maxItems) {
      limitReached = true;
      return;
    }
    let stat: fs.Stats;
    try {
      stat = fs.statSync(targetPath);
    } catch {
      return;
    }

    if (stat.isFile()) {
      const resolved = path.resolve(targetPath);
      const key = normalizePathKey(resolved);
      if (seen.has(key)) return;
      const ext = path.extname(resolved).toLowerCase();
      if (ext === '.pdf') {
        if (stat.size > 0 && stat.size <= 160 * 1024 * 1024) {
          if (approveFilePath(resolved)) approvalsChanged = true;
          seen.add(key);
          pdfs.push({ path: resolved, name: path.basename(resolved, ext), size: stat.size });
        }
        return;
      }
      const item = inspectSingleFile(resolved);
      if (item) {
        if (approveFilePath(resolved)) approvalsChanged = true;
        seen.add(key);
        media.push(item);
      }
      return;
    }

    if (stat.isDirectory() && depth < maxDepth) {
      let entries: string[];
      try {
        entries = fs.readdirSync(targetPath).sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
        );
      } catch {
        return;
      }
      for (const entry of entries) {
        if (entry.startsWith('.')) continue;
        walk(path.join(targetPath, entry), depth + 1);
        if (limitReached) return;
      }
    }
  };

  for (const p of inputPaths) {
    walk(p, 0);
    if (limitReached) break;
  }
  if (approvalsChanged) {
    persistMediaApprovalsAsync();
  }
  return { media, pdfs, limitReached };
}

function collectMediaFromPaths(inputPaths: string[], maxDepth = 3): ScannedMediaFile[] {
  const results: ScannedMediaFile[] = [];
  const seen = new Set<string>();
  let approvalsChanged = false;

  const walk = (targetPath: string, depth: number) => {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(targetPath);
    } catch {
      return;
    }

    if (stat.isFile()) {
      const resolved = path.resolve(targetPath);
      const key = normalizePathKey(resolved);
      if (seen.has(key)) return;
      const item = inspectSingleFile(resolved);
      if (item) {
        let canonical: string;
        try { canonical = fs.realpathSync(resolved); } catch { return; }
        const existing = approvedMedia.get(key);
        if (!existing || !sameFilePath(existing, canonical)) {
          approvedMedia.set(key, canonical);
          approvalsChanged = true;
        }
        verifiedMediaCache.set(key, {
          filePath: canonical,
          size: item.size,
          expiresAt: Date.now() + 5000,
        });
        seen.add(key);
        results.push(item);
      }
      return;
    }

    if (stat.isDirectory() && depth < maxDepth) {
      let entries: string[];
      try {
        entries = fs.readdirSync(targetPath).sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
        );
      } catch {
        return;
      }
      for (const entry of entries) {
        if (entry.startsWith('.')) continue;
        walk(path.join(targetPath, entry), depth + 1);
      }
    }
  };

  for (const p of inputPaths) {
    walk(p, 0);
  }
  if (approvalsChanged) {
    persistMediaApprovalsAsync();
  }
  return results;
}

const MEDIA_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, Content-Type',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
};

function registerMediaProtocol() {
  protocol.handle('sapira-media', async (request) => {
    try {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: MEDIA_CORS_HEADERS,
        });
      }

      const url = new URL(request.url);
      const rawPath = url.searchParams.get('path');
      if (!rawPath) {
        return new Response('Missing path parameter', { status: 400, headers: MEDIA_CORS_HEADERS });
      }

      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405, headers: MEDIA_CORS_HEADERS });
      }
      const kind = getMediaKind(rawPath);
      if (!kind) {
        return new Response('Unsupported media type', { status: 403, headers: MEDIA_CORS_HEADERS });
      }
      const verified = await authorizedMediaStatAsync(rawPath);
      if (!verified) {
        return new Response('Media path not authorized or missing', { status: 403, headers: MEDIA_CORS_HEADERS });
      }

      const { filePath, size: fileSize } = verified;
      const ext = path.extname(rawPath).toLowerCase();
      if (kind === 'image' && convertedImageExtensions.has(ext.slice(1))) {
        const headers = { ...MEDIA_CORS_HEADERS, 'Content-Type': 'image/png', 'Cache-Control': 'no-store' };
        if (request.method === 'HEAD') return new Response(null, { headers });
        const png = await decodeImage(filePath, ext.slice(1), url.searchParams.has('thumbnail'), request.signal);
        if (!png) return new Response('Unable to decode this image', { status: 422, headers: MEDIA_CORS_HEADERS });
        return new Response(new Uint8Array(png), { headers });
      }
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const rangeHeader = request.headers.get('range');

      if (request.method === 'HEAD') {
        return new Response(null, {
          status: 200,
          headers: {
            ...MEDIA_CORS_HEADERS,
            'Content-Type': contentType,
            'Content-Length': String(fileSize),
            'Accept-Ranges': 'bytes',
          },
        });
      }

      if (rangeHeader) {
        const invalidRangeResponse = () =>
          new Response('Requested Range Not Satisfiable', {
            status: 416,
            headers: {
              ...MEDIA_CORS_HEADERS,
              'Content-Range': `bytes */${fileSize}`,
            },
          });

        const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
        if (!match || (match[1] === '' && match[2] === '') || fileSize === 0) {
          return invalidRangeResponse();
        }

        let start: number;
        let end: number;

        if (match[1] === '') {
          // RFC 9110 suffix-byte-range-spec: bytes=-N returns the last N bytes
          const suffixLength = Number.parseInt(match[2], 10);
          if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
            return invalidRangeResponse();
          }
          start = Math.max(0, fileSize - suffixLength);
          end = fileSize - 1;
        } else {
          start = Number.parseInt(match[1], 10);
          end =
            match[2] !== ''
              ? Math.min(Number.parseInt(match[2], 10), fileSize - 1)
              : fileSize - 1;
        }

        if (
          !Number.isFinite(start) ||
          !Number.isFinite(end) ||
          start < 0 ||
          start > end ||
          start >= fileSize
        ) {
          return invalidRangeResponse();
        }

        const chunkSize = end - start + 1;
        const nodeStream = fs.createReadStream(filePath, {
          start,
          end,
          highWaterMark: STREAM_HIGH_WATER_MARK,
        });
        const webStream = Readable.toWeb(nodeStream) as ReadableStream;

        return new Response(webStream, {
          status: 206,
          headers: {
            ...MEDIA_CORS_HEADERS,
            'Content-Type': contentType,
            'Content-Length': String(chunkSize),
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
          },
        });
      }

      const nodeStream = fs.createReadStream(filePath, {
        highWaterMark: STREAM_HIGH_WATER_MARK,
      });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;

      return new Response(webStream, {
        status: 200,
        headers: {
          ...MEDIA_CORS_HEADERS,
          'Content-Type': contentType,
          'Content-Length': String(fileSize),
          'Accept-Ranges': 'bytes',
        },
      });
    } catch (error) {
      console.error('[sapira-media] error:', error);
      return new Response('Internal media stream error', { status: 500 });
    }
  });
}

function isDevEnvironment(): boolean {
  if (app.isPackaged || process.env.NODE_ENV === 'production') return false;
  return process.argv.includes('--dev-server') || process.env.SAPIRA_DEV_SERVER === '1';
}

function isAllowedAppUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (isDevEnvironment() && parsed.origin === 'http://localhost:5173') {
      return true;
    }
    if (parsed.protocol === 'file:') {
      const expectedIndex = path.resolve(__dirname, '..', 'dist', 'index.html');
      const actualPath = path.resolve(fileURLToPath(parsed));
      return sameFilePath(actualPath, expectedIndex);
    }
    return false;
  } catch {
    return false;
  }
}

function isTrustedIpcSender(event: Electron.IpcMainInvokeEvent): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;
  const frame = event.senderFrame;
  if (!frame || frame !== mainWindow.webContents.mainFrame) return false;
  return isAllowedAppUrl(frame.url);
}

function handleTrustedIpc<Args extends unknown[], Result>(
  channel: string,
  handler: (event: Electron.IpcMainInvokeEvent, ...args: Args) => Result | Promise<Result>
): void {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isTrustedIpcSender(event)) {
      throw new Error(`Blocked untrusted IPC call on channel: ${channel}`);
    }
    return handler(event, ...(args as Args));
  });
}

function createWindow() {
  const isMac = process.platform === 'darwin';

  const isDev = isDevEnvironment();
  const iconPath = isDev
    ? path.join(__dirname, '..', 'public', 'sapira-logo.png')
    : path.join(__dirname, '..', 'dist', 'sapira-logo.png');

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 740,
    minWidth: 720,
    minHeight: 480,
    backgroundColor: '#04050A',
    title: 'Sapira Media Player',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    trafficLightPosition: isMac ? { x: 16, y: 15 } : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  // Block untrusted popups; open explicit https:// external links in the user's system browser
  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (
      mainWindow &&
      isAllowedAppUrl(mainWindow.webContents.mainFrame.url) &&
      /^https:\/\//i.test(details.url)
    ) {
      shell.openExternal(details.url).catch(() => {});
    }
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    if (!isAllowedAppUrl(navigationUrl)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('will-prevent-unload', (event) => {
    if (!mainWindow) return;
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      message: 'Discard unsaved changes?',
      buttons: ['Keep editing', 'Discard changes'],
      defaultId: 0,
      cancelId: 0,
    });
    if (choice === 1) event.preventDefault();
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    if (pendingOpenPaths.length > 0) {
      const items = collectMediaFromPaths(pendingOpenPaths.splice(0));
      if (items.length > 0) {
        mainWindow?.webContents.send('media:openFiles', items);
      }
    }
  });

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('window:fullscreenChanged', true);
  });

  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('window:fullscreenChanged', false);
  });

  mainWindow.on('close', () => {
    try {
      mainWindow?.webContents.setAudioMuted(true);
    } catch {
      // Ignore
    }
    stopTranscodeEngine();
  });

  mainWindow.on('closed', () => {
    stopTranscodeEngine();
    mainWindow = null;
  });

  // Native Cut / Copy / Paste / Select All context menu when right-clicking inputs or selected text
  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (params.isEditable || params.selectionText.trim().length > 0) {
      const editMenu = Menu.buildFromTemplate([
        { role: 'undo', enabled: params.editFlags.canUndo },
        { role: 'redo', enabled: params.editFlags.canRedo },
        { type: 'separator' },
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll', enabled: params.editFlags.canSelectAll },
      ]);
      editMenu.popup({ window: mainWindow ?? undefined });
    }
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function registerIpcHandlers() {
  handleTrustedIpc('app:version', () => app.getVersion());
  handleTrustedIpc('update:check', checkAppUpdate);
  handleTrustedIpc('update:open', openAppUpdate);
  const videoExtsNoDot = Array.from(VIDEO_EXTENSIONS).map((e) => e.slice(1));
  const imageExtsNoDot = IMAGE_EXTENSIONS.map((ext) => ext.slice(1));
  const audioExtsNoDot = Array.from(AUDIO_EXTENSIONS).map((e) => e.slice(1));

  handleTrustedIpc('dialog:openFiles', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Open Media in Sapira',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'All Supported Media',
          extensions: [...videoExtsNoDot, ...audioExtsNoDot, ...imageExtsNoDot],
        },
        { name: 'Video', extensions: videoExtsNoDot },
        { name: 'Audio', extensions: audioExtsNoDot },
        { name: 'Images', extensions: imageExtsNoDot },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return [];
    return collectMediaFromPaths(result.filePaths);
  });

  handleTrustedIpc('dialog:openFolder', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Open Media Folder in Sapira',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const folderPath = result.filePaths[0];
    return { path: folderPath, name: path.basename(folderPath) || folderPath, items: collectMediaFromPaths([folderPath]) };
  });

  handleTrustedIpc('dialog:openLibraryFiles', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Add Files to Sapira Library',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'All Library Files',
          extensions: [...videoExtsNoDot, ...audioExtsNoDot, ...imageExtsNoDot, 'pdf'],
        },
        { name: 'Audio', extensions: audioExtsNoDot },
        { name: 'Video', extensions: videoExtsNoDot },
        { name: 'Images', extensions: imageExtsNoDot },
        { name: 'PDF Document', extensions: ['pdf'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { media: [], pdfs: [], limitReached: false };
    }
    return collectLibraryFromPaths(result.filePaths, 0, 2000);
  });

  handleTrustedIpc('dialog:openLibraryFolder', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Add Folder to Sapira Library',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const folderPath = result.filePaths[0];
    approvedLibraryFolders.add(path.resolve(folderPath));
    const collected = collectLibraryFromPaths([folderPath], 8, 2000);
    return {
      path: folderPath,
      name: path.basename(folderPath) || folderPath,
      ...collected,
    };
  });

  handleTrustedIpc('library:load', async () => {
    try {
      const raw = await fs.promises.readFile(libraryStoreFile(), 'utf8');
      const parsed = JSON.parse(raw) as {
        records?: unknown[];
        order?: unknown[];
        folders?: Array<{ path?: string; name?: string }>;
      };
      const records = Array.isArray(parsed.records) ? parsed.records : [];
      const order = Array.isArray(parsed.order)
        ? parsed.order.filter((k): k is string => typeof k === 'string')
        : [];
      const folders = Array.isArray(parsed.folders)
        ? parsed.folders.filter(
            (f): f is { path: string; name: string } =>
              Boolean(f) &&
              typeof f.path === 'string' &&
              path.isAbsolute(f.path) &&
              typeof f.name === 'string'
          )
        : [];

      let approvalsChanged = false;
      for (const f of folders) {
        approvedLibraryFolders.add(path.resolve(f.path));
      }
      for (const rec of records) {
        const recPath = (rec as { path?: unknown })?.path;
        if (typeof recPath === 'string' && path.isAbsolute(recPath)) {
          if (approveFilePath(recPath)) approvalsChanged = true;
        }
      }
      if (approvalsChanged) persistMediaApprovalsAsync();

      return { records, order, folders };
    } catch {
      return { records: [], order: [], folders: [] };
    }
  });

  handleTrustedIpc(
    'library:save',
    async (
      _event,
      payload: {
        records: unknown[];
        order: string[];
        folders: Array<{ path: string; name: string }>;
      }
    ) => {
      if (!payload || !Array.isArray(payload.records) || !Array.isArray(payload.order)) {
        return false;
      }
      const safeRecords = payload.records
        .filter((rec) => {
          const p = (rec as { path?: unknown })?.path;
          return typeof p === 'string' && path.isAbsolute(p) && Boolean(authorizedMediaPath(p));
        })
        .slice(0, 10000);
      const safeFolders = (Array.isArray(payload.folders) ? payload.folders : [])
        .filter(
          (f): f is { path: string; name: string } =>
            Boolean(f) &&
            typeof f.path === 'string' &&
            typeof f.name === 'string' &&
            path.isAbsolute(f.path) &&
            approvedLibraryFolders.has(path.resolve(f.path))
        )
        .slice(0, 200);
      const safeOrder = payload.order
        .filter((k): k is string => typeof k === 'string')
        .slice(0, 10000);
      const snapshot = JSON.stringify({
        version: 1,
        records: safeRecords,
        order: safeOrder,
        folders: safeFolders,
      });
      const target = libraryStoreFile();
      const tmp = `${target}.tmp`;
      libraryWriteChain = libraryWriteChain
        .catch(() => {})
        .then(async () => {
          await fs.promises.writeFile(tmp, snapshot, { mode: 0o600 });
          await fs.promises.rename(tmp, target);
        });
      try {
        await libraryWriteChain;
        return true;
      } catch {
        return false;
      }
    }
  );

  handleTrustedIpc('library:rescanFolders', async (_event, folderPaths: string[]) => {
    if (!Array.isArray(folderPaths) || folderPaths.length === 0) {
      return { media: [], pdfs: [], limitReached: false };
    }
    const validFolders = folderPaths
      .filter((p): p is string => typeof p === 'string' && path.isAbsolute(p))
      .map((p) => path.resolve(p))
      .filter((p) => approvedLibraryFolders.has(p));
    if (validFolders.length === 0) {
      return { media: [], pdfs: [], limitReached: false };
    }
    return collectLibraryFromPaths(validFolders, 8, 2000);
  });

  handleTrustedIpc('media:inspectDroppedPaths', async (_event, paths: string[]) => {
    if (!Array.isArray(paths)) return [];
    const validPaths = paths.filter((p): p is string => typeof p === 'string' && p.length > 0);
    return collectMediaFromPaths(validPaths);
  });

  handleTrustedIpc('window:toggleFullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  handleTrustedIpc('window:isFullscreen', () => {
    return mainWindow ? mainWindow.isFullScreen() : false;
  });

  handleTrustedIpc('window:toggleAlwaysOnTop', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isAlwaysOnTop();
    mainWindow.setAlwaysOnTop(next, 'floating');
    return next;
  });

  handleTrustedIpc('window:isAlwaysOnTop', () => {
    return mainWindow ? mainWindow.isAlwaysOnTop() : false;
  });

  handleTrustedIpc('window:isMiniMode', () => isMiniMode);

  handleTrustedIpc('window:toggleMiniMode', () => {
    if (!mainWindow) return false;
    if (!isMiniMode) {
      if (mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(false);
      }
      savedNormalBounds = mainWindow.getBounds();
      savedAlwaysOnTopBeforeMini = mainWindow.isAlwaysOnTop();
      isMiniMode = true;
      mainWindow.setMinimumSize(360, 112);
      mainWindow.setBounds({
        x: savedNormalBounds.x,
        y: savedNormalBounds.y,
        width: 420,
        height: 126,
      }, true);
      mainWindow.setAlwaysOnTop(true, 'floating');
    } else {
      isMiniMode = false;
      mainWindow.setMinimumSize(720, 480);
      if (savedNormalBounds) {
        mainWindow.setBounds(savedNormalBounds, true);
      } else {
        mainWindow.setSize(1180, 740, true);
      }
      mainWindow.setAlwaysOnTop(savedAlwaysOnTopBeforeMini, 'floating');
    }
    return isMiniMode;
  });

  handleTrustedIpc('media:readAudioMetadata', async (_event, filePath: string) => {
    if (typeof filePath !== 'string' || !filePath) return {};
    const resolved = path.resolve(filePath);
    if (getMediaKind(resolved) !== 'audio') return {};
    return readAudioMetadata(resolved);
  });

  handleTrustedIpc('media:probe', async (_event, filePath: string) => {
    const authorized = typeof filePath === 'string' && getMediaKind(filePath) && authorizedMediaPath(filePath);
    if (!authorized) {
      return {
        ffmpegAvailable: false,
        duration: 0,
        audioTracks: [],
        subtitleTracks: [],
        chapters: [],
        needsTranscode: false,
        canCopyVideo: false,
      };
    }
    return probeMediaFile(authorized);
  });

  handleTrustedIpc(
    'media:getTranscodeUrl',
    async (
      _event,
      params: {
        filePath: string;
        kind: 'video' | 'audio';
        startSeconds?: number;
        audioTrackIndex?: number;
        copyVideo?: boolean;
      }
    ) => {
      if (!params || typeof params.filePath !== 'string' || !params.filePath) return '';
      const remote = /^(https?|mux):\/\//i.test(params.filePath);
      if (remote && (!getFfmpegPath() || !isResolvedStream(params.filePath))) return '';
      const filePath = remote ? params.filePath : authorizedMediaPath(params.filePath);
      if (!filePath || (!remote && !getMediaKind(params.filePath))) return '';
      return buildTranscodeStreamUrl({ ...params, filePath });
    }
  );

  handleTrustedIpc(
    'subtitle:extractEmbedded',
    async (_event, payload: { filePath: string; subTrackIndex: number }) => {
      if (!payload || typeof payload.filePath !== 'string' || !getMediaKind(payload.filePath)) {
        return null;
      }
      const filePath = authorizedMediaPath(payload.filePath);
      return filePath ? extractEmbeddedSubtitle(filePath, payload.subTrackIndex ?? 0) : null;
    }
  );

  const isRegularSidecar = (filePath: string) => {
    try { return fs.lstatSync(filePath).isFile(); } catch { return false; }
  };

  const readSubtitleSafe = (filePath: string) => {
    const ext = path.extname(filePath).toLowerCase();
    if (!SUBTITLE_EXTENSIONS.has(ext)) return null;
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return {
        path: filePath,
        name: path.basename(filePath),
        content,
      };
    } catch {
      return null;
    }
  };

  handleTrustedIpc('dialog:openSubtitle', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Load Subtitles',
      properties: ['openFile'],
      filters: [{ name: 'Subtitles', extensions: ['srt', 'vtt', 'ass', 'ssa', 'sub'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return readSubtitleSafe(result.filePaths[0]);
  });

  handleTrustedIpc('subtitle:findForVideo', async (_event, videoPath: string) => {
    if (typeof videoPath !== 'string' || !authorizedMediaPath(videoPath)) return null;
    try {
      const resolved = path.resolve(videoPath);
      const dir = path.dirname(resolved);
      const base = path.basename(resolved, path.extname(resolved)).toLowerCase();
      const entries = fs.readdirSync(dir);

      for (const ext of ['.srt', '.vtt', '.ass', '.ssa', '.sub']) {
        const exact = entries.find((e) => e.toLowerCase() === `${base}${ext}`);
        if (exact && isRegularSidecar(path.join(dir, exact))) return readSubtitleSafe(path.join(dir, exact));
      }

      const langMatch = entries.find((e) => {
        const lower = e.toLowerCase();
        return (
          lower.startsWith(`${base}.`) &&
          SUBTITLE_EXTENSIONS.has(path.extname(lower))
        );
      });
      if (langMatch && isRegularSidecar(path.join(dir, langMatch))) return readSubtitleSafe(path.join(dir, langMatch));
      return null;
    } catch {
      return null;
    }
  });

  const readLyricsSafe = (filePath: string) => {
    const ext = path.extname(filePath).toLowerCase();
    if (ext !== '.lrc' && ext !== '.txt') return null;
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return {
        path: filePath,
        name: path.basename(filePath),
        content,
      };
    } catch {
      return null;
    }
  };

  handleTrustedIpc('dialog:openLyrics', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Load Synchronized Lyrics (.lrc)',
      properties: ['openFile'],
      filters: [{ name: 'Lyrics', extensions: ['lrc', 'txt'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return readLyricsSafe(result.filePaths[0]);
  });

  handleTrustedIpc('dialog:openPdf', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Open PDF Document in Sapira',
      properties: ['openFile'],
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const pdfPath = result.filePaths[0];
    if (path.extname(pdfPath).toLowerCase() !== '.pdf') return null;
    try {
      const stat = await fs.promises.stat(pdfPath);
      if (!stat.isFile() || stat.size === 0 || stat.size > 160 * 1024 * 1024) return null;
      if (approveFilePath(pdfPath)) persistMediaApprovalsAsync();
      const buf = await fs.promises.readFile(pdfPath);
      return {
        path: pdfPath,
        name: path.basename(pdfPath),
        data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
      };
    } catch {
      return null;
    }
  });

  handleTrustedIpc('dialog:openPptx', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Open PowerPoint Presentation (.pptx) in Sapira',
      properties: ['openFile'],
      filters: [{ name: 'PowerPoint Presentation', extensions: ['pptx'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const pptxPath = result.filePaths[0];
    if (path.extname(pptxPath).toLowerCase() !== '.pptx') return null;
    try {
      const stat = await fs.promises.stat(pptxPath);
      if (!stat.isFile() || stat.size === 0 || stat.size > 160 * 1024 * 1024) return null;
      const buf = await fs.promises.readFile(pptxPath);
      return {
        path: pptxPath,
        name: path.basename(pptxPath),
        data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
      };
    } catch {
      return null;
    }
  });

  handleTrustedIpc('dialog:openEpub', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Open E-Book (.epub) in Sapira',
      properties: ['openFile'],
      filters: [{ name: 'EPUB E-Book', extensions: ['epub'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const epubPath = result.filePaths[0];
    if (path.extname(epubPath).toLowerCase() !== '.epub') return null;
    try {
      const stat = await fs.promises.stat(epubPath);
      if (!stat.isFile() || stat.size === 0 || stat.size > 160 * 1024 * 1024) return null;
      const buf = await fs.promises.readFile(epubPath);
      return {
        path: epubPath,
        name: path.basename(epubPath),
        data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
      };
    } catch {
      return null;
    }
  });

  handleTrustedIpc('pdf:readApproved', async (_event, pdfPath: string) => {
    if (typeof pdfPath !== 'string' || path.extname(pdfPath).toLowerCase() !== '.pdf') return null;
    const authorized = authorizedMediaPath(pdfPath);
    if (!authorized) return null;
    try {
      const stat = await fs.promises.stat(authorized);
      if (!stat.isFile() || stat.size === 0 || stat.size > 160 * 1024 * 1024) return null;
      const buf = await fs.promises.readFile(authorized);
      return {
        path: authorized,
        name: path.basename(authorized),
        data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
      };
    } catch {
      return null;
    }
  });

  handleTrustedIpc('plugins:list', async () => {
    return listInstalledUserPlugins(userPluginsDir());
  });

  handleTrustedIpc('plugins:install', async () => {
    const picked = await dialog.showOpenDialog({
      title: 'Install Sapira Plugin (.json)',
      properties: ['openFile'],
      filters: [{ name: 'Sapira Plugin Manifest', extensions: ['json'] }],
    });
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const filePath = picked.filePaths[0];
    try {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile() || stat.size > 512 * 1024) {
        return {
          ok: false,
          code: 'security_blocked',
          reason: 'Plugin file exceeds maximum allowed size (512 KB).',
        };
      }
      const raw = await fs.promises.readFile(filePath, 'utf8');
      const validation = validateUserPluginRaw(raw);
      if (!validation.ok || !validation.plugin) {
        return validation;
      }
      const dir = userPluginsDir();
      await fs.promises.mkdir(dir, { recursive: true });
      const target = path.join(dir, `${validation.plugin.id}.json`);
      const tmp = `${target}.tmp`;
      await fs.promises.writeFile(tmp, JSON.stringify(validation.plugin, null, 2), { mode: 0o600 });
      await fs.promises.rename(tmp, target);
      return { ok: true, plugin: validation.plugin };
    } catch {
      return { ok: false, code: 'invalid_json', reason: 'Could not read plugin file.' };
    }
  });

  handleTrustedIpc('plugins:uninstall', async (_event, pluginId: string) => {
    if (typeof pluginId !== 'string' || !/^[a-z0-9][a-z0-9.-]{2,63}$/.test(pluginId)) {
      return false;
    }
    const target = path.join(userPluginsDir(), `${pluginId}.json`);
    try {
      await fs.promises.unlink(target);
      return true;
    } catch {
      return false;
    }
  });

  handleTrustedIpc('plugins:exportTemplate', async () => {
    const res = await dialog.showSaveDialog({
      title: 'Save Sapira Plugin Template',
      defaultPath: 'my-sapira-plugin.json',
      filters: [{ name: 'Sapira Plugin Manifest', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return false;
    try {
      await fs.promises.writeFile(
        res.filePath,
        JSON.stringify(SAMPLE_USER_PLUGIN_TEMPLATE, null, 2) + '\n',
        'utf8'
      );
      return true;
    } catch {
      return false;
    }
  });

  handleTrustedIpc('podcast:fetchFeed', async (_event, feedUrl: string) => {
    const isBlockedHost = (hostname: string): boolean => {
      const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
      return (
        !host ||
        host === 'localhost' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host === '::' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^127\.|^10\.|^192\.168\.|^169\.254\.|^0\.|^172\.(1[6-9]|2\d|3[01])\.|^fc|^fd|^fe80|^::ffff:/i.test(host)
      );
    };

    if (typeof feedUrl !== 'string' || !/^https?:\/\//i.test(feedUrl.trim())) {
      return { ok: false, error: 'Invalid feed URL' };
    }
    let currentUrl: URL;
    try {
      currentUrl = new URL(feedUrl.trim());
    } catch {
      return { ok: false, error: 'Invalid feed URL' };
    }
    if (isBlockedHost(currentUrl.hostname)) {
      return { ok: false, error: 'Private network URLs are not allowed' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      let res: Response | null = null;
      for (let hop = 0; hop < 5; hop++) {
        res = await fetch(currentUrl.toString(), {
          signal: controller.signal,
          redirect: 'manual',
          headers: {
            'User-Agent': `SapiraMediaPlayer/${app.getVersion()} (Podcast RSS)`,
            Accept: 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*',
          },
        });
        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get('location');
          if (!loc) return { ok: false, error: `HTTP ${res.status}` };
          let nextUrl: URL;
          try {
            nextUrl = new URL(loc, currentUrl);
          } catch {
            return { ok: false, error: 'Invalid redirect URL' };
          }
          if (!/^https?:$/i.test(nextUrl.protocol) || isBlockedHost(nextUrl.hostname)) {
            return { ok: false, error: 'Blocked redirect target' };
          }
          currentUrl = nextUrl;
          continue;
        }
        break;
      }
      if (!res || !res.ok) {
        return { ok: false, error: `HTTP ${res?.status ?? 0}` };
      }
      const reader = res.body?.getReader();
      if (!reader) {
        const text = await res.text();
        return { ok: true, xml: text.slice(0, 4 * 1024 * 1024) };
      }
      const chunks: Uint8Array[] = [];
      let total = 0;
      const maxBytes = 4 * 1024 * 1024;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
        }
      }
      const merged = Buffer.concat(chunks);
      return { ok: true, xml: merged.toString('utf8') };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Fetch failed' };
    } finally {
      clearTimeout(timer);
    }
  });

  handleTrustedIpc('lyrics:findForAudio', async (_event, audioPath: string) => {
    if (typeof audioPath !== 'string' || !authorizedMediaPath(audioPath)) return null;
    try {
      const resolved = path.resolve(audioPath);
      const dir = path.dirname(resolved);
      const base = path.basename(resolved, path.extname(resolved)).toLowerCase();
      const entries = fs.readdirSync(dir);
      const match = entries.find((e) => e.toLowerCase() === `${base}.lrc`);
      return match && isRegularSidecar(path.join(dir, match)) ? readLyricsSafe(path.join(dir, match)) : null;
    } catch {
      return null;
    }
  });

  handleTrustedIpc('media:saveEditedImage', async (_event, payload: { data: Uint8Array; name: string; format: 'png' | 'jpg' | 'webp' }) => {
    if (!payload || !['png', 'jpg', 'webp'].includes(payload.format) ||
        typeof payload.name !== 'string' || !(payload.data instanceof Uint8Array) ||
        payload.data.byteLength === 0 || payload.data.byteLength > 128 * 1024 * 1024) {
      throw new Error('Invalid edited image');
    }
    const name = payload.name.replace(/[^\p{L}\p{N} ._-]/gu, '_').replace(/^\.+/, '').slice(0, 100) || 'Sapira';
    const result = await dialog.showSaveDialog({
      defaultPath: path.join(app.getPath('pictures'), `${name}-edit.${payload.format}`),
      filters: [{ name: payload.format.toUpperCase(), extensions: [payload.format] }],
    });
    if (result.canceled || !result.filePath) return false;
    await fs.promises.writeFile(result.filePath, payload.data);
    return true;
  });

  handleTrustedIpc(
    'media:saveScreenshot',
    async (
      _event,
      payload: { dataUrl: string; trackName: string; timestamp: string }
    ) => {
      try {
        if (
          !payload ||
          typeof payload.dataUrl !== 'string' ||
          !payload.dataUrl.startsWith('data:image/png;base64,') ||
          payload.dataUrl.length > 32 * 1024 * 1024
        ) {
          return { ok: false };
        }

        const base64 = payload.dataUrl.slice('data:image/png;base64,'.length);
        const buffer = Buffer.from(base64, 'base64');
        if (buffer.length === 0) return { ok: false };

        const outDir = path.resolve(app.getPath('pictures'), 'Sapira');
        fs.mkdirSync(outDir, { recursive: true });

        const safeName =
          (typeof payload.trackName === 'string' ? payload.trackName : 'frame')
            .replace(/[^a-zA-Z0-9._-]+/g, '_')
            .replace(/^\.+/, '')
            .slice(0, 48) || 'frame';
        const safeTs =
          (typeof payload.timestamp === 'string' ? payload.timestamp : '0-00')
            .replace(/:/g, '-')
            .replace(/[^a-zA-Z0-9._-]+/g, '_')
            .replace(/^\.+/, '')
            .slice(0, 24) || '0-00';
        const fileName = `Sapira_${safeName}_${safeTs}_${Date.now().toString(36)}.png`;
        const filePath = path.resolve(outDir, path.basename(fileName));

        const relative = path.relative(outDir, filePath);
        if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
          throw new Error('Screenshot destination escaped Pictures/Sapira');
        }

        fs.writeFileSync(filePath, buffer);
        return { ok: true, filePath };
      } catch (error) {
        console.error('[screenshot] save failed:', error);
        return { ok: false };
      }
    }
  );

  handleTrustedIpc(
    'playlist:exportM3u',
    async (_event, payload: { name: string; paths: string[] }) => {
      try {
        if (!payload || !Array.isArray(payload.paths)) return { ok: false };
        const safeName = (payload.name || 'sapira-playlist').replace(/[^a-zA-Z0-9._ -]+/g, '_');
        const result = await dialog.showSaveDialog({
          title: 'Export Playlist (.m3u)',
          defaultPath: `${safeName}.m3u`,
          filters: [{ name: 'M3U Playlist', extensions: ['m3u'] }],
        });
        if (result.canceled || !result.filePath) return { ok: false };
        const cleanPaths = payload.paths.filter((p): p is string => typeof p === 'string' && p.length > 0);
        const lines = ['#EXTM3U', ...cleanPaths];
        fs.writeFileSync(result.filePath, `${lines.join('\n')}\n`, 'utf-8');
        return { ok: true, filePath: result.filePath };
      } catch {
        return { ok: false };
      }
    }
  );

  handleTrustedIpc('playlist:importM3u', async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Import Playlist (.m3u)',
        properties: ['openFile'],
        filters: [{ name: 'M3U Playlist', extensions: ['m3u', 'm3u8'] }],
      });
      if (result.canceled || result.filePaths.length === 0) return null;
      const m3uPath = result.filePaths[0];
      const baseDir = path.dirname(m3uPath);
      const raw = fs.readFileSync(m3uPath, 'utf-8');
      const filePaths = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith('#'))
        .map((entry) => (path.isAbsolute(entry) ? entry : path.resolve(baseDir, entry)));
      const items = collectMediaFromPaths(filePaths, 1);
      const name = path.basename(m3uPath, path.extname(m3uPath));
      return { name, items };
    } catch {
      return null;
    }
  });

  handleTrustedIpc('window:minimize', () => {
    mainWindow?.minimize();
  });

  handleTrustedIpc('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  handleTrustedIpc('window:close', () => {
    mainWindow?.close();
  });

  handleTrustedIpc('clipboard:readText', () => {
    return clipboard.readText();
  });

  handleTrustedIpc('clipboard:writeText', (_event, text: string) => {
    clipboard.writeText(typeof text === 'string' ? text : '');
  });

  handleTrustedIpc('stream:checkYtDlp', () => {
    return Boolean(findYtDlpPath());
  });

  handleTrustedIpc(
    'stream:resolveExternal',
    async (_event, payload: { url: string; preferAudio?: boolean }) => {
      if (!payload || typeof payload.url !== 'string') {
        return { ok: false, error: 'Invalid URL' };
      }
      const result = await resolveExternalStream(payload.url, Boolean(payload.preferAudio));
      if (result.ok && result.streamUrl) registerResolvedStream(result.streamUrl);
      return result;
    }
  );
}

function setupApplicationMenu() {
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    { label: 'Sapira Connect', submenu: [{
      label: 'Sapira Connect…', accelerator: 'CommandOrControl+Shift+L',
      click: () => { if (mainWindow) void showConnect(mainWindow); },
    }] },
    { role: 'editMenu' as const },
    { role: 'viewMenu' as const },
    { role: 'windowMenu' as const },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function extractMediaPathsFromArgv(argv: string[]): string[] {
  const out: string[] = [];
  for (const raw of argv.slice(1)) {
    const cleaned = raw.trim().replace(/^"+|"+$/g, '');
    if (!cleaned || cleaned.startsWith('-')) continue;
    if (getMediaKind(cleaned) !== null) {
      out.push(path.resolve(cleaned));
    }
  }
  return out;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const cliPaths = extractMediaPathsFromArgv(argv);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (cliPaths.length > 0) {
        const items = collectMediaFromPaths(cliPaths);
        if (items.length > 0) {
          mainWindow.webContents.send('media:openFiles', items);
        }
      }
    }
  });
}

app.on('open-file', (event, filePath) => {
  event.preventDefault();
  if (mainWindow && mainWindow.webContents) {
    const items = collectMediaFromPaths([filePath]);
    if (items.length > 0) {
      mainWindow.webContents.send('media:openFiles', items);
    }
  } else {
    pendingOpenPaths.push(filePath);
  }
});

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  const initialCliPaths = extractMediaPathsFromArgv(process.argv);
  if (initialCliPaths.length > 0) {
    pendingOpenPaths.push(...initialCliPaths);
  }

  // Ensure YouTube CDN (googlevideo.com) requests from file:// receive expected Referer/Origin headers
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.googlevideo.com/*'] },
    (details, callback) => {
      const requestHeaders = { ...details.requestHeaders };
      if (!requestHeaders.Referer && !requestHeaders.referer) {
        requestHeaders.Referer = 'https://www.youtube.com/';
      }
      if (!requestHeaders.Origin && !requestHeaders.origin) {
        requestHeaders.Origin = 'https://www.youtube.com';
      }
      callback({ requestHeaders });
    }
  );

  setupApplicationMenu();
  approvalsReady = restoreMediaApprovals();
  registerMediaProtocol();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  stopTranscodeEngine();
});

app.on('window-all-closed', () => {
  stopTranscodeEngine();
  app.quit();
});
