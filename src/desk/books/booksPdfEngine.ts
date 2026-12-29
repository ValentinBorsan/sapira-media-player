import {
  PDFDocument,
  PDFName,
  PDFString,
  degrees,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { SapiraBookProject } from './booksStore';
import { DEFAULT_PUBLICATION_DESIGN, umToMm, type PublicationDesign } from './bookDesign';
import { coverGeometry, coverPdfBoxes, DEFAULT_COVER_DESIGN, type CoverDesign, type CoverLayer } from './coverDesign';
import type { LayoutLine, LayoutPage, PageLayoutPlan } from './pageLayout';
import { normalizeEpubLanguage } from './publishingExport';

const PT_PER_UM = 72 / 25_400;
const PT_PER_MM = 72 / 25.4;
const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
const MAX_FONT_BYTES = 25 * 1024 * 1024;

export interface BundledPdfFontSpec {
  file: string;
  family: string;
  weight: 400 | 700;
  italic: boolean;
  license: string;
}

export const BUNDLED_PDF_FONTS: readonly BundledPdfFontSpec[] = [
  { file: 'NotoSerif-Regular.ttf', family: 'Noto Serif', weight: 400, italic: false, license: 'SIL OFL 1.1' },
  { file: 'NotoSerif-Italic.ttf', family: 'Noto Serif', weight: 400, italic: true, license: 'SIL OFL 1.1' },
  { file: 'NotoSerif-Bold.ttf', family: 'Noto Serif', weight: 700, italic: false, license: 'SIL OFL 1.1' },
  { file: 'NotoSerif-BoldItalic.ttf', family: 'Noto Serif', weight: 700, italic: true, license: 'SIL OFL 1.1' },
  { file: 'NotoSans-Regular.ttf', family: 'Noto Sans', weight: 400, italic: false, license: 'SIL OFL 1.1' },
  { file: 'NotoSans-Bold.ttf', family: 'Noto Sans', weight: 700, italic: false, license: 'SIL OFL 1.1' },
] as const;

export interface FontPermissionInfo {
  format: 'ttf' | 'otf' | 'woff' | 'woff2' | 'unknown';
  fsType: number | null;
  embeddable: boolean;
  restricted: boolean;
  noSubsetting: boolean;
  bitmapOnly: boolean;
}

export interface CustomPdfFontInput {
  family: string;
  weight?: number;
  italic?: boolean;
  bytes: Uint8Array;
}

export interface PdfFontProvider {
  loadBundledFont: (fileName: string) => Promise<Uint8Array>;
  customFonts?: CustomPdfFontInput[];
}

export interface PdfPostflightResult {
  ok: boolean;
  header: string;
  hasEof: boolean;
  byteLength: number;
  pageCount: number;
  mediaBoxCount: number;
  trimBoxCount: number;
  bleedBoxCount: number;
  embeddedFontCount: number;
  toUnicodeCount: number;
  imageCount: number;
  hasLangTag: boolean;
  errors: string[];
}

export interface RenderedPdfResult {
  bytes: Uint8Array;
  pageCount: number;
  warnings: string[];
  fontsUsed: Array<{ requestedFamily: string; resolvedFamily: string; file: string; weight: number; italic: boolean; fallbackUsed: boolean }>;
  postflight: PdfPostflightResult;
}

/** Inspects SFNT header and OpenType OS/2 fsType embedding flags without external dependencies. */
export function inspectFontEmbeddingPermissions(bytes: Uint8Array): FontPermissionInfo {
  if (!bytes || bytes.byteLength < 12 || bytes.byteLength > MAX_FONT_BYTES) {
    return { format: 'unknown', fsType: null, embeddable: false, restricted: false, noSubsetting: false, bitmapOnly: false };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sig = view.getUint32(0, false);
  if (sig === 0x774f4632) {
    return { format: 'woff2', fsType: null, embeddable: false, restricted: false, noSubsetting: false, bitmapOnly: false };
  }
  if (sig === 0x774f4646) {
    return { format: 'woff', fsType: null, embeddable: false, restricted: false, noSubsetting: false, bitmapOnly: false };
  }
  const format: FontPermissionInfo['format'] =
    sig === 0x4f54544f ? 'otf' : (sig === 0x00010000 || sig === 0x74727565) ? 'ttf' : 'unknown';
  if (format === 'unknown') {
    return { format, fsType: null, embeddable: false, restricted: false, noSubsetting: false, bitmapOnly: false };
  }
  const numTables = view.getUint16(4, false);
  if (numTables > 256 || 12 + numTables * 16 > bytes.byteLength) {
    return { format, fsType: null, embeddable: false, restricted: false, noSubsetting: false, bitmapOnly: false };
  }
  const decoder = new TextDecoder('ascii');
  let fsType: number | null = null;
  for (let i = 0; i < numTables; i++) {
    const off = 12 + i * 16;
    const tag = decoder.decode(bytes.subarray(off, off + 4));
    const tOff = view.getUint32(off + 8, false);
    const tLen = view.getUint32(off + 12, false);
    if (tag === 'OS/2' && tLen >= 10 && tOff + 10 <= bytes.byteLength) {
      fsType = view.getUint16(tOff + 8, false);
      break;
    }
  }
  const restricted = fsType !== null && (fsType & 0x000f) === 0x0002;
  const noSubsetting = fsType !== null && Boolean(fsType & 0x0100);
  const bitmapOnly = fsType !== null && Boolean(fsType & 0x0200);
  return {
    format,
    fsType,
    embeddable: !restricted && !bitmapOnly,
    restricted,
    noSubsetting,
    bitmapOnly,
  };
}

export function isBundledPdfFamily(family: string): boolean {
  const normalized = family.trim().toLowerCase();
  return BUNDLED_PDF_FONTS.some((spec) => spec.family.toLowerCase() === normalized);
}

function isSansFamilyName(family: string): boolean {
  return /(sans|jakarta|outfit|inter|roboto|arial|helvetica|lato|montserrat|poppins|raleway|oswald|manrope|carlito|calibri|mono|code|courier)/i.test(family);
}

export function createBrowserFontProvider(basePath = './fonts/pdf'): PdfFontProvider {
  const cache = new Map<string, Uint8Array>();
  return {
    async loadBundledFont(fileName: string): Promise<Uint8Array> {
      const cached = cache.get(fileName);
      if (cached) return cached;
      const nativeReader = typeof window !== 'undefined'
        ? (window as unknown as { sapira?: { readBundledPdfFont?: (name: string) => Promise<Uint8Array> } }).sapira?.readBundledPdfFont
        : undefined;
      if (nativeReader) {
        const raw = await nativeReader(fileName);
        const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
        cache.set(fileName, bytes);
        return bytes;
      }
      const url = typeof window !== 'undefined'
        ? new URL(`${basePath.replace(/\/$/, '')}/${fileName}`, window.location.href).toString()
        : `${basePath.replace(/\/$/, '')}/${fileName}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`pdf-font-fetch-failed:${fileName}:${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      cache.set(fileName, bytes);
      return bytes;
    },
  };
}

function parseHexColor(hex: string | undefined, fallback = { r: 0.12, g: 0.12, b: 0.14 }) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return rgb(fallback.r, fallback.g, fallback.b);
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return rgb(r, g, b);
}

function decodeDataUrlImage(dataUrl: string): { mediaType: 'image/png' | 'image/jpeg'; bytes: Uint8Array } {
  const match = /^data:(image\/(?:png|jpeg|jpg));base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) throw new Error('pdf-image-unsupported-format');
  const raw = atob(match[2].replace(/\s+/g, ''));
  const bytes = Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
  if (!bytes.byteLength || bytes.byteLength > MAX_IMAGE_BYTES) throw new Error('pdf-image-size-invalid');
  const mediaType = match[1].toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
  return { mediaType, bytes };
}

class EmbeddedFontCache {
  private readonly pdfDoc: PDFDocument;
  private readonly provider: PdfFontProvider;
  private readonly embedded = new Map<string, { font: PDFFont; fkFont: ReturnType<typeof fontkit.create>; meta: RenderedPdfResult['fontsUsed'][number] }>();
  private readonly warnings = new Set<string>();

  constructor(pdfDoc: PDFDocument, provider: PdfFontProvider) {
    this.pdfDoc = pdfDoc;
    this.provider = provider;
  }

  async resolve(requestedFamily: string, weight: number, italic: boolean): Promise<{ font: PDFFont; fkFont: ReturnType<typeof fontkit.create> }> {
    const bold = weight >= 600;
    const key = `${requestedFamily.trim().toLowerCase()}|${bold ? 700 : 400}|${italic ? 'i' : 'n'}`;
    const existing = this.embedded.get(key);
    if (existing) return { font: existing.font, fkFont: existing.fkFont };

    // 1. Check user-imported custom static TTF/OTF fonts first
    const customMatch = (this.provider.customFonts || []).find(
      (c) => c.family.trim().toLowerCase() === requestedFamily.trim().toLowerCase()
        && Boolean(c.italic) === italic
        && ((c.weight || 400) >= 600) === bold,
    );
    let bytes: Uint8Array;
    let resolvedFamily: string;
    let fileLabel: string;
    let fallbackUsed = false;

    if (customMatch) {
      const perm = inspectFontEmbeddingPermissions(customMatch.bytes);
      if (!perm.embeddable) {
        throw new Error(perm.restricted ? `pdf-font-embed-restricted:${requestedFamily}` : `pdf-font-format-unsupported:${requestedFamily}:${perm.format}`);
      }
      bytes = customMatch.bytes;
      resolvedFamily = customMatch.family;
      fileLabel = `imported:${customMatch.family}`;
    } else {
      const targetFamily = isBundledPdfFamily(requestedFamily)
        ? BUNDLED_PDF_FONTS.find((f) => f.family.toLowerCase() === requestedFamily.trim().toLowerCase())!.family
        : (isSansFamilyName(requestedFamily) ? 'Noto Sans' : 'Noto Serif');
      fallbackUsed = targetFamily.toLowerCase() !== requestedFamily.trim().toLowerCase();
      if (fallbackUsed) {
        this.warnings.add(`Font "${requestedFamily}" is not bundled as a static TTF; rendered using bundled ${targetFamily} (SIL OFL 1.1).`);
      }
      const spec =
        BUNDLED_PDF_FONTS.find((f) => f.family === targetFamily && f.weight === (bold ? 700 : 400) && f.italic === italic)
        || BUNDLED_PDF_FONTS.find((f) => f.family === targetFamily && f.weight === (bold ? 700 : 400) && !f.italic)
        || BUNDLED_PDF_FONTS.find((f) => f.family === targetFamily)
        || BUNDLED_PDF_FONTS[0];
      bytes = await this.provider.loadBundledFont(spec.file);
      resolvedFamily = spec.family;
      fileLabel = spec.file;
    }

    const perm = inspectFontEmbeddingPermissions(bytes);
    if (!perm.embeddable) {
      throw new Error(perm.restricted ? `pdf-font-embed-restricted:${fileLabel}` : `pdf-font-format-unsupported:${fileLabel}:${perm.format}`);
    }
    const fkFont = fontkit.create(bytes);
    const font = await this.pdfDoc.embedFont(bytes, { subset: !perm.noSubsetting });
    const meta = { requestedFamily, resolvedFamily, file: fileLabel, weight: bold ? 700 : 400, italic, fallbackUsed };
    this.embedded.set(key, { font, fkFont, meta });
    return { font, fkFont };
  }

  assertGlyphCoverage(fkFont: ReturnType<typeof fontkit.create>, text: string, context: string) {
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (cp === undefined || cp < 0x20) continue;
      if (!fkFont.hasGlyphForCodePoint(cp)) {
        throw new Error(`pdf-font-missing-glyph:${context}:U+${cp.toString(16).toUpperCase()}`);
      }
    }
  }

  getSummary() {
    return {
      fontsUsed: Array.from(this.embedded.values()).map((entry) => entry.meta),
      warnings: Array.from(this.warnings),
    };
  }
}

function drawAlignedLine(
  page: PDFPage,
  line: LayoutLine,
  trimXPt: number,
  trimYPt: number,
  trimHPt: number,
  textAreaXUm: number,
  textAreaWUm: number,
  runFonts: Array<{ text: string; font: PDFFont }>,
) {
  const totalWidthPt = runFonts.reduce((sum, r) => sum + r.font.widthOfTextAtSize(r.text, line.fontSizePt), 0);
  const textAreaXPt = trimXPt + textAreaXUm * PT_PER_UM;
  const textAreaWPt = textAreaWUm * PT_PER_UM;
  let cursorX = trimXPt + line.xUm * PT_PER_UM;
  if (line.alignment === 'center') {
    cursorX = textAreaXPt + Math.max(0, (textAreaWPt - totalWidthPt) / 2);
  } else if (line.alignment === 'right') {
    cursorX = textAreaXPt + Math.max(0, textAreaWPt - totalWidthPt);
  }
  const baselineYPt = trimYPt + trimHPt - line.baselineYUm * PT_PER_UM;
  const ink = rgb(0.11, 0.11, 0.13);
  for (const run of runFonts) {
    if (!run.text) continue;
    page.drawText(run.text, { x: cursorX, y: baselineYPt, size: line.fontSizePt, font: run.font, color: ink });
    cursorX += run.font.widthOfTextAtSize(run.text, line.fontSizePt);
  }
}

async function transcodeDataUrlToPng(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('pdf-image-unsupported-format');
  }
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 1;
        canvas.height = img.naturalHeight || img.height || 1;
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('pdf-image-unsupported-format')); return; }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        reject(new Error('pdf-image-unsupported-format'));
      }
    };
    img.onerror = () => reject(new Error('pdf-image-unsupported-format'));
    img.src = dataUrl;
  });
}

async function embedImageFromDataUrl(pdfDoc: PDFDocument, cache: Map<string, PDFImage>, dataUrl: string): Promise<PDFImage> {
  const existing = cache.get(dataUrl);
  if (existing) return existing;
  let normalizedUrl = dataUrl;
  if (/^data:image\/(?:webp|gif|bmp|avif);base64,/i.test(dataUrl.trim())) {
    normalizedUrl = await transcodeDataUrlToPng(dataUrl.trim());
  }
  const decoded = decodeDataUrlImage(normalizedUrl);
  const img = decoded.mediaType === 'image/png'
    ? await pdfDoc.embedPng(decoded.bytes)
    : await pdfDoc.embedJpg(decoded.bytes);
  cache.set(dataUrl, img);
  return img;
}

export async function renderInteriorPdf(options: {
  project: Pick<SapiraBookProject, 'id' | 'title' | 'author' | 'language' | 'revision'>;
  plan: PageLayoutPlan;
  target: 'interior-pdf' | 'digital-pdf';
  fontProvider: PdfFontProvider;
}): Promise<RenderedPdfResult> {
  const { project, plan, target, fontProvider } = options;
  if (!plan.pages.length) throw new Error('pdf-layout-plan-empty');

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  pdfDoc.setTitle(project.title || 'Sapira Book');
  if (project.author?.trim()) pdfDoc.setAuthor(project.author.trim());
  pdfDoc.setCreator('Sapira Books PDF Engine');
  pdfDoc.setProducer('Sapira Books (pdf-lib + @pdf-lib/fontkit)');
  pdfDoc.setSubject(`Sapira Books ${target} · r${project.revision} · plan:${plan.fingerprint}`);
  const lang = normalizeEpubLanguage(project.language || '');
  if (lang) pdfDoc.catalog.set(PDFName.of('Lang'), PDFString.of(lang));

  const fonts = new EmbeddedFontCache(pdfDoc, fontProvider);
  const imageCache = new Map<string, PDFImage>();
  const design: PublicationDesign = plan.designSnapshot || DEFAULT_PUBLICATION_DESIGN;
  const includeBleed = target === 'interior-pdf';

  for (const layoutPage of plan.pages) {
    const boxes = layoutPage.pdfBoxes;
    const mediaW = includeBleed ? boxes.mediaBox.widthPt : boxes.trimBox.widthPt;
    const mediaH = includeBleed ? boxes.mediaBox.heightPt : boxes.trimBox.heightPt;
    const trimX = includeBleed ? boxes.trimBox.xPt : 0;
    const trimY = includeBleed ? boxes.trimBox.yPt : 0;
    const trimW = boxes.trimBox.widthPt;
    const trimH = boxes.trimBox.heightPt;

    const page = pdfDoc.addPage([mediaW, mediaH]);
    page.setMediaBox(0, 0, mediaW, mediaH);
    page.setBleedBox(0, 0, mediaW, mediaH);
    page.setTrimBox(trimX, trimY, trimW, trimH);

    if (layoutPage.role !== 'content') continue;

    // Running headers
    if (layoutPage.header.heightUm > 0 && (layoutPage.headerLeftText || layoutPage.headerRightText)) {
      const headerSizePt = Math.max(7.5, Math.min(9.5, design.typography.bodySizePt * 0.8));
      const { font: hdrFont, fkFont: hdrFk } = await fonts.resolve(design.typography.bodyFamily, 400, true);
      const hdrBaselineY = trimY + trimH - (layoutPage.header.yUm + layoutPage.header.heightUm * 0.8) * PT_PER_UM;
      const hdrColor = rgb(0.36, 0.36, 0.4);
      if (layoutPage.headerLeftText) {
        fonts.assertGlyphCoverage(hdrFk, layoutPage.headerLeftText, `page-${layoutPage.physicalIndex}-header-left`);
        page.drawText(layoutPage.headerLeftText, {
          x: trimX + layoutPage.header.xUm * PT_PER_UM,
          y: hdrBaselineY,
          size: headerSizePt,
          font: hdrFont,
          color: hdrColor,
        });
      }
      if (layoutPage.headerRightText) {
        fonts.assertGlyphCoverage(hdrFk, layoutPage.headerRightText, `page-${layoutPage.physicalIndex}-header-right`);
        const w = hdrFont.widthOfTextAtSize(layoutPage.headerRightText, headerSizePt);
        page.drawText(layoutPage.headerRightText, {
          x: trimX + (layoutPage.header.xUm + layoutPage.header.widthUm) * PT_PER_UM - w,
          y: hdrBaselineY,
          size: headerSizePt,
          font: hdrFont,
          color: hdrColor,
        });
      }
    }

    // Fragments (immutable order, no reflow)
    for (const fragment of layoutPage.fragments) {
      if (fragment.kind === 'blank') continue;
      if (fragment.kind === 'image') {
        if (!fragment.imageSrc) throw new Error(`pdf-image-missing:${fragment.blockId}`);
        const embeddedImage = await embedImageFromDataUrl(pdfDoc, imageCache, fragment.imageSrc);
        const xPt = trimX + fragment.xUm * PT_PER_UM;
        const wPt = fragment.widthUm * PT_PER_UM;
        const hPt = fragment.heightUm * PT_PER_UM;
        const yPt = trimY + trimH - fragment.yUm * PT_PER_UM - hPt;
        page.pushOperators(pushGraphicsState(), rectangle(xPt, yPt, wPt, hPt), clip(), endPath());
        page.drawImage(embeddedImage, { x: xPt, y: yPt, width: wPt, height: hPt });
        page.pushOperators(popGraphicsState());
        continue;
      }

      const lines: LayoutLine[] = fragment.lines && fragment.lines.length
        ? fragment.lines
        : [{
            text: fragment.text,
            textStart: fragment.textStart || 0,
            textEnd: fragment.textEnd || fragment.text.length,
            xUm: fragment.xUm,
            baselineYUm: fragment.yUm + Math.round(design.typography.bodySizePt * (25_400 / 72) * 0.82),
            widthUm: fragment.widthUm,
            lineHeightUm: fragment.heightUm,
            fontFamily: fragment.kind === 'heading' ? design.typography.titleFamily : design.typography.bodyFamily,
            fontSizePt: fragment.kind === 'heading' ? design.typography.chapterTitleSizePt : design.typography.bodySizePt,
            alignment: fragment.kind === 'heading' ? design.typography.chapterTitleAlignment : design.typography.bodyAlignment,
            runs: [{ text: fragment.text, ...(fragment.kind === 'heading' ? { bold: true } : {}) }],
          }];

      for (const line of lines) {
        const runFonts: Array<{ text: string; font: PDFFont }> = [];
        for (const run of line.runs) {
          if (!run.text) continue;
          const { font, fkFont } = await fonts.resolve(line.fontFamily, run.bold ? 700 : 400, Boolean(run.italic));
          fonts.assertGlyphCoverage(fkFont, run.text, `page-${layoutPage.physicalIndex}:${fragment.blockId}`);
          runFonts.push({ text: run.text, font });
        }
        drawAlignedLine(page, line, trimX, trimY, trimH, layoutPage.text.xUm, layoutPage.text.widthUm, runFonts);
      }
    }

    // Running footer / folio
    if (layoutPage.footer.heightUm > 0 && layoutPage.footerText && layoutPage.footerPosition !== 'none') {
      const folioSizePt = Math.max(8, Math.min(10, design.typography.bodySizePt * 0.85));
      const { font: folioFont, fkFont: folioFk } = await fonts.resolve(design.typography.bodyFamily, 400, false);
      fonts.assertGlyphCoverage(folioFk, layoutPage.footerText, `page-${layoutPage.physicalIndex}-folio`);
      const folioW = folioFont.widthOfTextAtSize(layoutPage.footerText, folioSizePt);
      const footerLeftPt = trimX + layoutPage.footer.xUm * PT_PER_UM;
      const footerWidthPt = layoutPage.footer.widthUm * PT_PER_UM;
      const folioX = layoutPage.footerPosition === 'center'
        ? footerLeftPt + Math.max(0, (footerWidthPt - folioW) / 2)
        : layoutPage.parity === 'recto'
          ? footerLeftPt + footerWidthPt - folioW
          : footerLeftPt;
      const folioY = trimY + trimH - (layoutPage.footer.yUm + layoutPage.footer.heightUm * 0.8) * PT_PER_UM;
      page.drawText(layoutPage.footerText, { x: folioX, y: folioY, size: folioSizePt, font: folioFont, color: rgb(0.28, 0.28, 0.32) });
    }
  }

  const bytes = await pdfDoc.save({ useObjectStreams: false });
  const postflight = verifyPdfBytes(bytes, {
    expectedPages: plan.pages.length,
    expectedBoxes: plan.pages.map((p: LayoutPage) => ({
      mediaW: includeBleed ? p.pdfBoxes.mediaBox.widthPt : p.pdfBoxes.trimBox.widthPt,
      mediaH: includeBleed ? p.pdfBoxes.mediaBox.heightPt : p.pdfBoxes.trimBox.heightPt,
      trimW: p.pdfBoxes.trimBox.widthPt,
      trimH: p.pdfBoxes.trimBox.heightPt,
    })),
    requireEmbeddedFonts: fonts.getSummary().fontsUsed.length > 0,
  });
  if (!postflight.ok) {
    throw new Error(`pdf-postflight-failed:${postflight.errors.join(',')}`);
  }
  const summary = fonts.getSummary();
  return { bytes, pageCount: plan.pages.length, warnings: summary.warnings, fontsUsed: summary.fontsUsed, postflight };
}

function resolveCoverLayerText(layer: CoverLayer, project: Pick<SapiraBookProject, 'title' | 'subtitle' | 'author'>): string {
  if (layer.binding === 'title') return project.title || layer.text || '';
  if (layer.binding === 'subtitle') return project.subtitle || layer.text || '';
  if (layer.binding === 'author') return project.author || layer.text || '';
  return layer.text || '';
}

export async function renderCoverPdf(options: {
  project: Pick<SapiraBookProject, 'id' | 'title' | 'subtitle' | 'author' | 'language' | 'revision' | 'publicationDesign' | 'coverDesign' | 'coverAssets' | 'coverDataUrl'>;
  fontProvider: PdfFontProvider;
}): Promise<RenderedPdfResult> {
  const { project, fontProvider } = options;
  const pubDesign = project.publicationDesign || DEFAULT_PUBLICATION_DESIGN;
  const coverDesign: CoverDesign = project.coverDesign || DEFAULT_COVER_DESIGN;
  const trimWMm = umToMm(pubDesign.trimWidthUm);
  const trimHMm = umToMm(pubDesign.trimHeightUm);
  const boxes = coverPdfBoxes(trimWMm, trimHMm, coverDesign);
  const geom = coverGeometry(trimWMm, trimHMm, coverDesign);
  const bleed = coverDesign.bleed || { leftMm: 0, rightMm: 0, topMm: 0, bottomMm: 0 };

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  pdfDoc.setTitle(`${project.title || 'Sapira Book'} — Cover`);
  if (project.author?.trim()) pdfDoc.setAuthor(project.author.trim());
  pdfDoc.setCreator('Sapira Books Cover PDF Engine');
  pdfDoc.setProducer('Sapira Books (pdf-lib + @pdf-lib/fontkit)');
  const lang = normalizeEpubLanguage(project.language || '');
  if (lang) pdfDoc.catalog.set(PDFName.of('Lang'), PDFString.of(lang));

  const page = pdfDoc.addPage([boxes.mediaBox.widthPt, boxes.mediaBox.heightPt]);
  page.setMediaBox(0, 0, boxes.mediaBox.widthPt, boxes.mediaBox.heightPt);
  page.setBleedBox(0, 0, boxes.bleedBox.widthPt, boxes.bleedBox.heightPt);
  page.setTrimBox(boxes.trimBox.xPt, boxes.trimBox.yPt, boxes.trimBox.widthPt, boxes.trimBox.heightPt);

  // Full-bleed background
  page.drawRectangle({
    x: 0,
    y: 0,
    width: boxes.mediaBox.widthPt,
    height: boxes.mediaBox.heightPt,
    color: parseHexColor(coverDesign.background, { r: 0.96, g: 0.94, b: 0.91 }),
  });

  const fonts = new EmbeddedFontCache(pdfDoc, fontProvider);
  const imageCache = new Map<string, PDFImage>();

  const panelOriginMm = (panel: CoverLayer['panel']) => {
    if (coverDesign.mode === 'front') return { xMm: bleed.leftMm, yMm: bleed.topMm };
    return geom[panel];
  };

  const visibleLayers = coverDesign.layers.filter((layer) => layer.visible && (coverDesign.mode !== 'front' || layer.panel === 'front'));
  if (!visibleLayers.length) {
    const frontOrigin = panelOriginMm('front');
    const fxPt = frontOrigin.xMm * PT_PER_MM;
    const fwPt = trimWMm * PT_PER_MM;
    const fhPt = trimHMm * PT_PER_MM;
    const fyPt = boxes.mediaBox.heightPt - (frontOrigin.yMm + trimHMm) * PT_PER_MM;
    if (project.coverDataUrl && /^data:image\/(?:png|jpe?g|webp);base64,/i.test(project.coverDataUrl)) {
      const img = await embedImageFromDataUrl(pdfDoc, imageCache, project.coverDataUrl);
      const scale = Math.max(fwPt / img.width, fhPt / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      page.pushOperators(pushGraphicsState(), rectangle(fxPt, fyPt, fwPt, fhPt), clip(), endPath());
      page.drawImage(img, { x: fxPt + (fwPt - drawW) / 2, y: fyPt + (fhPt - drawH) / 2, width: drawW, height: drawH });
      page.pushOperators(popGraphicsState());
    } else {
      const { font: titleFont, fkFont: titleFk } = await fonts.resolve(pubDesign.typography.titleFamily, 700, false);
      const { font: subFont, fkFont: subFk } = await fonts.resolve(pubDesign.typography.bodyFamily, 400, false);
      const titleText = project.title?.trim() || 'Sapira Book';
      fonts.assertGlyphCoverage(titleFk, titleText, 'cover-fallback-title');
      const titleSize = Math.min(28, Math.max(16, fwPt * 0.065));
      const tw = titleFont.widthOfTextAtSize(titleText, titleSize);
      page.drawText(titleText, {
        x: fxPt + Math.max(18, (fwPt - tw) / 2),
        y: fyPt + fhPt * 0.62,
        size: titleSize,
        font: titleFont,
        color: rgb(0.11, 0.13, 0.17),
      });
      if (project.subtitle?.trim()) {
        fonts.assertGlyphCoverage(subFk, project.subtitle.trim(), 'cover-fallback-subtitle');
        const subSize = Math.max(11, titleSize * 0.52);
        const sw = subFont.widthOfTextAtSize(project.subtitle.trim(), subSize);
        page.drawText(project.subtitle.trim(), {
          x: fxPt + Math.max(18, (fwPt - sw) / 2),
          y: fyPt + fhPt * 0.54,
          size: subSize,
          font: subFont,
          color: rgb(0.32, 0.34, 0.38),
        });
      }
      if (project.author?.trim()) {
        fonts.assertGlyphCoverage(subFk, project.author.trim(), 'cover-fallback-author');
        const authorSize = Math.max(11, titleSize * 0.5);
        const aw = subFont.widthOfTextAtSize(project.author.trim(), authorSize);
        page.drawText(project.author.trim(), {
          x: fxPt + Math.max(18, (fwPt - aw) / 2),
          y: fyPt + fhPt * 0.16,
          size: authorSize,
          font: subFont,
          color: rgb(0.24, 0.26, 0.3),
        });
      }
    }
  }

  for (const layer of coverDesign.layers) {
    if (!layer.visible) continue;
    if (coverDesign.mode === 'front' && layer.panel !== 'front') continue;
    const origin = panelOriginMm(layer.panel);
    const xPt = (origin.xMm + layer.xMm) * PT_PER_MM;
    const wPt = layer.widthMm * PT_PER_MM;
    const hPt = layer.heightMm * PT_PER_MM;
    const yPt = boxes.mediaBox.heightPt - (origin.yMm + layer.yMm + layer.heightMm) * PT_PER_MM;

    if (layer.kind === 'shape') {
      page.drawRectangle({
        x: xPt,
        y: yPt,
        width: wPt,
        height: hPt,
        color: parseHexColor(layer.fill, { r: 0.15, g: 0.2, b: 0.3 }),
        opacity: layer.opacity,
        rotate: layer.rotation ? degrees(-layer.rotation) : undefined,
      });
    } else if (layer.kind === 'image') {
      const dataUrl = layer.imageAssetId === '__legacy__'
        ? project.coverDataUrl
        : project.coverAssets?.[layer.imageAssetId || ''];
      if (!dataUrl) throw new Error(`pdf-cover-image-missing:${layer.id}`);
      const img = await embedImageFromDataUrl(pdfDoc, imageCache, dataUrl);
      const scale = layer.fit === 'contain'
        ? Math.min(wPt / img.width, hPt / img.height)
        : Math.max(wPt / img.width, hPt / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const drawX = xPt + (wPt - drawW) / 2;
      const drawY = yPt + (hPt - drawH) / 2;
      page.pushOperators(pushGraphicsState(), rectangle(xPt, yPt, wPt, hPt), clip(), endPath());
      page.drawImage(img, { x: drawX, y: drawY, width: drawW, height: drawH, opacity: layer.opacity });
      page.pushOperators(popGraphicsState());
    } else if (layer.kind === 'text') {
      const content = resolveCoverLayerText(layer, project);
      if (!content) continue;
      const sizePt = layer.fontSizePt || 24;
      const { font, fkFont } = await fonts.resolve(layer.fontFamily || pubDesign.typography.titleFamily, layer.fontWeight || 400, false);
      fonts.assertGlyphCoverage(fkFont, content, `cover-layer:${layer.id}`);
      const textW = font.widthOfTextAtSize(content, sizePt);
      const textX = layer.align === 'center'
        ? xPt + Math.max(0, (wPt - textW) / 2)
        : layer.align === 'right'
          ? xPt + Math.max(0, wPt - textW)
          : xPt;
      const textY = yPt + Math.max(0, hPt - sizePt * 0.9);
      page.drawText(content, {
        x: textX,
        y: textY,
        size: sizePt,
        font,
        color: parseHexColor(layer.fill, { r: 0.1, g: 0.1, b: 0.12 }),
        opacity: layer.opacity,
        rotate: layer.rotation ? degrees(-layer.rotation) : undefined,
      });
    }
  }

  const bytes = await pdfDoc.save({ useObjectStreams: false });
  const postflight = verifyPdfBytes(bytes, {
    expectedPages: 1,
    expectedBoxes: [{
      mediaW: boxes.mediaBox.widthPt,
      mediaH: boxes.mediaBox.heightPt,
      trimW: boxes.trimBox.widthPt,
      trimH: boxes.trimBox.heightPt,
    }],
    requireEmbeddedFonts: fonts.getSummary().fontsUsed.length > 0,
  });
  if (!postflight.ok) throw new Error(`pdf-cover-postflight-failed:${postflight.errors.join(',')}`);
  const summary = fonts.getSummary();
  const warnings = [...summary.warnings];
  if (coverDesign.mode === 'wrap' && !coverDesign.spine.confirmedBySupplier) {
    warnings.push('Wrap cover spine width is manual and not supplier-confirmed (proof output).');
  }
  return { bytes, pageCount: 1, warnings, fontsUsed: summary.fontsUsed, postflight };
}

function parseBoxRects(latin1: string, key: 'MediaBox' | 'TrimBox' | 'BleedBox'): Array<[number, number, number, number]> {
  const re = new RegExp(`\\/${key}\\s*\\[\\s*([-\\d.]+)\\s+([-\\d.]+)\\s+([-\\d.]+)\\s+([-\\d.]+)\\s*\\]`, 'g');
  const out: Array<[number, number, number, number]> = [];
  for (const m of latin1.matchAll(re)) {
    out.push([Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])]);
  }
  return out;
}

/** Independent byte-level PDF postflight validator (does not trust generator memory state). */
export function verifyPdfBytes(
  bytes: Uint8Array,
  expectations?: {
    expectedPages?: number;
    expectedBoxes?: Array<{ mediaW: number; mediaH: number; trimW: number; trimH: number }>;
    requireEmbeddedFonts?: boolean;
  },
): PdfPostflightResult {
  const errors: string[] = [];
  let latin1 = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    latin1 += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
  }
  const header = latin1.slice(0, 8);
  const hasEof = /%%EOF\s*$/.test(latin1);
  if (!header.startsWith('%PDF-1.')) errors.push('invalid-pdf-header');
  if (!hasEof) errors.push('missing-eof-marker');

  const mediaBoxes = parseBoxRects(latin1, 'MediaBox');
  const trimBoxes = parseBoxRects(latin1, 'TrimBox');
  const bleedBoxes = parseBoxRects(latin1, 'BleedBox');
  const pageCount = (latin1.match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
  const embeddedFontCount = (latin1.match(/\/FontFile[23]\s+\d+\s+0\s+R/g) || []).length;
  const toUnicodeCount = (latin1.match(/\/ToUnicode\s+\d+\s+0\s+R/g) || []).length;
  const imageCount = (latin1.match(/\/Subtype\s*\/Image\b/g) || []).length;
  const hasLangTag = /\/Lang\s*\([^)]+\)/.test(latin1);

  if (pageCount < 1) errors.push('no-pages-found');
  if (expectations?.expectedPages !== undefined && pageCount !== expectations.expectedPages) {
    errors.push(`page-count-mismatch:${pageCount}!=${expectations.expectedPages}`);
  }
  if (mediaBoxes.length < pageCount) errors.push('missing-mediabox');
  if (trimBoxes.length < pageCount) errors.push('missing-trimbox');
  if (bleedBoxes.length < pageCount) errors.push('missing-bleedbox');

  if (expectations?.expectedBoxes) {
    const tol = 0.05;
    expectations.expectedBoxes.forEach((exp, idx) => {
      const mb = mediaBoxes[idx];
      const tb = trimBoxes[idx];
      if (!mb || Math.abs((mb[2] - mb[0]) - exp.mediaW) > tol || Math.abs((mb[3] - mb[1]) - exp.mediaH) > tol) {
        errors.push(`mediabox-mismatch:p${idx + 1}`);
      }
      if (!tb || Math.abs((tb[2] - tb[0]) - exp.trimW) > tol || Math.abs((tb[3] - tb[1]) - exp.trimH) > tol) {
        errors.push(`trimbox-mismatch:p${idx + 1}`);
      }
    });
  }

  if (expectations?.requireEmbeddedFonts && embeddedFontCount < 1) {
    errors.push('no-embedded-fonts');
  }
  if (embeddedFontCount > 0 && toUnicodeCount < embeddedFontCount) {
    errors.push('missing-tounicode-cmap');
  }

  return {
    ok: errors.length === 0,
    header,
    hasEof,
    byteLength: bytes.byteLength,
    pageCount,
    mediaBoxCount: mediaBoxes.length,
    trimBoxCount: trimBoxes.length,
    bleedBoxCount: bleedBoxes.length,
    embeddedFontCount,
    toUnicodeCount,
    imageCount,
    hasLangTag,
    errors,
  };
}
