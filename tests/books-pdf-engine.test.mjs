import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import test from 'node:test';
import ts from 'typescript';
import * as pdfLib from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const compile = (relPath) =>
  ts.transpileModule(fs.readFileSync(new URL(relPath, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

const designSandbox = { exports: {}, structuredClone };
vm.runInNewContext(compile('../src/desk/books/bookDesign.ts'), designSandbox);
const designMod = designSandbox.exports;

const coverSandbox = { exports: {}, structuredClone };
vm.runInNewContext(compile('../src/desk/books/coverDesign.ts'), coverSandbox);
const coverMod = coverSandbox.exports;

const layoutSandbox = { exports: {}, Intl, structuredClone, Date, require: () => designMod };
vm.runInNewContext(compile('../src/desk/books/pageLayout.ts'), layoutSandbox);
const layoutMod = layoutSandbox.exports;

const zipSandbox = { exports: {}, TextEncoder, Uint8Array, DataView };
vm.runInNewContext(compile('../src/utils/officeWriter.ts'), zipSandbox);

const pubSandbox = {
  exports: {},
  TextEncoder,
  Uint8Array,
  DataView,
  require: (id) => (id.includes('officeWriter') ? zipSandbox.exports : { sanitizeBookHtml: (h) => h }),
};
vm.runInNewContext(compile('../src/desk/books/publishingExport.ts'), pubSandbox);
const pubMod = pubSandbox.exports;

const pdfEngineExports = {};
const pdfEngineRequire = (id) => {
  if (id === 'pdf-lib') return pdfLib;
  if (id === '@pdf-lib/fontkit') return { __esModule: true, default: fontkit };
  if (id.includes('bookDesign')) return designMod;
  if (id.includes('coverDesign')) return coverMod;
  if (id.includes('publishingExport')) return pubMod;
  throw new Error(`Unexpected require in test: ${id}`);
};
new Function('exports', 'require', compile('../src/desk/books/booksPdfEngine.ts'))(pdfEngineExports, pdfEngineRequire);
const pdfEngine = pdfEngineExports;

const fontProvider = {
  async loadBundledFont(fileName) {
    const filePath = path.join(process.cwd(), 'public/fonts/pdf', fileName);
    return new Uint8Array(fs.readFileSync(filePath));
  },
};

function makeTinyPngDataUrl() {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(4, 0);
  ihdr.writeUInt32BE(4, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((4 * 3 + 1) * 4, 180);
  for (let y = 0; y < 4; y++) raw[y * 13] = 0;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

test('font permission inspector accepts bundled OFL TTF, rejects WOFF2 and restricted fsType=2', () => {
  const noto = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'public/fonts/pdf/NotoSerif-Regular.ttf')));
  const ok = pdfEngine.inspectFontEmbeddingPermissions(noto);
  assert.equal(ok.format, 'ttf');
  assert.equal(ok.fsType, 0);
  assert.equal(ok.embeddable, true);
  assert.equal(ok.restricted, false);

  const woff2 = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'public/fonts/instrument-serif-latin-400.woff2')));
  const rejectedWoff2 = pdfEngine.inspectFontEmbeddingPermissions(woff2);
  assert.equal(rejectedWoff2.format, 'woff2');
  assert.equal(rejectedWoff2.embeddable, false);

  // Patch OS/2 fsType to 2 (Restricted License) on a copy
  const restrictedCopy = new Uint8Array(noto);
  const view = new DataView(restrictedCopy.buffer);
  const numTables = view.getUint16(4, false);
  const dec = new TextDecoder('ascii');
  for (let i = 0; i < numTables; i++) {
    const off = 12 + i * 16;
    if (dec.decode(restrictedCopy.subarray(off, off + 4)) === 'OS/2') {
      const tOff = view.getUint32(off + 8, false);
      view.setUint16(tOff + 8, 2, false);
      break;
    }
  }
  const restricted = pdfEngine.inspectFontEmbeddingPermissions(restrictedCopy);
  assert.equal(restricted.restricted, true);
  assert.equal(restricted.embeddable, false);
});

test('interior print PDF writes exact A5 asymmetric MediaBox/BleedBox/TrimBox and embedded Romanian TTFs', async () => {
  const pubDesign = {
    ...designMod.DEFAULT_PUBLICATION_DESIGN,
    bleed: { innerUm: 0, outerUm: 3_000, topUm: 3_000, bottomUm: 3_000 },
    typography: {
      ...designMod.DEFAULT_PUBLICATION_DESIGN.typography,
      bodyFamily: 'Noto Serif',
      titleFamily: 'Noto Serif',
    },
  };
  const project = {
    id: 'books-pdf-qa',
    revision: 4,
    title: 'Lumina și Farul',
    author: 'Autor QA',
    language: 'ro',
    chapters: [
      { id: 'c1', title: 'Capitolul I — Începutul' },
      { id: 'c2', title: 'Capitolul II — Țărmul' },
    ],
  };
  const pngUrl = makeTinyPngDataUrl();
  const blocks = [
    { id: 'c1-h', chapterId: 'c1', title: 'Capitolul I — Începutul', text: 'Capitolul I — Începutul', kind: 'heading', zone: 'body' },
    { id: 'c1-p', chapterId: 'c1', text: 'Ștefan cel Mare și țara noastră, înțelepciune și fărâmă: Ăă Ââ Îî Șș Țț.', html: '<p><strong>Ștefan cel Mare</strong> și <em>țara noastră</em>, înțelepciune și fărâmă: Ăă Ââ Îî Șș Țț.</p>', kind: 'paragraph', zone: 'body' },
    { id: 'c1-img', chapterId: 'c1', text: '', kind: 'image', imageSrc: pngUrl, imageWidthUm: 40_000, imageHeightUm: 30_000, zone: 'body' },
    { id: 'c2-h', chapterId: 'c2', title: 'Capitolul II — Țărmul', text: 'Capitolul II — Țărmul', kind: 'heading', zone: 'body' },
    { id: 'c2-p', chapterId: 'c2', text: 'Pagina verso cu diacritice românești: ă Ă â Â î Î ș Ș ț Ț.', kind: 'paragraph', zone: 'body' },
  ];
  const measure = (text, _fam, size) => Array.from(text).length * size * 160;
  const plan = layoutMod.paginateBook({
    project,
    design: pubDesign,
    settings: layoutMod.DEFAULT_PAGE_LAYOUT,
    blocks,
    fontIdentity: 'Noto Serif:bundled',
    measureTextUm: measure,
  });
  assert.ok(plan.pages.length >= 2);
  assert.equal(plan.pages[0].parity, 'recto');
  assert.equal(plan.pages[1].parity, 'verso');

  const printResult = await pdfEngine.renderInteriorPdf({ project, plan, target: 'interior-pdf', fontProvider });
  assert.equal(printResult.postflight.ok, true);
  assert.equal(printResult.postflight.hasLangTag, true);
  assert.equal(printResult.postflight.pageCount, plan.pages.length);
  assert.ok(printResult.postflight.embeddedFontCount >= 3, 'embeds regular, italic and bold TTF subsets');
  assert.equal(printResult.postflight.toUnicodeCount, printResult.postflight.embeddedFontCount);
  assert.equal(printResult.postflight.imageCount, 1);
  assert.equal(printResult.warnings.length, 0, 'bundled Noto Serif produces zero fallback warnings');

  // Verify exact mirrored TrimBox offsets in raw PDF bytes (8.5039 pt = 3 mm)
  const latin1 = Buffer.from(printResult.bytes).toString('latin1');
  const trimBoxes = [...latin1.matchAll(/\/TrimBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/g)].map((m) => m.slice(1).map(Number));
  assert.ok(Math.abs(trimBoxes[0][0] - 0) < 0.05, 'recto left/inner bleed is 0 pt');
  assert.ok(Math.abs(trimBoxes[0][1] - 8.5039) < 0.05, 'recto bottom bleed is 3 mm');
  assert.ok(Math.abs(trimBoxes[1][0] - 8.5039) < 0.05, 'verso left/outer bleed is 3 mm');

  // Verify digital PDF strips bleed (MediaBox === TrimBox)
  const digitalResult = await pdfEngine.renderInteriorPdf({ project, plan, target: 'digital-pdf', fontProvider });
  assert.equal(digitalResult.postflight.ok, true);
  const digitalLatin1 = Buffer.from(digitalResult.bytes).toString('latin1');
  const digitalMedia = [...digitalLatin1.matchAll(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/g)][0].slice(1).map(Number);
  assert.ok(Math.abs(digitalMedia[2] - 419.5276) < 0.05, 'digital MediaBox width matches A5 trim 148 mm');
  assert.ok(Math.abs(digitalMedia[3] - 595.2756) < 0.05, 'digital MediaBox height matches A5 trim 210 mm');
});

test('cover wrap PDF renders exact wrap MediaBox/TrimBox, Romanian title, shape and clipped image', async () => {
  const pngUrl = makeTinyPngDataUrl();
  const project = {
    id: 'cover-qa',
    revision: 2,
    title: 'Șoapte de Lumină',
    subtitle: 'Ediție de colecție',
    author: 'Autor QA',
    language: 'ro',
    publicationDesign: { ...designMod.DEFAULT_PUBLICATION_DESIGN, typography: { ...designMod.DEFAULT_PUBLICATION_DESIGN.typography, titleFamily: 'Noto Serif' } },
    coverDesign: {
      ...coverMod.DEFAULT_COVER_DESIGN,
      mode: 'wrap',
      background: '#1c2d4a',
      bleed: { leftMm: 3, rightMm: 3, topMm: 3, bottomMm: 3 },
      spine: { mode: 'manual', widthMm: 12, source: 'Manual test', needsReview: false, confirmedBySupplier: false },
      layers: [
        { id: 'bg-band', name: 'Band', kind: 'shape', panel: 'front', visible: true, locked: false, xMm: 10, yMm: 10, widthMm: 128, heightMm: 40, rotation: 0, opacity: 0.9, fill: '#f5f0e7' },
        { id: 'art', name: 'Art', kind: 'image', panel: 'front', visible: true, locked: false, xMm: 20, yMm: 60, widthMm: 108, heightMm: 80, rotation: 0, opacity: 1, imageAssetId: 'img-1', fit: 'cover' },
        { id: 'title', name: 'Title', kind: 'text', panel: 'front', visible: true, locked: false, xMm: 14, yMm: 18, widthMm: 120, heightMm: 24, rotation: 0, opacity: 1, binding: 'title', text: '', fontFamily: 'Noto Serif', fontSizePt: 26, fontWeight: 700, align: 'center', fill: '#1c2d4a' },
      ],
    },
    coverAssets: { 'img-1': pngUrl },
  };
  const result = await pdfEngine.renderCoverPdf({ project, fontProvider });
  assert.equal(result.postflight.ok, true);
  assert.equal(result.postflight.pageCount, 1);
  assert.equal(result.postflight.embeddedFontCount, 1);
  assert.equal(result.postflight.imageCount, 1);
  assert.ok(result.warnings.some((w) => w.includes('provisional') || w.includes('supplier-confirmed')));
  const latin1 = Buffer.from(result.bytes).toString('latin1');
  const mb = [...latin1.matchAll(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/g)][0].slice(1).map(Number);
  // (148*2 + 12 + 6) mm = 314 mm = 890.0787 pt; (210 + 6) mm = 216 mm = 612.2835 pt
  assert.ok(Math.abs(mb[2] - 890.0787) < 0.1);
  assert.ok(Math.abs(mb[3] - 612.2835) < 0.1);
});

test('publishingPreflight reports live PDF engine capability, font status, and keeps EPUBCheck NOT_RUN', () => {
  const base = {
    id: 'p1',
    title: 'Carte',
    author: 'Autor',
    language: 'ro',
    chapters: [{ id: 'c1', title: 'Unu', html: '<p>Text</p>' }],
    publicationDesign: { ...designMod.DEFAULT_PUBLICATION_DESIGN, typography: { ...designMod.DEFAULT_PUBLICATION_DESIGN.typography, bodyFamily: 'Noto Serif', titleFamily: 'Noto Serif' } },
  };
  const checks = pubMod.publishingPreflight(base);
  assert.ok(checks.some((c) => c.code === 'PDF_ENGINE_AVAILABLE' && c.severity === 'OK'));
  assert.ok(checks.some((c) => c.code === 'PDF_FONTS_BUNDLED' && c.severity === 'OK'));
  assert.ok(checks.some((c) => c.code === 'EPUBCHECK_UNAVAILABLE' && c.severity === 'NOT_RUN'));
  assert.equal(checks.some((c) => c.code === 'PDF_EXPORTER_UNAVAILABLE'), false);

  const webpProject = { ...base, chapters: [{ id: 'c1', title: 'Unu', html: '<img src="data:image/webp;base64,AA==" alt="x" />' }] };
  const webpChecks = pubMod.publishingPreflight(webpProject);
  assert.ok(webpChecks.some((c) => c.code === 'PDF_IMAGE_FORMAT_UNSUPPORTED' && c.severity === 'BLOCKER'));
});
