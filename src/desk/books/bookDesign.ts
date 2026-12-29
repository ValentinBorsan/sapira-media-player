export type BookDesignUnit = 'mm' | 'in';
export type BookBinding = 'unspecified' | 'paperback' | 'hardcover';
export type BookTextAlignment = 'left' | 'center' | 'right' | 'justify';

export interface PublicationDesign {
  version: 1;
  trimWidthUm: number;
  trimHeightUm: number;
  margins: { innerUm: number; outerUm: number; topUm: number; bottomUm: number };
  extraGutterUm: number;
  bleed: { innerUm: number; outerUm: number; topUm: number; bottomUm: number };
  binding: BookBinding;
  paperName: string;
  paperCaliperUm?: number;
  typography: {
    bodyFamily: string;
    bodySizePt: number;
    bodyLineHeight: number;
    bodyAlignment: BookTextAlignment;
    firstLineIndentUm: number;
    paragraphSpaceBeforeUm: number;
    paragraphSpaceAfterUm: number;
    titleFamily: string;
    chapterTitleSizePt: number;
    chapterTitleAlignment: Exclude<BookTextAlignment, 'justify'>;
    chapterTitleSpaceAfterUm: number;
  };
}

export interface BookDesignGeometry {
  textWidthUm: number;
  textHeightUm: number;
  extendedWidthUm: number;
  extendedHeightUm: number;
  textXUm: number;
  textYUm: number;
  effectiveInnerUm: number;
}

export const BOOK_FORMAT_PRESETS = [
  { id: 'mass-market', label: 'Mass market paperback · 4.25 × 6.87 in', widthUm: 107_950, heightUm: 174_498 },
  { id: 'pocket', label: 'Pocket · 110 × 180 mm', widthUm: 110_000, heightUm: 180_000 },
  { id: 'a6', label: 'A6 · 105 × 148 mm', widthUm: 105_000, heightUm: 148_000 },
  { id: 'b6', label: 'B6 · 125 × 176 mm', widthUm: 125_000, heightUm: 176_000 },
  { id: 'roman', label: 'Roman · 130 × 200 mm', widthUm: 130_000, heightUm: 200_000 },
  { id: '5x8', label: 'Trade paperback · 5 × 8 in', widthUm: 127_000, heightUm: 203_200 },
  { id: 'a5', label: 'A5 · 148 × 210 mm', widthUm: 148_000, heightUm: 210_000 },
  { id: 'digest', label: 'Digest · 5.5 × 8.5 in', widthUm: 139_700, heightUm: 215_900 },
  { id: 'royal', label: 'Royal · 156 × 234 mm', widthUm: 156_000, heightUm: 234_000 },
  { id: 'trade-6x9', label: 'Trade · 6 × 9 in', widthUm: 152_400, heightUm: 228_600 },
  { id: '7x10', label: 'Textbook · 7 × 10 in', widthUm: 177_800, heightUm: 254_000 },
  { id: 'b5', label: 'B5 · 176 × 250 mm', widthUm: 176_000, heightUm: 250_000 },
  { id: 'crown-quarto', label: 'Crown quarto · 189 × 246 mm', widthUm: 189_000, heightUm: 246_000 },
  { id: '8x10', label: 'Large format · 8 × 10 in', widthUm: 203_200, heightUm: 254_000 },
  { id: 'a4', label: 'A4 · 210 × 297 mm', widthUm: 210_000, heightUm: 297_000 },
  { id: 'letter', label: 'US Letter · 8.5 × 11 in', widthUm: 215_900, heightUm: 279_400 },
] as const;

export const DEFAULT_PUBLICATION_DESIGN: PublicationDesign = {
  version: 1,
  trimWidthUm: 148_000,
  trimHeightUm: 210_000,
  margins: { innerUm: 18_000, outerUm: 16_000, topUm: 18_000, bottomUm: 20_000 },
  extraGutterUm: 4_000,
  bleed: { innerUm: 0, outerUm: 0, topUm: 0, bottomUm: 0 },
  binding: 'unspecified',
  paperName: '',
  typography: {
    bodyFamily: 'Georgia', bodySizePt: 11, bodyLineHeight: 1.5, bodyAlignment: 'left',
    firstLineIndentUm: 5_000, paragraphSpaceBeforeUm: 0, paragraphSpaceAfterUm: 3_000,
    titleFamily: 'Georgia', chapterTitleSizePt: 24, chapterTitleAlignment: 'center', chapterTitleSpaceAfterUm: 10_000,
  },
};

export function mmToUm(mm: number): number { return Math.round(mm * 1_000); }
export function inchToUm(inches: number): number { return Math.round(inches * 25_400); }
export function umToMm(um: number): number { return um / 1_000; }
export function umToInch(um: number): number { return um / 25_400; }
export function ptToMm(points: number): number { return points * 25.4 / 72; }

export function parseLocalizedPhysical(value: string, unit: BookDesignUnit, language: string): number | null {
  let normalized = value.trim().replace(/\s+/g, '');
  if (!normalized) return null;
  const usesComma = language === 'ro' || language === 'it' || language === 'fr' || language === 'es' || language === 'de';
  if (normalized.includes(',') && normalized.includes('.')) {
    const decimalAt = Math.max(normalized.lastIndexOf(','), normalized.lastIndexOf('.'));
    normalized = normalized.slice(0, decimalAt).replace(/[.,]/g, '') + '.' + normalized.slice(decimalAt + 1).replace(/[.,]/g, '');
  } else if (normalized.includes(',')) {
    normalized = usesComma ? normalized.replace(',', '.') : normalized.replace(/,/g, '');
  }
  const number = Number(normalized);
  if (!Number.isFinite(number)) return null;
  return unit === 'mm' ? mmToUm(number) : inchToUm(number);
}

export function formatLocalizedPhysical(um: number, unit: BookDesignUnit, language: string): string {
  if (!Number.isFinite(um)) return '';
  const value = unit === 'mm' ? umToMm(um) : umToInch(um);
  return new Intl.NumberFormat(language, { maximumFractionDigits: unit === 'mm' ? 3 : 4 }).format(value);
}

export function getBookDesignErrors(design: PublicationDesign): string[] {
  if (!design || typeof design !== 'object') return ['structure'];
  const margins = design.margins;
  const bleed = design.bleed;
  const typography = design.typography;
  if (!margins || typeof margins !== 'object' || !bleed || typeof bleed !== 'object' || !typography || typeof typography !== 'object') return ['structure'];
  const errors: string[] = [];
  const trimMin = 50_000;
  const trimMax = 500_000;
  for (const [label, value] of [['trimWidthUm', design.trimWidthUm], ['trimHeightUm', design.trimHeightUm]] as const) {
    if (!Number.isSafeInteger(value) || value < trimMin || value > trimMax) errors.push(label);
  }
  const nonnegative = [
    margins.innerUm, margins.outerUm, margins.topUm, margins.bottomUm,
    design.extraGutterUm, bleed.innerUm, bleed.outerUm, bleed.topUm, bleed.bottomUm,
    typography.firstLineIndentUm, typography.paragraphSpaceBeforeUm,
    typography.paragraphSpaceAfterUm, typography.chapterTitleSpaceAfterUm,
  ];
  if (nonnegative.some((value) => !Number.isSafeInteger(value) || value < 0 || value > 100_000)) errors.push('measurements');
  const effectiveInner = margins.innerUm + design.extraGutterUm;
  if (effectiveInner + margins.outerUm >= design.trimWidthUm || margins.topUm + margins.bottomUm >= design.trimHeightUm) errors.push('text-area');
  if (!['unspecified', 'paperback', 'hardcover'].includes(design.binding)) errors.push('binding');
  if (typeof design.paperName !== 'string' || design.paperName.length > 120) errors.push('paper-name');
  if (design.paperCaliperUm !== undefined && (!Number.isSafeInteger(design.paperCaliperUm) || design.paperCaliperUm < 1 || design.paperCaliperUm > 5_000)) errors.push('paper-caliper');
  if (!typography || typeof typography.bodyFamily !== 'string' || !typography.bodyFamily || typography.bodyFamily.length > 160 || typeof typography.titleFamily !== 'string' || !typography.titleFamily || typography.titleFamily.length > 160) errors.push('font-family');
  if (!Number.isFinite(typography?.bodySizePt) || typography.bodySizePt < 6 || typography.bodySizePt > 96 || !Number.isFinite(typography?.chapterTitleSizePt) || typography.chapterTitleSizePt < 6 || typography.chapterTitleSizePt > 96) errors.push('font-size');
  if (!Number.isFinite(typography?.bodyLineHeight) || typography.bodyLineHeight < 1 || typography.bodyLineHeight > 3) errors.push('line-height');
  if (!['left', 'center', 'right', 'justify'].includes(typography?.bodyAlignment) || !['left', 'center', 'right'].includes(typography?.chapterTitleAlignment)) errors.push('alignment');
  return [...new Set(errors)];
}

export function validatePublicationDesign(value: unknown): PublicationDesign {
  if (!value || typeof value !== 'object') throw new Error('book-publication-design-invalid');
  const design = value as PublicationDesign;
  if (design.version !== 1 || !design.margins || !design.bleed || !design.typography || getBookDesignErrors(design).length) throw new Error('book-publication-design-invalid');
  return structuredClone(design);
}

export function calculateBookDesignGeometry(design: PublicationDesign, parity: 'recto' | 'verso' = 'recto'): BookDesignGeometry {
  const effectiveInnerUm = design.margins.innerUm + design.extraGutterUm;
  const textWidthUm = design.trimWidthUm - effectiveInnerUm - design.margins.outerUm;
  const textHeightUm = design.trimHeightUm - design.margins.topUm - design.margins.bottomUm;
  const innerBleed = parity === 'recto' ? design.bleed.innerUm : design.bleed.outerUm;
  const outerBleed = parity === 'recto' ? design.bleed.outerUm : design.bleed.innerUm;
  return {
    textWidthUm,
    textHeightUm,
    extendedWidthUm: design.trimWidthUm + innerBleed + outerBleed,
    extendedHeightUm: design.trimHeightUm + design.bleed.topUm + design.bleed.bottomUm,
    textXUm: parity === 'recto' ? effectiveInnerUm : design.margins.outerUm,
    textYUm: design.margins.topUm,
    effectiveInnerUm,
  };
}

export function resolveBookFormatPreset(widthUm: number, heightUm: number): string {
  return BOOK_FORMAT_PRESETS.find((item) => item.widthUm === widthUm && item.heightUm === heightUm)?.id || 'custom';
}
