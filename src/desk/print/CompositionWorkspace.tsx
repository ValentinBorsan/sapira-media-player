import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Grid,
  Hand,
  Image as ImageIcon,
  Lock,
  Magnet,
  MousePointer,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Scan,
  Square,
  Trash2,
  Type,
  Undo2,
  Unlock,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { inspectScanPdf, renderScanPdfPagePreview } from '../scan/scanPdfRenderer';
import { computeScanFitScale } from '../scan/scanViewportMath';
import { SapiraSelect } from '../books/SapiraSelect';
import {
  PRINT_MAX_COPIES,
  PRINT_MAX_PDF_BYTES,
  PRINT_PAPER_PROFILES,
  ptToMm,
  type PrintOrientation,
  type PrintPaperId,
  type PrinterDescriptor,
} from './printModel';
import {
  computeEffectivePhotoPpi,
  effectivePixelsForPlacement,
  type PhotoAssetSnapshot,
  type PhotoFitMode,
} from './photoPrintModel';
import {
  BUILTIN_COMPOSITION_PRESETS,
  alignPlacements,
  buildCompositionPdf,
  buildCustomPresetFromPage,
  buildMultiUpPages,
  createEmptyCompositionJob,
  distributePlacements,
  evaluateCompositionPreflight,
  getCompositionSheetMm,
  instantiatePresetPage,
  loadCustomCompositionPresets,
  makeCompositionId,
  saveCustomCompositionPresets,
  snapPlacementPosition,
  type CompositionAlignMode,
  type CompositionJob,
  type CompositionPdfSource,
  type CompositionPlacement,
  type CompositionPreset,
} from './compositionModel';
import { dispatchPreparedPdfToNativePrint } from './printNativeHelper';

interface CompositionWorkspaceProps {
  language: SapiraLanguage;
  printers: PrinterDescriptor[];
  collapsed: { left: boolean; right: boolean };
  photoAssets: PhotoAssetSnapshot[];
  photoBytes: Map<string, Uint8Array>;
  photoPreviewUrls: Record<string, string>;
  onPickPhotos: () => void;
}

async function preparePhotoBytesForPdf(
  asset: PhotoAssetSnapshot,
  bytes: Uint8Array,
  rotateDeg: 0 | 90 | 180 | 270,
): Promise<{ bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }> {
  if (rotateDeg === 0 && asset.exifOrientation === 1 && (asset.mime === 'image/jpeg' || asset.mime === 'image/png')) {
    return { bytes, mime: asset.mime };
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const url = URL.createObjectURL(new Blob([copy.buffer], { type: asset.mime }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || asset.widthPx;
    const h = img.naturalHeight || asset.heightPx;
    const swapped = rotateDeg === 90 || rotateDeg === 270;
    const cw = swapped ? h : w;
    const ch = swapped ? w : h;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, cw);
    canvas.height = Math.max(1, ch);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas-unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((rotateDeg * Math.PI) / 180);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode-failed'))), 'image/jpeg', 0.94);
    });
    return { bytes: new Uint8Array(await outBlob.arrayBuffer()), mime: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadBundledFont(): Promise<Uint8Array | null> {
  try {
    if (window.sapira?.readBundledPdfFont) return await window.sapira.readBundledPdfFont('NotoSans-Regular.ttf');
    const resp = await fetch('./fonts/pdf/NotoSans-Regular.ttf');
    if (resp.ok) return new Uint8Array(await resp.arrayBuffer());
  } catch { /* fallback */ }
  return null;
}

export function CompositionWorkspace({
  language,
  printers,
  collapsed,
  photoAssets,
  photoBytes,
  photoPreviewUrls,
  onPickPhotos,
}: CompositionWorkspaceProps) {
  const [job, setJob] = useState<CompositionJob>(() => createEmptyCompositionJob('a4', 'portrait'));
  const [undoStack, setUndoStack] = useState<CompositionJob[]>([]);
  const [redoStack, setRedoStack] = useState<CompositionJob[]>([]);
  const [activePageId, setActivePageId] = useState<string>(() => job.pages[0].id);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [railTab, setRailTab] = useState<'assets' | 'pages'>('assets');
  const [inspTab, setInspTab] = useState<'object' | 'page' | 'preflight'>('object');
  const [tool, setTool] = useState<'select' | 'pan'>('select');
  const [showGuides, setShowGuides] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [cleanPreview, setCleanPreview] = useState(false);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [viewportSize, setViewportSize] = useState({ w: 720, h: 560 });
  const [customPresets, setCustomPresets] = useState<CompositionPreset[]>(() => loadCustomCompositionPresets());
  const [pdfSources, setPdfSources] = useState<CompositionPdfSource[]>([]);
  const [pdfPageThumbs, setPdfPageThumbs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Transient drag / resize preview (single atomic undo commit on pointerup!)
  const [liveDrag, setLiveDrag] = useState<{
    id: string;
    mode: 'move' | 'se';
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    xMm: number;
    yMm: number;
    wMm: number;
    hMm: number;
    guideXMm: number | null;
    guideYMm: number | null;
  } | null>(null);

  const pdfBytesRef = useRef<Map<string, Uint8Array>>(new Map());
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dispatchLockRef = useRef(false);

  const activePage = useMemo(
    () => job.pages.find((p) => p.id === activePageId) || job.pages[0],
    [job.pages, activePageId],
  );
  const activePageIndex = useMemo(
    () => job.pages.findIndex((p) => p.id === activePage.id),
    [job.pages, activePage.id],
  );
  const sheet = useMemo(
    () => getCompositionSheetMm(job.paperId, job.orientation),
    [job.paperId, job.orientation],
  );

  const commit = useCallback((next: CompositionJob) => {
    setUndoStack((prev) => [...prev.slice(-39), job]);
    setRedoStack([]);
    setJob({ ...next, revision: job.revision + 1 });
    setStatusNote('');
  }, [job]);

  const undo = useCallback(() => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-39), job]);
    setJob(prev);
  }, [undoStack, job]);

  const redo = useCallback(() => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-39), job]);
    setJob(next);
  }, [redoStack, job]);

  // Measure real canvas viewport
  useEffect(() => {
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
  }, [collapsed.left, collapsed.right]);

  const fitMetrics = useMemo(
    () => computeScanFitScale(viewportSize.w, viewportSize.h, sheet.widthMm * 3.8, sheet.heightMm * 3.8, 0, 28),
    [viewportSize.w, viewportSize.h, sheet.widthMm, sheet.heightMm],
  );
  const effectiveZoomPct = zoomMode === 'fit' ? fitMetrics.zoomPct : Math.max(25, Math.min(250, zoomMode));
  const sheetDisplayW = zoomMode === 'fit'
    ? fitMetrics.widthPx
    : Math.max(140, Math.round(sheet.widthMm * 3.8 * (effectiveZoomPct / 100)));
  const sheetDisplayH = Math.max(140, Math.round(sheetDisplayW * (sheet.heightMm / Math.max(1, sheet.widthMm))));
  const pxPerMm = sheetDisplayW / Math.max(1, sheet.widthMm);

  const updateActivePagePlacements = useCallback((updater: (pls: CompositionPlacement[]) => CompositionPlacement[]) => {
    commit({
      ...job,
      pages: job.pages.map((p) => (p.id === activePage.id ? { ...p, placements: updater(p.placements) } : p)),
    });
  }, [job, activePage.id, commit]);

  // Global drag / resize pointer handlers
  useEffect(() => {
    if (!liveDrag) return;
    const onMove = (e: PointerEvent) => {
      const dxMm = (e.clientX - liveDrag.startClientX) / Math.max(0.2, pxPerMm);
      const dyMm = (e.clientY - liveDrag.startClientY) / Math.max(0.2, pxPerMm);
      if (liveDrag.mode === 'move') {
        const rawX = liveDrag.origX + dxMm;
        const rawY = liveDrag.origY + dyMm;
        if (snapEnabled && !e.altKey) {
          const thresholdMm = 6 / Math.max(0.2, pxPerMm);
          const siblings = activePage.placements.filter((p) => p.id !== liveDrag.id);
          const snapped = snapPlacementPosition(rawX, rawY, liveDrag.origW, liveDrag.origH, sheet.widthMm, sheet.heightMm, job.marginsMm, siblings, thresholdMm);
          setLiveDrag((prev) => (prev ? { ...prev, xMm: snapped.xMm, yMm: snapped.yMm, guideXMm: snapped.guideXMm, guideYMm: snapped.guideYMm } : null));
        } else {
          setLiveDrag((prev) => (prev ? { ...prev, xMm: Number(rawX.toFixed(2)), yMm: Number(rawY.toFixed(2)), guideXMm: null, guideYMm: null } : null));
        }
      } else {
        const nw = Math.max(8, Number((liveDrag.origW + dxMm).toFixed(2)));
        const nh = Math.max(8, Number((liveDrag.origH + dyMm).toFixed(2)));
        setLiveDrag((prev) => (prev ? { ...prev, wMm: nw, hMm: nh } : null));
      }
    };
    const onUp = () => {
      const d = liveDrag;
      setLiveDrag(null);
      if (d.xMm !== d.origX || d.yMm !== d.origY || d.wMm !== d.origW || d.hMm !== d.origH) {
        updateActivePagePlacements((pls) =>
          pls.map((p) => (p.id === d.id ? { ...p, xMm: d.xMm, yMm: d.yMm, wMm: d.wMm, hMm: d.hMm } : p)),
        );
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [liveDrag, pxPerMm, snapEnabled, activePage.placements, sheet.widthMm, sheet.heightMm, job.marginsMm, updateActivePagePlacements]);

  // Keyboard shortcuts (Escape rollback, arrow nudge 1mm/10mm, Delete, Undo/Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const isTyping = t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable);
      if (e.key === 'Escape') {
        if (liveDrag) { setLiveDrag(null); return; }
        if (!isTyping) setSelectedIds([]);
        return;
      }
      if (isTyping) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (selectedIds.length > 0 && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        const delSet = new Set(selectedIds);
        updateActivePagePlacements((pls) => pls.filter((p) => !delSet.has(p.id) || p.locked));
        setSelectedIds([]);
        return;
      }
      if (selectedIds.length > 0 && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        const sel = new Set(selectedIds);
        updateActivePagePlacements((pls) =>
          pls.map((p) => (sel.has(p.id) && !p.locked ? { ...p, xMm: Number((p.xMm + dx).toFixed(2)), yMm: Number((p.yMm + dy).toFixed(2)) } : p)),
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [liveDrag, selectedIds, undo, redo, updateActivePagePlacements]);

  // Import local PDF for vector page placement
  const handleImportPdfSource = async (file: File) => {
    if (file.size <= 0 || file.size > PRINT_MAX_PDF_BYTES) {
      setErrorMsg(tr(language, { ro: 'PDF-ul depășește limita de 64 MB.', it: 'Il PDF supera 64 MB.', en: 'PDF exceeds 64 MB limit.' }));
      return;
    }
    setErrorMsg('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const inspected = await inspectScanPdf(bytes);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
      const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      const id = makeCompositionId('pdfsrc');
      pdfBytesRef.current.set(id, bytes);
      const src: CompositionPdfSource = {
        id,
        displayName: file.name.slice(0, 80),
        byteLength: bytes.byteLength,
        sha256,
        pageCount: inspected.pageCount,
        pageSizesMm: inspected.pageBoxesPt.map((b) => ({ widthMm: ptToMm(b.width), heightMm: ptToMm(b.height) })),
      };
      setPdfSources((prev) => [...prev, src]);
      // Render first page preview thumb asynchronously
      const thumb = await renderScanPdfPagePreview(bytes, 0, 600);
      setPdfPageThumbs((prev) => ({ ...prev, [`${id}:0`]: thumb }));
    } catch {
      setErrorMsg(tr(language, { ro: 'PDF-ul este corupt sau protejat cu parolă.', it: 'PDF corrotto o protetto.', en: 'PDF is corrupted or password-protected.' }));
    }
  };

  const addImagePlacement = (assetId: string) => {
    const id = makeCompositionId('pl');
    const wMm = Math.min(120, sheet.widthMm - job.marginsMm.left - job.marginsMm.right);
    const hMm = Math.min(90, sheet.heightMm - job.marginsMm.top - job.marginsMm.bottom);
    const nextPl: CompositionPlacement = {
      id,
      kind: 'image',
      assetId,
      xMm: Number(((sheet.widthMm - wMm) / 2).toFixed(2)),
      yMm: Number(((sheet.heightMm - hMm) / 2).toFixed(2)),
      wMm: Number(wMm.toFixed(2)),
      hMm: Number(hMm.toFixed(2)),
      rotationDeg: 0,
      fitMode: 'fit',
      visible: true,
      locked: false,
    };
    updateActivePagePlacements((pls) => [...pls, nextPl]);
    setSelectedIds([id]);
    setInspTab('object');
  };

  const addPdfPagePlacement = (pdfSourceId: string, pageIndex = 0) => {
    const id = makeCompositionId('pl');
    const wMm = Math.min(130, sheet.widthMm - job.marginsMm.left - job.marginsMm.right);
    const hMm = Math.min(170, sheet.heightMm - job.marginsMm.top - job.marginsMm.bottom);
    const nextPl: CompositionPlacement = {
      id,
      kind: 'pdfPage',
      assetId: pdfSourceId,
      pdfPageIndex: pageIndex,
      xMm: Number(((sheet.widthMm - wMm) / 2).toFixed(2)),
      yMm: Number(((sheet.heightMm - hMm) / 2).toFixed(2)),
      wMm: Number(wMm.toFixed(2)),
      hMm: Number(hMm.toFixed(2)),
      rotationDeg: 0,
      fitMode: 'fit',
      visible: true,
      locked: false,
    };
    updateActivePagePlacements((pls) => [...pls, nextPl]);
    setSelectedIds([id]);
    setInspTab('object');
  };

  const addTextPlacement = () => {
    const id = makeCompositionId('pl');
    const nextPl: CompositionPlacement = {
      id,
      kind: 'text',
      xMm: Number((job.marginsMm.left + 10).toFixed(2)),
      yMm: Number((job.marginsMm.top + 10).toFixed(2)),
      wMm: 120,
      hMm: 24,
      rotationDeg: 0,
      fitMode: 'fit',
      visible: true,
      locked: false,
      text: tr(language, { ro: 'Titlu / Legendă', it: 'Titolo / Didascalia', en: 'Title / Caption' }),
      fontSizePt: 16,
      color: '#24282b',
      bold: true,
      align: 'left',
      lineHeight: 1.3,
    };
    updateActivePagePlacements((pls) => [...pls, nextPl]);
    setSelectedIds([id]);
    setInspTab('object');
  };

  const addRectPlacement = () => {
    const id = makeCompositionId('pl');
    const nextPl: CompositionPlacement = {
      id,
      kind: 'rect',
      xMm: Number((job.marginsMm.left + 15).toFixed(2)),
      yMm: Number((job.marginsMm.top + 40).toFixed(2)),
      wMm: 90,
      hMm: 60,
      rotationDeg: 0,
      fitMode: 'fit',
      visible: true,
      locked: false,
      fillColor: '#f3f1ea',
      strokeColor: '#c8c4b8',
      strokeWidthPt: 0.75,
    };
    updateActivePagePlacements((pls) => [...pls, nextPl]);
    setSelectedIds([id]);
    setInspTab('object');
  };

  const applyPresetToJob = (preset: CompositionPreset) => {
    const hasExisting = activePage.placements.length > 0;
    if (hasExisting) {
      const ok = window.confirm(tr(language, {
        ro: `Aplici șablonul „${preset.name}” ca o pagină nouă în compoziție? (Poți reveni cu Undo)`,
        it: `Applicare il modello “${preset.name}” come nuova pagina?`,
        en: `Add preset “${preset.name}” as a new page? (Reversible with Undo)`,
      }));
      if (!ok) return;
    }
    const newPage = instantiatePresetPage(
      { ...preset, paperId: job.paperId, orientation: job.orientation, marginsMm: job.marginsMm },
      photoAssets.filter((a) => a.included).map((a) => a.id),
      job.pages.length + 1,
    );
    commit({ ...job, pages: [...job.pages, newPage] });
    setActivePageId(newPage.id);
    setSelectedIds([]);
  };

  const applyMultiUp = (rows: number, cols: number) => {
    const items = [
      ...photoAssets.filter((a) => a.included).map((a) => ({ kind: 'image' as const, assetId: a.id })),
      ...pdfSources.flatMap((s) => Array.from({ length: s.pageCount }, (_, pi) => ({ kind: 'pdfPage' as const, assetId: s.id, pdfPageIndex: pi }))),
    ];
    if (items.length === 0) {
      setErrorMsg(tr(language, { ro: 'Importă cel puțin o imagine sau un PDF pentru Multi-Up.', it: 'Importa almeno un’immagine o un PDF.', en: 'Import at least one photo or PDF for Multi-Up.' }));
      return;
    }
    const res = buildMultiUpPages(items, job.paperId, job.orientation, job.marginsMm, 6, 6, rows, cols, 'fit');
    if (!res.ok) {
      setErrorMsg(tr(language, { ro: 'Grila Multi-Up nu încape în marginile curente.', it: 'La griglia non entra nei margini.', en: 'Multi-Up grid does not fit within current margins.' }));
      return;
    }
    const ok = window.confirm(tr(language, {
      ro: `Adaugi ${res.pages.length} pagini Multi-Up (${rows}×${cols}) din ${items.length} materiale?`,
      it: `Aggiungere ${res.pages.length} pagine Multi-Up (${rows}×${cols})?`,
      en: `Append ${res.pages.length} Multi-Up (${rows}×${cols}) page(s) from ${items.length} item(s)?`,
    }));
    if (!ok) return;
    commit({ ...job, pages: [...job.pages, ...res.pages] });
    setActivePageId(res.pages[0].id);
    setSelectedIds([]);
  };

  const preflight = useMemo(
    () => evaluateCompositionPreflight(job, photoAssets, pdfSources, printers),
    [job, photoAssets, pdfSources, printers],
  );

  const selectedPlacements = useMemo(
    () => activePage.placements.filter((p) => selectedIds.includes(p.id)),
    [activePage.placements, selectedIds],
  );
  const singleSelected = selectedPlacements.length === 1 ? selectedPlacements[0] : null;
  const singleSelectedPhoto = singleSelected?.kind === 'image' && singleSelected.assetId
    ? photoAssets.find((a) => a.id === singleSelected.assetId) || null
    : null;
  const singleSelectedPpi = useMemo(() => {
    if (!singleSelected || !singleSelectedPhoto) return null;
    const { pxW, pxH } = effectivePixelsForPlacement(singleSelectedPhoto.widthPx, singleSelectedPhoto.heightPx, singleSelected.rotationDeg);
    return computeEffectivePhotoPpi(pxW, pxH, singleSelected.wMm, singleSelected.hMm, singleSelected.fitMode);
  }, [singleSelected, singleSelectedPhoto]);

  const buildCurrentPdf = useCallback(async () => {
    const photoMap = new Map(photoAssets.map((a) => [a.id, a]));
    const fontBytes = await loadBundledFont();
    return buildCompositionPdf(
      job,
      async (assetId, rot) => {
        const asset = photoMap.get(assetId);
        const b = photoBytes.get(assetId);
        if (!asset || !b) throw new Error('missing-photo');
        return preparePhotoBytesForPdf(asset, b, rot);
      },
      (pdfId) => pdfBytesRef.current.get(pdfId),
      fontBytes,
    );
  }, [job, photoAssets, photoBytes]);

  const handleExportPdf = async () => {
    if (!preflight.canDispatch || busy) return;
    setBusy(true);
    setErrorMsg('');
    setStatusNote('');
    try {
      const res = await buildCurrentPdf();
      if (window.sapira?.saveBooksPublishingExport) {
        const saved = await window.sapira.saveBooksPublishingExport({ data: res.bytes, name: 'Sapira-Composition.pdf', format: 'pdf' });
        if (!saved.canceled) setStatusNote(tr(language, { ro: `PDF compoziție salvat (${res.pageCount} pag.).`, it: `PDF salvato (${res.pageCount} pag.).`, en: `Composition PDF saved (${res.pageCount} p.).` }));
      } else {
        const copy = new Uint8Array(res.bytes.byteLength);
        copy.set(res.bytes);
        const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/pdf' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Sapira-Composition.pdf';
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch {
      setErrorMsg(tr(language, { ro: 'Exportul PDF a eșuat.', it: 'Esportazione PDF non riuscita.', en: 'PDF export failed.' }));
    } finally {
      setBusy(false);
    }
  };

  const handleContinueToPrint = async () => {
    if (!preflight.canDispatch || busy || dispatchLockRef.current) return;
    if (preflight.warnings.some((w) => w.code === 'OFF_PAGE_CLIP')) {
      const ok = window.confirm(tr(language, {
        ro: 'Unele obiecte depășesc limitele paginii și vor fi decupate la tipar. Continui spre dialogul sistemului?',
        it: 'Alcuni oggetti superano i margini della pagina. Continuare?',
        en: 'Some objects extend beyond the page bounds and will be clipped. Continue to print dialog?',
      }));
      if (!ok) return;
    }
    dispatchLockRef.current = true;
    setBusy(true);
    setErrorMsg('');
    setStatusNote('');
    try {
      const res = await buildCurrentPdf();
      if (!window.sapira?.printDispatchPdf) {
        setErrorMsg(tr(language, { ro: 'Dialogul nativ necesită Sapira Desk (Electron).', it: 'Richiede Sapira Desk (Electron).', en: 'Native print dialog requires Sapira Desk (Electron).' }));
        return;
      }
      const outcome = await dispatchPreparedPdfToNativePrint({
        pdfBytes: res.bytes, language,
        sheetWidthMm: sheet.widthMm,
        sheetHeightMm: sheet.heightMm,
        deviceName: job.printerDeviceId || undefined,
        copies: job.copies,
        landscape: job.orientation === 'landscape',
      });
      if (outcome.status === 'accepted') setStatusNote(tr(language, { ro: 'Job trimis către dialogul sistemului.', it: 'Lavoro inviato al sistema.', en: 'Job handed to OS print dialog.' }));
      else if (outcome.status === 'cancelled') setStatusNote(tr(language, { ro: 'Imprimarea a fost anulată.', it: 'Stampa annullata.', en: 'Print cancelled.' }));
      else if (outcome.status === 'unknown') setStatusNote(tr(language, { ro: 'Dialog închis; starea imprimantei nu este disponibilă.', it: 'Stato stampante non disponibile.', en: 'Dialog closed; printer status unavailable.' }));
      else setErrorMsg(tr(language, { ro: `Imprimarea a eșuat (${outcome.message || 'eroare'}).`, it: `Errore stampa.`, en: `Print failed (${outcome.message || 'error'}).` }));
    } catch {
      setErrorMsg(tr(language, { ro: 'Pregătirea PDF-ului a eșuat.', it: 'Preparazione PDF non riuscita.', en: 'Failed to prepare PDF.' }));
    } finally {
      setBusy(false);
      dispatchLockRef.current = false;
    }
  };

  return (
    <>
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportPdfSource(f);
        }}
      />

      {errorMsg && <div className="sp-print-banner is-error" role="alert"><AlertCircle size={15} /><span>{errorMsg}</span></div>}
      {statusNote && !errorMsg && <div className="sp-print-banner is-info" role="status"><Check size={15} /><span>{statusNote}</span></div>}

      <div className="sp-print-workspace sp-comp-workspace">
        {/* Left Rail: Materiale | Pagini */}
        {!collapsed.left && (
          <aside className="sp-print-rail">
            <div className="sp-comp-rail-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={railTab === 'assets'} className={railTab === 'assets' ? 'is-active' : ''} onClick={() => setRailTab('assets')}>
                {tr(language, { ro: 'Materiale', it: 'Materiali', en: 'Assets' })} ({photoAssets.length + pdfSources.length})
              </button>
              <button type="button" role="tab" aria-selected={railTab === 'pages'} className={railTab === 'pages' ? 'is-active' : ''} onClick={() => setRailTab('pages')}>
                {tr(language, { ro: 'Pagini', it: 'Pagine', en: 'Pages' })} ({job.pages.length})
              </button>
            </div>

            {railTab === 'assets' ? (
              <div className="sp-print-rail-list">
                <div className="sp-print-seg">
                  <button type="button" onClick={onPickPhotos}><ImageIcon size={12} /> + Foto</button>
                  <button type="button" onClick={() => pdfInputRef.current?.click()}><FileText size={12} /> + PDF</button>
                </div>
                {photoAssets.length === 0 && pdfSources.length === 0 ? (
                  <small className="sp-print-hint" style={{ padding: '12px 4px', textAlign: 'center' }}>
                    {tr(language, { ro: 'Importă imagini sau pagini PDF, apoi dă dublu-click sau apasă + pentru a le plasa pe pagină.', it: 'Importa immagini o PDF, poi doppio clic o + per inserirli.', en: 'Import photos or PDFs, then double-click or click + to place on page.' })}
                  </small>
                ) : (
                  <>
                    {photoAssets.map((a) => (
                      <div key={a.id} className="sp-comp-asset-row" onDoubleClick={() => addImagePlacement(a.id)}>
                        <span className="sp-comp-asset-thumb">
                          {photoPreviewUrls[a.id] && <img src={photoPreviewUrls[a.id]} alt="" loading="lazy" />}
                        </span>
                        <span className="sp-comp-asset-meta">
                          <strong title={a.displayName}>{a.displayName}</strong>
                          <small>{a.widthPx}×{a.heightPx} px</small>
                        </span>
                        <button type="button" className="sp-btn is-sm" title={tr(language, { ro: 'Plasează pe pagină', it: 'Inserisci', en: 'Place on page' })} onClick={() => addImagePlacement(a.id)}>
                          <Plus size={12} />
                        </button>
                      </div>
                    ))}
                    {pdfSources.map((s) => (
                      <div key={s.id} className="sp-comp-asset-row" onDoubleClick={() => addPdfPagePlacement(s.id, 0)}>
                        <span className="sp-comp-asset-thumb">
                          {pdfPageThumbs[`${s.id}:0`] ? <img src={pdfPageThumbs[`${s.id}:0`]} alt="" /> : <FileText size={14} />}
                        </span>
                        <span className="sp-comp-asset-meta">
                          <strong title={s.displayName}>{s.displayName}</strong>
                          <small>PDF · {s.pageCount} p.</small>
                        </span>
                        <button type="button" className="sp-btn is-sm" title={tr(language, { ro: 'Plasează pagina 1', it: 'Inserisci p.1', en: 'Place page 1' })} onClick={() => addPdfPagePlacement(s.id, 0)}>
                          <Plus size={12} />
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            ) : (
              <div className="sp-print-rail-list">
                <button
                  type="button"
                  className="sp-btn is-sm is-primary"
                  onClick={() => {
                    const np = { id: makeCompositionId('pg'), name: `Pagina ${job.pages.length + 1}`, placements: [] };
                    commit({ ...job, pages: [...job.pages, np] });
                    setActivePageId(np.id);
                    setSelectedIds([]);
                  }}
                >
                  <Plus size={13} />{tr(language, { ro: 'Adaugă pagină goală', it: 'Nuova pagina', en: 'Add blank page' })}
                </button>
                {job.pages.map((pg, idx) => (
                  <div
                    key={pg.id}
                    className={`sp-comp-page-row${pg.id === activePage.id ? ' is-active' : ''}`}
                    onClick={() => { setActivePageId(pg.id); setSelectedIds([]); }}
                  >
                    <span><strong>{idx + 1}.</strong> {pg.name} <small>({pg.placements.length})</small></span>
                    <div className="sp-print-photo-acts" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        title="Duplicate"
                        onClick={() => {
                          const dup = {
                            id: makeCompositionId('pg'),
                            name: `${pg.name} (2)`,
                            placements: pg.placements.map((pl) => ({ ...pl, id: makeCompositionId('pl') })),
                          };
                          const nextPages = [...job.pages];
                          nextPages.splice(idx + 1, 0, dup);
                          commit({ ...job, pages: nextPages });
                          setActivePageId(dup.id);
                        }}
                      >
                        <Copy size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={job.pages.length <= 1}
                        title="Delete"
                        onClick={() => {
                          if (pg.placements.length > 0 && !window.confirm(tr(language, { ro: 'Ștergi această pagină și obiectele de pe ea?', it: 'Eliminare questa pagina?', en: 'Delete this page and its placements?' }))) return;
                          const nextPages = job.pages.filter((p) => p.id !== pg.id);
                          commit({ ...job, pages: nextPages });
                          if (activePage.id === pg.id) setActivePageId(nextPages[Math.max(0, idx - 1)].id);
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* Center Interactive Composition Canvas */}
        <main className="sp-print-stage">
          <div className="sp-print-canvas-bar sp-comp-toolbar">
            <div className="sp-print-bar-group">
              <button type="button" className={`sp-btn is-sm${tool === 'select' ? ' is-selected' : ''}`} title={tr(language, { ro: 'Selectare', it: 'Seleziona', en: 'Select' })} onClick={() => setTool('select')}><MousePointer size={13} /></button>
              <button type="button" className={`sp-btn is-sm${tool === 'pan' ? ' is-selected' : ''}`} title="Pan" onClick={() => setTool('pan')}><Hand size={13} /></button>
              <button type="button" className="sp-btn is-sm" onClick={addTextPlacement}><Type size={13} /> Text</button>
              <button type="button" className="sp-btn is-sm" onClick={addRectPlacement}><Square size={13} /> {tr(language, { ro: 'Cadru', it: 'Cornice', en: 'Frame' })}</button>
              <button type="button" className="sp-btn is-sm" disabled={!undoStack.length} title="Undo (⌘Z)" onClick={undo}><Undo2 size={13} /></button>
              <button type="button" className="sp-btn is-sm" disabled={!redoStack.length} title="Redo (⇧⌘Z)" onClick={redo}><Redo2 size={13} /></button>
            </div>

            {selectedIds.length > 0 && (
              <div className="sp-print-bar-group">
                {([
                  ['left', <AlignHorizontalJustifyStart size={12} />],
                  ['centerX', <AlignHorizontalJustifyCenter size={12} />],
                  ['right', <AlignHorizontalJustifyEnd size={12} />],
                  ['top', <AlignVerticalJustifyStart size={12} />],
                  ['centerY', <AlignVerticalJustifyCenter size={12} />],
                  ['bottom', <AlignVerticalJustifyEnd size={12} />],
                ] as Array<[CompositionAlignMode, React.ReactNode]>).map(([am, icon]) => (
                  <button
                    key={am}
                    type="button"
                    className="sp-btn is-sm"
                    title={am}
                    onClick={() => updateActivePagePlacements((pls) => alignPlacements(pls, selectedIds, am, selectedIds.length >= 2 ? 'selection' : 'margins', sheet.widthMm, sheet.heightMm, job.marginsMm))}
                  >
                    {icon}
                  </button>
                ))}
                {selectedIds.length >= 3 && (
                  <button
                    type="button"
                    className="sp-btn is-sm"
                    title={tr(language, { ro: 'Distribuie orizontal', it: 'Distribuisci H', en: 'Distribute H' })}
                    onClick={() => {
                      const res = distributePlacements(activePage.placements, selectedIds, 'horizontal');
                      if (res.ok) updateActivePagePlacements(() => res.placements);
                    }}
                  >
                    H
                  </button>
                )}
              </div>
            )}

            <div className="sp-print-bar-group">
              <button type="button" className={`sp-btn is-sm${showGuides ? ' is-selected' : ''}`} title={tr(language, { ro: 'Ghiduri margini', it: 'Guide margini', en: 'Margin guides' })} onClick={() => setShowGuides((v) => !v)}><Grid size={13} /></button>
              <button type="button" className={`sp-btn is-sm${snapEnabled ? ' is-selected' : ''}`} title={tr(language, { ro: 'Magnet (Snap)', it: 'Snap', en: 'Snap' })} onClick={() => setSnapEnabled((v) => !v)}><Magnet size={13} /></button>
              <button type="button" className={`sp-btn is-sm${cleanPreview ? ' is-selected' : ''}`} title={tr(language, { ro: 'Previzualizare curată', it: 'Anteprima pulita', en: 'Clean preview' })} onClick={() => setCleanPreview((v) => !v)}><Eye size={13} /></button>
              <button type="button" className="sp-btn is-sm" onClick={() => setZoomMode(Math.max(25, effectiveZoomPct - 15))}>−</button>
              <button type="button" className={`sp-btn is-sm${zoomMode === 'fit' ? ' is-selected' : ''}`} onClick={() => setZoomMode(zoomMode === 'fit' ? 100 : 'fit')}>
                <Scan size={13} />{zoomMode === 'fit' ? `Fit (${fitMetrics.zoomPct}%)` : `${effectiveZoomPct}%`}
              </button>
              <button type="button" className="sp-btn is-sm" onClick={() => setZoomMode(Math.min(250, effectiveZoomPct + 15))}>+</button>
            </div>
          </div>

          <div
            className="sp-print-viewport"
            ref={viewportRef}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedIds([]);
            }}
          >
            <div
              className="sp-print-sheet"
              style={{ width: `${sheetDisplayW}px`, height: `${sheetDisplayH}px` }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setSelectedIds([]);
              }}
            >
              {/* Non-printing margin guide */}
              {showGuides && !cleanPreview && (
                <div
                  className="sp-comp-margin-guide"
                  style={{
                    left: `${(job.marginsMm.left / sheet.widthMm) * 100}%`,
                    top: `${(job.marginsMm.top / sheet.heightMm) * 100}%`,
                    right: `${(job.marginsMm.right / sheet.widthMm) * 100}%`,
                    bottom: `${(job.marginsMm.bottom / sheet.heightMm) * 100}%`,
                  }}
                />
              )}

              {/* Transient snap guides */}
              {!cleanPreview && liveDrag?.guideXMm !== null && liveDrag?.guideXMm !== undefined && (
                <div className="sp-comp-snap-line is-v" style={{ left: `${(liveDrag.guideXMm / sheet.widthMm) * 100}%` }} />
              )}
              {!cleanPreview && liveDrag?.guideYMm !== null && liveDrag?.guideYMm !== undefined && (
                <div className="sp-comp-snap-line is-h" style={{ top: `${(liveDrag.guideYMm / sheet.heightMm) * 100}%` }} />
              )}

              {/* Placements in deterministic z-order */}
              {activePage.placements.map((pl) => {
                if (!pl.visible) return null;
                const d = liveDrag?.id === pl.id ? liveDrag : null;
                const xMm = d ? d.xMm : pl.xMm;
                const yMm = d ? d.yMm : pl.yMm;
                const wMm = d ? d.wMm : pl.wMm;
                const hMm = d ? d.hMm : pl.hMm;
                const isSel = !cleanPreview && selectedIds.includes(pl.id);

                return (
                  <div
                    key={pl.id}
                    className={`sp-comp-item${isSel ? ' is-selected' : ''}${pl.locked ? ' is-locked' : ''}`}
                    style={{
                      left: `${(xMm / sheet.widthMm) * 100}%`,
                      top: `${(yMm / sheet.heightMm) * 100}%`,
                      width: `${(wMm / sheet.widthMm) * 100}%`,
                      height: `${(hMm / sheet.heightMm) * 100}%`,
                      background: pl.kind === 'rect' ? pl.fillColor || '#f3f1ea' : undefined,
                      border: pl.kind === 'rect' && pl.strokeWidthPt ? `${pl.strokeWidthPt}px solid ${pl.strokeColor || '#c8c4b8'}` : undefined,
                    }}
                    onPointerDown={(e) => {
                      if (tool === 'pan' || cleanPreview || pl.locked || e.button !== 0) return;
                      e.stopPropagation();
                      if (e.shiftKey) {
                        setSelectedIds((prev) => (prev.includes(pl.id) ? prev.filter((id) => id !== pl.id) : [...prev, pl.id]));
                      } else {
                        setSelectedIds([pl.id]);
                        setInspTab('object');
                      }
                      setLiveDrag({
                        id: pl.id,
                        mode: 'move',
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: pl.xMm,
                        origY: pl.yMm,
                        origW: pl.wMm,
                        origH: pl.hMm,
                        xMm: pl.xMm,
                        yMm: pl.yMm,
                        wMm: pl.wMm,
                        hMm: pl.hMm,
                        guideXMm: null,
                        guideYMm: null,
                      });
                    }}
                  >
                    {pl.kind === 'image' && pl.assetId && photoPreviewUrls[pl.assetId] && (
                      <img
                        src={photoPreviewUrls[pl.assetId]}
                        alt=""
                        draggable={false}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: pl.fitMode === 'fill' ? 'cover' : 'contain',
                          transform: pl.rotationDeg ? `rotate(${pl.rotationDeg}deg)` : undefined,
                          display: 'block',
                        }}
                      />
                    )}
                    {pl.kind === 'pdfPage' && pl.assetId && (
                      pdfPageThumbs[`${pl.assetId}:${pl.pdfPageIndex ?? 0}`] ? (
                        <img
                          src={pdfPageThumbs[`${pl.assetId}:${pl.pdfPageIndex ?? 0}`]}
                          alt=""
                          draggable={false}
                          style={{ width: '100%', height: '100%', objectFit: pl.fitMode === 'fill' ? 'cover' : 'contain', display: 'block' }}
                        />
                      ) : (
                        <div className="sp-comp-pdf-badge"><FileText size={18} /> PDF p.{(pl.pdfPageIndex ?? 0) + 1}</div>
                      )
                    )}
                    {pl.kind === 'text' && (
                      <div
                        className="sp-comp-text-box"
                        style={{
                          fontSize: `${Math.max(7, Math.round((pl.fontSizePt || 14) * (pxPerMm / (72 / 25.4))))}px`,
                          color: pl.color || '#24282b',
                          fontWeight: pl.bold ? 700 : 400,
                          textAlign: pl.align || 'left',
                          lineHeight: pl.lineHeight || 1.3,
                        }}
                      >
                        {pl.text}
                      </div>
                    )}
                    {isSel && !pl.locked && (
                      <div
                        className="sp-comp-resize-se"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setLiveDrag({
                            id: pl.id,
                            mode: 'se',
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: pl.xMm,
                            origY: pl.yMm,
                            origW: pl.wMm,
                            origH: pl.hMm,
                            xMm: pl.xMm,
                            yMm: pl.yMm,
                            wMm: pl.wMm,
                            hMm: pl.hMm,
                            guideXMm: null,
                            guideYMm: null,
                          });
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </main>

        {/* Right Inspector: Obiect | Pagină | Preflight */}
        {!collapsed.right && (
          <aside className="sp-print-inspector">
            <div className="sp-comp-rail-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={inspTab === 'object'} className={inspTab === 'object' ? 'is-active' : ''} onClick={() => setInspTab('object')}>
                {tr(language, { ro: 'Obiect', it: 'Oggetto', en: 'Object' })}
              </button>
              <button type="button" role="tab" aria-selected={inspTab === 'page'} className={inspTab === 'page' ? 'is-active' : ''} onClick={() => setInspTab('page')}>
                {tr(language, { ro: 'Pagină', it: 'Pagina', en: 'Page' })}
              </button>
              <button type="button" role="tab" aria-selected={inspTab === 'preflight'} className={inspTab === 'preflight' ? 'is-active' : ''} onClick={() => setInspTab('preflight')}>
                Preflight ({preflight.blockers.length + preflight.warnings.length})
              </button>
            </div>

            <div className="sp-print-insp-body">
              {inspTab === 'object' ? (
                singleSelected ? (
                  <>
                    <div className="sp-print-sec">
                      <div className="sp-print-sec-row">
                        <span className="sp-print-sec-title">{tr(language, { ro: 'Poziție & Dimensiune (mm)', it: 'Posizione e dimensione (mm)', en: 'Position & Size (mm)' })}</span>
                        <div className="sp-print-photo-acts">
                          <button type="button" title={singleSelected.locked ? 'Unlock' : 'Lock'} onClick={() => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, locked: !p.locked } : p)))}>
                            {singleSelected.locked ? <Lock size={12} /> : <Unlock size={12} />}
                          </button>
                          <button type="button" title="Hide" onClick={() => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, visible: !p.visible } : p)))}>
                            {singleSelected.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                          </button>
                          <button type="button" title="Duplicate" onClick={() => {
                            const dup: CompositionPlacement = { ...singleSelected, id: makeCompositionId('pl'), xMm: Number((singleSelected.xMm + 6).toFixed(2)), yMm: Number((singleSelected.yMm + 6).toFixed(2)) };
                            updateActivePagePlacements((pls) => [...pls, dup]);
                            setSelectedIds([dup.id]);
                          }}><Copy size={12} /></button>
                          <button type="button" title="Delete" onClick={() => { updateActivePagePlacements((pls) => pls.filter((p) => p.id !== singleSelected.id)); setSelectedIds([]); }}><Trash2 size={12} /></button>
                        </div>
                      </div>
                      <div className="sp-print-two-col">
                        <label><span>X (mm)</span><input className="sp-print-text-input" type="number" step={1} value={singleSelected.xMm} onChange={(e) => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, xMm: Number(e.target.value) } : p)))} /></label>
                        <label><span>Y (mm)</span><input className="sp-print-text-input" type="number" step={1} value={singleSelected.yMm} onChange={(e) => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, yMm: Number(e.target.value) } : p)))} /></label>
                        <label><span>W (mm)</span><input className="sp-print-text-input" type="number" min={5} step={1} value={singleSelected.wMm} onChange={(e) => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, wMm: Math.max(5, Number(e.target.value)) } : p)))} /></label>
                        <label><span>H (mm)</span><input className="sp-print-text-input" type="number" min={5} step={1} value={singleSelected.hMm} onChange={(e) => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, hMm: Math.max(5, Number(e.target.value)) } : p)))} /></label>
                      </div>
                    </div>

                    {(singleSelected.kind === 'image' || singleSelected.kind === 'pdfPage') && (
                      <div className="sp-print-sec">
                        <span className="sp-print-sec-title">{tr(language, { ro: 'Încadrare & rotație', it: 'Adattamento e rotazione', en: 'Fit & rotation' })}</span>
                        <div className="sp-print-seg">
                          {(['fit', 'fill'] as PhotoFitMode[]).map((m) => (
                            <button key={m} type="button" className={singleSelected.fitMode === m ? 'is-active' : ''} onClick={() => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, fitMode: m } : p)))}>
                              {m === 'fit' ? 'Fit' : 'Fill'}
                            </button>
                          ))}
                        </div>
                        {singleSelected.kind === 'image' && (
                          <div className="sp-print-seg">
                            <button type="button" onClick={() => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, rotationDeg: (((p.rotationDeg - 90) + 360) % 360) as 0 | 90 | 180 | 270 } : p)))}><RotateCcw size={12} /> −90°</button>
                            <button type="button" onClick={() => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, rotationDeg: ((p.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270 } : p)))}><RotateCw size={12} /> +90°</button>
                          </div>
                        )}
                        {singleSelectedPpi && singleSelectedPpi.minPpi !== null && (
                          <div className="sp-print-sec-row">
                            <span className="sp-print-hint">{tr(language, { ro: 'Rezoluție efectivă', it: 'Risoluzione effettiva', en: 'Effective PPI' })}</span>
                            <span className={`sp-print-ppi-badge is-${singleSelectedPpi.tier}`}>{Math.round(singleSelectedPpi.minPpi)} PPI</span>
                          </div>
                        )}
                        {singleSelected.kind === 'pdfPage' && (
                          <small className="sp-print-hint">{tr(language, { ro: 'Obiect PDF vectorial (rezoluția raster internă neverificată).', it: 'Oggetto PDF vettoriale.', en: 'Vector PDF object (internal raster resolution unverified).' })}</small>
                        )}
                      </div>
                    )}

                    {singleSelected.kind === 'text' && (
                      <div className="sp-print-sec">
                        <span className="sp-print-sec-title">{tr(language, { ro: 'Text simplu', it: 'Testo semplice', en: 'Simple text' })}</span>
                        <textarea
                          className="sp-comp-textarea"
                          rows={3}
                          value={singleSelected.text || ''}
                          onChange={(e) => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, text: e.target.value } : p)))}
                        />
                        <div className="sp-print-two-col">
                          <label><span>{tr(language, { ro: 'Mărime (pt)', it: 'Dim. (pt)', en: 'Size (pt)' })}</span><input className="sp-print-text-input" type="number" min={6} max={96} value={singleSelected.fontSizePt || 14} onChange={(e) => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, fontSizePt: Number(e.target.value) } : p)))} /></label>
                          <label><span>{tr(language, { ro: 'Culoare', it: 'Colore', en: 'Color' })}</span><input className="sp-print-text-input" type="color" value={singleSelected.color || '#24282b'} onChange={(e) => updateActivePagePlacements((pls) => pls.map((p) => (p.id === singleSelected.id ? { ...p, color: e.target.value } : p)))} /></label>
                        </div>
                      </div>
                    )}

                    <div className="sp-print-sec">
                      <span className="sp-print-sec-title">{tr(language, { ro: 'Ordine straturi', it: 'Ordine livelli', en: 'Layer order' })}</span>
                      <div className="sp-print-seg">
                        <button type="button" onClick={() => updateActivePagePlacements((pls) => {
                          const i = pls.findIndex((p) => p.id === singleSelected.id);
                          if (i < 0 || i >= pls.length - 1) return pls;
                          const c = [...pls]; const [it] = c.splice(i, 1); c.splice(i + 1, 0, it); return c;
                        })}><ArrowUp size={12} /> {tr(language, { ro: 'În față', it: 'Avanti', en: 'Forward' })}</button>
                        <button type="button" onClick={() => updateActivePagePlacements((pls) => {
                          const i = pls.findIndex((p) => p.id === singleSelected.id);
                          if (i <= 0) return pls;
                          const c = [...pls]; const [it] = c.splice(i, 1); c.splice(i - 1, 0, it); return c;
                        })}><ArrowDown size={12} /> {tr(language, { ro: 'În spate', it: 'Indietro', en: 'Backward' })}</button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="sp-print-sec">
                    <small className="sp-print-hint">
                      {selectedPlacements.length > 1
                        ? tr(language, { ro: `${selectedPlacements.length} obiecte selectate. Folosește bara de aliniere sau distribuție.`, it: `${selectedPlacements.length} oggetti selezionati.`, en: `${selectedPlacements.length} objects selected. Use align or distribute tools.` })
                        : tr(language, { ro: 'Selectează un obiect de pe pagină sau adaugă materiale din panoul din stânga.', it: 'Seleziona un oggetto sulla pagina.', en: 'Select an object on the page or add assets from the left rail.' })}
                    </small>
                    {activePage.placements.length > 0 && (
                      <div className="sp-comp-layers-list">
                        <span className="sp-print-sec-title">{tr(language, { ro: 'Straturi pe pagină', it: 'Livelli pagina', en: 'Page layers' })}</span>
                        {[...activePage.placements].reverse().map((pl) => (
                          <div key={pl.id} className="sp-comp-layer-row" onClick={() => setSelectedIds([pl.id])}>
                            <span>{pl.kind === 'text' ? (pl.text?.slice(0, 22) || 'Text') : pl.kind === 'image' ? 'Imagine' : pl.kind === 'pdfPage' ? `PDF p.${(pl.pdfPageIndex ?? 0) + 1}` : 'Cadru'}</span>
                            <div className="sp-print-photo-acts" onClick={(e) => e.stopPropagation()}>
                              <button type="button" onClick={() => updateActivePagePlacements((pls) => pls.map((p) => (p.id === pl.id ? { ...p, visible: !p.visible } : p)))}>{pl.visible ? <Eye size={11} /> : <EyeOff size={11} />}</button>
                              <button type="button" onClick={() => updateActivePagePlacements((pls) => pls.map((p) => (p.id === pl.id ? { ...p, locked: !p.locked } : p)))}>{pl.locked ? <Lock size={11} /> : <Unlock size={11} />}</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              ) : inspTab === 'page' ? (
                <>
                  <div className="sp-print-sec">
                    <label className="sp-print-sec-title">{tr(language, { ro: 'Imprimantă', it: 'Stampante', en: 'Printer' })}</label>
                    <SapiraSelect
                      value={job.printerDeviceId}
                      ariaLabel="Printer"
                      options={[
                        { value: '', label: tr(language, { ro: 'Alege în dialogul sistemului', it: 'Finestra di sistema', en: 'Choose in system dialog' }) },
                        ...printers.map((p) => ({ value: p.deviceId, label: p.displayName })),
                      ]}
                      onChange={(val) => commit({ ...job, printerDeviceId: val })}
                    />
                  </div>
                  <div className="sp-print-sec">
                    <label className="sp-print-sec-title">{tr(language, { ro: 'Format & Orientare', it: 'Formato e orientamento', en: 'Paper & Orientation' })}</label>
                    <SapiraSelect
                      value={job.paperId}
                      ariaLabel="Paper"
                      options={Object.values(PRINT_PAPER_PROFILES).map((p) => ({ value: p.id, label: p.label }))}
                      onChange={(val) => commit({ ...job, paperId: val as PrintPaperId })}
                    />
                    <div className="sp-print-seg">
                      {(['portrait', 'landscape'] as PrintOrientation[]).map((ori) => (
                        <button key={ori} type="button" className={job.orientation === ori ? 'is-active' : ''} onClick={() => commit({ ...job, orientation: ori })}>
                          {ori === 'portrait' ? tr(language, { ro: 'Portret', it: 'Verticale', en: 'Portrait' }) : tr(language, { ro: 'Peisaj', it: 'Orizzontale', en: 'Landscape' })}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="sp-print-sec">
                    <span className="sp-print-sec-title">{tr(language, { ro: 'Margini pagină (mm)', it: 'Margini pagina (mm)', en: 'Page margins (mm)' })}</span>
                    <div className="sp-print-two-col">
                      <label><span>{tr(language, { ro: 'Sus', it: 'Alto', en: 'Top' })}</span><input className="sp-print-text-input" type="number" min={0} max={80} value={job.marginsMm.top} onChange={(e) => commit({ ...job, marginsMm: { ...job.marginsMm, top: Number(e.target.value) } })} /></label>
                      <label><span>{tr(language, { ro: 'Jos', it: 'Basso', en: 'Bottom' })}</span><input className="sp-print-text-input" type="number" min={0} max={80} value={job.marginsMm.bottom} onChange={(e) => commit({ ...job, marginsMm: { ...job.marginsMm, bottom: Number(e.target.value) } })} /></label>
                      <label><span>{tr(language, { ro: 'Stânga', it: 'Sinistra', en: 'Left' })}</span><input className="sp-print-text-input" type="number" min={0} max={80} value={job.marginsMm.left} onChange={(e) => commit({ ...job, marginsMm: { ...job.marginsMm, left: Number(e.target.value) } })} /></label>
                      <label><span>{tr(language, { ro: 'Dreapta', it: 'Destra', en: 'Right' })}</span><input className="sp-print-text-input" type="number" min={0} max={80} value={job.marginsMm.right} onChange={(e) => commit({ ...job, marginsMm: { ...job.marginsMm, right: Number(e.target.value) } })} /></label>
                    </div>
                  </div>
                  <div className="sp-print-sec">
                    <span className="sp-print-sec-title">{tr(language, { ro: 'Șabloane & Multi-Up', it: 'Modelli e Multi-Up', en: 'Presets & Multi-Up' })}</span>
                    <div className="sp-comp-preset-list">
                      {BUILTIN_COMPOSITION_PRESETS.map((pr) => (
                        <button key={pr.id} type="button" className="sp-btn is-sm" onClick={() => applyPresetToJob(pr)}>{pr.name}</button>
                      ))}
                      {customPresets.map((pr) => (
                        <div key={pr.id} className="sp-comp-custom-preset">
                          <button type="button" className="sp-btn is-sm" onClick={() => applyPresetToJob(pr)}>{pr.name}</button>
                          <button type="button" className="sp-btn is-sm" title="Delete preset" onClick={() => {
                            const next = customPresets.filter((x) => x.id !== pr.id);
                            setCustomPresets(next);
                            saveCustomCompositionPresets(next);
                          }}><Trash2 size={11} /></button>
                        </div>
                      ))}
                    </div>
                    <div className="sp-print-seg is-3">
                      <button type="button" onClick={() => applyMultiUp(2, 2)}>2×2 (4-up)</button>
                      <button type="button" onClick={() => applyMultiUp(3, 2)}>2×3 (6-up)</button>
                      <button type="button" onClick={() => applyMultiUp(4, 4)}>4×4 (16-up)</button>
                    </div>
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      disabled={activePage.placements.length === 0}
                      onClick={() => {
                        const name = window.prompt(tr(language, { ro: 'Nume șablon personal (fără date private):', it: 'Nome modello personale:', en: 'Custom preset name (layout only):' }));
                        if (!name?.trim()) return;
                        const saved = buildCustomPresetFromPage(job, activePage, name);
                        const next = [...customPresets, saved];
                        setCustomPresets(next);
                        saveCustomCompositionPresets(next);
                      }}
                    >
                      <Save size={12} />{tr(language, { ro: 'Salvează pagina ca șablon', it: 'Salva come modello', en: 'Save page as preset' })}
                    </button>
                  </div>
                  <div className="sp-print-sec">
                    <div className="sp-print-sec-row">
                      <span className="sp-print-sec-title">{tr(language, { ro: 'Copii', it: 'Copie', en: 'Copies' })}</span>
                      <div className="sp-print-stepper">
                        <button type="button" disabled={job.copies <= 1} onClick={() => commit({ ...job, copies: Math.max(1, job.copies - 1) })}>−</button>
                        <input type="number" min={1} max={PRINT_MAX_COPIES} value={job.copies} onChange={(e) => commit({ ...job, copies: Number(e.target.value) })} />
                        <button type="button" disabled={job.copies >= PRINT_MAX_COPIES} onClick={() => commit({ ...job, copies: Math.min(PRINT_MAX_COPIES, job.copies + 1) })}>+</button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="sp-print-sec">
                  <span className="sp-print-sec-title">Preflight ({preflight.canDispatch ? 'OK' : 'Blocat'})</span>
                  {preflight.blockers.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className="sp-comp-pf-row is-blocker"
                      onClick={() => {
                        if (b.pageId) setActivePageId(b.pageId);
                        if (b.placementId) { setSelectedIds([b.placementId]); setInspTab('object'); }
                      }}
                    >
                      <AlertCircle size={13} /><span>{b.code}</span>
                    </button>
                  ))}
                  {preflight.warnings.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className="sp-comp-pf-row is-warning"
                      onClick={() => {
                        if (w.pageId) setActivePageId(w.pageId);
                        if (w.placementId) { setSelectedIds([w.placementId]); setInspTab('object'); }
                      }}
                    >
                      <AlertTriangle size={13} /><span>{w.code}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="sp-print-insp-footer">
              <div className="sp-print-summary">
                <strong>{job.pages.length} {tr(language, { ro: job.pages.length === 1 ? 'pagină' : 'pagini', it: 'pagine', en: job.pages.length === 1 ? 'page' : 'pages' })} × {job.copies} = {job.pages.length * job.copies}</strong>
                <small>{sheet.widthMm.toFixed(0)} × {sheet.heightMm.toFixed(0)} mm · Pagina {activePageIndex + 1}/{job.pages.length}</small>
              </div>
              <button type="button" className="sp-btn is-primary sp-print-cta" disabled={!preflight.canDispatch || busy} onClick={() => void handleContinueToPrint()}>
                <Printer size={15} />{tr(language, { ro: 'Continuă la imprimare…', it: 'Continua alla stampa…', en: 'Continue to Print…' })}
              </button>
              <button type="button" className="sp-btn sp-print-cta" disabled={!preflight.canDispatch || busy} onClick={() => void handleExportPdf()}>
                <Download size={14} />{tr(language, { ro: 'Exportă PDF…', it: 'Esporta PDF…', en: 'Export PDF…' })}
              </button>
              <small className="sp-print-cta-sub">{tr(language, { ro: 'Confirmare în dialogul sistemului', it: 'Conferma nella finestra di sistema', en: 'Confirm in the system dialog' })}</small>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
