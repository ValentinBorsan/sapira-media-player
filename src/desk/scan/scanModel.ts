import type { OcrResult, OcrWordReviewState } from './scanOcr';

export const SCAN_SCHEMA_VERSION = 1 as const;
export const SCAN_MAX_FILE_BYTES = 64 * 1024 * 1024; // 64 MB
export const SCAN_MAX_PIXELS = 64_000_000; // 64 MP decode-bomb guard
export const SCAN_MAX_DIMENSION_PX = 16_384;
export const SCAN_MAX_PDF_PAGES = 200;

export type ScanMimeType = 'image/jpeg' | 'image/png' | 'application/pdf';
export type ScanDpiProvenance = 'declared' | 'verified' | 'unknown';
export type ScanRotationDeg = 0 | 90 | 180 | 270;

export interface ScanDpiInfo {
  x: number | null;
  y: number | null;
  provenance: ScanDpiProvenance;
}

export interface SourceAsset {
  id: string;
  fileName: string;
  mime: ScanMimeType;
  byteLength: number;
  sha256: string;
  pixelWidth?: number;
  pixelHeight?: number;
  pdfPageCount?: number;
  exifOrientation?: number;
  dpi: ScanDpiInfo;
  importedAt: number;
}

export interface ScanRectCrop {
  mode: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScanPointNorm {
  x: number;
  y: number;
}

export interface ScanQuadCrop {
  mode: 'quad';
  /** Top-left, top-right, bottom-right, bottom-left in normalized [0..1] source coordinates. */
  corners: [ScanPointNorm, ScanPointNorm, ScanPointNorm, ScanPointNorm];
}

export type ScanCropRecipe = ScanRectCrop | ScanQuadCrop;
export type ScanTonalPreset = 'original' | 'document' | 'bw' | 'photo';

export interface ScanTonalRecipe {
  preset: ScanTonalPreset;
  contrast: number;        // -50..100
  brightness: number;      // -50..50
  grayscale: boolean;
  threshold: number | null; // 40..230 or null
  shadowReduction: number; // 0..100
}

export interface EditRecipe {
  version: 1;
  exifNormalized: boolean;
  rotateDeg: ScanRotationDeg;
  deskewDeg?: number; // -15..15
  crop?: ScanCropRecipe | null;
  tonal?: ScanTonalRecipe;
  coordinateSpace: 'normalized-source-px';
}

export const DEFAULT_TONAL_RECIPE: ScanTonalRecipe = {
  preset: 'original',
  contrast: 0,
  brightness: 0,
  grayscale: false,
  threshold: null,
  shadowReduction: 0,
};

export const TONAL_PRESETS: Record<ScanTonalPreset, ScanTonalRecipe> = {
  original: { preset: 'original', contrast: 0, brightness: 0, grayscale: false, threshold: null, shadowReduction: 0 },
  document: { preset: 'document', contrast: 28, brightness: 6, grayscale: true, threshold: null, shadowReduction: 55 },
  bw: { preset: 'bw', contrast: 35, brightness: 8, grayscale: true, threshold: 155, shadowReduction: 65 },
  photo: { preset: 'photo', contrast: 12, brightness: 2, grayscale: false, threshold: null, shadowReduction: 15 },
};

export interface ScanPageGeometry {
  widthPx?: number;
  heightPx?: number;
  pdfBoxPt?: { width: number; height: number };
}

export interface ScanPage {
  id: string;
  sourceRef: string;
  sourcePageIndex: number;
  order: number;
  originalGeometry: ScanPageGeometry;
  editRecipe: EditRecipe;
  recipeRevision: number;
  ocrStatus?: 'none' | 'current' | 'stale';
  ocrSourceRecipeRevision?: number;
  ocrResult?: OcrResult;
}

export interface ScanSession {
  schemaVersion: typeof SCAN_SCHEMA_VERSION;
  id: string;
  revision: number;
  createdAt: number;
  updatedAt: number;
  title: string;
  sourceAssetRefs: string[];
  assets: Record<string, SourceAsset>;
  pages: Record<string, ScanPage>;
  orderedPageIds: string[];
}

export interface ScanSessionSummary {
  id: string;
  title: string;
  revision: number;
  pageCount: number;
  updatedAt: number;
}

export interface SniffedFileInfo {
  mime: ScanMimeType;
  byteLength: number;
  pixelWidth?: number;
  pixelHeight?: number;
  exifOrientation?: number;
  dpi: ScanDpiInfo;
}

export class ScanValidationError extends Error {
  readonly code:
    | 'scan-empty-file'
    | 'scan-file-too-large'
    | 'scan-unsupported-format'
    | 'scan-corrupt-image'
    | 'scan-decode-bomb'
    | 'scan-pdf-encrypted'
    | 'scan-pdf-corrupt'
    | 'scan-pdf-too-many-pages'
    | 'scan-invalid-session';

  constructor(code: ScanValidationError['code'], detail?: string) {
    super(detail ? `${code}:${detail}` : code);
    this.code = code;
  }
}

export function sanitizeScanFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() || 'document';
  const cleaned = base.replace(/[^\p{L}\p{N} ._-]/gu, '_').replace(/^\.+/, '').trim().slice(0, 140);
  return cleaned || 'document';
}

function parsePngHeader(bytes: Uint8Array): { width: number; height: number; dpi: ScanDpiInfo } {
  if (bytes.byteLength < 33) throw new ScanValidationError('scan-corrupt-image', 'png-truncated');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // IHDR must immediately follow 8-byte signature
  const ihdrTag = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (ihdrTag !== 'IHDR') throw new ScanValidationError('scan-corrupt-image', 'png-missing-ihdr');
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width < 1 || height < 1) throw new ScanValidationError('scan-corrupt-image', 'png-zero-dims');
  if (width > SCAN_MAX_DIMENSION_PX || height > SCAN_MAX_DIMENSION_PX || width * height > SCAN_MAX_PIXELS) {
    throw new ScanValidationError('scan-decode-bomb', `${width}x${height}`);
  }
  // Scan bounded chunks for pHYs (pixels per meter)
  let dpi: ScanDpiInfo = { x: null, y: null, provenance: 'unknown' };
  let offset = 8;
  let chunks = 0;
  while (offset + 12 <= bytes.byteLength && chunks < 64) {
    chunks++;
    const length = view.getUint32(offset, false);
    const tag = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    const dataStart = offset + 8;
    if (dataStart + length + 4 > bytes.byteLength) break;
    if (tag === 'pHYs' && length === 9) {
      const ppmX = view.getUint32(dataStart, false);
      const ppmY = view.getUint32(dataStart + 4, false);
      const unit = bytes[dataStart + 8];
      if (unit === 1 && ppmX > 0 && ppmY > 0) {
        dpi = {
          x: Math.round(ppmX * 0.0254),
          y: Math.round(ppmY * 0.0254),
          provenance: 'declared',
        };
      }
      break;
    }
    if (tag === 'IDAT' || tag === 'IEND') break;
    offset = dataStart + length + 4;
  }
  return { width, height, dpi };
}

function parseExifOrientation(bytes: Uint8Array, start: number, length: number): number | undefined {
  if (length < 14 || start + length > bytes.byteLength) return undefined;
  const sig = String.fromCharCode(bytes[start], bytes[start + 1], bytes[start + 2], bytes[start + 3]);
  if (sig !== 'Exif') return undefined;
  const tiff = start + 6;
  if (tiff + 8 > bytes.byteLength) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
  const big = bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d;
  if (!little && !big) return undefined;
  const ifdOffset = view.getUint32(tiff + 4, little);
  const ifd = tiff + ifdOffset;
  if (ifd + 2 > bytes.byteLength) return undefined;
  const entries = view.getUint16(ifd, little);
  for (let i = 0; i < Math.min(entries, 64); i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > bytes.byteLength) break;
    const tag = view.getUint16(entry, little);
    if (tag === 0x0112) {
      const val = view.getUint16(entry + 8, little);
      return val >= 1 && val <= 8 ? val : undefined;
    }
  }
  return undefined;
}

function parseJpegHeader(bytes: Uint8Array): { width: number; height: number; dpi: ScanDpiInfo; exifOrientation?: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  let width = 0;
  let height = 0;
  let dpi: ScanDpiInfo = { x: null, y: null, provenance: 'unknown' };
  let exifOrientation: number | undefined;
  let segments = 0;

  while (offset + 4 <= bytes.byteLength && segments < 256) {
    segments++;
    if (bytes[offset] !== 0xff) break;
    while (offset < bytes.byteLength && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.byteLength) break;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.byteLength) break;
    const segLen = view.getUint16(offset, false);
    if (segLen < 2 || offset + segLen > bytes.byteLength) throw new ScanValidationError('scan-corrupt-image', 'jpeg-segment-overflow');
    const dataStart = offset + 2;

    if (marker === 0xe0 && segLen >= 14) {
      const jfif = String.fromCharCode(bytes[dataStart], bytes[dataStart + 1], bytes[dataStart + 2], bytes[dataStart + 3]);
      if (jfif === 'JFIF') {
        const units = bytes[dataStart + 7];
        const xDen = view.getUint16(dataStart + 8, false);
        const yDen = view.getUint16(dataStart + 10, false);
        if (units === 1 && xDen > 0 && yDen > 0) {
          dpi = { x: xDen, y: yDen, provenance: 'declared' };
        } else if (units === 2 && xDen > 0 && yDen > 0) {
          dpi = { x: Math.round(xDen * 2.54), y: Math.round(yDen * 2.54), provenance: 'declared' };
        }
      }
    } else if (marker === 0xe1 && exifOrientation === undefined) {
      exifOrientation = parseExifOrientation(bytes, dataStart, segLen - 2);
    } else if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (segLen >= 7) {
        height = view.getUint16(dataStart + 1, false);
        width = view.getUint16(dataStart + 3, false);
      }
    }
    offset += segLen;
  }

  if (width < 1 || height < 1) throw new ScanValidationError('scan-corrupt-image', 'jpeg-missing-sof');
  if (width > SCAN_MAX_DIMENSION_PX || height > SCAN_MAX_DIMENSION_PX || width * height > SCAN_MAX_PIXELS) {
    throw new ScanValidationError('scan-decode-bomb', `${width}x${height}`);
  }
  return { width, height, dpi, exifOrientation };
}

function inspectPdfBytes(bytes: Uint8Array): void {
  const headLen = Math.min(bytes.byteLength, 1024);
  let head = '';
  for (let i = 0; i < headLen; i++) head += String.fromCharCode(bytes[i]);
  if (!head.includes('%PDF-')) throw new ScanValidationError('scan-pdf-corrupt', 'missing-header');

  // Scan tail + header window for /Encrypt and %%EOF
  const tailStart = Math.max(0, bytes.byteLength - 65_536);
  let tail = '';
  for (let i = tailStart; i < bytes.byteLength; i++) tail += String.fromCharCode(bytes[i]);
  if (!tail.includes('%%EOF')) throw new ScanValidationError('scan-pdf-corrupt', 'missing-eof');
  if (/\/Encrypt\s+(\d+\s+\d+\s+R|<<)/.test(tail) || /\/Encrypt\s+(\d+\s+\d+\s+R|<<)/.test(head)) {
    throw new ScanValidationError('scan-pdf-encrypted');
  }
}

/** Strict magic-byte file sniffer & decode-bomb / encryption guard (never trusts extension alone). */
export function sniffAndValidateScanBytes(bytes: Uint8Array): SniffedFileInfo {
  if (!bytes || bytes.byteLength === 0) throw new ScanValidationError('scan-empty-file');
  if (bytes.byteLength > SCAN_MAX_FILE_BYTES) {
    throw new ScanValidationError('scan-file-too-large', `${bytes.byteLength}`);
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    const png = parsePngHeader(bytes);
    return {
      mime: 'image/png',
      byteLength: bytes.byteLength,
      pixelWidth: png.width,
      pixelHeight: png.height,
      dpi: png.dpi,
    };
  }

  // JPEG: FF D8 FF
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    const jpg = parseJpegHeader(bytes);
    return {
      mime: 'image/jpeg',
      byteLength: bytes.byteLength,
      pixelWidth: jpg.width,
      pixelHeight: jpg.height,
      exifOrientation: jpg.exifOrientation,
      dpi: jpg.dpi,
    };
  }

  // PDF: %PDF- within first 1024 bytes
  const headCheckLen = Math.min(bytes.byteLength, 1024);
  let headerSlice = '';
  for (let i = 0; i < headCheckLen; i++) headerSlice += String.fromCharCode(bytes[i]);
  if (headerSlice.includes('%PDF-')) {
    inspectPdfBytes(bytes);
    return {
      mime: 'application/pdf',
      byteLength: bytes.byteLength,
      dpi: { x: null, y: null, provenance: 'unknown' },
    };
  }

  throw new ScanValidationError('scan-unsupported-format');
}

export function createEmptyScanSession(title: string, id = crypto.randomUUID()): ScanSession {
  const now = Date.now();
  return {
    schemaVersion: SCAN_SCHEMA_VERSION,
    id,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    title: title.trim() || 'Scan Session',
    sourceAssetRefs: [],
    assets: {},
    pages: {},
    orderedPageIds: [],
  };
}

export function appendPagesToSession(
  session: ScanSession,
  asset: SourceAsset,
  newPages: Array<{ id?: string; sourcePageIndex: number; originalGeometry: ScanPageGeometry }>,
): { session: ScanSession; addedPageIds: string[] } {
  const now = Date.now();
  const assets = { ...session.assets, [asset.id]: asset };
  const sourceAssetRefs = session.sourceAssetRefs.includes(asset.id)
    ? session.sourceAssetRefs
    : [...session.sourceAssetRefs, asset.id];
  const pages = { ...session.pages };
  const orderedPageIds = [...session.orderedPageIds];
  const addedPageIds: string[] = [];

  for (const item of newPages) {
    const pageId = item.id || crypto.randomUUID();
    pages[pageId] = {
      id: pageId,
      sourceRef: asset.id,
      sourcePageIndex: item.sourcePageIndex,
      order: orderedPageIds.length,
      originalGeometry: item.originalGeometry,
      editRecipe: {
        version: 1,
        exifNormalized: asset.mime === 'image/jpeg' && Boolean(asset.exifOrientation && asset.exifOrientation !== 1),
        rotateDeg: 0,
        coordinateSpace: 'normalized-source-px',
      },
      recipeRevision: 1,
    };
    orderedPageIds.push(pageId);
    addedPageIds.push(pageId);
  }

  return {
    session: {
      ...session,
      revision: session.revision + 1,
      updatedAt: now,
      sourceAssetRefs,
      assets,
      pages,
      orderedPageIds,
    },
    addedPageIds,
  };
}

export function rotateScanPage(session: ScanSession, pageId: string, delta: 90 | -90): ScanSession {
  const page = session.pages[pageId];
  if (!page) return session;
  const nextDeg = (((page.editRecipe.rotateDeg + delta) % 360) + 360) % 360 as ScanRotationDeg;
  const nextRev = page.recipeRevision + 1;
  return {
    ...session,
    revision: session.revision + 1,
    updatedAt: Date.now(),
    pages: {
      ...session.pages,
      [pageId]: {
        ...page,
        editRecipe: { ...page.editRecipe, rotateDeg: nextDeg },
        recipeRevision: nextRev,
        ocrStatus: page.ocrStatus === 'current' ? 'stale' : page.ocrStatus,
      },
    },
  };
}

export function isNonDegenerateQuad(corners: [ScanPointNorm, ScanPointNorm, ScanPointNorm, ScanPointNorm]): boolean {
  if (!Array.isArray(corners) || corners.length !== 4) return false;
  for (const p of corners) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < -0.001 || p.x > 1.001 || p.y < -0.001 || p.y > 1.001) {
      return false;
    }
  }
  // Signed cross products must all have the same sign (strictly convex, non-self-intersecting)
  let sign = 0;
  let area2 = 0;
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const c = corners[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-5) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
    area2 += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area2) / 2 >= 0.01;
}

export function validateCropRecipe(crop: ScanCropRecipe | null | undefined): boolean {
  if (!crop) return true;
  if (crop.mode === 'rect') {
    return (
      Number.isFinite(crop.x) && Number.isFinite(crop.y) &&
      Number.isFinite(crop.width) && Number.isFinite(crop.height) &&
      crop.x >= 0 && crop.y >= 0 &&
      crop.width >= 0.05 && crop.height >= 0.05 &&
      crop.x + crop.width <= 1.001 && crop.y + crop.height <= 1.001
    );
  }
  if (crop.mode === 'quad') {
    return isNonDegenerateQuad(crop.corners);
  }
  return false;
}

export function applyEditRecipeToPage(session: ScanSession, pageId: string, patch: Partial<EditRecipe>): ScanSession {
  const page = session.pages[pageId];
  if (!page) return session;
  if (patch.crop !== undefined && !validateCropRecipe(patch.crop)) {
    throw new ScanValidationError('scan-corrupt-image', 'invalid-crop-geometry');
  }
  const deskewDeg = patch.deskewDeg !== undefined
    ? Math.max(-15, Math.min(15, Number(patch.deskewDeg.toFixed(2))))
    : page.editRecipe.deskewDeg;
  const nextRecipe: EditRecipe = {
    ...page.editRecipe,
    ...patch,
    ...(deskewDeg !== undefined ? { deskewDeg } : {}),
  };
  const nextRev = page.recipeRevision + 1;
  return {
    ...session,
    revision: session.revision + 1,
    updatedAt: Date.now(),
    pages: {
      ...session.pages,
      [pageId]: {
        ...page,
        editRecipe: nextRecipe,
        recipeRevision: nextRev,
        ocrStatus: page.ocrStatus === 'current' ? 'stale' : page.ocrStatus,
      },
    },
  };
}

export function batchApplyEditRecipe(session: ScanSession, pageIds: string[], patch: Partial<EditRecipe>): ScanSession {
  if (!pageIds.length) return session;
  if (patch.crop !== undefined && !validateCropRecipe(patch.crop)) {
    throw new ScanValidationError('scan-corrupt-image', 'invalid-crop-geometry');
  }
  const targetSet = new Set(pageIds);
  const pages = { ...session.pages };
  let changed = false;
  for (const pageId of session.orderedPageIds) {
    if (!targetSet.has(pageId)) continue;
    const page = pages[pageId];
    if (!page) continue;
    changed = true;
    pages[pageId] = {
      ...page,
      editRecipe: {
        ...page.editRecipe,
        ...patch,
        ...(patch.tonal ? { tonal: { ...patch.tonal } } : {}),
      },
      recipeRevision: page.recipeRevision + 1,
      ocrStatus: page.ocrStatus === 'current' ? 'stale' : page.ocrStatus,
    };
  }
  if (!changed) return session;
  return {
    ...session,
    revision: session.revision + 1,
    updatedAt: Date.now(),
    pages,
  };
}

export function attachOcrResultToPage(session: ScanSession, pageId: string, result: OcrResult): ScanSession {
  const page = session.pages[pageId];
  if (!page) return session;
  // Guard against late OCR results overwriting a newer edit recipe revision
  if (result.sourceRecipeRevision !== page.recipeRevision) {
    return session;
  }
  return {
    ...session,
    revision: session.revision + 1,
    updatedAt: Date.now(),
    pages: {
      ...session.pages,
      [pageId]: {
        ...page,
        ocrStatus: 'current',
        ocrSourceRecipeRevision: result.sourceRecipeRevision,
        ocrResult: result,
      },
    },
  };
}

export function updatePageOcrWord(
  session: ScanSession,
  pageId: string,
  wordId: string,
  patch: { text?: string; reviewState?: OcrWordReviewState },
): ScanSession {
  const page = session.pages[pageId];
  if (!page?.ocrResult) return session;
  const nextWords = page.ocrResult.words.map((w) => {
    if (w.id !== wordId) return w;
    const nextText = patch.text !== undefined ? patch.text : w.text;
    const nextState = patch.reviewState !== undefined
      ? patch.reviewState
      : (nextText !== w.rawText ? 'corrected' : 'accepted');
    return { ...w, text: nextText, reviewState: nextState };
  });
  return {
    ...session,
    revision: session.revision + 1,
    updatedAt: Date.now(),
    pages: {
      ...session.pages,
      [pageId]: {
        ...page,
        ocrResult: { ...page.ocrResult, words: nextWords },
      },
    },
  };
}

export function resetPageEditRecipe(session: ScanSession, pageId: string): ScanSession {
  const page = session.pages[pageId];
  if (!page) return session;
  return applyEditRecipeToPage(session, pageId, {
    rotateDeg: 0,
    deskewDeg: 0,
    crop: null,
    tonal: { ...DEFAULT_TONAL_RECIPE },
  });
}

export function reorderScanPages(session: ScanSession, fromPageId: string, toPageId: string): ScanSession {
  if (fromPageId === toPageId) return session;
  const fromIdx = session.orderedPageIds.indexOf(fromPageId);
  const toIdx = session.orderedPageIds.indexOf(toPageId);
  if (fromIdx < 0 || toIdx < 0) return session;
  const nextOrder = [...session.orderedPageIds];
  const [moved] = nextOrder.splice(fromIdx, 1);
  nextOrder.splice(toIdx, 0, moved);
  const pages = { ...session.pages };
  nextOrder.forEach((id, idx) => {
    if (pages[id]) pages[id] = { ...pages[id], order: idx };
  });
  return {
    ...session,
    revision: session.revision + 1,
    updatedAt: Date.now(),
    pages,
    orderedPageIds: nextOrder,
  };
}

export function duplicateScanPage(session: ScanSession, pageId: string, newId = crypto.randomUUID()): { session: ScanSession; newPageId: string } {
  const page = session.pages[pageId];
  if (!page) return { session, newPageId: pageId };
  const idx = session.orderedPageIds.indexOf(pageId);
  const nextOrder = [...session.orderedPageIds];
  nextOrder.splice(idx + 1, 0, newId);
  const pages: Record<string, ScanPage> = {
    ...session.pages,
    [newId]: {
      ...structuredClone(page),
      id: newId,
      recipeRevision: 1,
    },
  };
  nextOrder.forEach((id, order) => {
    if (pages[id]) pages[id] = { ...pages[id], order };
  });
  return {
    session: {
      ...session,
      revision: session.revision + 1,
      updatedAt: Date.now(),
      pages,
      orderedPageIds: nextOrder,
    },
    newPageId: newId,
  };
}

/** Removes a page from the active sequence while preserving immutable SourceAsset bytes in session.assets. */
export function removeScanPage(session: ScanSession, pageId: string): ScanSession {
  if (!session.pages[pageId]) return session;
  const nextOrder = session.orderedPageIds.filter((id) => id !== pageId);
  const pages = { ...session.pages };
  delete pages[pageId];
  nextOrder.forEach((id, order) => {
    if (pages[id]) pages[id] = { ...pages[id], order };
  });
  return {
    ...session,
    revision: session.revision + 1,
    updatedAt: Date.now(),
    pages,
    orderedPageIds: nextOrder,
  };
}

export function validateScanSession(raw: unknown): ScanSession {
  if (!raw || typeof raw !== 'object') throw new ScanValidationError('scan-invalid-session');
  const s = raw as ScanSession;
  if (
    s.schemaVersion !== SCAN_SCHEMA_VERSION ||
    typeof s.id !== 'string' || !/^[\w-]{4,128}$/.test(s.id) ||
    !Number.isSafeInteger(s.revision) || s.revision < 1 ||
    typeof s.title !== 'string' ||
    !Array.isArray(s.sourceAssetRefs) ||
    !Array.isArray(s.orderedPageIds) ||
    !s.assets || typeof s.assets !== 'object' ||
    !s.pages || typeof s.pages !== 'object'
  ) {
    throw new ScanValidationError('scan-invalid-session');
  }
  for (const pageId of s.orderedPageIds) {
    const page = s.pages[pageId];
    if (!page || !s.assets[page.sourceRef]) throw new ScanValidationError('scan-invalid-session', `orphan-page:${pageId}`);
  }
  return structuredClone(s);
}
