import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Library,
  Maximize2,
  Minimize2,
  PanelLeft,
  Pause,
  Play,
  RotateCcw,
  Search,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { tr, type SapiraInterfaceMode, type SapiraLanguage } from '../utils/i18n';
import { parseEpubBuffer, type ParsedEpub } from '../utils/epubParser';
import { FONT_FAMILIES, fontStack, listImportedFontFamilies } from '../utils/fontLibrary';
import type { StoredCustomFont } from '../utils/fontLoader';

export interface EpubDocumentSource {
  name: string;
  path?: string;
  data: Uint8Array;
}

interface EpubReaderModalProps {
  open: boolean;
  source: EpubDocumentSource | null;
  language: SapiraLanguage;
  interfaceMode?: SapiraInterfaceMode;
  onToggleInterfaceMode?: () => void;
  activeTrackTitle?: string | null;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onOpenAnother: () => void;
  onOpenCatalog?: () => void;
  onReady?: () => void;
  onClose: () => void;
}

type ReaderPaper = 'auto' | 'white' | 'sepia' | 'night';
type ReaderAlign = 'left' | 'center' | 'justify';

interface ReaderPrefs {
  paper: ReaderPaper;
  fontSize: number;
  lineHeight: number;
  measureCh: number;
  serif: boolean;
  fontFamily?: string;
  align: ReaderAlign;
}

interface BookProgress {
  chapterIdx: number;
  scrollRatio: number;
}

interface EpubSearchHit {
  chapterIdx: number;
  chapterTitle: string;
  snippet: string;
}

const PREFS_KEY = 'sapira.epub.prefs.v2';
const PROGRESS_KEY = 'sapira.epub.progress.v1';
const BOOKMARKS_KEY = 'sapira.epub.bookmarks.v1';

const DEFAULT_PREFS: ReaderPrefs = {
  paper: 'auto',
  fontSize: 20,
  lineHeight: 1.75,
  measureCh: 68,
  serif: true,
  align: 'left',
};

function loadReaderPrefs(): ReaderPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<ReaderPrefs>;
      return {
        paper: p.paper === 'white' || p.paper === 'sepia' || p.paper === 'night' ? p.paper : 'auto',
        fontSize:
          typeof p.fontSize === 'number' && p.fontSize >= 15 && p.fontSize <= 34
            ? p.fontSize
            : DEFAULT_PREFS.fontSize,
        lineHeight:
          typeof p.lineHeight === 'number' && p.lineHeight >= 1.3 && p.lineHeight <= 2.2
            ? p.lineHeight
            : DEFAULT_PREFS.lineHeight,
        measureCh:
          typeof p.measureCh === 'number' && p.measureCh >= 44 && p.measureCh <= 82
            ? p.measureCh
            : DEFAULT_PREFS.measureCh,
        serif: typeof p.serif === 'boolean' ? p.serif : true,
        fontFamily: typeof p.fontFamily === 'string' ? p.fontFamily : undefined,
        align: p.align === 'center' || p.align === 'justify' ? p.align : 'left',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_PREFS };
}

function saveReaderPrefs(prefs: ReaderPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

function loadBookProgress(bookKey: string): BookProgress | null {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, BookProgress>;
    return map[bookKey] || null;
  } catch {
    return null;
  }
}

function saveBookProgress(bookKey: string, progress: BookProgress): void {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, BookProgress>) : {};
    map[bookKey] = progress;
    const keys = Object.keys(map);
    if (keys.length > 60) delete map[keys[0]];
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function loadEpubBookmarks(bookKey: string): number[] {
  if (!bookKey) return [];
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, number[]>;
    const list = map[bookKey];
    return Array.isArray(list) ? list.filter((n): n is number => typeof n === 'number' && n >= 0) : [];
  } catch {
    return [];
  }
}

function saveEpubBookmarks(bookKey: string, marks: number[]): void {
  if (!bookKey) return;
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number[]>) : {};
    map[bookKey] = [...new Set(marks)].sort((a, b) => a - b).slice(0, 80);
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function cleanChapterTitle(raw: string): string {
  const trimmed = raw.trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
  return trimmed || 'Chapter';
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function estimateReadingMinutes(html: string): number {
  const text = stripHtml(html);
  if (!text) return 1;
  return Math.max(1, Math.round(text.split(' ').length / 210));
}

export function EpubReaderModal({
  open,
  source,
  language,
  interfaceMode = 'classic',
  onToggleInterfaceMode,
  activeTrackTitle = null,
  isPlaying = false,
  onTogglePlay,
  onOpenAnother,
  onOpenCatalog,
  onReady,
  onClose,
}: EpubReaderModalProps) {
  const [book, setBook] = useState<ParsedEpub | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [showToc, setShowToc] = useState(true);
  const [tocQuery, setTocQuery] = useState('');
  const [inspectorTab, setInspectorTab] = useState<null | 'style' | 'search' | 'bookmarks'>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [prefs, setPrefs] = useState<ReaderPrefs>(() => loadReaderPrefs());
  const [importedFonts, setImportedFonts] = useState<StoredCustomFont[]>([]);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const contentRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRatioRef = useRef<number | null>(null);
  const scrollSaveTimerRef = useRef<number | null>(null);

  const bookKey = source ? source.path || source.name : '';

  useEffect(() => {
    if (open) void listImportedFontFamilies().then(setImportedFonts);
  }, [open]);

  const updatePrefs = useCallback((patch: Partial<ReaderPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveReaderPrefs(next);
      return next;
    });
  }, []);

  // Parse EPUB buffer when source changes
  useEffect(() => {
    if (!open || !source) return;
    let cancelled = false;
    let activeBook: ParsedEpub | null = null;
    setLoading(true);
    setError(null);
    setBook(null);
    setTocQuery('');
    setSearchQuery('');
    setBookmarks(loadEpubBookmarks(source.path || source.name));

    parseEpubBuffer(source.data)
      .then((parsed) => {
        if (cancelled) {
          parsed.dispose();
          return;
        }
        activeBook = parsed;
        if (!parsed.chapters.length) throw Error('Empty EPUB');
        setBook(parsed);
        onReady?.();
        const saved = loadBookProgress(source.path || source.name);
        if (saved && saved.chapterIdx >= 0 && saved.chapterIdx < parsed.chapters.length) {
          setChapterIdx(saved.chapterIdx);
          pendingScrollRatioRef.current = saved.scrollRatio;
        } else {
          setChapterIdx(0);
          pendingScrollRatioRef.current = 0;
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError(tr(language, {
          ro: 'Fișierul EPUB nu conține capitole lizibile sau este deteriorat.',
          en: 'The EPUB has no readable chapters or is damaged.',
          it: 'Il file EPUB non contiene capitoli leggibili o è danneggiato.',
        }));
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (scrollSaveTimerRef.current) window.clearTimeout(scrollSaveTimerRef.current);
      if (activeBook) activeBook.dispose();
    };
  }, [open, source, language, onReady]);

  // Restore scroll position on chapter load
  useEffect(() => {
    const el = contentRef.current;
    if (!el || !book) return;
    const ratio = pendingScrollRatioRef.current;
    pendingScrollRatioRef.current = null;
    requestAnimationFrame(() => {
      if (!contentRef.current) return;
      const maxScroll = Math.max(0, contentRef.current.scrollHeight - contentRef.current.clientHeight);
      contentRef.current.scrollTop = ratio && ratio > 0 ? Math.round(maxScroll * ratio) : 0;
    });
  }, [chapterIdx, book]);

  const handleScroll = useCallback(() => {
    if (!bookKey || !contentRef.current) return;
    if (scrollSaveTimerRef.current) window.clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = window.setTimeout(() => {
      const el = contentRef.current;
      if (!el) return;
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      const scrollRatio = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
      saveBookProgress(bookKey, { chapterIdx, scrollRatio });
    }, 280);
  }, [bookKey, chapterIdx]);

  const total = book?.chapters.length ?? 0;

  // Keyboard navigation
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
        if (focusMode) setFocusMode(false);
        else if (inspectorTab) setInspectorTab(null);
        else onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setChapterIdx((i) => Math.min(Math.max(0, total - 1), i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setChapterIdx((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, total, focusMode, inspectorTab, onClose]);

  const filteredChapters = useMemo(() => {
    if (!book) return [];
    const q = tocQuery.trim().toLowerCase();
    if (!q) return book.chapters;
    return book.chapters.filter((ch) => cleanChapterTitle(ch.title).toLowerCase().includes(q));
  }, [book, tocQuery]);

  const searchHits = useMemo<EpubSearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !book) return [];
    const results: EpubSearchHit[] = [];
    for (const ch of book.chapters) {
      const text = stripHtml(ch.html);
      const idx = text.toLowerCase().indexOf(q);
      if (idx >= 0) {
        const start = Math.max(0, idx - 32);
        const end = Math.min(text.length, idx + q.length + 52);
        results.push({
          chapterIdx: ch.index,
          chapterTitle: cleanChapterTitle(ch.title),
          snippet: `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`,
        });
      }
    }
    return results;
  }, [book, searchQuery]);

  const toggleBookmark = useCallback(() => {
    if (!bookKey) return;
    setBookmarks((prev) => {
      const exists = prev.includes(chapterIdx);
      const next = exists ? prev.filter((c) => c !== chapterIdx) : [...prev, chapterIdx].sort((a, b) => a - b);
      saveEpubBookmarks(bookKey, next);
      return next;
    });
  }, [bookKey, chapterIdx]);

  if (!open) return null;

  const chapter = book?.chapters[chapterIdx] ?? null;
  const readingMins = chapter ? estimateReadingMinutes(chapter.html) : 0;
  const resolvedPaper =
    prefs.paper === 'auto' ? (interfaceMode === 'classic' ? 'night' : 'white') : prefs.paper;
  const chapterBarPct = total > 0 ? Math.round(((chapterIdx + 1) / total) * 100) : 0;
  const isBookmarked = bookmarks.includes(chapterIdx);
  const toggleInspector = (tab: 'style' | 'search' | 'bookmarks') =>
    setInspectorTab((cur) => (cur === tab ? null : tab));

  return (
    <div className="docv-backdrop" role="dialog" aria-modal="true" aria-label="Sapira EPUB Reader">
      <div
        className={`docv-shell ${focusMode ? 'is-focus' : ''}`}
        data-interface={interfaceMode}
      >
        {/* Top Document Toolbar */}
        <header className="docv-bar">
          <button
            type="button"
            className="docv-btn is-icon"
            aria-pressed={showToc}
            onClick={() => setShowToc((v) => !v)}
            title={tr(language, { ro: 'Cuprins', en: 'Contents', it: 'Indice' })}
            aria-label={tr(language, { ro: 'Cuprins', en: 'Contents', it: 'Indice' })}
          >
            <PanelLeft size={16} />
          </button>

          <span className="docv-tag">EPUB</span>

          <div className="docv-docmeta">
            <strong title={book?.title || source?.name || 'EPUB'}>
              {book?.title || source?.name || 'EPUB'}
            </strong>
            <small>
              {book?.author ||
                tr(language, { ro: 'Cititor de cărți EPUB', en: 'EPUB Book Reader', it: 'Lettore libri EPUB' })}
            </small>
          </div>

          <div className="docv-actions">
            <button
              type="button"
              className="docv-btn"
              aria-pressed={inspectorTab === 'style'}
              onClick={() => toggleInspector('style')}
            >
              <Type size={14} />
              <span>{tr(language, { ro: 'Aa · Aspect', en: 'Aa · Style', it: 'Aa · Aspetto' })}</span>
            </button>

            <button
              type="button"
              className="docv-btn"
              aria-pressed={inspectorTab === 'search'}
              disabled={!book}
              onClick={() => toggleInspector('search')}
            >
              <Search size={14} />
              <span>{tr(language, { ro: 'Caută', en: 'Search', it: 'Cerca' })}</span>
            </button>

            <button
              type="button"
              className="docv-btn"
              aria-pressed={inspectorTab === 'bookmarks'}
              disabled={!book}
              onClick={() => toggleInspector('bookmarks')}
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
              onClick={() => setFocusMode((v) => !v)}
              title={tr(language, { ro: 'Mod concentrare (F)', en: 'Focus mode (F)', it: 'Modalità focus (F)' })}
              aria-label={tr(language, { ro: 'Mod concentrare', en: 'Focus mode', it: 'Modalità focus' })}
            >
              {focusMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>

            {onOpenCatalog && (
              <button
                type="button"
                className="docv-btn is-icon"
                onClick={onOpenCatalog}
                title={tr(language, { ro: 'Biblioteca de cărți', en: 'Books Catalog', it: 'Catalogo libri' })}
                aria-label={tr(language, { ro: 'Biblioteca de cărți', en: 'Books Catalog', it: 'Catalogo libri' })}
              >
                <Library size={15} />
              </button>
            )}

            <button
              type="button"
              className="docv-btn is-icon"
              onClick={onOpenAnother}
              title={tr(language, { ro: 'Deschide alt EPUB', en: 'Open another EPUB', it: 'Apri un altro EPUB' })}
              aria-label={tr(language, { ro: 'Deschide alt EPUB', en: 'Open another EPUB', it: 'Apri un altro EPUB' })}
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
          <div className="docv-progress-fill" style={{ width: `${chapterBarPct}%` }} />
        </div>

        {/* 3-Column Workspace */}
        <div
          className={[
            'docv-work',
            !showToc ? 'no-rail' : '',
            inspectorTab ? 'has-panel' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {/* Left TOC Rail */}
          <aside className="docv-rail" aria-label={tr(language, { ro: 'Cuprins', en: 'Contents', it: 'Indice' })}>
            <div className="docv-railhead">
              <strong>{tr(language, { ro: 'Cuprins', en: 'Contents', it: 'Indice' })}</strong>
              <span className="docv-count">{total}</span>
            </div>
            <div className="docv-railcontent">
              {total > 6 && (
                <input
                  type="search"
                  className="docv-input"
                  value={tocQuery}
                  onChange={(e) => setTocQuery(e.target.value)}
                  placeholder={tr(language, { ro: 'Filtrează capitolele…', en: 'Filter chapters…', it: 'Filtra capitoli…' })}
                  aria-label={tr(language, { ro: 'Filtrează capitolele', en: 'Filter chapters', it: 'Filtra capitoli' })}
                />
              )}
              {filteredChapters.map((ch) => (
                <button
                  key={ch.index}
                  type="button"
                  className="docv-chapter-btn"
                  aria-current={ch.index === chapterIdx ? 'true' : undefined}
                  onClick={() => setChapterIdx(ch.index)}
                >
                  <small>{ch.index + 1}</small>
                  <span>{cleanChapterTitle(ch.title)}</span>
                </button>
              ))}
            </div>
          </aside>

          {/* Editorial Reader Stage */}
          <section className="docv-stage is-book">
            <div className="docv-stage-meta">
              <span>
                {total > 0
                  ? tr(language, {
                      ro: `Capitolul ${chapterIdx + 1} din ${total}`,
                      en: `Chapter ${chapterIdx + 1} of ${total}`,
                      it: `Capitolo ${chapterIdx + 1} di ${total}`,
                    })
                  : 'EPUB'}
              </span>
              {chapter && (
                <span>
                  ~{readingMins} {tr(language, { ro: 'min citire', en: 'min read', it: 'min lettura' })}
                </span>
              )}
            </div>

            <div ref={contentRef} onScroll={handleScroll} className="docv-viewport">
              {loading && (
                <div className="docv-state-box" style={{ margin: '48px auto', maxWidth: 380 }}>
                  <BookOpen size={26} />
                  <span>{tr(language, { ro: 'Se încarcă cartea…', en: 'Loading book…', it: 'Caricamento libro…' })}</span>
                </div>
              )}
              {!loading && error && (
                <div className="docv-state-box is-error" role="alert" style={{ margin: '48px auto', maxWidth: 420 }}>
                  <span>{error}</span>
                </div>
              )}
              {!loading && !error && chapter && (
                <article
                  className="docv-reader"
                  data-paper={resolvedPaper}
                  style={
                    {
                      '--r-size': `${prefs.fontSize}px`,
                      '--r-leading': String(prefs.lineHeight),
                      '--r-measure': `${prefs.measureCh}ch`,
                      '--r-font': prefs.fontFamily
                        ? fontStack(prefs.fontFamily, importedFonts)
                        : prefs.serif
                          ? 'Georgia, "Times New Roman", serif'
                          : 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                      textAlign: prefs.align,
                    } as React.CSSProperties
                  }
                >
                  <div className="docv-reader-inner">
                    <div className="docv-running-head">
                      <span>{book?.title || source?.name}</span>
                      <span>
                        {chapterIdx + 1} / {total}
                      </span>
                    </div>
                    <div
                      className="docv-article"
                      dangerouslySetInnerHTML={{ __html: chapter.html }}
                    />
                  </div>
                </article>
              )}
            </div>
          </section>

          {/* Single Right Contextual Inspector */}
          <aside className="docv-panel" aria-hidden={!inspectorTab}>
            <div className="docv-panelhead">
              <strong>
                {inspectorTab === 'style'
                  ? tr(language, { ro: 'Aspect lectură', en: 'Reading style', it: 'Aspetto lettura' })
                  : inspectorTab === 'search'
                    ? tr(language, { ro: 'Caută în carte', en: 'Search book', it: 'Cerca nel libro' })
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
              {inspectorTab === 'style' && (
                <>
                  <div className="docv-panel-label">
                    <span>{tr(language, { ro: 'Mărime text', en: 'Font size', it: 'Dimensione testo' })}</span>
                    <output className="docv-count">{prefs.fontSize} px</output>
                  </div>
                  <input
                    type="range"
                    className="docv-panel-range"
                    min={15}
                    max={34}
                    step={1}
                    value={prefs.fontSize}
                    onChange={(e) => updatePrefs({ fontSize: Number(e.target.value) })}
                  />

                  <div className="docv-panel-label">
                    <span>{tr(language, { ro: 'Tipografie', en: 'Typography', it: 'Tipografia' })}</span>
                  </div>
                  <div className="docv-group">
                    <button
                      type="button"
                      className="docv-btn"
                      aria-pressed={prefs.serif}
                      onClick={() => updatePrefs({ serif: true })}
                    >
                      Serif
                    </button>
                    <button
                      type="button"
                      className="docv-btn"
                      aria-pressed={!prefs.serif}
                      onClick={() => updatePrefs({ serif: false })}
                    >
                      Sans
                    </button>
                  </div>

                  <div className="docv-panel-label">
                    <span>{tr(language, { ro: 'Familie de font', en: 'Font family', it: 'Famiglia di font' })}</span>
                  </div>
                  <select
                    className="docv-input"
                    value={prefs.fontFamily || ''}
                    onChange={(event) => updatePrefs({ fontFamily: event.target.value || undefined })}
                    aria-label={tr(language, { ro: 'Familie de font pentru lectură', en: 'Reading font family', it: 'Famiglia di font per la lettura' })}
                  >
                    <option value="">{tr(language, { ro: 'Implicit · Serif / Sans', en: 'Default · Serif / Sans', it: 'Predefinito · Serif / Sans' })}</option>
                    {FONT_FAMILIES.filter((font) => font.source === 'Bundled').map((font) => <option key={font.family} value={font.family}>{font.family}</option>)}
                    {importedFonts.map((font) => <option key={font.id} value={font.family}>{font.family} · {tr(language, { ro: 'importat', en: 'imported', it: 'importato' })}</option>)}
                  </select>

                  <div className="docv-panel-label">
                    <span>{tr(language, { ro: 'Spațiere rânduri', en: 'Line height', it: 'Interlinea' })}</span>
                    <output className="docv-count">{prefs.lineHeight.toFixed(2)}</output>
                  </div>
                  <input
                    type="range"
                    className="docv-panel-range"
                    min={1.3}
                    max={2.2}
                    step={0.05}
                    value={prefs.lineHeight}
                    onChange={(e) => updatePrefs({ lineHeight: Number(e.target.value) })}
                  />

                  <div className="docv-panel-label">
                    <span>{tr(language, { ro: 'Lățime coloană', en: 'Column width', it: 'Larghezza colonna' })}</span>
                    <output className="docv-count">{prefs.measureCh} ch</output>
                  </div>
                  <input
                    type="range"
                    className="docv-panel-range"
                    min={44}
                    max={82}
                    step={2}
                    value={prefs.measureCh}
                    onChange={(e) => updatePrefs({ measureCh: Number(e.target.value) })}
                  />

                  <div className="docv-panel-label">
                    <span>{tr(language, { ro: 'Aliniere', en: 'Alignment', it: 'Allineamento' })}</span>
                  </div>
                  <div className="docv-group">
                    <button
                      type="button"
                      className="docv-btn"
                      aria-pressed={prefs.align === 'left'}
                      onClick={() => updatePrefs({ align: 'left' })}
                      aria-label="Align left"
                    >
                      <AlignLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="docv-btn"
                      aria-pressed={prefs.align === 'center'}
                      onClick={() => updatePrefs({ align: 'center' })}
                      aria-label="Align center"
                    >
                      <AlignCenter size={14} />
                    </button>
                    <button
                      type="button"
                      className="docv-btn"
                      aria-pressed={prefs.align === 'justify'}
                      onClick={() => updatePrefs({ align: 'justify' })}
                      aria-label="Justify"
                    >
                      <AlignJustify size={14} />
                    </button>
                  </div>

                  <div className="docv-panel-label">
                    <span>{tr(language, { ro: 'Hârtie (independentă de temă)', en: 'Paper (independent of theme)', it: 'Carta (indipendente dal tema)' })}</span>
                  </div>
                  <div className="docv-group" style={{ flexWrap: 'wrap' }}>
                    {([
                      ['auto', tr(language, { ro: 'Auto', en: 'Auto', it: 'Auto' })],
                      ['white', tr(language, { ro: 'Alb', en: 'White', it: 'Bianco' })],
                      ['sepia', 'Sepia'],
                      ['night', tr(language, { ro: 'Noapte', en: 'Night', it: 'Notte' })],
                    ] as Array<[ReaderPaper, string]>).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        className="docv-btn"
                        aria-pressed={prefs.paper === val}
                        onClick={() => updatePrefs({ paper: val })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="docv-btn is-outline"
                    style={{ marginTop: 10 }}
                    onClick={() => updatePrefs(DEFAULT_PREFS)}
                  >
                    <RotateCcw size={13} />
                    <span>{tr(language, { ro: 'Resetează stilul', en: 'Reset style', it: 'Ripristina stile' })}</span>
                  </button>
                </>
              )}

              {inspectorTab === 'search' && (
                <>
                  <input
                    type="search"
                    className="docv-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr(language, { ro: 'Caută cuvinte în capitole…', en: 'Search words in chapters…', it: 'Cerca parole nei capitoli…' })}
                    autoFocus
                  />
                  {!searchQuery.trim() ? (
                    <p className="docv-muted">
                      {tr(language, {
                        ro: 'Introdu un cuvânt pentru a căuta în capitolele cărții.',
                        en: 'Type a word to search across book chapters.',
                        it: 'Inserisci una parola per cercare nei capitoli del libro.',
                      })}
                    </p>
                  ) : searchHits.length === 0 ? (
                    <p className="docv-muted">
                      {tr(language, { ro: 'Niciun rezultat găsit.', en: 'No matches found.', it: 'Nessun risultato trovato.' })}
                    </p>
                  ) : (
                    searchHits.map((hit) => (
                      <button
                        key={hit.chapterIdx}
                        type="button"
                        className="docv-result-btn"
                        onClick={() => setChapterIdx(hit.chapterIdx)}
                      >
                        <strong>
                          {hit.chapterIdx + 1} · {hit.chapterTitle}
                        </strong>
                        <small>{hit.snippet}</small>
                      </button>
                    ))
                  )}
                </>
              )}

              {inspectorTab === 'bookmarks' && (
                <>
                  <button type="button" className="docv-btn is-primary" onClick={toggleBookmark}>
                    <Bookmark size={14} />
                    <span>
                      {isBookmarked
                        ? tr(language, { ro: 'Elimină semnul curent', en: 'Remove current bookmark', it: 'Rimuovi segnalibro' })
                        : tr(language, { ro: 'Salvează capitolul curent', en: 'Bookmark current chapter', it: 'Salva capitolo corrente' })}
                    </span>
                  </button>

                  {bookmarks.length === 0 ? (
                    <p className="docv-muted">
                      {tr(language, {
                        ro: 'Nu ai salvat semne de carte pentru această carte.',
                        en: 'No bookmarks saved for this book yet.',
                        it: 'Nessun segnalibro salvato per questo libro.',
                      })}
                    </p>
                  ) : (
                    bookmarks.map((idx) => (
                      <div key={idx} className="docv-bookmark-row">
                        <button type="button" className="docv-result-btn" onClick={() => setChapterIdx(idx)}>
                          <strong>
                            {idx + 1} · {book?.chapters[idx] ? cleanChapterTitle(book.chapters[idx].title) : `Cap. ${idx + 1}`}
                          </strong>
                        </button>
                        <button
                          type="button"
                          className="docv-btn is-icon"
                          aria-label={tr(language, { ro: 'Șterge', en: 'Remove', it: 'Rimuovi' })}
                          onClick={() => {
                            const next = bookmarks.filter((x) => x !== idx);
                            setBookmarks(next);
                            saveEpubBookmarks(bookKey, next);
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
              disabled={!book}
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
              disabled={chapterIdx <= 0}
              onClick={() => setChapterIdx((i) => Math.max(0, i - 1))}
              aria-label={tr(language, { ro: 'Capitolul anterior', en: 'Previous chapter', it: 'Capitolo precedente' })}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="docv-count" style={{ padding: '0 8px' }}>
              {total > 0 ? chapterIdx + 1 : 0} / {total}
            </span>
            <button
              type="button"
              className="docv-btn is-icon"
              disabled={chapterIdx >= total - 1}
              onClick={() => setChapterIdx((i) => Math.min(total - 1, i + 1))}
              aria-label={tr(language, { ro: 'Capitolul următor', en: 'Next chapter', it: 'Capitolo successivo' })}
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
            {activeTrackTitle && onTogglePlay && (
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
            {onOpenCatalog && (
              <button type="button" className="docv-btn is-outline" onClick={onOpenCatalog}>
                {tr(language, { ro: 'Catalog', en: 'Catalog', it: 'Catalogo' })}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
