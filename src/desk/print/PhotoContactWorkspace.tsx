import { useFineArt, type Session } from './FineArt';
import { Mm, usePrecision } from './PrecisionInspector';
import type { CalibrationSession } from './CalibrationWorkspace';
import { previewRect } from './photoPrintModel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  Ruler,
  Scan,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { computeScanFitScale } from '../scan/scanViewportMath';
import { SapiraSelect } from '../books/SapiraSelect';
import {
  PRINT_MAX_COPIES,
  PRINT_PAPER_PROFILES,
  type PrintOrientation,
  type PrintPaperId,
  type PrinterDescriptor,
} from './printModel';
import {
  DEFAULT_CONTACT_SHEET_SETTINGS,

  PHOTO_SIZE_PRESETS,
  buildContactSheetPdf,
  buildContactSheetPlan,
  buildPhotoPrintPdf,
  buildPhotoPrintPlan,
  sortPhotoAssets,
  type ContactSheetSettings,
  type PhotoAssetSnapshot,
  type PhotoFitMode,
  type PhotoFrameMode,
  type PhotoPrintScope,

  type PhotoSortMode,
} from './photoPrintModel';
import { dispatchPreparedPdfToNativePrint } from './printNativeHelper';

interface PhotoContactWorkspaceProps {
  artSession: Session;
  calibrationSession: CalibrationSession;
  onOpenCalibration: () => void;
  mode: 'photo' | 'contact';
  language: SapiraLanguage;
  printers: PrinterDescriptor[];
  collapsed: { left: boolean; right: boolean };
  assets: PhotoAssetSnapshot[];
  assetBytes: Map<string, Uint8Array>;
  previewUrls: Record<string, string>;
  selectedId: string;
  sortMode: PhotoSortMode;
  importing: boolean;
  onSelectId: (id: string) => void;
  onSetSortMode: (mode: PhotoSortMode) => void;
  onPickPhotos: () => void;
  onTestPhoto: () => void;
  onToggleIncluded: (id: string) => void;
  onMoveOrder: (id: string, dir: -1 | 1) => void;
  onRemoveAsset: (id: string) => void;
}

/** Rasterizes an image onto white sRGB JPEG/PNG when rotation or WebP conversion is required for PDF embedding. */
async function prepareImageForPdf(
  asset: PhotoAssetSnapshot,
  bytes: Uint8Array,
  rotateDeg: 0 | 90 | 180 | 270,
): Promise<{ bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }> {
  // Fast lossless passthrough when upright JPEG/PNG with zero extra rotation and EXIF 1
  if (rotateDeg === 0 && asset.exifOrientation === 1 && (asset.mime === 'image/jpeg' || asset.mime === 'image/png')) {
    return { bytes, mime: asset.mime };
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: asset.mime });
  const url = URL.createObjectURL(blob);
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

async function loadBundledCaptionFont(): Promise<Uint8Array | null> {
  try {
    if (window.sapira?.readBundledPdfFont) {
      return await window.sapira.readBundledPdfFont('NotoSans-Regular.ttf');
    }
    const resp = await fetch('./fonts/pdf/NotoSans-Regular.ttf');
    if (resp.ok) return new Uint8Array(await resp.arrayBuffer());
  } catch { /* fallback to Helvetica */ }
  return null;
}

export function PhotoContactWorkspace({
  artSession,
  calibrationSession,
  onOpenCalibration,
  mode,
  language,
  printers,
  collapsed,
  assets,
  assetBytes,
  previewUrls,
  selectedId,
  sortMode,
  importing,
  onSelectId,
  onSetSortMode,
  onPickPhotos,onTestPhoto,
  onToggleIncluded,
  onMoveOrder,
  onRemoveAsset,
}: PhotoContactWorkspaceProps) {
  const {state:{settings:photoSettings},setSettings:setPhotoSettings}=artSession;
  const [contactSettings, setContactSettings] = useState<ContactSheetSettings>(DEFAULT_CONTACT_SHEET_SETTINGS);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [viewportSize, setViewportSize] = useState({ w: 720, h: 560 });
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dispatchLockRef = useRef(false);

  const orderedAssets = useMemo(() => sortPhotoAssets(assets, sortMode), [assets, sortMode]);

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
  }, [collapsed.left, collapsed.right, mode, assets.length]);

  const photoPlan = useMemo(
    () => buildPhotoPrintPlan(orderedAssets, selectedId, photoSettings, printers),
    [orderedAssets, selectedId, photoSettings, printers],
  );
  const contactPlan = useMemo(
    () => buildContactSheetPlan(orderedAssets, contactSettings, printers),
    [orderedAssets, contactSettings, printers],
  );

  const [guides, showGuides] = useState(true);
  const [photoInspectorTab, setPhotoInspectorTab] = useState<'print' | 'fineart'>('print');
  const precision = usePrecision(photoPlan, setPhotoSettings, language, calibrationSession);
  const art = useFineArt(photoPlan, Math.min(sheetIndex, Math.max(0, photoPlan.pageCount - 1)), orderedAssets, assetBytes, artSession, language, mode === 'photo');
  const job = mode === 'photo' ? art.snapshotKey : contactPlan;
  const live = useRef<typeof job | null>(job);
  useEffect(() => { live.current = job; return () => { live.current = null; }; }, [job]);
  const activeSheetWidthPt = mode === 'photo' ? photoPlan.sheetWidthPt : contactPlan.sheetWidthPt;
  const activeSheetHeightPt = mode === 'photo' ? photoPlan.sheetHeightPt : contactPlan.sheetHeightPt;
  const activeSheetWidthMm = mode === 'photo' ? photoPlan.sheetWidthMm : contactPlan.sheetWidthMm;
  const activeSheetHeightMm = mode === 'photo' ? photoPlan.sheetHeightMm : contactPlan.sheetHeightMm;
  const totalPages = mode === 'photo' ? Math.max(1, photoPlan.pageCount) : Math.max(1, contactPlan.totalSheets);
  const safeSheetIdx = Math.min(sheetIndex, Math.max(0, totalPages - 1));

  useEffect(() => {
    if (sheetIndex >= totalPages) setSheetIndex(Math.max(0, totalPages - 1));
  }, [sheetIndex, totalPages]);

  const compare=mode==='photo'&&!!art.reference&&viewportSize.w>=460;
  const fitWidth=compare?(viewportSize.w-16)/2:viewportSize.w;
  const fitMetrics = useMemo(
    () => computeScanFitScale(fitWidth, viewportSize.h, activeSheetWidthPt * 1.4, activeSheetHeightPt * 1.4, 0, 28),
    [fitWidth, viewportSize.h, activeSheetWidthPt, activeSheetHeightPt],
  );
  const effectiveZoomPct = zoomMode === 'fit' ? fitMetrics.zoomPct : Math.max(25, Math.min(200, zoomMode));
  const sheetDisplayW = zoomMode === 'fit'
    ? fitMetrics.widthPx
    : Math.max(120, Math.round(activeSheetWidthPt * 1.4 * (effectiveZoomPct / 100)));
  const sheetDisplayH = Math.max(120, Math.round(sheetDisplayW * (activeSheetHeightPt / Math.max(1, activeSheetWidthPt))));

  const buildCurrentPdfBytes = useCallback(async (): Promise<{ bytes: Uint8Array; defaultName: string }> => {
    const assetById = new Map(orderedAssets.map((a) => [a.id, a]));
    if (mode === 'photo') {
      const res = await buildPhotoPrintPdf(photoPlan, async (assetId, rot) => {
        const a = assetById.get(assetId);
        const b = assetBytes.get(assetId);
        if (!a || !b) throw new Error('missing-asset-bytes');
        return art.prepare(assetId,rot);
      });
      return { bytes: res.bytes, defaultName: 'Sapira-Photo-Print.pdf' };
    }
    const fontBytes = await loadBundledCaptionFont();
    const res = await buildContactSheetPdf(
      contactPlan,
      contactSettings,
      async (assetId) => {
        const a = assetById.get(assetId);
        const b = assetBytes.get(assetId);
        if (!a || !b) throw new Error('missing-asset-bytes');
        return prepareImageForPdf(a, b, 0);
      },
      fontBytes,
    );
    return { bytes: res.bytes, defaultName: 'Sapira-Contact-Sheet.pdf' };
  }, [job,art.blocked,art.pending,mode, orderedAssets, assetBytes, photoPlan, contactPlan, contactSettings]);

  const handleExportPdf = useCallback(async () => {
    const canRun = mode === 'photo' ? photoPlan.canExport : contactPlan.canDispatch;
    if (!canRun || (mode==='photo' && (art.blocked||art.pending)) || busy) return;
    setBusy(true);
    setErrorMsg('');
    setStatusNote('');
    try {
      const { bytes, defaultName } = await buildCurrentPdfBytes();
      if(job!==live.current)throw Error('STALE_PLAN');
      if (window.sapira?.saveBooksPublishingExport) {
        const saved = await window.sapira.saveBooksPublishingExport({ data: bytes, name: defaultName, format: 'pdf' });
        if (!saved.canceled) {
          setStatusNote(tr(language, { ro: `PDF exportat (${defaultName}).`, it: `PDF esportato (${defaultName}).`, en: `PDF exported (${defaultName}).` }));
        }
      } else {
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/pdf' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = defaultName;
        a.click();
        URL.revokeObjectURL(url);
        setStatusNote(tr(language, { ro: `PDF descărcat (${defaultName}).`, it: `PDF scaricato (${defaultName}).`, en: `PDF downloaded (${defaultName}).` }));
      }
    } catch {
      setErrorMsg(tr(language, { ro: 'Exportul PDF a eșuat.', it: 'Esportazione PDF non riuscita.', en: 'PDF export failed.' }));
    } finally {
      setBusy(false);
    }
  }, [mode, photoPlan.canExport, job, contactPlan.canDispatch, busy, buildCurrentPdfBytes, language]);

  const handleContinueToPrint = useCallback(async () => {
    const canRun = mode === 'photo' ? photoPlan.canDispatch : contactPlan.canDispatch;
    if (!canRun || (mode==='photo' && (art.blocked||art.pending)) || busy || dispatchLockRef.current) return;
    if(mode==='photo' && precision.blocked)return;
    dispatchLockRef.current = true;
    setBusy(true);
    setErrorMsg('');
    setStatusNote('');
    try {
      const { bytes } = await buildCurrentPdfBytes();
      if(job!==live.current)throw Error('STALE_PLAN');
      if (!window.sapira?.printDispatchPdf) {
        setErrorMsg(tr(language, { ro: 'Dialogul nativ necesită Sapira Desk (Electron).', it: 'Richiede Sapira Desk (Electron).', en: 'Native print dialog requires Sapira Desk (Electron).' }));
        return;
      }
      const outcome = await dispatchPreparedPdfToNativePrint({
        pdfBytes: bytes,language,current:()=>live.current===job,
        correction:mode==='photo'?precision.shift:undefined,
        summary:mode==='photo'?precision.summary+'\n'+art.summary:undefined,
        sheetWidthMm: activeSheetWidthMm,
        sheetHeightMm: activeSheetHeightMm,
        deviceName: (mode === 'photo' ? photoSettings.printerDeviceId : contactSettings.printerDeviceId) || undefined,
        copies: mode === 'photo' ? photoPlan.copies : contactPlan.copies,
        landscape: (mode === 'photo' ? photoPlan.orientation : contactPlan.orientation) === 'landscape',
      });
      if(mode==='photo' && job===live.current)precision.status(outcome.status);
      if (outcome.status === 'accepted') {
        setStatusNote(tr(language, { ro: 'Job trimis către dialogul sistemului (starea fizică este gestionată de OS).', it: 'Lavoro inviato al sistema.', en: 'Job handed to OS print system.' }));
      } else if (outcome.status === 'cancelled') {
        setStatusNote(tr(language, { ro: 'Imprimarea a fost anulată în dialogul sistemului.', it: 'Stampa annullata.', en: 'Print cancelled in system dialog.' }));
      } else if (outcome.status === 'unknown') {
        setStatusNote(tr(language, { ro: 'Dialogul s-a închis; starea imprimantei nu este disponibilă.', it: 'Stato stampante non disponibile.', en: 'Print dialog closed; printer status unavailable.' }));
      } else {
        setErrorMsg(tr(language, { ro: `Imprimarea a eșuat (${outcome.message || 'eroare'}).`, it: `Errore stampa (${outcome.message || 'errore'}).`, en: `Print failed (${outcome.message || 'error'}).` }));
      }
    } catch {
      if(mode==='photo'&&job===live.current)precision.status('failed');
      setErrorMsg(tr(language, { ro: 'Pregătirea PDF-ului a eșuat.', it: 'Preparazione PDF non riuscita.', en: 'Failed to prepare print PDF.' }));
    } finally {
      setBusy(false);
      dispatchLockRef.current = false;
    }
  }, [job,precision,art.summary,mode, photoPlan, contactPlan, busy, buildCurrentPdfBytes, photoSettings.printerDeviceId, contactSettings.printerDeviceId, language]);

  const currentPhotoPlacement = mode === 'photo' ? photoPlan.placements[safeSheetIdx] || null : null;
  const currentContactPage = mode === 'contact' ? contactPlan.pages[safeSheetIdx] || null : null;
  const f=currentPhotoPlacement;
  const guideText=tr(language,{ro:'Ghiduri',it:'Guide',en:'Guides'});
  const fmt=(n:number)=>n.toLocaleString(language,{maximumFractionDigits:2});
  const includedCount = orderedAssets.filter((a) => a.included).length;

  if (assets.length === 0) {
    return (
      <div className="sp-print-empty">
        <div className="sp-print-empty-card">
          <span className="sp-print-empty-ico"><ImageIcon size={28} /></span>
          <h2>{mode === 'photo' ? tr(language, { ro: 'Imprimare fotografii', it: 'Stampa foto', en: 'Photo Print' }) : tr(language, { ro: 'Planșă de contact', it: 'Provino a contatto', en: 'Contact Sheet' })}</h2>
          <p>{tr(language, {
            ro: 'Importă fotografii locale JPG, PNG sau WebP. Originalele rămân nemodificate, cu calcul real de PPI și export PDF sau dialog nativ.',
            it: 'Importa foto locali JPG, PNG o WebP. Gli originali restano immutabili, con calcolo PPI reale ed export PDF o stampa di sistema.',
            en: 'Import local JPG, PNG, or WebP photos. Originals stay untouched, with exact effective PPI and PDF export or system print dialog.',
          })}</p>
          <button type="button" className="sp-btn is-primary" disabled={importing} onClick={onPickPhotos}>
            <Plus size={15} />{importing ? tr(language, { ro: 'Se importă…', it: 'Importazione…', en: 'Importing…' }) : tr(language, { ro: 'Adaugă fotografii', it: 'Aggiungi foto', en: 'Add photos' })}
          </button>
          {mode==='photo'&&<button type="button" className="sp-btn" disabled={importing} onClick={onTestPhoto}>
            {tr(language,{ro:'Deschide imaginea de test',it:'Apri immagine di prova',en:'Open test image'})}
          </button>}
          <small>{tr(language, { ro: 'JPG · PNG · WebP · fără imagini demo · 100% local', it: 'JPG · PNG · WebP · 100% locale', en: 'JPG · PNG · WebP · 100% local' })}</small>
        </div>
      </div>
    );
  }

  return (
    <>
      {errorMsg && (
        <div className="sp-print-banner is-error" role="alert"><AlertCircle size={15} /><span>{errorMsg}</span></div>
      )}
      {statusNote && !errorMsg && (
        <div className="sp-print-banner is-info" role="status"><Check size={15} /><span>{statusNote}</span></div>
      )}

      <div className="sp-print-workspace">
        {/* Left Photo Collection Rail */}
        {!collapsed.left && (
          <aside className="sp-print-rail" aria-label={tr(language, { ro: 'Colecție fotografii', it: 'Raccolta foto', en: 'Photo collection' })}>
            <div className="sp-print-rail-head">
              <strong>{tr(language, { ro: 'Fotografii', it: 'Foto', en: 'Photos' })} ({includedCount}/{orderedAssets.length})</strong>
              <button type="button" className="sp-btn is-sm" disabled={importing} onClick={onPickPhotos} title={tr(language, { ro: 'Adaugă fotografii', it: 'Aggiungi foto', en: 'Add photos' })}>
                <Plus size={13} />
              </button>
            </div>
            <div className="sp-print-rail-sort">
              <SapiraSelect
                className="is-compact"
                value={sortMode}
                ariaLabel={tr(language, { ro: 'Sortare fotografii', it: 'Ordina foto', en: 'Sort photos' })}
                options={[
                  { value: 'manual', label: tr(language, { ro: 'Ordine manuală', it: 'Ordine manuale', en: 'Manual order' }) },
                  { value: 'name', label: tr(language, { ro: 'După nume', it: 'Per nome', en: 'By name' }) },
                  { value: 'date', label: tr(language, { ro: 'După dată import', it: 'Per data', en: 'By import date' }) },
                ]}
                onChange={(v) => onSetSortMode(v as PhotoSortMode)}
              />
            </div>
            <div className="sp-print-rail-list">
              {orderedAssets.map((a, idx) => {
                const isSel = a.id === selectedId;
                return (
                  <div key={a.id} className={`sp-print-thumb${isSel ? ' is-current' : ''}${a.included ? ' is-included' : ' is-excluded'}`} onClick={() => onSelectId(a.id)}>
                    <span className="sp-print-thumb-paper">
                      {previewUrls[a.id] ? <img src={previewUrls[a.id]} alt={a.displayName} loading="lazy" /> : <span className="sp-print-thumb-ph">{idx + 1}</span>}
                    </span>
                    {mode==='photo'&&art.sources[a.id]&&<small>{art.sources[a.id].blocker?'⚠':art.sources[a.id].embedded?'ICC · '+art.sources[a.id].space:art.sources[a.id].provenance==='sRGB fallback'?'sRGB¹':'PNG'}</small>}
                    <div className="sp-print-photo-row">
                      <label className="sp-print-photo-chk" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={a.included} onChange={() => onToggleIncluded(a.id)} />
                        <span title={a.displayName}>{idx + 1}. {a.displayName}</span>
                      </label>
                      <div className="sp-print-photo-acts" onClick={(e) => e.stopPropagation()}>
                        {sortMode === 'manual' && (
                          <>
                            <button type="button" disabled={idx === 0} aria-label="Move up" onClick={() => onMoveOrder(a.id, -1)}><ArrowUp size={11} /></button>
                            <button type="button" disabled={idx === orderedAssets.length - 1} aria-label="Move down" onClick={() => onMoveOrder(a.id, 1)}><ArrowDown size={11} /></button>
                          </>
                        )}
                        <button type="button" aria-label="Remove" onClick={() => onRemoveAsset(a.id)}><Trash2 size={11} /></button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center Preview Stage */}
        <main className="sp-print-stage">
          <div className="sp-print-canvas-bar">
            <div className="sp-print-bar-group">
              <button type="button" className="sp-btn is-sm" aria-label={tr(language,{ro:"Pagina precedentă",it:"Pagina precedente",en:"Previous page"})} disabled={safeSheetIdx <= 0} onClick={() => setSheetIndex((i) => Math.max(0, i - 1))}><ChevronLeft size={14} /></button>
              <span className="sp-print-page-total">{safeSheetIdx + 1} / {totalPages}</span>
              <button type="button" className="sp-btn is-sm" aria-label={tr(language,{ro:"Pagina următoare",it:"Pagina successiva",en:"Next page"})} disabled={safeSheetIdx >= totalPages - 1} onClick={() => setSheetIndex((i) => Math.min(totalPages - 1, i + 1))}><ChevronRight size={14} /></button>
            </div>
            <div className="sp-print-bar-group">
              {mode==='photo'&&<button className="sp-btn is-sm" aria-pressed={guides} onClick={()=>showGuides(!guides)}>{guides?'✓ ':''}{guideText}</button>}
              {mode === 'photo' && currentPhotoPlacement?.ppi.minPpi !== null && currentPhotoPlacement && (
                <span className={`sp-print-ppi-badge is-${currentPhotoPlacement.ppi.tier}`}>
                  {Math.round(currentPhotoPlacement.ppi.minPpi!)} PPI
                </span>
              )}
              {mode === 'contact' && (
                <span className="sp-print-inc-pill is-in">
                  {contactPlan.rows}×{contactPlan.cols} · {contactPlan.totalPhotos} {tr(language, { ro: 'foto', it: 'foto', en: 'photos' })}
                </span>
              )}
            </div>
            <div className="sp-print-bar-group">
              <button type="button" className="sp-btn is-sm" onClick={() => setZoomMode(Math.max(25, effectiveZoomPct - 15))}>−</button>
              <button type="button" className={`sp-btn is-sm${zoomMode === 'fit' ? ' is-selected' : ''}`} onClick={() => setZoomMode(zoomMode === 'fit' ? 100 : 'fit')}>
                <Scan size={13} />{zoomMode === 'fit' ? `${tr(language, { ro: 'Potrivește', it: 'Adatta', en: 'Fit' })} (${fitMetrics.zoomPct}%)` : `${effectiveZoomPct}%`}
              </button>
              <button type="button" className="sp-btn is-sm" onClick={() => setZoomMode(Math.min(200, effectiveZoomPct + 15))}>+</button>
            </div>
          </div>

          {mode==='photo'&&art.view!=='adjusted'&&<small className="fine-note">{art.view==='proof'?art.advisory:'Original'} · PDF → {tr(language,{ro:'Ajustat',it:'Regolata',en:'Adjusted'})}</small>}
          <div className={`sp-print-viewport${compare?' fine-pair':''}`} ref={viewportRef}>
            {compare&&f&&<div className="sp-print-sheet" style={{width:sheetDisplayW,height:sheetDisplayH}}>
              <div className="sp-print-photo-frame" style={{left:100*f.frameXMm/activeSheetWidthMm+'%',top:100*f.frameYMm/activeSheetHeightMm+'%',
                width:100*f.frameWMm/activeSheetWidthMm+'%',height:100*f.frameHMm/activeSheetHeightMm+'%'}}>
                <svg width="100%" height="100%" viewBox={`0 0 ${f.frameWMm} ${f.frameHMm}`} preserveAspectRatio="none" aria-label="Original" role="img">
                  <image href={art.reference} {...previewRect(f)} preserveAspectRatio="none"/>
                </svg>
              </div>
            </div>}
            <div className="sp-print-sheet" style={{ width: `${sheetDisplayW}px`, height: `${sheetDisplayH}px` }}>
              {mode === 'photo' && currentPhotoPlacement && (
                <div
                  className="sp-print-photo-frame"
                  style={{
                    left: `${(currentPhotoPlacement.frameXMm / activeSheetWidthMm) * 100}%`,
                    top: `${(currentPhotoPlacement.frameYMm / activeSheetHeightMm) * 100}%`,
                    width: `${(currentPhotoPlacement.frameWMm / activeSheetWidthMm) * 100}%`,
                    height: `${(currentPhotoPlacement.frameHMm / activeSheetHeightMm) * 100}%`,
                  }}
                >
                  {art.url && (
                    <svg width="100%" height="100%" preserveAspectRatio="none" viewBox={`0 0 ${currentPhotoPlacement.frameWMm} ${currentPhotoPlacement.frameHMm}`} role="img" aria-label={currentPhotoPlacement.displayName}>
                      <image href={art.url} {...previewRect(currentPhotoPlacement)} preserveAspectRatio="none"/>
                    </svg>
                  )}
                </div>
              )}
              {f&&!art.url&&<div role="status" className="fine-loading">{art.msg}</div>}
              {guides && f && art.url && (
                <svg className="precision-guides" viewBox={`0 0 ${activeSheetWidthMm} ${activeSheetHeightMm}`} preserveAspectRatio="none" aria-hidden="true">
                  <rect x={f.frameXMm} y={f.frameYMm} width={f.frameWMm} height={f.frameHMm} strokeDasharray="2.5 1.8" />
                  <path d={`M${activeSheetWidthMm / 2 - 4} ${activeSheetHeightMm / 2}h8 m-4 -4v8`} strokeOpacity={0.55} />
                  <text x={f.frameXMm + 2.5} y={f.frameYMm + 6.5}>{fmt(f.frameWMm)} × {fmt(f.frameHMm)} mm</text>
                </svg>
              )}

              {mode === 'contact' && currentContactPage && currentContactPage.cells.map((cell) => (
                <div
                  key={`${cell.globalIndex}-${cell.assetId}`}
                  className="sp-print-contact-cell"
                  style={{
                    left: `${(cell.cellXMm / activeSheetWidthMm) * 100}%`,
                    top: `${(cell.cellYMm / activeSheetHeightMm) * 100}%`,
                    width: `${(cell.cellWMm / activeSheetWidthMm) * 100}%`,
                    height: `${(cell.cellHMm / activeSheetHeightMm) * 100}%`,
                  }}
                >
                  <div
                    className="sp-print-contact-imgbox"
                    style={{ height: `${(cell.imgBoxHMm / Math.max(1, cell.cellHMm)) * 100}%` }}
                  >
                    {previewUrls[cell.assetId] && (
                      <img
                        src={previewUrls[cell.assetId]}
                        alt={cell.displayName}
                        draggable={false}
                        style={{ width: '100%', height: '100%', objectFit: contactSettings.fitMode === 'fill' ? 'cover' : 'contain', display: 'block' }}
                      />
                    )}
                  </div>
                  {cell.captionText && (
                    <div
                      className="sp-print-contact-caption"
                      style={{ fontSize: `${Math.max(8, Math.round((contactSettings.captionSizePt / 72) * (sheetDisplayW / (activeSheetWidthMm / 25.4))))}px` }}
                      title={cell.captionText}
                    >
                      {cell.captionText}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </main>

        {/* Right Inspector */}
        {!collapsed.right && (
          <aside className="sp-print-inspector">
            {mode === 'photo' && (
              <div className="sp-comp-rail-tabs" role="tablist" aria-label={tr(language, { ro: 'Secțiuni inspector foto', it: 'Sezioni ispettore foto', en: 'Photo inspector sections' })}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={photoInspectorTab === 'print'}
                  className={photoInspectorTab === 'print' ? 'is-active' : ''}
                  onClick={() => setPhotoInspectorTab('print')}
                >
                  <SlidersHorizontal size={12} /> {tr(language, { ro: 'Imprimare', it: 'Stampa', en: 'Print' })}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={photoInspectorTab === 'fineart'}
                  className={photoInspectorTab === 'fineart' ? 'is-active' : ''}
                  onClick={() => setPhotoInspectorTab('fineart')}
                >
                  <Sparkles size={12} /> Fine Art
                </button>
              </div>
            )}
            <div className="sp-print-insp-body" inert={busy}>
              {mode === 'photo' && photoInspectorTab === 'fineart' ? (
                art.panel
              ) : (
              <>
              {/* Printer */}
              <div className="sp-print-sec">
                <label className="sp-print-sec-title">{tr(language, { ro: 'Imprimantă', it: 'Stampante', en: 'Printer' })}</label>
                <SapiraSelect
                  value={mode === 'photo' ? photoSettings.printerDeviceId : contactSettings.printerDeviceId}
                  ariaLabel={tr(language, { ro: 'Imprimantă', it: 'Stampante', en: 'Printer' })}
                  options={[
                    { value: '', label: tr(language, { ro: 'Alege în dialogul sistemului', it: 'Scegli nella finestra di sistema', en: 'Choose in system dialog' }) },
                    ...printers.map((p) => ({ value: p.deviceId, label: p.displayName })),
                  ]}
                  onChange={(val) => {
                    if (mode === 'photo') setPhotoSettings((s) => ({ ...s, printerDeviceId: val }));
                    else setContactSettings((s) => ({ ...s, printerDeviceId: val }));
                  }}
                />
              </div>

              {/* Paper & Orientation */}
              <div className="sp-print-sec">
                <label className="sp-print-sec-title">{tr(language, { ro: 'Hârtie și orientare', it: 'Carta e orientamento', en: 'Paper & orientation' })}</label>
                <SapiraSelect
                  value={mode === 'photo' ? photoSettings.paperId : contactSettings.paperId}
                  ariaLabel={tr(language, { ro: 'Hârtie', it: 'Carta', en: 'Paper' })}
                  options={Object.values(PRINT_PAPER_PROFILES).map((p) => ({ value: p.id, label: p.label }))}
                  onChange={(val) => {
                    if (mode === 'photo') setPhotoSettings((s) => ({ ...s, paperId: val as PrintPaperId }));
                    else setContactSettings((s) => ({ ...s, paperId: val as PrintPaperId }));
                  }}
                />
                <div className="sp-print-seg">
                  {(['portrait', 'landscape'] as PrintOrientation[]).map((ori) => {
                    const cur = mode === 'photo' ? photoSettings.orientation : contactSettings.orientation;
                    return (
                      <button
                        key={ori}
                        type="button"
                        className={cur === ori ? 'is-active' : ''}
                        onClick={() => {
                          if (mode === 'photo') setPhotoSettings((s) => ({ ...s, orientation: ori }));
                          else setContactSettings((s) => ({ ...s, orientation: ori }));
                        }}
                      >
                        {ori === 'portrait' ? tr(language, { ro: 'Portret', it: 'Verticale', en: 'Portrait' }) : tr(language, { ro: 'Peisaj', it: 'Orizzontale', en: 'Landscape' })}
                      </button>
                    );
                  })}
                </div>
              </div>

              {mode === 'photo' ? (
                <>
                  {/* Photo Scope */}
                  {orderedAssets.length > 1 && (
                    <div className="sp-print-sec">
                      <span className="sp-print-sec-title">{tr(language, { ro: 'Fotografii incluse', it: 'Foto incluse', en: 'Photos to print' })}</span>
                      <div className="sp-print-seg">
                        {([
                          ['current', tr(language, { ro: 'Curentă', it: 'Corrente', en: 'Current' })],
                          ['allIncluded', tr(language, { ro: `Toate (${includedCount})`, it: `Tutte (${includedCount})`, en: `All (${includedCount})` })],
                        ] as Array<[PhotoPrintScope, string]>).map(([sc, lbl]) => (
                          <button key={sc} type="button" className={photoSettings.scope === sc ? 'is-active' : ''} onClick={() => setPhotoSettings((s) => ({ ...s, scope: sc }))}>{lbl}</button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Photo Size vs Passepartout Margins */}
                  <div className="sp-print-sec">
                    <span className="sp-print-sec-title">{tr(language, { ro: 'Dimensiune / Passepartout', it: 'Dimensione / Passepartout', en: 'Photo size / Passepartout' })}</span>
                    <div className="sp-print-seg">
                      {([
                        ['size', tr(language, { ro: 'Mărime foto', it: 'Dimensione', en: 'Photo size' })],
                        ['margins', tr(language, { ro: 'Margini albe', it: 'Margini bianchi', en: 'White margins' })],
                      ] as Array<[PhotoFrameMode, string]>).map(([fm, lbl]) => (
                        <button key={fm} type="button" className={photoSettings.frameMode === fm ? 'is-active' : ''} onClick={() => setPhotoSettings((s) => ({ ...s, frameMode: fm }))}>{lbl}</button>
                      ))}
                    </div>
                    {photoSettings.frameMode === 'size' ? (
                      <>
                        <SapiraSelect
                          value={photoSettings.presetId}
                          ariaLabel="Photo size preset"
                          options={[
                            ...PHOTO_SIZE_PRESETS.map((p) => ({ value: p.id, label: p.label })),
                            { value: 'custom', label: tr(language, { ro: 'Personalizat (mm)', it: 'Personalizzato (mm)', en: 'Custom (mm)' }) },
                          ]}
                          onChange={(val) => setPhotoSettings((s) => ({ ...s, presetId: val }))}
                        />
                        {photoSettings.presetId === 'custom' && (
                          <>
                            <div className="sp-print-two-col">
                              <label><span>W (mm)</span><Mm label="W mm" min={10} value={photoSettings.customWidthMm} set={(v) => setPhotoSettings((s) => ({ ...s, customWidthMm: v, customHeightMm: precision.locked ? Number((v * s.customHeightMm / Math.max(1, s.customWidthMm)).toFixed(1)) : s.customHeightMm }))} /></label>
                              <label><span>H (mm)</span><Mm label="H mm" min={10} value={photoSettings.customHeightMm} set={(v) => setPhotoSettings((s) => ({ ...s, customHeightMm: v, customWidthMm: precision.locked ? Number((v * s.customWidthMm / Math.max(1, s.customHeightMm)).toFixed(1)) : s.customWidthMm }))} /></label>
                            </div>
                            <label className="sp-print-chk-row">
                              <input type="checkbox" checked={precision.locked} onChange={(e) => precision.lock(e.target.checked)} />
                              <span>{tr(language, { ro: 'Blochează proporțiile', it: 'Blocca proporzioni', en: 'Lock aspect ratio' })}</span>
                            </label>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="sp-photo-margin-pills">
                          {[0, 5, 10, 15, 20].map((m) => (
                            <button
                              key={m}
                              type="button"
                              className={photoSettings.marginMm === m ? 'is-active' : ''}
                              onClick={() => setPhotoSettings((s) => ({ ...s, marginMm: m }))}
                            >
                              {m} mm
                            </button>
                          ))}
                        </div>
                        <label className="sp-print-sec-row">
                          <span className="sp-print-hint">{tr(language, { ro: 'Margine personalizată (mm)', it: 'Margine personalizzato (mm)', en: 'Custom margin (mm)' })}</span>
                          <Mm label={tr(language, { ro: 'Margine mm', it: 'Margine mm', en: 'Margin mm' })} value={photoSettings.marginMm} min={0} max={Math.min(activeSheetWidthMm, activeSheetHeightMm) / 2 - 0.1} set={(marginMm) => setPhotoSettings((s) => ({ ...s, marginMm }))} />
                        </label>
                      </>
                    )}
                  </div>

                  {/* Fit/Fill & Rotate */}
                  <div className="sp-print-sec">
                    <div className="sp-print-sec-row">
                      <span className="sp-print-sec-title">{tr(language, { ro: 'Încadrare & rotație', it: 'Adattamento e rotazione', en: 'Fit & rotation' })}</span>
                      {photoSettings.rotateDeg !== 0 && <span className="sp-print-hint">{photoSettings.rotateDeg}°</span>}
                    </div>
                    <div className="sp-print-seg">
                      {([
                        ['fit', tr(language, { ro: 'Potrivește (Fit)', it: 'Adatta (Fit)', en: 'Fit' })],
                        ['fill', tr(language, { ro: 'Umple (Fill)', it: 'Riempi (Fill)', en: 'Fill (crop)' })],
                      ] as Array<[PhotoFitMode, string]>).map(([m, lbl]) => (
                        <button key={m} type="button" className={photoSettings.fitMode === m ? 'is-active' : ''} onClick={() => setPhotoSettings((s) => ({ ...s, fitMode: m }))}>{lbl}</button>
                      ))}
                    </div>
                    <div className="sp-print-seg">
                      <button type="button" onClick={() => setPhotoSettings((s) => ({ ...s, rotateDeg: (((s.rotateDeg - 90) + 360) % 360) as 0 | 90 | 180 | 270 }))}><RotateCcw size={13} /> −90°</button>
                      <button type="button" onClick={() => setPhotoSettings((s) => ({ ...s, rotateDeg: ((s.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270 }))}><RotateCw size={13} /> +90°</button>
                    </div>
                  </div>

                  {precision.position}

                  {/* Effective PPI & Calibration Link */}
                  <div className="sp-print-sec">
                    {currentPhotoPlacement && (
                      <>
                        <div className="sp-print-sec-row">
                          <span className="sp-print-sec-title">{tr(language, { ro: 'Rezoluție efectivă', it: 'Risoluzione effettiva', en: 'Effective resolution' })}</span>
                          <span className={`sp-print-ppi-badge is-${currentPhotoPlacement.ppi.tier}`}>
                            {currentPhotoPlacement.ppi.minPpi !== null ? `${Math.round(currentPhotoPlacement.ppi.minPpi)} PPI` : '—'}
                          </span>
                        </div>
                        <small className="sp-print-hint">
                          {currentPhotoPlacement.ppi.tier === 'high'
                            ? tr(language, { ro: 'Detaliu ridicat (≥300 PPI la dimensiunea aleasă).', it: 'Dettaglio elevato (≥300 PPI).', en: 'High detail (≥300 PPI at chosen size).' })
                            : currentPhotoPlacement.ppi.tier === 'medium'
                              ? tr(language, { ro: 'Rezoluție medie (200–299 PPI) — verifică la distanța de vizionare.', it: 'Risoluzione media (200–299 PPI).', en: 'Medium detail (200–299 PPI) — verify viewing distance.' })
                              : tr(language, { ro: 'Atenție: sub 200 PPI. Redu dimensiunea foto.', it: 'Attenzione: sotto 200 PPI.', en: 'Notice: below 200 PPI. Reduce print size.' })}
                        </small>
                      </>
                    )}
                    <div className="sp-print-sec-row sp-photo-cal-row">
                      <span className="sp-print-hint">
                        {precision.shift
                          ? `${tr(language, { ro: 'Calibrare', it: 'Calibrazione', en: 'Calibration' })}: Δ X ${precision.shift.dx.toFixed(2)} · Y ${precision.shift.dy.toFixed(2)} mm`
                          : tr(language, { ro: 'Calibrare imprimantă: oprită', it: 'Calibrazione: spenta', en: 'Printer calibration: off' })}
                      </span>
                      <button type="button" className="sp-print-link-btn" onClick={onOpenCalibration}>
                        <Ruler size={12} /> {tr(language, { ro: 'Calibrare', it: 'Calibra', en: 'Calibrate' })}
                      </button>
                    </div>
                    {precision.labels.length > 0 && (
                      <div className="sp-print-warn">
                        <AlertTriangle size={13} />
                        <span>{precision.labels[0]}</span>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Contact Sheet Grid */}
                  <div className="sp-print-sec">
                    <span className="sp-print-sec-title">{tr(language, { ro: 'Grilă contact', it: 'Griglia contatti', en: 'Contact grid' })}</span>
                    <div className="sp-print-seg is-3">
                      {([[3, 2, '2×3'], [4, 3, '3×4'], [5, 4, '4×5']] as Array<[number, number, string]>).map(([r, c, lbl]) => (
                        <button
                          key={lbl}
                          type="button"
                          className={contactSettings.rows === r && contactSettings.cols === c ? 'is-active' : ''}
                          onClick={() => setContactSettings((s) => ({ ...s, rows: r, cols: c }))}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <div className="sp-print-two-col">
                      <label><span>{tr(language, { ro: 'Coloane', it: 'Colonne', en: 'Cols' })}</span><input className="sp-print-text-input" type="number" min={1} max={8} value={contactSettings.cols} onChange={(e) => setContactSettings((s) => ({ ...s, cols: Math.max(1, Math.min(8, Number(e.target.value) || 1)) }))} /></label>
                      <label><span>{tr(language, { ro: 'Rânduri', it: 'Righe', en: 'Rows' })}</span><input className="sp-print-text-input" type="number" min={1} max={8} value={contactSettings.rows} onChange={(e) => setContactSettings((s) => ({ ...s, rows: Math.max(1, Math.min(8, Number(e.target.value) || 1)) }))} /></label>
                    </div>
                    <div className="sp-print-two-col">
                      <label><span>{tr(language, { ro: 'Margine (mm)', it: 'Margine (mm)', en: 'Margin (mm)' })}</span><input className="sp-print-text-input" type="number" min={0} max={50} value={contactSettings.marginMm} onChange={(e) => setContactSettings((s) => ({ ...s, marginMm: Math.max(0, Number(e.target.value) || 0) }))} /></label>
                      <label><span>{tr(language, { ro: 'Spațiu (mm)', it: 'Spazio (mm)', en: 'Gap (mm)' })}</span><input className="sp-print-text-input" type="number" min={0} max={30} value={contactSettings.gapXMm} onChange={(e) => { const v = Math.max(0, Number(e.target.value) || 0); setContactSettings((s) => ({ ...s, gapXMm: v, gapYMm: v })); }} /></label>
                    </div>
                    {contactPlan.errors.includes('CELL_TOO_SMALL') && (
                      <div className="sp-print-warn"><AlertTriangle size={13} /><span>{tr(language, { ro: 'Celulele sunt prea mici pentru marginile/grila aleasă.', it: 'Celle troppo piccole.', en: 'Cells are too small for current margins/grid.' })}</span></div>
                    )}
                  </div>

                  {/* Contact Sheet Fit & Captions */}
                  <div className="sp-print-sec">
                    <span className="sp-print-sec-title">{tr(language, { ro: 'Încadrare & etichete', it: 'Adattamento e didascalie', en: 'Fit & captions' })}</span>
                    <div className="sp-print-seg">
                      {(['fit', 'fill'] as PhotoFitMode[]).map((m) => (
                        <button key={m} type="button" className={contactSettings.fitMode === m ? 'is-active' : ''} onClick={() => setContactSettings((s) => ({ ...s, fitMode: m }))}>
                          {m === 'fit' ? tr(language, { ro: 'Potrivește', it: 'Adatta', en: 'Fit' }) : tr(language, { ro: 'Umple', it: 'Riempi', en: 'Fill' })}
                        </button>
                      ))}
                    </div>
                    <label className="sp-print-chk-row">
                      <input type="checkbox" checked={contactSettings.showFileName} onChange={(e) => setContactSettings((s) => ({ ...s, showFileName: e.target.checked }))} />
                      <span>{tr(language, { ro: 'Afișează numele fișierului', it: 'Mostra nome file', en: 'Show file name' })}</span>
                    </label>
                    <label className="sp-print-chk-row">
                      <input type="checkbox" checked={contactSettings.showNumber} onChange={(e) => setContactSettings((s) => ({ ...s, showNumber: e.target.checked }))} />
                      <span>{tr(language, { ro: 'Numerotare globală (1…N)', it: 'Numerazione globale (1…N)', en: 'Global numbering (1…N)' })}</span>
                    </label>
                  </div>
                </>
              )}

              {/* Copies */}
              <div className="sp-print-sec">
                <div className="sp-print-sec-row">
                  <span className="sp-print-sec-title">{tr(language, { ro: 'Copii', it: 'Copie', en: 'Copies' })}</span>
                  <div className="sp-print-stepper">
                    <button
                      type="button"
                      disabled={(mode === 'photo' ? photoSettings.copies : contactSettings.copies) <= 1}
                      onClick={() => {
                        if (mode === 'photo') setPhotoSettings((s) => ({ ...s, copies: Math.max(1, s.copies - 1) }));
                        else setContactSettings((s) => ({ ...s, copies: Math.max(1, s.copies - 1) }));
                      }}
                    >−</button>
                    <input
                      type="number"
                      min={1}
                      max={PRINT_MAX_COPIES}
                      value={mode === 'photo' ? photoSettings.copies : contactSettings.copies}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (mode === 'photo') setPhotoSettings((s) => ({ ...s, copies: v }));
                        else setContactSettings((s) => ({ ...s, copies: v }));
                      }}
                    />
                    <button
                      type="button"
                      disabled={(mode === 'photo' ? photoSettings.copies : contactSettings.copies) >= PRINT_MAX_COPIES}
                      onClick={() => {
                        if (mode === 'photo') setPhotoSettings((s) => ({ ...s, copies: Math.min(PRINT_MAX_COPIES, s.copies + 1) }));
                        else setContactSettings((s) => ({ ...s, copies: Math.min(PRINT_MAX_COPIES, s.copies + 1) }));
                      }}
                    >+</button>
                  </div>
                </div>
              </div>
              </>
              )}
            </div>

            {/* Sticky Summary & Actions */}
            <div className="sp-print-insp-footer">
              <div className="sp-print-summary">
                {mode === 'photo' ? (
                  <strong>{photoPlan.pageCount} {photoPlan.pageCount === 1 ? tr(language, { ro: 'pagină', it: 'pagina', en: 'page' }) : tr(language, { ro: 'pagini', it: 'pagine', en: 'pages' })} × {photoPlan.copies} = {photoPlan.totalContentPages}</strong>
                ) : (
                  <strong>{contactPlan.totalPhotos} {tr(language, { ro: 'foto', it: 'foto', en: 'photos' })} · {contactPlan.totalSheets} {tr(language, { ro: 'pagini', it: 'pagine', en: 'sheets' })} · ×{contactPlan.copies}</strong>
                )}
                <small>
                  {fmt(activeSheetWidthMm)} × {fmt(activeSheetHeightMm)} mm
                  {f ? ` · ${fmt(f.frameWMm)} × ${fmt(f.frameHMm)} mm (${f.fitMode === 'fill' ? 'Fill' : 'Fit'})` : ''}
                </small>
                {mode === 'photo' && (
                  <small role="status">
                    {art.msg || (art.badge ? `${art.badge} · ` : '')}
                    {precision.blocked ? '⛔ ' : precision.labels.length ? '⚠ ' : '✓ '}
                    {precision.labels[0] ?? 'Preflight OK'}
                  </small>
                )}
              </div>
              <button
                type="button"
                className="sp-btn is-primary sp-print-cta"
                disabled={(mode==='photo'?(precision.blocked||art.blocked||art.pending):!contactPlan.canDispatch)||busy||precision.running}
                onClick={() => void handleContinueToPrint()}
              >
                <Printer size={15} />{tr(language, { ro: 'Continuă la imprimare…', it: 'Continua alla stampa…', en: 'Continue to Print…' })}
              </button>
              <button
                type="button"
                className="sp-btn sp-print-cta"
                disabled={!(mode==='photo'?(photoPlan.canExport&&!art.blocked&&!art.pending):contactPlan.canDispatch)||busy||precision.running}
                onClick={() => void handleExportPdf()}
              >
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
