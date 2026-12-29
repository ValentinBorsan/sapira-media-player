import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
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

const spb = loadTsModule('electron/spbActivation.ts');

test('SPB document icon assets exist with valid ICNS, multi-size ICO, and transparent RGBA PNGs', () => {
  const icns = fs.readFileSync(path.join(ROOT, 'build/spb-document.icns'));
  assert.equal(icns.subarray(0, 4).toString('ascii'), 'icns');
  assert.ok(icns.byteLength > 50_000);

  const ico = fs.readFileSync(path.join(ROOT, 'build/spb-document.ico'));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1); // ICO type
  assert.ok(ico.readUInt16LE(4) >= 4, 'ICO should contain multiple sizes');

  for (const size of [16, 24, 32, 48, 64, 96, 128, 256, 512, 1024]) {
    const png = fs.readFileSync(path.join(ROOT, `build/spb-icons/spb-document-${size}.png`));
    assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
    assert.equal(png.readUInt32BE(16), size, `width mismatch for ${size}`);
    assert.equal(png.readUInt32BE(20), size, `height mismatch for ${size}`);
    assert.equal(png[25], 6, `expected RGBA alpha channel for ${size}px PNG`);
  }

  // UI and AppX copies
  assert.ok(fs.existsSync(path.join(ROOT, 'public/icons/spb-document-32.png')));
  assert.ok(fs.existsSync(path.join(ROOT, 'public/icons/spb-document-64.png')));
  assert.ok(fs.existsSync(path.join(ROOT, 'build/appx/spb-document.scale-100.png')));
  assert.ok(fs.existsSync(path.join(ROOT, 'build/appx/spb-document.scale-200.png')));
  assert.ok(fs.existsSync(path.join(ROOT, 'build/appx/spb-document.scale-400.png')));
});

test('electron-builder.json and NSIS hook declare canonical UTI, ProgID, per-user HKCU OpenWith, and keep appId intact', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'electron-builder.json'), 'utf8'));
  assert.equal(cfg.appId, 'org.sapira.mediaplayer');
  assert.equal(cfg.nsis.perMachine, false);

  const spbAssoc = cfg.fileAssociations.find((a) => a.ext === 'spb');
  assert.ok(spbAssoc);
  assert.equal(spbAssoc.name, 'Sapira Books Project');
  assert.equal(spbAssoc.icon, 'spb-document');
  assert.equal(spbAssoc.mimeType, 'application/vnd.sapiraplayer.spb');
  assert.equal(spbAssoc.role, 'Editor');

  const utis = cfg.mac?.extendInfo?.UTExportedTypeDeclarations || [];
  const spbUti = utis.find((u) => u.UTTypeIdentifier === 'com.sapiraplayer.books.project');
  assert.ok(spbUti);
  assert.deepEqual(spbUti.UTTypeConformsTo, ['public.data', 'public.content']);
  assert.equal(spbUti.UTTypeIconFile, 'spb-document.icns');
  assert.deepEqual(spbUti.UTTypeTagSpecification['public.filename-extension'], ['spb']);

  const nsh = fs.readFileSync(path.join(ROOT, 'build/installer/sapira-welcome.nsh'), 'utf8');
  const nshCode = nsh.split('\n').filter((l) => !l.trim().startsWith(';')).join('\n');
  assert.ok(nshCode.includes('HKCU "Software\\Classes\\Sapira.Books.Project"'));
  assert.ok(nshCode.includes('OpenWithProgids'));
  assert.ok(nshCode.includes('"%1"'));
  assert.ok(!nshCode.includes('UserChoice'), 'Must never touch Windows UserChoice hash');
  assert.ok(nshCode.includes('customUnInstall'));
});

test('extractSapiraBookPathsFromArgv, SpbOpenQueue, and readValidatedSapiraBookFile handle cold/warm/Unicode/invalid inputs safely', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sapira-spb-test-'));
  try {
    // 1. argv parsing with spaces, Romanian diacritics, switches, duplicates, relative paths
    const extracted = spb.extractSapiraBookPathsFromArgv(
      [
        '/Applications/Sapira Media Player.app/Contents/MacOS/Sapira Media Player',
        '--desk',
        '"Poveste cu Țară și Știință.spb"',
        'Poveste cu Țară și Știință.spb',
        'UPPERCASE.SPB',
        'unrelated-movie.mp4',
        '-psn_0_12345',
      ],
      tmpDir,
    );
    assert.equal(extracted.length, 2);
    assert.equal(extracted[0], path.join(tmpDir, 'Poveste cu Țară și Știință.spb'));
    assert.equal(extracted[1], path.join(tmpDir, 'UPPERCASE.SPB'));

    // 2. FIFO queue with deduplication
    const q = new spb.SpbOpenQueue();
    assert.equal(q.enqueue(extracted[0]), true);
    assert.equal(q.enqueue(extracted[0]), false);
    assert.equal(q.enqueue(path.join(tmpDir, 'video.mp4')), false);
    assert.equal(q.enqueue(extracted[1]), true);
    assert.equal(q.size, 2);
    const drained = q.drain();
    assert.deepEqual(drained, extracted);
    assert.equal(q.size, 0);

    // 3. Validated local file reader: valid, empty, oversized, missing, directory
    const validPath = path.join(tmpDir, 'valid book.spb');
    const sampleJson = JSON.stringify({ format: 'sapira-book', version: 2, title: 'Test' });
    fs.writeFileSync(validPath, sampleJson, 'utf8');
    const okRes = await spb.readValidatedSapiraBookFile(validPath);
    assert.ok(okRes && okRes.bytes);
    assert.equal(okRes.name, 'valid book.spb');
    assert.equal(Buffer.from(okRes.bytes).toString('utf8'), sampleJson);

    const emptyPath = path.join(tmpDir, 'empty.spb');
    fs.writeFileSync(emptyPath, '');
    const emptyRes = await spb.readValidatedSapiraBookFile(emptyPath);
    assert.equal(emptyRes.error, 'file-unreadable');

    const bigRes = await spb.readValidatedSapiraBookFile(validPath, 10);
    assert.equal(bigRes.error, 'file-too-large');

    const missingRes = await spb.readValidatedSapiraBookFile(path.join(tmpDir, 'missing.spb'));
    assert.equal(missingRes.error, 'file-unreadable');

    const dirRes = await spb.readValidatedSapiraBookFile(tmpDir);
    assert.equal(dirRes, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
