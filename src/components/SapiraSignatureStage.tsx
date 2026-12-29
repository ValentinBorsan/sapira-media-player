import { memo, useEffect, useRef } from 'react';
import type { DesktopAudioLabController } from '../utils/audioLab';
import type { SapiraInterfaceMode, SapiraMotionLevel } from '../utils/i18n';

interface SapiraSignatureStageProps {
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
  if (!Number.isFinite(db) || db <= -60) return 0;
  return clamp01((db + 60) / 52);
}

function readRealBands(
  audioLabController: DesktopAudioLabController | null | undefined,
  analyser: AnalyserNode | null,
  freqBuf: Uint8Array<ArrayBuffer> | null
): { low: number; mid: number; high: number; rms: number } {
  if (audioLabController) {
    const { freq, db } = audioLabController.getSpectrum();
    const len = Math.min(freq.length, db.length);
    let lowSum = 0, lowC = 0, midSum = 0, midC = 0, highSum = 0, highC = 0;
    for (let i = 0; i < len; i++) {
      const f = freq[i];
      const v = dbToNorm(db[i]);
      if (f >= 30 && f < 220) { lowSum += v; lowC++; }
      else if (f >= 220 && f < 2200) { midSum += v; midC++; }
      else if (f >= 2200 && f <= 14000) { highSum += v; highC++; }
    }
    const low = lowC ? lowSum / lowC : 0;
    const mid = midC ? midSum / midC : 0;
    const high = highC ? highSum / highC : 0;
    return { low, mid, high, rms: low * 0.48 + mid * 0.34 + high * 0.18 };
  }
  if (analyser && freqBuf) {
    analyser.getByteFrequencyData(freqBuf);
    const hzPerBin = analyser.context.sampleRate / analyser.fftSize;
    let lowSum = 0, lowC = 0, midSum = 0, midC = 0, highSum = 0, highC = 0;
    for (let i = 1; i < freqBuf.length; i++) {
      const f = i * hzPerBin;
      const v = freqBuf[i] / 255;
      if (f >= 30 && f < 220) { lowSum += v; lowC++; }
      else if (f >= 220 && f < 2200) { midSum += v; midC++; }
      else if (f >= 2200 && f <= 14000) { highSum += v; highC++; }
    }
    const low = lowC ? lowSum / lowC : 0;
    const mid = midC ? midSum / midC : 0;
    const high = highC ? highSum / highC : 0;
    return { low, mid, high, rms: low * 0.48 + mid * 0.34 + high * 0.18 };
  }
  return { low: 0, mid: 0, high: 0, rms: 0 };
}

function readThemeAccent(el: HTMLElement | null, isPure: boolean): { accent: string; accentRgb: string } {
  if (!el) return { accent: isPure ? '#1f7a68' : '#3ce2be', accentRgb: isPure ? '31, 122, 104' : '60, 226, 190' };
  const styles = getComputedStyle(el);
  const accent = styles.getPropertyValue('--accent').trim() || (isPure ? '#1f7a68' : '#3ce2be');
  const accentRgb = styles.getPropertyValue('--accent-rgb').trim() || (isPure ? '31, 122, 104' : '60, 226, 190');
  return { accent, accentRgb };
}

/**
 * Horological Sapphire-Crystal Acoustic Medallion — Sapira Signature (Desktop)
 * High-DPI Canvas with 60 horological ticks, 360° live polar cymatics waveform,
 * champagne-gold sculpted emblem, and 3 real-time acoustic EQ bars.
 */
export const SapiraSignatureStage = memo(function SapiraSignatureStage({
  interfaceMode,
  isPlaying,
  motionLevel,
  inView,
  tabHidden,
  analyser,
  audioLabController,
  onTogglePlay,
}: SapiraSignatureStageProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const animRef = useRef({
    phase: 0,
    energy: 0,
    low: 0,
    mid: 0,
    high: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const isPure = interfaceMode === 'pure';
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const size = 320;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { accent, accentRgb } = readThemeAccent(wrap, isPure);
    const freqBuf = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const motionScale = motionLevel === 'off' ? 0 : motionLevel === 'subtle' ? 0.55 : 1;

    const drawFrame = (st: typeof animRef.current) => {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size * 0.5;
      const cy = size * 0.5;
      const outerR = size * 0.43;

      // 1. Ambient breathing halo behind medallion
      const haloR = outerR * (1.14 + st.low * 0.06);
      const haloGrad = ctx.createRadialGradient(cx, cy, outerR * 0.72, cx, cy, haloR);
      haloGrad.addColorStop(0, `rgba(${accentRgb}, ${(isPure ? 0.14 : 0.22) + st.energy * 0.16})`);
      haloGrad.addColorStop(0.65, `rgba(${accentRgb}, ${(isPure ? 0.04 : 0.07) + st.energy * 0.06})`);
      haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Machined outer bezel ring (horological titanium / silver-champagne)
      const bezelGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
      if (isPure) {
        bezelGrad.addColorStop(0, '#eef1f4');
        bezelGrad.addColorStop(0.28, '#c5ccd4');
        bezelGrad.addColorStop(0.55, '#8e97a3');
        bezelGrad.addColorStop(0.82, '#d5dbe2');
        bezelGrad.addColorStop(1, '#9ba4b0');
      } else {
        bezelGrad.addColorStop(0, '#4c5766');
        bezelGrad.addColorStop(0.3, '#252d38');
        bezelGrad.addColorStop(0.62, '#141a22');
        bezelGrad.addColorStop(0.88, '#3a4554');
        bezelGrad.addColorStop(1, '#1c232d');
      }
      ctx.save();
      ctx.shadowColor = isPure ? 'rgba(20, 26, 36, 0.22)' : 'rgba(0, 0, 0, 0.62)';
      ctx.shadowBlur = isPure ? 22 : 28;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = bezelGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Outer chamfer specular rim
      ctx.strokeStyle = isPure ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR - 0.8, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle champagne-gold accent fillet inside bezel
      const goldFilletR = outerR * 0.905;
      const goldFilletGrad = ctx.createLinearGradient(cx - goldFilletR, cy - goldFilletR, cx + goldFilletR, cy + goldFilletR);
      goldFilletGrad.addColorStop(0, 'rgba(250, 226, 168, 0.82)');
      goldFilletGrad.addColorStop(0.5, 'rgba(196, 152, 74, 0.55)');
      goldFilletGrad.addColorStop(1, 'rgba(246, 218, 154, 0.78)');
      ctx.strokeStyle = goldFilletGrad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, goldFilletR, 0, Math.PI * 2);
      ctx.stroke();

      // 3. Recessed deep-obsidian sapphire dial face (high contrast in both Classic & Pure)
      const dialR = outerR * 0.855;
      const dialGrad = ctx.createRadialGradient(cx, cy - dialR * 0.25, dialR * 0.08, cx, cy, dialR);
      dialGrad.addColorStop(0, '#13202a');
      dialGrad.addColorStop(0.62, '#0a1219');
      dialGrad.addColorStop(1, '#05090e');
      ctx.fillStyle = dialGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
      ctx.fill();

      // 4. 60 Horological chapter ticks around outer dial ring
      const tickOuterR = dialR * 0.96;
      for (let i = 0; i < 60; i++) {
        const angle = (i / 60) * Math.PI * 2 - Math.PI * 0.5;
        const isMajor = i % 5 === 0;
        const len = isMajor ? dialR * 0.085 : dialR * 0.044;
        const wave = st.energy > 0.01 ? 0.5 + 0.5 * Math.sin(angle * 3 - st.phase * 2.2) : 0;
        const glow = st.energy * wave;
        const x1 = cx + Math.cos(angle) * (tickOuterR - len);
        const y1 = cy + Math.sin(angle) * (tickOuterR - len);
        const x2 = cx + Math.cos(angle) * tickOuterR;
        const y2 = cy + Math.sin(angle) * tickOuterR;

        ctx.strokeStyle = isMajor
          ? `rgba(236, 200, 128, ${0.58 + glow * 0.4})`
          : `rgba(${accentRgb}, ${0.22 + glow * 0.55})`;
        ctx.lineWidth = isMajor ? 1.65 : 1.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // 5. 360° Live Polar Cymatics Waveform Ring
      const waveBaseR = dialR * 0.67;
      const wavePoints = 128;
      const amp = (2.2 + st.low * 9.5 + st.mid * 5.2) * (0.15 + st.energy * 0.85);

      const buildWavePath = () => {
        ctx.beginPath();
        for (let i = 0; i <= wavePoints; i++) {
          const t = (i / wavePoints) * Math.PI * 2;
          const h1 = Math.sin(t * 3 + st.phase * 1.9) * (0.45 + st.low * 0.55);
          const h2 = Math.sin(t * 5 - st.phase * 2.7) * (0.35 + st.mid * 0.65);
          const h3 = Math.cos(t * 8 + st.phase * 3.8) * (0.2 + st.high * 0.8);
          const r = waveBaseR + (h1 * 0.52 + h2 * 0.32 + h3 * 0.16) * amp;
          const x = cx + Math.cos(t) * r;
          const y = cy + Math.sin(t) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };

      // Soft outer bloom
      ctx.save();
      ctx.strokeStyle = `rgba(${accentRgb}, ${0.24 + st.energy * 0.38})`;
      ctx.lineWidth = 5.5;
      ctx.filter = 'blur(3.5px)';
      buildWavePath();
      ctx.stroke();
      ctx.restore();

      // Crisp luminous core
      ctx.strokeStyle = `rgba(${accentRgb}, ${0.55 + st.energy * 0.45})`;
      ctx.lineWidth = 1.85;
      buildWavePath();
      ctx.stroke();

      // 6. Sculpted Champagne-Gold Sapira Play Medallion
      const markSize = dialR * 0.94;
      const mLeft = cx - markSize * 0.5;
      const mTop = cy - markSize * 0.5;
      const traceTriangle = (ox: number, oy: number, scale = 1) => {
        const s = markSize * scale;
        const lx = cx - s * 0.5 + ox;
        const ty = cy - s * 0.5 + oy;
        ctx.beginPath();
        ctx.moveTo(lx + s * 0.25, ty + s * 0.16);
        ctx.lineTo(lx + s * 0.86, ty + s * 0.50);
        ctx.lineTo(lx + s * 0.25, ty + s * 0.84);
        ctx.closePath();
      };

      // Sculpted shadow
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      const goldGrad = ctx.createLinearGradient(mLeft, mTop, mLeft + markSize, mTop + markSize);
      goldGrad.addColorStop(0, '#fff2c9');
      goldGrad.addColorStop(0.35, '#e2b969');
      goldGrad.addColorStop(0.72, '#b9883b');
      goldGrad.addColorStop(1, '#f4d996');
      ctx.fillStyle = goldGrad;
      ctx.lineJoin = 'round';
      traceTriangle(0, 0, 1);
      ctx.fill();
      ctx.restore();

      // Recessed obsidian interior inside play triangle
      const innerGrad = ctx.createLinearGradient(cx - 24, cy - 28, cx + 30, cy + 28);
      innerGrad.addColorStop(0, '#0c161e');
      innerGrad.addColorStop(1, '#050a0f');
      ctx.fillStyle = innerGrad;
      traceTriangle(markSize * 0.015, 0, 0.72);
      ctx.fill();

      // 7. Three live acoustic equalizer bars inside the medallion
      const barLevels = [
        0.26 + st.low * 0.74,
        0.34 + st.mid * 0.66,
        0.24 + st.high * 0.76,
      ];
      const barBaseHeights = [markSize * 0.16, markSize * 0.24, markSize * 0.17];
      const barW = markSize * 0.044;
      const barGap = markSize * 0.032;
      const barsStartX = cx - markSize * 0.105;

      for (let i = 0; i < 3; i++) {
        const h = barBaseHeights[i] * (0.42 + barLevels[i] * 0.78);
        const bx = barsStartX + i * (barW + barGap);
        const by = cy - h * 0.5;
        ctx.save();
        ctx.fillStyle = accent;
        ctx.shadowColor = `rgba(${accentRgb}, ${0.45 + st.energy * 0.45})`;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, h, barW * 0.5);
        ctx.fill();
        ctx.restore();
      }

      // 8. Curved sapphire-crystal glass highlight across upper-left dial
      const glassGrad = ctx.createLinearGradient(cx - dialR, cy - dialR, cx + dialR * 0.3, cy + dialR * 0.2);
      glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
      glassGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.03)');
      glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glassGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, dialR - 1, Math.PI * 0.95, Math.PI * 1.92);
      ctx.quadraticCurveTo(cx - dialR * 0.12, cy - dialR * 0.05, cx - dialR, cy + dialR * 0.15);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const st = animRef.current;

    if (motionScale === 0) {
      st.energy = isPlaying ? 0.55 : 0;
      st.low = isPlaying ? 0.35 : 0;
      st.mid = isPlaying ? 0.45 : 0;
      st.high = isPlaying ? 0.3 : 0;
      drawFrame(st);
      return;
    }

    if (tabHidden || !inView) {
      drawFrame(st);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const bands = isPlaying ? readRealBands(audioLabController, analyser, freqBuf) : { low: 0, mid: 0, high: 0, rms: 0 };
      const hasSignal = bands.rms > 0.005;
      // Gentle living floor while playing even during quiet passages
      const targetLow = isPlaying ? (hasSignal ? bands.low : 0.24 + 0.1 * Math.sin(st.phase * 1.4)) * motionScale : 0;
      const targetMid = isPlaying ? (hasSignal ? bands.mid : 0.32 + 0.12 * Math.sin(st.phase * 2.1 + 1)) * motionScale : 0;
      const targetHigh = isPlaying ? (hasSignal ? bands.high : 0.22 + 0.09 * Math.cos(st.phase * 2.8)) * motionScale : 0;
      const targetEnergy = isPlaying ? Math.max(0.32, bands.rms * 1.25) * motionScale : 0;

      const atk = Math.min(1, dt * 14);
      const rel = Math.min(1, dt * 5.2);
      st.low += (targetLow - st.low) * (targetLow > st.low ? atk : rel);
      st.mid += (targetMid - st.mid) * (targetMid > st.mid ? atk : rel);
      st.high += (targetHigh - st.high) * (targetHigh > st.high ? atk : rel);
      st.energy += (targetEnergy - st.energy) * (targetEnergy > st.energy ? Math.min(1, dt * 8) : Math.min(1, dt * 4.5));

      if (isPlaying || st.energy > 0.01) {
        st.phase = (st.phase + dt * (1.2 + st.energy * 0.9)) % (Math.PI * 200);
      }

      drawFrame(st);

      const settled = !isPlaying && st.energy < 0.008 && st.low < 0.008 && st.mid < 0.008 && st.high < 0.008;
      if (!settled) {
        rafId = requestAnimationFrame(tick);
      } else {
        st.energy = 0;
        st.low = 0;
        st.mid = 0;
        st.high = 0;
        drawFrame(st);
        rafId = 0;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interfaceMode, isPlaying, motionLevel, inView, tabHidden, analyser, audioLabController]);

  return (
    <div
      ref={wrapRef}
      className="resonance-viewport signature-atelier-viewport"
      data-interface={interfaceMode}
      onClick={onTogglePlay}
      role="button"
      tabIndex={0}
      aria-label="Sapira Signature"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTogglePlay();
        }
      }}
    >
      <canvas ref={canvasRef} className="signature-atelier-canvas" aria-hidden="true" />
    </div>
  );
});
