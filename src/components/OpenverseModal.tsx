import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ExternalLink, Image as ImageIcon, Music2, Play, Search, Sparkles, X } from 'lucide-react';
import type { SapiraLanguage } from '../utils/i18n';
import {
  formatOpenverseLicense,
  type OpenverseFilterMode,
  type OpenverseMediaType,
  type OpenverseResult,
} from '../utils/openverse';
import { AUDIO_SOURCE_ADAPTERS } from '../plugins/sourceRegistry';
import type { StreamLaunchOptions } from './StreamModal';

interface OpenverseModalProps {
  open: boolean;
  language: SapiraLanguage;
  onClose: () => void;
  onPlay: (options: StreamLaunchOptions) => void;
}

type SearchStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

export function OpenverseModal({ open, language, onClose, onPlay }: OpenverseModalProps) {
  const [mediaType, setMediaType] = useState<OpenverseMediaType>('audio');
  const [filterMode, setFilterMode] = useState<OpenverseFilterMode>('best');
  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OpenverseResult[]>([]);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [status, setStatus] = useState<SearchStatus>('idle');
  const [preview, setPreview] = useState<OpenverseResult | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open || query) return;
    const initialQuery = mediaType === 'audio' ? 'music' : 'nature';
    setQueryDraft(initialQuery);
    setQuery(initialQuery);
  }, [open, mediaType, query]);

  useEffect(() => {
    if (!open || !query) return;
    loadMoreAbortRef.current?.abort();
    loadMoreAbortRef.current = null;
    const controller = new AbortController();
    setStatus('loading');
    setLoadingMore(false);
    setLoadMoreError(false);
    setPage(1);
    setPageCount(0);
    AUDIO_SOURCE_ADAPTERS.openverse
      .search(mediaType, query, { page: 1, filter: filterMode, signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setFailedImages({});
        setResults(response.results || []);
        setPage(1);
        setPageCount(response.page_count || 0);
        setStatus(response.results?.length ? 'ready' : 'empty');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error as Error)?.name === 'AbortError') return;
        setStatus('error');
      });
    return () => {
      controller.abort();
      loadMoreAbortRef.current?.abort();
    };
  }, [open, mediaType, query, filterMode]);

  if (!open) return null;

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const next = queryDraft.trim();
    if (next) setQuery(next);
  };

  const hasMore = page < pageCount;

  const handleLoadMore = () => {
    if (loadingMore || !hasMore || !query) return;
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;
    const nextPage = page + 1;
    setLoadingMore(true);
    setLoadMoreError(false);
    AUDIO_SOURCE_ADAPTERS.openverse
      .search(mediaType, query, { page: nextPage, filter: filterMode, signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setResults((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          const fresh = (response.results || []).filter((item) => !seen.has(item.id));
          return [...prev, ...fresh];
        });
        setPage(nextPage);
        if (typeof response.page_count === 'number') {
          setPageCount(response.page_count);
        }
        setLoadingMore(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error as Error)?.name === 'AbortError') return;
        setLoadingMore(false);
        setLoadMoreError(true);
      });
  };

  const copyMap = {
    ro: {
      title: 'Openverse', subtitle: 'Caută și redă conținut cu licențe deschise', audio: 'Muzică', images: 'Imagini',
      placeholder: 'Caută muzică sau imagini...', search: 'Caută', loading: 'Se caută în Openverse…',
      empty: 'Nu am găsit rezultate. Încearcă alți termeni.', error: 'Catalogul Openverse nu este disponibil acum. Verifică internetul și reîncearcă.',
      attribution: 'Autor', source: 'Sursă', play: 'Redă', preview: 'Previzualizare', openSource: 'Pagina originală',
      licenseNote: 'Licențele afișate sunt cele raportate de Openverse. Verifică pagina originală înainte de reutilizare.',
      start: 'Caută muzică și imagini cu licențe deschise.',
      filterBest: 'Cele mai bune', filterAll: 'Toate', loadMore: 'Vezi mai multe', loadingMore: 'Se încarcă…',
      loadMoreError: 'Nu am putut încărca mai multe rezultate. Reîncearcă.',
    },
    en: {
      title: 'Openverse', subtitle: 'Find and play openly licensed media', audio: 'Music', images: 'Images',
      placeholder: 'Search music or images...', search: 'Search', loading: 'Searching Openverse…',
      empty: 'No results found. Try different terms.', error: 'The Openverse catalog is unavailable. Check your connection and retry.',
      attribution: 'Creator', source: 'Source', play: 'Play', preview: 'Preview', openSource: 'Original page',
      licenseNote: 'Licenses are reported by Openverse. Check the original page before reusing a work.',
      start: 'Search openly licensed music and images.',
      filterBest: 'Best', filterAll: 'All', loadMore: 'Load more', loadingMore: 'Loading…',
      loadMoreError: 'Could not load more results. Try again.',
    },
    it: {
      title: 'Openverse', subtitle: 'Cerca e riproduci media con licenze aperte', audio: 'Musica', images: 'Immagini',
      placeholder: 'Cerca musica o immagini...', search: 'Cerca', loading: 'Ricerca su Openverse…',
      empty: 'Nessun risultato. Prova con altri termini.', error: 'Il catalogo Openverse non è disponibile. Controlla la connessione e riprova.',
      attribution: 'Autore', source: 'Fonte', play: 'Riproduci', preview: 'Anteprima', openSource: 'Pagina originale',
      licenseNote: 'Le licenze sono indicate da Openverse. Verifica la pagina originale prima del riutilizzo.',
      start: 'Cerca musica e immagini con licenze aperte.',
      filterBest: 'Migliori', filterAll: 'Tutti', loadMore: 'Mostra di più', loadingMore: 'Caricamento…',
      loadMoreError: 'Impossibile caricare altri risultati. Riprova.',
    },
  };
  const copy = language === 'ro' ? copyMap.ro : language === 'it' ? copyMap.it : copyMap.en;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal openverse-modal"
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="openverse-header">
          <div className="openverse-brand-icon"><Search size={20} /></div>
          <div className="openverse-heading">
            <h2>{copy.title}</h2>
            <p>{copy.subtitle}</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={19} /></button>
        </header>

        <div className="openverse-body">
          <div className="openverse-toolbar">
            <div className="openverse-tabs" role="tablist" aria-label={copy.title}>
              {(['audio', 'images'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  aria-selected={mediaType === type}
                  className={mediaType === type ? 'is-active' : ''}
                  onClick={() => {
                    if (type === mediaType) return;
                    setResults([]);
                    setMediaType(type);
                    if (query === 'music' || query === 'nature') {
                      const nextQuery = type === 'audio' ? 'music' : 'nature';
                      setQueryDraft(nextQuery);
                      setQuery(nextQuery);
                    }
                  }}
                >
                  {type === 'audio' ? <Music2 size={16} /> : <ImageIcon size={16} />}
                  {type === 'audio' ? copy.audio : copy.images}
                </button>
              ))}
            </div>

            <div className="openverse-filters" role="group" aria-label={copy.filterBest}>
              <button
                type="button"
                className={filterMode === 'best' ? 'is-active' : ''}
                onClick={() => {
                  if (filterMode === 'best') return;
                  setResults([]);
                  setFilterMode('best');
                }}
              >
                <Sparkles size={14} />
                {copy.filterBest}
              </button>
              <button
                type="button"
                className={filterMode === 'all' ? 'is-active' : ''}
                onClick={() => {
                  if (filterMode === 'all') return;
                  setResults([]);
                  setFilterMode('all');
                }}
              >
                {copy.filterAll}
              </button>
            </div>
          </div>

          <form className="openverse-search" onSubmit={submitSearch}>
            <Search size={18} aria-hidden="true" />
            <input value={queryDraft} onChange={(event) => setQueryDraft(event.target.value)} placeholder={copy.placeholder} />
            <button type="submit" disabled={!queryDraft.trim() || status === 'loading'}>{copy.search}</button>
          </form>

          <p className="openverse-license-note">{copy.licenseNote}</p>

          {status === 'idle' && <div className="openverse-state">{copy.start}</div>}
          {status === 'loading' && <div className="openverse-state">{copy.loading}</div>}
          {status === 'empty' && <div className="openverse-state">{copy.empty}</div>}
          {status === 'error' && <div className="openverse-state is-error">{copy.error}</div>}

          {(status === 'ready' || (status === 'loading' && results.length > 0)) && (
            <div className={`openverse-results ${mediaType === 'images' ? 'is-images' : ''}`}>
              {results.map((item) => (
                <article className="openverse-card" key={`${mediaType}-${item.id}`}>
                  {mediaType === 'images' ? (
                    <button className="openverse-image" type="button" onClick={() => setPreview(item)} aria-label={`${copy.preview}: ${item.title}`}>
                      {(item.url || item.thumbnail) && !failedImages[item.id] ? (
                        <img
                          src={item.url || item.thumbnail || ''}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => setFailedImages((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }))}
                        />
                      ) : (
                        <ImageIcon size={28} />
                      )}
                    </button>
                  ) : (
                    <div className="openverse-audio-art"><Music2 size={22} /></div>
                  )}
                  <div className="openverse-card-content">
                    <strong title={item.title}>{item.title || 'Untitled'}</strong>
                    <span>{copy.attribution}: {item.creator || 'Unknown'}</span>
                    <span>{formatOpenverseLicense(item)}</span>
                    <span>{copy.source}: {item.source || item.provider}</span>
                    <div className="openverse-card-actions">
                      {mediaType === 'audio' && (
                        <button type="button" className="library-btn primary" onClick={() => { onPlay(AUDIO_SOURCE_ADAPTERS.openverse.toPlaybackItem(item)); onClose(); }}>
                          <Play size={13} />{copy.play}
                        </button>
                      )}
                      {item.license_url && <a className="library-btn" href={item.license_url} target="_blank" rel="noopener noreferrer">{formatOpenverseLicense(item)}</a>}
                      <a className="library-btn" href={item.foreign_landing_url} target="_blank" rel="noopener noreferrer" title={copy.openSource}><ExternalLink size={13} />{copy.openSource}</a>
                    </div>
                  </div>
                </article>
              ))}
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

        {preview && (
          <div className="openverse-preview" onClick={() => setPreview(null)} role="presentation">
            <button type="button" className="icon-btn" aria-label="Close preview" onClick={() => setPreview(null)}><X size={20} /></button>
            <img src={preview.url} alt={preview.title} referrerPolicy="no-referrer" onClick={(event) => event.stopPropagation()} />
            <div className="openverse-preview-caption" onClick={(event) => event.stopPropagation()}>
              <strong>{preview.title}</strong><span>{preview.creator || 'Unknown'} · {formatOpenverseLicense(preview)}</span>
              <a href={preview.foreign_landing_url} target="_blank" rel="noopener noreferrer">{copy.openSource} <ExternalLink size={13} /></a>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
