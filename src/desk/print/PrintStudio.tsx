import { usePhotoSession } from './FineArt';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Printer,
  RefreshCw,
  Scan,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { inspectScanPdf, renderScanPdfPagePreview } from '../scan/scanPdfRenderer';
import { computeScanFitScale } from '../scan/scanViewportMath';
import { SapiraSelect } from '../books/SapiraSelect';
import { subscribeDeskMenuCommand } from '../deskMenuBridge';
import {
  DEFAULT_PRINT_SETTINGS,
  PRINT_MAX_COPIES,
  PRINT_MAX_PDF_BYTES,
  PRINT_PAPER_PROFILES,
  buildPrintPlan,
  buildPrintSubsetPdf,
  detectPaperProfileFromMm,
  parsePrintPageRange,
  ptToMm,
  type PrintJobLifecycleState,
  type PrintOrientation,
  type PrintPaperId,
  type PrintSettings,
  type PrintSourceSnapshot,
  type PrinterDescriptor,
} from './printModel';
import {

  type PhotoAssetSnapshot,
  type PhotoSortMode,
} from './photoPrintModel';
import { PhotoContactWorkspace } from './PhotoContactWorkspace';
import { CompositionWorkspace } from './CompositionWorkspace';
import { CalibrationWorkspace, useCalibrationSession } from './CalibrationWorkspace';
import { dispatchPreparedPdfToNativePrint } from './printNativeHelper';
import './printStudio.css';

type PrintStudioTab = 'documents' | 'photo' | 'contact' | 'composition' | 'calibration';

function sniffPhotoMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.byteLength < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp';
  return null;
}

interface PrintStudioProps {
  open: boolean;
  language: SapiraLanguage;
  initialPdf?: { name: string; bytes: Uint8Array } | null;
  onInitialPdfConsumed?: () => void;
}

const PRINT_UI_PREFS_KEY = 'sapira.print.ui.v1';
function loadPrintUiPrefs(): { left: boolean; right: boolean } {
  try {
    const raw = window.localStorage.getItem(PRINT_UI_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<{ left: boolean; right: boolean }>;
      return { left: Boolean(p.left), right: Boolean(p.right) };
    }
  } catch { /* ignore */ }
  return { left: false, right: false };
}

async function computeSha256(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function PrintStudio({
  open,
  language,
  initialPdf,
  onInitialPdfConsumed,
}: PrintStudioProps) {
  const [activeTab, setActiveTab] = useState<PrintStudioTab>('documents');
  const artSession = usePhotoSession();
  const calibrationSession = useCalibrationSession(artSession.state.settings, language);
  const [photoAssets, setPhotoAssets] = useState<PhotoAssetSnapshot[]>([]);
  const [photoPreviewUrls, setPhotoPreviewUrls] = useState<Record<string, string>>({});
  const [selectedPhotoId, setSelectedPhotoId] = useState('');
  const [photoSortMode, setPhotoSortMode] = useState<PhotoSortMode>('manual');
  const [photoImporting, setPhotoImporting] = useState(false);
  const photoBytesMapRef = useRef<Map<string, Uint8Array>>(new Map());
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const photoPreviewUrlsRef = useRef<Record<string, string>>({});
  photoPreviewUrlsRef.current = photoPreviewUrls;

  useEffect(() => () => {
    for (const url of Object.values(photoPreviewUrlsRef.current)) {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
  }, []);

  const handleImportPhotos = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setPhotoImporting(true);
    setErrorMsg('');
    const added: PhotoAssetSnapshot[] = [];
    const newUrls: Record<string, string> = {};
    let failedCount = 0;
    try {
      for (const file of list) {
        try {
          if (file.size <= 0 || file.size > PRINT_MAX_PDF_BYTES) { failedCount += 1; continue; }
          const bytes = new Uint8Array(await file.arrayBuffer());
          const mime = sniffPhotoMime(bytes);
          if (!mime) { failedCount += 1; continue; }
          const hash = await computeSha256(bytes);
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          const url = URL.createObjectURL(new Blob([copy.buffer], { type: mime }));
          const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
            img.onerror = () => reject(new Error('decode-failed'));
            img.src = url;
          });
          if (dims.w < 1 || dims.h < 1 || dims.w * dims.h > 64_000_000) {
            URL.revokeObjectURL(url);
            failedCount += 1;
            continue;
          }
          const id = `photo-${hash.slice(0, 12)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          // Image already reports upright dimensions. Only pass through unrotated bytes.
          let orientation=1;
          if(mime==='image/jpeg'||mime==='image/png'){
            try {
              const {sniffAndInspectColoringBytes}=await import('../books/coloringModel');
              orientation=sniffAndInspectColoringBytes(bytes).exifOrientation ?? 1;
            } catch { orientation=0; } // unknown metadata requires decoded pixels
          }
          const swap=orientation>=5 && orientation<=8;
          photoBytesMapRef.current.set(id, bytes);
          newUrls[id] = url;
          added.push({
            id,
            displayName: file.name.replace(/[^\p{L}\p{N}._() -]+/gu, '_').slice(0, 96) || 'photo',
            mime,
            byteLength: bytes.byteLength,
            sha256: hash,
            rawWidthPx: swap?dims.h:dims.w,
            rawHeightPx: swap?dims.w:dims.h,
            exifOrientation: orientation,
            widthPx: dims.w,
            heightPx: dims.h,
            included: true,
            addedAt: Date.now(),
          });
        } catch {
          failedCount += 1;
        }
      }
      if (added.length > 0) {
        setPhotoAssets((prev) => [...prev, ...added]);
        setPhotoPreviewUrls((prev) => ({ ...prev, ...newUrls }));
        setSelectedPhotoId((prev) => prev || added[0].id);
      }
      if (failedCount > 0) {
        setErrorMsg(tr(language, {
          ro: `${failedCount} fișier(e) nu au putut fi importate (corupte, prea mari sau format neacceptat).`,
          it: `${failedCount} file non importati (corrotti, troppo grandi o formato non supportato).`,
          en: `${failedCount} file(s) could not be imported (corrupt, too large, or unsupported format).`,
        }));
      }
    } finally {
      setPhotoImporting(false);
    }
  }, [language]);

  const [source, setSource] = useState<PrintSourceSnapshot | null>(null);
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [settings, setSettings] = useState<PrintSettings>(DEFAULT_PRINT_SETTINGS);
  const [settingsRev, setSettingsRev] = useState(1);
  const [printers, setPrinters] = useState<PrinterDescriptor[]>([]);
  const [printersLoading, setPrintersLoading] = useState(false);
  const [printersError, setPrintersError] = useState('');
  const [lifecycle, setLifecycle] = useState<PrintJobLifecycleState>('idle');
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [currentPage, setCurrentPage] = useState(1); // 1-based
  const [pageInput, setPageInput] = useState('1');
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [collapsed, setCollapsed] = useState(() => loadPrintUiPrefs());
  const [viewportSize, setViewportSize] = useState({ w: 720, h: 560 });
  const [previews, setPreviews] = useState<Record<number, string>>({});
  const [previewLoading, setPreviewLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const activeThumbRef = useRef<HTMLButtonElement | null>(null);
  const loadSeqRef = useRef(0);
  const dispatchLockRef = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(PRINT_UI_PREFS_KEY, JSON.stringify(collapsed));
    } catch { /* ignore */ }
  }, [collapsed]);

  // Measure real canvas viewport for Fit scaling
  useEffect(() => {
    if (!open) return;
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = (w: number, h: number) => {
      const nw = Math.floor(w);
      const nh = Math.floor(h);
      if (nw > 60 && nh > 60) {
        setViewportSize((prev) => (Math.abs(prev.w - nw) >= 2 || Math.abs(prev.h - nh) >= 2 ? { w: nw, h: nh } : prev));
      }
    };
    measure(el.clientWidth, el.clientHeight);
    const obs = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) measure(r.width, r.height);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [open, source?.sourceId, collapsed.left, collapsed.right]);

  // Enumerate OS printers via allowlisted Electron IPC
  const refreshPrinters = useCallback(async () => {
    if (!window.sapira?.printListPrinters) {
      setPrinters([]);
      return;
    }
    setPrintersLoading(true);
    setPrintersError('');
    try {
      const list = await window.sapira.printListPrinters();
      setPrinters(list);
      setSettings((prev) => {
        if (prev.printerDeviceId) return prev; // Never silently switch if previously chosen device disappeared
        const def = list.find((p) => p.isDefault);
        return def ? { ...prev, printerDeviceId: def.deviceId } : prev;
      });
    } catch {
      setPrintersError(tr(language, {
        ro: 'Nu am putut enumera imprimantele sistemului.',
        it: 'Impossibile elencare le stampanti di sistema.',
        en: 'Could not enumerate system printers.',
      }));
    } finally {
      setPrintersLoading(false);
    }
  }, [language]);

  useEffect(() => {
    if (open) void refreshPrinters();
  }, [open, refreshPrinters]);

  // Load local PDF bytes safely (never mutates original)
  const loadPdfSource = useCallback(async (displayName: string, bytes: Uint8Array) => {
    const seq = ++loadSeqRef.current;
    setErrorMsg('');
    setStatusNote('');
    if (bytes.byteLength < 8 || bytes.byteLength > PRINT_MAX_PDF_BYTES) {
      setErrorMsg(tr(language, {
        ro: 'Fișierul PDF este gol sau depășește limita de 64 MB.',
        it: 'Il file PDF è vuoto o supera il limite di 64 MB.',
        en: 'PDF file is empty or exceeds the 64 MB limit.',
      }));
      return;
    }
    setLifecycle('loading');
    try {
      const inspected = await inspectScanPdf(bytes);
      const hash = await computeSha256(bytes);
      if (seq !== loadSeqRef.current) return;
      const pages = inspected.pageBoxesPt.map((b, idx) => ({
        pageNumber: idx + 1,
        widthPt: b.width,
        heightPt: b.height,
        widthMm: Number(ptToMm(b.width).toFixed(2)),
        heightMm: Number(ptToMm(b.height).toFixed(2)),
      }));
      const snapshot: PrintSourceSnapshot = {
        sourceId: `pdf-${hash.slice(0, 16)}-${seq}`,
        sourceRevision: seq,
        displayName: displayName.split(/[\\/]/).pop() || 'document.pdf',
        byteLength: bytes.byteLength,
        sha256: hash,
        pageCount: inspected.pageCount,
        pages,
      };
      const detected = pages[0] ? detectPaperProfileFromMm(pages[0].widthMm, pages[0].heightMm) : null;
      setSource(snapshot);
      setSourceBytes(bytes);
      setPreviews({});
      setCurrentPage(1);
      setPageInput('1');
      setSettings((prev) => ({
        ...DEFAULT_PRINT_SETTINGS,
        printerDeviceId: prev.printerDeviceId,
        paperId: detected?.paperId || 'a4',
        orientation: detected?.orientation || 'portrait',
        copies: 1, // Always reset copies to 1 on new job
      }));
      setSettingsRev((r) => r + 1);
      setLifecycle('ready');
    } catch {
      if (seq !== loadSeqRef.current) return;
      setLifecycle(source ? 'ready' : 'error');
      setErrorMsg(tr(language, {
        ro: 'PDF-ul este corupt, criptat sau nesuportat. Alege un alt fișier PDF valid.',
        it: 'Il PDF è corrotto, protetto da password o non supportato.',
        en: 'PDF is corrupted, password-protected, or unsupported. Choose another valid PDF.',
      }));
    }
  }, [language, source]);

  // Accept handoff from PDF Reader modal when provided
  useEffect(() => {
    if (open && initialPdf) {
      void loadPdfSource(initialPdf.name, initialPdf.bytes);
      onInitialPdfConsumed?.();
    }
  }, [open, initialPdf, loadPdfSource, onInitialPdfConsumed]);

  const handleOpenPdf = useCallback(async () => {
    if (window.sapira?.openPdf) {
      try {
        const picked = await window.sapira.openPdf();
        if (picked) await loadPdfSource(picked.name, picked.data);
      } catch {
        setErrorMsg(tr(language, { ro: 'Fișierul PDF nu a putut fi citit.', it: 'Impossibile leggere il PDF.', en: 'Could not read PDF file.' }));
      }
    } else {
      fileInputRef.current?.click();
    }
  }, [loadPdfSource, language]);

  const updateSettings = useCallback((patch: Partial<PrintSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    setSettingsRev((r) => r + 1);
    setStatusNote('');
  }, []);

  const plan = useMemo(
    () => buildPrintPlan(source, settings, printers, settingsRev),
    [source, settings, printers, settingsRev],
  );

  const rangeCheck = useMemo(
    () => (source && settings.pageMode === 'custom' ? parsePrintPageRange(settings.customRange, source.pageCount) : null),
    [source, settings.pageMode, settings.customRange],
  );

  const selectedPageSet = useMemo(() => new Set(plan.selectedPages), [plan.selectedPages]);

  // Render active page + nearby thumbnails lazily (bounded cache, stale cancellation)
  useEffect(() => {
    if (!open || !source || !sourceBytes) return;
    let cancelled = false;
    const targets = new Set<number>([currentPage]);
    for (let p = Math.max(1, currentPage - 3); p <= Math.min(source.pageCount, currentPage + 6); p += 1) {
      targets.add(p);
    }
    const missing = Array.from(targets).filter((p) => !previews[p]);
    if (!missing.length) return;
    setPreviewLoading(!previews[currentPage]);
    void (async () => {
      for (const pageNum of missing) {
        if (cancelled) return;
        try {
          const maxEdge = pageNum === currentPage ? 1400 : 320;
          const url = await renderScanPdfPagePreview(sourceBytes, pageNum - 1, maxEdge);
          if (cancelled) return;
          setPreviews((prev) => ({ ...prev, [pageNum]: url }));
          if (pageNum === currentPage) setPreviewLoading(false);
        } catch {
          if (pageNum === currentPage && !cancelled) setPreviewLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [open, source, sourceBytes, currentPage, previews]);

  // Keep active thumbnail visible
  useEffect(() => {
    if (!open || collapsed.left) return;
    activeThumbRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open, currentPage, collapsed.left]);

  // Compute physical sheet Fit scale in preview viewport
  const fitMetrics = useMemo(
    () => computeScanFitScale(viewportSize.w, viewportSize.h, plan.sheetWidthPt * 1.4, plan.sheetHeightPt * 1.4, 0, 28),
    [viewportSize.w, viewportSize.h, plan.sheetWidthPt, plan.sheetHeightPt],
  );
  const effectiveZoomPct = zoomMode === 'fit' ? fitMetrics.zoomPct : Math.max(25, Math.min(200, zoomMode));
  const sheetDisplayW = zoomMode === 'fit'
    ? fitMetrics.widthPx
    : Math.max(120, Math.round(plan.sheetWidthPt * 1.4 * (effectiveZoomPct / 100)));
  const sheetDisplayH = Math.max(120, Math.round(sheetDisplayW * (plan.sheetHeightPt / Math.max(1, plan.sheetWidthPt))));

  const currentTransform = useMemo(() => {
    const found = plan.pageTransforms.find((t) => t.originalPageNumber === currentPage);
    if (found) return found;
    const geom = source?.pages[currentPage - 1];
    if (!geom) return null;
    const fitRatio = Math.min(plan.sheetWidthPt / Math.max(1, geom.widthPt), plan.sheetHeightPt / Math.max(1, geom.heightPt));
    const scale = settings.scaleMode === 'fit' ? Math.min(1, fitRatio) : 1.0;
    const sw = geom.widthPt * scale;
    const sh = geom.heightPt * scale;
    return {
      originalPageNumber: currentPage,
      sourceWidthPt: geom.widthPt,
      sourceHeightPt: geom.heightPt,
      sheetWidthPt: plan.sheetWidthPt,
      sheetHeightPt: plan.sheetHeightPt,
      scale,
      offsetXPt: (plan.sheetWidthPt - sw) / 2,
      offsetYPt: (plan.sheetHeightPt - sh) / 2,
      overflowsSheet: sw > plan.sheetWidthPt + 0.5 || sh > plan.sheetHeightPt + 0.5,
    };
  }, [plan, currentPage, source, settings.scaleMode]);

  // Explicit print prepare + native OS dialog dispatch (NEVER silent)
  const handleContinueToPrint = useCallback(async () => {
    if (!source || !sourceBytes || !plan.canDispatch || dispatchLockRef.current) return;
    if (plan.warnings.includes('ACTUAL_SCALE_OVERFLOW')) {
      const ok = window.confirm(tr(language, {
        ro: 'La Dimensiune reală (100%), cel puțin o pagină depășește formatul foii alese și poate fi decupată la tipar. Continui spre dialogul de imprimare?',
        it: 'A dimensione reale (100%), almeno una pagina supera il foglio selezionato e potrebbe essere ritagliata. Continuare?',
        en: 'At Actual size (100%), at least one page exceeds the selected sheet and may be clipped. Continue to system print dialog?',
      }));
      if (!ok) return;
    }
    dispatchLockRef.current = true;
    setErrorMsg('');
    setStatusNote('');
    setLifecycle('preparing');
    try {
      const subset = await buildPrintSubsetPdf(sourceBytes, plan);
      // Electron does not report when the system dialog becomes visible.
      if (window.sapira?.printDispatchPdf) {
        const outcome = await dispatchPreparedPdfToNativePrint({
          pdfBytes: subset.bytes, language, transforms:plan.pageTransforms, summary:plan.scaleMode,
          sheetWidthMm: plan.sheetWidthMm,
          sheetHeightMm: plan.sheetHeightMm,
          deviceName: plan.printerDeviceId || undefined,
          copies: plan.copies,
          landscape: plan.orientation === 'landscape',
        });
        if (outcome.status === 'accepted') {
          setLifecycle('accepted');
          setStatusNote(tr(language, {
            ro: 'Job trimis către dialogul sistemului (starea fizică a imprimantei este gestionată de OS).',
            it: 'Lavoro inviato al sistema (lo stato fisico della stampante è gestito dal SO).',
            en: 'Job handed to OS print system (physical printer status is managed by the OS).',
          }));
        } else if (outcome.status === 'cancelled') {
          setLifecycle('cancelled');
          setStatusNote(tr(language, {
            ro: 'Imprimarea a fost anulată în dialogul sistemului. Setările au fost păstrate.',
            it: 'Stampa annullata nella finestra di sistema. Le impostazioni sono state mantenute.',
            en: 'Print was cancelled in the system dialog. Your settings were preserved.',
          }));
        } else if (outcome.status === 'unknown') {
          setLifecycle('unknown');
          setStatusNote(tr(language, {
            ro: 'Dialogul de imprimare s-a închis; starea imprimantei nu este disponibilă.',
            it: 'La finestra di stampa si è chiusa; lo stato della stampante non è disponibile.',
            en: 'Print dialog closed; printer status is unavailable.',
          }));
        } else {
          setLifecycle('error');
          setErrorMsg(tr(language, {
            ro: `Dialogul de imprimare nu a putut finaliza (${outcome.message || 'eroare'}).`,
            it: `Errore stampa (${outcome.message || 'errore'}).`,
            en: `Print dialog failed (${outcome.message || 'error'}).`,
          }));
        }
      } else {
        setLifecycle('error');
        setErrorMsg(tr(language, {
          ro: 'Dialogul nativ de imprimare necesită aplicația desktop Sapira Desk (Electron).',
          it: 'La stampa nativa richiede l’app desktop Sapira Desk (Electron).',
          en: 'Native system print dialog requires the Sapira Desk desktop (Electron) runtime.',
        }));
      }
    } catch {
      setLifecycle('error');
      setErrorMsg(tr(language, {
        ro: 'Pregătirea PDF-ului pentru imprimare a eșuat.',
        it: 'Preparazione PDF per la stampa non riuscita.',
        en: 'Failed to prepare PDF subset for printing.',
      }));
    } finally {
      dispatchLockRef.current = false;
    }
  }, [source, sourceBytes, plan, language]);

  // Cmd+P / Ctrl+P inside Print Studio only (never silent, guarded by plan.canDispatch)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        void handleContinueToPrint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleContinueToPrint]);

  // Connect to shared 1.4/1.5 Desk command bus
  useEffect(() => {
    if (!open) return;
    return subscribeDeskMenuCommand((cmd) => {
      if (cmd === 'file.open') void handleOpenPdf();
      else if (cmd === 'file.print') void handleContinueToPrint();
      else if (cmd === 'view.toggleLeftPanel') setCollapsed((c) => ({ ...c, left: !c.left }));
      else if (cmd === 'view.toggleRightPanel') setCollapsed((c) => ({ ...c, right: !c.right }));
      else if (cmd === 'view.zoomIn') setZoomMode(Math.min(200, effectiveZoomPct + 15));
      else if (cmd === 'view.zoomOut') setZoomMode(Math.max(25, effectiveZoomPct - 15));
      else if (cmd === 'view.zoomFit') setZoomMode('fit');
    });
  }, [open, handleOpenPdf, handleContinueToPrint, effectiveZoomPct]);

  if (!open) return null;

  const isBusy = lifecycle === 'preparing' || lifecycle === 'dialogOpen' || lifecycle === 'loading';

  const commitPageInput = () => {
    if (!source) return;
    const n = Number(pageInput.trim());
    if (Number.isInteger(n) && n >= 1 && n <= source.pageCount) {
      setCurrentPage(n);
    } else {
      setPageInput(String(currentPage));
    }
  };

  return (
    <section
      className={`sp-print-studio${collapsed.left ? ' is-left-collapsed' : ''}${collapsed.right ? ' is-right-collapsed' : ''}`}
      aria-label="Print Studio"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) {
            const bytes = new Uint8Array(await f.arrayBuffer());
            await loadPdfSource(f.name, bytes);
          }
        }}
      />

      <input
        ref={photoInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void handleImportPhotos(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Local Compact Header */}
      <header className="sp-print-head">
        <div className="sp-print-head-left">
          <span className="sp-print-brand"><Printer size={16} /> Print Studio</span>
          <div className="sp-print-tabs" role="tablist" aria-label="Print Studio modes">
            <button type="button" role="tab" aria-selected={activeTab === 'documents'} className={activeTab === 'documents' ? 'is-active' : ''} onClick={() => setActiveTab('documents')}>
              {tr(language, { ro: 'Documente', it: 'Documenti', en: 'Documents' })}
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'photo'} className={activeTab === 'photo' ? 'is-active' : ''} onClick={() => setActiveTab('photo')}>
              {tr(language, { ro: 'Fotografii', it: 'Foto', en: 'Photos' })}
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'contact'} className={activeTab === 'contact' ? 'is-active' : ''} onClick={() => setActiveTab('contact')}>
              {tr(language, { ro: 'Planșă contact', it: 'Provino contatto', en: 'Contact Sheet' })}
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'composition'} className={activeTab === 'composition' ? 'is-active' : ''} onClick={() => setActiveTab('composition')}>
              {tr(language, { ro: 'Compoziție', it: 'Composizione', en: 'Composition' })}
            </button>
            <button type="button" role="tab" aria-selected={activeTab === 'calibration'} className={activeTab === 'calibration' ? 'is-active' : ''} onClick={() => setActiveTab('calibration')}>
              {tr(language, { ro: 'Calibrare', it: 'Calibrazione', en: 'Calibration' })}
            </button>
          </div>
          {activeTab === 'documents' && source && (
            <>
              <span className="sp-print-sep" aria-hidden="true" />
              <strong className="sp-print-docname" title={source.displayName}>{source.displayName}</strong>
              <span className="sp-print-source-tag">{tr(language, { ro: 'PDF local', it: 'PDF locale', en: 'Local PDF' })}</span>
            </>
          )}
        </div>
        <div className="sp-print-head-right">
          {activeTab === 'documents' ? (
            <button type="button" className="sp-btn is-sm" disabled={isBusy} onClick={() => void handleOpenPdf()}>
              <FolderOpen size={14} />{tr(language, { ro: 'Deschide PDF', it: 'Apri PDF', en: 'Open PDF' })}
            </button>
          ) : activeTab !== 'calibration' ? (
            <button type="button" className="sp-btn is-sm" disabled={photoImporting} onClick={() => photoInputRef.current?.click()}>
              <FolderOpen size={14} />{tr(language, { ro: 'Adaugă fotografii', it: 'Aggiungi foto', en: 'Add photos' })}
            </button>
          ) : null}
          <button
            type="button"
            className="sp-btn is-sm"
            disabled={printersLoading}
            title={tr(language, { ro: 'Actualizează lista imprimantelor', it: 'Aggiorna stampanti', en: 'Refresh printers' })}
            onClick={() => void refreshPrinters()}
          >
            <RefreshCw size={14} />
          </button>
          <button
            type="button"
            className="sp-btn is-sm"
            aria-label={tr(language, { ro: 'Panou pagini', it: 'Pannello pagine', en: 'Toggle pages rail' })}
            onClick={() => setCollapsed((c) => ({ ...c, left: !c.left }))}
          >
            {collapsed.left ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
          </button>
          <button
            type="button"
            className="sp-btn is-sm"
            aria-label={tr(language, { ro: 'Panou setări', it: 'Pannello impostazioni', en: 'Toggle print settings' })}
            onClick={() => setCollapsed((c) => ({ ...c, right: !c.right }))}
          >
            {collapsed.right ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="sp-print-banner is-error" role="alert">
          <AlertCircle size={15} />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusNote && !errorMsg && (
        <div className="sp-print-banner is-info" role="status">
          <Check size={15} />
          <span>{statusNote}</span>
        </div>
      )}

      {activeTab === 'calibration' ? (
        <CalibrationWorkspace
          language={language}
          printers={printers}
          settings={artSession.state.settings}
          onUpdateSettings={artSession.setSettings}
          session={calibrationSession}
        />
      ) : activeTab === 'composition' ? (
        <CompositionWorkspace
          language={language}
          printers={printers}
          collapsed={collapsed}
          photoAssets={photoAssets}
          photoBytes={photoBytesMapRef.current}
          photoPreviewUrls={photoPreviewUrls}
          onPickPhotos={() => photoInputRef.current?.click()}
        />
      ) : activeTab !== 'documents' ? (
        <PhotoContactWorkspace
          artSession={artSession}
          calibrationSession={calibrationSession}
          onOpenCalibration={() => setActiveTab('calibration')}
          mode={activeTab}
          language={language}
          printers={printers}
          collapsed={collapsed}
          assets={photoAssets}
          assetBytes={photoBytesMapRef.current}
          previewUrls={photoPreviewUrls}
          selectedId={selectedPhotoId}
          sortMode={photoSortMode}
          importing={photoImporting}
          onSelectId={setSelectedPhotoId}
          onSetSortMode={setPhotoSortMode}
          onTestPhoto={async()=>{
            const canvas=document.createElement('canvas');
            canvas.width=2100;canvas.height=2970;
            const ctx=canvas.getContext('2d');
            if(!ctx)return;
            ctx.fillStyle='white';ctx.fillRect(0,0,2100,2970);
            ctx.lineWidth=3;ctx.strokeRect(2,2,2096,2966);
            ctx.fillStyle='black';ctx.fillRect(16,16,50,14);
            ctx.fillRect(950,1484,200,2);ctx.fillRect(1049,1385,2,200);
            canvas.toBlob(blob=>{
              if(blob) void handleImportPhotos([new File([blob],'Sapira-Test.png',{type:'image/png'})]);
            },'image/png');
          }}
          onPickPhotos={() => photoInputRef.current?.click()}
          onToggleIncluded={(id) => setPhotoAssets((prev) => prev.map((a) => (a.id === id ? { ...a, included: !a.included } : a)))}
          onMoveOrder={(id, dir) => setPhotoAssets((prev) => {
            const idx = prev.findIndex((a) => a.id === id);
            const target = idx + dir;
            if (idx < 0 || target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            const [item] = next.splice(idx, 1);
            next.splice(target, 0, item);
            return next;
          })}
          onRemoveAsset={(id) => {
            setPhotoAssets((prev) => {
              const next = prev.filter((a) => a.id !== id);
              if (selectedPhotoId === id) setSelectedPhotoId(next[0]?.id || '');
              return next;
            });
            photoBytesMapRef.current.delete(id);
            const u = photoPreviewUrlsRef.current[id];
            if (u && u.startsWith('blob:')) URL.revokeObjectURL(u);
          }}
        />
      ) : !source ? (
        <div className="sp-print-empty">
          <div className="sp-print-empty-card">
            <span className="sp-print-empty-ico"><Printer size={28} /></span>
            <h2>Print Studio</h2>
            <p>{tr(language, {
              ro: 'Deschide un document PDF local pentru a verifica formatul foii, intervalul de pagini, copiile și scalarea înainte de dialogul de imprimare al sistemului.',
              it: 'Apri un documento PDF locale per verificare formato foglio, intervallo pagine, copie e scala prima della finestra di stampa di sistema.',
              en: 'Open a local PDF to verify paper format, page range, copies, and scaling before confirming in the system print dialog.',
            })}</p>
            <button type="button" className="sp-btn is-primary" onClick={() => void handleOpenPdf()}>
              <FolderOpen size={15} />{tr(language, { ro: 'Deschide un PDF', it: 'Apri un PDF', en: 'Open a PDF' })}
            </button>
            <small>{tr(language, { ro: 'Nu modifică fișierul original · Fără tipărire silențioasă', it: 'Non modifica il file originale · Nessuna stampa silenziosa', en: 'Original file untouched · No silent printing' })}</small>
          </div>
        </div>
      ) : (
        <div className="sp-print-workspace">
          {/* Left Page Thumbnails Rail */}
          {!collapsed.left && (
            <aside className="sp-print-rail" aria-label={tr(language, { ro: 'Pagini PDF', it: 'Pagine PDF', en: 'PDF pages' })}>
              <div className="sp-print-rail-head">
                <strong>{tr(language, { ro: 'Pagini', it: 'Pagine', en: 'Pages' })}</strong>
                <span>{plan.selectedPageCount} / {source.pageCount}</span>
              </div>
              <div className="sp-print-rail-list">
                {source.pages.map((pg) => {
                  const isCurrent = pg.pageNumber === currentPage;
                  const isIncluded = selectedPageSet.has(pg.pageNumber);
                  return (
                    <button
                      key={pg.pageNumber}
                      ref={isCurrent ? activeThumbRef : undefined}
                      type="button"
                      aria-current={isCurrent ? 'page' : undefined}
                      className={`sp-print-thumb${isCurrent ? ' is-current' : ''}${isIncluded ? ' is-included' : ' is-excluded'}`}
                      onClick={() => {
                        setCurrentPage(pg.pageNumber);
                        setPageInput(String(pg.pageNumber));
                      }}
                    >
                      <span className="sp-print-thumb-paper">
                        {previews[pg.pageNumber] ? (
                          <img src={previews[pg.pageNumber]} alt="" loading="lazy" />
                        ) : (
                          <span className="sp-print-thumb-ph">{pg.pageNumber}</span>
                        )}
                      </span>
                      <span className="sp-print-thumb-meta">
                        <span>{pg.pageNumber}</span>
                        <small>{isIncluded ? tr(language, { ro: 'Inclusă', it: 'Inclusa', en: 'Included' }) : tr(language, { ro: 'Omisă', it: 'Esclusa', en: 'Skipped' })}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Center Preview Canvas */}
          <main className="sp-print-stage">
            <div className="sp-print-canvas-bar">
              <div className="sp-print-bar-group">
                <button
                  type="button"
                  className="sp-btn is-sm"
                  disabled={currentPage <= 1}
                  aria-label={tr(language, { ro: 'Pagina anterioară', it: 'Pagina precedente', en: 'Previous page' })}
                  onClick={() => { const p = Math.max(1, currentPage - 1); setCurrentPage(p); setPageInput(String(p)); }}
                >
                  <ChevronLeft size={14} />
                </button>
                <input
                  className="sp-print-page-input"
                  value={pageInput}
                  aria-label={tr(language, { ro: 'Număr pagină', it: 'Numero pagina', en: 'Page number' })}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={commitPageInput}
                  onKeyDown={(e) => { if (e.key === 'Enter') commitPageInput(); }}
                />
                <span className="sp-print-page-total">/ {source.pageCount}</span>
                <button
                  type="button"
                  className="sp-btn is-sm"
                  disabled={currentPage >= source.pageCount}
                  aria-label={tr(language, { ro: 'Pagina următoare', it: 'Pagina successiva', en: 'Next page' })}
                  onClick={() => { const p = Math.min(source.pageCount, currentPage + 1); setCurrentPage(p); setPageInput(String(p)); }}
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              <div className="sp-print-bar-group">
                <span className={`sp-print-inc-pill${selectedPageSet.has(currentPage) ? ' is-in' : ' is-out'}`}>
                  {selectedPageSet.has(currentPage)
                    ? tr(language, { ro: 'Inclusă la tipar', it: 'Inclusa nella stampa', en: 'Included in print' })
                    : tr(language, { ro: 'Neinclusă în interval', it: 'Fuori intervallo', en: 'Excluded by range' })}
                </span>
              </div>

              <div className="sp-print-bar-group">
                <button type="button" className="sp-btn is-sm" aria-label={tr(language, { ro: 'Micșorează', it: 'Riduci', en: 'Zoom out' })} onClick={() => setZoomMode(Math.max(25, effectiveZoomPct - 15))}>−</button>
                <button
                  type="button"
                  className={`sp-btn is-sm${zoomMode === 'fit' ? ' is-selected' : ''}`}
                  onClick={() => setZoomMode(zoomMode === 'fit' ? 100 : 'fit')}
                >
                  <Scan size={13} />{zoomMode === 'fit' ? `${tr(language, { ro: 'Potrivește', it: 'Adatta', en: 'Fit' })} (${fitMetrics.zoomPct}%)` : `${effectiveZoomPct}%`}
                </button>
                <button type="button" className="sp-btn is-sm" aria-label={tr(language, { ro: 'Mărește', it: 'Ingrandisci', en: 'Zoom in' })} onClick={() => setZoomMode(Math.min(200, effectiveZoomPct + 15))}>+</button>
              </div>
            </div>

            <div className="sp-print-viewport" ref={viewportRef}>
              <div
                className="sp-print-sheet"
                style={{ width: `${sheetDisplayW}px`, height: `${sheetDisplayH}px` }}
              >
                {previewLoading && !previews[currentPage] ? (
                  <span className="sp-print-loading">{tr(language, { ro: 'Se pregătește previzualizarea…', it: 'Preparazione anteprima…', en: 'Preparing preview…' })}</span>
                ) : previews[currentPage] && currentTransform ? (
                  <img
                    src={previews[currentPage]}
                    alt={`${source.displayName} — p.${currentPage}`}
                    draggable={false}
                    className="sp-print-page-img"
                    style={{
                      width: `${(currentTransform.sourceWidthPt * currentTransform.scale / plan.sheetWidthPt) * 100}%`,
                      height: `${(currentTransform.sourceHeightPt * currentTransform.scale / plan.sheetHeightPt) * 100}%`,
                      left: `${(currentTransform.offsetXPt / plan.sheetWidthPt) * 100}%`,
                      top: `${(currentTransform.offsetYPt / plan.sheetHeightPt) * 100}%`,
                    }}
                  />
                ) : null}
              </div>
            </div>
          </main>

          {/* Right Inspector — Fixed Order: Imprimantă, Hârtie, Orientare, Pagini, Copii, Scalare */}
          {!collapsed.right && (
            <aside className="sp-print-inspector" aria-label={tr(language, { ro: 'Setări imprimare', it: 'Impostazioni stampa', en: 'Print settings' })}>
              <div className="sp-print-insp-body">
                {/* 1. Imprimantă */}
                <div className="sp-print-sec">
                  <label className="sp-print-sec-title">{tr(language, { ro: 'Imprimantă', it: 'Stampante', en: 'Printer' })}</label>
                  <SapiraSelect
                    value={settings.printerDeviceId}
                    ariaLabel={tr(language, { ro: 'Imprimantă', it: 'Stampante', en: 'Printer' })}
                    options={[
                      { value: '', label: tr(language, { ro: 'Alege în dialogul sistemului', it: 'Scegli nella finestra di sistema', en: 'Choose in system dialog' }) },
                      ...printers.map((p) => ({
                        value: p.deviceId,
                        label: p.isDefault ? `${p.displayName} (${tr(language, { ro: 'implicită', it: 'predefinita', en: 'default' })})` : p.displayName,
                      })),
                    ]}
                    onChange={(val) => updateSettings({ printerDeviceId: val })}
                  />
                  {printersError && <small className="sp-print-err">{printersError}</small>}
                  {plan.warnings.includes('PRINTER_DISAPPEARED') && (
                    <small className="sp-print-err">{tr(language, { ro: 'Imprimanta selectată nu mai este disponibilă. Alege o altă destinație.', it: 'Stampante non più disponibile.', en: 'Selected printer is no longer available. Choose another destination.' })}</small>
                  )}
                  {printers.length === 0 && !printersLoading && (
                    <small className="sp-print-hint">{tr(language, { ro: 'Nicio imprimantă locală detectată; poți folosi opțiunile din dialogul sistemului.', it: 'Nessuna stampante rilevata; usa la finestra di sistema.', en: 'No local printer detected; system dialog options remain available.' })}</small>
                  )}
                </div>

                {/* 2. Hârtie */}
                <div className="sp-print-sec">
                  <label className="sp-print-sec-title">{tr(language, { ro: 'Hârtie', it: 'Carta', en: 'Paper' })}</label>
                  <SapiraSelect
                    value={settings.paperId}
                    ariaLabel={tr(language, { ro: 'Format hârtie', it: 'Formato carta', en: 'Paper size' })}
                    options={Object.values(PRINT_PAPER_PROFILES).map((p) => ({ value: p.id, label: p.label }))}
                    onChange={(val) => updateSettings({ paperId: val as PrintPaperId })}
                  />
                  <small className="sp-print-hint">
                    {tr(language, { ro: 'Margini hardware necunoscute; verifică în dialogul sistemului.', it: 'Margini hardware sconosciuti; verifica nella finestra di sistema.', en: 'Hardware margins unknown; verify in the system dialog.' })}
                  </small>
                </div>

                {/* 3. Orientare */}
                <div className="sp-print-sec">
                  <span className="sp-print-sec-title">{tr(language, { ro: 'Orientare', it: 'Orientamento', en: 'Orientation' })}</span>
                  <div className="sp-print-seg">
                    {([
                      ['portrait', tr(language, { ro: 'Portret', it: 'Verticale', en: 'Portrait' })],
                      ['landscape', tr(language, { ro: 'Peisaj', it: 'Orizzontale', en: 'Landscape' })],
                    ] as Array<[PrintOrientation, string]>).map(([ori, lbl]) => (
                      <button
                        key={ori}
                        type="button"
                        className={settings.orientation === ori ? 'is-active' : ''}
                        onClick={() => updateSettings({ orientation: ori })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Pagini */}
                <div className="sp-print-sec">
                  <span className="sp-print-sec-title">{tr(language, { ro: 'Pagini', it: 'Pagine', en: 'Pages' })}</span>
                  <div className="sp-print-seg">
                    <button
                      type="button"
                      className={settings.pageMode === 'all' ? 'is-active' : ''}
                      onClick={() => updateSettings({ pageMode: 'all' })}
                    >
                      {tr(language, { ro: `Toate (${source.pageCount})`, it: `Tutte (${source.pageCount})`, en: `All (${source.pageCount})` })}
                    </button>
                    <button
                      type="button"
                      className={settings.pageMode === 'custom' ? 'is-active' : ''}
                      onClick={() => updateSettings({ pageMode: 'custom', customRange: settings.customRange || `1-${source.pageCount}` })}
                    >
                      {tr(language, { ro: 'Interval', it: 'Intervallo', en: 'Range' })}
                    </button>
                  </div>
                  {settings.pageMode === 'custom' && (
                    <>
                      <input
                        className="sp-print-text-input"
                        value={settings.customRange}
                        placeholder="1-3, 5, 8-10"
                        aria-label={tr(language, { ro: 'Interval de pagini', it: 'Intervallo pagine', en: 'Page range' })}
                        onChange={(e) => updateSettings({ customRange: e.target.value })}
                      />
                      {rangeCheck && !rangeCheck.ok ? (
                        <small className="sp-print-err">
                          {tr(language, {
                            ro: `Interval invalid (folosește pagini între 1 și ${source.pageCount}, ex: 1-3, 5).`,
                            it: `Intervallo non valido (usa pagine tra 1 e ${source.pageCount}, es: 1-3, 5).`,
                            en: `Invalid range (use pages 1–${source.pageCount}, e.g. 1-3, 5).`,
                          })}
                        </small>
                      ) : rangeCheck?.ok && rangeCheck.hadDuplicatesOrOverlap ? (
                        <small className="sp-print-hint">
                          {tr(language, { ro: `Normalizat: ${rangeCheck.normalizedText}`, it: `Normalizzato: ${rangeCheck.normalizedText}`, en: `Normalized: ${rangeCheck.normalizedText}` })}
                        </small>
                      ) : null}
                    </>
                  )}
                </div>

                {/* 5. Copii */}
                <div className="sp-print-sec">
                  <div className="sp-print-sec-row">
                    <label htmlFor="sp-print-copies" className="sp-print-sec-title">{tr(language, { ro: 'Copii', it: 'Copie', en: 'Copies' })}</label>
                    <div className="sp-print-stepper">
                      <button type="button" disabled={settings.copies <= 1} onClick={() => updateSettings({ copies: Math.max(1, settings.copies - 1) })}>−</button>
                      <input
                        id="sp-print-copies"
                        type="number"
                        min={1}
                        max={PRINT_MAX_COPIES}
                        value={settings.copies}
                        onChange={(e) => updateSettings({ copies: Number(e.target.value) })}
                      />
                      <button type="button" disabled={settings.copies >= PRINT_MAX_COPIES} onClick={() => updateSettings({ copies: Math.min(PRINT_MAX_COPIES, settings.copies + 1) })}>+</button>
                    </div>
                  </div>
                </div>

                {/* 6. Scalare */}
                <div className="sp-print-sec">
                  <span className="sp-print-sec-title">{tr(language, { ro: 'Scalare', it: 'Scala', en: 'Scaling' })}</span>
                  <div className="sp-print-seg">
                    <button
                      type="button"
                      className={settings.scaleMode === 'fit' ? 'is-active' : ''}
                      onClick={() => updateSettings({ scaleMode: 'fit' })}
                    >
                      {tr(language, { ro: 'Potrivește (Fit)', it: 'Adatta (Fit)', en: 'Fit to page' })}
                    </button>
                    <button
                      type="button"
                      className={settings.scaleMode === 'actual' ? 'is-active' : ''}
                      onClick={() => updateSettings({ scaleMode: 'actual' })}
                    >
                      {tr(language, { ro: 'Reală (100%)', it: 'Reale (100%)', en: 'Actual (100%)' })}
                    </button>
                  </div>
                  {plan.warnings.includes('ACTUAL_SCALE_OVERFLOW') && (
                    <div className="sp-print-warn">
                      <AlertTriangle size={13} />
                      <span>{tr(language, { ro: 'La 100%, conținutul depășește foaia și poate fi decupat.', it: 'Al 100% il contenuto supera il foglio e può essere ritagliato.', en: 'At 100%, content exceeds the sheet and may be clipped.' })}</span>
                    </div>
                  )}
                  {plan.warnings.includes('SOURCE_SIZE_VARIES') && (
                    <small className="sp-print-hint">
                      {tr(language, { ro: 'PDF-ul conține pagini cu dimensiuni fizice diferite.', it: 'Il PDF contiene pagine di dimensioni diverse.', en: 'Source PDF contains mixed physical page sizes.' })}
                    </small>
                  )}
                </div>
              </div>

              {/* Sticky Summary & Primary Action */}
              <div className="sp-print-insp-footer">
                <div className="sp-print-summary">
                  <strong>
                    {plan.selectedPageCount} {tr(language, { ro: plan.selectedPageCount === 1 ? 'pagină' : 'pagini', it: plan.selectedPageCount === 1 ? 'pagina' : 'pagine', en: plan.selectedPageCount === 1 ? 'page' : 'pages' })}
                    {' × '}{plan.copies} {tr(language, { ro: plan.copies === 1 ? 'copie' : 'copii', it: plan.copies === 1 ? 'copia' : 'copie', en: plan.copies === 1 ? 'copy' : 'copies' })}
                    {' = '}{plan.totalContentPages} {tr(language, { ro: 'pagini conținut', it: 'pagine contenuto', en: 'content pages' })}
                  </strong>
                  <small>{PRINT_PAPER_PROFILES[settings.paperId].label} · {settings.orientation === 'landscape' ? tr(language, { ro: 'Peisaj', it: 'Orizzontale', en: 'Landscape' }) : tr(language, { ro: 'Portret', it: 'Verticale', en: 'Portrait' })}</small>
                </div>
                <button
                  type="button"
                  className="sp-btn is-primary sp-print-cta"
                  disabled={!plan.canDispatch || isBusy}
                  onClick={() => void handleContinueToPrint()}
                >
                  <Printer size={15} />
                  {lifecycle === 'preparing'
                    ? tr(language, { ro: 'Se pregătește PDF…', it: 'Preparazione PDF…', en: 'Preparing PDF…' })
                    : lifecycle === 'dialogOpen'
                      ? tr(language, { ro: 'Dialog sistem deschis…', it: 'Finestra sistema aperta…', en: 'System dialog open…' })
                      : tr(language, { ro: 'Continuă la imprimare…', it: 'Continua alla stampa…', en: 'Continue to Print…' })}
                </button>
                <small className="sp-print-cta-sub">
                  {tr(language, { ro: 'Confirmare în dialogul sistemului', it: 'Conferma nella finestra di sistema', en: 'Confirm in the system dialog' })}
                </small>
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Compact Status Bar */}
      <footer className="sp-print-statusbar" role="status">
        <div>
          {activeTab === 'documents' ? (
            source ? (
              <>
                <span>{tr(language, { ro: 'Pagina', it: 'Pagina', en: 'Page' })} {currentPage} / {source.pageCount}</span>
                {source.pages[currentPage - 1] && (
                  <span>{source.pages[currentPage - 1].widthMm.toFixed(0)} × {source.pages[currentPage - 1].heightMm.toFixed(0)} mm</span>
                )}
                <span>SHA-256: {source.sha256.slice(0, 10)}…</span>
              </>
            ) : (
              <span>{tr(language, { ro: 'Niciun PDF încărcat', it: 'Nessun PDF caricato', en: 'No PDF loaded' })}</span>
            )
          ) : (
            <span>
              {photoAssets.length > 0
                ? `${photoAssets.length} ${tr(language, { ro: photoAssets.length === 1 ? 'fotografie încărcată' : 'fotografii încărcate', it: 'foto caricate', en: photoAssets.length === 1 ? 'photo loaded' : 'photos loaded' })}`
                : tr(language, { ro: 'Nicio fotografie încărcată', it: 'Nessuna foto caricata', en: 'No photos loaded' })}
            </span>
          )}
        </div>
        <div>
          <span>{tr(language, { ro: 'Foaie țintă:', it: 'Foglio:', en: 'Target sheet:' })} {plan.sheetWidthMm.toFixed(0)} × {plan.sheetHeightMm.toFixed(0)} mm</span>
        </div>
      </footer>
    </section>
  );
}
