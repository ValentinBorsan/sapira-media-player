import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export type PreferredVideoCodec =
  | 'auto'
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
  | 'libx264'
  | 'libx265'
  | 'libsvtav1'
  | 'libvpx-vp9';

export type PreferredAudioCodec = 'auto' | 'flac' | 'alac' | 'pcm_s24le' | 'aac' | 'libopus' | 'libmp3lame';
export type EngineQualityProfile = 'auto' | 'studio' | 'eco';

export interface SapiraEngineConfig {
  videoCodec: PreferredVideoCodec;
  audioCodec: PreferredAudioCodec;
  profile: EngineQualityProfile;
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

const DEFAULT_CONFIG: SapiraEngineConfig = {
  videoCodec: 'auto',
  audioCodec: 'auto',
  profile: 'auto',
  hdrTonemap: true,
  cinemaDownmix: true,
  customFfmpegPath: null,
};

let configFilePath: string | null = null;
let currentConfig: SapiraEngineConfig = { ...DEFAULT_CONFIG };
let cachedEncoderList: { ffmpegPath: string; text: string } | null = null;

export function initEngineConfigStore(userDataDir: string): SapiraEngineConfig {
  configFilePath = path.join(userDataDir, 'sapira-engine-config.json');
  try {
    if (fs.existsSync(configFilePath)) {
      const raw = JSON.parse(fs.readFileSync(configFilePath, 'utf8')) as Partial<SapiraEngineConfig>;
      currentConfig = {
        videoCodec: typeof raw.videoCodec === 'string' ? (raw.videoCodec as PreferredVideoCodec) : 'auto',
        audioCodec: typeof raw.audioCodec === 'string' ? (raw.audioCodec as PreferredAudioCodec) : 'auto',
        profile: raw.profile === 'studio' || raw.profile === 'eco' ? raw.profile : 'auto',
        hdrTonemap: raw.hdrTonemap !== false,
        cinemaDownmix: raw.cinemaDownmix !== false,
        customFfmpegPath:
          typeof raw.customFfmpegPath === 'string' && raw.customFfmpegPath && fs.existsSync(raw.customFfmpegPath)
            ? raw.customFfmpegPath
            : null,
      };
    }
  } catch {
    currentConfig = { ...DEFAULT_CONFIG };
  }
  return { ...currentConfig };
}

export function getEngineConfig(): SapiraEngineConfig {
  return { ...currentConfig };
}

export function isValidFfmpegBinary(binPath: string): boolean {
  try {
    if (!binPath || !fs.existsSync(binPath)) return false;
    const st = fs.statSync(binPath);
    if (!st.isFile()) return false;
    const res = spawnSync(binPath, ['-version'], {
      encoding: 'utf8',
      timeout: 2500,
      windowsHide: true,
    });
    return res.status === 0 && /^ffmpeg version\b/i.test((res.stdout || '').trim());
  } catch {
    return false;
  }
}

export function saveEngineConfig(patch: Partial<SapiraEngineConfig>): SapiraEngineConfig {
  const next: SapiraEngineConfig = {
    ...currentConfig,
    ...patch,
  };
  if (patch.customFfmpegPath !== undefined) {
    if (patch.customFfmpegPath && isValidFfmpegBinary(patch.customFfmpegPath)) {
      next.customFfmpegPath = patch.customFfmpegPath;
    } else if (patch.customFfmpegPath === null) {
      next.customFfmpegPath = null;
    } else {
      // Reject invalid binary and keep previous valid path
      next.customFfmpegPath = currentConfig.customFfmpegPath;
    }
  }
  currentConfig = next;
  cachedEncoderList = null;
  if (configFilePath) {
    try {
      fs.writeFileSync(configFilePath, JSON.stringify(currentConfig, null, 2), 'utf8');
    } catch {
      // ignore disk write error
    }
  }
  return { ...currentConfig };
}

function readEncodersOutput(ffmpegPath: string | null): string {
  if (!ffmpegPath) return '';
  if (cachedEncoderList && cachedEncoderList.ffmpegPath === ffmpegPath) {
    return cachedEncoderList.text;
  }
  try {
    const res = spawnSync(ffmpegPath, ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      timeout: 3500,
      windowsHide: true,
    });
    const text = `${res.stdout || ''}\n${res.stderr || ''}`;
    cachedEncoderList = { ffmpegPath, text };
    return text;
  } catch {
    return '';
  }
}

export function inspectCodecLibrary(ffmpegPath: string | null): CodecLibrarySnapshot {
  const out = readEncodersOutput(ffmpegPath);
  const has = (id: string) => Boolean(ffmpegPath) && new RegExp(`\\b${id}\\b`).test(out);

  const videoCodecs: CodecLibraryEntry[] = [
    {
      id: 'auto',
      name: 'Sapira Adaptive Auto',
      kind: 'video',
      tier: 'adaptive',
      available: true,
      note: 'Alege automat Direct Play → Zero-Copy Remux → GPU Hardware → CPU',
    },
    {
      id: 'h264_videotoolbox',
      name: 'Apple VideoToolbox H.264',
      kind: 'video',
      tier: 'gpu',
      available: has('h264_videotoolbox'),
      note: 'Accelerare GPU nativă Apple Silicon / Intel macOS',
    },
    {
      id: 'hevc_videotoolbox',
      name: 'Apple VideoToolbox HEVC (H.265)',
      kind: 'video',
      tier: 'gpu',
      available: has('hevc_videotoolbox'),
      note: 'Eficiență 4K GPU pe macOS (necesită decodare HEVC nativă)',
    },
    {
      id: 'h264_nvenc',
      name: 'NVIDIA NVENC H.264',
      kind: 'video',
      tier: 'gpu',
      available: has('h264_nvenc'),
      note: 'Encoder hardware dedicat NVIDIA GeForce / RTX',
    },
    {
      id: 'hevc_nvenc',
      name: 'NVIDIA NVENC HEVC (H.265)',
      kind: 'video',
      tier: 'gpu',
      available: has('hevc_nvenc'),
      note: 'Encodare 4K HEVC pe plăci grafice NVIDIA',
    },
    {
      id: 'av1_nvenc',
      name: 'NVIDIA NVENC AV1',
      kind: 'video',
      tier: 'gpu',
      available: has('av1_nvenc'),
      note: 'Encodare AV1 hardware pe NVIDIA RTX 40/50',
    },
    {
      id: 'h264_qsv',
      name: 'Intel QuickSync H.264',
      kind: 'video',
      tier: 'gpu',
      available: has('h264_qsv'),
      note: 'Accelerare hardware Intel iGPU / Arc',
    },
    {
      id: 'hevc_qsv',
      name: 'Intel QuickSync HEVC (H.265)',
      kind: 'video',
      tier: 'gpu',
      available: has('hevc_qsv'),
      note: 'Encodare 4K HEVC pe GPU Intel integrat sau Arc',
    },
    {
      id: 'av1_qsv',
      name: 'Intel QuickSync AV1',
      kind: 'video',
      tier: 'gpu',
      available: has('av1_qsv'),
      note: 'Encodare AV1 hardware pe Intel Arc / Core Ultra',
    },
    {
      id: 'h264_amf',
      name: 'AMD AMF H.264',
      kind: 'video',
      tier: 'gpu',
      available: has('h264_amf'),
      note: 'Accelerare hardware AMD Radeon',
    },
    {
      id: 'hevc_amf',
      name: 'AMD AMF HEVC (H.265)',
      kind: 'video',
      tier: 'gpu',
      available: has('hevc_amf'),
      note: 'Encodare 4K HEVC pe plăci AMD Radeon',
    },
    {
      id: 'av1_amf',
      name: 'AMD AMF AV1',
      kind: 'video',
      tier: 'gpu',
      available: has('av1_amf'),
      note: 'Encodare AV1 hardware pe AMD Radeon RX 7000+',
    },
    {
      id: 'h264_mf',
      name: 'Windows Media Foundation H.264',
      kind: 'video',
      tier: 'gpu',
      available: has('h264_mf'),
      note: 'Accelerare GPU nativă Windows',
    },
    {
      id: 'libx264',
      name: 'x264 Software (H.264)',
      kind: 'video',
      tier: 'cpu',
      available: has('libx264'),
      note: 'Compatibilitate maximă CPU pe orice platformă',
    },
    {
      id: 'libx265',
      name: 'x265 Software (HEVC)',
      kind: 'video',
      tier: 'cpu',
      available: has('libx265'),
      note: 'Compresie avansată HEVC pe CPU',
    },
    {
      id: 'libsvtav1',
      name: 'SVT-AV1 Software (AV1)',
      kind: 'video',
      tier: 'cpu',
      available: has('libsvtav1'),
      note: 'Codec deschis AV1 pe CPU cu compresie ridicată',
    },
    {
      id: 'libvpx-vp9',
      name: 'VP9 Software (WebM / MP4)',
      kind: 'video',
      tier: 'cpu',
      available: has('libvpx-vp9'),
      note: 'Codec deschis VP9 pentru stream-uri de înaltă eficiență',
    },
  ];

  const audioCodecs: CodecLibraryEntry[] = [
    {
      id: 'auto',
      name: 'Sapira Adaptive Auto',
      kind: 'audio',
      tier: 'adaptive',
      available: true,
      note: 'FLAC Lossless pentru surse Hi-Res/Lossless, AAC 256k pentru video',
    },
    {
      id: 'flac',
      name: 'FLAC Lossless (Studio)',
      kind: 'audio',
      tier: 'lossless',
      available: has('flac'),
      note: 'Fără pierderi · 16/24-bit până la 192 kHz',
    },
    {
      id: 'alac',
      name: 'Apple Lossless (ALAC)',
      kind: 'audio',
      tier: 'lossless',
      available: has('alac'),
      note: 'Audio fără pierderi în container MP4 / M4A (ecosistem Apple)',
    },
    {
      id: 'pcm_s24le',
      name: 'PCM 24-bit WAV (Necomprimat)',
      kind: 'audio',
      tier: 'lossless',
      available: has('pcm_s24le'),
      note: 'Semnal studio necomprimat 24-bit fără compresie',
    },
    {
      id: 'aac',
      name: 'AAC-LC 256 kbps',
      kind: 'audio',
      tier: 'lossy',
      available: has('aac'),
      note: 'Standard universal de înaltă eficiență',
    },
    {
      id: 'libopus',
      name: 'Opus 192 kbps (Open)',
      kind: 'audio',
      tier: 'lossy',
      available: has('libopus'),
      note: 'Codec modern royalty-free, calitate transparentă',
    },
    {
      id: 'libmp3lame',
      name: 'MP3 320 kbps (LAME)',
      kind: 'audio',
      tier: 'lossy',
      available: has('libmp3lame'),
      note: 'Compatibilitate universală CBR 320k',
    },
  ];

  return {
    ffmpegPath,
    config: getEngineConfig(),
    videoCodecs,
    audioCodecs,
  };
}
