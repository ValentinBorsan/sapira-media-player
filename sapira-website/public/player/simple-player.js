(()=>{
const core=window.__sapiraCore, id=s=>document.getElementById(s),dialog=id('s-dialog'),panel=id('s-options');
const translations = {
 "Anulează":["Cancel","Annulla"],
 "Ține coada deschisă":["Keep queue open","Tieni aperta la coda"],
 "Desprinde coada":["Unpin queue","Sgancia la coda"],
 "Ieși din player":["Exit player","Esci dal player"],
"Ieși din Sport": ["Exit Sport", "Esci da Sport"], "Alege muzică": ["Choose music", "Scegli musica"], "Alege un post": ["Choose a station", "Scegli una stazione"], "Alege muzică sau radio pentru antrenament.": ["Choose music or radio for your workout.", "Scegli musica o radio per il tuo allenamento."], "Post anterior": ["Previous preset", "Preselezione precedente"], "Post următor": ["Next preset", "Preselezione successiva"], "Piesa anterioară": ["Previous track", "Brano precedente"], "Piesa următoare": ["Next track", "Brano successivo"], "Salvează posturi în Radio pentru a le schimba aici.": ["Save presets in Radio to switch between them here.", "Salva le stazioni in Radio per cambiarle qui."],
 "Paletă de comenzi":["Command palette","Tavolozza dei comandi"],
"Mergi la un moment": ["Go to a moment", "Vai a un momento"], "Timp sau replică": ["Time or dialogue", "Tempo o battuta"], "Mergi": ["Go", "Vai"], "Introdu un timp valid.": ["Enter a valid time.", "Inserisci un tempo valido."], "Nicio replică găsită.": ["No matching dialogue.", "Nessuna battuta trovata."], "Înapoi la": ["Back to", "Torna a"], "Salvează fragmentul": ["Save segment", "Salva frammento"], "Fragmente": ["Segments", "Frammenti"], "Nume fragment": ["Segment name", "Nome del frammento"], "Reia cu 10 secunde înainte": ["Resume 10 seconds earlier", "Riprendi 10 secondi prima"], "Redeschide fișierul original.": ["Reopen the original file.", "Riapri il file originale."], "Niciun fragment salvat.": ["No saved segments.", "Nessun frammento salvato."], "Elimină": ["Remove", "Rimuovi"], "Salvarea a eșuat.": ["Could not save.", "Salvataggio non riuscito."], "Repetă replica": ["Repeat this line", "Ripeti la battuta"],
 "Înapoi 10 secunde":["Back 10 seconds","Indietro di 10 secondi"],
 "Înainte 10 secunde":["Forward 10 seconds","Avanti di 10 secondi"],
 "Alege alt post":["Choose another station","Scegli un’altra stazione"],
 "Ultimul post":["Last station","Ultima stazione"],
 "Se conectează…":["Connecting…","Connessione…"],
 "Se încearcă o sursă alternativă…":["Trying another source…","Ricerca di una sorgente alternativa…"],
 "Postul nu răspunde.":["Station is not responding.","La stazione non risponde."],
 "Salvează ca playlist":["Save as playlist","Salva come playlist"],
 "Coada este goală.":["The queue is empty.","La coda è vuota."],
 "Continuă de la":["Resume from","Riprendi da"],
 "Importă M3U":["Import M3U","Importa M3U"],
 "Exportă coada M3U":["Export queue as M3U","Esporta coda M3U"],
 "Limbă": [
  "Language",
  "Lingua"
 ],
 "Player simplificat": [
  "Simple player",
  "Player semplice"
 ],
 "Surse și instrumente": [
  "Sources and tools",
  "Sorgenti e strumenti"
 ],
 "Mod de ascultare": [
  "Listening mode",
  "Modalità di ascolto"
 ],
 "Muzică": [
  "Music",
  "Musica"
 ],
 "Bibliotecă": [
  "Library",
  "Libreria"
 ],
 "Ce ascultăm?": [
  "What shall we play?",
  "Cosa ascoltiamo?"
 ],
 "Ce deschidem?": [
  "What would you like to open?",
  "Cosa vuoi aprire?"
 ],
 "Alege muzică, video, fotografii sau radio.": [
  "Choose music, video, photos or radio.",
  "Scegli musica, video, foto o radio."
 ],
 "Alege un fișier sau un post de radio.": [
  "Choose a file or a radio station.",
  "Scegli un file o una stazione radio."
 ],
 "Deschide fișier": [
  "Open file",
  "Apri file"
 ],
 "Poziție de redare": [
  "Playback position",
  "Posizione di riproduzione"
 ],
 "Anterior": [
  "Previous",
  "Precedente"
 ],
 "Următor": [
  "Next",
  "Successivo"
 ],
 "Redă": [
  "Play",
  "Riproduci"
 ],
 "Comenzi de redare": [
  "Playback controls",
  "Controlli di riproduzione"
 ],
 "Ecran complet": [
  "Full screen",
  "Schermo intero"
 ],
 "Somn": [
  "Sleep timer",
  "Timer di spegnimento"
 ],
 "Imagine în imagine": [
  "Picture in picture",
  "Picture in picture"
 ],
 "Viteză": [
  "Speed",
  "Velocità"
 ],
 "Viteză de redare": [
  "Playback speed",
  "Velocità di riproduzione"
 ],
 "Subtitrare": [
  "Subtitles",
  "Sottotitoli"
 ],
 "Captură": [
  "Capture frame",
  "Cattura fotogramma"
 ],
 "Versuri": [
  "Lyrics",
  "Testi"
 ],
 "Marcaj": [
  "Bookmark",
  "Segnalibro"
 ],
 "Volum": [
  "Volume",
  "Volume"
 ],
 "Oprește sunetul": [
  "Mute",
  "Disattiva audio"
 ],
 "Reactivează sunetul": [
  "Unmute",
  "Riattiva audio"
 ],
 "Închide ajustările": [
  "Close adjustments",
  "Chiudi regolazioni"
 ],
 "Navigare player": [
  "Player navigation",
  "Navigazione player"
 ],
 "Adaugă fișiere": [
  "Add files",
  "Aggiungi file"
 ],
 "Alege postul": [
  "Choose station",
  "Scegli stazione"
 ],
 "Coadă": [
  "Queue",
  "Coda"
 ],
 "← Player simplu": [
  "← Simple player",
  "← Player semplice"
 ],
 "Închide": [
  "Close",
  "Chiudi"
 ],
 "Titlu": [
  "Title",
  "Titolo"
 ],
 "Artist": [
  "Artist",
  "Artista"
 ],
 "Caută pe LRCLIB": [
  "Search LRCLIB",
  "Cerca su LRCLIB"
 ],
 "Caută online": [
  "Search online",
  "Cerca online"
 ],
 "Organizare": [
  "Organize",
  "Organizza"
 ],
 "Subtitrări": [
  "Subtitles",
  "Sottotitoli"
 ],
 "Imagine": [
  "Picture",
  "Immagine"
 ],
 "Capitole": [
  "Chapters",
  "Capitoli"
 ],
 "Căutare": [
  "Search",
  "Cerca"
 ],
 "Oprește temporizatorul": [
  "Turn off timer",
  "Disattiva timer"
 ],
 "minute": [
  "minutes",
  "minuti"
 ],
 "Photo Lab · Ajustare, transformare și export": [
  "Photo Lab · Adjust, transform and export",
  "Photo Lab · Regola, trasforma ed esporta"
 ],
 "Dezactivează modul Sport": [
  "Turn off Sport mode",
  "Disattiva modalità Sport"
 ],
 "Activează modul Sport": [
  "Turn on Sport mode",
  "Attiva modalità Sport"
 ],
 "Aspect": [
  "Appearance",
  "Aspetto"
 ],
 "Pluginuri": [
  "Plugins",
  "Plugin"
 ],
 "Cărți audio": [
  "Audiobooks",
  "Audiolibri"
 ],
 "Spațiul complet": [
  "Full workspace",
  "Interfaccia completa"
 ],
 "Prismă": [
  "Prism",
  "Prisma"
 ],
 "Casetofon": [
  "Cassette",
  "Cassetta"
 ],
 "Vinil": [
  "Vinyl",
  "Vinile"
 ],
 "Magnetofon": [
  "Reel to reel",
  "Registratore a bobine"
 ],
 "Auroră": [
  "Aurora",
  "Aurora"
 ],
 "Setează B": [
  "Set B",
  "Imposta B"
 ],
 "Redarea s-a întrerupt.": [
  "Playback interrupted.",
  "Riproduzione interrotta."
 ],
 "În direct": [
  "Live",
  "In diretta"
 ],
 "În redare": [
  "Playing",
  "In riproduzione"
 ],
 "În pauză": [
  "Paused",
  "In pausa"
 ],
 "Reîncearcă": [
  "Retry",
  "Riprova"
 ],
 "Pauză": [
  "Pause",
  "Pausa"
 ],
 "din": [
  "of",
  "di"
 ]
};
function tr(key){
 const words=translations[key],language=core.getLanguage();
 return !words || language==='ro' ? key : words[language==='it'?1:0];
}
const languageBindings=[];
function bindLanguage(root){
 if(!root)return;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 while(walker.nextNode()){
  const node=walker.currentNode, original=node.nodeValue, key=original.trim();
  if(Object.hasOwn(translations,key))languageBindings.push(()=>node.nodeValue=original.replace(key,tr(key)));
 }
 for(const element of [root,...root.querySelectorAll('[title],[aria-label]')]){
  for(const name of ['title','aria-label']){
   const key=element.getAttribute(name);
   if(Object.hasOwn(translations,key))languageBindings.push(()=>element.setAttribute(name,tr(key)));
  }
 }
}
for(const name of ['simple','s-return','s-dialog','sport-screen','full-player-exit'])bindLanguage(id(name));
let active=null, full=false, mode='empty', currentPanel='';
const art=id('audio-art'), artSlot=document.createComment('Artwork'), artHost=id('s-art');
art.before(artSlot);
const screen=id('s-screen'), photoPanel=id('s-photo-panel'), tools=id('photo-tools');
const stageSlot=document.createComment('Stage'), toolsSlot=document.createComment('Photo controls');
core.stage.before(stageSlot);tools.before(toolsSlot);
function mount(node,parent,before=null){
 if(node.parentNode===parent && (!before||node.nextSibling===before))return;
 if(parent.moveBefore)parent.moveBefore(node,before);
 else parent.insertBefore(node,before);
}
const cinema=id('sapira-cinema'), lyrics=id('lyrics-panel'), lyricsSlot=document.createComment('Lyrics');
lyrics.before(lyricsSlot);
const onlineForm=document.createElement('form');
onlineForm.className='s-online';
onlineForm.hidden=true;
onlineForm.innerHTML='<label>Titlu<input name="title" required></label><label>Artist<input name="artist"></label><button>Caută pe LRCLIB</button>';
const onlineButton=document.createElement('button');
onlineButton.type='button';onlineButton.textContent='Caută online';
lyrics.querySelector('.lyrics-bar-tools').prepend(onlineButton);
lyrics.querySelector('.lyrics-top-bar').after(onlineForm);
onlineButton.onclick=()=>{
 onlineForm.hidden=!onlineForm.hidden;
 onlineButton.setAttribute('aria-expanded',String(!onlineForm.hidden));
 if(!onlineForm.hidden){
  onlineForm.elements.title.value=id('current-title').textContent.trim();
  onlineForm.elements.artist.value=id('artist')?.hidden?'':(id('artist')?.textContent.trim()||'');
  onlineForm.elements.title.focus();
 }
};
onlineForm.onsubmit=e=>{
 e.preventDefault();const title=onlineForm.elements.title.value.trim();if(!title)return;
 core.searchLyrics({title,artist:onlineForm.elements.artist.value.trim()});
 onlineForm.hidden=true;onlineButton.setAttribute('aria-expanded','false');onlineButton.focus();
};
bindLanguage(onlineForm);bindLanguage(onlineButton);
const library=id('sapira-library');
if(library){
 for(const [label,target] of [['Importă M3U','playlist-import'],['Exportă coada M3U','playlist-export']]){
  const button=document.createElement('button');
  button.type='button';button.className='secondary s-m3u';button.textContent=label;
  button.dataset.target=target;
  button.onclick=()=>{library.close();invoke(target)};
  bindLanguage(button);library.querySelector(".lib-extra-tools").append(button);
 }
}else{id('s-browse').hidden=true;}
const fill=(slider,percent)=>slider.parentElement.style.setProperty('--fill',Math.min(100,Math.max(0,percent))+'%');
let lastAudible=1;
id('s-mute').onclick=()=>{
 const level=core.getCombinedVolume();
 if(level>0&&!core.media.muted){lastAudible=level;core.setCombinedVolume(0)}
 else core.setCombinedVolume(level||lastAudible);
 update();
};
const cinemaSections=[...cinema.querySelectorAll('.cinema-section')];
const chapterSection=document.createElement('section');
chapterSection.className='cinema-section';
const chapterHeading=cinemaSections[1].querySelector('[data-cinema="chapter"]');
while(chapterHeading.nextSibling)chapterSection.append(chapterHeading.nextSibling);
chapterSection.prepend(chapterHeading);
cinemaSections[1].after(chapterSection);
const sections=[cinemaSections[0],cinemaSections[1],chapterSection,cinemaSections[2]];
const tabs=document.createElement('div');tabs.className='s-cinetabs';
function chooseCinemaTab(index){
 [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
 sections.forEach((section,i)=>section.hidden=i!==index);
}
for(const [i,name] of ['Subtitrări','Imagine','Capitole','Căutare'].entries()){
 const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>chooseCinemaTab(i);tabs.append(b);
}
bindLanguage(tabs);cinema.querySelector('.cinema-head').after(tabs);
chooseCinemaTab(0);
function cinemaTools(index){
 chooseCinemaTab(index);
 invoke('sapira-cinema-open');
 if(cinema.open){tabs.children[index].focus({preventScroll:true});cinema.scrollIntoView({block:'nearest'});}
}
id('s-cinema').onclick=()=>cinema.open?cinema.close():cinemaTools(1);
id('s-subs').onclick=()=>cinemaTools(0);
id('s-lyrics').onclick=()=>{core.toggleLyrics();if(core.isLyricsOpen())lyrics.scrollIntoView({block:'nearest'})};
id('s-volume').oninput=e=>{core.setCombinedVolume(Number(e.target.value)/100);update()};
const rates=id('s-rate');for(const opt of id('speed-select').options)rates.append(opt.cloneNode(true));
rates.onchange=()=>{const source=id('speed-select');source.value=rates.value;source.dispatchEvent(new Event('change',{bubbles:true}))};
id('s-sleep').onclick=()=>openPanel('Somn');
function view(expanded){
 full=expanded;
 if(cinema.open)cinema.close();
 mount(cinema,full?document.body:id('s-cinepanel'));
 if(full)mount(lyrics,lyricsSlot.parentNode,lyricsSlot.nextSibling);else mount(lyrics,id('s-words'));
 if(full){
  mount(core.stage,stageSlot.parentNode,stageSlot.nextSibling);
  mount(art,artSlot.parentNode,artSlot.nextSibling);
  mount(tools,toolsSlot.parentNode,toolsSlot.nextSibling);
 }else{
  mount(art,artHost);mount(core.stage,screen);mount(tools,photoPanel);
 }
 document.body.classList.toggle('simple-view',!full);
 id('simple').hidden=full;id('s-return').hidden=!full;
 if(full)id('s-return').focus();
}
function detect(file){
 if(!file)return 'empty';
 if(core.isPhoto(file))return 'photo';
 if(file._remoteAudio)return 'music';
 if(file._isStream&&!file._remoteVideo&&!file._remoteAudio)return 'radio';
 if(file._remoteVideo||file.type?.startsWith('video/')||/\.(mp4|webm|mov|m4v|mkv|ogv|avi|mpe?g|ts|m2ts)$/i.test(file.name)||core.media.videoWidth>0)return 'cinema';
 return 'music';
}
let lastMusic=null,lastRadio=null;
const lastStationKey='sapira.web.lastStation.v1';
let radioState='connecting',radioSince=0;
function radioPhase(state){radioState=state;radioSince=Date.now();}
document.addEventListener('sapira:streamselect',()=>radioPhase('connecting'));
document.addEventListener('sapira:radio-state',e=>{
 if(core.getFiles()[core.getCurrent()]===e.detail.file)radioPhase(e.detail.state);
});
document.addEventListener('sapira:streamplaying',()=>{
 const f=core.getFiles()[core.getCurrent()];
 if(!f?._isStream||f._remoteVideo||f._remoteAudio||!/^https:\/\//i.test(f._streamUrl))return;
 radioPhase('live');
 try{sapiraStorage.setItem(lastStationKey,JSON.stringify({name:f._streamTitle||f.name,url:f._streamUrl,id:f._stationId,country:f._streamCountry,query:f._searchQuery,artist:f._streamArtist}))}catch{}
});
function storedStation(){
 try{const item=JSON.parse(sapiraStorage.getItem(lastStationKey));return item?.name&&/^https:\/\//i.test(item.url)?item:null}catch{return null}
}
for(const [button,offset] of [['s-back10',-10],['s-forward10',10]]){
 id(button).onclick=()=>{const m=core.media;if(mode==='cinema'&&Number.isFinite(m.duration))m.currentTime=Math.max(0,Math.min(m.duration,m.currentTime+offset));update()};
}
core.media.addEventListener('play',()=>{if(mode==='radio'&&radioState==='paused')radioPhase('connecting')});
core.media.addEventListener('pause',()=>{if(mode==='radio'&&radioState==='live')radioPhase('paused')});

function rememberSource(file,kind){
 if(kind==='music')lastMusic=file;
 if(kind==='radio')lastRadio=file;
}
function switchSource(target){
 const files=core.getFiles(),current=files[core.getCurrent()],kind=detect(current);
 rememberSource(current,kind);
 const previous=target==='music'?lastMusic:lastRadio;
 let index=files.indexOf(previous);
 if(index<0)index=files.findIndex(f=>target==='radio' ? f._isStream&&!f._remoteVideo&&!f._remoteAudio :
  (!f._isStream||f._remoteAudio)&&!core.isPhoto(f)&&(core.getFileFormat(f)?.kind==='audio'||f.type?.startsWith('audio/')));
 if(kind!==target&&index>=0){core.select(index,true);update();return}
 if(target==='radio'&&kind!=='radio'&&storedStation())openPanel('Ultimul post');else if(target==='radio')invoke('btn-radio');else if(library)invoke('sapira-library-open');else invoke('open');
}
id('s-music').onclick=()=>switchSource('music');
id('s-radio').onclick=()=>switchSource('radio');
function showPhotoPanel(){dialog.close();photoPanel.hidden=false;id('s-hide-photo').focus();}
id('s-hide-photo').onclick=()=>{photoPanel.hidden=true;id('s-more').focus()};
function invoke(key){if(dialog.open)dialog.close();id(key)?.click()}
const nowFile=()=>core.getFiles()[core.getCurrent()];
const clipKey='sapira.web.savedSegments.v1';
function clips(){
 try{const items=JSON.parse(sapiraStorage.getItem(clipKey)||'[]');return Array.isArray(items)?items:[];}catch{return [];}
}
function writeClips(items){
 try{sapiraStorage.setItem(clipKey,JSON.stringify(items));return true;}catch{core.showToast(tr('Salvarea a eșuat.'),'error');return false;}
}
const back=id('s-jump-back');
let backTimer;
function jump(time){
 const m=core.media;if(!Number.isFinite(m.duration))return;
 const prev=m.currentTime,file=nowFile(),loop=core.getLoop();
 if(loop.b!==null&&(time<loop.a||time>=loop.b))core.clearLoop();
 m.currentTime=Math.max(0,Math.min(time,m.duration));dialog.close();update();
 back.textContent=tr('Înapoi la')+' '+core.formatTime(prev);back.hidden=false;
 back.onclick=()=>{if(nowFile()===file){if(loop.b!==null)core.applyLoop(loop.a,loop.b);m.currentTime=prev;}back.hidden=true;update();};
 clearTimeout(backTimer);backTimer=setTimeout(()=>back.hidden=true,8000);
}
function inputField(label,placeholder){
 const input=document.createElement('input');input.type='text';input.setAttribute('aria-label',tr(label));input.placeholder=placeholder;panel.append(input);return input;
}
function jumpPanel(){
 const input=inputField('Timp sau replică',tr('Timp sau replică')+' · 12:30 / −20');
 const results=document.createElement('div');panel.append(results);
 function refresh(){
  results.replaceChildren();const q=input.value.trim().replace(/^−/,'-');if(!q)return;
  function result(text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=fn;results.append(b);}
  if(/^[+\-\d:]+$/.test(q)){
   let time;
   if(/^[+-]\d+$/.test(q))time=core.media.currentTime+Number(q);
   else if(/^\d+(?::[0-5]\d){0,2}$/.test(q))time=q.split(':').reduce((n,v)=>60*n+Number(v),0);
   if(!Number.isFinite(time)||time<0||time>core.media.duration){results.textContent=tr('Introdu un timp valid.');return;}
   result(tr('Mergi')+' · '+core.formatTime(time),()=>jump(time));return;
  }
  const state=core.getSubtitles();
  const matches=SapiraCinema.search(state.cues,q,state.delay,20);
  if(!matches.length)results.textContent=tr('Nicio replică găsită.');
  for(const row of matches){
   const start=Math.max(0,core.voiceTime(row.start)+state.delay),end=Math.min(core.media.duration,core.voiceTime(row.end)+state.delay);
   result(core.formatTime(start)+' · '+SapiraCinema.plain(row.text),()=>jump(start));
   if(end>start)result(tr('Repetă replica'),()=>{core.applyLoop(start,end);dialog.close();core.startPlayback();update();});
  }
 }
 input.oninput=refresh;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click();}};
 queueMicrotask(()=>input.focus());
}
function savePanel(){
 const file=nowFile(),{a,b}=core.getLoop();if(!file||file._isStream||b===null)return;
 const key=core.fileKey(file),label=core.formatTime(a)+' – '+core.formatTime(b);
 const input=inputField('Nume fragment',tr('Nume fragment'));input.maxLength=100;
 const save=option(tr('Salvează fragmentul')+' · '+label,()=>{
  const existing=clips().filter(c=>!(c.key===key&&c.a===a&&c.b===b));
  if(writeClips([{key,a,b,name:input.value.trim()||label,file:file.name},...existing]))dialog.close();
 });input.onkeydown=e=>{if(e.key==='Enter')save.click();};queueMicrotask(()=>input.focus());
}
function clipsPanel(){
 const items=clips();
 if(!items.length){const p=document.createElement('p');p.textContent=tr('Niciun fragment salvat.');panel.append(p);}
 for(const clip of items){
  option(clip.name+' · '+clip.file+' · '+core.formatTime(clip.a)+'–'+core.formatTime(clip.b),async()=>{
   let file=core.getFiles().find(f=>!f._isStream&&core.fileKey(f)===clip.key);
   if(!file){try{[file]=await window.__sapiraLibrary.resolveKeys([clip.key]);}catch{}}
   if(!file){core.showToast(tr('Redeschide fișierul original.'),'info');return;}
   if(!core.getFiles().includes(file))core.addFiles([file]);
   function play(){if(nowFile()===file&&core.applyLoop(clip.a,clip.b)){core.startPlayback();update();}}
   dialog.close();
   if(nowFile()===file&&core.media.readyState>=1)play();
   else{core.select(core.getFiles().indexOf(file),false);core.media.addEventListener('loadedmetadata',play,{once:true});}
  });
  const remove=option(tr('Elimină'),()=>{if(writeClips(clips().filter(c=>!(c.key===clip.key&&c.a===clip.a&&c.b===clip.b))))openPanel('Fragmente');});
  remove.setAttribute('aria-label',tr('Elimină')+' '+clip.name);
 }
}
id('s-time').onclick=()=>openPanel('Mergi la un moment');
id('s-save-clip').onclick=()=>openPanel('Salvează fragmentul');
id('s-context').onclick=()=>{const file=nowFile();if(!file)return;const pos=core.getSavedPosition(file);id('resume-play').click();core.media.currentTime=Math.max(0,pos-10);update();};
if(library){const btn=document.createElement('button');btn.className='secondary';btn.textContent='Fragmente';bindLanguage(btn);library.querySelector('.lib-extra-tools').append(btn);btn.onclick=()=>{library.close();openPanel('Fragmente');};}
function option(name,action){const b=document.createElement('button');b.textContent=name;b.onclick=action;panel.append(b);return b}
const dockViewport=matchMedia('(min-width: 840px) and (min-height: 580px) and (orientation: landscape)');
const dock=id('s-dock'),dockList=id('s-dock-list'),pinKey='sapira.web.queuePinned';
let pinned=false, dockFiles=[];
try{pinned=sapiraStorage.getItem(pinKey)==='true';}catch{}
function renderQueuePanel(target,docked){
 function queueOption(title,action){
  const button=document.createElement('button');button.type='button';button.textContent=title;button.onclick=action;target.append(button);return button;
 }
  const group=document.createElement('div');group.className='s-queue-modes';
  for(const key of ['shuffle','repeat']){
   const source=id(key),button=document.createElement('button');
   function sync(){
    button.textContent=source.textContent.trim();
    button.setAttribute('aria-pressed',String(key==='shuffle'?core.getShuffle():core.getRepeat()!==0));
   }
   button.dataset.modeKey=key;button.type='button';button.onclick=()=>{source.click();sync()};
   sync();group.append(button);
  }
  target.append(group);
  const files=core.getFiles();
  if(window.__sapiraPlaylists && window.__sapiraLibrary && files.some(file=>!file._isStream||file._jamendoId)){
    queueOption(tr('Salvează ca playlist'),()=>window.__sapiraPlaylists.saveQueue());
  }
  if(!files.length){
   const empty=document.createElement('p');empty.textContent=tr('Coada este goală.');target.append(empty);
   queueOption(tr('Adaugă fișiere'),()=>invoke('open'));
  }
  files.forEach((f,i)=>{
   const row=queueOption(f._streamTitle||f.name,()=>{const index=core.getFiles().indexOf(f);if(!docked)dialog.close();if(index>=0)core.select(index,true)});
   row.dataset.queueIndex=i;
   if(i===core.getCurrent())row.setAttribute('aria-current','true');
   const tracks=SapiraMediaLists.chapters.get(f);
   if(tracks?.length){
    const group=document.createElement('details'),head=document.createElement('summary');
    head.textContent=SapiraMediaLists.t(3)+' · '+tracks.length;group.className='s-cue';group.append(head);target.append(group);
    for(const track of tracks){
      const b=document.createElement('button');b.type='button';
      b.textContent=track.number+' · '+(track.title||f.name)+' · '+core.formatTime(track.start);
      b.onclick=()=>{
        const idx=core.getFiles().indexOf(f);if(idx<0)return;
        if(!docked)dialog.close();if(nowFile()!==f)core.select(idx,false);
        core.media.currentTime=track.start;core.startPlayback();
      };group.append(b);
    }
   }
  });
}
function refreshDock(force=false){
 if(dock.hidden)return;
 const files=core.getFiles();
 if(force || !SapiraQueueLogic.same(files,dockFiles)){
  dockFiles=files.slice();dockList.replaceChildren();renderQueuePanel(dockList,true);
 }
 for(const row of dockList.querySelectorAll('[data-queue-index]')){
  if(+row.dataset.queueIndex===core.getCurrent())row.setAttribute('aria-current','true');
  else row.removeAttribute('aria-current');
 }
 for(const button of dockList.querySelectorAll('[data-mode-key]')){
  const key=button.dataset.modeKey;
  button.textContent=id(key).textContent.trim();
  button.setAttribute('aria-pressed',String(key==='shuffle'?core.getShuffle():core.getRepeat()!==0));
 }
}
function syncDock(){
 const show=pinned&&dockViewport.matches;
 dock.hidden=!show;id('simple').classList.toggle('has-queue',show);
 const trigger=id('s-queue');
 if(show){trigger.removeAttribute('aria-haspopup');trigger.setAttribute('aria-controls',dock.id);}
 else{trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',dialog.id);}
 id('s-pin').hidden=currentPanel!=='Coadă'||!dockViewport.matches;
 if(show&&dialog.open&&currentPanel==='Coadă')dialog.close();
 refreshDock(true);
}
function setDock(value){
 pinned=value;try{sapiraStorage.setItem(pinKey,String(value));}catch{}
 syncDock();(value?id('s-unpin'):id('s-queue')).focus();
}
id('s-pin').onclick=()=>setDock(true);
id('s-unpin').onclick=()=>setDock(false);
dockViewport.addEventListener('change',syncDock);
let dockUpdatePending=false;
function scheduleDock(){
 if(dock.hidden||dockUpdatePending)return;
 dockUpdatePending=true;queueMicrotask(()=>{dockUpdatePending=false;refreshDock();});
}
for(const event of ['sapira:playback-selection','sapira:queue-state','sapira:queuechange'])
 document.addEventListener(event,scheduleDock);
let queuePanelPending=false;
for(const event of ['sapira:queue-state','sapira:queuechange'])document.addEventListener(event,()=>{if(queuePanelPending)return;queuePanelPending=true;queueMicrotask(()=>{queuePanelPending=false;if(dialog.open&&currentPanel==='Coadă')openPanel('Coadă');});});
document.addEventListener('sapira:cue',()=>{refreshDock(true);if(dialog.open&&currentPanel==='Coadă')openPanel('Coadă');});
function openPanel(type){
 if(type==='Coadă'&&!dock.hidden){id('s-unpin').focus();return;}
 currentPanel=type;panel.replaceChildren();id('s-heading').textContent=tr(type);
 if(type==='Mergi la un moment')jumpPanel();
 if(type==='Salvează fragmentul')savePanel();
 if(type==='Fragmente')clipsPanel();
 if(type==='Ultimul post'){
  const st=storedStation();
  if(st)option(st.name,()=>{dialog.close();core.addStream(st.url,st.name,{stationId:st.id,title:st.name,countryCode:st.country,artist:st.artist,searchQuery:st.query,autoplay:true})});
  option(tr('Alege alt post'),()=>invoke('btn-radio'));
 }
 if(type==='Somn'){
 for(const minutes of [15,30,60,90,0])option(minutes?minutes+' '+tr('minute'):tr('Oprește temporizatorul'),()=>{
 document.querySelector('#sleep-menu [data-sleep="'+minutes+'"]').click();dialog.close();update();
 });
 }
 if(type==='Coadă'){renderQueuePanel(panel,false);}
 id('s-pin').hidden=type!=='Coadă'||!dockViewport.matches;
 if(type==='Studio'){
 if(window.sapiraEditors && nowFile() instanceof Blob && (mode==='music'||mode==='cinema'))option(window.sapiraEditors.label(mode==='music'?'audio':'video'),()=>{dialog.close();window.sapiraEditors.open();});
 if(mode==='photo'){
  option(tr('Photo Lab · Ajustare, transformare și export'),showPhotoPanel);
 }else if(mode!=='cinema'){
 option('Artwork',()=>openPanel('Artwork'));
 if(window.SapiraPersonalStudio)option('Artwork Studio',()=>{dialog.close();window.SapiraPersonalStudio.open();});
 if(mode==='empty')option('Audio Lab',()=>invoke('sapira-audio-lab-open'));
 const sport=document.documentElement.dataset.sapiraMode==='sport';
 option(tr(sport?'Dezactivează modul Sport':'Activează modul Sport'),()=>{dialog.close();document.querySelector('.adaptive-modes [data-mode="'+(sport?'auto':'sport')+'"]').click()});
 }
 option(tr('Aspect'),()=>openPanel('Aspect'));
 if(window.__sapiraPlugins){
  option(tr('Pluginuri'),()=>{dialog.close();window.__sapiraPlugins.open();});
  if(window.__sapiraPlugins.isEnabled(window.__sapiraPlugins.IDS.LIBRIVOX)){
   option(tr('Cărți audio'),()=>{dialog.close();window.__sapiraPlugins.openAudiobooks();});
  }
 }
 option('Backup',()=>invoke('btn-backup'));
 }
 if(type==='Artwork'){
  const gallery=window.__sapiraArtworks;
  const plug=window.__sapiraPlugins;
  const activePlugScene=plug?.getActiveScene?.()||null;
  for(const [key,name] of Object.entries({prism:'Prismă',cassette:'Casetofon',vinyl:'Vinil',reel:'Magnetofon',cd:'Compact disc',aurora:'Auroră',rock:'Rock',funk:'Funk',dance:'Dance',glass:'Liquid Glass'})){
   const choice=option(tr(name),()=>{plug?.clearScene?.();gallery.setDeck(key);dialog.close();id('s-more').focus()});
   choice.setAttribute('aria-pressed',String(!activePlugScene && gallery.getDeck()===key));
  }
  if(plug?.isEnabled(plug.IDS.ANALOG_VU)){
   const c=option('Analog VU & Scope',()=>{plug.setScene('analog-vu');dialog.close();id('s-more').focus()});
   c.setAttribute('aria-pressed',String(activePlugScene==='analog-vu'));
  }
  if(plug?.isEnabled(plug.IDS.SPECTRUM_RACK)){
   const c=option('Neon Spectrum Rack',()=>{plug.setScene('spectrum-rack');dialog.close();id('s-more').focus()});
   c.setAttribute('aria-pressed',String(activePlugScene==='spectrum-rack'));
  }
 }
 if(type==='Aspect'){for(const input of document.querySelectorAll('input[name=theme]'))option(input.labels[0].textContent.trim(),()=>{input.click();dialog.close()});}
 if(!dialog.open)dialog.showModal();
}
id('s-more').onclick=()=>openPanel('Studio');id('s-close').onclick=()=>dialog.close();id('s-queue').onclick=()=>openPanel('Coadă');
id('s-return').onclick=()=>{view(false);id('s-more').focus()};
for(const b of document.querySelectorAll('#simple [data-open]'))b.onclick=()=>invoke(b.dataset.open);
id('s-seek').oninput=e=>{if(Number.isFinite(core.media.duration)){core.media.currentTime=core.media.duration*e.target.value/1000;update()}};
id('s-play').onclick=()=>{if(((core.media.error&&!core.isDirectRadio?.())||mode==='radio'&&radioState==='failed')&&active)core.select(core.getCurrent(),true);else if(mode==='radio'&&core.isDirectRadio?.()&&(core.isRadioConnecting?.()||radioState==='alternate'))core.pausePlayback();else if(mode==='radio'&&radioState==='blocked')core.startPlayback();else invoke('play')};
function update(){
 const file=core.getFiles()[core.getCurrent()],media=core.media;
 const resume=id('s-resume'),position=file?core.getSavedPosition(file):0;
 resume.hidden=!file||id('resume').hidden||!position;
 id('s-context').hidden=resume.hidden||position<10||media.duration<60;id('s-context').disabled=media.readyState<1;
 if(!resume.hidden){resume.textContent=tr('Continuă de la')+' '+core.formatTime(position);resume.disabled=media.readyState<1;}
 const exportButton=library?.querySelector('[data-target="playlist-export"]');
 if(exportButton)exportButton.disabled=!core.getFiles().length;
 const nextMode=detect(file), changed=file!==active||mode!==nextMode;
 if(changed){
  back.hidden=true;if(dialog.open&&['Mergi la un moment','Salvează fragmentul'].includes(currentPanel))dialog.close();
  onlineForm.hidden=true;onlineButton.setAttribute('aria-expanded','false');active=file;mode=nextMode;photoPanel.hidden=true;
  const visual=mode==='photo'||mode==='cinema';
  screen.hidden=!visual;artHost.hidden=visual;
  id('simple').dataset.mode=mode;
  if(dialog.open && ['Studio','Artwork','Coadă'].includes(currentPanel))openPanel(currentPanel==='Artwork'?'Studio':currentPanel);
 }
 rememberSource(file,mode);
 id('s-music').setAttribute('aria-pressed',String(mode==='music'&&!window.__sapiraJamendo?.isOpen?.()));
 id('s-radio').setAttribute('aria-pressed',String(mode==='radio'&&!window.__sapiraJamendo?.isOpen?.()));
 id('s-stations').hidden=mode!=='radio';
 const video=mode==='cinema',song=mode==='music',audio=song||mode==='radio';
 for(const key of ['s-back10','s-forward10']){id(key).hidden=!video;id(key).disabled=!Number.isFinite(media.duration)}
 id('s-other-station').hidden=mode!=='radio'||radioState!=='failed';
 id('s-quick').hidden=!(video||audio);
 for(const item of id('s-quick').querySelectorAll('[data-kind]')){
  item.hidden=!(item.dataset.kind==='video'?video:item.dataset.kind==='timed'?song||video:item.dataset.kind==='song'?song:audio);
 }
 id('s-pip').disabled=!document.pictureInPictureEnabled||!media.videoWidth;
 id('s-cinema').disabled=id('s-subs').disabled=!(video&&media.videoWidth&&Number.isFinite(media.duration));
 id('s-cinema').setAttribute('aria-expanded',String(cinema.open));
 const volume=media.muted?0:Math.round(core.getCombinedVolume()*100);
 fill(id('s-volume'),volume/2);id('s-mute').setAttribute('aria-pressed',String(!volume||media.muted));id('s-mute').setAttribute('aria-label',tr((!volume||media.muted)?'Reactivează sunetul':'Oprește sunetul'));id('s-volume').value=volume;id('s-vpct').value=volume+'%';
 id('s-volume').setAttribute('aria-valuetext',volume+'%');
 rates.value=String(media.playbackRate);
 const timer=id('btn-sleep');id('s-sleep').textContent=timer.classList.contains('active')?tr('Somn')+' · '+timer.querySelector('span').textContent:tr('Somn');
 const loop=core.getLoop();id('s-save-clip').hidden=!file||file._isStream||loop.b===null||!(song||video);id('s-loop').textContent=loop.b!==null?'A–B ✓':loop.a!==null?tr('Setează B'):'A–B';
 id('s-lyrics').setAttribute('aria-pressed',String(core.isLyricsOpen()));
 id('s-start').hidden=!!file;id('s-active').hidden=!file;id('s-nav').hidden=!file;
 const titleEl=id('s-title'),titleText=file?(file._streamTitle||id('current-title').textContent||file.name):tr('Ce deschidem?');
 titleEl.textContent=titleText;
 titleEl.title=titleText.length>36?titleText:'';
 titleEl.dataset.len=titleText.length>72?'xl':titleText.length>36?'lg':'sm';
 id('s-play').hidden=mode==='photo';
 if(!file){id('s-status').textContent=tr('Alege muzică, video, fotografii sau radio.');return}
 if(mode==='photo'){id('s-status').textContent=['Photo Lab',id('photo-dimensions').textContent,id('status').textContent].filter(Boolean).join(' · ');id('s-seekrow').hidden=true;return}
 const live=file._isStream&&!file._remoteVideo&&!file._remoteAudio,playing=live?core.isStreamFlowing():!media.paused;
 const error=Boolean(media.error)&&!core.isDirectRadio?.(),status=id('status').textContent.trim();
 const baseStatus=error?tr('Redarea s-a întrerupt.'):live&&playing?tr('În direct'):status||tr(playing?'În redare':'În pauză');
 id('s-status').textContent=file._streamSource==='podcast'&&file._streamArtist?`${file._streamArtist} · ${baseStatus}`:baseStatus;
 if(live){
  if(!core.isDirectRadio?.()&&(radioState==='connecting'||radioState==='alternate')&&radioSince&&Date.now()-radioSince>45000)radioPhase('failed');
  const phase=radioState==='failed'?'Postul nu răspunde.':radioState==='alternate'?'Se încearcă o sursă alternativă…':radioState==='paused'?'În pauză':radioState==='live'?(playing?'În direct':'În pauză'):'Se conectează…';
  id('s-status').textContent=radioState==='blocked'?(core.labels[core.getLanguage()]?.blocked||core.labels.en.blocked):tr(phase);
 }
 if(mode==='cinema')id('s-status').textContent='Cinema · '+id('s-status').textContent;
 id('s-play').textContent=tr(error||live&&radioState==='failed'?'Reîncearcă':live&&core.isDirectRadio?.()&&(core.isRadioConnecting?.()||radioState==='alternate')?'Anulează':playing?'Pauză':'Redă');
 id('s-seekrow').hidden=live||!Number.isFinite(media.duration)||!media.duration;
 if(!id('s-seekrow').hidden){id('s-seek').value=1000*media.currentTime/media.duration;fill(id('s-seek'),100*media.currentTime/media.duration);id('s-time').textContent=core.formatTime(media.currentTime);id('s-duration').textContent=core.formatTime(media.duration);id('s-seek').setAttribute('aria-valuetext',id('s-time').textContent+' '+tr('din')+' '+id('s-duration').textContent)}
}
core.media.addEventListener('loadedmetadata',update);
function syncLanguage(){
 const lang=core.getLanguage();
 for(const binding of languageBindings)binding();
 id('simple').lang=dialog.lang=lang;refreshDock(true);
 const launcher=id('s-commands'),keys=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl + K';
 launcher.title=tr('Paletă de comenzi')+' ('+keys+')';
 id('s-lang-code').textContent=lang.toUpperCase();
 for(const button of localeButtons)button.setAttribute('aria-pressed',String(button.dataset.locale===lang));
 const currentName=localeButtons.find(button=>button.dataset.locale===lang)?.textContent;
 localeTrigger.setAttribute('aria-label',tr('Limbă')+' · '+currentName);
 if(dialog.open)openPanel(currentPanel);
 update();
}
const localeTrigger=id('s-lang'), localeMenu=id('s-languages');
const localeButtons=[...localeMenu.querySelectorAll('[data-locale]')];
function showLanguages(open){
 localeMenu.hidden=!open;
 localeTrigger.setAttribute('aria-expanded',String(open));
 if(open){
  localeMenu.style.right='0px';
  const left=localeMenu.getBoundingClientRect().left;
  if(left<8)localeMenu.style.right=(left-8)+'px';
  localeButtons.find(button=>button.dataset.locale===core.getLanguage())?.focus();
 }
}
localeTrigger.onclick=()=>showLanguages(localeMenu.hidden);
for(const button of localeButtons)button.onclick=()=>{
 const target=button.dataset.locale;
 for(let step=0;step<3 && core.getLanguage()!==target;step++)id('language').click();
 showLanguages(false);localeTrigger.focus();
};
localeTrigger.parentElement.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!localeMenu.hidden){event.preventDefault();showLanguages(false);localeTrigger.focus();return}
 const index=localeButtons.indexOf(document.activeElement);
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
 event.preventDefault();
 if(localeMenu.hidden){showLanguages(true);return}
 const count=localeButtons.length;
 const next=event.key==='Home'?0:event.key==='End'?count-1:(index+(event.key==='ArrowDown'?1:-1)+count)%count;
 localeButtons[next].focus();
});
for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
 if(!localeMenu.hidden&&!localeTrigger.parentElement.contains(e.target))showLanguages(false);
});
document.addEventListener('sapira:lang',syncLanguage);
const sport=id('sport-screen');
let sportOn=false;
const songFiles=()=>core.getFiles().filter(f=>(!f._isStream||f._remoteAudio)&&!core.isPhoto(f)&&(core.getFileFormat(f)?.kind==='audio'||f.type?.startsWith('audio/')));
function sportStep(delta){
 const file=nowFile();
 if(file?._isStream&&!file._remoteVideo){
  const hub=window.__sapiraRadioHub,slots=hub.getSavedSlots().filter(Boolean);
  if(!slots.length)return;
  const i=slots.findIndex(s=>(s.id&&s.id===file._stationId)||s.url===file._streamUrl);
  const next=i<0?(delta>0?0:slots.length-1):(i+delta+slots.length)%slots.length;
  hub.playSavedSlot(slots[next]);
 }else{
  const songs=songFiles(),i=songs.indexOf(file);
  if(!songs.length)return;
  const next=i<0?0:(i+delta+songs.length)%songs.length;
  core.select(core.getFiles().indexOf(songs[next]),true);
 }
 update();renderSport();
}
function renderSport(){
 if(!sportOn)return;
 const file=nowFile(),live=mode==='radio',song=mode==='music',loaded=live||song;
 const slots=live?window.__sapiraRadioHub.getSavedSlots().filter(Boolean):[];
 const canStep=live?slots.some(s=>s.url!==file._streamUrl&&!(s.id&&s.id===file._stationId)):song&&songFiles().length>1;
 id('sport-prev').disabled=id('sport-next').disabled=!canStep;
 id('sport-prev').setAttribute('aria-label',tr(live?'Post anterior':'Piesa anterioară'));
 id('sport-next').setAttribute('aria-label',tr(live?'Post următor':'Piesa următoare'));
 id('sport-title').textContent=loaded?id('s-title').textContent:tr('Alege muzică sau radio pentru antrenament.');
 id('sport-status').textContent=loaded?id('s-status').textContent:'';
 id('sport-source').textContent=loaded?tr(live?'Radio':'Muzică'):'';
 id('sport-play').textContent=loaded?id('s-play').textContent:tr('Alege muzică');
 id('sport-hint').hidden=!live||!!slots.length;
 id('sport-hint').textContent=tr('Salvează posturi în Radio pentru a le schimba aici.');
 id('sport-music').hidden=!loaded;
 sport.lang=core.getLanguage();
}
function syncSport(){
 const enabled=document.documentElement.dataset.sapiraMode==='sport';
 if(sportOn===enabled)return;
 sportOn=enabled;sport.hidden=!enabled;
 if(enabled){
  for(const d of [dialog,cinema,id('sapira-control-center')])if(d?.open)d.close();
  update();renderSport();id('sport-exit').focus();
 }else (full?id('s-return'):id('s-more')).focus();
}
const pickSportMusic=()=>{
 const songs=songFiles();
 if(mode!=='music'&&songs.length){const file=songs.includes(lastMusic)?lastMusic:songs[0];core.select(core.getFiles().indexOf(file),true);}
 else invoke('open');
};
id('sport-music').onclick=pickSportMusic;
id('sport-radio').onclick=()=>invoke('btn-radio');
id('sport-exit').onclick=()=>document.querySelector('.adaptive-modes [data-mode=auto]').click();
id('sport-prev').onclick=()=>sportStep(-1);id('sport-next').onclick=()=>sportStep(1);
id('sport-play').onclick=()=>{if(mode==='music'||mode==='radio')id('s-play').click();else pickSportMusic();};
new MutationObserver(syncSport).observe(document.documentElement,{attributes:true,attributeFilter:['data-sapira-mode']});
syncDock();view(false);syncLanguage();syncSport();setInterval(()=>{if(!document.hidden){update();renderSport();}},350);
})();
