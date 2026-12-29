/**
 * Sapira Desk — Design Studio Export Engine
 * Produces print-ready PDFs (MediaBox = trim + 2*bleed, exact TrimBox, optional crop marks, Unicode fonts)
 * and 300 DPI / native-px PNG renders.
 */

import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { mmToPt } from '../print/printModel';
import { DESIGN_VECTOR_ICONS, computeA4ImpositionLayout, type DesignArtboard, type DesignLayer, type DesignProject } from './designModel';
import { encodeQrMatrix } from './qrMatrix';

function parseHexColor(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

function unitToPt(val: number, project: DesignProject): number {
  return project.unit === 'mm' ? mmToPt(val) : val * (72 / Math.max(72, project.dpi));
}

function dataUrlToBytes(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return { mime: m[1].toLowerCase(), bytes };
}

function sanitizeForFont(text: string, hasUnicodeFont: boolean): string {
  if (hasUnicodeFont) return text;
  return text
    .replace(/[ăâ]/g, 'a').replace(/[ĂÂ]/g, 'A')
    .replace(/î/g, 'i').replace(/Î/g, 'I')
    .replace(/[șş]/g, 's').replace(/[ȘŞ]/g, 'S')
    .replace(/[țţ]/g, 't').replace(/[ȚŢ]/g, 'T')
    .replace(/[^\x20-\xFF\n]/g, ' ');
}

function wrapTextLines(
  text: string,
  maxWidthPt: number,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  sizePt: number,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (!current || font.widthOfTextAtSize(candidate, sizePt) <= maxWidthPt) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function buildDesignPdf(
  project: DesignProject,
  unicodeFontBytes?: Uint8Array | null,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(project.title);
  doc.setCreator('Sapira Desk · Design Studio');

  let bodyFont = await doc.embedFont(StandardFonts.Helvetica);
  let boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  let hasUnicodeFont = false;
  if (unicodeFontBytes && unicodeFontBytes.byteLength > 100) {
    try {
      doc.registerFontkit(fontkit);
      const embedded = await doc.embedFont(unicodeFontBytes, { subset: true });
      bodyFont = embedded;
      boldFont = embedded;
      hasUnicodeFont = true;
    } catch {
      /* fallback to Helvetica */
    }
  }

  const trimW = unitToPt(project.width, project);
  const trimH = unitToPt(project.height, project);
  const bleedPt = unitToPt(project.bleed, project);
  const markPad = project.cropMarks && project.unit === 'mm' ? mmToPt(6) : 0;
  const pageW = trimW + bleedPt * 2 + markPad * 2;
  const pageH = trimH + bleedPt * 2 + markPad * 2;
  const originX = markPad + bleedPt;
  const originY = markPad + bleedPt;

  for (const artboard of project.artboards) {
    const page = doc.addPage([pageW, pageH]);
    page.setTrimBox(originX, originY, trimW, trimH);
    if (bleedPt > 0) {
      page.setBleedBox(markPad, markPad, trimW + bleedPt * 2, trimH + bleedPt * 2);
    }

    // Background fills trim + bleed (supports smooth multi-band gradient when enabled)
    if (artboard.backgroundGradient) {
      const c1 = parseHexColor(artboard.backgroundGradient.from) || { r: 1, g: 1, b: 1 };
      const c2 = parseHexColor(artboard.backgroundGradient.to) || c1;
      const steps = 28;
      const bandW = trimW + bleedPt * 2;
      const bandH = (trimH + bleedPt * 2) / steps;
      for (let i = 0; i < steps; i += 1) {
        const t = i / (steps - 1);
        page.drawRectangle({
          x: markPad,
          y: markPad + trimH + bleedPt * 2 - (i + 1) * bandH,
          width: bandW,
          height: bandH + 0.5,
          color: rgb(c1.r + (c2.r - c1.r) * t, c1.g + (c2.g - c1.g) * t, c1.b + (c2.b - c1.b) * t),
        });
      }
    } else {
      const bg = parseHexColor(artboard.background) || { r: 1, g: 1, b: 1 };
      page.drawRectangle({
        x: markPad,
        y: markPad,
        width: trimW + bleedPt * 2,
        height: trimH + bleedPt * 2,
        color: rgb(bg.r, bg.g, bg.b),
      });
    }

    for (const layer of artboard.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      const lx = originX + unitToPt(layer.x, project);
      const lw = unitToPt(layer.width, project);
      const lh = unitToPt(layer.height, project);
      const ly = originY + trimH - unitToPt(layer.y, project) - lh;
      const rot = layer.rotation ? degrees(-layer.rotation) : undefined;

      if (layer.kind === 'shape') {
        const fill = parseHexColor(layer.fill);
        const stroke = parseHexColor(layer.stroke);
        if (layer.shape === 'circle') {
          page.drawEllipse({
            x: lx + lw / 2,
            y: ly + lh / 2,
            xScale: lw / 2,
            yScale: lh / 2,
            color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
            borderColor: stroke ? rgb(stroke.r, stroke.g, stroke.b) : undefined,
            borderWidth: stroke ? unitToPt(layer.strokeWidth, project) : 0,
            opacity: layer.opacity,
          });
        } else {
          page.drawRectangle({
            x: lx,
            y: ly,
            width: lw,
            height: lh,
            color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
            borderColor: stroke ? rgb(stroke.r, stroke.g, stroke.b) : undefined,
            borderWidth: stroke ? unitToPt(layer.strokeWidth, project) : 0,
            opacity: layer.opacity,
            rotate: rot,
          });
        }
      } else if (layer.kind === 'image' && layer.srcDataUrl) {
        const decoded = dataUrlToBytes(layer.srcDataUrl);
        if (decoded) {
          try {
            const embedded =
              decoded.mime === 'image/png'
                ? await doc.embedPng(decoded.bytes)
                : await doc.embedJpg(decoded.bytes);
            page.drawImage(embedded, {
              x: lx,
              y: ly,
              width: lw,
              height: lh,
              opacity: layer.opacity,
              rotate: rot,
            });
          } catch {
            /* skip unsupported image bytes cleanly */
          }
        }
      } else if (layer.kind === 'icon') {
        const def = DESIGN_VECTOR_ICONS[layer.iconName];
        const col = parseHexColor(layer.color) || { r: 0.08, g: 0.4, b: 0.32 };
        if (def) {
          page.drawSvgPath(def.path, {
            x: lx,
            y: ly + lh,
            scale: Math.min(lw, lh) / 24,
            color: rgb(col.r, col.g, col.b),
            opacity: layer.opacity,
          });
        }
      } else if (layer.kind === 'qr') {
        const matrix = encodeQrMatrix(layer.content);
        const q = layer.quietZone ? 2 : 0;
        const totalModules = matrix.size + q * 2;
        const modW = lw / totalModules;
        const modH = lh / totalModules;
        const bgCol = parseHexColor(layer.bgColor);
        const fgCol = parseHexColor(layer.fgColor) || { r: 0.08, g: 0.11, b: 0.17 };
        if (bgCol) {
          page.drawRectangle({
            x: lx,
            y: ly,
            width: lw,
            height: lh,
            color: rgb(bgCol.r, bgCol.g, bgCol.b),
            opacity: layer.opacity,
          });
        }
        for (let r = 0; r < matrix.size; r += 1) {
          for (let c = 0; c < matrix.size; c += 1) {
            if (!matrix.modules[r * matrix.size + c]) continue;
            page.drawRectangle({
              x: lx + (c + q) * modW,
              y: ly + lh - (r + q + 1) * modH,
              width: modW + 0.08,
              height: modH + 0.08,
              color: rgb(fgCol.r, fgCol.g, fgCol.b),
              opacity: layer.opacity,
            });
          }
        }
      } else if (layer.kind === 'text' && layer.text.trim()) {
        const col = parseHexColor(layer.color) || { r: 0.08, g: 0.11, b: 0.17 };
        const font = layer.fontWeight >= 600 ? boldFont : bodyFont;
        const sizePt = Math.max(5, layer.fontSizePt);
        const safeText = sanitizeForFont(layer.text, hasUnicodeFont);
        const lines = wrapTextLines(safeText, Math.max(12, lw), font, sizePt);
        const lineStep = sizePt * Math.max(1, layer.lineHeight);
        let cursorY = ly + lh - sizePt;
        for (const line of lines) {
          if (cursorY < ly - sizePt * 0.4) break;
          const lineW = font.widthOfTextAtSize(line, sizePt);
          const tx =
            layer.align === 'center'
              ? lx + (lw - lineW) / 2
              : layer.align === 'right'
                ? lx + lw - lineW
                : lx;
          page.drawText(line, {
            x: tx,
            y: cursorY,
            size: sizePt,
            font,
            color: rgb(col.r, col.g, col.b),
            opacity: layer.opacity,
          });
          cursorY -= lineStep;
        }
      }
    }

    // Draw standard vector crop marks outside bleed area when enabled
    if (markPad > 0) {
      const mLen = mmToPt(4);
      const gap = bleedPt + mmToPt(1);
      const stroke = { thickness: 0.35, color: rgb(0.1, 0.1, 0.1) };
      const corners: Array<[number, number, number, number]> = [
        [originX, originY, -1, -1],
        [originX + trimW, originY, 1, -1],
        [originX, originY + trimH, -1, 1],
        [originX + trimW, originY + trimH, 1, 1],
      ];
      for (const [cx, cy, sx, sy] of corners) {
        page.drawLine({ start: { x: cx + sx * gap, y: cy }, end: { x: cx + sx * (gap + mLen), y: cy }, ...stroke });
        page.drawLine({ start: { x: cx, y: cy + sy * gap }, end: { x: cx, y: cy + sy * (gap + mLen) }, ...stroke });
      }
    }
  }

  return doc.save({ useObjectStreams: false });
}

async function drawArtboardAtOrigin(
  doc: PDFDocument,
  page: PDFPage,
  artboard: DesignArtboard,
  project: DesignProject,
  originX: number,
  originY: number,
  trimW: number,
  trimH: number,
  bodyFont: PDFFont,
  boldFont: PDFFont,
  hasUnicodeFont: boolean,
): Promise<void> {
  const bg = parseHexColor(artboard.background) || { r: 1, g: 1, b: 1 };
  page.drawRectangle({ x: originX, y: originY, width: trimW, height: trimH, color: rgb(bg.r, bg.g, bg.b) });

  for (const layer of artboard.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const clampedX = Math.max(0, layer.x);
    const clampedY = Math.max(0, layer.y);
    const clampedW = Math.min(project.width - clampedX, layer.width - (clampedX - layer.x));
    const clampedH = Math.min(project.height - clampedY, layer.height - (clampedY - layer.y));
    if (clampedW <= 0 || clampedH <= 0) continue;

    const lx = originX + unitToPt(clampedX, project);
    const lw = unitToPt(clampedW, project);
    const lh = unitToPt(clampedH, project);
    const ly = originY + trimH - unitToPt(clampedY, project) - lh;
    const rot = layer.rotation ? degrees(-layer.rotation) : undefined;

    if (layer.kind === 'shape') {
      const fill = parseHexColor(layer.fill);
      const stroke = parseHexColor(layer.stroke);
      if (layer.shape === 'circle') {
        page.drawEllipse({
          x: lx + lw / 2,
          y: ly + lh / 2,
          xScale: lw / 2,
          yScale: lh / 2,
          color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
          borderColor: stroke ? rgb(stroke.r, stroke.g, stroke.b) : undefined,
          borderWidth: stroke ? unitToPt(layer.strokeWidth, project) : 0,
          opacity: layer.opacity,
        });
      } else {
        page.drawRectangle({
          x: lx,
          y: ly,
          width: lw,
          height: lh,
          color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
          borderColor: stroke ? rgb(stroke.r, stroke.g, stroke.b) : undefined,
          borderWidth: stroke ? unitToPt(layer.strokeWidth, project) : 0,
          opacity: layer.opacity,
          rotate: rot,
        });
      }
    } else if (layer.kind === 'image' && layer.srcDataUrl) {
      const decoded = dataUrlToBytes(layer.srcDataUrl);
      if (decoded) {
        try {
          const embedded =
            decoded.mime === 'image/png' ? await doc.embedPng(decoded.bytes) : await doc.embedJpg(decoded.bytes);
          page.drawImage(embedded, { x: lx, y: ly, width: lw, height: lh, opacity: layer.opacity, rotate: rot });
        } catch { /* skip */ }
      }
    } else if (layer.kind === 'icon') {
      const def = DESIGN_VECTOR_ICONS[layer.iconName];
      const col = parseHexColor(layer.color) || { r: 0.08, g: 0.4, b: 0.32 };
      if (def) {
        page.drawSvgPath(def.path, {
          x: lx,
          y: ly + lh,
          scale: Math.min(lw, lh) / 24,
          color: rgb(col.r, col.g, col.b),
          opacity: layer.opacity,
        });
      }
    } else if (layer.kind === 'qr') {
      const matrix = encodeQrMatrix(layer.content);
      const q = layer.quietZone ? 2 : 0;
      const totalModules = matrix.size + q * 2;
      const modW = lw / totalModules;
      const modH = lh / totalModules;
      const bgCol = parseHexColor(layer.bgColor);
      const fgCol = parseHexColor(layer.fgColor) || { r: 0.08, g: 0.11, b: 0.17 };
      if (bgCol) {
        page.drawRectangle({ x: lx, y: ly, width: lw, height: lh, color: rgb(bgCol.r, bgCol.g, bgCol.b), opacity: layer.opacity });
      }
      for (let r = 0; r < matrix.size; r += 1) {
        for (let c = 0; c < matrix.size; c += 1) {
          if (!matrix.modules[r * matrix.size + c]) continue;
          page.drawRectangle({
            x: lx + (c + q) * modW,
            y: ly + lh - (r + q + 1) * modH,
            width: modW + 0.08,
            height: modH + 0.08,
            color: rgb(fgCol.r, fgCol.g, fgCol.b),
            opacity: layer.opacity,
          });
        }
      }
    } else if (layer.kind === 'text' && layer.text.trim()) {
      const col = parseHexColor(layer.color) || { r: 0.08, g: 0.11, b: 0.17 };
      const font = layer.fontWeight >= 600 ? boldFont : bodyFont;
      const sizePt = Math.max(5, layer.fontSizePt);
      const safeText = sanitizeForFont(layer.text, hasUnicodeFont);
      const lines = wrapTextLines(safeText, Math.max(12, lw), font, sizePt);
      const lineStep = sizePt * Math.max(1, layer.lineHeight);
      let cursorY = ly + lh - sizePt;
      for (const line of lines) {
        if (cursorY < ly - sizePt * 0.4) break;
        const lineW = font.widthOfTextAtSize(line, sizePt);
        const tx = layer.align === 'center' ? lx + (lw - lineW) / 2 : layer.align === 'right' ? lx + lw - lineW : lx;
        page.drawText(line, { x: tx, y: cursorY, size: sizePt, font, color: rgb(col.r, col.g, col.b), opacity: layer.opacity });
        cursorY -= lineStep;
      }
    }
  }
}

export async function buildImposedA4Pdf(
  project: DesignProject,
  unicodeFontBytes?: Uint8Array | null,
): Promise<{ bytes: Uint8Array; totalPerSheet: number; cols: number; rows: number }> {
  const layout = computeA4ImpositionLayout(project);
  if (!layout) throw new Error('IMPOSITION_NOT_APPLICABLE');

  const doc = await PDFDocument.create();
  doc.setTitle(`${project.title} (A4 ${layout.totalPerSheet}x)`);
  doc.setCreator('Sapira Desk · Design Studio');

  let bodyFont = await doc.embedFont(StandardFonts.Helvetica);
  let boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  let hasUnicodeFont = false;
  if (unicodeFontBytes && unicodeFontBytes.byteLength > 100) {
    try {
      doc.registerFontkit(fontkit);
      const embedded = await doc.embedFont(unicodeFontBytes, { subset: true });
      bodyFont = embedded;
      boldFont = embedded;
      hasUnicodeFont = true;
    } catch { /* fallback */ }
  }

  const sheetW = mmToPt(layout.sheetWidthMm);
  const sheetH = mmToPt(layout.sheetHeightMm);
  const trimW = mmToPt(project.width);
  const trimH = mmToPt(project.height);
  const markLen = mmToPt(2.5);
  const markGap = mmToPt(0.7);
  const markStyle = { thickness: 0.3, color: rgb(0.25, 0.25, 0.25) };

  for (let sideIdx = 0; sideIdx < project.artboards.length; sideIdx += 1) {
    const artboard = project.artboards[sideIdx];
    const page = doc.addPage([sheetW, sheetH]);
    const mirrorCols = sideIdx % 2 === 1;

    for (let r = 0; r < layout.rows; r += 1) {
      for (let c = 0; c < layout.cols; c += 1) {
        const colPos = mirrorCols ? layout.cols - 1 - c : c;
        const xMm = layout.startXMm + colPos * (project.width + layout.gapMm);
        const yTopMm = layout.startYMm + r * (project.height + layout.gapMm);
        const originX = mmToPt(xMm);
        const originY = sheetH - mmToPt(yTopMm + project.height);

        await drawArtboardAtOrigin(doc, page, artboard, project, originX, originY, trimW, trimH, bodyFont, boldFont, hasUnicodeFont);

        const corners: Array<[number, number, number, number]> = [
          [originX, originY, -1, -1],
          [originX + trimW, originY, 1, -1],
          [originX, originY + trimH, -1, 1],
          [originX + trimW, originY + trimH, 1, 1],
        ];
        for (const [cx, cy, sx, sy] of corners) {
          page.drawLine({ start: { x: cx + sx * markGap, y: cy }, end: { x: cx + sx * (markGap + markLen), y: cy }, ...markStyle });
          page.drawLine({ start: { x: cx, y: cy + sy * markGap }, end: { x: cx, y: cy + sy * (markGap + markLen) }, ...markStyle });
        }
      }
    }
  }

  return {
    bytes: await doc.save({ useObjectStreams: false }),
    totalPerSheet: layout.totalPerSheet,
    cols: layout.cols,
    rows: layout.rows,
  };
}

export async function renderArtboardToPngBytes(
  project: DesignProject,
  artboard: DesignArtboard,
): Promise<Uint8Array> {
  const pxPerUnit = project.unit === 'mm' ? project.dpi / 25.4 : 1;
  const widthPx = Math.max(64, Math.min(6000, Math.round(project.width * pxPerUnit)));
  const heightPx = Math.max(64, Math.min(6000, Math.round(project.height * pxPerUnit)));
  const scale = widthPx / Math.max(1, project.width);

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  if (artboard.backgroundGradient) {
    const rad = ((artboard.backgroundGradient.angleDeg - 90) * Math.PI) / 180;
    const cx = widthPx / 2;
    const cy = heightPx / 2;
    const len = Math.hypot(widthPx, heightPx) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len,
    );
    grad.addColorStop(0, artboard.backgroundGradient.from);
    grad.addColorStop(1, artboard.backgroundGradient.to);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = artboard.background || '#FFFFFF';
  }
  ctx.fillRect(0, 0, widthPx, heightPx);

  for (const layer of artboard.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    await drawLayerOnCanvas(ctx, layer, project, scale);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG_ENCODE_FAILED'))), 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function drawLayerOnCanvas(
  ctx: CanvasRenderingContext2D,
  layer: DesignLayer,
  project: DesignProject,
  scale: number,
): Promise<void> {
  const x = layer.x * scale;
  const y = layer.y * scale;
  const w = layer.width * scale;
  const h = layer.height * scale;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
  if (layer.rotation) {
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.translate(-(x + w / 2), -(y + h / 2));
  }

  if (layer.kind === 'shape') {
    const r = Math.min(w / 2, h / 2, (layer.borderRadius || 0) * scale);
    ctx.beginPath();
    if (layer.shape === 'circle') {
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else if (r > 0 && typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.rect(x, y, w, h);
    }
    if (layer.fill && layer.fill !== 'transparent') {
      ctx.fillStyle = layer.fill;
      ctx.fill();
    }
    if (layer.stroke && layer.stroke !== 'transparent' && layer.strokeWidth > 0) {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth * scale;
      ctx.stroke();
    }
  } else if (layer.kind === 'image' && layer.srcDataUrl) {
    try {
      const img = new Image();
      img.src = layer.srcDataUrl;
      await img.decode();
      const r = Math.min(w / 2, h / 2, (layer.borderRadius || 0) * scale);
      if (r > 0 && typeof ctx.roundRect === 'function') {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        ctx.clip();
      }
      const iw = img.naturalWidth || 1;
      const ih = img.naturalHeight || 1;
      const ratio = layer.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
      const dw = iw * ratio;
      const dh = ih * ratio;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    } catch {
      /* ignore broken image */
    }
  } else if (layer.kind === 'icon') {
    const def = DESIGN_VECTOR_ICONS[layer.iconName];
    if (def && typeof Path2D !== 'undefined') {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(w / 24, h / 24);
      ctx.fillStyle = layer.color || '#166851';
      ctx.fill(new Path2D(def.path));
      ctx.restore();
    }
  } else if (layer.kind === 'qr') {
    const matrix = encodeQrMatrix(layer.content);
    const q = layer.quietZone ? 2 : 0;
    const total = matrix.size + q * 2;
    const mw = w / total;
    const mh = h / total;
    if (layer.bgColor && layer.bgColor !== 'transparent') {
      ctx.fillStyle = layer.bgColor;
      ctx.fillRect(x, y, w, h);
    }
    ctx.fillStyle = layer.fgColor || '#141C2B';
    for (let r = 0; r < matrix.size; r += 1) {
      for (let c = 0; c < matrix.size; c += 1) {
        if (!matrix.modules[r * matrix.size + c]) continue;
        ctx.fillRect(x + (c + q) * mw, y + (r + q) * mh, Math.ceil(mw), Math.ceil(mh));
      }
    }
  } else if (layer.kind === 'text' && layer.text.trim()) {
    const pxFont =
      project.unit === 'mm'
        ? layer.fontSizePt * (project.dpi / 72)
        : layer.fontSizePt * (scale || 1);
    ctx.font = `${layer.italic ? 'italic ' : ''}${layer.fontWeight} ${pxFont}px ${layer.fontFamily}`;
    ctx.fillStyle = layer.color || '#141C2B';
    ctx.textBaseline = 'top';
    ctx.textAlign = layer.align;
    const anchorX = layer.align === 'center' ? x + w / 2 : layer.align === 'right' ? x + w : x;
    const lineStep = pxFont * Math.max(1, layer.lineHeight);
    let cy = y;
    for (const para of layer.text.split('\n')) {
      const words = para.split(/\s+/);
      let line = '';
      for (const word of words) {
        const cand = line ? `${line} ${word}` : word;
        if (!line || ctx.measureText(cand).width <= w) {
          line = cand;
        } else {
          ctx.fillText(line, anchorX, cy);
          cy += lineStep;
          line = word;
        }
      }
      ctx.fillText(line, anchorX, cy);
      cy += lineStep;
    }
  }

  ctx.restore();
}
