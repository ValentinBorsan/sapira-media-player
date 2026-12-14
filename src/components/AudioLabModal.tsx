import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Copy,
  Gauge,
  Power,
  RotateCcw,
  Save,
  Scissors,
  Shield,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  type AudioLabState,
  type BandFilterType,
  type CompressorState,
  defaultAudioLabState,
  type DesktopAudioLabController,
  type LabTelemetry,
  loadAudioLabPresets,
  normalizeAudioLabState,
  type SavedLabPreset,
  saveAudioLabPresets,
  type StudioFxMode,
} from '../utils/audioLab';
import { tr, type SapiraLanguage } from '../utils/i18n';

interface AudioLabModalProps {
  open: boolean;
  language: SapiraLanguage;
  state: AudioLabState;
  controller: DesktopAudioLabController | null;
  isRemoteStream: boolean;
  onOpenAudioEditor?: () => void;
  onClose: () => void;
  onChange: (next: AudioLabState) => void;
}

type LabTab = 'eq' | 'dynamics' | 'presets';

const BAND_COLORS = [
  '#7dd3fc',
  '#93c5fd',
  '#a5b4fc',
  '#c4b5fd',
  '#d8b4fe',
  '#f0abfc',
  '#fda4af',
  '#fcd34d',
];

const FILTER_TYPES: Array<{ id: BandFilterType; short: string }> = [
  { id: 'highpass', short: 'HPF' },
  { id: 'lowshelf', short: 'Low' },
  { id: 'peaking', short: 'Peak' },
  { id: 'notch', short: 'Notch' },
  { id: 'highshelf', short: 'High' },
  { id: 'lowpass', short: 'LPF' },
];

function formatHz(hz: number): string {
  if (hz >= 1000) return `${(hz / 1000).toFixed(hz >= 10000 ? 1 : 2)} kHz`;
  return `${Math.round(hz)} Hz`;
}

function formatDb(db: number): string {
  if (!Number.isFinite(db) || db < -90) return '-∞';
  return `${db > 0 ? '+' : ''}${db.toFixed(1)}`;
}

function meterPercent(db: number): number {
  if (!Number.isFinite(db) || db <= -60) return 0;
  return Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
}

export function AudioLabModal({
  open,
  language,
  state,
  controller,
  isRemoteStream,
  onOpenAudioEditor,
  onClose,
  onChange,
}: AudioLabModalProps) {
  const [tab, setTab] = useState<LabTab>('eq');
  const [selectedBand, setSelectedBand] = useState(0);
  const [presets, setPresets] = useState<SavedLabPreset[]>(() => loadAudioLabPresets());
  const [presetName, setPresetName] = useState('');
  const [telemetry, setTelemetry] = useState<LabTelemetry | null>(null);
  const [clipHeld, setClipHeld] = useState(false);
  const [compareFlat, setCompareFlat] = useState(false);
  const [activeSlot, setActiveSlot] = useState<'A' | 'B'>('A');
  const slotBRef = useRef<AudioLabState>(defaultAudioLabState());
  const slotARef = useRef<AudioLabState>(state);
  const draggingBandRef = useRef<number>(-1);
  const eqCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const compCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const effectiveState = compareFlat ? { ...state, enabled: false } : state;

  // Keep active slot ref synced
  useEffect(() => {
    if (activeSlot === 'A') slotARef.current = state;
    else slotBRef.current = state;
  }, [activeSlot, state]);

  useEffect(() => {
    if (controller) controller.apply(effectiveState);
  }, [compareFlat, controller, effectiveState]);

  // Escape closes modal
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  // Live telemetry polling (for footer meters + presets/meters tab)
  useEffect(() => {
    if (!open || !controller || isRemoteStream) {
      setTelemetry(null);
      return;
    }
    const id = window.setInterval(() => {
      const m = controller.measureTelemetry();
      setTelemetry(m);
      if (m.left.over || m.right.over) setClipHeld(true);
    }, 80);
    return () => window.clearInterval(id);
  }, [open, controller, isRemoteStream]);

  // Draw Interactive 8-Band EQ + Live RTA Spectrum
  useEffect(() => {
    if (!open || tab !== 'eq') return;
    const canvas = eqCanvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    let rafId = 0;
    let lastDraw = 0;
    const computed = getComputedStyle(document.querySelector('.sapira-shell') || document.documentElement);
    const accent = computed.getPropertyValue('--accent').trim() || '#abc9ff';

    const drawFrame = (now = 0) => {
      if (lastDraw > 0 && now - lastDraw < 42) {
        if (controller && !isRemoteStream) {
          rafId = window.requestAnimationFrame(drawFrame);
        }
        return;
      }
      lastDraw = now;
      let freq: Float32Array<ArrayBuffer>;
      let sum: Float32Array<ArrayBuffer>;
      if (controller) {
        const r = controller.response(effectiveState);
        freq = new Float32Array(r.freq);
        sum = new Float32Array(r.sum);
      } else {
        freq = new Float32Array(180);
        for (let i = 0; i < 180; i++) freq[i] = 20 * Math.pow(1000, i / 179);
        sum = new Float32Array(freq.length).fill(effectiveState.enabled ? effectiveState.preamp : 0);
        try {
          const OffCtx =
            window.OfflineAudioContext ||
            (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
              .webkitOfflineAudioContext;
          if (OffCtx && effectiveState.enabled) {
            const off = new OffCtx(1, 1, 48000);
            const mag = new Float32Array(freq.length);
            const phase = new Float32Array(freq.length);
            for (const b of effectiveState.bands) {
              if (!b.enabled) continue;
              const f = off.createBiquadFilter();
              f.type = b.type;
              f.frequency.value = b.frequency;
              f.Q.value = b.q;
              f.gain.value = b.gain;
              f.getFrequencyResponse(freq, mag, phase);
              for (let i = 0; i < sum.length; i++) {
                sum[i] += 20 * Math.log10(Math.max(1e-10, mag[i]));
              }
            }
          }
        } catch {
          // ignore
        }
      }

      const w = canvas.width;
      const h = canvas.height;
      const left = 46;
      const right = w - 16;
      const top = 16;
      const bottom = h - 26;
      const hi = freq[freq.length - 1] || 20000;

      const xOf = (f: number) => left + (Math.log(Math.max(20, f) / 20) / Math.log(hi / 20)) * (right - left);
      const yOf = (db: number) => top + ((18 - Math.max(-18, Math.min(18, db))) * (bottom - top)) / 36;

      ctx2d.clearRect(0, 0, w, h);

      // Subtle background grid
      ctx2d.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx2d.fillStyle = 'rgba(180, 190, 215, 0.6)';
      ctx2d.textAlign = 'right';
      for (const db of [15, 10, 5, 0, -5, -10, -15]) {
        ctx2d.strokeStyle = db === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.055)';
        ctx2d.lineWidth = 1;
        ctx2d.beginPath();
        ctx2d.moveTo(left, yOf(db));
        ctx2d.lineTo(right, yOf(db));
        ctx2d.stroke();
        if (db % 5 === 0) {
          ctx2d.fillText(`${db > 0 ? '+' : ''}${db}`, left - 8, yOf(db) + 3.5);
        }
      }

      ctx2d.textAlign = 'center';
      for (const f of [20, 40, 80, 160, 320, 640, 1250, 2500, 5000, 10000, 20000]) {
        if (f > hi) continue;
        ctx2d.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx2d.beginPath();
        ctx2d.moveTo(xOf(f), top);
        ctx2d.lineTo(xOf(f), bottom);
        ctx2d.stroke();
        ctx2d.fillText(f >= 1000 ? `${f / 1000}k` : String(f), xOf(f), h - 8);
      }

      // Live Real-Time FFT Spectrum Analyzer (behind EQ curve)
      if (controller && !isRemoteStream) {
        const rta = controller.getSpectrum();
        ctx2d.beginPath();
        let started = false;
        for (let i = 1; i < rta.freq.length; i++) {
          const hz = rta.freq[i];
          if (hz < 20 || hz > hi) continue;
          const px = xOf(hz);
          const norm = Math.max(0, Math.min(1, (rta.db[i] + 92) / 80));
          const py = bottom - norm * (bottom - top);
          if (!started) {
            ctx2d.moveTo(px, bottom);
            ctx2d.lineTo(px, py);
            started = true;
          } else {
            ctx2d.lineTo(px, py);
          }
        }
        if (started) {
          ctx2d.lineTo(right, bottom);
          ctx2d.closePath();
          const rtaGrad = ctx2d.createLinearGradient(0, top, 0, bottom);
          rtaGrad.addColorStop(0, 'rgba(125, 211, 252, 0.24)');
          rtaGrad.addColorStop(0.6, 'rgba(165, 180, 252, 0.12)');
          rtaGrad.addColorStop(1, 'rgba(165, 180, 252, 0.01)');
          ctx2d.fillStyle = rtaGrad;
          ctx2d.fill();
          ctx2d.strokeStyle = 'rgba(171, 201, 255, 0.28)';
          ctx2d.lineWidth = 1;
          ctx2d.stroke();
        }
      }

      // EQ Response Fill
      const pts = Array.from(sum, (v, i) => [xOf(freq[i]), yOf(v)] as const);
      ctx2d.beginPath();
      ctx2d.moveTo(pts[0][0], yOf(0));
      for (const [px, py] of pts) ctx2d.lineTo(px, py);
      ctx2d.lineTo(pts[pts.length - 1][0], yOf(0));
      ctx2d.closePath();
      const fillGrad = ctx2d.createLinearGradient(0, top, 0, bottom);
      fillGrad.addColorStop(0, 'rgba(171, 201, 255, 0.22)');
      fillGrad.addColorStop(0.5, 'rgba(171, 201, 255, 0.07)');
      fillGrad.addColorStop(1, 'rgba(171, 201, 255, 0.22)');
      ctx2d.fillStyle = fillGrad;
      ctx2d.fill();

      // Summed EQ Response Stroke
      ctx2d.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx2d.moveTo(px, py) : ctx2d.lineTo(px, py)));
      ctx2d.strokeStyle = effectiveState.enabled ? accent : 'rgba(160, 170, 195, 0.45)';
      ctx2d.lineWidth = 2.4;
      ctx2d.shadowColor = accent;
      ctx2d.shadowBlur = effectiveState.enabled ? 8 : 0;
      ctx2d.stroke();
      ctx2d.shadowBlur = 0;

      // Draggable Band Nodes (1..8)
      state.bands.forEach((b, idx) => {
        const clampedF = Math.min(b.frequency, hi);
        const px = xOf(clampedF);
        const isCutOnly = b.type === 'highpass' || b.type === 'lowpass' || b.type === 'notch';
        const py = yOf(b.enabled && effectiveState.enabled && !isCutOnly ? b.gain : 0);
        const color = BAND_COLORS[idx % BAND_COLORS.length];
        const isSel = idx === selectedBand;

        if (isSel) {
          ctx2d.beginPath();
          ctx2d.arc(px, py, 14, 0, Math.PI * 2);
          ctx2d.fillStyle = color;
          ctx2d.globalAlpha = 0.18;
          ctx2d.fill();
          ctx2d.globalAlpha = 1;
        }

        ctx2d.beginPath();
        ctx2d.arc(px, py, isSel ? 9 : 6.8, 0, Math.PI * 2);
        ctx2d.fillStyle = b.enabled && effectiveState.enabled ? color : 'rgba(120, 130, 155, 0.35)';
        ctx2d.fill();
        if (isSel) {
          ctx2d.strokeStyle = '#ffffff';
          ctx2d.lineWidth = 2;
          ctx2d.stroke();
        }
        ctx2d.fillStyle = '#060812';
        ctx2d.font = 'bold 9.5px ui-monospace, system-ui';
        ctx2d.textAlign = 'center';
        ctx2d.fillText(String(idx + 1), px, py + 3.2);
      });

      if (controller && !isRemoteStream) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open, tab, state, compareFlat, selectedBand, controller, isRemoteStream, effectiveState]);

  // Draw Dynamics Compressor Transfer Curve
  useEffect(() => {
    if (!open || tab !== 'dynamics') return;
    const canvas = compCanvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const w = canvas.width;
    const h = canvas.height;
    const pad = 26;
    const plotW = w - pad * 2;
    const plotH = h - pad * 2;
    const { threshold, ratio, knee, makeup, enabled } = state.compressor;
    const isActive = state.enabled && enabled;

    const xOf = (db: number) => pad + ((db + 48) / 48) * plotW;
    const yOf = (db: number) => pad + ((0 - Math.max(-48, Math.min(6, db))) / 48) * plotH;

    ctx2d.clearRect(0, 0, w, h);

    // Grid
    ctx2d.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx2d.lineWidth = 1;
    ctx2d.font = '9.5px ui-monospace, Menlo, monospace';
    ctx2d.fillStyle = 'rgba(180,190,215,0.55)';
    for (const db of [-48, -36, -24, -12, 0]) {
      const gx = xOf(db);
      const gy = yOf(db);
      ctx2d.beginPath();
      ctx2d.moveTo(gx, pad);
      ctx2d.lineTo(gx, h - pad);
      ctx2d.stroke();
      ctx2d.beginPath();
      ctx2d.moveTo(pad, gy);
      ctx2d.lineTo(w - pad, gy);
      ctx2d.stroke();
      ctx2d.textAlign = 'center';
      ctx2d.fillText(`${db}`, gx, h - 8);
    }

    // Unity 1:1 reference diagonal
    ctx2d.setLineDash([4, 4]);
    ctx2d.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx2d.beginPath();
    ctx2d.moveTo(xOf(-48), yOf(-48));
    ctx2d.lineTo(xOf(0), yOf(0));
    ctx2d.stroke();
    ctx2d.setLineDash([]);

    // Threshold vertical marker
    ctx2d.strokeStyle = 'rgba(171, 201, 255, 0.35)';
    ctx2d.beginPath();
    ctx2d.moveTo(xOf(threshold), pad);
    ctx2d.lineTo(xOf(threshold), h - pad);
    ctx2d.stroke();

    // Transfer curve
    ctx2d.beginPath();
    for (let i = 0; i <= 96; i++) {
      const inDb = -48 + (i / 96) * 48;
      let outDb = inDb;
      if (isActive) {
        const halfKnee = knee / 2;
        if (knee > 0 && inDb > threshold - halfKnee && inDb < threshold + halfKnee) {
          const delta = inDb - threshold + halfKnee;
          outDb = inDb + ((1 / ratio - 1) * delta * delta) / (2 * knee);
        } else if (inDb >= threshold + halfKnee) {
          outDb = threshold + (inDb - threshold) / ratio;
        }
        outDb += makeup;
      }
      const px = xOf(inDb);
      const py = Math.max(pad, Math.min(h - pad, yOf(outDb)));
      if (i === 0) ctx2d.moveTo(px, py);
      else ctx2d.lineTo(px, py);
    }
    ctx2d.strokeStyle = isActive ? '#abc9ff' : 'rgba(160,170,195,0.4)';
    ctx2d.lineWidth = 2.4;
    ctx2d.stroke();
  }, [open, tab, state.compressor, state.enabled]);

  const switchSlot = useCallback(
    (slot: 'A' | 'B') => {
      if (slot === activeSlot) return;
      setCompareFlat(false);
      setActiveSlot(slot);
      onChange(slot === 'A' ? slotARef.current : slotBRef.current);
    },
    [activeSlot, onChange]
  );

  const copyToOtherSlot = useCallback(() => {
    const clone = normalizeAudioLabState(state);
    if (activeSlot === 'A') slotBRef.current = clone;
    else slotARef.current = clone;
  }, [activeSlot, state]);

  if (!open) return null;

  const activeBand = state.bands[selectedBand] ?? state.bands[0];
  const updateBand = (patch: Partial<typeof activeBand>) => {
    const nextBands = state.bands.map((b, i) => (i === selectedBand ? { ...b, ...patch } : b));
    onChange({ ...state, enabled: true, bands: nextBands });
  };

  const updateComp = (patch: Partial<CompressorState>) => {
    const nextComp = { ...state.compressor, ...patch };
    onChange({
      ...state,
      enabled: true,
      nightMode: nextComp.enabled,
      compressor: nextComp,
    });
  };

  const applyBuiltInEq = (
    kind: 'flat' | 'harman' | 'warm' | 'voice' | 'bass' | 'acoustic' | 'studio' | 'night'
  ) => {
    setCompareFlat(false);
    const base = defaultAudioLabState();
    base.compressor = state.compressor;
    base.nightMode = state.nightMode;
    base.studioFx = state.studioFx;
    base.width = state.width;
    base.balance = state.balance;
    base.crossfeed = state.crossfeed;
    base.reverbMix = state.reverbMix;
    base.limiterEnabled = state.limiterEnabled;
    base.enabled = true;
    if (kind === 'flat') {
      onChange(base);
      return;
    }
    const curves: Record<Exclude<typeof kind, 'flat'>, { pre: number; g: number[] }> = {
      harman: { pre: -2.5, g: [3.2, 2.0, -0.5, -0.8, 0.5, 2.4, 1.8, 0.8] },
      warm: { pre: -3, g: [3.0, 2.5, 1.5, 0.5, -0.5, -1.5, -2.0, -2.5] },
      voice: { pre: -2.5, g: [-5.0, -2.5, -1.0, 1.5, 3.0, 3.5, 1.5, 0.0] },
      bass: { pre: -4.5, g: [6.5, 5.0, 2.0, -0.5, 0.0, 0.5, 1.5, 1.0] },
      acoustic: { pre: -2, g: [1.5, 1.5, 0.5, 0.0, 1.2, 2.5, 3.0, 2.0] },
      studio: { pre: -2, g: [1.0, 0.5, -0.8, 0.0, 0.5, 1.8, 3.2, 3.8] },
      night: { pre: -3.5, g: [3.5, 2.0, 0.5, -1.0, -1.5, -1.5, -2.5, -3.0] },
    };
    const preset = curves[kind];
    base.preamp = preset.pre;
    preset.g.forEach((gain, idx) => {
      if (base.bands[idx]) base.bands[idx].gain = gain;
    });
    onChange(base);
  };

  const applyCompPreset = (kind: 'vocal' | 'punch' | 'night' | 'master') => {
    const presetsMap: Record<typeof kind, CompressorState> = {
      vocal: { enabled: true, threshold: -20, ratio: 3.2, knee: 14, attack: 0.012, release: 0.18, makeup: 2.5 },
      punch: { enabled: true, threshold: -18, ratio: 4.5, knee: 8, attack: 0.025, release: 0.14, makeup: 3.0 },
      night: { enabled: true, threshold: -30, ratio: 6.0, knee: 22, attack: 0.005, release: 0.28, makeup: 4.5 },
      master: { enabled: true, threshold: -14, ratio: 2.0, knee: 12, attack: 0.018, release: 0.22, makeup: 1.5 },
    };
    updateComp(presetsMap[kind]);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = eqCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const left = 46,
      right = canvas.width - 16,
      top = 16,
      bottom = canvas.height - 26;
    const xOf = (f: number) => left + (Math.log(Math.max(20, f) / 20) / Math.log(20000 / 20)) * (right - left);
    const yOf = (db: number) => top + ((18 - Math.max(-18, Math.min(18, db))) * (bottom - top)) / 36;
    let best = -1,
      bestDist = 30;
    state.bands.forEach((b, idx) => {
      const isCutOnly = b.type === 'highpass' || b.type === 'lowpass' || b.type === 'notch';
      const d = Math.hypot(cx - xOf(b.frequency), cy - yOf(b.enabled && !isCutOnly ? b.gain : 0));
      if (d < bestDist) {
        bestDist = d;
        best = idx;
      }
    });
    if (best >= 0) {
      setSelectedBand(best);
      setCompareFlat(false);
      draggingBandRef.current = best;
      canvas.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const idx = draggingBandRef.current;
    const canvas = eqCanvasRef.current;
    if (idx < 0 || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const left = 46,
      right = canvas.width - 16,
      top = 16,
      bottom = canvas.height - 26;
    const normX = Math.max(0, Math.min(1, (cx - left) / (right - left)));
    const normY = Math.max(0, Math.min(1, (cy - top) / (bottom - top)));
    const nextFreq = Math.round(20 * Math.pow(1000, normX));
    const nextGain = Math.round((18 - normY * 36) * 2) / 2;
    const clampedGain = Math.max(-15, Math.min(15, nextGain));
    const nextBands = state.bands.map((b, i) =>
      i === idx ? { ...b, frequency: nextFreq, gain: clampedGain, enabled: true } : b
    );
    onChange({ ...state, enabled: true, bands: nextBands });
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    const nextQ = Math.round(Math.max(0.2, Math.min(12, activeBand.q + delta)) * 100) / 100;
    updateBand({ q: nextQ });
  };

  const handleSavePreset = () => {
    const clean = presetName.trim();
    if (!clean) return;
    const next = [
      { name: clean.slice(0, 60), settings: normalizeAudioLabState(state) },
      ...presets.filter((p) => p.name.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 24);
    setPresets(next);
    saveAudioLabPresets(next);
    setPresetName('');
  };

  const handleDeletePreset = (name: string) => {
    const next = presets.filter((p) => p.name !== name);
    setPresets(next);
    saveAudioLabPresets(next);
  };

  // Logarithmic slider mapping for Frequency (0..1000 -> 20..20000 Hz)
  const freqToSlider = (hz: number) => Math.round((Math.log(Math.max(20, hz) / 20) / Math.log(1000)) * 1000);
  const sliderToFreq = (val: number) => Math.round(20 * Math.pow(1000, val / 1000));

  const corr = telemetry?.correlation ?? 1;
  const corrPct = ((corr + 1) / 2) * 100;
  const grDb = telemetry?.reductionDb ?? 0;

  return (
    <div className="modal-backdrop" onClick={onClose} onKeyDown={(e) => e.stopPropagation()}>
      <div
        className="modal-panel audiolab-pro"
        role="dialog"
        aria-modal="true"
        aria-label="Audio Lab Pro"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Mastering Header */}
        <div className="audiolab-header">
          <div className="audiolab-title-group">
            <button
              type="button"
              className={`audiolab-power-btn ${state.enabled && !compareFlat ? 'is-on' : ''}`}
              onClick={() => {
                setCompareFlat(false);
                onChange({ ...state, enabled: !state.enabled });
              }}
              title={state.enabled ? 'Bypass DSP' : 'Enable DSP'}
            >
              <Power size={13} />
              <span>{state.enabled && !compareFlat ? 'DSP ON' : 'BYPASS'}</span>
            </button>
            <div>
              <h2>Audio Lab Pro</h2>
              <span className="audiolab-sub">8-Band Parametric · Dynamics · Stereo Engine</span>
            </div>
          </div>

          <div className="audiolab-header-tools">
            {/* A/B Snapshot Switcher */}
            <div className="audiolab-ab-group" role="group" aria-label="A/B compare">
              <button
                type="button"
                className={`audiolab-ab-btn ${activeSlot === 'A' ? 'active' : ''}`}
                onClick={() => switchSlot('A')}
              >
                A
              </button>
              <button
                type="button"
                className={`audiolab-ab-btn ${activeSlot === 'B' ? 'active' : ''}`}
                onClick={() => switchSlot('B')}
              >
                B
              </button>
              <button
                type="button"
                className="audiolab-ab-btn"
                title={tr(language, {
                  ro: `Copiază ${activeSlot} în ${activeSlot === 'A' ? 'B' : 'A'}`,
                  en: `Copy ${activeSlot} to ${activeSlot === 'A' ? 'B' : 'A'}`,
                  it: `Copia ${activeSlot} in ${activeSlot === 'A' ? 'B' : 'A'}`,
                })}
                onClick={copyToOtherSlot}
              >
                <Copy size={11} />
              </button>
            </div>

            <button
              type="button"
              className={`audiolab-chip ${compareFlat ? 'active' : ''}`}
              onClick={() => setCompareFlat((v) => !v)}
            >
              {compareFlat
                ? tr(language, { ro: 'Compară: Plat', en: 'Compare: Flat', it: 'Confronto: Flat' })
                : tr(language, { ro: 'Compară', en: 'Compare', it: 'Confronta' })}
            </button>

            <button
              type="button"
              className={`audiolab-chip ${state.limiterEnabled ? 'active' : ''}`}
              onClick={() => onChange({ ...state, enabled: true, limiterEnabled: !state.limiterEnabled })}
              title={tr(language, {
                ro: 'Limiter de siguranță la -0.6 dB (previne distorsiunea)',
                en: 'Safety brickwall limiter at -0.6 dB (prevents clipping)',
                it: 'Limiter di sicurezza a -0.6 dB',
              })}
            >
              <Shield size={12} />
              <span>LIM</span>
            </button>

            {onOpenAudioEditor && (
              <button
                type="button"
                className="audiolab-chip accent"
                onClick={() => {
                  onClose();
                  onOpenAudioEditor();
                }}
              >
                <Scissors size={12} />
                <span>{tr(language, { ro: 'Editor audio', en: 'Audio editor', it: 'Editor audio' })}</span>
              </button>
            )}

            <button
              type="button"
              className="audiolab-chip"
              onClick={() => {
                setCompareFlat(false);
                onChange(defaultAudioLabState());
              }}
              title="Reset Audio Lab"
            >
              <RotateCcw size={12} />
            </button>

            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="audiolab-tabs-row">
          <div className="audiolab-segmented">
            <button
              type="button"
              className={tab === 'eq' ? 'active' : ''}
              onClick={() => setTab('eq')}
            >
              <SlidersHorizontal size={13} />
              <span>{tr(language, { ro: 'EQ Parametric (8 Benzi)', en: 'Parametric EQ (8-Band)', it: 'EQ Parametrico (8 Bande)' })}</span>
            </button>
            <button
              type="button"
              className={tab === 'dynamics' ? 'active' : ''}
              onClick={() => setTab('dynamics')}
            >
              <Gauge size={13} />
              <span>{tr(language, { ro: 'Dinamică, Stereo & Spațiu', en: 'Dynamics, Stereo & Space', it: 'Dinamica, Stereo e Spazio' })}</span>
            </button>
            <button
              type="button"
              className={tab === 'presets' ? 'active' : ''}
              onClick={() => setTab('presets')}
            >
              <Activity size={13} />
              <span>{tr(language, { ro: 'Preseturi & Telemetrie', en: 'Presets & Telemetry', it: 'Preset e Telemetria' })}</span>
            </button>
          </div>

          {isRemoteStream && (
            <span className="audiolab-remote-note">
              {tr(language, {
                ro: 'Stream remote: RTA live activ pe fișiere locale',
                en: 'Remote stream: Live RTA active on local files',
                it: 'Stream remoto: RTA live attivo su file locali',
              })}
            </span>
          )}
        </div>

        {/* Main Scrollable Body */}
        <div className="audiolab-body">
          {tab === 'eq' && (
            <div className="audiolab-eq-layout">
              {/* Interactive EQ + Live RTA Canvas */}
              <div className="audiolab-canvas-card">
                <canvas
                  ref={eqCanvasRef}
                  width={880}
                  height={250}
                  className="audiolab-eq-canvas"
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={() => {
                    draggingBandRef.current = -1;
                  }}
                  onPointerCancel={() => {
                    draggingBandRef.current = -1;
                  }}
                  onWheel={handleCanvasWheel}
                  onDoubleClick={() => updateBand({ gain: 0 })}
                />
                <span className="audiolab-canvas-hint">
                  {tr(language, {
                    ro: 'Trage punctele · Scroll = Q · Dublu-click = 0 dB',
                    en: 'Drag nodes · Wheel = Q · Double-click = 0 dB',
                    it: 'Trascina i nodi · Rotella = Q · Doppio clic = 0 dB',
                  })}
                </span>
              </div>

              {/* 8-Band Selector Strip */}
              <div className="audiolab-band-strip">
                {state.bands.map((b, idx) => {
                  const color = BAND_COLORS[idx % BAND_COLORS.length];
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`audiolab-band-pill ${idx === selectedBand ? 'selected' : ''} ${
                        !b.enabled ? 'is-off' : ''
                      }`}
                      onClick={() => setSelectedBand(idx)}
                      style={{ '--band-color': color } as React.CSSProperties}
                    >
                      <span className="band-dot" />
                      <span className="band-idx">B{idx + 1}</span>
                      <span className="band-freq">
                        {b.frequency >= 1000 ? `${(b.frequency / 1000).toFixed(1)}k` : Math.round(b.frequency)}
                      </span>
                      <span className="band-gain">
                        {b.type === 'highpass'
                          ? 'HPF'
                          : b.type === 'lowpass'
                            ? 'LPF'
                            : b.type === 'notch'
                              ? 'NOT'
                              : `${b.gain > 0 ? '+' : ''}${b.gain.toFixed(1)}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Band Precision Inspector + Preamp */}
              <div className="audiolab-inspector-grid">
                <div className="audiolab-card">
                  <div className="audiolab-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="band-swatch"
                        style={{ background: BAND_COLORS[selectedBand % BAND_COLORS.length] }}
                      />
                      <strong>
                        {tr(language, { ro: 'Banda', en: 'Band', it: 'Banda' })} {selectedBand + 1}
                      </strong>
                      <div className="audiolab-type-pills">
                        {FILTER_TYPES.map((ft) => (
                          <button
                            key={ft.id}
                            type="button"
                            className={activeBand.type === ft.id ? 'active' : ''}
                            onClick={() => updateBand({ type: ft.id })}
                          >
                            {ft.short}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`audiolab-chip ${activeBand.enabled ? 'active' : ''}`}
                      onClick={() => updateBand({ enabled: !activeBand.enabled })}
                    >
                      {activeBand.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="audiolab-sliders-row">
                    <label className="audiolab-slider-box">
                      <div>
                        <span>FREQ</span>
                        <output>{formatHz(activeBand.frequency)}</output>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1000}
                        step={1}
                        value={freqToSlider(activeBand.frequency)}
                        onChange={(e) => updateBand({ frequency: sliderToFreq(Number(e.target.value)) })}
                      />
                    </label>

                    <label className="audiolab-slider-box">
                      <div>
                        <span>GAIN</span>
                        <output>{`${activeBand.gain > 0 ? '+' : ''}${activeBand.gain.toFixed(1)} dB`}</output>
                      </div>
                      <input
                        type="range"
                        min={-15}
                        max={15}
                        step={0.5}
                        disabled={
                          activeBand.type === 'highpass' ||
                          activeBand.type === 'lowpass' ||
                          activeBand.type === 'notch'
                        }
                        value={activeBand.gain}
                        onChange={(e) => updateBand({ gain: Number(e.target.value) })}
                      />
                    </label>

                    <label className="audiolab-slider-box">
                      <div>
                        <span>Q FACTOR</span>
                        <output>{activeBand.q.toFixed(2)}</output>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={12}
                        step={0.05}
                        value={activeBand.q}
                        onChange={(e) => updateBand({ q: Number(e.target.value) })}
                      />
                    </label>

                    <label className="audiolab-slider-box">
                      <div>
                        <span>PREAMP</span>
                        <output>{`${state.preamp > 0 ? '+' : ''}${state.preamp.toFixed(1)} dB`}</output>
                      </div>
                      <input
                        type="range"
                        min={-18}
                        max={6}
                        step={0.5}
                        value={state.preamp}
                        onChange={(e) => onChange({ ...state, enabled: true, preamp: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                </div>

                {/* Built-in Mastering Curves */}
                <div className="audiolab-presets-strip">
                  <span className="audiolab-micro-label">
                    {tr(language, { ro: 'Curbe Mastering', en: 'Mastering Curves', it: 'Curve Mastering' })}
                  </span>
                  <div className="audiolab-curve-pills">
                    {(
                      [
                        ['flat', 'Flat'],
                        ['harman', 'Harman'],
                        ['warm', tr(language, { ro: 'Cald', en: 'Warm', it: 'Caldo' })],
                        ['voice', tr(language, { ro: 'Voce', en: 'Vocal', it: 'Voce' })],
                        ['bass', 'Sub Bass'],
                        ['acoustic', tr(language, { ro: 'Acustic', en: 'Acoustic', it: 'Acustico' })],
                        ['studio', 'Studio Air'],
                        ['night', tr(language, { ro: 'Noapte', en: 'Late Night', it: 'Notte' })],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className="audiolab-chip"
                        onClick={() => applyBuiltInEq(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'dynamics' && (
            <div className="audiolab-dynamics-grid">
              {/* Dynamics Compressor Module */}
              <div className="audiolab-card">
                <div className="audiolab-card-head">
                  <strong>
                    {tr(language, { ro: 'Compresor Dinamic', en: 'Dynamics Compressor', it: 'Compressore Dinamico' })}
                  </strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="audiolab-gr-badge">GR {grDb.toFixed(1)} dB</span>
                    <button
                      type="button"
                      className={`audiolab-chip ${state.compressor.enabled ? 'active' : ''}`}
                      onClick={() => updateComp({ enabled: !state.compressor.enabled })}
                    >
                      {state.compressor.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <div className="audiolab-comp-top">
                  <canvas ref={compCanvasRef} width={220} height={160} className="audiolab-comp-canvas" />
                  <div className="audiolab-comp-presets">
                    <span className="audiolab-micro-label">
                      {tr(language, { ro: 'Preseturi Compresor', en: 'Compressor Presets', it: 'Preset Compressore' })}
                    </span>
                    <button type="button" className="audiolab-chip" onClick={() => applyCompPreset('vocal')}>
                      Vocal Glue
                    </button>
                    <button type="button" className="audiolab-chip" onClick={() => applyCompPreset('punch')}>
                      Punchy
                    </button>
                    <button type="button" className="audiolab-chip" onClick={() => applyCompPreset('night')}>
                      Night Broadcast
                    </button>
                    <button type="button" className="audiolab-chip" onClick={() => applyCompPreset('master')}>
                      Master Bus
                    </button>
                  </div>
                </div>

                <div className="audiolab-sliders-2col">
                  <label className="audiolab-slider-box">
                    <div>
                      <span>THRESHOLD</span>
                      <output>{state.compressor.threshold.toFixed(0)} dB</output>
                    </div>
                    <input
                      type="range"
                      min={-48}
                      max={0}
                      step={1}
                      value={state.compressor.threshold}
                      onChange={(e) => updateComp({ threshold: Number(e.target.value), enabled: true })}
                    />
                  </label>
                  <label className="audiolab-slider-box">
                    <div>
                      <span>RATIO</span>
                      <output>{state.compressor.ratio.toFixed(1)} : 1</output>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      step={0.5}
                      value={state.compressor.ratio}
                      onChange={(e) => updateComp({ ratio: Number(e.target.value), enabled: true })}
                    />
                  </label>
                  <label className="audiolab-slider-box">
                    <div>
                      <span>KNEE</span>
                      <output>{state.compressor.knee.toFixed(0)} dB</output>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      step={1}
                      value={state.compressor.knee}
                      onChange={(e) => updateComp({ knee: Number(e.target.value), enabled: true })}
                    />
                  </label>
                  <label className="audiolab-slider-box">
                    <div>
                      <span>MAKEUP</span>
                      <output>
                        {state.compressor.makeup > 0 ? '+' : ''}
                        {state.compressor.makeup.toFixed(1)} dB
                      </output>
                    </div>
                    <input
                      type="range"
                      min={-6}
                      max={12}
                      step={0.5}
                      value={state.compressor.makeup}
                      onChange={(e) => updateComp({ makeup: Number(e.target.value), enabled: true })}
                    />
                  </label>
                  <label className="audiolab-slider-box">
                    <div>
                      <span>ATTACK</span>
                      <output>{Math.round(state.compressor.attack * 1000)} ms</output>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={250}
                      step={1}
                      value={Math.round(state.compressor.attack * 1000)}
                      onChange={(e) => updateComp({ attack: Number(e.target.value) / 1000, enabled: true })}
                    />
                  </label>
                  <label className="audiolab-slider-box">
                    <div>
                      <span>RELEASE</span>
                      <output>{Math.round(state.compressor.release * 1000)} ms</output>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={1000}
                      step={10}
                      value={Math.round(state.compressor.release * 1000)}
                      onChange={(e) => updateComp({ release: Number(e.target.value) / 1000, enabled: true })}
                    />
                  </label>
                </div>
              </div>

              {/* Stereo, Crossfeed, Reverb & Studio FX Module */}
              <div className="audiolab-card">
                <div className="audiolab-card-head">
                  <strong>
                    {tr(language, { ro: 'Stereo, Căști & Spațiu', en: 'Stereo, Headphones & Space', it: 'Stereo, Cuffie e Spazio' })}
                  </strong>
                </div>

                <div className="audiolab-sliders-2col">
                  <label className="audiolab-slider-box">
                    <div>
                      <span>{tr(language, { ro: 'LĂȚIME STEREO', en: 'STEREO WIDTH', it: 'AMPIEZZA STEREO' })}</span>
                      <output>{Math.round(state.width * 100)}%</output>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={state.width}
                      onChange={(e) => onChange({ ...state, enabled: true, width: Number(e.target.value) })}
                    />
                  </label>

                  <label className="audiolab-slider-box">
                    <div>
                      <span>{tr(language, { ro: 'BALANS L / R', en: 'BALANCE L / R', it: 'BILANCIAMENTO' })}</span>
                      <output>
                        {Math.abs(state.balance) < 0.02
                          ? 'CENTER'
                          : state.balance < 0
                            ? `L ${Math.round(Math.abs(state.balance) * 100)}%`
                            : `R ${Math.round(state.balance * 100)}%`}
                      </output>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={state.balance}
                      onChange={(e) => onChange({ ...state, enabled: true, balance: Number(e.target.value) })}
                    />
                  </label>

                  <label className="audiolab-slider-box">
                    <div>
                      <span>CROSSFEED ({tr(language, { ro: 'Căști', en: 'Headphones', it: 'Cuffie' })})</span>
                      <output>{Math.round(state.crossfeed * 100)}%</output>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={state.crossfeed}
                      onChange={(e) => onChange({ ...state, enabled: true, crossfeed: Number(e.target.value) })}
                    />
                  </label>

                  <label className="audiolab-slider-box">
                    <div>
                      <span>STUDIO REVERB</span>
                      <output>{Math.round(state.reverbMix * 100)}%</output>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.85}
                      step={0.05}
                      value={state.reverbMix}
                      onChange={(e) => onChange({ ...state, enabled: true, reverbMix: Number(e.target.value) })}
                    />
                  </label>
                </div>

                <div style={{ marginTop: 14 }}>
                  <span className="audiolab-micro-label" style={{ display: 'block', marginBottom: 8 }}>
                    {tr(language, { ro: 'Acordaj & Studio FX', en: 'Tuning & Studio FX', it: 'Accordatura e Studio FX' })}
                  </span>
                  <div className="audiolab-fx-grid">
                    {(
                      [
                        ['normal', 'Normal', '440 Hz · 1.00×'],
                        ['432hz', '432 Hz', '0.9818×'],
                        ['slowed', 'Slowed + Reverb', '0.84× · Lush'],
                        ['nightcore', 'Nightcore', '1.22× · High'],
                      ] as Array<[StudioFxMode, string, string]>
                    ).map(([fx, title, sub]) => (
                      <button
                        key={fx}
                        type="button"
                        className={`audiolab-fx-card ${state.studioFx === fx ? 'active' : ''}`}
                        onClick={() => onChange({ ...state, studioFx: fx })}
                      >
                        <strong>{title}</strong>
                        <span>{sub}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'presets' && (
            <div className="audiolab-dynamics-grid">
              {/* Precision Telemetry & Correlation */}
              <div className="audiolab-card">
                <div className="audiolab-card-head">
                  <strong>
                    {tr(language, { ro: 'Telemetrie Semnal (Peak / RMS)', en: 'Signal Telemetry (Peak / RMS)', it: 'Telemetria Segnale' })}
                  </strong>
                  {clipHeld && (
                    <button
                      type="button"
                      className="audiolab-chip danger"
                      onClick={() => setClipHeld(false)}
                    >
                      CLIP · RESET
                    </button>
                  )}
                </div>

                <div className="audiolab-meters-stack">
                  {(
                    [
                      ['L', telemetry?.left],
                      ['R', telemetry?.right],
                    ] as const
                  ).map(([ch, lvl]) => (
                    <div key={ch} className="audiolab-meter-row">
                      <span className="meter-ch">{ch}</span>
                      <div className="meter-track">
                        <div
                          className="meter-fill rms"
                          style={{ width: `${meterPercent(lvl?.rms ?? -Infinity)}%` }}
                        />
                        <div
                          className={`meter-peak-tick ${lvl?.over ? 'over' : ''}`}
                          style={{ left: `${meterPercent(lvl?.peak ?? -Infinity)}%` }}
                        />
                      </div>
                      <span className="meter-val">
                        {formatDb(lvl?.peak ?? -Infinity)} / {formatDb(lvl?.rms ?? -Infinity)} dB
                      </span>
                    </div>
                  ))}
                </div>

                {/* Phase Correlation Meter */}
                <div className="audiolab-corr-box">
                  <div className="audiolab-corr-head">
                    <span>{tr(language, { ro: 'Corelație Fază Stereo', en: 'Stereo Phase Correlation', it: 'Correlazione di Fase' })}</span>
                    <output>{corr >= 0 ? `+${corr.toFixed(2)}` : corr.toFixed(2)}</output>
                  </div>
                  <div className="audiolab-corr-track">
                    <span className="corr-center" />
                    <span className="corr-needle" style={{ left: `${corrPct}%` }} />
                  </div>
                  <div className="audiolab-corr-labels">
                    <span>-1 (Out of phase)</span>
                    <span>0</span>
                    <span>+1 (Mono / Coherent)</span>
                  </div>
                </div>
              </div>

              {/* Custom Preset Bank */}
              <div className="audiolab-card">
                <div className="audiolab-card-head">
                  <strong>
                    {tr(language, { ro: 'Preseturi Personale', en: 'Custom Presets', it: 'Preset Personalizzati' })}
                  </strong>
                </div>

                <div className="audiolab-preset-save-row">
                  <input
                    type="text"
                    className="library-search-input"
                    style={{ paddingLeft: 12 }}
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder={tr(language, {
                      ro: 'Nume preset (ex. Căști Sennheiser)…',
                      en: 'Preset name (e.g. Sennheiser HD600)…',
                      it: 'Nome preset (es. Cuffie Studio)…',
                    })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSavePreset();
                    }}
                  />
                  <button
                    type="button"
                    className="library-btn primary"
                    disabled={!presetName.trim()}
                    onClick={handleSavePreset}
                  >
                    <Save size={13} />
                    <span>{tr(language, { ro: 'Salvează', en: 'Save', it: 'Salva' })}</span>
                  </button>
                </div>

                <div className="audiolab-preset-list">
                  {presets.length === 0 ? (
                    <p className="library-empty" style={{ margin: '18px auto' }}>
                      {tr(language, {
                        ro: 'Nu ai preseturi salvate încă.',
                        en: 'No custom presets saved yet.',
                        it: 'Nessun preset personalizzato salvato.',
                      })}
                    </p>
                  ) : (
                    presets.map((p) => (
                      <div key={p.name} className="audiolab-preset-item">
                        <button
                          type="button"
                          className="audiolab-preset-load"
                          onClick={() => {
                            setCompareFlat(false);
                            onChange(normalizeAudioLabState({ ...p.settings, enabled: true }));
                          }}
                        >
                          <strong>{p.name}</strong>
                          <span>
                            Pre {p.settings.preamp} dB · Width {Math.round(p.settings.width * 100)}%
                          </span>
                        </button>
                        <button
                          type="button"
                          className="library-icon-btn"
                          onClick={() => handleDeletePreset(p.name)}
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Always-Visible Slim Master Telemetry Footer */}
        <div className="audiolab-footer">
          <div className="audiolab-mini-meters">
            <span className="mini-label">OUT L/R</span>
            <div className="mini-bars">
              <div className="mini-bar">
                <i style={{ width: `${meterPercent(telemetry?.left.rms ?? -Infinity)}%` }} />
              </div>
              <div className="mini-bar">
                <i style={{ width: `${meterPercent(telemetry?.right.rms ?? -Infinity)}%` }} />
              </div>
            </div>
            <span className="mini-readout">
              {formatDb(Math.max(telemetry?.left.peak ?? -Infinity, telemetry?.right.peak ?? -Infinity))} dB
            </span>
          </div>

          <div className="audiolab-footer-stats">
            <span>GR: {grDb.toFixed(1)} dB</span>
            <span>CORR: {corr >= 0 ? `+${corr.toFixed(2)}` : corr.toFixed(2)}</span>
            <span>PRE: {state.preamp > 0 ? `+${state.preamp}` : state.preamp} dB</span>
            {clipHeld && (
              <button type="button" className="mini-clip" onClick={() => setClipHeld(false)}>
                CLIP
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
