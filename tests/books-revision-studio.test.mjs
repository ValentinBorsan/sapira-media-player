import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const toolsSource = fs.readFileSync(new URL('../src/desk/books/revisionTools.ts', import.meta.url), 'utf8');
const toolsCompiled = ts.transpileModule(toolsSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const textNode = (textContent) => ({ nodeType: 3, textContent, childNodes: [] });
const elementNode = (tagName, childNodes = [], attributes = []) => ({ nodeType: 1, tagName: tagName.toUpperCase(), childNodes, attributes: attributes.map(([name, value]) => ({ name, value })), get textContent() { return childNodes.map((node) => node.textContent || '').join(''); }, get outerHTML() { return `<${tagName}${attributes.map(([name, value]) => ` ${name}="${value}"`).join('')}>${childNodes.map((node) => node.outerHTML || node.textContent || '').join('')}</${tagName}>`; } });
function parseTestHtml(html) {
  const blocks = [];
  for (const match of html.matchAll(/<(p|h[1-6]|blockquote|li)([^>]*)>([\s\S]*?)<\/\1>/giu)) {
    const children = [];
    const inline = /<(strong|em|u|code)([^>]*)>([\s\S]*?)<\/\1>|<img([^>]*)\/?\s*>|([^<]+)/giu;
    for (const part of match[3].matchAll(inline)) {
      if (part[1]) children.push(elementNode(part[1], [textNode(part[3])]));
      else if (part[4] !== undefined) {
        const attrs = [...part[4].matchAll(/([\w:-]+)="([^"]*)"/gu)].map((item) => [item[1], item[2]]);
        children.push(elementNode('img', [], attrs));
      } else if (part[5]) children.push(textNode(part[5]));
    }
    const attrs = [...match[2].matchAll(/([\w:-]+)="([^"]*)"/gu)].map((item) => [item[1], item[2]]);
    blocks.push(elementNode(match[1], children, attrs));
  }
  return blocks;
}
const toolsSandbox = { exports: {}, document: { createElement: () => { let html = ''; const content = { childNodes: [] }; return { content, set innerHTML(value) { html = value; content.childNodes = parseTestHtml(value); }, get innerHTML() { return html; } }; } }, Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 } };
vm.runInNewContext(toolsCompiled, toolsSandbox);
const storeSource = fs.readFileSync(new URL('../src/desk/books/booksStore.ts', import.meta.url), 'utf8');
const storeCompiled = ts.transpileModule(storeSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const storeSandbox = { exports: {}, require: () => ({ validateWritingStudioData: (value) => value }), crypto: globalThis.crypto, TextEncoder, Blob, document: { createElement: () => { let html = ''; return { content: { querySelectorAll: () => [] }, style: { cssText: '', length: 0, item: () => '', getPropertyValue: () => '' }, set innerHTML(value) { html = value; }, get innerHTML() { return html; } }; } } };
const tools = toolsSandbox.exports;

const designSource = fs.readFileSync(new URL('../src/desk/books/bookDesign.ts', import.meta.url), 'utf8');
const designCompiled = ts.transpileModule(designSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const designSandbox = { exports: {}, structuredClone };
vm.runInNewContext(designCompiled, designSandbox);
const designTools = designSandbox.exports;
storeSandbox.require = () => ({ validateWritingStudioData: (value) => value, validatePublicationDesign: designTools.validatePublicationDesign });
vm.runInNewContext(storeCompiled, storeSandbox);
const designStore = storeSandbox.exports;
const store = designStore;

test('local language checks detect only explicit spacing and repetition rules', () => {
  const found = tools.checkLocalLanguage('This is is a test  , yes.', 'en');
  assert.deepEqual(Array.from(found, (item) => item.rule), ['repeated-word', 'double-space', 'space-before-punctuation']);
  assert.equal(Array.from(tools.checkLocalLanguage('This is is a test.', 'off')).length, 0);
});

test('manual chapter snapshots retain the captured chapter and metadata', () => {
  const project = store.makeBookProject({ title: 'Revision QA', subtitle: '', author: 'QA', genre: 'novel', language: 'en' });
  const chapter = { ...project.chapters[0], title: 'First pass', html: '<p>Draft with <em>format</em>.</p>', summary: 'summary', notes: 'notes', status: 'writing' };
  const snapshot = tools.makeChapterSnapshot(project.id, 4, chapter, { id: 'snapshot-1', label: 'First pass', note: 'before edits' });
  const validated = store.validateBookProject({ ...project, chapters: [chapter], revisionStudio: { version: 1, proofingLanguage: 'en', snapshots: [snapshot] } });
  assert.equal(validated.schemaVersion, 2);
  assert.equal(validated.revisionStudio.snapshots[0].chapter.html, chapter.html);
  assert.equal(validated.revisionStudio.snapshots[0].sourceRevision, 4);
});

test('semantic compare distinguishes text changes, formatting and unchanged blocks', () => {
  assert.deepEqual(Array.from(tools.compareChapterHtml('<p>same</p>', '<p>same</p>'), (row) => row.kind), ['same']);
  assert.deepEqual(Array.from(tools.compareChapterHtml('<p><strong>same</strong></p>', '<p>same</p>'), (row) => row.kind), ['format']);
  assert.deepEqual(Array.from(tools.compareChapterHtml('<p>old words</p>', '<p>new words</p>'), (row) => row.kind), ['changed']);
  assert.deepEqual(Array.from(tools.compareChapterHtml('<p>one</p><p>two</p>', '<p>one</p><p>three</p>'), (row) => row.kind), ['same', 'changed']);
  assert.deepEqual(Array.from(tools.compareChapterHtml('<p><img src="data:image/png;base64,AAAA"></p>', '<p><img src="data:image/png;base64,BBBB"></p>'), (row) => row.kind), ['format']);
  const wordChanges = tools.countRevisionWordChanges('Elena vede farul și marea.', 'Elena vede farul luminos.');
  assert.equal(wordChanges.added, 1);
  assert.equal(wordChanges.removed, 2);
  assert.equal(tools.countRevisionWords("Don't stop 42 — încă un cuvânt"), 6);
});

test('local language suggestions retain Unicode fragment ranges for safe explicit apply', () => {
  const suggestion = Array.from(tools.checkLocalLanguage('Și și, așteaptă  aici !', 'ro'));
  assert.equal(suggestion.length, 3);
  for (const item of suggestion) assert.equal('Și și, așteaptă  aici !'.slice(item.start, item.end), item.original);
  assert.equal(suggestion.find((item) => item.rule === 'repeated-word')?.replacement, 'Și');
});

test('native .spb JSON roundtrip keeps revision snapshots and local language preference', async () => {
  const project = store.makeBookProject({ title: 'Revision Export QA', subtitle: '', author: 'QA', genre: 'novel', language: 'ro' });
  const chapter = { ...project.chapters[0], html: '<p>Saved text</p>' };
  const snapshot = tools.makeChapterSnapshot(project.id, 7, chapter, { id: 'snapshot-export', kind: 'safety', label: 'Before restore', note: 'QA safety version' });
  const blob = await store.exportBookProject({ ...project, chapters: [chapter], revisionStudio: { version: 1, proofingLanguage: 'ro', snapshots: [snapshot] } });
  const restored = store.validateBookProject(JSON.parse(await blob.text()));
  assert.equal(restored.schemaVersion, 2);
  assert.equal(restored.revisionStudio.proofingLanguage, 'ro');
  assert.equal(restored.revisionStudio.snapshots[0].kind, 'safety');
  assert.equal(restored.revisionStudio.snapshots[0].chapter.html, '<p>Saved text</p>');
});

test('duplicating a project remaps snapshot project and chapter references', () => {
  const project = store.makeBookProject({ title: 'Revision Copy QA', subtitle: '', author: 'QA', genre: 'novel', language: 'en' });
  const chapter = project.chapters[0];
  const snapshot = tools.makeChapterSnapshot(project.id, 1, chapter, { id: 'snapshot-copy' });
  const copy = store.duplicateBookProject({ ...project, revisionStudio: { version: 1, proofingLanguage: 'auto', snapshots: [snapshot] } }, 'Copy');
  assert.notEqual(copy.id, project.id);
  assert.notEqual(copy.chapters[0].id, chapter.id);
  assert.equal(copy.revisionStudio.snapshots[0].projectId, copy.id);
  assert.equal(copy.revisionStudio.snapshots[0].chapterId, copy.chapters[0].id);
  assert.equal(copy.revisionStudio.snapshots[0].chapter.id, copy.chapters[0].id);
});

test('revision snapshot references must belong to this project and an existing chapter', () => {
  const project = store.makeBookProject({ title: 'Revision Validation QA', subtitle: '', author: 'QA', genre: 'novel', language: 'en' });
  const snapshot = tools.makeChapterSnapshot(project.id, 0, project.chapters[0], { id: 'snapshot-invalid' });
  assert.throws(() => store.validateBookProject({ ...project, revisionStudio: { version: 1, proofingLanguage: 'auto', snapshots: [{ ...snapshot, projectId: 'other' }] } }), /book-revision-invalid/);
  assert.throws(() => store.validateBookProject({ ...project, revisionStudio: { version: 1, proofingLanguage: 'auto', snapshots: [{ ...snapshot, chapterId: 'missing', chapter: { ...snapshot.chapter, id: 'missing' } }] } }), /book-revision-invalid/);
});

test('book design uses canonical micrometers and locale-safe mm/inch input', () => {
  assert.equal(designTools.mmToUm(152.4), 152400);
  assert.equal(designTools.inchToUm(6), 152400);
  assert.equal(designTools.ptToMm(72), 25.4);
  assert.equal(designTools.parseLocalizedPhysical('152,4', 'mm', 'ro'), 152400);
  assert.equal(designTools.parseLocalizedPhysical('6', 'in', 'en'), 152400);
  assert.equal(designTools.formatLocalizedPhysical(152400, 'mm', 'ro'), '152,4');
  let value = 152400;
  for (let index = 0; index < 20; index++) value = designTools.parseLocalizedPhysical(designTools.formatLocalizedPhysical(value, 'in', 'en'), 'in', 'en');
  assert.equal(value, 152400);
});

test('book design preset catalog contains distinct common trim sizes', () => {
  const presets = designTools.BOOK_FORMAT_PRESETS;
  assert.ok(presets.length >= 15);
  assert.equal(new Set(presets.map((item) => item.id)).size, presets.length);
  assert.equal(presets.find((item) => item.id === 'letter').widthUm, 215900);
  assert.equal(presets.find((item) => item.id === 'mass-market').heightUm, 174498);
});

test('book design geometry mirrors inner and outer margins and matches the kit example', () => {
  const design = structuredClone(designTools.DEFAULT_PUBLICATION_DESIGN);
  Object.assign(design, { trimWidthUm: 130000, trimHeightUm: 200000 });
  design.margins = { innerUm: 18000, outerUm: 16000, topUm: 18000, bottomUm: 20000 };
  design.extraGutterUm = 4000;
  design.bleed = { innerUm: 0, outerUm: 3000, topUm: 3000, bottomUm: 3000 };
  const recto = designTools.calculateBookDesignGeometry(design, 'recto');
  const verso = designTools.calculateBookDesignGeometry(design, 'verso');
  assert.equal(recto.textWidthUm, 92000);
  assert.equal(recto.textHeightUm, 162000);
  assert.equal(recto.extendedWidthUm, 133000);
  assert.equal(recto.extendedHeightUm, 206000);
  assert.equal(recto.textXUm, 22000);
  assert.equal(verso.textXUm, 16000);
  assert.equal(designTools.getBookDesignErrors(design).length, 0);
});

test('book design validation rejects invalid physical sizes and .spb roundtrip preserves design and manuscript', async () => {
  const bad = structuredClone(designTools.DEFAULT_PUBLICATION_DESIGN);
  bad.trimWidthUm = Number.POSITIVE_INFINITY;
  assert.throws(() => designTools.validatePublicationDesign(bad), /book-publication-design-invalid/u);
  bad.trimWidthUm = 148000; bad.margins.innerUm = 149000;
  assert.throws(() => designTools.validatePublicationDesign(bad), /book-publication-design-invalid/u);
  const project = designStore.makeBookProject({ title: 'Book Design QA', subtitle: '', author: 'QA', genre: 'novel', language: 'ro' });
  project.chapters[0].html = '<p>Manuscris păstrat</p>';
  project.publicationDesign = structuredClone(designTools.DEFAULT_PUBLICATION_DESIGN);
  project.publicationDesign.trimWidthUm = 152400;
  project.publicationDesign.trimHeightUm = 228600;
  const blob = await designStore.exportBookProject(project);
  const restored = designStore.validateBookProject(JSON.parse(await blob.text()));
  assert.equal(restored.publicationDesign.trimWidthUm, 152400);
  assert.equal(restored.publicationDesign.trimHeightUm, 228600);
  assert.equal(restored.chapters[0].html, '<p>Manuscris păstrat</p>');
  assert.equal(restored.schemaVersion, 2);
  assert.equal(designStore.validateBookProject({ ...project, publicationDesign: undefined }).publicationDesign, undefined);
  assert.throws(() => designTools.validatePublicationDesign({ version: 1, trimWidthUm: 148000 }), /book-publication-design-invalid/u);
});
