import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/utils/fontLoader.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const sandbox = { exports: {}, indexedDB: undefined, TextDecoder, TextEncoder, DecompressionStream, Blob, Response };
vm.runInNewContext(compiled, sandbox);

test('font metadata reads real family, style and variable axes from an OpenType file', async () => {
  const data = fs.readFileSync(new URL('./fixtures/fonts/inter_variable.ttf', import.meta.url));
  const metadata = await sandbox.exports.readFontMetadata(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), 'unknown.ttf');
  assert.equal(metadata.family, 'Inter');
  assert.ok(metadata.fullName.includes('Inter'));
  assert.ok(metadata.axes.some((axis) => axis.tag === 'wght'));
  assert.equal(metadata.format, 'ttf');
});

test('import metadata rejects non-font and over-limit data before parsing', async () => {
  await assert.rejects(() => sandbox.exports.readFontMetadata(new ArrayBuffer(16), 'bad.ttf'), /font-size/);
  const fake = Buffer.alloc(1024);
  await assert.rejects(() => sandbox.exports.readFontMetadata(fake.buffer.slice(fake.byteOffset, fake.byteOffset + fake.byteLength), 'fake.ttf'), /font-format/);
});

test('filename fallback removes common subset and style suffixes', () => {
  assert.equal(sandbox.exports.inferFontFamilyFromFile('outfit-latin-wght.woff2'), 'Outfit');
  assert.equal(sandbox.exports.inferFontFamilyFromFile('instrument-serif-latin-400-italic.woff2'), 'Instrument Serif');
});
