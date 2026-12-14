import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Command,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Languages,
  Library,
  ListMusic,
  Music,
  Palette,
  Podcast,
  Puzzle,
  Scissors,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { MediaTrack } from '../types/media';
import { getThemeLabel, SAPIRA_THEMES, STRINGS, tr, type SapiraLanguage, type SapiraTheme } from '../utils/i18n';
import type { SavedPlaylist } from '../utils/playlists';
import type { RecentMediaEntry } from '../utils/recents';

export interface PaletteActionItem {
  id: string;
  title: string;
  subtitle: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  language: SapiraLanguage;
  queue: MediaTrack[];
  playlists: SavedPlaylist[];
  recents: RecentMediaEntry[];
  onClose: () => void;
  onSelectQueueTrack: (index: number) => void;
  onPlayPlaylist: (playlistId: string) => void;
  onPlayRecent: (entry: RecentMediaEntry) => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenLibrary?: () => void;
  onOpenPodcast?: () => void;
  onOpenPlugins?: () => void;
  onOpenAudiobooks?: () => void;
  onOpenStream: () => void;
  onOpenLocalEditor?: () => void;
  onOpenPdfReader?: () => void;
  onOpenSettings: () => void;
  onToggleEq: () => void;
  onToggleAmbilight: () => void;
  onSetTheme: (theme: SapiraTheme) => void;
  onSetLanguage: (lang: SapiraLanguage) => void;
}

export function CommandPalette({
  open,
  language,
  queue,
  playlists,
  recents,
  onClose,
  onSelectQueueTrack,
  onPlayPlaylist,
  onPlayRecent,
  onOpenFiles,
  onOpenFolder,
  onOpenLibrary,
  onOpenPodcast,
  onOpenPlugins,
  onOpenAudiobooks,
  onOpenStream,
  onOpenLocalEditor,
  onOpenPdfReader,
  onOpenSettings,
  onToggleEq,
  onToggleAmbilight,
  onSetTheme,
  onSetLanguage,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const t = STRINGS[language];

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<PaletteActionItem[]>(() => {
    const all: PaletteActionItem[] = [];

    // 1. Queue items
    queue.forEach((track, idx) => {
      all.push({
        id: `q-${track.id}`,
        title: track.name,
        subtitle: `${t.queue} · ${track.ext}`,
        icon: track.kind === 'video' ? <Film size={14} /> : <Music size={14} />,
        run: () => onSelectQueueTrack(idx),
      });
    });

    // 2. Playlists
    playlists.forEach((pl) => {
      all.push({
        id: `pl-${pl.id}`,
        title: pl.name,
        subtitle: `${t.playlists} · ${pl.tracks.length} items`,
        icon: <ListMusic size={14} />,
        run: () => onPlayPlaylist(pl.id),
      });
    });

    // 3. Quick Commands
    all.push(
      {
        id: 'cmd-open-files',
        title: t.openMedia,
        subtitle: tr(language, {
          ro: 'Alege fișiere din PC',
          en: 'Pick media files from PC',
          it: 'Scegli file multimediali dal PC',
        }),
        shortcut: 'O',
        icon: <Film size={14} />,
        run: onOpenFiles,
      },
      {
        id: 'cmd-open-folder',
        title: t.openFolder,
        subtitle: tr(language, {
          ro: 'Scanează un folder media',
          en: 'Scan a media folder',
          it: 'Scansiona una cartella multimediale',
        }),
        icon: <FolderOpen size={14} />,
        run: onOpenFolder,
      },
      {
        id: 'cmd-open-stream',
        title: t.openUrl,
        subtitle: 'HLS (.m3u8) / Radio Global / HTTP',
        shortcut: 'U',
        icon: <Globe size={14} />,
        run: onOpenStream,
      },
      ...(onOpenLocalEditor
        ? [
            {
              id: 'cmd-local-editor',
              title: tr(language, {
                ro: 'Editor Audio & Video (Tăiere, Îmbinare, Export)',
                en: 'Audio & Video Editor (Trim, Cut, Join, Export)',
                it: 'Editor Audio & Video (Taglia, Unisci, Esporta)',
              }),
              subtitle: tr(language, {
                ro: 'Studio Local · Waveform & Multi-Clip',
                en: 'Local Studio · Waveform & Multi-Clip',
                it: 'Studio Locale · Waveform & Multi-Clip',
              }),
              icon: <Scissors size={14} />,
              run: onOpenLocalEditor,
            },
          ]
        : []),
      ...(onOpenLibrary
        ? [
            {
              id: 'cmd-library',
              title: tr(language, {
                ro: 'Deschide Biblioteca locală',
                en: 'Open Local Library',
                it: 'Apri Libreria locale',
              }),
              subtitle: tr(language, {
                ro: 'Muzică, video, fotografii, favorite, PDF și playlisturi',
                en: 'Music, video, photos, favorites, PDFs & playlists',
                it: 'Musica, video, foto, preferiti, PDF e playlist',
              }),
              icon: <Library size={14} />,
              run: onOpenLibrary,
            },
          ]
        : []),
      ...(onOpenPodcast
        ? [
            {
              id: 'cmd-podcast',
              title: tr(language, {
                ro: 'Deschide Podcasturi',
                en: 'Open Podcasts',
                it: 'Apri Podcast',
              }),
              subtitle: tr(language, {
                ro: 'Caută emisiuni, abonamente și feed-uri RSS',
                en: 'Discover shows, subscriptions & RSS feeds',
                it: 'Scopri programmi, iscrizioni e feed RSS',
              }),
              icon: <Podcast size={14} />,
              run: onOpenPodcast,
            },
          ]
        : []),
      ...(onOpenAudiobooks
        ? [
            {
              id: 'cmd-audiobooks',
              title: 'LibriVox Audiobooks',
              subtitle: tr(language, {
                ro: 'Cărți audio din domeniul public (Plugin)',
                en: 'Public-domain audiobooks (Plugin)',
                it: 'Audiolibri di pubblico dominio (Plugin)',
              }),
              icon: <BookOpen size={14} />,
              run: onOpenAudiobooks,
            },
          ]
        : []),
      ...(onOpenPlugins
        ? [
            {
              id: 'cmd-plugins',
              title: tr(language, {
                ro: 'Pluginuri Sapira',
                en: 'Sapira Plugins',
                it: 'Plugin Sapira',
              }),
              subtitle: tr(language, {
                ro: 'Activează/dezactivează vizualizatoare și surse oficiale',
                en: 'Manage official visualizers and media source plugins',
                it: 'Gestisci visualizzatori e sorgenti ufficiali',
              }),
              icon: <Puzzle size={14} />,
              run: onOpenPlugins,
            },
          ]
        : []),
      ...(onOpenPdfReader
        ? [
            {
              id: 'cmd-pdf-reader',
              title: tr(language, {
                ro: 'Cititor PDF (Partituri, Scenarii, Documente)',
                en: 'PDF Reader (Sheet Music, Scripts, Documents)',
                it: 'Lettore PDF (Spartiti, Copioni, Documenti)',
              }),
              subtitle: tr(language, {
                ro: 'Lectură fără întreruperea muzicii',
                en: 'Read while music or radio plays',
                it: 'Leggi mentre ascolti musica o radio',
              }),
              icon: <FileText size={14} />,
              run: onOpenPdfReader,
            },
          ]
        : []),
      {
        id: 'cmd-ambilight',
        title: tr(language, {
          ro: 'Comută Ambilight Cinema Glow',
          en: 'Toggle Ambilight Cinema Glow',
          it: 'Attiva/disattiva Ambilight Cinema Glow',
        }),
        subtitle: 'Video Pro',
        shortcut: 'D',
        icon: <Sparkles size={14} />,
        run: onToggleAmbilight,
      },
      {
        id: 'cmd-eq',
        title: tr(language, {
          ro: 'Comută Egalizatorul Audio',
          en: 'Toggle Audio Equalizer',
          it: 'Attiva/disattiva Equalizzatore Audio',
        }),
        subtitle: '5-Band Web Audio EQ',
        shortcut: 'E',
        icon: <SlidersHorizontal size={14} />,
        run: onToggleEq,
      },
      {
        id: 'cmd-settings',
        title: t.settings,
        subtitle: tr(language, {
          ro: 'Deschide panoul de configurare',
          en: 'Open preferences panel',
          it: 'Apri il pannello delle impostazioni',
        }),
        shortcut: ',',
        icon: <Settings size={14} />,
        run: onOpenSettings,
      }
    );

    // 4. Color Themes
    SAPIRA_THEMES.forEach((th) => {
      const thName = getThemeLabel(th, language);
      all.push({
        id: `theme-${th.id}`,
        title: `${tr(language, { ro: 'Temă', en: 'Theme', it: 'Tema' })}: ${thName}`,
        subtitle: tr(language, {
          ro: 'Schimbă paleta cromatică',
          en: 'Switch color theme',
          it: 'Cambia tema cromatico',
        }),
        icon: <Palette size={14} />,
        run: () => onSetTheme(th.id),
      });
    });

    // 5. Language Switch
    all.push(
      {
        id: 'lang-ro',
        title: 'Limbă: Română',
        subtitle: 'Setează interfața în limba română',
        icon: <Languages size={14} />,
        run: () => onSetLanguage('ro'),
      },
      {
        id: 'lang-en',
        title: 'Language: English',
        subtitle: 'Switch interface to English',
        icon: <Languages size={14} />,
        run: () => onSetLanguage('en'),
      },
      {
        id: 'lang-it',
        title: 'Lingua: Italiano',
        subtitle: "Imposta l'interfaccia in italiano",
        icon: <Languages size={14} />,
        run: () => onSetLanguage('it'),
      }
    );

    // 6. Recent files (deduplicated against current queue)
    const queuePaths = new Set(queue.map((qItem) => qItem.path));
    recents.forEach((rec) => {
      if (queuePaths.has(rec.path)) return;
      all.push({
        id: `rec-${rec.path}`,
        title: rec.name,
        subtitle: `${t.recents} · ${rec.ext}`,
        icon: <Clock size={14} />,
        run: () => onPlayRecent(rec),
      });
    });

    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 18);

    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
    );
  }, [
    language,
    onOpenFiles,
    onOpenFolder,
    onOpenSettings,
    onOpenStream,
    onPlayPlaylist,
    onPlayRecent,
    onSelectQueueTrack,
    onSetLanguage,
    onSetTheme,
    onToggleAmbilight,
    onToggleEq,
    playlists,
    query,
    queue,
    recents,
    t,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const executeItem = (item: PaletteActionItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="command-palette" onClick={(e) => e.stopPropagation()}>
        <div className="command-input-row">
          <Search size={16} style={{ color: 'var(--prism-cyan)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            className="command-input"
            placeholder={t.commandPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  items.length > 0 ? (prev - 1 + items.length) % items.length : 0
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeItem(items[activeIndex]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
          />
          <span className="command-badge">
            <Command size={11} />K
          </span>
          <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="command-list">
          {items.length === 0 ? (
            <div className="queue-empty" style={{ padding: '28px 16px' }}>
              <p>
                {tr(language, {
                  ro: 'Niciun rezultat găsit.',
                  en: 'No matching commands or media.',
                  it: 'Nessun risultato trovato.',
                })}
              </p>
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`command-item ${idx === activeIndex ? 'selected' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeItem(item)}
              >
                <span className="command-item-icon">{item.icon}</span>
                <span className="command-item-copy">
                  <span className="command-item-title">{item.title}</span>
                  <span className="command-item-sub">{item.subtitle}</span>
                </span>
                {item.shortcut && <kbd>{item.shortcut}</kbd>}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
