import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Eraser,
  Eye,
  FileImage,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  ShieldCheck,
  Stamp,
  Trash2,
  XCircle,
} from 'lucide-react';
import { SapiraNoticeBus } from '../../components/SapiraNoticeHost';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { formatFileSize } from '../../utils/format';
import { downloadPdfBlob } from '../../utils/sapiraWorkPdf';
import { inspectScanPdf, offlinePdfReader, renderScanPdfPagePreview } from '../scan/scanPdfRenderer';
import {
  applyPdfWatermarkAndNumbers,
  computeBytesSha256,
  inspectPdfMetadata,
  scrubPdfMetadata,
  type PdfMetadataInfo,
  type PdfWatermarkOptions,
} from './toolsEngine';

interface PdfToolProps {
  language: SapiraLanguage;
  onPreviewPdf: (name: string, bytes: Uint8Array) => void;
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

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

/* ── 1. PDF Watermark & Page Numbering ──────────────────────────────────── */
export function PdfWatermarkTool({ language: lang, onPreviewPdf }: PdfToolProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastPdf, setLastPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [opts, setOpts] = useState<PdfWatermarkOptions>({
    text: 'CONFIDENȚIAL',
    opacity: 0.22,
    fontSizePt: 48,
    angleDeg: 45,
    colorHex: '#64748B',
    addPageNumbers: true,
    pageNumberPosition: 'bottom-right',
    pageNumberFormat: 'n-of-total',
  });

  const runApply = async () => {
    if (!file || busy || (!opts.text.trim() && !opts.addPageNumbers)) return;
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const fontBytes = await loadBundledFont();
      const out = await applyPdfWatermarkAndNumbers(bytes, opts, fontBytes);
      const name = `${file.name.replace(/\.pdf$/i, '')}-watermark.pdf`;
      const copy = new Uint8Array(out.byteLength);
      copy.set(out);
      downloadPdfBlob(new Blob([copy.buffer], { type: 'application/pdf' }), name);
      setLastPdf({ name, bytes: out });
      SapiraNoticeBus.show(tr(lang, { ro: `Salvat: ${name}`, en: `Saved: ${name}`, it: `Salvato: ${name}` }), 'success');
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Aplicarea watermark-ului a eșuat.', en: 'Watermark failed.', it: 'Applicazione watermark fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sp-work-tool">
      <input ref={fileRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); setLastPdf(null); e.target.value = ''; }} />
      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Watermark & Numerotare PDF', en: 'PDF Watermark & Page Numbers', it: 'Watermark e Numerazione PDF' })}</h3>
          <p>{tr(lang, { ro: 'Adaugă text diagonal semi-transparent și numerotare automată vectorială pe toate paginile.', en: 'Add semi-transparent vector watermarks and automatic page numbers to all pages.', it: 'Aggiungi filigrana vettoriale e numerazione automatica su tutte le pagine.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${!file ? ' is-primary' : ''}`} disabled={busy} onClick={() => fileRef.current?.click()}>
            <FilePlus2 size={14} /><span>{tr(lang, { ro: 'Alege PDF', en: 'Choose PDF', it: 'Scegli PDF' })}</span>
          </button>
          {file && (
            <button type="button" className="sp-btn is-primary" disabled={busy || (!opts.text.trim() && !opts.addPageNumbers)} onClick={() => void runApply()}>
              <Stamp size={14} /><span>{busy ? tr(lang, { ro: 'Se aplică…', en: 'Applying…', it: 'Applicazione…' }) : tr(lang, { ro: 'Aplică și salvează', en: 'Apply & Save', it: 'Applica e salva' })}</span>
            </button>
          )}
          {lastPdf && (
            <button type="button" className="sp-btn" onClick={() => onPreviewPdf(lastPdf.name, lastPdf.bytes)}>
              <Eye size={14} /><span>{tr(lang, { ro: 'Previzualizează', en: 'Preview', it: 'Anteprima' })}</span>
            </button>
          )}
        </div>
      </header>

      <div className="desk-tool-card">
        <div className="desk-tool-presets">
          {['CONFIDENȚIAL', 'DRAFT', 'COPIE', 'PROIECT', ''].map((preset) => (
            <button key={preset || 'none'} type="button" className={`sp-btn is-sm${opts.text === preset ? ' is-selected' : ''}`} onClick={() => setOpts((o) => ({ ...o, text: preset }))}>
              {preset || tr(lang, { ro: 'Fără watermark', en: 'No watermark', it: 'Senza filigrana' })}
            </button>
          ))}
        </div>
        <div className="desk-tool-grid-2">
          <div className="sp-work-field">
            <label htmlFor="wm-text">{tr(lang, { ro: 'Text watermark', en: 'Watermark text', it: 'Testo filigrana' })}</label>
            <input id="wm-text" className="sp-input" value={opts.text} onChange={(e) => setOpts((o) => ({ ...o, text: e.target.value }))} placeholder="CONFIDENȚIAL" />
          </div>
          <div className="sp-work-field">
            <label>{tr(lang, { ro: 'Unghi & Opacitate', en: 'Angle & Opacity', it: 'Angolo e Opacità' })}</label>
            <div className="desk-tool-presets">
              {[45, 0, -45].map((ang) => (
                <button key={ang} type="button" className={`sp-btn is-sm${opts.angleDeg === ang ? ' is-selected' : ''}`} onClick={() => setOpts((o) => ({ ...o, angleDeg: ang }))}>{ang}°</button>
              ))}
              {[0.15, 0.25, 0.4].map((op) => (
                <button key={op} type="button" className={`sp-btn is-sm${Math.abs(opts.opacity - op) < 0.03 ? ' is-selected' : ''}`} onClick={() => setOpts((o) => ({ ...o, opacity: op }))}>{Math.round(op * 100)}%</button>
              ))}
            </div>
          </div>
        </div>
        <div className="desk-tool-grid-2">
          <label className="desk-check-label">
            <input type="checkbox" checked={opts.addPageNumbers} onChange={(e) => setOpts((o) => ({ ...o, addPageNumbers: e.target.checked }))} />
            <span>{tr(lang, { ro: 'Adaugă numerotare pagini (1 / N)', en: 'Add page numbering (1 / N)', it: 'Aggiungi numerazione pagine (1 / N)' })}</span>
          </label>
          {opts.addPageNumbers && (
            <div className="desk-tool-presets">
              {([
                ['bottom-left', tr(lang, { ro: 'Jos stânga', en: 'Bottom left', it: 'In basso a sx' })],
                ['bottom-center', tr(lang, { ro: 'Jos centru', en: 'Bottom center', it: 'In basso centro' })],
                ['bottom-right', tr(lang, { ro: 'Jos dreapta', en: 'Bottom right', it: 'In basso a dx' })],
              ] as const).map(([pos, lbl]) => (
                <button key={pos} type="button" className={`sp-btn is-sm${opts.pageNumberPosition === pos ? ' is-selected' : ''}`} onClick={() => setOpts((o) => ({ ...o, pageNumberPosition: pos }))}>{lbl}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      {!file ? (
        <div className="sp-work-empty" onClick={() => fileRef.current?.click()}>
          <span className="desk-tool-empty-ico"><Stamp size={24} /></span>
          <strong>{tr(lang, { ro: 'Alege un fișier PDF', en: 'Choose a PDF file', it: 'Scegli un file PDF' })}</strong>
          <p>{tr(lang, { ro: 'Aplică watermark și numerotare 100% local, fără modificarea originalului.', en: 'Apply watermark and numbering 100% locally without modifying the original.', it: 'Applica filigrana e numerazione 100% localmente.' })}</p>
        </div>
      ) : (
        <div className="desk-stat-card">
          <strong>{file.name}</strong>
          <span>{formatFileSize(file.size)}</span>
        </div>
      )}
    </div>
  );
}

/* ── 2. PDF -> Images (PNG/JPG) & Text Extractor ────────────────────────── */
export function PdfExportImagesTextTool({ language: lang }: { language: SapiraLanguage }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [maxEdge, setMaxEdge] = useState<1400 | 2400>(1400);
  const [busy, setBusy] = useState(false);
  const [rendered, setRendered] = useState<Array<{ page: number; dataUrl: string }>>([]);
  const [extractedText, setExtractedText] = useState('');

  const handleLoad = async (f: File | null) => {
    if (!f) return;
    setBusy(true);
    setRendered([]);
    setExtractedText('');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const info = await inspectScanPdf(bytes);
      setFile(f);
      setPageCount(info.pageCount);
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'PDF-ul nu a putut fi citit.', en: 'Could not read PDF.', it: 'Impossibile leggere il PDF.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  const renderPages = async () => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const limit = Math.min(pageCount, 30);
      const out: Array<{ page: number; dataUrl: string }> = [];
      for (let i = 0; i < limit; i += 1) {
        const pngUrl = await renderScanPdfPagePreview(bytes, i, maxEdge);
        if (format === 'jpeg') {
          const img = new Image();
          img.src = pngUrl;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d')!;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0);
          out.push({ page: i + 1, dataUrl: c.toDataURL('image/jpeg', 0.92) });
        } else {
          out.push({ page: i + 1, dataUrl: pngUrl });
        }
      }
      setRendered(out);
      SapiraNoticeBus.show(tr(lang, { ro: `${out.length} pagini convertite în imagini.`, en: `${out.length} pages rendered as images.`, it: `${out.length} pagine convertite.` }), 'success');
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Conversia paginilor a eșuat.', en: 'Page rendering failed.', it: 'Conversione fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  const extractText = async () => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdfjs = offlinePdfReader();
      const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
      const chunks: string[] = [];
      for (let p = 1; p <= doc.numPages; p += 1) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        const line = (tc.items as Array<{ str?: string }>).map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
        chunks.push(`--- ${tr(lang, { ro: 'Pagina', en: 'Page', it: 'Pagina' })} ${p} ---\n${line}`);
      }
      setExtractedText(chunks.join('\n\n'));
      await doc.destroy();
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Extragerea textului a eșuat.', en: 'Text extraction failed.', it: 'Estrazione testo fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sp-work-tool">
      <input ref={fileRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { void handleLoad(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'PDF → Imagini & Text', en: 'PDF → Images & Text', it: 'PDF → Immagini e Testo' })}</h3>
          <p>{tr(lang, { ro: 'Exportă paginile unui PDF ca imagini PNG/JPG sau extrage tot textul selectabil în .txt.', en: 'Export PDF pages as PNG/JPG images or extract selectable text to .txt.', it: 'Esporta pagine PDF come PNG/JPG o estrai il testo.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${!file ? ' is-primary' : ''}`} disabled={busy} onClick={() => fileRef.current?.click()}>
            <FilePlus2 size={14} /><span>{tr(lang, { ro: 'Alege PDF', en: 'Choose PDF', it: 'Scegli PDF' })}</span>
          </button>
          {file && (
            <>
              <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => void renderPages()}>
                <FileImage size={14} /><span>{busy ? '…' : tr(lang, { ro: 'Generează imagini', en: 'Render images', it: 'Genera immagini' })}</span>
              </button>
              <button type="button" className="sp-btn" disabled={busy} onClick={() => void extractText()}>
                <FileText size={14} /><span>{tr(lang, { ro: 'Extrage text', en: 'Extract text', it: 'Estrai testo' })}</span>
              </button>
            </>
          )}
        </div>
      </header>

      {!file ? (
        <div className="sp-work-empty" onClick={() => fileRef.current?.click()}>
          <span className="desk-tool-empty-ico"><FileImage size={24} /></span>
          <strong>{tr(lang, { ro: 'Alege un PDF pentru export imagini sau text', en: 'Choose a PDF to export images or text', it: 'Scegli un PDF per esportare immagini o testo' })}</strong>
          <p>{tr(lang, { ro: 'Procesare 100% offline, până la 30 de pagini per conversie imagine.', en: '100% offline processing, up to 30 pages per image batch.', it: 'Elaborazione 100% offline.' })}</p>
        </div>
      ) : (
        <>
          <div className="desk-tool-card">
            <div className="desk-tool-presets" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <span><strong>{file.name}</strong> · <span className="desk-tool-pill">{pageCount} {tr(lang, { ro: 'pagini', en: 'pages', it: 'pagine' })}</span></span>
              <div className="desk-tool-presets">
                <button type="button" className={`sp-btn is-sm${format === 'png' ? ' is-selected' : ''}`} onClick={() => setFormat('png')}>PNG</button>
                <button type="button" className={`sp-btn is-sm${format === 'jpeg' ? ' is-selected' : ''}`} onClick={() => setFormat('jpeg')}>JPG</button>
                <button type="button" className={`sp-btn is-sm${maxEdge === 1400 ? ' is-selected' : ''}`} onClick={() => setMaxEdge(1400)}>Standard (150 DPI)</button>
                <button type="button" className={`sp-btn is-sm${maxEdge === 2400 ? ' is-selected' : ''}`} onClick={() => setMaxEdge(2400)}>High (300 DPI)</button>
              </div>
            </div>
          </div>

          {rendered.length > 0 && (
            <div className="desk-thumb-grid">
              {rendered.map((item) => (
                <div key={item.page} className="desk-thumb-card">
                  <div className="desk-thumb-frame">
                    <img src={item.dataUrl} alt={`Page ${item.page}`} />
                  </div>
                  <div className="desk-thumb-footer">
                    <span>p.{item.page}</span>
                    <button
                      type="button"
                      className="sp-btn is-sm"
                      onClick={() => {
                        const a = document.createElement('a');
                        a.href = item.dataUrl;
                        a.download = `${file.name.replace(/\.pdf$/i, '')}-p${item.page}.${format === 'jpeg' ? 'jpg' : 'png'}`;
                        a.click();
                      }}
                    >
                      <Download size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {extractedText && (
            <div className="desk-tool-card">
              <div className="desk-tool-presets" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{tr(lang, { ro: 'Text extras din PDF', en: 'Extracted PDF text', it: 'Testo estratto' })}</strong>
                <div className="desk-tool-presets">
                  <button type="button" className="sp-btn is-sm" onClick={() => { void navigator.clipboard.writeText(extractedText); SapiraNoticeBus.show(tr(lang, { ro: 'Text copiat.', en: 'Copied.', it: 'Copiato.' }), 'success'); }}>
                    <Copy size={12} /> {tr(lang, { ro: 'Copiază', en: 'Copy', it: 'Copia' })}
                  </button>
                  <button type="button" className="sp-btn is-sm" onClick={() => downloadBlob(new Blob([extractedText], { type: 'text/plain;charset=utf-8' }), `${file.name.replace(/\.pdf$/i, '')}.txt`)}>
                    <Download size={12} /> .txt
                  </button>
                </div>
              </div>
              <textarea className="sp-work-textarea" rows={8} readOnly value={extractedText} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ── 3. PDF Metadata Inspector & Privacy Scrubber ───────────────────────── */
export function PdfMetadataScrubTool({ language: lang, onPreviewPdf }: PdfToolProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<PdfMetadataInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastPdf, setLastPdf] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const inspectFile = async (f: File | null) => {
    if (!f) return;
    setBusy(true);
    setLastPdf(null);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const info = await inspectPdfMetadata(bytes);
      setFile(f);
      setMeta(info);
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'PDF-ul este criptat sau corupt.', en: 'PDF is encrypted or corrupt.', it: 'PDF crittografato o corrotto.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  const runScrub = async () => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const clean = await scrubPdfMetadata(bytes);
      const name = `${file.name.replace(/\.pdf$/i, '')}-clean.pdf`;
      const copy = new Uint8Array(clean.byteLength);
      copy.set(clean);
      downloadPdfBlob(new Blob([copy.buffer], { type: 'application/pdf' }), name);
      setLastPdf({ name, bytes: clean });
      setMeta(await inspectPdfMetadata(clean));
      SapiraNoticeBus.show(tr(lang, { ro: `Metadata șterse cu succes: ${name}`, en: `Metadata scrubbed: ${name}`, it: `Metadati rimossi: ${name}` }), 'success');
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Curățarea metadatelor a eșuat.', en: 'Metadata scrub failed.', it: 'Pulizia metadati fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sp-work-tool">
      <input ref={fileRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => { void inspectFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Metadata & Curățare PDF', en: 'PDF Metadata & Scrub', it: 'Metadati e Pulizia PDF' })}</h3>
          <p>{tr(lang, { ro: 'Inspectează autorul, aplicația creatoare și dimensiunile fizice, apoi șterge metadata ascunsă cu 1 click.', en: 'Inspect author, creator app, and page size, then scrub hidden metadata in 1 click.', it: 'Ispeziona e rimuovi i metadati nascosti con 1 clic.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${!file ? ' is-primary' : ''}`} disabled={busy} onClick={() => fileRef.current?.click()}>
            <FilePlus2 size={14} /><span>{tr(lang, { ro: 'Alege PDF', en: 'Choose PDF', it: 'Scegli PDF' })}</span>
          </button>
          {file && (
            <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => void runScrub()}>
              <Eraser size={14} /><span>{busy ? '…' : tr(lang, { ro: 'Șterge metadata & salvează', en: 'Scrub Metadata & Save', it: 'Rimuovi metadati' })}</span>
            </button>
          )}
          {lastPdf && (
            <button type="button" className="sp-btn" onClick={() => onPreviewPdf(lastPdf.name, lastPdf.bytes)}>
              <Eye size={14} /><span>{tr(lang, { ro: 'Previzualizează', en: 'Preview', it: 'Anteprima' })}</span>
            </button>
          )}
        </div>
      </header>

      {!meta || !file ? (
        <div className="sp-work-empty" onClick={() => fileRef.current?.click()}>
          <span className="desk-tool-empty-ico"><Eraser size={24} /></span>
          <strong>{tr(lang, { ro: 'Alege un PDF pentru inspecție metadata', en: 'Choose a PDF to inspect metadata', it: 'Scegli un PDF per ispezionare i metadati' })}</strong>
          <p>{tr(lang, { ro: 'Ideal înainte de a trimite contracte, oferte sau documente oficiale.', en: 'Ideal before sharing contracts, quotes, or official documents.', it: 'Ideale prima di inviare contratti o documenti ufficiali.' })}</p>
        </div>
      ) : (
        <div className="desk-tool-card">
          <div className="desk-meta-grid">
            <div><span>{tr(lang, { ro: 'Fișier', en: 'File', it: 'File' })}</span><strong>{file.name} ({formatFileSize(meta.byteLength)})</strong></div>
            <div><span>{tr(lang, { ro: 'Pagini & format', en: 'Pages & size', it: 'Pagine e formato' })}</span><strong>{meta.pageCount} p.{meta.firstPageMm ? ` · ${meta.firstPageMm.width} × ${meta.firstPageMm.height} mm` : ''}</strong></div>
            <div><span>{tr(lang, { ro: 'Titlu', en: 'Title', it: 'Titolo' })}</span><strong>{meta.title || '—'}</strong></div>
            <div><span>{tr(lang, { ro: 'Autor', en: 'Author', it: 'Autore' })}</span><strong>{meta.author || '—'}</strong></div>
            <div><span>{tr(lang, { ro: 'Creator', en: 'Creator', it: 'Creatore' })}</span><strong>{meta.creator || '—'}</strong></div>
            <div><span>{tr(lang, { ro: 'Producer', en: 'Producer', it: 'Producer' })}</span><strong>{meta.producer || '—'}</strong></div>
            <div><span>{tr(lang, { ro: 'Subiect', en: 'Subject', it: 'Oggetto' })}</span><strong>{meta.subject || '—'}</strong></div>
            <div><span>{tr(lang, { ro: 'Cuvinte cheie', en: 'Keywords', it: 'Parole chiave' })}</span><strong>{meta.keywords || '—'}</strong></div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── 4. Batch Image Converter & EXIF Stripper ───────────────────────────── */
export function ImageBatchConverterTool({ language: lang }: { language: SapiraLanguage }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [targetFmt, setTargetFmt] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/webp');
  const [quality, setQuality] = useState(0.88);
  const [maxWidth, setMaxWidth] = useState(0); // 0 = keep original
  const [busy, setBusy] = useState(false);

  const runConvert = async () => {
    if (files.length === 0 || busy) return;
    setBusy(true);
    let ok = 0;
    try {
      const ext = targetFmt === 'image/png' ? 'png' : targetFmt === 'image/jpeg' ? 'jpg' : 'webp';
      for (const f of files) {
        const url = URL.createObjectURL(f);
        try {
          const img = new Image();
          img.src = url;
          await img.decode();
          let w = img.naturalWidth || 1;
          let h = img.naturalHeight || 1;
          if (maxWidth > 0 && w > maxWidth) {
            h = Math.max(1, Math.round((h * maxWidth) / w));
            w = maxWidth;
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d')!;
          if (targetFmt === 'image/jpeg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(img, 0, 0, w, h);
          const blob = await new Promise<Blob>((resolve, reject) => {
            c.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), targetFmt, quality);
          });
          downloadBlob(blob, `${f.name.replace(/\.[^.]+$/, '')}.${ext}`);
          ok += 1;
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      SapiraNoticeBus.show(
        tr(lang, {
          ro: `${ok} imagini convertite (metadata EXIF/GPS eliminate automat).`,
          en: `${ok} image(s) converted (EXIF/GPS metadata stripped automatically).`,
          it: `${ok} immagini convertite (metadati EXIF/GPS rimossi).`,
        }),
        'success',
      );
    } catch {
      SapiraNoticeBus.show(tr(lang, { ro: 'Conversia imaginilor a eșuat.', en: 'Image conversion failed.', it: 'Conversione fallita.' }), 'warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sp-work-tool">
      <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { const list = Array.from(e.target.files ?? []); if (list.length) setFiles((p) => [...p, ...list]); e.target.value = ''; }} />
      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Convertor & Optimizare Imagini (Batch)', en: 'Batch Image Converter & Optimizer', it: 'Convertitore Immagini Batch' })}</h3>
          <p>{tr(lang, { ro: 'Convertește JPG, PNG sau WebP în lot, redimensionează și elimină automat datele EXIF/GPS.', en: 'Convert JPG, PNG, or WebP in batch, resize, and automatically strip EXIF/GPS metadata.', it: 'Converti JPG, PNG o WebP in batch, ridimensiona e rimuovi EXIF/GPS.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${files.length === 0 ? ' is-primary' : ''}`} disabled={busy} onClick={() => fileRef.current?.click()}>
            <FilePlus2 size={14} /><span>{tr(lang, { ro: 'Adaugă imagini', en: 'Add images', it: 'Aggiungi immagini' })}</span>
          </button>
          {files.length > 0 && (
            <>
              <button type="button" className="sp-btn is-primary" disabled={busy} onClick={() => void runConvert()}>
                <Download size={14} /><span>{busy ? '…' : tr(lang, { ro: `Convertește (${files.length})`, en: `Convert (${files.length})`, it: `Converti (${files.length})` })}</span>
              </button>
              <button type="button" className="sp-btn" onClick={() => setFiles([])}>
                <Trash2 size={14} /><span>{tr(lang, { ro: 'Golește', en: 'Clear', it: 'Svuota' })}</span>
              </button>
            </>
          )}
        </div>
      </header>

      <div className="desk-tool-card">
        <div className="desk-tool-grid-2">
          <div className="sp-work-field">
            <label>{tr(lang, { ro: 'Format ieșire', en: 'Output format', it: 'Formato uscita' })}</label>
            <div className="desk-tool-presets">
              {([['image/webp', 'WebP'], ['image/jpeg', 'JPG'], ['image/png', 'PNG']] as const).map(([mime, lbl]) => (
                <button key={mime} type="button" className={`sp-btn is-sm${targetFmt === mime ? ' is-selected' : ''}`} onClick={() => setTargetFmt(mime)}>{lbl}</button>
              ))}
            </div>
          </div>
          <div className="sp-work-field">
            <label>{tr(lang, { ro: 'Lățime maximă (px)', en: 'Max width (px)', it: 'Larghezza max (px)' })}</label>
            <div className="desk-tool-presets">
              {[0, 1920, 1280, 800].map((w) => (
                <button key={w} type="button" className={`sp-btn is-sm${maxWidth === w ? ' is-selected' : ''}`} onClick={() => setMaxWidth(w)}>
                  {w === 0 ? tr(lang, { ro: 'Originală', en: 'Original', it: 'Originale' }) : `${w} px`}
                </button>
              ))}
            </div>
          </div>
        </div>
        {targetFmt !== 'image/png' && (
          <div className="sp-work-field">
            <label>
              <span>{tr(lang, { ro: 'Calitate compresie', en: 'Compression quality', it: 'Qualità' })}</span>
              <span className="desk-tool-pill">{Math.round(quality * 100)}%</span>
            </label>
            <input type="range" min={0.6} max={1} step={0.02} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
          </div>
        )}
      </div>

      {files.length === 0 ? (
        <div className="sp-work-empty" onClick={() => fileRef.current?.click()}>
          <span className="desk-tool-empty-ico"><ImageIcon size={24} /></span>
          <strong>{tr(lang, { ro: 'Alege imagini JPG, PNG sau WebP', en: 'Choose JPG, PNG, or WebP images', it: 'Scegli immagini JPG, PNG o WebP' })}</strong>
          <p>{tr(lang, { ro: 'Conversie rapidă 100% locală cu ștergerea datelor EXIF/GPS.', en: 'Fast 100% local conversion with EXIF/GPS removal.', it: 'Conversione locale con rimozione EXIF/GPS.' })}</p>
        </div>
      ) : (
        <ul className="sp-work-list">
          {files.map((f, idx) => (
            <li key={`${f.name}-${idx}`} className="sp-work-list-item">
              <span className="sp-work-list-index">{idx + 1}</span>
              <span className="sp-work-list-name">{f.name}</span>
              <span className="sp-work-list-size">{formatFileSize(f.size)}</span>
              <button type="button" className="sp-btn is-sm" onClick={() => setFiles((p) => p.filter((_, i) => i !== idx))}><Trash2 size={13} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── 5. File Integrity & SHA-256 Checksum Verifier ──────────────────────── */
export function FileIntegrityHashTool({ language: lang }: { language: SapiraLanguage }) {
  const fileARef = useRef<HTMLInputElement | null>(null);
  const fileBRef = useRef<HTMLInputElement | null>(null);
  const [fileA, setFileA] = useState<{ name: string; size: number; sha256: string } | null>(null);
  const [fileB, setFileB] = useState<{ name: string; size: number; sha256: string } | null>(null);
  const [expectedHash, setExpectedHash] = useState('');
  const [busy, setBusy] = useState(false);

  const hashFile = async (side: 'a' | 'b', f: File | null) => {
    if (!f) return;
    setBusy(true);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const sha256 = await computeBytesSha256(bytes);
      const entry = { name: f.name, size: f.size, sha256 };
      if (side === 'a') setFileA(entry);
      else setFileB(entry);
    } finally {
      setBusy(false);
    }
  };

  const cleanExpected = expectedHash.trim().toLowerCase();
  const expectedMatch = fileA && cleanExpected ? fileA.sha256 === cleanExpected : null;
  const pairMatch = fileA && fileB ? fileA.sha256 === fileB.sha256 : null;

  return (
    <div className="sp-work-tool">
      <input ref={fileARef} type="file" hidden onChange={(e) => { void hashFile('a', e.target.files?.[0] ?? null); e.target.value = ''; }} />
      <input ref={fileBRef} type="file" hidden onChange={(e) => { void hashFile('b', e.target.files?.[0] ?? null); e.target.value = ''; }} />
      <header className="desk-tool-head">
        <div>
          <h3>{tr(lang, { ro: 'Verificator Integritate (SHA-256)', en: 'File Integrity Verifier (SHA-256)', it: 'Verifica Integrità (SHA-256)' })}</h3>
          <p>{tr(lang, { ro: 'Calculează amprenta criptografică SHA-256 sau verifică dacă două fișiere sunt identice la nivel de byte.', en: 'Compute SHA-256 checksums or verify whether two files are byte-for-byte identical.', it: 'Calcola impronte SHA-256 o verifica se due file sono identici.' })}</p>
        </div>
        <div className="sp-work-tool-bar">
          <button type="button" className={`sp-btn${!fileA ? ' is-primary' : ''}`} disabled={busy} onClick={() => fileARef.current?.click()}>
            <FilePlus2 size={14} /><span>{fileA ? tr(lang, { ro: 'Schimbă fișierul 1', en: 'Change file 1', it: 'Cambia file 1' }) : tr(lang, { ro: 'Alege fișier', en: 'Choose file', it: 'Scegli file' })}</span>
          </button>
          {fileA && (
            <button type="button" className="sp-btn" disabled={busy} onClick={() => fileBRef.current?.click()}>
              <FilePlus2 size={14} /><span>{tr(lang, { ro: 'Compară cu fișierul 2', en: 'Compare with file 2', it: 'Confronta con file 2' })}</span>
            </button>
          )}
        </div>
      </header>

      {!fileA ? (
        <div className="sp-work-empty" onClick={() => fileARef.current?.click()}>
          <span className="desk-tool-empty-ico"><ShieldCheck size={24} /></span>
          <strong>{tr(lang, { ro: 'Alege orice fișier pentru amprenta SHA-256', en: 'Choose any file to compute SHA-256', it: 'Scegli qualsiasi file per SHA-256' })}</strong>
          <p>{tr(lang, { ro: 'Verifică integritatea contractelor, arhivelor sau build-urilor 100% offline.', en: 'Verify integrity of contracts, archives, or downloads 100% offline.', it: 'Verifica integrità di contratti o archivi offline.' })}</p>
        </div>
      ) : (
        <div className="desk-tool-card">
          <div className="sp-work-field">
            <label>
              <strong>{fileA.name} ({formatFileSize(fileA.size)})</strong>
              <button type="button" className="sp-btn is-sm" onClick={() => { void navigator.clipboard.writeText(fileA.sha256); SapiraNoticeBus.show('SHA-256 copiat.', 'success'); }}>
                <Copy size={12} /> Copy
              </button>
            </label>
            <code className="desk-hash-code">{fileA.sha256}</code>
          </div>

          <div className="sp-work-field">
            <label htmlFor="expected-sha">{tr(lang, { ro: 'Verifică față de un hash SHA-256 așteptat (opțional)', en: 'Verify against expected SHA-256 (optional)', it: 'Verifica contro SHA-256 atteso (opzionale)' })}</label>
            <input id="expected-sha" className="sp-input" value={expectedHash} onChange={(e) => setExpectedHash(e.target.value)} placeholder="ex: e3b0c44298fc1c149afbf4c8996fb924…" />
          </div>

          {expectedMatch !== null && (
            <div className={`desk-hash-verdict ${expectedMatch ? 'is-ok' : 'is-bad'}`}>
              {expectedMatch ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
              <span>{expectedMatch ? tr(lang, { ro: 'Potrivire exactă SHA-256!', en: 'Exact SHA-256 match!', it: 'Corrispondenza SHA-256 esatta!' }) : tr(lang, { ro: 'Hash-ul NU corespunde!', en: 'Hash does NOT match!', it: 'Hash NON corrispondente!' })}</span>
            </div>
          )}

          {fileB && (
            <div className="sp-work-field">
              <label><strong>{tr(lang, { ro: 'Fișier 2:', en: 'File 2:', it: 'File 2:' })} {fileB.name} ({formatFileSize(fileB.size)})</strong></label>
              <code className="desk-hash-code">{fileB.sha256}</code>
              {pairMatch !== null && (
                <div className={`desk-hash-verdict ${pairMatch ? 'is-ok' : 'is-bad'}`}>
                  {pairMatch ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                  <span>{pairMatch ? tr(lang, { ro: 'Cele două fișiere sunt 100% identice la nivel de byte.', en: 'Both files are 100% byte-for-byte identical.', it: 'I due file sono identici al 100%.' }) : tr(lang, { ro: 'Fișierele sunt diferite.', en: 'The two files differ.', it: 'I due file sono diversi.' })}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
