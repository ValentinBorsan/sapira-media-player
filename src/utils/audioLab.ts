export const AUDIO_LAB_KEY = 'sapira.desktop.audioLab.v1';
export const AUDIO_LAB_PRESETS_KEY = 'sapira.desktop.audioLab.presets.v1';

export const DEFAULT_LAB_FREQS = [80, 250, 1000, 3500, 10000] as const;

export type StudioFxMode = 'normal' | '432hz' | 'slowed' | 'nightcore';

export interface ParametricBand {
  frequency: number;
  gain: number;
  q: number;
}

export interface AudioLabState {
  enabled: boolean;
  preamp: number; // -18..0 dB
  balance: number; // -1..1
  width: number; // 0..2 (0 = mono, 1 = stereo, 2 = 200% wide)
  nightMode: boolean; // DynamicsCompressorNode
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

function clamp(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

export function defaultAudioLabState(): AudioLabState {
  return {
    enabled: false,
    preamp: 0,
    balance: 0,
    width: 1,
    nightMode: false,
    studioFx: 'normal',
    bands: DEFAULT_LAB_FREQS.map((f) => ({ frequency: f, gain: 0, q: 1.4 })),
  };
}

export function normalizeAudioLabState(raw: unknown): AudioLabState {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<AudioLabState>;
  const validFx: StudioFxMode[] = ['normal', '432hz', 'slowed', 'nightcore'];
  return {
    enabled: v.enabled === true,
    preamp: clamp(v.preamp, -18, 0, 0),
    balance: clamp(v.balance, -1, 1, 0),
    width: clamp(v.width, 0, 2, 1),
    nightMode: v.nightMode === true,
    studioFx: validFx.includes(v.studioFx as StudioFxMode) ? (v.studioFx as StudioFxMode) : 'normal',
    bands: DEFAULT_LAB_FREQS.map((f, i) => {
      const b = v.bands?.[i];
      return {
        frequency: clamp(b?.frequency, 20, 20000, f),
        gain: clamp(b?.gain, -12, 12, 0),
        q: clamp(b?.q, 0.2, 10, 1.4),
      };
    }),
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
      .map((p) => ({ name: p.name.trim().slice(0, 60), settings: normalizeAudioLabState(p.settings) }))
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function saveAudioLabPresets(presets: SavedLabPreset[]): void {
  try {
    localStorage.setItem(AUDIO_LAB_PRESETS_KEY, JSON.stringify(presets.slice(0, 20)));
  } catch {
    // ignore
  }
}

function computeStereoMatrix(width: number, balance: number): [number, number, number, number] {
  const w = clamp(width, 0, 2, 1);
  const b = clamp(balance, -1, 1, 0);
  const a = (1 + w) / 2;
  const c = (1 - w) / 2;
  const l = 1 - Math.max(0, b);
  const r = 1 + Math.min(0, b);
  return [a * l, c * l, c * r, a * r];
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
  response: (state: AudioLabState) => { freq: Float32Array; sum: Float32Array };
}

export function createDesktopAudioLabController(ctx: AudioContext): DesktopAudioLabController {
  const input = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  const compBypass = ctx.createGain();
  const compWet = ctx.createGain();
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -26;
  compressor.knee.value = 18;
  compressor.ratio.value = 4.5;
  compressor.attack.value = 0.006;
  compressor.release.value = 0.22;

  const reverbConvolver = ctx.createConvolver();
  reverbConvolver.buffer = createLushImpulse(ctx);
  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 0;

  const pre = ctx.createGain();
  const stereo = ctx.createGain();
  stereo.channelCount = 2;
  stereo.channelCountMode = 'explicit';
  stereo.channelInterpretation = 'speakers';

  const filters = DEFAULT_LAB_FREQS.map((f) => {
    const node = ctx.createBiquadFilter();
    node.type = 'peaking';
    node.frequency.value = f;
    node.Q.value = 1.4;
    return node;
  });

  const split = ctx.createChannelSplitter(2);
  const merge = ctx.createChannelMerger(2);
  const mix = Array.from({ length: 4 }, () => ctx.createGain());

  const postLab = ctx.createGain();
  const output = ctx.createGain();

  // Dry / Wet Lab Parametric + Stereo Matrix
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

  // Night Mode Dynamics Compressor + Slowed Reverb tail
  postLab.connect(compBypass);
  compBypass.connect(output);

  postLab.connect(compressor);
  compressor.connect(compWet);
  compWet.connect(output);

  postLab.connect(reverbSend);
  reverbSend.connect(reverbConvolver);
  reverbConvolver.connect(output);

  // Dual L/R meters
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
      setParam(f.frequency, Math.min(b.frequency, ctx.sampleRate * 0.48));
      setParam(f.Q, b.q);
      setParam(f.gain, b.gain);
    });

    computeStereoMatrix(v.width, v.balance).forEach((gainVal, idx) => {
      setParam(mix[idx].gain, gainVal);
    });

    setParam(compBypass.gain, v.nightMode ? 0 : 1);
    setParam(compWet.gain, v.nightMode ? 1.25 : 0);
    setParam(reverbSend.gain, v.studioFx === 'slowed' ? 0.36 : 0);
  };

  const measure = (): [ChannelLevel, ChannelLevel] => {
    meters[0].getFloatTimeDomainData(buffers[0]);
    meters[1].getFloatTimeDomainData(buffers[1]);
    return [measureBufferLevels(buffers[0]), measureBufferLevels(buffers[1])];
  };

  const response = (rawState: AudioLabState) => {
    const v = normalizeAudioLabState(rawState);
    const hi = Math.min(20000, ctx.sampleRate * 0.48);
    const freq = new Float32Array(140);
    for (let i = 0; i < 140; i++) freq[i] = 20 * Math.pow(hi / 20, i / 139);
    const mag = new Float32Array(freq.length);
    const phase = new Float32Array(freq.length);
    const sum = new Float32Array(freq.length).fill(v.enabled ? v.preamp : 0);
    if (v.enabled) {
      for (const f of filters) {
        f.getFrequencyResponse(freq, mag, phase);
        for (let i = 0; i < sum.length; i++) {
          sum[i] += 20 * Math.log10(Math.max(1e-10, mag[i]));
        }
      }
    }
    return { freq, sum };
  };

  apply(loadAudioLabState(), true);

  return { input, output, context: ctx, apply, measure, response };
}
