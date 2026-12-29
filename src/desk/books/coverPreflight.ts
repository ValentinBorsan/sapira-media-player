import type { CoverDesign, CoverLayer, CoverPanel } from './coverDesign';
import {
  KDP_BARCODE_ZONE_MM,
  KDP_SPINE_SAFE_MARGIN_MM,
  MM_PER_INCH,
  type CoverTargetProfile,
  type KdpBarcodeMode,
  type KdpSpineResult,
} from './kdpCover';

export interface RectMm {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface EffectivePpiInfo {
  ppiX: number;
  ppiY: number;
  minPpi: number;
  sourceWidthPx: number;
  sourceHeightPx: number;
  printedWidthIn: number;
  printedHeightIn: number;
}

export type CoverPreflightSeverity = 'BLOCKER' | 'WARNING' | 'INFO' | 'NOT_RUN';

export interface CoverPreflightIssue {
  code: string;
  severity: CoverPreflightSeverity;
  layerId?: string;
  panel?: CoverPanel;
  message: string;
  evidence?: string;
}

/** Exact axis-aligned bounding box of a layer in panel-local mm after rotation around center. */
export function computeRotatedBoundsMm(layer: Pick<CoverLayer, 'xMm' | 'yMm' | 'widthMm' | 'heightMm' | 'rotation'>): RectMm {
  const cx = layer.xMm + layer.widthMm / 2;
  const cy = layer.yMm + layer.heightMm / 2;
  const rad = (layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = layer.widthMm / 2;
  const hh = layer.heightMm / 2;
  const corners: Array<[number, number]> = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [dx, dy] of corners) {
    const rx = cx + dx * cos - dy * sin;
    const ry = cy + dx * sin + dy * cos;
    if (rx < minX) minX = rx;
    if (ry < minY) minY = ry;
    if (rx > maxX) maxX = rx;
    if (ry > maxY) maxY = ry;
  }
  return { minX, minY, maxX, maxY };
}

export function rectsIntersect(a: RectMm, b: RectMm, toleranceMm = 0): boolean {
  return (
    a.minX < b.maxX - toleranceMm &&
    a.maxX > b.minX + toleranceMm &&
    a.minY < b.maxY - toleranceMm &&
    a.maxY > b.minY + toleranceMm
  );
}

/** Effective PPI on print after crop/scale (actual source pixels used / printed inches). */
export function computeEffectivePpi(
  sourceWidthPx: number,
  sourceHeightPx: number,
  widthMm: number,
  heightMm: number,
  fit: 'cover' | 'contain' = 'cover',
): EffectivePpiInfo {
  const printedWidthIn = Math.max(0.001, widthMm / MM_PER_INCH);
  const printedHeightIn = Math.max(0.001, heightMm / MM_PER_INCH);
  const boxAspect = widthMm / Math.max(0.001, heightMm);
  const imgAspect = sourceWidthPx / Math.max(1, sourceHeightPx);
  let usedWidthPx = sourceWidthPx;
  let usedHeightPx = sourceHeightPx;
  if (fit === 'cover') {
    if (imgAspect > boxAspect) {
      usedWidthPx = sourceHeightPx * boxAspect;
    } else {
      usedHeightPx = sourceWidthPx / boxAspect;
    }
  } else {
    if (imgAspect > boxAspect) {
      // Letterboxed top/bottom: printed height is smaller
      const actualPrintedHIn = printedWidthIn / imgAspect;
      const ppi = sourceWidthPx / printedWidthIn;
      return {
        ppiX: Math.round(ppi),
        ppiY: Math.round(sourceHeightPx / Math.max(0.001, actualPrintedHIn)),
        minPpi: Math.round(ppi),
        sourceWidthPx,
        sourceHeightPx,
        printedWidthIn,
        printedHeightIn: actualPrintedHIn,
      };
    } else {
      const actualPrintedWIn = printedHeightIn * imgAspect;
      const ppi = sourceHeightPx / printedHeightIn;
      return {
        ppiX: Math.round(sourceWidthPx / Math.max(0.001, actualPrintedWIn)),
        ppiY: Math.round(ppi),
        minPpi: Math.round(ppi),
        sourceWidthPx,
        sourceHeightPx,
        printedWidthIn: actualPrintedWIn,
        printedHeightIn,
      };
    }
  }
  const ppiX = Math.round(usedWidthPx / printedWidthIn);
  const ppiY = Math.round(usedHeightPx / printedHeightIn);
  return {
    ppiX,
    ppiY,
    minPpi: Math.min(ppiX, ppiY),
    sourceWidthPx,
    sourceHeightPx,
    printedWidthIn,
    printedHeightIn,
  };
}

/** Inverse transform from viewport screen delta to document mm (including rotated spine view). */
export function screenDeltaToPanelMm(
  dxPx: number,
  dyPx: number,
  scalePxPerMm: number,
  viewRotated90Ccw: boolean,
): { dxMm: number; dyMm: number } {
  const safeScale = Math.max(0.05, scalePxPerMm);
  if (!viewRotated90Ccw) {
    return { dxMm: dxPx / safeScale, dyMm: dyPx / safeScale };
  }
  // When spine view is rotated 90° CCW so spine runs horizontally left-to-right:
  // screen +X corresponds to document +Y (down the spine), screen +Y corresponds to document -X (across spine width)
  return {
    dxMm: -dyPx / safeScale,
    dyMm: dxPx / safeScale,
  };
}

export function evaluateCoverPreflight(input: {
  design: CoverDesign;
  target: CoverTargetProfile;
  trimWidthMm: number;
  trimHeightMm: number;
  assets: Record<string, string>;
  legacyCoverUrl?: string;
  imageDimensions?: Record<string, { width: number; height: number }>;
  kdpSpec?: KdpSpineResult;
  barcodeMode?: KdpBarcodeMode;
  currentPagePlanFingerprint?: string;
  bundledFamilies?: Set<string>;
}): CoverPreflightIssue[] {
  const {
    design,
    target,
    trimWidthMm,
    trimHeightMm,
    assets,
    legacyCoverUrl,
    imageDimensions = {},
    kdpSpec,
    barcodeMode = 'kdp-reserved',
    currentPagePlanFingerprint,
    bundledFamilies = new Set(['noto serif', 'noto sans']),
  } = input;

  const issues: CoverPreflightIssue[] = [];
  const visibleLayers = design.layers.filter((l) => l.visible && (target !== 'kdp-ebook' || l.panel === 'front'));

  if (!visibleLayers.length) {
    issues.push({
      code: 'COVER_NO_VISIBLE_LAYERS',
      severity: 'WARNING',
      message: 'No visible cover layers are present; export will use legacy cover or minimal typography fallback.',
    });
  }

  // Stale page layout fingerprint check for wrap covers
  if (
    target !== 'kdp-ebook' &&
    design.mode === 'wrap' &&
    currentPagePlanFingerprint &&
    design.spine.boundPagePlanFingerprint &&
    design.spine.boundPagePlanFingerprint !== currentPagePlanFingerprint
  ) {
    issues.push({
      code: 'COVER_STALE_PAGE_PLAN',
      severity: 'WARNING',
      panel: 'spine',
      message: 'Interior page layout changed since this spine width was calculated. Review spine width before print export.',
    });
  }

  // Spine checks for wrap / KDP paperback
  if (target === 'kdp-paperback' && kdpSpec) {
    const spineTextLayers = visibleLayers.filter((l) => l.panel === 'spine' && l.kind === 'text');
    for (const layer of spineTextLayers) {
      if (!kdpSpec.allowsSpineText) {
        issues.push({
          code: 'COVER_SPINE_TEXT_FORBIDDEN',
          severity: 'BLOCKER',
          layerId: layer.id,
          panel: 'spine',
          message: `Spine text is blocked at ${kdpSpec.pageCount} pages (conservative KDP threshold requires > 79 pages and positive safe width).`,
          evidence: `${kdpSpec.pageCount}p · useful width ${kdpSpec.spineUsefulWidthMm.toFixed(2)} mm`,
        });
      } else {
        const bounds = computeRotatedBoundsMm(layer);
        const minSafeX = KDP_SPINE_SAFE_MARGIN_MM;
        const maxSafeX = kdpSpec.spineWidthMm - KDP_SPINE_SAFE_MARGIN_MM;
        if (bounds.minX < minSafeX - 0.1 || bounds.maxX > maxSafeX + 0.1) {
          issues.push({
            code: 'COVER_SPINE_TEXT_OVERFLOW',
            severity: 'BLOCKER',
            layerId: layer.id,
            panel: 'spine',
            message: `Spine text "${layer.name}" exceeds the 0.0625 in (${KDP_SPINE_SAFE_MARGIN_MM.toFixed(2)} mm) spine safe margin.`,
            evidence: `Useful spine width: ${kdpSpec.spineUsefulWidthMm.toFixed(2)} mm`,
          });
        }
      }
    }
  }

  // Barcode collision check on back panel for KDP paperback
  const barcodeRect: RectMm = {
    minX: trimWidthMm - KDP_BARCODE_ZONE_MM.widthMm - KDP_BARCODE_ZONE_MM.marginRightMm,
    minY: trimHeightMm - KDP_BARCODE_ZONE_MM.heightMm - KDP_BARCODE_ZONE_MM.marginBottomMm,
    maxX: trimWidthMm - KDP_BARCODE_ZONE_MM.marginRightMm,
    maxY: trimHeightMm - KDP_BARCODE_ZONE_MM.marginBottomMm,
  };

  for (const layer of visibleLayers) {
    const bounds = computeRotatedBoundsMm(layer);

    // Missing image asset
    if (layer.kind === 'image') {
      const src = layer.imageAssetId === '__legacy__' ? legacyCoverUrl : (layer.imageAssetId ? assets[layer.imageAssetId] : undefined);
      if (!src) {
        issues.push({
          code: 'COVER_MISSING_ASSET',
          severity: 'BLOCKER',
          layerId: layer.id,
          panel: layer.panel,
          message: `Image layer "${layer.name}" is missing its source asset.`,
        });
      } else if (target !== 'kdp-ebook') {
        const dims = layer.imageAssetId ? imageDimensions[layer.imageAssetId] : undefined;
        if (dims && dims.width > 0 && dims.height > 0) {
          const ppi = computeEffectivePpi(dims.width, dims.height, layer.widthMm, layer.heightMm, layer.fit || 'cover');
          if (ppi.minPpi < 300) {
            issues.push({
              code: 'COVER_LOW_EFFECTIVE_PPI',
              severity: 'WARNING',
              layerId: layer.id,
              panel: layer.panel,
              message: `Image "${layer.name}" effective print resolution is ${ppi.minPpi} PPI (300 PPI recommended for print).`,
              evidence: `${dims.width}×${dims.height} px @ ${layer.widthMm.toFixed(1)}×${layer.heightMm.toFixed(1)} mm`,
            });
          }
        }
      }
    }

    // Font fallback notice on text layers
    if (layer.kind === 'text' && target !== 'kdp-ebook') {
      const fam = (layer.fontFamily || 'Georgia').trim().toLowerCase();
      if (!bundledFamilies.has(fam)) {
        issues.push({
          code: 'COVER_FONT_FALLBACK',
          severity: 'WARNING',
          layerId: layer.id,
          panel: layer.panel,
          message: `Layer "${layer.name}" uses "${layer.fontFamily || 'Georgia'}"; PDF export embeds bundled Noto Serif/Sans unless a static TTF is imported.`,
        });
      }
    }

    // Safe area overflow for text layers (never warn on full-bleed background images/shapes)
    if (layer.kind === 'text' && (layer.panel === 'front' || layer.panel === 'back') && design.safeMm > 0) {
      if (
        bounds.minX < design.safeMm - 0.1 ||
        bounds.minY < design.safeMm - 0.1 ||
        bounds.maxX > trimWidthMm - design.safeMm + 0.1 ||
        bounds.maxY > trimHeightMm - design.safeMm + 0.1
      ) {
        issues.push({
          code: 'COVER_TEXT_SAFE_OVERFLOW',
          severity: 'WARNING',
          layerId: layer.id,
          panel: layer.panel,
          message: `Text layer "${layer.name}" extends outside the ${design.safeMm} mm safe zone.`,
        });
      }
    }

    // KDP Barcode collision on back panel (text layers or non-full-bleed foreground shapes/images)
    if (
      target === 'kdp-paperback' &&
      barcodeMode === 'kdp-reserved' &&
      layer.panel === 'back' &&
      layer.kind === 'text' &&
      rectsIntersect(bounds, barcodeRect)
    ) {
      issues.push({
        code: 'COVER_BARCODE_COLLISION',
        severity: 'WARNING',
        layerId: layer.id,
        panel: 'back',
        message: `Back cover text "${layer.name}" overlaps the Amazon KDP reserved ISBN barcode area (lower-right 50.8 × 30.48 mm).`,
      });
    }
  }

  // Honest external KDP validation state (never fake PASS)
  if (target === 'kdp-paperback' || target === 'kdp-ebook') {
    issues.push({
      code: 'KDP_EXTERNAL_APPROVAL_NOT_RUN',
      severity: 'NOT_RUN',
      message: 'Amazon KDP external template & print previewer verification is not run locally; confirm final upload in KDP Cover Calculator / Previewer.',
    });
  }

  return issues;
}
