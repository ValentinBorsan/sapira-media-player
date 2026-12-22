/* Clip ranges are expressed in seconds of their original, local source. */
(() => {
  'use strict';
  function sliceAudio(parts, from, to) {
    let pos=0;
    const out=[];
    for (const clip of parts) {
      const length=clip.end-clip.start, a=Math.max(0,from-pos), b=Math.min(length,to-pos);
      if (b>a) out.push({...clip,start:clip.start+a,end:clip.start+b});
      pos+=length;
    }
    return out;
  }
  function timeline(parts) {
    let end=0;
    return parts.map((clip,i)=>{
      const length=clip.end-clip.start;
      const prev=i?parts[i-1].end-parts[i-1].start:0;
      const overlap=i && clip.transition!=='cut' ? (Number.isFinite(clip.trimOverlap)
        ? Math.min(clip.trimOverlap,length,prev) : Math.min(.6,length/2,prev/2)) : 0;
      const at=end-overlap;
      end=at+length;
      return {...clip,at,until:end,overlap};
    });
  }
  function wav(buffer,parts) {
    const rate=buffer.sampleRate, channels=buffer.numberOfChannels;
    const ranges=parts.map(p=>[Math.round(p.start*rate),Math.min(buffer.length,Math.round(p.end*rate))]);
    const size=ranges.reduce((n,[a,b])=>n+(b-a)*channels*2,0);
    if(size>0xffffffff-36) throw Error('WAV');
    const header=new DataView(new ArrayBuffer(44));
    const label=(i,s)=>[...s].forEach((c,j)=>header.setUint8(i+j,c.charCodeAt(0)));
    label(0,'RIFF');header.setUint32(4,36+size,true);label(8,'WAVE');label(12,'fmt ');
    header.setUint32(16,16,true);header.setUint16(20,1,true);header.setUint16(22,channels,true);
    header.setUint32(24,rate,true);header.setUint32(28,rate*channels*2,true);
    header.setUint16(32,channels*2,true);header.setUint16(34,16,true);label(36,'data');header.setUint32(40,size,true);
    const blocks=[header], planes=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
    for(const [a,b] of ranges) for(let start=a;start<b;start+=65536){
      const stop=Math.min(b,start+65536), pcm=new DataView(new ArrayBuffer((stop-start)*channels*2));
      let offset=0;
      for(let i=start;i<stop;i++)for(const samples of planes){
        const v=Math.max(-1,Math.min(1,samples[i]));
        pcm.setInt16(offset,Math.round(v*(v<0?32768:32767)),true);offset+=2;
      }
      blocks.push(pcm);
    }
    return new Blob(blocks,{type:'audio/wav'});
  }
  if(typeof document==='undefined'){module.exports={sliceAudio,timeline,wav};return;}
  const core=window.__sapiraCore;
  if(!core)return;
  const words={
    selection:['Selection','Selecție','Selezione'],clips:['Clips','Clipuri','Clip'],output:['Export','Export','Esporta'],
    play:['Play','Redă','Riproduci'],pause:['Pause','Pauză','Pausa'],
    position:['Playback position','Poziția de redare','Posizione di riproduzione'],
    markA:['Set start here','Marchează începutul aici','Segna qui l’inizio'],
    markB:['Set end here','Marchează sfârșitul aici','Segna qui la fine'],
    audio:['Audio editor','Editor audio','Editor audio'],video:['Video editor','Editor video','Editor video'],
    close:['Close','Închide','Chiudi'],keep:['Keep selection','Păstrează selecția','Mantieni selezione'],
    remove:['Remove selection','Elimină selecția','Elimina selezione'],undo:['Undo','Anulează editarea','Annulla modifica'],
    preview:['Preview edit','Ascultă editarea','Anteprima modifica'],join:['Preview join','Previzualizează îmbinarea','Anteprima giunzione'],
    export:['Export a copy','Exportă o copie','Esporta una copia'],save:['Download copy','Descarcă copia','Scarica copia'],
    add:['Add clip','Adaugă un clip','Aggiungi clip'],cut:['Cut','Tăietură directă','Stacco'],
    dissolve:['Dissolve','Dizolvare','Dissolvenza'],black:['Through black','Trecere prin negru','Passaggio al nero'],
    transition:['Transition into clip','Tranziție la intrarea în clip','Transizione in entrata'],
    loading:['Opening file…','Se deschide fișierul…','Apertura del file…'],error:['Could not process this file.','Fișierul nu a putut fi procesat.','Impossibile elaborare il file.'],
    unavailable:['Video export is unavailable in this browser.','Exportul video este indisponibil în acest browser.','Esportazione video non disponibile in questo browser.'],
    stop:['Stop','Oprește','Ferma'],earlier:['Move earlier','Mută înainte','Sposta prima'],later:['Move later','Mută după','Sposta dopo'],
    duration:['Edited duration','Durată după editare','Durata modificata'],ready:['Copy ready','Copia este gata','Copia pronta'],
    recording:['Exporting in real time. Keep this tab visible.','Export în timp real. Păstrează fila vizibilă.','Esportazione in tempo reale. Mantieni visibile la scheda.'],
    discard:['Discard these edits?','Renunți la aceste editări?','Scartare le modifiche?'], start:['Start','Început','Inizio'],end:['End','Sfârșit','Fine'],
    full:['Select a shorter interval.','Selectează un interval mai scurt.','Seleziona un intervallo più breve.']
  };
  const t=k=>words[k][({en:0,ro:1,it:2})[core.getLanguage()]??0];
  const el=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls||''});
  const dialog=el('dialog','local-editor');
  dialog.setAttribute('aria-labelledby','local-editor-heading');
  document.body.append(dialog);
  const title=el('h2');title.id='local-editor-heading';
  const actions=[];
  function button(key,action){
    const b=el('button');b.type='button';b.onclick=action;actions.push([b,key]);return b;
  }
  const header=el('header'),close=button('close',requestClose);header.append(title,close);
  const filename=el('p','edit-filename'),stage=el('canvas'),strip=el('div','edit-strip');
  stage.width=960;stage.height=220;stage.setAttribute('aria-hidden','true');
  const controls=el('div','edit-ranges'),rangeLabels=[];
  function range(key){
    const label=el('label'),name=el('span'),value=el('output'),input=el('input');input.type='range';input.step='.01';
    label.append(name,value,input);controls.append(label);rangeLabels.push([name,key]);return {input,value};
  }
  const a=range('start'),b=range('end'),duration=el('p','edit-duration'),buttons=el('div','edit-actions');
  const keep=button('keep',()=>edit(false)),remove=button('remove',()=>edit(true)),undo=button('undo',undoEdit);
  const preview=button('preview',()=>run(false)),exp=button('export',()=>run(true)),stop=button('stop',()=>job?.abort());
  const download=el('a','edit-download');download.hidden=true;
  const add=button('add',()=>picker.click()),picker=el('input');picker.type='file';picker.accept='video/*,.mkv,.mov,.webm';picker.hidden=true;
  const earlier=button('earlier',()=>move(-1)),later=button('later',()=>move(1)),transition=el('select');
  const clipTools=el('div','edit-actions');clipTools.append(add,earlier,later,transition);
  const status=el('p','edit-status');status.setAttribute('role','status');
  buttons.append(keep,remove,undo,preview,exp,stop,download);
  const waveform=el('div','edit-waveform'),line=el('i','edit-playhead');
  line.setAttribute('aria-hidden','true');waveform.append(stage,line);
  const transport=el('div','edit-transport'),play=button('play',toggleSong),seek=el('input'),clock=el('output');
  seek.type='range';seek.min=0;seek.step='.01';
  const marks=el('div','edit-actions');marks.append(button('markA',()=>mark(a)),button('markB',()=>mark(b)));
  transport.append(play,seek,clock,marks);
  let head=0, voice=null, origin=0, raf=0;
  function position(){return voice&&mode==='audio'?Math.min(total(),Math.max(head,head+ctx.currentTime-origin)):head;}
  function paintHead(){
    const at=position(),len=total();
    seek.max=len;seek.value=at;seek.setAttribute('aria-valuetext',stamp(at));clock.textContent=stamp(at);
    line.style.left=(len?100*at/len:0)+'%';play.textContent=t(voice?'pause':'play');
  }
  function pauseSong(){
    head=position();const previous=voice;voice=null;previous?.abort();cancelAnimationFrame(raf);
  }
  async function startSong(){
    if(!parts.length||job||head>=total())return;
    const controller=new AbortController();voice=controller;origin=ctx.currentTime;paintHead();
    try{
      await ctx.resume();if(voice!==controller)return;
      if(mode==='video'){
        clearScrubber();paintHead();
        await movie(head,total(),false,controller.signal,at=>{
          if(voice===controller){head=at;paintHead();}
        });
      }else{
      origin=ctx.currentTime+.05;
      function tick(){if(voice===controller){paintHead();raf=requestAnimationFrame(tick);}}
      tick();await listen(head,total(),controller.signal,origin);
      }
      if(voice===controller){head=total();voice=null;cancelAnimationFrame(raf);paintHead();}
    }catch{if(voice===controller){pauseSong();paintHead();status.textContent=t('error');}}
  }
  function toggleSong(){
    if(voice){pauseSong();paintHead();}
    else{if(head>=total()-.001)head=0;startSong();}
  }
  function jump(at){
    const playing=!!voice;pauseSong();head=Math.max(0,Math.min(at,total()));paintHead();if(playing)startSong();else if(mode==='video')scrubAt(head);
  }
  seek.oninput=()=>jump(+seek.value);
  function mark(field){field.input.value=position();rangeChanged({target:field.input});}
  const identity=el('div','edit-identity');identity.append(title,filename);header.prepend(identity);
  const monitor=el('div','edit-monitor');monitor.append(waveform,transport);
  const desk=el('div','edit-desk'),tools=el('div','edit-tools'),tabs=el('div','edit-tabs');
  const selection=el('section','edit-page'),clips=el('section','edit-page'),output=el('section','edit-page');
  const exportActions=el('div','edit-actions');exportActions.append(exp,download);
  selection.append(marks,controls,buttons);clips.append(strip,clipTools);output.append(duration,exportActions);
  const pages=[selection,clips,output],keys=['selection','clips','output'];
  const switches=pages.map((page,i)=>{
    page.id='edit-page-'+keys[i];
    const tab=button(keys[i],()=>switchPage(i));tab.setAttribute('aria-controls',page.id);
    tabs.append(tab);return tab;
  });
  function switchPage(index){
    pages.forEach((page,i)=>{page.hidden=i!==index;switches[i].setAttribute('aria-pressed',String(i===index));});
  }
  tools.append(tabs,...pages);desk.append(monitor,tools);
  const feedback=el('div','edit-feedback');feedback.append(status,stop);
  dialog.append(header,desk,feedback,picker);
  const Audio=window.AudioContext||window.webkitAudioContext;
  let mode='',ctx,buffer,parts=[],history=[],idx=0,job=null,session=0,lastJoin=null,saved='',loading=false;
  const urls=new Set();
  const total=()=>timeline(parts).at(-1)?.until||0;
  const stamp=v=>Math.floor(v/60)+':'+(v%60).toFixed(2).padStart(5,'0');
  const current=()=>core.getFiles()[core.getCurrent()];
  function ask(){return !history.length||confirm(t('discard'));}
  function requestClose(){if(ask())dialog.close();}
  dialog.oncancel=e=>{if(!ask())e.preventDefault();};
  dialog.onkeydown=e=>e.stopPropagation();
  function clearCopy(){if(saved)URL.revokeObjectURL(saved);saved='';download.hidden=true;download.removeAttribute('href');}
  dialog.onclose=()=>{
    pauseSong();head=0;session++;job?.abort();job=null;clearCopy();for(const url of urls)URL.revokeObjectURL(url);urls.clear();
    clearScrubber();if(ctx)ctx.close().catch(()=>{});ctx=null;buffer=null;parts=[];history=[];strip.replaceChildren();loading=false;
  };
  function sourceKind(file){
    if(!(file instanceof Blob)||core.isPhoto(file))return '';
    return core.media.videoWidth||file.type.startsWith('video/')||core.getFileFormat(file)?.kind==='video'?'video':'audio';
  }
  function mime(){
    if(!window.MediaRecorder||!stage.captureStream||!Audio)return '';
    return ['video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(x=>MediaRecorder.isTypeSupported(x))||'';
  }
  function checkpoint(){history.push({parts:parts.slice(),idx,lastJoin,head:position()});if(history.length>30)history.shift();clearCopy();status.textContent='';}
  function undoEdit(){const old=history.pop();if(!old)return;const playing=!!voice;pauseSong();({parts,idx,lastJoin,head}=old);clearCopy();status.textContent='';render();if(playing)startSong();}
  function move(delta){const next=idx+delta;if(next<0||next>=parts.length)return;checkpoint();const playing=!!voice;pauseSong();[parts[idx],parts[next]]=[parts[next],parts[idx]];idx=next;head=timeline(parts)[idx].at;render();if(playing)startSong();}
  function selectRange(start,end){
    const low=0,high=total();
    for(const field of [a,b]){field.input.min=low;field.input.max=high;field.input.step='any';}
    a.input.value=start??low;b.input.value=end??high;rangeChanged();
  }
  let scrubber=null, dragging=null;
  function clearScrubber(){if(scrubber){release(scrubber);scrubber=null;}}
  function scrubAt(at){
    const cuts=timeline(parts),clip=cuts.filter(c=>c.at<=at).at(-1);
    if(clip)scrub(Math.min(clip.end,clip.start+at-clip.at),clip);
  }
  function scrub(time,clip){if(!clip||job||mode!=='video')return;
    if(!scrubber||scrubber.src!==clip.url){
      clearScrubber();const v=el('video');scrubber=v;v.muted=true;v.playsInline=true;v.preload='auto';
      v.onseeked=v.onloadeddata=()=>{if(v===scrubber&&dialog.open&&!job&&v.readyState>=2){
        const g=stage.getContext('2d');g.fillStyle='black';g.fillRect(0,0,stage.width,stage.height);draw(g,v);
      }};
      v.src=clip.url;
    }
    scrubber.currentTime=time;
  }
  stage.onpointerdown=e=>{
    if(mode!=='audio'||job||!buffer)return;
    const rect=stage.getBoundingClientRect(),at=(e.clientX-rect.left)/rect.width*total();
    const tolerance=12/rect.width*total();
    if(Math.min(Math.abs(at-a.input.value),Math.abs(at-b.input.value))>tolerance){
      jump(at);return;
    }
    dragging=Math.abs(at-a.input.value)<Math.abs(at-b.input.value)?a:b;
    stage.setPointerCapture(e.pointerId);stage.onpointermove(e);
  };
  stage.onpointermove=e=>{
    if(!dragging)return;
    const rect=stage.getBoundingClientRect();dragging.input.value=(e.clientX-rect.left)/rect.width*total();
    rangeChanged({target:dragging.input});
  };
  stage.onlostpointercapture=()=>{dragging=null;};
  function rangeChanged(event){
    if(+a.input.value>+b.input.value){if(event?.target===a.input)b.input.value=a.input.value;else a.input.value=b.input.value;}
    a.value.textContent=stamp(+a.input.value);b.value.textContent=stamp(+b.input.value);
    const len=+b.input.value- +a.input.value;
    keep.disabled=remove.disabled=loading||!!job||len<.01;
    if(mode==='audio'&&buffer)wave();
    if(mode==='video'&&event&&!voice)scrubAt(+event.target.value);
  }
  a.input.oninput=b.input.oninput=rangeChanged;
  function edit(del){
    const start=+a.input.value,end=+b.input.value;if(end<=start)return;
    const clip=parts[idx],len=total(),playing=!!voice;
    if(mode==='audio'){
      const list=del?[...sliceAudio(parts,0,start),...sliceAudio(parts,end,len)]:sliceAudio(parts,start,end);
      if(!list.length){status.textContent=t('full');return;}
      checkpoint();pauseSong();
      head=del?(head<=start?head:head<end?start:head-(end-start)):Math.max(0,Math.min(end-start,head-start));
      parts=list;lastJoin=del?start:null;
    }else{
      const cuts=timeline(parts);
      function segment(lo,hi){
        return cuts.flatMap(c=>{
          const left=Math.max(c.at,lo),right=Math.min(c.until,hi);
          if(right-left<.005)return [];
          const {at,until,overlap,...source}=c;
          return [{...source,start:c.start+left-at,end:c.start+right-at,trimOverlap:Math.max(0,Math.min(right,at+overlap)-left)}];
        });
      }
      const left=del?segment(0,start):[],right=del?segment(end,len):segment(start,end);
      if(right.length)right[0].transition='cut';
      const list=[...left,...right];
      if(!list.length){status.textContent=t('full');return;}
      checkpoint();pauseSong();
      head=del?(head<=start?head:head<end?start:head-(end-start)):Math.max(0,head-start);
      parts=list;idx=Math.min(parts.length-1,left.length);head=Math.min(head,total());
      lastJoin=del?(timeline(parts)[idx]?.at??0):null;
    }
    render();if(playing)startSong();
  }
  function wave(){
    const g=stage.getContext('2d'),w=stage.width,h=stage.height,data=buffer.getChannelData(0),len=total();
    g.clearRect(0,0,w,h);g.fillStyle=getComputedStyle(dialog).getPropertyValue('--accent').trim()||'#a9c5ff';
    let pos=0;
    for(const clip of parts){
      const right=pos+clip.end-clip.start;
      for(let x=Math.round(pos/len*w);x<Math.round(right/len*w);x++){
        const frame=Math.max(0,Math.floor((clip.start+x/w*len-pos)*buffer.sampleRate));
        let peak=0;for(let j=0;j<20;j++)peak=Math.max(peak,Math.abs(data[frame+Math.floor(j/20*len/w*buffer.sampleRate)]||0));
        g.fillRect(x,(1-peak)*h/2,1,Math.max(1,peak*h));
      }pos=right;
    }
    g.globalAlpha=.18;g.fillRect(+a.input.value/len*w,0,(+b.input.value- +a.input.value)/len*w,h);g.globalAlpha=1;
    for(const field of [a,b]){const x=Math.max(0,Math.min(w-4,+field.input.value/len*w));g.fillRect(x,0,4,h);g.fillRect(Math.max(0,Math.min(w-14,x-5)),0,14,15);}
  }
  function draw(g,v,alpha=1){
    const {width:w,height:h}=g.canvas,sw=v.videoWidth||v.width,sh=v.videoHeight||v.height,scale=Math.min(w/sw,h/sh);
    g.globalAlpha=alpha;g.drawImage(v,(w-sw*scale)/2,(h-sh*scale)/2,sw*scale,sh*scale);g.globalAlpha=1;
  }
  function render(start,end){
    if(!parts.length)return;
    clearScrubber();
    const video=mode==='video';
    transport.hidden=false;line.hidden=video;seek.setAttribute('aria-label',t('position'));paintHead();
    strip.hidden=clipTools.hidden=!video;strip.replaceChildren();
    if(video){
      parts.forEach((clip,i)=>{
        const btn=el('button'),img=el('img');img.src=clip.thumb;img.alt='';
        const label=el('span');label.textContent=(i+1)+' · '+clip.name;
        btn.append(img,label);btn.setAttribute('aria-pressed',String(i===idx));btn.onclick=()=>{const playing=!!voice;pauseSong();idx=i;head=timeline(parts)[i].at;render();if(playing)startSong();};strip.append(btn);
      });
      const clip=parts[idx],g=stage.getContext('2d');g.fillStyle='black';g.fillRect(0,0,stage.width,stage.height);draw(g,clip.poster);
      transition.value=clip.transition;transition.disabled=idx===0;earlier.disabled=idx===0;later.disabled=idx===parts.length-1;
    }
    filename.textContent=parts[idx].name;duration.textContent=t('duration')+' · '+stamp(total());
    const activeCut=video?timeline(parts)[idx]:null;
    selectRange(start??activeCut?.at,end??activeCut?.until);if(video&&!voice)scrubAt(head);undo.disabled=!history.length;
    preview.textContent=t(video||lastJoin!==null?'join':'preview');exp.disabled=video&&!mime();
    if(exp.disabled)status.textContent=t('unavailable');
  }
  function mediaReady(v,event,action,signal){
    return new Promise((resolve,reject)=>{
      const done=err=>{clearTimeout(timer);v.removeEventListener(event,ok);v.removeEventListener('error',bad);signal.removeEventListener('abort',bad);err?reject(err):resolve();};
      const ok=()=>done(),bad=()=>done(Error('media')),timer=setTimeout(bad,15000);
      v.addEventListener(event,ok);v.addEventListener('error',bad);signal.addEventListener('abort',bad);
      if(signal.aborted)bad();else try{action();}catch(e){done(e);}
    });
  }
  async function videoElement(url,signal){
    const v=el('video');v.playsInline=true;v.preload='auto';v.disableRemotePlayback=true;
    if(!/^blob:/i.test(url))v.crossOrigin='anonymous';
    try{await mediaReady(v,'loadeddata',()=>{v.src=url;v.load();},signal);return v;}
    catch(e){release(v);throw e;}
  }
  function release(v){v.pause();v.removeAttribute('src');v.load();}
  async function videoClip(file,signal){
    const url=file.sapiraUrl||URL.createObjectURL(file);if(!file.sapiraUrl)urls.add(url);
    const v=await videoElement(url,signal);
    try{
      if(!Number.isFinite(v.duration)||!v.videoWidth)throw Error('duration');
      const poster=el('canvas');poster.width=320;poster.height=Math.max(1,Math.round(320*v.videoHeight/v.videoWidth));
      poster.getContext('2d').drawImage(v,0,0,poster.width,poster.height);
      let thumb='';try{thumb=poster.toDataURL('image/jpeg',.65);}catch{}
      return {url,name:file.name,start:0,end:v.duration,w:v.videoWidth,h:v.videoHeight,thumb,poster,transition:'cut'};
    }finally{release(v);}
  }
  async function open(){
    const file=current(),kind=sourceKind(file);if(!kind||dialog.open)return;
    const generation=++session;mode=kind;idx=0;head=0;history=[];parts=[];lastJoin=null;loading=true;transport.hidden=line.hidden=true;
    const loop=core.getLoop(),controller=new AbortController();job=controller;
    title.textContent=t(kind);filename.textContent=file.name;status.textContent=t('loading');duration.textContent='';
    for(const [node,key] of actions)node.textContent=t(key);
    for(const [node,key] of rangeLabels)node.textContent=t(key);
    transition.setAttribute('aria-label',t('transition'));transition.replaceChildren();
    for(const key of ['cut','dissolve','black'])transition.add(new Option(t(key),key));
    tools.hidden=true;stop.hidden=true;switches[1].hidden=kind!=='video';switchPage(0);
    dialog.dataset.kind=kind;stage.width=960;stage.height=kind==='audio'?200:540;
    for(const box of [controls,buttons,clipTools,strip])box.hidden=true;
    dialog.showModal();core.media.pause();
    try{
      ctx=new Audio();await ctx.resume();if(generation!==session)return;
      if(kind==='audio'){
        const data=await file.arrayBuffer();if(generation!==session)return;
        const decoded=await ctx.decodeAudioData(data);if(generation!==session)return;
        buffer=decoded;parts=[{name:file.name,start:0,end:buffer.duration,transition:'cut'}];
      }else{
        const clip=await videoClip(file,controller.signal);if(generation!==session)return;parts=[clip];
      }
      job=null;loading=false;tools.hidden=false;status.textContent='';controls.hidden=buttons.hidden=false;stop.hidden=true;
      const paired=Number.isFinite(loop.a)&&Number.isFinite(loop.b)&&loop.a>=0&&loop.a<loop.b&&loop.b<=total();
      render(paired?loop.a:undefined,paired?loop.b:undefined);
    }catch{if(generation===session){job=null;loading=false;status.textContent=t('error');}}
  }
  transition.onchange=()=>{checkpoint();const playing=!!voice;pauseSong();parts[idx]={...parts[idx],transition:transition.value,trimOverlap:undefined};head=Math.min(head,total());render();if(playing)startSong();};
  picker.onchange=async()=>{
    const [file]=picker.files;picker.value='';if(!file||job)return;
    pauseSong();paintHead();const gen=session,ctl=new AbortController();job=ctl;lock(true);
    try{const clip=await videoClip(file,ctl.signal);if(gen!==session||ctl.signal.aborted)return;checkpoint();parts.push(clip);idx=parts.length-1;head=timeline(parts)[idx].at;}
    catch{if(gen===session&&!ctl.signal.aborted)status.textContent=t('error');}
    finally{if(gen===session){job=null;lock(false);render();}}
  };
  function lock(on){
    for(const area of [transport,tools])for(const n of area.querySelectorAll('input,select,button'))n.disabled=on;
    stop.disabled=false;stop.hidden=!on;
  }
  function listen(from,to,signal,start=ctx.currentTime+.05){
    const nodes=[];
    let when=start;
    for(const clip of sliceAudio(parts,from,to)){
      const n=ctx.createBufferSource();n.buffer=buffer;n.connect(ctx.destination);
      n.start(when,clip.start,clip.end-clip.start);when+=clip.end-clip.start;nodes.push(n);
    }
    return new Promise(resolve=>{
      const done=()=>{for(const n of nodes){try{n.stop();}catch{}n.disconnect();}resolve();};
      if(signal.aborted||!nodes.length)done();else{signal.addEventListener('abort',done,{once:true});nodes.at(-1).onended=()=>{signal.removeEventListener('abort',done);nodes.at(-1).onended=null;done();};}
    });
  }
  async function movie(from,to,record,signal,onFrame){
    const cuts=timeline(parts).filter(c=>c.until>from&&c.at<to),players=[];
    const context=ctx, mix=context.createMediaStreamDestination(),g=stage.getContext('2d');
    const master=context.createGain();master.connect(record?mix:context.destination);
    let stream,recorder,finished,encodingError,raf=0,abortFrame;
    try{
      for(const clip of cuts){
        const video=await videoElement(clip.url,signal),gain=context.createGain();
        const frame=el('canvas'),ratio=Math.min(1,1280/Math.max(clip.w,clip.h));
        frame.width=Math.max(1,Math.round(clip.w*ratio));frame.height=Math.max(1,Math.round(clip.h*ratio));
        const p={clip,video,gain,frame,pixels:frame.getContext('2d'),started:false};players.push(p);
        const offset=clip.start+Math.max(0,from-clip.at);
        if(Math.abs(video.currentTime-offset)>.001)await mediaReady(video,'seeked',()=>{video.currentTime=offset;},signal);
        p.source=context.createMediaElementSource(video);p.source.connect(gain);gain.connect(master);gain.gain.value=0;
      }
      if(signal.aborted)throw Error('abort');
      const first=parts[0],scale=Math.min(1,1280/Math.max(first.w,first.h));
      stage.width=Math.max(2,2*Math.round(first.w*scale/2));stage.height=Math.max(2,2*Math.round(first.h*scale/2));
      draw(g,players[0].video);
      if(record){
        stream=stage.captureStream(30);for(const track of mix.stream.getAudioTracks())stream.addTrack(track);
        recorder=new MediaRecorder(stream,{mimeType:mime()});
        const chunks=[];
        finished=new Promise(resolve=>{
          recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
          recorder.onerror=()=>{encodingError=true;};
          recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));
        });
        recorder.start(500);
      }
      await new Promise((resolve,reject)=>{
        abortFrame=()=>reject(Error('abort'));signal.addEventListener('abort',abortFrame,{once:true});
        const origin=performance.now();
        function frame(){
          try{
            if(signal.aborted||encodingError||document.hidden)throw Error('interrupted');
            const now=from+(performance.now()-origin)/1000;
            if(now>=to-.001){resolve();return;}
            onFrame?.(now);
            g.globalAlpha=1;g.fillStyle='black';g.fillRect(0,0,stage.width,stage.height);
            for(let i=0;i<players.length;i++){
              const p=players[i],c=p.clip,v=p.video;
              if(now<c.at)continue;
              if(now>=c.until-.001){if(!v.paused)v.pause();continue;}
              if(!p.started){p.started=true;v.play().catch(reject);}
              if(v.error)throw Error('playback');
              const expected=c.start+now-c.at;
              if(!v.seeking && Math.abs(v.currentTime-expected)>.25)v.currentTime=expected;
              const incoming=c.overlap?Math.min(1,(now-c.at)/c.overlap):1;
              const next=players[i+1]?.clip;
              const outgoing=next?.overlap?Math.min(1,Math.max(0,(c.until-now)/next.overlap)):1;
              const opacity=c.transition==='black'?Math.max(0,2*incoming-1):incoming;
              const fade=next?.transition==='black'?Math.max(0,2*outgoing-1):1;
              p.pixels.drawImage(v,0,0,p.frame.width,p.frame.height);
              draw(g,p.frame,opacity*fade);p.gain.gain.value=incoming*outgoing;
            }
            if(record)status.textContent=t('recording')+' '+Math.floor(100*(now-from)/(to-from))+'%';
            raf=requestAnimationFrame(frame);
          }catch(e){reject(e);}
        }
        frame();
      });
      if(recorder){recorder.stop();const blob=await finished;if(!blob.size||encodingError)throw Error('encode');return blob;}
    }finally{
      cancelAnimationFrame(raf);if(abortFrame)signal.removeEventListener('abort',abortFrame);
      if(recorder&&recorder.state!=='inactive')recorder.stop();
      for(const p of players){release(p.video);p.source?.disconnect();p.gain.disconnect();}
      for(const track of new Set([...(stream?.getTracks()||[]),...mix.stream.getTracks()]))track.stop();
      master.disconnect();
    }
  }
  async function run(record){
    if(job||!parts.length)return;
    const generation=session,controller=new AbortController(),signal=controller.signal;
    const start=+a.input.value,end=+b.input.value;
    pauseSong();clearScrubber();paintHead();job=controller;lock(true);status.textContent='';core.media.pause();
    try{
      await ctx.resume();if(signal.aborted)return;
      let blob;
      if(mode==='audio'){
        if(record)blob=wav(buffer,parts);
        else if(lastJoin!==null)await listen(Math.max(0,lastJoin-2),Math.min(total(),lastJoin+2),signal);
        else await listen(start,end,signal);
      }else{
        const times=timeline(parts),at=lastJoin??times[idx||Math.min(1,parts.length-1)].at;
        const from=record?0:parts.length===1&&lastJoin===null?start:Math.max(0,at-2);
        const to=record?total():parts.length===1&&lastJoin===null?Math.min(total(),end,from+5):Math.min(total(),at+3);
        blob=await movie(from,to,record,signal);
      }
      if(blob&&!signal.aborted&&generation===session){
        clearCopy();saved=URL.createObjectURL(blob);download.href=saved;
        download.download=parts[0].name.replace(/\.[^.]+$/,'')+'-sapira.'+(mode==='audio'?'wav':blob.type.includes('mp4')?'mp4':'webm');
        download.textContent=t('save');download.hidden=false;status.textContent=t('ready');download.focus();
      }
    }catch{if(generation===session&&!signal.aborted)status.textContent=t('error');}
    finally{if(generation===session){job=null;lock(false);render(start,end);}}
  }
  const visibility=()=>{if(document.hidden&&dialog.open&&job&&!loading){job.abort();status.textContent=t('stop');}};
  document.addEventListener('visibilitychange',visibility);
  window.sapiraEditors={open,label:kind=>t(kind)};
  const launchers=[];
  for(const [selector,kind] of [['#sapira-cinema .cinema-head','video'],['#sapira-audio-lab .lab-top','audio']]){
    const head=document.querySelector(selector);if(!head)continue;
    const trigger=el('button','secondary edit-entry');trigger.type='button';trigger.onclick=open;
    head.after(trigger);launchers.push({trigger,kind});
  }
  function refresh(){for(const {trigger,kind} of launchers){trigger.textContent=t(kind);trigger.hidden=sourceKind(current())!==kind;}}
  for(const e of ['sapira:lang','sapira:playback-selection'])document.addEventListener(e,refresh);
  core.media.addEventListener('loadedmetadata',refresh);refresh();
})();
