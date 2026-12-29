export type PaletteSection =
  | 'home'
  | 'office'
  | 'books'
  | 'presentations'
  | 'scan'
  | 'print'
  | 'design'
  | 'sheets'
  | 'invoice'
  | 'tools'
  | 'compare';

export type PaletteOverlay = 'none' | 'pdf' | 'epub' | 'pptx' | 'settings' | 'fontStudio';
export type PaletteLanguage = 'ro' | 'en' | 'it' | 'fr' | 'es' | 'de' | 'ar';
export type PaletteGroupId = 'recent' | 'current' | 'navigation' | 'settings';

export type PaletteIconKey =
  | 'file-plus'
  | 'folder-open'
  | 'save'
  | 'printer'
  | 'download'
  | 'upload'
  | 'undo'
  | 'redo'
  | 'search'
  | 'panel-left'
  | 'panel-right'
  | 'zoom-in'
  | 'zoom-out'
  | 'maximize'
  | 'sun'
  | 'moon'
  | 'settings'
  | 'type'
  | 'home'
  | 'file-text'
  | 'book-open'
  | 'table'
  | 'presentation'
  | 'receipt'
  | 'wrench'
  | 'git-compare'
  | 'scan'
  | 'plus'
  | 'copy'
  | 'trash'
  | 'sticky-note'
  | 'play'
  | 'list'
  | 'image'
  | 'square'
  | 'chart'
  | 'keyboard'
  | 'info'
  | 'x';

export interface PaletteRuntimeContext {
  section: PaletteSection;
  overlay: PaletteOverlay;
  language: PaletteLanguage;
  interfaceMode: 'pure' | 'classic';
  hasOpenDocument: boolean;
  isPresenting: boolean;
  canUndo: boolean;
  canRedo: boolean;
  supportsPanels: boolean;
  leftPanelVisible: boolean;
  rightPanelVisible: boolean;
  supportsCanvasZoom: boolean;
  supportsFind: boolean;
  supportsPrint: boolean;
  supportsSave: boolean;
  toolTab: string;
}

export interface PaletteTriplet {
  ro: string;
  en: string;
  it: string;
}

export interface DeskPaletteCommandDef {
  id: string;
  group: Exclude<PaletteGroupId, 'recent'>;
  icon: PaletteIconKey;
  label: PaletteTriplet;
  contextLabel: PaletteTriplet;
  aliases: string[];
  acceleratorMac?: string;
  acceleratorOther?: string;
  /** Sections where this command is considered primary ("În modulul curent"). */
  primarySections?: PaletteSection[];
  /** Overlays where this command is considered primary. */
  primaryOverlays?: PaletteOverlay[];
  visible?: (ctx: PaletteRuntimeContext) => boolean;
  canExecute?: (ctx: PaletteRuntimeContext) => boolean;
  disabledReason?: (ctx: PaletteRuntimeContext) => PaletteTriplet | null;
}

export interface ResolvedPaletteCommand {
  id: string;
  group: PaletteGroupId;
  icon: PaletteIconKey;
  label: string;
  contextLabel: string;
  accelerator?: string;
  disabled: boolean;
  disabledReason?: string;
  score: number;
}

export interface PaletteResultSection {
  id: PaletteGroupId;
  title: string;
  items: ResolvedPaletteCommand[];
}

export interface PaletteHistoryEntry {
  id: string;
  ts: number;
}

export function pickTriplet(t: PaletteTriplet, lang: PaletteLanguage): string {
  if (lang === 'ro') return t.ro;
  if (lang === 'it') return t.it;
  return t.en;
}

/** Unicode NFD diacritic folding + lowercase + whitespace normalization. */
export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Lightweight bounded subsequence fuzzy matcher (only used as fallback after exact/prefix/token). */
function boundedSubsequenceScore(token: string, target: string): number {
  if (token.length < 3 || token.length > target.length) return 0;
  let ti = 0;
  let gaps = 0;
  let lastMatch = -1;
  for (let i = 0; i < target.length && ti < token.length; i += 1) {
    if (target[i] === token[ti]) {
      if (lastMatch >= 0 && i - lastMatch > 1) gaps += i - lastMatch - 1;
      lastMatch = i;
      ti += 1;
    }
  }
  if (ti !== token.length) return 0;
  if (gaps > Math.max(2, Math.floor(token.length * 0.75))) return 0;
  return Math.max(12, 35 - gaps * 5);
}

function scoreTokenAgainstField(token: string, fieldNorm: string, words: string[]): number {
  if (!fieldNorm) return 0;
  if (fieldNorm === token) return 120;
  if (fieldNorm.startsWith(token)) return 100;
  for (const w of words) {
    if (w === token) return 95;
    if (w.startsWith(token)) return 82;
  }
  if (fieldNorm.includes(token)) return 62;
  for (const w of words) {
    const fz = boundedSubsequenceScore(token, w);
    if (fz > 0) return fz;
  }
  return 0;
}

export interface IndexedPaletteCommand {
  def: DeskPaletteCommandDef;
  orderIndex: number;
  label: string;
  labelNorm: string;
  labelWords: string[];
  contextLabel: string;
  contextNorm: string;
  contextWords: string[];
  aliasNorms: Array<{ text: string; words: string[] }>;
}

/** Pre-index command metadata once per catalog/language change (zero IPC on keystrokes). */
export function buildPaletteSearchIndex(
  catalog: DeskPaletteCommandDef[],
  lang: PaletteLanguage,
): IndexedPaletteCommand[] {
  const seen = new Set<string>();
  const out: IndexedPaletteCommand[] = [];
  for (let i = 0; i < catalog.length; i += 1) {
    const def = catalog[i];
    if (seen.has(def.id)) continue;
    seen.add(def.id);
    const label = pickTriplet(def.label, lang);
    const labelNorm = normalizeSearchText(label);
    const contextLabel = pickTriplet(def.contextLabel, lang);
    const contextNorm = normalizeSearchText(contextLabel);
    const rawAliases = [
      def.label.ro,
      def.label.en,
      def.label.it,
      def.contextLabel.ro,
      def.contextLabel.en,
      def.contextLabel.it,
      ...def.aliases,
    ];
    const aliasSet = new Set<string>();
    const aliasNorms: Array<{ text: string; words: string[] }> = [];
    for (const raw of rawAliases) {
      const norm = normalizeSearchText(raw);
      if (!norm || norm === labelNorm || aliasSet.has(norm)) continue;
      aliasSet.add(norm);
      aliasNorms.push({ text: norm, words: norm.split(' ').filter(Boolean) });
    }
    out.push({
      def,
      orderIndex: i,
      label,
      labelNorm,
      labelWords: labelNorm.split(' ').filter(Boolean),
      contextLabel,
      contextNorm,
      contextWords: contextNorm.split(' ').filter(Boolean),
      aliasNorms,
    });
  }
  return out;
}

const SECTION_TITLES: Record<PaletteGroupId, PaletteTriplet> = {
  recent: { ro: 'Folosite recent', en: 'Recent', it: 'Recenti' },
  current: { ro: 'În modulul curent', en: 'In current module', it: 'Nel modulo corrente' },
  navigation: { ro: 'Navigare în alte module', en: 'Navigate modules', it: 'Naviga tra i moduli' },
  settings: { ro: 'Setări și aspect', en: 'Settings & appearance', it: 'Impostazioni e aspetto' },
};

function isPrimaryInContext(def: DeskPaletteCommandDef, ctx: PaletteRuntimeContext): boolean {
  if (def.primaryOverlays && def.primaryOverlays.includes(ctx.overlay)) return true;
  if (ctx.overlay === 'none' && def.primarySections && def.primarySections.includes(ctx.section)) return true;
  return false;
}

export function searchDeskCommands(
  index: IndexedPaletteCommand[],
  query: string,
  ctx: PaletteRuntimeContext,
  options: {
    recentIds?: string[];
    isMac?: boolean;
    maxRecent?: number;
  } = {},
): PaletteResultSection[] {
  const { recentIds = [], isMac = true, maxRecent = 5 } = options;
  const queryNorm = normalizeSearchText(query);
  const tokens = queryNorm ? queryNorm.split(' ').filter(Boolean) : [];
  const recentRank = new Map<string, number>();
  recentIds.forEach((id, idx) => {
    if (!recentRank.has(id)) recentRank.set(id, idx);
  });

  const toResolved = (
    entry: IndexedPaletteCommand,
    group: PaletteGroupId,
    score: number,
  ): ResolvedPaletteCommand => {
    const canExec = entry.def.canExecute ? entry.def.canExecute(ctx) : true;
    const reasonTriplet = !canExec && entry.def.disabledReason ? entry.def.disabledReason(ctx) : null;
    return {
      id: entry.def.id,
      group,
      icon: entry.def.icon,
      label: entry.label,
      contextLabel: entry.contextLabel,
      accelerator: isMac ? entry.def.acceleratorMac : entry.def.acceleratorOther,
      disabled: !canExec,
      disabledReason: reasonTriplet ? pickTriplet(reasonTriplet, ctx.language) : undefined,
      score,
    };
  };

  // Empty query: up to 5 recent valid & executable commands + contextual suggestions
  if (tokens.length === 0) {
    const visibleEntries = index.filter((e) => (e.def.visible ? e.def.visible(ctx) : true));
    const entryById = new Map(visibleEntries.map((e) => [e.def.id, e]));

    const recentItems: ResolvedPaletteCommand[] = [];
    const usedIds = new Set<string>();
    for (const rid of recentIds) {
      if (recentItems.length >= maxRecent) break;
      const entry = entryById.get(rid);
      if (!entry) continue;
      if (entry.def.canExecute && !entry.def.canExecute(ctx)) continue;
      usedIds.add(entry.def.id);
      recentItems.push(toResolved(entry, 'recent', 1000 - recentItems.length));
    }

    const currentItems: ResolvedPaletteCommand[] = [];
    const navItems: ResolvedPaletteCommand[] = [];
    const settingsItems: ResolvedPaletteCommand[] = [];

    for (const entry of visibleEntries) {
      if (usedIds.has(entry.def.id)) continue;
      const primary = isPrimaryInContext(entry.def, ctx);
      if (entry.def.group === 'current' || primary) {
        currentItems.push(toResolved(entry, 'current', 500 - entry.orderIndex));
      } else if (entry.def.group === 'navigation') {
        navItems.push(toResolved(entry, 'navigation', 300 - entry.orderIndex));
      } else {
        settingsItems.push(toResolved(entry, 'settings', 200 - entry.orderIndex));
      }
    }

    const sections: PaletteResultSection[] = [];
    if (recentItems.length > 0) {
      sections.push({ id: 'recent', title: pickTriplet(SECTION_TITLES.recent, ctx.language), items: recentItems });
    }
    if (currentItems.length > 0) {
      sections.push({ id: 'current', title: pickTriplet(SECTION_TITLES.current, ctx.language), items: currentItems.slice(0, 8) });
    }
    if (navItems.length > 0) {
      sections.push({ id: 'navigation', title: pickTriplet(SECTION_TITLES.navigation, ctx.language), items: navItems.slice(0, 8) });
    }
    if (settingsItems.length > 0) {
      sections.push({ id: 'settings', title: pickTriplet(SECTION_TITLES.settings, ctx.language), items: settingsItems.slice(0, 6) });
    }
    return sections;
  }

  // Non-empty query: multi-token lexical scoring, deterministic tie-break
  const scored: Array<{ entry: IndexedPaletteCommand; group: Exclude<PaletteGroupId, 'recent'>; score: number }> = [];

  for (const entry of index) {
    if (entry.def.visible && !entry.def.visible(ctx)) continue;
    let totalLexical = 0;
    let matchedAll = true;

    for (const tok of tokens) {
      let best = scoreTokenAgainstField(tok, entry.labelNorm, entry.labelWords);
      const ctxScore = Math.round(scoreTokenAgainstField(tok, entry.contextNorm, entry.contextWords) * 0.72);
      if (ctxScore > best) best = ctxScore;
      for (const al of entry.aliasNorms) {
        const alScore = Math.round(scoreTokenAgainstField(tok, al.text, al.words) * 0.85);
        if (alScore > best) best = alScore;
      }
      if (best === 0) {
        matchedAll = false;
        break;
      }
      totalLexical += best;
    }

    if (!matchedAll) continue;

    // Exact full-phrase boost
    if (entry.labelNorm === queryNorm) totalLexical += 60;
    else if (entry.labelNorm.startsWith(queryNorm)) totalLexical += 30;

    const primary = isPrimaryInContext(entry.def, ctx);
    const contextBoost = primary ? 18 : 0;
    const recIdx = recentRank.get(entry.def.id);
    const recencyBoost = recIdx !== undefined ? Math.max(2, 10 - recIdx) : 0;
    const finalScore = totalLexical * 10 + contextBoost + recencyBoost;

    const effectiveGroup: Exclude<PaletteGroupId, 'recent'> =
      primary || entry.def.group === 'current'
        ? 'current'
        : entry.def.group === 'navigation'
          ? 'navigation'
          : 'settings';

    scored.push({ entry, group: effectiveGroup, score: finalScore });
  }

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.entry.orderIndex - b.entry.orderIndex));

  const buckets: Record<Exclude<PaletteGroupId, 'recent'>, ResolvedPaletteCommand[]> = {
    current: [],
    navigation: [],
    settings: [],
  };
  for (const s of scored) {
    buckets[s.group].push(toResolved(s.entry, s.group, s.score));
  }

  const out: PaletteResultSection[] = [];
  for (const gid of ['current', 'navigation', 'settings'] as const) {
    if (buckets[gid].length > 0) {
      out.push({
        id: gid,
        title: pickTriplet(SECTION_TITLES[gid], ctx.language),
        items: buckets[gid],
      });
    }
  }
  return out;
}

/** Canonical Sapira Desk command catalog — strictly mapped to real, verified handlers shared with 1.4 menus. */
export const DESK_COMMAND_CATALOG: DeskPaletteCommandDef[] = [
  // === Current module / File & Edit actions ===
  {
    id: 'file.new',
    group: 'current',
    icon: 'file-plus',
    label: { ro: 'Document / Prezentare nouă', en: 'New Document / Presentation', it: 'Nuovo documento / presentazione' },
    contextLabel: { ro: 'Fișier', en: 'File', it: 'File' },
    aliases: ['nou', 'new', 'nuovo', 'creeaza', 'create', 'crea', 'document nou', 'prezentare noua'],
    acceleratorMac: '⌘N',
    acceleratorOther: 'Ctrl+N',
    primarySections: ['office', 'presentations'],
    visible: (ctx) => ctx.overlay === 'none' && (ctx.section === 'office' || ctx.section === 'presentations'),
  },
  {
    id: 'file.open',
    group: 'current',
    icon: 'folder-open',
    label: { ro: 'Deschide fișier local…', en: 'Open Local File…', it: 'Apri file locale…' },
    contextLabel: { ro: 'Fișier', en: 'File', it: 'File' },
    aliases: ['deschide', 'open', 'apri', 'import', 'docx', 'odt', 'pdf', 'xml', 'pptx'],
    acceleratorMac: '⌘O',
    acceleratorOther: 'Ctrl+O',
    primarySections: ['home', 'office', 'presentations', 'invoice', 'tools'],
    visible: (ctx) => ctx.overlay === 'none' && ['home', 'office', 'presentations', 'invoice', 'tools'].includes(ctx.section),
  },
  {
    id: 'file.save',
    group: 'current',
    icon: 'save',
    label: { ro: 'Salvează acum', en: 'Save Now', it: 'Salva ora' },
    contextLabel: { ro: 'Fișier', en: 'File', it: 'File' },
    aliases: ['salveaza', 'save', 'salva', 'salvare', 'autosave'],
    acceleratorMac: '⌘S',
    acceleratorOther: 'Ctrl+S',
    primarySections: ['office', 'presentations', 'sheets'],
    visible: (ctx) => ctx.overlay === 'none' && ['office', 'presentations', 'sheets'].includes(ctx.section),
    canExecute: (ctx) => ctx.supportsSave,
    disabledReason: () => ({ ro: 'Niciun document deschis de salvat', en: 'No open document to save', it: 'Nessun documento aperto da salvare' }),
  },
  {
    id: 'file.print',
    group: 'current',
    icon: 'printer',
    label: { ro: 'Tipărește…', en: 'Print…', it: 'Stampa…' },
    contextLabel: { ro: 'Fișier', en: 'File', it: 'File' },
    aliases: ['tipar', 'tiparire', 'print', 'stampa', 'imprima'],
    acceleratorMac: '⌘P',
    acceleratorOther: 'Ctrl+P',
    primarySections: ['office', 'invoice'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.supportsPrint,
  },

  // === Presentation Studio contextual commands ===
  {
    id: 'pres.newSlide',
    group: 'current',
    icon: 'plus',
    label: { ro: 'Adaugă slide nou', en: 'Add New Slide', it: 'Aggiungi nuova slide' },
    contextLabel: { ro: 'Prezentări', en: 'Presentations', it: 'Presentazioni' },
    aliases: ['slide', 'slide nou', 'new slide', 'diapozitiv'],
    acceleratorMac: '⇧⌘N',
    acceleratorOther: 'Ctrl+Shift+N',
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.duplicateSlide',
    group: 'current',
    icon: 'copy',
    label: { ro: 'Duplică slide-ul curent', en: 'Duplicate Current Slide', it: 'Duplica slide corrente' },
    contextLabel: { ro: 'Prezentări', en: 'Presentations', it: 'Presentazioni' },
    aliases: ['duplica', 'duplicate', 'copiaza slide'],
    acceleratorMac: '⇧⌘D',
    acceleratorOther: 'Ctrl+Shift+D',
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.deleteSlide',
    group: 'current',
    icon: 'trash',
    label: { ro: 'Șterge slide-ul curent', en: 'Delete Current Slide', it: 'Elimina slide corrente' },
    contextLabel: { ro: 'Prezentări', en: 'Presentations', it: 'Presentazioni' },
    aliases: ['sterge', 'delete', 'elimina', 'slide'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.present',
    group: 'current',
    icon: 'play',
    label: { ro: 'Pornește prezentarea', en: 'Start Slideshow', it: 'Avvia presentazione' },
    contextLabel: { ro: 'Prezentări', en: 'Presentations', it: 'Presentazioni' },
    aliases: ['prezinta', 'present', 'slideshow', 'play', 'fullscreen'],
    acceleratorMac: '⌥⌘P',
    acceleratorOther: 'Alt+Ctrl+P',
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.toggleNotes',
    group: 'current',
    icon: 'sticky-note',
    label: { ro: 'Afișează / ascunde note prezentator', en: 'Toggle Speaker Notes', it: 'Mostra / nascondi note relatore' },
    contextLabel: { ro: 'Prezentări', en: 'Presentations', it: 'Presentazioni' },
    aliases: ['note', 'notes', 'prezentator', 'speaker'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.insertText',
    group: 'current',
    icon: 'type',
    label: { ro: 'Inserează casetă de text', en: 'Insert Text Box', it: 'Inserisci casella di testo' },
    contextLabel: { ro: 'Prezentări · Inserare', en: 'Presentations · Insert', it: 'Presentazioni · Inserisci' },
    aliases: ['text', 'caseta', 'textbox', 'insereaza'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.insertList',
    group: 'current',
    icon: 'list',
    label: { ro: 'Inserează listă cu marcatori', en: 'Insert Bullet List', it: 'Inserisci elenco puntato' },
    contextLabel: { ro: 'Prezentări · Inserare', en: 'Presentations · Insert', it: 'Presentazioni · Inserisci' },
    aliases: ['lista', 'list', 'bullets', 'elenco'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.insertImage',
    group: 'current',
    icon: 'image',
    label: { ro: 'Inserează imagine locală…', en: 'Insert Local Image…', it: 'Inserisci immagine locale…' },
    contextLabel: { ro: 'Prezentări · Inserare', en: 'Presentations · Insert', it: 'Presentazioni · Inserisci' },
    aliases: ['imagine', 'image', 'poza', 'foto', 'immagine'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.insertShape',
    group: 'current',
    icon: 'square',
    label: { ro: 'Inserează formă / linie', en: 'Insert Shape / Line', it: 'Inserisci forma / linea' },
    contextLabel: { ro: 'Prezentări · Inserare', en: 'Presentations · Insert', it: 'Presentazioni · Inserisci' },
    aliases: ['forma', 'shape', 'linie', 'line', 'dreptunghi'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.insertChart',
    group: 'current',
    icon: 'chart',
    label: { ro: 'Inserează grafic', en: 'Insert Chart', it: 'Inserisci grafico' },
    contextLabel: { ro: 'Prezentări · Inserare', en: 'Presentations · Insert', it: 'Presentazioni · Inserisci' },
    aliases: ['grafic', 'chart', 'bar', 'pie', 'diagrama'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'pres.insertTable',
    group: 'current',
    icon: 'table',
    label: { ro: 'Inserează tabel', en: 'Insert Table', it: 'Inserisci tabella' },
    contextLabel: { ro: 'Prezentări · Inserare', en: 'Presentations · Insert', it: 'Presentazioni · Inserisci' },
    aliases: ['tabel', 'table', 'tabella', 'grid'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'file.export.pdf',
    group: 'current',
    icon: 'download',
    label: { ro: 'Exportă prezentarea în PDF…', en: 'Export Presentation as PDF…', it: 'Esporta presentazione in PDF…' },
    contextLabel: { ro: 'Prezentări · Export', en: 'Presentations · Export', it: 'Presentazioni · Esporta' },
    aliases: ['export', 'pdf', 'descarca', 'download', 'esporta'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'file.export.pptx',
    group: 'current',
    icon: 'download',
    label: { ro: 'Exportă prezentarea în PowerPoint (.pptx)…', en: 'Export Presentation as PowerPoint (.pptx)…', it: 'Esporta in PowerPoint (.pptx)…' },
    contextLabel: { ro: 'Prezentări · Export', en: 'Presentations · Export', it: 'Presentazioni · Esporta' },
    aliases: ['export', 'pptx', 'powerpoint', 'slides'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'file.export.spdeck',
    group: 'current',
    icon: 'download',
    label: { ro: 'Backup local prezentare (.spdeck)…', en: 'Local Presentation Backup (.spdeck)…', it: 'Backup locale (.spdeck)…' },
    contextLabel: { ro: 'Prezentări · Export', en: 'Presentations · Export', it: 'Presentazioni · Esporta' },
    aliases: ['backup', 'spdeck', 'export', 'salvare'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
  },
  {
    id: 'file.import.spdeck',
    group: 'current',
    icon: 'upload',
    label: { ro: 'Importă prezentare (.spdeck)…', en: 'Import Presentation (.spdeck)…', it: 'Importa presentazione (.spdeck)…' },
    contextLabel: { ro: 'Prezentări', en: 'Presentations', it: 'Presentazioni' },
    aliases: ['import', 'spdeck', 'deschide'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && !ctx.hasOpenDocument,
  },
  {
    id: 'edit.undo',
    group: 'current',
    icon: 'undo',
    label: { ro: 'Anulează ultima modificare', en: 'Undo Last Change', it: 'Annulla ultima modifica' },
    contextLabel: { ro: 'Editare', en: 'Edit', it: 'Modifica' },
    aliases: ['undo', 'anuleaza', 'inapoi', 'annulla'],
    acceleratorMac: '⌘Z',
    acceleratorOther: 'Ctrl+Z',
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
    canExecute: (ctx) => ctx.canUndo,
    disabledReason: () => ({ ro: 'Nicio modificare de anulat', en: 'Nothing to undo', it: 'Nessuna modifica da annullare' }),
  },
  {
    id: 'edit.redo',
    group: 'current',
    icon: 'redo',
    label: { ro: 'Repetă modificarea', en: 'Redo Change', it: 'Ripeti modifica' },
    contextLabel: { ro: 'Editare', en: 'Edit', it: 'Modifica' },
    aliases: ['redo', 'repeta', 'ripeti'],
    acceleratorMac: '⇧⌘Z',
    acceleratorOther: 'Ctrl+Shift+Z',
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.section === 'presentations' && ctx.hasOpenDocument,
    canExecute: (ctx) => ctx.canRedo,
    disabledReason: () => ({ ro: 'Nicio modificare de repetat', en: 'Nothing to redo', it: 'Nessuna modifica da ripetere' }),
  },
  {
    id: 'view.toggleLeftPanel',
    group: 'current',
    icon: 'panel-left',
    label: { ro: 'Comută panoul stânga', en: 'Toggle Left Panel', it: 'Mostra / nascondi pannello sinistro' },
    contextLabel: { ro: 'Vizualizare', en: 'View', it: 'Vista' },
    aliases: ['panou', 'sidebar', 'stanga', 'left', 'navigator'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.supportsPanels,
  },
  {
    id: 'view.toggleRightPanel',
    group: 'current',
    icon: 'panel-right',
    label: { ro: 'Comută inspectorul din dreapta', en: 'Toggle Right Inspector', it: 'Mostra / nascondi ispettore destro' },
    contextLabel: { ro: 'Vizualizare', en: 'View', it: 'Vista' },
    aliases: ['panou', 'inspector', 'dreapta', 'right'],
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.supportsPanels,
  },
  {
    id: 'view.zoomIn',
    group: 'current',
    icon: 'zoom-in',
    label: { ro: 'Mărește canvas-ul (Zoom +)', en: 'Zoom In Canvas', it: 'Ingrandisci area di lavoro' },
    contextLabel: { ro: 'Vizualizare', en: 'View', it: 'Vista' },
    aliases: ['zoom', 'mareste', 'plus', 'ingrandisci'],
    acceleratorMac: '⌘+',
    acceleratorOther: 'Ctrl++',
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.supportsCanvasZoom,
  },
  {
    id: 'view.zoomOut',
    group: 'current',
    icon: 'zoom-out',
    label: { ro: 'Micșorează canvas-ul (Zoom −)', en: 'Zoom Out Canvas', it: 'Riduci area di lavoro' },
    contextLabel: { ro: 'Vizualizare', en: 'View', it: 'Vista' },
    aliases: ['zoom', 'micsoreaza', 'minus', 'riduci'],
    acceleratorMac: '⌘−',
    acceleratorOther: 'Ctrl+-',
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.supportsCanvasZoom,
  },
  {
    id: 'view.zoomFit',
    group: 'current',
    icon: 'maximize',
    label: { ro: 'Potrivește în fereastră (Fit)', en: 'Fit to Window', it: 'Adatta alla finestra' },
    contextLabel: { ro: 'Vizualizare', en: 'View', it: 'Vista' },
    aliases: ['fit', 'potriveste', 'adatta', 'zoom'],
    acceleratorMac: '⌘0',
    acceleratorOther: 'Ctrl+0',
    primarySections: ['presentations'],
    visible: (ctx) => ctx.overlay === 'none' && ctx.supportsCanvasZoom,
  },

  // === PDF Tools sub-tabs ===
  {
    id: 'tools.tab.merge',
    group: 'current',
    icon: 'wrench',
    label: { ro: 'Combină fișiere PDF', en: 'Merge PDF Files', it: 'Unisci file PDF' },
    contextLabel: { ro: 'Unelte PDF', en: 'PDF Tools', it: 'Strumenti PDF' },
    aliases: ['merge', 'combina', 'uneste', 'unisci', 'pdf'],
    primarySections: ['tools'],
  },
  {
    id: 'tools.tab.split',
    group: 'current',
    icon: 'wrench',
    label: { ro: 'Separă / Extrage pagini PDF', en: 'Split / Extract PDF Pages', it: 'Dividi / Estrai pagine PDF' },
    contextLabel: { ro: 'Unelte PDF', en: 'PDF Tools', it: 'Strumenti PDF' },
    aliases: ['split', 'separa', 'extrage', 'dividi', 'pdf'],
    primarySections: ['tools'],
  },
  {
    id: 'tools.tab.organize',
    group: 'current',
    icon: 'wrench',
    label: { ro: 'Reorganizează și rotește pagini PDF', en: 'Organize & Rotate PDF Pages', it: 'Organizza e ruota pagine PDF' },
    contextLabel: { ro: 'Unelte PDF', en: 'PDF Tools', it: 'Strumenti PDF' },
    aliases: ['organize', 'reorganizeaza', 'roteste', 'rotate', 'pdf'],
    primarySections: ['tools'],
  },
  {
    id: 'tools.tab.compress',
    group: 'current',
    icon: 'wrench',
    label: { ro: 'Comprimă PDF', en: 'Compress PDF', it: 'Comprimi PDF' },
    contextLabel: { ro: 'Unelte PDF', en: 'PDF Tools', it: 'Strumenti PDF' },
    aliases: ['compress', 'comprima', 'optimizeaza', 'pdf'],
    primarySections: ['tools'],
  },
  {
    id: 'tools.tab.sign',
    group: 'current',
    icon: 'wrench',
    label: { ro: 'Semnează PDF', en: 'Sign PDF', it: 'Firma PDF' },
    contextLabel: { ro: 'Unelte PDF', en: 'PDF Tools', it: 'Strumenti PDF' },
    aliases: ['sign', 'semneaza', 'semnatura', 'firma', 'pdf'],
    primarySections: ['tools'],
  },
  {
    id: 'tools.tab.redact',
    group: 'current',
    icon: 'wrench',
    label: { ro: 'Anonimizează PDF (Redact)', en: 'Redact PDF', it: 'Oscura PDF' },
    contextLabel: { ro: 'Unelte PDF', en: 'PDF Tools', it: 'Strumenti PDF' },
    aliases: ['redact', 'anonimizeaza', 'ascunde', 'oscura', 'pdf'],
    primarySections: ['tools'],
  },

  // === Reader overlay contextual commands ===
  {
    id: 'reader.openAnother',
    group: 'current',
    icon: 'folder-open',
    label: { ro: 'Deschide alt fișier în cititor…', en: 'Open Another File in Reader…', it: 'Apri un altro file nel lettore…' },
    contextLabel: { ro: 'Cititor', en: 'Reader', it: 'Lettore' },
    aliases: ['deschide', 'open', 'cititor', 'reader'],
    primaryOverlays: ['pdf', 'epub', 'pptx'],
    visible: (ctx) => ctx.overlay === 'pdf' || ctx.overlay === 'epub' || ctx.overlay === 'pptx',
  },
  {
    id: 'reader.close',
    group: 'current',
    icon: 'x',
    label: { ro: 'Închide cititorul', en: 'Close Reader', it: 'Chiudi lettore' },
    contextLabel: { ro: 'Cititor', en: 'Reader', it: 'Lettore' },
    aliases: ['inchide', 'close', 'chiudi', 'cititor'],
    primaryOverlays: ['pdf', 'epub', 'pptx'],
    visible: (ctx) => ctx.overlay === 'pdf' || ctx.overlay === 'epub' || ctx.overlay === 'pptx',
  },

  // === Navigation across Desk modules ===
  {
    id: 'nav.home',
    group: 'navigation',
    icon: 'home',
    label: { ro: 'Deschide Birou (Acasă)', en: 'Go to Desk Hub', it: 'Apri Scrivania' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['birou', 'home', 'desk', 'scrivania', 'acasa'],
    visible: (ctx) => ctx.section !== 'home' || ctx.overlay !== 'none',
  },
  {
    id: 'nav.office',
    group: 'navigation',
    icon: 'file-text',
    label: { ro: 'Deschide Documente (Word / ODT)', en: 'Open Documents (Word / ODT)', it: 'Apri Documenti (Word / ODT)' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['documente', 'word', 'docx', 'odt', 'editor', 'text', 'documenti'],
  },
  {
    id: 'nav.books',
    group: 'navigation',
    icon: 'book-open',
    label: { ro: 'Deschide Sapira Books (Cărți & Colorat)', en: 'Open Sapira Books (Manuscript & Coloring)', it: 'Apri Sapira Books (Libri e Colorare)' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['carte', 'carti', 'books', 'manuscris', 'colorat', 'coloring', 'publicare', 'libri', 'epub', 'kdp'],
  },
  {
    id: 'nav.sheets',
    group: 'navigation',
    icon: 'table',
    label: { ro: 'Deschide Tabele (XLSX / ODS / CSV)', en: 'Open Spreadsheets (XLSX / ODS / CSV)', it: 'Apri Fogli di calcolo' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['tabele', 'excel', 'xlsx', 'ods', 'csv', 'sheets', 'fogli', 'formule'],
  },
  {
    id: 'nav.presentations',
    group: 'navigation',
    icon: 'presentation',
    label: { ro: 'Deschide Prezentări', en: 'Open Presentations', it: 'Apri Presentazioni' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['prezentari', 'slide', 'slides', 'pptx', 'powerpoint', 'presentazioni'],
  },
  {
    id: 'nav.invoice',
    group: 'navigation',
    icon: 'receipt',
    label: { ro: 'Deschide e-Factura (XML)', en: 'Open e-Invoice (XML)', it: 'Apri e-Fattura (XML)' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['factura', 'efactura', 'xml', 'ubl', 'invoice', 'fattura'],
  },
  {
    id: 'nav.tools',
    group: 'navigation',
    icon: 'wrench',
    label: { ro: 'Deschide Unelte PDF', en: 'Open PDF Tools', it: 'Apri Strumenti PDF' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['unelte', 'pdf', 'tools', 'strumenti', 'merge', 'split'],
  },
  {
    id: 'nav.compare',
    group: 'navigation',
    icon: 'git-compare',
    label: { ro: 'Deschide Compară documente', en: 'Open Document Compare', it: 'Apri Confronto documenti' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['compara', 'diff', 'compare', 'diferente', 'confronta'],
  },
  {
    id: 'nav.scan',
    group: 'navigation',
    icon: 'scan',
    label: { ro: 'Deschide Scan & OCR Studio', en: 'Open Scan & OCR Studio', it: 'Apri Scan & OCR Studio' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['scan', 'ocr', 'scansiona', 'scanare', 'recunoastere text', 'pdf cautabil'],
  },
  {
    id: 'nav.printStudio',
    group: 'navigation',
    icon: 'printer',
    label: { ro: 'Deschide Print Studio', en: 'Open Print Studio', it: 'Apri Print Studio' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['print', 'imprimare', 'tipar', 'tiparire', 'stampa', 'imprimanta', 'printer', 'print studio'],
  },
  {
    id: 'nav.designStudio',
    group: 'navigation',
    icon: 'image',
    label: { ro: 'Deschide Design Studio (Flyere & Afișe)', en: 'Open Design Studio (Flyers & Posters)', it: 'Apri Design Studio (Volantini & Poster)' },
    contextLabel: { ro: 'Navigare', en: 'Navigation', it: 'Navigazione' },
    aliases: ['design', 'flyer', 'flyere', 'afis', 'afise', 'poster', 'carte de vizita', 'business card', 'publicitate', 'advertising', 'voucher'],
  },
  {
    id: 'nav.pdf',
    group: 'navigation',
    icon: 'file-text',
    label: { ro: 'Deschide un PDF în Cititor…', en: 'Open PDF in Reader…', it: 'Apri PDF nel Lettore…' },
    contextLabel: { ro: 'Cititor', en: 'Reader', it: 'Lettore' },
    aliases: ['pdf', 'cititor', 'reader', 'lettore'],
  },
  {
    id: 'nav.epub',
    group: 'navigation',
    icon: 'book-open',
    label: { ro: 'Deschide o carte EPUB…', en: 'Open EPUB Book…', it: 'Apri libro EPUB…' },
    contextLabel: { ro: 'Cititor', en: 'Reader', it: 'Lettore' },
    aliases: ['epub', 'ebook', 'carte', 'cititor', 'libro'],
  },
  {
    id: 'tools.fontStudio',
    group: 'navigation',
    icon: 'type',
    label: { ro: 'Deschide Font Studio', en: 'Open Font Studio', it: 'Apri Font Studio' },
    contextLabel: { ro: 'Instrumente', en: 'Tools', it: 'Strumenti' },
    aliases: ['font', 'fonturi', 'tipografie', 'ttf', 'otf', 'font studio'],
  },

  // === Settings, Appearance & Help ===
  {
    id: 'view.mode.pure',
    group: 'settings',
    icon: 'sun',
    label: { ro: 'Aspect: Pure (luminos)', en: 'Appearance: Pure (Light)', it: 'Aspetto: Pure (chiaro)' },
    contextLabel: { ro: 'Aspect', en: 'Appearance', it: 'Aspetto' },
    aliases: ['pure', 'light', 'luminos', 'tema', 'theme', 'chiaro', 'aspect'],
    canExecute: (ctx) => ctx.interfaceMode !== 'pure',
    disabledReason: () => ({ ro: 'Modul Pure este deja activ', en: 'Pure mode is already active', it: 'La modalità Pure è già attiva' }),
  },
  {
    id: 'view.mode.classic',
    group: 'settings',
    icon: 'moon',
    label: { ro: 'Aspect: Classic (întunecat)', en: 'Appearance: Classic (Dark)', it: 'Aspetto: Classic (scuro)' },
    contextLabel: { ro: 'Aspect', en: 'Appearance', it: 'Aspetto' },
    aliases: ['classic', 'dark', 'intunecat', 'tema', 'theme', 'scuro', 'aspect'],
    canExecute: (ctx) => ctx.interfaceMode !== 'classic',
    disabledReason: () => ({ ro: 'Modul Classic este deja activ', en: 'Classic mode is already active', it: 'La modalità Classic è già attiva' }),
  },
  {
    id: 'app.preferences',
    group: 'settings',
    icon: 'settings',
    label: { ro: 'Preferințe Sapira Desk…', en: 'Sapira Desk Settings…', it: 'Impostazioni Sapira Desk…' },
    contextLabel: { ro: 'Setări', en: 'Settings', it: 'Impostazioni' },
    aliases: ['preferinte', 'setari', 'settings', 'limba', 'language', 'impostazioni'],
    acceleratorMac: '⌘,',
    acceleratorOther: 'Ctrl+,',
  },
  {
    id: 'help.shortcuts',
    group: 'settings',
    icon: 'keyboard',
    label: { ro: 'Scurtături de tastatură', en: 'Keyboard Shortcuts', it: 'Scorciatoie da tastiera' },
    contextLabel: { ro: 'Ajutor', en: 'Help', it: 'Aiuto' },
    aliases: ['scurtaturi', 'shortcuts', 'tastatura', 'keyboard', 'scorciatoie', 'ajutor', 'help'],
  },
  {
    id: 'app.about',
    group: 'settings',
    icon: 'info',
    label: { ro: 'Despre Sapira Desk', en: 'About Sapira Desk', it: 'Informazioni su Sapira Desk' },
    contextLabel: { ro: 'Ajutor', en: 'Help', it: 'Aiuto' },
    aliases: ['despre', 'about', 'versiune', 'version', 'informazioni'],
  },
];

// === Optional local history store (IDs + timestamps only, max 30, zero private content) ===
const PALETTE_HISTORY_KEY = 'sapira.desk.palette.history.v1';
const MAX_HISTORY_ENTRIES = 30;

export function loadPaletteHistory(validIds?: Set<string>): PaletteHistoryEntry[] {
  try {
    const raw = localStorage.getItem(PALETTE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: PaletteHistoryEntry[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item.id !== 'string' || typeof item.ts !== 'number') continue;
      if (validIds && !validIds.has(item.id)) continue;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push({ id: item.id, ts: item.ts });
      if (out.length >= MAX_HISTORY_ENTRIES) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function recordPaletteHistory(commandId: string, enabled: boolean, validIds?: Set<string>): PaletteHistoryEntry[] {
  if (!enabled) return [];
  if (validIds && !validIds.has(commandId)) return loadPaletteHistory(validIds);
  const prev = loadPaletteHistory(validIds);
  const next: PaletteHistoryEntry[] = [
    { id: commandId, ts: Date.now() },
    ...prev.filter((e) => e.id !== commandId),
  ].slice(0, MAX_HISTORY_ENTRIES);
  try {
    localStorage.setItem(PALETTE_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearPaletteHistory(): void {
  try {
    localStorage.removeItem(PALETTE_HISTORY_KEY);
  } catch {
    // ignore
  }
}
