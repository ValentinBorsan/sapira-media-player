/**
 * Pure viewport geometry and pointer mapping helpers for Sapira Scan Studio (Phase 1.1).
 * Keeps Fit scaling, zoom clamping, and pointer-to-image coordinate transforms deterministic
 * across portrait, landscape, 90°/270° rotations, panel collapse, and DPR changes.
 */

export const SCAN_ZOOM_MIN_PCT = 25;
export const SCAN_ZOOM_MAX_PCT = 250;

export interface ScanFitResult {
  scale: number;
  widthPx: number;
  heightPx: number;
  zoomPct: number;
}

export function clampScanZoomPct(pct: number): number {
  if (!Number.isFinite(pct)) return 100;
  return Math.max(SCAN_ZOOM_MIN_PCT, Math.min(SCAN_ZOOM_MAX_PCT, Math.round(pct)));
}

/**
 * Compute exact Fit scale so the entire page fits inside the available viewport
 * with symmetric padding, accounting for 90°/270° rotations without clipping.
 */
export function computeScanFitScale(
  viewportW: number,
  viewportH: number,
  pageW: number,
  pageH: number,
  rotateDeg = 0,
  paddingPx = 28,
): ScanFitResult {
  if (
    !Number.isFinite(viewportW) ||
    !Number.isFinite(viewportH) ||
    !Number.isFinite(pageW) ||
    !Number.isFinite(pageH) ||
    viewportW <= 0 ||
    viewportH <= 0 ||
    pageW <= 0 ||
    pageH <= 0
  ) {
    return { scale: 1, widthPx: 400, heightPx: 560, zoomPct: 100 };
  }

  const normRot = ((rotateDeg % 360) + 360) % 360;
  const swapped = normRot === 90 || normRot === 270;
  const effW = swapped ? pageH : pageW;
  const effH = swapped ? pageW : pageH;

  const pad = Math.max(0, paddingPx);
  const availW = Math.max(120, viewportW - pad * 2);
  const availH = Math.max(120, viewportH - pad * 2);

  const rawScale = Math.min(availW / effW, availH / effH);
  const scale = Math.max(0.05, Math.min(4, rawScale));
  const widthPx = Math.max(48, Math.floor(effW * scale));
  const heightPx = Math.max(48, Math.floor(effH * scale));
  const zoomPct = Math.max(5, Math.round(scale * 100));

  return { scale, widthPx, heightPx, zoomPct };
}

/**
 * Map a pointer client coordinate inside the rendered stage rect to clamped normalized [0..1]
 * image coordinates, invariant to Fit scale, manual zoom, pan, or devicePixelRatio.
 */
export function screenPointToNormalizedImagePoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0) {
    return { x: 0.5, y: 0.5 };
  }
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;
  return {
    x: Math.max(0.01, Math.min(0.99, Number.isFinite(nx) ? nx : 0.5)),
    y: Math.max(0.01, Math.min(0.99, Number.isFinite(ny) ? ny : 0.5)),
  };
}
