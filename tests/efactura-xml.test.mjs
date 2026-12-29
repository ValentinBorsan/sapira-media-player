import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/utils/eFacturaParser.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
vm.runInNewContext(compiled, { exports, Error, Number, Math, String, RegExp, Array });

test('invoice XML parser rejects DTDs before invoking a browser XML parser', async () => {
  await assert.rejects(
    exports.parseEFacturaXml({ text: async () => '<!DOCTYPE Invoice SYSTEM "https://example.invalid/invoice.dtd"><Invoice />' }),
    /DOCTYPE is not supported/
  );
});
