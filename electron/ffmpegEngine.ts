import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import {
  detectEngineCapabilities,
  planAdaptiveEngines,
  type AdaptiveEngineCapabilities,
  type AdaptivePipelineMode,
} from './sapiraAdaptiveEngine';
import {
  buildVideoEncoderArgs,
  buildVideoInputHwArgs,
  type VideoHardwareEncoderId,
  type VideoHdrFormat,
} from './sapiraVideoEngine';
import {
  buildStandaloneAudioArgs,
  buildVideoAudioTrackArgs,
} from './sapiraAudioEngine';
import {
  getEngineConfig,
  inspectCodecLibrary,
  saveEngineConfig,
  type CodecLibrarySnapshot,
  type SapiraEngineConfig,
} from './sapiraCodecLibrary';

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

export interface MediaProbeResult {
  ffmpegAvailable: boolean;
  duration: number;
  formatName?: string;
  bitRate?: number;
  videoCodec?: string;
  width?: number;
  height?: number;
  fps?: number;
  hdrFormat?: VideoHdrFormat;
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

const TEXT_SUB_CODECS = new Set([
  'subrip',
  'srt',
  'ass',
  'ssa',
  'webvtt',
  'mov_text',
  'text',
  'subviewer',
  'microdvd',
]);

const FORCE_TRANSCODE_EXTS = new Set([
  '.avi',
  '.flv',
  '.wmv',
  '.mpg',
  '.mpeg',
  '.vob',
  '.m2ts',
  '.mts',
  '.ts',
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
  '.3gp',
  '.wma',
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
  '.caf',
  '.aifc',
  '.tak',
  '.tta',
  '.dsf',
  '.dff',
  '.mod',
  '.xm',
  '.it',
  '.s3m',
]);

let cachedFfmpegPath: string | null | undefined;
let cachedFfprobePath: string | null | undefined;
let serverPort = 0;
const streamSigningKey = crypto.randomBytes(32);

function signStreamQuery(query: URLSearchParams): string {
  return crypto.createHmac('sha256', streamSigningKey).update(query.toString()).digest('hex');
}
const activeFfmpegProcs = new Set<ChildProcess>();
let activeStreamKey = '';
let transcodeServer: http.Server | null = null;

export interface DualStreamSource {
  videoUrl: string;
  audioUrl: string;
  copyVideo: boolean;
  userAgent?: string;
}

const resolvedStreams = new Set<string>();
const resolvedDualStreams = new Map<string, DualStreamSource>();

export function registerResolvedStream(source: string): void {
  if (!/^https?:\/\//i.test(source)) return;
  resolvedStreams.delete(source);
  resolvedStreams.add(source);
  if (resolvedStreams.size > 128) {
    const oldest = resolvedStreams.values().next().value;
    if (oldest) resolvedStreams.delete(oldest);
  }
}

export function registerResolvedDualStream(source: DualStreamSource): string {
  const key = `mux://${crypto.randomBytes(12).toString('hex')}`;
  resolvedDualStreams.set(key, source);
  if (resolvedDualStreams.size > 64) {
    const oldest = resolvedDualStreams.keys().next().value;
    if (oldest) resolvedDualStreams.delete(oldest);
  }
  return key;
}

export function isResolvedStream(source: string): boolean {
  return resolvedStreams.has(source) || resolvedDualStreams.has(source);
}


function findBinary(name: 'ffmpeg' | 'ffprobe'): string | null {
  const isWin = process.platform === 'win32';
  const binName = isWin ? `${name}.exe` : name;

  const candidates: string[] = [];
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, binName));
    candidates.push(path.join(process.resourcesPath, 'bin', binName));
  }
  if (!isWin) {
    candidates.push(
      `/opt/homebrew/bin/${binName}`,
      `/usr/local/bin/${binName}`,
      `/usr/bin/${binName}`
    );
  } else {
    candidates.push(
      `C:\\ffmpeg\\bin\\${binName}`,
      path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', binName)
    );
  }

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  try {
    const cmd = isWin ? 'where' : 'which';
    const res = spawnSync(cmd, [binName], { encoding: 'utf8', timeout: 2500, windowsHide: true });
    if (res.status === 0 && res.stdout) {
      const first = res.stdout.split(/\r?\n/)[0]?.trim();
      if (first && fs.existsSync(first)) return first;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function getFfmpegPath(): string | null {
  const custom = getEngineConfig().customFfmpegPath;
  if (custom && fs.existsSync(custom)) return custom;
  if (cachedFfmpegPath === undefined) {
    cachedFfmpegPath = findBinary('ffmpeg');
  }
  return cachedFfmpegPath;
}

export function getFfprobePath(): string | null {
  if (cachedFfprobePath === undefined) {
    cachedFfprobePath = findBinary('ffprobe');
  }
  return cachedFfprobePath;
}

export function getAdaptiveEngineCapabilities(): Promise<AdaptiveEngineCapabilities> {
  return detectEngineCapabilities(getFfmpegPath());
}

export function getCodecLibrarySnapshot(): CodecLibrarySnapshot {
  return inspectCodecLibrary(getFfmpegPath());
}

export function updateEngineConfig(patch: Partial<SapiraEngineConfig>): CodecLibrarySnapshot {
  saveEngineConfig(patch);
  cachedFfmpegPath = undefined;
  probeCache.clear();
  return inspectCodecLibrary(getFfmpegPath());
}

interface CachedProbeEntry {
  mtimeMs: number;
  size: number;
  result: MediaProbeResult;
}

const probeCache = new Map<string, CachedProbeEntry>();

export async function probeMediaFile(filePath: string): Promise<MediaProbeResult> {
  const ffmpeg = getFfmpegPath();
  const ffprobe = getFfprobePath();
  const ext = path.extname(filePath).toLowerCase();

  const fallback: MediaProbeResult = {
    ffmpegAvailable: Boolean(ffmpeg),
    duration: 0,
    audioTracks: [],
    subtitleTracks: [],
    chapters: [],
    needsTranscode: Boolean(ffmpeg && FORCE_TRANSCODE_EXTS.has(ext)),
    canCopyVideo: false,
  };

  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    return fallback;
  }

  const cached = probeCache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.result;
  }

  if (!ffprobe) {
    return fallback;
  }

  return new Promise((resolve) => {
    const cacheAndResolve = (res: MediaProbeResult) => {
      if (probeCache.size >= 256) {
        const oldestKey = probeCache.keys().next().value;
        if (oldestKey) probeCache.delete(oldestKey);
      }
      probeCache.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, result: res });
      resolve(res);
    };

    const proc = spawn(ffprobe, [
      '-v',
      'quiet',
      '-probesize',
      '2000000',
      '-analyzeduration',
      '2000000',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      '-show_chapters',
      filePath,
    ]);

    let stdout = '';
    proc.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });

    proc.on('error', () => resolve(fallback));
    proc.on('close', async (code) => {
      if (code !== 0 || !stdout) {
        resolve(fallback);
        return;
      }
      try {
        const parsed = JSON.parse(stdout);
        const streams: Array<Record<string, unknown>> = Array.isArray(parsed.streams)
          ? parsed.streams
          : [];
        const fmt: Record<string, unknown> = parsed.format ?? {};

        const duration = Number.parseFloat(String(fmt.duration ?? '0')) || 0;
        const bitRate = Number.parseInt(String(fmt.bit_rate ?? '0'), 10) || undefined;
        const formatName = typeof fmt.format_name === 'string' ? fmt.format_name : undefined;

        let videoCodec: string | undefined;
        let width: number | undefined;
        let height: number | undefined;
        let fps: number | undefined;
        let pixelFormat: string | undefined;
        let colorTransfer: string | undefined;

        const audioTracks: ProbedAudioTrack[] = [];
        const subtitleTracks: ProbedSubtitleTrack[] = [];

        for (const s of streams) {
          const codecType = String(s.codec_type ?? '');
          const codecName = String(s.codec_name ?? '').toLowerCase();
          const streamIndex = Number(s.index ?? 0);
          const tags = (s.tags as Record<string, string> | undefined) ?? {};

          if (codecType === 'video' && !videoCodec && s.disposition && !(s.disposition as Record<string, number>).attached_pic) {
            videoCodec = codecName;
            width = Number(s.width) || undefined;
            height = Number(s.height) || undefined;
            pixelFormat = typeof s.pix_fmt === 'string' ? s.pix_fmt : undefined;
            colorTransfer = typeof s.color_transfer === 'string' ? s.color_transfer : undefined;
            if (typeof s.r_frame_rate === 'string' && s.r_frame_rate.includes('/')) {
              const [num, den] = s.r_frame_rate.split('/').map(Number);
              if (num > 0 && den > 0) fps = Math.round((num / den) * 100) / 100;
            }
          } else if (codecType === 'audio') {
            const sampleRate = Number.parseInt(String(s.sample_rate ?? '0'), 10) || undefined;
            const rawBits =
              Number.parseInt(String(s.bits_per_raw_sample ?? '0'), 10) ||
              Number.parseInt(String(s.bits_per_sample ?? '0'), 10) ||
              undefined;
            audioTracks.push({
              trackIndex: audioTracks.length,
              streamIndex,
              codec: codecName,
              channels: Number(s.channels ?? 2),
              sampleRate,
              bitDepth: rawBits,
              language: tags.language || tags.LANGUAGE,
              title: tags.title || tags.TITLE,
            });
          } else if (codecType === 'subtitle' && TEXT_SUB_CODECS.has(codecName)) {
            subtitleTracks.push({
              trackIndex: subtitleTracks.length,
              streamIndex,
              codec: codecName,
              language: tags.language || tags.LANGUAGE,
              title: tags.title || tags.TITLE,
            });
          }
        }

        const primaryAudio = audioTracks[0];
        const caps = await detectEngineCapabilities(ffmpeg);
        const decision = planAdaptiveEngines({
          ext,
          containerUnsupported: FORCE_TRANSCODE_EXTS.has(ext),
          hasVideo: Boolean(videoCodec),
          videoCodec,
          width,
          height,
          pixelFormat,
          colorTransfer,
          audioCodec: primaryAudio?.codec,
          audioChannels: primaryAudio?.channels,
          audioSampleRate: primaryAudio?.sampleRate,
          audioBitDepth: primaryAudio?.bitDepth,
          caps,
        });

        const rawChapters: Array<Record<string, unknown>> = Array.isArray(parsed.chapters)
          ? parsed.chapters
          : [];
        const chapters: ProbedChapter[] = rawChapters
          .map((ch, idx) => {
            const start = Number.parseFloat(String(ch.start_time ?? '0')) || 0;
            const end = Number.parseFloat(String(ch.end_time ?? '0')) || 0;
            const tags = (ch.tags as Record<string, string> | undefined) ?? {};
            const title = tags.title || tags.TITLE || `Chapter ${idx + 1}`;
            return { start, end, title };
          })
          .filter((ch) => ch.end > ch.start);

        cacheAndResolve({
          ffmpegAvailable: Boolean(ffmpeg),
          duration,
          formatName,
          bitRate,
          videoCodec,
          width,
          height,
          fps,
          hdrFormat: decision.hdrFormat,
          hiResBadge: decision.hiResBadge,
          audioTracks,
          subtitleTracks,
          chapters,
          needsTranscode: decision.needsTranscode,
          canCopyVideo: decision.canCopyVideo,
          useLosslessAudio: decision.useLosslessAudio,
          cinemaDownmix: decision.cinemaDownmix,
          targetBitrateKbps: decision.targetBitrateKbps,
          targetSampleRate: decision.targetSampleRate,
          pipelineMode: decision.pipelineMode,
          videoReason: decision.videoReason,
          audioReason: decision.audioReason,
          engineReason: decision.engineReason,
          encoderLabel: decision.encoderLabel,
        });
      } catch {
        resolve(fallback);
      }
    });
  });
}

export async function extractEmbeddedSubtitle(
  filePath: string,
  subTrackIndex: number
): Promise<string | null> {
  const ffmpeg = getFfmpegPath();
  if (!ffmpeg || !fs.existsSync(filePath)) return null;

  return new Promise((resolve) => {
    const proc = spawn(ffmpeg, [
      '-v',
      'error',
      '-i',
      filePath,
      '-map',
      `0:s:${subTrackIndex}`,
      '-f',
      'srt',
      '-',
    ]);

    let out = '';
    proc.stdout.on('data', (chunk) => {
      out += String(chunk);
    });
    proc.on('error', () => resolve(null));
    proc.on('close', (code) => {
      resolve(code === 0 && out.trim().length > 0 ? out : null);
    });
  });
}

function killActiveFfmpeg() {
  for (const proc of activeFfmpegProcs) {
    try {
      proc.kill('SIGKILL');
    } catch {
      // Ignore
    }
  }
  activeFfmpegProcs.clear();
}

export function startTranscodeServer(): Promise<number> {
  if (transcodeServer && serverPort > 0) {
    return Promise.resolve(serverPort);
  }

  return new Promise((resolve) => {
    transcodeServer = http.createServer(async (req, res) => {
      try {
        const corsHeaders = {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          'Access-Control-Allow-Headers': 'Range, Content-Type',
        };
        if (req.method === 'OPTIONS') {
          res.writeHead(204, corsHeaders);
          res.end();
          return;
        }

        const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${serverPort}`);
        const signature = reqUrl.searchParams.get('token') ?? '';
        reqUrl.searchParams.delete('token');
        const signed = /^[0-9a-f]{64}$/.test(signature) &&
          crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(signStreamQuery(reqUrl.searchParams), 'hex'));
        if (reqUrl.pathname !== '/stream' || !signed || (req.method !== 'GET' && req.method !== 'HEAD')) {
          res.writeHead(403, corsHeaders);
          res.end('Forbidden');
          return;
        }

        const filePath = reqUrl.searchParams.get('path') || '';
        const kind = reqUrl.searchParams.get('kind') === 'audio' ? 'audio' : 'video';
        const startSec = Math.max(0, Number.parseFloat(reqUrl.searchParams.get('start') || '0') || 0);
        const audioIdx = Math.max(0, Number.parseInt(reqUrl.searchParams.get('audioIdx') || '0', 10) || 0);
        const copyVideo = reqUrl.searchParams.get('copyVideo') === '1';
        const losslessAudio = reqUrl.searchParams.get('lossless') === '1';
        const cinemaDownmix = reqUrl.searchParams.get('downmix') === '1';
        const bitrateKbps = Number.parseInt(reqUrl.searchParams.get('bitrate') || '8500', 10) || 8500;
        const sampleRate = Number.parseInt(reqUrl.searchParams.get('sr') || '0', 10) || undefined;
        const hdrParam = reqUrl.searchParams.get('hdr') || '';
        const hdrFormat: VideoHdrFormat | undefined =
          hdrParam === 'HDR10' || hdrParam === 'HLG' || hdrParam === '10-bit'
            ? hdrParam
            : hdrParam === '1'
              ? '10-bit'
              : undefined;

        const ffmpeg = getFfmpegPath();
        const dual = resolvedDualStreams.get(filePath);
        const remote = Boolean(dual) || isResolvedStream(filePath);
        if (!ffmpeg || !filePath || (!remote && !fs.existsSync(filePath))) {
          res.writeHead(404, corsHeaders);
          res.end('Not found');
          return;
        }

        if (req.method === 'HEAD') {
          res.writeHead(200, {
            ...corsHeaders,
            'Content-Type': kind === 'audio' && !dual ? (losslessAudio ? 'audio/flac' : 'audio/mpeg') : 'video/mp4',
            'Cache-Control': 'no-store',
          });
          res.end();
          return;
        }

        const nextKey = `${filePath}|${startSec}|${audioIdx}|${kind}`;
        if (activeStreamKey !== nextKey) {
          killActiveFfmpeg();
          activeStreamKey = nextKey;
        }

        const ytHeaders = 'Referer: https://www.youtube.com/\r\nOrigin: https://www.youtube.com\r\n';
        const caps = await detectEngineCapabilities(ffmpeg);
        const engineCfg = getEngineConfig();
        const shouldCopyVideo = dual ? dual.copyVideo && copyVideo : copyVideo;
        const effectiveBitrateKbps =
          engineCfg.profile === 'studio'
            ? Math.round(bitrateKbps * 1.35)
            : engineCfg.profile === 'eco'
              ? Math.round(bitrateKbps * 0.6)
              : bitrateKbps;
        const chosenVideoEncoder: VideoHardwareEncoderId =
          engineCfg.videoCodec !== 'auto'
            ? (engineCfg.videoCodec as VideoHardwareEncoderId)
            : caps.video.preferredVideoEncoder;

        const buildArgs = (forceSoftware: boolean): { args: string[]; contentType: string } => {
          const args: string[] = ['-v', 'error', '-fflags', '+genpts+discardcorrupt'];
          if (dual) {
            const buildNetArgs = () => {
              const netArgs = [
                '-protocol_whitelist',
                'http,https,tcp,tls,crypto',
                '-rw_timeout',
                '15000000',
                '-headers',
                ytHeaders,
              ];
              if (dual.userAgent) {
                netArgs.push('-user_agent', dual.userAgent);
              }
              return netArgs;
            };
            args.push(...buildNetArgs());
            if (startSec > 0) args.push('-ss', startSec.toFixed(2));
            args.push('-i', dual.videoUrl);
            args.push(...buildNetArgs());
            if (startSec > 0) args.push('-ss', startSec.toFixed(2));
            args.push('-i', dual.audioUrl);
          } else {
            if (kind === 'video' && !shouldCopyVideo && !remote) {
              args.push(...buildVideoInputHwArgs(caps.video, forceSoftware));
            }
            if (startSec > 0) {
              args.push('-ss', startSec.toFixed(2));
            }
            if (remote) {
              args.push(
                '-protocol_whitelist',
                'http,https,tcp,tls,crypto',
                '-rw_timeout',
                '10000000',
                '-headers',
                ytHeaders
              );
            }
            args.push('-i', filePath);
          }

          if (kind === 'audio' && !dual) {
            const audioOut = buildStandaloneAudioArgs({
              audioIdx,
              losslessFlac: losslessAudio,
              sampleRate,
              preferredCodec: engineCfg.audioCodec,
            });
            args.push(...audioOut.args);
            return { args, contentType: audioOut.contentType };
          }

          if (dual) {
            args.push('-map', '0:v:0?', '-map', '1:a:0?');
          } else {
            args.push('-map', '0:v:0?', '-map', `0:a:${audioIdx}?`);
          }

          if (shouldCopyVideo) {
            args.push('-c:v', 'copy');
          } else {
            args.push(
              ...buildVideoEncoderArgs({
                encoder: chosenVideoEncoder,
                bitrateKbps: effectiveBitrateKbps,
                hdrFormat,
                tonemapSupported: caps.video.hdrTonemapSupported && engineCfg.hdrTonemap,
                forceSoftware,
              })
            );
          }

          args.push(
            ...buildVideoAudioTrackArgs(cinemaDownmix && engineCfg.cinemaDownmix),
            '-max_muxing_queue_size',
            '1024',
            '-movflags',
            'frag_keyframe+empty_moov+default_base_moof',
            '-f',
            'mp4',
            'pipe:1'
          );
          return { args, contentType: 'video/mp4' };
        };

        const canTryHw = kind === 'video' && !shouldCopyVideo && chosenVideoEncoder !== 'libx264';
        const runFfmpegAttempt = (forceSoftware: boolean) => {
          const { args, contentType } = buildArgs(forceSoftware);
          const proc = spawn(ffmpeg, args, { stdio: ['ignore', 'pipe', 'ignore'] });
          activeFfmpegProcs.add(proc);
          let sentBytes = false;
          let fallbackTriggered = false;

          proc.stdout.on('data', (chunk: Buffer) => {
            if (!sentBytes) {
              sentBytes = true;
              if (!res.headersSent) {
                res.writeHead(200, {
                  'Content-Type': contentType,
                  'Cache-Control': 'no-store',
                  'Access-Control-Allow-Origin': '*',
                });
              }
            }
            if (!res.destroyed) {
              res.write(chunk);
            }
          });

          const cleanup = () => {
            activeFfmpegProcs.delete(proc);
            try {
              proc.kill('SIGKILL');
            } catch {
              // Ignore
            }
          };

          res.once('close', cleanup);

          proc.on('close', (code) => {
            activeFfmpegProcs.delete(proc);
            // Automatic GPU -> CPU fallback if hardware encode failed before emitting bytes
            if (!sentBytes && !forceSoftware && canTryHw && code !== 0 && !res.destroyed) {
              fallbackTriggered = true;
              res.removeListener('close', cleanup);
              runFfmpegAttempt(true);
              return;
            }
            if (!fallbackTriggered && !res.writableEnded) {
              res.end();
            }
          });

          proc.on('error', () => {
            activeFfmpegProcs.delete(proc);
            if (!sentBytes && !forceSoftware && canTryHw && !res.destroyed) {
              fallbackTriggered = true;
              res.removeListener('close', cleanup);
              runFfmpegAttempt(true);
              return;
            }
            if (!res.headersSent) res.writeHead(500);
            if (!res.writableEnded) res.end();
          });
        };

        runFfmpegAttempt(false);
      } catch {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      }
    });

    transcodeServer.listen(0, '127.0.0.1', () => {
      const addr = transcodeServer?.address();
      if (addr && typeof addr === 'object') {
        serverPort = addr.port;
      }
      resolve(serverPort);
    });
  });
}

export async function buildTranscodeStreamUrl(params: {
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
}): Promise<string> {
  const port = await startTranscodeServer();
  const q = new URLSearchParams({
    path: params.filePath,
    kind: params.kind,
    start: String(params.startSeconds ?? 0),
    audioIdx: String(params.audioTrackIndex ?? 0),
    copyVideo: params.copyVideo ? '1' : '0',
    lossless: params.losslessAudio ? '1' : '0',
    downmix: params.cinemaDownmix ? '1' : '0',
    bitrate: String(params.targetBitrateKbps ?? 8500),
    sr: String(params.targetSampleRate ?? 0),
    hdr: params.hdrFormat ? params.hdrFormat : params.isHdr ? '10-bit' : '',
    t: String(Date.now()),
  });
  q.set('token', signStreamQuery(q));
  return `http://127.0.0.1:${port}/stream?${q.toString()}`;
}

export function stopTranscodeEngine() {
  killActiveFfmpeg();
  if (transcodeServer) {
    transcodeServer.close();
    transcodeServer = null;
  }
}
