export const AUDIO_LAB_KEY = 'sapira.desktop.audioLab.v1';
export const AUDIO_LAB_PRESETS_KEY = 'sapira.desktop.audioLab.presets.v1';

export const DEFAULT_LAB_FREQS = [32, 80, 220, 600, 1500, 4000, 8000, 16000] as const;

export type StudioFxMode = 'normal' | '432hz' | 'slowed' | 'nightcore';

export type BandFilterType =
  | 'lowshelf'
  | 'peaking'
  | 'highshelf'
  | 'highpass'
  | 'lowpass'
  | 'notch';

export interface ParametricBand {
  frequency: number;
  gain: number;
  q: number;
  type: BandFilterType;
  enabled: boolean;
}

export interface CompressorState {
  enabled: boolean;
  threshold: number; // -48..0 dB
  ratio: number; // 1..20
  knee: number; // 0..40 dB
  attack: number; // 0.001..0.25 s
  release: number; // 0.02..1.0 s
  makeup: number; // -6..12 dB
}

export interface AudioLabState {
  enabled: boolean;
  preamp: number; // -18..6 dB
  balance: number; // -1..1
  width: number; // 0..2 (0 = mono, 1 = stereo, 2 = 200% wide)
  crossfeed: number; // 0..1 headphone acoustic crossfeed
  reverbMix: number; // 0..0.85 studio reverb wet send
  limiterEnabled: boolean; // brickwall safety limiter
  nightMode: boolean; // legacy alias synced with compressor.enabled
  compressor: CompressorState;
  studioFx: StudioFxMode;
  bands: ParametricBand[];
}

export interface SavedLabPreset {
  name: string;
  settings: AudioLabState;
}

export interface ChannelLevel {
  rms: number;
  peak: number;
  over: boolean;
}

export interface LabTelemetry {
  left: ChannelLevel;
  right: ChannelLevel;
  reductionDb: number; // negative dB of compressor gain reduction
  correlation: number; // -1..+1 stereo phase correlation
}

function clamp(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

export function defaultCompressorState(): CompressorState {
  return {
    enabled: false,
    threshold: -24,
    ratio: 4,
    knee: 16,
    attack: 0.008,
    release: 0.22,
    makeup: 2,
  };
}

export function defaultAudioLabState(): AudioLabState {
  return {
    enabled: false,
    preamp: 0,
    balance: 0,
    width: 1,
    crossfeed: 0,
    reverbMix: 0,
    limiterEnabled: true,
    nightMode: false,
    compressor: defaultCompressorState(),
    studioFx: 'normal',
    bands: DEFAULT_LAB_FREQS.map((f, i) => ({
      frequency: f,
      gain: 0,
      q: i === 0 || i === DEFAULT_LAB_FREQS.length - 1 ? 0.9 : 1.4,
      type: i === 0 ? 'lowshelf' : i === DEFAULT_LAB_FREQS.length - 1 ? 'highshelf' : 'peaking',
      enabled: true,
    })),
  };
}

export function normalizeAudioLabState(raw: unknown): AudioLabState {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<AudioLabState>;
  const validFx: StudioFxMode[] = ['normal', '432hz', 'slowed', 'nightcore'];
  const validTypes: BandFilterType[] = [
    'lowshelf',
    'peaking',
    'highshelf',
    'highpass',
    'lowpass',
    'notch',
  ];

  const rawComp = (v.compressor && typeof v.compressor === 'object'
    ? v.compressor
    : {}) as Partial<CompressorState>;
  const compEnabled =
    typeof rawComp.enabled === 'boolean' ? rawComp.enabled : v.nightMode === true;

  // Migrate legacy 5-band states smoothly into 8 bands
  const incomingBands = Array.isArray(v.bands) ? v.bands : [];
  const legacyMap = incomingBands.length === 5 ? [1, 2, 4, 5, 6] : null;

  const bands: ParametricBand[] = DEFAULT_LAB_FREQS.map((f, i) => {
    const srcIdx = legacyMap ? legacyMap.indexOf(i) : i;
    const b = srcIdx >= 0 ? incomingBands[srcIdx] : undefined;
    const defType: BandFilterType =
      i === 0 ? 'lowshelf' : i === DEFAULT_LAB_FREQS.length - 1 ? 'highshelf' : 'peaking';
    return {
      frequency: clamp(b?.frequency, 20, 20000, f),
      gain: clamp(b?.gain, -15, 15, 0),
      q: clamp(b?.q, 0.2, 12, i === 0 || i === DEFAULT_LAB_FREQS.length - 1 ? 0.9 : 1.4),
      type: validTypes.includes(b?.type as BandFilterType) ? (b?.type as BandFilterType) : defType,
      enabled: b?.enabled !== false,
    };
  });

  return {
    enabled: v.enabled === true,
    preamp: clamp(v.preamp, -18, 6, 0),
    balance: clamp(v.balance, -1, 1, 0),
    width: clamp(v.width, 0, 2, 1),
    crossfeed: clamp(v.crossfeed, 0, 1, 0),
    reverbMix: clamp(v.reverbMix, 0, 0.85, 0),
    limiterEnabled: v.limiterEnabled !== false,
    nightMode: compEnabled,
    compressor: {
      enabled: compEnabled,
      threshold: clamp(rawComp.threshold, -48, 0, -24),
      ratio: clamp(rawComp.ratio, 1, 20, 4),
      knee: clamp(rawComp.knee, 0, 40, 16),
      attack: clamp(rawComp.attack, 0.001, 0.25, 0.008),
      release: clamp(rawComp.release, 0.02, 1.0, 0.22),
      makeup: clamp(rawComp.makeup, -6, 12, 2),
    },
    studioFx: validFx.includes(v.studioFx as StudioFxMode) ? (v.studioFx as StudioFxMode) : 'normal',
    bands,
  };
}

export function loadAudioLabState(): AudioLabState {
  try {
    const raw = localStorage.getItem(AUDIO_LAB_KEY);
    return raw ? normalizeAudioLabState(JSON.parse(raw)) : defaultAudioLabState();
  } catch {
    return defaultAudioLabState();
  }
}

export function saveAudioLabState(state: AudioLabState): void {
  try {
    localStorage.setItem(AUDIO_LAB_KEY, JSON.stringify(normalizeAudioLabState(state)));
  } catch {
    // ignore
  }
}

export function loadAudioLabPresets(): SavedLabPreset[] {
  try {
    const raw = localStorage.getItem(AUDIO_LAB_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.name === 'string' && p.name.trim())
      .map((p) => ({
        name: p.name.trim().slice(0, 60),
        settings: normalizeAudioLabState(p.settings),
      }))
      .slice(0, 24);
  } catch {
    return [];
  }
}

export function saveAudioLabPresets(presets: SavedLabPreset[]): void {
  try {
    localStorage.setItem(AUDIO_LAB_PRESETS_KEY, JSON.stringify(presets.slice(0, 24)));
  } catch {
    // ignore
  }
}

function computeStereoMatrix(
  width: number,
  balance: number,
  crossfeed: number
): [number, number, number, number] {
  const w = clamp(width, 0, 2, 1);
  const b = clamp(balance, -1, 1, 0);
  const cf = clamp(crossfeed, 0, 1, 0) * 0.28;
  // Blend crossfeed smoothly toward natural speaker imaging
  const effW = w * (1 - cf);
  const a = (1 + effW) / 2;
  const c = (1 - effW) / 2 + cf * 0.5;
  const norm = Math.max(1, a + Math.abs(c));
  const l = 1 - Math.max(0, b);
  const r = 1 + Math.min(0, b);
  return [(a / norm) * l, (c / norm) * l, (c / norm) * r, (a / norm) * r];
}

function measureBufferLevels(data: Float32Array<ArrayBufferLike>): ChannelLevel {
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    if (!Number.isFinite(x)) continue;
    const abs = Math.abs(x);
    if (abs > peak) peak = abs;
    sum += x * x;
  }
  const toDb = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  return {
    peak: toDb(peak),
    rms: toDb(Math.sqrt(sum / Math.max(1, data.length))),
    over: peak >= 0.999,
  };
}

function computeCorrelation(
  left: Float32Array<ArrayBufferLike>,
  right: Float32Array<ArrayBufferLike>
): number {
  let sumLR = 0;
  let sumLL = 0;
  let sumRR = 0;
  const len = Math.min(left.length, right.length);
  for (let i = 0; i < len; i++) {
    const l = left[i];
    const r = right[i];
    sumLR += l * r;
    sumLL += l * l;
    sumRR += r * r;
  }
  const denom = Math.sqrt(sumLL * sumRR);
  if (denom < 1e-8) return 1;
  return Math.max(-1, Math.min(1, sumLR / denom));
}

function createLushImpulse(ctx: AudioContext, durationSec = 2.1, decay = 2.6): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * durationSec);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      data[i] = (Math.random() * 2 - 1) * env * 0.42;
    }
  }
  return buf;
}

export interface DesktopAudioLabController {
  input: GainNode;
  output: GainNode;
  context: AudioContext;
  apply: (state: AudioLabState, immediate?: boolean) => void;
  measure: () => [ChannelLevel, ChannelLevel];
  measureTelemetry: () => LabTelemetry;
  getSpectrum: () => { freq: Float32Array; db: Float32Array };
  response: (state: AudioLabState) => { freq: Float32Array; sum: Float32Array };
}

export function createDesktopAudioLabController(ctx: AudioContext): DesktopAudioLabController {
  const input = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();

  const compBypass = ctx.createGain();
  const compWet = ctx.createGain();
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 16;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.22;

  const limiterBypass = ctx.createGain();
  const limiterWet = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -0.6;
  limiter.knee.value = 1;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.06;

  const reverbConvolver = ctx.createConvolver();
  reverbConvolver.buffer = createLushImpulse(ctx);
  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 0;

  const pre = ctx.createGain();
  const stereo = ctx.createGain();
  stereo.channelCount = 2;
  stereo.channelCountMode = 'explicit';
  stereo.channelInterpretation = 'speakers';

  const filters = DEFAULT_LAB_FREQS.map((f, i) => {
    const node = ctx.createBiquadFilter();
    node.type = i === 0 ? 'lowshelf' : i === DEFAULT_LAB_FREQS.length - 1 ? 'highshelf' : 'peaking';
    node.frequency.value = f;
    node.Q.value = i === 0 || i === DEFAULT_LAB_FREQS.length - 1 ? 0.9 : 1.4;
    return node;
  });

  const split = ctx.createChannelSplitter(2);
  const merge = ctx.createChannelMerger(2);
  const mix = Array.from({ length: 4 }, () => ctx.createGain());

  const postLab = ctx.createGain();
  const postComp = ctx.createGain();
  const output = ctx.createGain();

  // Dry / Wet Parametric + Stereo Matrix
  input.connect(dry);
  dry.connect(postLab);

  input.connect(stereo);
  stereo.connect(pre);
  let chain: AudioNode = pre;
  for (const f of filters) {
    chain.connect(f);
    chain = f;
  }
  chain.connect(split);
  (
    [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const
  ).forEach(([from, to], idx) => {
    split.connect(mix[idx], from);
    mix[idx].connect(merge, 0, to);
  });
  merge.connect(wet);
  wet.connect(postLab);

  // Dynamics Compressor stage
  postLab.connect(compBypass);
  compBypass.connect(postComp);

  postLab.connect(compressor);
  compressor.connect(compWet);
  compWet.connect(postComp);

  // Reverb Send (parallel)
  postLab.connect(reverbSend);
  reverbSend.connect(reverbConvolver);
  reverbConvolver.connect(postComp);

  // Safety Brickwall Limiter stage
  postComp.connect(limiterBypass);
  limiterBypass.connect(output);

  postComp.connect(limiter);
  limiter.connect(limiterWet);
  limiterWet.connect(output);

  // Dual L/R meters + RTA spectrum analyser
  const meterTap = ctx.createGain();
  meterTap.channelCount = 2;
  meterTap.channelCountMode = 'explicit';
  meterTap.channelInterpretation = 'speakers';
  const meterSplit = ctx.createChannelSplitter(2);
  output.connect(meterTap);
  meterTap.connect(meterSplit);

  const meters = [0, 1].map((ch) => {
    const m = ctx.createAnalyser();
    m.fftSize = 1024;
    meterSplit.connect(m, ch);
    return m;
  });
  const buffers = meters.map((m) => new Float32Array(m.fftSize));

  const rtaAnalyser = ctx.createAnalyser();
  rtaAnalyser.fftSize = 2048;
  rtaAnalyser.smoothingTimeConstant = 0.78;
  output.connect(rtaAnalyser);
  const rtaDb = new Float32Array(rtaAnalyser.frequencyBinCount);
  const rtaFreq = new Float32Array(rtaAnalyser.frequencyBinCount);
  const binHz = ctx.sampleRate / rtaAnalyser.fftSize;
  for (let i = 0; i < rtaFreq.length; i++) {
    rtaFreq[i] = i * binHz;
  }

  const apply = (rawState: AudioLabState, immediate = false) => {
    const v = normalizeAudioLabState(rawState);
    const t = ctx.currentTime;
    const setParam = (p: AudioParam, val: number) => {
      if (immediate) {
        p.value = val;
        return;
      }
      p.cancelScheduledValues(t);
      p.setTargetAtTime(val, t, 0.015);
    };

    setParam(dry.gain, v.enabled ? 0 : 1);
    setParam(wet.gain, v.enabled ? 1 : 0);
    setParam(pre.gain, Math.pow(10, v.preamp / 20));

    filters.forEach((f, idx) => {
      const b = v.bands[idx];
      if (!b.enabled) {
        if (f.type !== 'peaking') f.type = 'peaking';
        setParam(f.gain, 0);
        return;
      }
      if (f.type !== b.type) f.type = b.type;
      setParam(f.frequency, Math.min(b.frequency, ctx.sampleRate * 0.48));
      setParam(f.Q, b.q);
      setParam(f.gain, b.gain);
    });

    computeStereoMatrix(v.width, v.balance, v.crossfeed).forEach((gainVal, idx) => {
      setParam(mix[idx].gain, gainVal);
    });

    const compOn = v.enabled && v.compressor.enabled;
    setParam(compressor.threshold, v.compressor.threshold);
    setParam(compressor.ratio, v.compressor.ratio);
    setParam(compressor.knee, v.compressor.knee);
    setParam(compressor.attack, v.compressor.attack);
    setParam(compressor.release, v.compressor.release);
    setParam(compBypass.gain, compOn ? 0 : 1);
    setParam(compWet.gain, compOn ? Math.pow(10, v.compressor.makeup / 20) : 0);

    const effReverb = v.studioFx === 'slowed' ? Math.max(0.36, v.reverbMix) : v.enabled ? v.reverbMix : 0;
    setParam(reverbSend.gain, effReverb);

    const limOn = v.enabled && v.limiterEnabled;
    setParam(limiterBypass.gain, limOn ? 0 : 1);
    setParam(limiterWet.gain, limOn ? 1 : 0);
  };

  const measure = (): [ChannelLevel, ChannelLevel] => {
    meters[0].getFloatTimeDomainData(buffers[0]);
    meters[1].getFloatTimeDomainData(buffers[1]);
    return [measureBufferLevels(buffers[0]), measureBufferLevels(buffers[1])];
  };

  const measureTelemetry = (): LabTelemetry => {
    const [left, right] = measure();
    const correlation = computeCorrelation(buffers[0], buffers[1]);
    return {
      left,
      right,
      reductionDb: typeof compressor.reduction === 'number' ? compressor.reduction : 0,
      correlation,
    };
  };

  const getSpectrum = () => {
    rtaAnalyser.getFloatFrequencyData(rtaDb);
    return { freq: rtaFreq, db: rtaDb };
  };

  const response = (rawState: AudioLabState) => {
    const v = normalizeAudioLabState(rawState);
    const hi = Math.min(20000, ctx.sampleRate * 0.48);
    const freq = new Float32Array(180);
    for (let i = 0; i < 180; i++) freq[i] = 20 * Math.pow(hi / 20, i / 179);
    const mag = new Float32Array(freq.length);
    const phase = new Float32Array(freq.length);
    const sum = new Float32Array(freq.length).fill(v.enabled ? v.preamp : 0);
    if (v.enabled) {
      for (let idx = 0; idx < filters.length; idx++) {
        if (!v.bands[idx]?.enabled) continue;
        filters[idx].getFrequencyResponse(freq, mag, phase);
        for (let i = 0; i < sum.length; i++) {
          sum[i] += 20 * Math.log10(Math.max(1e-10, mag[i]));
        }
      }
    }
    return { freq, sum };
  };

  apply(loadAudioLabState(), true);

  return { input, output, context: ctx, apply, measure, measureTelemetry, getSpectrum, response };
}
