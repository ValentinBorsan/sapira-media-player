import test from 'node:test';
import assert from 'node:assert/strict';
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
const designModel = loadTsModule('src/desk/design/designModel.ts');
const qrMatrix = loadTsModule('src/desk/design/qrMatrix.ts');
const designExport = loadTsModule('src/desk/design/designExport.ts', {
  '../print/printModel': printModel,
  './designModel': designModel,
  './qrMatrix': qrMatrix,
});

test('Design Studio presets cover business cards, flyers, posters, cards and digital formats', () => {
  const cats = new Set(designModel.DESIGN_FORMAT_PRESETS.map((p) => p.category));
  for (const required of ['business-card', 'flyer', 'poster', 'card', 'digital']) {
    assert.ok(cats.has(required), `Missing category ${required}`);
  }
  const bc = designModel.createDesignProject('bc-eu', 'Card Test', 'editorial');
  assert.equal(bc.width, 85);
  assert.equal(bc.height, 55);
  assert.equal(bc.bleed, 3);
  assert.equal(bc.artboards.length, 2);
  assert.equal(bc.artboards[0].name, 'Față');
  assert.equal(bc.artboards[1].name, 'Verso');
  assert.ok(bc.artboards[0].layers.length >= 3);

  const blankPoster = designModel.createDesignProject('poster-a3', 'Afiș Concert', 'blank');
  assert.equal(blankPoster.width, 297);
  assert.equal(blankPoster.height, 420);
  assert.equal(blankPoster.artboards.length, 1);
  assert.equal(blankPoster.artboards[0].layers.length, 0);
});

test('Design Studio alignment, layer reorder, and .spdesign serialization roundtrip', () => {
  const proj = designModel.createDesignProject('flyer-a5', 'Promo Primăvară', 'blank');
  const t1 = designModel.createDefaultTextLayer(proj);
  const s1 = designModel.createDefaultShapeLayer(proj, 'circle');
  const aligned = designModel.alignLayerInArtboard(t1, proj, 'left');
  assert.equal(aligned.x, proj.safeMargin);

  const reordered = designModel.reorderArtboardLayer([t1, s1], t1.id, 1);
  assert.equal(reordered[0].id, s1.id);
  assert.equal(reordered[1].id, t1.id);

  proj.artboards[0].layers = reordered;
  const serialized = designModel.serializeDesignProject(proj);
  const parsed = designModel.parseDesignProject(serialized);
  assert.equal(parsed.id, proj.id);
  assert.equal(parsed.artboards[0].layers.length, 2);
  assert.throws(() => designModel.parseDesignProject('{"schemaVersion":99}'), /INVALID_SPDESIGN/);
});

test('Design Studio print-ready PDF writes exact Față/Verso pages, BleedBox, and TrimBox', async () => {
  const bc = designModel.createDesignProject('bc-eu', 'Carte Vizită Print', 'editorial');
  const pdfBytes = await designExport.buildDesignPdf(bc, null);
  const doc = await pdfLib.PDFDocument.load(pdfBytes);
  assert.equal(doc.getPageCount(), 2);

  const front = doc.getPage(0);
  const trimBox = front.getTrimBox();
  const expectedW = printModel.mmToPt(85);
  const expectedH = printModel.mmToPt(55);
  assert.ok(Math.abs(trimBox.width - expectedW) < 0.05, `TrimBox width ${trimBox.width} vs ${expectedW}`);
  assert.ok(Math.abs(trimBox.height - expectedH) < 0.05, `TrimBox height ${trimBox.height} vs ${expectedH}`);

  // MediaBox includes trim + 2*bleed (3mm each) + 2*crop-mark pad (6mm each) = 85 + 18 = 103 mm
  const expectedPageW = printModel.mmToPt(85 + 6 + 12);
  assert.ok(Math.abs(front.getWidth() - expectedPageW) < 0.1, `MediaBox width ${front.getWidth()} vs ${expectedPageW}`);
});

test('Design Studio Phase 2: local QR encoder produces valid finder patterns and scales version automatically', () => {
  const shortQr = qrMatrix.encodeQrMatrix('https://sapira.ro');
  assert.equal(shortQr.size, 21 + 4 * (shortQr.version - 1));
  assert.equal(shortQr.modules.length, shortQr.size * shortQr.size);
  // Top-left finder pattern corner (0,0) and center (3,3) must be dark, (1,1) must be light
  assert.equal(shortQr.modules[0], true);
  assert.equal(shortQr.modules[3 * shortQr.size + 3], true);
  assert.equal(shortQr.modules[1 * shortQr.size + 1], false);

  const longQr = qrMatrix.encodeQrMatrix('BEGIN:VCARD\nFN:Valentin Borsan\nTEL:+40700123456\nEMAIL:contact@sapira.ro\nURL:https://sapira.ro\nEND:VCARD');
  assert.ok(longQr.version > shortQr.version, 'Longer vCard should use a higher QR version');
});

test('Design Studio Phase 2: magnetic snap, 6 industry templates, and A4 10-up imposition PDF', async () => {
  const proj = designModel.createDesignProject('bc-eu', 'Business Card QR', 'business');
  assert.ok(proj.artboards[0].layers.some((l) => l.kind === 'qr'), 'Business template must include QR layer');

  // Verify all 6 starter templates build cleanly
  for (const tpl of designModel.DESIGN_STARTER_TEMPLATES) {
    const p = designModel.createDesignProject('flyer-a5', `Test ${tpl.id}`, tpl.id);
    assert.ok(p.artboards.length >= 1);
  }

  // Snap to artboard horizontal center (85 / 2 = 42.5 mm)
  const snap = designModel.computeDesignSnap(32.1, 10, 20, 10, proj, [], 1.5);
  assert.equal(snap.x, 32.5);
  assert.ok(snap.guides.some((g) => g.axis === 'x' && g.pos === 42.5));

  // A4 multi-up imposition for EU Business Card (85x55 mm -> 2 cols x 4 rows = 8 or 2x5 = 10)
  const layout = designModel.computeA4ImpositionLayout(proj);
  assert.ok(layout && layout.totalPerSheet >= 8, `Expected >=8 cards/sheet, got ${layout?.totalPerSheet}`);
  const imposed = await designExport.buildImposedA4Pdf(proj, null);
  const imposedDoc = await pdfLib.PDFDocument.load(imposed.bytes);
  assert.equal(imposedDoc.getPageCount(), 2); // Page 1 = Față grid, Page 2 = Verso grid
  const sheetPage = imposedDoc.getPage(0);
  assert.ok(Math.abs(sheetPage.getWidth() - printModel.mmToPt(210)) < 0.1);
  assert.ok(Math.abs(sheetPage.getHeight() - printModel.mmToPt(297)) < 0.1);

  // Oversized A3 poster cannot be multi-up imposed on A4
  const a3 = designModel.createDesignProject('poster-a3', 'Big Poster', 'event');
  assert.equal(designModel.computeA4ImpositionLayout(a3), null);
});

test('Design Studio Phase 3: Bifold/Trifold fold lines, Brand Kit, Vector Icons, Gradients, and Preflight', async () => {
  const trifold = designModel.createDesignProject('brochure-trifold-a4', 'Pliant Trifold', 'editorial');
  assert.deepEqual(trifold.foldLines, [99, 198]);

  // Apply custom Brand Kit
  const kit = { ...designModel.DEFAULT_BRAND_KIT, primaryColor: '#112233', secondaryColor: '#224466', accentColor: '#DDAA55' };
  const brandedAb = designModel.applyBrandKitToArtboard(trifold.artboards[0], kit);
  const firstShape = brandedAb.layers.find((l) => l.kind === 'shape');
  assert.equal(firstShape.fill, '#112233');

  // Add vector icon + low-contrast QR + out-of-safe text + low-DPI image to verify Preflight
  const icon = designModel.createDefaultIconLayer(trifold, 'phone', '#112233');
  const lowContrastQr = { ...designModel.createDefaultQrLayer(trifold, 'https://test.ro'), fgColor: '#CCCCCC', bgColor: '#FFFFFF', x: 1, y: 1 };
  const lowDpiImg = designModel.createImageLayer(trifold, 'data:image/png;base64,QQ==', 'small.png', 100, 100);
  lowDpiImg.width = 80;
  lowDpiImg.height = 80;
  trifold.artboards[0] = {
    ...brandedAb,
    backgroundGradient: { from: '#112233', to: '#224466', angleDeg: 135 },
    layers: [...brandedAb.layers, icon, lowContrastQr, lowDpiImg],
  };

  const findings = designModel.runDesignPreflight(trifold);
  const codes = new Set(findings.map((f) => f.code));
  assert.ok(codes.has('QR_LOW_CONTRAST'), 'Preflight must flag low contrast QR');
  assert.ok(codes.has('QR_OUTSIDE_SAFE'), 'Preflight must flag QR outside safe margin');
  assert.ok(codes.has('LOW_IMAGE_DPI'), 'Preflight must flag low DPI image');

  // Export PDF with gradient background & vector icon cleanly
  const pdfBytes = await designExport.buildDesignPdf(trifold, null);
  const doc = await pdfLib.PDFDocument.load(pdfBytes);
  assert.equal(doc.getPageCount(), 2);
});
