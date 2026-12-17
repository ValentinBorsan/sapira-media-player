import { spawnSync } from 'node:child_process';

export type AudioPipelineMode =
  | 'direct'
  | 'lossless-flac'
  | 'cinema-downmix'
  | 'aac-transcode'
  | 'mp3-transcode';

export interface AudioEngineCapabilities {
  ffmpegAvailable: boolean;
  flacEncoderAvailable: boolean;
  aacEncoderAvailable: boolean;
  cinemaDownmixAvailable: boolean;
}

export interface AudioProbeInput {
  ext: string;
  codec?: string;
  channels?: number;
  sampleRate?: number;
  bitDepth?: number;
  isVideoTrack: boolean;
  containerUnsupported: boolean;
}

export interface AdaptiveAudioDecision {
  pipelineMode: AudioPipelineMode;
  audioUnsupported: boolean;
  useLosslessFlac: boolean;
  cinemaDownmix: boolean;
  isHiRes: boolean;
  hiResBadge?: string;
  targetSampleRate?: number;
  reason: string;
}

const LOSSLESS_AUDIO_CODECS = new Set([
  'flac',
  'alac',
  'ape',
  'wavpack',
  'wv',
  'tak',
  'tta',
  'mlp',
  'truehd',
  'pcm_s16le',
  'pcm_s16be',
  'pcm_s24le',
  'pcm_s24be',
  'pcm_s32le',
  'pcm_f32le',
  'pcm_f64le',
  'dsd_lsbf',
  'dsd_msbf',
  'dsd_lsbf_planar',
  'dsd_msbf_planar',
]);

const NATIVE_AUDIO_CODECS = new Set([
  'aac',
  'mp3',
  'opus',
  'vorbis',
  'flac',
  'pcm_s16le',
  'pcm_s24le',
  'pcm_f32le',
]);

const LOSSLESS_AUDIO_EXTS = new Set([
  '.ape',
  '.wv',
  '.tak',
  '.tta',
  '.dsf',
  '.dff',
  '.alac',
  '.caf',
  '.aifc',
  '.thd',
  '.mlp',
]);

let cachedAudioCaps: AudioEngineCapabilities | null = null;
let cachedAudioCapsPath: string | null | undefined;

function outputListsEncoder(output: string, encoderName: string): boolean {
  return output.split(/\r?\n/).some((line) => {
    const columns = line.trim().split(/\s+/);
    return columns.length >= 2 && /^[A-Z.]{6}$/.test(columns[0]) && columns[1] === encoderName;
  });
}

function outputListsFilter(output: string, filterName: string): boolean {
  return output.split(/\r?\n/).some((line) => {
    const columns = line.trim().split(/\s+/);
    return columns.length >= 2 && /^[A-Z.]{3}$/.test(columns[0]) && columns[1] === filterName;
  });
}

export function detectAudioEngineCapabilities(ffmpegPath: string | null): AudioEngineCapabilities {
  if (cachedAudioCaps && cachedAudioCapsPath === ffmpegPath) {
    return cachedAudioCaps;
  }

  const fallback: AudioEngineCapabilities = {
    ffmpegAvailable: Boolean(ffmpegPath),
    flacEncoderAvailable: false,
    aacEncoderAvailable: false,
    cinemaDownmixAvailable: false,
  };

  if (!ffmpegPath) {
    cachedAudioCaps = fallback;
    cachedAudioCapsPath = null;
    return fallback;
  }

  try {
    const encRes = spawnSync(ffmpegPath, ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
    });
    if (encRes.status !== 0) {
      cachedAudioCaps = { ...fallback, ffmpegAvailable: false };
      cachedAudioCapsPath = ffmpegPath;
      return cachedAudioCaps;
    }
    const out = `${encRes.stdout || ''}\n${encRes.stderr || ''}`;
    const filtersRes = spawnSync(ffmpegPath, ['-hide_banner', '-filters'], {
      encoding: 'utf8',
      timeout: 2500,
      windowsHide: true,
    });
    const filters = `${filtersRes.stdout || ''}\n${filtersRes.stderr || ''}`;
    const aacEncoderAvailable = outputListsEncoder(out, 'aac');
    cachedAudioCaps = {
      ffmpegAvailable: true,
      flacEncoderAvailable: outputListsEncoder(out, 'flac'),
      aacEncoderAvailable,
      cinemaDownmixAvailable:
        aacEncoderAvailable && filtersRes.status === 0 && outputListsFilter(filters, 'pan'),
    };
    cachedAudioCapsPath = ffmpegPath;
    return cachedAudioCaps;
  } catch {
    cachedAudioCaps = { ...fallback, ffmpegAvailable: false };
    cachedAudioCapsPath = ffmpegPath;
    return cachedAudioCaps;
  }
}

export function computeHiResBadge(
  codec?: string,
  ext?: string,
  sampleRate?: number,
  bitDepth?: number
): { isHiRes: boolean; badge?: string } {
  const c = (codec || '').toLowerCase();
  const e = (ext || '').toLowerCase();
  const isDsd = c.startsWith('dsd_') || e === '.dsf' || e === '.dff';
  if (isDsd) {
    return { isHiRes: true, badge: 'DSD Hi-Res → 24-bit FLAC' };
  }

  const isLossless = LOSSLESS_AUDIO_CODECS.has(c) || LOSSLESS_AUDIO_EXTS.has(e);
  if (!isLossless) return { isHiRes: false };

  const srKhz = sampleRate ? Math.round((sampleRate / 1000) * 10) / 10 : 0;
  const hiRes = (bitDepth && bitDepth >= 24) || (sampleRate && sampleRate > 48000);
  if (hiRes) {
    const parts = ['HI-RES'];
    if (bitDepth) parts.push(`${bitDepth}-bit`);
    if (srKhz) parts.push(`${srKhz} kHz`);
    return { isHiRes: true, badge: parts.join(' · ') };
  }

  const parts = ['LOSSLESS'];
  if (bitDepth) parts.push(`${bitDepth}-bit`);
  if (srKhz) parts.push(`${srKhz} kHz`);
  return { isHiRes: false, badge: parts.join(' · ') };
}

export function planAdaptiveAudio(
  input: AudioProbeInput,
  caps: AudioEngineCapabilities
): AdaptiveAudioDecision {
  const ext = input.ext.toLowerCase();
  const codec = (input.codec || '').toLowerCase();
  const channels = input.channels || 2;
  const audioUnsupported = Boolean(codec && !NATIVE_AUDIO_CODECS.has(codec));
  const isDsd = codec.startsWith('dsd_') || ext === '.dsf' || ext === '.dff';
  const isLossless = LOSSLESS_AUDIO_CODECS.has(codec) || LOSSLESS_AUDIO_EXTS.has(ext);
  const { isHiRes, badge: hiResBadge } = computeHiResBadge(codec, ext, input.sampleRate, input.bitDepth);

  // Audio track inside a video container
  if (input.isVideoTrack) {
    const isSurround = channels >= 6;
    if (isSurround && (audioUnsupported || input.containerUnsupported)) {
      const canUseCinemaDownmix = caps.cinemaDownmixAvailable;
      return {
        pipelineMode: canUseCinemaDownmix ? 'cinema-downmix' : 'aac-transcode',
        audioUnsupported,
        useLosslessFlac: false,
        cinemaDownmix: canUseCinemaDownmix,
        isHiRes,
        hiResBadge,
        reason: canUseCinemaDownmix
          ? `Cinema ${channels === 8 ? '7.1' : '5.1'} → Stereo Downmix (AAC 256k)`
          : `Surround → Stereo AAC (standard downmix; cinema filter unavailable)`,
      };
    }
    if (audioUnsupported || input.containerUnsupported) {
      return {
        pipelineMode: 'aac-transcode',
        audioUnsupported,
        useLosslessFlac: false,
        cinemaDownmix: false,
        isHiRes,
        hiResBadge,
        reason: `Audio Adaptive (${(codec || 'Audio').toUpperCase()} → AAC 256k)`,
      };
    }
    return {
      pipelineMode: 'direct',
      audioUnsupported: false,
      useLosslessFlac: false,
      cinemaDownmix: false,
      isHiRes,
      hiResBadge,
      reason: `Direct Audio (${(codec || 'Audio').toUpperCase()})`,
    };
  }

  // Standalone audio file
  if ((input.containerUnsupported || audioUnsupported || isDsd) && caps.ffmpegAvailable) {
    if (isLossless && caps.flacEncoderAvailable) {
      // Preserve native sample rate up to 192kHz (DSD decimated cleanly to 88.2kHz 24-bit PCM -> FLAC)
      const targetSampleRate = isDsd
        ? 88200
        : input.sampleRate
          ? Math.min(192000, Math.max(44100, input.sampleRate))
          : undefined;
      return {
        pipelineMode: 'lossless-flac',
        audioUnsupported: true,
        useLosslessFlac: true,
        cinemaDownmix: false,
        isHiRes,
        hiResBadge,
        targetSampleRate,
        reason: isDsd
          ? 'Studio DSD → 24-bit / 88.2 kHz FLAC'
          : `Studio Lossless (${(codec || ext.slice(1)).toUpperCase()} → FLAC)`,
      };
    }
    return {
      pipelineMode: 'mp3-transcode',
      audioUnsupported: true,
      useLosslessFlac: false,
      cinemaDownmix: false,
      isHiRes: false,
      reason: `High-Bitrate Audio (${(codec || ext.slice(1)).toUpperCase()} → MP3 320k)`,
    };
  }

  return {
    pipelineMode: 'direct',
    audioUnsupported: false,
    useLosslessFlac: isLossless,
    cinemaDownmix: false,
    isHiRes,
    hiResBadge,
    reason: `Direct Play · ${(codec || ext.slice(1)).toUpperCase()}${hiResBadge ? ` (${hiResBadge})` : ''}`,
  };
}

export function buildStandaloneAudioArgs(params: {
  audioIdx: number;
  losslessFlac: boolean;
  sampleRate?: number;
  preferredCodec?: 'auto' | 'flac' | 'alac' | 'pcm_s24le' | 'aac' | 'libopus' | 'libmp3lame';
}): { args: string[]; contentType: string } {
  const forced = params.preferredCodec && params.preferredCodec !== 'auto' ? params.preferredCodec : null;

  if (forced === 'flac' || (!forced && params.losslessFlac)) {
    const args = ['-vn', '-map', `0:a:${params.audioIdx}?`, '-c:a', 'flac', '-compression_level', '3'];
    if (params.sampleRate && params.sampleRate >= 44100 && params.sampleRate <= 192000) {
      args.push('-ar', String(params.sampleRate));
    }
    args.push('-f', 'flac', 'pipe:1');
    return { args, contentType: 'audio/flac' };
  }

  if (forced === 'alac') {
    const args = ['-vn', '-map', `0:a:${params.audioIdx}?`, '-c:a', 'alac'];
    if (params.sampleRate && params.sampleRate >= 44100 && params.sampleRate <= 192000) {
      args.push('-ar', String(params.sampleRate));
    }
    args.push('-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', 'pipe:1');
    return { args, contentType: 'audio/mp4' };
  }

  if (forced === 'pcm_s24le') {
    const args = ['-vn', '-map', `0:a:${params.audioIdx}?`, '-c:a', 'pcm_s24le'];
    if (params.sampleRate && params.sampleRate >= 44100 && params.sampleRate <= 192000) {
      args.push('-ar', String(params.sampleRate));
    }
    args.push('-f', 'wav', 'pipe:1');
    return { args, contentType: 'audio/wav' };
  }

  if (forced === 'libopus') {
    return {
      args: ['-vn', '-map', `0:a:${params.audioIdx}?`, '-c:a', 'libopus', '-b:a', '192k', '-f', 'ogg', 'pipe:1'],
      contentType: 'audio/ogg',
    };
  }

  if (forced === 'aac') {
    return {
      args: ['-vn', '-map', `0:a:${params.audioIdx}?`, '-c:a', 'aac', '-b:a', '256k', '-f', 'adts', 'pipe:1'],
      contentType: 'audio/aac',
    };
  }

  return {
    args: ['-vn', '-map', `0:a:${params.audioIdx}?`, '-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', 'pipe:1'],
    contentType: 'audio/mpeg',
  };
}

export function buildVideoAudioTrackArgs(cinemaDownmix: boolean): string[] {
  if (cinemaDownmix) {
    // Calibrated ITU-R BS.775 5.1/7.1 -> Stereo Cinema Downmix (boosted center dialogue, controlled LFE, soft limiter)
    return [
      '-af',
      'pan=stereo|FL=0.6*FC+0.707*FL+0.5*BL+0.4*LFE|FR=0.6*FC+0.707*FR+0.5*BR+0.4*LFE,alimiter=limit=0.95',
      '-c:a',
      'aac',
      '-b:a',
      '256k',
      '-ac',
      '2',
    ];
  }
  return ['-c:a', 'aac', '-b:a', '256k', '-ac', '2'];
}
