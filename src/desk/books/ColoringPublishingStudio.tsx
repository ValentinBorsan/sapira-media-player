import {useEffect,useMemo,useRef,useState} from 'react';
import {BookOpen, LayoutDashboard, ClipboardCheck, SlidersHorizontal, History, Layers, Printer, FileText, Archive, Download, Maximize, PanelLeft, PanelRight, CheckCircle2, AlertTriangle, ChevronRight, FolderOpen, Trash2} from 'lucide-react';
import {tr,type SapiraLanguage} from '../../utils/i18n';
import type {SapiraBookProject} from './booksStore';
import {sanitizeColoringFileName} from './coloringModel';
import type {ColoringPreflightFinding, ColoringPdfPostflightResult} from './coloringPdfExport';
import {publicationPlan,profiles,type PublicationPlan,type Target} from './coloringPublication';
import {makePublicationPdf,previewPage} from './coloringPublicationPdf';
import {SapiraSelect} from './SapiraSelect';
import './coloringPublishing.css';

type Job = {
  id:string; projectId:string; revision:number; fingerprint:string; started:number; ended?:number;
  target:Target; status:'running'|'completed'|'failed'|'cancelled'; name:string;
  mapping:PublicationPlan['mapping']; diagnostics:PublicationPlan['report']; acknowledged:boolean;
  receiptId?:string; postflight?:ColoringPdfPostflightResult; error?:string;
};
function readJobs(key:string):Job[]{
  try {return JSON.parse(localStorage.getItem(key)||'[]').filter((j:Job)=>j && profiles[j.target] && Array.isArray(j.mapping) && typeof j.fingerprint==='string');}
  catch{return [];}
}

// Serialize offscreen thumbnails so scrolling cannot decode an entire book at once.
const queues={thumbnail:Promise.resolve(),page:Promise.resolve()};
function Sheet({plan,locale,index,small=false,error,guides=false}:{plan:PublicationPlan;locale:'ro'|'it'|'en';index:number;small?:boolean;error:string;guides?:boolean}){
  const ref=useRef<HTMLSpanElement>(null);
  const [url,setUrl]=useState('');
  useEffect(()=>{
    if(small&&plan.rows[index]?.page.kind==='blank')return;
    const controller=new AbortController();
    const signal=controller.signal;
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(e=>e.isIntersecting)) return;
      observer.disconnect();
      const lane=small?'thumbnail':'page';
      queues[lane]=queues[lane].then(async()=>{
        if(signal.aborted || !ref.current)return;
        try{
          const src=await previewPage(plan,locale,signal,index,small?150:1700);
          if(!signal.aborted)setUrl(src);
        }catch{if(!signal.aborted)setUrl('error');}
      });
    });
    observer.observe(ref.current!);
    return ()=>{controller.abort();observer.disconnect();};
  },[plan,locale,index,small]);
  const r=plan.rows[index];
  const m=r?.media, t=r?.trim,g=r?.geometry;
  const box=(x:number,y:number,w:number,h:number)=>({left:x/m[2]*100+'%',bottom:y/m[3]*100+'%',width:w/m[2]*100+'%',height:h/m[3]*100+'%'});
  return <span className="cp-sheet" ref={ref} style={{aspectRatio:r?m[2]/m[3]:undefined}}>
    {url==='error'?<span role="alert">{error} {r?.physicalIndex}</span>:url?<img alt="" src={url}/>: small&&r?.page.kind==='blank'?null:'…'}
    {guides&&r&&<><i style={box(t[0],t[1],t[2]-t[0],t[3]-t[1])}/><i style={box(t[0]+g.textXUm,t[3]-g.textYUm-g.textHeightUm,g.textWidthUm,g.textHeightUm)}/></>}
  </span>;
}

function formatBytes(bytes: number, language: SapiraLanguage): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString(language, { maximumFractionDigits: 1 })} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString(language, { maximumFractionDigits: 2 })} MB`;
}

export function ColoringPublishingStudio({
  project,saved,onOpenPage,onOpenWorkshop,
  language,
  saveStateLabel,
  onGoToPages,
  onGoToFormat,
  onGoToCover,
  onExportBackup,
}: {
  project: SapiraBookProject; saved:boolean;
  onOpenPage:(id:string)=>void; onOpenWorkshop:(id:string)=>void;
  language: SapiraLanguage;
  saveStateLabel: string;
  onGoToPages: () => void;
  onGoToFormat: () => void;
  onGoToCover: () => void;
  onExportBackup: () => void;
}) {

  const l=(ro:string,it:string,en:string)=>tr(language,{ro,it,en});
  const locale=language==='ro'||language==='it'?language:'en';
  const [view,setView]=useState(0);
  const [target,setTarget]=useState<Target>('custom');
  const [ids,setIds]=useState<string[]>([]);
  const plan=useMemo(()=>publicationPlan(project,target,ids,locale),[project,target,ids,locale]);
  const {rows,report:pf,design,chapters}=plan;
  const [digest,setDigest]=useState({plan,hash:''});
  const hash=digest.plan===plan?digest.hash:'';
  const [ack,setAck]=useState('');
  const [severity,setSeverity]=useState('');
  const [category,setCategory]=useState('');
  const [pageId,setPageId]=useState('');
  const [spread,setSpread]=useState(true);
  const [cover,setCover]=useState(false);
  const [zoom,setZoom]=useState('fit');
  const [guides,setGuides]=useState(false);
  const [left,setLeft]=useState(true),[right,setRight]=useState(true);
  const studio=useRef<HTMLElement>(null);
  const controller=useRef<AbortController|null>(null);
  const [progress,setProgress]=useState('');
  const [error,setError]=useState('');
  
  const key='sapira.coloring.exports.v1.'+project.id;
  const [jobs,setJobs]=useState(()=>readJobs(key));
  const [filter,setFilter]=useState(''),[date,setDate]=useState(''),[state,setState]=useState('');
  const [access,setAccess]=useState<Record<string,string>>({});
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>{
    let live=true;
    setAck('');
    plan.fingerprint.then(hash=>{if(live)setDigest({plan,hash});}).catch(()=>setError('SHA-256'));
    return ()=>{live=false;};
  },[plan]);
  const index=Math.max(0,rows.findIndex(r=>r.page.id===pageId));
  const row=rows[index];
  const first=spread && row?.metrics.parity==='recto' && rows[index-1]?.physicalIndex===row.physicalIndex-1?index-1:index;
  const pair=spread && rows[first]?.metrics.parity==='verso' && rows[first+1]?.physicalIndex===rows[first].physicalIndex+1;
  const preview=(i:number)=>{setCover(false);setPageId(rows[i]?.page.id||'');setView(3);};
  const choose=(t:Target)=>{setTarget(t);setCover(false);setView(t==='proof'?4:0);};
  const native=window.sapira?.saveBooksPublishingExport;
  const unavailable=l('Indisponibil','Non disponibile','Unavailable');
  const failed=l('Randare eșuată','Rendering non riuscito','Rendering failed');
  const labels={custom:l('Tipografie personalizată','Tipografia personalizzata','Custom print'),kdp:'KDP Paperback',digital:l('PDF digital','PDF digitale','Digital PDF'),proof:'Chapter Proof'};
  const tabs=[l('Rezumat','Riepilogo','Overview'),l('Verificare','Verifica','Preflight'),l('Profiluri','Profili','Profiles'),l('Previzualizare','Anteprima','Preview'),'Chapter Proof',l('Exporturi','Esportazioni','Exports')];
  const icons=[LayoutDashboard,ClipboardCheck,SlidersHorizontal,BookOpen,Layers,History];
  const pages=l('Pagini','Pagine','Pages'),format=l('Format carte','Formato libro','Book format'),coverName=l('Copertă','Copertina','Cover');
  const issues:Record<string,string>={
    structure:l('Verifică ordinea și identificatorii paginilor','Verifica ordine e identificatori','Review page order and IDs'),
    scope:l('Refă selecția de capitole','Seleziona di nuovo i capitoli','Reselect chapters'),
    count:'KDP · '+plan.all.length+' p. / 24–780 p.',
    format:'KDP · A4 · '+l('fără bleed','senza abbondanza','no bleed'),
    geometry:l('Verifică formatul și marginile','Controlla formato e margini','Review trim and margins'),
    unsupported:l('Pagină sau rețetă incompatibilă','Pagina o ricetta incompatibile','Unsupported page or recipe'),profile:unavailable
  };
  const findingText = (f: ColoringPreflightFinding): string => {
    switch (f.code) {
      case 'NO_PAGES':
        return tr(language, {
          ro: 'Nu există pagini fizice compuse. Deschide tab-ul Pagini pentru a genera sau adăuga pagini.',
          it: 'Nessuna pagina fisica composta. Apri Pagine per generare o aggiungere pagine.',
          en: 'No physical pages composed yet. Open Pages to generate or add pages.',
        });
      case 'EMPTY_ILLUSTRATION_PAGE':
        return tr(language, {
          ro: `Paginile ${f.pageNumbers?.join(', ')} nu au o ilustrație atribuită.`,
          it: `Le pagine ${f.pageNumbers?.join(', ')} non hanno un’illustrazione assegnata.`,
          en: `Page(s) ${f.pageNumbers?.join(', ')} have no assigned illustration.`,
        });
      case 'LOW_EFFECTIVE_PPI': return l('Detaliu redus','Dettaglio ridotto','Low resolution')+' · '+f.minPpi+' PPI · p. '+f.pageNumbers?.join(', ');
      case 'ODD_PAGE_COUNT':
      case 'BELOW_KDP_MIN_PAGES': return String(f.count);
      case 'ORPHAN_GENERATED_BLANK':
        return tr(language, {
          ro: `Paginile ${f.pageNumbers?.join(', ')} sunt pagini albe de protecție orfane (fără ilustrație pe recto-ul imediat precedent).`,
          it: `Le pagine ${f.pageNumbers?.join(', ')} sono pagine di protezione orfane.`,
          en: `Page(s) ${f.pageNumbers?.join(', ')} are orphan generated protection blanks (no immediately preceding recto illustration).`,
        });
      case 'DUPLICATE_ASSET_USAGE':
        return tr(language, {
          ro: `Aceeași ilustrație este plasată pe mai multe pagini (${f.pageNumbers?.join(', ')}).`,
          it: `La stessa illustrazione appare su più pagine (${f.pageNumbers?.join(', ')}).`,
          en: `Same illustration asset is placed on multiple pages (${f.pageNumbers?.join(', ')}).`,
        });
      case 'SPECIAL_PAGE_TEXT_OVERFLOW':
        return tr(language, {
          ro: `Textul de pe paginile speciale ${f.pageNumbers?.join(', ')} depășește înălțimea zonei utile.`,
          it: `Il testo sulle pagine speciali ${f.pageNumbers?.join(', ')} supera l’area utile.`,
          en: `Text on special page(s) ${f.pageNumbers?.join(', ')} overflows the useful area height.`,
        });
      case 'MANUAL_BLANK_ON_RECTO':
        return tr(language, {
          ro: `Paginile albe manuale ${f.pageNumbers?.join(', ')} se află pe Recto (informativ, dacă este intenționat).`,
          it: `Le pagine bianche manuali ${f.pageNumbers?.join(', ')} sono su Recto (informativo).`,
          en: `Manual blank page(s) ${f.pageNumbers?.join(', ')} sit on Recto (info if intentional).`,
        });
      case 'ILLUSTRATION_OUTSIDE_SAFE_AREA': return l('Verifică decuparea','Controlla il ritaglio','Review clipping')+' · p. '+f.pageNumbers?.join(', ');
      case 'DANGLING_CHAPTER_REF':
        return tr(language, {
          ro: `Referințe invalide la capitol pe paginile ${f.pageNumbers?.join(', ')}.`,
          it: `Riferimenti capitolo non validi su p.${f.pageNumbers?.join(', ')}.`,
          en: `Dangling chapter reference on page(s) ${f.pageNumbers?.join(', ')}.`,
        });
      case 'NON_CONTIGUOUS_CHAPTER':
        return tr(language, {
          ro: `Capitolul „${f.chapterName || ''}” are pagini necontigue în ordinea fizică.`,
          it: `Il capitolo “${f.chapterName || ''}” ha pagine non contigue.`,
          en: `Chapter “${f.chapterName || ''}” has non-contiguous physical pages.`,
        });
      case 'CROSS_CHAPTER_PROTECTION_PAIR':
        return tr(language, {
          ro: `Paginile de protecție verso ${f.pageNumbers?.join(', ')} aparțin altui capitol decât ilustrația asociată.`,
          it: `Pagine di protezione ${f.pageNumbers?.join(', ')} appartengono a un capitolo diverso.`,
          en: `Protection verso page(s) ${f.pageNumbers?.join(', ')} belong to a different chapter than their associated illustration.`,
        });
      case 'CHAPTER_RECTO_POLICY_UNMET':
        return tr(language, {
          ro: `Capitolul „${f.chapterName || ''}” are politica Începe pe Recto, dar începe pe p.${f.pageNumbers?.[0]} (Verso).`,
          it: `Il capitolo “${f.chapterName || ''}” preferisce Recto ma inizia a p.${f.pageNumbers?.[0]}.`,
          en: `Chapter “${f.chapterName || ''}” prefers Recto start but starts on p.${f.pageNumbers?.[0]} (Verso).`,
        });
      case 'EMPTY_PLANNED_CHAPTER':
        return tr(language, {
          ro: `Capitol planificat gol (0 pagini fizice): „${f.chapterName || ''}” (informativ, nu blochează tiparul).`,
          it: `Capitolo pianificato vuoto: “${f.chapterName || ''}” (informativo).`,
          en: `Empty planned chapter (0 physical pages): “${f.chapterName || ''}” (info only, does not block print).`,
        });
      case 'MISSING_CHAPTER_OPENING':
        return tr(language, {
          ro: `Pagina de deschidere configurată pentru capitolul „${f.chapterName || ''}” nu mai există.`,
          it: `La pagina di apertura per “${f.chapterName || ''}” non esiste più.`,
          en: `Configured opening page for chapter “${f.chapterName || ''}” is missing.`,
        });
      case 'COLOR_SPACE_NOTE':
        return tr(language, {
          ro: 'Export standard PDF 1.7 RGB / Grayscale cu MediaBox, BleedBox și TrimBox exacte (fără certificare PDF/X sau CMYK).',
          it: 'Export standard PDF 1.7 RGB / Scala di grigi con MediaBox, BleedBox e TrimBox esatti (nessuna certificazione PDF/X o CMYK).',
          en: 'Standard PDF 1.7 RGB / Grayscale with exact MediaBox, BleedBox, and TrimBox (no PDF/X or CMYK claim).',
        });
      case 'EXTERNAL_PRINTER_NOT_RUN':
        return tr(language, {
          ro: 'Validarea externă la tipografie / Amazon KDP nu este rulată automat (aplicație 100% locală).',
          it: 'La validazione esterna tipografia / Amazon KDP non è eseguita automaticamente.',
          en: 'External printer / Amazon KDP validation is not run automatically (100% local app).',
        });
    }
  };

  const findings=[...pf.blockers,...pf.warnings,...pf.infos,...pf.notRun];
  const blocked=plan.issues.length+pf.blockers.length;
  const ready=saved&&hash&&native&&!blocked;
  const status=!saved?saveStateLabel:blocked?l('Blocat','Bloccato','Blocked'):!native?unavailable:!hash?'…':pf.warnings.length?l('Necesită atenție','Da verificare','Needs review'):l('Verificări interne trecute','Controlli interni superati','Internal checks passed');
  const confirm=pf.warnings.length>0 || target==='proof';
  const saveJobs=(next:Job[])=>{
    setJobs(next);
    try{localStorage.setItem(key,JSON.stringify(next));}
    catch{setError(l('Istoricul nu s-a salvat','Cronologia non salvata','History could not be saved'));}
  };
  async function checkFile(j:Job,action:'open'|'check'|'reveal'){
    if(!j.receiptId)return;
    const value=await window.sapira?.publishingArtifact?.(j.receiptId,action).catch(()=>'unavailable');
    setAccess(prev=>({...prev,[j.id]:value||'unavailable'}));
  }
  useEffect(()=>{
    if(view!==5)return;
    let stop=false;
    void (async()=>{for(const j of jobs){if(stop)return;if(j.receiptId)await checkFile(j,'check');}})();
    return ()=>{stop=true;};
  },[view,jobs]);
  async function run(){
    if(!ready||!native||controller.current||confirm&&ack!==hash)return;
    const ctrl=controller.current=new AbortController();
    const stem=sanitizeColoringFileName((target==='proof'?chapters.filter(c=>ids.includes(c.id)).map(c=>c.name).join('-'):project.title)||'Sapira').slice(0,65);
    const job:Job={id:crypto.randomUUID(),projectId:project.id,revision:project.revision,fingerprint:hash,started:Date.now(),target,status:'running',name:stem+'-'+target+'-r'+project.revision+'.pdf',mapping:plan.mapping,diagnostics:pf,acknowledged:ack===hash};
    const record=()=>saveJobs([{...job},...readJobs(key).filter(x=>x.id!==job.id)].slice(0,40));
    setError('');record();
    try{
      const {bytes,postflight}=await makePublicationPdf(plan,locale,ctrl.signal,n=>setProgress((n>2*rows.length?'Postflight':n<rows.length?l('Pregătire','Preparazione','Preparing'):l('Randare','Rendering','Rendering'))+' '+(n>2*rows.length?n-2*rows.length:n<rows.length?n+1:n-rows.length)+' / '+rows.length));
      ctrl.signal.throwIfAborted();
      setProgress('PDF…');
      const result=await native({data:bytes,name:job.name,format:'pdf'}).catch(()=>{
        // Electron errors can include the user's absolute destination and staging paths.
        throw Error(l('Salvarea PDF a eșuat. Verifică destinația și spațiul disponibil.',
          'Salvataggio PDF non riuscito. Controlla la destinazione e lo spazio disponibile.',
          'PDF save failed. Check the destination and available space.'));
      });
      if(result.canceled)job.status='cancelled';
      else {
        if(result.size!==bytes.length||result.sha256!==postflight.sha256)throw Error('SHA-256');
        job.status='completed';job.postflight=postflight;job.receiptId=result.receiptId;
        job.name=result.filePath.split(/[\\/]/).pop()||job.name;
      }
    }catch(e){
      job.status=ctrl.signal.aborted?'cancelled':'failed';
      if(job.status==='failed'){job.error=String(e);setError(job.error);}
    }finally{
      job.ended=Date.now();record();setProgress('');controller.current=null;setView(5);
    }
  }
  const descriptions={
    custom:l('Interior pentru tipar · RGB · bleed din carte','Interno stampa · RGB · abbondanza del libro','Print interior · RGB · book bleed'),
    kdp:l('Cerneală neagră · hârtie albă','Inchiostro nero · carta bianca','Black ink · white paper')+' · A4 · 24–780 p. · 0 mm',
    digital:l('Pagini la formatul finit, fără bleed','Pagine rifilate senza abbondanza','Trim only, no bleed'),
    proof:l('Extras de lucru. Se păstrează marginile și numerotarea din carte.','Estratto di lavoro con margini e numerazione originali.','Working excerpt with original margins and folios.')
  };
  const names:Record<string,string>={illustration:l('Ilustrație','Illustrazione','Illustration'),blank:l('Pagină albă','Pagina bianca','Blank'),title:l('Titlu','Titolo','Title'),copyright:'Copyright',dedication:l('Dedicație','Dedica','Dedication'),instructions:l('Instrucțiuni','Istruzioni','Instructions'),'color-test':l('Test culori','Prova colori','Color test')};
  const trim=design.trimWidthUm/1000+' × '+design.trimHeightUm/1000+' mm';
  const hasCover=!!project.coverDataUrl||!!project.coverDesign?.layers.some(x=>x.visible&&(project.coverDesign?.mode==='wrap'||x.panel==='front'));
  const spine=project.coverDesign?.spine;
  const staleCover=project.coverDesign?.mode==='wrap'&&(spine?.needsReview||!spine?.source.includes(' '+plan.all.length+'p physical plan'));
  const ranges:number[][]=[];
  for(const {physicalIndex:n} of rows){
    const last=ranges[ranges.length-1];
    if(last && n===last[1]+1) last[1]=n;
    else ranges.push([n,n]);
  }
  const scope=ranges.map(([a,b])=>a===b?a:a+'–'+b).join(', ');
  const summary=<div className="cp-stats">{[
    [rows.length,pages],[pf.illustrationPageCount,l('Ilustrate','Illustrate','Illustrated')],
    [pf.blankRectoCount,l('Albe recto','Bianche recto','Blank recto')],[pf.blankVersoCount,l('Albe verso','Bianche verso','Blank verso')],
    [pf.otherPageCount,l('Speciale și alte pagini','Speciali e altre','Special and other')]
  ].map(([n,label])=><div key={label}><b>{n}</b>{label}</div>)}</div>;
  const exportButton=view===3&&cover?<button onClick={onGoToCover}>{coverName}</button>:<button className="sp-btn is-primary" disabled={!!progress||!ready||(confirm&&ack!==hash&&(view===1||view===4))} onClick={()=>confirm&&ack!==hash?setView(target==='proof'?4:1):void run()}><Download size={15}/>{ready&&confirm&&ack!==hash&&view!==1&&view!==4?tabs[1]:l('Exportă','Esporta','Export')} · {target==='proof'?'Proof':'PDF'}</button>;
  const confirmation=confirm&&!blocked&&<label className="cp-line"><input type="checkbox" checked={!!hash&&ack===hash} onChange={e=>setAck(e.target.checked?hash:'')}/>{l('Confirm selecția și avertismentele','Confermo selezione e avvisi','I confirm the selection and warnings')} · {labels[target]} · {rows.length} p.</label>;
  const categories=[pages,l('Ilustrații','Illustrazioni','Artwork'),l('Capitole','Capitoli','Chapters'),l('Profil','Profilo','Profile')];
  const group=(f:ColoringPreflightFinding)=>categories[/PPI|ASSET|ILLUSTRATION/.test(f.code)?1:/CHAPTER/.test(f.code)?2:/COLOR_SPACE|EXTERNAL/.test(f.code)?3:0];
  const levels:Record<string,string>={blocker:l('Blocaje','Blocchi','Blockers'),warning:l('Avertismente','Avvisi','Warnings'),info:'Info','not-run':l('Neverificat','Non eseguito','Not run')};
  const all=l('Toate','Tutti','All');
  const selector=(label:string,value:string,set:(x:string)=>void,items:Record<string,string>)=><SapiraSelect className="is-auto" ariaLabel={label} value={value} onChange={set} options={[{value:'',label:`${label} · ${all}`},...Object.entries(items).map(([v,s])=>({value:v,label:s}))]}/>;
  const filtered=findings.filter(f=>view===4?['warning','blocker'].includes(f.severity):(!severity||severity===f.severity)&&(!category||category===group(f)));
  const checks=<>
    {!filtered.length&&!plan.issues.length&&view===1&&<p>{l('Nu există rezultate pentru filtrele alese.','Nessun risultato per questi filtri.','No results for these filters.')}</p>}
    {plan.issues.map(i=><button key={i} className="cp-line blocker" onClick={['geometry','format'].includes(i)?onGoToFormat:onGoToPages}><AlertTriangle size={16}/>{issues[i]}<ChevronRight size={16}/></button>)}
    {filtered.map(f=><details key={f.id} open={f.severity==='blocker'||f.severity==='warning'} className={f.severity}>
      <summary>{group(f)} · {levels[f.severity]} {f.pageNumbers?.length?' ('+f.pageNumbers.length+')':''}</summary>
      <p>{findingText(f)}</p>
      {f.pageIds?.map(id=>{const i=rows.findIndex(r=>r.page.id===id);return i>=0&&<button key={id} onClick={()=>preview(i)}>p. {rows[i].physicalIndex}</button>;})}
    </details>)}
    {confirmation}
  </>;
  const statuses={completed:l('Finalizat','Completato','Completed'),failed:l('Eșuat','Fallito','Failed'),cancelled:l('Anulat','Annullato','Cancelled'),running:progress||l('Întrerupt','Interrotto','Interrupted')};
  const visibleJobs=jobs.filter(j=>(!filter||filter===j.target)&&(!state||state===j.status)&&(!date||new Date(j.started).toLocaleDateString('sv-SE')===date));
  const sheet=(i:number,small=false)=><Sheet key={JSON.stringify([hash,i,small])} plan={plan} locale={locale} index={i} small={small} error={failed} guides={guides&&!small}/>;

  return <section ref={studio} className="desk-coloring-studio cp">
    <header className="desk-coloring-head">
      <div className="desk-coloring-head-title"><h1>{project.title}</h1><small>{trim} · {plan.all.length} p. · r{project.revision} · {saveStateLabel}</small></div>
      <div className="cp-actions"><button onClick={()=>setView(2)}>{labels[target]} ▾</button>
        {progress?<><span role="status">{progress}</span><button disabled={progress==='PDF…'} onClick={()=>controller.current?.abort()}>{l('Anulează','Annulla','Cancel')}</button></>:exportButton}
      </div>
    </header>
    <nav aria-label="Export PDF">{tabs.map((tab,i)=>{const Icon=icons[i];return <button key={i} aria-current={view===i?'page':undefined} onClick={()=>{if(i===4)choose('proof');else setView(i);}}><Icon size={16}/>{tab}</button>;})}</nav>
    {!native&&<small className="cp-note">{l('Salvarea PDF necesită dialogul nativ Sapira Desk.','Il salvataggio PDF richiede la finestra nativa Sapira Desk.','Saving PDFs requires the Sapira Desk native dialog.')}</small>}
    {error&&<div role="alert">{error}</div>}
    <div className="cp-body" key={view}>
      {view!==3&&view!==5&&<div className="cp-actions"><h2>{tabs[view]}</h2><button className={blocked?'blocker':pf.warnings.length?'warning':saved&&native&&hash?'success':''} onClick={()=>{setCategory('');setSeverity('');setView(1);}}>{status}{blocked>0&&' · '+levels.blocker+' '+blocked}{pf.warnings.length>0&&' · '+levels.warning+' '+pf.warnings.length}</button></div>}
      {view===0&&<>
        {target==='proof'&&<button onClick={()=>setView(4)}>Chapter Proof · {scope||tabs[4]}</button>}
        {summary}
        <div className="cp-grid">
          <article><h3>{l('Plan fizic','Piano fisico','Physical plan')}</h3>
            <div className="cp-book"><button aria-label={tabs[3]} onClick={()=>{if(hasCover){setCover(true);setView(3);}else preview(0);}} disabled={!hasCover&&!row}>{hasCover?sheet(-1,true):row?sheet(0,true):<BookOpen/>}</button>
              <div><h2>{project.title}</h2><p>{project.author}</p>
                <p>{trim} · {l('Bleed exterior','Abbondanza esterna','Outer bleed')} {design.bleed.outerUm/1000} mm</p>
                <p>{plan.placements} {l('plasări','posizionamenti','placements')} · {l('Surse','Sorgenti','Sources')} · {plan.unique}</p>
                <p>{categories[2]} · {chapters.filter(c=>rows.some(r=>r.page.chapterId===c.id)).length} / {chapters.length} · {l('Neatribuite','Non assegnate','Unassigned')} {rows.filter(r=>!r.page.chapterId).length}</p>
              </div>
            </div>
            <div className="cp-actions"><button onClick={onGoToPages}>{pages}</button><button onClick={onGoToFormat}>{format}</button><button onClick={onGoToCover}>{coverName} · {plan.all.length} p.</button></div>
          </article>
          <article><h3>{tabs[1]}</h3>
            {categories.map(c=>{const list=findings.filter(f=>group(f)===c);const issues=list.filter(f=>['warning','blocker'].includes(f.severity)).length+(c===categories[3]?plan.issues.length:0);
              return <button key={c} className="cp-line" onClick={()=>{setCategory(c);setSeverity('');setView(1);}}>{issues?<AlertTriangle className="warning" size={16}/>:<CheckCircle2 size={16}/>} {c}<span>{issues|| (c===categories[3]?levels['not-run']:'✓')}</span><ChevronRight size={14}/></button>;})}
            <p>{l('Validarea externă nu a fost rulată.','Verifica esterna non eseguita.','External validation has not run.')}</p>
          </article>
        </div>
      </>}
      {(view===2||view===0)&&<div className="cp-cards">
        {(Object.keys(labels) as Target[]).map((t,i)=>{const Icon=[Printer,BookOpen,FileText,Layers][i];return <button key={t} aria-pressed={target===t} onClick={()=>choose(t)}><Icon/><strong>{labels[t]}</strong><span>{descriptions[t]}</span></button>;})}
        <button onClick={onExportBackup}><Archive/><strong>Sapira Books · .spb</strong><span>{l('Proiect editabil','Progetto modificabile','Editable project')}</span></button>
      </div>}
      {view===2&&<article><h3>{format} · {trim}</h3><p>{l('Coperta se editează separat. Exportul pachetului este indisponibil.','La copertina si modifica separatamente. Pacchetto non disponibile.','Edit the cover separately. Package export is unavailable.')}</p><button onClick={onGoToFormat}>{format}</button> <button onClick={onGoToCover}>{coverName}</button></article>}
      {view===1&&<>{summary}<article>
        <div className="cp-actions">{selector(l('Nivel','Livello','Level'),severity,setSeverity,levels)}{selector(l('Categorie','Categoria','Category'),category,setCategory,Object.fromEntries(categories.map(c=>[c,c])))}
          <button onClick={onGoToPages}>{pages}</button><button onClick={onGoToFormat}>{format}</button></div>{checks}
      </article></>}
      {view===4&&<div className="cp-grid"><article><h3>{categories[2]}</h3>
        {!chapters.length&&<button onClick={onGoToPages}>{pages}</button>}
        {chapters.map(c=>{const list=plan.all.filter(r=>r.page.chapterId===c.id);return <label className="cp-line" key={c.id}><input type="checkbox" checked={ids.includes(c.id)} disabled={!list.length} onChange={e=>setIds(e.target.checked?[...ids,c.id]:ids.filter(id=>id!==c.id))}/>{c.name}<span>{list.length? 'p. '+list[0].physicalIndex+'–'+list[list.length-1].physicalIndex:l('Fără pagini','Senza pagine','No pages')}</span></label>;})}
      </article><article><h3>Chapter Proof · {rows.length} p.</h3><p>{descriptions.proof}</p>
        <p>{pages} · {scope||'—'}</p>
        {plan.mapping.some(m=>m.outputIndex%2!==m.physicalIndex%2)&&<p className="warning">{l('Paritatea în extras diferă de carte.','La parità cambia nell’estratto.','Excerpt parity differs from the book.')}</p>}
        {rows.length?<><button onClick={()=>preview(0)}>{tabs[3]}</button>{checks}</>:l('Selectează capitolele','Seleziona capitoli','Select chapters')}
      </article></div>}
      {view===3&&<div className="cp-preview" tabIndex={0} onKeyDown={e=>{if((e.target as HTMLElement).matches('input,select')||cover)return;if(e.key==='ArrowRight'&&index+1<rows.length)preview(index+1);if(e.key==='ArrowLeft'&&index>0)preview(index-1);}}>
        <div className="cp-actions">
          <button aria-label={pages} aria-pressed={left} onClick={()=>setLeft(!left)}><PanelLeft size={16}/></button>
          <button disabled={cover||!index} onClick={()=>preview(index-1)} aria-label={l('Înapoi','Indietro','Previous')}>←</button>
          {chapters.length>0&&<SapiraSelect className="is-auto" disabled={cover} ariaLabel={categories[2]} value={row?.page.chapterId||''} onChange={id=>{
            if(id)preview(rows.findIndex(r=>r.page.chapterId===id));
          }} options={[{value:'',label:categories[2]},...chapters.map(c=>({value:c.id,label:c.name,disabled:!rows.some(r=>r.page.chapterId===c.id)}))]}/>}
          {row&&<SapiraSelect className="is-auto" ariaLabel={pages} value={String(index)} onChange={v=>preview(+v)} options={rows.map((r,i)=>({value:String(i),label:`p. ${r.physicalIndex} · ${r.metrics.parity}`}))}/>}
          <button disabled={cover||index>=rows.length-1} onClick={()=>preview(index+1)} aria-label={l('Înainte','Avanti','Next')}>→</button>
          <button aria-pressed={spread} disabled={cover} onClick={()=>setSpread(!spread)}>2 p.</button>
          <button disabled={!hasCover} aria-pressed={cover} onClick={()=>setCover(!cover)}>{coverName}</button>
          <SapiraSelect className="is-auto" disabled={cover} ariaLabel="Zoom" value={zoom} onChange={setZoom} options={[{value:'fit',label:'Fit'},{value:'width',label:l('Lățime','Larghezza','Width')},...[75,100,150,200].map(n=>({value:String(n),label:`${n}%`}))]}/>
          <button disabled={cover} aria-pressed={guides} onClick={()=>setGuides(!guides)}>{l('Ghidaje','Guide','Guides')}</button>
          <button aria-label={l('Ecran complet','Schermo intero','Fullscreen')} onClick={()=>document.fullscreenElement?document.exitFullscreen():studio.current?.requestFullscreen()}><Maximize size={16}/></button>
          <button aria-label="Inspector" aria-pressed={right} onClick={()=>setRight(!right)}><PanelRight size={16}/></button>
        </div>
        <div className="cp-panels">
          {left&&<aside>{rows.map((r,i)=><button key={r.page.id} aria-pressed={!cover&&index===i} onClick={()=>preview(i)}>{sheet(i,true)}p. {r.physicalIndex}</button>)}</aside>}
          <main>{cover?sheet(-1):!row?unavailable:<div className="cp-spread" style={{width:zoom==='fit'?'min(96cqw, '+(94*row.media[2]/row.media[3]*(pair?2:1))+'cqh)':zoom==='width'?'98%':row.media[2]/1000*96/25.4*Number(zoom)/100*(pair?2:1)}}>
            {sheet(first)}{pair&&sheet(first+1)}</div>}</main>
          {right&&<article>{cover?<><h3>{coverName}</h3><p>{plan.all.length} p. · {spine?.source}</p>{staleCover&&<p className="warning">{l('Verifică cotorul','Verifica dorso','Review spine')}</p>}<button onClick={onGoToCover}>{coverName}</button></>:row&&<>
            <h3>p. {row.physicalIndex} · {row.metrics.parity}</h3>
            <p>{names[row.page.kind]} · {chapters.find(c=>c.id===row.page.chapterId)?.name||'—'}</p>
            <p>Folio · {row.folio??'—'}<br/>Trim · {trim}<br/>Media · {row.media[2]/1000} × {row.media[3]/1000} mm</p>
            {row.assetId&&<p>{row.metrics.effectivePpiX} × {row.metrics.effectivePpiY} PPI<br/>DPI · {row.dpi||'—'}</p>}
            {guides&&<p>— Trim · ⋯ {l('Zonă utilă','Area utile','Safe area')}</p>}
            {findings.filter(f=>f.pageIds?.includes(row.page.id)).map(f=><p key={f.id}>{findingText(f)}</p>)}
            <button onClick={()=>onOpenPage(row.page.id)}>{pages} · {row.physicalIndex}</button>
            {row.page.materialId&&<button onClick={()=>onOpenWorkshop(row.page.materialId!)}>{l('Atelier imagine','Laboratorio immagini','Image Workshop')}</button>}
          </>}</article>}
        </div>
      </div>}
      {view===5&&<article><div className="cp-actions"><h2>{tabs[5]}</h2>{selector(categories[3],filter,setFilter,labels)}{selector(l('Stare','Stato','Status'),state,setState,statuses)}<input type="date" aria-label={l('Data','Data','Date')} value={date} onChange={e=>setDate(e.target.value)}/></div>
        {!visibleJobs.length&&<p>{l('Niciun export PDF de afișat.','Nessuna esportazione PDF.','No PDF exports to show.')}</p>}
        {visibleJobs.map(j=><details key={j.id}><summary><span className="cp-job"><strong>{j.name}</strong><span>{new Date(j.started).toLocaleString(language)}</span><span>{labels[j.target]} · r{j.revision}</span><span>{j.mapping.length} p. · {j.postflight?formatBytes(j.postflight.byteLength,language):'—'}</span><span>{statuses[j.status]}</span></span></summary>
          {j.error&&<p>{j.error}</p>}
          {hash&&hash!==j.fingerprint&&<p>{l('Altă revizie sau selecție','Altra revisione o selezione','Different revision or selection')}</p>}
          <p>SHA-256 · {j.postflight?.sha256||'—'}</p>
          <div className="cp-actions">
            {access[j.id]==='ok'?<><button onClick={()=>void checkFile(j,'open')}>{l('Deschide','Apri','Open')}</button><button onClick={()=>void checkFile(j,'reveal')}><FolderOpen size={15}/> Finder</button></>:j.postflight&&<span>{access[j.id]==='changed'?l('Modificat','Modificato','Changed'):access[j.id]==='missing'?l('Lipsă','Mancante','Missing'):unavailable}</span>}
            <button disabled={!native} onClick={()=>void native?.({format:'json',name:j.name+'.json',data:new TextEncoder().encode(JSON.stringify({...j,receiptId:undefined,error:undefined,version:1,profile:profiles[j.target],external:'NOT_RUN',units:'µm',mime:'application/pdf'},null,2))}).catch(e=>setError(String(e)))}>JSON</button>
            <button onClick={()=>choose(j.target)}>{tabs[2]}</button>
            <button disabled={!!progress} onClick={()=>saveJobs(jobs.filter(x=>x.id!==j.id))}><Trash2 size={14}/>{l('Elimină din istoric','Rimuovi dalla cronologia','Remove from history')}</button>
          </div></details>)}
      </article>}
    </div>
  </section>;
}
