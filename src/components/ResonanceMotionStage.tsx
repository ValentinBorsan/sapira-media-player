import { memo, useEffect, useRef, useState } from 'react';
import { AuroraSynthStage } from './AuroraSynthStage';
import { SapiraSignatureStage } from './SapiraSignatureStage';
import { VinylAtelierStage } from './VinylAtelierStage';
import type { DesktopAudioLabController } from '../utils/audioLab';
import type { SapiraInterfaceMode, SapiraMotionLevel } from '../utils/i18n';
import type { ResonanceSceneId } from '../utils/settings';
import {
  ARTWORK_COMPOSITIONS,
  FIX_V11_ASSET_ROOT,
  FIX_V11_LAYOUTS,
  isFixV11Scene,
  type CompositionLayerSpec,
} from '../utils/artworkComposer';

export type ContextualArtworkMode = 'music' | 'podcast' | 'audiobook';

interface ResonanceMotionStageProps {
  sceneId: ResonanceSceneId;
  contextMode: ContextualArtworkMode;
  interfaceMode: SapiraInterfaceMode;
  isPlaying: boolean;
  progressRatio?: number;
  motionLevel: SapiraMotionLevel;
  analyser: AnalyserNode | null;
  audioLabController?: DesktopAudioLabController | null;
  coverUrl?: string | null;
  trackLabel?: string | null;
  chapterKey?: string | null;
  onTogglePlay: () => void;
}

const BAND_COUNT = 13;
// 13 logarithmically spaced frequency centers (Hz) from sub-bass to air
const BAND_EDGES_HZ = [
  32, 55, 85, 135, 215, 340, 540, 860, 1380, 2200, 3500, 5600, 9000, 14500,
] as const;

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

function dbToVuNorm(db: number): number {
  if (!Number.isFinite(db) || db <= -56) return 0;
  return clamp01((db + 56) / 52);
}

function dbToSpectrumNorm(db: number): number {
  if (!Number.isFinite(db) || db <= -76) return 0;
  return clamp01((db + 76) / 60);
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

function useDocumentHidden(): boolean {
  const [hidden, setHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  return hidden;
}

function readRealStereoLevels(
  audioLabController: DesktopAudioLabController | null,
  analyser: AnalyserNode | null,
  timeBuf: Uint8Array<ArrayBuffer> | null
): { left: number; right: number } {
  if (audioLabController) {
    const [l, r] = audioLabController.measure();
    const left = clamp01(dbToVuNorm(l.rms) * 0.68 + dbToVuNorm(l.peak) * 0.32);
    const right = clamp01(dbToVuNorm(r.rms) * 0.68 + dbToVuNorm(r.peak) * 0.32);
    return { left, right };
  }
  if (analyser && timeBuf) {
    analyser.getByteTimeDomainData(timeBuf);
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < timeBuf.length; i++) {
      const s = (timeBuf[i] - 128) / 128;
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      sum += s * s;
    }
    const rms = Math.sqrt(sum / Math.max(1, timeBuf.length));
    const rmsDb = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
    const peakDb = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
    const val = clamp01(dbToVuNorm(rmsDb) * 0.68 + dbToVuNorm(peakDb) * 0.32);
    return { left: val, right: val };
  }
  return { left: 0, right: 0 };
}

function readReal13Bands(
  audioLabController: DesktopAudioLabController | null,
  analyser: AnalyserNode | null,
  freqBuf: Uint8Array<ArrayBuffer> | null,
  out: Float32Array
): void {
  if (audioLabController) {
    const { freq, db } = audioLabController.getSpectrum();
    const len = Math.min(freq.length, db.length);
    for (let b = 0; b < BAND_COUNT; b++) {
      const fLo = BAND_EDGES_HZ[b];
      const fHi = BAND_EDGES_HZ[b + 1];
      let sum = 0;
      let count = 0;
      for (let i = 0; i < len; i++) {
        const f = freq[i];
        if (f >= fLo && f < fHi) {
          sum += dbToSpectrumNorm(db[i]);
          count++;
        } else if (f >= fHi) {
          break;
        }
      }
      out[b] = count > 0 ? clamp01(sum / count) : 0;
    }
    return;
  }
  if (analyser && freqBuf) {
    analyser.getByteFrequencyData(freqBuf);
    const hzPerBin = analyser.context.sampleRate / analyser.fftSize;
    for (let b = 0; b < BAND_COUNT; b++) {
      const iLo = Math.max(0, Math.floor(BAND_EDGES_HZ[b] / hzPerBin));
      const iHi = Math.min(freqBuf.length - 1, Math.max(iLo, Math.ceil(BAND_EDGES_HZ[b + 1] / hzPerBin)));
      let sum = 0;
      let count = 0;
      for (let i = iLo; i <= iHi; i++) {
        sum += freqBuf[i] / 255;
        count++;
      }
      out[b] = count > 0 ? clamp01(sum / count) : 0;
    }
    return;
  }
  out.fill(0);
}

export const ResonanceMotionStage = memo(function ResonanceMotionStage({
  sceneId,
  contextMode,
  interfaceMode,
  isPlaying,
  progressRatio = 0,
  motionLevel,
  analyser,
  audioLabController = null,
  coverUrl,
  trackLabel,
  chapterKey = null,
  onTogglePlay,
}: ResonanceMotionStageProps) {
  const reducedMotion = usePrefersReducedMotion();
  const tabHidden = useDocumentHidden();
  const effectiveMotion: SapiraMotionLevel = reducedMotion ? 'off' : motionLevel;
  const isFixScene = sceneId !== 'cover' && isFixV11Scene(sceneId);
  const preservedComposition =
    sceneId === 'analog-vu' || sceneId === 'studio-master'
      ? ARTWORK_COMPOSITIONS[sceneId]
      : null;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);

  // Refs for Fix v1.1 reactive layers (master-reel needles & spectral-core 13 bands)
  const fixNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());

  // Refs for preserved scenes (signature, analog-vu, studio-master)
  const ringARef = useRef<HTMLImageElement | null>(null);
  const haloRef = useRef<HTMLImageElement | null>(null);
  const spoolLRef = useRef<HTMLImageElement | null>(null);
  const spoolRRef = useRef<HTMLImageElement | null>(null);
  const needleLRef = useRef<HTMLImageElement | null>(null);
  const needleRRef = useRef<HTMLImageElement | null>(null);
  const ribbonRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const canAnimate = isPlaying && effectiveMotion !== 'off' && inView && !tabHidden;
  const hasRealAudio = Boolean(audioLabController || analyser);

  // ── Effect 1: Fix v1.1 real audio reactivity (master-reel & spectral-core) ──
  // Resonance & Sapira Vinyl use pure GPU CSS animations (zero JS rAF loop).
  useEffect(() => {
    if (contextMode !== 'music' || !isFixScene) return;

    const resetFixReactive = () => {
      const nL = fixNodesRef.current.get('needle-left');
      const nR = fixNodesRef.current.get('needle-right');
      if (nL) nL.style.rotate = '-8deg';
      if (nR) nR.style.rotate = '-8deg';
      for (let i = 0; i < BAND_COUNT; i++) {
        const band = fixNodesRef.current.get(`band-${i}`);
        if (band) band.style.scale = '1 0.48';
      }
    };

    if (sceneId !== 'master-reel' && sceneId !== 'spectral-core') return;

    if (!canAnimate || !hasRealAudio) {
      resetFixReactive();
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let smoothL = 0;
    let smoothR = 0;
    const rawBands = new Float32Array(BAND_COUNT);
    const smoothBands = new Float32Array(BAND_COUNT);
    const timeBuf = analyser ? new Uint8Array(analyser.fftSize) : null;
    const freqBuf = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const motionScale = effectiveMotion === 'subtle' ? 0.68 : 1;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (sceneId === 'master-reel') {
        const { left, right } = readRealStereoLevels(audioLabController, analyser, timeBuf);
        const atk = Math.min(1, dt * 14);
        const rel = Math.min(1, dt * 5.2);
        smoothL += (left * motionScale - smoothL) * (left * motionScale > smoothL ? atk : rel);
        smoothR += (right * motionScale - smoothR) * (right * motionScale > smoothR ? atk : rel);
        const nL = fixNodesRef.current.get('needle-left');
        const nR = fixNodesRef.current.get('needle-right');
        if (nL) nL.style.rotate = `${(-8 + clamp01(smoothL) * 82).toFixed(2)}deg`;
        if (nR) nR.style.rotate = `${(-8 + clamp01(smoothR) * 82).toFixed(2)}deg`;
      } else if (sceneId === 'spectral-core') {
        readReal13Bands(audioLabController, analyser, freqBuf, rawBands);
        const atk = Math.min(1, dt * 16);
        const rel = Math.min(1, dt * 6.5);
        for (let i = 0; i < BAND_COUNT; i++) {
          const target = rawBands[i] * motionScale;
          smoothBands[i] += (target - smoothBands[i]) * (target > smoothBands[i] ? atk : rel);
          const band = fixNodesRef.current.get(`band-${i}`);
          if (band) band.style.scale = `1 ${(0.18 + 0.82 * clamp01(smoothBands[i])).toFixed(3)}`;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    sceneId,
    contextMode,
    isFixScene,
    canAnimate,
    hasRealAudio,
    effectiveMotion,
    audioLabController,
    analyser,
  ]);

  // ── Effect 2: Preserved scenes (signature, analog-vu, studio-master) ──
  useEffect(() => {
    if (contextMode !== 'music' || !preservedComposition) return;

    const scaleFactor = effectiveMotion === 'off' ? 0 : effectiveMotion === 'subtle' ? 0.45 : 1;
    const speed = preservedComposition.motionSpeed;
    const isPure = interfaceMode === 'pure';

    if (scaleFactor === 0) {
      if (ringARef.current) ringARef.current.style.transform = 'none';
      if (needleLRef.current) needleLRef.current.style.transform = 'rotate(-36deg)';
      if (needleRRef.current) needleRRef.current.style.transform = 'rotate(-36deg)';
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let spinAngle = 0;
    let ringAngle = 0;
    let spinVelocity = isPlaying ? 1 : 0;
    let smoothL = 0;
    let smoothR = 0;
    let smoothBass = 0;
    const timeBuf = analyser ? new Uint8Array(analyser.fftSize) : null;
    const freqBuf = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const tick = (now: number) => {
      if (document.hidden || !inView) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const t = now * 0.001;

      const targetVel = isPlaying ? 1 : 0;
      spinVelocity += (targetVel - spinVelocity) * Math.min(1, dt * 3.0);

      let targetL = 0;
      let targetR = 0;
      let targetBass = 0;

      // Real audio signal only — 0 when paused or when audio analyser is unavailable
      if (isPlaying && hasRealAudio) {
        const stereo = readRealStereoLevels(audioLabController, analyser, timeBuf);
        targetL = stereo.left;
        targetR = stereo.right;
        if (analyser && freqBuf) {
          analyser.getByteFrequencyData(freqBuf);
          const bassBins = Math.max(2, Math.floor(freqBuf.length * 0.06));
          let bassSum = 0;
          for (let i = 0; i < bassBins; i++) bassSum += freqBuf[i];
          targetBass = clamp01(bassSum / (bassBins * 255));
        } else {
          targetBass = (targetL + targetR) * 0.5;
        }
      }

      const atk = Math.min(1, dt * 11);
      const rel = Math.min(1, dt * 4.6);
      smoothL += (targetL - smoothL) * (targetL > smoothL ? atk : rel);
      smoothR += (targetR - smoothR) * (targetR > smoothR ? atk : rel);
      smoothBass += (targetBass - smoothBass) * Math.min(1, dt * 6);

      if (sceneId === 'signature') {
        ringAngle = (ringAngle + dt * 8 * speed * scaleFactor * (0.3 + 0.7 * spinVelocity)) % 360;
        if (ringARef.current) {
          ringARef.current.style.transform = `rotate(${ringAngle.toFixed(2)}deg)`;
          const baseOp = isPure ? 0.42 : 0.52;
          ringARef.current.style.opacity = String(Math.min(0.76, baseOp + smoothBass * 0.18 * scaleFactor));
        }
        if (haloRef.current) {
          const baseOp = isPure ? 0.24 : 0.38;
          haloRef.current.style.opacity = String(Math.min(0.65, baseOp + smoothBass * 0.16 * scaleFactor));
        }
      } else if (sceneId === 'analog-vu') {
        const degL = -36 + smoothL * 72;
        const degR = -36 + smoothR * 72;
        if (needleLRef.current) needleLRef.current.style.transform = `rotate(${degL.toFixed(2)}deg)`;
        if (needleRRef.current) needleRRef.current.style.transform = `rotate(${degR.toFixed(2)}deg)`;
        if (haloRef.current) {
          const baseOp = isPure ? 0.28 : 0.48;
          haloRef.current.style.opacity = String(baseOp + smoothBass * 0.24 * scaleFactor);
        }
      } else if (sceneId === 'studio-master') {
        spinAngle = (spinAngle + dt * 54 * speed * scaleFactor * spinVelocity) % 360;
        if (spoolLRef.current) spoolLRef.current.style.transform = `rotate(${spinAngle.toFixed(2)}deg)`;
        if (spoolRRef.current) spoolRRef.current.style.transform = `rotate(${spinAngle.toFixed(2)}deg)`;
        if (ribbonRef.current) {
          const drift = Math.sin(t * 2.1) * 1.5 * spinVelocity * scaleFactor;
          ribbonRef.current.style.transform = `translateX(${drift.toFixed(2)}px)`;
        }
      }

      const settled =
        !isPlaying &&
        spinVelocity < 0.008 &&
        smoothL < 0.01 &&
        smoothR < 0.01;

      if (!settled) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    if (!tabHidden && inView) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    sceneId,
    contextMode,
    interfaceMode,
    isPlaying,
    effectiveMotion,
    analyser,
    audioLabController,
    hasRealAudio,
    inView,
    tabHidden,
    preservedComposition,
  ]);

  const attachPreservedRef = (layer: CompositionLayerSpec) => (el: HTMLImageElement | null) => {
    switch (layer.role) {
      case 'halo': haloRef.current = el; break;
      case 'ringA': ringARef.current = el; break;
      case 'spoolL': spoolLRef.current = el; break;
      case 'spoolR': spoolRRef.current = el; break;
      case 'needleL': needleLRef.current = el; break;
      case 'needleR': needleRRef.current = el; break;
      case 'ribbon': ribbonRef.current = el; break;
      default: break;
    }
  };

  const broadcastMeterRef = useRef<HTMLDivElement | null>(null);
  const broadcastGlowRef = useRef<HTMLDivElement | null>(null);

  // Real-signal-only level meter for Sapira Broadcast (Podcast) — zero random simulation
  useEffect(() => {
    if (contextMode !== 'podcast') return;
    const meterEl = broadcastMeterRef.current;
    const glowEl = broadcastGlowRef.current;
    if (!isPlaying || !hasRealAudio || effectiveMotion === 'off' || tabHidden || !inView) {
      if (meterEl) meterEl.style.transform = 'scaleX(0)';
      if (glowEl) glowEl.style.opacity = isPlaying && effectiveMotion !== 'off' ? '0.45' : '0';
      return;
    }

    let rafId = 0;
    let smooth = 0;
    const timeBuf = analyser ? new Uint8Array(analyser.fftSize) : null;

    const tick = () => {
      const { left, right } = readRealStereoLevels(audioLabController, analyser, timeBuf);
      const level = (left + right) * 0.5;
      smooth += (level - smooth) * (level > smooth ? 0.35 : 0.14);
      if (meterEl) {
        meterEl.style.transform = `scaleX(${Math.max(0.02, Math.min(1, smooth)).toFixed(3)})`;
      }
      if (glowEl) {
        glowEl.style.opacity = (0.35 + smooth * 0.5).toFixed(3);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [contextMode, isPlaying, hasRealAudio, effectiveMotion, tabHidden, inView, analyser, audioLabController]);

  // Dedicated Contextual Scenes: Sapira Broadcast (Podcast) & Sapira Folio (Audiobook)
  if (contextMode === 'podcast') {
    const animateGlow = isPlaying && effectiveMotion !== 'off' && !tabHidden;
    return (
      <div
        ref={containerRef}
        className={`resonance-viewport stories-artwork-viewport is-broadcast ${animateGlow ? 'is-playing' : ''}`}
        data-interface={interfaceMode}
        onClick={onTogglePlay}
        role="button"
        tabIndex={0}
        aria-label="Sapira Broadcast"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTogglePlay();
          }
        }}
      >
        <div ref={broadcastGlowRef} className="stories-broadcast-halo" aria-hidden="true" />
        <div className="stories-broadcast-mic-wrap" aria-hidden="true">
          <img
            className="stories-artwork-img"
            src="./stories-assets/sapira-broadcast.webp"
            alt="Sapira Broadcast"
            draggable={false}
            decoding="async"
          />
          <div className={`stories-broadcast-grille-glow ${isPlaying ? 'is-on' : ''}`} />
          <div className={`stories-broadcast-onair ${isPlaying ? 'is-on' : ''}`}>
            <span className="stories-onair-dot" />
            <span>ON AIR</span>
          </div>
        </div>
        {hasRealAudio && (
          <div className="stories-broadcast-meter" aria-hidden="true">
            <div ref={broadcastMeterRef} className="stories-broadcast-meter-fill" />
          </div>
        )}
      </div>
    );
  }

  if (contextMode === 'audiobook') {
    const animateGlow = isPlaying && effectiveMotion !== 'off' && !tabHidden;
    return (
      <div
        ref={containerRef}
        className={`resonance-viewport stories-artwork-viewport is-folio ${animateGlow ? 'is-playing' : ''}`}
        data-interface={interfaceMode}
        onClick={onTogglePlay}
        role="button"
        tabIndex={0}
        aria-label="Sapira Folio"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTogglePlay();
          }
        }}
      >
        <div className="stories-folio-halo" aria-hidden="true" />
        <img
          key={chapterKey || 'folio-static'}
          className={`stories-artwork-img ${effectiveMotion !== 'off' ? 'stories-folio-chapter-fade' : ''}`}
          src="./stories-assets/sapira-folio.webp"
          alt="Sapira Folio"
          draggable={false}
          decoding="async"
        />
      </div>
    );
  }

  if (sceneId === 'cover' && coverUrl) {
    return (
      <div ref={containerRef} className="resonance-viewport" onClick={onTogglePlay} role="button" tabIndex={0}>
        <img className="resonance-embedded-cover" src={coverUrl} alt="" />
      </div>
    );
  }

  // ── Masterwork Sapira Signature Horological Medallion ──
  if (sceneId === 'signature') {
    return (
      <div ref={containerRef} className="resonance-viewport">
        <SapiraSignatureStage
          interfaceMode={interfaceMode}
          isPlaying={isPlaying}
          motionLevel={effectiveMotion}
          inView={inView}
          tabHidden={tabHidden}
          analyser={analyser}
          audioLabController={audioLabController}
          onTogglePlay={onTogglePlay}
        />
      </div>
    );
  }

  // ── Masterwork Aurora Synth 2-Octave CNC Synthesizer ──
  if (sceneId === 'aurora-synth') {
    return (
      <div ref={containerRef} className="resonance-viewport">
        <AuroraSynthStage
          interfaceMode={interfaceMode}
          isPlaying={isPlaying}
          motionLevel={effectiveMotion}
          inView={inView}
          tabHidden={tabHidden}
          analyser={analyser}
          audioLabController={audioLabController}
          onTogglePlay={onTogglePlay}
        />
      </div>
    );
  }

  // ── Masterwork Vinyl Atelier Turntable (dedicated physics + anisotropic optics) ──
  if (sceneId === 'vinyl') {
    return (
      <div ref={containerRef} className="resonance-viewport">
        <VinylAtelierStage
          interfaceMode={interfaceMode}
          isPlaying={isPlaying}
          progressRatio={progressRatio}
          motionLevel={effectiveMotion}
          inView={inView}
          tabHidden={tabHidden}
          analyser={analyser}
          audioLabController={audioLabController}
          onTogglePlay={onTogglePlay}
        />
      </div>
    );
  }

  // ── Render Fix v1.1 scenes (Resonance, Master Reel, Spectral Core) ──
  if (isFixScene) {
    const layers = FIX_V11_LAYOUTS[sceneId];
    return (
      <div
        ref={containerRef}
        className="resonance-viewport"
        onClick={onTogglePlay}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTogglePlay();
          }
        }}
      >
        <div
          className="sapira-artwork-fix"
          data-scene={sceneId}
          data-theme={interfaceMode}
          data-playing={String(canAnimate)}
          data-reduced={String(effectiveMotion === 'off')}
          data-motion={effectiveMotion}
          aria-hidden="true"
        >
          {layers.map((item, idx) => {
            const isNeedle = item.id === 'needle-left' || item.id === 'needle-right';
            const isBand = item.cls === 'band';
            const initialRotate = isNeedle ? '-8deg' : `${item.angle ?? 0}deg`;
            return (
              <div
                key={item.id ?? `${item.file}-${idx}`}
                ref={(el) => {
                  if (!item.id) return;
                  if (el) fixNodesRef.current.set(item.id, el);
                  else fixNodesRef.current.delete(item.id);
                }}
                className={item.cls ? `sapira-layer ${item.cls}` : 'sapira-layer'}
                style={{
                  left: `${item.x / 8}%`,
                  top: `${item.y / 6}%`,
                  width: `${item.w / 8}%`,
                  height: `${item.h / 6}%`,
                  transformOrigin: item.origin
                    ? `${item.origin[0] * 100}% ${item.origin[1] * 100}%`
                    : '50% 50%',
                  rotate: initialRotate,
                  scale: isBand ? '1 0.48' : undefined,
                  clipPath: item.clip ?? 'none',
                }}
              >
                <img
                  src={`${FIX_V11_ASSET_ROOT}/${item.file}.webp`}
                  alt=""
                  draggable={false}
                  decoding="async"
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (!preservedComposition) return null;

  // ── Render preserved scenes (Sapira Signature, Analog VU, Studio Master) ──
  return (
    <div
      ref={containerRef}
      className="resonance-viewport"
      onClick={onTogglePlay}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTogglePlay();
        }
      }}
    >
      <div
        className="resonance-canvas-root"
        style={{
          transform: `translateY(${preservedComposition.offsetYPct}%) scale(${preservedComposition.stageScale})`,
        }}
      >
        {preservedComposition.layers.map((layer) => {
          const isAnimated = layer.role !== 'static';
          const opacity = interfaceMode === 'pure' ? layer.opacityPure : layer.opacityClassic;
          return (
            <img
              key={layer.key}
              ref={attachPreservedRef(layer)}
              className={[
                'resonance-layer',
                isAnimated ? 'resonance-layer-anim' : '',
                layer.tintWithTheme ? 'resonance-theme-aura' : '',
                layer.extraClass ?? '',
              ]
                .filter(Boolean)
                .join(' ')}
              src={layer.src}
              alt=""
              style={{
                left: `${layer.leftPct}%`,
                top: `${layer.topPct}%`,
                width: `${layer.widthPct}%`,
                height: `${layer.heightPct}%`,
                zIndex: layer.zIndex,
                opacity,
                objectFit: layer.objectFit ?? 'contain',
                transformOrigin:
                  layer.originX && layer.originY ? `${layer.originX} ${layer.originY}` : undefined,
                transform: layer.restTransform,
              }}
            />
          );
        })}

        {sceneId === 'studio-master' && trackLabel && (
          <div className="resonance-cassette-label">{trackLabel}</div>
        )}
      </div>
    </div>
  );
});
