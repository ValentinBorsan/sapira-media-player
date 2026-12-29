import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/utils/spreadsheetEngine.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
vm.runInNewContext(compiled, { exports, Blob, TextDecoder, DataView, Uint8Array, Map, Set, Number, Math, String, RegExp, Error });

test('spreadsheet arithmetic and range formulas calculate the requested local fixture', () => {
  const rows = [
    ['Item', 'Qty', 'Price', 'Total'],
    ['Design', '2', '450', '=B2*C2'],
    ['License', '1', '190', '=B3*C3'],
    ['Total', '', '', '=SUM(D2:D3)'],
  ];
  assert.equal(exports.evaluateCell(rows[1][3], rows), '900');
  assert.equal(exports.evaluateCell(rows[2][3], rows), '190');
  assert.equal(exports.evaluateCell(rows[3][3], rows), '1090');
});

test('formula parser reports malformed, unsupported and circular formulas instead of coercing them', () => {
  assert.equal(exports.evaluateCell('=B2C2', [['', '2', '450']]), '#ERR!');
  assert.equal(exports.evaluateCell('=NOW()', [['']]), '#UNSUPPORTED!');
  assert.equal(exports.evaluateCell('=A1+1', [['=A1+1']]), '#CYCLE!');
  assert.equal(exports.evaluateCell('=1/0', [['']]), '#ERR!');
});

test('formula parser handles operator precedence, parentheses and cell references without dynamic evaluation', () => {
  const rows = [['2', '450', '=A1*(B1+50)']];
  assert.equal(exports.evaluateCell(rows[0][2], rows), '1000');
  assert.doesNotMatch(source, /\bFunction\s*\(/);
});

test('sorting row remaps keep same-row formula references and a contiguous total range valid', () => {
  const rowMap = new Map([[2, 3], [3, 2]]);
  const firstMoved = exports.remapFormulaRowReferences('=B2*C2', rowMap);
  const secondMoved = exports.remapFormulaRowReferences('=B3*C3', rowMap);
  const total = exports.remapFormulaRowReferences('=SUM(D2:D3)', rowMap);
  assert.equal(firstMoved, '=B3*C3');
  assert.equal(secondMoved, '=B2*C2');
  assert.equal(total, '=SUM(D3:D2)');
  assert.equal(exports.remapFormulaRowReferences('=SUM(D2:D3)', new Map([[2, 4], [3, 2], [4, 3]])), null);
  const sortedRows = [['Item', 'Qty', 'Price', 'Total'], ['License', '1', '190', secondMoved], ['Design', '2', '450', firstMoved], ['Sum', '', '', total]];
  assert.equal(exports.evaluateCell(sortedRows[1][3], sortedRows), '190');
  assert.equal(exports.evaluateCell(sortedRows[2][3], sortedRows), '900');
  assert.equal(exports.evaluateCell(sortedRows[3][3], sortedRows), '1090');
});

test('CSV delimiter detection handles semicolon separators and quoted commas', async () => {
  const parsed = await exports.parseSpreadsheetFile({
    name: 'local-fixture.csv',
    text: async () => 'Item;Qty;Price;Total\n"Design, full";2;450;=B2*C2\n',
  });
  assert.equal(parsed.sheets[0].rows[1][0], 'Design, full');
  assert.equal(parsed.sheets[0].rows[1][1], '2');
  assert.equal(parsed.sheets[0].rows[1][2], '450');
  assert.equal(exports.evaluateCell(parsed.sheets[0].rows[1][3], parsed.sheets[0].rows), '900');
});
