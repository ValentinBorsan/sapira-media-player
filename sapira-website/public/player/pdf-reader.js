/* Local PDF reader. Documents never enter the transport queue. */
(() => {
  'use strict';
  const core = window.__sapiraCore;
  if (!core) return;
  const messages = {
    en: ['Open','Close','Previous page','Next page','Page','Zoom out','Zoom in','Fit width','Reading document…','This PDF could not be opened.','Password required','Unlock','Play','Pause','This page could not be displayed.'],
    ro: ['Deschide','Închide','Pagina anterioară','Pagina următoare','Pagina','Micșorează','Mărește','Potrivește la lățime','Se deschide documentul…','Acest PDF nu a putut fi deschis.','Parolă necesară','Deblochează','Redă','Pauză','Pagina nu a putut fi afișată.'],
    it: ['Apri','Chiudi','Pagina precedente','Pagina successiva','Pagina','Riduci','Ingrandisci','Adatta alla larghezza','Apertura del documento…','Impossibile aprire questo PDF.','Password richiesta','Sblocca','Riproduci','Pausa','Impossibile visualizzare questa pagina.']
  };
  const t = i => (messages[core.getLanguage()] || messages.en)[i];
  const el = (tag, cls) => Object.assign(document.createElement(tag), {className:cls || ''});
  const dialog = el('dialog','pdf-reader');
  dialog.id='pdf-reader';
  dialog.setAttribute('aria-labelledby','pdf-title');
  const header=el('header'), title=el('h2'), mark=el('span','pdf-mark');
  title.id='pdf-title';mark.textContent='PDF';mark.setAttribute('aria-hidden','true');
  const labels=[];
  function button(symbol, key, action) {
    const b=el('button');b.type='button';b.textContent=symbol;b.onclick=action;
    labels.push([b,key]);return b;
  }
  const close=button('×',1,()=>dialog.close());
  header.append(mark,title,close);
  const surface=el('div','pdf-surface'), paper=el('div','pdf-paper'), status=el('p','pdf-status');
  status.setAttribute('role','status');surface.tabIndex=0;
  surface.append(paper);
  const passwordForm=el('form','pdf-password'), password=el('input'), unlock=el('button');
  password.type='password';password.autocomplete='off';unlock.type='submit';passwordForm.hidden=true;
  passwordForm.append(password,unlock);
  const tools=el('div','pdf-tools'), pages=el('div','pdf-pages'), zoom=el('div','pdf-zoom');
  const number=el('input'), count=el('span'), percent=el('output');
  number.type='number';number.min='1';number.inputMode='numeric';
  const prev=button('‹',2,()=>go(pageNo-1)), next=button('›',3,()=>go(pageNo+1));
  pages.append(prev,number,count,next);
  const minus=button('−',5,()=>changeZoom(-.25)), plus=button('+',6,()=>changeZoom(.25)), fit=button('',7,()=>{factor=1;paint();});
  zoom.append(minus,percent,plus,fit);tools.append(pages,zoom);
  const transport=el('div','pdf-transport'), track=el('span'), toggle=el('button');
  toggle.type='button';toggle.onclick=()=>document.getElementById('play').click();transport.append(track,toggle);
  dialog.append(header,tools,status,passwordForm,surface,transport);document.body.append(dialog);
  const vendor=new URL('./vendor/pdfjs-5.6.205/',document.baseURI);
  let generation=0,paintId=0,job=null,doc=null,task=null,pageNo=1,factor=1,memoryKey='',unlockWith=null,lastWidth=0;
  function refreshTools(){
    prev.disabled=!doc||pageNo<=1;next.disabled=!doc||pageNo>=doc.numPages;
    number.disabled=!doc;number.value=pageNo;number.max=doc?.numPages||1;
    count.textContent='/ '+(doc?.numPages||'—');percent.textContent=Math.round(factor*100)+'%';
    minus.disabled=!doc||factor<=.5;plus.disabled=!doc||factor>=3;fit.disabled=!doc;
  }
  function refreshTrack(){
    if(!dialog.open)return;
    const file=core.getFiles()[core.getCurrent()];
    transport.hidden=!file||core.isPhoto(file);
    track.textContent=file?(file._streamTitle||document.getElementById('current-title')?.textContent||file.name):'';
    toggle.textContent=t(core.media.paused?12:13);
  }
  function go(value){
    if(!doc||!Number.isInteger(value))return refreshTools();
    pageNo=Math.max(1,Math.min(doc.numPages,value));surface.scrollTo(0,0);paint();
  }
  number.onchange=()=>go(number.valueAsNumber);
  number.onkeydown=e=>{if(e.key==='Enter'){go(number.valueAsNumber);number.blur();}};
  function changeZoom(delta){factor=Math.max(.5,Math.min(3,factor+delta));paint();}
  async function paint(){
    if(!doc)return;
    const id=++paintId, source=doc,at=pageNo;
    task?.cancel();task=null;refreshTools();
    try {
      const page=await source.getPage(at);
      if(id!==paintId)return;
      const natural=page.getViewport({scale:1});
      const width=Math.max(1,surface.clientWidth-24)*factor;
      const viewport=page.getViewport({scale:width/natural.width});
      const scale=Math.min(devicePixelRatio||1,2,8192/Math.max(viewport.width,viewport.height),Math.sqrt(6000000/(viewport.width*viewport.height)));
      const canvas=el('canvas');
      canvas.width=Math.max(1,Math.floor(viewport.width*scale));canvas.height=Math.max(1,Math.floor(viewport.height*scale));
      canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';
      canvas.setAttribute('aria-label',t(4)+' '+at+' / '+source.numPages);canvas.setAttribute('role','img');
      task=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[scale,0,0,scale,0,0]});
      await task.promise;if(id!==paintId)return;
      paper.replaceChildren(canvas);status.textContent='';task=null;
      try{sapiraStorage.setItem(memoryKey,String(at));}catch{}
      const content=await page.getTextContent();
      if(id===paintId){
        const text=el('p','pdf-accessible-text');text.textContent=content.items.map(i=>i.str).join(' ');paper.append(text);
      }
    } catch(error){if(id===paintId && error.name!=='RenderingCancelledException')status.textContent=t(14);}
  }
  function dispose(){
    generation++;paintId++;task?.cancel();task=null;doc=null;
    const previous=job;job=null;if(previous)previous.destroy().catch(()=>{});
    paper.replaceChildren();passwordForm.hidden=true;password.value='';unlockWith=null;
  }
  dialog.addEventListener('close',dispose);
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.target.matches('input,button')||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(pageNo+(e.key==='ArrowRight'?1:-1));}
  });
  passwordForm.onsubmit=e=>{e.preventDefault();if(!unlockWith)return;const value=password.value;password.value='';passwordForm.hidden=true;unlockWith(value);};
  async function open(file,titleText){
    if(dialog.open)return;
    const id=++generation;
    memoryKey='sapira.web.pdf.page:'+core.fileKey(file);
    let initial=1;
    try{initial=Number(sapiraStorage.getItem(memoryKey))||1;}catch{}
    title.textContent=titleText||file.name;title.title=file.name;
    pageNo=1;factor=1;status.textContent=t(8);
    for(const [b,key] of labels){b.title=t(key);b.setAttribute('aria-label',t(key));}
    fit.textContent=t(7);number.setAttribute('aria-label',t(4));password.setAttribute('aria-label',t(10));unlock.textContent=t(11);
    refreshTools();dialog.showModal();close.focus();refreshTrack();lastWidth=surface.clientWidth;
    try {
      const engine=await import(new URL('pdf.min.mjs',vendor).href);
      if(id!==generation)return;
      engine.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.min.mjs',vendor).href;
      const data=await file.arrayBuffer();if(id!==generation)return;
      job=engine.getDocument({data,isEvalSupported:false,useSystemFonts:true,cMapPacked:true,
        cMapUrl:new URL('cmaps/',vendor).href,standardFontDataUrl:new URL('standard_fonts/',vendor).href,
        wasmUrl:new URL('wasm/',vendor).href,iccUrl:new URL('iccs/',vendor).href});
      job.onPassword=callback=>{if(id!==generation)return;unlockWith=callback;passwordForm.hidden=false;status.textContent=t(10);password.focus();};
      const loaded=await job.promise;if(id!==generation)return;
      doc=loaded;passwordForm.hidden=true;go(initial);
    } catch{if(id===generation)status.textContent=t(9);}
  }
  const resize=()=>{if(dialog.open&&doc&&surface.clientWidth!==lastWidth){lastWidth=surface.clientWidth;paint();}};
  if(window.ResizeObserver)new ResizeObserver(resize).observe(surface);else window.addEventListener('resize',resize);
  for(const name of ['play','pause','loadedmetadata','emptied'])core.media.addEventListener(name,refreshTrack);
  document.addEventListener('sapira:playback-selection',()=>{if(dialog.open)queueMicrotask(refreshTrack);});
  window.sapiraPDF={open,actionLabel:()=>t(0)};
})();
