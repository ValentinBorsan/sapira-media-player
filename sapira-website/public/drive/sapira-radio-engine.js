/* Sapira Audio Compatibility Engine 1.0.0-rc.4 — optional Android radio adapter. */
(()=>{
'use strict';
// Sapira Audio Compatibility Engine - experimental browser adapter.
// This module owns only its WebAudio graph; never touches an existing player.
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal.aborted) return reject(new DOMException('Stopped','AbortError'));
  const abort = () => { clearTimeout(timer); reject(new DOMException('Stopped','AbortError')); };
  const timer = setTimeout(() => { signal.removeEventListener('abort',abort); resolve(); },ms);
  signal.addEventListener('abort',abort,{once:true});
});
const deadline = (promise, ms, message) => {
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]).finally(()=>clearTimeout(timer));
};
// Measure decoded PCM before user gain/mute. Time is decoded media time, not network time.
class SilenceMonitor {
  constructor(){this.quiet=0;this.audible=0;this.alerted=false;this.peakDb=null;}
  update(pcm){
    const {channelData,samplesDecoded,sampleRate}=pcm;
    if(!samplesDecoded||pcm.errors?.length){this.quiet=0;this.audible=0;return null;}
    let peak=0;
    for(const channel of channelData)for(let i=0;i<channel.length;i++){
      const v=Math.abs(channel[i]);if(!Number.isFinite(v)){this.quiet=0;this.audible=0;return null;}if(v>peak)peak=v;
    }
    this.peakDb=peak>0?20*Math.log10(peak):-Infinity;
    const duration=samplesDecoded/sampleRate;
    if(peak<Math.pow(10,-70/20)){
      this.quiet+=duration;this.audible=0;
      if(!this.alerted&&this.quiet>=20){this.alerted=true;return 'silent';}
    }else{
      this.quiet=0;this.audible+=duration;
      if(this.alerted&&this.audible>=2){this.alerted=false;return 'signal-restored';}
    }
    return null;
  }
}
const SILENCE_SWITCH=Symbol('silence backup');
class SapiraAACEngine {
  constructor({ onStatus = ()=>{}, onLog = ()=>{}, decoderFactory = ()=>new globalThis['aac-decoder'].AACDecoderWebWorker(), initialBuffer = 0.9, backgroundAudio = false } = {}) {
    this.onStatus=onStatus; this.onLog=onLog; this.decoderFactory=decoderFactory;
    this.backgroundAudio=backgroundAudio; this.initialBuffer=initialBuffer; this.maxBuffer=Math.max(3.5,initialBuffer+2.5); this.volume=1; this.session=null;
  }
  setVolume(value) { this.volume=Math.max(0,Math.min(1,Number(value)||0)); if(this.session?.gain) this.session.gain.gain.value=this.volume; }
  stop() {
    const s=this.session; this.session=null;
    if(s){s.abort.abort();this.clearAudio(s);this.releaseOutput(s);try{s.gain.disconnect();}catch{}if(s.ctx.state!=='closed') void s.ctx.close().catch(()=>{});}
    this.onStatus('stopped');
  }
  // Route the actual decoded signal to a media element, never a silent keepalive.
  releaseOutput(s) {
    const output=s.output;s.output=null;
    if(!output)return;
    try{output.element.pause();output.element.srcObject=null;output.element.remove();}catch{}
    try{s.gain.disconnect(output.destination);}catch{}
    try{for(const track of output.destination.stream.getTracks())track.stop();}catch{}
  }
  prepareOutput(s) {
    if(!this.backgroundAudio||!s.ctx.createMediaStreamDestination){s.gain.connect(s.ctx.destination);return Promise.resolve();}
    try {
      const destination=s.ctx.createMediaStreamDestination();
      const element=document.createElement('audio');
      s.output={element,destination};
      element.hidden=true;element.autoplay=false;element.playsInline=true;
      element.srcObject=destination.stream;document.body.appendChild(element);
      s.gain.connect(destination);
      // Called in the same user gesture as AudioContext.resume().
      return deadline(Promise.resolve(element.play()),3000,'Media output timeout').then(()=>{
        if(this.session===s)this.onLog('MediaStream audio output active');
      }).catch(()=>{
        if(this.session!==s||s.abort.signal.aborted)return;
        this.releaseOutput(s);s.gain.connect(s.ctx.destination);this.onLog('MediaStream output unavailable; direct WebAudio');
      });
    } catch(e) {this.releaseOutput(s);s.gain.connect(s.ctx.destination);return Promise.resolve();}
  }
  async resumeVisible(userInitiated=false) {
    const s=this.session;if(!s||s.abort.signal.aborted||(document.hidden&&!userInitiated)||s.ctx.state==='closed'||s.ctx.state==='interrupted'||navigator.audioSession?.state==='interrupted')return false;
    try {
      const jobs=[];
      if(s.ctx.state==='suspended')jobs.push(s.ctx.resume());
      if(s.output?.element.paused)jobs.push(s.output.element.play());
      await deadline(Promise.all(jobs),4000,'Audio resume timeout');
      return this.session===s&&s.ctx.state==='running'&&(!s.output||!s.output.element.paused);
    }catch{return false;}
  }
  clearAudio(s) { for(const node of s.nodes){try{node.stop();}catch{} node.disconnect();} s.nodes.clear();s.pending=[];s.pendingSeconds=0;s.next=0;s.started=false;s.buffering=true; }
  start(input, { reconnect = typeof input === 'string', sampleRate = 0, backupInput = null } = {}) {
    this.stop(); const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if(!Audio) return Promise.reject(new Error('Web Audio indisponibil'));
    let ctx; try { ctx=sampleRate ? new Audio({sampleRate}) : new Audio(); } catch(e) { this.onLog(`Frecvență solicitată indisponibilă: ${e.message}; folosesc Auto`); ctx=new Audio(); } const gain=ctx.createGain(); gain.gain.value=this.volume;
    const s={ctx,gain,abort:new AbortController(),nodes:new Set(),pending:[],pendingSeconds:0,next:0,started:false,buffering:true,bytes:0,samples:0,errors:0,underruns:0,pcmRate:0,channels:0};
    this.session=s;this.onStatus('connecting');this.onLog(`AudioContext ${ctx.sampleRate} Hz; buffer inițial ${this.initialBuffer}s`);
    // resume is invoked synchronously in the click handler, before any fetch/await.
    const unlocked=Promise.all([ctx.resume(),this.prepareOutput(s)]);
    return this.run(s,input,reconnect,unlocked,backupInput).catch(e=>{if(this.session===s){this.stop();this.onStatus('error');this.onLog(e.message);} });
  }
  async run(s,input,reconnect,unlocked,backupInput) {
    await deadline(unlocked,5000,'AudioContext nu pornește; apasă Play din nou');
    let current=input, backupTried=false;
    for(let attempt=0;!s.abort.signal.aborted;attempt++) {
      try {
        await this.consume(s,current,!!backupInput&&!backupTried&&current===input);
        if(typeof input!=='string') { this.onStatus('finished'); return; }
        throw new Error('Flux LIVE închis de server');
      } catch(e) {
        if(s.abort.signal.aborted)return;
        this.clearAudio(s);
        if(e===SILENCE_SWITCH && backupInput && !backupTried){
          backupTried=true;s.recoveryPending=true;current=backupInput;attempt=-1;
          this.onStatus('silence-retry');this.onStatus('reconnecting');continue;
        }
        if(current!==input){
          this.onLog(`Rezervă indisponibilă: ${e.message}`);
          current=input;attempt=-1;this.onStatus('backup-unavailable');this.onStatus('reconnecting');continue;
        }
        this.onLog(e.message);
        if(!reconnect||attempt>=3) throw e;
        this.onStatus('reconnecting');await sleep(1000*2**attempt,s.abort.signal);
        this.onStatus('connecting');
      }
    }
  }
  async consume(s,input,canSwitch=false) {
    const abort=new AbortController();const parent=s.abort.signal;
    const onAbort=()=>abort.abort();parent.addEventListener('abort',onAbort,{once:true});if(parent.aborted)abort.abort();
    let decoder,reader; let lastPCM=Date.now(); let hadPCM=false;
    const monitor=typeof input==='string'?new SilenceMonitor():null;s.silence=monitor;
    try {
      decoder=await this.decoderFactory();if(abort.signal.aborted)return;await deadline(decoder.ready,12000,'Inițializare WASM expirată');
      if(abort.signal.aborted)return;
      let stream;
      if(typeof input==='string'){
        const res=await deadline(fetch(input,{signal:abort.signal,cache:'no-store',credentials:'omit'}),15000,'Conectare expirată');
        if(!res.ok||!res.body)throw new Error(`HTTP ${res.status}`);
        const type=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
        if(!['audio/aac','audio/aacp','audio/x-aac'].includes(type))throw new Error(`Format neașteptat: ${type||'necunoscut'}`);
        if(res.headers.get('x-sapira-radio-source')==='backup')canSwitch=false;
        this.onLog(`HTTP ${res.status} ${type}`);stream=res.body;
      } else { stream=input.stream();this.onLog(`Fișier local: ${input.name||'AAC'}`); }
      reader=stream.getReader();lastPCM=Date.now();
      while(!abort.signal.aborted){
        // Bound both the scheduled WebAudio queue and in-flight decoder requests.
        while(s.next-s.ctx.currentTime>this.maxBuffer || s.ctx.state!=='running') await sleep(100,abort.signal);
        const {done,value}=await deadline(reader.read(),15000,'Nu mai sosesc date audio');
        if(done){if(typeof input!=='string') {const tail=await deadline(decoder.flush(),10000,'Flush expirat');this.enqueue(s,tail);this.schedule(s,true);while(s.next>s.ctx.currentTime && !abort.signal.aborted)await sleep(100,abort.signal);} break;}
        s.bytes+=value.byteLength;
        for(let i=0;i<value.length;i+=4096){
          while(s.next-s.ctx.currentTime>this.maxBuffer || s.ctx.state!=='running') await sleep(100,abort.signal);
          const pcm=await deadline(decoder.decode(value.slice(i,i+4096)),10000,'Decodare AAC expirată');
          if(abort.signal.aborted)return;
          if(pcm.samplesDecoded>0){lastPCM=Date.now();if(!hadPCM){hadPCM=true;this.onLog(`PCM ${pcm.sampleRate} Hz, ${pcm.channelData.length} canale`);}}
          this.enqueue(s,pcm);
          if(monitor&&pcm.samplesDecoded>0){
            const event=monitor.update(pcm);
            if(event==='silent'&&canSwitch)throw SILENCE_SWITCH;
            if(event){s.recoveryPending=false;this.onLog(`Signal: ${event}`);this.onStatus(event);}
            else if(s.recoveryPending&&monitor.audible>=2){s.recoveryPending=false;this.onStatus('signal-restored');}
          }
          if(Date.now()-lastPCM>15000)throw new Error('Decoderul nu a produs PCM');
        }
      }
      if(!hadPCM&&!abort.signal.aborted)throw new Error('Nu s-au decodat mostre audio');
    } finally {
      abort.abort();parent.removeEventListener('abort',onAbort);
      if(reader){void reader.cancel().catch(()=>{});}
      if(decoder){try{void Promise.resolve(decoder.free()).catch(()=>{});}catch{}}
    }
  }
  enqueue(s,pcm) {
    if(s.abort.signal.aborted)return;
    if(pcm.errors?.length){s.errors+=pcm.errors.length;if(s.errors<=5)this.onLog(`Decoder: ${pcm.errors[0].message}`);}
    if(!pcm.samplesDecoded)return;
    const {channelData,sampleRate,samplesDecoded}=pcm;
    if(!channelData?.length||!Number.isFinite(sampleRate)||sampleRate<8000||sampleRate>192000||channelData.some(c=>c.length!==samplesDecoded))throw new Error('PCM invalid');
    const buffer=s.ctx.createBuffer(channelData.length,samplesDecoded,sampleRate);
    channelData.forEach((c,i)=>buffer.copyToChannel(c,i));s.samples+=samplesDecoded;s.pcmRate=sampleRate;s.channels=channelData.length;
    if(s.started&&s.next<s.ctx.currentTime+0.025){s.underruns=(s.underruns||0)+1;s.started=false;s.next=0;s.buffering=true;this.onStatus('buffering');this.onLog('Buffer gol; reumplere');}
    s.pending.push(buffer);s.pendingSeconds+=buffer.duration;
    this.schedule(s,false);
  }
  schedule(s,force) {
    if(!s.pending.length||s.abort.signal.aborted)return;
    const starting=!s.started;
    if(!s.started){if(!force&&s.pendingSeconds<this.initialBuffer)return;s.next=s.ctx.currentTime+0.12;s.started=true;s.buffering=false;}
    for(const buffer of s.pending){const node=s.ctx.createBufferSource();node.buffer=buffer;node.connect(s.gain);s.nodes.add(node);node.onended=()=>{s.nodes.delete(node);node.disconnect();};node.start(s.next);s.next+=buffer.duration;}
    s.pending=[];s.pendingSeconds=0;
    if(starting)this.onStatus('playing');
  }
  stats(){const s=this.session;return s?{bytes:s.bytes,samples:s.samples,errors:s.errors,underruns:s.underruns,pcmRate:s.pcmRate,channels:s.channels,outputRate:s.ctx.sampleRate,outputMode:s.output?'media-stream':'web-audio',volume:this.volume,buffer:Math.max(0,s.next-s.ctx.currentTime)+s.pendingSeconds,context:s.ctx.state,silenceSeconds:s.silence?.quiet||0,signalSilent:s.silence?.alerted||false,signalPeakDb:Number.isFinite(s.silence?.peakDb)?s.silence.peakDb:null}:null;}
}


const gateway='https://radio.sapiraplayer.com';
const ids=new Set(['ro-europafm','ro-rockfm','ro-guerrilla','ro-kissfm','ro-magicfm','ro-virgin','ro-rra','ro-rfi','ro-vibefm']);
// Keep gateway routing explicit and independent of decoder selection.
const gatewayIds=new Set(ids);
const scriptUrl=new URL('./vendor/aac-decoder.min.js',document.currentScript.src).href;
const params=()=>new URLSearchParams(location.search);
const localTest=()=>params().get('radiolocal')==='1' && location.protocol==='http:' && (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(location.hostname)||/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(location.hostname)||/^172\.(?:1[6-9]|2[0-9]|3[01])\.\d{1,3}\.\d{1,3}$/.test(location.hostname)||location.hostname==='127.0.0.1');
const enabled=()=>(params().get('radioengine')==='1'||(params().get('radioengine')!=='0'&&['https://sapiraplayer.com','https://www.sapiraplayer.com'].includes(location.origin))) && /Android/i.test(navigator.userAgent) && !!(globalThis.AudioContext||globalThis.webkitAudioContext) && typeof WebAssembly==='object';
function candidate(id){return enabled()&&gatewayIds.has(id)?gateway+'/live/'+id:null;}
function eligible(url){try{const u=new URL(url);return enabled()&&u.origin===gateway&&!u.search&&!u.hash&&ids.has(u.pathname.slice(6))&&u.pathname.startsWith('/live/');}catch{return false;}}
let loadPromise;
function loadDecoder(){
  if(globalThis['aac-decoder']?.AACDecoderWebWorker)return Promise.resolve(globalThis['aac-decoder'].AACDecoderWebWorker);
  if(!loadPromise){loadPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=scriptUrl;script.async=true;
    const timer=setTimeout(()=>finish(new Error('AAC decoder load timeout')),10000);
    function finish(error){clearTimeout(timer);script.onload=script.onerror=null;if(error){script.remove();reject(error);}else resolve(globalThis['aac-decoder'].AACDecoderWebWorker);}
    script.onload=()=>finish(globalThis['aac-decoder']?.AACDecoderWebWorker?null:new Error('AAC decoder API missing'));
    script.onerror=()=>finish(new Error('AAC decoder unavailable or blocked by CSP'));
    document.head.appendChild(script);
  }).catch(e=>{loadPromise=null;throw e;});}
  return loadPromise;
}
class RadioCompatibility {
  constructor(){this.engine=null;this.generation=0;this.volume=1;this.muted=false;this.mode='idle';this.failedUrls=new Set();}
  stop(){this.generation++;const engine=this.engine;this.engine=null;this.mode='idle';if(engine)engine.stop();}
  setVolume(volume,muted=false){this.volume=Math.max(0,Math.min(1,Number(volume)||0));this.muted=!!muted;this.engine?.setVolume(this.muted?0:this.volume);}
  start(url,{onStatus=()=>{},onError=()=>{},onLog=()=>{},reconnect=false,backgroundAudio=false}={}){
    this.stop();if(!eligible(url)||this.failedUrls.has(url))return false;
    const generation=this.generation;this.mode='wasm';let lastError='AAC playback failed';let failed=false;
    const active=()=>this.generation===generation&&this.mode==='wasm';
    const fail=message=>{if(!active()||failed)return;failed=true;this.failedUrls.add(url);this.stop();onError(message);};
    const engine=new SapiraAACEngine({initialBuffer:1.8,backgroundAudio,decoderFactory:async()=>{const Decoder=await loadDecoder();if(!active())throw new DOMException('Stopped','AbortError');return new Decoder();},onStatus:state=>{
      if(!active()||state==='stopped')return;
      if(state==='error'){// Engine emits its final error message just after the state.
        queueMicrotask(()=>fail(lastError));return;
      }
      onStatus(state);
    },onLog:msg=>{if(active()){lastError=msg;onLog(msg);}}});
    this.engine=engine;engine.setVolume(this.muted?0:this.volume);
    // Start synchronously from a user gesture, before lazy script loading.
    const sampleRate=new URL(url).pathname==='/live/ro-europafm'?44100:0;
    const input=localTest()?'/radio-test/live/'+new URL(url).pathname.slice(6):url;
    try{void engine.start(input,{sampleRate,reconnect,backupInput:!localTest()&&new URL(url).pathname==='/live/ro-vibefm'?gateway+'/live/ro-vibefm-backup':null}).catch(e=>fail(e.message));}catch(e){queueMicrotask(()=>fail(e.message));}
    return true;
  }
  resumeVisible(userInitiated=false){return this.engine?.resumeVisible(userInitiated)||Promise.resolve(false);}
  stats(){return this.engine?.stats()||null;}
  flowing(){const s=this.stats();return !!s&&s.context==='running'&&s.buffer>0&&this.engine?.session?.started===true;}
}
const instances=new Set();
const api={version:'1.0.0-rc.4-bg.1',enabled,candidate,eligible,create:()=>{const instance=new RadioCompatibility();instances.add(instance);return instance;},diagnostics:()=>[...instances].map(i=>({mode:i.mode,stats:i.stats()}))};
// Page exit cancels the stream, including bfcache entry. App UI handles its own paused state.
globalThis.SapiraRadioCompatibility=Object.freeze(api);

})();

/* Sapira Hybrid 1.4 — credentials managed by the browser, never in URLs. */
(()=>{'use strict';
const ids=new Set(['ro-europafm','ro-rockfm','ro-kissfm','ro-magicfm','ro-rfi','ro-rra','ro-guerrilla','ro-virgin','ro-vibefm']);
const origins=new Set(['https://sapiraplayer.com','https://www.sapiraplayer.com']);
const base='https://hybrid.sapiraplayer.com/session/live/';
const enabled=()=>origins.has(location.origin)&&new URLSearchParams(location.search).get('radiohybrid')!=='0';
// Retire the old URL token in both stores. No credentials in the public bundle.
for(const store of ['localStorage','sessionStorage'])try{globalThis[store].removeItem('sapira.hybrid.private.token')}catch{}
/* Sapira Hybrid 2.1 — quality preference; no credentials in URL. */
const qualityKey='sapira.hybrid.quality.v21';
const modes=new Set(['auto','standard','eco']);
let qualityMode='auto';
try{const stored=localStorage.getItem(qualityKey);if(modes.has(stored))qualityMode=stored;}catch{}
function setQuality(mode){if(!modes.has(mode))return false;qualityMode=mode;try{localStorage.setItem(qualityKey,mode)}catch{}return true;}
const requestedMode=new URLSearchParams(location.search).get('radioquality');
if(modes.has(requestedMode))setQuality(requestedMode);
function requestedQuality(){
 if(qualityMode!=='auto')return qualityMode;
 const c=globalThis.navigator?.connection;
 return c?.saveData===true||['slow-2g','2g'].includes(c?.effectiveType)?'eco':'standard';
}
function url(id){return ids.has(id)&&enabled()?base+id+'.mp3'+(requestedQuality()==='eco'?'?quality=eco':''):null;}
globalThis.SapiraQuality21=Object.freeze({setMode:setQuality, getMode:()=>qualityMode, requestedQuality, diagnostics:()=>({mode:qualityMode,requestedKbps:requestedQuality()==='eco'?64:128,policy:'reuse active station encoder'})});
globalThis.SapiraHybridPilot=Object.freeze({url,isPilot:value=>typeof value==='string'&&value.startsWith(base)});
})();

/* Sapira Audio Intelligence 2.0 — asynchronous private route hints, Fast Connect compatibility. */
(()=>{'use strict';
const ids=new Set(['ro-europafm','ro-rockfm','ro-kissfm','ro-magicfm','ro-rfi','ro-rra','ro-guerrilla','ro-virgin','ro-vibefm']);
const origins=new Set(['https://sapiraplayer.com','https://www.sapiraplayer.com']);
const prefix='sapira.adaptive.13.',ttl=7*86400000,recent=new Map(),history=[];
let tune=null,attempt=null;
const hintUrl='https://hybrid.sapiraplayer.com/session/route-hints';
let hints=new Map(), hintAt=0, nextFetch=0, pending=null, hintStatus='unknown';
const wall=()=>Date.now();
function permitted(){const q=new URLSearchParams(location.search);return origins.has(location.origin)&&['radiohybrid','radioadaptive','radioengine'].every(k=>q.get(k)!=='0');}
async function refresh(){
 if(!permitted()||globalThis.navigator?.onLine===false||globalThis.document?.hidden||pending||wall()<nextFetch||typeof fetch!=='function'||typeof AbortController!=='function')return;
 const c=new AbortController();pending=c;nextFetch=wall()+10000;const sent=wall(),timer=setTimeout(()=>c.abort(),2500);
 try{
  const r=await fetch(hintUrl,{credentials:'include',cache:'no-store',redirect:'error',signal:c.signal});
  if(!r.ok)throw Error('http');
  const d=await r.json();if(d.schema!==1||!d.stations||typeof d.stations!=='object')throw Error('schema');
  const fresh=new Map();for(const id of ids){const x=d.stations[id];if(!x||!['unknown','receiving','silent','starting','reconnecting','unavailable'].includes(x.state))continue;
   if(!Number.isFinite(x.cooldown_seconds)||x.cooldown_seconds<0||x.cooldown_seconds>60)continue;
   fresh.set(id,{state:x.state,active:x.active===true,cooldownUntil:sent+x.cooldown_seconds*1000,startupMs:Number.isFinite(x.startup_ms)&&x.startup_ms>=0?x.startup_ms:null});
  }
  if(pending!==c||c.signal.aborted)return;hints=fresh;hintAt=wall();hintStatus='available';
 }catch{if(pending===c){hints=new Map();hintAt=0;hintStatus='unavailable';nextFetch=wall()+30000;}}
 finally{clearTimeout(timer);if(pending===c)pending=null;}
}
function hint(id){const age=wall()-hintAt;return hintStatus==='available'&&age>=0&&age<15000?hints.get(id):undefined;}
function stopHints(){if(pending)pending.abort();pending=null;hints=new Map();hintAt=0;hintStatus='unknown';nextFetch=0;}

const now=()=>performance.now();
function enabled(id){const q=new URLSearchParams(location.search);return ids.has(id)&&origins.has(location.origin)&&q.get('radiohybrid')!=='0'&&q.get('radioadaptive')!=='0'&&q.get('radioengine')!=='0';}
function plan(id){if(!enabled(id))return null;
 const h=hint(id);void refresh();
 // Fresh cooldown is only a preference, never a permanent blacklist.
 if(h&&h.cooldownUntil>wall())return ['native','hybrid'];
 const r=recent.get(id);if(r&&Date.now()-r.at<60000)return r.route==='hybrid'?['native','hybrid']:['hybrid','native'];
 if(/Android/i.test(globalThis.navigator?.userAgent||''))return ['hybrid','native'];
 try{const x=JSON.parse(localStorage.getItem(prefix+id)||'null');if(x&&['native','hybrid'].includes(x.route)&&Number.isFinite(x.at)&&Date.now()>=x.at&&Date.now()-x.at<ttl)return x.route==='native'?['native','hybrid']:['hybrid','native'];}catch{}
 return ['hybrid','native'];
}
function begin(id){tune={id,at:now()};attempt=null;}
function started(id,route){if(!tune||tune.id!==id)begin(id);attempt={id,route,at:now()};}
function record(id,route,result){if(!attempt||attempt.id!==id||attempt.route!==route)return null;const t=now(),row={station:id,route,result,attemptMs:Math.round(t-attempt.at),totalMs:Math.round(t-tune.at)};attempt=null;history.push(row);if(history.length>60)history.shift();/* Sapira Fast Connect: diagnostics retained; console output disabled. */return row;}
function success(id,route){const row=record(id,route,'playing');if(!enabled(id)||!['native','hybrid'].includes(route))return;recent.delete(id);try{const old=JSON.parse(localStorage.getItem(prefix+id)||'null');localStorage.setItem(prefix+id,JSON.stringify({route,at:Date.now(),ms:row?.attemptMs??(old?.route===route?old.ms:null)}));}catch{}}
function failure(id,route){record(id,route,'failed');if(!enabled(id)||!['native','hybrid'].includes(route)||globalThis.navigator?.onLine===false)return;recent.set(id,{route,at:Date.now()});try{const x=JSON.parse(localStorage.getItem(prefix+id)||'null');if(x?.route===route)localStorage.removeItem(prefix+id);}catch{}}
function timeout(id,route,normal){if(!enabled(id))return normal;if(route==='hybrid')return id==='ro-magicfm'?9000:6000;if(route==='native')return 3000;return normal;}
function cancel(){tune=attempt=null;}
globalThis.SapiraAudioIntelligence20=Object.freeze({
 refresh, diagnostics:()=>({status:hintStatus,ageMs:hintAt?Math.max(0,wall()-hintAt):null,stations:[...hints.keys()].map(id=>{const h=hint(id);return h?{station:id,state:h.state,active:h.active,cooldownMs:Math.max(0,h.cooldownUntil-wall()),startupMs:h.startupMs}:null}).filter(Boolean),attempts:history.map(x=>({...x}))})
});
if(typeof window!=='undefined'&&typeof window.addEventListener==='function'){
 window.addEventListener('online',()=>{nextFetch=0;void refresh()});window.addEventListener('offline',stopHints);window.addEventListener('pagehide',stopHints);window.addEventListener('pageshow',()=>{void refresh()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh()});
 // Do not block or delay the first play. No periodic polling while idle.
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{void refresh()},{once:true});else void refresh();
}
globalThis.SapiraAdaptive13=Object.freeze({enabled,plan,success,failure});
globalThis.SapiraFastConnect16=Object.freeze({begin,started,timeout,cancel,diagnostics:()=>history.map(x=>({...x})),clear:()=>{history.length=0;}});
})();

/* Sapira Hybrid 1.5 — metadata is optional and never controls audio. */
(()=>{'use strict';
const base='https://hybrid.sapiraplayer.com/session/';
let active=null, generation=0, controller=null, due=0, line=null;
function find(){
  for(const a of document.querySelectorAll('audio')){
    if(a.paused||a.ended||a.error||a.readyState<2)continue;
    try{const u=new URL(a.currentSrc||a.src),m=(u.origin+u.pathname).match(/^https:\/\/hybrid\.sapiraplayer\.com\/session\/live\/(ro-[a-z0-9-]+)\.mp3$/);if(m)return {a,id:m[1]}}catch{}
  }return null;
}
function show(text){
  if(!line){const anchor=document.getElementById('subtitle')||document.getElementById('artist');if(!anchor)return;line=document.createElement('p');line.id='sapira-hybrid-now-playing';line.hidden=true;line.setAttribute('dir','auto');anchor.insertAdjacentElement('afterend',line)}
  line.textContent=text||'';line.hidden=!text;
}
function clear(){generation++;controller?.abort();controller=null;active=null;due=0;show('')}
async function tick(){
  const next=find();if(!next){if(active)clear();return}
  if(!active||active.a!==next.a||active.id!==next.id){clear();active=next}
  if(controller||Date.now()<due)return;
  due=Date.now()+15000;const g=generation,c=new AbortController();controller=c;
  const timer=setTimeout(()=>c.abort(),6000);
  try{const r=await fetch(base+'metadata/'+next.id,{credentials:'include',cache:'no-store',signal:c.signal,redirect:'error'});if(!r.ok)throw Error();const d=await r.json();const current=find();if(g===generation&&current?.a===next.a&&current.id===next.id)show(d.station===next.id&&typeof d.title==='string'?d.title.slice(0,240):'');}
  catch{if(g===generation)show('')}
  finally{clearTimeout(timer);if(controller===c)controller=null}
}
function start(){setInterval(tick,2000);for(const e of ['playing','pause','ended','error','emptied'])document.addEventListener(e,()=>{void tick()},true);window.addEventListener('pagehide',clear);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
