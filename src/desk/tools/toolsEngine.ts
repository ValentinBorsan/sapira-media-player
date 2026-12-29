/**
 * Sapira Desk — Unelte (Utilities Hub) Pure Engine
 * 100% local PDF Watermark & Page Numbering, PDF Metadata Inspector/Scrubber, and SHA-256 Integrity.
 */

import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

export interface PdfWatermarkOptions {
  text: string;
  opacity: number; // 0.05..0.8
  fontSizePt: number; // 18..96
  angleDeg: number; // -60..60
  colorHex: string;
  addPageNumbers: boolean;
  pageNumberPosition: 'bottom-left' | 'bottom-center' | 'bottom-right';
  pageNumberFormat: 'n' | 'n-of-total';
}

export interface PdfMetadataInfo {
  title: string;
  author: string;
  subject: string;
  creator: string;
  producer: string;
  keywords: string;
  pageCount: number;
  firstPageMm: { width: number; height: number } | null;
  byteLength: number;
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 0.25, g: 0.28, b: 0.32 };
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

function sanitizeWinAnsi(text: string, hasUnicode: boolean): string {
  if (hasUnicode) return text;
  return text
    .replace(/[ăâ]/g, 'a').replace(/[ĂÂ]/g, 'A')
    .replace(/î/g, 'i').replace(/Î/g, 'I')
    .replace(/[șş]/g, 's').replace(/[ȘŞ]/g, 'S')
    .replace(/[țţ]/g, 't').replace(/[ȚŢ]/g, 'T')
    .replace(/[^\x20-\xFF]/g, ' ');
}

export async function applyPdfWatermarkAndNumbers(
  pdfBytes: Uint8Array,
  options: PdfWatermarkOptions,
  unicodeFontBytes?: Uint8Array | null,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  let font = await doc.embedFont(StandardFonts.HelveticaBold);
  let regularFont = await doc.embedFont(StandardFonts.Helvetica);
  let hasUnicode = false;
  if (unicodeFontBytes && unicodeFontBytes.byteLength > 100) {
    try {
      doc.registerFontkit(fontkit);
      const embedded = await doc.embedFont(unicodeFontBytes, { subset: true });
      font = embedded;
      regularFont = embedded;
      hasUnicode = true;
    } catch { /* fallback to Helvetica */ }
  }

  const pages = doc.getPages();
  const total = pages.length;
  const wmText = sanitizeWinAnsi(options.text.trim(), hasUnicode);
  const col = parseHexRgb(options.colorHex);
  const opacity = Math.max(0.05, Math.min(0.85, options.opacity));
  const sizePt = Math.max(14, Math.min(110, options.fontSizePt));

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();

    if (wmText) {
      const textW = font.widthOfTextAtSize(wmText, sizePt);
      const rad = (options.angleDeg * Math.PI) / 180;
      const cx = width / 2;
      const cy = height / 2;
      const x = cx - (textW / 2) * Math.cos(rad) + (sizePt / 3) * Math.sin(rad);
      const y = cy - (textW / 2) * Math.sin(rad) - (sizePt / 3) * Math.cos(rad);
      page.drawText(wmText, {
        x,
        y,
        size: sizePt,
        font,
        color: rgb(col.r, col.g, col.b),
        opacity,
        rotate: degrees(options.angleDeg),
      });
    }

    if (options.addPageNumbers) {
      const label = options.pageNumberFormat === 'n-of-total' ? `${idx + 1} / ${total}` : `${idx + 1}`;
      const numSize = 10;
      const numW = regularFont.widthOfTextAtSize(label, numSize);
      const margin = 28;
      const nx =
        options.pageNumberPosition === 'bottom-left'
          ? margin
          : options.pageNumberPosition === 'bottom-right'
            ? width - margin - numW
            : (width - numW) / 2;
      page.drawText(label, {
        x: nx,
        y: 18,
        size: numSize,
        font: regularFont,
        color: rgb(0.25, 0.28, 0.32),
        opacity: 0.85,
      });
    }
  });

  return doc.save({ useObjectStreams: false });
}

export async function inspectPdfMetadata(pdfBytes: Uint8Array): Promise<PdfMetadataInfo> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: false });
  const pages = doc.getPages();
  const first = pages[0]?.getSize();
  return {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
    keywords: doc.getKeywords() || '',
    pageCount: pages.length,
    firstPageMm: first
      ? {
          width: Number(((first.width * 25.4) / 72).toFixed(1)),
          height: Number(((first.height * 25.4) / 72).toFixed(1)),
        }
      : null,
    byteLength: pdfBytes.byteLength,
  };
}

export async function scrubPdfMetadata(pdfBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: false });
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');
  return doc.save({ useObjectStreams: false });
}

export async function computeBytesSha256(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
