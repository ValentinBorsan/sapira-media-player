/* Sapira Evolution — local media index. Files without reusable handles are kept on this device. */
function sapiraLibraryFilter(records, query, filter, sort, getPosition) {
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = norm(query).trim().split(/\s+/).filter(Boolean);
  return records.filter(r => {
    const matchesType = filter === 'all' || filter === r.kind ||
      (filter === 'favorite' && r.favorite) || (filter === 'recent' && r.lastPlayed) ||
      (filter === 'continue' && r.kind === 'video' && getPosition(r) > 0);
    return matchesType && words.every(w => norm([r.title, r.name, r.artist, r.album, r.genre, r.year].join(' ')).includes(w));
  }).sort((a,b) => filter === 'recent' ? b.lastPlayed - a.lastPlayed : sort === 'manual' ? 0 : sort === 'newest' ? b.added - a.added :
    String(a[sort] || '').localeCompare(String(b[sort] || ''), undefined, { numeric: true, sensitivity: 'base' }) || String(a.title).localeCompare(String(b.title)));
}
(() => {
  'use strict';
  const core = window.__sapiraCore;
  const open = document.getElementById('sapira-library-open');
  if (!core || !open || !window.indexedDB) return;
  const words = {
    en: ['Library','Your local collection','Add files','Add folder','Index current queue','Close','Search title, artist, album, genre, year…','All media','Music','Video','Photos','Favorites','Recently played','Continue watching','Title','Artist','Album','Newest','Genre','Year','Play','Queue','Remove','Available this session','Reconnect if needed','Select the original file or folder again.','Nothing here yet. Add files or a folder to start.','Indexing…','Items indexed','Storage error. Your library could not be saved.','Remove this entry from the library? Your original file is not deleted.','More','The library uses the original file when possible, or keeps a copy on this device.','Favorite','Not a favorite','File changed or unavailable. Add the original again.','Limit reached: 2,000 files per import.','Folder access is unavailable. Choose files instead.','Items','Saved position','Cancel scan','Scan canceled. Indexed items are kept.','No supported media found.','Saved on this device','Not enough space to save this file on this device.'],
    ro: ['Bibliotecă','Colecția ta locală','Adaugă fișiere','Adaugă folder','Indexează coada curentă','Închide','Caută titlu, artist, album, gen, an…','Toate','Muzică','Video','Fotografii','Favorite','Redate recent','Continuă vizionarea','Titlu','Artist','Album','Cele mai noi','Gen','An','Redă','În coadă','Elimină','Disponibil în sesiune','Reconectează dacă este necesar','Selectează din nou fișierul sau folderul original.','Biblioteca este goală. Adaugă fișiere sau un folder.','Se indexează…','Elemente indexate','Eroare de stocare. Biblioteca nu a putut fi salvată.','Elimini acest element din bibliotecă? Fișierul original nu este șters.','Mai multe','Biblioteca folosește originalul când este posibil sau păstrează o copie pe acest dispozitiv.','Favorit','Nu este favorit','Fișier modificat sau indisponibil. Adaugă din nou originalul.','Limită: 2.000 de fișiere per import.','Accesul la foldere nu este disponibil. Alege fișiere.','Elemente','Poziție salvată','Anulează scanarea','Scanare anulată. Elementele indexate se păstrează.','Nu s-au găsit fișiere media acceptate.','Păstrat pe dispozitiv','Nu este suficient spațiu pentru a păstra acest fișier pe dispozitiv.'],
    it: ['Libreria','La tua raccolta locale','Aggiungi file','Aggiungi cartella','Indicizza la coda','Chiudi','Cerca titolo, artista, album, genere, anno…','Tutti','Musica','Video','Foto','Preferiti','Riprodotti di recente','Continua a guardare','Titolo','Artista','Album','Più recenti','Genere','Anno','Riproduci','In coda','Rimuovi','Disponibile in questa sessione','Ricollega se necessario','Seleziona di nuovo il file o la cartella originale.','Nessun elemento. Aggiungi file o una cartella.','Indicizzazione…','Elementi indicizzati','Errore di archiviazione. Impossibile salvare la libreria.','Rimuovere dalla libreria? Il file originale non viene eliminato.','Altro','La libreria usa il file originale quando possibile oppure conserva una copia su questo dispositivo.','Preferito','Non preferito','File modificato o non disponibile. Aggiungi di nuovo l’originale.','Limite: 2.000 file per importazione.','Accesso alla cartella non disponibile. Scegli i file.','Elementi','Posizione salvata','Annulla scansione','Scansione annullata. Gli elementi indicizzati rimangono.','Nessun file multimediale supportato.','Salvato sul dispositivo','Spazio insufficiente per salvare questo file sul dispositivo.']
  };
  const t = i => (words[core.getLanguage()] || words.en)[i];
  const collectionWords={
    ro:['Playlisturi','Redă playlistul','Adaugă la sfârșitul cozii','Se redă','Urmează','Caută un playlist','disponibile','piese','Niciun playlist găsit. Poți salva coada ca playlist.','Selectată'],
    en:['Playlists','Play playlist','Add to end of queue','Now playing','Up next','Search playlists','available','tracks','No playlists found. You can save the queue as a playlist.','Selected'],
    it:['Playlist','Riproduci playlist','Aggiungi in fondo alla coda','In riproduzione','A seguire','Cerca playlist','disponibili','brani','Nessuna playlist trovata. Puoi salvare la coda come playlist.','Selezionato']
  };
  const cw=i=>(collectionWords[core.getLanguage()]||collectionWords.en)[i];
  const uiLabels = {
    ro: ['Ordinea mea','Sortează după','Mută mai sus','Mută mai jos','Deschide','Reordonează','Acțiuni','Elimină din favorite','Adaugă la favorite','Niciun rezultat','Tip media'],
    en: ['My order','Sort by','Move up','Move down','Open','Reorder','Actions','Remove from favorites','Add to favorites','No results','Media type'],
    it: ['Il mio ordine','Ordina per','Sposta su','Sposta giù','Apri','Riordina','Azioni','Rimuovi dai preferiti','Aggiungi ai preferiti','Nessun risultato','Tipo di media']
  };
  const ui = i => (uiLabels[core.getLanguage()] || uiLabels.en)[i];
  let order = [];
  function ordered(records, keys) {
    const rank = new Map(keys.map((key, index) => [key, index]));
    return records.sort((a,b) => (rank.get(a.key) ?? Infinity) - (rank.get(b.key) ?? Infinity)
      || (a.added || 0) - (b.added || 0) || a.key.localeCompare(b.key));
  }
  const dbName = 'sapira-personal-library-v1';
  const maxImport = 2000;
  const entries = new Map(), live = new Map();
  let db, busy = false, canceled = false, limit = 60, ready, status = null;
  const el = (tag, cls, txt) => {const e=document.createElement(tag); if(cls)e.className=cls; if(txt!=null)e.textContent=txt; return e;};
  const button = (i, fn, cls='secondary') => { const b=el('button',cls); b.type='button'; b.dataset.libText=i; b.textContent=t(i); b.addEventListener('click',fn); return b; };
  function openDb(){return new Promise((resolve,reject)=>{const q=indexedDB.open(dbName,3);
    q.onupgradeneeded=event=>{
      if(event.oldVersion<1)q.result.createObjectStore('media',{keyPath:'key'});
      if(event.oldVersion<2)q.result.createObjectStore('copies');
      const ordering=q.result.createObjectStore('ordering');
      const records=q.transaction.objectStore('media').getAll();
      records.onsuccess=()=>ordering.put(sapiraLibraryFilter(records.result,'','all','title',()=>0).map(r=>r.key),'keys');
    }; q.onsuccess=()=>{const d=q.result; d.onversionchange=()=>d.close();resolve(d);};q.onerror=()=>reject(q.error); q.onblocked=()=>reject(new Error('blocked'));});}
  function tx(mode, operation, stores = ['media']) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(stores, mode);
      transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted'));
      try {
        const request = operation(transaction.objectStore(stores[0]), transaction);
        transaction.oncomplete = () => resolve(request.result);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  }
  async function save(record) {
    await tx('readwrite', store => store.put(record));
    entries.set(record.key, record);
  }
  async function keepCopy(record, file) {
    const saved = {...record, hasCopy: true};
    delete saved.handle;
    await tx('readwrite', (media, transaction) => {
      transaction.objectStore('copies').put(file.slice(0, file.size, file.type), record.key);
      return media.put(saved);
    }, ['media', 'copies']);
    entries.set(saved.key, saved);
  }
  async function removeEntry(key) {
    await tx('readwrite', (media, transaction) => {
      transaction.objectStore('copies').delete(key);
      const ordering=transaction.objectStore('ordering');
      const keys=ordering.get('keys');
      keys.onsuccess=()=>ordering.put((keys.result || []).filter(id=>id!==key),'keys');
      return media.delete(key);
    }, ['media', 'copies', 'ordering']);
    order=order.filter(id=>id!==key);
    entries.delete(key);
    live.delete(key);
  }
  async function markPlayed(key){
    let next;
    await tx('readwrite',s=>{const req=s.get(key);req.onsuccess=()=>{if(req.result){next={...req.result,lastPlayed:Date.now()};s.put(next);}};return req;});
    if(next&&entries.has(key)){entries.set(key,{...entries.get(key),lastPlayed:next.lastPlayed});if(dialog.open)render();}
  }
  const dialog=el('dialog','sapira-library s-managing'); dialog.id='sapira-library'; dialog.setAttribute('aria-labelledby','sapira-library-title');
  const header=el('div','lib-header'), heading=el('div'); const h=el('h2','',t(0));h.id='sapira-library-title';h.dataset.libText=0; const sub=el('p','',t(1));sub.dataset.libText=1;heading.append(h); header.append(heading,button(5,()=>dialog.close()));dialog.append(header);
  const actions=el('div','lib-actions');
  const input=el('input');input.type='file';input.multiple=true;input.accept='audio/*,video/*,image/*,application/pdf,.pdf,.docx,.odt,.flac,.mkv,.avi,.opus,.aiff,.caf,.heic,.heif,.tiff';input.hidden=true;
  const folder=el('input');folder.type='file';folder.multiple=true;folder.setAttribute('webkitdirectory','');folder.hidden=true;
  const add=button(2,chooseFiles,'primary'), addDir=button(3,chooseFolder), queue=button(4,()=>runScan(fromFiles([...core.getFiles()]))), cancel=button(40,()=>{canceled=true;}); cancel.hidden=true;
  const toolsButton=el('button','secondary',ui(6));
  const toolsPanel=el('div','lib-extra-tools lib-floating');
  toolsPanel.hidden=true;
  toolsPanel.append(addDir,queue);
  const docsButton=el('button','secondary','Sapira Docs');
  docsButton.type='button';
  docsButton.onclick=()=>openDocs();
  toolsPanel.prepend(docsButton);
  let docsDialog,docsFrame,docsReady;
  function openDocs(file){
    if(!docsDialog){
      docsDialog=el('dialog','sapira-docs');
      docsDialog.setAttribute('aria-label','Sapira Docs');
      docsDialog.style.cssText='padding:0;border:0;margin:auto;width:min(1100px,100%);height:96dvh;max-height:100dvh;max-width:100%;border-radius:12px;background:#f0f0eb';
      docsFrame=el('iframe');docsFrame.title='Sapira Docs';
      docsFrame.style.cssText='width:100%;height:100%;display:block;border:0';
      docsReady=new Promise(done=>docsFrame.addEventListener('load',done,{once:true}));
      docsFrame.src='../docs/';docsDialog.append(docsFrame);document.body.append(docsDialog);
      window.sapiraDocsClose=async()=>{
        try{await docsFrame.contentWindow.sapiraDocs?.save();docsDialog.close();}
        catch{core.showToast(t(29),'error');}
      };
      docsDialog.addEventListener('cancel',e=>{e.preventDefault();window.sapiraDocsClose();});
    }
    if(!docsDialog.open)docsDialog.showModal();
    docsReady.then(()=>{
      const docs=docsFrame.contentWindow.sapiraDocs;
      if(file) return docs.openFile(file);
      docs?.resumeEditing?.();
    }).catch(()=>core.showToast(t(35),'error'));
  }
  toolsButton.onclick=()=>showPanel(toolsPanel,toolsButton);
  toolsButton.setAttribute('aria-expanded','false');
  const queueLink=el('button','secondary lib-queue-link');
  queueLink.type='button';
  const queueLabel=el('span'), queueCount=el('span','lib-queue-count');
  queueLink.append(queueLabel,queueCount);
  function syncQueueLink(){
    const count=String(core.getFiles().length);
    if(queueCount.textContent!==count)queueCount.textContent=count;
    queueLabel.textContent=({ro:'Coadă',it:'Coda',en:'Queue'})[core.getLanguage()] || 'Queue';
  }
  queueLink.onclick=()=>{
    dialog.close();
    if(document.body.classList.contains('simple-view')){
      const trigger=document.getElementById('s-queue');
      trigger.focus({preventScroll:true});
      trigger.click();
    }else{
      const heading=document.getElementById('queue-title');
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
    }
  };
  actions.append(add,queueLink,toolsButton,cancel,input,folder,toolsPanel);dialog.append(actions);
  const note=el('p','lib-note',t(32));note.dataset.libText=32;toolsPanel.append(note);
  const controls=el('div','lib-controls'); const search=el('input');search.type='search'; const filter=el('select'), sort=el('select');
  const filters=['all','audio','video','image','favorite','recent','continue','playlists','pdf','document'];const sorts=['manual','title','artist','album','newest','genre','year'];
  function options(select,values,offset){const prev=select.value;select.replaceChildren(...values.map((v,i)=>{const o=el('option','',v==='playlists'?cw(0):v==='document'?({ro:'Documente',en:'Documents',it:'Documenti'})[core.getLanguage()]||'Documents':v==='pdf'?'PDF':v==='manual'?ui(0):t(offset+i-(select===sort?1:0)));o.value=v;return o;}));if(values.includes(prev))select.value=prev;}
  function selectField(select, id) {
    const field=el('label','lib-select-field');
    const caption=el('span','lib-select-caption');
    caption.id=id;
    select.setAttribute('aria-labelledby',id);
    field.append(caption,select);
    return field;
  }
  const filterField=selectField(filter,'lib-media-label');
  const sortField=selectField(sort,'lib-order-label');
  controls.append(search,filterField,sortField);dialog.append(controls);
  const summary=el('p','lib-summary'); summary.setAttribute('role','status');dialog.append(summary);
  const list=el('div','lib-list');dialog.append(list);const more=button(31,()=>{limit+=60;render();});dialog.append(more);document.body.append(dialog);
  dialog.addEventListener('keydown',e=>{e.stopPropagation();});
  const rowPanel = el('div','lib-floating');
  rowPanel.hidden = true;
  dialog.append(rowPanel);
  let floating, opener;
  function closePanel(restore = false) {
    if (!floating) return;
    floating.hidden = true;
    opener.setAttribute('aria-expanded','false');
    if (restore) opener.focus({preventScroll:true});
    floating = opener = null;
  }
  function showPanel(panel, trigger) {
    const already = floating === panel && opener === trigger;
    closePanel();
    if (already) return;
    floating = panel;
    opener = trigger;
    trigger.setAttribute('aria-expanded','true');
    panel.hidden = false;
    const rect = trigger.getBoundingClientRect();
    const bounds = dialog.getBoundingClientRect();
    const h = panel.offsetHeight;
    panel.style.left = Math.max(bounds.left+4, Math.min(rect.right-panel.offsetWidth,bounds.right-panel.offsetWidth-4))+'px';
    panel.style.top = Math.max(bounds.top+4, Math.min(rect.bottom+3,bounds.bottom-h-4))+'px';
    panel.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  document.addEventListener('pointerdown',e=>{
    if (floating && !floating.contains(e.target) && !opener.contains(e.target)) closePanel();
  },true);
  dialog.addEventListener('keydown',e=>{
    if (e.key==='Escape' && floating) { e.preventDefault(); closePanel(true); }
  });
  for (const panel of [toolsPanel,rowPanel]) panel.addEventListener('click',e=>{
    if(e.target.closest('button'))closePanel(true);
  });
  dialog.addEventListener('scroll',()=>closePanel());
  window.addEventListener('resize',()=>closePanel());
  dialog.addEventListener('close',()=>{if(!dialog.open){closePanel();stopDrag();clearPictures();}});
  const manual = () => sort.value==='manual' && filter.value==='all' && !search.value.trim();
  async function move(key,target,after) {
    if (busy || !manual() || key===target) return;
    await mutate(async()=>{
      let result;
      await tx('readwrite',(media,transaction)=>{
        const store=transaction.objectStore('ordering');
        const request=store.get('keys');
        request.onsuccess=()=>{
          const records=media.getAll();
          records.onsuccess=()=>{
            const keys=ordered(records.result,request.result || []).map(r=>r.key);
            if(!keys.includes(key) || !keys.includes(target))return;
            keys.splice(keys.indexOf(key),1);
            keys.splice(keys.indexOf(target)+Number(after),0,key);
            result=keys;
            store.put(keys,'keys');
          };
        };
        return request;
      },['media','ordering']);
      if(result)order=result;
    });
    Array.from(list.children).find(row=>row.dataset.key===key)?.querySelector('.lib-more')?.focus({preventScroll:true});
  }
  let drag, frame;
  function stopDrag() {
    cancelAnimationFrame(frame);
    if(!drag)return;
    drag.row.classList.remove('moving');
    drag.target?.classList.remove('before','after');
    drag=null;
  }
  function dragFrame() {
    if(!drag)return;
    const box=dialog.getBoundingClientRect();
    const {x,y}=drag;
    if(x>=box.left && x<=box.right){
      if(y<box.top+40)dialog.scrollTop-=8;
      if(y>box.bottom-40)dialog.scrollTop+=8;
    }
    const row=document.elementFromPoint(x,y)?.closest('.lib-item');
    drag.target?.classList.remove('before','after');
    drag.target=list.contains(row) && row!==drag.row ? row : null;
    if(drag.target){
      const rect=row.getBoundingClientRect();
      drag.after=y>=rect.top+rect.height/2;
      row.classList.add(drag.after?'after':'before');
    }
    frame=requestAnimationFrame(dragFrame);
  }
  list.addEventListener('pointerdown',e=>{
    const grip=e.target.closest('.lib-grip');
    if(!grip || !manual() || busy || e.button!==0 || drag)return;
    const row=grip.closest('.lib-item');
    list.setPointerCapture(e.pointerId);
    drag={row,id:e.pointerId,x:e.clientX,y:e.clientY};
    row.classList.add('moving');
    dragFrame();
  });
  list.addEventListener('pointermove',e=>{
    if(drag?.id===e.pointerId){drag.x=e.clientX;drag.y=e.clientY;}
  });
  list.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    drag.x=e.clientX;drag.y=e.clientY;cancelAnimationFrame(frame);dragFrame();
    const {row,target,after}=drag;
    stopDrag();
    if(target)move(row.dataset.key,target.dataset.key,after);
  });
  list.addEventListener('lostpointercapture',stopDrag);
  list.addEventListener('pointercancel',stopDrag);

  const pictureURLs=new Set();
  const pictures=new IntersectionObserver(items=>{
    for(const item of items){
      if(!item.isIntersecting)continue;
      const tag=item.target;
      pictures.unobserve(tag);
      const record=entries.get(tag.closest('.lib-row').dataset.key);
      resolve(record).then(file=>{
        if(!file || !tag.isConnected || !dialog.open)return;
        const img=new Image();
        img.alt='';img.decoding='async';
        img.onload=()=>{if(tag.isConnected)tag.replaceChildren(img);};
        const url=URL.createObjectURL(file);
        pictureURLs.add(url);img.src=url;
      }).catch(()=>{});
    }
  },{root:dialog});
  function clearPictures(){
    pictures.disconnect();
    for(const url of pictureURLs)URL.revokeObjectURL(url);
    pictureURLs.clear();
  }

  function message(i,extra=''){status={i,extra};summary.textContent=t(i)+(extra?' · '+extra:'');}
  function translate(){open.textContent=t(0);dialog.querySelectorAll('[data-lib-text]').forEach(n=>n.textContent=t(+n.dataset.libText));search.placeholder=t(6);search.setAttribute('aria-label',t(6));filterField.firstChild.textContent=ui(10);toolsButton.textContent=ui(6);sortField.firstChild.textContent=ui(1);options(filter,filters,7);options(sort,sorts,14);render();}
  function fmt(f){if(/\.(docx|odt)$/i.test(f?.name||''))return 'document';if(f?.type==='application/pdf'||/\.pdf$/i.test(f?.name||''))return 'pdf';return core.isPhoto(f) ? 'image' : core.getFileFormat(f)?.kind;}
  function isSupported(f){return f && !f._isStream && (['audio','video','image','pdf','document'].includes(fmt(f)));}
  async function* fromFiles(files){for(const file of files)yield {file};}
  async function* fromHandles(handles){for(const handle of handles){try{yield {file:await handle.getFile(),handle};}catch{}}}
  async function* walk(dir,depth=0){if(depth>12)return;for await(const handle of dir.values()){if(canceled)return;if(handle.name.startsWith('.'))continue;if(handle.kind==='directory')yield* walk(handle,depth+1);else if(handle.kind==='file'){try{yield {file:await handle.getFile(),handle};}catch{}}}}
  async function chooseFiles(){if(busy)return;if(typeof showOpenFilePicker==='function'){try{const hs=await showOpenFilePicker({multiple:true});await runScan(fromHandles(hs));return;}catch(e){if(e.name==='AbortError')return;}}input.click();}
  async function chooseFolder(){if(busy)return;if(typeof showDirectoryPicker==='function'){try{const dir=await showDirectoryPicker({mode:'read'});await runScan(walk(dir));return;}catch(e){if(e.name==='AbortError')return;}}if('webkitdirectory' in folder)folder.click();else message(37);}
  input.addEventListener('change',()=>{const fs=Array.from(input.files);input.value='';runScan(fromFiles(fs));});folder.addEventListener('change',()=>{const fs=Array.from(folder.files);folder.value='';runScan(fromFiles(fs));});
  async function runScan(source){if(busy)return;busy=true;canceled=false;[add,addDir,queue].forEach(b=>b.disabled=true);cancel.hidden=false;let n=0,seen=0;message(27,'0');try{await ready;for await(const {file,handle} of source){if(canceled)break;if(!isSupported(file))continue;if(++seen>maxImport)break;const key=core.fileKey(file),old=entries.get(key);let meta={};if(!old && !['pdf','document'].includes(fmt(file))){try{const data=await readMediaDetails(file);for(const field of ['title','artist','album','genre','year','track'])if(typeof data[field]==='string')meta[field]=data[field];}catch{}}
    const record={key,name:file.name,size:file.size,lastModified:file.lastModified,kind:fmt(file),title:core.cleanFileName(file.name),added:Date.now(),favorite:false,lastPlayed:0,...meta,...old};if (handle) {
      record.handle = handle;
      try { await save(record); }
      catch (error) {
        if (error.name !== 'DataCloneError') throw error;
        await keepCopy(record, file);
      }
    } else {
      await keepCopy(record, file);
    }
    live.set(key,file);n++;if(n%10===0){message(27,String(n));await new Promise(r=>setTimeout(r,0));}}
    message(canceled?41:seen>maxImport?36:n?28:42,String(n));
  }catch(e){console.warn('Sapira library:',e.name);message(e.name==='QuotaExceededError'?44:29);}finally{busy=false;[add,addDir,queue].forEach(b=>b.disabled=false);cancel.hidden=true;render();}}
  function position(r){return core.getSavedPosition(r);}
  function syncBadges(){
    const files=core.getFiles(), current=files[core.getCurrent()];
    const next=current && core.getRepeat()!==2 ? files[core.nextIndex()] : null;
    const currentKey=current&&!current._isStream?core.fileKey(current):null;
    const nextKey=next&&!next._isStream?core.fileKey(next):null;
    for(const badge of list.querySelectorAll('.lib-queue-status')){
      const key=badge.dataset.key;
      badge.textContent=key===currentKey?cw(core.media.paused?9:3):key===nextKey?cw(4):'';
      badge.hidden=!badge.textContent;
    }
  }
  const m3uInput=el('input');m3uInput.type='file';m3uInput.accept='.m3u,.m3u8';m3uInput.hidden=true;dialog.append(m3uInput);
  m3uInput.onchange=async()=>{
    const [file]=m3uInput.files;m3uInput.value='';if(!file)return;
    try {
      await ready;
      const paths=SapiraMediaLists.parseM3U(await file.text());
      const candidates=[...entries.values()].filter(r=>!['pdf','document'].includes(r.kind));
      const keys=[];
      for(const {path,title} of paths){
        const url=SapiraMediaLists.stream(path);
        const key=url?'url:'+JSON.stringify([url,title]):SapiraMediaLists.match(path,candidates)?.key;
        if(key && key.length<=4096)keys.push(key);
      }
      if(!keys.length){summary.textContent=SapiraMediaLists.t(0);return;}
      window.__sapiraPlaylists.saveImported(file.name.replace(/\.m3u8?$/i,''),keys);
      const missing=paths.length-keys.length;
      summary.textContent=file.name+' · '+keys.length+' '+cw(7)+(missing?' · '+SapiraMediaLists.t(1)+' '+missing:'');
    }catch(error){summary.textContent=error.message==='hls'?SapiraMediaLists.t(2):error.message;}
  };
  function streamEntry(key){
    if(!key.startsWith('url:'))return null;
    try{const [path,title]=JSON.parse(key.slice(4));const url=SapiraMediaLists.stream(path);
      return url?{location:url,title:String(title||url)}:null;}catch{return null;}
  }
  function exportList(item){
    const tracks=item.keys.map(key=>{
      const stream=streamEntry(key);if(stream)return stream;
      const record=entries.get(key);
      try{return {location:record?.name||JSON.parse(key)[0],title:record?.title||JSON.parse(key)[0]};}catch{return null;}
    }).filter(Boolean);
    const url=URL.createObjectURL(new Blob([sapiraSerializeM3U(tracks)],{type:'audio/x-mpegurl'}));
    const a=el('a');a.href=url;a.download=item.name+'.m3u';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  function renderPlaylists(){
    const playlists=(window.__sapiraPlaylists?.all()||[]).filter(item=>item.name.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()));
    list.replaceChildren();more.hidden=true;
    const imp=el('button','secondary',SapiraMediaLists.t(5));imp.onclick=()=>m3uInput.click();list.append(imp);
    if(!status)summary.textContent=cw(0)+' · '+playlists.length;
    if(!playlists.length)list.append(el('p','lib-empty',cw(8)));
    for(const item of playlists){
      const row=el('article','lib-row lib-playlist');
      const details=el('details'),head=el('summary','',item.name+' · '+item.keys.length+' '+cw(7));
      const availability=el('p','lib-meta');
      details.append(head,availability);
      details.ontoggle=async()=>{
        if(!details.open)return;
        try{
          const available=await window.__sapiraLibrary.resolveKeys(item.keys);
          availability.textContent=available.length+' / '+item.keys.length+' '+cw(6);
        }catch{availability.textContent=t(35);}
      };
      const actions=el('div','lib-row-actions');
      for(const playNow of [true,false]){
        const btn=el('button','secondary',cw(playNow?1:2));btn.type='button';
        btn.onclick=async()=>{
          if(busy)return;
          busy=true;
          try{
            const ok=await window.__sapiraPlaylists.apply(item.keys,playNow,playNow,text=>{summary.textContent=text;});
            if(ok&&playNow)dialog.close();
          }catch{message(29);}finally{busy=false;}
        };
        actions.append(btn);
      }
      const exp=el('button','secondary',SapiraMediaLists.t(6));exp.onclick=()=>exportList(item);actions.append(exp);
      row.append(details,actions);list.append(row);
    }
  }
  function render(){
    syncQueueLink();
    closePanel();
    stopDrag();
    clearPictures();
    const playlists=filter.value==='playlists';
    search.placeholder=playlists?cw(5):t(6);search.setAttribute('aria-label',search.placeholder);
    sortField.hidden=playlists;
    if(playlists){renderPlaylists();return;}
    if(!status)summary.textContent=`${entries.size} ${t(38)}`;else message(status.i,status.extra);
    const records=ordered([...entries.values()],order);
    const rows=sapiraLibraryFilter(records,search.value,filter.value,sort.value,position);
    list.replaceChildren();
    if(!rows.length)list.append(el('p','lib-empty',entries.size?ui(9):t(26)));
    for(const [i,r] of rows.slice(0,limit).entries()){
      const row=el('article','lib-row lib-item');
      row.dataset.key=r.key;
      if(manual()){
        const grip=el('span','lib-grip','⠿');
        grip.title=ui(5);grip.setAttribute('aria-hidden','true');row.append(grip);
      }
      const tag=el('span','lib-kind',({image:'▧',audio:'♪',video:'▶',pdf:'PDF',document:r.name.split('.').pop().toUpperCase()})[r.kind]);
      tag.setAttribute('aria-hidden','true');
      const desc=el('div','lib-desc');
      desc.append(el('strong','',r.title||r.name));
      const metadata=[r.artist,r.album,r.genre,r.year].filter(Boolean).join(' · ');
      if(metadata)desc.append(el('span','lib-meta',metadata));
      const badge=el('span','lib-queue-status');badge.dataset.key=r.key;desc.append(badge);
      const main=el('button','secondary',['document','pdf','image'].includes(r.kind)?ui(4):t(20));
      main.onclick=async()=>{
        if(!['pdf','document'].includes(r.kind)){await play(r,true);return;}
        if(busy)return;
        busy=true;
        try{
          const file=await fileForAction(r);
          if(file&&dialog.open){if(r.kind==='document')openDocs(file);else await window.sapiraPDF.open(file,r.title);await markPlayed(r.key);}
        }catch{message(35);}finally{busy=false;}
      };
      const menu=el('button','lib-more','⋯');
      menu.setAttribute('aria-label',ui(6)+' · '+(r.title||r.name));
      menu.setAttribute('aria-expanded','false');
      menu.onclick=()=>{
        rowPanel.replaceChildren();
        const favorite=el('button','secondary',r.favorite?ui(7):ui(8));
        favorite.onclick=()=>mutate(()=>save({...entries.get(r.key),favorite:!entries.get(r.key).favorite}));
        rowPanel.append(favorite);
        if(manual()){
          for(const [offset,label] of [[-1,2],[1,3]]){
            const action=el('button','secondary',ui(label));
            const other=rows[i+offset];
            action.disabled=!other;
            action.onclick=()=>move(r.key,other.key,offset>0);
            rowPanel.append(action);
          }
        }
        if(['audio','video','image'].includes(r.kind)){
          const later=el('button','secondary',cw(2));
          later.onclick=()=>play(r,false);
          rowPanel.append(nextButton(r),later);
        }
        rowPanel.append(button(22,()=>mutate(async()=>{
          if(!confirm(t(30)))return;
          await removeEntry(r.key);
          if(r.kind==='pdf')try{sapiraStorage.removeItem('sapira.web.pdf.page:'+r.key);}catch{}
        })));
        showPanel(rowPanel,menu);
      };
      row.append(tag,desc,main,menu);list.append(row);
      if(r.kind==='image')pictures.observe(tag);
    }
    more.hidden=rows.length<=limit;syncBadges();
  }
  function nextButton(r){const b=el('button','secondary',({en:'Play next',ro:'Redă următorul',it:'Riproduci dopo'})[core.getLanguage()]||'Play next');b.type='button';b.addEventListener('click',async()=>{if(busy)return;busy=true;try{const file=await fileForAction(r);if(!file)return;const existing=core.getFiles().find(f=>!f._isStream&&core.fileKey(f)===r.key);if(core.getFiles()[core.getCurrent()]===file){return;}
  const undo=core.queuePlayNext(existing||file);status=null;render();
  if(undo){
    const text=({ro:['Urmează','Anulează'],en:['Up next','Undo'],it:['A seguire','Annulla']})[core.getLanguage()]||['Up next','Undo'];
    summary.replaceChildren(document.createTextNode(text[0]+' · '+r.title+' '));
    const cancel=el('button','secondary',text[1]);cancel.onclick=()=>{undo();render()};summary.append(cancel);
  }}catch{message(35);}finally{busy=false;}});return b;}
  async function mutate(fn){if(busy)return;busy=true;try{await ready;await fn();status=null;render();}catch{message(29);}finally{busy=false;}}
  async function resolve(r) {
    const current = live.get(r.key) || core.getFiles().find(f => !f._isStream && core.fileKey(f) === r.key);
    if (current) return current;
    try {
      if (await r.handle?.queryPermission({mode:'read'}) === 'granted') {
        const file = await r.handle.getFile();
        if (core.fileKey(file) === r.key) {
          live.set(r.key, file);
          return file;
        }
      }
    } catch { /* The original may have moved or access may have expired. */ }
    if (r.hasCopy) {
      const blob = await tx('readonly', copies => copies.get(r.key), ['copies']);
      if (blob) return new File([blob], r.name, {type: blob.type, lastModified: r.lastModified});
    }
    return null;
  }

  async function fileForAction(r) {
    const file = await resolve(r);
    if (file) return file;
    if (!dialog.open || document.getElementById('lib-reopen')) return null;
    const labels = {
      ro: ['Alege fișierul original', 'Pentru a continua, alege acest fișier de pe dispozitiv.', 'Alege fișierul', 'Anulează', 'Ai ales alt fișier sau o versiune modificată. Alege originalul.'],
      en: ['Choose the original file', 'To continue, select this file from your device.', 'Choose file', 'Cancel', 'That file is different or has changed. Choose the original.'],
      it: ['Scegli il file originale', 'Per continuare, seleziona questo file dal dispositivo.', 'Scegli file', 'Annulla', 'Il file è diverso o è stato modificato. Scegli l’originale.']
    };
    const [title, hint, choose, cancel, mismatch] = labels[core.getLanguage()] || labels.en;
    const panel = el('dialog','sapira-library lib-reopen');
    panel.id = 'lib-reopen';
    panel.setAttribute('aria-labelledby','lib-reopen-title');
    const heading = el('h2','',title);
    heading.id = 'lib-reopen-title';
    const name = el('strong','',r.name);
    const feedback = el('p','lib-note');
    feedback.setAttribute('role','status');
    const picker = el('input');
    picker.type = 'file';
    picker.hidden = true;
    const actions = el('div','lib-actions');
    const pick = el('button','primary',choose);
    pick.onclick = () => picker.click();
    const dismiss = el('button','secondary',cancel);
    dismiss.onclick = () => panel.close();
    actions.append(pick,dismiss);
    panel.append(heading,el('p','',hint),name,feedback,actions,picker);
    panel.addEventListener('keydown',e => e.stopPropagation());
    dialog.append(panel);
    return new Promise(done => {
      let selected = null;
      panel.addEventListener('close',() => { panel.remove(); done(selected); },{once:true});
      picker.onchange = async () => {
        const candidate = picker.files[0];
        picker.value = '';
        if (!candidate) return;
        if (core.fileKey(candidate) !== r.key) { feedback.textContent = mismatch; return; }
        pick.disabled = true;
        dismiss.disabled = true;
        try {
          await keepCopy(entries.get(r.key) || r, candidate);
        } catch (error) {
          core.showToast(t(error.name === 'QuotaExceededError' ? 44 : 29), 'error');
        }
        selected = candidate;
        live.set(r.key,selected);
        panel.close();
      };
      panel.showModal();
    });
  }
  async function play(r,now){if(busy)return;try{const file=await fileForAction(r);if(!file)return;let i=core.getFiles().findIndex(f=>!f._isStream&&core.fileKey(f)===r.key);if(!now){
    const original=core.getFiles().slice(), active=original[core.getCurrent()];
    const target=i>=0?original[i]:file;
    core.queuePlayLater(target);
    const after=core.getFiles().slice(), expectedActive=after[core.getCurrent()];
    summary.textContent=(target===active?cw(core.media.paused?9:3):cw(2))+' · '+r.title+' ';
    if(!SapiraQueueLogic.same(original,after)){
      const undo=el('button','secondary',({en:'Undo',ro:'Anulează',it:'Annulla'})[core.getLanguage()]||'Undo');
      undo.onclick=()=>{if(SapiraQueueLogic.same(core.getFiles(),after)&&core.getFiles()[core.getCurrent()]===expectedActive)core.undoQueue();status=null;render();};
      summary.append(undo);
    }
    return;
  }
  if(i<0){core.addFiles([file]);i=core.getFiles().indexOf(file);}if(i<0){message(42);return;}if(now){dialog.close();core.select(i,true);}else{status=null;render();}}catch{message(35);}}
  for(const control of [search,filter,sort])control.addEventListener(control===search?'input':'change',()=>{limit=60;status=null;render();});
  core.media.addEventListener('playing',()=>{const file=core.getFiles()[core.getCurrent()];if(!file||file._isStream)return;const key=core.fileKey(file);const r=entries.get(key);if(!r||busy||Date.now()-r.lastPlayed<10000)return;live.set(key,file);markPlayed(key).catch(()=>{});});
  ready=openDb().then(async d=>{db=d;order=await tx('readonly',store=>store.get('keys'),['ordering']) || [];for(const r of await tx('readonly',s=>s.getAll()))entries.set(r.key,r);}).catch(e=>{message(29);throw e;});ready.catch(()=>{});
  open.addEventListener('click',async()=>{try{await ready;status=null;limit=60;render();dialog.showModal();search.focus();}catch{core.showToast(t(29),'error');}});
  window.__sapiraLibrary={
    async indexFiles(files){await ready;if(busy)throw new Error('library busy');await runScan(fromFiles(files));},
    has:key=>entries.has(key),
    getArtist:file=>entries.get(core.fileKey(file))?.artist||'',
    async resolveKeys(keys){await ready;const out=[];for(const key of keys){const stream=streamEntry(key);
      if(stream){out.push(core.getFiles().find(f=>f._streamUrl===stream.location)||core.createStreamFile(stream.location,stream.title,{title:stream.title}));continue;}
      const r=entries.get(key);if(['pdf','document'].includes(r?.kind))continue;let file=core.getFiles().find(f=>!f._isStream&&core.fileKey(f)===key);if(!file&&r)file=await resolve(r);if(file)out.push(file);}return out;},
    collectionKeys:filter=>sapiraLibraryFilter([...entries.values()].filter(r=>!['pdf','document'].includes(r.kind)),'',filter,'title',position).map(r=>r.key).slice(0,2000),
    ready:()=>ready
  };
  document.addEventListener('sapira:playlists',()=>{if(dialog.open&&filter.value==='playlists')render();});
  for(const event of ['sapira:queue-state','sapira:queuechange','sapira:playback-selection']){
    document.addEventListener(event,()=>{if(dialog.open){syncQueueLink();if(filter.value!=='playlists')syncBadges();}});
  }
  for(const event of ['play','pause'])core.media.addEventListener(event,()=>{if(dialog.open)syncBadges();});
  document.addEventListener('sapira:lang',translate);translate();open.hidden=false;
})();
