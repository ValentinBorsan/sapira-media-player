import { memo, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FilePlus2,
  FileText,
  FolderOpen,
  Globe,
  HelpCircle,
  Info,
  ListMusic,
  Minimize2,
  Minus,
  Pin,
  Search,
  Scissors,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { MediaTrack } from '../types/media';
import {
  getThemeLabel,
  SAPIRA_THEMES,
  tr,
  type SapiraLanguage,
  type SapiraTheme,
} from '../utils/i18n';

interface TitleBarProps {
  currentTrack: MediaTrack | null;
  displayTitle: string | null;
  isPlaying: boolean;
  isVideoMode?: boolean;
  isTranscoding?: boolean;
  alwaysOnTop: boolean;
  queueCount: number;
  queueOpen: boolean;
  queuePinned?: boolean;
  settingsOpen: boolean;
  isFullscreen: boolean;
  hudVisible: boolean;
  language?: SapiraLanguage;
  theme?: SapiraTheme;
  onOpenCinemaCatalog?: () => void;
  onSwitchSourceMode?: (target: 'music' | 'radio' | 'jamendo') => void;
  onOpenCommandPalette: () => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenStream: () => void;
  onOpenMediaInfo: () => void;
  onOpenLocalEditor?: () => void;
  onOpenPdfReader?: () => void;
  onOpenAudioLab?: () => void;
  onOpenCinemaPlus?: () => void;
  onOpenClips?: () => void;
  onOpenBackup?: () => void;
  onSetLanguage?: (lang: SapiraLanguage) => void;
  onSetTheme?: (theme: SapiraTheme) => void;
  onToggleAlwaysOnTop: () => void;
  onToggleMiniMode: () => void;
  onToggleQueue: () => void;
  onToggleSettings: () => void;
  onToggleShortcuts: () => void;
}

const LOCALES: Array<{ code: SapiraLanguage; label: string }> = [
  { code: 'ro', label: 'Română' },
  { code: 'en', label: 'English' },
  { code: 'it', label: 'Italiano' },
];

export const TitleBar = memo(function TitleBar({
  currentTrack,
  displayTitle,
  isPlaying,
  isVideoMode = false,
  isTranscoding,
  alwaysOnTop,
  queueCount,
  queueOpen,
  queuePinned = false,
  settingsOpen,
  isFullscreen,
  hudVisible,
  language = 'ro',
  theme = 'sapphire',
  onOpenCinemaCatalog,
  onSwitchSourceMode,
  onOpenCommandPalette,
  onOpenFiles,
  onOpenFolder,
  onOpenStream,
  onOpenMediaInfo,
  onOpenLocalEditor,
  onOpenPdfReader,
  onOpenAudioLab,
  onOpenCinemaPlus,
  onOpenClips,
  onOpenBackup,
  onSetLanguage,
  onSetTheme,
  onToggleAlwaysOnTop,
  onToggleMiniMode,
  onToggleQueue,
  onToggleSettings,
  onToggleShortcuts,
}: TitleBarProps) {
  const isElectron = Boolean(window.sapira);
  const isMac = window.sapira?.platform === 'darwin';

  const [studioOpen, setStudioOpen] = useState(false);
  const [themeView, setThemeView] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const studioRef = useRef<HTMLDivElement | null>(null);
  const langRef = useRef<HTMLDivElement | null>(null);

  const isJamendoActive = currentTrack?.remoteSource === 'jamendo';
  const isRadioActive = Boolean(currentTrack?.isRemote && currentTrack.kind === 'audio' && !isJamendoActive);
  const isMusicActive = Boolean(currentTrack && !currentTrack.isRemote && currentTrack.kind === 'audio');

  useEffect(() => {
    if (!studioOpen && !langOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (studioOpen && studioRef.current && !studioRef.current.contains(target)) {
        setStudioOpen(false);
        setThemeView(false);
      }
      if (langOpen && langRef.current && !langRef.current.contains(target)) {
        setLangOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStudioOpen(false);
        setThemeView(false);
        setLangOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [studioOpen, langOpen]);

  return (
    <header
      className={[
        'titlebar',
        isMac ? 'is-mac' : '',
        isVideoMode ? 'is-video' : '',
        isFullscreen ? 'is-fullscreen' : '',
        !hudVisible ? 'hud-hidden' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="titlebar-left">
        <div className="titlebar-brand">
          <img src="./sapira-prism.svg" alt="" className="titlebar-logo-img" />
          <span className="sapira-wordmark" translate="no">
            <span>SAPIRA</span>
            <small>PLAYER</small>
          </span>
        </div>

        <div
          className="sh-modes"
          role="group"
          aria-label={tr(language, {
            ro: 'Mod de ascultare',
            en: 'Listening mode',
            it: 'Modalità di ascolto',
          })}
        >
          <button
            type="button"
            className={`sh-mode-btn ${isMusicActive ? 'active' : ''}`}
            aria-pressed={isMusicActive}
            onClick={() => (onSwitchSourceMode ? onSwitchSourceMode('music') : onOpenFiles())}
          >
            {tr(language, { ro: 'Muzică', en: 'Music', it: 'Musica' })}
          </button>
          <button
            type="button"
            className={`sh-mode-btn ${isRadioActive ? 'active' : ''}`}
            aria-pressed={isRadioActive}
            onClick={() => (onSwitchSourceMode ? onSwitchSourceMode('radio') : onOpenStream())}
          >
            Radio
          </button>
          {onSwitchSourceMode && (
            <button
              type="button"
              className={`sh-mode-btn ${isJamendoActive ? 'active' : ''}`}
              aria-pressed={isJamendoActive}
              onClick={() => onSwitchSourceMode('jamendo')}
            >
              Jamendo
            </button>
          )}
          {onOpenCinemaCatalog && (
            <button type="button" className="sh-mode-btn" aria-haspopup="dialog" onClick={onOpenCinemaCatalog}>
              Cinema
            </button>
          )}
        </div>
      </div>

      <div className="titlebar-center">
        {currentTrack && isVideoMode && (
          <div
            className="track-pill"
            title={`${displayTitle || currentTrack.name} — ${tr(language, {
              ro: 'Click pentru informații media & codec',
              en: 'Click for media & codec info',
              it: 'Clic per info media e codec',
            })}`}
            onClick={onOpenMediaInfo}
            style={{ cursor: 'pointer' }}
          >
            <span className={`signal-dot ${isPlaying ? 'live' : ''}`} />
            <span className="track-pill-title">{displayTitle || currentTrack.name}</span>
            <span className="format-badge">
              {currentTrack.ext}
              {isTranscoding ? ' · FF' : ''}
            </span>
          </div>
        )}
      </div>

      <div className="titlebar-right">
        <div className="titlebar-actions">
          <button
            type="button"
            className="nav-pill-btn"
            onClick={onOpenFiles}
            title={tr(language, {
              ro: 'Deschide fișiere (O)',
              en: 'Open files (O)',
              it: 'Apri file (O)',
            })}
          >
            <FilePlus2 size={14} />
            <span>{tr(language, { ro: 'Deschide', en: 'Open', it: 'Apri' })}</span>
          </button>

          <button
            type="button"
            className={`nav-pill-btn ${queueOpen || queuePinned ? 'active' : ''}`}
            onClick={onToggleQueue}
            title={tr(language, {
              ro: 'Coadă & Playlisturi (Q)',
              en: 'Queue & Playlists (Q)',
              it: 'Coda e Playlist (Q)',
            })}
          >
            <ListMusic size={14} />
            <span>{tr(language, { ro: 'Coadă', en: 'Queue', it: 'Coda' })}</span>
            {queueCount > 0 && <span className="nav-pill-badge">{queueCount}</span>}
          </button>

          <div className="header-popover-wrap" ref={studioRef}>
            <button
              type="button"
              className={`nav-pill-btn ${studioOpen || settingsOpen ? 'active' : ''}`}
              aria-expanded={studioOpen}
              aria-haspopup="menu"
              onClick={() => {
                setLangOpen(false);
                setThemeView(false);
                setStudioOpen((v) => !v);
              }}
            >
              <Sparkles size={14} />
              <span>Studio</span>
              <ChevronDown size={13} />
            </button>

            {studioOpen && (
              <div className="header-dropdown" role="menu">
                {!themeView ? (
                  <>
                    <button
                      type="button"
                      className="header-dropdown-item"
                      onClick={() => {
                        setStudioOpen(false);
                        onOpenFolder();
                      }}
                    >
                      <span>{tr(language, { ro: 'Deschide folder', en: 'Open folder', it: 'Apri cartella' })}</span>
                      <FolderOpen size={14} />
                    </button>
                    <button
                      type="button"
                      className="header-dropdown-item"
                      onClick={() => {
                        setStudioOpen(false);
                        onOpenStream();
                      }}
                    >
                      <span>{tr(language, { ro: 'Radio Live & Flux URL', en: 'Live Radio & Stream URL', it: 'Radio Live e URL' })}</span>
                      <small>U</small>
                    </button>

                    <div className="header-dropdown-sep" />

                    {onOpenLocalEditor && (
                      <button
                        type="button"
                        className="header-dropdown-item"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenLocalEditor();
                        }}
                      >
                        <span>
                          {currentTrack && !currentTrack.isRemote && currentTrack.kind === 'video'
                            ? tr(language, { ro: 'Editor video', en: 'Video editor', it: 'Editor video' })
                            : currentTrack && !currentTrack.isRemote && currentTrack.kind === 'audio'
                              ? tr(language, { ro: 'Editor audio', en: 'Audio editor', it: 'Editor audio' })
                              : tr(language, {
                                  ro: 'Editor Audio & Video',
                                  en: 'Audio & Video Editor',
                                  it: 'Editor Audio & Video',
                                })}
                        </span>
                        <Scissors size={14} />
                      </button>
                    )}

                    {onOpenAudioLab && (
                      <button
                        type="button"
                        className="header-dropdown-item"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenAudioLab();
                        }}
                      >
                        <span>Audio Lab & Studio DSP</span>
                        <SlidersHorizontal size={14} />
                      </button>
                    )}

                    {onOpenCinemaPlus && (
                      <button
                        type="button"
                        className="header-dropdown-item"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenCinemaPlus();
                        }}
                      >
                        <span>Cinema Plus</span>
                        <small>{tr(language, { ro: 'Video / Sub', en: 'Video / Sub', it: 'Video / Sub' })}</small>
                      </button>
                    )}

                    {onOpenClips && (
                      <button
                        type="button"
                        className="header-dropdown-item"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenClips();
                        }}
                      >
                        <span>{tr(language, { ro: 'Semne & Fragmente A–B', en: 'Bookmarks & A–B Clips', it: 'Segnalibri e Clip A–B' })}</span>
                        <small>K</small>
                      </button>
                    )}

                    {onOpenPdfReader && (
                      <button
                        type="button"
                        className="header-dropdown-item"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenPdfReader();
                        }}
                      >
                        <span>{tr(language, { ro: 'Cititor PDF', en: 'PDF Reader', it: 'Lettore PDF' })}</span>
                        <FileText size={14} />
                      </button>
                    )}

                    <div className="header-dropdown-sep" />

                    {onSetTheme && (
                      <button
                        type="button"
                        className="header-dropdown-item"
                        onClick={() => setThemeView(true)}
                      >
                        <span>{tr(language, { ro: 'Aspect & Temă', en: 'Appearance & Theme', it: 'Aspetto e Tema' })}</span>
                        <small>→</small>
                      </button>
                    )}

                    {onOpenBackup && (
                      <button
                        type="button"
                        className="header-dropdown-item"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenBackup();
                        }}
                      >
                        <span>{tr(language, { ro: 'Backup JSON (Web ↔ Desktop)', en: 'Backup JSON (Web ↔ Desktop)', it: 'Backup JSON (Web ↔ Desktop)' })}</span>
                      </button>
                    )}

                    {currentTrack && (
                      <button
                        type="button"
                        className="header-dropdown-item"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenMediaInfo();
                        }}
                      >
                        <span>{tr(language, { ro: 'Informații Media & Codec', en: 'Media & Codec Info', it: 'Info Media e Codec' })}</span>
                        <Info size={14} />
                      </button>
                    )}

                    <button
                      type="button"
                      className="header-dropdown-item"
                      onClick={() => {
                        setStudioOpen(false);
                        onToggleSettings();
                      }}
                    >
                      <span>{tr(language, { ro: 'Setări generale', en: 'Settings', it: 'Impostazioni' })}</span>
                      <Settings size={14} />
                    </button>

                    <button
                      type="button"
                      className="header-dropdown-item"
                      onClick={() => {
                        setStudioOpen(false);
                        onToggleShortcuts();
                      }}
                    >
                      <span>{tr(language, { ro: 'Scurtături tastatură', en: 'Keyboard shortcuts', it: 'Scorciatoie tastiera' })}</span>
                      <HelpCircle size={14} />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="header-dropdown-item"
                      onClick={() => setThemeView(false)}
                    >
                      <span>← Studio</span>
                    </button>
                    <div className="header-dropdown-sep" />
                    {SAPIRA_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        className={`header-dropdown-item ${theme === th.id ? 'selected' : ''}`}
                        onClick={() => {
                          onSetTheme?.(th.id);
                          setStudioOpen(false);
                          setThemeView(false);
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              width: 12,
                              height: 12,
                              borderRadius: '50%',
                              background: th.swatch,
                              flexShrink: 0,
                            }}
                          />
                          {getThemeLabel(th, language)}
                        </span>
                        {theme === th.id && <Check size={14} />}
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onOpenCommandPalette}
            title={tr(language, {
              ro: 'Paletă de comenzi (⌘K / Ctrl+K)',
              en: 'Command palette (⌘K / Ctrl+K)',
              it: 'Palette comandi (⌘K / Ctrl+K)',
            })}
            aria-label="Command palette"
          >
            <Search size={15} />
          </button>

          {onSetLanguage && (
            <div className="header-popover-wrap" ref={langRef}>
              <button
                type="button"
                className={`nav-pill-btn ${langOpen ? 'active' : ''}`}
                style={{ padding: '0 10px', gap: 5, fontSize: 12, fontWeight: 600 }}
                aria-expanded={langOpen}
                aria-label={tr(language, { ro: 'Limbă', en: 'Language', it: 'Lingua' })}
                onClick={() => {
                  setStudioOpen(false);
                  setLangOpen((v) => !v);
                }}
              >
                <Globe size={13} />
                <span>{language.toUpperCase()}</span>
                <ChevronDown size={12} />
              </button>

              {langOpen && (
                <div className="header-dropdown compact" role="menu">
                  {LOCALES.map((loc) => (
                    <button
                      key={loc.code}
                      type="button"
                      className={`header-dropdown-item ${language === loc.code ? 'selected' : ''}`}
                      onClick={() => {
                        onSetLanguage(loc.code);
                        setLangOpen(false);
                      }}
                    >
                      <span>{loc.label}</span>
                      {language === loc.code && <Check size={14} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {currentTrack && (
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleMiniMode}
              title={tr(language, {
                ro: 'Mini-Player flotant (W)',
                en: 'Floating Mini-Player (W)',
                it: 'Mini-Player flottante (W)',
              })}
              aria-label="Enter mini player"
            >
              <Minimize2 size={15} />
            </button>
          )}

          {isElectron && (
            <button
              type="button"
              className={`icon-btn ${alwaysOnTop ? 'active' : ''}`}
              onClick={onToggleAlwaysOnTop}
              title={
                alwaysOnTop
                  ? tr(language, { ro: 'Desprinde fereastra (T)', en: 'Unpin window (T)', it: 'Sblocca finestra (T)' })
                  : tr(language, { ro: 'Mereu deasupra (T)', en: 'Always on top (T)', it: 'Sempre in primo piano (T)' })
              }
              aria-label="Toggle always on top"
            >
              <Pin size={14} />
            </button>
          )}

          {isElectron && !isMac && (
            <div className="window-controls">
              <button
                type="button"
                className="window-btn"
                onClick={() => window.sapira?.minimize()}
                aria-label="Minimize"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className="window-btn"
                onClick={() => window.sapira?.maximize()}
                aria-label="Maximize"
              >
                <Square size={12} />
              </button>
              <button
                type="button"
                className="window-btn close"
                onClick={() => window.sapira?.close()}
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
});
