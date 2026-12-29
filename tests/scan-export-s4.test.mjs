import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function loadTsModule(relPath, mocks = {}) {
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
    if (mocks[spec]) return mocks[spec];
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const target = path.resolve(path.dirname(fullPath), spec);
      const tsPath = target.endsWith('.ts') ? target : `${target}.ts`;
      if (fs.existsSync(tsPath)) {
        return loadTsModule(path.relative(ROOT, tsPath), mocks);
      }
    }
    return require(spec);
  };
  // Execute in host realm so pdf-lib / Uint8Array / Array prototypes match
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const scanModel = loadTsModule('src/desk/scan/scanModel.ts');
const scanOcr = loadTsModule('src/desk/scan/scanOcr.ts');
const scanExport = loadTsModule('src/desk/scan/scanExport.ts');

// Valid 1x1 white PNG fixture
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
  'base64',
);

const NOTO_SANS_TTF = new Uint8Array(
  fs.readFileSync(path.join(ROOT, 'public/fonts/pdf/NotoSans-Regular.ttf')),
);

test('S4 preflight blocks unknown raster physical size without silent A4 conversion', () => {
  let session = scanModel.createEmptyScanSession('Unknown DPI Test');
  const asset = {
    id: 'asset-nodpi',
    fileName: 'photo.jpg',
    mime: 'image/jpeg',
    byteLength: 1024,
    sha256: 'a'.repeat(64),
    pixelWidth: 1600,
    pixelHeight: 2400,
    dpi: { x: null, y: null, provenance: 'unknown' },
    importedAt: Date.now(),
  };
  session = scanModel.appendPagesToSession(session, asset, [
    { sourcePageIndex: 0, originalGeometry: { widthPx: 1600, heightPx: 2400 } },
  ]).session;

  const strictPlan = scanExport.buildScanExportPlan(session, {
    mode: 'image-pdf',
    physicalSizePolicy: 'source-or-dpi',
    customDpi: 300,
    imageQuality: 'jpeg-high',
  });
  assert.equal(strictPlan.pages[0].widthPt, null);
  assert.equal(strictPlan.pages[0].sizeProvenance, 'unknown');
  const strictPf = scanExport.evaluateScanPreflight(session, strictPlan);
  assert.equal(strictPf.canExport, false);
  assert.ok(strictPf.blockers.some((b) => b.code === 'UNKNOWN_PHYSICAL_SIZE'));

  // Explicit custom DPI resolves exact pt dimensions (1600/300*72 = 384 pt, 2400/300*72 = 576 pt)
  const dpiPlan = scanExport.buildScanExportPlan(session, {
    mode: 'image-pdf',
    physicalSizePolicy: 'custom-dpi',
    customDpi: 300,
    imageQuality: 'jpeg-high',
  });
  assert.equal(dpiPlan.pages[0].widthPt, 384);
  assert.equal(dpiPlan.pages[0].heightPt, 576);
  assert.equal(dpiPlan.pages[0].sizeProvenance, 'user-dpi');
  const dpiPf = scanExport.evaluateScanPreflight(session, dpiPlan);
  assert.equal(dpiPf.canExport, true);
});

test('S4 Searchable PDF builds mixed-size pages with Romanian/Italian invisible 3 Tr text and passes independent postflight', async () => {
  let session = scanModel.createEmptyScanSession('Română & Italiano Scan');
  // Page 1: A5 PDF page rotated 90 deg -> landscape A5 (595.28 x 419.53 pt)
  const pdfAsset = {
    id: 'asset-pdf',
    fileName: 'doc.pdf',
    mime: 'application/pdf',
    byteLength: 2048,
    sha256: 'b'.repeat(64),
    pdfPageCount: 1,
    dpi: { x: null, y: null, provenance: 'unknown' },
    importedAt: Date.now(),
  };
  const r1 = scanModel.appendPagesToSession(session, pdfAsset, [
    { sourcePageIndex: 0, originalGeometry: { pdfBoxPt: { width: 419.53, height: 595.28 } } },
  ]);
  session = scanModel.rotateScanPage(r1.session, r1.addedPageIds[0], 90);

  // Page 2: 300 DPI raster (1200x1800 px = 288x432 pt) cropped to 50% width -> 144x432 pt
  const pngAsset = {
    id: 'asset-png',
    fileName: 'scan.png',
    mime: 'image/png',
    byteLength: TINY_PNG.byteLength,
    sha256: 'c'.repeat(64),
    pixelWidth: 1200,
    pixelHeight: 1800,
    dpi: { x: 300, y: 300, provenance: 'declared' },
    importedAt: Date.now(),
  };
  const r2 = scanModel.appendPagesToSession(session, pngAsset, [
    { sourcePageIndex: 0, originalGeometry: { widthPx: 1200, heightPx: 1800 } },
  ]);
  session = r2.session;
  const p2Id = r2.addedPageIds[0];
  session = scanModel.applyEditRecipeToPage(session, p2Id, {
    crop: { mode: 'rect', x: 0.25, y: 0, width: 0.5, height: 1 },
  });

  // Attach current OCR with Romanian & Italian diacritics to page 2
  const ocrResult = scanOcr.buildOcrResultFromRaw({
    engineVersion: 'tesseract.js 7.0.0',
    languages: ['ron', 'ita'],
    sourceRecipeRevision: session.pages[p2Id].recipeRevision,
    imageWidthPx: 600,
    imageHeightPx: 1800,
    meanConfidence: 91,
    rawWords: [
      { text: 'Ţară', confidence: 93, bbox: { x0: 40, y0: 100, x1: 160, y1: 140 }, blockIndex: 0, lineIndex: 0 },
      { text: 'Ştiinţă', confidence: 88, bbox: { x0: 170, y0: 100, x1: 310, y1: 140 }, blockIndex: 0, lineIndex: 0 },
      { text: 'città', confidence: 92, bbox: { x0: 40, y0: 160, x1: 140, y1: 200 }, blockIndex: 0, lineIndex: 1 },
      { text: 'perché', confidence: 90, bbox: { x0: 150, y0: 160, x1: 280, y1: 200 }, blockIndex: 0, lineIndex: 1 },
    ],
  });
  session = scanModel.attachOcrResultToPage(session, p2Id, ocrResult);

  const plan = scanExport.buildScanExportPlan(session, {
    mode: 'searchable-pdf',
    physicalSizePolicy: 'source-or-dpi',
    customDpi: 300,
    imageQuality: 'png-lossless',
    acknowledgeFlattenPdf: true,
  });
  const pf = scanExport.evaluateScanPreflight(session, plan);
  assert.equal(pf.canExport, true);
  assert.ok(pf.notRun.some((n) => n.code === 'NO_PDFA_CLAIM'));

  const renderedPages = plan.pages.map((p) => ({
    pageId: p.pageId,
    imageBytes: new Uint8Array(TINY_PNG),
    imageFormat: 'png',
    widthPx: 1,
    heightPx: 1,
  }));

  const { bytes, postflight } = await scanExport.buildScanPdf(session, plan, renderedPages, NOTO_SANS_TTF);
  assert.equal(postflight.ok, true, `Postflight errors: ${postflight.errors.join(', ')}`);
  assert.equal(postflight.pageCount, 2);
  assert.equal(postflight.hasEmbeddedFont, true);
  assert.equal(postflight.hasToUnicode, true);
  assert.equal(postflight.hasInvisibleTextMode, true);
  assert.ok(postflight.imageCount >= 2);
  assert.equal(postflight.sha256.length, 64);

  // Verify mixed page boxes preserved accurately
  assert.ok(Math.abs(postflight.pageBoxesPt[0].widthPt - 595.28) < 0.5);
  assert.ok(Math.abs(postflight.pageBoxesPt[0].heightPt - 419.53) < 0.5);
  assert.ok(Math.abs(postflight.pageBoxesPt[1].widthPt - 144) < 0.5);
  assert.ok(Math.abs(postflight.pageBoxesPt[1].heightPt - 432) < 0.5);
  assert.ok(bytes.byteLength > 2000);

  // Verify UTF-8 TXT export matches reviewed/normalized Unicode text
  const txtPlan = scanExport.buildScanExportPlan(session, {
    mode: 'txt-utf8',
    physicalSizePolicy: 'source-or-dpi',
    customDpi: 300,
    imageQuality: 'jpeg-high',
  });
  const { text } = scanExport.buildScanTxtUtf8(session, txtPlan);
  assert.ok(text.includes('Țară Știință'));
  assert.ok(text.includes('città perché'));
});

test('S4 preflight blocks stale OCR from exporting into Searchable PDF or TXT', () => {
  let session = scanModel.createEmptyScanSession('Stale OCR Guard');
  const pngAsset = {
    id: 'asset-s',
    fileName: 'p.png',
    mime: 'image/png',
    byteLength: TINY_PNG.byteLength,
    sha256: 'd'.repeat(64),
    pixelWidth: 800,
    pixelHeight: 1200,
    dpi: { x: 300, y: 300, provenance: 'declared' },
    importedAt: Date.now(),
  };
  const added = scanModel.appendPagesToSession(session, pngAsset, [
    { sourcePageIndex: 0, originalGeometry: { widthPx: 800, heightPx: 1200 } },
  ]);
  session = added.session;
  const pageId = added.addedPageIds[0];
  const ocrResult = scanOcr.buildOcrResultFromRaw({
    engineVersion: 'tesseract.js 7.0.0',
    languages: ['ron'],
    sourceRecipeRevision: session.pages[pageId].recipeRevision,
    imageWidthPx: 800,
    imageHeightPx: 1200,
    meanConfidence: 90,
    rawWords: [
      { text: 'Test', confidence: 90, bbox: { x0: 10, y0: 10, x1: 80, y1: 40 }, blockIndex: 0, lineIndex: 0 },
    ],
  });
  session = scanModel.attachOcrResultToPage(session, pageId, ocrResult);

  // Modify page after OCR -> ocrStatus becomes stale
  session = scanModel.applyEditRecipeToPage(session, pageId, { deskewDeg: 2.5 });
  assert.equal(session.pages[pageId].ocrStatus, 'stale');

  const plan = scanExport.buildScanExportPlan(session, {
    mode: 'searchable-pdf',
    physicalSizePolicy: 'source-or-dpi',
    customDpi: 300,
    imageQuality: 'jpeg-high',
  });
  const pf = scanExport.evaluateScanPreflight(session, plan);
  assert.equal(pf.canExport, false);
  assert.ok(pf.blockers.some((b) => b.code === 'STALE_OCR'));
});
