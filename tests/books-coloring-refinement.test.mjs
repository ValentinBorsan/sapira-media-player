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
const booksStore = loadTsModule('src/desk/books/booksStore.ts');
const coloringPdf = loadTsModule('src/desk/books/coloringPdfExport.ts');

const TINY_PNG = new Uint8Array(Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
  'base64',
));
const NOTO_SERIF_TTF = new Uint8Array(
  fs.readFileSync(path.join(ROOT, 'public/fonts/pdf/NotoSerif-Regular.ttf')),
);

function makeFixtureData(materialCount = 2) {
  const project = booksStore.makeBookProject({
    projectKind: 'coloring',
    title: 'QA Coloring 5.3.1',
    subtitle: '',
    author: 'QA',
    genre: 'free',
    language: 'Română',
  });
  let data = project.coloringStudio;
  const asset = {
    id: 'col-asset-qa531',
    sha256: 'f'.repeat(64),
    mime: 'image/png',
    byteLength: TINY_PNG.byteLength,
    rawWidthPx: 2400,
    rawHeightPx: 3000,
    widthPx: 2400,
    heightPx: 3000,
    hasAlpha: false,
    colorModel: 'RGB',
    declaredDpiX: 300,
    declaredDpiY: 300,
    dataUrl: coloringModel.bytesToDataUrl(TINY_PNG, 'image/png'),
    importedAt: Date.now(),
  };
  for (let i = 0; i < materialCount; i++) {
    data = coloringModel.addColoringMaterial(data, asset, { originalFileName: `art_${i + 1}.png` }).data;
  }
  return { project, data };
}

test('5.3.1 canonical spreads & parity handle 0, 1, 2, 15, and 16 physical pages accurately', () => {
  assert.equal(coloringModel.computeColoringSpreads([]).length, 0);

  const makePages = (n) => Array.from({ length: n }, (_, i) => coloringModel.makeColoringPage('blank', i));

  const s1 = coloringModel.computeColoringSpreads(makePages(1));
  assert.equal(s1.length, 1);
  assert.equal(s1[0].left, null);
  assert.equal(s1[0].right.pageIndex, 0);

  const s2 = coloringModel.computeColoringSpreads(makePages(2));
  assert.equal(s2.length, 2);
  assert.equal(s2[1].left.pageIndex, 1);
  assert.equal(s2[1].right, null);

  const s15 = coloringModel.computeColoringSpreads(makePages(15));
  assert.equal(s15.length, 8);
  assert.equal(s15[7].left.pageIndex, 13);
  assert.equal(s15[7].right.pageIndex, 14);

  const s16 = coloringModel.computeColoringSpreads(makePages(16));
  assert.equal(s16.length, 9);
  assert.equal(s16[8].left.pageIndex, 15);
  assert.equal(s16[8].right, null);
});

test('5.3.1 Smart Verso 15->16 demo, idempotence, manual blank preservation, and verso conflict detection', () => {
  const { data: base } = makeFixtureData(8);
  // Build 15 pages: 7 illustrations + 7 protection versos + 8th illustration at p15 (unprotected)
  let data = coloringModel.populatePagesFromMaterials(
    base,
    base.materials.slice(0, 7).map((m) => m.id),
    { singleSided: true, includeTitlePage: false },
  );
  data = coloringModel.addColoringPage(data, 'illustration', base.materials[7].id).data;
  assert.equal(data.pages.length, 15);

  const opts = { scope: 'all', ensureProtectionVerso: true, alignIllustrationsToRecto: true };
  const preview1 = coloringModel.simulateSmartVerso(data, opts);
  assert.equal(preview1.beforeCount, 15);
  assert.equal(preview1.afterCount, 16);
  assert.equal(preview1.insertions.length, 1);
  assert.equal(preview1.insertions[0].newPageNumber, 16);
  assert.equal(preview1.alreadySatisfied, 7);
  assert.equal(preview1.conflicts.length, 0);

  // Apply once -> 16 pages; second apply must be 100% idempotent
  const applied = coloringModel.applySmartVerso(data, opts);
  assert.equal(applied.data.pages.length, 16);
  const preview2 = coloringModel.simulateSmartVerso(applied.data, opts);
  assert.equal(preview2.insertions.length, 0);

  // Manual blank after recto illustration satisfies adjacency without relabeling!
  let manualData = coloringModel.addColoringPage(base, 'illustration', base.materials[0].id).data;
  manualData = coloringModel.addColoringPage(manualData, 'blank', null).data; // manual blank at p2
  const mPrev = coloringModel.simulateSmartVerso(manualData, opts);
  assert.equal(mPrev.insertions.length, 0);
  assert.equal(mPrev.satisfiedByManualBlank, 1);
  assert.equal(coloringModel.getBlankRole(mPrev.resultPages[1]), 'manual');

  // Verso illustration without recto alignment flags explicit conflict
  let versoConflictData = coloringModel.addColoringPage(base, 'title', null).data; // p1
  versoConflictData = coloringModel.addColoringPage(versoConflictData, 'illustration', base.materials[0].id).data; // p2 (verso!)
  const cPrev = coloringModel.simulateSmartVerso(versoConflictData, {
    scope: 'all',
    ensureProtectionVerso: true,
    alignIllustrationsToRecto: false,
  });
  assert.equal(cPrev.conflicts.length, 1);
  assert.equal(cPrev.conflicts[0].reason, 'illustration-on-verso-without-alignment');
});

test('5.3.1 pair-aware reorder/duplicate, orphan detection, batch composition, and special text pages PDF', async () => {
  const { project, data: base } = makeFixtureData(2);
  let data = coloringModel.populatePagesFromMaterials(
    base,
    base.materials.map((m) => m.id),
    { singleSided: true, includeTitlePage: false },
  );
  // 4 pages: [art1, prot1, art2, prot2]
  const [art1, prot1, art2, prot2] = data.pages;
  assert.equal(prot1.associatedPageId, art1.id);

  // Duplicate art1 with keepPairsTogether -> clones both & updates cloned protection blank's associatedPageId
  const dup = coloringModel.duplicateColoringPagesWithPairs(data, [art1.id], true);
  assert.equal(dup.duplicatedIds.length, 2);
  const clonedArt = dup.data.pages.find((p) => p.id === dup.duplicatedIds[0]);
  const clonedProt = dup.data.pages.find((p) => p.id === dup.duplicatedIds[1]);
  assert.notEqual(clonedArt.id, art1.id);
  assert.equal(clonedProt.associatedPageId, clonedArt.id);

  // Separate prot1 by reordering without keeping pairs -> orphan detected!
  const separated = coloringModel.reorderColoringPagesWithPairs(data, [art1.id], prot2.id, false);
  const orphans = coloringModel.detectOrphanGeneratedBlanks(separated.pages);
  assert.ok(orphans.includes(prot1.id));

  // Batch composition skips blanks & respects overwriteIndividualOverrides
  let batchData = coloringModel.updateColoringPage(data, art1.id, { scalePct: 85 });
  const b1 = coloringModel.batchUpdateIllustrationPages(
    batchData,
    batchData.pages.map((p) => p.id),
    { borderStyle: 'thin', scalePct: 100 },
    false,
  );
  assert.equal(b1.affectedCount, 1); // only art2 updated (art1 had override, prot1 & prot2 are blanks)
  assert.equal(b1.skippedCount, 3);
  assert.equal(b1.data.pages.find((p) => p.id === art1.id).scalePct, 85);
  assert.equal(b1.data.pages.find((p) => p.id === art2.id).borderStyle, 'thin');

  // Special text page (copyright) + overflow check + .spb roundtrip + PDF render
  let withSpecial = coloringModel.addColoringPage(b1.data, 'copyright', null, 0).data;
  withSpecial = coloringModel.updateColoringPage(withSpecial, withSpecial.pages[0].id, {
    caption: 'Drepturi de autor',
    bodyText: '© 2026 Autor QA. Toate drepturile rezervate.',
    textAlign: 'left',
    fontSizePt: 11,
  });
  assert.equal(coloringModel.estimateSpecialPageOverflow(withSpecial.pages[0], project.publicationDesign), false);

  const roundtrip = booksStore.validateBookProject(JSON.parse(JSON.stringify({ ...project, coloringStudio: withSpecial })));
  assert.equal(roundtrip.coloringStudio.pages[0].kind, 'copyright');

  const renderedImgs = roundtrip.coloringStudio.pages
    .filter((p) => p.kind === 'illustration')
    .map((p) => ({ pageId: p.id, pngBytes: TINY_PNG, widthPx: 2400, heightPx: 3000 }));
  const { postflight } = await coloringPdf.buildColoringInteriorPdf(roundtrip, renderedImgs, NOTO_SERIF_TTF, 'ro');
  assert.equal(postflight.ok, true, postflight.errors.join(', '));
  assert.equal(postflight.pageCount, 5);
});

test('5.3.1 120-page stress test (60 illustrations + 60 protection versos) runs cleanly within budget', () => {
  const t0 = Date.now();
  const { project, data: base } = makeFixtureData(60);
  const data = coloringModel.populatePagesFromMaterials(
    base,
    base.materials.map((m) => m.id),
    { singleSided: true, includeTitlePage: false },
  );
  assert.equal(data.pages.length, 120);
  const spreads = coloringModel.computeColoringSpreads(data.pages);
  assert.equal(spreads.length, 61);
  const sv = coloringModel.simulateSmartVerso(data, {
    scope: 'all',
    ensureProtectionVerso: true,
    alignIllustrationsToRecto: true,
  });
  assert.equal(sv.insertions.length, 0);
  const pf = coloringPdf.evaluateColoringExportPreflight({ ...project, coloringStudio: data });
  assert.equal(pf.canExport, true);
  assert.equal(pf.pageCount, 120);
  assert.ok(Date.now() - t0 < 2000, `120-page stress exceeded 2s: ${Date.now() - t0}ms`);
});

test('Pro refinements: text overlays, color-test page PDF, smart numbering, auto-trim crop, spot eraser & KDP bleed preflight', async () => {
  const workshop = loadTsModule('src/desk/books/coloringWorkshop.ts');
  const { project, data: base } = makeFixtureData(2);

  // Build 2 illustrations + color-test page
  let data = coloringModel.populatePagesFromMaterials(base, base.materials.map((m) => m.id), { singleSided: true });
  const ct = coloringModel.addColoringPage(data, 'color-test');
  data = ct.data;

  // Add vector text overlays on page 1 (title + banner)
  const p1Id = data.pages[0].id;
  const ov1 = coloringModel.addColoringTextOverlay(data, p1Id, {
    text: 'Aventura Sunetului',
    xPct: 0.5,
    yPct: 0.14,
    fontSizePt: 30,
    fontId: 'serif-bold',
    backdrop: 'none',
  });
  data = ov1.data;
  const ov2 = coloringModel.addColoringTextOverlay(data, p1Id, {
    text: 'Valentin Borșan',
    xPct: 0.5,
    yPct: 0.87,
    fontSizePt: 18,
    fontId: 'sans-bold',
    backdrop: 'white-pill',
  });
  data = ov2.data;
  data = coloringModel.updateColoringTextOverlay(data, p1Id, ov1.overlay.id, { fontSizePt: 32 });
  assert.equal(data.pages[0].textOverlays.length, 2);
  assert.equal(data.pages[0].textOverlays[0].fontSizePt, 32);

  // Smart page numbering hides page 1, blanks, and color-test while keeping illustration p.3 numbered
  data = coloringModel.applySmartPageNumbering(data, {
    hideFirstPage: true,
    hideSpecialPages: true,
    showOnIllustrations: true,
  });
  assert.equal(data.pages[0].showPageNumber, false);
  assert.equal(data.pages[1].showPageNumber, false);
  assert.equal(data.pages[2].showPageNumber, true);
  assert.equal(data.pages[4].showPageNumber, false);

  // Non-destructive spot eraser affects recipe identity & validates in .spb
  const matId = data.materials[0].id;
  const spotRecipe = {
    ...coloringModel.DEFAULT_COLORING_RECIPE,
    eraseSpots: [{ x: 0.25, y: 0.75, radius: 0.02 }],
  };
  assert.equal(coloringModel.isColoringRecipeIdentity(spotRecipe), false);
  data = coloringModel.applyColoringRecipeToMaterial(data, matId, spotRecipe);

  // Auto-trim white margin detection on a 100x100 synthetic RGBA buffer with a centered 40x40 ink square
  const w = 100, h = 100;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 30; y < 70; y++) {
    for (let x = 30; x < 70; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 0; rgba[o + 1] = 0; rgba[o + 2] = 0; rgba[o + 3] = 255;
    }
  }
  const crop = workshop.detectAutoTrimCrop(rgba, w, h, 0.02);
  assert.ok(crop);
  assert.ok(crop.x >= 0.25 && crop.x <= 0.30);
  assert.ok(crop.width >= 0.40 && crop.width <= 0.48);

  // KDP bleed preflight warning when illustration uses cover without bleed
  data = coloringModel.updateColoringPage(data, p1Id, { fitMode: 'cover' });
  const pf = coloringPdf.evaluateColoringExportPreflight({ ...project, coloringStudio: data });
  assert.ok(pf.warnings.some((w) => w.code === 'ILLUSTRATION_OUTSIDE_SAFE_AREA'));

  // Roundtrip .spb validation preserves overlays, color-test page, and eraseSpots
  const validated = coloringModel.validateColoringStudioData(JSON.parse(JSON.stringify(data)));
  assert.equal(validated.pages[0].textOverlays.length, 2);
  assert.equal(validated.pages[4].kind, 'color-test');
  assert.equal(validated.materials[0].editRecipe.eraseSpots.length, 1);

  // Build PDF with overlays + color-test grid & run independent byte postflight
  const renderedImgs = validated.pages
    .filter((p) => p.kind === 'illustration')
    .map((p) => ({ pageId: p.id, pngBytes: TINY_PNG, widthPx: 2400, heightPx: 3000 }));
  const { postflight } = await coloringPdf.buildColoringInteriorPdf(
    { ...project, coloringStudio: validated },
    renderedImgs,
    NOTO_SERIF_TTF,
    'ro',
    { 'serif-bold': NOTO_SERIF_TTF, 'sans-bold': NOTO_SERIF_TTF },
  );
  assert.equal(postflight.ok, true, postflight.errors.join(', '));
  assert.equal(postflight.pageCount, 5);
});
