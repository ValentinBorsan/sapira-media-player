import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/desk/books/coverDesign.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const sandbox = { exports: {}, structuredClone };
vm.runInNewContext(js, sandbox);
const cover = sandbox.exports;

test('cover spread geometry uses physical dimensions and does not add bleed between panels', () => {
  const design = { ...cover.DEFAULT_COVER_DESIGN, mode: 'wrap', spine: { ...cover.DEFAULT_COVER_DESIGN.spine, widthMm: 3 }, bleed: { leftMm: 3, rightMm: 3, topMm: 3, bottomMm: 3 } };
  const geometry = cover.coverGeometry(130, 200, design);
  assert.deepEqual(JSON.parse(JSON.stringify(geometry)), { widthMm: 269, heightMm: 206, back: { xMm: 3, yMm: 3, widthMm: 130, heightMm: 200 }, spine: { xMm: 133, yMm: 3, widthMm: 3, heightMm: 200 }, front: { xMm: 136, yMm: 3, widthMm: 130, heightMm: 200 } });
});

test('zero and asymmetric bleed and zero-width spine remain valid geometry', () => {
  const design = { ...cover.DEFAULT_COVER_DESIGN, mode: 'wrap', spine: { ...cover.DEFAULT_COVER_DESIGN.spine, widthMm: 0 }, bleed: { leftMm: 0, rightMm: 4, topMm: 2, bottomMm: 0 } };
  const geometry = cover.coverGeometry(100, 180, design);
  assert.equal(geometry.widthMm, 204);
  assert.equal(geometry.heightMm, 182);
  assert.equal(geometry.front.xMm, 100);
  assert.equal(geometry.back.xMm, 0);
});

test('cover design validates stable layer ids and rejects invalid geometry', () => {
  const text = { id: 'layer-1', name: 'Titlu', kind: 'text', panel: 'front', visible: true, locked: false, xMm: 1, yMm: 2, widthMm: 60, heightMm: 12, rotation: 0, opacity: 1, text: 'Șiță', binding: 'free' };
  assert.equal(cover.validateCoverDesign({ ...cover.DEFAULT_COVER_DESIGN, layers: [text] }).layers[0].id, 'layer-1');
  assert.throws(() => cover.validateCoverDesign({ ...cover.DEFAULT_COVER_DESIGN, layers: [{ ...text, widthMm: -1 }] }), /book-cover-layer-invalid/);
  assert.throws(() => cover.validateCoverDesign({ ...cover.DEFAULT_COVER_DESIGN, bleed: { leftMm: -1, rightMm: 0, topMm: 0, bottomMm: 0 } }), /book-cover-bleed-invalid/);
});
