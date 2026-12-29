import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function loadTsModule(relPath, mocks = {}) {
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
  const customRequire = (spec) => {
    if (mocks[spec]) return mocks[spec];
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const target = path.resolve(path.dirname(fullPath), spec);
      const tsPath = target.endsWith('.ts') ? target : `${target}.ts`;
      if (fs.existsSync(tsPath)) return loadTsModule(path.relative(ROOT, tsPath), mocks);
    }
    return require(spec);
  };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

// Minimal DOM stub for sanitizeBookHtml inside booksStore.ts
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement: () => ({
      innerHTML: '',
      content: { querySelectorAll: () => [] },
      style: { cssText: '', length: 0, item: () => '', getPropertyValue: () => '' },
    }),
  };
}

const coloringModel = loadTsModule('src/desk/books/coloringModel.ts');
const booksStore = loadTsModule('src/desk/books/booksStore.ts');

/** Generates a minimal structurally valid PNG header + IHDR + optional pHYs + IEND. */
function makeSyntheticPng(width, height, colorType = 6, dpi = null) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = colorType; // 6 = RGBA, 2 = RGB
  const parts = [sig, chunk('IHDR', ihdr)];
  if (dpi) {
    const phys = Buffer.alloc(9);
    const ppm = Math.round(dpi / 0.0254);
    phys.writeUInt32BE(ppm, 0);
    phys.writeUInt32BE(ppm, 4);
    phys[8] = 1;
    parts.push(chunk('pHYs', phys));
  }
  parts.push(chunk('IEND', Buffer.alloc(0)));
  return new Uint8Array(Buffer.concat(parts));
}

/** Generates a minimal JPEG with APP1 EXIF Orientation tag + SOF0 dimensions. */
function makeSyntheticJpegWithExif(width, height, orientation = 6) {
  const soi = Buffer.from([0xff, 0xd8]);
  // EXIF APP1 little-endian TIFF with 1 IFD entry (tag 0x0112 Orientation)
  const tiff = Buffer.alloc(26);
  tiff.write('II', 0, 'ascii');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4); // IFD0 at offset 8
  tiff.writeUInt16LE(1, 8); // 1 entry
  tiff.writeUInt16LE(0x0112, 10); // Orientation tag
  tiff.writeUInt16LE(3, 12); // SHORT
  tiff.writeUInt32LE(1, 14); // count
  tiff.writeUInt16LE(orientation, 18); // value
  const exifPayload = Buffer.concat([Buffer.from('Exif\0\0', 'ascii'), tiff]);
  const app1Len = Buffer.alloc(2);
  app1Len.writeUInt16BE(exifPayload.length + 2, 0);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), app1Len, exifPayload]);

  const sof0 = Buffer.alloc(13);
  sof0[0] = 0xff; sof0[1] = 0xc0;
  sof0.writeUInt16BE(11, 2);
  sof0[4] = 8;
  sof0.writeUInt16BE(height, 5);
  sof0.writeUInt16BE(width, 7);
  sof0[9] = 3; // RGB

  const eoi = Buffer.from([0xff, 0xd9]);
  return new Uint8Array(Buffer.concat([soi, app1, sof0, eoi]));
}

test('5.1 legacy literary projects remain valid without discriminator and unknown projectKind is rejected', () => {
  const legacy = booksStore.makeBookProject({
    title: 'Roman Vechi',
    subtitle: '',
    author: 'Autor',
    genre: 'novel',
    language: 'Română',
  });
  assert.equal(legacy.projectKind, undefined);
  assert.equal(booksStore.isColoringProject(legacy), false);
  const validated = booksStore.validateBookProject(legacy);
  assert.equal(validated.chapters.length, 1);

  assert.throws(
    () => booksStore.validateBookProject({ ...legacy, projectKind: 'future-interactive-3d' }),
    /book-unknown-project-kind/,
  );

  const coloring = booksStore.makeBookProject({
    projectKind: 'coloring',
    title: 'Grădina de Colorat',
    subtitle: '',
    author: 'Elena',
    genre: 'free',
    language: 'Română',
  });
  assert.equal(coloring.projectKind, 'coloring');
  assert.equal(booksStore.isColoringProject(coloring), true);
  assert.equal(coloring.chapters.length, 0);
  assert.equal(coloring.coloringStudio.materials.length, 0);
  assert.equal(coloring.publicationDesign.trimWidthUm, 210_000);
  assert.equal(coloring.publicationDesign.trimHeightUm, 297_000);
});

test('5.1 magic-byte sniffer parses PNG alpha/pHYs, EXIF rotated JPEG, and blocks SVG/PDF/corrupt/bomb', () => {
  const png = makeSyntheticPng(2400, 3200, 6, 300);
  const infoPng = coloringModel.sniffAndInspectColoringBytes(png);
  assert.equal(infoPng.mime, 'image/png');
  assert.equal(infoPng.widthPx, 2400);
  assert.equal(infoPng.heightPx, 3200);
  assert.equal(infoPng.hasAlpha, true);
  assert.equal(infoPng.colorModel, 'RGBA');
  assert.equal(infoPng.declaredDpiX, 300);

  const jpg = makeSyntheticJpegWithExif(1200, 800, 6);
  const infoJpg = coloringModel.sniffAndInspectColoringBytes(jpg);
  assert.equal(infoJpg.mime, 'image/jpeg');
  assert.equal(infoJpg.rawWidthPx, 1200);
  assert.equal(infoJpg.rawHeightPx, 800);
  assert.equal(infoJpg.widthPx, 800); // swapped due to EXIF 6
  assert.equal(infoJpg.heightPx, 1200);
  assert.equal(infoJpg.exifOrientation, 6);
  assert.equal(infoJpg.hasAlpha, false);

  assert.throws(() => coloringModel.sniffAndInspectColoringBytes(new Uint8Array(0)), /EMPTY_FILE/);
  assert.throws(() => coloringModel.sniffAndInspectColoringBytes(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), /UNSUPPORTED_FORMAT/);
  assert.throws(() => coloringModel.sniffAndInspectColoringBytes(Buffer.from('%PDF-1.7\n')), /UNSUPPORTED_FORMAT/);
  assert.throws(() => coloringModel.sniffAndInspectColoringBytes(makeSyntheticPng(15000, 15000)), /DECODE_BOMB/);
  assert.throws(() => coloringModel.sniffAndInspectColoringBytes(png.subarray(0, 20)), /CORRUPT_IMAGE/);

  // Valid WebP VP8X (1600x2000 with alpha flag 0x10)
  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0, 'ascii');
  webp.writeUInt32LE(22, 4);
  webp.write('WEBP', 8, 'ascii');
  webp.write('VP8X', 12, 'ascii');
  webp.writeUInt32LE(10, 16);
  webp[20] = 0x10; // alpha
  const wMinus1 = 1599;
  const hMinus1 = 1999;
  webp[24] = wMinus1 & 0xff; webp[25] = (wMinus1 >> 8) & 0xff; webp[26] = (wMinus1 >> 16) & 0xff;
  webp[27] = hMinus1 & 0xff; webp[28] = (hMinus1 >> 8) & 0xff; webp[29] = (hMinus1 >> 16) & 0xff;
  const infoWebp = coloringModel.sniffAndInspectColoringBytes(new Uint8Array(webp));
  assert.equal(infoWebp.mime, 'image/webp');
  assert.equal(infoWebp.widthPx, 1600);
  assert.equal(infoWebp.heightPx, 2000);
  assert.equal(infoWebp.hasAlpha, true);
});

test('5.1 hash deduplication, collections CRUD, atomic replace, diagnostics & .spb validation', async () => {
  const png1 = makeSyntheticPng(2100, 2970, 2, 300);
  const png2 = makeSyntheticPng(400, 500, 6, null);
  const sha1 = await coloringModel.sha256HexBytes(png1);
  const sha2 = await coloringModel.sha256HexBytes(png2);

  const asset1 = {
    id: `col-asset-${sha1.slice(0, 24)}`,
    sha256: sha1,
    mime: 'image/png',
    byteLength: png1.byteLength,
    rawWidthPx: 2100,
    rawHeightPx: 2970,
    widthPx: 2100,
    heightPx: 2970,
    hasAlpha: false,
    colorModel: 'RGB',
    declaredDpiX: 300,
    declaredDpiY: 300,
    dataUrl: coloringModel.bytesToDataUrl(png1, 'image/png'),
    importedAt: Date.now(),
  };
  const asset2 = {
    id: `col-asset-${sha2.slice(0, 24)}`,
    sha256: sha2,
    mime: 'image/png',
    byteLength: png2.byteLength,
    rawWidthPx: 400,
    rawHeightPx: 500,
    widthPx: 400,
    heightPx: 500,
    hasAlpha: true,
    colorModel: 'RGBA',
    declaredDpiX: null,
    declaredDpiY: null,
    dataUrl: coloringModel.bytesToDataUrl(png2, 'image/png'),
    importedAt: Date.now(),
  };

  let data = coloringModel.emptyColoringStudioData();
  const c1 = coloringModel.createColoringCollection(data, 'Animale');
  data = c1.data;

  // Add material 1 + duplicate ref sharing same bytes
  const m1 = coloringModel.addColoringMaterial(data, asset1, { originalFileName: 'Fluture_01.png', collectionId: c1.collection.id });
  data = m1.data;
  const m1Dup = coloringModel.addColoringMaterial(data, asset1, { originalFileName: 'Fluture_copie.png', collectionId: c1.collection.id });
  data = m1Dup.data;
  assert.equal(m1Dup.reusedExistingAsset, true);
  assert.equal(Object.keys(data.assets).length, 1); // zero duplicate bytes

  // Add low-res material 2
  const m2 = coloringModel.addColoringMaterial(data, asset2, { originalFileName: 'Mică_țară.png', collectionId: null });
  data = m2.data;
  assert.equal(Object.keys(data.assets).length, 2);

  // Diagnostics depend on Book Design useful area without altering assets
  const a4Design = coloringModel.makeDefaultColoringDesign('a4', 'portrait');
  const diagHigh = coloringModel.evaluateColoringDiagnostic(data.assets[m1.material.assetRef], a4Design);
  const diagLow = coloringModel.evaluateColoringDiagnostic(data.assets[m2.material.assetRef], a4Design);
  assert.equal(diagHigh.status, 'READY');
  assert.ok(diagHigh.estimatedPpiX >= 250);
  assert.equal(diagLow.status, 'ATTENTION');
  assert.ok(diagLow.codes.includes('LOW_RESOLUTION_ESTIMATE'));
  assert.ok(diagLow.codes.includes('HAS_ALPHA'));

  // Delete collection moves materials safely to Unclassified (null)
  data = coloringModel.deleteColoringCollection(data, c1.collection.id);
  assert.equal(data.collections.length, 0);
  assert.equal(data.materials.every((m) => m.collectionId === null), true);

  // Atomic replace keeps materialId stable and prunes old unreferenced asset
  const replaced = coloringModel.replaceColoringMaterialAsset(data, m2.material.id, asset1, { originalFileName: 'Mare_nouă.png' });
  assert.equal(replaced.materials.find((m) => m.id === m2.material.id).assetRef, asset1.id);
  assert.equal(Object.keys(replaced.assets).length, 1); // asset2 garbage-collected

  // Reject dangling refs & path traversal in .spb validation
  assert.throws(() => coloringModel.validateColoringStudioData({
    ...replaced,
    materials: [{ ...replaced.materials[0], assetRef: 'missing-asset' }],
  }), /book-coloring-material-invalid/);
  assert.throws(() => coloringModel.validateColoringStudioData({
    ...replaced,
    materials: [{ ...replaced.materials[0], originalFileName: '../secret.png' }],
  }), /book-coloring-material-invalid/);
});

test('5.1 120-material batch + .spb roundtrip & duplicateBookProject preserve hashes and order', async () => {
  const t0 = Date.now();
  const project = booksStore.makeBookProject({
    projectKind: 'coloring',
    title: 'Test 120 Materiale',
    subtitle: '',
    author: 'QA',
    genre: 'free',
    language: 'Română',
  });
  let data = project.coloringStudio;
  const col = coloringModel.createColoringCollection(data, 'Capitol 1');
  data = col.data;

  const basePng = makeSyntheticPng(800, 1000, 2, 300);
  const sha = await coloringModel.sha256HexBytes(basePng);
  const asset = {
    id: `col-asset-${sha.slice(0, 24)}`,
    sha256: sha,
    mime: 'image/png',
    byteLength: basePng.byteLength,
    rawWidthPx: 800,
    rawHeightPx: 1000,
    widthPx: 800,
    heightPx: 1000,
    hasAlpha: false,
    colorModel: 'RGB',
    declaredDpiX: 300,
    declaredDpiY: 300,
    dataUrl: coloringModel.bytesToDataUrl(basePng, 'image/png'),
    importedAt: Date.now(),
  };

  for (let i = 1; i <= 120; i++) {
    data = coloringModel.addColoringMaterial(data, asset, {
      originalFileName: `Planșa_${i}.png`,
      collectionId: i % 2 === 0 ? col.collection.id : null,
    }).data;
  }

  const fullProject = { ...project, coloringStudio: data };
  const roundtrip = booksStore.validateBookProject(JSON.parse(JSON.stringify(fullProject)));
  assert.equal(roundtrip.projectKind, 'coloring');
  assert.equal(roundtrip.coloringStudio.materials.length, 120);
  assert.equal(Object.keys(roundtrip.coloringStudio.assets).length, 1);
  assert.equal(roundtrip.coloringStudio.assets[asset.id].sha256, sha);

  const dup = booksStore.duplicateBookProject(roundtrip, 'Copie 120');
  assert.notEqual(dup.id, roundtrip.id);
  assert.equal(dup.projectKind, 'coloring');
  assert.equal(dup.coloringStudio.materials.length, 120);
  assert.equal(dup.coloringStudio.collections.length, 1);
  assert.notEqual(dup.coloringStudio.collections[0].id, roundtrip.coloringStudio.collections[0].id);
  assert.ok(Date.now() - t0 < 5000);
});
