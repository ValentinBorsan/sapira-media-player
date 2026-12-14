/* Sapira Artwork Studio 3.1 — Calibrated Rock strings, visual-only, per-artwork preferences. */
(() => {
'use strict';
const core=window.__sapiraCore, art=document.getElementById('audio-art'), gallery=window.__sapiraArtworks;
if(!core||!art||!gallery||window.SapiraPersonalStudio)return;
const KEY='sapira.web.artworkStudio.v2', OLD='sapira.web.personalStudio.v1';
const names={prism:'Prism',vinyl:'Vinyl',cassette:'Cassette',reel:'Master Reel',cd:'Optical CD',aurora:'Aurora',rock:'Rock',funk:'Funk',dance:'Dance',glass:'Liquid Glass'};
const palettes={auto:'',violet:'#b49aff',sapphire:'#73b9ff',emerald:'#68dfbe',amber:'#ffc078',mono:'#d8e1ed'};
const looks={original:[1,1,1,0],cinema:[.91,1.15,.85,0],matte:[1.04,.89,.73,0],chrome:[1.08,1.16,.24,0],noir:[.95,1.14,0,1]};
const defaults={palette:'auto',look:'original',brightness:100,hue:0,glow:35,intensity:70,motion:true,mode:'fluid',response:'full',reflection:true,waveColor:'',waveGlow:45,waveStyle:'bars',stringsMotion:true,stringColor:'#ffe4dd',stringSensitivity:65};
const langs={ro:{title:'Artwork Studio',deck:'Artwork',palette:'Accent local',look:'Finisaj',brightness:'Luminozitate',hue:'Nuanță',glow:'Halou reactiv',intensity:'Sensibilitate audio',motion:'Efecte audio reactive',mode:'Mișcare',response:'Frecvențe',reflection:'Reflexie reactivă',reset:'Resetează artwork-ul',all:'Copiază la toate',done:'Închide',real:'Semnal audio real',quiet:'Fără semnal audio analizabil',off:'Efecte reactive oprite',note:'Setări separate pentru fiecare artwork. Tema și animațiile mecanice originale rămân independente.',copy:'Setările acestui artwork vor înlocui profilurile tuturor celor 10. Continui?',auto:'Din temă',original:'Original',cinema:'Cinematic',matte:'Mat',chrome:'Metalizat',noir:'Alb-negru',fluid:'Fluid',pulse:'Pulse',wave:'Wave',full:'Spectru complet',bass:'Bas',mid:'Medii',treble:'Înalte',preview:'Previzualizare stil',live:'Scena se actualizează imediat.'},en:{title:'Artwork Studio',deck:'Artwork',palette:'Local accent',look:'Finish',brightness:'Brightness',hue:'Hue',glow:'Reactive glow',intensity:'Audio sensitivity',motion:'Audio-reactive effects',mode:'Motion',response:'Frequency response',reflection:'Reactive reflection',reset:'Reset artwork',all:'Copy to all',done:'Close',real:'Real audio signal',quiet:'No analysable audio signal',off:'Reactive effects off',note:'Separate settings for each artwork. The theme and original mechanical animations remain independent.',copy:'Replace all 10 artwork profiles with these settings?',auto:'Follow theme',original:'Original',cinema:'Cinematic',matte:'Matte',chrome:'Metallic',noir:'Monochrome',fluid:'Fluid',pulse:'Pulse',wave:'Wave',full:'Full spectrum',bass:'Bass',mid:'Mid',treble:'Treble',preview:'Style preview',live:'The stage updates immediately.'},it:{title:'Artwork Studio',deck:'Artwork',palette:'Accento locale',look:'Finitura',brightness:'Luminosità',hue:'Tonalità',glow:'Alone reattivo',intensity:'Sensibilità audio',motion:'Effetti reattivi audio',mode:'Movimento',response:'Frequenze',reflection:'Riflesso reattivo',reset:'Ripristina artwork',all:'Copia su tutti',done:'Chiudi',real:'Segnale audio reale',quiet:'Nessun segnale audio analizzabile',off:'Effetti reattivi disattivati',note:'Impostazioni separate per ogni artwork. Il tema e le animazioni meccaniche originali restano indipendenti.',copy:'Sostituire tutti i 10 profili con queste impostazioni?',auto:'Dal tema',original:'Originale',cinema:'Cinema',matte:'Opaco',chrome:'Metallico',noir:'Monocromatico',fluid:'Fluido',pulse:'Impulso',wave:'Onda',full:'Spettro completo',bass:'Bassi',mid:'Medi',treble:'Alti',preview:'Anteprima stile',live:'La scena si aggiorna subito.'}};
Object.assign(langs.ro,{waveColor:'Culoare undă',waveGlow:'Strălucire undă',waveStyle:'Stil undă',bars:'Bare spectrale',line:'Undă liniară',stringsMotion:'Vibrație corzi',stringColor:'Culoare corzi',stringSensitivity:'Sensibilitate corzi',waveReset:'Culoare originală',layers:'Straturi reactive'});
Object.assign(langs.en,{waveColor:'Wave color',waveGlow:'Wave glow',waveStyle:'Wave style',bars:'Spectrum bars',line:'Line wave',stringsMotion:'String vibration',stringColor:'String color',stringSensitivity:'String sensitivity',waveReset:'Original color',layers:'Reactive layers'});
Object.assign(langs.it,{waveColor:'Colore onda',waveGlow:'Bagliore onda',waveStyle:'Stile onda',bars:'Barre spettrali',line:'Onda lineare',stringsMotion:'Vibrazione corde',stringColor:'Colore corde',stringSensitivity:'Sensibilità corde',waveReset:'Colore originale',layers:'Livelli reattivi'});
const tr=k=>(langs[core.getLanguage?.()]||langs.en)[k]||k;
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
const finite=(n,d,min,max)=>typeof n==='number'&&Number.isFinite(n)?clamp(n,min,max):d;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function validate(o={}){return {palette:own(palettes,o.palette)?o.palette:'auto',look:own(looks,o.look)?o.look:'original',brightness:finite(o.brightness,100,65,135),hue:finite(o.hue,0,-180,180),glow:finite(o.glow,35,0,100),intensity:finite(o.intensity,70,0,100),motion:typeof o.motion==='boolean'?o.motion:true,mode:['fluid','pulse','wave'].includes(o.mode)?o.mode:'fluid',response:['full','bass','mid','treble'].includes(o.response)?o.response:'full',reflection:typeof o.reflection==='boolean'?o.reflection:true,waveColor:/^#[0-9a-f]{6}$/i.test(o.waveColor||'')?o.waveColor:'',waveGlow:finite(o.waveGlow,45,0,100),waveStyle:['bars','line'].includes(o.waveStyle)?o.waveStyle:'bars',stringsMotion:typeof o.stringsMotion==='boolean'?o.stringsMotion:true,stringColor:/^#[0-9a-f]{6}$/i.test(o.stringColor||'')?o.stringColor:'#ffe4dd',stringSensitivity:finite(o.stringSensitivity,65,0,100)};}
let profiles={};
try{const stored=JSON.parse(localStorage.getItem(KEY)||'null');if(stored&&typeof stored==='object'){for(const k of Object.keys(names))profiles[k]=validate(stored[k]||{});}else{const old=JSON.parse(localStorage.getItem(OLD)||'{}')||{};for(const k of Object.keys(names))profiles[k]=validate(['rock','funk','dance','glass'].includes(k)?old:{});}}catch{}
for(const k of Object.keys(names))profiles[k]??={...defaults};
const selected=()=>own(names,gallery.getDeck())?gallery.getDeck():'prism';
const settings=()=>profiles[selected()];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const zero=()=>({level:0,bass:0,bands:Array(13).fill(0),real:false});let last=zero();
function buildGlass(id){
 const div=document.createElement('div');div.className='sapira-liquid-glass neon-glass-card';div.setAttribute('aria-hidden','true');
 const img=document.createElement('div');img.className='neon-glass-image';div.append(img);return div;
}

// Reactive Layers 2.1 — reuses the studio's read-only signal. Coordinates are
// measured against the supplied 768 × 768 refined artwork, not the viewport.
const genreColors={rock:'#ff515f',funk:'#ffb35a',dance:'#58d8ff'};
const regions={rock:{x:106,y:120,w:193,h:92,base:205,top:135,ink:'none'},funk:{x:205,y:558,w:358,h:90,base:635,top:569,ink:'none'},dance:{x:221,y:201,w:177,h:59,base:254,top:208,ink:'#171831'}};
// Calibrated against rock-neon.webp (768 × 768); bridge saddles to nut.
const stringCoordinates=[[[190.79,527.25],[232.38,491.2],[277.63,451.75],[322.87,412.29],[368.12,372.83],[412.68,332.64],[457.24,292.46],[501.81,252.27],[539.06,218.9],[555.88,203.21]],[[200.34,537.49],[241.93,501.44],[287.17,461.99],[331.74,421.8],[375.62,380.88],[420.18,340.69],[464.06,299.77],[507.94,258.85],[544.51,224.75],[561.33,209.06]],[[210.57,548.46],[251.48,511.68],[296.04,471.49],[339.92,430.57],[383.8,389.65],[427.0,348.0],[470.2,306.35],[513.4,264.7],[549.29,229.87],[566.11,214.18]],[[219.44,557.97],[260.34,521.19],[304.22,480.27],[347.42,438.62],[390.62,396.97],[433.14,354.58],[475.66,312.2],[518.17,269.82],[553.38,234.26],[570.2,218.57]]];
const ns='http://www.w3.org/2000/svg';
function svgNode(tag,attrs={},parent){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(parent)parent.append(e);return e;}
function makeLayer(parent,id){
 const svg=svgNode('svg',{viewBox:'0 0 768 768',class:'as-reactive-layers',preserveAspectRatio:'xMidYMid meet','aria-hidden':'true'},parent);
 const defs=svgNode('defs',{},svg);
 const grad=svgNode('linearGradient',{id:id+'-wave',x1:'0',x2:'0',y1:'1',y2:'0'},defs);
 svgNode('stop',{offset:'0','stop-color':'currentColor','stop-opacity':'.98'},grad);svgNode('stop',{offset:'1','stop-color':'currentColor','stop-opacity':'.48'},grad);
 const feather=svgNode('filter',{id:id+'-feather',x:'-20%',y:'-25%',width:'140%',height:'150%','color-interpolation-filters':'sRGB'},defs);svgNode('feGaussianBlur',{stdDeviation:6},feather);
 const coverGroup=svgNode('g',{class:'as-wave-cover'},svg);
 const cover=svgNode('rect',{rx:18,filter:`url(#${id}-feather)`},coverGroup);
 const bars=svgNode('g',{class:'as-inner-bars'},svg),rects=[];
 for(let i=0;i<13;i++)rects.push(svgNode('rect',{rx:2,fill:`url(#${id}-wave)`},bars));
 const line=svgNode('path',{class:'as-inner-line',fill:'none',stroke:'currentColor','stroke-width':3.3,'stroke-linecap':'round','stroke-linejoin':'round'},svg);
 const strings=svgNode('g',{class:'as-string-group'},svg);
 const stringPaths=stringCoordinates.map((_,i)=>svgNode('path',{fill:'none',stroke:'currentColor','stroke-width':(1.7-i*.15).toFixed(2),'stroke-linecap':'round'},strings));
 return {svg,cover,bars,rects,line,strings,stringPaths};
}
const mainFrame=art.querySelector('.sapira-genre-frame');
const mainLayers=mainFrame?makeLayer(mainFrame,'sapira-layer-main'):null;
// The preview is mounted after the existing sample element, not in the audio graph.
let previewLayers=null;
function layersDraw(l,deck,s,p){
 if(!l)return;
 const r=regions[deck];l.svg.style.display=r?'':'none';if(!r)return;
 const color=p.waveColor||genreColors[deck];l.svg.style.color=color;
 l.svg.style.setProperty('--as-wave-shadow',`${(p.waveGlow*.11).toFixed(2)}px`);
 l.cover.setAttribute('x',r.x);l.cover.setAttribute('y',r.y);l.cover.setAttribute('width',r.w);l.cover.setAttribute('height',r.h);l.cover.setAttribute('fill',r.ink);
 const active=!!s.real&&p.motion&&!reduced.matches&&p.intensity>0&&!document.hidden;
 l.svg.style.display=active?'':'none';if(!active)return;
 l.cover.style.display=deck==='dance'?'':'none';
 const scale=p.intensity/70, bands=Array.from({length:13},(_,i)=>active?clamp((s.bands[i]||0)*scale):0);
 const margin=12, step=(r.w-margin*2)/13, span=r.base-r.top;
 l.bars.style.display=p.waveStyle==='bars'?'':'none';l.line.style.display=p.waveStyle==='line'?'':'none';
 for(let i=0;i<13;i++){const h=2+span*.92*bands[i];const rect=l.rects[i];rect.setAttribute('x',(r.x+margin+i*step+step*.17).toFixed(2));rect.setAttribute('width',(step*.66).toFixed(2));rect.setAttribute('y',(r.base-h).toFixed(2));rect.setAttribute('height',h.toFixed(2));rect.setAttribute('opacity',active?'.93':'.28');}
 let d='';const center=r.base-span*.42;
 for(let i=0;i<13;i++){const x=r.x+margin+(i+.5)*step,y=center+(i%2===0?-1:1)*bands[i]*span*.42;d+=(i?' L':'M')+x.toFixed(2)+' '+y.toFixed(2);}
 l.line.setAttribute('d',d);l.line.setAttribute('opacity',active?'.94':'.28');
 // The photo already contains strings. Keep the reactive highlight on each
 // photographed string, with a tiny transverse deflection and anchored ends.
 l.strings.style.display=deck==='rock'&&p.stringsMotion&&p.stringSensitivity>0&&active?'':'none';
 l.strings.style.color=p.stringColor;
 if(deck!=='rock'||!p.stringsMotion||p.stringSensitivity<=0)return;
 const phase=performance.now()*.014;
 const range=({bass:[0,4],mid:[4,9],treble:[9,13],full:[0,6]})[p.response]||[0,6];
 const envelope=clamp(Number(s.level)||0);const sensitivity=p.stringSensitivity/100;
 for(let i=0;i<stringCoordinates.length;i++){
  const trace=stringCoordinates[i];
  const band=range[0]+Math.round(i*(range[1]-range[0]-1)/3);
  const strength=Math.max(bands[band]||0,(band+1<range[1]?bands[band+1]:0)||0);
  const energy=clamp(strength*Math.min(1,envelope*4));
  const first=trace[0],lastPoint=trace[trace.length-1],dx=lastPoint[0]-first[0],dy=lastPoint[1]-first[1],len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len;
  const bend=energy*sensitivity*1.6*Math.sin(phase+i*.87);
  const points=trace.map(([x,y],j)=>{const u=j/(trace.length-1),offset=Math.sin(Math.PI*u)*bend;return [x+nx*offset,y+ny*offset];});
  const pair=([x,y])=>`${x.toFixed(2)} ${y.toFixed(2)}`;
  let path=`M${pair(points[0])}`;
  for(let j=1;j<points.length-1;j++){const a=points[j],b=points[j+1];path+=` Q${pair(a)} ${pair([(a[0]+b[0])/2,(a[1]+b[1])/2])}`;}
  path+=` L${pair(points[points.length-1])}`;
  l.stringPaths[i].setAttribute('d',path);
  l.stringPaths[i].setAttribute('opacity',String(energy*sensitivity*.9));
 }

}

const sculpture=buildGlass('sapira-lg-main');art.append(sculpture);
const fx=document.createElement('div');fx.className='as-fx';fx.setAttribute('aria-hidden','true');art.append(fx);
const dialog=document.createElement('dialog');dialog.id='sapira-personal-studio';dialog.setAttribute('aria-labelledby','sapira-personal-heading');
dialog.innerHTML=`<header><div><small>SAPIRA / VISUAL ENGINE</small><h2 id="sapira-personal-heading">Artwork Studio</h2></div><button type="button" data-close aria-label="Close">×</button></header>
<div class="as-hero"><div class="ps-preview"></div><div><small data-label="preview"></small><strong class="as-deck-name"></strong><p class="ps-status" aria-live="off"></p><small data-label="live"></small></div></div>
<div class="as-fields"><label><span data-label="deck"></span><select data-field="deck"></select></label><label><span data-label="look"></span><select data-field="look"></select></label><label><span data-label="palette"></span><select data-field="palette"></select></label>
${['brightness','hue','glow','intensity'].map(k=>`<label class="as-range"><span data-label="${k}"></span><output data-value="${k}"></output><input type="range" data-field="${k}" min="${k==='brightness'?65:k==='hue'?-180:0}" max="${k==='brightness'?135:k==='hue'?180:100}" step="${k==='hue'?5:1}"></label>`).join('')}
<label><span data-label="mode"></span><select data-field="mode"></select></label><label><span data-label="response"></span><select data-field="response"></select></label>
${['motion','reflection'].map(k=>`<label class="as-toggle"><span data-label="${k}"></span><input type="checkbox" data-field="${k}"></label>`).join('')}</div><fieldset class="as-layer-fields" data-genre-fields hidden><legend data-label="layers"></legend><div class="as-fields"><label><span data-label="waveColor"></span><input type="color" data-field="waveColor"><button class="as-color-reset" type="button" data-wave-reset data-label="waveReset"></button></label><label><span data-label="waveStyle"></span><select data-field="waveStyle"></select></label><label class="as-range"><span data-label="waveGlow"></span><output data-value="waveGlow"></output><input type="range" data-field="waveGlow" min="0" max="100"></label><label class="as-toggle" data-rock-field><span data-label="stringsMotion"></span><input type="checkbox" data-field="stringsMotion"></label><label data-rock-field><span data-label="stringColor"></span><input type="color" data-field="stringColor"></label><label class="as-range" data-rock-field><span data-label="stringSensitivity"></span><output data-value="stringSensitivity"></output><input type="range" data-field="stringSensitivity" min="0" max="100"></label></div></fieldset><p class="ps-note" data-label="note"></p><footer><button type="button" data-reset></button><button type="button" data-all></button><button type="button" data-done></button></footer>`;
document.body.append(dialog);const $=s=>dialog.querySelector(s),field=k=>$(`[data-field="${k}"]`);
const preview=buildGlass('sapira-lg-preview');$('.ps-preview').append(preview);
const sample=document.createElement('div');sample.className='as-sample';$('.ps-preview').append(sample);previewLayers=makeLayer($('.ps-preview'),'sapira-layer-preview');
const optionSets={deck:Object.keys(names),look:Object.keys(looks),palette:Object.keys(palettes),mode:['fluid','pulse','wave'],response:['full','bass','mid','treble'],waveStyle:['bars','line']};
function options(){for(const [k,keys] of Object.entries(optionSets)){const el=field(k);el.replaceChildren();for(const v of keys){const o=document.createElement('option');o.value=v;o.textContent=k==='deck'?names[v]:k==='palette'&&v!=='auto'?v[0].toUpperCase()+v.slice(1):tr(v);el.append(o);}}}
function response(s,p){if(!s.real||!p.motion||reduced.matches)return zero();const bands=Array.from({length:13},(_,i)=>clamp(Number(s.bands?.[i])||0));const ranges={bass:[0,4],mid:[4,9],treble:[9,13]},range=ranges[p.response];if(!range)return {...s,bands};const chosen=bands.map((v,i)=>i>=range[0]&&i<range[1]?v:0),peak=Math.max(...chosen);return {...s,level:peak,bass:p.response==='bass'?clamp(s.bass):peak,bands:chosen};}
function draw(el,s,p){
 const active=s.real&&p.motion&&!reduced.matches&&!document.hidden;
 const energy=active?clamp((p.mode==='pulse'?s.bass:p.mode==='wave'?Math.max(...s.bands):s.level)*p.intensity/70):0;
 el.style.setProperty('--neon-glass-scale',(1+energy*.035).toFixed(4));
 el.style.setProperty('--neon-glass-light',(1+energy*p.glow/100*.24).toFixed(3));
 el.style.setProperty('--neon-glass-shear',`${(active&&p.mode==='wave'?energy*.65:0).toFixed(3)}deg`);
}
function paint(s){last=s||zero();const p=settings(),r=response(last,p),a=clamp(r.level*p.intensity/70),b=clamp(r.bass*p.intensity/70),energy=p.mode==='pulse'?b:p.mode==='wave'?Math.max(...r.bands)*.75:a;art.style.setProperty('--studio-scale',(1+energy*.045).toFixed(4));art.style.setProperty('--studio-light',(energy*p.glow/100*.65).toFixed(3));art.style.setProperty('--studio-reflection',p.reflection?(energy*.24).toFixed(3):'0');layersDraw(mainLayers,selected(),r,p);if(selected()==='glass')draw(sculpture,r,p);if(dialog.open){layersDraw(previewLayers,selected(),r,p);if(selected()==='glass')draw(preview,r,p);const label=tr(!p.motion||reduced.matches||!p.intensity?'off':last.real?'real':'quiet');if($('.ps-status').textContent!==label)$('.ps-status').textContent=label;}}
function refresh(){const p=settings(),deck=selected(),c=palettes[p.palette];for(const el of [art,dialog]){if(c)el.style.setProperty('--personal-accent',c);else el.style.removeProperty('--personal-accent');}if(c){const rgb=c.slice(1).match(/../g).map(x=>parseInt(x,16)).join(', ');art.style.setProperty('--accent',c);art.style.setProperty('--accent-rgb',rgb);}else{art.style.removeProperty('--accent');art.style.removeProperty('--accent-rgb');}const [brightness,contrast,saturation,gray]=looks[p.look];const f=p.look==='original'&&p.brightness===100&&p.hue===0?'none':`brightness(${brightness*p.brightness/100}) contrast(${contrast}) saturate(${saturation}) grayscale(${gray}) hue-rotate(${p.hue}deg)`;art.style.setProperty('--studio-filter',f);dialog.style.setProperty('--studio-filter',f);art.dataset.artworkStudio='2';art.dataset.reactiveLayers='21';dialog.dataset.previewDeck=deck;$('[data-genre-fields]').hidden=!own(genreColors,deck);for(const el of dialog.querySelectorAll('[data-rock-field]'))el.hidden=deck!=='rock';$('.as-deck-name').textContent=names[deck];sample.textContent=({prism:'△',vinyl:'◎',cassette:'▣',reel:'◉ ◉',cd:'◉',aurora:'≈',rock:'',funk:'',dance:''})[deck]||'';field('deck').value=deck;for(const k of Object.keys(defaults)){const el=field(k);if(el.type==='checkbox')el.checked=p[k];else el.value=k==='waveColor'?(p[k]||genreColors[deck]||'#58d8ff'):p[k];const out=$(`[data-value="${k}"]`);if(out)out.value=p[k]+(k==='hue'?'°':'%');}paint(last);}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(profiles));}catch{}}
function save(p){profiles[selected()]=validate({...settings(),...p});persist();refresh();}
let focusReturn=null;
function open(){if(dialog.open)return;focusReturn=document.activeElement;options();for(const el of dialog.querySelectorAll('[data-label]'))el.textContent=tr(el.dataset.label);for(const [s,k] of [['[data-reset]','reset'],['[data-all]','all'],['[data-done]','done']])$(s).textContent=tr(k);$('[data-close]').setAttribute('aria-label',tr('done'));refresh();dialog.showModal();paint(last);}
options();$('[data-close]').onclick=$('[data-done]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{if(focusReturn?.isConnected)focusReturn.focus();});
$('[data-reset]').onclick=()=>{profiles[selected()]={...defaults};persist();refresh();};$('[data-all]').onclick=()=>{if(confirm(tr('copy'))){const p={...settings()};for(const k of Object.keys(names))profiles[k]={...p};persist();refresh();}};
field('deck').onchange=()=>{gallery.setDeck(field('deck').value);refresh();};for(const k of Object.keys(defaults)){const el=field(k);el.addEventListener(['range','color'].includes(el.type)?'input':'change',()=>save({[k]:el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value}));}
$('[data-wave-reset]').onclick=()=>save({waveColor:''});
const button=document.getElementById('btn-personal-studio');if(button){button.textContent='Artwork Studio';button.addEventListener('click',open);}
new MutationObserver(()=>{last=zero();refresh();}).observe(art,{attributes:true,attributeFilter:['data-deck']});
document.addEventListener('visibilitychange',()=>{if(document.hidden)paint(zero());});reduced.addEventListener?.('change',()=>paint(last));
// Backward-compatible API consumed by the existing player and Reactive Art 1.3.
const api=Object.freeze({open,settings:()=>({...settings()}),motionEnabled:()=>settings().motion&&settings().intensity>0,scale:()=>settings().intensity/70,visualSignal:s=>response(s,settings()),paint,diagnostics:()=>({deck:selected(),profile:{...settings()},realSignal:last.real})});window.SapiraPersonalStudio=api;window.SapiraArtworkStudio=api;refresh();
})();
