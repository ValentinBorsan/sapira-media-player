import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const compile = (relPath) =>
  ts.transpileModule(fs.readFileSync(new URL(relPath, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

const scanExports = {};
new Function('exports', 'require', compile('../src/desk/scan/scanModel.ts'))(scanExports, () => ({}));
const scan = scanExports;

function makePngBytes(width, height, withPhysDpi = null) {
  const chunks = [];
  const pushChunk = (type, data) => {
    const buf = Buffer.alloc(12 + data.length);
    buf.writeUInt32BE(data.length, 0);
    buf.write(type, 4, 'ascii');
    data.copy(buf, 8);
    chunks.push(buf);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  pushChunk('IHDR', ihdr);
  if (withPhysDpi) {
    const phys = Buffer.alloc(9);
    const ppm = Math.round(withPhysDpi / 0.0254);
    phys.writeUInt32BE(ppm, 0);
    phys.writeUInt32BE(ppm, 4);
    phys[8] = 1;
    pushChunk('pHYs', phys);
  }
  pushChunk('IEND', Buffer.alloc(0));
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ...chunks]));
}

function makeMinimalJpeg(width, height, dpi = 300) {
  const app0 = Buffer.from([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, // JFIF\0
    0x01, 0x01, 0x01,             // units = DPI
    (dpi >> 8) & 0xff, dpi & 0xff,
    (dpi >> 8) & 0xff, dpi & 0xff,
    0x00, 0x00,
  ]);
  const sof0 = Buffer.from([
    0xff, 0xc0, 0x00, 0x0b,
    0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
  ]);
  return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof0, Buffer.from([0xff, 0xd9])]));
}

test('S1 magic-byte sniffer validates PNG/JPEG/PDF, reads declared vs unknown DPI, and blocks bombs/encrypted/corrupt files', () => {
  const pngDeclared = scan.sniffAndValidateScanBytes(makePngBytes(1200, 1600, 300));
  assert.equal(pngDeclared.mime, 'image/png');
  assert.equal(pngDeclared.pixelWidth, 1200);
  assert.equal(pngDeclared.pixelHeight, 1600);
  assert.equal(pngDeclared.dpi.provenance, 'declared');
  assert.equal(pngDeclared.dpi.x, 300);

  const pngUnknown = scan.sniffAndValidateScanBytes(makePngBytes(800, 600, null));
  assert.equal(pngUnknown.dpi.provenance, 'unknown');
  assert.equal(pngUnknown.dpi.x, null);

  assert.throws(() => scan.sniffAndValidateScanBytes(makePngBytes(20000, 20000)), (err) => err.code === 'scan-decode-bomb');

  const jpg = scan.sniffAndValidateScanBytes(makeMinimalJpeg(1000, 1400, 200));
  assert.equal(jpg.mime, 'image/jpeg');
  assert.equal(jpg.pixelWidth, 1000);
  assert.equal(jpg.pixelHeight, 1400);
  assert.equal(jpg.dpi.x, 200);
  assert.equal(jpg.dpi.provenance, 'declared');

  const validPdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n');
  assert.equal(scan.sniffAndValidateScanBytes(validPdf).mime, 'application/pdf');

  const encryptedPdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF\n');
  assert.throws(() => scan.sniffAndValidateScanBytes(encryptedPdf), (err) => err.code === 'scan-pdf-encrypted');

  const truncatedPdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Type /Catalog >>');
  assert.throws(() => scan.sniffAndValidateScanBytes(truncatedPdf), (err) => err.code === 'scan-pdf-corrupt');

  const disguised = new TextEncoder().encode('Not a real PDF or JPEG');
  assert.throws(() => scan.sniffAndValidateScanBytes(disguised), (err) => err.code === 'scan-unsupported-format');

  assert.equal(scan.sanitizeScanFileName('../../etc/passwd.png'), 'passwd.png');
});

test('S1 4-page synthetic fixture (3p PDF + 1 JPEG) supports rotate, reorder, duplicate, remove & preserves immutable source assets', () => {
  let session = scan.createEmptyScanSession('QA S1 Fixture', 'qa-s1-session');
  const pdfAsset = {
    id: 'asset-pdf-1',
    fileName: 'contract.pdf',
    mime: 'application/pdf',
    byteLength: 10240,
    sha256: 'a'.repeat(64),
    pdfPageCount: 3,
    dpi: { x: null, y: null, provenance: 'unknown' },
    importedAt: 1000,
  };
  const jpgAsset = {
    id: 'asset-jpg-1',
    fileName: 'receipt.jpg',
    mime: 'image/jpeg',
    byteLength: 4096,
    sha256: 'b'.repeat(64),
    pixelWidth: 1000,
    pixelHeight: 1400,
    dpi: { x: 300, y: 300, provenance: 'declared' },
    importedAt: 1001,
  };

  let res = scan.appendPagesToSession(session, pdfAsset, [
    { id: 'p1', sourcePageIndex: 0, originalGeometry: { pdfBoxPt: { width: 595, height: 842 } } },
    { id: 'p2', sourcePageIndex: 1, originalGeometry: { pdfBoxPt: { width: 595, height: 842 } } },
    { id: 'p3', sourcePageIndex: 2, originalGeometry: { pdfBoxPt: { width: 595, height: 842 } } },
  ]);
  session = res.session;
  res = scan.appendPagesToSession(session, jpgAsset, [
    { id: 'p4', sourcePageIndex: 0, originalGeometry: { widthPx: 1000, heightPx: 1400 } },
  ]);
  session = res.session;
  assert.deepEqual(session.orderedPageIds, ['p1', 'p2', 'p3', 'p4']);

  // Rotate p2 90° CW twice -> 180°, then CCW -> 90°
  session = scan.rotateScanPage(session, 'p2', 90);
  session = scan.rotateScanPage(session, 'p2', 90);
  session = scan.rotateScanPage(session, 'p2', -90);
  assert.equal(session.pages.p2.editRecipe.rotateDeg, 90);

  // Reorder p4 to front
  session = scan.reorderScanPages(session, 'p4', 'p1');
  assert.deepEqual(session.orderedPageIds, ['p4', 'p1', 'p2', 'p3']);

  // Duplicate p4 (new stable ID, shares immutable SourceAsset without duplicating asset ref)
  const dup = scan.duplicateScanPage(session, 'p4', 'p4-copy');
  session = dup.session;
  assert.deepEqual(session.orderedPageIds, ['p4', 'p4-copy', 'p1', 'p2', 'p3']);
  assert.equal(session.pages['p4-copy'].sourceRef, 'asset-jpg-1');
  assert.equal(session.sourceAssetRefs.length, 2);

  // Remove p4-copy and p4 -> immutable SourceAsset still preserved in session.assets
  session = scan.removeScanPage(session, 'p4-copy');
  session = scan.removeScanPage(session, 'p4');
  assert.deepEqual(session.orderedPageIds, ['p1', 'p2', 'p3']);
  assert.equal(session.assets['asset-jpg-1'].sha256, 'b'.repeat(64));

  // Roundtrip persistence validation
  const restored = scan.validateScanSession(JSON.parse(JSON.stringify(session)));
  assert.deepEqual(restored.orderedPageIds, ['p1', 'p2', 'p3']);
  assert.equal(restored.pages.p2.editRecipe.rotateDeg, 90);
  assert.equal(restored.assets['asset-pdf-1'].sha256, 'a'.repeat(64));

  // Orphan page rejected on recovery
  const broken = JSON.parse(JSON.stringify(session));
  delete broken.assets['asset-pdf-1'];
  assert.throws(() => scan.validateScanSession(broken), (err) => err.code === 'scan-invalid-session');
});
