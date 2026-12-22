import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Captions,
  Check,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FolderOpen,
  Globe,
  HelpCircle,
  Info,
  Languages,
  ListMusic,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  Pin,
  Play,
  Puzzle,
  Settings,
} from 'lucide-react';
import { SAPIRA_THEMES, tr, type SapiraLanguage, type SapiraTheme } from '../utils/i18n';

interface ContextMenuProps {
  position: { x: number; y: number } | null;
  hasTrack: boolean;
  isVideoMode: boolean;
  isPlaying: boolean;
  miniMode: boolean;
  alwaysOnTop: boolean;
  language: SapiraLanguage;
  theme: SapiraTheme;
  onChangeLanguage: (lang: SapiraLanguage) => void;
  onChangeTheme: (theme: SapiraTheme) => void;
  onClose: () => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenStream: () => void;
  onOpenMediaInfo: () => void;
  onTogglePlay: () => void;
  onLoadSubtitle: () => void;
  onCycleAspect: () => void;
  onScreenshot: () => void;
  onToggleMiniMode: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleQueue: () => void;
  onOpenPlugins?: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

const LANG_OPTIONS: SapiraLanguage[] = ['ro', 'en', 'it'];

export function ContextMenu({
  position,
  hasTrack,
  isVideoMode,
  isPlaying,
  miniMode,
  alwaysOnTop,
  language,
  theme,
  onChangeLanguage,
  onChangeTheme,
  onClose,
  onOpenFiles,
  onOpenFolder,
  onOpenStream,
  onOpenMediaInfo,
  onTogglePlay,
  onLoadSubtitle,
  onCycleAspect,
  onScreenshot,
  onToggleMiniMode,
  onToggleAlwaysOnTop,
  onToggleQueue,
  onOpenPlugins,
  onOpenSettings,
  onOpenShortcuts,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [themesExpanded, setThemesExpanded] = useState(false);

  useEffect(() => {
    if (!position) {
      setThemesExpanded(false);
      return;
    }
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [position, onClose]);

  if (!position) return null;

  const menuWidth = 248;
  const baseHeight = hasTrack ? (isVideoMode ? 520 : 430) : 330;
  const approxHeight = themesExpanded ? baseHeight + 210 : baseHeight;
  const left = Math.min(position.x, Math.max(8, window.innerWidth - menuWidth - 8));
  const top = Math.min(position.y, Math.max(8, window.innerHeight - Math.min(approxHeight, window.innerHeight - 16) - 8));

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  const activeThemeMeta = SAPIRA_THEMES.find((t) => t.id === theme) ?? SAPIRA_THEMES[0];
  const themeLabel = (t: (typeof SAPIRA_THEMES)[number]) =>
    language === 'ro' ? t.labelRo : language === 'it' ? t.labelIt : t.labelEn;

  return (
    <div
      ref={menuRef}
      className="context-menu"
      style={{ left, top, width: menuWidth, maxHeight: 'calc(100vh - 16px)', overflowY: 'auto' }}
      role="menu"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button className="context-item" onClick={() => run(onOpenFiles)}>
        <FilePlus2 size={14} />
        <span className="context-label">
          {tr(language, { ro: 'Deschide fișiere…', en: 'Open Media…', it: 'Apri file…' })}
        </span>
        <kbd>O</kbd>
      </button>
      <button className="context-item" onClick={() => run(onOpenFolder)}>
        <FolderOpen size={14} />
        <span className="context-label">
          {tr(language, { ro: 'Deschide folder…', en: 'Open Folder…', it: 'Apri cartella…' })}
        </span>
      </button>
      <button className="context-item" onClick={() => run(onOpenStream)}>
        <Globe size={14} />
        <span className="context-label">
          {tr(language, { ro: 'Radio & Stream URL…', en: 'Open Network Stream…', it: 'Apri stream di rete…' })}
        </span>
        <kbd>U</kbd>
      </button>

      {hasTrack && (
        <>
          <div className="context-divider" />
          <button className="context-item" onClick={() => run(onTogglePlay)}>
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            <span className="context-label">
              {isPlaying
                ? tr(language, { ro: 'Pauză', en: 'Pause', it: 'Pausa' })
                : tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}
            </span>
            <kbd>Space</kbd>
          </button>

          {isVideoMode && (
            <>
              <button className="context-item" onClick={() => run(onLoadSubtitle)}>
                <Captions size={14} />
                <span className="context-label">
                  {tr(language, { ro: 'Încarcă subtitrare…', en: 'Load Subtitles…', it: 'Carica sottotitoli…' })}
                </span>
                <kbd>C</kbd>
              </button>
              <button className="context-item" onClick={() => run(onCycleAspect)}>
                <Maximize2 size={14} />
                <span className="context-label">
                  {tr(language, { ro: 'Schimbă raport aspect', en: 'Cycle Aspect Ratio', it: 'Cambia proporzioni' })}
                </span>
                <kbd>A</kbd>
              </button>
              <button className="context-item" onClick={() => run(onScreenshot)}>
                <Camera size={14} />
                <span className="context-label">
                  {tr(language, { ro: 'Captură cadru', en: 'Screenshot Frame', it: 'Cattura fotogramma' })}
                </span>
                <kbd>S</kbd>
              </button>
            </>
          )}

          <button className="context-item" onClick={() => run(onOpenMediaInfo)}>
            <Info size={14} />
            <span className="context-label">
              {tr(language, { ro: 'Codec & Informații Media', en: 'Codec & Media Info', it: 'Codec & Info Media' })}
            </span>
            <kbd>⌘I</kbd>
          </button>

          <button className="context-item" onClick={() => run(onToggleMiniMode)}>
            <Minimize2 size={14} />
            <span className="context-label">
              {miniMode
                ? tr(language, { ro: 'Ieși din Mini-Player', en: 'Exit Mini-Player', it: 'Esci da Mini-Player' })
                : 'Mini-Player'}
            </span>
            <kbd>W</kbd>
          </button>

          {window.sapira && (
            <button className="context-item" onClick={() => run(onToggleAlwaysOnTop)}>
              <Pin size={14} />
              <span className="context-label">
                {alwaysOnTop
                  ? tr(language, { ro: 'Anulează mereu deasupra', en: 'Unpin from Top', it: 'Sblocca in primo piano' })
                  : tr(language, { ro: 'Mereu deasupra', en: 'Always on Top', it: 'Sempre in primo piano' })}
              </span>
              <kbd>T</kbd>
            </button>
          )}

          <button className="context-item" onClick={() => run(onToggleQueue)}>
            <ListMusic size={14} />
            <span className="context-label">
              {tr(language, { ro: 'Coadă & Playlist-uri', en: 'Queue & Playlists', it: 'Coda & Playlist' })}
            </span>
            <kbd>Q</kbd>
          </button>
        </>
      )}

      <div className="context-divider" />

      <div className="context-lang-row">
        <Languages size={14} />
        <span className="context-label">
          {tr(language, { ro: 'Limbă', en: 'Language', it: 'Lingua' })}
        </span>
        <div className="context-lang-pills">
          {LANG_OPTIONS.map((code) => (
            <button
              key={code}
              type="button"
              className={`context-lang-pill ${language === code ? 'is-active' : ''}`}
              onClick={() => onChangeLanguage(code)}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        className="context-item"
        aria-expanded={themesExpanded}
        onClick={() => setThemesExpanded((v) => !v)}
      >
        <Palette size={14} />
        <span className="context-label">
          {tr(language, { ro: 'Temă', en: 'Theme', it: 'Tema' })}
        </span>
        <span
          className="context-theme-dot"
          style={{ background: activeThemeMeta.swatch }}
          aria-hidden="true"
        />
        {themesExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>

      {themesExpanded && (
        <div className="context-theme-list">
          {SAPIRA_THEMES.map((t) => {
            const active = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                className={`context-theme-item ${active ? 'is-active' : ''}`}
                onClick={() => onChangeTheme(t.id)}
              >
                <span className="context-theme-dot" style={{ background: t.swatch }} aria-hidden="true" />
                <span className="context-label">{themeLabel(t)}</span>
                {active && <Check size={12} />}
              </button>
            );
          })}
        </div>
      )}

      <div className="context-divider" />

      {onOpenPlugins && (
        <button className="context-item" onClick={() => run(onOpenPlugins)}>
          <Puzzle size={14} />
          <span className="context-label">
            {tr(language, { ro: 'Extensii…', en: 'Extensions…', it: 'Estensioni…' })}
          </span>
        </button>
      )}

      <button className="context-item accent" onClick={() => run(onOpenSettings)}>
        <Settings size={14} />
        <span className="context-label">
          {tr(language, { ro: 'Setări…', en: 'Settings…', it: 'Impostazioni…' })}
        </span>
        <kbd>,</kbd>
      </button>

      <button className="context-item" onClick={() => run(onOpenShortcuts)}>
        <HelpCircle size={14} />
        <span className="context-label">
          {tr(language, { ro: 'Scurtături tastatură', en: 'Keyboard Shortcuts', it: 'Scorciatoie tastiera' })}
        </span>
        <kbd>?</kbd>
      </button>
    </div>
  );
}
