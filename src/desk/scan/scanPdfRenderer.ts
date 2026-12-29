// @ts-expect-error untyped vendor ESM bundle
import * as pdfjsLib from '../../../sapira-website/public/player/vendor/pdfjs-5.6.205/pdf.min.mjs';
// @ts-expect-error Vite raw string import for offline Blob worker
import pdfWorkerSource from '../../../sapira-website/public/player/vendor/pdfjs-5.6.205/pdf.worker.min.mjs?raw';
import { SCAN_MAX_PDF_PAGES, ScanValidationError } from './scanModel';

let workerInitialized = false;
function ensurePdfWorker() {
  if (workerInitialized) return;
  workerInitialized = true;
  if (typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
    const blob = new Blob([pdfWorkerSource], { type: 'application/javascript' });
    pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
  }
}

export function offlinePdfReader() {
  ensurePdfWorker();
  return pdfjsLib;
}

export interface PdfInspectResult {
  pageCount: number;
  pageBoxesPt: Array<{ width: number; height: number }>;
}

/** Opens a local PDF safely (no JS/eval, rejects encrypted or oversized PDFs) and reads physical page boxes. */
export async function inspectScanPdf(bytes: Uint8Array): Promise<PdfInspectResult> {
  ensurePdfWorker();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    isEvalSupported: false,
    useSystemFonts: false,
    disableRange: true,
    disableStream: true,
  });
  try {
    const doc = await loadingTask.promise;
    try {
      if (doc.numPages < 1) throw new ScanValidationError('scan-pdf-corrupt', 'empty-pdf');
      if (doc.numPages > SCAN_MAX_PDF_PAGES) {
        throw new ScanValidationError('scan-pdf-too-many-pages', `${doc.numPages}`);
      }
      const pageBoxesPt: Array<{ width: number; height: number }> = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        pageBoxesPt.push({ width: Number(vp.width.toFixed(2)), height: Number(vp.height.toFixed(2)) });
        page.cleanup();
      }
      return { pageCount: doc.numPages, pageBoxesPt };
    } finally {
      await doc.destroy();
    }
  } catch (err) {
    if (err instanceof ScanValidationError) throw err;
    const name = (err as { name?: string })?.name || '';
    if (name === 'PasswordException') throw new ScanValidationError('scan-pdf-encrypted');
    throw new ScanValidationError('scan-pdf-corrupt', (err as Error)?.message || 'decode-failed');
  }
}

/** Renders a bounded-resolution raster preview of a single PDF page without modifying the original PDF bytes. */
export async function renderScanPdfPagePreview(
  bytes: Uint8Array,
  pageIndexZeroBased: number,
  maxEdgePx = 1400,
  forPrint = false,
): Promise<string> {
  ensurePdfWorker();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const doc = await pdfjsLib.getDocument({
    data: copy,
    isEvalSupported: false,
    useSystemFonts: false,
    disableRange: true,
    disableStream: true,
  }).promise;
  try {
    const page = await doc.getPage(pageIndexZeroBased + 1);
    const baseVp = page.getViewport({ scale: 1 });
    const targetScale = Math.min(forPrint ? 300/72 : 2.0, maxEdgePx / Math.max(1, baseVp.width, baseVp.height));
    const vp = page.getViewport({ scale: Math.max(0.25, targetScale) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas-unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    page.cleanup();
    return canvas.toDataURL('image/jpeg', forPrint ? 0.98 : 0.9);
  } finally {
    await doc.destroy();
  }
}
