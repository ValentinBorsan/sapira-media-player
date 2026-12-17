import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Library,
  Minus,
  PanelLeft,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../utils/i18n';
import { parseEpubBuffer, type ParsedEpub } from '../utils/epubParser';

export interface EpubDocumentSource {
  name: string;
  path?: string;
  data: Uint8Array;
}

interface EpubReaderModalProps {
  open: boolean;
  source: EpubDocumentSource | null;
  language: SapiraLanguage;
  onOpenAnother: () => void;
  onOpenCatalog?: () => void;
  onClose: () => void;
}

type ReaderTheme = 'night' | 'sepia' | 'paper';
type ReaderAlign = 'left' | 'center' | 'justify';

interface ReaderPrefs {
  theme: ReaderTheme;
  fontSize: number;
  serif: boolean;
  align: ReaderAlign;
}

interface BookProgress {
  chapterIdx: number;
  scrollRatio: number;
}

const PREFS_KEY = 'sapira.epub.prefs.v1';
const PROGRESS_KEY = 'sapira.epub.progress.v1';

function loadReaderPrefs(): ReaderPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
      return {
        theme: parsed.theme === 'sepia' || parsed.theme === 'paper' ? parsed.theme : 'night',
        fontSize:
          typeof parsed.fontSize === 'number' && parsed.fontSize >= 13 && parsed.fontSize <= 28
            ? parsed.fontSize
            : 19,
        serif: typeof parsed.serif === 'boolean' ? parsed.serif : true,
        align:
          parsed.align === 'center' || parsed.align === 'justify' ? parsed.align : 'left',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { theme: 'night', fontSize: 19, serif: true, align: 'left' };
}

function saveReaderPrefs(prefs: ReaderPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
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
    if (keys.length > 60) {
      delete map[keys[0]];
    }
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function cleanChapterTitle(raw: string): string {
  const trimmed = raw.trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
  return trimmed || 'Chapter';
}

function estimateReadingMinutes(html: string): number {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return 1;
  const words = text.split(' ').length;
  return Math.max(1, Math.round(words / 210));
}

export function EpubReaderModal({
  open,
  source,
  language,
  onOpenAnother,
  onOpenCatalog,
  onClose,
}: EpubReaderModalProps) {
  const initialPrefs = useMemo(() => loadReaderPrefs(), []);
  const [book, setBook] = useState<ParsedEpub | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [scrollRatio, setScrollRatio] = useState(0);
  const [showToc, setShowToc] = useState(true);
  const [tocQuery, setTocQuery] = useState('');
  const [theme, setTheme] = useState<ReaderTheme>(initialPrefs.theme);
  const [fontSize, setFontSize] = useState(initialPrefs.fontSize);
  const [serif, setSerif] = useState(initialPrefs.serif);
  const [align, setAlign] = useState<ReaderAlign>(initialPrefs.align);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRatioRef = useRef<number | null>(null);

  const bookKey = source ? source.path || source.name : '';

  useEffect(() => {
    saveReaderPrefs({ theme, fontSize, serif, align });
  }, [theme, fontSize, serif, align]);

  useEffect(() => {
    if (!open || !source) return;
    let cancelled = false;
    let active: ParsedEpub | null = null;
    setLoading(true);
    setError(null);
    setTocQuery('');

    parseEpubBuffer(source.data, source.name)
      .then((doc) => {
        if (cancelled) {
          doc.dispose();
          return;
        }
        active = doc;
        setBook(doc);
        const saved = loadBookProgress(source.path || source.name);
        if (saved && saved.chapterIdx >= 0 && saved.chapterIdx < doc.chapters.length) {
          setChapterIdx(saved.chapterIdx);
          pendingScrollRatioRef.current = saved.scrollRatio;
        } else {
          setChapterIdx(0);
          pendingScrollRatioRef.current = 0;
        }
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to open .epub book');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (active) active.dispose();
    };
  }, [open, source]);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (pendingScrollRatioRef.current !== null) {
      const targetRatio = pendingScrollRatioRef.current;
      pendingScrollRatioRef.current = null;
      requestAnimationFrame(() => {
        if (!contentRef.current) return;
        const maxScroll = Math.max(0, contentRef.current.scrollHeight - contentRef.current.clientHeight);
        contentRef.current.scrollTop = Math.round(maxScroll * targetRatio);
        setScrollRatio(targetRatio);
      });
    } else {
      el.scrollTop = 0;
      setScrollRatio(0);
    }
  }, [chapterIdx, book]);

  const handleScroll = useCallback(() => {
    const el = contentRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 1;
    setScrollRatio(ratio);
    if (bookKey) {
      saveBookProgress(bookKey, { chapterIdx, scrollRatio: ratio });
    }
  }, [bookKey, chapterIdx]);

  useEffect(() => {
    if (bookKey && book) {
      saveBookProgress(bookKey, { chapterIdx, scrollRatio });
    }
  }, [bookKey, book, chapterIdx, scrollRatio]);

  const total = book?.chapters.length ?? 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight' && e.altKey) {
        setChapterIdx((i) => Math.min(Math.max(0, total - 1), i + 1));
      } else if (e.key === 'ArrowLeft' && e.altKey) {
        setChapterIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, total, onClose]);

  const filteredChapters = useMemo(() => {
    if (!book) return [];
    const q = tocQuery.trim().toLowerCase();
    if (!q) return book.chapters;
    return book.chapters.filter((ch) => cleanChapterTitle(ch.title).toLowerCase().includes(q));
  }, [book, tocQuery]);

  if (!open) return null;

  const chapter = book?.chapters[chapterIdx] ?? null;
  const prevChapter = chapterIdx > 0 ? book?.chapters[chapterIdx - 1] ?? null : null;
  const nextChapter = chapterIdx < total - 1 ? book?.chapters[chapterIdx + 1] ?? null : null;
  const overallProgress =
    total > 0 ? Math.min(100, Math.max(1, Math.round(((chapterIdx + scrollRatio) / total) * 100))) : 0;
  const readingMins = chapter ? estimateReadingMinutes(chapter.html) : 0;

  return (
    <div className="pptx-backdrop epub-backdrop" role="dialog" aria-modal="true" aria-label="EPUB Reader">
      <div className={`pptx-shell epub-shell is-${theme}`}>
        <header className="pptx-toolbar epub-toolbar">
          <div className="pptx-brand epub-brand">
            <button
              type="button"
              className={`epub-icon-btn ${showToc ? 'is-active' : ''}`}
              onClick={() => setShowToc((v) => !v)}
              title={tr(language, { ro: 'Cuprins', en: 'Table of contents', it: 'Indice' })}
              aria-label={tr(language, { ro: 'Cuprins', en: 'Table of contents', it: 'Indice' })}
            >
              <PanelLeft size={16} />
            </button>
            <div className="epub-title-stack">
              <span className="epub-book-title" title={book?.title || source?.name}>
                {book?.title || source?.name || 'E-Book (.epub)'}
              </span>
              {book?.author && <span className="epub-book-author">{book.author}</span>}
            </div>
          </div>

          <div className="epub-controls">
            <div className="epub-pill-group" role="group" aria-label="Font size">
              <button
                type="button"
                className="epub-seg-btn"
                onClick={() => setFontSize((s) => Math.max(13, s - 1))}
                title="A-"
                aria-label="Decrease font size"
              >
                <Minus size={13} />
              </button>
              <span className="epub-font-val">{fontSize}</span>
              <button
                type="button"
                className="epub-seg-btn"
                onClick={() => setFontSize((s) => Math.min(28, s + 1))}
                title="A+"
                aria-label="Increase font size"
              >
                <Plus size={13} />
              </button>
            </div>

            <div className="epub-pill-group" role="group" aria-label="Typography">
              <button
                type="button"
                className={`epub-seg-btn ${serif ? 'is-active' : ''}`}
                onClick={() => setSerif(true)}
                title="Serif"
              >
                Serif
              </button>
              <button
                type="button"
                className={`epub-seg-btn ${!serif ? 'is-active' : ''}`}
                onClick={() => setSerif(false)}
                title="Sans-serif"
              >
                Sans
              </button>
            </div>

            <div className="epub-pill-group" role="group" aria-label="Text alignment">
              <button
                type="button"
                className={`epub-seg-btn ${align === 'left' ? 'is-active' : ''}`}
                onClick={() => setAlign('left')}
                title={tr(language, { ro: 'Aliniere stânga', en: 'Align left', it: 'Allinea a sinistra' })}
                aria-label="Align left"
              >
                <AlignLeft size={14} />
              </button>
              <button
                type="button"
                className={`epub-seg-btn ${align === 'center' ? 'is-active' : ''}`}
                onClick={() => setAlign('center')}
                title={tr(language, { ro: 'Centrat (ideal pentru poezii)', en: 'Centered (great for poetry)', it: 'Centrato (ideale per poesie)' })}
                aria-label="Align center"
              >
                <AlignCenter size={14} />
              </button>
              <button
                type="button"
                className={`epub-seg-btn ${align === 'justify' ? 'is-active' : ''}`}
                onClick={() => setAlign('justify')}
                title={tr(language, { ro: 'Aliniere stânga-dreapta', en: 'Justify', it: 'Giustificato' })}
                aria-label="Justify"
              >
                <AlignJustify size={14} />
              </button>
            </div>

            <div className="epub-theme-dots" role="group" aria-label="Reader theme">
              {(['night', 'sepia', 'paper'] as ReaderTheme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`epub-theme-dot is-${t} ${theme === t ? 'is-active' : ''}`}
                  onClick={() => setTheme(t)}
                  title={
                    t === 'night'
                      ? tr(language, { ro: 'Noapte', en: 'Night', it: 'Notte' })
                      : t === 'sepia'
                        ? 'Sepia'
                        : tr(language, { ro: 'Hârtie', en: 'Paper', it: 'Carta' })
                  }
                  aria-label={t}
                />
              ))}
            </div>

            <div className="epub-divider" />

            {onOpenCatalog && (
              <button
                type="button"
                className="epub-icon-btn"
                onClick={onOpenCatalog}
                title={tr(language, { ro: 'Catalog E-Books', en: 'E-Books Catalog', it: 'Catalogo E-Books' })}
                aria-label={tr(language, { ro: 'Catalog E-Books', en: 'E-Books Catalog', it: 'Catalogo E-Books' })}
              >
                <Library size={15} />
              </button>
            )}
            <button
              type="button"
              className="epub-icon-btn"
              onClick={onOpenAnother}
              title={tr(language, { ro: 'Deschide .epub local', en: 'Open local .epub', it: 'Apri .epub locale' })}
              aria-label={tr(language, { ro: 'Deschide .epub local', en: 'Open local .epub', it: 'Apri .epub locale' })}
            >
              <FolderOpen size={15} />
            </button>
            <button
              type="button"
              className="epub-icon-btn epub-close-btn"
              onClick={onClose}
              title={tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="epub-progress-track" aria-hidden="true">
          <div className="epub-progress-fill" style={{ width: `${overallProgress}%` }} />
        </div>

        <div className="pptx-workspace epub-workspace">
          {showToc && book && book.chapters.length > 0 && (
            <aside className="pptx-sidebar epub-toc">
              <div className="epub-toc-head">
                <span>{tr(language, { ro: 'Cuprins', en: 'Contents', it: 'Indice' })}</span>
                <span className="epub-toc-count">{book.chapters.length}</span>
              </div>

              {book.chapters.length > 8 && (
                <div className="epub-toc-search">
                  <Search size={13} />
                  <input
                    value={tocQuery}
                    onChange={(e) => setTocQuery(e.target.value)}
                    placeholder={tr(language, { ro: 'Filtrează capitole…', en: 'Filter chapters…', it: 'Filtra capitoli…' })}
                  />
                </div>
              )}

              <div className="epub-toc-list">
                {filteredChapters.map((ch) => (
                  <button
                    key={ch.index}
                    type="button"
                    className={`epub-toc-item ${ch.index === chapterIdx ? 'is-active' : ''}`}
                    onClick={() => setChapterIdx(ch.index)}
                  >
                    <span className="epub-toc-num">{ch.index + 1}</span>
                    <span className="epub-toc-title">{cleanChapterTitle(ch.title)}</span>
                  </button>
                ))}
              </div>
            </aside>
          )}

          <main ref={contentRef} onScroll={handleScroll} className={`epub-reader-body is-${theme}`}>
            {loading && (
              <div className="pptx-empty epub-empty">
                <BookOpen size={26} />
                <span>{tr(language, { ro: 'Se încarcă cartea…', en: 'Loading book…', it: 'Caricamento libro…' })}</span>
              </div>
            )}
            {!loading && error && <div className="pptx-empty epub-empty">{error}</div>}
            {!loading && !error && chapter && (
              <div className="epub-page-wrap">
                <div className="epub-chapter-meta">
                  <span>
                    {tr(language, {
                      ro: `Capitolul ${chapterIdx + 1} din ${total}`,
                      en: `Chapter ${chapterIdx + 1} of ${total}`,
                      it: `Capitolo ${chapterIdx + 1} di ${total}`,
                    })}
                  </span>
                  <span>
                    ~{readingMins} min · {overallProgress}%
                  </span>
                </div>

                <article
                  className={`epub-article ${serif ? 'is-serif' : 'is-sans'} is-align-${align}`}
                  style={{ fontSize: `${fontSize}px` }}
                  dangerouslySetInnerHTML={{ __html: chapter.html }}
                />

                {total > 1 && (
                  <nav className="epub-footer-nav" aria-label="Chapter navigation">
                    <button
                      type="button"
                      className="epub-nav-card"
                      disabled={!prevChapter}
                      onClick={() => setChapterIdx((i) => Math.max(0, i - 1))}
                    >
                      <ChevronLeft size={16} />
                      <div className="epub-nav-text">
                        <small>{tr(language, { ro: 'Anterior', en: 'Previous', it: 'Precedente' })}</small>
                        <strong>{prevChapter ? cleanChapterTitle(prevChapter.title) : '—'}</strong>
                      </div>
                    </button>

                    <span className="epub-nav-counter">
                      {chapterIdx + 1} / {total}
                    </span>

                    <button
                      type="button"
                      className="epub-nav-card is-next"
                      disabled={!nextChapter}
                      onClick={() => setChapterIdx((i) => Math.min(total - 1, i + 1))}
                    >
                      <div className="epub-nav-text">
                        <small>{tr(language, { ro: 'Următor', en: 'Next', it: 'Successivo' })}</small>
                        <strong>{nextChapter ? cleanChapterTitle(nextChapter.title) : '—'}</strong>
                      </div>
                      <ChevronRight size={16} />
                    </button>
                  </nav>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
