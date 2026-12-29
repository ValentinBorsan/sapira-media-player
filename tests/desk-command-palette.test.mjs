import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import ts from 'typescript';

function loadTsModule(relPath) {
  const fullPath = path.resolve(relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, () => ({}), mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const palette = loadTsModule('src/desk/commandPaletteEngine.ts');
const deskMenu = loadTsModule('electron/deskMenu.ts');

const {
  DESK_COMMAND_CATALOG,
  buildPaletteSearchIndex,
  normalizeSearchText,
  searchDeskCommands,
} = palette;
const { DESK_MENU_COMMAND_IDS } = deskMenu;

const BASE_CTX = {
  section: 'home',
  overlay: 'none',
  language: 'ro',
  interfaceMode: 'pure',
  hasOpenDocument: false,
  isPresenting: false,
  canUndo: false,
  canRedo: false,
  supportsPanels: false,
  leftPanelVisible: true,
  rightPanelVisible: true,
  supportsCanvasZoom: false,
  supportsFind: false,
  supportsPrint: false,
  supportsSave: false,
  toolTab: 'merge',
};

test('Signature UI 1.5: catalog IDs are unique and 100% aligned with 1.4 DESK_MENU_COMMAND_IDS allowlist', () => {
  const ids = DESK_COMMAND_CATALOG.map((c) => c.id);
  assert.equal(ids.length, new Set(ids).size, 'Duplicate command IDs in DESK_COMMAND_CATALOG');
  for (const id of ids) {
    assert.equal(DESK_MENU_COMMAND_IDS.has(id), true, `Catalog ID "${id}" missing from 1.4 DESK_MENU_COMMAND_IDS allowlist`);
  }
});

test('Signature UI 1.5: Unicode diacritic normalization, aliases, multi-token queries, and no-match empty state', () => {
  assert.equal(normalizeSearchText('Salvează Cărți — Tipărire!'), 'salveaza carti tiparire');

  const idxRo = buildPaletteSearchIndex(DESK_COMMAND_CATALOG, 'ro');

  // QA examples: "carte"/"books", "salveaza", "tipar", "slide", "scansiona"/"OCR"
  const booksRes = searchDeskCommands(idxRo, 'carti', BASE_CTX).flatMap((s) => s.items);
  assert.ok(booksRes.some((i) => i.id === 'nav.books'));

  const booksEn = searchDeskCommands(idxRo, 'books', BASE_CTX).flatMap((s) => s.items);
  assert.ok(booksEn.some((i) => i.id === 'nav.books'));

  const ocrRes = searchDeskCommands(idxRo, 'scansiona', BASE_CTX).flatMap((s) => s.items);
  assert.ok(ocrRes.some((i) => i.id === 'nav.scan'));

  const printCtx = { ...BASE_CTX, section: 'office', supportsPrint: true, supportsSave: true };
  const saveRes = searchDeskCommands(idxRo, 'salveaza', printCtx).flatMap((s) => s.items);
  assert.equal(saveRes[0].id, 'file.save');

  const printRes = searchDeskCommands(idxRo, 'tipar', printCtx).flatMap((s) => s.items);
  assert.equal(printRes[0].id, 'file.print');

  // Multi-token query without rigid substring
  const multiRes = searchDeskCommands(idxRo, 'pdf combina', BASE_CTX).flatMap((s) => s.items);
  assert.equal(multiRes[0].id, 'tools.tab.merge');

  // Irrelevant query must return empty even when recents are supplied
  const noMatch = searchDeskCommands(idxRo, 'zzzznotacommand999', BASE_CTX, {
    recentIds: ['nav.books', 'app.preferences'],
  });
  assert.equal(noMatch.length, 0);
});

test('Signature UI 1.5: context visibility, disabled reasons, recents capping (max 5), and Pure/Classic parity', () => {
  const presCtx = {
    ...BASE_CTX,
    section: 'presentations',
    hasOpenDocument: true,
    canUndo: false,
    canRedo: true,
    supportsPanels: true,
    supportsCanvasZoom: true,
    supportsSave: true,
  };
  const idx = buildPaletteSearchIndex(DESK_COMMAND_CATALOG, 'ro');

  // Export commands appear in current module when deck is open
  const expRes = searchDeskCommands(idx, 'export', presCtx);
  assert.equal(expRes[0].id, 'current');
  assert.ok(expRes[0].items.some((i) => i.id === 'file.export.pdf'));

  // Undo is disabled with localized reason when canUndo=false
  const undoItem = searchDeskCommands(idx, 'anuleaza', presCtx).flatMap((s) => s.items).find((i) => i.id === 'edit.undo');
  assert.ok(undoItem);
  assert.equal(undoItem.disabled, true);
  assert.ok(undoItem.disabledReason && undoItem.disabledReason.length > 0);

  // Empty query caps recents at 5 and skips disabled/unknown IDs
  const emptySections = searchDeskCommands(idx, '', presCtx, {
    recentIds: ['unknown.id', 'edit.undo', 'pres.newSlide', 'pres.present', 'nav.books', 'nav.office', 'app.preferences', 'nav.scan'],
  });
  assert.equal(emptySections[0].id, 'recent');
  assert.equal(emptySections[0].items.length, 5);
  assert.equal(emptySections[0].items.some((i) => i.id === 'edit.undo'), false);

  // Pure vs Classic keeps identical command set and ordering (only active mode toggle disabled flips)
  const pureIds = searchDeskCommands(idx, 'slide', { ...presCtx, interfaceMode: 'pure' }).flatMap((s) => s.items).map((i) => i.id);
  const classicIds = searchDeskCommands(idx, 'slide', { ...presCtx, interfaceMode: 'classic' }).flatMap((s) => s.items).map((i) => i.id);
  assert.deepEqual(pureIds, classicIds);
});

test('Signature UI 1.5: local search latency benchmark on 300 synthetic commands stays well below p95 < 50 ms', () => {
  const synthetic = [...DESK_COMMAND_CATALOG];
  for (let i = 0; i < 260; i += 1) {
    synthetic.push({
      id: `synth.cmd.${i}`,
      group: i % 3 === 0 ? 'current' : i % 3 === 1 ? 'navigation' : 'settings',
      icon: 'wrench',
      label: { ro: `Comandă sintetică ${i}`, en: `Synthetic command ${i}`, it: `Comando sintetico ${i}` },
      contextLabel: { ro: 'Test', en: 'Test', it: 'Test' },
      aliases: [`alias${i}`, 'export', 'document'],
    });
  }
  const index = buildPaletteSearchIndex(synthetic, 'ro');
  const queries = ['salveaza', 'export pdf', 'slide', 'carti', 'pure', 'sintetica 240', 'scansiona', 'compara'];
  const samples = [];
  for (let run = 0; run < 40; run += 1) {
    const q = queries[run % queries.length];
    const t0 = performance.now();
    searchDeskCommands(index, q, BASE_CTX);
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  const p50 = samples[Math.floor(samples.length * 0.5)];
  const p95 = samples[Math.floor(samples.length * 0.95)];
  assert.ok(p95 < 50, `Expected p95 < 50 ms on 300 commands, got p95=${p95.toFixed(2)}ms (p50=${p50.toFixed(2)}ms)`);
});
