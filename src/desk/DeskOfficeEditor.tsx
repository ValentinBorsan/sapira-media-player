import { OFFICE_DRAFT_KEY, readOfficeDraft, confirmOfficeReplacement } from './officeDraft';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookMarked,
  Calendar,
  Check,
  CaseSensitive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Eraser,
  FilePlus2,
  FileText,
  Highlighter,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Minus,
  Paintbrush,
  PanelRight,
  PanelTop,
  Plus,
  Printer,
  Redo2,
  Rows3,
  Ruler,
  Search,
  SeparatorHorizontal,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  Trash2,
  Underline,
  Undo2,
  X,
  Type,
} from 'lucide-react';
import { SapiraNoticeBus } from '../components/SapiraNoticeHost';
import { tr, type SapiraLanguage } from '../utils/i18n';
import type { OfficeDocKind, ParsedOfficeDoc } from '../utils/officeParser';
import {
  downloadOfficeBlob,
  exportHtmlToDocxBlob,
  exportHtmlToMarkdownBlob,
  exportHtmlToOdtBlob,
  exportHtmlToRtfBlob,
  printEditorHtml,
} from '../utils/officeWriter';
import { downloadPdfBlob, textToPdfBlob } from '../utils/sapiraWorkPdf';
import type { DeskPreferences } from './deskPreferences';
import { FONT_FAMILIES, FONT_LIBRARY_CHANGE_EVENT, fontStack, listFontFavorites, suggestFontFamily } from '../utils/fontLibrary';
import { hydrateStoredCustomFonts, installCustomFontFile, isFontAvailable, type StoredCustomFont } from '../utils/fontLoader';

type PaperTheme = 'auto' | 'white' | 'sepia' | 'night';

interface DeskOfficeEditorProps {
  active: boolean;
  shortcutsEnabled: boolean;
  edited: { current: boolean };
  draftClearCount: number;
  lang: SapiraLanguage;
  prefs: DeskPreferences;
  loadedDoc: ParsedOfficeDoc | null;
  loading?: boolean;
  error?: string;
  onRequestOpenFile: () => void;
  onOpenFontStudio?: () => void;
  onExportedDocument?: (name: string, kind: OfficeDocKind | 'PDF') => void;
}

interface OutlineItem {
  id: string;
  level: number;
  text: string;
}

interface ReviewComment {
  id: string;
  quote: string;
  note: string;
  createdAt: string;
}

interface CopiedFormat {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  color: string;
}

const LEGACY_FONT_OPTIONS = [
  { label: 'Instrument Serif (Sapira)', value: "'Instrument Serif', Georgia, serif" },
  { label: 'Plus Jakarta Sans (Sapira)', value: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { label: 'Outfit Sans (Sapira)', value: "'Outfit', system-ui, sans-serif" },
  { label: 'JetBrains Mono (Sapira)', value: "'JetBrains Mono', ui-monospace, monospace" },
  { label: 'Georgia (Editorial)', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Palatino (Literar)', value: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
  { label: 'Baskerville (Clasic)', value: "Baskerville, 'Baskerville Old Face', Georgia, serif" },
  { label: 'Times New Roman (Formal)', value: "'Times New Roman', Times, serif" },
  { label: 'Helvetica Neue (Business)', value: "'Helvetica Neue', Arial, sans-serif" },
  { label: 'Verdana (Claritate)', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS (Modern)', value: "'Trebuchet MS', Helvetica, sans-serif" },
  { label: 'Courier New (Mașină de scris)', value: "'Courier New', Courier, monospace" },
];


const FONT_SIZE_OPTIONS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96, 100];

const SPECIAL_CHARS = ['„', '”', '—', '–', '€', '§', '©', '®', '™', '•', '✓', '×', '÷', '±', '°', '…'];

function editorHtmlWithoutTemporaryFontStyles(editor: HTMLElement): string {
  const copy = editor.cloneNode(true) as HTMLElement;
  copy.querySelectorAll<HTMLElement>('[data-sapira-original-font]').forEach((element) => {
    delete element.dataset.sapiraOriginalFont;
    delete element.dataset.sapiraFontPreview;
    element.style.removeProperty('--sapira-font-preview');
  });
  return copy.innerHTML;
}

interface DeskSelectOption {
  value: string;
  label: string;
  style?: React.CSSProperties;
}

function DeskSelect({
  value,
  options,
  onChange,
  ariaLabel,
  title,
  className = '',
  searchable = false,
  searchPlaceholder = 'Search…',
}: {
  value: string;
  options: DeskSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  title?: string;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const visibleOptions = searchable && search.trim()
    ? options.filter((option) => option.label.toLowerCase().includes(search.trim().toLowerCase()))
    : options;
  const selectedIndex = Math.max(0, visibleOptions.findIndex((option) => option.value === value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const selected = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      if (searchable) searchRef.current?.focus();
      else optionRefs.current[activeIndex]?.focus();
    }
  }, [open, activeIndex, searchable]);

  const choose = (option: DeskSelectOption) => {
    onChange(option.value);
    setOpen(false);
    rootRef.current?.querySelector<HTMLButtonElement>('.desk-select-trigger')?.focus();
  };

  const moveActive = (next: number) => {
    if (!visibleOptions.length) return;
    setActiveIndex((next + visibleOptions.length) % visibleOptions.length);
  };

  return (
      <div ref={rootRef} className={`desk-select ${className}`}>
      <button
        type="button"
        className="desk-select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={title}
        onClick={() => {
          setSearch('');
          setActiveIndex(Math.max(0, options.findIndex((option) => option.value === value)));
          setOpen((current) => !current);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex(selectedIndex);
            setOpen(true);
          }
        }}
      >
        <span style={selected?.style}>{selected?.label}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div
          className="desk-select-menu"
          aria-label={ariaLabel}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              moveActive(activeIndex + (event.key === 'ArrowDown' ? 1 : -1));
            } else if (event.key === 'Home' || event.key === 'End') {
              event.preventDefault();
              setActiveIndex(event.key === 'Home' ? 0 : visibleOptions.length - 1);
            } else if (event.key === 'Enter' && searchable) {
              event.preventDefault();
              if (visibleOptions[activeIndex]) choose(visibleOptions[activeIndex]);
            } else if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              rootRef.current?.querySelector<HTMLButtonElement>('.desk-select-trigger')?.focus();
            }
          }}
        >
          {searchable && <input ref={searchRef} className="desk-select-search" aria-label={`${ariaLabel} search`} value={search} onChange={(event) => { setSearch(event.target.value); setActiveIndex(0); }} onKeyDown={(event) => { if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && visibleOptions.length) { event.preventDefault(); moveActive(activeIndex + (event.key === 'ArrowDown' ? 1 : -1)); optionRefs.current[activeIndex]?.focus(); } }} placeholder={searchPlaceholder} />}
          <div role="listbox" aria-label={ariaLabel}>
          {visibleOptions.map((option, index) => (
            <button
              key={option.value}
              ref={(node) => { optionRefs.current[index] = node; }}
              type="button"
              role="option"
              aria-selected={option.value === value}
              className="desk-select-option"
              style={option.style}
              onFocus={() => setActiveIndex(index)}
              onClick={() => choose(option)}
            >
              <span>{option.label}</span>
              {option.value === value && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
          {!visibleOptions.length && <span className="desk-select-empty">No matching fonts</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function getTemplates(lang: SapiraLanguage): Array<{ id: string; label: string; title: string; html: string }> {
  const today = new Date().toLocaleDateString(lang === 'ro' ? 'ro-RO' : lang === 'it' ? 'it-IT' : 'en-US');
  return [
    {
      id: 'blank',
      label: tr(lang, { ro: 'Document gol', en: 'Blank Document', it: 'Documento vuoto' }),
      title: tr(lang, { ro: 'Document nou', en: 'Untitled Document', it: 'Nuovo documento' }),
      html: '<p><br></p>',
    },
    {
      id: 'letter',
      label: tr(lang, { ro: 'Scrisoare formală', en: 'Formal Letter', it: 'Lettera formale' }),
      title: tr(lang, { ro: 'Scrisoare formală', en: 'Formal Letter', it: 'Lettera formale' }),
      html: `<p style="text-align:right">${today}</p><h1>${tr(lang, {
        ro: 'Către: Nume Destinatar / Companie',
        en: 'To: Recipient Name / Company',
        it: 'A: Nome Destinatario / Azienda',
      })}</h1><p><strong>${tr(lang, { ro: 'Subiect:', en: 'Subject:', it: 'Oggetto:' })}</strong> ${tr(lang, {
        ro: 'Solicitare colaborare',
        en: 'Collaboration proposal',
        it: 'Proposta di collaborazione',
      })}</p><p>${tr(lang, {
        ro: 'Stimate domn / Stimată doamnă,',
        en: 'Dear Sir or Madam,',
        it: 'Gentile Signore / Signora,',
      })}</p><p>${tr(lang, {
        ro: 'Vă scriu cu privire la subiectul menționat mai sus. Vă rog să regăsiți mai jos detaliile principale și pașii propuși.',
        en: 'I am writing regarding the subject above. Please find below the key details and proposed next steps.',
        it: 'Le scrivo in merito all’oggetto indicato. Di seguito trova i dettagli principali e i prossimi passi proposti.',
      })}</p><p>${tr(lang, { ro: 'Cu stimă,', en: 'Kind regards,', it: 'Cordiali saluti,' })}</p><p><strong>${tr(lang, {
        ro: 'Numele tău',
        en: 'Your Name',
        it: 'Il tuo nome',
      })}</strong></p>`,
    },
    {
      id: 'minutes',
      label: tr(lang, { ro: 'Proces-verbal ședință', en: 'Meeting Minutes', it: 'Verbale riunione' }),
      title: tr(lang, { ro: 'Proces-verbal ședință', en: 'Meeting Minutes', it: 'Verbale riunione' }),
      html: `<h1>${tr(lang, { ro: 'Proces-verbal ședință', en: 'Meeting Minutes', it: 'Verbale della riunione' })}</h1><p><strong>${tr(lang, {
        ro: 'Data:',
        en: 'Date:',
        it: 'Data:',
      })}</strong> ${today} &nbsp;|&nbsp; <strong>${tr(lang, {
        ro: 'Participanți:',
        en: 'Attendees:',
        it: 'Partecipanti:',
      })}</strong> —</p><h2>${tr(lang, { ro: '1. Ordinea de zi', en: '1. Agenda', it: '1. Ordine del giorno' })}</h2><ul><li>${tr(lang, {
        ro: 'Stadiul proiectului curent',
        en: 'Current project status',
        it: 'Stato attuale del progetto',
      })}</li><li>${tr(lang, { ro: 'Decizii și termene', en: 'Decisions and deadlines', it: 'Decisioni e scadenze' })}</li></ul><h2>${tr(lang, {
        ro: '2. Acțiuni stabilite',
        en: '2. Action Items',
        it: '2. Azioni concordate',
      })}</h2><table><tbody><tr><th>${tr(lang, { ro: 'Acțiune', en: 'Action', it: 'Azione' })}</th><th>${tr(lang, {
        ro: 'Responsabil',
        en: 'Owner',
        it: 'Responsabile',
      })}</th><th>${tr(lang, { ro: 'Termen', en: 'Due Date', it: 'Scadenza' })}</th></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>`,
    },
    {
      id: 'cv',
      label: tr(lang, { ro: 'CV curat', en: 'Clean Resume / CV', it: 'CV pulito' }),
      title: 'Curriculum Vitae',
      html: `<h1>Nume Prenume</h1><p>Email · Telefon · Oraș · LinkedIn / Portofoliu</p><hr /><h2>${tr(lang, {
        ro: 'Rezumat profesional',
        en: 'Professional Summary',
        it: 'Profilo professionale',
      })}</h2><p>${tr(lang, {
        ro: 'Descriere scurtă a experienței, rezultatelor și domeniilor de expertiză.',
        en: 'Concise overview of your experience, measurable results, and core strengths.',
        it: 'Breve sintesi di esperienza, risultati e competenze chiave.',
      })}</p><h2>${tr(lang, { ro: 'Experiență', en: 'Experience', it: 'Esperienza' })}</h2><h3>${tr(lang, {
        ro: 'Rol · Companie (2022 – Prezent)',
        en: 'Role · Company (2022 – Present)',
        it: 'Ruolo · Azienda (2022 – Oggi)',
      })}</h3><ul><li>${tr(lang, { ro: 'Realizare principală 1', en: 'Key achievement 1', it: 'Risultato chiave 1' })}</li><li>${tr(lang, {
        ro: 'Realizare principală 2',
        en: 'Key achievement 2',
        it: 'Risultato chiave 2',
      })}</li></ul><h2>${tr(lang, { ro: 'Educație & Competențe', en: 'Education & Skills', it: 'Istruzione e competenze' })}</h2><p>—</p>`,
    },
  ];
}

function safeFileSlug(title: string): string {
  return (title || 'Document-Sapira')
    .replace(/[\\/:*?"<>|]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 70) || 'Document-Sapira';
}

export const DeskOfficeEditor = memo(function DeskOfficeEditor({
  active,
  shortcutsEnabled,
  edited,
  draftClearCount,
  lang,
  prefs,
  loadedDoc,
  loading,
  error,
  onRequestOpenFile,
  onOpenFontStudio,
  onExportedDocument,
}: DeskOfficeEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const paperStageRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const exportTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lastLoadedRef = useRef<ParsedOfficeDoc | null>(null);
  const fontSelectionRef = useRef<Range | null>(null);

  const [docTitle, setDocTitle] = useState(() =>
    tr(lang, { ro: 'Document nou', en: 'Untitled Document', it: 'Nuovo documento' }));
  const [docKind, setDocKind] = useState<OfficeDocKind>('DOCX');
  const [dirty, setDirty] = useState(false);
  const [savedAtClearCount, setSavedAtClearCount] = useState<number | null>(null);
  const [draftUnreadable, setDraftUnreadable] = useState(false);
  const [restored, setRestored] = useState(false);
  const protectedByDraft = savedAtClearCount === draftClearCount;

  // View options
  const [paperTheme, setPaperTheme] = useState<PaperTheme>(prefs.defaultPaper);
  const [pageView, setPageView] = useState(true);
  const [pageMargin, setPageMargin] = useState<'narrow' | 'standard' | 'wide'>('standard');
  const [showRulers, setShowRulers] = useState(prefs.showRulers);
  const [leftMarginCm, setLeftMarginCm] = useState(2.2);
  const [rightMarginCm, setRightMarginCm] = useState(2.2);
  const [topMarginCm, setTopMarginCm] = useState(2.0);
  const [draggingHandle, setDraggingHandle] = useState<'left' | 'right' | null>(null);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [columns, setColumns] = useState<1 | 2>(1);
  const [watermark, setWatermark] = useState('');
  const [showInspector, setShowInspector] = useState(false);
  const [copiedFormat, setCopiedFormat] = useState<CopiedFormat | null>(null);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [footnoteCount, setFootnoteCount] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [focusToolsVisible, setFocusToolsVisible] = useState(false);
  const [showHeaderFooter, setShowHeaderFooter] = useState(false);
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [showLinkBar, setShowLinkBar] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [zoom, setZoom] = useState(100);
  const [lineSpacing, setLineSpacing] = useState<'1.15' | '1.5' | '2.0'>('1.5');
  const [fontFamily, setFontFamily] = useState(prefs.defaultFont);
  const [availableFonts, setAvailableFonts] = useState<StoredCustomFont[]>([]);
  const [fontFavorites, setFontFavorites] = useState<string[]>([]);
  const [missingOfficeFonts, setMissingOfficeFonts] = useState<string[]>([]);
  const [officeFontSubstitutions, setOfficeFontSubstitutions] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem('sapira.desk.office-font-substitutions.v1') || '{}') as Record<string, string>; } catch { return {}; }
  });
  const [fontImportTarget, setFontImportTarget] = useState<string | null>(null);
  const [fontImportStatus, setFontImportStatus] = useState('');
  const [recentFonts, setRecentFonts] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('sapira.desk.font-recents.v1') || '[]') as string[]; } catch { return []; }
  });
  const [fontSizePt, setFontSizePt] = useState(12);
  const [documentBaseFontSizePt, setDocumentBaseFontSizePt] = useState(12);
  const [customFontSize, setCustomFontSize] = useState('');
  const [blockTag, setBlockTag] = useState('p');
  const [showOutline, setShowOutline] = useState(false);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showSymbols, setShowSymbols] = useState(false);

  // Find & Replace
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  // Live metrics & outline
  const [stats, setStats] = useState({
    words: 0,
    chars: 0,
    charsNoSpaces: 0,
    paragraphs: 0,
    sentences: 0,
    readMin: 1,
    speakMin: 1,
  });
  const [outline, setOutline] = useState<OutlineItem[]>([]);

  const templates = useMemo(() => getTemplates(lang), [lang]);

  const refreshMetrics = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const text = (el.innerText || '').trim();
    const words = text ? text.split(/\s+/).length : 0;
    const chars = text.length;
    const charsNoSpaces = text.replace(/\s+/g, '').length;
    const paragraphs = text ? text.split(/\n+/).filter((p) => p.trim()).length : 0;
    const sentences = text ? text.split(/[.!?]+/).filter((s) => s.trim()).length : 0;
    const readMin = Math.max(1, Math.ceil(words / 220));
    const speakMin = Math.max(1, Math.ceil(words / 130));
    setStats({ words, chars, charsNoSpaces, paragraphs, sentences, readMin, speakMin });

    const headings = Array.from(el.querySelectorAll('h1, h2, h3'));
    setOutline(
      headings
        .map((h, idx) => ({
          id: `h-${idx}`,
          level: Number(h.tagName[1]) || 1,
          text: (h.textContent || '').trim(),
        }))
        .filter((h) => h.text.length > 0)
    );
  }, []);

  // Sync global preferences updates into editor defaults
  useEffect(() => {
    setShowRulers(prefs.showRulers);
  }, [prefs.showRulers]);

  useEffect(() => {
    setPaperTheme(prefs.defaultPaper);
  }, [prefs.defaultPaper]);

  useEffect(() => {
    setFontFamily(prefs.defaultFont);
  }, [prefs.defaultFont]);

  useEffect(() => {
    let active = true;
    const refreshFonts = () => {
      void Promise.all([hydrateStoredCustomFonts(), listFontFavorites()]).then(([fonts, favorites]) => {
        if (!active) return;
        setAvailableFonts(fonts);
        setFontFavorites(favorites);
        const range = fontSelectionRef.current;
        if (range && editorRef.current?.contains(range.commonAncestorContainer)) {
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        }
      });
    };
    refreshFonts();
    window.addEventListener(FONT_LIBRARY_CHANGE_EVENT, refreshFonts);
    return () => { active = false; window.removeEventListener(FONT_LIBRARY_CHANGE_EVENT, refreshFonts); };
  }, []);

  useEffect(() => {
    try { localStorage.setItem('sapira.desk.office-font-substitutions.v1', JSON.stringify(officeFontSubstitutions)); }
    catch { /* local preferences may be unavailable */ }
  }, [officeFontSubstitutions]);

  useEffect(() => {
    const families = loadedDoc?.usedFonts || [];
    setMissingOfficeFonts(families.filter((family) => !isFontAvailable(family)));
  }, [availableFonts, loadedDoc]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.querySelectorAll<HTMLElement>('[style*="font-family"]').forEach((element) => {
      const originalFamily = element.dataset.sapiraOriginalFont || element.style.fontFamily;
      if (!element.dataset.sapiraOriginalFont) element.dataset.sapiraOriginalFont = originalFamily;
      const name = originalFamily.split(',')[0].replace(/["']/g, '').trim();
      const replacement = officeFontSubstitutions[name];
      if (replacement) {
        element.dataset.sapiraFontPreview = 'true';
        element.style.setProperty('--sapira-font-preview', fontStack(replacement, availableFonts));
      } else {
        delete element.dataset.sapiraFontPreview;
        element.style.removeProperty('--sapira-font-preview');
      }
    });
  }, [availableFonts, loadedDoc, officeFontSubstitutions]);

  const handleOfficeFontImport = async (file: File | null) => {
    if (!file) return;
    setFontImportStatus('');
    try {
      await installCustomFontFile(file, fontImportTarget || undefined);
      const fonts = await hydrateStoredCustomFonts();
      setAvailableFonts(fonts);
      setFontImportStatus(tr(lang, { ro: `Font importat: ${file.name}`, en: `Imported font: ${file.name}`, it: `Font importato: ${file.name}` }));
      window.dispatchEvent(new Event(FONT_LIBRARY_CHANGE_EVENT));
    } catch (error) {
      setFontImportStatus(tr(lang, {
        ro: (error as Error).message === 'font-duplicate' ? 'Acest font sau această variantă există deja.' : 'Fișierul nu este un font valid, depășește limita sau nu poate fi salvat local.',
        en: (error as Error).message === 'font-duplicate' ? 'This font or style is already imported.' : 'The file is invalid, exceeds the size limit or cannot be stored locally.',
        it: (error as Error).message === 'font-duplicate' ? 'Questo font o stile è già importato.' : 'Il file non è valido, supera il limite o non può essere salvato localmente.',
      }));
    } finally {
      setFontImportTarget(null);
    }
  };

  const editorFontOptions = useMemo(() => {
    const legacy = LEGACY_FONT_OPTIONS.map((font) => ({
      value: font.value,
      label: font.label,
      style: { fontFamily: font.value },
      family: font.label.split(' (')[0],
    }));
    const catalog = FONT_FAMILIES.map((font) => ({
      value: font.stack,
      label: fontFavorites.includes(font.family) ? `★ ${font.family}` : recentFonts.includes(font.family) ? `↻ ${font.family}` : font.source === 'System' && !isFontAvailable(font.family) ? `⚠ ${font.family}` : font.family,
      style: { fontFamily: font.stack },
      family: font.family,
    }));
    const imported = availableFonts.map((font) => ({
      value: fontStack(font.family, availableFonts),
      label: fontFavorites.includes(font.family) ? `★ ${font.family} · Imported` : `Imported · ${font.family}`,
      style: { fontFamily: fontStack(font.family, availableFonts) },
      family: font.family,
    }));
    const all = [...legacy, ...catalog, ...imported].filter((option, index, list) => list.findIndex((other) => other.value === option.value) === index);
    if (!all.some((option) => option.value === fontFamily)) {
      all.unshift({ value: fontFamily, label: fontFamily, style: { fontFamily }, family: fontFamily });
    }
    return all.sort((a, b) => {
      const aPriority = fontFavorites.includes(a.family) ? 0 : recentFonts.includes(a.family) ? 1 : 2;
      const bPriority = fontFavorites.includes(b.family) ? 0 : recentFonts.includes(b.family) ? 1 : 2;
      return aPriority - bPriority || a.family.localeCompare(b.family);
    });
  }, [availableFonts, fontFamily, fontFavorites, recentFonts]);

  const chooseFontFamily = (value: string) => {
    setFontFamily(value);
    const selected = editorFontOptions.find((option) => option.value === value)?.family || value;
    const next = [selected, ...recentFonts.filter((font) => font.toLowerCase() !== selected.toLowerCase())].slice(0, 6);
    setRecentFonts(next);
    try { localStorage.setItem('sapira.desk.font-recents.v1', JSON.stringify(next)); } catch { /* local storage unavailable */ }
  };

  const pageWidthCm = orientation === 'landscape' ? 29.7 : 21.0;
  const pageHeightCm = orientation === 'landscape' ? 21.0 : 29.7;
  const pageHeightPx = orientation === 'landscape' ? 794 : 1123;
  const rulerUnit = prefs.rulerUnit;

  // Real-time pagination & page navigation state (Word-style multi-page view)
  const paperSheetRef = useRef<HTMLDivElement | null>(null);
  const [pageCount, setPageCount] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageJumpInput, setPageJumpInput] = useState('1');

  const recomputePagination = useCallback(() => {
    const sheet = paperSheetRef.current;
    const editor = editorRef.current;
    if (!sheet || !editor) return;
    // Measure natural content height (excluding forced multi-page minHeight)
    const contentH = editor.scrollHeight + (showHeaderFooter ? 110 : 0) + Math.round(topMarginCm * 52);
    const heightPages = Math.max(1, Math.ceil(contentH / pageHeightPx));
    const manualBreakPages = editor.querySelectorAll('.desk-page-break').length + 1;
    const total = Math.max(heightPages, manualBreakPages);
    setPageCount((prev) => (prev === total ? prev : total));
    setCurrentPage((prev) => {
      const clamped = Math.max(1, Math.min(total, prev));
      if (clamped !== prev) setPageJumpInput(String(clamped));
      return clamped;
    });
  }, [pageHeightPx, showHeaderFooter, topMarginCm]);

  const syncCurrentPageFromCaret = useCallback(() => {
    const sheet = paperSheetRef.current;
    if (!sheet || !pageView) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!editorRef.current?.contains(range.startContainer)) return;
    const rect = range.getBoundingClientRect();
    const sheetRect = sheet.getBoundingClientRect();
    if (rect.height === 0 && rect.top === 0) return;
    const relY = (rect.top - sheetRect.top) / Math.max(0.2, zoom / 100);
    const p = Math.max(1, Math.min(pageCount, Math.floor(Math.max(0, relY) / pageHeightPx) + 1));
    setCurrentPage(p);
    setPageJumpInput(String(p));
  }, [pageCount, pageHeightPx, pageView, zoom]);

  const handleStageScroll = useCallback(() => {
    const stage = paperStageRef.current;
    if (!stage || !pageView) return;
    const scaledPageH = pageHeightPx * (zoom / 100);
    const p = Math.max(1, Math.min(pageCount, Math.floor((stage.scrollTop + scaledPageH * 0.35) / Math.max(1, scaledPageH)) + 1));
    setCurrentPage(p);
    setPageJumpInput(String(p));
  }, [pageCount, pageHeightPx, pageView, zoom]);

  const goToPage = useCallback((target: number) => {
    const clamped = Math.max(1, Math.min(pageCount, Math.round(target)));
    setCurrentPage(clamped);
    setPageJumpInput(String(clamped));
    const stage = paperStageRef.current;
    const editor = editorRef.current;
    if (!stage) return;
    const breaks = editor ? Array.from(editor.querySelectorAll<HTMLElement>('.desk-page-break')) : [];
    if (clamped > 1 && breaks[clamped - 2]) {
      breaks[clamped - 2].scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const targetTop = (clamped - 1) * pageHeightPx * (zoom / 100);
    stage.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [pageCount, pageHeightPx, zoom]);

  useEffect(() => {
    recomputePagination();
    const editor = editorRef.current;
    if (!editor || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => recomputePagination());
    obs.observe(editor);
    return () => obs.disconnect();
  }, [recomputePagination, loadedDoc, orientation, pageView]);

  const fitZoom = (mode: 'width' | 'page') => {
    const stage = paperStageRef.current;
    if (!stage) return;
    const availableWidth = Math.max(120, stage.clientWidth - 64);
    const availableHeight = Math.max(120, stage.clientHeight - 64);
    const paperWidth = orientation === 'landscape' ? 1123 : 794;
    const paperHeight = orientation === 'landscape' ? 794 : 1123;
    const scale = mode === 'width'
      ? availableWidth / paperWidth
      : Math.min(availableWidth / paperWidth, availableHeight / paperHeight);
    setZoom(Math.max(50, Math.min(180, Math.round(scale * 100))));
  };

  const toggleFocusMode = () => {
    setFocusMode((active) => !active);
    setFocusToolsVisible(false);
  };

  const applyMarginPreset = (preset: 'narrow' | 'standard' | 'wide') => {
    setPageMargin(preset);
    if (preset === 'narrow') {
      setLeftMarginCm(1.25);
      setRightMarginCm(1.25);
      setTopMarginCm(1.25);
    } else if (preset === 'wide') {
      setLeftMarginCm(3.2);
      setRightMarginCm(3.2);
      setTopMarginCm(2.6);
    } else {
      setLeftMarginCm(2.2);
      setRightMarginCm(2.2);
      setTopMarginCm(2.0);
    }
  };

  useEffect(() => {
    if (!draggingHandle) return;
    const onMove = (e: PointerEvent) => {
      const rect = rulerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const cm = frac * pageWidthCm;
      if (draggingHandle === 'left') {
        const clamped = Math.max(0.8, Math.min(pageWidthCm - rightMarginCm - 6, cm));
        setLeftMarginCm(Math.round(clamped * 10) / 10);
      } else {
        const fromRight = pageWidthCm - cm;
        const clamped = Math.max(0.8, Math.min(pageWidthCm - leftMarginCm - 6, fromRight));
        setRightMarginCm(Math.round(clamped * 10) / 10);
      }
    };
    const onUp = () => setDraggingHandle(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingHandle, leftMarginCm, rightMarginCm, pageWidthCm]);

  const persistDraft = (title = docTitle, kind = docKind) => {
    const el = editorRef.current;
    if (!el) return;
    edited.current = true;
    setDirty(true);
    setRestored(false);
    setSavedAtClearCount(null);
    if (!prefs.autoSaveDraft || draftUnreadable) return;
    try {
      // A single setItem keeps the previous recovery copy intact on quota failure.
      localStorage.setItem(OFFICE_DRAFT_KEY, JSON.stringify({
        title, kind, html: editorHtmlWithoutTemporaryFontStyles(el), updatedAt: Date.now(),
      }));
      setSavedAtClearCount(draftClearCount);
    } catch {
      // Leave the memory-only warning and close guard enabled.
    }
  };

  useEffect(() => {
    if (loadedDoc) return;
    const el = editorRef.current;
    if (!el) return;
    try {
      const draft = readOfficeDraft();
      if (draft) {
        el.innerHTML = draft.html;
        setDocTitle(draft.title);
        setDocKind(draft.kind);
        edited.current = true;
        setDirty(true);
        setRestored(true);
        setSavedAtClearCount(draftClearCount);
        refreshMetrics();
        return;
      }
    } catch {
      // Never silently overwrite a draft that could not be decoded.
      setDraftUnreadable(true);
    }
    el.innerHTML = '<p><br></p>';
    refreshMetrics();
  }, []); // Restoration only runs at the start of an editor session.

  useEffect(() => {
    if (!dirty || protectedByDraft) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty, protectedByDraft]);

  const previousClearCount = useRef(draftClearCount);
  useEffect(() => {
    if (previousClearCount.current === draftClearCount) return;
    previousClearCount.current = draftClearCount;
    setDraftUnreadable(false);
    setRestored(false);
  }, [draftClearCount]);

  // Sync externally opened .docx / .odt into editor
  useEffect(() => {
    if (!loadedDoc || loadedDoc === lastLoadedRef.current) return;
    lastLoadedRef.current = loadedDoc;
    const el = editorRef.current;
    if (!el) return;
    setDocTitle(loadedDoc.title);
    setDocKind(loadedDoc.kind);
    el.innerHTML = loadedDoc.html || '<p><br></p>';
    setDirty(false);
    refreshMetrics();
  }, [loadedDoc, refreshMetrics]);

  // Keyboard shortcuts (Ctrl/Cmd+F, Ctrl/Cmd+H, Ctrl/Cmd+S, Esc exits Focus Mode)
  useEffect(() => {
    if (!active || !shortcutsEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showExportMenu) {
        setShowExportMenu(false);
        exportTriggerRef.current?.focus();
        return;
      }
      if (e.key === 'Escape' && focusMode) {
        setFocusMode(false);
        setFocusToolsVisible(false);
        return;
      }
      if (e.altKey && (e.key === 'PageDown' || e.key === 'PageUp')) {
        e.preventDefault();
        goToPage(currentPage + (e.key === 'PageDown' ? 1 : -1));
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key === 'Enter' && editorRef.current?.contains(document.activeElement)) {
        e.preventDefault();
        insertPageBreak();
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'f' || key === 'h') {
        e.preventDefault();
        setShowFindReplace(true);
      } else if (key === 's') {
        e.preventDefault();
        handleSaveFormat(
          docKind === 'ODT' || docKind === 'RTF' || docKind === 'MD' || docKind === 'DOCX'
            ? docKind
            : prefs.defaultExportFormat
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (!active || !shortcutsEnabled || !showExportMenu) return;
    exportMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!exportMenuRef.current?.contains(event.target as Node)) setShowExportMenu(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowExportMenu(false);
        exportTriggerRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active, shortcutsEnabled, showExportMenu]);

  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    refreshMetrics();
    persistDraft();
  };

  const captureFontSelection = () => {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (range && editorRef.current?.contains(range.commonAncestorContainer)) {
      fontSelectionRef.current = range.cloneRange();
    }
  };

  const applyFontSize = (requestedSize: number) => {
    const size = Math.max(1, Math.min(1000, Math.round(requestedSize)));
    if (!Number.isFinite(size)) return;
    setFontSizePt(size);
    setCustomFontSize('');
    const editor = editorRef.current;
    const range = fontSelectionRef.current;
    if (!editor || !range || !editor.contains(range.commonAncestorContainer)) {
      SapiraNoticeBus.show(tr(lang, {
        ro: 'Selectează textul sau plasează cursorul într-un paragraf pentru a aplica dimensiunea.',
        en: 'Select text or place the caret in a paragraph to apply the size.',
        it: 'Seleziona il testo o posiziona il cursore in un paragrafo per applicare la dimensione.',
      }), 'info');
      return;
    }

    editor.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    if (range.collapsed) {
      let node: Node | null = range.startContainer;
      let block: HTMLElement | null = node.nodeType === Node.ELEMENT_NODE ? node as HTMLElement : node.parentElement;
      while (block && block !== editor && !/^(P|DIV|LI|TD|TH|H1|H2|H3|H4|BLOCKQUOTE)$/.test(block.tagName)) block = block.parentElement;
      if (block && block !== editor) block.style.fontSize = `${size}pt`;
      else {
        SapiraNoticeBus.show(tr(lang, {
          ro: 'Selectează textul pentru a-i schimba dimensiunea.',
          en: 'Select text to change its size.',
          it: 'Seleziona il testo per cambiarne la dimensione.',
        }), 'info');
        return;
      }
    } else {
      // Use the browser editing command so the change participates in undo/redo,
      // then replace its legacy HTML size marker with the requested exact point size.
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand('fontSize', false, '7');
      editor.querySelectorAll<HTMLElement>('font[size="7"]').forEach((font) => {
        const span = document.createElement('span');
        span.style.fontSize = `${size}pt`;
        while (font.firstChild) span.appendChild(font.firstChild);
        font.replaceWith(span);
      });
      const current = window.getSelection();
      if (current?.rangeCount) fontSelectionRef.current = current.getRangeAt(0).cloneRange();
    }
    refreshMetrics();
    persistDraft();
  };

  const applyBlockTag = (tag: string) => {
    setBlockTag(tag);
    exec('formatBlock', tag);
  };

  const insertHtmlAtCursor = (html: string) => {
    editorRef.current?.focus();
    document.execCommand('insertHTML', false, html);
    refreshMetrics();
    persistDraft();
  };

  const insertTable = () => {
    insertHtmlAtCursor(
      `<table><tbody><tr><th>${tr(lang, { ro: 'Coloană 1', en: 'Column 1', it: 'Colonna 1' })}</th><th>${tr(lang, {
        ro: 'Coloană 2',
        en: 'Column 2',
        it: 'Colonna 2',
      })}</th><th>${tr(lang, { ro: 'Coloană 3', en: 'Column 3', it: 'Colonna 3' })}</th></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>`
    );
  };

  const modifyActiveTable = (action: 'addRow' | 'addCol') => {
    const sel = window.getSelection();
    let node: Node | null = sel?.anchorNode ?? null;
    let table: HTMLTableElement | null = null;
    while (node && node !== editorRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName === 'TABLE') {
        table = node as HTMLTableElement;
        break;
      }
      node = node.parentNode;
    }
    if (!table) {
      SapiraNoticeBus.show(
        tr(lang, {
          ro: 'Plasează cursorul într-un tabel pentru a adăuga rânduri sau coloane.',
          en: 'Place the cursor inside a table to add rows or columns.',
          it: 'Posiziona il cursore in una tabella per aggiungere righe o colonne.',
        }),
        'info'
      );
      return;
    }
    if (action === 'addRow') {
      const colCount = Math.max(1, table.rows[0]?.cells.length || 3);
      const row = table.insertRow(-1);
      for (let i = 0; i < colCount; i++) {
        const cell = row.insertCell(-1);
        cell.innerHTML = '&nbsp;';
      }
    } else {
      for (const row of Array.from(table.rows)) {
        const cell = row.rowIndex === 0 && row.cells[0]?.tagName === 'TH' ? document.createElement('th') : row.insertCell(-1);
        if (cell.tagName === 'TH') row.appendChild(cell);
        cell.innerHTML = '&nbsp;';
      }
    }
    persistDraft();
  };

  const insertPageBreak = () => {
    const label = tr(lang, { ro: 'Sfârșit de pagină', en: 'Page Break', it: 'Interruzione di pagina' });
    insertHtmlAtCursor(`<div class="desk-page-break" contenteditable="false"><span>— ${label} —</span></div><p><br></p>`);
    window.requestAnimationFrame(() => {
      recomputePagination();
      syncCurrentPageFromCaret();
    });
  };

  const insertCurrentDate = () => {
    const today = new Date().toLocaleDateString(lang === 'ro' ? 'ro-RO' : lang === 'it' ? 'it-IT' : 'en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    insertHtmlAtCursor(today);
  };

  const handleFindNext = () => {
    if (!findText.trim()) return;
    // window.find is supported in Chromium/Electron
    const win = window as unknown as { find?: (s: string, cs?: boolean, back?: boolean, wrap?: boolean) => boolean };
    const found = win.find?.(findText, false, false, true);
    if (!found) {
      SapiraNoticeBus.show(
        tr(lang, { ro: 'Nu a fost găsit niciun rezultat.', en: 'No matches found.', it: 'Nessun risultato trovato.' }),
        'info'
      );
    }
  };

  const handleReplaceAll = () => {
    const el = editorRef.current;
    if (!el || !findText) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'gi');
    let count = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      nodes.push(current as Text);
      current = walker.nextNode();
    }
    for (const node of nodes) {
      const val = node.nodeValue || '';
      if (re.test(val)) {
        re.lastIndex = 0;
        node.nodeValue = val.replace(re, () => {
          count += 1;
          return replaceText;
        });
      }
    }
    if (count > 0) {
      refreshMetrics();
      persistDraft();
      SapiraNoticeBus.show(
        tr(lang, {
          ro: `Înlocuite ${count} apariții.`,
          en: `Replaced ${count} occurrences.`,
          it: `Sostituite ${count} occorrenze.`,
        }),
        'success'
      );
    } else {
      SapiraNoticeBus.show(
        tr(lang, { ro: 'Nu a fost găsit niciun rezultat.', en: 'No matches found.', it: 'Nessun risultato trovato.' }),
        'info'
      );
    }
  };

  const jumpToHeading = (index: number) => {
    const el = editorRef.current;
    if (!el) return;
    const headings = Array.from(el.querySelectorAll('h1, h2, h3'));
    headings[index]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const applyTemplate = (tpl: { title: string; html: string }) => {
    const el = editorRef.current;
    if (!el) return;
    if ((edited.current || draftUnreadable) && !confirmOfficeReplacement(lang)) return;
    setDocTitle(tpl.title);
    el.innerHTML = tpl.html;
    setShowTemplates(false);
    refreshMetrics();
    persistDraft(tpl.title);
  };

  const handleInsertImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        insertHtmlAtCursor(`<p><img src="${reader.result}" alt="${file.name.replace(/"/g, '')}" style="max-width:100%;height:auto;border-radius:6px;" /></p>`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleInsertLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) return;
    exec('createLink', trimmed);
    setShowLinkBar(false);
    setLinkUrl('https://');
  };

  const handleCycleCase = () => {
    const sel = window.getSelection();
    const selected = sel?.toString() || '';
    if (!selected.trim()) {
      SapiraNoticeBus.show(
        tr(lang, {
          ro: 'Selectează un text pentru a schimba literele (MAJUSCULE / minuscule / Titlu).',
          en: 'Select text first to cycle case (UPPER / lower / Title).',
          it: 'Seleziona il testo per cambiare maiuscole/minuscole.',
        }),
        'info'
      );
      return;
    }
    let next = selected.toUpperCase();
    if (selected === selected.toUpperCase()) {
      next = selected.toLowerCase();
    } else if (selected === selected.toLowerCase()) {
      next = selected.replace(/\b(\p{L})(\p{L}*)/gu, (_, a: string, b: string) => a.toUpperCase() + b.toLowerCase());
    }
    exec('insertText', next);
  };

  const handleToggleFormatPainter = () => {
    if (copiedFormat) {
      setCopiedFormat(null);
      return;
    }
    const fmt: CopiedFormat = {
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strike: document.queryCommandState('strikeThrough'),
      color: String(document.queryCommandValue('foreColor') || ''),
    };
    setCopiedFormat(fmt);
    SapiraNoticeBus.show(
      tr(lang, {
        ro: 'Stil copiat. Selectează textul țintă pentru a-l aplica.',
        en: 'Formatting copied. Select target text to apply it.',
        it: 'Stile copiato. Seleziona il testo di destinazione per applicarlo.',
      }),
      'info'
    );
  };

  const applyCopiedFormatIfArmed = () => {
    if (!copiedFormat) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    if (copiedFormat.bold !== document.queryCommandState('bold')) document.execCommand('bold');
    if (copiedFormat.italic !== document.queryCommandState('italic')) document.execCommand('italic');
    if (copiedFormat.underline !== document.queryCommandState('underline')) document.execCommand('underline');
    if (copiedFormat.strike !== document.queryCommandState('strikeThrough')) document.execCommand('strikeThrough');
    if (copiedFormat.color) document.execCommand('foreColor', false, copiedFormat.color);
    setCopiedFormat(null);
    persistDraft();
  };

  const handleInsertToc = () => {
    const el = editorRef.current;
    if (!el) return;
    const headings = Array.from(el.querySelectorAll('h1, h2, h3')).filter((h) => !h.closest('.desk-toc-box'));
    if (headings.length === 0) {
      SapiraNoticeBus.show(
        tr(lang, {
          ro: 'Adaugă cel puțin un Titlu 1, 2 sau 3 pentru a genera cuprinsul automat.',
          en: 'Add at least one Heading 1, 2, or 3 to generate a Table of Contents.',
          it: 'Aggiungi almeno un Titolo 1, 2 o 3 per generare il sommario.',
        }),
        'info'
      );
      return;
    }
    el.querySelector('.desk-toc-box')?.remove();
    const items = headings
      .map((h) => {
        const lvl = Number(h.tagName[1]) || 1;
        const pad = (lvl - 1) * 14;
        const txt = (h.textContent || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `<li style="margin-left:${pad}px">${txt}</li>`;
      })
      .join('');
    const tocHtml = `<div class="desk-toc-box"><strong>${tr(lang, {
      ro: 'Cuprins',
      en: 'Table of Contents',
      it: 'Sommario',
    })}</strong><ul>${items}</ul></div>`;
    el.insertAdjacentHTML('afterbegin', tocHtml);
    refreshMetrics();
    persistDraft();
    SapiraNoticeBus.show(
      tr(lang, { ro: 'Cuprins automat inserat.', en: 'Table of Contents inserted.', it: 'Sommario inserito.' }),
      'success'
    );
  };

  const handleInsertFootnote = () => {
    const el = editorRef.current;
    if (!el) return;
    const nextNum = footnoteCount + 1;
    setFootnoteCount(nextNum);
    insertHtmlAtCursor(`<sup class="desk-footnote-ref">[${nextNum}]</sup>`);
    const noteText = tr(lang, {
      ro: `Notă de subsol ${nextNum} — adaugă explicația aici.`,
      en: `Footnote ${nextNum} — add note text here.`,
      it: `Nota a piè di pagina ${nextNum} — aggiungi il testo qui.`,
    });
    el.insertAdjacentHTML('beforeend', `<p style="font-size:0.86em;opacity:0.82"><strong>[${nextNum}]</strong> ${noteText}</p>`);
    refreshMetrics();
    persistDraft();
  };

  const handleAddComment = () => {
    const note = commentDraft.trim();
    if (!note) return;
    const selText = (window.getSelection()?.toString() || '').trim().slice(0, 90);
    setComments((prev) => [
      {
        id: `c-${Date.now()}`,
        quote: selText || tr(lang, { ro: 'Notă generală document', en: 'General document note', it: 'Nota generale' }),
        note,
        createdAt: new Date().toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }),
      },
      ...prev,
    ]);
    setCommentDraft('');
  };

  const applyDocumentPreset = (preset: 'editorial' | 'business' | 'academic' | 'technical') => {
    if (preset === 'editorial') {
      setFontFamily("'Instrument Serif', Georgia, serif");
      setFontSizePt(14);
      setDocumentBaseFontSizePt(14);
      setLineSpacing('1.5');
      setPageMargin('wide');
    } else if (preset === 'business') {
      setFontFamily("'Plus Jakarta Sans', system-ui, sans-serif");
      setFontSizePt(11);
      setDocumentBaseFontSizePt(11);
      setLineSpacing('1.5');
      setPageMargin('standard');
    } else if (preset === 'academic') {
      setFontFamily("'Times New Roman', Times, serif");
      setFontSizePt(12);
      setDocumentBaseFontSizePt(12);
      setLineSpacing('2.0');
      setPageMargin('standard');
    } else {
      setFontFamily("'JetBrains Mono', ui-monospace, monospace");
      setFontSizePt(10);
      setDocumentBaseFontSizePt(10);
      setLineSpacing('1.5');
      setPageMargin('narrow');
    }
    SapiraNoticeBus.show(
      tr(lang, { ro: 'Stil tipografic aplicat.', en: 'Typography style applied.', it: 'Stile tipografico applicato.' }),
      'success'
    );
  };

  const handleSaveFormat = (format: 'DOCX' | 'ODT' | 'RTF' | 'MD') => {
    const el = editorRef.current;
    if (!el) return;
    const html = editorHtmlWithoutTemporaryFontStyles(el);
    const slug = safeFileSlug(docTitle);
    const filename = `${slug}.${format.toLowerCase()}`;
    const blob =
      format === 'DOCX'
        ? exportHtmlToDocxBlob(html, { title: docTitle })
        : format === 'ODT'
          ? exportHtmlToOdtBlob(html, { title: docTitle })
          : format === 'RTF'
            ? exportHtmlToRtfBlob(html)
            : exportHtmlToMarkdownBlob(html);
    downloadOfficeBlob(blob, filename);
    // Browser downloads do not report cancellation. Keep protecting the live edits.
    setDocKind(format);
    if (edited.current) persistDraft(docTitle, format);
    onExportedDocument?.(filename, format);
    SapiraNoticeBus.show(
      tr(lang, {
        ro: `Export inițiat pentru ${filename}.`,
        en: `Started exporting ${filename}.`,
        it: `Esportazione avviata per ${filename}.`,
      }),
      'success'
    );
  };

  const handleExportPdf = async () => {
    const el = editorRef.current;
    if (!el) return;
    const text = (el.innerText || '').trim();
    if (!text) return;
    const slug = safeFileSlug(docTitle);
    const filename = `${slug}.pdf`;
    const blob = await textToPdfBlob(docTitle, text);
    downloadPdfBlob(blob, filename);
    onExportedDocument?.(filename, 'PDF');
    SapiraNoticeBus.show(
      tr(lang, { ro: `Exportat în ${filename}.`, en: `Exported to ${filename}.`, it: `Esportato in ${filename}.` }),
      'success'
    );
  };

  const handlePrint = () => {
    const el = editorRef.current;
    if (!el) return;
    printEditorHtml(editorHtmlWithoutTemporaryFontStyles(el), docTitle, {
      headerText: showHeaderFooter ? headerText : '',
      footerText: showHeaderFooter ? footerText : '',
      orientation,
      columns,
      watermark,
      fontFamily,
    });
  };

  return (
      <section style={active ? undefined : { display: 'none' }} className={`desk-editor-shell ${focusMode ? 'is-focus-mode' : ''} ${focusMode && focusToolsVisible ? 'has-focus-tools' : ''}`}>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleInsertImageFile(f);
        }}
      />
      <input ref={fontInputRef} type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" multiple hidden onChange={(event) => { const selected = event.target.files?.[0] || null; event.target.value = ''; void handleOfficeFontImport(selected); }} />
      {/* ── Top Document Action Bar ── */}
      <div className="desk-editor-topbar">
        <div className="desk-editor-title-wrap">
          <span className="sp-lib-quality-tag">{docKind}</span>
          <input
            type="text"
            className="desk-editor-title-input"
            value={docTitle}
            onChange={(e) => {
              setDocTitle(e.target.value);
              persistDraft(e.target.value);
            }}
            aria-label={tr(lang, { ro: 'Titlu document', en: 'Document title', it: 'Titolo documento' })}
          />
          {dirty && (
            <span
              className="desk-editor-dirty-dot"
              role="status"
              aria-label={tr(lang, { ro: 'Modificări nesalvate', en: 'Unsaved changes', it: 'Modifiche non salvate' })}
              title={tr(lang, { ro: 'Modificări nesalvate', en: 'Unsaved changes', it: 'Modifiche non salvate' })}
            />
          )}
        </div>

        <div className="desk-editor-file-actions">
          <div className="desk-editor-menu-wrap desk-action-new">
            <button type="button" className="sp-btn is-sm" onClick={() => setShowTemplates((v) => !v)}>
              <FilePlus2 size={13} />
              <span>{tr(lang, { ro: 'Nou / Șablon', en: 'New / Template', it: 'Nuovo / Modello' })}</span>
            </button>
            {showTemplates && (
              <div className="desk-editor-dropdown">
                {templates.map((tpl) => (
                  <button key={tpl.id} type="button" className="desk-editor-dropdown-item" onClick={() => applyTemplate(tpl)}>
                    {tpl.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" className="sp-btn is-sm" disabled={loading} onClick={onRequestOpenFile}>
            <FileText size={13} />
            <span>{tr(lang, { ro: 'Deschide', en: 'Open', it: 'Apri' })}</span>
          </button>

          <div className="desk-editor-menu-wrap" ref={exportMenuRef}>
            <button
              ref={exportTriggerRef}
              type="button"
              className={`sp-btn is-sm is-primary ${showExportMenu ? 'is-selected' : ''}`}
              aria-haspopup="menu"
              aria-expanded={showExportMenu}
              onClick={() => setShowExportMenu((visible) => !visible)}
            >
              <Download size={13} />
              <span>{tr(lang, { ro: 'Exportă', en: 'Export', it: 'Esporta' })}</span>
            </button>
            {showExportMenu && (
              <div
                className="desk-editor-dropdown desk-editor-export-dropdown"
                role="menu"
                aria-label={tr(lang, { ro: 'Formate de export', en: 'Export formats', it: 'Formati di esportazione' })}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                  event.preventDefault();
                  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
                  const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
                  const step = event.key === 'ArrowDown' ? 1 : -1;
                  items[(currentIndex + step + items.length) % items.length]?.focus();
                }}
              >
                {(['DOCX', 'ODT', 'RTF', 'MD'] as const).map((format) => (
                  <button
                    key={format}
                    type="button"
                    role="menuitem"
                    className="desk-editor-dropdown-item"
                    onClick={() => { handleSaveFormat(format); setShowExportMenu(false); exportTriggerRef.current?.focus(); }}
                  >
                    {format === 'RTF' ? 'RTF · Rich Text' : format === 'MD' ? 'Markdown · MD' : format}
                  </button>
                ))}
                <button
                  type="button"
                  role="menuitem"
                  className="desk-editor-dropdown-item"
                  onClick={() => { void handleExportPdf(); setShowExportMenu(false); exportTriggerRef.current?.focus(); }}
                >
                  PDF
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="sp-btn is-sm"
            onClick={handlePrint}
            aria-label={tr(lang, { ro: 'Tipărește documentul', en: 'Print document', it: 'Stampa documento' })}
            title={tr(lang, { ro: 'Tipărește / Salvează PDF cu stiluri', en: 'Print / Styled PDF', it: 'Stampa / PDF formattato' })}
          >
            <Printer size={13} />
          </button>

          {focusMode && (
            <button
              type="button"
              className={`sp-btn is-sm ${focusToolsVisible ? 'is-selected' : ''}`}
              aria-pressed={focusToolsVisible}
              onClick={() => setFocusToolsVisible((visible) => !visible)}
              title={tr(lang, { ro: 'Afișează temporar instrumentele', en: 'Temporarily show tools', it: 'Mostra temporaneamente gli strumenti' })}
            >
              <Ruler size={13} />
              <span>{tr(lang, { ro: 'Instrumente', en: 'Tools', it: 'Strumenti' })}</span>
            </button>
          )}

          <button
            type="button"
            className={`sp-btn is-sm ${focusMode ? 'is-selected' : ''}`}
            onClick={toggleFocusMode}
            aria-label={tr(lang, { ro: focusMode ? 'Ieși din Focus Mode' : 'Activează Focus Mode', en: focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode', it: focusMode ? 'Esci da Focus Mode' : 'Attiva Focus Mode' })}
            title={tr(lang, { ro: 'Mod Concentrare (Esc pentru ieșire)', en: 'Focus Mode (Esc to exit)', it: 'Modalità Focus (Esc per uscire)' })}
          >
            {focusMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>
      </div>

      {missingOfficeFonts.length > 0 && (
        <section className="desk-missing-fonts" aria-label={tr(lang, { ro: 'Fonturi lipsă în document', en: 'Missing document fonts', it: 'Font mancanti nel documento' })}>
          <div className="desk-missing-fonts-head">
            <div><strong>{tr(lang, { ro: 'Fonturi indisponibile', en: 'Fonts unavailable', it: 'Font non disponibili' })}</strong><span>{tr(lang, { ro: 'Se aplică temporar fontul fallback al sistemului până alegi o opțiune.', en: 'The browser fallback is used until you choose an option.', it: 'Il browser usa un fallback finché non scegli un’opzione.' })}</span></div>
            <button type="button" className="sp-btn is-sm" onClick={onOpenFontStudio}>{tr(lang, { ro: 'Deschide Font Studio', en: 'Open Font Studio', it: 'Apri Font Studio' })}</button>
          </div>
          <div className="desk-missing-font-list">
            {missingOfficeFonts.map((family) => {
              const suggestion = suggestFontFamily(family);
              const options = editorFontOptions.filter((option) => availableFonts.some((font) => font.family === option.family) || FONT_FAMILIES.some((font) => font.bundled && font.family === option.family) || isFontAvailable(option.family));
              return <div key={family} className="desk-missing-font-row"><span><strong>{family}</strong>{suggestion && <small>{tr(lang, { ro: 'Sugestie', en: 'Suggested', it: 'Suggerito' })}: {suggestion}. {tr(lang, { ro: 'Similitudinea nu garantează metrici identice.', en: 'Similarity does not guarantee identical metrics.', it: 'La somiglianza non garantisce metriche identiche.' })}</small>}</span>
                <select aria-label={`${tr(lang, { ro: 'Înlocuire de previzualizare pentru', en: 'Preview replacement for', it: 'Sostituzione anteprima per' })} ${family}`} value={officeFontSubstitutions[family] || ''} onChange={(event) => setOfficeFontSubstitutions((current) => ({ ...current, [family]: event.target.value }))}>
                  <option value="">{tr(lang, { ro: 'Doar fallback', en: 'Use fallback', it: 'Usa fallback' })}</option>
                  {options.map((option) => <option key={option.family} value={option.family}>{option.family}{option.family === suggestion ? ` · ${tr(lang, { ro: 'sugestie', en: 'suggested', it: 'suggerito' })}` : ''}</option>)}
                </select>
                <button type="button" className="sp-btn is-sm" onClick={() => { setFontImportTarget(family); fontInputRef.current?.click(); }}>{tr(lang, { ro: 'Importă originalul', en: 'Import original', it: 'Importa originale' })}</button>
              </div>;
            })}
          </div>
          {fontImportStatus && <div className="desk-font-status" role="status">{fontImportStatus}</div>}
        </section>
      )}

      {/* ── Word & LibreOffice Formatting Ribbon ── */}
      <div className="desk-editor-ribbon" role="toolbar" aria-label={tr(lang, { ro: 'Formatarea documentului', en: 'Document formatting', it: 'Formattazione documento' })}>
        <div className="desk-ribbon-group">
          <button type="button" className="desk-tb-btn" onClick={() => exec('undo')} aria-label={tr(lang, { ro: 'Anulează', en: 'Undo', it: 'Annulla' })} title={tr(lang, { ro: 'Anulează (Ctrl+Z)', en: 'Undo (Ctrl+Z)', it: 'Annulla (Ctrl+Z)' })}><Undo2 size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('redo')} aria-label={tr(lang, { ro: 'Refă', en: 'Redo', it: 'Ripeti' })} title={tr(lang, { ro: 'Refă (Ctrl+Shift+Z)', en: 'Redo (Ctrl+Shift+Z)', it: 'Ripeti (Ctrl+Shift+Z)' })}><Redo2 size={14} /></button>
        </div>

        <div className="desk-ribbon-group">
          <DeskSelect
            className="desk-tb-select"
            value={blockTag}
            onChange={applyBlockTag}
            ariaLabel={tr(lang, { ro: 'Stil paragraf', en: 'Paragraph style', it: 'Stile paragrafo' })}
            options={[
              { value: 'p', label: tr(lang, { ro: 'Normal', en: 'Normal', it: 'Normale' }) },
              { value: 'h1', label: tr(lang, { ro: 'Titlu 1', en: 'Heading 1', it: 'Titolo 1' }) },
              { value: 'h2', label: tr(lang, { ro: 'Titlu 2', en: 'Heading 2', it: 'Titolo 2' }) },
              { value: 'h3', label: tr(lang, { ro: 'Titlu 3', en: 'Heading 3', it: 'Titolo 3' }) },
              { value: 'blockquote', label: tr(lang, { ro: 'Citat', en: 'Quote', it: 'Citazione' }) },
            ]}
          />

          <DeskSelect
            className="desk-tb-select desk-tb-font-select"
            value={fontFamily}
            onChange={chooseFontFamily}
            ariaLabel={tr(lang, { ro: 'Familie font', en: 'Font family', it: 'Famiglia font' })}
            options={editorFontOptions.map(({ value, label, style }) => ({ value, label, style }))}
            searchable
            searchPlaceholder={tr(lang, { ro: 'Caută fonturi…', en: 'Search fonts…', it: 'Cerca font…' })}
          />
          {onOpenFontStudio && <button type="button" className="desk-tb-btn desk-font-studio-shortcut" onClick={() => { const selection = window.getSelection(); fontSelectionRef.current = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null; onOpenFontStudio(); }} aria-label={tr(lang, { ro: 'Deschide Font Studio', en: 'Open Font Studio', it: 'Apri Font Studio' })} title={tr(lang, { ro: 'Font Studio', en: 'Font Studio', it: 'Font Studio' })}><Type size={14} /></button>}

          <DeskSelect
            className="desk-tb-select is-narrow"
            value={String(fontSizePt)}
            onChange={(value) => applyFontSize(Number(value))}
            ariaLabel={tr(lang, { ro: 'Dimensiune font', en: 'Font size', it: 'Dimensione font' })}
            options={[...new Set([...FONT_SIZE_OPTIONS, fontSizePt])].sort((a, b) => a - b).map((size) => ({ value: String(size), label: `${size} pt` }))}
          />
          <input
            className="desk-tb-size-custom"
            type="number"
            min={1}
            max={1000}
            step={1}
            value={customFontSize}
            placeholder="pt"
            aria-label={tr(lang, { ro: 'Dimensiune personalizată în puncte', en: 'Custom font size in points', it: 'Dimensione personalizzata in punti' })}
            title={tr(lang, { ro: 'Dimensiune personalizată · Enter pentru aplicare', en: 'Custom size · press Enter to apply', it: 'Dimensione personalizzata · premi Invio per applicare' })}
            onChange={(event) => setCustomFontSize(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); const size = Number(customFontSize); if (customFontSize.trim() && Number.isFinite(size) && size > 0) applyFontSize(size); } }}
          />
        </div>

        <div className="desk-ribbon-group">
          <button type="button" className="desk-tb-btn" onClick={() => exec('bold')} title="Bold (Ctrl+B)"><Bold size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('italic')} title="Italic (Ctrl+I)"><Italic size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('underline')} title="Underline (Ctrl+U)"><Underline size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('strikeThrough')} title="Strikethrough"><Strikethrough size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('superscript')} title={tr(lang, { ro: 'Exponent (x²)', en: 'Superscript (x²)', it: 'Apice (x²)' })}><Superscript size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('subscript')} title={tr(lang, { ro: 'Indice (x₂)', en: 'Subscript (x₂)', it: 'Pedice (x₂)' })}><Subscript size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={handleCycleCase} title={tr(lang, { ro: 'Schimbă litere (AA / aa / Aa)', en: 'Cycle case (UPPER / lower / Title)', it: 'Cambia maiuscole/minuscole' })}><CaseSensitive size={14} /></button>
          <button type="button" className={`desk-tb-btn ${copiedFormat ? 'is-active' : ''}`} onClick={handleToggleFormatPainter} title={tr(lang, { ro: 'Pensulă de formatare', en: 'Format Painter', it: 'Copia formato' })}><Paintbrush size={14} /></button>

          <label className="desk-tb-color" title={tr(lang, { ro: 'Culoare text', en: 'Text color', it: 'Colore testo' })}>
            <span>A</span>
            <input type="color" defaultValue="#1a1a1a" onChange={(e) => exec('foreColor', e.target.value)} />
          </label>

          <button
            type="button"
            className="desk-tb-btn"
            onClick={() => exec('hiliteColor', '#fff3a1')}
            title={tr(lang, { ro: 'Evidențiază', en: 'Highlight', it: 'Evidenzia' })}
          >
            <Highlighter size={14} />
          </button>
          <button
            type="button"
            className="desk-tb-btn"
            onClick={() => exec('removeFormat')}
            title={tr(lang, { ro: 'Curăță formatarea', en: 'Clear formatting', it: 'Rimuovi formattazione' })}
          >
            <Eraser size={14} />
          </button>
        </div>

        <div className="desk-ribbon-group">
          <button type="button" className="desk-tb-btn" onClick={() => exec('justifyLeft')} title={tr(lang, { ro: 'Aliniere stânga', en: 'Align left', it: 'Allinea a sinistra' })}><AlignLeft size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('justifyCenter')} title={tr(lang, { ro: 'Centrat', en: 'Center', it: 'Centra' })}><AlignCenter size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('justifyRight')} title={tr(lang, { ro: 'Aliniere dreapta', en: 'Align right', it: 'Allinea a destra' })}><AlignRight size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('justifyFull')} title={tr(lang, { ro: 'Stânga-Dreapta', en: 'Justify', it: 'Giustifica' })}><AlignJustify size={14} /></button>

          <DeskSelect
            className="desk-tb-select is-narrow"
            value={lineSpacing}
            onChange={(value) => setLineSpacing(value as '1.15' | '1.5' | '2.0')}
            ariaLabel={tr(lang, { ro: 'Spațiere linii', en: 'Line spacing', it: 'Interlinea' })}
            title={tr(lang, { ro: 'Spațiere linii', en: 'Line spacing', it: 'Interlinea' })}
            options={[
              { value: '1.15', label: '1.15×' },
              { value: '1.5', label: '1.5×' },
              { value: '2.0', label: '2.0×' },
            ]}
          />
        </div>

        <div className="desk-ribbon-group">
          <button type="button" className="desk-tb-btn" onClick={() => exec('insertUnorderedList')} title={tr(lang, { ro: 'Listă cu marcatori', en: 'Bulleted list', it: 'Elenco puntato' })}><List size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('insertOrderedList')} title={tr(lang, { ro: 'Listă numerotată', en: 'Numbered list', it: 'Elenco numerato' })}><ListOrdered size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('outdent')} title={tr(lang, { ro: 'Micșorează indentarea', en: 'Decrease indent', it: 'Riduci rientro' })}><IndentDecrease size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('indent')} title={tr(lang, { ro: 'Mărește indentarea', en: 'Increase indent', it: 'Aumenta rientro' })}><IndentIncrease size={14} /></button>
        </div>

        <div className="desk-ribbon-group">
          <button type="button" className="desk-tb-btn" onClick={insertTable} title={tr(lang, { ro: 'Inserează tabel 3×3', en: 'Insert 3×3 table', it: 'Inserisci tabella 3×3' })}><Table2 size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => modifyActiveTable('addRow')} title={tr(lang, { ro: '+ Rând în tabel', en: '+ Table row', it: '+ Riga tabella' })}><Rows3 size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => modifyActiveTable('addCol')} title={tr(lang, { ro: '+ Coloană în tabel', en: '+ Table column', it: '+ Colonna tabella' })}><Columns3 size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => imageInputRef.current?.click()} title={tr(lang, { ro: 'Inserează imagine', en: 'Insert image', it: 'Inserisci immagine' })}><ImageIcon size={14} /></button>
          <button type="button" className={`desk-tb-btn ${showLinkBar ? 'is-active' : ''}`} onClick={() => setShowLinkBar((v) => !v)} title={tr(lang, { ro: 'Inserează link', en: 'Insert link', it: 'Inserisci link' })}><Link2 size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={() => exec('insertHorizontalRule')} title={tr(lang, { ro: 'Linie orizontală', en: 'Horizontal line', it: 'Linea orizzontale' })}><Minus size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={insertPageBreak} title={tr(lang, { ro: 'Sfârșit de pagină', en: 'Page break', it: 'Interruzione di pagina' })}><SeparatorHorizontal size={14} /></button>
          <button type="button" className="desk-tb-btn" onClick={insertCurrentDate} title={tr(lang, { ro: 'Inserează data', en: 'Insert date', it: 'Inserisci data' })}><Calendar size={14} /></button>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className={`desk-tb-btn ${showSymbols ? 'is-active' : ''}`}
              onClick={() => setShowSymbols((v) => !v)}
              title={tr(lang, { ro: 'Caractere speciale', en: 'Special characters', it: 'Caratteri speciali' })}
            >
              Ω
            </button>
            {showSymbols && (
              <div className="desk-symbols-popover">
                {SPECIAL_CHARS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    className="desk-symbol-cell"
                    onClick={() => {
                      insertHtmlAtCursor(ch);
                      setShowSymbols(false);
                    }}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="desk-ribbon-group">
          <button
            type="button"
            className={`desk-tb-btn ${showFindReplace ? 'is-active' : ''}`}
            onClick={() => setShowFindReplace((v) => !v)}
            title={tr(lang, { ro: 'Căutare și înlocuire (Ctrl+F)', en: 'Find & Replace (Ctrl+F)', it: 'Trova e sostituisci (Ctrl+F)' })}
          >
            <Search size={14} />
          </button>
          <button
            type="button"
            className={`desk-tb-btn ${showOutline ? 'is-active' : ''}`}
            onClick={() => setShowOutline((v) => !v)}
            title={tr(lang, { ro: 'Navigator cuprins', en: 'Document outline', it: 'Struttura documento' })}
          >
            <ListTree size={14} />
          </button>
          <button
            type="button"
            className={`desk-tb-btn ${pageView ? 'is-active' : ''}`}
            onClick={() => setPageView((v) => !v)}
            title={tr(lang, { ro: 'Vedere pagină A4 / Fluid', en: 'A4 Page / Fluid View', it: 'Vista Pagina A4 / Fluida' })}
          >
            A4
          </button>
          <button
            type="button"
            className={`desk-tb-btn ${showRulers ? 'is-active' : ''}`}
            onClick={() => setShowRulers((v) => !v)}
            title={tr(lang, { ro: 'Rigle pagină (cm / in)', en: 'Page Rulers (cm / in)', it: 'Righelli pagina (cm / in)' })}
          >
            <Ruler size={14} />
          </button>
          <button
            type="button"
            className={`desk-tb-btn ${showHeaderFooter ? 'is-active' : ''}`}
            onClick={() => setShowHeaderFooter((v) => !v)}
            title={tr(lang, { ro: 'Antet & Subsol pagină', en: 'Header & Footer', it: 'Intestazione e piè di pagina' })}
          >
            <PanelTop size={14} />
          </button>
          <DeskSelect
            className="desk-tb-select is-narrow"
            value={pageMargin}
            onChange={(value) => applyMarginPreset(value as 'narrow' | 'standard' | 'wide')}
            ariaLabel={tr(lang, { ro: 'Margini pagină', en: 'Page margins', it: 'Margini pagina' })}
            title={tr(lang, { ro: 'Margini pagină', en: 'Page margins', it: 'Margini pagina' })}
            options={[
              { value: 'narrow', label: tr(lang, { ro: 'Îngust', en: 'Narrow', it: 'Stretto' }) },
              { value: 'standard', label: 'Standard' },
              { value: 'wide', label: tr(lang, { ro: 'Larg', en: 'Wide', it: 'Ampio' }) },
            ]}
          />
          <DeskSelect
            className="desk-tb-select is-narrow"
            value={paperTheme}
            onChange={(value) => setPaperTheme(value as PaperTheme)}
            ariaLabel={tr(lang, { ro: 'Hârtie', en: 'Paper theme', it: 'Tema carta' })}
            title={tr(lang, { ro: 'Hârtie', en: 'Paper theme', it: 'Tema carta' })}
            options={[
              { value: 'white', label: tr(lang, { ro: 'Alb', en: 'White', it: 'Bianco' }) },
              { value: 'sepia', label: 'Sepia' },
              { value: 'night', label: tr(lang, { ro: 'Noapte', en: 'Night', it: 'Notte' }) },
              { value: 'auto', label: 'Auto' },
            ]}
          />
          <button
            type="button"
            className={`desk-tb-btn ${showInspector ? 'is-active' : ''}`}
            onClick={() => setShowInspector((v) => !v)}
            title={tr(lang, { ro: 'Inspector Sapira (Stiluri, Pagină, Comentarii, Statistici)', en: 'Sapira Inspector (Styles, Page, Comments, Stats)', it: 'Ispettore Sapira (Stili, Pagina, Commenti, Statistiche)' })}
          >
            <PanelRight size={14} />
          </button>
        </div>
      </div>

      {/* ── Insert Link Bar ── */}
      {showLinkBar && (
        <div className="desk-findbar">
          <input
            type="url"
            className="sp-input"
            style={{ maxWidth: 340 }}
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleInsertLink(); }}
            placeholder="https://exemplu.ro"
          />
          <button type="button" className="sp-btn is-sm is-primary" onClick={handleInsertLink}>
            {tr(lang, { ro: 'Aplică link pe selecție', en: 'Apply link to selection', it: 'Applica link alla selezione' })}
          </button>
          <button type="button" className="desk-tb-btn" onClick={() => setShowLinkBar(false)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── Find & Replace Bar ── */}
      {showFindReplace && (
        <div className="desk-findbar">
          <input
            type="search"
            className="sp-input"
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleFindNext(); }}
            placeholder={tr(lang, { ro: 'Caută în document...', en: 'Find in document...', it: 'Trova nel documento...' })}
          />
          <input
            type="text"
            className="sp-input"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder={tr(lang, { ro: 'Înlocuiește cu...', en: 'Replace with...', it: 'Sostituisci con...' })}
          />
          <button type="button" className="sp-btn is-sm" onClick={handleFindNext}>
            {tr(lang, { ro: 'Caută', en: 'Find', it: 'Trova' })}
          </button>
          <button type="button" className="sp-btn is-sm is-primary" onClick={handleReplaceAll}>
            {tr(lang, { ro: 'Înlocuiește tot', en: 'Replace all', it: 'Sostituisci tutto' })}
          </button>
          <button type="button" className="desk-tb-btn" onClick={() => setShowFindReplace(false)}>
            <X size={14} />
          </button>
        </div>
      )}

      {error && <div className="sp-work-error">{error}</div>}
      {draftUnreadable ? (
        <div className="sp-work-error" role="alert">{tr(lang, {
          ro: 'Ciorna nu a putut fi citită. Salvarea automată este suspendată. Exportă documentul înainte de închidere.',
          en: 'Cannot read the draft. Autosave is paused. Export before closing.',
          it: 'Bozza non leggibile. Salvataggio automatico sospeso. Esporta prima di chiudere.',
        })}</div>
      ) : dirty && !protectedByDraft ? (
        <div className="sp-work-error" role="alert">
          {tr(lang, {
            ro: 'Ultimele modificări sunt doar în memorie. Exportă documentul înainte de închidere.',
            en: 'Recent changes are only in memory. Export the document before closing.',
            it: 'Le ultime modifiche sono solo in memoria. Esporta il documento prima di chiudere.',
          })}
          {prefs.autoSaveDraft && <button className="sp-btn is-sm" onClick={() => persistDraft()}>
            {tr(lang, { ro: 'Salvează ciorna', en: 'Save draft', it: 'Salva bozza' })}
          </button>}
        </div>
      ) : restored && <div role="status">{tr(lang, {
        ro: 'Ciornă locală recuperată', en: 'Local draft restored', it: 'Bozza locale recuperata',
      })}</div>}

      {/* ── Main Workspace: Optional Outline + A4 Paper Canvas + Optional Sapira Inspector ── */}
      <div className={`desk-editor-workspace ${showOutline ? 'has-outline' : ''} ${showInspector ? 'has-inspector' : ''}`}>
        {showOutline && (
          <aside className="desk-outline-pane">
            <div className="desk-outline-head">
              <strong>{tr(lang, { ro: 'Cuprins', en: 'Outline', it: 'Indice' })}</strong>
              <span>{outline.length}</span>
            </div>
            {outline.length === 0 ? (
              <p className="sp-muted" style={{ fontSize: '0.78rem', margin: 0 }}>
                {tr(lang, {
                  ro: 'Adaugă Titlu 1 / 2 / 3 pentru navigare rapidă.',
                  en: 'Add Heading 1 / 2 / 3 for quick navigation.',
                  it: 'Aggiungi Titolo 1 / 2 / 3 per navigare.',
                })}
              </p>
            ) : (
              outline.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  className={`desk-outline-item is-lvl-${item.level}`}
                  onClick={() => jumpToHeading(idx)}
                >
                  {item.text}
                </button>
              ))
            )}
          </aside>
        )}

        <div ref={paperStageRef} className={`desk-paper-stage ${pageView ? 'is-paged' : 'is-fluid'}`} onScroll={handleStageScroll}>
          <div className={`desk-ruled-page ${orientation === 'landscape' ? 'is-landscape' : ''} ${showRulers && pageView ? 'has-rulers' : ''}`}>
            {showRulers && pageView && (
              <>
                <div className="desk-ruler-corner" title={rulerUnit}>{rulerUnit}</div>
                <div ref={rulerRef} className="desk-ruler-h" aria-hidden="true">
                  <div className="desk-ruler-shade-l" style={{ width: `${(leftMarginCm / pageWidthCm) * 100}%` }} />
                  <div className="desk-ruler-shade-r" style={{ width: `${(rightMarginCm / pageWidthCm) * 100}%` }} />
                  {Array.from(
                    { length: Math.floor((rulerUnit === 'in' ? pageWidthCm / 2.54 : pageWidthCm) * 2) + 1 },
                    (_, i) => {
                      const val = i / 2;
                      const maxUnit = rulerUnit === 'in' ? pageWidthCm / 2.54 : pageWidthCm;
                      const pct = (val / maxUnit) * 100;
                      if (pct > 99.5) return null;
                      const isMajor = i % 2 === 0;
                      return (
                        <span key={i} className={`desk-ruler-tick-h ${isMajor ? 'is-major' : ''}`} style={{ left: `${pct}%` }}>
                          {isMajor && val > 0 && <i>{val}</i>}
                        </span>
                      );
                    }
                  )}
                  <button
                    type="button"
                    className={`desk-ruler-handle ${draggingHandle === 'left' ? 'is-dragging' : ''}`}
                    style={{ left: `${(leftMarginCm / pageWidthCm) * 100}%` }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setDraggingHandle('left');
                    }}
                    title={`${tr(lang, { ro: 'Margine stânga', en: 'Left margin', it: 'Margine sinistro' })}: ${
                      rulerUnit === 'in' ? `${(leftMarginCm / 2.54).toFixed(2)} in` : `${leftMarginCm.toFixed(1)} cm`
                    }`}
                  />
                  <button
                    type="button"
                    className={`desk-ruler-handle ${draggingHandle === 'right' ? 'is-dragging' : ''}`}
                    style={{ left: `${((pageWidthCm - rightMarginCm) / pageWidthCm) * 100}%` }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setDraggingHandle('right');
                    }}
                    title={`${tr(lang, { ro: 'Margine dreapta', en: 'Right margin', it: 'Margine destro' })}: ${
                      rulerUnit === 'in' ? `${(rightMarginCm / 2.54).toFixed(2)} in` : `${rightMarginCm.toFixed(1)} cm`
                    }`}
                  />
                </div>
                <div className="desk-ruler-v" aria-hidden="true">
                  <div className="desk-ruler-shade-t" style={{ height: `${(topMarginCm / pageHeightCm) * 100}%` }} />
                  {Array.from(
                    { length: Math.floor(rulerUnit === 'in' ? pageHeightCm / 2.54 : pageHeightCm) + 1 },
                    (_, i) => {
                      const maxUnit = rulerUnit === 'in' ? pageHeightCm / 2.54 : pageHeightCm;
                      const pct = (i / maxUnit) * 100;
                      if (pct > 98) return null;
                      return (
                        <span key={i} className="desk-ruler-tick-v" style={{ top: `${pct}%` }}>
                          {i > 0 && <i>{i}</i>}
                        </span>
                      );
                    }
                  )}
                </div>
              </>
            )}

            <div
              ref={paperSheetRef}
              className={`desk-paper-sheet paper-${paperTheme} ${orientation === 'landscape' ? 'is-landscape' : ''}`}
              style={{
                zoom: zoom / 100,
                ...(pageView ? {
                  minHeight: `${pageCount * pageHeightPx}px`,
                  paddingLeft: `${(leftMarginCm / pageWidthCm) * 100}%`,
                  paddingRight: `${(rightMarginCm / pageWidthCm) * 100}%`,
                  paddingTop: `${Math.round(topMarginCm * 26)}px`,
                  paddingBottom: `${Math.round(topMarginCm * 26)}px`,
                } : {}),
              }}
            >
              {/* Visual multi-page guides & page badges (outside contentEditable so exports stay clean) */}
              {pageView && Array.from({ length: pageCount }, (_, pi) => (
                <div key={`pg-guide-${pi}`} className="desk-page-guide-layer" aria-hidden="true">
                  {pi > 0 && (
                    <div
                      className="desk-page-divider-band"
                      style={{ top: `${pi * pageHeightPx}px` }}
                    >
                      <span>{tr(lang, { ro: `Pagina ${pi + 1}`, en: `Page ${pi + 1}`, it: `Pagina ${pi + 1}` })}</span>
                    </div>
                  )}
                  <span
                    className="desk-page-footer-badge"
                    style={{ top: `${(pi + 1) * pageHeightPx - 26}px` }}
                  >
                    {pi + 1} / {pageCount}
                  </span>
                </div>
              ))}
              {watermark.trim() && <div className="desk-paper-watermark">{watermark.trim()}</div>}
              {showHeaderFooter && (
                <input
                  type="text"
                  className="desk-paper-hf is-header"
                  value={headerText}
                  onChange={(e) => setHeaderText(e.target.value)}
                  placeholder={tr(lang, { ro: 'Antet pagină (ex: Companie / Titlu raport)…', en: 'Page header…', it: 'Intestazione pagina…' })}
                />
              )}
              <div
                ref={editorRef}
                className={`desk-paper-editable ${columns === 2 ? 'is-two-cols' : ''}`}
                contentEditable
                suppressContentEditableWarning
                spellCheck={prefs.spellCheck}
                style={{
                  fontFamily,
                  fontSize: `${documentBaseFontSizePt}pt`,
                  lineHeight: lineSpacing,
                }}
                onMouseUp={() => { captureFontSelection(); applyCopiedFormatIfArmed(); syncCurrentPageFromCaret(); }}
                onKeyUp={() => { captureFontSelection(); syncCurrentPageFromCaret(); }}
                onInput={() => {
                  refreshMetrics();
                  recomputePagination();
                  syncCurrentPageFromCaret();
                  persistDraft();
                }}
              />
              {showHeaderFooter && (
                <input
                  type="text"
                  className="desk-paper-hf is-footer"
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  placeholder={tr(lang, { ro: 'Subsol pagină (ex: Confidențial · Sapira Desk)…', en: 'Page footer…', it: 'Piè di pagina…' })}
                />
              )}
            </div>
          </div>

        </div>

        {showInspector && (
          <aside className="desk-inspector-pane">
            <div className="desk-inspector-section">
              <h4>{tr(lang, { ro: 'Stiluri Sapira', en: 'Sapira Styles', it: 'Stili Sapira' })}</h4>
              <div className="desk-preset-grid">
                <button type="button" className="desk-preset-btn" onClick={() => applyDocumentPreset('editorial')}>
                  <strong>Editorial</strong>
                  <small>Instrument Serif</small>
                </button>
                <button type="button" className="desk-preset-btn" onClick={() => applyDocumentPreset('business')}>
                  <strong>Business</strong>
                  <small>Plus Jakarta Sans</small>
                </button>
                <button type="button" className="desk-preset-btn" onClick={() => applyDocumentPreset('academic')}>
                  <strong>Academic</strong>
                  <small>Times · 2.0×</small>
                </button>
                <button type="button" className="desk-preset-btn" onClick={() => applyDocumentPreset('technical')}>
                  <strong>{tr(lang, { ro: 'Tehnic', en: 'Technical', it: 'Tecnico' })}</strong>
                  <small>JetBrains Mono</small>
                </button>
              </div>
            </div>

            <div className="desk-inspector-section">
              <h4>{tr(lang, { ro: 'Configurare pagină', en: 'Page Setup', it: 'Imposta pagina' })}</h4>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={`sp-btn is-sm ${orientation === 'portrait' ? 'is-selected' : ''}`} style={{ flex: 1 }} onClick={() => setOrientation('portrait')}>
                  {tr(lang, { ro: 'Portret', en: 'Portrait', it: 'Verticale' })}
                </button>
                <button type="button" className={`sp-btn is-sm ${orientation === 'landscape' ? 'is-selected' : ''}`} style={{ flex: 1 }} onClick={() => setOrientation('landscape')}>
                  {tr(lang, { ro: 'Peisaj', en: 'Landscape', it: 'Orizzontale' })}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={`sp-btn is-sm ${columns === 1 ? 'is-selected' : ''}`} style={{ flex: 1 }} onClick={() => setColumns(1)}>
                  1 {tr(lang, { ro: 'Coloană', en: 'Column', it: 'Colonna' })}
                </button>
                <button type="button" className={`sp-btn is-sm ${columns === 2 ? 'is-selected' : ''}`} style={{ flex: 1 }} onClick={() => setColumns(2)}>
                  2 {tr(lang, { ro: 'Coloane', en: 'Columns', it: 'Colonne' })}
                </button>
              </div>
              <input
                type="text"
                className="sp-input"
                value={watermark}
                onChange={(e) => setWatermark(e.target.value)}
                placeholder={tr(lang, { ro: 'Watermark (ex: CIORNĂ / CONFIDENȚIAL)', en: 'Watermark (e.g. DRAFT / CONFIDENTIAL)', it: 'Filigrana (es: BOZZA / RISERVATO)' })}
              />
            </div>

            <div className="desk-inspector-section">
              <h4>{tr(lang, { ro: 'Structură & Referințe', en: 'Structure & References', it: 'Struttura e riferimenti' })}</h4>
              <button type="button" className="sp-btn is-sm" onClick={handleInsertToc}>
                <BookMarked size={13} />
                <span>{tr(lang, { ro: 'Cuprins automat (TOC)', en: 'Auto Table of Contents', it: 'Sommario automatico' })}</span>
              </button>
              <button type="button" className="sp-btn is-sm" onClick={handleInsertFootnote}>
                <Superscript size={13} />
                <span>{tr(lang, { ro: 'Inserează notă de subsol', en: 'Insert Footnote', it: 'Inserisci nota a piè di pagina' })}</span>
              </button>
            </div>

            <div className="desk-inspector-section">
              <h4>{tr(lang, { ro: 'Comentarii revizuire', en: 'Review Comments', it: 'Commenti revisione' })} ({comments.length})</h4>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  className="sp-input"
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAddComment(); }}
                  placeholder={tr(lang, { ro: 'Adaugă comentariu…', en: 'Add comment…', it: 'Aggiungi commento…' })}
                />
                <button type="button" className="sp-btn is-sm is-primary" onClick={handleAddComment}>
                  <MessageSquarePlus size={13} />
                </button>
              </div>
              {comments.map((c) => (
                <div key={c.id} className="desk-comment-card">
                  <div className="desk-comment-quote">“{c.quote}”</div>
                  <div>{c.note}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                    <small className="sp-muted">{c.createdAt}</small>
                    <button type="button" className="desk-tb-btn" onClick={() => setComments((prev) => prev.filter((x) => x.id !== c.id))} title={tr(lang, { ro: 'Rezolvă', en: 'Resolve', it: 'Risolvi' })}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="desk-inspector-section">
              <h4>{tr(lang, { ro: 'Statistici document', en: 'Document Statistics', it: 'Statistiche documento' })}</h4>
              <div className="desk-stats-grid">
                <div className="desk-stat-mini"><small>{tr(lang, { ro: 'Cuvinte', en: 'Words', it: 'Parole' })}</small><strong>{stats.words}</strong></div>
                <div className="desk-stat-mini"><small>{tr(lang, { ro: 'Caractere (fără spații)', en: 'Chars (no spaces)', it: 'Caratteri' })}</small><strong>{stats.charsNoSpaces}</strong></div>
                <div className="desk-stat-mini"><small>{tr(lang, { ro: 'Paragrafe', en: 'Paragraphs', it: 'Paragrafi' })}</small><strong>{stats.paragraphs}</strong></div>
                <div className="desk-stat-mini"><small>{tr(lang, { ro: 'Propoziții', en: 'Sentences', it: 'Frasi' })}</small><strong>{stats.sentences}</strong></div>
                <div className="desk-stat-mini"><small>{tr(lang, { ro: 'Timp citire', en: 'Reading time', it: 'Lettura' })}</small><strong>~{stats.readMin} min</strong></div>
                <div className="desk-stat-mini"><small>{tr(lang, { ro: 'Timp vorbire', en: 'Speaking time', it: 'Discorso' })}</small><strong>~{stats.speakMin} min</strong></div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* ── Word / LibreOffice Status Bar ── */}
      <footer className="desk-editor-statusbar">
        <div className="desk-status-metrics">
          <div className="desk-status-pager" role="group" aria-label={tr(lang, { ro: 'Navigare pagini', en: 'Page navigation', it: 'Navigazione pagine' })}>
            <button
              type="button"
              className="desk-tb-btn"
              disabled={currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
              title={tr(lang, { ro: 'Pagina anterioară (Alt+PageUp)', en: 'Previous page (Alt+PageUp)', it: 'Pagina precedente' })}
              aria-label={tr(lang, { ro: 'Pagina anterioară', en: 'Previous page', it: 'Pagina precedente' })}
            >
              <ChevronLeft size={13} />
            </button>
            <span className="desk-status-pager-label">{tr(lang, { ro: 'Pagina', en: 'Page', it: 'Pagina' })}</span>
            <input
              type="text"
              inputMode="numeric"
              className="desk-status-page-input"
              value={pageJumpInput}
              aria-label={tr(lang, { ro: 'Număr pagină', en: 'Page number', it: 'Numero pagina' })}
              onChange={(e) => setPageJumpInput(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={() => {
                const n = Number(pageJumpInput);
                if (Number.isInteger(n) && n >= 1 && n <= pageCount) goToPage(n);
                else setPageJumpInput(String(currentPage));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const n = Number(pageJumpInput);
                  if (Number.isInteger(n) && n >= 1 && n <= pageCount) goToPage(n);
                  else setPageJumpInput(String(currentPage));
                }
              }}
            />
            <span className="desk-status-pager-total">/ {pageCount}</span>
            <button
              type="button"
              className="desk-tb-btn"
              disabled={currentPage >= pageCount}
              onClick={() => goToPage(currentPage + 1)}
              title={tr(lang, { ro: 'Pagina următoare (Alt+PageDown)', en: 'Next page (Alt+PageDown)', it: 'Pagina successiva' })}
              aria-label={tr(lang, { ro: 'Pagina următoare', en: 'Next page', it: 'Pagina successiva' })}
            >
              <ChevronRight size={13} />
            </button>
            <button
              type="button"
              className="desk-status-fit"
              onClick={insertPageBreak}
              title={tr(lang, { ro: 'Adaugă pagină nouă (⌘/Ctrl+Enter)', en: 'Insert new page (⌘/Ctrl+Enter)', it: 'Nuova pagina (⌘/Ctrl+Enter)' })}
            >
              <Plus size={11} style={{ verticalAlign: '-1px', marginRight: 2 }} />
              {tr(lang, { ro: 'Pagină nouă', en: 'New page', it: 'Nuova pagina' })}
            </button>
          </div>
          <span aria-hidden="true">·</span>
          <span>{stats.words} {tr(lang, { ro: 'cuvinte', en: 'words', it: 'parole' })}</span>
          <span aria-hidden="true">·</span>
          <span>{stats.chars} {tr(lang, { ro: 'caractere', en: 'characters', it: 'caratteri' })}</span>
          <span aria-hidden="true">·</span>
          <span>{`A4 · ${orientation === 'portrait' ? tr(lang, { ro: 'Portret', en: 'Portrait', it: 'Verticale' }) : tr(lang, { ro: 'Peisaj', en: 'Landscape', it: 'Orizzontale' })}`}</span>
        </div>

        <div className="desk-status-zoom">
          <button type="button" className="desk-tb-btn" onClick={() => setZoom((z) => Math.max(50, z - 10))} aria-label={tr(lang, { ro: 'Micșorează zoom', en: 'Zoom out', it: 'Riduci zoom' })}>−</button>
          <input
            type="range"
            min="50"
            max="180"
            step="5"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label={tr(lang, { ro: 'Zoom document', en: 'Document zoom', it: 'Zoom documento' })}
          />
          <span className="desk-status-zoom-value">{zoom}%</span>
          <button type="button" className="desk-tb-btn" onClick={() => setZoom((z) => Math.min(180, z + 10))} aria-label={tr(lang, { ro: 'Mărește zoom', en: 'Zoom in', it: 'Aumenta zoom' })}>+</button>
          <button type="button" className="desk-status-fit" onClick={() => fitZoom('width')}>{tr(lang, { ro: 'Lățime', en: 'Width', it: 'Larghezza' })}</button>
          <button type="button" className="desk-status-fit" onClick={() => fitZoom('page')}>{tr(lang, { ro: 'Pagină', en: 'Page', it: 'Pagina' })}</button>
        </div>
      </footer>
    </section>
  );
});
