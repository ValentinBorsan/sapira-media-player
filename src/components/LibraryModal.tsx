import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Download,
  FilePlus2,
  Folder,
  FolderPlus,
  GripVertical,
  Heart,
  Image as ImageIcon,
  ListEnd,
  ListMusic,
  ListPlus,
  MoreHorizontal,
  Music,
  Play,
  PlayCircle,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { MediaTrack, ScannedMediaFile, ScannedPdfFile } from '../types/media';
import { tr, type SapiraLanguage } from '../utils/i18n';
import {
  addLibraryFolder,
  cleanLibraryTitle,
  deleteLibraryRecord,
  filterLibraryRecords,
  loadLibraryState,
  markLibraryPlayed,
  orderLibraryRecords,
  removeLibraryFolder,
  saveLibraryOrder,
  saveLibraryRecord,
  upsertLibraryRecords,
  type LibraryFilter,
  type LibraryFolder,
  type LibraryRecord,
  type LibrarySort,
} from '../utils/library';
import { getSavedPosition } from '../utils/playbackMemory';
import { cleanMediaDisplayTitle } from '../utils/format';
import type { SavedPlaylist } from '../utils/playlists';
import { formatTime } from '../utils/format';
import { PanelModal, PanelTabs, type PanelTabItem } from './SapiraPanelKit';

interface LibraryModalProps {
  open: boolean;
  initialFilter?: LibraryFilter;
  language: SapiraLanguage;
  queue: MediaTrack[];
  currentIndex: number;
  isPlaying: boolean;
  playlists: SavedPlaylist[];
  onClose: () => void;
  onOpenQueue: () => void;
  onSelectQueueIndex?: (index: number) => void;
  onRemoveFromQueue?: (index: number) => void;
  onClearQueue?: () => void;
  onPlayLibraryMedia: (record: LibraryRecord) => void;
  onPlayNextLibraryMedia: (record: LibraryRecord) => (() => void) | null;
  onQueueLaterLibraryMedia: (record: LibraryRecord) => (() => void) | null;
  onOpenLibraryPdf: (record: LibraryRecord) => Promise<boolean>;
  onPlayPlaylist: (playlist: SavedPlaylist, replaceQueue: boolean) => void;
  onImportM3u: () => void;
  onExportM3u: (playlist: SavedPlaylist) => void;
}

const PAGE_STEP = 60;

export function LibraryModal({
  open,
  initialFilter,
  language,
  queue,
  currentIndex,
  isPlaying,
  playlists,
  onClose,
  onOpenQueue,
  onSelectQueueIndex,
  onRemoveFromQueue,
  onClearQueue,
  onPlayLibraryMedia,
  onPlayNextLibraryMedia,
  onQueueLaterLibraryMedia,
  onOpenLibraryPdf,
  onPlayPlaylist,
  onImportM3u,
  onExportM3u,
}: LibraryModalProps) {
  const [records, setRecords] = useState<LibraryRecord[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  useEffect(() => {
    if (open && initialFilter) setFilter(initialFilter);
  }, [open, initialFilter]);
  const [sort, setSort] = useState<LibrarySort>('manual');
  const [limit, setLimit] = useState(PAGE_STEP);
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [undoAction, setUndoAction] = useState<{ label: string; fn: () => void } | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [dragAfter, setDragAfter] = useState(false);

  const cancelScanRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toolsRef = useRef<HTMLDivElement | null>(null);

  const refreshFromDb = useCallback(async () => {
    try {
      const state = await loadLibraryState();
      setRecords(state.records);
      setOrder(state.order);
      setFolders(state.folders);
      setLoaded(true);
    } catch {
      setStatusText(
        tr(language, {
          ro: 'Eroare de stocare. Biblioteca nu a putut fi încărcată.',
          en: 'Storage error. Your library could not be loaded.',
          it: 'Errore di archiviazione. Impossibile caricare la libreria.',
        })
      );
      setLoaded(true);
    }
  }, [language]);

  useEffect(() => {
    if (!open) return;
    setLimit(PAGE_STEP);
    setStatusText('');
    setUndoAction(null);
    setToolsOpen(false);
    setMenuKey(null);
    void refreshFromDb();
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, refreshFromDb]);

  // Close menus on outside pointerdown or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (toolsOpen && toolsRef.current && target && !toolsRef.current.contains(target)) {
        setToolsOpen(false);
      }
      if (menuKey && target && !target.closest('.lib-row-menu-wrap')) {
        setMenuKey(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (menuKey) {
          setMenuKey(null);
          return;
        }
        if (toolsOpen) {
          setToolsOpen(false);
          return;
        }
        onClose();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, toolsOpen, menuKey, onClose]);

  const getPositionForRecord = useCallback((record: LibraryRecord): number => {
    if (record.kind !== 'video') return 0;
    return getSavedPosition(record.path) ?? 0;
  }, []);

  const isManualOrderActive = sort === 'manual' && filter === 'all' && query.trim() === '';

  const filteredRecords = useMemo(() => {
    if (filter === 'playlists') return [];
    return filterLibraryRecords(records, order, query, filter, sort, getPositionForRecord);
  }, [records, order, query, filter, sort, getPositionForRecord]);

  const filteredPlaylists = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return playlists;
    return playlists.filter((pl) => pl.name.toLocaleLowerCase().includes(q));
  }, [playlists, query]);

  const currentTrackPath = queue[currentIndex] && !queue[currentIndex].isRemote ? queue[currentIndex].path : null;
  const nextTrackPath =
    queue[currentIndex + 1] && !queue[currentIndex + 1].isRemote ? queue[currentIndex + 1].path : null;

  const indexBatch = useCallback(
    async (mediaItems: ScannedMediaFile[], pdfItems: ScannedPdfFile[], limitReached = false) => {
      if (busy) return;
      setBusy(true);
      cancelScanRef.current = false;
      setUndoAction(null);
      setStatusText(
        tr(language, {
          ro: 'Se indexează… 0',
          en: 'Indexing… 0',
          it: 'Indicizzazione… 0',
        })
      );

      try {
        const existingMap = new Map(records.map((r) => [r.key, r]));
        const toSave: LibraryRecord[] = [];
        let processed = 0;

        for (const item of mediaItems) {
          if (cancelScanRef.current) break;
          const key = item.path;
          const old = existingMap.get(key);
          let title = old?.title || cleanLibraryTitle(item.name);
          let artist = old?.artist;
          let album = old?.album;
          let year = old?.year;

          if (!old && item.kind === 'audio' && window.sapira?.readAudioMetadata) {
            try {
              const meta = await window.sapira.readAudioMetadata(item.path);
              if (meta.title) title = meta.title;
              if (meta.artist) artist = meta.artist;
              if (meta.album) album = meta.album;
              if (meta.year) year = meta.year;
            } catch {
              // Ignore metadata read errors
            }
          }

          const record: LibraryRecord = {
            key,
            path: item.path,
            name: item.name,
            ext: item.ext.toUpperCase(),
            size: item.size,
            kind: item.kind,
            title,
            artist,
            album,
            genre: old?.genre,
            year,
            added: old?.added ?? Date.now() + processed,
            favorite: old?.favorite ?? false,
            lastPlayed: old?.lastPlayed ?? 0,
          };
          toSave.push(record);
          existingMap.set(key, record);
          processed += 1;

          if (processed % 15 === 0) {
            setStatusText(
              `${tr(language, { ro: 'Se indexează…', en: 'Indexing…', it: 'Indicizzazione…' })} ${processed}`
            );
            await new Promise((r) => window.setTimeout(r, 0));
          }
        }

        for (const pdf of pdfItems) {
          if (cancelScanRef.current) break;
          const key = pdf.path;
          const old = existingMap.get(key);
          const record: LibraryRecord = {
            key,
            path: pdf.path,
            name: pdf.name,
            ext: 'PDF',
            size: pdf.size,
            kind: 'pdf',
            title: old?.title || cleanLibraryTitle(pdf.name),
            added: old?.added ?? Date.now() + processed,
            favorite: old?.favorite ?? false,
            lastPlayed: old?.lastPlayed ?? 0,
          };
          toSave.push(record);
          existingMap.set(key, record);
          processed += 1;
        }

        if (toSave.length > 0) {
          await upsertLibraryRecords(toSave);
          const nextRecords = [...existingMap.values()];
          setRecords(nextRecords);
        }

        if (cancelScanRef.current) {
          setStatusText(
            `${tr(language, {
              ro: 'Scanare anulată. Elementele indexate se păstrează.',
              en: 'Scan canceled. Indexed items are kept.',
              it: 'Scansione annullata. Gli elementi indicizzati rimangono.',
            })} · ${processed}`
          );
        } else if (limitReached) {
          setStatusText(
            `${tr(language, {
              ro: 'Limită: 2.000 de fișiere per import.',
              en: 'Limit reached: 2,000 files per import.',
              it: 'Limite: 2.000 file per importazione.',
            })} · ${processed}`
          );
        } else if (processed > 0) {
          setStatusText(
            `${tr(language, {
              ro: 'Elemente indexate',
              en: 'Items indexed',
              it: 'Elementi indicizzati',
            })} · ${processed}`
          );
        } else {
          setStatusText(
            tr(language, {
              ro: 'Nu s-au găsit fișiere media acceptate.',
              en: 'No supported media found.',
              it: 'Nessun file multimediale supportato.',
            })
          );
        }
      } catch {
        setStatusText(
          tr(language, {
            ro: 'Eroare de stocare. Biblioteca nu a putut fi salvată.',
            en: 'Storage error. Your library could not be saved.',
            it: 'Errore di archiviazione. Impossibile salvare la libreria.',
          })
        );
      } finally {
        setBusy(false);
      }
    },
    [busy, language, records]
  );

  const handleAddFiles = useCallback(async () => {
    if (busy || !window.sapira?.openLibraryFiles) return;
    setToolsOpen(false);
    const batch = await window.sapira.openLibraryFiles();
    if (batch.media.length === 0 && batch.pdfs.length === 0) return;
    await indexBatch(batch.media, batch.pdfs, batch.limitReached);
  }, [busy, indexBatch]);

  const handleAddFolder = useCallback(async () => {
    if (busy || !window.sapira?.openLibraryFolder) return;
    setToolsOpen(false);
    const folder = await window.sapira.openLibraryFolder();
    if (!folder) return;
    const nextFolders = await addLibraryFolder({ path: folder.path, name: folder.name });
    setFolders(nextFolders);
    await indexBatch(folder.media, folder.pdfs, folder.limitReached);
  }, [busy, indexBatch]);

  const handleRescanFolders = useCallback(async () => {
    if (busy || !window.sapira?.rescanLibraryFolders || folders.length === 0) return;
    setToolsOpen(false);
    const batch = await window.sapira.rescanLibraryFolders(folders.map((f) => f.path));
    await indexBatch(batch.media, batch.pdfs, batch.limitReached);
  }, [busy, folders, indexBatch]);

  const handleRemoveWatchedFolder = useCallback(async (folderPath: string) => {
    const nextFolders = await removeLibraryFolder(folderPath);
    setFolders(nextFolders);
  }, []);

  const handleIndexCurrentQueue = useCallback(async () => {
    if (busy) return;
    setToolsOpen(false);
    const localMedia: ScannedMediaFile[] = queue
      .filter((t) => !t.isRemote && !t.isObjectUrl && Boolean(t.path))
      .map((t) => ({
        path: t.path,
        name: t.name,
        ext: t.ext,
        kind: t.kind,
        size: t.size,
      }));
    await indexBatch(localMedia, [], false);
  }, [busy, indexBatch, queue]);

  const handleToggleFavorite = useCallback(
    async (record: LibraryRecord) => {
      setMenuKey(null);
      const updated: LibraryRecord = { ...record, favorite: !record.favorite };
      try {
        await saveLibraryRecord(updated);
        setRecords((prev) => prev.map((r) => (r.key === record.key ? updated : r)));
      } catch {
        setStatusText(
          tr(language, {
            ro: 'Eroare de stocare. Biblioteca nu a putut fi salvată.',
            en: 'Storage error. Your library could not be saved.',
            it: 'Errore di archiviazione. Impossibile salvare la libreria.',
          })
        );
      }
    },
    [language]
  );

  const handleMoveRecord = useCallback(
    async (sourceKey: string, targetKey: string, after: boolean) => {
      if (busy || !isManualOrderActive || sourceKey === targetKey) return;
      const orderedKeys = orderLibraryRecords(records, order).map((r) => r.key);
      const fromIdx = orderedKeys.indexOf(sourceKey);
      const toIdx = orderedKeys.indexOf(targetKey);
      if (fromIdx < 0 || toIdx < 0) return;
      orderedKeys.splice(fromIdx, 1);
      const newTargetIdx = orderedKeys.indexOf(targetKey);
      orderedKeys.splice(newTargetIdx + (after ? 1 : 0), 0, sourceKey);
      setOrder(orderedKeys);
      try {
        await saveLibraryOrder(orderedKeys);
      } catch {
        // Ignore
      }
    },
    [busy, isManualOrderActive, order, records]
  );

  const handleRemoveRecord = useCallback(
    async (record: LibraryRecord) => {
      setMenuKey(null);
      const ok = window.confirm(
        tr(language, {
          ro: 'Elimini acest element din bibliotecă? Fișierul original nu este șters.',
          en: 'Remove this entry from the library? Your original file is not deleted.',
          it: 'Rimuovere dalla libreria? Il file originale non viene eliminato.',
        })
      );
      if (!ok) return;
      try {
        const nextOrder = await deleteLibraryRecord(record.key);
        setRecords((prev) => prev.filter((r) => r.key !== record.key));
        setOrder(nextOrder);
      } catch {
        setStatusText(
          tr(language, {
            ro: 'Eroare de stocare. Biblioteca nu a putut fi salvată.',
            en: 'Storage error. Your library could not be saved.',
            it: 'Errore di archiviazione. Impossibile salvare la libreria.',
          })
        );
      }
    },
    [language]
  );

  const handlePrimaryAction = useCallback(
    async (record: LibraryRecord) => {
      if (record.kind === 'pdf') {
        const ok = await onOpenLibraryPdf(record);
        if (ok) {
          const updated = await markLibraryPlayed(record.key);
          if (updated) {
            setRecords((prev) => prev.map((r) => (r.key === record.key ? updated : r)));
          }
          onClose();
        } else {
          setStatusText(
            tr(language, {
              ro: 'Fișier modificat sau indisponibil. Adaugă din nou originalul.',
              en: 'File changed or unavailable. Add the original again.',
              it: 'File modificato o non disponibile. Aggiungi di nuovo l’originale.',
            })
          );
        }
        return;
      }
      onPlayLibraryMedia(record);
      onClose();
    },
    [language, onClose, onOpenLibraryPdf, onPlayLibraryMedia]
  );

  const handlePlayNext = useCallback(
    (record: LibraryRecord) => {
      setMenuKey(null);
      const undo = onPlayNextLibraryMedia(record);
      setStatusText(
        `${tr(language, { ro: 'Urmează', en: 'Up next', it: 'A seguire' })} · ${record.title}`
      );
      if (undo) {
        setUndoAction({
          label: tr(language, { ro: 'Anulează', en: 'Undo', it: 'Annulla' }),
          fn: () => {
            undo();
            setStatusText('');
            setUndoAction(null);
          },
        });
      } else {
        setUndoAction(null);
      }
    },
    [language, onPlayNextLibraryMedia]
  );

  const handleQueueLater = useCallback(
    (record: LibraryRecord) => {
      setMenuKey(null);
      const undo = onQueueLaterLibraryMedia(record);
      setStatusText(
        `${tr(language, {
          ro: 'Adăugat la sfârșitul cozii',
          en: 'Added to end of queue',
          it: 'Aggiunto in fondo alla coda',
        })} · ${record.title}`
      );
      if (undo) {
        setUndoAction({
          label: tr(language, { ro: 'Anulează', en: 'Undo', it: 'Annulla' }),
          fn: () => {
            undo();
            setStatusText('');
            setUndoAction(null);
          },
        });
      } else {
        setUndoAction(null);
      }
    },
    [language, onQueueLaterLibraryMedia]
  );

  if (!open) return null;

  const summaryDefault =
    filter === 'playlists'
      ? `${tr(language, { ro: 'Playlisturi', en: 'Playlists', it: 'Playlist' })} · ${filteredPlaylists.length}`
      : `${records.length} ${tr(language, { ro: 'Elemente', en: 'Items', it: 'Elementi' })}${
          filteredRecords.length !== records.length ? ` · ${filteredRecords.length}` : ''
        }`;

  const libraryTabs: Array<PanelTabItem<LibraryFilter>> = [
    { id: 'all', label: tr(language, { ro: 'Toate', en: 'All', it: 'Tutti' }) },
    { id: 'audio', label: tr(language, { ro: 'Muzică', en: 'Music', it: 'Musica' }) },
    { id: 'video', label: 'Video' },
    { id: 'image', label: tr(language, { ro: 'Fotografii', en: 'Photos', it: 'Foto' }) },
    { id: 'pdf', label: 'PDF' },
    { id: 'favorite', label: tr(language, { ro: 'Favorite', en: 'Favorites', it: 'Preferiti' }) },
    { id: 'playlists', label: tr(language, { ro: 'Playlisturi', en: 'Playlists', it: 'Playlist' }), badge: playlists.length },
  ];

  const activeTabId: LibraryFilter =
    libraryTabs.some((t) => t.id === filter) ? filter : 'all';

  return (
    <PanelModal
      open={open}
      size="wide"
      title={tr(language, { ro: 'Bibliotecă', en: 'Library', it: 'Libreria' })}
      subtitle={statusText || summaryDefault}
      ariaLabel={tr(language, { ro: 'Bibliotecă', en: 'Library', it: 'Libreria' })}
      onClose={onClose}
      headerActions={
        <>
          <button
            type="button"
            className="sp-btn is-sm"
            disabled={busy || !window.sapira}
            onClick={() => void handleAddFolder()}
          >
            <FolderPlus size={14} />
            <span>{tr(language, { ro: '+ Folder', en: '+ Folder', it: '+ Cartella' })}</span>
          </button>

          <button
            type="button"
            className="sp-btn is-sm is-primary"
            disabled={busy || !window.sapira}
            onClick={() => void handleAddFiles()}
          >
            <FilePlus2 size={14} />
            <span>{tr(language, { ro: '+ Fișiere', en: '+ Files', it: '+ File' })}</span>
          </button>

          <div className="library-popover-wrap" ref={toolsRef}>
            <button
              type="button"
              className={`sp-btn is-sm ${toolsOpen ? 'is-selected' : ''}`}
              aria-expanded={toolsOpen}
              onClick={() => setToolsOpen((v) => !v)}
            >
              <SlidersHorizontal size={14} />
              <span>{tr(language, { ro: 'Acțiuni', en: 'Actions', it: 'Azioni' })}</span>
            </button>

            {toolsOpen && (
              <div className="library-floating-menu" role="menu">
                <button
                  type="button"
                  className="library-menu-item"
                  disabled={busy || queue.length === 0}
                  onClick={() => void handleIndexCurrentQueue()}
                >
                  <ListPlus size={14} />
                  <span>
                    {tr(language, {
                      ro: 'Indexează coada curentă',
                      en: 'Index current queue',
                      it: 'Indicizza la coda',
                    })}
                  </span>
                </button>
                <p className="library-menu-note">
                  {tr(language, {
                    ro: 'Biblioteca păstrează referințe către fișierele originale locale fără a le duplica.',
                    en: 'The library references your original local files on disk without duplicating them.',
                    it: 'La libreria fa riferimento ai file locali originali senza duplicarli.',
                  })}
                </p>
              </div>
            )}
          </div>

          {busy && (
            <button
              type="button"
              className="sp-btn is-sm is-danger"
              onClick={() => {
                cancelScanRef.current = true;
              }}
            >
              {tr(language, { ro: 'Anulează', en: 'Cancel', it: 'Annulla' })}
            </button>
          )}
        </>
      }
      tabs={
        <PanelTabs
          items={libraryTabs}
          activeId={activeTabId}
          ariaLabel={tr(language, { ro: 'Tip media', en: 'Media type', it: 'Tipo di media' })}
          onSelect={(next) => {
            setFilter(next);
            setLimit(PAGE_STEP);
            setStatusText('');
            setUndoAction(null);
          }}
        />
      }
    >
      <div className="sp-lib-workspace">
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Saved / Watched Folders Strip */}
        {folders.length > 0 && (
          <div className="library-folders-strip">
            <div className="library-folders-list">
              {folders.map((f) => (
                <span key={f.path} className="library-folder-chip" title={f.path}>
                  <Folder size={12} />
                  <span>{f.name}</span>
                  <button
                    type="button"
                    aria-label={tr(language, { ro: 'Elimină folder', en: 'Remove folder', it: 'Rimuovi cartella' })}
                    onClick={() => void handleRemoveWatchedFolder(f.path)}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
            <button
              type="button"
              className="library-inline-btn"
              disabled={busy}
              onClick={() => void handleRescanFolders()}
            >
              <RefreshCw size={12} />
              <span>{tr(language, { ro: 'Sincronizează', en: 'Sync folders', it: 'Sincronizza' })}</span>
            </button>
          </div>
        )}

        {/* Search, Filter & Sort Controls */}
        <div className="library-controls-bar">
          <div className="library-search-wrap">
            <Search size={14} className="library-search-icon" />
            <input
              ref={searchInputRef}
              type="search"
              className="library-search-input"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE_STEP);
              }}
              placeholder={
                filter === 'playlists'
                  ? tr(language, {
                      ro: 'Caută un playlist…',
                      en: 'Search playlists…',
                      it: 'Cerca playlist…',
                    })
                  : tr(language, {
                      ro: 'Caută titlu, artist, album, gen, an…',
                      en: 'Search title, artist, album, genre, year…',
                      it: 'Cerca titolo, artista, album, genere, anno…',
                    })
              }
            />
          </div>

          <div className="sp-lib-quick-chips">
            <button
              type="button"
              className={`sp-btn is-sm ${filter === 'recent' ? 'is-selected' : ''}`}
              onClick={() => {
                setFilter((cur) => (cur === 'recent' ? 'all' : 'recent'));
                setLimit(PAGE_STEP);
                setStatusText('');
                setUndoAction(null);
              }}
            >
              {tr(language, { ro: 'Recente', en: 'Recent', it: 'Recenti' })}
            </button>
            <button
              type="button"
              className={`sp-btn is-sm ${filter === 'continue' ? 'is-selected' : ''}`}
              onClick={() => {
                setFilter((cur) => (cur === 'continue' ? 'all' : 'continue'));
                setLimit(PAGE_STEP);
                setStatusText('');
                setUndoAction(null);
              }}
            >
              {tr(language, { ro: 'Continuă', en: 'Continue', it: 'Continua' })}
            </button>
          </div>

          {filter !== 'playlists' && (
            <label className="library-select-field">
              <span>{tr(language, { ro: 'Sortează după', en: 'Sort by', it: 'Ordina per' })}</span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as LibrarySort);
                  setLimit(PAGE_STEP);
                }}
              >
                <option value="manual">{tr(language, { ro: 'Ordinea mea', en: 'My order', it: 'Il mio ordine' })}</option>
                <option value="title">{tr(language, { ro: 'Titlu', en: 'Title', it: 'Titolo' })}</option>
                <option value="artist">{tr(language, { ro: 'Artist', en: 'Artist', it: 'Artista' })}</option>
                <option value="album">{tr(language, { ro: 'Album', en: 'Album', it: 'Album' })}</option>
                <option value="newest">{tr(language, { ro: 'Cele mai noi', en: 'Newest', it: 'Più recenti' })}</option>
                <option value="genre">{tr(language, { ro: 'Gen', en: 'Genre', it: 'Genere' })}</option>
                <option value="year">{tr(language, { ro: 'An', en: 'Year', it: 'Anno' })}</option>
              </select>
            </label>
          )}
        </div>

        {/* Status Summary */}
        <div className="library-summary-bar" role="status">
          <span>{statusText || summaryDefault}</span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {undoAction && (
              <button type="button" className="library-inline-btn" onClick={undoAction.fn}>
                {undoAction.label}
              </button>
            )}
            {filter !== 'playlists' &&
              filteredRecords.some((r) => r.kind === 'audio' || r.kind === 'video') && (
                <button
                  type="button"
                  className="sp-btn is-sm"
                  onClick={() => {
                    const playable = filteredRecords.filter(
                      (r) => r.kind === 'audio' || r.kind === 'video'
                    );
                    if (playable.length === 0) return;
                    onPlayLibraryMedia(playable[0]);
                    for (let i = 1; i < Math.min(playable.length, 40); i++) {
                      onQueueLaterLibraryMedia(playable[i]);
                    }
                    onClose();
                  }}
                >
                  <Play size={12} />
                  <span>{tr(language, { ro: 'Redă tot', en: 'Play all', it: 'Riproduci tutto' })}</span>
                </button>
              )}
          </div>
        </div>

        {/* Scrollable List */}
        <div className="library-list">
          {filter === 'playlists' ? (
            <>
              <div className="library-playlist-toolbar">
                <button
                  type="button"
                  className="library-btn"
                  onClick={() => {
                    onImportM3u();
                  }}
                >
                  <Upload size={14} />
                  <span>{tr(language, { ro: 'Importă M3U', en: 'Import M3U', it: 'Importa M3U' })}</span>
                </button>
              </div>
              {filteredPlaylists.length === 0 ? (
                <p className="library-empty">
                  {tr(language, {
                    ro: 'Niciun playlist găsit. Poți salva coada ca playlist.',
                    en: 'No playlists found. You can save the queue as a playlist.',
                    it: 'Nessuna playlist trovata. Puoi salvare la coda come playlist.',
                  })}
                </p>
              ) : (
                filteredPlaylists.map((pl) => (
                  <article key={pl.id} className="library-row library-playlist-row">
                    <div className="library-kind-badge">
                      <ListMusic size={15} />
                    </div>
                    <div className="library-desc">
                      <strong>{pl.name}</strong>
                      <span className="library-meta">
                        {pl.tracks.length}{' '}
                        {tr(language, { ro: 'piese', en: 'tracks', it: 'brani' })}
                      </span>
                    </div>
                    <div className="library-playlist-actions">
                      <button
                        type="button"
                        className="library-btn"
                        onClick={() => {
                          onPlayPlaylist(pl, true);
                          onClose();
                        }}
                      >
                        <Play size={13} />
                        <span>{tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}</span>
                      </button>
                      <button
                        type="button"
                        className="library-btn"
                        onClick={() => {
                          onPlayPlaylist(pl, false);
                          setStatusText(
                            `${tr(language, {
                              ro: 'Adăugat la sfârșitul cozii',
                              en: 'Added to end of queue',
                              it: 'Aggiunto in fondo alla coda',
                            })} · ${pl.name}`
                          );
                        }}
                      >
                        <ListEnd size={13} />
                        <span>{tr(language, { ro: 'În coadă', en: 'Queue', it: 'In coda' })}</span>
                      </button>
                      <button
                        type="button"
                        className="library-icon-btn"
                        title={tr(language, { ro: 'Exportă M3U', en: 'Export M3U', it: 'Esporta M3U' })}
                        onClick={() => onExportM3u(pl)}
                      >
                        <Download size={14} />
                      </button>
                    </div>
                  </article>
                ))
              )}
            </>
          ) : !loaded ? (
            <p className="library-empty">
              {tr(language, { ro: 'Se încarcă…', en: 'Loading…', it: 'Caricamento…' })}
            </p>
          ) : filteredRecords.length === 0 ? (
            <p className="library-empty">
              {records.length > 0
                ? tr(language, { ro: 'Niciun rezultat', en: 'No results', it: 'Nessun risultato' })
                : tr(language, {
                    ro: 'Biblioteca este goală. Adaugă fișiere sau un folder.',
                    en: 'Nothing here yet. Add files or a folder to start.',
                    it: 'Nessun elemento. Aggiungi file o una cartella.',
                  })}
            </p>
          ) : (
            <>
              {filteredRecords.slice(0, limit).map((record, index) => {
                const isCurrent = currentTrackPath === record.path;
                const isNext = nextTrackPath === record.path;
                const savedPos = record.kind === 'video' ? getSavedPosition(record.path) : null;
                const metaParts = [record.artist, record.album, record.genre, record.year].filter(Boolean);
                const thumbUrl =
                  record.kind === 'image' && window.sapira
                    ? `${window.sapira.toMediaUrl(record.path)}&thumbnail=1`
                    : null;
                const prevRow = filteredRecords[index - 1];
                const nextRow = filteredRecords[index + 1];

                return (
                  <article
                    key={record.key}
                    className={[
                      'library-row',
                      dragKey === record.key ? 'is-dragging' : '',
                      dragOverKey === record.key ? (dragAfter ? 'drop-after' : 'drop-before') : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    draggable={isManualOrderActive && !busy}
                    onDragStart={() => {
                      if (!isManualOrderActive || busy) return;
                      setDragKey(record.key);
                    }}
                    onDragOver={(e) => {
                      if (!isManualOrderActive || !dragKey || dragKey === record.key) return;
                      e.preventDefault();
                      const rect = e.currentTarget.getBoundingClientRect();
                      setDragOverKey(record.key);
                      setDragAfter(e.clientY >= rect.top + rect.height / 2);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragKey && dragOverKey && dragKey !== dragOverKey) {
                        void handleMoveRecord(dragKey, dragOverKey, dragAfter);
                      }
                      setDragKey(null);
                      setDragOverKey(null);
                    }}
                    onDragEnd={() => {
                      setDragKey(null);
                      setDragOverKey(null);
                    }}
                  >
                    {isManualOrderActive && (
                      <span
                        className="library-grip"
                        title={tr(language, { ro: 'Reordonează', en: 'Reorder', it: 'Riordina' })}
                        aria-hidden="true"
                      >
                        <GripVertical size={14} />
                      </span>
                    )}

                    <div className="library-kind-badge" aria-hidden="true">
                      {thumbUrl ? (
                        <img src={thumbUrl} alt="" loading="lazy" decoding="async" />
                      ) : record.kind === 'audio' ? (
                        <Music size={15} />
                      ) : record.kind === 'video' ? (
                        <Video size={15} />
                      ) : record.kind === 'image' ? (
                        <ImageIcon size={15} />
                      ) : (
                        <BookOpen size={15} />
                      )}
                    </div>

                    <div className="library-desc">
                      {(() => {
                        const clean = cleanMediaDisplayTitle(record.title || record.name);
                        return (
                          <div className="library-title-line">
                            <strong title={record.title || record.name}>{clean.title}</strong>
                            {record.favorite && (
                              <Heart size={12} className="library-fav-icon" fill="currentColor" />
                            )}
                            {clean.qualityBadge && (
                              <span className="sp-lib-quality-tag">{clean.qualityBadge}</span>
                            )}
                            <span className="library-ext-tag">{record.ext}</span>
                          </div>
                        );
                      })()}
                      <div className="library-meta-line">
                        {metaParts.length > 0 && (
                          <span className="library-meta">{metaParts.join(' · ')}</span>
                        )}
                        {savedPos !== null && savedPos > 0 && (
                          <span className="library-status-pill">
                            {tr(language, {
                              ro: 'Poziție salvată',
                              en: 'Saved position',
                              it: 'Posizione salvata',
                            })}{' '}
                            · {formatTime(savedPos)}
                          </span>
                        )}
                        {isCurrent && (
                          <span className="library-status-pill active">
                            {isPlaying
                              ? tr(language, { ro: 'Se redă', en: 'Now playing', it: 'In riproduzione' })
                              : tr(language, { ro: 'Selectată', en: 'Selected', it: 'Selezionato' })}
                          </span>
                        )}
                        {!isCurrent && isNext && (
                          <span className="library-status-pill">
                            {tr(language, { ro: 'Urmează', en: 'Up next', it: 'A seguire' })}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="library-btn"
                      data-remote-item="media"
                      onClick={() => void handlePrimaryAction(record)}
                    >
                      {record.kind === 'pdf' || record.kind === 'image'
                        ? tr(language, { ro: 'Deschide', en: 'Open', it: 'Apri' })
                        : tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}
                    </button>

                    <div className="lib-row-menu-wrap">
                      <button
                        type="button"
                        className="library-icon-btn"
                        aria-label={`${tr(language, { ro: 'Acțiuni', en: 'Actions', it: 'Azioni' })} · ${record.title}`}
                        aria-expanded={menuKey === record.key}
                        onClick={() => setMenuKey((cur) => (cur === record.key ? null : record.key))}
                      >
                        <MoreHorizontal size={15} />
                      </button>

                      {menuKey === record.key && (
                        <div className="library-floating-menu row-menu" role="menu">
                          <button
                            type="button"
                            className="library-menu-item"
                            onClick={() => void handleToggleFavorite(record)}
                          >
                            <Heart size={14} fill={record.favorite ? 'currentColor' : 'none'} />
                            <span>
                              {record.favorite
                                ? tr(language, {
                                    ro: 'Elimină din favorite',
                                    en: 'Remove from favorites',
                                    it: 'Rimuovi dai preferiti',
                                  })
                                : tr(language, {
                                    ro: 'Adaugă la favorite',
                                    en: 'Add to favorites',
                                    it: 'Aggiungi ai preferiti',
                                  })}
                            </span>
                          </button>

                          {isManualOrderActive && (
                            <>
                              <button
                                type="button"
                                className="library-menu-item"
                                disabled={!prevRow}
                                onClick={() => {
                                  setMenuKey(null);
                                  if (prevRow) void handleMoveRecord(record.key, prevRow.key, false);
                                }}
                              >
                                <ArrowUp size={14} />
                                <span>{tr(language, { ro: 'Mută mai sus', en: 'Move up', it: 'Sposta su' })}</span>
                              </button>
                              <button
                                type="button"
                                className="library-menu-item"
                                disabled={!nextRow}
                                onClick={() => {
                                  setMenuKey(null);
                                  if (nextRow) void handleMoveRecord(record.key, nextRow.key, true);
                                }}
                              >
                                <ArrowDown size={14} />
                                <span>{tr(language, { ro: 'Mută mai jos', en: 'Move down', it: 'Sposta giù' })}</span>
                              </button>
                            </>
                          )}

                          {record.kind !== 'pdf' && (
                            <>
                              <button
                                type="button"
                                className="library-menu-item"
                                onClick={() => handlePlayNext(record)}
                              >
                                <PlayCircle size={14} />
                                <span>
                                  {tr(language, {
                                    ro: 'Redă următorul',
                                    en: 'Play next',
                                    it: 'Riproduci dopo',
                                  })}
                                </span>
                              </button>
                              <button
                                type="button"
                                className="library-menu-item"
                                onClick={() => handleQueueLater(record)}
                              >
                                <ListEnd size={14} />
                                <span>
                                  {tr(language, {
                                    ro: 'Adaugă la sfârșitul cozii',
                                    en: 'Add to end of queue',
                                    it: 'Aggiungi in fondo alla coda',
                                  })}
                                </span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            className="library-menu-item danger"
                            onClick={() => void handleRemoveRecord(record)}
                          >
                            <Trash2 size={14} />
                            <span>{tr(language, { ro: 'Elimină', en: 'Remove', it: 'Rimuovi' })}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}

              {filteredRecords.length > limit && (
                <div className="library-more-wrap">
                  <button
                    type="button"
                    className="sp-btn is-sm"
                    onClick={() => setLimit((prev) => prev + PAGE_STEP)}
                  >
                    {tr(language, { ro: 'Mai multe', en: 'More', it: 'Altro' })} (
                    {filteredRecords.length - limit})
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        </div>

        {/* Compact Live Queue Preview Sidebar (Panel Kit v2.0) */}
        <aside className="sp-inspector">
          <div className="sp-field-top" style={{ marginBottom: 10 }}>
            <span style={{ fontSize: '0.92rem', fontWeight: 650 }}>
              {tr(language, { ro: 'Coadă', en: 'Queue', it: 'Coda' })} ({queue.length})
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {queue.length > 0 && onClearQueue && (
                <button
                  type="button"
                  className="sp-btn is-sm"
                  title={tr(language, { ro: 'Golește coada', en: 'Clear queue', it: 'Svuota coda' })}
                  aria-label={tr(language, { ro: 'Golește coada', en: 'Clear queue', it: 'Svuota coda' })}
                  onClick={onClearQueue}
                >
                  <Trash2 size={12} />
                </button>
              )}
              <button
                type="button"
                className="sp-btn is-sm"
                onClick={() => {
                  onClose();
                  onOpenQueue();
                }}
              >
                {tr(language, { ro: 'Vezi toate', en: 'View all', it: 'Vedi tutto' })}
              </button>
            </div>
          </div>
          {queue.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--sp-muted)' }}>
              {tr(language, {
                ro: 'Coada de redare este goală.',
                en: 'Playback queue is empty.',
                it: 'La coda di riproduzione è vuota.',
              })}
            </p>
          ) : (
            <div>
              {queue.slice(0, 8).map((item, idx) => {
                const isNow = idx === currentIndex;
                const clean = cleanMediaDisplayTitle(item.name);
                return (
                  <div
                    key={`${item.id}-${idx}`}
                    className={`sp-lib-queue-item ${isNow ? 'is-now' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectQueueIndex?.(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectQueueIndex?.(idx);
                      }
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <b title={item.name}>{clean.title}</b>
                      <small>
                        {isNow && <span className="sp-lib-queue-dot" aria-hidden="true" />}
                        {isNow && isPlaying
                          ? tr(language, { ro: 'În redare', en: 'Playing', it: 'In riproduzione' })
                          : [clean.qualityBadge, item.ext?.toUpperCase() || item.kind]
                              .filter(Boolean)
                              .join(' · ')}
                      </small>
                    </div>
                    {onRemoveFromQueue && (
                      <button
                        type="button"
                        className="sp-lib-queue-remove"
                        aria-label={tr(language, { ro: 'Elimină din coadă', en: 'Remove from queue', it: 'Rimuovi dalla coda' })}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveFromQueue(idx);
                        }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
              {queue.length > 8 && (
                <small style={{ display: 'block', marginTop: 8, color: 'var(--sp-muted)' }}>
                  +{queue.length - 8} {tr(language, { ro: 'în coadă', en: 'more in queue', it: 'altri in coda' })}
                </small>
              )}
            </div>
          )}
        </aside>
      </div>
    </PanelModal>
  );
}
