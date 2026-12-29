import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const compile = (relPath) =>
  ts.transpileModule(fs.readFileSync(new URL(relPath, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

const ocrExports = {};
new Function('exports', 'require', compile('../src/desk/scan/scanOcr.ts'))(ocrExports, () => ({}));
const ocr = ocrExports;

const modelExports = {};
new Function('exports', 'require', compile('../src/desk/scan/scanModel.ts'))(modelExports, () => ({}));
const model = modelExports;

test('S3 Romanian diacritics normalize cedilla to comma-below while preserving rawText', () => {
  assert.equal(ocr.normalizeRomanianDiacritics('Ţară, Ştiinţă, î, â; città, perché'), 'Țară, Știință, î, â; città, perché');
  const res = ocr.buildOcrResultFromRaw({
    engineVersion: 'tesseract.js 7.0.0',
    languages: ['ron', 'ita'],
    sourceRecipeRevision: 1,
    imageWidthPx: 1000,
    imageHeightPx: 1400,
    meanConfidence: 88,
    rawWords: [
      { text: 'Ţară', confidence: 72, bbox: { x0: 100, y0: 200, x1: 220, y1: 240 }, blockIndex: 0, lineIndex: 0 },
      { text: 'città', confidence: 94, bbox: { x0: 240, y0: 200, x1: 340, y1: 240 }, blockIndex: 0, lineIndex: 0 },
    ],
  });
  assert.equal(res.words[0].rawText, 'Ţară');
  assert.equal(res.words[0].text, 'Țară');
  assert.equal(res.words[1].text, 'città');
});

test('S3 coordinate mapping converts top-left raster bbox to viewport % and bottom-left PDF pt accurately', () => {
  const vp = ocr.ocrBoxToViewportPct({ x0: 100, y0: 200, x1: 300, y1: 250 }, 1000, 1000);
  assert.equal(vp.leftPct, 10);
  assert.equal(vp.topPct, 20);
  assert.equal(vp.widthPct, 20);
  assert.equal(vp.heightPct, 5);

  // Map 1000x2000 image onto 500x1000 pt PDF page
  const pdfRect = ocr.ocrBoxToPdfPt({ x0: 100, y0: 200, x1: 300, y1: 300 }, 1000, 2000, 500, 1000);
  assert.equal(pdfRect.xPt, 50);
  assert.equal(pdfRect.yPt, 850); // 1000 - (300 * 0.5)
  assert.equal(pdfRect.widthPt, 100);
  assert.equal(pdfRect.heightPt, 50);
});

test('S3 review queue, corrections, reading-order text assembly, and late-result revision guard work cleanly', () => {
  let session = model.createEmptyScanSession('S3 OCR QA', 's3-qa-id');
  const asset = {
    id: 'a1',
    fileName: 'doc.png',
    mime: 'image/png',
    byteLength: 2048,
    sha256: 'd'.repeat(64),
    pixelWidth: 1000,
    pixelHeight: 1400,
    dpi: { x: 300, y: 300, provenance: 'declared' },
    importedAt: 1000,
  };
  session = model.appendPagesToSession(session, asset, [
    { id: 'p1', sourcePageIndex: 0, originalGeometry: { widthPx: 1000, heightPx: 1400 } },
  ]).session;

  const res = ocr.buildOcrResultFromRaw({
    engineVersion: 'tesseract.js 7.0.0',
    languages: ['ron'],
    sourceRecipeRevision: 1,
    imageWidthPx: 1000,
    imageHeightPx: 1400,
    meanConfidence: 82,
    rawWords: [
      { text: 'Bună', confidence: 95, bbox: { x0: 50, y0: 50, x1: 140, y1: 80 }, blockIndex: 0, lineIndex: 0 },
      { text: 'ziua', confidence: 64, bbox: { x0: 150, y0: 50, x1: 230, y1: 80 }, blockIndex: 0, lineIndex: 0 },
      { text: 'lume', confidence: 75, bbox: { x0: 50, y0: 120, x1: 140, y1: 150 }, blockIndex: 1, lineIndex: 0 },
    ],
  });

  const queue = ocr.getLowConfidenceQueue(res, 82);
  assert.deepEqual(queue.map((w) => w.text), ['ziua', 'lume']);

  session = model.attachOcrResultToPage(session, 'p1', res);
  assert.equal(session.pages.p1.ocrStatus, 'current');

  session = model.updatePageOcrWord(session, 'p1', 'w-1', { text: 'ziua,', reviewState: 'corrected' });
  assert.equal(ocr.assembleOcrPlainText(session.pages.p1.ocrResult), 'Bună ziua,\n\nlume');

  // Rotate page -> marks OCR stale, and a late OCR result for revision 1 is ignored
  session = model.rotateScanPage(session, 'p1', 90);
  assert.equal(session.pages.p1.ocrStatus, 'stale');
  const afterLate = model.attachOcrResultToPage(session, 'p1', res);
  assert.equal(afterLate.pages.p1.ocrStatus, 'stale');
});

test('S3 bundled offline tessdata_fast models for ron, ita, and eng exist and are valid gzip archives', () => {
  for (const code of ['ron', 'ita', 'eng']) {
    const filePath = path.join(process.cwd(), 'public/ocr/tessdata', `${code}.traineddata.gz`);
    const bytes = fs.readFileSync(filePath);
    assert.ok(bytes.byteLength > 500_000, `${code}.traineddata.gz should be > 500KB`);
    assert.equal(bytes[0], 0x1f);
    assert.equal(bytes[1], 0x8b);
  }
});
