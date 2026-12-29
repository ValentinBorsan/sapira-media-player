import {
  BOOK_FORMAT_PRESETS,
  DEFAULT_PUBLICATION_DESIGN,
  calculateBookDesignGeometry,
  type PublicationDesign,
} from './bookDesign';

export type BookProjectKind = 'literary' | 'coloring';

export const COLORING_SCHEMA_VERSION = 1 as const;
export const COLORING_MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB per file
export const COLORING_MAX_PIXELS = 48_000_000; // 48 MP decode-bomb guard
export const COLORING_MAX_DIMENSION_PX = 12_000;
export const COLORING_MAX_MATERIALS = 1000;
export const COLORING_MAX_COLLECTIONS = 200;
export const COLORING_MAX_IMPORT_ISSUES = 500;

export type ColoringMimeType = 'image/png' | 'image/jpeg' | 'image/webp';

export interface ColoringAsset {
  id: string;
  sha256: string;
  mime: ColoringMimeType;
  byteLength: number;
  rawWidthPx: number;
  rawHeightPx: number;
  /** Width after EXIF orientation (swapped for orientations 5..8). */
  widthPx: number;
  /** Height after EXIF orientation (swapped for orientations 5..8). */
  heightPx: number;
  exifOrientation?: number;
  hasAlpha: boolean | null;
  colorModel: string | null;
  /** Informative metadata DPI only; never treated as effective print PPI. */
  declaredDpiX: number | null;
  declaredDpiY: number | null;
  /** Original immutable bytes as base64 data URL (never re-encoded on import). */
  dataUrl: string;
  importedAt: number;
}

export interface ColoringCollection {
  id: string;
  name: string;
  order: number;
  createdAt: number;
}

export type ColoringDiagnosticStatus = 'READY' | 'ATTENTION' | 'UNAVAILABLE';

export interface ColoringDiagnostic {
  version: 1;
  status: ColoringDiagnosticStatus;
  codes: string[];
  /** Explicit orientation estimate assuming fit into Book Design useful area: px / (mm / 25.4). */
  estimatedPpiX: number | null;
  estimatedPpiY: number | null;
  usefulAreaWidthMm: number | null;
  usefulAreaHeightMm: number | null;
}

export type ColoringLineArtMode = 'none' | 'threshold' | 'outline';
export type ColoringWorkshopPreset = 'original' | 'clean-lineart' | 'crisp-ink' | 'soft-sketch' | 'photo-to-outline';

export interface ColoringCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ColoringEraseSpot {
  /** Normalized center X in post-crop/post-rotate image space (0..1). */
  x: number;
  /** Normalized center Y in post-crop/post-rotate image space (0..1). */
  y: number;
  /** Normalized radius relative to max(width, height) (0.002..0.15). */
  radius: number;
}

export interface ColoringEditRecipe {
  version: 1;
  preset: ColoringWorkshopPreset;
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  crop: ColoringCropRect | null;
  lineArtMode: ColoringLineArtMode;
  threshold: number;       // 40..235
  contrast: number;        // -50..100
  whiteClean: number;      // 0..100 (lifts off-white paper to #fff)
  inkBoost: number;        // 0..100 (darkens pale lines to #000)
  despeckle: boolean;      // removes isolated 1px black dust
  invert: boolean;
  transparentWhite: boolean;
  /** Optional non-destructive white spot-eraser circles (original bytes remain untouched). */
  eraseSpots?: ColoringEraseSpot[];
}

export const DEFAULT_COLORING_RECIPE: ColoringEditRecipe = {
  version: 1,
  preset: 'original',
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  crop: null,
  lineArtMode: 'none',
  threshold: 185,
  contrast: 0,
  whiteClean: 0,
  inkBoost: 0,
  despeckle: false,
  invert: false,
  transparentWhite: false,
};

export const COLORING_WORKSHOP_PRESETS: Record<ColoringWorkshopPreset, Omit<ColoringEditRecipe, 'version' | 'rotateDeg' | 'flipH' | 'flipV' | 'crop'>> = {
  original: { preset: 'original', lineArtMode: 'none', threshold: 185, contrast: 0, whiteClean: 0, inkBoost: 0, despeckle: false, invert: false, transparentWhite: false },
  'clean-lineart': { preset: 'clean-lineart', lineArtMode: 'threshold', threshold: 190, contrast: 25, whiteClean: 45, inkBoost: 30, despeckle: true, invert: false, transparentWhite: false },
  'crisp-ink': { preset: 'crisp-ink', lineArtMode: 'threshold', threshold: 165, contrast: 40, whiteClean: 55, inkBoost: 60, despeckle: true, invert: false, transparentWhite: false },
  'soft-sketch': { preset: 'soft-sketch', lineArtMode: 'none', threshold: 185, contrast: 28, whiteClean: 35, inkBoost: 25, despeckle: false, invert: false, transparentWhite: false },
  'photo-to-outline': { preset: 'photo-to-outline', lineArtMode: 'outline', threshold: 175, contrast: 20, whiteClean: 25, inkBoost: 45, despeckle: true, invert: false, transparentWhite: false },
};

export interface ColoringMaterial {
  id: string;
  assetRef: string;
  label: string;
  /** Sanitized basename only; never an absolute filesystem path. */
  originalFileName: string;
  collectionId: string | null;
  order: number;
  notes: string;
  /** Optional Phase 5.2 non-destructive Image Workshop edit recipe (original asset bytes stay immutable). */
  editRecipe?: ColoringEditRecipe;
  recipeRevision?: number;
  createdAt: number;
  updatedAt: number;
}

export type ColoringImportIssueCode =
  | 'EMPTY_FILE'
  | 'TOO_LARGE'
  | 'UNSUPPORTED_FORMAT'
  | 'CORRUPT_IMAGE'
  | 'DECODE_BOMB'
  | 'DECODE_FAILED';

export interface ColoringImportIssue {
  id: string;
  fileName: string;
  reasonCode: ColoringImportIssueCode;
  byteLength: number;
  detectedMime: string | null;
  status: 'unimported';
  createdAt: number;
}

export type ColoringPageKind =
  | 'illustration'
  | 'blank'
  | 'title'
  | 'copyright'
  | 'dedication'
  | 'instructions'
  | 'color-test';
export type ColoringBlankRole = 'manual' | 'generated-protection' | 'generated-recto-alignment';
export type ColoringPageFitMode = 'contain' | 'cover';
export type ColoringPageBorderStyle = 'none' | 'thin' | 'double' | 'rounded';
export type ColoringCaptionPosition = 'none' | 'top' | 'bottom';
export type ColoringTextAlign = 'left' | 'center' | 'right';
export type ColoringOverlayFontId = 'serif' | 'serif-bold' | 'serif-italic' | 'sans' | 'sans-bold';
export type ColoringOverlayBackdrop = 'none' | 'white-pill' | 'white-box';
export type ColoringColorTestShape = 'rounded' | 'square' | 'circle';

export interface ColoringTextOverlay {
  id: string;
  text: string;
  /** Normalized X center inside useful area (0..1, default 0.5). */
  xPct: number;
  /** Normalized Y center inside useful area from top (0..1, default 0.12). */
  yPct: number;
  fontSizePt: number;
  fontId: ColoringOverlayFontId;
  align: ColoringTextAlign;
  backdrop: ColoringOverlayBackdrop;
}

export type ColoringChapterStatus = 'planned' | 'in-progress' | 'complete';

export interface ColoringChapter {
  id: string;
  name: string;
  subtitle?: string;
  notes?: string;
  /** Author-declared editorial status; completely independent of validation and save state. */
  status?: ColoringChapterStatus;
  /** Desired recto-start policy (never auto-inserts blanks without explicit preview & confirm). */
  startOnRecto?: boolean;
  /** Optional stable ID of an explicit opening page inside this chapter. */
  openingPageId?: string | null;
  /** Canonical chapter sequence slot (0..K-1), preserved even when multiple empty chapters are adjacent. */
  order: number;
  /**
   * Explicit anchor for empty chapters (0 assigned pages):
   * - string: page ID immediately preceding this empty chapter
   * - null: before the first physical page (or ordered among leading empty chapters)
   * - undefined: positioned after previous chapter in canonical order
   */
  anchorAfterPageId?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ColoringBookPage {
  id: string;
  kind: ColoringPageKind;
  /** Stable reference to ColoringMaterial.id (never duplicates asset bytes). */
  materialId: string | null;
  /** Optional Phase 5.3.2 stable chapter membership (null/undefined = unassigned). */
  chapterId?: string | null;
  /** Provenance for blank pages; absent in legacy 5.3 projects (treated as 'manual'). */
  blankRole?: ColoringBlankRole;
  /** For generated protection blanks, stable ID of the associated recto illustration page. */
  associatedPageId?: string | null;
  fitMode: ColoringPageFitMode;
  /** Scale multiplier in percent (25..150, default 100). */
  scalePct: number;
  offsetXMm: number;
  offsetYMm: number;
  /** Page-specific non-destructive rotation override (0/90/180/270). */
  rotationDeg?: 0 | 90 | 180 | 270;
  borderStyle: ColoringPageBorderStyle;
  caption: string;
  captionPosition: ColoringCaptionPosition;
  /** Optional free-positioned vector text overlays (e.g., title or banner text on page 1). */
  textOverlays?: ColoringTextOverlay[];
  /** Author-controlled subtitle & body text for special text pages (title/copyright/dedication/instructions/color-test). */
  subtitle?: string;
  bodyText?: string;
  textAlign?: ColoringTextAlign;
  fontSizePt?: number;
  /** Color Test Page vector swatch configuration. */
  colorTestSwatches?: number;
  colorTestShape?: ColoringColorTestShape;
  showPageNumber: boolean;
  order: number;
  updatedAt: number;
}

export interface ColoringStudioData {
  version: typeof COLORING_SCHEMA_VERSION;
  assets: Record<string, ColoringAsset>;
  collections: ColoringCollection[];
  materials: ColoringMaterial[];
  importIssues: ColoringImportIssue[];
  /** Optional Phase 5.3 physical fixed-layout pages referencing materials by stable ID. */
  pages?: ColoringBookPage[];
  /** Optional Phase 5.3.2 author-planned chapters referencing contiguous spans in canonical page order. */
  chapters?: ColoringChapter[];
}

export interface InspectedColoringImage {
  mime: ColoringMimeType;
  byteLength: number;
  rawWidthPx: number;
  rawHeightPx: number;
  widthPx: number;
  heightPx: number;
  exifOrientation?: number;
  hasAlpha: boolean | null;
  colorModel: string | null;
  declaredDpiX: number | null;
  declaredDpiY: number | null;
}

export class ColoringImportError extends Error {
  constructor(
    public readonly reasonCode: ColoringImportIssueCode,
    public readonly detectedMime: string | null = null,
    detail?: string,
  ) {
    super(detail ? `${reasonCode}:${detail}` : reasonCode);
    this.name = 'ColoringImportError';
  }
}

export function emptyColoringStudioData(): ColoringStudioData {
  return {
    version: COLORING_SCHEMA_VERSION,
    assets: {},
    collections: [],
    materials: [],
    importIssues: [],
  };
}

/** Creates a valid 4.1 PublicationDesign tailored for coloring books (default A4 portrait, generous safe margins). */
export function makeDefaultColoringDesign(
  presetId: string = 'a4',
  orientation: 'portrait' | 'landscape' = 'portrait',
): PublicationDesign {
  const preset = BOOK_FORMAT_PRESETS.find((p) => p.id === presetId) || BOOK_FORMAT_PRESETS.find((p) => p.id === 'a4')!;
  const w = orientation === 'landscape' ? Math.max(preset.widthUm, preset.heightUm) : Math.min(preset.widthUm, preset.heightUm);
  const h = orientation === 'landscape' ? Math.min(preset.widthUm, preset.heightUm) : Math.max(preset.widthUm, preset.heightUm);
  return {
    ...structuredClone(DEFAULT_PUBLICATION_DESIGN),
    trimWidthUm: w,
    trimHeightUm: h,
    margins: { innerUm: 15_000, outerUm: 15_000, topUm: 15_000, bottomUm: 15_000 },
    extraGutterUm: 3_000,
    bleed: { innerUm: 0, outerUm: 0, topUm: 0, bottomUm: 0 },
  };
}

export function sanitizeColoringFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() || 'illustration';
  const cleaned = base.replace(/[^\p{L}\p{N} ._-]/gu, '_').replace(/^\.+/, '').trim().slice(0, 140);
  return cleaned || 'illustration';
}

export function defaultMaterialLabel(fileName: string): string {
  return sanitizeColoringFileName(fileName).replace(/\.[^.]+$/, '').trim() || 'Illustration';
}

export async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('web-crypto-sha256-unavailable');
  }
  const digest = await subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function bytesToDataUrl(bytes: Uint8Array, mime: ColoringMimeType): string {
  if (typeof Buffer !== 'undefined') {
    return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function sniffOtherMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'application/pdf';
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  if (bytes.length >= 4 && ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) || (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))) return 'image/tiff';
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, Math.min(256, bytes.length))).trimStart();
  if (/^<\?xml|^<svg\b/i.test(head) && /<svg\b/i.test(head)) return 'image/svg+xml';
  return null;
}

function parsePng(bytes: Uint8Array): InspectedColoringImage {
  if (bytes.length < 33) throw new ColoringImportError('CORRUPT_IMAGE', 'image/png', 'truncated-png');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // IHDR must be first chunk at offset 8
  const ihdrLen = view.getUint32(8, false);
  const ihdrType = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (ihdrLen !== 13 || ihdrType !== 'IHDR') {
    throw new ColoringImportError('CORRUPT_IMAGE', 'image/png', 'invalid-ihdr');
  }
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  const colorType = bytes[25];
  if (width === 0 || height === 0) throw new ColoringImportError('CORRUPT_IMAGE', 'image/png', 'zero-dimensions');
  if (width > COLORING_MAX_DIMENSION_PX || height > COLORING_MAX_DIMENSION_PX || width * height > COLORING_MAX_PIXELS) {
    throw new ColoringImportError('DECODE_BOMB', 'image/png', `${width}x${height}`);
  }

  let hasTrns = false;
  let dpiX: number | null = null;
  let dpiY: number | null = null;
  let sawIend = false;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len = view.getUint32(offset, false);
    if (offset + 12 + len > bytes.length) break;
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    if (type === 'tRNS') hasTrns = true;
    if (type === 'pHYs' && len === 9) {
      const ppuX = view.getUint32(offset + 8, false);
      const ppuY = view.getUint32(offset + 12, false);
      const unit = bytes[offset + 16];
      if (unit === 1 && ppuX > 0 && ppuY > 0) {
        dpiX = Math.round(ppuX * 0.0254);
        dpiY = Math.round(ppuY * 0.0254);
      }
    }
    if (type === 'IEND') {
      sawIend = true;
      break;
    }
    offset += 12 + len;
  }
  if (!sawIend) throw new ColoringImportError('CORRUPT_IMAGE', 'image/png', 'missing-iend');

  const colorModelMap: Record<number, string> = {
    0: 'Grayscale',
    2: 'RGB',
    3: 'Indexed',
    4: 'Grayscale+Alpha',
    6: 'RGBA',
  };
  const hasAlpha = colorType === 4 || colorType === 6 || hasTrns;

  return {
    mime: 'image/png',
    byteLength: bytes.byteLength,
    rawWidthPx: width,
    rawHeightPx: height,
    widthPx: width,
    heightPx: height,
    hasAlpha,
    colorModel: colorModelMap[colorType] ?? null,
    declaredDpiX: dpiX,
    declaredDpiY: dpiY,
  };
}

function parseExifOrientation(bytes: Uint8Array, start: number, length: number): number | undefined {
  if (length < 14 || start + length > bytes.length) return undefined;
  const sig = String.fromCharCode(bytes[start], bytes[start + 1], bytes[start + 2], bytes[start + 3]);
  if (sig !== 'Exif') return undefined;
  const tiff = start + 6;
  if (tiff + 8 > bytes.length) return undefined;
  const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
  const big = bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d;
  if (!little && !big) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ifdOff = view.getUint32(tiff + 4, little);
  const dirStart = tiff + ifdOff;
  if (dirStart + 2 > bytes.length) return undefined;
  const count = view.getUint16(dirStart, little);
  for (let i = 0; i < count; i++) {
    const entry = dirStart + 2 + i * 12;
    if (entry + 12 > bytes.length) break;
    const tag = view.getUint16(entry, little);
    if (tag === 0x0112) {
      const val = view.getUint16(entry + 8, little);
      if (val >= 1 && val <= 8) return val;
    }
  }
  return undefined;
}

function parseJpeg(bytes: Uint8Array): InspectedColoringImage {
  if (bytes.length < 16) throw new ColoringImportError('CORRUPT_IMAGE', 'image/jpeg', 'truncated-jpeg');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  let rawWidth = 0;
  let rawHeight = 0;
  let components = 3;
  let exifOrientation: number | undefined;
  let dpiX: number | null = null;
  let dpiY: number | null = null;

  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (offset + 2 > bytes.length) break;
    const segLen = view.getUint16(offset, false);
    if (segLen < 2 || offset + segLen > bytes.length) break;
    const segStart = offset + 2;

    if (marker === 0xe0 && segLen >= 16) {
      // JFIF APP0
      const id = String.fromCharCode(bytes[segStart], bytes[segStart + 1], bytes[segStart + 2], bytes[segStart + 3]);
      if (id === 'JFIF') {
        const units = bytes[segStart + 7];
        const xd = view.getUint16(segStart + 8, false);
        const yd = view.getUint16(segStart + 10, false);
        if (units === 1 && xd > 0 && yd > 0) {
          dpiX = xd;
          dpiY = yd;
        } else if (units === 2 && xd > 0 && yd > 0) {
          dpiX = Math.round(xd * 2.54);
          dpiY = Math.round(yd * 2.54);
        }
      }
    } else if (marker === 0xe1 && exifOrientation === undefined) {
      exifOrientation = parseExifOrientation(bytes, segStart, segLen - 2);
    } else if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (segLen >= 8) {
        rawHeight = view.getUint16(segStart + 1, false);
        rawWidth = view.getUint16(segStart + 3, false);
        components = bytes[segStart + 5];
      }
    }
    offset += segLen;
  }

  if (rawWidth <= 0 || rawHeight <= 0) {
    throw new ColoringImportError('CORRUPT_IMAGE', 'image/jpeg', 'missing-sof');
  }
  if (rawWidth > COLORING_MAX_DIMENSION_PX || rawHeight > COLORING_MAX_DIMENSION_PX || rawWidth * rawHeight > COLORING_MAX_PIXELS) {
    throw new ColoringImportError('DECODE_BOMB', 'image/jpeg', `${rawWidth}x${rawHeight}`);
  }

  const swap = exifOrientation !== undefined && exifOrientation >= 5 && exifOrientation <= 8;
  return {
    mime: 'image/jpeg',
    byteLength: bytes.byteLength,
    rawWidthPx: rawWidth,
    rawHeightPx: rawHeight,
    widthPx: swap ? rawHeight : rawWidth,
    heightPx: swap ? rawWidth : rawHeight,
    exifOrientation,
    hasAlpha: false,
    colorModel: components === 1 ? 'Grayscale' : components === 4 ? 'CMYK' : 'RGB',
    declaredDpiX: dpiX,
    declaredDpiY: dpiY,
  };
}

function parseWebp(bytes: Uint8Array): InspectedColoringImage {
  if (bytes.length < 30) throw new ColoringImportError('CORRUPT_IMAGE', 'image/webp', 'truncated-webp');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fourcc = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  let width = 0;
  let height = 0;
  let hasAlpha: boolean | null = false;

  if (fourcc === 'VP8X' && bytes.length >= 30) {
    const flags = bytes[20];
    hasAlpha = Boolean(flags & 0x10);
    width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
  } else if (fourcc === 'VP8L' && bytes.length >= 25 && bytes[20] === 0x2f) {
    const bits = view.getUint32(21, true);
    width = (bits & 0x3fff) + 1;
    height = ((bits >>> 14) & 0x3fff) + 1;
    hasAlpha = Boolean((bits >>> 28) & 1);
  } else if (fourcc === 'VP8 ' && bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
    width = view.getUint16(26, true) & 0x3fff;
    height = view.getUint16(28, true) & 0x3fff;
    hasAlpha = false;
  } else {
    throw new ColoringImportError('CORRUPT_IMAGE', 'image/webp', 'invalid-webp-chunk');
  }

  if (width <= 0 || height <= 0) {
    throw new ColoringImportError('CORRUPT_IMAGE', 'image/webp', 'zero-dimensions');
  }
  if (width > COLORING_MAX_DIMENSION_PX || height > COLORING_MAX_DIMENSION_PX || width * height > COLORING_MAX_PIXELS) {
    throw new ColoringImportError('DECODE_BOMB', 'image/webp', `${width}x${height}`);
  }

  return {
    mime: 'image/webp',
    byteLength: bytes.byteLength,
    rawWidthPx: width,
    rawHeightPx: height,
    widthPx: width,
    heightPx: height,
    hasAlpha,
    colorModel: hasAlpha ? 'RGBA' : 'RGB',
    declaredDpiX: null,
    declaredDpiY: null,
  };
}

/**
 * Validates magic bytes, size/pixel limits, and extracts measured metadata without ever trusting file extensions.
 * Supports PNG, JPEG & WebP; TIFF/SVG/PDF/GIF are explicitly rejected as UNSUPPORTED_FORMAT.
 */
export function sniffAndInspectColoringBytes(bytes: Uint8Array): InspectedColoringImage {
  if (!bytes || bytes.byteLength === 0) {
    throw new ColoringImportError('EMPTY_FILE', null);
  }
  if (bytes.byteLength > COLORING_MAX_FILE_BYTES) {
    throw new ColoringImportError('TOO_LARGE', sniffOtherMime(bytes), `${bytes.byteLength}`);
  }
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  if (isPng) return parsePng(bytes);

  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (isJpeg) return parseJpeg(bytes);

  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  if (isWebp) return parseWebp(bytes);

  throw new ColoringImportError('UNSUPPORTED_FORMAT', sniffOtherMime(bytes));
}

/**
 * Evaluates orientation-only material diagnostic against the active Book Design useful area.
 * Explicitly computes estimated PPI as `px / (mm / 25.4)` on BOTH axes — never claims "print ready".
 */
export function evaluateColoringDiagnostic(
  asset: ColoringAsset | undefined,
  design?: PublicationDesign,
): ColoringDiagnostic {
  if (!asset) {
    return {
      version: 1,
      status: 'UNAVAILABLE',
      codes: ['ASSET_MISSING'],
      estimatedPpiX: null,
      estimatedPpiY: null,
      usefulAreaWidthMm: null,
      usefulAreaHeightMm: null,
    };
  }

  const effectiveDesign = design || makeDefaultColoringDesign('a4');
  const geom = calculateBookDesignGeometry(effectiveDesign, 'recto');
  const usefulWmm = Math.max(1, geom.textWidthUm / 1000);
  const usefulHmm = Math.max(1, geom.textHeightUm / 1000);

  // Fit image proportionally inside the useful area to compute realistic orientation estimate
  const imgAspect = asset.widthPx / Math.max(1, asset.heightPx);
  const boxAspect = usefulWmm / usefulHmm;
  const placedWmm = imgAspect >= boxAspect ? usefulWmm : usefulHmm * imgAspect;
  const placedHmm = imgAspect >= boxAspect ? usefulWmm / imgAspect : usefulHmm;

  const estPpiX = Math.round(asset.widthPx / (placedWmm / 25.4));
  const estPpiY = Math.round(asset.heightPx / (placedHmm / 25.4));
  const minEst = Math.min(estPpiX, estPpiY);

  const codes: string[] = [];
  let status: ColoringDiagnosticStatus = 'READY';

  if (minEst < 150) {
    status = 'ATTENTION';
    codes.push('LOW_RESOLUTION_ESTIMATE');
  } else if (minEst < 250) {
    status = 'ATTENTION';
    codes.push('MODERATE_RESOLUTION_ESTIMATE');
  } else {
    codes.push('DECODED_OK');
  }
  if (asset.hasAlpha) codes.push('HAS_ALPHA');

  return {
    version: 1,
    status,
    codes,
    estimatedPpiX: estPpiX,
    estimatedPpiY: estPpiY,
    usefulAreaWidthMm: Math.round(usefulWmm * 10) / 10,
    usefulAreaHeightMm: Math.round(usefulHmm * 10) / 10,
  };
}

export function findColoringAssetByHash(data: ColoringStudioData, sha256: string): ColoringAsset | null {
  for (const asset of Object.values(data.assets)) {
    if (asset.sha256 === sha256) return asset;
  }
  return null;
}

/** Pure garbage collection: removes any asset no longer referenced by any material. */
export function pruneUnusedColoringAssets(data: ColoringStudioData): ColoringStudioData {
  const used = new Set(data.materials.map((m) => m.assetRef));
  const nextAssets: Record<string, ColoringAsset> = {};
  for (const [id, asset] of Object.entries(data.assets)) {
    if (used.has(id)) nextAssets[id] = asset;
  }
  return { ...data, assets: nextAssets };
}

export function addColoringMaterial(
  data: ColoringStudioData,
  asset: ColoringAsset,
  meta: { originalFileName: string; label?: string; collectionId?: string | null; notes?: string },
): { data: ColoringStudioData; material: ColoringMaterial; reusedExistingAsset: boolean } {
  const existing = findColoringAssetByHash(data, asset.sha256);
  const chosenAsset = existing || asset;
  const now = Date.now();
  const maxOrder = data.materials.reduce((m, item) => Math.max(m, item.order), -1);
  const cleanFileName = sanitizeColoringFileName(meta.originalFileName);
  const material: ColoringMaterial = {
    id: crypto.randomUUID(),
    assetRef: chosenAsset.id,
    label: (meta.label || defaultMaterialLabel(cleanFileName)).trim().slice(0, 160) || 'Illustration',
    originalFileName: cleanFileName,
    collectionId: meta.collectionId && data.collections.some((c) => c.id === meta.collectionId) ? meta.collectionId : null,
    order: maxOrder + 1,
    notes: (meta.notes || '').slice(0, 2000),
    createdAt: now,
    updatedAt: now,
  };
  const nextAssets = existing ? data.assets : { ...data.assets, [chosenAsset.id]: chosenAsset };
  return {
    data: {
      ...data,
      assets: nextAssets,
      materials: [...data.materials, material],
    },
    material,
    reusedExistingAsset: Boolean(existing),
  };
}

/** Replaces a material's underlying asset atomically while keeping materialId, order, and collection stable. */
export function replaceColoringMaterialAsset(
  data: ColoringStudioData,
  materialId: string,
  newAsset: ColoringAsset,
  options?: { originalFileName?: string; renameTo?: string },
): ColoringStudioData {
  if (!data.materials.some((m) => m.id === materialId)) return data;
  const existing = findColoringAssetByHash(data, newAsset.sha256);
  const chosenAsset = existing || newAsset;
  const nextAssets = existing ? { ...data.assets } : { ...data.assets, [chosenAsset.id]: chosenAsset };
  const nextMaterials = data.materials.map((m) => {
    if (m.id !== materialId) return m;
    return {
      ...m,
      assetRef: chosenAsset.id,
      originalFileName: options?.originalFileName ? sanitizeColoringFileName(options.originalFileName) : m.originalFileName,
      label: options?.renameTo?.trim() ? options.renameTo.trim().slice(0, 160) : m.label,
      updatedAt: Date.now(),
    };
  });
  return pruneUnusedColoringAssets({ ...data, assets: nextAssets, materials: nextMaterials });
}

export function updateColoringMaterial(
  data: ColoringStudioData,
  materialId: string,
  patch: Partial<Pick<ColoringMaterial, 'label' | 'notes' | 'collectionId'>>,
): ColoringStudioData {
  return {
    ...data,
    materials: data.materials.map((m) => {
      if (m.id !== materialId) return m;
      const nextCollection =
        patch.collectionId === undefined
          ? m.collectionId
          : patch.collectionId && data.collections.some((c) => c.id === patch.collectionId)
            ? patch.collectionId
            : null;
      return {
        ...m,
        label: patch.label !== undefined ? patch.label.slice(0, 160) : m.label,
        notes: patch.notes !== undefined ? patch.notes.slice(0, 2000) : m.notes,
        collectionId: nextCollection,
        updatedAt: Date.now(),
      };
    }),
  };
}

export function removeColoringMaterials(data: ColoringStudioData, materialIds: string[]): ColoringStudioData {
  const drop = new Set(materialIds);
  const remaining = data.materials
    .filter((m) => !drop.has(m.id))
    .map((m, idx) => ({ ...m, order: idx }));
  const pages = data.pages
    ? data.pages.map((p) => (p.materialId && drop.has(p.materialId) ? { ...p, materialId: null, updatedAt: Date.now() } : p))
    : undefined;
  return pruneUnusedColoringAssets({ ...data, materials: remaining, ...(pages ? { pages } : {}) });
}

export function moveColoringMaterialsToCollection(
  data: ColoringStudioData,
  materialIds: string[],
  collectionId: string | null,
): ColoringStudioData {
  const validCol = collectionId && data.collections.some((c) => c.id === collectionId) ? collectionId : null;
  const targets = new Set(materialIds);
  const now = Date.now();
  return {
    ...data,
    materials: data.materials.map((m) => (targets.has(m.id) ? { ...m, collectionId: validCol, updatedAt: now } : m)),
  };
}

export function reorderColoringMaterials(
  data: ColoringStudioData,
  draggedId: string,
  targetId: string,
): ColoringStudioData {
  if (draggedId === targetId) return data;
  const ordered = [...data.materials].sort((a, b) => a.order - b.order);
  const from = ordered.findIndex((m) => m.id === draggedId);
  const to = ordered.findIndex((m) => m.id === targetId);
  if (from < 0 || to < 0) return data;
  const [moved] = ordered.splice(from, 1);
  ordered.splice(to, 0, moved);
  return {
    ...data,
    materials: ordered.map((m, idx) => ({ ...m, order: idx })),
  };
}

export function createColoringCollection(data: ColoringStudioData, name: string): { data: ColoringStudioData; collection: ColoringCollection } {
  const clean = name.trim().slice(0, 100);
  if (!clean) throw new Error('coloring-collection-empty-name');
  const collection: ColoringCollection = {
    id: crypto.randomUUID(),
    name: clean,
    order: data.collections.length,
    createdAt: Date.now(),
  };
  return {
    data: { ...data, collections: [...data.collections, collection] },
    collection,
  };
}

export function renameColoringCollection(data: ColoringStudioData, collectionId: string, name: string): ColoringStudioData {
  const clean = name.trim().slice(0, 100);
  if (!clean) return data;
  return {
    ...data,
    collections: data.collections.map((c) => (c.id === collectionId ? { ...c, name: clean } : c)),
  };
}

export function reorderColoringCollections(data: ColoringStudioData, collectionId: string, delta: -1 | 1): ColoringStudioData {
  const ordered = [...data.collections].sort((a, b) => a.order - b.order);
  const idx = ordered.findIndex((c) => c.id === collectionId);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= ordered.length) return data;
  [ordered[idx], ordered[nextIdx]] = [ordered[nextIdx], ordered[idx]];
  return {
    ...data,
    collections: ordered.map((c, i) => ({ ...c, order: i })),
  };
}

/** Deletes a collection and safely moves all its materials to Unclassified (collectionId: null). */
export function deleteColoringCollection(data: ColoringStudioData, collectionId: string): ColoringStudioData {
  const collections = data.collections
    .filter((c) => c.id !== collectionId)
    .map((c, idx) => ({ ...c, order: idx }));
  const materials = data.materials.map((m) =>
    m.collectionId === collectionId ? { ...m, collectionId: null, updatedAt: Date.now() } : m,
  );
  return { ...data, collections, materials };
}

export function addColoringImportIssue(
  data: ColoringStudioData,
  issue: Omit<ColoringImportIssue, 'id' | 'status' | 'createdAt'>,
): ColoringStudioData {
  const record: ColoringImportIssue = {
    id: crypto.randomUUID(),
    fileName: sanitizeColoringFileName(issue.fileName),
    reasonCode: issue.reasonCode,
    byteLength: Math.max(0, Number(issue.byteLength) || 0),
    detectedMime: issue.detectedMime,
    status: 'unimported',
    createdAt: Date.now(),
  };
  return {
    ...data,
    importIssues: [record, ...data.importIssues].slice(0, COLORING_MAX_IMPORT_ISSUES),
  };
}

export function dismissColoringImportIssue(data: ColoringStudioData, issueId: string): ColoringStudioData {
  return {
    ...data,
    importIssues: data.importIssues.filter((i) => i.id !== issueId),
  };
}

/** Natural Unicode-aware comparison for sorting material labels ("Page 2" before "Page 10"). */
export function compareMaterialNamesNatural(a: string, b: string, locale = 'ro'): number {
  return a.localeCompare(b, locale, { numeric: true, sensitivity: 'base' });
}

export function normalizeUnicodeSearch(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function isColoringRecipeIdentity(recipe?: ColoringEditRecipe | null): boolean {
  if (!recipe) return true;
  return (
    recipe.rotateDeg === 0 &&
    !recipe.flipH &&
    !recipe.flipV &&
    !recipe.crop &&
    recipe.lineArtMode === 'none' &&
    recipe.contrast === 0 &&
    recipe.whiteClean === 0 &&
    recipe.inkBoost === 0 &&
    !recipe.despeckle &&
    !recipe.invert &&
    !recipe.transparentWhite &&
    (!recipe.eraseSpots || recipe.eraseSpots.length === 0)
  );
}

export function validateColoringCropRect(crop: ColoringCropRect | null | undefined): boolean {
  if (!crop) return true;
  return (
    Number.isFinite(crop.x) &&
    Number.isFinite(crop.y) &&
    Number.isFinite(crop.width) &&
    Number.isFinite(crop.height) &&
    crop.x >= 0 &&
    crop.y >= 0 &&
    crop.width >= 0.05 &&
    crop.height >= 0.05 &&
    crop.x + crop.width <= 1.0001 &&
    crop.y + crop.height <= 1.0001
  );
}

export function applyColoringRecipeToMaterial(
  data: ColoringStudioData,
  materialId: string,
  recipe: ColoringEditRecipe,
): ColoringStudioData {
  if (!validateColoringCropRect(recipe.crop)) throw new Error('coloring-recipe-invalid-crop');
  const now = Date.now();
  return {
    ...data,
    materials: data.materials.map((m) =>
      m.id === materialId
        ? {
            ...m,
            editRecipe: structuredClone(recipe),
            recipeRevision: (m.recipeRevision || 0) + 1,
            updatedAt: now,
          }
        : m,
    ),
  };
}

export function resetColoringMaterialRecipe(data: ColoringStudioData, materialId: string): ColoringStudioData {
  const now = Date.now();
  return {
    ...data,
    materials: data.materials.map((m) =>
      m.id === materialId
        ? {
            ...m,
            editRecipe: structuredClone(DEFAULT_COLORING_RECIPE),
            recipeRevision: (m.recipeRevision || 0) + 1,
            updatedAt: now,
          }
        : m,
    ),
  };
}

export function batchApplyColoringRecipe(
  data: ColoringStudioData,
  materialIds: string[],
  tonalPatch: Partial<Omit<ColoringEditRecipe, 'version' | 'rotateDeg' | 'flipH' | 'flipV' | 'crop'>>,
): ColoringStudioData {
  const targets = new Set(materialIds);
  const now = Date.now();
  return {
    ...data,
    materials: data.materials.map((m) => {
      if (!targets.has(m.id)) return m;
      const base = m.editRecipe || DEFAULT_COLORING_RECIPE;
      return {
        ...m,
        editRecipe: { ...base, ...tonalPatch, version: 1 },
        recipeRevision: (m.recipeRevision || 0) + 1,
        updatedAt: now,
      };
    }),
  };
}

export function isSpecialTextPageKind(kind: ColoringPageKind): boolean {
  return kind === 'title' || kind === 'copyright' || kind === 'dedication' || kind === 'instructions';
}

export function getBlankRole(page: ColoringBookPage): ColoringBlankRole {
  return page.blankRole || 'manual';
}

export function makeColoringPage(
  kind: ColoringPageKind,
  order: number,
  materialId: string | null = null,
  caption = '',
  extra?: Partial<Pick<ColoringBookPage, 'blankRole' | 'associatedPageId' | 'subtitle' | 'bodyText' | 'textAlign' | 'fontSizePt'>>,
): ColoringBookPage {
  return {
    id: crypto.randomUUID(),
    kind,
    materialId: kind === 'illustration' ? materialId : null,
    ...(kind === 'blank' ? { blankRole: extra?.blankRole || 'manual', associatedPageId: extra?.associatedPageId ?? null } : {}),
    fitMode: 'contain',
    scalePct: 100,
    offsetXMm: 0,
    offsetYMm: 0,
    rotationDeg: 0,
    borderStyle: 'none',
    caption,
    captionPosition: isSpecialTextPageKind(kind) ? 'top' : 'none',
    ...(isSpecialTextPageKind(kind)
      ? {
          subtitle: extra?.subtitle || '',
          bodyText: extra?.bodyText || '',
          textAlign: extra?.textAlign || (kind === 'title' || kind === 'dedication' ? 'center' : 'left'),
          fontSizePt: extra?.fontSizePt || (kind === 'title' ? 24 : 12),
        }
      : {}),
    ...(kind === 'color-test'
      ? {
          subtitle: extra?.subtitle || '',
          colorTestSwatches: 16,
          colorTestShape: 'rounded' as ColoringColorTestShape,
        }
      : {}),
    showPageNumber: kind === 'illustration',
    order,
    updatedAt: Date.now(),
  };
}

export function isColorTestPageKind(kind: ColoringPageKind): boolean {
  return kind === 'color-test';
}

export function addColoringTextOverlay(
  data: ColoringStudioData,
  pageId: string,
  overlay: Partial<Omit<ColoringTextOverlay, 'id'>>,
): { data: ColoringStudioData; overlay: ColoringTextOverlay } {
  const item: ColoringTextOverlay = {
    id: crypto.randomUUID(),
    text: (overlay.text ?? 'Titlu').slice(0, 240),
    xPct: Math.max(0.05, Math.min(0.95, Number(overlay.xPct ?? 0.5))),
    yPct: Math.max(0.04, Math.min(0.96, Number(overlay.yPct ?? 0.12))),
    fontSizePt: Math.max(10, Math.min(72, Math.round(Number(overlay.fontSizePt ?? 26)))),
    fontId: overlay.fontId || 'serif-bold',
    align: overlay.align || 'center',
    backdrop: overlay.backdrop || 'none',
  };
  const pages = (data.pages || []).map((p) =>
    p.id === pageId
      ? { ...p, textOverlays: [...(p.textOverlays || []), item], updatedAt: Date.now() }
      : p,
  );
  return { data: { ...data, pages }, overlay: item };
}

export function updateColoringTextOverlay(
  data: ColoringStudioData,
  pageId: string,
  overlayId: string,
  patch: Partial<Omit<ColoringTextOverlay, 'id'>>,
): ColoringStudioData {
  const pages = (data.pages || []).map((p) => {
    if (p.id !== pageId) return p;
    const nextOverlays = (p.textOverlays || []).map((ov) =>
      ov.id === overlayId
        ? {
            ...ov,
            ...patch,
            text: patch.text !== undefined ? patch.text.slice(0, 240) : ov.text,
            xPct: patch.xPct !== undefined ? Math.max(0.05, Math.min(0.95, Number(patch.xPct))) : ov.xPct,
            yPct: patch.yPct !== undefined ? Math.max(0.04, Math.min(0.96, Number(patch.yPct))) : ov.yPct,
            fontSizePt: patch.fontSizePt !== undefined ? Math.max(10, Math.min(72, Math.round(Number(patch.fontSizePt)))) : ov.fontSizePt,
          }
        : ov,
    );
    return { ...p, textOverlays: nextOverlays, updatedAt: Date.now() };
  });
  return { ...data, pages };
}

export function removeColoringTextOverlay(
  data: ColoringStudioData,
  pageId: string,
  overlayId: string,
): ColoringStudioData {
  const pages = (data.pages || []).map((p) =>
    p.id === pageId
      ? { ...p, textOverlays: (p.textOverlays || []).filter((ov) => ov.id !== overlayId), updatedAt: Date.now() }
      : p,
  );
  return { ...data, pages };
}

/** Applies a clean, book-wide page numbering rule (never places numbers on blank pages). */
export function applySmartPageNumbering(
  data: ColoringStudioData,
  options: { hideFirstPage: boolean; hideSpecialPages: boolean; showOnIllustrations: boolean },
): ColoringStudioData {
  const ordered = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  const now = Date.now();
  const nextPages = ordered.map((p, idx) => {
    let show = false;
    if (p.kind === 'blank') {
      show = false;
    } else if (idx === 0 && options.hideFirstPage) {
      show = false;
    } else if (p.kind === 'illustration') {
      show = options.showOnIllustrations;
    } else {
      show = !options.hideSpecialPages;
    }
    return show === p.showPageNumber ? p : { ...p, showPageNumber: show, updatedAt: now };
  });
  return { ...data, pages: nextPages };
}

export function addColoringPage(
  data: ColoringStudioData,
  kind: ColoringPageKind,
  materialId: string | null = null,
  insertIndex?: number,
): { data: ColoringStudioData; page: ColoringBookPage } {
  const current = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  const idx = insertIndex !== undefined ? Math.max(0, Math.min(current.length, insertIndex)) : current.length;
  const page = makeColoringPage(kind, idx, materialId);
  current.splice(idx, 0, page);
  const reindexed = current.map((p, i) => ({ ...p, order: i }));
  return { data: { ...data, pages: reindexed }, page };
}

export function updateColoringPage(
  data: ColoringStudioData,
  pageId: string,
  patch: Partial<Omit<ColoringBookPage, 'id' | 'order'>>,
): ColoringStudioData {
  const pages = (data.pages || []).map((p) => {
    if (p.id !== pageId) return p;
    return {
      ...p,
      ...patch,
      scalePct: patch.scalePct !== undefined ? Math.max(25, Math.min(150, Math.round(patch.scalePct))) : p.scalePct,
      offsetXMm: patch.offsetXMm !== undefined ? Math.max(-150, Math.min(150, Number(patch.offsetXMm) || 0)) : p.offsetXMm,
      offsetYMm: patch.offsetYMm !== undefined ? Math.max(-150, Math.min(150, Number(patch.offsetYMm) || 0)) : p.offsetYMm,
      rotationDeg: patch.rotationDeg !== undefined ? ([0, 90, 180, 270].includes(patch.rotationDeg) ? patch.rotationDeg : 0) : p.rotationDeg,
      caption: patch.caption !== undefined ? patch.caption.slice(0, 200) : p.caption,
      subtitle: patch.subtitle !== undefined ? patch.subtitle.slice(0, 240) : p.subtitle,
      bodyText: patch.bodyText !== undefined ? patch.bodyText.slice(0, 4000) : p.bodyText,
      fontSizePt: patch.fontSizePt !== undefined ? Math.max(8, Math.min(48, Math.round(patch.fontSizePt))) : p.fontSizePt,
      updatedAt: Date.now(),
    };
  });
  return { ...data, pages };
}

export function removeColoringPage(data: ColoringStudioData, pageId: string): ColoringStudioData {
  const pages = [...(data.pages || [])]
    .sort((a, b) => a.order - b.order)
    .filter((p) => p.id !== pageId)
    .map((p, idx) => ({ ...p, order: idx }));
  return { ...data, pages };
}

export function duplicateColoringPage(data: ColoringStudioData, pageId: string): { data: ColoringStudioData; page: ColoringBookPage | null } {
  const current = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  const idx = current.findIndex((p) => p.id === pageId);
  if (idx < 0) return { data, page: null };
  const copy: ColoringBookPage = { ...structuredClone(current[idx]), id: crypto.randomUUID(), updatedAt: Date.now() };
  current.splice(idx + 1, 0, copy);
  return { data: { ...data, pages: current.map((p, i) => ({ ...p, order: i })) }, page: copy };
}

export function reorderColoringPages(data: ColoringStudioData, draggedId: string, targetId: string): ColoringStudioData {
  if (draggedId === targetId) return data;
  const ordered = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  const from = ordered.findIndex((p) => p.id === draggedId);
  const to = ordered.findIndex((p) => p.id === targetId);
  if (from < 0 || to < 0) return data;
  const [moved] = ordered.splice(from, 1);
  ordered.splice(to, 0, moved);
  return { ...data, pages: ordered.map((p, i) => ({ ...p, order: i })) };
}

/**
 * Explicit user action to build physical pages from selected materials.
 * When `singleSided` is true, inserts a blank verso page after each illustration to prevent marker bleed-through.
 */
export function populatePagesFromMaterials(
  data: ColoringStudioData,
  materialIds: string[],
  options: { singleSided: boolean; includeTitlePage?: boolean; titleText?: string; append?: boolean },
): ColoringStudioData {
  const base = options.append ? [...(data.pages || [])].sort((a, b) => a.order - b.order) : [];
  if (options.includeTitlePage && !options.append) {
    base.push(makeColoringPage('title', base.length, null, options.titleText || ''));
    if (options.singleSided) base.push(makeColoringPage('blank', base.length, null));
  }
  const validIds = new Set(data.materials.map((m) => m.id));
  for (const matId of materialIds) {
    if (!validIds.has(matId)) continue;
    const artPage = makeColoringPage('illustration', base.length, matId);
    base.push(artPage);
    if (options.singleSided) {
      base.push(
        makeColoringPage('blank', base.length, null, '', {
          blankRole: 'generated-protection',
          associatedPageId: artPage.id,
        }),
      );
    }
  }
  return { ...data, pages: base.map((p, i) => ({ ...p, order: i })) };
}

export interface ColoringSpreadPair {
  spreadIndex: number;
  left: { page: ColoringBookPage; pageIndex: number } | null;
  right: { page: ColoringBookPage; pageIndex: number } | null;
}

/**
 * Computes canonical physical spreads:
 * - Page 1 (index 0) is always Recto on the right (left is non-physical inside-cover placeholder = null).
 * - Subsequent spreads pair even Verso (left) with odd Recto (right): (p2, p3), (p4, p5)...
 */
export function computeColoringSpreads(pages: ColoringBookPage[]): ColoringSpreadPair[] {
  const ordered = [...pages].sort((a, b) => a.order - b.order);
  if (ordered.length === 0) return [];
  const spreads: ColoringSpreadPair[] = [
    { spreadIndex: 0, left: null, right: { page: ordered[0], pageIndex: 0 } },
  ];
  for (let i = 1; i < ordered.length; i += 2) {
    spreads.push({
      spreadIndex: spreads.length,
      left: { page: ordered[i], pageIndex: i },
      right: ordered[i + 1] ? { page: ordered[i + 1], pageIndex: i + 1 } : null,
    });
  }
  return spreads;
}

/** Returns IDs of generated protection blanks whose associated illustration is missing or not immediately preceding on recto. */
export function detectOrphanGeneratedBlanks(pages: ColoringBookPage[]): string[] {
  const ordered = [...pages].sort((a, b) => a.order - b.order);
  const orphans: string[] = [];
  ordered.forEach((p, idx) => {
    if (p.kind !== 'blank' || p.blankRole !== 'generated-protection') return;
    const prev = idx > 0 ? ordered[idx - 1] : null;
    const isEvenVerso = (idx + 1) % 2 === 0;
    const validPrev =
      prev &&
      prev.kind === 'illustration' &&
      (!p.associatedPageId || p.associatedPageId === prev.id);
    if (!isEvenVerso || !validPrev) {
      orphans.push(p.id);
    }
  });
  return orphans;
}

/** Expands a selection to include immediately following associated generated-protection blanks when keepPairsTogether is enabled. Never pulls manual blanks. */
function expandSelectionWithGeneratedPairs(ordered: ColoringBookPage[], selectedIds: string[], keepPairsTogether: boolean): Set<string> {
  const set = new Set(selectedIds);
  if (!keepPairsTogether) return set;
  for (let i = 0; i < ordered.length - 1; i++) {
    const curr = ordered[i];
    const next = ordered[i + 1];
    if (
      set.has(curr.id) &&
      curr.kind === 'illustration' &&
      next.kind === 'blank' &&
      next.blankRole === 'generated-protection' &&
      (!next.associatedPageId || next.associatedPageId === curr.id)
    ) {
      set.add(next.id);
    }
  }
  return set;
}

/** Reorders one or more pages preserving relative order and optionally keeping generated protection pairs attached. */
export function reorderColoringPagesWithPairs(
  data: ColoringStudioData,
  selectedIds: string[],
  targetId: string,
  keepPairsTogether = true,
): ColoringStudioData {
  const ordered = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  if (!selectedIds.length || !ordered.some((p) => p.id === targetId)) return data;
  const movingSet = expandSelectionWithGeneratedPairs(ordered, selectedIds, keepPairsTogether);
  if (movingSet.has(targetId)) return data;

  const moving = ordered.filter((p) => movingSet.has(p.id));
  const remaining = ordered.filter((p) => !movingSet.has(p.id));
  const targetIdx = remaining.findIndex((p) => p.id === targetId);
  if (targetIdx < 0) return data;

  const origFirstIdx = ordered.findIndex((p) => movingSet.has(p.id));
  const origTargetIdx = ordered.findIndex((p) => p.id === targetId);
  const insertAt = origFirstIdx < origTargetIdx ? targetIdx + 1 : targetIdx;
  remaining.splice(insertAt, 0, ...moving);

  return { ...data, pages: remaining.map((p, i) => ({ ...p, order: i })) };
}

/** Duplicates selected pages (preserving generated pair associations on cloned pairs with fresh stable IDs). */
export function duplicateColoringPagesWithPairs(
  data: ColoringStudioData,
  selectedIds: string[],
  keepPairsTogether = true,
): { data: ColoringStudioData; duplicatedIds: string[] } {
  const ordered = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  if (!selectedIds.length) return { data, duplicatedIds: [] };
  const targetSet = expandSelectionWithGeneratedPairs(ordered, selectedIds, keepPairsTogether);
  const toClone = ordered.filter((p) => targetSet.has(p.id));
  if (!toClone.length) return { data, duplicatedIds: [] };

  const idMap = new Map<string, string>();
  for (const p of toClone) idMap.set(p.id, crypto.randomUUID());

  const now = Date.now();
  const clones: ColoringBookPage[] = toClone.map((p) => ({
    ...structuredClone(p),
    id: idMap.get(p.id)!,
    associatedPageId: p.associatedPageId ? (idMap.get(p.associatedPageId) || null) : p.associatedPageId,
    updatedAt: now,
  }));

  const lastIdx = ordered.reduce((acc, p, idx) => (targetSet.has(p.id) ? idx : acc), -1);
  const next = [...ordered];
  next.splice(lastIdx + 1, 0, ...clones);
  return {
    data: { ...data, pages: next.map((p, i) => ({ ...p, order: i })) },
    duplicatedIds: clones.map((c) => c.id),
  };
}

export interface SmartVersoOptions {
  scope: 'all' | 'selected';
  selectedPageIds?: string[];
  ensureProtectionVerso: boolean;
  alignIllustrationsToRecto: boolean;
}

export interface SmartVersoInsertion {
  afterPageIndex: number;
  newPageNumber: number;
  role: 'generated-protection' | 'generated-recto-alignment';
  forPageId: string;
}

export interface SmartVersoConflict {
  pageId: string;
  pageNumber: number;
  reason: 'illustration-on-verso-without-alignment';
}

export interface SmartVersoPreview {
  beforeCount: number;
  afterCount: number;
  insertions: SmartVersoInsertion[];
  alreadySatisfied: number;
  satisfiedByManualBlank: number;
  conflicts: SmartVersoConflict[];
  orphanGeneratedBlanks: string[];
  outsideScopeParityChanged: boolean;
  resultPages: ColoringBookPage[];
}

/**
 * Pure, deterministic, idempotent Smart Verso simulator.
 * - Never deletes or relabels manual blanks (manual blanks may satisfy adjacency while staying manual).
 * - Protection verso is physically the immediate even reverse of its preceding odd/recto illustration.
 * - Flags conflicts explicitly if an illustration is on an even/verso page while recto alignment is disabled.
 */
export function simulateSmartVerso(data: ColoringStudioData, options: SmartVersoOptions): SmartVersoPreview {
  const ordered = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  const scopeSet =
    options.scope === 'selected' ? new Set(options.selectedPageIds || []) : new Set(ordered.map((p) => p.id));

  const out: ColoringBookPage[] = [];
  const insertions: SmartVersoInsertion[] = [];
  const conflicts: SmartVersoConflict[] = [];
  let alreadySatisfied = 0;
  let satisfiedByManualBlank = 0;
  let outsideScopeParityChanged = false;

  for (let i = 0; i < ordered.length; i++) {
    const page = ordered[i];
    const inScope = scopeSet.has(page.id);
    const currentParityBefore = (i + 1) % 2;

    if (inScope && page.kind === 'illustration') {
      const nextPhysNum = out.length + 1;
      const isEvenVerso = nextPhysNum % 2 === 0;

      if (isEvenVerso) {
        if (options.alignIllustrationsToRecto) {
          const alignBlank = makeColoringPage('blank', out.length, null, '', {
            blankRole: 'generated-recto-alignment',
            associatedPageId: page.id,
          });
          out.push(alignBlank);
          insertions.push({
            afterPageIndex: i - 1,
            newPageNumber: out.length,
            role: 'generated-recto-alignment',
            forPageId: page.id,
          });
        } else if (options.ensureProtectionVerso) {
          conflicts.push({
            pageId: page.id,
            pageNumber: nextPhysNum,
            reason: 'illustration-on-verso-without-alignment',
          });
        }
      }

      out.push(page);
      const placedNum = out.length;

      // Protection verso applies when the illustration sits on an odd/recto page
      if (options.ensureProtectionVerso && placedNum % 2 === 1) {
        const nextExisting = ordered[i + 1];
        if (nextExisting && nextExisting.kind === 'blank') {
          alreadySatisfied++;
          if (getBlankRole(nextExisting) === 'manual') {
            satisfiedByManualBlank++;
          }
        } else {
          const protBlank = makeColoringPage('blank', out.length, null, '', {
            blankRole: 'generated-protection',
            associatedPageId: page.id,
          });
          out.push(protBlank);
          insertions.push({
            afterPageIndex: i,
            newPageNumber: out.length,
            role: 'generated-protection',
            forPageId: page.id,
          });
        }
      }
    } else {
      out.push(page);
      if (!inScope && (out.length % 2) !== currentParityBefore) {
        outsideScopeParityChanged = true;
      }
    }
  }

  const reindexed = out.map((p, idx) => ({ ...p, order: idx }));
  return {
    beforeCount: ordered.length,
    afterCount: reindexed.length,
    insertions,
    alreadySatisfied,
    satisfiedByManualBlank,
    conflicts,
    orphanGeneratedBlanks: detectOrphanGeneratedBlanks(reindexed),
    outsideScopeParityChanged,
    resultPages: reindexed,
  };
}

export function applySmartVerso(data: ColoringStudioData, options: SmartVersoOptions): { data: ColoringStudioData; preview: SmartVersoPreview } {
  const preview = simulateSmartVerso(data, options);
  if (preview.insertions.length === 0) return { data, preview };
  return { data: { ...data, pages: preview.resultPages }, preview };
}

export interface BatchCompositionPatch {
  fitMode?: ColoringPageFitMode;
  scalePct?: number;
  resetOffsets?: boolean;
  rotationDeg?: 0 | 90 | 180 | 270;
  borderStyle?: ColoringPageBorderStyle;
  showPageNumber?: boolean;
}

/** Applies placement/style changes to selected illustration pages atomically, skipping blanks/special pages. */
export function batchUpdateIllustrationPages(
  data: ColoringStudioData,
  pageIds: string[],
  patch: BatchCompositionPatch,
  overwriteIndividualOverrides: boolean,
): { data: ColoringStudioData; affectedCount: number; skippedCount: number } {
  const targetSet = new Set(pageIds);
  let affectedCount = 0;
  let skippedCount = 0;
  const now = Date.now();

  const pages = (data.pages || []).map((p) => {
    if (!targetSet.has(p.id)) return p;
    if (p.kind !== 'illustration') {
      skippedCount++;
      return p;
    }
    const hasCustomPlacement = p.scalePct !== 100 || p.offsetXMm !== 0 || p.offsetYMm !== 0 || (p.rotationDeg || 0) !== 0;
    if (!overwriteIndividualOverrides && hasCustomPlacement) {
      skippedCount++;
      return p;
    }
    affectedCount++;
    return {
      ...p,
      ...(patch.fitMode !== undefined ? { fitMode: patch.fitMode } : {}),
      ...(patch.scalePct !== undefined ? { scalePct: Math.max(25, Math.min(150, Math.round(patch.scalePct))) } : {}),
      ...(patch.resetOffsets ? { offsetXMm: 0, offsetYMm: 0 } : {}),
      ...(patch.rotationDeg !== undefined ? { rotationDeg: patch.rotationDeg } : {}),
      ...(patch.borderStyle !== undefined ? { borderStyle: patch.borderStyle } : {}),
      ...(patch.showPageNumber !== undefined ? { showPageNumber: patch.showPageNumber } : {}),
      updatedAt: now,
    };
  });

  return { data: { ...data, pages }, affectedCount, skippedCount };
}

/** Estimates whether a special text page's content overflows the physical useful area height. */
export function estimateSpecialPageOverflow(page: ColoringBookPage, design?: PublicationDesign): boolean {
  if (!isSpecialTextPageKind(page.kind)) return false;
  const effectiveDesign = design || makeDefaultColoringDesign('a4');
  const geom = calculateBookDesignGeometry(effectiveDesign, 'recto');
  const usefulWpt = (geom.textWidthUm / 1000) * (72 / 25.4);
  const usefulHpt = (geom.textHeightUm / 1000) * (72 / 25.4);
  const fontSize = page.fontSizePt || (page.kind === 'title' ? 24 : 12);
  const avgCharW = fontSize * 0.52;
  const charsPerLine = Math.max(12, Math.floor(usefulWpt / avgCharW));
  const combined = [page.caption, page.subtitle || '', page.bodyText || ''].filter(Boolean).join('\n\n');
  let lines = 0;
  for (const para of combined.split('\n')) {
    lines += Math.max(1, Math.ceil(para.length / charsPerLine));
  }
  const neededH = lines * fontSize * 1.45 + (page.kind === 'title' ? 80 : 20);
  return neededH > usefulHpt;
}

/** Inserts a blank verso page after every illustration page that isn't already followed by a blank page. */
export function ensureSingleSidedBlankVersos(data: ColoringStudioData): ColoringStudioData {
  const ordered = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  const next: ColoringBookPage[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const p = ordered[i];
    next.push(p);
    const nextP = ordered[i + 1];
    if ((p.kind === 'illustration' || p.kind === 'title') && (!nextP || nextP.kind !== 'blank')) {
      next.push(makeColoringPage('blank', next.length, null));
    }
  }
  return { ...data, pages: next.map((p, i) => ({ ...p, order: i })) };
}

export function removeBlankColoringPages(data: ColoringStudioData): ColoringStudioData {
  const next = [...(data.pages || [])]
    .sort((a, b) => a.order - b.order)
    .filter((p) => p.kind !== 'blank')
    .map((p, i) => ({ ...p, order: i }));
  return { ...data, pages: next };
}

export interface ColoringPagePhysicalMetrics {
  pageNumber: number;
  parity: 'recto' | 'verso';
  trimWidthMm: number;
  trimHeightMm: number;
  usefulXMm: number;
  usefulYMm: number;
  usefulWidthMm: number;
  usefulHeightMm: number;
  placedWidthMm: number | null;
  placedHeightMm: number | null;
  effectivePpiX: number | null;
  effectivePpiY: number | null;
}

/** Computes exact physical page geometry & true placed Effective PPI for a fixed coloring page. */
export function computeColoringPagePhysicalMetrics(
  page: ColoringBookPage,
  data: ColoringStudioData,
  design: PublicationDesign | undefined,
  pageIndex: number,
): ColoringPagePhysicalMetrics {
  const effectiveDesign = design || makeDefaultColoringDesign('a4');
  const parity: 'recto' | 'verso' = (pageIndex + 1) % 2 === 1 ? 'recto' : 'verso';
  const geom = calculateBookDesignGeometry(effectiveDesign, parity);
  const trimWidthMm = effectiveDesign.trimWidthUm / 1000;
  const trimHeightMm = effectiveDesign.trimHeightUm / 1000;
  const usefulXMm = geom.textXUm / 1000;
  const usefulYMm = geom.textYUm / 1000;
  const usefulWidthMm = Math.max(1, geom.textWidthUm / 1000);
  const usefulHeightMm = Math.max(1, geom.textHeightUm / 1000);

  if (page.kind !== 'illustration' || !page.materialId) {
    return {
      pageNumber: pageIndex + 1,
      parity,
      trimWidthMm,
      trimHeightMm,
      usefulXMm,
      usefulYMm,
      usefulWidthMm,
      usefulHeightMm,
      placedWidthMm: null,
      placedHeightMm: null,
      effectivePpiX: null,
      effectivePpiY: null,
    };
  }

  const mat = data.materials.find((m) => m.id === page.materialId);
  const asset = mat ? data.assets[mat.assetRef] : undefined;
  if (!asset) {
    return {
      pageNumber: pageIndex + 1,
      parity,
      trimWidthMm,
      trimHeightMm,
      usefulXMm,
      usefulYMm,
      usefulWidthMm,
      usefulHeightMm,
      placedWidthMm: null,
      placedHeightMm: null,
      effectivePpiX: null,
      effectivePpiY: null,
    };
  }

  const totalRot = ((mat?.editRecipe?.rotateDeg || 0) + (page.rotationDeg || 0)) % 360;
  const swap = totalRot === 90 || totalRot === 270;
  const cropW = mat?.editRecipe?.crop ? mat.editRecipe.crop.width : 1;
  const cropH = mat?.editRecipe?.crop ? mat.editRecipe.crop.height : 1;
  const effPxW = Math.max(1, Math.round((swap ? asset.heightPx * cropH : asset.widthPx * cropW)));
  const effPxH = Math.max(1, Math.round((swap ? asset.widthPx * cropW : asset.heightPx * cropH)));

  const imgAspect = effPxW / effPxH;
  const pad = page.borderStyle === 'none' ? 0 : 16 * 25.4 / 72;
  const caption = page.captionPosition !== 'none' && page.caption.trim() ? 22 * 25.4 / 72 : 0;
  const boxW = Math.max(10*25.4/72, usefulWidthMm-pad);
  const boxH = Math.max(10*25.4/72, usefulHeightMm-pad-caption);
  const boxAspect = boxW / boxH;
  const baseW = page.fitMode === 'cover'
    ? (imgAspect >= boxAspect ? boxH * imgAspect : boxW)
    : (imgAspect >= boxAspect ? boxW : boxH * imgAspect);
  const baseH = page.fitMode === 'cover'
    ? (imgAspect >= boxAspect ? boxH : boxW / imgAspect)
    : (imgAspect >= boxAspect ? boxW / imgAspect : boxH);

  const factor = Math.max(0.25, Math.min(1.5, page.scalePct / 100));
  const placedWidthMm = Math.round(baseW * factor * 10) / 10;
  const placedHeightMm = Math.round(baseH * factor * 10) / 10;

  return {
    pageNumber: pageIndex + 1,
    parity,
    trimWidthMm,
    trimHeightMm,
    usefulXMm,
    usefulYMm,
    usefulWidthMm,
    usefulHeightMm,
    placedWidthMm,
    placedHeightMm,
    effectivePpiX: Math.round(effPxW / (placedWidthMm / 25.4)),
    effectivePpiY: Math.round(effPxH / (placedHeightMm / 25.4)),
  };
}

/** Validates ColoringStudioData on .spb import/load; rejects dangling refs, invalid data URLs, and path traversal. */
export function validateColoringStudioData(input: unknown): ColoringStudioData {
  if (!input || typeof input !== 'object') throw new Error('book-coloring-invalid');
  const raw = input as Partial<ColoringStudioData>;
  if (raw.version !== COLORING_SCHEMA_VERSION) throw new Error('book-coloring-version');
  if (!raw.assets || typeof raw.assets !== 'object' || Array.isArray(raw.assets)) throw new Error('book-coloring-assets-invalid');
  if (!Array.isArray(raw.collections) || raw.collections.length > COLORING_MAX_COLLECTIONS) throw new Error('book-coloring-collections-invalid');
  if (!Array.isArray(raw.materials) || raw.materials.length > COLORING_MAX_MATERIALS) throw new Error('book-coloring-materials-invalid');
  const rawIssues = Array.isArray(raw.importIssues) ? raw.importIssues : [];
  if (rawIssues.length > COLORING_MAX_IMPORT_ISSUES) throw new Error('book-coloring-issues-invalid');

  const assets: Record<string, ColoringAsset> = {};
  for (const [key, item] of Object.entries(raw.assets)) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      item.id !== key ||
      !/^[\w-]{1,160}$/.test(item.id) ||
      typeof item.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(item.sha256) ||
      (item.mime !== 'image/png' && item.mime !== 'image/jpeg' && item.mime !== 'image/webp') ||
      !Number.isSafeInteger(item.byteLength) ||
      item.byteLength <= 0 ||
      item.byteLength > COLORING_MAX_FILE_BYTES ||
      !Number.isSafeInteger(item.widthPx) ||
      item.widthPx <= 0 ||
      item.widthPx > COLORING_MAX_DIMENSION_PX ||
      !Number.isSafeInteger(item.heightPx) ||
      item.heightPx <= 0 ||
      item.heightPx > COLORING_MAX_DIMENSION_PX ||
      typeof item.dataUrl !== 'string' ||
      !/^data:image\/(png|jpeg|webp);base64,/i.test(item.dataUrl)
    ) {
      throw new Error('book-coloring-asset-invalid');
    }
    assets[key] = {
      ...item,
      rawWidthPx: Number.isSafeInteger(item.rawWidthPx) && item.rawWidthPx > 0 ? item.rawWidthPx : item.widthPx,
      rawHeightPx: Number.isSafeInteger(item.rawHeightPx) && item.rawHeightPx > 0 ? item.rawHeightPx : item.heightPx,
    };
  }

  const colIds = new Set<string>();
  const collections: ColoringCollection[] = raw.collections.map((c, idx) => {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !/^[\w-]{1,160}$/.test(c.id) || colIds.has(c.id) || typeof c.name !== 'string' || !c.name.trim()) {
      throw new Error('book-coloring-collection-invalid');
    }
    colIds.add(c.id);
    return {
      id: c.id,
      name: c.name.trim().slice(0, 100),
      order: Number.isSafeInteger(c.order) ? c.order : idx,
      createdAt: Number(c.createdAt) || 0,
    };
  });

  const matIds = new Set<string>();
  const materials: ColoringMaterial[] = raw.materials.map((m, idx) => {
    if (
      !m ||
      typeof m !== 'object' ||
      typeof m.id !== 'string' ||
      !/^[\w-]{1,160}$/.test(m.id) ||
      matIds.has(m.id) ||
      typeof m.assetRef !== 'string' ||
      !assets[m.assetRef] ||
      typeof m.label !== 'string' ||
      typeof m.originalFileName !== 'string' ||
      /[\\/]|\.\./.test(m.originalFileName)
    ) {
      throw new Error('book-coloring-material-invalid');
    }
    if (m.collectionId !== null && m.collectionId !== undefined && !colIds.has(m.collectionId)) {
      throw new Error('book-coloring-collection-ref-invalid');
    }
    matIds.add(m.id);
    let editRecipe: ColoringEditRecipe | undefined;
    if (m.editRecipe !== undefined) {
      const r = m.editRecipe as Partial<ColoringEditRecipe>;
      if (
        !r ||
        r.version !== 1 ||
        ![0, 90, 180, 270].includes(r.rotateDeg as number) ||
        !['none', 'threshold', 'outline'].includes(r.lineArtMode || 'none') ||
        !validateColoringCropRect(r.crop ?? null)
      ) {
        throw new Error('book-coloring-recipe-invalid');
      }
      const rawSpots = Array.isArray(r.eraseSpots) ? r.eraseSpots : undefined;
      const eraseSpots = rawSpots
        ?.filter(
          (s): s is ColoringEraseSpot =>
            Boolean(s) &&
            Number.isFinite(s.x) &&
            Number.isFinite(s.y) &&
            Number.isFinite(s.radius) &&
            s.x >= 0 &&
            s.x <= 1 &&
            s.y >= 0 &&
            s.y <= 1 &&
            s.radius >= 0.002 &&
            s.radius <= 0.15,
        )
        .slice(0, 500)
        .map((s) => ({ x: s.x, y: s.y, radius: s.radius }));
      editRecipe = {
        ...DEFAULT_COLORING_RECIPE,
        ...r,
        version: 1,
        threshold: Math.max(40, Math.min(235, Number(r.threshold) || 185)),
        contrast: Math.max(-50, Math.min(100, Number(r.contrast) || 0)),
        whiteClean: Math.max(0, Math.min(100, Number(r.whiteClean) || 0)),
        inkBoost: Math.max(0, Math.min(100, Number(r.inkBoost) || 0)),
        crop: r.crop ? { ...r.crop } : null,
        ...(eraseSpots && eraseSpots.length > 0 ? { eraseSpots } : {}),
      };
    }
    return {
      id: m.id,
      assetRef: m.assetRef,
      label: m.label.slice(0, 160),
      originalFileName: sanitizeColoringFileName(m.originalFileName),
      collectionId: m.collectionId ?? null,
      order: Number.isSafeInteger(m.order) ? m.order : idx,
      notes: typeof m.notes === 'string' ? m.notes.slice(0, 2000) : '',
      ...(editRecipe ? { editRecipe } : {}),
      ...(Number.isSafeInteger(m.recipeRevision) && (m.recipeRevision as number) >= 0 ? { recipeRevision: m.recipeRevision } : {}),
      createdAt: Number(m.createdAt) || 0,
      updatedAt: Number(m.updatedAt) || 0,
    };
  });

  const importIssues: ColoringImportIssue[] = rawIssues
    .filter((i): i is ColoringImportIssue => Boolean(i && typeof i === 'object' && typeof i.id === 'string' && typeof i.fileName === 'string'))
    .map((i) => ({
      id: i.id,
      fileName: sanitizeColoringFileName(i.fileName),
      reasonCode: i.reasonCode,
      byteLength: Number(i.byteLength) || 0,
      detectedMime: typeof i.detectedMime === 'string' ? i.detectedMime : null,
      status: 'unimported',
      createdAt: Number(i.createdAt) || 0,
    }));

  const rawChapters = Array.isArray(raw.chapters) ? raw.chapters : undefined;
  let chapters: ColoringChapter[] | undefined;
  const chapterIds = new Set<string>();
  if (rawChapters !== undefined) {
    if (rawChapters.length > 500) throw new Error('book-coloring-chapters-invalid');
    chapters = rawChapters.map((c, idx) => {
      if (
        !c ||
        typeof c !== 'object' ||
        typeof c.id !== 'string' ||
        !/^[\w-]{1,160}$/.test(c.id) ||
        chapterIds.has(c.id) ||
        typeof c.name !== 'string' ||
        !c.name.trim()
      ) {
        throw new Error('book-coloring-chapter-invalid');
      }
      chapterIds.add(c.id);
      const status: ColoringChapterStatus | undefined =
        c.status && ['planned', 'in-progress', 'complete'].includes(c.status) ? c.status : undefined;
      return {
        id: c.id,
        name: c.name.trim().slice(0, 140),
        ...(typeof c.subtitle === 'string' && c.subtitle.trim() ? { subtitle: c.subtitle.slice(0, 240) } : {}),
        ...(typeof c.notes === 'string' && c.notes.trim() ? { notes: c.notes.slice(0, 2000) } : {}),
        ...(status ? { status } : {}),
        ...(c.startOnRecto !== undefined ? { startOnRecto: Boolean(c.startOnRecto) } : {}),
        ...(typeof c.openingPageId === 'string' ? { openingPageId: c.openingPageId } : c.openingPageId === null ? { openingPageId: null } : {}),
        order: Number.isSafeInteger(c.order) ? c.order : idx,
        ...(typeof c.anchorAfterPageId === 'string' ? { anchorAfterPageId: c.anchorAfterPageId } : c.anchorAfterPageId === null ? { anchorAfterPageId: null } : {}),
        createdAt: Number(c.createdAt) || 0,
        updatedAt: Number(c.updatedAt) || 0,
      };
    });
  }

  const rawPages = Array.isArray(raw.pages) ? raw.pages : undefined;
  let pages: ColoringBookPage[] | undefined;
  if (rawPages !== undefined) {
    if (rawPages.length > 2000) throw new Error('book-coloring-pages-invalid');
    const pageIds = new Set<string>();
    pages = rawPages.map((p, idx) => {
      if (
        !p ||
        typeof p !== 'object' ||
        typeof p.id !== 'string' ||
        !/^[\w-]{1,160}$/.test(p.id) ||
        pageIds.has(p.id) ||
        !['illustration', 'blank', 'title', 'copyright', 'dedication', 'instructions', 'color-test'].includes(p.kind)
      ) {
        throw new Error('book-coloring-page-invalid');
      }
      if (p.materialId !== null && p.materialId !== undefined && !matIds.has(p.materialId)) {
        throw new Error('book-coloring-page-material-ref-invalid');
      }
      if (p.chapterId !== null && p.chapterId !== undefined && !chapterIds.has(p.chapterId)) {
        throw new Error('book-coloring-page-chapter-ref-invalid');
      }
      pageIds.add(p.id);
      const blankRole: ColoringBlankRole | undefined =
        p.kind === 'blank'
          ? (['manual', 'generated-protection', 'generated-recto-alignment'].includes(p.blankRole as string)
              ? (p.blankRole as ColoringBlankRole)
              : 'manual')
          : undefined;
      const rawOverlays = Array.isArray(p.textOverlays) ? p.textOverlays : undefined;
      const textOverlays: ColoringTextOverlay[] | undefined = rawOverlays
        ?.filter((ov): ov is ColoringTextOverlay => Boolean(ov && typeof ov === 'object' && typeof ov.id === 'string' && typeof ov.text === 'string'))
        .slice(0, 20)
        .map((ov) => ({
          id: ov.id.slice(0, 120),
          text: ov.text.slice(0, 240),
          xPct: Math.max(0.05, Math.min(0.95, Number(ov.xPct) || 0.5)),
          yPct: Math.max(0.04, Math.min(0.96, Number(ov.yPct) || 0.12)),
          fontSizePt: Math.max(10, Math.min(72, Math.round(Number(ov.fontSizePt) || 26))),
          fontId: ['serif', 'serif-bold', 'serif-italic', 'sans', 'sans-bold'].includes(ov.fontId) ? ov.fontId : 'serif-bold',
          align: ['left', 'center', 'right'].includes(ov.align) ? ov.align : 'center',
          backdrop: ['none', 'white-pill', 'white-box'].includes(ov.backdrop) ? ov.backdrop : 'none',
        }));
      return {
        id: p.id,
        kind: p.kind,
        materialId: p.kind === 'illustration' ? (p.materialId ?? null) : null,
        ...(p.chapterId !== undefined ? { chapterId: p.chapterId ?? null } : {}),
        ...(blankRole ? { blankRole, associatedPageId: typeof p.associatedPageId === 'string' ? p.associatedPageId : null } : {}),
        fitMode: p.fitMode === 'cover' ? 'cover' : 'contain',
        scalePct: Math.max(25, Math.min(150, Number(p.scalePct) || 100)),
        offsetXMm: Math.max(-150, Math.min(150, Number(p.offsetXMm) || 0)),
        offsetYMm: Math.max(-150, Math.min(150, Number(p.offsetYMm) || 0)),
        rotationDeg: [0, 90, 180, 270].includes(p.rotationDeg as number) ? (p.rotationDeg as 0 | 90 | 180 | 270) : 0,
        borderStyle: ['none', 'thin', 'double', 'rounded'].includes(p.borderStyle) ? p.borderStyle : 'none',
        caption: typeof p.caption === 'string' ? p.caption.slice(0, 200) : '',
        captionPosition: ['none', 'top', 'bottom'].includes(p.captionPosition) ? p.captionPosition : 'none',
        ...(textOverlays && textOverlays.length > 0 ? { textOverlays } : {}),
        ...(typeof p.subtitle === 'string' ? { subtitle: p.subtitle.slice(0, 240) } : {}),
        ...(typeof p.bodyText === 'string' ? { bodyText: p.bodyText.slice(0, 4000) } : {}),
        ...(p.textAlign && ['left', 'center', 'right'].includes(p.textAlign) ? { textAlign: p.textAlign } : {}),
        ...(Number.isFinite(p.fontSizePt) ? { fontSizePt: Math.max(8, Math.min(48, Math.round(p.fontSizePt as number))) } : {}),
        ...(Number.isFinite(p.colorTestSwatches) ? { colorTestSwatches: Math.max(6, Math.min(36, Math.round(p.colorTestSwatches as number))) } : {}),
        ...(p.colorTestShape && ['rounded', 'square', 'circle'].includes(p.colorTestShape) ? { colorTestShape: p.colorTestShape } : {}),
        showPageNumber: Boolean(p.showPageNumber),
        order: Number.isSafeInteger(p.order) ? p.order : idx,
        updatedAt: Number(p.updatedAt) || 0,
      };
    });
  }

  return {
    version: COLORING_SCHEMA_VERSION,
    assets,
    collections,
    materials,
    importIssues,
    ...(pages !== undefined ? { pages } : {}),
    ...(chapters !== undefined ? { chapters } : {}),
  };
}
