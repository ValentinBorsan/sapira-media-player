/* Sapira Drive — Phase 5, local appearance preferences. No audio or network work. */
(()=>{'use strict';
const key='sapira.drive.appearance.v1', defaults={art:'prism',clock:true,clockStyle:'dial',startAmbient:false,autoTheme:false,day:'day-coast',night:'night-navy',manual:'sapphire'};
const artwork=["prism", "vinyl", "cassette", "reel", "cd", "aurora"];
const dict={
 en:{startAmbient:'Start in Ambient',design:'Design',designTitle:'Cockpit appearance',close:'Close',theme:'Theme',artwork:'Artwork',auto:'Automatic',emblem:'Original prism',clock:'Ambient clock',autoTheme:'Automatic day / night',autoNote:'Day starts at 07:00 and night at 19:00, using device time.',day:'Day theme',night:'Night theme',reset:'Reset appearance'},
 ro:{startAmbient:'Pornește în Ambient',design:'Design',designTitle:'Aspectul interfeței auto',close:'Închide',theme:'Temă',artwork:'Copertă',auto:'Automat',emblem:'Prisma originală',clock:'Ceas ambiental',autoTheme:'Automat zi / noapte',autoNote:'Tema de zi se activează la 07:00, iar cea de noapte la 19:00, după ora dispozitivului.',day:'Tema de zi',night:'Tema de noapte',reset:'Resetează aspectul'},
 it:{startAmbient:'Avvia in modalità Ambiente',design:'Design',designTitle:'Aspetto del cockpit',close:'Chiudi',theme:'Tema',artwork:'Copertina',auto:'Automatico',emblem:'Prisma originale',clock:'Orologio ambientale',autoTheme:'Giorno / notte automatici',autoNote:'Il giorno inizia alle 07:00 e la notte alle 19:00, secondo l’ora del dispositivo.',day:'Tema giorno',night:'Tema notte',reset:'Ripristina aspetto'}
};
const extra={en:{ambient:'Ambient',dim:'Night dim',wake:'Keep screen on',full:'Fullscreen',wakeUnavailable:'Screen wake lock unavailable',wakeOn:'Screen stays on while available',wakeOff:'Screen lock released',wakeFailed:'Screen wake lock not granted'},ro:{ambient:'Ambient',dim:'Reducere lumină',wake:'Menține ecranul activ',full:'Ecran complet',wakeUnavailable:'Menținerea ecranului nu este disponibilă',wakeOn:'Ecranul rămâne activ cât timp este permis',wakeOff:'Menținerea ecranului dezactivată',wakeFailed:'Menținerea ecranului nu a fost permisă'},it:{ambient:'Ambiente',dim:'Luce notturna',wake:'Mantieni schermo attivo',full:'Schermo intero',wakeUnavailable:'Blocco schermo non disponibile',wakeOn:'Schermo attivo finché consentito',wakeOff:'Blocco schermo rilasciato',wakeFailed:'Blocco schermo non concesso'}};
for(const l of Object.keys(dict))Object.assign(dict[l],extra[l]);
const clockStyles=['dial', 'analog', 'split', 'editorial', 'minimal', 'horizon', 'chronograph', 'lcd', 'orbital', 'vertical'];
Object.assign(dict.en,{clockStyle:'Ambient clock style',dial:'Digital dial',analog:'Analog',split:'Split cards',editorial:'Editorial'});
Object.assign(dict.ro,{clockStyle:'Stilul ceasului Ambient',dial:'Cadran digital',analog:'Analogic',split:'Plăcuțe retro',editorial:'Editorial'});
Object.assign(dict.it,{clockStyle:'Stile orologio Ambiente',dial:'Quadrante digitale',analog:'Analogico',split:'A palette',editorial:'Editoriale'});
Object.assign(dict.en,{minimal:'Minimal',horizon:'Horizon'});Object.assign(dict.ro,{minimal:'Minimal',horizon:'Orizont'});Object.assign(dict.it,{minimal:'Minimal',horizon:'Orizzonte'});
Object.assign(dict.en,{"chronograph": "Chronograph", "lcd": "Retro LCD", "orbital": "Orbital", "vertical": "Vertical"});
Object.assign(dict.ro,{"chronograph": "Cronograf", "lcd": "LCD retro", "orbital": "Orbital", "vertical": "Vertical"});
Object.assign(dict.it,{"chronograph": "Cronografo", "lcd": "LCD rétro", "orbital": "Orbitale", "vertical": "Verticale"});
function clean(v){return {clockStyle:clockStyles.includes(v?.clockStyle)?v.clockStyle:defaults.clockStyle,art:artwork.includes(v?.art)?v.art:defaults.art,clock:typeof v?.clock==='boolean'?v.clock:defaults.clock,startAmbient:v?.startAmbient===true,autoTheme:v?.autoTheme===true,
 day:v?.day==='day-sand'?'day-sand':defaults.day,
 night:v?.night==='night-copper'?'night-copper':defaults.night,
 manual:typeof v?.manual==='string'?v.manual:defaults.manual}}
function load(){try{return clean(JSON.parse(localStorage.getItem(key)))}catch{return {...defaults}}}
function themeForHour(h,preferences=defaults){return h>=7&&h<19?preferences.day:preferences.night}
function init(api){const $=id=>document.getElementById(id),panel=$('design-panel'),toggle=$('design-toggle'),clock=$('drive-clock'),target=$('drive-artwork');let prefs=load();
 const deck=window.createDriveDeck(target,api.media);
 try{const shared=localStorage.getItem('sapira.web.stageDeck');if(artwork.includes(shared))prefs.art=shared;}catch{}
 const home=target.parentElement,cover=home.querySelector('img');
 home.classList.add('has-design');
 const chooseArt=value=>{prefs.art=artwork.includes(value)?value:'prism';try{localStorage.setItem('sapira.web.stageDeck',prefs.art)}catch{}};
 const artNames={en:['Prism','Vinyl','Cassette','Master Reel','Optical CD','Aurora'],ro:['Prismă','Vinil','Casetofon','Magnetofon','CD optic','Auroră'],it:['Prisma','Vinile','Cassetta','Bobina Master','CD ottico','Aurora']};
 Object.assign(dict.ro,{radioOptions:'Setări radio',filterOptions:'Filtre de căutare'});Object.assign(dict.it,{radioOptions:'Opzioni radio',filterOptions:'Filtri di ricerca'});Object.assign(dict.en,{radioOptions:'Radio settings',filterOptions:'Search filters'});
 
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{window.dispatchEvent(new Event('sapira-drive-storage-error'))}};
 const lang=()=>dict[api.lang()]||dict.en;
 function language(){document.querySelectorAll('[data-d]').forEach(n=>n.textContent=lang()[n.dataset.d]||n.textContent);Array.from($('design-art').options).forEach((o,i)=>o.textContent=(artNames[api.lang()]||artNames.en)[i]);updateClock();syncAmbient()}
 function renderArt(){deck.update(prefs.art,home.classList.contains('has-cover')?cover.src:'',$('title').textContent,$('subtitle').textContent);}
 cover.addEventListener('load',renderArt);
 function updateClock(){if(!prefs.clock)return;const now=new Date();const locale={en:'en-GB',ro:'ro-RO',it:'it-IT'}[api.lang()]||'en-GB';clock.textContent=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);clock.dateTime=now.toISOString();clock.title=new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long'}).format(now)}
 function tick(){updateClock();syncAmbient();if(prefs.autoTheme){const next=themeForHour(new Date().getHours(),prefs);if(api.theme()!==next)api.setTheme(next)}}
 function sync(){
   $('design-clock-style').value=prefs.clockStyle;
   $('ambient-dial').dataset.style=prefs.clockStyle;
   $('cycle-themes').hidden=!prefs.autoTheme;
   $('theme-day').value=prefs.day;
   $('theme-night').value=prefs.night;
   $('design-start-ambient').checked=prefs.startAmbient;$('design-art').value=prefs.art;$('design-clock').checked=prefs.clock;$('design-auto').checked=prefs.autoTheme;$('design-theme').disabled=prefs.autoTheme;$('design-theme').value=api.theme();clock.hidden=!prefs.clock;renderArt();tick();$('design-theme').value=api.theme();syncAmbient() }
 function close(focus=false){panel.hidden=true;toggle.setAttribute('aria-expanded','false');if(focus)toggle.focus()}
 toggle.onclick=()=>{if(!panel.hidden){close();return}panel.hidden=false;toggle.setAttribute('aria-expanded','true');$('design-close').focus()};$('design-close').onclick=()=>close(true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();close(true)}});document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))close()});
 $('design-theme').onchange=e=>{prefs.autoTheme=false;save();api.setTheme(e.target.value);sync()};$('design-art').onchange=e=>{chooseArt(e.target.value);save();sync()};$('design-clock').onchange=e=>{prefs.clock=e.target.checked;save();sync()};for(const period of ['day','night']){
   $('theme-'+period).onchange=e=>{prefs[period]=e.target.value;save();sync()};
 }
 $('design-clock-style').onchange=e=>{prefs.clockStyle=e.target.value;save();sync()};
 $('design-start-ambient').onchange=e=>{prefs.startAmbient=e.target.checked;save()};
 $('design-auto').onchange=e=>{
   if(e.target.checked)prefs.manual=api.theme();
   prefs.autoTheme=e.target.checked;
   if(!prefs.autoTheme)api.setTheme(prefs.manual);
   save();sync();
 };$('design-reset').onclick=()=>{prefs={...defaults};chooseArt(defaults.art);save();api.setTheme('sapphire');sync()};
 const ambient=$('ambient-view');let wakeLock=null,wakeWanted=false,wakeEpoch=0,wakeMessage='',ambientOpen=false,ambientArtKey='',ambientOwnerFullscreen=false,ambientMinute='',ambientLocale='';
 function syncAmbient(){if(!ambientOpen)return;$('ambient-wake').disabled=!navigator.wakeLock?.request;const now=new Date(),locale={en:'en-GB',ro:'ro-RO',it:'it-IT'}[api.lang()]||'en-GB';const minute=Math.floor(now.getTime()/60000);if(ambientMinute!==minute||ambientLocale!==locale){ambientMinute=minute;ambientLocale=locale;
 const hours=now.getHours(),minutes=now.getMinutes(),dial=$('ambient-dial');
 dial.style.setProperty('--hour-angle',((hours%12)*30+minutes/2)+'deg');
 dial.style.setProperty('--minute-angle',(minutes*6)+'deg');
 $('clock-hours').textContent=String(hours).padStart(2,'0');
 $('clock-minutes').textContent=String(minutes).padStart(2,'0');
 $('ambient-time').textContent=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);$('ambient-date').textContent=new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long'}).format(now)}for(const id of ['title','subtitle','status'])$('ambient-'+id).textContent=$(id).textContent;for(const id of ['prev','play','next']){const src=$(id),dst=$('ambient-'+id);dst.disabled=src.disabled;dst.textContent=src.textContent;dst.setAttribute('aria-label',src.getAttribute('aria-label')||id)}if(target.parentElement!==$('ambient-art'))$('ambient-art').replaceChildren(target);renderArt();$('ambient-wake-status').textContent=wakeMessage?lang()[wakeMessage]:'';$('ambient-wake').setAttribute('aria-pressed',String(wakeWanted));}
 async function releaseWake(){wakeWanted=false;wakeEpoch++;const lock=wakeLock;wakeLock=null;try{await lock?.release()}catch{}wakeMessage='wakeOff';syncAmbient()}
 async function requestWake(){if(!ambientOpen||!wakeWanted||document.hidden||wakeLock)return;const epoch=++wakeEpoch;try{const lock=await navigator.wakeLock.request('screen');if(epoch!==wakeEpoch||!ambientOpen||!wakeWanted){await lock.release();return}wakeLock=lock;wakeMessage='wakeOn';lock.addEventListener('release',()=>{if(wakeLock===lock){wakeLock=null;wakeMessage='wakeOff';syncAmbient()}},{once:true})}catch{if(epoch===wakeEpoch){wakeWanted=false;wakeMessage='wakeFailed'}}syncAmbient()}
 function closeAmbient(){if(!ambientOpen)return;ambientOpen=false;home.append(target);releaseWake();if(ambientOwnerFullscreen&&document.fullscreenElement===document.documentElement)document.exitFullscreen?.().catch(()=>{});ambientOwnerFullscreen=false;if(ambient.open&&ambient.close)ambient.close();else{ambient.removeAttribute('open');ambient.hidden=true;}$('ambient-toggle').focus()}
 function openAmbient(){if(document.body.classList.contains('parking-active'))return;ambientOpen=true;ambientArtKey='';wakeMessage='';ambient.hidden=false;if(ambient.showModal){try{ambient.showModal()}catch{ambientOpen=false;ambient.hidden=true;return}}else ambient.setAttribute('open','');syncAmbient();$('ambient-close').focus()}
 $('ambient-toggle').onclick=openAmbient;$('ambient-close').onclick=closeAmbient;ambient.addEventListener('cancel',e=>{e.preventDefault();closeAmbient()});ambient.addEventListener('close',()=>{if(ambientOpen)closeAmbient()});$('ambient-dim').onclick=()=>{const v=ambient.classList.toggle('dim');$('ambient-dim').setAttribute('aria-pressed',String(v))};$('ambient-wake').disabled=!navigator.wakeLock?.request;$('ambient-wake').title=!navigator.wakeLock?.request?lang().wakeUnavailable:'';$('ambient-wake').onclick=()=>{if(wakeWanted)releaseWake();else{wakeWanted=true;requestWake()}};$('ambient-full').hidden=!document.documentElement.requestFullscreen;$('ambient-full').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();ambientOwnerFullscreen=false}else{await document.documentElement.requestFullscreen();ambientOwnerFullscreen=true}}catch{}};
 for(const id of ['prev','play','next'])$('ambient-'+id).onclick=()=>{$(id).click();syncAmbient()};document.addEventListener('visibilitychange',()=>{if(!document.hidden&&wakeWanted)requestWake()});window.addEventListener('pagehide',()=>{closeAmbient()});$('parking-toggle').addEventListener('click',()=>{if(ambientOpen)closeAmbient()},true);
 language();sync();const timer=setInterval(()=>{if(!document.hidden)tick()},15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});window.addEventListener('pagehide',e=>{if(!e.persisted)clearInterval(timer)});
 return {openAtStartup:()=>{if(prefs.startAmbient&&!ambientOpen)openAmbient()},source:()=>{renderArt();syncAmbient()},language,themeChanged:v=>{renderArt();syncAmbient();$('design-theme').value=v;const color=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();document.querySelector('meta[name=theme-color]')?.setAttribute('content',color)},manualTheme:()=>{if(prefs.autoTheme){prefs.autoTheme=false;save();sync()}}};
}
window.SapiraDriveDesign={init,clean,themeForHour};
})();
