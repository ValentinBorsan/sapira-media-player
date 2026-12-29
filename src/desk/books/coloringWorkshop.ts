import { calculateBookDesignGeometry, type PublicationDesign } from './bookDesign';
import {
  COLORING_MAX_DIMENSION_PX,
  COLORING_MAX_PIXELS,
  DEFAULT_COLORING_RECIPE,
  bytesToDataUrl,
  isColoringRecipeIdentity,
  makeDefaultColoringDesign,
  validateColoringCropRect,
  type ColoringCropRect,
  type ColoringEditRecipe,
  type ColoringEraseSpot,
} from './coloringModel';

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Writes a spec-compliant PNG `pHYs` chunk (with valid IEEE CRC-32) right after IHDR,
 * stripping any stale `pHYs` chunk so desktop/print apps read the exact physical DPI.
 */
export function injectPngPhysDpi(pngBytes: Uint8Array, dpi = 300): Uint8Array {
  if (
    pngBytes.length < 33 ||
    pngBytes[0] !== 0x89 ||
    pngBytes[1] !== 0x50 ||
    pngBytes[2] !== 0x4e ||
    pngBytes[3] !== 0x47
  ) {
    throw new Error('coloring-png-invalid-header');
  }
  const ppm = Math.max(1, Math.round(dpi / 0.0254));
  const physChunk = new Uint8Array(4 + 4 + 9 + 4);
  const pv = new DataView(physChunk.buffer);
  pv.setUint32(0, 9, false);
  physChunk[4] = 0x70; // p
  physChunk[5] = 0x48; // H
  physChunk[6] = 0x59; // Y
  physChunk[7] = 0x73; // s
  pv.setUint32(8, ppm, false);
  pv.setUint32(12, ppm, false);
  physChunk[16] = 1; // meters
  pv.setUint32(17, crc32(physChunk.subarray(4, 17)), false);

  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  const chunks: Uint8Array[] = [pngBytes.subarray(0, 8)];
  let offset = 8;
  let inserted = false;
  while (offset + 12 <= pngBytes.length) {
    const len = view.getUint32(offset, false);
    const chunkEnd = offset + 12 + len;
    if (chunkEnd > pngBytes.length) break;
    const type = String.fromCharCode(
      pngBytes[offset + 4],
      pngBytes[offset + 5],
      pngBytes[offset + 6],
      pngBytes[offset + 7],
    );
    if (type !== 'pHYs') {
      chunks.push(pngBytes.subarray(offset, chunkEnd));
    }
    if (type === 'IHDR' && !inserted) {
      chunks.push(physChunk);
      inserted = true;
    }
    offset = chunkEnd;
    if (type === 'IEND') break;
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

export interface Target300DpiPlan {
  targetWidthPx: number;
  targetHeightPx: number;
  usefulWidthMm: number;
  usefulHeightMm: number;
  sourceEffectivePpi: number;
  /** True when the source already has >= 300 real PPI for the active Book Design useful area (no upscaling needed). */
  isNative300Dpi: boolean;
  scaleFactor: number;
}

/**
 * Computes the exact physical 300 DPI pixel grid for an illustration fitted into the Book Design useful area.
 */
export function computeTarget300DpiGrid(
  srcWidthPx: number,
  srcHeightPx: number,
  design?: PublicationDesign,
  targetDpi = 300,
): Target300DpiPlan {
  const effectiveDesign = design || makeDefaultColoringDesign('a4');
  const geom = calculateBookDesignGeometry(effectiveDesign, 'recto');
  const usefulWidthMm = Math.max(10, geom.textWidthUm / 1000);
  const usefulHeightMm = Math.max(10, geom.textHeightUm / 1000);

  const imgAspect = Math.max(1, srcWidthPx) / Math.max(1, srcHeightPx);
  const boxAspect = usefulWidthMm / usefulHeightMm;
  const placedWmm = imgAspect >= boxAspect ? usefulWidthMm : usefulHeightMm * imgAspect;
  const placedHmm = imgAspect >= boxAspect ? usefulWidthMm / imgAspect : usefulHeightMm;

  const sourceEffectivePpi = Math.round(
    Math.min(srcWidthPx / (placedWmm / 25.4), srcHeightPx / (placedHmm / 25.4)),
  );

  let targetWidthPx = Math.max(1, Math.round((placedWmm / 25.4) * targetDpi));
  let targetHeightPx = Math.max(1, Math.round((placedHmm / 25.4) * targetDpi));

  // If source already exceeds 300 DPI natively, keep full native pixels (lossless, zero downsampling loss)
  const isNative300Dpi = sourceEffectivePpi >= targetDpi;
  if (isNative300Dpi) {
    targetWidthPx = srcWidthPx;
    targetHeightPx = srcHeightPx;
  }

  // Respect safety bounds (48 MP / 12000 px)
  const dimCap = Math.min(1, COLORING_MAX_DIMENSION_PX / Math.max(targetWidthPx, targetHeightPx));
  const areaCap = Math.min(1, Math.sqrt(COLORING_MAX_PIXELS / Math.max(1, targetWidthPx * targetHeightPx)));
  const cap = Math.min(dimCap, areaCap);
  targetWidthPx = Math.max(1, Math.round(targetWidthPx * cap));
  targetHeightPx = Math.max(1, Math.round(targetHeightPx * cap));

  return {
    targetWidthPx,
    targetHeightPx,
    usefulWidthMm: Math.round(usefulWidthMm * 10) / 10,
    usefulHeightMm: Math.round(usefulHeightMm * 10) / 10,
    sourceEffectivePpi,
    isNative300Dpi,
    scaleFactor: Math.round((targetWidthPx / Math.max(1, srcWidthPx)) * 100) / 100,
  };
}

/**
 * Pure deterministic pixel processing pipeline for Coloring Studio Image Workshop (Phase 5.2).
 * Operates in-place on RGBA bytes without touching original immutable asset bytes.
 */
export function applyColoringWorkshopPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  recipe: ColoringEditRecipe,
): void {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) return;
  const total = width * height;

  // 1. Convert to grayscale luminance buffer (preserving original alpha) with optional invert + levels
  const lum = new Uint8ClampedArray(total);
  const contrastFactor = (100 + recipe.contrast) / 100;
  // whiteClean [0..100] pulls white point down from 255 -> 165 so off-white paper becomes pure #fff
  const whitePoint = Math.max(120, 255 - recipe.whiteClean * 0.9);
  // inkBoost [0..100] pulls black point up from 0 -> 105 so faint pencil lines become pure #000
  const blackPoint = Math.min(whitePoint - 10, recipe.inkBoost * 1.05);
  const levelSpan = Math.max(1, whitePoint - blackPoint);

  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const a = rgba[o + 3] / 255;
    // Composite transparent pixels over pure white paper before luminance analysis
    const r = rgba[o] * a + 255 * (1 - a);
    const g = rgba[o + 1] * a + 255 * (1 - a);
    const b = rgba[o + 2] * a + 255 * (1 - a);
    let y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (recipe.invert) y = 255 - y;
    // Apply black/white point stretch
    y = ((y - blackPoint) / levelSpan) * 255;
    // Apply contrast around midpoint 128
    y = (y - 128) * contrastFactor + 128;
    lum[i] = y < 0 ? 0 : y > 255 ? 255 : Math.round(y);
  }

  let out = lum;

  // 2. Line-art mode: deterministic Sobel edge outline extraction or crisp binary threshold
  if (recipe.lineArtMode === 'outline' && width >= 3 && height >= 3) {
    const edgeOut = new Uint8ClampedArray(total);
    edgeOut.fill(255);
    // Higher threshold => more sensitive outlines; map threshold [40..235] to gradient cutoff
    const sensitivity = Math.max(14, Math.round((255 - recipe.threshold) * 1.35));
    for (let y = 1; y < height - 1; y++) {
      const rowAbove = (y - 1) * width;
      const rowCurr = y * width;
      const rowBelow = (y + 1) * width;
      for (let x = 1; x < width - 1; x++) {
        const tl = lum[rowAbove + x - 1];
        const tc = lum[rowAbove + x];
        const tr = lum[rowAbove + x + 1];
        const ml = lum[rowCurr + x - 1];
        const mr = lum[rowCurr + x + 1];
        const bl = lum[rowBelow + x - 1];
        const bc = lum[rowBelow + x];
        const br = lum[rowBelow + x + 1];

        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        const mag = Math.min(255, Math.round(Math.hypot(gx, gy) * 0.45));
        edgeOut[rowCurr + x] = mag >= sensitivity ? 0 : 255;
      }
    }
    out = edgeOut;
  } else if (recipe.lineArtMode === 'threshold') {
    const bin = new Uint8ClampedArray(total);
    const t = recipe.threshold;
    for (let i = 0; i < total; i++) {
      bin[i] = lum[i] >= t ? 255 : 0;
    }
    out = bin;
  }

  // 3. Optional isolated-pixel despeckle (removes stray 1px dark dust on white paper)
  if (recipe.despeckle && width >= 3 && height >= 3) {
    const cleaned = new Uint8ClampedArray(out);
    for (let y = 1; y < height - 1; y++) {
      const r0 = (y - 1) * width;
      const r1 = y * width;
      const r2 = (y + 1) * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = r1 + x;
        if (out[idx] < 128) {
          let darkNeighbors = 0;
          if (out[r0 + x - 1] < 128) darkNeighbors++;
          if (out[r0 + x] < 128) darkNeighbors++;
          if (out[r0 + x + 1] < 128) darkNeighbors++;
          if (out[r1 + x - 1] < 128) darkNeighbors++;
          if (out[r1 + x + 1] < 128) darkNeighbors++;
          if (out[r2 + x - 1] < 128) darkNeighbors++;
          if (out[r2 + x] < 128) darkNeighbors++;
          if (out[r2 + x + 1] < 128) darkNeighbors++;
          if (darkNeighbors === 0) cleaned[idx] = 255;
        }
      }
    }
    out = cleaned;
  }

  // 4. Write back RGBA (with optional transparent white background for future Page Composer layering)
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const v = out[i];
    rgba[o] = v;
    rgba[o + 1] = v;
    rgba[o + 2] = v;
    rgba[o + 3] = recipe.transparentWhite && v >= 248 ? 0 : 255;
  }
}

/**
 * Scans an RGBA buffer to find the tight bounding box of non-white ink pixels,
 * returning a normalized crop rectangle with a clean breathing margin.
 */
export function detectAutoTrimCrop(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  marginPct = 0.025,
  whiteThreshold = 242,
): ColoringCropRect | null {
  if (width <= 4 || height <= 4 || rgba.length < width * height * 4) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      const o = rowOff + x * 4;
      const a = rgba[o + 3];
      if (a < 16) continue;
      if (rgba[o] < whiteThreshold || rgba[o + 1] < whiteThreshold || rgba[o + 2] < whiteThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;

  const padX = Math.round(width * marginPct);
  const padY = Math.round(height * marginPct);
  const x0 = Math.max(0, minX - padX);
  const y0 = Math.max(0, minY - padY);
  const x1 = Math.min(width, maxX + 1 + padX);
  const y1 = Math.min(height, maxY + 1 + padY);
  const cw = (x1 - x0) / width;
  const ch = (y1 - y0) / height;
  if (cw >= 0.985 && ch >= 0.985) return null;
  if (cw < 0.05 || ch < 0.05) return null;
  return {
    x: Math.round((x0 / width) * 10000) / 10000,
    y: Math.round((y0 / height) * 10000) / 10000,
    width: Math.round(cw * 10000) / 10000,
    height: Math.round(ch * 10000) / 10000,
  };
}

/** Convenience helper that decodes a data URL in the browser and computes an auto-trim crop rect. */
export async function detectAutoTrimCropFromDataUrl(
  sourceDataUrl: string,
  marginPct = 0.025,
): Promise<ColoringCropRect | null> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('coloring-workshop-image-load-failed'));
    el.src = sourceDataUrl;
  });
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, 900 / Math.max(1, srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  return detectAutoTrimCrop(imgData.data, w, h, marginPct);
}

function applyEraseSpotsToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spots?: ColoringEraseSpot[],
  transparentWhite?: boolean,
): void {
  if (!spots || spots.length === 0) return;
  const maxDim = Math.max(width, height);
  ctx.save();
  if (transparentWhite) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
  } else {
    ctx.fillStyle = '#ffffff';
  }
  for (const s of spots) {
    const cx = s.x * width;
    const cy = s.y * height;
    const r = Math.max(1, s.radius * maxDim);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Renders an illustration through its non-destructive ColoringEditRecipe at bounded resolution.
 */
export async function renderColoringMaterialWithRecipe(
  sourceDataUrl: string,
  recipe: ColoringEditRecipe = DEFAULT_COLORING_RECIPE,
  maxEdgePx = 1400,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('coloring-workshop-image-load-failed'));
    el.src = sourceDataUrl;
  });

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxEdgePx / Math.max(1, srcW, srcH));
  const workW = Math.max(1, Math.round(srcW * scale));
  const workH = Math.max(1, Math.round(srcH * scale));

  // 1. Source + optional crop
  const crop = recipe.crop && validateColoringCropRect(recipe.crop) ? recipe.crop : null;
  const sx = crop ? Math.round(crop.x * srcW) : 0;
  const sy = crop ? Math.round(crop.y * srcH) : 0;
  const sw = crop ? Math.max(1, Math.round(crop.width * srcW)) : srcW;
  const sh = crop ? Math.max(1, Math.round(crop.height * srcH)) : srcH;
  const cw = crop ? Math.max(1, Math.round(sw * scale)) : workW;
  const ch = crop ? Math.max(1, Math.round(sh * scale)) : workH;

  // 2. Rotate (0/90/180/270) + Flip H/V
  const swap = recipe.rotateDeg === 90 || recipe.rotateDeg === 270;
  const outW = swap ? ch : cw;
  const outH = swap ? cw : ch;
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas-unavailable');

  if (!recipe.transparentWhite) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
  }
  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  if (recipe.rotateDeg) ctx.rotate((recipe.rotateDeg * Math.PI) / 180);
  ctx.scale(recipe.flipH ? -1 : 1, recipe.flipV ? -1 : 1);
  ctx.drawImage(img, sx, sy, sw, sh, -cw / 2, -ch / 2, cw, ch);
  ctx.restore();

  // 3. Apply deterministic pixel pipeline only when tonal/line-art processing is active
  if (!isColoringRecipeIdentity({ ...recipe, rotateDeg: 0, flipH: false, flipV: false, crop: null, eraseSpots: undefined })) {
    const imgData = ctx.getImageData(0, 0, outW, outH);
    applyColoringWorkshopPixels(imgData.data, outW, outH, recipe);
    ctx.putImageData(imgData, 0, 0);
  }

  // 4. Apply non-destructive white spot-eraser circles
  applyEraseSpotsToCanvas(ctx, outW, outH, recipe.eraseSpots, recipe.transparentWhite);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: outW,
    height: outH,
  };
}

/**
 * Converts a coloring material (with its active non-destructive recipe) to a lossless 300 DPI PNG
 * with a spec-compliant `pHYs` chunk (11811 px/m = 300 DPI).
 *
 * - If source already has >= 300 real PPI for the book's useful area: preserves native pixels losslessly.
 * - If source < 300 PPI and `reconstructLineArt` is enabled: resamples smoothly onto the exact 300 DPI
 *   pixel grid and applies contour-preserving edge sharpening + crisp re-thresholding so black line art
 *   prints sharp without jagged stair-stepping (never claiming to invent photographic detail).
 */
export async function convertColoringMaterialTo300DpiPng(
  sourceDataUrl: string,
  recipe: ColoringEditRecipe = DEFAULT_COLORING_RECIPE,
  design?: PublicationDesign,
  options?: { reconstructLineArt?: boolean },
): Promise<{
  bytes: Uint8Array;
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  dpi: 300;
  plan: Target300DpiPlan;
  reconstructed: boolean;
}> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('coloring-workshop-image-load-failed'));
    el.src = sourceDataUrl;
  });

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const crop = recipe.crop && validateColoringCropRect(recipe.crop) ? recipe.crop : null;
  const sx = crop ? Math.round(crop.x * srcW) : 0;
  const sy = crop ? Math.round(crop.y * srcH) : 0;
  const sw = crop ? Math.max(1, Math.round(crop.width * srcW)) : srcW;
  const sh = crop ? Math.max(1, Math.round(crop.height * srcH)) : srcH;
  const swap = recipe.rotateDeg === 90 || recipe.rotateDeg === 270;
  const orientedW = swap ? sh : sw;
  const orientedH = swap ? sw : sh;

  const plan = computeTarget300DpiGrid(orientedW, orientedH, design, 300);
  const outW = plan.targetWidthPx;
  const outH = plan.targetHeightPx;
  const unswappedW = swap ? outH : outW;
  const unswappedH = swap ? outW : outH;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas-unavailable');

  if (!recipe.transparentWhite) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  if (recipe.rotateDeg) ctx.rotate((recipe.rotateDeg * Math.PI) / 180);
  ctx.scale(recipe.flipH ? -1 : 1, recipe.flipV ? -1 : 1);
  ctx.drawImage(img, sx, sy, sw, sh, -unswappedW / 2, -unswappedH / 2, unswappedW, unswappedH);
  ctx.restore();

  const shouldReconstruct = Boolean(options?.reconstructLineArt && !plan.isNative300Dpi);
  const hasTonal = !isColoringRecipeIdentity({ ...recipe, rotateDeg: 0, flipH: false, flipV: false, crop: null, eraseSpots: undefined });

  if (hasTonal || shouldReconstruct) {
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const effectiveRecipe: ColoringEditRecipe = shouldReconstruct
      ? {
          ...recipe,
          // Re-threshold smoothly interpolated edges at full 300 DPI grid for crisp vector-like ink contours
          lineArtMode: recipe.lineArtMode === 'none' ? 'threshold' : recipe.lineArtMode,
          threshold: recipe.lineArtMode === 'none' ? 190 : recipe.threshold,
          whiteClean: Math.max(recipe.whiteClean, 35),
          inkBoost: Math.max(recipe.inkBoost, 25),
          despeckle: true,
        }
      : recipe;
    applyColoringWorkshopPixels(imgData.data, outW, outH, effectiveRecipe);
    ctx.putImageData(imgData, 0, 0);
  }

  // Apply non-destructive white spot-eraser circles at full 300 DPI resolution
  applyEraseSpotsToCanvas(ctx, outW, outH, recipe.eraseSpots, recipe.transparentWhite);

  const rawDataUrl = canvas.toDataURL('image/png');
  const base64 = rawDataUrl.split(',')[1] || '';
  const rawBin = atob(base64);
  const rawBytes = Uint8Array.from(rawBin, (c) => c.charCodeAt(0));
  const pngWith300Dpi = injectPngPhysDpi(rawBytes, 300);

  return {
    bytes: pngWith300Dpi,
    dataUrl: bytesToDataUrl(pngWith300Dpi, 'image/png'),
    widthPx: outW,
    heightPx: outH,
    dpi: 300,
    plan,
    reconstructed: shouldReconstruct,
  };
}
