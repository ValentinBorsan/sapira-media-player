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
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, require, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const tools = loadTsModule('src/desk/books/manuscriptTools.ts');

test('splitHtmlIntoImportedChapters splits DOCX/ODT HTML on H1 boundaries and preserves preamble', () => {
  const html = '<p>Prefață</p><h1>Capitolul 1</h1><p>Text 1</p><h1>Capitolul 2</h1><p>Text 2</p>';
  const chapters = tools.splitHtmlIntoImportedChapters(html, 'Introducere');
  assert.equal(chapters.length, 3);
  assert.equal(chapters[0].title, 'Introducere');
  assert.equal(chapters[1].title, 'Capitolul 1');
  assert.equal(chapters[2].title, 'Capitolul 2');
  assert.ok(chapters[1].html.includes('Text 1'));
  assert.ok(chapters[2].html.includes('Text 2'));
});

test('applySmartTypographyHtml formats Romanian & Italian quotes, dialogue dashes, ellipsis & spaces without touching HTML attributes', () => {
  const ro = tools.applySmartTypographyHtml('<p data-id="x">- "Buna  ziua..."  spuse el !</p>', 'ro');
  assert.ok(ro.html.includes('data-id="x"'), 'HTML attributes must stay untouched');
  assert.equal(ro.html, '<p data-id="x">— „Buna ziua…” spuse el!</p>');

  const it = tools.applySmartTypographyHtml('<p>"Ciao" -- disse.</p>', 'it');
  assert.equal(it.html, '<p>«Ciao» — disse.</p>');
});

test('findBookWideMatches and replaceBookWideLiteral update all chapters safely outside HTML tags', () => {
  const chapters = [
    { id: 'c1', title: 'Cap 1', order: 0, html: '<p class="Elena">Elena a plecat cu Elena.</p>', status: 'draft', summary: '', notes: '', updatedAt: 0 },
    { id: 'c2', title: 'Cap 2', order: 1, html: '<p>Elena s-a întors.</p>', status: 'draft', summary: '', notes: '', updatedAt: 0 },
  ];
  const found = tools.findBookWideMatches(chapters, 'Elena', true);
  assert.equal(found.total, 3);
  assert.equal(found.perChapter.length, 2);

  const replaced = tools.replaceBookWideLiteral(chapters, 'Elena', 'Maria', true);
  assert.equal(replaced.replacedCount, 3);
  assert.equal(replaced.affectedChapters, 2);
  assert.equal(replaced.chapters[0].html, '<p class="Elena">Maria a plecat cu Maria.</p>');
  assert.equal(replaced.chapters[1].html, '<p>Maria s-a întors.</p>');
});

test('makeFootnoteMarkerHtml and extractChapterFootnotes roundtrip numbered footnotes with special characters', () => {
  const marker1 = tools.makeFootnoteMarkerHtml(1, 'Nota "editorială" & detalii.');
  const marker2 = tools.makeFootnoteMarkerHtml(2, 'Sursa: arhiva 1924.');
  const html = `<p>Text principal${marker1} continuă${marker2}</p>`;
  const extracted = tools.extractChapterFootnotes(html);
  assert.equal(extracted.length, 2);
  assert.deepEqual(extracted[0], { number: 1, text: 'Nota "editorială" & detalii.' });
  assert.deepEqual(extracted[1], { number: 2, text: 'Sursa: arhiva 1924.' });
});
