import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = { exports: {} };
  const customRequire = (spec) => {
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const target = path.resolve(path.dirname(fullPath), spec);
      const tsPath = target.endsWith('.ts') ? target : `${target}.ts`;
      if (fs.existsSync(tsPath)) return loadTsModule(path.relative(ROOT, tsPath));
    }
    return require(spec);
  };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement: () => ({
      innerHTML: '',
      content: { querySelectorAll: () => [] },
      style: { cssText: '', length: 0, item: () => '', getPropertyValue: () => '' },
    }),
  };
}

const coloringModel = loadTsModule('src/desk/books/coloringModel.ts');
const workshop = loadTsModule('src/desk/books/coloringWorkshop.ts');
const booksStore = loadTsModule('src/desk/books/booksStore.ts');

test('5.2 threshold + whiteClean + despeckle produces crisp white paper and removes isolated 1px dust', () => {
  const w = 5;
  const h = 5;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Fill with yellowed off-white paper rgb(225, 220, 210)
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 225;
    rgba[i * 4 + 1] = 220;
    rgba[i * 4 + 2] = 210;
    rgba[i * 4 + 3] = 255;
  }
  // Place an isolated 1px dark dust speck at (2, 2)
  const mid = (2 * w + 2) * 4;
  rgba[mid] = 20; rgba[mid + 1] = 20; rgba[mid + 2] = 20;
  // Place a connected 2px ink stroke at (0, 0) and (1, 0)
  rgba[0] = 60; rgba[1] = 60; rgba[2] = 60;
  rgba[4] = 60; rgba[5] = 60; rgba[6] = 60;

  workshop.applyColoringWorkshopPixels(rgba, w, h, {
    ...coloringModel.DEFAULT_COLORING_RECIPE,
    lineArtMode: 'threshold',
    threshold: 185,
    whiteClean: 45,
    inkBoost: 30,
    despeckle: true,
  });

  // Isolated dust speck at (2, 2) must be cleaned to pure white (255)
  assert.equal(rgba[mid], 255);
  // Connected ink stroke at (0, 0) remains crisp black (0)
  assert.equal(rgba[0], 0);
  // Background paper at (4, 4) is pure white (255)
  assert.equal(rgba[(4 * w + 4) * 4], 255);
});

test('5.2 Sobel outline extraction traces dark square border and transparentWhite sets background alpha to 0', () => {
  const w = 9;
  const h = 9;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // White background with a solid dark 5x5 square in center (x=2..6, y=2..6)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const inside = x >= 2 && x <= 6 && y >= 2 && y <= 6;
      const v = inside ? 30 : 250;
      rgba[o] = v; rgba[o + 1] = v; rgba[o + 2] = v; rgba[o + 3] = 255;
    }
  }

  workshop.applyColoringWorkshopPixels(rgba, w, h, {
    ...coloringModel.DEFAULT_COLORING_RECIPE,
    lineArtMode: 'outline',
    threshold: 180,
    transparentWhite: true,
  });

  // Exterior corner (0, 0) is white & transparent (alpha=0)
  assert.equal(rgba[0], 255);
  assert.equal(rgba[3], 0);
  // Square interior center (4, 4) is hollow white & transparent (ready to color!)
  const center = (4 * w + 4) * 4;
  assert.equal(rgba[center], 255);
  assert.equal(rgba[center + 3], 0);
  // Square edge at (2, 4) is crisp opaque black outline!
  const edge = (4 * w + 2) * 4;
  assert.equal(rgba[edge], 0);
  assert.equal(rgba[edge + 3], 255);
});

test('5.2 editRecipe persists cleanly in .spb roundtrip without mutating immutable original asset hashes', () => {
  const project = booksStore.makeBookProject({
    projectKind: 'coloring',
    title: 'Atelier 5.2 QA',
    subtitle: '',
    author: 'QA',
    genre: 'free',
    language: 'Română',
  });
  const asset = {
    id: 'col-asset-abc123',
    sha256: 'a'.repeat(64),
    mime: 'image/png',
    byteLength: 512,
    rawWidthPx: 1000,
    rawHeightPx: 1400,
    widthPx: 1000,
    heightPx: 1400,
    hasAlpha: false,
    colorModel: 'RGB',
    declaredDpiX: 300,
    declaredDpiY: 300,
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    importedAt: Date.now(),
  };
  let data = coloringModel.addColoringMaterial(project.coloringStudio, asset, { originalFileName: 'p1.png' }).data;
  const matId = data.materials[0].id;

  const recipe = {
    ...coloringModel.DEFAULT_COLORING_RECIPE,
    ...coloringModel.COLORING_WORKSHOP_PRESETS['clean-lineart'],
    rotateDeg: 90,
    crop: { x: 0.05, y: 0.05, width: 0.9, height: 0.9 },
  };
  data = coloringModel.applyColoringRecipeToMaterial(data, matId, recipe);
  assert.equal(data.materials[0].recipeRevision, 1);

  // Batch apply preserves per-material rotation & crop
  data = coloringModel.batchApplyColoringRecipe(data, [matId], coloringModel.COLORING_WORKSHOP_PRESETS['photo-to-outline']);
  assert.equal(data.materials[0].editRecipe.rotateDeg, 90);
  assert.equal(data.materials[0].editRecipe.lineArtMode, 'outline');
  assert.equal(data.assets[asset.id].sha256, 'a'.repeat(64));

  // Reject invalid crop
  assert.throws(
    () => coloringModel.applyColoringRecipeToMaterial(data, matId, { ...recipe, crop: { x: 0.9, y: 0.9, width: 0.5, height: 0.5 } }),
    /coloring-recipe-invalid-crop/,
  );

  // .spb roundtrip validation preserves editRecipe and recipeRevision
  const validated = booksStore.validateBookProject(JSON.parse(JSON.stringify({ ...project, coloringStudio: data })));
  assert.equal(validated.coloringStudio.materials[0].editRecipe.lineArtMode, 'outline');
  assert.equal(validated.coloringStudio.materials[0].editRecipe.rotateDeg, 90);
  assert.equal(validated.coloringStudio.materials[0].recipeRevision, 2);
});

test('5.2 PNG 300 DPI pHYs injection & physical grid calculation produce exact 300 DPI metadata and pixel dimensions', () => {
  // Valid 1x1 PNG without pHYs
  const rawPng = new Uint8Array(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
    'base64',
  ));
  const with300 = workshop.injectPngPhysDpi(rawPng, 300);
  const inspected = coloringModel.sniffAndInspectColoringBytes(with300);
  assert.equal(inspected.mime, 'image/png');
  assert.equal(inspected.declaredDpiX, 300);
  assert.equal(inspected.declaredDpiY, 300);

  // Verify A4 (210x297 mm, 15mm margins + 3mm extra gutter => useful 177x267 mm)
  const a4 = coloringModel.makeDefaultColoringDesign('a4', 'portrait');
  const lowPlan = workshop.computeTarget300DpiGrid(800, 1200, a4, 300);
  assert.equal(lowPlan.isNative300Dpi, false);
  assert.ok(lowPlan.targetWidthPx >= 2050 && lowPlan.targetWidthPx <= 2120);
  assert.ok(lowPlan.targetHeightPx >= 3100 && lowPlan.targetHeightPx <= 3200);

  const highPlan = workshop.computeTarget300DpiGrid(2600, 3600, a4, 300);
  assert.equal(highPlan.isNative300Dpi, true);
  assert.equal(highPlan.targetWidthPx, 2600);
  assert.equal(highPlan.targetHeightPx, 3600);
});
