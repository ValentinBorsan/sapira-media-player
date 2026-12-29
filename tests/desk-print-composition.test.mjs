import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
const compModel = loadTsModule('src/desk/print/compositionModel.ts', {
  './printModel': printModel,
  './photoPrintModel': photoModel,
});

const {
  BUILTIN_COMPOSITION_PRESETS,
  alignPlacements,
  buildCompositionPdf,
  buildCustomPresetFromPage,
  buildMultiUpPages,
  createEmptyCompositionJob,
  distributePlacements,
  evaluateCompositionPreflight,
  instantiatePresetPage,
  snapPlacementPosition,
} = compModel;

const SAMPLE_PNG_1X1 = Uint8Array.from(
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64'),
);

test('Print Studio 1.3: snap, align (skipping locked), and distribute (>=3 unlocked, overflow guard)', () => {
  const margins = { top: 15, right: 15, bottom: 15, left: 15 };
  // Snap left edge to margin 15mm within 2mm threshold
  const snapped = snapPlacementPosition(16.2, 14.1, 60, 40, 210, 297, margins, [], 2);
  assert.equal(snapped.xMm, 15);
  assert.equal(snapped.yMm, 15);
  assert.equal(snapped.guideXMm, 15);

  const pls = [
    { id: 'a', kind: 'rect', xMm: 10, yMm: 20, wMm: 30, hMm: 20, rotationDeg: 0, fitMode: 'fit', visible: true, locked: false },
    { id: 'b', kind: 'rect', xMm: 60, yMm: 20, wMm: 30, hMm: 20, rotationDeg: 0, fitMode: 'fit', visible: true, locked: false },
    { id: 'c', kind: 'rect', xMm: 150, yMm: 20, wMm: 30, hMm: 20, rotationDeg: 0, fitMode: 'fit', visible: true, locked: false },
    { id: 'd', kind: 'rect', xMm: 95, yMm: 80, wMm: 30, hMm: 20, rotationDeg: 0, fitMode: 'fit', visible: true, locked: true },
  ];

  // Align left to margins: 'a' moves to 15, locked 'd' stays untouched at 95
  const aligned = alignPlacements(pls, ['a', 'd'], 'left', 'margins', 210, 297, margins);
  assert.equal(aligned[0].xMm, 15);
  assert.equal(aligned[3].xMm, 95);

  // Distribute a, b, c horizontally: total span = 180 - 10 = 170, sumW = 90, gap = 40 -> b moves to 10 + 30 + 40 = 80
  const dist = distributePlacements(pls, ['a', 'b', 'c'], 'horizontal');
  assert.equal(dist.ok, true);
  assert.equal(dist.placements[0].xMm, 10);
  assert.equal(dist.placements[1].xMm, 80);
  assert.equal(dist.placements[2].xMm, 150);
});

test('Print Studio 1.3: Multi-Up 0/1/4/5/17 on 2x2 & 4x4, built-in presets, and sanitized custom presets', () => {
  const margins = { top: 12, right: 12, bottom: 12, left: 12 };
  assert.equal(buildMultiUpPages([], 'a4', 'portrait', margins, 5, 5, 2, 2).ok, false);

  const items17 = Array.from({ length: 17 }, (_, i) => ({ kind: 'image', assetId: `img-${i + 1}` }));
  const res17 = buildMultiUpPages(items17, 'a4', 'portrait', margins, 4, 4, 4, 4);
  assert.equal(res17.ok, true);
  assert.equal(res17.pages.length, 2);
  assert.equal(res17.pages[0].placements.length, 16);
  assert.equal(res17.pages[1].placements.length, 1);

  const res5 = buildMultiUpPages(items17.slice(0, 5), 'a4', 'portrait', margins, 5, 5, 2, 2);
  assert.equal(res5.pages.length, 2);
  assert.equal(res5.pages[0].placements.length, 4);
  assert.equal(res5.pages[1].placements.length, 1);

  // Built-in Editorial preset + custom preset strips private text and asset references
  const editorial = BUILTIN_COMPOSITION_PRESETS.find((p) => p.id === 'builtin-editorial');
  const job = createEmptyCompositionJob('a4', 'portrait');
  const page = instantiatePresetPage(editorial, ['secret-asset-id'], 1);
  page.placements.find((p) => p.kind === 'text').text = 'Private Client Confidential Name';
  const custom = buildCustomPresetFromPage(job, page, 'My Layout');
  assert.equal(custom.version, 1);
  assert.equal(JSON.stringify(custom).includes('secret-asset-id'), false);
  assert.equal(JSON.stringify(custom).includes('Private Client'), false);
});

test('Print Studio 1.3: Preflight + real PDF export with 3 images, vector PDF page, Unicode text, rect & hidden item', async () => {
  // Create a real 1-page vector PDF source to embed via embedPage
  const srcPdfDoc = await pdfLib.PDFDocument.create();
  const stdFont = await srcPdfDoc.embedFont(pdfLib.StandardFonts.Helvetica);
  const sp = srcPdfDoc.addPage([printModel.mmToPt(148), printModel.mmToPt(210)]);
  sp.drawText('Vector PDF Source Page', { x: 24, y: 520, size: 14, font: stdFont });
  const srcPdfBytes = new Uint8Array(await srcPdfDoc.save());
  const srcPdfHash = crypto.createHash('sha256').update(srcPdfBytes).digest('hex');

  const photoAsset = {
    id: 'img-1',
    displayName: 'Test.png',
    mime: 'image/png',
    byteLength: SAMPLE_PNG_1X1.byteLength,
    sha256: crypto.createHash('sha256').update(SAMPLE_PNG_1X1).digest('hex'),
    rawWidthPx: 3000,
    rawHeightPx: 2000,
    exifOrientation: 1,
    widthPx: 3000,
    heightPx: 2000,
    included: true,
    addedAt: 1700000000000,
  };
  const pdfSrc = {
    id: 'pdf-1',
    displayName: 'vector-doc.pdf',
    byteLength: srcPdfBytes.byteLength,
    sha256: srcPdfHash,
    pageCount: 1,
    pageSizesMm: [{ widthMm: 148, heightMm: 210 }],
  };

  const job = createEmptyCompositionJob('a4', 'portrait');
  job.pages[0].placements = [
    { id: 'pl-rect', kind: 'rect', xMm: 15, yMm: 15, wMm: 180, hMm: 20, rotationDeg: 0, fitMode: 'fit', visible: true, locked: false, fillColor: '#f3f1ea', strokeColor: '#c8c4b8', strokeWidthPt: 0.75 },
    { id: 'pl-img1', kind: 'image', assetId: 'img-1', xMm: 15, yMm: 40, wMm: 85, hMm: 60, rotationDeg: 0, fitMode: 'fit', visible: true, locked: false },
    { id: 'pl-img2', kind: 'image', assetId: 'img-1', xMm: 110, yMm: 40, wMm: 85, hMm: 60, rotationDeg: 90, fitMode: 'fill', visible: true, locked: false },
    { id: 'pl-img3', kind: 'image', assetId: 'img-1', xMm: 15, yMm: 110, wMm: 85, hMm: 60, rotationDeg: 0, fitMode: 'fit', visible: true, locked: false },
    { id: 'pl-pdf', kind: 'pdfPage', assetId: 'pdf-1', pdfPageIndex: 0, xMm: 110, yMm: 110, wMm: 85, hMm: 120, rotationDeg: 0, fitMode: 'fit', visible: true, locked: false },
    { id: 'pl-text', kind: 'text', xMm: 20, yMm: 18, wMm: 170, hMm: 16, rotationDeg: 0, fitMode: 'fit', visible: true, locked: false, text: 'Compoziție Editorială — Țară & Știință', fontSizePt: 14, color: '#24282b', align: 'center' },
    { id: 'pl-hidden', kind: 'image', assetId: 'missing-ignored-because-hidden', xMm: 10, yMm: 10, wMm: 30, hMm: 30, rotationDeg: 0, fitMode: 'fit', visible: false, locked: false },
  ];

  const pf = evaluateCompositionPreflight(job, [photoAsset], [pdfSrc], []);
  assert.equal(pf.canDispatch, true);
  assert.equal(pf.blockers.length, 0);

  const fontPath = path.resolve('public/fonts/pdf/NotoSans-Regular.ttf');
  const fontBytes = fs.existsSync(fontPath) ? new Uint8Array(fs.readFileSync(fontPath)) : null;

  const out = await buildCompositionPdf(
    job,
    async () => ({ bytes: SAMPLE_PNG_1X1, mime: 'image/png' }),
    (id) => (id === 'pdf-1' ? srcPdfBytes : undefined),
    fontBytes,
  );
  assert.equal(out.pageCount, 1);

  // Independently verify MediaBox within 0.1 mm tolerance and unchanged source PDF hash
  const parsed = await pdfLib.PDFDocument.load(out.bytes);
  assert.equal(parsed.getPageCount(), 1);
  assert.ok(Math.abs(printModel.ptToMm(parsed.getPage(0).getWidth()) - 210) < 0.1);
  assert.ok(Math.abs(printModel.ptToMm(parsed.getPage(0).getHeight()) - 297) < 0.1);
  assert.equal(crypto.createHash('sha256').update(srcPdfBytes).digest('hex'), srcPdfHash);
});
