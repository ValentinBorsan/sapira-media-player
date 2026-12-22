import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard,
  Disc3,
  FolderOpen,
  Library,
  ListMusic,
  Maximize2,
  Mic,
  Palette,
  Pause,
  Play,
  Radio,
  Smartphone,
} from 'lucide-react';
import type { TvRemoteSessionInfo } from '../types/media';
import type { RecentMediaEntry } from '../utils/recents';
import { tr, type SapiraLanguage } from '../utils/i18n';
import { PanelModal } from './SapiraPanelKit';

interface BigScreenHubProps {
  open: boolean;
  remoteNavigation: { action: 'navUp' | 'navDown' | 'navLeft' | 'navRight' | 'navSelect' | 'navBack'; sequence: number } | null;
  language: SapiraLanguage;
  currentTrackTitle: string | null;
  isPlaying: boolean;
  isFullscreen: boolean;
  queueCount: number;
  recents: RecentMediaEntry[];
  onTogglePlay: () => void;
  onOpenFiles: () => void;
  onOpenMusic: () => void;
  onOpenLibrary: () => void;
  onOpenRadio: () => void;
  onOpenJamendo: () => void;
  onOpenCinema: () => void;
  onOpenPodcast: () => void;
  onOpenQueue: () => void;
  onCycleTheme: () => void;
  onToggleFullscreen: () => void;
  onOpenRecent: (entry: RecentMediaEntry) => void;
  onExitBigScreen: () => void;
  onCloseHub: () => void;
}

export function BigScreenHub({
  open,
  remoteNavigation,
  language,
  currentTrackTitle,
  isPlaying,
  isFullscreen,
  queueCount,
  recents,
  onTogglePlay,
  onOpenFiles,
  onOpenMusic,
  onOpenLibrary,
  onOpenRadio,
  onOpenJamendo,
  onOpenCinema,
  onOpenPodcast,
  onOpenQueue,
  onCycleTheme,
  onToggleFullscreen,
  onOpenRecent,
  onExitBigScreen,
  onCloseHub,
}: BigScreenHubProps) {
  const [focusIdx, setFocusIdx] = useState(0);
  const focusIdxRef = useRef(0);
  const [remoteInfo, setRemoteInfo] = useState<TvRemoteSessionInfo | null>(null);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteBusy, setRemoteBusy] = useState(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const tiles = useMemo(
    () => [
      {
        id: 'music',
        label: tr(language, { ro: 'Muzică', en: 'Music', it: 'Musica' }),
        sub: tr(language, { ro: 'Colecția ta', en: 'Your collection', it: 'La tua collezione' }),
        icon: Disc3,
        action: () => {
          onCloseHub();
          onOpenMusic();
        },
      },
      {
        id: 'radio',
        label: 'Radio',
        sub: tr(language, { ro: 'Posturi live', en: 'Live stations', it: 'Stazioni live' }),
        icon: Radio,
        action: () => {
          onCloseHub();
          onOpenRadio();
        },
      },
      {
        id: 'jamendo',
        label: 'Jamendo',
        sub: tr(language, { ro: 'Muzică independentă', en: 'Independent music', it: 'Musica indipendente' }),
        icon: Disc3,
        action: () => {
          onCloseHub();
          onOpenJamendo();
        },
      },
      {
        id: 'stories',
        label: 'Stories',
        sub: tr(language, { ro: 'Podcasturi și cărți audio', en: 'Podcasts and audiobooks', it: 'Podcast e audiolibri' }),
        icon: Mic,
        action: () => {
          onCloseHub();
          onOpenPodcast();
        },
      },
      {
        id: 'cinema',
        label: 'Cinema',
        sub: tr(language, { ro: 'Filme și documentare', en: 'Movies & documentaries', it: 'Film e documentari' }),
        icon: Clapperboard,
        action: () => {
          onCloseHub();
          onOpenCinema();
        },
      },
      {
        id: 'files',
        label: tr(language, { ro: 'Fișiere', en: 'Files', it: 'File' }),
        sub: tr(language, { ro: 'Video 4K · Muzică Hi-Res', en: '4K Video · Hi-Res Audio', it: 'Video 4K · Audio Hi-Res' }),
        icon: FolderOpen,
        action: () => {
          onCloseHub();
          onOpenFiles();
        },
      },
      {
        id: 'library',
        label: tr(language, { ro: 'Bibliotecă', en: 'Library', it: 'Libreria' }),
        sub: tr(language, { ro: 'Colecția locală', en: 'Local collection', it: 'Libreria locale' }),
        icon: Library,
        action: () => {
          onCloseHub();
          onOpenLibrary();
        },
      },
      {
        id: 'queue',
        label: tr(language, {
          ro: queueCount > 0 ? `Coadă (${queueCount})` : 'Coadă',
          en: queueCount > 0 ? `Queue (${queueCount})` : 'Queue',
          it: queueCount > 0 ? `Coda (${queueCount})` : 'Coda',
        }),
        sub: tr(language, { ro: 'Lista de redare', en: 'Active queue', it: 'Coda attiva' }),
        icon: ListMusic,
        action: () => {
          onCloseHub();
          onOpenQueue();
        },
      },
      {
        id: 'fullscreen',
        label: isFullscreen
          ? tr(language, { ro: 'Ieși din Fullscreen', en: 'Exit Fullscreen', it: 'Esci da schermo intero' })
          : tr(language, { ro: 'Ecran complet', en: 'Fullscreen', it: 'Schermo intero' }),
        sub: 'F11',
        icon: Maximize2,
        action: onToggleFullscreen,
      },
      {
        id: 'theme',
        label: tr(language, { ro: 'Aspect', en: 'Appearance', it: 'Aspetto' }),
        sub: tr(language, { ro: 'Interfață și teme', en: 'Interface & themes', it: 'Interfaccia e temi' }),
        icon: Palette,
        action: onCycleTheme,
      },
    ],
    [
      language,
      queueCount,
      isFullscreen,
      onCloseHub,
      onOpenFiles,
      onOpenMusic,
      onOpenLibrary,
      onOpenCinema,
      onOpenRadio,
      onOpenJamendo,
      onOpenPodcast,
      onOpenQueue,
      onToggleFullscreen,
      onCycleTheme,
    ]
  );

  // Sync existing TV Remote session when opening Hub (never auto-starts)
  useEffect(() => {
    if (!open || !window.sapira?.getTvRemoteStatus) return;
    void window.sapira
      .getTvRemoteStatus()
      .then((info) => {
        if (info?.running) setRemoteInfo(info);
      })
      .catch(() => {});
  }, [open]);

  // Focus first tile when opening Big Screen
  useEffect(() => {
    if (!open || remoteNavigation) return;
    const raf = requestAnimationFrame(() => btnRefs.current[0]?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(raf);
  }, [open, remoteNavigation]);

  const getGridCols = () => {
    const grid = gridRef.current;
    if (!grid) return 4;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
    return Math.max(1, cols);
  };

  // Phone commands target the TV grid directly; focus may be on the QR controls.
  useEffect(() => {
    if (!open || !remoteNavigation) return;
    const { action } = remoteNavigation;
    if (action === 'navBack') {
      onCloseHub();
      return;
    }
    const total = tiles.length;
    if (!total) return;
    const index = focusIdxRef.current;
    if (action === 'navSelect') {
      tiles[index]?.action();
      return;
    }
    const cols = getGridCols();
    let next = index;
    if (action === 'navRight') next = (index + 1) % total;
    else if (action === 'navLeft') next = (index - 1 + total) % total;
    else if (action === 'navDown') next = index + cols < total ? index + cols : index % cols;
    else if (action === 'navUp') next = index - cols >= 0 ? index - cols : Math.min(total - 1, index + cols);
    focusIdxRef.current = next;
    setFocusIdx(next);
    btnRefs.current[next]?.focus({ preventScroll: true });
    // Each sequence number represents one command; unrelated rerenders must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteNavigation?.sequence]);

  // Keyboard D-Pad navigation within TV grid + Backspace close
  useEffect(() => {
    if (!open) return;
    const total = tiles.length;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        onCloseHub();
        return;
      }
      const activeIdx = btnRefs.current.findIndex((el) => el === document.activeElement);
      if (activeIdx < 0) return;

      const cols = getGridCols();
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = (activeIdx + 1) % total;
        setFocusIdx(next);
        btnRefs.current[next]?.focus();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = (activeIdx - 1 + total) % total;
        setFocusIdx(next);
        btnRefs.current[next]?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = activeIdx + cols < total ? activeIdx + cols : activeIdx % cols;
        setFocusIdx(next);
        btnRefs.current[next]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const next = activeIdx - cols >= 0 ? activeIdx - cols : Math.min(total - 1, activeIdx + cols);
        setFocusIdx(next);
        btnRefs.current[next]?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, tiles.length, onCloseHub]);

  // Web Gamepad API polling for TV controllers / Xbox / PlayStation pads
  useEffect(() => {
    if (!open || typeof navigator.getGamepads !== 'function') return;
    let raf = 0;
    let lastMove = 0;
    const total = tiles.length;

    const poll = (now: number) => {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad) continue;
        if (now - lastMove > 210) {
          const cols = getGridCols();
          const axX = pad.axes[0] || 0;
          const axY = pad.axes[1] || 0;
          const right = pad.buttons[15]?.pressed || axX > 0.6;
          const left = pad.buttons[14]?.pressed || axX < -0.6;
          const down = pad.buttons[13]?.pressed || axY > 0.6;
          const up = pad.buttons[12]?.pressed || axY < -0.6;
          const confirm = pad.buttons[0]?.pressed;
          const back = pad.buttons[1]?.pressed;

          if (right) {
            setFocusIdx((i) => {
              const n = (i + 1) % total;
              btnRefs.current[n]?.focus();
              return n;
            });
            lastMove = now;
          } else if (left) {
            setFocusIdx((i) => {
              const n = (i - 1 + total) % total;
              btnRefs.current[n]?.focus();
              return n;
            });
            lastMove = now;
          } else if (down) {
            setFocusIdx((i) => {
              const n = i + cols < total ? i + cols : i % cols;
              btnRefs.current[n]?.focus();
              return n;
            });
            lastMove = now;
          } else if (up) {
            setFocusIdx((i) => {
              const n = i - cols >= 0 ? i - cols : Math.min(total - 1, i + cols);
              btnRefs.current[n]?.focus();
              return n;
            });
            lastMove = now;
          } else if (confirm) {
            tiles[focusIdx]?.action();
            lastMove = now + 150;
          } else if (back) {
            onCloseHub();
            lastMove = now + 150;
          }
        }
      }
      raf = requestAnimationFrame(poll);
    };

    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [open, tiles, focusIdx, onCloseHub]);

  const handleToggleRemote = async () => {
    if (!window.sapira?.startTvRemote || !window.sapira?.stopTvRemote) return;
    setRemoteError(null);
    setRemoteBusy(true);
    try {
      if (remoteInfo?.running) {
        await window.sapira.stopTvRemote();
        setRemoteInfo(null);
      } else {
        const res = await window.sapira.startTvRemote();
        if ('error' in res) {
          setRemoteError(res.error);
        } else {
          setRemoteInfo(res);
        }
      }
    } catch {
      setRemoteError(
        tr(language, {
          ro: 'Nu s-a putut porni serverul pentru telecomanda TV.',
          en: 'Could not toggle TV Remote server.',
          it: 'Impossibile avviare il server telecomando TV.',
        })
      );
    } finally {
      setRemoteBusy(false);
    }
  };

  return (
    <PanelModal
      open={open}
      size="wide"
      title="Sapira Big Screen"
      subtitle={tr(language, {
        ro: 'Săgeți · Enter · Gamepad · Telecomandă pe telefon',
        en: 'Arrow keys · Enter · Gamepad · Phone QR remote',
        it: 'Frecce · Invio · Gamepad · Telecomando su telefono',
      })}
      ariaLabel="Sapira Big Screen Mode"
      onClose={onCloseHub}
      headerActions={
        <>
          {currentTrackTitle && (
            <button type="button" className="sp-btn" onClick={onTogglePlay}>
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>
                {isPlaying
                  ? tr(language, { ro: 'Pauză', en: 'Pause', it: 'Pausa' })
                  : tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}
                {' · '}
                {currentTrackTitle.slice(0, 26)}
              </span>
            </button>
          )}
          <a
            href={`https://sapiraplayer.com/${language}/guide/#tv-remote`}
            target="_blank"
            rel="noopener noreferrer"
            className="sp-btn"
          >
            {tr(language, { ro: 'Ghid ↗', en: 'Guide ↗', it: 'Guida ↗' })}
          </a>
          <button type="button" className="sp-btn is-primary" onClick={onExitBigScreen}>
            {tr(language, { ro: 'Ieși din modul TV', en: 'Exit TV Mode', it: 'Esci da Modalità TV' })}
          </button>
        </>
      }
    >
      <div className="sp-tv-layout">
        <div ref={gridRef} className="sp-tv-grid">
          {tiles.map((tile, idx) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                ref={(el) => {
                  btnRefs.current[idx] = el;
                }}
                type="button"
                className={`sp-tv-card ${focusIdx === idx ? 'is-focused' : ''}`}
                onFocus={() => {
                  focusIdxRef.current = idx;
                  setFocusIdx(idx);
                }}
                onClick={tile.action}
              >
                <span className="sp-tv-card-ico">
                  <Icon size={26} strokeWidth={1.75} />
                </span>
                <div>
                  <strong>{tile.label}</strong>
                  <small>{tile.sub}</small>
                </div>
              </button>
            );
          })}
        </div>

        <aside className="sp-tv-remote">
          <h2>
            <Smartphone size={18} />
            <span>
              {tr(language, {
                ro: 'Telecomandă pe telefon',
                en: 'Phone TV Remote',
                it: 'Telecomando su telefono',
              })}
            </span>
          </h2>
          <p>
            {tr(language, {
              ro: 'Conectează telefonul la aceeași rețea Wi-Fi și scanează codul QR pentru control rapid al redării.',
              en: 'Connect your phone to the same Wi-Fi network and scan the QR code to control playback.',
              it: 'Connetti il telefono alla stessa rete Wi-Fi e scansiona il codice QR per controllare la riproduzione.',
            })}
          </p>

          {remoteInfo?.running && (
            <div className="sp-tv-qr">
              <img src={remoteInfo.qrDataUrl} alt="Sapira TV Remote QR Code" />
              <span>
                {remoteInfo.host}:{remoteInfo.port} · LAN LIVE
              </span>
            </div>
          )}

          {remoteError && (
            <div className="sp-banner is-error" style={{ margin: 0 }}>
              {remoteError}
            </div>
          )}

          <button
            type="button"
            className={`sp-btn ${remoteInfo?.running ? '' : 'is-primary'}`}
            style={{ width: '100%' }}
            disabled={remoteBusy || !window.sapira?.startTvRemote}
            onClick={() => void handleToggleRemote()}
          >
            <Smartphone size={14} />
            <span>
              {remoteInfo?.running
                ? tr(language, { ro: 'Oprește telecomanda QR', en: 'Stop QR Remote', it: 'Ferma telecomando QR' })
                : tr(language, { ro: 'Pornește telecomanda QR', en: 'Start QR Remote', it: 'Avvia telecomando QR' })}
            </span>
          </button>
        </aside>
      </div>

      {recents.length > 0 && (
        <section className="sp-tv-recent">
          <h2 className="sp-section-title">
            {tr(language, { ro: 'Continuă redarea', en: 'Continue Watching & Listening', it: 'Continua riproduzione' })}
          </h2>
          <div className="sp-tv-recent-row">
            {recents.slice(0, 4).map((entry) => (
              <button
                key={entry.path}
                type="button"
                className="sp-tv-recent-card"
                onClick={() => {
                  onOpenRecent(entry);
                  onCloseHub();
                }}
              >
                <span className="sp-tv-recent-ext">{entry.ext.replace('.', '').toUpperCase()}</span>
                <strong>{entry.name}</strong>
              </button>
            ))}
          </div>
        </section>
      )}
    </PanelModal>
  );
}
