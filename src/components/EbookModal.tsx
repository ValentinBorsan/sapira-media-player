import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { SapiraLanguage } from '../utils/i18n';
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

export function EbookModal({ open, language, onClose, onOpenEpub }: EbookModalProps) {
  const [bookLang, setBookLang] = useState<GutendexLanguage>('all');
  const [sortMode, setSortMode] = useState<GutendexSort>('popular');
  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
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
  }, [open, query, bookLang, sortMode]);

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
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...response.results.filter((item) => !seen.has(item.id))];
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
    if (openingId !== null) return;
    setOpeningId(book.id);
    setOpenError(null);
    try {
      const epub = await downloadGutendexEpub(book);
      onOpenEpub(epub);
      onClose();
    } catch (err) {
      setOpenError(
        err instanceof Error
          ? err.message
          : language === 'ro'
            ? 'Nu am putut descărca fișierul EPUB.'
            : language === 'it'
              ? 'Impossibile scaricare il file EPUB.'
              : 'Could not download EPUB file.'
      );
    } finally {
      setOpeningId(null);
    }
  };

  const copy = {
    ro: {
      title: 'E-Books (Gutendex)',
      subtitle: 'Cărți EPUB gratuite din domeniul public — Project Gutenberg',
      placeholder: 'Caută titlu sau autor (ex. Eminescu, Verne, Shakespeare)...',
      search: 'Caută',
      clear: 'Resetează',
      popular: 'Cele mai bune',
      catalog: 'Catalog',
      loading: 'Se încarcă cărțile din Project Gutenberg…',
      empty: 'Nu am găsit cărți. Încearcă alți termeni sau schimbă limba.',
      error: 'Catalogul Gutendex nu este disponibil acum. Verifică internetul și reîncearcă.',
      read: 'Citește',
      opening: 'Se descarcă…',
      openSource: 'Gutenberg',
      downloads: 'descărcări',
      licenseNote: 'Cărți gratuite din domeniul public oferite prin Gutendex / Project Gutenberg.',
      loadMore: 'Vezi mai multe',
      loadingMore: 'Se încarcă…',
      loadMoreError: 'Nu am putut încărca mai multe cărți. Reîncearcă.',
    },
    en: {
      title: 'E-Books (Gutendex)',
      subtitle: 'Free Public Domain EPUB books — Project Gutenberg',
      placeholder: 'Search title or author (e.g. Austen, Verne, Shakespeare)...',
      search: 'Search',
      clear: 'Reset',
      popular: 'Best',
      catalog: 'Catalog',
      loading: 'Loading Project Gutenberg books…',
      empty: 'No books found. Try different terms or change language.',
      error: 'The Gutendex catalog is unavailable right now. Check your connection and retry.',
      read: 'Read',
      opening: 'Downloading…',
      openSource: 'Gutenberg',
      downloads: 'downloads',
      licenseNote: 'Free Public Domain books provided via Gutendex / Project Gutenberg.',
      loadMore: 'Load more',
      loadingMore: 'Loading…',
      loadMoreError: 'Could not load more books. Try again.',
    },
    it: {
      title: 'E-Books (Gutendex)',
      subtitle: 'Libri EPUB gratuiti di pubblico dominio — Project Gutenberg',
      placeholder: 'Cerca titolo o autore (es. Dante, Verne, Shakespeare)...',
      search: 'Cerca',
      clear: 'Ripristina',
      popular: 'Migliori',
      catalog: 'Catalogo',
      loading: 'Caricamento libri da Project Gutenberg…',
      empty: 'Nessun libro trovato. Prova altri termini o cambia lingua.',
      error: 'Il catalogo Gutendex non è disponibile. Controlla la connessione e riprova.',
      read: 'Leggi',
      opening: 'Download…',
      openSource: 'Gutenberg',
      downloads: 'download',
      licenseNote: 'Libri gratuiti di pubblico dominio tramite Gutendex / Project Gutenberg.',
      loadMore: 'Mostra di più',
      loadingMore: 'Caricamento…',
      loadMoreError: 'Impossibile caricare altri libri. Riprova.',
    },
  }[language];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal openverse-modal ebook-modal"
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="openverse-header">
          <div className="openverse-brand-icon"><BookOpen size={20} /></div>
          <div className="openverse-heading">
            <h2>{copy.title}</h2>
            <p>{copy.subtitle}</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={19} />
          </button>
        </header>

        <div className="openverse-body">
          <div className="openverse-toolbar">
            <div className="openverse-tabs ebook-lang-chips" role="tablist" aria-label="Language">
              {LANGUAGE_CHIPS.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={bookLang === chip.id}
                  className={bookLang === chip.id ? 'is-active' : ''}
                  onClick={() => {
                    if (chip.id === bookLang) return;
                    setBooks([]);
                    setBookLang(chip.id);
                  }}
                >
                  {chip.label[language]}
                </button>
              ))}
            </div>

            <div className="openverse-filters" role="group" aria-label={copy.popular}>
              <button
                type="button"
                className={sortMode === 'popular' ? 'is-active' : ''}
                onClick={() => {
                  if (sortMode === 'popular') return;
                  setBooks([]);
                  setSortMode('popular');
                }}
              >
                <Sparkles size={14} />
                {copy.popular}
              </button>
              <button
                type="button"
                className={sortMode === 'ascending' ? 'is-active' : ''}
                onClick={() => {
                  if (sortMode === 'ascending') return;
                  setBooks([]);
                  setSortMode('ascending');
                }}
              >
                {copy.catalog}
              </button>
            </div>
          </div>

          <form className="openverse-search" onSubmit={submitSearch}>
            <Search size={18} aria-hidden="true" />
            <input
              value={queryDraft}
              onChange={(event) => setQueryDraft(event.target.value)}
              placeholder={copy.placeholder}
            />
            {query && (
              <button
                type="button"
                className="ebook-clear-btn"
                onClick={() => {
                  setQueryDraft('');
                  setQuery('');
                }}
              >
                {copy.clear}
              </button>
            )}
            <button type="submit" disabled={status === 'loading'}>
              {copy.search}
            </button>
          </form>

          <p className="openverse-license-note">
            {copy.licenseNote}{' '}
            <a href={GUTENBERG_SITE_URL} target="_blank" rel="noopener noreferrer">
              gutenberg.org
            </a>
          </p>

          {openError && <div className="ebook-inline-error">{openError}</div>}

          {status === 'loading' && <div className="openverse-state">{copy.loading}</div>}
          {status === 'empty' && <div className="openverse-state">{copy.empty}</div>}
          {status === 'error' && <div className="openverse-state is-error">{copy.error}</div>}

          {status === 'ready' && books.length > 0 && (
            <div className="openverse-results ebook-results">
              {books.map((book) => {
                const isOpening = openingId === book.id;
                return (
                  <article className="openverse-card ebook-card" key={`gutendex-${book.id}`}>
                    <button
                      type="button"
                      className="ebook-cover"
                      onClick={() => void handleReadBook(book)}
                      disabled={openingId !== null}
                      aria-label={`${copy.read}: ${book.title}`}
                    >
                      {book.coverUrl && !failedCovers[book.id] ? (
                        <img
                          src={book.coverUrl}
                          alt={book.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedCovers((prev) => (prev[book.id] ? prev : { ...prev, [book.id]: true }))
                          }
                        />
                      ) : (
                        <BookOpen size={24} />
                      )}
                    </button>
                    <div className="openverse-card-content">
                      <strong title={book.title}>{book.title}</strong>
                      <span title={book.author}>{book.author}</span>
                      <span>
                        {book.languages.map((l) => l.toUpperCase()).join(', ')} ·{' '}
                        <Download size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                        {book.downloadCount.toLocaleString()} {copy.downloads}
                      </span>
                      {book.summary && (
                        <p className="ebook-summary" title={book.summary}>
                          {book.summary}
                        </p>
                      )}
                      <div className="openverse-card-actions">
                        <button
                          type="button"
                          className="library-btn primary"
                          disabled={openingId !== null}
                          onClick={() => void handleReadBook(book)}
                        >
                          {isOpening ? (
                            <>
                              <Loader2 size={13} className="spin" />
                              {copy.opening}
                            </>
                          ) : (
                            <>
                              <BookOpen size={13} />
                              {copy.read}
                            </>
                          )}
                        </button>
                        <a
                          className="library-btn"
                          href={book.pageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink size={13} />
                          {copy.openSource}
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {status === 'ready' && hasMore && (
            <div className="openverse-load-more">
              {loadMoreError && <span className="openverse-load-more-error">{copy.loadMoreError}</span>}
              <button
                type="button"
                className="openverse-load-more-btn"
                onClick={handleLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? copy.loadingMore : copy.loadMore}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
