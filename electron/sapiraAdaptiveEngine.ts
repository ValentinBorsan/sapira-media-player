import {
  detectVideoEngineCapabilities,
  planAdaptiveVideo,
  type AdaptiveVideoDecision,
  type VideoEngineCapabilities,
  type VideoHdrFormat,
  type VideoPipelineMode,
} from './sapiraVideoEngine';
import {
  detectAudioEngineCapabilities,
  planAdaptiveAudio,
  type AdaptiveAudioDecision,
  type AudioEngineCapabilities,
  type AudioPipelineMode,
} from './sapiraAudioEngine';

export type AdaptivePipelineMode = VideoPipelineMode | 'lossless-audio';

export interface AdaptiveEngineCapabilities {
  engineName: 'Sapira Adaptive Engine';
  engineVersion: string;
  ffmpegAvailable: boolean;
  platform: string;
  preferredVideoEncoder: string;
  preferredEncoderLabel: string;
  availableHwEncoders: string[];
  hwDecodeAccel: string | null;
  nativeHevcSupported: boolean;
  hdrTonemapSupported: boolean;
  flacEncoderAvailable: boolean;
  cinemaDownmixAvailable: boolean;
  video: VideoEngineCapabilities;
  audio: AudioEngineCapabilities;
}

export interface AdaptiveCombinedDecision {
  pipelineMode: AdaptivePipelineMode;
  needsTranscode: boolean;
  canCopyVideo: boolean;
  useLosslessAudio: boolean;
  cinemaDownmix: boolean;
  targetBitrateKbps: number;
  targetSampleRate?: number;
  hdrFormat?: VideoHdrFormat;
  hiResBadge?: string;
  videoPipelineMode?: VideoPipelineMode;
  audioPipelineMode: AudioPipelineMode;
  videoReason?: string;
  audioReason: string;
  engineReason: string;
  encoderLabel: string;
}

export async function detectEngineCapabilities(ffmpegPath: string | null): Promise<AdaptiveEngineCapabilities> {
  const [video, audio] = await Promise.all([
    detectVideoEngineCapabilities(ffmpegPath),
    Promise.resolve(detectAudioEngineCapabilities(ffmpegPath)),
  ]);
  return {
    engineName: 'Sapira Adaptive Engine',
    engineVersion: '2.1',
    ffmpegAvailable: video.ffmpegAvailable,
    platform: process.platform,
    preferredVideoEncoder: video.preferredVideoEncoder,
    preferredEncoderLabel: video.preferredEncoderLabel,
    availableHwEncoders: video.availableHwEncoders,
    hwDecodeAccel: video.hwDecodeAccel,
    nativeHevcSupported: video.nativeHevcSupported,
    hdrTonemapSupported: video.hdrTonemapSupported,
    flacEncoderAvailable: audio.flacEncoderAvailable,
    cinemaDownmixAvailable: audio.cinemaDownmixAvailable,
    video,
    audio,
  };
}

export function planAdaptiveEngines(params: {
  ext: string;
  containerUnsupported: boolean;
  hasVideo: boolean;
  videoCodec?: string;
  width?: number;
  height?: number;
  pixelFormat?: string;
  colorTransfer?: string;
  audioCodec?: string;
  audioChannels?: number;
  audioSampleRate?: number;
  audioBitDepth?: number;
  caps: AdaptiveEngineCapabilities;
}): AdaptiveCombinedDecision {
  const audioDecision: AdaptiveAudioDecision = planAdaptiveAudio(
    {
      ext: params.ext,
      codec: params.audioCodec,
      channels: params.audioChannels,
      sampleRate: params.audioSampleRate,
      bitDepth: params.audioBitDepth,
      isVideoTrack: params.hasVideo,
      containerUnsupported: params.containerUnsupported,
    },
    params.caps.audio
  );

  if (!params.hasVideo) {
    const pipelineMode: AdaptivePipelineMode =
      audioDecision.pipelineMode === 'lossless-flac'
        ? 'lossless-audio'
        : audioDecision.pipelineMode === 'direct'
          ? 'direct'
          : 'sw-transcode';
    return {
      pipelineMode,
      needsTranscode: audioDecision.pipelineMode !== 'direct',
      canCopyVideo: false,
      useLosslessAudio: audioDecision.useLosslessFlac,
      cinemaDownmix: false,
      targetBitrateKbps: 0,
      targetSampleRate: audioDecision.targetSampleRate,
      hiResBadge: audioDecision.hiResBadge,
      audioPipelineMode: audioDecision.pipelineMode,
      audioReason: audioDecision.reason,
      engineReason: audioDecision.reason,
      encoderLabel: audioDecision.useLosslessFlac ? 'Studio FLAC Lossless' : 'Native Direct Audio',
    };
  }

  const videoDecision: AdaptiveVideoDecision = planAdaptiveVideo(
    {
      ext: params.ext,
      videoCodec: params.videoCodec,
      width: params.width,
      height: params.height,
      pixelFormat: params.pixelFormat,
      colorTransfer: params.colorTransfer,
      audioUnsupported: audioDecision.audioUnsupported,
      containerUnsupported: params.containerUnsupported,
    },
    params.caps.video
  );

  return {
    pipelineMode: videoDecision.pipelineMode,
    needsTranscode: videoDecision.needsTranscode,
    canCopyVideo: videoDecision.canCopyVideo,
    useLosslessAudio: false,
    cinemaDownmix: audioDecision.cinemaDownmix,
    targetBitrateKbps: videoDecision.targetBitrateKbps,
    hdrFormat: videoDecision.hdrFormat,
    hiResBadge: audioDecision.hiResBadge,
    videoPipelineMode: videoDecision.pipelineMode,
    audioPipelineMode: audioDecision.pipelineMode,
    videoReason: videoDecision.reason,
    audioReason: audioDecision.reason,
    engineReason: `${videoDecision.reason} + ${audioDecision.reason}`,
    encoderLabel: videoDecision.encoderLabel,
  };
}
