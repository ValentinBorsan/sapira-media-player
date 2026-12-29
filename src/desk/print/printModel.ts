import { PDFDocument } from 'pdf-lib';

/**
 * Sapira Desk — Print Studio Phase 1.1 Foundation Model & Vector-Preserving PDF Subset Engine.
 * Canonical unit: millimeters (mm) & PDF points (pt), exact 1 in = 25.4 mm = 72 pt.
 * Pure deterministic planning: UI theme and screen zoom NEVER alter PrintPlan or output PDF bytes.
 */

export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;
export const PT_PER_MM = PT_PER_INCH / MM_PER_INCH;
export const MM_PER_PT = MM_PER_INCH / PT_PER_INCH;

export const PRINT_MAX_COPIES = 99;
export const PRINT_MAX_PDF_BYTES = 64 * 1024 * 1024;

export type PrintPaperId = 'a4' | 'a5' | 'letter';
export type PrintOrientation = 'portrait' | 'landscape';
export type PrintPageSelectionMode = 'all' | 'custom';
export type PrintScaleMode = 'fit' | 'actual';
export type PrintCapabilityState = 'supported' | 'unsupported' | 'unknown';

export type PrintJobLifecycleState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'invalid'
  | 'preparing'
  | 'dialogOpen'
  | 'cancelled'
  | 'accepted'
  | 'unknown'
  | 'error';

export interface PrintPaperProfile {
  id: PrintPaperId;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PRINT_PAPER_PROFILES: Record<PrintPaperId, PrintPaperProfile> = {
  a4: { id: 'a4', label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  a5: { id: 'a5', label: 'A5 (148 × 210 mm)', widthMm: 148, heightMm: 210 },
  letter: { id: 'letter', label: 'Letter (215,9 × 279,4 mm)', widthMm: 215.9, heightMm: 279.4 },
};

export interface PrintPageGeometry {
  pageNumber: number; // 1-based original PDF page
  widthPt: number;
  heightPt: number;
  widthMm: number;
  heightMm: number;
}

export interface PrintSourceSnapshot {
  sourceId: string;
  sourceRevision: number;
  displayName: string;
  byteLength: number;
  sha256: string;
  pageCount: number;
  pages: PrintPageGeometry[];
}

export interface PrinterDescriptor {
  deviceId: string;
  displayName: string;
  isDefault: boolean;
  availability: 'available' | 'unknown';
  capabilities: {
    duplex: PrintCapabilityState;
    color: PrintCapabilityState;
    hardwareMargins: PrintCapabilityState;
  };
}

export interface PrintSettings {
  printerDeviceId: string; // '' = let OS dialog choose / system default
  paperId: PrintPaperId;
  orientation: PrintOrientation;
  pageMode: PrintPageSelectionMode;
  customRange: string;
  copies: number;
  scaleMode: PrintScaleMode;
}

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  printerDeviceId: '',
  paperId: 'a4',
  orientation: 'portrait',
  pageMode: 'all',
  customRange: '',
  copies: 1,
  scaleMode: 'fit',
};

export type RangeParseErrorCode =
  | 'empty'
  | 'invalid-token'
  | 'out-of-range'
  | 'reversed-range'
  | 'missing-bound';

export interface ParsedPageRangeResult {
  ok: boolean;
  pages: number[]; // unique, ascending, 1-based
  normalizedText: string;
  hadDuplicatesOrOverlap: boolean;
  errorCode?: RangeParseErrorCode;
  invalidToken?: string;
}

export interface PrintPlanPageTransform {
  originalPageNumber: number; // 1-based
  sourceWidthPt: number;
  sourceHeightPt: number;
  sheetWidthPt: number;
  sheetHeightPt: number;
  scale: number;
  offsetXPt: number;
  offsetYPt: number;
  overflowsSheet: boolean;
}

export type PrintPlanWarningCode =
  | 'UNKNOWN_HARDWARE_MARGINS'
  | 'SOURCE_SIZE_VARIES'
  | 'ACTUAL_SCALE_OVERFLOW'
  | 'PRINTER_DISAPPEARED'
  | 'NO_PRINTER_DETECTED';

export interface PrintPlan {
  sourceId: string;
  sourceRevision: number;
  settingsRevision: number;
  selectedPages: number[]; // unique, ascending, 1-based
  selectedPageCount: number;
  copies: number;
  totalContentPages: number; // selectedPageCount * copies (NOT physical sheets when duplex is unknown)
  sheetWidthMm: number;
  sheetHeightMm: number;
  sheetWidthPt: number;
  sheetHeightPt: number;
  orientation: PrintOrientation;
  scaleMode: PrintScaleMode;
  printerDeviceId: string;
  pageTransforms: PrintPlanPageTransform[];
  warnings: PrintPlanWarningCode[];
  errors: string[];
  canDispatch: boolean;
}

export interface PrintDispatchOutcome {
  status: 'accepted' | 'cancelled' | 'unknown' | 'failed';
  message?: string;
}

export function mmToPt(mm: number): number {
  return mm * PT_PER_MM;
}

export function ptToMm(pt: number): number {
  return pt * MM_PER_PT;
}

export function clampPrintCopies(raw: number, maxCopies = PRINT_MAX_COPIES): { valid: boolean; value: number } {
  if (!Number.isFinite(raw) || !Number.isInteger(raw)) {
    return { valid: false, value: 1 };
  }
  if (raw < 1 || raw > maxCopies) {
    return { valid: false, value: Math.max(1, Math.min(maxCopies, raw)) };
  }
  return { valid: true, value: raw };
}

/** Detect closest standard paper profile from first page geometry (within 4 mm tolerance), else null. */
export function detectPaperProfileFromMm(widthMm: number, heightMm: number): { paperId: PrintPaperId; orientation: PrintOrientation } | null {
  if (!Number.isFinite(widthMm) || !Number.isFinite(heightMm) || widthMm <= 0 || heightMm <= 0) return null;
  const minDim = Math.min(widthMm, heightMm);
  const maxDim = Math.max(widthMm, heightMm);
  const orientation: PrintOrientation = widthMm > heightMm ? 'landscape' : 'portrait';
  for (const prof of Object.values(PRINT_PAPER_PROFILES)) {
    if (Math.abs(minDim - prof.widthMm) <= 4 && Math.abs(maxDim - prof.heightMm) <= 4) {
      return { paperId: prof.id, orientation };
    }
  }
  return null;
}

/**
 * Strict 1-based page range parser (e.g. "1-3, 5, 8–10").
 * Rejects 0, negative, reversed ranges, missing bounds, decimals, and out-of-range numbers.
 * Deduplicates overlaps and outputs ascending unique 1-based page numbers.
 */
export function parsePrintPageRange(input: string, pageCount: number): ParsedPageRangeResult {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'out-of-range' };
  }
  const trimmed = (input || '').trim();
  if (!trimmed) {
    return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'empty' };
  }

  // Normalize en-dash / em-dash to hyphen
  const normalized = trimmed.replace(/[–—]/g, '-');
  const rawTokens = normalized.split(',');
  const pageSet = new Set<number>();
  let totalInserted = 0;

  for (const rawTok of rawTokens) {
    const tok = rawTok.trim();
    if (!tok) {
      return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'invalid-token', invalidToken: rawTok };
    }
    if (tok.includes('-')) {
      const parts = tok.split('-');
      if (parts.length !== 2) {
        return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'invalid-token', invalidToken: tok };
      }
      const left = parts[0].trim();
      const right = parts[1].trim();
      if (!left || !right) {
        return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'missing-bound', invalidToken: tok };
      }
      if (!/^\d+$/.test(left) || !/^\d+$/.test(right)) {
        return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'invalid-token', invalidToken: tok };
      }
      const start = Number(left);
      const end = Number(right);
      if (start < 1 || end < 1 || start > pageCount || end > pageCount) {
        return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'out-of-range', invalidToken: tok };
      }
      if (start > end) {
        return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'reversed-range', invalidToken: tok };
      }
      for (let p = start; p <= end; p += 1) {
        pageSet.add(p);
        totalInserted += 1;
      }
    } else {
      if (!/^\d+$/.test(tok)) {
        return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'invalid-token', invalidToken: tok };
      }
      const p = Number(tok);
      if (p < 1 || p > pageCount) {
        return { ok: false, pages: [], normalizedText: '', hadDuplicatesOrOverlap: false, errorCode: 'out-of-range', invalidToken: tok };
      }
      pageSet.add(p);
      totalInserted += 1;
    }
  }

  const pages = Array.from(pageSet).sort((a, b) => a - b);
  return {
    ok: true,
    pages,
    normalizedText: formatNormalizedPageList(pages),
    hadDuplicatesOrOverlap: totalInserted > pages.length,
  };
}

export function formatNormalizedPageList(pages: number[]): string {
  if (!pages.length) return '';
  const ranges: string[] = [];
  let start = pages[0];
  let prev = pages[0];
  for (let i = 1; i < pages.length; i += 1) {
    if (pages[i] === prev + 1) {
      prev = pages[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = pages[i];
      prev = pages[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
  return ranges.join(', ');
}

export function buildPrintPlan(
  source: PrintSourceSnapshot | null,
  settings: PrintSettings,
  printers: PrinterDescriptor[],
  settingsRevision = 1,
): PrintPlan {
  const prof = PRINT_PAPER_PROFILES[settings.paperId] || PRINT_PAPER_PROFILES.a4;
  const sheetWidthMm = settings.orientation === 'landscape' ? prof.heightMm : prof.widthMm;
  const sheetHeightMm = settings.orientation === 'landscape' ? prof.widthMm : prof.heightMm;
  const sheetWidthPt = mmToPt(sheetWidthMm);
  const sheetHeightPt = mmToPt(sheetHeightMm);

  const warnings: PrintPlanWarningCode[] = ['UNKNOWN_HARDWARE_MARGINS'];
  const errors: string[] = [];

  if (!source || source.pageCount < 1) {
    return {
      sourceId: '',
      sourceRevision: 0,
      settingsRevision,
      selectedPages: [],
      selectedPageCount: 0,
      copies: settings.copies,
      totalContentPages: 0,
      sheetWidthMm,
      sheetHeightMm,
      sheetWidthPt,
      sheetHeightPt,
      orientation: settings.orientation,
      scaleMode: settings.scaleMode,
      printerDeviceId: settings.printerDeviceId,
      pageTransforms: [],
      warnings,
      errors: ['NO_SOURCE'],
      canDispatch: false,
    };
  }

  // Printer validation: never silently switch if selected printer disappeared
  if (settings.printerDeviceId) {
    const exists = printers.some((p) => p.deviceId === settings.printerDeviceId);
    if (!exists) {
      warnings.push('PRINTER_DISAPPEARED');
      errors.push('PRINTER_DISAPPEARED');
    }
  } else if (printers.length === 0) {
    warnings.push('NO_PRINTER_DETECTED');
  }

  // Copies validation
  const copiesCheck = clampPrintCopies(settings.copies);
  if (!copiesCheck.valid) {
    errors.push('INVALID_COPIES');
  }

  // Page range resolution
  let selectedPages: number[] = [];
  if (settings.pageMode === 'all') {
    selectedPages = Array.from({ length: source.pageCount }, (_, i) => i + 1);
  } else {
    const parsed = parsePrintPageRange(settings.customRange, source.pageCount);
    if (!parsed.ok) {
      errors.push(`RANGE_${parsed.errorCode || 'invalid'}`);
    } else {
      selectedPages = parsed.pages;
    }
  }

  // Check if source has heterogeneous page sizes
  if (source.pages.length > 1) {
    const p0 = source.pages[0];
    const varies = source.pages.some(
      (p) => Math.abs(p.widthMm - p0.widthMm) > 2 || Math.abs(p.heightMm - p0.heightMm) > 2,
    );
    if (varies) warnings.push('SOURCE_SIZE_VARIES');
  }

  // Per-page deterministic geometry transforms
  let anyOverflow = false;
  const pageTransforms: PrintPlanPageTransform[] = [];
  for (const pageNum of selectedPages) {
    const geom = source.pages[pageNum - 1];
    if (!geom) continue;
    const fitRatio = Math.min(sheetWidthPt / Math.max(1, geom.widthPt), sheetHeightPt / Math.max(1, geom.heightPt));
    // Phase 1.1 policy: Fit never upscales smaller content automatically (s = min(1, fitRatio))
    const scale = settings.scaleMode === 'fit' ? Math.min(1, fitRatio) : 1.0;
    const scaledW = geom.widthPt * scale;
    const scaledH = geom.heightPt * scale;
    const overflowsSheet = scaledW > sheetWidthPt + 0.5 || scaledH > sheetHeightPt + 0.5;
    if (overflowsSheet) anyOverflow = true;
    const offsetXPt = (sheetWidthPt - scaledW) / 2;
    const offsetYPt = (sheetHeightPt - scaledH) / 2;
    pageTransforms.push({
      originalPageNumber: pageNum,
      sourceWidthPt: geom.widthPt,
      sourceHeightPt: geom.heightPt,
      sheetWidthPt,
      sheetHeightPt,
      scale,
      offsetXPt,
      offsetYPt,
      overflowsSheet,
    });
  }

  if (anyOverflow && settings.scaleMode === 'actual') {
    warnings.push('ACTUAL_SCALE_OVERFLOW');
  }

  const totalContentPages = selectedPages.length * (copiesCheck.valid ? copiesCheck.value : 0);

  return {
    sourceId: source.sourceId,
    sourceRevision: source.sourceRevision,
    settingsRevision,
    selectedPages,
    selectedPageCount: selectedPages.length,
    copies: copiesCheck.valid ? copiesCheck.value : settings.copies,
    totalContentPages,
    sheetWidthMm,
    sheetHeightMm,
    sheetWidthPt,
    sheetHeightPt,
    orientation: settings.orientation,
    scaleMode: settings.scaleMode,
    printerDeviceId: settings.printerDeviceId,
    pageTransforms,
    warnings,
    errors,
    canDispatch: errors.length === 0 && selectedPages.length > 0,
  };
}

/**
 * Builds a deterministic, vector/text-preserving subset PDF containing ONLY the selected
 * pages in ascending order, preserving embedded fonts, vectors, and selectable text.
 * Never mutates the original sourceBytes.
 */
export async function buildPrintSubsetPdf(
  sourceBytes: Uint8Array,
  plan: PrintPlan,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (!plan.canDispatch || plan.selectedPages.length === 0) {
    throw new Error('print-plan-not-dispatchable');
  }
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
  const outDoc = await PDFDocument.create();
  const zeroBasedIndices = plan.selectedPages.map((p) => p - 1);
  const copiedPages = await outDoc.copyPages(srcDoc, zeroBasedIndices);
  for (const page of copiedPages) {
    outDoc.addPage(page);
  }
  const bytes = await outDoc.save({ useObjectStreams: false });
  return { bytes: new Uint8Array(bytes), pageCount: copiedPages.length };
}
