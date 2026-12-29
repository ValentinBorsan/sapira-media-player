import type { CoverDesign } from './coverDesign';

export type CoverTargetProfile = 'generic' | 'kdp-ebook' | 'kdp-paperback';
export type KdpMode = 'ebook' | 'paperback';
export type KdpPaperStock = 'white' | 'cream' | 'standard-color' | 'premium-color';
export type KdpBarcodeMode = 'kdp-reserved' | 'author-provided';
export type PageCountSource = 'physical-plan' | 'estimated' | 'manual';

export const MM_PER_INCH = 25.4;

export const KDP_PROVIDER_RULES = {
  version: '2026-12-28',
  checkedDate: '2026-12-28',
  scope: 'LTR paperback wrap & Kindle marketing cover',
  sources: {
    paperback: 'https://kdp.amazon.com/en_US/help/topic/G201953020',
    calculator: 'https://kdp.amazon.com/it_IT/cover-calculator',
    barcode: 'https://kdp.amazon.com/en_US/help/topic/G5HDYGP4BXLX4RUW',
    kindleCover: 'https://kdp.amazon.com/en_US/help/topic/G6GTK3T3NUHKLEFX',
  },
} as const;

export const KDP_EBOOK_SPEC = {
  widthPx: 1600,
  heightPx: 2560,
  minWidthPx: 625,
  minHeightPx: 1000,
  aspectRatio: 1.6,
  dpi: 300,
  widthMm: (1600 / 300) * MM_PER_INCH,
  heightMm: (2560 / 300) * MM_PER_INCH,
} as const;

/** Official Amazon KDP Paperback bleed: 0.125 in = 3.175 mm on outer edges only (never between panels). */
export const KDP_PAPERBACK_BLEED_IN = 0.125;
export const KDP_PAPERBACK_BLEED_MM = KDP_PAPERBACK_BLEED_IN * MM_PER_INCH; // 3.175
/** Official Amazon KDP front/back safe margin inside trim: 0.125 in = 3.175 mm (0.25 in from outer bleed). */
export const KDP_PAPERBACK_SAFE_IN = 0.125;
export const KDP_PAPERBACK_SAFE_MM = KDP_PAPERBACK_SAFE_IN * MM_PER_INCH; // 3.175
/** Official Amazon KDP spine safe margin on each side of spine: 0.0625 in = 1.5875 mm. */
export const KDP_SPINE_SAFE_MARGIN_IN = 0.0625;
export const KDP_SPINE_SAFE_MARGIN_MM = KDP_SPINE_SAFE_MARGIN_IN * MM_PER_INCH; // 1.5875

/** Conservative rule: > 79 pages (i.e. >= 80) required for spine text unless confirmed by exact KDP template. */
export const KDP_CONSERVATIVE_MIN_SPINE_TEXT_PAGES = 80;
export const KDP_MIN_PAGES = 24;
export const KDP_MAX_PAGES = 828;

/** Official Amazon KDP ISBN barcode reservation on lower-right of back cover (2.0 x 1.2 in, 0.25 in margins). */
export const KDP_BARCODE_ZONE_MM = {
  widthMm: 2.0 * MM_PER_INCH,        // 50.8
  heightMm: 1.2 * MM_PER_INCH,       // 30.48
  marginBottomMm: 0.25 * MM_PER_INCH, // 6.35
  marginRightMm: 0.25 * MM_PER_INCH,  // 6.35
} as const;

/** Exact KDP paper thickness factors in inches per page (converted via 25.4 mm/in with no intermediate rounding). */
export const KDP_PAPER_CALIPER_IN: Record<KdpPaperStock, number> = {
  white: 0.002252,
  cream: 0.0025,
  'standard-color': 0.002252,
  'premium-color': 0.002347,
};

export const KDP_PAPER_CALIPER_MM: Record<KdpPaperStock, number> = {
  white: KDP_PAPER_CALIPER_IN.white * MM_PER_INCH,
  cream: KDP_PAPER_CALIPER_IN.cream * MM_PER_INCH,
  'standard-color': KDP_PAPER_CALIPER_IN['standard-color'] * MM_PER_INCH,
  'premium-color': KDP_PAPER_CALIPER_IN['premium-color'] * MM_PER_INCH,
};

export interface KdpSpineResult {
  pageCount: number;
  paper: KdpPaperStock;
  bleedMm: number;
  spineWidthMm: number;
  spineMarginEachSideMm: number;
  spineUsefulWidthMm: number;
  allowsSpineText: boolean;
  foldStartXMm: number;
  foldEndXMm: number;
  totalWidthMm: number;
  totalHeightMm: number;
}

export function clampKdpPageCount(pages: number): number {
  if (!Number.isFinite(pages)) return 120;
  return Math.max(KDP_MIN_PAGES, Math.min(KDP_MAX_PAGES, Math.round(pages)));
}

/** Exact KDP paperback wrap & spine geometry in mm without intermediate rounding. */
export function calculateKdpPaperbackSpec(
  trimWidthMm: number,
  trimHeightMm: number,
  pageCount: number,
  paper: KdpPaperStock,
): KdpSpineResult {
  const clamped = clampKdpPageCount(pageCount);
  const spineWidthMm = clamped * KDP_PAPER_CALIPER_IN[paper] * MM_PER_INCH;
  const bleedMm = KDP_PAPERBACK_BLEED_MM;
  const spineMarginEachSideMm = KDP_SPINE_SAFE_MARGIN_MM;
  const spineUsefulWidthMm = Math.max(0, spineWidthMm - spineMarginEachSideMm * 2);
  const foldStartXMm = bleedMm + trimWidthMm;
  const foldEndXMm = foldStartXMm + spineWidthMm;
  const totalWidthMm = trimWidthMm * 2 + spineWidthMm + bleedMm * 2;
  const totalHeightMm = trimHeightMm + bleedMm * 2;
  return {
    pageCount: clamped,
    paper,
    bleedMm,
    spineWidthMm,
    spineMarginEachSideMm,
    spineUsefulWidthMm,
    allowsSpineText: clamped > 79 && spineUsefulWidthMm > 0,
    foldStartXMm,
    foldEndXMm,
    totalWidthMm,
    totalHeightMm,
  };
}

export function applyKdpPaperbackToCover(
  current: CoverDesign,
  trimWidthMm: number,
  trimHeightMm: number,
  pageCount: number,
  paper: KdpPaperStock,
  pageCountSource: PageCountSource = 'manual',
  boundPagePlanFingerprint?: string,
): CoverDesign {
  const spec = calculateKdpPaperbackSpec(trimWidthMm, trimHeightMm, pageCount, paper);
  const sourceLabel = pageCountSource === 'physical-plan'
    ? `Amazon KDP (${paper}, ${spec.pageCount}p physical plan)`
    : `Amazon KDP (${paper}, ${spec.pageCount}p ${pageCountSource})`;
  return {
    ...current,
    mode: 'wrap',
    bleed: {
      leftMm: KDP_PAPERBACK_BLEED_MM,
      rightMm: KDP_PAPERBACK_BLEED_MM,
      topMm: KDP_PAPERBACK_BLEED_MM,
      bottomMm: KDP_PAPERBACK_BLEED_MM,
    },
    safeMm: KDP_PAPERBACK_SAFE_MM,
    spine: {
      mode: 'manual',
      widthMm: Number(spec.spineWidthMm.toFixed(4)),
      source: sourceLabel,
      needsReview: pageCountSource !== 'physical-plan',
      confirmedBySupplier: false,
      ...(boundPagePlanFingerprint ? { boundPagePlanFingerprint } : {}),
    },
  };
}

export function applyKdpEbookToCover(current: CoverDesign): CoverDesign {
  return {
    ...current,
    mode: 'front',
    bleed: null,
    safeMm: 5,
  };
}
