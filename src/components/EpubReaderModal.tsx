import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Minus,
  PanelLeft,
  Plus,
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
  onClose: () => void;
}

type ReaderTheme = 'night' | 'sepia' | 'paper';

export function EpubReaderModal({
  open,
  source,
  language,
  onOpenAnother,
  onClose,
}: EpubReaderModalProps) {
  const [book, setBook] = useState<ParsedEpub | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [showToc, setShowToc] = useState(true);
  const [theme, setTheme] = useState<ReaderTheme>('night');
  const [fontSize, setFontSize] = useState(18);
  const [serif, setSerif] = useState(true);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !source) return;
    let cancelled = false;
    let active: ParsedEpub | null = null;
    setLoading(true);
    setError(null);
    setChapterIdx(0);

    parseEpubBuffer(source.data, source.name)
      .then((doc) => {
        if (cancelled) {
          doc.dispose();
          return;
        }
        active = doc;
        setBook(doc);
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
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [chapterIdx]);

  const total = book?.chapters.length ?? 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && e.altKey) {
        setChapterIdx((i) => Math.min(Math.max(0, total - 1), i + 1));
      } else if (e.key === 'ArrowLeft' && e.altKey) {
        setChapterIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, total, onClose]);

  if (!open) return null;

  const chapter = book?.chapters[chapterIdx] ?? null;

  return (
    <div className="pptx-backdrop" role="dialog" aria-modal="true" aria-label="EPUB Reader">
      <div className={`pptx-shell epub-shell is-${theme}`}>
        <header className="pptx-toolbar">
          <div className="pptx-brand">
            <BookOpen size={17} />
            <span className="pptx-doc-name" title={book?.title || source?.name}>
              {book?.title || source?.name || 'E-Book (.epub)'}
            </span>
            {book?.author && (
              <span style={{ fontSize: 12, color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                · {book.author}
              </span>
            )}
          </div>

          <div className="pptx-actions">
            <button
              type="button"
              className={`drawer-chip-btn ${showToc ? 'accent' : ''}`}
              onClick={() => setShowToc((v) => !v)}
              title={tr(language, { ro: 'Cuprins', en: 'Chapters', it: 'Capitoli' })}
            >
              <PanelLeft size={14} />
            </button>

            <button
              type="button"
              className="drawer-chip-btn"
              onClick={() => setFontSize((s) => Math.max(13, s - 1))}
              title="A-"
            >
              <Minus size={13} />
            </button>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-dim)' }}>
              {fontSize}px
            </span>
            <button
              type="button"
              className="drawer-chip-btn"
              onClick={() => setFontSize((s) => Math.min(28, s + 1))}
              title="A+"
            >
              <Plus size={13} />
            </button>

            <button
              type="button"
              className={`drawer-chip-btn ${serif ? 'accent' : ''}`}
              onClick={() => setSerif((v) => !v)}
            >
              {serif ? 'Serif' : 'Sans'}
            </button>

            {(['night', 'sepia', 'paper'] as ReaderTheme[]).map((t) => (
              <button
                key={t}
                type="button"
                className={`drawer-chip-btn ${theme === t ? 'accent' : ''}`}
                onClick={() => setTheme(t)}
              >
                {t === 'night'
                  ? tr(language, { ro: 'Noapte', en: 'Night', it: 'Notte' })
                  : t === 'sepia'
                    ? 'Sepia'
                    : tr(language, { ro: 'Hârtie', en: 'Paper', it: 'Carta' })}
              </button>
            ))}

            <button type="button" className="drawer-chip-btn" onClick={onOpenAnother}>
              <FolderOpen size={14} />
            </button>
            <button type="button" className="drawer-chip-btn" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </header>

        <div className="pptx-workspace">
          {showToc && book && book.chapters.length > 0 && (
            <aside className="pptx-sidebar epub-toc">
              {book.chapters.map((ch) => (
                <button
                  key={ch.index}
                  type="button"
                  className={`epub-toc-item ${ch.index === chapterIdx ? 'is-active' : ''}`}
                  onClick={() => setChapterIdx(ch.index)}
                >
                  <span className="pptx-thumb-num">{ch.index + 1}</span>
                  <span className="epub-toc-title">{ch.title}</span>
                </button>
              ))}
            </aside>
          )}

          <main ref={contentRef} className={`epub-reader-body is-${theme}`}>
            {loading && (
              <div className="pptx-empty">
                {tr(language, { ro: 'Se încarcă cartea…', en: 'Loading book…', it: 'Caricamento libro…' })}
              </div>
            )}
            {!loading && error && <div className="pptx-empty">{error}</div>}
            {!loading && !error && chapter && (
              <article
                className="epub-article"
                style={{
                  fontSize: `${fontSize}px`,
                  fontFamily: serif
                    ? 'Georgia, "Iowan Old Style", "Times New Roman", serif'
                    : '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                }}
                dangerouslySetInnerHTML={{ __html: chapter.html }}
              />
            )}

            {total > 1 && (
              <div className="epub-footer-nav">
                <button
                  type="button"
                  className="drawer-chip-btn"
                  disabled={chapterIdx <= 0}
                  onClick={() => setChapterIdx((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft size={14} />
                  <span>{tr(language, { ro: 'Capitol anterior', en: 'Previous chapter', it: 'Capitolo precedente' })}</span>
                </button>
                <span className="pptx-nav-pill">
                  {chapterIdx + 1} / {total}
                </span>
                <button
                  type="button"
                  className="drawer-chip-btn accent"
                  disabled={chapterIdx >= total - 1}
                  onClick={() => setChapterIdx((i) => Math.min(total - 1, i + 1))}
                >
                  <span>{tr(language, { ro: 'Capitol următor', en: 'Next chapter', it: 'Capitolo successivo' })}</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
