import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Clock,
  ExternalLink,
  Headphones,
  ListPlus,
  Loader2,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { LIBRIVOX_CATEGORIES, type LibriVoxBook } from '../plugins/librivoxPlugin';
import { AUDIO_SOURCE_ADAPTERS } from '../plugins/sourceRegistry';
import { formatTime } from '../utils/format';
import { tr, type SapiraLanguage } from '../utils/i18n';
import { getSavedPosition } from '../utils/playbackMemory';
import { StoriesLanguageFilter } from './StoriesLanguageFilter';
import externalCatalog from '../data/externalAudiobooks.json';
import type { PodcastEpisode } from '../utils/podcasts';
import {
  computeRealBookProgress,
  loadAudiobookProgressMap,
} from '../utils/storiesStore';

interface AudiobooksModalProps {
  open: boolean;
  embedded?: boolean;
  language: SapiraLanguage;
  activeStreamUrl?: string | null;
  isPlaying: boolean;
  onClose: () => void;
  onPlayChapter: (
    book: LibriVoxBook,
    chapter: PodcastEpisode,
    allChapters?: PodcastEpisode[],
    chapterIndex?: number
  ) => void;
  onQueueChapter: (book: LibriVoxBook, chapter: PodcastEpisode) => void;
}

const SAVED_BOOKS_KEY = 'sapira.librivox.saved.v1';
type AudiobookSource = 'librivox' | 'liberliber' | 'cartiaudio';
type ExternalAudiobook = { source: 'liberliber' | 'cartiaudio'; title: string; author: string; url: string };
const EXTERNAL_BOOKS = externalCatalog as ExternalAudiobook[];

function foldSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function openExternalAudiobook(book: ExternalAudiobook): void {
  try {
    const url = new URL(book.url);
    const expectedHost = book.source === 'liberliber' ? 'liberliber.it' : 'cartiaudio.eu';
    if (url.protocol !== 'https:' || ![expectedHost, `www.${expectedHost}`].includes(url.hostname)) return;
    window.open(url.href, '_blank', 'noopener,noreferrer');
  } catch {
    // Ignore malformed catalog entries.
  }
}

const COVER_PALETTES: Array<[string, string, string]> = [
  ['#1e2952', '#0b1024', '#93c5fd'],
  ['#3b1d4a', '#12091c', '#d8b4fe'],
  ['#133a3a', '#071718', '#5eead4'],
  ['#4a251c', '#180c09', '#fdba74'],
  ['#2a224d', '#0d0b1d', '#a5b4fc'],
  ['#3d1c2e', '#140911', '#fda4af'],
];

function bookPalette(seed: string): [string, string, string] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  }
  return COVER_PALETTES[(h >>> 0) % COVER_PALETTES.length];
}

function loadSavedBooks(): LibriVoxBook[] {
  try {
    const raw = localStorage.getItem(SAVED_BOOKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LibriVoxBook[]) : [];
  } catch {
    return [];
  }
}

function saveSavedBooks(books: LibriVoxBook[]): void {
  try {
    localStorage.setItem(SAVED_BOOKS_KEY, JSON.stringify(books.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

function EditorialBookCover({
  book,
  large = false,
  sourceLabel = 'LIBRIVOX',
}: {
  book: Pick<LibriVoxBook, 'id' | 'title' | 'author' | 'coverUrl'>;
  large?: boolean;
  sourceLabel?: string;
}) {
  const [c1, c2, accent] = bookPalette(book.id + book.title);
  const coverUrl = book.coverUrl;
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const showImage = Boolean(coverUrl && failedCoverUrl !== coverUrl);
  return (
    <div
      className={`ab-cover ${large ? 'is-large' : ''} ${showImage ? 'has-image' : ''}`}
      style={
        {
          '--ab-c1': c1,
          '--ab-c2': c2,
          '--ab-accent': accent,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      {showImage && (
        <img
          className="ab-cover-image"
          src={coverUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedCoverUrl(coverUrl || null)}
        />
      )}
      <span className="ab-cover-spine" />
      <span className="ab-cover-seal">{sourceLabel}</span>
      <strong className="ab-cover-title">{book.title}</strong>
      <span className="ab-cover-author">{book.author}</span>
    </div>
  );
}

export function AudiobooksModal({
  open,
  embedded = false,
  language,
  activeStreamUrl,
  isPlaying,
  onClose,
  onPlayChapter,
  onQueueChapter,
}: AudiobooksModalProps) {
  const [tab, setTab] = useState<'discover' | 'saved'>('discover');
  const [catalogSource, setCatalogSource] = useState<AudiobookSource>('librivox');
  const [externalVisibleCount, setExternalVisibleCount] = useState(36);
  const [savedBooks, setSavedBooks] = useState<LibriVoxBook[]>(() => loadSavedBooks());
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('catalog');
  const [langFilter, setLangFilter] = useState<string>('all');
  const [books, setBooks] = useState<LibriVoxBook[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [lastSearch, setLastSearch] = useState<{ title?: string; genre?: string }>({});

  const [selectedBook, setSelectedBook] = useState<LibriVoxBook | null>(null);
  const [chapters, setChapters] = useState<PodcastEpisode[]>([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [queuedNotice, setQueuedNotice] = useState('');

  const initRef = useRef(false);
  const fetchIdRef = useRef(0);
  const librivoxLanguageRef = useRef('all');

  const savedSet = useMemo(() => new Set(savedBooks.map((b) => b.id)), [savedBooks]);
  const externalMatches = useMemo(() => {
    if (catalogSource === 'librivox') return [];
    const term = foldSearch(query);
    return EXTERNAL_BOOKS.filter((book) =>
      book.source === catalogSource && (!term || foldSearch(`${book.title} ${book.author}`).includes(term))
    );
  }, [catalogSource, query]);

  const toggleSaveBook = useCallback((book: LibriVoxBook) => {
    setSavedBooks((prev) => {
      const exists = prev.some((b) => b.id === book.id);
      const next = exists ? prev.filter((b) => b.id !== book.id) : [book, ...prev];
      saveSavedBooks(next);
      return next;
    });
  }, []);

  const runFetch = useCallback(
    async (opts: { title?: string; genre?: string }, selectedLanguage = langFilter, append = false) => {
      const fetchId = ++fetchIdRef.current;
      setLastSearch(opts);
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setBooks([]);
        setNextOffset(0);
        setHasMore(false);
        setError('');
      }
      setMoreError('');
      try {
        const pageLimit = selectedLanguage === 'all' || selectedLanguage === 'English' ? 60 : 200;
        const maxPages = selectedLanguage === 'all' || selectedLanguage === 'English' ? 1 : 3;
        const collected: LibriVoxBook[] = [];
        let offset = append ? nextOffset : 0;
        let more = false;
        for (let page = 0; page < maxPages; page++) {
          if (page > 0) await new Promise((resolve) => window.setTimeout(resolve, 300));
          if (fetchId !== fetchIdRef.current) return;
          const result = await AUDIO_SOURCE_ADAPTERS.librivox.searchPage({ ...opts, limit: pageLimit, offset });
          if (fetchId !== fetchIdRef.current) return;
          collected.push(...result.books.filter((book) =>
            selectedLanguage === 'all' || book.language.toLowerCase() === selectedLanguage.toLowerCase()
          ));
          offset += pageLimit;
          more = result.rawCount === pageLimit;
          if (!more || collected.length >= 24) break;
        }
        setBooks((previous) => {
          if (!append) return collected;
          const seen = new Set(previous.map((book) => book.id));
          return [...previous, ...collected.filter((book) => !seen.has(book.id))];
        });
        setNextOffset(offset);
        setHasMore(more);
      } catch {
        if (fetchId !== fetchIdRef.current) return;
        const message = tr(language, {
            ro: 'Nu s-a putut accesa catalogul LibriVox. Verifică conexiunea la internet.',
            en: 'Could not reach the LibriVox catalog. Check your internet connection.',
            it: 'Impossibile raggiungere il catalogo LibriVox. Controlla la connessione.',
          });
        if (append) setMoreError(message);
        else setError(message);
      } finally {
        if (fetchId === fetchIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [language, langFilter, nextOffset]
  );

  useEffect(() => {
    if (!open) return;
    if (!initRef.current) {
      initRef.current = true;
      void runFetch({});
    }
  }, [open, runFetch]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (selectedBook) {
          setSelectedBook(null);
          return;
        }
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose, selectedBook]);

  const openBook = useCallback(async (book: LibriVoxBook) => {
    setSelectedBook(book);
    setChapters([]);
    setLoadingChapters(true);
    setQueuedNotice('');
    try {
      const list = await AUDIO_SOURCE_ADAPTERS.librivox.loadItems(book);
      setChapters(list);
    } catch {
      setChapters([]);
    } finally {
      setLoadingChapters(false);
    }
  }, []);

  const visibleBooks = useMemo(() => {
    const base = tab === 'saved' ? savedBooks : books;
    if (langFilter === 'all') return base;
    return base.filter((b) => b.language.toLowerCase() === langFilter.toLowerCase());
  }, [books, langFilter, savedBooks, tab]);

  if (!open && !embedded) return null;

  const progressMap = loadAudiobookProgressMap();
  const selectedBookProgress = selectedBook ? progressMap[selectedBook.id] : undefined;
  const realBookProgress = selectedBook
    ? computeRealBookProgress(chapters, selectedBookProgress)
    : null;
  const resumeChapterIdx =
    selectedBookProgress && chapters.length > 0
      ? Math.max(
          0,
          chapters.findIndex((c) => c.audioUrl === selectedBookProgress.lastChapterUrl)
        )
      : 0;

  const inner = (
    <>
        {/* Header */}
        <div className="ab-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {selectedBook ? (
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedBook(null)}
                aria-label={tr(language, { ro: 'Înapoi', en: 'Back', it: 'Indietro' })}
              >
                <ArrowLeft size={16} />
              </button>
            ) : (
              <div className="ab-header-badge">
                <Headphones size={17} />
              </div>
            )}
            <div>
              <h2 className="ab-heading">
                {selectedBook
                  ? selectedBook.title
                  : tr(language, { ro: 'Cărți audio', en: 'Audiobooks', it: 'Audiolibri' })}
              </h2>
              <p className="library-subtitle">
                {selectedBook
                  ? `${selectedBook.author} · ${selectedBook.language}`
                  : catalogSource === 'librivox'
                    ? tr(language, {
                        ro: 'LibriVox · Cărți audio din domeniul public',
                        en: 'LibriVox · Public domain audiobooks',
                        it: 'LibriVox · Audiolibri di pubblico dominio',
                      })
                    : `${catalogSource === 'liberliber' ? 'Liber Liber' : 'CartiAudio'} · ${tr(language, {
                        ro: 'Deschide titlurile pe site-ul sursei',
                        en: 'Open titles on the source website',
                        it: 'Apri i titoli sul sito della fonte',
                      })}`}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!selectedBook && catalogSource === 'librivox' && (
              <div className="audiolab-segmented">
                <button
                  type="button"
                  className={tab === 'discover' ? 'active' : ''}
                  onClick={() => setTab('discover')}
                >
                  <Sparkles size={12} />
                  <span>{tr(language, { ro: 'Descoperă', en: 'Discover', it: 'Scopri' })}</span>
                </button>
                <button
                  type="button"
                  className={tab === 'saved' ? 'active' : ''}
                  onClick={() => setTab('saved')}
                >
                  <Bookmark size={12} />
                  <span>
                    {tr(language, { ro: 'Favorite', en: 'Favorites', it: 'Preferiti' })}
                    {savedBooks.length > 0 ? ` (${savedBooks.length})` : ''}
                  </span>
                </button>
              </div>
            )}
            {!embedded && (
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {selectedBook ? (
          /* Editorial Book Detail & Chapter List */
          <div className="podcast-detail-body">
            <div className="ab-detail-hero">
              <EditorialBookCover book={selectedBook} large />
              <div className="ab-detail-info">
                <div className="podcast-hero-meta">
                  <span className="library-status-pill active">{selectedBook.language}</span>
                  <span className="library-status-pill">Public Domain</span>
                  {selectedBook.totalTime && (
                    <span className="library-meta" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} /> {selectedBook.totalTime}
                    </span>
                  )}
                  {chapters.length > 0 && (
                    <span className="library-meta">
                      · {chapters.length}{' '}
                      {tr(language, { ro: 'capitole', en: 'chapters', it: 'capitoli' })}
                    </span>
                  )}
                </div>

                {selectedBook.description && (
                  <p className="ab-detail-desc">{selectedBook.description}</p>
                )}

                {realBookProgress && (
                  <div className="stories-book-progress" style={{ margin: '8px 0 4px' }}>
                    <div className="stories-book-progress-meta">
                      <span>
                        {tr(language, { ro: 'Progres carte', en: 'Book progress', it: 'Avanzamento libro' })}
                      </span>
                      <span>
                        {Math.round(realBookProgress.ratio * 100)}% ({formatTime(realBookProgress.listenedSec)} / {formatTime(realBookProgress.totalSec)})
                      </span>
                    </div>
                    <div className="stories-book-progress-track">
                      <div
                        className="stories-book-progress-fill"
                        style={{ width: `${Math.round(realBookProgress.ratio * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="podcast-hero-actions">
                  {chapters.length > 0 && (
                    <button
                      type="button"
                      className="library-btn primary"
                      onClick={() => {
                        const targetIdx = selectedBookProgress ? resumeChapterIdx : 0;
                        onPlayChapter(selectedBook, chapters[targetIdx], chapters, targetIdx);
                        onClose();
                      }}
                    >
                      <Play size={13} />
                      <span>
                        {selectedBookProgress
                          ? tr(language, {
                              ro: `Continuă (Cap. ${resumeChapterIdx + 1})`,
                              en: `Continue (Ch. ${resumeChapterIdx + 1})`,
                              it: `Continua (Cap. ${resumeChapterIdx + 1})`,
                            })
                          : tr(language, {
                              ro: 'Ascultă capitolul 1',
                              en: 'Listen Chapter 1',
                              it: 'Ascolta Capitolo 1',
                            })}
                      </span>
                    </button>
                  )}

                  {chapters.length > 1 && (
                    <button
                      type="button"
                      className="library-btn"
                      onClick={() => {
                        chapters.slice(0, 30).forEach((ch) => onQueueChapter(selectedBook, ch));
                        setQueuedNotice(
                          `${tr(language, {
                            ro: 'Capitole adăugate în coadă',
                            en: 'Chapters added to queue',
                            it: 'Capitoli aggiunti alla coda',
                          })} · ${Math.min(30, chapters.length)}`
                        );
                      }}
                    >
                      <ListPlus size={13} />
                      <span>
                        {tr(language, {
                          ro: 'Toată cartea în coadă',
                          en: 'Queue full book',
                          it: 'Tutto il libro in coda',
                        })}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    className={`library-btn ${savedSet.has(selectedBook.id) ? 'primary' : ''}`}
                    onClick={() => toggleSaveBook(selectedBook)}
                  >
                    {savedSet.has(selectedBook.id) ? (
                      <>
                        <BookmarkCheck size={14} />
                        <span>{tr(language, { ro: 'Salvată', en: 'Saved', it: 'Salvato' })}</span>
                      </>
                    ) : (
                      <>
                        <Bookmark size={14} />
                        <span>{tr(language, { ro: 'Salvează', en: 'Save', it: 'Salva' })}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {queuedNotice && (
              <div className="library-summary-bar" role="status">
                <span>{queuedNotice}</span>
              </div>
            )}

            <div className="podcast-episodes-list">
              {loadingChapters ? (
                <div className="podcast-loading-bar" style={{ borderRadius: 12 }}>
                  <Loader2 size={15} className="spin" />
                  <span>
                    {tr(language, {
                      ro: 'Se încarcă capitolele audio…',
                      en: 'Loading audio chapters…',
                      it: 'Caricamento capitoli audio…',
                    })}
                  </span>
                </div>
              ) : chapters.length === 0 ? (
                <p className="library-empty">
                  {tr(language, {
                    ro: 'Nu s-au putut încărca capitolele pentru această carte.',
                    en: 'Could not load chapters for this audiobook.',
                    it: 'Impossibile caricare i capitoli per questo audiolibro.',
                  })}
                </p>
              ) : (
                chapters.map((ch, idx) => {
                  const isActive = activeStreamUrl === ch.audioUrl;
                  const savedPos = getSavedPosition(ch.audioUrl);
                  return (
                    <article
                      key={ch.id}
                      className={`podcast-episode-row ${isActive ? 'is-active' : ''}`}
                    >
                      <span className="ab-chapter-num">{String(idx + 1).padStart(2, '0')}</span>
                      <div className="podcast-ep-info">
                        <div className="podcast-ep-title-line">
                          <strong>{ch.title}</strong>
                          {isActive && (
                            <span className="library-status-pill active">
                              {isPlaying
                                ? tr(language, { ro: 'Se redă', en: 'Now playing', it: 'In riproduzione' })
                                : tr(language, { ro: 'Selectat', en: 'Selected', it: 'Selezionato' })}
                            </span>
                          )}
                        </div>
                        <div className="library-meta-line">
                          {ch.durationSec > 0 && (
                            <span className="library-meta">{formatTime(ch.durationSec)}</span>
                          )}
                          {savedPos !== null && savedPos > 5 && (
                            <span className="library-status-pill">
                              {tr(language, { ro: 'Reluare', en: 'Resume', it: 'Riprendi' })}{' '}
                              {formatTime(savedPos)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="podcast-ep-actions">
                        <button
                          type="button"
                          className="library-btn primary"
                          data-remote-item="chapter"
                          onClick={() => {
                            onPlayChapter(selectedBook, ch, chapters, idx);
                            onClose();
                          }}
                        >
                          <Play size={13} />
                          <span>{tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}</span>
                        </button>
                        <button
                          type="button"
                          className="library-icon-btn"
                          title={tr(language, { ro: 'Adaugă în coadă', en: 'Add to queue', it: 'Aggiungi alla coda' })}
                          onClick={() => {
                            onQueueChapter(selectedBook, ch);
                            setQueuedNotice(
                              `${tr(language, { ro: 'Adăugat în coadă', en: 'Added to queue', it: 'Aggiunto alla coda' })} · ${ch.title}`
                            );
                          }}
                        >
                          <ListPlus size={15} />
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          /* Browse & Saved Editorial Grid */
          <div className="podcast-discover-body">
            {tab === 'discover' && (
              <>
                <div className="ab-source-row" role="group" aria-label={tr(language, { ro: 'Sursa cărților audio', en: 'Audiobook source', it: 'Fonte audiolibri' })}>
                  {([
                    ['librivox', 'LibriVox'],
                    ['liberliber', 'Liber Liber'],
                    ['cartiaudio', 'CartiAudio'],
                  ] as const).map(([source, label]) => (
                    <button
                      key={source}
                      type="button"
                      className={`stories-language-option ${catalogSource === source ? 'active' : ''}`}
                      aria-pressed={catalogSource === source}
                      onClick={() => {
                        if (source === catalogSource) return;
                        setCatalogSource(source);
                        setTab('discover');
                        setQuery('');
                        setExternalVisibleCount(36);
                        setActiveCategory('catalog');
                        if (source === 'librivox') {
                          setLangFilter(librivoxLanguageRef.current);
                          void runFetch({}, librivoxLanguageRef.current);
                        } else {
                          fetchIdRef.current++;
                          setLoading(false);
                          setLoadingMore(false);
                          setLangFilter(source === 'liberliber' ? 'Italian' : 'Romanian');
                        }
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <form
                  className="podcast-search-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (catalogSource === 'librivox' && query.trim()) {
                      setActiveCategory('');
                      void runFetch({ title: query.trim() });
                    }
                  }}
                >
                  <div className="library-search-wrap">
                    <Search size={14} className="library-search-icon" />
                    <input
                      type="search"
                      className="library-search-input"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        if (catalogSource !== 'librivox') setExternalVisibleCount(36);
                      }}
                      placeholder={catalogSource === 'librivox' ? tr(language, {
                        ro: 'Caută o carte clasică (ex. Sherlock, Dracula, Odyssey, Jules Verne)…',
                        en: 'Search classic audiobooks (e.g. Sherlock, Dracula, Odyssey, Verne)…',
                        it: 'Cerca audiolibri classici (es. Sherlock, Dracula, Odyssey)…',
                      }) : tr(language, {
                        ro: 'Caută titlu sau autor în această sursă…',
                        en: 'Search titles or authors in this source…',
                        it: 'Cerca titoli o autori in questa fonte…',
                      })}
                    />
                  </div>
                  {catalogSource === 'librivox' && <button type="submit" className="library-btn primary" disabled={loading || !query.trim()}>
                    {loading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
                    <span>{tr(language, { ro: 'Caută', en: 'Search', it: 'Cerca' })}</span>
                  </button>}
                </form>

                {catalogSource === 'librivox' ? <div className="ab-filters-row">
                  <div className="podcast-categories" style={{ padding: 0 }}>
                    {LIBRIVOX_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        className={`podcast-cat-chip ${activeCategory === cat.id ? 'active' : ''}`}
                        onClick={() => {
                          setActiveCategory(cat.id);
                          setQuery('');
                          void runFetch(cat.queryType === 'genre' ? { genre: cat.value } : {});
                        }}
                      >
                        {tr(language, cat.label)}
                      </button>
                    ))}
                  </div>

                  <StoriesLanguageFilter
                    language={language}
                    value={langFilter}
                    options={[
                      { value: 'all', label: tr(language, { ro: 'Toate limbile', en: 'All languages', it: 'Tutte le lingue' }) },
                      { value: 'English', label: 'English' },
                      { value: 'Romanian', label: 'Română' },
                      { value: 'Italian', label: 'Italiano' },
                      { value: 'French', label: 'Français' },
                      { value: 'German', label: 'Deutsch' },
                    ]}
                    onChange={(value) => {
                      setLangFilter(value);
                      librivoxLanguageRef.current = value;
                      if (tab === 'discover') void runFetch(lastSearch, value);
                    }}
                  />
                </div> : <p className="ab-external-note">
                  {catalogSource === 'liberliber' ? 'Italiano' : 'Română'} · {externalMatches.length} {tr(language, { ro: 'titluri gratuite', en: 'free titles', it: 'titoli gratuiti' })} · {tr(language, {
                    ro: 'Ascultarea se face pe site-ul sursei.',
                    en: 'Listen on the source website.',
                    it: 'Ascolta sul sito della fonte.',
                  })}
                </p>}
              </>
            )}

            <div className="podcast-grid-scroll">
              {catalogSource !== 'librivox' ? (
                externalMatches.length === 0 ? (
                  <p className="library-empty">
                    {tr(language, { ro: 'Niciun titlu găsit în această sursă.', en: 'No titles found in this source.', it: 'Nessun titolo trovato in questa fonte.' })}
                  </p>
                ) : (
                  <>
                    <div className="ab-book-grid">
                      {externalMatches.slice(0, externalVisibleCount).map((book) => (
                        <article key={book.url} className="ab-book-card">
                          <button
                            type="button"
                            className="ab-book-main"
                            data-remote-item="book"
                            onClick={() => openExternalAudiobook(book)}
                            aria-label={`${tr(language, { ro: 'Deschide pe site', en: 'Open on website', it: 'Apri sul sito' })}: ${book.title}`}
                          >
                            <EditorialBookCover
                              book={{ id: book.url, title: book.title, author: book.author }}
                              sourceLabel={book.source === 'liberliber' ? 'LIBER LIBER' : 'CARTIAUDIO'}
                            />
                            <div className="ab-book-meta">
                              <strong>{book.title}</strong>
                              <span>{book.author}</span>
                              <small className="ab-external-link-label">
                                <ExternalLink size={12} />
                                {tr(language, { ro: 'Deschide pe site', en: 'Open on website', it: 'Apri sul sito' })}
                              </small>
                            </div>
                          </button>
                        </article>
                      ))}
                    </div>
                    {externalMatches.length > externalVisibleCount && (
                      <div className="library-more-wrap">
                        <button type="button" className="library-btn" onClick={() => setExternalVisibleCount((count) => count + 36)}>
                          {tr(language, { ro: 'Mai multe cărți', en: 'More books', it: 'Altri libri' })}
                        </button>
                      </div>
                    )}
                  </>
                )
              ) : loading && tab === 'discover' ? (
                <p className="library-empty">
                  {tr(language, { ro: 'Se încarcă biblioteca LibriVox…', en: 'Loading LibriVox catalog…', it: 'Caricamento catalogo LibriVox…' })}
                </p>
              ) : error && tab === 'discover' ? (
                <div className="library-empty" role="status">
                  <p>{error}</p>
                  <button type="button" className="library-btn primary" onClick={() => void runFetch(lastSearch)}>
                    {tr(language, { ro: 'Încearcă din nou', en: 'Retry', it: 'Riprova' })}
                  </button>
                </div>
              ) : visibleBooks.length === 0 ? (
                <p className="library-empty">
                  {tab === 'saved'
                    ? tr(language, {
                        ro: 'Nu ai salvat încă nicio carte. Apasă pe iconița de semn de carte pe orice titlu.',
                        en: 'No saved books yet. Click the bookmark icon on any title.',
                        it: 'Nessun libro salvato. Clicca il segnalibro su qualsiasi titolo.',
                      })
                    : langFilter === 'all'
                      ? tr(language, { ro: 'Nicio carte găsită.', en: 'No audiobooks found.', it: 'Nessun audiolibro trovato.' })
                      : tr(language, {
                          ro: 'Nicio carte în această limbă în loturile parcurse. Continuă căutarea în catalog sau caută un titlu.',
                          en: 'No books in this language in the scanned batches. Continue through the catalog or search for a title.',
                          it: 'Nessun libro in questa lingua nei lotti esaminati. Continua nel catalogo o cerca un titolo.',
                        })}
                </p>
              ) : (
                <div className="ab-book-grid">
                  {visibleBooks.map((book) => {
                    const isSaved = savedSet.has(book.id);
                    return (
                      <article key={book.id} className="ab-book-card">
                        <button
                          type="button"
                          className="ab-book-main"
                          data-remote-item="book"
                          onClick={() => void openBook(book)}
                        >
                          <EditorialBookCover book={book} />
                          <div className="ab-book-meta">
                            <strong>{book.title}</strong>
                            <span>{book.author}</span>
                            <small>
                              {[book.language, book.totalTime, book.numSections ? `${book.numSections} ch.` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </small>
                          </div>
                        </button>
                        <button
                          type="button"
                          className={`podcast-card-sub ${isSaved ? 'active' : ''}`}
                          title={
                            isSaved
                              ? tr(language, { ro: 'Elimină din salvate', en: 'Remove bookmark', it: 'Rimuovi dai salvati' })
                              : tr(language, { ro: 'Salvează cartea', en: 'Save book', it: 'Salva libro' })
                          }
                          onClick={() => toggleSaveBook(book)}
                        >
                          {isSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
              {catalogSource === 'librivox' && tab === 'discover' && moreError && <p className="library-empty" role="alert">{moreError}</p>}
              {catalogSource === 'librivox' && tab === 'discover' && hasMore && !loading && !error && (
                <div className="library-more-wrap">
                  <button
                    type="button"
                    className="library-btn"
                    disabled={loadingMore}
                    onClick={() => void runFetch(lastSearch, langFilter, true)}
                  >
                    {loadingMore && <Loader2 size={14} className="spin" />}
                    {tr(language, {
                      ro: loadingMore ? 'Se caută…' : 'Mai multe cărți',
                      en: loadingMore ? 'Searching…' : 'More books',
                      it: loadingMore ? 'Ricerca…' : 'Altri libri',
                    })}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
    </>
  );

  if (embedded) {
    return <div className="stories-embedded-pane ab-modal">{inner}</div>;
  }

  return (
    <div className="modal-backdrop" onClick={onClose} onKeyDown={(e) => e.stopPropagation()}>
      <div
        className="modal-panel ab-modal"
        role="dialog"
        aria-modal="true"
        aria-label="LibriVox Audiobooks"
        onClick={(e) => e.stopPropagation()}
      >
        {inner}
      </div>
    </div>
  );
}
