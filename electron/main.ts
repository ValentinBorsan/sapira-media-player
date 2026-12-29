import { nativeOptions, printCss, pageStyle, printResult } from './printTransport';
import deskIdentity from './deskIdentity.json';
import {
  DEFAULT_DESK_MENU_CONTEXT,
  DESK_MENU_COMMAND_IDS,
  buildDeskMacMenuTemplate,
  deskMenuContextEquals,
  validateDeskMenuContext,
  type DeskMenuContext,
} from './deskMenu';
import { showConnect } from './connect';
import {
  SpbOpenQueue,
  extractSapiraBookPathsFromArgv,
  isSapiraBookProjectPath,
  readValidatedSapiraBookFile,
} from './spbActivation';
import {
  listInstalledUserPlugins,
  SAMPLE_USER_PLUGIN_TEMPLATE,
  validateUserPluginRaw,
} from './pluginGuard';
import { checkAppUpdate, downloadAndInstallAppUpdate, openAppUpdate } from './appUpdates';
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, protocol, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { createHash, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { readAudioMetadata } from './audioMetadata';
import { decodeImage } from './imageDecoder';
import { browserImageTypes, convertedImageExtensions, imageExtensions } from './imageFormats';
import {
  buildTranscodeStreamUrl,
  extractEmbeddedSubtitle,
  getAdaptiveEngineCapabilities,
  getCodecLibrarySnapshot,
  probeMediaFile,
  getFfmpegPath,
  isResolvedStream,
  registerResolvedStream,
  stopTranscodeEngine,
  updateEngineConfig,
} from './ffmpegEngine';
import { initEngineConfigStore, type SapiraEngineConfig } from './sapiraCodecLibrary';
import {
  downloadOnlineSubtitle,
  getOnlineSubtitlesConfig,
  initOnlineSubtitlesStore,
  saveOnlineSubtitlesConfig,
  searchOnlineSubtitles,
  type OnlineSubtitleProvider,
} from './onlineSubtitles';
import { findYtDlpPath, resolveExternalStream } from './streamResolver';
import {
  getTvRemoteSession,
  setTvRemoteCommandHandler,
  startTvRemoteServer,
  stopTvRemoteServer,
  updateTvRemoteState,
  type TvRemoteState,
} from './tvRemoteServer';

// --desk remains the legacy view inside Player, with access to its original library.
const standaloneDesk = app.isPackaged
  ? [deskIdentity.productName, deskIdentity.name].includes(app.getName())
  : process.argv.includes('--desk-standalone');
const rendererDirectory = standaloneDesk && !app.isPackaged ? 'dist-desk' : 'dist';
if (standaloneDesk) {
  app.setName(deskIdentity.productName);
  // Set both roots before requesting the single-instance lock or creating a session.
  const override = app.commandLine.getSwitchValue('user-data-dir');
  const profile = override ? path.resolve(override) : path.join(app.getPath('appData'), deskIdentity.productName);
  fs.mkdirSync(profile, { recursive: true, mode: 0o700 });
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
}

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
  '.rm',
  '.mxf',
  '.dv',
  '.f4v',
  '.3g2',
  '.m2v',
  '.wtv',
]);

const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.ogg',
  '.oga',
  '.m4a',
  '.m4b',
  '.aac',
  '.opus',
  '.wma',
  '.aiff',
  '.aif',
  '.aifc',
  '.caf',
  '.alac',
  '.ape',
  '.wv',
  '.mka',
  '.ac3',
  '.eac3',
  '.dts',
  '.thd',
  '.mlp',
  '.amr',
  '.mp2',
  '.m2a',
  '.mpc',
  '.spx',
  '.tak',
  '.tta',
  '.dsf',
  '.dff',
  '.mod',
  '.xm',
  '.it',
  '.s3m',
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

if (process.platform !== 'win32') {
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('enable-zero-copy');
} else {
  // On Windows (including Microsoft Store & VM/integrated GPUs), let Chromium use
  // its native D3D11 DirectComposition path without forcing zero-copy stalls.
  app.setAppUserModelId(standaloneDesk ? deskIdentity.appId : 'org.sapira.mediaplayer');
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
const spbOpenQueue = new SpbOpenQueue();
let deskModeRequestedByBookFile = false;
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

function isDeskMode(): boolean {
  return standaloneDesk || process.argv.includes('--desk') || process.env.SAPIRA_APP === 'desk' || deskModeRequestedByBookFile || extractSapiraBookPathsFromArgv(process.argv).length > 0;
}

async function dispatchSapiraBookPaths(filePaths: string[]): Promise<void> {
  const uniquePaths = [...new Set(filePaths.map((p) => path.resolve(p)))];
  for (const filePath of uniquePaths) {
    const payload = await readValidatedSapiraBookFile(filePath);
    if (!payload) continue;
    if (mainWindow && !mainWindow.isDestroyed()) {
      const target = mainWindow.webContents;
      if (target.isLoadingMainFrame()) {
        target.once('did-finish-load', () => {
          if (!mainWindow?.isDestroyed()) target.send('books:openProjectFile', payload);
        });
      } else {
        target.send('books:openProjectFile', payload);
      }
    } else {
      spbOpenQueue.enqueue(filePath);
    }
  }
}

function loadDeskForSapiraBookFile(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  deskModeRequestedByBookFile = true;
  mainWindow.setTitle('Sapira Desk');
  const load = isDevEnvironment()
    ? mainWindow.loadURL('http://localhost:5173/desk.html')
    : mainWindow.loadFile(path.join(__dirname, '..', rendererDirectory, 'desk.html'));
  void load;
}

function isAllowedAppUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (isDevEnvironment() && parsed.origin === 'http://localhost:5173') {
      return true;
    }
    if (parsed.protocol === 'file:') {
      const expectedIndex = path.resolve(__dirname, '..', 'dist', 'index.html');
      const expectedDesk = path.resolve(__dirname, '..', rendererDirectory, 'desk.html');
      const actualPath = path.resolve(fileURLToPath(parsed));
      return (!standaloneDesk && sameFilePath(actualPath, expectedIndex)) || sameFilePath(actualPath, expectedDesk);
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

function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const octets = address.split('.').map(Number);
    const [a, b, c] = octets;
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || (b === 0 && c === 0) || (b === 0 && c === 2) || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113) ||
      a === 255
    );
  }
  if (family === 6) {
    const normalized = address.toLowerCase();
    // Only global unicast (2000::/3); excludes loopback, link-local, ULA,
    // multicast and IPv4-mapped addresses. Special-use and documentation ranges
    // within global unicast are denied as well.
    const [firstHex, secondHex] = normalized.split(':');
    const first = Number.parseInt(firstHex || '0', 16);
    const second = Number.parseInt(secondHex || '0', 16);
    const special2001 = first === 0x2001 && second <= 0x01ff;
    const sixToFour = first === 0x2002;
    const documentation = first === 0x2001 && second === 0x0db8;
    return first >= 0x2000 && first <= 0x3fff && !special2001 && !sixToFour && !documentation;
  }
  return false;
}

async function fetchPublicPodcastUrl(url: URL, maxBytes: number): Promise<{
  status: number;
  location: string | null;
  body: Buffer;
}> {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Unsupported podcast URL');
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(hostname)
    ? [{ address: hostname, family: isIP(hostname) as 4 | 6 }]
    : await dns.lookup(hostname, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('Private network URLs are not allowed');
  }
  const selected = addresses[0];
  const pinnedLookup = (
    _host: string,
    options: unknown,
    callback: (...args: unknown[]) => void
  ) => {
    const wantsAll =
      typeof options === 'object' && options !== null && Boolean((options as { all?: boolean }).all);
    if (wantsAll) {
      callback(null, addresses);
    } else {
      callback(null, selected.address, selected.family);
    }
  };
  const transport = url.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    let settled = false;
    const req = transport.request({
      protocol: url.protocol,
      hostname,
      port: url.port || undefined,
      method: 'GET',
      path: `${url.pathname}${url.search}`,
      headers: {
        'User-Agent': `SapiraMediaPlayer/${app.getVersion()} (Podcast RSS)`,
        Accept: 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*',
      },
      lookup: pinnedLookup as never,
    }, (res) => {
      const chunks: Buffer[] = [];
      let total = 0;
      res.on('data', (chunk: Buffer | string) => {
        const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += data.length;
        if (total > maxBytes) {
          settled = true;
          res.destroy();
          reject(new Error('Podcast feed exceeds maximum allowed size'));
          return;
        }
        chunks.push(data);
      });
      res.on('end', () => {
        if (settled) return;
        settled = true;
        resolve({
          status: res.statusCode || 0,
          location: typeof res.headers.location === 'string' ? res.headers.location : null,
          body: Buffer.concat(chunks),
        });
      });
      res.on('error', (error) => {
        if (!settled) { settled = true; reject(error); }
      });
    });
    req.setTimeout(20000, () => req.destroy(new Error('Request timed out')));
    req.on('error', (error) => {
      if (!settled) { settled = true; reject(error); }
    });
    req.end();
  });
}

function createWindow() {
  const isMac = process.platform === 'darwin';

  const isDev = isDevEnvironment();
  const iconPath = path.join(__dirname, '..', isDev ? 'public' : rendererDirectory,
    isDeskMode() ? 'sapira-desk-logo.png' : 'sapira-logo.png');

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 740,
    minWidth: 720,
    minHeight: 480,
    backgroundColor: '#04050A',
    title: isDeskMode() ? 'Sapira Desk' : 'Sapira Media Player',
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
    if (spbOpenQueue.size > 0) void dispatchSapiraBookPaths(spbOpenQueue.drain());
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

  mainWindow.on('focus', () => {
    if (isDeskMode() && process.platform === 'darwin') {
      applyDeskApplicationMenu(mainWindow);
    }
  });

  mainWindow.on('closed', () => {
    stopTranscodeEngine();
    const closedId = mainWindow?.id;
    mainWindow = null;
    if (typeof closedId === 'number') {
      windowDeskMenuContexts.delete(closedId);
    }
    if (isDeskMode() && process.platform === 'darwin') {
      applyDeskApplicationMenu(BrowserWindow.getFocusedWindow());
    }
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
    mainWindow.loadURL(isDeskMode() ? 'http://localhost:5173/desk.html' : 'http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', rendererDirectory, isDeskMode() ? 'desk.html' : 'index.html'));
  }
}

function registerIpcHandlers() {
  const version = standaloneDesk ? deskIdentity.version : app.getVersion();
  handleTrustedIpc('app:version', () => version);
  handleTrustedIpc('app:identity', () => ({ standaloneDesk, version }));
  // Desk has no published update channel. Never offer a Player installer to Desk.
  handleTrustedIpc('update:check', async () => standaloneDesk
    ? { kind: 'unavailable' as const, installed: version }
    : checkAppUpdate());
  handleTrustedIpc('update:open', standaloneDesk ? () => undefined : openAppUpdate);
  handleTrustedIpc('update:install', async () => {
    if (standaloneDesk) return { ok: false, error: 'Desk updates unavailable' };
    return downloadAndInstallAppUpdate((ev) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update:progress', ev);
      }
    });
  });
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
    const authorized = getMediaKind(resolved) === 'audio' ? authorizedMediaPath(resolved) : null;
    if (!authorized) return {};
    return readAudioMetadata(authorized);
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

  handleTrustedIpc('media:getEngineCapabilities', () => {
    return getAdaptiveEngineCapabilities();
  });

  handleTrustedIpc('media:getCodecLibrary', () => {
    return getCodecLibrarySnapshot();
  });

  handleTrustedIpc('media:setEngineConfig', (_event, patch: Partial<SapiraEngineConfig>) => {
    if (!patch || typeof patch !== 'object') return getCodecLibrarySnapshot();
    // Executable paths may only come from the native file picker below.
    if (patch.customFfmpegPath !== undefined && patch.customFfmpegPath !== null) {
      const { customFfmpegPath: _ignored, ...safePatch } = patch;
      return updateEngineConfig(safePatch);
    }
    return updateEngineConfig(patch);
  });

  handleTrustedIpc('media:pickCustomFfmpeg', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select Custom FFmpeg Binary / Codec Pack',
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const chosen = res.filePaths[0];
    return updateEngineConfig({ customFfmpegPath: chosen });
  });

  handleTrustedIpc('remote:start', async () => {
    setTvRemoteCommandHandler((action) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('remote:command', action);
      }
    });
    return startTvRemoteServer();
  });

  handleTrustedIpc('remote:stop', () => {
    stopTvRemoteServer();
    return true;
  });

  handleTrustedIpc('remote:status', () => {
    return getTvRemoteSession();
  });

  handleTrustedIpc('remote:updateState', (_event, next: Partial<TvRemoteState>) => {
    if (next && typeof next === 'object') {
      updateTvRemoteState(next);
    }
    return true;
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
        losslessAudio?: boolean;
        cinemaDownmix?: boolean;
        targetBitrateKbps?: number;
        targetSampleRate?: number;
        hdrFormat?: string;
        isHdr?: boolean;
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

  const decodeSubtitleBuffer = (buf: Buffer, preferredLang?: string): string => {
    // UTF-16 LE / BE BOM
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(buf.subarray(2));
    }
    if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(buf.subarray(2));
    }
    // UTF-8 BOM
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      return buf.subarray(3).toString('utf-8');
    }
    // Strict UTF-8 check; fallback to Windows-1250 (RO/CE) or Windows-1252 (IT/WE) for legacy .srt files
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      const legacyEncoding = preferredLang === 'ro' ? 'windows-1250' : 'windows-1252';
      try {
        return new TextDecoder(legacyEncoding).decode(buf);
      } catch {
        return buf.toString('latin1');
      }
    }
  };

  const readSubtitleSafe = (filePath: string, preferredLang?: string) => {
    const ext = path.extname(filePath).toLowerCase();
    if (!SUBTITLE_EXTENSIONS.has(ext)) return null;
    try {
      const buf = fs.readFileSync(filePath);
      const content = decodeSubtitleBuffer(buf, preferredLang);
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
    return readSubtitleSafe(result.filePaths[0], 'ro');
  });

  handleTrustedIpc(
    'subtitle:findForVideo',
    async (_event, payload: string | { videoPath: string; preferredLang?: string }) => {
      const videoPath = typeof payload === 'string' ? payload : payload?.videoPath;
      const preferredLang = (typeof payload === 'string' ? undefined : payload?.preferredLang)?.toLowerCase();
      if (typeof videoPath !== 'string' || !authorizedMediaPath(videoPath)) return null;
      try {
        const resolved = path.resolve(videoPath);
        const dir = path.dirname(resolved);
        const base = path.basename(resolved, path.extname(resolved)).toLowerCase();

        const langTokens: Record<string, string[]> = {
          ro: ['.ro.', '.rum.', '.ron.', 'romanian', 'romana', '_ro.', '-ro.'],
          it: ['.it.', '.ita.', 'italian', 'italiano', '_it.', '-it.'],
          en: ['.en.', '.eng.', 'english', '_en.', '-en.'],
        };
        const prefTokens = (preferredLang && langTokens[preferredLang]) || [];

        const candidates: Array<{ fullPath: string; score: number }> = [];
        const scanDirs = [
          { dirPath: dir, bonus: 30 },
          { dirPath: path.join(dir, 'Subs'), bonus: 15 },
          { dirPath: path.join(dir, 'Subtitles'), bonus: 15 },
          { dirPath: path.join(dir, 'Sub'), bonus: 12 },
          { dirPath: path.join(dir, 'Subs', path.basename(resolved, path.extname(resolved))), bonus: 18 },
        ];

        for (const { dirPath, bonus } of scanDirs) {
          if (!fs.existsSync(dirPath)) continue;
          let entries: string[] = [];
          try {
            entries = fs.readdirSync(dirPath);
          } catch {
            continue;
          }
          for (const entry of entries) {
            const lower = entry.toLowerCase();
            const ext = path.extname(lower);
            if (!SUBTITLE_EXTENSIONS.has(ext)) continue;
            const fullPath = path.join(dirPath, entry);
            if (!isRegularSidecar(fullPath)) continue;

            const stem = path.basename(lower, ext);
            const isExact = stem === base;
            const startsWithBase = lower.startsWith(`${base}.`) || lower.startsWith(`${base}_`) || lower.startsWith(`${base}-`);
            const inSubFolder = dirPath !== dir;
            if (!isExact && !startsWithBase && !inSubFolder) continue;

            let score = bonus;
            if (isExact) score += 50;
            else if (startsWithBase) score += 35;
            if (ext === '.srt' || ext === '.vtt') score += 6;
            if (prefTokens.some((tok) => lower.includes(tok))) score += 45;

            candidates.push({ fullPath, score });
          }
        }

        if (candidates.length === 0) return null;
        candidates.sort((a, b) => b.score - a.score);
        return readSubtitleSafe(candidates[0].fullPath, preferredLang);
      } catch {
        return null;
      }
    }
  );

  handleTrustedIpc(
    'subtitles:onlineSearch',
    async (
      _event,
      payload: { query?: string; filePath?: string; language?: string }
    ) => {
      const safeFilePath =
        payload?.filePath && authorizedMediaPath(payload.filePath) ? payload.filePath : undefined;
      return searchOnlineSubtitles({
        query: typeof payload?.query === 'string' ? payload.query : '',
        filePath: safeFilePath,
        language: typeof payload?.language === 'string' ? payload.language : 'ro',
      });
    }
  );

  handleTrustedIpc(
    'subtitles:onlineDownload',
    async (
      _event,
      payload: {
        provider: OnlineSubtitleProvider;
        id: string;
        fileId?: number;
        language?: string;
        videoPath?: string;
        saveAlongside?: boolean;
      }
    ) => {
      const safeVideoPath =
        payload?.videoPath && authorizedMediaPath(payload.videoPath) ? payload.videoPath : undefined;
      return downloadOnlineSubtitle({
        provider: payload.provider,
        id: String(payload.id || ''),
        fileId: typeof payload.fileId === 'number' ? payload.fileId : undefined,
        language: typeof payload.language === 'string' ? payload.language : 'ro',
        videoPath: safeVideoPath,
        saveAlongside: Boolean(payload.saveAlongside && safeVideoPath),
      });
    }
  );

  handleTrustedIpc('subtitles:getConfig', () => getOnlineSubtitlesConfig());

  handleTrustedIpc(
    'subtitles:saveConfig',
    (_event, patch: { openSubtitlesApiKey?: string }) =>
      saveOnlineSubtitlesConfig(patch || {})
  );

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
    if (typeof feedUrl !== 'string' || !/^https?:\/\//i.test(feedUrl.trim())) {
      return { ok: false, error: 'Invalid feed URL' };
    }
    let currentUrl: URL;
    try {
      currentUrl = new URL(feedUrl.trim());
    } catch {
      return { ok: false, error: 'Invalid feed URL' };
    }
    try {
      let res: Awaited<ReturnType<typeof fetchPublicPodcastUrl>> | null = null;
      for (let hop = 0; hop < 5; hop++) {
        res = await fetchPublicPodcastUrl(currentUrl, 4 * 1024 * 1024);
        if (res.status >= 300 && res.status < 400) {
          const loc = res.location;
          if (!loc) return { ok: false, error: `HTTP ${res.status}` };
          let nextUrl: URL;
          try {
            nextUrl = new URL(loc, currentUrl);
          } catch {
            return { ok: false, error: 'Invalid redirect URL' };
          }
          if (!/^https?:$/i.test(nextUrl.protocol)) {
            return { ok: false, error: 'Blocked redirect target' };
          }
          currentUrl = nextUrl;
          continue;
        }
        break;
      }
      if (!res || res.status < 200 || res.status >= 300) {
        return { ok: false, error: `HTTP ${res?.status ?? 0}` };
      }
      return { ok: true, xml: res.body.toString('utf8') };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Fetch failed' };
    }
  });

  handleTrustedIpc('ebook:fetchEpub', async (_event, epubUrl: string) => {
    if (typeof epubUrl !== 'string' || !/^https:\/\//i.test(epubUrl.trim())) {
      return { ok: false, error: 'Invalid EPUB URL' };
    }
    let currentUrl: URL;
    try {
      currentUrl = new URL(epubUrl.trim());
    } catch {
      return { ok: false, error: 'Invalid EPUB URL' };
    }
    try {
      let res: Awaited<ReturnType<typeof fetchPublicPodcastUrl>> | null = null;
      for (let hop = 0; hop < 5; hop++) {
        res = await fetchPublicPodcastUrl(currentUrl, 30 * 1024 * 1024);
        if (res.status >= 300 && res.status < 400) {
          const loc = res.location;
          if (!loc) return { ok: false, error: `HTTP ${res.status}` };
          let nextUrl: URL;
          try {
            nextUrl = new URL(loc, currentUrl);
          } catch {
            return { ok: false, error: 'Invalid redirect URL' };
          }
          if (!/^https?:$/i.test(nextUrl.protocol)) {
            return { ok: false, error: 'Blocked redirect target' };
          }
          currentUrl = nextUrl;
          continue;
        }
        break;
      }
      if (!res || res.status < 200 || res.status >= 300) {
        return { ok: false, error: `HTTP ${res?.status ?? 0}` };
      }
      return { ok: true, data: new Uint8Array(res.body) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Download failed' };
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

  const ALLOWED_BUNDLED_PDF_FONTS = new Set([
    'NotoSerif-Regular.ttf',
    'NotoSerif-Italic.ttf',
    'NotoSerif-Bold.ttf',
    'NotoSerif-BoldItalic.ttf',
    'NotoSans-Regular.ttf',
    'NotoSans-Bold.ttf',
  ]);

  handleTrustedIpc('books:readBundledPdfFont', async (_event, fileName: string) => {
    if (typeof fileName !== 'string' || !ALLOWED_BUNDLED_PDF_FONTS.has(fileName)) {
      throw new Error('Invalid bundled PDF font name');
    }
    const candidates = [
      path.join(__dirname, '..', rendererDirectory, 'fonts', 'pdf', fileName),
      path.join(__dirname, '..', 'public', 'fonts', 'pdf', fileName),
    ];
    for (const candidate of candidates) {
      try {
        const buf = await fs.promises.readFile(candidate);
        return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      } catch {
        // try next candidate
      }
    }
    throw new Error(`Bundled PDF font missing: ${fileName}`);
  });

  // Sapira Scan & OCR Studio (S1 Foundation) — allowlisted local session & immutable asset IPC
  const SAFE_SCAN_ID = /^[\w-]{4,128}$/;
  const scanRootDir = () => path.join(app.getPath('userData'), 'sapira-scan-sessions');
  const assertSafeScanPath = (root: string, ...parts: string[]) => {
    const resolvedRoot = path.resolve(root);
    const target = path.resolve(resolvedRoot, ...parts);
    if (target !== resolvedRoot && !target.startsWith(resolvedRoot + path.sep)) {
      throw new Error('Invalid scan workspace path');
    }
    return target;
  };
  const atomicWriteFile = async (targetPath: string, data: Buffer) => {
    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 });
    const tempPath = path.join(path.dirname(targetPath), `.${path.basename(targetPath)}.${randomUUID()}.tmp`);
    try {
      const handle = await fs.promises.open(tempPath, 'wx', 0o600);
      try {
        await handle.writeFile(data);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await fs.promises.rename(tempPath, targetPath);
    } catch (err) {
      await fs.promises.rm(tempPath, { force: true }).catch(() => undefined);
      throw err;
    }
  };

  handleTrustedIpc('scan:listSessions', async () => {
    const root = scanRootDir();
    await fs.promises.mkdir(root, { recursive: true, mode: 0o700 });
    const entries = await fs.promises.readdir(root, { withFileTypes: true });
    const out: Array<{ id: string; title: string; revision: number; pageCount: number; updatedAt: number }> = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || !SAFE_SCAN_ID.test(entry.name)) continue;
      const sessionPath = assertSafeScanPath(root, entry.name, 'session.json');
      try {
        const raw = await fs.promises.readFile(sessionPath, 'utf8');
        const parsed = JSON.parse(raw) as { id?: string; title?: string; revision?: number; orderedPageIds?: string[]; updatedAt?: number };
        if (parsed.id === entry.name && typeof parsed.title === 'string' && Array.isArray(parsed.orderedPageIds)) {
          out.push({
            id: parsed.id,
            title: parsed.title,
            revision: Number(parsed.revision) || 1,
            pageCount: parsed.orderedPageIds.length,
            updatedAt: Number(parsed.updatedAt) || 0,
          });
        }
      } catch {
        // Skip incomplete/corrupted session directories safely
      }
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  });

  handleTrustedIpc('scan:loadSession', async (_event, sessionId: string) => {
    if (typeof sessionId !== 'string' || !SAFE_SCAN_ID.test(sessionId)) throw new Error('Invalid scan session id');
    const root = scanRootDir();
    const sessionPath = assertSafeScanPath(root, sessionId, 'session.json');
    const stat = await fs.promises.lstat(sessionPath);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('Invalid scan session file');
    return fs.promises.readFile(sessionPath, 'utf8');
  });

  handleTrustedIpc('scan:saveSession', async (_event, payload: { sessionId: string; json: string; expectedSha256?: string }) => {
    if (!payload || typeof payload.sessionId !== 'string' || !SAFE_SCAN_ID.test(payload.sessionId) || typeof payload.json !== 'string') {
      throw new Error('Invalid scan session payload');
    }
    const buf = Buffer.from(payload.json, 'utf8');
    if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) throw new Error('Scan session payload size invalid');
    const sha256 = createHash('sha256').update(buf).digest('hex');
    if (payload.expectedSha256 && payload.expectedSha256 !== sha256) throw new Error('Scan session checksum mismatch');
    const root = scanRootDir();
    const sessionPath = assertSafeScanPath(root, payload.sessionId, 'session.json');
    await atomicWriteFile(sessionPath, buf);
    const verify = createHash('sha256').update(await fs.promises.readFile(sessionPath)).digest('hex');
    return { sha256: verify };
  });

  handleTrustedIpc('scan:deleteSession', async (_event, sessionId: string) => {
    if (typeof sessionId !== 'string' || !SAFE_SCAN_ID.test(sessionId)) throw new Error('Invalid scan session id');
    const root = scanRootDir();
    const dirPath = assertSafeScanPath(root, sessionId);
    await fs.promises.rm(dirPath, { recursive: true, force: true });
    return true;
  });

  handleTrustedIpc('scan:saveAsset', async (_event, payload: { sessionId: string; assetId: string; data: Uint8Array }) => {
    if (
      !payload ||
      typeof payload.sessionId !== 'string' || !SAFE_SCAN_ID.test(payload.sessionId) ||
      typeof payload.assetId !== 'string' || !SAFE_SCAN_ID.test(payload.assetId) ||
      !(payload.data instanceof Uint8Array) ||
      payload.data.byteLength === 0 || payload.data.byteLength > 64 * 1024 * 1024
    ) {
      throw new Error('Invalid scan asset payload');
    }
    const root = scanRootDir();
    const assetPath = assertSafeScanPath(root, payload.sessionId, 'assets', `${payload.assetId}.bin`);
    const buf = Buffer.from(payload.data);
    try {
      await fs.promises.access(assetPath);
    } catch {
      await atomicWriteFile(assetPath, buf);
    }
    const stored = await fs.promises.readFile(assetPath);
    return { sha256: createHash('sha256').update(stored).digest('hex'), byteLength: stored.byteLength };
  });

  handleTrustedIpc('scan:readAsset', async (_event, payload: { sessionId: string; assetId: string }) => {
    if (
      !payload ||
      typeof payload.sessionId !== 'string' || !SAFE_SCAN_ID.test(payload.sessionId) ||
      typeof payload.assetId !== 'string' || !SAFE_SCAN_ID.test(payload.assetId)
    ) {
      throw new Error('Invalid scan asset reference');
    }
    const root = scanRootDir();
    const assetPath = assertSafeScanPath(root, payload.sessionId, 'assets', `${payload.assetId}.bin`);
    const stat = await fs.promises.lstat(assetPath);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('Invalid scan asset file');
    const buf = await fs.promises.readFile(assetPath);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  });

  // Sapira Scan & OCR Studio (S3 Offline OCR) — bounded local Tesseract.js WASM worker with local tessdata
  const ALLOWED_OCR_LANGS = new Set(['ron', 'ita', 'eng']);
  const resolveOcrTessdataDir = async (): Promise<string | null> => {
    const candidates = [
      path.join(__dirname, '..', rendererDirectory, 'ocr', 'tessdata'),
      path.join(__dirname, '..', 'public', 'ocr', 'tessdata'),
    ];
    for (const dir of candidates) {
      try {
        const stat = await fs.promises.stat(dir);
        if (stat.isDirectory()) return dir;
      } catch {
        // try next
      }
    }
    return null;
  };
  let activeOcrWorker: { terminate: () => Promise<unknown> } | null = null;

  handleTrustedIpc('scan:getOcrStatus', async () => {
    const dir = await resolveOcrTessdataDir();
    if (!dir) return { available: false, languages: [] as string[], engineVersion: 'tesseract.js 7.0.0' };
    const installed: string[] = [];
    for (const code of ALLOWED_OCR_LANGS) {
      try {
        await fs.promises.access(path.join(dir, `${code}.traineddata.gz`));
        installed.push(code);
      } catch {
        // model missing
      }
    }
    return { available: installed.length > 0, languages: installed, engineVersion: 'tesseract.js 7.0.0' };
  });

  handleTrustedIpc('scan:cancelOcr', async () => {
    if (activeOcrWorker) {
      const w = activeOcrWorker;
      activeOcrWorker = null;
      await w.terminate().catch(() => undefined);
    }
    return true;
  });

  handleTrustedIpc('scan:runOcr', async (_event, payload: { imageData: Uint8Array; languages: string[] }) => {
    if (!payload || !(payload.imageData instanceof Uint8Array) || payload.imageData.byteLength === 0 || payload.imageData.byteLength > 32 * 1024 * 1024) {
      throw new Error('Invalid OCR image payload');
    }
    const langs = Array.isArray(payload.languages)
      ? [...new Set(payload.languages.filter((l) => typeof l === 'string' && ALLOWED_OCR_LANGS.has(l)))]
      : [];
    if (!langs.length) throw new Error('No supported OCR languages selected');
    const tessdataDir = await resolveOcrTessdataDir();
    if (!tessdataDir) throw new Error('Offline OCR language models not installed');
    for (const code of langs) {
      try {
        await fs.promises.access(path.join(tessdataDir, `${code}.traineddata.gz`));
      } catch {
        throw new Error(`OCR language pack missing: ${code}`);
      }
    }
    if (activeOcrWorker) {
      await activeOcrWorker.terminate().catch(() => undefined);
      activeOcrWorker = null;
    }
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker(langs.join('+'), 1, {
      langPath: tessdataDir,
      cacheMethod: 'none',
    });
    activeOcrWorker = worker;
    try {
      const timeoutPromise = new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error('OCR timeout (60s)')), 60_000),
      );
      const result = await Promise.race([
        worker.recognize(Buffer.from(payload.imageData), {}, { blocks: true }),
        timeoutPromise,
      ]);
      const rawWords: Array<{ text: string; confidence: number | null; bbox: { x0: number; y0: number; x1: number; y1: number }; blockIndex: number; lineIndex: number }> = [];
      (result.data.blocks || []).forEach((block, bIdx) => {
        let lIdx = 0;
        (block.paragraphs || []).forEach((para) => {
          (para.lines || []).forEach((line) => {
            (line.words || []).forEach((word) => {
              if (!word.text || !word.text.trim()) return;
              rawWords.push({
                text: word.text,
                confidence: typeof word.confidence === 'number' ? Math.round(word.confidence) : null,
                bbox: { x0: word.bbox.x0, y0: word.bbox.y0, x1: word.bbox.x1, y1: word.bbox.y1 },
                blockIndex: bIdx,
                lineIndex: lIdx,
              });
            });
            lIdx++;
          });
        });
      });
      return {
        engineVersion: 'tesseract.js 7.0.0 (tessdata_fast)',
        languages: langs,
        meanConfidence: typeof result.data.confidence === 'number' ? Math.round(result.data.confidence) : null,
        rawWords,
      };
    } finally {
      if (activeOcrWorker === worker) activeOcrWorker = null;
      await worker.terminate().catch(() => undefined);
    }
  });

  handleTrustedIpc('scan:saveExport', async (_event, payload: { data: Uint8Array; name: string; format: 'pdf' | 'txt' }) => {
    if (!payload || (payload.format !== 'pdf' && payload.format !== 'txt') || !(payload.data instanceof Uint8Array) || payload.data.byteLength === 0 || payload.data.byteLength > 256 * 1024 * 1024 || typeof payload.name !== 'string') {
      throw new Error('Invalid Scan export payload');
    }
    const stem = payload.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} ._-]/gu, '_').replace(/^\.+/, '').slice(0, 100) || 'sapira-scan';
    const ext = payload.format;
    const result = await dialog.showSaveDialog({
      title: 'Export Sapira Scan & OCR',
      defaultPath: path.join(app.getPath('documents'), `${stem}.${ext}`),
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true as const };
    const target = path.resolve(result.filePath);
    if (path.extname(target).toLowerCase() !== `.${ext}`) {
      throw new Error('Scan export extension mismatch');
    }
    const sessionsRoot = path.resolve(path.join(app.getPath('userData'), 'sapira-scan-sessions'));
    if (target === sessionsRoot || target.startsWith(`${sessionsRoot}${path.sep}`)) {
      throw new Error('Cannot overwrite internal Scan session storage');
    }
    const parent = path.dirname(target);
    const temp = path.join(parent, `.${path.basename(target)}.${randomUUID()}.tmp`);
    try {
      const handle = await fs.promises.open(temp, 'wx', 0o600);
      try {
        await handle.writeFile(Buffer.from(payload.data));
        await handle.sync();
      } finally {
        await handle.close();
      }
      await fs.promises.rename(temp, target);
      const written = await fs.promises.readFile(target);
      return {
        canceled: false as const,
        filePath: target,
        fileName: path.basename(target),
        byteLength: written.byteLength,
        sha256: createHash('sha256').update(written).digest('hex'),
      };
    } catch (error) {
      await fs.promises.rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
  });

  handleTrustedIpc('scan:saveExportImages', async (_event, payload: { files: Array<{ name: string; data: Uint8Array }> }) => {
    if (!payload || !Array.isArray(payload.files) || payload.files.length === 0 || payload.files.length > 200) {
      throw new Error('Invalid Scan page-images export payload');
    }
    const result = await dialog.showOpenDialog({
      title: 'Select Output Folder for Scan Pages',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths?.[0]) return { canceled: true as const };
    const dir = path.resolve(result.filePaths[0]);
    const sessionsRoot = path.resolve(path.join(app.getPath('userData'), 'sapira-scan-sessions'));
    if (dir === sessionsRoot || dir.startsWith(`${sessionsRoot}${path.sep}`)) {
      throw new Error('Cannot export into internal Scan session storage');
    }
    const saved: Array<{ fileName: string; byteLength: number; sha256: string }> = [];
    for (const item of payload.files) {
      if (!item || typeof item.name !== 'string' || !(item.data instanceof Uint8Array) || item.data.byteLength === 0 || item.data.byteLength > 64 * 1024 * 1024) {
        throw new Error('Invalid page image item');
      }
      const safeName = item.name.replace(/[^\p{L}\p{N} ._-]/gu, '_').replace(/^\.+/, '').slice(0, 120) || 'page.jpg';
      if (!/\.(png|jpe?g)$/i.test(safeName)) throw new Error('Invalid page image extension');
      const target = path.join(dir, safeName);
      const temp = path.join(dir, `.${safeName}.${randomUUID()}.tmp`);
      try {
        const handle = await fs.promises.open(temp, 'wx', 0o600);
        try {
          await handle.writeFile(Buffer.from(item.data));
          await handle.sync();
        } finally {
          await handle.close();
        }
        await fs.promises.rename(temp, target);
        const written = await fs.promises.readFile(target);
        saved.push({
          fileName: safeName,
          byteLength: written.byteLength,
          sha256: createHash('sha256').update(written).digest('hex'),
        });
      } catch (error) {
        await fs.promises.rm(temp, { force: true }).catch(() => undefined);
        throw error;
      }
    }
    return { canceled: false as const, directoryPath: dir, files: saved };
  });

  // The renderer only receives an opaque key for PDFs approved through the native dialog.
  const publishingReceipts = path.join(app.getPath('userData'), 'books-pdf-receipts');
  handleTrustedIpc('books:publishingArtifact', async (_event, id: string, action: string) => {
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) || !['check','open','reveal'].includes(action)) return 'unavailable';
    try {
      const record = JSON.parse(await fs.promises.readFile(path.join(publishingReceipts,id), 'utf8'));
      if (path.extname(record.target).toLowerCase() !== '.pdf') return 'unavailable';
      const stat = await fs.promises.lstat(record.target);
      if (!stat.isFile() || stat.size !== record.size || stat.size > 256*1024*1024) return 'changed';
      const hash = createHash('sha256');
      for await (const chunk of fs.createReadStream(record.target)) hash.update(chunk);
      if (hash.digest('hex') !== record.sha256) return 'changed';
      if (action === 'open' && await shell.openPath(record.target)) return 'unavailable';
      if (action === 'reveal') shell.showItemInFolder(record.target);
      return 'ok';
    } catch (e) { return (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'unavailable'; }
  });

  handleTrustedIpc('books:savePublishingExport', async (_event, payload: { data: Uint8Array; name: string; format: 'epub' | 'pdf' | 'json' }) => {
    if (!payload || !['epub', 'pdf', 'json'].includes(payload.format) || !(payload.data instanceof Uint8Array) || payload.data.byteLength === 0 || payload.data.byteLength > 256 * 1024 * 1024 || typeof payload.name !== 'string') throw new Error('Invalid Books export');
    const stem = payload.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} ._-]/gu, '_').replace(/^\.+/, '').slice(0, 100) || 'sapira-book';
    const extension = payload.format;
    const result = await dialog.showSaveDialog({ title: 'Export Sapira Books', defaultPath: path.join(app.getPath('documents'), `${stem}.${extension}`), filters: [{ name: extension.toUpperCase(), extensions: [extension] }] });
    if (result.canceled || !result.filePath) return { canceled: true as const };
    const target = path.resolve(result.filePath);
    if (path.extname(target).toLowerCase() !== `.${extension}`) throw new Error('Publishing export extension mismatch');
    const parent = path.dirname(target);
    const temp = path.join(parent, `.${path.basename(target)}.${randomUUID()}.tmp`);
    try {
      const handle = await fs.promises.open(temp, 'wx', 0o600);
      try { await handle.writeFile(Buffer.from(payload.data)); await handle.sync(); } finally { await handle.close(); }
      const expected = createHash('sha256').update(payload.data).digest('hex');
      if (createHash('sha256').update(await fs.promises.readFile(temp)).digest('hex') !== expected) throw Error('Staging mismatch');
      await fs.promises.rename(temp, target);
      const bytes = await fs.promises.readFile(target);
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      if (sha256 !== expected) throw Error('Saved bytes mismatch');
      let receiptId: string | undefined;
      if (extension === 'pdf' && bytes.subarray(0,5).toString() === '%PDF-') {
        try {
          const key = randomUUID();
          await fs.promises.mkdir(publishingReceipts,{recursive:true, mode:0o700});
          await fs.promises.writeFile(path.join(publishingReceipts,key), JSON.stringify({target,sha256,size:bytes.length}),{flag:'wx',mode:0o600});
          receiptId = key;
        } catch { /* Saving the PDF succeeded even if future access is unavailable. */ }
      }
      return { canceled: false as const, filePath: target, size: bytes.byteLength, sha256, receiptId };
    } catch (error) {
      await fs.promises.rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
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

  handleTrustedIpc('desk:updateMenuContext', (event, rawPayload: unknown) => {
    if (!isDeskMode() || process.platform !== 'darwin') return false;
    const senderWin = BrowserWindow.fromWebContents(event.sender);
    if (!senderWin || senderWin.isDestroyed()) return false;
    const nextCtx = validateDeskMenuContext(rawPayload);
    const prevCtx = windowDeskMenuContexts.get(senderWin.id);
    if (prevCtx && deskMenuContextEquals(prevCtx, nextCtx)) return true;
    windowDeskMenuContexts.set(senderWin.id, nextCtx);
    const focused = BrowserWindow.getFocusedWindow();
    if (!focused || focused.id === senderWin.id) {
      scheduleDeskMenuRebuild(senderWin);
    }
    return true;
  });

  // Print Studio Phase 1.1: Native printer enumeration & explicit OS print dialog (silent ALWAYS false)
  const activePrintWindows = new Set<number>();

  handleTrustedIpc('print:listPrinters', async (event) => {
    try {
      const list = await event.sender.getPrintersAsync();
      return list.map((p) => ({
        deviceId: String(p.name || ''),
        displayName: String(p.displayName || p.name || ''),
        isDefault: Boolean((p as { isDefault?: boolean }).isDefault),
        availability: 'available' as const,
        capabilities: {
          duplex: 'unknown' as const,
          color: 'unknown' as const,
          hardwareMargins: 'unknown' as const,
        },
      })).filter((p) => p.deviceId.length > 0);
    } catch {
      return [];
    }
  });

  handleTrustedIpc('print:dispatchPdf', async (event, rawPayload: unknown) => {
    const senderWin = BrowserWindow.fromWebContents(event.sender);
    if (!senderWin || senderWin.isDestroyed()) {
      return { status: 'failed', message: 'window-unavailable' };
    }
    if (activePrintWindows.has(senderWin.id)) {
      return { status: 'failed', message: 'print-dialog-already-open' };
    }
    if (!rawPayload || typeof rawPayload !== 'object') {
      return { status: 'failed', message: 'invalid-payload' };
    }
    const p = rawPayload as {
      pdfBytes?: unknown;
      pageImages?: unknown;
      pageRects?: unknown;
      sheetWidthMm?: unknown;
      sheetHeightMm?: unknown;
      deviceName?: unknown;
      copies?: unknown;
      landscape?: unknown;
    };
    const rawBytes = p.pdfBytes instanceof Uint8Array
      ? p.pdfBytes
      : ArrayBuffer.isView(p.pdfBytes)
        ? new Uint8Array(p.pdfBytes.buffer, p.pdfBytes.byteOffset, p.pdfBytes.byteLength)
        : null;
    if (!rawBytes || rawBytes.byteLength < 8 || rawBytes.byteLength > 64 * 1024 * 1024) {
      return { status: 'failed', message: 'invalid-pdf-bytes' };
    }
    // Verify %PDF- magic header
    if (rawBytes[0] !== 0x25 || rawBytes[1] !== 0x50 || rawBytes[2] !== 0x44 || rawBytes[3] !== 0x46) {
      return { status: 'failed', message: 'invalid-pdf-header' };
    }
    const { copies, sheetWidthMm: sheetW, sheetHeightMm: sheetH, pageImages, pageRects, deviceName } = p;
    if (typeof copies!=='number' || !Number.isInteger(copies) || copies<1 || copies>99 ||
        typeof sheetW!=='number' || typeof sheetH!=='number' ||
        ![sheetW,sheetH].every(n=>Number.isFinite(n)&&n>=50&&n<=1000) || p.landscape!==(sheetW>sheetH) ||
        (deviceName!==undefined && (typeof deviceName!=='string'|| !deviceName.trim()||deviceName.length>512||deviceName.includes('\0'))) ||
        !Array.isArray(pageImages) || !Array.isArray(pageRects) || pageRects.length!==pageImages.length ||
        !pageImages.length || pageImages.length>200 || pageImages.reduce((n,s)=>n+(typeof s==='string'?s.length:Infinity),0)>256*1024*1024 ||
        !pageImages.every(s=>typeof s==='string' && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(s))) {
      return { status:'failed',message:'invalid-print-job' };
    }
    const ownerId = senderWin.id;
    activePrintWindows.add(ownerId);
    const tmpJobDir = path.join(app.getPath('temp'), 'sapira-print-tmp', `job-${randomUUID()}`);
    let printWin: BrowserWindow | null = null;
    try {
      fs.mkdirSync(tmpJobDir, { recursive:true, mode:0o700 });
      const imgTags: string[] = [];
      for (let i = 0; i < pageImages.length; i += 1) {
        const isPng = pageImages[i].startsWith('data:image/png;');
        const b64 = pageImages[i].slice(pageImages[i].indexOf(',') + 1);
        const fileName = `page-${i}.${isPng ? 'png' : 'jpg'}`;
        fs.writeFileSync(path.join(tmpJobDir, fileName), Buffer.from(b64, 'base64'));
        imgTags.push(`<section class="p"><img style="${pageStyle(pageRects[i])}" src="${fileName}" alt="" /></section>`);
      }
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>${printCss(sheetW,sheetH)}</style></head><body>${imgTags.join('')}</body></html>`;
      const loadTarget = path.join(tmpJobDir, 'print.html');
      fs.writeFileSync(loadTarget, html, 'utf8');
      printWin = new BrowserWindow({
        show: false,
        width: 800,
        height: 1000,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          plugins: true,
        },
      });
      await printWin.loadFile(loadTarget);
      printWin.webContents.setZoomFactor(1);
      await printWin.webContents.executeJavaScript(
        'Promise.all([document.fonts.ready,...Array.from(document.images,i=>i.decode())]).then(()=>true)',
      );
      const outcome = await new Promise<{ status: 'accepted' | 'cancelled' | 'unknown' | 'failed'; message?: string }>((resolve) => {
        if (!printWin || printWin.isDestroyed()) {
          resolve({ status: 'failed', message: 'print-window-closed' });
          return;
        }
        printWin.webContents.print(nativeOptions(sheetW,sheetH,copies,deviceName),
          (success, reason) => resolve(printResult(success,reason)));
      });
      return outcome;
    } catch (err) {
      return { status: 'failed', message: err instanceof Error ? err.message : 'print-dispatch-failed' };
    } finally {
      activePrintWindows.delete(ownerId);
      try {
        if (printWin && !printWin.isDestroyed()) printWin.destroy();
      } catch { /* ignore */ }
      setTimeout(() => {
        try { fs.rmSync(tmpJobDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }, 4000);
    }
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

const windowDeskMenuContexts = new Map<number, DeskMenuContext>();
let deskMenuRebuildTimer: NodeJS.Timeout | null = null;
let lastAppliedDeskMenuCtx: DeskMenuContext | null = null;

function scheduleDeskMenuRebuild(targetWin: BrowserWindow | null) {
  if (deskMenuRebuildTimer) clearTimeout(deskMenuRebuildTimer);
  deskMenuRebuildTimer = setTimeout(() => {
    deskMenuRebuildTimer = null;
    applyDeskApplicationMenu(targetWin && !targetWin.isDestroyed() ? targetWin : BrowserWindow.getFocusedWindow());
  }, 40);
}

function handleDeskMenuCommand(commandId: string) {
  if (!DESK_MENU_COMMAND_IDS.has(commandId)) return;
  const targetWin = BrowserWindow.getFocusedWindow() ?? mainWindow;

  if (commandId === 'app.about' && (!targetWin || targetWin.isDestroyed())) {
    void dialog.showMessageBox({
      type: 'info',
      title: deskIdentity.productName,
      message: deskIdentity.productName,
      detail: `Version ${deskIdentity.version} · Local-first Desktop Office Suite`,
    });
    return;
  }

  if (!targetWin || targetWin.isDestroyed()) {
    if (commandId === 'file.new' || commandId === 'file.open') {
      createWindow();
      mainWindow?.webContents.once('did-finish-load', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('desk:menuCommand', commandId);
        }
      });
    }
    return;
  }

  if (commandId === 'file.closeWindow') {
    targetWin.close();
    return;
  }

  targetWin.webContents.send('desk:menuCommand', commandId);
}

function applyDeskApplicationMenu(targetWin: BrowserWindow | null) {
  if (!isDeskMode() || process.platform !== 'darwin') return;
  const hasLiveWindow = Boolean(targetWin && !targetWin.isDestroyed());
  const ctx: DeskMenuContext = hasLiveWindow && targetWin
    ? (windowDeskMenuContexts.get(targetWin.id) ?? { ...DEFAULT_DESK_MENU_CONTEXT, hasWindow: true })
    : { ...DEFAULT_DESK_MENU_CONTEXT, hasWindow: false };
  if (lastAppliedDeskMenuCtx && deskMenuContextEquals(lastAppliedDeskMenuCtx, ctx)) return;
  lastAppliedDeskMenuCtx = ctx;
  const template = buildDeskMacMenuTemplate(ctx, handleDeskMenuCommand, deskIdentity.productName);
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setupApplicationMenu() {
  const isMac = process.platform === 'darwin';
  if (isDeskMode() && isMac) {
    applyDeskApplicationMenu(mainWindow);
    return;
  }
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
  app.on('second-instance', (_event, argv, workingDirectory) => {
    const cliPaths = extractMediaPathsFromArgv(argv);
    const bookPaths = extractSapiraBookPathsFromArgv(argv, workingDirectory);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (bookPaths.length > 0) {
        if (!isDeskMode()) {
          loadDeskForSapiraBookFile();
          mainWindow.webContents.once('did-finish-load', () => { void dispatchSapiraBookPaths(bookPaths); });
        } else void dispatchSapiraBookPaths(bookPaths);
      }
      if (cliPaths.length > 0) {
        const items = collectMediaFromPaths(cliPaths);
        if (items.length > 0) {
          mainWindow.webContents.send('media:openFiles', items);
        }
      }
    } else if (bookPaths.length > 0) {
      deskModeRequestedByBookFile = true;
      spbOpenQueue.enqueueMany(bookPaths);
    }
  });
}

app.on('open-file', (event, filePath) => {
  event.preventDefault();
  if (isSapiraBookProjectPath(filePath)) {
    const needsDesk = !isDeskMode();
    deskModeRequestedByBookFile = true;
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (needsDesk) {
        loadDeskForSapiraBookFile();
        mainWindow.webContents.once('did-finish-load', () => { void dispatchSapiraBookPaths([filePath]); });
      } else void dispatchSapiraBookPaths([filePath]);
    } else {
      spbOpenQueue.enqueue(filePath);
    }
    return;
  }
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
  spbOpenQueue.enqueueMany(extractSapiraBookPathsFromArgv(process.argv));

  // Ensure YouTube Embed & CDN requests from Electron (file:// / localhost) send a valid HTTPS Referer (prevents Error 153)
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        '*://*.googlevideo.com/*',
        '*://*.youtube-nocookie.com/embed/*',
        '*://*.youtube.com/embed/*',
      ],
    },
    (details, callback) => {
      const requestHeaders = { ...details.requestHeaders };
      const isEmbed = /youtube(?:-nocookie)?\.com\/embed\//i.test(details.url);
      if (isEmbed) {
        const ref = requestHeaders.Referer || requestHeaders.referer || '';
        if (!ref || ref.startsWith('file://') || ref.includes('localhost') || ref.includes('127.0.0.1')) {
          delete requestHeaders.referer;
          requestHeaders.Referer = 'https://sapiraplayer.com/';
        }
      } else {
        if (!requestHeaders.Referer && !requestHeaders.referer) {
          requestHeaders.Referer = 'https://www.youtube.com/';
        }
        if (!requestHeaders.Origin && !requestHeaders.origin) {
          requestHeaders.Origin = 'https://www.youtube.com';
        }
      }
      callback({ requestHeaders });
    }
  );

  // Ensure remote radio, Jamendo, and podcast <audio>/<video> streams expose CORS headers
  // so Web Audio MediaElementAudioSourceNode can analyze real stereo levels and FFT bands
  // without zeroing audio output.
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: ['http://*/*', 'https://*/*'], types: ['media'] },
    (details, callback) => {
      const responseHeaders = { ...(details.responseHeaders || {}) };
      for (const key of Object.keys(responseHeaders)) {
        if (key.toLowerCase() === 'access-control-allow-origin') {
          delete responseHeaders[key];
        }
      }
      responseHeaders['Access-Control-Allow-Origin'] = ['*'];
      callback({ responseHeaders });
    }
  );

  setupApplicationMenu();
  initEngineConfigStore(app.getPath('userData'));
  initOnlineSubtitlesStore(app.getPath('userData'));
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
  stopTvRemoteServer();
});

app.on('window-all-closed', () => {
  stopTranscodeEngine();
  stopTvRemoteServer();
  app.quit();
});
