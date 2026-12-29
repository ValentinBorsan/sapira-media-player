import { memo, useMemo, useRef, useState } from 'react';
import { Archive, ArchiveRestore, BookOpen, BookText, Boxes, ChevronRight, Clock3, Copy, Download,
  FileCheck2, Files, Globe2, History, Image, Images, Info, Layers, MoreHorizontal, PanelsTopLeft,
  PenLine, Play, Ruler, SlidersHorizontal, Type, type LucideIcon } from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { DeskButton } from '../SignatureControls';
import type { SapiraBookProject, ChapterStatus } from './booksStore';
import { overviewMetrics, publicationHistory, resumeBook, type Destination } from './overviewModel';
import { coverLayerSvg } from './coverLayerSvg';
import { resolveBookFormatPreset } from './bookDesign';
import './bookOverview.css';

const Front = memo(function Front({project:p}: {project:SapiraBookProject}) {
  const design = p.coverDesign;
  const layers = design?.layers.filter(l=>l.visible && l.panel==='front');
  if (design && layers?.length) {
    const w = (p.publicationDesign?.trimWidthUm ?? 148000)/1000;
    const h = (p.publicationDesign?.trimHeightUm ?? 210000)/1000;
    return <svg aria-hidden viewBox={`0 0 ${w*3} ${h*3}`} style={{background:design.background}}>
      {layers.map(layer=>coverLayerSvg(p,p.coverAssets ?? {},layer,3))}
    </svg>;
  }
  return p.coverDataUrl ? <img alt="" src={p.coverDataUrl}/> : <BookOpen size={42} strokeWidth={1.2}/>;
});

type Props = {
  project:SapiraBookProject; language:SapiraLanguage; status:string; saved:boolean; blocked:boolean;
  words:number; kindLabel:string; chapterLabels:Record<ChapterStatus,string>; chapterId:string;
  navigate:(to:Destination)=>void; details:()=>void;
  backup:()=>Promise<void>; duplicate:()=>Promise<void>; archive:()=>Promise<void>;
};
type Step = [Destination,LucideIcon,string,string];

export function BookOverview({project:p,language,status,saved,blocked,words,kindLabel,chapterLabels,chapterId,
  navigate,details,backup,duplicate,archive}:Props) {
  const t = (ro:string,it:string,en:string)=>tr(language,{ro,it,en});
  const number = useMemo(()=>new Intl.NumberFormat(language,{maximumFractionDigits:3}),[language]);
  const n = number.format;
  const metrics = useMemo(()=>overviewMetrics(p),[p]);
  const history = useMemo(()=>publicationHistory(p,saved),[p.id,p.revision,saved]);
  const resume = useMemo(()=>resumeBook(p),[p]);
  const [busy,setBusy] = useState(false);
  const management = useRef<HTMLDetailsElement>(null);
  const run = async (action:()=>Promise<void>)=>{
    if (busy || blocked) return;
    if (management.current) management.current.open=false;
    setBusy(true);
    try { await action(); } finally { setBusy(false); }
  };
  const missing = t('Nespecificat','Non specificato','Not specified');
  const cover = t('Copertă','Copertina','Cover');
  const design = p.publicationDesign;
  const dims = design ? n(design.trimWidthUm/1000)+' × '+n(design.trimHeightUm/1000)+' mm' : missing;
  const preset = design && resolveBookFormatPreset(design.trimWidthUm,design.trimHeightUm);
  const format = preset && /^[ab]\d$/.test(preset) ? preset.toUpperCase()+' · '+dims : dims;
  const coloring = metrics.kind === 'coloring';
  const coverRoute:Destination = coloring ? {view:'coloring-cover'} : {view:'publishing',surface:'cover'};
  const publication:Destination = coloring ? {view:'coloring-export'} : {view:'publishing',surface:'export'};
  const publish = t('Verifică publicarea','Verifica pubblicazione','Check publishing');
  const chapters = t('Capitole','Capitoli','Chapters');
  const pages = t('Pagini fizice','Pagine fisiche','Physical pages');
  const pictures = t('Ilustrații','Illustrazioni','Illustrations');
  const bookFormat = t('Format carte','Formato libro','Book format');
  const pageLabel = t('Pagini și capitole','Pagine e capitoli','Pages and chapters');
  const workshop = t('Atelier imagine','Laboratorio immagini','Image Workshop');
  const open = t('Deschide','Apri','Open');
  const manuscript = t('Manuscris','Manoscritto','Manuscript');
  const check = t('Verificări','Controlli','Checks');
  const title = p.title || missing;
  const chapter = p.chapters.find(c=>c.id === chapterId) ?? p.chapters.find(c=>c.id===resume.id);
  const context = coloring ? p.coloringStudio?.materials.find(m=>m.id===resume.id)?.label : chapter?.title;
  const page = coloring ? metrics.pages.findIndex(item=>item.id===resume.id)+1 : 0;
  const placements = t('plasări','posizionamenti','placements');
  const used = t('utilizate','usate','used');
  const wordLabel = t('Cuvinte','Parole','Words');
  const coverText = p.coverDesign || p.coverDataUrl ? 'Cover Studio' : t('Creează coperta','Crea copertina','Create cover');
  const steps:Step[] = coloring ? [
    [{view:'coloring'},Images,pictures,used+' '+n(metrics.used)+' · '+t('neplasate','non inserite','unplaced')+' '+n(metrics.unused)],
    [{view:'coloring-workshop'},SlidersHorizontal,workshop,t('Editare nedistructivă','Modifica non distruttiva','Non-destructive editing')],
    [{view:'coloring-pages'},Layers,pageLabel,n(metrics.placements)+' '+placements+' · Smart Verso'],
    [{view:'publishing'},Ruler,bookFormat,format],
    [coverRoute,Image,cover,coverText],
    [publication,FileCheck2,t('Export PDF','Esporta PDF','PDF export'),t('Interior și probă','Interni e prova','Interior and proof')],
  ] : [
    [{view:'manuscript'},PenLine,manuscript,n(metrics.chapters)+' '+chapters.toLocaleLowerCase(language)],
    [{view:'characters'},Boxes,t('Universul poveștii','Universo narrativo','Story world'),n(metrics.storyCount)+' '+t('elemente','elementi','entries')],
    [{view:'sessions'},Clock3,t('Sesiuni și Focus','Sessioni e Focus','Sessions & Focus'),n(metrics.sessions)+' '+t('sesiuni','sessioni','sessions')],
    [{view:'revisions'},History,t('Revizuire','Revisione','Revision'),n(metrics.versions)+' '+t('versiuni','versioni','versions')],
    [{view:'publishing',surface:'design'},Ruler,t('Design carte','Design del libro','Book Design'),format],
    [{view:'publishing',surface:'layout'},PanelsTopLeft,'Page Layout',t('Necesită paginare','Impaginazione richiesta','Pagination required')],
    [coverRoute,Image,cover,coverText],
    [publication,FileCheck2,t('Publicare','Pubblicazione','Publishing'),'PDF · EPUB'],
  ];
  const stats:[LucideIcon,string,number][] = coloring
    ? [[BookText,chapters,metrics.chapters],[Images,pictures,metrics.imported],[Files,pages,metrics.total]]
    : [[BookText,chapters,metrics.chapters],[Type,wordLabel,words],[FileCheck2,chapterLabels.complete,metrics.states.complete]];
  const targets:Record<string,string> = {
    custom:t('PDF interior','PDF interno','Interior PDF'), digital:t('PDF digital','PDF digitale','Digital PDF'),
    proof:t('Probă capitole','Prova capitoli','Chapter Proof'), kdp:'KDP',
    'cover-pdf':t('PDF copertă','PDF copertina','Cover PDF'), epub:'EPUB',
  };
  targets['interior-pdf']=targets.custom;
  targets['digital-pdf']=targets.digital;
  const labels:Record<string,string> = {
    absent:t('Fără rezultat','Nessun esito','No result'), stale:t('Depășit','Superato','Outdated'),
    blocked:t('Blocat','Bloccato','Blocked'), warning:t('Avertismente','Avvisi','Warnings'),
    unchecked:t('Neverificat','Non verificato','Unchecked'), exported:t('Exportat','Esportato','Exported'),
  };
  const resumeLabel = coloring
    ? resume.view==='coloring-pages' ? t('Continuă compoziția','Continua composizione','Continue composition') : t('Continuă proiectul','Continua progetto','Continue project')
    : chapter ? t('Continuă manuscrisul','Continua manoscritto','Continue manuscript') : t('Adaugă capitol','Aggiungi capitolo','Add chapter');
  const actionTitle = t('Gestionare proiect','Gestione progetto','Manage project');
  return <div className="bo" aria-label={title}>
    <aside className="bo-identity">
      <div className="bo-eyebrow">{t('Proiect','Progetto','Project')}</div>
      <button type="button" className="bo-cover" onClick={()=>navigate(coverRoute)} title={coverText} aria-label={coverText}>
        <Front project={p}/>
      </button>
      <h2 title={title}>{title}</h2><p>{p.author || missing}</p>
      <dl>
        <dt><BookOpen/>{t('Tip','Tipo','Type')}</dt><dd>{kindLabel}</dd>
        <dt><Globe2/>{t('Limbă','Lingua','Language')}</dt><dd>{p.language || missing}</dd>
        <dt><Ruler/>{t('Format','Formato','Format')}</dt><dd>{format}</dd>
      </dl>
      <DeskButton onClick={details} disabled={busy || blocked} title={blocked ? status : undefined}><Info/>{t('Detalii carte','Dettagli libro','Book details')}</DeskButton>
    </aside>
    <main className="bo-main">
      <header><div className="bo-eyebrow">Sapira Books</div>
        <h1 title={title} dir="auto">{title}</h1>
        <div className="bo-actions">
          <span role="status">{status} · r{n(p.revision)}</span>
          <DeskButton tone="primary" onClick={()=>navigate(resume)} disabled={busy}><Play/>{resumeLabel}</DeskButton>
          <DeskButton disabled={busy || blocked} title={blocked ? status : undefined} aria-busy={busy} onClick={()=>void run(backup)}><Download/>{t('Backup .spb','Backup .spb','Back up .spb')}</DeskButton>
        </div>
      </header>
      <div className="bo-stats">{stats.map(([Icon,label,count])=><div key={label}><Icon/><b>{n(count)}</b><span>{label}</span></div>)}</div>
      {!coloring && !!p.targetWords && p.targetWords>0 && <div className="bo-goal">
        <progress aria-label={wordLabel} max={p.targetWords} value={Math.min(words,p.targetWords)}/>{n(words)} / {n(p.targetWords)} {wordLabel.toLocaleLowerCase(language)}
      </div>}
      <nav aria-label={t('Parcurs editorial','Percorso editoriale','Editorial journey')}>
        {steps.map(([to,Icon,label,detail])=><button type="button" key={to.surface || to.view}
          data-destination={to.surface || to.view} onClick={()=>navigate(to)}>
          <Icon/><strong>{label}</strong><span>{detail || open}</span><ChevronRight/>
        </button>)}
      </nav>
    </main>
    <aside className="bo-context">
      <section>
        <details ref={management} onKeyDown={e=>{
          if (e.key==='Escape') { e.currentTarget.open=false; e.currentTarget.querySelector('summary')?.focus(); }
        }} onBlur={e=>{if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false;}}>
          <summary onClick={e=>e.currentTarget.focus()} aria-label={actionTitle} title={actionTitle}><MoreHorizontal/></summary>
          <div>
            <DeskButton disabled={blocked || busy} title={blocked ? status : undefined} onClick={()=>void run(duplicate)}><Copy/>{t('Duplică','Duplica','Duplicate')}</DeskButton>
            <DeskButton disabled={blocked || busy} title={blocked ? status : undefined} onClick={()=>void run(archive)}>
              {p.archived ? <ArchiveRestore/> : <Archive/>}{p.archived ? t('Dezarhivează','Ripristina','Restore') : t('Arhivează','Archivia','Archive')}
            </DeskButton>
          </div>
        </details>
        <h2>{t('Ultimul context','Ultimo contesto','Last context')}</h2>
        <strong>{coloring ? steps.find(([to])=>to.view===resume.view)?.[2] : manuscript}</strong>
        <p>{page ? t('Pagina','Pagina','Page')+' '+n(page) : context || (coloring ? '' : missing)}</p>
        {p.archived && <p>{t('Proiect arhivat','Progetto archiviato','Archived project')}</p>}
      </section>
      <section>
        <h2>{coloring ? pages : chapters}</h2>
        <dl>{(coloring ? [
          [t('Pagini ilustrate','Pagine illustrate','Illustration pages'),metrics.illustrations],
          [t('Protecție verso','Protezione retro','Protection versos'),metrics.genProtection],
          [t('Albe manuale','Bianche manuali','Manual blanks'),metrics.manualBlanks],
          [t('Speciale','Speciali','Special pages'),metrics.specials],
        ] as [string,number][] : (Object.keys(metrics.states) as ChapterStatus[]).map(key=>[chapterLabels[key],metrics.states[key]] as const))
          .map(([label,count])=><div key={label}><dt>{label}</dt><dd>{n(count)}</dd></div>)}
        </dl>
        {coloring && design && <p>Bleed · {Object.values(design.bleed).every(v=>v===0) ? '0 mm' :
          [design.bleed.innerUm,design.bleed.outerUm,design.bleed.topUm,design.bleed.bottomUm].map(v=>n(v/1000)).join(' / ')+' mm'}
          <br/>{t('Interior / exterior / sus / jos','Interno / esterno / alto / basso','Inside / outside / top / bottom')}</p>}
      </section>
      <section>
        <h2>{check} · r{n(p.revision)}</h2>
        {history ? <dl>{history.map(row=><div key={row.target}><dt>{targets[row.target]}</dt>
          <dd data-state={row.state}>{labels[row.state]}{row.revision!==undefined && ' · r'+n(row.revision)}</dd></div>)}</dl>
          : <p role="alert">{t('Istoric indisponibil','Cronologia non disponibile','History unavailable')}</p>}
        <DeskButton onClick={()=>navigate(publication)}><FileCheck2/>{publish}</DeskButton>
      </section>
    </aside>
  </div>;
}
