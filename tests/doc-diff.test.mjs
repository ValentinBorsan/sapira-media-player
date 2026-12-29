import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/utils/docDiff.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
vm.runInNewContext(compiled, {
  exports,
  require: () => ({ parseOfficeFile: async () => ({ title: '', blocks: [] }) }),
  Int32Array,
});

test('line diff handles identical and empty documents', () => {
  const same = exports.computeLineDiff(['unu', 'doi'], ['unu', 'doi']);
  assert.equal(same.addedCount, 0);
  assert.equal(same.removedCount, 0);
  assert.equal(same.sameCount, 2);
  const empty = exports.computeLineDiff([], []);
  assert.equal(empty.lines.length, 0);
  assert.equal(empty.truncated, false);
});

test('line diff marks replacement as a removal and an addition, including Romanian diacritics', () => {
  const result = exports.computeLineDiff(['Factura în februarie'], ['Factura în martie']);
  assert.equal(result.removedCount, 1);
  assert.equal(result.addedCount, 1);
  assert.deepEqual(Array.from(result.lines, (line) => line.kind), ['removed', 'added']);
});

test('line diff supports multiple edits and reports the 800 line cap', () => {
  const result = exports.computeLineDiff(['a', 'b', 'c'], ['a', 'x', 'c', 'd']);
  assert.equal(result.removedCount, 1);
  assert.equal(result.addedCount, 2);
  const large = exports.computeLineDiff(Array(801).fill('same'), Array(801).fill('same'));
  assert.equal(large.sameCount, 800);
  assert.equal(large.truncated, true);
});
