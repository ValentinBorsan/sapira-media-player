/**
 * Sapira Work Desktop — Pure offline PDF 1.4 generator (zero external dependencies).
 * Uses high-DPI A4 Canvas pages encoded as JPEG streams so Unicode/diacritics and
 * multi-image documents render identically across Electron & Web.
 */

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const PAGE_PX_W = 1240; // A4 @ 150 DPI
const PAGE_PX_H = 1754;

interface JpegPage {
  bytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    out[i] = text.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function buildPdfFromJpegPages(pages: JpegPage[]): Blob {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0 is free
  let cursor = 0;

  const push = (chunk: Uint8Array) => {
    chunks.push(chunk);
    cursor += chunk.length;
  };
  const pushStr = (s: string) => push(asciiBytes(s));

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object 1: Catalog, Object 2: Pages
  // For each page i (0..n-1):
  //   imgObj = 3 + i*3
  //   contentObj = 4 + i*3
  //   pageObj = 5 + i*3
  const pageObjectIds = pages.map((_, i) => 5 + i * 3);

  const writeObj = (body: Uint8Array | string) => {
    const id = offsets.length;
    offsets.push(cursor);
    pushStr(`${id} 0 obj\n`);
    if (typeof body === 'string') pushStr(body);
    else push(body);
    pushStr('\nendobj\n');
  };

  writeObj('<< /Type /Catalog /Pages 2 0 R >>');
  writeObj(
    `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`
  );

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const imgId = 3 + i * 3;
    const contentId = 4 + i * 3;

    // Image XObject
    const imgHeader = asciiBytes(
      `<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`
    );
    const imgFooter = asciiBytes('\nendstream');
    writeObj(concatBytes([imgHeader, page.bytes, imgFooter]));

    // Page Content stream drawing image full-bleed onto A4
    const streamText = `q\n${A4_WIDTH_PT.toFixed(2)} 0 0 ${A4_HEIGHT_PT.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    writeObj(`<< /Length ${streamText.length} >>\nstream\n${streamText}endstream`);

    // Page object
    writeObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT.toFixed(2)} ${A4_HEIGHT_PT.toFixed(2)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const bytes = concatBytes(chunks);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

async function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.88): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('Canvas JPEG export failed'))),
      'image/jpeg',
      quality
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface ImagesToPdfOptions {
  pageSize?: 'a4' | 'letter' | 'fit';
  orientation?: 'auto' | 'portrait' | 'landscape';
  marginMm?: number;
}

export async function imagesToPdfBlob(files: File[], options: ImagesToPdfOptions = {}): Promise<Blob> {
  if (files.length === 0) throw new Error('No images selected');
  const pageSize = options.pageSize ?? 'a4';
  const orientation = options.orientation ?? 'portrait';
  const marginMm = options.marginMm ?? 10;
  const pxPerMm = PAGE_PX_W / 210; // ~5.905 px/mm at 150 DPI
  const marginPx = Math.round(Math.max(0, Math.min(35, marginMm)) * pxPerMm);
  const pages: JpegPage[] = [];

  for (const file of files) {
    const img = await loadImageFromFile(file);
    let pageW = PAGE_PX_W;
    let pageH = PAGE_PX_H;
    if (pageSize === 'letter') {
      pageW = Math.round(215.9 * pxPerMm);
      pageH = Math.round(279.4 * pxPerMm);
    } else if (pageSize === 'fit') {
      const maxEdge = 2200;
      const s = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight, 1));
      pageW = Math.max(120, Math.round(img.naturalWidth * s) + marginPx * 2);
      pageH = Math.max(120, Math.round(img.naturalHeight * s) + marginPx * 2);
    }
    if (pageSize !== 'fit') {
      const wantLandscape =
        orientation === 'landscape' ||
        (orientation === 'auto' && img.naturalWidth > img.naturalHeight);
      if (wantLandscape && pageH > pageW) {
        [pageW, pageH] = [pageH, pageW];
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);

    const maxW = Math.max(20, pageW - marginPx * 2);
    const maxH = Math.max(20, pageH - marginPx * 2);
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y, drawW, drawH);

    const bytes = await canvasToJpegBytes(canvas, 0.9);
    pages.push({ bytes, widthPx: pageW, heightPx: pageH });
  }

  return buildPdfFromJpegPages(pages);
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const result: string[] = [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      result.push('');
      continue;
    }
    const words = paragraph.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }
  return result;
}

export async function textToPdfBlob(title: string, body: string): Promise<Blob> {
  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  if (!cleanTitle && !cleanBody) throw new Error('Empty document');

  const marginX = 96;
  const marginTop = 104;
  const marginBottom = 100;
  const contentWidth = PAGE_PX_W - marginX * 2;
  const lineHeight = 36;

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) throw new Error('Canvas 2D unavailable');

  measureCtx.font = '400 24px Georgia, "Times New Roman", serif';
  const bodyLines = cleanBody ? wrapTextLines(measureCtx, cleanBody, contentWidth) : [];

  const titleLines = cleanTitle
    ? (() => {
        measureCtx.font = '700 38px Georgia, "Times New Roman", serif';
        return wrapTextLines(measureCtx, cleanTitle, contentWidth);
      })()
    : [];

  // Paginate lines across A4 pages
  const pageBuckets: Array<{ hasTitle: boolean; lines: string[] }> = [];
  let idx = 0;
  let firstPage = true;
  while (idx < bodyLines.length || (firstPage && titleLines.length > 0)) {
    const startY = firstPage && titleLines.length > 0 ? marginTop + titleLines.length * 48 + 38 : marginTop;
    const maxLines = Math.max(1, Math.floor((PAGE_PX_H - marginBottom - startY) / lineHeight));
    const slice = bodyLines.slice(idx, idx + maxLines);
    pageBuckets.push({ hasTitle: firstPage && titleLines.length > 0, lines: slice });
    idx += slice.length;
    firstPage = false;
    if (slice.length === 0) break;
  }

  const pages: JpegPage[] = [];
  for (let p = 0; p < pageBuckets.length; p++) {
    const bucket = pageBuckets[p];
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_PX_W;
    canvas.height = PAGE_PX_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_PX_W, PAGE_PX_H);

    let y = marginTop;
    if (bucket.hasTitle) {
      ctx.fillStyle = '#181c22';
      ctx.font = '700 38px Georgia, "Times New Roman", serif';
      for (const tl of titleLines) {
        ctx.fillText(tl, marginX, y);
        y += 48;
      }
      ctx.strokeStyle = '#d5dbe4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginX, y - 14);
      ctx.lineTo(PAGE_PX_W - marginX, y - 14);
      ctx.stroke();
      y += 24;
    }

    ctx.fillStyle = '#232830';
    ctx.font = '400 24px Georgia, "Times New Roman", serif';
    for (const line of bucket.lines) {
      if (line) ctx.fillText(line, marginX, y);
      y += lineHeight;
    }

    // Subtle footer page number
    ctx.fillStyle = '#8b95a5';
    ctx.font = '400 18px system-ui, -apple-system, sans-serif';
    const footer = `${p + 1} / ${pageBuckets.length}`;
    const fw = ctx.measureText(footer).width;
    ctx.fillText(footer, (PAGE_PX_W - fw) / 2, PAGE_PX_H - 46);

    const bytes = await canvasToJpegBytes(canvas, 0.9);
    pages.push({ bytes, widthPx: PAGE_PX_W, heightPx: PAGE_PX_H });
  }

  return buildPdfFromJpegPages(pages);
}

export function downloadPdfBlob(blob: Blob, filename: string): void {
  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Parses a human page range string like "1-3, 5, 8-10" into 1-based sorted unique page numbers.
 */
export function parsePageRange(input: string, maxPages: number): number[] {
  const clean = input.trim();
  if (!clean) return [];
  const out = new Set<number>();
  for (const part of clean.split(/[,;\s]+/)) {
    if (!part) continue;
    const dash = part.match(/^(\d+)-(\d+)$/);
    if (dash) {
      const a = Math.max(1, Math.min(maxPages, parseInt(dash[1], 10)));
      const b = Math.max(1, Math.min(maxPages, parseInt(dash[2], 10)));
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      for (let p = lo; p <= hi; p++) out.add(p);
    } else if (/^\d+$/.test(part)) {
      const p = parseInt(part, 10);
      if (p >= 1 && p <= maxPages) out.add(p);
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}

let pdfJsPromise: Promise<any> | null = null;
async function loadOfflinePdfJs(): Promise<any> {
  if (!pdfJsPromise) {
    pdfJsPromise = (async () => {
      // @ts-expect-error untyped vendor ESM bundle
      const pdfjsLib = await import('../../sapira-website/public/player/vendor/pdfjs-5.6.205/pdf.min.mjs');
      // @ts-expect-error Vite raw string import for offline Blob worker
      const { default: workerSource } = await import('../../sapira-website/public/player/vendor/pdfjs-5.6.205/pdf.worker.min.mjs?raw');
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        const blob = new Blob([workerSource], { type: 'text/javascript' });
        pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
      }
      return pdfjsLib;
    })();
  }
  return pdfJsPromise;
}

async function renderPdfPagesToJpeg(
  data: Uint8Array,
  pageNumbers?: number[],
  scale = 1.8
): Promise<JpegPage[]> {
  const pdfjs = await loadOfflinePdfJs();
  const doc = await pdfjs.getDocument({ data: data.slice() }).promise;
  try {
    const total: number = doc.numPages;
    const targets = pageNumbers && pageNumbers.length > 0
      ? pageNumbers.filter((n) => n >= 1 && n <= total)
      : Array.from({ length: total }, (_, i) => i + 1);
    const pages: JpegPage[] = [];
    for (const num of targets) {
      const page = await doc.getPage(num);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const bytes = await canvasToJpegBytes(canvas, 0.9);
      pages.push({ bytes, widthPx: canvas.width, heightPx: canvas.height });
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}

export async function getPdfPageCount(file: File): Promise<number> {
  const pdfjs = await loadOfflinePdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    return doc.numPages as number;
  } finally {
    await doc.destroy();
  }
}

export async function mergePdfFiles(files: File[]): Promise<Blob> {
  if (files.length < 2) throw new Error('Select at least 2 PDF files');
  const allPages: JpegPage[] = [];
  for (const file of files) {
    const data = new Uint8Array(await file.arrayBuffer());
    const rendered = await renderPdfPagesToJpeg(data);
    allPages.push(...rendered);
  }
  if (allPages.length === 0) throw new Error('No pages found');
  return buildPdfFromJpegPages(allPages);
}

export async function splitPdfFile(file: File, rangeText: string): Promise<{ blob: Blob; count: number }> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadOfflinePdfJs();
  const probeDoc = await pdfjs.getDocument({ data: data.slice() }).promise;
  const totalPages: number = probeDoc.numPages;
  await probeDoc.destroy();

  const targets = parsePageRange(rangeText, totalPages);
  if (targets.length === 0) throw new Error('Invalid page range');
  const rendered = await renderPdfPagesToJpeg(data, targets);
  return { blob: buildPdfFromJpegPages(rendered), count: rendered.length };
}

export interface PdfPageThumb {
  pageNumber: number; // 1-based original page number
  rotation: number;   // 0 | 90 | 180 | 270
  thumbUrl: string;
}

export async function renderPdfThumbnails(file: File): Promise<PdfPageThumb[]> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadOfflinePdfJs();
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    const out: PdfPageThumb[] = [];
    const total: number = Math.min(doc.numPages, 80);
    for (let num = 1; num <= total; num++) {
      const page = await doc.getPage(num);
      const viewport = page.getViewport({ scale: 0.35 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
      }
      out.push({ pageNumber: num, rotation: 0, thumbUrl: canvas.toDataURL('image/jpeg', 0.72) });
    }
    return out;
  } finally {
    await doc.destroy();
  }
}

export async function renderSinglePdfPagePreview(
  file: File,
  pageNumber: number,
  scale = 1.25
): Promise<{ dataUrl: string; width: number; height: number; totalPages: number }> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadOfflinePdfJs();
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    const totalPages: number = doc.numPages;
    const safePage = Math.max(1, Math.min(totalPages, pageNumber));
    const page = await doc.getPage(safePage);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.88),
      width: canvas.width,
      height: canvas.height,
      totalPages,
    };
  } finally {
    await doc.destroy();
  }
}

/**
 * Rebuilds a PDF using an edited page plan (reorder, rotate 0/90/180/270, delete).
 */
export async function organizePdfFile(
  file: File,
  plan: Array<{ pageNumber: number; rotation: number }>
): Promise<Blob> {
  if (plan.length === 0) throw new Error('No pages remaining');
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadOfflinePdfJs();
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    const pages: JpegPage[] = [];
    for (const item of plan) {
      const page = await doc.getPage(item.pageNumber);
      const baseRot = page.rotate || 0;
      const viewport = page.getViewport({ scale: 1.75, rotation: (baseRot + item.rotation) % 360 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const bytes = await canvasToJpegBytes(canvas, 0.88);
      pages.push({ bytes, widthPx: canvas.width, heightPx: canvas.height });
    }
    return buildPdfFromJpegPages(pages);
  } finally {
    await doc.destroy();
  }
}

export type PdfCompressPreset = 'high' | 'balanced' | 'compact';

export async function compressPdfFile(
  file: File,
  preset: PdfCompressPreset
): Promise<{ blob: Blob; originalBytes: number; compressedBytes: number }> {
  const scale = preset === 'high' ? 1.5 : preset === 'balanced' ? 1.15 : 0.85;
  const quality = preset === 'high' ? 0.78 : preset === 'balanced' ? 0.58 : 0.40;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadOfflinePdfJs();
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    const pages: JpegPage[] = [];
    for (let num = 1; num <= doc.numPages; num++) {
      const page = await doc.getPage(num);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const bytes = await canvasToJpegBytes(canvas, quality);
      pages.push({ bytes, widthPx: canvas.width, heightPx: canvas.height });
    }
    const blob = buildPdfFromJpegPages(pages);
    return { blob, originalBytes: file.size, compressedBytes: blob.size };
  } finally {
    await doc.destroy();
  }
}

export interface PdfOverlayRect {
  pageNumber: number;
  xPct: number; // 0..1
  yPct: number; // 0..1
  wPct: number; // 0..1
  hPct: number; // 0..1
}

/**
 * Stamps a signature PNG dataURL (+ optional date label) onto a PDF page and exports a signed PDF.
 */
export async function splitPdfEveryNPages(
  file: File,
  pagesPerChunk: number,
): Promise<Array<{ name: string; blob: Blob; pageCount: number }>> {
  const step = Math.max(1, Math.floor(pagesPerChunk));
  const total = await getPdfPageCount(file);
  const baseName = file.name.replace(/\.pdf$/i, '');
  const parts: Array<{ name: string; blob: Blob; pageCount: number }> = [];
  let partIdx = 1;
  for (let start = 1; start <= total; start += step) {
    const end = Math.min(total, start + step - 1);
    const range = start === end ? `${start}` : `${start}-${end}`;
    const res = await splitPdfFile(file, range);
    parts.push({
      name: `${baseName}-part${partIdx}.pdf`,
      blob: res.blob,
      pageCount: res.count,
    });
    partIdx += 1;
  }
  return parts;
}

export async function signPdfFile(
  file: File,
  placement: PdfOverlayRect,
  signatureDataUrl: string,
  dateStamp?: string,
  applyToAllPages = false
): Promise<Blob> {
  const sigImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid signature image'));
    img.src = signatureDataUrl;
  });

  const data = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadOfflinePdfJs();
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    const pages: JpegPage[] = [];
    for (let num = 1; num <= doc.numPages; num++) {
      const page = await doc.getPage(num);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;

      if (applyToAllPages || num === placement.pageNumber) {
        const dx = placement.xPct * canvas.width;
        const dy = placement.yPct * canvas.height;
        const dw = placement.wPct * canvas.width;
        const dh = placement.hPct * canvas.height;
        ctx.drawImage(sigImg, dx, dy, dw, dh);
        if (dateStamp?.trim()) {
          ctx.fillStyle = '#1d2430';
          ctx.font = `500 ${Math.max(14, Math.round(canvas.width * 0.014))}px system-ui, sans-serif`;
          ctx.fillText(dateStamp.trim(), dx, dy + dh + Math.round(canvas.width * 0.018));
        }
      }

      const bytes = await canvasToJpegBytes(canvas, 0.9);
      pages.push({ bytes, widthPx: canvas.width, heightPx: canvas.height });
    }
    return buildPdfFromJpegPages(pages);
  } finally {
    await doc.destroy();
  }
}

/**
 * Permanently redacts (rasterizes solid black boxes over) sensitive regions in a PDF.
 * Underlying text is completely destroyed and cannot be copied or recovered.
 */
export async function redactPdfFile(file: File, rects: PdfOverlayRect[]): Promise<Blob> {
  if (rects.length === 0) throw new Error('No redaction boxes drawn');
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadOfflinePdfJs();
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    const pages: JpegPage[] = [];
    for (let num = 1; num <= doc.numPages; num++) {
      const page = await doc.getPage(num);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;

      ctx.fillStyle = '#000000';
      for (const r of rects) {
        if (r.pageNumber !== num) continue;
        ctx.fillRect(
          r.xPct * canvas.width,
          r.yPct * canvas.height,
          r.wPct * canvas.width,
          r.hPct * canvas.height
        );
      }

      const bytes = await canvasToJpegBytes(canvas, 0.9);
      pages.push({ bytes, widthPx: canvas.width, heightPx: canvas.height });
    }
    return buildPdfFromJpegPages(pages);
  } finally {
    await doc.destroy();
  }
}
