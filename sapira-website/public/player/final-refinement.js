/* Sapira Evolution 08 — presentation performance, compatibility and PWA lifecycle. */
const SapiraRefinement = (() => {
  const profiles = Object.freeze({eco:{art:24,timeline:15,halo:10,spectrum:15},balanced:{art:45,timeline:30,halo:20,spectrum:30},ultra:{art:60,timeline:60,halo:30,spectrum:30}});
  const normalize = value => Object.hasOwn(profiles,value) ? value : 'balanced';
  const interval = (profile,kind) => 1000/(profiles[normalize(profile)][kind] || 30);
  const due = (now,last,profile,kind) => !last || now-last >= interval(profile,kind)-1.5;
  const errorKind = code => ({1:'aborted',2:'network',3:'decode',4:'source'})[code] || 'unknown';
  return {profiles,normalize,interval,due,errorKind};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=SapiraRefinement;
(()=>{
  'use strict'; if(typeof document==='undefined'||!window.__sapiraCore)return;
  const core=window.__sapiraCore,R=SapiraRefinement,key='sapira.web.performance.v1',root=document.documentElement;
  const dict={
    en:{perf:'Performance',eco:'Eco',balanced:'Balanced',ultra:'Ultra',perfNote:'Visual refresh targets only. Audio and video playback quality is unchanged.',compat:'Compatibility inspector',none:'No local media selected.',photo:'Image decoding depends on this browser.',stream:'Live stream: availability, network and CORS may affect playback.',unknownType:'MIME type unavailable',maybe:'Browser may support this type.',probably:'Browser reports probable support.',no:'Browser does not report support for this MIME type.',ready:'Media metadata loaded.',aborted:'Playback was aborted.',network:'Network or file read error.',decode:'Decoding failed; the codec or file may be incompatible.',source:'Source unsupported or unavailable.',unknown:'Playback failed.',hint:'Container and MIME type alone do not guarantee codec support.',app:'App & offline',install:'Install app',installHelp:'Use your browser’s install or Add to Home Screen menu if available.',check:'Check for updates',checking:'Checking…',current:'No waiting update found.',waiting:'Update ready',apply:'Reload to update',confirm:'Reload now? Unsaved edits and the current queue may be lost.',offline:'Offline',online:'Online',cached:'Offline shell active',uncached:'Offline shell not confirmed',failed:'Update check failed.',unsupported:'Service workers unavailable.',installed:'App installed or running standalone.'},
    ro:{perf:'Performanță',eco:'Eco',balanced:'Echilibrat',ultra:'Ultra',perfNote:'Ținte de reîmprospătare vizuală. Calitatea redării audio și video nu se schimbă.',compat:'Inspector de compatibilitate',none:'Niciun fișier local selectat.',photo:'Decodarea imaginii depinde de browser.',stream:'Flux live: disponibilitatea, rețeaua și CORS pot afecta redarea.',unknownType:'Tip MIME indisponibil',maybe:'Browserul poate accepta acest tip.',probably:'Browserul indică suport probabil.',no:'Browserul nu declară suport pentru acest tip MIME.',ready:'Metadatele media au fost încărcate.',aborted:'Redarea a fost întreruptă.',network:'Eroare de rețea sau citire a fișierului.',decode:'Decodare eșuată; codecul sau fișierul poate fi incompatibil.',source:'Sursă incompatibilă sau indisponibilă.',unknown:'Redarea a eșuat.',hint:'Containerul și tipul MIME nu garantează suportul codecului.',app:'Aplicație și offline',install:'Instalează aplicația',installHelp:'Folosește meniul de instalare sau Adaugă pe ecranul principal, dacă există.',check:'Verifică actualizările',checking:'Se verifică…',current:'Nicio actualizare în așteptare.',waiting:'Actualizare disponibilă',apply:'Reîncarcă pentru actualizare',confirm:'Reîncarci acum? Editările nesalvate și coada curentă se pot pierde.',offline:'Offline',online:'Online',cached:'Interfață offline activă',uncached:'Interfață offline neconfirmată',failed:'Verificarea actualizării a eșuat.',unsupported:'Service Worker indisponibil.',installed:'Aplicație instalată sau în mod independent.'},
    it:{perf:'Prestazioni',eco:'Eco',balanced:'Bilanciato',ultra:'Ultra',perfNote:'Frequenze visive indicative. La qualità audio e video non cambia.',compat:'Compatibilità',none:'Nessun file locale selezionato.',photo:'La decodifica delle immagini dipende dal browser.',stream:'Streaming live: disponibilità, rete e CORS possono influire.',unknownType:'Tipo MIME non disponibile',maybe:'Il browser potrebbe supportare questo tipo.',probably:'Il browser indica supporto probabile.',no:'Il browser non dichiara supporto per questo tipo MIME.',ready:'Metadati multimediali caricati.',aborted:'Riproduzione interrotta.',network:'Errore di rete o lettura del file.',decode:'Decodifica non riuscita; codec o file forse incompatibile.',source:'Sorgente non supportata o non disponibile.',unknown:'Riproduzione non riuscita.',hint:'Contenitore e MIME non garantiscono il supporto del codec.',app:'App e offline',install:'Installa app',installHelp:'Usa il menu di installazione o Aggiungi alla schermata Home, se disponibile.',check:'Controlla aggiornamenti',checking:'Controllo…',current:'Nessun aggiornamento in attesa.',waiting:'Aggiornamento disponibile',apply:'Ricarica per aggiornare',confirm:'Ricaricare ora? Le modifiche non salvate e la coda possono andare perse.',offline:'Offline',online:'Online',cached:'Interfaccia offline attiva',uncached:'Interfaccia offline non confermata',failed:'Controllo aggiornamenti non riuscito.',unsupported:'Service worker non disponibile.',installed:'App installata o in modalità autonoma.'}
  };
  Object.assign(dict.en,{installPending:'Installation prompt open…',installAccepted:'Installation accepted. Waiting for browser confirmation.',installDismissed:'Installation cancelled. You can try again from your browser menu.',installFailed:'Could not open installation. Use the browser menu.',installHelp:'Use your browser’s install or Add to Home Screen menu if available. In Edge: … → Apps → Install this site as an app.'});
  Object.assign(dict.ro,{installPending:'Fereastra de instalare este deschisă…',installAccepted:'Instalare acceptată. Se așteaptă confirmarea browserului.',installDismissed:'Instalare anulată. Poți încerca din meniul browserului.',installFailed:'Instalarea nu a putut fi deschisă. Folosește meniul browserului.',installHelp:'Folosește meniul browserului pentru instalare sau Adaugă pe ecranul principal, dacă există. În Edge: … → Aplicații → Instalează acest site ca aplicație.'});
  Object.assign(dict.it,{installPending:'Finestra di installazione aperta…',installAccepted:'Installazione accettata. In attesa della conferma del browser.',installDismissed:'Installazione annullata. Puoi riprovare dal menu del browser.',installFailed:'Impossibile aprire l’installazione. Usa il menu del browser.',installHelp:'Usa il menu di installazione o Aggiungi alla schermata Home, se disponibile. In Edge: … → App → Installa il sito come app.'});
  const t=k=>(dict[core.getLanguage()]||dict.en)[k]||k;
  let profile='balanced';try{profile=R.normalize(sapiraStorage.getItem(key));}catch{}
  function setProfile(v){profile=R.normalize(v);root.dataset.sapiraPerformance=profile;try{sapiraStorage.setItem(key,profile);}catch{};refresh();}
  root.dataset.sapiraPerformance=profile;
  window.__sapiraPerformance={get profile(){return profile;},due:(now,last,kind)=>R.due(now,last,profile,kind),interval:kind=>R.interval(profile,kind)};
  const el=(tag,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;return n;};
  const tx=(tag,k)=>{const n=el(tag);n.dataset.refineText=k;return n;};
  const button=(k,fn)=>{const n=tx('button',k);n.type='button';n.className='pill-btn';n.addEventListener('click',fn);return n;};
  const grid=document.querySelector('#sapira-control-center .adaptive-grid');if(!grid)return;
  const section=(k,id)=>{const s=el('section','adaptive-section refinement-section');s.id=id;s.append(tx('h3',k));grid.append(s);return s;};
  const perf=section('perf','refinement-performance'),choices=el('div','refinement-profiles');perf.append(choices,tx('p','perfNote'));const buttons={};for(const p of Object.keys(R.profiles)){const b=button(p,()=>setProfile(p));buttons[p]=b;choices.append(b);}
  const compat=section('compat','refinement-compat'),info=el('div','refinement-info');info.setAttribute('role','status');compat.append(info,tx('p','hint'));
  const app=section('app','refinement-app'),stateLine=el('p','refinement-state'),feedback=el('p');feedback.setAttribute('role','status');let reg=null,installEvent=null,updating=false,status='',standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  let installBusy=false, installStatus='';
  const installFeedback=el('p','refinement-install-feedback');installFeedback.setAttribute('role','status');
  const install=button('install',async()=>{
    if(!installEvent||installBusy||standalone)return;
    const e=installEvent;installEvent=null;installBusy=true;installStatus='installPending';refresh();
    try {
      // Call prompt synchronously in the click's user-activation context.
      const result=await e.prompt();
      const choice=result?.outcome ? result : await e.userChoice;
      if(!standalone)installStatus=choice?.outcome==='accepted'?'installAccepted':choice?.outcome==='dismissed'?'installDismissed':'installFailed';
    } catch { if(!standalone)installStatus='installFailed'; }
    finally {installBusy=false;refresh();}
  });
  const check=button('check',async()=>{if(!reg)return;check.disabled=true;status='checking';refresh();try{await reg.update();status=reg.waiting?'waiting':'current';}catch{status='failed';}refresh();});
  const apply=button('apply',()=>{if(!reg?.waiting||!window.confirm(t('confirm')))return;updating=true;reg.waiting.postMessage({type:'SAPIRA_ACTIVATE'});});
  const help=tx('p','installHelp');app.append(stateLine,install,help,installFeedback,check,apply,feedback);
  const banner=el('aside','refinement-update');banner.hidden=true;banner.setAttribute('role','status');const bannerText=tx('span','waiting');banner.append(bannerText,button('apply',()=>apply.click()));document.querySelector('.library-entry')?.after(banner);
  function inspect(){const f=core.getFiles()[core.getCurrent()];const m=core.media;let lines=[];if(!f)lines=[t('none')];else if(f._isStream||f._streamUrl)lines=[t('stream')];else if(core.isPhoto(f))lines=[f.name,t('photo')];else{const mime=f.type||'';const can=mime?m.canPlayType(mime):'';lines=[f.name,mime||t('unknownType'),mime?t(can==='probably'?'probably':can==='maybe'?'maybe':'no'):t('hint')];if(m.error)lines.push(t(R.errorKind(m.error.code)));else if(m.readyState>=1)lines.push(t('ready'));}info.replaceChildren(...lines.map(v=>{const n=el('div');n.textContent=v;return n;}));}
  function refresh(){for(const n of document.querySelectorAll('[data-refine-text]'))n.textContent=t(n.dataset.refineText);for(const p of Object.keys(buttons))buttons[p].setAttribute('aria-pressed',String(p===profile));stateLine.textContent=t(navigator.onLine?'online':'offline')+' · '+t(navigator.serviceWorker?.controller?'cached':'uncached');install.hidden=(!installEvent&&!installBusy)||standalone;install.disabled=installBusy;help.hidden=!!installEvent||installBusy||standalone;installFeedback.textContent=standalone?'':installStatus?t(installStatus):'';installFeedback.hidden=!installFeedback.textContent;check.disabled=!reg||status==='checking';const waiting=!!reg?.waiting;apply.hidden=!waiting;banner.hidden=!waiting;feedback.textContent=standalone?t('installed'):status?t(status):'';inspect();}
  window.addEventListener('beforeinstallprompt',e=>{if(standalone)return;e.preventDefault();installEvent=e;if(!installBusy)installStatus='';refresh();});window.addEventListener('appinstalled',()=>{standalone=true;installEvent=null;installStatus='';refresh();});
  for(const name of ['online','offline'])window.addEventListener(name,refresh);
  for(const name of ['sapira:lang','sapira:queuechange','sapira:queue-state','sapira:streamselect','sapira:source-release'])document.addEventListener(name,()=>queueMicrotask(refresh));
  for(const name of ['loadedmetadata','error','emptied'])core.media.addEventListener(name,refresh);

  const releaseAssets = doc => Array.from(doc.querySelectorAll('script[src],link[rel="stylesheet"][href]'))
    .map(node => node.getAttribute('src') || node.getAttribute('href'))
    .filter(path => path.startsWith('./') && path.includes('?v=')).join('|');
  const loadedAssets = releaseAssets(document);
  let checkingPage = false;
  async function checkRestoredPage() {
    if (checkingPage || document.hidden || !navigator.onLine || !loadedAssets) return;
    checkingPage = true;
    try {
      if (reg) await reg.update().catch(()=>{});
      if (!(core.getFiles().length === 0 && !document.querySelector("dialog[open]"))) return;
      const response = await fetch(location.href, {cache:'no-store',headers:{Accept:'text/html'}});
      if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html')) return;
      const latest = releaseAssets(new DOMParser().parseFromString(await response.text(),'text/html'));
      if (latest && latest !== loadedAssets && !document.hidden && (core.getFiles().length === 0 && !document.querySelector("dialog[open]"))) location.reload();
    } catch { /* Offline sessions keep their current document. */ }
    finally { checkingPage = false; }
  }
  window.addEventListener('pageshow', event => { if (event.persisted) checkRestoredPage(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkRestoredPage(); });

  if('serviceWorker' in navigator){navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updating)location.reload();else refresh();});navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>{reg=r;r.update().catch(()=>{});function watch(w){w?.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)status='waiting';refresh();});}watch(r.installing);r.addEventListener('updatefound',()=>watch(r.installing));refresh();}).catch(()=>{status='failed';refresh();});}else status='unsupported';refresh();
})();
