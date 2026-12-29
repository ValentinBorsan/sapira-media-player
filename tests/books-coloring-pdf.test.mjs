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

test('5.6 preflight blocks empty pages and leaves page-count policy to an explicit profile', () => {
  const emptyProj = booksStore.makeBookProject({
    projectKind: 'coloring',
    title: 'Gol',
    subtitle: '',
    author: '',
    genre: 'free',
    language: 'Română',
  });
  const pf0 = coloringPdf.evaluateColoringExportPreflight(emptyProj);
  assert.equal(pf0.canExport, false);
  assert.ok(pf0.blockers.some((b) => b.code === 'NO_PAGES'));

  // Add an unassigned illustration page -> blocked with EMPTY_ILLUSTRATION_PAGE
  const withEmptySlot = {
    ...emptyProj,
    coloringStudio: coloringModel.addColoringPage(emptyProj.coloringStudio, 'illustration', null).data,
  };
  const pf1 = coloringPdf.evaluateColoringExportPreflight(withEmptySlot);
  assert.equal(pf1.canExport, false);
  assert.ok(pf1.blockers.some((b) => b.code === 'EMPTY_ILLUSTRATION_PAGE'));
});

test('5.4.1 publishing summary counts page kinds and blank parity from ordered 1-based physical pages', async () => {
  const project = booksStore.makeBookProject({
    projectKind: 'coloring', title: 'Synthetic parity fixture', subtitle: '', author: '', genre: 'free', language: 'English',
  });
  const page = (index, kind) => ({
    id: `page-${index + 1}`, kind, materialId: kind === 'illustration' ? `material-${index}` : null,
    chapterId: null, blankRole: kind === 'blank' ? 'manual' : undefined, fitMode: 'contain', scalePct: 100,
    offsetXMm: 0, offsetYMm: 0, rotationDeg: 0, borderStyle: 'none', caption: '', captionPosition: 'none',
    showPageNumber: true, order: index, updatedAt: 1,
  });
  const rectoBlankPages = Array.from({ length: 20 }, (_, i) => page(i, i === 0 ? 'title' : i % 2 === 0 ? 'blank' : 'illustration'));
  const rectoBlankReport = coloringPdf.evaluateColoringExportPreflight({
    ...project, coloringStudio: { ...project.coloringStudio, pages: rectoBlankPages },
  });
  assert.equal(rectoBlankReport.pageCount, 20);
  assert.equal(rectoBlankReport.illustrationPageCount, 10);
  assert.equal(rectoBlankReport.blankPageCount, 9);
  assert.equal(rectoBlankReport.blankRectoCount, 9);
  assert.equal(rectoBlankReport.blankVersoCount, 0);
  assert.equal(rectoBlankReport.otherPageCount, 1);
  assert.equal(rectoBlankReport.specialPageCount, 1);
  assert.equal(rectoBlankReport.illustrationPageCount + rectoBlankReport.blankPageCount + rectoBlankReport.otherPageCount, 20);
  assert.equal(rectoBlankReport.warnings.some((finding) => finding.code === 'BELOW_KDP_MIN_PAGES' || finding.code === 'ODD_PAGE_COUNT'), false);

  const { postflight } = await coloringPdf.buildColoringInteriorPdf(
    { ...project, coloringStudio: { ...project.coloringStudio, pages: rectoBlankPages } },
    rectoBlankPages.filter((p) => p.kind === 'illustration').map((p) => ({ pageId: p.id, pngBytes: TINY_PNG, widthPx: 1, heightPx: 1 })),
    NOTO_SERIF_TTF,
    'en',
  );
  assert.equal(postflight.ok, true, `20-page synthetic PDF postflight: ${postflight.errors.join(', ')}`);
  assert.equal(postflight.pageCount, 20);

  const versoBlankPages = Array.from({ length: 20 }, (_, i) => page(i, i % 2 === 0 ? 'illustration' : 'blank'));
  const versoBlankReport = coloringPdf.evaluateColoringExportPreflight({
    ...project, coloringStudio: { ...project.coloringStudio, pages: versoBlankPages },
  });
  assert.equal(versoBlankReport.blankRectoCount, 0);
  assert.equal(versoBlankReport.blankVersoCount, 10);
});

test('5.6 buildColoringInteriorPdf writes exact A4 MediaBox/BleedBox/TrimBox with Romanian title, vector frame, blank verso, and passes independent postflight', async () => {
  const project = booksStore.makeBookProject({
    projectKind: 'coloring',
    title: 'Aventura Sunetului — Țară & Știință',
    subtitle: '',
    author: 'Valentin',
    genre: 'free',
    language: 'Română',
  });
  // Add 3mm bleed on outer/top/bottom
  project.publicationDesign.bleed = { innerUm: 0, outerUm: 3_000, topUm: 3_000, bottomUm: 3_000 };

  const asset = {
    id: 'col-asset-pdf1',
    sha256: 'e'.repeat(64),
    mime: 'image/png',
    byteLength: TINY_PNG.byteLength,
    rawWidthPx: 2100,
    rawHeightPx: 3000,
    widthPx: 2100,
    heightPx: 3000,
    hasAlpha: false,
    colorModel: 'RGB',
    declaredDpiX: 300,
    declaredDpiY: 300,
    dataUrl: coloringModel.bytesToDataUrl(TINY_PNG, 'image/png'),
    importedAt: Date.now(),
  };
  let data = coloringModel.addColoringMaterial(project.coloringStudio, asset, { originalFileName: 'pisica.png' }).data;
  const matId = data.materials[0].id;
  data = coloringModel.populatePagesFromMaterials(data, [matId], {
    singleSided: true,
    includeTitlePage: true,
    titleText: project.title,
  });
  // Add decorative double border + Romanian caption on illustration page (index 2)
  data = coloringModel.updateColoringPage(data, data.pages[2].id, {
    borderStyle: 'double',
    caption: 'Pisicuța cu căști',
    captionPosition: 'bottom',
  });

  const readyProject = { ...project, coloringStudio: data };
  const pf = coloringPdf.evaluateColoringExportPreflight(readyProject);
  assert.equal(pf.canExport, true);
  assert.equal(pf.pageCount, 4); // title + blank + illustration + blank
  assert.equal(pf.illustrationPageCount, 1);
  assert.equal(pf.blankPageCount, 2);

  const renderedImages = [
    { pageId: data.pages[2].id, pngBytes: TINY_PNG, widthPx: 2100, heightPx: 3000 },
  ];
  const { bytes, postflight } = await coloringPdf.buildColoringInteriorPdf(
    readyProject,
    renderedImages,
    NOTO_SERIF_TTF,
    'ro',
  );

  assert.equal(postflight.ok, true, `Postflight errors: ${postflight.errors.join(', ')}`);
  assert.equal(postflight.pageCount, 4);
  assert.equal(postflight.trimWidthMm, 210);
  assert.equal(postflight.trimHeightMm, 297);
  assert.equal(postflight.hasTrimBox, true);
  assert.equal(postflight.hasBleedBox, true);
  assert.ok(postflight.imageCount >= 1);
  assert.equal(postflight.sha256.length, 64);
  assert.ok(bytes.byteLength > 4000);
});

const {publicationPlan}=loadTsModule('src/desk/books/coloringPublication.ts');
function publicationFixture(n=20){
  const project=booksStore.makeBookProject({projectKind:'coloring',title:'Test',author:'',subtitle:'',genre:'free',language:'English'});
  project.coloringStudio.pages=Array.from({length:n},(_,i)=>({...coloringModel.makeColoringPage('blank',i),chapterId:i===1?'second':i===4?'fifth':null}));
  project.coloringStudio.chapters=['second','fifth'].map((id,order)=>({id,name:id,order,createdAt:1,updatedAt:1}));
  return project;
}
test('Publishing policies, frozen selection, stale acknowledgement and missing material outside proof',async()=>{
  for(const n of [23,24,25,781]){
    const p=publicationFixture(n);
    assert.equal(publicationPlan(p,'kdp',[],'ro').issues.includes('count'),n<24||n>780);
    assert.equal(publicationPlan(p,'custom',[],'ro').issues.includes('count'),false);
  }
  const p=publicationFixture();
  p.coloringStudio.pages[0].kind='illustration';
  const proof=publicationPlan(p,'proof',['fifth','second'],'en');
  assert.deepEqual(proof.mapping.map(m=>[m.physicalIndex,m.outputIndex]),[[2,1],[5,2]]);
  assert.ok(proof.report.canExport);
  assert.ok(!publicationPlan(p,'custom',[],'en').report.canExport);
  assert.ok(publicationPlan(p,'proof',['missing'],'en').issues.includes('scope'));
  assert.ok(!publicationPlan(p,'proof',[],'en').report.canExport);
  assert.ok(Object.isFrozen(proof.rows[0].page));
  const digest=await proof.fingerprint;
  p.theme='classic';
  assert.equal(await publicationPlan(p,'proof',['second','fifth'],'en').fingerprint,digest);
  p.publicationDesign.bleed.outerUm=3000;
  assert.notEqual(await publicationPlan(p,'proof',['second','fifth'],'en').fingerprint,digest);
  assert.equal(proof.design.bleed.outerUm,0);
});
test('real proof mirrors asymmetric bleed on global pages 2 and 5, digital removes bleed',async()=>{
  const p=publicationFixture();
  p.publicationDesign.bleed={innerUm:0,outerUm:3000,topUm:3000,bottomUm:3000};
  for(const target of ['proof','digital']){
    const plan=publicationPlan(p,target,['second','fifth'],'ro');
    const {bytes,postflight}=await coloringPdf.buildColoringInteriorPdf(plan.project,[],NOTO_SERIF_TTF,'ro',{}, {overridePages:plan.rows.map(r=>r.page)});
    assert.equal(postflight.ok,true);
    const pdf=await require('pdf-lib').PDFDocument.load(bytes);
    assert.equal(pdf.getPageCount(),target==='proof'?2:20);
    const mm=box=>[box.x,box.y,box.x+box.width,box.y+box.height].map(x=>Math.round(x*25.4/72*100)/100);
    for(const [i,page] of pdf.getPages().entries()){
      assert.deepEqual(mm(page.getTrimBox()),target==='digital'?[0,0,210,297]:i?[0,3,210,300]:[3,3,213,300]);
      for(const box of [page.getBleedBox(),page.getCropBox(),page.getMediaBox()])assert.deepEqual(mm(box),target==='digital'?[0,0,210,297]:[0,0,213,303]);
    }
    const broken=await coloringPdf.verifyColoringPdfBytes(bytes.slice(0,100),plan.rows.length,plan.design);
    assert.equal(broken.ok,false);
    console.log(target,postflight.byteLength,postflight.sha256);
  }
});
