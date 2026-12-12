import { useEffect, useRef, useState } from 'react';
import { Activity, RotateCcw, Save, Scissors, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
import {
  type AudioLabState,
  type ChannelLevel,
  defaultAudioLabState,
  type DesktopAudioLabController,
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

type LabTab = 'eq' | 'stereo' | 'dsp' | 'signal';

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
  const [levels, setLevels] = useState<[ChannelLevel, ChannelLevel] | null>(null);
  const [clipHeld, setClipHeld] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Compute reference response curve even before AudioContext starts
  useEffect(() => {
    if (!open || tab !== 'eq') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    let freq: Float32Array<ArrayBuffer>;
    let sum: Float32Array<ArrayBuffer>;
    if (controller) {
      const r = controller.response(state);
      freq = new Float32Array(r.freq);
      sum = new Float32Array(r.sum);
    } else {
      freq = new Float32Array(140);
      for (let i = 0; i < 140; i++) freq[i] = 20 * Math.pow(1000, i / 139);
      sum = new Float32Array(freq.length).fill(state.enabled ? state.preamp : 0);
      try {
        const OffCtx =
          window.OfflineAudioContext ||
          (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
            .webkitOfflineAudioContext;
        if (OffCtx && state.enabled) {
          const off = new OffCtx(1, 1, 48000);
          const mag = new Float32Array(freq.length);
          const phase = new Float32Array(freq.length);
          for (const b of state.bands) {
            const f = off.createBiquadFilter();
            f.type = 'peaking';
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
    const top = 14;
    const bottom = h - 26;
    const hi = freq[freq.length - 1] || 20000;

    const computed = getComputedStyle(document.querySelector('.sapira-shell') || document.documentElement);
    const accent = computed.getPropertyValue('--accent').trim() || '#abc9ff';

    ctx2d.clearRect(0, 0, w, h);
    const xOf = (f: number) => left + (Math.log(f / 20) / Math.log(hi / 20)) * (right - left);
    const yOf = (db: number) => top + ((18 - Math.max(-18, Math.min(18, db))) * (bottom - top)) / 36;

    ctx2d.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx2d.fillStyle = 'rgba(180, 184, 204, 0.72)';
    ctx2d.textAlign = 'right';
    for (const db of [12, 6, 0, -6, -12]) {
      ctx2d.strokeStyle = db === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)';
      ctx2d.beginPath();
      ctx2d.moveTo(left, yOf(db));
      ctx2d.lineTo(right, yOf(db));
      ctx2d.stroke();
      ctx2d.fillText(`${db > 0 ? '+' : ''}${db}`, left - 7, yOf(db) + 4);
    }

    ctx2d.textAlign = 'center';
    for (const f of [20, 50, 100, 250, 1000, 3500, 10000, 20000]) {
      if (f > hi) continue;
      ctx2d.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx2d.beginPath();
      ctx2d.moveTo(xOf(f), top);
      ctx2d.lineTo(xOf(f), bottom);
      ctx2d.stroke();
      ctx2d.fillText(f >= 1000 ? `${f / 1000}k` : String(f), xOf(f), h - 8);
    }

    const pts = Array.from(sum, (v, i) => [xOf(freq[i]), yOf(v)] as const);
    ctx2d.beginPath();
    ctx2d.moveTo(pts[0][0], yOf(0));
    for (const [px, py] of pts) ctx2d.lineTo(px, py);
    ctx2d.lineTo(pts[pts.length - 1][0], yOf(0));
    ctx2d.closePath();
    ctx2d.fillStyle = accent;
    ctx2d.globalAlpha = 0.14;
    ctx2d.fill();
    ctx2d.globalAlpha = 1;

    ctx2d.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx2d.moveTo(px, py) : ctx2d.lineTo(px, py)));
    ctx2d.strokeStyle = accent;
    ctx2d.lineWidth = 2.4;
    ctx2d.stroke();

    if (state.enabled) {
      state.bands.forEach((b, idx) => {
        const clampedF = Math.min(b.frequency, hi);
        const px = xOf(clampedF);
        const sIdx = Math.round((Math.log(clampedF / 20) / Math.log(hi / 20)) * (sum.length - 1));
        const py = yOf(sum[sIdx] ?? 0);
        ctx2d.beginPath();
        ctx2d.arc(px, py, idx === selectedBand ? 7.5 : 5.5, 0, Math.PI * 2);
        ctx2d.fillStyle = accent;
        ctx2d.fill();
        if (idx === selectedBand) {
          ctx2d.strokeStyle = '#ffffff';
          ctx2d.lineWidth = 2;
          ctx2d.stroke();
        }
      });
    }
  }, [open, tab, state, selectedBand, controller]);

  // Live signal metering
  useEffect(() => {
    if (!open || tab !== 'signal' || !controller || isRemoteStream) return;
    const id = window.setInterval(() => {
      const m = controller.measure();
      setLevels(m);
      if (m[0].over || m[1].over) setClipHeld(true);
    }, 150);
    return () => window.clearInterval(id);
  }, [open, tab, controller, isRemoteStream]);

  if (!open) return null;

  const activeBand = state.bands[selectedBand] ?? state.bands[0];
  const updateBand = (patch: Partial<typeof activeBand>) => {
    const nextBands = state.bands.map((b, i) => (i === selectedBand ? { ...b, ...patch } : b));
    onChange({ ...state, enabled: true, bands: nextBands });
  };

  const applyBuiltIn = (kind: 'flat' | 'warm' | 'voice' | 'bass') => {
    const base = defaultAudioLabState();
    base.nightMode = state.nightMode;
    base.studioFx = state.studioFx;
    if (kind === 'flat') {
      onChange(base);
      return;
    }
    base.enabled = true;
    base.preamp = -3;
    if (kind === 'warm') {
      base.bands[0].gain = 3.5;
      base.bands[1].gain = 1.5;
      base.bands[4].gain = -2;
    } else if (kind === 'voice') {
      base.bands[0].gain = -4;
      base.bands[2].gain = 2.5;
      base.bands[3].gain = 3.5;
    } else if (kind === 'bass') {
      base.bands[0].gain = 5.5;
      base.bands[1].gain = 2.5;
    }
    onChange(base);
  };

  const handleSavePreset = () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    const next = [
      { name: trimmed, settings: normalizeAudioLabState(state) },
      ...presets.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase()),
    ].slice(0, 20);
    setPresets(next);
    saveAudioLabPresets(next);
    setPresetName('');
  };

  const fmtDb = (v: number) => (Number.isFinite(v) ? `${v.toFixed(1)} dBFS` : '−∞ dBFS');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="settings-modal"
        style={{ width: 'min(660px, 100%)', maxHeight: 'min(88vh, 760px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shortcuts-header">
          <div>
            <span className="scene-eyebrow">SAPIRA · SOUND ENGINE</span>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 30,
                fontWeight: 400,
                margin: 0,
              }}
            >
              Audio Lab & Studio DSP
            </h2>
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {onOpenAudioEditor && (
              <button
                type="button"
                className="drawer-chip-btn accent"
                onClick={() => {
                  onClose();
                  onOpenAudioEditor();
                }}
              >
                <Scissors size={12} />
                {tr(language, { ro: 'Editor audio', en: 'Audio editor', it: 'Editor audio' })}
              </button>
            )}
            <button
              type="button"
              className="drawer-chip-btn"
              onClick={() => onChange(defaultAudioLabState())}
              title="Reset Audio Lab"
            >
              <RotateCcw size={12} />
              Reset
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        <div style={{ padding: '10px 20px 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`drawer-tab ${tab === 'eq' ? 'active' : ''}`}
            onClick={() => setTab('eq')}
          >
            <SlidersHorizontal size={13} />
            {tr(language, { ro: 'EQ Parametric', en: 'Parametric EQ', it: 'EQ Parametrico' })}
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === 'stereo' ? 'active' : ''}`}
            onClick={() => setTab('stereo')}
          >
            {tr(language, { ro: 'Stereo & Preseturi', en: 'Stereo & Presets', it: 'Stereo e Preset' })}
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === 'dsp' ? 'active' : ''}`}
            onClick={() => setTab('dsp')}
          >
            <Sparkles size={13} />
            Studio DSP
          </button>
          <button
            type="button"
            className={`drawer-tab ${tab === 'signal' ? 'active' : ''}`}
            onClick={() => setTab('signal')}
          >
            <Activity size={13} />
            {tr(language, { ro: 'Monitor Semnal', en: 'Signal Monitor', it: 'Monitor Segnale' })}
          </button>
        </div>

        <div className="settings-body" style={{ gap: 14 }}>
          {isRemoteStream && (
            <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              {tr(language, {
                ro: 'Notă: Fluxurile radio live ocolesc Web Audio pentru compatibilitate CORS.',
                en: 'Note: Live radio streams bypass Web Audio to preserve non-CORS audio output.',
                it: 'Nota: I flussi radio live bypassano Web Audio per compatibilità CORS.',
              })}
            </div>
          )}

          {tab === 'eq' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={state.enabled}
                    onChange={(e) => onChange({ ...state, enabled: e.target.checked })}
                  />
                  <span style={{ fontSize: 13.5, fontWeight: 500 }}>
                    {tr(language, {
                      ro: 'Activează EQ Parametric & Matricea Stereo',
                      en: 'Enable Parametric EQ & Stereo Matrix',
                      it: 'Attiva EQ Parametrico e Matrice Stereo',
                    })}
                  </span>
                </label>

                <div style={{ display: 'inline-flex', gap: 5 }}>
                  {(['flat', 'warm', 'voice', 'bass'] as const).map((k) => (
                    <button key={k} type="button" className="pill-opt" onClick={() => applyBuiltIn(k)}>
                      {k.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  borderRadius: 14,
                  background: 'var(--surface-1)',
                  border: '1px solid var(--border-2)',
                  padding: '10px 12px 6px',
                }}
              >
                <canvas
                  ref={canvasRef}
                  width={580}
                  height={176}
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
                {state.bands.map((b, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`drawer-chip-btn ${selectedBand === idx ? 'accent' : ''}`}
                    style={{
                      height: 46,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 2,
                    }}
                    onClick={() => setSelectedBand(idx)}
                  >
                    <strong>B{idx + 1}</strong>
                    <small style={{ fontSize: 10, fontFamily: 'var(--font-mono)' }}>
                      {b.frequency >= 1000 ? `${(b.frequency / 1000).toFixed(1)}k` : b.frequency}Hz ·{' '}
                      {b.gain > 0 ? `+${b.gain}` : b.gain}dB
                    </small>
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: 12,
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="fx-slider-row">
                  <div className="fx-slider-label">
                    <span>{tr(language, { ro: 'Frecvență', en: 'Frequency', it: 'Frequenza' })}</span>
                    <span className="fx-slider-val">{activeBand.frequency} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={Math.log10(20)}
                    max={Math.log10(20000)}
                    step={0.005}
                    value={Math.log10(activeBand.frequency)}
                    onChange={(e) =>
                      updateBand({ frequency: Math.round(Math.pow(10, Number(e.target.value))) })
                    }
                    className="fx-range"
                  />
                </div>

                <div className="fx-slider-row">
                  <div className="fx-slider-label">
                    <span>Gain</span>
                    <span className="fx-slider-val">
                      {activeBand.gain > 0 ? `+${activeBand.gain.toFixed(1)}` : activeBand.gain.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={activeBand.gain}
                    onChange={(e) => updateBand({ gain: Number(e.target.value) })}
                    className="fx-range"
                  />
                </div>

                <div className="fx-slider-row">
                  <div className="fx-slider-label">
                    <span>Q Factor</span>
                    <span className="fx-slider-val">{activeBand.q.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={10}
                    step={0.1}
                    value={activeBand.q}
                    onChange={(e) => updateBand({ q: Number(e.target.value) })}
                    className="fx-range"
                  />
                </div>
              </div>
            </>
          )}

          {tab === 'stereo' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="fx-slider-row">
                  <div className="fx-slider-label">
                    <span>{tr(language, { ro: 'Preamplificare headroom', en: 'Headroom Preamp', it: 'Preamplificazione' })}</span>
                    <span className="fx-slider-val">{state.preamp.toFixed(1)} dB</span>
                  </div>
                  <input
                    type="range"
                    min={-18}
                    max={0}
                    step={0.5}
                    value={state.preamp}
                    onChange={(e) =>
                      onChange({ ...state, enabled: true, preamp: Number(e.target.value) })
                    }
                    className="fx-range"
                  />
                </div>

                <div className="fx-slider-row">
                  <div className="fx-slider-label">
                    <span>{tr(language, { ro: 'Balans Stereo (L / R)', en: 'Stereo Balance (L / R)', it: 'Bilanciamento Stereo' })}</span>
                    <span className="fx-slider-val">
                      {state.balance === 0
                        ? 'Center'
                        : `${Math.round(Math.abs(state.balance) * 100)}% ${state.balance < 0 ? 'L' : 'R'}`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={state.balance}
                    onChange={(e) =>
                      onChange({ ...state, enabled: true, balance: Number(e.target.value) })
                    }
                    className="fx-range"
                  />
                </div>

                <div className="fx-slider-row">
                  <div className="fx-slider-label">
                    <span>{tr(language, { ro: 'Lățime Stereo (M/S)', en: 'Stereo Width (M/S)', it: 'Ampiezza Stereo' })}</span>
                    <span className="fx-slider-val">{Math.round(state.width * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={state.width}
                    onChange={(e) =>
                      onChange({ ...state, enabled: true, width: Number(e.target.value) })
                    }
                    className="fx-range"
                  />
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`drawer-chip-btn ${state.width === 0 ? 'accent' : ''}`}
                    onClick={() =>
                      onChange({ ...state, enabled: true, width: state.width === 0 ? 1 : 0 })
                    }
                  >
                    Mono {state.width === 0 ? '✓' : ''}
                  </button>
                  <button
                    type="button"
                    className="drawer-chip-btn"
                    onClick={() => onChange({ ...state, balance: 0, width: 1, preamp: 0 })}
                  >
                    {tr(language, { ro: 'Centru 100%', en: 'Reset Stereo', it: 'Ripristina Stereo' })}
                  </button>
                </div>
              </div>

              <div className="settings-section" style={{ marginTop: 6 }}>
                <div className="settings-section-title">
                  {tr(language, { ro: 'Preseturi salvate', en: 'Saved Presets', it: 'Preset salvati' })}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    className="drawer-input"
                    placeholder={tr(language, {
                      ro: 'Nume preset nou…',
                      en: 'New preset name…',
                      it: 'Nome nuovo preset…',
                    })}
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSavePreset();
                    }}
                  />
                  <button type="button" className="drawer-chip-btn accent" onClick={handleSavePreset}>
                    <Save size={13} />
                    {tr(language, { ro: 'Salvează', en: 'Save', it: 'Salva' })}
                  </button>
                </div>

                {presets.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 8 }}>
                    {presets.map((p) => (
                      <div key={p.name} className="playlist-card" style={{ padding: '7px 10px' }}>
                        <span
                          className="queue-item-name"
                          style={{ flex: 1, cursor: 'pointer' }}
                          onClick={() => onChange(p.settings)}
                        >
                          {p.name}
                        </span>
                        <button
                          type="button"
                          className="queue-mini-btn danger"
                          onClick={() => {
                            const next = presets.filter((x) => x.name !== p.name);
                            setPresets(next);
                            saveAudioLabPresets(next);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'dsp' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="playlist-card" style={{ padding: 12 }}>
                <div className="playlist-card-info">
                  <span className="queue-item-name">
                    {tr(language, {
                      ro: 'Mod Noapte (Compresor Dinamic)',
                      en: 'Night Mode (Dynamics Compressor)',
                      it: 'Modalità Notte (Compressore Dinamico)',
                    })}
                  </span>
                  <span className="queue-item-meta">
                    {tr(language, {
                      ro: 'Echilibrează șoaptele și exploziile în filme fără a deranja pe ceilalți.',
                      en: 'Balances quiet dialogue and loud action peaks for late-night viewing.',
                      it: 'Bilancia dialoghi sussurrati ed esplosioni per la visione notturna.',
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  className={`drawer-chip-btn ${state.nightMode ? 'accent' : ''}`}
                  onClick={() => onChange({ ...state, nightMode: !state.nightMode })}
                >
                  {state.nightMode ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="settings-section">
                <div className="settings-section-title">
                  {tr(language, {
                    ro: 'Efecte Creative Studio & Acordaj',
                    en: 'Creative Studio FX & Tuning',
                    it: 'Effetti Studio e Accordatura',
                  })}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  {(
                    [
                      { id: 'normal', label: 'Normal (440 Hz · 1.0×)' },
                      { id: '432hz', label: '432 Hz Natural Tuning' },
                      { id: 'slowed', label: 'Slowed + Lush Reverb' },
                      { id: 'nightcore', label: 'Nightcore (1.22×)' },
                    ] as Array<{ id: StudioFxMode; label: string }>
                  ).map((fx) => (
                    <button
                      key={fx.id}
                      type="button"
                      className={`drawer-chip-btn ${state.studioFx === fx.id ? 'accent' : ''}`}
                      style={{ height: 42, justifyContent: 'center' }}
                      onClick={() => onChange({ ...state, studioFx: fx.id })}
                    >
                      {fx.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'signal' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12.5, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
                {controller
                  ? `${tr(language, { ro: 'Motor Audio activ:', en: 'AudioContext sample rate:', it: 'Sample rate AudioContext:' })} ${controller.context.sampleRate} Hz`
                  : tr(language, {
                      ro: 'Pornește redarea unui fișier local pentru măsurători dBFS în timp real.',
                      en: 'Play a local media file to activate live dBFS signal meters.',
                      it: 'Riproduci un file locale per attivare i misuratori dBFS in tempo reale.',
                    })}
              </div>

              {(['L', 'R'] as const).map((ch, idx) => {
                const lv = levels?.[idx];
                const pct = lv && Number.isFinite(lv.rms) ? Math.max(0, Math.min(100, ((lv.rms + 60) / 60) * 100)) : 0;
                return (
                  <div
                    key={ch}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '24px 1fr 190px',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <strong>{ch}</strong>
                    <div
                      style={{
                        height: 8,
                        borderRadius: 99,
                        background: 'rgba(255,255,255,0.08)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          background: 'var(--accent)',
                          transition: 'width 0.14s linear',
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', textAlign: 'right' }}>
                      {lv ? `RMS ${fmtDb(lv.rms)} · Pk ${fmtDb(lv.peak)}` : '—'}
                    </span>
                  </div>
                );
              })}

              {clipHeld && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 12, color: '#fca5a5' }}>
                    {tr(language, {
                      ro: 'Vârf ≥ 0 dBFS detectat — redu preamplificarea dacă apare distorsiune.',
                      en: 'Sample peak ≥ 0 dBFS detected — lower preamp if clipping occurs.',
                      it: 'Picco ≥ 0 dBFS rilevato — riduci il preamp in caso di distorsione.',
                    })}
                  </span>
                  <button type="button" className="pill-opt" onClick={() => setClipHeld(false)}>
                    Clear
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
