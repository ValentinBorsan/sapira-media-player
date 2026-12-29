import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import * as pdfLib from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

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
    if (spec === 'pdf-lib') return pdfLib;
    if (spec === '@pdf-lib/fontkit') return { __esModule: true, default: fontkit };
    return {};
  };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, localRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const toolsEngine = loadTsModule('src/desk/tools/toolsEngine.ts');

test('Tools Hub: PDF Watermark & Page Numbers preserves page count and handles Romanian diacritics safely', async () => {
  const srcDoc = await pdfLib.PDFDocument.create();
  srcDoc.addPage([595.28, 841.89]);
  srcDoc.addPage([595.28, 841.89]);
  const srcBytes = await srcDoc.save();

  const watermarked = await toolsEngine.applyPdfWatermarkAndNumbers(
    srcBytes,
    {
      text: 'CONFIDENȚIAL',
      opacity: 0.25,
      fontSizePt: 48,
      angleDeg: 45,
      colorHex: '#64748B',
      addPageNumbers: true,
      pageNumberPosition: 'bottom-right',
      pageNumberFormat: 'n-of-total',
    },
    null,
  );
  const outDoc = await pdfLib.PDFDocument.load(watermarked);
  assert.equal(outDoc.getPageCount(), 2);
  assert.ok(watermarked.byteLength > srcBytes.byteLength);
});

test('Tools Hub: PDF Metadata Inspector & Scrubber clears all identifying metadata fields', async () => {
  const srcDoc = await pdfLib.PDFDocument.create();
  srcDoc.setTitle('Contract Secret');
  srcDoc.setAuthor('Ion Popescu');
  srcDoc.setSubject('Confidențial');
  srcDoc.setCreator('Word');
  srcDoc.setProducer('PDF Engine');
  srcDoc.addPage([595.28, 841.89]);
  const srcBytes = await srcDoc.save();

  const before = await toolsEngine.inspectPdfMetadata(srcBytes);
  assert.equal(before.title, 'Contract Secret');
  assert.equal(before.author, 'Ion Popescu');
  assert.equal(before.pageCount, 1);
  assert.ok(Math.abs(before.firstPageMm.width - 210) < 0.2);

  const scrubbed = await toolsEngine.scrubPdfMetadata(srcBytes);
  const after = await toolsEngine.inspectPdfMetadata(scrubbed);
  assert.equal(after.title, '');
  assert.equal(after.author, '');
  assert.equal(after.subject, '');
  assert.equal(after.creator, '');
});

test('Tools Hub: SHA-256 integrity verifier matches identical bytes and detects single-byte changes', async () => {
  const a = new Uint8Array([1, 2, 3, 4, 5]);
  const b = new Uint8Array([1, 2, 3, 4, 5]);
  const c = new Uint8Array([1, 2, 3, 4, 6]);
  const ha = await toolsEngine.computeBytesSha256(a);
  const hb = await toolsEngine.computeBytesSha256(b);
  const hc = await toolsEngine.computeBytesSha256(c);
  assert.equal(ha.length, 64);
  assert.equal(ha, hb);
  assert.notEqual(ha, hc);
});

const docDiff = loadTsModule('src/utils/docDiff.ts');

test('Tools Hub: Document diff report formats TXT and escapes HTML safely', () => {
  const diff = docDiff.computeLineDiff(['Clauza 1', '<script>alert(1)</script>'], ['Clauza 1', 'Clauza 2 actualizată']);
  const txt = docDiff.formatDiffReportText('v1.pdf', 'v2.pdf', diff);
  assert.ok(txt.includes('v1.pdf'));
  assert.ok(txt.includes('v2.pdf'));
  assert.ok(txt.includes('- [   2] <script>alert(1)</script>'));
  assert.ok(txt.includes('+ [   2] Clauza 2 actualizată'));

  const html = docDiff.formatDiffReportHtml('v1.pdf', 'v2.pdf', diff);
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});
