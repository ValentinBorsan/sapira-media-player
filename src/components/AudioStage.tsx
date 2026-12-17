import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AudioMetadata, MediaTrack } from '../types/media';
import { formatFileSize, formatTime } from '../utils/format';
import {
  buildGenerativeCover,
  GENERATIVE_STYLES,
  type GenerativeCoverStyle,
  getGenerativeStyleLabel,
} from '../utils/generativeCover';
import { SAPIRA_THEMES, STRINGS, type SapiraLanguage, type SapiraTheme } from '../utils/i18n';
import { PrismLogo } from './PrismLogo';

import { paintStageArtwork, type StageArtwork } from '../utils/stageArtwork';
import { paintAnalogVuStage } from '../plugins/analogVuPlugin';
import { paintSpectrumRackStage } from '../plugins/spectrumRackPlugin';
import { paintMasteringMeterStage } from '../plugins/masteringMeterPlugin';
import { paintHoloCoreStage } from '../plugins/holoCorePlugin';
import { paintOwlArtStage } from '../plugins/owlArtPlugin';

export type StageDeckMode = 'prism' | 'vinyl' | 'cassette' | 'reel' | 'cd' | 'aurora'
  | StageArtwork | 'analog-vu' | 'spectrum-rack' | 'mastering-meter' | 'holocore' | 'owl' | 'cover';

const DECK_MODES: StageDeckMode[] = [
  'prism', 'vinyl', 'cassette', 'reel', 'cd', 'aurora', 'rock', 'funk', 'dance', 'glass', 'analog-vu', 'spectrum-rack', 'mastering-meter', 'holocore', 'owl', 'cover',
];
const DECK_STORAGE_KEY = 'sapira.desktop.stageDeck';
const RPM_STORAGE_KEY = 'sapira.desktop.vinylRpm';
const GEN_COVER_STORAGE_KEY = 'sapira.desktop.genCover';

interface AudioStageProps {
  track: MediaTrack;
  metadata: AudioMetadata;
  isPlaying: boolean;
  lyricsOpen?: boolean;
  analyser: AnalyserNode | null;
  theme: SapiraTheme;
  language: SapiraLanguage;
  showTelemetry: boolean;
  showVisualizer: boolean;
  analogVuEnabled?: boolean;
  spectrumRackEnabled?: boolean;
  masteringMeterEnabled?: boolean;
  holoCoreEnabled?: boolean;
  owlArtEnabled?: boolean;
  mediaRef?: React.RefObject<HTMLMediaElement | null>;
  transcodeOffset?: number;
  duration?: number;
  playbackRate?: number;
  volume?: number;
  muted?: boolean;
  onTogglePlay: () => void;
  onSeek?: (seconds: number) => void;
  onOpenStream?: () => void;
  onOpenAudioLab?: () => void;
  onCoverChange?: (coverUrl: string | null) => void;
}

interface AuroraMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
}

interface SonicRipple {
  id: number;
  x: number;
  y: number;
}

function seedFromString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) % 997 || 1;
}

export const AudioStage = memo(function AudioStage({
  track,
  metadata,
  isPlaying,
  lyricsOpen = false,
  analyser,
  theme,
  language,
  showTelemetry,
  showVisualizer,
  analogVuEnabled = true,
  spectrumRackEnabled = false,
  masteringMeterEnabled = false,
  holoCoreEnabled = false,
  owlArtEnabled = false,
  mediaRef,
  transcodeOffset = 0,
  duration = 0,
  playbackRate = 1,
  volume = 1,
  muted = false,
  onTogglePlay,
  onSeek,
  onOpenStream,
  onOpenAudioLab,
  onCoverChange,
}: AudioStageProps) {
  const [ambientFocus, setAmbientFocus] = useState(false);
  const [activeDeck, setActiveDeck] = useState<StageDeckMode>(() => {
    try {
      const saved = localStorage.getItem(DECK_STORAGE_KEY) as StageDeckMode | null;
      if (saved && DECK_MODES.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'prism';
  });

  const [vinylRpm, setVinylRpm] = useState<33 | 45>(() => {
    try {
      return localStorage.getItem(RPM_STORAGE_KEY) === '45' ? 45 : 33;
    } catch {
      return 33;
    }
  });

  const [genStyle, setGenStyle] = useState<GenerativeCoverStyle>(() => {
    try {
      const saved = localStorage.getItem(GEN_COVER_STORAGE_KEY) as GenerativeCoverStyle | null;
      if (saved && GENERATIVE_STYLES.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'off';
  });

  const [switchingDeck, setSwitchingDeck] = useState(false);
  const [ripples, setRipples] = useState<SonicRipple[]>([]);
  const [scrubHud, setScrubHud] = useState<{ targetSec: number; deltaSec: number } | null>(null);

  // Refs for live playback values inside 60fps loop without re-subscribing
  const isLive = Boolean(track.isRemote) && !track.remoteSource;
  const isJamendo = track.remoteSource === 'jamendo';
  const isPodcast = track.remoteSource === 'podcast';
  const isOpenverse = track.remoteSource === 'openverse';
  const livePropsRef = useRef({
    mediaRef,
    transcodeOffset,
    duration,
    playbackRate,
    volume,
    muted,
    isRemote: isLive,
    seed: seedFromString(track.path || track.name),
  });
  livePropsRef.current = {
    mediaRef,
    transcodeOffset,
    duration,
    playbackRate,
    volume,
    muted,
    isRemote: isLive,
    seed: seedFromString(track.path || track.name),
  };

  // DOM refs
  const stageRef = useRef<HTMLElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const artWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const artworkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const auroraCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coreRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const tonearmRef = useRef<SVGSVGElement | null>(null);
  const cdLensRef = useRef<HTMLSpanElement | null>(null);

  // Cassette DOM refs
  const cassettePackLRef = useRef<HTMLSpanElement | null>(null);
  const cassettePackRRef = useRef<HTMLSpanElement | null>(null);
  const cassetteHubLRef = useRef<HTMLDivElement | null>(null);
  const cassetteHubRRef = useRef<HTMLDivElement | null>(null);
  const cassetteScaleFillRef = useRef<HTMLSpanElement | null>(null);
  const cassetteVuRef = useRef<HTMLDivElement | null>(null);
  const cassetteHeadRef = useRef<HTMLDivElement | null>(null);

  // Reel DOM refs
  const reelPackLRef = useRef<HTMLSpanElement | null>(null);
  const reelPackRRef = useRef<HTMLSpanElement | null>(null);
  const reelFlangeLRef = useRef<HTMLDivElement | null>(null);
  const reelFlangeRRef = useRef<HTMLDivElement | null>(null);
  const reelTensionLRef = useRef<SVGGElement | null>(null);
  const reelTensionRRef = useRef<SVGGElement | null>(null);
  const vuNeedleLRef = useRef<HTMLSpanElement | null>(null);
  const vuNeedleRRef = useRef<HTMLSpanElement | null>(null);
  const vuPeakLedRef = useRef<HTMLSpanElement | null>(null);

  // Persistent physics state across deck toggles
  const physicsStateRef = useRef({
    platterAngle: 0,
    platterVel: 0,
    hubAngleL: 0,
    hubAngleR: 0,
    vuLeftDeg: -40,
    vuRightDeg: -40,
    auroraPhase: 0,
    motes: [] as AuroraMote[],
    synthLevels: new Float32Array(128),
    tiltX: 0,
    tiltY: 0,
    targetTiltX: 0,
    targetTiltY: 0,
    glareX: 50,
    glareY: 35,
    isScrubbing: false,
    suppressNextClick: false,
  });

  const selectDeck = useCallback(
    (next: StageDeckMode) => {
      if (next === activeDeck) {
        if (next === 'vinyl') {
          setVinylRpm((prev) => {
            const updated = prev === 45 ? 33 : 45;
            try {
              localStorage.setItem(RPM_STORAGE_KEY, String(updated));
            } catch {
              // ignore
            }
            return updated;
          });
        }
        return;
      }
      setActiveDeck(next);
      physicsStateRef.current.platterVel = 0;
      setSwitchingDeck(true);
      try {
        localStorage.setItem(DECK_STORAGE_KEY, next);
      } catch {
        // ignore
      }
    },
    [activeDeck]
  );

  useEffect(() => {
    if (!switchingDeck) return;
    const timer = window.setTimeout(() => setSwitchingDeck(false), 380);
    return () => window.clearTimeout(timer);
  }, [switchingDeck]);

  // Keyboard shortcut G cycles through the artwork selector.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('.modal-backdrop, dialog'))
      ) {
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        const idx = DECK_MODES.indexOf(activeDeck);
        selectDeck(DECK_MODES[(idx + 1) % DECK_MODES.length]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDeck, selectDeck]);

  // Update sliding spring indicator pill in dock
  const updateDockPill = useCallback(() => {
    const dock = dockRef.current;
    const pill = pillRef.current;
    if (!dock || !pill) return;
    const activeBtn = dock.querySelector<HTMLButtonElement>(
      `button[data-deck="${activeDeck}"]`
    );
    if (!activeBtn) return;
    pill.style.setProperty('--pill-x', `${activeBtn.offsetLeft}px`);
    pill.style.setProperty('--pill-w', `${activeBtn.offsetWidth}px`);
    if (activeBtn.offsetLeft < dock.scrollLeft) {
      dock.scrollLeft = activeBtn.offsetLeft - 4;
    } else if (activeBtn.offsetLeft + activeBtn.offsetWidth > dock.scrollLeft + dock.clientWidth) {
      dock.scrollLeft = activeBtn.offsetLeft + activeBtn.offsetWidth - dock.clientWidth + 4;
    }
  }, [activeDeck]);

  useEffect(() => {
    updateDockPill();
    const dock = dockRef.current;
    if (!dock || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => updateDockPill());
    ro.observe(dock);
    return () => ro.disconnect();
  }, [updateDockPill, language]);

  const displayTitle = metadata.title || track.name;
  const sourceCover = track.remoteCoverUrl || metadata.coverDataUrl;
  const [unavailableCover, setUnavailableCover] = useState<string>();
  const originalCover = sourceCover !== unavailableCover ? sourceCover : undefined;
  const generatedCover = useMemo(() => {
    if (originalCover || genStyle === 'off') return null;
    return buildGenerativeCover(displayTitle, metadata.artist || '', genStyle, theme);
  }, [originalCover, metadata.artist, displayTitle, genStyle, theme]);

  const effectiveCoverUrl = originalCover || generatedCover || undefined;
  const hasCover = Boolean(effectiveCoverUrl);
  const animatedArtwork = activeDeck === 'rock' || activeDeck === 'funk' ||
    activeDeck === 'dance' || activeDeck === 'glass' ? activeDeck : null;
  const isAnalogVu = activeDeck === 'analog-vu' && analogVuEnabled;
  const isSpectrumRack = activeDeck === 'spectrum-rack' && spectrumRackEnabled;
  const isMasteringMeter = activeDeck === 'mastering-meter' && masteringMeterEnabled;
  const isHoloCore = activeDeck === 'holocore' && holoCoreEnabled;
  const isOwlArt = activeDeck === 'owl' && owlArtEnabled;
  const isArtworkDeck = Boolean(animatedArtwork) || isAnalogVu || isSpectrumRack || isMasteringMeter || isHoloCore || isOwlArt || activeDeck === 'cover';

  useEffect(() => {
    if (
      (!analogVuEnabled && activeDeck === 'analog-vu') ||
      (!spectrumRackEnabled && activeDeck === 'spectrum-rack') ||
      (!masteringMeterEnabled && activeDeck === 'mastering-meter') ||
      (!holoCoreEnabled && activeDeck === 'holocore') ||
      (!owlArtEnabled && activeDeck === 'owl')
    ) {
      setActiveDeck('prism');
    }
  }, [analogVuEnabled, spectrumRackEnabled, masteringMeterEnabled, holoCoreEnabled, owlArtEnabled, activeDeck]);
  const handleCoverError = () => setUnavailableCover(originalCover);

  const cycleGenCover = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setGenStyle((prev) => {
      const nextIdx = (GENERATIVE_STYLES.indexOf(prev) + 1) % GENERATIVE_STYLES.length;
      const next = GENERATIVE_STYLES[nextIdx];
      try {
        localStorage.setItem(GEN_COVER_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleVinylRpm = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setVinylRpm((prev) => {
      const next = prev === 45 ? 33 : 45;
      try {
        localStorage.setItem(RPM_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Unified 60fps Visualizer + Deck Physics + Aurora Engine
  useEffect(() => {
    const themeSpec = SAPIRA_THEMES.find((th) => th.id === theme) ?? SAPIRA_THEMES[0];
    const [c0, c1, c2] = themeSpec.colors;
    const [r1, g1, b1] = themeSpec.rgbPrimary;
    const [r2, g2, b2] = themeSpec.rgbSecondary;

    const showCircularViz =
      activeDeck === 'prism' || activeDeck === 'vinyl' || activeDeck === 'cd';
    const canvas = canvasRef.current;
    const ctx = showCircularViz && canvas ? canvas.getContext('2d') : null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 460;
    const bars = 120;
    const cx = size / 2;
    const cy = size / 2;
    const baseRadius = activeDeck === 'prism' ? 122 : 138;
    const ringRadius = activeDeck === 'prism' ? 108 : 128;

    let ringGrad: CanvasGradient | null = null;
    let conic: CanvasGradient | null = null;

    if (ctx && canvas) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ringGrad = ctx.createLinearGradient(cx - ringRadius, cy, cx + ringRadius, cy);
      ringGrad.addColorStop(0, c0);
      ringGrad.addColorStop(0.5, c1);
      ringGrad.addColorStop(1, c2);

      conic = ctx.createConicGradient(-Math.PI / 2, cx, cy);
      conic.addColorStop(0, c0);
      conic.addColorStop(0.25, c1);
      conic.addColorStop(0.5, c2);
      conic.addColorStop(0.75, c1);
      conic.addColorStop(1, c0);
    }

    const binLen = analyser ? analyser.frequencyBinCount : 128;
    const data = new Uint8Array(binLen);
    const smooth = new Float32Array(bars);
    const contourX = new Float32Array(bars);
    const contourY = new Float32Array(bars);
    const contourAmp = new Float32Array(bars);
    const cosTable = new Float32Array(bars);
    const sinTable = new Float32Array(bars);
    const mirrorTable = new Float32Array(bars);
    const binIdxTable = new Uint16Array(bars);

    for (let i = 0; i < bars; i++) {
      const ratio = i / bars;
      const angle = ratio * Math.PI * 2 - Math.PI / 2;
      const mirror = 1 - Math.abs(ratio * 2 - 1);
      cosTable[i] = Math.cos(angle);
      sinTable[i] = Math.sin(angle);
      mirrorTable[i] = mirror;
      binIdxTable[i] = Math.min(
        binLen - 1,
        Math.floor(Math.pow(mirror, 1.3) * binLen * 0.5)
      );
    }

    const tracePath = (c: CanvasRenderingContext2D) => {
      const lastIdx = bars - 1;
      c.moveTo((contourX[lastIdx] + contourX[0]) * 0.5, (contourY[lastIdx] + contourY[0]) * 0.5);
      for (let i = 0; i < bars; i++) {
        const next = i + 1 === bars ? 0 : i + 1;
        c.quadraticCurveTo(
          contourX[i],
          contourY[i],
          (contourX[i] + contourX[next]) * 0.5,
          (contourY[i] + contourY[next]) * 0.5
        );
      }
      c.closePath();
    };

    const fillBroadcastSpectrum = (out: Uint8Array, nowSec: number) => {
      const p = livePropsRef.current;
      const st = physicsStateRef.current;
      if (st.synthLevels.length !== out.length) {
        st.synthLevels = new Float32Array(out.length);
      }
      const vol = p.muted ? 0 : Math.min(1.15, p.volume);
      const seed = p.seed || 1;
      const bpm = 94 + (seed % 35);
      const beatPos = (nowSec * bpm) / 60 + (seed % 7) * 0.13;
      const beatPhase = beatPos % 1;
      const barBeat = Math.floor(beatPos) % 4;
      const kick = Math.exp(-beatPhase * 7.5);
      const snare = barBeat % 2 === 1 ? Math.exp(-beatPhase * 9) : 0;
      const hat = Math.exp(-((beatPos * 2) % 1) * 14);
      const section =
        0.72 + 0.16 * Math.sin(nowSec * 0.21 + seed) + 0.12 * Math.sin(nowSec * 0.08 + seed * 0.3);
      const n = out.length;
      const f1 = n * (0.08 + 0.04 * Math.sin(nowSec * 1.3 + seed * 0.7));
      const f2 = n * (0.22 + 0.09 * Math.sin(nowSec * 0.83 + seed * 1.1));
      const f3 = n * (0.48 + 0.14 * Math.sin(nowSec * 0.51 + seed * 0.5));

      for (let i = 0; i < n; i++) {
        const x = i / Math.max(1, n - 1);
        const tilt = Math.max(0, 1 - Math.pow(x, 0.58)) * 0.54 + 0.08;
        let v = tilt * section;
        if (x < 0.09) v += kick * (1 - x / 0.09) * 0.62;
        if (x >= 0.06 && x < 0.36) v += snare * 0.34 * Math.exp(-Math.abs(x - 0.16) / 0.1);
        if (x > 0.45) v += hat * 0.22 * (1 - x * 0.55);
        v += 0.24 * Math.exp(-((i - f1) ** 2) / Math.max(4, n * 0.12));
        v += 0.18 * Math.exp(-((i - f2) ** 2) / Math.max(8, n * 0.28));
        v += 0.12 * Math.exp(-((i - f3) ** 2) / Math.max(14, n * 0.6));
        v *= 0.88 + Math.random() * 0.2;
        v = Math.max(0, Math.min(1, v * vol));
        const prev = st.synthLevels[i];
        const next = v > prev ? prev + (v - prev) * 0.52 : prev + (v - prev) * 0.18;
        st.synthLevels[i] = next;
        out[i] = Math.round(next * 255);
      }
    };

    const drawAurora = (
      dt: number,
      bands: { sub: number; bass: number; lowMid: number; highMid: number; treble: number }
    ) => {
      const aCanvas = auroraCanvasRef.current;
      const stageEl = stageRef.current;
      if (!aCanvas || !stageEl) return;
      const aCtx = aCanvas.getContext('2d');
      if (!aCtx) return;

      const rect = stageEl.getBoundingClientRect();
      const aDpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(320, Math.round(rect.width * aDpr));
      const targetH = Math.max(220, Math.round(rect.height * aDpr));
      if (aCanvas.width !== targetW || aCanvas.height !== targetH) {
        aCanvas.width = targetW;
        aCanvas.height = targetH;
      }

      const st = physicsStateRef.current;
      const w = aCanvas.width;
      const h = aCanvas.height;
      const acx = w * 0.5;
      const acy = h * 0.44;
      const minDim = Math.min(w, h);

      st.auroraPhase += dt * (isPlaying ? 1 + bands.bass * 1.6 : 0.22);
      const phaseBase = st.auroraPhase;

      aCtx.clearRect(0, 0, w, h);

      const bgGrad = aCtx.createRadialGradient(acx, acy, minDim * 0.04, acx, acy, minDim * 0.62);
      bgGrad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${(0.22 + bands.bass * 0.26).toFixed(3)})`);
      bgGrad.addColorStop(
        0.48,
        `rgba(${r2}, ${g2}, ${b2}, ${(0.09 + bands.lowMid * 0.14).toFixed(3)})`
      );
      bgGrad.addColorStop(1, 'rgba(4, 5, 10, 0)');
      aCtx.fillStyle = bgGrad;
      aCtx.fillRect(0, 0, w, h);

      aCtx.save();
      aCtx.globalCompositeOperation = 'screen';
      for (let layer = 0; layer < 4; layer++) {
        const ph = phaseBase * (0.65 + layer * 0.22) + layer * 1.45;
        const amp = minDim * (0.06 + layer * 0.025 + bands.lowMid * 0.11 + bands.bass * 0.06);
        const yBase = acy + (layer - 1.5) * minDim * 0.055;
        const alpha = (0.14 + bands.highMid * 0.18) * (1 - layer * 0.14);

        const grad = aCtx.createLinearGradient(0, yBase - amp, w, yBase + amp);
        grad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, 0)`);
        grad.addColorStop(0.28, `rgba(${r1}, ${g1}, ${b1}, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.72, `rgba(${r2}, ${g2}, ${b2}, ${(alpha * 1.15).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${r2}, ${g2}, ${b2}, 0)`);

        aCtx.beginPath();
        const steps = 36;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = u * w;
          const env = Math.sin(u * Math.PI);
          const y =
            yBase +
            env *
              (Math.sin(u * 5.2 + ph) * amp * 0.68 + Math.cos(u * 9.4 - ph * 1.3) * amp * 0.32);
          if (i === 0) aCtx.moveTo(x, y);
          else aCtx.lineTo(x, y);
        }
        aCtx.strokeStyle = grad;
        aCtx.lineWidth = Math.max(2, minDim * (0.034 - layer * 0.005));
        aCtx.lineCap = 'round';
        aCtx.stroke();
      }

      const baseR = minDim * (0.16 + bands.bass * 0.05 + bands.sub * 0.025);
      const pts = 96;
      aCtx.beginPath();
      for (let i = 0; i <= pts; i++) {
        const ang = (i / pts) * Math.PI * 2;
        const deform =
          Math.sin(ang * 3 + phaseBase * 1.7) * minDim * (0.007 + bands.bass * 0.02) +
          Math.cos(ang * 5 - phaseBase * 2.3) * minDim * (0.004 + bands.lowMid * 0.014) +
          Math.sin(ang * 8 + phaseBase * 3.1) * minDim * (bands.treble * 0.01);
        const rr = baseR + deform;
        const px = acx + Math.cos(ang) * rr;
        const py = acy + Math.sin(ang) * rr;
        if (i === 0) aCtx.moveTo(px, py);
        else aCtx.lineTo(px, py);
      }
      aCtx.closePath();

      const orbGrad = aCtx.createRadialGradient(
        acx - baseR * 0.32,
        acy - baseR * 0.34,
        baseR * 0.05,
        acx,
        acy,
        baseR * 1.18
      );
      orbGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.72 + bands.treble * 0.24).toFixed(3)})`);
      orbGrad.addColorStop(0.34, `rgba(${r1}, ${g1}, ${b1}, 0.62)`);
      orbGrad.addColorStop(0.76, `rgba(${r2}, ${g2}, ${b2}, 0.26)`);
      orbGrad.addColorStop(1, `rgba(${r1}, ${g1}, ${b1}, 0.04)`);
      aCtx.fillStyle = orbGrad;
      aCtx.fill();
      aCtx.lineWidth = Math.max(1.4, minDim * 0.0035);
      aCtx.strokeStyle = `rgba(255, 255, 255, ${(0.34 + bands.bass * 0.42).toFixed(3)})`;
      aCtx.stroke();

      aCtx.beginPath();
      aCtx.ellipse(
        acx,
        acy,
        baseR * 1.42,
        baseR * 0.46,
        Math.sin(phaseBase * 0.45) * 0.32,
        0,
        Math.PI * 2
      );
      aCtx.strokeStyle = `rgba(${r1}, ${g1}, ${b1}, ${(0.18 + bands.highMid * 0.34).toFixed(3)})`;
      aCtx.lineWidth = Math.max(1, minDim * 0.0028);
      aCtx.stroke();

      if (isPlaying && bands.bass > 0.42 && st.motes.length < 34) {
        const a = Math.random() * Math.PI * 2;
        st.motes.push({
          x: acx + Math.cos(a) * baseR * 0.9,
          y: acy + Math.sin(a) * baseR * 0.9,
          vx: Math.cos(a) * minDim * (0.08 + bands.bass * 0.18),
          vy: Math.sin(a) * minDim * (0.08 + bands.bass * 0.18),
          life: 1,
          size: Math.max(1.5, minDim * (0.004 + Math.random() * 0.005)),
        });
      }
      for (let i = st.motes.length - 1; i >= 0; i--) {
        const m = st.motes[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.life -= dt * 0.95;
        if (m.life <= 0) {
          st.motes.splice(i, 1);
          continue;
        }
        aCtx.beginPath();
        aCtx.arc(m.x, m.y, m.size * m.life, 0, Math.PI * 2);
        aCtx.fillStyle = `rgba(255, 255, 255, ${(m.life * 0.75).toFixed(3)})`;
        aCtx.fill();
      }
      aCtx.restore();
    };

    const reducedArtworkMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let artworkBass = 0;
    const artworkBand = (lowHz: number, highHz: number) => {
      if (!analyser) return 0;
      const hzPerBin = analyser.context.sampleRate / analyser.fftSize;
      const start = Math.max(1, Math.floor(lowHz / hzPerBin));
      const end = Math.min(data.length - 1, Math.ceil(highHz / hzPerBin));
      let sum = 0;
      for (let bin = start; bin <= end; bin++) sum += data[bin];
      return end < start ? 0 : sum / ((end - start + 1) * 255);
    };
    let raf = 0;
    let lastFrameTime = 0;
    let paintedArtwork = false;
    let t = 0;
    let bass = 0;
    let prevBass = 0;
    let sweepP = 1.4;
    let sweepPower = 0;
    let shock = 0;

    const draw = (now: number) => {
      if (now - lastFrameTime < 15) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
      lastFrameTime = now;
      const nowSec = now / 1000;
      t += 0.02;

      const st = physicsStateRef.current;
      const lp = livePropsRef.current;

      if (artWrapRef.current) {
        artWrapRef.current.style.setProperty('--glare-x', `${st.glareX.toFixed(1)}%`);
        artWrapRef.current.style.setProperty('--glare-y', `${st.glareY.toFixed(1)}%`);
      }

      // Sample real FFT or Broadcast Spectrum Engine
      let hasSpectrum = false;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(data);
        hasSpectrum = true;
      } else if (isPlaying && !lp.muted && lp.volume > 0) {
        fillBroadcastSpectrum(data, nowSec);
        hasSpectrum = true;
      } else {
        data.fill(0);
      }

      const idxAt = (frac: number) =>
        Math.min(data.length - 1, Math.max(0, Math.round(frac * (data.length - 1))));
      const sub = hasSpectrum ? (data[idxAt(0.015)] + data[idxAt(0.03)]) / (2 * 255) : 0;
      const rawBass = hasSpectrum
        ? (data[idxAt(0.02)] + data[idxAt(0.04)] + data[idxAt(0.06)] + data[idxAt(0.08)]) /
          (4 * 255)
        : 0;
      const lowMid = hasSpectrum
        ? (data[idxAt(0.12)] + data[idxAt(0.18)] + data[idxAt(0.24)]) / (3 * 255)
        : 0;
      const highMid = hasSpectrum
        ? (data[idxAt(0.32)] + data[idxAt(0.44)] + data[idxAt(0.56)]) / (3 * 255)
        : 0;
      const treble = hasSpectrum
        ? (data[idxAt(0.68)] + data[idxAt(0.8)] + data[idxAt(0.92)]) / (3 * 255)
        : 0;

      bass += (rawBass - bass) * 0.18;
      const bands = { sub, bass: rawBass, lowMid, highMid, treble };
      const artworkCanvas = artworkCanvasRef.current;
      if ((animatedArtwork || isAnalogVu || isSpectrumRack || isMasteringMeter || isHoloCore || isOwlArt) && artworkCanvas && (!paintedArtwork || (isPlaying && !reducedArtworkMotion.matches))) {
        const moving = isPlaying && !reducedArtworkMotion.matches;
        const measured = moving && Boolean(analyser) && !lp.muted;
        const simulated = moving && !measured && hasSpectrum && !lp.muted && lp.volume > 0;
        const kickTarget = measured ? artworkBand(40, 145) : simulated ? Math.min(1, rawBass * 1.15) : 0;
        const midVal = measured ? artworkBand(145, 1800) : simulated ? Math.min(1, (lowMid + highMid) * 0.65) : 0;
        const trebleVal = measured ? artworkBand(1800, 9000) : simulated ? Math.min(1, treble * 1.1) : 0;
        artworkBass += (kickTarget - artworkBass) * 0.28;
        const mediaTime = lp.mediaRef?.current?.currentTime;
        const animTime =
          typeof mediaTime === 'number' && Number.isFinite(mediaTime) && mediaTime > 0 && !lp.isRemote
            ? mediaTime
            : nowSec;
        if (isAnalogVu) {
          paintAnalogVuStage(artworkCanvas, {
            time: animTime,
            moving,
            kick: measured || simulated ? artworkBass : 0,
            mid: midVal,
            treble: trebleVal,
            accent: themeSpec.swatch,
          });
        } else if (isSpectrumRack) {
          paintSpectrumRackStage(artworkCanvas, {
            time: animTime,
            moving,
            kick: measured || simulated ? artworkBass : 0,
            mid: midVal,
            treble: trebleVal,
            accent: themeSpec.swatch,
          });
        } else if (isMasteringMeter) {
          paintMasteringMeterStage(artworkCanvas, {
            time: animTime,
            moving,
            kick: measured || simulated ? artworkBass : 0,
            mid: midVal,
            treble: trebleVal,
            accent: themeSpec.swatch,
          });
        } else if (isHoloCore) {
          paintHoloCoreStage(artworkCanvas, {
            time: animTime,
            moving,
            kick: measured || simulated ? artworkBass : 0,
            mid: midVal,
            treble: trebleVal,
            accent: themeSpec.swatch,
          });
        } else if (isOwlArt) {
          paintOwlArtStage(artworkCanvas, {
            time: animTime,
            moving,
            kick: measured || simulated ? artworkBass : 0,
            mid: midVal,
            treble: trebleVal,
            accent: themeSpec.swatch,
            spectrum: hasSpectrum ? data : undefined,
          });
        } else if (animatedArtwork) {
          paintStageArtwork(artworkCanvas, animatedArtwork, {
            time: animTime,
            moving,
            kick: measured || simulated ? artworkBass : 0,
            mid: midVal,
            treble: trebleVal,
          });
        }
        paintedArtwork = true;
      }

      const beat = isPlaying && bass > 0.3 && bass - prevBass > 0.025;
      if (beat && sweepP >= 1) {
        sweepP = 0;
        sweepPower = Math.min(1, 0.55 + bass);
      }
      if (beat && shock < 0.5) shock = 1;
      shock *= 0.92;
      prevBass = bass;
      if (sweepP < 1.4) sweepP += isPlaying ? 0.014 + bass * 0.05 : 0.025;
      const beamWindow = sweepP < 1 ? Math.sin(Math.PI * Math.min(1, Math.max(0, sweepP))) : 0;

      if (glowRef.current) {
        const gs = 0.92 + (isPlaying ? bass * 0.18 : 0);
        glowRef.current.style.transform = `scale3d(${gs.toFixed(3)}, ${gs.toFixed(3)}, 1)`;
        glowRef.current.style.opacity = (isPlaying ? 0.52 + bass * 0.38 : 0.34).toFixed(3);
      }

      const liveCurrentTime = (lp.mediaRef?.current?.currentTime ?? 0) + lp.transcodeOffset;
      const prog =
        lp.isRemote || lp.duration <= 0
          ? 0.5
          : Math.min(1, Math.max(0, liveCurrentTime / lp.duration));
      const rate = lp.playbackRate || 1;

      let deckAnimating = false;

      if (activeDeck === 'prism') {
        if (coreRef.current) {
          coreRef.current.style.setProperty('--sweep-p', Math.min(1, sweepP).toFixed(3));
          coreRef.current.style.setProperty(
            '--sweep-o',
            Math.min(1, beamWindow * sweepPower).toFixed(3)
          );
          const s = isPlaying ? 1 + bass * 0.085 : 1;
          coreRef.current.style.transform = `scale3d(${s.toFixed(4)}, ${s.toFixed(4)}, 1)`;
        }
      } else if (activeDeck === 'vinyl') {
        const rpm = vinylRpm === 45 ? 45 : 100 / 3;
        const targetVel = isPlaying ? (rpm / 60) * 360 * rate : 0;
        st.platterVel += (targetVel - st.platterVel) * (isPlaying ? 0.14 : 0.048);
        if (!isPlaying && Math.abs(st.platterVel) < 0.35) st.platterVel = 0;
        if (!st.isScrubbing) {
          st.platterAngle = (st.platterAngle + st.platterVel * dt + 360) % 360;
        }
        if (coreRef.current) {
          const s = isPlaying ? 1 + bass * 0.025 : 1;
          coreRef.current.style.setProperty('--vinyl-deg', `${st.platterAngle.toFixed(2)}deg`);
          coreRef.current.style.transform = `scale(${s.toFixed(3)}) rotate(${st.platterAngle.toFixed(2)}deg)`;
        }
        if (tonearmRef.current) {
          const armDeg = isPlaying || st.isScrubbing ? 2 + prog * 14.5 : -18;
          tonearmRef.current.style.setProperty('--arm-deg', `${armDeg.toFixed(2)}deg`);
        }
        if (Math.abs(st.platterVel) > 0) deckAnimating = true;
      } else if (activeDeck === 'cd') {
        const baseDegPerSec = (2.1 - prog * 0.75) * 360 * rate;
        const targetVel = isPlaying ? baseDegPerSec : 0;
        st.platterVel += (targetVel - st.platterVel) * (isPlaying ? 0.1 : 0.04);
        if (!isPlaying && Math.abs(st.platterVel) < 0.5) st.platterVel = 0;
        if (!st.isScrubbing) {
          st.platterAngle = (st.platterAngle + st.platterVel * dt + 360) % 360;
        }
        if (coreRef.current) {
          const s = isPlaying ? 1 + bass * 0.022 : 1;
          coreRef.current.style.setProperty('--vinyl-deg', `${st.platterAngle.toFixed(2)}deg`);
          coreRef.current.style.transform = `scale(${s.toFixed(3)}) rotate(${st.platterAngle.toFixed(2)}deg)`;
        }
        if (cdLensRef.current) {
          cdLensRef.current.style.setProperty('--laser-pos', `${(prog * 100).toFixed(1)}%`);
          cdLensRef.current.style.setProperty(
            '--laser-glow',
            (isPlaying ? 0.55 + treble * 0.45 : 0.2).toFixed(2)
          );
        }
        if (Math.abs(st.platterVel) > 0) deckAnimating = true;
      } else if (activeDeck === 'cassette') {
        const minR = 0.44;
        const maxR = 1.0;
        const rLeft = Math.sqrt(maxR * maxR - prog * (maxR * maxR - minR * minR));
        const rRight = Math.sqrt(minR * minR + prog * (maxR * maxR - minR * minR));
        cassettePackLRef.current?.style.setProperty('--pack-scale', rLeft.toFixed(3));
        cassettePackRRef.current?.style.setProperty('--pack-scale', rRight.toFixed(3));
        if (cassetteScaleFillRef.current) {
          cassetteScaleFillRef.current.style.width = `${(prog * 100).toFixed(1)}%`;
        }
        cassetteHeadRef.current?.classList.toggle('is-engaged', isPlaying);

        if (isPlaying) {
          const linearSpeed = 72 * rate;
          st.hubAngleL = (st.hubAngleL - (linearSpeed / rLeft) * dt + 360) % 360;
          st.hubAngleR = (st.hubAngleR - (linearSpeed / rRight) * dt + 360) % 360;
          cassetteHubLRef.current?.style.setProperty('--hub-deg', `${st.hubAngleL.toFixed(1)}deg`);
          cassetteHubRRef.current?.style.setProperty('--hub-deg', `${st.hubAngleR.toFixed(1)}deg`);
        }

        if (cassetteVuRef.current) {
          const leds = cassetteVuRef.current.children;
          const level = isPlaying ? Math.min(1, Math.max(rawBass * 1.1, lowMid * 0.95)) : 0;
          const litCount = Math.round(level * leds.length);
          for (let i = 0; i < leds.length; i++) {
            const el = leds[i] as HTMLElement;
            el.classList.toggle('is-on', i < litCount);
            el.classList.toggle('is-hot', i >= 5 && i < litCount);
          }
        }
      } else if (activeDeck === 'reel') {
        const minR = 0.42;
        const maxR = 0.96;
        const rLeft = Math.sqrt(maxR * maxR - prog * (maxR * maxR - minR * minR));
        const rRight = Math.sqrt(minR * minR + prog * (maxR * maxR - minR * minR));
        reelPackLRef.current?.style.setProperty('--pack-scale', rLeft.toFixed(3));
        reelPackRRef.current?.style.setProperty('--pack-scale', rRight.toFixed(3));

        if (isPlaying) {
          const linearSpeed = 92 * rate;
          st.hubAngleL = (st.hubAngleL - (linearSpeed / rLeft) * dt + 360) % 360;
          st.hubAngleR = (st.hubAngleR - (linearSpeed / rRight) * dt + 360) % 360;
          reelFlangeLRef.current?.style.setProperty('--reel-deg', `${st.hubAngleL.toFixed(1)}deg`);
          reelFlangeRRef.current?.style.setProperty('--reel-deg', `${st.hubAngleR.toFixed(1)}deg`);
        }

        const flexL = isPlaying ? -rawBass * 4.5 : 0;
        const flexR = isPlaying ? -lowMid * 4.0 : 0;
        reelTensionLRef.current?.setAttribute('transform', `translate(0 ${flexL.toFixed(2)})`);
        reelTensionRRef.current?.setAttribute('transform', `translate(0 ${flexR.toFixed(2)})`);

        const targetL = isPlaying
          ? -40 + Math.min(1, rawBass * 1.15 + lowMid * 0.35) * 76
          : -42;
        const targetR = isPlaying
          ? -40 + Math.min(1, lowMid * 0.65 + highMid * 0.78) * 76
          : -42;
        st.vuLeftDeg += (targetL - st.vuLeftDeg) * (targetL > st.vuLeftDeg ? 0.32 : 0.1);
        st.vuRightDeg += (targetR - st.vuRightDeg) * (targetR > st.vuRightDeg ? 0.32 : 0.1);

        vuNeedleLRef.current?.style.setProperty('--vu-deg', `${st.vuLeftDeg.toFixed(2)}deg`);
        vuNeedleRRef.current?.style.setProperty('--vu-deg', `${st.vuRightDeg.toFixed(2)}deg`);
        vuPeakLedRef.current?.classList.toggle(
          'is-hot',
          isPlaying && (st.vuLeftDeg > 20 || st.vuRightDeg > 20)
        );
        if (Math.abs(st.vuLeftDeg - -42) > 0.4 || Math.abs(st.vuRightDeg - -42) > 0.4) {
          deckAnimating = true;
        }
      } else if (activeDeck === 'aurora') {
        drawAurora(dt, bands);
        deckAnimating = true;
      }

      // Draw circular aura spectrum for Prism, Vinyl, and CD
      let maxSmooth = 0;
      if (ctx && ringGrad && conic) {
        ctx.clearRect(0, 0, size, size);

        if (showVisualizer) {
          ctx.save();
          ctx.strokeStyle = ringGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
          ctx.globalAlpha = isPlaying ? 0.14 + bass * 0.22 : 0.08;
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.globalAlpha = isPlaying ? 0.46 + bass * 0.44 : 0.26;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();

          for (let i = 0; i < bars; i++) {
            const target = hasSpectrum ? (data[binIdxTable[i]] || 0) / 255 : 0.04;
            const nextVal = smooth[i] + (target - smooth[i]) * 0.28;
            smooth[i] = nextVal;
            if (nextVal > maxSmooth) maxSmooth = nextVal;
          }

          const ampReach = activeDeck === 'prism' ? 46 : 34;
          for (let i = 0; i < bars; i++) {
            const prev = smooth[i === 0 ? bars - 1 : i - 1];
            const next = smooth[i + 1 === bars ? 0 : i + 1];
            const amp = Math.min(1.0, Math.pow((prev + 2 * smooth[i] + next) * 0.25, 0.88) * 1.16);
            const r = baseRadius + 2 + amp * ampReach;
            contourAmp[i] = amp;
            contourX[i] = cx + cosTable[i] * r;
            contourY[i] = cy + sinTable[i] * r;
          }

          if (shock > 0.03) {
            ctx.save();
            ctx.strokeStyle = conic;
            ctx.globalAlpha = shock * 0.42;
            ctx.lineWidth = 1.2 + shock * 1.6;
            ctx.beginPath();
            ctx.arc(cx, cy, ringRadius + (1 - shock) * 78, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          ctx.save();
          ctx.globalAlpha = isPlaying ? 0.15 + bass * 0.32 : 0.06;
          ctx.fillStyle = conic;
          ctx.beginPath();
          tracePath(ctx);
          ctx.arc(cx, cy, baseRadius - 2, 0, Math.PI * 2, true);
          ctx.fill('evenodd');
          ctx.restore();

          ctx.save();
          ctx.strokeStyle = conic;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          tracePath(ctx);
          ctx.globalAlpha = isPlaying ? 0.18 + bass * 0.24 : 0.08;
          ctx.lineWidth = 6.5;
          ctx.stroke();
          ctx.globalAlpha = isPlaying ? 0.62 + bass * 0.36 : 0.24;
          ctx.lineWidth = 1.85;
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = c2;
          ctx.globalAlpha = isPlaying ? 0.18 + bass * 0.22 : 0.08;
          ctx.beginPath();
          for (let i = 0; i < bars; i += 2) {
            const amp = contourAmp[i];
            const drift = amp * 14 + 2.5 * Math.sin(t * 1.6 + i * 0.7);
            const px = contourX[i] + cosTable[i] * drift;
            const py = contourY[i] + sinTable[i] * drift;
            const outerR = (0.85 + amp * 2.2) * 2.0;
            ctx.moveTo(px + outerR, py);
            ctx.arc(px, py, outerR, 0, Math.PI * 2);
          }
          ctx.fill();

          ctx.fillStyle = c1;
          ctx.globalAlpha = isPlaying ? 0.52 + bass * 0.4 : 0.2;
          ctx.beginPath();
          for (let i = 0; i < bars; i += 2) {
            const amp = contourAmp[i];
            const drift = amp * 14 + 2.5 * Math.sin(t * 1.6 + i * 0.7);
            const px = contourX[i] + cosTable[i] * drift;
            const py = contourY[i] + sinTable[i] * drift;
            const innerR = 0.85 + amp * 2.2;
            ctx.moveTo(px + innerR, py);
            ctx.arc(px, py, innerR, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.restore();
        }
      }

      if (
        isPlaying ||
        deckAnimating ||
        bass > 0.004 ||
        maxSmooth > 0.045 ||
        shock > 0.03 ||
        sweepP < 1.35
      ) {
        raf = requestAnimationFrame(draw);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [analyser, isPlaying, showVisualizer, theme, activeDeck, vinylRpm, animatedArtwork]);

  // Specular glare & Platter/Tape Drag Scrubbing (no 3D parallax tilt)
  const handleArtMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = artWrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    physicsStateRef.current.glareX = Math.max(5, Math.min(95, nx * 100));
    physicsStateRef.current.glareY = Math.max(5, Math.min(95, ny * 100));
  }, []);

  const handleArtMouseLeave = useCallback(() => {
    physicsStateRef.current.glareX = 50;
    physicsStateRef.current.glareY = 35;
  }, []);

  const handleArtPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || !onSeek) return;
      if ((e.target as HTMLElement).closest('button, .vinyl-tonearm')) return;
      const lp = livePropsRef.current;
      if (lp.isRemote || lp.duration <= 0) return;
      if (activeDeck === 'prism' || activeDeck === 'aurora' || isArtworkDeck) return;

      const startX = e.clientX;
      const startTime = (lp.mediaRef?.current?.currentTime ?? 0) + lp.transcodeOffset;
      const startAngle = physicsStateRef.current.platterAngle;
      let moved = false;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        if (!moved && Math.abs(dx) < 6) return;
        moved = true;
        physicsStateRef.current.isScrubbing = true;
        physicsStateRef.current.suppressNextClick = true;

        const deltaSec = Math.round((dx / 260) * Math.min(120, Math.max(30, lp.duration * 0.35)));
        const targetSec = Math.max(0, Math.min(lp.duration, startTime + deltaSec));
        setScrubHud({ targetSec, deltaSec: Math.round(targetSec - startTime) });

        if ((activeDeck === 'vinyl' || activeDeck === 'cd') && coreRef.current) {
          const nextDeg = (startAngle + dx * 0.9 + 3600) % 360;
          physicsStateRef.current.platterAngle = nextDeg;
          coreRef.current.style.setProperty('--vinyl-deg', `${nextDeg.toFixed(2)}deg`);
          coreRef.current.style.transform = `rotate(${nextDeg.toFixed(2)}deg)`;
        }
        onSeek(targetSec);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        physicsStateRef.current.isScrubbing = false;
        setScrubHud(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [activeDeck, isArtworkDeck, onSeek]
  );

  const handleStageClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('.desktop-stage-top-bar')) return;
      if (physicsStateRef.current.suppressNextClick) {
        physicsStateRef.current.suppressNextClick = false;
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const id = Date.now() + Math.random();
      setRipples((prev) => [
        ...prev.slice(-3),
        { id, x: e.clientX - rect.left, y: e.clientY - rect.top },
      ]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 700);
      onTogglePlay();
    },
    [onTogglePlay]
  );

  useEffect(() => {
    onCoverChange?.(effectiveCoverUrl || null);
  }, [effectiveCoverUrl, onCoverChange]);

  const tStr = STRINGS[language];
  const showCircularStage =
    activeDeck === 'prism' || activeDeck === 'vinyl' || activeDeck === 'cd';
  const reelIps = playbackRate > 1.06 ? '30 IPS' : playbackRate < 0.94 ? '7.5 IPS' : '15 IPS';

  return (
    <section
      ref={stageRef}
      className={`audio-stage deck-mode-${activeDeck} ${lyricsOpen ? 'lyrics-open' : ''} ${ambientFocus ? 'ambient-focus' : ''}`}
      onClick={handleStageClick}
    >
      {hasCover && activeDeck !== 'aurora' && (
        <div
          className="audio-cover-aura"
          style={{ backgroundImage: `url(${effectiveCoverUrl})` }}
        />
      )}

      {activeDeck === 'aurora' && (
        <canvas ref={auroraCanvasRef} className="desktop-aurora-canvas" aria-hidden="true" />
      )}

      {showTelemetry && <div className="hud-grid-bg" />}
      {activeDeck !== 'aurora' && <div ref={glowRef} className="audio-ambient-glow" />}

      {/* Sonic click ripples */}
      <div className="stage-ripple-layer" aria-hidden="true">
        {ripples.map((r) => (
          <span key={r.id} className="sonic-ripple" style={{ left: r.x, top: r.y }} />
        ))}
      </div>

      {/* Floating Top Artwork Switcher Dock */}
      <div className="desktop-stage-top-bar" onClick={(e) => e.stopPropagation()}>
        <div ref={dockRef} className="stage-art-dock" role="toolbar" aria-label="Stage artwork">
          <span ref={pillRef} className="stage-dock-pill" aria-hidden="true" />
          <button
            type="button"
            data-deck="prism"
            className={`stage-art-tab ${activeDeck === 'prism' ? 'is-active' : ''}`}
            aria-pressed={activeDeck === 'prism'}
            title={`${tStr.deckPrism} (G)`}
            onClick={() => selectDeck('prism')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <polygon points="12 3 21 19 3 19" />
              <line x1="12" y1="3" x2="12" y2="19" opacity="0.55" />
            </svg>
            <span>{tStr.deckPrism}</span>
          </button>
          <button
            type="button"
            data-deck="vinyl"
            className={`stage-art-tab ${activeDeck === 'vinyl' ? 'is-active' : ''}`}
            aria-pressed={activeDeck === 'vinyl'}
            title={`${tStr.deckVinyl} (G)`}
            onClick={() => selectDeck('vinyl')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span>{tStr.deckVinyl}</span>
          </button>
          <button
            type="button"
            data-deck="cassette"
            className={`stage-art-tab ${activeDeck === 'cassette' ? 'is-active' : ''}`}
            aria-pressed={activeDeck === 'cassette'}
            title={`${tStr.deckCassette} (G)`}
            onClick={() => selectDeck('cassette')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
              <circle cx="8.5" cy="11.5" r="2" />
              <circle cx="15.5" cy="11.5" r="2" />
              <path d="M7 19l1.8-2.5h6.4L17 19" />
            </svg>
            <span>{tStr.deckCassette}</span>
          </button>
          <button
            type="button"
            data-deck="reel"
            className={`stage-art-tab ${activeDeck === 'reel' ? 'is-active' : ''}`}
            aria-pressed={activeDeck === 'reel'}
            title={`${tStr.deckReel} (G)`}
            onClick={() => selectDeck('reel')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="7" cy="9.5" r="4.5" />
              <circle cx="17" cy="9.5" r="4.5" />
              <path d="M5 14l4.2 5h5.6L19 14" />
            </svg>
            <span>{tStr.deckReel}</span>
          </button>
          <button
            type="button"
            data-deck="cd"
            className={`stage-art-tab ${activeDeck === 'cd' ? 'is-active' : ''}`}
            aria-pressed={activeDeck === 'cd'}
            title={`${tStr.deckCd} (G)`}
            onClick={() => selectDeck('cd')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="2.2" />
              <path d="M7.5 7.5l2.5 2.5M14 14l2.5 2.5" opacity="0.7" />
            </svg>
            <span>{tStr.deckCd}</span>
          </button>
          <button
            type="button"
            data-deck="aurora"
            className={`stage-art-tab ${activeDeck === 'aurora' ? 'is-active' : ''}`}
            aria-pressed={activeDeck === 'aurora'}
            title={`${tStr.deckAurora} (G)`}
            onClick={() => selectDeck('aurora')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M3 12c3-5 6-5 9 0s6 5 9 0" />
              <path d="M3 16c3-4 6 4 9 0s6-4 9 0" opacity="0.6" />
            </svg>
            <span>{tStr.deckAurora}</span>
          </button>
          <span className="stage-art-divider" aria-hidden="true" />
          {([
            ['rock', 'Rock'],
            ['funk', 'Funk'],
            ['dance', 'Dance'],
            ['glass', 'Liquid Glass'],
          ] as const).map(([deck, label]) => (
            <button
              key={deck}
              type="button"
              data-deck={deck}
              className={`stage-art-tab ${activeDeck === deck ? 'is-active' : ''}`}
              aria-pressed={activeDeck === deck}
              title={`${label} (G)`}
              onClick={() => selectDeck(deck)}
            >
              <span>{label}</span>
            </button>
          ))}
          {(analogVuEnabled || spectrumRackEnabled || masteringMeterEnabled || holoCoreEnabled || owlArtEnabled) && (
            <>
              <span className="stage-art-divider" aria-hidden="true" />
              {([
                ...(analogVuEnabled ? ([['analog-vu', 'Analog VU']] as const) : []),
                ...(spectrumRackEnabled ? ([['spectrum-rack', 'Spectrum Rack']] as const) : []),
                ...(masteringMeterEnabled ? ([['mastering-meter', 'Mastering Suite']] as const) : []),
                ...(holoCoreEnabled ? ([['holocore', 'HoloCore 2099']] as const) : []),
                ...(owlArtEnabled ? ([['owl', 'Sapphire Owl']] as const) : []),
              ] as const).map(([deck, label]) => (
                <button
                  key={deck}
                  type="button"
                  data-deck={deck}
                  className={`stage-art-tab is-plugin-tab ${activeDeck === deck ? 'is-active' : ''}`}
                  aria-pressed={activeDeck === deck}
                  title={`${label} (G)`}
                  onClick={() => selectDeck(deck)}
                >
                  <span className="stage-plugin-dot" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </>
          )}
          <span className="stage-art-divider" aria-hidden="true" />
          <button
            type="button"
            data-deck="cover"
            className={`stage-art-tab ${activeDeck === 'cover' ? 'is-active' : ''}`}
            aria-pressed={activeDeck === 'cover'}
            title={`${language === 'ro' ? 'Copertă' : language === 'it' ? 'Copertina' : 'Cover'} (G)`}
            onClick={() => selectDeck('cover')}
          >
            <span>{language === 'ro' ? 'Copertă' : language === 'it' ? 'Copertina' : 'Cover'}</span>
          </button>
        </div>

        <div className="stage-sub-actions">
          {activeDeck === 'vinyl' && (
            <button
              type="button"
              className="stage-sub-pill"
              onClick={toggleVinylRpm}
              title="Switch 33⅓ / 45 RPM"
            >
              <span>{vinylRpm === 45 ? '45 RPM' : '33⅓ RPM'}</span>
            </button>
          )}
          {!originalCover && (
            <button
              type="button"
              className={`stage-sub-pill ${genStyle !== 'off' ? 'is-active' : ''}`}
              onClick={cycleGenCover}
              title="Cycle generative cover art"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
              </svg>
              <span>{getGenerativeStyleLabel(genStyle, language)}</span>
            </button>
          )}
          <button
            type="button"
            className={`stage-sub-pill ${ambientFocus ? 'is-active' : ''}`}
            onClick={() => setAmbientFocus((v) => !v)}
            title={
              language === 'ro'
                ? 'Mod Ambient Deck centrat'
                : language === 'it'
                  ? 'Modalità Deck Ambiente'
                  : 'Ambient Deck Focus'
            }
          >
            <span>{ambientFocus ? 'Editorial' : 'Zen'}</span>
          </button>
        </div>
      </div>

      {showTelemetry && (
        <>
          <div className="hud-corners" aria-hidden="true">
            <span className="hud-corner tl" />
            <span className="hud-corner tr" />
            <span className="hud-corner bl" />
            <span className="hud-corner br" />
          </div>
          <span className="hud-telemetry top-left">
            {isPlaying ? tStr.signalActive : tStr.signalStandby}
          </span>
          <span className="hud-telemetry top-right">
            {isLive ? 'LIVE STREAM' : isJamendo ? 'JAMENDO · CC' : isOpenverse ? 'OPENVERSE · CC' : isPodcast ? 'PODCAST' : tStr.audioCore}
          </span>
        </>
      )}

      <div className="audio-hero-column">
        {activeDeck !== 'aurora' && (
          <div
            ref={artWrapRef}
            data-deck={activeDeck}
            className={[
              'desktop-deck-stage',
              activeDeck === 'vinyl' ? 'is-vinyl' : '',
              activeDeck === 'cd' ? 'is-cd' : '',
              switchingDeck ? 'is-switching-deck' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onMouseMove={handleArtMouseMove}
            onMouseLeave={handleArtMouseLeave}
            onPointerDown={handleArtPointerDown}
          >
            {isArtworkDeck && (
              <div
                key={activeDeck}
                className="desktop-artwork-frame"
                data-artwork={activeDeck}
              >
                {(animatedArtwork || isAnalogVu || isSpectrumRack || isMasteringMeter || isHoloCore || isOwlArt) ? (
                  <canvas ref={artworkCanvasRef} className="desktop-artwork-image"
                    width={640} height={640} aria-hidden="true" />
                ) : effectiveCoverUrl ? (
                  <img className="desktop-artwork-image" src={effectiveCoverUrl} alt={displayTitle}
                    onError={handleCoverError} draggable={false} />
                ) : (
                  <PrismLogo size={148} active={isPlaying} synced />
                )}
                {activeDeck !== 'cover' && effectiveCoverUrl && (
                  <img className="desktop-artwork-thumbnail" src={effectiveCoverUrl} alt=""
                    onError={handleCoverError} draggable={false} />
                )}
                <span className="deck-specular-glare" aria-hidden="true" />
              </div>
            )}

            {showCircularStage && (
              <div className="audio-core-stage">
                <canvas ref={canvasRef} className="audio-visualizer-canvas" />

                <div
                  ref={coreRef}
                  className={[
                    'audio-prism-core',
                    hasCover ? 'has-cover' : '',
                    activeDeck === 'vinyl' ? 'is-vinyl-disc' : '',
                    activeDeck === 'cd' ? 'is-cd-disc' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span className="vinyl-grooves-sheen" aria-hidden="true" />
                  <span className="cd-rainbow-sheen" aria-hidden="true" />
                  {hasCover ? (
                    <img
                      src={effectiveCoverUrl}
                      alt={displayTitle}
                      className="audio-disc-cover"
                      onError={handleCoverError}
                      draggable={false}
                    />
                  ) : activeDeck === 'prism' ? (
                    <PrismLogo size={168} active={isPlaying} synced />
                  ) : (
                    <img
                      src="./sapira-logo.png"
                      alt=""
                      className="audio-disc-cover is-emblem"
                      draggable={false}
                    />
                  )}
                  <span className="vinyl-spindle" aria-hidden="true" />
                  <span className="disc-specular-glare" aria-hidden="true" />
                </div>

                {activeDeck === 'cd' && (
                  <div className="cd-laser-sled" aria-hidden="true">
                    <span className="cd-laser-rail" />
                    <span ref={cdLensRef} className="cd-laser-lens" />
                  </div>
                )}

                {activeDeck === 'vinyl' && (
                  <svg
                    ref={tonearmRef}
                    className={`vinyl-tonearm ${isPlaying ? 'is-tracking' : ''}`}
                    viewBox="0 0 120 200"
                    fill="none"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePlay();
                    }}
                  >
                    <circle
                      cx="92"
                      cy="28"
                      r="16"
                      fill="#181c2c"
                      stroke="rgba(255,255,255,0.24)"
                      strokeWidth="1.5"
                    />
                    <circle cx="92" cy="28" r="7" fill="var(--prism-cyan)" fillOpacity="0.88" />
                    <path
                      d="M92 28 L76 138 Q73 156 56 168 L44 176"
                      stroke="#d8deee"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                    />
                    <rect
                      x="35"
                      y="170"
                      width="14"
                      height="9"
                      rx="2"
                      transform="rotate(-32 42 174)"
                      fill="var(--prism-cyan)"
                    />
                    <circle className="vinyl-stylus-glow" cx="38" cy="178" r="3" fill="var(--prism-cyan)" />
                  </svg>
                )}
              </div>
            )}

            {activeDeck === 'cassette' && (
              <div className="deck-cassette">
                <span className="cassette-screw s-tl" />
                <span className="cassette-screw s-tr" />
                <span className="cassette-screw s-bl" />
                <span className="cassette-screw s-br" />
                <div className="cassette-label-strip">
                  <div className="cassette-stamp-wrap">
                    <img
                      src={effectiveCoverUrl || './sapira-logo.png'}
                      onError={handleCoverError}
                      alt=""
                      className={hasCover ? 'is-cover' : ''}
                      draggable={false}
                    />
                  </div>
                  <div className="cassette-meta-col">
                    <span className="cassette-kicker">STUDIO MASTER · CrO₂ · 70µs</span>
                    <strong className="cassette-track-title">{displayTitle}</strong>
                    <span className="cassette-track-sub">
                      {metadata.artist
                        ? `${metadata.artist} · ${track.ext}`
                        : `HIGH BIAS · ${track.ext}`}
                    </span>
                  </div>
                  <div className="cassette-side-badge">A</div>
                </div>
                <div className="cassette-window">
                  <div className="cassette-spool spool-left">
                    <span ref={cassettePackLRef} className="cassette-tape-pack" />
                    <div ref={cassetteHubLRef} className="cassette-hub">
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                  <div className="cassette-scale">
                    <div className="cassette-scale-ticks">
                      <span>100</span>
                      <span>50</span>
                      <span>0</span>
                    </div>
                    <div className="cassette-scale-bar">
                      <span ref={cassetteScaleFillRef} className="cassette-scale-fill" />
                    </div>
                    <div ref={cassetteVuRef} className="cassette-vu-leds">
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                  <div className="cassette-spool spool-right">
                    <span ref={cassettePackRRef} className="cassette-tape-pack" />
                    <div ref={cassetteHubRRef} className="cassette-hub">
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                </div>
                <div className="cassette-head-bridge">
                  <div className="cassette-magnetic-tape" />
                  <div ref={cassetteHeadRef} className="cassette-head-assembly">
                    <span className="cassette-roller" />
                    <span className="cassette-read-head" />
                    <span className="cassette-roller" />
                  </div>
                </div>
                <span className="deck-specular-glare" aria-hidden="true" />
              </div>
            )}

            {activeDeck === 'reel' && (
              <div className="deck-reel">
                <div className="reel-platter-row">
                  <div className="nab-reel-unit">
                    <span ref={reelPackLRef} className="nab-tape-pack" />
                    <div ref={reelFlangeLRef} className="nab-flange">
                      <span className="nab-slot sl-1" />
                      <span className="nab-slot sl-2" />
                      <span className="nab-slot sl-3" />
                      <span className="nab-center-hub" />
                    </div>
                  </div>
                  <div className="nab-reel-unit">
                    <span ref={reelPackRRef} className="nab-tape-pack" />
                    <div ref={reelFlangeRRef} className="nab-flange">
                      <span className="nab-slot sl-1" />
                      <span className="nab-slot sl-2" />
                      <span className="nab-slot sl-3" />
                      <span className="nab-center-hub" />
                    </div>
                  </div>
                </div>

                <svg className="reel-tape-svg" viewBox="0 0 360 92" fill="none" aria-hidden="true">
                  <path
                    d="M 52 8 L 88 66 Q 94 74 106 74 L 254 74 Q 266 74 272 66 L 308 8"
                    stroke="rgba(226, 232, 248, 0.58)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <g ref={reelTensionLRef}>
                    <circle
                      cx="90"
                      cy="64"
                      r="9"
                      fill="#141826"
                      stroke="rgba(255,255,255,0.32)"
                      strokeWidth="1.6"
                    />
                    <circle cx="90" cy="64" r="3" fill="var(--prism-cyan)" />
                  </g>
                  <g ref={reelTensionRRef}>
                    <circle
                      cx="270"
                      cy="64"
                      r="9"
                      fill="#141826"
                      stroke="rgba(255,255,255,0.32)"
                      strokeWidth="1.6"
                    />
                    <circle cx="270" cy="64" r="3" fill="var(--prism-cyan)" />
                  </g>
                  <rect
                    x="148"
                    y="54"
                    width="64"
                    height="24"
                    rx="4"
                    fill="#101422"
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth="1.2"
                  />
                  <rect x="158" y="58" width="8" height="16" rx="1.5" fill="rgba(255,255,255,0.28)" />
                  <rect
                    x="176"
                    y="57"
                    width="8"
                    height="18"
                    rx="1.5"
                    fill="var(--prism-cyan)"
                    fillOpacity="0.82"
                  />
                  <rect x="194" y="58" width="8" height="16" rx="1.5" fill="rgba(255,255,255,0.28)" />
                </svg>

                <div className="reel-bridge">
                  <div className="vu-meter-box">
                    <div className="vu-scale">
                      <span>-20</span>
                      <span>-7</span>
                      <span>0</span>
                      <span className="vu-hot">+3</span>
                    </div>
                    <div className="vu-dial">
                      <span className="vu-arc" />
                      <span ref={vuNeedleLRef} className="vu-needle" />
                    </div>
                    <span className="vu-ch">CH 1 · L</span>
                  </div>

                  <div className="reel-head-badge">
                    <span className="reel-peak-wrap">
                      <span ref={vuPeakLedRef} className="reel-peak-led" />
                      PEAK
                    </span>
                    <strong>{reelIps}</strong>
                    <span className="reel-sub-tag">1/4″ MASTER</span>
                  </div>

                  <div className="vu-meter-box">
                    <div className="vu-scale">
                      <span>-20</span>
                      <span>-7</span>
                      <span>0</span>
                      <span className="vu-hot">+3</span>
                    </div>
                    <div className="vu-dial">
                      <span className="vu-arc" />
                      <span ref={vuNeedleRRef} className="vu-needle" />
                    </div>
                    <span className="vu-ch">CH 2 · R</span>
                  </div>
                </div>
                <span className="deck-specular-glare" aria-hidden="true" />
              </div>
            )}
          </div>
        )}

        <div className="audio-meta">
          {(activeDeck === 'aurora' || activeDeck === 'reel') && effectiveCoverUrl && (
            <img className="audio-meta-cover" src={effectiveCoverUrl} alt={displayTitle}
              onError={handleCoverError} draggable={false} />
          )}
          <div className="audio-status-kicker">
            {isLive && <span className="desktop-live-dot" aria-hidden="true" />}
            <span>
              {isLive
                ? isPlaying
                  ? language === 'ro'
                    ? 'În direct · Radio Live'
                    : language === 'it'
                      ? 'In diretta · Radio Live'
                      : 'Live · Radio Stream'
                  : language === 'ro'
                    ? 'Radio în pauză'
                    : language === 'it'
                      ? 'Radio in pausa'
                      : 'Radio paused'
                : isPlaying
                  ? language === 'ro'
                    ? 'În redare'
                    : language === 'it'
                      ? 'In riproduzione'
                      : 'Now playing'
                  : language === 'ro'
                    ? 'În pauză'
                    : language === 'it'
                      ? 'In pausa'
                      : 'Paused'}
            </span>
          </div>
          <h2 className="audio-track-name" title={displayTitle}>
            {displayTitle}
          </h2>
          {(metadata.artist || metadata.album) && (
            <div className="audio-artist-line">
              {metadata.artist && <span className="audio-artist">{metadata.artist}</span>}
              {metadata.artist && metadata.album && <span className="meta-dot">·</span>}
              {metadata.album && <span className="audio-album">{metadata.album}</span>}
              {metadata.year && <span className="audio-year">({metadata.year})</span>}
            </div>
          )}
          <div className="audio-meta-footer" onClick={(e) => e.stopPropagation()}>
            <div className="audio-track-details">
              <span className="format-badge">{isLive ? 'LIVE' : track.ext}</span>
              <span>
                {isLive
                  ? 'RADIO / STREAM'
                  : isJamendo
                    ? 'JAMENDO STREAM'
                    : isOpenverse
                      ? 'OPENVERSE AUDIO'
                    : isPodcast
                      ? 'PODCAST EPISODE'
                      : 'LOSSLESS ENGINE'}
              </span>
              {track.size > 0 && <span>{formatFileSize(track.size)}</span>}
            </div>
            {(isJamendo || isOpenverse) && (
              <span className="audio-jamendo-attr">
                {track.remoteLicenseUrl && (
                  <a href={track.remoteLicenseUrl} target="_blank" rel="noopener noreferrer">
                    {isOpenverse ? track.remoteLicenseType : `CC ${track.remoteLicenseType || ''}`}
                  </a>
                )}
                {track.remotePageUrl && (
                  <a href={track.remotePageUrl} target="_blank" rel="noopener noreferrer">
                    {isOpenverse
                      ? language === 'ro' ? 'Sursa originală' : language === 'it' ? 'Fonte originale' : 'Original source'
                      : language === 'ro' ? 'Pe Jamendo' : language === 'it' ? 'Su Jamendo' : 'On Jamendo'}
                  </a>
                )}
              </span>
            )}
            {track.isRemote && !isOpenverse && onOpenStream && (
              <button type="button" className="stage-inline-btn" onClick={onOpenStream}>
                {isJamendo
                  ? language === 'ro'
                    ? 'Caută pe Jamendo'
                    : language === 'it'
                      ? 'Cerca su Jamendo'
                      : 'Browse Jamendo'
                  : language === 'ro'
                  ? 'Alege alt post'
                  : language === 'it'
                    ? 'Cambia stazione'
                    : 'Choose station'}
              </button>
            )}
            {onOpenAudioLab && !track.isRemote && (
              <button type="button" className="stage-inline-btn" onClick={onOpenAudioLab}>
                Audio Lab
              </button>
            )}
          </div>
        </div>
      </div>

      {scrubHud && (
        <div className="stage-scrub-hud">
          <span>{formatTime(scrubHud.targetSec)}</span>
          <span className="stage-scrub-delta">
            {scrubHud.deltaSec >= 0 ? `+${scrubHud.deltaSec}s` : `${scrubHud.deltaSec}s`}
          </span>
        </div>
      )}
    </section>
  );
});
