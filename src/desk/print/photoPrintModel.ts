import { PDFDocument, PDFPage, degrees, drawImage, StandardFonts, clip, endPath, popGraphicsState, pushGraphicsState, rectangle, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  MM_PER_INCH,
  MM_PER_PT,
  PRINT_PAPER_PROFILES,
  clampPrintCopies,
  mmToPt,
  type PrintOrientation,
  type PrintPaperId,
  type PrinterDescriptor,
} from './printModel';

/**
 * Sapira Desk — Print Studio Phase 1.2: Photo Print & Contact Sheet Planner + PDF Composer.
 * Pure deterministic geometry in canonical millimeters (mm) / PDF points (pt).
 * UI theme (Pure/Classic) and screen Fit zoom NEVER alter the plan or exported PDF bytes.
 */

export type PhotoFitMode = 'fit' | 'fill';
export type PhotoFrameMode = 'size' | 'margins';
export type PhotoPrintScope = 'current' | 'allIncluded';
export type PhotoSortMode = 'manual' | 'name' | 'date';
export type PhotoPpiTier = 'high' | 'medium' | 'low' | 'unknown';

export interface PhotoSizePreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PHOTO_SIZE_PRESETS: PhotoSizePreset[] = [
  { id: '100x150', label: '100 × 150 mm (10×15 cm)', widthMm: 100, heightMm: 150 },
  { id: '130x180', label: '130 × 180 mm (13×18 cm)', widthMm: 130, heightMm: 180 },
  { id: '150x200', label: '150 × 200 mm (15×20 cm)', widthMm: 150, heightMm: 200 },
  { id: '180x120', label: '180 × 120 mm (18×12 cm)', widthMm: 180, heightMm: 120 },
  { id: '200x300', label: '200 × 300 mm (20×30 cm)', widthMm: 200, heightMm: 300 },
];

export interface PhotoAssetSnapshot {
  id: string;
  displayName: string;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  byteLength: number;
  sha256: string;
  /** Raw raster dimensions BEFORE EXIF normalization */
  rawWidthPx: number;
  rawHeightPx: number;
  /** EXIF orientation tag 1..8 (1 = upright, 6 = 90° CW, 8 = 270° CW) */
  exifOrientation: number;
  /** Effective upright pixel dimensions AFTER EXIF normalization (applied exactly once) */
  widthPx: number;
  heightPx: number;
  included: boolean;
  addedAt: number;
}

export type Insets = { left:number; right:number; top:number; bottom:number };
export interface PhotoPrintSettings {
  hardware?: Insets;
  hardwareAt?: number;
  panX?: number;
  panY?: number;
  printerDeviceId: string;
  paperId: PrintPaperId;
  orientation: PrintOrientation;
  scope: PhotoPrintScope;
  frameMode: PhotoFrameMode;
  presetId: string; // preset id or 'custom'
  customWidthMm: number;
  customHeightMm: number;
  marginMm: number; // used when frameMode === 'margins' (passepartout)
  offsetXMm: number;
  offsetYMm: number;
  fitMode: PhotoFitMode;
  rotateDeg: 0 | 90 | 180 | 270;
  copies: number;
}

export const DEFAULT_PHOTO_PRINT_SETTINGS: PhotoPrintSettings = {
  printerDeviceId: '',
  paperId: 'a4',
  orientation: 'portrait',
  scope: 'current',
  frameMode: 'size',
  presetId: '180x120',
  customWidthMm: 180,
  customHeightMm: 120,
  marginMm: 10,
  offsetXMm: 0,
  offsetYMm: 0,
  fitMode: 'fit',
  rotateDeg: 0,
  copies: 1,
};

export interface EffectivePpiMetrics {
  ppiX: number | null;
  ppiY: number | null;
  minPpi: number | null;
  tier: PhotoPpiTier;
  cropPxW: number;
  cropPxH: number;
  drawWMm: number;
  drawHMm: number;
  isCropped: boolean;
}

export interface PhotoPagePlacement {
  pageNumber: number; // 1-based output page
  assetId: string;
  displayName: string;
  frameXMm: number;
  frameYMm: number;
  frameWMm: number;
  frameHMm: number;
  drawXMm: number;
  drawYMm: number;
  drawWMm: number;
  drawHMm: number;
  rotateDeg: 0 | 90 | 180 | 270;
  fitMode: PhotoFitMode;
  overflowsSheet: boolean;
  ppi: EffectivePpiMetrics;
}

export interface PhotoPrintPlan {
  schemaVersion: 1;
  revision: string;
  request: PhotoPrintSettings;
  sources: { id:string; sha256:string }[];
  hardwareSource: 'manual' | 'unknown';
  canExport: boolean;
  sheetWidthMm: number;
  sheetHeightMm: number;
  sheetWidthPt: number;
  sheetHeightPt: number;
  orientation: PrintOrientation;
  copies: number;
  pageCount: number;
  totalContentPages: number;
  placements: PhotoPagePlacement[];
  warnings: string[];
  errors: string[];
  canDispatch: boolean;
}

export interface ContactSheetSettings {
  printerDeviceId: string;
  paperId: PrintPaperId;
  orientation: PrintOrientation;
  rows: number; // 1..8
  cols: number; // 1..8
  marginMm: number; // symmetric margin >= 0
  gapXMm: number; // >= 0
  gapYMm: number; // >= 0
  fitMode: PhotoFitMode;
  showFileName: boolean;
  showNumber: boolean;
  captionSizePt: number; // 8..12
  copies: number;
}

export const DEFAULT_CONTACT_SHEET_SETTINGS: ContactSheetSettings = {
  printerDeviceId: '',
  paperId: 'a4',
  orientation: 'portrait',
  rows: 3,
  cols: 2,
  marginMm: 12,
  gapXMm: 5,
  gapYMm: 5,
  fitMode: 'fit',
  showFileName: true,
  showNumber: true,
  captionSizePt: 9,
  copies: 1,
};

export interface ContactCellPlacement {
  globalIndex: number; // 1..N
  row: number; // 0-based
  col: number; // 0-based
  assetId: string;
  displayName: string;
  captionText: string;
  cellXMm: number;
  cellYMm: number;
  cellWMm: number;
  cellHMm: number;
  imgBoxXMm: number;
  imgBoxYMm: number;
  imgBoxWMm: number;
  imgBoxHMm: number;
  drawXMm: number;
  drawYMm: number;
  drawWMm: number;
  drawHMm: number;
  captionYMm: number;
  ppi: EffectivePpiMetrics;
}

export interface ContactSheetPage {
  sheetNumber: number; // 1-based
  cells: ContactCellPlacement[];
}

export interface ContactSheetPlan {
  sheetWidthMm: number;
  sheetHeightMm: number;
  sheetWidthPt: number;
  sheetHeightPt: number;
  orientation: PrintOrientation;
  rows: number;
  cols: number;
  capacityPerSheet: number;
  totalPhotos: number;
  totalSheets: number;
  copies: number;
  totalContentPages: number;
  pages: ContactSheetPage[];
  warnings: string[];
  errors: string[];
  canDispatch: boolean;
}

/** Normalize raw pixel dimensions by EXIF orientation (5,6,7,8 swap W/H) exactly once. */
export function normalizeDimensionsByExif(
  rawWidthPx: number,
  rawHeightPx: number,
  exifOrientation = 1,
): { widthPx: number; heightPx: number } {
  const swaps = exifOrientation === 5 || exifOrientation === 6 || exifOrientation === 7 || exifOrientation === 8;
  return swaps
    ? { widthPx: rawHeightPx, heightPx: rawWidthPx }
    : { widthPx: rawWidthPx, heightPx: rawHeightPx };
}

/** Effective pixel dimensions after EXIF (already normalized in asset) + user placement rotation. */
export function effectivePixelsForPlacement(
  uprightW: number,
  uprightH: number,
  rotateDeg: 0 | 90 | 180 | 270,
): { pxW: number; pxH: number } {
  return rotateDeg === 90 || rotateDeg === 270
    ? { pxW: uprightH, pxH: uprightW }
    : { pxW: uprightW, pxH: uprightH };
}

/**
 * Compute exact effective print PPI per axis using source pixels actually consumed
 * after crop & rotation divided by physical printed inches (NEVER upsampled).
 */
export function computeEffectivePhotoPpi(
  effPxW: number,
  effPxH: number,
  frameWMm: number,
  frameHMm: number,
  fitMode: PhotoFitMode,
): EffectivePpiMetrics {
  if (
    !Number.isFinite(effPxW) || !Number.isFinite(effPxH) ||
    !Number.isFinite(frameWMm) || !Number.isFinite(frameHMm) ||
    effPxW <= 0 || effPxH <= 0 || frameWMm <= 0 || frameHMm <= 0
  ) {
    return { ppiX: null, ppiY: null, minPpi: null, tier: 'unknown', cropPxW: 0, cropPxH: 0, drawWMm: 0, drawHMm: 0, isCropped: false };
  }

  let drawWMm: number;
  let drawHMm: number;
  let cropPxW: number;
  let cropPxH: number;
  let isCropped = false;

  if (fitMode === 'fit') {
    const scale = Math.min(frameWMm / effPxW, frameHMm / effPxH);
    drawWMm = effPxW * scale;
    drawHMm = effPxH * scale;
    cropPxW = effPxW;
    cropPxH = effPxH;
  } else {
    const scale = Math.max(frameWMm / effPxW, frameHMm / effPxH);
    drawWMm = frameWMm;
    drawHMm = frameHMm;
    cropPxW = frameWMm / scale;
    cropPxH = frameHMm / scale;
    isCropped = Math.abs(cropPxW - effPxW) > 0.5 || Math.abs(cropPxH - effPxH) > 0.5;
  }

  const ppiX = cropPxW * MM_PER_INCH / drawWMm;
  const ppiY = cropPxH * MM_PER_INCH / drawHMm;
  const minPpi = Math.min(ppiX, ppiY);
  const tier: PhotoPpiTier = minPpi >= 300 ? 'high' : minPpi >= 200 ? 'medium' : 'low';

  return {
    ppiX: ppiX,
    ppiY: ppiY,
    minPpi: minPpi,
    tier,
    cropPxW: cropPxW,
    cropPxH: cropPxH,
    drawWMm: drawWMm,
    drawHMm: drawHMm,
    isCropped,
  };
}

export function sortPhotoAssets(assets: PhotoAssetSnapshot[], mode: PhotoSortMode): PhotoAssetSnapshot[] {
  if (mode === 'manual') return assets;
  const copy = [...assets];
  if (mode === 'name') {
    copy.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { numeric: true, sensitivity: 'base' }) || a.id.localeCompare(b.id));
  } else {
    copy.sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id));
  }
  return copy;
}

export function buildPhotoPrintPlan(
  assets: PhotoAssetSnapshot[],
  selectedAssetId: string,
  settings: PhotoPrintSettings,
  printers: PrinterDescriptor[],
): PhotoPrintPlan {
  const prof = PRINT_PAPER_PROFILES[settings.paperId] || PRINT_PAPER_PROFILES.a4;
  const sheetWidthMm = settings.orientation === 'landscape' ? prof.heightMm : prof.widthMm;
  const sheetHeightMm = settings.orientation === 'landscape' ? prof.widthMm : prof.heightMm;
  const sheetWidthPt = mmToPt(sheetWidthMm);
  const sheetHeightPt = mmToPt(sheetHeightMm);

  const warnings: string[] = settings.hardware ? [] : ['UNKNOWN_HARDWARE_MARGINS'];
  const errors: string[] = [];

  if (settings.printerDeviceId && !printers.some((p) => p.deviceId === settings.printerDeviceId)) {
    warnings.push('PRINTER_DISAPPEARED');
    errors.push('PRINTER_DISAPPEARED');
  }

  const copiesCheck = clampPrintCopies(settings.copies);
  if (!copiesCheck.valid) errors.push('INVALID_COPIES');

  // Target list: either selected photo only or all included photos in order
  const targetAssets = settings.scope === 'allIncluded'
    ? assets.filter((a) => a.included)
    : assets.filter((a) => a.id === selectedAssetId);

  if (targetAssets.length === 0) {
    errors.push('NO_PHOTO_SELECTED');
  }

  if (![settings.offsetXMm,settings.offsetYMm,settings.panX ?? 0,settings.panY ?? 0].every(Number.isFinite)
      || Math.abs(settings.panX ?? 0)>1 || Math.abs(settings.panY ?? 0)>1) errors.push('INVALID_POSITION');
  if (targetAssets.some(a=>![a.widthPx,a.heightPx].every(x=>Number.isFinite(x)&&x>0))) errors.push('INVALID_SOURCE');
  if (settings.hardware && !validInsets(settings.hardware,sheetWidthMm,sheetHeightMm)) errors.push('INVALID_HARDWARE');
  // Single source of truth for frame geometry
  let frameWMm: number;
  let frameHMm: number;
  if (settings.frameMode === 'margins') {
    const m = settings.marginMm;
    if (!Number.isFinite(m) || m < 0 || m * 2 >= sheetWidthMm || m * 2 >= sheetHeightMm) {
      errors.push('INVALID_MARGINS');
      frameWMm = 0;
      frameHMm = 0;
    } else {
      frameWMm = sheetWidthMm - m * 2;
      frameHMm = sheetHeightMm - m * 2;
    }
  } else {
    const preset = PHOTO_SIZE_PRESETS.find((p) => p.id === settings.presetId);
    frameWMm = preset ? preset.widthMm : settings.customWidthMm;
    frameHMm = preset ? preset.heightMm : settings.customHeightMm;
    if (!Number.isFinite(frameWMm) || !Number.isFinite(frameHMm) || frameWMm < 10 || frameHMm < 10) {
      errors.push('INVALID_PHOTO_SIZE');
    }
  }

  const placements: PhotoPagePlacement[] = [];
  let anyLowPpi = false;
  let anyOverflow = false;
  let anyCropped = false;

  if (errors.every((e):boolean=>e==='PRINTER_DISAPPEARED') && frameWMm > 0 && frameHMm > 0) {
    const frameXMm = (sheetWidthMm - frameWMm) / 2 + (Number.isFinite(settings.offsetXMm) ? settings.offsetXMm : 0);
    const frameYMm = (sheetHeightMm - frameHMm) / 2 + (Number.isFinite(settings.offsetYMm) ? settings.offsetYMm : 0);
    const overflowsSheet =
      frameXMm < -1e-9 ||
      frameYMm < -1e-9 ||
      frameXMm + frameWMm > sheetWidthMm + 1e-9 ||
      frameYMm + frameHMm > sheetHeightMm + 1e-9;
    if (overflowsSheet) { anyOverflow = true; errors.push('PHOTO_OVERFLOWS_SHEET'); }
    const hw=settings.hardware;
    if(hw && (frameXMm<hw.left || frameYMm<hw.top || frameXMm+frameWMm>sheetWidthMm-hw.right || frameYMm+frameHMm>sheetHeightMm-hw.bottom)) warnings.push('CLIPPING_RISK');

    targetAssets.forEach((asset, idx) => {
      const { pxW, pxH } = effectivePixelsForPlacement(asset.widthPx, asset.heightPx, settings.rotateDeg);
      const ppi = computeEffectivePhotoPpi(pxW, pxH, frameWMm, frameHMm, settings.fitMode);
      if (ppi.tier === 'low') anyLowPpi = true;
      if (ppi.isCropped) anyCropped = true;

      let drawWMm: number;
      let drawHMm: number;
      if (settings.fitMode === 'fit') {
        drawWMm = ppi.drawWMm;
        drawHMm = ppi.drawHMm;
      } else {
        const scale = Math.max(frameWMm / Math.max(1, pxW), frameHMm / Math.max(1, pxH));
        drawWMm = pxW * scale;
        drawHMm = pxH * scale;
      }
      const drawXMm = frameXMm + (frameWMm - drawWMm) / 2 * (settings.fitMode==='fill' ? 1+(settings.panX ?? 0) : 1);
      const drawYMm = frameYMm + (frameHMm - drawHMm) / 2 * (settings.fitMode==='fill' ? 1+(settings.panY ?? 0) : 1);

      placements.push({
        pageNumber: idx + 1,
        assetId: asset.id,
        displayName: asset.displayName,
        frameXMm,
        frameYMm,
        frameWMm,
        frameHMm,
        drawXMm,
        drawYMm,
        drawWMm,
        drawHMm,
        rotateDeg: settings.rotateDeg,
        fitMode: settings.fitMode,
        overflowsSheet,
        ppi,
      });
    });
  }

  if (anyOverflow) warnings.push('PHOTO_OVERFLOWS_SHEET');
  if (anyCropped) warnings.push('FILL_CROPS_PHOTO');
  if (anyLowPpi) warnings.push('LOW_EFFECTIVE_PPI');

  const pageCount = placements.length;
  const sources = targetAssets.map(({id,sha256})=>({id,sha256}));
  const request = {...settings,hardware:settings.hardware && {...settings.hardware}};
  return freezePlan<PhotoPrintPlan>({
    schemaVersion:1, revision:JSON.stringify([request,sources,placements,errors]), request, sources,
    hardwareSource:settings.hardware?'manual':'unknown',
    canExport:pageCount>0 && errors.every((e):boolean=>e==='PRINTER_DISAPPEARED'),
    sheetWidthMm,
    sheetHeightMm,
    sheetWidthPt,
    sheetHeightPt,
    orientation: settings.orientation,
    copies: copiesCheck.valid ? copiesCheck.value : settings.copies,
    pageCount,
    totalContentPages: pageCount * (copiesCheck.valid ? copiesCheck.value : 0),
    placements,
    warnings,
    errors,
    canDispatch: errors.length === 0 && pageCount > 0,
  });
}

export function buildContactSheetPlan(
  assets: PhotoAssetSnapshot[],
  settings: ContactSheetSettings,
  printers: PrinterDescriptor[],
): ContactSheetPlan {
  const prof = PRINT_PAPER_PROFILES[settings.paperId] || PRINT_PAPER_PROFILES.a4;
  const sheetWidthMm = settings.orientation === 'landscape' ? prof.heightMm : prof.widthMm;
  const sheetHeightMm = settings.orientation === 'landscape' ? prof.widthMm : prof.heightMm;
  const sheetWidthPt = mmToPt(sheetWidthMm);
  const sheetHeightPt = mmToPt(sheetHeightMm);

  const warnings: string[] = ['UNKNOWN_HARDWARE_MARGINS'];
  const errors: string[] = [];

  if (settings.printerDeviceId && !printers.some((p) => p.deviceId === settings.printerDeviceId)) {
    warnings.push('PRINTER_DISAPPEARED');
    errors.push('PRINTER_DISAPPEARED');
  }

  const copiesCheck = clampPrintCopies(settings.copies);
  if (!copiesCheck.valid) errors.push('INVALID_COPIES');

  const rows = Number.isInteger(settings.rows) ? settings.rows : 0;
  const cols = Number.isInteger(settings.cols) ? settings.cols : 0;
  if (rows < 1 || rows > 8 || cols < 1 || cols > 8 || rows * cols > 64) {
    errors.push('INVALID_GRID');
  }

  const marginMm = Number.isFinite(settings.marginMm) ? settings.marginMm : -1;
  const gapXMm = Number.isFinite(settings.gapXMm) ? settings.gapXMm : -1;
  const gapYMm = Number.isFinite(settings.gapYMm) ? settings.gapYMm : -1;
  if (marginMm < 0 || gapXMm < 0 || gapYMm < 0) {
    errors.push('INVALID_SPACING');
  }

  const includedAssets = assets.filter((a) => a.included);
  if (includedAssets.length === 0) {
    errors.push('NO_PHOTOS_INCLUDED');
  }

  const usableW = sheetWidthMm - marginMm * 2;
  const usableH = sheetHeightMm - marginMm * 2;
  const cellW = cols > 0 ? (usableW - (cols - 1) * gapXMm) / cols : 0;
  const cellH = rows > 0 ? (usableH - (rows - 1) * gapYMm) / rows : 0;

  const hasCaption = settings.showFileName || settings.showNumber;
  const capPt = Math.max(8, Math.min(12, settings.captionSizePt || 9));
  const captionHMm = hasCaption ? capPt * MM_PER_PT * 1.45 + 1.8 : 0;
  const imgBoxH = cellH - captionHMm;

  if (rows >= 1 && cols >= 1 && (cellW < 6 || imgBoxH < 6)) {
    errors.push('CELL_TOO_SMALL');
  }

  const capacityPerSheet = Math.max(1, rows * cols);
  const totalSheets = includedAssets.length > 0 ? Math.ceil(includedAssets.length / capacityPerSheet) : 0;
  const pages: ContactSheetPage[] = [];
  let anyLowPpi = false;

  if (errors.length === 0) {
    for (let s = 0; s < totalSheets; s += 1) {
      const cells: ContactCellPlacement[] = [];
      const slice = includedAssets.slice(s * capacityPerSheet, (s + 1) * capacityPerSheet);
      slice.forEach((asset, localIdx) => {
        const globalIndex = s * capacityPerSheet + localIdx + 1;
        const row = Math.floor(localIdx / cols);
        const col = localIdx % cols;
        const cellXMm = marginMm + col * (cellW + gapXMm);
        const cellYMm = marginMm + row * (cellH + gapYMm);
        const imgBoxXMm = cellXMm;
        const imgBoxYMm = cellYMm;
        const imgBoxWMm = cellW;
        const imgBoxHMm = imgBoxH;

        const ppi = computeEffectivePhotoPpi(asset.widthPx, asset.heightPx, imgBoxWMm, imgBoxHMm, settings.fitMode);
        if (ppi.tier === 'low') anyLowPpi = true;

        let drawWMm: number;
        let drawHMm: number;
        if (settings.fitMode === 'fit') {
          drawWMm = ppi.drawWMm;
          drawHMm = ppi.drawHMm;
        } else {
          const scale = Math.max(imgBoxWMm / Math.max(1, asset.widthPx), imgBoxHMm / Math.max(1, asset.heightPx));
          drawWMm = asset.widthPx * scale;
          drawHMm = asset.heightPx * scale;
        }
        const drawXMm = imgBoxXMm + (imgBoxWMm - drawWMm) / 2;
        const drawYMm = imgBoxYMm + (imgBoxHMm - drawHMm) / 2;

        const parts: string[] = [];
        if (settings.showNumber) parts.push(`${globalIndex}.`);
        if (settings.showFileName) parts.push(asset.displayName);
        const captionText = parts.join(' ');

        cells.push({
          globalIndex,
          row,
          col,
          assetId: asset.id,
          displayName: asset.displayName,
          captionText,
          cellXMm,
          cellYMm,
          cellWMm: cellW,
          cellHMm: cellH,
          imgBoxXMm,
          imgBoxYMm,
          imgBoxWMm,
          imgBoxHMm,
          drawXMm,
          drawYMm,
          drawWMm,
          drawHMm,
          captionYMm: cellYMm + imgBoxHMm + 1.2,
          ppi,
        });
      });
      pages.push({ sheetNumber: s + 1, cells });
    }
  }

  if (settings.fitMode === 'fill' && includedAssets.length > 0) warnings.push('FILL_CROPS_PHOTO');
  if (anyLowPpi) warnings.push('LOW_EFFECTIVE_PPI');

  return {
    sheetWidthMm,
    sheetHeightMm,
    sheetWidthPt,
    sheetHeightPt,
    orientation: settings.orientation,
    rows,
    cols,
    capacityPerSheet,
    totalPhotos: includedAssets.length,
    totalSheets,
    copies: copiesCheck.valid ? copiesCheck.value : settings.copies,
    totalContentPages: totalSheets * (copiesCheck.valid ? copiesCheck.value : 0),
    pages,
    warnings,
    errors,
    canDispatch: errors.length === 0 && totalSheets > 0,
  };
}

/** Deterministic caption truncation using real PDF font width metrics so text never overflows cell bounds. */
function fitCaptionToWidth(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  sizePt: number,
  maxWidthPt: number,
): string {
  if (!text) return '';
  try {
    if (font.widthOfTextAtSize(text, sizePt) <= maxWidthPt) return text;
    const ellipsis = '…';
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const candidate = `${text.slice(0, mid)}${ellipsis}`;
      if (font.widthOfTextAtSize(candidate, sizePt) <= maxWidthPt) lo = mid;
      else hi = mid - 1;
    }
    return lo > 0 ? `${text.slice(0, lo)}${ellipsis}` : ellipsis;
  } catch {
    return text.slice(0, 24);
  }
}

async function embedImageForPdf(doc: PDFDocument, bytes: Uint8Array, mime: string) {
  if (mime === 'image/png') return doc.embedPng(bytes);
  return doc.embedJpg(bytes);
}

/**
 * Compose a deterministic multi-page PDF for Photo Print from an immutable PhotoPrintPlan.
 * Uses exact MediaBox (mm->pt) and PDF clipping for Fill mode without UI chrome or screenshots.
 */
export interface ColorRaster {
  compressed: Uint8Array;
  profile: Uint8Array;
  width: number;
  height: number;
}

function drawTagged(page:PDFPage,raster:ColorRaster,x:number,y:number,width:number,height:number){
  const context=page.doc.context;
  const icc=context.register(context.flateStream(raster.profile,{N:3,Alternate:'DeviceRGB'}));
  const image=context.register(context.stream(raster.compressed,{
    Type:'XObject',Subtype:'Image',Width:raster.width,Height:raster.height,
    BitsPerComponent:8,Filter:'FlateDecode',ColorSpace:['ICCBased',icc],
  }));
  const key=page.node.newXObject('Photo',image);
  page.pushOperators(...drawImage(key,{x,y,width,height,rotate:degrees(0),xSkew:degrees(0),ySkew:degrees(0)}));
}

export async function buildTonalSheet(plan:PhotoPrintPlan,rotation:PhotoPagePlacement['rotateDeg'],
  render:(index:number,angle:PhotoPagePlacement['rotateDeg'])=>Promise<ColorRaster>,labels:string[]){
  if(!plan.canExport||labels.length!==3)throw Error('INVALID_SHEET');
  const doc=await PDFDocument.create();
  const page=doc.addPage([plan.sheetWidthPt,plan.sheetHeightPt]);
  const slot=(plan.sheetWidthMm-40)/3;
  const height=Math.min(65,plan.sheetHeightMm-55);
  for(let i=0;i<3;i++){
    const image=await render(i,rotation);
    const fit=computeEffectivePhotoPpi(image.width,image.height,slot,height,'fit');
    const x=15+i*(slot+5);
    drawTagged(page,image,mmToPt(x+(slot-fit.drawWMm)/2),mmToPt(plan.sheetHeightMm-15-(height+fit.drawHMm)/2),
      mmToPt(fit.drawWMm),mmToPt(fit.drawHMm));
    page.drawText(labels[i],{x:mmToPt(x),y:mmToPt(plan.sheetHeightMm-height-21),size:9});
  }
  for(let i=0;i<=10;i++)page.drawRectangle({x:mmToPt(15+i*9),y:mmToPt(plan.sheetHeightMm-height-35),
    width:mmToPt(9),height:mmToPt(7),color:rgb(i/10,i/10,i/10)});
  return doc.save();
}

export async function buildPhotoPrintPdf(
  plan: PhotoPrintPlan,
  getPreparedImage: (assetId: string, rotateDeg: 0 | 90 | 180 | 270) => Promise<ColorRaster | { bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }>,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (!plan.canExport || plan.placements.length === 0) {
    throw new Error('photo-print-plan-invalid');
  }
  const doc = await PDFDocument.create();
  for (const pl of plan.placements) {
    const page = doc.addPage([plan.sheetWidthPt, plan.sheetHeightPt]);
    const prepared = await getPreparedImage(pl.assetId, pl.rotateDeg);


    const fx = mmToPt(pl.frameXMm);
    const fw = mmToPt(pl.frameWMm);
    const fh = mmToPt(pl.frameHMm);
    const fyPdf = plan.sheetHeightPt - mmToPt(pl.frameYMm) - fh;

    const dx = mmToPt(pl.drawXMm);
    const dw = mmToPt(pl.drawWMm);
    const dh = mmToPt(pl.drawHMm);
    const dyPdf = plan.sheetHeightPt - mmToPt(pl.drawYMm) - dh;

    page.pushOperators(pushGraphicsState(), rectangle(fx, fyPdf, fw, fh), clip(), endPath());
    if ('compressed' in prepared) drawTagged(page,prepared,dx,dyPdf,dw,dh);
    else page.drawImage(await embedImageForPdf(doc,prepared.bytes,prepared.mime),{x:dx,y:dyPdf,width:dw,height:dh});
    page.pushOperators(popGraphicsState());
  }
  const bytes = await doc.save({ useObjectStreams: false });
  return { bytes: new Uint8Array(bytes), pageCount: plan.placements.length };
}

/**
 * Compose a deterministic multi-page Contact Sheet PDF with exact cell clipping and
 * real selectable Unicode captions (embedded Noto Sans OFL via fontkit when supplied).
 */
export async function buildContactSheetPdf(
  plan: ContactSheetPlan,
  settings: ContactSheetSettings,
  getPreparedImage: (assetId: string) => Promise<{ bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }>,
  fontBytes?: Uint8Array | null,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (!plan.canDispatch || plan.pages.length === 0) {
    throw new Error('contact-sheet-plan-invalid');
  }
  const doc = await PDFDocument.create();
  let captionFont;
  if (fontBytes && fontBytes.byteLength > 0) {
    doc.registerFontkit(fontkit);
    captionFont = await doc.embedFont(fontBytes, { subset: true });
  } else {
    captionFont = await doc.embedFont(StandardFonts.Helvetica);
  }
  const capPt = Math.max(8, Math.min(12, settings.captionSizePt || 9));
  const embeddedCache = new Map<string, Awaited<ReturnType<typeof embedImageForPdf>>>();

  for (const sheet of plan.pages) {
    const page = doc.addPage([plan.sheetWidthPt, plan.sheetHeightPt]);
    for (const cell of sheet.cells) {
      let img = embeddedCache.get(cell.assetId);
      if (!img) {
        const prepared = await getPreparedImage(cell.assetId);
        img = await embedImageForPdf(doc, prepared.bytes, prepared.mime);
        embeddedCache.set(cell.assetId, img);
      }

      const bx = mmToPt(cell.imgBoxXMm);
      const bw = mmToPt(cell.imgBoxWMm);
      const bh = mmToPt(cell.imgBoxHMm);
      const byPdf = plan.sheetHeightPt - mmToPt(cell.imgBoxYMm) - bh;

      const dx = mmToPt(cell.drawXMm);
      const dw = mmToPt(cell.drawWMm);
      const dh = mmToPt(cell.drawHMm);
      const dyPdf = plan.sheetHeightPt - mmToPt(cell.drawYMm) - dh;

      page.pushOperators(pushGraphicsState(), rectangle(bx, byPdf, bw, bh), clip(), endPath());
      page.drawImage(img, { x: dx, y: dyPdf, width: dw, height: dh });
      page.pushOperators(popGraphicsState());

      if (cell.captionText) {
        const safeText = fontBytes ? cell.captionText : cell.captionText.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, '?');
        const fitted = fitCaptionToWidth(safeText, captionFont, capPt, bw);
        const capYPdf = plan.sheetHeightPt - mmToPt(cell.captionYMm) - capPt * 0.9;
        page.drawText(fitted, {
          x: bx,
          y: capYPdf,
          size: capPt,
          font: captionFont,
          color: rgb(0.18, 0.2, 0.22),
        });
      }
    }
  }

  const bytes = await doc.save({ useObjectStreams: false });
  return { bytes: new Uint8Array(bytes), pageCount: plan.pages.length };
}

function freezePlan<T>(value:T):T {
  if(value && typeof value==='object'){
    Object.values(value).forEach(freezePlan);
    Object.freeze(value);
  }
  return value;
}

export function parseMm(raw:string) {
  const value=raw.trim().replace(',','.');
  if(!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return null;
  const n=Number(value);
  return Number.isFinite(n) ? n : null;
}

export function validInsets(i:Insets,w:number,h:number) {
  return [i.left,i.right,i.top,i.bottom].every(v=>Number.isFinite(v)&&v>=0)
    && i.left+i.right<w && i.top+i.bottom<h;
}

export function safeFrame(w:number,h:number,m:number,i:Insets){
  const x=Math.max(m,i.left,i.right),y=Math.max(m,i.top,i.bottom);
  return [x,y,w-2*x,h-2*y] as const;
}

// SVG rotates about the image centre, after laying out the unrotated rectangle.
export function previewRect(p:PhotoPagePlacement){
  const swap=p.rotateDeg===90||p.rotateDeg===270;
  const width=swap?p.drawHMm:p.drawWMm,height=swap?p.drawWMm:p.drawHMm;
  return {x:p.drawXMm+(p.drawWMm-width)/2-p.frameXMm,
    y:p.drawYMm+(p.drawHMm-height)/2-p.frameYMm,width,height,
    transform:'rotate('+p.rotateDeg+' '+(p.drawXMm+p.drawWMm/2-p.frameXMm)+' '+(p.drawYMm+p.drawHMm/2-p.frameYMm)+')'};
}
