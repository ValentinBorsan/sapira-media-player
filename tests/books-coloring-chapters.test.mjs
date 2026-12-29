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
const coloringChapters = loadTsModule('src/desk/books/coloringChapters.ts');
const coloringPdf = loadTsModule('src/desk/books/coloringPdfExport.ts');

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
  'base64',
);
const NOTO_SERIF_TTF = fs.readFileSync(path.join(ROOT, 'public/fonts/pdf/NotoSerif-Regular.ttf'));

function makeSyntheticBook(materialCount) {
  let data = coloringModel.emptyColoringStudioData();
  for (let i = 0; i < materialCount; i++) {
    const asset = {
      id: `asset-${i + 1}`,
      sha256: `${String(i + 1).padStart(64, 'a')}`,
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
      dataUrl: `data:image/png;base64,${TINY_PNG.toString('base64')}`,
      createdAt: 1700000000000 + i,
    };
    data = coloringModel.addColoringMaterial(data, asset, {
      originalFileName: `art_${i + 1}.png`,
      label: `Art ${i + 1}`,
    }).data;
  }
  const project = {
    id: 'qa-coloring-chapters-532',
    projectKind: 'coloring',
    title: 'QA Chapter Coloring Book',
    author: 'QA Author',
    language: 'ro',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    publicationDesign: coloringModel.makeDefaultColoringDesign('a4'),
    chapters: [],
    coloringStudio: data,
  };
  return { project, data };
}

test('5.3.2 19-page synthetic fixture + 2 empty planned chapters preserves legacy behavior, exact anchors & zero phantom pages', () => {
  const { data: base } = makeSyntheticBook(10);
  // Build 19 physical pages: 10 illustrations separated by 9 white pages (last illustration on p.19 has no trailing verso)
  let data = base;
  const pages = [];
  for (let i = 0; i < 10; i++) {
    pages.push({
      id: `p-art-${i + 1}`,
      kind: 'illustration',
      materialId: base.materials[i].id,
      fitMode: 'contain',
      scalePct: 100,
      offsetXMm: 0,
      offsetYMm: 0,
      rotationDeg: 0,
      borderStyle: 'none',
      caption: '',
      captionPosition: 'none',
      showPageNumber: true,
      order: pages.length,
      updatedAt: 1700000000000,
    });
    if (i < 9) {
      pages.push({
        id: `p-blank-${i + 1}`,
        kind: 'blank',
        materialId: null,
        blankRole: 'manual',
        fitMode: 'contain',
        scalePct: 100,
        offsetXMm: 0,
        offsetYMm: 0,
        rotationDeg: 0,
        borderStyle: 'none',
        caption: '',
        captionPosition: 'none',
        showPageNumber: false,
        order: pages.length,
        updatedAt: 1700000000000,
      });
    }
  }
  data = { ...data, pages };
  assert.equal(data.pages.length, 19);

  // Legacy project with no chapters -> single unassigned span preserving all 19 pages
  const legacyBlocks = coloringChapters.deriveColoringBookBlocks(data);
  assert.equal(legacyBlocks.length, 1);
  assert.equal(legacyBlocks[0].kind, 'unassigned');
  assert.equal(legacyBlocks[0].startPageNumber, 1);
  assert.equal(legacyBlocks[0].endPageNumber, 19);

  // Explicitly create Chapter 1 from all 19 pages, followed by 2 empty planned chapters
  const ch1 = coloringChapters.createChapterFromPages(data, 'Capitolul 1 — Începutul', data.pages.map((p) => p.id), {
    status: 'in-progress',
    startOnRecto: true,
  });
  data = ch1.data;
  assert.equal(ch1.reordered, false);

  const ch2 = coloringChapters.createColoringChapter(data, { name: 'Capitolul 2 — Pădurea', status: 'planned' });
  data = ch2.data;
  const ch3 = coloringChapters.createColoringChapter(data, { name: 'Capitolul 3 — Finalul', status: 'planned' });
  data = ch3.data;

  // Still strictly 19 physical pages! Empty chapters never create physical blanks
  assert.equal(data.pages.length, 19);
  const blocks = coloringChapters.deriveColoringBookBlocks(data);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].chapter.id, ch1.chapter.id);
  assert.equal(blocks[0].startPageNumber, 1);
  assert.equal(blocks[0].endPageNumber, 19);
  assert.equal(blocks[1].chapter.id, ch2.chapter.id);
  assert.equal(blocks[1].pages.length, 0);
  assert.equal(blocks[1].startPageNumber, null);
  assert.equal(blocks[2].chapter.id, ch3.chapter.id);
  assert.equal(blocks[2].pages.length, 0);

  // Renaming chapter never silently mutates any printed page caption
  const opening = coloringChapters.createChapterOpeningPage(data, ch1.chapter.id, { title: 'Titlu Tipărit Original' });
  data = opening.data;
  data = coloringChapters.updateColoringChapter(data, ch1.chapter.id, { name: 'Capitol 1 Redenumit' });
  const titlePage = data.pages.find((p) => p.id === opening.page.id);
  assert.equal(titlePage.caption, 'Titlu Tipărit Original');
});

test('5.3.2 split, merge, reorder, safe delete/ungroup, recto alignment & chapter-aware Smart Verso', () => {
  const { project, data: base } = makeSyntheticBook(4);
  let data = coloringModel.populatePagesFromMaterials(base, base.materials.map((m) => m.id), { singleSided: false });
  // 4 illustrations: p1, p2, p3, p4
  const ch1 = coloringChapters.createChapterFromPages(data, 'Capitol 1', data.pages.map((p) => p.id));
  data = ch1.data;

  // Split at p.3 -> Cap 1 (p1, p2) + Cap 2 (p3, p4), keeping page IDs and chapter 1 ID
  const split = coloringChapters.splitColoringChapter(data, ch1.chapter.id, data.pages[2].id, 'Capitol 2');
  data = split.data;
  assert.ok(split.newChapter);
  assert.equal(coloringChapters.summarizeColoringChapter(data, ch1.chapter.id).totalPages, 2);
  assert.equal(coloringChapters.summarizeColoringChapter(data, split.newChapter.id).totalPages, 2);

  // Reorder chapters: [Cap 2, Cap 1] moves contiguous physical blocks
  const p3OrigId = data.pages[2].id;
  const reorderPrev = coloringChapters.previewChapterReorder(data, [split.newChapter.id, ch1.chapter.id]);
  assert.equal(reorderPrev.changed, true);
  data = coloringChapters.applyChapterReorder(data, [split.newChapter.id, ch1.chapter.id]);
  assert.equal(data.pages[0].id, p3OrigId);
  assert.equal(data.pages[0].chapterId, split.newChapter.id);

  // Chapter-aware Smart Verso on Chapter 2 only: inserts protection versos inside Chapter 2's chapterId!
  const sv1 = coloringChapters.simulateChapterSmartVerso(data, {
    scope: 'chapter',
    chapterId: split.newChapter.id,
    ensureProtectionVerso: true,
    alignIllustrationsToRecto: true,
  });
  assert.equal(sv1.insertions.length, 2);
  assert.ok(sv1.insertions.every((ins) => ins.chapterId === split.newChapter.id));
  data = coloringChapters.applyChapterSmartVerso(data, {
    scope: 'chapter',
    chapterId: split.newChapter.id,
    ensureProtectionVerso: true,
    alignIllustrationsToRecto: true,
  });

  // Strictly idempotent on unchanged state
  const sv2 = coloringChapters.simulateChapterSmartVerso(data, {
    scope: 'chapter',
    chapterId: split.newChapter.id,
    ensureProtectionVerso: true,
    alignIllustrationsToRecto: true,
  });
  assert.equal(sv2.insertions.length, 0);

  // Recto policy: add 1 single page to Cap 2 so Cap 1 starts on even page -> align inserts 1 blank before Cap 1
  data = coloringChapters.addPageToColoringChapter(data, split.newChapter.id, 'title').data;
  data = coloringChapters.updateColoringChapter(data, ch1.chapter.id, { startOnRecto: true });
  const sumBefore = coloringChapters.summarizeColoringChapter(data, ch1.chapter.id);
  assert.equal(sumBefore.firstParity, 'verso');
  assert.equal(sumBefore.rectoPolicySatisfied, false);

  const alignPrev = coloringChapters.previewChapterRectoAlignment(data);
  assert.equal(alignPrev.insertedForChapters.length, 1);
  data = coloringChapters.applyChapterRectoAlignment(data);
  assert.equal(coloringChapters.summarizeColoringChapter(data, ch1.chapter.id).rectoPolicySatisfied, true);
  // Idempotent on second run
  assert.equal(coloringChapters.previewChapterRectoAlignment(data).insertedForChapters.length, 0);

  // Merge Cap 1 into Cap 2 -> adjacent merge without losing any pages
  const totalBeforeMerge = data.pages.length;
  const merged = coloringChapters.mergeColoringChapters(data, ch1.chapter.id, split.newChapter.id);
  data = merged.data;
  assert.equal(data.pages.length, totalBeforeMerge);
  assert.equal(data.chapters.length, 1);

  // Safe delete (ungroup-keep-pages) keeps all pages in exact order as unassigned
  data = coloringChapters.deleteColoringChapter(data, split.newChapter.id, 'ungroup-keep-pages');
  assert.equal(data.chapters.length, 0);
  assert.equal(data.pages.length, totalBeforeMerge);
  assert.ok(data.pages.every((p) => p.chapterId === null));

  // Verify preflight works cleanly on updated project
  const pf = coloringPdf.evaluateColoringExportPreflight({ ...project, coloringStudio: data });
  assert.equal(pf.canExport, true);
});

test('5.3.2 .spb persistence validation, dangling ref rejection, 120-page/12-chapter stress & Chapter Proof PDF postflight', async () => {
  const { project, data: base } = makeSyntheticBook(60);
  let data = coloringModel.populatePagesFromMaterials(base, base.materials.map((m) => m.id), { singleSided: true });
  assert.equal(data.pages.length, 120);

  // Partition 120 pages into 10 populated chapters (12 pages each) + 2 empty planned chapters
  const t0 = Date.now();
  for (let c = 0; c < 10; c++) {
    const sliceIds = data.pages.slice(c * 12, (c + 1) * 12).map((p) => p.id);
    data = coloringChapters.createChapterFromPages(data, `Capitolul ${c + 1}`, sliceIds, { status: 'in-progress' }).data;
  }
  data = coloringChapters.createColoringChapter(data, { name: 'Capitolul 11 (Plan)', status: 'planned' }).data;
  data = coloringChapters.createColoringChapter(data, { name: 'Capitolul 12 (Plan)', status: 'planned' }).data;

  const blocks = coloringChapters.deriveColoringBookBlocks(data);
  assert.equal(blocks.length, 12);
  assert.ok(Date.now() - t0 < 2000, `120-page/12-chapter build exceeded 2s: ${Date.now() - t0}ms`);

  // .spb roundtrip preserves all 12 chapters, 120 pages, and asset hashes
  const roundtrip = coloringModel.validateColoringStudioData(JSON.parse(JSON.stringify(data)));
  assert.equal(roundtrip.chapters.length, 12);
  assert.equal(roundtrip.pages.length, 120);
  assert.equal(roundtrip.assets['asset-1'].sha256, data.assets['asset-1'].sha256);

  // Malformed archive with dangling chapterId MUST be rejected
  const broken = JSON.parse(JSON.stringify(data));
  broken.pages[0].chapterId = 'non-existent-chapter-id';
  assert.throws(() => coloringModel.validateColoringStudioData(broken), /book-coloring-page-chapter-ref-invalid/);

  // Chapter Proof PDF export: Chapter 1 (odd start p.1-12) -> 12 output pages, no parity shift
  const fullProject = { ...project, coloringStudio: roundtrip };
  const ch1Id = roundtrip.chapters[0].id;
  const proof1 = coloringChapters.buildChapterProofExportPlan(fullProject, [ch1Id], { preserveOriginalParity: false });
  assert.equal(proof1.sourcePageCount, 12);
  assert.equal(proof1.outputPageCount, 12);
  assert.equal(proof1.parityShiftWarning, false);

  const renderedImgs = proof1.pages
    .filter((p) => p.kind === 'illustration')
    .map((p) => ({ pageId: p.id, pngBytes: TINY_PNG, widthPx: 2400, heightPx: 3000 }));
  const { postflight } = await coloringPdf.buildColoringInteriorPdf(
    fullProject,
    renderedImgs,
    NOTO_SERIF_TTF,
    'ro',
    undefined,
    { overridePages: proof1.pages, titleSuffix: 'Capitolul 1' },
  );
  assert.equal(postflight.ok, true, postflight.errors.join(', '));
  assert.equal(postflight.pageCount, 12);
  // Original project untouched (still 120 pages!)
  assert.equal(fullProject.coloringStudio.pages.length, 120);

  // Chapter Proof with even global start: add 1 page to Ch1 so Ch2 starts on p.14 (Verso)
  const shiftedData = coloringChapters.addPageToColoringChapter(roundtrip, ch1Id, 'title').data;
  const shiftedProject = { ...project, coloringStudio: shiftedData };
  const ch2Id = shiftedData.chapters[1].id;
  const proofEvenWarn = coloringChapters.buildChapterProofExportPlan(shiftedProject, [ch2Id], { preserveOriginalParity: false });
  assert.equal(proofEvenWarn.firstGlobalPageNumber, 14);
  assert.equal(proofEvenWarn.firstOriginalParity, 'verso');
  assert.equal(proofEvenWarn.parityShiftWarning, true);
  assert.equal(proofEvenWarn.outputPageCount, 12);

  const proofEvenPreserved = coloringChapters.buildChapterProofExportPlan(shiftedProject, [ch2Id], { preserveOriginalParity: true });
  assert.equal(proofEvenPreserved.leadingBlankAdded, true);
  assert.equal(proofEvenPreserved.parityShiftWarning, false);
  assert.equal(proofEvenPreserved.outputPageCount, 13);
  assert.equal(proofEvenPreserved.pages[0].kind, 'blank');
  // Still zero mutation to project!
  assert.equal(shiftedProject.coloringStudio.pages.length, 121);
});
