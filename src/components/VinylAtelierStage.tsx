import { memo, useEffect, useRef } from 'react';
import type { DesktopAudioLabController } from '../utils/audioLab';
import type { SapiraInterfaceMode, SapiraMotionLevel } from '../utils/i18n';

const VINYL_ROOT = './resonance-kit/vinyl-atelier';

interface VinylAtelierStageProps {
  interfaceMode: SapiraInterfaceMode;
  isPlaying: boolean;
  progressRatio?: number;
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

function readBassLevel(
  audioLabController: DesktopAudioLabController | null | undefined,
  analyser: AnalyserNode | null,
  timeBuf: Uint8Array<ArrayBuffer> | null
): number {
  if (audioLabController) {
    const [l, r] = audioLabController.measure();
    const avgDb = (l.rms + r.rms) * 0.5;
    if (!Number.isFinite(avgDb) || avgDb <= -56) return 0;
    return clamp01((avgDb + 56) / 52);
  }
  if (analyser && timeBuf) {
    analyser.getByteTimeDomainData(timeBuf);
    let sum = 0;
    for (let i = 0; i < timeBuf.length; i++) {
      const s = (timeBuf[i] - 128) / 128;
      sum += s * s;
    }
    const rms = Math.sqrt(sum / Math.max(1, timeBuf.length));
    const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
    if (!Number.isFinite(db) || db <= -56) return 0;
    return clamp01((db + 56) / 52);
  }
  return 0;
}

/**
 * Masterwork Vinyl Atelier Desktop Turntable
 * Exact 921×705 CNC chassis coordinate space:
 *  - Platter center: (355, 351), disc diameter: 576px
 *  - Gimbal pivot:   (760, 179), arm: 88.58×490.2px, origin: (60.14%, 23.84%)
 *  - Tonearm:        0° parked -> 24°..43° tracking track progress
 */
export const VinylAtelierStage = memo(function VinylAtelierStage({
  interfaceMode,
  isPlaying,
  progressRatio = 0,
  motionLevel,
  inView,
  tabHidden,
  analyser,
  audioLabController,
  onTogglePlay,
}: VinylAtelierStageProps) {
  const discRef = useRef<HTMLImageElement | null>(null);
  const armRef = useRef<HTMLImageElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const strobeRef = useRef<HTMLDivElement | null>(null);
  const ledRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef({
    discDeg: 0,
    velocity: 0, // 0..1 motor inertia
    armDeg: 0,
    ledAlpha: 0,
    smoothBass: 0,
  });

  const progressRef = useRef(clamp01(progressRatio));
  progressRef.current = clamp01(progressRatio);

  useEffect(() => {
    const st = stateRef.current;
    const isPure = interfaceMode === 'pure';
    const targetArm = isPlaying ? 24 + progressRef.current * 19 : 0;
    const targetVel = isPlaying ? 1 : 0;
    const targetLed = isPlaying ? 1 : 0;

    if (motionLevel === 'off') {
      st.velocity = 0;
      st.armDeg = targetArm;
      st.ledAlpha = targetLed;
      if (armRef.current) armRef.current.style.transform = `rotate(${st.armDeg.toFixed(2)}deg)`;
      if (strobeRef.current) strobeRef.current.style.opacity = String(st.ledAlpha);
      if (ledRef.current) ledRef.current.style.opacity = String(st.ledAlpha);
      if (sheenRef.current) sheenRef.current.style.opacity = String(isPure ? 0.55 : 0.85);
      return;
    }

    if (tabHidden || !inView) return;

    let rafId = 0;
    let lastTime = performance.now();
    const speedDegPerSec = motionLevel === 'subtle' ? 42 : 76;
    const timeBuf = analyser ? new Uint8Array(analyser.fftSize) : null;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Motor inertia: brisk startup, silky heavy-platter coast-down
      const velRate = isPlaying ? 2.6 : 1.35;
      st.velocity += (targetVel - st.velocity) * Math.min(1, dt * velRate);
      if (!isPlaying && st.velocity < 0.004) st.velocity = 0;

      // Tonearm smooth glide toward live groove position (24°..43°) or parked (0°)
      const liveTargetArm = isPlaying ? 24 + progressRef.current * 19 : 0;
      const armRate = isPlaying ? 3.8 : 4.6;
      st.armDeg += (liveTargetArm - st.armDeg) * Math.min(1, dt * armRate);
      if (Math.abs(liveTargetArm - st.armDeg) < 0.02) st.armDeg = liveTargetArm;

      // LED glow ramp
      st.ledAlpha += (targetLed - st.ledAlpha) * Math.min(1, dt * 6.0);
      if (Math.abs(targetLed - st.ledAlpha) < 0.005) st.ledAlpha = targetLed;

      // Spin platter
      if (st.velocity > 0) {
        st.discDeg = (st.discDeg + speedDegPerSec * st.velocity * dt) % 360;
      }

      // Real audio bass micro-pulse on anisotropic reflection & strobe
      const bass = isPlaying ? readBassLevel(audioLabController, analyser, timeBuf) : 0;
      st.smoothBass += (bass - st.smoothBass) * Math.min(1, dt * (bass > st.smoothBass ? 14 : 6));

      if (discRef.current) {
        discRef.current.style.transform = `rotate(${st.discDeg.toFixed(2)}deg)`;
      }
      if (armRef.current) {
        armRef.current.style.transform = `rotate(${st.armDeg.toFixed(2)}deg)`;
      }
      if (sheenRef.current) {
        const baseSheen = isPure ? 0.58 : 0.86;
        sheenRef.current.style.opacity = Math.min(1, baseSheen + st.smoothBass * 0.24).toFixed(3);
      }
      if (strobeRef.current) {
        strobeRef.current.style.opacity = Math.min(1, st.ledAlpha * (0.72 + st.smoothBass * 0.42)).toFixed(3);
      }
      if (ledRef.current) {
        ledRef.current.style.opacity = st.ledAlpha.toFixed(3);
      }

      const settled =
        !isPlaying &&
        st.velocity === 0 &&
        Math.abs(st.armDeg) < 0.03 &&
        st.ledAlpha < 0.008 &&
        st.smoothBass < 0.01;

      if (!settled) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, interfaceMode, motionLevel, inView, tabHidden, analyser, audioLabController]);

  return (
    <div
      className="resonance-viewport vinyl-atelier-viewport"
      data-interface={interfaceMode}
      onClick={onTogglePlay}
      role="button"
      tabIndex={0}
      aria-label="Vinyl Atelier"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTogglePlay();
        }
      }}
    >
      <div className="vinyl-atelier-stage" aria-hidden="true">
        {/* 1. CNC brushed dark-titanium turntable chassis */}
        <img
          className="vinyl-atelier-body"
          src={`${VINYL_ROOT}/vinyl-body.webp`}
          alt=""
          draggable={false}
          decoding="async"
        />

        {/* 2. Spinning 12-inch micro-grooved LP disc */}
        <img
          ref={discRef}
          className="vinyl-atelier-disc"
          src={`${VINYL_ROOT}/vinyl-disc.webp`}
          alt=""
          draggable={false}
          decoding="async"
        />

        {/* 3. Stationary studio anisotropic bow-tie specular sheen over grooves */}
        <div ref={sheenRef} className="vinyl-atelier-sheen" />

        {/* 4. Strobe illuminator glow & START/STOP active LED slit */}
        <div ref={strobeRef} className="vinyl-atelier-strobe" />
        <div ref={ledRef} className="vinyl-atelier-led" />

        {/* 5. Precision S-curved tonearm pivoting from gimbal center (760, 179) */}
        <img
          ref={armRef}
          className="vinyl-atelier-arm"
          src={`${VINYL_ROOT}/vinyl-arm.webp`}
          alt=""
          draggable={false}
          decoding="async"
        />
      </div>
    </div>
  );
});
