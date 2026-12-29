import type { ResonanceSceneId } from './settings';
import type { SapiraLanguage } from './i18n';

export interface ResonanceSceneMeta {
  id: ResonanceSceneId;
  nameRo: string;
  nameEn: string;
  nameIt: string;
  subRo: string;
  subEn: string;
  subIt: string;
  wide?: boolean;
  desktopExclusive?: boolean;
  thumb: string;
}

const BASE = './resonance-kit/artwork';
const FIX_V11 = './resonance-kit/fix-v1.1';

export const RESONANCE_SCENES: ResonanceSceneMeta[] = [
  {
    id: 'resonance',
    nameRo: 'Resonance',
    nameEn: 'Resonance',
    nameIt: 'Resonance',
    subRo: 'Sculptură acustică orbitală',
    subEn: 'Orbital acoustic sculpture',
    subIt: 'Scultura acustica orbitale',
    desktopExclusive: true,
    thumb: `${FIX_V11}/resonance-core.webp`,
  },
  {
    id: 'signature',
    nameRo: 'Sapira Signature',
    nameEn: 'Sapira Signature',
    nameIt: 'Sapira Signature',
    subRo: 'Medalion acustic safir cu undă 360°',
    subEn: 'Sapphire acoustic medallion with 360° wave',
    subIt: 'Medaglione acustico zaffiro con onda 360°',
    thumb: `${BASE}/signature/base.webp`,
  },
  {
    id: 'analog-vu',
    nameRo: 'Analog VU',
    nameEn: 'Analog VU',
    nameIt: 'Analog VU',
    subRo: 'Vumetru stereo analogic',
    subEn: 'Stereo analog VU meter',
    subIt: 'VU meter stereo analogico',
    wide: true,
    thumb: `${BASE}/analog-vu/chassis.webp`,
  },
  {
    id: 'studio-master',
    nameRo: 'Studio Master',
    nameEn: 'Studio Master',
    nameIt: 'Studio Master',
    subRo: 'Casetă audio de studio',
    subEn: 'Studio master cassette',
    subIt: 'Cassetta studio master',
    thumb: `${BASE}/studio-master/cassette-shell.webp`,
  },
  {
    id: 'vinyl',
    nameRo: 'Vinyl Atelier',
    nameEn: 'Vinyl Atelier',
    nameIt: 'Vinyl Atelier',
    subRo: 'Platan CNC cu braț activ și inerție reală',
    subEn: 'CNC turntable with live tonearm & inertia',
    subIt: 'Giradischi CNC con braccio attivo e inerzia',
    wide: true,
    thumb: './resonance-kit/vinyl-atelier/vinyl-body.webp',
  },
  {
    id: 'aurora-synth',
    nameRo: 'Aurora Synth',
    nameEn: 'Aurora Synth',
    nameIt: 'Aurora Synth',
    subRo: 'Sintetizator analogic cu OLED și clape reactive',
    subEn: 'Analog synthesizer with OLED & reactive keys',
    subIt: 'Sintetizzatore analogico con OLED e tasti reattivi',
    wide: true,
    thumb: './resonance-kit/aurora-synth/aurora-body.webp',
  },
  {
    id: 'master-reel',
    nameRo: 'Master Reel',
    nameEn: 'Master Reel',
    nameIt: 'Master Reel',
    subRo: 'Magnetofon cu bobine și VU',
    subEn: 'Reel-to-reel tape deck',
    subIt: 'Registratore a bobine e VU',
    thumb: `${FIX_V11}/reel-body.webp`,
  },
  {
    id: 'spectral-core',
    nameRo: 'Spectral Core',
    nameEn: 'Spectral Core',
    nameIt: 'Spectral Core',
    subRo: 'Prisme spectrale reactive',
    subEn: 'Reactive spectral prisms',
    subIt: 'Prismi spettrali reattivi',
    wide: true,
    desktopExclusive: true,
    thumb: `${FIX_V11}/spectral-base.webp`,
  },
  {
    id: 'cover',
    nameRo: 'Copertă originală',
    nameEn: 'Original Cover',
    nameIt: 'Copertina originale',
    subRo: 'Coperta integrată în piesă',
    subEn: 'Embedded track artwork',
    subIt: 'Copertina del brano',
    thumb: `${BASE}/signature/base.webp`,
  },
];

export function getResonanceSceneMeta(id: ResonanceSceneId): ResonanceSceneMeta {
  return RESONANCE_SCENES.find((s) => s.id === id) ?? RESONANCE_SCENES[0];
}

export function getResonanceSceneLabel(meta: ResonanceSceneMeta, lang: SapiraLanguage): string {
  if (lang === 'ro') return meta.nameRo;
  if (lang === 'it') return meta.nameIt;
  return meta.nameEn;
}

export function getResonanceAssetPath(scene: string, part: string): string {
  return `${BASE}/${scene}/${part}.webp`;
}
