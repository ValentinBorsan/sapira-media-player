import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FolderOpen,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Magnet,
  Minus,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Printer,
  QrCode,
  Redo2,
  RotateCw,
  Ruler,
  Scan,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Unlock,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { computeScanFitScale } from '../scan/scanViewportMath';
import { SapiraSelect } from '../books/SapiraSelect';
import {
  DESIGN_FONT_OPTIONS,
  DESIGN_FORMAT_PRESETS,
  DESIGN_STARTER_TEMPLATES,
  DESIGN_SWATCHES,
  DESIGN_VECTOR_ICONS,
  alignLayerInArtboard,
  applyBrandKitToArtboard,
  computeA4ImpositionLayout,
  computeDesignSnap,
  createDefaultIconLayer,
  createDefaultQrLayer,
  createDefaultShapeLayer,
  createDefaultTextLayer,
  createDesignProject,
  createImageLayer,
  loadBrandKit,
  loadDesignLibrary,
  makeDesignId,
  parseDesignProject,
  reorderArtboardLayer,
  round2,
  runDesignPreflight,
  saveBrandKit,
  saveDesignLibrary,
  serializeDesignProject,
  type DesignAlignTarget,
  type DesignBrandKit,
  type DesignCategory,
  type DesignIconLayer,
  type DesignIconName,
  type DesignImageLayer,
  type DesignLayer,
  type DesignProject,
  type DesignQrLayer,
  type DesignShapeKind,
  type DesignShapeLayer,
  type DesignSnapGuide,
  type DesignStarterTemplateId,
  type DesignTextLayer,
} from './designModel';
import { buildDesignPdf, buildImposedA4Pdf, renderArtboardToPngBytes } from './designExport';
import { encodeQrMatrix } from './qrMatrix';
import './designStudio.css';

interface DesignStudioProps {
  open: boolean;
  language: SapiraLanguage;
  onSendToPrintStudio?: (payload: { name: string; bytes: Uint8Array }) => void;
}

async function loadBundledFont(): Promise<Uint8Array | null> {
  try {
    if (window.sapira?.readBundledPdfFont) {
      return await window.sapira.readBundledPdfFont('NotoSans-Regular.ttf');
    }
    const resp = await fetch('./fonts/pdf/NotoSans-Regular.ttf');
    if (resp.ok) return new Uint8Array(await resp.arrayBuffer());
  } catch { /* fallback */ }
  return null;
}

async function saveBinaryFile(bytes: Uint8Array, name: string, format: 'pdf' | 'png' | 'json') {
  if (format === 'pdf' && window.sapira?.saveBooksPublishingExport) {
    await window.sapira.saveBooksPublishingExport({ data: bytes, name, format: 'pdf' });
    return;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const mime = format === 'pdf' ? 'application/pdf' : format === 'png' ? 'image/png' : 'application/json';
  const url = URL.createObjectURL(new Blob([copy.buffer], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export function DesignStudio({ open, language, onSendToPrintStudio }: DesignStudioProps) {
  const t = useCallback((ro: string, it: string, en: string) => tr(language, { ro, it, en }), [language]);

  const [projects, setProjects] = useState<DesignProject[]>(() => loadDesignLibrary());
  const [brandKit, setBrandKit] = useState<DesignBrandKit>(() => loadBrandKit());
  const [activeId, setActiveId] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DesignCategory>('all');
  const [starterMode, setStarterMode] = useState<DesignStarterTemplateId>('editorial');
  const [customOpen, setCustomOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState<{
    title: string;
    unit: 'mm' | 'px';
    width: number;
    height: number;
    bleed: number;
    sides: 1 | 2;
  }>({ title: '', unit: 'mm', width: 148, height: 210, bleed: 3, sides: 2 });
  const [activeArtboardIdx, setActiveArtboardIdx] = useState(0);
  const [selectedLayerId, setSelectedLayerId] = useState('');
  const [editingTextId, setEditingTextId] = useState('');
  const [railTab, setRailTab] = useState<'pages' | 'layers' | 'brand'>('pages');
  const [showGuides, setShowGuides] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'none' | 'shapes' | 'export'>('none');
  const [activeSnapGuides, setActiveSnapGuides] = useState<DesignSnapGuide[]>([]);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [collapsed, setCollapsed] = useState({ left: false, right: false });
  const [viewportSize, setViewportSize] = useState({ w: 720, h: 560 });
  const [statusMsg, setStatusMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  const [historyPast, setHistoryPast] = useState<DesignProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<DesignProject[]>([]);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const spdesignInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{
    mode: 'move' | 'resize' | 'rotate';
    handle?: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
    layerId: string;
    startClientX: number;
    startClientY: number;
    centerClientX?: number;
    centerClientY?: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    origRot: number;
    snapshot: DesignProject;
  } | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeId) || null,
    [projects, activeId],
  );
  const safeArtboardIdx = activeProject ? Math.min(activeArtboardIdx, Math.max(0, activeProject.artboards.length - 1)) : 0;
  const activeArtboard = activeProject ? activeProject.artboards[safeArtboardIdx] || null : null;
  const selectedLayer = useMemo(
    () => activeArtboard?.layers.find((l) => l.id === selectedLayerId) || null,
    [activeArtboard, selectedLayerId],
  );

  // Close compact toolbar menus on outside click or Escape
  useEffect(() => {
    if (openMenu === 'none') return;
    const close = () => setOpenMenu('none');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  // Persist project library & Brand Kit locally
  useEffect(() => {
    saveDesignLibrary(projects);
  }, [projects]);

  useEffect(() => {
    saveBrandKit(brandKit);
  }, [brandKit]);

  const preflightFindings = useMemo(
    () => (activeProject ? runDesignPreflight(activeProject) : []),
    [activeProject],
  );

  // Measure canvas stage viewport
  useEffect(() => {
    if (!open || !activeProject) return;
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
  }, [open, activeProject?.id, collapsed.left, collapsed.right]);

  const commitProject = useCallback((next: DesignProject, pushHistory = true) => {
    setProjects((prev) => {
      const current = prev.find((p) => p.id === next.id);
      if (pushHistory && current) {
        setHistoryPast((h) => [...h.slice(-29), current]);
        setHistoryFuture([]);
      }
      return prev.map((p) => (p.id === next.id ? { ...next, updatedAt: Date.now() } : p));
    });
  }, []);

  const updateActiveArtboard = useCallback(
    (updater: (ab: DesignProject['artboards'][number]) => DesignProject['artboards'][number], pushHistory = true) => {
      if (!activeProject || !activeArtboard) return;
      const next: DesignProject = {
        ...activeProject,
        artboards: activeProject.artboards.map((ab, idx) => (idx === safeArtboardIdx ? updater(ab) : ab)),
      };
      commitProject(next, pushHistory);
    },
    [activeProject, activeArtboard, safeArtboardIdx, commitProject],
  );

  const updateSelectedLayer = useCallback(
    (patch: Partial<DesignLayer>, pushHistory = true) => {
      if (!selectedLayerId) return;
      updateActiveArtboard(
        (ab) => ({
          ...ab,
          layers: ab.layers.map((l) => (l.id === selectedLayerId ? ({ ...l, ...patch } as DesignLayer) : l)),
        }),
        pushHistory,
      );
    },
    [selectedLayerId, updateActiveArtboard],
  );

  const handleUndo = useCallback(() => {
    if (!activeProject || historyPast.length === 0) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryPast((h) => h.slice(0, -1));
    setHistoryFuture((f) => [activeProject, ...f.slice(0, 29)]);
    setProjects((list) => list.map((p) => (p.id === prev.id ? prev : p)));
  }, [activeProject, historyPast]);

  const handleRedo = useCallback(() => {
    if (!activeProject || historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((h) => [...h.slice(-29), activeProject]);
    setProjects((list) => list.map((p) => (p.id === next.id ? next : p)));
  }, [activeProject, historyFuture]);

  // Compute physical display scale for canvas
  const totalUnitW = activeProject ? activeProject.width + (showGuides ? activeProject.bleed * 2 : 0) : 210;
  const totalUnitH = activeProject ? activeProject.height + (showGuides ? activeProject.bleed * 2 : 0) : 297;
  const basePxPerUnit = activeProject ? (activeProject.unit === 'mm' ? 3.5 : 0.45) : 3.5;

  const fitMetrics = useMemo(
    () => computeScanFitScale(viewportSize.w, viewportSize.h, totalUnitW * basePxPerUnit, totalUnitH * basePxPerUnit, 0, 36),
    [viewportSize.w, viewportSize.h, totalUnitW, totalUnitH, basePxPerUnit],
  );
  const effectiveZoomPct = zoomMode === 'fit' ? fitMetrics.zoomPct : Math.max(20, Math.min(300, zoomMode));
  const totalDisplayW = zoomMode === 'fit'
    ? fitMetrics.widthPx
    : Math.max(120, Math.round(totalUnitW * basePxPerUnit * (effectiveZoomPct / 100)));
  const pxPerUnit = totalDisplayW / Math.max(1, totalUnitW);
  const totalDisplayH = Math.max(100, Math.round(totalUnitH * pxPerUnit));
  const bleedPx = activeProject && showGuides ? activeProject.bleed * pxPerUnit : 0;
  const trimDisplayW = activeProject ? activeProject.width * pxPerUnit : totalDisplayW;
  const trimDisplayH = activeProject ? activeProject.height * pxPerUnit : totalDisplayH;

  // Pointer drag / 8-handle resize / rotation on canvas (with optional magnetic snap guides)
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || !activeProject) return;
      const dx = (e.clientX - drag.startClientX) / Math.max(0.01, pxPerUnit);
      const dy = (e.clientY - drag.startClientY) / Math.max(0.01, pxPerUnit);
      const minSize = activeProject.unit === 'mm' ? 4 : 24;
      let snapGuidesNext: DesignSnapGuide[] = [];
      updateActiveArtboard(
        (ab) => ({
          ...ab,
          layers: ab.layers.map((l) => {
            if (l.id !== drag.layerId) return l;
            if (drag.mode === 'rotate' && drag.centerClientX !== undefined && drag.centerClientY !== undefined) {
              const angle = (Math.atan2(e.clientY - drag.centerClientY, e.clientX - drag.centerClientX) * 180) / Math.PI + 90;
              const norm = ((Math.round(angle) % 360) + 360) % 360;
              const snappedDeg = e.shiftKey ? Math.round(norm / 15) * 15 : norm;
              return { ...l, rotation: snappedDeg === 360 ? 0 : snappedDeg };
            }
            if (drag.mode === 'move') {
              const rawX = round2(drag.origX + dx);
              const rawY = round2(drag.origY + dy);
              if (snapEnabled) {
                const tol = Math.max(activeProject.unit === 'mm' ? 1.5 : 10, 6 / Math.max(0.01, pxPerUnit));
                const siblings = ab.layers.filter((s) => s.id !== l.id);
                const snapped = computeDesignSnap(rawX, rawY, l.width, l.height, activeProject, siblings, tol);
                snapGuidesNext = snapped.guides;
                return { ...l, x: snapped.x, y: snapped.y };
              }
              return { ...l, x: rawX, y: rawY };
            }
            const h = drag.handle || 'se';
            let nx = drag.origX;
            let ny = drag.origY;
            let nw = drag.origW;
            let nh = drag.origH;
            if (h.includes('e')) nw = Math.max(minSize, drag.origW + dx);
            if (h.includes('s')) nh = Math.max(minSize, drag.origH + dy);
            if (h.includes('w')) {
              const nextW = Math.max(minSize, drag.origW - dx);
              nx = drag.origX + (drag.origW - nextW);
              nw = nextW;
            }
            if (h.includes('n')) {
              const nextH = Math.max(minSize, drag.origH - dy);
              ny = drag.origY + (drag.origH - nextH);
              nh = nextH;
            }
            // Keep aspect ratio on corner drags for images, QR, and vector icons
            const isCorner = h.length === 2;
            const lockRatio = isCorner && (l.kind === 'image' || l.kind === 'qr' || l.kind === 'icon' || e.shiftKey);
            if (lockRatio && drag.origH > 0) {
              const ratio = drag.origW / drag.origH;
              nh = Math.max(minSize, nw / ratio);
              if (h.includes('n')) ny = drag.origY + (drag.origH - nh);
            }
            return { ...l, x: round2(nx), y: round2(ny), width: round2(nw), height: round2(nh) };
          }),
        }),
        false,
      );
      setActiveSnapGuides(snapGuidesNext);
    };
    const onUp = () => {
      const drag = dragRef.current;
      if (!drag) return;
      setHistoryPast((h) => [...h.slice(-29), drag.snapshot]);
      setHistoryFuture([]);
      setActiveSnapGuides([]);
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [activeProject, pxPerUnit, snapEnabled, updateActiveArtboard]);

  // Keyboard shortcuts (nudge, delete, undo/redo, escape)
  useEffect(() => {
    if (!open || !activeProject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isEditing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target as HTMLElement | null)?.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isEditing) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (isEditing) return;
      if (e.key === 'Escape') {
        setSelectedLayerId('');
        return;
      }
      if (!selectedLayer || selectedLayer.locked) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        updateActiveArtboard((ab) => ({ ...ab, layers: ab.layers.filter((l) => l.id !== selectedLayer.id) }));
        setSelectedLayerId('');
        return;
      }
      const step = (activeProject.unit === 'mm' ? 1 : 8) * (e.shiftKey ? 5 : 1);
      if (e.key === 'ArrowLeft') { e.preventDefault(); updateSelectedLayer({ x: round2(selectedLayer.x - step) }); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); updateSelectedLayer({ x: round2(selectedLayer.x + step) }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); updateSelectedLayer({ y: round2(selectedLayer.y - step) }); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); updateSelectedLayer({ y: round2(selectedLayer.y + step) }); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, activeProject, selectedLayer, handleUndo, handleRedo, updateActiveArtboard, updateSelectedLayer]);

  const handleCreateProject = (presetId: string) => {
    const preset = DESIGN_FORMAT_PRESETS.find((p) => p.id === presetId) || DESIGN_FORMAT_PRESETS[0];
    const proj = createDesignProject(preset.id, tr(language, preset.name), starterMode);
    setProjects((prev) => [proj, ...prev]);
    setActiveId(proj.id);
    setActiveArtboardIdx(0);
    setSelectedLayerId('');
    setHistoryPast([]);
    setHistoryFuture([]);
    setZoomMode('fit');
    setStatusMsg('');
  };

  const handleCreateCustomProject = () => {
    const w = Math.max(customDraft.unit === 'mm' ? 20 : 120, Math.min(customDraft.unit === 'mm' ? 2000 : 8000, Number(customDraft.width) || 148));
    const h = Math.max(customDraft.unit === 'mm' ? 20 : 120, Math.min(customDraft.unit === 'mm' ? 2000 : 8000, Number(customDraft.height) || 210));
    const bleed = customDraft.unit === 'mm' ? Math.max(0, Math.min(15, Number(customDraft.bleed) || 0)) : 0;
    const base = createDesignProject('flyer-a5', customDraft.title.trim() || `${w} × ${h} ${customDraft.unit}`, 'blank');
    const customProj: DesignProject = {
      ...base,
      presetId: 'custom',
      category: customDraft.unit === 'px' ? 'digital' : 'flyer',
      unit: customDraft.unit,
      width: w,
      height: h,
      bleed,
      safeMargin: customDraft.unit === 'mm' ? Math.max(4, Math.round(Math.min(w, h) * 0.06)) : Math.max(24, Math.round(Math.min(w, h) * 0.05)),
      dpi: customDraft.unit === 'mm' ? 300 : 72,
      cropMarks: customDraft.unit === 'mm' && bleed > 0,
      artboards: customDraft.sides === 2
        ? [
            { id: makeDesignId('ab'), name: 'Față', background: '#FFFFFF', layers: [] },
            { id: makeDesignId('ab'), name: 'Verso', background: '#FFFFFF', layers: [] },
          ]
        : [{ id: makeDesignId('ab'), name: 'Pagina 1', background: '#FFFFFF', layers: [] }],
    };
    setProjects((prev) => [customProj, ...prev]);
    setActiveId(customProj.id);
    setActiveArtboardIdx(0);
    setSelectedLayerId('');
    setCustomOpen(false);
    setHistoryPast([]);
    setHistoryFuture([]);
    setZoomMode('fit');
    setStatusMsg('');
  };

  const handleAddText = () => {
    if (!activeProject) return;
    const layer = createDefaultTextLayer(activeProject);
    updateActiveArtboard((ab) => ({ ...ab, layers: [...ab.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const handleAddShape = (shape: DesignShapeKind) => {
    if (!activeProject) return;
    const layer = createDefaultShapeLayer(activeProject, shape);
    updateActiveArtboard((ab) => ({ ...ab, layers: [...ab.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const handleAddQr = () => {
    if (!activeProject) return;
    const layer = createDefaultQrLayer(activeProject, brandKit.website ? `https://${brandKit.website.replace(/^https?:\/\//, '')}` : 'https://sapira.ro');
    updateActiveArtboard((ab) => ({ ...ab, layers: [...ab.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const handleAddIcon = (iconName: DesignIconName) => {
    if (!activeProject) return;
    const layer = createDefaultIconLayer(activeProject, iconName, brandKit.secondaryColor || '#166851');
    updateActiveArtboard((ab) => ({ ...ab, layers: [...ab.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const handleUploadBrandLogo = async (file: File) => {
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read-failed'));
      reader.readAsDataURL(file);
    });
    setBrandKit((k) => ({ ...k, logoDataUrl: dataUrl }));
  };

  const handleInsertBrandLogo = async () => {
    if (!activeProject || !brandKit.logoDataUrl) return;
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth || 400, h: img.naturalHeight || 400 });
      img.onerror = () => resolve({ w: 400, h: 400 });
      img.src = brandKit.logoDataUrl;
    });
    const layer = createImageLayer(activeProject, brandKit.logoDataUrl, `${brandKit.brandName || 'Logo'}.png`, dims.w, dims.h);
    layer.fit = 'contain';
    updateActiveArtboard((ab) => ({ ...ab, layers: [...ab.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const handleSendToPrint = async () => {
    if (!activeProject || !onSendToPrintStudio || exporting) return;
    setExporting(true);
    setStatusMsg('');
    try {
      const fontBytes = await loadBundledFont();
      const safeName = activeProject.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 64) || 'Sapira-Design';
      if (a4Imposition) {
        const res = await buildImposedA4Pdf(activeProject, fontBytes);
        onSendToPrintStudio({ name: `${safeName}-A4-${res.totalPerSheet}x.pdf`, bytes: res.bytes });
      } else {
        const pdfBytes = await buildDesignPdf(activeProject, fontBytes);
        onSendToPrintStudio({ name: `${safeName}-print.pdf`, bytes: pdfBytes });
      }
    } catch {
      setStatusMsg(t('Pregătirea pentru Print Studio a eșuat.', 'Preparazione per Print Studio fallita.', 'Failed to prepare PDF for Print Studio.'));
    } finally {
      setExporting(false);
    }
  };

  const a4Imposition = useMemo(
    () => (activeProject ? computeA4ImpositionLayout(activeProject) : null),
    [activeProject],
  );

  const handleExportImposedA4 = async () => {
    if (!activeProject || !a4Imposition || exporting) return;
    setExporting(true);
    setStatusMsg('');
    try {
      const fontBytes = await loadBundledFont();
      const res = await buildImposedA4Pdf(activeProject, fontBytes);
      const safeName = activeProject.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 64) || 'Sapira-Design';
      await saveBinaryFile(res.bytes, `${safeName}-A4-${res.totalPerSheet}x.pdf`, 'pdf');
      setStatusMsg(t(
        `Coală A4 (${res.cols}×${res.rows} = ${res.totalPerSheet} buc./coală) exportată cu semne de tăiere.`,
        `Foglio A4 (${res.cols}×${res.rows} = ${res.totalPerSheet}/foglio) esportato con segni di taglio.`,
        `A4 sheet (${res.cols}×${res.rows} = ${res.totalPerSheet} up) exported with crop marks.`,
      ));
    } catch {
      setStatusMsg(t('Exportul colii A4 a eșuat.', 'Esportazione foglio A4 fallita.', 'A4 sheet export failed.'));
    } finally {
      setExporting(false);
    }
  };

  const handleImportImageFile = async (file: File) => {
    if (!activeProject) return;
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read-failed'));
      reader.readAsDataURL(file);
    });
    const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 600 });
      img.onerror = () => reject(new Error('decode-failed'));
      img.src = dataUrl;
    });
    const layer = createImageLayer(activeProject, dataUrl, file.name, dims.w, dims.h);
    updateActiveArtboard((ab) => ({ ...ab, layers: [...ab.layers, layer] }));
    setSelectedLayerId(layer.id);
  };

  const handleExportPdf = async () => {
    if (!activeProject || exporting) return;
    setExporting(true);
    setStatusMsg('');
    try {
      const fontBytes = await loadBundledFont();
      const pdfBytes = await buildDesignPdf(activeProject, fontBytes);
      const safeName = activeProject.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 64) || 'Sapira-Design';
      await saveBinaryFile(pdfBytes, `${safeName}-print.pdf`, 'pdf');
      setStatusMsg(t('PDF gata de tipar exportat.', 'PDF pronto per la stampa esportato.', 'Print-ready PDF exported.'));
    } catch {
      setStatusMsg(t('Exportul PDF a eșuat.', 'Esportazione PDF fallita.', 'PDF export failed.'));
    } finally {
      setExporting(false);
    }
  };

  const handleExportPng = async () => {
    if (!activeProject || !activeArtboard || exporting) return;
    setExporting(true);
    setStatusMsg('');
    try {
      const pngBytes = await renderArtboardToPngBytes(activeProject, activeArtboard);
      const safeName = activeProject.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 64) || 'Sapira-Design';
      await saveBinaryFile(pngBytes, `${safeName}-${activeArtboard.name}.png`, 'png');
      setStatusMsg(t('PNG 300 DPI exportat.', 'PNG 300 DPI esportato.', '300 DPI PNG exported.'));
    } catch {
      setStatusMsg(t('Exportul PNG a eșuat.', 'Esportazione PNG fallita.', 'PNG export failed.'));
    } finally {
      setExporting(false);
    }
  };

  const handleExportSpdesign = async () => {
    if (!activeProject) return;
    const bytes = new TextEncoder().encode(serializeDesignProject(activeProject));
    const safeName = activeProject.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 64) || 'Sapira-Design';
    await saveBinaryFile(bytes, `${safeName}.spdesign`, 'json');
    setStatusMsg(t('Proiect .spdesign salvat.', 'Progetto .spdesign salvato.', '.spdesign project saved.'));
  };

  const handleImportSpdesign = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseDesignProject(text);
      const imported: DesignProject = { ...parsed, id: makeDesignId('proj'), updatedAt: Date.now() };
      setProjects((prev) => [imported, ...prev]);
      setActiveId(imported.id);
      setActiveArtboardIdx(0);
      setSelectedLayerId('');
      setStatusMsg(t('Proiect .spdesign importat.', 'Progetto .spdesign importato.', '.spdesign project imported.'));
    } catch {
      setStatusMsg(t('Fișier .spdesign invalid.', 'File .spdesign non valido.', 'Invalid .spdesign file.'));
    }
  };

  if (!open) return null;

  const categories: Array<{ id: 'all' | DesignCategory; label: string }> = [
    { id: 'all', label: t('Toate formatele', 'Tutti i formati', 'All formats') },
    { id: 'business-card', label: t('Cărți de vizită', 'Biglietti da visita', 'Business cards') },
    { id: 'flyer', label: t('Flyere', 'Volantini', 'Flyers') },
    { id: 'poster', label: t('Afișe', 'Poster', 'Posters') },
    { id: 'card', label: t('Carduri & Vouchere', 'Card & Voucher', 'Cards & Vouchers') },
    { id: 'digital', label: t('Social & Web', 'Social & Web', 'Social & Web') },
  ];

  const filteredPresets = categoryFilter === 'all'
    ? DESIGN_FORMAT_PRESETS
    : DESIGN_FORMAT_PRESETS.filter((p) => p.category === categoryFilter);

  // LIBRARY VIEW
  if (!activeProject || !activeArtboard) {
    return (
      <section className="sp-dsn-studio" aria-label="Design Studio">
        <input
          ref={spdesignInputRef}
          type="file"
          accept=".spdesign,.json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void handleImportSpdesign(f);
          }}
        />
        <header className="sp-dsn-lib-head">
          <div>
            <h2>Design Studio</h2>
            <p>{t(
              'Creează flyere, afișe, cărți de vizită, vouchere și materiale promoționale gata de tipar (300 DPI + bleed + semne de tăiere).',
              'Crea volantini, poster, biglietti da visita, voucher e materiali promozionali pronti per la stampa (300 DPI + abbondanza).',
              'Create print-ready flyers, posters, business cards, vouchers, and promo graphics (300 DPI + bleed + crop marks).',
            )}</p>
          </div>
          <div className="sp-dsn-lib-actions">
            <button
              type="button"
              className={`sp-btn is-sm${customOpen ? ' is-selected' : ''}`}
              onClick={() => setCustomOpen((o) => !o)}
            >
              <Plus size={14} /> {t('Format personalizat', 'Formato personalizzato', 'Custom size')}
            </button>
            <button type="button" className="sp-btn is-sm" onClick={() => spdesignInputRef.current?.click()}>
              <FolderOpen size={14} /> {t('Importă .spdesign', 'Importa .spdesign', 'Import .spdesign')}
            </button>
          </div>
        </header>

        <div className="sp-dsn-lib-scroll">
          {customOpen && (
            <div className="sp-dsn-custom-panel">
              <div className="sp-dsn-custom-grid">
                <label className="sp-dsn-field">
                  <span>{t('Nume proiect', 'Nome progetto', 'Project name')}</span>
                  <input
                    className="sp-dsn-input"
                    placeholder={t('ex. Pliant ofertă', 'es. Piegehevole', 'e.g. Promo handout')}
                    value={customDraft.title}
                    onChange={(e) => setCustomDraft((d) => ({ ...d, title: e.target.value }))}
                  />
                </label>
                <label className="sp-dsn-field">
                  <span>{t('Unitate', 'Unità', 'Unit')}</span>
                  <div className="sp-dsn-seg">
                    <button type="button" className={customDraft.unit === 'mm' ? 'is-active' : ''} onClick={() => setCustomDraft((d) => ({ ...d, unit: 'mm', width: 148, height: 210, bleed: 3 }))}>mm (Print)</button>
                    <button type="button" className={customDraft.unit === 'px' ? 'is-active' : ''} onClick={() => setCustomDraft((d) => ({ ...d, unit: 'px', width: 1080, height: 1080, bleed: 0 }))}>px (Digital)</button>
                  </div>
                </label>
                <label className="sp-dsn-field">
                  <span>W ({customDraft.unit})</span>
                  <input className="sp-dsn-input" type="number" min={10} value={customDraft.width} onChange={(e) => setCustomDraft((d) => ({ ...d, width: Number(e.target.value) || 0 }))} />
                </label>
                <label className="sp-dsn-field">
                  <span>H ({customDraft.unit})</span>
                  <input className="sp-dsn-input" type="number" min={10} value={customDraft.height} onChange={(e) => setCustomDraft((d) => ({ ...d, height: Number(e.target.value) || 0 }))} />
                </label>
                {customDraft.unit === 'mm' && (
                  <label className="sp-dsn-field">
                    <span>Bleed (mm)</span>
                    <input className="sp-dsn-input" type="number" min={0} max={15} value={customDraft.bleed} onChange={(e) => setCustomDraft((d) => ({ ...d, bleed: Number(e.target.value) || 0 }))} />
                  </label>
                )}
                <label className="sp-dsn-field">
                  <span>{t('Fețe / pagini', 'Lati / pagine', 'Sides')}</span>
                  <div className="sp-dsn-seg">
                    <button type="button" className={customDraft.sides === 1 ? 'is-active' : ''} onClick={() => setCustomDraft((d) => ({ ...d, sides: 1 }))}>1</button>
                    <button type="button" className={customDraft.sides === 2 ? 'is-active' : ''} onClick={() => setCustomDraft((d) => ({ ...d, sides: 2 }))}>{t('Față/Verso', 'Fronte/Retro', 'Front/Back')}</button>
                  </div>
                </label>
              </div>
              <div className="sp-dsn-custom-foot">
                <button type="button" className="sp-btn is-sm" onClick={() => setCustomOpen(false)}>{t('Anulează', 'Annulla', 'Cancel')}</button>
                <button type="button" className="sp-btn is-sm is-primary" onClick={handleCreateCustomProject}>
                  <Plus size={14} /> {t('Creează formatul', 'Crea formato', 'Create format')}
                </button>
              </div>
            </div>
          )}

          <div className="sp-dsn-lib-controls">
            <div className="sp-dsn-cat-bar" role="tablist">
              {categories.map((c) => {
                const count = c.id === 'all'
                  ? DESIGN_FORMAT_PRESETS.length
                  : DESIGN_FORMAT_PRESETS.filter((p) => p.category === c.id).length;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={categoryFilter === c.id}
                    className={`sp-dsn-cat-pill${categoryFilter === c.id ? ' is-active' : ''}`}
                    onClick={() => setCategoryFilter(c.id)}
                  >
                    {c.label} <span className="sp-dsn-cat-cnt">{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="sp-dsn-template-bar">
              <span className="sp-dsn-template-lbl">{t('Stil:', 'Stile:', 'Style:')}</span>
              <div className="sp-dsn-cat-bar" role="radiogroup" aria-label={t('Șablon starter', 'Modello starter', 'Starter template')}>
                {DESIGN_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    role="radio"
                    aria-checked={starterMode === tpl.id}
                    className={`sp-dsn-tpl-pill${starterMode === tpl.id ? ' is-active' : ''}`}
                    onClick={() => setStarterMode(tpl.id)}
                  >
                    <span className="sp-dsn-tpl-dot" style={{ background: tpl.accent }} />
                    {tr(language, tpl.label)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="sp-dsn-preset-grid">
            {filteredPresets.map((preset) => {
              const aspect = preset.width / Math.max(1, preset.height);
              const maxW = 112;
              const maxH = 82;
              const boxW = aspect >= maxW / maxH ? maxW : Math.max(36, Math.round(maxH * aspect));
              const boxH = aspect >= maxW / maxH ? Math.max(34, Math.round(maxW / aspect)) : maxH;
              const isCard = preset.category === 'business-card';
              const isPrint = preset.unit === 'mm';
              return (
                <button
                  key={preset.id}
                  type="button"
                  className="sp-dsn-preset-card"
                  onClick={() => handleCreateProject(preset.id)}
                >
                  <span className="sp-dsn-preset-stage">
                    <span
                      className={`sp-dsn-preset-stack${preset.defaultSides === 2 ? ' has-back' : ''}`}
                      style={{ width: `${boxW}px`, height: `${boxH}px` }}
                    >
                      {preset.defaultSides === 2 && (
                        <span className={`sp-dsn-preset-back is-${starterMode}`} aria-hidden="true" />
                      )}
                      <span className={`sp-dsn-preset-sheet is-${starterMode}${isCard ? ' is-card' : ''}`}>
                        {starterMode === 'editorial' && (
                          isCard ? (
                            <>
                              <span className="sp-dsn-mk-stripe" style={{ background: '#166851' }} />
                              <span className="sp-dsn-mk-lines" style={{ left: '22%', top: '22%' }}>
                                <i style={{ width: '62%', height: '3px', background: '#141C2B' }} />
                                <i style={{ width: '42%', height: '2px', background: '#166851' }} />
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="sp-dsn-mk-band" style={{ background: preset.category === 'poster' ? '#141C2B' : '#8A384E', height: '36%' }} />
                              <span className="sp-dsn-mk-gold" />
                              <span className="sp-dsn-mk-lines" style={{ left: '12%', top: '48%' }}>
                                <i style={{ width: '68%', height: '3px', background: '#141C2B' }} />
                                <i style={{ width: '46%', height: '2px', background: '#7A8086' }} />
                              </span>
                            </>
                          )
                        )}
                        {starterMode === 'event' && (
                          <>
                            <span className="sp-dsn-mk-circle" />
                            <span className="sp-dsn-mk-pill" style={{ background: '#C89D5C' }} />
                            <span className="sp-dsn-mk-lines" style={{ left: '12%', top: '42%' }}>
                              <i style={{ width: '70%', height: '4px', background: '#FAF8F2' }} />
                              <i style={{ width: '50%', height: '3px', background: '#C89D5C' }} />
                            </span>
                          </>
                        )}
                        {starterMode === 'promo' && (
                          <>
                            <span className="sp-dsn-mk-band" style={{ background: '#B84A39', height: '46%' }} />
                            <span className="sp-dsn-mk-cta" />
                          </>
                        )}
                        {starterMode === 'business' && (
                          <>
                            <span className="sp-dsn-mk-band" style={{ background: '#1B365D', height: '34%' }} />
                            <span className="sp-dsn-mk-qr" />
                            <span className="sp-dsn-mk-lines" style={{ left: '10%', top: '46%' }}>
                              <i style={{ width: '44%', height: '3px', background: '#1B365D' }} />
                              <i style={{ width: '36%', height: '2px', background: '#7A8086' }} />
                            </span>
                          </>
                        )}
                        {starterMode === 'wellness' && (
                          <>
                            <span className="sp-dsn-mk-frame" />
                            <span className="sp-dsn-mk-lines is-center" style={{ top: '34%' }}>
                              <i style={{ width: '52%', height: '3px', background: '#2B3A2E' }} />
                              <i style={{ width: '34%', height: '2px', background: '#6B8068' }} />
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                  </span>

                  <div className="sp-dsn-preset-info">
                    <div className="sp-dsn-preset-head-row">
                      <strong>{tr(language, preset.name)}</strong>
                      <span className={`sp-dsn-fmt-badge${isPrint ? '' : ' is-digital'}`}>
                        {preset.defaultSides === 2
                          ? t('Față/Verso', 'Fronte/Retro', '2 sides')
                          : isPrint ? '300 DPI' : 'Digital'}
                      </span>
                    </div>
                    <small className="sp-dsn-preset-dims">
                      {preset.width} × {preset.height} {preset.unit}
                      {preset.bleed > 0 ? ` · +${preset.bleed} mm bleed` : ''}
                    </small>
                  </div>
                </button>
              );
            })}
          </div>

          {projects.length > 0 && (
            <div className="sp-dsn-recent-sec">
              <h3>{t('Proiectele tale locale', 'I tuoi progetti locali', 'Your local projects')} ({projects.length})</h3>
              <div className="sp-dsn-project-grid">
                {projects.map((p) => {
                  const firstBg = p.artboards[0]?.background || '#FFFFFF';
                  const accentLayer = p.artboards[0]?.layers.find((l) => l.kind === 'shape' && l.fill !== 'transparent');
                  return (
                    <div key={p.id} className="sp-dsn-project-card" onClick={() => { setActiveId(p.id); setActiveArtboardIdx(0); setSelectedLayerId(''); setHistoryPast([]); setHistoryFuture([]); }}>
                      <span className="sp-dsn-project-thumb" style={{ background: firstBg }}>
                        {accentLayer && accentLayer.kind === 'shape' && (
                          <span style={{ display: 'block', width: '100%', height: '38%', background: accentLayer.fill }} />
                        )}
                      </span>
                      <div className="sp-dsn-project-meta">
                        <strong>{p.title}</strong>
                        <small>{p.width} × {p.height} {p.unit} · {p.artboards.length} {p.artboards.length === 1 ? t('pagină', 'pagina', 'page') : t('pagini', 'pagine', 'pages')}</small>
                      </div>
                      <div className="sp-dsn-project-acts" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="sp-btn is-sm"
                          title={t('Duplică', 'Duplica', 'Duplicate')}
                          onClick={() => {
                            const clone: DesignProject = { ...JSON.parse(JSON.stringify(p)), id: makeDesignId('proj'), title: `${p.title} (copie)`, updatedAt: Date.now() };
                            setProjects((list) => [clone, ...list]);
                          }}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          className="sp-btn is-sm"
                          title={t('Șterge', 'Elimina', 'Delete')}
                          onClick={() => {
                            if (window.confirm(t(`Ștergi proiectul „${p.title}”?`, `Eliminare "${p.title}"?`, `Delete "${p.title}"?`))) {
                              setProjects((list) => list.filter((item) => item.id !== p.id));
                            }
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  // EDITOR VIEW
  const unitLbl = activeProject.unit;

  return (
    <section
      className={`sp-dsn-studio${collapsed.left ? ' is-left-collapsed' : ''}${collapsed.right ? ' is-right-collapsed' : ''}`}
      aria-label="Design Studio Editor"
    >
      <input
        ref={imgInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportImageFile(f);
        }}
      />
      <input
        ref={logoInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.svg,image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleUploadBrandLogo(f);
        }}
      />

      {/* Compact Single-Row Signature Editorial Toolbar */}
      <header className="sp-dsn-toolbar">
        <div className="sp-dsn-tb-group">
          <button type="button" className="sp-dsn-tb-btn" title={t('Înapoi la Bibliotecă', 'Torna alla Libreria', 'Back to Library')} onClick={() => { setActiveId(''); setSelectedLayerId(''); }}>
            <ArrowLeft size={14} /> {t('Bibliotecă', 'Libreria', 'Library')}
          </button>
          <span className="sp-dsn-sep" aria-hidden="true" />
          <input
            className="sp-dsn-title-input"
            value={activeProject.title}
            aria-label={t('Titlu proiect', 'Titolo progetto', 'Project title')}
            onChange={(e) => commitProject({ ...activeProject, title: e.target.value }, false)}
          />
          <span className="sp-dsn-pill">
            {activeProject.width}×{activeProject.height} {unitLbl}
          </span>
        </div>

        <div className="sp-dsn-tb-group">
          <button type="button" className="sp-dsn-tb-btn" onClick={handleAddText}><Type size={14} /> {t('Text', 'Testo', 'Text')}</button>

          <div className="sp-dsn-menu-wrap" onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={`sp-dsn-tb-btn${openMenu === 'shapes' ? ' is-active' : ''}`}
              aria-expanded={openMenu === 'shapes'}
              onClick={() => setOpenMenu((m) => (m === 'shapes' ? 'none' : 'shapes'))}
            >
              <Square size={14} /> {t('Forme', 'Forme', 'Shapes')} <ChevronDown size={12} />
            </button>
            {openMenu === 'shapes' && (
              <div className="sp-dsn-popover" role="menu">
                <button type="button" role="menuitem" onClick={() => { handleAddShape('rounded'); setOpenMenu('none'); }}>
                  <Square size={14} /> {t('Dreptunghi', 'Rettangolo', 'Rectangle')}
                </button>
                <button type="button" role="menuitem" onClick={() => { handleAddShape('circle'); setOpenMenu('none'); }}>
                  <Circle size={14} /> {t('Cerc', 'Cerchio', 'Circle')}
                </button>
                <button type="button" role="menuitem" onClick={() => { handleAddShape('pill'); setOpenMenu('none'); }}>
                  <Sparkles size={14} /> {t('Etichetă / Buton', 'Badge / Pill', 'Pill / Badge')}
                </button>
                <button type="button" role="menuitem" onClick={() => { handleAddShape('line'); setOpenMenu('none'); }}>
                  <Minus size={14} /> {t('Linie', 'Linea', 'Line')}
                </button>
              </div>
            )}
          </div>

          <button type="button" className="sp-dsn-tb-btn" onClick={() => imgInputRef.current?.click()}><ImageIcon size={14} /> {t('Imagine', 'Immagine', 'Image')}</button>
          <button type="button" className="sp-dsn-tb-btn" onClick={handleAddQr}><QrCode size={14} /> QR</button>
        </div>

        <div className="sp-dsn-tb-group">
          <button type="button" className="sp-dsn-tb-btn is-icon" disabled={historyPast.length === 0} title="Undo" onClick={handleUndo}><Undo2 size={14} /></button>
          <button type="button" className="sp-dsn-tb-btn is-icon" disabled={historyFuture.length === 0} title="Redo" onClick={handleRedo}><Redo2 size={14} /></button>
          <span className="sp-dsn-sep" aria-hidden="true" />
          {onSendToPrintStudio && (
            <button
              type="button"
              className="sp-dsn-tb-btn"
              disabled={exporting}
              title={t('Trimite direct în Print Studio', 'Invia a Print Studio', 'Send directly to Print Studio')}
              onClick={() => void handleSendToPrint()}
            >
              <Printer size={14} /> {t('Imprimă', 'Stampa', 'Print')}
            </button>
          )}
          <div className="sp-dsn-menu-wrap" onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="sp-btn is-sm is-primary"
              disabled={exporting}
              aria-expanded={openMenu === 'export'}
              onClick={() => setOpenMenu((m) => (m === 'export' ? 'none' : 'export'))}
            >
              <Download size={14} /> Export <ChevronDown size={12} />
            </button>
            {openMenu === 'export' && (
              <div className="sp-dsn-popover is-right" role="menu">
                <button type="button" role="menuitem" onClick={() => { setOpenMenu('none'); void handleExportPdf(); }}>
                  <FileDown size={14} /> {t('PDF Print (bleed + crop marks)', 'PDF Stampa (abbondanza)', 'Print PDF (bleed + marks)')}
                </button>
                {a4Imposition && (
                  <button type="button" role="menuitem" onClick={() => { setOpenMenu('none'); void handleExportImposedA4(); }}>
                    <Grid2x2 size={14} /> {t(`Coală A4 (${a4Imposition.totalPerSheet}× pe pagină)`, `Foglio A4 (${a4Imposition.totalPerSheet}×)`, `A4 Sheet (${a4Imposition.totalPerSheet}× up)`)}
                  </button>
                )}
                <button type="button" role="menuitem" onClick={() => { setOpenMenu('none'); void handleExportPng(); }}>
                  <ImageIcon size={14} /> {t('PNG 300 DPI (pagina curentă)', 'PNG 300 DPI (pagina attuale)', 'PNG 300 DPI (current page)')}
                </button>
                <div className="sp-dsn-pop-sep" />
                <button type="button" role="menuitem" onClick={() => { setOpenMenu('none'); void handleExportSpdesign(); }}>
                  <Download size={14} /> {t('Salvează proiect (.spdesign)', 'Salva progetto (.spdesign)', 'Save project (.spdesign)')}
                </button>
              </div>
            )}
          </div>
          <span className="sp-dsn-sep" aria-hidden="true" />
          <button type="button" className="sp-dsn-tb-btn is-icon" title={t('Panou stânga', 'Pannello sinistro', 'Left panel')} onClick={() => setCollapsed((c) => ({ ...c, left: !c.left }))}>
            {collapsed.left ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
          </button>
          <button type="button" className="sp-dsn-tb-btn is-icon" title={t('Panou dreapta', 'Pannello destro', 'Right panel')} onClick={() => setCollapsed((c) => ({ ...c, right: !c.right }))}>
            {collapsed.right ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
          </button>
        </div>
      </header>

      {statusMsg && <div className="sp-dsn-banner" role="status">{statusMsg}</div>}

      <div className="sp-dsn-workspace">
        {/* Left Rail: Pages, Layers & Brand Kit */}
        {!collapsed.left && (
          <aside className="sp-dsn-rail">
            <div className="sp-dsn-rail-tabs is-3" role="tablist">
              <button type="button" role="tab" aria-selected={railTab === 'pages'} className={railTab === 'pages' ? 'is-active' : ''} onClick={() => setRailTab('pages')}>
                <LayoutGrid size={12} /> {t('Pagini', 'Pagine', 'Pages')}
              </button>
              <button type="button" role="tab" aria-selected={railTab === 'layers'} className={railTab === 'layers' ? 'is-active' : ''} onClick={() => setRailTab('layers')}>
                <Layers size={12} /> {t('Straturi', 'Livelli', 'Layers')}
              </button>
              <button type="button" role="tab" aria-selected={railTab === 'brand'} className={railTab === 'brand' ? 'is-active' : ''} onClick={() => setRailTab('brand')}>
                <Palette size={12} /> Brand
              </button>
            </div>

            {railTab === 'brand' ? (
              <div className="sp-dsn-rail-list">
                <span className="sp-dsn-sec-title">{t('Kit de Brand local', 'Brand Kit locale', 'Local Brand Kit')}</span>
                <label className="sp-dsn-field">
                  <span>{t('Nume brand', 'Nome brand', 'Brand name')}</span>
                  <input className="sp-dsn-input" value={brandKit.brandName} onChange={(e) => setBrandKit((k) => ({ ...k, brandName: e.target.value }))} />
                </label>
                <div className="sp-dsn-brand-colors">
                  {([
                    ['primaryColor', t('Primară', 'Primario', 'Primary')],
                    ['secondaryColor', t('Secundară', 'Secondario', 'Secondary')],
                    ['accentColor', t('Accent', 'Accento', 'Accent')],
                  ] as const).map(([field, lbl]) => (
                    <label key={field} className="sp-dsn-brand-swatch">
                      <input type="color" value={brandKit[field]} onChange={(e) => setBrandKit((k) => ({ ...k, [field]: e.target.value }))} />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="sp-btn is-sm is-primary"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => updateActiveArtboard((ab) => applyBrandKitToArtboard(ab, brandKit))}
                >
                  <Sparkles size={13} /> {t('Aplică brand pe pagină', 'Applica brand', 'Apply brand to page')}
                </button>

                <div className="sp-dsn-brand-logo-box">
                  {brandKit.logoDataUrl ? (
                    <>
                      <img src={brandKit.logoDataUrl} alt="Logo" />
                      <div className="sp-dsn-two-col">
                        <button type="button" className="sp-btn is-sm" onClick={() => void handleInsertBrandLogo()}>{t('Inserează', 'Inserisci', 'Insert')}</button>
                        <button type="button" className="sp-btn is-sm" onClick={() => logoInputRef.current?.click()}>{t('Schimbă', 'Cambia', 'Replace')}</button>
                      </div>
                    </>
                  ) : (
                    <button type="button" className="sp-btn is-sm" style={{ width: '100%', justifyContent: 'center' }} onClick={() => logoInputRef.current?.click()}>
                      <Plus size={13} /> {t('Încarcă logo', 'Carica logo', 'Upload logo')}
                    </button>
                  )}
                </div>

                <span className="sp-dsn-sec-title" style={{ marginTop: 6 }}>{t('Iconițe vectoriale', 'Icone vettoriali', 'Vector icons')}</span>
                <div className="sp-dsn-icon-grid">
                  {(Object.keys(DESIGN_VECTOR_ICONS) as DesignIconName[]).map((name) => (
                    <button
                      key={name}
                      type="button"
                      className="sp-dsn-icon-btn"
                      title={tr(language, DESIGN_VECTOR_ICONS[name].label)}
                      onClick={() => handleAddIcon(name)}
                    >
                      <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
                        <path d={DESIGN_VECTOR_ICONS[name].path} fill="currentColor" />
                      </svg>
                    </button>
                  ))}
                </div>
              </div>
            ) : railTab === 'pages' ? (
              <div className="sp-dsn-rail-list">
                {activeProject.artboards.map((ab, idx) => (
                  <div
                    key={ab.id}
                    className={`sp-dsn-page-item${idx === safeArtboardIdx ? ' is-active' : ''}`}
                    onClick={() => { setActiveArtboardIdx(idx); setSelectedLayerId(''); }}
                  >
                    <span className="sp-dsn-page-swatch" style={{ background: ab.background }} />
                    <div className="sp-dsn-page-meta">
                      <strong>{ab.name}</strong>
                      <small>{ab.layers.length} {t('straturi', 'livelli', 'layers')}</small>
                    </div>
                    <div className="sp-dsn-row-acts" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        title={t('Duplică pagina', 'Duplica pagina', 'Duplicate page')}
                        onClick={() => {
                          const clone = {
                            ...JSON.parse(JSON.stringify(ab)),
                            id: makeDesignId('ab'),
                            name: `${ab.name} (${activeProject.artboards.length + 1})`,
                          };
                          commitProject({ ...activeProject, artboards: [...activeProject.artboards, clone] });
                          setActiveArtboardIdx(activeProject.artboards.length);
                        }}
                      >
                        <Copy size={12} />
                      </button>
                      {activeProject.artboards.length > 1 && (
                        <button
                          type="button"
                          title={t('Șterge pagina', 'Elimina pagina', 'Delete page')}
                          onClick={() => {
                            commitProject({ ...activeProject, artboards: activeProject.artboards.filter((_, i) => i !== idx) });
                            setActiveArtboardIdx(Math.max(0, idx - 1));
                            setSelectedLayerId('');
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  className="sp-btn is-sm sp-dsn-add-page"
                  onClick={() => {
                    const nextIdx = activeProject.artboards.length + 1;
                    const newAb = { id: makeDesignId('ab'), name: nextIdx === 2 ? 'Verso' : `Pagina ${nextIdx}`, background: '#FFFFFF', layers: [] };
                    commitProject({ ...activeProject, artboards: [...activeProject.artboards, newAb] });
                    setActiveArtboardIdx(activeProject.artboards.length);
                    setSelectedLayerId('');
                  }}
                >
                  <Plus size={13} /> {t('Adaugă pagină / față', 'Aggiungi pagina', 'Add page / side')}
                </button>
              </div>
            ) : (
              <div className="sp-dsn-rail-list">
                {[...activeArtboard.layers].reverse().map((layer) => (
                  <div
                    key={layer.id}
                    className={`sp-dsn-layer-item${layer.id === selectedLayerId ? ' is-active' : ''}`}
                    onClick={() => setSelectedLayerId(layer.id)}
                  >
                    <span className="sp-dsn-layer-name" title={layer.name}>{layer.name}</span>
                    <div className="sp-dsn-row-acts" onClick={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => updateActiveArtboard((ab) => ({ ...ab, layers: reorderArtboardLayer(ab.layers, layer.id, 1) }))}><ArrowUp size={11} /></button>
                      <button type="button" onClick={() => updateActiveArtboard((ab) => ({ ...ab, layers: reorderArtboardLayer(ab.layers, layer.id, -1) }))}><ArrowDown size={11} /></button>
                      <button type="button" onClick={() => updateActiveArtboard((ab) => ({ ...ab, layers: ab.layers.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)) }))}>
                        {layer.visible ? <Eye size={11} /> : <EyeOff size={11} />}
                      </button>
                      <button type="button" onClick={() => updateActiveArtboard((ab) => ({ ...ab, layers: ab.layers.map((l) => (l.id === layer.id ? { ...l, locked: !l.locked } : l)) }))}>
                        {layer.locked ? <Lock size={11} /> : <Unlock size={11} />}
                      </button>
                      <button type="button" onClick={() => { updateActiveArtboard((ab) => ({ ...ab, layers: ab.layers.filter((l) => l.id !== layer.id) })); if (selectedLayerId === layer.id) setSelectedLayerId(''); }}>
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                ))}
                {activeArtboard.layers.length === 0 && (
                  <small className="sp-dsn-hint">{t('Niciun strat pe această pagină. Adaugă text, forme sau imagini din bara de sus.', 'Nessun livello su questa pagina.', 'No layers yet. Add text, shapes, or images from the toolbar.')}</small>
                )}
              </div>
            )}
          </aside>
        )}

        {/* Center Interactive Artboard Stage */}
        <main className="sp-dsn-stage">
          <div className="sp-dsn-canvas-bar">
            <div className="sp-dsn-bar-group">
              <strong style={{ fontSize: '0.8rem' }}>{activeArtboard.name}</strong>
              {activeProject.bleed > 0 && (
                <span className="sp-dsn-hint">· Bleed {activeProject.bleed} {unitLbl} · Safe {activeProject.safeMargin} {unitLbl}</span>
              )}
            </div>
            <div className="sp-dsn-bar-group">
              <button
                type="button"
                className={`sp-dsn-tb-btn${showGuides ? ' is-active' : ''}`}
                onClick={() => setShowGuides((g) => !g)}
              >
                <Ruler size={13} /> {t('Ghiduri', 'Guide', 'Guides')}
              </button>
              <button
                type="button"
                className={`sp-dsn-tb-btn${snapEnabled ? ' is-active' : ''}`}
                onClick={() => setSnapEnabled((s) => !s)}
              >
                <Magnet size={13} /> {t('Magnet', 'Calamita', 'Snap')}
              </button>
              <button
                type="button"
                className={`sp-dsn-pf-pill${preflightFindings.some((f) => f.severity === 'warning') ? ' is-warn' : ' is-ok'}`}
                onClick={() => setPreflightOpen((o) => !o)}
              >
                {preflightFindings.some((f) => f.severity === 'warning') ? (
                  <><AlertTriangle size={12} /> {preflightFindings.filter((f) => f.severity === 'warning').length} {t('atenționări', 'avvisi', 'warnings')}</>
                ) : (
                  <><CheckCircle2 size={12} /> Preflight OK</>
                )}
              </button>
            </div>
            <div className="sp-dsn-bar-group">
              <button type="button" className="sp-dsn-tb-btn is-icon" onClick={() => setZoomMode(Math.max(20, effectiveZoomPct - 15))}>−</button>
              <button type="button" className={`sp-dsn-tb-btn${zoomMode === 'fit' ? ' is-active' : ''}`} onClick={() => setZoomMode(zoomMode === 'fit' ? 100 : 'fit')}>
                <Scan size={13} /> {zoomMode === 'fit' ? `${t('Potrivește', 'Adatta', 'Fit')} (${fitMetrics.zoomPct}%)` : `${effectiveZoomPct}%`}
              </button>
              <button type="button" className="sp-dsn-tb-btn is-icon" onClick={() => setZoomMode(Math.min(300, effectiveZoomPct + 15))}>+</button>
            </div>
          </div>

          {preflightOpen && (
            <div className="sp-dsn-pf-drawer">
              {preflightFindings.length === 0 ? (
                <span className="sp-dsn-hint">{t('Toate verificările tipografice au trecut (zonă sigură, rezoluție imagini, contrast QR).', 'Tutte le verifiche di stampa sono superate.', 'All print preflight checks passed (safe margin, image DPI, QR contrast).')}</span>
              ) : (
                preflightFindings.map((f, idx) => (
                  <button
                    key={`${f.code}-${idx}`}
                    type="button"
                    className={`sp-dsn-pf-row is-${f.severity}`}
                    onClick={() => {
                      setActiveArtboardIdx(f.artboardIndex);
                      if (f.layerId) setSelectedLayerId(f.layerId);
                    }}
                  >
                    <AlertTriangle size={13} />
                    <span>{tr(language, f.message)}</span>
                  </button>
                ))
              )}
            </div>
          )}

          <div
            className="sp-dsn-viewport"
            ref={viewportRef}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedLayerId('');
                setEditingTextId('');
              }
            }}
          >
            <div className={`sp-dsn-ruler-frame${showGuides ? ' has-rulers' : ''}`}>
              {showGuides && (
                <>
                  <div className="sp-dsn-ruler-top" style={{ width: `${totalDisplayW}px` }} aria-hidden="true">
                    {Array.from({ length: Math.min(20, Math.floor(activeProject.width / (activeProject.unit === 'mm' ? 20 : 200)) + 1) }, (_, i) => {
                      const step = activeProject.unit === 'mm' ? 20 : 200;
                      const val = i * step;
                      return (
                        <span key={val} style={{ left: `${bleedPx + val * pxPerUnit}px` }}>{val}</span>
                      );
                    })}
                  </div>
                  <div className="sp-dsn-ruler-left" style={{ height: `${totalDisplayH}px` }} aria-hidden="true">
                    {Array.from({ length: Math.min(20, Math.floor(activeProject.height / (activeProject.unit === 'mm' ? 20 : 200)) + 1) }, (_, i) => {
                      const step = activeProject.unit === 'mm' ? 20 : 200;
                      const val = i * step;
                      return (
                        <span key={val} style={{ top: `${bleedPx + val * pxPerUnit}px` }}>{val}</span>
                      );
                    })}
                  </div>
                </>
              )}
            <div
              className="sp-dsn-artboard-outer"
              style={{
                width: `${totalDisplayW}px`,
                height: `${totalDisplayH}px`,
                background: activeArtboard.backgroundGradient
                  ? `linear-gradient(${activeArtboard.backgroundGradient.angleDeg}deg, ${activeArtboard.backgroundGradient.from}, ${activeArtboard.backgroundGradient.to})`
                  : activeArtboard.background,
              }}
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) {
                  setSelectedLayerId('');
                  setEditingTextId('');
                }
              }}
            >
              {/* Layers positioned relative to Trim origin (bleedPx, bleedPx) */}
              {activeArtboard.layers.map((layer) => {
                if (!layer.visible) return null;
                const isSel = layer.id === selectedLayerId;
                const left = bleedPx + layer.x * pxPerUnit;
                const top = bleedPx + layer.y * pxPerUnit;
                const width = layer.width * pxPerUnit;
                const height = layer.height * pxPerUnit;

                return (
                  <div
                    key={layer.id}
                    className={`sp-dsn-layer${isSel ? ' is-selected' : ''}${layer.locked ? ' is-locked' : ''}`}
                    style={{
                      left: `${left}px`,
                      top: `${top}px`,
                      width: `${width}px`,
                      height: `${height}px`,
                      opacity: layer.opacity,
                      transform: layer.rotation ? `rotate(${layer.rotation}deg)` : undefined,
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedLayerId(layer.id);
                      if (editingTextId === layer.id) return;
                      setEditingTextId('');
                      if (layer.locked) return;
                      dragRef.current = {
                        mode: 'move',
                        layerId: layer.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: layer.x,
                        origY: layer.y,
                        origW: layer.width,
                        origH: layer.height,
                        origRot: layer.rotation,
                        snapshot: activeProject,
                      };
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (layer.kind === 'text' && !layer.locked) {
                        setSelectedLayerId(layer.id);
                        setEditingTextId(layer.id);
                      }
                    }}
                  >
                    {layer.kind === 'shape' && (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          background: layer.fill,
                          border: layer.strokeWidth > 0 ? `${Math.max(1, layer.strokeWidth * pxPerUnit)}px solid ${layer.stroke}` : 'none',
                          borderRadius: layer.shape === 'circle' ? '9999px' : `${layer.borderRadius * pxPerUnit}px`,
                          boxSizing: 'border-box',
                        }}
                      />
                    )}
                    {layer.kind === 'image' && (
                      <img
                        src={layer.srcDataUrl}
                        alt={layer.name}
                        draggable={false}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: layer.fit,
                          borderRadius: `${layer.borderRadius * pxPerUnit}px`,
                          display: 'block',
                        }}
                      />
                    )}
                    {layer.kind === 'qr' && (() => {
                      const qr = encodeQrMatrix(layer.content);
                      const q = layer.quietZone ? 2 : 0;
                      const total = qr.size + q * 2;
                      return (
                        <svg
                          viewBox={`0 0 ${total} ${total}`}
                          width="100%"
                          height="100%"
                          shapeRendering="crispEdges"
                          role="img"
                          aria-label={`QR ${layer.content}`}
                        >
                          {layer.bgColor && layer.bgColor !== 'transparent' && (
                            <rect x={0} y={0} width={total} height={total} fill={layer.bgColor} />
                          )}
                          {qr.modules.map((dark, idx) =>
                            dark ? (
                              <rect
                                key={idx}
                                x={(idx % qr.size) + q}
                                y={Math.floor(idx / qr.size) + q}
                                width={1.04}
                                height={1.04}
                                fill={layer.fgColor || '#141C2B'}
                              />
                            ) : null,
                          )}
                        </svg>
                      );
                    })()}
                    {layer.kind === 'icon' && (
                      <svg viewBox="0 0 24 24" width="100%" height="100%" role="img" aria-label={layer.name}>
                        <path d={DESIGN_VECTOR_ICONS[layer.iconName]?.path || ''} fill={layer.color || '#166851'} />
                      </svg>
                    )}
                    {layer.kind === 'text' && (
                      editingTextId === layer.id ? (
                        <textarea
                          className="sp-dsn-inline-editor"
                          autoFocus
                          value={layer.text}
                          style={{
                            fontFamily: layer.fontFamily,
                            fontSize: `${Math.max(6, (activeProject.unit === 'mm' ? layer.fontSizePt * (25.4 / 72) : layer.fontSizePt) * pxPerUnit)}px`,
                            fontWeight: layer.fontWeight,
                            fontStyle: layer.italic ? 'italic' : 'normal',
                            color: layer.color,
                            textAlign: layer.align,
                            lineHeight: layer.lineHeight,
                            letterSpacing: `${layer.letterSpacingEm}em`,
                          }}
                          onChange={(e) => updateSelectedLayer({ text: e.target.value }, false)}
                          onBlur={() => setEditingTextId('')}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditingTextId('');
                          }}
                        />
                      ) : (
                        <div
                          className="sp-dsn-text-render"
                          style={{
                            fontFamily: layer.fontFamily,
                            fontSize: `${Math.max(6, (activeProject.unit === 'mm' ? layer.fontSizePt * (25.4 / 72) : layer.fontSizePt) * pxPerUnit)}px`,
                            fontWeight: layer.fontWeight,
                            fontStyle: layer.italic ? 'italic' : 'normal',
                            color: layer.color,
                            textAlign: layer.align,
                            lineHeight: layer.lineHeight,
                            letterSpacing: `${layer.letterSpacingEm}em`,
                          }}
                        >
                          {layer.text}
                        </div>
                      )
                    )}
                    {isSel && !layer.locked && editingTextId !== layer.id && (
                      <>
                        {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((h) => (
                          <span
                            key={h}
                            className={`sp-dsn-handle is-${h}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              dragRef.current = {
                                mode: 'resize',
                                handle: h,
                                layerId: layer.id,
                                startClientX: e.clientX,
                                startClientY: e.clientY,
                                origX: layer.x,
                                origY: layer.y,
                                origW: layer.width,
                                origH: layer.height,
                                origRot: layer.rotation,
                                snapshot: activeProject,
                              };
                            }}
                          />
                        ))}
                        <span
                          className="sp-dsn-rotate-handle"
                          title={t('Rotește (Shift pentru pași de 15°)', 'Ruota (Shift 15°)', 'Rotate (Shift for 15° steps)')}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            const parent = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
                            dragRef.current = {
                              mode: 'rotate',
                              layerId: layer.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              centerClientX: parent.left + parent.width / 2,
                              centerClientY: parent.top + parent.height / 2,
                              origX: layer.x,
                              origY: layer.y,
                              origW: layer.width,
                              origH: layer.height,
                              origRot: layer.rotation,
                              snapshot: activeProject,
                            };
                          }}
                        >
                          <RotateCw size={9} />
                        </span>
                      </>
                    )}
                  </div>
                );
              })}

              {/* Live Magnetic Snap Guides */}
              {activeSnapGuides.map((g, idx) =>
                g.axis === 'x' ? (
                  <div
                    key={`sx-${idx}`}
                    className="sp-dsn-snap-line is-v"
                    style={{ left: `${bleedPx + g.pos * pxPerUnit}px` }}
                  />
                ) : (
                  <div
                    key={`sy-${idx}`}
                    className="sp-dsn-snap-line is-h"
                    style={{ top: `${bleedPx + g.pos * pxPerUnit}px` }}
                  />
                ),
              )}

              {/* Non-printing Trim, Bleed & Safe Zone Guides */}
              {showGuides && (
                <>
                  {bleedPx > 0 && (
                    <div
                      className="sp-dsn-guide-trim"
                      style={{ left: `${bleedPx}px`, top: `${bleedPx}px`, width: `${trimDisplayW}px`, height: `${trimDisplayH}px` }}
                    />
                  )}
                  {activeProject.safeMargin > 0 && (
                    <div
                      className="sp-dsn-guide-safe"
                      style={{
                        left: `${bleedPx + activeProject.safeMargin * pxPerUnit}px`,
                        top: `${bleedPx + activeProject.safeMargin * pxPerUnit}px`,
                        width: `${Math.max(4, trimDisplayW - activeProject.safeMargin * 2 * pxPerUnit)}px`,
                        height: `${Math.max(4, trimDisplayH - activeProject.safeMargin * 2 * pxPerUnit)}px`,
                      }}
                    />
                  )}
                  {activeProject.foldLines?.map((foldPos, idx) => (
                    <div
                      key={`fold-${idx}`}
                      className="sp-dsn-guide-fold"
                      style={{ left: `${bleedPx + foldPos * pxPerUnit}px` }}
                    >
                      <span>{t('Pliere', 'Piega', 'Fold')}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
            </div>
          </div>
        </main>

        {/* Right Context Inspector */}
        {!collapsed.right && (
          <aside className="sp-dsn-inspector">
            <div className="sp-dsn-insp-body">
              {selectedLayer ? (
                <>
                  <div className="sp-dsn-sec">
                    <div className="sp-dsn-sec-row">
                      <span className="sp-dsn-sec-title">{selectedLayer.name}</span>
                      <div className="sp-dsn-row-acts">
                        <button
                          type="button"
                          title={t('Duplică', 'Duplica', 'Duplicate')}
                          onClick={() => {
                            const copy = {
                              ...JSON.parse(JSON.stringify(selectedLayer)),
                              id: makeDesignId('lyr'),
                              x: round2(selectedLayer.x + (activeProject.unit === 'mm' ? 4 : 24)),
                              y: round2(selectedLayer.y + (activeProject.unit === 'mm' ? 4 : 24)),
                            };
                            updateActiveArtboard((ab) => ({ ...ab, layers: [...ab.layers, copy] }));
                            setSelectedLayerId(copy.id);
                          }}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          title={t('Șterge', 'Elimina', 'Delete')}
                          onClick={() => {
                            updateActiveArtboard((ab) => ({ ...ab, layers: ab.layers.filter((l) => l.id !== selectedLayer.id) }));
                            setSelectedLayerId('');
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Alignment Shortcuts */}
                    <div className="sp-dsn-align-row">
                      {([
                        ['left', AlignStartVertical],
                        ['center-x', AlignCenterVertical],
                        ['right', AlignEndVertical],
                        ['top', AlignStartHorizontal],
                        ['center-y', AlignCenterHorizontal],
                        ['bottom', AlignEndHorizontal],
                      ] as Array<[DesignAlignTarget, typeof AlignStartVertical]>).map(([target, Icon]) => (
                        <button
                          key={target}
                          type="button"
                          onClick={() => updateSelectedLayer(alignLayerInArtboard(selectedLayer, activeProject, target))}
                        >
                          <Icon size={13} />
                        </button>
                      ))}
                    </div>

                    {/* Geometry */}
                    <div className="sp-dsn-two-col">
                      <label className="sp-dsn-field"><span>X ({unitLbl})</span><input className="sp-dsn-input" type="number" step="0.5" value={selectedLayer.x} onChange={(e) => updateSelectedLayer({ x: Number(e.target.value) || 0 })} /></label>
                      <label className="sp-dsn-field"><span>Y ({unitLbl})</span><input className="sp-dsn-input" type="number" step="0.5" value={selectedLayer.y} onChange={(e) => updateSelectedLayer({ y: Number(e.target.value) || 0 })} /></label>
                      <label className="sp-dsn-field"><span>W ({unitLbl})</span><input className="sp-dsn-input" type="number" step="0.5" min={1} value={selectedLayer.width} onChange={(e) => updateSelectedLayer({ width: Math.max(1, Number(e.target.value) || 1) })} /></label>
                      <label className="sp-dsn-field"><span>H ({unitLbl})</span><input className="sp-dsn-input" type="number" step="0.5" min={1} value={selectedLayer.height} onChange={(e) => updateSelectedLayer({ height: Math.max(1, Number(e.target.value) || 1) })} /></label>
                    </div>
                    <div className="sp-dsn-two-col">
                      <label className="sp-dsn-field"><span>{t('Rotație (°)', 'Rotazione (°)', 'Rotation (°)')}</span><input className="sp-dsn-input" type="number" value={selectedLayer.rotation} onChange={(e) => updateSelectedLayer({ rotation: Number(e.target.value) || 0 })} /></label>
                      <label className="sp-dsn-field"><span>{t('Opacitate (%)', 'Opacità (%)', 'Opacity (%)')}</span><input className="sp-dsn-input" type="number" min={0} max={100} value={Math.round(selectedLayer.opacity * 100)} onChange={(e) => updateSelectedLayer({ opacity: Math.max(0, Math.min(1, (Number(e.target.value) || 0) / 100)) })} /></label>
                    </div>
                  </div>

                  {/* Text Properties */}
                  {selectedLayer.kind === 'text' && (
                    <div className="sp-dsn-sec">
                      <span className="sp-dsn-sec-title">{t('Tipografie', 'Tipografia', 'Typography')}</span>
                      <textarea
                        className="sp-dsn-textarea"
                        rows={3}
                        value={(selectedLayer as DesignTextLayer).text}
                        onChange={(e) => updateSelectedLayer({ text: e.target.value })}
                      />
                      <SapiraSelect
                        value={(selectedLayer as DesignTextLayer).fontFamily}
                        ariaLabel="Font"
                        options={DESIGN_FONT_OPTIONS}
                        onChange={(v) => updateSelectedLayer({ fontFamily: v })}
                      />
                      <div className="sp-dsn-two-col">
                        <label className="sp-dsn-field"><span>{t('Mărime (pt)', 'Dimensione (pt)', 'Size (pt)')}</span><input className="sp-dsn-input" type="number" min={6} max={200} value={(selectedLayer as DesignTextLayer).fontSizePt} onChange={(e) => updateSelectedLayer({ fontSizePt: Math.max(6, Number(e.target.value) || 12) })} /></label>
                        <label className="sp-dsn-field"><span>{t('Interlinie', 'Interlinea', 'Line height')}</span><input className="sp-dsn-input" type="number" step="0.05" min={0.9} max={2.5} value={(selectedLayer as DesignTextLayer).lineHeight} onChange={(e) => updateSelectedLayer({ lineHeight: Math.max(0.9, Number(e.target.value) || 1.2) })} /></label>
                      </div>
                      <div className="sp-dsn-seg is-3">
                        {(['left', 'center', 'right'] as const).map((al) => (
                          <button key={al} type="button" className={(selectedLayer as DesignTextLayer).align === al ? 'is-active' : ''} onClick={() => updateSelectedLayer({ align: al })}>
                            {al === 'left' ? t('Stânga', 'Sinistra', 'Left') : al === 'center' ? t('Centru', 'Centro', 'Center') : t('Dreapta', 'Destra', 'Right')}
                          </button>
                        ))}
                      </div>
                      <div className="sp-dsn-seg is-3">
                        {([400, 600, 700] as const).map((fw) => (
                          <button key={fw} type="button" className={(selectedLayer as DesignTextLayer).fontWeight === fw ? 'is-active' : ''} onClick={() => updateSelectedLayer({ fontWeight: fw })}>
                            {fw === 400 ? 'Regular' : fw === 600 ? 'SemiBold' : 'Bold'}
                          </button>
                        ))}
                      </div>
                      <div className="sp-dsn-color-row">
                        <input type="color" value={(selectedLayer as DesignTextLayer).color} onChange={(e) => updateSelectedLayer({ color: e.target.value })} />
                        <div className="sp-dsn-swatches">
                          {DESIGN_SWATCHES.map((sw) => (
                            <button key={sw} type="button" style={{ background: sw }} onClick={() => updateSelectedLayer({ color: sw })} aria-label={sw} />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Shape Properties */}
                  {selectedLayer.kind === 'shape' && (
                    <div className="sp-dsn-sec">
                      <span className="sp-dsn-sec-title">{t('Aspect formă', 'Aspetto forma', 'Shape style')}</span>
                      <div className="sp-dsn-color-row">
                        <input type="color" value={(selectedLayer as DesignShapeLayer).fill === 'transparent' ? '#166851' : (selectedLayer as DesignShapeLayer).fill} onChange={(e) => updateSelectedLayer({ fill: e.target.value })} />
                        <div className="sp-dsn-swatches">
                          {DESIGN_SWATCHES.map((sw) => (
                            <button key={sw} type="button" style={{ background: sw }} onClick={() => updateSelectedLayer({ fill: sw })} aria-label={sw} />
                          ))}
                        </div>
                      </div>
                      <div className="sp-dsn-two-col">
                        <label className="sp-dsn-field"><span>{t('Colțuri', 'Angoli', 'Radius')} ({unitLbl})</span><input className="sp-dsn-input" type="number" min={0} value={(selectedLayer as DesignShapeLayer).borderRadius} onChange={(e) => updateSelectedLayer({ borderRadius: Math.max(0, Number(e.target.value) || 0) })} /></label>
                        <label className="sp-dsn-field"><span>{t('Contur', 'Bordo', 'Stroke')} ({unitLbl})</span><input className="sp-dsn-input" type="number" min={0} step="0.2" value={(selectedLayer as DesignShapeLayer).strokeWidth} onChange={(e) => updateSelectedLayer({ strokeWidth: Math.max(0, Number(e.target.value) || 0), stroke: (selectedLayer as DesignShapeLayer).stroke === 'transparent' ? '#141C2B' : (selectedLayer as DesignShapeLayer).stroke })} /></label>
                      </div>
                    </div>
                  )}

                  {/* Image Properties */}
                  {selectedLayer.kind === 'image' && (
                    <div className="sp-dsn-sec">
                      <span className="sp-dsn-sec-title">{t('Imagine', 'Immagine', 'Image')}</span>
                      <div className="sp-dsn-seg">
                        {(['cover', 'contain'] as const).map((fit) => (
                          <button key={fit} type="button" className={(selectedLayer as DesignImageLayer).fit === fit ? 'is-active' : ''} onClick={() => updateSelectedLayer({ fit })}>
                            {fit === 'cover' ? t('Umple (Cover)', 'Riempi (Cover)', 'Fill (Cover)') : t('Încadrează (Contain)', 'Adatta (Contain)', 'Fit (Contain)')}
                          </button>
                        ))}
                      </div>
                      <label className="sp-dsn-field">
                        <span>{t('Colțuri rotunjite', 'Angoli arrotondati', 'Corner radius')} ({unitLbl})</span>
                        <input className="sp-dsn-input" type="number" min={0} value={(selectedLayer as DesignImageLayer).borderRadius} onChange={(e) => updateSelectedLayer({ borderRadius: Math.max(0, Number(e.target.value) || 0) })} />
                      </label>
                    </div>
                  )}

                  {/* QR Code Properties */}
                  {selectedLayer.kind === 'qr' && (
                    <div className="sp-dsn-sec">
                      <span className="sp-dsn-sec-title">{t('Cod QR vectorial', 'Codice QR vettoriale', 'Vector QR code')}</span>
                      <label className="sp-dsn-field">
                        <span>{t('Link, telefon, email sau text', 'Link, telefono, email o testo', 'URL, phone, email, or text')}</span>
                        <textarea
                          className="sp-dsn-textarea"
                          rows={3}
                          placeholder="https://brandul-tau.ro"
                          value={(selectedLayer as DesignQrLayer).content}
                          onChange={(e) => updateSelectedLayer({ content: e.target.value })}
                        />
                      </label>
                      <span className="sp-dsn-hint">{t('Culoare cod QR', 'Colore QR', 'QR foreground')}</span>
                      <div className="sp-dsn-color-row">
                        <input type="color" value={(selectedLayer as DesignQrLayer).fgColor} onChange={(e) => updateSelectedLayer({ fgColor: e.target.value })} />
                        <div className="sp-dsn-swatches">
                          {DESIGN_SWATCHES.map((sw) => (
                            <button key={sw} type="button" style={{ background: sw }} onClick={() => updateSelectedLayer({ fgColor: sw })} aria-label={sw} />
                          ))}
                        </div>
                      </div>
                      <span className="sp-dsn-hint">{t('Fundal QR', 'Sfondo QR', 'QR background')}</span>
                      <div className="sp-dsn-color-row">
                        <input type="color" value={(selectedLayer as DesignQrLayer).bgColor} onChange={(e) => updateSelectedLayer({ bgColor: e.target.value })} />
                        <div className="sp-dsn-swatches">
                          {DESIGN_SWATCHES.slice(0, 5).map((sw) => (
                            <button key={sw} type="button" style={{ background: sw }} onClick={() => updateSelectedLayer({ bgColor: sw })} aria-label={sw} />
                          ))}
                        </div>
                      </div>
                      <label className="sp-dsn-chk">
                        <input
                          type="checkbox"
                          checked={(selectedLayer as DesignQrLayer).quietZone}
                          onChange={(e) => updateSelectedLayer({ quietZone: e.target.checked })}
                        />
                        <span>{t('Margine de siguranță QR (Quiet zone)', 'Zona silenziosa QR', 'QR quiet zone margin')}</span>
                      </label>
                    </div>
                  )}
                  {/* Icon Properties */}
                  {selectedLayer.kind === 'icon' && (
                    <div className="sp-dsn-sec">
                      <span className="sp-dsn-sec-title">{t('Iconiță vectorială', 'Icona vettoriale', 'Vector icon')}</span>
                      <div className="sp-dsn-icon-grid">
                        {(Object.keys(DESIGN_VECTOR_ICONS) as DesignIconName[]).map((name) => (
                          <button
                            key={name}
                            type="button"
                            className={`sp-dsn-icon-btn${(selectedLayer as DesignIconLayer).iconName === name ? ' is-active' : ''}`}
                            title={tr(language, DESIGN_VECTOR_ICONS[name].label)}
                            onClick={() => updateSelectedLayer({ iconName: name, name: tr(language, DESIGN_VECTOR_ICONS[name].label) })}
                          >
                            <svg viewBox="0 0 24 24" width={15} height={15}><path d={DESIGN_VECTOR_ICONS[name].path} fill="currentColor" /></svg>
                          </button>
                        ))}
                      </div>
                      <div className="sp-dsn-color-row">
                        <input type="color" value={(selectedLayer as DesignIconLayer).color} onChange={(e) => updateSelectedLayer({ color: e.target.value })} />
                        <div className="sp-dsn-swatches">
                          {DESIGN_SWATCHES.map((sw) => (
                            <button key={sw} type="button" style={{ background: sw }} onClick={() => updateSelectedLayer({ color: sw })} aria-label={sw} />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* Artboard / Page Properties */
                <>
                  <div className="sp-dsn-sec">
                    <span className="sp-dsn-sec-title">{t('Fundal pagină', 'Sfondo pagina', 'Page background')}</span>
                    <div className="sp-dsn-seg">
                      <button
                        type="button"
                        className={!activeArtboard.backgroundGradient ? 'is-active' : ''}
                        onClick={() => updateActiveArtboard((ab) => ({ ...ab, backgroundGradient: null }))}
                      >
                        {t('Culoare solidă', 'Tinta unita', 'Solid')}
                      </button>
                      <button
                        type="button"
                        className={activeArtboard.backgroundGradient ? 'is-active' : ''}
                        onClick={() => updateActiveArtboard((ab) => ({
                          ...ab,
                          backgroundGradient: ab.backgroundGradient || { from: brandKit.primaryColor, to: brandKit.secondaryColor, angleDeg: 135 },
                        }))}
                      >
                        Gradient
                      </button>
                    </div>
                    {activeArtboard.backgroundGradient ? (
                      <>
                        <div className="sp-dsn-two-col">
                          <label className="sp-dsn-field">
                            <span>{t('De la', 'Da', 'From')}</span>
                            <input
                              type="color"
                              style={{ width: '100%', height: 30, borderRadius: 6, border: '1px solid var(--sig-line)' }}
                              value={activeArtboard.backgroundGradient.from}
                              onChange={(e) => updateActiveArtboard((ab) => ({
                                ...ab,
                                backgroundGradient: { ...(ab.backgroundGradient || { from: '#141C2B', to: '#166851', angleDeg: 135 }), from: e.target.value },
                              }))}
                            />
                          </label>
                          <label className="sp-dsn-field">
                            <span>{t('Până la', 'A', 'To')}</span>
                            <input
                              type="color"
                              style={{ width: '100%', height: 30, borderRadius: 6, border: '1px solid var(--sig-line)' }}
                              value={activeArtboard.backgroundGradient.to}
                              onChange={(e) => updateActiveArtboard((ab) => ({
                                ...ab,
                                backgroundGradient: { ...(ab.backgroundGradient || { from: '#141C2B', to: '#166851', angleDeg: 135 }), to: e.target.value },
                              }))}
                            />
                          </label>
                        </div>
                        <div className="sp-dsn-seg is-3">
                          {[180, 135, 90].map((ang) => (
                            <button
                              key={ang}
                              type="button"
                              className={activeArtboard.backgroundGradient?.angleDeg === ang ? 'is-active' : ''}
                              onClick={() => updateActiveArtboard((ab) => ({
                                ...ab,
                                backgroundGradient: ab.backgroundGradient ? { ...ab.backgroundGradient, angleDeg: ang } : null,
                              }))}
                            >
                              {ang}°
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="sp-dsn-color-row">
                        <input type="color" value={activeArtboard.background} onChange={(e) => updateActiveArtboard((ab) => ({ ...ab, background: e.target.value }))} />
                        <div className="sp-dsn-swatches">
                          {DESIGN_SWATCHES.map((sw) => (
                            <button key={sw} type="button" style={{ background: sw }} onClick={() => updateActiveArtboard((ab) => ({ ...ab, background: sw }))} aria-label={sw} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="sp-dsn-sec">
                    <span className="sp-dsn-sec-title">{t('Format & tipar', 'Formato e stampa', 'Format & print')}</span>
                    <small className="sp-dsn-hint">
                      {activeProject.width} × {activeProject.height} {unitLbl} · {activeProject.dpi} DPI
                    </small>
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      onClick={() => commitProject({ ...activeProject, width: activeProject.height, height: activeProject.width })}
                    >
                      {t('Inversează orientarea (Portret ↔ Peisaj)', 'Inverti orientamento', 'Swap orientation')}
                    </button>
                    {activeProject.unit === 'mm' && (
                      <>
                        <div className="sp-dsn-two-col">
                          <label className="sp-dsn-field"><span>Bleed (mm)</span><input className="sp-dsn-input" type="number" min={0} max={15} step="0.5" value={activeProject.bleed} onChange={(e) => commitProject({ ...activeProject, bleed: Math.max(0, Number(e.target.value) || 0) })} /></label>
                          <label className="sp-dsn-field"><span>{t('Zonă sigură (mm)', 'Area sicura (mm)', 'Safe margin (mm)')}</span><input className="sp-dsn-input" type="number" min={0} max={40} step="1" value={activeProject.safeMargin} onChange={(e) => commitProject({ ...activeProject, safeMargin: Math.max(0, Number(e.target.value) || 0) })} /></label>
                        </div>
                        <label className="sp-dsn-chk">
                          <input type="checkbox" checked={activeProject.cropMarks} onChange={(e) => commitProject({ ...activeProject, cropMarks: e.target.checked })} />
                          <span>{t('Semne de tăiere în PDF (Crop marks)', 'Segni di taglio nel PDF', 'Include PDF crop marks')}</span>
                        </label>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
