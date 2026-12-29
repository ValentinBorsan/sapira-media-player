import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const zipSource = fs.readFileSync(new URL('../src/utils/officeWriter.ts', import.meta.url), 'utf8');
const zipJs = ts.transpileModule(zipSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const zipSandbox = { exports: {}, TextEncoder, Uint8Array, DataView };
vm.runInNewContext(zipJs, zipSandbox);
const buildStoredZipArchive = zipSandbox.exports.buildStoredZipArchive;
const source = fs.readFileSync(new URL('../src/desk/books/publishingExport.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const sandbox = { exports: {}, TextEncoder, Uint8Array, DataView, require: (id) => id.includes('officeWriter') ? { buildStoredZipArchive } : { sanitizeBookHtml: (html) => html } };
vm.runInNewContext(js, sandbox);
const publishing = sandbox.exports;

function entriesOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Map(); let offset = 0;
  while (view.getUint32(offset, true) === 0x04034b50) {
    const size = view.getUint32(offset + 18, true); const nameLen = view.getUint16(offset + 26, true); const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30; const dataStart = nameStart + nameLen + extraLen;
    const name = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLen));
    out.set(name, bytes.subarray(dataStart, dataStart + size)); offset = dataStart + size;
  }
  return out;
}

test('EPUB language preserves BCP-47 region and maps entered language names', () => {
  assert.equal(publishing.normalizeEpubLanguage('ro'), 'ro');
  assert.equal(publishing.normalizeEpubLanguage('pt-BR'), 'pt-BR');
  assert.equal(publishing.normalizeEpubLanguage('Română'), 'ro');
  assert.equal(publishing.normalizeEpubLanguage('unmapped language'), null);
});

test('EPUB OCF package stores mimetype first and preserves Unicode metadata and chapter order', () => {
  const image = { path: `images/${'a'.repeat(64)}.png`, mediaType: 'image/png', bytes: new Uint8Array([137,80,78,71]), alt: 'Copertă' };
  const epub = publishing.buildEpubPackage({ projectId: 'qa-id', title: 'Lumina Și Farul', author: 'Autor QA', language: 'ro', modified: '2026-12-28T08:00:00Z', chapters: [{ id: 'c1', title: 'Întâi', html: '<p>Șiță &amp; text</p>' }, { id: 'c2', title: 'Apoi', html: '<p>Ultimul</p>' }], images: [image], coverPath: image.path });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sapira-epub-'));
  try {
    const file = path.join(temp, 'qa.epub');
    fs.writeFileSync(file, epub);
    if (fs.existsSync('/usr/bin/unzip')) {
      assert.match(execFileSync('/usr/bin/unzip', ['-t', file], { encoding: 'utf8' }), /No errors detected/);
    } else if (process.platform === 'win32') {
      execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [IO.Compression.ZipFile]::OpenRead('${file.replace(/'/g, "''")}'); $n = $z.Entries.Count; $z.Dispose(); if ($n -lt 4) { throw 'invalid-zip' }`]);
    }
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  const entries = entriesOf(epub);
  assert.equal([...entries.keys()][0], 'mimetype');
  assert.equal(new TextDecoder().decode(entries.get('mimetype')), 'application/epub+zip');
  assert.ok(entries.has('META-INF/container.xml'));
  assert.ok(entries.has('EPUB/package.opf'));
  assert.ok(entries.has('EPUB/nav.xhtml'));
  assert.ok(entries.has(`EPUB/${image.path}`));
  const opf = new TextDecoder().decode(entries.get('EPUB/package.opf'));
  assert.match(opf, /<dc:title>Lumina Și Farul<\/dc:title>/);
  assert.match(opf, /href="text\/chapter-0001.xhtml"/);
  assert.match(opf, /href="text\/chapter-0002.xhtml"/);
  assert.match(opf, /properties="cover-image"/);
  const nav = new TextDecoder().decode(entries.get('EPUB/nav.xhtml'));
  assert.match(nav, /href="text\/chapter-0001.xhtml"/);
});

test('EPUB builder rejects unsafe image paths and missing cover assets', () => {
  const base = { projectId: 'qa', title: 'QA', author: '', language: 'en', modified: '2026-12-28T08:00:00Z', chapters: [{ id: 'c1', title: 'One', html: '<p>Text</p>' }], images: [] };
  assert.throws(() => publishing.buildEpubPackage({ ...base, images: [{ path: '../escape.png', mediaType: 'image/png', bytes: new Uint8Array([1]), alt: '' }] }), /epub-image-invalid/);
  assert.throws(() => publishing.buildEpubPackage({ ...base, coverPath: `images/${'b'.repeat(64)}.png` }), /epub-cover-reference-invalid/);
});
