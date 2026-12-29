import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FilePlus2, LayoutGrid, ListTree, RefreshCw, Ruler, Scan, Settings2, TableOfContents, Trash2 } from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { sanitizeBookHtml, type SapiraBookProject } from './booksStore';
import { calculateBookDesignGeometry, type PublicationDesign } from './bookDesign';
import { blocksFromProject, DEFAULT_PAGE_LAYOUT, paginateBook, validatePageLayout, type BookPageLayoutSettings, type EditorialSection, type LayoutFragment, type LayoutPage, type PageLayoutPlan } from './pageLayout';

const tx = (language: SapiraLanguage, ro: string, it: string, en: string) => tr(language, { ro, it, en });
const sectionNames = (language: SapiraLanguage): Record<EditorialSection['kind'], string> => ({
  title: tx(language, 'Pagină de titlu', 'Pagina del titolo', 'Title page'), copyright: tx(language, 'Copyright', 'Copyright', 'Copyright'), dedication: tx(language, 'Dedicatie', 'Dedica', 'Dedication'), toc: tx(language, 'Cuprins', 'Indice', 'Contents'), preface: tx(language, 'Prefață', 'Prefazione', 'Preface'), acknowledgements: tx(language, 'Mulțumiri', 'Ringraziamenti', 'Acknowledgements'), blank: tx(language, 'Pagină albă', 'Pagina bianca', 'Blank page'), custom: tx(language, 'Secțiune nouă', 'Nuova sezione', 'New section'),
});
const esc = (value: string) => value.replace(/[&<>"']/gu, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const uid = () => crypto.randomUUID();

const metricCanvas = typeof document === 'undefined' ? null : document.createElement('canvas');
const metricContext = metricCanvas?.getContext('2d') || null;
const metricCache = new Map<string, number>();
function canvasMeasure(text: string, family: string, sizePt: number, weight = 400, italic = false): number {
  const key = `${family}\u0000${sizePt}\u0000${weight}\u0000${italic}\u0000${text}`;
  const cached = metricCache.get(key);
  if (cached !== undefined) return cached;
  if (!metricContext) return Array.from(text).length * sizePt * (25_400 / 72) * .5;
  metricContext.font = `${italic ? 'italic ' : ''}${weight} ${sizePt}pt "${family.replace(/"/gu, '')}"`;
  // Canvas reports CSS px at 96 px/in; convert the measured metric to canonical micrometres.
  const width = metricContext.measureText(text).width * 25_400 / 96;
  if (metricCache.size > 40_000) metricCache.clear();
  metricCache.set(key, width);
  return width;
}

async function prepareImageDimensions(blocks: ReturnType<typeof blocksFromProject>) {
  return Promise.all(blocks.map(async (block) => {
    if (block.kind !== 'image' || !block.imageSrc || block.imageWidthUm && block.imageHeightUm) return block;
    const image = new Image();
    image.src = block.imageSrc;
    try {
      await image.decode();
      return { ...block, imageWidthUm: Math.round(image.naturalWidth * 25_400 / 96), imageHeightUm: Math.round(image.naturalHeight * 25_400 / 96) };
    } catch { return block; }
  }));
}

function usePagePlan(project: SapiraBookProject, design: PublicationDesign | undefined, settings: BookPageLayoutSettings) {
  const [plan, setPlan] = useState<PageLayoutPlan | null>(null);
  const [state, setState] = useState<'idle' | 'calculating' | 'ready' | 'error'>('idle');
  const [error, setError] = useState('');
  const [retryTick, setRetryTick] = useState(0);
  const generation = useRef(0);
  const stableSettings = useMemo(() => JSON.stringify(settings), [settings]);
  const stableDesign = useMemo(() => JSON.stringify(design), [design]);
  useEffect(() => {
    if (!design) { setPlan(null); setState('idle'); return; }
    const request = ++generation.current;
    setState('calculating'); setError('');
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          if (document.fonts?.ready) await document.fonts.ready;
          if (request !== generation.current) return;
          const sourceBlocks = blocksFromProject(project, settings.sections);
          const measuredBlocks = await prepareImageDimensions(sourceBlocks);
          if (request !== generation.current) return;
          const next = paginateBook({ project, design, settings, blocks: measuredBlocks, fontIdentity: `${design.typography.bodyFamily}:${document.fonts?.check(`${design.typography.bodySizePt}pt "${design.typography.bodyFamily}"`) ? 'loaded' : 'fallback'}|${design.typography.titleFamily}:${document.fonts?.check(`${design.typography.chapterTitleSizePt}pt "${design.typography.titleFamily}"`) ? 'loaded' : 'fallback'}`, measureTextUm: canvasMeasure });
          if (request !== generation.current) return;
          setPlan(next); setState('ready');
        } catch (reason) {
          if (request !== generation.current) return;
          setError(reason instanceof Error ? reason.message : String(reason)); setState('error');
        }
      })();
    }, 140);
    return () => { window.clearTimeout(timer); generation.current++; };
  }, [project, design, settings, stableSettings, stableDesign, retryTick]);
  return { plan, state, error, retry: () => setRetryTick((value) => value + 1) };
}

function PagePaper({ page, design, blocks, scale, guides, openChapter }: { page: LayoutPage | null; design: PublicationDesign; blocks: ReturnType<typeof blocksFromProject>; scale: number; guides: { trim: boolean; bleed: boolean; text: boolean }; openChapter: (id?: string) => void }) {
  const paperRef = useRef<HTMLElement | null>(null);
  const [displayScale, setDisplayScale] = useState(1);
  useEffect(() => {
    const node = paperRef.current;
    if (!node) return;
    const update = () => setDisplayScale(node.clientWidth / (design.trimWidthUm * 96 / 25_400));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [design.trimWidthUm]);
  if (!page) return <div className="desk-page-layout-paper-slot is-empty" aria-hidden="true" />;
  const sourceById = new Map(blocks.map((block) => [block.id, block]));
  const geometry = calculateBookDesignGeometry(design, page.parity);
  const pageStyle = { aspectRatio: `${design.trimWidthUm} / ${design.trimHeightUm}`, '--page-scale': displayScale * scale } as CSSProperties;
  const rectStyle = (rect: LayoutPage['text']): CSSProperties => ({ left: `${rect.xUm / design.trimWidthUm * 100}%`, top: `${rect.yUm / design.trimHeightUm * 100}%`, width: `${rect.widthUm / design.trimWidthUm * 100}%`, height: `${rect.heightUm / design.trimHeightUm * 100}%` });
  return <article ref={paperRef} className={`desk-page-layout-paper ${page.role === 'generated-blank' || page.role === 'intentional-blank' ? 'is-blank' : ''}`} style={pageStyle} aria-label={`${page.physicalIndex}, ${page.zone}`} onDoubleClick={() => openChapter(page.chapterId)}>
    {page.header.heightUm > 0 && <div className="desk-page-layout-header" style={rectStyle(page.header)}><span>{page.headerLeftText}</span><span>{page.headerRightText}</span></div>}
    <div className="desk-page-layout-text-area" style={rectStyle(page.text)}>
      {page.fragments.map((fragment) => <FragmentView key={`${fragment.blockId}:${fragment.textStart ?? 0}`} fragment={fragment} source={sourceById.get(fragment.blockId)} design={design} textArea={page.text} scale={displayScale * scale} />)}
    </div>
    {guides.trim && <div className="desk-page-layout-guide is-trim" aria-hidden="true" />}
    {guides.bleed && <div className="desk-page-layout-guide is-bleed" aria-hidden="true" />}
    {guides.text && <div className="desk-page-layout-guide is-text" style={rectStyle(page.text)} aria-hidden="true" />}
    {page.footerText && page.footerPosition !== 'none' && <div className={`desk-page-layout-footer is-${page.footerPosition}`} style={rectStyle(page.footer)}>{page.footerPosition === 'center' ? <span>{page.footerText}</span> : page.parity === 'recto' ? <><span /> <span>{page.footerText}</span></> : <><span>{page.footerText}</span><span /></>}</div>}
    {page.role !== 'content' && <span className="desk-page-layout-blank-label">{page.role === 'generated-blank' ? '•' : ''}</span>}
    <span className="desk-page-layout-physical-number">{page.physicalIndex}</span>
    <span className="desk-page-layout-geometry" aria-hidden="true">{geometry.textWidthUm}×{geometry.textHeightUm}</span>
  </article>;
}

function FragmentView({ fragment, source, design, textArea, scale }: { fragment: LayoutFragment; source?: ReturnType<typeof blocksFromProject>[number]; design: PublicationDesign; textArea: LayoutPage['text']; scale: number }) {
  const rectStyle: CSSProperties = { left: `${(fragment.xUm - textArea.xUm) / textArea.widthUm * 100}%`, top: `${(fragment.yUm - textArea.yUm) / textArea.heightUm * 100}%`, width: `${fragment.widthUm / textArea.widthUm * 100}%`, minHeight: `${fragment.heightUm / textArea.heightUm * 100}%` };
  if (fragment.kind === 'image') {
    const imageStyle = { ...rectStyle, height: `${fragment.heightUm / textArea.heightUm * 100}%`, minHeight: undefined };
    return source?.imageSrc ? <img className="desk-page-layout-image" style={imageStyle} src={source.imageSrc} alt="" /> : <div className="desk-page-layout-missing-asset" style={imageStyle}>Image unavailable</div>;
  }
  if (fragment.kind === 'blank' || !fragment.text) return null;
  const title = fragment.kind === 'heading';
  const fontFamily = title ? design.typography.titleFamily : design.typography.bodyFamily;
  const fontPt = title ? design.typography.chapterTitleSizePt : design.typography.bodySizePt;
  const fontSize = `${fontPt * scale}pt`;
  const firstLineIndent = !title && (fragment.textStart || 0) === 0 ? `${design.typography.firstLineIndentUm / 25_400 * scale}in` : undefined;
  const style = { ...rectStyle, fontFamily: `"${fontFamily}", serif`, fontSize, lineHeight: title ? 1.2 : design.typography.bodyLineHeight, textAlign: title ? design.typography.chapterTitleAlignment : design.typography.bodyAlignment, textIndent: firstLineIndent } as CSSProperties;
  if (fragment.sourceHtml) return <div className={`desk-page-layout-fragment ${title ? 'is-heading' : ''}`} style={style} dangerouslySetInnerHTML={{ __html: sanitizeBookHtml(fragment.sourceHtml) }} />;
  return <div className={`desk-page-layout-fragment ${title ? 'is-heading' : ''}`} style={style}>{fragment.text}</div>;
}

export function PageLayoutStudio({ project, draftChapterId, draftHtml, language, onChange, onOpenChapter }: { project: SapiraBookProject; draftChapterId?: string; draftHtml?: string; language: SapiraLanguage; onChange: (settings: BookPageLayoutSettings) => void; onOpenChapter: (chapterId?: string) => void }) {
  const settings = project.pageLayout || DEFAULT_PAGE_LAYOUT;
  const design = project.publicationDesign;
  const layoutProject = useMemo(() => {
    if (!draftChapterId || draftHtml === undefined) return project;
    const chapter = project.chapters.find((item) => item.id === draftChapterId);
    if (!chapter || chapter.html === draftHtml) return project;
    return { ...project, chapters: project.chapters.map((item) => item.id === draftChapterId ? { ...item, html: draftHtml } : item) };
  }, [project, draftChapterId, draftHtml]);
  const hasUnsavedDraft = layoutProject !== project;
  const { plan, state, error, retry } = usePagePlan(layoutProject, design, settings);
  const [surface, setSurface] = useState<'pages' | 'organize' | 'contents' | 'rules'>('pages');
  const [selected, setSelected] = useState(0);
  const [spread, setSpread] = useState(true);
  const [zoom, setZoom] = useState(70);
  const [guides, setGuides] = useState({ trim: false, bleed: false, text: false });
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState({ structure: false, inspector: false });
  const [errorMessage, setErrorMessage] = useState('');
  const previewRef = useRef<HTMLDivElement | null>(null);
  const blocks = useMemo(() => design ? blocksFromProject(layoutProject, settings.sections) : [], [layoutProject, design, settings.sections]);
  const page = plan?.pages[Math.min(selected, Math.max(0, (plan?.pages.length || 1) - 1))] || null;
  useEffect(() => { if (plan && selected >= plan.pages.length) setSelected(Math.max(0, plan.pages.length - 1)); }, [plan, selected]);
  const patch = (value: Partial<BookPageLayoutSettings>) => {
    try { onChange(validatePageLayout({ ...settings, ...value })); setErrorMessage(''); }
    catch (reason) { setErrorMessage(reason instanceof Error ? reason.message : String(reason)); }
  };
  const patchNested = <K extends 'contents' | 'numbering' | 'rules'>(key: K, value: Partial<BookPageLayoutSettings[K]>) => patch({ [key]: { ...settings[key], ...value } } as Pick<BookPageLayoutSettings, K>);
  const addSection = (kind: EditorialSection['kind'], zone: 'front' | 'back' = 'front') => {
    const item: EditorialSection = { id: uid(), kind, zone, title: sectionNames(language)[kind], html: '', includeInContents: false };
    patch({ sections: [...settings.sections, item] }); setOpenSection(item.id);
  };
  const updateSection = (id: string, update: Partial<EditorialSection>) => patch({ sections: settings.sections.map((item) => item.id === id ? { ...item, ...update } : item) });
  const removeSection = (item: EditorialSection) => {
    if (item.html && !window.confirm(tx(language, 'Ștergi această secțiune și textul ei editorial?', 'Eliminare questa sezione e il suo contenuto editoriale?', 'Delete this section and its editorial text?'))) return;
    patch({ sections: settings.sections.filter((section) => section.id !== item.id) });
  };
  const moveSection = (item: EditorialSection, step: -1 | 1) => {
    const sameZone = settings.sections.filter((section) => section.zone === item.zone);
    const index = sameZone.findIndex((section) => section.id === item.id);
    const target = sameZone[index + step]; if (!target) return;
    const all = [...settings.sections]; const a = all.findIndex((section) => section.id === item.id); const b = all.findIndex((section) => section.id === target.id); [all[a], all[b]] = [all[b], all[a]]; patch({ sections: all });
  };
  const jump = (next: number) => setSelected(Math.max(0, Math.min((plan?.pages.length || 1) - 1, next)));
  const fitPreview = (fit: 'page' | 'spread') => {
    const node = previewRef.current;
    if (!node || !design) return;
    const pageWidth = design.trimWidthUm * 96 / 25_400;
    const pageHeight = design.trimHeightUm * 96 / 25_400;
    const availableWidth = Math.max(100, node.clientWidth - 48);
    const availableHeight = Math.max(100, node.clientHeight - 60);
    const scale = Math.min(availableWidth / (fit === 'spread' ? pageWidth * 2 + 14 : pageWidth), availableHeight / pageHeight);
    setZoom(Math.max(35, Math.min(100, Math.round(scale * 70))));
    setSpread(fit === 'spread');
  };
  const spreadIndices = spread && selected > 0 ? (selected % 2 === 1 ? [selected, selected + 1] : [selected - 1, selected]) : spread ? [null, 0] : [selected];
  const needsBookDesign = !design;
  const pageNumber = page ? `${page.physicalIndex} / ${plan?.pages.length || 0}` : '—';
  const wrapPanelClass = `desk-page-layout ${collapsed.structure ? 'is-structure-collapsed' : ''} ${collapsed.inspector ? 'is-inspector-collapsed' : ''}`;

  if (needsBookDesign) return <section className="desk-page-layout desk-page-layout-no-design"><Ruler size={25} /><h2>{tx(language, 'Configurează mai întâi Book Design', 'Configura prima Book Design', 'Set up Book Design first')}</h2><p>{tx(language, 'Paginarea folosește dimensiunile, marginile și tipografia din Publicare → Book Design. Nu există un format fizic valid salvat în acest proiect.', 'La paginazione usa dimensioni, margini e tipografia di Pubblicazione → Book Design. Il progetto non ha un formato fisico valido salvato.', 'Page layout uses the dimensions, margins, and typography in Publishing → Book Design. This project has no valid saved physical format.')}</p></section>;

  return <section className={wrapPanelClass} aria-label={tx(language, 'Page Layout', 'Page Layout', 'Page Layout')}>
    <header className="desk-page-layout-head"><div><span className="desk-page-layout-kicker">SAPIRA BOOKS · PUBLISHING STUDIO</span><h2>{tx(language, 'Page Layout', 'Page Layout', 'Page Layout')}</h2><p>{tx(language, 'Previzualizare fizică derivată din manuscris și Book Design.', 'Anteprima fisica derivata dal manoscritto e da Book Design.', 'Physical preview derived from the manuscript and Book Design.')}</p></div><div className="desk-page-layout-head-meta"><strong>{design.trimWidthUm / 1000} × {design.trimHeightUm / 1000} mm</strong><span>{hasUnsavedDraft ? tx(language, 'Include editarea locală nesalvată', 'Include la modifica locale non salvata', 'Includes local unsaved edits') : tx(language, `Revizia salvată ${project.revision}`, `Revisione salvata ${project.revision}`, `Saved revision ${project.revision}`)}</span><span>{state === 'calculating' ? tx(language, 'Se repaginează…', 'Impaginazione…', 'Reflowing…') : state === 'error' ? tx(language, 'Previzualizare neactualizată', 'Anteprima non aggiornata', 'Preview is out of date') : `${plan?.pages.length || 0} ${tx(language, 'pagini fizice', 'pagine fisiche', 'physical pages')}`}</span></div></header>
    <nav className="desk-page-layout-tabs" aria-label={tx(language, 'Suprafețe Page Layout', 'Viste Page Layout', 'Page Layout views')}>
      {([['pages', <TableOfContents size={15} />, tx(language, 'Pagini', 'Pagine', 'Pages')], ['organize', <LayoutGrid size={15} />, tx(language, 'Organizare', 'Organizzazione', 'Organize')], ['contents', <ListTree size={15} />, tx(language, 'Cuprins', 'Indice', 'Contents')], ['rules', <Settings2 size={15} />, tx(language, 'Reguli de pagină', 'Regole pagina', 'Page rules')]] as const).map(([key, icon, label]) => <button key={key} type="button" className={surface === key ? 'is-active' : ''} onClick={() => setSurface(key)}>{icon}{label}</button>)}
      <div className="desk-page-layout-tab-spacer" />
      <button type="button" className="desk-page-layout-quiet" onClick={() => setCollapsed((value) => ({ ...value, structure: !value.structure }))}>{collapsed.structure ? '›' : '‹'} {tx(language, 'Structură', 'Struttura', 'Structure')}</button>
      <button type="button" className="desk-page-layout-quiet" onClick={() => setCollapsed((value) => ({ ...value, inspector: !value.inspector }))}>{collapsed.inspector ? '‹' : '›'} {tx(language, 'Inspector', 'Ispettore', 'Inspector')}</button>
    </nav>
    <div className="desk-page-layout-body">
      <aside className="desk-page-layout-structure"><h3>{tx(language, 'Structura cărții', 'Struttura del libro', 'Book structure')}</h3>
        {(['front', 'body', 'back'] as const).map((zone) => <section key={zone}><h4>{zone === 'front' ? tx(language, 'Înaintea textului', 'Prima del testo', 'Front matter') : zone === 'body' ? tx(language, 'Manuscris', 'Manoscritto', 'Manuscript') : tx(language, 'Încheiere', 'Dopo il testo', 'Back matter')}</h4>
          {zone !== 'body' && settings.sections.filter((item) => item.zone === zone).map((item) => { const index = plan?.pages.findIndex((candidate) => candidate.fragments.some((fragment) => fragment.sectionId === item.id)); return <button key={item.id} className={selected === index ? 'is-selected' : ''} onClick={() => { if (index !== undefined && index >= 0) setSelected(index); setOpenSection(item.id); }}>{item.title || sectionNames(language)[item.kind]}<small>{index !== undefined && index >= 0 ? index + 1 : '—'}</small></button>; })}
          {zone === 'body' && project.chapters.map((chapter) => { const index = plan?.pages.findIndex((candidate) => candidate.chapterId === chapter.id || candidate.fragments.some((fragment) => fragment.chapterId === chapter.id)); return <button key={chapter.id} className={selected === index ? 'is-selected' : ''} onClick={() => { if (index !== undefined && index >= 0) setSelected(index); }}>{chapter.title || tx(language, 'Capitol fără titlu', 'Capitolo senza titolo', 'Untitled chapter')}<small>{index !== undefined && index >= 0 ? index + 1 : '—'}</small></button>; })}
        </section>)}
      </aside>
      <main className="desk-page-layout-main">
        <div className="desk-page-layout-toolbar">
          <button type="button" aria-label={tx(language, 'Prima pagină', 'Prima pagina', 'First page')} onClick={() => jump(0)} disabled={!plan?.pages.length}><ChevronsLeft size={16} /></button><button type="button" aria-label={tx(language, 'Pagina anterioară', 'Pagina precedente', 'Previous page')} onClick={() => jump(selected - 1)} disabled={selected <= 0}><ChevronLeft size={16} /></button>
          <label><input aria-label={tx(language, 'Numărul paginii fizice curente', 'Numero pagina fisica corrente', 'Current physical page number')} type="number" min="1" max={plan?.pages.length || 1} value={page?.physicalIndex || 1} onChange={(event) => jump(Number(event.target.value) - 1)} /> / {plan?.pages.length || 0}</label>
          <button type="button" aria-label={tx(language, 'Pagina următoare', 'Pagina successiva', 'Next page')} onClick={() => jump(selected + 1)} disabled={selected >= (plan?.pages.length || 1) - 1}><ChevronRight size={16} /></button><button type="button" aria-label={tx(language, 'Ultima pagină', 'Ultima pagina', 'Last page')} onClick={() => jump((plan?.pages.length || 1) - 1)} disabled={!plan?.pages.length}><ChevronsRight size={16} /></button>
          <span className="desk-page-layout-toolbar-separator" />
          <label className="desk-page-layout-select"><span>{tx(language, 'Vedere', 'Vista', 'View')}</span><select value={spread ? 'spread' : 'single'} onChange={(event) => setSpread(event.target.value === 'spread')}><option value="spread">{tx(language, 'Deschidere', 'Apertura', 'Spread')}</option><option value="single">{tx(language, 'Pagină', 'Pagina', 'Page')}</option></select></label>
          <label className="desk-page-layout-zoom"><span>{tx(language, 'Zoom', 'Zoom', 'Zoom')}</span><input type="range" min="35" max="100" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /><b>{zoom}%</b></label>
          <button type="button" className="desk-page-layout-quiet" onClick={() => fitPreview('page')}><Scan size={14}/>{tx(language, 'Potrivește pagina', 'Adatta pagina', 'Fit page')}</button>
          <button type="button" className="desk-page-layout-quiet" onClick={() => fitPreview('spread')}><Scan size={14}/>{tx(language, 'Potrivește deschiderea', 'Adatta apertura', 'Fit spread')}</button>
          <button type="button" className="desk-page-layout-quiet" aria-pressed={guides.trim || guides.bleed || guides.text} onClick={() => { const show = !(guides.trim || guides.bleed || guides.text); setGuides({trim:show,bleed:show,text:show}); }}>{tx(language, 'Ghiduri', 'Guide', 'Guides')}</button>
        </div>
        <div ref={previewRef} className={`desk-page-layout-preview ${spread ? 'is-spread' : 'is-single'}`} data-surface={surface}>
          {state === 'calculating' && !plan && <div className="desk-page-layout-state">{tx(language, 'Se calculează prima paginare…', 'Calcolo della prima impaginazione…', 'Calculating the first page layout…')}</div>}
          {state === 'error' && <div className="desk-page-layout-error" role="alert"><strong>{tx(language, 'Paginarea nu s-a putut actualiza.', 'Impossibile aggiornare la paginazione.', 'Page layout could not be updated.')}</strong><span>{error}</span><button type="button" onClick={retry}><RefreshCw size={14} />{tx(language, 'Reîncearcă', 'Riprova', 'Retry')}</button></div>}
          {plan && <div className={`desk-page-layout-spread ${spread ? '' : 'is-single'}`} style={{ '--preview-zoom': zoom / 70 } as React.CSSProperties}>
            {spreadIndices.map((idx, slot) => {
              const selectedPage = idx === null ? null : plan.pages[idx] || null;
              const slotPage = spread && spreadIndices.length === 2 ? (idx === null ? null : selectedPage) : selectedPage;
              return <div className={`desk-page-layout-slot slot-${slot}`} key={`${idx ?? 'spacer'}-${slot}`}>
                {slotPage ? <PagePaper page={slotPage} design={design} blocks={blocks} scale={zoom / 70} guides={guides} openChapter={onOpenChapter} /> : <div className="desk-page-layout-paper-slot" aria-hidden="true" />}
              </div>;
            })}
            <div className="desk-page-layout-guides-control"><label><input type="checkbox" checked={guides.trim} onChange={(event) => setGuides((value) => ({ ...value, trim: event.target.checked }))} />{tx(language, 'Tăiere', 'Taglio', 'Trim')}</label>{design.bleed.topUm + design.bleed.bottomUm + design.bleed.innerUm + design.bleed.outerUm > 0 && <label><input type="checkbox" checked={guides.bleed} onChange={(event) => setGuides((value) => ({ ...value, bleed: event.target.checked }))} />Bleed</label>}<label><input type="checkbox" checked={guides.text} onChange={(event) => setGuides((value) => ({ ...value, text: event.target.checked }))} />{tx(language, 'Zonă text', 'Area testo', 'Text area')}</label></div>
          </div>}
          {state === 'ready' && !plan?.pages.length && <div className="desk-page-layout-state">{tx(language, 'Adaugă text sau o secțiune pentru a genera pagini.', 'Aggiungi testo o una sezione per generare pagine.', 'Add text or a section to generate pages.')}</div>}
        </div>
        <div className="desk-page-layout-status"><span>{tx(language, 'Pagină fizică', 'Pagina fisica', 'Physical page')} {pageNumber}</span><span>{page?.zone === 'front' ? tx(language, 'Preliminare', 'Frontespizio', 'Front matter') : page?.zone === 'back' ? tx(language, 'Final', 'Finale', 'Back matter') : tx(language, 'Corp', 'Corpo', 'Body')}{page?.printedLabel ? ` · ${tx(language, 'număr tipărit', 'numero stampato', 'printed')} ${page.printedLabel}` : ''}</span><span>{state === 'calculating' ? tx(language, 'Plan în curs', 'Piano in corso', 'Plan updating') : state === 'ready' ? tx(language, 'Plan actual', 'Piano aggiornato', 'Current plan') : tx(language, 'Plan indisponibil', 'Piano non disponibile', 'Plan unavailable')}</span></div>
        {surface === 'organize' && <section className="desk-page-layout-organize"><header><h3>{tx(language, 'Organizare', 'Organizzazione', 'Organize')}</h3><span>{tx(language, 'Ordinea capitolelor urmează manuscrisul.', 'L’ordine dei capitoli segue il manoscritto.', 'Chapter order follows the manuscript.')}</span></header><div className="desk-page-layout-thumbnails">{plan?.pages.map((item, index) => <button key={`${item.physicalIndex}-${item.role}`} className={selected === index ? 'is-selected' : ''} onClick={() => setSelected(index)}><span className="desk-page-layout-thumb" style={{ aspectRatio: `${design.trimWidthUm} / ${design.trimHeightUm}` }}>{item.fragments.slice(0, 5).map((fragment, fragmentIndex) => <i key={`${fragment.blockId}-${fragmentIndex}`} style={{ top: `${8 + fragmentIndex * 12}%`, left: '12%', width: '76%' }} />)}</span><b>{tx(language, 'Fizică', 'Fisica', 'Physical')} {item.physicalIndex}</b><small>{item.zone === 'front' ? tx(language, 'Preliminară', 'Frontespizio', 'Front matter') : item.chapterTitle || item.role === 'generated-blank' ? item.chapterTitle || tx(language, 'Albă automată', 'Bianca automatica', 'Generated blank') : tx(language, 'Corp', 'Corpo', 'Body')}</small></button>)}</div><div className="desk-page-layout-section-actions"><label>{tx(language, 'Adaugă secțiune', 'Aggiungi sezione', 'Add section')}<select value="" onChange={(event) => { if (event.target.value) addSection(event.target.value as EditorialSection['kind']); }}><option value="">{tx(language, 'Alege tipul…', 'Scegli tipo…', 'Choose type…')}</option>{(['title','copyright','dedication','preface','acknowledgements','blank','custom'] as EditorialSection['kind'][]).map((kind) => <option key={kind} value={kind}>{sectionNames(language)[kind]}</option>)}</select></label><button type="button" onClick={() => addSection('custom', 'back')}><FilePlus2 size={15} />{tx(language, 'Secțiune finală', 'Sezione finale', 'Back matter section')}</button></div>
          {settings.sections.map((item) => <div className="desk-page-layout-section-edit" key={item.id}><button className="desk-page-layout-section-title" type="button" onClick={() => setOpenSection(openSection === item.id ? null : item.id)}>{item.title || sectionNames(language)[item.kind]} <small>{item.zone === 'front' ? tx(language, 'Preliminară', 'Frontespizio', 'Front') : tx(language, 'Finală', 'Finale', 'Back')}</small></button><button type="button" title={tx(language, 'Mută în sus', 'Sposta su', 'Move up')} onClick={() => moveSection(item,-1)}>↑</button><button type="button" title={tx(language, 'Mută în jos', 'Sposta giù', 'Move down')} onClick={() => moveSection(item,1)}>↓</button><button type="button" title={tx(language, 'Șterge secțiunea', 'Elimina sezione', 'Delete section')} onClick={() => removeSection(item)}><Trash2 size={14} /></button>{openSection === item.id && <div className="desk-page-layout-section-fields"><label>{tx(language, 'Titlu', 'Titolo', 'Title')}<input value={item.title} onChange={(event) => updateSection(item.id,{ title: event.target.value })} /></label>{item.kind !== 'blank' && item.kind !== 'toc' && <label>{tx(language, 'Conținut editorial local', 'Contenuto editoriale locale', 'Local editorial content')}<textarea value={item.html.replace(/<[^>]*>/gu,'')} rows={5} onChange={(event) => updateSection(item.id,{ html: sanitizeBookHtml(`<p>${esc(event.target.value).replace(/\n/gu,'</p><p>')}</p>`) })} /></label>}<label><input type="checkbox" checked={item.includeInContents} onChange={(event) => updateSection(item.id,{ includeInContents: event.target.checked })} />{tx(language, 'Include în cuprins', 'Includi nell’indice', 'Include in contents')}</label></div>}</div>)}</section>}
        {surface === 'contents' && <section className="desk-page-layout-contents"><header><h3>{tx(language, 'Cuprins automat', 'Indice automatico', 'Automatic contents')}</h3><label><input type="checkbox" checked={settings.contents.enabled} onChange={(event) => patchNested('contents',{ enabled: event.target.checked })} />{tx(language, 'Include cuprinsul în paginare', 'Includi l’indice nell’impaginazione', 'Include contents in layout')}</label></header><label>{tx(language, 'Titlu cuprins', 'Titolo indice', 'Contents title')}<input value={settings.contents.title} onChange={(event) => patchNested('contents',{ title: event.target.value })} /></label><label><input type="checkbox" checked={settings.contents.leaders} onChange={(event) => patchNested('contents',{ leaders: event.target.checked })} />{tx(language, 'Puncte de ghidare', 'Punti guida', 'Leader dots')}</label><label><input type="checkbox" checked={settings.contents.includeFrontMatter} onChange={(event) => patchNested('contents',{ includeFrontMatter: event.target.checked })} />{tx(language, 'Include secțiunile preliminare marcate', 'Includi le sezioni introduttive selezionate', 'Include selected front matter')}</label><p>{plan?.contentsConverged ? `${tx(language, 'Cuprins convergent', 'Indice convergente', 'Contents converged')} · ${plan.iterations} ${tx(language, 'iterații', 'iterazioni', 'iterations')}` : tx(language, 'Cuprinsul nu a ajuns la un punct stabil. Numerele nu sunt prezentate ca finale.', 'L’indice non è stabile. I numeri non vengono presentati come definitivi.', 'Contents did not reach a stable layout. Page numbers are not shown as final.')}</p><ol>{plan?.contentsEntries.map((entry) => <li key={entry.chapterId || entry.sectionId}><button type="button" onClick={() => { setSelected(entry.physicalPage - 1); if (entry.chapterId) onOpenChapter(entry.chapterId); else if (entry.sectionId) setOpenSection(entry.sectionId); }}>{entry.title || '—'} <span>{plan.contentsConverged ? entry.printedLabel || tx(language, 'fără număr tipărit', 'senza numero stampato', 'no printed folio') : tx(language, 'număr instabil', 'numero instabile', 'unstable page number')}</span></button></li>)}</ol></section>}
        {surface === 'rules' && <section className="desk-page-layout-rules"><h3>{tx(language, 'Reguli de pagină', 'Regole pagina', 'Page rules')}</h3><div className="desk-page-layout-rule-grid"><label>{tx(language, 'Începutul corpului', 'Inizio del corpo', 'Body starts')}<select value={settings.rules.bodyStart} onChange={(event) => patchNested('rules',{ bodyStart: event.target.value as 'recto' | 'verso' })}><option value="recto">Recto</option><option value="verso">Verso</option></select></label><label>{tx(language, 'Început capitol', 'Inizio capitolo', 'Chapter starts')}<select value={settings.rules.defaultChapterStart} onChange={(event) => patchNested('rules',{ defaultChapterStart: event.target.value as BookPageLayoutSettings['rules']['defaultChapterStart'] })}><option value="next-page">{tx(language, 'Pagină nouă', 'Nuova pagina', 'Next page')}</option><option value="recto">Recto</option><option value="verso">Verso</option><option value="continuous">{tx(language, 'Continuu', 'Continuo', 'Continuous')}</option></select></label><label>{tx(language, 'Antet stânga', 'Intestazione sinistra', 'Left header')}<select value={settings.rules.headerLeft} onChange={(event) => patchNested('rules',{ headerLeft: event.target.value as BookPageLayoutSettings['rules']['headerLeft'] })}>{(['none','book','chapter','author'] as const).map((value) => <option key={value} value={value}>{value === 'none' ? tx(language,'Nimic','Niente','None') : value === 'book' ? tx(language,'Titlul cărții','Titolo libro','Book title') : value === 'chapter' ? tx(language,'Titlul capitolului','Titolo capitolo','Chapter title') : tx(language,'Autor','Autore','Author')}</option>)}</select></label><label>{tx(language, 'Antet dreapta', 'Intestazione destra', 'Right header')}<select value={settings.rules.headerRight} onChange={(event) => patchNested('rules',{ headerRight: event.target.value as BookPageLayoutSettings['rules']['headerRight'] })}>{(['none','book','chapter','author'] as const).map((value) => <option key={value} value={value}>{value === 'none' ? tx(language,'Nimic','Niente','None') : value === 'book' ? tx(language,'Titlul cărții','Titolo libro','Book title') : value === 'chapter' ? tx(language,'Titlul capitolului','Titolo capitolo','Chapter title') : tx(language,'Autor','Autore','Author')}</option>)}</select></label><label>{tx(language, 'Poziția folio', 'Posizione folio', 'Folio position')}<select value={settings.rules.footerPosition} onChange={(event) => patchNested('rules',{ footerPosition: event.target.value as BookPageLayoutSettings['rules']['footerPosition'] })}><option value="none">{tx(language,'Fără număr','Senza numero','No folio')}</option><option value="center">{tx(language,'Centrat','Centrato','Centered')}</option><option value="outside">{tx(language,'Exterior','Esterno','Outside')}</option></select></label><label>{tx(language, 'Minim rânduri văduve/orfane', 'Minimo righe vedove/orfane', 'Minimum widow/orphan lines')}<select value={settings.rules.minimumWidowOrphanLines} onChange={(event) => patchNested('rules',{ minimumWidowOrphanLines: Number(event.target.value) as 1|2|3 })}><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label></div><label className="desk-page-layout-check"><input type="checkbox" checked={settings.rules.suppressHeaderOnOpenings} onChange={(event) => patchNested('rules',{ suppressHeaderOnOpenings: event.target.checked })} />{tx(language,'Suprimă antetul la început de capitol și pagină albă','Nascondi intestazione su aperture e pagine bianche','Suppress header on chapter openings and blank pages')}</label><label className="desk-page-layout-check"><input type="checkbox" checked={settings.rules.suppressFolioOnOpenings} onChange={(event) => patchNested('rules',{ suppressFolioOnOpenings: event.target.checked })} />{tx(language,'Ascunde numărul pe pagina de deschidere (pagina continuă să conteze)','Nascondi il numero sulla pagina di apertura (la pagina continua a contare)','Hide folio on opening pages (page still counts)')}</label><p>{tx(language,'Aplicate în planul fizic curent; nu modifică manuscrisul sau exporturile existente.', 'Applicate al piano fisico corrente; non modificano il manoscritto o gli export esistenti.', 'Applied to the current physical plan; manuscript and existing exports remain unchanged.')}</p></section>}
      </main>
      <aside className="desk-page-layout-inspector"><h3>{surface === 'rules' ? tx(language,'Reguli active','Regole attive','Active rules') : tx(language,'Geometrie','Geometria','Geometry')}</h3>{page && <><dl><div><dt>{tx(language,'Format finit','Formato finito','Trim size')}</dt><dd>{design.trimWidthUm/1000} × {design.trimHeightUm/1000} mm</dd></div><div><dt>{tx(language,'Zonă text','Area testo','Text area')}</dt><dd>{(page.text.widthUm/1000).toFixed(1)} × {(page.text.heightUm/1000).toFixed(1)} mm</dd></div><div><dt>{tx(language,'Gutter efectiv','Gutter effettivo','Effective gutter')}</dt><dd>{((page.parity === 'recto' ? design.margins.innerUm : design.margins.innerUm)+design.extraGutterUm)/1000} mm</dd></div><div><dt>{tx(language,'Poziție','Posizione','Position')}</dt><dd>{tx(language,'Fizică','Fisica','Physical')} {page.physicalIndex}{page.printedLabel ? ` · ${tx(language,'tipărit','stampata','folio')} ${page.printedLabel}` : ` · ${tx(language,'număr ascuns','numero nascosto','folio hidden')}`}</dd></div><div><dt>{tx(language,'Zonă','Zona','Zone')}</dt><dd>{page.zone === 'front' ? tx(language,'Preliminară','Frontespizio','Front matter') : page.zone === 'body' ? tx(language,'Corp','Corpo','Body') : tx(language,'Finală','Finale','Back matter')}</dd></div></dl><button type="button" className="desk-page-layout-open-source" disabled={!page.chapterId} onClick={() => onOpenChapter(page.chapterId)}>{tx(language,'Deschide în manuscris','Apri nel manoscritto','Open in manuscript')}</button></>}{plan?.diagnostics.map((diagnostic) => <p key={diagnostic} className="desk-page-layout-warning">{diagnostic}</p>)}{errorMessage && <p className="desk-page-layout-warning" role="alert">{errorMessage}</p>}</aside>
    </div>
    {state === 'error' && plan && <div className="desk-page-layout-stale" role="status">{tx(language,'Previzualizare anterioară · reflow eșuat','Anteprima precedente · impaginazione non riuscita','Previous preview · reflow failed')}</div>}
  </section>;
}
