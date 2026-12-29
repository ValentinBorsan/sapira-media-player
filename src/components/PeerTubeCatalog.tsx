import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Film, Play, Search, X } from 'lucide-react';
import type { SapiraLanguage } from '../utils/i18n';
import { formatTime } from '../utils/format';
import { PEER_TUBE_SEARCH, searchPeerTube, type PeerTubeFilters, type PeerTubeVideo } from '../utils/peerTube';

const labels = {
  ro: {
    query: 'Titlu sau cuvânt-cheie', search: 'Caută', category: 'Categorie', language: 'Limbă', duration: 'Durată',
    licence: 'Licență', all: 'Toate', films: 'Filme', art: 'Artă', entertainment: 'Divertisment', education: 'Educație',
    short: 'Până la 15 min', long: 'Peste 15 min', play: 'Redă', live: 'Live', more: 'Mai multe',
    loading: 'Se încarcă…', error: 'Căutarea PeerTube este momentan indisponibilă.', retry: 'Reîncearcă',
    empty: 'Niciun rezultat. Încearcă un alt termen sau schimbă filtrele.',
    close: 'Închide videoclipul', original: 'Deschide pe PeerTube', source: 'Căutare prin SepiaSearch',
  },
  en: {
    query: 'Title or keyword', search: 'Search', category: 'Category', language: 'Language', duration: 'Duration',
    licence: 'License', all: 'All', films: 'Films', art: 'Art', entertainment: 'Entertainment', education: 'Education',
    short: 'Up to 15 min', long: 'Over 15 min', play: 'Play', live: 'Live', more: 'Load more',
    loading: 'Loading…', error: 'PeerTube search is temporarily unavailable.', retry: 'Retry',
    empty: 'No results. Try another keyword or change your filters.',
    close: 'Close video', original: 'Open on PeerTube', source: 'Search by SepiaSearch',
  },
  it: {
    query: 'Titolo o parola chiave', search: 'Cerca', category: 'Categoria', language: 'Lingua', duration: 'Durata',
    licence: 'Licenza', all: 'Tutte', films: 'Film', art: 'Arte', entertainment: 'Intrattenimento', education: 'Istruzione',
    short: 'Fino a 15 min', long: 'Oltre 15 min', play: 'Riproduci', live: 'Diretta', more: 'Carica altri',
    loading: 'Caricamento…', error: 'La ricerca su PeerTube è temporaneamente indisponibile.', retry: 'Riprova',
    empty: 'Nessun risultato. Prova un altro termine o cambia i filtri.',
    close: 'Chiudi video', original: 'Apri su PeerTube', source: 'Ricerca tramite SepiaSearch',
  },
};

const initialFilters = { query: '', category: '2', language: '', duration: '', licence: '' };

export function PeerTubeCatalog({ language, onPlay }: { language: SapiraLanguage; onPlay: () => void }) {
  const t = language === 'ro' ? labels.ro : language === 'it' ? labels.it : labels.en;
  const [filters, setFilters] = useState<PeerTubeFilters>(initialFilters);
  const [draftQuery, setDraftQuery] = useState('');
  const [start, setStart] = useState(0);
  const [retry, setRetry] = useState(0);
  const [videos, setVideos] = useState<PeerTubeVideo[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [selected, setSelected] = useState<PeerTubeVideo | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const player = useRef<HTMLElement>(null);
  const lastTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    searchPeerTube(filters, start, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setVideos((previous) => {
        const unique = new Map((start ? previous : []).map((video) => [video.id, video]));
        for (const video of result.videos) unique.set(video.id, video);
        return [...unique.values()];
      });
      setNext(result.next);
      setStatus('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error');
    });
    return () => controller.abort();
  }, [filters, start, retry]);

  useEffect(() => {
    if (!selected) return;
    player.current?.focus({ preventScroll: true });
    player.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  function apply(nextFilters: PeerTubeFilters) {
    setFilters(nextFilters);
    setStart(0);
    setNext(null);
    setVideos([]);
    setStatus('loading');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    apply({ ...filters, query: draftQuery.trim() });
  }

  const languageNames = new Intl.DisplayNames([language], { type: 'language' });
  const filterOptions = [
    { field: 'category', label: t.category, options: [['2', t.films], ['4', t.art], ['10', t.entertainment], ['13', t.education]] },
    { field: 'language', label: t.language, options: ['ro', 'it', 'en', 'fr', 'de', 'es', 'pt'].map((code) => [code, languageNames.of(code) ?? code]) },
    { field: 'duration', label: t.duration, options: [['short', t.short], ['long', t.long]] },
    { field: 'licence', label: t.licence, options: [['1', 'CC BY'], ['2', 'CC BY-SA'], ['3', 'CC BY-ND'], ['4', 'CC BY-NC'], ['5', 'CC BY-NC-SA'], ['6', 'CC BY-NC-ND'], ['7', 'CC0']] },
  ] as const;

  return (
    <section className="peertube-catalog" aria-label="PeerTube">
      <form className="cinema-search" onSubmit={submit}>
        <input className="drawer-input" type="search" value={draftQuery} aria-label={t.query} placeholder={t.query} maxLength={200}
          onChange={(event) => setDraftQuery(event.target.value)} />
        <button type="submit" className="drawer-chip-btn accent"><Search size={16} /> {t.search}</button>
      </form>
      <div className="peertube-filters">
        {filterOptions.map(({ field, label, options }) => (
          <label key={field}>{label}
            <select className="drawer-input" value={filters[field]} onChange={(event) =>
              apply({ ...filters, query: draftQuery.trim(), [field]: event.target.value })}>
              <option value="">{t.all}</option>
              {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
        ))}
      </div>

      {selected && (
        <section className="peertube-player" ref={player} tabIndex={-1} aria-label={selected.title}>
          <div className="peertube-player-header">
            <div>
              <h3>{selected.title}</h3>
              <p>{[selected.channel, selected.host, selected.licence].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" className="queue-mini-btn" aria-label={t.close} onClick={() => {
              setSelected(null);
              lastTrigger.current?.focus();
            }}><X size={18} /></button>
          </div>
          <iframe
            key={selected.embedUrl}
            src={selected.embedUrl}
            title={selected.title}
            sandbox="allow-scripts allow-same-origin"
            allow="autoplay; fullscreen; picture-in-picture"
            referrerPolicy="no-referrer"
            allowFullScreen
          />
          <a href={selected.watchUrl} target="_blank" rel="noreferrer">{t.original} <ArrowUpRight size={14} /></a>
        </section>
      )}

      <div className="peertube-results">
        {videos.map((video) => (
          <article className="cinema-film-card peertube-card" key={video.id}>
            <button type="button" className="peertube-video" aria-label={`${t.play}: ${video.title}`}
              aria-pressed={selected?.id === video.id} onClick={(event) => {
                lastTrigger.current = event.currentTarget;
                onPlay();
                setSelected(video);
              }}>
              <span className="cinema-poster">
                <Film size={26} aria-hidden="true" />
                {video.thumbnail && <img src={video.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer"
                  onError={(event) => { event.currentTarget.hidden = true; }} />}
                <span className="peertube-time"><Play size={11} /> {video.isLive ? t.live : formatTime(video.duration)}</span>
              </span>
              <strong>{video.title}</strong>
              <small>{[video.channel || video.host, video.language].filter(Boolean).join(' · ')}</small>
            </button>
          </article>
        ))}
      </div>
      {status === 'loading' && <p role="status">{t.loading}</p>}
      {status === 'ready' && !videos.length && <p role="status">{t.empty}</p>}
      {status === 'error' && <p role="status">{t.error} <button type="button" className="pill-opt" onClick={() => setRetry((value) => value + 1)}>{t.retry}</button></p>}
      {status === 'ready' && next !== null &&
        <button type="button" className="drawer-chip-btn peertube-more" onClick={() => setStart(next)}>{t.more}</button>}
      <footer className="cinema-credits">
        <a href={PEER_TUBE_SEARCH} target="_blank" rel="noreferrer">{t.source} <ArrowUpRight size={12} /></a>
      </footer>
    </section>
  );
}
