import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  PRESENTATION_THEMES,
  type PresentationAsset,
  type PresentationDeck,
  type SlideTextElement,
} from './presentationModel';

function parseHexRgb(hex: string | undefined, fallback: [number, number, number] = [0.12, 0.14, 0.16]) {
  if (!hex || typeof hex !== 'string') return rgb(fallback[0], fallback[1], fallback[2]);
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return rgb(fallback[0], fallback[1], fallback[2]);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function dataUrlToBytes(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = /^data:([^;,]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const bin = atob(match[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { mime, bytes };
}

async function normalizeToPngBytes(dataUrl: string): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 1200;
        canvas.height = img.naturalHeight || 800;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        const pngUrl = canvas.toDataURL('image/png');
        const parsed = dataUrlToBytes(pngUrl);
        resolve(parsed ? parsed.bytes : null);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function embedAssetImage(
  pdf: PDFDocument,
  asset: PresentationAsset,
  cache: Map<string, PDFImage>,
): Promise<PDFImage | null> {
  if (cache.has(asset.id)) return cache.get(asset.id) || null;
  const parsed = dataUrlToBytes(asset.dataUrl);
  if (!parsed) return null;
  try {
    let embedded: PDFImage | null = null;
    if (parsed.mime.includes('png')) {
      embedded = await pdf.embedPng(parsed.bytes);
    } else if (parsed.mime.includes('jpeg') || parsed.mime.includes('jpg')) {
      embedded = await pdf.embedJpg(parsed.bytes);
    } else {
      const pngBytes = await normalizeToPngBytes(asset.dataUrl);
      if (pngBytes) embedded = await pdf.embedPng(pngBytes);
    }
    if (embedded) cache.set(asset.id, embedded);
    return embedded;
  } catch {
    return null;
  }
}

async function loadBundledFont(pdf: PDFDocument, path: string): Promise<PDFFont | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const resp = await fetch(path);
    if (!resp.ok) return null;
    const buf = new Uint8Array(await resp.arrayBuffer());
    return await pdf.embedFont(buf, { subset: true });
  } catch {
    return null;
  }
}

function wrapLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      let w = 0;
      try {
        w = font.widthOfTextAtSize(test, fontSize);
      } catch {
        w = test.length * fontSize * 0.52;
      }
      if (w <= maxWidth || !current) {
        current = test;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

function safeDrawText(
  page: ReturnType<PDFDocument['addPage']>,
  text: string,
  opts: { x: number; y: number; size: number; font: PDFFont; color: ReturnType<typeof rgb>; opacity?: number },
  canUnicode: boolean,
) {
  const clean = canUnicode
    ? text
    : text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, ' ');
  if (!clean) return;
  try {
    page.drawText(clean, opts);
  } catch {
    // Fallback strip if a glyph is missing
    const ascii = clean.replace(/[^\x20-\x7e]/g, ' ');
    if (ascii.trim()) page.drawText(ascii, opts);
  }
}

export interface PresentationPdfExportOptions {
  includeHidden?: boolean;
}

export async function exportPresentationToPdf(
  deck: PresentationDeck,
  options?: PresentationPdfExportOptions,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(deck.title);
  if (deck.author) pdf.setAuthor(deck.author);
  pdf.setCreator('Sapira Desk Presentations');

  // Try bundled Noto OFL fonts for full European/Romanian diacritics; fall back to standard fonts in Node tests
  const notoSans = await loadBundledFont(pdf, './fonts/NotoSans-Regular.ttf');
  const notoSansBold = await loadBundledFont(pdf, './fonts/NotoSans-Bold.ttf');
  const notoSerif = await loadBundledFont(pdf, './fonts/NotoSerif-Regular.ttf');
  const notoSerifBold = await loadBundledFont(pdf, './fonts/NotoSerif-Bold.ttf');

  const stdSans = await pdf.embedFont(StandardFonts.Helvetica);
  const stdSansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const stdSerif = await pdf.embedFont(StandardFonts.TimesRoman);
  const stdSerifBold = await pdf.embedFont(StandardFonts.TimesRomanBold);

  const sansFont = notoSans || stdSans;
  const sansBoldFont = notoSansBold || notoSans || stdSansBold;
  const serifFont = notoSerif || stdSerif;
  const serifBoldFont = notoSerifBold || notoSerif || stdSerifBold;
  const unicodeSans = Boolean(notoSans);
  const unicodeSerif = Boolean(notoSerif);

  const pageW = deck.aspectRatio === '4:3' ? 720 : 960;
  const pageH = 540;
  const theme = PRESENTATION_THEMES[deck.themeId] || PRESENTATION_THEMES['editorial-ivory'];
  const imageCache = new Map<string, PDFImage>();

  const slidesToExport = options?.includeHidden ? deck.slides : deck.slides.filter((s) => !s.hidden);
  const list = slidesToExport.length > 0 ? slidesToExport : deck.slides;

  for (let si = 0; si < list.length; si++) {
    const slide = list[si];
    const page = pdf.addPage([pageW, pageH]);

    // 1. Slide background (solid, gradient base, or image + scrim)
    const baseBgHex = slide.backgroundGradient?.from || slide.backgroundOverride || theme.background;
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: parseHexRgb(baseBgHex) });

    if (slide.backgroundGradient) {
      // Smooth stepped gradient bands in PDF vector space
      const steps = 16;
      const fromHex = slide.backgroundGradient.from;
      const toHex = slide.backgroundGradient.to;
      const c1 = parseHexRgb(fromHex);
      const c2 = parseHexRgb(toHex);
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const r = c1.red + (c2.red - c1.red) * t;
        const g = c1.green + (c2.green - c1.green) * t;
        const b = c1.blue + (c2.blue - c1.blue) * t;
        const bandH = pageH / steps + 1;
        page.drawRectangle({ x: 0, y: pageH - (i + 1) * (pageH / steps), width: pageW, height: bandH, color: rgb(r, g, b) });
      }
    }

    if (slide.backgroundImage && deck.assets?.[slide.backgroundImage.assetId]) {
      const bgImg = await embedAssetImage(pdf, deck.assets[slide.backgroundImage.assetId], imageCache);
      if (bgImg) {
        const scale = slide.backgroundImage.fitMode === 'contain'
          ? Math.min(pageW / bgImg.width, pageH / bgImg.height)
          : Math.max(pageW / bgImg.width, pageH / bgImg.height);
        const dw = bgImg.width * scale;
        const dh = bgImg.height * scale;
        page.drawImage(bgImg, { x: (pageW - dw) / 2, y: (pageH - dh) / 2, width: dw, height: dh });
      }
      if (slide.backgroundImage.overlayOpacity && slide.backgroundImage.overlayOpacity > 0) {
        page.drawRectangle({
          x: 0,
          y: 0,
          width: pageW,
          height: pageH,
          color: parseHexRgb(slide.backgroundImage.overlayColor || theme.background),
          opacity: slide.backgroundImage.overlayOpacity,
        });
      }
    }

    // 2. Slide elements in z-order
    for (const el of slide.elements) {
      const x = (el.xPct / 100) * pageW;
      const w = (el.wPct / 100) * pageW;
      const h = (el.hPct / 100) * pageH;
      const yTop = pageH - (el.yPct / 100) * pageH;
      const yBottom = yTop - h;
      const opacity = el.opacity ?? 1;

      if (el.kind === 'shape') {
        const fill = el.fillTransparent || el.shape === 'frame' ? undefined : parseHexRgb(el.fill);
        const stroke = el.stroke ? parseHexRgb(el.stroke) : undefined;
        const dashArray = el.strokeStyle === 'dashed' || el.shape === 'divider-dashed' ? [6, 4] : el.strokeStyle === 'dotted' ? [2, 3] : undefined;
        if (el.shape === 'line' || el.shape === 'divider-dashed') {
          page.drawLine({
            start: { x, y: yBottom + h / 2 },
            end: { x: x + w, y: yBottom + h / 2 },
            thickness: Math.max(1, el.strokeWidth || 2),
            color: stroke || parseHexRgb(el.fill),
            dashArray,
            opacity,
          });
        } else if (el.shape === 'circle') {
          page.drawEllipse({
            x: x + w / 2,
            y: yBottom + h / 2,
            xScale: w / 2,
            yScale: h / 2,
            color: fill,
            borderColor: stroke,
            borderWidth: el.strokeWidth || 0,
            opacity,
          });
        } else {
          page.drawRectangle({
            x,
            y: yBottom,
            width: w,
            height: h,
            color: fill,
            borderColor: stroke,
            borderWidth: el.strokeWidth || 0,
            borderDashArray: dashArray,
            opacity,
          });
        }
      } else if (el.kind === 'image') {
        const asset = deck.assets?.[el.assetId];
        if (asset) {
          const img = await embedAssetImage(pdf, asset, imageCache);
          if (img) {
            const scale = el.fitMode === 'cover'
              ? Math.max(w / img.width, h / img.height)
              : Math.min(w / img.width, h / img.height);
            const dw = Math.min(w, img.width * scale);
            const dh = Math.min(h, img.height * scale);
            page.drawImage(img, {
              x: x + (w - dw) / 2,
              y: yBottom + (h - dh) / 2,
              width: dw,
              height: dh,
              opacity,
            });
          }
        }
      } else if (el.kind === 'table') {
        const rowCount = el.rows.length;
        const colCount = el.rows[0]?.length || 1;
        const cellW = w / colCount;
        const cellH = h / Math.max(1, rowCount);
        const fontSize = Math.max(8, el.fontSizePt * 0.92);
        for (let ri = 0; ri < rowCount; ri++) {
          const isHeader = el.headerRow && ri === 0;
          const rowY = yTop - (ri + 1) * cellH;
          if (isHeader) {
            page.drawRectangle({ x, y: rowY, width: w, height: cellH, color: parseHexRgb(theme.accent), opacity });
          } else if (ri % 2 === 1) {
            page.drawRectangle({ x, y: rowY, width: w, height: cellH, color: parseHexRgb(theme.surface), opacity });
          }
          for (let ci = 0; ci < colCount; ci++) {
            const cellX = x + ci * cellW;
            page.drawRectangle({
              x: cellX,
              y: rowY,
              width: cellW,
              height: cellH,
              borderColor: parseHexRgb(theme.muted),
              borderWidth: 0.5,
              borderOpacity: 0.35,
            });
            const cellText = el.rows[ri]?.[ci] || '';
            if (cellText.trim()) {
              safeDrawText(
                page,
                cellText.slice(0, 60),
                {
                  x: cellX + 5,
                  y: rowY + (cellH - fontSize) / 2 + 2,
                  size: fontSize,
                  font: isHeader ? sansBoldFont : sansFont,
                  color: isHeader ? rgb(1, 1, 1) : parseHexRgb(theme.ink),
                  opacity,
                },
                unicodeSans,
              );
            }
          }
        }
      } else if (el.kind === 'chart') {
        // Vector chart rendering in PDF (bar / line / pie summary)
        page.drawRectangle({ x, y: yBottom, width: w, height: h, color: parseHexRgb(theme.surface), opacity: opacity * 0.55 });
        const pts = el.data || [];
        const maxVal = Math.max(1, ...pts.map((p) => Math.abs(p.value)));
        const pad = 22;
        const chartW = Math.max(20, w - pad * 2);
        const chartH = Math.max(20, h - pad * 2 - (el.title ? 18 : 0));
        if (el.title) {
          safeDrawText(page, el.title, { x: x + pad, y: yTop - 18, size: 12, font: sansBoldFont, color: parseHexRgb(theme.ink), opacity }, unicodeSans);
        }
        const palette = [theme.accent, '#3b82f6', '#f59e0b', '#ec4899', '#10b981', '#8b5cf6'];
        if (el.chartKind === 'bar' || el.chartKind === 'pie' || el.chartKind === 'donut') {
          const barW = chartW / Math.max(1, pts.length) * 0.62;
          const gap = chartW / Math.max(1, pts.length);
          pts.forEach((pt, idx) => {
            const bh = Math.max(3, (Math.max(0, pt.value) / maxVal) * chartH);
            const bx = x + pad + idx * gap + (gap - barW) / 2;
            const by = yBottom + pad;
            page.drawRectangle({ x: bx, y: by, width: barW, height: bh, color: parseHexRgb(pt.color || palette[idx % palette.length]), opacity });
            safeDrawText(page, pt.label.slice(0, 12), { x: bx, y: yBottom + 7, size: 8, font: sansFont, color: parseHexRgb(theme.muted), opacity }, unicodeSans);
            if (el.showValues) {
              safeDrawText(page, String(pt.value), { x: bx, y: by + bh + 3, size: 8, font: sansBoldFont, color: parseHexRgb(theme.ink), opacity }, unicodeSans);
            }
          });
        } else if (el.chartKind === 'bar-h') {
          const rowH = chartH / Math.max(1, pts.length);
          const barH = rowH * 0.56;
          pts.forEach((pt, idx) => {
            const bw = Math.max(4, (Math.max(0, pt.value) / maxVal) * (chartW - 54));
            const by = yTop - pad - (el.title ? 18 : 0) - (idx + 1) * rowH + (rowH - barH) / 2;
            safeDrawText(page, pt.label.slice(0, 10), { x: x + pad, y: by + 2, size: 8, font: sansFont, color: parseHexRgb(theme.ink), opacity }, unicodeSans);
            page.drawRectangle({ x: x + pad + 48, y: by, width: bw, height: barH, color: parseHexRgb(pt.color || palette[idx % palette.length]), opacity });
          });
        } else {
          // line / area
          const stepX = chartW / Math.max(1, pts.length - 1);
          for (let idx = 0; idx < pts.length - 1; idx++) {
            const x1 = x + pad + idx * stepX;
            const y1 = yBottom + pad + (Math.max(0, pts[idx].value) / maxVal) * chartH;
            const x2 = x + pad + (idx + 1) * stepX;
            const y2 = yBottom + pad + (Math.max(0, pts[idx + 1].value) / maxVal) * chartH;
            page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 2, color: parseHexRgb(theme.accent), opacity });
          }
        }
      } else if (el.kind === 'text') {
        const tEl = el as SlideTextElement;
        if (!tEl.text.trim()) continue;
        const isSerif = (tEl.fontFamily || ((tEl.role === 'title' || tEl.role === 'quote') ? theme.displayFont : theme.bodyFont)).toLowerCase().includes('serif') || (tEl.fontFamily || '').toLowerCase().includes('georgia');
        const font = isSerif
          ? (tEl.fontWeight >= 600 ? serifBoldFont : serifFont)
          : (tEl.fontWeight >= 600 ? sansBoldFont : sansFont);
        const canUni = isSerif ? unicodeSerif : unicodeSans;
        const fontSize = Math.max(8, tEl.fontSizePt * 0.96);
        const lineH = fontSize * (tEl.lineHeight ?? (tEl.role === 'title' ? 1.18 : 1.4));
        const textColor = parseHexRgb(tEl.color || (tEl.role === 'subtitle' || tEl.role === 'caption' ? theme.muted : theme.ink));

        const rawLines = tEl.text.split('\n');
        const formattedLines: string[] = [];
        for (let li = 0; li < rawLines.length; li++) {
          const prefix = tEl.listStyle === 'bullet' ? '• ' : tEl.listStyle === 'numbered' ? `${li + 1}. ` : '';
          const wrapped = wrapLines(prefix + rawLines[li], font, fontSize, Math.max(40, w));
          formattedLines.push(...wrapped);
        }

        let cursorY = yTop - fontSize;
        for (const line of formattedLines) {
          if (cursorY < yBottom - fontSize * 0.3) break;
          let lineW = 0;
          try {
            lineW = font.widthOfTextAtSize(line, fontSize);
          } catch {
            lineW = line.length * fontSize * 0.5;
          }
          const drawX = tEl.align === 'center'
            ? x + Math.max(0, (w - lineW) / 2)
            : tEl.align === 'right'
              ? x + Math.max(0, w - lineW)
              : x;
          safeDrawText(page, line, { x: drawX, y: cursorY, size: fontSize, font, color: textColor, opacity }, canUni);
          cursorY -= lineH;
        }
      }
    }

    // 3. Optional Footer & Slide Number
    const showFooter = !(deck.hideFooterOnTitle && slide.layout === 'title' && si === 0);
    if (showFooter && (deck.footerText || deck.showSlideNumbers)) {
      const fColor = parseHexRgb(theme.muted);
      if (deck.footerText) {
        safeDrawText(page, deck.footerText, { x: 32, y: 16, size: 9, font: sansFont, color: fColor, opacity: 0.78 }, unicodeSans);
      }
      if (deck.showSlideNumbers) {
        const numStr = `${si + 1} / ${list.length}`;
        safeDrawText(page, numStr, { x: pageW - 56, y: 16, size: 9, font: sansFont, color: fColor, opacity: 0.78 }, unicodeSans);
      }
    }
  }

  const bytes = await pdf.save();
  return { bytes, pageCount: list.length };
}
