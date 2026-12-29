import {
  DEFAULT_TONAL_RECIPE,
  isNonDegenerateQuad,
  type EditRecipe,
  type ScanPointNorm,
  type ScanTonalRecipe,
} from './scanModel';

export type HomographyMatrix = [number, number, number, number, number, number, number, number, number];

/** Solves 8x8 linear system via Gaussian elimination with partial pivoting for exact 3x3 projective homography. */
export function solveHomography(
  src: [ScanPointNorm, ScanPointNorm, ScanPointNorm, ScanPointNorm],
  dst: [ScanPointNorm, ScanPointNorm, ScanPointNorm, ScanPointNorm],
): HomographyMatrix {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x: sx, y: sy } = src[i];
    const { x: dx, y: dy } = dst[i];
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    if (Math.abs(A[pivot][col]) < 1e-10) {
      throw new Error('scan-homography-singular');
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];
    const diag = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= diag;
    b[col] /= diag;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }
  return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
}

export function applyHomography(H: HomographyMatrix, x: number, y: number): { x: number; y: number } {
  const w = H[6] * x + H[7] * y + H[8];
  if (Math.abs(w) < 1e-10) return { x: 0, y: 0 };
  return {
    x: (H[0] * x + H[1] * y + H[2]) / w,
    y: (H[3] * x + H[4] * y + H[5]) / w,
  };
}

/** Deterministic tonal & algorithmic shadow-reduction pipeline on RGBA pixels (in-place). */
export function applyTonalPipeline(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tonal: ScanTonalRecipe,
): void {
  const hasShadow = tonal.shadowReduction > 0;
  const hasContrast = tonal.contrast !== 0 || tonal.brightness !== 0;
  const hasGray = tonal.grayscale || tonal.threshold !== null;
  if (!hasShadow && !hasContrast && !hasGray) return;

  // Estimate smooth background illumination field for shadow reduction via coarse grid sampling
  let bgField: Float32Array | null = null;
  if (hasShadow) {
    const grid = 24;
    const gw = Math.max(2, Math.ceil(width / grid));
    const gh = Math.max(2, Math.ceil(height / grid));
    bgField = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let maxLum = 128;
        const y0 = gy * grid;
        const x0 = gx * grid;
        const y1 = Math.min(height, y0 + grid);
        const x1 = Math.min(width, x0 + grid);
        for (let y = y0; y < y1; y += 3) {
          for (let x = x0; x < x1; x += 3) {
            const idx = (y * width + x) * 4;
            const lum = 0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2];
            if (lum > maxLum) maxLum = lum;
          }
        }
        bgField[gy * gw + gx] = maxLum;
      }
    }
    const strength = tonal.shadowReduction / 100;
    for (let y = 0; y < height; y++) {
      const gy = Math.min(gh - 1, Math.floor(y / grid));
      for (let x = 0; x < width; x++) {
        const gx = Math.min(gw - 1, Math.floor(x / grid));
        const bg = bgField[gy * gw + gx];
        const gain = 1 + strength * (248 / Math.max(96, bg) - 1);
        const idx = (y * width + x) * 4;
        rgba[idx] = Math.min(255, Math.round(rgba[idx] * gain));
        rgba[idx + 1] = Math.min(255, Math.round(rgba[idx + 1] * gain));
        rgba[idx + 2] = Math.min(255, Math.round(rgba[idx + 2] * gain));
      }
    }
  }

  const contrastFactor = (100 + tonal.contrast) / 100;
  const brightOffset = tonal.brightness * 2.2;
  const thresh = tonal.threshold;

  for (let i = 0; i < rgba.length; i += 4) {
    let r = (rgba[i] - 128) * contrastFactor + 128 + brightOffset;
    let g = (rgba[i + 1] - 128) * contrastFactor + 128 + brightOffset;
    let b = (rgba[i + 2] - 128) * contrastFactor + 128 + brightOffset;
    r = r < 0 ? 0 : r > 255 ? 255 : r;
    g = g < 0 ? 0 : g > 255 ? 255 : g;
    b = b < 0 ? 0 : b > 255 ? 255 : b;

    if (hasGray) {
      const lum = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
      const v = thresh !== null ? (lum >= thresh ? 255 : 0) : lum;
      rgba[i] = v;
      rgba[i + 1] = v;
      rgba[i + 2] = v;
    } else {
      rgba[i] = Math.round(r);
      rgba[i + 1] = Math.round(g);
      rgba[i + 2] = Math.round(b);
    }
  }
}

/** Heuristic deskew angle estimator (projection-profile variance across -8°..+8°; suggestion only). */
export function estimateDeskewAngleDeg(rgba: Uint8ClampedArray, width: number, height: number): number {
  const step = Math.max(1, Math.floor(Math.max(width, height) / 220));
  const sw = Math.max(8, Math.floor(width / step));
  const sh = Math.max(8, Math.floor(height / step));
  const dark = new Uint8Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * step * width + x * step) * 4;
      const lum = 0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2];
      dark[y * sw + x] = lum < 170 ? 1 : 0;
    }
  }
  let bestAngle = 0;
  let bestScore = -1;
  const cx = sw / 2;
  const cy = sh / 2;
  for (let deg = -8; deg <= 8; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    const rowSums = new Float64Array(sh);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (!dark[y * sw + x]) continue;
        const ry = Math.round((x - cx) * sin + (y - cy) * cos + cy);
        if (ry >= 0 && ry < sh) rowSums[ry]++;
      }
    }
    let score = 0;
    for (let y = 0; y < sh; y++) score += rowSums[y] * rowSums[y];
    if (score > bestScore) {
      bestScore = score;
      bestAngle = deg;
    }
  }
  return Number(bestAngle.toFixed(1));
}

export function isRecipeIdentity(recipe: EditRecipe): boolean {
  const tonal = recipe.tonal || DEFAULT_TONAL_RECIPE;
  return (
    recipe.rotateDeg === 0 &&
    (!recipe.deskewDeg || Math.abs(recipe.deskewDeg) < 0.01) &&
    !recipe.crop &&
    tonal.contrast === 0 &&
    tonal.brightness === 0 &&
    !tonal.grayscale &&
    tonal.threshold === null &&
    tonal.shadowReduction === 0
  );
}

/** Renders an image source through the full non-destructive EditRecipe at bounded resolution. */
export async function renderScanPageWithRecipe(
  sourceUrl: string,
  recipe: EditRecipe,
  maxEdgePx = 1400,
  outputOptions?: { format?: 'png' | 'jpeg'; jpegQuality?: number },
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('scan-image-load-failed'));
    el.src = sourceUrl;
  });

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const downScale = Math.min(1, maxEdgePx / Math.max(1, srcW, srcH));
  const workW = Math.max(1, Math.round(srcW * downScale));
  const workH = Math.max(1, Math.round(srcH * downScale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = workW;
  srcCanvas.height = workH;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) throw new Error('canvas-unavailable');
  srcCtx.drawImage(img, 0, 0, workW, workH);

  let workingCanvas = srcCanvas;

  // 1. Crop (rect or 4-corner perspective homography)
  if (recipe.crop?.mode === 'rect') {
    const c = recipe.crop;
    const cx = Math.round(c.x * workW);
    const cy = Math.round(c.y * workH);
    const cw = Math.max(1, Math.round(c.width * workW));
    const ch = Math.max(1, Math.round(c.height * workH));
    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    out.getContext('2d')!.drawImage(srcCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
    workingCanvas = out;
  } else if (recipe.crop?.mode === 'quad' && isNonDegenerateQuad(recipe.crop.corners)) {
    const [tl, tr, br, bl] = recipe.crop.corners.map((p) => ({ x: p.x * workW, y: p.y * workH }));
    const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
    const outW = Math.max(16, Math.round(Math.max(dist(tl, tr), dist(bl, br))));
    const outH = Math.max(16, Math.round(Math.max(dist(tl, bl), dist(tr, br))));
    const Hinv = solveHomography(
      [{ x: 0, y: 0 }, { x: outW, y: 0 }, { x: outW, y: outH }, { x: 0, y: outH }],
      [tl, tr, br, bl],
    );
    const srcData = srcCtx.getImageData(0, 0, workW, workH).data;
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const outCtx = out.getContext('2d')!;
    const outImg = outCtx.createImageData(outW, outH);
    const dst = outImg.data;
    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const pt = applyHomography(Hinv, x, y);
        const sx = Math.round(pt.x);
        const sy = Math.round(pt.y);
        if (sx >= 0 && sx < workW && sy >= 0 && sy < workH) {
          const sIdx = (sy * workW + sx) * 4;
          const dIdx = (y * outW + x) * 4;
          dst[dIdx] = srcData[sIdx];
          dst[dIdx + 1] = srcData[sIdx + 1];
          dst[dIdx + 2] = srcData[sIdx + 2];
          dst[dIdx + 3] = 255;
        }
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    workingCanvas = out;
  }

  // 2. Rotate (0/90/180/270) + Deskew (-15..+15 deg)
  const totalDeg = (recipe.rotateDeg || 0) + (recipe.deskewDeg || 0);
  if (Math.abs(totalDeg) > 0.01) {
    const swap = recipe.rotateDeg === 90 || recipe.rotateDeg === 270;
    const rotW = swap ? workingCanvas.height : workingCanvas.width;
    const rotH = swap ? workingCanvas.width : workingCanvas.height;
    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = rotW;
    rotCanvas.height = rotH;
    const rCtx = rotCanvas.getContext('2d')!;
    rCtx.fillStyle = '#ffffff';
    rCtx.fillRect(0, 0, rotW, rotH);
    rCtx.translate(rotW / 2, rotH / 2);
    rCtx.rotate((totalDeg * Math.PI) / 180);
    rCtx.drawImage(workingCanvas, -workingCanvas.width / 2, -workingCanvas.height / 2);
    workingCanvas = rotCanvas;
  }

  // 3. Tonal pipeline
  const tonal = recipe.tonal || DEFAULT_TONAL_RECIPE;
  const wCtx = workingCanvas.getContext('2d')!;
  const imgData = wCtx.getImageData(0, 0, workingCanvas.width, workingCanvas.height);
  applyTonalPipeline(imgData.data, workingCanvas.width, workingCanvas.height, tonal);
  wCtx.putImageData(imgData, 0, 0);

  const format = outputOptions?.format ?? 'jpeg';
  const quality = outputOptions?.jpegQuality ?? 0.92;
  return {
    dataUrl: format === 'png' ? workingCanvas.toDataURL('image/png') : workingCanvas.toDataURL('image/jpeg', quality),
    width: workingCanvas.width,
    height: workingCanvas.height,
  };
}
