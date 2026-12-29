import {
  PDFDocument, degrees, PDFRawStream,
  PDFName,
  PDFString,
  clip,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  type PDFFont,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { calculateBookDesignGeometry, type PublicationDesign } from './bookDesign';
import type { SapiraBookProject } from './booksStore';
import {
  computeColoringPagePhysicalMetrics,
  detectOrphanGeneratedBlanks,
  emptyColoringStudioData,
  estimateSpecialPageOverflow,
  getBlankRole,
  isColorTestPageKind,
  isSpecialTextPageKind,
  makeDefaultColoringDesign,
  type ColoringBookPage,
  type ColoringOverlayFontId,
} from './coloringModel';
import { evaluateColoringChapterIntegrity } from './coloringChapters';

const PT_PER_MM = 72 / 25.4;

export interface ColoringPreflightFinding {
  id: string;
  severity: 'blocker' | 'warning' | 'info' | 'not-run';
  code:
    | 'NO_PAGES'
    | 'EMPTY_ILLUSTRATION_PAGE'
    | 'LOW_EFFECTIVE_PPI'
    | 'ODD_PAGE_COUNT'
    | 'BELOW_KDP_MIN_PAGES'
    | 'ORPHAN_GENERATED_BLANK'
    | 'DUPLICATE_ASSET_USAGE'
    | 'SPECIAL_PAGE_TEXT_OVERFLOW'
    | 'MANUAL_BLANK_ON_RECTO'
    | 'ILLUSTRATION_OUTSIDE_SAFE_AREA'
    | 'DANGLING_CHAPTER_REF'
    | 'NON_CONTIGUOUS_CHAPTER'
    | 'CROSS_CHAPTER_PROTECTION_PAIR'
    | 'CHAPTER_RECTO_POLICY_UNMET'
    | 'EMPTY_PLANNED_CHAPTER'
    | 'MISSING_CHAPTER_OPENING'
    | 'COLOR_SPACE_NOTE'
    | 'EXTERNAL_PRINTER_NOT_RUN';
  chapterId?: string;
  chapterName?: string;
  pageNumbers?: number[];
  pageIds?: string[];
  minPpi?: number;
  count?: number;
}

export interface ColoringPreflightReport {
  canExport: boolean;
  pageCount: number;
  illustrationPageCount: number;
  blankPageCount: number;
  blankRectoCount: number;
  blankVersoCount: number;
  specialPageCount: number;
  otherPageCount: number;
  blockers: ColoringPreflightFinding[];
  warnings: ColoringPreflightFinding[];
  infos: ColoringPreflightFinding[];
  notRun: ColoringPreflightFinding[];
}

export interface ColoringRenderedPdfImage {
  pageId: string;
  pngBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

export interface ColoringPdfPostflightResult {
  ok: boolean;
  header: string;
  hasEof: boolean;
  byteLength: number;
  sha256: string;
  pageCount: number;
  trimWidthMm: number;
  trimHeightMm: number;
  hasTrimBox: boolean;
  hasBleedBox: boolean;
  imageCount: number;
  errors: string[];
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('web-crypto-sha256-unavailable');
  }
  const digest = await subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Evaluates preflight strictly against the composed physical ColoringBookPage plan. */
export function evaluateColoringExportPreflight(project: SapiraBookProject, scope?: Set<string>): ColoringPreflightReport {
  const data = project.coloringStudio || emptyColoringStudioData();
  const all = [...(data.pages || [])].sort((a, b) => a.order - b.order);
  const numbers = new Map(all.map((p,i) => [p.id,i+1]));
  const pages = all.filter(p => !scope || scope.has(p.id));
  const design = project.publicationDesign || makeDefaultColoringDesign('a4');

  const blockers: ColoringPreflightFinding[] = [];
  const warnings: ColoringPreflightFinding[] = [];
  const infos: ColoringPreflightFinding[] = [];
  const notRun: ColoringPreflightFinding[] = [];

  const illustrationPageCount = pages.filter((p) => p.kind === 'illustration').length;
  const blankPageCount = pages.filter((p) => p.kind === 'blank').length;
  const blankRectoCount = pages.filter(p => p.kind === 'blank' && numbers.get(p.id)! % 2 === 1).length;
  const blankVersoCount = blankPageCount - blankRectoCount;
  const specialPageCount = pages.filter((p) => isSpecialTextPageKind(p.kind) || isColorTestPageKind(p.kind)).length;
  const otherPageCount = pages.length - illustrationPageCount - blankPageCount;

  if (pages.length === 0) {
    blockers.push({ id: 'no-pages', severity: 'blocker', code: 'NO_PAGES' });
    return { canExport: false, pageCount: 0, illustrationPageCount: 0, blankPageCount: 0, blankRectoCount: 0, blankVersoCount: 0, specialPageCount: 0, otherPageCount: 0, blockers, warnings, infos, notRun };
  }

  const emptyPages: number[] = [];
  const emptyPageIds: string[] = [];
  const lowPpiPages: number[] = [];
  const lowPpiPageIds: string[] = [];
  const overflowPages: number[] = [];
  const overflowPageIds: string[] = [];
  const manualRectoPages: number[] = [];
  const manualRectoPageIds: string[] = [];
  const bleedRiskPages: number[] = [];
  const bleedRiskPageIds: string[] = [];
  const assetUsage = new Map<string, { count: number; pageNumbers: number[]; pageIds: string[] }>();
  let minPpiFound = Infinity;
  const hasBleed = design.bleed.outerUm > 0 || design.bleed.topUm > 0 || design.bleed.bottomUm > 0;

  pages.forEach(page => {
    const pNum = numbers.get(page.id)!;
    if (page.kind === 'illustration') {
      const mat = page.materialId ? data.materials.find((m) => m.id === page.materialId) : null;
      const asset = mat ? data.assets[mat.assetRef] : undefined;
      if (!mat || !asset) {
        emptyPages.push(pNum);
        emptyPageIds.push(page.id);
      } else {
        const u = assetUsage.get(mat.assetRef) || { count: 0, pageNumbers: [], pageIds: [] };
        u.count++;
        u.pageNumbers.push(pNum);
        u.pageIds.push(page.id);
        assetUsage.set(mat.assetRef, u);
        const metrics = computeColoringPagePhysicalMetrics(page, data, design, pNum - 1);
        const minAxis = Math.min(metrics.effectivePpiX ?? 0, metrics.effectivePpiY ?? 0);
        if (minAxis < 250) {
          lowPpiPages.push(pNum);
          lowPpiPageIds.push(page.id);
          if (minAxis < minPpiFound) minPpiFound = minAxis;
        }
        if (!hasBleed && (page.fitMode === 'cover' || page.scalePct > 105 || Math.abs(page.offsetXMm) > 10 || Math.abs(page.offsetYMm) > 10)) {
          bleedRiskPages.push(pNum);
          bleedRiskPageIds.push(page.id);
        }
      }
    } else if (page.kind === 'blank' && getBlankRole(page) === 'manual' && pNum % 2 === 1) {
      manualRectoPages.push(pNum);
      manualRectoPageIds.push(page.id);
    } else if (isSpecialTextPageKind(page.kind) && estimateSpecialPageOverflow(page, design)) {
      overflowPages.push(pNum);
      overflowPageIds.push(page.id);
    }
  });

  if (emptyPages.length > 0) {
    blockers.push({
      id: 'empty-art-pages',
      severity: 'blocker',
      code: 'EMPTY_ILLUSTRATION_PAGE',
      pageNumbers: emptyPages,
      pageIds: emptyPageIds,
      count: emptyPages.length,
    });
  }

  if (lowPpiPages.length > 0) {
    warnings.push({
      id: 'low-effective-ppi',
      severity: 'warning',
      code: 'LOW_EFFECTIVE_PPI',
      pageNumbers: lowPpiPages,
      pageIds: lowPpiPageIds,
      minPpi: Number.isFinite(minPpiFound) ? minPpiFound : undefined,
      count: lowPpiPages.length,
    });
  }

  const orphanIds = detectOrphanGeneratedBlanks(all).filter(id => !scope || scope.has(id));
  if (orphanIds.length > 0) {
    const orphanSet = new Set(orphanIds);
    warnings.push({
      id: 'orphan-generated-blanks',
      severity: 'warning',
      code: 'ORPHAN_GENERATED_BLANK',
      pageNumbers: pages.map(p => (orphanSet.has(p.id) ? numbers.get(p.id)! : 0)).filter(Boolean),
      pageIds: orphanIds,
      count: orphanIds.length,
    });
  }

  if (overflowPages.length > 0) {
    warnings.push({
      id: 'special-text-overflow',
      severity: 'warning',
      code: 'SPECIAL_PAGE_TEXT_OVERFLOW',
      pageNumbers: overflowPages,
      pageIds: overflowPageIds,
      count: overflowPages.length,
    });
  }

  const dupPages: number[] = [];
  const dupPageIds: string[] = [];
  for (const u of assetUsage.values()) {
    if (u.count > 1) {
      dupPages.push(...u.pageNumbers);
      dupPageIds.push(...u.pageIds);
    }
  }
  if (dupPages.length > 0) {
    infos.push({
      id: 'duplicate-asset-usage',
      severity: 'info',
      code: 'DUPLICATE_ASSET_USAGE',
      pageNumbers: [...new Set(dupPages)].sort((a, b) => a - b),
      pageIds: [...new Set(dupPageIds)],
      count: dupPages.length,
    });
  }

  if (manualRectoPages.length > 0) {
    infos.push({
      id: 'manual-blank-recto',
      severity: 'info',
      code: 'MANUAL_BLANK_ON_RECTO',
      pageNumbers: manualRectoPages,
      pageIds: manualRectoPageIds,
      count: manualRectoPages.length,
    });
  }

  if (bleedRiskPages.length > 0) {
    warnings.push({
      id: 'bleed-safe-area-risk',
      severity: 'warning',
      code: 'ILLUSTRATION_OUTSIDE_SAFE_AREA',
      pageNumbers: bleedRiskPages,
      pageIds: bleedRiskPageIds,
      count: bleedRiskPages.length,
    });
  }

  // Chapter-specific structural, recto-policy & empty planned chapter checks
  const chapterFindings = evaluateColoringChapterIntegrity(data);
  for (const cf of chapterFindings) {
    if (scope && cf.severity !== 'blocker' && !pages.some(p => cf.pageIds?.includes(p.id) || (cf.chapterId && cf.chapterId === p.chapterId))) continue;
    const mapped: ColoringPreflightFinding = {
      id: cf.id,
      severity: cf.severity,
      code: cf.code,
      chapterId: cf.chapterId,
      chapterName: cf.chapterName,
      pageIds: cf.pageIds,
      pageNumbers: cf.pageNumbers,
    };
    if (cf.severity === 'blocker') blockers.push(mapped);
    else if (cf.severity === 'warning') warnings.push(mapped);
    else infos.push(mapped);
  }

  infos.push({ id: 'color-space', severity: 'info', code: 'COLOR_SPACE_NOTE' });
  notRun.push({ id: 'ext-printer', severity: 'not-run', code: 'EXTERNAL_PRINTER_NOT_RUN' });

  return {
    canExport: blockers.length === 0,
    pageCount: pages.length,
    illustrationPageCount,
    blankPageCount,
    blankRectoCount,
    blankVersoCount,
    specialPageCount,
    otherPageCount,
    blockers,
    warnings,
    infos,
    notRun,
  };
}

/**
 * Builds a real physical Print Interior PDF from the composed ColoringBookPage plan
 * with exact MediaBox/BleedBox/TrimBox per recto/verso page, vector borders, embedded OFL font,
 * and 300 DPI PNG illustrations.
 */
export async function buildColoringInteriorPdf(
  project: SapiraBookProject,
  renderedImages: ColoringRenderedPdfImage[],
  fontBytes: Uint8Array,
  locale: 'ro' | 'it' | 'en' = 'ro',
  fontMap?: Partial<Record<ColoringOverlayFontId, Uint8Array>>,
  options?: {
    onPage?: (index: number) => Promise<void>;
    overridePages?: ColoringBookPage[];
    pageNumberByPageId?: Record<string, number>;
    titleSuffix?: string;
  },
): Promise<{ bytes: Uint8Array; postflight: ColoringPdfPostflightResult }> {
  const data = project.coloringStudio || emptyColoringStudioData();
  const pages = options?.overridePages
    ? [...options.overridePages].sort((a, b) => a.order - b.order)
    : [...(data.pages || [])].sort((a, b) => a.order - b.order);
  const design: PublicationDesign = project.publicationDesign || makeDefaultColoringDesign('a4');

  if (pages.length === 0) throw new Error('coloring-pdf-no-pages');

  const imgByPageId = new Map<string, ColoringRenderedPdfImage>();
  for (const item of renderedImages) imgByPageId.set(item.pageId, item);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  pdfDoc.setTitle(options?.titleSuffix ? `${project.title || 'Sapira Coloring Book'} — ${options.titleSuffix}` : (project.title || 'Sapira Coloring Book'));
  if (project.author) pdfDoc.setAuthor(project.author);
  pdfDoc.setCreator('Sapira Desk · Coloring Studio');
  pdfDoc.setProducer('Sapira Desk (pdf-lib)');
  pdfDoc.catalog.set(
    PDFName.of('Lang'),
    PDFString.of(locale === 'it' ? 'it-IT' : locale === 'en' ? 'en-US' : 'ro-RO'),
  );

  const font = await pdfDoc.embedFont(fontBytes, { subset: true });
  const embeddedFonts: Record<ColoringOverlayFontId, PDFFont> = {
    serif: font,
    'serif-bold': font,
    'serif-italic': font,
    sans: font,
    'sans-bold': font,
  };
  if (fontMap) {
    for (const key of ['serif', 'serif-bold', 'serif-italic', 'sans', 'sans-bold'] as ColoringOverlayFontId[]) {
      const b = fontMap[key];
      if (b && b.byteLength > 0) {
        try {
          embeddedFonts[key] = await pdfDoc.embedFont(b, { subset: true });
        } catch {
          embeddedFonts[key] = font;
        }
      }
    }
  }
  const colorTestDefaultTitle =
    locale === 'it' ? 'Pagina test colori' : locale === 'en' ? 'Color Test Page' : 'Pagină test de culori';
  const colorTestDefaultSub =
    locale === 'it'
      ? 'Prova qui pennarelli e matite prima di colorare le illustrazioni.'
      : locale === 'en'
        ? 'Test your markers and pencils here before coloring the illustrations.'
        : 'Testează aici markerele și creioanele înainte de a colora ilustrațiile.';
  const belongsLabel =
    locale === 'it'
      ? 'Questo libro appartiene a:'
      : locale === 'en'
        ? 'This book belongs to:'
        : 'Această carte aparține lui:';

  const embeddedArt = new Map<Uint8Array, Awaited<ReturnType<typeof pdfDoc.embedPng>>>();
  const globalIndex = new Map([...(data.pages || [])].sort((a,b)=>a.order-b.order).map((p,i)=>[p.id,i+1]));
  const physical = pages.map((p,i)=>globalIndex.get(p.id) ?? i+1);
  for (let idx = 0; idx < pages.length; idx++) {
    await options?.onPage?.(idx);
    const pageSpec: ColoringBookPage = pages[idx];
    const parity: 'recto' | 'verso' = physical[idx] % 2 === 1 ? 'recto' : 'verso';
    const geom = calculateBookDesignGeometry(design, parity);

    const bleedLeftPt = ((parity === 'recto' ? design.bleed.innerUm : design.bleed.outerUm) / 1000) * PT_PER_MM;
    const bleedBottomPt = (design.bleed.bottomUm / 1000) * PT_PER_MM;
    const trimWidthPt = (design.trimWidthUm / 1000) * PT_PER_MM;
    const trimHeightPt = (design.trimHeightUm / 1000) * PT_PER_MM;
    const extWidthPt = (geom.extendedWidthUm / 1000) * PT_PER_MM;
    const extHeightPt = (geom.extendedHeightUm / 1000) * PT_PER_MM;

    const pdfPage = pdfDoc.addPage([extWidthPt, extHeightPt]);
    pdfPage.setMediaBox(0, 0, extWidthPt, extHeightPt);
    pdfPage.setCropBox(0, 0, extWidthPt, extHeightPt);
    pdfPage.setBleedBox(0, 0, extWidthPt, extHeightPt);
    pdfPage.setTrimBox(bleedLeftPt, bleedBottomPt, trimWidthPt, trimHeightPt);

    // Pure white paper background
    pdfPage.drawRectangle({
      x: 0,
      y: 0,
      width: extWidthPt,
      height: extHeightPt,
      color: rgb(1, 1, 1),
    });

    const usefulXPt = bleedLeftPt + (geom.textXUm / 1000) * PT_PER_MM;
    const usefulWidthPt = Math.max(10, (geom.textWidthUm / 1000) * PT_PER_MM);
    const usefulHeightPt = Math.max(10, (geom.textHeightUm / 1000) * PT_PER_MM);
    // PDF Y origin is bottom-left; textYUm is top margin from top of trim
    const usefulTopFromBottomPt = bleedBottomPt + trimHeightPt - (geom.textYUm / 1000) * PT_PER_MM;
    const usefulBottomPt = usefulTopFromBottomPt - usefulHeightPt;

    if (pageSpec.kind === 'title') {
      const titleText = (pageSpec.caption || project.title || '').trim();
      if (titleText) {
        const size = 26;
        const tw = font.widthOfTextAtSize(titleText, size);
        pdfPage.drawText(titleText, {
          x: usefulXPt + Math.max(0, (usefulWidthPt - tw) / 2),
          y: usefulBottomPt + usefulHeightPt * 0.64,
          size,
          font,
          color: rgb(0.07, 0.09, 0.12),
        });
      }
      if (project.author.trim()) {
        const aSize = 14;
        const aw = font.widthOfTextAtSize(project.author.trim(), aSize);
        pdfPage.drawText(project.author.trim(), {
          x: usefulXPt + Math.max(0, (usefulWidthPt - aw) / 2),
          y: usefulBottomPt + usefulHeightPt * 0.56,
          size: aSize,
          font,
          color: rgb(0.28, 0.32, 0.38),
        });
      }
      const bSize = 13;
      const bw = font.widthOfTextAtSize(belongsLabel, bSize);
      pdfPage.drawText(belongsLabel, {
        x: usefulXPt + Math.max(0, (usefulWidthPt - bw) / 2),
        y: usefulBottomPt + usefulHeightPt * 0.36,
        size: bSize,
        font,
        color: rgb(0.2, 0.24, 0.3),
      });
      const lineW = usefulWidthPt * 0.62;
      const lineX = usefulXPt + (usefulWidthPt - lineW) / 2;
      const lineY = usefulBottomPt + usefulHeightPt * 0.29;
      pdfPage.drawLine({
        start: { x: lineX, y: lineY },
        end: { x: lineX + lineW, y: lineY },
        thickness: 1.2,
        color: rgb(0.1, 0.12, 0.16),
      });
    } else if (isSpecialTextPageKind(pageSpec.kind)) {
      const align = pageSpec.textAlign || (pageSpec.kind === 'dedication' ? 'center' : 'left');
      const bodySize = pageSpec.fontSizePt || 12;
      const lineHeight = bodySize * 1.48;
      let cursorY = usefulBottomPt + usefulHeightPt - 28;

      const drawAlignedLine = (line: string, size: number, colorVal: number) => {
        if (!line.trim() || cursorY < usefulBottomPt + 12) return;
        const w = font.widthOfTextAtSize(line, size);
        const x =
          align === 'center'
            ? usefulXPt + Math.max(0, (usefulWidthPt - w) / 2)
            : align === 'right'
              ? usefulXPt + Math.max(0, usefulWidthPt - w)
              : usefulXPt;
        pdfPage.drawText(line, { x, y: cursorY, size, font, color: rgb(colorVal, colorVal, colorVal) });
        cursorY -= size * 1.48;
      };

      if (pageSpec.caption.trim()) {
        drawAlignedLine(pageSpec.caption.trim(), Math.min(24, bodySize + 6), 0.08);
        cursorY -= 6;
      }
      if (pageSpec.subtitle?.trim()) {
        drawAlignedLine(pageSpec.subtitle.trim(), Math.min(18, bodySize + 2), 0.24);
        cursorY -= 8;
      }
      if (pageSpec.bodyText?.trim()) {
        for (const para of pageSpec.bodyText.split('\n')) {
          if (!para.trim()) {
            cursorY -= lineHeight * 0.6;
            continue;
          }
          const words = para.split(/\s+/);
          let current = '';
          for (const word of words) {
            const candidate = current ? `${current} ${word}` : word;
            if (font.widthOfTextAtSize(candidate, bodySize) > usefulWidthPt && current) {
              drawAlignedLine(current, bodySize, 0.15);
              current = word;
            } else {
              current = candidate;
            }
          }
          if (current) drawAlignedLine(current, bodySize, 0.15);
        }
      }
    } else if (isColorTestPageKind(pageSpec.kind)) {
      const titleText = (pageSpec.caption || colorTestDefaultTitle).trim();
      const subText = (pageSpec.subtitle || colorTestDefaultSub).trim();
      const titleFont = embeddedFonts['serif-bold'];
      let topCursorY = usefulBottomPt + usefulHeightPt - 28;
      if (titleText) {
        const tSize = 22;
        const tw = titleFont.widthOfTextAtSize(titleText, tSize);
        pdfPage.drawText(titleText, {
          x: usefulXPt + Math.max(0, (usefulWidthPt - tw) / 2),
          y: topCursorY,
          size: tSize,
          font: titleFont,
          color: rgb(0.08, 0.1, 0.14),
        });
        topCursorY -= 24;
      }
      if (subText) {
        const sSize = 11;
        const sw = font.widthOfTextAtSize(subText, sSize);
        pdfPage.drawText(subText, {
          x: usefulXPt + Math.max(0, (usefulWidthPt - sw) / 2),
          y: topCursorY,
          size: sSize,
          font,
          color: rgb(0.32, 0.36, 0.42),
        });
        topCursorY -= 26;
      }
      const totalSwatches = Math.max(6, Math.min(36, pageSpec.colorTestSwatches || 16));
      const cols = totalSwatches <= 12 ? 3 : 4;
      const rows = Math.ceil(totalSwatches / cols);
      const gridH = Math.max(80, topCursorY - (usefulBottomPt + 16));
      const cellGapX = 16;
      const cellGapY = 22;
      const cellW = (usefulWidthPt - cellGapX * (cols - 1)) / cols;
      const cellH = (gridH - cellGapY * (rows - 1)) / rows;
      const shape = pageSpec.colorTestShape || 'rounded';

      for (let s = 0; s < totalSwatches; s++) {
        const col = s % cols;
        const row = Math.floor(s / cols);
        const cx = usefulXPt + col * (cellW + cellGapX);
        const cy = topCursorY - (row + 1) * cellH - row * cellGapY;
        const swatchH = Math.max(18, cellH - 16);
        const swatchY = cy + 16;
        if (shape === 'circle') {
          const r = Math.min(cellW, swatchH) * 0.46;
          pdfPage.drawCircle({
            x: cx + cellW / 2,
            y: swatchY + swatchH / 2,
            size: r,
            borderColor: rgb(0.12, 0.14, 0.18),
            borderWidth: 1.1,
            color: rgb(1, 1, 1),
          });
        } else {
          pdfPage.drawRectangle({
            x: cx,
            y: swatchY,
            width: cellW,
            height: swatchH,
            borderColor: rgb(0.12, 0.14, 0.18),
            borderWidth: shape === 'rounded' ? 1.3 : 1.0,
            color: rgb(1, 1, 1),
          });
        }
        // Subtle label baseline under each swatch for marker/pencil codes
        pdfPage.drawLine({
          start: { x: cx + 4, y: cy + 4 },
          end: { x: cx + cellW - 4, y: cy + 4 },
          thickness: 0.6,
          color: rgb(0.55, 0.6, 0.66),
        });
      }
    } else if (pageSpec.kind === 'illustration') {
      const captionSpacePt = pageSpec.captionPosition !== 'none' && pageSpec.caption.trim() ? 22 : 0;
      const borderPadPt = pageSpec.borderStyle === 'none' ? 0 : 8;
      const artBoxX = usefulXPt + borderPadPt;
      const artBoxW = Math.max(10, usefulWidthPt - borderPadPt * 2);
      const artBoxBottom =
        usefulBottomPt + borderPadPt + (pageSpec.captionPosition === 'bottom' ? captionSpacePt : 0);
      const artBoxH = Math.max(10, usefulHeightPt - borderPadPt * 2 - captionSpacePt);

      const rendered = imgByPageId.get(pageSpec.id);
      if (!rendered) throw new Error('Missing artwork p.' + physical[idx]);
      {
        const embedded = embeddedArt.get(rendered.pngBytes) ?? await pdfDoc.embedPng(rendered.pngBytes);
        embeddedArt.set(rendered.pngBytes, embedded);
        const angle = pageSpec.rotationDeg || 0;
        const swap = angle === 90 || angle === 270;
        const imgAspect = swap ? rendered.heightPx / rendered.widthPx : rendered.widthPx / rendered.heightPx;
        const boxAspect = artBoxW / artBoxH;
        const baseW = pageSpec.fitMode === 'cover'
          ? (imgAspect >= boxAspect ? artBoxH * imgAspect : artBoxW)
          : (imgAspect >= boxAspect ? artBoxW : artBoxH * imgAspect);
        const baseH = pageSpec.fitMode === 'cover'
          ? (imgAspect >= boxAspect ? artBoxH : artBoxW / imgAspect)
          : (imgAspect >= boxAspect ? artBoxW / imgAspect : artBoxH);

        const factor = Math.max(0.25, Math.min(1.5, pageSpec.scalePct / 100));
        const drawW = baseW * factor;
        const drawH = baseH * factor;
        const drawX = artBoxX + (artBoxW - drawW) / 2 + pageSpec.offsetXMm * PT_PER_MM;
        const drawY = artBoxBottom + (artBoxH - drawH) / 2 - pageSpec.offsetYMm * PT_PER_MM;

        pdfPage.pushOperators(
          pushGraphicsState(),
          rectangle(artBoxX, artBoxBottom, artBoxW, artBoxH),
          clip(),
          endPath(),
        );
        pdfPage.drawImage(embedded, {
          x: drawX + (angle === 180 || angle === 270 ? drawW : 0),
          y: drawY + (angle === 90 || angle === 180 ? drawH : 0),
          width: swap ? drawH : drawW, height: swap ? drawW : drawH, rotate: degrees(-angle),
        });
        pdfPage.pushOperators(popGraphicsState());
      }

      // Vector decorative page frame
      if (pageSpec.borderStyle === 'thin' || pageSpec.borderStyle === 'rounded') {
        pdfPage.drawRectangle({
          x: usefulXPt,
          y: usefulBottomPt,
          width: usefulWidthPt,
          height: usefulHeightPt,
          borderColor: rgb(0.08, 0.1, 0.14),
          borderWidth: pageSpec.borderStyle === 'rounded' ? 1.8 : 1.1,
        });
      } else if (pageSpec.borderStyle === 'double') {
        pdfPage.drawRectangle({
          x: usefulXPt,
          y: usefulBottomPt,
          width: usefulWidthPt,
          height: usefulHeightPt,
          borderColor: rgb(0.08, 0.1, 0.14),
          borderWidth: 1.2,
        });
        pdfPage.drawRectangle({
          x: usefulXPt + 3.5,
          y: usefulBottomPt + 3.5,
          width: Math.max(4, usefulWidthPt - 7),
          height: Math.max(4, usefulHeightPt - 7),
          borderColor: rgb(0.08, 0.1, 0.14),
          borderWidth: 0.7,
        });
      }

      // Optional caption
      if (pageSpec.captionPosition !== 'none' && pageSpec.caption.trim()) {
        const cap = pageSpec.caption.trim();
        const cSize = 12;
        const cw = font.widthOfTextAtSize(cap, cSize);
        const cy = pageSpec.captionPosition === 'top'
          ? usefulBottomPt + usefulHeightPt - borderPadPt - 14
          : usefulBottomPt + borderPadPt + 4;
        pdfPage.drawText(cap, {
          x: usefulXPt + Math.max(0, (usefulWidthPt - cw) / 2),
          y: cy,
          size: cSize,
          font,
          color: rgb(0.1, 0.12, 0.16),
        });
      }
    }

    // Free-positioned vector text overlays (e.g. title or banner text over page 1 illustration)
    if (pageSpec.kind !== 'blank' && pageSpec.textOverlays && pageSpec.textOverlays.length > 0) {
      for (const ov of pageSpec.textOverlays) {
        const lines = ov.text.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length === 0) continue;
        const ovFont = embeddedFonts[ov.fontId] || font;
        const size = Math.max(10, Math.min(72, ov.fontSizePt || 26));
        const lineH = size * 1.24;
        const maxLineW = Math.max(...lines.map((l) => ovFont.widthOfTextAtSize(l, size)));
        const blockH = lines.length * lineH;
        const centerX = usefulXPt + ov.xPct * usefulWidthPt;
        const centerY = usefulBottomPt + (1 - ov.yPct) * usefulHeightPt;

        if (ov.backdrop === 'white-pill' || ov.backdrop === 'white-box') {
          const padX = Math.max(10, size * 0.45);
          const padY = Math.max(6, size * 0.28);
          pdfPage.drawRectangle({
            x: centerX - maxLineW / 2 - padX,
            y: centerY - blockH / 2 - padY,
            width: maxLineW + padX * 2,
            height: blockH + padY * 2,
            color: rgb(1, 1, 1),
            borderColor: ov.backdrop === 'white-box' ? rgb(0.12, 0.14, 0.18) : undefined,
            borderWidth: ov.backdrop === 'white-box' ? 0.9 : 0,
          });
        }

        const startBaselineY = centerY + blockH / 2 - size * 0.88;
        lines.forEach((line, li) => {
          const lw = ovFont.widthOfTextAtSize(line, size);
          const lx =
            ov.align === 'left'
              ? centerX - maxLineW / 2
              : ov.align === 'right'
                ? centerX + maxLineW / 2 - lw
                : centerX - lw / 2;
          pdfPage.drawText(line, {
            x: lx,
            y: startBaselineY - li * lineH,
            size,
            font: ovFont,
            color: rgb(0.06, 0.08, 0.12),
          });
        });
      }
    }

    if (pageSpec.showPageNumber && pageSpec.kind !== 'blank') {
      const numStr = String(options?.pageNumberByPageId?.[pageSpec.id] ?? physical[idx]);
      const nSize = 10;
      const nw = font.widthOfTextAtSize(numStr, nSize);
      pdfPage.drawText(numStr, {
        x: bleedLeftPt + (trimWidthPt - nw) / 2,
        y: bleedBottomPt + Math.max(10, ((design.margins.bottomUm / 1000) * PT_PER_MM) * 0.42),
        size: nSize,
        font,
        color: rgb(0.3, 0.34, 0.4),
      });
    }
  }

  const bytes = await pdfDoc.save({ useObjectStreams: false });
  const postflight = await verifyColoringPdfBytes(bytes, pages.length, design, physical, pages);
  return { bytes, postflight };
}

/** Independent byte-level postflight validator for generated Coloring Interior PDFs. */
export async function verifyColoringPdfBytes(
  bytes: Uint8Array,
  expectedPageCount: number,
  design: PublicationDesign,
  physical?: number[], pages?: ColoringBookPage[],
): Promise<ColoringPdfPostflightResult> {
  const errors: string[] = [];
  const decoder = new TextDecoder('latin1');
  const head = decoder.decode(bytes.subarray(0, Math.min(32, bytes.byteLength)));
  const tail = decoder.decode(bytes.subarray(Math.max(0, bytes.byteLength - 64)));
  const header = head.match(/^%PDF-\d\.\d/)?.[0] || '';
  const hasEof = tail.includes('%%EOF');
  const sha256 = await sha256Hex(bytes);

  if (!header) errors.push('missing-pdf-header');
  if (!hasEof) errors.push('missing-pdf-eof');

  let pageCount = 0;
  let hasTrimBox = false;
  let hasBleedBox = false;
  let imageCount = 0;
  const trimWidthMm = Math.round((design.trimWidthUm / 1000) * 100) / 100;
  const trimHeightMm = Math.round((design.trimHeightUm / 1000) * 100) / 100;

  try {
    const loaded = await PDFDocument.load(bytes, { updateMetadata: false });
    const pdfPages = loaded.getPages();
    pageCount = pdfPages.length;
    if (pageCount !== expectedPageCount) {
      errors.push(`page-count-mismatch:${pageCount}!=${expectedPageCount}`);
    }
    const expTrimW = trimWidthMm * PT_PER_MM;
    const expTrimH = trimHeightMm * PT_PER_MM;

    pdfPages.forEach((p, i) => {
      const tb = p.getTrimBox();
      const bb = p.getBleedBox();
      const b = design.bleed;
      const left = (physical?.[i] ?? i+1) % 2 ? b.innerUm : b.outerUm;
      const media = [0,0,design.trimWidthUm+b.innerUm+b.outerUm,design.trimHeightUm+b.topUm+b.bottomUm];
      for (const [box, expected] of [[tb,[left,b.bottomUm,design.trimWidthUm,design.trimHeightUm]], [bb,media],[p.getMediaBox(),media],[p.getCropBox(),media]] as const) {
        if ([box.x,box.y,box.width,box.height].some((v,j)=> !Number.isFinite(v) || Math.abs(v/PT_PER_MM-expected[j]/1000)>0.1)) errors.push('box-mismatch-p'+(i+1));
      }
      if (!p.node.has(PDFName.of('TrimBox')) || !p.node.has(PDFName.of('BleedBox')) || !p.node.Contents()) errors.push('missing-page-data-'+i);
      const images = p.node.Resources()?.lookup(PDFName.of('XObject'));
      if (pages?.[i]?.kind === 'illustration' && (!images || images.toString().replace(/\s/g,'') === '<<>>')) errors.push('missing-image-'+i);
      if (tb && tb.width > 0 && tb.height > 0) {
        hasTrimBox = true;
        if (Math.abs(tb.width - expTrimW) > 0.8 || Math.abs(tb.height - expTrimH) > 0.8) {
          errors.push(`page-${i + 1}-trimbox-mismatch`);
        }
      } else {
        errors.push(`page-${i + 1}-missing-trimbox`);
      }
      if (bb && bb.width > 0 && bb.height > 0) hasBleedBox = true;
    });

    for (const [, obj] of loaded.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) imageCount++;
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
    trimWidthMm,
    trimHeightMm,
    hasTrimBox,
    hasBleedBox,
    imageCount,
    errors,
  };
}
