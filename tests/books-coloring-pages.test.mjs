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

test('5.3 single-sided page generation places illustrations on recto pages with blank versos and computes exact Effective PPI', () => {
  const project = booksStore.makeBookProject({
    projectKind: 'coloring',
    title: 'Cartea Mea de Colorat',
    subtitle: '',
    author: 'Autor',
    genre: 'free',
    language: 'Română',
  });
  const asset = {
    id: 'col-asset-page1',
    sha256: 'b'.repeat(64),
    mime: 'image/png',
    byteLength: 1024,
    rawWidthPx: 2100,
    rawHeightPx: 3000,
    widthPx: 2100,
    heightPx: 3000,
    hasAlpha: false,
    colorModel: 'RGB',
    declaredDpiX: 300,
    declaredDpiY: 300,
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    importedAt: Date.now(),
  };
  let data = coloringModel.addColoringMaterial(project.coloringStudio, asset, { originalFileName: 'fluture.png' }).data;
  const m1Id = data.materials[0].id;
  data = coloringModel.addColoringMaterial(data, asset, { originalFileName: 'floare.png' }).data;
  const m2Id = data.materials[1].id;

  // Populate with title + 2 illustrations + single-sided blank versos => 6 physical pages!
  data = coloringModel.populatePagesFromMaterials(data, [m1Id, m2Id], {
    singleSided: true,
    includeTitlePage: true,
    titleText: 'Cartea Mea de Colorat',
  });
  assert.equal(data.pages.length, 6);
  assert.equal(data.pages[0].kind, 'title');
  assert.equal(data.pages[1].kind, 'blank');
  assert.equal(data.pages[2].kind, 'illustration');
  assert.equal(data.pages[3].kind, 'blank');
  assert.equal(data.pages[4].kind, 'illustration');
  assert.equal(data.pages[5].kind, 'blank');

  // Verify parity & placed Effective PPI on page 3 (index 2 => recto)
  const m100 = coloringModel.computeColoringPagePhysicalMetrics(data.pages[2], data, project.publicationDesign, 2);
  assert.equal(m100.pageNumber, 3);
  assert.equal(m100.parity, 'recto');
  assert.ok(m100.effectivePpiX >= 280);

  // Scaling down to 50% doubles effective PPI cleanly
  data = coloringModel.updateColoringPage(data, data.pages[2].id, { scalePct: 50, borderStyle: 'rounded', caption: 'Fluture' });
  const m50 = coloringModel.computeColoringPagePhysicalMetrics(data.pages[2], data, project.publicationDesign, 2);
  assert.ok(m50.effectivePpiX > m100.effectivePpiX * 1.8);

  // Removing blank pages leaves 3 pages (title + 2 illustrations)
  const doubleSided = coloringModel.removeBlankColoringPages(data);
  assert.equal(doubleSided.pages.length, 3);

  // Re-adding blank versos restores 6 pages
  const backToSingle = coloringModel.ensureSingleSidedBlankVersos(doubleSided);
  assert.equal(backToSingle.pages.length, 6);
});

test('5.3 removing a material clears page materialId safely without dangling refs and .spb roundtrip validates pages', () => {
  const project = booksStore.makeBookProject({
    projectKind: 'coloring',
    title: 'Roundtrip Pagini',
    subtitle: '',
    author: 'QA',
    genre: 'free',
    language: 'Română',
  });
  const asset = {
    id: 'col-asset-p2',
    sha256: 'c'.repeat(64),
    mime: 'image/png',
    byteLength: 512,
    rawWidthPx: 1200,
    rawHeightPx: 1600,
    widthPx: 1200,
    heightPx: 1600,
    hasAlpha: false,
    colorModel: 'RGB',
    declaredDpiX: 300,
    declaredDpiY: 300,
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    importedAt: Date.now(),
  };
  let data = coloringModel.addColoringMaterial(project.coloringStudio, asset, { originalFileName: 'p.png' }).data;
  const matId = data.materials[0].id;
  data = coloringModel.addColoringPage(data, 'illustration', matId).data;

  // Validate roundtrip + duplicateBookProject remaps page materialId
  const valid = booksStore.validateBookProject(JSON.parse(JSON.stringify({ ...project, coloringStudio: data })));
  assert.equal(valid.coloringStudio.pages.length, 1);
  assert.equal(valid.coloringStudio.pages[0].materialId, matId);

  const dup = booksStore.duplicateBookProject(valid, 'Copie Pagini');
  assert.equal(dup.coloringStudio.pages.length, 1);
  assert.equal(dup.coloringStudio.pages[0].materialId, dup.coloringStudio.materials[0].id);
  assert.notEqual(dup.coloringStudio.pages[0].materialId, matId);

  // The duplicate owns both Smart Verso links and empty-chapter anchors.
  const source = structuredClone(valid);
  const studio = source.coloringStudio;
  const first = studio.pages[0];
  first.chapterId = 'art';
  studio.pages.push({...coloringModel.makeColoringPage('blank',1,null,'',{
    blankRole:'generated-protection', associatedPageId:first.id
  }),chapterId:'art'});
  studio.chapters = [
    {id:'art',name:'Art',order:0,openingPageId:first.id,createdAt:1,updatedAt:1},
    {id:'end',name:'End',order:1,anchorAfterPageId:studio.pages[1].id,createdAt:1,updatedAt:1}
  ];
  const copied = booksStore.duplicateBookProject(source, 'Copy');
  assert.notEqual(copied.id,source.id);
  const copy = copied.coloringStudio;
  assert.notEqual(copy.pages[0].id,first.id);
  assert.equal(copy.pages[1].associatedPageId,copy.pages[0].id);
  assert.equal(copy.chapters[0].openingPageId,copy.pages[0].id);
  assert.equal(copy.chapters[1].anchorAfterPageId,copy.pages[1].id);
  assert.deepEqual(copy.assets,studio.assets);
  copy.chapters[0].name='Changed';
  assert.equal(studio.chapters[0].name,'Art');
  assert.equal(studio.pages[1].associatedPageId,first.id);
  booksStore.validateBookProject(copied);

  // Reject dangling materialId in .spb
  assert.throws(
    () => coloringModel.validateColoringStudioData({
      ...data,
      pages: [{ ...data.pages[0], materialId: 'non-existent-mat' }],
    }),
    /book-coloring-page-material-ref-invalid/,
  );

  // Removing material clears page.materialId to null (no dangling ref)
  const afterRemove = coloringModel.removeColoringMaterials(data, [matId]);
  assert.equal(afterRemove.pages[0].materialId, null);
  assert.doesNotThrow(() => coloringModel.validateColoringStudioData(afterRemove));
});
