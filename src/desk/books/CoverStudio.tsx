import { coverLayerSvg } from './coverLayerSvg';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  Magnet,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Scan,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { FONT_FAMILIES, FONT_LIBRARY_CHANGE_EVENT, listImportedFontFamilies } from '../../utils/fontLibrary';
import type { SapiraBookProject } from './booksStore';
import { DEFAULT_COVER_DESIGN, coverGeometry, type CoverDesign, type CoverLayer, type CoverPanel } from './coverDesign';
import { BOOK_FORMAT_PRESETS } from './bookDesign';
import {
  KDP_BARCODE_ZONE_MM,
  KDP_EBOOK_SPEC,
  KDP_PROVIDER_RULES,
  KDP_SPINE_SAFE_MARGIN_MM,
  applyKdpPaperbackToCover,
  calculateKdpPaperbackSpec,
  type CoverTargetProfile,
  type KdpBarcodeMode,
  type KdpPaperStock,
  type PageCountSource,
} from './kdpCover';
import {
  computeEffectivePpi,
  evaluateCoverPreflight,
  screenDeltaToPanelMm,
  type CoverPreflightIssue,
} from './coverPreflight';

type StudioMode = 'design' | 'preview' | 'preflight';
type ContextView = 'spread' | 'back' | 'spine' | 'front';

const tx = (language: SapiraLanguage, ro: string, it: string, en: string) =>
  tr(language, { ro, it, en });
const id = () => crypto.randomUUID();
const clone = <T,>(value: T): T => structuredClone(value);
const mm = (value: number) => (Number.isFinite(value) ? Number(value.toFixed(2)) : 0);

function layerFor(panel: CoverPanel, kind: CoverLayer['kind'], project: SapiraBookProject, overrides: Partial<CoverLayer> = {}): CoverLayer {
  const title = kind === 'text' ? (panel === 'front' ? project.title : '') : '';
  return {
    id: id(),
    name: kind === 'text' ? 'Titlu' : kind === 'image' ? 'Imagine' : 'Formă',
    kind,
    panel,
    visible: true,
    locked: false,
    xMm: 10,
    yMm: 20,
    widthMm: 80,
    heightMm: kind === 'text' ? 18 : 60,
    rotation: 0,
    opacity: 1,
    fill: '#20252b',
    text: title,
    binding: kind === 'text' ? (panel === 'front' ? 'title' : 'free') : undefined,
    fontFamily: 'Noto Serif',
    fontSizePt: 26,
    fontWeight: 500,
    align: 'center',
    lineHeight: 1.2,
    letterSpacingEm: 0,
    fit: 'cover',
    aspectLocked: kind === 'image',
    focalX: 0.5,
    focalY: 0.5,
    ...overrides,
  };
}

export function CoverStudio({
  project,
  language,
  onChange,
  onGoToDesign,
  onGoToExport,
}: {
  project: SapiraBookProject;
  language: SapiraLanguage;
  onChange: (design: CoverDesign, assets: Record<string, string>) => void | Promise<void>;
  onGoToDesign: () => void;
  onGoToExport?: () => void;
}) {
  const [design, setDesign] = useState<CoverDesign>(() => clone(project.coverDesign || DEFAULT_COVER_DESIGN));
  const [assets, setAssets] = useState<Record<string, string>>(() => ({ ...(project.coverAssets || {}) }));
  const [studioMode, setStudioMode] = useState<StudioMode>('design');
  const [preview3D, setPreview3D] = useState(false);
  const [previewAngle, setPreviewAngle] = useState(-24);
  const [targetProfile, setTargetProfile] = useState<CoverTargetProfile>(() =>
    project.coverDesign?.spine?.source?.toLowerCase().includes('kdp') ? 'kdp-paperback' : 'generic',
  );
  const [contextView, setContextView] = useState<ContextView>(() =>
    project.coverDesign?.mode === 'wrap' ? 'spread' : 'front',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectorTab, setInspectorTab] = useState<'layer' | 'document'>('layer');
  const [autoFit, setAutoFit] = useState(true);
  const [zoom, setZoom] = useState(80);
  const [spineZoom, setSpineZoom] = useState(220);
  const [spineHorizontal, setSpineHorizontal] = useState(true);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [guidesVisible, setGuidesVisible] = useState(true);
  const [rulersVisible, setRulersVisible] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapGuides, setSnapGuides] = useState<{ xMm?: number; yMm?: number }>({});
  const [collapsed, setCollapsed] = useState({ layers: false, inspector: false });
  const [kdpPaper, setKdpPaper] = useState<KdpPaperStock>('cream');
  const [kdpBarcodeMode, setKdpBarcodeMode] = useState<KdpBarcodeMode>('kdp-reserved');
  const [pageCountSource, setPageCountSource] = useState<PageCountSource>(() =>
    project.projectKind === 'coloring' && (project.coloringStudio?.pages?.length || 0) >= 24 ? 'physical-plan' : 'estimated',
  );
  const [kdpPages, setKdpPages] = useState<number>(() => {
    if (project.projectKind === 'coloring' && (project.coloringStudio?.pages?.length || 0) > 0) {
      return Math.max(24, Math.min(828, project.coloringStudio!.pages!.length));
    }
    const m = /(\d+)p/i.exec(project.coverDesign?.spine?.source || '');
    if (m) return Math.max(24, Math.min(828, Number(m[1])));
    const words = project.chapters.reduce((s, c) => s + (c.html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length), 0);
    return Math.max(24, Math.min(828, Math.max(project.chapters.length * 14, Math.ceil(words / 250))));
  });
  const [history, setHistory] = useState<CoverDesign[]>([]);
  const [future, setFuture] = useState<CoverDesign[]>([]);
  const [message, setMessage] = useState('');
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [fontQuery, setFontQuery] = useState('');
  const [importedFonts, setImportedFonts] = useState<string[]>([]);
  const [imageDims, setImageDims] = useState<Record<string, { width: number; height: number }>>({});

  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fontMenuRef = useRef<HTMLDivElement | null>(null);
  const designRef = useRef(design);
  designRef.current = design;
  const assetsRef = useRef(assets);
  assetsRef.current = assets;

  const dragRef = useRef<{
    mode: 'move' | 'pan' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
    layerId?: string;
    startX: number;
    startY: number;
    startPan?: { x: number; y: number };
    orig?: Pick<CoverLayer, 'xMm' | 'yMm' | 'widthMm' | 'heightMm' | 'kind' | 'aspectLocked' | 'panel'>;
    snapshot?: CoverDesign;
    moved: boolean;
  } | null>(null);

  const physical = project.publicationDesign;
  const preset = physical && BOOK_FORMAT_PRESETS.find((item) => item.widthUm === physical.trimWidthUm && item.heightUm === physical.trimHeightUm);
  const baseTrimW = physical ? physical.trimWidthUm / 1000 : 148;
  const baseTrimH = physical ? physical.trimHeightUm / 1000 : 210;
  const isEbook = targetProfile === 'kdp-ebook';
  const isKdpPaperback = targetProfile === 'kdp-paperback';
  const widthMm = isEbook ? KDP_EBOOK_SPEC.widthMm : baseTrimW;
  const heightMm = isEbook ? KDP_EBOOK_SPEC.heightMm : baseTrimH;

  const kdpSpec = useMemo(
    () => calculateKdpPaperbackSpec(baseTrimW, baseTrimH, kdpPages, kdpPaper),
    [baseTrimW, baseTrimH, kdpPages, kdpPaper],
  );
  const geometry = useMemo(() => coverGeometry(widthMm, heightMm, design), [widthMm, heightMm, design]);

  const activePanel: CoverPanel = isEbook
    ? 'front'
    : contextView === 'spread'
      ? 'front'
      : contextView;
  const showingSpread = !isEbook && contextView === 'spread' && design.mode === 'wrap';
  const inRotatedSpineView = !isEbook && contextView === 'spine' && spineHorizontal;

  const selectedId = selectedIds[selectedIds.length - 1] || '';
  const selected = design.layers.find((item) => item.id === selectedId) || null;
  const selectedLayers = design.layers.filter((item) => selectedIds.includes(item.id));

  // Measure source image pixel dimensions for real Effective PPI calculation
  useEffect(() => {
    const entries: Array<[string, string]> = Object.entries(assets);
    if (project.coverDataUrl) entries.push(['__legacy__', project.coverDataUrl]);
    let cancelled = false;
    for (const [key, src] of entries) {
      if (!src || imageDims[key]) continue;
      const img = new Image();
      img.onload = () => {
        if (!cancelled) {
          setImageDims((prev) => ({ ...prev, [key]: { width: img.naturalWidth, height: img.naturalHeight } }));
        }
      };
      img.src = src;
    }
    return () => { cancelled = true; };
  }, [assets, project.coverDataUrl, imageDims]);

  // Load imported custom fonts
  useEffect(() => {
    let active = true;
    const refresh = () => {
      void listImportedFontFamilies().then((items) => {
        if (active) setImportedFonts([...new Set(items.map((item) => item.family).filter(Boolean))]);
      }).catch(() => undefined);
    };
    refresh();
    window.addEventListener(FONT_LIBRARY_CHANGE_EVENT, refresh);
    return () => { active = false; window.removeEventListener(FONT_LIBRARY_CHANGE_EVENT, refresh); };
  }, []);

  useEffect(() => {
    if (!fontMenuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (fontMenuRef.current && !fontMenuRef.current.contains(event.target as Node)) setFontMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setFontMenuOpen(false); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [fontMenuOpen]);

  // Space-drag pan listener (never intercepts text inputs)
  useEffect(() => {
    const isTyping = (target: EventTarget | null) =>
      target instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !isTyping(event.target)) {
        setSpacePressed(true);
      }
      if ((event.metaKey || event.ctrlKey) && !isTyping(event.target)) {
        if (event.key.toLowerCase() === 'z' && !event.shiftKey) { event.preventDefault(); undo(); }
        else if ((event.key.toLowerCase() === 'z' && event.shiftKey) || event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); }
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  });

  const coverFontOptions = useMemo(() => {
    const priority = ['Noto Serif', 'Noto Sans', 'Georgia'];
    const all = [...priority, ...importedFonts, ...FONT_FAMILIES.map((f) => f.family)];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const name of all) {
      const key = name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      unique.push(name);
    }
    const q = fontQuery.trim().toLowerCase();
    return q ? unique.filter((name) => name.toLowerCase().includes(q)) : unique;
  }, [importedFonts, fontQuery]);

  const save = (next: CoverDesign, nextAssets = assets, undoable = true) => {
    if (undoable) setHistory((items) => [...items.slice(-39), clone(designRef.current)]);
    setFuture([]);
    setDesign(next);
    setAssets(nextAssets);
    setMessage('');
    void onChange(next, nextAssets);
  };

  const patchLayer = (patch: Partial<CoverLayer>) => {
    if (!selected || selected.locked) return;
    const nextPatch = { ...patch };
    if (selected.kind === 'image' && selected.aspectLocked && (patch.widthMm !== undefined || patch.heightMm !== undefined)) {
      if (patch.widthMm !== undefined) nextPatch.heightMm = mm((patch.widthMm * selected.heightMm) / selected.widthMm);
      else if (patch.heightMm !== undefined) nextPatch.widthMm = mm((patch.heightMm * selected.widthMm) / selected.heightMm);
    }
    save({ ...design, layers: design.layers.map((item) => (item.id === selected.id ? { ...item, ...nextPatch } : item)) });
  };

  const deleteLayers = (ids: string[]) => {
    if (!ids.length) return;
    const set = new Set(ids);
    save({ ...design, layers: design.layers.filter((item) => !set.has(item.id)) });
    setSelectedIds((prev) => prev.filter((item) => !set.has(item)));
  };

  const add = (kind: CoverLayer['kind']) => {
    const targetPanel: CoverPanel = contextView === 'spread' ? 'front' : activePanel;
    const overrides: Partial<CoverLayer> = targetPanel === 'spine' && kind === 'text'
      ? {
          name: tx(language, 'Text cotor', 'Testo dorso', 'Spine text'),
          xMm: Math.max(0.5, mm((geometry.spine.widthMm - Math.max(2, geometry.spine.widthMm - 3.2)) / 2)),
          yMm: 20,
          widthMm: Math.max(2.5, mm(geometry.spine.widthMm - 3.2)),
          heightMm: Math.min(120, Math.max(30, heightMm - 40)),
          rotation: 90,
          fontSizePt: 11,
          binding: 'title',
          text: project.title,
        }
      : {};
    const layer = layerFor(targetPanel, kind, project, overrides);
    save({ ...design, layers: [...design.layers, layer] });
    setSelectedIds([layer.id]);
    setInspectorTab('layer');
  };

  const undo = () => {
    const previous = history.at(-1);
    if (!previous) return;
    setFuture((items) => [...items, clone(designRef.current)]);
    setHistory((items) => items.slice(0, -1));
    setDesign(previous);
    void onChange(previous, assetsRef.current);
  };

  const redo = () => {
    const next = future.at(-1);
    if (!next) return;
    setHistory((items) => [...items, clone(designRef.current)]);
    setFuture((items) => items.slice(0, -1));
    setDesign(next);
    void onChange(next, assetsRef.current);
  };

  const moveOrder = (delta: number) => {
    if (!selected) return;
    const from = design.layers.findIndex((item) => item.id === selected.id);
    const to = Math.max(0, Math.min(design.layers.length - 1, from + delta));
    if (to === from) return;
    const layers = [...design.layers];
    const [item] = layers.splice(from, 1);
    layers.splice(to, 0, item);
    save({ ...design, layers });
  };

  const alignSelected = (axis: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom') => {
    const unlocked = selectedLayers.filter((l) => !l.locked);
    if (!unlocked.length) return;
    const refPanel = unlocked[0].panel;
    const rect = refPanel === 'front' ? geometry.front : refPanel === 'back' ? geometry.back : geometry.spine;
    save({
      ...design,
      layers: design.layers.map((layer) => {
        if (!selectedIds.includes(layer.id) || layer.locked) return layer;
        if (axis === 'left') return { ...layer, xMm: design.safeMm };
        if (axis === 'center-h') return { ...layer, xMm: mm((rect.widthMm - layer.widthMm) / 2) };
        if (axis === 'right') return { ...layer, xMm: mm(rect.widthMm - design.safeMm - layer.widthMm) };
        if (axis === 'top') return { ...layer, yMm: design.safeMm };
        if (axis === 'center-v') return { ...layer, yMm: mm((rect.heightMm - layer.heightMm) / 2) };
        return { ...layer, yMm: mm(rect.heightMm - design.safeMm - layer.heightMm) };
      }),
    });
  };

  const distributeSelected = (dir: 'h' | 'v') => {
    const unlocked = selectedLayers.filter((l) => !l.locked);
    if (unlocked.length < 3) return;
    const sorted = [...unlocked].sort((a, b) => (dir === 'h' ? a.xMm - b.xMm : a.yMm - b.yMm));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const span = dir === 'h'
      ? (last.xMm + last.widthMm) - first.xMm
      : (last.yMm + last.heightMm) - first.yMm;
    const totalInner = sorted.reduce((s, l) => s + (dir === 'h' ? l.widthMm : l.heightMm), 0);
    const gap = (span - totalInner) / (sorted.length - 1);
    const nextPos = new Map<string, number>();
    let cursor = dir === 'h' ? first.xMm : first.yMm;
    for (const l of sorted) {
      nextPos.set(l.id, mm(cursor));
      cursor += (dir === 'h' ? l.widthMm : l.heightMm) + gap;
    }
    save({
      ...design,
      layers: design.layers.map((l) => {
        const p = nextPos.get(l.id);
        if (p === undefined) return l;
        return dir === 'h' ? { ...l, xMm: p } : { ...l, yMm: p };
      }),
    });
  };

  const importImage = async (file?: File) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
      setMessage(tx(language, 'Imaginea trebuie să fie PNG, JPEG sau WebP și sub 12 MB.', 'L’immagine deve essere PNG, JPEG o WebP e inferiore a 12 MB.', 'Image must be PNG, JPEG, or WebP and under 12 MB.'));
      return;
    }
    let data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('image-read-failed')));
      reader.onerror = () => reject(new Error('image-read-failed'));
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = data;
    await image.decode();
    if (image.width * image.height > 40_000_000) {
      setMessage(tx(language, 'Imaginea depășește limita de 40 megapixeli.', 'L’immagine supera il limite di 40 megapixel.', 'Image exceeds the 40 megapixel limit.'));
      return;
    }
    if (file.type === 'image/webp') {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      const ctx = canvas.getContext('2d');
      if (ctx) { ctx.drawImage(image, 0, 0); data = canvas.toDataURL('image/png'); }
    }
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const assetId = `sha256-${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
    const nextAssets = assets[assetId] ? assets : { ...assets, [assetId]: data };
    const targetPanel: CoverPanel = contextView === 'spread' ? 'front' : activePanel;
    const layer = layerFor(targetPanel, 'image', project, {
      name: file.name.slice(0, 160),
      imageAssetId: assetId,
      widthMm: Math.min(widthMm - 2, 100),
      heightMm: Math.min(heightMm - 2, 100),
      xMm: 1,
      yMm: 1,
    });
    save({ ...design, layers: [...design.layers, layer] }, nextAssets);
    setSelectedIds([layer.id]);
    setInspectorTab('layer');
  };

  const switchTarget = (nextTarget: CoverTargetProfile) => {
    setTargetProfile(nextTarget);
    setAutoFit(true);
    setPan({ x: 0, y: 0 });
    if (nextTarget === 'kdp-ebook') {
      setContextView('front');
      // Non-destructive: do NOT wipe paperback spine/bleed layers in design; keep ebook view front-only!
    } else if (nextTarget === 'kdp-paperback') {
      const updated = applyKdpPaperbackToCover(design, baseTrimW, baseTrimH, kdpPages, kdpPaper, pageCountSource);
      save(updated);
      setContextView('spread');
    } else {
      setContextView(design.mode === 'wrap' ? 'spread' : 'front');
    }
  };

  // Artboard physical dimensions for current context view
  const panelRect = activePanel === 'front' ? geometry.front : activePanel === 'back' ? geometry.back : geometry.spine;
  const artboardWidthMm = showingSpread ? geometry.widthMm : Math.max(1, panelRect.widthMm);
  const artboardHeightMm = showingSpread ? geometry.heightMm : Math.max(1, panelRect.heightMm);
  const displayWidthMm = inRotatedSpineView ? artboardHeightMm : artboardWidthMm;
  const displayHeightMm = inRotatedSpineView ? artboardWidthMm : artboardHeightMm;

  const activeZoom = contextView === 'spine' ? spineZoom : zoom;
  const scale = 3.2 * (activeZoom / 100);

  // Accurate Auto-Fit: computes exact scale from actual drawable viewport (never clips top/bottom/corners!)
  const computeFitZoom = () => {
    const node = canvasRef.current;
    if (!node) return 65;
    const pad = rulersVisible ? 56 : 40;
    const availW = Math.max(120, node.clientWidth - pad * 2);
    const availH = Math.max(120, node.clientHeight - pad * 2);
    const fitScale = Math.min(availW / Math.max(1, displayWidthMm * 3.2), availH / Math.max(1, displayHeightMm * 3.2));
    return Math.max(20, Math.min(400, Math.floor(fitScale * 100)));
  };

  const applyAutoFitNow = () => {
    const nextZoom = computeFitZoom();
    if (contextView === 'spine') setSpineZoom(nextZoom);
    else setZoom(nextZoom);
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (!autoFit) return;
    const node = canvasRef.current;
    if (!node) return;
    let frame = 0;
    const run = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(applyAutoFitNow);
    };
    run();
    if (typeof ResizeObserver === 'undefined') return () => cancelAnimationFrame(frame);
    const observer = new ResizeObserver(run);
    observer.observe(node);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [autoFit, project.id, contextView, targetProfile, design.mode, spineHorizontal, rulersVisible, collapsed.layers, collapsed.inspector, studioMode]);

  // Pointer interaction: move, resize (8 handles), and space-drag pan
  const startInteraction = (
    event: React.PointerEvent,
    layer: CoverLayer,
    mode: 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w',
  ) => {
    if (spacePressed || event.button === 1) {
      startPan(event);
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    (event.currentTarget as HTMLElement | SVGElement).closest<HTMLElement>('.desk-cover-canvas-frame')?.focus();
    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      setSelectedIds((prev) => (prev.includes(layer.id) ? prev : [...prev, layer.id]));
    } else if (!selectedIds.includes(layer.id)) {
      setSelectedIds([layer.id]);
    }
    setInspectorTab('layer');
    if (layer.locked) return;
    dragRef.current = {
      mode,
      layerId: layer.id,
      startX: event.clientX,
      startY: event.clientY,
      orig: { xMm: layer.xMm, yMm: layer.yMm, widthMm: layer.widthMm, heightMm: layer.heightMm, kind: layer.kind, aspectLocked: layer.aspectLocked, panel: layer.panel },
      snapshot: clone(designRef.current),
      moved: false,
    };
  };

  const startPan = (event: React.PointerEvent) => {
    event.preventDefault();
    setAutoFit(false);
    dragRef.current = {
      mode: 'pan',
      startX: event.clientX,
      startY: event.clientY,
      startPan: { ...pan },
      moved: false,
    };
  };

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (drag.mode === 'pan' && drag.startPan) {
        setPan({ x: drag.startPan.x + (event.clientX - drag.startX), y: drag.startPan.y + (event.clientY - drag.startY) });
        return;
      }
      if (!drag.layerId || !drag.orig) return;
      const { dxMm, dyMm } = screenDeltaToPanelMm(event.clientX - drag.startX, event.clientY - drag.startY, scale, inRotatedSpineView);
      if (Math.abs(dxMm) > 0.05 || Math.abs(dyMm) > 0.05) drag.moved = true;
      const minSize = 2;
      let { xMm, yMm, widthMm: w, heightMm: h } = drag.orig;
      const guides: { xMm?: number; yMm?: number } = {};

      if (drag.mode === 'move') {
        xMm = mm(xMm + dxMm);
        yMm = mm(yMm + dyMm);
        if (snapEnabled) {
          const tolMm = 6 / Math.max(0.1, scale);
          const pRect = drag.orig.panel === 'front' ? geometry.front : drag.orig.panel === 'back' ? geometry.back : geometry.spine;
          const xTargets = [0, designRef.current.safeMm, pRect.widthMm / 2, pRect.widthMm - designRef.current.safeMm, pRect.widthMm];
          const yTargets = [0, designRef.current.safeMm, pRect.heightMm / 2, pRect.heightMm - designRef.current.safeMm, pRect.heightMm];
          // Snap center or edges
          for (const t of xTargets) {
            if (Math.abs((xMm + w / 2) - t) <= tolMm) { xMm = mm(t - w / 2); guides.xMm = t; break; }
            if (Math.abs(xMm - t) <= tolMm) { xMm = mm(t); guides.xMm = t; break; }
            if (Math.abs((xMm + w) - t) <= tolMm) { xMm = mm(t - w); guides.xMm = t; break; }
          }
          for (const t of yTargets) {
            if (Math.abs((yMm + h / 2) - t) <= tolMm) { yMm = mm(t - h / 2); guides.yMm = t; break; }
            if (Math.abs(yMm - t) <= tolMm) { yMm = mm(t); guides.yMm = t; break; }
            if (Math.abs((yMm + h) - t) <= tolMm) { yMm = mm(t - h); guides.yMm = t; break; }
          }
        }
      } else {
        const aspect = drag.orig.widthMm / Math.max(0.1, drag.orig.heightMm);
        const keepAspect = drag.orig.kind === 'image' && drag.orig.aspectLocked !== false && !event.shiftKey && drag.mode.length === 2;
        if (drag.mode.includes('e')) w = Math.max(minSize, mm(drag.orig.widthMm + dxMm));
        if (drag.mode.includes('s')) h = Math.max(minSize, mm(drag.orig.heightMm + dyMm));
        if (drag.mode.includes('w')) {
          const nextW = Math.max(minSize, mm(drag.orig.widthMm - dxMm));
          xMm = mm(drag.orig.xMm + (drag.orig.widthMm - nextW));
          w = nextW;
        }
        if (drag.mode.includes('n')) {
          const nextH = Math.max(minSize, mm(drag.orig.heightMm - dyMm));
          yMm = mm(drag.orig.yMm + (drag.orig.heightMm - nextH));
          h = nextH;
        }
        if (keepAspect) {
          const targetH = Math.max(minSize, mm(w / aspect));
          if (drag.mode.includes('n')) yMm = mm(drag.orig.yMm + (drag.orig.heightMm - targetH));
          h = targetH;
        }
      }
      setSnapGuides(guides);
      setDesign((prev) => ({
        ...prev,
        layers: prev.layers.map((item) => (item.id === drag.layerId ? { ...item, xMm, yMm, widthMm: w, heightMm: h } : item)),
      }));
    };
    const onPointerUp = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      setSnapGuides({});
      if (drag.mode !== 'pan' && drag.moved && drag.snapshot) {
        setHistory((items) => [...items.slice(-39), drag.snapshot!]);
        setFuture([]);
        void onChange(designRef.current, assetsRef.current);
      }
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [scale, inRotatedSpineView, snapEnabled, geometry, onChange]);

  const exportKdpEbookJpeg = async () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = KDP_EBOOK_SPEC.widthPx;
      canvas.height = KDP_EBOOK_SPEC.heightPx;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = design.background || '#f5f0e7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const pxPerMm = canvas.width / KDP_EBOOK_SPEC.widthMm;
      const frontLayers = design.layers.filter((l) => l.visible && l.panel === 'front');
      const loadImg = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('kdp-image-load-failed'));
        img.src = src;
      });
      for (const layer of frontLayers) {
        const x = layer.xMm * pxPerMm;
        const y = layer.yMm * pxPerMm;
        const w = layer.widthMm * pxPerMm;
        const h = layer.heightMm * pxPerMm;
        ctx.save();
        ctx.globalAlpha = layer.opacity;
        if (layer.rotation) {
          ctx.translate(x + w / 2, y + h / 2);
          ctx.rotate((layer.rotation * Math.PI) / 180);
          ctx.translate(-(x + w / 2), -(y + h / 2));
        }
        if (layer.kind === 'shape') {
          ctx.fillStyle = layer.fill || '#20252b';
          ctx.fillRect(x, y, w, h);
          if (layer.stroke && layer.strokeWidthMm) {
            ctx.strokeStyle = layer.stroke;
            ctx.lineWidth = layer.strokeWidthMm * pxPerMm;
            ctx.strokeRect(x, y, w, h);
          }
        } else if (layer.kind === 'image') {
          const src = layer.imageAssetId === '__legacy__' ? project.coverDataUrl : (layer.imageAssetId ? assets[layer.imageAssetId] : undefined);
          if (src) {
            const img = await loadImg(src);
            const s = layer.fit === 'contain' ? Math.min(w / img.naturalWidth, h / img.naturalHeight) : Math.max(w / img.naturalWidth, h / img.naturalHeight);
            const dw = img.naturalWidth * s;
            const dh = img.naturalHeight * s;
            const fx = layer.focalX ?? 0.5;
            const fy = layer.focalY ?? 0.5;
            ctx.beginPath();
            ctx.rect(x, y, w, h);
            ctx.clip();
            ctx.drawImage(img, x + (w - dw) * fx, y + (h - dh) * fy, dw, dh);
          }
        } else if (layer.kind === 'text') {
          const text = layer.binding === 'title' ? project.title : layer.binding === 'subtitle' ? project.subtitle : layer.binding === 'author' ? project.author : (layer.text || '');
          if (text) {
            const fontPx = (layer.fontSizePt || 18) * (25.4 / 72) * pxPerMm;
            ctx.fillStyle = layer.fill || '#20252b';
            ctx.font = `${layer.fontWeight || 400} ${fontPx}px "${layer.fontFamily || 'Noto Serif'}", Georgia, serif`;
            ctx.textBaseline = 'top';
            const align = layer.align || 'center';
            ctx.textAlign = align;
            const anchorX = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
            const lineH = fontPx * (layer.lineHeight || 1.2);
            text.split('\n').forEach((line, idx) => ctx.fillText(line, anchorX, y + idx * lineH, w));
          }
        }
        ctx.restore();
      }
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
      if (!blob) return;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const name = `${project.title || 'sapira-book'}-kdp-ebook-1600x2560`;
      if (window.sapira?.saveEditedImage) {
        await window.sapira.saveEditedImage({ data: bytes, name, format: 'jpg' });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${name}.jpg`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
      }
      setMessage(tx(language, 'Copertă Kindle eBook (1600 × 2560 px JPEG) exportată.', 'Copertina Kindle eBook (1600 × 2560 px JPEG) esportata.', 'Kindle eBook cover (1600 × 2560 px JPEG) exported.'));
    } catch {
      setMessage(tx(language, 'Exportul JPEG KDP a eșuat.', 'Esportazione JPEG KDP non riuscita.', 'KDP JPEG export failed.'));
    }
  };

  const preflightIssues = useMemo(
    () => evaluateCoverPreflight({
      design,
      target: targetProfile,
      trimWidthMm: widthMm,
      trimHeightMm: heightMm,
      assets,
      legacyCoverUrl: project.coverDataUrl,
      imageDimensions: imageDims,
      kdpSpec: isKdpPaperback ? kdpSpec : undefined,
      barcodeMode: kdpBarcodeMode,
    }),
    [design, targetProfile, widthMm, heightMm, assets, project.coverDataUrl, imageDims, isKdpPaperback, kdpSpec, kdpBarcodeMode],
  );
  const blockerCount = preflightIssues.filter((i) => i.severity === 'BLOCKER').length;

  const renderLayerSvg = (layer: CoverLayer, s: number) => coverLayerSvg(project, assets, layer, s);
  const renderPanelArtwork = (targetPanel: CoverPanel, s: number) => (
    <svg width="100%" height="100%" viewBox={`0 0 ${Math.max(1, (targetPanel === 'spine' ? geometry.spine.widthMm : widthMm) * s)} ${heightMm * s}`} style={{ background: design.background }}>
      {design.layers.filter((l) => l.visible && l.panel === targetPanel).map((layer) => renderLayerSvg(layer, s))}
    </svg>
  );

  const selectedImagePpi = useMemo(() => {
    if (!selected || selected.kind !== 'image' || !selected.imageAssetId) return null;
    const dims = imageDims[selected.imageAssetId];
    if (!dims) return null;
    return computeEffectivePpi(dims.width, dims.height, selected.widthMm, selected.heightMm, selected.fit || 'cover');
  }, [selected, imageDims]);

  const layerGroups: Array<{ panel: CoverPanel; label: string; items: CoverLayer[] }> = ([
    { panel: 'front' as const, label: tx(language, 'Față', 'Fronte', 'Front') },
    ...(isEbook ? [] : [
      { panel: 'spine' as const, label: tx(language, 'Cotor', 'Dorso', 'Spine') },
      { panel: 'back' as const, label: tx(language, 'Spate', 'Retro', 'Back') },
    ]),
  ]).map((g) => ({
    ...g,
    items: [...design.layers].reverse().filter((l) => l.panel === g.panel),
  }));

  const focusIssue = (issue: CoverPreflightIssue) => {
    setStudioMode('design');
    if (issue.layerId) {
      setSelectedIds([issue.layerId]);
      setInspectorTab('layer');
    }
    if (issue.panel && !isEbook) {
      setContextView(issue.panel);
    }
  };

  const rulerTicks = (lenMm: number) => {
    const step = lenMm > 200 ? 20 : lenMm > 60 ? 10 : 2;
    const out: number[] = [];
    for (let v = 0; v <= lenMm; v += step) out.push(v);
    return out;
  };

  return (
    <main className={`desk-cover-studio${collapsed.layers ? ' is-layers-collapsed' : ''}${collapsed.inspector ? ' is-inspector-collapsed' : ''}`}>
      <header className="desk-cover-head">
        <div>
          <span className="desk-cover-kicker">PUBLISHING STUDIO</span>
          <h2>Cover Studio</h2>
          <p>{isEbook ? 'Amazon Kindle eBook · 1600 × 2560 px (1:1.6)' : preset ? `${Math.round(baseTrimW)} × ${Math.round(baseTrimH)} mm` : tx(language, 'Dimensiuni din Book Design', 'Dimensioni da Book Design', 'Dimensions from Book Design')}</p>
        </div>
        <div className="desk-cover-mode-tabs" role="tablist" aria-label={tx(language, 'Mod Cover Studio', 'Modalità Cover Studio', 'Cover Studio mode')}>
          {([
            ['design', tx(language, 'Design', 'Design', 'Design')],
            ['preview', tx(language, 'Previzualizare', 'Anteprima', 'Preview')],
            ['preflight', tx(language, 'Verificare', 'Verifica', 'Preflight')],
          ] as const).map(([m, lbl]) => (
            <button key={m} type="button" role="tab" aria-selected={studioMode === m} className={studioMode === m ? 'is-active' : ''} onClick={() => setStudioMode(m)}>
              {lbl}
              {m === 'preflight' && blockerCount > 0 && <span className="is-badge">{blockerCount}</span>}
            </button>
          ))}
        </div>
        <div className="desk-cover-head-actions">
          <button className="sp-btn is-sm" aria-label={tx(language, 'Retrage straturile', 'Nascondi livelli', 'Collapse layers')} onClick={() => setCollapsed((v) => ({ ...v, layers: !v.layers }))}>{collapsed.layers ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}</button>
          <button className="sp-btn is-sm" aria-label={tx(language, 'Retrage inspectorul', 'Nascondi ispettore', 'Collapse inspector')} onClick={() => setCollapsed((v) => ({ ...v, inspector: !v.inspector }))}>{collapsed.inspector ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}</button>
          <button className="sp-btn is-sm" onClick={undo} disabled={!history.length}><RotateCcw size={14} />{tx(language, 'Anulează', 'Annulla', 'Undo')}</button>
          <button className="sp-btn is-sm" onClick={redo} disabled={!future.length}><Redo2 size={14} />{tx(language, 'Repetă', 'Ripeti', 'Redo')}</button>
          <button className="sp-btn is-sm" onClick={onGoToDesign}>{tx(language, 'Format carte', 'Formato libro', 'Book format')}</button>
        </div>
      </header>

      <div className="desk-cover-workspace">
        {/* Left Grouped Layer Manager */}
        <aside className="desk-cover-layers">
          <div className="desk-cover-section-title">{tx(language, 'Straturi', 'Livelli', 'Layers')}<span>{design.layers.length}</span></div>
          <div className="desk-cover-adds">
            <button onClick={() => add('text')}>T {tx(language, 'Text', 'Testo', 'Text')}</button>
            <button onClick={() => add('shape')}><Plus size={14} />{tx(language, 'Formă', 'Forma', 'Shape')}</button>
            <button onClick={() => fileRef.current?.click()}><ImagePlus size={14} />{tx(language, 'Imagine', 'Immagine', 'Image')}</button>
            <input ref={fileRef} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { void importImage(event.target.files?.[0]); event.target.value = ''; }} />
          </div>
          {project.coverDataUrl && !design.layers.some((layer) => layer.imageAssetId === '__legacy__') && (
            <button className="desk-cover-legacy" onClick={() => {
              const layer = layerFor('front', 'image', project, { name: tx(language, 'Copertă legacy', 'Copertina legacy', 'Legacy cover'), imageAssetId: '__legacy__', xMm: 0, yMm: 0, widthMm, heightMm });
              save({ ...design, layers: [...design.layers, layer] });
              setSelectedIds([layer.id]);
            }}>{tx(language, 'Folosește coperta legacy', 'Usa copertina legacy', 'Use legacy cover')}</button>
          )}
          <div className="desk-cover-layer-groups">
            {layerGroups.map((group) => (
              <div key={group.panel} className="desk-cover-layer-group">
                <div className="desk-cover-layer-group-head">
                  <span>{group.label}</span>
                  <small>{group.items.length}</small>
                </div>
                <div className="desk-cover-layer-list">
                  {group.items.map((layer) => (
                    <div key={layer.id} className={selectedIds.includes(layer.id) ? 'is-selected' : ''}>
                      <button className="desk-cover-layer-select" onClick={(event) => {
                        if (event.shiftKey || event.metaKey || event.ctrlKey) {
                          setSelectedIds((prev) => (prev.includes(layer.id) ? prev.filter((x) => x !== layer.id) : [...prev, layer.id]));
                        } else {
                          setSelectedIds([layer.id]);
                        }
                        setInspectorTab('layer');
                        if (!isEbook && contextView !== 'spread' && contextView !== layer.panel) setContextView(layer.panel);
                      }}>
                        <span>{layer.kind === 'text' ? 'T' : layer.kind === 'image' ? '▧' : '□'}</span>
                        <b>{layer.name}</b>
                      </button>
                      <button title={layer.locked ? tx(language, 'Deblochează', 'Sblocca', 'Unlock') : tx(language, 'Blochează', 'Blocca', 'Lock')} onClick={() => save({ ...design, layers: design.layers.map((item) => (item.id === layer.id ? { ...item, locked: !item.locked } : item)) })}>{layer.locked ? <Lock size={13} /> : <Unlock size={13} />}</button>
                      <button title={layer.visible ? tx(language, 'Ascunde', 'Nascondi', 'Hide') : tx(language, 'Afișează', 'Mostra', 'Show')} onClick={() => save({ ...design, layers: design.layers.map((item) => (item.id === layer.id ? { ...item, visible: !item.visible } : item)) })}>{layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}</button>
                      <button className="desk-cover-layer-delete" title={tx(language, 'Șterge stratul', 'Elimina livello', 'Delete layer')} onClick={(event) => { event.stopPropagation(); deleteLayers([layer.id]); }}><Trash2 size={13} /></button>
                    </div>
                  ))}
                  {!group.items.length && <p className="desk-cover-group-empty">—</p>}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Central Viewport: Design / Preview / Preflight */}
        <section className="desk-cover-canvas-area">
          <div className="desk-cover-toolbar">
            <div className="desk-cover-toolbar-left">
              <div className="desk-cover-segmented" role="group" aria-label={tx(language, 'Țintă copertă', 'Target copertina', 'Cover target')}>
                {([
                  ['generic', tx(language, 'Generic', 'Generico', 'Generic')],
                  ['kdp-ebook', 'Kindle eBook'],
                  ['kdp-paperback', 'KDP Paperback'],
                ] as const).map(([t, lbl]) => (
                  <button key={t} type="button" className={targetProfile === t ? 'is-active' : ''} onClick={() => switchTarget(t)}>{lbl}</button>
                ))}
              </div>

              {!isEbook && studioMode !== 'preflight' && (
                <div className="desk-cover-segmented" role="group" aria-label={tx(language, 'Zonă copertă', 'Zona copertina', 'Cover zone')}>
                  {design.mode === 'wrap' && (
                    <button type="button" className={contextView === 'spread' ? 'is-active' : ''} onClick={() => { setContextView('spread'); setAutoFit(true); }}>{tx(language, 'Desfășurare', 'Aperta', 'Spread')}</button>
                  )}
                  <button type="button" className={contextView === 'back' ? 'is-active' : ''} onClick={() => { setContextView('back'); setAutoFit(true); }}>{tx(language, 'Spate', 'Retro', 'Back')}</button>
                  {design.mode === 'wrap' && (
                    <button type="button" className={contextView === 'spine' ? 'is-active' : ''} onClick={() => { setContextView('spine'); setAutoFit(true); }}>{tx(language, 'Cotor', 'Dorso', 'Spine')}</button>
                  )}
                  <button type="button" className={contextView === 'front' ? 'is-active' : ''} onClick={() => { setContextView('front'); setAutoFit(true); }}>{tx(language, 'Față', 'Fronte', 'Front')}</button>
                </div>
              )}

              {studioMode === 'design' && <>
                <button className={`sp-btn is-sm${guidesVisible ? ' is-selected' : ''}`} onClick={() => setGuidesVisible((v) => !v)} aria-pressed={guidesVisible}>{tx(language, 'Ghiduri', 'Guide', 'Guides')}</button>
                <button className={`sp-btn is-sm${rulersVisible ? ' is-selected' : ''}`} onClick={() => setRulersVisible((v) => !v)} aria-pressed={rulersVisible}><Ruler size={13} />{tx(language, 'Rigle', 'Righelli', 'Rulers')}</button>
                <button className={`sp-btn is-sm${snapEnabled ? ' is-selected' : ''}`} onClick={() => setSnapEnabled((v) => !v)} aria-pressed={snapEnabled}><Magnet size={13} />Snap</button>
                {contextView === 'spine' && (
                  <button className={`sp-btn is-sm${spineHorizontal ? ' is-selected' : ''}`} onClick={() => { setSpineHorizontal((v) => !v); setAutoFit(true); }}><RotateCw size={13} />{tx(language, 'Cotor 90°', 'Dorso 90°', 'Spine 90°')}</button>
                )}
                <button className={`sp-btn is-sm${autoFit ? ' is-selected' : ''}`} onClick={() => { setAutoFit(true); applyAutoFitNow(); }}><Scan size={13} />Fit</button>
              </>}

              {studioMode === 'preview' && (
                <div className="desk-cover-segmented">
                  <button type="button" className={!preview3D ? 'is-active' : ''} onClick={() => setPreview3D(false)}>2D</button>
                  <button type="button" className={preview3D ? 'is-active' : ''} onClick={() => setPreview3D(true)}><Box size={13} /> 3D</button>
                </div>
              )}
            </div>

            {studioMode === 'design' && (
              <label className="desk-cover-zoom">
                <input
                  type="range"
                  min={20}
                  max={contextView === 'spine' ? 400 : 200}
                  value={activeZoom}
                  onChange={(event) => {
                    setAutoFit(false);
                    const v = Number(event.target.value);
                    if (contextView === 'spine') setSpineZoom(v);
                    else setZoom(v);
                  }}
                />
                <span>{activeZoom}%</span>
              </label>
            )}
          </div>

          {/* DESIGN MODE */}
          {studioMode === 'design' && (
            <div
              className={`desk-cover-canvas-scroll${spacePressed ? ' is-panning' : ''}`}
              ref={canvasRef}
              onPointerDown={(event) => { if (spacePressed || event.button === 1) startPan(event); }}
              onWheel={(event) => {
                if (!event.ctrlKey && !event.metaKey) return;
                event.preventDefault();
                setAutoFit(false);
                const delta = event.deltaY < 0 ? 8 : -8;
                if (contextView === 'spine') setSpineZoom((z) => Math.max(40, Math.min(400, z + delta)));
                else setZoom((z) => Math.max(20, Math.min(200, z + delta)));
              }}
            >
              <div className="desk-cover-stage" style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}>
                {rulersVisible && (
                  <div className="desk-cover-ruler-h" style={{ width: displayWidthMm * scale }}>
                    {rulerTicks(displayWidthMm).map((t) => <span key={t} style={{ left: t * scale }}>{isEbook ? Math.round((t / KDP_EBOOK_SPEC.widthMm) * KDP_EBOOK_SPEC.widthPx) : t}</span>)}
                  </div>
                )}
                <div className="desk-cover-stage-row">
                  {rulersVisible && (
                    <div className="desk-cover-ruler-v" style={{ height: displayHeightMm * scale }}>
                      {rulerTicks(displayHeightMm).map((t) => <span key={t} style={{ top: t * scale }}>{isEbook ? Math.round((t / KDP_EBOOK_SPEC.heightMm) * KDP_EBOOK_SPEC.heightPx) : t}</span>)}
                    </div>
                  )}

                  <div
                    className="desk-cover-canvas-frame"
                    style={{ width: displayWidthMm * scale, height: displayHeightMm * scale, background: design.background }}
                    tabIndex={0}
                    aria-label={tx(language, showingSpread ? 'Desfășurarea copertei' : 'Suprafața copertei', showingSpread ? 'Apertura copertina' : 'Area copertina', showingSpread ? 'Cover spread' : 'Cover canvas')}
                    onKeyDown={(event) => {
                      if (!selected || selected.locked || ['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)) return;
                      const step = event.shiftKey ? 1 : 0.2;
                      if (event.key === 'ArrowLeft') { event.preventDefault(); patchLayer({ xMm: mm(selected.xMm - step) }); }
                      if (event.key === 'ArrowRight') { event.preventDefault(); patchLayer({ xMm: mm(selected.xMm + step) }); }
                      if (event.key === 'ArrowUp') { event.preventDefault(); patchLayer({ yMm: mm(selected.yMm - step) }); }
                      if (event.key === 'ArrowDown') { event.preventDefault(); patchLayer({ yMm: mm(selected.yMm + step) }); }
                      if (event.key === 'Escape') setSelectedIds([]);
                      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); deleteLayers(selectedIds); }
                    }}
                  >
                    <div
                      className="desk-cover-artboard-inner"
                      style={{
                        width: artboardWidthMm * scale,
                        height: artboardHeightMm * scale,
                        transform: inRotatedSpineView ? `translate(0px, ${artboardWidthMm * scale}px) rotate(-90deg)` : undefined,
                        transformOrigin: '0 0',
                      }}
                    >
                      <svg
                        width="100%"
                        height="100%"
                        viewBox={`0 0 ${artboardWidthMm * scale} ${artboardHeightMm * scale}`}
                        role="img"
                        aria-label={`${showingSpread ? 'complete spread' : activePanel} cover artwork`}
                        onPointerDown={() => setSelectedIds([])}
                      >
                        {(showingSpread || activePanel === 'front') && !design.layers.length && project.coverDataUrl && (
                          <image href={project.coverDataUrl} x={showingSpread ? geometry.front.xMm * scale : 0} y={showingSpread ? geometry.front.yMm * scale : 0} width={widthMm * scale} height={heightMm * scale} preserveAspectRatio="xMidYMid slice" />
                        )}
                        {design.layers.map((layer) => {
                          const target = layer.panel;
                          const offset = showingSpread ? (target === 'front' ? geometry.front : target === 'back' ? geometry.back : geometry.spine) : { xMm: 0, yMm: 0 };
                          if (!showingSpread && target !== activePanel) return null;
                          return (
                            <g
                              key={layer.id}
                              transform={`translate(${offset.xMm * scale} ${offset.yMm * scale})`}
                              style={{ cursor: layer.locked ? 'default' : 'move' }}
                              onPointerDown={(event) => startInteraction(event, layer, 'move')}
                            >
                              {renderLayerSvg(layer, scale)}
                            </g>
                          );
                        })}
                      </svg>

                      {/* Print Guides: Trim, Fold, Safe, Spine Safe, KDP Barcode */}
                      {guidesVisible && showingSpread && design.bleed && (
                        <>
                          <div className="desk-cover-trim" style={{ left: design.bleed.leftMm * scale, top: design.bleed.topMm * scale, width: (geometry.widthMm - design.bleed.leftMm - design.bleed.rightMm) * scale, height: (geometry.heightMm - design.bleed.topMm - design.bleed.bottomMm) * scale }} />
                          <div className="desk-cover-fold" style={{ left: geometry.spine.xMm * scale, top: 0, height: '100%' }} />
                          <div className="desk-cover-fold" style={{ left: (geometry.spine.xMm + geometry.spine.widthMm) * scale, top: 0, height: '100%' }} />
                        </>
                      )}

                      {guidesVisible && showingSpread && design.safeMm > 0 && (['back', 'front'] as const).map((item) => {
                        const rect = item === 'front' ? geometry.front : geometry.back;
                        return <div key={item} className="desk-cover-safe" style={{ left: (rect.xMm + design.safeMm) * scale, top: (rect.yMm + design.safeMm) * scale, width: (rect.widthMm - design.safeMm * 2) * scale, height: (rect.heightMm - design.safeMm * 2) * scale }} />;
                      })}

                      {guidesVisible && !showingSpread && activePanel !== 'spine' && design.safeMm > 0 && (
                        <div className="desk-cover-safe" style={{ inset: design.safeMm * scale }} />
                      )}

                      {/* Distinct Spine Safe Band (0.0625 in = 1.5875 mm each side) + Center Axis */}
                      {guidesVisible && (contextView === 'spine' || (showingSpread && geometry.spine.widthMm > 0)) && (() => {
                        const base = showingSpread ? geometry.spine : { xMm: 0, yMm: 0, widthMm: geometry.spine.widthMm, heightMm };
                        const usefulW = Math.max(0, base.widthMm - KDP_SPINE_SAFE_MARGIN_MM * 2);
                        return (
                          <>
                            <div className="desk-cover-spine-axis" style={{ left: (base.xMm + base.widthMm / 2) * scale, top: base.yMm * scale, height: base.heightMm * scale }} />
                            {usefulW > 0 && <div className="desk-cover-spine-safe" style={{ left: (base.xMm + KDP_SPINE_SAFE_MARGIN_MM) * scale, top: (base.yMm + design.safeMm) * scale, width: usefulW * scale, height: (base.heightMm - design.safeMm * 2) * scale }} />}
                          </>
                        );
                      })()}

                      {/* KDP Reserved ISBN Barcode Guide (Back cover lower-right, never printed) */}
                      {guidesVisible && isKdpPaperback && kdpBarcodeMode === 'kdp-reserved' && (showingSpread || activePanel === 'back') && (() => {
                        const backBase = showingSpread ? geometry.back : { xMm: 0, yMm: 0, widthMm: panelRect.widthMm, heightMm: panelRect.heightMm };
                        return (
                          <div className="desk-cover-kdp-barcode" style={{
                            left: (backBase.xMm + backBase.widthMm - KDP_BARCODE_ZONE_MM.widthMm - KDP_BARCODE_ZONE_MM.marginRightMm) * scale,
                            top: (backBase.yMm + backBase.heightMm - KDP_BARCODE_ZONE_MM.heightMm - KDP_BARCODE_ZONE_MM.marginBottomMm) * scale,
                            width: KDP_BARCODE_ZONE_MM.widthMm * scale,
                            height: KDP_BARCODE_ZONE_MM.heightMm * scale,
                          }}><span>KDP ISBN</span></div>
                        );
                      })()}

                      {/* Temporary Snap Guides */}
                      {snapGuides.xMm !== undefined && <div className="desk-cover-snap-v" style={{ left: ((showingSpread && selected ? (selected.panel === 'front' ? geometry.front.xMm : selected.panel === 'back' ? geometry.back.xMm : geometry.spine.xMm) : 0) + snapGuides.xMm) * scale }} />}
                      {snapGuides.yMm !== undefined && <div className="desk-cover-snap-h" style={{ top: ((showingSpread ? (design.bleed?.topMm || 0) : 0) + snapGuides.yMm) * scale }} />}

                      {/* Selection Bounding Boxes & 8 Resize Handles */}
                      {selectedLayers.map((layer) => {
                        if (!showingSpread && layer.panel !== activePanel) return null;
                        const selOff = showingSpread ? (layer.panel === 'front' ? geometry.front : layer.panel === 'back' ? geometry.back : geometry.spine) : { xMm: 0, yMm: 0 };
                        return (
                          <div
                            key={layer.id}
                            className={`desk-cover-selection${layer.locked ? ' is-locked' : ''}`}
                            style={{ left: (layer.xMm + selOff.xMm) * scale, top: (layer.yMm + selOff.yMm) * scale, width: layer.widthMm * scale, height: layer.heightMm * scale, transform: `rotate(${layer.rotation}deg)` }}
                            onPointerDown={(event) => startInteraction(event, layer, 'move')}
                          >
                            {!layer.locked && selectedLayers.length === 1 && (['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((dir) => (
                              <span key={dir} className={`desk-cover-handle is-${dir}`} onPointerDown={(event) => startInteraction(event, layer, dir)} />
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PREVIEW MODE (Clean 2D or Lightweight CSS 3D, zero guides/handles) */}
          {studioMode === 'preview' && (
            <div className="desk-cover-preview-stage">
              {!preview3D ? (
                <div className="desk-cover-canvas-frame is-preview" style={{ width: artboardWidthMm * Math.min(scale, 2.4), height: artboardHeightMm * Math.min(scale, 2.4), background: design.background }}>
                  <svg width="100%" height="100%" viewBox={`0 0 ${artboardWidthMm * 2.4} ${artboardHeightMm * 2.4}`}>
                    {design.layers.filter((l) => l.visible && (showingSpread || l.panel === activePanel)).map((layer) => {
                      const off = showingSpread ? (layer.panel === 'front' ? geometry.front : layer.panel === 'back' ? geometry.back : geometry.spine) : { xMm: 0, yMm: 0 };
                      return <g key={layer.id} transform={`translate(${off.xMm * 2.4} ${off.yMm * 2.4})`}>{renderLayerSvg(layer, 2.4)}</g>;
                    })}
                  </svg>
                </div>
              ) : (
                <div className="desk-cover-3d-wrap">
                  <div className="desk-cover-3d-scene">
                    <div
                      className="desk-cover-3d-book"
                      style={{
                        width: 240,
                        height: Math.round(240 * (heightMm / widthMm)),
                        transform: `rotateY(${previewAngle}deg) rotateX(6deg)`,
                      }}
                    >
                      <div className="desk-cover-3d-front" style={{ transform: `translateZ(${Math.max(8, Math.round((geometry.spine.widthMm || 10) * 1.4)) / 2}px)` }}>
                        {renderPanelArtwork('front', 2)}
                      </div>
                      <div className="desk-cover-3d-spine" style={{ width: Math.max(8, Math.round((geometry.spine.widthMm || 10) * 1.4)), transform: `rotateY(-90deg) translateZ(${Math.max(8, Math.round((geometry.spine.widthMm || 10) * 1.4)) / 2}px)` }}>
                        {renderPanelArtwork('spine', 2)}
                      </div>
                      <div className="desk-cover-3d-back" style={{ transform: `rotateY(180deg) translateZ(${Math.max(8, Math.round((geometry.spine.widthMm || 10) * 1.4)) / 2}px)` }}>
                        {renderPanelArtwork('back', 2)}
                      </div>
                    </div>
                  </div>
                  <div className="desk-cover-3d-controls">
                    <button type="button" className="sp-btn is-sm" onClick={() => setPreviewAngle(-24)}>{tx(language, 'Față', 'Fronte', 'Front')}</button>
                    <button type="button" className="sp-btn is-sm" onClick={() => setPreviewAngle(75)}>{tx(language, 'Cotor', 'Dorso', 'Spine')}</button>
                    <button type="button" className="sp-btn is-sm" onClick={() => setPreviewAngle(156)}>{tx(language, 'Spate', 'Retro', 'Back')}</button>
                    <input type="range" min={-180} max={180} value={previewAngle} onChange={(e) => setPreviewAngle(Number(e.target.value))} />
                  </div>
                  <small className="desk-cover-3d-note">{tx(language, 'Previzualizare 3D orientativă · nu reprezintă probă de culoare sau simulare exactă a hârtiei.', 'Anteprima 3D indicativa · non rappresenta una prova colore o simulazione carta.', 'Indicative 3D preview · not a color proof or exact paper simulation.')}</small>
                </div>
              )}
            </div>
          )}

          {/* PREFLIGHT MODE */}
          {studioMode === 'preflight' && (
            <div className="desk-cover-preflight-view">
              <div className="desk-cover-preflight-head">
                <div>
                  <h3>{tx(language, 'Verificare copertă', 'Verifica copertina', 'Cover preflight')}</h3>
                  <p>{targetProfile === 'kdp-ebook' ? 'Amazon Kindle eBook (1600 × 2560 px JPEG)' : targetProfile === 'kdp-paperback' ? `Amazon KDP Paperback (${kdpSpec.totalWidthMm.toFixed(2)} × ${kdpSpec.totalHeightMm.toFixed(2)} mm)` : tx(language, 'Copertă generică', 'Copertina generica', 'Generic cover')}</p>
                </div>
                <div className="desk-cover-preflight-actions">
                  {isEbook ? (
                    <button type="button" className="sp-btn is-sm is-primary" disabled={blockerCount > 0} onClick={() => void exportKdpEbookJpeg()}><Download size={14} />{tx(language, 'Exportă JPEG KDP (1600×2560)', 'Esporta JPEG KDP (1600×2560)', 'Export KDP JPEG (1600×2560)')}</button>
                  ) : onGoToExport && (
                    <button type="button" className="sp-btn is-sm is-primary" onClick={onGoToExport}><Download size={14} />{tx(language, 'Publicare și export PDF', 'Pubblicazione ed export PDF', 'Publishing & Export PDF')}</button>
                  )}
                </div>
              </div>
              <div className="desk-cover-preflight-list">
                {preflightIssues.map((issue, idx) => (
                  <article key={`${issue.code}-${issue.layerId || idx}`} className={`desk-cover-issue is-${issue.severity.toLowerCase()}`}>
                    <span>{issue.severity === 'BLOCKER' ? <AlertCircle size={16} /> : issue.severity === 'WARNING' ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}</span>
                    <div>
                      <strong>{issue.code.replaceAll('_', ' ')}</strong>
                      <p>{issue.message}</p>
                      {issue.evidence && <small>{issue.evidence}</small>}
                    </div>
                    {issue.layerId && (
                      <button type="button" className="sp-btn is-sm" onClick={() => focusIssue(issue)}>{tx(language, 'Focalizează', 'Seleziona', 'Focus')}</button>
                    )}
                  </article>
                ))}
                {!preflightIssues.length && <p className="desk-cover-preflight-ok"><Check size={16} /> {tx(language, 'Nicio problemă detectată pe planul copertei.', 'Nessun problema rilevato sul piano copertina.', 'No issues detected on cover plan.')}</p>}
              </div>
            </div>
          )}

          {/* Status bar with guide legend */}
          <div className="desk-cover-status">
            <span>{isEbook ? '1600 × 2560 px · 1:1.6 · RGB' : `${geometry.widthMm.toFixed(2)} × ${geometry.heightMm.toFixed(2)} mm · ${isKdpPaperback ? `KDP (${kdpSpec.spineWidthMm.toFixed(3)} mm ${tx(language, 'cotor', 'dorso', 'spine')})` : design.mode === 'wrap' ? tx(language, 'Wrap complet', 'Wrap completo', 'Full wrap') : tx(language, 'Față', 'Fronte', 'Front')}`}</span>
            {guidesVisible && !isEbook && studioMode === 'design' && (
              <span className="desk-cover-legend">
                <i className="is-trim" />Trim
                <i className="is-safe" />Safe
                {design.mode === 'wrap' && <><i className="is-fold" />Fold</>}
                {isKdpPaperback && <><i className="is-isbn" />ISBN</>}
              </span>
            )}
          </div>
        </section>

        {/* Right Contextual Inspector (Layer Properties + Document/KDP Settings) */}
        <aside className="desk-cover-inspector">
          <div className="desk-cover-inspector-tabs">
            <button type="button" className={inspectorTab === 'layer' ? 'is-active' : ''} onClick={() => setInspectorTab('layer')}>{tx(language, 'Strat', 'Livello', 'Layer')}</button>
            <button type="button" className={inspectorTab === 'document' ? 'is-active' : ''} onClick={() => setInspectorTab('document')}>{tx(language, 'Document & KDP', 'Documento & KDP', 'Document & KDP')}</button>
          </div>

          {inspectorTab === 'document' || (!selected && selectedLayers.length === 0) ? (
            <div className="desk-cover-doc-panel">
              <div className="desk-cover-field">
                <span>{tx(language, 'Mod copertă', 'Modalità copertina', 'Cover mode')}</span>
                <div className="desk-cover-pills">
                  <button type="button" className={design.mode === 'front' ? 'is-active' : ''} onClick={() => { save({ ...design, mode: 'front' }); setContextView('front'); }}>{tx(language, 'Doar față', 'Solo fronte', 'Front only')}</button>
                  <button type="button" className={design.mode === 'wrap' ? 'is-active' : ''} disabled={isEbook} onClick={() => { save({ ...design, mode: 'wrap' }); setContextView('spread'); }}>{tx(language, 'Wrap complet', 'Wrap completo', 'Full wrap')}</button>
                </div>
              </div>

              {isKdpPaperback && (
                <div className="desk-cover-kdp-box">
                  <strong>Amazon KDP Paperback</strong>
                  <div className="desk-cover-field">
                    <span>{tx(language, 'Tip hârtie / interior', 'Tipo carta / interno', 'Paper / interior')}</span>
                    <div className="desk-cover-pills">
                      {([
                        ['white', tx(language, 'Alb', 'Bianca', 'White')],
                        ['cream', tx(language, 'Crem', 'Crema', 'Cream')],
                        ['standard-color', tx(language, 'Color std.', 'Colore std.', 'Std. color')],
                        ['premium-color', tx(language, 'Color prem.', 'Colore prem.', 'Prem. color')],
                      ] as const).map(([stock, lbl]) => (
                        <button key={stock} type="button" className={kdpPaper === stock ? 'is-active' : ''} onClick={() => {
                          setKdpPaper(stock);
                          save(applyKdpPaperbackToCover(design, baseTrimW, baseTrimH, kdpPages, stock, pageCountSource));
                        }}>{lbl}</button>
                      ))}
                    </div>
                  </div>
                  <label>
                    {tx(language, `Număr pagini (${pageCountSource})`, `Numero pagine (${pageCountSource})`, `Page count (${pageCountSource})`)}
                    <input type="number" min={24} max={828} value={kdpPages} onChange={(e) => {
                      const n = Number(e.target.value) || 24;
                      setKdpPages(n);
                      setPageCountSource('manual');
                      save(applyKdpPaperbackToCover(design, baseTrimW, baseTrimH, n, kdpPaper, 'manual'));
                    }} />
                  </label>
                  <dl className="desk-cover-kdp-dl">
                    <div><dt>{tx(language, 'Cotor exact', 'Dorso esatto', 'Exact spine')}</dt><dd>{kdpSpec.spineWidthMm.toFixed(3)} mm</dd></div>
                    <div><dt>{tx(language, 'Zonă utilă cotor', 'Area utile dorso', 'Spine safe width')}</dt><dd>{kdpSpec.spineUsefulWidthMm.toFixed(3)} mm</dd></div>
                    <div><dt>{tx(language, 'Wrap total', 'Wrap totale', 'Total wrap')}</dt><dd>{kdpSpec.totalWidthMm.toFixed(2)} × {kdpSpec.totalHeightMm.toFixed(2)} mm</dd></div>
                    <div><dt>{tx(language, 'Text pe cotor', 'Testo sul dorso', 'Spine text')}</dt><dd>{kdpSpec.allowsSpineText ? tx(language, 'Permis (>79p)', 'Consentito (>79p)', 'Allowed (>79p)') : tx(language, 'Blocat (≤79p)', 'Bloccato (≤79p)', 'Blocked (≤79p)')}</dd></div>
                  </dl>
                  <div className="desk-cover-field">
                    <span>{tx(language, 'Cod de bare ISBN', 'Codice a barre ISBN', 'ISBN Barcode')}</span>
                    <div className="desk-cover-pills">
                      <button type="button" className={kdpBarcodeMode === 'kdp-reserved' ? 'is-active' : ''} onClick={() => setKdpBarcodeMode('kdp-reserved')}>{tx(language, 'KDP adaugă', 'KDP aggiunge', 'KDP adds')}</button>
                      <button type="button" className={kdpBarcodeMode === 'author-provided' ? 'is-active' : ''} onClick={() => setKdpBarcodeMode('author-provided')}>{tx(language, 'Cod propriu', 'Proprio', 'Own barcode')}</button>
                    </div>
                  </div>
                  <a className="desk-cover-ext-link" href={KDP_PROVIDER_RULES.sources.calculator} target="_blank" rel="noreferrer">
                    <ExternalLink size={12} /> KDP Cover Calculator ({KDP_PROVIDER_RULES.checkedDate})
                  </a>
                </div>
              )}

              {isEbook && (
                <div className="desk-cover-kdp-box">
                  <strong>Amazon Kindle eBook</strong>
                  <dl className="desk-cover-kdp-dl">
                    <div><dt>{tx(language, 'Rezoluție', 'Risoluzione', 'Dimensions')}</dt><dd>1600 × 2560 px</dd></div>
                    <div><dt>{tx(language, 'Raport', 'Rapporto', 'Ratio')}</dt><dd>1 : 1.6 · RGB</dd></div>
                  </dl>
                  <button type="button" className="sp-btn is-sm is-primary" onClick={() => void exportKdpEbookJpeg()}><Download size={13} />{tx(language, 'Exportă JPEG KDP', 'Esporta JPEG KDP', 'Export KDP JPEG')}</button>
                </div>
              )}

              <label>{tx(language, 'Fundal copertă', 'Sfondo copertina', 'Cover background')}<input type="color" value={design.background} onChange={(event) => save({ ...design, background: event.target.value })} /></label>
              <label>{tx(language, 'Zonă sigură (mm)', 'Area sicura (mm)', 'Safe margin (mm)')}<input type="number" min={0} max={100} step={0.1} value={design.safeMm} onChange={(event) => save({ ...design, safeMm: Number(event.target.value) })} /></label>
              {design.mode === 'wrap' && !isKdpPaperback && (
                <>
                  <label>{tx(language, 'Cotor manual (mm)', 'Dorso manuale (mm)', 'Manual spine (mm)')}<input type="number" min={0} max={100} step={0.1} value={design.spine.widthMm} onChange={(event) => save({ ...design, spine: { ...design.spine, widthMm: Number(event.target.value), needsReview: true, confirmedBySupplier: false } })} /></label>
                  <label>{tx(language, 'Sursă cotor', 'Fonte dorso', 'Spine source')}<input value={design.spine.source} onChange={(event) => save({ ...design, spine: { ...design.spine, source: event.target.value } })} /></label>
                </>
              )}
              <small className="desk-cover-doc-note">{tx(language, 'Spațiu culoare: RGB (PDF/X și CMYK nu sunt generate în această versiune).', 'Spazio colore: RGB (PDF/X e CMYK non sono generati in questa versione).', 'Color space: RGB (PDF/X and CMYK are not produced in this version).')}</small>
            </div>
          ) : selectedLayers.length > 1 ? (
            <div className="desk-cover-multi-panel">
              <strong>{selectedLayers.length} {tx(language, 'straturi selectate', 'livelli selezionati', 'layers selected')}</strong>
              <div className="desk-cover-field">
                <span>{tx(language, 'Aliniere', 'Allineamento', 'Align')}</span>
                <div className="desk-cover-pills is-3">
                  <button type="button" onClick={() => alignSelected('left')}>{tx(language, 'Stânga', 'Sinistra', 'Left')}</button>
                  <button type="button" onClick={() => alignSelected('center-h')}>{tx(language, 'Centru X', 'Centro X', 'Center X')}</button>
                  <button type="button" onClick={() => alignSelected('right')}>{tx(language, 'Dreapta', 'Destra', 'Right')}</button>
                  <button type="button" onClick={() => alignSelected('top')}>{tx(language, 'Sus', 'Alto', 'Top')}</button>
                  <button type="button" onClick={() => alignSelected('center-v')}>{tx(language, 'Centru Y', 'Centro Y', 'Center Y')}</button>
                  <button type="button" onClick={() => alignSelected('bottom')}>{tx(language, 'Jos', 'Basso', 'Bottom')}</button>
                </div>
              </div>
              {selectedLayers.length >= 3 && (
                <div className="desk-cover-field">
                  <span>{tx(language, 'Distribuie', 'Distribuisci', 'Distribute')}</span>
                  <div className="desk-cover-pills">
                    <button type="button" onClick={() => distributeSelected('h')}>{tx(language, 'Orizontal', 'Orizzontale', 'Horizontal')}</button>
                    <button type="button" onClick={() => distributeSelected('v')}>{tx(language, 'Vertical', 'Verticale', 'Vertical')}</button>
                  </div>
                </div>
              )}
              <button type="button" className="sp-btn is-sm desk-cover-delete-btn" onClick={() => deleteLayers(selectedIds)}><Trash2 size={13} />{tx(language, 'Șterge selecția', 'Elimina selezione', 'Delete selection')}</button>
            </div>
          ) : selected && (
            <>
              <label>{tx(language, 'Nume', 'Nome', 'Name')}<input value={selected.name} onChange={(event) => patchLayer({ name: event.target.value })} /></label>
              <div className="desk-cover-layer-actions">
                <button title={tx(language, 'Duplică', 'Duplica', 'Duplicate')} onClick={() => { const copyLayer = { ...clone(selected), id: id(), name: `${selected.name} copy`, xMm: selected.xMm + 2, yMm: selected.yMm + 2 }; save({ ...design, layers: [...design.layers, copyLayer] }); setSelectedIds([copyLayer.id]); }}><Copy size={14} /></button>
                <button title={tx(language, 'Mai sus', 'Sposta avanti', 'Move forward')} onClick={() => moveOrder(1)}><ArrowUp size={14} /></button>
                <button title={tx(language, 'Mai jos', 'Sposta indietro', 'Move backward')} onClick={() => moveOrder(-1)}><ArrowDown size={14} /></button>
                <button title={selected.locked ? tx(language, 'Deblochează', 'Sblocca', 'Unlock') : tx(language, 'Blochează', 'Blocca', 'Lock')} onClick={() => save({ ...design, layers: design.layers.map((item) => (item.id === selected.id ? { ...item, locked: !item.locked } : item)) })}>{selected.locked ? <Lock size={14} /> : <Unlock size={14} />}</button>
                <button title={tx(language, 'Șterge', 'Elimina', 'Delete')} onClick={() => deleteLayers([selected.id])}><Trash2 size={14} /></button>
              </div>
              <div className="desk-cover-quick-fit">
                <button type="button" className="sp-btn is-sm" disabled={selected.locked} onClick={() => alignSelected('center-h')}>{tx(language, 'Centrează', 'Centra', 'Center')}</button>
                {selected.kind === 'image' && (
                  <button type="button" className="sp-btn is-sm" disabled={selected.locked} onClick={() => {
                    const targetRect = selected.panel === 'front' ? geometry.front : selected.panel === 'back' ? geometry.back : geometry.spine;
                    save({ ...design, layers: design.layers.map((item) => (item.id === selected.id ? { ...item, xMm: 0, yMm: 0, widthMm: mm(targetRect.widthMm), heightMm: mm(targetRect.heightMm), fit: 'cover' } : item)) });
                  }}>{tx(language, 'Umple panoul', 'Riempi pannello', 'Fill panel')}</button>
                )}
                <button type="button" className="sp-btn is-sm desk-cover-delete-btn" onClick={() => deleteLayers([selected.id])}><Trash2 size={13} />{tx(language, 'Șterge', 'Elimina', 'Delete')}</button>
              </div>

              {!isEbook && design.mode === 'wrap' && (
                <div className="desk-cover-field">
                  <span>{tx(language, 'Zonă copertă', 'Zona copertina', 'Cover zone')}</span>
                  <div className="desk-cover-pills is-3">
                    {(['back', 'spine', 'front'] as CoverPanel[]).map((p) => (
                      <button key={p} type="button" className={selected.panel === p ? 'is-active' : ''} disabled={selected.locked} onClick={() => patchLayer({ panel: p })}>
                        {p === 'front' ? tx(language, 'Față', 'Fronte', 'Front') : p === 'back' ? tx(language, 'Spate', 'Retro', 'Back') : tx(language, 'Cotor', 'Dorso', 'Spine')}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selected.kind === 'text' && (
                <>
                  <div className="desk-cover-field">
                    <span>{tx(language, 'Sursă text', 'Fonte testo', 'Text source')}</span>
                    <div className="desk-cover-pills">
                      {([
                        ['free', tx(language, 'Text liber', 'Testo libero', 'Free text')],
                        ['title', tx(language, 'Titlu', 'Titolo', 'Title')],
                        ['subtitle', tx(language, 'Subtitlu', 'Sottotitolo', 'Subtitle')],
                        ['author', tx(language, 'Autor', 'Autore', 'Author')],
                      ] as const).map(([val, lbl]) => (
                        <button key={val} type="button" className={(selected.binding || 'free') === val ? 'is-active' : ''} disabled={selected.locked} onClick={() => {
                          const seeded = val === 'title' ? project.title : val === 'subtitle' ? project.subtitle : val === 'author' ? project.author : (selected.text || project.title);
                          patchLayer({ binding: val, text: seeded });
                        }}>{lbl}</button>
                      ))}
                    </div>
                  </div>
                  <label>{tx(language, 'Text afișat pe copertă', 'Testo sulla copertina', 'Cover text')}<textarea rows={3} value={selected.binding === 'title' ? project.title : selected.binding === 'subtitle' ? project.subtitle : selected.binding === 'author' ? project.author : (selected.text || '')} placeholder={tx(language, 'Scrie titlul sau alt nume…', 'Scrivi il titolo o un altro nome…', 'Type title or custom text…')} disabled={selected.locked} onChange={(event) => patchLayer({ binding: 'free', text: event.target.value })} /></label>
                  <div className="desk-cover-field desk-cover-font-picker" ref={fontMenuRef}>
                    <span>{tx(language, 'Font', 'Carattere', 'Font')}</span>
                    <button type="button" className={`desk-cover-font-trigger${fontMenuOpen ? ' is-open' : ''}`} disabled={selected.locked} aria-haspopup="listbox" aria-expanded={fontMenuOpen} onClick={() => { setFontMenuOpen((v) => !v); setFontQuery(''); }}>
                      <span style={{ fontFamily: `"${selected.fontFamily || 'Noto Serif'}", Georgia, serif` }}>{selected.fontFamily || 'Noto Serif'}</span>
                      <ChevronDown size={14} />
                    </button>
                    {fontMenuOpen && (
                      <div className="desk-cover-font-menu" role="listbox">
                        <input type="text" autoFocus value={fontQuery} placeholder={tx(language, 'Caută font…', 'Cerca carattere…', 'Search font…')} onChange={(event) => setFontQuery(event.target.value)} />
                        <div className="desk-cover-font-list">
                          {coverFontOptions.map((family) => {
                            const active = (selected.fontFamily || 'Noto Serif').toLowerCase() === family.toLowerCase();
                            return (
                              <button key={family} type="button" role="option" aria-selected={active} className={active ? 'is-active' : ''} style={{ fontFamily: `"${family}", Georgia, serif` }} onClick={() => { patchLayer({ fontFamily: family }); setFontMenuOpen(false); }}>
                                <span>{family}</span>{active && <Check size={13} />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                  <label>{tx(language, 'Dimensiune (pt)', 'Dimensione (pt)', 'Size (pt)')}<div className="desk-cover-size-row"><input type="range" min={8} max={96} value={Math.min(96, Math.max(8, selected.fontSizePt || 18))} disabled={selected.locked} onChange={(event) => patchLayer({ fontSizePt: Number(event.target.value) })} /><input type="number" min={4} max={300} value={selected.fontSizePt || 18} disabled={selected.locked} onChange={(event) => patchLayer({ fontSizePt: Number(event.target.value) })} /></div></label>
                  <div className="desk-cover-fields">
                    <label>{tx(language, 'Interlinie', 'Interlinea', 'Line height')}<input type="number" min={0.8} max={3} step={0.05} value={selected.lineHeight ?? 1.2} disabled={selected.locked} onChange={(e) => patchLayer({ lineHeight: Number(e.target.value) })} /></label>
                    <label>{tx(language, 'Spațiere (em)', 'Tracking (em)', 'Tracking (em)')}<input type="number" min={-0.1} max={1} step={0.02} value={selected.letterSpacingEm ?? 0} disabled={selected.locked} onChange={(e) => patchLayer({ letterSpacingEm: Number(e.target.value) })} /></label>
                  </div>
                  <div className="desk-cover-field"><span>{tx(language, 'Aliniere', 'Allineamento', 'Alignment')}</span><div className="desk-cover-pills is-3">{([['left', tx(language, 'Stânga', 'Sinistra', 'Left')], ['center', tx(language, 'Centru', 'Centro', 'Center')], ['right', tx(language, 'Dreapta', 'Destra', 'Right')]] as const).map(([val, lbl]) => <button key={val} type="button" className={(selected.align || 'center') === val ? 'is-active' : ''} disabled={selected.locked} onClick={() => patchLayer({ align: val })}>{lbl}</button>)}</div></div>
                  <div className="desk-cover-field"><span>{tx(language, 'Greutate', 'Peso', 'Weight')}</span><div className="desk-cover-pills">{([[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold']] as const).map(([val, lbl]) => <button key={val} type="button" className={(selected.fontWeight || 400) === val ? 'is-active' : ''} disabled={selected.locked} onClick={() => patchLayer({ fontWeight: val })}>{lbl}</button>)}</div></div>
                </>
              )}

              {selected.kind === 'shape' && (
                <div className="desk-cover-fields">
                  <label>{tx(language, 'Contur', 'Bordo', 'Stroke')}<input type="color" value={selected.stroke || '#20252b'} disabled={selected.locked} onChange={(e) => patchLayer({ stroke: e.target.value })} /></label>
                  <label>{tx(language, 'Grosime mm', 'Spessore mm', 'Stroke mm')}<input type="number" min={0} max={20} step={0.2} value={selected.strokeWidthMm ?? 0} disabled={selected.locked} onChange={(e) => patchLayer({ strokeWidthMm: Number(e.target.value) })} /></label>
                  <label>{tx(language, 'Colțuri mm', 'Raggio mm', 'Radius mm')}<input type="number" min={0} max={100} step={0.5} value={selected.borderRadiusMm ?? 0} disabled={selected.locked} onChange={(e) => patchLayer({ borderRadiusMm: Number(e.target.value) })} /></label>
                </div>
              )}

              {selected.kind !== 'image' && (
                <label>{tx(language, 'Culoare', 'Colore', 'Color')}<input type="color" value={selected.fill || '#20252b'} disabled={selected.locked} onChange={(event) => patchLayer({ fill: event.target.value })} /></label>
              )}

              <div className="desk-cover-fields">
                {(['xMm', 'yMm', 'widthMm', 'heightMm', 'rotation', 'opacity'] as const).map((key) => (
                  <label key={key}>
                    {key === 'xMm' ? 'X mm' : key === 'yMm' ? 'Y mm' : key === 'widthMm' ? tx(language, 'Lățime mm', 'Larghezza mm', 'Width mm') : key === 'heightMm' ? tx(language, 'Înălțime mm', 'Altezza mm', 'Height mm') : key === 'rotation' ? tx(language, 'Rotire °', 'Rotazione °', 'Rotation °') : tx(language, 'Opacitate', 'Opacità', 'Opacity')}
                    <input type="number" step={key === 'opacity' ? 0.05 : 0.1} min={key === 'opacity' ? 0 : undefined} max={key === 'opacity' ? 1 : undefined} value={selected[key]} disabled={selected.locked} onChange={(event) => patchLayer({ [key]: Number(event.target.value) })} />
                  </label>
                ))}
              </div>

              {selected.kind === 'image' && (
                <>
                  {selectedImagePpi && (
                    <div className={`desk-cover-ppi-badge${selectedImagePpi.minPpi < 300 ? ' is-warn' : ''}`}>
                      <strong>{selectedImagePpi.minPpi} PPI</strong>
                      <span>{selectedImagePpi.sourceWidthPx} × {selectedImagePpi.sourceHeightPx} px · {selectedImagePpi.minPpi >= 300 ? tx(language, 'Optimizat tipar', 'Ottimale stampa', 'Print ready') : tx(language, 'Sub 300 PPI tipar', 'Sotto 300 PPI stampa', 'Below 300 PPI print')}</span>
                    </div>
                  )}
                  <label className="desk-cover-check"><input type="checkbox" checked={selected.aspectLocked !== false} onChange={(event) => save({ ...design, layers: design.layers.map((item) => (item.id === selected.id ? { ...item, aspectLocked: event.target.checked } : item)) })} />{tx(language, 'Păstrează proporțiile', 'Mantieni proporzioni', 'Lock aspect ratio')}</label>
                  <div className="desk-cover-field">
                    <span>{tx(language, 'Încadrare', 'Adattamento', 'Image fit')}</span>
                    <div className="desk-cover-pills">
                      <button type="button" className={(selected.fit || 'cover') === 'cover' ? 'is-active' : ''} disabled={selected.locked} onClick={() => patchLayer({ fit: 'cover' })}>{tx(language, 'Umple / decupează', 'Riempi / ritaglia', 'Fill / crop')}</button>
                      <button type="button" className={selected.fit === 'contain' ? 'is-active' : ''} disabled={selected.locked} onClick={() => patchLayer({ fit: 'contain' })}>{tx(language, 'Potrivește', 'Adatta', 'Fit')}</button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </aside>
      </div>
      {message && <p role="status" className="desk-cover-toast">{message}</p>}
    </main>
  );
}
