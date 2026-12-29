import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  Download,
  Eye,
  FilePlus2,
  FileText,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scan,
  ScanLine,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import {
  DEFAULT_TONAL_RECIPE,
  ScanValidationError,
  TONAL_PRESETS,
  appendPagesToSession,
  applyEditRecipeToPage,
  attachOcrResultToPage,
  batchApplyEditRecipe,
  createEmptyScanSession,
  duplicateScanPage,
  isNonDegenerateQuad,
  removeScanPage,
  reorderScanPages,
  resetPageEditRecipe,
  rotateScanPage,
  sanitizeScanFileName,
  sniffAndValidateScanBytes,
  updatePageOcrWord,
  type EditRecipe,
  type ScanPointNorm,
  type ScanSession,
  type ScanSessionSummary,
  type ScanTonalPreset,
  type ScanTonalRecipe,
  type SourceAsset,
} from './scanModel';
import { estimateDeskewAngleDeg, isRecipeIdentity, renderScanPageWithRecipe } from './scanImageLab';
import {
  assembleOcrPlainText,
  buildOcrResultFromRaw,
  getLowConfidenceQueue,
  ocrBoxToViewportPct,
  pruneNoiseOcrWords,
  removeOcrWordInResult,
  type OcrLangCode,
} from './scanOcr';
import {
  DEFAULT_SCAN_EXPORT_OPTIONS,
  buildDefaultExportStem,
  buildScanExportPlan,
  buildScanPdf,
  buildScanTxtUtf8,
  computeBytesSha256Hex,
  evaluateScanPreflight,
  type ScanExportMode,
  type ScanExportOptions,
  type ScanExportReceipt,
  type ScanImageQuality,
  type ScanPhysicalSizePolicy,
  type ScanPreflightFinding,
  type ScanRenderedExportPage,
} from './scanExport';
import { inspectScanPdf, renderScanPdfPagePreview } from './scanPdfRenderer';
import {
  clampScanZoomPct,
  computeScanFitScale,
  screenPointToNormalizedImagePoint,
} from './scanViewportMath';
import { subscribeDeskMenuCommand } from '../deskMenuBridge';
import { SapiraSelect } from '../books/SapiraSelect';
import {
  deleteScanSession,
  listScanSessions,
  loadScanSession,
  readScanAssetBytes,
  saveScanAssetBytes,
  saveScanSession,
  sha256Hex,
} from './scanStore';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

const SCAN_UI_PREFS_KEY = 'sapira.scan.ui.v1';
function loadScanUiPrefs(): { thumbs: boolean; inspector: boolean } {
  try {
    const raw = window.localStorage.getItem(SCAN_UI_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<{ thumbs: boolean; inspector: boolean }>;
      return { thumbs: Boolean(p.thumbs), inspector: Boolean(p.inspector) };
    }
  } catch { /* ignore storage errors */ }
  return { thumbs: false, inspector: false };
}

function formatBytes(bytes: number, language: SapiraLanguage): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString(language, { maximumFractionDigits: 1 })} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString(language, { maximumFractionDigits: 2 })} MB`;
}

function errorLabel(err: unknown, language: SapiraLanguage): string {
  if (err instanceof ScanValidationError) {
    const map: Record<ScanValidationError['code'], { ro: string; it: string; en: string }> = {
      'scan-empty-file': { ro: 'Fișierul este gol.', it: 'Il file è vuoto.', en: 'File is empty.' },
      'scan-file-too-large': { ro: 'Fișierul depășește limita de 64 MB.', it: 'Il file supera il limite di 64 MB.', en: 'File exceeds the 64 MB limit.' },
      'scan-unsupported-format': { ro: 'Format neacceptat. Folosește JPG, PNG sau PDF valid.', it: 'Formato non supportato. Usa JPG, PNG o PDF valido.', en: 'Unsupported format. Use valid JPG, PNG, or PDF.' },
      'scan-corrupt-image': { ro: 'Imaginea este coruptă sau incompletă.', it: 'Immagine corrotta o incompleta.', en: 'Image is corrupted or truncated.' },
      'scan-decode-bomb': { ro: 'Imaginea depășește limita de siguranță (64 MP / 16384 px).', it: 'L’immagine supera il limite di sicurezza (64 MP / 16384 px).', en: 'Image exceeds safety limits (64 MP / 16384 px).' },
      'scan-pdf-encrypted': { ro: 'PDF-ul este protejat cu parolă și nu poate fi importat.', it: 'Il PDF è protetto da password e non può essere importato.', en: 'Password-protected PDFs cannot be imported.' },
      'scan-pdf-corrupt': { ro: 'PDF-ul este corupt sau invalid.', it: 'Il PDF è corrotto o non valido.', en: 'PDF is corrupted or invalid.' },
      'scan-pdf-too-many-pages': { ro: 'PDF-ul depășește limita de 200 pagini per import.', it: 'Il PDF supera il limite di 200 pagine per importazione.', en: 'PDF exceeds the 200-page per-import limit.' },
      'scan-invalid-session': { ro: 'Sesiunea locală este invalidă sau incompletă.', it: 'La sessione locale non è valida o è incompleta.', en: 'Local session is invalid or incomplete.' },
    };
    return tr(language, map[err.code]);
  }
  return tr(language, {
    ro: 'Operațiunea a eșuat. Fișierul original a rămas neatins.',
    it: 'Operazione non riuscita. Il file originale è rimasto intatto.',
    en: 'Operation failed. Source file was not modified.',
  });
}

export function ScanStudio({ open, language }: { open: boolean; language: SapiraLanguage }) {
  const [sessions, setSessions] = useState<ScanSessionSummary[]>([]);
  const [session, setSession] = useState<ScanSession | null>(null);
  const [selectedPageId, setSelectedPageId] = useState('');
  const [history, setHistory] = useState<ScanSession[]>([]);
  const [future, setFuture] = useState<ScanSession[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dragPageId, setDragPageId] = useState('');
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [collapsed, setCollapsed] = useState(() => loadScanUiPrefs());
  const [viewportSize, setViewportSize] = useState({ w: 720, h: 520 });
  const [previewDims, setPreviewDims] = useState<{ w: number; h: number }>({ w: 800, h: 1120 });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const activeThumbRef = useRef<HTMLDivElement | null>(null);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'lab' | 'ocr' | 'export' | 'details'>('lab');
  const [showBefore, setShowBefore] = useState(false);
  const [cropEditing, setCropEditing] = useState(false);
  const [draftRecipe, setDraftRecipe] = useState<EditRecipe | null>(null);
  const [editedPreviewUrl, setEditedPreviewUrl] = useState<string | null>(null);
  const [ocrLangs, setOcrLangs] = useState<OcrLangCode[]>(() => (language === 'it' ? ['ita'] : language === 'en' ? ['eng'] : ['ron']));
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrOverlayVisible, setOcrOverlayVisible] = useState(true);
  const [selectedWordId, setSelectedWordId] = useState('');
  const [exportOptions, setExportOptions] = useState<ScanExportOptions>(DEFAULT_SCAN_EXPORT_OPTIONS);
  const [exportRunning, setExportRunning] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const [lastReceipt, setLastReceipt] = useState<ScanExportReceipt | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const quadStageRef = useRef<HTMLDivElement | null>(null);
  const draggingCornerRef = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const sessionRef = useRef<ScanSession | null>(null);
  sessionRef.current = session;
  const previewsRef = useRef<Record<string, string>>({});
  previewsRef.current = previews;
  const assetBytesCacheRef = useRef<Map<string, Uint8Array>>(new Map());

  const refreshSessionsList = useCallback(async () => {
    try {
      const list = await listScanSessions();
      setSessions(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  // Load most recent local session on mount (or create fresh empty session without demo data)
  useEffect(() => {
    if (!open) return;
    let active = true;
    void (async () => {
      const list = await refreshSessionsList();
      if (!active) return;
      if (!sessionRef.current) {
        if (list.length > 0) {
          try {
            const loaded = await loadScanSession(list[0].id);
            if (!active) return;
            setSession(loaded);
            setSelectedPageId(loaded.orderedPageIds[0] || '');
            setSaveState('saved');
            return;
          } catch {
            // Fall through to fresh session if corrupted
          }
        }
        const fresh = createEmptyScanSession(tr(language, { ro: 'Sesiune nouă', it: 'Nuova sessione', en: 'New session' }));
        setSession(fresh);
        setSelectedPageId('');
        setSaveState('saved');
      }
    })();
    return () => { active = false; };
  }, [open, language, refreshSessionsList]);

  // Persist local UI panel preferences (never written into scan session document)
  useEffect(() => {
    try {
      window.localStorage.setItem(SCAN_UI_PREFS_KEY, JSON.stringify(collapsed));
    } catch { /* ignore storage errors */ }
  }, [collapsed]);

  // Measure real drawable canvas viewport for exact Fit scaling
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
  }, [open, session?.id, collapsed.thumbs, collapsed.inspector]);

  // Keep active page thumbnail visible when navigating via keyboard or toolbar
  useEffect(() => {
    if (!open || collapsed.thumbs) return;
    activeThumbRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open, selectedPageId, collapsed.thumbs]);

  // Revoke object URLs & clear pending save timer on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      for (const url of Object.values(previewsRef.current)) {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      }
    };
  }, []);

  const persistNow = useCallback(async (target: ScanSession) => {
    setSaveState('saving');
    try {
      await saveScanSession(target);
      setSaveState('saved');
      void refreshSessionsList();
    } catch {
      setSaveState('error');
      setError(tr(language, { ro: 'Salvarea sesiunii a eșuat.', it: 'Salvataggio sessione non riuscito.', en: 'Failed to save session.' }));
    }
  }, [language, refreshSessionsList]);

  const commitSession = useCallback((next: ScanSession, undoable = true) => {
    if (undoable && sessionRef.current) {
      setHistory((prev) => [...prev.slice(-39), sessionRef.current!]);
      setFuture([]);
    }
    setSession(next);
    setSaveState('dirty');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void persistNow(next);
    }, 350);
  }, [persistNow]);

  // Lazy preview rendering for pages in active session
  useEffect(() => {
    if (!open || !session) return;
    let cancelled = false;
    const renderMissing = async () => {
      for (const pageId of session.orderedPageIds) {
        if (cancelled) return;
        const page = session.pages[pageId];
        if (!page) continue;
        const cacheKey = `${session.id}:${page.sourceRef}:${page.sourcePageIndex}`;
        if (previewsRef.current[cacheKey]) continue;
        const asset = session.assets[page.sourceRef];
        if (!asset) continue;
        try {
          let bytes = assetBytesCacheRef.current.get(`${session.id}:${asset.id}`);
          if (!bytes) {
            bytes = await readScanAssetBytes(session.id, asset.id);
            assetBytesCacheRef.current.set(`${session.id}:${asset.id}`, bytes);
          }
          if (cancelled) return;
          if (asset.mime === 'application/pdf') {
            const dataUrl = await renderScanPdfPagePreview(bytes, page.sourcePageIndex, 1400);
            if (!cancelled) setPreviews((prev) => ({ ...prev, [cacheKey]: dataUrl }));
          } else {
            const copy = new Uint8Array(bytes.byteLength);
            copy.set(bytes);
            const blobUrl = URL.createObjectURL(new Blob([copy.buffer], { type: asset.mime }));
            if (!cancelled) setPreviews((prev) => ({ ...prev, [cacheKey]: blobUrl }));
          }
        } catch {
          // Graceful per-page preview failure
        }
      }
    };
    void renderMissing();
    return () => { cancelled = true; };
  }, [open, session]);

  const handleImportFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length || importing) return;
    setError('');
    setImporting(true);
    try {
      let current = sessionRef.current || createEmptyScanSession(tr(language, { ro: 'Sesiune nouă', it: 'Nuova sessione', en: 'New session' }));
      let firstAddedId = '';
      for (const file of list) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const sniffed = sniffAndValidateScanBytes(bytes);
        const hash = await sha256Hex(bytes);
        const assetId = `asset-${hash.slice(0, 24)}`;
        const stored = await saveScanAssetBytes(current.id, assetId, bytes);
        if (stored.sha256 !== hash) throw new Error('scan-asset-hash-mismatch');
        assetBytesCacheRef.current.set(`${current.id}:${assetId}`, bytes);

        if (sniffed.mime === 'application/pdf') {
          const pdfInfo = await inspectScanPdf(bytes);
          const asset: SourceAsset = {
            id: assetId,
            fileName: sanitizeScanFileName(file.name),
            mime: 'application/pdf',
            byteLength: bytes.byteLength,
            sha256: hash,
            pdfPageCount: pdfInfo.pageCount,
            dpi: { x: null, y: null, provenance: 'unknown' },
            importedAt: Date.now(),
          };
          const pageSpecs = pdfInfo.pageBoxesPt.map((box, idx) => ({
            sourcePageIndex: idx,
            originalGeometry: { pdfBoxPt: box },
          }));
          const res = appendPagesToSession(current, asset, pageSpecs);
          current = res.session;
          if (!firstAddedId && res.addedPageIds[0]) firstAddedId = res.addedPageIds[0];
        } else {
          const asset: SourceAsset = {
            id: assetId,
            fileName: sanitizeScanFileName(file.name),
            mime: sniffed.mime,
            byteLength: bytes.byteLength,
            sha256: hash,
            pixelWidth: sniffed.pixelWidth,
            pixelHeight: sniffed.pixelHeight,
            exifOrientation: sniffed.exifOrientation,
            dpi: sniffed.dpi,
            importedAt: Date.now(),
          };
          const res = appendPagesToSession(current, asset, [{
            sourcePageIndex: 0,
            originalGeometry: { widthPx: sniffed.pixelWidth, heightPx: sniffed.pixelHeight },
          }]);
          current = res.session;
          if (!firstAddedId && res.addedPageIds[0]) firstAddedId = res.addedPageIds[0];
        }
      }
      commitSession(current, true);
      if (firstAddedId) setSelectedPageId(firstAddedId);
    } catch (err) {
      setError(errorLabel(err, language));
    } finally {
      setImporting(false);
    }
  };

  const undo = useCallback(() => {
    const prev = history.at(-1);
    if (!prev || !sessionRef.current) return;
    setFuture((f) => [...f, sessionRef.current!]);
    setHistory((h) => h.slice(0, -1));
    setSession(prev);
    setSaveState('dirty');
    void persistNow(prev);
  }, [history, persistNow]);

  const redo = useCallback(() => {
    const next = future.at(-1);
    if (!next || !sessionRef.current) return;
    setHistory((h) => [...h, sessionRef.current!]);
    setFuture((f) => f.slice(0, -1));
    setSession(next);
    setSaveState('dirty');
    void persistNow(next);
  }, [future, persistNow]);

  const selectedPage = session && selectedPageId ? session.pages[selectedPageId] || null : null;
  const selectedAsset = selectedPage && session ? session.assets[selectedPage.sourceRef] || null : null;
  const selectedIndex = session && selectedPageId ? session.orderedPageIds.indexOf(selectedPageId) : -1;
  const selectedPreview = session && selectedPage
    ? previews[`${session.id}:${selectedPage.sourceRef}:${selectedPage.sourcePageIndex}`]
    : undefined;

  const activeRecipe: EditRecipe | null = draftRecipe || selectedPage?.editRecipe || null;
  const hasDraft = draftRecipe !== null;

  const isShowingProcessed = Boolean(!showBefore && !cropEditing && editedPreviewUrl);
  const fitMetrics = useMemo(() => {
    const geomW = selectedPage?.originalGeometry.widthPx
      || (selectedPage?.originalGeometry.pdfBoxPt ? Math.round(selectedPage.originalGeometry.pdfBoxPt.width * 2) : previewDims.w);
    const geomH = selectedPage?.originalGeometry.heightPx
      || (selectedPage?.originalGeometry.pdfBoxPt ? Math.round(selectedPage.originalGeometry.pdfBoxPt.height * 2) : previewDims.h);
    const baseW = previewDims.w > 10 ? previewDims.w : geomW;
    const baseH = previewDims.h > 10 ? previewDims.h : geomH;
    const rot = isShowingProcessed ? 0 : (selectedPage?.editRecipe.rotateDeg || 0);
    return computeScanFitScale(viewportSize.w, viewportSize.h, baseW, baseH, rot, 28);
  }, [viewportSize.w, viewportSize.h, previewDims.w, previewDims.h, selectedPage, isShowingProcessed]);

  const effectiveZoomPct = zoom === 'fit' ? fitMetrics.zoomPct : clampScanZoomPct(zoom);

  // Connect Scan Studio to shared 1.4/1.5 Desk command bus when active
  useEffect(() => {
    if (!open) return;
    return subscribeDeskMenuCommand((cmd) => {
      if (cmd === 'file.open') fileInputRef.current?.click();
      else if (cmd === 'edit.undo') undo();
      else if (cmd === 'edit.redo') redo();
      else if (cmd === 'view.toggleLeftPanel') setCollapsed((v) => ({ ...v, thumbs: !v.thumbs }));
      else if (cmd === 'view.toggleRightPanel') setCollapsed((v) => ({ ...v, inspector: !v.inspector }));
      else if (cmd === 'view.zoomIn') setZoom((z) => clampScanZoomPct((z === 'fit' ? fitMetrics.zoomPct : z) + 15));
      else if (cmd === 'view.zoomOut') setZoom((z) => clampScanZoomPct((z === 'fit' ? fitMetrics.zoomPct : z) - 15));
      else if (cmd === 'view.zoomFit') { setZoom('fit'); setPan({ x: 0, y: 0 }); }
    });
  }, [open, undo, redo, fitMetrics.zoomPct]);

  // Reset draft & crop overlay when switching pages
  useEffect(() => {
    setDraftRecipe(null);
    setCropEditing(false);
    setShowBefore(false);
  }, [selectedPageId, session?.id]);

  // Render bounded-resolution Image Lab preview whenever recipe or source changes
  useEffect(() => {
    if (!selectedPreview || !activeRecipe || cropEditing || isRecipeIdentity(activeRecipe)) {
      setEditedPreviewUrl(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void renderScanPageWithRecipe(selectedPreview, activeRecipe, 1200)
        .then((res) => { if (!cancelled) setEditedPreviewUrl(res.dataUrl); })
        .catch(() => { if (!cancelled) setEditedPreviewUrl(null); });
    }, 60);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [selectedPreview, activeRecipe, cropEditing]);

  // 4-corner interactive quad handle drag
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const idx = draggingCornerRef.current;
      const box = quadStageRef.current?.getBoundingClientRect();
      if (idx === null || !box || box.width < 10 || box.height < 10) return;
      const pt = screenPointToNormalizedImagePoint(event.clientX, event.clientY, box);
      const nx = pt.x;
      const ny = pt.y;
      setDraftRecipe((prev) => {
        const base = prev || selectedPage?.editRecipe;
        if (!base) return prev;
        const corners = base.crop?.mode === 'quad'
          ? [...base.crop.corners] as [ScanPointNorm, ScanPointNorm, ScanPointNorm, ScanPointNorm]
          : [{ x: 0.06, y: 0.06 }, { x: 0.94, y: 0.06 }, { x: 0.94, y: 0.94 }, { x: 0.06, y: 0.94 }] as [ScanPointNorm, ScanPointNorm, ScanPointNorm, ScanPointNorm];
        corners[idx] = { x: Number(nx.toFixed(4)), y: Number(ny.toFixed(4)) };
        return { ...base, crop: { mode: 'quad', corners } };
      });
    };
    const onUp = () => { draggingCornerRef.current = null; };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [selectedPage]);

  const updateDraftTonal = (patch: Partial<ScanTonalRecipe>) => {
    if (!selectedPage) return;
    const base = draftRecipe || selectedPage.editRecipe;
    const curTonal = base.tonal || DEFAULT_TONAL_RECIPE;
    setDraftRecipe({ ...base, tonal: { ...curTonal, ...patch } });
  };

  const applyPreset = (preset: ScanTonalPreset) => {
    if (!selectedPage) return;
    const base = draftRecipe || selectedPage.editRecipe;
    setDraftRecipe({ ...base, tonal: { ...TONAL_PRESETS[preset] } });
  };

  const suggestDeskew = async () => {
    if (!selectedPreview || !selectedPage) return;
    try {
      const img = new Image();
      img.src = selectedPreview;
      await img.decode();
      const canvas = document.createElement('canvas');
      const s = Math.min(1, 500 / Math.max(1, img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(16, Math.round(img.naturalWidth * s));
      canvas.height = Math.max(16, Math.round(img.naturalHeight * s));
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const deg = estimateDeskewAngleDeg(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      const base = draftRecipe || selectedPage.editRecipe;
      setDraftRecipe({ ...base, deskewDeg: -deg });
    } catch {
      setError(tr(language, { ro: 'Nu am putut estima unghiul de înclinare.', it: 'Impossibile stimare l’inclinazione.', en: 'Could not estimate skew angle.' }));
    }
  };

  const applyDraftToPage = () => {
    if (!session || !selectedPage || !draftRecipe) return;
    try {
      const next = applyEditRecipeToPage(session, selectedPage.id, draftRecipe);
      commitSession(next, true);
      setDraftRecipe(null);
      setCropEditing(false);
    } catch (err) {
      setError(errorLabel(err, language));
    }
  };

  const applyTonalToAllPages = () => {
    if (!session || !activeRecipe?.tonal) return;
    const ok = window.confirm(tr(language, {
      ro: `Aplici setările tonale curente pe toate cele ${session.orderedPageIds.length} pagini din sesiune?`,
      it: `Applicare le impostazioni tonali correnti a tutte le ${session.orderedPageIds.length} pagine?`,
      en: `Apply current tonal settings to all ${session.orderedPageIds.length} pages in this session?`,
    }));
    if (!ok) return;
    const next = batchApplyEditRecipe(session, session.orderedPageIds, { tonal: activeRecipe.tonal });
    commitSession(next, true);
    setDraftRecipe(null);
  };

  const runOfflineOcrOnSelectedPage = async () => {
    if (!session || !selectedPage || !selectedPreview || ocrRunning) return;
    if (!window.sapira?.scanRunOcr) {
      setError(tr(language, {
        ro: 'Motorul OCR offline necesită aplicația desktop Sapira Desk (Electron).',
        it: 'Il motore OCR offline richiede l’app desktop Sapira Desk (Electron).',
        en: 'Offline OCR requires the Sapira Desk desktop (Electron) runtime.',
      }));
      return;
    }
    setError('');
    setOcrRunning(true);
    const frozenPageId = selectedPage.id;
    const frozenRecipeRev = selectedPage.recipeRevision;
    try {
      const rendered = await renderScanPageWithRecipe(selectedPreview, selectedPage.editRecipe, 1800);
      const base64 = rendered.dataUrl.split(',')[1] || '';
      const rawBin = atob(base64);
      const imageData = Uint8Array.from(rawBin, (c) => c.charCodeAt(0));
      const res = await window.sapira.scanRunOcr({ imageData, languages: ocrLangs });
      const ocrResult = buildOcrResultFromRaw({
        engineVersion: res.engineVersion,
        languages: ocrLangs,
        sourceRecipeRevision: frozenRecipeRev,
        imageWidthPx: rendered.width,
        imageHeightPx: rendered.height,
        meanConfidence: res.meanConfidence,
        rawWords: res.rawWords,
      });
      const latest = sessionRef.current;
      if (latest) {
        commitSession(attachOcrResultToPage(latest, frozenPageId, ocrResult), true);
        setSelectedWordId(getLowConfidenceQueue(ocrResult)[0]?.id || ocrResult.words[0]?.id || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr(language, { ro: 'Recunoașterea OCR a eșuat sau a fost anulată.', it: 'OCR non riuscito o annullato.', en: 'OCR failed or was cancelled.' }));
    } finally {
      setOcrRunning(false);
    }
  };

  const cancelOcr = async () => {
    if (window.sapira?.scanCancelOcr) await window.sapira.scanCancelOcr();
    setOcrRunning(false);
  };

  const toggleOcrLang = (code: OcrLangCode) => {
    setOcrLangs((prev) => {
      if (prev.includes(code)) return prev.length > 1 ? prev.filter((c) => c !== code) : prev;
      return [...prev, code];
    });
  };

  const exportPlan = useMemo(
    () => (session ? buildScanExportPlan(session, exportOptions) : null),
    [session, exportOptions],
  );
  const exportPreflight = useMemo(
    () => (session && exportPlan ? evaluateScanPreflight(session, exportPlan) : null),
    [session, exportPlan],
  );

  const preflightFindingText = (f: ScanPreflightFinding): string => {
    switch (f.code) {
      case 'EMPTY_SESSION':
        return tr(language, { ro: 'Sesiunea nu conține pagini de exportat.', it: 'La sessione non contiene pagine.', en: 'Session has no pages to export.' });
      case 'MISSING_SOURCE_ASSET':
        return tr(language, { ro: `${f.count || 1} pagini au fișierul sursă lipsă.`, it: `${f.count || 1} pagine con file sorgente mancante.`, en: `${f.count || 1} page(s) missing source asset.` });
      case 'INVALID_EDIT_RECIPE':
        return tr(language, { ro: `${f.count || 1} pagini au o decupare invalidă.`, it: `${f.count || 1} pagine con ritaglio non valido.`, en: `${f.count || 1} page(s) have an invalid crop recipe.` });
      case 'UNKNOWN_PHYSICAL_SIZE':
        return tr(language, {
          ro: `${f.count || 1} pagini raster nu au DPI declarat. Alege un DPI manual sau un format (A4/A5/Letter) — nu convertim tacit la A4.`,
          it: `${f.count || 1} pagine raster senza DPI dichiarato. Scegli DPI manuale o formato (A4/A5/Letter) — nessuna conversione tacita ad A4.`,
          en: `${f.count || 1} raster page(s) lack declared DPI. Choose a manual DPI or fit preset (A4/A5/Letter) — no silent A4 fallback.`,
        });
      case 'STALE_OCR':
        return tr(language, {
          ro: `${f.count || 1} pagini au OCR expirat (modificate după recunoaștere). Re-rulează OCR înainte de exportul cu text.`,
          it: `${f.count || 1} pagine hanno OCR obsoleto. Riavvia l’OCR prima dell’esportazione con testo.`,
          en: `${f.count || 1} page(s) have stale OCR after edits. Re-run OCR before exporting text.`,
        });
      case 'MISSING_OCR':
        return tr(language, {
          ro: 'Nicio pagină nu are OCR curent. Rulează OCR offline în tab-ul OCR sau alege „PDF doar imagine”.',
          it: 'Nessuna pagina ha OCR corrente. Avvia l’OCR offline o scegli “PDF solo immagine”.',
          en: 'No page has current OCR. Run offline OCR first or switch to Image-only PDF.',
        });
      case 'PARTIAL_OCR':
        return tr(language, {
          ro: `${f.count || 1} pagini nu au OCR și vor fi exportate doar ca imagine.`,
          it: `${f.count || 1} pagine senza OCR verranno esportate solo come immagine.`,
          en: `${f.count || 1} page(s) have no OCR and will be exported as image-only.`,
        });
      case 'UNREVIEWED_LOW_CONFIDENCE':
        return tr(language, {
          ro: `${f.count || 0} cuvinte cu încredere scăzută nu sunt încă revizuite.`,
          it: `${f.count || 0} parole a bassa confidenza non ancora riviste.`,
          en: `${f.count || 0} low-confidence word(s) are still unreviewed.`,
        });
      case 'SOURCE_PDF_FLATTEN_NOTICE':
        return tr(language, {
          ro: `${f.count || 1} pagini provin din PDF și vor fi rasterizate prin rețeta de editare (vectorii originali nu sunt păstrați).`,
          it: `${f.count || 1} pagine provengono da PDF e saranno rasterizzate tramite la ricetta (i vettori originali non sono preservati).`,
          en: `${f.count || 1} page(s) come from PDF and will be rasterized through the edit recipe (original vectors are not preserved).`,
        });
      case 'NO_PDFA_CLAIM':
        return tr(language, {
          ro: 'PDF/A nevalidat (export standard PDF 1.7; fără certificare PDF/A).',
          it: 'PDF/A non validato (esportazione PDF 1.7 standard; nessuna certificazione PDF/A).',
          en: 'PDF/A not validated (standard PDF 1.7 export; no PDF/A claim).',
        });
    }
  };

  const runScanExport = async () => {
    if (!session || !exportPlan || !exportPreflight || !exportPreflight.canExport || exportRunning) return;
    setError('');
    setExportRunning(true);
    setExportProgress(tr(language, { ro: 'Pregătire snapshot imutabil…', it: 'Preparazione snapshot…', en: 'Preparing immutable snapshot…' }));
    const frozenSession = session;
    const frozenPlan = exportPlan;
    const stem = buildDefaultExportStem(frozenSession.title);

    try {
      if (frozenPlan.mode === 'txt-utf8') {
        const { bytes } = buildScanTxtUtf8(frozenSession, frozenPlan);
        const sha = await computeBytesSha256Hex(bytes);
        let fileName = `${stem}.txt`;
        let filePath: string | undefined;
        if (window.sapira?.scanSaveExport) {
          const saved = await window.sapira.scanSaveExport({ data: bytes, name: fileName, format: 'txt' });
          if (saved.canceled) return;
          fileName = saved.fileName;
          filePath = saved.filePath;
        } else {
          const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'text/plain;charset=utf-8' }));
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.click();
          URL.revokeObjectURL(url);
        }
        setLastReceipt({
          id: `exp-${Date.now()}`,
          mode: 'txt-utf8',
          fileName,
          filePath,
          byteLength: bytes.byteLength,
          sha256: sha,
          pageCount: frozenPlan.pages.length,
          validatedSessionRevision: frozenPlan.sessionRevision,
          postflightOk: true,
          findings: [],
          createdAt: Date.now(),
        });
        return;
      }

      // Render every page cleanly from its original source asset + edit recipe (no repeated recompression)
      const imgFormat: 'png' | 'jpeg' = frozenPlan.options.imageQuality === 'png-lossless' ? 'png' : 'jpeg';
      const jpegQuality = frozenPlan.options.imageQuality === 'jpeg-balanced' ? 0.82 : 0.92;
      const renderedPages: ScanRenderedExportPage[] = [];

      for (let i = 0; i < frozenPlan.pages.length; i++) {
        const pPlan = frozenPlan.pages[i];
        const rawPage = frozenSession.pages[pPlan.pageId];
        const asset = frozenSession.assets[pPlan.sourceRef];
        if (!rawPage || !asset) throw new Error(`Missing source asset for page ${i + 1}`);
        setExportProgress(tr(language, {
          ro: `Randare pagina ${i + 1}/${frozenPlan.pages.length}…`,
          it: `Rendering pagina ${i + 1}/${frozenPlan.pages.length}…`,
          en: `Rendering page ${i + 1}/${frozenPlan.pages.length}…`,
        }));

        const cacheKey = `${frozenSession.id}:${asset.id}`;
        let srcBytes = assetBytesCacheRef.current.get(cacheKey);
        if (!srcBytes) {
          srcBytes = await readScanAssetBytes(frozenSession.id, asset.id);
          assetBytesCacheRef.current.set(cacheKey, srcBytes);
        }

        let sourceUrl = '';
        let shouldRevoke = false;
        if (asset.mime === 'application/pdf') {
          sourceUrl = await renderScanPdfPagePreview(srcBytes, rawPage.sourcePageIndex, 2200);
        } else {
          sourceUrl = URL.createObjectURL(new Blob([srcBytes as BlobPart], { type: asset.mime }));
          shouldRevoke = true;
        }

        try {
          const rendered = await renderScanPageWithRecipe(sourceUrl, rawPage.editRecipe, 2200, {
            format: imgFormat,
            jpegQuality,
          });
          const base64 = rendered.dataUrl.split(',')[1] || '';
          const rawBin = atob(base64);
          const imageBytes = Uint8Array.from(rawBin, (c) => c.charCodeAt(0));
          renderedPages.push({
            pageId: rawPage.id,
            imageBytes,
            imageFormat: imgFormat,
            widthPx: rendered.width,
            heightPx: rendered.height,
          });
        } finally {
          if (shouldRevoke) URL.revokeObjectURL(sourceUrl);
        }
      }

      if (frozenPlan.mode === 'page-images') {
        const ext = imgFormat === 'png' ? 'png' : 'jpg';
        const files = renderedPages.map((rp, idx) => ({
          name: `${stem}-p${String(idx + 1).padStart(3, '0')}.${ext}`,
          data: rp.imageBytes,
        }));
        if (window.sapira?.scanSaveExportImages) {
          const saved = await window.sapira.scanSaveExportImages({ files });
          if (saved.canceled) return;
          const totalBytes = saved.files.reduce((acc, f) => acc + f.byteLength, 0);
          setLastReceipt({
            id: `exp-${Date.now()}`,
            mode: 'page-images',
            fileName: `${saved.files.length} ${ext.toUpperCase()} → ${saved.directoryPath.split(/[\\/]/).pop()}`,
            filePath: saved.directoryPath,
            byteLength: totalBytes,
            sha256: saved.files[0]?.sha256 || '',
            pageCount: saved.files.length,
            validatedSessionRevision: frozenPlan.sessionRevision,
            postflightOk: true,
            findings: [],
            createdAt: Date.now(),
          });
        } else {
          for (const f of files) {
            const url = URL.createObjectURL(new Blob([f.data as BlobPart], { type: imgFormat === 'png' ? 'image/png' : 'image/jpeg' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = f.name;
            a.click();
            URL.revokeObjectURL(url);
          }
          setLastReceipt({
            id: `exp-${Date.now()}`,
            mode: 'page-images',
            fileName: `${files.length} ${ext.toUpperCase()}`,
            byteLength: files.reduce((acc, f) => acc + f.data.byteLength, 0),
            sha256: await computeBytesSha256Hex(files[0].data),
            pageCount: files.length,
            validatedSessionRevision: frozenPlan.sessionRevision,
            postflightOk: true,
            findings: [],
            createdAt: Date.now(),
          });
        }
        return;
      }

      // PDF build + independent byte-level postflight (fail-closed)
      setExportProgress(tr(language, { ro: 'Generare PDF & verificare postflight…', it: 'Generazione PDF e verifica postflight…', en: 'Building PDF & running postflight…' }));
      let fontBytes: Uint8Array | null = null;
      if (frozenPlan.mode === 'searchable-pdf') {
        if (window.sapira?.readBundledPdfFont) {
          fontBytes = await window.sapira.readBundledPdfFont('NotoSans-Regular.ttf');
        } else {
          const resp = await fetch('./fonts/pdf/NotoSans-Regular.ttf');
          if (!resp.ok) throw new Error('Bundled NotoSans-Regular.ttf not available');
          fontBytes = new Uint8Array(await resp.arrayBuffer());
        }
      }

      const { bytes, postflight } = await buildScanPdf(frozenSession, frozenPlan, renderedPages, fontBytes);
      if (!postflight.ok) {
        throw new Error(`Postflight failed: ${postflight.errors.join(', ')}`);
      }

      let fileName = `${stem}${frozenPlan.mode === 'searchable-pdf' ? '-ocr' : ''}.pdf`;
      let filePath: string | undefined;
      let finalSha = postflight.sha256;
      let finalSize = postflight.byteLength;

      if (window.sapira?.scanSaveExport) {
        const saved = await window.sapira.scanSaveExport({ data: bytes, name: fileName, format: 'pdf' });
        if (saved.canceled) return;
        fileName = saved.fileName;
        filePath = saved.filePath;
        finalSha = saved.sha256;
        finalSize = saved.byteLength;
      } else {
        const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
      }

      const findings: string[] = [];
      if (frozenPlan.mode === 'searchable-pdf') {
        findings.push(
          postflight.hasInvisibleTextMode && postflight.hasToUnicode
            ? tr(language, { ro: 'Strat text invizibil (3 Tr) + ToUnicode verificat', it: 'Livello testo invisibile (3 Tr) + ToUnicode verificato', en: 'Invisible text layer (3 Tr) + ToUnicode verified' })
            : tr(language, { ro: 'PDF generat fără strat text (fără cuvinte OCR)', it: 'PDF generato senza testo', en: 'PDF generated without text layer' }),
        );
      }

      setLastReceipt({
        id: `exp-${Date.now()}`,
        mode: frozenPlan.mode,
        fileName,
        filePath,
        byteLength: finalSize,
        sha256: finalSha,
        pageCount: postflight.pageCount,
        validatedSessionRevision: frozenPlan.sessionRevision,
        postflightOk: postflight.ok,
        findings,
        createdAt: Date.now(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : tr(language, { ro: 'Exportul a eșuat. Niciun fișier parțial nu a fost salvat.', it: 'Esportazione non riuscita.', en: 'Export failed. No partial file was committed.' }));
    } finally {
      setExportRunning(false);
      setExportProgress('');
    }
  };

  // Keyboard navigation & undo/redo when studio is open
  useEffect(() => {
    if (!open || !session) return;
    const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (['INPUT', 'TEXTAREA'].includes(t.tagName) || t.isContentEditable);
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
        return;
      }
      if (!selectedPageId || selectedIndex < 0) return;
      if (event.altKey && event.key === 'ArrowUp' && selectedIndex > 0) {
        event.preventDefault();
        commitSession(reorderScanPages(session, selectedPageId, session.orderedPageIds[selectedIndex - 1]));
      } else if (event.altKey && event.key === 'ArrowDown' && selectedIndex < session.orderedPageIds.length - 1) {
        event.preventDefault();
        commitSession(reorderScanPages(session, selectedPageId, session.orderedPageIds[selectedIndex + 1]));
      } else if (!event.altKey && event.key === 'ArrowUp' && selectedIndex > 0) {
        event.preventDefault();
        setSelectedPageId(session.orderedPageIds[selectedIndex - 1]);
      } else if (!event.altKey && event.key === 'ArrowDown' && selectedIndex < session.orderedPageIds.length - 1) {
        event.preventDefault();
        setSelectedPageId(session.orderedPageIds[selectedIndex + 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, session, selectedPageId, selectedIndex, commitSession, undo, redo]);

  const createNewSession = () => {
    const fresh = createEmptyScanSession(tr(language, { ro: 'Sesiune nouă', it: 'Nuova sessione', en: 'New session' }));
    setHistory([]);
    setFuture([]);
    setSession(fresh);
    setSelectedPageId('');
    setSessionsOpen(false);
    setSaveState('saved');
    setError('');
  };

  const openExistingSession = async (id: string) => {
    try {
      const loaded = await loadScanSession(id);
      setHistory([]);
      setFuture([]);
      setSession(loaded);
      setSelectedPageId(loaded.orderedPageIds[0] || '');
      setSessionsOpen(false);
      setSaveState('saved');
      setError('');
    } catch (err) {
      setError(errorLabel(err, language));
    }
  };

  const confirmDeleteCurrentSession = async () => {
    if (!session) return;
    const ok = window.confirm(tr(language, {
      ro: `Ștergi definitiv sesiunea „${session.title}” și copiile locale ale paginilor? Fișierele originale de pe disc nu sunt afectate.`,
      it: `Eliminare definitivamente la sessione “${session.title}” e le copie locali? I file originali su disco non vengono toccati.`,
      en: `Permanently delete session “${session.title}” and its local workspace copies? Original source files on disk are untouched.`,
    }));
    if (!ok) return;
    await deleteScanSession(session.id);
    const remaining = await refreshSessionsList();
    if (remaining.length > 0) {
      await openExistingSession(remaining[0].id);
    } else {
      createNewSession();
    }
  };

  const saveLabel = useMemo(() => {
    if (saveState === 'saving') return tr(language, { ro: 'Se salvează…', it: 'Salvataggio…', en: 'Saving…' });
    if (saveState === 'dirty') return tr(language, { ro: 'Modificări nesalvate', it: 'Modifiche non salvate', en: 'Unsaved changes' });
    if (saveState === 'error') return tr(language, { ro: 'Eroare salvare', it: 'Errore salvataggio', en: 'Save error' });
    return tr(language, { ro: 'Salvat local', it: 'Salvato in locale', en: 'Saved locally' });
  }, [saveState, language]);

  if (!open) return null;

  return (
    <section
      className={`desk-scan-studio${collapsed.thumbs ? ' is-thumbs-collapsed' : ''}${collapsed.inspector ? ' is-inspector-collapsed' : ''}`}
      aria-label="Sapira Scan & OCR Studio"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) void handleImportFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Studio Header */}
      <header className="desk-scan-head">
        <div className="desk-scan-head-left">
          <span className="desk-scan-kicker"><ScanLine size={13} /> SAPIRA SCAN STUDIO</span>
          <input
            className="desk-scan-title-input"
            aria-label={tr(language, { ro: 'Titlu sesiune', it: 'Titolo sessione', en: 'Session title' })}
            value={session?.title || ''}
            onChange={(e) => session && commitSession({ ...session, title: e.target.value, revision: session.revision + 1, updatedAt: Date.now() }, false)}
          />
          <span className={`desk-scan-save is-${saveState}`}><i />{saveLabel}</span>
        </div>

        <div className="desk-scan-head-actions">
          <button type="button" className="sp-btn is-sm is-primary" disabled={importing} onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} />{importing ? tr(language, { ro: 'Se importă…', it: 'Importazione…', en: 'Importing…' }) : tr(language, { ro: 'Adaugă pagini', it: 'Aggiungi pagine', en: 'Add pages' })}
          </button>
          <button type="button" className="sp-btn is-sm" onClick={() => setSessionsOpen((v) => !v)}>
            <FolderOpen size={14} />{tr(language, { ro: 'Sesiuni', it: 'Sessioni', en: 'Sessions' })} ({sessions.length})
          </button>
          <button type="button" className="sp-btn is-sm" onClick={undo} disabled={!history.length} title={tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Undo' })}><RotateCcw size={14} /></button>
          <button type="button" className="sp-btn is-sm" onClick={redo} disabled={!future.length} title={tr(language, { ro: 'Repetă', it: 'Ripeti', en: 'Redo' })}><Redo2 size={14} /></button>
          <button type="button" className="sp-btn is-sm" aria-label={tr(language, { ro: 'Retrage miniaturile', it: 'Nascondi miniature', en: 'Toggle thumbnails' })} onClick={() => setCollapsed((v) => ({ ...v, thumbs: !v.thumbs }))}>{collapsed.thumbs ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}</button>
          <button type="button" className="sp-btn is-sm" aria-label={tr(language, { ro: 'Retrage inspectorul', it: 'Nascondi ispettore', en: 'Toggle inspector' })} onClick={() => setCollapsed((v) => ({ ...v, inspector: !v.inspector }))}>{collapsed.inspector ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}</button>
        </div>
      </header>

      {error && (
        <div className="desk-scan-alert" role="alert">
          <AlertCircle size={15} />
          <span>{error}</span>
          <button type="button" aria-label={tr(language, { ro: 'Închide', it: 'Chiudi', en: 'Dismiss' })} onClick={() => setError('')}><X size={14} /></button>
        </div>
      )}

      {sessionsOpen && (
        <div className="desk-scan-sessions-bar">
          <button type="button" className="sp-btn is-sm is-primary" onClick={createNewSession}><FilePlus2 size={14} />{tr(language, { ro: 'Sesiune nouă', it: 'Nuova sessione', en: 'New session' })}</button>
          <div className="desk-scan-sessions-list">
            {sessions.map((s) => (
              <button key={s.id} type="button" className={session?.id === s.id ? 'is-active' : ''} onClick={() => void openExistingSession(s.id)}>
                <strong>{s.title}</strong>
                <small>{s.pageCount} {tr(language, { ro: 'pag.', it: 'pag.', en: 'p.' })} · r{s.revision}</small>
              </button>
            ))}
          </div>
          {session && (
            <button type="button" className="sp-btn is-sm desk-scan-danger-btn" onClick={() => void confirmDeleteCurrentSession()}>
              <Trash2 size={13} />{tr(language, { ro: 'Șterge sesiunea', it: 'Elimina sessione', en: 'Delete session' })}
            </button>
          )}
        </div>
      )}

      {!session || session.orderedPageIds.length === 0 ? (
        <div className={`desk-scan-empty${dragOver ? ' is-drag' : ''}`}>
          <div className="desk-scan-empty-card">
            <span className="desk-scan-empty-icon"><ScanLine size={28} /></span>
            <h2>{tr(language, { ro: 'Digitalizare locală de documente', it: 'Digitalizzazione locale di documenti', en: 'Local-first document digitization' })}</h2>
            <p>{tr(language, {
              ro: 'Importă imagini JPG/PNG sau documente PDF (inclusiv multipagină). Originalele rămân imutabile, procesate 100% local fără cloud.',
              it: 'Importa immagini JPG/PNG o documenti PDF (anche multipagina). Gli originali restano immutabili, elaborati al 100% in locale senza cloud.',
              en: 'Import JPG/PNG images or PDF documents (including multipage). Originals remain immutable and processed 100% locally with zero cloud.',
            })}</p>
            <button type="button" className="sp-btn is-primary" disabled={importing} onClick={() => fileInputRef.current?.click()}>
              <Plus size={15} />{tr(language, { ro: 'Importă JPG, PNG sau PDF', it: 'Importa JPG, PNG o PDF', en: 'Import JPG, PNG, or PDF' })}
            </button>
            <small>{tr(language, { ro: 'Sau trage fișierele direct în această fereastră · max 64 MB / fișier', it: 'Oppure trascina i file qui · max 64 MB / file', en: 'Or drag & drop files anywhere here · up to 64 MB per file' })}</small>
          </div>
        </div>
      ) : (
        <div className="desk-scan-workspace">
          {/* Left Thumbnail Rail */}
          <aside className="desk-scan-thumbs" aria-label={tr(language, { ro: 'Miniaturi pagini', it: 'Miniature pagine', en: 'Page thumbnails' })}>
            <div className="desk-scan-pane-head">
              <strong>{tr(language, { ro: 'Pagini', it: 'Pagine', en: 'Pages' })}</strong>
              <span>{session.orderedPageIds.length}</span>
            </div>
            <div className="desk-scan-thumb-list">
              {session.orderedPageIds.map((pageId, index) => {
                const page = session.pages[pageId];
                if (!page) return null;
                const thumbUrl = previews[`${session.id}:${page.sourceRef}:${page.sourcePageIndex}`];
                const isSelected = pageId === selectedPageId;
                return (
                  <div
                    key={pageId}
                    ref={isSelected ? activeThumbRef : undefined}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`desk-scan-thumb${isSelected ? ' is-selected' : ''}`}
                    draggable
                    onDragStart={() => setDragPageId(pageId)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragPageId && dragPageId !== pageId) {
                        commitSession(reorderScanPages(session, dragPageId, pageId));
                      }
                      setDragPageId('');
                    }}
                    onClick={() => { setSelectedPageId(pageId); setPan({ x: 0, y: 0 }); }}
                  >
                    <div className="desk-scan-thumb-paper">
                      {thumbUrl ? (
                        <img src={thumbUrl} alt="" style={{ transform: `rotate(${page.editRecipe.rotateDeg}deg)` }} loading="lazy" />
                      ) : (
                        <span className="desk-scan-thumb-loading">…</span>
                      )}
                    </div>
                    <div className="desk-scan-thumb-meta">
                      <span>{index + 1}</span>
                      <span className="desk-scan-thumb-badges">
                        {!isRecipeIdentity(page.editRecipe) && <small>{tr(language, { ro: 'Editat', it: 'Mod.', en: 'Edited' })}</small>}
                        {page.ocrStatus === 'current' && <small className="is-ocr">OCR</small>}
                        {page.ocrStatus === 'stale' && <small className="is-stale">{tr(language, { ro: 'OCR vechi', it: 'OCR obs.', en: 'Stale OCR' })}</small>}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Center Canvas */}
          <main className="desk-scan-canvas-area">
            <div className="desk-scan-toolbar">
              <div className="desk-scan-toolbar-group">
                <button type="button" className="sp-btn is-sm" disabled={selectedIndex <= 0} onClick={() => setSelectedPageId(session.orderedPageIds[selectedIndex - 1])} aria-label={tr(language, { ro: 'Pagina anterioară', it: 'Pagina precedente', en: 'Previous page' })}><ChevronLeft size={14} /></button>
                <span className="desk-scan-page-counter">{selectedIndex + 1} / {session.orderedPageIds.length}</span>
                <button type="button" className="sp-btn is-sm" disabled={selectedIndex < 0 || selectedIndex >= session.orderedPageIds.length - 1} onClick={() => setSelectedPageId(session.orderedPageIds[selectedIndex + 1])} aria-label={tr(language, { ro: 'Pagina următoare', it: 'Pagina successiva', en: 'Next page' })}><ChevronRight size={14} /></button>
              </div>
              <div className="desk-scan-toolbar-group">
                <button type="button" className="sp-btn is-sm" disabled={!selectedPage} onClick={() => selectedPage && commitSession(rotateScanPage(session, selectedPage.id, -90))}><RotateCcw size={13} />-90°</button>
                <button type="button" className="sp-btn is-sm" disabled={!selectedPage} onClick={() => selectedPage && commitSession(rotateScanPage(session, selectedPage.id, 90))}><RotateCw size={13} />+90°</button>
                <button type="button" className="sp-btn is-sm" disabled={!selectedPage} onClick={() => {
                  if (!selectedPage) return;
                  const res = duplicateScanPage(session, selectedPage.id);
                  commitSession(res.session);
                  setSelectedPageId(res.newPageId);
                }}><Copy size={13} />{tr(language, { ro: 'Duplică', it: 'Duplica', en: 'Duplicate' })}</button>
                <button type="button" className="sp-btn is-sm desk-scan-danger-btn" disabled={!selectedPage} onClick={() => {
                  if (!selectedPage) return;
                  const next = removeScanPage(session, selectedPage.id);
                  commitSession(next);
                  setSelectedPageId(next.orderedPageIds[Math.min(selectedIndex, next.orderedPageIds.length - 1)] || '');
                }}><Trash2 size={13} />{tr(language, { ro: 'Elimină', it: 'Rimuovi', en: 'Remove' })}</button>
              </div>
              <div className="desk-scan-toolbar-group is-right">
                {activeRecipe && !isRecipeIdentity(activeRecipe) && !cropEditing && (
                  <button type="button" className={`sp-btn is-sm${showBefore ? ' is-selected' : ''}`} onClick={() => setShowBefore((v) => !v)}>
                    <Eye size={13} />{showBefore ? tr(language, { ro: 'Original', it: 'Originale', en: 'Original' }) : tr(language, { ro: 'Înainte / După', it: 'Prima / Dopo', en: 'Before / After' })}
                  </button>
                )}
                <button type="button" className={`sp-btn is-sm${zoom === 'fit' ? ' is-selected' : ''}`} onClick={() => { setZoom('fit'); setPan({ x: 0, y: 0 }); }}><Scan size={13} />{tr(language, { ro: 'Potrivește', it: 'Adatta', en: 'Fit' })}</button>
                <button type="button" className="sp-btn is-sm" aria-label={tr(language, { ro: 'Micșorează', it: 'Riduci', en: 'Zoom out' })} onClick={() => setZoom(clampScanZoomPct(effectiveZoomPct - 15))}>−</button>
                <input
                  type="range"
                  min={25}
                  max={250}
                  value={effectiveZoomPct}
                  aria-label="Zoom"
                  onChange={(e) => setZoom(clampScanZoomPct(Number(e.target.value)))}
                />
                <button type="button" className="sp-btn is-sm" aria-label={tr(language, { ro: 'Mărește', it: 'Ingrandisci', en: 'Zoom in' })} onClick={() => setZoom(clampScanZoomPct(effectiveZoomPct + 15))}>+</button>
                <span className="desk-scan-zoom-val">{zoom === 'fit' ? `Fit (${fitMetrics.zoomPct}%)` : `${effectiveZoomPct}%`}</span>
              </div>
            </div>

            <div className="desk-scan-viewport" ref={viewportRef}>
              {selectedPage && selectedPreview ? (
                <div className="desk-scan-sheet" style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}>
                  <div className="desk-scan-sheet-stage" ref={quadStageRef}>
                    <img
                      src={isShowingProcessed && editedPreviewUrl ? editedPreviewUrl : selectedPreview}
                      alt={selectedAsset?.fileName || 'Page preview'}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth > 10 && img.naturalHeight > 10) {
                          setPreviewDims((prev) =>
                            prev.w === img.naturalWidth && prev.h === img.naturalHeight
                              ? prev
                              : { w: img.naturalWidth, h: img.naturalHeight },
                          );
                        }
                      }}
                      style={{
                        width: zoom === 'fit'
                          ? `${fitMetrics.widthPx}px`
                          : `${Math.max(48, Math.round(previewDims.w * (effectiveZoomPct / 100)))}px`,
                        height: 'auto',
                        transform: isShowingProcessed ? undefined : `rotate(${selectedPage.editRecipe.rotateDeg}deg)`,
                      }}
                      draggable={false}
                    />
                    {!cropEditing && !showBefore && ocrOverlayVisible && selectedPage.ocrResult && selectedPage.ocrStatus === 'current' && (
                      <div className="desk-scan-ocr-overlay">
                        {selectedPage.ocrResult.words.filter((word) => word.reviewState !== 'skipped').map((word) => {
                          const rect = ocrBoxToViewportPct(word.bbox, selectedPage.ocrResult!.imageWidthPx, selectedPage.ocrResult!.imageHeightPx);
                          const isLow = word.confidence !== null && word.confidence < 82 && word.reviewState === 'pending';
                          return (
                            <button
                              key={word.id}
                              type="button"
                              className={`desk-scan-ocr-box${selectedWordId === word.id ? ' is-selected' : ''}${isLow ? ' is-low' : ''}${word.reviewState === 'corrected' || word.reviewState === 'accepted' ? ' is-ok' : ''}`}
                              style={{ left: `${rect.leftPct}%`, top: `${rect.topPct}%`, width: `${rect.widthPct}%`, height: `${rect.heightPct}%` }}
                              title={`${word.text} (${word.confidence ?? '—'})`}
                              onClick={() => { setSelectedWordId(word.id); setInspectorTab('ocr'); }}
                            />
                          );
                        })}
                      </div>
                    )}
                    {cropEditing && activeRecipe?.crop?.mode === 'quad' && (
                      <div className="desk-scan-quad-overlay">
                        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                          <polygon
                            points={activeRecipe.crop.corners.map((c) => `${c.x * 100},${c.y * 100}`).join(' ')}
                            className={isNonDegenerateQuad(activeRecipe.crop.corners) ? 'is-valid' : 'is-invalid'}
                          />
                        </svg>
                        {activeRecipe.crop.corners.map((corner, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className="desk-scan-quad-handle"
                            style={{ left: `${corner.x * 100}%`, top: `${corner.y * 100}%` }}
                            aria-label={`Corner ${idx + 1}`}
                            onPointerDown={(e) => { e.preventDefault(); draggingCornerRef.current = idx; }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="desk-scan-loading-note">{tr(language, { ro: 'Se pregătește previzualizarea paginii…', it: 'Preparazione anteprima pagina…', en: 'Preparing page preview…' })}</p>
              )}
            </div>
          </main>

          {/* Right Inspector: Image Lab (S2), OCR & Review (S3), and Immutable Source Details (S1) */}
          <aside className="desk-scan-inspector" aria-label={tr(language, { ro: 'Inspector pagină', it: 'Ispettore pagina', en: 'Page inspector' })}>
            <div className="desk-scan-inspector-tabs is-3">
              <button type="button" className={inspectorTab === 'lab' ? 'is-active' : ''} onClick={() => setInspectorTab('lab')}><Sliders size={13} />Lab</button>
              <button type="button" className={inspectorTab === 'ocr' ? 'is-active' : ''} onClick={() => setInspectorTab('ocr')}><FileText size={13} />OCR</button>
              <button type="button" className={inspectorTab === 'export' ? 'is-active' : ''} onClick={() => setInspectorTab('export')}><Download size={13} />Export</button>
              <button type="button" className={inspectorTab === 'details' ? 'is-active' : ''} onClick={() => setInspectorTab('details')}>{tr(language, { ro: 'Info', it: 'Info', en: 'Info' })}</button>
            </div>

            {inspectorTab === 'export' && exportPlan && exportPreflight ? (
              <div className="desk-scan-export-panel">
                <div className="desk-scan-lab-section">
                  <span>{tr(language, { ro: 'Mod export', it: 'Modalità export', en: 'Export mode' })}</span>
                  <div className="desk-scan-pills">
                    {([
                      ['searchable-pdf', tr(language, { ro: 'PDF OCR', it: 'PDF OCR', en: 'Searchable PDF' })],
                      ['image-pdf', tr(language, { ro: 'PDF imagine', it: 'PDF immagine', en: 'Image PDF' })],
                      ['txt-utf8', 'TXT UTF-8'],
                      ['page-images', tr(language, { ro: 'Imagini', it: 'Immagini', en: 'Images' })],
                    ] as Array<[ScanExportMode, string]>).map(([mode, lbl]) => (
                      <button
                        key={mode}
                        type="button"
                        className={exportOptions.mode === mode ? 'is-active' : ''}
                        onClick={() => setExportOptions((prev) => ({ ...prev, mode }))}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {(exportOptions.mode === 'searchable-pdf' || exportOptions.mode === 'image-pdf') && (
                  <div className="desk-scan-lab-section">
                    <span>{tr(language, { ro: 'Dimensiune fizică pagină', it: 'Dimensione fisica pagina', en: 'Physical page size' })}</span>
                    <SapiraSelect
                      value={exportOptions.physicalSizePolicy}
                      ariaLabel={tr(language, { ro: 'Dimensiune fizică pagină', it: 'Dimensione fisica pagina', en: 'Physical page size' })}
                      options={[
                        { value: 'source-or-dpi', label: tr(language, { ro: 'Original PDF / DPI declarat (strict)', it: 'PDF originale / DPI dichiarato (rigoroso)', en: 'Source PDF / Declared DPI (strict)' }) },
                        { value: 'custom-dpi', label: tr(language, { ro: 'DPI manual confirmat', it: 'DPI manuale confermato', en: 'Confirmed manual DPI' }) },
                        { value: 'fit-a4', label: tr(language, { ro: 'Încadrează A4 (210×297 mm)', it: 'Adatta A4 (210×297 mm)', en: 'Fit A4 (210×297 mm)' }) },
                        { value: 'fit-a5', label: tr(language, { ro: 'Încadrează A5 (148×210 mm)', it: 'Adatta A5 (148×210 mm)', en: 'Fit A5 (148×210 mm)' }) },
                        { value: 'fit-letter', label: tr(language, { ro: 'Încadrează US Letter', it: 'Adatta US Letter', en: 'Fit US Letter' }) },
                      ]}
                      onChange={(v) => setExportOptions((prev) => ({ ...prev, physicalSizePolicy: v as ScanPhysicalSizePolicy }))}
                    />
                    {exportOptions.physicalSizePolicy === 'custom-dpi' && (
                      <label className="desk-scan-dpi-row">
                        <span>DPI (72–600)</span>
                        <input
                          type="number"
                          min={72}
                          max={600}
                          value={exportOptions.customDpi}
                          onChange={(e) => setExportOptions((prev) => ({ ...prev, customDpi: Math.max(72, Math.min(600, Number(e.target.value) || 300)) }))}
                        />
                      </label>
                    )}
                  </div>
                )}

                {exportOptions.mode !== 'txt-utf8' && (
                  <div className="desk-scan-lab-section">
                    <span>{tr(language, { ro: 'Compresie imagine', it: 'Compressione immagine', en: 'Image compression' })}</span>
                    <SapiraSelect
                      value={exportOptions.imageQuality}
                      ariaLabel={tr(language, { ro: 'Compresie imagine', it: 'Compressione immagine', en: 'Image compression' })}
                      options={[
                        { value: 'jpeg-high', label: tr(language, { ro: 'JPEG calitate înaltă (92%)', it: 'JPEG alta qualità (92%)', en: 'JPEG High (92%)' }) },
                        { value: 'jpeg-balanced', label: tr(language, { ro: 'JPEG echilibrat (82%)', it: 'JPEG bilanciato (82%)', en: 'JPEG Balanced (82%)' }) },
                        { value: 'png-lossless', label: tr(language, { ro: 'PNG fără pierderi (lossless)', it: 'PNG senza perdita', en: 'PNG Lossless' }) },
                      ]}
                      onChange={(v) => setExportOptions((prev) => ({ ...prev, imageQuality: v as ScanImageQuality }))}
                    />
                  </div>
                )}

                <div className="desk-scan-lab-section">
                  <div className="desk-scan-lab-head">
                    <span>{tr(language, { ro: 'Preflight (plan imutabil)', it: 'Preflight (piano immutabile)', en: 'Preflight (immutable plan)' })}</span>
                    <b>r{exportPlan.sessionRevision}</b>
                  </div>

                  {exportPreflight.blockers.map((f) => (
                    <div key={f.id} className="desk-scan-pf is-blocker">
                      <AlertCircle size={13} />
                      <span>{preflightFindingText(f)}</span>
                    </div>
                  ))}
                  {exportPreflight.warnings.map((f) => (
                    <div key={f.id} className="desk-scan-pf is-warning">
                      <AlertCircle size={13} />
                      <span>{preflightFindingText(f)}</span>
                    </div>
                  ))}
                  {exportPreflight.infos.map((f) => (
                    <div key={f.id} className="desk-scan-pf is-info">
                      <ShieldCheck size={13} />
                      <span>{preflightFindingText(f)}</span>
                    </div>
                  ))}
                  {exportPreflight.notRun.map((f) => (
                    <div key={f.id} className="desk-scan-pf is-notrun">
                      <span>{preflightFindingText(f)}</span>
                    </div>
                  ))}
                  {exportPreflight.canExport && exportPreflight.warnings.length === 0 && (
                    <div className="desk-scan-pf is-ok">
                      <Check size={13} />
                      <span>{tr(language, { ro: 'Plan validat — gata pentru export.', it: 'Piano validato — pronto per export.', en: 'Plan validated — ready to export.' })}</span>
                    </div>
                  )}

                  {exportPreflight.warnings.some((w) => w.code === 'SOURCE_PDF_FLATTEN_NOTICE') && (
                    <label className="desk-scan-check">
                      <input
                        type="checkbox"
                        checked={Boolean(exportOptions.acknowledgeFlattenPdf)}
                        onChange={(e) => setExportOptions((prev) => ({ ...prev, acknowledgeFlattenPdf: e.target.checked }))}
                      />
                      {tr(language, { ro: 'Confirm rasterizarea paginilor PDF sursă', it: 'Confermo rasterizzazione pagine PDF', en: 'Acknowledge source PDF rasterization' })}
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  className="sp-btn is-sm is-primary"
                  disabled={!exportPreflight.canExport || exportRunning}
                  onClick={() => void runScanExport()}
                >
                  <Download size={13} />
                  {exportRunning
                    ? (exportProgress || tr(language, { ro: 'Se exportă…', it: 'Esportazione…', en: 'Exporting…' }))
                    : tr(language, { ro: 'Exportă & verifică (Postflight)', it: 'Esporta e verifica (Postflight)', en: 'Export & verify (Postflight)' })}
                </button>

                {lastReceipt && (
                  <div className="desk-scan-receipt">
                    <div className="desk-scan-lab-head">
                      <span><ShieldCheck size={13} /> {tr(language, { ro: 'Chitanță export verificat', it: 'Ricevuta export verificato', en: 'Verified export receipt' })}</span>
                      <b>{lastReceipt.postflightOk ? 'PASS' : 'FAIL'}</b>
                    </div>
                    <dl>
                      <dt>{tr(language, { ro: 'Fișier', it: 'File', en: 'File' })}</dt>
                      <dd title={lastReceipt.filePath || lastReceipt.fileName}>{lastReceipt.fileName}</dd>
                      <dt>{tr(language, { ro: 'Mărime', it: 'Dimensione', en: 'Size' })}</dt>
                      <dd>{formatBytes(lastReceipt.byteLength, language)} · {lastReceipt.pageCount} p.</dd>
                      <dt>SHA-256</dt>
                      <dd><code>{lastReceipt.sha256.slice(0, 16)}…</code></dd>
                      <dt>{tr(language, { ro: 'Revizie', it: 'Revisione', en: 'Revision' })}</dt>
                      <dd>r{lastReceipt.validatedSessionRevision}</dd>
                    </dl>
                    {lastReceipt.findings.map((line, i) => (
                      <small key={i}>{line}</small>
                    ))}
                  </div>
                )}
              </div>
            ) : inspectorTab === 'ocr' && selectedPage ? (
              <div className="desk-scan-ocr-panel">
                <div className="desk-scan-lab-section">
                  <span>{tr(language, { ro: 'Limbi recunoaștere offline', it: 'Lingue OCR offline', en: 'Offline OCR languages' })}</span>
                  <div className="desk-scan-pills is-3">
                    {([['ron', 'Română'], ['ita', 'Italiano'], ['eng', 'English']] as const).map(([code, lbl]) => (
                      <button key={code} type="button" className={ocrLangs.includes(code) ? 'is-active' : ''} onClick={() => toggleOcrLang(code)}>{lbl}</button>
                    ))}
                  </div>
                </div>

                <div className="desk-scan-lab-actions">
                  <button type="button" className="sp-btn is-sm is-primary" disabled={ocrRunning} onClick={() => void runOfflineOcrOnSelectedPage()}>
                    <Sparkles size={13} />{ocrRunning ? tr(language, { ro: 'Se recunoaște…', it: 'Riconoscimento…', en: 'Recognizing…' }) : tr(language, { ro: 'Rulează OCR offline', it: 'Avvia OCR offline', en: 'Run offline OCR' })}
                  </button>
                  {ocrRunning && (
                    <button type="button" className="sp-btn is-sm desk-scan-danger-btn" onClick={() => void cancelOcr()}>{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Cancel' })}</button>
                  )}
                </div>

                {selectedPage.ocrStatus === 'stale' && (
                  <p className="desk-scan-ocr-stale">
                    {tr(language, { ro: 'Imaginea paginii a fost modificată după ultimul OCR. Re-rulează OCR pentru coordonate actualizate.', it: 'L’immagine è cambiata dopo l’ultimo OCR. Riavvia l’OCR per coordinate aggiornate.', en: 'Page image changed after last OCR. Re-run OCR for aligned coordinates.' })}
                  </p>
                )}

                {selectedPage.ocrResult && (
                  <>
                    <div className="desk-scan-ocr-meta">
                      <span>{selectedPage.ocrResult.words.length} {tr(language, { ro: 'cuvinte', it: 'parole', en: 'words' })}</span>
                      <span>{tr(language, { ro: 'Scor motor:', it: 'Punteggio:', en: 'Engine score:' })} {selectedPage.ocrResult.meanConfidence ?? '—'}</span>
                    </div>

                    <label className="desk-scan-check">
                      <input type="checkbox" checked={ocrOverlayVisible} onChange={(e) => setOcrOverlayVisible(e.target.checked)} />
                      {tr(language, { ro: 'Afișează casete cuvinte pe imagine', it: 'Mostra riquadri parole', en: 'Show word boxes on image' })}
                    </label>

                    {(() => {
                      const activeWord = selectedPage.ocrResult!.words.find((w) => w.id === selectedWordId)
                        || getLowConfidenceQueue(selectedPage.ocrResult!)[0]
                        || selectedPage.ocrResult!.words[0];
                      const queue = getLowConfidenceQueue(selectedPage.ocrResult!);
                      return (
                        <>
                          {activeWord && (
                            <div className="desk-scan-ocr-editor">
                              <div className="desk-scan-lab-head">
                                <span>{tr(language, { ro: 'Revizuire cuvânt', it: 'Revisione parola', en: 'Review word' })}</span>
                                <b>{tr(language, { ro: 'Scor', it: 'Punteggio', en: 'Score' })}: {activeWord.confidence ?? '—'}</b>
                              </div>
                              <input
                                type="text"
                                value={activeWord.text}
                                onChange={(e) => commitSession(updatePageOcrWord(session, selectedPage.id, activeWord.id, { text: e.target.value, reviewState: 'corrected' }), true)}
                              />
                              <div className="desk-scan-lab-actions">
                                <button type="button" className="sp-btn is-sm is-primary" onClick={() => {
                                  commitSession(updatePageOcrWord(session, selectedPage.id, activeWord.id, { reviewState: 'accepted' }), true);
                                  const nextPending = queue.find((w) => w.id !== activeWord.id);
                                  if (nextPending) setSelectedWordId(nextPending.id);
                                }}><Check size={13} />{tr(language, { ro: 'Acceptă', it: 'Accetta', en: 'Accept' })}</button>
                                <button type="button" className="sp-btn is-sm" onClick={() => {
                                  commitSession(updatePageOcrWord(session, selectedPage.id, activeWord.id, { reviewState: 'skipped' }), true);
                                  const nextPending = queue.find((w) => w.id !== activeWord.id);
                                  if (nextPending) setSelectedWordId(nextPending.id);
                                }}>{tr(language, { ro: 'Omite', it: 'Salta', en: 'Skip' })}</button>
                                <button type="button" className="sp-btn is-sm desk-scan-danger-btn" title={tr(language, { ro: 'Șterge cuvântul fals', it: 'Elimina parola', en: 'Delete false word' })} onClick={() => {
                                  const pruned = removeOcrWordInResult(selectedPage.ocrResult!, activeWord.id);
                                  commitSession(attachOcrResultToPage(session, selectedPage.id, pruned), true);
                                  const nextPending = queue.find((w) => w.id !== activeWord.id);
                                  setSelectedWordId(nextPending?.id || '');
                                }}><Trash2 size={13} /></button>
                              </div>
                            </div>
                          )}

                          {selectedPage.ocrResult!.words.some((w) => w.reviewState === 'pending' && (w.confidence === null || w.confidence < 25)) && (
                            <button
                              type="button"
                              className="sp-btn is-sm"
                              onClick={() => {
                                const cleaned = pruneNoiseOcrWords(selectedPage.ocrResult!, 25);
                                commitSession(attachOcrResultToPage(session, selectedPage.id, cleaned), true);
                                setSelectedWordId(getLowConfidenceQueue(cleaned)[0]?.id || cleaned.words[0]?.id || '');
                              }}
                            >
                              <Trash2 size={13} />
                              {tr(language, { ro: 'Curăță zgomot (< 25)', it: 'Pulisci rumore (< 25)', en: 'Clean noise (< 25)' })}
                            </button>
                          )}

                          <div className="desk-scan-lab-section">
                            <span>{tr(language, { ro: `Coadă încredere scăzută (${queue.length})`, it: `Coda bassa confidenza (${queue.length})`, en: `Low-confidence queue (${queue.length})` })}</span>
                            <div className="desk-scan-ocr-queue">
                              {queue.slice(0, 24).map((w) => (
                                <button key={w.id} type="button" className={selectedWordId === w.id ? 'is-active' : ''} onClick={() => setSelectedWordId(w.id)}>
                                  <span>{w.text}</span>
                                  <small>{w.confidence ?? '—'}</small>
                                </button>
                              ))}
                              {!queue.length && <small>{tr(language, { ro: 'Niciun cuvânt sub prag.', it: 'Nessuna parola sotto soglia.', en: 'No pending low-confidence words.' })}</small>}
                            </div>
                          </div>

                          <div className="desk-scan-lab-section">
                            <span>{tr(language, { ro: 'Text extras', it: 'Testo estratto', en: 'Extracted text' })}</span>
                            <textarea className="desk-scan-ocr-textarea" rows={6} readOnly value={assembleOcrPlainText(selectedPage.ocrResult!)} />
                            <button type="button" className="sp-btn is-sm" onClick={() => void navigator.clipboard?.writeText(assembleOcrPlainText(selectedPage.ocrResult!))}>
                              <Copy size={13} />{tr(language, { ro: 'Copiază textul', it: 'Copia testo', en: 'Copy text' })}
                            </button>
                          </div>
                        </>
                      );
                    })()}
                  </>
                )}
              </div>
            ) : inspectorTab === 'lab' && selectedPage && activeRecipe ? (
              <div className="desk-scan-lab">
                <div className="desk-scan-lab-section">
                  <span>{tr(language, { ro: 'Preset document', it: 'Preset documento', en: 'Document preset' })}</span>
                  <div className="desk-scan-pills">
                    {([
                      ['original', tr(language, { ro: 'Original', it: 'Originale', en: 'Original' })],
                      ['document', tr(language, { ro: 'Document', it: 'Documento', en: 'Document' })],
                      ['bw', tr(language, { ro: 'Alb-negru', it: 'B/N', en: 'B&W' })],
                      ['photo', tr(language, { ro: 'Foto', it: 'Foto', en: 'Photo' })],
                    ] as const).map(([preset, lbl]) => (
                      <button key={preset} type="button" className={(activeRecipe.tonal?.preset || 'original') === preset ? 'is-active' : ''} onClick={() => applyPreset(preset)}>{lbl}</button>
                    ))}
                  </div>
                </div>

                <div className="desk-scan-lab-section">
                  <span>{tr(language, { ro: 'Decupare & perspectivă', it: 'Ritaglio e prospettiva', en: 'Crop & perspective' })}</span>
                  <div className="desk-scan-lab-row">
                    <button type="button" className={`sp-btn is-sm${cropEditing ? ' is-selected' : ''}`} onClick={() => {
                      if (!cropEditing) {
                        const base = draftRecipe || selectedPage.editRecipe;
                        const quad = base.crop?.mode === 'quad' ? base.crop : {
                          mode: 'quad' as const,
                          corners: [{ x: 0.06, y: 0.06 }, { x: 0.94, y: 0.06 }, { x: 0.94, y: 0.94 }, { x: 0.06, y: 0.94 }] as [ScanPointNorm, ScanPointNorm, ScanPointNorm, ScanPointNorm],
                        };
                        setDraftRecipe({ ...base, crop: quad });
                        setCropEditing(true);
                      } else {
                        setCropEditing(false);
                      }
                    }}><Crop size={13} />{cropEditing ? tr(language, { ro: 'Gata colțuri', it: 'Fine angoli', en: 'Done corners' }) : tr(language, { ro: '4 colțuri', it: '4 angoli', en: '4 corners' })}</button>
                    {activeRecipe.crop && (
                      <button type="button" className="sp-btn is-sm" onClick={() => { setCropEditing(false); setDraftRecipe({ ...(draftRecipe || selectedPage.editRecipe), crop: null }); }}>{tr(language, { ro: 'Fără decupare', it: 'Rimuovi ritaglio', en: 'Clear crop' })}</button>
                    )}
                  </div>
                </div>

                <div className="desk-scan-lab-section">
                  <div className="desk-scan-lab-head">
                    <span>{tr(language, { ro: 'Îndreptare (Deskew)', it: 'Raddrizza (Deskew)', en: 'Deskew' })}</span>
                    <b>{(activeRecipe.deskewDeg || 0).toFixed(1)}°</b>
                  </div>
                  <input type="range" min={-15} max={15} step={0.5} value={activeRecipe.deskewDeg || 0} onChange={(e) => setDraftRecipe({ ...(draftRecipe || selectedPage.editRecipe), deskewDeg: Number(e.target.value) })} />
                  <button type="button" className="sp-btn is-sm" onClick={() => void suggestDeskew()}><Sparkles size={13} />{tr(language, { ro: 'Sugerează unghi', it: 'Suggerisci angolo', en: 'Suggest angle' })}</button>
                </div>

                <div className="desk-scan-lab-section">
                  <div className="desk-scan-lab-head"><span>{tr(language, { ro: 'Contrast', it: 'Contrasto', en: 'Contrast' })}</span><b>{activeRecipe.tonal?.contrast ?? 0}</b></div>
                  <input type="range" min={-50} max={100} value={activeRecipe.tonal?.contrast ?? 0} onChange={(e) => updateDraftTonal({ contrast: Number(e.target.value) })} />

                  <div className="desk-scan-lab-head"><span>{tr(language, { ro: 'Luminozitate', it: 'Luminosità', en: 'Brightness' })}</span><b>{activeRecipe.tonal?.brightness ?? 0}</b></div>
                  <input type="range" min={-50} max={50} value={activeRecipe.tonal?.brightness ?? 0} onChange={(e) => updateDraftTonal({ brightness: Number(e.target.value) })} />

                  <div className="desk-scan-lab-head"><span>{tr(language, { ro: 'Reducere umbre', it: 'Riduzione ombre', en: 'Shadow reduction' })}</span><b>{activeRecipe.tonal?.shadowReduction ?? 0}%</b></div>
                  <input type="range" min={0} max={100} value={activeRecipe.tonal?.shadowReduction ?? 0} onChange={(e) => updateDraftTonal({ shadowReduction: Number(e.target.value) })} />

                  <label className="desk-scan-check">
                    <input type="checkbox" checked={Boolean(activeRecipe.tonal?.grayscale)} onChange={(e) => updateDraftTonal({ grayscale: e.target.checked, threshold: e.target.checked ? activeRecipe.tonal?.threshold ?? null : null })} />
                    {tr(language, { ro: 'Tonuri de gri (Grayscale)', it: 'Scala di grigi', en: 'Grayscale' })}
                  </label>

                  <label className="desk-scan-check">
                    <input type="checkbox" checked={activeRecipe.tonal?.threshold !== null && activeRecipe.tonal?.threshold !== undefined} onChange={(e) => updateDraftTonal({ grayscale: e.target.checked ? true : Boolean(activeRecipe.tonal?.grayscale), threshold: e.target.checked ? 155 : null })} />
                    {tr(language, { ro: 'Prag alb-negru (Threshold)', it: 'Soglia B/N (Threshold)', en: 'B&W Threshold' })}
                  </label>
                  {activeRecipe.tonal?.threshold !== null && activeRecipe.tonal?.threshold !== undefined && (
                    <input type="range" min={40} max={230} value={activeRecipe.tonal.threshold} onChange={(e) => updateDraftTonal({ threshold: Number(e.target.value) })} />
                  )}
                </div>

                <div className="desk-scan-lab-sticky">
                  <div className="desk-scan-lab-actions">
                    <button type="button" className="sp-btn is-sm is-primary" disabled={!hasDraft} onClick={applyDraftToPage}><Check size={13} />{tr(language, { ro: 'Aplică', it: 'Applica', en: 'Apply' })}</button>
                    {hasDraft && <button type="button" className="sp-btn is-sm" onClick={() => { setDraftRecipe(null); setCropEditing(false); }}>{tr(language, { ro: 'Renunță', it: 'Annulla', en: 'Discard' })}</button>}
                    <button type="button" className="sp-btn is-sm" onClick={() => { setDraftRecipe(null); setCropEditing(false); commitSession(resetPageEditRecipe(session, selectedPage.id)); }}>{tr(language, { ro: 'Resetează', it: 'Ripristina', en: 'Reset' })}</button>
                  </div>
                  {session.orderedPageIds.length > 1 && (
                    <button type="button" className="sp-btn is-sm" onClick={applyTonalToAllPages}>
                      {tr(language, { ro: `Aplică tonal pe toate (${session.orderedPageIds.length})`, it: `Applica toni a tutte (${session.orderedPageIds.length})`, en: `Apply tonal to all (${session.orderedPageIds.length})` })}
                    </button>
                  )}
                </div>
              </div>
            ) : selectedPage && selectedAsset ? (
              <dl className="desk-scan-dl">
                <div><dt>{tr(language, { ro: 'Sursă originală', it: 'File originale', en: 'Original source' })}</dt><dd title={selectedAsset.fileName}>{selectedAsset.fileName}</dd></div>
                <div><dt>MIME</dt><dd>{selectedAsset.mime}</dd></div>
                <div><dt>{tr(language, { ro: 'Dimensiune fișier', it: 'Dimensione file', en: 'File size' })}</dt><dd>{formatBytes(selectedAsset.byteLength, language)}</dd></div>
                <div><dt>SHA-256</dt><dd className="is-mono">{selectedAsset.sha256.slice(0, 16)}…</dd></div>
                {selectedPage.originalGeometry.widthPx && selectedPage.originalGeometry.heightPx && (
                  <div><dt>{tr(language, { ro: 'Pixeli sursă', it: 'Pixel sorgente', en: 'Source pixels' })}</dt><dd>{selectedPage.originalGeometry.widthPx} × {selectedPage.originalGeometry.heightPx} px</dd></div>
                )}
                {selectedPage.originalGeometry.pdfBoxPt && (
                  <div><dt>{tr(language, { ro: 'Format PDF sursă', it: 'Formato PDF sorgente', en: 'Source PDF box' })}</dt><dd>{(selectedPage.originalGeometry.pdfBoxPt.width * 25.4 / 72).toFixed(1)} × {(selectedPage.originalGeometry.pdfBoxPt.height * 25.4 / 72).toFixed(1)} mm</dd></div>
                )}
                <div>
                  <dt>DPI</dt>
                  <dd>{selectedAsset.dpi.provenance === 'declared' && selectedAsset.dpi.x ? `${selectedAsset.dpi.x} × ${selectedAsset.dpi.y} (${tr(language, { ro: 'declarat', it: 'dichiarato', en: 'declared' })})` : tr(language, { ro: 'Necunoscut', it: 'Sconosciuto', en: 'Unknown' })}</dd>
                </div>
                <div><dt>{tr(language, { ro: 'Rotire rețetă', it: 'Rotazione ricetta', en: 'Recipe rotation' })}</dt><dd>{selectedPage.editRecipe.rotateDeg}°</dd></div>
                <div><dt>{tr(language, { ro: 'Revizie rețetă', it: 'Revisione ricetta', en: 'Recipe revision' })}</dt><dd>r{selectedPage.recipeRevision}</dd></div>
                <div><dt>{tr(language, { ro: 'Revizie sesiune', it: 'Revisione sessione', en: 'Session revision' })}</dt><dd>r{session.revision}</dd></div>
              </dl>
            ) : (
              <p className="desk-scan-inspector-empty">{tr(language, { ro: 'Selectează o pagină din lista de miniaturi.', it: 'Seleziona una pagina dalle miniature.', en: 'Select a page from the thumbnail rail.' })}</p>
            )}
            <small className="desk-scan-note">{tr(language, {
              ro: 'Fișierele originale sunt păstrate nemodificate. Toate transformările Image Lab sunt non-distructive.',
              it: 'I file originali restano invariati. Tutte le trasformazioni Image Lab sono non distruttive.',
              en: 'Original source files remain immutable. All Image Lab transforms are non-destructive.',
            })}</small>
          </aside>
        </div>
      )}

      {session && session.orderedPageIds.length > 0 && (
        <footer className="desk-scan-statusbar" role="status">
          <div>
            <span>
              {tr(language, { ro: 'Pagina', it: 'Pagina', en: 'Page' })} {selectedIndex + 1} / {session.orderedPageIds.length}
            </span>
            {selectedPage?.originalGeometry.widthPx && selectedPage?.originalGeometry.heightPx && (
              <span>{selectedPage.originalGeometry.widthPx} × {selectedPage.originalGeometry.heightPx} px</span>
            )}
            {selectedPage?.originalGeometry.pdfBoxPt && (
              <span>{(selectedPage.originalGeometry.pdfBoxPt.width * 25.4 / 72).toFixed(0)} × {(selectedPage.originalGeometry.pdfBoxPt.height * 25.4 / 72).toFixed(0)} mm (PDF)</span>
            )}
            {selectedAsset && (
              <span>
                {selectedAsset.dpi.provenance === 'declared' && selectedAsset.dpi.x
                  ? `${selectedAsset.dpi.x} DPI (${tr(language, { ro: 'declarat', it: 'dichiarato', en: 'declared' })})`
                  : tr(language, { ro: 'DPI necunoscut', it: 'DPI sconosciuto', en: 'DPI unknown' })}
              </span>
            )}
          </div>
          <div>
            <span>{tr(language, { ro: 'Original imutabil păstrat', it: 'Originale immutabile conservato', en: 'Immutable original preserved' })}</span>
            <span>·</span>
            <span>{saveLabel}</span>
          </div>
        </footer>
      )}
    </section>
  );
}
