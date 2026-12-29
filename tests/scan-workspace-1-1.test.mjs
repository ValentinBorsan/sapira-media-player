import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import ts from 'typescript';

function loadTsModule(relPath) {
  const fullPath = path.resolve(relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, () => ({}), mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const vpMath = loadTsModule('src/desk/scan/scanViewportMath.ts');
const scanModel = loadTsModule('src/desk/scan/scanModel.ts');

const { clampScanZoomPct, computeScanFitScale, screenPointToNormalizedImagePoint } = vpMath;
const {
  TONAL_PRESETS,
  appendPagesToSession,
  batchApplyEditRecipe,
  createEmptyScanSession,
  reorderScanPages,
  rotateScanPage,
} = scanModel;

test('Scan Phase 1.1: computeScanFitScale fits portrait, landscape, rotated pages & rejects invalid geometry', () => {
  // Portrait A4-like scan (2480x3508) in 1440x900 workspace center (~880x760)
  const fitPortrait = computeScanFitScale(880, 760, 2480, 3508, 0, 28);
  assert.ok(fitPortrait.widthPx <= 880 - 56);
  assert.ok(fitPortrait.heightPx <= 760 - 56);
  assert.ok(fitPortrait.zoomPct > 10 && fitPortrait.zoomPct < 40);

  // Narrow 1024x768 workspace center (~480x580): full page still fits without clipping
  const fitNarrow = computeScanFitScale(480, 580, 2480, 3508, 0, 28);
  assert.ok(fitNarrow.widthPx <= 480 - 56);
  assert.ok(fitNarrow.heightPx <= 580 - 56);

  // 90° rotation swaps effective width & height
  const fitRot90 = computeScanFitScale(880, 760, 2480, 3508, 90, 28);
  assert.ok(fitRot90.widthPx > fitRot90.heightPx);
  assert.ok(fitRot90.widthPx <= 880 - 56);
  assert.ok(fitRot90.heightPx <= 760 - 56);

  // Zero / negative / NaN dimensions degrade safely
  const safeZero = computeScanFitScale(0, 760, 2480, 3508, 0, 28);
  assert.equal(safeZero.scale, 1);
  const safeNaN = computeScanFitScale(800, 600, Number.NaN, 1000, 0, 28);
  assert.equal(safeNaN.scale, 1);
});

test('Scan Phase 1.1: zoom clamp and pointer-to-image mapping stay bounded across scales', () => {
  assert.equal(clampScanZoomPct(10), 25);
  assert.equal(clampScanZoomPct(400), 250);
  assert.equal(clampScanZoomPct(115.4), 115);
  assert.equal(clampScanZoomPct(Number.NaN), 100);

  const mid = screenPointToNormalizedImagePoint(350, 250, { left: 100, top: 50, width: 500, height: 400 });
  assert.equal(mid.x, 0.5);
  assert.equal(mid.y, 0.5);

  const outLow = screenPointToNormalizedImagePoint(-20, -20, { left: 100, top: 50, width: 500, height: 400 });
  assert.equal(outLow.x, 0.01);
  assert.equal(outLow.y, 0.01);

  const outHigh = screenPointToNormalizedImagePoint(999, 999, { left: 100, top: 50, width: 500, height: 400 });
  assert.equal(outHigh.x, 0.99);
  assert.equal(outHigh.y, 0.99);
});

test('Scan Phase 1.1: 100-page synthetic session preserves immutable hashes and tonal-only batch never mutates rotation', () => {
  let session = createEmptyScanSession('QA 100p');
  const asset = {
    id: 'asset-qa-100',
    fileName: 'scan-batch.pdf',
    mime: 'application/pdf',
    byteLength: 102400,
    sha256: 'a'.repeat(64),
    pdfPageCount: 100,
    dpi: { x: null, y: null, provenance: 'unknown' },
    importedAt: Date.now(),
  };
  const specs = Array.from({ length: 100 }, (_, i) => ({
    sourcePageIndex: i,
    originalGeometry: { pdfBoxPt: { width: 595, height: 842 } },
  }));

  const t0 = performance.now();
  session = appendPagesToSession(session, asset, specs).session;
  const p0 = session.orderedPageIds[0];
  const p99 = session.orderedPageIds[99];

  // Rotate page 1 by 90°, reorder page 100 to front, then batch-apply tonal "document" preset
  session = rotateScanPage(session, p0, 90);
  session = reorderScanPages(session, p99, p0);
  session = batchApplyEditRecipe(session, session.orderedPageIds, { tonal: TONAL_PRESETS.document });
  const elapsedMs = performance.now() - t0;

  assert.equal(session.orderedPageIds.length, 100);
  assert.equal(session.orderedPageIds[0], p99);
  assert.equal(session.pages[p0].editRecipe.rotateDeg, 90, 'Tonal batch must not overwrite page rotation');
  assert.equal(session.pages[p99].editRecipe.rotateDeg, 0);
  assert.equal(session.pages[p0].editRecipe.tonal.preset, 'document');
  assert.equal(session.assets[asset.id].sha256, 'a'.repeat(64));
  assert.ok(elapsedMs < 200, `Expected 100-page session ops < 200ms, took ${elapsedMs.toFixed(2)}ms`);
});
