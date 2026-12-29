import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const compile = (path) => ts.transpileModule(fs.readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const designSandbox = { exports: {}, structuredClone };
vm.runInNewContext(compile('../src/desk/books/bookDesign.ts'), designSandbox);
const design = designSandbox.exports;
const coverSandbox = { exports: {}, structuredClone };
vm.runInNewContext(compile('../src/desk/books/coverDesign.ts'), coverSandbox);
const cover = coverSandbox.exports;
const layoutSandbox = { exports: {}, Intl, structuredClone, Date, require: () => design };
vm.runInNewContext(compile('../src/desk/books/pageLayout.ts'), layoutSandbox);
const layout = layoutSandbox.exports;
const measure = (text, _family, size) => Array.from(text).length * size * 120;
const project = { id: 'qa-project', revision: 3, title: 'Lumina QA', author: 'Test', chapters: [{ id: 'ch-1', title: 'Capitol unu' }, { id: 'ch-2', title: 'Capitol doi' }] };
const blocks = [
  { id: 'pre-1', sectionId: 'dedication', title: 'Dedicație', text: 'Pentru Elena.', kind: 'paragraph', zone: 'front' },
  { id: 'chapter-1-title', chapterId: 'ch-1', title: 'Capitol unu', text: 'Capitol unu', kind: 'heading', zone: 'body' },
  { id: 'paragraph-1', chapterId: 'ch-1', text: 'Șirul combinat e șî, iar cuvântul lung supercalifragilisticexpialidocious rămâne complet. '.repeat(60), kind: 'paragraph', zone: 'body' },
  { id: 'chapter-2-title', chapterId: 'ch-2', title: 'Capitol doi', text: 'Capitol doi', kind: 'heading', zone: 'body' },
  { id: 'paragraph-2', chapterId: 'ch-2', text: 'Finalul manuscrisului.', kind: 'paragraph', zone: 'body' },
];
const makePlan = (settings = layout.DEFAULT_PAGE_LAYOUT, inputBlocks = blocks, pubDesign = design.DEFAULT_PUBLICATION_DESIGN) => layout.paginateBook({ project, design: pubDesign, settings, blocks: inputBlocks, fontIdentity: 'Georgia:loaded', measureTextUm: measure });

test('page plan uses mirrored 4.1 geometry, physical parity and body start recto', () => {
  const plan = makePlan();
  assert.equal(plan.pages[0].physicalIndex, 1);
  assert.equal(plan.pages[0].parity, 'recto');
  const firstBody = plan.pages.find((page) => page.opening && page.chapterId === 'ch-1');
  assert.equal(firstBody.parity, 'recto');
  assert.equal(plan.pages[firstBody.physicalIndex - 2]?.role, 'generated-blank');
  const recto = plan.pages.find((page) => page.parity === 'recto');
  const verso = plan.pages.find((page) => page.parity === 'verso');
  assert.ok(recto.text.xUm > verso.text.xUm, 'inner margin mirrors between recto and verso');
  assert.equal(plan.fingerprint, makePlan().fingerprint, 'plan identity ignores wall clock and is deterministic');
});

test('a project without front matter starts on physical page one without a phantom front page', () => {
  const noFront = blocks.filter((block) => block.zone !== 'front');
  const plan = makePlan(layout.DEFAULT_PAGE_LAYOUT, noFront);
  assert.equal(plan.pages.find((page) => page.zone === 'body')?.physicalIndex, 1);
  assert.equal(plan.pages.some((page) => page.zone === 'front'), false);
});

test('an intentional blank section does not create an extra trailing content page', () => {
  const plan = makePlan(layout.DEFAULT_PAGE_LAYOUT, [{ id: 'intentional-blank', sectionId: 'blank-1', text: '', kind: 'blank', zone: 'front' }]);
  assert.equal(plan.pages.length, 1);
  assert.equal(plan.pages[0].role, 'intentional-blank');
});

test('layout preserves source text ranges in order without splitting grapheme clusters', () => {
  const plan = makePlan();
  for (const block of blocks.filter((item) => item.text)) {
    const fragments = plan.pages.flatMap((page) => page.fragments).filter((fragment) => fragment.blockId === block.id).sort((a, b) => a.textStart - b.textStart);
    assert.ok(fragments.length, `missing fragments for ${block.id}`);
    assert.equal(fragments.map((fragment) => fragment.text).join(''), block.text);
    assert.equal(fragments[0].textStart, 0);
    assert.equal(fragments.at(-1).textEnd, block.text.length);
    for (let index = 1; index < fragments.length; index++) assert.equal(fragments[index - 1].textEnd, fragments[index].textStart);
  }
});

test('plan fingerprint changes when source rich-text markup changes', () => {
  const first = makePlan(layout.DEFAULT_PAGE_LAYOUT, [{ id: 'formatted', text: 'Aceeași frază', html: '<p>Aceeași <strong>frază</strong></p>', kind: 'paragraph', zone: 'body' }]);
  const second = makePlan(layout.DEFAULT_PAGE_LAYOUT, [{ id: 'formatted', text: 'Aceeași frază', html: '<p>Aceeași <em>frază</em></p>', kind: 'paragraph', zone: 'body' }]);
  assert.notEqual(first.fingerprint, second.fingerprint);
});

test('contents page numbers converge and track actual opening labels', () => {
  const settings = { ...layout.DEFAULT_PAGE_LAYOUT, contents: { ...layout.DEFAULT_PAGE_LAYOUT.contents, enabled: true }, rules: { ...layout.DEFAULT_PAGE_LAYOUT.rules, suppressFolioOnOpenings: false } };
  const plan = makePlan(settings);
  assert.equal(plan.contentsConverged, true);
  assert.ok(plan.iterations > 1);
  for (const opening of plan.pages.filter((page) => page.opening)) assert.equal(opening.printedLabel, String(opening.physicalIndex - plan.pages.findIndex((page) => page.zone === 'body')));
});

test('contents handles labels 9 to 10 and spans pages for a long contents list', () => {
  const chapters = Array.from({ length: 220 }, (_, index) => ({ id: `chapter-${index + 1}`, title: `Chapter ${index + 1}` }));
  const longProject = { ...project, chapters };
  const longBlocks = chapters.map((chapter) => ({ id: `${chapter.id}-title`, chapterId: chapter.id, title: chapter.title, text: chapter.title, kind: 'heading', zone: 'body' }));
  const settings = { ...layout.DEFAULT_PAGE_LAYOUT, contents: { ...layout.DEFAULT_PAGE_LAYOUT.contents, enabled: true }, rules: { ...layout.DEFAULT_PAGE_LAYOUT.rules, suppressFolioOnOpenings: false } };
  const plan = layout.paginateBook({ project: longProject, design: design.DEFAULT_PUBLICATION_DESIGN, settings, blocks: longBlocks, fontIdentity: 'Georgia:loaded', measureTextUm: measure });
  assert.equal(plan.contentsConverged, true);
  assert.ok(plan.contentsEntries.length === 220);
  assert.ok(plan.contentsEntries[8].printedLabel);
  assert.ok(plan.contentsEntries[9].printedLabel);
  assert.ok(new Set(plan.contentsEntries.map((entry) => entry.physicalPage)).size > 1, 'long contents entries span multiple physical pages');
});

test('oversized line has a bounded diagnostic instead of an unbounded page loop', () => {
  const tiny = { ...design.DEFAULT_PUBLICATION_DESIGN, trimWidthUm: 50_000, trimHeightUm: 50_000, margins: { innerUm: 20_000, outerUm: 20_000, topUm: 24_500, bottomUm: 24_500 } };
  const plan = makePlan(layout.DEFAULT_PAGE_LAYOUT, [{ id: 'tiny', text: 'Text', kind: 'paragraph', zone: 'body' }], tiny);
  assert.ok(plan.pages.length < 5);
  assert.ok(plan.diagnostics.includes('line-exceeds-text-area:tiny'));
});

test('schema v2 native project roundtrip keeps layout settings and leaves older projects valid', async () => {
  const document = { createElement: () => ({ content: { querySelectorAll: () => [] }, set innerHTML(value) { this._html = value; }, get innerHTML() { return this._html || ''; } }) };
  const storeSandbox = { exports: {}, structuredClone, TextEncoder, Blob, crypto: globalThis.crypto, document, require: (path) => path === './bookDesign' ? design : path === './pageLayout' ? layout : path === './coverDesign' ? cover : ({ validateWritingStudioData: (value) => value }) };
  vm.runInNewContext(compile('../src/desk/books/booksStore.ts'), storeSandbox);
  const store = storeSandbox.exports;
  const base = store.makeBookProject({ title: 'Page Layout QA', subtitle: '', author: 'QA', genre: 'novel', language: 'ro', targetWords: 0 });
  const legacy = store.validateBookProject(base);
  assert.equal(legacy.pageLayout, undefined);
  const withLayout = store.validateBookProject({ ...base, pageLayout: { ...layout.DEFAULT_PAGE_LAYOUT, sections: [{ id: 'dedication-1', kind: 'dedication', zone: 'front', title: 'Dedicație', html: '<p>Pentru Elena.</p>', includeInContents: true }] } });
  const restored = store.validateBookProject(JSON.parse(await (await store.exportBookProject(withLayout)).text()));
  assert.equal(restored.schemaVersion, 2);
  assert.equal(restored.pageLayout.sections[0].id, 'dedication-1');
  assert.equal(restored.pageLayout.sections[0].html, '<p>Pentru Elena.</p>');
  assert.equal(restored.chapters[0].html, base.chapters[0].html);
  const image = 'data:image/png;base64,AA==';
  const coverProject = store.validateBookProject({ ...base, coverDesign: { ...cover.DEFAULT_COVER_DESIGN, layers: [{ id:'asset-layer', name:'Copertă', kind:'image', panel:'front', visible:true, locked:false, xMm:0, yMm:0, widthMm:80, heightMm:100, rotation:0, opacity:1, imageAssetId:'asset-1' }] }, coverAssets: { 'asset-1': image } });
  const coverRestored = store.validateBookProject(JSON.parse(await (await store.exportBookProject(coverProject)).text()));
  assert.equal(coverRestored.coverDesign.layers[0].imageAssetId, 'asset-1');
  assert.equal(coverRestored.coverAssets['asset-1'], image);
  assert.equal(coverRestored.coverDataUrl, undefined, 'asset image is stored once without changing the legacy cover field');
});
