import type { MenuItemConstructorOptions } from 'electron';

export type DeskMenuSection =
  | 'home'
  | 'office'
  | 'books'
  | 'presentations'
  | 'scan'
  | 'print'
  | 'design'
  | 'sheets'
  | 'invoice'
  | 'tools'
  | 'compare';

export type DeskMenuOverlay = 'none' | 'pdf' | 'epub' | 'pptx' | 'settings' | 'fontStudio';
export type DeskBooksSubmode = 'library' | 'manuscript' | 'coloring';
export type DeskMenuLanguage = 'ro' | 'en' | 'it' | 'fr' | 'es' | 'de' | 'ar';
export type DeskInterfaceMode = 'pure' | 'classic';

export interface DeskMenuContext {
  section: DeskMenuSection;
  overlay: DeskMenuOverlay;
  language: DeskMenuLanguage;
  interfaceMode: DeskInterfaceMode;
  booksSubmode: DeskBooksSubmode;
  hasOpenDocument: boolean;
  isPresenting: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isTextInputFocused: boolean;
  supportsPanels: boolean;
  leftPanelVisible: boolean;
  rightPanelVisible: boolean;
  supportsCanvasZoom: boolean;
  supportsFind: boolean;
  supportsPrint: boolean;
  supportsSave: boolean;
  toolTab: string;
  hasWindow: boolean;
}

const VALID_SECTIONS = new Set<DeskMenuSection>([
  'home', 'office', 'books', 'presentations', 'scan', 'print', 'design', 'sheets', 'invoice', 'tools', 'compare',
]);
const VALID_OVERLAYS = new Set<DeskMenuOverlay>([
  'none', 'pdf', 'epub', 'pptx', 'settings', 'fontStudio',
]);
const VALID_LANGUAGES = new Set<DeskMenuLanguage>(['ro', 'en', 'it', 'fr', 'es', 'de', 'ar']);
const VALID_BOOKS_SUBMODES = new Set<DeskBooksSubmode>(['library', 'manuscript', 'coloring']);
const VALID_TOOL_TABS = new Set(['merge', 'split', 'organize', 'compress', 'sign', 'redact', 'images', 'text']);

export const DEFAULT_DESK_MENU_CONTEXT: DeskMenuContext = {
  section: 'home',
  overlay: 'none',
  language: 'ro',
  interfaceMode: 'pure',
  booksSubmode: 'library',
  hasOpenDocument: false,
  isPresenting: false,
  canUndo: false,
  canRedo: false,
  isTextInputFocused: false,
  supportsPanels: false,
  leftPanelVisible: true,
  rightPanelVisible: true,
  supportsCanvasZoom: false,
  supportsFind: false,
  supportsPrint: false,
  supportsSave: false,
  toolTab: 'merge',
  hasWindow: true,
};

/** Strict allowlist of command IDs that may be dispatched between native menu and renderer. */
export const DESK_MENU_COMMAND_IDS = new Set<string>([
  'app.about',
  'app.preferences',
  'file.new',
  'file.open',
  'file.save',
  'file.print',
  'file.closeWindow',
  'file.export.pdf',
  'file.export.pptx',
  'file.export.spdeck',
  'file.import.spdeck',
  'edit.undo',
  'edit.redo',
  'edit.find',
  'view.toggleLeftPanel',
  'view.toggleRightPanel',
  'view.zoomIn',
  'view.zoomOut',
  'view.zoomFit',
  'view.commandPalette',
  'view.mode.pure',
  'view.mode.classic',
  'nav.home',
  'nav.office',
  'nav.books',
  'nav.sheets',
  'nav.presentations',
  'nav.invoice',
  'nav.tools',
  'nav.compare',
  'nav.scan',
  'nav.printStudio',
  'nav.designStudio',
  'nav.pdf',
  'nav.epub',
  'tools.fontStudio',
  'tools.tab.merge',
  'tools.tab.split',
  'tools.tab.organize',
  'tools.tab.compress',
  'tools.tab.sign',
  'tools.tab.redact',
  'tools.tab.images',
  'tools.tab.text',
  'pres.newSlide',
  'pres.duplicateSlide',
  'pres.deleteSlide',
  'pres.toggleNotes',
  'pres.present',
  'pres.insertText',
  'pres.insertList',
  'pres.insertImage',
  'pres.insertShape',
  'pres.insertChart',
  'pres.insertTable',
  'reader.openAnother',
  'reader.close',
  'help.shortcuts',
]);

export function validateDeskMenuContext(raw: unknown): DeskMenuContext {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_DESK_MENU_CONTEXT };
  }
  const r = raw as Record<string, unknown>;
  const section = VALID_SECTIONS.has(r.section as DeskMenuSection)
    ? (r.section as DeskMenuSection)
    : 'home';
  const overlay = VALID_OVERLAYS.has(r.overlay as DeskMenuOverlay)
    ? (r.overlay as DeskMenuOverlay)
    : 'none';
  const language = VALID_LANGUAGES.has(r.language as DeskMenuLanguage)
    ? (r.language as DeskMenuLanguage)
    : 'ro';
  const interfaceMode: DeskInterfaceMode = r.interfaceMode === 'classic' ? 'classic' : 'pure';
  const booksSubmode = VALID_BOOKS_SUBMODES.has(r.booksSubmode as DeskBooksSubmode)
    ? (r.booksSubmode as DeskBooksSubmode)
    : 'library';
  const toolTab = typeof r.toolTab === 'string' && VALID_TOOL_TABS.has(r.toolTab)
    ? r.toolTab
    : 'merge';

  return {
    section,
    overlay,
    language,
    interfaceMode,
    booksSubmode,
    hasOpenDocument: Boolean(r.hasOpenDocument),
    isPresenting: Boolean(r.isPresenting),
    canUndo: Boolean(r.canUndo),
    canRedo: Boolean(r.canRedo),
    isTextInputFocused: Boolean(r.isTextInputFocused),
    supportsPanels: Boolean(r.supportsPanels),
    leftPanelVisible: r.leftPanelVisible !== false,
    rightPanelVisible: r.rightPanelVisible !== false,
    supportsCanvasZoom: Boolean(r.supportsCanvasZoom),
    supportsFind: Boolean(r.supportsFind),
    supportsPrint: Boolean(r.supportsPrint),
    supportsSave: Boolean(r.supportsSave),
    toolTab,
    hasWindow: r.hasWindow !== false,
  };
}

export function deskMenuContextEquals(a: DeskMenuContext, b: DeskMenuContext): boolean {
  return (
    a.section === b.section &&
    a.overlay === b.overlay &&
    a.language === b.language &&
    a.interfaceMode === b.interfaceMode &&
    a.booksSubmode === b.booksSubmode &&
    a.hasOpenDocument === b.hasOpenDocument &&
    a.isPresenting === b.isPresenting &&
    a.canUndo === b.canUndo &&
    a.canRedo === b.canRedo &&
    a.isTextInputFocused === b.isTextInputFocused &&
    a.supportsPanels === b.supportsPanels &&
    a.leftPanelVisible === b.leftPanelVisible &&
    a.rightPanelVisible === b.rightPanelVisible &&
    a.supportsCanvasZoom === b.supportsCanvasZoom &&
    a.supportsFind === b.supportsFind &&
    a.supportsPrint === b.supportsPrint &&
    a.supportsSave === b.supportsSave &&
    a.toolTab === b.toolTab &&
    a.hasWindow === b.hasWindow
  );
}

type Triplet = { ro: string; en: string; it: string };

const MENU_STRINGS: Record<string, Triplet> = {
  about: { ro: 'Despre Sapira Desk', en: 'About Sapira Desk', it: 'Informazioni su Sapira Desk' },
  preferences: { ro: 'Preferințe…', en: 'Settings…', it: 'Impostazioni…' },
  services: { ro: 'Servicii', en: 'Services', it: 'Servizi' },
  hide: { ro: 'Ascunde Sapira Desk', en: 'Hide Sapira Desk', it: 'Nascondi Sapira Desk' },
  hideOthers: { ro: 'Ascunde celelalte', en: 'Hide Others', it: 'Nascondi altre' },
  unhide: { ro: 'Afișează tot', en: 'Show All', it: 'Mostra tutte' },
  quit: { ro: 'Ieși din Sapira Desk', en: 'Quit Sapira Desk', it: 'Esci da Sapira Desk' },

  file: { ro: 'Fișier', en: 'File', it: 'File' },
  newDoc: { ro: 'Nou…', en: 'New…', it: 'Nuovo…' },
  newPresentation: { ro: 'Prezentare nouă…', en: 'New Presentation…', it: 'Nuova presentazione…' },
  newTextDoc: { ro: 'Document nou', en: 'New Document', it: 'Nuovo documento' },
  newWorkbook: { ro: 'Registru nou', en: 'New Workbook', it: 'Nuova cartella' },
  open: { ro: 'Deschide…', en: 'Open…', it: 'Apri…' },
  openPptx: { ro: 'Deschide PowerPoint (.pptx)…', en: 'Open PowerPoint (.pptx)…', it: 'Apri PowerPoint (.pptx)…' },
  importSpdeck: { ro: 'Importă .spdeck…', en: 'Import .spdeck…', it: 'Importa .spdeck…' },
  save: { ro: 'Salvează', en: 'Save', it: 'Salva' },
  exportMenu: { ro: 'Exportă', en: 'Export', it: 'Esporta' },
  exportPdf: { ro: 'Exportă PDF…', en: 'Export PDF…', it: 'Esporta PDF…' },
  exportPptx: { ro: 'Exportă PowerPoint (.pptx)…', en: 'Export PowerPoint (.pptx)…', it: 'Esporta PowerPoint (.pptx)…' },
  exportSpdeck: { ro: 'Backup local (.spdeck)…', en: 'Local Backup (.spdeck)…', it: 'Backup locale (.spdeck)…' },
  print: { ro: 'Tipărește…', en: 'Print…', it: 'Stampa…' },
  closeWindow: { ro: 'Închide fereastra', en: 'Close Window', it: 'Chiudi finestra' },

  edit: { ro: 'Editare', en: 'Edit', it: 'Modifica' },
  undo: { ro: 'Anulează', en: 'Undo', it: 'Annulla' },
  redo: { ro: 'Repetă', en: 'Redo', it: 'Ripeti' },
  cut: { ro: 'Taie', en: 'Cut', it: 'Taglia' },
  copy: { ro: 'Copiază', en: 'Copy', it: 'Copia' },
  paste: { ro: 'Lipește', en: 'Paste', it: 'Incolla' },
  selectAll: { ro: 'Selectează tot', en: 'Select All', it: 'Seleziona tutto' },
  find: { ro: 'Caută…', en: 'Find…', it: 'Trova…' },

  view: { ro: 'Vizualizare', en: 'View', it: 'Vista' },
  commandPalette: { ro: 'Paletă de comenzi…', en: 'Command Palette…', it: 'Tavolozza comandi…' },
  leftPanel: { ro: 'Panou stânga', en: 'Left Panel', it: 'Pannello sinistro' },
  rightPanel: { ro: 'Panou dreapta', en: 'Right Panel', it: 'Pannello destro' },
  zoomIn: { ro: 'Mărește', en: 'Zoom In', it: 'Ingrandisci' },
  zoomOut: { ro: 'Micșorează', en: 'Zoom Out', it: 'Riduci' },
  zoomFit: { ro: 'Potrivește în fereastră', en: 'Fit to Window', it: 'Adatta alla finestra' },
  appearance: { ro: 'Aspect', en: 'Appearance', it: 'Aspetto' },
  fullscreen: { ro: 'Ecran complet', en: 'Enter Full Screen', it: 'Schermo intero' },

  modules: { ro: 'Module', en: 'Modules', it: 'Moduli' },
  modHome: { ro: 'Birou', en: 'Desk', it: 'Scrivania' },
  modOffice: { ro: 'Documente', en: 'Documents', it: 'Documenti' },
  modBooks: { ro: 'Cărți', en: 'Books', it: 'Libri' },
  modSheets: { ro: 'Tabele', en: 'Sheets', it: 'Fogli' },
  modPresentations: { ro: 'Prezentări', en: 'Presentations', it: 'Presentazioni' },
  modInvoice: { ro: 'e-Factura', en: 'e-Invoice', it: 'e-Fattura' },
  modTools: { ro: 'Unelte PDF', en: 'PDF Tools', it: 'Strumenti PDF' },
  modCompare: { ro: 'Compară', en: 'Compare', it: 'Confronta' },
  modScan: { ro: 'Scan & OCR', en: 'Scan & OCR', it: 'Scan & OCR' },
  modPrintStudio: { ro: 'Print Studio', en: 'Print Studio', it: 'Print Studio' },
  modPdfReader: { ro: 'Cititor PDF…', en: 'PDF Reader…', it: 'Lettore PDF…' },
  modEpubReader: { ro: 'Cititor EPUB…', en: 'EPUB Reader…', it: 'Lettore EPUB…' },
  fontStudio: { ro: 'Font Studio…', en: 'Font Studio…', it: 'Font Studio…' },

  slideMenu: { ro: 'Slide', en: 'Slide', it: 'Slide' },
  newSlide: { ro: 'Slide nou', en: 'New Slide', it: 'Nuova slide' },
  duplicateSlide: { ro: 'Duplică slide', en: 'Duplicate Slide', it: 'Duplica slide' },
  deleteSlide: { ro: 'Șterge slide', en: 'Delete Slide', it: 'Elimina slide' },
  speakerNotes: { ro: 'Note prezentator', en: 'Speaker Notes', it: 'Note relatore' },
  present: { ro: 'Prezintă', en: 'Present', it: 'Presenta' },

  insertMenu: { ro: 'Inserare', en: 'Insert', it: 'Inserisci' },
  insertText: { ro: 'Casetă de text', en: 'Text Box', it: 'Casella di testo' },
  insertList: { ro: 'Listă cu marcatori', en: 'Bullet List', it: 'Elenco puntato' },
  insertImage: { ro: 'Imagine locală…', en: 'Local Image…', it: 'Immagine locale…' },
  insertShape: { ro: 'Formă', en: 'Shape', it: 'Forma' },
  insertChart: { ro: 'Grafic', en: 'Chart', it: 'Grafico' },
  insertTable: { ro: 'Tabel', en: 'Table', it: 'Tabella' },

  pdfToolsMenu: { ro: 'Instrumente PDF', en: 'PDF Tools', it: 'Strumenti PDF' },
  toolMerge: { ro: 'Combină PDF', en: 'Merge PDF', it: 'Unisci PDF' },
  toolSplit: { ro: 'Separă / Extrage pagini', en: 'Split / Extract Pages', it: 'Dividi / Estrai pagine' },
  toolOrganize: { ro: 'Reorganizează pagini', en: 'Organize Pages', it: 'Organizza pagine' },
  toolCompress: { ro: 'Comprimă PDF', en: 'Compress PDF', it: 'Comprimi PDF' },
  toolSign: { ro: 'Semnează PDF', en: 'Sign PDF', it: 'Firma PDF' },
  toolRedact: { ro: 'Anonimizează PDF', en: 'Redact PDF', it: 'Oscura PDF' },
  toolImages: { ro: 'Imagini → PDF', en: 'Images to PDF', it: 'Immagini in PDF' },
  toolText: { ro: 'Text → PDF', en: 'Text to PDF', it: 'Testo in PDF' },

  readerMenu: { ro: 'Cititor', en: 'Reader', it: 'Lettore' },
  openAnother: { ro: 'Deschide alt fișier…', en: 'Open Another File…', it: 'Apri un altro file…' },
  closeReader: { ro: 'Închide cititorul', en: 'Close Reader', it: 'Chiudi lettore' },

  windowMenu: { ro: 'Fereastră', en: 'Window', it: 'Finestra' },
  minimize: { ro: 'Minimizează', en: 'Minimize', it: 'Contrai' },
  zoomWindow: { ro: 'Zoom fereastră', en: 'Zoom', it: 'Ridimensiona' },
  bringAllToFront: { ro: 'Adu toate în față', en: 'Bring All to Front', it: 'Porta tutto in primo piano' },

  helpMenu: { ro: 'Ajutor', en: 'Help', it: 'Aiuto' },
  shortcuts: { ro: 'Scurtături de tastatură', en: 'Keyboard Shortcuts', it: 'Scorciatoie da tastiera' },
};

function label(key: keyof typeof MENU_STRINGS, lang: DeskMenuLanguage): string {
  const entry = MENU_STRINGS[key];
  if (lang === 'ro') return entry.ro;
  if (lang === 'it') return entry.it;
  return entry.en;
}

export function buildDeskMacMenuTemplate(
  ctx: DeskMenuContext,
  dispatch: (commandId: string) => void,
  appName = 'Sapira Desk',
): MenuItemConstructorOptions[] {
  const L = (k: keyof typeof MENU_STRINGS) => label(k, ctx.language);
  const fire = (commandId: string) => () => {
    if (DESK_MENU_COMMAND_IDS.has(commandId)) dispatch(commandId);
  };

  const hasWin = ctx.hasWindow;
  const inPresentationDeck = hasWin && ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument;
  const inReader = hasWin && (ctx.overlay === 'pdf' || ctx.overlay === 'epub' || ctx.overlay === 'pptx');

  // 1. App Menu (Sapira Desk)
  const appMenu: MenuItemConstructorOptions = {
    label: appName,
    submenu: [
      { label: L('about'), click: fire('app.about') },
      { type: 'separator' },
      { label: L('preferences'), accelerator: 'Command+,', enabled: hasWin, click: fire('app.preferences') },
      { type: 'separator' },
      { label: L('services'), role: 'services' },
      { type: 'separator' },
      { label: L('hide'), role: 'hide' },
      { label: L('hideOthers'), role: 'hideOthers' },
      { label: L('unhide'), role: 'unhide' },
      { type: 'separator' },
      { label: L('quit'), role: 'quit' },
    ],
  };

  // 2. File Menu (contextual to active module)
  const newLabel =
    ctx.section === 'presentations'
      ? L('newPresentation')
      : ctx.section === 'office'
        ? L('newTextDoc')
        : ctx.section === 'sheets'
          ? L('newWorkbook')
          : L('newDoc');

  const fileSubmenu: MenuItemConstructorOptions[] = [
    { label: newLabel, accelerator: 'Command+N', click: fire('file.new') },
    { label: L('open'), accelerator: 'Command+O', click: fire('file.open') },
  ];

  if (ctx.section === 'presentations' && ctx.overlay === 'none') {
    fileSubmenu.push(
      { label: L('openPptx'), enabled: hasWin, click: fire('nav.presentations') },
      { label: L('importSpdeck'), enabled: hasWin && !ctx.hasOpenDocument, click: fire('file.import.spdeck') },
    );
  }

  fileSubmenu.push({ type: 'separator' });
  fileSubmenu.push({
    label: L('save'),
    accelerator: 'Command+S',
    enabled: hasWin && ctx.supportsSave,
    click: fire('file.save'),
  });

  if (inPresentationDeck) {
    fileSubmenu.push({
      label: L('exportMenu'),
      submenu: [
        { label: L('exportPdf'), click: fire('file.export.pdf') },
        { label: L('exportPptx'), click: fire('file.export.pptx') },
        { label: L('exportSpdeck'), click: fire('file.export.spdeck') },
      ],
    });
  }

  if (hasWin && ctx.supportsPrint) {
    fileSubmenu.push(
      { type: 'separator' },
      { label: L('print'), accelerator: 'Command+P', click: fire('file.print') },
    );
  }

  fileSubmenu.push(
    { type: 'separator' },
    { label: L('closeWindow'), accelerator: 'Command+W', enabled: hasWin, click: fire('file.closeWindow') },
  );

  // 3. Edit Menu (native roles for text clipboard + smart undo/redo without double execution)
  const useCustomCanvasUndo = hasWin && !ctx.isTextInputFocused && ctx.section === 'presentations' && ctx.hasOpenDocument;
  const editSubmenu: MenuItemConstructorOptions[] = [
    useCustomCanvasUndo
      ? { label: L('undo'), accelerator: 'Command+Z', enabled: ctx.canUndo, click: fire('edit.undo') }
      : { label: L('undo'), role: 'undo' },
    useCustomCanvasUndo
      ? { label: L('redo'), accelerator: 'Shift+Command+Z', enabled: ctx.canRedo, click: fire('edit.redo') }
      : { label: L('redo'), role: 'redo' },
    { type: 'separator' },
    { label: L('cut'), role: 'cut' },
    { label: L('copy'), role: 'copy' },
    { label: L('paste'), role: 'paste' },
    { label: L('selectAll'), role: 'selectAll' },
  ];

  if (hasWin && ctx.supportsFind) {
    editSubmenu.push(
      { type: 'separator' },
      { label: L('find'), accelerator: 'Command+F', click: fire('edit.find') },
    );
  }

  // 4. View Menu (real panels, canvas zoom when applicable, Command Palette, Pure/Classic radio, macOS fullscreen — NO DevTools/Reload)
  const viewSubmenu: MenuItemConstructorOptions[] = [
    { label: L('commandPalette'), accelerator: 'Command+Shift+P', enabled: hasWin && !ctx.isPresenting, click: fire('view.commandPalette') },
    { type: 'separator' },
  ];
  if (hasWin && ctx.supportsPanels) {
    viewSubmenu.push(
      { label: L('leftPanel'), type: 'checkbox', checked: ctx.leftPanelVisible, click: fire('view.toggleLeftPanel') },
      { label: L('rightPanel'), type: 'checkbox', checked: ctx.rightPanelVisible, click: fire('view.toggleRightPanel') },
      { type: 'separator' },
    );
  }
  if (hasWin && ctx.supportsCanvasZoom) {
    viewSubmenu.push(
      { label: L('zoomIn'), accelerator: 'Command+Plus', click: fire('view.zoomIn') },
      { label: L('zoomOut'), accelerator: 'Command+-', click: fire('view.zoomOut') },
      { label: L('zoomFit'), accelerator: 'Command+0', click: fire('view.zoomFit') },
      { type: 'separator' },
    );
  }
  viewSubmenu.push(
    {
      label: L('appearance'),
      submenu: [
        { label: 'Pure', type: 'radio', checked: ctx.interfaceMode === 'pure', enabled: hasWin, click: fire('view.mode.pure') },
        { label: 'Classic', type: 'radio', checked: ctx.interfaceMode === 'classic', enabled: hasWin, click: fire('view.mode.classic') },
      ],
    },
    { type: 'separator' },
    { label: L('fullscreen'), role: 'togglefullscreen' },
  );

  // 5. Contextual Module Menu(s)
  const contextualMenus: MenuItemConstructorOptions[] = [];

  if (inReader) {
    contextualMenus.push({
      label: L('readerMenu'),
      submenu: [
        { label: L('openAnother'), click: fire('reader.openAnother') },
        { type: 'separator' },
        { label: L('closeReader'), click: fire('reader.close') },
      ],
    });
  } else if (inPresentationDeck) {
    contextualMenus.push(
      {
        label: L('slideMenu'),
        submenu: [
          { label: L('newSlide'), accelerator: 'Shift+Command+N', click: fire('pres.newSlide') },
          { label: L('duplicateSlide'), accelerator: 'Shift+Command+D', click: fire('pres.duplicateSlide') },
          { label: L('deleteSlide'), click: fire('pres.deleteSlide') },
          { type: 'separator' },
          { label: L('speakerNotes'), click: fire('pres.toggleNotes') },
          { type: 'separator' },
          { label: L('present'), accelerator: 'Option+Command+P', click: fire('pres.present') },
        ],
      },
      {
        label: L('insertMenu'),
        submenu: [
          { label: L('insertText'), click: fire('pres.insertText') },
          { label: L('insertList'), click: fire('pres.insertList') },
          { label: L('insertImage'), click: fire('pres.insertImage') },
          { type: 'separator' },
          { label: L('insertShape'), click: fire('pres.insertShape') },
          { label: L('insertChart'), click: fire('pres.insertChart') },
          { label: L('insertTable'), click: fire('pres.insertTable') },
        ],
      },
    );
  } else if (hasWin && ctx.overlay === 'none' && ctx.section === 'tools') {
    const tabItems: Array<[string, keyof typeof MENU_STRINGS]> = [
      ['merge', 'toolMerge'],
      ['split', 'toolSplit'],
      ['organize', 'toolOrganize'],
      ['compress', 'toolCompress'],
      ['sign', 'toolSign'],
      ['redact', 'toolRedact'],
      ['images', 'toolImages'],
      ['text', 'toolText'],
    ];
    contextualMenus.push({
      label: L('pdfToolsMenu'),
      submenu: tabItems.map(([tabId, strKey]) => ({
        label: L(strKey),
        type: 'radio',
        checked: ctx.toolTab === tabId,
        click: fire(`tools.tab.${tabId}`),
      })),
    });
  } else {
    // Modules menu (available in Desk hub and general modules for fast, real navigation)
    contextualMenus.push({
      label: L('modules'),
      submenu: [
        { label: L('modHome'), type: 'radio', checked: ctx.section === 'home', enabled: hasWin, click: fire('nav.home') },
        { label: L('modOffice'), type: 'radio', checked: ctx.section === 'office', enabled: hasWin, click: fire('nav.office') },
        { label: L('modBooks'), type: 'radio', checked: ctx.section === 'books', enabled: hasWin, click: fire('nav.books') },
        { label: L('modSheets'), type: 'radio', checked: ctx.section === 'sheets', enabled: hasWin, click: fire('nav.sheets') },
        { label: L('modPresentations'), type: 'radio', checked: ctx.section === 'presentations', enabled: hasWin, click: fire('nav.presentations') },
        { label: L('modInvoice'), type: 'radio', checked: ctx.section === 'invoice', enabled: hasWin, click: fire('nav.invoice') },
        { label: L('modTools'), type: 'radio', checked: ctx.section === 'tools', enabled: hasWin, click: fire('nav.tools') },
        { label: L('modCompare'), type: 'radio', checked: ctx.section === 'compare', enabled: hasWin, click: fire('nav.compare') },
        { label: L('modScan'), type: 'radio', checked: ctx.section === 'scan', enabled: hasWin, click: fire('nav.scan') },
        { label: L('modPrintStudio'), type: 'radio', checked: ctx.section === 'print', enabled: hasWin, click: fire('nav.printStudio') },
        { label: 'Design Studio', type: 'radio', checked: ctx.section === 'design', enabled: hasWin, click: fire('nav.designStudio') },
        { type: 'separator' },
        { label: L('modPdfReader'), enabled: hasWin, click: fire('nav.pdf') },
        { label: L('modEpubReader'), enabled: hasWin, click: fire('nav.epub') },
        { label: L('fontStudio'), enabled: hasWin, click: fire('tools.fontStudio') },
      ],
    });
  }

  // 6. Window Menu (native macOS roles)
  const windowMenu: MenuItemConstructorOptions = {
    label: L('windowMenu'),
    role: 'windowMenu',
    submenu: [
      { label: L('minimize'), role: 'minimize' },
      { label: L('zoomWindow'), role: 'zoom' },
      { type: 'separator' },
      { label: L('bringAllToFront'), role: 'front' },
    ],
  };

  // 7. Help Menu (strictly real destinations, no fake URLs or DevTools)
  const helpMenu: MenuItemConstructorOptions = {
    label: L('helpMenu'),
    role: 'help',
    submenu: [
      { label: L('shortcuts'), enabled: hasWin, click: fire('help.shortcuts') },
      { label: L('fontStudio'), enabled: hasWin, click: fire('tools.fontStudio') },
      { type: 'separator' },
      { label: L('about'), click: fire('app.about') },
    ],
  };

  return [
    appMenu,
    { label: L('file'), submenu: fileSubmenu },
    { label: L('edit'), submenu: editSubmenu },
    { label: L('view'), submenu: viewSubmenu },
    ...contextualMenus,
    windowMenu,
    helpMenu,
  ];
}

/** Collect all explicit accelerators in a built menu template (used in unit tests to guarantee zero duplicates). */
export function collectActiveAccelerators(template: MenuItemConstructorOptions[]): string[] {
  const out: string[] = [];
  const walk = (items: MenuItemConstructorOptions[]) => {
    for (const item of items) {
      if (item.visible === false) continue;
      if (item.accelerator && typeof item.accelerator === 'string') {
        out.push(item.accelerator.toLowerCase());
      }
      if (Array.isArray(item.submenu)) {
        walk(item.submenu);
      }
    }
  };
  walk(template);
  return out;
}
