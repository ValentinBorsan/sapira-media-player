import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Archive, ArrowUpRight, Clapperboard, Film, Globe2, Play, Search, Tv, X } from 'lucide-react';
import type { SapiraLanguage } from '../utils/i18n';
import { formatTime } from '../utils/format';
import {
  BLENDER_FILMS, CinemaApiError, DEFAULT_WATCH_REGIONS, fetchWatchAvailability, fetchWatchRegions,
  OFFER_TYPES, searchWatchTitles, TMDB_LOGO, TMDB_SITE, type WatchAvailability, type WatchTitle,
} from '../utils/cinemaCatalog';
import type { StreamLaunchOptions } from './StreamModal';
import { PeerTubeCatalog } from './PeerTubeCatalog';
import { ARCHIVE_FILMS } from '../utils/internetArchive';

const copy = {
  ro: {
    blender: 'Filme Blender', watch: 'Unde se vede', hint: 'Scurtmetraje Creative Commons, disponibile pentru redare în Sapira.',
    archiveHint: 'Filme clasice și documentare cu drepturi declarate pe pagina sursă.', publicDomain: 'Domeniu public',
    filterFilms: 'Filtrează după titlu', noFilms: 'Niciun film cu acest titlu.',
    close: 'Închide', play: 'Redă în Sapira', poster: 'Poster', search: 'Caută', query: 'Titlul unui film sau serial',
    region: 'Țară', movie: 'Film', tv: 'Serial', select: 'Alege un titlu pentru a vedea serviciile disponibile.',
    empty: 'Nu am găsit filme sau seriale cu acest titlu.', unavailable: 'Nu avem date despre disponibilitate în această țară.',
    providerLink: 'Vezi opțiunile de vizionare', config: 'Conectează TMDB', change: 'Schimbă cheia', save: 'Salvează',
    token: 'Cheie API sau API Read Access Token', tokenHint: 'Pentru căutare în Sapira, adaugă cheia TMDB. Se păstrează pentru sesiunea curentă.',
    badToken: 'TMDB nu a acceptat cheia. Verifică datele și încearcă din nou.',
    error: 'Datele TMDB sunt momentan indisponibile.', loading: 'Se încarcă…', retry: 'Reîncearcă',
    externalSearch: 'Caută pe TMDB', credits: 'Credite', data: 'Disponibilitate furnizată de JustWatch.',
    flatrate: 'Cu abonament', free: 'Gratuit', ads: 'Cu reclame', rent: 'De închiriat', buy: 'De cumpărat',
  },
  en: {
    blender: 'Blender films', watch: 'Where to watch', hint: 'Creative Commons short films you can play in Sapira.',
    archiveHint: 'Classic films and documentaries with rights information on each source page.', publicDomain: 'Public domain',
    filterFilms: 'Filter by title', noFilms: 'No films match this title.',
    close: 'Close', play: 'Play in Sapira', poster: 'Poster', search: 'Search', query: 'Movie or TV series title',
    region: 'Country', movie: 'Movie', tv: 'TV series', select: 'Choose a title to see available services.',
    empty: 'No movies or series matched this title.', unavailable: 'No availability data for this country.',
    providerLink: 'See viewing options', config: 'Connect TMDB', change: 'Change key', save: 'Save',
    token: 'API key or API Read Access Token', tokenHint: 'Add your TMDB key to search in Sapira. It is saved for this session.',
    badToken: 'TMDB rejected the key. Check your credentials and retry.',
    error: 'TMDB data is temporarily unavailable.', loading: 'Loading…', retry: 'Retry',
    externalSearch: 'Search on TMDB', credits: 'Credits', data: 'Availability supplied by JustWatch.',
    flatrate: 'Subscription', free: 'Free', ads: 'With ads', rent: 'Rent', buy: 'Buy',
  },
  it: {
    blender: 'Film Blender', watch: 'Dove guardare', hint: 'Cortometraggi Creative Commons riproducibili in Sapira.',
    archiveHint: 'Classici e documentari con le informazioni sui diritti nella pagina originale.', publicDomain: 'Pubblico dominio',
    filterFilms: 'Filtra per titolo', noFilms: 'Nessun film con questo titolo.',
    close: 'Chiudi', play: 'Riproduci in Sapira', poster: 'Locandina', search: 'Cerca', query: 'Titolo di un film o di una serie',
    region: 'Paese', movie: 'Film', tv: 'Serie TV', select: 'Scegli un titolo per vedere i servizi disponibili.',
    empty: 'Nessun film o serie trovato con questo titolo.', unavailable: 'Disponibilità non rilevata per questo paese.',
    providerLink: 'Vedi dove guardare', config: 'Connetti TMDB', change: 'Cambia la chiave', save: 'Salva',
    token: 'Chiave API o API Read Access Token', tokenHint: 'Per cercare in Sapira, aggiungi la chiave TMDB. Resta salvata per questa sessione.',
    badToken: 'TMDB ha rifiutato la chiave. Controlla le credenziali e riprova.',
    error: 'I dati TMDB sono temporaneamente indisponibili.', loading: 'Caricamento…', retry: 'Riprova',
    externalSearch: 'Cerca su TMDB', credits: 'Crediti', data: 'Disponibilità fornita da JustWatch.',
    flatrate: 'In abbonamento', free: 'Gratis', ads: 'Con pubblicità', rent: 'Noleggio', buy: 'Acquisto',
  },
};

const TOKEN_KEY = 'sapira.cinema.tmdb-session';
const REGION_KEY = 'sapira.cinema.region';

function readChoice(storage: 'localStorage' | 'sessionStorage', key: string) {
  try { return window[storage].getItem(key) ?? ''; } catch { return ''; }
}

function initialRegion(language: SapiraLanguage): string {
  const saved = readChoice('localStorage', REGION_KEY);
  if (/^[A-Z]{2}$/.test(saved)) return saved;
  return { ro: 'RO', it: 'IT', fr: 'FR', es: 'ES', de: 'DE', ar: 'AE', en: 'US' }[language] || 'US';
}

function messageFor(error: unknown, labels: typeof copy.en) {
  return error instanceof CinemaApiError && [401, 403].includes(error.status) ? labels.badToken : labels.error;
}

interface Props {
  language: SapiraLanguage;
  onClose: () => void;
  onPlay: (options: StreamLaunchOptions) => void;
  onPlayPeerTube: () => void;
}

export function CinemaCatalog({ language, onClose, onPlay, onPlayPeerTube }: Props) {
  const t = language === 'ro' ? copy.ro : language === 'it' ? copy.it : copy.en;
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'blender' | 'watch' | 'peertube' | 'archive'>('blender');
  const [filmQuery, setFilmQuery] = useState('');
  const [archiveQuery, setArchiveQuery] = useState('');
  const [token, setToken] = useState(() => readChoice('sessionStorage', TOKEN_KEY));
  const [draftToken, setDraftToken] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [regions, setRegions] = useState(DEFAULT_WATCH_REGIONS);
  const [region, setRegion] = useState(() => initialRegion(language));
  const [draftQuery, setDraftQuery] = useState('');
  const [search, setSearch] = useState<{ query: string } | null>(null);
  const [titles, setTitles] = useState<WatchTitle[]>([]);
  const [selection, setSelection] = useState<WatchTitle | null>(null);
  const [availability, setAvailability] = useState<WatchAvailability>();
  const [searchError, setSearchError] = useState<unknown>(null);
  const [offerError, setOfferError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [offerAttempt, setOfferAttempt] = useState(0);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  useEffect(() => {
    if (!token || tab !== 'watch') return;
    const controller = new AbortController();
    fetchWatchRegions(token, controller.signal).then((codes) => {
      if (!controller.signal.aborted && codes.length) setRegions(codes);
    }).catch(() => {});
    return () => controller.abort();
  }, [tab, token]);

  useEffect(() => {
    if (!search || !token) return;
    const controller = new AbortController();
    setBusy(true);
    setSearchError(null);
    searchWatchTitles(search.query, token, language, controller.signal).then((results) => {
      if (!controller.signal.aborted) setTitles(results);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setSearchError(error);
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [search, token, language]);

  useEffect(() => {
    if (!selection || !token) return;
    const controller = new AbortController();
    fetchWatchAvailability(selection, token, controller.signal).then((results) => {
      if (!controller.signal.aborted) setAvailability(results);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setOfferError(error);
    });
    return () => controller.abort();
  }, [selection, token, offerAttempt]);

  const countryOptions = useMemo(() => {
    const names = new Intl.DisplayNames([language], { type: 'region' });
    return [...new Set([...regions, region])].map((code) => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, language));
  }, [language, regions, region]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    const query = draftQuery.trim();
    if (!query) return;
    if (!token) {
      window.open(externalSearch, '_blank', 'noopener,noreferrer');
      return;
    }
    setTitles([]);
    setSelection(null);
    setSearch({ query });
  }

  function saveToken(event: FormEvent) {
    event.preventDefault();
    const next = draftToken.trim();
    try {
      if (next) sessionStorage.setItem(TOKEN_KEY, next);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch { /* The current session can still use the key. */ }
    if (next !== token) {
      setBusy(false);
      setSearchError(null);
      setTitles([]);
      setSelection(null);
      setSearch(next && draftQuery.trim() ? { query: draftQuery.trim() } : null);
      setToken(next);
    }
    setShowSettings(false);
  }

  function selectTitle(title: WatchTitle) {
    if (title === selection) return;
    setAvailability(undefined);
    setOfferError(null);
    setSelection(title);
  }

  const isArchive = tab === 'archive';
  const curatedQuery = isArchive ? archiveQuery : filmQuery;
  const query = curatedQuery.trim().toLocaleLowerCase(language);
  const films = isArchive
    ? ARCHIVE_FILMS.filter(({ title }) => title.toLocaleLowerCase(language).includes(query)).map((film) => ({
        ...film, director: undefined, posterPage: undefined, posterCredit: undefined,
        licenseLabel: film.isCc0 ? 'CC0 1.0' : t.publicDomain,
      }))
    : BLENDER_FILMS.filter(({ title }) => title.toLocaleLowerCase(language).includes(query)).map((film) => ({
        ...film, credit: film.credit ?? '© Blender Foundation',
        licenseUrl: `https://creativecommons.org/licenses/${film.license}/`,
        licenseLabel: `CC ${film.license.replace('/', ' ').toUpperCase()}`,
      }));
  const countryOffers = availability?.[region];
  const hasOffers = OFFER_TYPES.some((type) => countryOffers?.offers[type]?.length);
  const externalSearch = `${TMDB_SITE}/search?query=${encodeURIComponent(draftQuery.trim())}`;
  return (
    <dialog
      ref={dialog} className="cinema-catalog" aria-label="Cinema"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="cinema-catalog-content">
        <header className="cinema-catalog-header">
          <h2>Cinema</h2>
          <div className="cinema-catalog-tabs">
            <button type="button" className="pill-opt" aria-pressed={tab === 'blender'} onClick={() => setTab('blender')}>
              <Clapperboard size={16} /> {t.blender}
            </button>
            <button type="button" className="pill-opt" aria-pressed={isArchive} onClick={() => setTab('archive')}>
              <Archive size={16} /> Internet Archive
            </button>
            <button type="button" className="pill-opt" aria-pressed={tab === 'peertube'} onClick={() => setTab('peertube')}>
              <Tv size={16} /> PeerTube
            </button>
            <button type="button" className="pill-opt" aria-pressed={tab === 'watch'} onClick={() => setTab('watch')}>
              <Globe2 size={16} /> {t.watch}
            </button>
          </div>
          <button type="button" className="queue-mini-btn cinema-close" aria-label={t.close} onClick={onClose}><X size={20} /></button>
        </header>
        {tab === 'blender' || isArchive ? (
          <>
            <div className="cinema-blender-tools">
              <p>{isArchive ? t.archiveHint : t.hint}</p>
              <input className="drawer-input" type="search" aria-label={t.filterFilms} placeholder={t.filterFilms}
                value={curatedQuery} onChange={(event) => (isArchive ? setArchiveQuery : setFilmQuery)(event.target.value)} />
            </div>
            {films.length === 0 && <p role="status">{t.noFilms}</p>}
            <div className="cinema-blender-grid">
              {films.map((film) => (
                <article className="cinema-film-card" key={film.url}>
                  <div className="cinema-poster"><Film aria-hidden="true" size={32} />
                    <img src={film.poster} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true; }} />
                  </div>
                  <div className="cinema-film-details">
                    <h3>{film.title}</h3>
                    <p>{[film.year, formatTime(film.duration), film.director].filter(Boolean).join(' · ')}</p>
                    <button type="button" className="drawer-chip-btn accent" onClick={() => onPlay({
                      url: film.url, title: film.title, kind: 'video', artist: film.credit,
                      duration: film.duration, pageUrl: film.page, licenseUrl: film.licenseUrl, licenseType: film.licenseLabel,
                    })}><Play size={14} /> {t.play}</button>
                    <small><a href={film.page} target="_blank" rel="noreferrer">{film.credit}</a> · <a href={film.licenseUrl} target="_blank" rel="noreferrer">{film.licenseLabel}</a></small>
                    {film.posterPage && <small><a href={film.posterPage} target="_blank" rel="noreferrer">{t.poster} · {film.posterCredit}</a></small>}
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : tab === 'peertube' ? (
          <PeerTubeCatalog language={language} onPlay={onPlayPeerTube} />
        ) : (
          <>
            <form className="cinema-search" onSubmit={submitSearch}>
              <input className="drawer-input" aria-label={t.query} placeholder={t.query} value={draftQuery} maxLength={200} onChange={(event) => setDraftQuery(event.target.value)} />
              {token ? <button className="drawer-chip-btn accent" type="submit" disabled={!draftQuery.trim()}><Search size={16} /> {t.search}</button> :
                <a className="drawer-chip-btn" href={externalSearch} target="_blank" rel="noreferrer">{t.externalSearch} <ArrowUpRight size={14} /></a>}
              <label>{t.region}
                <select className="drawer-input" value={region} onChange={(event) => {
                  setRegion(event.target.value);
                  try { localStorage.setItem(REGION_KEY, event.target.value); } catch { /* Optional preference. */ }
                }}>
                  {countryOptions.map(({ code, name }) => <option value={code} key={code}>{name}</option>)}
                </select>
              </label>
              <button type="button" className="drawer-chip-btn" onClick={() => {
                setDraftToken(token);
                setShowSettings((value) => !value);
              }} aria-expanded={showSettings}>{token ? t.change : t.config}</button>
            </form>

            {(!token || showSettings) && (
              <div className="cinema-key">
                <p>{t.tokenHint} <a href="https://developer.themoviedb.org/docs/getting-started" target="_blank" rel="noreferrer">TMDB <ArrowUpRight size={12} /></a></p>
                {showSettings && <form onSubmit={saveToken}>
                  <input className="drawer-input" type="password" value={draftToken} onChange={(event) => setDraftToken(event.target.value)}
                    aria-label={t.token} placeholder={t.token} maxLength={2048} autoComplete="off" autoFocus />
                  <button type="submit" className="drawer-chip-btn accent" disabled={Boolean(/\s/.test(draftToken.trim()))}>{t.save}</button>
                </form>}
              </div>
            )}

            {busy && <p role="status">{t.loading}</p>}
            {Boolean(searchError) && <p role="status">{messageFor(searchError, t)} <button type="button" className="pill-opt" onClick={() => search && setSearch({ ...search })}>{t.retry}</button></p>}
            {search && token && !busy && !searchError && !titles.length && <p role="status">{t.empty}</p>}
            {titles.length > 0 && (
              <div className="cinema-watch-grid">
                <div className="cinema-title-list">
                  {titles.map((title) => (
                    <button className="cinema-title-result" type="button" key={`${title.type}-${title.id}`}
                      aria-pressed={title === selection} onClick={() => selectTitle(title)}>
                      <span className="cinema-result-image"><Film size={16} />{title.poster &&
                        <img src={title.poster} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true; }} />}</span>
                      <span><strong>{title.title}</strong><small>{[t[title.type], title.year].filter(Boolean).join(' · ')}</small></span>
                    </button>
                  ))}
                </div>
                <section className="cinema-availability" aria-live="polite">
                  {!selection ? <p>{t.select}</p> : (
                    <>
                      <h3>{selection.title}</h3>
                      <p>{countryOptions.find((option) => option.code === region)?.name}</p>
                      {offerError ? <p>{messageFor(offerError, t)} <button className="pill-opt" type="button" onClick={() => {
                        setOfferError(null);
                        setOfferAttempt((value) => value + 1);
                      }}>{t.retry}</button></p> : !availability ? <p>{t.loading}</p> : (
                        <>
                          {!hasOffers && <p>{t.unavailable}</p>}
                          {OFFER_TYPES.map((type) => {
                            const providers = countryOffers?.offers[type];
                            if (!providers?.length) return null;
                            return <div className="cinema-offer-group" key={type}>
                              <h4>{t[type]}</h4>
                              <ul>{providers.map((provider) => <li key={provider.id}>
                                {provider.logo && <img src={provider.logo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true; }} />}
                                {provider.name}
                              </li>)}</ul>
                            </div>;
                          })}
                          {(hasOffers || countryOffers?.link) && <a className="drawer-chip-btn" target="_blank" rel="noreferrer"
                            href={countryOffers?.link ?? `${TMDB_SITE}/${selection.type}/${selection.id}/watch?locale=${region}`}>{t.providerLink} <ArrowUpRight size={14} /></a>}
                        </>
                      )}
                    </>
                  )}
                </section>
              </div>
            )}
            <footer className="cinema-credits" aria-label={t.credits}>
              <a href={TMDB_SITE} target="_blank" rel="noreferrer"><img src={TMDB_LOGO} alt="TMDB" /></a>
              <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
              <a href="https://www.justwatch.com/" target="_blank" rel="noreferrer">{t.data}</a>
            </footer>
          </>
        )}
      </div>
    </dialog>
  );
}
