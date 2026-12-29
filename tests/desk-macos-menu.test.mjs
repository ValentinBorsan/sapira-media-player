import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

const deskMenu = loadTsModule('electron/deskMenu.ts');
const {
  DEFAULT_DESK_MENU_CONTEXT,
  DESK_MENU_COMMAND_IDS,
  buildDeskMacMenuTemplate,
  collectActiveAccelerators,
  deskMenuContextEquals,
  validateDeskMenuContext,
} = deskMenu;

test('Signature UI 1.4: validateDeskMenuContext sanitizes malformed/untrusted IPC payloads', () => {
  const fallback = validateDeskMenuContext(null);
  assert.deepEqual(fallback, DEFAULT_DESK_MENU_CONTEXT);

  const sanitized = validateDeskMenuContext({
    section: '__proto__',
    overlay: 'eval()',
    language: 'xx',
    interfaceMode: 'neon',
    toolTab: 'rm -rf',
    hasOpenDocument: 1,
    hasWindow: false,
  });
  assert.equal(sanitized.section, 'home');
  assert.equal(sanitized.overlay, 'none');
  assert.equal(sanitized.language, 'ro');
  assert.equal(sanitized.interfaceMode, 'pure');
  assert.equal(sanitized.toolTab, 'merge');
  assert.equal(sanitized.hasOpenDocument, true);
  assert.equal(sanitized.hasWindow, false);
  assert.equal(deskMenuContextEquals(sanitized, { ...sanitized }), true);
});

test('Signature UI 1.4: top-level macOS menu order, i18n (RO/EN/IT), and zero DevTools/Reload', () => {
  const expectedByLang = {
    ro: ['Sapira Desk', 'Fișier', 'Editare', 'Vizualizare', 'Module', 'Fereastră', 'Ajutor'],
    en: ['Sapira Desk', 'File', 'Edit', 'View', 'Modules', 'Window', 'Help'],
    it: ['Sapira Desk', 'File', 'Modifica', 'Vista', 'Moduli', 'Finestra', 'Aiuto'],
  };

  for (const [lang, expectedLabels] of Object.entries(expectedByLang)) {
    const ctx = validateDeskMenuContext({ section: 'home', language: lang, interfaceMode: 'pure' });
    const tpl = buildDeskMacMenuTemplate(ctx, () => {}, 'Sapira Desk');
    assert.deepEqual(tpl.map((m) => m.label), expectedLabels);

    // Ensure no developer / debug roles leak into production Desk menus
    const rawJson = JSON.stringify(tpl);
    assert.equal(rawJson.includes('toggleDevTools'), false);
    assert.equal(rawJson.includes('forceReload'), false);
    assert.equal(rawJson.includes('"role":"viewMenu"'), false);
  }
});

test('Signature UI 1.4: active accelerators are 100% unique across every Desk module and overlay', () => {
  const scenarios = [
    { section: 'home' },
    { section: 'office', supportsFind: true, supportsPrint: true, supportsSave: true },
    { section: 'books', booksSubmode: 'manuscript' },
    { section: 'books', booksSubmode: 'coloring' },
    { section: 'presentations', hasOpenDocument: false },
    { section: 'presentations', hasOpenDocument: true, supportsPanels: true, supportsCanvasZoom: true, supportsSave: true, canUndo: true, canRedo: true },
    { section: 'presentations', hasOpenDocument: true, isTextInputFocused: true, supportsPanels: true, supportsCanvasZoom: true },
    { section: 'sheets', supportsSave: true },
    { section: 'invoice', supportsPrint: true },
    { section: 'tools', toolTab: 'compress' },
    { section: 'compare' },
    { section: 'scan' },
    { section: 'home', overlay: 'pdf' },
    { section: 'home', overlay: 'epub' },
    { section: 'home', overlay: 'pptx' },
    { section: 'home', hasWindow: false },
  ];

  for (const sc of scenarios) {
    const ctx = validateDeskMenuContext(sc);
    const tpl = buildDeskMacMenuTemplate(ctx, () => {}, 'Sapira Desk');
    const accels = collectActiveAccelerators(tpl);
    const unique = new Set(accels);
    assert.equal(accels.length, unique.size, `Duplicate accelerator in scenario ${JSON.stringify(sc)}: ${accels.join(', ')}`);
  }
});

test('Signature UI 1.4: contextual Presentation Studio menu, Pure/Classic radio, panels checkbox, and input-focus Undo guard', () => {
  const dispatched = [];
  const ctxCanvas = validateDeskMenuContext({
    section: 'presentations',
    language: 'ro',
    interfaceMode: 'classic',
    hasOpenDocument: true,
    canUndo: true,
    canRedo: false,
    isTextInputFocused: false,
    supportsPanels: true,
    leftPanelVisible: true,
    rightPanelVisible: false,
    supportsCanvasZoom: true,
    supportsSave: true,
  });

  const tpl = buildDeskMacMenuTemplate(ctxCanvas, (id) => dispatched.push(id), 'Sapira Desk');
  assert.deepEqual(tpl.map((m) => m.label), ['Sapira Desk', 'Fișier', 'Editare', 'Vizualizare', 'Slide', 'Inserare', 'Fereastră', 'Ajutor']);

  // Edit menu uses custom canvas undo/redo when NOT in a text input
  const editItems = tpl[2].submenu;
  assert.equal(editItems[0].role, undefined);
  assert.equal(editItems[0].enabled, true);
  assert.equal(editItems[1].enabled, false);
  editItems[0].click();
  assert.deepEqual(dispatched, ['edit.undo']);

  // View menu reflects Command Palette, panel checkboxes, and Classic radio
  const viewItems = tpl[3].submenu;
  const cmdPaletteItem = viewItems.find((i) => i.label === 'Paletă de comenzi…');
  assert.ok(cmdPaletteItem);
  assert.equal(cmdPaletteItem.accelerator, 'Command+Shift+P');
  const leftPanelItem = viewItems.find((i) => i.label === 'Panou stânga');
  const rightPanelItem = viewItems.find((i) => i.label === 'Panou dreapta');
  assert.equal(leftPanelItem.type, 'checkbox');
  assert.equal(leftPanelItem.checked, true);
  assert.equal(rightPanelItem.type, 'checkbox');
  assert.equal(rightPanelItem.checked, false);
  const appearanceSub = viewItems.find((i) => i.label === 'Aspect').submenu;
  assert.equal(appearanceSub[0].checked, false); // Pure
  assert.equal(appearanceSub[1].checked, true);  // Classic

  // When focus is inside a text input, Edit menu delegates to native Electron undo/redo role!
  const ctxInput = validateDeskMenuContext({ ...ctxCanvas, isTextInputFocused: true });
  const tplInput = buildDeskMacMenuTemplate(ctxInput, () => {}, 'Sapira Desk');
  assert.equal(tplInput[2].submenu[0].role, 'undo');
  assert.equal(tplInput[2].submenu[1].role, 'redo');
});

test('Signature UI 1.4: safe no-window macOS menu disables window-bound actions while keeping New/Open/About/Quit', () => {
  const ctx = validateDeskMenuContext({ section: 'home', hasWindow: false, language: 'en' });
  const tpl = buildDeskMacMenuTemplate(ctx, () => {}, 'Sapira Desk');
  const appItems = tpl[0].submenu;
  const fileItems = tpl[1].submenu;

  assert.equal(appItems.find((i) => i.label === 'Settings…').enabled, false);
  assert.equal(appItems.find((i) => i.role === 'quit').label, 'Quit Sapira Desk');
  assert.equal(fileItems.find((i) => i.label === 'New…').enabled, undefined);
  assert.equal(fileItems.find((i) => i.label === 'Close Window').enabled, false);
  assert.equal(DESK_MENU_COMMAND_IDS.has('file.new'), true);
  assert.equal(DESK_MENU_COMMAND_IDS.has('shell.exec'), false);
});
