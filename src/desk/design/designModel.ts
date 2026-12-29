/**
 * Sapira Desk — Design Studio Phase 1 Foundation
 * Local-first print & digital promotional layout model (flyers, posters, business cards, cards, digital).
 */

export type DesignCategory = 'business-card' | 'flyer' | 'poster' | 'card' | 'digital';
export type DesignUnit = 'mm' | 'px';
export type DesignLayerKind = 'text' | 'shape' | 'image' | 'qr' | 'icon';
export type DesignShapeKind = 'rect' | 'rounded' | 'circle' | 'pill' | 'line';
export type DesignIconName = 'phone' | 'mail' | 'globe' | 'map-pin' | 'clock' | 'star' | 'check' | 'heart' | 'tag' | 'sparkles';
export type DesignTextAlign = 'left' | 'center' | 'right';
export type DesignAlignTarget = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

export interface DesignFormatPreset {
  id: string;
  category: DesignCategory;
  name: { ro: string; it: string; en: string };
  subtitle: string;
  unit: DesignUnit;
  /** Physical width in mm (for print) or px (for digital, also mapped via 72 dpi when exporting PDF). */
  width: number;
  height: number;
  bleed: number;
  safeMargin: number;
  dpi: number;
  defaultSides: 1 | 2;
  /** Optional vertical fold lines in document units (e.g. Bifold / Trifold brochures). */
  foldLines?: number[];
}

export interface DesignLayerBase {
  id: string;
  kind: DesignLayerKind;
  name: string;
  /** Coordinates in document units (mm for print, px for digital) relative to trim top-left (0, 0). */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
}

export interface DesignTextLayer extends DesignLayerBase {
  kind: 'text';
  text: string;
  fontFamily: string;
  fontSizePt: number;
  fontWeight: 400 | 600 | 700;
  italic?: boolean;
  color: string;
  align: DesignTextAlign;
  lineHeight: number;
  letterSpacingEm: number;
}

export interface DesignShapeLayer extends DesignLayerBase {
  kind: 'shape';
  shape: DesignShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  borderRadius: number;
}

export interface DesignImageLayer extends DesignLayerBase {
  kind: 'image';
  srcDataUrl: string;
  assetName: string;
  naturalWidth: number;
  naturalHeight: number;
  fit: 'cover' | 'contain';
  borderRadius: number;
}

export interface DesignQrLayer extends DesignLayerBase {
  kind: 'qr';
  content: string;
  fgColor: string;
  bgColor: string;
  quietZone: boolean;
}

export interface DesignIconLayer extends DesignLayerBase {
  kind: 'icon';
  iconName: DesignIconName;
  color: string;
}

export type DesignLayer = DesignTextLayer | DesignShapeLayer | DesignImageLayer | DesignQrLayer | DesignIconLayer;

export interface DesignGradient {
  from: string;
  to: string;
  angleDeg: number;
}

export interface DesignArtboard {
  id: string;
  name: string;
  background: string;
  backgroundGradient?: DesignGradient | null;
  layers: DesignLayer[];
}

export interface DesignProject {
  schemaVersion: 1;
  id: string;
  title: string;
  presetId: string;
  category: DesignCategory;
  unit: DesignUnit;
  width: number;
  height: number;
  bleed: number;
  safeMargin: number;
  dpi: number;
  cropMarks: boolean;
  foldLines?: number[];
  artboards: DesignArtboard[];
  createdAt: number;
  updatedAt: number;
}

export interface DesignBrandKit {
  brandName: string;
  tagline: string;
  phone: string;
  email: string;
  website: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  logoDataUrl: string;
}

export const DESIGN_BRAND_KIT_KEY = 'sapira.design.brandkit.v1';

export const DEFAULT_BRAND_KIT: DesignBrandKit = {
  brandName: 'BRAND STUDIO',
  tagline: 'Design · Identitate · Print',
  phone: '+40 700 000 000',
  email: 'contact@brandul-tau.ro',
  website: 'www.brandul-tau.ro',
  primaryColor: '#141C2B',
  secondaryColor: '#166851',
  accentColor: '#C89D5C',
  headingFont: 'Georgia, "Times New Roman", serif',
  bodyFont: 'Inter, system-ui, sans-serif',
  logoDataUrl: '',
};

/** 24×24 viewBox SVG paths for built-in vector promotional & contact icons. */
export const DESIGN_VECTOR_ICONS: Record<DesignIconName, { label: { ro: string; it: string; en: string }; path: string }> = {
  phone: {
    label: { ro: 'Telefon', it: 'Telefono', en: 'Phone' },
    path: 'M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z',
  },
  mail: {
    label: { ro: 'Email', it: 'Email', en: 'Email' },
    path: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z',
  },
  globe: {
    label: { ro: 'Website', it: 'Sito web', en: 'Website' },
    path: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14a8.1 8.1 0 0 1 0-4h3.38a16.5 16.5 0 0 0 0 4H4.26zm.81 2h2.95a15.65 15.65 0 0 0 1.38 3.56A8.03 8.03 0 0 1 5.07 16zm2.95-8H5.07a8.03 8.03 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.02 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66a14.7 14.7 0 0 1 0-4h4.68a14.7 14.7 0 0 1 0 4zm.26 5.56A15.65 15.65 0 0 0 15.98 16h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14a16.5 16.5 0 0 0 0-4h3.38a8.1 8.1 0 0 1 0 4h-3.38z',
  },
  'map-pin': {
    label: { ro: 'Locație', it: 'Posizione', en: 'Location' },
    path: 'M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 2.5-2.5 2.5 2.5 0 0 1-2.5 2.5z',
  },
  clock: {
    label: { ro: 'Program', it: 'Orario', en: 'Hours' },
    path: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm1 11H8v-2h3V6h2v7z',
  },
  star: {
    label: { ro: 'Stea', it: 'Stella', en: 'Star' },
    path: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
  },
  check: {
    label: { ro: 'Bifă', it: 'Spunta', en: 'Check' },
    path: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-1.2 14.2L6.6 12l1.4-1.4 2.8 2.8 5.2-5.2 1.4 1.4-6.6 6.6z',
  },
  heart: {
    label: { ro: 'Inimă', it: 'Cuore', en: 'Heart' },
    path: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5A5.4 5.4 0 0 1 7.5 3c1.74 0 3.41.81 4.5 2.09A5.99 5.99 0 0 1 16.5 3 5.4 5.4 0 0 1 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  },
  tag: {
    label: { ro: 'Ofertă', it: 'Offerta', en: 'Offer Tag' },
    path: 'M21.41 11.58l-9-9A2 2 0 0 0 11 2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 .59 1.42l9 9a2 2 0 0 0 2.82 0l7-7a2 2 0 0 0 0-2.84zM6.5 8A1.5 1.5 0 1 1 8 6.5 1.5 1.5 0 0 1 6.5 8z',
  },
  sparkles: {
    label: { ro: 'Accent', it: 'Accento', en: 'Sparkles' },
    path: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z',
  },
};

export const DESIGN_STORAGE_KEY = 'sapira.design.projects.v1';

export const DESIGN_FONT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Inter, system-ui, sans-serif', label: 'Sans Editorial (Inter)' },
  { value: 'Georgia, "Times New Roman", serif', label: 'Serif Clasic (Georgia)' },
  { value: '"Helvetica Neue", Arial, sans-serif', label: 'Grotesk Curat (Helvetica)' },
  { value: '"Courier New", monospace', label: 'Monospace Tehnic' },
];

export const DESIGN_SWATCHES = [
  '#FFFFFF',
  '#FAF8F2',
  '#F2EDE4',
  '#141C2B',
  '#166851',
  '#8A384E',
  '#2F4F6F',
  '#C89D5C',
  '#D94E41',
  '#24282B',
];

export const DESIGN_FORMAT_PRESETS: DesignFormatPreset[] = [
  // Business Cards
  {
    id: 'bc-eu',
    category: 'business-card',
    name: { ro: 'Carte de vizită EU', it: 'Biglietto da visita EU', en: 'Business Card EU' },
    subtitle: '85 × 55 mm · Față/Verso',
    unit: 'mm',
    width: 85,
    height: 55,
    bleed: 3,
    safeMargin: 5,
    dpi: 300,
    defaultSides: 2,
  },
  {
    id: 'bc-us',
    category: 'business-card',
    name: { ro: 'Carte de vizită US', it: 'Biglietto da visita US', en: 'Business Card US' },
    subtitle: '89 × 51 mm · Față/Verso',
    unit: 'mm',
    width: 89,
    height: 51,
    bleed: 3,
    safeMargin: 5,
    dpi: 300,
    defaultSides: 2,
  },
  {
    id: 'bc-square',
    category: 'business-card',
    name: { ro: 'Carte de vizită pătrată', it: 'Biglietto quadrato', en: 'Square Business Card' },
    subtitle: '65 × 65 mm · Față/Verso',
    unit: 'mm',
    width: 65,
    height: 65,
    bleed: 3,
    safeMargin: 5,
    dpi: 300,
    defaultSides: 2,
  },
  // Flyers
  {
    id: 'flyer-a5',
    category: 'flyer',
    name: { ro: 'Flyer A5', it: 'Volantino A5', en: 'A5 Flyer' },
    subtitle: '148 × 210 mm · 300 DPI',
    unit: 'mm',
    width: 148,
    height: 210,
    bleed: 3,
    safeMargin: 10,
    dpi: 300,
    defaultSides: 2,
  },
  {
    id: 'flyer-a6',
    category: 'flyer',
    name: { ro: 'Flyer A6', it: 'Volantino A6', en: 'A6 Flyer' },
    subtitle: '105 × 148 mm · 300 DPI',
    unit: 'mm',
    width: 105,
    height: 148,
    bleed: 3,
    safeMargin: 8,
    dpi: 300,
    defaultSides: 2,
  },
  {
    id: 'flyer-dl',
    category: 'flyer',
    name: { ro: 'Flyer DL', it: 'Volantino DL', en: 'DL Flyer' },
    subtitle: '99 × 210 mm · 300 DPI',
    unit: 'mm',
    width: 99,
    height: 210,
    bleed: 3,
    safeMargin: 8,
    dpi: 300,
    defaultSides: 2,
  },
  {
    id: 'brochure-bifold-a4',
    category: 'flyer',
    name: { ro: 'Pliant Bifold A4', it: 'Pieghevole Bifold A4', en: 'A4 Bifold Brochure' },
    subtitle: '297 × 210 mm · 2 panouri',
    unit: 'mm',
    width: 297,
    height: 210,
    bleed: 3,
    safeMargin: 10,
    dpi: 300,
    defaultSides: 2,
    foldLines: [148.5],
  },
  {
    id: 'brochure-trifold-a4',
    category: 'flyer',
    name: { ro: 'Pliant Trifold A4', it: 'Pieghevole Trifold A4', en: 'A4 Trifold Brochure' },
    subtitle: '297 × 210 mm · 3 panouri',
    unit: 'mm',
    width: 297,
    height: 210,
    bleed: 3,
    safeMargin: 8,
    dpi: 300,
    defaultSides: 2,
    foldLines: [99, 198],
  },
  // Posters
  {
    id: 'poster-a4',
    category: 'poster',
    name: { ro: 'Afiș A4', it: 'Locandina A4', en: 'A4 Poster' },
    subtitle: '210 × 297 mm · 300 DPI',
    unit: 'mm',
    width: 210,
    height: 297,
    bleed: 3,
    safeMargin: 12,
    dpi: 300,
    defaultSides: 1,
  },
  {
    id: 'poster-a3',
    category: 'poster',
    name: { ro: 'Afiș A3', it: 'Poster A3', en: 'A3 Poster' },
    subtitle: '297 × 420 mm · 300 DPI',
    unit: 'mm',
    width: 297,
    height: 420,
    bleed: 3,
    safeMargin: 15,
    dpi: 300,
    defaultSides: 1,
  },
  {
    id: 'poster-b2',
    category: 'poster',
    name: { ro: 'Afiș B2 (Eveniment)', it: 'Poster B2', en: 'B2 Event Poster' },
    subtitle: '500 × 700 mm · 300 DPI',
    unit: 'mm',
    width: 500,
    height: 700,
    bleed: 5,
    safeMargin: 20,
    dpi: 300,
    defaultSides: 1,
  },
  // Cards & Vouchers
  {
    id: 'card-voucher',
    category: 'card',
    name: { ro: 'Voucher / Card cadou', it: 'Voucher / Buono regalo', en: 'Gift Voucher' },
    subtitle: '210 × 99 mm · Față/Verso',
    unit: 'mm',
    width: 210,
    height: 99,
    bleed: 3,
    safeMargin: 8,
    dpi: 300,
    defaultSides: 2,
  },
  {
    id: 'card-invite',
    category: 'card',
    name: { ro: 'Invitație A6 peisaj', it: 'Invito A6 orizzontale', en: 'A6 Landscape Invite' },
    subtitle: '148 × 105 mm · Față/Verso',
    unit: 'mm',
    width: 148,
    height: 105,
    bleed: 3,
    safeMargin: 8,
    dpi: 300,
    defaultSides: 2,
  },
  // Digital / Social
  {
    id: 'social-square',
    category: 'digital',
    name: { ro: 'Postare Social (1:1)', it: 'Post Social (1:1)', en: 'Social Post (1:1)' },
    subtitle: '1080 × 1080 px',
    unit: 'px',
    width: 1080,
    height: 1080,
    bleed: 0,
    safeMargin: 60,
    dpi: 72,
    defaultSides: 1,
  },
  {
    id: 'social-story',
    category: 'digital',
    name: { ro: 'Story / Reel (9:16)', it: 'Story / Reel (9:16)', en: 'Story / Reel (9:16)' },
    subtitle: '1080 × 1920 px',
    unit: 'px',
    width: 1080,
    height: 1920,
    bleed: 0,
    safeMargin: 90,
    dpi: 72,
    defaultSides: 1,
  },
  {
    id: 'web-banner',
    category: 'digital',
    name: { ro: 'Banner Web Promo', it: 'Banner Web Promo', en: 'Promo Web Banner' },
    subtitle: '1920 × 600 px',
    unit: 'px',
    width: 1920,
    height: 600,
    bleed: 0,
    safeMargin: 48,
    dpi: 72,
    defaultSides: 1,
  },
];

export type DesignStarterTemplateId = 'editorial' | 'event' | 'promo' | 'business' | 'wellness' | 'blank';

export const DESIGN_STARTER_TEMPLATES: Array<{
  id: DesignStarterTemplateId;
  label: { ro: string; it: string; en: string };
  accent: string;
}> = [
  { id: 'editorial', label: { ro: 'Editorial', it: 'Editoriale', en: 'Editorial' }, accent: '#166851' },
  { id: 'event', label: { ro: 'Eveniment', it: 'Evento', en: 'Event' }, accent: '#141C2B' },
  { id: 'promo', label: { ro: 'Ofertă / Promo', it: 'Offerta / Promo', en: 'Offer / Promo' }, accent: '#B84A39' },
  { id: 'business', label: { ro: 'Business + QR', it: 'Business + QR', en: 'Business + QR' }, accent: '#2F4F6F' },
  { id: 'wellness', label: { ro: 'Salon / Wellness', it: 'Salon / Wellness', en: 'Salon / Wellness' }, accent: '#6B8068' },
  { id: 'blank', label: { ro: 'Foaie albă', it: 'Foglio bianco', en: 'Blank canvas' }, accent: '#8A8F94' },
];

export function makeDesignId(prefix = 'dsn'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function getPresetById(id: string): DesignFormatPreset {
  return DESIGN_FORMAT_PRESETS.find((p) => p.id === id) || DESIGN_FORMAT_PRESETS[0];
}

function buildEditorialStarterArtboards(preset: DesignFormatPreset): DesignArtboard[] {
  const { width: w, height: h, safeMargin: m, unit } = preset;
  const isPx = unit === 'px';
  const ptScale = isPx ? 1 : 1;

  if (preset.category === 'business-card') {
    const front: DesignArtboard = {
      id: makeDesignId('ab'),
      name: 'Față',
      background: '#FAF8F2',
      layers: [
        {
          id: makeDesignId('lyr'),
          kind: 'shape',
          name: 'Bandă accent',
          shape: 'rect',
          x: -preset.bleed,
          y: -preset.bleed,
          width: 7 + preset.bleed,
          height: h + preset.bleed * 2,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#166851',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 0,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Nume',
          x: m + 7,
          y: m + 4,
          width: w - m * 2 - 8,
          height: 11,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'NUME PRENUME',
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSizePt: 13,
          fontWeight: 700,
          color: '#141C2B',
          align: 'left',
          lineHeight: 1.2,
          letterSpacingEm: 0.06,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Rol',
          x: m + 7,
          y: m + 14,
          width: w - m * 2 - 8,
          height: 8,
          rotation: 0,
          opacity: 0.85,
          visible: true,
          locked: false,
          text: 'Director Creativ · Studio',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: 8,
          fontWeight: 600,
          color: '#166851',
          align: 'left',
          lineHeight: 1.2,
          letterSpacingEm: 0.02,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Contact',
          x: m + 7,
          y: h - m - 16,
          width: w - m * 2 - 8,
          height: 15,
          rotation: 0,
          opacity: 0.9,
          visible: true,
          locked: false,
          text: '+40 700 000 000\ncontact@brandul-tau.ro\nwww.brandul-tau.ro',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: 7.5,
          fontWeight: 400,
          color: '#24282B',
          align: 'left',
          lineHeight: 1.45,
          letterSpacingEm: 0,
        },
      ],
    };
    const back: DesignArtboard = {
      id: makeDesignId('ab'),
      name: 'Verso',
      background: '#141C2B',
      layers: [
        {
          id: makeDesignId('lyr'),
          kind: 'shape',
          name: 'Accent auriu',
          shape: 'pill',
          x: w / 2 - 12,
          y: h / 2 - 12,
          width: 24,
          height: 2,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#C89D5C',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 1,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Brand',
          x: m,
          y: h / 2 - 6,
          width: w - m * 2,
          height: 12,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'BRAND STUDIO',
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSizePt: 13,
          fontWeight: 700,
          color: '#FAF8F2',
          align: 'center',
          lineHeight: 1.2,
          letterSpacingEm: 0.12,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Slogan',
          x: m,
          y: h / 2 + 6,
          width: w - m * 2,
          height: 7,
          rotation: 0,
          opacity: 0.78,
          visible: true,
          locked: false,
          text: 'Design · Identitate · Print',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: 7.5,
          fontWeight: 400,
          color: '#D8D6CE',
          align: 'center',
          lineHeight: 1.2,
          letterSpacingEm: 0.04,
        },
      ],
    };
    return [front, back];
  }

  // Flyers, Posters, Vouchers, Digital
  const headerH = round2(h * 0.34);
  const titlePt = isPx ? Math.round(Math.min(w, h) * 0.065) : Math.round(Math.min(w, h) * 0.22 * ptScale);
  const subPt = Math.max(10, Math.round(titlePt * 0.42));
  const bodyPt = Math.max(9, Math.round(titlePt * 0.34));

  const front: DesignArtboard = {
    id: makeDesignId('ab'),
    name: preset.defaultSides === 2 ? 'Față' : 'Pagina 1',
    background: '#FAF8F2',
    layers: [
      {
        id: makeDesignId('lyr'),
        kind: 'shape',
        name: 'Antet fundal',
        shape: 'rect',
        x: -preset.bleed,
        y: -preset.bleed,
        width: w + preset.bleed * 2,
        height: headerH + preset.bleed,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: preset.category === 'poster' ? '#141C2B' : '#8A384E',
        stroke: 'transparent',
        strokeWidth: 0,
        borderRadius: 0,
      },
      {
        id: makeDesignId('lyr'),
        kind: 'shape',
        name: 'Bandă accent',
        shape: 'rect',
        x: m,
        y: m,
        width: round2(w * 0.18),
        height: isPx ? 10 : 2.4,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fill: '#C89D5C',
        stroke: 'transparent',
        strokeWidth: 0,
        borderRadius: isPx ? 5 : 1.2,
      },
      {
        id: makeDesignId('lyr'),
        kind: 'text',
        name: 'Titlu principal',
        x: m,
        y: round2(m + (isPx ? 34 : 8)),
        width: w - m * 2,
        height: round2(headerH * 0.52),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: preset.category === 'card' ? 'VOUCHER CADOU' : 'TITLU CAMPANIE',
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSizePt: Math.min(72, Math.max(18, titlePt)),
        fontWeight: 700,
        color: '#FAF8F2',
        align: 'left',
        lineHeight: 1.12,
        letterSpacingEm: 0.02,
      },
      {
        id: makeDesignId('lyr'),
        kind: 'text',
        name: 'Subtitlu',
        x: m,
        y: round2(headerH + m * 0.8),
        width: w - m * 2,
        height: round2(h * 0.12),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: 'Mesaj scurt, ofertă specială sau data evenimentului',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSizePt: Math.min(30, subPt),
        fontWeight: 600,
        color: '#141C2B',
        align: 'left',
        lineHeight: 1.3,
        letterSpacingEm: 0,
      },
      {
        id: makeDesignId('lyr'),
        kind: 'text',
        name: 'Detalii & Contact',
        x: m,
        y: round2(h - m - h * 0.16),
        width: w - m * 2,
        height: round2(h * 0.15),
        rotation: 0,
        opacity: 0.88,
        visible: true,
        locked: false,
        text: 'Adresa · Program · www.brandul-tau.ro · +40 700 000 000',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSizePt: Math.min(22, bodyPt),
        fontWeight: 400,
        color: '#3B4248',
        align: 'left',
        lineHeight: 1.45,
        letterSpacingEm: 0,
      },
    ],
  };

  if (preset.defaultSides === 2) {
    const back: DesignArtboard = {
      id: makeDesignId('ab'),
      name: 'Verso',
      background: '#FFFFFF',
      layers: [
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Informații verso',
          x: m,
          y: m + (isPx ? 24 : 6),
          width: w - m * 2,
          height: round2(h * 0.25),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'Detalii suplimentare, program, beneficii sau termeni ai ofertei.',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: Math.min(24, Math.max(10, bodyPt)),
          fontWeight: 400,
          color: '#24282B',
          align: 'left',
          lineHeight: 1.5,
          letterSpacingEm: 0,
        },
      ],
    };
    return [front, back];
  }

  return [front];
}

export function createDesignProject(
  presetId: string,
  title: string,
  starter: DesignStarterTemplateId = 'editorial',
): DesignProject {
  const preset = getPresetById(presetId);
  const now = Date.now();
  const artboards: DesignArtboard[] =
    starter === 'blank'
      ? preset.defaultSides === 2
        ? [
            { id: makeDesignId('ab'), name: 'Față', background: '#FFFFFF', layers: [] },
            { id: makeDesignId('ab'), name: 'Verso', background: '#FFFFFF', layers: [] },
          ]
        : [{ id: makeDesignId('ab'), name: 'Pagina 1', background: '#FFFFFF', layers: [] }]
      : buildTemplateArtboards(preset, starter);

  return {
    schemaVersion: 1,
    id: makeDesignId('proj'),
    title: title.trim() || preset.name.ro,
    presetId: preset.id,
    category: preset.category,
    unit: preset.unit,
    width: preset.width,
    height: preset.height,
    bleed: preset.bleed,
    safeMargin: preset.safeMargin,
    dpi: preset.dpi,
    cropMarks: preset.unit === 'mm' && preset.bleed > 0,
    foldLines: preset.foldLines ? [...preset.foldLines] : undefined,
    artboards,
    createdAt: now,
    updatedAt: now,
  };
}

function buildTemplateArtboards(
  preset: DesignFormatPreset,
  template: Exclude<DesignStarterTemplateId, 'blank'>,
): DesignArtboard[] {
  if (template === 'editorial') return buildEditorialStarterArtboards(preset);
  const { width: w, height: h, safeMargin: m, unit, bleed } = preset;
  const isPx = unit === 'px';
  const basePt = isPx ? Math.round(Math.min(w, h) * 0.06) : Math.max(11, Math.round(Math.min(w, h) * 0.2));

  if (template === 'business') {
    const qrSize = round2(Math.min(w, h) * (preset.category === 'business-card' ? 0.34 : 0.22));
    const front: DesignArtboard = {
      id: makeDesignId('ab'),
      name: preset.defaultSides === 2 ? 'Față' : 'Pagina 1',
      background: '#FFFFFF',
      layers: [
        {
          id: makeDesignId('lyr'),
          kind: 'shape',
          name: 'Antet corporate',
          shape: 'rect',
          x: -bleed,
          y: -bleed,
          width: w + bleed * 2,
          height: round2(h * 0.32 + bleed),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#1B365D',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 0,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'shape',
          name: 'Linie aurie',
          shape: 'rect',
          x: -bleed,
          y: round2(h * 0.32),
          width: w + bleed * 2,
          height: isPx ? 8 : 1.5,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#C89D5C',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 0,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Titlu companie',
          x: m,
          y: m,
          width: w - m * 2,
          height: round2(h * 0.22),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: preset.category === 'business-card' ? 'APEX IMOBILIARE' : 'CONSULTANȚĂ & SERVICII',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: Math.min(48, Math.max(11, Math.round(basePt * 0.85))),
          fontWeight: 700,
          color: '#FFFFFF',
          align: 'left',
          lineHeight: 1.2,
          letterSpacingEm: 0.06,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Detalii contact',
          x: m,
          y: round2(h * 0.42),
          width: round2(w - m * 2 - qrSize - (isPx ? 24 : 4)),
          height: round2(h * 0.46),
          rotation: 0,
          opacity: 0.92,
          visible: true,
          locked: false,
          text: 'Alexandru Popescu\nPartener Senior\n+40 700 123 456\noffice@companie.ro',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: Math.min(24, Math.max(7.5, Math.round(basePt * 0.45))),
          fontWeight: 400,
          color: '#141C2B',
          align: 'left',
          lineHeight: 1.45,
          letterSpacingEm: 0,
        },
        {
          id: makeDesignId('qr'),
          kind: 'qr',
          name: 'Cod QR Contact',
          x: round2(w - m - qrSize),
          y: round2(h - m - qrSize),
          width: qrSize,
          height: qrSize,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          content: 'https://companie.ro',
          fgColor: '#1B365D',
          bgColor: '#FFFFFF',
          quietZone: true,
        },
      ],
    };
    if (preset.defaultSides === 2) {
      return [
        front,
        {
          id: makeDesignId('ab'),
          name: 'Verso',
          background: '#1B365D',
          layers: [
            {
              id: makeDesignId('lyr'),
              kind: 'text',
              name: 'Brand Verso',
              x: m,
              y: round2(h / 2 - h * 0.12),
              width: w - m * 2,
              height: round2(h * 0.24),
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              text: 'APEX STUDIO\nwww.companie.ro',
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontSizePt: Math.min(36, Math.max(10, Math.round(basePt * 0.7))),
              fontWeight: 700,
              color: '#FAF8F2',
              align: 'center',
              lineHeight: 1.35,
              letterSpacingEm: 0.08,
            },
          ],
        },
      ];
    }
    return [front];
  }

  if (template === 'event') {
    const front: DesignArtboard = {
      id: makeDesignId('ab'),
      name: preset.defaultSides === 2 ? 'Față' : 'Pagina 1',
      background: '#141C2B',
      layers: [
        {
          id: makeDesignId('lyr'),
          kind: 'shape',
          name: 'Cerc decorativ',
          shape: 'circle',
          x: round2(w * 0.52),
          y: round2(-h * 0.08),
          width: round2(Math.min(w, h) * 0.62),
          height: round2(Math.min(w, h) * 0.62),
          rotation: 0,
          opacity: 0.24,
          visible: true,
          locked: false,
          fill: '#C89D5C',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 0,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'shape',
          name: 'Etichetă dată',
          shape: 'pill',
          x: m,
          y: m,
          width: round2(w * 0.42),
          height: isPx ? 44 : Math.max(8, round2(h * 0.08)),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#C89D5C',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: isPx ? 22 : 4,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Dată',
          x: m + (isPx ? 16 : 2.5),
          y: m + (isPx ? 10 : 1.5),
          width: round2(w * 0.38),
          height: isPx ? 28 : 6,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: '24 MAI · ORA 19:00',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: Math.min(20, Math.max(7.5, Math.round(basePt * 0.38))),
          fontWeight: 700,
          color: '#141C2B',
          align: 'left',
          lineHeight: 1.2,
          letterSpacingEm: 0.05,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Titlu eveniment',
          x: m,
          y: round2(h * 0.34),
          width: w - m * 2,
          height: round2(h * 0.32),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'SEARĂ DE JAZZ\n& EXPOZIȚIE',
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSizePt: Math.min(64, Math.max(12, Math.round(basePt * 1.05))),
          fontWeight: 700,
          color: '#FAF8F2',
          align: 'left',
          lineHeight: 1.12,
          letterSpacingEm: 0.02,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Locație',
          x: m,
          y: round2(h - m - h * 0.16),
          width: w - m * 2,
          height: round2(h * 0.15),
          rotation: 0,
          opacity: 0.85,
          visible: true,
          locked: false,
          text: 'Sala Centrală · Str. Artelor 12 · Bilete la intrare',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: Math.min(20, Math.max(7.5, Math.round(basePt * 0.38))),
          fontWeight: 400,
          color: '#D8D6CE',
          align: 'left',
          lineHeight: 1.4,
          letterSpacingEm: 0,
        },
      ],
    };
    return preset.defaultSides === 2
      ? [front, { id: makeDesignId('ab'), name: 'Verso', background: '#FAF8F2', layers: [] }]
      : [front];
  }

  if (template === 'promo') {
    const front: DesignArtboard = {
      id: makeDesignId('ab'),
      name: preset.defaultSides === 2 ? 'Față' : 'Pagina 1',
      background: '#FAF8F2',
      layers: [
        {
          id: makeDesignId('lyr'),
          kind: 'shape',
          name: 'Bandă promo',
          shape: 'rect',
          x: -bleed,
          y: -bleed,
          width: w + bleed * 2,
          height: round2(h * 0.44 + bleed),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#B84A39',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 0,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Reducere',
          x: m,
          y: m,
          width: w - m * 2,
          height: round2(h * 0.28),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'OFERTĂ SPECIALĂ\n-25% AZI',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: Math.min(64, Math.max(12, Math.round(basePt * 1.05))),
          fontWeight: 700,
          color: '#FFFFFF',
          align: 'center',
          lineHeight: 1.15,
          letterSpacingEm: 0.03,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Descriere ofertă',
          x: m,
          y: round2(h * 0.52),
          width: w - m * 2,
          height: round2(h * 0.22),
          rotation: 0,
          opacity: 0.92,
          visible: true,
          locked: false,
          text: 'Meniu proaspăt, livrare rapidă sau rezervare directă.\nValabil în limita locurilor disponibile.',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: Math.min(22, Math.max(8, Math.round(basePt * 0.42))),
          fontWeight: 400,
          color: '#24282B',
          align: 'center',
          lineHeight: 1.45,
          letterSpacingEm: 0,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'shape',
          name: 'Buton CTA',
          shape: 'pill',
          x: round2(w * 0.22),
          y: round2(h - m - (isPx ? 56 : Math.max(10, h * 0.1))),
          width: round2(w * 0.56),
          height: isPx ? 52 : Math.max(9, round2(h * 0.09)),
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fill: '#141C2B',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: isPx ? 26 : 5,
        },
        {
          id: makeDesignId('lyr'),
          kind: 'text',
          name: 'Text CTA',
          x: round2(w * 0.22),
          y: round2(h - m - (isPx ? 44 : Math.max(8.5, h * 0.082))),
          width: round2(w * 0.56),
          height: isPx ? 32 : 7,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          text: 'COMANDĂ ACUM',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSizePt: Math.min(20, Math.max(7.5, Math.round(basePt * 0.36))),
          fontWeight: 700,
          color: '#FAF8F2',
          align: 'center',
          lineHeight: 1.2,
          letterSpacingEm: 0.06,
        },
      ],
    };
    return preset.defaultSides === 2
      ? [front, { id: makeDesignId('ab'), name: 'Verso', background: '#FFFFFF', layers: [] }]
      : [front];
  }

  // Wellness / Salon template
  const front: DesignArtboard = {
    id: makeDesignId('ab'),
    name: preset.defaultSides === 2 ? 'Față' : 'Pagina 1',
    background: '#F4F1EA',
    layers: [
      {
        id: makeDesignId('lyr'),
        kind: 'shape',
        name: 'Chenar fin',
        shape: 'rect',
        x: m,
        y: m,
        width: w - m * 2,
        height: h - m * 2,
        rotation: 0,
        opacity: 0.75,
        visible: true,
        locked: false,
        fill: 'transparent',
        stroke: '#6B8068',
        strokeWidth: isPx ? 3 : 0.45,
        borderRadius: 0,
      },
      {
        id: makeDesignId('lyr'),
        kind: 'text',
        name: 'Titlu salon',
        x: round2(m * 1.5),
        y: round2(h * 0.24),
        width: round2(w - m * 3),
        height: round2(h * 0.24),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: 'ATELIER BOTANIC\n& WELLNESS',
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSizePt: Math.min(54, Math.max(11, Math.round(basePt * 0.9))),
        fontWeight: 400,
        color: '#2B3A2E',
        align: 'center',
        lineHeight: 1.25,
        letterSpacingEm: 0.08,
      },
      {
        id: makeDesignId('lyr'),
        kind: 'text',
        name: 'Servicii',
        x: round2(m * 1.5),
        y: round2(h * 0.56),
        width: round2(w - m * 3),
        height: round2(h * 0.22),
        rotation: 0,
        opacity: 0.85,
        visible: true,
        locked: false,
        text: 'Masaj terapeutic · Cosmetica naturală · Programări\n+40 700 000 000',
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSizePt: Math.min(20, Math.max(7.5, Math.round(basePt * 0.38))),
        fontWeight: 400,
        color: '#4B5B4E',
        align: 'center',
        lineHeight: 1.5,
        letterSpacingEm: 0.02,
      },
    ],
  };
  return preset.defaultSides === 2
    ? [front, { id: makeDesignId('ab'), name: 'Verso', background: '#6B8068', layers: [] }]
    : [front];
}

export function createDefaultTextLayer(project: DesignProject): DesignTextLayer {
  const isPx = project.unit === 'px';
  const w = round2(project.width * 0.6);
  const h = round2(Math.max(isPx ? 90 : 14, project.height * 0.14));
  return {
    id: makeDesignId('txt'),
    kind: 'text',
    name: 'Text',
    x: round2((project.width - w) / 2),
    y: round2((project.height - h) / 2),
    width: w,
    height: h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    text: 'Text nou',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSizePt: isPx ? 42 : Math.max(10, Math.round(Math.min(project.width, project.height) * 0.14)),
    fontWeight: 600,
    color: '#141C2B',
    align: 'left',
    lineHeight: 1.25,
    letterSpacingEm: 0,
  };
}

export function createDefaultShapeLayer(
  project: DesignProject,
  shape: DesignShapeKind = 'rounded',
): DesignShapeLayer {
  const isPx = project.unit === 'px';
  const isLine = shape === 'line';
  const w = round2(project.width * (isLine ? 0.55 : 0.34));
  const h = isLine ? (isPx ? 6 : 1.5) : round2(shape === 'circle' ? w : project.height * 0.2);
  return {
    id: makeDesignId('shp'),
    kind: 'shape',
    name: isLine ? 'Linie' : shape === 'circle' ? 'Cerc' : 'Formă',
    x: round2((project.width - w) / 2),
    y: round2((project.height - h) / 2),
    width: w,
    height: h,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    shape,
    fill: isLine ? '#166851' : '#166851',
    stroke: 'transparent',
    strokeWidth: 0,
    borderRadius: shape === 'rounded' ? (isPx ? 16 : 3) : shape === 'pill' ? (isPx ? 999 : 50) : 0,
  };
}

export function createDefaultQrLayer(
  project: DesignProject,
  content = 'https://sapira.ro',
): DesignQrLayer {
  const side = round2(Math.min(project.width, project.height) * (project.unit === 'mm' ? 0.3 : 0.22));
  return {
    id: makeDesignId('qr'),
    kind: 'qr',
    name: 'Cod QR',
    x: round2((project.width - side) / 2),
    y: round2((project.height - side) / 2),
    width: side,
    height: side,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    content,
    fgColor: '#141C2B',
    bgColor: '#FFFFFF',
    quietZone: true,
  };
}

export function createDefaultIconLayer(
  project: DesignProject,
  iconName: DesignIconName = 'phone',
  color = '#166851',
): DesignIconLayer {
  const side = round2(project.unit === 'mm' ? Math.max(5, Math.min(14, project.width * 0.08)) : 48);
  return {
    id: makeDesignId('ico'),
    kind: 'icon',
    name: DESIGN_VECTOR_ICONS[iconName].label.ro,
    x: round2((project.width - side) / 2),
    y: round2((project.height - side) / 2),
    width: side,
    height: side,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    iconName,
    color,
  };
}

export function loadBrandKit(): DesignBrandKit {
  try {
    const raw = window.localStorage.getItem(DESIGN_BRAND_KIT_KEY);
    if (!raw) return DEFAULT_BRAND_KIT;
    return { ...DEFAULT_BRAND_KIT, ...(JSON.parse(raw) as Partial<DesignBrandKit>) };
  } catch {
    return DEFAULT_BRAND_KIT;
  }
}

export function saveBrandKit(kit: DesignBrandKit): void {
  try {
    window.localStorage.setItem(DESIGN_BRAND_KIT_KEY, JSON.stringify(kit));
  } catch { /* ignore */ }
}

/** Applies Brand Kit palette and fonts cleanly to an artboard (non-destructive, undoable). */
export function applyBrandKitToArtboard(artboard: DesignArtboard, kit: DesignBrandKit): DesignArtboard {
  let shapeIdx = 0;
  let textIdx = 0;
  return {
    ...artboard,
    layers: artboard.layers.map((layer) => {
      if (layer.kind === 'shape') {
        shapeIdx += 1;
        const fill = layer.fill === 'transparent'
          ? 'transparent'
          : shapeIdx === 1
            ? kit.primaryColor
            : shapeIdx === 2
              ? kit.accentColor
              : kit.secondaryColor;
        return { ...layer, fill };
      }
      if (layer.kind === 'text') {
        textIdx += 1;
        return {
          ...layer,
          fontFamily: textIdx === 1 ? kit.headingFont : kit.bodyFont,
        };
      }
      if (layer.kind === 'qr') {
        return { ...layer, fgColor: kit.primaryColor };
      }
      if (layer.kind === 'icon') {
        return { ...layer, color: kit.secondaryColor };
      }
      return layer;
    }),
  };
}

export interface DesignPreflightFinding {
  code: 'TEXT_OUTSIDE_SAFE' | 'QR_OUTSIDE_SAFE' | 'LOW_IMAGE_DPI' | 'QR_LOW_CONTRAST' | 'EMPTY_ARTBOARD';
  severity: 'warning' | 'info';
  artboardIndex: number;
  layerId?: string;
  message: { ro: string; it: string; en: string };
}

function hexLuminance(hex: string): number {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0.5;
  const ch = [0, 2, 4].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/** Print & readability preflight check across all artboards. */
export function runDesignPreflight(project: DesignProject): DesignPreflightFinding[] {
  const findings: DesignPreflightFinding[] = [];
  const m = project.safeMargin;

  project.artboards.forEach((ab, abIdx) => {
    const visibleLayers = ab.layers.filter((l) => l.visible);
    if (visibleLayers.length === 0) {
      findings.push({
        code: 'EMPTY_ARTBOARD',
        severity: 'info',
        artboardIndex: abIdx,
        message: {
          ro: `Pagina „${ab.name}” nu are niciun strat vizibil.`,
          it: `La pagina "${ab.name}" è vuota.`,
          en: `Page "${ab.name}" has no visible layers.`,
        },
      });
      return;
    }

    for (const layer of visibleLayers) {
      if (m > 0 && (layer.kind === 'text' || layer.kind === 'qr')) {
        const outside =
          layer.x < m - 0.2 ||
          layer.y < m - 0.2 ||
          layer.x + layer.width > project.width - m + 0.2 ||
          layer.y + layer.height > project.height - m + 0.2;
        if (outside) {
          findings.push({
            code: layer.kind === 'qr' ? 'QR_OUTSIDE_SAFE' : 'TEXT_OUTSIDE_SAFE',
            severity: 'warning',
            artboardIndex: abIdx,
            layerId: layer.id,
            message: {
              ro: `„${layer.name}” (${ab.name}) depășește zona sigură — risc la tăiere.`,
              it: `"${layer.name}" (${ab.name}) supera l'area sicura.`,
              en: `"${layer.name}" (${ab.name}) extends outside the safe margin.`,
            },
          });
        }
      }

      if (layer.kind === 'image' && project.unit === 'mm' && layer.width > 0 && layer.height > 0) {
        const ppiX = (layer.naturalWidth / layer.width) * 25.4;
        const ppiY = (layer.naturalHeight / layer.height) * 25.4;
        const minPpi = Math.round(Math.min(ppiX, ppiY));
        if (minPpi < 240) {
          findings.push({
            code: 'LOW_IMAGE_DPI',
            severity: 'warning',
            artboardIndex: abIdx,
            layerId: layer.id,
            message: {
              ro: `Imaginea „${layer.name}” are ~${minPpi} PPI (recomandat ≥300 PPI la tipar).`,
              it: `L'immagine "${layer.name}" ha ~${minPpi} PPI (consigliato ≥300 PPI).`,
              en: `Image "${layer.name}" is ~${minPpi} PPI (≥300 PPI recommended for print).`,
            },
          });
        }
      }

      if (layer.kind === 'qr') {
        const bg = layer.bgColor === 'transparent' ? ab.background : layer.bgColor;
        const ratio = contrastRatio(layer.fgColor, bg);
        if (ratio < 3.5) {
          findings.push({
            code: 'QR_LOW_CONTRAST',
            severity: 'warning',
            artboardIndex: abIdx,
            layerId: layer.id,
            message: {
              ro: `Codul QR „${layer.name}” are contrast scăzut (${ratio.toFixed(1)}:1) — poate fi greu de scanat.`,
              it: `Il QR "${layer.name}" ha basso contrasto (${ratio.toFixed(1)}:1).`,
              en: `QR code "${layer.name}" has low contrast (${ratio.toFixed(1)}:1) — may fail to scan.`,
            },
          });
        }
      }
    }
  });

  return findings;
}

export interface DesignSnapGuide {
  axis: 'x' | 'y';
  pos: number;
}

/** Magnetic snap to artboard center, safe margins, and sibling layer edges/centers. */
export function computeDesignSnap(
  x: number,
  y: number,
  width: number,
  height: number,
  project: DesignProject,
  siblings: DesignLayer[],
  tolerance: number,
): { x: number; y: number; guides: DesignSnapGuide[] } {
  const xTargets = [0, project.safeMargin, project.width / 2, project.width - project.safeMargin, project.width];
  const yTargets = [0, project.safeMargin, project.height / 2, project.height - project.safeMargin, project.height];

  for (const s of siblings) {
    if (!s.visible) continue;
    xTargets.push(s.x, s.x + s.width / 2, s.x + s.width);
    yTargets.push(s.y, s.y + s.height / 2, s.y + s.height);
  }

  let bestDx = tolerance + 1;
  let snapX = x;
  let guideX: number | null = null;
  const xAnchors = [0, width / 2, width];
  for (const target of xTargets) {
    for (const anchor of xAnchors) {
      const dist = Math.abs(x + anchor - target);
      if (dist <= tolerance && dist < bestDx) {
        bestDx = dist;
        snapX = round2(target - anchor);
        guideX = target;
      }
    }
  }

  let bestDy = tolerance + 1;
  let snapY = y;
  let guideY: number | null = null;
  const yAnchors = [0, height / 2, height];
  for (const target of yTargets) {
    for (const anchor of yAnchors) {
      const dist = Math.abs(y + anchor - target);
      if (dist <= tolerance && dist < bestDy) {
        bestDy = dist;
        snapY = round2(target - anchor);
        guideY = target;
      }
    }
  }

  const guides: DesignSnapGuide[] = [];
  if (guideX !== null) guides.push({ axis: 'x', pos: guideX });
  if (guideY !== null) guides.push({ axis: 'y', pos: guideY });
  return { x: snapX, y: snapY, guides };
}

export interface A4ImpositionLayout {
  sheetWidthMm: number;
  sheetHeightMm: number;
  cols: number;
  rows: number;
  totalPerSheet: number;
  gapMm: number;
  startXMm: number;
  startYMm: number;
}

/** Computes multi-up tiling on A4 (210 × 297 mm) for small print formats like business cards, A6 flyers, vouchers. */
export function computeA4ImpositionLayout(project: DesignProject): A4ImpositionLayout | null {
  if (project.unit !== 'mm') return null;
  const sheetW = 210;
  const sheetH = 297;
  const margin = 8;
  const gap = 4;
  const availW = sheetW - margin * 2;
  const availH = sheetH - margin * 2;
  const cols = Math.floor((availW + gap) / (project.width + gap));
  const rows = Math.floor((availH + gap) / (project.height + gap));
  const totalPerSheet = cols * rows;
  if (totalPerSheet < 2) return null;
  const gridW = cols * project.width + (cols - 1) * gap;
  const gridH = rows * project.height + (rows - 1) * gap;
  return {
    sheetWidthMm: sheetW,
    sheetHeightMm: sheetH,
    cols,
    rows,
    totalPerSheet,
    gapMm: gap,
    startXMm: round2((sheetW - gridW) / 2),
    startYMm: round2((sheetH - gridH) / 2),
  };
}

export function createImageLayer(
  project: DesignProject,
  srcDataUrl: string,
  assetName: string,
  naturalWidth: number,
  naturalHeight: number,
): DesignImageLayer {
  const aspect = naturalWidth / Math.max(1, naturalHeight);
  const maxW = project.width * 0.55;
  const maxH = project.height * 0.55;
  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  return {
    id: makeDesignId('img'),
    kind: 'image',
    name: assetName.replace(/\.[^.]+$/, '').slice(0, 32) || 'Imagine',
    x: round2((project.width - w) / 2),
    y: round2((project.height - h) / 2),
    width: round2(w),
    height: round2(h),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    srcDataUrl,
    assetName,
    naturalWidth,
    naturalHeight,
    fit: 'cover',
    borderRadius: 0,
  };
}

export function alignLayerInArtboard(
  layer: DesignLayer,
  project: DesignProject,
  target: DesignAlignTarget,
): DesignLayer {
  const m = project.safeMargin;
  if (target === 'left') return { ...layer, x: m };
  if (target === 'right') return { ...layer, x: round2(project.width - m - layer.width) };
  if (target === 'center-x') return { ...layer, x: round2((project.width - layer.width) / 2) };
  if (target === 'top') return { ...layer, y: m };
  if (target === 'bottom') return { ...layer, y: round2(project.height - m - layer.height) };
  return { ...layer, y: round2((project.height - layer.height) / 2) };
}

export function reorderArtboardLayer(
  layers: DesignLayer[],
  layerId: string,
  direction: -1 | 1,
): DesignLayer[] {
  const idx = layers.findIndex((l) => l.id === layerId);
  const target = idx + direction;
  if (idx < 0 || target < 0 || target >= layers.length) return layers;
  const next = [...layers];
  const [item] = next.splice(idx, 1);
  next.splice(target, 0, item);
  return next;
}

export function serializeDesignProject(project: DesignProject): string {
  return JSON.stringify(project, null, 2);
}

export function parseDesignProject(raw: string): DesignProject {
  const data = JSON.parse(raw) as Partial<DesignProject>;
  if (!data || data.schemaVersion !== 1 || typeof data.id !== 'string' || !Array.isArray(data.artboards) || data.artboards.length === 0) {
    throw new Error('INVALID_SPDESIGN');
  }
  if (!Number.isFinite(data.width) || !Number.isFinite(data.height) || (data.width as number) <= 0 || (data.height as number) <= 0) {
    throw new Error('INVALID_DIMENSIONS');
  }
  return data as DesignProject;
}

export function loadDesignLibrary(): DesignProject[] {
  try {
    const raw = window.localStorage.getItem(DESIGN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && p.schemaVersion === 1 && typeof p.id === 'string' && Array.isArray(p.artboards));
  } catch {
    return [];
  }
}

export function saveDesignLibrary(projects: DesignProject[]): void {
  try {
    window.localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    /* localStorage quota exceeded — user can still export .spdesign */
  }
}
