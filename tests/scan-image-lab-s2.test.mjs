import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const compile = (relPath) =>
  ts.transpileModule(fs.readFileSync(new URL(relPath, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

const modelExports = {};
new Function('exports', 'require', compile('../src/desk/scan/scanModel.ts'))(modelExports, () => ({}));
const model = modelExports;

const labExports = {};
new Function('exports', 'require', compile('../src/desk/scan/scanImageLab.ts'))(labExports, (id) => {
  if (id.includes('scanModel')) return model;
  return {};
});
const lab = labExports;

const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) <= tol, `Expected ${a} ≈ ${b}`);

test('S2 projective homography maps all 4 corner landmarks accurately', () => {
  const dst = [
    { x: 0, y: 0 },
    { x: 800, y: 0 },
    { x: 800, y: 1100 },
    { x: 0, y: 1100 },
  ];
  const srcQuad = [
    { x: 90, y: 70 },
    { x: 740, y: 40 },
    { x: 780, y: 1050 },
    { x: 40, y: 1080 },
  ];
  const H = lab.solveHomography(dst, srcQuad);
  for (let i = 0; i < 4; i++) {
    const mapped = lab.applyHomography(H, dst[i].x, dst[i].y);
    near(mapped.x, srcQuad[i].x, 1e-4);
    near(mapped.y, srcQuad[i].y, 1e-4);
  }
});

test('S2 quad & rectangular crop validation rejects degenerate, bow-tie, collinear, and oversized crops', () => {
  assert.equal(model.isNonDegenerateQuad([
    { x: 0.1, y: 0.1 }, { x: 0.9, y: 0.15 }, { x: 0.85, y: 0.9 }, { x: 0.12, y: 0.88 },
  ]), true);

  // Bow-tie / self-intersecting quad
  assert.equal(model.isNonDegenerateQuad([
    { x: 0.1, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.9, y: 0.1 }, { x: 0.1, y: 0.9 },
  ]), false);

  // Collinear / zero-area quad
  assert.equal(model.isNonDegenerateQuad([
    { x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }, { x: 0.9, y: 0.9 }, { x: 0.2, y: 0.2 },
  ]), false);

  assert.equal(model.validateCropRecipe({ mode: 'rect', x: 0.1, y: 0.1, width: 0.8, height: 0.8 }), true);
  assert.equal(model.validateCropRecipe({ mode: 'rect', x: 0.8, y: 0.1, width: 0.5, height: 0.5 }), false);
  assert.equal(model.validateCropRecipe({ mode: 'rect', x: 0.1, y: 0.1, width: 0.01, height: 0.5 }), false);
});

test('S2 tonal pipeline applies grayscale, binary threshold, and algorithmic shadow reduction cleanly', () => {
  // 2x1 RGBA: dark ink (40, 30, 20) + light paper (220, 210, 200)
  const pixels = new Uint8ClampedArray([40, 30, 20, 255, 220, 210, 200, 255]);
  lab.applyTonalPipeline(pixels, 2, 1, {
    preset: 'bw',
    contrast: 20,
    brightness: 0,
    grayscale: true,
    threshold: 140,
    shadowReduction: 0,
  });
  assert.equal(pixels[0], 0);
  assert.equal(pixels[1], 0);
  assert.equal(pixels[2], 0);
  assert.equal(pixels[4], 255);
  assert.equal(pixels[5], 255);
  assert.equal(pixels[6], 255);

  // Shadow reduction lifts darker uniform background region (140 -> closer to 248)
  const shaded = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 0; i < shaded.length; i += 4) {
    shaded[i] = 140; shaded[i + 1] = 140; shaded[i + 2] = 140; shaded[i + 3] = 255;
  }
  lab.applyTonalPipeline(shaded, 32, 32, {
    preset: 'document',
    contrast: 0,
    brightness: 0,
    grayscale: false,
    threshold: null,
    shadowReduction: 80,
  });
  assert.ok(shaded[0] > 200, `Expected shadow reduction to lift 140 > 200, got ${shaded[0]}`);
});

test('S2 recipe edits invalidate current OCR to stale and batchApply only updates selected pages', () => {
  let session = model.createEmptyScanSession('S2 Test', 's2-test-id');
  const asset = {
    id: 'asset-1',
    fileName: 'page.png',
    mime: 'image/png',
    byteLength: 5000,
    sha256: 'c'.repeat(64),
    pixelWidth: 1000,
    pixelHeight: 1500,
    dpi: { x: null, y: null, provenance: 'unknown' },
    importedAt: 1000,
  };
  session = model.appendPagesToSession(session, asset, [
    { id: 'p1', sourcePageIndex: 0, originalGeometry: { widthPx: 1000, heightPx: 1500 } },
    { id: 'p2', sourcePageIndex: 0, originalGeometry: { widthPx: 1000, heightPx: 1500 } },
  ]).session;
  session.pages.p1.ocrStatus = 'current';
  session.pages.p2.ocrStatus = 'current';

  // Edit p1 only
  session = model.applyEditRecipeToPage(session, 'p1', { deskewDeg: -2.5, tonal: model.TONAL_PRESETS.document });
  assert.equal(session.pages.p1.ocrStatus, 'stale');
  assert.equal(session.pages.p2.ocrStatus, 'current');
  assert.equal(session.pages.p1.editRecipe.deskewDeg, -2.5);

  // Batch apply tonal to p2 only -> atomic single revision increment, source hash untouched
  const revBefore = session.revision;
  session = model.batchApplyEditRecipe(session, ['p2'], { tonal: model.TONAL_PRESETS.bw });
  assert.equal(session.revision, revBefore + 1);
  assert.equal(session.pages.p2.ocrStatus, 'stale');
  assert.equal(session.pages.p2.editRecipe.tonal.threshold, 155);
  assert.equal(session.assets['asset-1'].sha256, 'c'.repeat(64));

  // Invalid crop throws cleanly
  assert.throws(() => model.applyEditRecipeToPage(session, 'p1', {
    crop: { mode: 'quad', corners: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }] },
  }));
});
