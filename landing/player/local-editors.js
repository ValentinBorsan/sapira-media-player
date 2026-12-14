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
  function createSapiraLocalEditors(host){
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
  const t=k=>words[k][({en:0,ro:1,it:2})[host.getLanguage()]??0];
  const el=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls||''});
  const dialog=el('dialog','local-editor');
  dialog.setAttribute('aria-labelledby','local-editor-heading');
  document.body.append(dialog);
  const title=el('h2');title.id='local-editor-heading';
  const actions=[];
  function button(key,action){
    const b=el('button');b.type='button';b.dataset.action=key;b.onclick=action;actions.push([b,key]);return b;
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
  line.setAttribute('aria-hidden','true');
  const waveHud=el('div','edit-wave-hud');
  const deltaBadge=el('span','edit-delta');
  const zoomWrap=el('div','edit-zoom');
  const zoomOutBtn=el('button');zoomOutBtn.type='button';zoomOutBtn.textContent='−';zoomOutBtn.dataset.action='zoom';
  const zoomResetBtn=el('button');zoomResetBtn.type='button';zoomResetBtn.textContent='1×';zoomResetBtn.dataset.action='zoom';
  const zoomInBtn=el('button');zoomInBtn.type='button';zoomInBtn.textContent='+';zoomInBtn.dataset.action='zoom';
  zoomWrap.append(zoomOutBtn,zoomResetBtn,zoomInBtn);
  waveHud.append(deltaBadge,zoomWrap);
  waveform.append(stage,line,waveHud);
  const transport=el('div','edit-transport'),play=button('play',toggleSong),seek=el('input'),clock=el('output');
  seek.type='range';seek.min=0;seek.step='.01';
  const marks=el('div','edit-actions');marks.append(button('markA',()=>mark(a)),button('markB',()=>mark(b)));
  transport.append(play,seek,clock,marks);
  let head=0, voice=null, origin=0, raf=0, zoom=1, viewStart=0;
  const viewSpan=()=>{const len=total();return len?len/zoom:0;};
  function clampView(){const len=total(),span=viewSpan();viewStart=Math.max(0,Math.min(Math.max(0,len-span),viewStart));}
  function setZoom(next,anchor){
    const len=total();if(!len)return;
    const prevSpan=viewSpan();
    const pivot=anchor??position();
    const ratio=prevSpan?Math.max(0,Math.min(1,(pivot-viewStart)/prevSpan)):0.5;
    zoom=Math.max(1,Math.min(16,next));
    const nextSpan=viewSpan();
    viewStart=pivot-ratio*nextSpan;
    clampView();
    zoomResetBtn.textContent=(zoom===Math.round(zoom)?zoom:zoom.toFixed(1))+'×';
    zoomOutBtn.disabled=zoom<=1.01;
    zoomInBtn.disabled=zoom>=15.99;
    if(mode==='audio'&&buffer)wave();
    paintHead();
  }
  zoomOutBtn.onclick=()=>setZoom(zoom/1.6);
  zoomInBtn.onclick=()=>setZoom(zoom*1.6);
  zoomResetBtn.onclick=()=>setZoom(1,0);
  function position(){return voice&&mode==='audio'?Math.min(total(),Math.max(head,head+ctx.currentTime-origin)):head;}
  function paintHead(){
    const at=position(),len=total(),span=viewSpan();
    seek.max=len;seek.value=at;seek.setAttribute('aria-valuetext',stamp(at));clock.textContent=stamp(at);
    if(mode==='audio'&&span>0){
      const pct=100*(at-viewStart)/span;
      line.style.left=pct+'%';
      line.style.opacity=pct>=0&&pct<=100?'1':'0';
    }else{
      line.style.left=(len?100*at/len:0)+'%';
      line.style.opacity='1';
    }
    play.textContent=(voice?'❚❚ ':'▶ ')+t(voice?'pause':'play');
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
  function ask(){return !history.length||confirm(t('discard'));}
  function requestClose(){if(ask())dialog.close();}
  dialog.oncancel=e=>{if(!ask())e.preventDefault();};
  dialog.onkeydown=e=>e.stopPropagation();
  function clearCopy(){if(saved)URL.revokeObjectURL(saved);saved='';download.hidden=true;download.removeAttribute('href');}
  dialog.onclose=()=>{
    pauseSong();head=0;zoom=1;viewStart=0;session++;job?.abort();job=null;clearCopy();for(const url of urls)URL.revokeObjectURL(url);urls.clear();
    clearScrubber();if(ctx)ctx.close().catch(()=>{});ctx=null;buffer=null;parts=[];history=[];strip.replaceChildren();loading=false;
  };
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
      clearScrubber();const v=el('video');scrubber=v;v.crossOrigin='anonymous';v.muted=true;v.playsInline=true;v.preload='auto';
      v.onseeked=v.onloadeddata=()=>{if(v===scrubber&&dialog.open&&!job&&v.readyState>=2){
        const g=stage.getContext('2d');g.fillStyle='black';g.fillRect(0,0,stage.width,stage.height);draw(g,v);
      }};
      v.src=clip.url;
    }
    scrubber.currentTime=time;
  }
  function timeAtClientX(clientX){
    const rect=stage.getBoundingClientRect();
    const frac=rect.width?Math.max(0,Math.min(1,(clientX-rect.left)/rect.width)):0;
    return viewStart+frac*viewSpan();
  }
  stage.onpointerdown=e=>{
    if(mode!=='audio'||job||!buffer)return;
    const rect=stage.getBoundingClientRect(),at=timeAtClientX(e.clientX);
    const tolerance=12/Math.max(1,rect.width)*viewSpan();
    if(Math.min(Math.abs(at-a.input.value),Math.abs(at-b.input.value))>tolerance){
      jump(at);return;
    }
    dragging=Math.abs(at-a.input.value)<Math.abs(at-b.input.value)?a:b;
    stage.setPointerCapture(e.pointerId);stage.onpointermove(e);
  };
  stage.onpointermove=e=>{
    if(!dragging)return;
    dragging.input.value=timeAtClientX(e.clientX);
    rangeChanged({target:dragging.input});
  };
  stage.onlostpointercapture=()=>{dragging=null;};
  stage.addEventListener('wheel',e=>{
    if(mode!=='audio'||!buffer||!total())return;
    if(Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.shiftKey){
      if(zoom<=1.01)return;
      e.preventDefault();
      const delta=e.deltaX||e.deltaY;
      viewStart+=delta/420*viewSpan();
      clampView();wave();paintHead();
      return;
    }
    e.preventDefault();
    const factor=e.deltaY<0?1.25:0.8;
    setZoom(zoom*factor,timeAtClientX(e.clientX));
  },{passive:false});
  function rangeChanged(event){
    if(+a.input.value>+b.input.value){if(event?.target===a.input)b.input.value=a.input.value;else a.input.value=b.input.value;}
    a.value.textContent=stamp(+a.input.value);b.value.textContent=stamp(+b.input.value);
    const len=+b.input.value- +a.input.value;
    deltaBadge.textContent='Δ '+stamp(Math.max(0,len));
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
    g.clearRect(0,0,w,h);
    clampView();
    const span=viewSpan()||len;
    const v0=viewStart,v1=v0+span;
    const accent=getComputedStyle(dialog).getPropertyValue('--accent').trim()||'#abc9ff';
    const rulerH=24;
    const bodyTop=rulerH;
    const bodyH=h-bodyTop;
    const stereo=buffer.numberOfChannels>=2;
    const rightData=stereo?buffer.getChannelData(1):null;

    // Top time ruler strip across visible window [v0, v1]
    g.fillStyle='rgba(255,255,255,0.03)';
    g.fillRect(0,0,w,rulerH);
    g.fillStyle='rgba(255,255,255,0.1)';
    g.fillRect(0,rulerH-1,w,1);
    const stepCandidates=[0.2,0.5,1,2,5,10,15,30,60,120,300,600];
    const idealStep=span/10;
    const step=stepCandidates.find(s=>s>=idealStep)||600;
    const firstTick=Math.ceil(v0/step)*step;
    g.font='500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.textAlign='left';g.textBaseline='top';
    for(let sec=firstTick;sec<=v1+0.0001;sec+=step){
      const x=Math.round((sec-v0)/span*w);
      g.fillStyle='rgba(255,255,255,0.22)';
      g.fillRect(x,rulerH-6,1,6);
      g.fillStyle='rgba(255,255,255,0.035)';
      g.fillRect(x,bodyTop,1,bodyH);
      if(x<w-44){
        const mins=Math.floor(sec/60),rem=sec%60;
        const label=step<1?mins+':'+rem.toFixed(1).padStart(4,'0'):mins+':'+String(Math.floor(rem)).padStart(2,'0');
        g.fillStyle='rgba(210,220,245,0.58)';
        g.fillText(label,x+4,6);
      }
    }

    // Channel lanes helper
    const lanes=stereo
      ? [{samples:data,top:bodyTop,height:bodyH/2,label:'L'},{samples:rightData,top:bodyTop+bodyH/2,height:bodyH/2,label:'R'}]
      : [{samples:data,top:bodyTop,height:bodyH,label:'M'}];

    if(stereo){
      g.fillStyle='rgba(255,255,255,0.1)';
      g.fillRect(0,Math.round(bodyTop+bodyH/2),w,1);
    }

    for(const lane of lanes){
      const midY=lane.top+lane.height/2;
      const maxAmp=lane.height*0.44;
      // Zero-crossing center hairline & -6dB reference lines
      g.fillStyle='rgba(255,255,255,0.07)';
      g.fillRect(0,Math.round(midY),w,1);
      g.fillStyle='rgba(255,255,255,0.025)';
      g.fillRect(0,Math.round(midY-maxAmp*0.5),w,1);
      g.fillRect(0,Math.round(midY+maxAmp*0.5),w,1);

      const grad=g.createLinearGradient(0,lane.top,0,lane.top+lane.height);
      grad.addColorStop(0,'rgba(255,255,255,0.92)');
      grad.addColorStop(0.5,accent);
      grad.addColorStop(1,'rgba(255,255,255,0.88)');
      g.fillStyle=grad;

      let pos=0;
      for(const clip of parts){
        const right=pos+clip.end-clip.start;
        if(right>v0&&pos<v1){
          const visLeft=Math.max(pos,v0),visRight=Math.min(right,v1);
          const x0=Math.max(0,Math.floor((visLeft-v0)/span*w));
          const x1=Math.min(w,Math.ceil((visRight-v0)/span*w));
          const samplesPerPx=Math.max(1,Math.floor(span/w*buffer.sampleRate));
          for(let x=x0;x<x1;x+=2){
            const tAtX=v0+x/w*span;
            const frame=Math.max(0,Math.floor((clip.start+tAtX-pos)*buffer.sampleRate));
            let hi=0,lo=0;
            for(let j=0;j<20;j++){
              const v=lane.samples[frame+Math.floor(j/20*samplesPerPx)]||0;
              if(v>hi)hi=v;
              if(v<lo)lo=v;
            }
            const topY=midY-hi*maxAmp;
            const botY=midY-lo*maxAmp;
            g.fillRect(x,topY,1.5,Math.max(1.5,botY-topY));
          }
        }
        pos=right;
      }

      // Channel badge (L / R / M)
      g.fillStyle='rgba(6,9,19,0.74)';
      g.fillRect(8,lane.top+8,20,18);
      g.fillStyle='rgba(210,225,255,0.78)';
      g.font='600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textAlign='center';g.textBaseline='middle';
      g.fillText(lane.label,18,lane.top+17.5);

      // Subtle dB scale along right edge
      g.fillStyle='rgba(180,194,225,0.36)';
      g.font='500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textAlign='right';g.textBaseline='middle';
      g.fillText('0 dB',w-8,lane.top+12);
      g.fillText('-6',w-8,midY-maxAmp*0.5);
      g.fillText('-∞',w-8,midY);
      g.fillText('-6',w-8,midY+maxAmp*0.5);
    }

    const selA=(+a.input.value-v0)/span*w;
    const selB=(+b.input.value-v0)/span*w;
    // Dim unselected regions
    g.fillStyle='rgba(4,6,14,0.56)';
    if(selA>0)g.fillRect(0,bodyTop,Math.min(w,selA),bodyH);
    if(selB<w)g.fillRect(Math.max(0,selB),bodyTop,w-Math.max(0,selB),bodyH);
    // Selection wash
    const washL=Math.max(0,selA),washR=Math.min(w,selB);
    if(washR>washL){g.fillStyle=accent;g.globalAlpha=.13;g.fillRect(washL,bodyTop,washR-washL,bodyH);g.globalAlpha=1;}
    // Crisp A / B markers
    for(const [field,tag] of [[a,'A'],[b,'B']]){
      const rawX=(+field.input.value-v0)/span*w;
      if(rawX<-10||rawX>w+10)continue;
      const x=Math.max(1,Math.min(w-2,rawX));
      g.fillStyle=accent;
      g.fillRect(x-1,bodyTop,2,bodyH);
      const pillX=Math.max(4,Math.min(w-24,x-10));
      g.beginPath();
      if(g.roundRect)g.roundRect(pillX,bodyTop+4,20,18,5);else g.rect(pillX,bodyTop+4,20,18);
      g.fill();
      g.fillStyle='#060913';
      g.font='700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      g.textAlign='center';g.textBaseline='middle';
      g.fillText(tag,pillX+10,bodyTop+13.5);
    }
  }
  function draw(g,v,alpha=1){
    const {width:w,height:h}=g.canvas,sw=v.videoWidth||v.width,sh=v.videoHeight||v.height,scale=Math.min(w/sw,h/sh);
    g.globalAlpha=alpha;g.drawImage(v,(w-sw*scale)/2,(h-sh*scale)/2,sw*scale,sh*scale);g.globalAlpha=1;
  }
  function render(start,end){
    if(!parts.length)return;
    clearScrubber();
    const video=mode==='video';
    transport.hidden=false;line.hidden=video;waveHud.hidden=video;seek.setAttribute('aria-label',t('position'));paintHead();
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
    const v=el('video');v.crossOrigin='anonymous';v.playsInline=true;v.preload='auto';v.disableRemotePlayback=true;
    try{await mediaReady(v,'loadeddata',()=>{v.src=url;v.load();},signal);return v;}
    catch(e){release(v);throw e;}
  }
  function release(v){v.pause();v.removeAttribute('src');v.load();}
  async function videoClip(source,signal){
    const isBlob=source instanceof Blob;
    const url=isBlob?URL.createObjectURL(source):source.url;
    if(isBlob)urls.add(url);
    const v=await videoElement(url,signal);
    try{
      if(!Number.isFinite(v.duration)||!v.videoWidth)throw Error('duration');
      const poster=el('canvas');poster.width=320;poster.height=Math.max(1,Math.round(320*v.videoHeight/v.videoWidth));
      poster.getContext('2d').drawImage(v,0,0,poster.width,poster.height);
      return {url,name:source.name,start:0,end:v.duration,w:v.videoWidth,h:v.videoHeight,thumb:poster.toDataURL('image/jpeg',.65),poster,transition:'cut'};
    }finally{release(v);}
  }
  async function open(){
    const source=host.getSource();
    const kind=source&&['audio','video'].includes(source.kind)?source.kind:'';
    if(!kind||dialog.open)return;
    const generation=++session;mode=kind;idx=0;head=0;zoom=1;viewStart=0;zoomResetBtn.textContent='1×';zoomOutBtn.disabled=true;zoomInBtn.disabled=false;history=[];parts=[];lastJoin=null;loading=true;transport.hidden=line.hidden=waveHud.hidden=true;
    const loop=host.getLoop(),controller=new AbortController();job=controller;
    title.textContent=t(kind);filename.textContent=source.name;status.textContent=t('loading');duration.textContent='';
    const glyphs={keep:'✂ ',undo:'↶ ',export:'↗ '};
    for(const [node,key] of actions)node.textContent=(glyphs[key]||'')+t(key);
    for(const [node,key] of rangeLabels)node.textContent=t(key);
    transition.setAttribute('aria-label',t('transition'));transition.replaceChildren();
    for(const key of ['cut','dissolve','black'])transition.add(new Option(t(key),key));
    tools.hidden=true;stop.hidden=true;switches[1].hidden=kind!=='video';switchPage(0);
    dialog.dataset.kind=kind;stage.width=kind==='audio'?1400:960;stage.height=kind==='audio'?440:540;
    for(const box of [controls,buttons,clipTools,strip])box.hidden=true;
    dialog.showModal();host.media.pause();
    try{
      ctx=new Audio();await ctx.resume();if(generation!==session)return;
      if(kind==='audio'){
        const data=await source.arrayBuffer(controller.signal);if(generation!==session)return;
        const decoded=await ctx.decodeAudioData(data);if(generation!==session)return;
        buffer=decoded;parts=[{name:source.name,start:0,end:buffer.duration,transition:'cut'}];
      }else{
        const clip=await videoClip(source.file||source,controller.signal);if(generation!==session)return;parts=[clip];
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
    pauseSong();clearScrubber();paintHead();job=controller;lock(true);status.textContent='';host.media.pause();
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
  return {open,label:kind=>t(kind),dialog};
  }
  window.createSapiraLocalEditors=createSapiraLocalEditors;
  const core=window.__sapiraCore;
  if(!core)return;
  const current=()=>core.getFiles()[core.getCurrent()];
  function sourceKind(file){
    if(!(file instanceof Blob)||core.isPhoto(file))return '';
    return core.media.videoWidth||file.type.startsWith('video/')||core.getFileFormat(file)?.kind==='video'?'video':'audio';
  }
  const instance=createSapiraLocalEditors({
    getSource:()=>{
      const file=current(),kind=sourceKind(file);
      if(!kind)return null;
      return {kind,name:file.name,file,arrayBuffer:()=>file.arrayBuffer()};
    },
    getLanguage:()=>core.getLanguage(),
    getLoop:()=>core.getLoop(),
    media:core.media,
  });
  window.sapiraEditors={open:instance.open,label:instance.label};
  const launchers=[];
  for(const [selector,kind] of [['#sapira-cinema .cinema-head','video'],['#sapira-audio-lab .lab-top','audio']]){
    const head=document.querySelector(selector);if(!head)continue;
    const trigger=document.createElement('button');trigger.className='secondary edit-entry';trigger.type='button';trigger.onclick=instance.open;
    head.after(trigger);launchers.push({trigger,kind});
  }
  function refresh(){for(const {trigger,kind} of launchers){trigger.textContent=instance.label(kind);trigger.hidden=sourceKind(current())!==kind;}}
  for(const e of ['sapira:lang','sapira:playback-selection'])document.addEventListener(e,refresh);
  core.media.addEventListener('loadedmetadata',refresh);refresh();
})();
