import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import {
  OFFICIAL_PRESENTATION_TEMPLATES,
  PRESENTATION_SCHEMA_VERSION,
  PRESENTATION_THEMES,
  addImageElement,
  addShapeElement,
  addSlide,
  addTableElement,
  addTextElement,
  alignElementOnSlide,
  applyBackgroundToAllSlides,
  applySlideLayout,
  createPresentationDeck,
  createPresentationFromTemplate,
  deleteSlide,
  deleteSlideElement,
  duplicateSlide,
  duplicateSlideElement,
  getDeckCanvasDimensions,
  moveElementLayer,
  reorderSlides,
  resolveSlideBackgroundCss,
  setImageElementAsSlideBackground,
  setSlideBackgroundImageAsset,
  updateDeckMeta,
  updateSlide,
  updateSlideElement,
  exportDeckAsSpdeckJson,
  parseSpdeckJson,
  validatePresentationDeck,
} from '../src/desk/presentations/presentationModel.ts';
import { PDFDocument } from 'pdf-lib';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const moduleCache = new Map();

function loadTsModule(relPath) {
  const fullPath = path.resolve(ROOT, relPath);
  if (moduleCache.has(fullPath)) return moduleCache.get(fullPath).exports;
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  moduleCache.set(fullPath, mod);
  const localRequire = (spec) => {
    if (spec.startsWith('.')) {
      const base = path.resolve(path.dirname(fullPath), spec);
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate.endsWith('.ts') || candidate.endsWith('.tsx')
            ? loadTsModule(path.relative(ROOT, candidate))
            : require(candidate);
        }
      }
    }
    return require(spec);
  };
  const fn = new Function('require', 'module', 'exports', transpiled.outputText);
  fn(localRequire, mod, mod.exports);
  return mod.exports;
}

const { exportPresentationToPdf } = loadTsModule('src/desk/presentations/presentationPdfExport.ts');
const { exportPresentationToPptx } = loadTsModule('src/desk/presentations/presentationPptxExport.ts');

test('Presentation Foundation: creates valid 16:9 and 4:3 decks and rejects blank title', () => {
  assert.throws(() => createPresentationDeck({ title: '   ' }), /presentation-title-required/);

  const deck = createPresentationDeck({
    title: 'Quarterly Strategy',
    author: 'Valentin',
    aspectRatio: '16:9',
    themeId: 'slate-executive',
  });
  assert.equal(deck.schemaVersion, PRESENTATION_SCHEMA_VERSION);
  assert.equal(deck.revision, 1);
  assert.equal(deck.slides.length, 1);
  assert.equal(deck.slides[0].layout, 'title');
  assert.deepEqual(getDeckCanvasDimensions('16:9'), { width: 1920, height: 1080 });
  assert.deepEqual(getDeckCanvasDimensions('4:3'), { width: 1440, height: 1080 });
  assert.ok(Object.keys(PRESENTATION_THEMES).length >= 5);
});

test('Presentation Foundation: slide CRUD, reorder, layout preservation, and last-slide guard', () => {
  let deck = createPresentationDeck({ title: 'Product Roadmap' });
  const firstId = deck.slides[0].id;

  // Cannot delete the last remaining slide
  const afterDeleteOnly = deleteSlide(deck, firstId);
  assert.equal(afterDeleteOnly.slides.length, 1);

  // Add slides with different layouts
  const added1 = addSlide(deck, 'title-body', 0);
  deck = added1.deck;
  const added2 = addSlide(deck, 'two-column', 1);
  deck = added2.deck;
  assert.equal(deck.slides.length, 3);

  // Duplicate slide gets distinct slide and element IDs
  const dup = duplicateSlide(deck, added1.slide.id);
  assert.ok(dup.slide);
  assert.notEqual(dup.slide.id, added1.slide.id);
  assert.notEqual(dup.slide.elements[0].id, added1.slide.elements[0].id);
  deck = dup.deck;
  assert.equal(deck.slides.length, 4);

  // Reorder moves last slide to first
  const lastId = deck.slides[3].id;
  deck = reorderSlides(deck, lastId, firstId);
  assert.equal(deck.slides[0].id, lastId);

  // Apply layout preserves existing title text
  const s = deck.slides[0];
  const titleEl = s.elements.find((e) => e.kind === 'text' && e.role === 'title');
  assert.ok(titleEl);
  deck = updateSlideElement(deck, s.id, titleEl.id, { text: 'Key Milestones' });
  deck = applySlideLayout(deck, s.id, 'quote');
  const quoteEl = deck.slides[0].elements.find((e) => e.kind === 'text' && e.role === 'quote');
  assert.equal(quoteEl?.text, 'Key Milestones');

  // Update notes & hidden state
  deck = updateSlide(deck, s.id, { notes: 'Pause for questions', hidden: true });
  assert.equal(deck.slides[0].notes, 'Pause for questions');
  assert.equal(deck.slides[0].hidden, true);

  // Delete one slide succeeds when > 1 slide
  deck = deleteSlide(deck, s.id);
  assert.equal(deck.slides.length, 3);
});

test('Presentation Foundation: element CRUD, clamping, z-order, and .spdeck roundtrip validation', () => {
  let deck = createPresentationDeck({ title: 'Design Review' });
  const slideId = deck.slides[0].id;

  const tRes = addTextElement(deck, slideId, 'Summary note');
  assert.ok(tRes.element);
  deck = tRes.deck;

  const sRes = addShapeElement(deck, slideId, 'circle');
  assert.ok(sRes.element);
  deck = sRes.deck;

  // Clamping geometry & font size
  deck = updateSlideElement(deck, slideId, tRes.element.id, { fontSizePt: 999, xPct: -50, opacity: 0.01 });
  const updatedText = deck.slides[0].elements.find((e) => e.id === tRes.element.id);
  assert.equal(updatedText?.kind, 'text');
  if (updatedText?.kind === 'text') {
    assert.equal(updatedText.fontSizePt, 144);
    assert.equal(updatedText.xPct, -20);
    assert.equal(updatedText.opacity, 0.05);
  }

  // Layer reordering
  const beforeIdx = deck.slides[0].elements.findIndex((e) => e.id === sRes.element.id);
  deck = moveElementLayer(deck, slideId, sRes.element.id, 'backward');
  const afterIdx = deck.slides[0].elements.findIndex((e) => e.id === sRes.element.id);
  assert.equal(afterIdx, beforeIdx - 1);

  // Duplicate & delete element
  const dEl = duplicateSlideElement(deck, slideId, sRes.element.id);
  assert.ok(dEl.element);
  deck = deleteSlideElement(dEl.deck, slideId, dEl.element.id);

  // Deck meta update
  deck = updateDeckMeta(deck, { aspectRatio: '4:3', themeId: 'obsidian-amber' });
  assert.equal(deck.aspectRatio, '4:3');
  assert.equal(deck.themeId, 'obsidian-amber');

  // .spdeck JSON roundtrip
  const json = exportDeckAsSpdeckJson(deck);
  const restored = parseSpdeckJson(json);
  assert.equal(restored.id, deck.id);
  assert.equal(restored.slides.length, deck.slides.length);
  assert.equal(restored.themeId, 'obsidian-amber');

  // Validation rejects malformed / unsupported payloads
  assert.throws(() => validatePresentationDeck({ ...restored, schemaVersion: 99 }), /unsupported-schema/);
  assert.throws(() => validatePresentationDeck({ ...restored, slides: [] }), /empty-slides/);
  assert.throws(
    () =>
      validatePresentationDeck({
        ...restored,
        slides: [restored.slides[0], restored.slides[0]],
      }),
    /duplicate-slide-id/,
  );
});

test('Presentation Phase 2 Atelier: images with SHA-256 dedup, tables, lists, gradients, alignment & 9 layouts', () => {
  let deck = createPresentationDeck({ title: 'Atelier Pitch', themeId: 'forest-sage' });
  const slide1 = deck.slides[0].id;

  // Add second slide with new Phase 2 layouts
  const mLeft = addSlide(deck, 'media-left', 0);
  deck = mLeft.deck;
  const metrics = addSlide(deck, 'metrics-3', 1);
  deck = metrics.deck;
  assert.equal(deck.slides.length, 3);
  assert.ok(metrics.slide.elements.length >= 7);

  // Image asset deduplication by SHA-256
  const sampleImg = {
    name: 'chart.png',
    mime: 'image/png',
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    sha256: 'abc123def456',
    widthPx: 1200,
    heightPx: 800,
  };
  const img1 = addImageElement(deck, slide1, sampleImg);
  assert.ok(img1.element);
  deck = img1.deck;
  const img2 = addImageElement(deck, mLeft.slide.id, sampleImg);
  assert.ok(img2.element);
  deck = img2.deck;
  // Both elements share the same deduplicated assetId!
  assert.equal(img1.element.assetId, img2.element.assetId);
  assert.equal(Object.keys(deck.assets || {}).length, 1);

  // Table element + cell editing
  const tbl = addTableElement(deck, slide1, 3, 2);
  assert.ok(tbl.element);
  deck = tbl.deck;
  assert.equal(tbl.element.rows.length, 3);
  assert.equal(tbl.element.rows[0].length, 2);

  // Alignment on slide
  deck = alignElementOnSlide(deck, slide1, tbl.element.id, 'center-h');
  const alignedTbl = deck.slides[0].elements.find((e) => e.id === tbl.element.id);
  assert.equal(alignedTbl?.xPct, (100 - tbl.element.wPct) / 2);

  // Gradient background + apply to all slides
  const grad = { from: '#0f1f1a', to: '#134e4a', angleDeg: 145 };
  deck = updateSlide(deck, slide1, { backgroundGradient: grad });
  assert.match(resolveSlideBackgroundCss(deck.slides[0], deck.themeId), /linear-gradient\(145deg/);
  deck = applyBackgroundToAllSlides(deck, slide1);
  assert.deepEqual(deck.slides[2].backgroundGradient, grad);

  // Bullet list text element + .spdeck roundtrip
  const listEl = addTextElement(deck, slide1, 'First\nSecond', { listStyle: 'numbered' });
  assert.ok(listEl.element);
  deck = listEl.deck;
  const restored = parseSpdeckJson(exportDeckAsSpdeckJson(deck));
  assert.equal(Object.keys(restored.assets || {}).length, 1);
  assert.equal(restored.slides[0].elements.some((e) => e.kind === 'table'), true);
  assert.equal(restored.slides[0].elements.some((e) => e.kind === 'image'), true);
  assert.equal(restored.slides[0].elements.some((e) => e.kind === 'text' && e.listStyle === 'numbered'), true);
});

test('Presentation Phase 3: image-as-background, 3 official templates, vectorial PDF & native PPTX export', async () => {
  assert.equal(OFFICIAL_PRESENTATION_TEMPLATES.length, 3);

  // Create from all 3 official templates
  const pitch = createPresentationFromTemplate({ templateId: 'executive-pitch', title: 'Q4 Pitch', author: 'Sapira', locale: 'ro' });
  const report = createPresentationFromTemplate({ templateId: 'editorial-report', title: 'Raport 2026', locale: 'ro' });
  const portfolio = createPresentationFromTemplate({ templateId: 'visual-portfolio', title: 'Portofoliu', locale: 'en' });
  assert.equal(pitch.slides.length, 5);
  assert.equal(report.slides.length, 5);
  assert.equal(portfolio.slides.length, 4);
  assert.equal(pitch.showSlideNumbers, true);
  assert.equal(pitch.transition, 'fade');

  // Promote floating image to slide background with scrim
  const samplePng1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  let deck = addImageElement(report, report.slides[0].id, {
    name: 'cover.png',
    mime: 'image/png',
    dataUrl: samplePng1x1,
    sha256: 'deadbeef1234',
    widthPx: 1,
    heightPx: 1,
  }).deck;
  const imgEl = deck.slides[0].elements.find((e) => e.kind === 'image');
  assert.ok(imgEl);
  deck = setImageElementAsSlideBackground(deck, deck.slides[0].id, imgEl.id, 0.3);
  assert.equal(deck.slides[0].elements.some((e) => e.id === imgEl.id), false);
  assert.equal(deck.slides[0].backgroundImage?.overlayOpacity, 0.3);

  // Direct setSlideBackgroundImageAsset + apply to all
  deck = setSlideBackgroundImageAsset(deck, deck.slides[1].id, {
    name: 'bg2.png',
    mime: 'image/png',
    dataUrl: samplePng1x1,
    sha256: 'deadbeef1234',
    widthPx: 1,
    heightPx: 1,
  }, 0.4);
  deck = applyBackgroundToAllSlides(deck, deck.slides[1].id);
  assert.equal(deck.slides[4].backgroundImage?.overlayOpacity, 0.4);

  // Hide one slide and verify PDF skips hidden slide
  deck = updateSlide(deck, deck.slides[2].id, { hidden: true });
  const pdfRes = await exportPresentationToPdf(deck);
  assert.equal(pdfRes.pageCount, 4);
  const parsedPdf = await PDFDocument.load(pdfRes.bytes);
  assert.equal(parsedPdf.getPageCount(), 4);
  const p0 = parsedPdf.getPage(0).getSize();
  assert.equal(Math.round(p0.width), 960);
  assert.equal(Math.round(p0.height), 540);

  // Native OpenXML PPTX export produces valid ZIP with required OpenXML parts
  const pptxRes = exportPresentationToPptx(deck);
  assert.equal(pptxRes.slideCount, 4);
  assert.equal(pptxRes.bytes[0], 0x50); // 'P'
  assert.equal(pptxRes.bytes[1], 0x4b); // 'K'
  const pptxText = new TextDecoder('latin1').decode(pptxRes.bytes);
  assert.ok(pptxText.includes('[Content_Types].xml'));
  assert.ok(pptxText.includes('ppt/presentation.xml'));
  assert.ok(pptxText.includes('ppt/slides/slide1.xml'));
  assert.ok(pptxText.includes('ppt/media/image1.png'));
});

test('Presentation Phase 1.1: layout no-op stability, 4:3 geometry, last-slide guard, and 20-slide reorder', () => {
  // 4:3 deck geometry vs 16:9
  const dims169 = getDeckCanvasDimensions('16:9');
  const dims43 = getDeckCanvasDimensions('4:3');
  assert.equal(dims169.width, 1920);
  assert.equal(dims169.height, 1080);
  assert.equal(dims43.width, 1440);
  assert.equal(dims43.height, 1080);

  // Single-slide deck: deleting last slide is a no-op; applying identical layout is a no-op (no revision bump)
  let deck = createPresentationDeck({ title: 'Phase 1.1 QA', aspectRatio: '4:3', themeId: 'editorial-ivory' });
  const rev0 = deck.revision;
  const s0 = deck.slides[0];
  assert.equal(deleteSlide(deck, s0.id).slides.length, 1);
  const sameLayout = applySlideLayout(deck, s0.id, s0.layout);
  assert.equal(sameLayout, deck);
  assert.equal(sameLayout.revision, rev0);

  // 20-slide deck creation & reorder preserves stable slide IDs
  for (let i = 1; i < 20; i += 1) {
    deck = addSlide(deck, i % 2 === 0 ? 'two-column' : 'title-body').deck;
  }
  assert.equal(deck.slides.length, 20);
  const firstId = deck.slides[0].id;
  const lastId = deck.slides[19].id;
  const reordered = reorderSlides(deck, lastId, firstId);
  assert.equal(reordered.slides.length, 20);
  assert.equal(reordered.slides[0].id, lastId);
  assert.equal(new Set(reordered.slides.map((s) => s.id)).size, 20);
});
