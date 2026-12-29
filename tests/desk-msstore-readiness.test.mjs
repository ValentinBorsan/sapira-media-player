import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  assert.equal(buf.readUInt32BE(0), 0x89504e47, `${filePath} must be a valid PNG`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test('Microsoft Store readiness: Desk AppX visual tiles and multi-size ICO exist with exact dimensions', () => {
  const icoPath = path.resolve('build/desk/desk-store.ico');
  assert.ok(fs.existsSync(icoPath), 'build/desk/desk-store.ico must exist');
  const ico = fs.readFileSync(icoPath);
  assert.equal(ico.readUInt16LE(0), 0, 'ICO reserved header must be 0');
  assert.equal(ico.readUInt16LE(2), 1, 'ICO type must be 1');
  assert.ok(ico.readUInt16LE(4) >= 6, 'ICO must embed at least 6 resolutions (16..256px)');

  const expectedTiles = {
    'StoreLogo.png': [50, 50],
    'Square44x44Logo.png': [44, 44],
    'SmallTile.png': [71, 71],
    'Square150x150Logo.png': [150, 150],
    'Wide310x150Logo.png': [310, 150],
    'LargeTile.png': [310, 310],
    'spb-document.scale-100.png': [48, 48],
    'spb-document.scale-200.png': [96, 96],
    'spb-document.scale-400.png': [256, 256],
  };

  for (const [name, [w, h]] of Object.entries(expectedTiles)) {
    const p = path.resolve('build/desk/appx', name);
    assert.ok(fs.existsSync(p), `Missing Desk Store asset: ${name}`);
    const dims = readPngDimensions(p);
    assert.equal(dims.width, w, `${name} width`);
    assert.equal(dims.height, h, `${name} height`);
  }
});

test('Microsoft Store readiness: electron-builder.desk.cjs produces valid AppX config with numeric version and 7 languages', () => {
  const prev = process.env.SAPIRA_DESK_MSSTORE;
  process.env.SAPIRA_DESK_MSSTORE = '1';
  const cfgPath = path.resolve('electron-builder.desk.cjs');
  delete require.cache[cfgPath];
  let cfg;
  try {
    cfg = require(cfgPath);
  } finally {
    if (prev === undefined) delete process.env.SAPIRA_DESK_MSSTORE;
    else process.env.SAPIRA_DESK_MSSTORE = prev;
    delete require.cache[cfgPath];
  }

  assert.match(cfg.extraMetadata.version, /^\d+\.\d+\.\d+$/, 'Store build version must strip prerelease tag');
  assert.equal(cfg.directories.buildResources, 'build/desk');
  assert.equal(cfg.win.icon, 'build/desk/desk-store.ico');
  assert.deepEqual(cfg.win.extraResources, []);
  assert.equal(cfg.appx.identityName, 'ValentinBorsan.SapiraDesk');
  assert.equal(cfg.appx.applicationId, 'SapiraDesk');
  assert.equal(cfg.appx.publisher, 'CN=36BE7216-3EC5-45AD-B1FE-AEDAFE09590A');
  assert.equal(cfg.appx.displayName, 'Sapira Desk');
  assert.deepEqual(cfg.appx.capabilities, ['runFullTrust']);
  for (const lang of ['en-US', 'ro-RO', 'it-IT', 'fr-FR', 'es-ES', 'de-DE', 'ar-SA']) {
    assert.ok(cfg.appx.languages.includes(lang), `appx.languages must include ${lang}`);
  }
});

test('Microsoft Store readiness: package script, CI workflow, and Store update isolation exist', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  assert.ok(typeof pkg.scripts['dist:desk:msstore'] === 'string' && pkg.scripts['dist:desk:msstore'].includes('appx'));
  assert.ok(fs.existsSync(path.resolve('.github/workflows/sapira-desk-msstore.yml')));

  const updatesSrc = fs.readFileSync(path.resolve('electron/appUpdates.ts'), 'utf8');
  assert.ok(updatesSrc.includes('isStandaloneDeskApp'));
  assert.ok(updatesSrc.includes('process.windowsStore'));
});
