import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const compile = (relPath) =>
  ts.transpileModule(fs.readFileSync(new URL(relPath, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

const kdpExports = {};
new Function('exports', 'require', compile('../src/desk/books/kdpCover.ts'))(kdpExports, () => ({}));
const kdp = kdpExports;

const preflightExports = {};
new Function('exports', 'require', compile('../src/desk/books/coverPreflight.ts'))(preflightExports, (id) => {
  if (id.includes('kdpCover')) return kdp;
  return {};
});
const preflight = preflightExports;

const near = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) <= tol, `Expected ${a} ≈ ${b} (tol ${tol})`);

test('Amazon KDP eBook cover spec enforces exact 1600x2560 px (1:1.6) at 300 DPI', () => {
  assert.equal(kdp.KDP_EBOOK_SPEC.widthPx, 1600);
  assert.equal(kdp.KDP_EBOOK_SPEC.heightPx, 2560);
  assert.equal(kdp.KDP_EBOOK_SPEC.heightPx / kdp.KDP_EBOOK_SPEC.widthPx, 1.6);
});

test('Phase 4.3.1 exact numeric fixture: 148x210 mm, 96p B&W cream without intermediate rounding', () => {
  const spec = kdp.calculateKdpPaperbackSpec(148, 210, 96, 'cream');
  near(spec.spineWidthMm, 6.096);
  near(spec.totalWidthMm, 308.446);
  near(spec.totalHeightMm, 216.35);
  near(spec.bleedMm, 3.175);
  near(spec.foldStartXMm, 151.175);
  near(spec.foldEndXMm, 157.271);
  near(spec.spineMarginEachSideMm, 1.5875);
  near(spec.spineUsefulWidthMm, 2.921);
  assert.equal(spec.allowsSpineText, true);
});

test('Conservative spine text threshold: 78/79 blocked, 80/96 allowed, and all paper stocks accurate', () => {
  assert.equal(kdp.calculateKdpPaperbackSpec(148, 210, 78, 'cream').allowsSpineText, false);
  assert.equal(kdp.calculateKdpPaperbackSpec(148, 210, 79, 'cream').allowsSpineText, false);
  assert.equal(kdp.calculateKdpPaperbackSpec(148, 210, 80, 'cream').allowsSpineText, true);
  assert.equal(kdp.calculateKdpPaperbackSpec(148, 210, 96, 'cream').allowsSpineText, true);

  near(kdp.calculateKdpPaperbackSpec(152.4, 228.6, 200, 'white').spineWidthMm, 200 * 0.002252 * 25.4);
  near(kdp.calculateKdpPaperbackSpec(152.4, 228.6, 200, 'premium-color').spineWidthMm, 200 * 0.002347 * 25.4);
  assert.equal(kdp.clampKdpPageCount(10), 24);
  assert.equal(kdp.clampKdpPageCount(999), 828);
});

test('Effective PPI computes actual printed resolution after cover crop and contain fit', () => {
  // 100mm x 100mm = 3.937 in -> 1200x1200 px => ~305 PPI
  const ppiOk = preflight.computeEffectivePpi(1200, 1200, 100, 100, 'cover');
  assert.ok(ppiOk.minPpi >= 300);

  // Low-res 400x400 px stretched to 148x210 mm => ~48 PPI
  const ppiLow = preflight.computeEffectivePpi(400, 400, 148, 210, 'cover');
  assert.ok(ppiLow.minPpi < 100);
});

test('Rotated bounds and rotated 90° spine view inverse delta mapping are exact', () => {
  const b90 = preflight.computeRotatedBoundsMm({ xMm: 10, yMm: 20, widthMm: 40, heightMm: 10, rotation: 90 });
  // Center is (30, 25), rotated 90° => width 10, height 40 => [25..35, 5..45]
  near(b90.minX, 25);
  near(b90.maxX, 35);
  near(b90.minY, 5);
  near(b90.maxY, 45);

  const normal = preflight.screenDeltaToPanelMm(32, 16, 3.2, false);
  near(normal.dxMm, 10);
  near(normal.dyMm, 5);

  const spineRot = preflight.screenDeltaToPanelMm(32, 16, 3.2, true);
  near(spineRot.dxMm, -5);
  near(spineRot.dyMm, 10);
});

test('Cover preflight detects barcode collision, spine text at <=79p, low PPI, and keeps external KDP NOT_RUN', () => {
  const kdp79 = kdp.calculateKdpPaperbackSpec(148, 210, 79, 'cream');
  const design = {
    version: 1,
    mode: 'wrap',
    background: '#f5f0e7',
    bleed: { leftMm: 3.175, rightMm: 3.175, topMm: 3.175, bottomMm: 3.175 },
    spine: { mode: 'manual', widthMm: kdp79.spineWidthMm, source: 'KDP', needsReview: false },
    safeMm: 3.175,
    layers: [
      // Full-bleed background image (deliberate bleed — should NOT trigger text safe overflow)
      { id: 'bg', name: 'BG', kind: 'image', panel: 'front', visible: true, locked: false, xMm: -3.175, yMm: -3.175, widthMm: 154.35, heightMm: 216.35, rotation: 0, opacity: 1, imageAssetId: 'img-low', fit: 'cover' },
      // Back cover text overlapping KDP ISBN zone (lower-right of 148x210 mm)
      { id: 'back-txt', name: 'Back Title', kind: 'text', panel: 'back', visible: true, locked: false, xMm: 95, yMm: 180, widthMm: 45, heightMm: 16, rotation: 0, opacity: 1, text: 'Lumina', binding: 'free', fontFamily: 'Noto Serif', fontSizePt: 16 },
      // Spine text at 79 pages (must be blocked by conservative >79 rule)
      { id: 'spine-txt', name: 'Spine Title', kind: 'text', panel: 'spine', visible: true, locked: false, xMm: 1, yMm: 30, widthMm: 3, heightMm: 100, rotation: 90, opacity: 1, text: 'Lumina', binding: 'free', fontFamily: 'Noto Serif', fontSizePt: 10 },
    ],
  };

  const issues = preflight.evaluateCoverPreflight({
    design,
    target: 'kdp-paperback',
    trimWidthMm: 148,
    trimHeightMm: 210,
    assets: { 'img-low': 'data:image/png;base64,AA==' },
    imageDimensions: { 'img-low': { width: 500, height: 700 } },
    kdpSpec: kdp79,
    barcodeMode: 'kdp-reserved',
  });

  assert.ok(issues.some((i) => i.code === 'COVER_BARCODE_COLLISION' && i.layerId === 'back-txt'));
  assert.ok(issues.some((i) => i.code === 'COVER_SPINE_TEXT_FORBIDDEN' && i.severity === 'BLOCKER' && i.layerId === 'spine-txt'));
  assert.ok(issues.some((i) => i.code === 'COVER_LOW_EFFECTIVE_PPI' && i.layerId === 'bg'));
  assert.ok(issues.some((i) => i.code === 'KDP_EXTERNAL_APPROVAL_NOT_RUN' && i.severity === 'NOT_RUN'));
  assert.equal(issues.some((i) => i.code === 'COVER_TEXT_SAFE_OVERFLOW' && i.layerId === 'bg'), false);
});
