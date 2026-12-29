import {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  PDFRawStream,
  PDFRef,
  PDFString,
  decodePDFRawStream,
  popGraphicsState,
  pushGraphicsState,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  sanitizeScanFileName,
  validateCropRecipe,
  type ScanMimeType,
  type ScanPage,
  type ScanSession,
} from './scanModel';
import { assembleOcrPlainText, getLowConfidenceQueue, ocrBoxToPdfPt } from './scanOcr';

export type ScanExportMode = 'searchable-pdf' | 'image-pdf' | 'txt-utf8' | 'page-images';
export type ScanPhysicalSizePolicy = 'source-or-dpi' | 'custom-dpi' | 'fit-a4' | 'fit-a5' | 'fit-letter';
export type ScanImageQuality = 'png-lossless' | 'jpeg-high' | 'jpeg-balanced';

export interface ScanExportOptions {
  mode: ScanExportMode;
  physicalSizePolicy: ScanPhysicalSizePolicy;
  customDpi: number;
  imageQuality: ScanImageQuality;
  acknowledgeFlattenPdf?: boolean;
}

export const DEFAULT_SCAN_EXPORT_OPTIONS: ScanExportOptions = {
  mode: 'searchable-pdf',
  physicalSizePolicy: 'source-or-dpi',
  customDpi: 300,
  imageQuality: 'jpeg-high',
  acknowledgeFlattenPdf: false,
};

export interface ScanExportPagePlan {
  pageId: string;
  pageIndex: number;
  sourceRef: string;
  sourceMime: ScanMimeType;
  sourceSha256: string;
  recipeRevision: number;
  widthPt: number | null;
  heightPt: number | null;
  sizeProvenance: 'pdf-box' | 'declared-dpi' | 'user-dpi' | 'user-preset' | 'unknown';
  hasCurrentOcr: boolean;
  ocrStale: boolean;
  lowConfidenceCount: number;
  wordCount: number;
}

export interface ScanExportPlan {
  version: 1;
  sessionId: string;
  sessionRevision: number;
  sessionTitle: string;
  mode: ScanExportMode;
  options: ScanExportOptions;
  pages: ScanExportPagePlan[];
  createdAt: number;
}

export type ScanPreflightSeverity = 'blocker' | 'warning' | 'info' | 'not-run';

export interface ScanPreflightFinding {
  id: string;
  severity: ScanPreflightSeverity;
  code:
    | 'EMPTY_SESSION'
    | 'MISSING_SOURCE_ASSET'
    | 'INVALID_EDIT_RECIPE'
    | 'UNKNOWN_PHYSICAL_SIZE'
    | 'STALE_OCR'
    | 'MISSING_OCR'
    | 'PARTIAL_OCR'
    | 'UNREVIEWED_LOW_CONFIDENCE'
    | 'SOURCE_PDF_FLATTEN_NOTICE'
    | 'NO_PDFA_CLAIM';
  pageIds?: string[];
  count?: number;
  detail?: string;
}

export interface ScanPreflightReport {
  canExport: boolean;
  blockers: ScanPreflightFinding[];
  warnings: ScanPreflightFinding[];
  infos: ScanPreflightFinding[];
  notRun: ScanPreflightFinding[];
}

export interface ScanRenderedExportPage {
  pageId: string;
  imageBytes: Uint8Array;
  imageFormat: 'png' | 'jpeg';
  widthPx: number;
  heightPx: number;
}

export interface ScanPdfPostflightResult {
  ok: boolean;
  header: string;
  hasEof: boolean;
  byteLength: number;
  sha256: string;
  pageCount: number;
  pageBoxesPt: Array<{ widthPt: number; heightPt: number }>;
  hasEmbeddedFont: boolean;
  hasToUnicode: boolean;
  hasInvisibleTextMode: boolean;
  imageCount: number;
  errors: string[];
}

export interface ScanExportReceipt {
  id: string;
  mode: ScanExportMode;
  fileName: string;
  filePath?: string;
  byteLength: number;
  sha256: string;
  pageCount: number;
  validatedSessionRevision: number;
  postflightOk: boolean;
  findings: string[];
  createdAt: number;
}

const PT_PER_MM = 72 / 25.4;
const PRESET_SIZES_PT: Record<'fit-a4' | 'fit-a5' | 'fit-letter', { w: number; h: number }> = {
  'fit-a4': { w: 210 * PT_PER_MM, h: 297 * PT_PER_MM },
  'fit-a5': { w: 148 * PT_PER_MM, h: 210 * PT_PER_MM },
  'fit-letter': { w: 8.5 * 72, h: 11 * 72 },
};

function computeCropScale(page: ScanPage): { scaleX: number; scaleY: number } {
  const crop = page.editRecipe.crop;
  if (!crop) return { scaleX: 1, scaleY: 1 };
  if (crop.mode === 'rect') {
    return {
      scaleX: Math.max(0.05, Math.min(1, crop.width)),
      scaleY: Math.max(0.05, Math.min(1, crop.height)),
    };
  }
  const [tl, tr, br, bl] = crop.corners;
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  return {
    scaleX: Math.max(0.05, Math.min(1, Math.max(dist(tl, tr), dist(bl, br)))),
    scaleY: Math.max(0.05, Math.min(1, Math.max(dist(tl, bl), dist(tr, br)))),
  };
}

/**
 * Resolves physical page dimensions in PDF points (1/72 in) without ever silently defaulting unknown rasters to A4.
 */
export function resolvePagePhysicalSizePt(
  session: ScanSession,
  page: ScanPage,
  options: ScanExportOptions,
): { widthPt: number | null; heightPt: number | null; sizeProvenance: ScanExportPagePlan['sizeProvenance'] } {
  const asset = session.assets[page.sourceRef];
  const { scaleX, scaleY } = computeCropScale(page);
  const swap = page.editRecipe.rotateDeg === 90 || page.editRecipe.rotateDeg === 270;

  const applyTransform = (w: number, h: number) => {
    const cw = Math.max(18, w * scaleX);
    const ch = Math.max(18, h * scaleY);
    return swap ? { widthPt: ch, heightPt: cw } : { widthPt: cw, heightPt: ch };
  };

  if (options.physicalSizePolicy === 'fit-a4' || options.physicalSizePolicy === 'fit-a5' || options.physicalSizePolicy === 'fit-letter') {
    const preset = PRESET_SIZES_PT[options.physicalSizePolicy];
    // Determine source orientation so landscape scans get landscape preset rather than squishing
    const rawW = page.originalGeometry.pdfBoxPt?.width ?? page.originalGeometry.widthPx ?? asset?.pixelWidth ?? preset.w;
    const rawH = page.originalGeometry.pdfBoxPt?.height ?? page.originalGeometry.heightPx ?? asset?.pixelHeight ?? preset.h;
    const eff = applyTransform(rawW, rawH);
    const isLandscape = eff.widthPt > eff.heightPt;
    const targetW = isLandscape ? Math.max(preset.w, preset.h) : Math.min(preset.w, preset.h);
    const targetH = isLandscape ? Math.min(preset.w, preset.h) : Math.max(preset.w, preset.h);
    const aspect = eff.widthPt / Math.max(1, eff.heightPt);
    const boxAspect = targetW / targetH;
    const finalW = aspect >= boxAspect ? targetW : targetH * aspect;
    const finalH = aspect >= boxAspect ? targetW / aspect : targetH;
    return {
      widthPt: Math.round(finalW * 100) / 100,
      heightPt: Math.round(finalH * 100) / 100,
      sizeProvenance: 'user-preset',
    };
  }

  if (options.physicalSizePolicy === 'custom-dpi') {
    const dpi = Math.max(72, Math.min(600, Number(options.customDpi) || 300));
    const pxW = page.originalGeometry.widthPx ?? asset?.pixelWidth;
    const pxH = page.originalGeometry.heightPx ?? asset?.pixelHeight;
    if (pxW && pxH) {
      const t = applyTransform((pxW / dpi) * 72, (pxH / dpi) * 72);
      return {
        widthPt: Math.round(t.widthPt * 100) / 100,
        heightPt: Math.round(t.heightPt * 100) / 100,
        sizeProvenance: 'user-dpi',
      };
    }
    if (page.originalGeometry.pdfBoxPt) {
      const t = applyTransform(page.originalGeometry.pdfBoxPt.width, page.originalGeometry.pdfBoxPt.height);
      return {
        widthPt: Math.round(t.widthPt * 100) / 100,
        heightPt: Math.round(t.heightPt * 100) / 100,
        sizeProvenance: 'pdf-box',
      };
    }
    return { widthPt: null, heightPt: null, sizeProvenance: 'unknown' };
  }

  // Policy: 'source-or-dpi'
  if (page.originalGeometry.pdfBoxPt && page.originalGeometry.pdfBoxPt.width > 0 && page.originalGeometry.pdfBoxPt.height > 0) {
    const t = applyTransform(page.originalGeometry.pdfBoxPt.width, page.originalGeometry.pdfBoxPt.height);
    return {
      widthPt: Math.round(t.widthPt * 100) / 100,
      heightPt: Math.round(t.heightPt * 100) / 100,
      sizeProvenance: 'pdf-box',
    };
  }

  if (
    asset &&
    (asset.dpi.provenance === 'declared' || asset.dpi.provenance === 'verified') &&
    asset.dpi.x &&
    asset.dpi.y &&
    asset.dpi.x > 0 &&
    asset.dpi.y > 0
  ) {
    const pxW = page.originalGeometry.widthPx ?? asset.pixelWidth;
    const pxH = page.originalGeometry.heightPx ?? asset.pixelHeight;
    if (pxW && pxH) {
      const t = applyTransform((pxW / asset.dpi.x) * 72, (pxH / asset.dpi.y) * 72);
      return {
        widthPt: Math.round(t.widthPt * 100) / 100,
        heightPt: Math.round(t.heightPt * 100) / 100,
        sizeProvenance: 'declared-dpi',
      };
    }
  }

  return { widthPt: null, heightPt: null, sizeProvenance: 'unknown' };
}

/** Builds an immutable ScanExportPlan snapshot from the current session state. */
export function buildScanExportPlan(session: ScanSession, options: ScanExportOptions): ScanExportPlan {
  const pages: ScanExportPagePlan[] = [];
  session.orderedPageIds.forEach((pageId, pageIndex) => {
    const page = session.pages[pageId];
    if (!page) return;
    const asset = session.assets[page.sourceRef];
    const size = resolvePagePhysicalSizePt(session, page, options);
    const hasCurrentOcr = Boolean(page.ocrResult && page.ocrStatus === 'current' && page.ocrSourceRecipeRevision === page.recipeRevision);
    const ocrStale = page.ocrStatus === 'stale' || (Boolean(page.ocrResult) && !hasCurrentOcr);
    const lowConfidenceCount = hasCurrentOcr && page.ocrResult ? getLowConfidenceQueue(page.ocrResult).length : 0;
    const wordCount = hasCurrentOcr && page.ocrResult ? page.ocrResult.words.length : 0;

    pages.push({
      pageId,
      pageIndex,
      sourceRef: page.sourceRef,
      sourceMime: asset?.mime ?? 'image/jpeg',
      sourceSha256: asset?.sha256 ?? '',
      recipeRevision: page.recipeRevision,
      widthPt: size.widthPt,
      heightPt: size.heightPt,
      sizeProvenance: size.sizeProvenance,
      hasCurrentOcr,
      ocrStale,
      lowConfidenceCount,
      wordCount,
    });
  });

  return {
    version: 1,
    sessionId: session.id,
    sessionRevision: session.revision,
    sessionTitle: session.title,
    mode: options.mode,
    options: { ...options },
    pages,
    createdAt: Date.now(),
  };
}

/** Evaluates preflight checks strictly against the immutable ScanExportPlan. */
export function evaluateScanPreflight(session: ScanSession, plan: ScanExportPlan): ScanPreflightReport {
  const blockers: ScanPreflightFinding[] = [];
  const warnings: ScanPreflightFinding[] = [];
  const infos: ScanPreflightFinding[] = [];
  const notRun: ScanPreflightFinding[] = [];

  if (plan.pages.length === 0) {
    blockers.push({ id: 'empty-session', severity: 'blocker', code: 'EMPTY_SESSION' });
    return { canExport: false, blockers, warnings, infos, notRun };
  }

  const missingAssetPages: string[] = [];
  const invalidRecipePages: string[] = [];
  const unknownSizePages: string[] = [];
  const staleOcrPages: string[] = [];
  const noOcrPages: string[] = [];
  const pdfSourcePages: string[] = [];
  let totalLowConfidence = 0;

  for (const p of plan.pages) {
    const rawPage = session.pages[p.pageId];
    if (!rawPage || !session.assets[p.sourceRef]) {
      missingAssetPages.push(p.pageId);
      continue;
    }
    if (!validateCropRecipe(rawPage.editRecipe.crop)) {
      invalidRecipePages.push(p.pageId);
    }
    if ((plan.mode === 'searchable-pdf' || plan.mode === 'image-pdf') && (p.widthPt === null || p.heightPt === null)) {
      unknownSizePages.push(p.pageId);
    }
    if (p.ocrStale) staleOcrPages.push(p.pageId);
    if (!p.hasCurrentOcr) noOcrPages.push(p.pageId);
    if (p.sourceMime === 'application/pdf') pdfSourcePages.push(p.pageId);
    totalLowConfidence += p.lowConfidenceCount;
  }

  if (missingAssetPages.length > 0) {
    blockers.push({
      id: 'missing-assets',
      severity: 'blocker',
      code: 'MISSING_SOURCE_ASSET',
      pageIds: missingAssetPages,
      count: missingAssetPages.length,
    });
  }

  if (invalidRecipePages.length > 0) {
    blockers.push({
      id: 'invalid-recipe',
      severity: 'blocker',
      code: 'INVALID_EDIT_RECIPE',
      pageIds: invalidRecipePages,
      count: invalidRecipePages.length,
    });
  }

  if (unknownSizePages.length > 0) {
    blockers.push({
      id: 'unknown-physical-size',
      severity: 'blocker',
      code: 'UNKNOWN_PHYSICAL_SIZE',
      pageIds: unknownSizePages,
      count: unknownSizePages.length,
    });
  }

  if (plan.mode === 'searchable-pdf') {
    if (staleOcrPages.length > 0) {
      blockers.push({
        id: 'stale-ocr',
        severity: 'blocker',
        code: 'STALE_OCR',
        pageIds: staleOcrPages,
        count: staleOcrPages.length,
      });
    }
    if (noOcrPages.length === plan.pages.length) {
      blockers.push({
        id: 'missing-ocr',
        severity: 'blocker',
        code: 'MISSING_OCR',
        pageIds: noOcrPages,
        count: noOcrPages.length,
      });
    } else if (noOcrPages.length > 0 && staleOcrPages.length === 0) {
      warnings.push({
        id: 'partial-ocr',
        severity: 'warning',
        code: 'PARTIAL_OCR',
        pageIds: noOcrPages,
        count: noOcrPages.length,
      });
    }
  } else if (plan.mode === 'txt-utf8') {
    if (staleOcrPages.length > 0) {
      blockers.push({
        id: 'stale-ocr-txt',
        severity: 'blocker',
        code: 'STALE_OCR',
        pageIds: staleOcrPages,
        count: staleOcrPages.length,
      });
    }
    if (noOcrPages.length === plan.pages.length) {
      blockers.push({
        id: 'missing-ocr-txt',
        severity: 'blocker',
        code: 'MISSING_OCR',
        pageIds: noOcrPages,
        count: noOcrPages.length,
      });
    }
  }

  if ((plan.mode === 'searchable-pdf' || plan.mode === 'txt-utf8') && totalLowConfidence > 0) {
    warnings.push({
      id: 'unreviewed-low-conf',
      severity: 'warning',
      code: 'UNREVIEWED_LOW_CONFIDENCE',
      count: totalLowConfidence,
    });
  }

  if ((plan.mode === 'searchable-pdf' || plan.mode === 'image-pdf') && pdfSourcePages.length > 0) {
    if (!plan.options.acknowledgeFlattenPdf) {
      warnings.push({
        id: 'source-pdf-flatten',
        severity: 'warning',
        code: 'SOURCE_PDF_FLATTEN_NOTICE',
        pageIds: pdfSourcePages,
        count: pdfSourcePages.length,
      });
    } else {
      infos.push({
        id: 'source-pdf-flatten-ack',
        severity: 'info',
        code: 'SOURCE_PDF_FLATTEN_NOTICE',
        pageIds: pdfSourcePages,
        count: pdfSourcePages.length,
      });
    }
  }

  if (plan.mode === 'searchable-pdf' || plan.mode === 'image-pdf') {
    notRun.push({
      id: 'no-pdfa-claim',
      severity: 'not-run',
      code: 'NO_PDFA_CLAIM',
    });
  }

  return {
    canExport: blockers.length === 0,
    blockers,
    warnings,
    infos,
    notRun,
  };
}

/** Computes SHA-256 hex digest using standard Web Crypto (supported in Electron/Chromium and Node 18+). */
export async function computeBytesSha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('web-crypto-sha256-unavailable');
  }
  const digest = await subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates a real PDF (image-only or Searchable PDF with aligned invisible Unicode text via PDF `3 Tr` rendering mode).
 * Preserves mixed page sizes and orientations per page.
 */
export async function buildScanPdf(
  session: ScanSession,
  plan: ScanExportPlan,
  renderedPages: ScanRenderedExportPage[],
  fontBytes?: Uint8Array | null,
): Promise<{ bytes: Uint8Array; postflight: ScanPdfPostflightResult }> {
  if (plan.mode !== 'searchable-pdf' && plan.mode !== 'image-pdf') {
    throw new Error('scan-export-invalid-pdf-mode');
  }
  if (renderedPages.length !== plan.pages.length) {
    throw new Error('scan-export-page-count-mismatch');
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  pdfDoc.setTitle(plan.sessionTitle || 'Sapira Scan');
  pdfDoc.setCreator('Sapira Desk · Scan & OCR Studio');
  pdfDoc.setProducer('Sapira Desk (pdf-lib)');
  pdfDoc.setCreationDate(new Date(plan.createdAt));

  const pageMap = new Map<string, ScanRenderedExportPage>();
  for (const rp of renderedPages) pageMap.set(rp.pageId, rp);

  const needsTextLayer = plan.mode === 'searchable-pdf' && plan.pages.some((p) => p.hasCurrentOcr && p.wordCount > 0);
  if (needsTextLayer && (!fontBytes || fontBytes.byteLength < 1000)) {
    throw new Error('scan-export-missing-font');
  }
  const embeddedFont = needsTextLayer && fontBytes ? await pdfDoc.embedFont(fontBytes, { subset: true }) : null;

  for (const pPlan of plan.pages) {
    if (pPlan.widthPt === null || pPlan.heightPt === null) {
      throw new Error(`scan-export-unknown-page-size:${pPlan.pageId}`);
    }
    const rendered = pageMap.get(pPlan.pageId);
    if (!rendered) {
      throw new Error(`scan-export-missing-rendered-page:${pPlan.pageId}`);
    }

    const page = pdfDoc.addPage([pPlan.widthPt, pPlan.heightPt]);
    const embeddedImage =
      rendered.imageFormat === 'png'
        ? await pdfDoc.embedPng(rendered.imageBytes)
        : await pdfDoc.embedJpg(rendered.imageBytes);

    page.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width: pPlan.widthPt,
      height: pPlan.heightPt,
    });

    const rawPage = session.pages[pPlan.pageId];
    if (
      plan.mode === 'searchable-pdf' &&
      embeddedFont &&
      pPlan.hasCurrentOcr &&
      rawPage?.ocrResult &&
      rawPage.ocrResult.words.length > 0
    ) {
      const ocr = rawPage.ocrResult;
      // Set PDF Text Rendering Mode = 3 (Invisible — selectable & searchable, zero visual ink)
      page.pushOperators(
        pushGraphicsState(),
        PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(3)]),
      );

      for (let i = 0; i < ocr.words.length; i++) {
        const w = ocr.words[i];
        if (w.reviewState === 'skipped') continue;
        const clean = w.text.replace(/[\r\n\t]+/g, ' ').trim();
        if (!clean) continue;
        const nextWord = ocr.words[i + 1];
        const sameLine =
          nextWord && nextWord.blockIndex === w.blockIndex && nextWord.lineIndex === w.lineIndex;
        const token = sameLine ? `${clean} ` : clean;

        const boxPt = ocrBoxToPdfPt(
          w.bbox,
          ocr.imageWidthPx,
          ocr.imageHeightPx,
          pPlan.widthPt,
          pPlan.heightPt,
        );
        // Scale font size to fit word box height and width conservatively
        let fontSize = Math.max(4, Math.min(72, boxPt.heightPt * 0.85));
        try {
          const measuredW = embeddedFont.widthOfTextAtSize(clean, fontSize);
          if (measuredW > boxPt.widthPt * 1.15 && measuredW > 0) {
            fontSize = Math.max(3, fontSize * (boxPt.widthPt / measuredW));
          }
          page.drawText(token, {
            x: Math.max(0, Math.min(pPlan.widthPt - 1, boxPt.xPt)),
            y: Math.max(0, Math.min(pPlan.heightPt - 1, boxPt.yPt + boxPt.heightPt * 0.15)),
            size: fontSize,
            font: embeddedFont,
          });
        } catch {
          // Skip unencodable control glyphs without aborting the entire document
        }
      }

      page.pushOperators(popGraphicsState());
    }
  }

  // Stamp catalog Lang metadata when OCR languages are present
  const firstLang = session.orderedPageIds
    .map((id) => session.pages[id]?.ocrResult?.languages?.[0])
    .find(Boolean);
  if (firstLang) {
    const langTag = firstLang === 'ron' ? 'ro-RO' : firstLang === 'ita' ? 'it-IT' : 'en-US';
    pdfDoc.catalog.set(PDFName.of('Lang'), PDFString.of(langTag));
  }

  const bytes = await pdfDoc.save({ useObjectStreams: false });
  const postflight = await verifyScanPdfBytes(bytes, plan);
  return { bytes, postflight };
}

/**
 * Independent byte-level postflight validator: parses serialized PDF bytes in a fresh PDFDocument
 * instance, checks structural integrity, exact page count, MediaBox geometry vs plan, embedded fonts,
 * ToUnicode CMaps, and PDF `3 Tr` invisible text operators.
 */
export async function verifyScanPdfBytes(
  bytes: Uint8Array,
  expectedPlan: ScanExportPlan,
): Promise<ScanPdfPostflightResult> {
  const errors: string[] = [];
  const decoder = new TextDecoder('latin1');
  const head = decoder.decode(bytes.subarray(0, Math.min(32, bytes.byteLength)));
  const tail = decoder.decode(bytes.subarray(Math.max(0, bytes.byteLength - 64)));
  const headerMatch = head.match(/^%PDF-\d\.\d/);
  const header = headerMatch ? headerMatch[0] : '';
  const hasEof = tail.includes('%%EOF');
  const sha256 = await computeBytesSha256Hex(bytes);

  if (!header) errors.push('missing-pdf-header');
  if (!hasEof) errors.push('missing-pdf-eof');

  let pageCount = 0;
  const pageBoxesPt: Array<{ widthPt: number; heightPt: number }> = [];
  let hasEmbeddedFont = false;
  let hasToUnicode = false;
  let hasInvisibleTextMode = false;
  let imageCount = 0;

  try {
    const loaded = await PDFDocument.load(bytes, { updateMetadata: false });
    const pages = loaded.getPages();
    pageCount = pages.length;

    if (pageCount !== expectedPlan.pages.length) {
      errors.push(`page-count-mismatch:${pageCount}!=${expectedPlan.pages.length}`);
    }

    pages.forEach((p, idx) => {
      const { width, height } = p.getSize();
      pageBoxesPt.push({
        widthPt: Math.round(width * 100) / 100,
        heightPt: Math.round(height * 100) / 100,
      });
      const exp = expectedPlan.pages[idx];
      if (exp && exp.widthPt !== null && exp.heightPt !== null) {
        if (Math.abs(width - exp.widthPt) > 0.75 || Math.abs(height - exp.heightPt) > 0.75) {
          errors.push(`page-${idx + 1}-box-mismatch`);
        }
      }
    });

    // Inspect indirect objects & decompressed content streams independently
    for (const [, obj] of loaded.context.enumerateIndirectObjects()) {
      const str = obj.toString();
      if (str.includes('/Subtype /Image')) imageCount++;
      if (str.includes('/FontFile2') || str.includes('/FontFile3') || str.includes('/Type /FontDescriptor')) {
        hasEmbeddedFont = true;
      }
      if (str.includes('/ToUnicode')) hasToUnicode = true;
      if (obj instanceof PDFRawStream) {
        try {
          const decoded = decodePDFRawStream(obj).decode();
          const streamText = decoder.decode(decoded);
          if (/\b3\s+Tr\b/.test(streamText)) {
            hasInvisibleTextMode = true;
          }
        } catch {
          // Non-Flate (e.g. JPEG/DCTDecode) stream — ignore
        }
      }
    }

    // Also verify page content refs directly if needed
    for (const p of pages) {
      const contents = p.node.get(PDFName.of('Contents'));
      if (contents instanceof PDFRef) {
        const raw = loaded.context.lookup(contents);
        if (raw instanceof PDFRawStream) {
          try {
            const streamText = decoder.decode(decodePDFRawStream(raw).decode());
            if (/\b3\s+Tr\b/.test(streamText)) hasInvisibleTextMode = true;
          } catch {
            // ignore
          }
        }
      }
    }

    const expectsText =
      expectedPlan.mode === 'searchable-pdf' &&
      expectedPlan.pages.some((p) => p.hasCurrentOcr && p.wordCount > 0);
    if (expectsText) {
      if (!hasEmbeddedFont) errors.push('missing-embedded-font');
      if (!hasToUnicode) errors.push('missing-tounicode-cmap');
      if (!hasInvisibleTextMode) errors.push('missing-invisible-text-mode');
    }
    if (imageCount < expectedPlan.pages.length) {
      errors.push(`missing-page-images:${imageCount}<${expectedPlan.pages.length}`);
    }
  } catch (err) {
    errors.push(`pdf-parse-failed:${err instanceof Error ? err.message : String(err)}`);
  }

  return {
    ok: errors.length === 0,
    header,
    hasEof,
    byteLength: bytes.byteLength,
    sha256,
    pageCount,
    pageBoxesPt,
    hasEmbeddedFont,
    hasToUnicode,
    hasInvisibleTextMode,
    imageCount,
    errors,
  };
}

/** Assembles clean UTF-8 plain text from reviewed/current OCR pages in reading order. */
export function buildScanTxtUtf8(session: ScanSession, plan: ScanExportPlan): { text: string; bytes: Uint8Array } {
  const parts: string[] = [];
  const multi = plan.pages.length > 1;
  for (const pPlan of plan.pages) {
    const page = session.pages[pPlan.pageId];
    if (!page?.ocrResult || !pPlan.hasCurrentOcr) continue;
    const body = assembleOcrPlainText(page.ocrResult).trim();
    if (!body) continue;
    parts.push(multi ? `--- Pagina ${pPlan.pageIndex + 1} ---\n${body}` : body);
  }
  const text = parts.join('\n\n') + (parts.length > 0 ? '\n' : '');
  const bytes = new TextEncoder().encode(text);
  return { text, bytes };
}

export function buildDefaultExportStem(sessionTitle: string): string {
  return sanitizeScanFileName(sessionTitle || 'sapira-scan').replace(/\.[^.]+$/, '') || 'sapira-scan';
}
