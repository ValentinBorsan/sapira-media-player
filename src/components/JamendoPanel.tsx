import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Download, ExternalLink, ListPlus, Music2, Play, Search, Settings2, X } from 'lucide-react';
import { tr, type SapiraLanguage } from '../utils/i18n';
import {
  getCachedJamendoTracks,
  isJamendoClientId,
  DEFAULT_JAMENDO_CLIENT_ID,
  formatJamendoDuration,
  JAMENDO_DEVPORTAL_URL,
  JAMENDO_SITE_URL,
  JAMENDO_TAGS,
  JAMENDO_MIXES,
  JAMENDO_MIX_QUEUE_LIMIT,
  type JamendoMix,
  JAMENDO_TERMS_URL,
  type JamendoBrowseOrder,
  JamendoError,
  type JamendoPrefs,
  type JamendoTrack,
  loadJamendoPrefs,
  saveJamendoPrefs,
} from '../utils/jamendo';
import type { StreamLaunchOptions } from './StreamModal';
import { AUDIO_SOURCE_ADAPTERS } from '../plugins/sourceRegistry';

interface JamendoPanelProps {
  language: SapiraLanguage;
  activeStreamUrl: string | null;
  queuedJamendoUrls: ReadonlySet<string>;
  onPlay: (opts: StreamLaunchOptions) => void;
  onQueue?: (items: StreamLaunchOptions[], playFirst: boolean) => void;
}

type Status = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

const TAG_LABELS: Record<string, { ro: string; en: string; it: string }> = {
  lounge: { ro: 'Lounge', en: 'Lounge', it: 'Lounge' },
  electronic: { ro: 'Electronică', en: 'Electronic', it: 'Elettronica' },
  ambient: { ro: 'Ambient', en: 'Ambient', it: 'Ambient' },
  rock: { ro: 'Rock', en: 'Rock', it: 'Rock' },
  pop: { ro: 'Pop', en: 'Pop', it: 'Pop' },
  jazz: { ro: 'Jazz', en: 'Jazz', it: 'Jazz' },
  hiphop: { ro: 'Hip-hop', en: 'Hip-hop', it: 'Hip-hop' },
  classical: { ro: 'Clasică', en: 'Classical', it: 'Classica' },
  chillout: { ro: 'Chillout', en: 'Chillout', it: 'Chillout' },
  synthwave: { ro: 'Synthwave', en: 'Synthwave', it: 'Synthwave' },
};

export function jamendoTrackToLaunch(track: JamendoTrack): StreamLaunchOptions {
  return AUDIO_SOURCE_ADAPTERS.jamendo.toPlaybackItem(track);
}

export function JamendoPanel({ language, activeStreamUrl, queuedJamendoUrls, onPlay, onQueue }: JamendoPanelProps) {
  const [prefs, setPrefs] = useState<JamendoPrefs>(() => loadJamendoPrefs());
  const [showSettings, setShowSettings] = useState(false);
  const [clientIdDraft, setClientIdDraft] = useState(prefs.clientId);
  const [mix, setMix] = useState<JamendoMix>();
  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string>('');
  const [order, setOrder] = useState<JamendoBrowseOrder>('popularity_total');
  const [tracks, setTracks] = useState<JamendoTrack[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [errorKind, setErrorKind] = useState<'api' | 'network'>('network');
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [pageFailed, setPageFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [retry, setRetry] = useState(0);
  const moreControllerRef = useRef<AbortController | null>(null);

  const clientId = prefs.clientId || DEFAULT_JAMENDO_CLIENT_ID;
  const configured = isJamendoClientId(clientId);

  const updatePrefs = (next: JamendoPrefs) => {
    setPrefs(next);
    saveJamendoPrefs(next);
  };

  // Initial page / new search (instant 0ms render from persistent SWR cache)
  useEffect(() => {
    moreControllerRef.current?.abort();
    setPageFailed(false);
    if (!prefs.enabled || !configured) {
      setTracks([]);
      setNextOffset(null);
      setStatus('idle');
      return;
    }

    const cached = getCachedJamendoTracks({ clientId, query, tag, order, mix });
    if (cached) {
      setTracks(cached.value.tracks);
      setNextOffset(cached.value.nextOffset);
      setStatus(cached.value.tracks.length || cached.value.nextOffset !== null ? 'ready' : 'empty');
      if (cached.fresh) return;
    } else {
      setStatus('loading');
      setTracks([]);
      setNextOffset(null);
    }

    const controller = new AbortController();
    AUDIO_SOURCE_ADAPTERS.jamendo.search({ clientId, query, tag, order, mix, signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setTracks(res.tracks);
        setNextOffset(res.nextOffset);
        setStatus(res.tracks.length || res.nextOffset !== null ? 'ready' : 'empty');
      })
      .catch((err) => {
        if (controller.signal.aborted || (err as Error)?.name === 'AbortError') return;
        if (!cached) {
          setErrorKind(err instanceof JamendoError ? err.kind : 'network');
          setStatus('error');
        }
      });
    return () => controller.abort();
  }, [prefs.enabled, configured, clientId, query, tag, order, mix, retry]);

  useEffect(() => () => moreControllerRef.current?.abort(), []);

  const loadMore = useCallback(async () => {
    if (moreControllerRef.current || nextOffset === null) return;
    setPageFailed(false);
    const controller = new AbortController();
    moreControllerRef.current = controller;
    setLoadingMore(true);
    try {
      const res = await AUDIO_SOURCE_ADAPTERS.jamendo.search({
        clientId,
        query,
        tag,
        order,
        mix,
        offset: nextOffset,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setTracks((prev) => {
        const known = new Set(prev.map((t) => t.id));
        return [...prev, ...res.tracks.filter((t) => !known.has(t.id))];
      });
      setNextOffset(res.nextOffset);
    } catch {
      if (!controller.signal.aborted) setPageFailed(true);
    } finally {
      if (moreControllerRef.current === controller) {
        moreControllerRef.current = null;
        setLoadingMore(false);
      }
    }
  }, [clientId, nextOffset, order, query, tag, mix]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery(queryDraft.trim());
  };

  const queuedUrls = new Set(queuedJamendoUrls);
  const mixCandidates = mix ? tracks.filter((track) => {
    if (queuedUrls.has(track.audioUrl)) return false;
    queuedUrls.add(track.audioUrl);
    return true;
  }).slice(0, JAMENDO_MIX_QUEUE_LIMIT) : [];

  const playAll = () => {
    if (!tracks.length) return;
    const items = tracks.map(jamendoTrackToLaunch);
    if (onQueue) onQueue(items, true);
    else onPlay(items[0]);
  };

  const saveClientId = () => {
    updatePrefs({ ...prefs, clientId: clientIdDraft.trim() });
    setShowSettings(false);
  };

  return (
    <div className="settings-body" style={{ gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span className="setting-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Music2 size={13} />
          {tr(language, {
            ro: 'Muzică independentă gratuită · Creative Commons',
            en: 'Free independent music · Creative Commons',
            it: 'Musica indipendente gratuita · Creative Commons',
          })}
        </span>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <label className="jamendo-toggle" title="Jamendo">
            <input
              type="checkbox"
              checked={prefs.enabled}
              onChange={(e) => updatePrefs({ ...prefs, enabled: e.target.checked })}
            />
            <span>{tr(language, { ro: 'Activ', en: 'Enabled', it: 'Attivo' })}</span>
          </label>
          <button
            type="button"
            className={`queue-mini-btn ${showSettings ? 'accent' : ''}`}
            onClick={() => {
              setClientIdDraft(prefs.clientId);
              setShowSettings((v) => !v);
            }}
            title={tr(language, { ro: 'Setări Jamendo', en: 'Jamendo settings', it: 'Impostazioni Jamendo' })}
          >
            <Settings2 size={13} />
          </button>
        </div>
      </div>

      {(showSettings || !configured) && (
        <div className="jamendo-settings">
          <input
            type="text"
            className="drawer-input"
            style={{ height: 32 }}
            placeholder={tr(language, {
              ro: 'Client ID Jamendo pentru desktop',
              en: 'Desktop Jamendo Client ID',
              it: 'Client ID Jamendo per desktop',
            })}
            aria-label="Jamendo Client ID"
            value={clientIdDraft}
            onChange={(e) => setClientIdDraft(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          <button type="button" className="drawer-chip-btn accent" style={{ height: 32 }} disabled={Boolean(clientIdDraft.trim()) && !isJamendoClientId(clientIdDraft)} onClick={saveClientId}>
            {tr(language, { ro: 'Salvează', en: 'Save', it: 'Salva' })}
          </button>
          <small>
            {tr(language, {
              ro: 'Lasă gol pentru ID-ul Sapira Desktop sau introdu un Client ID înregistrat la ',
              en: 'Leave blank to use the Sapira Desktop ID or enter a Client ID registered at ',
              it: 'Lascia vuoto per usare l’ID di Sapira Desktop o inserisci un Client ID registrato su ',
            })}
            <a href={JAMENDO_DEVPORTAL_URL} target="_blank" rel="noopener noreferrer">
              devportal.jamendo.com
            </a>
            .
          </small>
        </div>
      )}

      {!prefs.enabled ? (
        <div className="queue-empty" style={{ minHeight: 200 }}>
          <p>{tr(language, { ro: 'Jamendo este oprit.', en: 'Jamendo is off.', it: 'Jamendo è disattivato.' })}</p>
          <p>
            {tr(language, {
              ro: 'Poți reactiva navigarea în catalog de aici.',
              en: 'You can turn catalog browsing back on here.',
              it: 'Puoi riattivare la consultazione del catalogo qui.',
            })}
          </p>
        </div>
      ) : configured && (
        <>
          <section aria-label="Discovery Mix" className="jamendo-discovery">
            <strong>Discovery Mix</strong>
            <div className="jamendo-mixes">
              {JAMENDO_MIXES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="jamendo-mix"
                  style={{ '--mix-color': preset.color } as CSSProperties}
                  aria-pressed={mix === preset}
                  onClick={() => setMix(preset)}
                >
                  <span aria-hidden="true">{preset.icon}</span>
                  <strong>{tr(language, preset.label)}</strong>
                  <small>{tr(language, preset.description)}</small>
                </button>
              ))}
            </div>
            {mix && (
              <div className="jamendo-mix-actions">
                <button type="button" className="pill-opt" onClick={() => setMix(undefined)}>
                  {tr(language, { ro: 'Înapoi la catalog', en: 'Back to catalog', it: 'Torna al catalogo' })}
                </button>
                {onQueue && (
                  <button
                    type="button"
                    className="drawer-chip-btn accent"
                    disabled={status !== 'ready' || !mixCandidates.length}
                    onClick={() => onQueue(mixCandidates.map(jamendoTrackToLaunch), false)}
                  >
                    <ListPlus size={13} />
                    {tr(language, { ro: 'Adaugă mixul în coadă', en: 'Queue mix', it: 'Aggiungi mix alla coda' })}
                    {' '}({mixCandidates.length})
                  </button>
                )}
              </div>
            )}
          </section>

          <div hidden={Boolean(mix)} className="jamendo-catalog-controls">
            <form onSubmit={submitSearch} style={{ display: 'flex', gap: 8 }}>
              <div className="search-input-wrap" style={{ flex: 1 }}>
                <Search size={14} className="search-icon" />
                <input
                  type="text"
                  className="drawer-input search"
                  style={{ height: 34 }}
                  aria-label={tr(language, { ro: 'Caută pe Jamendo', en: 'Search Jamendo', it: 'Cerca su Jamendo' })}
                  placeholder={tr(language, {
                    ro: 'Artist, piesă sau album…',
                    en: 'Artist, track or album…',
                    it: 'Artista, brano o album…',
                  })}
                  value={queryDraft}
                  onChange={(e) => setQueryDraft(e.target.value)}
                  autoFocus
                />
                {queryDraft && (
                  <button
                    type="button"
                    className="queue-mini-btn"
                    style={{ position: 'absolute', right: 4, top: 4, width: 26, height: 26 }}
                    aria-label="Clear"
                    onClick={() => {
                      setQueryDraft('');
                      setQuery('');
                    }}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <button type="submit" className="drawer-chip-btn accent" style={{ height: 34, padding: '0 12px' }}>
                {tr(language, { ro: 'Caută', en: 'Search', it: 'Cerca' })}
              </button>
            </form>

            {!query && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {([
                  ['popularity_total', { ro: 'Populare', en: 'Popular', it: 'Popolari' }],
                  ['popularity_week', { ro: 'Topul săptămânii', en: 'Weekly top', it: 'Top settimanale' }],
                  ['releasedate_desc', { ro: 'Lansări recente', en: 'New releases', it: 'Nuove uscite' }],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`pill-opt ${order === value ? 'selected' : ''}`}
                    aria-pressed={order === value}
                    onClick={() => setOrder(value)}
                  >
                    {tr(language, label)}
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <button type="button" className={`pill-opt ${!tag ? 'selected' : ''}`}
                aria-pressed={!tag} onClick={() => setTag('')}>
                {tr(language, { ro: 'Toate genurile', en: 'All genres', it: 'Tutti i generi' })}
              </button>
              {JAMENDO_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`pill-opt ${tag === t ? 'selected' : ''}`}
                  aria-pressed={tag === t}
                  onClick={() => setTag(t)}
                >
                  {tr(language, TAG_LABELS[t])}
                </button>
              ))}
            </div>
          </div>

          {!mix && status === 'ready' && tracks.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="drawer-chip-btn"
                style={{ height: 26, padding: '0 10px' }}
                onClick={playAll}
              >
                <ListPlus size={12} />
                {tr(language, {
                  ro: `Redă toate (${tracks.length})`,
                  en: `Play all (${tracks.length})`,
                  it: `Riproduci tutti (${tracks.length})`,
                })}
              </button>
            </div>
          )}

          {status === 'loading' || status === 'idle' ? (
            <div className="queue-empty" style={{ minHeight: 160 }}>
              <p>{tr(language, { ro: 'Se caută pe Jamendo…', en: 'Searching Jamendo…', it: 'Ricerca su Jamendo…' })}</p>
            </div>
          ) : status === 'error' ? (
            <div className="queue-empty" role="status" style={{ minHeight: 160 }}>
              <p>
                {errorKind === 'api'
                  ? tr(language, {
                      ro: 'Jamendo a refuzat cererea. Verifică Client ID-ul din setări.',
                      en: 'Jamendo rejected the request. Check the Client ID in settings.',
                      it: 'Jamendo ha rifiutato la richiesta. Controlla il Client ID.',
                    })
                  : tr(language, {
                      ro: 'Eroare la conectarea cu Jamendo.',
                      en: 'Failed to connect to Jamendo.',
                      it: 'Errore di connessione a Jamendo.',
                    })}
              </p>
              <button type="button" className="pill-opt" onClick={() => setRetry((v) => v + 1)}>
                {tr(language, { ro: 'Încearcă din nou', en: 'Retry', it: 'Riprova' })}
              </button>
            </div>
          ) : status === 'empty' ? (
            <div className="queue-empty" style={{ minHeight: 160 }}>
              <p>
                {tr(language, {
                  ro: 'Niciun rezultat. Încearcă alt termen sau gen.',
                  en: 'No results. Try another keyword or genre.',
                  it: 'Nessun risultato. Prova un altro termine o genere.',
                })}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {tracks.map((track) => {
                const isActive = activeStreamUrl === track.audioUrl;
                return (
                  <div
                    key={track.id}
                    className="playlist-card"
                    style={{ padding: '8px 10px', borderColor: isActive ? 'var(--accent)' : undefined }}
                    onClick={() => onPlay(jamendoTrackToLaunch(track))}
                  >
                    <div className="queue-item-icon" style={{ width: 34, height: 34, overflow: 'hidden' }}>
                      {track.imageUrl ? (
                        <img
                          src={track.imageUrl}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6 }}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <Music2 size={14} />
                      )}
                    </div>
                    <div className="playlist-card-info">
                      <span className="queue-item-name" style={{ fontSize: 12.5 }}>
                        {track.name}
                      </span>
                      <span className="queue-item-meta">
                        {[track.artist, track.album, formatJamendoDuration(track.duration)]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    {track.license && (
                      <a
                        href={track.license.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="jamendo-license"
                        title={tr(language, { ro: 'Licență', en: 'License', it: 'Licenza' })}
                        onClick={(e) => e.stopPropagation()}
                      >
                        CC {track.license.type}
                      </a>
                    )}
                    <a
                      href={track.pageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="queue-mini-btn"
                      title={tr(language, {
                        ro: track.downloadAllowed ? 'Descarcă de pe Jamendo' : 'Deschide pe Jamendo',
                        en: track.downloadAllowed ? 'Download on Jamendo' : 'Open on Jamendo',
                        it: track.downloadAllowed ? 'Scarica su Jamendo' : 'Apri su Jamendo',
                      })}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {track.downloadAllowed ? <Download size={12} /> : <ExternalLink size={12} />}
                    </a>
                    {onQueue && (
                      <button
                        type="button"
                        className="queue-mini-btn"
                        title={tr(language, {
                          ro: 'Adaugă în coadă',
                          en: 'Add to queue',
                          it: 'Aggiungi alla coda',
                        })}
                        onClick={(e) => {
                          e.stopPropagation();
                          onQueue([jamendoTrackToLaunch(track)], false);
                        }}
                      >
                        <ListPlus size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="drawer-chip-btn accent"
                      data-remote-item="track"
                      style={{ height: 26, padding: '0 10px' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlay(jamendoTrackToLaunch(track));
                      }}
                    >
                      <Play size={11} fill="currentColor" />
                      Play
                    </button>
                  </div>
                );
              })}
              {pageFailed && (
                <p role="status">{tr(language, {
                  ro: 'Pagina următoare nu s-a încărcat.',
                  en: 'The next page could not be loaded.',
                  it: 'Impossibile caricare la pagina successiva.',
                })}</p>
              )}
              {nextOffset !== null && (
                <button
                  type="button"
                  className="pill-opt"
                  style={{ alignSelf: 'center', marginTop: 4 }}
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                >
                  {loadingMore
                    ? tr(language, { ro: 'Se încarcă…', en: 'Loading…', it: 'Caricamento…' })
                    : pageFailed
                      ? tr(language, { ro: 'Încearcă din nou', en: 'Retry', it: 'Riprova' })
                      : tr(language, { ro: 'Încarcă mai multe', en: 'Load more', it: 'Carica altri' })}
                </button>
              )}
            </div>
          )}
        </>
      )}

      <p className="desktop-radio-legal">
        {tr(language, {
          ro: 'Muzică furnizată de ',
          en: 'Music provided by ',
          it: 'Musica fornita da ',
        })}
        <a href={JAMENDO_SITE_URL} target="_blank" rel="noopener noreferrer">
          Jamendo
        </a>
        {tr(language, {
          ro: ' sub licențe Creative Commons. Redare directă și coadă de redare pentru sesiunea curentă. Uz necomercial.',
          en: ' under Creative Commons licenses. Direct streaming and a session-only playback queue. Non-commercial use.',
          it: ' con licenze Creative Commons. Streaming diretto e coda di riproduzione per la sessione corrente. Uso non commerciale.',
        })}{' '}
        <a href={JAMENDO_TERMS_URL} target="_blank" rel="noopener noreferrer">
          {tr(language, { ro: 'Termenii API', en: 'API terms', it: 'Termini API' })}
        </a>
      </p>
    </div>
  );
}
