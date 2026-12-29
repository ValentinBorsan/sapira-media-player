import { memo, useEffect, useRef } from 'react';
import type { DesktopAudioLabController } from '../utils/audioLab';
import type { SapiraInterfaceMode, SapiraMotionLevel } from '../utils/i18n';

const AURORA_BODY_SRC = './resonance-kit/aurora-synth/aurora-body.webp';
const STAGE_W = 1046;
const STAGE_H = 713;
const BLACK_AFTER = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12] as const;

interface AuroraSynthStageProps {
  interfaceMode: SapiraInterfaceMode;
  isPlaying: boolean;
  motionLevel: SapiraMotionLevel;
  inView: boolean;
  tabHidden: boolean;
  analyser: AnalyserNode | null;
  audioLabController?: DesktopAudioLabController | null;
  onTogglePlay: () => void;
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

function dbToNorm(db: number): number {
  if (!Number.isFinite(db) || db <= -62) return 0;
  return clamp01((db + 62) / 54);
}

function readRealSpectrum(
  audioLabController: DesktopAudioLabController | null | undefined,
  analyser: AnalyserNode | null,
  freqBuf: Uint8Array<ArrayBuffer> | null,
  barsOut: Float32Array
): { low: number; mid: number; high: number; rms: number } {
  const count = barsOut.length;
  if (audioLabController) {
    const { freq, db } = audioLabController.getSpectrum();
    const len = Math.min(freq.length, db.length);
    let low = 0, mid = 0, high = 0;
    for (let b = 0; b < count; b++) {
      const fLo = 36 * Math.pow(360, b / count);
      const fHi = 36 * Math.pow(360, (b + 1) / count);
      let sum = 0, n = 0;
      for (let i = 0; i < len; i++) {
        if (freq[i] >= fLo && freq[i] < fHi) { sum += dbToNorm(db[i]); n++; }
        else if (freq[i] >= fHi) break;
      }
      const val = n ? sum / n : 0;
      barsOut[b] = val;
      if (b < 8) low += val;
      else if (b < 16) mid += val;
      else high += val;
    }
    low /= 8; mid /= 8; high /= (count - 16);
    return { low, mid, high, rms: low * 0.48 + mid * 0.34 + high * 0.18 };
  }
  if (analyser && freqBuf) {
    analyser.getByteFrequencyData(freqBuf);
    const hzPerBin = analyser.context.sampleRate / analyser.fftSize;
    let low = 0, mid = 0, high = 0;
    for (let b = 0; b < count; b++) {
      const fLo = 36 * Math.pow(360, b / count);
      const fHi = 36 * Math.pow(360, (b + 1) / count);
      const iLo = Math.max(1, Math.floor(fLo / hzPerBin));
      const iHi = Math.min(freqBuf.length - 1, Math.max(iLo, Math.ceil(fHi / hzPerBin)));
      let sum = 0;
      for (let i = iLo; i <= iHi; i++) sum += freqBuf[i] / 255;
      const val = sum / Math.max(1, iHi - iLo + 1);
      barsOut[b] = val;
      if (b < 8) low += val;
      else if (b < 16) mid += val;
      else high += val;
    }
    low /= 8; mid /= 8; high /= (count - 16);
    return { low, mid, high, rms: low * 0.48 + mid * 0.34 + high * 0.18 };
  }
  barsOut.fill(0);
  return { low: 0, mid: 0, high: 0, rms: 0 };
}

/**
 * Aurora Synth — 2-Octave CNC Analog Synthesizer (1046×713 exact coordinate space)
 * - Panoramic 60fps OLED spectrum + dual Aurora phosphor ribbon
 * - Physically-depressing 3D 2-octave white & black keys driven by real audio bands
 */
export const AuroraSynthStage = memo(function AuroraSynthStage({
  interfaceMode,
  isPlaying,
  motionLevel,
  inView,
  tabHidden,
  analyser,
  audioLabController,
  onTogglePlay,
}: AuroraSynthStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    phase: 0,
    playMix: 0,
    low: 0,
    mid: 0,
    high: 0,
    rms: 0,
    bars: new Float32Array(24),
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const drawW = 523; // 1046 / 2 logical CSS px (1046px @ 2x Retina)
    const drawH = 356.5;
    canvas.width = Math.round(drawW * dpr);
    canvas.height = Math.round(drawH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rawBars = new Float32Array(24);
    const freqBuf = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const motionScale = motionLevel === 'off' ? 0 : motionLevel === 'subtle' ? 0.58 : 1;

    const draw = (st: typeof stateRef.current) => {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, drawW, drawH);

      const sx = drawW / STAGE_W;
      const sy = drawH / STAGE_H;

      // ── A. Panoramic OLED Screen (x=204..664, y=56..246) ──
      const left = 204 * sx;
      const top = 56 * sy;
      const w = (664 - 204) * sx;
      const h = (246 - 56) * sy;
      const vis = 0.42 + st.playMix * 0.58;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left, top, w, h, 7);
      ctx.clip();

      // Subtle OLED ambient glow
      const bgGrad = ctx.createRadialGradient(left + w * 0.5, top + h * 0.5, 4, left + w * 0.5, top + h * 0.5, w * 0.58);
      bgGrad.addColorStop(0, `rgba(52, 245, 168, ${(0.16 + st.rms * 0.14) * vis})`);
      bgGrad.addColorStop(0.55, `rgba(157, 123, 255, ${(0.09 + st.mid * 0.1) * vis})`);
      bgGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(left, top, w, h);

      // 24 vertical OLED spectrum bars at bottom of screen
      const barCount = st.bars.length;
      const barPad = 10;
      const barStep = (w - barPad * 2) / barCount;
      const barW = Math.max(2, barStep * 0.56);
      const baseLineY = top + h - 8;
      const maxBarH = h * 0.46;

      for (let i = 0; i < barCount; i++) {
        const frac = i / (barCount - 1);
        const env = Math.pow(Math.max(0, Math.sin(Math.PI * frac)), 0.55);
        const val = clamp01(st.bars[i] * 0.85 + st.playMix * env * (0.14 + 0.08 * Math.sin(st.phase * 2.2 + i * 0.55)));
        const bh = Math.max(2.5, val * maxBarH);
        const bx = left + barPad + i * barStep + (barStep - barW) * 0.5;
        const grad = ctx.createLinearGradient(0, baseLineY - bh, 0, baseLineY);
        grad.addColorStop(0, frac < 0.35 ? '#34f5a8' : frac < 0.72 ? '#4cf4ff' : '#9d7bff');
        grad.addColorStop(1, 'rgba(52, 245, 168, 0.18)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx, baseLineY - bh, barW, bh, barW * 0.5);
        ctx.fill();
      }

      // Dual Aurora phosphor oscilloscope ribbons across upper OLED
      const midY = top + h * 0.40;
      const pts = 64;
      const traceRibbon = (freqMul: number, phaseMul: number, ampScale: number) => {
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const frac = i / pts;
          const x = left + 6 + frac * (w - 12);
          const env = Math.pow(Math.max(0, Math.sin(Math.PI * frac)), 0.65);
          const bIdx = Math.min(barCount - 1, Math.floor(frac * barCount));
          const energy = st.bars[bIdx] * 0.75 + st.rms * 0.25;
          const yOff =
            (Math.sin(frac * Math.PI * freqMul + st.phase * phaseMul) * 0.55 +
              Math.cos(frac * Math.PI * (freqMul * 1.7) - st.phase * (phaseMul * 1.3)) * 0.45) *
            env *
            (4 + energy * h * 0.28) *
            ampScale *
            vis;
          const y = midY + yOff;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      };

      ctx.strokeStyle = `rgba(157, 123, 255, ${0.65 * vis})`;
      ctx.lineWidth = 1.6;
      traceRibbon(5, -1.7, 0.75);
      ctx.stroke();

      const mainGrad = ctx.createLinearGradient(left, 0, left + w, 0);
      mainGrad.addColorStop(0, '#34f5a8');
      mainGrad.addColorStop(0.45, '#4cf4ff');
      mainGrad.addColorStop(0.8, '#9d7bff');
      mainGrad.addColorStop(1, '#4cf4ff');
      ctx.save();
      ctx.strokeStyle = mainGrad;
      ctx.shadowColor = 'rgba(76, 244, 255, 0.7)';
      ctx.shadowBlur = 7;
      ctx.lineWidth = 2.1;
      traceRibbon(3.6, 2.1, 1);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = `rgba(255, 255, 255, ${0.88 * vis})`;
      ctx.lineWidth = 0.85;
      traceRibbon(3.6, 2.1, 1);
      ctx.stroke();

      ctx.restore();

      // ── B. Live Physically-Depressing 2-Octave Keyboard (x=186..986, y=322..642) ──
      if (st.playMix > 0.01) {
        const kbLeft = 186 * sx;
        const kbTop = 322 * sy;
        const kbW = (986 - 186) * sx;
        const kbH = (642 - 322) * sy;
        const whiteCount = 15;
        const keyStep = kbW / whiteCount;
        const keyGap = keyStep * 0.06;
        const maxWhiteDrop = kbH * 0.022;
        const maxBlackDrop = kbH * 0.016;

        // White keys
        for (let i = 0; i < whiteCount; i++) {
          const band = i < 5 ? st.low : i < 10 ? st.mid : st.high;
          const wave = Math.sin(st.phase * (1.15 + (i % 4) * 0.28) - i * 1.24);
          const pulse = clamp01((wave - 0.68) / 0.32);
          const press = clamp01(pulse * clamp01(0.45 + band * 0.62 + st.rms * 0.2) * st.playMix * 0.85);
          if (press <= 0.02) continue;

          const kx = kbLeft + i * keyStep + keyGap * 0.5;
          const kw = keyStep - keyGap;
          const drop = press * maxWhiteDrop;
          const tint = i < 5 ? '52, 245, 168' : i < 10 ? '76, 244, 255' : '157, 123, 255';

          // Subtle recessed shadow at keybed top
          ctx.fillStyle = `rgba(0, 0, 0, ${0.26 * press})`;
          ctx.fillRect(kx, kbTop, kw, drop + 2.5);

          // Luminous Aurora tint near lower key face
          const keyGrad = ctx.createLinearGradient(0, kbTop + kbH * 0.45, 0, kbTop + kbH);
          keyGrad.addColorStop(0, `rgba(${tint}, 0)`);
          keyGrad.addColorStop(1, `rgba(${tint}, ${0.34 * press})`);
          ctx.fillStyle = keyGrad;
          ctx.beginPath();
          ctx.roundRect(kx, kbTop + drop, kw, kbH - drop, [0, 0, 3, 3]);
          ctx.fill();
        }

        // Black keys
        const blackW = keyStep * 0.58;
        const blackH = kbH * 0.60;
        for (let bi = 0; bi < BLACK_AFTER.length; bi++) {
          const afterIdx = BLACK_AFTER[bi];
          const band = bi < 3 ? st.low : bi < 7 ? st.mid : st.high;
          const wave = Math.sin(st.phase * (1.35 + (bi % 3) * 0.32) + bi * 1.72 + 0.9);
          const pulse = clamp01((wave - 0.72) / 0.28);
          const press = clamp01(pulse * clamp01(0.42 + band * 0.6 + st.rms * 0.2) * st.playMix * 0.8);
          if (press <= 0.02) continue;

          const bx = kbLeft + (afterIdx + 1) * keyStep - blackW * 0.5;
          const drop = press * maxBlackDrop;
          const tint = bi < 3 ? '52, 245, 168' : bi < 7 ? '76, 244, 255' : '157, 123, 255';
          const bGrad = ctx.createLinearGradient(0, kbTop + blackH * 0.45, 0, kbTop + blackH);
          bGrad.addColorStop(0, `rgba(${tint}, 0)`);
          bGrad.addColorStop(1, `rgba(${tint}, ${0.42 * press})`);
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.roundRect(bx, kbTop + drop, blackW, blackH - drop, [0, 0, 2.5, 2.5]);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    const st = stateRef.current;

    if (motionScale === 0) {
      st.playMix = isPlaying ? 0.6 : 0;
      draw(st);
      return;
    }

    if (tabHidden || !inView) {
      draw(st);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const targetMix = isPlaying ? motionScale : 0;
      st.playMix += (targetMix - st.playMix) * Math.min(1, dt * (isPlaying ? 5.5 : 4.2));
      if (!isPlaying && st.playMix < 0.006) st.playMix = 0;

      const spec = isPlaying ? readRealSpectrum(audioLabController, analyser, freqBuf, rawBars) : { low: 0, mid: 0, high: 0, rms: 0 };
      const atk = Math.min(1, dt * 16);
      const rel = Math.min(1, dt * 6.5);
      st.low += (spec.low - st.low) * (spec.low > st.low ? atk : rel);
      st.mid += (spec.mid - st.mid) * (spec.mid > st.mid ? atk : rel);
      st.high += (spec.high - st.high) * (spec.high > st.high ? atk : rel);
      st.rms += (spec.rms - st.rms) * (spec.rms > st.rms ? atk : rel);

      for (let i = 0; i < st.bars.length; i++) {
        const tVal = isPlaying ? rawBars[i] : 0;
        st.bars[i] += (tVal - st.bars[i]) * (tVal > st.bars[i] ? atk : rel);
      }

      if (isPlaying || st.playMix > 0.01) {
        st.phase = (st.phase + dt * (1.8 + st.rms * 1.4)) % (Math.PI * 200);
      }

      draw(st);

      const settled = !isPlaying && st.playMix === 0 && st.rms < 0.008;
      if (!settled) {
        rafId = requestAnimationFrame(tick);
      } else {
        st.bars.fill(0);
        st.low = 0; st.mid = 0; st.high = 0; st.rms = 0;
        draw(st);
        rafId = 0;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, motionLevel, inView, tabHidden, analyser, audioLabController]);

  return (
    <div
      className="resonance-viewport aurora-synth-viewport"
      data-interface={interfaceMode}
      onClick={onTogglePlay}
      role="button"
      tabIndex={0}
      aria-label="Aurora Synth"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTogglePlay();
        }
      }}
    >
      <div className="aurora-synth-stage" aria-hidden="true">
        <img
          className="aurora-synth-body"
          src={AURORA_BODY_SRC}
          alt=""
          draggable={false}
          decoding="async"
        />
        <canvas ref={canvasRef} className="aurora-synth-canvas" />
      </div>
    </div>
  );
});
