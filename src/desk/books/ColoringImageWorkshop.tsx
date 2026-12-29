import { rememberColoring } from './overviewModel';
import { DeskButton, DeskRange, DeskSearch, PanelSection } from '../SignatureControls';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, Image as OriginalIcon, PenLine, PenTool, Pencil, ScanLine,
  CopyCheck,
  Crop,
  Eraser,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Scan,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import type { SapiraBookProject } from './booksStore';
import {
  COLORING_WORKSHOP_PRESETS,
  DEFAULT_COLORING_RECIPE,
  applyColoringRecipeToMaterial,
  batchApplyColoringRecipe,
  emptyColoringStudioData,
  isColoringRecipeIdentity,
  resetColoringMaterialRecipe,
  type ColoringEditRecipe,
  type ColoringLineArtMode,
  type ColoringStudioData,
  type ColoringWorkshopPreset,
} from './coloringModel';
import { detectAutoTrimCropFromDataUrl, renderColoringMaterialWithRecipe } from './coloringWorkshop';
import { SapiraSelect } from './SapiraSelect';

export function ColoringWorkshop({
  project,
  initialMaterialId,
  onDraftChange,
  language,
  saveStateLabel,
  onChange,
  onGoToMaterials,
}: {
  project: SapiraBookProject;
  initialMaterialId?: string;
  onDraftChange?: (pending: boolean) => void;
  language: SapiraLanguage;
  saveStateLabel: string;
  onChange: (next: ColoringStudioData) => void;
  onGoToMaterials: () => void;
}) {
  const data = project.coloringStudio || emptyColoringStudioData();
  const orderedMaterials = useMemo(
    () => [...data.materials].sort((a, b) => a.order - b.order),
    [data.materials],
  );

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialMaterialId && data.materials.some((m) => m.id === initialMaterialId)) return initialMaterialId;
    return orderedMaterials[0]?.id || '';
  });

  useEffect(() => {
    if (selectedId && !data.materials.some((m) => m.id === selectedId)) {
      setSelectedId(orderedMaterials[0]?.id || '');
    } else if (!selectedId && orderedMaterials[0]) {
      setSelectedId(orderedMaterials[0].id);
    }
  }, [data.materials, orderedMaterials, selectedId]);
  useEffect(() => {
    rememberColoring(project.id, 'coloring-workshop', selectedId);
  }, [project.id, selectedId]);

  const activeMaterial = data.materials.find((m) => m.id === selectedId) || null;
  const activeAsset = activeMaterial ? data.assets[activeMaterial.assetRef] : undefined;
  const savedRecipe: ColoringEditRecipe = activeMaterial?.editRecipe || DEFAULT_COLORING_RECIPE;

  const [draft, setDraft] = useState<ColoringEditRecipe>(() => structuredClone(savedRecipe));
  const [showBefore, setShowBefore] = useState(false);
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [status, setStatus] = useState('');
  const [eraserActive, setEraserActive] = useState(false);
  const [eraserRadiusPct, setEraserRadiusPct] = useState(1.4); // % of max dimension
  const [erasingNow, setErasingNow] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'edited' | 'original'>('all');
  const [browserCollapsed, setBrowserCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const lastEraserPointRef = useRef<{ x: number; y: number } | null>(null);

  const selectMaterial = (nextId: string) => {
    if (nextId === selectedId) return;
    if (JSON.stringify(draft) !== JSON.stringify(savedRecipe)) {
      const discard = window.confirm(tr(language, {
        ro: 'Există modificări neaplicate. Le abandonezi și schimbi ilustrația?',
        it: 'Ci sono modifiche non applicate. Vuoi scartarle e cambiare illustrazione?',
        en: 'You have unapplied changes. Discard them and switch illustrations?',
      }));
      if (!discard) return;
    }
    setSelectedId(nextId);
    setEraserActive(false);
    setErasingNow(false);
    lastEraserPointRef.current = null;
  };

  const visibleMaterials = useMemo(() => orderedMaterials.filter((m) => {
    const matchesText = `${m.label} ${m.originalFileName}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    const edited = !isColoringRecipeIdentity(m.editRecipe);
    return matchesText && (statusFilter === 'all' || (statusFilter === 'edited' ? edited : !edited));
  }), [orderedMaterials, query, statusFilter]);

  const addSpotAtPointer = (e: React.PointerEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    if (!img || !eraserActive || showBefore) return;
    const rect = img.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const radius = Math.max(0.002, Math.min(0.15, eraserRadiusPct / 100));
    const previousPoint = lastEraserPointRef.current;
    lastEraserPointRef.current = { x, y };
    setDraft((prev) => {
      const existing = prev.eraseSpots || [];
      const last = existing[existing.length - 1];
      if (previousPoint) {
        const dx = (x - previousPoint.x) * (activeAsset?.widthPx || 1);
        const dy = (y - previousPoint.y) * (activeAsset?.heightPx || 1);
        const distance = Math.hypot(dx, dy);
        const spacing = Math.max(1, radius * Math.max(activeAsset?.widthPx || 1, activeAsset?.heightPx || 1) * 0.35);
        const steps = Math.min(120, Math.max(1, Math.ceil(distance / spacing)));
        if (distance < spacing * 0.5 && last && Math.hypot(last.x - x, last.y - y) < radius * 0.35) return prev;
        const additions = Array.from({ length: steps }, (_, index) => {
          const t = (index + 1) / steps;
          return { x: previousPoint.x + (x - previousPoint.x) * t, y: previousPoint.y + (y - previousPoint.y) * t, radius };
        });
        return { ...prev, eraseSpots: [...existing, ...additions].slice(-500) };
      }
      return { ...prev, eraseSpots: [...existing, { x, y, radius }].slice(-500) };
    });
  };

  const handleAutoTrim = async () => {
    if (!activeAsset) return;
    try {
      const crop = await detectAutoTrimCropFromDataUrl(activeAsset.dataUrl, 0.025);
      if (!crop) {
        setStatus(tr(language, { ro: 'Imaginea este deja încadrată strâns (fără margini albe excedentare).', it: 'L’immagine è già rifilata.', en: 'Image is already tightly framed.' }));
        return;
      }
      setDraft((prev) => ({ ...prev, crop }));
      setStatus(tr(language, { ro: `Decupare propusă: x ${Math.round(crop.x * 100)}%, y ${Math.round(crop.y * 100)}%, ${Math.round(crop.width * 100)}% × ${Math.round(crop.height * 100)}%. Previzualizează și apasă Aplică pentru salvare.`, it: `Ritaglio proposto: x ${Math.round(crop.x * 100)}%, y ${Math.round(crop.y * 100)}%, ${Math.round(crop.width * 100)}% × ${Math.round(crop.height * 100)}%.`, en: `Proposed crop: x ${Math.round(crop.x * 100)}%, y ${Math.round(crop.y * 100)}%, ${Math.round(crop.width * 100)}% × ${Math.round(crop.height * 100)}%. Review the preview, then Apply to save.` }));
    } catch {
      setStatus(tr(language, { ro: 'Nu s-a putut calcula auto-trim.', it: 'Impossibile calcolare auto-trim.', en: 'Auto-trim failed.' }));
    }
  };

  useEffect(() => {
    setDraft(structuredClone(activeMaterial?.editRecipe || DEFAULT_COLORING_RECIPE));
    setShowBefore(false);
    setStatus('');
  }, [activeMaterial?.id, activeMaterial?.recipeRevision]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (erasingNow) {
        setErasingNow(false);
        lastEraserPointRef.current = null;
      }
      setEraserActive(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [erasingNow]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(savedRecipe);

  useEffect(() => {
    onDraftChange?.(dirty);
    return () => onDraftChange?.(false);
  }, [dirty, onDraftChange]);

  // Render live bounded preview whenever draft or asset changes
  useEffect(() => {
    if (!activeAsset) {
      setPreviewUrl(null);
      return;
    }
    if (isColoringRecipeIdentity(draft)) {
      setPreviewUrl(activeAsset.dataUrl);
      setRendering(false);
      return;
    }
    let cancelled = false;
    setRendering(true);
    const timer = window.setTimeout(() => {
      void renderColoringMaterialWithRecipe(activeAsset.dataUrl, draft, 1200)
        .then((res) => {
          if (!cancelled) {
            setPreviewUrl(res.dataUrl);
            setRendering(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setStatus(tr(language, { ro: 'Previzualizarea nu a putut fi redată. Rețeta rămâne neaplicată.', it: 'Anteprima non disponibile. La ricetta non è stata applicata.', en: 'Preview rendering failed. The recipe remains unapplied.' }));
            setRendering(false);
          }
        });
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeAsset, draft, language]);

  const applyPreset = (preset: ColoringWorkshopPreset) => {
    setDraft((prev) => ({
      ...prev,
      ...COLORING_WORKSHOP_PRESETS[preset],
      version: 1,
    }));
  };

  const rotateBy = (delta: 90 | -90) => {
    setDraft((prev) => ({
      ...prev,
      rotateDeg: (((prev.rotateDeg + delta) % 360) + 360) % 360 as 0 | 90 | 180 | 270,
    }));
  };

  const applyMarginCrop = (insetPct: number) => {
    if (insetPct <= 0) {
      setDraft((prev) => ({ ...prev, crop: null }));
      return;
    }
    const inset = Math.min(0.35, insetPct / 100);
    setDraft((prev) => ({
      ...prev,
      crop: { x: inset, y: inset, width: 1 - inset * 2, height: 1 - inset * 2 },
    }));
  };

  const commitDraft = () => {
    if (!activeMaterial) return;
    onChange(applyColoringRecipeToMaterial(data, activeMaterial.id, draft));
    setStatus(tr(language, { ro: 'Rețeta nedistructivă a fost aplicată.', it: 'Ricetta non distruttiva applicata.', en: 'Non-destructive recipe applied.' }));
  };

  const resetToOriginal = () => {
    if (!activeMaterial) return;
    onChange(resetColoringMaterialRecipe(data, activeMaterial.id));
    setDraft(structuredClone(DEFAULT_COLORING_RECIPE));
    setStatus(tr(language, { ro: 'Resetat la originalul imutabil.', it: 'Ripristinato all’originale.', en: 'Reset to immutable original.' }));
  };

  const applyToAllMaterials = () => {
    if (!data.materials.length) return;
    const ok = window.confirm(tr(language, {
      ro: `Aplici setările de linie/curățare (${draft.preset}) pe toate cele ${data.materials.length} materiale? Rotirile și decupările individuale rămân neschimbate, iar originalele rămân intacte.`,
      it: `Applicare le impostazioni di linea/pulizia su tutti i ${data.materials.length} materiali? Rotazioni e ritagli individuali restano invariati.`,
      en: `Apply current line-art/cleanup settings to all ${data.materials.length} materials? Per-item rotation/crop and originals remain untouched.`,
    }));
    if (!ok) return;
    const { preset, lineArtMode, threshold, contrast, whiteClean, inkBoost, despeckle, invert, transparentWhite } = draft;
    onChange(
      batchApplyColoringRecipe(
        data,
        data.materials.map((m) => m.id),
        { preset, lineArtMode, threshold, contrast, whiteClean, inkBoost, despeckle, invert, transparentWhite },
      ),
    );
    setStatus(tr(language, { ro: `Aplicat pe toate ${data.materials.length} materialele.`, it: `Applicato a tutti i ${data.materials.length} materiali.`, en: `Applied to all ${data.materials.length} materials.` }));
  };

  if (!orderedMaterials.length) {
    return (
      <section className="desk-coloring-studio">
        <div className="desk-coloring-empty">
          <ImagePlus size={36} />
          <h2>{tr(language, { ro: 'Atelierul de imagine necesită ilustrații.', it: 'Il laboratorio immagini richiede illustrazioni.', en: 'Image Workshop needs illustrations.' })}</h2>
          <p>{tr(language, { ro: 'Importă mai întâi fișiere PNG sau JPEG în tab-ul Ilustrații pentru a le pregăti pentru colorat (curățare fundal, contur alb-negru, rotire, decupare).', it: 'Importa prima file PNG o JPEG in Illustrazioni per prepararli al libro da colorare.', en: 'Import PNG or JPEG files in Illustrations first to prepare clean black-and-white line art.' })}</p>
          <button type="button" className="sp-btn is-primary" onClick={onGoToMaterials}>
            {tr(language, { ro: 'Mergi la Ilustrații', it: 'Vai a Illustrazioni', en: 'Go to Illustrations' })}
          </button>
        </div>
      </section>
    );
  }

  const currentCropPct = draft.crop ? Math.round(draft.crop.x * 100) : 0;
  const croppedWidthPx = activeAsset ? Math.round(activeAsset.widthPx * (draft.crop?.width ?? 1)) : 1;
  const croppedHeightPx = activeAsset ? Math.round(activeAsset.heightPx * (draft.crop?.height ?? 1)) : 1;
  const outputWidthPx = draft.rotateDeg === 90 || draft.rotateDeg === 270 ? croppedHeightPx : croppedWidthPx;

  return (
    <section className="desk-coloring-studio">
      <header className="desk-coloring-head">
        <div className="desk-coloring-head-title">
          <h1 title={activeMaterial?.label || project.title}>{activeMaterial?.label || project.title}</h1>
          <small>{activeAsset ? `${activeAsset.widthPx} × ${activeAsset.heightPx} px` : ''} · {dirty ? tr(language, { ro: 'Modificări neaplicate', it: 'Modifiche non applicate', en: 'Unapplied changes' }) : saveStateLabel}</small>
          <small role="status">{rendering && tr(language, {ro:'Se procesează…',it:'Elaborazione…',en:'Processing…'})}</small>
        </div>
        <div className="desk-coloring-head-actions">
          <button type="button" aria-pressed={eraserActive} className={`sp-btn is-sm${eraserActive ? ' is-selected' : ''}`} onClick={() => { setEraserActive((v) => !v); setShowBefore(false); }}>
            <Eraser size={14} />{tr(language, { ro: 'Radieră albă', it: 'Gomma bianca', en: 'Spot eraser' })}
            {(draft.eraseSpots?.length || 0) > 0 && <b className="desk-coloring-pill-count">{draft.eraseSpots?.length}</b>}
          </button>
          <button type="button" aria-pressed={showBefore} className={`sp-btn is-sm${showBefore ? ' is-selected' : ''}`} onClick={() => setShowBefore((v) => !v)}>
            <Eye size={14} />{showBefore ? tr(language, { ro: 'Vezi După', it: 'Vedi Dopo', en: 'Show After' }) : tr(language, { ro: 'Înainte / După', it: 'Prima / Dopo', en: 'Before / After' })}
          </button>
          <button type="button" aria-pressed={zoom === 'fit'} className={`sp-btn is-sm${zoom === 'fit' ? ' is-selected' : ''}`} onClick={() => setZoom('fit')}>
            <Scan size={14} />Fit
          </button>
          <button type="button" className="sp-btn is-sm" title={tr(language,{ro:"Micșorează",it:"Riduci",en:"Zoom out"})} disabled={typeof zoom === 'number' && zoom <= 30} onClick={() => setZoom((z) => Math.max(30, (typeof z === 'number' ? z : 100) - 10))}><Minus size={13} /></button>
          <input
            type="range"
            min={30}
            max={220}
            value={zoom === 'fit' ? 100 : zoom}
            aria-label="Zoom"
            style={{ width: 90, accentColor: 'var(--sp-accent)' }}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
          <span className="desk-coloring-zoom-value">{zoom === 'fit' ? 'Fit' : `${zoom}%`}</span>
          <button type="button" className="sp-btn is-sm" title={tr(language,{ro:"Mărește",it:"Ingrandisci",en:"Zoom in"})} disabled={typeof zoom === 'number' && zoom >= 220} onClick={() => setZoom((z) => Math.min(220, (typeof z === 'number' ? z : 100) + 10))}><Plus size={13} /></button>
          {dirty && (
            <button type="button" className="sp-btn is-sm" onClick={() => setDraft(structuredClone(savedRecipe))}>
              <Undo2 size={14} />{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Discard' })}
            </button>
          )}
          <DeskButton tone="primary" disabled={!dirty} onClick={commitDraft}>
            <Check size={14} />{tr(language, { ro: 'Aplică', it: 'Applica', en: 'Apply' })}
          </DeskButton>
        </div>
      </header>

      <div className={`desk-coloring-body${browserCollapsed ? ' is-left-collapsed' : ''}${inspectorCollapsed ? ' is-right-collapsed' : ''}`}>
        <aside className="desk-coloring-sidebar" aria-label={tr(language, { ro: 'Listă ilustrații', it: 'Elenco illustrazioni', en: 'Illustration list' })}>
          <div className="desk-coloring-col-head" style={{ borderTop: 0, paddingTop: 0 }}>
            <strong>{tr(language, { ro: `Ilustrații (${orderedMaterials.length})`, it: `Illustrazioni (${orderedMaterials.length})`, en: `Illustrations (${orderedMaterials.length})` })}</strong>
            <button type="button" className="desk-coloring-panel-toggle" aria-expanded={!browserCollapsed} title={tr(language,{ro:'Ilustrații',it:'Illustrazioni',en:'Illustration list'})} onClick={() => setBrowserCollapsed((v) => !v)}>{browserCollapsed ? '›' : '‹'}</button>
          </div>
          {!browserCollapsed && <>
          <DeskSearch label={tr(language, { ro: 'Caută ilustrații', it: 'Cerca illustrazioni', en: 'Search illustrations' })} value={query} onChange={setQuery} />
          <SapiraSelect
            className="desk-coloring-browser-filter"
            ariaLabel={tr(language, { ro: 'Filtrează după rețetă', it: 'Filtra per ricetta', en: 'Filter by edit status' })}
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as typeof statusFilter)}
            options={[
              { value: 'all', label: tr(language, { ro: 'Toate stările', it: 'Tutti gli stati', en: 'All statuses' }) },
              { value: 'edited', label: tr(language, { ro: 'Cu editări', it: 'Modificati', en: 'Edited' }) },
              { value: 'original', label: tr(language, { ro: 'Original', it: 'Originali', en: 'Original' }) },
            ]}
          />
          <div className="desk-coloring-col-list">
            {visibleMaterials.map((m) => {
              const a = data.assets[m.assetRef];
              const edited = !isColoringRecipeIdentity(m.editRecipe);
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={m.id === selectedId}
                  className={`desk-coloring-film-item${m.id === selectedId ? ' is-active' : ''}`}
                  onClick={() => selectMaterial(m.id)}
                >
                  <div className="desk-coloring-list-thumb">
                    {a && <img src={a.dataUrl} alt="" loading="lazy" />}
                  </div>
                  <div className="desk-coloring-film-meta">
                    <span>{m.label}</span>
                    {a && <small>{a.widthPx} × {a.heightPx} px{a.declaredDpiX && a.declaredDpiY ? ` · ${a.declaredDpiX} × ${a.declaredDpiY} DPI` : ''}</small>}
                    {edited && <small><Sparkles size={10} /> {tr(language, { ro: 'Rețetă activă', it: 'Ricetta attiva', en: 'Recipe active' })}</small>}
                  </div>
                </button>
              );
            })}
          </div>
          {visibleMaterials.length === 0 && <p className="desk-coloring-browser-empty">{tr(language, { ro: 'Nicio ilustrație nu corespunde filtrului.', it: 'Nessuna illustrazione corrisponde al filtro.', en: 'No illustrations match this filter.' })}</p>}
          </>}
        </aside>

        <main className="desk-coloring-workshop-stage">
          {status && <div className="desk-coloring-banner" role="status"><span>{status}</span></div>}
          <div className={`desk-coloring-workshop-canvas${showBefore ? ' is-comparison' : ''}`}>
            {activeAsset && (
              showBefore ? <div className="desk-coloring-comparison">
                <figure><figcaption>{tr(language, { ro: 'Original · imagine completă', it: 'Originale · immagine intera', en: 'Original · full image' })}</figcaption><img src={activeAsset.dataUrl} alt={tr(language, { ro: 'Ilustrația originală', it: 'Illustrazione originale', en: 'Original illustration' })} /></figure>
                <figure><figcaption>{tr(language, { ro: 'Previzualizare · rezultat complet', it: 'Anteprima · risultato intero', en: 'Preview · full result' })}</figcaption><img src={previewUrl || activeAsset.dataUrl} alt={tr(language, { ro: 'Previzualizarea editării', it: 'Anteprima della modifica', en: 'Edited preview' })} /></figure>
              </div> :
              <div
                className={`desk-coloring-workshop-sheet${draft.transparentWhite && !showBefore ? ' has-alpha' : ''}`}
                style={zoom === 'fit' ? undefined : { width: `${Math.max(1, outputWidthPx) * zoom / 100}px` }}
              >
                <img
                  ref={imgRef}
                  src={previewUrl || activeAsset.dataUrl}
                  alt={activeMaterial?.label || ''}
                  className={`${zoom === 'fit' ? 'is-fit' : ''}${eraserActive && !showBefore ? ' is-eraser-cursor' : ''}`}
                  style={zoom === 'fit' ? undefined : { width: '100%', height: 'auto' }}
                  draggable={false}
                  onPointerDown={(e) => {
                    if (!eraserActive || showBefore || e.button !== 0) return;
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    lastEraserPointRef.current = null;
                    setErasingNow(true);
                    addSpotAtPointer(e);
                  }}
                  onPointerMove={(e) => {
                    if (!erasingNow || !eraserActive || showBefore) return;
                    addSpotAtPointer(e);
                  }}
                  onPointerUp={() => { setErasingNow(false); lastEraserPointRef.current = null; }}
                  onPointerCancel={() => { setErasingNow(false); lastEraserPointRef.current = null; }}
                  onLostPointerCapture={() => { setErasingNow(false); lastEraserPointRef.current = null; }}
                />
              </div>
            )}
          </div>
        </main>

        <aside className={`desk-coloring-inspector${inspectorCollapsed ? ' is-collapsed' : ''}`}>
          <div className="desk-coloring-inspector-head"><strong>{tr(language, { ro: 'Inspector', it: 'Ispettore', en: 'Inspector' })}</strong><button type="button" className="desk-coloring-panel-toggle" aria-expanded={!inspectorCollapsed} title={tr(language,{ro:'Inspector',it:'Ispettore',en:'Inspector'})} onClick={() => setInspectorCollapsed((v) => !v)}>{inspectorCollapsed ? '‹' : '›'}</button></div>
          {!inspectorCollapsed && <>
          <div className="desk-coloring-inspector-content">
            <PanelSection open title={tr(language, { ro: 'Preseturi', it: 'Preset', en: 'Presets' })}>
            <div className="desk-coloring-field">
              <div className="desk-coloring-preset-grid">
                {([
                  ['original', tr(language, { ro: 'Original', it: 'Originale', en: 'Original' })],
                  ['clean-lineart', tr(language, { ro: 'Linie curată', it: 'Linea pulita', en: 'Clean line art' })],
                  ['crisp-ink', tr(language, { ro: 'Cerneală intensă', it: 'Inchiostro nitido', en: 'Crisp ink' })],
                  ['soft-sketch', tr(language, { ro: 'Schiță fină', it: 'Schizzo morbido', en: 'Soft sketch' })],
                  ['photo-to-outline', tr(language, { ro: 'Contur din foto', it: 'Contorno da foto', en: 'Photo outline' })],
                ] as Array<[ColoringWorkshopPreset, string]>).map(([preset, lbl]) => (
                  <button
                    key={preset} aria-pressed={draft.preset === preset}
                    type="button"
                    className={draft.preset === preset ? 'is-active' : ''}
                    onClick={() => applyPreset(preset)}
                  >
                    <PresetIcon preset={preset} />{lbl}
                  </button>
                ))}
              </div>
            </div>
            </PanelSection>

            <PanelSection open title={tr(language, { ro: 'Geometrie', it: 'Geometria', en: 'Geometry' })}>
            <div className="desk-coloring-field">
              <span>{tr(language, { ro: 'Geometrie & încadrare', it: 'Geometria e taglio', en: 'Geometry & framing' })}</span>
              <div className="desk-coloring-geom-row">
                <button type="button" className="sp-btn is-sm" onClick={() => rotateBy(-90)}><RotateCcw size={13} />-90°</button>
                <button type="button" className="sp-btn is-sm" onClick={() => rotateBy(90)}><RotateCw size={13} />+90°</button>
                <button type="button" title={tr(language,{ro:"Oglindește orizontal",it:"Rifletti in orizzontale",en:"Flip horizontally"})} aria-pressed={draft.flipH} className={`sp-btn is-sm${draft.flipH ? ' is-selected' : ''}`} onClick={() => setDraft((p) => ({ ...p, flipH: !p.flipH }))}><FlipHorizontal2 size={13} /></button>
                <button type="button" title={tr(language,{ro:"Oglindește vertical",it:"Rifletti in verticale",en:"Flip vertically"})} aria-pressed={draft.flipV} className={`sp-btn is-sm${draft.flipV ? ' is-selected' : ''}`} onClick={() => setDraft((p) => ({ ...p, flipV: !p.flipV }))}><FlipVertical2 size={13} /></button>
              </div>
              <DeskRange label={tr(language, { ro: 'Decupare margini', it: 'Ritaglio margini', en: 'Trim margins' })} unit="%" min={0} max={30} step={1} value={currentCropPct} onChange={value => applyMarginCrop(value)} />
              <div className="desk-coloring-geom-row">
                <button type="button" className="sp-btn is-sm" onClick={() => void handleAutoTrim()}>
                  <Crop size={12} />{tr(language, { ro: 'Auto-trim alb', it: 'Auto-trim', en: 'Auto-trim white' })}
                </button>
                {draft.crop && (
                  <button type="button" className="sp-btn is-sm" onClick={() => setDraft((p) => ({ ...p, crop: null }))}>
                    {tr(language, { ro: 'Fără crop', it: 'Nessun taglio', en: 'Clear crop' })}
                  </button>
                )}
              </div>
            </div>
            </PanelSection>

            <PanelSection open title={tr(language, { ro: 'Linework și curățare', it: 'Contorni e pulizia', en: 'Linework & cleanup' })}>
            <div className="desk-coloring-field">
              <span>{tr(language, { ro: 'Mod conversie linie', it: 'Modalità linea', en: 'Line-art mode' })}</span>
              <SapiraSelect
                value={draft.lineArtMode}
                ariaLabel={tr(language, { ro: 'Mod conversie linie', it: 'Modalità linea', en: 'Line-art mode' })}
                options={[
                  { value: 'none', label: tr(language, { ro: 'Tonuri de gri / ajustări fine', it: 'Toni di grigio / regolazioni', en: 'Grayscale / tonal cleanup' }) },
                  { value: 'threshold', label: tr(language, { ro: 'Linie alb-negru (Threshold)', it: 'Bianco e nero (Threshold)', en: 'Crisp B&W line art (Threshold)' }) },
                  { value: 'outline', label: tr(language, { ro: 'Extragere contur (Sobel local)', it: 'Estrazione contorni (Sobel)', en: 'Outline extraction (Local Sobel)' }) },
                ]}
                onChange={(v) => setDraft((p) => ({ ...p, lineArtMode: v as ColoringLineArtMode }))}
              />
            </div>

            {draft.lineArtMode !== 'none' && (
              <div className="desk-coloring-field">
                <DeskRange label={draft.lineArtMode === 'outline' ? tr(language, { ro: 'Sensibilitate contur', it: 'Sensibilità contorni', en: 'Outline sensitivity' }) : tr(language, { ro: 'Prag alb-negru', it: 'Soglia B/N', en: 'B&W threshold' })} min={40} max={235} value={draft.threshold} onChange={value => setDraft((p) => ({ ...p, threshold: value }))} />
              </div>
            )}
            </PanelSection>

            <PanelSection title={tr(language, { ro: 'Curățare', it: 'Pulizia', en: 'Cleanup' })}>
            <div className="desk-coloring-field">
              <DeskRange label={tr(language, { ro: 'Curățare fundal alb', it: 'Pulizia sfondo bianco', en: 'White paper cleanup' })} unit="%" min={0} max={100} value={draft.whiteClean} onChange={value => setDraft((p) => ({ ...p, whiteClean: value }))} />

              <DeskRange label={tr(language, { ro: 'Întărire cerneală', it: 'Rinforzo inchiostro', en: 'Ink boost' })} unit="%" min={0} max={100} value={draft.inkBoost} onChange={value => setDraft((p) => ({ ...p, inkBoost: value }))} />

              <DeskRange label={tr(language, { ro: 'Contrast', it: 'Contrasto', en: 'Contrast' })} min={-50} max={100} value={draft.contrast} onChange={value => setDraft((p) => ({ ...p, contrast: value }))} />
            </div>

            <label className="desk-scan-check">
              <input type="checkbox" checked={draft.despeckle} onChange={(e) => setDraft((p) => ({ ...p, despeckle: e.target.checked }))} />
              {tr(language, { ro: 'Elimină puncte izolate (Despeckle)', it: 'Rimuovi punti isolati (Despeckle)', en: 'Remove isolated dust (Despeckle)' })}
            </label>
            <label className="desk-scan-check">
              <input type="checkbox" checked={draft.invert} onChange={(e) => setDraft((p) => ({ ...p, invert: e.target.checked }))} />
              {tr(language, { ro: 'Inversează tonurile (alb ↔ negru)', it: 'Inverti toni (bianco ↔ nero)', en: 'Invert tones (white ↔ black)' })}
            </label>
            <label className="desk-scan-check">
              <input type="checkbox" checked={draft.transparentWhite} onChange={(e) => setDraft((p) => ({ ...p, transparentWhite: e.target.checked }))} />
              {tr(language, { ro: 'Fundal alb transparent (PNG alfa)', it: 'Sfondo bianco trasparente (alfa)', en: 'Transparent white background (alpha)' })}
            </label>
            </PanelSection>

            <PanelSection title={tr(language, { ro: 'Retuș local', it: 'Ritocco locale', en: 'Local retouch' })}>
              <p>{tr(language, { ro: 'Radiera albă pictează o mască locală în coordonate normalizate ale imaginii. Originalul rămâne intact.', it: 'La gomma bianca dipinge una maschera locale. L’originale resta intatto.', en: 'The white eraser paints a local mask in normalized image coordinates. The original remains intact.' })}</p>
              <DeskRange label={tr(language, { ro: 'Rază pensulă', it: 'Raggio pennello', en: 'Brush radius' })} unit="%" min={0.4} max={5} step={0.2} value={eraserRadiusPct} onChange={value => setEraserRadiusPct(value)} />
              <button type="button" className="sp-btn is-sm" disabled={!draft.eraseSpots?.length} onClick={() => setDraft((p) => ({ ...p, eraseSpots: [] }))}><Trash2 size={12} />{tr(language, { ro: 'Șterge retușurile', it: 'Cancella ritocchi', en: 'Clear retouches' })}</button>
            </PanelSection>
            <PanelSection title={tr(language, { ro: 'Rezoluție', it: 'Risoluzione', en: 'Resolution' })}>
              <dl className="desk-coloring-dl"><dt>{tr(language, { ro: 'Dimensiuni decodate', it: 'Dimensioni decodificate', en: 'Decoded size' })}</dt><dd>{activeAsset ? `${activeAsset.widthPx} × ${activeAsset.heightPx} px` : '—'}</dd><dt>{tr(language, { ro: 'DPI din metadate', it: 'DPI dai metadati', en: 'Metadata DPI' })}</dt><dd>{activeAsset?.declaredDpiX && activeAsset?.declaredDpiY ? `${activeAsset.declaredDpiX} × ${activeAsset.declaredDpiY}` : tr(language, { ro: 'Indisponibil', it: 'Non disponibile', en: 'Unavailable' })}</dd><dt>{tr(language, { ro: 'PPI efectiv', it: 'PPI effettivo', en: 'Effective PPI' })}</dt><dd>{tr(language, { ro: 'Deschide Pagini pentru calcul după plasare', it: 'Apri Pagine per il calcolo dopo il posizionamento', en: 'Open Pages for placement-based calculation' })}</dd></dl>
            </PanelSection>

            <div className="desk-coloring-inspector-actions">
              <button type="button" className="sp-btn is-sm" onClick={resetToOriginal}>
                <RotateCcw size={13} />{tr(language, { ro: 'Resetează', it: 'Ripristina', en: 'Reset' })}
              </button>
              <button type="button" className="sp-btn is-sm" onClick={applyToAllMaterials}>
                <CopyCheck size={13} />{tr(language, { ro: 'Aplică pe toate', it: 'Applica a tutti', en: 'Apply to all' })}
              </button>
            </div>
          </div>
          </>}
        </aside>
      </div>
    </section>
  );
}

function PresetIcon({preset}: {preset: ColoringWorkshopPreset}) {
  const Icon = {original:OriginalIcon, 'clean-lineart':PenLine, 'crisp-ink':PenTool, 'soft-sketch':Pencil, 'photo-to-outline':ScanLine}[preset];
  return <Icon size={16} aria-hidden />;
}
