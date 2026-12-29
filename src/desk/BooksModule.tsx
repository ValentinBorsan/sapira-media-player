import { BookOverview } from './books/BookOverview';
import { rememberColoring, resumeBook, type Destination, type PublishingSurface } from './books/overviewModel';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlignLeft, Archive, Bold as BoldIcon, BookOpen, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Copy, Download, FileUp, Focus, FolderOpen, ImagePlus, IndentDecrease, IndentIncrease, Info, Italic as ItalicIcon, List, MoreHorizontal, Plus, Ruler, Search, Sparkles, Superscript, Trash2, Underline as UnderlineIcon, X } from 'lucide-react';
import type { SapiraLanguage } from '../utils/i18n';
import type { SapiraInterfaceMode } from '../utils/i18n';
import { tr } from '../utils/i18n';
import { BooksBrand } from './BooksBrand';
import { FONT_FAMILIES } from '../utils/fontLibrary';
import {
  BookConflictError, countBookCharacters, countBookWords, deleteBookProject, duplicateBookProject, exportBookProject,
  getBookProject, importBookProject, isColoringProject, listBookProjects, makeBookProject, saveBookProject,
  LEGACY_SAPIRA_BOOK_PROJECT_EXTENSION, SAPIRA_BOOK_PROJECT_EXTENSION, sanitizeBookHtml, type BookChapter, type BookKind, type BookProjectKind, type ChapterStatus, type ChapterRevisionSnapshot, type ManuscriptBookmark, type RevisionStudioData, type SapiraBookProject,
} from './books/booksStore';
import { BOOK_FORMAT_PRESETS } from './books/bookDesign';
import { makeDefaultColoringDesign } from './books/coloringModel';
import { ColoringStudio } from './books/ColoringStudio';
import { ColoringWorkshop } from './books/ColoringImageWorkshop';
import { ColoringPageComposer } from './books/ColoringPageComposer';
import { ColoringPublishingStudio } from './books/ColoringPublishingStudio';
import { SapiraSelect } from './books/SapiraSelect';
import { createBookmarkAnchor, findLiteralMatches, resolveBookmarkPosition, type TextMatch } from './books/writingTools';
import { FocusOptions, WritingSessionDock, WritingSessionsDashboard } from './books/FocusStudioPanels';
import { RevisionStudio } from './books/RevisionStudio';
import { PublishingStudio } from './books/PublishingStudio';
import { PageLayoutStudio } from './books/PageLayoutStudio';
import { CoverStudio } from './books/CoverStudio';
import { PublishingExportStudio } from './books/PublishingExportStudio';
import type { CoverDesign } from './books/coverDesign';
import type { PublicationDesign } from './books/bookDesign';
import type { BookPageLayoutSettings } from './books/pageLayout';
import { makeChapterSnapshot, type LocalLanguageSuggestion } from './books/revisionTools';
import {
  applySmartTypographyHtml,
  extractChapterFootnotes,
  findBookWideMatches,
  makeFootnoteMarkerHtml,
  replaceBookWideLiteral,
  splitHtmlIntoImportedChapters,
} from './books/manuscriptTools';
import { parseOfficeFile } from '../utils/officeParser';
import { acquireWritingSessionLock, DEFAULT_WRITING_STUDIO_PREFERENCES, makeWritingDelta, type WritingSessionRecord, type WritingStudioData, type WritingStudioPreferences, writingSessionLockIsHeld } from './books/writingSessions';
import type { SapiraBookProjectOpenPayload } from '../types/media';

const StoryStudio = lazy(() => import('./books/StoryStudio'));
type BooksView = 'overview' | 'library' | 'coloring' | 'coloring-workshop' | 'coloring-pages' | 'coloring-cover' | 'coloring-export' | 'manuscript' | 'characters' | 'locations' | 'scenes' | 'timeline' | 'notes' | 'sessions' | 'revisions' | 'publishing';

function BooksPublishingWorkspace({ initialSurface, onDraftChange, project, chapter, draftHtml, language, onDesign, onLayout, onCover, onOpenChapter, onUpdateChapters }: { initialSurface: PublishingSurface; onDraftChange:(dirty:boolean)=>void; project: SapiraBookProject; chapter?: BookChapter; draftHtml: string; language: SapiraLanguage; onDesign: (design: PublicationDesign) => void | Promise<void>; onLayout: (layout: BookPageLayoutSettings) => void; onCover: (design: CoverDesign, assets: Record<string, string>) => void; onOpenChapter: (chapterId?: string) => void; onUpdateChapters: (chapters: BookChapter[]) => void }) {
  const [surface, setSurface] = useState<PublishingSurface>(initialSurface);
  return <section className="desk-books-publishing-workspace">
    <nav className="desk-books-publishing-tabs" aria-label={tr(language, { ro: 'Instrumente de publicare', it: 'Strumenti di pubblicazione', en: 'Publishing tools' })}>
      <button type="button" className={surface === 'design' ? 'is-active' : ''} onClick={() => setSurface('design')}>{tr(language, { ro: 'Book Design', it: 'Book Design', en: 'Book Design' })}</button>
      <button type="button" className={surface === 'layout' ? 'is-active' : ''} onClick={() => setSurface('layout')}>{tr(language, { ro: 'Page Layout', it: 'Page Layout', en: 'Page Layout' })}</button>
      <button type="button" className={surface === 'cover' ? 'is-active' : ''} onClick={() => setSurface('cover')}>{tr(language, { ro: 'Cover Studio', it: 'Cover Studio', en: 'Cover Studio' })}</button>
      <button type="button" className={surface === 'export' ? 'is-active' : ''} onClick={() => setSurface('export')}>{tr(language, { ro: 'Publicare și export', it: 'Pubblicazione ed export', en: 'Publishing & Export' })}</button>
    </nav>
    {surface === 'design' ? <PublishingStudio onDraftChange={onDraftChange} project={project} chapter={chapter} draftHtml={draftHtml} language={language} onApply={async (design) => { await onDesign(design); }} /> : surface === 'layout' ? <PageLayoutStudio project={project} draftChapterId={chapter?.id} draftHtml={draftHtml} language={language} onChange={onLayout} onOpenChapter={onOpenChapter} /> : surface === 'cover' ? <CoverStudio key={project.id} project={project} language={language} onChange={onCover} onGoToDesign={() => setSurface('design')} onGoToExport={() => setSurface('export')} /> : <PublishingExportStudio project={project} draftHtml={draftHtml} activeChapterId={chapter?.id} language={language} onUpdateChapters={onUpdateChapters} />}
  </section>;
}

const KIND_LABELS: Record<BookKind, { ro: string; it: string; en: string }> = {
  novel: { ro: 'Roman', it: 'Romanzo', en: 'Novel' }, novella: { ro: 'Nuvelă', it: 'Novella', en: 'Novella' }, poetry: { ro: 'Poezie', it: 'Poesia', en: 'Poetry' }, biography: { ro: 'Biografie', it: 'Biografia', en: 'Biography' }, children: { ro: 'Carte pentru copii', it: 'Libro per bambini', en: "Children's book" }, essay: { ro: 'Eseu', it: 'Saggio', en: 'Essay' }, education: { ro: 'Carte educațională', it: 'Libro educativo', en: 'Educational book' }, nonfiction: { ro: 'Non-ficțiune', it: 'Saggistica', en: 'Non-fiction' }, free: { ro: 'Proiect liber', it: 'Progetto libero', en: 'Free project' },
};
const STATUS_LABELS: Record<ChapterStatus, { ro: string; it: string; en: string }> = {
  draft: { ro: 'Schiță', it: 'Bozza', en: 'Draft' }, writing: { ro: 'În lucru', it: 'In corso', en: 'Writing' }, review: { ro: 'În revizuire', it: 'In revisione', en: 'In review' }, complete: { ro: 'Finalizat', it: 'Completato', en: 'Complete' },
};
const newId = () => crypto.randomUUID();
const manuscriptLanguageForUi: Record<SapiraLanguage, string> = {
  ro: 'Română', en: 'English', it: 'Italiano', fr: 'Français', es: 'Español', de: 'Deutsch', ar: 'العربية',
};
const wordCount = (chapter: BookChapter) => countBookWords(chapter.html);
const download = (blob: Blob, name: string) => { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1200); };
interface BookTextPoint { node: Text; offset: number }
interface BookTextIndex { text: string; starts: BookTextPoint[]; ends: BookTextPoint[] }
const BOOK_BLOCKS = new Set(['ADDRESS', 'ARTICLE', 'BLOCKQUOTE', 'DIV', 'H1', 'H2', 'H3', 'H4', 'LI', 'OL', 'P', 'PRE', 'SECTION', 'UL']);
function indexBookText(root: Node): BookTextIndex {
  const chars: string[] = [];
  const starts: BookTextPoint[] = [];
  const ends: BookTextPoint[] = [];
  let previous: BookTextPoint | null = null;
  const separator = (next?: BookTextPoint) => {
    if (!chars.length || chars[chars.length - 1] === '\n') return;
    chars.push('\n'); starts.push(previous || next!); ends.push(next || previous!);
  };
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node as Text;
      if (!text.data) return;
      for (let offset = 0; offset < text.data.length; offset++) {
        chars.push(text.data[offset]); starts.push({ node: text, offset }); ends.push({ node: text, offset: offset + 1 });
      }
      previous = { node: text, offset: text.data.length };
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    const element = node.nodeType === Node.ELEMENT_NODE ? node as HTMLElement : null;
    if (element && (['SCRIPT', 'STYLE', 'TEMPLATE'].includes(element.tagName) || element.hidden || element.getAttribute('aria-hidden') === 'true' || /(?:^|;)\s*display\s*:\s*none\s*(?:;|$)/i.test(element.getAttribute('style') || ''))) return;
    if (element?.tagName === 'BR') { separator(); return; }
    const block = element && BOOK_BLOCKS.has(element.tagName);
    if (block && chars.length) separator();
    node.childNodes.forEach(visit);
    if (block && chars.length) separator();
  };
  visit(root);
  while (chars[chars.length - 1] === '\n') { chars.pop(); starts.pop(); ends.pop(); }
  return { text: chars.join(''), starts, ends };
}
function indexBookHtml(html: string): BookTextIndex {
  const template = document.createElement('template');
  template.innerHTML = html;
  return indexBookText(template.content);
}
function rangeForBookMatch(index: BookTextIndex, match: TextMatch): Range | null {
  if (match.start < 0 || match.end <= match.start || match.end > index.text.length) return null;
  const start = index.starts[match.start]; const end = index.ends[match.end - 1];
  if (!start || !end) return null;
  const range = document.createRange(); range.setStart(start.node, start.offset); range.setEnd(end.node, end.offset); return range;
}
function rangeAtBookPosition(index: BookTextIndex, position: number, root?: Node): Range | null {
  if (!index.text.length || !index.starts.length) {
    if (!root) return null;
    const emptyRange = document.createRange(); emptyRange.setStart(root, 0); emptyRange.collapse(true); return emptyRange;
  }
  const safe = Math.max(0, Math.min(index.text.length, position));
  const point = safe === index.text.length ? index.ends[safe - 1] : index.starts[safe];
  if (!point) return null;
  const range = document.createRange(); range.setStart(point.node, point.offset); range.collapse(true); return range;
}
function bookTextOffset(index: BookTextIndex, node: Node, offset: number): number {
  for (let position = 0; position < index.text.length; position++) {
    const start = index.starts[position]; const end = index.ends[position];
    if (start?.node === node && start.offset === offset) return position;
    if (end?.node === node && end.offset === offset) return position + 1;
  }
  return index.text.length;
}
interface NavigatorResult extends TextMatch { chapterId: string; matchInChapter: number; excerpt: string }

function ManuscriptNavigator({ language, project, query, onQuery, scope, onScope, caseSensitive, onCaseSensitive, results, indexing, selected, onSelect, onStep, onReplace }: {
  language: SapiraLanguage; project: SapiraBookProject; query: string; onQuery: (value: string) => void;
  scope: 'chapter' | 'book'; onScope: (value: 'chapter' | 'book') => void; caseSensitive: boolean; onCaseSensitive: (value: boolean) => void;
  results: NavigatorResult[]; indexing: boolean; selected: number; onSelect: (index: number) => void; onStep: (delta: number) => void; onReplace: () => void;
}) {
  return <aside className="desk-books-navigator-panel" aria-label={tr(language, { ro: 'Navigator manuscris', it: 'Navigatore manoscritto', en: 'Manuscript navigator' })}>
    <div className="desk-books-pane-head"><strong>{tr(language, { ro: 'Navigator', it: 'Navigatore', en: 'Navigator' })}</strong><span>{indexing ? tr(language, { ro: 'Indexare…', it: 'Indicizzazione…', en: 'Indexing…' }) : results.length.toLocaleString(language)}</span></div>
    <label className="desk-books-search-field"><Search size={15} /><input aria-label={tr(language, { ro: 'Caută în manuscris', it: 'Cerca nel manoscritto', en: 'Search manuscript' })} value={query} onChange={(event) => onQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && results.length) { event.preventDefault(); onStep(event.shiftKey ? -1 : 1); } }} placeholder={tr(language, { ro: 'Caută în manuscris…', it: 'Cerca nel manoscritto…', en: 'Search manuscript…' })} /></label>
    <div className="desk-books-navigator-options"><div className="desk-books-nav-scope"><span>{tr(language, { ro: 'Caută în', it: 'Cerca in', en: 'Search in' })}</span><SapiraSelect className="is-auto is-compact" value={scope} ariaLabel={tr(language, { ro: 'Caută în', it: 'Cerca in', en: 'Search in' })} options={[{ value: 'book', label: tr(language, { ro: 'Toată cartea', it: 'Tutto il libro', en: 'Entire book' }) }, { value: 'chapter', label: tr(language, { ro: 'Capitolul activ', it: 'Capitolo attivo', en: 'Current chapter' }) }]} onChange={(v) => onScope(v as 'chapter' | 'book')} /></div><label className="desk-books-check"><input type="checkbox" checked={caseSensitive} onChange={(event) => onCaseSensitive(event.target.checked)} />{tr(language, { ro: 'Majuscule', it: 'Maiuscole', en: 'Case sensitive' })}</label></div>
    <div className="desk-books-result-actions"><button className="sp-btn is-sm" disabled={!results.length} onClick={() => onStep(-1)}>{tr(language, { ro: 'Anterior', it: 'Precedente', en: 'Previous' })}</button><span>{results.length ? `${Math.min(selected + 1, results.length)} / ${results.length}` : '0'}</span><button className="sp-btn is-sm" disabled={!results.length} onClick={() => onStep(1)}>{tr(language, { ro: 'Următor', it: 'Successivo', en: 'Next' })}</button></div>
    <div className="desk-books-navigator-results" role="list" aria-live="polite">{results.length ? results.slice(0, 250).map((result, index) => {
      const chapter = project.chapters.find((item) => item.id === result.chapterId);
      return <button type="button" role="listitem" key={`${result.chapterId}:${result.start}:${index}`} className={`desk-books-search-result ${selected === index ? 'is-active' : ''}`} onClick={() => onSelect(index)}><strong>{chapter?.title || tr(language, { ro: 'Capitol eliminat', it: 'Capitolo rimosso', en: 'Removed chapter' })}</strong><span>{result.excerpt}</span></button>;
    }) : <p className="desk-books-inspector-hint">{query ? tr(language, { ro: 'Nu au fost găsite rezultate.', it: 'Nessun risultato.', en: 'No matches found.' }) : tr(language, { ro: 'Scrie un termen pentru a căuta în textul real al manuscrisului.', it: 'Inserisci un termine per cercare nel testo del manoscritto.', en: 'Enter a term to search the manuscript text.' })}</p>}{results.length > 250 && <p className="desk-books-inspector-hint">{tr(language, { ro: 'Sunt afișate primele 250 de rezultate.', it: 'Sono mostrati i primi 250 risultati.', en: 'Showing the first 250 results.' })}</p>}</div>
    <button className="sp-btn is-sm" disabled={!query || !results.length} onClick={onReplace}>{tr(language, { ro: 'Previzualizează înlocuirea', it: 'Anteprima sostituzione', en: 'Preview replacement' })}</button>
  </aside>;
}

function ManuscriptBookmarksPanel({ language, project, chapterId, selectedId, onNavigate, onRename, onRemove, onReanchor, onChapter }: {
  language: SapiraLanguage; project: SapiraBookProject; chapterId: string; selectedId: string; onNavigate: (bookmark: ManuscriptBookmark) => void;
  onRename: (id: string, label: string) => void; onRemove: (id: string) => void; onReanchor: (bookmark: ManuscriptBookmark) => void; onChapter: (id: string) => void;
}) {
  const bookmarks = project.manuscriptBookmarks || [];
  return <aside className="desk-books-bookmark-panel" aria-label={tr(language, { ro: 'Capitole și marcaje', it: 'Capitoli e segnalibri', en: 'Chapters and bookmarks' })}>
    <div className="desk-books-pane-head"><strong>{tr(language, { ro: 'Capitole', it: 'Capitoli', en: 'Chapters' })}</strong><span>{project.chapters.length}</span></div>
    <div className="desk-books-nav-chapters">{project.chapters.map((chapter, index) => <button key={chapter.id} className={chapter.id === chapterId ? 'is-active' : ''} onClick={() => onChapter(chapter.id)}><small>{String(index + 1).padStart(2, '0')}</small><span>{chapter.title}</span><em>{wordCount(chapter).toLocaleString(language)}</em></button>)}</div>
    <div className="desk-books-pane-head desk-books-bookmark-heading"><strong>{tr(language, { ro: 'Marcaje', it: 'Segnalibri', en: 'Bookmarks' })}</strong><span>{bookmarks.length}</span></div>
    <div className="desk-books-bookmark-list">{bookmarks.length ? bookmarks.map((bookmark) => <article key={bookmark.id} className={`desk-books-bookmark ${selectedId === bookmark.id ? 'is-active' : ''}`}><button className="desk-books-bookmark-open" onClick={() => onNavigate(bookmark)} disabled={!project.chapters.some((chapter) => chapter.id === bookmark.chapterId)} title={!project.chapters.some((chapter) => chapter.id === bookmark.chapterId) ? tr(language, { ro: 'Capitolul acestui marcaj nu mai există.', it: 'Il capitolo di questo segnalibro non esiste più.', en: 'This bookmark’s chapter no longer exists.' }) : undefined}><Bookmark size={14} /><span>{bookmark.label}</span></button><input aria-label={tr(language, { ro: 'Numele marcajului', it: 'Nome segnalibro', en: 'Bookmark name' })} value={bookmark.label} onChange={(event) => onRename(bookmark.id, event.target.value)} /><div><button className="sp-btn is-sm" onClick={() => onReanchor(bookmark)} disabled={chapterId !== bookmark.chapterId}>{tr(language, { ro: 'Reancorează', it: 'Riancora', en: 'Re-anchor' })}</button><button className="sp-btn is-sm" onClick={() => onRemove(bookmark.id)}>{tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Remove' })}</button></div></article>) : <p className="desk-books-inspector-hint">{tr(language, { ro: 'Selectează textul sau poziționează cursorul și folosește Marcaj.', it: 'Seleziona il testo o posiziona il cursore e usa Segnalibro.', en: 'Select text or place the cursor, then use Bookmark.' })}</p>}</div>
  </aside>;
}

function StoryInspector({ project, chapter, language, tab, onTab, onChapterChange, onTargetChange, chapterWords, totalWords, onOpenStory }: {
  project: SapiraBookProject;
  chapter: BookChapter | null;
  language: SapiraLanguage;
  tab: 'chapter' | 'characters' | 'locations' | 'scenes' | 'notes';
  onTab: (tab: 'chapter' | 'characters' | 'locations' | 'scenes' | 'notes') => void;
  onChapterChange: (patch: Partial<BookChapter>) => void;
  onTargetChange: (value: number | undefined) => void;
  chapterWords: number;
  totalWords: number;
  onOpenStory: (view: Exclude<BooksView, 'library' | 'manuscript'>, entityId?: string) => void;
}) {
  const story = project.story;
  const chapterId = chapter?.id;
  const relatedScenes = story.scenes.filter((item) => item.chapterId === chapterId && !item.archived);
  const sceneIds = new Set(relatedScenes.map((item) => item.id));
  const characterIds = new Set([...story.characters.filter((item) => item.chapterIds.includes(chapterId || '')).map((item) => item.id), ...relatedScenes.flatMap((item) => item.characterIds)]);
  const locationIds = new Set([...relatedScenes.map((item) => item.locationId).filter(Boolean), ...story.characters.filter((item) => characterIds.has(item.id)).flatMap((item) => item.locationIds)]);
  const eventIds = new Set(story.events.filter((item) => item.chapterId === chapterId || Boolean(item.sceneId && sceneIds.has(item.sceneId))).map((item) => item.id));
  const tabs: Array<['chapter' | 'characters' | 'locations' | 'scenes' | 'notes', string]> = [
    ['chapter', tr(language, { ro: 'Capitol', it: 'Capitolo', en: 'Chapter' })], ['characters', tr(language, { ro: 'Personaje', it: 'Personaggi', en: 'Characters' })], ['locations', tr(language, { ro: 'Locații', it: 'Luoghi', en: 'Locations' })], ['scenes', tr(language, { ro: 'Scene', it: 'Scene', en: 'Scenes' })], ['notes', tr(language, { ro: 'Notițe', it: 'Note', en: 'Notes' })],
  ];
  const connectedNotes = story.notes.filter((note) => note.references.some((ref) => ref.type === 'chapter' && ref.id === chapterId || ref.type === 'scene' && sceneIds.has(ref.id) || ref.type === 'character' && characterIds.has(ref.id) || ref.type === 'location' && locationIds.has(ref.id) || ref.type === 'event' && eventIds.has(ref.id)));
  const entries = tab === 'characters' ? story.characters.filter((item) => characterIds.has(item.id) && !item.archived).map((item) => [item.id, item.name, 'characters'] as const)
    : tab === 'locations' ? story.locations.filter((item) => locationIds.has(item.id) && !item.archived).map((item) => [item.id, item.name, 'locations'] as const)
      : tab === 'scenes' ? relatedScenes.map((item) => [item.id, item.title, 'scenes'] as const)
        : tab === 'notes' ? connectedNotes.map((item) => [item.id, item.title, 'notes'] as const) : [];
  return <aside className="desk-books-inspector"><nav className="desk-books-inspector-tabs" aria-label={tr(language, { ro: 'Story Inspector', it: 'Story Inspector', en: 'Story Inspector' })}>{tabs.map(([key, label]) => <button key={key} type="button" className={tab === key ? 'is-active' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => onTab(key)}>{label}</button>)}</nav>
    {tab === 'chapter' && chapter && <><label>{tr(language, { ro: 'Titlu', it: 'Titolo', en: 'Title' })}<input value={chapter.title} onChange={(event) => onChapterChange({ title: event.target.value })} /></label><div className="desk-books-inspector-field"><span>{tr(language, { ro: 'Stare', it: 'Stato', en: 'Status' })}</span><div className="desk-books-status-pills" role="radiogroup" aria-label={tr(language, { ro: 'Stare', it: 'Stato', en: 'Status' })}>{(['draft', 'writing', 'review', 'complete'] as ChapterStatus[]).map((status) => <button key={status} type="button" role="radio" aria-checked={chapter.status === status} className={chapter.status === status ? 'is-active' : ''} onClick={() => onChapterChange({ status })}>{chapter.status === status && <Check size={12} />}{tr(language, STATUS_LABELS[status])}</button>)}</div></div><div className="desk-books-stat"><span>{tr(language, { ro: 'Cuvinte capitol', it: 'Parole capitolo', en: 'Chapter words' })}</span><b>{chapterWords.toLocaleString(language)}</b></div><label>{tr(language, { ro: 'Obiectiv carte', it: 'Obiettivo libro', en: 'Book goal' })}<input type="number" min="1" value={project.targetWords || ''} onChange={(event) => onTargetChange(event.target.value ? Number(event.target.value) : undefined)} /></label><div className="desk-books-goal"><span style={{ width: `${project.targetWords ? Math.min(100, totalWords / project.targetWords * 100) : 0}%` }} /></div><div className="desk-books-stat"><span>{totalWords.toLocaleString(language)} / {project.targetWords ? project.targetWords.toLocaleString(language) : '—'}</span><b>{project.targetWords ? `${Math.min(100, Math.round(totalWords / project.targetWords * 100))}%` : '—'}</b></div><label>{tr(language, { ro: 'Rezumat', it: 'Riepilogo', en: 'Summary' })}<textarea rows={4} value={chapter.summary} onChange={(event) => onChapterChange({ summary: event.target.value })} /></label><label>{tr(language, { ro: 'Notițe', it: 'Note', en: 'Notes' })}<textarea rows={6} value={chapter.notes} onChange={(event) => onChapterChange({ notes: event.target.value })} /></label></>}
    {tab !== 'chapter' && <><p className="desk-books-inspector-hint">{tr(language, { ro: 'Elementele conectate la capitolul activ.', it: 'Elementi collegati al capitolo attivo.', en: 'Items linked to the active chapter.' })}</p>{entries.length ? entries.map(([entityId, title, view]) => <button type="button" className="desk-books-inspector-link" key={entityId} onClick={() => onOpenStory(view, entityId)}>{title || '—'}<span>↗</span></button>) : <p className="desk-books-inspector-hint">{tr(language, { ro: 'Încă nu există elemente asociate.', it: 'Nessun elemento collegato per ora.', en: 'No linked items yet.' })}</p>}<button type="button" className="sp-btn is-sm" onClick={() => onOpenStory(tab === 'notes' ? 'notes' : tab)}>{tr(language, { ro: 'Deschide secțiunea', it: 'Apri sezione', en: 'Open section' })}</button></>}
  </aside>;
}

export function BooksModule({ open, language, interfaceMode, pendingOpenFile, onPendingOpenFileConsumed }: { open: boolean; language: SapiraLanguage; interfaceMode: SapiraInterfaceMode; pendingOpenFile?: SapiraBookProjectOpenPayload | null; onPendingOpenFileConsumed?: () => void }) {
  const [projects, setProjects] = useState<SapiraBookProject[]>([]);
  const [active, setActive] = useState<SapiraBookProject | null>(null);
  const [activeChapterId, setActiveChapterId] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'recent' | 'title'>('recent');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'error' | 'conflict'>('saved');
  const [conflict, setConflict] = useState<SapiraBookProject | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<'chapter' | 'characters' | 'locations' | 'scenes' | 'notes'>('chapter');
  const [studioSelection, setStudioSelection] = useState<string | undefined>();
  const [editorResetKey, setEditorResetKey] = useState(0);
  const [focus, setFocus] = useState(false);
  const [focusOptionsOpen, setFocusOptionsOpen] = useState(false);
  const [focusPreferences, setFocusPreferences] = useState<WritingStudioPreferences>(() => {
    try { const saved = localStorage.getItem('sapira.books.focus-preferences.v1'); return saved ? { ...DEFAULT_WRITING_STUDIO_PREFERENCES, ...JSON.parse(saved) } : DEFAULT_WRITING_STUDIO_PREFERENCES; }
    catch { return DEFAULT_WRITING_STUDIO_PREFERENCES; }
  });
  const [workspaceView, setWorkspaceView] = useState<BooksView>('library');
  const [pendingLanguageSelection, setPendingLanguageSelection] = useState<{ suggestion: LocalLanguageSuggestion; apply: boolean } | null>(null);
  const [newProjectKind, setNewProjectKind] = useState<BookProjectKind>('literary');
  const [newColoringPreset, setNewColoringPreset] = useState('a4');
  const [newColoringOrientation, setNewColoringOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [libraryKindFilter, setLibraryKindFilter] = useState<'all' | 'literary' | 'coloring'>('all');
  const [publishingSurface, setPublishingSurface] = useState<PublishingSurface>('design');
  const [studioDraft, setStudioDraft] = useState(false);
  const [libraryMaterialId, setLibraryMaterialId] = useState<string>();
  const [managementBusy, setManagementBusy] = useState(false);
  const [managementNotice, setManagementNotice] = useState('');
  const [publicationPage, setPublicationPage] = useState<string>();
  const [workshopMaterialId, setWorkshopMaterialId] = useState<string | undefined>(undefined);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newGenre, setNewGenre] = useState<BookKind>('novel');
  const [newLanguage, setNewLanguage] = useState(() => manuscriptLanguageForUi[language]);
  const [newTarget, setNewTarget] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [findText, setFindText] = useState('');
  const [writingMode, setWritingMode] = useState<'editor' | 'navigator'>('editor');
  const [searchScope, setSearchScope] = useState<'chapter' | 'book'>('book');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [searchResults, setSearchResults] = useState<NavigatorResult[]>([]);
  const [searchIndexing, setSearchIndexing] = useState(false);
  const [selectedResult, setSelectedResult] = useState(0);
  const [showReplacePreview, setShowReplacePreview] = useState(false);
  const [selectedBookmarkId, setSelectedBookmarkId] = useState('');
  const [searchIndexRevision, setSearchIndexRevision] = useState(0);
  const [dragChapterId, setDragChapterId] = useState<string | null>(null);
  const [collapsedChapterIds, setCollapsedChapterIds] = useState<string[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [coverDataUrl, setCoverDataUrl] = useState('');
  const [draftWordCount, setDraftWordCount] = useState<number | null>(null);
  const [draftCharacterCount, setDraftCharacterCount] = useState<number | null>(null);
  const [zoom, setZoom] = useState(100);
  const [pageView, setPageView] = useState(true);
  const [showRuler, setShowRuler] = useState(true);
  const [lineHeight, setLineHeight] = useState('1.7');
  const [bookFontSize, setBookFontSize] = useState(12);
  const [customBookFontSize, setCustomBookFontSize] = useState('');
  const [showFontSizeMenu, setShowFontSizeMenu] = useState(false);
  const [bookFontFamily, setBookFontFamily] = useState('Georgia');
  const [paragraphStyle, setParagraphStyle] = useState<'p' | 'h2'>('p');
  const [writingDropdown, setWritingDropdown] = useState<'paragraph' | 'alignment' | 'lists' | null>(null);
  const [formatState, setFormatState] = useState({ bold: false, italic: false, underline: false, boldMixed: false, italicMixed: false, underlineMixed: false });
  const [moreToolsOpen, setMoreToolsOpen] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);
  const manuscriptImportRef = useRef<HTMLInputElement | null>(null);
  const [replaceScope, setReplaceScope] = useState<'chapter' | 'book'>('chapter');
  const imageRef = useRef<HTMLInputElement | null>(null);
  const replaceImageRef = useRef<HTMLInputElement | null>(null);
  const selectedImageRef = useRef<HTMLImageElement | null>(null);
  const [selectedImageMeta, setSelectedImageMeta] = useState<{ widthPct: number; align: 'left' | 'center' | 'right'; alt: string; isNonPdfFormat: boolean } | null>(null);
  useEffect(() => {
    if (selectedImageRef.current) {
      selectedImageRef.current.removeAttribute('data-books-selected');
      selectedImageRef.current = null;
    }
    setSelectedImageMeta(null);
  }, [activeChapterId, workspaceView]);
  const editorViewRef = useRef<HTMLDivElement | null>(null);
  const bookPageWrapRef = useRef<HTMLDivElement | null>(null);
  const bookPageSheetRef = useRef<HTMLElement | null>(null);
  const BOOKS_PAGE_HEIGHT_PX = 960;
  const [bookPageCount, setBookPageCount] = useState(1);
  const [bookCurrentPage, setBookCurrentPage] = useState(1);
  const [bookPageJumpInput, setBookPageJumpInput] = useState('1');

  const recomputeBookPagination = useCallback(() => {
    const editor = editorViewRef.current;
    if (!editor) return;
    const contentH = editor.scrollHeight + 260;
    const heightPages = Math.max(1, Math.ceil(contentH / BOOKS_PAGE_HEIGHT_PX));
    const manualBreakPages = editor.querySelectorAll('.desk-page-break').length + 1;
    const total = Math.max(heightPages, manualBreakPages);
    setBookPageCount((prev) => (prev === total ? prev : total));
    setBookCurrentPage((prev) => {
      const clamped = Math.max(1, Math.min(total, prev));
      if (clamped !== prev) setBookPageJumpInput(String(clamped));
      return clamped;
    });
  }, []);

  const syncBookPageFromCaret = useCallback(() => {
    const sheet = bookPageSheetRef.current;
    if (!sheet || !pageView) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!editorViewRef.current?.contains(range.startContainer)) return;
    const rect = range.getBoundingClientRect();
    const sheetRect = sheet.getBoundingClientRect();
    if (rect.height === 0 && rect.top === 0) return;
    const relY = (rect.top - sheetRect.top) / Math.max(0.2, zoom / 100);
    const p = Math.max(1, Math.min(bookPageCount, Math.floor(Math.max(0, relY) / BOOKS_PAGE_HEIGHT_PX) + 1));
    setBookCurrentPage(p);
    setBookPageJumpInput(String(p));
  }, [bookPageCount, pageView, zoom]);

  const handleBookStageScroll = useCallback(() => {
    const wrap = bookPageWrapRef.current;
    if (!wrap || !pageView) return;
    const scaledPageH = BOOKS_PAGE_HEIGHT_PX * (zoom / 100);
    const p = Math.max(1, Math.min(bookPageCount, Math.floor((wrap.scrollTop + scaledPageH * 0.35) / Math.max(1, scaledPageH)) + 1));
    setBookCurrentPage(p);
    setBookPageJumpInput(String(p));
  }, [bookPageCount, pageView, zoom]);

  const goToBookPage = useCallback((target: number) => {
    const clamped = Math.max(1, Math.min(bookPageCount, Math.round(target)));
    setBookCurrentPage(clamped);
    setBookPageJumpInput(String(clamped));
    const wrap = bookPageWrapRef.current;
    const editor = editorViewRef.current;
    if (!wrap) return;
    const breaks = editor ? Array.from(editor.querySelectorAll<HTMLElement>('.desk-page-break')) : [];
    if (clamped > 1 && breaks[clamped - 2]) {
      breaks[clamped - 2].scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    wrap.scrollTo({ top: (clamped - 1) * BOOKS_PAGE_HEIGHT_PX * (zoom / 100), behavior: 'smooth' });
  }, [bookPageCount, zoom]);

  useEffect(() => {
    if (workspaceView !== 'manuscript') return;
    recomputeBookPagination();
    const editor = editorViewRef.current;
    if (!editor || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => recomputeBookPagination());
    obs.observe(editor);
    return () => obs.disconnect();
  }, [recomputeBookPagination, active?.id, activeChapterId, workspaceView, pageView]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const moreToolsRef = useRef<HTMLDivElement | null>(null);
  const fontSizeMenuRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const writingSessionLockRef = useRef<Awaited<ReturnType<typeof acquireWritingSessionLock>>>(null);
  const sessionMonoStartRef = useRef<number | null>(null);
  const pendingWritingDeltasRef = useRef<ReturnType<typeof makeWritingDelta>[]>([]);
  const compositionStartHtmlRef = useRef<string | null>(null);
  const manualScrollUntilRef = useRef(0);
  const saveTimer = useRef<number | null>(null);
  const draftCountTimer = useRef<number | null>(null);
  const searchIndexTimer = useRef<number | null>(null);
  const searchQueryTimer = useRef<number | null>(null);
  const saveInFlightRef = useRef<Promise<boolean> | null>(null);
  const editorDraftRef = useRef<{ chapterId: string; html: string } | null>(null);
  const editSerialRef = useRef(0);
  const bookSelectionRef = useRef<Range | null>(null);
  const chapterSelectionRef = useRef(new Map<string, { start: number; end: number }>());
  const searchIndexesRef = useRef(new Map<string, BookTextIndex>());
  const activeRef = useRef<SapiraBookProject | null>(null);
  const saveStateRef = useRef(saveState);
  activeRef.current = active;
  saveStateRef.current = saveState;
  const saveStatus = (next: typeof saveState) => { saveStateRef.current = next; setSaveState(next); };

  const chapterIdentityKey = active?.chapters.map((chapter) => chapter.id).join('|') || '';
  useEffect(() => {
    searchIndexesRef.current = new Map((active?.chapters || []).map((chapter) => [chapter.id, indexBookHtml(chapter.html)]));
    setSearchIndexRevision((current) => current + 1);
  }, [active?.id, chapterIdentityKey]);

  useEffect(() => {
    if (searchQueryTimer.current) window.clearTimeout(searchQueryTimer.current);
    if (!active || !findText.trim()) { setSearchResults([]); setSearchIndexing(false); setSelectedResult(0); return; }
    setSearchIndexing(true);
    let cancelled = false;
    searchQueryTimer.current = window.setTimeout(() => {
      const chapters = searchScope === 'chapter' ? active.chapters.filter((chapter) => chapter.id === activeChapterId) : active.chapters;
      const results: NavigatorResult[] = [];
      for (const chapter of chapters) {
        const index = searchIndexesRef.current.get(chapter.id) || indexBookHtml(chapter.html);
        const matches = findLiteralMatches(index.text, findText, caseSensitive);
        matches.forEach((match, matchInChapter) => {
          const before = index.text.slice(Math.max(0, match.start - 42), match.start);
          const after = index.text.slice(match.end, Math.min(index.text.length, match.end + 42));
          results.push({ ...match, chapterId: chapter.id, matchInChapter, excerpt: `${before}${index.text.slice(match.start, match.end)}${after}`.replace(/\n+/g, ' ').trim() });
        });
      }
      if (!cancelled) { setSearchResults(results); setSelectedResult((current) => Math.min(current, Math.max(0, results.length - 1))); setSearchIndexing(false); }
    }, 180);
    return () => { cancelled = true; if (searchQueryTimer.current) window.clearTimeout(searchQueryTimer.current); };
  }, [active?.id, active?.chapters, activeChapterId, caseSensitive, findText, searchScope, searchIndexRevision]);

  useEffect(() => {
    const registry = (window.CSS as unknown as { highlights?: { set: (name: string, value: unknown) => void; delete: (name: string) => void } }).highlights;
    if (!registry) return;
    registry.delete('sapira-books-search'); registry.delete('sapira-books-search-current');
    const editor = editorViewRef.current;
    if (!editor || writingMode !== 'navigator' || !findText || !searchResults.length) return;
    const index = indexBookText(editor);
    const matches = findLiteralMatches(index.text, findText, caseSensitive);
    const HighlightCtor = (window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    if (!HighlightCtor) return;
    const ranges = matches.map((match) => rangeForBookMatch(index, match)).filter((range): range is Range => Boolean(range));
    if (ranges.length) registry.set('sapira-books-search', new HighlightCtor(...ranges));
    const result = searchResults[selectedResult];
    if (result?.chapterId === activeChapterId) {
      const current = ranges[result.matchInChapter];
      if (current) registry.set('sapira-books-search-current', new HighlightCtor(current));
    }
    return () => { registry.delete('sapira-books-search'); registry.delete('sapira-books-search-current'); };
  }, [activeChapterId, caseSensitive, findText, searchIndexRevision, searchResults, selectedResult, writingMode]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setProjects(await listBookProjects(true)); setError(''); }
    catch { setError(tr(language, { ro: 'Biblioteca locală nu poate fi deschisă. Verifică spațiul disponibil și permisiunea de stocare.', it: 'Impossibile aprire la libreria locale. Controlla lo spazio disponibile e i permessi di archiviazione.', en: 'The local library could not be opened. Check available storage and storage permissions.' })); }
    finally { setLoading(false); }
  }, [language]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    try { localStorage.setItem('sapira.books.focus-preferences.v1', JSON.stringify(focusPreferences)); } catch { /* optional local UI preference */ }
  }, [focusPreferences]);

  const persist = useCallback((snapshot?: SapiraBookProject): Promise<boolean> => {
    if (saveInFlightRef.current) return saveInFlightRef.current;
    const operation = (async () => {
    const project = snapshot || activeRef.current;
    if (!project) return false;
    saveStatus('saving');
    try {
      const sequence = editSerialRef.current;
      const pending = editorDraftRef.current;
      const snapshotData = pending && pending.chapterId
        ? { ...project, chapters: project.chapters.map((chapter) => chapter.id === pending.chapterId ? { ...chapter, html: pending.html, updatedAt: Date.now() } : chapter) }
        : project;
      const stagedDeltas = pendingWritingDeltasRef.current.slice();
      let saveSnapshot = snapshotData;
      if (stagedDeltas.length && snapshotData.writingStudio) {
        const bySession = new Map<string, ReturnType<typeof makeWritingDelta>[]>();
        for (const delta of stagedDeltas) {
          const running = snapshotData.writingStudio.sessions.find((session) => session.status === 'running' && writingSessionLockRef.current);
          if (running) bySession.set(running.id, [...(bySession.get(running.id) || []), delta]);
        }
        if (bySession.size) saveSnapshot = { ...snapshotData, writingStudio: { ...snapshotData.writingStudio, sessions: snapshotData.writingStudio.sessions.map((session) => ({ ...session, deltas: [...session.deltas, ...(bySession.get(session.id) || []).filter((delta) => !session.deltas.some((item) => item.id === delta.id))] })) } };
      }
      const saved = await saveBookProject(saveSnapshot, project.revision);
      if (stagedDeltas.length) {
        const included = new Set(stagedDeltas.map((delta) => delta.id));
        pendingWritingDeltasRef.current = pendingWritingDeltasRef.current.filter((delta) => !included.has(delta.id));
      }
      if (editSerialRef.current !== sequence) {
        const latest = activeRef.current;
        if (latest?.id === saved.id) {
          const next = { ...latest, revision: saved.revision, writingStudio: saved.writingStudio };
          activeRef.current = next;
          setActive(next);
        }
        setProjects((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
        saveStatus('dirty');
        return false;
      }
      if (pending && editorDraftRef.current === pending) editorDraftRef.current = null;
      activeRef.current = saved;
      setActive((current) => current?.id === saved.id ? saved : current);
      setProjects((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setConflict(null);
      saveStatus('saved');
      return true;
    } catch (reason) {
      if (reason instanceof BookConflictError) {
        setConflict(reason.current);
        saveStatus('conflict');
      } else {
        saveStatus('error');
        setError(tr(language, { ro: 'Eroare la salvarea manuscrisului. Modificările curente sunt păstrate în editor; verifică spațiul local.', it: 'Errore nel salvataggio del manoscritto. Le modifiche correnti sono mantenute nell’editor; controlla lo spazio locale.', en: 'Could not save the manuscript. Current edits remain in the editor; check local storage space.' }));
      }
      return false;
    }
    })();
    saveInFlightRef.current = operation;
    void operation.then(() => { if (saveInFlightRef.current === operation) saveInFlightRef.current = null; }, () => { if (saveInFlightRef.current === operation) saveInFlightRef.current = null; });
    return operation;
  }, [language]);

  const flushActiveProject = async (project: SapiraBookProject): Promise<SapiraBookProject | null> => {
    if (activeRef.current?.id !== project.id) return project;
    if (saveTimer.current) { window.clearTimeout(saveTimer.current); saveTimer.current = null; }
    for (let attempt = 0; attempt < 4; attempt++) {
      const current = activeRef.current;
      if (!current) return null;
      if (saveStateRef.current === 'saved') return current;
      if (saveStateRef.current === 'error' || saveStateRef.current === 'conflict') return null;
      const completed = await persist(current);
      if (completed) return activeRef.current;
      if (saveStateRef.current !== 'dirty') return null;
    }
    return null;
  };

  const commitWritingStudioData = async (writingStudio: WritingStudioData): Promise<boolean> => {
    let current = activeRef.current;
    if (!current) return false;
    if (saveStateRef.current !== 'saved') {
      if (!await flushActiveProject(current)) return false;
      current = activeRef.current;
    }
    if (!current) return false;
    const sequence = editSerialRef.current;
    const pending = editorDraftRef.current;
    const snapshot = pending?.chapterId ? { ...current, chapters: current.chapters.map((chapter) => chapter.id === pending.chapterId ? { ...chapter, html: pending.html, updatedAt: Date.now() } : chapter), writingStudio } : { ...current, writingStudio };
    try {
      const saved = await saveBookProject(snapshot, current.revision);
      if (editSerialRef.current !== sequence) {
        const latest = activeRef.current;
        if (latest?.id === saved.id) { const next = { ...latest, revision: saved.revision, writingStudio: saved.writingStudio }; activeRef.current = next; setActive(next); }
        saveStatus('dirty');
        return false;
      }
      if (pending && editorDraftRef.current === pending) editorDraftRef.current = null;
      activeRef.current = saved; setActive(saved); setProjects((items) => [saved, ...items.filter((item) => item.id !== saved.id)]); saveStatus('saved'); setError('');
      return true;
    } catch (reason) {
      if (reason instanceof BookConflictError) { setConflict(reason.current); saveStatus('conflict'); }
      else { saveStatus('error'); setError(tr(language, { ro: 'Sesiunea nu a putut fi salvată. Textul rămâne în editor; încearcă din nou după verificarea stocării locale.', it: 'Impossibile salvare la sessione. Il testo resta nell’editor; riprova dopo aver controllato lo spazio locale.', en: 'The session could not be saved. Text remains in the editor; retry after checking local storage.' })); }
      return false;
    }
  };

  const currentWritingSession = (project: SapiraBookProject | null = activeRef.current) => project?.writingStudio?.sessions.filter((session) => session.status !== 'finished').slice().sort((a, b) => b.startedAt - a.startedAt)[0] || null;
  const startWritingSession = async (targetMinutes?: number) => {
    if (!activeRef.current) return;
    const handle = await acquireWritingSessionLock();
    if (!handle) { setError(tr(language, { ro: 'O altă fereastră are sesiunea de scriere activă sau lock-ul sigur nu este disponibil.', it: 'Un’altra finestra ha una sessione attiva oppure il lock sicuro non è disponibile.', en: 'Another window owns the active writing session, or a safe session lock is unavailable.' })); return; }
    writingSessionLockRef.current = handle;
    const now = Date.now(); const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const old = activeRef.current.writingStudio || { sessions: [] };
    const session: WritingSessionRecord = { id: newId(), status: 'running', startedAt: now, elapsedMs: 0, checkpointAt: now, ...(targetMinutes ? { targetDurationMs: Math.max(1, Math.min(1440, Math.trunc(targetMinutes))) * 60_000 } : {}), timeZone: zone, deltas: [] };
    const data = { ...old, sessions: [...old.sessions.map((item) => item.status === 'running' ? { ...item, status: 'interrupted' as const } : item), session] };
    if (!await commitWritingStudioData(data)) { handle.release(); writingSessionLockRef.current = null; return; }
    sessionMonoStartRef.current = performance.now(); setFocusPreferences((value) => ({ ...value, toolbarVisible: false })); setFocus(true); setWorkspaceView('manuscript');
  };
  const pauseWritingSession = async () => {
    const before = currentWritingSession(); if (!before || before.status !== 'running') return true;
    const current = activeRef.current; if (!current || !writingSessionLockRef.current) return false;
    if (!await flushActiveProject(current)) return false;
    const latest = activeRef.current; const session = currentWritingSession(latest); if (!latest || !session) return false;
    const now = Date.now(); const elapsed = session.elapsedMs + Math.max(0, performance.now() - (sessionMonoStartRef.current ?? performance.now()));
    const data = { ...(latest.writingStudio || { sessions: [] }), sessions: latest.writingStudio!.sessions.map((item) => item.id === session.id ? { ...item, status: 'paused' as const, elapsedMs: Math.trunc(elapsed), checkpointAt: now } : item) };
    const saved = await commitWritingStudioData(data);
    if (saved) { writingSessionLockRef.current.release(); writingSessionLockRef.current = null; sessionMonoStartRef.current = null; }
    return saved;
  };
  const resumeWritingSession = async () => {
    const current = activeRef.current; const session = currentWritingSession(current);
    if (!current || !session || session.status === 'running') return;
    const handle = await acquireWritingSessionLock();
    if (!handle) { setError(tr(language, { ro: 'Nu pot relua sesiunea: altă fereastră deține lock-ul de scriere.', it: 'Impossibile riprendere: un’altra finestra possiede il lock di scrittura.', en: 'Cannot resume: another window owns the writing-session lock.' })); return; }
    writingSessionLockRef.current = handle;
    const now = Date.now(); const data = { ...(current.writingStudio || { sessions: [] }), sessions: current.writingStudio!.sessions.map((item) => item.id === session.id ? { ...item, status: 'running' as const, checkpointAt: now, endedAt: undefined } : item) };
    if (await commitWritingStudioData(data)) { sessionMonoStartRef.current = performance.now(); setFocusPreferences((value) => ({ ...value, toolbarVisible: false })); setWorkspaceView('manuscript'); setFocus(true); }
    else { handle.release(); writingSessionLockRef.current = null; }
  };
  const finishWritingSession = async () => {
    const current = activeRef.current; const session = currentWritingSession(current);
    if (!current || !session) return;
    if (session.status === 'running' && !await flushActiveProject(current)) return;
    const latest = activeRef.current; const currentSession = currentWritingSession(latest); if (!latest || !currentSession) return;
    const now = Math.max(currentSession.startedAt, Date.now());
    const elapsed = currentSession.elapsedMs + (currentSession.status === 'running' ? Math.max(0, performance.now() - (sessionMonoStartRef.current ?? performance.now())) : 0);
    const data = { ...(latest.writingStudio || { sessions: [] }), sessions: latest.writingStudio!.sessions.map((item) => item.id === currentSession.id ? { ...item, status: 'finished' as const, elapsedMs: Math.trunc(elapsed), checkpointAt: now, endedAt: now } : item) };
    if (await commitWritingStudioData(data)) { writingSessionLockRef.current?.release(); writingSessionLockRef.current = null; sessionMonoStartRef.current = null; }
  };
  const setDailyWritingGoal = async (goal?: number) => {
    const current = activeRef.current; if (!current) return;
    const previous = current.writingStudio || { sessions: [] };
    await commitWritingStudioData({ ...previous, dailyWordGoal: goal });
  };

  const commitRevisionProject = async (mutate: (project: SapiraBookProject) => SapiraBookProject): Promise<SapiraBookProject> => {
    const before = activeRef.current;
    if (!before) throw new Error('revision-project-missing');
    const flushed = await flushActiveProject(before);
    if (!flushed) throw new Error('revision-flush-failed');
    const current = activeRef.current;
    if (!current || current.id !== before.id) throw new Error('revision-project-changed');
    try {
      const saved = await saveBookProject(mutate(current), current.revision);
      activeRef.current = saved;
      setActive(saved);
      setProjects((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
      setConflict(null);
      saveStatus('saved');
      setError('');
      return saved;
    } catch (reason) {
      if (reason instanceof BookConflictError) { setConflict(reason.current); saveStatus('conflict'); }
      else { saveStatus('error'); }
      throw reason;
    }
  };

  const createChapterRevision = async (label: string, note: string) => {
    const before = activeRef.current;
    if (!before) throw new Error('revision-project-missing');
    const flushed = await flushActiveProject(before);
    if (!flushed) throw new Error('revision-flush-failed');
    const current = activeRef.current;
    const chapter = current?.chapters.find((item) => item.id === activeChapterId);
    if (!current || !chapter) throw new Error('revision-chapter-missing');
    const snapshot = makeChapterSnapshot(current.id, current.revision, chapter, { id: newId(), label, note });
    await commitRevisionProject((project) => ({ ...project, revisionStudio: { version: 1, proofingLanguage: project.revisionStudio?.proofingLanguage || 'auto', snapshots: [...(project.revisionStudio?.snapshots || []), snapshot] } }));
  };

  const captureCurrentChapterForCompare = async (): Promise<ChapterRevisionSnapshot> => {
    const before = activeRef.current;
    if (!before) throw new Error('revision-project-missing');
    if (!await flushActiveProject(before)) throw new Error('revision-flush-failed');
    const current = activeRef.current;
    const chapter = current?.chapters.find((item) => item.id === activeChapterId);
    if (!current || !chapter) throw new Error('revision-chapter-missing');
    const stored = await getBookProject(current.id);
    if (!stored || stored.revision !== current.revision) {
      if (stored) { setConflict(stored); saveStatus('conflict'); }
      throw new Error('revision-stale');
    }
    return makeChapterSnapshot(current.id, current.revision, chapter, { id: '__current__', label: tr(language, { ro: 'Manuscrisul curent', it: 'Manoscritto corrente', en: 'Current manuscript' }) });
  };

  const updateChapterRevisionMetadata = async (id: string, label: string, note: string) => {
    await commitRevisionProject((project) => {
      const found = project.revisionStudio?.snapshots.some((item) => item.id === id);
      if (!found || !project.revisionStudio) throw new Error('revision-missing');
      return { ...project, revisionStudio: { ...project.revisionStudio, snapshots: project.revisionStudio.snapshots.map((item) => item.id === id ? { ...item, label: label.trim().slice(0, 240) || item.chapter.title, note: note.slice(0, 4000) } : item) } };
    });
  };

  const deleteChapterRevision = async (id: string) => {
    await commitRevisionProject((project) => {
      if (!project.revisionStudio?.snapshots.some((item) => item.id === id)) throw new Error('revision-missing');
      return { ...project, revisionStudio: { ...project.revisionStudio, snapshots: project.revisionStudio.snapshots.filter((item) => item.id !== id) } };
    });
  };

  const updateProofingLanguage = async (proofingLanguage: RevisionStudioData['proofingLanguage']) => {
    await commitRevisionProject((project) => ({ ...project, revisionStudio: { version: 1, proofingLanguage, snapshots: project.revisionStudio?.snapshots || [] } }));
  };

  const updatePublicationDesign = async (publicationDesign: PublicationDesign) => {
    await commitRevisionProject((project) => ({ ...project, publicationDesign }));
  };

  const restoreChapterRevision = async (snapshot: ChapterRevisionSnapshot, expectedRevision: number) => {
    let current = activeRef.current;
    if (!current || snapshot.projectId !== current.id) throw new Error('revision-project-mismatch');
    if (current.revision !== expectedRevision) throw new Error('revision-stale');
    if (!await flushActiveProject(current)) throw new Error('revision-flush-failed');
    current = activeRef.current;
    if (!current || current.revision !== expectedRevision || current.revisionStudio?.snapshots.every((item) => item.id !== snapshot.id)) throw new Error('revision-stale');
    const latestStored = await getBookProject(current.id);
    if (!latestStored || latestStored.revision !== current.revision) {
      if (latestStored) { setConflict(latestStored); saveStatus('conflict'); }
      throw new Error('revision-stale');
    }
    const runningSession = currentWritingSession(current);
    if (runningSession?.status === 'running') {
      if (!await pauseWritingSession()) throw new Error('revision-session-pause-failed');
      current = activeRef.current;
    }
    if (!current) throw new Error('revision-project-missing');
    const currentSnapshot = current.revisionStudio?.snapshots.find((item) => item.id === snapshot.id);
    const currentChapter = current.chapters.find((item) => item.id === snapshot.chapterId);
    if (!currentSnapshot || !currentChapter || currentSnapshot.projectId !== current.id) throw new Error('revision-stale');
    if (await getBookProject(current.id).then((stored) => stored?.revision !== current?.revision)) throw new Error('revision-stale');
    const safety = makeChapterSnapshot(current.id, current.revision, currentChapter, { id: newId(), label: tr(language, { ro: `Înainte de restaurarea: ${currentSnapshot.label}`, it: `Prima del ripristino: ${currentSnapshot.label}`, en: `Before restoring: ${currentSnapshot.label}` }), note: tr(language, { ro: 'Instantaneu creat automat înainte de restaurarea unei versiuni.', it: 'Versione creata automaticamente prima del ripristino.', en: 'Automatically created before restoring a version.' }), kind: 'safety' });
    const restored = { ...currentSnapshot.chapter, id: currentChapter.id, updatedAt: Date.now() };
    const next: SapiraBookProject = { ...current, chapters: current.chapters.map((item) => item.id === restored.id ? restored : item), lastChapterId: restored.id, revisionStudio: { version: 1, proofingLanguage: current.revisionStudio?.proofingLanguage || 'auto', snapshots: [...(current.revisionStudio?.snapshots || []), safety] } };
    const saved = await saveBookProject(next, current.revision);
    editorDraftRef.current = null;
    if (saveTimer.current) { window.clearTimeout(saveTimer.current); saveTimer.current = null; }
    activeRef.current = saved;
    setActive(saved);
    setProjects((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
    setActiveChapterId(restored.id);
    setWorkspaceView('manuscript');
    setFocus(false);
    setEditorResetKey((value) => value + 1);
    setConflict(null);
    setError('');
    saveStatus('saved');
  };

  const selectLanguageSuggestion = (suggestion: LocalLanguageSuggestion, apply = false) => {
    setPendingLanguageSelection({ suggestion, apply });
    setWorkspaceView('manuscript');
    setFocus(false);
  };
  const checkpointWritingSession = async () => {
    const current = activeRef.current; const session = currentWritingSession(current);
    if (!current || !session || session.status !== 'running' || !writingSessionLockRef.current) return;
    const now = Date.now(); const mono = performance.now();
    const elapsed = session.elapsedMs + Math.max(0, mono - (sessionMonoStartRef.current ?? mono));
    const data = { ...(current.writingStudio || { sessions: [] }), sessions: current.writingStudio!.sessions.map((item) => item.id === session.id ? { ...item, elapsedMs: Math.trunc(elapsed), checkpointAt: now } : item) };
    if (await commitWritingStudioData(data)) sessionMonoStartRef.current = mono;
  };

  useEffect(() => {
    if (!open) { if (currentWritingSession()?.status === 'running') void pauseWritingSession(); return; }
    if (currentWritingSession()?.status !== 'running' || !writingSessionLockRef.current) return;
    const timer = window.setInterval(() => { void checkpointWritingSession(); }, 20_000);
    return () => window.clearInterval(timer);
  }, [open, active?.id, active?.writingStudio?.sessions.map((session) => `${session.id}:${session.status}:${session.elapsedMs}`).join('|')]);

  useEffect(() => {
    const editor = editorViewRef.current;
    const registry = (window as Window & { CSS?: typeof CSS & { highlights?: Map<string, unknown> }; Highlight?: new (...ranges: Range[]) => unknown }).CSS;
    const HighlightCtor = (window as Window & { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    if (!focus || !focusPreferences.activeParagraph || workspaceView !== 'manuscript' || !editor || !registry?.highlights || !HighlightCtor) {
      registry?.highlights?.delete('sapira-active-paragraph'); return;
    }
    const updateHighlight = () => {
      const selection = window.getSelection();
      if (!selection?.rangeCount || !editor.contains(selection.anchorNode)) { registry.highlights?.delete('sapira-active-paragraph'); return; }
      const node = selection.anchorNode;
      const block = node instanceof Element ? node.closest<HTMLElement>('p,li,h1,h2,h3,blockquote') : node?.parentElement?.closest<HTMLElement>('p,li,h1,h2,h3,blockquote');
      if (!block || !editor.contains(block) || !block.textContent?.trim()) { registry.highlights?.delete('sapira-active-paragraph'); return; }
      const range = document.createRange(); range.selectNodeContents(block);
      registry.highlights?.set('sapira-active-paragraph', new HighlightCtor(range));
    };
    document.addEventListener('selectionchange', updateHighlight); updateHighlight();
    return () => { document.removeEventListener('selectionchange', updateHighlight); registry.highlights?.delete('sapira-active-paragraph'); };
  }, [focus, focusPreferences.activeParagraph, workspaceView, activeChapterId, editorResetKey]);

  useEffect(() => {
    if (!active || saveState !== 'dirty') return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => { void persist(activeRef.current || active); }, 450);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
  }, [active, saveState, persist]);

  useEffect(() => {
    const handlePageExit = () => {
      const current = activeRef.current;
      if (!current || saveStateRef.current === 'saved') return;
      // Best-effort final write; normal durability comes from frequent IndexedDB autosaves.
      void persist(current);
    };
    window.addEventListener('pagehide', handlePageExit);
    return () => window.removeEventListener('pagehide', handlePageExit);
  }, [persist]);

  useEffect(() => {
    const guardUnsavedExit = (event: BeforeUnloadEvent) => {
      if (!activeRef.current || saveStateRef.current === 'saved') return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guardUnsavedExit);
    return () => window.removeEventListener('beforeunload', guardUnsavedExit);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.matches('input,textarea,select') || target.isContentEditable);
      if (event.key === 'Escape' && focusOptionsOpen) { event.preventDefault(); setFocusOptionsOpen(false); }
      else if (event.key === 'Escape' && focus && !showFontSizeMenu && !writingDropdown && !moreToolsOpen && !showReplacePreview && !event.isComposing && !(target?.closest('[role="dialog"]'))) { event.preventDefault(); setFocus(false); }
      if (!typing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void persist(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, focus, focusOptionsOpen, persist, showFontSizeMenu, writingDropdown, moreToolsOpen, showReplacePreview]);

  useEffect(() => {
    if (!open || workspaceView !== 'manuscript') return;
    const onWritingKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inFormControl = Boolean(target?.matches('input,textarea,select'));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f' && !inFormControl) {
        event.preventDefault(); setWritingMode('navigator'); window.setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (event.key === 'Escape' && showReplacePreview) {
        event.preventDefault(); setShowReplacePreview(false);
      } else if (event.key === 'Escape' && writingMode === 'navigator' && (!inFormControl || target === searchInputRef.current)) {
        event.preventDefault(); setWritingMode('editor'); editorViewRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onWritingKey);
    return () => window.removeEventListener('keydown', onWritingKey);
  }, [open, workspaceView, writingMode, showReplacePreview]);

  useEffect(() => {
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('sapira-desk-books') : null;
    if (!channel) return;
    channel.onmessage = (event: MessageEvent<{ id?: string }>) => {
      if (event.data?.id) void getBookProject(event.data.id).then((remote) => {
        if (remote && activeRef.current?.id === remote.id && remote.revision !== activeRef.current.revision) {
          setConflict(remote);
          saveStatus('conflict');
        } else void refresh();
      });
    };
    return () => channel.close();
  }, [refresh]);

  const updateProject = (patch: Partial<SapiraBookProject>) => {
    editSerialRef.current++;
    setActive((current) => {
      if (!current) return current;
      const pending = editorDraftRef.current;
      const base = pending?.chapterId ? { ...current, chapters: current.chapters.map((chapter) => chapter.id === pending.chapterId ? { ...chapter, html: pending.html, updatedAt: Date.now() } : chapter) } : current;
      const next = { ...base, ...patch, updatedAt: Date.now() };
      if (pending) editorDraftRef.current = null;
      activeRef.current = next;
      return next;
    });
    saveStatus('dirty');
  };

  const updateChapter = (chapterId: string, patch: Partial<BookChapter>) => {
    editSerialRef.current++;
    setActive((current) => {
      if (!current) return current;
      const pending = editorDraftRef.current;
      const next = { ...current, chapters: current.chapters.map((chapter) => chapter.id === chapterId ? { ...chapter, ...(pending?.chapterId === chapterId ? { html: pending.html } : {}), ...patch, updatedAt: Date.now() } : chapter), updatedAt: Date.now() };
      if (pending?.chapterId === chapterId) editorDraftRef.current = null;
      activeRef.current = next;
      return next;
    });
    saveStatus('dirty');
  };

  const enterView = (view: BooksView, destination?: Destination) => {
    setManagementNotice('');
    setStudioSelection(undefined);
    setPublicationPage(view === 'coloring-pages' ? destination?.id : undefined);
    setWorkshopMaterialId(view === 'coloring-workshop' ? destination?.id : undefined);
    setLibraryMaterialId(view === 'coloring' ? destination?.id : undefined);
    setPublishingSurface(destination?.surface ?? 'design');
    if (view !== 'manuscript') setFocus(false);
    setWorkspaceView(view);
  };

  const clearProjectUI = () => {
    setShowMeta(false);
    setError('');
    setConflict(null);
    setStudioDraft(false);
    setFocus(false);
    setFindText('');
    setWritingMode('editor');
    setPendingLanguageSelection(null);
    setDraftWordCount(null);
    setDraftCharacterCount(null);
    editorDraftRef.current = null;
    bookSelectionRef.current = null;
    chapterSelectionRef.current.clear();
    searchIndexesRef.current.clear();
    setEditorResetKey(key=>key+1);
  };

  useEffect(()=>{
    if (active?.projectKind === 'coloring' &&
      (workspaceView === 'publishing' || workspaceView === 'coloring-cover' || workspaceView === 'coloring-export')) {
      rememberColoring(active.id,workspaceView);
    }
  },[active?.id,active?.projectKind,workspaceView]);

  const createProject = async () => {
    const title = newTitle.trim();
    if (!title) return;
    const previous = activeRef.current;
    if (previous && !await flushActiveProject(previous)) {
      setError(tr(language, { ro: 'Cartea curentă nu a putut fi salvată. Proiectul nou nu a fost creat; verifică stocarea sau conflictul.', it: 'Impossibile salvare il libro corrente. Il nuovo progetto non è stato creato; controlla archiviazione o conflitti.', en: 'The current book could not be saved. The new project was not created; check storage or conflicts.' }));
      return;
    }
    const project = makeBookProject({
      projectKind: newProjectKind,
      title,
      subtitle: newSubtitle.trim(),
      author: newAuthor.trim(),
      genre: newProjectKind === 'coloring' ? 'free' : newGenre,
      language: newLanguage,
      targetWords: newProjectKind === 'coloring' ? undefined : (newTarget ? Math.max(1, Number(newTarget)) : undefined),
      coverDataUrl: coverDataUrl || undefined,
      publicationDesign: newProjectKind === 'coloring' ? makeDefaultColoringDesign(newColoringPreset, newColoringOrientation) : undefined,
    });
    try {
      const saved = await saveBookProject(project, 0);
      setProjects((current) => [saved, ...current]);
      setActive(saved);
      setActiveChapterId(saved.lastChapterId);
      clearProjectUI();
      enterView('overview');
      setShowCreate(false);
      setNewProjectKind('literary'); setNewColoringPreset('a4'); setNewColoringOrientation('portrait');
      setNewTitle(''); setNewSubtitle(''); setNewAuthor(''); setNewTarget(''); setCoverDataUrl(''); saveStatus('saved');
    } catch { setError(tr(language, { ro: 'Cartea nu a putut fi creată. Verifică stocarea locală.', it: 'Impossibile creare il libro. Controlla l’archiviazione locale.', en: 'The book could not be created. Check local storage.' })); }
  };

  const openingProject = useRef(false);
  const openProject = async (id: string, resume = false) => {
    if (openingProject.current || managementBusy) return;
    openingProject.current = true;
    try {
      if (activeRef.current?.id !== id && currentWritingSession()?.status === 'running' && !await pauseWritingSession()) return;
      if (activeRef.current && !await flushActiveProject(activeRef.current)) return;
      const project = await getBookProject(id);
      if (!project) throw new Error('not-found');
      let recoveredProject = project;
      const hasRunning = project.writingStudio?.sessions.some((session) => session.status === 'running');
      if (hasRunning && await writingSessionLockIsHeld() !== true) {
        recoveredProject = { ...project, writingStudio: { ...project.writingStudio!, sessions: project.writingStudio!.sessions.map((session) => session.status === 'running' ? { ...session, status: 'interrupted' as const } : session) } };
        try { recoveredProject = await saveBookProject(recoveredProject, project.revision); } catch { recoveredProject = project; }
      }
      clearProjectUI();
      setActive(recoveredProject); activeRef.current = recoveredProject;
      const chapterId = recoveredProject.chapters.some((chapter) => chapter.id === recoveredProject.lastChapterId) ? recoveredProject.lastChapterId : recoveredProject.chapters[0]?.id || '';
      editorDraftRef.current = null; setDraftWordCount(null); setDraftCharacterCount(null);
      setActiveChapterId(chapterId);
      const to = resumeBook(recoveredProject);
      enterView(resume ? to.view : 'overview', resume ? to : undefined);
      setFocus(false); saveStatus('saved'); setConflict(null);
    } catch { setError(tr(language, { ro: 'Proiectul nu poate fi deschis.', it: 'Impossibile aprire il progetto.', en: 'Could not open the project.' })); }
    finally { openingProject.current = false; }
  };

  const activeChapter = active?.chapters.find((chapter) => chapter.id === activeChapterId) || null;
  useEffect(() => {
    if (!open || workspaceView !== 'manuscript') return;
    const editor = editorViewRef.current;
    if (!editor || !activeChapter) return;
    if (editor.dataset.chapterId === activeChapter.id && editor.dataset.resetKey === String(editorResetKey)) return;
    editor.dataset.chapterId = activeChapter.id;
    editor.dataset.resetKey = String(editorResetKey);
    editor.innerHTML = editorDraftRef.current?.chapterId === activeChapter.id ? editorDraftRef.current.html : activeChapter.html;
    bookSelectionRef.current = null;
    const savedSelection = chapterSelectionRef.current.get(activeChapter.id);
    if (savedSelection) {
      const index = indexBookText(editor);
      const range = savedSelection.start === savedSelection.end
        ? rangeAtBookPosition(index, savedSelection.start, editor)
        : rangeForBookMatch(index, { start: savedSelection.start, end: savedSelection.end });
      if (range) { const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range); bookSelectionRef.current = range.cloneRange(); }
    }
  }, [open, workspaceView, active?.id, activeChapterId, editorResetKey]);
  useEffect(() => {
    if (!pendingLanguageSelection || workspaceView !== 'manuscript' || !activeChapter) return;
    const editor = editorViewRef.current;
    if (!editor || editor.dataset.chapterId !== activeChapter.id) return;
    const index = indexBookText(editor);
    const matches = findLiteralMatches(index.text, pendingLanguageSelection.suggestion.original, false);
    const match = matches.sort((a, b) => Math.abs(a.start - pendingLanguageSelection.suggestion.start) - Math.abs(b.start - pendingLanguageSelection.suggestion.start))[0];
    if (match) {
      const range = rangeForBookMatch(index, match);
      if (range && range.toString() === pendingLanguageSelection.suggestion.original) {
        const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range); bookSelectionRef.current = range.cloneRange();
        if (pendingLanguageSelection.apply && pendingLanguageSelection.suggestion.replacement !== undefined) {
          editor.focus();
          const applied = document.execCommand('insertText', false, pendingLanguageSelection.suggestion.replacement);
          if (applied) onEditorInput(activeChapter.id, editor.innerHTML);
          else setError(tr(language, { ro: 'Nu s-a aplicat sugestia. Selectează fragmentul și editează-l manual.', it: 'Suggerimento non applicato. Seleziona il frammento e modificalo manualmente.', en: 'Suggestion was not applied. Select the text and edit it manually.' }));
        } else { range.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' }); editor.focus(); }
      }
    }
    setPendingLanguageSelection(null);
  }, [pendingLanguageSelection, workspaceView, activeChapterId, active?.id, editorResetKey]);
  const storedWords = active?.chapters.reduce((sum, chapter) => sum + wordCount(chapter), 0) || 0;
  const storedActiveChapterWords = active?.chapters.find((chapter) => chapter.id === activeChapterId);
  const totalWords = storedWords + (editorDraftRef.current?.chapterId === activeChapterId && draftWordCount !== null ? draftWordCount - (storedActiveChapterWords ? wordCount(storedActiveChapterWords) : 0) : 0);
  const storedChars = active?.chapters.reduce((sum, chapter) => sum + countBookCharacters(chapter.html), 0) || 0;
  const totalChars = storedChars + (editorDraftRef.current?.chapterId === activeChapterId && draftCharacterCount !== null ? draftCharacterCount - (storedActiveChapterWords ? countBookCharacters(storedActiveChapterWords.html) : 0) : 0);
  const visibleProjects = useMemo(() => projects.filter((project) => {
    if (!showArchived && project.archived) return false;
    const isCol = isColoringProject(project);
    if (libraryKindFilter === 'coloring' && !isCol) return false;
    if (libraryKindFilter === 'literary' && isCol) return false;
    return (project.title + ' ' + project.author + ' ' + project.subtitle).toLowerCase().includes(search.trim().toLowerCase());
  }).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : b.updatedAt - a.updatedAt), [projects, search, showArchived, sort, libraryKindFilter]);

  const addChapter = (parentId?: string) => {
    if (!active) return;
    const number = active.chapters.length + 1;
    const chapter: BookChapter = { id: newId(), parentId, title: parentId ? tr(language, { ro: `Subcapitolul ${number}`, it: `Sottocapitolo ${number}`, en: `Subchapter ${number}` }) : tr(language, { ro: `Capitolul ${number}`, it: `Capitolo ${number}`, en: `Chapter ${number}` }), html: '<p><br></p>', summary: '', notes: '', status: 'draft', updatedAt: Date.now() };
    updateProject({ chapters: [...active.chapters, chapter], lastChapterId: chapter.id });
    setActiveChapterId(chapter.id);
  };
  const duplicateChapter = (chapter: BookChapter) => {
    if (!active) return;
    const copy = { ...chapter, id: newId(), title: `${chapter.title} (${tr(language, { ro: 'copie', it: 'copia', en: 'copy' })})`, updatedAt: Date.now() };
    const index = active.chapters.findIndex((item) => item.id === chapter.id);
    const chapters = [...active.chapters]; chapters.splice(index + 1, 0, copy);
    updateProject({ chapters, lastChapterId: copy.id }); setActiveChapterId(copy.id);
  };
  const removeChapter = (chapter: BookChapter) => {
    if (!active) return;
    const removingIds = new Set([chapter.id, ...active.chapters.filter((item) => item.parentId === chapter.id).map((item) => item.id)]);
    const affectedRevisions = active.revisionStudio?.snapshots.filter((snapshot) => removingIds.has(snapshot.chapterId)).length || 0;
    const confirmation = affectedRevisions
      ? tr(language, { ro: `Ștergi capitolul „${chapter.title}” și ${affectedRevisions} versiuni asociate? Această acțiune elimină instantaneele capitolului din proiect.`, it: `Eliminare il capitolo “${chapter.title}” e ${affectedRevisions} versioni associate? Questa azione rimuove le versioni del capitolo dal progetto.`, en: `Delete chapter “${chapter.title}” and its ${affectedRevisions} saved revisions? This removes the chapter snapshots from the project.` })
      : tr(language, { ro: `Ștergi capitolul „${chapter.title}”?`, it: `Eliminare il capitolo “${chapter.title}”?`, en: `Delete chapter “${chapter.title}”?` });
    if (!window.confirm(confirmation)) return;
    let chapters = active.chapters.filter((item) => item.id !== chapter.id && item.parentId !== chapter.id);
    if (!chapters.length) chapters = [{ id: newId(), title: tr(language, { ro: 'Capitolul 1', it: 'Capitolo 1', en: 'Chapter 1' }), html: '<p><br></p>', summary: '', notes: '', status: 'draft', updatedAt: Date.now() }];
    const retainedIds = new Set(chapters.map((item) => item.id));
    const revisionStudio = active.revisionStudio ? { ...active.revisionStudio, snapshots: active.revisionStudio.snapshots.filter((snapshot) => retainedIds.has(snapshot.chapterId)) } : undefined;
    const nextId = activeChapterId === chapter.id || chapter.id === active.chapters.find((item) => item.id === chapter.parentId)?.id ? chapters[Math.min(active.chapters.findIndex((item) => item.id === chapter.id), chapters.length - 1)].id : activeChapterId;
    updateProject({ chapters, revisionStudio, lastChapterId: nextId }); setActiveChapterId(nextId);
  };
  const reorderChapter = (from: string, to: string) => {
    if (!active || from === to) return;
    const chapters = [...active.chapters]; const fromIndex = chapters.findIndex((chapter) => chapter.id === from); const toIndex = chapters.findIndex((chapter) => chapter.id === to);
    if (fromIndex < 0 || toIndex < 0) return;
    const [item] = chapters.splice(fromIndex, 1); chapters.splice(toIndex, 0, item); updateProject({ chapters });
  };

  const setChapter = async (id: string) => {
    if (id === activeChapterId) return;
    const pending = editorDraftRef.current;
    if (pending) {
      const current = activeRef.current;
      if (current) {
        const next = { ...current, chapters: current.chapters.map((chapter) => chapter.id === pending.chapterId ? { ...chapter, html: pending.html } : chapter), lastChapterId: id };
        activeRef.current = next;
        setActive(next);
        saveStatus('dirty');
        if (saveTimer.current) { window.clearTimeout(saveTimer.current); saveTimer.current = null; }
        if (!await flushActiveProject(next)) return;
      }
    } else if (active) {
      updateProject({ lastChapterId: id });
    }
    setDraftWordCount(null); setDraftCharacterCount(null);
    setActiveChapterId(id);
  };

  const onEditorInput = (chapterId: string, html: string, composing = false) => {
    const previousHtml = editorDraftRef.current?.chapterId === chapterId ? editorDraftRef.current.html : activeRef.current?.chapters.find((chapter) => chapter.id === chapterId)?.html || '';
    editorDraftRef.current = { chapterId, html };
    editSerialRef.current++;
    const session = activeRef.current?.writingStudio?.sessions.find((item) => item.status === 'running');
    if (!composing && session && writingSessionLockRef.current) {
      const delta = countBookWords(html) - countBookWords(previousHtml);
      if (delta) pendingWritingDeltasRef.current.push(makeWritingDelta(newId(), chapterId, delta));
    }
    saveStatus('dirty');
    scheduleSearchIndex(chapterId, html);
    if (draftCountTimer.current) window.clearTimeout(draftCountTimer.current);
    draftCountTimer.current = window.setTimeout(() => { setDraftWordCount(countBookWords(html)); setDraftCharacterCount(countBookCharacters(html)); }, 180);
    if (focusPreferences.typewriter && !composing && Date.now() >= manualScrollUntilRef.current) {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) window.requestAnimationFrame(() => {
        const editor = editorViewRef.current; const currentSelection = window.getSelection();
        if (!editor || !currentSelection?.rangeCount || !currentSelection.isCollapsed) return;
        const node = currentSelection.anchorNode;
        const block = node instanceof Element ? node.closest<HTMLElement>('p,li,h1,h2,h3,blockquote') : node?.parentElement?.closest<HTMLElement>('p,li,h1,h2,h3,blockquote');
        if (block && editor.contains(block)) block.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
    }
  };

  const deleteEmptyBookPage = () => {
    const editor = editorViewRef.current;
    const chapter = activeRef.current?.chapters.find((item) => item.id === activeChapterId);
    if (!editor || !chapter) return;

    const isNodeEmpty = (node: Node): boolean => {
      if (node.nodeType === Node.TEXT_NODE) return !(node.textContent || '').trim();
      if (node.nodeType !== Node.ELEMENT_NODE) return true;
      const el = node as HTMLElement;
      if (el.classList.contains('desk-page-break')) return false;
      if (el.querySelector('img, table, hr, svg')) return false;
      return !(el.textContent || '').replace(/\u00a0/g, '').trim();
    };

    const breaks = Array.from(editor.querySelectorAll<HTMLElement>('.desk-page-break'));
    let removed = false;

    if (breaks.length > 0 && bookCurrentPage > 1) {
      const targetBreak = breaks[Math.min(breaks.length - 1, bookCurrentPage - 2)];
      if (targetBreak && targetBreak.parentNode) {
        const trailingNodes: Node[] = [];
        let cursor = targetBreak.nextSibling;
        let hasContent = false;
        while (cursor) {
          if (cursor.nodeType === Node.ELEMENT_NODE && (cursor as HTMLElement).classList.contains('desk-page-break')) break;
          if (!isNodeEmpty(cursor)) {
            hasContent = true;
            break;
          }
          trailingNodes.push(cursor);
          cursor = cursor.nextSibling;
        }
        if (!hasContent) {
          trailingNodes.forEach((n) => n.parentNode?.removeChild(n));
          targetBreak.remove();
          removed = true;
        } else {
          const ok = window.confirm(tr(language, {
            ro: 'Pagina curentă conține text. Vrei să elimini doar sfârșitul de pagină (textul rămâne intact și urcă pe pagina anterioară)?',
            it: 'La pagina contiene testo. Vuoi rimuovere solo l’interruzione di pagina (il testo rimane intatto)?',
            en: 'Current page contains text. Remove only the page break (text stays intact and flows onto the previous page)?',
          }));
          if (ok) {
            targetBreak.remove();
            removed = true;
          }
        }
      }
    }

    if (!removed) {
      while (editor.lastChild && isNodeEmpty(editor.lastChild) && editor.childNodes.length > 1) {
        editor.removeChild(editor.lastChild);
        removed = true;
      }
      if (!removed && editor.lastElementChild?.classList.contains('desk-page-break')) {
        editor.lastElementChild.remove();
        removed = true;
      }
    }

    if (removed) {
      onEditorInput(chapter.id, editor.innerHTML, false);
      window.requestAnimationFrame(() => {
        recomputeBookPagination();
        goToBookPage(Math.max(1, bookCurrentPage - 1));
      });
    }
  };

  const importManuscriptDocFile = async (file: File | null) => {
    if (!file || !activeRef.current) return;
    try {
      const parsed = await parseOfficeFile(file);
      const split = splitHtmlIntoImportedChapters(parsed.html, parsed.title || file.name.replace(/\.[^.]+$/, ''));
      if (split.length === 0) {
        setError(tr(language, { ro: 'Documentul importat nu conține text.', it: 'Il documento importato è vuoto.', en: 'Imported document contains no text.' }));
        return;
      }
      const now = Date.now();
      const current = activeRef.current;
      const startOrder = current.chapters.length;
      const newChapters: BookChapter[] = split.map((item, idx) => ({
        id: newId(),
        title: item.title,
        order: startOrder + idx,
        html: sanitizeBookHtml(item.html),
        status: 'draft',
        summary: '',
        notes: '',
        updatedAt: now,
      }));
      updateProject({ chapters: [...current.chapters, ...newChapters] });
      setActiveChapterId(newChapters[0].id);
      setError('');
    } catch {
      setError(tr(language, { ro: 'Nu s-a putut importa documentul (.docx / .odt / .md / .txt).', it: 'Impossibile importare il documento.', en: 'Could not import manuscript file (.docx / .odt / .md / .txt).' }));
    }
  };

  const runSmartTypographyOnActiveChapter = () => {
    const editor = editorViewRef.current;
    const chapter = activeRef.current?.chapters.find((item) => item.id === activeChapterId);
    if (!editor || !chapter) return;
    const locale = language === 'it' ? 'it' : language === 'en' ? 'en' : 'ro';
    const res = applySmartTypographyHtml(editor.innerHTML, locale);
    if (res.changes > 0) {
      editor.innerHTML = res.html;
      onEditorInput(chapter.id, res.html, false);
    }
    setMoreToolsOpen(false);
  };

  const insertManuscriptFootnote = () => {
    const editor = editorViewRef.current;
    if (!editor) return;
    const text = window.prompt(tr(language, {
      ro: 'Textul notei de subsol (va apărea în PDF și EPUB):',
      it: 'Testo della nota a piè di pagina (visibile in PDF ed EPUB):',
      en: 'Footnote text (rendered in PDF and EPUB):',
    }));
    if (!text?.trim()) return;
    const existingCount = extractChapterFootnotes(editor.innerHTML).length;
    tool('insertHTML', makeFootnoteMarkerHtml(existingCount + 1, text.trim()));
    setMoreToolsOpen(false);
  };

  const replaceAcrossEntireBook = () => {
    const current = activeRef.current;
    if (!current || !findText) return;
    const editor = editorViewRef.current;
    // Merge unsaved active draft first so we don't lose active edits
    const baseChapters = current.chapters.map((ch) =>
      ch.id === activeChapterId && editor ? { ...ch, html: editor.innerHTML } : ch,
    );
    const res = replaceBookWideLiteral(baseChapters, findText, replaceText, caseSensitive);
    if (res.replacedCount > 0) {
      updateProject({ chapters: res.chapters });
      const updatedActive = res.chapters.find((ch) => ch.id === activeChapterId);
      if (editor && updatedActive) {
        editor.innerHTML = updatedActive.html;
        editorDraftRef.current = { chapterId: updatedActive.id, html: updatedActive.html };
      }
    }
    setShowReplacePreview(false);
  };

  const recordComposedWordDelta = (chapterId: string, startHtml: string, finalHtml: string) => {
    const session = activeRef.current?.writingStudio?.sessions.find((item) => item.status === 'running');
    if (!session || !writingSessionLockRef.current) return;
    const delta = countBookWords(finalHtml) - countBookWords(startHtml);
    if (delta) pendingWritingDeltasRef.current.push(makeWritingDelta(newId(), chapterId, delta));
  };

  const applyCover = (file: File | null, onDone: (dataUrl: string) => void) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type) || file.size > 12 * 1024 * 1024) {
      setError(tr(language, { ro: 'Coperta trebuie să fie PNG, JPEG sau WebP și sub 12 MB.', it: 'La copertina deve essere PNG, JPEG o WebP e inferiore a 12 MB.', en: 'Cover must be PNG, JPEG, or WebP and smaller than 12 MB.' })); return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') onDone(reader.result); };
    reader.onerror = () => setError(tr(language, { ro: 'Imaginea de copertă nu a putut fi citită.', it: 'Impossibile leggere l’immagine di copertina.', en: 'Could not read the cover image.' }));
    reader.readAsDataURL(file);
  };

  const duplicateProject = async (project: SapiraBookProject) => {
    try {
      const source = await flushActiveProject(project);
      if (!source) throw new Error('source-save-failed');
      const copy = duplicateBookProject(source, `${source.title} (${tr(language, { ro: 'copie', it: 'copia', en: 'copy' })})`);
      const saved = await saveBookProject(copy, 0); setProjects((current) => [saved, ...current]);
      if (workspaceView === 'overview') setManagementNotice(tr(language,{ro:'Copie creată în Bibliotecă',it:'Copia creata in libreria',en:'Copy created in Library'}));
    } catch { setError(tr(language, { ro: 'Cartea nu a putut fi duplicată. Verifică spațiul local.', it: 'Impossibile duplicare il libro. Controlla lo spazio locale.', en: 'The book could not be duplicated. Check local storage.' })); }
  };
  const archiveProject = async (project: SapiraBookProject) => {
    try {
      const source = await flushActiveProject(project);
      if (!source) throw new Error('source-save-failed');
      const saved = await saveBookProject({ ...source, archived: !source.archived }, source.revision);
      if (activeRef.current?.id === saved.id) { activeRef.current = saved; setActive(saved); }
      setProjects((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    } catch { setError(tr(language, { ro: 'Starea arhivării nu a putut fi salvată. Reîncarcă biblioteca înainte de a încerca din nou.', it: 'Impossibile salvare lo stato di archiviazione. Ricarica la libreria prima di riprovare.', en: 'Could not save the archive state. Refresh the library before trying again.' })); }
  };
  const removeProject = async (project: SapiraBookProject) => {
    if (!window.confirm(tr(language, { ro: `Ștergi definitiv „${project.title}”?`, it: `Eliminare definitiva di “${project.title}”?`, en: `Permanently delete “${project.title}”?` }))) return;
    try {
      const source = await flushActiveProject(project);
      if (!source) throw new Error('source-save-failed');
      await deleteBookProject(source.id); setProjects((current) => current.filter((item) => item.id !== source.id));
      if (active?.id === project.id) { setActive(null); setActiveChapterId(''); setWorkspaceView('library'); }
    } catch { setError(tr(language, { ro: 'Cartea nu a putut fi ștearsă din stocarea locală.', it: 'Impossibile eliminare il libro dall’archiviazione locale.', en: 'The book could not be deleted from local storage.' })); }
  };

  const importFile = useCallback(async (file: File | null, options?: { autoOpen?: boolean }) => {
    if (!file) return;
    // Preserve active project unsaved edits before importing/opening an external .spb
    if (options?.autoOpen && activeRef.current) {
      const flushed = await flushActiveProject(activeRef.current);
      if (!flushed) {
        setError(tr(language, {
          ro: 'Există modificări nesalvate în proiectul curent. Salvează sau anulează înainte de a deschide alt fișier .spb.',
          it: 'Ci sono modifiche non salvate nel progetto attivo. Salva prima di aprire un altro file .spb.',
          en: 'Unsaved changes remain in the active project. Save or discard before opening another .spb file.',
        }));
        return;
      }
    }
    try {
      const project = await importBookProject(file);
      setProjects((current) => [project, ...current]);
      setError('');
      if (options?.autoOpen) {
        setActive(project);
        activeRef.current = project;
        setActiveChapterId(project.chapters[0]?.id || '');
        clearProjectUI();
        enterView(isColoringProject(project) ? 'coloring' : 'manuscript');
        saveStatus('saved');
      }
    } catch (reason) {
      setError(tr(language, {
        ro: reason instanceof Error && reason.message === 'book-already-exists'
          ? 'Proiectul există deja în bibliotecă (nu a fost suprascris). Deschide-l din lista de proiecte.'
          : 'Fișier invalid. Selectează un proiect .spb valid sau un backup vechi .sapirabook.',
        it: reason instanceof Error && reason.message === 'book-already-exists'
          ? 'Il progetto esiste già in libreria (non sovrascritto). Aprilo dall’elenco.'
          : 'File non valido. Seleziona un progetto .spb valido o un vecchio backup .sapirabook.',
        en: reason instanceof Error && reason.message === 'book-already-exists'
          ? 'This project already exists in your library (not overwritten). Open it from your library.'
          : 'Invalid file. Choose a valid .spb project or a legacy .sapirabook backup.',
      }));
    }
  }, [language, flushActiveProject]);
  useEffect(() => {
    if (!pendingOpenFile || loading) return;
    if (pendingOpenFile.error === 'file-too-large') {
      setError(tr(language, { ro: 'Proiectul depășește limita de 80 MB.', it: 'Il progetto supera il limite di 80 MB.', en: 'The project is larger than the 80 MB limit.' }));
      onPendingOpenFileConsumed?.();
      return;
    }
    if (pendingOpenFile.error || !pendingOpenFile.bytes) {
      setError(tr(language, { ro: 'Fișierul proiectului nu a putut fi citit.', it: 'Impossibile leggere il file del progetto.', en: 'Could not read the project file.' }));
      onPendingOpenFileConsumed?.();
      return;
    }
    const bytes = new Uint8Array(pendingOpenFile.bytes);
    const file = new File([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], pendingOpenFile.name, { type: 'application/vnd.sapiraplayer.spb' });
    onPendingOpenFileConsumed?.();
    void importFile(file, { autoOpen: true });
  }, [pendingOpenFile, loading, language, importFile, onPendingOpenFileConsumed]);
  const exportProject = async (project: SapiraBookProject) => {
    try {
      const source = await flushActiveProject(project);
      if (!source) throw new Error('source-save-failed');
      download(await exportBookProject(source), `${source.title.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'sapira-book'}.${SAPIRA_BOOK_PROJECT_EXTENSION}`);
    }
    catch { setError(tr(language, { ro: 'Backup-ul nu a putut fi pregătit. Datele cărții nu au fost modificate.', it: 'Impossibile preparare il backup. I dati del libro non sono stati modificati.', en: 'Could not prepare the backup. The book data was not changed.' })); }
  };

  const recoverConflict = async () => {
    if (!active) return;
    const pending = editorDraftRef.current;
    const base = pending ? { ...active, chapters: active.chapters.map((chapter) => chapter.id === pending.chapterId ? { ...chapter, html: pending.html } : chapter) } : active;
    const copy = { ...base, id: newId(), title: `${active.title} (${tr(language, { ro: 'recuperat', it: 'recuperato', en: 'recovered' })})`, revision: 0 };
    try {
      const saved = await saveBookProject(copy, 0);
      editorDraftRef.current = null; setActive(saved); activeRef.current = saved; setConflict(null); saveStatus('saved'); setProjects((current) => [saved, ...current]);
    } catch { saveStatus('error'); setError(tr(language, { ro: 'Copia de recuperare nu a putut fi salvată. Păstrează aplicația deschisă și verifică stocarea locală.', it: 'Impossibile salvare la copia di recupero. Lascia aperta l’app e controlla l’archiviazione locale.', en: 'Could not save the recovery copy. Keep the app open and check local storage.' })); }
  };

  const tool = (command: string, value?: string) => {
    const editor = document.querySelector<HTMLElement>('.books-editor[contenteditable="true"]');
    if (!editor) return;
    editor.focus();
    if (bookSelectionRef.current && editor.contains(bookSelectionRef.current.commonAncestorContainer)) {
      const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(bookSelectionRef.current);
    }
    document.execCommand(command, false, value);
    if (activeChapter) onEditorInput(activeChapter.id, editor.innerHTML);
    const selection = window.getSelection();
    if (selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) bookSelectionRef.current = selection.getRangeAt(0).cloneRange();
  };

  const applyBookFontSize = (requested: number) => {
    const size = Math.max(1, Math.min(1000, Math.round(requested)));
    if (!Number.isFinite(size)) return;
    const editor = document.querySelector<HTMLElement>('.books-editor[contenteditable="true"]');
    if (!editor) return;
    editor.focus();
    if (bookSelectionRef.current && editor.contains(bookSelectionRef.current.commonAncestorContainer)) {
      const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(bookSelectionRef.current);
    }
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || !editor.contains(range.commonAncestorContainer)) return;
    if (range.collapsed) {
      const block = (range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer as HTMLElement : range.startContainer.parentElement)?.closest<HTMLElement>('p,div,li,h1,h2,h3');
      if (!block || !editor.contains(block)) return;
      block.style.fontSize = `${size}pt`;
    } else {
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand('fontSize', false, '7');
      editor.querySelectorAll<HTMLElement>('font[size="7"]').forEach((font) => {
        const span = document.createElement('span'); span.style.fontSize = `${size}pt`;
        while (font.firstChild) span.appendChild(font.firstChild);
        font.replaceWith(span);
      });
    }
    setBookFontSize(size); setCustomBookFontSize('');
    if (activeChapter) onEditorInput(activeChapter.id, editor.innerHTML);
  };

  const captureBookSelection = () => {
    const editor = document.querySelector<HTMLElement>('.books-editor[contenteditable="true"]');
    const selection = window.getSelection();
    if (editor && selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      const range = selection.getRangeAt(0);
      bookSelectionRef.current = range.cloneRange();
      setFormatState({
        bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), underline: document.queryCommandState('underline'),
        boldMixed: document.queryCommandIndeterm('bold'), italicMixed: document.queryCommandIndeterm('italic'), underlineMixed: document.queryCommandIndeterm('underline'),
      });
      const anchorElement = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer as HTMLElement : range.startContainer.parentElement;
      const block = anchorElement?.closest<HTMLElement>('p,h1,h2,h3,h4,blockquote');
      setParagraphStyle(block?.tagName === 'H2' ? 'h2' : 'p');
      const fontValue = String(document.queryCommandValue('fontName') || '').replace(/["']/g, '').trim();
      if (fontValue) {
        const knownFont = FONT_FAMILIES.find((font) => font.family.toLowerCase() === fontValue.toLowerCase());
        if (knownFont) setBookFontFamily(knownFont.family);
        else if (fontValue.toLowerCase() === 'georgia') setBookFontFamily('Georgia');
      }
      if (activeChapter) {
        const index = indexBookText(editor);
        chapterSelectionRef.current.set(activeChapter.id, { start: bookTextOffset(index, range.startContainer, range.startOffset), end: bookTextOffset(index, range.endContainer, range.endOffset) });
      }
    }
  };

  useEffect(() => {
    const onSelectionChange = () => {
      const editor = editorViewRef.current;
      const selection = window.getSelection();
      if (editor && selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) captureBookSelection();
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [activeChapter?.id]);

  useEffect(() => {
    if (!moreToolsOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !moreToolsRef.current?.contains(event.target)) setMoreToolsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMoreToolsOpen(false); editorViewRef.current?.focus(); }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('mousedown', closeOnOutsideClick); document.removeEventListener('keydown', closeOnEscape); };
  }, [moreToolsOpen]);

  useEffect(() => {
    if (!showFontSizeMenu) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !fontSizeMenuRef.current?.contains(event.target)) setShowFontSizeMenu(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setShowFontSizeMenu(false); editorViewRef.current?.focus(); }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('mousedown', closeOnOutsideClick); document.removeEventListener('keydown', closeOnEscape); };
  }, [showFontSizeMenu]);

  useEffect(() => {
    if (!writingDropdown) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !toolbarRef.current?.contains(event.target)) setWritingDropdown(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setWritingDropdown(null); editorViewRef.current?.focus(); }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('mousedown', closeOnOutsideClick); document.removeEventListener('keydown', closeOnEscape); };
  }, [writingDropdown]);

  const scheduleSearchIndex = (chapterId: string, html: string) => {
    if (searchIndexTimer.current) window.clearTimeout(searchIndexTimer.current);
    searchIndexTimer.current = window.setTimeout(() => {
      searchIndexesRef.current.set(chapterId, indexBookHtml(html));
      setSearchIndexRevision((current) => current + 1);
    }, 240);
  };

  const navigateToResult = async (resultIndex: number) => {
    const result = searchResults[resultIndex];
    if (!result || !active) return;
    setSelectedResult(resultIndex);
    if (activeChapterId !== result.chapterId) await setChapter(result.chapterId);
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const editor = editorViewRef.current;
    if (!editor || editor.dataset.chapterId !== result.chapterId) return;
    const index = indexBookText(editor);
    const match = findLiteralMatches(index.text, findText, caseSensitive)[result.matchInChapter];
    const range = match && rangeForBookMatch(index, match);
    if (!range) return;
    editor.focus(); const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
    bookSelectionRef.current = range.cloneRange();
    (range.startContainer.parentElement || editor).scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const navigateResultBy = (delta: number) => {
    if (!searchResults.length) return;
    const next = (selectedResult + delta + searchResults.length) % searchResults.length;
    void navigateToResult(next);
  };

  const addManuscriptBookmark = () => {
    if (!active || !activeChapter) return;
    const editor = editorViewRef.current;
    if (!editor) return;
    const selection = window.getSelection();
    const range = selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)
      ? selection.getRangeAt(0).cloneRange()
      : bookSelectionRef.current && editor.contains(bookSelectionRef.current.commonAncestorContainer) ? bookSelectionRef.current.cloneRange() : null;
    if (!range) { setError(tr(language, { ro: 'Pune cursorul în manuscris înainte de a adăuga un marcaj.', it: 'Posiziona il cursore nel manoscritto prima di aggiungere un segnalibro.', en: 'Place the cursor in the manuscript before adding a bookmark.' })); return; }
    const index = indexBookText(editor);
    const position = bookTextOffset(index, range.startContainer, range.startOffset);
    const selected = range.toString();
    const bookmarks = active.manuscriptBookmarks || [];
    const bookmark = createBookmarkAnchor(index.text, position, selected, { id: newId(), projectId: active.id, chapterId: activeChapter.id, label: selected.replace(/\s+/g, ' ').trim().slice(0, 48) || tr(language, { ro: `Marcaj ${bookmarks.length + 1}`, it: `Segnalibro ${bookmarks.length + 1}`, en: `Bookmark ${bookmarks.length + 1}` }), revision: active.revision });
    updateProject({ manuscriptBookmarks: [...bookmarks, bookmark] });
    setSelectedBookmarkId(bookmark.id); setWritingMode('navigator');
  };

  const updateManuscriptBookmark = (bookmarkId: string, patch: Partial<ManuscriptBookmark>) => {
    if (!active) return;
    updateProject({ manuscriptBookmarks: (active.manuscriptBookmarks || []).map((bookmark) => bookmark.id === bookmarkId ? { ...bookmark, ...patch, updatedAt: Date.now() } : bookmark) });
  };

  const navigateToBookmark = async (bookmark: ManuscriptBookmark) => {
    if (!active || bookmark.projectId !== active.id) return;
    if (!active.chapters.some((chapter) => chapter.id === bookmark.chapterId)) return;
    setSelectedBookmarkId(bookmark.id);
    if (activeChapterId !== bookmark.chapterId) await setChapter(bookmark.chapterId);
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const editor = editorViewRef.current;
    if (!editor || editor.dataset.chapterId !== bookmark.chapterId) return;
    const index = indexBookText(editor);
    const position = resolveBookmarkPosition(index.text, bookmark, activeRef.current?.revision || active.revision);
    if (position === null) { setError(tr(language, { ro: 'Marcajul nu mai are un context unic. Alege capitolul și reancorează-l la poziția curentă.', it: 'Il segnalibro non ha più un contesto univoco. Scegli il capitolo e riancoralo alla posizione corrente.', en: 'This bookmark no longer has unique context. Open its chapter and re-anchor it at the current position.' })); return; }
    const start = Math.max(0, position - bookmark.offsetInQuote);
    const range = bookmark.quote ? rangeForBookMatch(index, { start, end: Math.min(index.text.length, start + bookmark.quote.length) }) : rangeAtBookPosition(index, position, editor);
    if (!range) return;
    editor.focus(); const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range); bookSelectionRef.current = range.cloneRange();
    (range.startContainer.parentElement || editor).scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const reanchorBookmarkAtSelection = (bookmark: ManuscriptBookmark) => {
    const editor = editorViewRef.current;
    const selection = window.getSelection();
    if (!active || !activeChapter || activeChapter.id !== bookmark.chapterId || !editor || !selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;
    const index = indexBookText(editor);
    const position = bookTextOffset(index, range.startContainer, range.startOffset);
    const anchor = createBookmarkAnchor(index.text, position, range.toString(), { id: bookmark.id, projectId: active.id, chapterId: activeChapter.id, label: bookmark.label, revision: active.revision }, bookmark.createdAt);
    updateManuscriptBookmark(bookmark.id, anchor);
  };

  const replaceInCurrentChapter = (all: boolean) => {
    const editor = editorViewRef.current;
    if (!active || !activeChapter || !editor || !findText) return;
    const projectId = active.id; const chapterId = activeChapter.id;
    const index = indexBookText(editor);
    const matches = findLiteralMatches(index.text, findText, caseSensitive);
    const selected = searchResults[selectedResult];
    const selectedMatch = selected?.chapterId === chapterId ? selected.matchInChapter : 0;
    const targets = all ? matches : matches[selectedMatch] ? [matches[selectedMatch]] : matches.slice(0, 1);
    if (!targets.length || activeRef.current?.id !== projectId || activeChapterId !== chapterId) return;
    for (const match of [...targets].reverse()) {
      const range = rangeForBookMatch(index, match);
      if (!range) continue;
      editor.focus(); const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
      if (replaceText) document.execCommand('insertText', false, replaceText);
      else document.execCommand('delete');
    }
    onEditorInput(chapterId, editor.innerHTML); setShowReplacePreview(false);
    const currentSelection = window.getSelection();
    if (currentSelection?.rangeCount && editor.contains(currentSelection.getRangeAt(0).commonAncestorContainer)) bookSelectionRef.current = currentSelection.getRangeAt(0).cloneRange();
  };

  const clearSelectedImage = () => {
    if (selectedImageRef.current) {
      selectedImageRef.current.removeAttribute('data-books-selected');
      selectedImageRef.current = null;
    }
    setSelectedImageMeta(null);
  };

  const syncSelectedImageMeta = (img: HTMLImageElement) => {
    const rawW = img.style.width || '';
    const pctMatch = /^(\d+(?:\.\d+)?)%$/.exec(rawW.trim());
    const widthPct = pctMatch ? Math.max(10, Math.min(100, Math.round(Number(pctMatch[1])))) : 100;
    const ml = img.style.marginLeft;
    const mr = img.style.marginRight;
    const align: 'left' | 'center' | 'right' = ml === 'auto' && mr === 'auto' ? 'center' : ml === 'auto' ? 'right' : 'left';
    const src = img.getAttribute('src') || '';
    const isNonPdfFormat = !/^data:image\/(?:png|jpe?g);base64,/i.test(src);
    setSelectedImageMeta({ widthPct, align, alt: img.getAttribute('alt') || '', isNonPdfFormat });
  };

  const selectManuscriptImage = (img: HTMLImageElement) => {
    if (selectedImageRef.current && selectedImageRef.current !== img) {
      selectedImageRef.current.removeAttribute('data-books-selected');
    }
    selectedImageRef.current = img;
    img.setAttribute('data-books-selected', 'true');
    syncSelectedImageMeta(img);
  };

  const commitEditorImageChange = () => {
    const editor = editorViewRef.current;
    if (!editor || !activeChapter) return;
    const current = selectedImageRef.current;
    if (current) current.removeAttribute('data-books-selected');
    const cleanHtml = editor.innerHTML;
    if (current && editor.contains(current)) current.setAttribute('data-books-selected', 'true');
    onEditorInput(activeChapter.id, cleanHtml);
  };

  const updateSelectedImage = (patch: { widthPct?: number; align?: 'left' | 'center' | 'right'; alt?: string; src?: string }) => {
    const img = selectedImageRef.current;
    const editor = editorViewRef.current;
    if (!img || !editor || !editor.contains(img)) { clearSelectedImage(); return; }
    if (patch.widthPct !== undefined) {
      const pct = Math.max(10, Math.min(100, Math.round(patch.widthPct)));
      img.style.width = `${pct}%`;
      img.style.maxWidth = '100%';
      img.style.height = 'auto';
    }
    if (patch.align !== undefined) {
      img.style.display = 'block';
      img.style.marginTop = '8px';
      img.style.marginBottom = '8px';
      img.style.marginLeft = patch.align === 'left' ? '0' : 'auto';
      img.style.marginRight = patch.align === 'right' ? '0' : 'auto';
    }
    if (patch.alt !== undefined) {
      img.setAttribute('alt', patch.alt);
    }
    if (patch.src !== undefined) {
      img.setAttribute('src', patch.src);
    }
    syncSelectedImageMeta(img);
    commitEditorImageChange();
  };

  const convertDataUrlToPng = (dataUrl: string): Promise<string> => new Promise((resolve, reject) => {
    const loader = new Image();
    loader.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = loader.naturalWidth || loader.width || 1;
      canvas.height = loader.naturalHeight || loader.height || 1;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('canvas-unavailable')); return; }
      ctx.drawImage(loader, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    loader.onerror = () => reject(new Error('image-decode-failed'));
    loader.src = dataUrl;
  });

  const convertSelectedImageToPng = async () => {
    const img = selectedImageRef.current;
    if (!img) return;
    try {
      const pngUrl = await convertDataUrlToPng(img.src);
      updateSelectedImage({ src: pngUrl });
    } catch {
      setError(tr(language, { ro: 'Nu am putut converti imaginea în PNG.', it: 'Impossibile convertire l’immagine in PNG.', en: 'Could not convert the image to PNG.' }));
    }
  };

  const replaceSelectedImageFile = (file: File | null) => {
    if (!file || !/^image\/(png|jpeg|webp)$/i.test(file.type) || file.size > 12 * 1024 * 1024) {
      if (file) setError(tr(language, { ro: 'Imaginea trebuie să fie PNG, JPEG sau WebP și sub 12 MB.', it: 'L’immagine deve essere PNG, JPEG o WebP e inferiore a 12 MB.', en: 'Image must be PNG, JPEG, or WebP and smaller than 12 MB.' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      let nextSrc = reader.result;
      if (/^data:image\/webp;base64,/i.test(nextSrc)) {
        try { nextSrc = await convertDataUrlToPng(nextSrc); } catch { /* keep original if decode fails */ }
      }
      updateSelectedImage({ src: nextSrc });
    };
    reader.readAsDataURL(file);
  };

  const deleteSelectedImage = () => {
    const img = selectedImageRef.current;
    const editor = editorViewRef.current;
    if (!img || !editor || !editor.contains(img)) { clearSelectedImage(); return; }
    img.remove();
    selectedImageRef.current = null;
    setSelectedImageMeta(null);
    if (activeChapter) onEditorInput(activeChapter.id, editor.innerHTML);
  };

  const insertImage = (file: File | null) => {
    if (!file || !/^image\/(png|jpeg|webp)$/i.test(file.type) || file.size > 12 * 1024 * 1024) {
      if (file) setError(tr(language, { ro: 'Imaginea trebuie să fie PNG, JPEG sau WebP și sub 12 MB.', it: 'L’immagine deve essere PNG, JPEG o WebP e inferiore a 12 MB.', en: 'Image must be PNG, JPEG, or WebP and smaller than 12 MB.' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      let dataUrl = reader.result;
      if (/^data:image\/webp;base64,/i.test(dataUrl)) {
        try { dataUrl = await convertDataUrlToPng(dataUrl); } catch { /* keep original */ }
      }
      const editor = editorViewRef.current || document.querySelector<HTMLElement>('.books-editor');
      if (!editor) return;
      editor.focus();
      if (bookSelectionRef.current && editor.contains(bookSelectionRef.current.commonAncestorContainer)) { const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(bookSelectionRef.current); }
      document.execCommand('insertImage', false, dataUrl);
      editor.querySelectorAll<HTMLImageElement>('img').forEach((image) => {
        if (!image.style.maxWidth) image.style.maxWidth = '100%';
        if (!image.style.height) image.style.height = 'auto';
        if (!image.getAttribute('alt')) image.setAttribute('alt', file.name.replace(/\.[^.]+$/, ''));
      });
      if (activeChapter) onEditorInput(activeChapter.id, editor.innerHTML);
    };
    reader.readAsDataURL(file);
  };

  const pasteIntoEditor = (event: React.ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    const editor = event.currentTarget;
    editor.focus();
    const html = event.clipboardData.getData('text/html');
    const text = event.clipboardData.getData('text/plain');
    document.execCommand(html ? 'insertHTML' : 'insertText', false, html ? sanitizeBookHtml(html) : text);
    if (activeChapter) onEditorInput(activeChapter.id, editor.innerHTML);
  };

  const openChapterFromStory = (chapterId?: string) => {
    if (chapterId && active?.chapters.some((chapter) => chapter.id === chapterId)) setActiveChapterId(chapterId);
    setFocus(false);
    setWorkspaceView('manuscript');
  };

  const overviewAction = async (action: (project:SapiraBookProject)=>Promise<void>) => {
    if (!active || managementBusy || saveStateRef.current==='conflict' || saveStateRef.current==='error') return;
    setManagementBusy(true);
    setError('');
    setManagementNotice('');
    try { await action(active); } finally { setManagementBusy(false); }
  };

  if (!open) return <div className="desk-books-module" hidden />;
  const statusText = saveState === 'saving' ? tr(language, { ro: 'Se salvează…', it: 'Salvataggio…', en: 'Saving…' }) : saveState === 'saved' ? tr(language, { ro: 'Salvat local', it: 'Salvato in locale', en: 'Saved locally' }) : saveState === 'conflict' ? tr(language, { ro: 'Conflict de versiune', it: 'Conflitto di versione', en: 'Version conflict' }) : saveState === 'error' ? tr(language, { ro: 'Eroare la salvare', it: 'Errore di salvataggio', en: 'Save error' }) : tr(language, { ro: 'Modificări nesalvate', it: 'Modifiche non salvate', en: 'Unsaved changes' });

  return (
    <section className={`desk-books-module ${focus ? 'is-focus' : ''} desk-books-focus-width-${focusPreferences.width}`} data-language={language}>
      {active && <nav className="desk-books-secondary-nav" aria-label={tr(language, { ro: 'Navigare Sapira Books', it: 'Navigazione Sapira Books', en: 'Sapira Books navigation' })}>
        {(isColoringProject(active)
          ? (['library', 'overview', 'coloring', 'coloring-workshop', 'coloring-pages', 'publishing', 'coloring-cover', 'coloring-export'] as BooksView[])
          : (['library', 'overview', 'manuscript', 'characters', 'locations', 'scenes', 'timeline', 'notes', 'sessions', 'revisions', 'publishing'] as BooksView[])
        ).map((view) => {
          const label = {
            overview: { ro:'Prezentare', it:'Panoramica', en:'Overview' },
            library: { ro: 'Bibliotecă', it: 'Libreria', en: 'Library' },
            coloring: { ro: 'Ilustrații', it: 'Illustrazioni', en: 'Illustrations' },
            'coloring-workshop': { ro: 'Atelier imagine', it: 'Laboratorio immagini', en: 'Image Workshop' },
            'coloring-pages': { ro: 'Pagini', it: 'Pagine', en: 'Pages' },
            'coloring-cover': { ro: 'Copertă', it: 'Copertina', en: 'Cover' },
            'coloring-export': { ro: 'Export PDF', it: 'Export PDF', en: 'Export PDF' },
            manuscript: { ro: 'Manuscris', it: 'Manoscritto', en: 'Manuscript' },
            characters: { ro: 'Personaje', it: 'Personaggi', en: 'Characters' },
            locations: { ro: 'Locații', it: 'Luoghi', en: 'Locations' },
            scenes: { ro: 'Scene', it: 'Scene', en: 'Scenes' },
            timeline: { ro: 'Cronologie', it: 'Cronologia', en: 'Timeline' },
            notes: { ro: 'Notițe', it: 'Note', en: 'Notes' },
            sessions: { ro: 'Sesiuni', it: 'Sessioni', en: 'Sessions' },
            revisions: { ro: 'Revizuire', it: 'Revisione', en: 'Revision' },
            publishing: isColoringProject(active)
              ? { ro: 'Format carte', it: 'Formato libro', en: 'Book format' }
              : { ro: 'Publicare', it: 'Pubblicazione', en: 'Publishing' },
          }[view];
          return <button key={view} type="button" className={workspaceView === view ? 'is-active' : ''} aria-current={workspaceView === view ? 'page' : undefined} disabled={managementBusy || (view === 'overview' && studioDraft)}
            title={view === 'overview' && studioDraft ? tr(language,{ro:'Aplică sau anulează modificările locale înainte de a reveni.',it:'Applica o annulla le modifiche prima di tornare.',en:'Apply or discard local changes before returning.'}) : undefined}
            onClick={() => enterView(view)}>{tr(language, label)}</button>;
        })}
      </nav>}
        {error && <div className="desk-books-alert" role="alert">{error}<button onClick={() => setError('')} aria-label={tr(language, { ro: 'Închide', it: 'Chiudi', en: 'Dismiss' })}><X size={14} /></button></div>}
        {conflict && <div className="desk-books-alert" role="alert"><span>{tr(language, { ro: 'Acest proiect a fost modificat și în altă fereastră. Versiunea locală nu a fost suprascrisă.', it: 'Questo progetto è stato modificato anche in un’altra finestra. La versione locale non è stata sovrascritta.', en: 'This project changed in another window. Your local version was not overwritten.' })}</span><button className="sp-btn is-sm" onClick={() => void recoverConflict()}>{tr(language, { ro: 'Salvează ca proiect recuperat', it: 'Salva come progetto recuperato', en: 'Save as recovered project' })}</button><button className="sp-btn is-sm" onClick={() => { editorDraftRef.current = null; setActive(conflict); activeRef.current = conflict; setActiveChapterId(conflict.lastChapterId); setEditorResetKey((current) => current + 1); setConflict(null); saveStatus('saved'); }}>{tr(language, { ro: 'Încarcă versiunea externă', it: 'Carica versione esterna', en: 'Load external version' })}</button></div>}
      {!active || workspaceView === 'library' ? <>
        <header className="desk-books-library-head">
          <div className="desk-books-library-identity"><BooksBrand interfaceMode={interfaceMode} variant="logo" alt="Sapira Books" /><div><h1>{tr(language, { ro: 'Biblioteca', it: 'Libreria', en: 'Library' })}</h1><p>{tr(language, { ro: 'Spațiul tău local pentru manuscrise.', it: 'Il tuo spazio locale per i manoscritti.', en: 'Your local space for manuscripts.' })}</p></div></div>
          <div className="desk-books-head-actions"><button className="sp-btn" onClick={() => importRef.current?.click()} title={tr(language, { ro: 'Importă .spb sau backup .sapirabook', it: 'Importa .spb o backup .sapirabook', en: 'Import .spb or legacy .sapirabook' })}><img src="./icons/spb-document-32.png" alt="" width={16} height={16} style={{ objectFit: 'contain' }} />{tr(language, { ro: 'Importă .spb', it: 'Importa .spb', en: 'Import .spb' })}</button><button className="sp-btn is-primary" onClick={() => setShowCreate(true)}><Plus size={16} />{tr(language, { ro: 'Carte nouă', it: 'Nuovo libro', en: 'New book' })}</button></div>
        </header>
        <input ref={importRef} type="file" accept={`.${SAPIRA_BOOK_PROJECT_EXTENSION},.${LEGACY_SAPIRA_BOOK_PROJECT_EXTENSION},application/vnd.sapira.book+json,application/json`} hidden onChange={(event) => { void importFile(event.target.files?.[0] || null); event.target.value = ''; }} />

        <div className="desk-books-library-tools">
          <div className="desk-books-kind-filter" role="group" aria-label={tr(language, { ro: 'Filtru tip carte', it: 'Filtro tipo libro', en: 'Book type filter' })}>
            {([
              ['all', tr(language, { ro: 'Toate', it: 'Tutti', en: 'All' })],
              ['literary', tr(language, { ro: 'Literare', it: 'Letterari', en: 'Literary' })],
              ['coloring', tr(language, { ro: 'Colorat', it: 'Da colorare', en: 'Coloring' })],
            ] as const).map(([val, lbl]) => (
              <button key={val} type="button" className={`sp-btn is-sm${libraryKindFilter === val ? ' is-selected' : ''}`} onClick={() => setLibraryKindFilter(val)}>{lbl}</button>
            ))}
          </div>
          <label><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tr(language, { ro: 'Caută titlu sau autor…', it: 'Cerca titolo o autore…', en: 'Search title or author…' })} /></label><SapiraSelect className="is-auto" value={sort} ariaLabel={tr(language, { ro: 'Sortare', it: 'Ordina', en: 'Sort' })} options={[{ value: 'recent', label: tr(language, { ro: 'Modificate recent', it: 'Modificati di recente', en: 'Recently modified' }) }, { value: 'title', label: tr(language, { ro: 'Titlu A–Z', it: 'Titolo A–Z', en: 'Title A–Z' }) }]} onChange={(v) => setSort(v as 'recent' | 'title')} /><button className={`sp-btn is-sm ${showArchived ? 'is-selected' : ''}`} onClick={() => setShowArchived((value) => !value)}><Archive size={14} />{tr(language, { ro: showArchived ? 'Ascunde arhivate' : 'Afișează arhivate', it: showArchived ? 'Nascondi archiviati' : 'Mostra archiviati', en: showArchived ? 'Hide archived' : 'Show archived' })}</button>{projects.filter((project) => !project.archived).length > 0 && <button className="sp-btn is-sm" onClick={() => void openProject(projects.filter((project) => !project.archived).sort((a, b) => b.updatedAt - a.updatedAt)[0].id, true)}><BookOpen size={14} />{tr(language, { ro: 'Continuă ultima carte', it: 'Continua ultimo libro', en: 'Continue last book' })}</button>}</div>
        {loading ? <div className="desk-books-empty">{tr(language, { ro: 'Se deschide biblioteca…', it: 'Apertura libreria…', en: 'Opening library…' })}</div> : visibleProjects.length ? <div className="desk-books-grid">{visibleProjects.map((project) => {
          const isCol = isColoringProject(project);
          const words = isCol ? 0 : project.chapters.reduce((sum, chapter) => sum + wordCount(chapter), 0);
          const matCount = project.coloringStudio?.materials.length || 0;
          return <article className={`desk-books-card ${project.archived ? 'is-archived' : ''}`} key={project.id}>
            <button className="desk-books-cover" onClick={() => void openProject(project.id)} aria-label={`${tr(language, { ro: 'Deschide', it: 'Apri', en: 'Open' })} ${project.title}`}>{project.coverDataUrl ? <img src={project.coverDataUrl} alt="" /> : <BooksBrand interfaceMode={interfaceMode} variant="symbol" />}</button>
            <div className="desk-books-card-body"><div className="desk-books-card-title"><h2><button className="bo-open" onClick={()=>void openProject(project.id)}>{project.title}</button></h2><span className={`desk-books-kind-badge${isCol ? ' is-coloring' : ''}`}>{isCol ? tr(language, { ro: 'Colorat', it: 'Da colorare', en: 'Coloring' }) : tr(language, { ro: 'Literară', it: 'Letterario', en: 'Literary' })}</span>{project.archived && <span>{tr(language, { ro: 'Arhivată', it: 'Archiviato', en: 'Archived' })}</span>}</div><p>{project.author || tr(language, { ro: 'Autor nespecificat', it: 'Autore non indicato', en: 'Author not set' })}</p><small>{isCol ? `${matCount} ${tr(language, { ro: 'ilustrații', it: 'illustrazioni', en: 'illustrations' })} · ${project.coloringStudio?.collections.length || 0} ${tr(language, { ro: 'colecții', it: 'collezioni', en: 'collections' })}` : `${project.chapters.length} ${tr(language, { ro: 'capitole', it: 'capitoli', en: 'chapters' })} · ${words.toLocaleString(language)} ${tr(language, { ro: 'cuvinte', it: 'parole', en: 'words' })}`}</small><small>{tr(language, { ro: 'Modificată', it: 'Modificato', en: 'Edited' })} {new Date(project.updatedAt).toLocaleString(language)}</small><div className="desk-books-card-actions"><button className="sp-btn is-primary is-sm" onClick={() => void openProject(project.id, true)}>{tr(language, { ro: 'Continuă', it: 'Continua', en: 'Continue' })}</button><button className="sp-btn is-sm" onClick={() => void exportProject(project)} title={tr(language, { ro: 'Exportă proiect .spb', it: 'Esporta progetto .spb', en: 'Export .spb project' })}><Download size={14} /></button><button className="sp-btn is-sm" onClick={() => void duplicateProject(project)} title={tr(language, { ro: 'Duplică', it: 'Duplica', en: 'Duplicate' })}><Copy size={14} /></button><button className="sp-btn is-sm" onClick={() => void archiveProject(project)} title={tr(language, { ro: project.archived ? 'Dezarhivează' : 'Arhivează', it: project.archived ? 'Ripristina' : 'Archivia', en: project.archived ? 'Unarchive' : 'Archive' })}><Archive size={14} /></button><button className="sp-btn is-sm" disabled={active?.id===project.id && saveState!=='saved'} onClick={() => void removeProject(project)} title={tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Delete' })}><Trash2 size={14} /></button></div></div>
          </article>;
        })}</div> : <div className="desk-books-empty"><BooksBrand interfaceMode={interfaceMode} variant="symbol" className="desk-books-empty-symbol" alt="" /><h2>{tr(language, { ro: 'Biblioteca este pregătită.', it: 'La libreria è pronta.', en: 'Your library is ready.' })}</h2><p>{tr(language, { ro: 'Creează prima carte sau importă un backup. Nu adăugăm proiecte demonstrative.', it: 'Crea il primo libro o importa un backup. Non aggiungiamo progetti dimostrativi.', en: 'Create your first book or import a backup. No sample projects are added.' })}</p><button className="sp-btn is-primary" onClick={() => setShowCreate(true)}><Plus size={15} />{tr(language, { ro: 'Creează o carte', it: 'Crea un libro', en: 'Create a book' })}</button></div>}
      </> : <>
        {workspaceView === 'overview' && <>
          {saveState==='error' && <div className="bo-notice"><button type="button" className="sp-btn" onClick={()=>{setError(''); void persist();}}>
            {tr(language,{ro:'Salvează',it:'Salva',en:'Save'})}
          </button></div>}
          {managementNotice && <div role="status" className="bo-notice">{managementNotice}</div>}
          <BookOverview key={active.id} project={active} language={language} words={totalWords} status={statusText}
            saved={saveState==='saved'} blocked={saveState==='error'||saveState==='conflict'}
            kindLabel={isColoringProject(active) ? tr(language,{ro:'Carte de colorat',it:'Libro da colorare',en:'Coloring book'}) : KIND_LABELS[active.genre] ? tr(language,KIND_LABELS[active.genre]) : tr(language,{ro:'Nespecificat',it:'Non specificato',en:'Not specified'})}
            chapterLabels={{draft:tr(language,STATUS_LABELS.draft),writing:tr(language,STATUS_LABELS.writing),review:tr(language,STATUS_LABELS.review),complete:tr(language,STATUS_LABELS.complete)}}
            chapterId={activeChapterId} details={()=>setShowMeta(true)}
            navigate={to=>{
              if (managementBusy) return;
              if (to.view==='manuscript') {
                if (!active.chapters.length) addChapter();
                else if (!activeChapter) setActiveChapterId(active.chapters[0].id);
                setWritingMode('editor');
              }
              enterView(to.view,to);
            }}
            backup={()=>overviewAction(exportProject)} duplicate={()=>overviewAction(duplicateProject)} archive={()=>overviewAction(archiveProject)} />
        </>}
        <div className="desk-books-manuscript-view" hidden={workspaceView !== 'manuscript'}>
        <header className="desk-books-work-head"><button className="sp-btn is-sm" onClick={() => { if (saveTimer.current) window.clearTimeout(saveTimer.current); if (saveStateRef.current === 'dirty') void persist(); setWorkspaceView('library'); setFocus(false); }}><ChevronLeft size={15} />{tr(language, { ro: 'Bibliotecă', it: 'Libreria', en: 'Library' })}</button><div className="desk-books-work-title"><h1 title={active.title}>{active.title}</h1><span title={active.author}>{active.author || tr(language, { ro: 'Autor nespecificat', it: 'Autore non indicato', en: 'Author not set' })}</span></div><div className={`desk-books-save-state is-${saveState}`}><i />{statusText}</div><div className="desk-books-work-actions">{focus && <button className="sp-btn" aria-pressed={focusPreferences.toolbarVisible} onClick={() => setFocusPreferences((value) => ({ ...value, toolbarVisible: !value.toolbarVisible }))}>{tr(language, { ro: focusPreferences.toolbarVisible ? 'Ascunde formatarea' : 'Formatare', it: focusPreferences.toolbarVisible ? 'Nascondi formattazione' : 'Formato', en: focusPreferences.toolbarVisible ? 'Hide formatting' : 'Formatting' })}</button>}<button className="sp-btn" onClick={() => { setFocus(false); setWorkspaceView('sessions'); }}><Clock3 size={15} />{tr(language, { ro: 'Sesiuni', it: 'Sessioni', en: 'Sessions' })}</button><button className="sp-btn" aria-expanded={focusOptionsOpen} onClick={() => setFocusOptionsOpen((value) => !value)}>{tr(language, { ro: 'Opțiuni Focus', it: 'Opzioni Focus', en: 'Focus options' })}<ChevronDown size={13} /></button><button className="sp-btn" onClick={() => { if (!focus) setFocusPreferences((value) => ({ ...value, toolbarVisible: false })); setFocus((value) => !value); }}><Focus size={15} />{focus ? tr(language, { ro: 'Ieși din Focus', it: 'Esci da Focus', en: 'Exit Focus' }) : tr(language, { ro: 'Focus', it: 'Focus', en: 'Focus' })}</button>{!focus && <button className="sp-btn" onClick={() => setShowMeta(true)}><Info size={15} />{tr(language, { ro: 'Detalii', it: 'Dettagli', en: 'Details' })}</button>}</div>{focusOptionsOpen && <FocusOptions preferences={focusPreferences} language={language} onChange={(patch) => setFocusPreferences((value) => ({ ...value, ...patch }))} />}
        </header>
        <nav className="desk-books-writing-modes" aria-label={tr(language, { ro: 'Mod de lucru', it: 'Modalità di lavoro', en: 'Writing mode' })}><button type="button" className={writingMode === 'editor' ? 'is-active' : ''} aria-current={writingMode === 'editor' ? 'page' : undefined} onClick={() => setWritingMode('editor')}>{tr(language, { ro: 'Editor', it: 'Editor', en: 'Editor' })}</button><button type="button" className={writingMode === 'navigator' ? 'is-active' : ''} aria-current={writingMode === 'navigator' ? 'page' : undefined} onClick={() => setWritingMode('navigator')}>{tr(language, { ro: 'Navigator', it: 'Navigatore', en: 'Navigator' })}</button></nav>

        <div className="desk-books-workspace">
          {!focus && showLeft && (writingMode === 'navigator' ? <ManuscriptNavigator language={language} project={active} query={findText} onQuery={setFindText} scope={searchScope} onScope={setSearchScope} caseSensitive={caseSensitive} onCaseSensitive={setCaseSensitive} results={searchResults} indexing={searchIndexing} selected={selectedResult} onSelect={(index) => void navigateToResult(index)} onStep={navigateResultBy} onReplace={() => { setReplaceText(''); setShowReplacePreview(true); }} /> : <aside className="desk-books-outline"><div className="desk-books-pane-head"><strong>{tr(language, { ro: 'Structură', it: 'Struttura', en: 'Structure' })}</strong><div className="desk-books-chapter-add-actions"><button className="sp-icon-btn" onClick={() => addChapter()} title={tr(language, { ro: 'Adaugă capitol', it: 'Aggiungi capitolo', en: 'Add chapter' })}><Plus size={15} /></button>{activeChapter && <button className="sp-icon-btn" onClick={() => addChapter(activeChapter.parentId || activeChapter.id)} title={tr(language, { ro: 'Adaugă subcapitol', it: 'Aggiungi sottocapitolo', en: 'Add subchapter' })}>↳</button>}</div></div><div className="desk-books-chapter-list">{active.chapters.filter((chapter) => !chapter.parentId || !collapsedChapterIds.includes(chapter.parentId)).map((chapter, index) => <div key={chapter.id} className={`desk-books-chapter ${activeChapterId === chapter.id ? 'is-active' : ''} ${chapter.parentId ? 'is-subchapter' : ''}`} draggable onDragStart={() => setDragChapterId(chapter.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (dragChapterId) reorderChapter(dragChapterId, chapter.id); setDragChapterId(null); }}><button title={chapter.title} aria-current={chapter.id === activeChapterId ? 'true' : undefined} onClick={() => void setChapter(chapter.id)}><small>{String(index + 1).padStart(2, '0')}</small><span>{chapter.title}</span><em>{wordCount(chapter).toLocaleString(language)}</em></button>{active.chapters.some((item) => item.parentId === chapter.id) && <button className="chapter-more" aria-label={tr(language, { ro: collapsedChapterIds.includes(chapter.id) ? 'Extinde subcapitolele' : 'Restrânge subcapitolele', it: collapsedChapterIds.includes(chapter.id) ? 'Espandi sottocapitoli' : 'Comprimi sottocapitoli', en: collapsedChapterIds.includes(chapter.id) ? 'Expand subchapters' : 'Collapse subchapters' })} onClick={(event) => { event.stopPropagation(); setCollapsedChapterIds((current) => current.includes(chapter.id) ? current.filter((id) => id !== chapter.id) : [...current, chapter.id]); }}>{collapsedChapterIds.includes(chapter.id) ? '＋' : '−'}</button>}<button className="chapter-more" title={tr(language, { ro: 'Redenumește capitolul', it: 'Rinomina capitolo', en: 'Rename chapter' })} onClick={() => { const title = window.prompt(tr(language, { ro: 'Titlul capitolului', it: 'Titolo del capitolo', en: 'Chapter title' }), chapter.title); if (title?.trim()) updateChapter(chapter.id, { title: title.trim() }); }}>···</button><button className="chapter-more" title={tr(language, { ro: 'Duplică capitolul', it: 'Duplica capitolo', en: 'Duplicate chapter' })} onClick={() => duplicateChapter(chapter)}><Copy size={12} /></button><button className="chapter-more" title={tr(language, { ro: 'Șterge capitolul', it: 'Elimina capitolo', en: 'Delete chapter' })} onClick={() => removeChapter(chapter)}><Trash2 size={12} /></button></div>)}</div><button className="desk-books-add-chapter" onClick={() => addChapter()}><Plus size={14} />{tr(language, { ro: 'Adaugă capitol', it: 'Aggiungi capitolo', en: 'Add chapter' })}</button><button className="desk-books-add-chapter" style={{ marginTop: 0 }} onClick={() => manuscriptImportRef.current?.click()} title={tr(language, { ro: 'Importă DOCX, ODT, MD sau TXT și împarte automat după Titlu 1', it: 'Importa DOCX, ODT, MD o TXT dividendo per Titolo 1', en: 'Import DOCX, ODT, MD, or TXT and auto-split by Heading 1' })}><FileUp size={14} />{tr(language, { ro: 'Importă DOCX / ODT', it: 'Importa DOCX / ODT', en: 'Import DOCX / ODT' })}</button><input ref={manuscriptImportRef} type="file" accept=".docx,.odt,.md,.txt,.rtf" hidden onChange={(event) => { void importManuscriptDocFile(event.target.files?.[0] || null); event.target.value = ''; }} /></aside>)}
          <main className="desk-books-editor-column"><input ref={imageRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => { insertImage(event.target.files?.[0] || null); event.target.value = ''; }} /><input ref={replaceImageRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => { replaceSelectedImageFile(event.target.files?.[0] || null); event.target.value = ''; }} /><div ref={toolbarRef} className={`desk-books-editor-toolbar ${focus && !focusPreferences.toolbarVisible ? 'is-focus-hidden' : ''}`} role="toolbar" aria-label={tr(language, { ro: 'Formatare manuscris', it: 'Formattazione manoscritto', en: 'Manuscript formatting' })}>
              <div className="desk-books-tool-group desk-books-tool-history">
                <button type="button" title={tr(language, { ro: 'Anulează (⌘Z / Ctrl+Z)', it: 'Annulla (⌘Z / Ctrl+Z)', en: 'Undo (⌘Z / Ctrl+Z)' })} aria-label={tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Undo' })} onMouseDown={(event) => event.preventDefault()} onClick={() => tool('undo')}>↶</button>
                <button type="button" title={tr(language, { ro: 'Refă (⌘⇧Z / Ctrl+Y)', it: 'Ripeti (⌘⇧Z / Ctrl+Y)', en: 'Redo (⌘⇧Z / Ctrl+Y)' })} aria-label={tr(language, { ro: 'Refă', it: 'Ripeti', en: 'Redo' })} onMouseDown={(event) => event.preventDefault()} onClick={() => tool('redo')}>↷</button>
              </div>
              <div className="desk-books-tool-group desk-books-tool-font">
                <SapiraSelect
                  className="desk-books-font-select is-compact"
                  ariaLabel={tr(language, { ro: 'Familie font', it: 'Famiglia font', en: 'Font family' })}
                  value={bookFontFamily}
                  onFocusTrigger={captureBookSelection}
                  options={[
                    { value: 'Georgia', label: 'Georgia', style: { fontFamily: 'Georgia, serif' } },
                    ...FONT_FAMILIES.map((font) => ({ value: font.family, label: font.family, style: { fontFamily: font.family } })),
                  ]}
                  onChange={(v) => { setBookFontFamily(v); tool('fontName', v); }}
                />
              </div>
              <div ref={fontSizeMenuRef} className="desk-books-tool-group desk-books-tool-size">
                <button type="button" className={`desk-books-size-trigger ${showFontSizeMenu ? 'is-open' : ''}`} aria-expanded={showFontSizeMenu} aria-controls="desk-books-size-menu" aria-label={tr(language, { ro: 'Dimensiune font', it: 'Dimensione font', en: 'Font size' })} title={tr(language, { ro: 'Dimensiune font', it: 'Dimensione font', en: 'Font size' })} onMouseDown={(event) => { event.preventDefault(); captureBookSelection(); }} onClick={() => setShowFontSizeMenu((value) => !value)}><span>{bookFontSize} pt</span><ChevronDown size={13} /></button>
                {showFontSizeMenu && <div id="desk-books-size-menu" className="desk-books-size-menu" role="group" aria-label={tr(language, { ro: 'Dimensiune font', it: 'Dimensione font', en: 'Font size' })}>
                  <strong className="desk-books-size-menu-title">{tr(language, { ro: 'Dimensiune font', it: 'Dimensione font', en: 'Font size' })}</strong>
                  {([
                    { label: { ro: 'Mic', it: 'Piccolo', en: 'Small' }, sizes: [8, 9, 10, 11, 12, 13, 14] },
                    { label: { ro: 'Corp', it: 'Testo', en: 'Body' }, sizes: [16, 18, 20, 22, 24, 28] },
                    { label: { ro: 'Titluri', it: 'Titoli', en: 'Headings' }, sizes: [32, 36, 40, 48] },
                    { label: { ro: 'Afișaj', it: 'Grande formato', en: 'Display' }, sizes: [54, 60, 72, 80, 96, 100] },
                  ] as const).map((group) => <section className="desk-books-size-section" key={group.label.en}>
                    <span>{tr(language, group.label)}</span>
                    <div className="desk-books-size-grid">{group.sizes.map((size) => <button type="button" key={size} aria-pressed={bookFontSize === size} className={bookFontSize === size ? 'is-selected' : ''} onMouseDown={(event) => { event.preventDefault(); captureBookSelection(); }} onClick={() => { applyBookFontSize(size); setShowFontSizeMenu(false); }}>{size}</button>)}</div>
                  </section>)}
                  <div className="desk-books-size-custom"><label>{tr(language, { ro: 'Personalizat', it: 'Personalizzato', en: 'Custom' })}<span className="desk-books-size-input"><input type="number" min="1" max="1000" step="1" aria-label={tr(language, { ro: 'Dimensiune personalizată în puncte', it: 'Dimensione personalizzata in punti', en: 'Custom font size in points' })} value={customBookFontSize} onChange={(event) => setCustomBookFontSize(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && customBookFontSize.trim()) { event.preventDefault(); const value = Number(customBookFontSize); if (Number.isFinite(value)) { applyBookFontSize(value); setShowFontSizeMenu(false); } } }} /><span>pt</span></span></label><button type="button" disabled={!customBookFontSize.trim()} onMouseDown={(event) => { event.preventDefault(); captureBookSelection(); }} onClick={() => { const value = Number(customBookFontSize); if (Number.isFinite(value)) { applyBookFontSize(value); setShowFontSizeMenu(false); } }}>{tr(language, { ro: 'Aplică', it: 'Applica', en: 'Apply' })}</button></div>
                </div>}
              </div>
              <div className="desk-books-tool-group desk-books-tool-paragraph">
                <button type="button" className={`desk-books-toolbar-menu-trigger ${writingDropdown === 'paragraph' ? 'is-open' : ''}`} aria-haspopup="true" aria-expanded={writingDropdown === 'paragraph'} title={tr(language, { ro: 'Stil paragraf', it: 'Stile paragrafo', en: 'Paragraph style' })} onMouseDown={(event) => { event.preventDefault(); captureBookSelection(); }} onClick={() => setWritingDropdown((value) => value === 'paragraph' ? null : 'paragraph')}><span>{paragraphStyle === 'p' ? tr(language, { ro: 'Paragraf', it: 'Paragrafo', en: 'Paragraph' }) : tr(language, { ro: 'Titlu 2', it: 'Titolo 2', en: 'Heading 2' })}</span><ChevronDown size={13} /></button>
                {writingDropdown === 'paragraph' && <div className="desk-books-toolbar-menu" role="menu" aria-label={tr(language, { ro: 'Stil paragraf', it: 'Stile paragrafo', en: 'Paragraph style' })}>{(['p', 'h2'] as const).map((style) => <button type="button" role="menuitemradio" aria-checked={paragraphStyle === style} className={paragraphStyle === style ? 'is-selected' : ''} key={style} onMouseDown={(event) => event.preventDefault()} onClick={() => { setParagraphStyle(style); tool('formatBlock', style); setWritingDropdown(null); }}>{paragraphStyle === style && <Check size={14} />}{style === 'p' ? tr(language, { ro: 'Paragraf', it: 'Paragrafo', en: 'Paragraph' }) : tr(language, { ro: 'Titlu 2', it: 'Titolo 2', en: 'Heading 2' })}</button>)}</div>}
              </div>
              <div className="desk-books-tool-group desk-books-tool-inline">
                <button type="button" className={formatState.bold ? 'is-active' : ''} data-mixed={formatState.boldMixed || undefined} aria-pressed={formatState.bold} title={tr(language, { ro: 'Aldine (⌘B / Ctrl+B)', it: 'Grassetto (⌘B / Ctrl+B)', en: 'Bold (⌘B / Ctrl+B)' })} aria-label={tr(language, { ro: 'Aldine', it: 'Grassetto', en: 'Bold' })} onMouseDown={(event) => event.preventDefault()} onClick={() => tool('bold')}><BoldIcon size={17} /></button>
                <button type="button" className={formatState.italic ? 'is-active' : ''} data-mixed={formatState.italicMixed || undefined} aria-pressed={formatState.italic} title={tr(language, { ro: 'Cursiv (⌘I / Ctrl+I)', it: 'Corsivo (⌘I / Ctrl+I)', en: 'Italic (⌘I / Ctrl+I)' })} aria-label={tr(language, { ro: 'Cursiv', it: 'Corsivo', en: 'Italic' })} onMouseDown={(event) => event.preventDefault()} onClick={() => tool('italic')}><ItalicIcon size={17} /></button>
                <button type="button" className={formatState.underline ? 'is-active' : ''} data-mixed={formatState.underlineMixed || undefined} aria-pressed={formatState.underline} title={tr(language, { ro: 'Subliniat (⌘U / Ctrl+U)', it: 'Sottolineato (⌘U / Ctrl+U)', en: 'Underline (⌘U / Ctrl+U)' })} aria-label={tr(language, { ro: 'Subliniat', it: 'Sottolineato', en: 'Underline' })} onMouseDown={(event) => event.preventDefault()} onClick={() => tool('underline')}><UnderlineIcon size={17} /></button>
              </div>
              <div className="desk-books-tool-group desk-books-tool-dropdowns">
                <div className="desk-books-toolbar-menu-wrap"><button type="button" className={`desk-books-toolbar-icon-trigger ${writingDropdown === 'alignment' ? 'is-open' : ''}`} aria-label={tr(language, { ro: 'Aliniere', it: 'Allineamento', en: 'Alignment' })} aria-haspopup="true" aria-expanded={writingDropdown === 'alignment'} title={tr(language, { ro: 'Aliniere', it: 'Allineamento', en: 'Alignment' })} onMouseDown={(event) => { event.preventDefault(); captureBookSelection(); }} onClick={() => setWritingDropdown((value) => value === 'alignment' ? null : 'alignment')}><AlignLeft size={17} /><ChevronDown size={12} /></button>{writingDropdown === 'alignment' && <div className="desk-books-toolbar-menu" role="menu" aria-label={tr(language, { ro: 'Aliniere', it: 'Allineamento', en: 'Alignment' })}><button type="button" role="menuitem" onMouseDown={(event) => event.preventDefault()} onClick={() => { tool('justifyLeft'); setWritingDropdown(null); }}>{tr(language, { ro: 'La stânga', it: 'Sinistra', en: 'Left' })}</button><button type="button" role="menuitem" onMouseDown={(event) => event.preventDefault()} onClick={() => { tool('justifyCenter'); setWritingDropdown(null); }}>{tr(language, { ro: 'Centrat', it: 'Centrato', en: 'Center' })}</button><button type="button" role="menuitem" onMouseDown={(event) => event.preventDefault()} onClick={() => { tool('justifyRight'); setWritingDropdown(null); }}>{tr(language, { ro: 'La dreapta', it: 'Destra', en: 'Right' })}</button><button type="button" role="menuitem" onMouseDown={(event) => event.preventDefault()} onClick={() => { tool('justifyFull'); setWritingDropdown(null); }}>{tr(language, { ro: 'Justificat', it: 'Giustificato', en: 'Justify' })}</button></div>}</div>
                <div className="desk-books-toolbar-menu-wrap"><button type="button" className={`desk-books-toolbar-icon-trigger ${writingDropdown === 'lists' ? 'is-open' : ''}`} aria-label={tr(language, { ro: 'Liste', it: 'Elenchi', en: 'Lists' })} aria-haspopup="true" aria-expanded={writingDropdown === 'lists'} title={tr(language, { ro: 'Liste', it: 'Elenchi', en: 'Lists' })} onMouseDown={(event) => { event.preventDefault(); captureBookSelection(); }} onClick={() => setWritingDropdown((value) => value === 'lists' ? null : 'lists')}><List size={17} /><ChevronDown size={12} /></button>{writingDropdown === 'lists' && <div className="desk-books-toolbar-menu" role="menu" aria-label={tr(language, { ro: 'Liste', it: 'Elenchi', en: 'Lists' })}><button type="button" role="menuitem" onMouseDown={(event) => event.preventDefault()} onClick={() => { tool('insertUnorderedList'); setWritingDropdown(null); }}>{tr(language, { ro: 'Listă cu marcatori', it: 'Elenco puntato', en: 'Bulleted list' })}</button><button type="button" role="menuitem" onMouseDown={(event) => event.preventDefault()} onClick={() => { tool('insertOrderedList'); setWritingDropdown(null); }}>{tr(language, { ro: 'Listă numerotată', it: 'Elenco numerato', en: 'Numbered list' })}</button></div>}</div>
              </div>
              <div className="desk-books-tool-group desk-books-tool-indent" role="group" aria-label={tr(language, { ro: 'Riglă și indentare', it: 'Righello e rientro', en: 'Ruler and indentation' })}>
                <button type="button" className={showRuler ? 'is-active' : ''} aria-pressed={showRuler} aria-label={tr(language, { ro: showRuler ? 'Ascunde rigla' : 'Afișează rigla', it: showRuler ? 'Nascondi righello' : 'Mostra righello', en: showRuler ? 'Hide ruler' : 'Show ruler' })} title={tr(language, { ro: showRuler ? 'Ascunde rigla' : 'Afișează rigla', it: showRuler ? 'Nascondi righello' : 'Mostra righello', en: showRuler ? 'Hide ruler' : 'Show ruler' })} onMouseDown={(event) => event.preventDefault()} onClick={() => setShowRuler((value) => !value)}><Ruler size={17} /></button>
                <button type="button" aria-label={tr(language, { ro: 'Micșorează indentarea', it: 'Riduci rientro', en: 'Decrease indent' })} title={tr(language, { ro: 'Micșorează indentarea', it: 'Riduci rientro', en: 'Decrease indent' })} onMouseDown={captureBookSelection} onClick={() => tool('outdent')}><IndentDecrease size={16} /></button>
                <button type="button" aria-label={tr(language, { ro: 'Mărește indentarea', it: 'Aumenta rientro', en: 'Increase indent' })} title={tr(language, { ro: 'Mărește indentarea', it: 'Aumenta rientro', en: 'Increase indent' })} onMouseDown={captureBookSelection} onClick={() => tool('indent')}><IndentIncrease size={16} /></button>
              </div>
              <div className="desk-books-tool-group desk-books-tool-bookmark"><button type="button" onMouseDown={captureBookSelection} onClick={addManuscriptBookmark} title={tr(language, { ro: 'Adaugă marcaj la selecție sau cursor', it: 'Aggiungi segnalibro alla selezione o al cursore', en: 'Bookmark selection or cursor' })}><Bookmark size={17} /><span>{tr(language, { ro: 'Marcaj', it: 'Segnalibro', en: 'Bookmark' })}</span></button></div>
              <div ref={moreToolsRef} className="desk-books-tool-group desk-books-tool-more"><button type="button" aria-expanded={moreToolsOpen} aria-haspopup="true" title={tr(language, { ro: 'Mai multe instrumente', it: 'Altri strumenti', en: 'More tools' })} onMouseDown={(event) => event.preventDefault()} onClick={() => setMoreToolsOpen((value) => !value)}><MoreHorizontal size={18} /><span>{tr(language, { ro: 'Mai multe', it: 'Altro', en: 'More' })}</span><ChevronDown size={13} /></button>{moreToolsOpen && <div className="desk-books-more-menu" role="group" aria-label={tr(language, { ro: 'Mai multe instrumente', it: 'Altri strumenti', en: 'More tools' })} onKeyDown={(event) => { if (event.key === 'Escape') { setMoreToolsOpen(false); editorViewRef.current?.focus(); } }}>
                <label className="desk-books-more-label">{tr(language, { ro: 'Stil paragraf', it: 'Stile paragrafo', en: 'Paragraph style' })}<select aria-label={tr(language, { ro: 'Stil paragraf', it: 'Stile paragrafo', en: 'Paragraph style' })} onFocus={captureBookSelection} value={paragraphStyle} onChange={(event) => { const style = event.target.value as 'p' | 'h2'; setParagraphStyle(style); tool('formatBlock', style); }}><option value="p">{tr(language, { ro: 'Paragraf', it: 'Paragrafo', en: 'Paragraph' })}</option><option value="h2">{tr(language, { ro: 'Titlu 2', it: 'Titolo 2', en: 'Heading 2' })}</option></select></label>
                <label className="desk-books-more-label">{tr(language, { ro: 'Spațiere între rânduri', it: 'Interlinea', en: 'Line spacing' })}<select aria-label={tr(language, { ro: 'Spațiere între rânduri', it: 'Interlinea', en: 'Line spacing' })} value={lineHeight} onFocus={captureBookSelection} onChange={(event) => { const value = event.target.value; setLineHeight(value); const editor = editorViewRef.current; if (!editor) return; editor.focus(); if (bookSelectionRef.current && editor.contains(bookSelectionRef.current.commonAncestorContainer)) { const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(bookSelectionRef.current); } const selection = window.getSelection(); const block = selection?.anchorNode?.parentElement?.closest<HTMLElement>('p,div,li,h1,h2,h3'); (block && editor.contains(block) ? block : editor).style.lineHeight = value; if (activeChapter) onEditorInput(activeChapter.id, editor.innerHTML); }}>{['1.3','1.5','1.7','2'].map((value) => <option key={value} value={value}>{value}×</option>)}</select></label>
                <button type="button" onMouseDown={captureBookSelection} onClick={() => { setMoreToolsOpen(false); imageRef.current?.click(); }}><ImagePlus size={16} />{tr(language, { ro: 'Inserează imagine', it: 'Inserisci immagine', en: 'Insert image' })}</button>
                <button type="button" onMouseDown={captureBookSelection} onClick={insertManuscriptFootnote}><Superscript size={15} />{tr(language, { ro: 'Inserează notă de subsol', it: 'Inserisci nota a piè di pagina', en: 'Insert footnote' })}</button>
                <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={runSmartTypographyOnActiveChapter}><Sparkles size={15} />{tr(language, { ro: 'Tipografie inteligentă („…” / —)', it: 'Tipografia intelligente («…» / —)', en: 'Smart typography (“…” / —)' })}</button>
                <label className="desk-books-more-label">{tr(language, { ro: 'Caracter special', it: 'Carattere speciale', en: 'Special character' })}<select aria-label={tr(language, { ro: 'Caractere speciale', it: 'Caratteri speciali', en: 'Special characters' })} value="" onFocus={captureBookSelection} onChange={(event) => { if (event.target.value) tool('insertText', event.target.value); event.target.value = ''; }}><option value="">Ω</option>{['„','”','—','–','€','§','©','®','™','•','✓','×','÷','±','°','…'].map((char) => <option key={char} value={char}>{char}</option>)}</select></label>
                <div className="desk-books-more-row"><button type="button" onClick={() => setPageView((value) => !value)}>{pageView ? tr(language, { ro: 'Vizualizare continuă', it: 'Vista continua', en: 'Continuous view' }) : tr(language, { ro: 'Vizualizare pagină', it: 'Vista pagina', en: 'Page view' })}</button><span className="desk-books-more-zoom"><button type="button" aria-label={tr(language, { ro: 'Micșorează zoom-ul', it: 'Riduci zoom', en: 'Zoom out' })} onClick={() => setZoom((value) => Math.max(50, value - 10))}>−</button>{zoom}%<button type="button" aria-label={tr(language, { ro: 'Mărește zoom-ul', it: 'Aumenta zoom', en: 'Zoom in' })} onClick={() => setZoom((value) => Math.min(200, value + 10))}>+</button></span></div>
                <div className="desk-books-more-row"><button type="button" onClick={() => setShowLeft((value) => !value)}><FolderOpen size={16} />{tr(language, { ro: showLeft ? 'Ascunde structura' : 'Arată structura', it: showLeft ? 'Nascondi struttura' : 'Mostra struttura', en: showLeft ? 'Hide chapters' : 'Show chapters' })}</button><button type="button" onClick={() => setShowRight((value) => !value)}><Info size={16} />{tr(language, { ro: showRight ? 'Ascunde inspectorul' : 'Arată inspectorul', it: showRight ? 'Nascondi ispettore' : 'Mostra ispettore', en: showRight ? 'Hide inspector' : 'Show inspector' })}</button></div>
              </div>}</div>
            </div>

            {selectedImageMeta && <div className="desk-books-image-toolbar" role="toolbar" aria-label={tr(language, { ro: 'Editare imagine manuscris', it: 'Modifica immagine manoscritto', en: 'Edit manuscript image' })}>
              <span className="desk-books-image-toolbar-label">{tr(language, { ro: 'Imagine', it: 'Immagine', en: 'Image' })}</span>
              <div className="desk-books-image-toolbar-group">
                {[25, 50, 75, 100].map((pct) => (
                  <button key={pct} type="button" className={selectedImageMeta.widthPct === pct ? 'is-active' : ''} onClick={() => updateSelectedImage({ widthPct: pct })}>{pct}%</button>
                ))}
                <input type="range" min={15} max={100} step={5} value={selectedImageMeta.widthPct} aria-label={tr(language, { ro: 'Lățime imagine', it: 'Larghezza immagine', en: 'Image width' })} onChange={(event) => updateSelectedImage({ widthPct: Number(event.target.value) })} />
              </div>
              <div className="desk-books-image-toolbar-group">
                {(['left', 'center', 'right'] as const).map((align) => (
                  <button key={align} type="button" className={selectedImageMeta.align === align ? 'is-active' : ''} onClick={() => updateSelectedImage({ align })}>
                    {align === 'left' ? tr(language, { ro: 'Stânga', it: 'Sinistra', en: 'Left' }) : align === 'center' ? tr(language, { ro: 'Centrat', it: 'Centrato', en: 'Center' }) : tr(language, { ro: 'Dreapta', it: 'Destra', en: 'Right' })}
                  </button>
                ))}
              </div>
              <label className="desk-books-image-toolbar-alt">
                <span>{tr(language, { ro: 'Text alt', it: 'Testo alt', en: 'Alt text' })}</span>
                <input type="text" value={selectedImageMeta.alt} placeholder={tr(language, { ro: 'Descriere imagine…', it: 'Descrizione immagine…', en: 'Image description…' })} onChange={(event) => updateSelectedImage({ alt: event.target.value })} />
              </label>
              {selectedImageMeta.isNonPdfFormat && (
                <button type="button" className="is-accent" onClick={() => void convertSelectedImageToPng()}>
                  {tr(language, { ro: 'Convertește în PNG (PDF)', it: 'Converti in PNG (PDF)', en: 'Convert to PNG (PDF)' })}
                </button>
              )}
              <button type="button" onClick={() => replaceImageRef.current?.click()}>
                <ImagePlus size={14} />{tr(language, { ro: 'Înlocuiește', it: 'Sostituisci', en: 'Replace' })}
              </button>
              <button type="button" className="is-danger" onClick={deleteSelectedImage}>
                <Trash2 size={14} />{tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Delete' })}
              </button>
              <button type="button" aria-label={tr(language, { ro: 'Închide editarea imaginii', it: 'Chiudi modifica immagine', en: 'Close image editor' })} onClick={clearSelectedImage}><X size={14} /></button>
            </div>}

            <div ref={bookPageWrapRef} className={`desk-books-page-wrap ${pageView ? 'is-page' : 'is-continuous'}`} onScroll={handleBookStageScroll} onWheel={() => { manualScrollUntilRef.current = Date.now() + 1200; }} onTouchMove={() => { manualScrollUntilRef.current = Date.now() + 1200; }}>
              {showRuler && <div className="desk-books-ruler" style={{ zoom: zoom / 100 }} role="img" aria-label={tr(language, { ro: 'Riglă orizontală pentru orientarea în pagină', it: 'Righello orizzontale per orientarsi nella pagina', en: 'Horizontal ruler for page orientation' })}><div className="desk-books-ruler-track">{Array.from({ length: 17 }, (_, index) => <span className={index % 2 === 0 ? 'is-major' : ''} key={index}>{index % 2 === 0 ? index : ''}</span>)}</div></div>}
              <article ref={bookPageSheetRef} className="desk-books-page" style={{ zoom: zoom / 100, ...(pageView ? { minHeight: `${bookPageCount * BOOKS_PAGE_HEIGHT_PX}px` } : {}) }}>
                {pageView && Array.from({ length: bookPageCount }, (_, pi) => (
                  <div key={`bk-pg-${pi}`} className="desk-page-guide-layer" aria-hidden="true">
                    {pi > 0 && (
                      <div className="desk-page-divider-band" style={{ top: `${pi * BOOKS_PAGE_HEIGHT_PX}px` }}>
                        <span>{tr(language, { ro: `Pagina ${pi + 1}`, it: `Pagina ${pi + 1}`, en: `Page ${pi + 1}` })}</span>
                      </div>
                    )}
                    <span className="desk-page-footer-badge" style={{ top: `${(pi + 1) * BOOKS_PAGE_HEIGHT_PX - 26}px` }}>
                      {pi + 1} / {bookPageCount}
                    </span>
                  </div>
                ))}
                <div className="desk-books-page-kicker">{active.title}</div>
                <h2>{activeChapter?.title || tr(language, { ro: 'Capitol nou', it: 'Nuovo capitolo', en: 'New chapter' })}</h2>
                <div
                  ref={editorViewRef}
                  className={`books-editor ${focus && focusPreferences.typewriter ? 'is-typewriter' : ''}`}
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck
                  onClick={(event) => { const target = event.target as HTMLElement | null; if (target && target.tagName === 'IMG') { selectManuscriptImage(target as HTMLImageElement); } else if (selectedImageRef.current) { clearSelectedImage(); } }}
                  onCompositionStart={(event) => { compositionStartHtmlRef.current = event.currentTarget.innerHTML; }}
                  onCompositionEnd={(event) => { if (activeChapter && compositionStartHtmlRef.current !== null) recordComposedWordDelta(activeChapter.id, compositionStartHtmlRef.current, event.currentTarget.innerHTML); compositionStartHtmlRef.current = null; }}
                  onMouseUp={() => { captureBookSelection(); syncBookPageFromCaret(); }}
                  onKeyUp={() => { captureBookSelection(); syncBookPageFromCaret(); }}
                  onKeyDown={(event) => {
                    if (event.altKey && (event.key === 'PageDown' || event.key === 'PageUp')) {
                      event.preventDefault();
                      goToBookPage(bookCurrentPage + (event.key === 'PageDown' ? 1 : -1));
                    } else if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                      event.preventDefault();
                      const label = tr(language, { ro: 'Sfârșit de pagină', it: 'Interruzione di pagina', en: 'Page Break' });
                      tool('insertHTML', `<div class="desk-page-break" contenteditable="false"><span>— ${label} —</span></div><p><br></p>`);
                      window.requestAnimationFrame(() => { recomputeBookPagination(); syncBookPageFromCaret(); });
                    }
                  }}
                  onPaste={pasteIntoEditor}
                  onInput={(event) => {
                    if (activeChapter) onEditorInput(activeChapter.id, event.currentTarget.innerHTML, Boolean(event.nativeEvent.isComposing));
                    recomputeBookPagination();
                    syncBookPageFromCaret();
                  }}
                />
              </article>
            </div>
          </main>
          {!focus && showRight && active && (writingMode === 'navigator' ? <ManuscriptBookmarksPanel language={language} project={active} chapterId={activeChapterId} selectedId={selectedBookmarkId} onNavigate={(bookmark) => void navigateToBookmark(bookmark)} onRename={(id, label) => updateManuscriptBookmark(id, { label })} onRemove={(id) => updateProject({ manuscriptBookmarks: (active.manuscriptBookmarks || []).filter((bookmark) => bookmark.id !== id) })} onReanchor={reanchorBookmarkAtSelection} onChapter={(id) => void setChapter(id)} /> : <StoryInspector project={active} chapter={activeChapter} language={language} tab={inspectorTab} onTab={setInspectorTab} onChapterChange={(patch) => activeChapter && updateChapter(activeChapter.id, patch)} onTargetChange={(value) => updateProject({ targetWords: value })} chapterWords={activeChapter ? (editorDraftRef.current?.chapterId === activeChapter.id && draftWordCount !== null ? draftWordCount : wordCount(activeChapter)) : 0} totalWords={totalWords} onOpenStory={(view, entityId) => { setStudioSelection(entityId); setWorkspaceView(view); }} />)}
        </div>
        <footer className="desk-books-statusbar">
          <div className="desk-status-pager" role="group" aria-label={tr(language, { ro: 'Navigare pagini', it: 'Navigazione pagine', en: 'Page navigation' })}>
            <button type="button" className="desk-books-pager-btn" disabled={bookCurrentPage <= 1} onClick={() => goToBookPage(bookCurrentPage - 1)} title={tr(language, { ro: 'Pagina anterioară (Alt+PageUp)', it: 'Pagina precedente', en: 'Previous page (Alt+PageUp)' })} aria-label={tr(language, { ro: 'Pagina anterioară', it: 'Pagina precedente', en: 'Previous page' })}><ChevronLeft size={13} /></button>
            <span>{tr(language, { ro: 'Pagina', it: 'Pagina', en: 'Page' })}</span>
            <input
              type="text"
              inputMode="numeric"
              className="desk-status-page-input"
              value={bookPageJumpInput}
              aria-label={tr(language, { ro: 'Număr pagină', it: 'Numero pagina', en: 'Page number' })}
              onChange={(e) => setBookPageJumpInput(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={() => {
                const n = Number(bookPageJumpInput);
                if (Number.isInteger(n) && n >= 1 && n <= bookPageCount) goToBookPage(n);
                else setBookPageJumpInput(String(bookCurrentPage));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const n = Number(bookPageJumpInput);
                  if (Number.isInteger(n) && n >= 1 && n <= bookPageCount) goToBookPage(n);
                  else setBookPageJumpInput(String(bookCurrentPage));
                }
              }}
            />
            <span>/ {bookPageCount}</span>
            <button type="button" className="desk-books-pager-btn" disabled={bookCurrentPage >= bookPageCount} onClick={() => goToBookPage(bookCurrentPage + 1)} title={tr(language, { ro: 'Pagina următoare (Alt+PageDown)', it: 'Pagina successiva', en: 'Next page (Alt+PageDown)' })} aria-label={tr(language, { ro: 'Pagina următoare', it: 'Pagina successiva', en: 'Next page' })}><ChevronRight size={13} /></button>
            <button
              type="button"
              className="desk-books-pager-add"
              title={tr(language, { ro: 'Adaugă pagină nouă (⌘/Ctrl+Enter)', it: 'Nuova pagina (⌘/Ctrl+Enter)', en: 'Insert new page (⌘/Ctrl+Enter)' })}
              onClick={() => {
                const label = tr(language, { ro: 'Sfârșit de pagină', it: 'Interruzione di pagina', en: 'Page Break' });
                tool('insertHTML', `<div class="desk-page-break" contenteditable="false"><span>— ${label} —</span></div><p><br></p>`);
                window.requestAnimationFrame(() => { recomputeBookPagination(); syncBookPageFromCaret(); });
              }}
            >
              <Plus size={11} />{tr(language, { ro: 'Pagină nouă', it: 'Nuova pagina', en: 'New page' })}
            </button>
            {bookPageCount > 1 && (
              <button
                type="button"
                className="desk-books-pager-add"
                title={tr(language, { ro: 'Șterge pagina goală sau elimină sfârșitul de pagină', it: 'Elimina pagina vuota o interruzione', en: 'Delete empty page or remove page break' })}
                onClick={deleteEmptyBookPage}
              >
                <Trash2 size={11} />{tr(language, { ro: 'Șterge pagina', it: 'Elimina pagina', en: 'Delete page' })}
              </button>
            )}
          </div>
          <span title={activeChapter?.title}>{activeChapter?.title}</span>
          <span>{totalWords.toLocaleString(language)} {tr(language, { ro: 'cuvinte', it: 'parole', en: 'words' })}</span>
          <span>{totalChars.toLocaleString(language)} {tr(language, { ro: 'caractere', it: 'caratteri', en: 'characters' })}</span>
          <span className="desk-books-statusbar-save">{statusText}</span>
          <button onClick={() => setFocus((value) => !value)}>{tr(language, { ro: focus ? 'Ieși din Focus' : 'Mod Focus', it: focus ? 'Esci da Focus' : 'Modalità Focus', en: focus ? 'Exit Focus' : 'Focus Mode' })}</button>
        </footer>
        </div>
        {showReplacePreview && activeChapter && (() => {
          const chapterMatches = findLiteralMatches(indexBookText(editorViewRef.current || document.createElement('div')).text, findText, caseSensitive).length;
          const bookMatches = findBookWideMatches(
            active.chapters.map((ch) => (ch.id === activeChapterId && editorViewRef.current ? { ...ch, html: editorViewRef.current.innerHTML } : ch)),
            findText,
            caseSensitive,
          );
          return <div className="desk-books-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowReplacePreview(false); }}><section className="desk-books-modal desk-books-replace-modal" role="dialog" aria-modal="true" aria-labelledby="books-replace-title"><header><div><h2 id="books-replace-title">{replaceScope === 'book' ? tr(language, { ro: 'Înlocuire în toată cartea', it: 'Sostituzione in tutto il libro', en: 'Replace across entire book' }) : tr(language, { ro: 'Înlocuire în capitolul activ', it: 'Sostituzione nel capitolo attivo', en: 'Replace in current chapter' })}</h2><p>{replaceScope === 'book' ? tr(language, { ro: 'Actualizează toate capitolele din carte (ideal pentru redenumire personaje/locații).', it: 'Aggiorna tutti i capitoli del libro.', en: 'Updates all chapters in the book (ideal for renaming characters/locations).' }) : tr(language, { ro: 'Previzualizare; alte capitole nu sunt modificate.', it: 'Anteprima; gli altri capitoli non verranno modificati.', en: 'Preview; other chapters will not be changed.' })}</p></div><button type="button" className="sp-icon-btn" onClick={() => setShowReplacePreview(false)}><X size={16} /></button></header><div className="desk-coloring-seg" style={{ marginBottom: 10 }}><button type="button" className={replaceScope === 'chapter' ? 'is-active' : ''} onClick={() => setReplaceScope('chapter')}>{tr(language, { ro: 'Capitolul activ', it: 'Capitolo attivo', en: 'Current chapter' })}</button><button type="button" className={replaceScope === 'book' ? 'is-active' : ''} onClick={() => setReplaceScope('book')}>{tr(language, { ro: `Toată cartea (${bookMatches.total})`, it: `Tutto il libro (${bookMatches.total})`, en: `Entire book (${bookMatches.total})` })}</button></div><label>{tr(language, { ro: 'Înlocuiește cu', it: 'Sostituisci con', en: 'Replace with' })}<input autoFocus value={replaceText} onChange={(event) => setReplaceText(event.target.value)} /></label><p className="desk-books-replace-summary">{replaceScope === 'book' ? tr(language, { ro: `${bookMatches.total} potriviri în ${bookMatches.perChapter.length} capitole.`, it: `${bookMatches.total} corrispondenze in ${bookMatches.perChapter.length} capitoli.`, en: `${bookMatches.total} matches across ${bookMatches.perChapter.length} chapter(s).` }) : tr(language, { ro: `${chapterMatches} potriviri în „${activeChapter.title}”.`, it: `${chapterMatches} corrispondenze in “${activeChapter.title}”.`, en: `${chapterMatches} matches in “${activeChapter.title}”.` })}</p><footer><button type="button" className="sp-btn" onClick={() => setShowReplacePreview(false)}>{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Cancel' })}</button>{replaceScope === 'chapter' ? <><button type="button" className="sp-btn" onClick={() => replaceInCurrentChapter(false)}>{tr(language, { ro: 'Înlocuiește unul', it: 'Sostituisci uno', en: 'Replace one' })}</button><button type="button" className="sp-btn is-primary" onClick={() => replaceInCurrentChapter(true)}>{tr(language, { ro: 'Înlocuiește toate în capitol', it: 'Sostituisci tutti nel capitolo', en: 'Replace all in chapter' })}</button></> : <button type="button" className="sp-btn is-primary" disabled={bookMatches.total === 0} onClick={replaceAcrossEntireBook}>{tr(language, { ro: `Înlocuiește toate (${bookMatches.total})`, it: `Sostituisci tutti (${bookMatches.total})`, en: `Replace all (${bookMatches.total})` })}</button>}</footer></section></div>;
        })()}
      {workspaceView === 'sessions' && active && <WritingSessionsDashboard project={active} language={language} totalWords={totalWords} data={active.writingStudio || { sessions: [] }} session={currentWritingSession(active)} onStart={(targetMinutes) => void startWritingSession(targetMinutes)} onPause={() => void pauseWritingSession()} onResume={() => void resumeWritingSession()} onFinish={() => void finishWritingSession()} onDailyGoal={(goal) => void setDailyWritingGoal(goal)} onEnterFocus={() => { setFocusPreferences((value) => ({ ...value, toolbarVisible: false })); setWorkspaceView('manuscript'); setFocus(true); }} />}
      {workspaceView === 'revisions' && active && <RevisionStudio project={active} chapter={activeChapter} draftHtml={editorDraftRef.current?.chapterId === activeChapterId ? editorDraftRef.current.html : activeChapter?.html || ''} language={language} onChapterSelect={(id) => void setChapter(id)} onCreate={createChapterRevision} onCaptureCurrent={captureCurrentChapterForCompare} onMetadata={updateChapterRevisionMetadata} onDelete={deleteChapterRevision} onRestore={restoreChapterRevision} onProofingLanguage={updateProofingLanguage} onSuggestion={(suggestion) => selectLanguageSuggestion(suggestion)} onApplySuggestion={(suggestion) => selectLanguageSuggestion(suggestion, true)} />}
      {workspaceView === 'coloring' && active && isColoringProject(active) && (
        <ColoringStudio key={active.id} initialMaterialId={libraryMaterialId}
          project={active}
          language={language}
          saveStateLabel={statusText}
          onChange={(coloringStudio) => updateProject({ coloringStudio })}
          onExportBackup={() => void exportProject(active)}
          onOpenMeta={() => setShowMeta(true)}
          onOpenFormat={() => setWorkspaceView('publishing')}
          onOpenWorkshop={(matId) => { setWorkshopMaterialId(matId); setWorkspaceView('coloring-workshop'); }}
        />
      )}
      {workspaceView === 'coloring-workshop' && active && isColoringProject(active) && (
        <ColoringWorkshop key={active.id} onDraftChange={setStudioDraft}
          project={active}
          initialMaterialId={workshopMaterialId}
          language={language}
          saveStateLabel={statusText}
          onChange={(coloringStudio) => updateProject({ coloringStudio })}
          onGoToMaterials={() => setWorkspaceView('coloring')}
        />
      )}
      {workspaceView === 'coloring-pages' && active && isColoringProject(active) && (
        <ColoringPageComposer key={active.id} initialPageId={publicationPage}
          project={active}
          language={language}
          saveStateLabel={statusText}
          onChange={(coloringStudio) => updateProject({ coloringStudio })}
          onGoToMaterials={() => setWorkspaceView('coloring')}
          onGoToFormat={() => setWorkspaceView('publishing')}
          onGoToExport={() => setWorkspaceView('coloring-export')}
        />
      )}
      {workspaceView === 'coloring-cover' && active && isColoringProject(active) && (
        <CoverStudio
          key={active.id}
          project={active}
          language={language}
          onChange={(coverDesign, coverAssets) => updateProject({ coverDesign, coverAssets })}
          onGoToDesign={() => setWorkspaceView('publishing')}
          onGoToExport={() => setWorkspaceView('coloring-export')}
        />
      )}
      {workspaceView === 'coloring-export' && active && isColoringProject(active) && (
        <ColoringPublishingStudio key={active.id}
          onOpenPage={id=>{setPublicationPage(id);setWorkspaceView('coloring-pages');}}
          onOpenWorkshop={id=>{setWorkshopMaterialId(id);setWorkspaceView('coloring-workshop');}} saved={saveState === 'saved'}
          project={active}
          language={language}
          saveStateLabel={statusText}
          onGoToPages={() => setWorkspaceView('coloring-pages')}
          onGoToFormat={() => setWorkspaceView('publishing')}
          onGoToCover={() => setWorkspaceView('coloring-cover')}
          onExportBackup={() => void exportProject(active)}
        />
      )}
      {workspaceView === 'publishing' && active && (isColoringProject(active)
        ? <PublishingStudio key={active.id} onDraftChange={setStudioDraft} project={active} draftHtml="" language={language} onApply={async (design) => { await updatePublicationDesign(design); }} />
        : <BooksPublishingWorkspace key={active.id} initialSurface={publishingSurface} onDraftChange={setStudioDraft} project={active} chapter={activeChapter || undefined} draftHtml={editorDraftRef.current?.chapterId === activeChapterId ? editorDraftRef.current.html : activeChapter?.html || ''} language={language} onDesign={updatePublicationDesign} onLayout={(pageLayout) => updateProject({ pageLayout })} onCover={(coverDesign, coverAssets) => updateProject({ coverDesign, coverAssets })} onOpenChapter={openChapterFromStory} onUpdateChapters={(chapters) => updateProject({ chapters })} />
      )}
      {workspaceView === 'manuscript' && currentWritingSession(active) && <WritingSessionDock session={currentWritingSession(active)!} language={language} minimized={focusPreferences.dockMinimized} onMinimize={() => setFocusPreferences((value) => ({ ...value, dockMinimized: !value.dockMinimized }))} onPause={() => void pauseWritingSession()} onResume={() => void resumeWritingSession()} onFinish={() => void finishWritingSession()} />}
      {workspaceView !== 'overview' && workspaceView !== 'manuscript' && workspaceView !== 'coloring' && workspaceView !== 'coloring-workshop' && workspaceView !== 'coloring-pages' && workspaceView !== 'coloring-cover' && workspaceView !== 'coloring-export' && workspaceView !== 'sessions' && workspaceView !== 'revisions' && workspaceView !== 'publishing' && active && !isColoringProject(active) && <Suspense fallback={<div className="desk-books-story-loading">{tr(language, { ro: 'Se deschide Story Studio…', it: 'Apertura Story Studio…', en: 'Opening Story Studio…' })}</div>}><StoryStudio view={workspaceView} project={active} language={language} focusId={studioSelection} onChange={(story) => updateProject({ story })} onOpenChapter={openChapterFromStory} /></Suspense>}
      </>}
      {showCreate && <div className="desk-books-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCreate(false); }}><form className="desk-books-modal" onSubmit={(event) => { event.preventDefault(); void createProject(); }}><header><div><h2>{tr(language, { ro: 'Proiect nou', it: 'Nuovo progetto', en: 'New project' })}</h2><p>{tr(language, { ro: 'Alege tipul de carte și configurează datele de bază.', it: 'Scegli il tipo di libro e configura i dati di base.', en: 'Choose the book type and set up basic details.' })}</p></div><button type="button" className="sp-icon-btn" onClick={() => setShowCreate(false)}><X size={16} /></button></header>
        <div className="desk-books-kind-picker" role="radiogroup" aria-label={tr(language, { ro: 'Tip proiect', it: 'Tipo progetto', en: 'Project type' })}>
          <button type="button" role="radio" aria-checked={newProjectKind === 'literary'} className={newProjectKind === 'literary' ? 'is-active' : ''} onClick={() => setNewProjectKind('literary')}>
            <strong>{tr(language, { ro: 'Carte literară', it: 'Libro letterario', en: 'Literary book' })}</strong>
            <small>{tr(language, { ro: 'Manuscris, capitole, Story Studio, EPUB & PDF', it: 'Manoscritto, capitoli, Story Studio, EPUB e PDF', en: 'Manuscript, chapters, Story Studio, EPUB & PDF' })}</small>
          </button>
          <button type="button" role="radio" aria-checked={newProjectKind === 'coloring'} className={newProjectKind === 'coloring' ? 'is-active' : ''} onClick={() => setNewProjectKind('coloring')}>
            <strong>{tr(language, { ro: 'Carte de colorat', it: 'Libro da colorare', en: 'Coloring book' })}</strong>
            <small>{tr(language, { ro: 'Ilustrații proprii, colecții, format fizic A4/Letter', it: 'Illustrazioni proprie, collezioni, formato A4/Letter', en: 'Your illustrations, collections, A4/Letter format' })}</small>
          </button>
        </div>
        <label>{tr(language, { ro: 'Titlu', it: 'Titolo', en: 'Title' })}<input required autoFocus value={newTitle} onChange={(event) => setNewTitle(event.target.value)} /></label>
        {newProjectKind === 'literary' && <label>{tr(language, { ro: 'Subtitlu', it: 'Sottotitolo', en: 'Subtitle' })}<input value={newSubtitle} onChange={(event) => setNewSubtitle(event.target.value)} /></label>}
        <label>{tr(language, { ro: 'Autor (opțional)', it: 'Autore (opzionale)', en: 'Author (optional)' })}<input value={newAuthor} onChange={(event) => setNewAuthor(event.target.value)} /></label>
        {newProjectKind === 'coloring' ? (
          <div className="desk-books-form-row">
            <div className="desk-coloring-field"><span>{tr(language, { ro: 'Format fizic', it: 'Formato fisico', en: 'Physical format' })}</span>
              <SapiraSelect
                value={newColoringPreset}
                ariaLabel={tr(language, { ro: 'Format fizic', it: 'Formato fisico', en: 'Physical format' })}
                options={BOOK_FORMAT_PRESETS.filter((p) => ['a4', 'letter', '8x10', 'a5', 'b5', 'crown-quarto'].includes(p.id)).map((p) => ({ value: p.id, label: p.label }))}
                onChange={setNewColoringPreset}
              />
            </div>
            <div className="desk-coloring-field"><span>{tr(language, { ro: 'Orientare', it: 'Orientamento', en: 'Orientation' })}</span>
              <SapiraSelect
                value={newColoringOrientation}
                ariaLabel={tr(language, { ro: 'Orientare', it: 'Orientamento', en: 'Orientation' })}
                options={[
                  { value: 'portrait', label: tr(language, { ro: 'Portret', it: 'Verticale', en: 'Portrait' }) },
                  { value: 'landscape', label: tr(language, { ro: 'Peisaj', it: 'Orizzontale', en: 'Landscape' }) },
                ]}
                onChange={(v) => setNewColoringOrientation(v as 'portrait' | 'landscape')}
              />
            </div>
          </div>
        ) : (
          <>
            <div className="desk-books-form-row"><div className="desk-coloring-field"><span>{tr(language, { ro: 'Gen', it: 'Genere', en: 'Genre' })}</span><SapiraSelect value={newGenre} ariaLabel={tr(language, { ro: 'Gen', it: 'Genere', en: 'Genre' })} options={(Object.keys(KIND_LABELS) as BookKind[]).map((kind) => ({ value: kind, label: tr(language, KIND_LABELS[kind]) }))} onChange={(v) => setNewGenre(v as BookKind)} /></div><label>{tr(language, { ro: 'Limba manuscrisului', it: 'Lingua del manoscritto', en: 'Manuscript language' })}<input type="text" maxLength={80} value={newLanguage} placeholder={tr(language, { ro: 'Scrie limba manuscrisului', it: 'Scrivi la lingua del manoscritto', en: 'Enter the manuscript language' })} onChange={(event) => setNewLanguage(event.target.value)} /></label></div>
            <label>{tr(language, { ro: 'Obiectiv opțional de cuvinte', it: 'Obiettivo parole opzionale', en: 'Optional word goal' })}<input type="number" min="1" value={newTarget} onChange={(event) => setNewTarget(event.target.value)} /></label>
          </>
        )}
        {newProjectKind === 'coloring' && (
          <label>{tr(language, { ro: 'Limba proiectului', it: 'Lingua del progetto', en: 'Project language' })}<input type="text" maxLength={80} value={newLanguage} onChange={(event) => setNewLanguage(event.target.value)} /></label>
        )}
        <label>{tr(language, { ro: 'Copertă opțională', it: 'Copertina opzionale', en: 'Optional cover' })}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => applyCover(event.target.files?.[0] || null, setCoverDataUrl)} /></label>{coverDataUrl && <img className="desk-books-cover-preview" src={coverDataUrl} alt={tr(language, { ro: 'Previzualizare copertă', it: 'Anteprima copertina', en: 'Cover preview' })} />}<footer><button type="button" className="sp-btn" onClick={() => setShowCreate(false)}>{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Cancel' })}</button><button className="sp-btn is-primary" type="submit"><Plus size={15} />{tr(language, { ro: 'Creează proiectul', it: 'Crea progetto', en: 'Create project' })}</button></footer></form></div>}
      {showMeta && active && <div className="desk-books-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowMeta(false); }}><form className="desk-books-modal" onSubmit={(event) => { event.preventDefault(); setShowMeta(false); }}>
        <header><div><h2>{tr(language, { ro: 'Detalii carte', it: 'Dettagli libro', en: 'Book details' })}</h2></div><button type="button" className="sp-icon-btn" onClick={() => setShowMeta(false)}><X size={16} /></button></header>
        <label>{tr(language, { ro: 'Titlu', it: 'Titolo', en: 'Title' })}<input value={active.title} onChange={(event) => updateProject({ title: event.target.value })} /></label>
        <label>{tr(language, { ro: 'Subtitlu', it: 'Sottotitolo', en: 'Subtitle' })}<input value={active.subtitle} onChange={(event) => updateProject({ subtitle: event.target.value })} /></label>
        <label>{tr(language, { ro: 'Autor', it: 'Autore', en: 'Author' })}<input value={active.author} onChange={(event) => updateProject({ author: event.target.value })} /></label>
        <div className="desk-books-form-row"><div className="desk-coloring-field"><span>{tr(language, { ro: 'Gen', it: 'Genere', en: 'Genre' })}</span><SapiraSelect value={active.genre} ariaLabel={tr(language, { ro: 'Gen', it: 'Genere', en: 'Genre' })} options={(Object.keys(KIND_LABELS) as BookKind[]).map((kind) => ({ value: kind, label: tr(language, KIND_LABELS[kind]) }))} onChange={(v) => updateProject({ genre: v as BookKind })} /></div><label>{tr(language, { ro: 'Limba manuscrisului', it: 'Lingua del manoscritto', en: 'Manuscript language' })}<input type="text" maxLength={80} value={active.language} placeholder={tr(language, { ro: 'Scrie limba manuscrisului', it: 'Scrivi la lingua del manoscritto', en: 'Enter the manuscript language' })} onChange={(event) => updateProject({ language: event.target.value })} /></label></div>
        {!isColoringProject(active) && <label>{tr(language, { ro: 'Obiectiv de cuvinte', it: 'Obiettivo parole', en: 'Word goal' })}<input type="number" min="1" value={active.targetWords || ''} onChange={(event) => updateProject({ targetWords: event.target.value ? Number(event.target.value) : undefined })} /></label>}
        <label>{tr(language, { ro: 'Copertă', it: 'Copertina', en: 'Cover' })}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => applyCover(event.target.files?.[0] || null, (dataUrl) => updateProject({ coverDataUrl: dataUrl }))} /></label>
        {active.coverDataUrl && <img className="desk-books-cover-preview" src={active.coverDataUrl} alt={tr(language, { ro: 'Copertă carte', it: 'Copertina libro', en: 'Book cover' })} />}
        <footer><button className="sp-btn is-primary" type="submit"><Check size={15} />{tr(language, { ro: 'Gata', it: 'Fine', en: 'Done' })}</button></footer>
      </form></div>}
    </section>
  );
}
