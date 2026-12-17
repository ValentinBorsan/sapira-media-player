import { spawn, spawnSync, type ChildProcess } from 'node:child_process';

export type VideoPipelineMode = 'direct' | 'remux' | 'hw-transcode' | 'sw-transcode';

export type VideoHardwareEncoderId =
  | 'h264_videotoolbox'
  | 'hevc_videotoolbox'
  | 'h264_nvenc'
  | 'hevc_nvenc'
  | 'av1_nvenc'
  | 'h264_qsv'
  | 'hevc_qsv'
  | 'av1_qsv'
  | 'h264_amf'
  | 'hevc_amf'
  | 'av1_amf'
  | 'h264_mf'
  | 'h264_vaapi'
  | 'libx264'
  | 'libx265'
  | 'libsvtav1'
  | 'libvpx-vp9';

export type VideoHdrFormat = 'HDR10' | 'HLG' | '10-bit';

export interface VideoEngineCapabilities {
  ffmpegAvailable: boolean;
  preferredVideoEncoder: VideoHardwareEncoderId;
  preferredEncoderLabel: string;
  availableHwEncoders: VideoHardwareEncoderId[];
  hwDecodeAccel: 'videotoolbox' | 'd3d11va' | 'cuda' | 'vaapi' | null;
  nativeHevcSupported: boolean;
  hdrTonemapSupported: boolean;
}

export interface VideoProbeInput {
  ext: string;
  videoCodec?: string;
  width?: number;
  height?: number;
  pixelFormat?: string;
  colorTransfer?: string;
  audioUnsupported: boolean;
  containerUnsupported: boolean;
}

export interface AdaptiveVideoDecision {
  pipelineMode: VideoPipelineMode;
  needsTranscode: boolean;
  canCopyVideo: boolean;
  videoEncoder: VideoHardwareEncoderId;
  encoderLabel: string;
  targetBitrateKbps: number;
  hdrFormat?: VideoHdrFormat;
  tonemapApplied: boolean;
  reason: string;
}

const REMUXABLE_VIDEO_CODECS = new Set(['h264', 'hevc', 'h265', 'vp9', 'av1']);

const ENCODER_LABELS: Record<VideoHardwareEncoderId, string> = {
  h264_videotoolbox: 'Apple VideoToolbox GPU',
  hevc_videotoolbox: 'Apple VideoToolbox HEVC GPU',
  h264_nvenc: 'NVIDIA NVENC GPU',
  hevc_nvenc: 'NVIDIA NVENC HEVC GPU',
  av1_nvenc: 'NVIDIA NVENC AV1 GPU',
  h264_qsv: 'Intel QuickSync GPU',
  hevc_qsv: 'Intel QuickSync HEVC GPU',
  av1_qsv: 'Intel QuickSync AV1 GPU',
  h264_amf: 'AMD AMF GPU',
  hevc_amf: 'AMD AMF HEVC GPU',
  av1_amf: 'AMD AMF AV1 GPU',
  h264_mf: 'Windows Media Foundation GPU',
  h264_vaapi: 'Linux VA-API GPU',
  libx264: 'Software CPU (x264)',
  libx265: 'Software CPU (x265 HEVC)',
  libsvtav1: 'Software CPU (SVT-AV1)',
  'libvpx-vp9': 'Software CPU (VP9)',
};

const videoCapsCache = new Map<string, Promise<VideoEngineCapabilities>>();

function outputListsEncoder(output: string, encoderName: string): boolean {
  return output.split(/\r?\n/).some((line) => {
    const columns = line.trim().split(/\s+/);
    return columns.length >= 2 && /^[A-Z.]{6}$/.test(columns[0]) && columns[1] === encoderName;
  });
}

function canEncodeTestFrame(ffmpegPath: string, encoderName: string): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let child: ChildProcess | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = (available: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(available);
    };
    child = spawn(
      ffmpegPath,
      [
        '-nostdin',
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=64x64:r=1',
        '-frames:v',
        '1',
        '-an',
        '-c:v',
        encoderName,
        '-f',
        'null',
        '-',
      ],
      { stdio: 'ignore', windowsHide: true }
    );
    timer = setTimeout(() => {
      child?.kill('SIGKILL');
      finish(false);
    }, 2500);
    child.once('error', () => finish(false));
    child.once('close', (code) => finish(code === 0));
  });
}

export function detectVideoEngineCapabilities(ffmpegPath: string | null): Promise<VideoEngineCapabilities> {
  const cacheKey = ffmpegPath || '';
  const existing = videoCapsCache.get(cacheKey);
  if (existing) {
    videoCapsCache.delete(cacheKey);
    videoCapsCache.set(cacheKey, existing);
    return existing;
  }
  const result = probeVideoEngineCapabilities(ffmpegPath);
  videoCapsCache.set(cacheKey, result);
  if (videoCapsCache.size > 8) {
    const oldestKey = videoCapsCache.keys().next().value;
    if (oldestKey !== undefined) videoCapsCache.delete(oldestKey);
  }
  return result;
}

async function probeVideoEngineCapabilities(ffmpegPath: string | null): Promise<VideoEngineCapabilities> {

  const platform = process.platform;
  const nativeHevcSupported = platform === 'darwin' || platform === 'win32';

  const fallback: VideoEngineCapabilities = {
    ffmpegAvailable: Boolean(ffmpegPath),
    preferredVideoEncoder: 'libx264',
    preferredEncoderLabel: ENCODER_LABELS.libx264,
    availableHwEncoders: [],
    hwDecodeAccel: null,
    nativeHevcSupported,
    hdrTonemapSupported: false,
  };

  if (!ffmpegPath) {
    return fallback;
  }

  try {
    const encRes = spawnSync(ffmpegPath, ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      timeout: 3500,
      windowsHide: true,
    });
    if (encRes.status !== 0) {
      return { ...fallback, ffmpegAvailable: false };
    }
    const encOut = `${encRes.stdout || ''}\n${encRes.stderr || ''}`;
    const hasEnc = (name: string) => outputListsEncoder(encOut, name);

    const candidateOrder: VideoHardwareEncoderId[] =
      platform === 'darwin'
        ? ['h264_videotoolbox']
        : platform === 'win32'
          ? ['h264_nvenc', 'h264_qsv', 'h264_amf', 'h264_mf']
          : ['h264_nvenc', 'h264_qsv'];

    // A listed encoder can still fail when its driver, device, or runtime is missing.
    // Exercise one tiny frame before offering it to the adaptive planner.
    const listedEncoders = candidateOrder.filter(hasEnc);
    const probeResults = await Promise.all(
      listedEncoders.map((encoder) => canEncodeTestFrame(ffmpegPath, encoder))
    );
    const availableHwEncoders = listedEncoders.filter((_, index) => probeResults[index]);
    const preferredVideoEncoder: VideoHardwareEncoderId = availableHwEncoders[0] || 'libx264';

    const hwDecodeAccel: VideoEngineCapabilities['hwDecodeAccel'] =
      preferredVideoEncoder === 'libx264'
        ? null
        : platform === 'darwin' && preferredVideoEncoder === 'h264_videotoolbox'
          ? 'videotoolbox'
          : preferredVideoEncoder === 'h264_nvenc'
            ? 'cuda'
            : platform === 'win32'
              ? 'd3d11va'
              : null;

    // Check if FFmpeg has both zscale & tonemap filters compiled for true HDR10 -> SDR tone mapping
    let hdrTonemapSupported = false;
    try {
      const fltRes = spawnSync(ffmpegPath, ['-hide_banner', '-filters'], {
        encoding: 'utf8',
        timeout: 2500,
        windowsHide: true,
      });
      const fltOut = `${fltRes.stdout || ''}\n${fltRes.stderr || ''}`;
      const hasFilter = (name: string) => fltOut.split(/\r?\n/).some((line) => {
        const columns = line.trim().split(/\s+/);
        return columns.length >= 2 && /^[A-Z.]{3}$/.test(columns[0]) && columns[1] === name;
      });
      hdrTonemapSupported = fltRes.status === 0 && hasFilter('zscale') && hasFilter('tonemap');
    } catch {
      hdrTonemapSupported = false;
    }

    return {
      ffmpegAvailable: true,
      preferredVideoEncoder,
      preferredEncoderLabel: ENCODER_LABELS[preferredVideoEncoder],
      availableHwEncoders,
      hwDecodeAccel,
      nativeHevcSupported,
      hdrTonemapSupported,
    };
  } catch {
    return { ...fallback, ffmpegAvailable: false };
  }
}

export function detectHdrFormat(
  pixelFormat?: string,
  colorTransfer?: string
): VideoHdrFormat | undefined {
  const trc = (colorTransfer || '').toLowerCase();
  if (trc.includes('smpte2084') || trc.includes('pq')) return 'HDR10';
  if (trc.includes('arib-std-b67') || trc.includes('hlg')) return 'HLG';
  if (pixelFormat && /10le|10be|p010|12le/i.test(pixelFormat)) return '10-bit';
  return undefined;
}

export function pickAdaptiveBitrateKbps(height?: number): number {
  if (!height || height <= 0) return 8500;
  if (height >= 2000) return 16000; // 4K UHD
  if (height >= 1350) return 12000; // 1440p QHD
  if (height >= 900) return 8500;   // 1080p Full HD
  return 4500;                      // 720p / SD
}

export function planAdaptiveVideo(
  input: VideoProbeInput,
  caps: VideoEngineCapabilities
): AdaptiveVideoDecision {
  const vCodec = (input.videoCodec || '').toLowerCase();
  const hdrFormat = detectHdrFormat(input.pixelFormat, input.colorTransfer);
  const targetBitrateKbps = pickAdaptiveBitrateKbps(input.height);

  const nativeVideoCodecs = new Set(['h264', 'vp8', 'vp9', 'av1', 'theora']);
  if (caps.nativeHevcSupported) {
    nativeVideoCodecs.add('hevc');
    nativeVideoCodecs.add('h265');
  }

  const videoUnsupported = Boolean(vCodec && !nativeVideoCodecs.has(vCodec));

  // 1. Direct Play (0% CPU overhead)
  if (!input.containerUnsupported && !videoUnsupported && !input.audioUnsupported) {
    return {
      pipelineMode: 'direct',
      needsTranscode: false,
      canCopyVideo: true,
      videoEncoder: caps.preferredVideoEncoder,
      encoderLabel: 'Native GPU Direct Play',
      targetBitrateKbps,
      hdrFormat,
      tonemapApplied: false,
      reason: `Video Direct Play · ${vCodec.toUpperCase()}${hdrFormat ? ` ${hdrFormat}` : ''}`,
    };
  }

  // 2. Zero-Copy Video Remux (0% CPU on video, transcode audio only)
  const is8BitFriendly = !input.pixelFormat || input.pixelFormat === 'yuv420p' || input.pixelFormat === 'nv12';
  const canCopyVideo = Boolean(
    caps.ffmpegAvailable &&
      !videoUnsupported &&
      REMUXABLE_VIDEO_CODECS.has(vCodec) &&
      (vCodec === 'hevc' || vCodec === 'h265' ? caps.nativeHevcSupported : is8BitFriendly)
  );

  if (canCopyVideo) {
    return {
      pipelineMode: 'remux',
      needsTranscode: true,
      canCopyVideo: true,
      videoEncoder: caps.preferredVideoEncoder,
      encoderLabel: 'Zero-Copy Video Remux',
      targetBitrateKbps,
      hdrFormat,
      tonemapApplied: false,
      reason: `Zero-Copy Remux (${vCodec.toUpperCase()} passthrough)`,
    };
  }

  // 3. GPU Hardware Transcode or CPU Fallback
  const isHw = caps.preferredVideoEncoder !== 'libx264';
  const tonemapApplied = Boolean((hdrFormat === 'HDR10' || hdrFormat === 'HLG') && caps.hdrTonemapSupported);
  const hdrFallbackReason =
    (hdrFormat === 'HDR10' || hdrFormat === 'HLG') && !caps.hdrTonemapSupported
      ? ' · HDR tone mapping unavailable; source color metadata retained'
      : '';

  return {
    pipelineMode: isHw ? 'hw-transcode' : 'sw-transcode',
    needsTranscode: Boolean(caps.ffmpegAvailable),
    canCopyVideo: false,
    videoEncoder: caps.preferredVideoEncoder,
    encoderLabel: caps.preferredEncoderLabel,
    targetBitrateKbps,
    hdrFormat,
    tonemapApplied,
    reason: isHw
      ? `GPU Adaptive Video (${caps.preferredEncoderLabel}${tonemapApplied ? ' · HDR→SDR' : hdrFallbackReason})`
      : `CPU Adaptive Video (${vCodec.toUpperCase() || 'Video'} → H.264${tonemapApplied ? ' · HDR→SDR' : hdrFallbackReason})`,
  };
}

export function buildVideoInputHwArgs(
  caps: VideoEngineCapabilities,
  forceSoftware = false
): string[] {
  if (forceSoftware || !caps.hwDecodeAccel) return [];
  // VideoToolbox & D3D11VA auto-decode to system memory cleanly for filter/encode chains
  return ['-hwaccel', caps.hwDecodeAccel];
}

export function buildVideoEncoderArgs(params: {
  encoder: VideoHardwareEncoderId;
  bitrateKbps: number;
  hdrFormat?: VideoHdrFormat;
  tonemapSupported: boolean;
  forceSoftware?: boolean;
}): string[] {
  const effectiveEncoder: VideoHardwareEncoderId = params.forceSoftware ? 'libx264' : params.encoder;
  const br = `${Math.max(2500, Math.min(20000, params.bitrateKbps))}k`;
  const isTrueHdr = params.hdrFormat === 'HDR10' || params.hdrFormat === 'HLG';

  const filterAndColorArgs: string[] = [];
  if (isTrueHdr && params.tonemapSupported) {
    filterAndColorArgs.push(
      '-vf',
      'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-colorspace',
      'bt709'
    );
  } else if (isTrueHdr) {
    // Do not tag PQ/HLG pixels as BT.709 unless the tone-map filter actually ran.
    // Keep source color metadata and only request the encoder's compatible pixel format.
    filterAndColorArgs.push(
      '-pix_fmt',
      'yuv420p'
    );
  } else {
    filterAndColorArgs.push('-pix_fmt', 'yuv420p');
  }

  switch (effectiveEncoder) {
    case 'h264_videotoolbox':
      return ['-c:v', 'h264_videotoolbox', '-b:v', br, '-realtime', 'true', '-allow_sw', '1', ...filterAndColorArgs];
    case 'hevc_videotoolbox':
      return ['-c:v', 'hevc_videotoolbox', '-b:v', br, '-tag:v', 'hvc1', '-allow_sw', '1', ...filterAndColorArgs];
    case 'h264_nvenc':
      return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '21', '-maxrate', br, '-bufsize', br, ...filterAndColorArgs];
    case 'hevc_nvenc':
      return ['-c:v', 'hevc_nvenc', '-preset', 'p4', '-cq', '23', '-tag:v', 'hvc1', '-maxrate', br, '-bufsize', br, ...filterAndColorArgs];
    case 'av1_nvenc':
      return ['-c:v', 'av1_nvenc', '-preset', 'p4', '-cq', '28', '-maxrate', br, '-bufsize', br, ...filterAndColorArgs];
    case 'h264_qsv':
      return ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-global_quality', '21', ...filterAndColorArgs];
    case 'hevc_qsv':
      return ['-c:v', 'hevc_qsv', '-preset', 'veryfast', '-global_quality', '23', '-tag:v', 'hvc1', ...filterAndColorArgs];
    case 'av1_qsv':
      return ['-c:v', 'av1_qsv', '-preset', 'veryfast', '-global_quality', '28', ...filterAndColorArgs];
    case 'h264_amf':
      return ['-c:v', 'h264_amf', '-quality', 'speed', '-rc', 'cqp', '-qp_i', '21', '-qp_p', '21', ...filterAndColorArgs];
    case 'hevc_amf':
      return ['-c:v', 'hevc_amf', '-quality', 'speed', '-tag:v', 'hvc1', ...filterAndColorArgs];
    case 'av1_amf':
      return ['-c:v', 'av1_amf', '-quality', 'speed', ...filterAndColorArgs];
    case 'h264_mf':
      return ['-c:v', 'h264_mf', '-b:v', br, ...filterAndColorArgs];
    case 'libx265':
      return ['-c:v', 'libx265', '-preset', 'veryfast', '-crf', '23', '-tag:v', 'hvc1', ...filterAndColorArgs];
    case 'libsvtav1':
      return ['-c:v', 'libsvtav1', '-preset', '8', '-crf', '30', ...filterAndColorArgs];
    case 'libvpx-vp9':
      return ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '6', '-crf', '30', '-b:v', '0', ...filterAndColorArgs];
    case 'h264_vaapi':
    case 'libx264':
    default:
      return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', ...filterAndColorArgs];
  }
}
