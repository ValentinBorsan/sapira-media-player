import { pageCounts, rememberColoring } from './overviewModel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Folder,
  FolderPlus,
  Grid,
  ImagePlus,
  Layers,
  Link2,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import type { SapiraBookProject } from './booksStore';
import {
  DEFAULT_COLORING_RECIPE,
  addColoringPage,
  addColoringTextOverlay,
  applySmartPageNumbering,
  batchUpdateIllustrationPages,
  computeColoringPagePhysicalMetrics,
  computeColoringSpreads,
  duplicateColoringPagesWithPairs,
  emptyColoringStudioData,
  estimateSpecialPageOverflow,
  getBlankRole,
  isColorTestPageKind,
  isColoringRecipeIdentity,
  isSpecialTextPageKind,
  makeDefaultColoringDesign,
  normalizeUnicodeSearch,
  populatePagesFromMaterials,
  removeColoringPage,
  removeColoringTextOverlay,
  reorderColoringPagesWithPairs,
  updateColoringPage,
  updateColoringTextOverlay,
  type BatchCompositionPatch,
  type ColoringBookPage,
  type ColoringCaptionPosition,
  type ColoringChapterStatus,
  type ColoringColorTestShape,
  type ColoringOverlayBackdrop,
  type ColoringOverlayFontId,
  type ColoringPageBorderStyle,
  type ColoringPageFitMode,
  type ColoringPageKind,
  type ColoringStudioData,
  type ColoringTextAlign,
  type ColoringTextOverlay,
} from './coloringModel';
import {
  addPageToColoringChapter,
  applyChapterRectoAlignment,
  applyChapterReorder,
  applyChapterSmartVerso,
  createChapterFromPages,
  createChapterOpeningPage,
  createColoringChapter,
  deleteColoringChapter,
  deriveColoringBookBlocks,
  getOrderedChapters,
  mergeColoringChapters,
  movePagesToColoringChapter,
  previewChapterRectoAlignment,
  simulateChapterSmartVerso,
  splitColoringChapter,
  summarizeColoringChapter,
  updateColoringChapter,
  type ChapterSmartVersoOptions,
} from './coloringChapters';
import { ColoringChapterReorderModal, ColoringChaptersOverview } from './ColoringChapterModals';
import { SapiraSelect } from './SapiraSelect';
import { renderColoringMaterialWithRecipe } from './coloringWorkshop';
import { evaluateColoringExportPreflight, type ColoringPreflightFinding } from './coloringPdfExport';

type StageViewMode = 'chapters' | 'single' | 'spread' | 'storyboard';
type StoryboardFilter = 'all' | 'illustration' | 'blank' | 'special' | 'selected';
type StoryboardDensity = 'sm' | 'md' | 'lg';
type LibraryFilter = 'all' | 'used' | 'unused';

export function ColoringPageComposer({
  initialPageId,
  project,
  language,
  saveStateLabel,
  onChange,
  onGoToMaterials,
  onGoToFormat,
  onGoToExport,
}: {
  project: SapiraBookProject;
  language: SapiraLanguage;
  saveStateLabel: string;
  onChange: (next: ColoringStudioData) => void;
  onGoToMaterials: () => void;
  onGoToFormat?: () => void;
  initialPageId?: string;
  onGoToExport?: () => void;
}) {
  const data = project.coloringStudio || emptyColoringStudioData();
  const design = project.publicationDesign || makeDefaultColoringDesign('a4');
  const orderedPages = useMemo(
    () => [...(data.pages || [])].sort((a, b) => a.order - b.order),
    [data.pages],
  );
  const orderedMaterials = useMemo(
    () => [...data.materials].sort((a, b) => a.order - b.order),
    [data.materials],
  );

  // Local workspace state (never triggers document revision)
  const initialPage = orderedPages.find(page => page.id === initialPageId) || orderedPages[0];
  const [selectedIds, setSelectedIds] = useState<string[]>(() => (initialPage ? [initialPage.id] : []));
  const [anchorId, setAnchorId] = useState<string>(() => initialPage?.id || '');
  const [viewMode, setViewMode] = useState<StageViewMode>('single');
  const [showGuides, setShowGuides] = useState(true);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [collapsed, setCollapsed] = useState({ left: false, right: false });
  const [inspectorTab, setInspectorTab] = useState<'props' | 'library'>('props');
  const [keepPairsTogether, setKeepPairsTogether] = useState(true);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [rowMenuPageId, setRowMenuPageId] = useState('');
  const [dragPageId, setDragPageId] = useState('');
  const [pageInputText, setPageInputText] = useState('');

  // Storyboard & Chapter local UI state (never triggers document revision)
  const [sbFilter, setSbFilter] = useState<StoryboardFilter>('all');
  const [sbScope, setSbScope] = useState<'all' | 'unassigned' | string>('all');
  const [sbDensity, setSbDensity] = useState<StoryboardDensity>('md');
  const [navTreeMode, setNavTreeMode] = useState<'tree' | 'flat'>(() => ((data.chapters?.length || 0) > 0 ? 'tree' : 'flat'));
  const [collapsedChapterIds, setCollapsedChapterIds] = useState<Record<string, boolean>>({});
  const [selectedChapterId, setSelectedChapterId] = useState<string>(() => data.chapters?.[0]?.id || '');
  const [reorderModalOpen, setReorderModalOpen] = useState(false);

  // Asset library tab local UI state
  const [libSearch, setLibSearch] = useState('');
  const [libFilter, setLibFilter] = useState<LibraryFilter>('all');
  const [libScope, setLibScope] = useState<string>('all');

  // Atomic book-level undo/redo stacks
  const [undoStack, setUndoStack] = useState<ColoringStudioData[]>([]);
  const [redoStack, setRedoStack] = useState<ColoringStudioData[]>([]);

  // Modals: Smart Verso, Batch Composition, Preflight
  const [smartVersoOpen, setSmartVersoOpen] = useState(false);
  const [svScope, setSvScope] = useState<'book' | 'chapter' | 'selected'>('book');
  const [svProtect, setSvProtect] = useState(true);
  const [svAlignRecto, setSvAlignRecto] = useState(true);
  const [svAlignChapters, setSvAlignChapters] = useState(false);

  const [batchOpen, setBatchOpen] = useState(false);
  const [batchFit, setBatchFit] = useState<ColoringPageFitMode>('contain');
  const [batchScale, setBatchScale] = useState(100);
  const [batchBorder, setBatchBorder] = useState<ColoringPageBorderStyle>('none');
  const [batchResetOffsets, setBatchResetOffsets] = useState(true);
  const [batchOverwrite, setBatchOverwrite] = useState(false);

  const [preflightOpen, setPreflightOpen] = useState(false);

  // Selected text overlay + direct canvas drag state (illustration & text overlays)
  const [selectedOverlayId, setSelectedOverlayId] = useState<string>('');
  const [liveArtDrag, setLiveArtDrag] = useState<{
    pageId: string;
    startClientX: number;
    startClientY: number;
    origOffsetXMm: number;
    origOffsetYMm: number;
    pxPerMm: number;
    currXMm: number;
    currYMm: number;
    snappedX: boolean;
    snappedY: boolean;
  } | null>(null);
  const [liveOverlayDrag, setLiveOverlayDrag] = useState<{
    pageId: string;
    overlayId: string;
    startClientX: number;
    startClientY: number;
    origXPct: number;
    origYPct: number;
    usefulWPx: number;
    usefulHPx: number;
    currXPct: number;
    currYPct: number;
    snappedCenterX: boolean;
  } | null>(null);

  // Viewport size for accurate Fit calculation (observed directly on drawable canvas — zero scrollbar loop!)
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasViewportRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ w: 720, h: 560 });

  useEffect(() => {
    const el = canvasViewportRef.current || stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = (w: number, h: number) => {
      const nw = Math.floor(w);
      const nh = Math.floor(h);
      if (nw > 40 && nh > 40) {
        setStageSize((prev) => (Math.abs(prev.w - nw) >= 2 || Math.abs(prev.h - nh) >= 2 ? { w: nw, h: nh } : prev));
      }
    };
    measure(el.clientWidth, el.clientHeight);
    const obs = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      measure(rect.width, rect.height);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [viewMode, collapsed.left, collapsed.right]);

  // Bounded thumbnail preview cache keyed by `${materialId}:${recipeRevision}`
  const [renderedCache, setRenderedCache] = useState<Record<string, string>>({});
  const cacheKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const needed = new Set<string>();
    for (const p of orderedPages) {
      if (p.kind === 'illustration' && p.materialId) needed.add(p.materialId);
    }
    for (const m of orderedMaterials) needed.add(m.id);

    for (const matId of needed) {
      const mat = data.materials.find((m) => m.id === matId);
      const asset = mat ? data.assets[mat.assetRef] : undefined;
      if (!mat || !asset) continue;
      const key = `${mat.id}:${mat.recipeRevision || 0}`;
      if (cacheKeysRef.current.has(key)) continue;
      cacheKeysRef.current.add(key);
      if (isColoringRecipeIdentity(mat.editRecipe)) {
        setRenderedCache((prev) => ({ ...prev, [key]: asset.dataUrl }));
      } else {
        void renderColoringMaterialWithRecipe(asset.dataUrl, mat.editRecipe || DEFAULT_COLORING_RECIPE, 900)
          .then((res) => {
            if (!cancelled) setRenderedCache((prev) => ({ ...prev, [key]: res.dataUrl }));
          })
          .catch(() => {
            if (!cancelled) setRenderedCache((prev) => ({ ...prev, [key]: asset.dataUrl }));
          });
      }
    }
    return () => { cancelled = true; };
  }, [orderedPages, orderedMaterials, data.materials, data.assets]);

  // Keep selection valid after edits/deletions
  useEffect(() => {
    const valid = new Set(orderedPages.map((p) => p.id));
    setSelectedIds((prev) => {
      const filtered = prev.filter((id) => valid.has(id));
      if (filtered.length > 0) return filtered;
      return orderedPages[0] ? [orderedPages[0].id] : [];
    });
  }, [orderedPages]);

  const commit = useCallback(
    (next: ColoringStudioData) => {
      setUndoStack((prev) => [...prev.slice(-29), data]);
      setRedoStack([]);
      onChange(next);
    },
    [data, onChange],
  );

  const undo = useCallback(() => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-29), data]);
    onChange(prev);
  }, [undoStack, data, onChange]);

  const redo = useCallback(() => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-29), data]);
    onChange(next);
  }, [redoStack, data, onChange]);

  // Keyboard shortcuts (Undo/Redo, Escape to clear multi-select/menus)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const isTyping = t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable);
      if (e.key === 'Escape') {
        setAddMenuOpen(false);
        setRowMenuPageId('');
        if (smartVersoOpen) setSmartVersoOpen(false);
        else if (batchOpen) setBatchOpen(false);
        else if (preflightOpen) setPreflightOpen(false);
        else if (!isTyping && selectedIds.length > 1) setSelectedIds(selectedIds.slice(0, 1));
        return;
      }
      if (isTyping) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, smartVersoOpen, batchOpen, preflightOpen, selectedIds]);

  const primaryPageId = selectedIds[0] || orderedPages[0]?.id || '';
  const selectedIndex = orderedPages.findIndex((p) => p.id === primaryPageId);
  useEffect(() => {
    rememberColoring(project.id, 'coloring-pages', orderedPages[selectedIndex]?.id);
  }, [project.id, selectedIndex, orderedPages]);
  const selectedPage = selectedIndex >= 0 ? orderedPages[selectedIndex] : null;
  const selectedMetrics = useMemo(
    () => (selectedPage ? computeColoringPagePhysicalMetrics(selectedPage, data, design, selectedIndex) : null),
    [selectedPage, data, design, selectedIndex],
  );

  useEffect(() => {
    setPageInputText(selectedIndex >= 0 ? String(selectedIndex + 1) : '');
  }, [selectedIndex]);

  const preflight = useMemo(() => evaluateColoringExportPreflight(project), [project]);
  const spreads = useMemo(() => computeColoringSpreads(orderedPages), [orderedPages]);
  const activeSpread = useMemo(() => {
    if (!selectedPage) return spreads[0] || null;
    return spreads.find((s) => s.left?.page.id === selectedPage.id || s.right?.page.id === selectedPage.id) || spreads[0] || null;
  }, [spreads, selectedPage]);

  // Footer real breakdown counts
  const summaryCounts = useMemo(() => pageCounts(orderedPages), [orderedPages]);

  // Material usage count map for Asset Library tab
  const materialUsageCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of orderedPages) {
      if (p.kind === 'illustration' && p.materialId) {
        map.set(p.materialId, (map.get(p.materialId) || 0) + 1);
      }
    }
    return map;
  }, [orderedPages]);

  const orderedChapters = useMemo(() => getOrderedChapters(data), [data]);
  const orderedCollections = useMemo(
    () => [...data.collections].sort((a, b) => a.order - b.order),
    [data.collections],
  );
  const bookBlocks = useMemo(() => deriveColoringBookBlocks(data), [data]);
  const chapterById = useMemo(() => new Map(orderedChapters.map((c) => [c.id, c])), [orderedChapters]);
  const activeChapter = chapterById.get(selectedChapterId) || orderedChapters[0] || null;

  // Map chapterId -> Set of materialIds placed in that chapter
  const chapterMaterialIds = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const p of orderedPages) {
      if (p.kind === 'illustration' && p.materialId && p.chapterId) {
        let set = map.get(p.chapterId);
        if (!set) {
          set = new Set<string>();
          map.set(p.chapterId, set);
        }
        set.add(p.materialId);
      }
    }
    return map;
  }, [orderedPages]);

  const filteredLibraryMaterials = useMemo(() => {
    const q = normalizeUnicodeSearch(libSearch);
    return orderedMaterials.filter((m) => {
      if (libScope === 'col:__unclassified__') {
        if (m.collectionId) return false;
      } else if (libScope.startsWith('col:')) {
        if (m.collectionId !== libScope.slice(4)) return false;
      } else if (libScope.startsWith('ch:')) {
        const set = chapterMaterialIds.get(libScope.slice(3));
        if (!set || !set.has(m.id)) return false;
      }
      const used = (materialUsageCount.get(m.id) || 0) > 0;
      if (libFilter === 'used' && !used) return false;
      if (libFilter === 'unused' && used) return false;
      if (q && !normalizeUnicodeSearch(`${m.label} ${m.originalFileName}`).includes(q)) return false;
      return true;
    });
  }, [orderedMaterials, materialUsageCount, chapterMaterialIds, libSearch, libFilter, libScope]);

  const filteredStoryboardPages = useMemo(() => {
    const selSet = new Set(selectedIds);
    return orderedPages
      .map((page, index) => ({ page, index }))
      .filter(({ page }) => {
        if (sbScope === 'unassigned' && page.chapterId) return false;
        if (sbScope !== 'all' && sbScope !== 'unassigned' && page.chapterId !== sbScope) return false;
        if (sbFilter === 'illustration') return page.kind === 'illustration';
        if (sbFilter === 'blank') return page.kind === 'blank';
        if (sbFilter === 'special') return isSpecialTextPageKind(page.kind) || isColorTestPageKind(page.kind);
        if (sbFilter === 'selected') return selSet.has(page.id);
        return true;
      });
  }, [orderedPages, sbFilter, sbScope, selectedIds]);

  const smartVersoOptions: ChapterSmartVersoOptions = useMemo(
    () => ({
      scope: svScope,
      chapterId: svScope === 'chapter' ? (activeChapter?.id || selectedPage?.chapterId || undefined) : undefined,
      selectedPageIds: selectedIds,
      ensureProtectionVerso: svProtect,
      alignIllustrationsToRecto: svAlignRecto,
      alignChapterStartsToRecto: svAlignChapters,
    }),
    [svScope, activeChapter?.id, selectedPage?.chapterId, selectedIds, svProtect, svAlignRecto, svAlignChapters],
  );
  const smartVersoPreview = useMemo(
    () => (smartVersoOpen ? simulateChapterSmartVerso(data, smartVersoOptions) : null),
    [smartVersoOpen, data, smartVersoOptions],
  );

  const getMaterialPreviewUrl = (materialId: string | null): string | null => {
    if (!materialId) return null;
    const mat = data.materials.find((m) => m.id === materialId);
    if (!mat) return null;
    const key = `${mat.id}:${mat.recipeRevision || 0}`;
    return renderedCache[key] || data.assets[mat.assetRef]?.dataUrl || null;
  };

  const pageRoleLabel = (p: ColoringBookPage): string => {
    if (p.kind === 'illustration') {
      const mat = p.materialId ? data.materials.find((m) => m.id === p.materialId) : null;
      return mat?.label || tr(language, { ro: 'Ilustrație goală', it: 'Illustrazione vuota', en: 'Empty illustration' });
    }
    if (p.kind === 'blank') {
      const role = getBlankRole(p);
      if (role === 'generated-protection') return tr(language, { ro: 'Protecție verso', it: 'Protezione retro', en: 'Protection verso' });
      if (role === 'generated-recto-alignment') return tr(language, { ro: 'Aliniere recto', it: 'Allineamento recto', en: 'Recto alignment' });
      return tr(language, { ro: 'Albă manuală', it: 'Bianca manuale', en: 'Manual blank' });
    }
    const map: Record<string, { ro: string; it: string; en: string }> = {
      title: { ro: 'Pagină titlu', it: 'Frontespizio', en: 'Title page' },
      copyright: { ro: 'Drepturi de autor', it: 'Copyright', en: 'Copyright' },
      dedication: { ro: 'Dedicație', it: 'Dedica', en: 'Dedication' },
      instructions: { ro: 'Instrucțiuni', it: 'Istruzioni', en: 'Instructions' },
      'color-test': { ro: 'Test de culori', it: 'Test colori', en: 'Color test' },
    };
    return p.caption.trim() || tr(language, map[p.kind] || map.title);
  };

  const selectPage = (id: string, e?: React.MouseEvent | React.KeyboardEvent) => {
    setRowMenuPageId('');
    if (e?.shiftKey && anchorId) {
      const ids = orderedPages.map((p) => p.id);
      const a = ids.indexOf(anchorId);
      const b = ids.indexOf(id);
      if (a >= 0 && b >= 0) {
        const [s, en] = a < b ? [a, b] : [b, a];
        setSelectedIds(ids.slice(s, en + 1));
        return;
      }
    }
    if (e && (e.metaKey || e.ctrlKey)) {
      setSelectedIds((prev) => (prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]));
      setAnchorId(id);
      return;
    }
    setSelectedIds([id]);
    setAnchorId(id);
  };

  const handleAddPageKind = (kind: ColoringPageKind) => {
    setAddMenuOpen(false);
    const targetChapterId =
      viewMode === 'chapters' && activeChapter
        ? activeChapter.id
        : (selectedPage?.chapterId ?? null);
    if (targetChapterId) {
      const res = addPageToColoringChapter(
        data,
        targetChapterId,
        kind,
        kind === 'illustration' ? (orderedMaterials[0]?.id || null) : null,
        selectedPage && selectedPage.chapterId === targetChapterId
          ? { position: 'after', anchorPageId: selectedPage.id }
          : { position: 'end' },
      );
      commit(res.data);
      setSelectedIds([res.page.id]);
      setAnchorId(res.page.id);
      return;
    }
    const insertIdx = selectedIndex >= 0 ? selectedIndex + 1 : orderedPages.length;
    const res = addColoringPage(data, kind, kind === 'illustration' ? (orderedMaterials[0]?.id || null) : null, insertIdx);
    commit(res.data);
    setSelectedIds([res.page.id]);
    setAnchorId(res.page.id);
  };

  const handleDeletePages = (ids: string[]) => {
    if (!ids.length) return;
    if (ids.length > 1) {
      const ok = window.confirm(tr(language, {
        ro: `Ștergi definitiv ${ids.length} pagini din compoziție? Ilustrațiile din bibliotecă rămân intacte.`,
        it: `Eliminare ${ids.length} pagine dalla composizione? Le illustrazioni in libreria restano intatte.`,
        en: `Delete ${ids.length} pages from composition? Library illustrations remain untouched.`,
      }));
      if (!ok) return;
    }
    let next = data;
    for (const id of ids) next = removeColoringPage(next, id);
    commit(next);
    setRowMenuPageId('');
  };

  const handlePlaceMaterialOnCurrent = (materialId: string) => {
    if (!selectedPage) {
      const res = addColoringPage(data, 'illustration', materialId);
      commit(res.data);
      setSelectedIds([res.page.id]);
      return;
    }
    if (selectedPage.kind === 'illustration' && selectedPage.materialId && selectedPage.materialId !== materialId) {
      const ok = window.confirm(tr(language, {
        ro: 'Înlocuiești ilustrația de pe pagina curentă? Poziția și scala pot fi anulate cu Undo (⌘Z).',
        it: 'Sostituire l’illustrazione sulla pagina corrente? Puoi annullare con Undo.',
        en: 'Replace the illustration on the current page? You can revert with Undo.',
      }));
      if (!ok) return;
    } else if (selectedPage.kind !== 'illustration') {
      const ok = window.confirm(tr(language, {
        ro: 'Convertești această pagină în pagină de ilustrație și plasezi imaginea aleasă?',
        it: 'Convertire questa pagina in illustrazione e inserire l’immagine scelta?',
        en: 'Convert this page to an illustration page and place the chosen artwork?',
      }));
      if (!ok) return;
    }
    commit(updateColoringPage(data, selectedPage.id, { kind: 'illustration', materialId, showPageNumber: true }));
  };

  // Compute real viewport Fit scale (in px per mm)
  const trimWmm = design.trimWidthUm / 1000;
  const trimHmm = design.trimHeightUm / 1000;
  const computeScalePxPerMm = () => {
    if (zoomMode !== 'fit') {
      // Document scale: 100% = 2.1 px/mm (~53% screen physical reference, distinct from Fit)
      return 2.1 * (zoomMode / 100);
    }
    const padX = 44;
    const padY = canvasViewportRef.current ? 66 : 116;
    const availW = Math.max(160, stageSize.w - padX);
    const availH = Math.max(160, stageSize.h - padY);
    const totalWmm = viewMode === 'spread' ? trimWmm * 2 + 8 : trimWmm;
    return Math.min(availW / Math.max(50, totalWmm), availH / Math.max(50, trimHmm));
  };
  const scalePxPerMm = computeScalePxPerMm();
  const effectiveZoomPct = Math.round((scalePxPerMm / 2.1) * 100);

  // Global pointer listeners for smooth direct canvas drag (illustration & text overlays)
  useEffect(() => {
    if (!liveArtDrag) return;
    const onMove = (e: PointerEvent) => {
      const dxMm = (e.clientX - liveArtDrag.startClientX) / Math.max(0.2, liveArtDrag.pxPerMm);
      const dyMm = (e.clientY - liveArtDrag.startClientY) / Math.max(0.2, liveArtDrag.pxPerMm);
      let nx = Math.round((liveArtDrag.origOffsetXMm + dxMm) * 2) / 2;
      let ny = Math.round((liveArtDrag.origOffsetYMm + dyMm) * 2) / 2;
      const snappedX = Math.abs(nx) <= 2;
      const snappedY = Math.abs(ny) <= 2;
      if (snappedX) nx = 0;
      if (snappedY) ny = 0;
      nx = Math.max(-60, Math.min(60, nx));
      ny = Math.max(-60, Math.min(60, ny));
      setLiveArtDrag((prev) => (prev ? { ...prev, currXMm: nx, currYMm: ny, snappedX, snappedY } : null));
    };
    const onUp = () => {
      const d = liveArtDrag;
      setLiveArtDrag(null);
      if (d.currXMm !== d.origOffsetXMm || d.currYMm !== d.origOffsetYMm) {
        commit(updateColoringPage(data, d.pageId, { offsetXMm: d.currXMm, offsetYMm: d.currYMm }));
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [liveArtDrag, data, commit]);

  useEffect(() => {
    if (!liveOverlayDrag) return;
    const onMove = (e: PointerEvent) => {
      const dxPct = (e.clientX - liveOverlayDrag.startClientX) / Math.max(20, liveOverlayDrag.usefulWPx);
      const dyPct = (e.clientY - liveOverlayDrag.startClientY) / Math.max(20, liveOverlayDrag.usefulHPx);
      let nx = Math.max(0.05, Math.min(0.95, liveOverlayDrag.origXPct + dxPct));
      const ny = Math.max(0.04, Math.min(0.96, liveOverlayDrag.origYPct + dyPct));
      const snappedCenterX = Math.abs(nx - 0.5) <= 0.018;
      if (snappedCenterX) nx = 0.5;
      setLiveOverlayDrag((prev) => (prev ? { ...prev, currXPct: nx, currYPct: ny, snappedCenterX } : null));
    };
    const onUp = () => {
      const d = liveOverlayDrag;
      setLiveOverlayDrag(null);
      if (Math.abs(d.currXPct - d.origXPct) > 0.001 || Math.abs(d.currYPct - d.origYPct) > 0.001) {
        commit(updateColoringTextOverlay(data, d.pageId, d.overlayId, {
          xPct: Math.round(d.currXPct * 1000) / 1000,
          yPct: Math.round(d.currYPct * 1000) / 1000,
        }));
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [liveOverlayDrag, data, commit]);

  const overlayFontStyle = (fontId: ColoringOverlayFontId): React.CSSProperties => {
    switch (fontId) {
      case 'serif-bold': return { fontFamily: 'Georgia, "Noto Serif", serif', fontWeight: 700, fontStyle: 'normal' };
      case 'serif-italic': return { fontFamily: 'Georgia, "Noto Serif", serif', fontWeight: 400, fontStyle: 'italic' };
      case 'sans': return { fontFamily: 'var(--font-ui, system-ui, sans-serif)', fontWeight: 400, fontStyle: 'normal' };
      case 'sans-bold': return { fontFamily: 'var(--font-ui, system-ui, sans-serif)', fontWeight: 700, fontStyle: 'normal' };
      default: return { fontFamily: 'Georgia, "Noto Serif", serif', fontWeight: 400, fontStyle: 'normal' };
    }
  };

  const renderPhysicalSheet = (page: ColoringBookPage, pageIdx: number, customScale?: number) => {
    const metrics = computeColoringPagePhysicalMetrics(page, data, design, pageIdx);
    const pxMm = customScale ?? scalePxPerMm;
    const widthPx = Math.max(60, Math.round(metrics.trimWidthMm * pxMm));
    const heightPx = Math.max(80, Math.round(metrics.trimHeightMm * pxMm));
    const usefulLeftPx = metrics.usefulXMm * pxMm;
    const usefulTopPx = metrics.usefulYMm * pxMm;
    const usefulWPx = metrics.usefulWidthMm * pxMm;
    const usefulHPx = metrics.usefulHeightMm * pxMm;
    const imgUrl = page.kind === 'illustration' ? getMaterialPreviewUrl(page.materialId) : null;
    const mat = page.materialId ? data.materials.find((m) => m.id === page.materialId) : null;
    const isSelected = selectedIds.includes(page.id);
    const isThumb = customScale !== undefined;
    const activeArtDrag = !isThumb && liveArtDrag?.pageId === page.id ? liveArtDrag : null;
    const artXMm = activeArtDrag ? activeArtDrag.currXMm : page.offsetXMm;
    const artYMm = activeArtDrag ? activeArtDrag.currYMm : page.offsetYMm;

    return (
      <div key={page.id} className="desk-coloring-sheet-outer">
        <div
          className={`desk-coloring-phys-page${isSelected && !isThumb ? ' is-selected' : ''}`}
          style={{ width: widthPx, height: heightPx }}
          onClick={(e) => selectPage(page.id, e)}
        >
          {showGuides && !isThumb && (
            <div
              className="desk-coloring-phys-guide"
              style={{ left: usefulLeftPx, top: usefulTopPx, width: usefulWPx, height: usefulHPx }}
            />
          )}

          {/* Snap-to-center guides while dragging */}
          {!isThumb && (activeArtDrag?.snappedX || (liveOverlayDrag?.pageId === page.id && liveOverlayDrag.snappedCenterX)) && (
            <div
              className="desk-coloring-snap-line is-vertical"
              style={{ left: usefulLeftPx + usefulWPx / 2, top: usefulTopPx, height: usefulHPx }}
            />
          )}
          {!isThumb && activeArtDrag?.snappedY && (
            <div
              className="desk-coloring-snap-line is-horizontal"
              style={{ left: usefulLeftPx, top: usefulTopPx + usefulHPx / 2, width: usefulWPx }}
            />
          )}

          <div
            className={`desk-coloring-phys-safe is-border-${page.borderStyle}`}
            style={{ left: usefulLeftPx, top: usefulTopPx, width: usefulWPx, height: usefulHPx }}
          >
            {page.kind === 'blank' ? (
              // Pure unmarked white paper (editor purpose label is strictly outside the sheet!)
              null
            ) : page.kind === 'title' ? (
              <div className="desk-coloring-phys-title" style={{ textAlign: page.textAlign || 'center' }}>
                <h2 style={{ fontSize: isThumb ? '0.45rem' : `${Math.max(12, (page.fontSizePt || 24) * 0.72)}px` }}>
                  {page.caption || project.title}
                </h2>
                {(page.subtitle || project.author) && (
                  <p style={{ fontSize: isThumb ? '0.35rem' : '0.82rem' }}>{page.subtitle || project.author}</p>
                )}
                {!isThumb && (
                  <div className="desk-coloring-belongs-box">
                    <span>{tr(language, { ro: 'Această carte aparține lui:', it: 'Questo libro appartiene a:', en: 'This book belongs to:' })}</span>
                    <i />
                  </div>
                )}
              </div>
            ) : isColorTestPageKind(page.kind) ? (
              <div className="desk-coloring-phys-colortest">
                <h3 style={{ fontSize: isThumb ? '0.4rem' : '1.05rem' }}>
                  {page.caption || tr(language, { ro: 'Pagină test de culori', it: 'Pagina test colori', en: 'Color Test Page' })}
                </h3>
                {!isThumb && (
                  <p>{page.subtitle || tr(language, { ro: 'Testează aici markerele și creioanele înainte de a colora.', it: 'Prova qui pennarelli e matite.', en: 'Test your markers and pencils here.' })}</p>
                )}
                <div
                  className="desk-coloring-swatch-grid"
                  style={{ gridTemplateColumns: `repeat(${(page.colorTestSwatches || 16) <= 12 ? 3 : 4}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: Math.max(6, Math.min(36, page.colorTestSwatches || 16)) }, (_, si) => (
                    <div key={si} className="desk-coloring-swatch-cell">
                      <span className={`desk-coloring-swatch-box is-${page.colorTestShape || 'rounded'}`} />
                      {!isThumb && <i />}
                    </div>
                  ))}
                </div>
              </div>
            ) : isSpecialTextPageKind(page.kind) ? (
              <div
                className="desk-coloring-phys-special"
                style={{
                  textAlign: page.textAlign || 'left',
                  fontSize: isThumb ? '0.35rem' : `${Math.max(9, (page.fontSizePt || 12) * 0.9)}px`,
                }}
              >
                {page.caption && <h3>{page.caption}</h3>}
                {page.subtitle && <h4>{page.subtitle}</h4>}
                {page.bodyText && <p>{page.bodyText}</p>}
              </div>
            ) : (
              <div className="desk-coloring-phys-art-wrap">
                {page.captionPosition === 'top' && page.caption && !isThumb && (
                  <div className="desk-coloring-phys-caption">{page.caption}</div>
                )}
                <div
                  className={`desk-coloring-phys-art-box${!isThumb && imgUrl ? ' is-draggable' : ''}`}
                  onPointerDown={(e) => {
                    if (isThumb || !imgUrl || e.button !== 0) return;
                    e.stopPropagation();
                    selectPage(page.id);
                    setSelectedOverlayId('');
                    setLiveArtDrag({
                      pageId: page.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origOffsetXMm: page.offsetXMm,
                      origOffsetYMm: page.offsetYMm,
                      pxPerMm: pxMm,
                      currXMm: page.offsetXMm,
                      currYMm: page.offsetYMm,
                      snappedX: page.offsetXMm === 0,
                      snappedY: page.offsetYMm === 0,
                    });
                  }}
                >
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={mat?.label || ''}
                      style={{
                        objectFit: page.fitMode,
                        transform: `translate(${artXMm * pxMm}px, ${artYMm * pxMm}px) rotate(${page.rotationDeg || 0}deg) scale(${page.scalePct / 100})`,
                      }}
                      draggable={false}
                    />
                  ) : !isThumb ? (
                    <span className="desk-coloring-phys-empty-art">{tr(language, { ro: 'Alege o ilustrație din tab-ul Bibliotecă', it: 'Scegli un’illustrazione dalla Libreria', en: 'Choose artwork in Library tab' })}</span>
                  ) : null}
                </div>
                {page.captionPosition === 'bottom' && page.caption && !isThumb && (
                  <div className="desk-coloring-phys-caption">{page.caption}</div>
                )}
              </div>
            )}

            {/* Free-positioned vector text overlays (draggable directly on canvas!) */}
            {page.kind !== 'blank' && page.textOverlays && page.textOverlays.length > 0 && page.textOverlays.map((ov) => {
              const activeOvDrag = !isThumb && liveOverlayDrag?.pageId === page.id && liveOverlayDrag.overlayId === ov.id ? liveOverlayDrag : null;
              const xPct = activeOvDrag ? activeOvDrag.currXPct : ov.xPct;
              const yPct = activeOvDrag ? activeOvDrag.currYPct : ov.yPct;
              const fontPx = Math.max(isThumb ? 5 : 8, Math.round((ov.fontSizePt / 2.8346) * pxMm));
              const isOvSelected = !isThumb && selectedOverlayId === ov.id;
              return (
                <div
                  key={ov.id}
                  className={`desk-coloring-text-overlay is-backdrop-${ov.backdrop}${isOvSelected ? ' is-selected' : ''}`}
                  style={{
                    left: `${xPct * 100}%`,
                    top: `${yPct * 100}%`,
                    fontSize: `${fontPx}px`,
                    textAlign: ov.align,
                    ...overlayFontStyle(ov.fontId),
                  }}
                  onPointerDown={(e) => {
                    if (isThumb || e.button !== 0) return;
                    e.stopPropagation();
                    selectPage(page.id);
                    setSelectedOverlayId(ov.id);
                    setInspectorTab('props');
                    setLiveOverlayDrag({
                      pageId: page.id,
                      overlayId: ov.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origXPct: ov.xPct,
                      origYPct: ov.yPct,
                      usefulWPx,
                      usefulHPx,
                      currXPct: ov.xPct,
                      currYPct: ov.yPct,
                      snappedCenterX: Math.abs(ov.xPct - 0.5) <= 0.018,
                    });
                  }}
                >
                  {ov.text}
                </div>
              );
            })}
          </div>

          {page.showPageNumber && page.kind !== 'blank' && !isThumb && (
            <span className="desk-coloring-phys-num">{metrics.pageNumber}</span>
          )}
        </div>

        {!isThumb && (
          <div className="desk-coloring-sheet-meta">
            <span>p.{metrics.pageNumber} · {metrics.parity === 'recto' ? 'Recto' : 'Verso'}</span>
            <b>{pageRoleLabel(page)}</b>
          </div>
        )}
      </div>
    );
  };

  const preflightLabel = (f: ColoringPreflightFinding): string => {
    switch (f.code) {
      case 'NO_PAGES': return tr(language, { ro: 'Nicio pagină fizică compusă.', it: 'Nessuna pagina fisica.', en: 'No physical pages composed.' });
      case 'EMPTY_ILLUSTRATION_PAGE': return tr(language, { ro: `Pagini ilustrație goale: ${f.pageNumbers?.join(', ')}`, it: `Pagine vuote: ${f.pageNumbers?.join(', ')}`, en: `Unassigned illustration pages: ${f.pageNumbers?.join(', ')}` });
      case 'LOW_EFFECTIVE_PPI': return tr(language, { ro: `PPI efectiv sub 250 pe p.${f.pageNumbers?.join(', ')} (min ~${f.minPpi} PPI)`, it: `PPI < 250 su p.${f.pageNumbers?.join(', ')}`, en: `Effective PPI < 250 on p.${f.pageNumbers?.join(', ')} (min ~${f.minPpi})` });
      case 'ODD_PAGE_COUNT': return tr(language, { ro: `Număr impar de pagini (${f.count}).`, it: `Pagine dispari (${f.count}).`, en: `Odd page count (${f.count}).` });
      case 'BELOW_KDP_MIN_PAGES': return tr(language, { ro: `${f.count} pagini fizice (minim KDP: 24).`, it: `${f.count} pagine (min KDP: 24).`, en: `${f.count} physical pages (KDP min: 24).` });
      case 'ORPHAN_GENERATED_BLANK': return tr(language, { ro: `Pagini de protecție orfane: p.${f.pageNumbers?.join(', ')}`, it: `Protezione orfane: p.${f.pageNumbers?.join(', ')}`, en: `Orphan protection blanks: p.${f.pageNumbers?.join(', ')}` });
      case 'DUPLICATE_ASSET_USAGE': return tr(language, { ro: `Aceeași ilustrație folosită pe p.${f.pageNumbers?.join(', ')}`, it: `Illustrazione ripetuta su p.${f.pageNumbers?.join(', ')}`, en: `Same artwork used on p.${f.pageNumbers?.join(', ')}` });
      case 'SPECIAL_PAGE_TEXT_OVERFLOW': return tr(language, { ro: `Text depășit pe paginile speciale p.${f.pageNumbers?.join(', ')}`, it: `Testo in eccesso su p.${f.pageNumbers?.join(', ')}`, en: `Special page text overflow on p.${f.pageNumbers?.join(', ')}` });
      case 'MANUAL_BLANK_ON_RECTO': return tr(language, { ro: `Pagină albă manuală pe Recto: p.${f.pageNumbers?.join(', ')}`, it: `Bianca manuale su Recto: p.${f.pageNumbers?.join(', ')}`, en: `Manual blank on Recto: p.${f.pageNumbers?.join(', ')}` });
      case 'ILLUSTRATION_OUTSIDE_SAFE_AREA': return tr(language, { ro: `Ilustrație extinsă spre margine (fără bleed KDP 3,175 mm) pe p.${f.pageNumbers?.join(', ')}`, it: `Illustrazione vicina al bordo (senza bleed) su p.${f.pageNumbers?.join(', ')}`, en: `Artwork extends near edge without bleed on p.${f.pageNumbers?.join(', ')}` });
      case 'DANGLING_CHAPTER_REF': return tr(language, { ro: `Referințe invalide la capitol pe p.${f.pageNumbers?.join(', ')}`, it: `Riferimenti capitolo non validi su p.${f.pageNumbers?.join(', ')}`, en: `Dangling chapter references on p.${f.pageNumbers?.join(', ')}` });
      case 'NON_CONTIGUOUS_CHAPTER': return tr(language, { ro: `Capitolul „${f.chapterName || ''}” are pagini necontigue.`, it: `Il capitolo “${f.chapterName || ''}” non è contiguo.`, en: `Chapter “${f.chapterName || ''}” has non-contiguous pages.` });
      case 'CROSS_CHAPTER_PROTECTION_PAIR': return tr(language, { ro: `Pagini de protecție verso aflate în alt capitol față de ilustrația lor: p.${f.pageNumbers?.join(', ')}`, it: `Pagine di protezione in capitolo diverso su p.${f.pageNumbers?.join(', ')}`, en: `Protection verso crosses chapter boundary on p.${f.pageNumbers?.join(', ')}` });
      case 'CHAPTER_RECTO_POLICY_UNMET': return tr(language, { ro: `Capitolul „${f.chapterName || ''}” dorește început pe Recto, dar începe pe p.${f.pageNumbers?.[0]} (Verso).`, it: `“${f.chapterName || ''}” richiede Recto ma inizia a p.${f.pageNumbers?.[0]}.`, en: `Chapter “${f.chapterName || ''}” prefers Recto start but begins on p.${f.pageNumbers?.[0]} (Verso).` });
      case 'EMPTY_PLANNED_CHAPTER': return tr(language, { ro: `Capitol planificat gol (0 pagini fizice): „${f.chapterName || ''}”.`, it: `Capitolo pianificato vuoto: “${f.chapterName || ''}”.`, en: `Empty planned chapter (0 physical pages): “${f.chapterName || ''}”.` });
      case 'MISSING_CHAPTER_OPENING': return tr(language, { ro: `Pagina de deschidere configurată pentru „${f.chapterName || ''}” lipsește.`, it: `Pagina apertura mancante per “${f.chapterName || ''}”.`, en: `Configured opening page for “${f.chapterName || ''}” is missing.` });
      case 'COLOR_SPACE_NOTE': return tr(language, { ro: 'PDF 1.7 RGB/Grayscale (fără CMYK/PDF-X).', it: 'PDF 1.7 RGB/Grigi.', en: 'PDF 1.7 RGB/Grayscale (no CMYK/PDF-X).' });
      case 'EXTERNAL_PRINTER_NOT_RUN': return tr(language, { ro: 'Validare tipografie externă neexecutată.', it: 'Validazione esterna non eseguita.', en: 'External printer validation not run.' });
    }
  };

  const preflightAlertCount = preflight.blockers.length + preflight.warnings.length;

  return (
    <section className="desk-coloring-studio" onClick={() => { if (rowMenuPageId) setRowMenuPageId(''); }}>
      {/* Compact Project Bar */}
      <header className="desk-coloring-head">
        <div className="desk-coloring-head-title">
          <h1>{project.title}</h1>
          <small>{summaryCounts.total} {tr(language, { ro: 'pagini', it: 'pagine', en: 'pages' })} · {saveStateLabel}</small>
        </div>

        <div className="desk-coloring-head-actions">
          <div className="desk-coloring-mode-pills" role="tablist" aria-label={tr(language, { ro: 'Mod vizualizare', it: 'Modalità vista', en: 'View mode' })}>
            <button type="button" role="tab" aria-selected={viewMode === 'chapters'} className={viewMode === 'chapters' ? 'is-active' : ''} onClick={() => setViewMode('chapters')}>
              <Folder size={13} />{tr(language, { ro: 'Capitole', it: 'Capitoli', en: 'Chapters' })}
              {orderedChapters.length > 0 && <b className="desk-coloring-pill-count">{orderedChapters.length}</b>}
            </button>
            <button type="button" role="tab" aria-selected={viewMode === 'single'} className={viewMode === 'single' ? 'is-active' : ''} onClick={() => setViewMode('single')}>
              {tr(language, { ro: 'Pagină', it: 'Pagina', en: 'Page' })}
            </button>
            <button type="button" role="tab" aria-selected={viewMode === 'spread'} className={viewMode === 'spread' ? 'is-active' : ''} onClick={() => setViewMode('spread')}>
              <BookOpen size={13} />{tr(language, { ro: 'Deschidere', it: 'Doppia', en: 'Spread' })}
            </button>
            <button type="button" role="tab" aria-selected={viewMode === 'storyboard'} className={viewMode === 'storyboard' ? 'is-active' : ''} onClick={() => setViewMode('storyboard')}>
              <Grid size={13} />Storyboard
            </button>
          </div>

          <span className="desk-coloring-vdiv" aria-hidden="true" />

          <button type="button" className="desk-coloring-ghost-btn" onClick={() => setSmartVersoOpen(true)}>
            <Sparkles size={13} />Smart Verso
          </button>
          <button type="button" className={`desk-coloring-ghost-btn${preflight.blockers.length ? ' is-warn-btn' : ''}`} onClick={() => setPreflightOpen(true)}>
            <ShieldCheck size={13} />{tr(language, { ro: 'Verifică', it: 'Verifica', en: 'Check' })}
            {preflightAlertCount > 0 && <b className="desk-coloring-pill-count">{preflightAlertCount}</b>}
          </button>
          {onGoToFormat && (
            <button type="button" className="desk-coloring-ghost-btn" onClick={onGoToFormat}>
              <Ruler size={13} />{tr(language, { ro: 'Format carte', it: 'Formato', en: 'Book format' })}
            </button>
          )}

          <span className="desk-coloring-vdiv" aria-hidden="true" />

          <div className="desk-coloring-icon-pair">
            <button type="button" className="sp-icon-btn" disabled={!undoStack.length} title="Undo (⌘Z)" onClick={undo}><Undo2 size={14} /></button>
            <button type="button" className="sp-icon-btn" disabled={!redoStack.length} title="Redo (⌘⇧Z)" onClick={redo}><Redo2 size={14} /></button>
          </div>
          <button type="button" className="sp-icon-btn" aria-label="Toggle left panel" onClick={() => setCollapsed((c) => ({ ...c, left: !c.left }))}>
            {collapsed.left ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
          <button type="button" className="sp-icon-btn" aria-label="Toggle right inspector" onClick={() => setCollapsed((c) => ({ ...c, right: !c.right }))}>
            {collapsed.right ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
          </button>
        </div>
      </header>

      <div className={`desk-coloring-body${collapsed.left ? ' is-left-collapsed' : ''}${collapsed.right ? ' is-right-collapsed' : ''}`}>
        {/* Left Panel: Page List */}
        {!collapsed.left && (
          <aside className="desk-coloring-sidebar" aria-label={tr(language, { ro: 'Listă pagini', it: 'Elenco pagine', en: 'Page list' })}>
            <div className="desk-coloring-col-head" style={{ borderTop: 0, paddingTop: 2 }}>
              <strong>{tr(language, { ro: `Pagini (${orderedPages.length})`, it: `Pagine (${orderedPages.length})`, en: `Pages (${orderedPages.length})` })}</strong>
              <div className="desk-coloring-add-menu-wrap">
                <button type="button" className="sp-btn is-sm is-primary" onClick={(e) => { e.stopPropagation(); setAddMenuOpen((v) => !v); }}>
                  <Plus size={12} />{tr(language, { ro: 'Adaugă', it: 'Aggiungi', en: 'Add' })}
                </button>
                {addMenuOpen && (
                  <div className="desk-coloring-pop-menu is-right" role="menu" onClick={(e) => e.stopPropagation()}>
                    <button type="button" role="menuitem" onClick={() => handleAddPageKind('illustration')}><ImagePlus size={13} />{tr(language, { ro: 'Pagină ilustrație', it: 'Pagina illustrazione', en: 'Illustration page' })}</button>
                    <button type="button" role="menuitem" onClick={() => handleAddPageKind('blank')}><FileText size={13} />{tr(language, { ro: 'Pagină albă manuală', it: 'Pagina bianca manuale', en: 'Manual blank page' })}</button>
                    <button type="button" role="menuitem" onClick={() => handleAddPageKind('title')}><BookOpen size={13} />{tr(language, { ro: 'Pagină titlu', it: 'Frontespizio', en: 'Title page' })}</button>
                    <button type="button" role="menuitem" onClick={() => handleAddPageKind('copyright')}><FileText size={13} />{tr(language, { ro: 'Drepturi de autor', it: 'Copyright', en: 'Copyright page' })}</button>
                    <button type="button" role="menuitem" onClick={() => handleAddPageKind('dedication')}><FileText size={13} />{tr(language, { ro: 'Dedicație', it: 'Dedica', en: 'Dedication page' })}</button>
                    <button type="button" role="menuitem" onClick={() => handleAddPageKind('instructions')}><FileText size={13} />{tr(language, { ro: 'Instrucțiuni', it: 'Istruzioni', en: 'Instructions page' })}</button>
                    <button type="button" role="menuitem" onClick={() => handleAddPageKind('color-test')}><Grid size={13} />{tr(language, { ro: 'Test de culori (grilă)', it: 'Pagina test colori', en: 'Color test page' })}</button>
                  </div>
                )}
              </div>
            </div>

            {orderedChapters.length > 0 && (
              <div className="desk-coloring-seg" style={{ flex: '0 0 auto' }}>
                <button type="button" className={navTreeMode === 'tree' ? 'is-active' : ''} onClick={() => setNavTreeMode('tree')}>
                  {tr(language, { ro: 'Pe capitole', it: 'Capitoli', en: 'By chapter' })}
                </button>
                <button type="button" className={navTreeMode === 'flat' ? 'is-active' : ''} onClick={() => setNavTreeMode('flat')}>
                  {tr(language, { ro: 'Listă plată', it: 'Lista piatta', en: 'All pages' })}
                </button>
              </div>
            )}

            <div className="desk-coloring-col-list">
              {navTreeMode === 'tree' && orderedChapters.length > 0 ? (
                bookBlocks.map((blk) => {
                  const isCh = blk.kind === 'chapter';
                  const chId = isCh ? blk.chapter.id : blk.blockId;
                  const isCollapsed = Boolean(collapsedChapterIds[chId]);
                  const title = isCh ? blk.chapter.name : tr(language, { ro: 'Fără capitol', it: 'Senza capitolo', en: 'Unassigned' });
                  const rangeStr = blk.startPageNumber && blk.endPageNumber
                    ? (blk.startPageNumber === blk.endPageNumber ? `p.${blk.startPageNumber}` : `p.${blk.startPageNumber}–${blk.endPageNumber}`)
                    : '0 p.';
                  return (
                    <div key={blk.blockId} className="desk-coloring-tree-group">
                      <button
                        type="button"
                        className={`desk-coloring-tree-head${isCh && selectedChapterId === blk.chapter.id ? ' is-selected' : ''}`}
                        onClick={() => {
                          setCollapsedChapterIds((prev) => ({ ...prev, [chId]: !prev[chId] }));
                          if (isCh) setSelectedChapterId(blk.chapter.id);
                        }}
                      >
                        {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                        <span className="desk-coloring-tree-title">{title}</span>
                        <small>{rangeStr}</small>
                      </button>
                      {!isCollapsed && (
                        blk.pages.length === 0 ? (
                          <div className="desk-coloring-tree-empty">{tr(language, { ro: 'Capitol gol (0 pagini)', it: 'Capitolo vuoto', en: 'Empty chapter' })}</div>
                        ) : (
                          blk.pages.map(({ page: p, globalIndex: idx, localIndex }) => {
                            const imgUrl = p.kind === 'illustration' ? getMaterialPreviewUrl(p.materialId) : null;
                            const parity = (idx + 1) % 2 === 1 ? 'R' : 'V';
                            const isSelected = selectedIds.includes(p.id);
                            return (
                              <div key={p.id} className={`desk-coloring-col-row${isSelected ? ' is-active' : ''}`}>
                                <button
                                  type="button"
                                  className="desk-coloring-film-item"
                                  onClick={(e) => {
                                    selectPage(p.id, e);
                                    if (viewMode === 'chapters') setViewMode('single');
                                  }}
                                >
                                  <div className="desk-coloring-list-thumb">
                                    {imgUrl ? <img src={imgUrl} alt="" loading="lazy" /> : <span className="desk-coloring-thumb-glyph">{p.kind === 'blank' ? '□' : 'T'}</span>}
                                  </div>
                                  <div className="desk-coloring-film-meta">
                                    <span><b>{String(idx + 1).padStart(2, '0')}</b> <em>{parity}·#{localIndex}</em> {pageRoleLabel(p)}</span>
                                  </div>
                                </button>
                              </div>
                            );
                          })
                        )
                      )}
                    </div>
                  );
                })
              ) : (
                orderedPages.map((p, idx) => {
                const imgUrl = p.kind === 'illustration' ? getMaterialPreviewUrl(p.materialId) : null;
                const parity = (idx + 1) % 2 === 1 ? 'R' : 'V';
                const isSelected = selectedIds.includes(p.id);
                const roleTag = p.kind === 'blank' ? (getBlankRole(p) === 'manual' ? tr(language, { ro: 'Manual', it: 'Manuale', en: 'Manual' }) : tr(language, { ro: 'Protecție', it: 'Protezione', en: 'Protect' })) : null;
                return (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={() => setDragPageId(p.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragPageId) {
                        const moving = selectedIds.includes(dragPageId) ? selectedIds : [dragPageId];
                        commit(reorderColoringPagesWithPairs(data, moving, p.id, keepPairsTogether));
                      }
                      setDragPageId('');
                    }}
                    className={`desk-coloring-col-row${isSelected ? ' is-active' : ''}`}
                  >
                    <button type="button" className="desk-coloring-film-item" onClick={(e) => selectPage(p.id, e)}>
                      <div className="desk-coloring-list-thumb">
                        {imgUrl ? <img src={imgUrl} alt="" loading="lazy" /> : <span className="desk-coloring-thumb-glyph">{p.kind === 'blank' ? '□' : 'T'}</span>}
                      </div>
                      <div className="desk-coloring-film-meta">
                        <span><b>{String(idx + 1).padStart(2, '0')}</b> <em>{parity}</em> {pageRoleLabel(p)}</span>
                        {roleTag && <small>{roleTag}</small>}
                      </div>
                    </button>

                    <div className="desk-coloring-row-menu-wrap" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="sp-icon-btn"
                        aria-label={tr(language, { ro: 'Acțiuni pagină', it: 'Azioni pagina', en: 'Page actions' })}
                        onClick={() => setRowMenuPageId((curr) => (curr === p.id ? '' : p.id))}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                      {rowMenuPageId === p.id && (
                        <div className="desk-coloring-pop-menu is-right" role="menu">
                          <button type="button" role="menuitem" disabled={idx === 0} onClick={() => { commit(reorderColoringPagesWithPairs(data, [p.id], orderedPages[idx - 1].id, keepPairsTogether)); setRowMenuPageId(''); }}><ArrowUp size={12} />{tr(language, { ro: 'Mută sus', it: 'Sposta su', en: 'Move up' })}</button>
                          <button type="button" role="menuitem" disabled={idx === orderedPages.length - 1} onClick={() => { commit(reorderColoringPagesWithPairs(data, [p.id], orderedPages[idx + 1].id, keepPairsTogether)); setRowMenuPageId(''); }}><ArrowDown size={12} />{tr(language, { ro: 'Mută jos', it: 'Sposta giù', en: 'Move down' })}</button>
                          <button type="button" role="menuitem" onClick={() => { const res = duplicateColoringPagesWithPairs(data, [p.id], keepPairsTogether); commit(res.data); if (res.duplicatedIds[0]) setSelectedIds(res.duplicatedIds); setRowMenuPageId(''); }}><Copy size={12} />{tr(language, { ro: 'Duplică', it: 'Duplica', en: 'Duplicate' })}</button>
                          <button type="button" role="menuitem" className="is-danger" onClick={() => handleDeletePages([p.id])}><Trash2 size={12} />{tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Delete' })}</button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }))}
              {!orderedPages.length && orderedChapters.length === 0 && (
                <p className="desk-coloring-hint">{tr(language, { ro: 'Nu există pagini încă. Folosește + Adaugă sau generează din ilustrații.', it: 'Nessuna pagina ancora.', en: 'No pages yet. Click Add or build from illustrations.' })}</p>
              )}
            </div>

            <div className="desk-coloring-sidebar-foot">
              <label className="desk-coloring-check-row" title={tr(language, { ro: 'Mută și duplică automat pagina de protecție generată împreună cu ilustrația ei.', it: 'Mantieni insieme illustrazione e protezione generata.', en: 'Keep generated protection blank attached to its illustration during move/duplicate.' })}>
                <input type="checkbox" checked={keepPairsTogether} onChange={(e) => setKeepPairsTogether(e.target.checked)} />
                <span><Link2 size={11} style={{ verticalAlign: -1, marginRight: 3 }} />{tr(language, { ro: 'Păstrează perechea de protecție', it: 'Mantieni coppia protezione', en: 'Keep protection pair' })}</span>
              </label>
              {orderedMaterials.length > 0 && orderedPages.length === 0 && (
                <button
                  type="button"
                  className="sp-btn is-sm is-primary"
                  onClick={() => {
                    const next = populatePagesFromMaterials(data, orderedMaterials.map((m) => m.id), { singleSided: true, includeTitlePage: true, titleText: project.title });
                    commit(next);
                    if (next.pages?.[0]) setSelectedIds([next.pages[0].id]);
                  }}
                >
                  <Sparkles size={13} />{tr(language, { ro: `Generează din ${orderedMaterials.length} ilustrații`, it: `Genera da ${orderedMaterials.length} illustrazioni`, en: `Build from ${orderedMaterials.length} illustrations` })}
                </button>
              )}
            </div>
          </aside>
        )}

        {/* Central Stage: Chapters / Page / Spread / Storyboard */}
        <main className="desk-coloring-workshop-stage" ref={stageRef}>
          {viewMode === 'chapters' ? (
            <ColoringChaptersOverview
              data={data}
              language={language}
              selectedChapterId={activeChapter?.id || ''}
              getMaterialPreviewUrl={getMaterialPreviewUrl}
              onSelectChapter={(cid) => setSelectedChapterId(cid)}
              onCreateChapter={(name) => {
                const res = createColoringChapter(data, { name, status: 'planned' });
                commit(res.data);
                setSelectedChapterId(res.chapter.id);
                setNavTreeMode('tree');
              }}
              onCreateFromUnassigned={(name, pageIds) => {
                const res = createChapterFromPages(data, name, pageIds, { status: 'in-progress' });
                commit(res.data);
                setSelectedChapterId(res.chapter.id);
                setNavTreeMode('tree');
              }}
              onOpenChapterInPage={(cid) => {
                const first = orderedPages.find((p) => p.chapterId === cid);
                if (first) {
                  setSelectedIds([first.id]);
                  setAnchorId(first.id);
                  setViewMode('single');
                }
              }}
              onOpenChapterInStoryboard={(cid) => {
                setSbScope(cid);
                setViewMode('storyboard');
              }}
              onAddPageToChapter={(cid) => {
                const res = addPageToColoringChapter(data, cid, 'illustration', orderedMaterials[0]?.id || null, { position: 'end' });
                commit(res.data);
                setSelectedChapterId(cid);
                setSelectedIds([res.page.id]);
              }}
              onOpenReorderModal={() => setReorderModalOpen(true)}
              onOpenExportProof={() => {
                if (onGoToExport) onGoToExport();
              }}
              onDeleteChapter={(cid, mode) => {
                const sum = summarizeColoringChapter(data, cid);
                const ok = window.confirm(
                  mode === 'delete-with-pages'
                    ? tr(language, {
                        ro: `Ștergi capitolul împreună cu cele ${sum.totalPages} pagini? Ilustrațiile din bibliotecă rămân intacte.`,
                        it: `Eliminare il capitolo e le sue ${sum.totalPages} pagine?`,
                        en: `Delete chapter and its ${sum.totalPages} pages? Library assets remain untouched.`,
                      })
                    : tr(language, {
                        ro: `Elimini capitolul și păstrezi cele ${sum.totalPages} pagini în exact aceleași poziții ca nealocate?`,
                        it: `Rimuovere il capitolo mantenendo le ${sum.totalPages} pagine non assegnate?`,
                        en: `Remove chapter and keep all ${sum.totalPages} pages in their exact physical positions as unassigned?`,
                      }),
                );
                if (!ok) return;
                commit(deleteColoringChapter(data, cid, mode));
              }}
            />
          ) : orderedPages.length === 0 ? (
            <div className="desk-coloring-empty">
              <Layers size={36} />
              <h2>{tr(language, { ro: 'Compune paginile cărții de colorat.', it: 'Componi le pagine del libro da colorare.', en: 'Compose your coloring book pages.' })}</h2>
              <p>{tr(language, { ro: 'Adaugă pagini manual sau generează un plan fizic din ilustrațiile importate, cu pagini de protecție pe verso.', it: 'Aggiungi pagine manualmente o genera il piano fisico dalle illustrazioni importate.', en: 'Add pages manually or build a physical page plan from your imported illustrations with protection versos.' })}</p>
              <div className="desk-coloring-empty-actions">
                {orderedMaterials.length > 0 ? (
                  <button
                    type="button"
                    className="sp-btn is-primary"
                    onClick={() => {
                      const next = populatePagesFromMaterials(data, orderedMaterials.map((m) => m.id), { singleSided: true, includeTitlePage: true, titleText: project.title });
                      commit(next);
                      if (next.pages?.[0]) setSelectedIds([next.pages[0].id]);
                    }}
                  >
                    <Sparkles size={15} />{tr(language, { ro: `Generează pagini (${orderedMaterials.length} ilustrații)`, it: `Genera pagine (${orderedMaterials.length})`, en: `Build pages (${orderedMaterials.length} illustrations)` })}
                  </button>
                ) : (
                  <button type="button" className="sp-btn is-primary" onClick={onGoToMaterials}>
                    <ImagePlus size={15} />{tr(language, { ro: 'Importă ilustrații', it: 'Importa illustrazioni', en: 'Import illustrations' })}
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'storyboard' ? (
            <div className="desk-coloring-storyboard">
              <div className="desk-coloring-sb-bar">
                <div className="desk-coloring-mode-pills">
                  {([
                    ['all', tr(language, { ro: 'Toate', it: 'Tutte', en: 'All' })],
                    ['illustration', tr(language, { ro: 'Ilustrații', it: 'Illustrazioni', en: 'Art' })],
                    ['blank', tr(language, { ro: 'Albe', it: 'Bianche', en: 'Blank' })],
                    ['special', tr(language, { ro: 'Speciale', it: 'Speciali', en: 'Special' })],
                    ['selected', `${tr(language, { ro: 'Selectate', it: 'Selezionate', en: 'Selected' })} (${selectedIds.length})`],
                  ] as Array<[StoryboardFilter, string]>).map(([f, lbl]) => (
                    <button key={f} type="button" className={sbFilter === f ? 'is-active' : ''} onClick={() => setSbFilter(f)}>{lbl}</button>
                  ))}
                </div>
                <div className="desk-coloring-sb-right">
                  {orderedChapters.length > 0 && (
                    <SapiraSelect
                      value={sbScope}
                      ariaLabel={tr(language, { ro: 'Filtru capitol', it: 'Filtro capitolo', en: 'Chapter scope' })}
                      className="is-compact is-auto"
                      options={[
                        { value: 'all', label: tr(language, { ro: 'Toată cartea', it: 'Tutto il libro', en: 'Whole book' }) },
                        ...orderedChapters.map((c) => ({ value: c.id, label: c.name })),
                        { value: 'unassigned', label: tr(language, { ro: 'Fără capitol', it: 'Senza capitolo', en: 'Unassigned' }) },
                      ]}
                      onChange={(v) => setSbScope(v)}
                    />
                  )}
                  <div className="desk-coloring-mode-pills">
                    {(['sm', 'md', 'lg'] as StoryboardDensity[]).map((d) => (
                      <button key={d} type="button" className={sbDensity === d ? 'is-active' : ''} onClick={() => setSbDensity(d)}>{d.toUpperCase()}</button>
                    ))}
                  </div>
                  <button type="button" className="sp-btn is-sm" onClick={() => setSelectedIds(filteredStoryboardPages.map((x) => x.page.id))}>
                    {tr(language, { ro: 'Selectează tot', it: 'Seleziona tutto', en: 'Select all' })}
                  </button>
                </div>
              </div>

              {selectedIds.length > 0 && (
                <div className="desk-coloring-bulk-bar">
                  <strong>{selectedIds.length} {tr(language, { ro: 'selectate', it: 'selezionate', en: 'selected' })}</strong>
                  <button type="button" className="sp-btn is-sm" onClick={() => setBatchOpen(true)}><Sliders size={13} />{tr(language, { ro: 'Compoziție în masă', it: 'Composizione batch', en: 'Batch compose' })}</button>
                  <button type="button" className="sp-btn is-sm" onClick={() => { const res = duplicateColoringPagesWithPairs(data, selectedIds, keepPairsTogether); commit(res.data); if (res.duplicatedIds.length) setSelectedIds(res.duplicatedIds); }}><Copy size={13} />{tr(language, { ro: 'Duplică', it: 'Duplica', en: 'Duplicate' })}</button>
                  <button type="button" className="sp-btn is-sm desk-scan-danger-btn" onClick={() => handleDeletePages(selectedIds)}><Trash2 size={13} />{tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Delete' })}</button>
                  {sbFilter !== 'all' && <small className="desk-coloring-hint">{tr(language, { ro: 'Reordonarea prin drag este dezactivată când un filtru este activ.', it: 'Trascinamento disattivato con filtro attivo.', en: 'Drag reorder disabled while filtered.' })}</small>}
                </div>
              )}

              <div className={`desk-coloring-sb-grid is-${sbDensity}`}>
                {filteredStoryboardPages.map(({ page, index }) => {
                  const isSel = selectedIds.includes(page.id);
                  const thumbScale = sbDensity === 'sm' ? 0.48 : sbDensity === 'lg' ? 0.85 : 0.65;
                  return (
                    <article
                      key={page.id}
                      draggable={sbFilter === 'all'}
                      onDragStart={() => setDragPageId(page.id)}
                      onDragOver={(e) => { if (sbFilter === 'all') e.preventDefault(); }}
                      onDrop={(e) => {
                        if (sbFilter !== 'all' || !dragPageId) return;
                        e.preventDefault();
                        const moving = selectedIds.includes(dragPageId) ? selectedIds : [dragPageId];
                        commit(reorderColoringPagesWithPairs(data, moving, page.id, keepPairsTogether));
                        setDragPageId('');
                      }}
                      className={`desk-coloring-sb-card${isSel ? ' is-selected' : ''}`}
                      onClick={(e) => selectPage(page.id, e)}
                      onDoubleClick={() => { setSelectedIds([page.id]); setViewMode('single'); }}
                    >
                      <div className="desk-coloring-sb-thumb">{renderPhysicalSheet(page, index, thumbScale)}</div>
                      <div className="desk-coloring-sb-meta">
                        <strong>p.{index + 1} · {(index + 1) % 2 === 1 ? 'Recto' : 'Verso'}</strong>
                        <small>{pageRoleLabel(page)}</small>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <div className="desk-coloring-canvas-bar">
                <div className="desk-coloring-canvas-nav">
                  <button type="button" className="sp-icon-btn" disabled={selectedIndex <= 0} onClick={() => selectedIndex > 0 && selectPage(orderedPages[selectedIndex - 1].id)}><ChevronLeft size={15} /></button>
                  <input
                    className="desk-coloring-page-jump"
                    value={pageInputText}
                    aria-label="Page number"
                    onChange={(e) => setPageInputText(e.target.value)}
                    onBlur={() => {
                      const n = Number(pageInputText);
                      if (Number.isInteger(n) && n >= 1 && n <= orderedPages.length) selectPage(orderedPages[n - 1].id);
                      else setPageInputText(selectedIndex >= 0 ? String(selectedIndex + 1) : '');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
                    }}
                  />
                  <span>/ {orderedPages.length}</span>
                  <button type="button" className="sp-icon-btn" disabled={selectedIndex < 0 || selectedIndex >= orderedPages.length - 1} onClick={() => selectedIndex < orderedPages.length - 1 && selectPage(orderedPages[selectedIndex + 1].id)}><ChevronRight size={15} /></button>
                </div>

                <div className="desk-coloring-canvas-zoom">
                  <button type="button" className={`desk-coloring-ghost-btn${showGuides ? ' is-active' : ''}`} onClick={() => setShowGuides((v) => !v)}>
                    {showGuides ? <Eye size={13} /> : <EyeOff size={13} />}{tr(language, { ro: 'Ghiduri', it: 'Guide', en: 'Guides' })}
                  </button>
                  <span className="desk-coloring-vdiv" aria-hidden="true" />
                  <div className="desk-coloring-zoom-group">
                    <button type="button" title="Zoom out" onClick={() => setZoomMode(Math.max(40, effectiveZoomPct - 15))}>−</button>
                    <button
                      type="button"
                      className={zoomMode === 'fit' ? 'is-active' : ''}
                      title={zoomMode === 'fit' ? '100%' : 'Fit'}
                      onClick={() => setZoomMode(zoomMode === 'fit' ? 100 : 'fit')}
                    >
                      {zoomMode === 'fit' ? `Fit (${effectiveZoomPct}%)` : `${zoomMode}%`}
                    </button>
                    <button type="button" title="Zoom in" onClick={() => setZoomMode(Math.min(200, effectiveZoomPct + 15))}>+</button>
                  </div>
                </div>
              </div>

              <div className="desk-coloring-workshop-canvas" ref={canvasViewportRef}>
                <div className={`desk-coloring-spread-wrap${viewMode === 'spread' ? ' is-spread' : ''}`}>
                  {viewMode === 'single' && selectedPage ? (
                    renderPhysicalSheet(selectedPage, selectedIndex)
                  ) : viewMode === 'spread' && activeSpread ? (
                    <>
                      {activeSpread.left ? (
                        renderPhysicalSheet(activeSpread.left.page, activeSpread.left.pageIndex)
                      ) : (
                        <div className="desk-coloring-sheet-outer">
                          <div
                            className="desk-coloring-nonphys-placeholder"
                            style={{ width: Math.round(trimWmm * scalePxPerMm), height: Math.round(trimHmm * scalePxPerMm) }}
                          >
                            <span>{tr(language, { ro: 'Interior copertă (nu este pagină fizică)', it: 'Interno copertina (non è pagina fisica)', en: 'Inside front cover (not a physical page)' })}</span>
                          </div>
                        </div>
                      )}
                      {activeSpread.right && renderPhysicalSheet(activeSpread.right.page, activeSpread.right.pageIndex)}
                    </>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </main>

        {/* Right Inspector: Properties | Library */}
        {!collapsed.right && (
          <aside className="desk-coloring-inspector" aria-label={tr(language, { ro: 'Inspector pagină', it: 'Ispettore pagina', en: 'Page inspector' })}>
            <div className="desk-coloring-insp-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={inspectorTab === 'props'} className={inspectorTab === 'props' ? 'is-active' : ''} onClick={() => setInspectorTab('props')}>
                <Sliders size={13} />{tr(language, { ro: 'Proprietăți', it: 'Proprietà', en: 'Properties' })}
              </button>
              <button type="button" role="tab" aria-selected={inspectorTab === 'library'} className={inspectorTab === 'library' ? 'is-active' : ''} onClick={() => setInspectorTab('library')}>
                <ImagePlus size={13} />{tr(language, { ro: 'Bibliotecă', it: 'Libreria', en: 'Library' })} ({orderedMaterials.length})
              </button>
            </div>

            {inspectorTab === 'library' ? (
              <div className="desk-coloring-inspector-content">
                <label className="desk-coloring-search" style={{ flex: '0 0 auto' }}>
                  <Search size={13} />
                  <input value={libSearch} onChange={(e) => setLibSearch(e.target.value)} placeholder={tr(language, { ro: 'Caută ilustrații…', it: 'Cerca illustrazioni…', en: 'Search library…' })} />
                </label>
                {(orderedCollections.length > 0 || orderedChapters.length > 0) && (
                  <SapiraSelect
                    value={libScope}
                    className="is-compact"
                    ariaLabel={tr(language, { ro: 'Filtrează după colecție sau capitol', it: 'Filtra per collezione o capitolo', en: 'Filter by collection or chapter' })}
                    options={[
                      { value: 'all', label: tr(language, { ro: `Toate (${orderedMaterials.length})`, it: `Tutte (${orderedMaterials.length})`, en: `All (${orderedMaterials.length})` }) },
                      ...orderedCollections.map((col) => ({
                        value: `col:${col.id}`,
                        label: `${tr(language, { ro: 'Colecție', it: 'Collezione', en: 'Collection' })}: ${col.name}`,
                      })),
                      ...(orderedCollections.length > 0
                        ? [{ value: 'col:__unclassified__', label: tr(language, { ro: 'Colecție: Neclasificate', it: 'Collezione: Non classificate', en: 'Collection: Unclassified' }) }]
                        : []),
                      ...orderedChapters.map((ch) => ({
                        value: `ch:${ch.id}`,
                        label: `${tr(language, { ro: 'Capitol', it: 'Capitolo', en: 'Chapter' })}: ${ch.name}`,
                      })),
                    ]}
                    onChange={(v) => setLibScope(v)}
                  />
                )}
                <div className="desk-coloring-seg is-3">
                  {([
                    ['all', tr(language, { ro: 'Toate', it: 'Tutte', en: 'All' })],
                    ['used', tr(language, { ro: 'Folosite', it: 'Usate', en: 'Used' })],
                    ['unused', tr(language, { ro: 'Nefolosite', it: 'Non usate', en: 'Unused' })],
                  ] as Array<[LibraryFilter, string]>).map(([f, lbl]) => (
                    <button key={f} type="button" className={libFilter === f ? 'is-active' : ''} onClick={() => setLibFilter(f)}>{lbl}</button>
                  ))}
                </div>
                {libScope.startsWith('col:') && filteredLibraryMaterials.length > 0 && (
                  <button
                    type="button"
                    className="sp-btn is-sm is-primary"
                    onClick={() => {
                      const targetChId = activeChapter?.id || selectedPage?.chapterId || null;
                      let next = data;
                      let lastAddedId = '';
                      for (const mat of filteredLibraryMaterials) {
                        const res = addPageToColoringChapter(next, targetChId, 'illustration', mat.id, { position: 'end' });
                        next = res.data;
                        lastAddedId = res.page.id;
                      }
                      commit(next);
                      if (lastAddedId) setSelectedIds([lastAddedId]);
                    }}
                  >
                    <Plus size={12} />
                    {activeChapter
                      ? tr(language, {
                          ro: `Adaugă lotul (${filteredLibraryMaterials.length}) în „${activeChapter.name}”`,
                          it: `Aggiungi (${filteredLibraryMaterials.length}) in “${activeChapter.name}”`,
                          en: `Add batch (${filteredLibraryMaterials.length}) to “${activeChapter.name}”`,
                        })
                      : tr(language, {
                          ro: `Adaugă lotul (${filteredLibraryMaterials.length}) în pagini`,
                          it: `Aggiungi (${filteredLibraryMaterials.length}) alle pagine`,
                          en: `Add batch (${filteredLibraryMaterials.length}) to pages`,
                        })}
                  </button>
                )}
                {filteredLibraryMaterials.length > 0 ? (
                  <div className="desk-coloring-art-picker is-tall">
                    {filteredLibraryMaterials.map((m) => {
                      const thumbUrl = getMaterialPreviewUrl(m.id);
                      const usedCount = materialUsageCount.get(m.id) || 0;
                      const activeArt = selectedPage?.kind === 'illustration' && selectedPage.materialId === m.id;
                      return (
                        <div key={m.id} className={`desk-coloring-art-tile${usedCount > 0 ? ' is-used' : ''}${activeArt ? ' is-active' : ''}`}>
                          <button type="button" className="desk-coloring-art-tile-main" title={m.label} onClick={() => handlePlaceMaterialOnCurrent(m.id)}>
                            <div className="desk-coloring-art-tile-img">{thumbUrl && <img src={thumbUrl} alt={m.label} loading="lazy" />}</div>
                            <span>{m.label}</span>
                            <small className={`desk-coloring-used-tag${usedCount > 0 ? ' is-used' : ''}`}>
                              {usedCount > 0 ? `✓ ×${usedCount}` : tr(language, { ro: 'nou', it: 'nuovo', en: 'unused' })}
                            </small>
                          </button>
                          <button
                            type="button"
                            className="desk-coloring-art-tile-add"
                            title={tr(language, { ro: 'Inserează ca pagină nouă', it: 'Inserisci come nuova pagina', en: 'Insert as new page' })}
                            onClick={() => {
                              const res = addColoringPage(data, 'illustration', m.id, selectedIndex + 1);
                              commit(res.data);
                              setSelectedIds([res.page.id]);
                            }}
                          >
                            <Plus size={11} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="desk-coloring-hint">{tr(language, { ro: 'Nicio ilustrație găsită.', it: 'Nessuna illustrazione trovata.', en: 'No matching illustrations.' })}</p>
                )}
              </div>
            ) : viewMode === 'chapters' && activeChapter ? (
              <div className="desk-coloring-inspector-content">
                <div className="desk-coloring-insp-card">
                  <div className="desk-coloring-300-head">
                    <span className="desk-coloring-insp-label">{tr(language, { ro: 'Inspector capitol', it: 'Ispettore capitolo', en: 'Chapter inspector' })}</span>
                    <span className="desk-coloring-chip">{summarizeColoringChapter(data, activeChapter.id).totalPages} p.</span>
                  </div>
                  <label className="desk-coloring-field">
                    <span>{tr(language, { ro: 'Nume capitol (nu modifică pagina tipărită)', it: 'Nome capitolo', en: 'Chapter name (does not alter printed page)' })}</span>
                    <input
                      maxLength={140}
                      value={activeChapter.name}
                      onChange={(e) => commit(updateColoringChapter(data, activeChapter.id, { name: e.target.value }))}
                    />
                  </label>
                  <label className="desk-coloring-field">
                    <span>{tr(language, { ro: 'Subtitlu opțional', it: 'Sottotitolo', en: 'Optional subtitle' })}</span>
                    <input
                      maxLength={240}
                      value={activeChapter.subtitle || ''}
                      onChange={(e) => commit(updateColoringChapter(data, activeChapter.id, { subtitle: e.target.value }))}
                    />
                  </label>
                  <label className="desk-coloring-field">
                    <span>{tr(language, { ro: 'Status editorial (declarat de autor)', it: 'Stato editoriale', en: 'Author status' })}</span>
                    <div className="desk-coloring-seg is-3">
                      {([
                        ['planned', tr(language, { ro: 'Planificat', it: 'Pianif.', en: 'Planned' })],
                        ['in-progress', tr(language, { ro: 'În lucru', it: 'In corso', en: 'Active' })],
                        ['complete', tr(language, { ro: 'Complet', it: 'Fatto', en: 'Done' })],
                      ] as Array<[ColoringChapterStatus, string]>).map(([st, lbl]) => (
                        <button key={st} type="button" className={(activeChapter.status || 'planned') === st ? 'is-active' : ''} onClick={() => commit(updateColoringChapter(data, activeChapter.id, { status: st }))}>{lbl}</button>
                      ))}
                    </div>
                  </label>
                  <label className="desk-coloring-field">
                    <span>{tr(language, { ro: 'Note capitol', it: 'Note', en: 'Chapter notes' })}</span>
                    <textarea rows={3} maxLength={2000} value={activeChapter.notes || ''} onChange={(e) => commit(updateColoringChapter(data, activeChapter.id, { notes: e.target.value }))} />
                  </label>
                </div>

                <div className="desk-coloring-insp-card">
                  <span className="desk-coloring-insp-label">{tr(language, { ro: 'Politică început & deschidere', it: 'Apertura e Recto', en: 'Opening & Recto policy' })}</span>
                  <label className="desk-coloring-check-row">
                    <input
                      type="checkbox"
                      checked={Boolean(activeChapter.startOnRecto)}
                      onChange={(e) => commit(updateColoringChapter(data, activeChapter.id, { startOnRecto: e.target.checked }))}
                    />
                    <span>{tr(language, { ro: 'Începe capitolul pe Recto (pagină impară)', it: 'Inizia capitolo su Recto', en: 'Prefer chapter start on Recto (odd page)' })}</span>
                  </label>
                  {activeChapter.startOnRecto && !summarizeColoringChapter(data, activeChapter.id).rectoPolicySatisfied && (
                    <button
                      type="button"
                      className="sp-btn is-sm is-primary"
                      onClick={() => {
                        const prev = previewChapterRectoAlignment(data, [activeChapter.id]);
                        if (prev.insertedForChapters.length > 0) {
                          commit(applyChapterRectoAlignment(data, [activeChapter.id]));
                        }
                      }}
                    >
                      <Sparkles size={12} />{tr(language, { ro: 'Aliniază acum pe Recto (+1 albă)', it: 'Allinea su Recto (+1 bianca)', en: 'Align to Recto (+1 blank)' })}
                    </button>
                  )}
                  <button
                    type="button"
                    className="sp-btn is-sm"
                    onClick={() => {
                      const res = createChapterOpeningPage(data, activeChapter.id);
                      commit(res.data);
                      setSelectedIds([res.page.id]);
                      setViewMode('single');
                    }}
                  >
                    <FolderPlus size={12} />{tr(language, { ro: 'Creează pagină de deschidere', it: 'Crea pagina apertura', en: 'Create opening title page' })}
                  </button>
                  {orderedChapters.length > 1 && (
                    <label className="desk-coloring-field">
                      <span>{tr(language, { ro: 'Unește cu alt capitol', it: 'Unisci con capitolo', en: 'Merge into chapter' })}</span>
                      <SapiraSelect
                        value=""
                        placeholder={tr(language, { ro: 'Alege capitol destinație…', it: 'Scegli destinazione…', en: 'Choose target chapter…' })}
                        ariaLabel="Merge chapter"
                        options={orderedChapters.filter((c) => c.id !== activeChapter.id).map((c) => ({ value: c.id, label: c.name }))}
                        onChange={(targetId) => {
                          if (!targetId) return;
                          const res = mergeColoringChapters(data, activeChapter.id, targetId);
                          commit(res.data);
                          setSelectedChapterId(targetId);
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            ) : selectedPage && selectedMetrics ? (
              <div className="desk-coloring-inspector-content">
                <div className="desk-coloring-insp-card">
                  <div className="desk-coloring-300-head">
                    <strong>{tr(language, { ro: `Pagina ${selectedMetrics.pageNumber}`, it: `Pagina ${selectedMetrics.pageNumber}`, en: `Page ${selectedMetrics.pageNumber}` })}</strong>
                    <span className="desk-coloring-chip">{selectedMetrics.parity === 'recto' ? 'Recto' : 'Verso'}</span>
                  </div>
                  {orderedChapters.length > 0 && (
                    <div className="desk-coloring-ch-membership">
                      <SapiraSelect
                        value={selectedPage.chapterId || '__none__'}
                        ariaLabel={tr(language, { ro: 'Capitol pagină', it: 'Capitolo pagina', en: 'Page chapter' })}
                        className="is-compact"
                        options={[
                          { value: '__none__', label: tr(language, { ro: 'Fără capitol', it: 'Senza capitolo', en: 'Unassigned' }) },
                          ...orderedChapters.map((c) => ({ value: c.id, label: c.name })),
                        ]}
                        onChange={(val) => {
                          const targetCid = val === '__none__' ? null : val;
                          commit(movePagesToColoringChapter(data, [selectedPage.id], targetCid, { position: 'end', keepPairsTogether }));
                        }}
                      />
                      {selectedPage.chapterId && (
                        <button
                          type="button"
                          className="sp-btn is-sm"
                          title={tr(language, { ro: 'Împarte capitolul începând de la această pagină', it: 'Dividi capitolo da questa pagina', en: 'Split chapter starting at this page' })}
                          onClick={() => {
                            const ch = chapterById.get(selectedPage.chapterId!);
                            const res = splitColoringChapter(data, selectedPage.chapterId!, selectedPage.id, `${ch?.name || 'Capitol'} (2)`);
                            if (res.newChapter) {
                              commit(res.data);
                              setSelectedChapterId(res.newChapter.id);
                            }
                          }}
                        >
                          <Scissors size={12} />{tr(language, { ro: 'Împarte aici', it: 'Dividi qui', en: 'Split here' })}
                        </button>
                      )}
                    </div>
                  )}
                  {selectedMetrics.effectivePpiX !== null && selectedMetrics.effectivePpiY !== null && (
                    <div className={`desk-coloring-ppi-pill ${Math.min(selectedMetrics.effectivePpiX, selectedMetrics.effectivePpiY) >= 250 ? 'is-ready' : 'is-attention'}`}>
                      <b>{selectedMetrics.effectivePpiX}×{selectedMetrics.effectivePpiY} PPI</b>
                      <span>{selectedMetrics.placedWidthMm}×{selectedMetrics.placedHeightMm} mm</span>
                    </div>
                  )}
                </div>

                {selectedPage.kind === 'blank' ? (
                  <div className="desk-coloring-insp-card">
                    <span className="desk-coloring-insp-label">{tr(language, { ro: 'Rol pagină albă', it: 'Ruolo pagina bianca', en: 'Blank page intent' })}</span>
                    <strong style={{ fontSize: '.76rem' }}>{pageRoleLabel(selectedPage)}</strong>
                    <p className="desk-coloring-hint">
                      {getBlankRole(selectedPage) === 'generated-protection'
                        ? tr(language, { ro: 'Pagină albă generată pe verso pentru a limita transferul cernelii/markerului pe ilustrația următoare (hârtia și cerneala influențează rezultatul final). Se tipărește complet albă.', it: 'Pagina bianca generata sul retro. Si stampa completamente bianca.', en: 'Generated protection verso to help limit ink transfer (paper & ink still matter). Prints completely blank.' })
                        : tr(language, { ro: 'Pagină albă introdusă manual. Nu este modificată sau ștearsă automat de Smart Verso. Se tipărește complet albă.', it: 'Pagina bianca manuale. Non viene rimossa da Smart Verso.', en: 'Author-placed manual blank. Never relabeled or deleted by Smart Verso. Prints completely blank.' })}
                    </p>
                    <button type="button" className="sp-btn is-sm" onClick={() => setInspectorTab('library')}>
                      <ImagePlus size={13} />{tr(language, { ro: 'Plasează ilustrație din Bibliotecă', it: 'Inserisci illustrazione', en: 'Place artwork from Library' })}
                    </button>
                  </div>
                ) : selectedPage.kind === 'illustration' ? (
                  <>
                    <div className="desk-coloring-insp-card">
                      <div className="desk-coloring-300-head">
                        <span className="desk-coloring-insp-label">{tr(language, { ro: 'Ilustrație plasată', it: 'Illustrazione', en: 'Placed artwork' })}</span>
                        <button type="button" className="desk-books-text-link" onClick={() => setInspectorTab('library')}>{tr(language, { ro: 'Schimbă…', it: 'Cambia…', en: 'Replace…' })}</button>
                      </div>
                      <strong style={{ fontSize: '.74rem' }}>{pageRoleLabel(selectedPage)}</strong>
                      <div className="desk-coloring-seg">
                        {([
                          ['contain', tr(language, { ro: 'Încadrează', it: 'Adatta', en: 'Contain' })],
                          ['cover', tr(language, { ro: 'Umple zona', it: 'Riempi', en: 'Cover' })],
                        ] as Array<[ColoringPageFitMode, string]>).map(([mode, lbl]) => (
                          <button key={mode} type="button" className={selectedPage.fitMode === mode ? 'is-active' : ''} onClick={() => commit(updateColoringPage(data, selectedPage.id, { fitMode: mode }))}>{lbl}</button>
                        ))}
                      </div>
                    </div>

                    <div className="desk-coloring-insp-card">
                      <span className="desk-coloring-insp-label">{tr(language, { ro: 'Poziție & Scală', it: 'Posizione e scala', en: 'Position & Scale' })}</span>
                      <div className="desk-coloring-num-grid">
                        <label className="desk-coloring-num-field">
                          <span>X</span>
                          <input
                            type="number"
                            min={-60}
                            max={60}
                            step={0.5}
                            value={selectedPage.offsetXMm}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v)) commit(updateColoringPage(data, selectedPage.id, { offsetXMm: Math.max(-60, Math.min(60, v)) }));
                            }}
                          />
                          <em>mm</em>
                        </label>
                        <label className="desk-coloring-num-field">
                          <span>Y</span>
                          <input
                            type="number"
                            min={-60}
                            max={60}
                            step={0.5}
                            value={selectedPage.offsetYMm}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v)) commit(updateColoringPage(data, selectedPage.id, { offsetYMm: Math.max(-60, Math.min(60, v)) }));
                            }}
                          />
                          <em>mm</em>
                        </label>
                        <label className="desk-coloring-num-field">
                          <span>{tr(language, { ro: 'Scală', it: 'Scala', en: 'Scale' })}</span>
                          <input
                            type="number"
                            min={25}
                            max={150}
                            step={5}
                            value={selectedPage.scalePct}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v)) commit(updateColoringPage(data, selectedPage.id, { scalePct: Math.max(25, Math.min(150, Math.round(v))) }));
                            }}
                          />
                          <em>%</em>
                        </label>
                        <button
                          type="button"
                          className="desk-coloring-num-action"
                          onClick={() => commit(updateColoringPage(data, selectedPage.id, { rotationDeg: (((selectedPage.rotationDeg || 0) + 90) % 360) as 0 | 90 | 180 | 270 }))}
                        >
                          <RotateCw size={12} />+90° ({selectedPage.rotationDeg || 0}°)
                        </button>
                      </div>
                      <div className="desk-coloring-preset-bar">
                        {[80, 90, 100, 115].map((pct) => (
                          <button key={pct} type="button" className={selectedPage.scalePct === pct ? 'is-active' : ''} onClick={() => commit(updateColoringPage(data, selectedPage.id, { scalePct: pct }))}>{pct}%</button>
                        ))}
                        <button
                          type="button"
                          title={tr(language, { ro: 'Resetează poziția și scala', it: 'Ripristina posizione e scala', en: 'Reset position and scale' })}
                          onClick={() => commit(updateColoringPage(data, selectedPage.id, { scalePct: 100, offsetXMm: 0, offsetYMm: 0, rotationDeg: 0 }))}
                        >
                          <RotateCcw size={11} />
                        </button>
                      </div>
                    </div>

                    <div className="desk-coloring-insp-card">
                      <span className="desk-coloring-insp-label">{tr(language, { ro: 'Chenar & Legendă', it: 'Cornice e didascalia', en: 'Border & Caption' })}</span>
                      <div className="desk-coloring-seg is-4">
                        {([
                          ['none', tr(language, { ro: 'Fără', it: 'No', en: 'None' })],
                          ['thin', tr(language, { ro: 'Subțire', it: 'Sottile', en: 'Thin' })],
                          ['double', tr(language, { ro: 'Dublu', it: 'Doppio', en: 'Double' })],
                          ['rounded', tr(language, { ro: 'Rotund', it: 'Tondo', en: 'Round' })],
                        ] as Array<[ColoringPageBorderStyle, string]>).map(([st, lbl]) => (
                          <button key={st} type="button" className={selectedPage.borderStyle === st ? 'is-active' : ''} onClick={() => commit(updateColoringPage(data, selectedPage.id, { borderStyle: st }))}>{lbl}</button>
                        ))}
                      </div>
                      <input
                        className="desk-coloring-text-inp"
                        maxLength={200}
                        value={selectedPage.caption}
                        placeholder={tr(language, { ro: 'Legendă opțională…', it: 'Didascalia opzionale…', en: 'Optional caption…' })}
                        onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { caption: e.target.value, captionPosition: selectedPage.captionPosition === 'none' && e.target.value ? 'bottom' : selectedPage.captionPosition }))}
                      />
                      <div className="desk-coloring-seg is-3">
                        {([
                          ['none', tr(language, { ro: 'Ascuns', it: 'Nascosto', en: 'Hidden' })],
                          ['top', tr(language, { ro: 'Sus', it: 'Alto', en: 'Top' })],
                          ['bottom', tr(language, { ro: 'Jos', it: 'Basso', en: 'Bottom' })],
                        ] as Array<[ColoringCaptionPosition, string]>).map(([pos, lbl]) => (
                          <button key={pos} type="button" className={selectedPage.captionPosition === pos ? 'is-active' : ''} onClick={() => commit(updateColoringPage(data, selectedPage.id, { captionPosition: pos }))}>{lbl}</button>
                        ))}
                      </div>
                      <label className="desk-coloring-check-row">
                        <input type="checkbox" checked={selectedPage.showPageNumber} onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { showPageNumber: e.target.checked }))} />
                        <span>{tr(language, { ro: 'Afișează numărul paginii', it: 'Mostra numero pagina', en: 'Show page number' })}</span>
                      </label>
                      <button
                        type="button"
                        className="sp-btn is-sm"
                        style={{ width: '100%' }}
                        onClick={() => commit(applySmartPageNumbering(data, { hideFirstPage: true, hideSpecialPages: true, showOnIllustrations: true }))}
                      >
                        {tr(language, { ro: 'Numerotare inteligentă (fără p.1 și speciale)', it: 'Numerazione smart (senza p.1)', en: 'Smart numbering (hide p.1 & special)' })}
                      </button>
                    </div>

                    {/* Vector Text Overlays Card (ideal for page 1 title / banner) */}
                    <div className="desk-coloring-insp-card">
                      <div className="desk-coloring-300-head">
                        <span className="desk-coloring-insp-label"><Type size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />{tr(language, { ro: 'Text suprapus (vector)', it: 'Testo sovrapposto', en: 'Text overlays (vector)' })}</span>
                        <span className="desk-coloring-chip">{selectedPage.textOverlays?.length || 0}</span>
                      </div>
                      <div className="desk-coloring-geom-row">
                        <button
                          type="button"
                          className="sp-btn is-sm"
                          onClick={() => {
                            const res = addColoringTextOverlay(data, selectedPage.id, {
                              text: project.title || tr(language, { ro: 'Titlul cărții', it: 'Titolo del libro', en: 'Book Title' }),
                              xPct: 0.5,
                              yPct: 0.14,
                              fontSizePt: 30,
                              fontId: 'serif-bold',
                              align: 'center',
                              backdrop: 'none',
                            });
                            commit(res.data);
                            setSelectedOverlayId(res.overlay.id);
                          }}
                        >
                          <Plus size={12} />{tr(language, { ro: 'Titlu sus', it: 'Titolo alto', en: 'Top title' })}
                        </button>
                        <button
                          type="button"
                          className="sp-btn is-sm"
                          onClick={() => {
                            const res = addColoringTextOverlay(data, selectedPage.id, {
                              text: project.author || tr(language, { ro: 'Text banner', it: 'Testo banner', en: 'Banner text' }),
                              xPct: 0.5,
                              yPct: 0.87,
                              fontSizePt: 18,
                              fontId: 'sans-bold',
                              align: 'center',
                              backdrop: 'white-pill',
                            });
                            commit(res.data);
                            setSelectedOverlayId(res.overlay.id);
                          }}
                        >
                          <Plus size={12} />{tr(language, { ro: 'Banner jos', it: 'Banner basso', en: 'Bottom banner' })}
                        </button>
                      </div>
                      {(selectedPage.textOverlays || []).map((ov: ColoringTextOverlay, oi: number) => (
                        <div key={ov.id} className={`desk-coloring-overlay-editor${selectedOverlayId === ov.id ? ' is-active' : ''}`} onClick={() => setSelectedOverlayId(ov.id)}>
                          <div className="desk-coloring-300-head">
                            <strong style={{ fontSize: '.7rem' }}>{tr(language, { ro: `Text #${oi + 1}`, it: `Testo #${oi + 1}`, en: `Text #${oi + 1}` })}</strong>
                            <button type="button" className="sp-icon-btn" title={tr(language, { ro: 'Șterge text', it: 'Elimina testo', en: 'Delete text' })} onClick={(e) => { e.stopPropagation(); commit(removeColoringTextOverlay(data, selectedPage.id, ov.id)); if (selectedOverlayId === ov.id) setSelectedOverlayId(''); }}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            maxLength={240}
                            className="desk-coloring-text-inp"
                            value={ov.text}
                            onChange={(e) => commit(updateColoringTextOverlay(data, selectedPage.id, ov.id, { text: e.target.value }))}
                          />
                          <div className="desk-coloring-seg is-3">
                            {([
                              ['serif-bold', 'Serif B'],
                              ['serif-italic', 'Serif I'],
                              ['sans-bold', 'Sans B'],
                            ] as Array<[ColoringOverlayFontId, string]>).map(([fid, lbl]) => (
                              <button key={fid} type="button" className={ov.fontId === fid ? 'is-active' : ''} onClick={() => commit(updateColoringTextOverlay(data, selectedPage.id, ov.id, { fontId: fid }))}>{lbl}</button>
                            ))}
                          </div>
                          <div className="desk-coloring-slider-head"><span>{tr(language, { ro: 'Mărime', it: 'Dim.', en: 'Size' })}</span><b>{ov.fontSizePt} pt</b></div>
                          <input type="range" min={10} max={72} value={ov.fontSizePt} onChange={(e) => commit(updateColoringTextOverlay(data, selectedPage.id, ov.id, { fontSizePt: Number(e.target.value) }))} />
                          <div className="desk-coloring-seg is-3">
                            {([
                              ['none', tr(language, { ro: 'Transparent', it: 'Nessuno', en: 'None' })],
                              ['white-pill', tr(language, { ro: 'Fundal alb', it: 'Sfondo', en: 'White' })],
                              ['white-box', tr(language, { ro: 'Casetă', it: 'Cornice', en: 'Box' })],
                            ] as Array<[ColoringOverlayBackdrop, string]>).map(([bd, lbl]) => (
                              <button key={bd} type="button" className={ov.backdrop === bd ? 'is-active' : ''} onClick={() => commit(updateColoringTextOverlay(data, selectedPage.id, ov.id, { backdrop: bd }))}>{lbl}</button>
                            ))}
                          </div>
                          <small className="desk-coloring-hint">{tr(language, { ro: 'Trage textul direct pe pagină pentru poziționare precisă.', it: 'Trascina il testo direttamente sulla pagina.', en: 'Drag the text directly on the page to position it.' })}</small>
                        </div>
                      ))}
                    </div>
                  </>
                ) : isColorTestPageKind(selectedPage.kind) ? (
                  <div className="desk-coloring-insp-card">
                    <span className="desk-coloring-insp-label">{tr(language, { ro: 'Pagină Test de culori', it: 'Pagina Test colori', en: 'Color Test Page' })}</span>
                    <label className="desk-coloring-field">
                      <span>{tr(language, { ro: 'Titlu', it: 'Titolo', en: 'Heading' })}</span>
                      <input maxLength={200} value={selectedPage.caption} placeholder={tr(language, { ro: 'Pagină test de culori', it: 'Pagina test colori', en: 'Color Test Page' })} onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { caption: e.target.value }))} />
                    </label>
                    <label className="desk-coloring-field">
                      <span>{tr(language, { ro: 'Subtitlu', it: 'Sottotitolo', en: 'Subtitle' })}</span>
                      <input maxLength={240} value={selectedPage.subtitle || ''} placeholder={tr(language, { ro: 'Testează aici markerele și creioanele…', it: 'Prova qui pennarelli e matite…', en: 'Test markers and pencils here…' })} onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { subtitle: e.target.value }))} />
                    </label>
                    <span className="desk-coloring-insp-label">{tr(language, { ro: 'Număr casete', it: 'Numero riquadri', en: 'Swatch count' })}</span>
                    <div className="desk-coloring-seg is-4">
                      {[12, 16, 20, 24].map((cnt) => (
                        <button key={cnt} type="button" className={(selectedPage.colorTestSwatches || 16) === cnt ? 'is-active' : ''} onClick={() => commit(updateColoringPage(data, selectedPage.id, { colorTestSwatches: cnt }))}>{cnt}</button>
                      ))}
                    </div>
                    <span className="desk-coloring-insp-label">{tr(language, { ro: 'Formă casete', it: 'Forma', en: 'Swatch shape' })}</span>
                    <div className="desk-coloring-seg is-3">
                      {([
                        ['rounded', tr(language, { ro: 'Rotunjit', it: 'Tondo', en: 'Rounded' })],
                        ['square', tr(language, { ro: 'Pătrat', it: 'Quadrato', en: 'Square' })],
                        ['circle', tr(language, { ro: 'Cerc', it: 'Cerchio', en: 'Circle' })],
                      ] as Array<[ColoringColorTestShape, string]>).map(([sh, lbl]) => (
                        <button key={sh} type="button" className={(selectedPage.colorTestShape || 'rounded') === sh ? 'is-active' : ''} onClick={() => commit(updateColoringPage(data, selectedPage.id, { colorTestShape: sh }))}>{lbl}</button>
                      ))}
                    </div>
                    <label className="desk-coloring-check-row">
                      <input type="checkbox" checked={selectedPage.showPageNumber} onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { showPageNumber: e.target.checked }))} />
                      <span>{tr(language, { ro: 'Afișează numărul paginii', it: 'Mostra numero pagina', en: 'Show page number' })}</span>
                    </label>
                  </div>
                ) : (
                  <div className="desk-coloring-insp-card">
                    <span className="desk-coloring-insp-label">{tr(language, { ro: 'Text pagină specială', it: 'Testo pagina speciale', en: 'Special page text' })}</span>
                    {estimateSpecialPageOverflow(selectedPage, design) && (
                      <div className="desk-scan-pf is-warning"><AlertTriangle size={13} /><span>{tr(language, { ro: 'Textul depășește zona utilă a paginii.', it: 'Il testo supera l’area utile.', en: 'Text overflows the useful page area.' })}</span></div>
                    )}
                    <label className="desk-coloring-field">
                      <span>{tr(language, { ro: 'Titlu', it: 'Titolo', en: 'Heading' })}</span>
                      <input maxLength={200} value={selectedPage.caption} onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { caption: e.target.value }))} />
                    </label>
                    <label className="desk-coloring-field">
                      <span>{tr(language, { ro: 'Subtitlu / Autor', it: 'Sottotitolo / Autore', en: 'Subtitle / Author' })}</span>
                      <input maxLength={240} value={selectedPage.subtitle || ''} onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { subtitle: e.target.value }))} />
                    </label>
                    {selectedPage.kind !== 'title' && (
                      <label className="desk-coloring-field">
                        <span>{tr(language, { ro: 'Conținut (controlat de autor)', it: 'Contenuto (autore)', en: 'Body text (author-controlled)' })}</span>
                        <textarea rows={5} maxLength={4000} value={selectedPage.bodyText || ''} onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { bodyText: e.target.value }))} />
                      </label>
                    )}
                    <div className="desk-coloring-slider-head"><span>{tr(language, { ro: 'Mărime font', it: 'Dimensione font', en: 'Font size' })}</span><b>{selectedPage.fontSizePt || (selectedPage.kind === 'title' ? 24 : 12)} pt</b></div>
                    <input type="range" min={8} max={42} value={selectedPage.fontSizePt || (selectedPage.kind === 'title' ? 24 : 12)} onChange={(e) => commit(updateColoringPage(data, selectedPage.id, { fontSizePt: Number(e.target.value) }))} />
                    <div className="desk-coloring-seg is-3">
                      {([
                        ['left', tr(language, { ro: 'Stânga', it: 'Sinistra', en: 'Left' })],
                        ['center', tr(language, { ro: 'Centru', it: 'Centro', en: 'Center' })],
                        ['right', tr(language, { ro: 'Dreapta', it: 'Destra', en: 'Right' })],
                      ] as Array<[ColoringTextAlign, string]>).map(([al, lbl]) => (
                        <button key={al} type="button" className={(selectedPage.textAlign || 'center') === al ? 'is-active' : ''} onClick={() => commit(updateColoringPage(data, selectedPage.id, { textAlign: al }))}>{lbl}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="desk-coloring-inspector-empty">
                <p>{tr(language, { ro: 'Selectează o pagină pentru a edita proprietățile ei.', it: 'Seleziona una pagina.', en: 'Select a page to edit its properties.' })}</p>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Footer with real physical breakdown */}
      <footer className="desk-coloring-footer">
        <span>{trimWmm} × {trimHmm} mm</span>
        <span>
          {summaryCounts.illustrations} {tr(language, { ro: 'ilustrații', it: 'illustrazioni', en: 'illustrations' })} · {summaryCounts.genProtection} {tr(language, { ro: 'protecție verso', it: 'protezione retro', en: 'protection versos' })} · {summaryCounts.manualBlanks} {tr(language, { ro: 'albe manuale', it: 'bianche manuali', en: 'manual blanks' })} · {summaryCounts.specials} {tr(language, { ro: 'speciale', it: 'speciali', en: 'special' })}
        </span>
        <span>{saveStateLabel}</span>
      </footer>

      {/* Smart Verso Modal */}
      {smartVersoOpen && smartVersoPreview && (
        <div className="desk-books-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSmartVersoOpen(false); }}>
          <section className="desk-books-modal" role="dialog" aria-modal="true" aria-label="Smart Verso">
            <header>
              <div>
                <h2>Smart Verso</h2>
                <p>{tr(language, { ro: 'Planifică pagini albe de protecție pe verso-ul fizic par al ilustrațiilor. Paginile albe manuale nu sunt șterse sau redenumite.', it: 'Pianifica pagine bianche di protezione sul retro pari delle illustrazioni.', en: 'Plan physical even-verso protection blanks after odd-recto illustrations. Manual blanks are never deleted or relabeled.' })}</p>
              </div>
              <button type="button" className="sp-icon-btn" onClick={() => setSmartVersoOpen(false)}><X size={16} /></button>
            </header>

            <div className="desk-coloring-seg is-3">
              <button type="button" className={svScope === 'book' ? 'is-active' : ''} onClick={() => setSvScope('book')}>{tr(language, { ro: 'Toată cartea', it: 'Tutto il libro', en: 'Whole book' })}</button>
              <button type="button" disabled={orderedChapters.length === 0} className={svScope === 'chapter' ? 'is-active' : ''} onClick={() => setSvScope('chapter')}>{tr(language, { ro: 'Capitol', it: 'Capitolo', en: 'Chapter' })}</button>
              <button type="button" className={svScope === 'selected' ? 'is-active' : ''} onClick={() => setSvScope('selected')}>{tr(language, { ro: `Selecția (${selectedIds.length})`, it: `Selezione (${selectedIds.length})`, en: `Selection (${selectedIds.length})` })}</button>
            </div>

            <label className="desk-coloring-check-row">
              <input type="checkbox" checked={svProtect} onChange={(e) => setSvProtect(e.target.checked)} />
              <span>{tr(language, { ro: 'Asigură pagină albă de protecție după fiecare ilustrație recto', it: 'Aggiungi pagina di protezione dopo ogni illustrazione recto', en: 'Ensure blank protection verso after each recto illustration' })}</span>
            </label>
            <label className="desk-coloring-check-row">
              <input type="checkbox" checked={svAlignRecto} onChange={(e) => setSvAlignRecto(e.target.checked)} />
              <span>{tr(language, { ro: 'Aliniază ilustrațiile pe Recto (inserează aliniere dacă pică pe Verso)', it: 'Allinea illustrazioni su Recto', en: 'Align illustrations to Recto (insert alignment blank if on Verso)' })}</span>
            </label>
            {orderedChapters.length > 0 && (
              <label className="desk-coloring-check-row">
                <input type="checkbox" checked={svAlignChapters} onChange={(e) => setSvAlignChapters(e.target.checked)} />
                <span>{tr(language, { ro: 'Aliniază secvențial capitolele cu politică Recto', it: 'Allinea capitoli con politica Recto', en: 'Sequentially align chapters with Recto start policy' })}</span>
              </label>
            )}

            <div className="desk-coloring-insp-card">
              <strong>{tr(language, { ro: `Previzualizare: ${smartVersoPreview.beforeCount} → ${smartVersoPreview.afterCount} pagini fizice`, it: `Anteprima: ${smartVersoPreview.beforeCount} → ${smartVersoPreview.afterCount} pagine`, en: `Preview: ${smartVersoPreview.beforeCount} → ${smartVersoPreview.afterCount} physical pages` })}</strong>
              <small className="desk-coloring-hint">
                {tr(language, {
                  ro: `+${smartVersoPreview.insertions.length} inserări · ${smartVersoPreview.alreadySatisfied} deja protejate (${smartVersoPreview.satisfiedByManualBlank} prin pagini albe manuale păstrate) · 0 ștergeri`,
                  it: `+${smartVersoPreview.insertions.length} inserimenti · ${smartVersoPreview.alreadySatisfied} già protette · 0 eliminazioni`,
                  en: `+${smartVersoPreview.insertions.length} insertions · ${smartVersoPreview.alreadySatisfied} already satisfied (${smartVersoPreview.satisfiedByManualBlank} by preserved manual blanks) · 0 deletions`,
                })}
              </small>
              {smartVersoPreview.conflicts.length > 0 && (
                <div className="desk-scan-pf is-warning">
                  <AlertTriangle size={13} />
                  <span>{tr(language, { ro: `${smartVersoPreview.conflicts.length} ilustrații sunt pe Verso fără aliniere Recto — o pagină impară nu poate proteja fizic un verso.`, it: `${smartVersoPreview.conflicts.length} illustrazioni su Verso senza allineamento Recto.`, en: `${smartVersoPreview.conflicts.length} illustration(s) sit on Verso without Recto alignment — appending an odd page is not its physical reverse.` })}</span>
                </div>
              )}
              {smartVersoPreview.outsideScopeParityChanged && (
                <div className="desk-scan-pf is-info">
                  <span>{tr(language, { ro: 'Inserările din selecție schimbă paritatea paginilor ulterioare din afara selecției.', it: 'Gli inserimenti cambiano la parità delle pagine successive.', en: 'Insertions in selection shift parity of subsequent pages outside selection.' })}</span>
                </div>
              )}
            </div>

            <footer>
              <button type="button" className="sp-btn" onClick={() => setSmartVersoOpen(false)}>{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Cancel' })}</button>
              <button
                type="button"
                className="sp-btn is-primary"
                disabled={smartVersoPreview.insertions.length === 0}
                onClick={() => {
                  const next = applyChapterSmartVerso(data, smartVersoOptions);
                  commit(next);
                  setSmartVersoOpen(false);
                }}
              >
                <Check size={14} />{tr(language, { ro: `Aplică (+${smartVersoPreview.insertions.length})`, it: `Applica (+${smartVersoPreview.insertions.length})`, en: `Apply (+${smartVersoPreview.insertions.length})` })}
              </button>
            </footer>
          </section>
        </div>
      )}

      {/* Batch Composition Modal */}
      {batchOpen && (
        <div className="desk-books-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setBatchOpen(false); }}>
          <section className="desk-books-modal" role="dialog" aria-modal="true" aria-label="Batch Composition">
            <header>
              <div>
                <h2>{tr(language, { ro: 'Compoziție în masă (Batch)', it: 'Composizione batch', en: 'Batch Composition' })}</h2>
                <p>{tr(language, { ro: 'Aplică încadrare, scală și chenar pe paginile de ilustrație selectate într-o singură tranzacție (Undo atomic). Paginile albe și speciale sunt omise automat.', it: 'Applica impostazioni alle illustrazioni selezionate in un’unica transazione.', en: 'Apply framing, scale, and border to selected illustration pages in one undoable transaction. Blank & special pages are skipped.' })}</p>
              </div>
              <button type="button" className="sp-icon-btn" onClick={() => setBatchOpen(false)}><X size={16} /></button>
            </header>

            <div className="desk-coloring-seg">
              <button type="button" className={batchFit === 'contain' ? 'is-active' : ''} onClick={() => setBatchFit('contain')}>{tr(language, { ro: 'Încadrează (Contain)', it: 'Adatta', en: 'Contain' })}</button>
              <button type="button" className={batchFit === 'cover' ? 'is-active' : ''} onClick={() => setBatchFit('cover')}>{tr(language, { ro: 'Umple zona (Cover)', it: 'Riempi', en: 'Cover' })}</button>
            </div>
            <div className="desk-coloring-slider-head"><span>{tr(language, { ro: 'Scală', it: 'Scala', en: 'Scale' })}</span><b>{batchScale}%</b></div>
            <input type="range" min={50} max={130} value={batchScale} onChange={(e) => setBatchScale(Number(e.target.value))} />
            <div className="desk-coloring-seg is-4">
              {([
                ['none', tr(language, { ro: 'Fără', it: 'No', en: 'None' })],
                ['thin', tr(language, { ro: 'Subțire', it: 'Sottile', en: 'Thin' })],
                ['double', tr(language, { ro: 'Dublu', it: 'Doppio', en: 'Double' })],
                ['rounded', tr(language, { ro: 'Rotund', it: 'Tondo', en: 'Round' })],
              ] as Array<[ColoringPageBorderStyle, string]>).map(([st, lbl]) => (
                <button key={st} type="button" className={batchBorder === st ? 'is-active' : ''} onClick={() => setBatchBorder(st)}>{lbl}</button>
              ))}
            </div>
            <label className="desk-coloring-check-row">
              <input type="checkbox" checked={batchResetOffsets} onChange={(e) => setBatchResetOffsets(e.target.checked)} />
              <span>{tr(language, { ro: 'Recentrează X/Y la 0 mm', it: 'Ricentra X/Y a 0 mm', en: 'Center X/Y offsets to 0 mm' })}</span>
            </label>
            <label className="desk-coloring-check-row">
              <input type="checkbox" checked={batchOverwrite} onChange={(e) => setBatchOverwrite(e.target.checked)} />
              <span>{tr(language, { ro: 'Suprascrie și ajustările individuale existente', it: 'Sovrascrivi regolazioni individuali', en: 'Overwrite existing individual page overrides' })}</span>
            </label>

            <footer>
              <button type="button" className="sp-btn" onClick={() => setBatchOpen(false)}>{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Cancel' })}</button>
              <button
                type="button"
                className="sp-btn is-primary"
                onClick={() => {
                  const patch: BatchCompositionPatch = { fitMode: batchFit, scalePct: batchScale, borderStyle: batchBorder, resetOffsets: batchResetOffsets };
                  const res = batchUpdateIllustrationPages(data, selectedIds, patch, batchOverwrite);
                  if (res.affectedCount > 0) commit(res.data);
                  setBatchOpen(false);
                }}
              >
                <Check size={14} />{tr(language, { ro: 'Aplică pe selecție', it: 'Applica', en: 'Apply to selection' })}
              </button>
            </footer>
          </section>
        </div>
      )}

      {/* Chapter Reorder Modal */}
      {reorderModalOpen && (
        <ColoringChapterReorderModal
          data={data}
          language={language}
          onClose={() => setReorderModalOpen(false)}
          onApply={(proposedIds) => commit(applyChapterReorder(data, proposedIds))}
        />
      )}

      {/* Unified Preflight Modal */}
      {preflightOpen && (
        <div className="desk-books-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPreflightOpen(false); }}>
          <section className="desk-books-modal" role="dialog" aria-modal="true" aria-label="Preflight">
            <header>
              <div>
                <h2>{tr(language, { ro: 'Verificare preflight (plan fizic)', it: 'Verifica preflight', en: 'Preflight check (physical plan)' })}</h2>
                <p>{summaryCounts.total} {tr(language, { ro: 'pagini fizice', it: 'pagine fisiche', en: 'physical pages' })} · {trimWmm}×{trimHmm} mm</p>
              </div>
              <button type="button" className="sp-icon-btn" onClick={() => setPreflightOpen(false)}><X size={16} /></button>
            </header>

            <div className="desk-coloring-pf-list">
              {[...preflight.blockers, ...preflight.warnings, ...preflight.infos, ...preflight.notRun].map((f) => (
                <div key={f.id} className={`desk-scan-pf is-${f.severity === 'not-run' ? 'notrun' : f.severity}`}>
                  <span style={{ flex: 1 }}>{preflightLabel(f)}</span>
                  {f.pageIds?.[0] && (
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      onClick={() => {
                        setSelectedIds([f.pageIds![0]]);
                        setViewMode('single');
                        setPreflightOpen(false);
                      }}
                    >
                      {tr(language, { ro: 'Mergi', it: 'Vai', en: 'Go' })}
                    </button>
                  )}
                </div>
              ))}
            </div>

            <footer>
              <button type="button" className="sp-btn" onClick={() => setPreflightOpen(false)}>{tr(language, { ro: 'Închide', it: 'Chiudi', en: 'Close' })}</button>
              {onGoToExport && (
                <button type="button" className="sp-btn is-primary" onClick={() => { setPreflightOpen(false); onGoToExport(); }}>
                  {tr(language, { ro: 'Deschide Export PDF', it: 'Apri Export PDF', en: 'Open Export PDF' })}
                </button>
              )}
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}
