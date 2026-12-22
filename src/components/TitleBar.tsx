import { memo, useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  Check,
  ChevronDown,
  FilePlus2,
  FileText,
  FolderOpen,
  Globe,
  HelpCircle,
  Info,
  Library,
  ListMusic,
  Minimize2,
  Minus,
  Pin,
  Puzzle,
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
  type SapiraInterfaceMode,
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
  libraryOpen?: boolean;
  queueCount: number;
  queueOpen: boolean;
  queuePinned?: boolean;
  settingsOpen: boolean;
  isFullscreen: boolean;
  hudVisible: boolean;
  language?: SapiraLanguage;
  theme?: SapiraTheme;
  interfaceMode?: SapiraInterfaceMode;
  onToggleInterfaceMode?: () => void;
  onOpenCinemaCatalog?: () => void;
  onOpenPodcast?: () => void;
  isPodcastActive?: boolean;
  onSwitchSourceMode?: (target: 'music' | 'radio' | 'jamendo') => void;
  onOpenCommandPalette: () => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenLibrary?: () => void;
  onOpenStream: () => void;
  onOpenMediaInfo: () => void;
  onOpenLocalEditor?: () => void;
  onOpenPdfReader?: () => void;
  onOpenPptxViewer?: () => void;
  onOpenEpubReader?: () => void;
  onOpenVoiceMemo?: () => void;
  onOpenVideoRecorder?: () => void;
  onOpenYouTubeStream?: () => void;
  onOpenBigScreen?: () => void;
  bigScreenActive?: boolean;
  onOpenCodecLibrary?: () => void;
  onOpenPlugins?: () => void;
  onOpenAudiobooks?: () => void;
  onOpenAudioLab?: () => void;
  onOpenCinemaPlus?: () => void;
  onOpenClips?: () => void;
  onOpenBackup?: () => void;
  onOpenWhatsNew?: () => void;
  onCheckUpdates?: () => void;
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
  libraryOpen = false,
  queueCount,
  queueOpen,
  queuePinned = false,
  settingsOpen,
  isFullscreen,
  hudVisible,
  language = 'ro',
  theme = 'sapphire',
  interfaceMode = 'classic',
  onToggleInterfaceMode,
  onOpenCinemaCatalog,
  onOpenPodcast,
  isPodcastActive = false,
  onSwitchSourceMode,
  onOpenCommandPalette,
  onOpenFiles,
  onOpenFolder,
  onOpenLibrary,
  onOpenStream,
  onOpenMediaInfo,
  onOpenLocalEditor,
  onOpenPdfReader,
  onOpenPptxViewer,
  onOpenEpubReader,
  onOpenVoiceMemo,
  onOpenVideoRecorder,
  onOpenYouTubeStream,
  onOpenBigScreen,
  bigScreenActive = false,
  onOpenCodecLibrary,
  onOpenPlugins,
  onOpenAudioLab,
  onOpenCinemaPlus,
  onOpenClips,
  onOpenBackup,
  onOpenWhatsNew,
  onCheckUpdates,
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
  const [studioView, setStudioView] = useState<'main' | 'theme' | 'language'>('main');
  const studioRef = useRef<HTMLDivElement | null>(null);

  const isJamendoActive = currentTrack?.remoteSource === 'jamendo';
  const isRadioActive = Boolean(currentTrack?.isRemote && currentTrack.kind === 'audio' && !currentTrack.remoteSource && !isPodcastActive);
  const isMusicActive = Boolean(currentTrack && !currentTrack.isRemote && currentTrack.kind === 'audio');

  useEffect(() => {
    if (!studioOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (studioRef.current && !studioRef.current.contains(target)) {
        setStudioOpen(false);
        setStudioView('main');
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStudioOpen(false);
        setStudioView('main');
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [studioOpen]);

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
          {onOpenPodcast && (
            <button
              type="button"
              className={`sh-mode-btn ${isPodcastActive ? 'active' : ''}`}
              aria-pressed={isPodcastActive}
              aria-haspopup="dialog"
              onClick={onOpenPodcast}
            >
              Stories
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
            className="icon-btn"
            onClick={onOpenFiles}
            title={tr(language, {
              ro: 'Deschide fișiere (O)',
              en: 'Open files (O)',
              it: 'Apri file (O)',
            })}
            aria-label={tr(language, { ro: 'Deschide fișiere', en: 'Open files', it: 'Apri file' })}
          >
            <FilePlus2 size={15} />
          </button>

          {onOpenLibrary && (
            <button
              type="button"
              className={`nav-pill-btn ${libraryOpen ? 'active' : ''}`}
              onClick={onOpenLibrary}
              title={tr(language, {
                ro: 'Bibliotecă locală',
                en: 'Local library',
                it: 'Libreria locale',
              })}
              aria-label={tr(language, { ro: 'Bibliotecă', en: 'Library', it: 'Libreria' })}
            >
              <Library size={14} />
              <span className="nav-pill-label">{tr(language, { ro: 'Bibliotecă', en: 'Library', it: 'Libreria' })}</span>
            </button>
          )}

          <button
            type="button"
            className={`nav-pill-btn nav-pill-compact ${queueOpen || queuePinned ? 'active' : ''}`}
            onClick={onToggleQueue}
            title={tr(language, {
              ro: 'Coadă & Playlisturi (Q)',
              en: 'Queue & Playlists (Q)',
              it: 'Coda e Playlist (Q)',
            })}
            aria-label={tr(language, { ro: 'Coadă', en: 'Queue', it: 'Coda' })}
          >
            <ListMusic size={14} />
            {queueCount > 0 && <span className="nav-pill-badge">{queueCount}</span>}
          </button>

          <div className="header-popover-wrap" ref={studioRef}>
            <button
              type="button"
              className={`nav-pill-btn ${studioOpen || settingsOpen ? 'active' : ''}`}
              aria-expanded={studioOpen}
              aria-haspopup="menu"
              title="Studio"
              onClick={() => {
                setStudioView('main');
                setStudioOpen((v) => !v);
              }}
            >
              <Sparkles size={14} />
              <span className="nav-pill-label">Studio</span>
              <ChevronDown size={12} />
            </button>

            {studioOpen && (
              <div className="sp-popover" role="menu" aria-label="Studio">
                <div className="sp-studio-top">
                  <h2>
                    {studioView === 'theme'
                      ? tr(language, { ro: 'Aspect și temă', en: 'Appearance & Theme', it: 'Aspetto e Tema' })
                      : studioView === 'language'
                        ? tr(language, { ro: 'Limbă', en: 'Language', it: 'Lingua' })
                        : 'Studio'}
                  </h2>
                  <button
                    type="button"
                    className="sp-close"
                    aria-label={tr(language, { ro: 'Închide Studio', en: 'Close Studio', it: 'Chiudi Studio' })}
                    onClick={() => {
                      setStudioOpen(false);
                      setStudioView('main');
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>

                {studioView === 'main' ? (
                  <>
                    <div className="sp-studio-quick">
                      <button
                        type="button"
                        className="sp-studio-quick-btn"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenFiles();
                        }}
                      >
                        <FilePlus2 size={18} />
                        <span>{tr(language, { ro: 'Fișiere', en: 'Files', it: 'File' })}</span>
                      </button>
                      <button
                        type="button"
                        className="sp-studio-quick-btn"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenFolder();
                        }}
                      >
                        <FolderOpen size={18} />
                        <span>{tr(language, { ro: 'Folder', en: 'Folder', it: 'Cartella' })}</span>
                      </button>
                      <button
                        type="button"
                        className="sp-studio-quick-btn"
                        onClick={() => {
                          setStudioOpen(false);
                          onOpenStream();
                        }}
                      >
                        <Sparkles size={18} />
                        <span>URL / Radio</span>
                      </button>
                    </div>

                    <div className="sp-studio-grid">
                      <div>
                        <section className="sp-studio-group">
                          <h3>{tr(language, { ro: 'Studio și Cinema', en: 'Studio & Cinema', it: 'Studio e Cinema' })}</h3>

                          {onOpenLocalEditor && (
                            <button
                              type="button"
                              className="sp-studio-item"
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
                                        ro: 'Editor audio și video',
                                        en: 'Audio & Video Editor',
                                        it: 'Editor Audio e Video',
                                      })}
                              </span>
                              <span className="sp-studio-key">
                                <Scissors size={14} />
                              </span>
                            </button>
                          )}

                          {onOpenAudioLab && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenAudioLab();
                              }}
                            >
                              <span>Audio Lab &amp; DSP</span>
                              <span className="sp-studio-key">
                                <SlidersHorizontal size={14} />
                              </span>
                            </button>
                          )}

                          {onOpenCinemaPlus && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenCinemaPlus();
                              }}
                            >
                              <span>Cinema Plus</span>
                              <span className="sp-studio-key">›</span>
                            </button>
                          )}

                          {onOpenClips && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenClips();
                              }}
                            >
                              <span>
                                {tr(language, {
                                  ro: 'Semne și fragmente A–B',
                                  en: 'Bookmarks & A–B Clips',
                                  it: 'Segnalibri e Clip A–B',
                                })}
                              </span>
                              <span className="sp-studio-key">K</span>
                            </button>
                          )}

                          {onOpenVoiceMemo && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenVoiceMemo();
                              }}
                            >
                              <span>Voice Memo Studio</span>
                              <span className="sp-studio-key">›</span>
                            </button>
                          )}

                          {onOpenVideoRecorder && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenVideoRecorder();
                              }}
                            >
                              <span>Video Recorder Studio</span>
                              <span className="sp-studio-key">›</span>
                            </button>
                          )}

                          {onOpenYouTubeStream && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenYouTubeStream();
                              }}
                            >
                              <span>YouTube Stream Studio</span>
                              <span className="sp-studio-key">›</span>
                            </button>
                          )}
                        </section>

                        {(onOpenPdfReader || onOpenPptxViewer || onOpenEpubReader) && (
                          <section className="sp-studio-group">
                            <h3>{tr(language, { ro: 'Documente', en: 'Documents', it: 'Documenti' })}</h3>
                            <div className="sp-studio-docs">
                              {onOpenPdfReader && (
                                <button
                                  type="button"
                                  className="sp-btn is-sm"
                                  onClick={() => {
                                    setStudioOpen(false);
                                    onOpenPdfReader();
                                  }}
                                >
                                  <FileText size={13} />
                                  <span>PDF</span>
                                </button>
                              )}
                              {onOpenPptxViewer && (
                                <button
                                  type="button"
                                  className="sp-btn is-sm"
                                  onClick={() => {
                                    setStudioOpen(false);
                                    onOpenPptxViewer();
                                  }}
                                >
                                  <FileText size={13} />
                                  <span>PPTX</span>
                                </button>
                              )}
                              {onOpenEpubReader && (
                                <button
                                  type="button"
                                  className="sp-btn is-sm"
                                  onClick={() => {
                                    setStudioOpen(false);
                                    onOpenEpubReader();
                                  }}
                                >
                                  <BookOpen size={13} />
                                  <span>EPUB</span>
                                </button>
                              )}
                            </div>
                          </section>
                        )}
                      </div>

                      <div>
                        <section className="sp-studio-group">
                          <h3>{tr(language, { ro: 'Extensii și Big Screen', en: 'Extensions & Big Screen', it: 'Estensioni e Big Screen' })}</h3>

                          {onOpenBigScreen && (
                            <button
                              type="button"
                              className={`sp-studio-item ${bigScreenActive ? 'is-accent' : ''}`}
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenBigScreen();
                              }}
                            >
                              <span>
                                {tr(language, {
                                  ro: bigScreenActive ? 'Big Screen TV (Activ)' : 'Big Screen TV',
                                  en: bigScreenActive ? 'Big Screen TV (Active)' : 'Big Screen TV',
                                  it: bigScreenActive ? 'Big Screen TV (Attivo)' : 'Big Screen TV',
                                })}
                              </span>
                              <span className="sp-studio-key">F10</span>
                            </button>
                          )}

                          {onOpenPlugins && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenPlugins();
                              }}
                            >
                              <span>{tr(language, { ro: 'Manager extensii', en: 'Extensions Manager', it: 'Gestione Estensioni' })}</span>
                              <span className="sp-studio-key">
                                <Puzzle size={14} />
                              </span>
                            </button>
                          )}
                        </section>

                        <section className="sp-studio-group">
                          <h3>{tr(language, { ro: 'Aspect și sistem', en: 'Appearance & System', it: 'Aspetto e Sistema' })}</h3>

                          {onOpenCodecLibrary && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenCodecLibrary();
                              }}
                            >
                              <span>{tr(language, { ro: 'Codec Library și Engine', en: 'Codec Library & Engine', it: 'Libreria Codec e Engine' })}</span>
                              <span className="sp-studio-key">›</span>
                            </button>
                          )}

                          {onSetTheme && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => setStudioView('theme')}
                            >
                              <span>{tr(language, { ro: 'Aspect și temă', en: 'Appearance & Theme', it: 'Aspetto e Tema' })}</span>
                              <span className="sp-studio-key">›</span>
                            </button>
                          )}

                          {onSetLanguage && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => setStudioView('language')}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                <Globe size={13} />
                                {tr(language, { ro: 'Limbă', en: 'Language', it: 'Lingua' })}
                              </span>
                              <span className="sp-studio-key">{language.toUpperCase()} ›</span>
                            </button>
                          )}

                          {onOpenBackup && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenBackup();
                              }}
                            >
                              <span>{tr(language, { ro: 'Backup JSON (Web ↔ Desktop)', en: 'Backup JSON (Web ↔ Desktop)', it: 'Backup JSON (Web ↔ Desktop)' })}</span>
                              <span className="sp-studio-key">›</span>
                            </button>
                          )}

                          {currentTrack && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenMediaInfo();
                              }}
                            >
                              <span>{tr(language, { ro: 'Informații Media & Codec', en: 'Media & Codec Info', it: 'Info Media e Codec' })}</span>
                              <span className="sp-studio-key">
                                <Info size={14} />
                              </span>
                            </button>
                          )}

                          {onOpenWhatsNew && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onOpenWhatsNew();
                              }}
                            >
                              <span>{tr(language, { ro: 'Ce e nou', en: "What's New", it: 'Novità' })}</span>
                              <span className="sp-studio-key">
                                <Sparkles size={14} />
                              </span>
                            </button>
                          )}

                          {onCheckUpdates && (
                            <button
                              type="button"
                              className="sp-studio-item"
                              onClick={() => {
                                setStudioOpen(false);
                                onCheckUpdates();
                              }}
                            >
                              <span>{tr(language, { ro: 'Verifică actualizări', en: 'Check for Updates', it: 'Controlla aggiornamenti' })}</span>
                              <span className="sp-studio-key">
                                <ArrowDownToLine size={14} />
                              </span>
                            </button>
                          )}

                          <a
                            href={`https://sapiraplayer.com/${language}/guide/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="sp-studio-item"
                            style={{ textDecoration: 'none' }}
                            onClick={() => setStudioOpen(false)}
                          >
                            <span>{tr(language, { ro: 'Ghid Sapira', en: 'Sapira Guide', it: 'Guida Sapira' })}</span>
                            <span className="sp-studio-key">↗</span>
                          </a>

                          <button
                            type="button"
                            className="sp-studio-item"
                            onClick={() => {
                              setStudioOpen(false);
                              onToggleSettings();
                            }}
                          >
                            <span>{tr(language, { ro: 'Setări generale', en: 'Settings', it: 'Impostazioni' })}</span>
                            <span className="sp-studio-key">
                              <Settings size={14} />
                            </span>
                          </button>

                          <button
                            type="button"
                            className="sp-studio-item"
                            onClick={() => {
                              setStudioOpen(false);
                              onToggleShortcuts();
                            }}
                          >
                            <span>{tr(language, { ro: 'Scurtături tastatură', en: 'Keyboard shortcuts', it: 'Scorciatoie tastiera' })}</span>
                            <span className="sp-studio-key">
                              <HelpCircle size={14} />
                            </span>
                          </button>
                        </section>
                      </div>
                    </div>
                  </>
                ) : studioView === 'theme' ? (
                  <div className="sp-studio-subview">
                    <button
                      type="button"
                      className="sp-studio-item"
                      onClick={() => setStudioView('main')}
                    >
                      <span>← Studio</span>
                    </button>
                    {SAPIRA_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        className={`sp-studio-item ${theme === th.id ? 'is-accent' : ''}`}
                        onClick={() => {
                          onSetTheme?.(th.id);
                          setStudioOpen(false);
                          setStudioView('main');
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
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
                  </div>
                ) : (
                  <div className="sp-studio-subview">
                    <button
                      type="button"
                      className="sp-studio-item"
                      onClick={() => setStudioView('main')}
                    >
                      <span>← Studio</span>
                    </button>
                    {LOCALES.map((loc) => (
                      <button
                        key={loc.code}
                        type="button"
                        className={`sp-studio-item ${language === loc.code ? 'is-accent' : ''}`}
                        onClick={() => {
                          onSetLanguage?.(loc.code);
                          setStudioOpen(false);
                          setStudioView('main');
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
          </div>

          {onToggleInterfaceMode && (
            <button
              type="button"
              className="interface-pill-toggle"
              onClick={onToggleInterfaceMode}
              aria-label={tr(language, {
                ro: 'Comută interfața Sapira Pure / Classic',
                en: 'Switch Sapira Pure / Classic interface',
                it: 'Cambia interfaccia Sapira Pure / Classic',
              })}
              title={interfaceMode === 'pure' ? 'Sapira Pure' : 'Sapira Classic'}
            >
              <span>{interfaceMode === 'pure' ? 'Pure' : 'Classic'}</span>
              <span className="interface-pill-dot" aria-hidden="true" />
            </button>
          )}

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
