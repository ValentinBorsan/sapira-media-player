import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Download,
  Eraser,
  Eye,
  FileImage,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Layers,
  Library,
  Minimize2,
  PenTool,
  Pin,
  RotateCw,
  Scissors,
  ShieldAlert,
  Stamp,
  Trash2,
} from 'lucide-react';
import { SapiraNoticeBus, SapiraNoticeHost } from '../components/SapiraNoticeHost';
import { PanelTabs, type PanelTabItem } from '../components/SapiraPanelKit';
import { DeskTitleBar, type DeskSection } from './DeskTitleBar';
import { DeskCommandPalette } from './DeskCommandPalette';
import { ToolsHubHeader, type ToolsHubTab } from './tools/ToolsHubHeader';
import {
  FileIntegrityHashTool,
  ImageBatchConverterTool,
  PdfExportImagesTextTool,
  PdfMetadataScrubTool,
  PdfWatermarkTool,
} from './tools/ToolsHubExtras';
import {
  DESK_COMMAND_CATALOG,
  clearPaletteHistory,
  loadPaletteHistory,
  recordPaletteHistory,
  type PaletteRuntimeContext,
} from './commandPaletteEngine';
import {
  dispatchDeskMenuCommand,
  subscribeDeskMenuCapabilities,
  type DeskMenuModuleCapabilities,
} from './deskMenuBridge';
import { OFFICE_DRAFT_KEY, confirmOfficeReplacement } from './officeDraft';
import { DeskOfficeEditor } from './DeskOfficeEditor';
import { DeskSpreadsheetTool } from './DeskSpreadsheetTool';
import { DeskEFacturaTool } from './DeskEFacturaTool';
import { BooksBrand } from './BooksBrand';
import { ModuleSymbol } from './ModuleSymbol';
import { DeskSettingsModal } from './DeskSettingsModal';
import { FontStudioModal } from '../components/FontStudioModal';
import { loadDeskPreferences, saveDeskPreferences, type DeskPreferences } from './deskPreferences';
import {
  DocumentDiffTool,
  PdfCompressorTool,
  PdfOrganizerTool,
  PdfRedactTool,
  PdfSignerTool,
} from './DeskAdvancedTools';
import type { PdfDocumentSource } from '../components/PdfReaderModal';
import type { EpubDocumentSource } from '../components/EpubReaderModal';
import type { PptxDocumentSource } from '../components/PptxViewerModal';
import { tr, isRtlLanguage, type SapiraInterfaceMode, type SapiraLanguage } from '../utils/i18n';
import type { SapiraBookProjectOpenPayload } from '../types/media';
import {
  loadSettings,
} from '../utils/settings';
import {
  downloadPdfBlob,
  getPdfPageCount,
  imagesToPdfBlob,
  mergePdfFiles,
  splitPdfEveryNPages,
  splitPdfFile,
  textToPdfBlob,
  type ImagesToPdfOptions,
} from '../utils/sapiraWorkPdf';
import { parseOfficeFile, type OfficeDocKind, type ParsedOfficeDoc } from '../utils/officeParser';
import { useWorkbookDraft } from './useWorkbookDraft';
import { parseSpreadsheetFile } from '../utils/spreadsheetEngine';
import { parseEFacturaXml, type ParsedEFactura } from '../utils/eFacturaParser';

const PdfReaderModal = lazy(() =>
  import('../components/PdfReaderModal').then((m) => ({ default: m.PdfReaderModal }))
);
const EpubReaderModal = lazy(() =>
  import('../components/EpubReaderModal').then((m) => ({ default: m.EpubReaderModal }))
);
const PptxViewerModal = lazy(() =>
  import('../components/PptxViewerModal').then((m) => ({ default: m.PptxViewerModal }))
);
const EbookModal = lazy(() =>
  import('../components/EbookModal').then((m) => ({ default: m.EbookModal }))
);
const BooksModule = lazy(() =>
  import('./BooksModule').then((m) => ({ default: m.BooksModule }))
);
const ScanStudio = lazy(() =>
  import('./scan/ScanStudio').then((m) => ({ default: m.ScanStudio }))
);
const PresentationStudio = lazy(() =>
  import('./presentations/PresentationStudio').then((m) => ({ default: m.PresentationStudio }))
);
const PrintStudio = lazy(() =>
  import('./print/PrintStudio').then((m) => ({ default: m.PrintStudio }))
);
const DesignStudio = lazy(() =>
  import('./design/DesignStudio').then((m) => ({ default: m.DesignStudio }))
);

type PdfToolTab = 'merge' | 'split' | 'organize' | 'compress' | 'sign' | 'redact' | 'watermark' | 'export-img' | 'metadata' | 'images' | 'text';

interface DeskRecentItem {
  id: string;
  name: string;
  kind: 'PDF' | 'EPUB' | 'PPTX' | 'XLSX' | 'ODS' | 'CSV' | 'XML' | OfficeDocKind;
  openedAt: number;
  pinned?: boolean;
}

const DESK_RECENTS_KEY = 'sapira.desk.recents.v1';

function loadDeskRecents(): DeskRecentItem[] {
  try {
    const raw = localStorage.getItem(DESK_RECENTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as DeskRecentItem[]) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 16) : [];
  } catch {
    return [];
  }
}

function saveDeskRecents(items: DeskRecentItem[]): void {
  try {
    localStorage.setItem(DESK_RECENTS_KEY, JSON.stringify(items.slice(0, 16)));
  } catch {
    // ignore quota errors
  }
}

type Reader =
  | { kind: 'PDF'; source: PdfDocumentSource }
  | { kind: 'EPUB'; source: EpubDocumentSource }
  | { kind: 'PPTX'; source: PptxDocumentSource };

export function SapiraDeskApp() {
  const appearance = window.sapiraDeskAppearance;
  const [settings, setSettings] = useState(() => {
    const { language, typography, motionLevel } = loadSettings();
    return { language, typography, motionLevel, interfaceMode:appearance.initial.mode };
  });
  const [languageError, setLanguageError] = useState(false);
  const [retry, setRetry] = useState<'initialize' | 'save' | null>(appearance.initial.saved ? null : 'initialize');
  function retryAppearance() {
    if (retry === 'save') return setMode(settings.interfaceMode);
    const result = appearance.initialize();
    if (result.saved) {
      setSettings(prev=>({...prev,interfaceMode:result.mode}));
      setRetry(null);
    }
  }
  const [deskPrefs, setDeskPrefs] = useState<DeskPreferences>(() => loadDeskPreferences());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fontStudioOpen, setFontStudioOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const paletteValidIds = useRef(new Set(DESK_COMMAND_CATALOG.map((c) => c.id)));
  const [paletteRecentIds, setPaletteRecentIds] = useState<string[]>(() =>
    loadPaletteHistory(paletteValidIds.current).map((e) => e.id),
  );
  const [section, setSection] = useState<DeskSection>('home');
  const [booksMounted, setBooksMounted] = useState(false);
  const [scanMounted, setScanMounted] = useState(false);
  const [presentationsMounted, setPresentationsMounted] = useState(false);
  const [printMounted, setPrintMounted] = useState(false);
  const [printInitialPdf, setPrintInitialPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [designMounted, setDesignMounted] = useState(false);
  const [pendingBookQueue, setPendingBookQueue] = useState<SapiraBookProjectOpenPayload[]>([]);
  const [toolTab, setToolTab] = useState<PdfToolTab>('merge');
  const [toolsSubHub, setToolsSubHub] = useState<'tools' | 'images' | 'integrity'>('tools');
  const [dragging, setDragging] = useState(false);
  const [recents, setRecents] = useState<DeskRecentItem[]>(() => loadDeskRecents());

  // The home cards keep only the last successfully opened source of each kind.
  const readerRequest = useRef(0);
  const [reader, setReader] = useState<(Reader & { id: number }) | null>(null);
  const [pdfSource, setPdfSource] = useState<PdfDocumentSource | null>(null);
  const [epubSource, setEpubSource] = useState<EpubDocumentSource | null>(null);
  const [ebookCatalogOpen, setEbookCatalogOpen] = useState(false);
  const [pptxSource, setPptxSource] = useState<PptxDocumentSource | null>(null);

  // Word & ODT editor state
  const [officeDoc, setOfficeDoc] = useState<ParsedOfficeDoc | null>(null);
  const [officeMounted, setOfficeMounted] = useState(false);
  const [officeSession, setOfficeSession] = useState(0);
  const officeEdited = useRef(false);
  const officeRequest = useRef(0);
  const [draftClearCount, setDraftClearCount] = useState(0);
  const [officeError, setOfficeError] = useState('');
  const [officeBusy, setOfficeBusy] = useState(false);

  // Spreadsheet & e-Factura state
  const sheets = useWorkbookDraft(settings.language, deskPrefs.autoSaveDraft);
  const { workbook } = sheets;
  const [invoice, setInvoice] = useState<ParsedEFactura | null>(null);
  const [invoiceFileName, setInvoiceFileName] = useState('');

  // PDF Tools state
  const [mergeFiles, setMergeFiles] = useState<File[]>([]);
  const [splitFile, setSplitFile] = useState<File | null>(null);
  const [splitTotalPages, setSplitTotalPages] = useState(0);
  const [splitRange, setSplitRange] = useState('1-3');
  const [splitMode, setSplitMode] = useState<'range' | 'every-n'>('range');
  const [splitChunkSize, setSplitChunkSize] = useState(2);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imgPdfOpts, setImgPdfOpts] = useState<ImagesToPdfOptions>({
    pageSize: 'a4',
    orientation: 'auto',
    marginMm: 10,
  });
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');
  const [toolBusy, setToolBusy] = useState(false);
  const [lastPdf, setLastPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  // File input refs
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const anyFileInputRef = useRef<HTMLInputElement | null>(null);
  const epubInputRef = useRef<HTMLInputElement | null>(null);
  const pptxInputRef = useRef<HTMLInputElement | null>(null);
  const officeInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const splitInputRef = useRef<HTMLInputElement | null>(null);
  const imagesInputRef = useRef<HTMLInputElement | null>(null);
  const requestOpenOfficeFile = useCallback(() => officeInputRef.current?.click(), []);

  const lang = settings.language;

  const selectDeskSection = useCallback((next: DeskSection) => {
    if (next === 'office') setOfficeMounted(true);
    if (next === 'books') setBooksMounted(true);
    if (next === 'scan') setScanMounted(true);
    if (next === 'presentations') setPresentationsMounted(true);
    if (next === 'print') setPrintMounted(true);
    if (next === 'design') setDesignMounted(true);
    setSection(next);
  }, []);

  useEffect(() => {
    const unsubscribe = window.sapira?.onOpenSapiraBookProject((payload) => {
      setPendingBookQueue((prev) => [...prev, payload]);
      selectDeskSection('books');
    });
    return () => unsubscribe?.();
  }, [selectDeskSection]);
  const clearPendingBookProject = useCallback(() => {
    setPendingBookQueue((prev) => prev.slice(1));
  }, []);

  // Native macOS menu system: track text-input focus & active module capabilities
  const [moduleCaps, setModuleCaps] = useState<DeskMenuModuleCapabilities>({});
  const [isTextInputFocused, setIsTextInputFocused] = useState(false);

  useEffect(() => subscribeDeskMenuCapabilities(setModuleCaps), []);

  useEffect(() => {
    const isEditable = (el: EventTarget | null) => {
      const node = el as HTMLElement | null;
      return Boolean(node && (['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName) || node.isContentEditable));
    };
    const onFocusIn = (e: FocusEvent) => {
      const next = isEditable(e.target);
      setIsTextInputFocused((prev) => (prev === next ? prev : next));
    };
    const onFocusOut = () => {
      requestAnimationFrame(() => {
        const next = isEditable(document.activeElement);
        setIsTextInputFocused((prev) => (prev === next ? prev : next));
      });
    };
    window.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('focusout', onFocusOut, true);
    return () => {
      window.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('focusout', onFocusOut, true);
    };
  }, []);

  // Publish minimal, non-sensitive Desk context snapshot to native macOS menu
  useEffect(() => {
    if (window.sapira?.platform !== 'darwin' || !window.sapira?.updateDeskMenuContext) return;
    const overlay = settingsOpen
      ? 'settings'
      : fontStudioOpen
        ? 'fontStudio'
        : reader?.kind === 'PDF'
          ? 'pdf'
          : reader?.kind === 'EPUB'
            ? 'epub'
            : reader?.kind === 'PPTX'
              ? 'pptx'
              : 'none';
    const isPresActive = section === 'presentations' && overlay === 'none';
    void window.sapira.updateDeskMenuContext({
      section,
      overlay,
      language: settings.language,
      interfaceMode: settings.interfaceMode,
      booksSubmode: moduleCaps.booksSubmode || 'library',
      hasOpenDocument: isPresActive ? Boolean(moduleCaps.hasOpenDocument) : Boolean(officeDoc || workbook || invoice),
      isPresenting: isPresActive ? Boolean(moduleCaps.isPresenting) : false,
      canUndo: isPresActive ? Boolean(moduleCaps.canUndo) : false,
      canRedo: isPresActive ? Boolean(moduleCaps.canRedo) : false,
      isTextInputFocused,
      supportsPanels: isPresActive ? Boolean(moduleCaps.supportsPanels) : false,
      leftPanelVisible: isPresActive ? moduleCaps.leftPanelVisible !== false : true,
      rightPanelVisible: isPresActive ? moduleCaps.rightPanelVisible !== false : true,
      supportsCanvasZoom: isPresActive ? Boolean(moduleCaps.supportsCanvasZoom) : false,
      supportsFind: section === 'office' && overlay === 'none',
      supportsPrint: (section === 'office' || section === 'invoice') && overlay === 'none',
      supportsSave: isPresActive ? Boolean(moduleCaps.supportsSave) : (section === 'office' || section === 'sheets'),
      toolTab,
      hasWindow: true,
    });
  }, [
    section,
    settingsOpen,
    fontStudioOpen,
    reader,
    settings.language,
    settings.interfaceMode,
    moduleCaps,
    officeDoc,
    workbook,
    invoice,
    isTextInputFocused,
    toolTab,
  ]);

  // Route native macOS menu commands & Universal Command Palette through ONE shared router
  const executeDeskCommand = useCallback((cmd: string, fromPalette = false) => {
    if (cmd === 'view.commandPalette') {
      if (settingsOpen || fontStudioOpen || ebookCatalogOpen || moduleCaps.isPresenting) return;
      setPaletteOpen((v) => !v);
      return;
    }
    let handled = true;
    if (cmd === 'app.preferences') { setSettingsOpen(true); }
    else if (cmd === 'tools.fontStudio') { setFontStudioOpen(true); }
    else if (cmd === 'view.mode.pure') { setMode('pure'); }
    else if (cmd === 'view.mode.classic') { setMode('classic'); }
    else if (cmd === 'nav.home') { selectDeskSection('home'); }
    else if (cmd === 'nav.office') { selectDeskSection('office'); }
    else if (cmd === 'nav.books') { selectDeskSection('books'); }
    else if (cmd === 'nav.sheets') { selectDeskSection('sheets'); }
    else if (cmd === 'nav.presentations') { selectDeskSection('presentations'); }
    else if (cmd === 'nav.invoice') { selectDeskSection('invoice'); }
    else if (cmd === 'nav.tools') { selectDeskSection('tools'); }
    else if (cmd === 'nav.compare') { selectDeskSection('compare'); }
    else if (cmd === 'nav.scan') { selectDeskSection('scan'); }
    else if (cmd === 'nav.printStudio') { selectDeskSection('print'); }
    else if (cmd === 'nav.designStudio') { selectDeskSection('design'); }
    else if (cmd === 'nav.pdf') { void handleOpenPdfPicker(); }
    else if (cmd === 'nav.epub') { void handleOpenEpubPicker(); }
    else if (cmd.startsWith('tools.tab.')) {
      const nextTab = cmd.slice('tools.tab.'.length) as PdfToolTab;
      selectDeskSection('tools');
      setToolTab(nextTab);
    } else if (cmd === 'reader.close') { closeReader(); }
    else if (cmd === 'reader.openAnother' && reader) {
      if (reader.kind === 'PDF') void handleOpenPdfPicker();
      else if (reader.kind === 'EPUB') void handleOpenEpubPicker();
      else if (reader.kind === 'PPTX') void handleOpenPptxPicker();
    } else if (cmd === 'file.open') {
      if (section === 'office') officeInputRef.current?.click();
      else if (section === 'home' || section === 'tools' || section === 'invoice') anyFileInputRef.current?.click();
      else dispatchDeskMenuCommand(cmd);
    } else if (cmd === 'file.new' && section === 'office') {
      replaceOfficeDocument(null);
    } else if (cmd === 'file.print' && (section === 'office' || section === 'invoice')) {
      window.print();
    } else {
      dispatchDeskMenuCommand(cmd);
      handled = true;
    }

    if (fromPalette && handled && deskPrefs.commandPaletteHistory) {
      const next = recordPaletteHistory(cmd, true, paletteValidIds.current);
      setPaletteRecentIds(next.map((e) => e.id));
    }
  }, [settingsOpen, fontStudioOpen, ebookCatalogOpen, moduleCaps.isPresenting, reader, section, deskPrefs.commandPaletteHistory, selectDeskSection]);

  useEffect(() => {
    const unsub = window.sapira?.onDeskMenuCommand?.((cmd) => executeDeskCommand(cmd, false));
    return () => unsub?.();
  }, [executeDeskCommand]);

  // Global local shortcut: Cmd+Shift+P (macOS browser/non-menu) / Ctrl+Shift+P (Win/Linux)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p') {
        // On macOS Electron the native View menu already owns Command+Shift+P (avoid double toggle)
        if (window.sapira?.platform === 'darwin' && window.sapira?.onDeskMenuCommand) return;
        e.preventDefault();
        executeDeskCommand('view.commandPalette', false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeDeskCommand]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.interface = settings.interfaceMode;
    root.dataset.typography = settings.typography;
    root.dataset.motion = settings.motionLevel;
    root.lang = settings.language;
    root.dir = isRtlLanguage(settings.language) ? 'rtl' : 'ltr';
  }, [settings]);

  function setMode(mode: SapiraInterfaceMode) {
    setSettings(prev=>prev.interfaceMode===mode ? prev : {...prev,interfaceMode:mode});
    setRetry(appearance.save(mode) ? null : 'save');
  }
  const toggleMode = () => setMode(settings.interfaceMode === 'pure' ? 'classic' : 'pure');

  function setLanguage(value: SapiraLanguage) {
    // Language remains shared. Never serialize the Desk mode into Player settings.
    try {
      const storageKey = 'sapira.settings.v1';
      const original = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
      if (!original || typeof original !== 'object' || Array.isArray(original)) throw Error('invalid settings');
      localStorage.setItem(storageKey,JSON.stringify({...original,language:value}));
      setSettings(prev=>({...prev,language:value}));
      setLanguageError(false);
    } catch { setLanguageError(true); }
  }

  const updateDeskPref = <K extends keyof DeskPreferences>(key: K, value: DeskPreferences[K]) => {
    setDeskPrefs((prev) => {
      const next = { ...prev, [key]: value };
      saveDeskPreferences(next);
      return next;
    });
  };

  const rememberDocument = useCallback((name: string, kind: DeskRecentItem['kind']) => {
    setRecents((prev) => {
      const existing = prev.find((item) => item.name === name && item.kind === kind);
      const next: DeskRecentItem[] = [
        { id: `${kind}:${name}`, name, kind, openedAt: Date.now(), pinned: existing?.pinned },
        ...prev.filter((item) => !(item.name === name && item.kind === kind)),
      ].slice(0, 12);
      saveDeskRecents(next);
      return next;
    });
  }, []);

  const togglePinRecent = (id: string) => {
    setRecents((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item));
      saveDeskRecents(next);
      return next;
    });
  };

  const closeReader = () => {
    readerRequest.current++;
    setReader(null);
  };

  const showReader = (next: Reader) => {
    setEbookCatalogOpen(false);
    setReader({ ...next, id: ++readerRequest.current });
  };

  const readerReady = useCallback(() => {
    if (!reader) return;
    if (reader.kind === 'PDF') setPdfSource(reader.source);
    else if (reader.kind === 'EPUB') setEpubSource(reader.source);
    else setPptxSource(reader.source);
    rememberDocument(reader.source.name, reader.kind);
  }, [reader, rememberDocument]);

  const readDocument = async (kind: Reader['kind'], file?: File) => {
    const request = ++readerRequest.current;
    try {
      const pick = { PDF: window.sapira?.openPdf, EPUB: window.sapira?.openEpub, PPTX: window.sapira?.openPptx }[kind];
      if (!file && !pick) {
        const input = { PDF: pdfInputRef, EPUB: epubInputRef, PPTX: pptxInputRef }[kind];
        input.current?.click();
        return;
      }
      const result = file
        ? { name: file.name, path: file.name, data: new Uint8Array(await file.arrayBuffer()) }
        : await pick?.();
      if (!result || request !== readerRequest.current) return;
      const { name, data } = result;
      if (kind === 'PDF') showReader({ kind, source: { name, key: file ? name + ':' + file.size : result.path, data } });
      else showReader({ kind, source: result });
    } catch {
      if (request !== readerRequest.current) return;
      SapiraNoticeBus.show(tr(lang, {
        ro: 'Fișierul nu a putut fi citit. Verifică dacă este disponibil și încearcă din nou.',
        en: 'Could not read the file. Check its availability and try again.',
        it: 'Impossibile leggere il file. Verifica che sia disponibile e riprova.',
      }), 'warning');
    }
  };

  const clearOfficeDraft = () => {
    try {
      localStorage.removeItem(OFFICE_DRAFT_KEY);
      setDraftClearCount(n => n + 1);
      return true;
    } catch {
      SapiraNoticeBus.show(tr(lang, {
        ro: 'Ciorna locală nu a putut fi ștearsă.',
        en: 'The local draft could not be deleted.',
        it: 'Impossibile eliminare la bozza locale.',
      }), 'warning');
      return false;
    }
  };

  const replaceOfficeDocument = (doc: ParsedOfficeDoc | null) => {
    let hasDraft = true;
    try { hasDraft = localStorage.getItem(OFFICE_DRAFT_KEY) !== null; }
    catch { /* Treat inaccessible storage as a potentially recoverable draft. */ }
    if ((officeEdited.current || hasDraft) && !confirmOfficeReplacement(lang)) {
      selectDeskSection('office');
      return false;
    }
    if (hasDraft && !clearOfficeDraft()) return false;
    officeEdited.current = false;
    setOfficeDoc(doc);
    setOfficeSession(n => n + 1);
    setOfficeError('');
    selectDeskSection('office');
    return true;
  };

  const openOfficeFromFile = async (file: File) => {
    const request = ++officeRequest.current;
    setOfficeBusy(true);
    setOfficeError('');
    try {
      const parsed = await parseOfficeFile(file);
      if (request !== officeRequest.current || !replaceOfficeDocument(parsed)) return;
      rememberDocument(file.name, parsed.kind);
    } catch (err) {
      const code = (err as Error)?.message;
      if (request !== officeRequest.current) return;
      selectDeskSection('office');
      setOfficeError(
        code === 'legacy-doc'
          ? tr(lang, {
              ro: 'Fișierele .doc vechi trebuie salvate ca .docx sau .odt.',
              en: 'Old .doc files need to be saved as .docx or .odt.',
              it: 'I vecchi file .doc devono essere salvati come .docx o .odt.',
            })
          : tr(lang, {
              ro: 'Documentul nu a putut fi citit. Folosește .docx sau .odt.',
              en: 'Could not read document. Use .docx or .odt.',
              it: 'Impossibile leggere il documento. Usa .docx o .odt.',
            })
      );
    } finally {
      if (request === officeRequest.current) setOfficeBusy(false);
    }
  };

  const handleOpenPdfPicker = () => readDocument('PDF');
  const handleOpenEpubPicker = () => readDocument('EPUB');
  const handleOpenPptxPicker = () => readDocument('PPTX');

  const handleDropFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length > 0 && images.length === files.length) {
      setImageFiles((prev) => [...prev, ...images]);
      setToolTab('images');
      setSection('tools');
      return;
    }
    const pdfs = files.filter((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (pdfs.length >= 2) {
      setMergeFiles((prev) => [...prev, ...pdfs]);
      setToolTab('merge');
      setSection('tools');
      return;
    }
    const first = files[0];
    const lower = first.name.toLowerCase();
    if (lower.endsWith('.pdf')) await readDocument('PDF', first);
    else if (lower.endsWith('.epub')) await readDocument('EPUB', first);
    else if (lower.endsWith('.pptx')) await readDocument('PPTX', first);
    else if (lower.endsWith('.xlsx') || lower.endsWith('.ods') || lower.endsWith('.csv') || lower.endsWith('.tsv')) {
      try {
        const parsed = await parseSpreadsheetFile(first);
        setSection('sheets');
        if (!sheets.replace(parsed)) return;
        rememberDocument(first.name, parsed.kind === 'TSV' ? 'CSV' : parsed.kind);
      } catch {
        SapiraNoticeBus.show(
          tr(lang, { ro: 'Nu s-a putut deschide tabelul.', en: 'Could not open spreadsheet.', it: 'Impossibile aprire il foglio.' }),
          'warning'
        );
      }
    } else if (lower.endsWith('.xml')) {
      try {
        const parsed = await parseEFacturaXml(first);
        setInvoice(parsed);
        setInvoiceFileName(first.name);
        setSection('invoice');
        rememberDocument(first.name, 'XML');
      } catch {
        SapiraNoticeBus.show(
          tr(lang, { ro: 'XML-ul nu este o e-Factura validă.', en: 'XML is not a valid e-Invoice.', it: 'XML non è una fattura valida.' }),
          'warning'
        );
      }
    } else if (
      lower.endsWith('.docx') ||
      lower.endsWith('.odt') ||
      lower.endsWith('.doc') ||
      lower.endsWith('.rtf') ||
      lower.endsWith('.md') ||
      lower.endsWith('.markdown') ||
      lower.endsWith('.txt') ||
      lower.endsWith('.html') ||
      lower.endsWith('.htm')
    ) {
      await openOfficeFromFile(first);
    } else {
      SapiraNoticeBus.show(
        tr(lang, {
          ro: 'Format nesuportat. Trage PDF, EPUB, DOCX, ODT, RTF, MD, XLSX, ODS, CSV, e-Factura XML, PPTX sau imagini.',
          en: 'Unsupported format. Drop PDF, EPUB, DOCX, ODT, RTF, MD, XLSX, ODS, CSV, e-Invoice XML, PPTX, or images.',
          it: 'Formato non supportato. Trascina PDF, EPUB, DOCX, ODT, RTF, MD, XLSX, ODS, CSV, XML, PPTX o immagini.',
        }),
        'warning'
      );
    }
  };

  const previewPdf = (name: string, bytes: Uint8Array) => {
    showReader({ kind: 'PDF', source: { name, key: `desk:${name}:${Date.now()}`, data: bytes } });
  };

  const runMergePdfs = async () => {
    if (mergeFiles.length < 2 || toolBusy) return;
    setToolBusy(true);
    try {
      const blob = await mergePdfFiles(mergeFiles);
      const name = `Sapira-Merged-${new Date().toISOString().slice(0, 10)}.pdf`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBlob(blob, name);
      setLastPdf({ name, bytes });
      SapiraNoticeBus.show(
        tr(lang, {
          ro: `${mergeFiles.length} PDF-uri unite în ${name}.`,
          en: `Merged ${mergeFiles.length} PDFs into ${name}.`,
          it: `${mergeFiles.length} PDF uniti in ${name}.`,
        }),
        'success'
      );
    } catch {
      SapiraNoticeBus.show(
        tr(lang, { ro: 'Unirea PDF-urilor a eșuat.', en: 'Could not merge PDFs.', it: 'Unione PDF non riuscita.' }),
        'warning'
      );
    } finally {
      setToolBusy(false);
    }
  };

  const runSplitPdf = async () => {
    if (!splitFile || toolBusy) return;
    setToolBusy(true);
    try {
      const base = splitFile.name.replace(/\.pdf$/i, '');
      if (splitMode === 'every-n') {
        const chunks = await splitPdfEveryNPages(splitFile, splitChunkSize);
        for (const chunk of chunks) {
          downloadPdfBlob(chunk.blob, chunk.name);
        }
        if (chunks.length > 0) {
          const firstBytes = new Uint8Array(await chunks[0].blob.arrayBuffer());
          setLastPdf({ name: chunks[0].name, bytes: firstBytes });
        }
        SapiraNoticeBus.show(
          tr(lang, {
            ro: `PDF împărțit în ${chunks.length} fișiere (câte ${splitChunkSize} pag.).`,
            en: `Split PDF into ${chunks.length} files (${splitChunkSize} pages each).`,
            it: `PDF diviso in ${chunks.length} file (${splitChunkSize} pag. ciascuno).`,
          }),
          'success'
        );
      } else {
        const { blob, count } = await splitPdfFile(splitFile, splitRange);
        const name = `${base}-pages.pdf`;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        downloadPdfBlob(blob, name);
        setLastPdf({ name, bytes });
        SapiraNoticeBus.show(
          tr(lang, {
            ro: `Extrase ${count} pagini în ${name}.`,
            en: `Extracted ${count} pages into ${name}.`,
            it: `Estratte ${count} pagine in ${name}.`,
          }),
          'success'
        );
      }
    } catch {
      SapiraNoticeBus.show(
        tr(lang, {
          ro: 'Interval de pagini invalid (ex: 1-3, 5).',
          en: 'Invalid page range (e.g. 1-3, 5).',
          it: 'Intervallo pagine non valido (es: 1-3, 5).',
        }),
        'warning'
      );
    } finally {
      setToolBusy(false);
    }
  };

  const runImagesToPdf = async () => {
    if (imageFiles.length === 0 || toolBusy) return;
    setToolBusy(true);
    try {
      const blob = await imagesToPdfBlob(imageFiles, imgPdfOpts);
      const name = `Sapira-Photos-${new Date().toISOString().slice(0, 10)}.pdf`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBlob(blob, name);
      setLastPdf({ name, bytes });
      SapiraNoticeBus.show(
        tr(lang, { ro: `PDF creat din ${imageFiles.length} imagini.`, en: `Created PDF from ${imageFiles.length} images.`, it: `PDF creato da ${imageFiles.length} immagini.` }),
        'success'
      );
    } catch {
      SapiraNoticeBus.show(
        tr(lang, { ro: 'Nu am putut genera PDF-ul.', en: 'Could not generate PDF.', it: 'Impossibile generare il PDF.' }),
        'warning'
      );
    } finally {
      setToolBusy(false);
    }
  };

  const runTextToPdf = async () => {
    if ((!docTitle.trim() && !docBody.trim()) || toolBusy) return;
    setToolBusy(true);
    try {
      const blob = await textToPdfBlob(docTitle, docBody);
      const slug = (docTitle.trim() || 'Sapira-Document').replace(/[^a-zA-Z0-9\u00C0-\u024F _-]+/g, '').trim().slice(0, 48) || 'Sapira-Document';
      const name = `${slug}.pdf`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBlob(blob, name);
      setLastPdf({ name, bytes });
      SapiraNoticeBus.show(
        tr(lang, { ro: `Salvat: ${name}`, en: `Saved: ${name}`, it: `Salvato: ${name}` }),
        'success'
      );
    } finally {
      setToolBusy(false);
    }
  };

  const toolTabs: ReadonlyArray<PanelTabItem<PdfToolTab>> = [
    { id: 'merge', label: tr(lang, { ro: 'Unire', en: 'Merge', it: 'Unisci' }), icon: <Layers size={14} />, badge: mergeFiles.length || undefined },
    { id: 'split', label: tr(lang, { ro: 'Împărțire', en: 'Split', it: 'Dividi' }), icon: <Scissors size={14} /> },
    { id: 'organize', label: tr(lang, { ro: 'Organizare', en: 'Organize', it: 'Organizza' }), icon: <RotateCw size={14} /> },
    { id: 'compress', label: tr(lang, { ro: 'Compresie', en: 'Compress', it: 'Comprimi' }), icon: <Minimize2 size={14} /> },
    { id: 'sign', label: tr(lang, { ro: 'Semnare', en: 'Sign', it: 'Firma' }), icon: <PenTool size={14} /> },
    { id: 'redact', label: tr(lang, { ro: 'Cenzurare', en: 'Redact', it: 'Censura' }), icon: <ShieldAlert size={14} /> },
    { id: 'watermark', label: tr(lang, { ro: 'Watermark', en: 'Watermark', it: 'Filigrana' }), icon: <Stamp size={14} /> },
    { id: 'export-img', label: tr(lang, { ro: 'PDF → Poze/Text', en: 'PDF → Img/Text', it: 'PDF → Img/Testo' }), icon: <FileImage size={14} /> },
    { id: 'metadata', label: tr(lang, { ro: 'Metadata', en: 'Metadata', it: 'Metadati' }), icon: <Eraser size={14} /> },
    { id: 'images', label: tr(lang, { ro: 'Poze → PDF', en: 'Images → PDF', it: 'Foto → PDF' }), icon: <ImageIcon size={14} />, badge: imageFiles.length || undefined },
    { id: 'text', label: tr(lang, { ro: 'Text → PDF', en: 'Text → PDF', it: 'Testo → PDF' }), icon: <FileText size={14} /> },
  ];

  const sortedRecents = [...recents].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.openedAt - a.openedAt);
  const wordCount = docBody.trim() ? docBody.trim().split(/\s+/).length : 0;

  return (
    <div
      className="desk-shell sapira-shell"
      data-interface={settings.interfaceMode}
      data-theme="jade"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void handleDropFiles(e.dataTransfer.files);
      }}
    >
      {/* Hidden native fallbacks */}
      <input
        ref={anyFileInputRef}
        type="file"
        accept=".pdf,.epub,.docx,.odt,.doc,.rtf,.md,.markdown,.txt,.html,.htm,.xlsx,.ods,.csv,.tsv,.xml,.pptx,image/*"
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          void handleDropFiles(files);
        }}
      />
      <input ref={pdfInputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void readDocument('PDF', f); e.target.value = ''; }} />
      <input ref={epubInputRef} type="file" accept=".epub,application/epub+zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void readDocument('EPUB', f); e.target.value = ''; }} />
      <input ref={pptxInputRef} type="file" accept=".pptx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void readDocument('PPTX', f); e.target.value = ''; }} />
      <input ref={officeInputRef} type="file" accept=".docx,.odt,.doc,.rtf,.md,.markdown,.txt,.html,.htm" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void openOfficeFromFile(f); e.target.value = ''; }} />
      <input ref={mergeInputRef} type="file" accept=".pdf,application/pdf" multiple hidden onChange={(e) => { if (e.target.files) setMergeFiles((p) => [...p, ...Array.from(e.target.files!)]); e.target.value = ''; }} />
      <input
        ref={splitInputRef}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setSplitFile(f);
          const count = await getPdfPageCount(f).catch(() => 0);
          setSplitTotalPages(count);
          if (count > 0) setSplitRange(count === 1 ? '1' : `1-${Math.min(3, count)}`);
        }}
      />
      <input ref={imagesInputRef} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) setImageFiles((p) => [...p, ...Array.from(e.target.files!).filter((f) => f.type.startsWith('image/'))]); e.target.value = ''; }} />

      {dragging && (
        <div className="desk-drop-overlay" aria-live="polite">
          <span>{tr(lang, { ro: 'Eliberează pentru a deschide fișierul', en: 'Drop to open the file', it: 'Rilascia per aprire il file' })}</span>
        </div>
      )}

      {(retry || languageError) && <div className="desk-pref-error" role="alert">
        {tr(lang,{ro:'Preferința nu a putut fi salvată.',en:'Could not save preference.',it:'Impossibile salvare la preferenza.'})}
        {retry && <button className="sp-btn" onClick={retryAppearance}>{tr(lang,{ro:'Reîncearcă',en:'Retry',it:'Riprova'})}</button>}
        {languageError && <button className="sp-btn" onClick={()=>setLanguageError(false)}>{tr(lang,{ro:'Închide',en:'Close',it:'Chiudi'})}</button>}
      </div>}
      <DeskTitleBar
        section={section}
        onSelectSection={selectDeskSection}
        language={lang}
        interfaceMode={settings.interfaceMode}
        onOpenPdf={() => (pdfSource ? showReader({ kind: 'PDF', source: pdfSource }) : void handleOpenPdfPicker())}
        onOpenEpub={() => (epubSource ? showReader({ kind: 'EPUB', source: epubSource }) : void handleOpenEpubPicker())}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenFontStudio={() => setFontStudioOpen(true)}
        onOpenCommandPalette={() => executeDeskCommand('view.commandPalette', false)}
        onSetMode={setMode}
        onSetLanguage={setLanguage}
      />

      <div className={`desk-scroll-area ${section === 'office' ? 'is-editor' : ''} ${section === 'books' || section === 'scan' || section === 'presentations' || section === 'print' || section === 'design' ? 'is-books' : ''}`}>
        <main className={`desk-main ${section === 'office' ? 'desk-main-editor' : ''} ${section === 'books' || section === 'scan' || section === 'presentations' || section === 'print' || section === 'design' ? 'desk-main-books' : ''}`}>
        {section === 'home' && (
          <>
            <section className={`desk-welcome ${dragging ? 'is-dragging' : ''}`}>
              <div className="desk-welcome-art-wrap" aria-hidden="true">
                <img
                  className="desk-welcome-art"
                  src={settings.interfaceMode === 'pure' ? './desk/artwork/folio-pure.webp' : './desk/artwork/folio-classic.webp'}
                  alt=""
                />
              </div>
              <div className="desk-welcome-copy">
                <h1>{tr(lang, { ro: 'Ce lucrăm astăzi?', en: 'What are we working on today?', it: 'A cosa lavoriamo oggi?' })}</h1>
                <p>{tr(lang, {
                  ro: 'Documente, cărți și idei. În ritmul tău.',
                  en: 'Documents, books and ideas. At your own pace.',
                  it: 'Documenti, libri e idee. Al tuo ritmo.',
                })}</p>
                <div className="desk-welcome-actions">
                  <button type="button" className="sp-btn is-primary" onClick={() => anyFileInputRef.current?.click()}>
                    <FileText size={15} />
                    <span>{tr(lang, { ro: 'Deschide fișier', en: 'Open file', it: 'Apri file' })}</span>
                  </button>
                  <button type="button" className="sp-btn" onClick={() => { officeRequest.current++; setOfficeBusy(false); replaceOfficeDocument(null); }}>
                    <FilePlus2 size={15} />
                    <span>{tr(lang, { ro: 'Creează document', en: 'Create document', it: 'Crea documento' })}</span>
                  </button>
                  <button type="button" className="sp-btn" onClick={() => void handleOpenEpubPicker()}>
                    <BookOpen size={15} />
                    <span>{tr(lang, { ro: 'Deschide EPUB', en: 'Open EPUB', it: 'Apri EPUB' })}</span>
                  </button>
                </div>
                <p className="desk-drop-hint">{tr(lang, { ro: 'Trage fișierele aici', en: 'Drop files here', it: 'Trascina i file qui' })}</p>
              </div>
            </section>

            <section>
              <div className="desk-section-head">
                <h2>{tr(lang, { ro: 'Spațiul tău de lucru', en: 'Your workspace', it: 'Il tuo spazio di lavoro' })}</h2>
              </div>
              <div className="desk-module-grid">
                <button type="button" className="desk-card" onClick={() => (pdfSource ? showReader({ kind: 'PDF', source: pdfSource }) : void handleOpenPdfPicker())}>
                  <ModuleSymbol id="pdf" interfaceMode={settings.interfaceMode} />
                  <h3>PDF</h3>
                  <p>{pdfSource ? pdfSource.name : tr(lang, { ro: 'Citire, căutare și tipărire', en: 'Read, search and print', it: 'Leggi, cerca e stampa' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => (epubSource ? showReader({ kind: 'EPUB', source: epubSource }) : void handleOpenEpubPicker())}>
                  <ModuleSymbol id="epub" interfaceMode={settings.interfaceMode} />
                  <h3>EPUB</h3>
                  <p>{epubSource ? epubSource.name : tr(lang, { ro: 'Cărți și semne de carte', en: 'Books and bookmarks', it: 'Libri e segnalibri' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => selectDeskSection('office')}>
                  <ModuleSymbol id="documents" interfaceMode={settings.interfaceMode} />
                  <h3>Word &amp; ODT</h3>
                  <p>{officeDoc ? officeDoc.title : tr(lang, { ro: 'DOCX · ODT · TXT', en: 'DOCX · ODT · TXT', it: 'DOCX · ODT · TXT' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => selectDeskSection('books')}>
                  <span className="sp-work-icon"><BooksBrand interfaceMode={settings.interfaceMode} variant="symbol" compact /></span>
                  <h3>{tr(lang, { ro: 'Sapira Books', en: 'Sapira Books', it: 'Sapira Books' })}</h3>
                  <p>{tr(lang, { ro: 'Scrie și organizează manuscrise.', it: 'Scrivi e organizza i tuoi manoscritti.', en: 'Write and organize your manuscripts.' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => selectDeskSection('scan')}>
                  <ModuleSymbol id="scan" interfaceMode={settings.interfaceMode} />
                  <h3>{tr(lang, { ro: 'Scan & OCR Studio', en: 'Scan & OCR Studio', it: 'Scan & OCR Studio' })}</h3>
                  <p>{tr(lang, { ro: 'Digitalizare locală JPG, PNG și PDF', it: 'Digitalizzazione locale JPG, PNG e PDF', en: 'Local digitization for JPG, PNG & PDF' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => selectDeskSection('print')}>
                  <ModuleSymbol id="print" interfaceMode={settings.interfaceMode} />
                  <h3>Print Studio</h3>
                  <p>{tr(lang, { ro: 'Documente, fotografii, contact sheet și calibrare', it: 'Documenti, foto, provino e calibrazione', en: 'Documents, photos, contact sheet & calibration' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => selectDeskSection('design')}>
                  <ModuleSymbol id="design" interfaceMode={settings.interfaceMode} />
                  <h3>Design Studio</h3>
                  <p>{tr(lang, { ro: 'Flyere, afișe, cărți de vizită și materiale promo', it: 'Volantini, poster, biglietti da visita e promo', en: 'Flyers, posters, business cards & promo design' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => selectDeskSection('presentations')}>
                  <ModuleSymbol id="presentations" interfaceMode={settings.interfaceMode} />
                  <h3>{tr(lang, { ro: 'Prezentări', en: 'Presentations', it: 'Presentazioni' })}</h3>
                  <p>{pptxSource ? pptxSource.name : tr(lang, { ro: 'Creare slide-uri și vizualizare PPTX', en: 'Create slides & view PPTX', it: 'Crea slide e visualizza PPTX' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => setSection('sheets')}>
                  <ModuleSymbol id="sheets" interfaceMode={settings.interfaceMode} />
                  <h3>Excel &amp; Calc</h3>
                  <p>{workbook ? workbook.title : 'XLSX · ODS · CSV'}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => setSection('invoice')}>
                  <ModuleSymbol id="invoice" interfaceMode={settings.interfaceMode} />
                  <h3>{tr(lang, { ro: 'e-Factura XML → PDF', en: 'e-Invoice XML → PDF', it: 'FatturaPA XML → PDF' })}</h3>
                  <p>{invoice ? `#${invoice.invoiceId}` : tr(lang, { ro: 'UBL · FatturaPA', en: 'UBL · FatturaPA', it: 'UBL · FatturaPA' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => setSection('tools')}>
                  <ModuleSymbol id="pdf-tools" interfaceMode={settings.interfaceMode} />
                  <h3>{tr(lang, { ro: 'Unelte PDF', en: 'PDF tools', it: 'Strumenti PDF' })}</h3>
                  <p>{tr(lang, { ro: 'Unire, împărțire și altele', en: 'Merge, split and more', it: 'Unisci, dividi e altro' })}</p>
                </button>
                <button type="button" className="desk-card" onClick={() => setSection('compare')}>
                  <ModuleSymbol id="compare" interfaceMode={settings.interfaceMode} />
                  <h3>{tr(lang, { ro: 'Compară', en: 'Compare', it: 'Confronta' })}</h3>
                  <p>{tr(lang, { ro: 'Compară două documente', en: 'Compare two documents', it: 'Confronta due documenti' })}</p>
                </button>
              </div>
            </section>

            <section className="desk-pdf-quick-section">
              <div className="desk-section-head">
                <h2>{tr(lang, { ro: 'Unelte PDF', en: 'PDF tools', it: 'Strumenti PDF' })}</h2>
              </div>
              <div className="desk-pdf-quick-actions">
                  <button type="button" className="desk-pdf-quick-btn" onClick={() => { setToolTab('merge'); selectDeskSection('tools'); }}><Layers size={16} /><span>{tr(lang, { ro: 'Unește', en: 'Merge', it: 'Unisci' })}</span></button>
                <button type="button" className="desk-pdf-quick-btn" onClick={() => { setToolTab('split'); setSection('tools'); }}><Scissors size={16} /><span>{tr(lang, { ro: 'Separă', en: 'Split', it: 'Dividi' })}</span></button>
                <button type="button" className="desk-pdf-quick-btn" onClick={() => { setToolTab('compress'); setSection('tools'); }}><Minimize2 size={16} /><span>{tr(lang, { ro: 'Comprimă', en: 'Compress', it: 'Comprimi' })}</span></button>
                <button type="button" className="desk-pdf-quick-btn" onClick={() => { setToolTab('organize'); setSection('tools'); }}><RotateCw size={16} /><span>{tr(lang, { ro: 'Rotește', en: 'Rotate', it: 'Ruota' })}</span></button>
                <button type="button" className="desk-pdf-quick-btn" onClick={() => { setToolTab('images'); setSection('tools'); }}><ImageIcon size={16} /><span>{tr(lang, { ro: 'Imagini → PDF', en: 'Images → PDF', it: 'Immagini → PDF' })}</span></button>
                <button type="button" className="desk-pdf-quick-btn is-all-tools" onClick={() => setSection('tools')}><Layers size={16} /><span>{tr(lang, { ro: 'Toate uneltele', en: 'All tools', it: 'Tutti gli strumenti' })}</span></button>
                <span className="desk-pdf-quick-divider" aria-hidden="true" />
                <button type="button" className="desk-pdf-quick-btn is-catalog" onClick={() => setEbookCatalogOpen(true)}><Library size={16} /><span>{tr(lang, { ro: 'Catalog Gutenberg', en: 'Gutenberg catalog', it: 'Catalogo Gutenberg' })}</span></button>
              </div>
              <p className="desk-local-note">{tr(lang, { ro: 'Procesare locală', en: 'Processed locally', it: 'Elaborazione locale' })}</p>
            </section>

            {sortedRecents.length > 0 && (
              <section>
                <div className="desk-section-head">
                  <h2>{tr(lang, { ro: 'Recente și fixate pe birou', en: 'Recent & Pinned on Desk', it: 'Recenti e fissati' })}</h2>
                  <button
                    type="button"
                    className="sp-btn is-sm"
                    onClick={() => {
                      const kept = recents.filter((r) => r.pinned);
                      setRecents(kept);
                      saveDeskRecents(kept);
                    }}
                  >
                    <Trash2 size={12} />
                    <span>{tr(lang, { ro: 'Curăță nefixate', en: 'Clear unpinned', it: 'Pulisci non fissati' })}</span>
                  </button>
                </div>
                <div className="desk-recents-list">
                  {sortedRecents.map((item) => (
                    <div key={item.id} className="desk-recent-row">
                      <span className="sp-lib-quality-tag">{item.kind}</span>
                      <div className="desk-recent-name">
                        <b title={item.name}>{item.name}</b>
                        <small>{new Date(item.openedAt).toLocaleDateString(lang)}</small>
                      </div>
                      <button
                        type="button"
                        className={`sp-btn is-sm ${item.pinned ? 'is-selected' : ''}`}
                        onClick={() => togglePinRecent(item.id)}
                        title={tr(lang, { ro: 'Fixează pe birou', en: 'Pin to desk', it: 'Fissa sulla scrivania' })}
                      >
                        <Pin size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {officeMounted && (
          <DeskOfficeEditor
            key={'office-' + officeSession}
            active={section === 'office'}
            shortcutsEnabled={!reader && !ebookCatalogOpen && !settingsOpen && !fontStudioOpen}
            edited={officeEdited}
            draftClearCount={draftClearCount}
            lang={lang}
            prefs={deskPrefs}
            loadedDoc={officeDoc}
            loading={officeBusy}
            error={officeError}
            onRequestOpenFile={requestOpenOfficeFile}
            onOpenFontStudio={() => setFontStudioOpen(true)}
            onExportedDocument={rememberDocument}
          />
        )}

        {section === 'sheets' && (
          <DeskSpreadsheetTool
            lang={lang}
            workbook={workbook}
            key={'sheets-' + sheets.session}
            onWorkbookChange={sheets.edit}
            onReplace={sheets.replace}
            status={sheets.status}
            autoSave={deskPrefs.autoSaveDraft}
            onRemember={(name, kind) => rememberDocument(name, kind)}
          />
        )}

        {section === 'invoice' && (
          <DeskEFacturaTool
            lang={lang}
            invoice={invoice}
            onInvoiceChange={setInvoice}
            sourceName={invoiceFileName}
            onSourceNameChange={setInvoiceFileName}
            onRemember={(name) => rememberDocument(name, 'XML')}
          />
        )}

        {(section === 'tools' || section === 'compare') && (
          <div className="desk-tools-hub-shell">
            <ToolsHubHeader
              activeTab={section === 'compare' ? 'compare' : toolsSubHub}
              language={lang}
              onSelectTab={(tab: ToolsHubTab) => {
                if (tab === 'compare') {
                  selectDeskSection('compare');
                } else {
                  setToolsSubHub(tab);
                  selectDeskSection('tools');
                }
              }}
              onOpenPdf={() => (pdfSource ? showReader({ kind: 'PDF', source: pdfSource }) : void handleOpenPdfPicker())}
              onOpenEpub={() => (epubSource ? showReader({ kind: 'EPUB', source: epubSource }) : void handleOpenEpubPicker())}
            />
            {section === 'tools' && toolsSubHub === 'images' && (
              <section className="desk-panel-surface desk-tools-compare-panel">
                <ImageBatchConverterTool language={lang} />
              </section>
            )}
            {section === 'tools' && toolsSubHub === 'integrity' && (
              <section className="desk-panel-surface desk-tools-compare-panel">
                <FileIntegrityHashTool language={lang} />
              </section>
            )}
            {section === 'tools' && toolsSubHub === 'tools' && (
          <section
            className="desk-panel-surface desk-pdf-studio"
            onDragOver={(event) => {
              if (toolTab !== 'merge') return;
              event.preventDefault();
              event.stopPropagation();
            }}
            onDrop={(event) => {
              if (toolTab !== 'merge') return;
              const pdfs = Array.from(event.dataTransfer.files).filter((file) => file.name.toLowerCase().endsWith('.pdf'));
              if (pdfs.length === 0) return;
              event.preventDefault();
              event.stopPropagation();
              setDragging(false);
              setMergeFiles((previous) => [...previous, ...pdfs]);
            }}
          >
            <PanelTabs items={toolTabs} activeId={toolTab} ariaLabel="PDF Tools" onSelect={setToolTab} />

            {toolTab === 'merge' && (
              <div className="sp-work-tool">
                <header className="desk-tool-head">
                  <div>
                    <h3>{tr(lang, { ro: 'Unire PDF', en: 'Merge PDFs', it: 'Unisci PDF' })}</h3>
                    <p>{tr(lang, { ro: 'Combină mai multe documente PDF într-un singur fișier, în ordinea dorită, 100% offline.', en: 'Combine multiple PDF documents into a single file in your chosen order, 100% offline.', it: 'Combina più file PDF in un unico documento, nell’ordine desiderato, 100% offline.' })}</p>
                  </div>
                  <div className="sp-work-tool-bar">
                    <button type="button" className={`sp-btn${mergeFiles.length < 2 ? ' is-primary' : ''}`} disabled={toolBusy} onClick={() => mergeInputRef.current?.click()}>
                      <FilePlus2 size={14} />
                      <span>{tr(lang, { ro: 'Adaugă PDF-uri', en: 'Add PDFs', it: 'Aggiungi PDF' })}</span>
                    </button>
                    {mergeFiles.length >= 2 && (
                      <button type="button" className="sp-btn is-primary" disabled={toolBusy} onClick={() => void runMergePdfs()}>
                        <Layers size={14} />
                        <span>{toolBusy ? tr(lang, { ro: 'Se unesc…', en: 'Merging…', it: 'Unione…' }) : tr(lang, { ro: `Unește (${mergeFiles.length})`, en: `Merge (${mergeFiles.length})`, it: `Unisci (${mergeFiles.length})` })}</span>
                      </button>
                    )}
                    {mergeFiles.length > 0 && (
                      <button type="button" className="sp-btn" disabled={toolBusy} onClick={() => setMergeFiles([])}>
                        <Trash2 size={14} />
                        <span>{tr(lang, { ro: 'Golește', en: 'Clear', it: 'Svuota' })}</span>
                      </button>
                    )}
                    {lastPdf && (
                      <button type="button" className="sp-btn" onClick={() => previewPdf(lastPdf.name, lastPdf.bytes)}>
                        <Eye size={14} />
                        <span>{tr(lang, { ro: 'Previzualizează', en: 'Preview PDF', it: 'Anteprima PDF' })}</span>
                      </button>
                    )}
                  </div>
                </header>
                {mergeFiles.length === 0 ? (
                  <div className="sp-work-empty" onClick={() => mergeInputRef.current?.click()}>
                    <span className="desk-tool-empty-ico"><Layers size={24} /></span>
                    <strong>{tr(lang, { ro: 'Trage fișiere PDF aici sau apasă pentru a alege', en: 'Drop PDF files here or click to browse', it: 'Trascina qui i file PDF o clicca per scegliere' })}</strong>
                    <p>{tr(lang, { ro: 'Alege cel puțin 2 fișiere PDF. Originalele rămân nemodificate.', en: 'Select at least 2 PDF files. Originals stay untouched.', it: 'Seleziona almeno 2 file PDF. Gli originali restano invariati.' })}</p>
                  </div>
                ) : (
                  <ul className="sp-work-list">
                    {mergeFiles.map((f, idx) => (
                      <li key={`${f.name}-${idx}`} className="sp-work-list-item">
                        <span className="sp-work-list-index">{idx + 1}</span>
                        <span className="sp-work-list-name">{f.name}</span>
                        <span className="sp-work-list-size">{(f.size / 1024).toFixed(0)} KB</span>
                        <div className="sp-work-list-actions">
                          <button type="button" className="sp-btn is-sm" disabled={idx === 0} onClick={() => setMergeFiles((p) => { const c = [...p]; const [x] = c.splice(idx, 1); c.splice(idx - 1, 0, x); return c; })}><ArrowUp size={13} /></button>
                          <button type="button" className="sp-btn is-sm" disabled={idx === mergeFiles.length - 1} onClick={() => setMergeFiles((p) => { const c = [...p]; const [x] = c.splice(idx, 1); c.splice(idx + 1, 0, x); return c; })}><ArrowDown size={13} /></button>
                          <button type="button" className="sp-btn is-sm" onClick={() => setMergeFiles((p) => p.filter((_, i) => i !== idx))}><Trash2 size={13} /></button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {toolTab === 'split' && (
              <div className="sp-work-tool">
                <header className="desk-tool-head">
                  <div>
                    <h3>{tr(lang, { ro: 'Împărțire & Extragere PDF', en: 'Split & Extract PDF', it: 'Dividi ed Estrai PDF' })}</h3>
                    <p>{tr(lang, { ro: 'Extrage pagini sau intervale exacte într-un PDF nou, păstrând calitatea vectorială.', en: 'Extract exact pages or ranges into a new PDF with full vector fidelity.', it: 'Estrai pagine o intervalli esatti in un nuovo PDF vettoriale.' })}</p>
                  </div>
                  <div className="sp-work-tool-bar">
                    <button type="button" className={`sp-btn${!splitFile ? ' is-primary' : ''}`} disabled={toolBusy} onClick={() => splitInputRef.current?.click()}>
                      <FilePlus2 size={14} />
                      <span>{tr(lang, { ro: 'Alege PDF', en: 'Choose PDF', it: 'Scegli PDF' })}</span>
                    </button>
                    {splitFile && (
                      <button
                        type="button"
                        className="sp-btn is-primary"
                        disabled={toolBusy || (splitMode === 'range' && !splitRange.trim())}
                        onClick={() => void runSplitPdf()}
                      >
                        <Scissors size={14} />
                        <span>
                          {toolBusy
                            ? tr(lang, { ro: 'Se procesează…', en: 'Processing…', it: 'Elaborazione…' })
                            : splitMode === 'every-n'
                              ? tr(lang, {
                                  ro: `Împarte (${Math.max(1, Math.ceil(splitTotalPages / Math.max(1, splitChunkSize)))} fișiere)`,
                                  en: `Split (${Math.max(1, Math.ceil(splitTotalPages / Math.max(1, splitChunkSize)))} files)`,
                                  it: `Dividi (${Math.max(1, Math.ceil(splitTotalPages / Math.max(1, splitChunkSize)))} file)`,
                                })
                              : tr(lang, { ro: 'Extrage paginile', en: 'Extract pages', it: 'Estrai pagine' })}
                        </span>
                      </button>
                    )}
                    {lastPdf && (
                      <button type="button" className="sp-btn" onClick={() => previewPdf(lastPdf.name, lastPdf.bytes)}>
                        <Eye size={14} />
                        <span>{tr(lang, { ro: 'Previzualizează', en: 'Preview PDF', it: 'Anteprima PDF' })}</span>
                      </button>
                    )}
                  </div>
                </header>
                {!splitFile ? (
                  <div className="sp-work-empty" onClick={() => splitInputRef.current?.click()}>
                    <span className="desk-tool-empty-ico"><Scissors size={24} /></span>
                    <strong>{tr(lang, { ro: 'Alege un document PDF de împărțit', en: 'Choose a PDF document to split', it: 'Scegli un documento PDF da dividere' })}</strong>
                    <p>{tr(lang, { ro: 'Poți extrage pagini individuale sau intervale (ex: 1-3, 5, 8-10).', en: 'Extract individual pages or ranges (e.g. 1-3, 5, 8-10).', it: 'Estrai pagine singole o intervalli (es: 1-3, 5, 8-10).' })}</p>
                  </div>
                ) : (
                  <div className="desk-tool-card">
                    <div className="sp-work-field">
                      <label htmlFor="desk-split-range">
                        <strong>{splitFile.name}</strong>
                        <span className="desk-tool-pill">{splitTotalPages} {tr(lang, { ro: 'pagini', en: 'pages', it: 'pagine' })}</span>
                      </label>
                      <div className="desk-tool-presets" style={{ marginBottom: 8 }}>
                        <button
                          type="button"
                          className={`sp-btn is-sm${splitMode === 'range' ? ' is-primary' : ''}`}
                          onClick={() => setSplitMode('range')}
                        >
                          {tr(lang, { ro: 'Interval pagini', en: 'Page range', it: 'Intervallo pagine' })}
                        </button>
                        <button
                          type="button"
                          className={`sp-btn is-sm${splitMode === 'every-n' ? ' is-primary' : ''}`}
                          onClick={() => setSplitMode('every-n')}
                        >
                          {tr(lang, { ro: 'La fiecare N pagini', en: 'Every N pages', it: 'Ogni N pagine' })}
                        </button>
                      </div>
                      {splitMode === 'range' ? (
                        <input
                          id="desk-split-range"
                          type="text"
                          className="sp-input"
                          value={splitRange}
                          onChange={(e) => setSplitRange(e.target.value)}
                          placeholder="1-3, 5, 8-10"
                        />
                      ) : (
                        <div className="desk-tool-presets">
                          {[1, 2, 5, 10].map((n) => (
                            <button
                              key={n}
                              type="button"
                              className={`sp-btn is-sm${splitChunkSize === n ? ' is-primary' : ''}`}
                              onClick={() => setSplitChunkSize(n)}
                            >
                              {n === 1
                                ? tr(lang, { ro: '1 pagină / PDF', en: '1 page / PDF', it: '1 pagina / PDF' })
                                : tr(lang, { ro: `${n} pagini / PDF`, en: `${n} pages / PDF`, it: `${n} pagine / PDF` })}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {splitMode === 'range' && (
                      <div className="desk-tool-presets">
                        <button type="button" className="sp-btn is-sm" onClick={() => setSplitRange('1')}>
                          {tr(lang, { ro: 'Prima pagină', en: 'First page', it: 'Prima pagina' })}
                        </button>
                        {splitTotalPages >= 2 && (
                          <button type="button" className="sp-btn is-sm" onClick={() => setSplitRange(`1-${Math.min(5, splitTotalPages)}`)}>
                            {tr(lang, { ro: `Primele ${Math.min(5, splitTotalPages)}`, en: `First ${Math.min(5, splitTotalPages)}`, it: `Prime ${Math.min(5, splitTotalPages)}` })}
                          </button>
                        )}
                        {splitTotalPages >= 2 && (
                          <button
                            type="button"
                            className="sp-btn is-sm"
                            onClick={() => setSplitRange(Array.from({ length: splitTotalPages }, (_, i) => i + 1).filter((n) => n % 2 === 1).join(', '))}
                          >
                            {tr(lang, { ro: 'Impare', en: 'Odd pages', it: 'Dispari' })}
                          </button>
                        )}
                        {splitTotalPages >= 2 && (
                          <button
                            type="button"
                            className="sp-btn is-sm"
                            onClick={() => setSplitRange(Array.from({ length: splitTotalPages }, (_, i) => i + 1).filter((n) => n % 2 === 0).join(', '))}
                          >
                            {tr(lang, { ro: 'Pare', en: 'Even pages', it: 'Pari' })}
                          </button>
                        )}
                        <button type="button" className="sp-btn is-sm" onClick={() => setSplitRange(`1-${splitTotalPages}`)}>
                          {tr(lang, { ro: 'Toate', en: 'All', it: 'Tutte' })}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {toolTab === 'organize' && <PdfOrganizerTool language={lang} onPreviewPdf={previewPdf} />}
            {toolTab === 'compress' && <PdfCompressorTool language={lang} onPreviewPdf={previewPdf} />}
            {toolTab === 'sign' && <PdfSignerTool language={lang} onPreviewPdf={previewPdf} />}
            {toolTab === 'redact' && <PdfRedactTool language={lang} onPreviewPdf={previewPdf} />}
            {toolTab === 'watermark' && <PdfWatermarkTool language={lang} onPreviewPdf={previewPdf} />}
            {toolTab === 'export-img' && <PdfExportImagesTextTool language={lang} />}
            {toolTab === 'metadata' && <PdfMetadataScrubTool language={lang} onPreviewPdf={previewPdf} />}

            {toolTab === 'images' && (
              <div className="sp-work-tool">
                <header className="desk-tool-head">
                  <div>
                    <h3>{tr(lang, { ro: 'Poze → PDF', en: 'Images → PDF', it: 'Foto → PDF' })}</h3>
                    <p>{tr(lang, { ro: 'Transformă imagini JPG, PNG sau WebP într-un document PDF cu format, orientare și margini configurabile.', en: 'Convert JPG, PNG, or WebP images into a PDF with configurable page format, orientation, and margins.', it: 'Converti immagini JPG, PNG o WebP in un PDF con formato, orientamento e margini configurabili.' })}</p>
                  </div>
                  <div className="sp-work-tool-bar">
                    <button type="button" className={`sp-btn${imageFiles.length === 0 ? ' is-primary' : ''}`} disabled={toolBusy} onClick={() => imagesInputRef.current?.click()}>
                      <FilePlus2 size={14} />
                      <span>{tr(lang, { ro: 'Adaugă imagini', en: 'Add images', it: 'Aggiungi immagini' })}</span>
                    </button>
                    {imageFiles.length > 0 && (
                      <>
                        <button type="button" className="sp-btn is-primary" disabled={toolBusy} onClick={() => void runImagesToPdf()}>
                          <Download size={14} />
                          <span>{toolBusy ? tr(lang, { ro: 'Se generează…', en: 'Generating…', it: 'Generazione…' }) : tr(lang, { ro: `Exportă PDF (${imageFiles.length})`, en: `Export PDF (${imageFiles.length})`, it: `Esporta PDF (${imageFiles.length})` })}</span>
                        </button>
                        <button type="button" className="sp-btn" disabled={toolBusy} onClick={() => setImageFiles([])}>
                          <Trash2 size={14} />
                          <span>{tr(lang, { ro: 'Golește', en: 'Clear', it: 'Svuota' })}</span>
                        </button>
                      </>
                    )}
                    {lastPdf && (
                      <button type="button" className="sp-btn" onClick={() => previewPdf(lastPdf.name, lastPdf.bytes)}>
                        <Eye size={14} />
                        <span>{tr(lang, { ro: 'Previzualizează', en: 'Preview PDF', it: 'Anteprima PDF' })}</span>
                      </button>
                    )}
                  </div>
                </header>
                {imageFiles.length === 0 ? (
                  <div className="sp-work-empty" onClick={() => imagesInputRef.current?.click()}>
                    <span className="desk-tool-empty-ico"><ImageIcon size={24} /></span>
                    <strong>{tr(lang, { ro: 'Alege imagini PNG, JPG sau WebP', en: 'Choose PNG, JPG, or WebP images', it: 'Scegli immagini PNG, JPG o WebP' })}</strong>
                    <p>{tr(lang, { ro: 'Fiecare imagine este încadrată automat pe o pagină A4 curată.', en: 'Each image is cleanly fitted onto an A4 page.', it: 'Ogni immagine viene adattata su una pagina A4.' })}</p>
                  </div>
                ) : (
                  <>
                    <div className="desk-tool-card">
                      <div className="desk-tool-presets" style={{ alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span className="desk-tool-pill">{tr(lang, { ro: 'Format foaie', en: 'Page size', it: 'Formato' })}</span>
                        {([
                          ['a4', 'A4'],
                          ['letter', 'Letter'],
                          ['fit', tr(lang, { ro: 'Mărimea pozei', en: 'Fit image', it: 'Misura foto' })],
                        ] as const).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            className={`sp-btn is-sm${imgPdfOpts.pageSize === val ? ' is-primary' : ''}`}
                            onClick={() => setImgPdfOpts((o) => ({ ...o, pageSize: val }))}
                          >
                            {lbl}
                          </button>
                        ))}
                        {imgPdfOpts.pageSize !== 'fit' && (
                          <>
                            <span className="desk-tool-pill">{tr(lang, { ro: 'Orientare', en: 'Orientation', it: 'Orientamento' })}</span>
                            {([
                              ['auto', 'Auto'],
                              ['portrait', tr(lang, { ro: 'Portret', en: 'Portrait', it: 'Verticale' })],
                              ['landscape', tr(lang, { ro: 'Peisaj', en: 'Landscape', it: 'Orizzontale' })],
                            ] as const).map(([val, lbl]) => (
                              <button
                                key={val}
                                type="button"
                                className={`sp-btn is-sm${imgPdfOpts.orientation === val ? ' is-primary' : ''}`}
                                onClick={() => setImgPdfOpts((o) => ({ ...o, orientation: val }))}
                              >
                                {lbl}
                              </button>
                            ))}
                            <span className="desk-tool-pill">{tr(lang, { ro: 'Margini', en: 'Margins', it: 'Margini' })}</span>
                            {[0, 10, 20].map((mm) => (
                              <button
                                key={mm}
                                type="button"
                                className={`sp-btn is-sm${imgPdfOpts.marginMm === mm ? ' is-primary' : ''}`}
                                onClick={() => setImgPdfOpts((o) => ({ ...o, marginMm: mm }))}
                              >
                                {mm} mm
                              </button>
                            ))}
                          </>
                        )}
                      </div>
                    </div>
                    <ul className="sp-work-list">
                      {imageFiles.map((f, idx) => (
                        <li key={`${f.name}-${idx}`} className="sp-work-list-item">
                          <span className="sp-work-list-index">{idx + 1}</span>
                          <span className="sp-work-list-name">{f.name}</span>
                          <span className="sp-work-list-size">{(f.size / 1024).toFixed(0)} KB</span>
                          <div className="sp-work-list-actions">
                            <button type="button" className="sp-btn is-sm" disabled={idx === 0} onClick={() => setImageFiles((p) => { const c = [...p]; const [x] = c.splice(idx, 1); c.splice(idx - 1, 0, x); return c; })}><ArrowUp size={13} /></button>
                            <button type="button" className="sp-btn is-sm" disabled={idx === imageFiles.length - 1} onClick={() => setImageFiles((p) => { const c = [...p]; const [x] = c.splice(idx, 1); c.splice(idx + 1, 0, x); return c; })}><ArrowDown size={13} /></button>
                            <button type="button" className="sp-btn is-sm" onClick={() => setImageFiles((p) => p.filter((_, i) => i !== idx))}><Trash2 size={13} /></button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}

            {toolTab === 'text' && (
              <div className="sp-work-tool">
                <header className="desk-tool-head">
                  <div>
                    <h3>{tr(lang, { ro: 'Text → PDF', en: 'Text → PDF', it: 'Testo → PDF' })}</h3>
                    <p>{tr(lang, { ro: 'Generează instant un document PDF A4 curat din notițe sau text simplu.', en: 'Instantly generate a clean A4 PDF document from notes or plain text.', it: 'Genera subito un documento PDF A4 pulito da note o testo semplice.' })}</p>
                  </div>
                  <div className="sp-work-tool-bar">
                    <button type="button" className="sp-btn is-primary" disabled={toolBusy || (!docTitle.trim() && !docBody.trim())} onClick={() => void runTextToPdf()}>
                      <Download size={14} />
                      <span>{toolBusy ? tr(lang, { ro: 'Se generează…', en: 'Generating…', it: 'Generazione…' }) : tr(lang, { ro: 'Exportă PDF', en: 'Export PDF', it: 'Esporta PDF' })}</span>
                    </button>
                    {lastPdf && (
                      <button type="button" className="sp-btn" onClick={() => previewPdf(lastPdf.name, lastPdf.bytes)}>
                        <Eye size={14} />
                        <span>{tr(lang, { ro: 'Previzualizează', en: 'Preview PDF', it: 'Anteprima PDF' })}</span>
                      </button>
                    )}
                  </div>
                </header>
                <div className="desk-tool-card">
                  <div className="sp-work-field">
                    <label htmlFor="desk-doc-title">{tr(lang, { ro: 'Titlu document', en: 'Document title', it: 'Titolo documento' })}</label>
                    <input id="desk-doc-title" type="text" className="sp-input" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder={tr(lang, { ro: 'Ex: Proces-verbal ședință', en: 'e.g. Meeting Minutes', it: 'Es: Verbale riunione' })} />
                  </div>
                  <div className="sp-work-field">
                    <label htmlFor="desk-doc-body">
                      <span>{tr(lang, { ro: 'Conținut', en: 'Content', it: 'Contenuto' })}</span>
                      <span className="desk-tool-pill">{wordCount} {tr(lang, { ro: 'cuvinte', en: 'words', it: 'parole' })}</span>
                    </label>
                    <textarea id="desk-doc-body" className="sp-work-textarea" rows={10} value={docBody} onChange={(e) => setDocBody(e.target.value)} placeholder={tr(lang, { ro: 'Scrie sau lipește textul aici…', en: 'Write or paste text here…', it: 'Scrivi o incolla il testo qui…' })} />
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
        {section === 'compare' && (
          <section className="desk-panel-surface desk-tools-compare-panel">
            <DocumentDiffTool language={lang} />
          </section>
        )}
          </div>
        )}
        {booksMounted && (
          <Suspense fallback={<div className="desk-books-empty">{tr(lang, { ro: 'Se încarcă Sapira Books…', it: 'Caricamento Sapira Books…', en: 'Loading Sapira Books…' })}</div>}>
            <BooksModule open={section === 'books'} language={lang} interfaceMode={settings.interfaceMode} pendingOpenFile={pendingBookQueue[0] || null} onPendingOpenFileConsumed={clearPendingBookProject} />
          </Suspense>
        )}
        {scanMounted && (
          <Suspense fallback={<div className="desk-books-empty">{tr(lang, { ro: 'Se încarcă Scan & OCR Studio…', it: 'Caricamento Scan & OCR Studio…', en: 'Loading Scan & OCR Studio…' })}</div>}>
            <ScanStudio open={section === 'scan'} language={lang} />
          </Suspense>
        )}
        {presentationsMounted && (
          <div style={{ display: section === 'presentations' ? 'flex' : 'none', flex: 1, minHeight: 0, width: '100%' }}>
            <Suspense fallback={<div className="desk-books-empty">{tr(lang, { ro: 'Se încarcă Prezentări…', it: 'Caricamento Presentazioni…', en: 'Loading Presentations…' })}</div>}>
              <PresentationStudio language={lang} onOpenPptxPicker={() => void handleOpenPptxPicker()} />
            </Suspense>
          </div>
        )}
        {printMounted && (
          <div style={{ display: section === 'print' ? 'flex' : 'none', flex: 1, minHeight: 0, width: '100%' }}>
            <Suspense fallback={<div className="desk-books-empty">{tr(lang, { ro: 'Se încarcă Print Studio…', it: 'Caricamento Print Studio…', en: 'Loading Print Studio…' })}</div>}>
              <PrintStudio
                open={section === 'print'}
                language={lang}
                initialPdf={printInitialPdf}
                onInitialPdfConsumed={() => setPrintInitialPdf(null)}
              />
            </Suspense>
          </div>
        )}
        {designMounted && (
          <div style={{ display: section === 'design' ? 'flex' : 'none', flex: 1, minHeight: 0, width: '100%' }}>
            <Suspense fallback={<div className="desk-books-empty">{tr(lang, { ro: 'Se încarcă Design Studio…', it: 'Caricamento Design Studio…', en: 'Loading Design Studio…' })}</div>}>
              <DesignStudio
                open={section === 'design'}
                language={lang}
                onSendToPrintStudio={(payload) => {
                  setPrintInitialPdf(payload);
                  selectDeskSection('print');
                }}
              />
            </Suspense>
          </div>
        )}
        </main>
      </div>

      <SapiraNoticeHost />

      <DeskSettingsModal
        open={settingsOpen}
        settings={settings}
        prefs={deskPrefs}
        onSetMode={setMode}
        onSetLanguage={setLanguage}
        onUpdatePref={updateDeskPref}
        onClearRecents={() => {
          setRecents([]);
          saveDeskRecents([]);
        }}
        onClearDraft={clearOfficeDraft}
        onClearPaletteHistory={() => {
          clearPaletteHistory();
          setPaletteRecentIds([]);
        }}
        onClose={() => setSettingsOpen(false)}
      />
      <FontStudioModal open={fontStudioOpen} language={lang} onClose={() => setFontStudioOpen(false)} />

      <DeskCommandPalette
        open={paletteOpen}
        language={lang}
        context={{
          section,
          overlay: settingsOpen
            ? 'settings'
            : fontStudioOpen
              ? 'fontStudio'
              : reader?.kind === 'PDF'
                ? 'pdf'
                : reader?.kind === 'EPUB'
                  ? 'epub'
                  : reader?.kind === 'PPTX'
                    ? 'pptx'
                    : 'none',
          language: lang,
          interfaceMode: settings.interfaceMode,
          hasOpenDocument: section === 'presentations' ? Boolean(moduleCaps.hasOpenDocument) : Boolean(officeDoc || workbook || invoice),
          isPresenting: Boolean(moduleCaps.isPresenting),
          canUndo: section === 'presentations' ? Boolean(moduleCaps.canUndo) : false,
          canRedo: section === 'presentations' ? Boolean(moduleCaps.canRedo) : false,
          supportsPanels: section === 'presentations' ? Boolean(moduleCaps.supportsPanels) : false,
          leftPanelVisible: moduleCaps.leftPanelVisible !== false,
          rightPanelVisible: moduleCaps.rightPanelVisible !== false,
          supportsCanvasZoom: section === 'presentations' ? Boolean(moduleCaps.supportsCanvasZoom) : false,
          supportsFind: section === 'office',
          supportsPrint: section === 'office' || section === 'invoice',
          supportsSave: section === 'presentations' ? Boolean(moduleCaps.supportsSave) : (section === 'office' || section === 'sheets'),
          toolTab,
        } satisfies PaletteRuntimeContext}
        recentIds={deskPrefs.commandPaletteHistory ? paletteRecentIds : []}
        onExecute={(cmdId) => executeDeskCommand(cmdId, true)}
        onClose={() => setPaletteOpen(false)}
      />

      <Suspense fallback={null}>
        {reader?.kind === 'PDF' && (
          <PdfReaderModal
            key={reader.id}
            open
            source={reader.source}
            onReady={readerReady}
            language={lang}
            interfaceMode={settings.interfaceMode}
            onToggleInterfaceMode={toggleMode}
            activeTrackTitle={null}
            isPlaying={false}
            onTogglePlay={() => {}}
            onPickAnotherPdf={handleOpenPdfPicker}
            onClose={closeReader}
          />
        )}
        {reader?.kind === 'EPUB' && (
          <EpubReaderModal
            key={reader.id}
            open
            source={reader.source}
            onReady={readerReady}
            language={lang}
            interfaceMode={settings.interfaceMode}
            onToggleInterfaceMode={toggleMode}
            activeTrackTitle={null}
            isPlaying={false}
            onTogglePlay={() => {}}
            onOpenCatalog={() => { closeReader(); setEbookCatalogOpen(true); }}
            onOpenAnother={handleOpenEpubPicker}
            onClose={closeReader}
          />
        )}
        {reader?.kind === 'PPTX' && (
          <PptxViewerModal
            key={reader.id}
            open
            source={reader.source}
            onReady={readerReady}
            language={lang}
            interfaceMode={settings.interfaceMode}
            onToggleInterfaceMode={toggleMode}
            fontLoaderEnabled
            onOpenAnother={handleOpenPptxPicker}
            onClose={closeReader}
          />
        )}
        {ebookCatalogOpen && (
          <EbookModal
            open={ebookCatalogOpen}
            language={lang}
            interfaceMode={settings.interfaceMode}
            onToggleInterfaceMode={toggleMode}
            onOpenEpub={(source) => showReader({ kind: 'EPUB', source })}
            onClose={() => setEbookCatalogOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
