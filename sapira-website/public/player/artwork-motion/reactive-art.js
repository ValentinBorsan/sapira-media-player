/* Sapira Reactive Art 1.3 — only real PCM/spectrum. No synthetic beats. */
(() => {
  'use strict';
  const core = window.__sapiraCore;
  const art = document.getElementById('audio-art');
  const frame = art?.querySelector('.sapira-genre-frame');
  if (!core || !frame || !core.getReactiveAudioSource || window.SapiraReactiveArt13) return;
  const decks = new Set(['prism','vinyl','cassette','reel','cd','aurora','rock','funk','dance','glass']);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const overlay = document.createElement('div');
  overlay.className = 'sapira-reactive-overlay'; overlay.setAttribute('aria-hidden','true');
  const ring = document.createElement('div'); ring.className = 'sapira-reactive-ring'; overlay.append(ring);
  const eq = document.createElement('div'); eq.className = 'sapira-reactive-eq';
  const bars = Array.from({length:13},()=>{const el=document.createElement('i');eq.append(el);return el;});
  overlay.append(eq); frame.append(overlay);
  let raf=0, timer=0, capture=null, captureAfter=0, analyser=null, spectrum=null, waveform=null, last=0;
  let rms=0, peak=0, bass=0, level=0, values=Array(13).fill(0), lastKind='idle', measured=false;
  const clamp=(n,min=0,max=1)=>Math.min(max,Math.max(min,n));
  const smooth=(a,b)=>a+(b-a)*(b>a?.65:.28);
  function detach(){
    if(capture){try{capture.node.disconnect();capture.stream.getTracks().forEach(t=>t.stop());}catch{}capture=null;}
  }
  function reset(){
    rms=peak=bass=level=0; values.fill(0); measured=false;
    art.style.setProperty('--react-level','0'); art.style.setProperty('--react-bass','0');
    bars.forEach(b=>b.style.setProperty('--bar','0'));
    window.SapiraPersonalStudio?.paint({level:0,bass:0,bands:values.slice(),real:false});
  }
  function playing(){
    if(window.SapiraPersonalStudio?.motionEnabled()===false||document.hidden||reduced.matches||art.hidden||!decks.has(art.dataset.deck)||!core.stage.classList.contains('has-audio'))return false;
    const f=core.getFiles()[core.getCurrent()];
    if(!f||core.isPhoto?.(f)||f._remoteVideo)return false;
    return f._isStream&&!f._remoteAudio?!!core.isStreamFlowing?.():!core.media.paused&&!core.media.ended&&core.media.readyState>=2;
  }
  function meterFor(source,now){
    if(!source || source.context?.state!=='running'){detach();return null;}
    if(source.analyser){detach();return source.analyser;}
    if(source.kind!=='native-capture'||!source.element){detach();return null;}
    const el=source.element, ctx=source.context, url=el.currentSrc||el.src;
    if(capture&&(capture.element!==el||capture.url!==url||capture.context!==ctx||!capture.stream.getAudioTracks().some(t=>t.readyState==='live'))){detach();captureAfter=0;}
    if(capture)return capture.meter;
    if(now<captureAfter)return null;
    captureAfter=now+1200;
    let stream,node;
    try{
      const take=el.captureStream||el.mozCaptureStream;
      if(!take||!el.crossOrigin)return null;
      stream=take.call(el);
      if(!stream.getAudioTracks().length){stream.getTracks().forEach(t=>t.stop());return null;}
      node=ctx.createMediaStreamSource(stream);
      const meter=ctx.createAnalyser();meter.fftSize=1024;meter.smoothingTimeConstant=.48;
      node.connect(meter); // read-only tap, NOT connected to speakers
      capture={element:el,url,context:ctx,node,meter,stream};return meter;
    }catch{try{node?.disconnect();stream?.getTracks().forEach(t=>t.stop());}catch{}return null;}
  }
  function update(now){
    raf=0;
    if(!playing()){stop('idle');return;}
    raf=requestAnimationFrame(update);
    if(now-last<33)return;last=now;
    let source,meter;
    try{source=core.getReactiveAudioSource();meter=meterFor(source,now);}catch{meter=null;}
    lastKind=source?.kind||'unavailable';
    if(!meter){reset();art.dataset.reactiveSignal='unavailable';return;}
    if(analyser!==meter){analyser=meter;spectrum=new Uint8Array(meter.frequencyBinCount);waveform=new Float32Array(meter.fftSize);reset();}
    try{meter.getByteFrequencyData(spectrum);meter.getFloatTimeDomainData(waveform);}catch{reset();art.dataset.reactiveSignal='unavailable';return;}
    let sum=0;for(let i=0;i<waveform.length;i++)sum+=waveform[i]*waveform[i];
    rms=Math.sqrt(sum/waveform.length); if(!Number.isFinite(rms))rms=0;
    measured=rms>.0007;
    const hz=(source.context.sampleRate||48000)/meter.fftSize;
    const band=(lo,hi)=>{let a=Math.max(1,Math.floor(lo/hz)),b=Math.min(spectrum.length-1,Math.max(a,Math.ceil(hi/hz)));let max=0;for(let i=a;i<=b;i++)max=Math.max(max,spectrum[i]/255);return max;};
    const raw=measured?clamp(rms*3.6):0;
    const low=measured?band(40,180):0;
    // Use actual RMS and measured low-frequency strength, not a time-based rhythm.
    level=smooth(level,raw);peak=Math.max(raw,peak*.94);bass=smooth(bass,low*clamp(raw*2.1));
    const visualScale=window.SapiraPersonalStudio?.scale()??1;
    // Artwork Studio: apply the selected response after calculating all bands.
    for(let i=0;i<bars.length;i++){
      const lo=55*Math.pow(125,i/bars.length),hi=55*Math.pow(125,(i+1)/bars.length);
      values[i]=smooth(values[i],measured?Math.pow(band(lo,hi),1.6)*clamp(raw*2.8):0);
      // Original values remain available to the shared studio.
    }
    const rawSignal={level,bass,bands:values.slice(),real:measured};
    const visual=window.SapiraPersonalStudio?.visualSignal?.(rawSignal)??rawSignal;
    art.style.setProperty('--react-level',clamp(visual.level*visualScale).toFixed(3));
    art.style.setProperty('--react-bass',clamp(visual.bass*visualScale).toFixed(3));
    bars.forEach((b,i)=>b.style.setProperty('--bar',clamp((visual.bands[i]||0)*visualScale).toFixed(3)));
    art.dataset.reactiveSignal=measured?'real':'quiet';
    window.SapiraPersonalStudio?.paint({level,bass,bands:values.slice(),real:measured});
  }
  function stop(reason){if(raf)cancelAnimationFrame(raf);raf=0;detach();if(analyser||lastKind!=='idle')core.releaseReactiveAudioSource?.();analyser=null;if(art.dataset.reactiveSignal!==reason||measured)reset();lastKind=reason;art.dataset.reactiveSignal=reason;}
  function sync(){if(playing()){if(!raf)raf=requestAnimationFrame(update);}else stop('idle');}
  function visible(){clearInterval(timer);timer=0;sync();if(!document.hidden)timer=setInterval(sync,350);}
  document.addEventListener('visibilitychange',visible);window.addEventListener('pagehide',()=>{clearInterval(timer);timer=0;stop('idle');});window.addEventListener('pageshow',visible);
  reduced.addEventListener?.('change',sync);
  for(const name of ['sapira:radio-state','sapira:streamplaying','sapira:source-release','sapira:playback-selection','sapira:streamselect'])document.addEventListener(name,sync);
  for(const name of ['playing','pause','ended','emptied','waiting'])core.media.addEventListener(name,sync);
  if(window.MutationObserver)new MutationObserver(sync).observe(art,{attributes:true,attributeFilter:['data-deck','hidden']});
  window.SapiraReactiveArt13=Object.freeze({diagnostics:()=>({deck:art.dataset.deck,source:lastKind,realSignal:measured,rms:Number(rms.toFixed(5)),bass:Number(bass.toFixed(3)),state:art.dataset.reactiveSignal})});
  visible();
})();
