/* Sapira Evolution Phase 3 — local queue helpers and playlist manager. */
const SapiraQueueLogic = (() => {
  'use strict';
  const same = (a,b) => a.length===b.length && a.every((v,i)=>v===b[i]);
  function history(max=12) {
    let last=[], undo=[], redo=[];
    return {
      record(next) { if(same(last,next))return false; undo.push(last);if(undo.length>max)undo.shift();last=[...next];redo=[];return true; },
      undo(){if(!undo.length)return null;redo.push(last);last=undo.pop();return [...last];},
      redo(){if(!redo.length)return null;undo.push(last);last=redo.pop();return [...last];},
      state(){return {undo:undo.length>0,redo:redo.length>0};}
    };
  }
  function candidates(files,current,trail,repeat){
    let choices=files.map((_,i)=>i).filter(i=>i!==current&&!trail.includes(files[i]));
    const wrap=!choices.length&&repeat===1;
    if(wrap)choices=files.map((_,i)=>i).filter(i=>i!==current);
    return {choices,wrap};
  }
  function choose(files,current,choices,artist,smart,random=Math.random){
    const norm=s=>String(s||'').trim().normalize('NFKC').toLowerCase();
    const a=norm(artist(files[current]));
    if(smart&&a){const different=choices.filter(i=>{const b=norm(artist(files[i]));return b&&b!==a;});if(different.length)choices=different;}
    return choices.length?choices[Math.min(choices.length-1,Math.floor(random()*choices.length))]:undefined;
  }
  function moveNext(files,current,index){
    if(index<0||index>=files.length||current===index||current<0)return [...files];
    const active=files[current], out=[...files];const [f]=out.splice(index,1);out.splice(out.indexOf(active)+1,0,f);return out;
  }
  function duration(files,get,isPhoto=()=>false){let seconds=0,known=0,unknown=0,photos=0;for(const f of files){if(isPhoto(f)){photos++;continue;}const d=get(f);if(Number.isFinite(d)&&d>=0){seconds+=d;known++;}else unknown++;}return {seconds,known,unknown,photos};}
  function validateLists(value){
    if(!Array.isArray(value))return [];
    const ids=new Set();return value.slice(0,100).filter(x=>x&&typeof x.id==='string'&&x.id.length<=100&&typeof x.name==='string'&&x.name.trim()&&Array.isArray(x.keys)&&!ids.has(x.id)&&ids.add(x.id)).map(x=>({id:x.id,name:x.name.trim().slice(0,80),keys:x.keys.filter(k=>typeof k==='string'&&k.length<=4096).slice(0,2000)}));
  }
  return {same,history,candidates,choose,moveNext,duration,validateLists};
})();

if(typeof document!=='undefined'&&typeof window!=='undefined') document.addEventListener('DOMContentLoaded',()=>{
  const core=window.__sapiraCore, library=window.__sapiraLibrary;
  if(!core||!document.getElementById('smart-queue-tools'))return;
  const labels={
    en:{manager:'Playlists',undo:'Undo',redo:'Redo',smart:'Avoid same artist in shuffle',next:'Play next',later:'Play later',title:'Playlist manager',close:'Close',name:'Playlist name',save:'Save current queue',append:'Add to queue',replace:'Replace queue',rename:'Rename',remove:'Delete',empty:'No saved playlists yet.',items:'tracks',unknown:'unknown duration',photos:'photos',available:'available',missing:'unavailable',partial:'Some files are unavailable. Use only the available files?',deleteConfirm:'Delete this playlist? Original files are not affected.',replaceConfirm:'Replace the current queue? You can undo this.',invalid:'Enter a playlist name and add local files or Jamendo tracks.',error:'Could not save or load playlists.',saved:'Playlist saved.',busy:'Working…',localOnly:'Local files and Jamendo tracks. Jamendo needs internet; radio streams are not saved.',noFiles:'No files available. Reconnect the original files in Library.',limit:'Limit: 100 playlists, 2,000 files each.',favorites:'Favorite tracks',recent:'Recently played',continue:'Continue watching',smartLists:'Smart collections',nextSet:'Scheduled to play next',laterSet:'Moved to end of queue',duration:'Known queue duration',cancel:'Cancel',stream:'Live / unknown'},
    ro:{manager:'Playlisturi',undo:'Anulează',redo:'Refă',smart:'Evită același artist la shuffle',next:'Redă următorul',later:'Redă mai târziu',title:'Manager playlisturi',close:'Închide',name:'Nume playlist',save:'Salvează coada curentă',append:'Adaugă în coadă',replace:'Înlocuiește coada',rename:'Redenumește',remove:'Șterge',empty:'Nu ai playlisturi salvate.',items:'piese',unknown:'durată necunoscută',photos:'fotografii',available:'disponibile',missing:'indisponibile',partial:'Unele fișiere sunt indisponibile. Folosești doar fișierele disponibile?',deleteConfirm:'Ștergi playlistul? Fișierele originale nu sunt afectate.',replaceConfirm:'Înlocuiești coada curentă? Poți anula modificarea.',invalid:'Introdu un nume și adaugă fișiere locale sau piese Jamendo.',error:'Playlisturile nu au putut fi salvate sau încărcate.',saved:'Playlist salvat.',busy:'Se procesează…',localOnly:'Fișiere locale și piese Jamendo. Jamendo necesită internet; radioul nu se salvează.',noFiles:'Niciun fișier disponibil. Reconectează originalele în Bibliotecă.',limit:'Limită: 100 de playlisturi, 2.000 de fișiere fiecare.',favorites:'Piese favorite',recent:'Redate recent',continue:'Continuă vizionarea',smartLists:'Colecții inteligente',nextSet:'Programat ca următorul',laterSet:'Mutat la finalul cozii',duration:'Durată cunoscută a cozii',cancel:'Anulează',stream:'Live / necunoscut'},
    it:{manager:'Playlist',undo:'Annulla',redo:'Ripeti',smart:'Evita lo stesso artista in casuale',next:'Riproduci dopo',later:'Riproduci più tardi',title:'Gestione playlist',close:'Chiudi',name:'Nome playlist',save:'Salva la coda attuale',append:'Aggiungi alla coda',replace:'Sostituisci coda',rename:'Rinomina',remove:'Elimina',empty:'Nessuna playlist salvata.',items:'brani',unknown:'durata sconosciuta',photos:'foto',available:'disponibili',missing:'non disponibili',partial:'Alcuni file non sono disponibili. Usare solo quelli disponibili?',deleteConfirm:'Eliminare la playlist? I file originali non saranno modificati.',replaceConfirm:'Sostituire la coda attuale? Puoi annullare.',invalid:'Inserisci un nome e aggiungi file locali o brani Jamendo.',error:'Impossibile salvare o caricare le playlist.',saved:'Playlist salvata.',busy:'Elaborazione…',localOnly:'File locali e brani Jamendo. Jamendo richiede internet; le radio non sono salvate.',noFiles:'Nessun file disponibile. Ricollega gli originali nella Libreria.',limit:'Limite: 100 playlist, 2.000 file ciascuna.',favorites:'Brani preferiti',recent:'Riprodotti di recente',continue:'Continua a guardare',smartLists:'Raccolte intelligenti',nextSet:'Programmato come prossimo',laterSet:'Spostato in fondo alla coda',duration:'Durata nota della coda',cancel:'Annulla',stream:'Live / sconosciuto'}
  };
  Object.assign(labels.en,{saveAs:'Save queue as playlist',playList:'Play playlist'});
  Object.assign(labels.ro,{saveAs:'Salvează coada ca playlist',playList:'Redă playlistul'});
  Object.assign(labels.it,{saveAs:'Salva la coda come playlist',playList:'Riproduci playlist'});
  const t=k=>(labels[core.getLanguage()]||labels.en)[k]||labels.en[k];
  const storage='sapira.web.playlists.v1';let lists=[],storageError=false,busy=false;
  try{lists=SapiraQueueLogic.validateLists(JSON.parse(sapiraStorage.getItem(storage)||'[]'));}catch{storageError=true;}
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
  const b=(key,fn)=>{const n=el('button','secondary',t(key));n.type='button';n.dataset.sqText=key;n.addEventListener('click',fn);return n;};
  const tools=core.byId('smart-queue-tools'), manager=b('manager',openManager),undo=b('undo',()=>core.undoQueue()),redo=b('redo',()=>core.redoQueue());
  const smart=b('smart',()=>{core.setSmartShuffle(!core.getSmartShuffle());refresh();});
  manager.disabled=!library;
  tools.append(manager,undo,redo,smart);const stats=el('p','sq-summary');stats.setAttribute('aria-live','polite');tools.after(stats);
  const dialog=el('dialog','sapira-library sq-dialog');dialog.id='sapira-playlists';dialog.setAttribute('aria-labelledby','sq-title');
  const header=el('div','lib-header'),h=el('h2','',t('title'));h.id='sq-title';h.dataset.sqText='title';header.append(h,b('close',()=>dialog.close()));dialog.append(header);
  const form=el('form','sq-form'),input=el('input');input.type='text';input.maxLength=80;input.required=true;const save=b('save',()=>{});save.type='submit';form.append(input,save);dialog.append(form);
  const note=el('p','lib-note',t('localOnly'));note.dataset.sqText='localOnly';dialog.append(note);const msg=el('p','lib-summary');msg.setAttribute('role','status');dialog.append(msg);
  const rows=el('div','lib-list'),smartTitle=el('h3','',t('smartLists'));smartTitle.dataset.sqText='smartLists';const collections=el('div','lib-list');dialog.append(rows,smartTitle,collections);document.body.append(dialog);
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  function persist(next){sapiraStorage.setItem(storage,JSON.stringify(next));lists=next;storageError=false;document.dispatchEvent(new Event("sapira:playlists"));}
  function message(key,extra=''){msg.textContent=t(key)+(extra?' · '+extra:'');}
  async function work(fn){if(busy)return;busy=true;save.disabled=true;dialog.setAttribute('aria-busy','true');message('busy');try{await fn();}catch(e){console.warn('Sapira playlists:',e.name);message('error');}finally{busy=false;save.disabled=false;dialog.removeAttribute('aria-busy');renderLists();}}
  async function openManager(saveOnly=false){if(!library)return;try{await library.ready();}catch{core.showToast(t('error'),'error');return;}if(storageError)message('error');else msg.textContent='';renderLists();
    const compact=saveOnly===true;
    for(const node of [rows,smartTitle,collections])node.hidden=compact;
    h.textContent=compact?t('saveAs'):t('title');
    dialog.showModal();input.focus();}
  form.addEventListener('submit',e=>{e.preventDefault();work(async()=>{const name=input.value.trim(),files=core.getFiles().filter(f=>!f._isStream||f._jamendoId);const keys=[...new Set(files.map(core.fileKey))];if(!name||!keys.length){message('invalid');return;}if(lists.length>=100||keys.length>2000){message('limit');return;}const locals=files.filter(f=>!f._isStream);if(locals.length)await library.indexFiles(locals);if(!locals.every(f=>library.has(core.fileKey(f))))throw new Error('library unavailable');persist([...lists,{id:crypto.randomUUID(),name,keys}]);input.value='';message('saved');if(rows.hidden){dialog.close();core.showToast(t('saved'));}});});
  async function applyPlaylist(keys,replace,play,notify){
    if(replace && core.getFiles().length && !confirm(t('replaceConfirm')))return false;
    const remoteKey=k=>/^jamendo:\d+$/.test(k);
    const localKeys=keys.filter(k=>!remoteKey(k));
    const locals=localKeys.length?await library.resolveKeys(localKeys):[];
    const resolved=new Map(locals.map(f=>[core.fileKey(f),f]));
    const existing=new Map(core.getFiles().filter(f=>f._jamendoId).map(f=>[core.fileKey(f),f]));
    const remote=[...new Set(keys.filter(remoteKey))];
    // Limit parallel API requests; preserve the saved mixed queue order.
    for(let i=0;i<remote.length;i+=6){
      await Promise.all(remote.slice(i,i+6).map(async k=>{
        const f=existing.get(k)||await window.__sapiraJamendo?.resolveTrack(k.slice(8));
        if(f)resolved.set(k,f);
      }));
    }
    const available=keys.map(k=>resolved.get(k)).filter(Boolean);
    const missing=keys.length-available.length;
    if(!available.length){notify(t('noFiles'));return false;}
    if(missing && !confirm(t('partial')+' ('+missing+')'))return false;
    if(replace)core.replaceQueue(available);
    else core.appendUnique(available);
    if(play){const first=available[0],index=core.getFiles().findIndex(f=>f===first||core.fileKey(f)===core.fileKey(first));if(index>=0)core.select(index,!core.isPhoto(first));}
    notify(available.length+' '+t('available')+(missing?' · '+missing+' '+t('missing'):''));
    return true;
  }
  async function load(keys,replace){
    await work(()=>applyPlaylist(keys,replace,false,text=>{msg.textContent=text;}));
  }
  window.__sapiraPlaylists={
    all:()=>lists.map(item=>({...item,keys:[...item.keys]})),
    saveImported(name,keys){
      if (!keys.length || keys.length>2000 || lists.length>=100) throw Error(t('limit'));
      persist([...lists,{id:crypto.randomUUID(),name:name.slice(0,80)||'M3U',keys}]);
    },
    saveQueue:()=>openManager(true),
    apply:applyPlaylist
  };
  function renderLists(){rows.replaceChildren();if(!lists.length)rows.append(el('p','lib-empty',t('empty')));for(const l of lists){const row=el('div','lib-row'),desc=el('div','lib-desc');desc.append(el('strong','',l.name),el('small','lib-meta',l.keys.length+' '+t('items')));const actions=el('div','lib-row-actions');actions.append(b('append',()=>load(l.keys,false)),b('replace',()=>load(l.keys,true)),b('rename',()=>work(async()=>{const name=prompt(t('name'),l.name);if(name?.trim()){persist(lists.map(x=>x.id===l.id?{...x,name:name.trim().slice(0,80)}:x));message('saved');}else msg.textContent='';})),b('remove',()=>work(async()=>{if(confirm(t('deleteConfirm')))persist(lists.filter(x=>x.id!==l.id));msg.textContent='';})));row.append(desc,actions);rows.append(row);}
    collections.replaceChildren();for(const [key,filter] of [['favorites','favorite'],['recent','recent'],['continue','continue']]){const row=el('div','lib-row'),desc=el('div','lib-desc');const keys=library.collectionKeys(filter);desc.append(el('strong','',t(key)),el('small','lib-meta',keys.length+' '+t('items')));const actions=el('div','lib-row-actions');for(const [label,replace] of [['append',false],['replace',true]]){const btn=b(label,()=>load(library.collectionKeys(filter),replace));btn.disabled=!keys.length;actions.append(btn);}row.append(desc,actions);collections.append(row);}}
  function refresh(){const state=core.queueHistoryState();undo.disabled=!state.undo;redo.disabled=!state.redo;smart.setAttribute('aria-pressed',String(core.getSmartShuffle()));const d=core.getQueueDuration();const parts=[t('duration')+': '+(d.known?core.formatTime(Math.round(d.seconds)):'—')];if(d.unknown)parts.push(d.unknown+' '+t('unknown'));if(d.photos)parts.push(d.photos+' '+t('photos'));stats.textContent=parts.join(' · ');}
  function translate(){document.querySelectorAll('[data-sq-text]').forEach(n=>n.textContent=t(n.dataset.sqText));input.placeholder=t('name');input.setAttribute('aria-label',t('name'));refresh();if(dialog.open&&library)renderLists();}
  for(const event of ['sapira:queue-state','sapira:lang'])document.addEventListener(event,event==='sapira:lang'?translate:refresh);
  core.media.addEventListener('loadedmetadata',refresh);
  translate();
});
