import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { DOMParser as XmlDomParser } from '@xmldom/xmldom';

const source = fs.readFileSync(new URL('../src/utils/eFacturaParser.ts', import.meta.url), 'utf8');
const fixture = fs.readFileSync(new URL('./fixtures/Factura-Test-Sapira-UBL.xml', import.meta.url), 'utf8');

class DOMParser extends XmlDomParser {
  parseFromString(...args) {
    const doc = super.parseFromString(...args);
    doc.querySelector = (selector) => selector === 'parsererror' ? doc.getElementsByTagName('parsererror')[0] || null : null;
    return doc;
  }
}

const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const sandbox = { exports: {}, DOMParser };
vm.runInNewContext(compiled, sandbox);

test('Sapira UBL invoice fixture retains totals, legal IDs, line items and notes', async () => {
  const invoice = await sandbox.exports.parseEFacturaXml({ text: async () => fixture });
  assert.equal(invoice.invoiceId, 'TEST-2026-001');
  assert.equal(invoice.subtotal, '1090.00');
  assert.equal(invoice.taxTotal, '228.90');
  assert.equal(invoice.payableTotal, '1318.90');
  assert.equal(invoice.lines.length, 2);
  assert.equal(invoice.supplier.taxId, 'RO00000000');
  assert.equal(invoice.supplier.regNo, '00000000');
  assert.equal(invoice.customer.taxId, 'RO00000001');
  assert.equal(invoice.customer.regNo, '00000001');
  assert.equal(invoice.lines[0].unit, 'C62');
  assert.equal(invoice.notes.length, 2);
  assert.match(invoice.notes.join(' '), /FACTURĂ DEMONSTRATIVĂ/);
  assert.match(invoice.notes.join(' '), /Termen demonstrativ/);
});
