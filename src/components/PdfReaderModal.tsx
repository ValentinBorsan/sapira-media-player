import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../utils/i18n';

// Bundle PDF.js 5.6 engine + worker as lazy assets so packaged file:// Electron works 100% offline
// @ts-expect-error untyped vendor ESM bundle
import * as pdfjsLib from '../../sapira-website/public/player/vendor/pdfjs-5.6.205/pdf.min.mjs';
// @ts-expect-error Vite raw string import for offline Blob worker
import pdfWorkerSource from '../../sapira-website/public/player/vendor/pdfjs-5.6.205/pdf.worker.min.mjs?raw';

let workerUrlInitialized = false;
function ensurePdfWorker() {
  if (workerUrlInitialized) return;
  workerUrlInitialized = true;
  const blob = new Blob([pdfWorkerSource], { type: 'text/javascript' });
  pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
}

export interface PdfDocumentSource {
  name: string;
  key: string;
  data: Uint8Array;
}

interface PdfReaderModalProps {
  open: boolean;
  source: PdfDocumentSource | null;
  language: SapiraLanguage;
  activeTrackTitle: string | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onPickAnotherPdf: () => void;
  onClose: () => void;
}

interface PdfPageHandle {
  getViewport: (opts: { scale: number; rotation?: number }) => { width: number; height: number };
  render: (opts: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
    transform?: number[];
  }) => { promise: Promise<void>; cancel: () => void };
}

interface PdfDocumentHandle {
  numPages: number;
  getPage: (pageNo: number) => Promise<PdfPageHandle>;
  destroy: () => Promise<void>;
}

export function PdfReaderModal({
  open,
  source,
  language,
  activeTrackTitle,
  isPlaying,
  onTogglePlay,
  onPickAnotherPdf,
  onClose,
}: PdfReaderModalProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const docRef = useRef<PdfDocumentHandle | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const unlockCallbackRef = useRef<((pw: string) => void) | null>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNo, setPageNo] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<'page' | 'width'>('page');
  const [rotation, setRotation] = useState(0);
  const [nightMode, setNightMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resizeTick, setResizeTick] = useState(0);
  const [status, setStatus] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');

  const memoryKey = source ? `sapira.desktop.pdf.page:${source.key}` : '';

  const paintPage = useCallback(
    async (
      doc: PdfDocumentHandle,
      targetPage: number,
      targetZoom: number,
      targetFit: 'page' | 'width',
      targetRot: number,
      targetNight: boolean
    ) => {
      const surface = surfaceRef.current;
      const paper = paperRef.current;
      if (!surface || !paper) return;

      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;

      try {
        const page = await doc.getPage(targetPage);
        const natural = page.getViewport({ scale: 1, rotation: targetRot });
        const availWidth = Math.max(240, surface.clientWidth - 36);
        const availHeight = Math.max(200, surface.clientHeight - 36);
        const baseScale =
          targetFit === 'page'
            ? Math.min(availWidth / natural.width, availHeight / natural.height)
            : availWidth / natural.width;
        const viewport = page.getViewport({ scale: baseScale * targetZoom, rotation: targetRot });
        const dpr = Math.min(
          window.devicePixelRatio || 1,
          2,
          8192 / Math.max(viewport.width, viewport.height),
          Math.sqrt(6_000_000 / (viewport.width * viewport.height))
        );

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.round(viewport.width)}px`;
        canvas.style.height = `${Math.round(viewport.height)}px`;
        canvas.style.display = 'block';
        canvas.style.margin = '0 auto';
        canvas.style.background = '#ffffff';
        canvas.style.borderRadius = '8px';
        canvas.style.boxShadow = '0 14px 40px rgba(0, 0, 0, 0.5)';
        if (targetNight) {
          canvas.style.filter = 'invert(0.88) hue-rotate(180deg) contrast(0.95)';
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const task = page.render({
          canvasContext: ctx,
          viewport,
          transform: [dpr, 0, 0, dpr, 0, 0],
        });
        renderTaskRef.current = task;
        await task.promise;
        renderTaskRef.current = null;
        paper.replaceChildren(canvas);
        setStatus('');
        if (memoryKey) {
          try {
            localStorage.setItem(memoryKey, String(targetPage));
          } catch {
            // ignore
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          setStatus(
            tr(language, {
              ro: 'Pagina nu a putut fi afișată.',
              en: 'This page could not be displayed.',
              it: 'Impossibile visualizzare questa pagina.',
            })
          );
        }
      }
    },
    [language, memoryKey]
  );

  // Load PDF document when source changes
  useEffect(() => {
    if (!open || !source) return;
    ensurePdfWorker();

    let cancelled = false;
    setNumPages(0);
    setZoom(1);
    setNeedsPassword(false);
    setPassword('');
    unlockCallbackRef.current = null;
    paperRef.current?.replaceChildren();
    setStatus(
      tr(language, {
        ro: 'Se deschide documentul PDF…',
        en: 'Opening PDF document…',
        it: 'Apertura documento PDF…',
      })
    );

    // Clone bytes because PDF.js transfers the ArrayBuffer to its Web Worker
    const dataCopy = new Uint8Array(source.data.byteLength);
    dataCopy.set(source.data);

    const loadingTask = pdfjsLib.getDocument({
      data: dataCopy,
      isEvalSupported: false,
      useSystemFonts: true,
    });

    loadingTask.onPassword = (cb: (pw: string) => void) => {
      if (cancelled) return;
      unlockCallbackRef.current = cb;
      setNeedsPassword(true);
      setStatus(
        tr(language, {
          ro: 'Acest PDF este protejat cu parolă.',
          en: 'This PDF requires a password.',
          it: 'Questo PDF richiede una password.',
        })
      );
    };

    loadingTask.promise
      .then((loadedDoc: PdfDocumentHandle) => {
        if (cancelled) {
          loadedDoc.destroy().catch(() => {});
          return;
        }
        docRef.current = loadedDoc;
        setNeedsPassword(false);
        setNumPages(loadedDoc.numPages);
        let savedPage = 1;
        try {
          savedPage = Number(localStorage.getItem(`sapira.desktop.pdf.page:${source.key}`)) || 1;
        } catch {
          savedPage = 1;
        }
        const initial = Math.max(1, Math.min(loadedDoc.numPages, savedPage));
        setPageNo(initial);
        setPageInput(String(initial));
        void paintPage(loadedDoc, initial, 1, 'page', 0, false);
      })
      .catch(() => {
        if (!cancelled) {
          setStatus(
            tr(language, {
              ro: 'Acest PDF nu a putut fi deschis.',
              en: 'This PDF could not be opened.',
              it: 'Impossibile aprire questo PDF.',
            })
          );
        }
      });

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      const activeDoc = docRef.current;
      docRef.current = null;
      activeDoc?.destroy().catch(() => {});
      try {
        loadingTask.destroy();
      } catch {
        // ignore
      }
    };
  }, [open, source]);

  // Repaint on page, zoom, fitMode, rotation, nightMode, or container resize
  useEffect(() => {
    if (!open || !docRef.current || numPages === 0) return;
    void paintPage(docRef.current, pageNo, zoom, fitMode, rotation, nightMode);
  }, [open, pageNo, zoom, fitMode, rotation, nightMode, numPages, resizeTick, paintPage]);

  useEffect(() => {
    if (!open) return;
    const el = surfaceRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setResizeTick((t) => t + 1));
    ro.observe(el);
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      ro.disconnect();
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, [open]);

  // Keyboard navigation inside PDF Reader (isolated from global player shortcuts)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'BUTTON') return;
      if (e.key === 'ArrowRight' && numPages > 0) {
        e.preventDefault();
        e.stopPropagation();
        setPageNo((p) => {
          const next = Math.min(numPages, p + 1);
          setPageInput(String(next));
          surfaceRef.current?.scrollTo(0, 0);
          return next;
        });
      } else if (e.key === 'ArrowLeft' && numPages > 0) {
        e.preventDefault();
        e.stopPropagation();
        setPageNo((p) => {
          const prev = Math.max(1, p - 1);
          setPageInput(String(prev));
          surfaceRef.current?.scrollTo(0, 0);
          return prev;
        });
      } else if (e.key.toLowerCase() === 'r') {
        setRotation((r) => (r + 90) % 360);
      } else if (e.key.toLowerCase() === 'n') {
        setNightMode((v) => !v);
      } else if (e.key.toLowerCase() === 'f') {
        const el = shellRef.current;
        if (!el) return;
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        else void el.requestFullscreen?.().catch(() => {});
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, numPages, onClose]);

  if (!open) return null;

  const goToPage = (target: number) => {
    if (!numPages || !Number.isFinite(target)) return;
    const clamped = Math.max(1, Math.min(numPages, Math.round(target)));
    setPageNo(clamped);
    setPageInput(String(clamped));
    surfaceRef.current?.scrollTo(0, 0);
  };

  return (
    <div className="modal-backdrop pdf-reader-open" onClick={onClose}>
      <div
        ref={shellRef}
        className="settings-modal pdf-reader-shell"
        style={{
          width: isFullscreen ? '100vw' : 'min(1100px, calc(100vw - 28px))',
          height: isFullscreen ? '100vh' : 'min(90vh, 880px)',
          maxHeight: isFullscreen ? '100vh' : '92vh',
          borderRadius: isFullscreen ? 0 : undefined,
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shortcuts-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span
              className="format-badge"
              style={{
                padding: '4px 8px',
                fontSize: 11,
                color: 'var(--accent)',
                borderColor: 'rgba(var(--accent-rgb), 0.35)',
              }}
            >
              PDF
            </span>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontStyle: 'italic',
                fontWeight: 400,
                fontSize: 24,
                margin: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={source?.name || 'PDF'}
            >
              {source?.name ||
                tr(language, {
                  ro: 'Cititor PDF',
                  en: 'PDF Reader',
                  it: 'Lettore PDF',
                })}
            </h2>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button type="button" className="drawer-chip-btn" onClick={onPickAnotherPdf}>
              <FolderOpen size={13} />
              {tr(language, { ro: 'Deschide PDF', en: 'Open PDF', it: 'Apri PDF' })}
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close PDF Reader">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Toolbar: Page Navigation + Zoom */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            padding: '8px 18px',
            borderBottom: '1px solid var(--glass-border)',
            background: 'rgba(255, 255, 255, 0.02)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="drawer-chip-btn"
              disabled={pageNo <= 1 || numPages === 0}
              onClick={() => goToPage(pageNo - 1)}
              title={tr(language, { ro: 'Pagina anterioară', en: 'Previous page', it: 'Pagina precedente' })}
            >
              <ChevronLeft size={14} />
            </button>
            <input
              type="number"
              min={1}
              max={numPages || 1}
              className="drawer-input"
              style={{ width: 64, height: 30, textAlign: 'center', padding: '0 6px' }}
              disabled={numPages === 0}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => goToPage(Number(pageInput))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  goToPage(Number(pageInput));
                  (e.currentTarget as HTMLInputElement).blur();
                }
              }}
            />
            <span style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>
              / {numPages || '—'}
            </span>
            <button
              type="button"
              className="drawer-chip-btn"
              disabled={numPages === 0 || pageNo >= numPages}
              onClick={() => goToPage(pageNo + 1)}
              title={tr(language, { ro: 'Pagina următoare', en: 'Next page', it: 'Pagina successiva' })}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="drawer-chip-btn"
              disabled={numPages === 0 || zoom <= 0.5}
              onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
            >
              <ZoomOut size={13} />
            </button>
            <span
              style={{
                minWidth: 46,
                textAlign: 'center',
                fontSize: 12,
                fontFamily: 'var(--font-mono)',
                color: 'var(--accent)',
              }}
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className="drawer-chip-btn"
              disabled={numPages === 0 || zoom >= 3}
              onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100))}
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              className={`drawer-chip-btn ${fitMode === 'page' ? 'accent' : ''}`}
              disabled={numPages === 0}
              onClick={() => {
                setFitMode((m) => (m === 'page' ? 'width' : 'page'));
                setZoom(1);
              }}
            >
              <Maximize2 size={12} />
              {fitMode === 'page'
                ? tr(language, { ro: 'Potrivește pagina', en: 'Fit page', it: 'Adatta pagina' })
                : tr(language, { ro: 'Potrivește lățimea', en: 'Fit width', it: 'Adatta larghezza' })}
            </button>
            <button
              type="button"
              className={`drawer-chip-btn ${rotation !== 0 ? 'accent' : ''}`}
              disabled={numPages === 0}
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title={tr(language, { ro: 'Rotește 90° (R)', en: 'Rotate 90° (R)', it: 'Ruota 90° (R)' })}
            >
              <RotateCw size={13} />
            </button>
            <button
              type="button"
              className={`drawer-chip-btn ${nightMode ? 'accent' : ''}`}
              disabled={numPages === 0}
              onClick={() => setNightMode((v) => !v)}
              title={tr(language, { ro: 'Mod Noapte (N)', en: 'Night Reading Mode (N)', it: 'Modalità Notte (N)' })}
            >
              <Moon size={13} />
            </button>
            <button
              type="button"
              className="drawer-chip-btn"
              disabled={numPages === 0}
              onClick={() => {
                const canvas = paperRef.current?.querySelector('canvas');
                if (!canvas) return;
                canvas.toBlob((blob) => {
                  if (!blob) return;
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `Sapira-PDF-p${pageNo}.png`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  setTimeout(() => URL.revokeObjectURL(url), 4000);
                }, 'image/png');
              }}
              title={tr(language, { ro: 'Exportă pagina ca PNG', en: 'Export page as PNG', it: 'Esporta pagina come PNG' })}
            >
              <Camera size={13} />
            </button>
            <button
              type="button"
              className="drawer-chip-btn"
              onClick={() => {
                const el = shellRef.current;
                if (!el) return;
                if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
                else void el.requestFullscreen?.().catch(() => {});
              }}
              title="Fullscreen (F)"
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          </div>
        </div>

        {/* Password Unlock Bar (if encrypted PDF) */}
        {needsPassword && (
          <form
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 18px',
              borderBottom: '1px solid var(--glass-border)',
            }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!unlockCallbackRef.current || !password) return;
              const pw = password;
              setPassword('');
              setNeedsPassword(false);
              unlockCallbackRef.current(pw);
            }}
          >
            <Lock size={14} style={{ color: 'var(--accent)' }} />
            <input
              type="password"
              className="drawer-input"
              style={{ height: 32, maxWidth: 260 }}
              placeholder={tr(language, {
                ro: 'Parolă document PDF…',
                en: 'PDF password…',
                it: 'Password PDF…',
              })}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <button type="submit" className="drawer-chip-btn accent" style={{ height: 32 }}>
              {tr(language, { ro: 'Deblochează', en: 'Unlock', it: 'Sblocca' })}
            </button>
          </form>
        )}

        {/* Main Document Canvas Surface */}
        <div
          ref={surfaceRef}
          className="pdf-reader-surface"
          style={{
            flex: 1,
            minHeight: 0,
            overflow: 'auto',
            background: 'radial-gradient(circle at 50% 30%, rgba(20, 28, 52, 0.4), rgba(5, 7, 14, 0.96))',
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: fitMode === 'page' && zoom <= 1 ? 'center' : 'flex-start',
          }}
        >
          {!source ? (
            <div className="queue-empty" style={{ height: '100%' }}>
              <FileText size={32} style={{ opacity: 0.45 }} />
              <p>
                {tr(language, {
                  ro: 'Deschide un document PDF (partituri, scenarii, cărți sau note de album) fără a întrerupe muzica.',
                  en: 'Open a PDF document (sheet music, scripts, books, or liner notes) without interrupting playback.',
                  it: 'Apri un documento PDF (spartiti, copioni, libri o note di copertina) senza interrompere la musica.',
                })}
              </p>
              <button type="button" className="btn-primary" onClick={onPickAnotherPdf}>
                <FolderOpen size={14} />
                {tr(language, { ro: 'Alege fișier PDF', en: 'Choose PDF file', it: 'Scegli file PDF' })}
              </button>
            </div>
          ) : (
            <>
              {status && (
                <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-dim)', margin: '12px 0' }}>
                  {status}
                </p>
              )}
              <div ref={paperRef} style={{ minWidth: '100%', width: 'max-content' }} />
            </>
          )}
        </div>

        {/* Mini Audio Transport Strip while reading */}
        {activeTrackTitle && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '8px 18px',
              borderTop: '1px solid var(--glass-border)',
              background: 'var(--surface-2)',
            }}
          >
            <span
              style={{
                fontSize: 12.5,
                color: 'var(--text-dim)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              ♪ {activeTrackTitle}
            </span>
            <button
              type="button"
              className="drawer-chip-btn accent"
              style={{ height: 28, padding: '0 12px', flexShrink: 0 }}
              onClick={onTogglePlay}
            >
              {isPlaying ? <Pause size={12} /> : <Play size={12} fill="currentColor" />}
              {isPlaying
                ? tr(language, { ro: 'Pauză', en: 'Pause', it: 'Pausa' })
                : tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
