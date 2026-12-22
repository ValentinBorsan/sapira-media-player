import type { ResonanceSceneId } from './settings';
import { getResonanceAssetPath } from './resonanceRegistry';

// ── Sapira Desktop Artwork Fix v1.1 (800×600 exact geometry.json) ──────────
export type FixV11SceneId = 'resonance' | 'vinyl' | 'master-reel' | 'spectral-core';

export interface FixV11LayerSpec {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  id?: string;
  cls?: string;
  origin?: readonly [number, number];
  angle?: number;
  clip?: string;
}

export const FIX_V11_ASSET_ROOT = './resonance-kit/fix-v1.1';

export function isFixV11Scene(id: ResonanceSceneId): id is FixV11SceneId {
  return id === 'resonance' || id === 'vinyl' || id === 'master-reel' || id === 'spectral-core';
}

const SPECTRAL_BAND_HEIGHTS = [130, 175, 215, 252, 282, 312, 346, 312, 282, 252, 215, 175, 130] as const;

// Exact 800×600 coordinates, pivots, and layer order from Sapira-Desktop-Artwork-Fix-v1.1/geometry.json
export const FIX_V11_LAYOUTS: Record<FixV11SceneId, readonly FixV11LayerSpec[]> = {
  resonance: [
    { file: 'resonance-halo', x: 189, y: 66, w: 422, h: 440, id: 'halo', cls: 'halo' },
    {
      file: 'resonance-orbit',
      x: 120,
      y: 177,
      w: 560,
      h: 224,
      id: 'orbit-back',
      angle: -19,
      clip: 'inset(0 0 50% 0)',
      cls: 'orbit-back',
    },
    { file: 'resonance-ring', x: 207, y: 100, w: 386, h: 384, id: 'ring', cls: 'ring' },
    { file: 'resonance-core', x: 232, y: 120, w: 336, h: 341, id: 'core' },
    {
      file: 'resonance-orbit',
      x: 120,
      y: 177,
      w: 560,
      h: 224,
      id: 'orbit-front',
      angle: -19,
      clip: 'inset(50% 0 0 0)',
      cls: 'orbit-front',
    },
  ],
  vinyl: [
    { file: 'vinyl-platter', x: 164, y: 48, w: 466, h: 474 },
    { file: 'vinyl-disc', x: 171, y: 55, w: 452, h: 459, id: 'disc', cls: 'spin' },
    {
      file: 'vinyl-arm',
      x: 539,
      y: 126,
      w: 218,
      h: 57,
      id: 'arm',
      origin: [0.115, 0.38],
      angle: 114,
    },
  ],
  'master-reel': [
    { file: 'reel-body', x: 140, y: 67, w: 519, h: 441 },
    { file: 'reel-wheel', x: 188, y: 127, w: 186, h: 190, id: 'wheel-left', cls: 'spin reel' },
    { file: 'reel-wheel', x: 428, y: 127, w: 186, h: 190, id: 'wheel-right', cls: 'spin reel' },
    {
      file: 'reel-needle',
      x: 257.8,
      y: 338.1,
      w: 44.2,
      h: 60.9,
      id: 'needle-left',
      origin: [207 / 260, 305 / 358],
      angle: 0,
    },
    {
      file: 'reel-needle',
      x: 469.8,
      y: 338.1,
      w: 44.2,
      h: 60.9,
      id: 'needle-right',
      origin: [207 / 260, 305 / 358],
      angle: 0,
    },
  ],
  'spectral-core': [
    ...SPECTRAL_BAND_HEIGHTS.map((h, i): FixV11LayerSpec => ({
      file: i % 2 ? 'spectral-gold' : 'spectral-blue',
      x: 151 + i * 38.5,
      y: 432 - h,
      w: 35,
      h,
      id: `band-${i}`,
      cls: 'band',
      origin: [0.5, 1],
    })),
    { file: 'spectral-base', x: 100, y: 414, w: 600, h: 84, id: 'base' },
  ],
};

// ── Preserved Resonance Kit Scenes (signature, analog-vu, studio-master) ───
export type PreservedSceneId = 'signature' | 'analog-vu' | 'studio-master';

export type CompositionLayerRole =
  | 'static'
  | 'halo'
  | 'ringA'
  | 'spoolL'
  | 'spoolR'
  | 'needleL'
  | 'needleR'
  | 'ribbon';

export interface CompositionLayerSpec {
  key: string;
  src: string;
  role: CompositionLayerRole;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  originX?: string;
  originY?: string;
  zIndex: number;
  opacityClassic: number;
  opacityPure: number;
  objectFit?: 'contain' | 'fill';
  tintWithTheme?: boolean;
  extraClass?: string;
  restTransform?: string;
}

export interface SceneComposition {
  id: PreservedSceneId;
  stageScale: number;
  offsetYPct: number;
  motionSpeed: number;
  layers: CompositionLayerSpec[];
}

const p = (scene: string, part: string) => getResonanceAssetPath(scene, part);

export const ARTWORK_COMPOSITIONS: Record<PreservedSceneId, SceneComposition> = {
  // Signature — approved balanced look, concentric light-ring, clean stop on pause
  signature: {
    id: 'signature',
    stageScale: 0.94,
    offsetYPct: 0,
    motionSpeed: 0.85,
    layers: [
      {
        key: 'halo',
        src: p('signature', 'halo'),
        role: 'halo',
        leftPct: 5,
        topPct: 5,
        widthPct: 90,
        heightPct: 90,
        zIndex: 1,
        opacityClassic: 0.42,
        opacityPure: 0.28,
        tintWithTheme: true,
      },
      {
        key: 'base',
        src: p('signature', 'base'),
        role: 'static',
        leftPct: 8,
        topPct: 8,
        widthPct: 84,
        heightPct: 84,
        zIndex: 2,
        opacityClassic: 1,
        opacityPure: 1,
      },
      {
        key: 'light-ring',
        src: p('signature', 'light-ring'),
        role: 'ringA',
        leftPct: 7.5,
        topPct: 7.5,
        widthPct: 85,
        heightPct: 85,
        originX: '49.1%',
        originY: '50.8%',
        zIndex: 3,
        opacityClassic: 0.52,
        opacityPure: 0.42,
        tintWithTheme: true,
      },
    ],
  },

  // Analog VU — centered L/R needles on lower pivots, driven by real stereo audio
  'analog-vu': {
    id: 'analog-vu',
    stageScale: 1.0,
    offsetYPct: 0,
    motionSpeed: 1.0,
    layers: [
      {
        key: 'backlight',
        src: p('analog-vu', 'backlight'),
        role: 'halo',
        leftPct: 4,
        topPct: 2,
        widthPct: 92,
        heightPct: 88,
        zIndex: 1,
        opacityClassic: 0.50,
        opacityPure: 0.28,
      },
      {
        key: 'chassis',
        src: p('analog-vu', 'chassis'),
        role: 'static',
        leftPct: 0,
        topPct: 6,
        widthPct: 100,
        heightPct: 88,
        zIndex: 2,
        opacityClassic: 1,
        opacityPure: 1,
      },
      {
        key: 'needle-l',
        src: p('analog-vu', 'needle'),
        role: 'needleL',
        leftPct: 16.5,
        topPct: 37.5,
        widthPct: 24,
        heightPct: 30,
        originX: '49.5%',
        originY: '84%',
        zIndex: 3,
        opacityClassic: 1,
        opacityPure: 1,
        restTransform: 'rotate(-36deg)',
      },
      {
        key: 'needle-r',
        src: p('analog-vu', 'needle'),
        role: 'needleR',
        leftPct: 59.5,
        topPct: 37.5,
        widthPct: 24,
        heightPct: 30,
        originX: '49.5%',
        originY: '84%',
        zIndex: 3,
        opacityClassic: 1,
        opacityPure: 1,
        restTransform: 'rotate(-36deg)',
      },
    ],
  },

  // Studio Master — approved look, exact concentric spool pivots (49.6%, 53.0%)
  'studio-master': {
    id: 'studio-master',
    stageScale: 0.96,
    offsetYPct: 0,
    motionSpeed: 1.0,
    layers: [
      {
        key: 'cassette-shell',
        src: p('studio-master', 'cassette-shell'),
        role: 'static',
        leftPct: 2,
        topPct: 4,
        widthPct: 96,
        heightPct: 92,
        zIndex: 1,
        opacityClassic: 1,
        opacityPure: 1,
      },
      {
        key: 'tape-ribbon',
        src: p('studio-master', 'tape-ribbon'),
        role: 'ribbon',
        leftPct: 34,
        topPct: 43,
        widthPct: 32,
        heightPct: 14,
        zIndex: 2,
        opacityClassic: 0.36,
        opacityPure: 0.32,
      },
      {
        key: 'spool-l',
        src: p('studio-master', 'spool'),
        role: 'spoolL',
        leftPct: 27.6,
        topPct: 41.2,
        widthPct: 15.8,
        heightPct: 15.8,
        originX: '49.6%',
        originY: '53.0%',
        zIndex: 3,
        opacityClassic: 1,
        opacityPure: 1,
      },
      {
        key: 'spool-r',
        src: p('studio-master', 'spool'),
        role: 'spoolR',
        leftPct: 56.6,
        topPct: 41.2,
        widthPct: 15.8,
        heightPct: 15.8,
        originX: '49.6%',
        originY: '53.0%',
        zIndex: 3,
        opacityClassic: 1,
        opacityPure: 1,
      },
    ],
  },
};
