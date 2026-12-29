import {
  PDFDocument,
  StandardFonts,
  clip,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  PRINT_PAPER_PROFILES,
  clampPrintCopies,
  mmToPt,
  type PrintOrientation,
  type PrintPaperId,
  type PrinterDescriptor,
} from './printModel';
import {
  computeEffectivePhotoPpi,
  effectivePixelsForPlacement,
  type PhotoAssetSnapshot,
  type PhotoFitMode,
} from './photoPrintModel';

/**
 * Sapira Desk — Print Studio Phase 1.3: Advanced Page Composition Engine.
 * Canonical coordinate space: millimeters (mm), top-left origin (+X right, +Y down).
 * Single mm -> pt y-up conversion at the PDF export boundary.
 * Pure deterministic model: UI theme, screen zoom, and pan NEVER alter the plan or output PDF bytes.
 */

export type CompositionPlacementKind = 'image' | 'pdfPage' | 'text' | 'rect';
export type CompositionAlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export type CompositionAlignTarget = 'selection' | 'page' | 'margins';

export interface CompositionMarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface CompositionPdfSource {
  id: string;
  displayName: string;
  byteLength: number;
  sha256: string;
  pageCount: number;
  pageSizesMm: Array<{ widthMm: number; heightMm: number }>;
}

export interface CompositionPlacement {
  id: string;
  kind: CompositionPlacementKind;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  rotationDeg: 0 | 90 | 180 | 270;
  fitMode: PhotoFitMode;
  visible: boolean;
  locked: boolean;
  // Image / PDF source reference
  assetId?: string;
  pdfPageIndex?: number; // 0-based
  // Simple text properties
  text?: string;
  fontSizePt?: number;
  color?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  lineHeight?: number;
  // Simple rectangle vector properties
  fillColor?: string;
  strokeColor?: string;
  strokeWidthPt?: number;
}

export interface CompositionPage {
  id: string;
  name: string;
  placements: CompositionPlacement[];
}

export interface CompositionJob {
  id: string;
  revision: number;
  paperId: PrintPaperId;
  orientation: PrintOrientation;
  marginsMm: CompositionMarginsMm;
  gridSpacingMm: number;
  pages: CompositionPage[];
  copies: number;
  printerDeviceId: string;
}

export interface CompositionPresetSlot {
  kind: 'image' | 'text';
  xPct: number; // relative to usable margin box 0..1
  yPct: number;
  wPct: number;
  hPct: number;
  fitMode: PhotoFitMode;
  placeholderText?: string;
}

export interface CompositionPreset {
  id: string;
  version: 1;
  name: string;
  builtIn: boolean;
  paperId: PrintPaperId;
  orientation: PrintOrientation;
  marginsMm: CompositionMarginsMm;
  slots: CompositionPresetSlot[];
}

export interface CompositionPreflightIssue {
  id: string;
  severity: 'blocker' | 'warning' | 'info';
  code:
    | 'EMPTY_JOB'
    | 'INVALID_GEOMETRY'
    | 'MISSING_ASSET'
    | 'PRINTER_DISAPPEARED'
    | 'INVALID_COPIES'
    | 'INVALID_MARGINS'
    | 'LOW_EFFECTIVE_PPI'
    | 'OFF_PAGE_CLIP'
    | 'ALL_HIDDEN'
    | 'UNKNOWN_HARDWARE_MARGINS';
  pageId?: string;
  placementId?: string;
}

export interface CompositionPreflightReport {
  blockers: CompositionPreflightIssue[];
  warnings: CompositionPreflightIssue[];
  infos: CompositionPreflightIssue[];
  canDispatch: boolean;
}

let compIdSeq = 0;
export function makeCompositionId(prefix: string): string {
  compIdSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${compIdSeq.toString(36)}`;
}

export function getCompositionSheetMm(paperId: PrintPaperId, orientation: PrintOrientation): { widthMm: number; heightMm: number } {
  const prof = PRINT_PAPER_PROFILES[paperId] || PRINT_PAPER_PROFILES.a4;
  return orientation === 'landscape'
    ? { widthMm: prof.heightMm, heightMm: prof.widthMm }
    : { widthMm: prof.widthMm, heightMm: prof.heightMm };
}

export function createEmptyCompositionJob(paperId: PrintPaperId = 'a4', orientation: PrintOrientation = 'portrait'): CompositionJob {
  return {
    id: makeCompositionId('comp'),
    revision: 1,
    paperId,
    orientation,
    marginsMm: { top: 15, right: 15, bottom: 15, left: 15 },
    gridSpacingMm: 10,
    pages: [{ id: makeCompositionId('pg'), name: 'Pagina 1', placements: [] }],
    copies: 1,
    printerDeviceId: '',
  };
}

export const BUILTIN_COMPOSITION_PRESETS: CompositionPreset[] = [
  {
    id: 'builtin-fine-art',
    version: 1,
    name: 'Fine Art Centrat',
    builtIn: true,
    paperId: 'a4',
    orientation: 'portrait',
    marginsMm: { top: 24, right: 24, bottom: 24, left: 24 },
    slots: [{ kind: 'image', xPct: 0.05, yPct: 0.12, wPct: 0.9, hPct: 0.72, fitMode: 'fit' }],
  },
  {
    id: 'builtin-diptych',
    version: 1,
    name: 'Diptic (2 egale)',
    builtIn: true,
    paperId: 'a4',
    orientation: 'landscape',
    marginsMm: { top: 16, right: 16, bottom: 16, left: 16 },
    slots: [
      { kind: 'image', xPct: 0, yPct: 0.06, wPct: 0.48, hPct: 0.88, fitMode: 'fill' },
      { kind: 'image', xPct: 0.52, yPct: 0.06, wPct: 0.48, hPct: 0.88, fitMode: 'fill' },
    ],
  },
  {
    id: 'builtin-triptych',
    version: 1,
    name: 'Triptic (3 egale)',
    builtIn: true,
    paperId: 'a4',
    orientation: 'landscape',
    marginsMm: { top: 16, right: 16, bottom: 16, left: 16 },
    slots: [
      { kind: 'image', xPct: 0, yPct: 0.08, wPct: 0.31, hPct: 0.84, fitMode: 'fill' },
      { kind: 'image', xPct: 0.345, yPct: 0.08, wPct: 0.31, hPct: 0.84, fitMode: 'fill' },
      { kind: 'image', xPct: 0.69, yPct: 0.08, wPct: 0.31, hPct: 0.84, fitMode: 'fill' },
    ],
  },
  {
    id: 'builtin-portfolio',
    version: 1,
    name: 'Portofoliu (1 + 2)',
    builtIn: true,
    paperId: 'a4',
    orientation: 'portrait',
    marginsMm: { top: 15, right: 15, bottom: 15, left: 15 },
    slots: [
      { kind: 'image', xPct: 0, yPct: 0, wPct: 1, hPct: 0.54, fitMode: 'fill' },
      { kind: 'image', xPct: 0, yPct: 0.57, wPct: 0.48, hPct: 0.43, fitMode: 'fill' },
      { kind: 'image', xPct: 0.52, yPct: 0.57, wPct: 0.48, hPct: 0.43, fitMode: 'fill' },
    ],
  },
  {
    id: 'builtin-editorial',
    version: 1,
    name: 'Editorial (Foto + Text)',
    builtIn: true,
    paperId: 'a4',
    orientation: 'portrait',
    marginsMm: { top: 18, right: 18, bottom: 18, left: 18 },
    slots: [
      { kind: 'image', xPct: 0, yPct: 0, wPct: 1, hPct: 0.72, fitMode: 'fit' },
      { kind: 'text', xPct: 0.05, yPct: 0.76, wPct: 0.9, hPct: 0.16, fitMode: 'fit', placeholderText: 'Titlu compoziție' },
    ],
  },
];

/** Snap candidate xMm/yMm to paper edges/centers, margins, and sibling edges/centers. */
export function snapPlacementPosition(
  xMm: number,
  yMm: number,
  wMm: number,
  hMm: number,
  sheetW: number,
  sheetH: number,
  margins: CompositionMarginsMm,
  siblings: CompositionPlacement[],
  thresholdMm: number,
): { xMm: number; yMm: number; guideXMm: number | null; guideYMm: number | null } {
  const xTargets = [0, margins.left, sheetW / 2, sheetW - margins.right, sheetW];
  const yTargets = [0, margins.top, sheetH / 2, sheetH - margins.bottom, sheetH];
  for (const s of siblings) {
    if (!s.visible) continue;
    xTargets.push(s.xMm, s.xMm + s.wMm / 2, s.xMm + s.wMm);
    yTargets.push(s.yMm, s.yMm + s.hMm / 2, s.yMm + s.hMm);
  }

  let bestX = xMm;
  let bestDx = thresholdMm + 0.0001;
  let guideXMm: number | null = null;
  for (const t of xTargets) {
    for (const offset of [0, wMm / 2, wMm]) {
      const dist = Math.abs(xMm + offset - t);
      if (dist < bestDx) {
        bestDx = dist;
        bestX = t - offset;
        guideXMm = t;
      }
    }
  }

  let bestY = yMm;
  let bestDy = thresholdMm + 0.0001;
  let guideYMm: number | null = null;
  for (const t of yTargets) {
    for (const offset of [0, hMm / 2, hMm]) {
      const dist = Math.abs(yMm + offset - t);
      if (dist < bestDy) {
        bestDy = dist;
        bestY = t - offset;
        guideYMm = t;
      }
    }
  }

  return {
    xMm: Number(bestX.toFixed(2)),
    yMm: Number(bestY.toFixed(2)),
    guideXMm,
    guideYMm,
  };
}

/** Align unlocked selected placements relative to selection bounds, page, or margins. */
export function alignPlacements(
  placements: CompositionPlacement[],
  selectedIds: string[],
  mode: CompositionAlignMode,
  target: CompositionAlignTarget,
  sheetW: number,
  sheetH: number,
  margins: CompositionMarginsMm,
): CompositionPlacement[] {
  const selSet = new Set(selectedIds);
  const movable = placements.filter((p) => selSet.has(p.id) && !p.locked);
  if (movable.length === 0) return placements;

  let refLeft = 0;
  let refRight = sheetW;
  let refTop = 0;
  let refBottom = sheetH;

  if (target === 'margins') {
    refLeft = margins.left;
    refRight = sheetW - margins.right;
    refTop = margins.top;
    refBottom = sheetH - margins.bottom;
  } else if (target === 'selection' && movable.length >= 2) {
    refLeft = Math.min(...movable.map((p) => p.xMm));
    refRight = Math.max(...movable.map((p) => p.xMm + p.wMm));
    refTop = Math.min(...movable.map((p) => p.yMm));
    refBottom = Math.max(...movable.map((p) => p.yMm + p.hMm));
  }

  const refCx = (refLeft + refRight) / 2;
  const refCy = (refTop + refBottom) / 2;

  return placements.map((p) => {
    if (!selSet.has(p.id) || p.locked) return p;
    switch (mode) {
      case 'left': return { ...p, xMm: Number(refLeft.toFixed(2)) };
      case 'right': return { ...p, xMm: Number((refRight - p.wMm).toFixed(2)) };
      case 'centerX': return { ...p, xMm: Number((refCx - p.wMm / 2).toFixed(2)) };
      case 'top': return { ...p, yMm: Number(refTop.toFixed(2)) };
      case 'bottom': return { ...p, yMm: Number((refBottom - p.hMm).toFixed(2)) };
      case 'centerY': return { ...p, yMm: Number((refCy - p.hMm / 2).toFixed(2)) };
    }
  });
}

/** Distribute >=3 unlocked selected placements with equal positive gap, keeping first & last fixed. */
export function distributePlacements(
  placements: CompositionPlacement[],
  selectedIds: string[],
  axis: 'horizontal' | 'vertical',
): { placements: CompositionPlacement[]; ok: boolean } {
  const selSet = new Set(selectedIds);
  const movable = placements.filter((p) => selSet.has(p.id) && !p.locked);
  if (movable.length < 3) return { placements, ok: false };

  const sorted = [...movable].sort((a, b) =>
    axis === 'horizontal'
      ? a.xMm - b.xMm || a.id.localeCompare(b.id)
      : a.yMm - b.yMm || a.id.localeCompare(b.id),
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const totalSpan = axis === 'horizontal'
    ? (last.xMm + last.wMm) - first.xMm
    : (last.yMm + last.hMm) - first.yMm;
  const sumSizes = sorted.reduce((acc, p) => acc + (axis === 'horizontal' ? p.wMm : p.hMm), 0);
  const gap = (totalSpan - sumSizes) / (sorted.length - 1);
  if (gap < 0) return { placements, ok: false }; // Never silently overlap

  const nextPos = new Map<string, number>();
  let cursor = axis === 'horizontal' ? first.xMm : first.yMm;
  for (const item of sorted) {
    nextPos.set(item.id, Number(cursor.toFixed(2)));
    cursor += (axis === 'horizontal' ? item.wMm : item.hMm) + gap;
  }

  return {
    ok: true,
    placements: placements.map((p) => {
      const pos = nextPos.get(p.id);
      if (pos === undefined) return p;
      return axis === 'horizontal' ? { ...p, xMm: pos } : { ...p, yMm: pos };
    }),
  };
}

export interface MultiUpSourceItem {
  kind: 'image' | 'pdfPage';
  assetId: string;
  pdfPageIndex?: number;
}

/** Deterministic Multi-Up N-up grid page generator (1..64 cells, row-major, empty trailing slots preserved). */
export function buildMultiUpPages(
  items: MultiUpSourceItem[],
  paperId: PrintPaperId,
  orientation: PrintOrientation,
  margins: CompositionMarginsMm,
  gapXMm: number,
  gapYMm: number,
  rows: number,
  cols: number,
  fitMode: PhotoFitMode = 'fit',
): { ok: boolean; pages: CompositionPage[]; error?: string } {
  if (items.length === 0) return { ok: false, pages: [], error: 'NO_ITEMS' };
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 || rows * cols > 64) {
    return { ok: false, pages: [], error: 'INVALID_GRID' };
  }
  const sheet = getCompositionSheetMm(paperId, orientation);
  const usableW = sheet.widthMm - margins.left - margins.right;
  const usableH = sheet.heightMm - margins.top - margins.bottom;
  const cellW = (usableW - (cols - 1) * gapXMm) / cols;
  const cellH = (usableH - (rows - 1) * gapYMm) / rows;
  if (cellW < 6 || cellH < 6) {
    return { ok: false, pages: [], error: 'CELL_TOO_SMALL' };
  }

  const capacity = rows * cols;
  const totalPages = Math.ceil(items.length / capacity);
  const pages: CompositionPage[] = [];
  for (let p = 0; p < totalPages; p += 1) {
    const slice = items.slice(p * capacity, (p + 1) * capacity);
    const placements: CompositionPlacement[] = slice.map((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      return {
        id: makeCompositionId('pl'),
        kind: item.kind,
        assetId: item.assetId,
        pdfPageIndex: item.pdfPageIndex,
        xMm: Number((margins.left + c * (cellW + gapXMm)).toFixed(2)),
        yMm: Number((margins.top + r * (cellH + gapYMm)).toFixed(2)),
        wMm: Number(cellW.toFixed(2)),
        hMm: Number(cellH.toFixed(2)),
        rotationDeg: 0,
        fitMode,
        visible: true,
        locked: false,
      };
    });
    pages.push({
      id: makeCompositionId('pg'),
      name: `Pagina ${p + 1}`,
      placements,
    });
  }
  return { ok: true, pages };
}

/** Instantiate a layout preset onto a new page, optionally filling slots with selected assets. */
export function instantiatePresetPage(
  preset: CompositionPreset,
  availableImageIds: string[],
  pageNumber = 1,
): CompositionPage {
  const sheet = getCompositionSheetMm(preset.paperId, preset.orientation);
  const usableW = Math.max(20, sheet.widthMm - preset.marginsMm.left - preset.marginsMm.right);
  const usableH = Math.max(20, sheet.heightMm - preset.marginsMm.top - preset.marginsMm.bottom);
  let imgCursor = 0;

  const placements: CompositionPlacement[] = preset.slots.map((slot) => {
    const xMm = Number((preset.marginsMm.left + slot.xPct * usableW).toFixed(2));
    const yMm = Number((preset.marginsMm.top + slot.yPct * usableH).toFixed(2));
    const wMm = Number((slot.wPct * usableW).toFixed(2));
    const hMm = Number((slot.hPct * usableH).toFixed(2));
    if (slot.kind === 'text') {
      return {
        id: makeCompositionId('pl'),
        kind: 'text',
        xMm,
        yMm,
        wMm,
        hMm,
        rotationDeg: 0,
        fitMode: 'fit',
        visible: true,
        locked: false,
        text: slot.placeholderText || 'Text compoziție',
        fontSizePt: 16,
        color: '#24282b',
        bold: true,
        align: 'center',
        lineHeight: 1.3,
      };
    }
    const assetId = availableImageIds[imgCursor++];
    if (assetId) {
      return {
        id: makeCompositionId('pl'),
        kind: 'image',
        assetId,
        xMm,
        yMm,
        wMm,
        hMm,
        rotationDeg: 0,
        fitMode: slot.fitMode,
        visible: true,
        locked: false,
      };
    }
    // Neutral placeholder frame when user hasn't supplied enough photos yet
    return {
      id: makeCompositionId('pl'),
      kind: 'rect',
      xMm,
      yMm,
      wMm,
      hMm,
      rotationDeg: 0,
      fitMode: slot.fitMode,
      visible: true,
      locked: false,
      fillColor: '#f3f1ea',
      strokeColor: '#c8c4b8',
      strokeWidthPt: 0.75,
    };
  });

  return {
    id: makeCompositionId('pg'),
    name: `Pagina ${pageNumber}`,
    placements,
  };
}

/** Extract a sanitized, asset-free custom preset from the active page (ZERO paths, ZERO private text). */
export function buildCustomPresetFromPage(job: CompositionJob, page: CompositionPage, name: string): CompositionPreset {
  const sheet = getCompositionSheetMm(job.paperId, job.orientation);
  const usableW = Math.max(10, sheet.widthMm - job.marginsMm.left - job.marginsMm.right);
  const usableH = Math.max(10, sheet.heightMm - job.marginsMm.top - job.marginsMm.bottom);
  const slots: CompositionPresetSlot[] = page.placements
    .filter((p) => p.visible && (p.kind === 'image' || p.kind === 'text' || p.kind === 'rect'))
    .map((p) => ({
      kind: p.kind === 'text' ? 'text' : 'image',
      xPct: Number(Math.max(0, Math.min(1, (p.xMm - job.marginsMm.left) / usableW)).toFixed(4)),
      yPct: Number(Math.max(0, Math.min(1, (p.yMm - job.marginsMm.top) / usableH)).toFixed(4)),
      wPct: Number(Math.max(0.05, Math.min(1, p.wMm / usableW)).toFixed(4)),
      hPct: Number(Math.max(0.05, Math.min(1, p.hMm / usableH)).toFixed(4)),
      fitMode: p.fitMode,
      placeholderText: p.kind === 'text' ? 'Text' : undefined,
    }));
  return {
    id: makeCompositionId('preset'),
    version: 1,
    name: name.trim().slice(0, 60) || 'Șablon personal',
    builtIn: false,
    paperId: job.paperId,
    orientation: job.orientation,
    marginsMm: { ...job.marginsMm },
    slots,
  };
}

const CUSTOM_PRESETS_KEY = 'sapira.print.comp.presets.v1';

export function loadCustomCompositionPresets(): CompositionPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p): p is CompositionPreset => Boolean(p && p.version === 1 && typeof p.id === 'string' && Array.isArray(p.slots)));
  } catch {
    return [];
  }
}

export function saveCustomCompositionPresets(presets: CompositionPreset[]): void {
  try {
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets.slice(0, 24)));
  } catch { /* ignore */ }
}

/** Deterministic local preflight for CompositionJob. */
export function evaluateCompositionPreflight(
  job: CompositionJob,
  photoAssets: PhotoAssetSnapshot[],
  pdfSources: CompositionPdfSource[],
  printers: PrinterDescriptor[],
): CompositionPreflightReport {
  const blockers: CompositionPreflightIssue[] = [];
  const warnings: CompositionPreflightIssue[] = [
    { id: 'w-hw-margins', severity: 'warning', code: 'UNKNOWN_HARDWARE_MARGINS' },
  ];
  const infos: CompositionPreflightIssue[] = [];

  const sheet = getCompositionSheetMm(job.paperId, job.orientation);
  if (
    job.marginsMm.left + job.marginsMm.right >= sheet.widthMm - 10 ||
    job.marginsMm.top + job.marginsMm.bottom >= sheet.heightMm - 10 ||
    job.marginsMm.left < 0 || job.marginsMm.right < 0 || job.marginsMm.top < 0 || job.marginsMm.bottom < 0
  ) {
    blockers.push({ id: 'b-margins', severity: 'blocker', code: 'INVALID_MARGINS' });
  }

  if (!clampPrintCopies(job.copies).valid) {
    blockers.push({ id: 'b-copies', severity: 'blocker', code: 'INVALID_COPIES' });
  }

  if (job.printerDeviceId && !printers.some((p) => p.deviceId === job.printerDeviceId)) {
    blockers.push({ id: 'b-printer', severity: 'blocker', code: 'PRINTER_DISAPPEARED' });
  }

  const photoMap = new Map(photoAssets.map((a) => [a.id, a]));
  const pdfMap = new Map(pdfSources.map((s) => [s.id, s]));

  let totalPlacements = 0;
  let visiblePlacements = 0;

  for (const page of job.pages) {
    for (const pl of page.placements) {
      totalPlacements += 1;
      if (!pl.visible) continue;
      visiblePlacements += 1;

      if (!Number.isFinite(pl.wMm) || !Number.isFinite(pl.hMm) || pl.wMm <= 0.5 || pl.hMm <= 0.5 || !Number.isFinite(pl.xMm) || !Number.isFinite(pl.yMm)) {
        blockers.push({ id: `b-geom-${pl.id}`, severity: 'blocker', code: 'INVALID_GEOMETRY', pageId: page.id, placementId: pl.id });
        continue;
      }

      if (pl.xMm < -0.5 || pl.yMm < -0.5 || pl.xMm + pl.wMm > sheet.widthMm + 0.5 || pl.yMm + pl.hMm > sheet.heightMm + 0.5) {
        warnings.push({ id: `w-clip-${pl.id}`, severity: 'warning', code: 'OFF_PAGE_CLIP', pageId: page.id, placementId: pl.id });
      }

      if (pl.kind === 'image') {
        const asset = pl.assetId ? photoMap.get(pl.assetId) : undefined;
        if (!asset) {
          blockers.push({ id: `b-miss-${pl.id}`, severity: 'blocker', code: 'MISSING_ASSET', pageId: page.id, placementId: pl.id });
        } else {
          const { pxW, pxH } = effectivePixelsForPlacement(asset.widthPx, asset.heightPx, pl.rotationDeg);
          const ppi = computeEffectivePhotoPpi(pxW, pxH, pl.wMm, pl.hMm, pl.fitMode);
          if (ppi.tier === 'low') {
            warnings.push({ id: `w-ppi-${pl.id}`, severity: 'warning', code: 'LOW_EFFECTIVE_PPI', pageId: page.id, placementId: pl.id });
          }
        }
      } else if (pl.kind === 'pdfPage') {
        const src = pl.assetId ? pdfMap.get(pl.assetId) : undefined;
        const pIdx = pl.pdfPageIndex ?? 0;
        if (!src || pIdx < 0 || pIdx >= src.pageCount) {
          blockers.push({ id: `b-miss-pdf-${pl.id}`, severity: 'blocker', code: 'MISSING_ASSET', pageId: page.id, placementId: pl.id });
        }
      }
    }
  }

  if (totalPlacements === 0) {
    blockers.push({ id: 'b-empty', severity: 'blocker', code: 'EMPTY_JOB' });
  } else if (visiblePlacements === 0) {
    blockers.push({ id: 'b-all-hidden', severity: 'blocker', code: 'ALL_HIDDEN' });
  }

  return {
    blockers,
    warnings,
    infos,
    canDispatch: blockers.length === 0 && visiblePlacements > 0,
  };
}

function hexToRgbTuple(hex?: string): [number, number, number] {
  const clean = (hex || '#24282b').replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return [0.14, 0.16, 0.17];
}

/**
 * Compose a deterministic multi-page PDF from CompositionJob:
 * - Preserves vector PDF pages via `embedPage` (Form XObject) without rasterization.
 * - Embeds images with exact frame clipping (`Fit` / `Fill`).
 * - Renders selectable Unicode text via bundled `NotoSans-Regular.ttf` (`@pdf-lib/fontkit`).
 * - Excludes hidden placements, guides, margins, and UI chrome.
 */
export async function buildCompositionPdf(
  job: CompositionJob,
  getPreparedImage: (assetId: string, rotateDeg: 0 | 90 | 180 | 270) => Promise<{ bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }>,
  getPdfBytes: (pdfSourceId: string) => Uint8Array | undefined,
  fontBytes?: Uint8Array | null,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const sheet = getCompositionSheetMm(job.paperId, job.orientation);
  const sheetWPt = mmToPt(sheet.widthMm);
  const sheetHPt = mmToPt(sheet.heightMm);

  const doc = await PDFDocument.create();
  let textFont;
  if (fontBytes && fontBytes.byteLength > 0) {
    doc.registerFontkit(fontkit);
    textFont = await doc.embedFont(fontBytes, { subset: true });
  } else {
    textFont = await doc.embedFont(StandardFonts.Helvetica);
  }

  const loadedPdfs = new Map<string, PDFDocument>();

  for (const compPage of job.pages) {
    const page = doc.addPage([sheetWPt, sheetHPt]);
    for (const pl of compPage.placements) {
      if (!pl.visible || pl.wMm <= 0 || pl.hMm <= 0) continue;
      const fx = mmToPt(pl.xMm);
      const fw = mmToPt(pl.wMm);
      const fh = mmToPt(pl.hMm);
      const fyPdf = sheetHPt - mmToPt(pl.yMm) - fh;

      if (pl.kind === 'rect') {
        const [fr, fg, fb] = hexToRgbTuple(pl.fillColor || '#f3f1ea');
        const [sr, sg, sb] = hexToRgbTuple(pl.strokeColor || '#c8c4b8');
        page.drawRectangle({
          x: fx,
          y: fyPdf,
          width: fw,
          height: fh,
          color: pl.fillColor ? rgb(fr, fg, fb) : undefined,
          borderColor: pl.strokeWidthPt && pl.strokeWidthPt > 0 ? rgb(sr, sg, sb) : undefined,
          borderWidth: pl.strokeWidthPt || 0,
        });
      } else if (pl.kind === 'image' && pl.assetId) {
        const prepared = await getPreparedImage(pl.assetId, pl.rotationDeg);
        const img = prepared.mime === 'image/png'
          ? await doc.embedPng(prepared.bytes)
          : await doc.embedJpg(prepared.bytes);
        const ratio = pl.fitMode === 'fill'
          ? Math.max(fw / Math.max(1, img.width), fh / Math.max(1, img.height))
          : Math.min(fw / Math.max(1, img.width), fh / Math.max(1, img.height));
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        const dx = fx + (fw - dw) / 2;
        const dy = fyPdf + (fh - dh) / 2;

        page.pushOperators(pushGraphicsState(), rectangle(fx, fyPdf, fw, fh), clip(), endPath());
        page.drawImage(img, { x: dx, y: dy, width: dw, height: dh });
        page.pushOperators(popGraphicsState());
      } else if (pl.kind === 'pdfPage' && pl.assetId) {
        const srcBytes = getPdfBytes(pl.assetId);
        if (!srcBytes) continue;
        let srcDoc = loadedPdfs.get(pl.assetId);
        if (!srcDoc) {
          srcDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: false });
          loadedPdfs.set(pl.assetId, srcDoc);
        }
        const pIdx = Math.max(0, Math.min(srcDoc.getPageCount() - 1, pl.pdfPageIndex ?? 0));
        const embedded = await doc.embedPage(srcDoc.getPage(pIdx));
        const ratio = pl.fitMode === 'fill'
          ? Math.max(fw / Math.max(1, embedded.width), fh / Math.max(1, embedded.height))
          : Math.min(fw / Math.max(1, embedded.width), fh / Math.max(1, embedded.height));
        const dw = embedded.width * ratio;
        const dh = embedded.height * ratio;
        const dx = fx + (fw - dw) / 2;
        const dy = fyPdf + (fh - dh) / 2;

        page.pushOperators(pushGraphicsState(), rectangle(fx, fyPdf, fw, fh), clip(), endPath());
        page.drawPage(embedded, { x: dx, y: dy, width: dw, height: dh });
        page.pushOperators(popGraphicsState());
      } else if (pl.kind === 'text' && pl.text?.trim()) {
        const sizePt = Math.max(6, Math.min(120, pl.fontSizePt || 14));
        const lhPt = sizePt * (pl.lineHeight || 1.3);
        const [trC, tgC, tbC] = hexToRgbTuple(pl.color);
        const rawText = fontBytes
          ? pl.text
          : pl.text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E\n]/g, '?');
        const lines: string[] = [];
        for (const para of rawText.split('\n')) {
          const words = para.split(/\s+/).filter(Boolean);
          let cur = '';
          for (const w of words) {
            const cand = cur ? `${cur} ${w}` : w;
            if (textFont.widthOfTextAtSize(cand, sizePt) <= fw - 4 || !cur) {
              cur = cand;
            } else {
              lines.push(cur);
              cur = w;
            }
          }
          if (cur) lines.push(cur);
        }
        page.pushOperators(pushGraphicsState(), rectangle(fx, fyPdf, fw, fh), clip(), endPath());
        let cursorY = fyPdf + fh - sizePt;
        for (const line of lines) {
          if (cursorY < fyPdf - sizePt) break;
          const lw = textFont.widthOfTextAtSize(line, sizePt);
          const xLine = pl.align === 'center' ? fx + (fw - lw) / 2 : pl.align === 'right' ? fx + fw - lw : fx;
          page.drawText(line, { x: xLine, y: cursorY, size: sizePt, font: textFont, color: rgb(trC, tgC, tbC) });
          cursorY -= lhPt;
        }
        page.pushOperators(popGraphicsState());
      }
    }
  }

  const bytes = await doc.save({ useObjectStreams: false });
  return { bytes: new Uint8Array(bytes), pageCount: job.pages.length };
}
