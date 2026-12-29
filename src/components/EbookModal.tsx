import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { SapiraInterfaceMode, SapiraLanguage } from '../utils/i18n';
import {
  downloadGutendexEpub,
  GUTENBERG_SITE_URL,
  type GutendexBook,
  type GutendexLanguage,
  type GutendexSort,
} from '../utils/gutendex';
import { AUDIO_SOURCE_ADAPTERS } from '../plugins/sourceRegistry';
import type { EpubDocumentSource } from './EpubReaderModal';

interface EbookModalProps {
  open: boolean;
  language: SapiraLanguage;
  interfaceMode?: SapiraInterfaceMode;
  onToggleInterfaceMode?: () => void;
  hasActiveEpub?: boolean;
  onReturnToReader?: () => void;
  onClose: () => void;
  onOpenEpub: (source: EpubDocumentSource) => void;
}

type SearchStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

const LANGUAGE_CHIPS: ReadonlyArray<{ id: GutendexLanguage; label: { ro: string; en: string; it: string } }> = [
  { id: 'all', label: { ro: 'Toate', en: 'All', it: 'Tutte' } },
  { id: 'ro', label: { ro: 'Română', en: 'Romanian', it: 'Rumeno' } },
  { id: 'en', label: { ro: 'English', en: 'English', it: 'Inglese' } },
  { id: 'it', label: { ro: 'Italiano', en: 'Italian', it: 'Italiano' } },
  { id: 'fr', label: { ro: 'Français', en: 'French', it: 'Francese' } },
  { id: 'de', label: { ro: 'Deutsch', en: 'German', it: 'Tedesco' } },
];

export function EbookModal({
  open,
  language,
  interfaceMode = 'classic',
  onToggleInterfaceMode,
  hasActiveEpub = false,
  onReturnToReader,
  onClose,
  onOpenEpub,
}: EbookModalProps) {
  const [bookLang, setBookLang] = useState<GutendexLanguage>('all');
  const [sortMode, setSortMode] = useState<GutendexSort>('popular');
  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
  const [retryTick, setRetryTick] = useState(0);
  const [books, setBooks] = useState<GutendexBook[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [status, setStatus] = useState<SearchStatus>('idle');
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [failedCovers, setFailedCovers] = useState<Record<number, boolean>>({});
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    loadMoreAbortRef.current?.abort();
    loadMoreAbortRef.current = null;
    const controller = new AbortController();
    setStatus('loading');
    setLoadingMore(false);
    setLoadMoreError(false);
    setOpenError(null);
    setPage(1);
    setHasMore(false);

    AUDIO_SOURCE_ADAPTERS.gutendex
      .search({
        search: query,
        language: bookLang,
        sort: sortMode,
        page: 1,
        signal: controller.signal,
      })
      .then((response) => {
        if (controller.signal.aborted) return;
        setFailedCovers({});
        setBooks(response.results);
        setPage(1);
        setHasMore(response.hasMore);
        setStatus(response.results.length ? 'ready' : 'empty');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error as Error)?.name === 'AbortError') return;
        setStatus('error');
      });

    return () => {
      controller.abort();
      loadMoreAbortRef.current?.abort();
    };
  }, [open, query, bookLang, sortMode, retryTick]);

  if (!open) return null;

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setQuery(queryDraft.trim());
  };

  const handleLoadMore = () => {
    if (loadingMore || !hasMore) return;
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;
    const nextPage = page + 1;
    setLoadingMore(true);
    setLoadMoreError(false);

    AUDIO_SOURCE_ADAPTERS.gutendex
      .search({
        search: query,
        language: bookLang,
        sort: sortMode,
        page: nextPage,
        signal: controller.signal,
      })
      .then((response) => {
        if (controller.signal.aborted) return;
        setBooks((prev) => {
          const seen = new Set(prev.map((b) => b.id));
          const fresh = response.results.filter((b) => !seen.has(b.id));
          return [...prev, ...fresh];
        });
        setPage(nextPage);
        setHasMore(response.hasMore);
        setLoadingMore(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error as Error)?.name === 'AbortError') return;
        setLoadingMore(false);
        setLoadMoreError(true);
      });
  };

  const handleReadBook = async (book: GutendexBook) => {
    if (openingId !== null || !book.epubUrl) return;
    setOpeningId(book.id);
    setOpenError(null);
    try {
      const downloaded = await downloadGutendexEpub(book);
      onOpenEpub({
        name: downloaded.name,
        path: `gutendex:${book.id}`,
        data: downloaded.data,
      });
      onClose();
    } catch {
      setOpenError(
        language === 'ro'
          ? `Nu am putut descărca EPUB-ul pentru „${book.title}”. Încearcă linkul sursă Gutenberg.`
          : language === 'it'
            ? `Impossibile scaricare l'EPUB per "${book.title}". Prova il link sorgente Gutenberg.`
            : `Could not download the EPUB for "${book.title}". Try the Gutenberg source link.`
      );
    } finally {
      setOpeningId(null);
    }
  };

  const copyMap = {
    ro: {
      title: 'Biblioteca de cărți',
      subtitle: 'Project Gutenberg · Catalog online Gutendex',
      backToReader: 'Înapoi la lectură',
      placeholder: 'Caută titlu sau autor (ex. Austen, Verne, Shakespeare)…',
      search: 'Caută',
      clear: 'Resetează filtrele',
      popular: 'Populare',
      catalog: 'Ordine catalog',
      loading: 'Se încarcă titlurile din Project Gutenberg…',
      empty: 'Nu există titluri pentru filtrele alese.',
      error: 'Catalogul Gutendex nu este disponibil momentan. Verifică conexiunea și reîncearcă.',
      retry: 'Încearcă din nou',
      read: 'Citește',
      noEpub: 'Fără EPUB',
      opening: 'Se descarcă…',
      openSource: 'Sursă',
      downloads: 'descărcări',
      licenseNote: 'Titluri furnizate prin Gutendex / Project Gutenberg. Disponibilitatea și drepturile pot varia în funcție de jurisdicție.',
      loadMore: 'Încarcă mai multe',
      loadingMore: 'Se încarcă…',
      loadMoreError: 'Nu am putut încărca pagina următoare. Reîncearcă.',
    },
    en: {
      title: 'Books Library',
      subtitle: 'Project Gutenberg · Online Gutendex Catalog',
      backToReader: 'Back to reader',
      placeholder: 'Search title or author (e.g. Austen, Verne, Shakespeare)…',
      search: 'Search',
      clear: 'Reset filters',
      popular: 'Popular',
      catalog: 'Catalog order',
      loading: 'Loading titles from Project Gutenberg…',
      empty: 'No titles match the selected filters.',
      error: 'The Gutendex catalog is currently unavailable. Check your connection and try again.',
      retry: 'Try again',
      read: 'Read',
      noEpub: 'No EPUB',
      opening: 'Downloading…',
      openSource: 'Source',
      downloads: 'downloads',
      licenseNote: 'Titles provided via Gutendex / Project Gutenberg. Availability and copyright status may vary by jurisdiction.',
      loadMore: 'Load more',
      loadingMore: 'Loading…',
      loadMoreError: 'Could not load the next page. Try again.',
    },
    it: {
      title: 'Biblioteca di libri',
      subtitle: 'Project Gutenberg · Catalogo online Gutendex',
      backToReader: 'Torna alla lettura',
      placeholder: 'Cerca titolo o autore (es. Dante, Verne, Shakespeare)…',
      search: 'Cerca',
      clear: 'Ripristina filtri',
      popular: 'Popolari',
      catalog: 'Ordine catalogo',
      loading: 'Caricamento titoli da Project Gutenberg…',
      empty: 'Nessun titolo trovato per i filtri selezionati.',
      error: 'Il catalogo Gutendex non è disponibile al momento. Controlla la connessione e riprova.',
      retry: 'Riprova',
      read: 'Leggi',
      noEpub: 'Nessun EPUB',
      opening: 'Download…',
      openSource: 'Sorgente',
      downloads: 'download',
      licenseNote: 'Titoli forniti tramite Gutendex / Project Gutenberg. Disponibilità e diritti possono variare in base alla giurisdizione.',
      loadMore: 'Mostra di più',
      loadingMore: 'Caricamento…',
      loadMoreError: 'Impossibile caricare altri titoli. Riprova.',
    },
  };
  const copy = language === 'ro' ? copyMap.ro : language === 'it' ? copyMap.it : copyMap.en;

  return (
    <div className="docv-backdrop" role="dialog" aria-modal="true" aria-label={copy.title}>
      <div className="docv-shell" data-interface={interfaceMode}>
        {/* Top Bar */}
        <header className="docv-bar">
          <div className="docv-brand">
            <BookOpen size={18} style={{ color: 'var(--dv-accent)' }} />
            <span>SAPIRA</span>
          </div>
          <span className="docv-tag">CATALOG</span>
          <div className="docv-docmeta">
            <strong>{copy.title}</strong>
            <small>{copy.subtitle}</small>
          </div>
          <div className="docv-actions">
            {hasActiveEpub && onReturnToReader && (
              <button type="button" className="docv-btn is-outline" onClick={onReturnToReader}>
                {copy.backToReader}
              </button>
            )}
            {onToggleInterfaceMode && (
              <button type="button" className="docv-btn is-outline" onClick={onToggleInterfaceMode}>
                {interfaceMode === 'pure' ? 'Pure' : 'Classic'}
              </button>
            )}
            <button
              type="button"
              className="docv-btn is-icon"
              onClick={onClose}
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        {/* Scrollable Editorial Catalog */}
        <div className="docv-catalog-scroll">
          <div className="docv-catalog-inner">
            <div className="docv-catalog-head">
              <div>
                <h1>{copy.title}</h1>
                <p>{copy.subtitle}</p>
              </div>
            </div>

            <div className="docv-catalog-filters">
              {LANGUAGE_CHIPS.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className="docv-btn is-outline"
                  aria-pressed={bookLang === chip.id}
                  onClick={() => {
                    if (chip.id === bookLang) return;
                    setBooks([]);
                    setBookLang(chip.id);
                  }}
                >
                  {language === 'ro' ? chip.label.ro : language === 'it' ? chip.label.it : chip.label.en}
                </button>
              ))}

              <div style={{ flex: 1 }} />

              <select
                className="docv-select"
                aria-label="Sort"
                value={sortMode}
                onChange={(e) => {
                  const next = e.target.value as GutendexSort;
                  if (next === sortMode) return;
                  setBooks([]);
                  setSortMode(next);
                }}
              >
                <option value="popular">{copy.popular}</option>
                <option value="ascending">{copy.catalog}</option>
              </select>
            </div>

            <form className="docv-catalog-search" onSubmit={submitSearch}>
              <input
                type="search"
                className="docv-input"
                value={queryDraft}
                onChange={(e) => setQueryDraft(e.target.value)}
                placeholder={copy.placeholder}
                aria-label={copy.placeholder}
              />
              {query && (
                <button
                  type="button"
                  className="docv-btn is-outline"
                  onClick={() => {
                    setQueryDraft('');
                    setQuery('');
                  }}
                >
                  {copy.clear}
                </button>
              )}
              <button type="submit" className="docv-btn is-primary" disabled={status === 'loading'}>
                <Search size={14} />
                <span>{copy.search}</span>
              </button>
            </form>

            <p className="docv-catalog-notice">
              {copy.licenseNote}{' '}
              <a href={GUTENBERG_SITE_URL} target="_blank" rel="noopener noreferrer">
                gutenberg.org ↗
              </a>
            </p>

            {openError && (
              <div className="docv-state-box is-error" role="alert" style={{ marginBottom: 16, padding: 14 }}>
                <span>{openError}</span>
              </div>
            )}

            {status === 'loading' && (
              <div className="docv-state-box" role="status">
                <Loader2 size={22} className="spin" />
                <span>{copy.loading}</span>
              </div>
            )}

            {status === 'empty' && (
              <div className="docv-state-box">
                <span>{copy.empty}</span>
                {(bookLang !== 'all' || query) && (
                  <button
                    type="button"
                    className="docv-btn is-outline"
                    onClick={() => {
                      setBookLang('all');
                      setQueryDraft('');
                      setQuery('');
                    }}
                  >
                    {copy.clear}
                  </button>
                )}
              </div>
            )}

            {status === 'error' && (
              <div className="docv-state-box is-error" role="alert">
                <span>{copy.error}</span>
                <button
                  type="button"
                  className="docv-btn is-outline"
                  onClick={() => setRetryTick((t) => t + 1)}
                >
                  <RefreshCw size={14} />
                  <span>{copy.retry}</span>
                </button>
              </div>
            )}

            {status === 'ready' && books.length > 0 && (
              <div className="docv-books-grid">
                {books.map((book) => {
                  const isOpening = openingId === book.id;
                  const canRead = Boolean(book.epubUrl);
                  return (
                    <article className="docv-book-card" key={`gutendex-${book.id}`}>
                      <button
                        type="button"
                        className="docv-book-cover"
                        onClick={() => void handleReadBook(book)}
                        disabled={!canRead || openingId !== null}
                        aria-label={`${copy.read}: ${book.title}`}
                      >
                        {book.coverUrl && !failedCovers[book.id] ? (
                          <img
                            src={book.coverUrl}
                            alt={book.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedCovers((prev) =>
                                prev[book.id] ? prev : { ...prev, [book.id]: true }
                              )
                            }
                          />
                        ) : (
                          <div className="docv-book-cover-fallback">
                            <BookOpen size={18} style={{ color: 'var(--dv-accent)' }} />
                            <strong>{book.title}</strong>
                          </div>
                        )}
                      </button>

                      <div className="docv-book-info">
                        <h2 title={book.title}>{book.title}</h2>
                        <div className="docv-book-author" title={book.author}>
                          {book.author}
                        </div>
                        <div className="docv-book-meta">
                          {book.languages.map((l) => l.toUpperCase()).join(', ')} ·{' '}
                          <Download size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                          {book.downloadCount.toLocaleString()} {copy.downloads}
                        </div>

                        <div className="docv-book-actions">
                          {canRead ? (
                            <button
                              type="button"
                              className="docv-btn is-primary"
                              disabled={openingId !== null}
                              onClick={() => void handleReadBook(book)}
                            >
                              {isOpening ? (
                                <>
                                  <Loader2 size={13} className="spin" />
                                  <span>{copy.opening}</span>
                                </>
                              ) : (
                                <>
                                  <BookOpen size={13} />
                                  <span>{copy.read}</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="docv-muted">{copy.noEpub}</span>
                          )}

                          <a
                            className="docv-book-link"
                            href={book.pageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <span>{copy.openSource}</span>
                            <ExternalLink size={12} />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {status === 'ready' && hasMore && (
              <div className="docv-loadmore-wrap">
                {loadMoreError && <span className="docv-muted">{copy.loadMoreError}</span>}
                <button
                  type="button"
                  className="docv-btn is-outline"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? copy.loadingMore : copy.loadMore}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
