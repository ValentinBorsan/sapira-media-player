import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {tr,type SapiraLanguage} from '../../utils/i18n';
import {buildTonalSheet,DEFAULT_PHOTO_PRINT_SETTINGS,type PhotoAssetSnapshot,type PhotoPrintPlan,type PhotoPrintSettings} from './photoPrintModel';
import {execute,library,neutral,output,preflight,snapshot,type Intent,type Profile,type Recipe,type Recipes,type Rendered,type Source,type Stored,type View} from './fineArtModel';
import {dispatchPreparedPdfToNativePrint} from './printNativeHelper';

type State={settings:PhotoPrintSettings;recipes:Recipes;assigned:Record<string,string>;preset:string;proof:string;intent:Intent;bpc:boolean};
type Preset={frame?:Pick<PhotoPrintSettings,"frameMode"|"presetId"|"customWidthMm"|"customHeightMm"|"fitMode"|"marginMm">;id:string;name:string;margin?:number;recipe?:Recipe;proof?:string;device?:string;intent?:Intent;bpc?:boolean};
const presets:Preset[]=[
  {id:'matte',name:'Fine Art Matte',margin:15,recipe:neutral},
  {id:'gloss',name:'Photo Glossy',margin:10,recipe:neutral},
  {id:'mono',name:'Monochrome',recipe:{...neutral,mono:true}},
  {id:'gallery',name:'Gallery Print',margin:20,recipe:neutral},
  {id:'portfolio',name:'Portfolio Print'},
];
const storage='sapira.print.art.presets.v1';
export function usePhotoSession(){
  const [state,set]=useState<State>({settings:{...DEFAULT_PHOTO_PRINT_SETTINGS,frameMode:'margins'},recipes:{},assigned:{},preset:'',proof:'',intent:1,bpc:false});
  const [past,back]=useState<State[]>([]),[future,forward]=useState<State[]>([]);
  function commit(change:Partial<State>){
    back(p=>[...p.slice(-29),state]);forward([]);set(s=>({...s,preset:'',...change}));
  }
  function undo(){if(past.length){set(past[past.length-1]);back(past.slice(0,-1));forward([state,...future])}}
  function redo(){if(future.length){set(future[0]);forward(future.slice(1));back([...past,state])}}
  const setSettings=useCallback((action:PhotoPrintSettings|((p:PhotoPrintSettings)=>PhotoPrintSettings))=>{
    set(s=>({...s,settings:typeof action==='function'?action(s.settings):action,preset:''}));
  },[]);
  return {state,commit,undo,redo,setSettings,canUndo:!!past.length,canRedo:!!future.length};
}
export type Session=ReturnType<typeof usePhotoSession>;
const empty:Stored[]=[];
export function useFineArt(plan:PhotoPrintPlan,index:number,assets:PhotoAssetSnapshot[],bytes:Map<string,Uint8Array>,
  session:Session,language:SapiraLanguage,active:boolean){
  const t=(ro:string,it:string,en:string)=>tr(language,{ro,it,en});
  const {state,commit}=session;
  const {recipes,assigned,proof,intent,bpc}=state;
  const f=plan.placements[index],id=f?.assetId??'';
  const asset=assets.find(a=>a.id===id);
  const recipe=recipes[id]??neutral;
  const [sources,record]=useState<Record<string,Source>>({});
  const [threshold,choosePpi]=useState(240);
  const [profiles,list]=useState<Stored[]>(empty);
  const [view,show]=useState<View>('adjusted');
  const [render,display]=useState<{key:object;url?:string;result?:Rendered;error?:string}>();
  const [custom,store]=useState<Preset[]>([]);
  const cache=useRef(new Map<string,Rendered>());
  const [error,warn]=useState('');
  const [pending,wait]=useState(false);
  const [gamut,mark]=useState(false);
  const [compare,toggle]=useState(false);
  const [reference,refImage]=useState<{key:object;url:string}>();
  const dialog=useRef<HTMLDialogElement>(null);
  const original=t('Original','Originale','Original'),adjusted=t('Ajustat','Regolata','Adjusted');
  const proofLabel=t('Probă de culoare','Prova colore','Soft proof');
  const printer=t('Gestionată de imprimantă','Gestione stampante','Printer managed');
  const driver=t('Alege hârtia și calitatea în dialog. Conversia driverului nu poate fi dezactivată verificabil.',
    'Scegli carta e qualità nel sistema. Non si può verificare la disattivazione della conversione del driver.',
    'Choose media and quality in the system dialog. Driver conversion cannot be verified off.');
  const advisory=t('Probă orientativă · monitor neconfirmat. Driverul poate produce alte culori.',
    'Prova indicativa · monitor non verificato. Il driver può produrre altri colori.',
    'Approximate proof · unverified monitor. Driver colours may differ.');
  const missing=t('Profil lipsă sau incompatibil','Profilo mancante o incompatibile','Missing or incompatible profile');
  const bad=t('Verifică profilul și sursa RGB pe 8 biți.','Verifica profilo e sorgente RGB a 8 bit.','Check profile and 8-bit RGB source.');
  const src=sources[id];
  const pp=profiles.find(p=>p.id===proof&&p.proof);
  const assignment=profiles.find(p=>p.id===assigned[id]&&p.source);
  const checks=preflight(plan,sources,assigned,profiles,'printer',proof,threshold);
  const snapshotKey=useMemo(()=>snapshot(plan,recipes,assigned,proof,intent,bpc),[plan,recipes,assigned,proof,intent,bpc,profiles]);
  const token=useMemo(()=>crypto.randomUUID(),[snapshotKey,threshold]);
  const alive=useRef<AbortController|null>(null);
  useEffect(()=>{
    const controller=new AbortController();alive.current=controller;
    return ()=>controller.abort();
  },[snapshotKey,active]);
  function problem(e:unknown){warn(e instanceof Error&&/^[A-Z_]+$/.test(e.message)?e.message:'INVALID_DATA')}
  async function refresh(){
    const next=await library('list');
    list(old=>old.length===next.length&&old.every((p,i)=>p.id===next[i].id&&p.label===next[i].label&&p.conditions===next[i].conditions)?old:next);
  }
  useEffect(()=>{
    void refresh().catch(problem);
    const sync=()=>{void refresh().catch(problem)};
    window.addEventListener('focus',sync);
    try{
      const data=JSON.parse(localStorage.getItem(storage)??'[]');
      if(Array.isArray(data))store(data.filter(p=>p&&typeof p.name==='string'&&typeof p.id==='string'&&p.schema===1));
    }catch{warn('STORAGE')}
    return ()=>window.removeEventListener('focus',sync);
  },[]);
  useEffect(()=>{
    if(!active)return;
    const c=new AbortController();
    void (async()=>{
      for(const a of assets){
        if(c.signal.aborted)break;
        if(sources[a.id])continue;
        let info:Source;
        try{
          const data=bytes.get(a.id);
          if(!data)throw Error('SOURCE_MISSING');
          info=(await execute<{info:Source}>({target:'inspect',bytes:data},c.signal)).info;
        }catch(e){
          info={format:a.mime,space:'?',depth:0,alpha:false,tags:[],provenance:'unknown',
            blocker:e instanceof Error?e.message:'INVALID_DATA'};
        }
        if(!c.signal.aborted)record(s=>({...s,[a.id]:info}));
      }
    })();
    return ()=>c.abort();
  },[assets,active,bytes]);

  const key=useMemo(()=>({snapshotKey,id,view,src,gamut}),[snapshotKey,id,view,src,gamut]);
  const current=render?.key===key?render:undefined;
  useEffect(()=>{
    if(!active||!src||src.blocker||!id||!bytes.has(id)||assigned[id]&&!assignment||view==='proof'&&!pp)return;
    const c=new AbortController();
    let url='';
    const cacheId=JSON.stringify([snapshotKey.engine,asset?.sha256,view,recipe,assignment?.id,
      pp?.id,intent,bpc,gamut,plan.revision,snapshotKey.monitor,1400]);
    const timer=setTimeout(()=>{
      const previous=cache.current.get(cacheId);
      const renderTask=previous?Promise.resolve(previous):execute<Rendered>({target:view,bytes:bytes.get(id)!,assignment,
        recipe:view==='original'?neutral:recipe,proof:view==='proof'?pp:undefined,intent,bpc,gamut},c.signal);
      void renderTask.then(result=>{
          if(c.signal.aborted)return;
          if(cache.current.size>=3)cache.current.delete(cache.current.keys().next().value!);
          cache.current.set(cacheId,result);
          url=URL.createObjectURL(result.blob);display({key,url,result});
        }).catch(e=>{if(!c.signal.aborted)display({key,error:e.message})});
    },120);
    return ()=>{clearTimeout(timer);c.abort();if(url)URL.revokeObjectURL(url)};
  },[key,active,bytes]);
  const comparing=compare&&view==='proof'&&!!pp;
  useEffect(()=>{
    if(!comparing||!active||!current?.result||!bytes.has(id))return;
    const c=new AbortController();
    let url='';
    void execute<Rendered>({target:'original',bytes:bytes.get(id)!,assignment,recipe:neutral,intent,bpc},c.signal)
      .then(result=>{
        if(c.signal.aborted)return;
        url=URL.createObjectURL(result.blob);refImage({key,url});
      }).catch(e=>{if(!c.signal.aborted)problem(e)});
    return ()=>{c.abort();if(url)URL.revokeObjectURL(url)};
  },[comparing,active,key,current,bytes]);
  const blocked=checks.blocks.length>0;
  async function prepare(assetId:string,rotation:number,override?:Recipe){
    if(blocked)throw Error('COLOR_BLOCKED');
    const data=bytes.get(assetId);
    if(!data)throw Error('SOURCE_MISSING');
    const signal=alive.current?.signal;
    const tag=assigned[assetId];
    const input=tag?await library('list').then(rows=>rows.find(p=>p.source&&p.id===tag)):undefined;
    if(tag&&!input)throw Error('ICC_MISSING');
    return output({bytes:data,assignment:input,recipe:override??recipes[assetId]??neutral},rotation,signal);
  }

  async function importProfile(file:File){
    wait(true);warn('');
    try{
      if(!/\.ic[cm]$/i.test(file.name)||file.size>4194304||file.size<132||profiles.length>=32)throw Error('ICC_LIMIT');
      const data=new Uint8Array(await file.arrayBuffer());
      const {profile}=await execute<{profile:Profile}>({target:'library',bytes:data});
      await library('add',{...profile,schema:1,bytes:data,imported:Date.now(),label:'',conditions:''});
      await refresh();
    }catch(e){problem(e)}finally{wait(false)}
  }
  function persist(items:Preset[]){
    try{localStorage.setItem(storage,JSON.stringify(items.map(p=>({...p,schema:1}))));store(items)}
    catch{warn('STORAGE')}
  }
  const personal=custom.find(p=>p.id===state.preset);
  const label=t('Nume','Nome','Name');
  const conditions=t('Imprimantă, hârtie, cerneală, calitate, driver · declarate manual',
    'Stampante, carta, inchiostro, qualità, driver · manuale','Printer, paper, ink, quality, driver · user declared');
  const remove=t('Șterge','Elimina','Delete');
  const customName=(initial='')=>window.prompt(label,initial)?.trim().slice(0,64);
  function savePreset(copy?:Preset){
    const name=customName(copy?.name);
    if(!name)return;
    const {marginMm,frameMode,printerDeviceId,presetId,customWidthMm,customHeightMm,fitMode}=state.settings;
    persist([...custom,{...(copy??{recipe,proof,intent,bpc,frame:{marginMm,frameMode,presetId,customWidthMm,customHeightMm,fitMode},margin:frameMode==='margins'?marginMm:undefined,device:printerDeviceId}),
      id:crypto.randomUUID(),name}]);
  }
  function apply(p:Preset){
    if(!id)return;
    if(p.device&&p.device!==state.settings.printerDeviceId||p.proof&&!profiles.some(v=>v.proof&&v.id===p.proof)){
      warn('PRESET_MISMATCH');return;
    }
    const change=p.frame?JSON.stringify(p.frame):p.margin===undefined?'':`Fit · ${p.margin} mm · X/Y 0`;
    if(!window.confirm([p.name,change,p.recipe?JSON.stringify(p.recipe):'',p.proof?'ICC · '+p.proof.slice(0,12):''].filter(Boolean).join('\n')))return;
    commit({preset:p.id,settings:p.frame?{...state.settings,...p.frame}:p.margin===undefined?state.settings:{...state.settings,marginMm:p.margin,frameMode:'margins',
      offsetXMm:0,offsetYMm:0,fitMode:'fit',panX:0,panY:0},
      recipes:p.recipe?{...recipes,[id]:p.recipe}:recipes,proof:p.proof??proof,intent:p.intent??intent,bpc:p.bpc??bpc});
    show('adjusted');warn('');
  }
  function edit(r:Recipe){commit({recipes:{...recipes,[id]:Object.freeze(r)}});if(view==='original')show('adjusted')}
  const description=t('Setări de ton','Regolazioni tonali','Tone settings');
  const proofSheet=t('Probă tonală','Prova tonale','Tone test');
  const variation=recipe.ev>.5?-.5:.5;
  async function sheet(native:boolean){
    if(!f||blocked||pending)return;
    const signal=alive.current?.signal;
    wait(true);warn('');
    try{
      const variants=[neutral,recipe,{...recipe,ev:recipe.ev+variation}];
      const data=await buildTonalSheet(plan,f.rotateDeg,(i,angle)=>prepare(id,angle,variants[i]),
        ['Original','Edit','Edit '+(variation>0?'+':'')+variation+' EV']);
      if(signal?.aborted)throw Error('STALE_PLAN');
      if(native){
        const outcome=await dispatchPreparedPdfToNativePrint({pdfBytes:data,sheetWidthMm:plan.sheetWidthMm,sheetHeightMm:plan.sheetHeightMm,
          language,copies:1,deviceName:plan.request.printerDeviceId||undefined,landscape:plan.orientation==='landscape',
          current:()=>!signal?.aborted,summary:[proofSheet,printer,driver,'Δ X/Y 0 mm'].join('\n')});
        warn(outcome.status);
      }else if(window.sapira?.saveBooksPublishingExport){
        const saved=await window.sapira.saveBooksPublishingExport({name:'Sapira-Tone-v1.pdf',format:'pdf',data});
        if(!saved.canceled)warn('✓ PDF');
      }else throw Error('EXPORT_UNAVAILABLE');
    }catch(e){problem(e)}finally{wait(false)}
  }
  const bins=current?.result?.bins;
  const result=current?.result;
  const sourceLabel=t('Profil sursă','Profilo sorgente','Source profile');
  const importLabel=t('Importă profil ICC…','Importa profilo ICC…','Import ICC profile…');
  const profilesTitle=t('Profiluri ICC','Profili ICC','ICC profiles');
  const recipeFields=[
    ['ev',t('Expunere','Esposizione','Exposure'),-2,2,.1],
    ['contrast',t('Contrast','Contrasto','Contrast'),-.5,.5,.01],
    ['shadows',t('Umbre','Ombre','Shadows'),-1,1,.05],
    ['highlights',t('Lumini','Luci','Highlights'),-1,1,.05],
    ['black',t('Negru','Nero','Black'),0,.2,.005],
    ['white',t('Alb','Bianco','White'),.6,1,.005],
  ] as const;
  const viewButtons=<div className="sp-print-seg fine-views">{(['original','adjusted','proof'] as const).map((v,i)=>
    <button key={v} disabled={v==='proof'&&!pp} title={v==='proof'&&!pp?missing:undefined} aria-pressed={view===v}
      className={view===v?'is-active':''} onClick={()=>show(v)}>{[original,adjusted,proofLabel][i]}</button>)}</div>;
  const sourceLine=src?.blocker?'?':src?.embedded?.name||assignment?.name||(src?.tags.length?src.tags.join(' · '):'sRGB¹');
  const msg=checks.blocks[0]==='INSPECTING'?t('Analiză…','Analisi…','Inspecting…'):
    checks.blocks[0]?checks.blocks[0]+' · '+bad:current?.error?current.error+' · '+bad:
    view==='proof'&&!pp?missing:!current?t('Randare…','Rendering…','Rendering…'):'';
  const notice=(code:string)=>({
    MEDIA_UNKNOWN:driver,
    RGB_UNTAGGED:t('Fără ICC · verifică interpretarea sRGB','Senza ICC · verifica sRGB','Untagged · review sRGB interpretation'),
    PPI_LOW:t('Sub '+threshold+' PPI · redu dimensiunea','Sotto '+threshold+' PPI · riduci il formato','Below '+threshold+' PPI · reduce print size'),
  } as Record<string,string>)[code]??code;
  const about=t('Simularea nu intră în PDF sau la imprimare.','La simulazione è esclusa da PDF e stampa.','Simulation excluded from PDF and print.');
  const summary=[printer,'sRGB · ICCBased · 8 bit',about,...checks.warnings.map(notice)].join('\n');
  const panel=<section className="sp-print-sec fine-art">
    <div className="fine-heading">
      <strong>Fine Art</strong><span className="sp-print-source-tag">{printer}</span>
    </div>
    <>
      {viewButtons}
      {view==='proof'&&pp&&<label><input type="checkbox" className="fine-compare" checked={compare} onChange={e=>toggle(e.target.checked)}/>{original} / {proofLabel}</label>}
      {view==='proof'&&pp&&<label><input className="fine-gamut" type="checkbox" checked={gamut} onChange={e=>mark(e.target.checked)}/>{t('În afara gamei · hașuri magenta','Fuori gamma · tratteggio magenta','Out of gamut · magenta hatching')}</label>}
      <small>{about}</small>
      {(state.preset==='matte'||state.preset==='gloss')&&<small>{state.preset==='matte'?'Matte':'Glossy'} · {driver}</small>}
      <label>{t('Preset','Preset','Preset')}
        <select value={state.preset} onChange={e=>{const p=[...presets,...custom].find(v=>v.id===e.target.value);if(p)apply(p)}}>
          <option value="">{t('Personalizat','Personalizzato','Custom')}</option>
          {[...presets,...custom].map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
      <div className="fine-row">
        <button onClick={()=>savePreset()}>{t('Salvează ca…','Salva come…','Save as…')}</button>
        {personal&&<>
          <button onClick={()=>{const name=customName(personal.name);if(name)persist(custom.map(p=>p===personal?{...p,name}:p))}}>{label}</button>
          <button onClick={()=>savePreset(personal)}>{t('Duplică','Duplica','Duplicate')}</button>
          <button onClick={()=>{if(confirm(remove+' '+personal.name+'?')){persist(custom.filter(p=>p!==personal));commit({preset:''})}}}>{remove}</button>
        </>}
      </div>
      <details open><summary>{t('Gestionare culoare','Gestione colore','Colour management')}</summary>
        <p>{sourceLabel} · {sourceLine}</p>
        {src&&asset&&<small>{src.format} · {asset.widthPx} × {asset.heightPx} · {src.depth||'?'} bit · {src.space} · α {src.blocker?'?':Number(src.alpha)} · EXIF {asset.exifOrientation||'?'}<br/>
        {src.embedded&&<>{src.embedded.kind} · v{src.embedded.version} · {src.embedded.id.slice(0,16)}<br/></>}
        {f&&<>{f.ppi.ppiX?.toFixed(1)} × {f.ppi.ppiY?.toFixed(1)} PPI</>}</small>}
        {src?.provenance==='sRGB fallback'&&<><p>¹ {t('Fără ICC · RGB interpretat ca sRGB','Senza ICC · RGB interpretato come sRGB','Untagged RGB treated as sRGB')}</p>
          {src.format!=='WebP'&&<label>{t('Atribuie profil','Assegna profilo','Assign profile')}
          <select value={assigned[id]??''} onChange={e=>{
            if(confirm(t('Schimbi interpretarea pixelilor originali?','Cambiare interpretazione dei pixel originali?','Change interpretation of original pixels?')))
              commit({assigned:{...assigned,[id]:e.target.value}});
          }}><option value="">sRGB</option>{profiles.filter(p=>p.source).map(p=><option key={p.id} value={p.id}>{p.label||p.name} · {p.id.slice(0,8)}</option>)}</select></label>}</>}
        <label>{t('Profil de probă','Profilo di prova','Proof profile')}
          <select className="fine-proof" value={proof} onChange={e=>{commit({proof:e.target.value});show('adjusted')}}>
            <option value="">—</option>{profiles.filter(p=>p.proof).map(p=><option key={p.id} value={p.id}>{p.label||p.name} · {p.id.slice(0,8)}</option>)}
          </select>
        </label>
        {!pp?<small>{missing} · {importLabel}</small>:<>
          <select aria-label="ICC intent" value={intent} onChange={e=>commit({intent:Number(e.target.value) as Intent})}><option value="1">{t('Colorimetric relativ','Colorimetrico relativo','Relative colorimetric')}</option><option value="0">{t('Perceptual','Percettivo','Perceptual')}</option></select>
          <label><input type="checkbox" checked={bpc} onChange={e=>commit({bpc:e.target.checked})}/>{t('Compensare punct negru','Compensazione punto nero','Black point compensation')}</label>
          <p>{advisory} · {pp.conditions||'ICC · ?'}</p>
        </>}
        <button className="fine-library" onClick={()=>dialog.current?.showModal()}>{profilesTitle} ({profiles.length})</button>
        <p>{t('Profil de ieșire','Profilo di uscita','Output profile')} · OS<br/>{driver}</p>
        <small>{t('Gestionată de aplicație indisponibilă. Simularea hârtiei nu este validată.',
          'Gestione applicazione non disponibile. Simulazione carta non convalidata.',
          'Application management unavailable. Paper simulation is unvalidated.')}</small>
      </details>
      <details><summary>{description}</summary>
        {recipeFields.map(([k,name,min,max,step])=><div key={k} className="fine-slider">
          <label>{name} · {recipe[k].toLocaleString(language)}<input type="range" min={min} max={max} step={step} value={recipe[k]} onChange={e=>edit({...recipe,[k]:+e.target.value})}/></label>
          <button aria-label={'Reset '+name} onClick={()=>edit({...recipe,[k]:neutral[k]})}>↺</button></div>)}
        <label><input type="checkbox" checked={recipe.mono} onChange={e=>edit({...recipe,mono:e.target.checked})}/>{t('Monocrom','Monocromatico','Monochrome')}</label>
        <div className="fine-row">
          <button onClick={()=>edit(neutral)}>Reset</button>
          <button onClick={()=>{const targets=assets.filter(a=>a.included);
            if(confirm(description+' × '+targets.length+'\n'+JSON.stringify(recipe)))commit({recipes:{...recipes,...Object.fromEntries(targets.map(a=>[a.id,recipe]))}})}}>
            {t('Aplică la incluse','Applica alle incluse','Apply to included')}</button>
        </div>
      </details>
      {bins&&result&&<div><svg className="fine-hist" viewBox="0 0 128 36" role="img" aria-label="RGB">
        {bins.map((v,i)=>{const h=v*36/Math.max(...bins);return <rect key={i} x={2*i} y={36-h} width="1.8" height={h}/>})}</svg>
        <small>{t('Medie','Media','Mean')} RGB · min 0 / max 255 · {result.dark.toLocaleString(language)} / {result.bright.toLocaleString(language)} px</small></div>}
      <div className="fine-row">
        <button disabled={!session.canUndo} onClick={session.undo}>{t('Anulează','Annulla','Undo')}</button>
        <button disabled={!session.canRedo} onClick={session.redo}>{t('Refă','Ripeti','Redo')}</button>
      </div>
      <details><summary>{proofSheet} · 1 × {plan.sheetWidthMm} × {plan.sheetHeightMm} mm</summary>
        <p>{original} / {adjusted} / {adjusted} {variation>0?'+':''}{variation} EV · Fit · Δ X/Y 0</p>
        <button disabled={pending||blocked||!plan.canExport} onClick={()=>void sheet(false)}>PDF…</button>
        <button disabled={pending||blocked||!plan.canDispatch} onClick={()=>void sheet(true)}>{t('Imprimă…','Stampa…','Print…')}</button>
      </details>
      <details><summary>Preflight · {checks.blocks.length+checks.warnings.length}</summary>
        <label>{t('Avertizare sub','Avvisa sotto','Warn below')}<select value={threshold} onChange={e=>choosePpi(+e.target.value)}>
          {[200,240,300].map(v=><option key={v} value={v}>{v} PPI</option>)}</select></label>
        <p>{summary}</p>
        {pp&&<small>⚠ {advisory} · {t('Verifică profilul pentru hârtia aleasă.','Verifica il profilo per la carta scelta.','Check profile compatibility with the chosen media.')}</small>}
        <button onClick={()=>{
          const report={schema:1,id:token,engine:snapshotKey.engine,owner:'printer',driverNeutrality:'unknown',outputICC:null,
            chain:['Chromium → sRGB','linear RGB recipe','ICCBased sRGB','native → OS'],view,proof,intent,bpc,gamut:view==='proof'&&gamut,
            threshold,pagePt:[plan.sheetWidthPt,plan.sheetHeightPt],checks,pages:plan.placements.map(p=>({
              ppi:p.ppi,frame:[p.frameWMm,p.frameHMm],embedded:sources[p.assetId]?.embedded?.id,assignment:assigned[p.assetId]}))};
          const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
          a.download='Sapira-Color.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        }}>JSON · ICC</button>
      </details>
      <small role="status">{pending?'…':error}</small>
    </>
    <dialog ref={dialog} aria-label={profilesTitle} className="fine-dialog">
      <div className="fine-row"><strong>{profilesTitle}</strong><button onClick={()=>dialog.current?.close()}>{t('Închide','Chiudi','Close')}</button></div>
      <label>{importLabel}<input type="file" accept=".icc,.icm" disabled={pending} onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file)void importProfile(file);
      }}/></label>
      <small role="status">{pending?'…':error}</small>
      {profiles.map(p=><article key={p.id}>
        <strong>{p.label||p.name||'ICC'}</strong>
        <p>v{p.version} · {p.kind} · {p.space} → {p.pcs} · {p.proof?proofLabel:p.source?sourceLabel:t('Doar inspecție','Solo lettura','Inspection only')}<br/>
          {new Date(p.imported).toLocaleDateString(language)} · {p.id}</p>
        <label>{label}<input maxLength={64} defaultValue={p.label} onBlur={e=>void library('edit',{...p,label:e.target.value}).then(refresh).catch(problem)}/></label>
        <label>{conditions}<input maxLength={180} defaultValue={p.conditions} onBlur={e=>void library('edit',{...p,conditions:e.target.value}).then(refresh).catch(problem)}/></label>
        <button onClick={()=>{
          const refs=Object.values(assigned).filter(v=>v===p.id).length+Number(proof===p.id)+custom.filter(v=>v.proof===p.id).length;
          if(confirm(remove+' '+p.name+'? · '+refs+' '+t('referințe','riferimenti','references')))
            void library('remove',p).then(refresh).catch(problem);
        }}>{remove}</button>
      </article>)}
    </dialog>
  </section>;
  return {panel,prepare,summary,blocked,pending,snapshotKey,url:current?.url,msg,view,advisory,
    reference:comparing&&reference?.key===key?reference.url:undefined,
    badge:src?.blocker?'⚠':src?.embedded?'ICC':src?.provenance==='sRGB fallback'?'sRGB¹':'',sources};
}
