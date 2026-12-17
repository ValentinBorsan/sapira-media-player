import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard,
  FolderOpen,
  Library,
  ListMusic,
  Maximize2,
  Mic,
  Palette,
  Play,
  Radio,
  Smartphone,
  Tv2,
  X,
} from 'lucide-react';
import type { TvRemoteSessionInfo } from '../types/media';
import type { RecentMediaEntry } from '../utils/recents';
import { tr, type SapiraLanguage } from '../utils/i18n';

interface BigScreenHubProps {
  open: boolean;
  language: SapiraLanguage;
  currentTrackTitle: string | null;
  isPlaying: boolean;
  isFullscreen: boolean;
  queueCount: number;
  recents: RecentMediaEntry[];
  onTogglePlay: () => void;
  onOpenFiles: () => void;
  onOpenLibrary: () => void;
  onOpenRadio: () => void;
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
  language,
  currentTrackTitle,
  isPlaying,
  isFullscreen,
  queueCount,
  recents,
  onTogglePlay,
  onOpenFiles,
  onOpenLibrary,
  onOpenRadio,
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
  const [remoteInfo, setRemoteInfo] = useState<TvRemoteSessionInfo | null>(null);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteBusy, setRemoteBusy] = useState(false);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const tiles = useMemo(
    () => [
      {
        id: 'files',
        label: tr(language, { ro: 'Deschide Media', en: 'Open Media', it: 'Apri Media' }),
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
        sub: tr(language, { ro: 'Colecția ta locală', en: 'Your local collection', it: 'La tua libreria locale' }),
        icon: Library,
        action: () => {
          onCloseHub();
          onOpenLibrary();
        },
      },
      {
        id: 'cinema',
        label: 'Cinema',
        sub: tr(language, { ro: 'Filme & documentare', en: 'Movies & documentaries', it: 'Film e documentari' }),
        icon: Clapperboard,
        action: () => {
          onCloseHub();
          onOpenCinema();
        },
      },
      {
        id: 'radio',
        label: 'Radio Live',
        sub: tr(language, { ro: 'Posturi HD globale', en: 'Global HD stations', it: 'Stazioni HD globali' }),
        icon: Radio,
        action: () => {
          onCloseHub();
          onOpenRadio();
        },
      },
      {
        id: 'podcast',
        label: 'Podcast',
        sub: tr(language, { ro: 'Episoade & abonamente', en: 'Episodes & feeds', it: 'Episodi e feed' }),
        icon: Mic,
        action: () => {
          onCloseHub();
          onOpenPodcast();
        },
      },
      {
        id: 'queue',
        label: tr(language, { ro: `Coadă (${queueCount})`, en: `Queue (${queueCount})`, it: `Coda (${queueCount})` }),
        sub: tr(language, { ro: 'Lista de redare curentă', en: 'Active playback queue', it: 'Coda di riproduzione' }),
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
          : tr(language, { ro: 'Ecran Complet TV', en: 'TV Fullscreen', it: 'Schermo intero TV' }),
        sub: 'F11 / Fullscreen',
        icon: Maximize2,
        action: onToggleFullscreen,
      },
      {
        id: 'theme',
        label: tr(language, { ro: 'Schimbă Tema', en: 'Switch Theme', it: 'Cambia Tema' }),
        sub: 'Aurora · CyberNova 2099',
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
      onOpenLibrary,
      onOpenCinema,
      onOpenRadio,
      onOpenPodcast,
      onOpenQueue,
      onToggleFullscreen,
      onCycleTheme,
    ]
  );

  // Sync existing TV Remote session when opening Hub
  useEffect(() => {
    if (!open || !window.sapira?.getTvRemoteStatus) return;
    void window.sapira
      .getTvRemoteStatus()
      .then((info) => {
        if (info?.running) setRemoteInfo(info);
      })
      .catch(() => {});
  }, [open]);

  // Focus active tile for D-Pad visibility
  useEffect(() => {
    if (!open) return;
    btnRefs.current[focusIdx]?.focus();
  }, [open, focusIdx]);

  // Keyboard D-Pad (Arrow keys, Enter, Escape) navigation
  useEffect(() => {
    if (!open) return;
    const cols = 4;
    const total = tiles.length;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        onCloseHub();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusIdx((i) => (i + 1) % total);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusIdx((i) => (i - 1 + total) % total);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusIdx((i) => (i + cols < total ? i + cols : i % cols));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusIdx((i) => (i - cols >= 0 ? i - cols : Math.min(total - 1, i + cols)));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        tiles[focusIdx]?.action();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, tiles, focusIdx, onCloseHub]);

  // Web Gamepad API polling for TV controllers / Xbox / PlayStation pads
  useEffect(() => {
    if (!open || typeof navigator.getGamepads !== 'function') return;
    let raf = 0;
    let lastMove = 0;
    const cols = 4;
    const total = tiles.length;

    const poll = (now: number) => {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad) continue;
        if (now - lastMove > 210) {
          const axX = pad.axes[0] || 0;
          const axY = pad.axes[1] || 0;
          const right = pad.buttons[15]?.pressed || axX > 0.6;
          const left = pad.buttons[14]?.pressed || axX < -0.6;
          const down = pad.buttons[13]?.pressed || axY > 0.6;
          const up = pad.buttons[12]?.pressed || axY < -0.6;
          const confirm = pad.buttons[0]?.pressed; // A / Cross
          const back = pad.buttons[1]?.pressed;    // B / Circle

          if (right) {
            setFocusIdx((i) => (i + 1) % total);
            lastMove = now;
          } else if (left) {
            setFocusIdx((i) => (i - 1 + total) % total);
            lastMove = now;
          } else if (down) {
            setFocusIdx((i) => (i + cols < total ? i + cols : i % cols));
            lastMove = now;
          } else if (up) {
            setFocusIdx((i) => (i - cols >= 0 ? i - cols : Math.min(total - 1, i + cols)));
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
      setRemoteError('Could not toggle TV Remote server.');
    } finally {
      setRemoteBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div className="bigscreen-backdrop" onClick={onCloseHub}>
      <div
        className="bigscreen-shell"
        role="dialog"
        aria-modal="true"
        aria-label="Sapira Big Screen Mode"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="bigscreen-header">
          <div className="bigscreen-brand">
            <div className="bigscreen-icon">
              <Tv2 size={24} />
            </div>
            <div>
              <div className="bigscreen-title-row">
                <h2>Sapira Big Screen</h2>
                <span className="plugins-count-pill">10-FOOT TV MODE</span>
              </div>
              <p className="bigscreen-sub">
                {tr(language, {
                  ro: 'Navigare din săgeți ↑↓←→, Enter, Gamepad sau Telecomandă QR pe telefon',
                  en: 'Navigate with Arrow Keys ↑↓←→, Enter, Gamepad, or Phone QR Remote',
                  it: 'Naviga con frecce ↑↓←→, Invio, Gamepad o Telecomando QR su telefono',
                })}
              </p>
            </div>
          </div>

          <div className="bigscreen-head-actions">
            {currentTrackTitle && (
              <button type="button" className="library-btn primary" onClick={onTogglePlay}>
                <Play size={14} />
                <span>
                  {isPlaying
                    ? tr(language, { ro: 'Pauză', en: 'Pause', it: 'Pausa' })
                    : tr(language, { ro: 'Reia', en: 'Resume', it: 'Riprendi' })}
                  : {currentTrackTitle.slice(0, 26)}
                </span>
              </button>
            )}
            <a
              href={`https://sapiraplayer.com/${language}/guide/#tv-remote`}
              target="_blank"
              rel="noopener noreferrer"
              className="library-btn"
              style={{ textDecoration: 'none' }}
            >
              {tr(language, { ro: 'Ghid ↗', en: 'Guide ↗', it: 'Guida ↗' })}
            </a>
            <button type="button" className="library-btn" onClick={onExitBigScreen}>
              {tr(language, { ro: 'Ieși din Mod TV', en: 'Exit TV Mode', it: 'Esci da Modalità TV' })}
            </button>
            <button type="button" className="icon-btn" onClick={onCloseHub} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="bigscreen-layout">
          <div className="bigscreen-main">
            <div className="bigscreen-grid">
              {tiles.map((tile, idx) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.id}
                    ref={(el) => {
                      btnRefs.current[idx] = el;
                    }}
                    type="button"
                    className={`bigscreen-tile ${focusIdx === idx ? 'is-focused' : ''}`}
                    onMouseEnter={() => setFocusIdx(idx)}
                    onFocus={() => setFocusIdx(idx)}
                    onClick={tile.action}
                  >
                    <div className="bigscreen-tile-icon">
                      <Icon size={24} />
                    </div>
                    <strong>{tile.label}</strong>
                    <span>{tile.sub}</span>
                  </button>
                );
              })}
            </div>

            {recents.length > 0 && (
              <section className="bigscreen-recents">
                <div className="vrec-clips-title">
                  {tr(language, { ro: 'Continuă redarea', en: 'Continue Watching & Listening', it: 'Continua riproduzione' })}
                </div>
                <div className="bigscreen-recents-row">
                  {recents.slice(0, 4).map((entry) => (
                    <button
                      key={entry.path}
                      type="button"
                      className="bigscreen-recent-card"
                      onClick={() => {
                        onOpenRecent(entry);
                        onCloseHub();
                      }}
                    >
                      <span className="bigscreen-recent-ext">{entry.ext.replace('.', '').toUpperCase()}</span>
                      <strong>{entry.name}</strong>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="bigscreen-remote-card">
            <div className="bigscreen-remote-head">
              <Smartphone size={18} />
              <strong>
                {tr(language, {
                  ro: 'Telecomandă pe Telefon',
                  en: 'Phone TV Remote',
                  it: 'Telecomando Smartphone',
                })}
              </strong>
            </div>
            <p className="bigscreen-remote-desc">
              {tr(language, {
                ro: 'Scanează codul QR pe același Wi-Fi pentru control din canapea (Play, Volum, Seek, Subtitrări, Fullscreen).',
                en: 'Scan the QR code on the same Wi-Fi to control Sapira from your couch (Play, Volume, Seek, Subtitles, Fullscreen).',
                it: 'Scansiona il codice QR sullo stesso Wi-Fi per controllare Sapira dal divano.',
              })}
            </p>

            {remoteInfo?.running ? (
              <div className="bigscreen-qr-box">
                <img src={remoteInfo.qrDataUrl} alt="Sapira TV Remote QR Code" className="bigscreen-qr-img" />
                <span className="bigscreen-qr-url">
                  {remoteInfo.host}:{remoteInfo.port} · LAN LIVE
                </span>
              </div>
            ) : null}

            {remoteError && <div className="vrec-error">{remoteError}</div>}

            <button
              type="button"
              className={`library-btn ${remoteInfo?.running ? '' : 'primary'}`}
              disabled={remoteBusy || !window.sapira?.startTvRemote}
              onClick={() => void handleToggleRemote()}
            >
              <Smartphone size={14} />
              <span>
                {remoteInfo?.running
                  ? tr(language, { ro: 'Oprește Telecomanda LAN', en: 'Stop LAN Remote', it: 'Ferma Telecomando LAN' })
                  : tr(language, { ro: 'Pornește Telecomanda QR', en: 'Start QR Phone Remote', it: 'Avvia Telecomando QR' })}
              </span>
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
