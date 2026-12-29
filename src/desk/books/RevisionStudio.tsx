import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock3, GitCompare, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { SapiraLanguage } from '../../utils/i18n';
import { tr } from '../../utils/i18n';
import { SapiraSelect } from './SapiraSelect';
import { countBookWords, type BookChapter, type ChapterRevisionSnapshot, type RevisionStudioData, type SapiraBookProject } from './booksStore';
import { checkLocalLanguage, compareChapterHtml, countRevisionWordChanges, type LocalLanguageSuggestion } from './revisionTools';

type Tab = 'versions' | 'compare' | 'language';
type LanguageFilter = 'all' | 'spelling' | 'style';
const text = (language: SapiraLanguage, ro: string, it: string, en: string) => tr(language, { ro, it, en });

export function RevisionStudio({ project, chapter, draftHtml, language, onChapterSelect, onCreate, onCaptureCurrent, onMetadata, onDelete, onRestore, onProofingLanguage, onSuggestion, onApplySuggestion }: {
  project: SapiraBookProject;
  chapter: BookChapter | null;
  draftHtml: string;
  language: SapiraLanguage;
  onChapterSelect: (id: string) => void;
  onCreate: (label: string, note: string) => Promise<void>;
  onCaptureCurrent: () => Promise<ChapterRevisionSnapshot>;
  onMetadata: (id: string, label: string, note: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRestore: (snapshot: ChapterRevisionSnapshot, expectedRevision: number) => Promise<void>;
  onProofingLanguage: (value: RevisionStudioData['proofingLanguage']) => Promise<void>;
  onSuggestion: (suggestion: LocalLanguageSuggestion) => void;
  onApplySuggestion: (suggestion: LocalLanguageSuggestion) => void;
}) {
  const [tab, setTab] = useState<Tab>('versions');
  const snapshots = useMemo(() => (project.revisionStudio?.snapshots || []).filter((item) => item.chapterId === chapter?.id).sort((a, b) => b.createdAt - a.createdAt), [project.revisionStudio?.snapshots, chapter?.id]);
  const [selectedId, setSelectedId] = useState('');
  const selected = snapshots.find((item) => item.id === selectedId) || snapshots[0] || null;
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');
  const [currentCapture, setCurrentCapture] = useState<ChapterRevisionSnapshot | null>(null);
  const [compareBusy, setCompareBusy] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [diffCursor, setDiffCursor] = useState(0);
  const [languageFilter, setLanguageFilter] = useState<LanguageFilter>('all');
  const [ignoredOnce, setIgnoredOnce] = useState<string[]>([]);
  const [ignoredRules, setIgnoredRules] = useState<LocalLanguageSuggestion['rule'][]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [newNote, setNewNote] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editLabel, setEditLabel] = useState('');
  const [editNote, setEditNote] = useState('');
  const [confirmRestore, setConfirmRestore] = useState<ChapterRevisionSnapshot | null>(null);
  const [restoreRevision, setRestoreRevision] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ChapterRevisionSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const createLabelRef = useRef<HTMLInputElement>(null);
  const createLockRef = useRef(false);
  const proofingLanguage = project.revisionStudio?.proofingLanguage || 'auto';
  const currentText = useMemo(() => {
    const root = document.createElement('div'); root.innerHTML = draftHtml;
    root.querySelectorAll('pre,code,[data-spellcheck="off"]').forEach((node) => node.remove());
    return root.textContent || '';
  }, [draftHtml]);
  const [analysisText, setAnalysisText] = useState(currentText);
  useEffect(() => { const timer = window.setTimeout(() => setAnalysisText(currentText), 260); return () => window.clearTimeout(timer); }, [currentText]);
  const suggestions = useMemo(() => checkLocalLanguage(analysisText, proofingLanguage), [analysisText, proofingLanguage]);
  const suggestionLabel = (rule: LocalLanguageSuggestion['rule']) => rule === 'repeated-word'
    ? text(language, 'Cuvânt repetat', 'Parola ripetuta', 'Repeated word')
    : rule === 'double-space'
      ? text(language, 'Spații repetate', 'Spazi ripetuti', 'Repeated spaces')
      : text(language, 'Spațiu înainte de punctuație', 'Spazio prima della punteggiatura', 'Space before punctuation');
  useEffect(() => {
    setSelectedId(''); setCompareA(''); setCompareB(''); setEditLabel(''); setEditNote('');
    setCurrentCapture(null); setCompareError(''); setDiffCursor(0); setRestoreRevision(null);
    setIgnoredOnce([]); setIgnoredRules([]);
  }, [chapter?.id]);
  useEffect(() => { setCurrentCapture(null); }, [draftHtml]);
  useEffect(() => {
    if (selected) { setEditLabel(selected.label); setEditNote(selected.note); }
  }, [selected?.id]);
  useEffect(() => {
    if (!createOpen) return;
    createLabelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) { setCreateOpen(false); return; }
      if (event.key !== 'Tab') return;
      const dialog = document.querySelector<HTMLElement>('.desk-books-revision-confirm[role="dialog"]');
      const items = Array.from(dialog?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea:not([disabled])') || []);
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0].focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createOpen, busy]);
  useEffect(() => {
    if (!confirmRestore && !confirmDelete) return;
    const dialog = document.querySelector<HTMLElement>('.desk-books-revision-confirm[role="dialog"]');
    const controls = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea:not([disabled])') || []);
    controls()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) { setConfirmRestore(null); setConfirmDelete(null); return; }
      if (event.key !== 'Tab') return;
      const items = controls(); if (!items.length) return;
      const firstControl = items[0]; const lastControl = items[items.length - 1];
      if (event.shiftKey && document.activeElement === firstControl) { event.preventDefault(); lastControl.focus(); }
      else if (!event.shiftKey && document.activeElement === lastControl) { event.preventDefault(); firstControl.focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmRestore, confirmDelete, busy]);

  const create = async () => {
    if (busy || createLockRef.current) return;
    createLockRef.current = true;
    setBusy(true); setStatus('');
    try { await onCreate(newLabel, newNote); setNewLabel(''); setNewNote(''); setCreateOpen(false); setStatus(text(language, 'Versiune salvată.', 'Versione salvata.', 'Version saved.')); }
    catch { setStatus(text(language, 'Nu s-a putut salva versiunea.', 'Impossibile salvare la versione.', 'Could not save version.')); }
    finally { createLockRef.current = false; setBusy(false); }
  };
  const saveMetadata = async () => {
    if (!selected || busy) return;
    setBusy(true); setStatus('');
    try { await onMetadata(selected.id, editLabel, editNote); setStatus(text(language, 'Detaliile au fost salvate.', 'Dettagli salvati.', 'Details saved.')); }
    catch { setStatus(text(language, 'Nu s-au putut salva detaliile.', 'Impossibile salvare i dettagli.', 'Could not save details.')); }
    finally { setBusy(false); }
  };
  const chooseSnapshot = (snapshot: ChapterRevisionSnapshot) => { setSelectedId(snapshot.id); setEditLabel(snapshot.label); setEditNote(snapshot.note); };
  const currentId = '__current__';
  const captureCurrent = async () => {
    if (compareBusy) return;
    setCompareBusy(true); setCompareError('');
    try { setCurrentCapture(await onCaptureCurrent()); }
    catch { setCompareError(text(language, 'Nu s-a confirmat salvarea. Comparația curentă nu a fost actualizată.', 'Salvataggio non confermato. Il confronto corrente non è stato aggiornato.', 'Save was not confirmed. The current comparison was not refreshed.')); }
    finally { setCompareBusy(false); }
  };
  const prepareRestore = async (snapshot: ChapterRevisionSnapshot) => {
    setBusy(true); setStatus('');
    try {
      const current = await onCaptureCurrent();
      if (current.projectId !== project.id || current.chapterId !== snapshot.chapterId) throw new Error('revision-scope-mismatch');
      setRestoreRevision(current.sourceRevision);
      setConfirmRestore(snapshot);
    } catch {
      setStatus(text(language, 'Salvarea curentă nu a fost confirmată. Restaurarea nu a fost deschisă.', 'Il salvataggio corrente non è stato confermato. Il ripristino non è stato aperto.', 'The current save was not confirmed. Restore was not opened.'));
    } finally { setBusy(false); }
  };
  const first = compareA ? (compareA === currentId ? currentCapture : snapshots.find((item) => item.id === compareA) || null) : snapshots[snapshots.length - 1] || null;
  const second = compareB ? (compareB === currentId ? currentCapture : snapshots.find((item) => item.id === compareB) || null) : snapshots[1] || currentCapture;
  const diff = first && second ? compareChapterHtml(first.chapter.html, second.chapter.html) : [];
  const changedRows = diff.map((row, index) => ({ row, index })).filter(({ row }) => row.kind !== 'same');
  const wordChanges = changedRows.reduce((total, { row }) => { const change = countRevisionWordChanges(row.before || '', row.after || ''); return { added: total.added + change.added, removed: total.removed + change.removed }; }, { added: 0, removed: 0 });
  const snapshotBytes = snapshots.reduce((total, item) => total + JSON.stringify(item).length * 2, 0);
  const compareIsStale = compareB === currentId && !currentCapture;
  const visibleSuggestions = suggestions.filter((item) => !ignoredOnce.includes(item.id) && !ignoredRules.includes(item.rule) && (languageFilter === 'all' || languageFilter === 'style'));
  const navigateDiff = (step: number) => {
    if (!changedRows.length) return;
    const next = (diffCursor + step + changedRows.length) % changedRows.length;
    setDiffCursor(next);
    document.querySelector(`[data-revision-diff-index="${changedRows[next].index}"]`)?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  return <section className="desk-books-revision" aria-label={text(language, 'Revision Studio', 'Revision Studio', 'Revision Studio')}>
    <header className="desk-books-revision-head"><div><p>{text(language, 'WRITING STUDIO', 'WRITING STUDIO', 'WRITING STUDIO')}</p><h1>{text(language, 'Revizuire', 'Revisione', 'Revision Studio')}</h1><span>{project.title}</span></div><div className="desk-books-revision-chapter-select"><span>{text(language, 'Capitol', 'Capitolo', 'Chapter')}</span><SapiraSelect className="is-auto" value={chapter?.id || ''} ariaLabel={text(language, 'Capitol', 'Capitolo', 'Chapter')} options={project.chapters.map((item) => ({ value: item.id, label: item.title }))} onChange={onChapterSelect} /></div><div className="desk-books-revision-head-mark"><GitCompare size={18} />{text(language, 'Local și privat', 'Locale e privato', 'Local and private')}</div></header>
    <nav className="desk-books-revision-tabs" aria-label={text(language, 'Instrumente de revizuire', 'Strumenti di revisione', 'Revision tools')}>
      <button type="button" className={tab === 'versions' ? 'is-active' : ''} onClick={() => setTab('versions')}><Clock3 size={15} />{text(language, 'Versiuni', 'Versioni', 'Versions')}</button>
      <button type="button" className={tab === 'compare' ? 'is-active' : ''} onClick={() => setTab('compare')}><GitCompare size={15} />{text(language, 'Compară', 'Confronta', 'Compare')}</button>
      <button type="button" className={tab === 'language' ? 'is-active' : ''} onClick={() => setTab('language')}>{text(language, 'Limbă și stil', 'Lingua e stile', 'Language tools')}</button>
    </nav>
    {status && <p className="desk-books-revision-status" role="status">{status}</p>}
    {!chapter ? <p className="desk-books-revision-empty">{text(language, 'Selectează un capitol pentru a-i revizui versiunile.', 'Seleziona un capitolo per rivederne le versioni.', 'Select a chapter to review its versions.')}</p> : tab === 'versions' ? <div className="desk-books-revision-layout">
      <aside className="desk-books-revision-list"><div className="desk-books-revision-section-title"><h2>{text(language, 'Istoricul capitolului', 'Cronologia del capitolo', 'Chapter history')}</h2><span>{snapshots.length}</span></div>
        {snapshots.length ? snapshots.map((snapshot) => <button key={snapshot.id} type="button" className={`desk-books-revision-item ${selected?.id === snapshot.id ? 'is-active' : ''}`} onClick={() => chooseSnapshot(snapshot)}><span className="desk-books-revision-item-top"><b>{snapshot.label}</b><small>{snapshot.kind === 'safety' ? text(language, 'Siguranță', 'Sicurezza', 'Safety') : text(language, 'Manuală', 'Manuale', 'Manual')}</small></span><time dateTime={new Date(snapshot.createdAt).toISOString()}>{new Date(snapshot.createdAt).toLocaleString(language)}</time><span>{text(language, `Revizia ${snapshot.sourceRevision}`, `Revisione ${snapshot.sourceRevision}`, `Revision ${snapshot.sourceRevision}`)} · {countBookWords(snapshot.chapter.html)} {text(language, 'cuvinte', 'parole', 'words')}</span></button>) : <p className="desk-books-revision-empty">{text(language, 'Nu există versiuni manuale pentru acest capitol.', 'Nessuna versione manuale per questo capitolo.', 'No manual versions for this chapter yet.')}</p>}
      </aside>
      <div className="desk-books-revision-detail"><div className="desk-books-revision-detail-head"><div><span>{text(language, 'PREVIZUALIZARE VERSIUNE', 'ANTEPRIMA VERSIONE', 'VERSION PREVIEW')}</span><h2>{selected?.chapter.title || chapter.title}</h2></div>{selected && <button className="sp-btn" type="button" onClick={() => void prepareRestore(selected)}><RotateCcw size={15} />{text(language, 'Restaurează', 'Ripristina', 'Restore')}</button>}</div>
        {selected ? <><div className="desk-books-revision-meta"><label>{text(language, 'Etichetă', 'Etichetta', 'Label')}<input maxLength={240} value={editLabel} onChange={(event) => setEditLabel(event.target.value)} /></label><label>{text(language, 'Notă', 'Nota', 'Note')}<textarea rows={2} maxLength={4000} value={editNote} onChange={(event) => setEditNote(event.target.value)} /></label><div className="desk-books-revision-meta-actions"><button className="sp-btn" type="button" disabled={busy} onClick={() => void saveMetadata()}>{text(language, 'Salvează detaliile', 'Salva dettagli', 'Save details')}</button><button className="sp-btn is-danger" type="button" disabled={busy || selected.kind === 'safety'} title={selected.kind === 'safety' ? text(language, 'Versiunile de siguranță se păstrează pentru recuperare.', 'Le versioni di sicurezza vengono conservate per il recupero.', 'Safety versions are retained for recovery.') : undefined} onClick={() => setConfirmDelete(selected)}><Trash2 size={14} />{text(language, 'Șterge versiunea', 'Elimina versione', 'Delete version')}</button></div></div><article className="desk-books-revision-preview"><h3>{selected.chapter.title}</h3><div dangerouslySetInnerHTML={{ __html: selected.chapter.html }} /></article></> : <div className="desk-books-revision-empty">{text(language, 'Alege o versiune din istoric.', 'Scegli una versione dalla cronologia.', 'Choose a version from history.')}</div>}
      </div>
      <aside className="desk-books-revision-create"><h2>{text(language, 'Salvează o versiune', 'Salva una versione', 'Save a version')}</h2><p>{text(language, 'Instantaneele sunt manuale și rămân în proiectul .spb. Salvarea curentă este confirmată înainte de captură.', 'Le versioni sono manuali e restano nel progetto .spb. Il salvataggio corrente viene confermato prima della cattura.', 'Snapshots are manual and stay inside the .spb project. The current draft is confirmed saved before capture.')}</p><button className="sp-btn is-primary" type="button" disabled={busy} onClick={() => { setNewLabel(`${chapter.title} · ${new Date().toLocaleString(language)}`); setNewNote(''); setCreateOpen(true); }}><Plus size={15} />{text(language, 'Creează versiune', 'Crea versione', 'Create version')}</button><p className="desk-books-revision-storage">{text(language, 'Versiuni pentru acest capitol:', 'Versioni per questo capitolo:', 'Versions for this chapter:')} <b>{snapshots.length}</b> · {text(language, 'aprox.', 'circa', 'approx.')} {(snapshotBytes / 1024).toLocaleString(language, { maximumFractionDigits: 1 })} KB {text(language, 'în proiectul local', 'nel progetto locale', 'in the local project')}</p><p className="desk-books-revision-storage">{text(language, 'Instantaneul include titlul și conținutul complet al capitolului. Entitățile Story Studio rămân în afara versiunii.', 'La versione include titolo e contenuto completo del capitolo. Le entità Story Studio restano fuori dalla versione.', 'The snapshot includes the full chapter title and content. Story Studio entities are outside the version.')}</p></aside>
    </div> : tab === 'compare' ? <section className="desk-books-revision-compare"><div className="desk-books-revision-compare-controls"><label>{text(language, 'Versiunea A', 'Versione A', 'Version A')}<select value={compareA || first?.id || ''} onChange={(event) => setCompareA(event.target.value)}>{snapshots.map((snapshot) => <option key={snapshot.id} value={snapshot.id}>{snapshot.label} · {new Date(snapshot.createdAt).toLocaleDateString(language)}</option>)}</select></label><span>↔</span><label>{text(language, 'Versiunea B', 'Versione B', 'Version B')}<select value={compareB || second?.id || ''} onChange={(event) => { setCompareB(event.target.value); if (event.target.value === currentId) void captureCurrent(); }}>{snapshots.map((snapshot) => <option key={snapshot.id} value={snapshot.id}>{snapshot.label} · {new Date(snapshot.createdAt).toLocaleDateString(language)}</option>)}<option value={currentId}>{text(language, 'Manuscrisul curent', 'Manoscritto corrente', 'Current manuscript')}</option></select></label><button className="sp-btn is-sm" type="button" disabled={compareBusy} onClick={() => void captureCurrent()}>{text(language, compareBusy ? 'Se actualizează…' : 'Reîmprospătează curentul', compareBusy ? 'Aggiornamento…' : 'Aggiorna corrente', compareBusy ? 'Refreshing…' : 'Refresh current')}</button></div>{compareError && <p className="desk-books-revision-status" role="alert">{compareError}</p>}{compareIsStale && <p className="desk-books-revision-status" role="status">{text(language, 'Manuscrisul s-a schimbat. Actualizează captura înainte de a continua comparația.', 'Il manoscritto è cambiato. Aggiorna la cattura prima di continuare il confronto.', 'The manuscript changed. Refresh the capture before continuing the comparison.')}</p>}{first && second ? <><div className="desk-books-revision-compare-summary"><strong>{changedRows.length}</strong> {text(language, 'diferențe de bloc', 'differenze di blocco', 'block differences')} · {text(language, 'A', 'A', 'A')}: {first.label} ({text(language, `revizia ${first.sourceRevision}`, `revisione ${first.sourceRevision}`, `revision ${first.sourceRevision}`)}) · {text(language, 'B', 'B', 'B')}: {second.label} ({text(language, `revizia ${second.sourceRevision}`, `revisione ${second.sourceRevision}`, `revision ${second.sourceRevision}`)})</div><div className="desk-books-revision-word-delta"><span>+ {wordChanges.added} {text(language, 'cuvinte adăugate', 'parole aggiunte', 'words added')}</span><span>− {wordChanges.removed} {text(language, 'cuvinte eliminate', 'parole rimosse', 'words removed')}</span></div>{changedRows.length === 0 && <p className="desk-books-revision-empty">{text(language, 'Versiunile sunt identice.', 'Le versioni sono identiche.', 'The versions are identical.')}</p>}{changedRows.length > 0 && <div className="desk-books-revision-diff-nav"><button className="sp-btn is-sm" type="button" onClick={() => navigateDiff(-1)}>{text(language, 'Diferența anterioară', 'Differenza precedente', 'Previous difference')}</button><span>{diffCursor + 1} / {changedRows.length}</span><button className="sp-btn is-sm" type="button" onClick={() => navigateDiff(1)}>{text(language, 'Diferența următoare', 'Differenza successiva', 'Next difference')}</button></div>}<div className="desk-books-revision-diff" aria-live="polite">{diff.map((row, index) => <div key={`${row.kind}-${index}`} data-revision-diff-index={index} className={`desk-books-revision-diff-row is-${row.kind}`}><span aria-label={row.kind === 'added' ? text(language, 'Adăugat', 'Aggiunto', 'Added') : row.kind === 'removed' ? text(language, 'Eliminat', 'Rimosso', 'Removed') : row.kind === 'format' ? text(language, 'Formatare schimbată', 'Formattazione modificata', 'Formatting changed') : row.kind === 'changed' ? text(language, 'Conținut schimbat', 'Contenuto modificato', 'Content changed') : ''}>{row.kind === 'same' ? ' ' : row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : '↔'}</span><div className="desk-books-revision-diff-columns"><article><small>{text(language, 'Versiunea A', 'Versione A', 'Version A')}</small><div className="desk-books-revision-diff-content" dangerouslySetInnerHTML={{ __html: row.beforeHtml || '' }} /></article><article><small>{text(language, 'Versiunea B', 'Versione B', 'Version B')}</small><div className="desk-books-revision-diff-content" dangerouslySetInnerHTML={{ __html: row.afterHtml || '' }} /></article></div>{row.kind !== 'same' && <small className="desk-books-revision-diff-kind">{row.kind === 'format' ? text(language, 'Doar formatarea s-a schimbat', 'È cambiata solo la formattazione', 'Formatting only') : row.kind === 'changed' ? text(language, 'Conținut schimbat', 'Contenuto modificato', 'Content changed') : row.kind === 'added' ? text(language, 'Adăugat în B', 'Aggiunto in B', 'Added in B') : text(language, 'Eliminat din B', 'Rimosso da B', 'Removed from B')}</small>}</div>)}</div></> : <p className="desk-books-revision-empty">{text(language, 'Salvează cel puțin o versiune și capturează manuscrisul curent pentru comparație.', 'Salva almeno una versione e acquisisci il manoscritto corrente per confrontarli.', 'Save at least one version and capture the current manuscript to compare them.')}</p>}</section> : <section className="desk-books-language-tools"><div className="desk-books-language-tools-head"><div><span>{text(language, 'PROCESARE LOCALĂ', 'ELABORAZIONE LOCALE', 'LOCAL PROCESSING')}</span><h2>{text(language, 'Verificări de limbă și stil', 'Controlli di lingua e stile', 'Language and style checks')}</h2><p>{text(language, 'Verificările rulează local. Nu folosesc un dicționar la distanță și nu schimbă textul automat.', 'I controlli vengono eseguiti localmente. Non usano dizionari remoti e non modificano il testo automaticamente.', 'Checks run locally. No remote dictionary is used and text is never changed automatically.')}</p></div><label>{text(language, 'Limba manuscrisului', 'Lingua del manoscritto', 'Manuscript language')}<select value={proofingLanguage} onChange={(event) => void onProofingLanguage(event.target.value as RevisionStudioData['proofingLanguage'])}><option value="auto">{text(language, 'Automată', 'Automatica', 'Automatic')}</option><option value="ro">Română</option><option value="it">Italiano</option><option value="en">English</option><option value="off">{text(language, 'Oprit', 'Disattivato', 'Off')}</option></select></label></div><div className="desk-books-language-summary"><strong>{visibleSuggestions.length}</strong><span>{text(language, 'indicii locale de repetiție și spațiere', 'indicazioni locali su ripetizioni e spaziatura', 'local repetition and spacing hints')}</span></div><div className="desk-books-language-filters"><button type="button" className={languageFilter === 'all' ? 'is-active' : ''} onClick={() => setLanguageFilter('all')}>{text(language, 'Toate', 'Tutti', 'All')} · {suggestions.length}</button><button type="button" className={languageFilter === 'spelling' ? 'is-active' : ''} onClick={() => setLanguageFilter('spelling')}>{text(language, 'Ortografie', 'Ortografia', 'Spelling')} · {text(language, 'dicționar indisponibil', 'dizionario non disponibile', 'dictionary unavailable')}</button><button type="button" className={languageFilter === 'style' ? 'is-active' : ''} onClick={() => setLanguageFilter('style')}>{text(language, 'Stil și spațiere', 'Stile e spaziatura', 'Style and spacing')} · {suggestions.length}</button></div>{proofingLanguage !== 'off' && <p className="desk-books-language-limit">{text(language, 'Verificarea ortografică bazată pe dicționar nu este disponibilă offline în această versiune.', 'Il controllo ortografico basato su dizionario non è disponibile offline in questa versione.', 'Dictionary-based spelling checks are not available offline in this version.')}</p>}{visibleSuggestions.length ? <ul className="desk-books-language-list">{visibleSuggestions.map((suggestion) => <li key={suggestion.id}><div><b>{suggestionLabel(suggestion.rule)}</b><code>{suggestion.original}</code>{suggestion.replacement && <span>→ {suggestion.replacement}</span>}<small>{suggestion.message}</small></div><div className="desk-books-language-actions"><button className="sp-btn is-sm" type="button" disabled={!suggestion.replacement} onClick={() => onApplySuggestion(suggestion)}>{text(language, 'Aplică', 'Applica', 'Apply')}</button><button className="sp-btn is-sm" type="button" onClick={() => onSuggestion(suggestion)}>{text(language, 'Vezi în manuscris', 'Mostra nel manoscritto', 'Show in manuscript')}</button><button className="sp-btn is-sm" type="button" onClick={() => setIgnoredOnce((items) => [...items, suggestion.id])}>{text(language, 'Ignoră o dată', 'Ignora una volta', 'Ignore once')}</button><button className="sp-btn is-sm" type="button" onClick={() => setIgnoredRules((items) => [...items, suggestion.rule])}>{text(language, 'Ignoră regula', 'Ignora regola', 'Ignore rule')}</button></div></li>)}</ul> : <p className="desk-books-revision-empty">{languageFilter === 'spelling' ? text(language, 'Dicționar ortografic offline indisponibil; nu s-a făcut o verificare ortografică.', 'Dizionario ortografico offline non disponibile; il controllo ortografico non è stato eseguito.', 'Offline spelling dictionary unavailable; no spelling check was performed.') : suggestions.length ? text(language, 'Toate indiciile vizibile au fost ignorate.', 'Tutte le indicazioni visibili sono state ignorate.', 'All visible hints have been ignored.') : text(language, 'Nu au fost găsite probleme de spațiere sau repetiții evidente.', 'Nessun problema evidente di spaziatura o ripetizioni.', 'No obvious spacing or repetition issues found.')}</p>}</section>}
    {createOpen && <div className="desk-books-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setCreateOpen(false); }}><section className="desk-books-modal desk-books-revision-confirm" role="dialog" aria-modal="true" aria-labelledby="books-create-revision-title"><header><div><h2 id="books-create-revision-title">{text(language, 'Creează o versiune', 'Crea una versione', 'Create a version')}</h2><p>{text(language, 'Se capturează capitolul complet după confirmarea salvării locale.', 'Il capitolo completo viene acquisito dopo la conferma del salvataggio locale.', 'The complete chapter is captured after local save confirmation.')}</p></div></header><label className="desk-books-revision-dialog-field">{text(language, 'Nume', 'Nome', 'Name')}<input ref={createLabelRef} maxLength={240} value={newLabel} onChange={(event) => setNewLabel(event.target.value)} placeholder={`${chapter?.title || ''} · ${new Date().toLocaleString(language)}`} /></label><label className="desk-books-revision-dialog-field">{text(language, 'Notă opțională', 'Nota facoltativa', 'Optional note')}<textarea rows={3} maxLength={4000} value={newNote} onChange={(event) => setNewNote(event.target.value)} /></label><footer><button className="sp-btn" type="button" disabled={busy} onClick={() => setCreateOpen(false)}>{text(language, 'Anulează', 'Annulla', 'Cancel')}</button><button className="sp-btn is-primary" type="button" disabled={busy} onClick={() => void create()}><Plus size={15} />{text(language, busy ? 'Se salvează…' : 'Salvează versiunea', busy ? 'Salvataggio…' : 'Salva versione', busy ? 'Saving…' : 'Save version')}</button></footer></section></div>}
    {confirmRestore && <div className="desk-books-modal-backdrop" role="presentation"><section className="desk-books-modal desk-books-revision-confirm" role="dialog" aria-modal="true" aria-labelledby="books-restore-title"><header><div><h2 id="books-restore-title">{text(language, 'Restaurează această versiune?', 'Ripristinare questa versione?', 'Restore this version?')}</h2><p>{text(language, `Revizia curentă ${restoreRevision ?? ''} a fost salvată și verificată. Se va crea întâi un instantaneu de siguranță; restaurarea schimbă numai acest capitol.`, `La revisione corrente ${restoreRevision ?? ''} è stata salvata e verificata. Verrà creata prima una copia di sicurezza; verrà modificato solo questo capitolo.`, `Current revision ${restoreRevision ?? ''} was saved and verified. A safety snapshot will be created first; only this chapter will change.`)}</p></div></header><div className="desk-books-revision-restore-preview"><b>{confirmRestore.label}</b><span>{new Date(confirmRestore.createdAt).toLocaleString(language)}</span><p>{confirmRestore.note || confirmRestore.chapter.title}</p></div><footer><button className="sp-btn" type="button" onClick={() => { setConfirmRestore(null); setRestoreRevision(null); }}>{text(language, 'Anulează', 'Annulla', 'Cancel')}</button><button className="sp-btn is-primary" type="button" disabled={busy} onClick={async () => { setBusy(true); try { if (restoreRevision === null) return; await onRestore(confirmRestore, restoreRevision); setConfirmRestore(null); setRestoreRevision(null); setStatus(text(language, 'Capitol restaurat. Instantaneul de siguranță este disponibil în istoric.', 'Capitolo ripristinato. La copia di sicurezza è disponibile nella cronologia.', 'Chapter restored. The safety snapshot is available in history.')); } catch { setConfirmRestore(null); setRestoreRevision(null); setStatus(text(language, 'Restaurarea nu a fost aplicată. Reîncarcă istoricul și încearcă din nou.', 'Ripristino non applicato. Ricarica la cronologia e riprova.', 'Restore was not applied. Refresh the history and try again.')); } finally { setBusy(false); } }}><RotateCcw size={15} />{text(language, 'Creează siguranță și restaurează', 'Crea copia e ripristina', 'Create safety snapshot and restore')}</button></footer></section></div>}
    {confirmDelete && <div className="desk-books-modal-backdrop" role="presentation"><section className="desk-books-modal desk-books-revision-confirm" role="dialog" aria-modal="true" aria-labelledby="books-delete-revision-title"><header><div><h2 id="books-delete-revision-title">{text(language, 'Ștergi versiunea?', 'Eliminare versione?', 'Delete version?')}</h2><p>{text(language, 'Manuscrisul curent nu va fi afectat.', 'Il manoscritto corrente non verrà modificato.', 'The current manuscript will not be changed.')}</p></div></header><footer><button className="sp-btn" type="button" onClick={() => setConfirmDelete(null)}>{text(language, 'Păstrează', 'Mantieni', 'Keep')}</button><button className="sp-btn is-danger" type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onDelete(confirmDelete.id); setConfirmDelete(null); setSelectedId(''); setStatus(text(language, 'Versiunea a fost ștearsă.', 'Versione eliminata.', 'Version deleted.')); } catch { setStatus(text(language, 'Nu s-a putut șterge versiunea.', 'Impossibile eliminare la versione.', 'Could not delete version.')); } finally { setBusy(false); } }}><Trash2 size={14} />{text(language, 'Șterge versiunea', 'Elimina versione', 'Delete version')}</button></footer></section></div>}
  </section>;
}
