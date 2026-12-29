import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import ts from 'typescript';
import * as pdfLib from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

function loadTsModule(relPath, extraDeps = {}) {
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
  const localRequire = (spec) => {
    if (spec === 'pdf-lib') return pdfLib;
    if (spec === '@pdf-lib/fontkit') return { __esModule: true, default: fontkit };
    if (extraDeps[spec]) return extraDeps[spec];
    return {};
  };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, localRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const printModel = loadTsModule('src/desk/print/printModel.ts');
const photoModel = loadTsModule('src/desk/print/photoPrintModel.ts', { './printModel': printModel });

const {
  DEFAULT_CONTACT_SHEET_SETTINGS,
  DEFAULT_PHOTO_PRINT_SETTINGS,
  buildContactSheetPdf,
  buildContactSheetPlan,
  buildPhotoPrintPdf,
  buildPhotoPrintPlan,
  computeEffectivePhotoPpi,
  effectivePixelsForPlacement,
  normalizeDimensionsByExif,
} = photoModel;

// Valid 1x1 RGB PNG bytes
const SAMPLE_PNG_1X1 = Uint8Array.from(
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64'),
);

function makePhotoAsset(id, name, widthPx = 6000, heightPx = 4000, included = true) {
  return {
    id,
    displayName: name,
    mime: 'image/png',
    byteLength: SAMPLE_PNG_1X1.byteLength,
    sha256: crypto.createHash('sha256').update(SAMPLE_PNG_1X1).digest('hex'),
    rawWidthPx: widthPx,
    rawHeightPx: heightPx,
    exifOrientation: 1,
    widthPx,
    heightPx,
    included,
    addedAt: 1700000000000,
  };
}

test('Print Studio 1.2: exact effective PPI fixtures (254 PPI, 508 PPI center-crop), EXIF 1/6/8 & rotation', () => {
  // Brief fixture 1: 6000x4000 px on 600x400 mm = 254.0 PPI
  const ppi254 = computeEffectivePhotoPpi(6000, 4000, 600, 400, 'fit');
  assert.equal(ppi254.minPpi, 254);
  assert.equal(ppi254.tier, 'medium');
  assert.equal(ppi254.isCropped, false);

  // Brief fixture 2: 6000x4000 center-cropped (Fill) on 200x200 mm -> 4000x4000 px = 508.0 PPI
  const ppi508 = computeEffectivePhotoPpi(6000, 4000, 200, 200, 'fill');
  assert.equal(ppi508.cropPxW, 4000);
  assert.equal(ppi508.cropPxH, 4000);
  assert.equal(ppi508.minPpi, 508);
  assert.equal(ppi508.tier, 'high');
  assert.equal(ppi508.isCropped, true);

  // Invalid dimensions never invent PPI
  const unknownPpi = computeEffectivePhotoPpi(0, 4000, 200, 200, 'fit');
  assert.equal(unknownPpi.minPpi, null);
  assert.equal(unknownPpi.tier, 'unknown');

  // EXIF 1 vs 6 vs 8 normalization + placement rotation without double-rotate
  assert.deepEqual(normalizeDimensionsByExif(4000, 3000, 1), { widthPx: 4000, heightPx: 3000 });
  assert.deepEqual(normalizeDimensionsByExif(4000, 3000, 6), { widthPx: 3000, heightPx: 4000 });
  assert.deepEqual(normalizeDimensionsByExif(4000, 3000, 8), { widthPx: 3000, heightPx: 4000 });
  assert.deepEqual(effectivePixelsForPlacement(3000, 4000, 90), { pxW: 4000, pxH: 3000 });
});

test('Print Studio 1.2: Photo Print 180x120 mm on A4 portrait, passepartout margins & real PDF export', async () => {
  const asset = makePhotoAsset('ph-1', 'Peisaj_Munte.png', 3600, 2400);
  const origHash = asset.sha256;

  // Size mode: 180x120 mm centered on A4 portrait (210x297 mm)
  const planFit = buildPhotoPrintPlan(
    [asset],
    asset.id,
    { ...DEFAULT_PHOTO_PRINT_SETTINGS, paperId: 'a4', orientation: 'portrait', presetId: '180x120', fitMode: 'fit', copies: 2 },
    [],
  );
  assert.equal(planFit.canDispatch, true);
  assert.equal(planFit.pageCount, 1);
  assert.equal(planFit.totalContentPages, 2);
  assert.equal(planFit.placements[0].frameWMm, 180);
  assert.equal(planFit.placements[0].frameHMm, 120);
  assert.equal(planFit.placements[0].frameXMm, 15);
  assert.equal(planFit.placements[0].ppi.minPpi, 508);

  // Passepartout margins mode: 20 mm margins on A4 -> 170x257 mm derived frame
  const planMargins = buildPhotoPrintPlan(
    [asset],
    asset.id,
    { ...DEFAULT_PHOTO_PRINT_SETTINGS, paperId: 'a4', orientation: 'portrait', frameMode: 'margins', marginMm: 20 },
    [],
  );
  assert.equal(planMargins.placements[0].frameWMm, 170);
  assert.equal(planMargins.placements[0].frameHMm, 257);

  // Export real PDF and inspect with pdf-lib
  const pdf = await buildPhotoPrintPdf(planFit, async () => ({ bytes: SAMPLE_PNG_1X1, mime: 'image/png' }));
  assert.equal(pdf.pageCount, 1);
  const parsed = await pdfLib.PDFDocument.load(pdf.bytes);
  assert.equal(parsed.getPageCount(), 1);
  assert.ok(Math.abs(parsed.getPage(0).getWidth() - printModel.mmToPt(210)) < 0.5);
  assert.ok(Math.abs(parsed.getPage(0).getHeight() - printModel.mmToPt(297)) < 0.5);
  assert.equal(crypto.createHash('sha256').update(SAMPLE_PNG_1X1).digest('hex'), origHash);
});

test('Print Studio 1.2: Contact Sheet 2x3 pagination (0/1/6/7/13 -> 6+6+1), captions, cell validation & real PDF', async () => {
  const settings = {
    ...DEFAULT_CONTACT_SHEET_SETTINGS,
    paperId: 'a4',
    orientation: 'portrait',
    rows: 3,
    cols: 2,
    marginMm: 12,
    gapXMm: 5,
    gapYMm: 5,
    showFileName: true,
    showNumber: true,
  };

  // N = 0 invalidates dispatch
  assert.equal(buildContactSheetPlan([], settings, []).canDispatch, false);

  // Pagination counts for 1, 6, 7, 13
  for (const [n, expectedSheets] of [[1, 1], [6, 1], [7, 2], [13, 3]]) {
    const list = Array.from({ length: n }, (_, i) => makePhotoAsset(`p-${i + 1}`, `Țară_Foto_${i + 1}.png`, 2400, 1600));
    const plan = buildContactSheetPlan(list, settings, []);
    assert.equal(plan.canDispatch, true);
    assert.equal(plan.totalSheets, expectedSheets);
  }

  // Exact 13-image fixture: 3 pages (6 + 6 + 1), row-major global numbering 1..13
  const assets13 = Array.from({ length: 13 }, (_, i) => makePhotoAsset(`p-${i + 1}`, `Școală_${i + 1}.png`, 2400, 1600));
  const plan13 = buildContactSheetPlan(assets13, settings, []);
  assert.equal(plan13.pages[0].cells.length, 6);
  assert.equal(plan13.pages[1].cells.length, 6);
  assert.equal(plan13.pages[2].cells.length, 1);
  assert.equal(plan13.pages[2].cells[0].globalIndex, 13);
  assert.equal(plan13.pages[2].cells[0].captionText, '13. Școală_13.png');

  // Impossible margins/grid triggers CELL_TOO_SMALL
  const badPlan = buildContactSheetPlan(assets13, { ...settings, rows: 8, cols: 8, marginMm: 95 }, []);
  assert.equal(badPlan.canDispatch, false);
  assert.ok(badPlan.errors.includes('CELL_TOO_SMALL'));

  // Build real 3-page Contact Sheet PDF with bundled NotoSans-Regular.ttf for Romanian diacritics
  const fontPath = path.resolve('public/fonts/pdf/NotoSans-Regular.ttf');
  const fontBytes = fs.existsSync(fontPath) ? new Uint8Array(fs.readFileSync(fontPath)) : null;
  const csPdf = await buildContactSheetPdf(
    plan13,
    settings,
    async () => ({ bytes: SAMPLE_PNG_1X1, mime: 'image/png' }),
    fontBytes,
  );
  assert.equal(csPdf.pageCount, 3);
  const parsedCs = await pdfLib.PDFDocument.load(csPdf.bytes);
  assert.equal(parsedCs.getPageCount(), 3);
  assert.ok(Math.abs(parsedCs.getPage(0).getWidth() - printModel.mmToPt(210)) < 0.5);

  // 100-image Contact Sheet planner performance check
  const assets100 = Array.from({ length: 100 }, (_, i) => makePhotoAsset(`b-${i}`, `img_${i}.png`, 3000, 2000));
  const t0 = performance.now();
  const plan100 = buildContactSheetPlan(assets100, { ...settings, rows: 5, cols: 4 }, []);
  const elapsedMs = performance.now() - t0;
  assert.equal(plan100.totalSheets, 5);
  assert.ok(elapsedMs < 100, `100-photo contact sheet planning took ${elapsedMs.toFixed(2)}ms`);
});
