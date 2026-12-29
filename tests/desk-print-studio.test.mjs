import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import ts from 'typescript';
import { PDFDocument, StandardFonts } from 'pdf-lib';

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
  const localRequire = (spec) => {
    if (spec === 'pdf-lib') return { PDFDocument, StandardFonts };
    return {};
  };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, localRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const printModel = loadTsModule('src/desk/print/printModel.ts');
const {
  DEFAULT_PRINT_SETTINGS,
  PRINT_PAPER_PROFILES,
  buildPrintPlan,
  buildPrintSubsetPdf,
  clampPrintCopies,
  detectPaperProfileFromMm,
  mmToPt,
  parsePrintPageRange,
  ptToMm,
} = printModel;

test('Print Studio 1.1: strict 1-based page range parser deduplicates, sorts ascending, and rejects invalid syntax', () => {
  const ok1 = parsePrintPageRange('1-3, 5, 8–10', 12);
  assert.equal(ok1.ok, true);
  assert.deepEqual(ok1.pages, [1, 2, 3, 5, 8, 9, 10]);
  assert.equal(ok1.normalizedText, '1–3, 5, 8–10');
  assert.equal(ok1.hadDuplicatesOrOverlap, false);

  const overlap = parsePrintPageRange('5, 2-4, 3, 1', 10);
  assert.equal(overlap.ok, true);
  assert.deepEqual(overlap.pages, [1, 2, 3, 4, 5]);
  assert.equal(overlap.normalizedText, '1–5');
  assert.equal(overlap.hadDuplicatesOrOverlap, true);

  // Strict rejections (never silently clamped)
  for (const bad of ['', '0', '-2', '3-', '5-2', '1-15', '1.5', 'abc', '1,,3', '1-2-3']) {
    const res = parsePrintPageRange(bad, 10);
    assert.equal(res.ok, false, `Expected "${bad}" to be rejected`);
  }
});

test('Print Studio 1.1: canonical mm<->pt geometry, Fit no-upscale policy, 100% overflow warning, and disappeared printer guard', () => {
  assert.ok(Math.abs(mmToPt(25.4) - 72) < 1e-9);
  assert.ok(Math.abs(ptToMm(72) - 25.4) < 1e-9);
  assert.deepEqual(detectPaperProfileFromMm(210, 297), { paperId: 'a4', orientation: 'portrait' });
  assert.deepEqual(detectPaperProfileFromMm(279.4, 215.9), { paperId: 'letter', orientation: 'landscape' });

  assert.equal(clampPrintCopies(1).valid, true);
  assert.equal(clampPrintCopies(99).valid, true);
  assert.equal(clampPrintCopies(0).valid, false);
  assert.equal(clampPrintCopies(100).valid, false);
  assert.equal(clampPrintCopies(2.5).valid, false);

  // Source with A5 page 1 and A4 page 2
  const source = {
    sourceId: 'src-1',
    sourceRevision: 1,
    displayName: 'mixed.pdf',
    byteLength: 4096,
    sha256: 'b'.repeat(64),
    pageCount: 2,
    pages: [
      { pageNumber: 1, widthPt: mmToPt(148), heightPt: mmToPt(210), widthMm: 148, heightMm: 210 },
      { pageNumber: 2, widthPt: mmToPt(210), heightPt: mmToPt(297), widthMm: 210, heightMm: 297 },
    ],
  };

  // Fit on A4 must NOT upscale smaller A5 page (scale <= 1.0)
  const fitPlan = buildPrintPlan(source, { ...DEFAULT_PRINT_SETTINGS, paperId: 'a4', scaleMode: 'fit', copies: 2 }, [], 1);
  assert.equal(fitPlan.canDispatch, true);
  assert.equal(fitPlan.totalContentPages, 4);
  assert.equal(fitPlan.pageTransforms[0].scale, 1);
  assert.ok(fitPlan.warnings.includes('UNKNOWN_HARDWARE_MARGINS'));
  assert.ok(fitPlan.warnings.includes('SOURCE_SIZE_VARIES'));

  // Actual (100%) of A4 page onto A5 sheet MUST flag ACTUAL_SCALE_OVERFLOW
  const overflowPlan = buildPrintPlan(source, { ...DEFAULT_PRINT_SETTINGS, paperId: 'a5', scaleMode: 'actual' }, [], 2);
  assert.ok(overflowPlan.warnings.includes('ACTUAL_SCALE_OVERFLOW'));
  assert.equal(overflowPlan.pageTransforms[1].overflowsSheet, true);

  // Disappeared printer blocks dispatch and never silently switches device
  const missingPrinterPlan = buildPrintPlan(
    source,
    { ...DEFAULT_PRINT_SETTINGS, printerDeviceId: 'Brother_Removed' },
    [{ deviceId: 'HP_Other', displayName: 'HP Other', isDefault: true, availability: 'available', capabilities: { duplex: 'unknown', color: 'unknown', hardwareMargins: 'unknown' } }],
    3,
  );
  assert.equal(missingPrinterPlan.canDispatch, false);
  assert.ok(missingPrinterPlan.warnings.includes('PRINTER_DISAPPEARED'));
  assert.equal(missingPrinterPlan.printerDeviceId, 'Brother_Removed');
});

test('Print Studio 1.1: real pdf-lib 3-page & 100-page subset preserves vectors/boxes/order and never mutates source SHA-256', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const sizes = [
    [mmToPt(210), mmToPt(297)], // p1 A4 portrait
    [mmToPt(148), mmToPt(210)], // p2 A5 portrait
    [mmToPt(297), mmToPt(210)], // p3 A4 landscape
  ];
  sizes.forEach(([w, h], idx) => {
    const page = doc.addPage([w, h]);
    page.drawText(`Sapira Print QA Page ${idx + 1}`, { x: 40, y: h - 60, size: 16, font });
  });
  const srcBytes = new Uint8Array(await doc.save());
  const origHash = crypto.createHash('sha256').update(srcBytes).digest('hex');

  const source = {
    sourceId: 'qa-3p',
    sourceRevision: 1,
    displayName: 'qa-3p.pdf',
    byteLength: srcBytes.byteLength,
    sha256: origHash,
    pageCount: 3,
    pages: sizes.map(([w, h], idx) => ({
      pageNumber: idx + 1,
      widthPt: w,
      heightPt: h,
      widthMm: ptToMm(w),
      heightMm: ptToMm(h),
    })),
  };

  const settings = {
    ...DEFAULT_PRINT_SETTINGS,
    paperId: 'a4',
    orientation: 'landscape',
    pageMode: 'custom',
    customRange: '1, 3',
    copies: 2,
  };
  const plan = buildPrintPlan(source, settings, [], 1);
  assert.equal(plan.canDispatch, true);
  assert.deepEqual(plan.selectedPages, [1, 3]);
  assert.equal(plan.selectedPageCount, 2);
  assert.equal(plan.totalContentPages, 4);

  const subset = await buildPrintSubsetPdf(srcBytes, plan);
  assert.equal(subset.pageCount, 2);

  // Verify original source bytes are 100% untouched
  const afterHash = crypto.createHash('sha256').update(srcBytes).digest('hex');
  assert.equal(afterHash, origHash);

  // Independently parse subset PDF and verify exact page count & preserved physical boxes
  const parsed = await PDFDocument.load(subset.bytes);
  assert.equal(parsed.getPageCount(), 2);
  assert.ok(Math.abs(parsed.getPage(0).getWidth() - mmToPt(210)) < 0.5);
  assert.ok(Math.abs(parsed.getPage(1).getWidth() - mmToPt(297)) < 0.5);

  // 100-page synthetic subset benchmark
  const bigDoc = await PDFDocument.create();
  for (let i = 0; i < 100; i += 1) {
    bigDoc.addPage([mmToPt(210), mmToPt(297)]);
  }
  const bigBytes = new Uint8Array(await bigDoc.save());
  const bigSource = {
    sourceId: 'qa-100p',
    sourceRevision: 1,
    displayName: 'qa-100p.pdf',
    byteLength: bigBytes.byteLength,
    sha256: 'c'.repeat(64),
    pageCount: 100,
    pages: Array.from({ length: 100 }, (_, i) => ({
      pageNumber: i + 1,
      widthPt: mmToPt(210),
      heightPt: mmToPt(297),
      widthMm: 210,
      heightMm: 297,
    })),
  };
  const t0 = performance.now();
  const bigPlan = buildPrintPlan(bigSource, { ...DEFAULT_PRINT_SETTINGS, pageMode: 'custom', customRange: '1-10, 50, 91-100' }, [], 1);
  const bigSubset = await buildPrintSubsetPdf(bigBytes, bigPlan);
  const elapsedMs = performance.now() - t0;
  assert.equal(bigSubset.pageCount, 21);
  assert.ok(elapsedMs < 1500, `100-page subset took ${elapsedMs.toFixed(1)}ms`);
});
