import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  ChevronRight,
  Clock,
  Contrast,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Headphones,
  Languages,
  Library,
  ListMusic,
  Music,
  Palette,
  Podcast,
  Presentation,
  Puzzle,
  Radio,
  Scissors,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import type { MediaTrack } from '../types/media';
import {
  getThemeLabel,
  SAPIRA_THEMES,
  STRINGS,
  tr,
  type SapiraInterfaceMode,
  type SapiraLanguage,
  type SapiraTheme,
} from '../utils/i18n';
import type { SavedPlaylist } from '../utils/playlists';
import type { RecentMediaEntry } from '../utils/recents';
import type { StoredRadioStation } from './EmptyStage';
import {
  loadFavoriteStreams,
  loadRecentRadios,
} from '../utils/radioBrowser';
import {
  groupPaletteItems,
  loadRecentCommandIds,
  recordRecentCommandId,
  type PaletteCategory,
  type PaletteCommandRecord,
} from '../utils/commandPaletteSearch';

export interface PaletteActionItem extends PaletteCommandRecord {
  icon: React.ReactNode;
  run: () => void | Promise<void>;
}

interface CommandPaletteProps {
  open: boolean;
  language: SapiraLanguage;
  interfaceMode?: SapiraInterfaceMode;
  queue: MediaTrack[];
  playlists: SavedPlaylist[];
  recents: RecentMediaEntry[];
  lastStation?: StoredRadioStation | null;
  onClose: () => void;
  onSelectQueueTrack: (index: number) => void;
  onPlayPlaylist: (playlistId: string) => void;
  onPlayRecent: (entry: RecentMediaEntry) => void;
  onPlayRadioStation?: (station: { url: string; name: string; subtitle?: string }) => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenLibrary?: () => void;
  onOpenQueue?: () => void;
  onOpenAudioLab?: () => void;
  onOpenCinemaPlus?: () => void;
  onOpenPodcast?: () => void;
  onOpenAudiobooks?: () => void;
  onOpenPlugins?: () => void;
  onOpenStream: () => void;
  onOpenLocalEditor?: () => void;
  onOpenWork?: () => void;
  onOpenPdfReader?: () => void;
  onOpenEpubReader?: () => void;
  onOpenPptxViewer?: () => void;
  onOpenEbookCatalog?: () => void;
  onOpenSettings: () => void;
  onOpenWhatsNew?: () => void;
  onCheckUpdates?: () => void;
  onToggleInterfaceMode?: () => void;
  onToggleEq: () => void;
  onToggleAmbilight: () => void;
  onSetTheme: (theme: SapiraTheme) => void;
  onSetLanguage: (lang: SapiraLanguage) => void;
}

const CATEGORY_ORDER: PaletteCategory[] = [
  'all',
  'commands',
  'media',
  'radio',
  'stories',
  'docs',
  'playlist',
];

export function CommandPalette({
  open,
  language,
  interfaceMode = 'classic',
  queue,
  playlists,
  recents,
  lastStation,
  onClose,
  onSelectQueueTrack,
  onPlayPlaylist,
  onPlayRecent,
  onPlayRadioStation,
  onOpenFiles,
  onOpenFolder,
  onOpenLibrary,
  onOpenQueue,
  onOpenAudioLab,
  onOpenCinemaPlus,
  onOpenPodcast,
  onOpenAudiobooks,
  onOpenPlugins,
  onOpenStream,
  onOpenLocalEditor,
  onOpenWork,
  onOpenPdfReader,
  onOpenEpubReader,
  onOpenPptxViewer,
  onOpenEbookCatalog,
  onOpenSettings,
  onOpenWhatsNew,
  onCheckUpdates,
  onToggleInterfaceMode,
  onToggleEq,
  onToggleAmbilight,
  onSetTheme,
  onSetLanguage,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<PaletteCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentCmdIds, setRecentCmdIds] = useState<string[]>(() => loadRecentCommandIds());
  const [errorState, setErrorState] = useState<{ message: string; item: PaletteActionItem } | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const priorFocusRef = useRef<HTMLElement | null>(null);
  const t = STRINGS[language];

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || '');
  const shortcutHint = isMac ? '⌘K' : 'Ctrl+K';

  // Read local saved radio stations once per open (zero network requests)
  const localStations = useMemo<Array<{ id: string; name: string; url: string; country: string; tags: string }>>(() => {
    if (!open) return [];
    const seen = new Set<string>();
    const list: Array<{ id: string; name: string; url: string; country: string; tags: string }> = [];
    const pushStation = (st: { id?: string; name: string; url: string; country?: string; tags?: string }) => {
      const key = st.url.trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({
        id: st.id || key,
        name: st.name,
        url: st.url,
        country: st.country || '',
        tags: st.tags || '',
      });
    };
    if (lastStation?.url) {
      pushStation({
        id: `last-${lastStation.url}`,
        name: lastStation.name,
        url: lastStation.url,
        tags: lastStation.artist || '',
      });
    }
    for (const fav of loadFavoriteStreams()) pushStation(fav);
    for (const rec of loadRecentRadios()) pushStation(rec);
    return list;
  }, [open, lastStation]);

  // Save/restore focus on open/close
  useEffect(() => {
    if (open) {
      priorFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setQuery('');
      setActiveCategory('all');
      setActiveIndex(0);
      setErrorState(null);
      setRecentCmdIds(loadRecentCommandIds());
      const raf = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }
    return undefined;
  }, [open]);

  const handleClose = useCallback(() => {
    onClose();
    const prior = priorFocusRef.current;
    if (prior && prior.isConnected) {
      window.requestAnimationFrame(() => prior.focus());
    }
  }, [onClose]);

  const categoryLabels = useMemo<Record<Exclude<PaletteCategory, 'all'>, string>>(
    () => ({
      commands: tr(language, { ro: 'Comenzi', en: 'Commands', it: 'Comandi' }),
      media: tr(language, { ro: 'Media', en: 'Media', it: 'Media' }),
      radio: 'Radio',
      stories: 'Stories',
      docs: tr(language, { ro: 'Documente', en: 'Documents', it: 'Documenti' }),
      playlist: tr(language, { ro: 'Playlisturi', en: 'Playlists', it: 'Playlist' }),
    }),
    [language]
  );

  const filterLabels = useMemo<Record<PaletteCategory, string>>(
    () => ({
      all: tr(language, { ro: 'Toate', en: 'All', it: 'Tutti' }),
      ...categoryLabels,
    }),
    [language, categoryLabels]
  );

  // Single source of truth for real commands & local entities
  const allItems = useMemo<PaletteActionItem[]>(() => {
    const items: PaletteActionItem[] = [];

    // ── Core Commands ──
    items.push(
      {
        id: 'cmd-open-files',
        cat: 'commands',
        quickAccess: true,
        title: t.openMedia,
        subtitle: tr(language, {
          ro: 'Muzică, video, fotografii și documente locale',
          en: 'Local music, video, photos, and documents',
          it: 'Musica, video, foto e documenti locali',
        }),
        terms: 'open media file fisier apri import local',
        shortcut: 'O',
        icon: <Film size={15} aria-hidden="true" />,
        run: onOpenFiles,
      },
      {
        id: 'cmd-open-folder',
        cat: 'commands',
        quickAccess: true,
        title: t.openFolder,
        subtitle: tr(language, {
          ro: 'Scanează un director media local',
          en: 'Scan a local media folder',
          it: 'Scansiona una cartella multimediale locale',
        }),
        terms: 'open folder cartella director dosar',
        icon: <FolderOpen size={15} aria-hidden="true" />,
        run: onOpenFolder,
      },
      {
        id: 'cmd-open-stream',
        cat: 'radio',
        quickAccess: true,
        title: t.openUrl,
        subtitle: tr(language, {
          ro: 'Radio live, HLS (.m3u8) sau flux HTTP',
          en: 'Live radio, HLS (.m3u8), or HTTP stream',
          it: 'Radio live, HLS (.m3u8) o flusso HTTP',
        }),
        terms: 'open url link stream radio live apri posturi',
        shortcut: 'U',
        icon: <Globe size={15} aria-hidden="true" />,
        run: onOpenStream,
      }
    );

    if (onOpenLibrary) {
      items.push({
        id: 'cmd-library',
        cat: 'commands',
        quickAccess: true,
        title: tr(language, { ro: 'Biblioteca locală', en: 'Local Library', it: 'Libreria locale' }),
        subtitle: tr(language, {
          ro: 'Fișiere, favorite, documente și playlisturi',
          en: 'Files, favorites, documents, and playlists',
          it: 'File, preferiti, documenti e playlist',
        }),
        terms: 'library biblioteca libreria local media favorites',
        icon: <Library size={15} aria-hidden="true" />,
        run: onOpenLibrary,
      });
    }

    if (onOpenQueue) {
      items.push({
        id: 'cmd-queue',
        cat: 'commands',
        quickAccess: true,
        title: tr(language, { ro: 'Coadă de redare', en: 'Playback Queue', it: 'Coda di riproduzione' }),
        subtitle: tr(language, {
          ro: `${queue.length} elemente în lista curentă`,
          en: `${queue.length} items in current queue`,
          it: `${queue.length} elementi nella coda corrente`,
        }),
        terms: 'queue coada coda lista redare up next',
        shortcut: 'Q',
        icon: <ListMusic size={15} aria-hidden="true" />,
        run: onOpenQueue,
      });
    }

    if (onOpenAudioLab) {
      items.push({
        id: 'cmd-audio-lab',
        cat: 'commands',
        quickAccess: true,
        title: 'Audio Lab',
        subtitle: tr(language, {
          ro: 'EQ parametric pe 8 benzi, compresor și DSP stereo',
          en: '8-band parametric EQ, compressor, and stereo DSP',
          it: 'EQ parametrico a 8 bande, compressore e DSP stereo',
        }),
        terms: 'audio lab studio dsp eq equalizzatore egalizator compressor sunet',
        icon: <SlidersHorizontal size={15} aria-hidden="true" />,
        run: onOpenAudioLab,
      });
    }

    if (onOpenCinemaPlus) {
      items.push({
        id: 'cmd-cinema-plus',
        cat: 'commands',
        quickAccess: true,
        title: 'Cinema Plus',
        subtitle: tr(language, {
          ro: 'Subtitrări, piste audio, imagine și mod cinema',
          en: 'Subtitles, audio tracks, picture, and cinema mode',
          it: 'Sottotitoli, tracce audio, immagine e modalità cinema',
        }),
        terms: 'cinema plus subtitrari subtitrări subtitles captions sottotitoli video film',
        icon: <Tv size={15} aria-hidden="true" />,
        run: onOpenCinemaPlus,
      });
    }

    if (onOpenLocalEditor) {
      items.push({
        id: 'cmd-local-editor',
        cat: 'commands',
        title: tr(language, {
          ro: 'Editor Audio & Video',
          en: 'Audio & Video Editor',
          it: 'Editor Audio & Video',
        }),
        subtitle: tr(language, {
          ro: 'Taie, îmbină și exportă local',
          en: 'Trim, cut, join, and export locally',
          it: 'Taglia, unisci ed esporta localmente',
        }),
        terms: 'editor audio video trim cut join export taiere imbinare studio',
        icon: <Scissors size={15} aria-hidden="true" />,
        run: onOpenLocalEditor,
      });
    }

    if (onOpenPlugins) {
      items.push({
        id: 'cmd-plugins',
        cat: 'commands',
        title: tr(language, { ro: 'Extensii Sapira', en: 'Sapira Extensions', it: 'Estensioni Sapira' }),
        subtitle: tr(language, {
          ro: 'Sapira Sessions, Sapira Seasons și Media Inspector',
          en: 'Sapira Sessions, Sapira Seasons, and Media Inspector',
          it: 'Sapira Sessions, Sapira Seasons e Media Inspector',
        }),
        terms: 'extensii extensions estensioni plugins sessions seasons media inspector',
        icon: <Puzzle size={15} aria-hidden="true" />,
        run: onOpenPlugins,
      });
    }

    items.push({
      id: 'cmd-settings',
      cat: 'commands',
      quickAccess: true,
      title: tr(language, { ro: 'Aspect & Setări', en: 'Appearance & Settings', it: 'Aspetto e Impostazioni' }),
      subtitle: tr(language, {
        ro: 'Pure, Classic, teme cromatice, tipografie și preferințe',
        en: 'Pure, Classic, color themes, typography, and preferences',
        it: 'Pure, Classic, temi cromatici, tipografia e preferenze',
      }),
      terms: 'settings setari impostazioni aspect appearance theme tema font preferences',
      shortcut: ',',
      icon: <Settings size={15} aria-hidden="true" />,
      run: onOpenSettings,
    });

    if (onToggleInterfaceMode) {
      items.push({
        id: 'cmd-interface-mode',
        cat: 'commands',
        title:
          interfaceMode === 'pure'
            ? tr(language, { ro: 'Comută la Sapira Classic', en: 'Switch to Sapira Classic', it: 'Passa a Sapira Classic' })
            : tr(language, { ro: 'Comută la Sapira Pure', en: 'Switch to Sapira Pure', it: 'Passa a Sapira Pure' }),
        subtitle: tr(language, {
          ro: 'Schimbă instant interfața luminoasă / întunecată',
          en: 'Instantly switch light / dark desktop interface',
          it: 'Cambia subito interfaccia chiara / scura',
        }),
        terms: 'pure classic theme light dark mode interface interfata',
        icon: <Contrast size={15} aria-hidden="true" />,
        run: onToggleInterfaceMode,
      });
    }

    if (onOpenWhatsNew) {
      items.push({
        id: 'cmd-whats-new',
        cat: 'commands',
        title: tr(language, { ro: 'Ce e nou', en: "What's New", it: 'Novità' }),
        subtitle: tr(language, {
          ro: 'Noutățile ediției instalate Sapira Desktop',
          en: 'Release highlights of your installed Sapira Desktop edition',
          it: 'Novità della versione installata di Sapira Desktop',
        }),
        terms: 'whats new ce e nou novita release notes changelog',
        icon: <Sparkles size={15} aria-hidden="true" />,
        run: onOpenWhatsNew,
      });
    }

    if (onCheckUpdates) {
      items.push({
        id: 'cmd-updates',
        cat: 'commands',
        title: tr(language, { ro: 'Actualizări', en: 'Check for Updates', it: 'Aggiornamenti' }),
        subtitle: tr(language, {
          ro: 'Verifică versiunea oficială Sapira Desktop',
          en: 'Check for official Sapira Desktop updates',
          it: 'Controlla aggiornamenti ufficiali Sapira Desktop',
        }),
        terms: 'update actualizari aggiornamenti version verificare',
        icon: <ArrowDownToLine size={15} aria-hidden="true" />,
        run: onCheckUpdates,
      });
    }

    items.push(
      {
        id: 'cmd-ambilight',
        cat: 'commands',
        title: tr(language, {
          ro: 'Comută Ambilight Cinema Glow',
          en: 'Toggle Ambilight Cinema Glow',
          it: 'Attiva/disattiva Ambilight Cinema Glow',
        }),
        subtitle: 'Cinema Video FX',
        terms: 'ambilight glow cinema video',
        shortcut: 'D',
        icon: <Sparkles size={15} aria-hidden="true" />,
        run: onToggleAmbilight,
      },
      {
        id: 'cmd-eq',
        cat: 'commands',
        title: tr(language, {
          ro: 'Comută Egalizatorul rapid',
          en: 'Toggle Quick Equalizer',
          it: 'Attiva/disattiva Equalizzatore rapido',
        }),
        subtitle: 'Web Audio EQ',
        terms: 'eq equalizer egalizator equalizzatore audio bass treble',
        shortcut: 'E',
        icon: <SlidersHorizontal size={15} aria-hidden="true" />,
        run: onToggleEq,
      }
    );

    // ── Stories (Podcasts & Audiobooks) ──
    if (onOpenPodcast) {
      items.push({
        id: 'cmd-stories-podcasts',
        cat: 'stories',
        title: tr(language, { ro: 'Podcasturi', en: 'Podcasts', it: 'Podcast' }),
        subtitle: tr(language, {
          ro: 'Descoperă emisiuni, abonamente și fluxuri RSS',
          en: 'Discover shows, subscriptions, and RSS feeds',
          it: 'Scopri programmi, iscrizioni e feed RSS',
        }),
        terms: 'stories podcast podcasturi rss broadcast audio',
        icon: <Podcast size={15} aria-hidden="true" />,
        run: onOpenPodcast,
      });
    }

    if (onOpenAudiobooks) {
      items.push({
        id: 'cmd-stories-audiobooks',
        cat: 'stories',
        title: tr(language, { ro: 'Cărți audio (Audiobooks)', en: 'Audiobooks', it: 'Audiolibri' }),
        subtitle: tr(language, {
          ro: 'Descoperă cărți audio LibriVox și continuă ascultarea',
          en: 'Discover LibriVox audiobooks and resume listening',
          it: 'Scopri audiolibri LibriVox e riprendi l’ascolto',
        }),
        terms: 'stories audiobook audiobooks carti audio audiolibri librivox folio',
        icon: <Headphones size={15} aria-hidden="true" />,
        run: onOpenAudiobooks,
      });
    }

    // ── Documents (Sapira Work, PDF, EPUB, PPTX, Gutenberg) ──
    if (onOpenWork) {
      items.push({
        id: 'cmd-doc-work',
        cat: 'docs',
        title: 'Sapira Work',
        subtitle: tr(language, {
          ro: 'Cititor PDF, Cititor EPUB, Poze/Text → PDF și utilitare locale',
          en: 'PDF Reader, EPUB Reader, Images/Text → PDF and local tools',
          it: 'Lettore PDF, Lettore EPUB, Foto/Testo → PDF e strumenti locali',
        }),
        terms: 'sapira work pdf epub pptx documente docs tools convertor',
        icon: <FileText size={15} aria-hidden="true" />,
        run: onOpenWork,
      });
    }

    if (onOpenPdfReader) {
      items.push({
        id: 'cmd-doc-pdf',
        cat: 'docs',
        title: tr(language, { ro: 'Vizualizator PDF', en: 'PDF Viewer', it: 'Visualizzatore PDF' }),
        subtitle: tr(language, {
          ro: 'Deschide un document PDF fără întreruperea muzicii',
          en: 'Open a local PDF document while audio plays',
          it: 'Apri un documento PDF locale senza interrompere l’audio',
        }),
        terms: 'pdf reader viewer cititor documente partituri script',
        icon: <FileText size={15} aria-hidden="true" />,
        run: onOpenPdfReader,
      });
    }

    if (onOpenEpubReader) {
      items.push({
        id: 'cmd-doc-epub',
        cat: 'docs',
        title: tr(language, { ro: 'Cititor EPUB', en: 'EPUB Reader', it: 'Lettore EPUB' }),
        subtitle: tr(language, {
          ro: 'Deschide o carte electronică EPUB locală',
          en: 'Open a local EPUB ebook',
          it: 'Apri un libro elettronico EPUB locale',
        }),
        terms: 'epub ebook carte book reader cititor documente',
        icon: <BookOpen size={15} aria-hidden="true" />,
        run: onOpenEpubReader,
      });
    }

    if (onOpenPptxViewer) {
      items.push({
        id: 'cmd-doc-pptx',
        cat: 'docs',
        title: tr(language, {
          ro: 'Vizualizator prezentări (PPTX)',
          en: 'Presentation Viewer (PPTX)',
          it: 'Visualizzatore presentazioni (PPTX)',
        }),
        subtitle: tr(language, {
          ro: 'Deschide o prezentare PowerPoint (.pptx)',
          en: 'Open a PowerPoint presentation (.pptx)',
          it: 'Apri una presentazione PowerPoint (.pptx)',
        }),
        terms: 'pptx presentation powerpoint prezentari diapozitive slides',
        icon: <Presentation size={15} aria-hidden="true" />,
        run: onOpenPptxViewer,
      });
    }

    if (onOpenEbookCatalog) {
      items.push({
        id: 'cmd-doc-gutenberg',
        cat: 'docs',
        title: tr(language, {
          ro: 'Biblioteca de cărți (Project Gutenberg)',
          en: 'Books Library (Project Gutenberg)',
          it: 'Biblioteca libri (Project Gutenberg)',
        }),
        subtitle: tr(language, {
          ro: 'Catalog gratuit de cărți EPUB în domeniul public',
          en: 'Free public-domain EPUB books catalog',
          it: 'Catalogo gratuito di libri EPUB di pubblico dominio',
        }),
        terms: 'gutenberg gutendex ebook books carti catalog epub',
        icon: <BookOpen size={15} aria-hidden="true" />,
        run: onOpenEbookCatalog,
      });
    }

    // ── Local Queue Tracks (exact file/track titles) ──
    queue.forEach((track, idx) => {
      items.push({
        id: `q-${track.id}`,
        cat: 'media',
        title: track.name,
        subtitle: `${t.queue} · ${track.ext}`,
        terms: `${track.ext} queue coada media ${track.kind}`,
        icon: track.kind === 'video' ? <Film size={15} aria-hidden="true" /> : <Music size={15} aria-hidden="true" />,
        run: () => onSelectQueueTrack(idx),
      });
    });

    // ── Local Recent Media (deduplicated against queue) ──
    const queuePaths = new Set(queue.map((qItem) => qItem.path));
    recents.forEach((rec) => {
      if (queuePaths.has(rec.path)) return;
      items.push({
        id: `rec-${rec.path}`,
        cat: 'media',
        title: rec.name,
        subtitle: `${t.recents} · ${rec.ext}`,
        terms: `${rec.ext} recent recente media`,
        icon: <Clock size={15} aria-hidden="true" />,
        run: () => onPlayRecent(rec),
      });
    });

    // ── Saved / Recent Local Radio Stations ──
    if (onPlayRadioStation) {
      localStations.forEach((st) => {
        items.push({
          id: `radio-${st.id}`,
          cat: 'radio',
          title: st.name,
          subtitle: [st.tags, st.country].filter(Boolean).join(' · ') || 'Radio',
          terms: `radio stream live ${st.tags || ''} ${st.country || ''}`,
          icon: <Radio size={15} aria-hidden="true" />,
          run: () =>
            onPlayRadioStation({
              url: st.url,
              name: st.name,
              subtitle: [st.tags, st.country].filter(Boolean).join(' · '),
            }),
        });
      });
    }

    // ── User Playlists ──
    playlists.forEach((pl) => {
      items.push({
        id: `pl-${pl.id}`,
        cat: 'playlist',
        title: pl.name,
        subtitle: tr(language, {
          ro: `Playlist · ${pl.tracks.length} piese`,
          en: `Playlist · ${pl.tracks.length} tracks`,
          it: `Playlist · ${pl.tracks.length} brani`,
        }),
        terms: 'playlist lista colectie collection',
        icon: <ListMusic size={15} aria-hidden="true" />,
        run: () => onPlayPlaylist(pl.id),
      });
    });

    // ── Themes & Languages ──
    SAPIRA_THEMES.forEach((th) => {
      const thName = getThemeLabel(th, language);
      items.push({
        id: `theme-${th.id}`,
        cat: 'commands',
        title: `${tr(language, { ro: 'Temă', en: 'Theme', it: 'Tema' })}: ${thName}`,
        subtitle: tr(language, {
          ro: 'Schimbă paleta cromatică',
          en: 'Switch chromatic theme',
          it: 'Cambia tema cromatico',
        }),
        terms: `theme tema culoare color ${th.id} ${thName}`,
        icon: <Palette size={15} aria-hidden="true" />,
        run: () => onSetTheme(th.id),
      });
    });

    items.push(
      {
        id: 'lang-ro',
        cat: 'commands',
        title: 'Limbă: Română',
        subtitle: 'Setează interfața în limba română',
        terms: 'language limba lingua romana romanian ro',
        icon: <Languages size={15} aria-hidden="true" />,
        run: () => onSetLanguage('ro'),
      },
      {
        id: 'lang-en',
        cat: 'commands',
        title: 'Language: English',
        subtitle: 'Switch interface to English',
        terms: 'language limba lingua english engleza en',
        icon: <Languages size={15} aria-hidden="true" />,
        run: () => onSetLanguage('en'),
      },
      {
        id: 'lang-it',
        cat: 'commands',
        title: 'Lingua: Italiano',
        subtitle: "Imposta l'interfaccia in italiano",
        terms: 'language limba lingua italiano italiana it',
        icon: <Languages size={15} aria-hidden="true" />,
        run: () => onSetLanguage('it'),
      }
    );

    return items;
  }, [
    interfaceMode,
    language,
    localStations,
    onCheckUpdates,
    onOpenAudiobooks,
    onOpenAudioLab,
    onOpenCinemaPlus,
    onOpenEbookCatalog,
    onOpenEpubReader,
    onOpenFiles,
    onOpenFolder,
    onOpenLibrary,
    onOpenLocalEditor,
    onOpenWork,
    onOpenPdfReader,
    onOpenPlugins,
    onOpenPodcast,
    onOpenPptxViewer,
    onOpenQueue,
    onOpenSettings,
    onOpenStream,
    onOpenWhatsNew,
    onPlayPlaylist,
    onPlayRadioStation,
    onPlayRecent,
    onSelectQueueTrack,
    onSetLanguage,
    onSetTheme,
    onToggleAmbilight,
    onToggleEq,
    onToggleInterfaceMode,
    playlists,
    queue,
    recents,
    t,
  ]);

  const { groups, totalMatched } = useMemo(
    () =>
      groupPaletteItems({
        items: allItems,
        query,
        activeCategory,
        recentIds: recentCmdIds,
        categoryLabels,
        recentLabel: tr(language, { ro: 'Recente', en: 'Recent', it: 'Recenti' }),
        quickAccessLabel: tr(language, { ro: 'Acces rapid', en: 'Quick access', it: 'Accesso rapido' }),
      }),
    [allItems, query, activeCategory, recentCmdIds, categoryLabels, language]
  );

  const flatItems = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => {
    setActiveIndex(0);
    if (resultsRef.current) resultsRef.current.scrollTop = 0;
  }, [query, activeCategory]);

  useEffect(() => {
    if (flatItems.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= flatItems.length) {
      setActiveIndex(flatItems.length - 1);
    }
  }, [flatItems.length, activeIndex]);

  // Keep active row scrolled into view on keyboard navigation
  const scrollActiveIntoView = useCallback((idx: number) => {
    const el = document.getElementById(`cp-opt-${idx}`);
    el?.scrollIntoView({ block: 'nearest' });
  }, []);

  const executeItem = useCallback(
    async (item: PaletteActionItem | undefined) => {
      if (!item || item.disabled) return;
      setErrorState(null);
      try {
        const updatedRecents = recordRecentCommandId(item.id);
        setRecentCmdIds(updatedRecents);
        const maybePromise = item.run();
        if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
          await maybePromise;
        }
        handleClose();
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : tr(language, {
                ro: 'Acțiunea nu a putut fi executată.',
                en: 'Could not run this action.',
                it: 'Impossibile eseguire questa azione.',
              });
        setErrorState({ message: msg, item });
      }
    },
    [handleClose, language]
  );

  // Focus trap + Escape / Cmd+K handling
  const handleDialogKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      e.stopPropagation();
      handleClose();
      return;
    }

    // Stop propagation so global player hotkeys (Space, volume, theme, etc.) never fire while typing
    e.stopPropagation();

    if (e.nativeEvent.isComposing) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
      return;
    }

    if (e.key === 'Tab' && dialogRef.current) {
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]):not([hidden])'
        )
      );
      if (focusable.length === 0) return;
      const idx = focusable.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && idx <= 0) {
        e.preventDefault();
        focusable[focusable.length - 1]?.focus();
      } else if (!e.shiftKey && idx === focusable.length - 1) {
        e.preventDefault();
        focusable[0]?.focus();
      }
    }
  };

  if (!open) return null;

  const countText =
    totalMatched === 1
      ? tr(language, { ro: '1 rezultat', en: '1 result', it: '1 risultato' })
      : totalMatched > flatItems.length
        ? tr(language, {
            ro: `${flatItems.length} din ${totalMatched} rezultate`,
            en: `${flatItems.length} of ${totalMatched} results`,
            it: `${flatItems.length} di ${totalMatched} risultati`,
          })
        : tr(language, {
            ro: `${totalMatched} rezultate`,
            en: `${totalMatched} results`,
            it: `${totalMatched} risultati`,
          });

  let runningIndex = 0;

  return (
    <div
      className="cp-overlay"
      data-interface-mode={interfaceMode}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      onKeyDown={handleDialogKeyDown}
    >
      <div
        ref={dialogRef}
        className="cp-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={tr(language, { ro: 'Paleta de comenzi', en: 'Command Palette', it: 'Palette comandi' })}
      >
        <div className="cp-search">
          <span className="cp-search-icon" aria-hidden="true">
            <Search size={18} />
          </span>
          <input
            ref={inputRef}
            autoFocus
            type="search"
            className="cp-input"
            role="combobox"
            aria-autocomplete="list"
            aria-controls="cp-results"
            aria-expanded="true"
            aria-activedescendant={flatItems.length > 0 ? `cp-opt-${activeIndex}` : undefined}
            aria-label={tr(language, { ro: 'Caută în Sapira', en: 'Search in Sapira', it: 'Cerca in Sapira' })}
            placeholder={t.commandPlaceholder}
            value={query}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setQuery(e.target.value);
              setErrorState(null);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (flatItems.length > 0) {
                  const next = (activeIndex + 1) % flatItems.length;
                  setActiveIndex(next);
                  scrollActiveIntoView(next);
                }
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (flatItems.length > 0) {
                  const next = (activeIndex - 1 + flatItems.length) % flatItems.length;
                  setActiveIndex(next);
                  scrollActiveIntoView(next);
                }
              } else if (e.key === 'Enter') {
                e.preventDefault();
                void executeItem(flatItems[activeIndex]);
              }
            }}
          />

          <kbd className="cp-kbd" aria-hidden="true">
            {shortcutHint}
          </kbd>

          {query && (
            <button
              type="button"
              className="cp-clear-btn"
              onClick={() => {
                setQuery('');
                setErrorState(null);
                inputRef.current?.focus();
              }}
              aria-label={tr(language, { ro: 'Șterge căutarea', en: 'Clear search', it: 'Cancella ricerca' })}
            >
              {tr(language, { ro: 'Șterge', en: 'Clear', it: 'Pulisci' })}
            </button>
          )}

          <button
            type="button"
            className="cp-icon-btn"
            onClick={handleClose}
            aria-label={tr(language, { ro: 'Închide paleta', en: 'Close palette', it: 'Chiudi palette' })}
            title={tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
          >
            <X size={16} />
          </button>
        </div>

        <div
          className="cp-filters"
          role="group"
          aria-label={tr(language, { ro: 'Filtre de rezultate', en: 'Result filters', it: 'Filtri risultati' })}
        >
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              className="cp-filter-btn"
              aria-pressed={activeCategory === cat}
              onClick={() => {
                setActiveCategory(cat);
                setErrorState(null);
                inputRef.current?.focus();
              }}
            >
              {filterLabels[cat]}
            </button>
          ))}
        </div>

        <div
          ref={resultsRef}
          id="cp-results"
          className="cp-results"
          role="listbox"
          aria-label={tr(language, { ro: 'Rezultate', en: 'Results', it: 'Risultati' })}
        >
          {groups.length === 0 ? (
            <div className="cp-empty">
              <h3>
                {tr(language, { ro: 'Niciun rezultat', en: 'No results', it: 'Nessun risultato' })}
              </h3>
              <p>
                {tr(language, {
                  ro: 'Încearcă alt termen sau schimbă filtrul de categorie.',
                  en: 'Try another search term or switch the category filter.',
                  it: 'Prova un altro termine o cambia il filtro di categoria.',
                })}
              </p>
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.key}>
                <div className="cp-group-label" aria-hidden="true">
                  <span>{group.label}</span>
                  <span>{group.items.length}</span>
                </div>
                {group.items.map((item) => {
                  const idx = runningIndex++;
                  const isSelected = idx === activeIndex;
                  return (
                    <div
                      key={item.id}
                      id={`cp-opt-${idx}`}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={item.disabled || undefined}
                      className={`cp-row ${item.disabled ? 'is-disabled' : ''}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        setActiveIndex(idx);
                        void executeItem(item);
                      }}
                    >
                      <div className="cp-row-icon" aria-hidden="true">
                        {item.icon}
                      </div>
                      <div className="cp-row-text">
                        <div className="cp-row-title">{item.title}</div>
                        <div className="cp-row-sub">
                          {item.disabled && item.disabledReason ? item.disabledReason : item.subtitle}
                        </div>
                      </div>
                      <div className="cp-row-end">
                        {item.shortcut && <kbd className="cp-kbd">{item.shortcut}</kbd>}
                        {isSelected && !item.disabled && (
                          <span className="cp-row-arrow" aria-hidden="true">
                            <ChevronRight size={16} />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {errorState && (
          <div className="cp-error-bar" role="alert">
            <span>{errorState.message}</span>
            <button
              type="button"
              className="cp-retry-btn"
              onClick={() => void executeItem(errorState.item)}
            >
              {tr(language, { ro: 'Reîncearcă', en: 'Retry', it: 'Riprova' })}
            </button>
          </div>
        )}

        <footer className="cp-footer">
          <span className="cp-hint">
            <kbd className="cp-kbd">↑</kbd>
            <kbd className="cp-kbd">↓</kbd>
            <span>{tr(language, { ro: 'Navighează', en: 'Navigate', it: 'Naviga' })}</span>
          </span>
          <span className="cp-hint">
            <kbd className="cp-kbd">Enter</kbd>
            <span>{tr(language, { ro: 'Selectează', en: 'Select', it: 'Seleziona' })}</span>
          </span>
          <span className="cp-hint">
            <kbd className="cp-kbd">Esc</kbd>
            <span>{tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}</span>
          </span>
          <span className="cp-count">{countText}</span>
        </footer>

        <div className="cp-sr" aria-live="polite">
          {countText}
        </div>
      </div>
    </div>
  );
}
