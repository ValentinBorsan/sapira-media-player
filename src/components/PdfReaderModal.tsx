import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  Pause,
  Play,
  RotateCw,
  Search,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { tr, type SapiraInterfaceMode, type SapiraLanguage } from '../utils/i18n';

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
  interfaceMode?: SapiraInterfaceMode;
  onToggleInterfaceMode?: () => void;
  activeTrackTitle: string | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onPickAnotherPdf: () => void;
  onReady?: () => void;
  onClose: () => void;
}

interface PdfTextItem {
  str?: string;
}

interface PdfPageHandle {
  rotate?: number;
  getViewport: (opts: { scale: number; rotation?: number }) => { width: number; height: number };
  render: (opts: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
    transform?: number[];
  }) => { promise: Promise<void>; cancel: () => void };
  getTextContent?: () => Promise<{ items: PdfTextItem[] }>;
}

interface PdfDocumentHandle {
  numPages: number;
  getPage: (pageNo: number) => Promise<PdfPageHandle>;
  destroy: () => Promise<void>;
}

interface PdfSearchHit {
  page: number;
  snippet: string;
}

function loadPdfBookmarks(docKey: string): number[] {
  if (!docKey) return [];
  try {
    const raw = localStorage.getItem(`sapira.desktop.pdf.bookmarks:${docKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((n): n is number => typeof n === 'number' && n >= 1)
      : [];
  } catch {
    return [];
  }
}

function savePdfBookmarks(docKey: string, marks: number[]): void {
  if (!docKey) return;
  try {
    localStorage.setItem(
      `sapira.desktop.pdf.bookmarks:${docKey}`,
      JSON.stringify([...new Set(marks)].sort((a, b) => a - b).slice(0, 100))
    );
  } catch {
    // ignore storage errors
  }
}

const LazyPdfThumb = memo(function LazyPdfThumb({
  doc,
  pageNumber,
  active,
  onSelect,
}: {
  doc: PdfDocumentHandle;
  pageNumber: number;
  active: boolean;
  onSelect: (p: number) => void;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(pageNumber <= 8);

  useEffect(() => {
    if (visible) return;
    const el = btnRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '160px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (active) btnRef.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;

    void doc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const natural = page.getViewport({ scale: 1 });
        const targetW = 160;
        const scale = targetW / Math.max(1, natural.width);
        const vp = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const task = page.render({ canvasContext: ctx, viewport: vp });
        renderTask = task;
        return task.promise;
      })
      .catch(() => {
        // Cancelled or destroyed
      });

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // ignore
      }
    };
  }, [doc, pageNumber, visible]);

  return (
    <button
      ref={btnRef}
      type="button"
      className="docv-thumb"
      aria-current={active ? 'true' : undefined}
      onClick={() => onSelect(pageNumber)}
    >
      <span className="docv-thumb-num">{pageNumber}</span>
      <div className="docv-thumb-box">
        {visible ? <canvas ref={canvasRef} /> : <span className="docv-count">{pageNumber}</span>}
      </div>
    </button>
  );
});

export function PdfReaderModal({
  open,
  source,
  language,
  interfaceMode = 'classic',
  onToggleInterfaceMode,
  activeTrackTitle,
  isPlaying,
  onTogglePlay,
  onPickAnotherPdf,
  onReady,
  onClose,
}: PdfReaderModalProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const docRef = useRef<PdfDocumentHandle | null>(null);
  const readyRef = useRef(false);
  const unlockCallbackRef = useRef<((pw: string) => void) | null>(null);
  const searchAbortRef = useRef(0);

  const [docInstance, setDocInstance] = useState<PdfDocumentHandle | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNo, setPageNo] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<'page' | 'width'>('page');
  const [rotation, setRotation] = useState(0);
  const [nightMode, setNightMode] = useState(false);
  const [showRail, setShowRail] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<null | 'search' | 'bookmarks'>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [resizeTick, setResizeTick] = useState(0);
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<PdfSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [scannedNotice, setScannedNotice] = useState(false);

  const memoryKey = source ? `sapira.desktop.pdf.page:${source.key}` : '';

  const paintPage = useCallback(
    async (
      doc: PdfDocumentHandle,
      targetPage: number,
      targetZoom: number,
      targetFit: 'page' | 'width',
      targetRot: number,
      targetNight: boolean,
      signal: AbortSignal
    ) => {
      const surface = surfaceRef.current;
      const paper = paperRef.current;
      if (!surface || !paper) return;

      // Never leave the previous page available for copying under a new page number.
      if (paper.dataset.page !== String(targetPage)) paper.replaceChildren();
      setFailed(false);
      try {
        const page = await doc.getPage(targetPage);
        if (signal.aborted) return;
        const rotation = ((page.rotate ?? 0) + targetRot) % 360;
        const natural = page.getViewport({ scale: 1, rotation });
        const availWidth = Math.max(240, surface.clientWidth - 44);
        const availHeight = Math.max(200, surface.clientHeight - 40);
        const baseScale =
          targetFit === 'width'
            ? availWidth / natural.width
            : Math.min(availWidth / natural.width, availHeight / natural.height);
        const cssScale = Math.max(0.25, Math.min(4, baseScale * targetZoom));
        const viewport = page.getViewport({ scale: cssScale, rotation });
        // Bound the backing store even for unusually large page boxes.
        const dpr = Math.min(window.devicePixelRatio || 1, 2,
          8192 / Math.max(viewport.width, viewport.height),
          Math.sqrt(16_777_216 / (viewport.width * viewport.height)));

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        canvas.style.filter = targetNight ? 'invert(0.88) hue-rotate(180deg)' : 'none';

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw Error('Canvas unavailable');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        const cancel = () => task.cancel();
        signal.addEventListener('abort', cancel, { once: true });
        try { await task.promise; }
        finally { signal.removeEventListener('abort', cancel); }
        if (signal.aborted) return;
        paper.replaceChildren(canvas);
        paper.dataset.page = String(targetPage);
        setStatus('');
        if (memoryKey) {
          try { localStorage.setItem(memoryKey, String(targetPage)); }
          catch { /* Reading remains available without local storage. */ }
        }
        if (!readyRef.current) {
          readyRef.current = true;
          onReady?.();
        }
      } catch {
        if (signal.aborted) return;
        setFailed(true);
        setStatus(
          tr(language, {
            ro: 'Nu am putut randa această pagină PDF.',
            en: 'Could not render this PDF page.',
            it: 'Impossibile visualizzare questa pagina PDF.',
          })
        );
      }
    },
    [language, memoryKey, onReady]
  );

  // Load PDF document when source changes
  useEffect(() => {
    if (!open || !source) return;
    let cancelled = false;
    ensurePdfWorker();
    readyRef.current = false;
    paperRef.current?.replaceChildren();
    setFailed(false);
    setSearching(false);

    setStatus(
      tr(language, {
        ro: 'Se încarcă documentul PDF…',
        en: 'Loading PDF document…',
        it: 'Caricamento documento PDF…',
      })
    );
    setNeedsPassword(false);
    setPassword('');
    setDocInstance(null);
    setNumPages(0);
    setSearchQuery('');
    setSearchHits([]);
    setScannedNotice(false);
    setBookmarks(loadPdfBookmarks(source.key));

    const dataCopy = new Uint8Array(source.data);
    if (!dataCopy.length) {
      setFailed(true);
      setStatus(tr(language, { ro: 'PDF gol.', en: 'Empty PDF.', it: 'PDF vuoto.' }));
      return;
    }
    const loadingTask = pdfjsLib.getDocument({
      data: dataCopy,
      useSystemFonts: true,
      disableFontFace: false,
      isEvalSupported: false,
    });

    loadingTask.onPassword = (updatePassword: (pw: string) => void) => {
      if (cancelled) return;
      unlockCallbackRef.current = updatePassword;
      setNeedsPassword(true);
      setStatus(
        tr(language, {
          ro: 'Acest document PDF este protejat cu parolă.',
          en: 'This PDF document is password-protected.',
          it: 'Questo documento PDF è protetto da password.',
        })
      );
    };

    loadingTask.promise
      .then((doc: PdfDocumentHandle) => {
        if (cancelled) {
          void doc.destroy();
          return;
        }
        if (!doc.numPages) throw Error('Empty PDF');
        docRef.current = doc;
        setDocInstance(doc);
        setNumPages(doc.numPages);
        let initialPage = 1;
        try {
          const saved = Number(localStorage.getItem(memoryKey) || '1');
          if (Number.isFinite(saved) && saved >= 1 && saved <= doc.numPages) {
            initialPage = Math.floor(saved);
          }
        } catch {
          // ignore
        }
        setPageNo(initialPage);
        setPageInput(String(initialPage));
        setNeedsPassword(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        setStatus(
          tr(language, {
            ro: 'Fișierul PDF nu a putut fi deschis (corupt sau format nesuportat).',
            en: 'Could not open PDF file (corrupt or unsupported format).',
            it: 'Impossibile aprire il file PDF (corrotto o formato non supportato).',
          })
        );
      });

    return () => {
      cancelled = true;
      searchAbortRef.current++;
      unlockCallbackRef.current = null;
      docRef.current = null;
      void loadingTask.destroy().catch(() => {});
      setDocInstance(null);
    };
  }, [open, source, memoryKey, language, retry]);

  // A page lookup can finish after a later selection, before it even has a render task.
  useEffect(() => {
    if (!open || !docInstance || docInstance !== docRef.current || numPages <= 0) return;
    const controller = new AbortController();
    void paintPage(docInstance, pageNo, zoom, fitMode, rotation, nightMode, controller.signal);
    return () => controller.abort();
  }, [open, docInstance, numPages, pageNo, zoom, fitMode, rotation, nightMode, resizeTick, paintPage]);

  useEffect(() => {
    const el = surfaceRef.current;
    if (!open || !el || typeof ResizeObserver === 'undefined') return;
    let width = el.clientWidth;
    let height = el.clientHeight;
    let timer: number | undefined;
    const ro = new ResizeObserver(() => {
      if (width === el.clientWidth && height === el.clientHeight) return;
      width = el.clientWidth;
      height = el.clientHeight;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setResizeTick(t => t + 1), 100);
    });
    ro.observe(el);
    return () => { ro.disconnect(); window.clearTimeout(timer); };
  }, [open]);

  const goToPage = useCallback(
    (next: number) => {
      if (numPages <= 0) return;
      const clamped = Math.max(1, Math.min(numPages, Math.floor(next)));
      setPageNo(clamped);
      setPageInput(String(clamped));
    },
    [numPages]
  );

  const toggleBookmark = useCallback(() => {
    if (!source || pageNo < 1) return;
    setBookmarks((prev) => {
      const exists = prev.includes(pageNo);
      const next = exists ? prev.filter((p) => p !== pageNo) : [...prev, pageNo].sort((a, b) => a - b);
      savePdfBookmarks(source.key, next);
      return next;
    });
  }, [source, pageNo]);

  // Real PDF.js text search across pages
  const runTextSearch = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim().toLowerCase();
      const token = ++searchAbortRef.current;
      if (!q || !docInstance) {
        setSearchHits([]);
        setScannedNotice(false);
        setSearching(false);
        return;
      }
      setSearching(true);
      setScannedNotice(false);
      const hits: PdfSearchHit[] = [];
      let anyTextFound = false;
      const limit = Math.min(docInstance.numPages, 200);
      for (let p = 1; p <= limit; p++) {
        if (searchAbortRef.current !== token) return;
        try {
          const page = await docInstance.getPage(p);
          if (!page.getTextContent) continue;
          const content = await page.getTextContent();
          const fullText = content.items.map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
          if (fullText.length > 0) anyTextFound = true;
          const idx = fullText.toLowerCase().indexOf(q);
          if (idx >= 0) {
            const start = Math.max(0, idx - 32);
            const end = Math.min(fullText.length, idx + q.length + 48);
            const snippet = `${start > 0 ? '…' : ''}${fullText.slice(start, end)}${end < fullText.length ? '…' : ''}`;
            hits.push({ page: p, snippet });
          }
        } catch {
          // Skip unreadable page
        }
      }
      if (searchAbortRef.current !== token) return;
      setSearchHits(hits);
      setScannedNotice(!anyTextFound && docInstance.numPages > 0);
      setSearching(false);
    },
    [docInstance]
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) {
        if (e.key === 'Escape') t.blur();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
          setFocusMode(false);
        } else if (focusMode) {
          setFocusMode(false);
        } else if (inspectorTab) {
          setInspectorTab(null);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToPage(pageNo + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToPage(pageNo - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToPage(1);
      } else if (e.key === 'End') {
        e.preventDefault();
        goToPage(numPages);
      } else if (e.key.toLowerCase() === 'r') {
        setRotation((r) => (r + 90) % 360);
      } else if (e.key.toLowerCase() === 'n') {
        setNightMode((v) => !v);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, focusMode, inspectorTab, pageNo, numPages, goToPage, onClose]);

  if (!open) return null;

  const progressPct = numPages > 0 ? Math.round((pageNo / numPages) * 100) : 0;
  const isBookmarked = bookmarks.includes(pageNo);

  return (
    <div className="docv-backdrop" role="dialog" aria-modal="true" aria-label="Sapira PDF Reader">
      <div
        ref={shellRef}
        className={`docv-shell ${focusMode ? 'is-focus' : ''}`}
        data-interface={interfaceMode}
      >
        {/* Compact Top Document Bar */}
        <header className="docv-bar">
          <button
            type="button"
            className="docv-btn is-icon"
            aria-pressed={showRail}
            onClick={() => setShowRail((v) => !v)}
            title={tr(language, { ro: 'Pagini', en: 'Pages', it: 'Pagine' })}
            aria-label={tr(language, { ro: 'Panou pagini', en: 'Pages rail', it: 'Pannello pagine' })}
          >
            <PanelLeft size={16} />
          </button>

          <span className="docv-tag">PDF</span>

          <div className="docv-docmeta">
            <strong title={source?.name || 'PDF'}>{source?.name || 'Document PDF'}</strong>
            <small>
              {numPages > 0
                ? `${numPages} ${tr(language, { ro: 'pagini', en: 'pages', it: 'pagine' })}${
                    nightMode
                      ? ` · ${tr(language, { ro: 'Inversare activă', en: 'Inverted view', it: 'Vista invertita' })}`
                      : ''
                  }`
                : tr(language, { ro: 'Vizualizator PDF', en: 'PDF Viewer', it: 'Visualizzatore PDF' })}
            </small>
          </div>

          <div className="docv-actions">
            <div className="docv-group" role="group" aria-label="Zoom">
              <button
                type="button"
                className="docv-btn"
                disabled={numPages === 0 || zoom <= 0.5}
                onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                aria-label={tr(language, { ro: 'Micșorează', en: 'Zoom out', it: 'Riduci' })}
              >
                <ZoomOut size={14} />
              </button>
              <output>{Math.round(zoom * 100)}%</output>
              <button
                type="button"
                className="docv-btn"
                disabled={numPages === 0 || zoom >= 3}
                onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100))}
                aria-label={tr(language, { ro: 'Mărește', en: 'Zoom in', it: 'Ingrandisci' })}
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                className="docv-btn"
                aria-pressed={fitMode === 'page' && zoom === 1}
                disabled={numPages === 0}
                onClick={() => {
                  setFitMode((m) => (m === 'page' ? 'width' : 'page'));
                  setZoom(1);
                }}
              >
                {fitMode === 'page'
                  ? tr(language, { ro: 'Încadrează', en: 'Fit page', it: 'Adatta' })
                  : tr(language, { ro: 'Lățime', en: 'Fit width', it: 'Larghezza' })}
              </button>
            </div>

            <button
              type="button"
              className="docv-btn is-icon"
              aria-pressed={rotation !== 0}
              disabled={numPages === 0}
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title={tr(language, { ro: 'Rotește 90° (R)', en: 'Rotate 90° (R)', it: 'Ruota 90° (R)' })}
              aria-label={tr(language, { ro: 'Rotește 90°', en: 'Rotate 90°', it: 'Ruota 90°' })}
            >
              <RotateCw size={15} />
            </button>

            <button
              type="button"
              className="docv-btn is-icon"
              aria-pressed={nightMode}
              disabled={numPages === 0}
              onClick={() => setNightMode((v) => !v)}
              title={tr(language, { ro: 'Inversează pagina (N)', en: 'Invert page (N)', it: 'Inverti pagina (N)' })}
              aria-label={tr(language, { ro: 'Inversează pagina', en: 'Invert page', it: 'Inverti pagina' })}
            >
              <Moon size={15} />
            </button>

            <button
              type="button"
              className="docv-btn"
              aria-pressed={inspectorTab === 'search'}
              disabled={numPages === 0}
              onClick={() => setInspectorTab((cur) => (cur === 'search' ? null : 'search'))}
            >
              <Search size={14} />
              <span>{tr(language, { ro: 'Caută', en: 'Search', it: 'Cerca' })}</span>
            </button>

            <button
              type="button"
              className="docv-btn"
              aria-pressed={inspectorTab === 'bookmarks'}
              disabled={numPages === 0}
              onClick={() => setInspectorTab((cur) => (cur === 'bookmarks' ? null : 'bookmarks'))}
            >
              <Bookmark size={14} />
              <span>
                {tr(language, { ro: 'Semne', en: 'Marks', it: 'Segni' })}
                {bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              className="docv-btn is-icon"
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
              aria-label={tr(language, { ro: 'Exportă pagina ca PNG', en: 'Export page as PNG', it: 'Esporta pagina come PNG' })}
            >
              <Camera size={15} />
            </button>

            <button
              type="button"
              className="docv-btn is-icon"
              onClick={() => setFocusMode((v) => !v)}
              title={tr(language, { ro: 'Mod concentrare (F)', en: 'Focus mode (F)', it: 'Modalità focus (F)' })}
              aria-label={tr(language, { ro: 'Mod concentrare', en: 'Focus mode', it: 'Modalità focus' })}
            >
              {focusMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>

            <button
              type="button"
              className="docv-btn is-icon"
              onClick={onPickAnotherPdf}
              title={tr(language, { ro: 'Deschide alt PDF', en: 'Open another PDF', it: 'Apri un altro PDF' })}
              aria-label={tr(language, { ro: 'Deschide alt PDF', en: 'Open another PDF', it: 'Apri un altro PDF' })}
            >
              <FolderOpen size={15} />
            </button>

            {onToggleInterfaceMode && (
              <button
                type="button"
                className="docv-btn is-outline"
                onClick={onToggleInterfaceMode}
                title={tr(language, { ro: 'Comută Pure / Classic', en: 'Switch Pure / Classic', it: 'Cambia Pure / Classic' })}
              >
                {interfaceMode === 'pure' ? 'Pure' : 'Classic'}
              </button>
            )}

            <button
              type="button"
              className="docv-btn is-icon"
              onClick={onClose}
              title={tr(language, { ro: 'Închide (Esc)', en: 'Close (Esc)', it: 'Chiudi (Esc)' })}
              aria-label={tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="docv-progress" aria-hidden="true">
          <div className="docv-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        {/* Password Unlock Bar */}
        {needsPassword && (
          <form
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 18px',
              borderBottom: '1px solid var(--dv-line)',
              background: 'var(--dv-surface)',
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
            <Lock size={14} style={{ color: 'var(--dv-accent)' }} />
            <input
              type="password"
              className="docv-input"
              style={{ maxWidth: 260 }}
              placeholder={tr(language, { ro: 'Parolă document PDF…', en: 'PDF password…', it: 'Password PDF…' })}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <button type="submit" className="docv-btn is-primary">
              {tr(language, { ro: 'Deblochează', en: 'Unlock', it: 'Sblocca' })}
            </button>
          </form>
        )}

        {/* 3-Column Workspace */}
        <div
          className={[
            'docv-work',
            !showRail ? 'no-rail' : '',
            inspectorTab ? 'has-panel' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {/* Left Page Thumbnails Rail */}
          <aside className="docv-rail" aria-label={tr(language, { ro: 'Pagini', en: 'Pages', it: 'Pagine' })}>
            <div className="docv-railhead">
              <strong>{tr(language, { ro: 'Pagini', en: 'Pages', it: 'Pagine' })}</strong>
              <span className="docv-count">{numPages}</span>
            </div>
            <div className="docv-railcontent">
              {docInstance &&
                Array.from({ length: numPages }, (_, i) => i + 1).map((p) => (
                  <LazyPdfThumb
                    key={p}
                    doc={docInstance}
                    pageNumber={p}
                    active={p === pageNo}
                    onSelect={goToPage}
                  />
                ))}
            </div>
          </aside>

          {/* Neutral Central PDF Stage */}
          <section className="docv-stage">
            <div className="docv-stage-meta">
              <span>
                {numPages > 0
                  ? tr(language, {
                      ro: `Pagina ${pageNo} din ${numPages}`,
                      en: `Page ${pageNo} of ${numPages}`,
                      it: `Pagina ${pageNo} di ${numPages}`,
                    })
                  : 'PDF'}
              </span>
              <span>
                {fitMode === 'page' && zoom === 1
                  ? tr(language, { ro: 'Încadrare pagină', en: 'Fit page', it: 'Adatta pagina' })
                  : `${Math.round(zoom * 100)}%`}
                {rotation !== 0 ? ` · ${rotation}°` : ''}
              </span>
            </div>

            <div ref={surfaceRef} className="docv-viewport docv-pdf-surface">
              {!source ? (
                <div className="docv-state-box" style={{ margin: 'auto', maxWidth: 420 }}>
                  <FileText size={32} style={{ opacity: 0.5 }} />
                  <p>
                    {tr(language, {
                      ro: 'Deschide un document PDF fără a întrerupe redarea audio din fundal.',
                      en: 'Open a PDF document without interrupting background audio playback.',
                      it: 'Apri un documento PDF senza interrompere la riproduzione audio.',
                    })}
                  </p>
                  <button type="button" className="docv-btn is-primary" onClick={onPickAnotherPdf}>
                    <FolderOpen size={14} />
                    <span>{tr(language, { ro: 'Alege fișier PDF', en: 'Choose PDF file', it: 'Scegli file PDF' })}</span>
                  </button>
                </div>
              ) : (
                <>
                  {status && <p className="docv-muted" role={failed ? 'alert' : 'status'}>{status}</p>}
                  {failed && <button type="button" className="docv-btn" onClick={() => setRetry(n => n + 1)}>
                    {tr(language, { ro: 'Reîncearcă', en: 'Retry', it: 'Riprova' })}
                  </button>}
                  <div ref={paperRef} className="docv-pdf-paper" />
                </>
              )}
            </div>
          </section>

          {/* Right Contextual Inspector (Search / Bookmarks) */}
          <aside className="docv-panel" aria-hidden={!inspectorTab}>
            <div className="docv-panelhead">
              <strong>
                {inspectorTab === 'search'
                  ? tr(language, { ro: 'Caută în document', en: 'Search document', it: 'Cerca nel documento' })
                  : tr(language, { ro: 'Semne de carte', en: 'Bookmarks', it: 'Segnalibri' })}
              </strong>
              <button
                type="button"
                className="docv-btn is-icon"
                onClick={() => setInspectorTab(null)}
                aria-label={tr(language, { ro: 'Închide panoul', en: 'Close panel', it: 'Chiudi pannello' })}
              >
                <X size={15} />
              </button>
            </div>

            <div className="docv-panelcontent">
              {inspectorTab === 'search' && (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runTextSearch(searchQuery);
                    }}
                    style={{ display: 'flex', gap: 6 }}
                  >
                    <input
                      type="search"
                      className="docv-input"
                      style={{ flex: 1 }}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={tr(language, { ro: 'Caută text…', en: 'Search text…', it: 'Cerca testo…' })}
                    />
                    <button type="submit" className="docv-btn is-primary" disabled={searching}>
                      <Search size={13} />
                    </button>
                  </form>

                  {searching && (
                    <p className="docv-muted">
                      {tr(language, { ro: 'Se caută…', en: 'Searching…', it: 'Ricerca in corso…' })}
                    </p>
                  )}

                  {scannedNotice && !searching && (
                    <p className="docv-muted">
                      {tr(language, {
                        ro: 'Documentul pare scanat fără strat de text selectabil (OCR indisponibil).',
                        en: 'This PDF appears scanned without a selectable text layer (OCR unavailable).',
                        it: 'Questo PDF sembra scansionato senza testo selezionabile (OCR non disponibile).',
                      })}
                    </p>
                  )}

                  {!searching && searchQuery.trim() && searchHits.length === 0 && !scannedNotice && (
                    <p className="docv-muted">
                      {tr(language, { ro: 'Niciun rezultat găsit.', en: 'No matches found.', it: 'Nessun risultato trovato.' })}
                    </p>
                  )}

                  {searchHits.map((hit, idx) => (
                    <button
                      key={`${hit.page}-${idx}`}
                      type="button"
                      className="docv-result-btn"
                      onClick={() => goToPage(hit.page)}
                    >
                      <strong>
                        {tr(language, { ro: 'Pagina', en: 'Page', it: 'Pagina' })} {hit.page}
                      </strong>
                      <small>{hit.snippet}</small>
                    </button>
                  ))}
                </>
              )}

              {inspectorTab === 'bookmarks' && (
                <>
                  <button type="button" className="docv-btn is-primary" onClick={toggleBookmark}>
                    <Bookmark size={14} />
                    <span>
                      {isBookmarked
                        ? tr(language, { ro: 'Elimină semnul curent', en: 'Remove current bookmark', it: 'Rimuovi segnalibro' })
                        : tr(language, { ro: 'Salvează pagina curentă', en: 'Bookmark current page', it: 'Salva pagina corrente' })}
                    </span>
                  </button>

                  {bookmarks.length === 0 ? (
                    <p className="docv-muted">
                      {tr(language, {
                        ro: 'Nu ai salvat semne de carte pentru acest document.',
                        en: 'No bookmarks saved for this document yet.',
                        it: 'Nessun segnalibro salvato per questo documento.',
                      })}
                    </p>
                  ) : (
                    bookmarks.map((p) => (
                      <div key={p} className="docv-bookmark-row">
                        <button type="button" className="docv-result-btn" onClick={() => goToPage(p)}>
                          <strong>
                            {tr(language, { ro: 'Pagina', en: 'Page', it: 'Pagina' })} {p}
                          </strong>
                        </button>
                        <button
                          type="button"
                          className="docv-btn is-icon"
                          aria-label={tr(language, { ro: 'Șterge', en: 'Remove', it: 'Rimuovi' })}
                          onClick={() => {
                            if (!source) return;
                            const next = bookmarks.filter((x) => x !== p);
                            setBookmarks(next);
                            savePdfBookmarks(source.key, next);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </>
              )}
            </div>
          </aside>
        </div>

        {/* Integrated Bottom Dock */}
        <footer className="docv-dock">
          <div className="docv-dock-left">
            <button
              type="button"
              className="docv-btn"
              aria-pressed={isBookmarked}
              disabled={numPages === 0}
              onClick={toggleBookmark}
            >
              <Bookmark size={14} />
              <span>
                {isBookmarked
                  ? tr(language, { ro: 'Semn salvat', en: 'Bookmarked', it: 'Salvato' })
                  : tr(language, { ro: 'Semn de carte', en: 'Bookmark', it: 'Segnalibro' })}
              </span>
            </button>
          </div>

          <div className="docv-nav">
            <button
              type="button"
              className="docv-btn is-icon"
              disabled={numPages === 0 || pageNo <= 1}
              onClick={() => goToPage(pageNo - 1)}
              aria-label={tr(language, { ro: 'Pagina anterioară', en: 'Previous page', it: 'Pagina precedente' })}
            >
              <ChevronLeft size={16} />
            </button>
            <input
              type="number"
              className="docv-jump"
              min={1}
              max={Math.max(1, numPages)}
              value={pageInput}
              aria-label={tr(language, { ro: 'Mergi la pagina', en: 'Jump to page', it: 'Vai alla pagina' })}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => {
                const parsed = parseInt(pageInput, 10);
                if (Number.isFinite(parsed)) goToPage(parsed);
                else setPageInput(String(pageNo));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const parsed = parseInt(pageInput, 10);
                  if (Number.isFinite(parsed)) goToPage(parsed);
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
            <span className="docv-count">/ {numPages}</span>
            <button
              type="button"
              className="docv-btn is-icon"
              disabled={numPages === 0 || pageNo >= numPages}
              onClick={() => goToPage(pageNo + 1)}
              aria-label={tr(language, { ro: 'Pagina următoare', en: 'Next page', it: 'Pagina successiva' })}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="docv-dock-right">
            {focusMode && (
              <button type="button" className="docv-btn is-outline" onClick={() => setFocusMode(false)}>
                {tr(language, { ro: 'Ieși din concentrare', en: 'Exit focus', it: 'Esci da focus' })}
              </button>
            )}
            {activeTrackTitle && (
              <div className="docv-mini-audio">
                <span title={activeTrackTitle}>♪ {activeTrackTitle}</span>
                <button
                  type="button"
                  className="docv-btn is-icon"
                  style={{ minHeight: 26, minWidth: 26, padding: 2 }}
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause size={12} /> : <Play size={12} fill="currentColor" />}
                </button>
              </div>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
