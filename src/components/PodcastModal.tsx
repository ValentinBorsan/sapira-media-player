import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ListPlus,
  Loader2,
  Play,
  Podcast,
  RefreshCw,
  Rss,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatTime } from '../utils/format';
import { tr, type SapiraLanguage } from '../utils/i18n';
import { getSavedPosition } from '../utils/playbackMemory';
import { StoriesLanguageFilter } from './StoriesLanguageFilter';
import {
  fetchAndParsePodcastFeed,
  loadPodcastSubscriptions,
  PODCAST_CATEGORIES,
  savePodcastSubscriptions,
  searchPodcasts,
  type ParsedPodcastFeed,
  type PodcastEpisode,
  type PodcastShow,
} from '../utils/podcasts';

interface PodcastModalProps {
  open: boolean;
  embedded?: boolean;
  language: SapiraLanguage;
  activeStreamUrl?: string | null;
  isPlaying: boolean;
  onClose: () => void;
  onPlayEpisode: (show: PodcastShow, episode: PodcastEpisode) => void;
  onQueueEpisode: (show: PodcastShow, episode: PodcastEpisode) => void;
}

type PodcastTab = 'discover' | 'subs' | 'rss';

function formatEpisodeDate(timestamp: number, language: SapiraLanguage): string {
  if (!timestamp) return '';
  try {
    const locale = language === 'ro' ? 'ro-RO' : language === 'it' ? 'it-IT' : 'en-US';
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function PodcastModal({
  open,
  embedded = false,
  language,
  activeStreamUrl,
  isPlaying,
  onClose,
  onPlayEpisode,
  onQueueEpisode,
}: PodcastModalProps) {
  const [tab, setTab] = useState<PodcastTab>('discover');
  const [subscriptions, setSubscriptions] = useState<PodcastShow[]>(() => loadPodcastSubscriptions());
  const [activeCategory, setActiveCategory] = useState<string>(language === 'ro' ? 'ro' : 'tech');
  const [catalogCountry, setCatalogCountry] = useState<'us' | 'it' | 'ro'>(
    language === 'ro' ? 'ro' : language === 'it' ? 'it' : 'us'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [shows, setShows] = useState<PodcastShow[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [rssUrl, setRssUrl] = useState('');
  const [rssError, setRssError] = useState('');

  const [selectedFeed, setSelectedFeed] = useState<ParsedPodcastFeed | null>(null);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [episodeFilter, setEpisodeFilter] = useState('');
  const [episodeLimit, setEpisodeLimit] = useState(40);
  const [queuedNotice, setQueuedNotice] = useState('');

  const initialLoadedRef = useRef(false);
  const searchIdRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const subFeedSet = useMemo(
    () => new Set(subscriptions.map((s) => s.feedUrl)),
    [subscriptions]
  );

  const runSearch = useCallback(
    async (term: string, country: string = catalogCountry) => {
      const q = term.trim();
      if (!q) return;
      const searchId = ++searchIdRef.current;
      setSearching(true);
      setSearchError('');
      try {
        const res = await searchPodcasts(q, language, country, 24);
        if (searchId === searchIdRef.current) setShows(res);
      } catch {
        if (searchId !== searchIdRef.current) return;
        setSearchError(
          tr(language, {
            ro: 'Nu s-a putut încărca catalogul de podcasturi. Verifică conexiunea.',
            en: 'Could not load podcast directory. Check your connection.',
            it: 'Impossibile caricare il catalogo podcast. Controlla la connessione.',
          })
        );
      } finally {
        if (searchId === searchIdRef.current) setSearching(false);
      }
    },
    [language, catalogCountry]
  );

  useEffect(() => {
    if (!open) return;
    if (!initialLoadedRef.current) {
      initialLoadedRef.current = true;
      const defaultCat =
        PODCAST_CATEGORIES.find((c) => c.id === activeCategory) || PODCAST_CATEGORIES[0];
      void runSearch(defaultCat.query, defaultCat.country);
    }
    const timer = window.setTimeout(() => {
      if (!selectedFeed && tab === 'discover') {
        searchInputRef.current?.focus({ preventScroll: true });
      }
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, activeCategory, runSearch, selectedFeed, tab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (selectedFeed) {
          setSelectedFeed(null);
          setFeedError('');
          return;
        }
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose, selectedFeed]);

  const toggleSubscribe = useCallback((show: PodcastShow) => {
    setSubscriptions((prev) => {
      const exists = prev.some((s) => s.feedUrl === show.feedUrl);
      const next = exists
        ? prev.filter((s) => s.feedUrl !== show.feedUrl)
        : [{ ...show, subscribedAt: Date.now() }, ...prev];
      savePodcastSubscriptions(next);
      return next;
    });
  }, []);

  const openShow = useCallback(
    async (show: Partial<PodcastShow> & { feedUrl: string }) => {
      setLoadingFeed(true);
      setFeedError('');
      setEpisodeFilter('');
      setEpisodeLimit(40);
      setQueuedNotice('');
      try {
        const parsed = await fetchAndParsePodcastFeed(show.feedUrl, show);
        setSelectedFeed(parsed);
        // Update stored metadata if already subscribed
        setSubscriptions((prev) => {
          if (!prev.some((s) => s.feedUrl === parsed.show.feedUrl)) return prev;
          const next = prev.map((s) =>
            s.feedUrl === parsed.show.feedUrl
              ? { ...s, ...parsed.show, subscribedAt: s.subscribedAt }
              : s
          );
          savePodcastSubscriptions(next);
          return next;
        });
      } catch {
        setFeedError(
          tr(language, {
            ro: 'Feed-ul RSS nu a putut fi citit. Încearcă din nou sau verifică adresa.',
            en: 'Could not read this RSS feed. Try again or check the URL.',
            it: 'Impossibile leggere questo feed RSS. Riprova o controlla l’URL.',
          })
        );
      } finally {
        setLoadingFeed(false);
      }
    },
    [language]
  );

  const handleOpenRssSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = rssUrl.trim();
      if (!/^https?:\/\//i.test(trimmed)) {
        setRssError(
          tr(language, {
            ro: 'Introdu un URL RSS valid care începe cu https:// sau http://.',
            en: 'Enter a valid RSS URL starting with https:// or http://.',
            it: 'Inserisci un URL RSS valido che inizi con https:// o http://.',
          })
        );
        return;
      }
      setRssError('');
      await openShow({ feedUrl: trimmed });
    },
    [language, openShow, rssUrl]
  );

  const filteredEpisodes = useMemo(() => {
    if (!selectedFeed) return [];
    const q = episodeFilter.trim().toLowerCase();
    if (!q) return selectedFeed.episodes;
    return selectedFeed.episodes.filter(
      (ep) =>
        ep.title.toLowerCase().includes(q) || ep.description.toLowerCase().includes(q)
    );
  }, [episodeFilter, selectedFeed]);

  if (!open && !embedded) return null;

  const inner = (
    <>
        {/* Header */}
        {(!embedded || selectedFeed) && (
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {selectedFeed ? (
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setSelectedFeed(null);
                  setFeedError('');
                }}
                aria-label={tr(language, { ro: 'Înapoi', en: 'Back', it: 'Indietro' })}
              >
                <ArrowLeft size={16} />
              </button>
            ) : (
              <Podcast size={18} style={{ color: 'var(--accent)' }} />
            )}
            <div>
              <h2 id="podcast-modal-title" style={{ margin: 0 }}>
                {selectedFeed
                  ? selectedFeed.show.title
                  : tr(language, { ro: 'Podcasturi', en: 'Podcasts', it: 'Podcast' })}
              </h2>
              <p className="library-subtitle">
                {selectedFeed
                  ? selectedFeed.show.author ||
                    tr(language, { ro: 'Episoade RSS', en: 'RSS Episodes', it: 'Episodi RSS' })
                  : tr(language, {
                      ro: 'Descoperă emisiuni, abonează-te și ascultă episoade',
                      en: 'Discover shows, subscribe, and listen to episodes',
                      it: 'Scopri programmi, iscriviti e ascolta gli episodi',
                    })}
              </p>
            </div>
          </div>
          {!embedded && (
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
          >
            <X size={16} />
          </button>
          )}
        </div>
        )}

        {/* Loading Feed Overlay */}
        {loadingFeed && (
          <div className="podcast-loading-bar">
            <Loader2 size={15} className="spin" />
            <span>
              {tr(language, {
                ro: 'Se încarcă episoadele din feed-ul RSS…',
                en: 'Loading episodes from RSS feed…',
                it: 'Caricamento episodi dal feed RSS…',
              })}
            </span>
          </div>
        )}

        {feedError && !loadingFeed && (
          <div className="podcast-error-banner" role="alert">
            {feedError}
          </div>
        )}

        {selectedFeed ? (
          /* Show Detail & Episodes View */
          <div className="podcast-detail-body">
            <div className="podcast-show-hero">
              <div className="podcast-hero-art">
                {selectedFeed.show.artworkUrl ? (
                  <img src={selectedFeed.show.artworkUrl} alt="" />
                ) : (
                  <Podcast size={36} />
                )}
              </div>
              <div className="podcast-hero-info">
                <div className="podcast-hero-meta">
                  {selectedFeed.show.genre && (
                    <span className="library-status-pill">{selectedFeed.show.genre}</span>
                  )}
                  <span className="library-meta">
                    {selectedFeed.episodes.length}{' '}
                    {tr(language, { ro: 'episoade', en: 'episodes', it: 'episodi' })}
                  </span>
                </div>
                {selectedFeed.show.description && (
                  <p className="podcast-hero-desc">{selectedFeed.show.description}</p>
                )}
                <div className="podcast-hero-actions">
                  <button
                    type="button"
                    className={`library-btn ${subFeedSet.has(selectedFeed.show.feedUrl) ? 'primary' : ''}`}
                    onClick={() => toggleSubscribe(selectedFeed.show)}
                  >
                    {subFeedSet.has(selectedFeed.show.feedUrl) ? (
                      <>
                        <BookmarkCheck size={14} />
                        <span>{tr(language, { ro: 'Abonat', en: 'Subscribed', it: 'Iscritto' })}</span>
                      </>
                    ) : (
                      <>
                        <Bookmark size={14} />
                        <span>{tr(language, { ro: 'Abonează-te', en: 'Subscribe', it: 'Iscriviti' })}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="library-btn"
                    disabled={loadingFeed}
                    onClick={() => void openShow(selectedFeed.show)}
                  >
                    <RefreshCw size={13} />
                    <span>{tr(language, { ro: 'Actualizează', en: 'Refresh', it: 'Aggiorna' })}</span>
                  </button>
                </div>
              </div>
            </div>

            {selectedFeed.episodes.length > 8 && (
              <div className="podcast-ep-search">
                <div className="library-search-wrap">
                  <Search size={14} className="library-search-icon" />
                  <input
                    type="search"
                    className="library-search-input"
                    value={episodeFilter}
                    onChange={(e) => {
                      setEpisodeFilter(e.target.value);
                      setEpisodeLimit(40);
                    }}
                    placeholder={tr(language, {
                      ro: 'Filtrează episoade…',
                      en: 'Filter episodes…',
                      it: 'Filtra episodi…',
                    })}
                  />
                </div>
              </div>
            )}

            {queuedNotice && (
              <div className="library-summary-bar" role="status">
                <span>{queuedNotice}</span>
              </div>
            )}

            <div className="podcast-episodes-list">
              {filteredEpisodes.length === 0 ? (
                <p className="library-empty">
                  {tr(language, {
                    ro: 'Nu s-au găsit episoade audio în acest feed.',
                    en: 'No audio episodes found in this feed.',
                    it: 'Nessun episodio audio trovato in questo feed.',
                  })}
                </p>
              ) : (
                <>
                  {filteredEpisodes.slice(0, episodeLimit).map((ep) => {
                    const isActive = activeStreamUrl === ep.audioUrl;
                    const savedPos = getSavedPosition(ep.audioUrl);
                    const dateStr = formatEpisodeDate(ep.timestamp, language);
                    return (
                      <article
                        key={ep.id}
                        className={`podcast-episode-row ${isActive ? 'is-active' : ''}`}
                      >
                        <div className="podcast-ep-info">
                          <div className="podcast-ep-title-line">
                            <strong>{ep.title}</strong>
                            {isActive && (
                              <span className="library-status-pill active">
                                {isPlaying
                                  ? tr(language, { ro: 'Se redă', en: 'Now playing', it: 'In riproduzione' })
                                  : tr(language, { ro: 'Selectat', en: 'Selected', it: 'Selezionato' })}
                              </span>
                            )}
                          </div>
                          <div className="library-meta-line">
                            {dateStr && <span className="library-meta">{dateStr}</span>}
                            {ep.durationSec > 0 && (
                              <span className="library-meta">· {formatTime(ep.durationSec)}</span>
                            )}
                            {savedPos !== null && savedPos > 5 && (
                              <span className="library-status-pill">
                                {tr(language, { ro: 'Reluare', en: 'Resume', it: 'Riprendi' })}{' '}
                                {formatTime(savedPos)}
                              </span>
                            )}
                          </div>
                          {ep.description && (
                            <p className="podcast-ep-desc">{ep.description}</p>
                          )}
                        </div>

                        <div className="podcast-ep-actions">
                          <button
                            type="button"
                            className="library-btn primary"
                            data-remote-item="episode"
                            onClick={() => {
                              onPlayEpisode(selectedFeed.show, ep);
                              onClose();
                            }}
                          >
                            <Play size={13} />
                            <span>{tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}</span>
                          </button>
                          <button
                            type="button"
                            className="library-icon-btn"
                            title={tr(language, {
                              ro: 'Adaugă în coadă',
                              en: 'Add to queue',
                              it: 'Aggiungi alla coda',
                            })}
                            onClick={() => {
                              onQueueEpisode(selectedFeed.show, ep);
                              setQueuedNotice(
                                `${tr(language, {
                                  ro: 'Adăugat în coadă',
                                  en: 'Added to queue',
                                  it: 'Aggiunto alla coda',
                                })} · ${ep.title}`
                              );
                            }}
                          >
                            <ListPlus size={15} />
                          </button>
                        </div>
                      </article>
                    );
                  })}

                  {filteredEpisodes.length > episodeLimit && (
                    <div className="library-more-wrap">
                      <button
                        type="button"
                        className="library-btn"
                        onClick={() => setEpisodeLimit((prev) => prev + 40)}
                      >
                        {tr(language, { ro: 'Mai multe episoade', en: 'More episodes', it: 'Altri episodi' })} (
                        {filteredEpisodes.length - episodeLimit})
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          /* Browse / Subscriptions / Direct RSS View */
          <>
            <div className="podcast-tabs-bar">
              <button
                type="button"
                className={`drawer-tab ${tab === 'discover' ? 'active' : ''}`}
                onClick={() => setTab('discover')}
              >
                <Search size={13} />
                <span>{tr(language, { ro: 'Descoperă', en: 'Discover', it: 'Scopri' })}</span>
              </button>
              <button
                type="button"
                className={`drawer-tab ${tab === 'subs' ? 'active' : ''}`}
                onClick={() => setTab('subs')}
              >
                <Bookmark size={13} />
                <span>{tr(language, { ro: 'Abonamente', en: 'Subscriptions', it: 'Iscrizioni' })}</span>
                {subscriptions.length > 0 && (
                  <span className="library-count-pill">{subscriptions.length}</span>
                )}
              </button>
              <button
                type="button"
                className={`drawer-tab ${tab === 'rss' ? 'active' : ''}`}
                onClick={() => setTab('rss')}
              >
                <Rss size={13} />
                <span>{tr(language, { ro: 'Feed RSS', en: 'RSS Feed', it: 'Feed RSS' })}</span>
              </button>
            </div>

            {tab === 'discover' && (
              <div className="podcast-discover-body">
                <form
                  className="podcast-search-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (searchQuery.trim()) {
                      setActiveCategory('');
                      void runSearch(searchQuery);
                    }
                  }}
                >
                  <div className="library-search-wrap">
                    <Search size={14} className="library-search-icon" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      className="library-search-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={tr(language, {
                        ro: 'Caută podcasturi după nume, subiect sau autor…',
                        en: 'Search podcasts by title, topic, or host…',
                        it: 'Cerca podcast per titolo, tema o autore…',
                      })}
                    />
                  </div>
                  <button type="submit" className="library-btn primary" disabled={searching || !searchQuery.trim()}>
                    {searching ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
                    <span>{tr(language, { ro: 'Caută', en: 'Search', it: 'Cerca' })}</span>
                  </button>
                </form>

                <div className="podcast-discover-filters">
                  <div className="podcast-categories">
                    {PODCAST_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        className={`podcast-cat-chip ${activeCategory === cat.id ? 'active' : ''}`}
                        onClick={() => {
                          setActiveCategory(cat.id);
                          setSearchQuery('');
                          if (cat.country === 'ro') setCatalogCountry('ro');
                          void runSearch(cat.query, cat.country || catalogCountry);
                        }}
                      >
                        {tr(language, cat.label)}
                      </button>
                    ))}
                  </div>
                  <StoriesLanguageFilter
                    language={language}
                    value={catalogCountry}
                    options={[
                      { value: 'us', label: 'English' },
                      { value: 'it', label: 'Italiano' },
                      { value: 'ro', label: 'Română' },
                    ]}
                    onChange={(value) => {
                      const country = value as 'us' | 'it' | 'ro';
                      setCatalogCountry(country);
                      const category = PODCAST_CATEGORIES.find((cat) => cat.id === activeCategory);
                      void runSearch(searchQuery.trim() && !activeCategory ? searchQuery : category?.query || searchQuery, country);
                    }}
                  />
                </div>

                <div className="podcast-grid-scroll">
                  {searching ? (
                    <p className="library-empty">
                      {tr(language, { ro: 'Se caută podcasturi…', en: 'Searching podcasts…', it: 'Ricerca podcast…' })}
                    </p>
                  ) : searchError ? (
                    <p className="library-empty">{searchError}</p>
                  ) : shows.length === 0 ? (
                    <p className="library-empty">
                      {tr(language, {
                        ro: 'Niciun podcast găsit pentru această căutare.',
                        en: 'No podcasts found for this search.',
                        it: 'Nessun podcast trovato per questa ricerca.',
                      })}
                    </p>
                  ) : (
                    <div className="podcast-grid">
                      {shows.map((show) => {
                        const isSub = subFeedSet.has(show.feedUrl);
                        return (
                          <article key={show.id} className="podcast-card">
                            <button
                              type="button"
                              className="podcast-card-main"
                              data-remote-item="podcast"
                              onClick={() => void openShow(show)}
                            >
                              <div className="podcast-card-art">
                                {show.artworkUrl ? (
                                  <img src={show.artworkUrl} alt="" loading="lazy" decoding="async" />
                                ) : (
                                  <Podcast size={28} />
                                )}
                              </div>
                              <div className="podcast-card-text">
                                <strong>{show.title}</strong>
                                {show.author && <span>{show.author}</span>}
                                {show.genre && <small>{show.genre}</small>}
                              </div>
                            </button>
                            <button
                              type="button"
                              className={`podcast-card-sub ${isSub ? 'active' : ''}`}
                              title={
                                isSub
                                  ? tr(language, { ro: 'Dezabonează-te', en: 'Unsubscribe', it: 'Disiscriviti' })
                                  : tr(language, { ro: 'Abonează-te', en: 'Subscribe', it: 'Iscriviti' })
                              }
                              onClick={() => toggleSubscribe(show)}
                            >
                              {isSub ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'subs' && (
              <div className="podcast-grid-scroll" style={{ padding: '12px 20px 20px' }}>
                {subscriptions.length === 0 ? (
                  <p className="library-empty">
                    {tr(language, {
                      ro: 'Nu ai încă abonamente. Caută un podcast sau adaugă un link RSS.',
                      en: 'No subscriptions yet. Search for a podcast or add an RSS link.',
                      it: 'Nessuna iscrizione. Cerca un podcast o aggiungi un link RSS.',
                    })}
                  </p>
                ) : (
                  <div className="library-list" style={{ padding: 0 }}>
                    {subscriptions.map((show) => (
                      <article key={show.feedUrl} className="library-row">
                        <div className="library-kind-badge">
                          {show.artworkUrl ? (
                            <img src={show.artworkUrl} alt="" loading="lazy" />
                          ) : (
                            <Podcast size={16} />
                          )}
                        </div>
                        <div className="library-desc">
                          <strong>{show.title}</strong>
                          <span className="library-meta">
                            {[show.author, show.genre].filter(Boolean).join(' · ') || show.feedUrl}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="library-btn primary"
                          data-remote-item="podcast"
                          onClick={() => void openShow(show)}
                        >
                          {tr(language, { ro: 'Episoade', en: 'Episodes', it: 'Episodi' })}
                        </button>
                        <button
                          type="button"
                          className="library-icon-btn"
                          title={tr(language, { ro: 'Elimină', en: 'Remove', it: 'Rimuovi' })}
                          onClick={() => toggleSubscribe(show)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'rss' && (
              <div className="podcast-rss-pane">
                <form onSubmit={(e) => void handleOpenRssSubmit(e)} className="podcast-rss-form">
                  <label htmlFor="podcast-rss-input">
                    {tr(language, {
                      ro: 'Adresă URL feed RSS / XML podcast',
                      en: 'Podcast RSS / XML feed URL',
                      it: 'URL feed RSS / XML del podcast',
                    })}
                  </label>
                  <div className="podcast-search-form" style={{ padding: 0 }}>
                    <input
                      id="podcast-rss-input"
                      type="url"
                      className="library-search-input"
                      style={{ paddingLeft: 12 }}
                      value={rssUrl}
                      onChange={(e) => setRssUrl(e.target.value)}
                      placeholder="https://feeds.example.com/podcast.xml"
                    />
                    <button type="submit" className="library-btn primary" disabled={loadingFeed || !rssUrl.trim()}>
                      <Rss size={14} />
                      <span>{tr(language, { ro: 'Deschide feed', en: 'Open feed', it: 'Apri feed' })}</span>
                    </button>
                  </div>
                  {rssError && <p className="podcast-error-text">{rssError}</p>}
                  <p className="library-meta" style={{ whiteSpace: 'normal', lineHeight: 1.45 }}>
                    {tr(language, {
                      ro: 'Poți lipi orice link RSS public de podcast. Feed-ul este descărcat direct, fără servere intermediare sau urmărire.',
                      en: 'Paste any public podcast RSS link. Feeds are fetched directly with no tracking or third-party proxy.',
                      it: 'Incolla qualsiasi link RSS pubblico di un podcast. Il feed viene scaricato direttamente, senza tracciamento.',
                    })}
                  </p>
                </form>
              </div>
            )}
          </>
        )}
    </>
  );

  if (embedded) {
    return <div className="stories-embedded-pane podcast-modal">{inner}</div>;
  }

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        className="modal-panel podcast-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="podcast-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {inner}
      </div>
    </div>
  );
}
