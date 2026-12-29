import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Copy,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  GitCompare,
  Home,
  Image as ImageIcon,
  Info,
  Keyboard,
  List,
  Maximize2,
  Moon,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  Presentation,
  Printer,
  Receipt,
  Redo2,
  Save,
  ScanLine,
  Search,
  Settings,
  Square,
  StickyNote,
  Sun,
  Table2,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../utils/i18n';
import {
  DESK_COMMAND_CATALOG,
  buildPaletteSearchIndex,
  searchDeskCommands,
  type PaletteIconKey,
  type PaletteRuntimeContext,
  type ResolvedPaletteCommand,
} from './commandPaletteEngine';
import '../styles/desk-command-palette.css';

interface DeskCommandPaletteProps {
  open: boolean;
  language: SapiraLanguage;
  context: PaletteRuntimeContext;
  recentIds: string[];
  onExecute: (commandId: string) => void;
  onClose: () => void;
}

function PaletteIcon({ name }: { name: PaletteIconKey }) {
  const size = 16;
  switch (name) {
    case 'file-plus': return <FilePlus2 size={size} />;
    case 'folder-open': return <FolderOpen size={size} />;
    case 'save': return <Save size={size} />;
    case 'printer': return <Printer size={size} />;
    case 'download': return <Download size={size} />;
    case 'upload': return <Upload size={size} />;
    case 'undo': return <Undo2 size={size} />;
    case 'redo': return <Redo2 size={size} />;
    case 'search': return <Search size={size} />;
    case 'panel-left': return <PanelLeft size={size} />;
    case 'panel-right': return <PanelRight size={size} />;
    case 'zoom-in': return <ZoomIn size={size} />;
    case 'zoom-out': return <ZoomOut size={size} />;
    case 'maximize': return <Maximize2 size={size} />;
    case 'sun': return <Sun size={size} />;
    case 'moon': return <Moon size={size} />;
    case 'settings': return <Settings size={size} />;
    case 'type': return <Type size={size} />;
    case 'home': return <Home size={size} />;
    case 'file-text': return <FileText size={size} />;
    case 'book-open': return <BookOpen size={size} />;
    case 'table': return <Table2 size={size} />;
    case 'presentation': return <Presentation size={size} />;
    case 'receipt': return <Receipt size={size} />;
    case 'wrench': return <Wrench size={size} />;
    case 'git-compare': return <GitCompare size={size} />;
    case 'scan': return <ScanLine size={size} />;
    case 'plus': return <Plus size={size} />;
    case 'copy': return <Copy size={size} />;
    case 'trash': return <Trash2 size={size} />;
    case 'sticky-note': return <StickyNote size={size} />;
    case 'play': return <Play size={size} />;
    case 'list': return <List size={size} />;
    case 'image': return <ImageIcon size={size} />;
    case 'square': return <Square size={size} />;
    case 'chart': return <BarChart3 size={size} />;
    case 'keyboard': return <Keyboard size={size} />;
    case 'info': return <Info size={size} />;
    case 'x': return <X size={size} />;
  }
}

export function DeskCommandPalette({
  open,
  language,
  context,
  recentIds,
  onExecute,
  onClose,
}: DeskCommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const priorFocusRef = useRef<HTMLElement | null>(null);
  const execLockRef = useRef(false);
  const listboxId = useId();

  const isMac = typeof window !== 'undefined' && window.sapira?.platform === 'darwin';

  // Rebuild search index only when language changes (zero work on keystrokes beyond in-memory filter)
  const searchIndex = useMemo(() => buildPaletteSearchIndex(DESK_COMMAND_CATALOG, language), [language]);

  const sections = useMemo(
    () => searchDeskCommands(searchIndex, query, context, { recentIds, isMac }),
    [searchIndex, query, context, recentIds, isMac],
  );

  const flatItems = useMemo<ResolvedPaletteCommand[]>(
    () => sections.flatMap((s) => s.items),
    [sections],
  );

  // Save/restore focus cleanly on open/close
  useEffect(() => {
    if (open) {
      execLockRef.current = false;
      priorFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // Keep activeIndex pointing at the first enabled item when results change
  useEffect(() => {
    if (!open) return;
    if (flatItems.length === 0) {
      setActiveIndex(-1);
      return;
    }
    const firstEnabled = flatItems.findIndex((item) => !item.disabled);
    setActiveIndex(firstEnabled >= 0 ? firstEnabled : 0);
  }, [open, query, flatItems.length]);

  // Scroll active item into view
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const item = flatItems[activeIndex];
    if (!item) return;
    const el = listRef.current?.querySelector(`[data-cmd-id="${CSS.escape(item.id)}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex, flatItems]);

  if (!open) return null;

  const closeAndRestoreFocus = () => {
    onClose();
    requestAnimationFrame(() => {
      const prev = priorFocusRef.current;
      if (prev && document.contains(prev)) {
        prev.focus({ preventScroll: true });
      }
    });
  };

  const triggerItem = (item: ResolvedPaletteCommand) => {
    if (item.disabled || execLockRef.current) return;
    execLockRef.current = true;
    onClose();
    // Execute after closing so modals/confirmations/focus receive clean state
    requestAnimationFrame(() => {
      onExecute(item.id);
      execLockRef.current = false;
    });
  };

  const moveSelection = (dir: 1 | -1) => {
    if (flatItems.length === 0) return;
    let idx = activeIndex;
    for (let step = 0; step < flatItems.length; step += 1) {
      idx = (idx + dir + flatItems.length) % flatItems.length;
      if (!flatItems[idx].disabled) {
        setActiveIndex(idx);
        return;
      }
    }
  };

  const activeItem = activeIndex >= 0 ? flatItems[activeIndex] : null;

  return (
    <div
      className="sp-cmdp-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeAndRestoreFocus();
      }}
    >
      <div
        className="sp-cmdp-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={tr(language, { ro: 'Paletă de comenzi', en: 'Command Palette', it: 'Tavolozza comandi' })}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            inputRef.current?.focus();
          }
        }}
      >
        <div className="sp-cmdp-search-row">
          <Search size={17} className="sp-cmdp-search-ico" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="sp-cmdp-input"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-activedescendant={activeItem ? `${listboxId}-${activeItem.id}` : undefined}
            placeholder={tr(language, {
              ro: 'Caută o comandă sau navighează…',
              en: 'Type a command or navigate…',
              it: 'Cerca un comando o naviga…',
            })}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeAndRestoreFocus();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                moveSelection(1);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                moveSelection(-1);
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (activeItem && !activeItem.disabled) {
                  triggerItem(activeItem);
                }
              }
            }}
          />
          {query && (
            <button
              type="button"
              className="sp-cmdp-clear"
              aria-label={tr(language, { ro: 'Șterge căutarea', en: 'Clear search', it: 'Cancella ricerca' })}
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="sp-cmdp-results" id={listboxId} role="listbox" ref={listRef}>
          {flatItems.length === 0 ? (
            <div className="sp-cmdp-empty" role="status">
              <strong>{tr(language, { ro: 'Nicio comandă găsită', en: 'No commands found', it: 'Nessun comando trovato' })}</strong>
              <span>
                {tr(language, {
                  ro: 'Încearcă un alt termen, ex. „salvează”, „slide”, „PDF” sau „Pure”.',
                  en: 'Try another keyword, e.g. “save”, “slide”, “PDF”, or “Pure”.',
                  it: 'Prova un altro termine, es. «salva», «slide», «PDF» o «Pure».',
                })}
              </span>
            </div>
          ) : (
            sections.map((section) => (
              <div key={section.id} className="sp-cmdp-group" role="group" aria-label={section.title}>
                <div className="sp-cmdp-group-title">{section.title}</div>
                {section.items.map((item) => {
                  const idx = flatItems.findIndex((f) => f.id === item.id);
                  const isActive = idx === activeIndex;
                  return (
                    <div
                      key={item.id}
                      id={`${listboxId}-${item.id}`}
                      data-cmd-id={item.id}
                      role="option"
                      aria-selected={isActive}
                      aria-disabled={item.disabled || undefined}
                      className={`sp-cmdp-item${isActive ? ' is-active' : ''}${item.disabled ? ' is-disabled' : ''}`}
                      onMouseEnter={() => {
                        if (!item.disabled) setActiveIndex(idx);
                      }}
                      onClick={() => triggerItem(item)}
                    >
                      <span className="sp-cmdp-item-ico" aria-hidden="true">
                        <PaletteIcon name={item.icon} />
                      </span>
                      <span className="sp-cmdp-item-copy">
                        <span className="sp-cmdp-item-label">{item.label}</span>
                        {item.disabled && item.disabledReason ? (
                          <span className="sp-cmdp-item-reason">{item.disabledReason}</span>
                        ) : (
                          <span className="sp-cmdp-item-ctx">{item.contextLabel}</span>
                        )}
                      </span>
                      {item.accelerator && (
                        <kbd className="sp-cmdp-kbd">{item.accelerator}</kbd>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="sp-cmdp-footer">
          <span>
            <kbd>↑</kbd><kbd>↓</kbd> {tr(language, { ro: 'Navighează', en: 'Navigate', it: 'Naviga' })}
            <span className="sp-cmdp-dot">·</span>
            <kbd>↵</kbd> {tr(language, { ro: 'Execută', en: 'Run', it: 'Esegui' })}
            <span className="sp-cmdp-dot">·</span>
            <kbd>Esc</kbd> {tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
          </span>
          <span className="sp-cmdp-count" aria-live="polite">
            {flatItems.length} {tr(language, {
              ro: flatItems.length === 1 ? 'comandă' : 'comenzi',
              en: flatItems.length === 1 ? 'command' : 'commands',
              it: flatItems.length === 1 ? 'comando' : 'comandi',
            })}
          </span>
        </div>
      </div>
    </div>
  );
}
