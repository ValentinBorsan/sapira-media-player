import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Eye,
  FileCheck2,
  FileDiff,
  FilePlus2,
  Minimize2,
  PenTool,
  RotateCw,
  ShieldAlert,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { SapiraNoticeBus } from '../components/SapiraNoticeHost';
import { tr, type SapiraLanguage } from '../utils/i18n';
import { formatFileSize } from '../utils/format';
import {
  compressPdfFile,
  downloadPdfBlob,
  organizePdfFile,
  redactPdfFile,
  renderPdfThumbnails,
  renderSinglePdfPagePreview,
  signPdfFile,
  type PdfCompressPreset,
  type PdfOverlayRect,
  type PdfPageThumb,
} from '../utils/sapiraWorkPdf';
import {
  computeLineDiff,
  extractComparableLines,
  formatDiffReportHtml,
  formatDiffReportText,
  type DiffResult,
} from '../utils/docDiff';
import { offlinePdfReader } from './scan/scanPdfRenderer';

const SAVED_SIGNATURES_KEY = 'sapira.desk.signatures.v1';
function loadSavedSignatures(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_SIGNATURES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string').slice(0, 3) : [];
  } catch {
    return [];
  }
}
function saveSavedSignatures(list: string[]) {
  try {
    localStorage.setItem(SAVED_SIGNATURES_KEY, JSON.stringify(list.slice(0, 3)));
  } catch { /* ignore */ }
}

interface SharedToolProps {
  language: SapiraLanguage;
  onPreviewPdf: (name: string, bytes: Uint8Array) => void;
}

/* ── 1. PDF Page Organizer (Rotate, Reorder, Delete) ─────────────────────── */
export function PdfOrganizerTool({ language: lang, onPreviewPdf }: SharedToolProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PdfPageThumb[]>([]);
  const [busy, setBusy] = useState(false);
  const [lastPdf, setLastPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const loadFile = async (f: File | null) => {
    if (!f) return;
    setBusy(true);
    setLastPdf(null);
    try {
      const thumbs = await renderPdfThumbnails(f);
      setFile(f);
      setPages(thumbs);
    } catch {
      SapiraNoticeBus.show(
        tr(lang, { ro: 'PDF-ul nu a putut fi citit.', en: 'Could not read PDF.', it: 'Impossibile leggere il PDF.' }),
        'warning'
      );
    } finally {
      setBusy(false);
    }
  };

  const rotatePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const movePage = (idx: number, delta: -1 | 1) => {
    setPages((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const saveOrganized = async () => {
    if (!file || pages.length === 0 || busy) return;
    setBusy(true);
    try {
      const blob = await organizePdfFile(
        file,
        pages.map((p) => ({ pageNumber: p.pageNumber, rotation: p.rotation }))
      );
      const name = `${file.name.replace(/\.pdf$/i, '')}-organized.pdf`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBlob(blob, name);
      setLastPdf({ name, bytes });
      SapiraNoticeBus.show(
        tr(lang, { ro: `Salvat: ${name} (${pages.length} pagini)`, en: `Saved: ${name} (${pages.length} pages)`, it: `Salvato: ${name} (${pages.length} pagine)` }),
        'success'
      );
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Exportul PDF a eșuat.', en: 'PDF export failed.', it: 'Esportazione PDF fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sp-work-tool">
      <input ref={inputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { void loadFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Organizare pagini PDF', en: 'Organize PDF Pages', it: 'Organizza pagine PDF' })}</h3>
          <p>{tr(lang, { ro: 'Rotește la 90°, schimbă ordinea sau elimină pagini cu previzualizare reală.', en: 'Rotate 90°, reorder, or remove pages with live thumbnails.', it: 'Ruota di 90°, riordina o elimina pagine con anteprima.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${pages.length === 0 ? ' is-primary' : ''}`} disabled={busy} onClick={() => inputRef.current?.click()}>
            <FilePlus2 size={14} />
            <span>{tr(lang, { ro: 'Alege PDF', en: 'Choose PDF', it: 'Scegli PDF' })}</span>
          </button>
          {pages.length > 0 && (
            <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => void saveOrganized()}>
              <Download size={14} />
              <span>{busy ? tr(lang, { ro: 'Se salvează…', en: 'Saving…', it: 'Salvataggio…' }) : tr(lang, { ro: `Salvează PDF (${pages.length})`, en: `Save PDF (${pages.length})`, it: `Salva PDF (${pages.length})` })}</span>
            </button>
          )}
          {lastPdf && (
            <button type="button" className="sp-btn" onClick={() => onPreviewPdf(lastPdf.name, lastPdf.bytes)}>
              <Eye size={14} />
              <span>{tr(lang, { ro: 'Previzualizează', en: 'Preview PDF', it: 'Anteprima PDF' })}</span>
            </button>
          )}
        </div>
      </header>

      {pages.length === 0 ? (
        <div className="sp-work-empty" onClick={() => inputRef.current?.click()}>
          <span className="desk-tool-empty-ico"><RotateCw size={24} /></span>
          <strong>{tr(lang, { ro: 'Încarcă un PDF pentru organizare', en: 'Load a PDF to organize pages', it: 'Carica un PDF da organizzare' })}</strong>
          <p>{tr(lang, { ro: 'Rotește, reordonează sau șterge pagini 100% offline.', en: 'Rotate, reorder, or delete pages 100% offline.', it: 'Ruota, riordina o elimina pagine 100% offline.' })}</p>
        </div>
      ) : (
        <div className="desk-thumb-grid">
          {pages.map((p, idx) => (
            <div key={`${p.pageNumber}-${idx}`} className="desk-thumb-card">
              <div className="desk-thumb-frame">
                <img src={p.thumbUrl} alt={`Page ${p.pageNumber}`} style={{ transform: `rotate(${p.rotation}deg)` }} />
              </div>
              <div className="desk-thumb-footer">
                <span>#{idx + 1}</span>
                <div className="desk-thumb-actions">
                  <button type="button" className="sp-btn is-sm" title="Rotate 90°" onClick={() => rotatePage(idx)}><RotateCw size={12} /></button>
                  <button type="button" className="sp-btn is-sm" disabled={idx === 0} onClick={() => movePage(idx, -1)}><ArrowLeft size={12} /></button>
                  <button type="button" className="sp-btn is-sm" disabled={idx === pages.length - 1} onClick={() => movePage(idx, 1)}><ArrowRight size={12} /></button>
                  <button type="button" className="sp-btn is-sm" disabled={pages.length <= 1} onClick={() => setPages((cur) => cur.filter((_, i) => i !== idx))}><Trash2 size={12} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── 2. Offline PDF Compressor ──────────────────────────────────────────── */
export function PdfCompressorTool({ language: lang, onPreviewPdf }: SharedToolProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preset, setPreset] = useState<PdfCompressPreset>('balanced');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array; orig: number; next: number } | null>(null);

  const runCompress = async () => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const res = await compressPdfFile(file, preset);
      const name = `${file.name.replace(/\.pdf$/i, '')}-compact.pdf`;
      const bytes = new Uint8Array(await res.blob.arrayBuffer());
      downloadPdfBlob(res.blob, name);
      setResult({ name, bytes, orig: res.originalBytes, next: res.compressedBytes });
      const pct = Math.max(0, Math.round((1 - res.compressedBytes / Math.max(1, res.originalBytes)) * 100));
      SapiraNoticeBus.show(
        tr(lang, {
          ro: `PDF comprimat (${formatFileSize(res.originalBytes)} → ${formatFileSize(res.compressedBytes)}, -${pct}%).`,
          en: `PDF compressed (${formatFileSize(res.originalBytes)} → ${formatFileSize(res.compressedBytes)}, -${pct}%).`,
          it: `PDF compresso (${formatFileSize(res.originalBytes)} → ${formatFileSize(res.compressedBytes)}, -${pct}%).`,
        }),
        'success'
      );
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Compresia PDF a eșuat.', en: 'PDF compression failed.', it: 'Compressione PDF fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sp-work-tool">
      <input ref={inputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setResult(null); e.target.value = ''; }} />
      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Compresie PDF offline', en: 'Offline PDF Compression', it: 'Compressione PDF offline' })}</h3>
          <p>{tr(lang, { ro: 'Reduce dimensiunea fișierelor PDF pentru email sau portaluri cu limită de MB.', en: 'Shrink scanned or large PDFs for email and upload portals.', it: 'Riduci i PDF scansionati per email o portali con limiti di MB.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${!file ? ' is-primary' : ''}`} disabled={busy} onClick={() => inputRef.current?.click()}>
            <FilePlus2 size={14} />
            <span>{tr(lang, { ro: 'Alege PDF', en: 'Choose PDF', it: 'Scegli PDF' })}</span>
          </button>
          {file && (
            <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => void runCompress()}>
              <Minimize2 size={14} />
              <span>{busy ? tr(lang, { ro: 'Se comprimă…', en: 'Compressing…', it: 'Compressione…' }) : tr(lang, { ro: 'Comprimă PDF', en: 'Compress PDF', it: 'Comprimi PDF' })}</span>
            </button>
          )}
          {result && (
            <button type="button" className="sp-btn" onClick={() => onPreviewPdf(result.name, result.bytes)}>
              <Eye size={14} />
              <span>{tr(lang, { ro: 'Previzualizează', en: 'Preview PDF', it: 'Anteprima PDF' })}</span>
            </button>
          )}
        </div>
      </header>

      <div className="desk-compress-presets" role="radiogroup" aria-label={tr(lang, { ro: 'Nivel compresie', en: 'Compression level', it: 'Livello compressione' })}>
        {([
          { id: 'high', title: tr(lang, { ro: 'Calitate ridicată', en: 'High Quality', it: 'Alta qualità' }), desc: tr(lang, { ro: 'Păstrează detaliile fine pentru tipar/arhivare.', en: 'Preserves crisp detail for print/archival.', it: 'Preserva i dettagli per stampa/archivio.' }) },
          { id: 'balanced', title: tr(lang, { ro: 'Echilibrat', en: 'Balanced', it: 'Bilanciato' }), desc: tr(lang, { ro: 'Recomandat · claritate bună și mărime redusă.', en: 'Recommended · great clarity & smaller size.', it: 'Consigliato · buon equilibrio qualità/peso.' }) },
          { id: 'compact', title: tr(lang, { ro: 'Compact (Email)', en: 'Compact (Email)', it: 'Compatto (Email)' }), desc: tr(lang, { ro: 'Dimensiune minimă pentru trimitere rapidă.', en: 'Smallest file size for quick sharing.', it: 'Dimensione minima per invio rapido.' }) },
        ] as Array<{ id: PdfCompressPreset; title: string; desc: string }>).map((opt) => (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={preset === opt.id}
            className={`desk-compress-card${preset === opt.id ? ' is-active' : ''}`}
            onClick={() => setPreset(opt.id)}
          >
            <strong>{opt.title}</strong>
            <small>{opt.desc}</small>
          </button>
        ))}
      </div>

      {!file ? (
        <div className="sp-work-empty" onClick={() => inputRef.current?.click()}>
          <span className="desk-tool-empty-ico"><Minimize2 size={24} /></span>
          <strong>{tr(lang, { ro: 'Alege un fișier PDF pentru compresie', en: 'Choose a PDF file to compress', it: 'Scegli un PDF da comprimere' })}</strong>
          <p>{tr(lang, { ro: 'Procesare 100% locală — documentele tale nu părăsesc calculatorul.', en: '100% local processing — your files never leave your device.', it: 'Elaborazione 100% locale.' })}</p>
        </div>
      ) : (
        <div className="desk-stat-card">
          <strong>{file.name}</strong>
          <span>{tr(lang, { ro: 'Original:', en: 'Original:', it: 'Originale:' })} {formatFileSize(file.size)}</span>
          {result && (
            <span className="desk-stat-saved">
              → {formatFileSize(result.next)} ({Math.max(0, Math.round((1 - result.next / Math.max(1, result.orig)) * 100))}% {tr(lang, { ro: 'economisit', en: 'saved', it: 'risparmiato' })})
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ── 3. Offline PDF Signer (Draw or Upload Signature + Date) ────────────── */
export function PdfSignerTool({ language: lang, onPreviewPdf }: SharedToolProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const sigImgRef = useRef<HTMLInputElement | null>(null);
  const padRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const [file, setFile] = useState<File | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [savedSigs, setSavedSigs] = useState<string[]>(() => loadSavedSignatures());
  const [inkColor, setInkColor] = useState<'#122038' | '#111111' | '#1D4ED8'>('#122038');
  const [sigScalePct, setSigScalePct] = useState(24);
  const [applyAllPages, setApplyAllPages] = useState(false);
  const [pos, setPos] = useState<{ xPct: number; yPct: number }>({ xPct: 0.62, yPct: 0.80 });
  const [includeDate, setIncludeDate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [lastPdf, setLastPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    let active = true;
    void renderSinglePdfPagePreview(file, pageNum, 1.15).then((res) => {
      if (!active) return;
      setPreviewUrl(res.dataUrl);
      setTotalPages(res.totalPages);
    });
    return () => { active = false; };
  }, [file, pageNum]);

  const clearPad = () => {
    const c = padRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setSigDataUrl(null);
  };

  const getPadPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = padRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const onPadDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = padRef.current;
    if (!c) return;
    c.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = c.getContext('2d')!;
    const { x, y } = getPadPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const onPadMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !padRef.current) return;
    const ctx = padRef.current.getContext('2d')!;
    const { x, y } = getPadPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const onPadUp = () => {
    if (!drawingRef.current || !padRef.current) return;
    drawingRef.current = false;
    setSigDataUrl(padRef.current.toDataURL('image/png'));
  };

  const exportSigned = async () => {
    if (!file || !sigDataUrl || busy) return;
    setBusy(true);
    try {
      const dateStr = includeDate ? new Date().toLocaleDateString(lang) : undefined;
      const wPct = sigScalePct / 100;
      const hPct = Number((wPct * 0.354).toFixed(4));
      const blob = await signPdfFile(
        file,
        { pageNumber: pageNum, xPct: pos.xPct, yPct: pos.yPct, wPct, hPct },
        sigDataUrl,
        dateStr,
        applyAllPages
      );
      const name = `${file.name.replace(/\.pdf$/i, '')}-signed.pdf`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBlob(blob, name);
      setLastPdf({ name, bytes });
      SapiraNoticeBus.show(tr(lang, { ro: `PDF semnat salvat: ${name}`, en: `Signed PDF saved: ${name}`, it: `PDF firmato salvato: ${name}` }), 'success');
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Semnarea PDF a eșuat.', en: 'PDF signing failed.', it: 'Firma PDF fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sp-work-tool">
      <input ref={fileRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setPageNum(1); setLastPdf(null); e.target.value = ''; }} />
      <input ref={sigImgRef} type="file" accept="image/png,image/webp" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' && setSigDataUrl(reader.result);
        reader.readAsDataURL(f);
        e.target.value = '';
      }} />

      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Semnare PDF', en: 'Sign PDF', it: 'Firma PDF' })}</h3>
          <p>{tr(lang, { ro: 'Desenează sau încarcă semnătura PNG, apoi apasă pe pagină pentru poziționare.', en: 'Draw or upload a PNG signature, then click on the page to place it.', it: 'Disegna o carica la firma PNG, poi clicca sulla pagina per posizionarla.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${!file ? ' is-primary' : ''}`} onClick={() => fileRef.current?.click()}>
            <FilePlus2 size={14} />
            <span>{tr(lang, { ro: 'Alege PDF', en: 'Choose PDF', it: 'Scegli PDF' })}</span>
          </button>
          <button type="button" className="sp-btn" onClick={() => sigImgRef.current?.click()}>
            <Upload size={14} />
            <span>{tr(lang, { ro: 'Semnătură PNG', en: 'PNG Signature', it: 'Firma PNG' })}</span>
          </button>
          {file && sigDataUrl && (
            <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => void exportSigned()}>
              <FileCheck2 size={14} />
              <span>{busy ? tr(lang, { ro: 'Se semnează…', en: 'Signing…', it: 'Firma…' }) : tr(lang, { ro: 'Salvează PDF semnat', en: 'Save Signed PDF', it: 'Salva PDF firmato' })}</span>
            </button>
          )}
          {lastPdf && (
            <button type="button" className="sp-btn" onClick={() => onPreviewPdf(lastPdf.name, lastPdf.bytes)}>
              <Eye size={14} />
              <span>{tr(lang, { ro: 'Previzualizează', en: 'Preview', it: 'Anteprima' })}</span>
            </button>
          )}
        </div>
      </header>

      <div className="desk-sign-layout">
        <div className="desk-sign-pad-box">
          <div className="desk-sign-pad-head">
            <span>{tr(lang, { ro: 'Desenează semnătura', en: 'Draw signature', it: 'Disegna firma' })}</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {(['#122038', '#111111', '#1D4ED8'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  aria-label={col}
                  className={`desk-ink-dot${inkColor === col ? ' is-active' : ''}`}
                  style={{ background: col }}
                  onClick={() => setInkColor(col)}
                />
              ))}
              <button type="button" className="sp-btn is-sm" title={tr(lang, { ro: 'Șterge', en: 'Clear', it: 'Pulisci' })} onClick={clearPad}><Eraser size={12} /></button>
            </div>
          </div>
          <canvas
            ref={padRef}
            width={420}
            height={140}
            className="desk-sign-canvas"
            onPointerDown={onPadDown}
            onPointerMove={onPadMove}
            onPointerUp={onPadUp}
          />
          <div className="sp-work-field" style={{ marginTop: 4 }}>
            <label>
              <span>{tr(lang, { ro: 'Mărime semnătură', en: 'Signature size', it: 'Dimensione firma' })}</span>
              <span className="desk-tool-pill">{sigScalePct}%</span>
            </label>
            <input type="range" min={12} max={42} step={1} value={sigScalePct} onChange={(e) => setSigScalePct(Number(e.target.value))} />
          </div>
          <label className="desk-check-label">
            <input type="checkbox" checked={includeDate} onChange={(e) => setIncludeDate(e.target.checked)} />
            <span>{tr(lang, { ro: 'Adaugă data curentă sub semnătură', en: 'Include today’s date under signature', it: 'Includi data odierna sotto la firma' })}</span>
          </label>
          <label className="desk-check-label">
            <input type="checkbox" checked={applyAllPages} onChange={(e) => setApplyAllPages(e.target.checked)} />
            <span>{tr(lang, { ro: 'Aplică pe toate paginile PDF-ului', en: 'Apply to all PDF pages', it: 'Applica a tutte le pagine' })}</span>
          </label>
          {sigDataUrl && (
            <button
              type="button"
              className="sp-btn is-sm"
              onClick={() => {
                const next = [sigDataUrl, ...savedSigs.filter((s) => s !== sigDataUrl)].slice(0, 3);
                setSavedSigs(next);
                saveSavedSignatures(next);
                SapiraNoticeBus.show(tr(lang, { ro: 'Semnătură salvată în favorite.', en: 'Signature saved to favorites.', it: 'Firma salvata nei preferiti.' }), 'success');
              }}
            >
              <span>{tr(lang, { ro: 'Salvează în favorite', en: 'Save to favorites', it: 'Salva nei preferiti' })}</span>
            </button>
          )}
          {savedSigs.length > 0 && (
            <div className="sp-work-field">
              <label>{tr(lang, { ro: 'Semnături salvate', en: 'Saved signatures', it: 'Firme salvate' })}</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {savedSigs.map((s, idx) => (
                  <div key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: 4, border: '1px solid var(--sig-line)', borderRadius: 6, background: '#fff' }}>
                    <button type="button" style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer' }} onClick={() => setSigDataUrl(s)}>
                      <img src={s} alt={`Saved ${idx + 1}`} style={{ height: 24, maxWidth: 72, objectFit: 'contain', display: 'block' }} />
                    </button>
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      style={{ minHeight: 22, padding: '0 4px' }}
                      onClick={() => {
                        const next = savedSigs.filter((_, i) => i !== idx);
                        setSavedSigs(next);
                        saveSavedSignatures(next);
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          <small style={{ color: 'var(--sig-secondary, var(--sp-muted))' }}>
            {tr(lang, { ro: 'Click oriunde pe pagina PDF din dreapta pentru a poziționa semnătura.', en: 'Click anywhere on the PDF page to place your signature.', it: 'Clicca sulla pagina PDF per posizionare la firma.' })}
          </small>
        </div>

        <div className="desk-page-stage">
          {!previewUrl ? (
            <div className="sp-work-empty" onClick={() => fileRef.current?.click()}>
              <PenTool size={28} />
              <p>{tr(lang, { ro: 'Alege un contract sau document PDF de semnat.', en: 'Choose a PDF contract or document to sign.', it: 'Scegli un contratto o documento PDF da firmare.' })}</p>
            </div>
          ) : (
            <>
              <div className="desk-page-pager">
                <button type="button" className="sp-btn is-sm" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}><ChevronLeft size={13} /></button>
                <span>{pageNum} / {totalPages}</span>
                <button type="button" className="sp-btn is-sm" disabled={pageNum >= totalPages} onClick={() => setPageNum((p) => p + 1)}><ChevronRight size={13} /></button>
              </div>
              <div
                className="desk-page-canvas-wrap"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const xPct = Math.max(0.02, Math.min(0.74, (e.clientX - rect.left) / rect.width - 0.12));
                  const yPct = Math.max(0.02, Math.min(0.88, (e.clientY - rect.top) / rect.height - 0.04));
                  setPos({ xPct, yPct });
                }}
              >
                <img src={previewUrl} alt="PDF preview" draggable={false} />
                {sigDataUrl && (
                  <div
                    className="desk-sig-overlay"
                    style={{ left: `${pos.xPct * 100}%`, top: `${pos.yPct * 100}%`, width: `${sigScalePct}%`, height: `${(sigScalePct * 0.354).toFixed(2)}%` }}
                  >
                    <img src={sigDataUrl} alt="Signature" draggable={false} />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── 4. Permanent PDF Redact (Censor Sensitive Data) ────────────────────── */
export function PdfRedactTool({ language: lang, onPreviewPdf }: SharedToolProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rects, setRects] = useState<PdfOverlayRect[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragNow, setDragNow] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastPdf, setLastPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    let active = true;
    void renderSinglePdfPagePreview(file, pageNum, 1.15).then((res) => {
      if (!active) return;
      setPreviewUrl(res.dataUrl);
      setTotalPages(res.totalPages);
    });
    return () => { active = false; };
  }, [file, pageNum]);

  const relPos = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
  };

  const applyRedact = async () => {
    if (!file || rects.length === 0 || busy) return;
    setBusy(true);
    try {
      const blob = await redactPdfFile(file, rects);
      const name = `${file.name.replace(/\.pdf$/i, '')}-redacted.pdf`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      downloadPdfBlob(blob, name);
      setLastPdf({ name, bytes });
      SapiraNoticeBus.show(tr(lang, { ro: `PDF cenzurat ireversibil salvat: ${name}`, en: `Permanently redacted PDF saved: ${name}`, it: `PDF censurato salvato: ${name}` }), 'success');
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Exportul a eșuat.', en: 'Export failed.', it: 'Esportazione fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sp-work-tool">
      <input ref={fileRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setPageNum(1); setRects([]); setLastPdf(null); e.target.value = ''; }} />
      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Cenzurare definitivă PDF', en: 'Permanent PDF Redaction', it: 'Censura definitiva PDF' })}</h3>
          <p>{tr(lang, { ro: 'Acoperă CNP, IBAN, adrese sau sume — conținutul de dedesubt este eliminat ireversibil.', en: 'Cover sensitive data — underlying text is permanently destroyed.', it: 'Oscura dati sensibili — il testo sottostante viene rimosso definitivamente.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${!file ? ' is-primary' : ''}`} onClick={() => fileRef.current?.click()}>
            <FilePlus2 size={14} />
            <span>{tr(lang, { ro: 'Alege PDF', en: 'Choose PDF', it: 'Scegli PDF' })}</span>
          </button>
          {rects.length > 0 && (
            <>
              <button type="button" className="sp-btn" onClick={() => setRects((p) => p.slice(0, -1))}>
                <Undo2 size={14} />
                <span>{tr(lang, { ro: 'Anulează', en: 'Undo', it: 'Annulla' })}</span>
              </button>
              <button type="button" className="sp-btn" onClick={() => setRects([])}>
                <Trash2 size={14} />
                <span>{tr(lang, { ro: 'Golește', en: 'Clear all', it: 'Pulisci' })}</span>
              </button>
              <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => void applyRedact()}>
                <ShieldAlert size={14} />
                <span>{busy ? tr(lang, { ro: 'Se aplică…', en: 'Applying…', it: 'Applicazione…' }) : tr(lang, { ro: `Salvează cenzurat (${rects.length})`, en: `Save Redacted (${rects.length})`, it: `Salva censurato (${rects.length})` })}</span>
              </button>
            </>
          )}
          {lastPdf && (
            <button type="button" className="sp-btn" onClick={() => onPreviewPdf(lastPdf.name, lastPdf.bytes)}>
              <Eye size={14} />
              <span>{tr(lang, { ro: 'Previzualizează', en: 'Preview', it: 'Anteprima' })}</span>
            </button>
          )}
        </div>
      </header>

      {!previewUrl ? (
        <div className="sp-work-empty" onClick={() => fileRef.current?.click()}>
          <span className="desk-tool-empty-ico"><ShieldAlert size={24} /></span>
          <strong>{tr(lang, { ro: 'Alege un PDF pentru cenzurare definitivă', en: 'Choose a PDF to redact permanently', it: 'Scegli un PDF da censurare' })}</strong>
          <p>{tr(lang, { ro: 'Trage casete negre peste zonele sensibile — textul original este eliminat definitiv.', en: 'Drag black boxes over sensitive areas — original text is permanently removed.', it: 'Trascina riquadri neri sulle aree sensibili.' })}</p>
        </div>
      ) : (
        <div className="desk-page-stage">
          <div className="desk-page-pager">
            <button type="button" className="sp-btn is-sm" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}><ChevronLeft size={13} /></button>
            <span>{pageNum} / {totalPages}</span>
            <button type="button" className="sp-btn is-sm" disabled={pageNum >= totalPages} onClick={() => setPageNum((p) => p + 1)}><ChevronRight size={13} /></button>
            <small style={{ color: 'var(--sp-muted)', marginLeft: 8 }}>
              {tr(lang, { ro: 'Trage cu mouse-ul peste zonele de ascuns.', en: 'Click and drag over areas to redact.', it: 'Trascina con il mouse sulle aree da oscurare.' })}
            </small>
          </div>
          <div
            className="desk-page-canvas-wrap is-crosshair"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const p = relPos(e);
              setDragStart(p);
              setDragNow(p);
            }}
            onPointerMove={(e) => {
              if (!dragStart) return;
              setDragNow(relPos(e));
            }}
            onPointerUp={() => {
              if (dragStart && dragNow) {
                const xPct = Math.min(dragStart.x, dragNow.x);
                const yPct = Math.min(dragStart.y, dragNow.y);
                const wPct = Math.abs(dragNow.x - dragStart.x);
                const hPct = Math.abs(dragNow.y - dragStart.y);
                if (wPct > 0.015 && hPct > 0.01) {
                  setRects((prev) => [...prev, { pageNumber: pageNum, xPct, yPct, wPct, hPct }]);
                }
              }
              setDragStart(null);
              setDragNow(null);
            }}
          >
            <img src={previewUrl} alt="PDF redact preview" draggable={false} />
            {rects
              .filter((r) => r.pageNumber === pageNum)
              .map((r, i) => (
                <div
                  key={i}
                  className="desk-redact-box"
                  style={{ left: `${r.xPct * 100}%`, top: `${r.yPct * 100}%`, width: `${r.wPct * 100}%`, height: `${r.hPct * 100}%` }}
                />
              ))}
            {dragStart && dragNow && (
              <div
                className="desk-redact-box is-draft"
                style={{
                  left: `${Math.min(dragStart.x, dragNow.x) * 100}%`,
                  top: `${Math.min(dragStart.y, dragNow.y) * 100}%`,
                  width: `${Math.abs(dragNow.x - dragStart.x) * 100}%`,
                  height: `${Math.abs(dragNow.y - dragStart.y) * 100}%`,
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── 5. Document Compare (DOCX / ODT / TXT Diff) ────────────────────────── */
export function DocumentDiffTool({ language: lang }: { language: SapiraLanguage }) {
  const leftRef = useRef<HTMLInputElement | null>(null);
  const rightRef = useRef<HTMLInputElement | null>(null);
  const [leftDoc, setLeftDoc] = useState<{ title: string; lines: string[] } | null>(null);
  const [rightDoc, setRightDoc] = useState<{ title: string; lines: string[] } | null>(null);
  const [diff, setDiff] = useState<DiffResult | null>(null);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [loadingSide, setLoadingSide] = useState<'left' | 'right' | null>(null);
  const [activeChangeIndex, setActiveChangeIndex] = useState(0);
  const changeRowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const changeIndices = diff?.lines.map((line, index) => line.kind === 'same' ? -1 : index).filter((index) => index >= 0) ?? [];
  const safeActiveChangeIndex = changeIndices.length ? activeChangeIndex % changeIndices.length : 0;

  const navigateChange = (step: number) => {
    if (changeIndices.length === 0) return;
    const next = (safeActiveChangeIndex + step + changeIndices.length) % changeIndices.length;
    setActiveChangeIndex(next);
    changeRowRefs.current[changeIndices[next]]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const pickSide = async (side: 'left' | 'right', file: File | null) => {
    if (!file) return;
    setLoadingSide(side);
    try {
      let parsed: { title: string; lines: string[] };
      if (file.name.toLowerCase().endsWith('.pdf')) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const pdfjs = offlinePdfReader();
        const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
        const lines: string[] = [];
        try {
          for (let p = 1; p <= doc.numPages; p += 1) {
            const page = await doc.getPage(p);
            const tc = await page.getTextContent();
            const text = (tc.items as Array<{ str?: string }>).map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
            if (text) lines.push(`[p.${p}] ${text}`);
          }
        } finally {
          await doc.destroy();
        }
        parsed = { title: file.name, lines };
      } else {
        parsed = await extractComparableLines(file);
      }
      const nextLeft = side === 'left' ? parsed : leftDoc;
      const nextRight = side === 'right' ? parsed : rightDoc;
      if (side === 'left') setLeftDoc(parsed);
      else setRightDoc(parsed);
      if (nextLeft && nextRight) {
        setDiff(computeLineDiff(nextLeft.lines, nextRight.lines));
      }
    } catch {
      SapiraNoticeBus.show(
        tr(lang, { ro: 'Documentul nu a putut fi citit (.pdf, .docx, .odt sau .txt).', en: 'Could not read document (.pdf, .docx, .odt, or .txt).', it: 'Impossibile leggere il documento.' }),
        'warning'
      );
    } finally {
      setLoadingSide(null);
    }
  };

  const exportReport = (kind: 'txt' | 'html') => {
    if (!diff) return;
    const lTitle = leftDoc?.title || 'original';
    const rTitle = rightDoc?.title || 'new';
    const content = kind === 'html' ? formatDiffReportHtml(lTitle, rTitle, diff) : formatDiffReportText(lTitle, rTitle, diff);
    const mime = kind === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Sapira-Diff-Report.${kind}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  };

  return (
    <div className="sp-work-tool">
      <input ref={leftRef} type="file" accept=".pdf,.docx,.odt,.txt,.md,application/pdf" hidden onChange={(e) => { void pickSide('left', e.target.files?.[0] ?? null); e.target.value = ''; }} />
      <input ref={rightRef} type="file" accept=".pdf,.docx,.odt,.txt,.md,application/pdf" hidden onChange={(e) => { void pickSide('right', e.target.files?.[0] ?? null); e.target.value = ''; }} />

      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Compară documente', en: 'Compare Documents', it: 'Confronta documenti' })}</h3>
          <p>{tr(lang, { ro: 'Evidențiază diferențele de text și paragrafe între două versiuni (PDF, DOCX, ODT, TXT, MD).', en: 'Highlight text and paragraph differences between two versions (PDF, DOCX, ODT, TXT, MD).', it: 'Evidenzia le differenze di testo tra due versioni (PDF, DOCX, ODT, TXT, MD).' })}</p>
        </div>
        <div className="sp-work-tool-bar desk-compare-toolbar">
          <button type="button" className={`sp-btn${!leftDoc ? ' is-primary' : ''}`} disabled={loadingSide === 'left'} onClick={() => leftRef.current?.click()}>
            <FilePlus2 size={14} />
            <span>{loadingSide === 'left'
              ? tr(lang, { ro: 'Se citește…', en: 'Reading…', it: 'Lettura…' })
              : leftDoc ? `${tr(lang, { ro: 'Original', en: 'Original', it: 'Originale' })}: ${leftDoc.title}` : tr(lang, { ro: 'Alege originalul', en: 'Choose original', it: 'Scegli originale' })}</span>
          </button>
          <button type="button" className={`sp-btn${leftDoc && !rightDoc ? ' is-primary' : ''}`} disabled={loadingSide === 'right'} onClick={() => rightRef.current?.click()}>
            <FilePlus2 size={14} />
            <span>{loadingSide === 'right'
              ? tr(lang, { ro: 'Se citește…', en: 'Reading…', it: 'Lettura…' })
              : rightDoc ? `${tr(lang, { ro: 'Versiune nouă', en: 'New version', it: 'Nuova versione' })}: ${rightDoc.title}` : tr(lang, { ro: 'Alege versiunea nouă', en: 'Choose new version', it: 'Scegli nuova versione' })}</span>
          </button>
        </div>
      </header>

      {diff && (
        <div className="desk-compare-summary-bar">
          <span className="desk-diff-badge is-add">+{diff.addedCount} {tr(lang, { ro: 'adăugate', en: 'added', it: 'aggiunte' })}</span>
          <span className="desk-diff-badge is-del">−{diff.removedCount} {tr(lang, { ro: 'eliminate', en: 'removed', it: 'rimosse' })}</span>
          <label className="desk-check-label">
            <input type="checkbox" checked={onlyChanges} onChange={(e) => setOnlyChanges(e.target.checked)} />
            <span>{tr(lang, { ro: 'Doar diferențele', en: 'Only changes', it: 'Solo modifiche' })}</span>
          </label>
          <div className="desk-diff-nav" role="group" aria-label={tr(lang, { ro: 'Navigare diferențe', en: 'Difference navigation', it: 'Navigazione differenze' })}>
            <button type="button" className="sp-btn is-sm" disabled={changeIndices.length === 0} onClick={() => navigateChange(-1)} aria-label={tr(lang, { ro: 'Diferența anterioară', en: 'Previous difference', it: 'Differenza precedente' })}><ChevronLeft size={13} /></button>
            <output>{changeIndices.length ? `${safeActiveChangeIndex + 1} / ${changeIndices.length}` : '0 / 0'}</output>
            <button type="button" className="sp-btn is-sm" disabled={changeIndices.length === 0} onClick={() => navigateChange(1)} aria-label={tr(lang, { ro: 'Diferența următoare', en: 'Next difference', it: 'Differenza successiva' })}><ChevronRight size={13} /></button>
          </div>
          <div style={{ marginInlineStart: 'auto', display: 'inline-flex', gap: 5 }}>
            <button type="button" className="sp-btn is-sm" onClick={() => exportReport('txt')}><Download size={12} /> .txt</button>
            <button type="button" className="sp-btn is-sm" onClick={() => exportReport('html')}><Download size={12} /> .html</button>
          </div>
        </div>
      )}

      {!diff ? (
        <div className="sp-work-empty desk-compare-empty">
          <span className="desk-tool-empty-ico"><FileDiff size={24} /></span>
          <strong>{tr(lang, { ro: 'Încarcă ambele versiuni pentru comparație', en: 'Load both versions to compare', it: 'Carica entrambe le versioni per confrontarle' })}</strong>
          <p>{tr(lang, { ro: 'Suportă .pdf, .docx, .odt, .txt și .md — procesare 100% locală.', en: 'Supports .pdf, .docx, .odt, .txt, and .md — 100% local processing.', it: 'Supporta .pdf, .docx, .odt, .txt e .md — 100% locale.' })}</p>
        </div>
      ) : (
        <div className="desk-compare-result-wrap">
          {diff.truncated && (
            <p className="desk-compare-limit" role="status">
              {tr(lang, { ro: 'Comparația este limitată la primele 800 de linii din fiecare document.', en: 'Comparison is limited to the first 800 lines of each document.', it: 'Il confronto è limitato alle prime 800 righe di ciascun documento.' })}
            </p>
          )}
          <div className="desk-diff-pair">
            {([
              { id: 'left', title: leftDoc?.title || tr(lang, { ro: 'Original', en: 'Original', it: 'Originale' }) },
              { id: 'right', title: rightDoc?.title || tr(lang, { ro: 'Versiune nouă', en: 'New version', it: 'Nuova versione' }) },
            ] as const).map((pane) => (
              <section className="desk-diff-pane" key={pane.id} aria-label={pane.title}>
                <header className="desk-diff-pane-head"><strong title={pane.title}>{pane.title}</strong></header>
                <div className="desk-diff-view">
                  {diff.lines
                    .filter((line) => !onlyChanges || line.kind !== 'same')
                    .map((line, index) => {
                      const shown = pane.id === 'left'
                        ? line.kind !== 'added'
                        : line.kind !== 'removed';
                      const lineNumber = pane.id === 'left' ? line.leftNum : line.rightNum;
                      const marker = line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' ';
                      return (
                        <div
                          key={`${index}-${pane.id}`}
                          ref={line.kind !== 'same' && pane.id === 'left' ? (node) => { changeRowRefs.current[index] = node; } : undefined}
                          className={`desk-diff-line is-${line.kind} ${shown ? '' : 'is-empty'}`}
                          aria-current={line.kind !== 'same' && changeIndices[safeActiveChangeIndex] === index ? 'true' : undefined}
                        >
                          <span className="desk-diff-gutter">{lineNumber ?? ''}</span>
                          <span className="desk-diff-mark">{shown ? marker : ''}</span>
                          <span className="desk-diff-text">{shown ? line.text || '\u00A0' : '\u00A0'}</span>
                        </div>
                      );
                    })}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
