/* Sapira Web — Cinema Plus. Native text tracks, local chapters, picture presets. */
const SapiraCinema = (() => {
  'use strict';
  const SETTINGS='sapira.web.cinema.settings.v1', CHAPTERS='sapira.web.cinema.chapters.v1';
  const pictures={natural:[100,100,100],cinema:[96,112,92],vivid:[105,115,130],vintage:[100,90,65],night:[78,90,85]};
  const defaults=()=>({size:100,color:'white',background:75,font:'sans-serif',position:'bottom',picture:'custom'});
  const clamp=(n,min,max,fallback)=>typeof n==='number'&&Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;
  const one=(v,options,fallback)=>options.includes(v)?v:fallback;
  function normalize(v={}){v=v&&typeof v==='object'?v:{};return {size:clamp(v.size,75,175,100),color:one(v.color,['white','yellow','cyan'],'white'),background:clamp(v.background,0,100,75),font:one(v.font,['sans-serif','serif','monospace'],'sans-serif'),position:one(v.position,['bottom','middle','top'],'bottom'),picture:one(v.picture,[...Object.keys(pictures),'custom'],'custom')};}
  function read(key,fallback){try{return JSON.parse(sapiraStorage.getItem(key))??fallback;}catch{return fallback;}}
  function write(key,v){try{sapiraStorage.setItem(key,JSON.stringify(v));return true;}catch{return false;}}
  function plain(text){return String(text??'').replace(/<[^>]*>/g,'').replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g,(_,v)=>({amp:'&',lt:'<',gt:'>',nbsp:' ',lrm:'',rlm:''}[v]));}
  const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function search(cues,query,delay=0,limit=200){const words=fold(query).trim().split(/\s+/).filter(Boolean);return cues.filter(c=>words.every(w=>fold(plain(c.text)).includes(w))).slice(0,limit).map(c=>({...c,seek:Math.max(0,c.start+delay)}));}
  function chapters(input,duration=Infinity){if(!Array.isArray(input))return [];return input.filter(c=>c&&typeof c.title==='string'&&Number.isFinite(c.time)&&c.time>=0&&c.time<duration).map(c=>({time:Math.round(c.time*1000)/1000,title:c.title.trim().slice(0,100)})).filter(c=>c.title).sort((a,b)=>a.time-b.time).filter((c,i,a)=>i===0||c.time!==a[i-1].time).slice(0,100);}
  function addChapter(list,time,title,duration){return chapters([...list.filter(c=>Math.abs(c.time-time)>=.001),{time,title}],duration);}
  function nextChapter(list,time,direction){return direction>0?list.find(c=>c.time>time+.25):[...list].reverse().find(c=>c.time<time-1);}
  function cueLine(position,secondary=false){return secondary?(position==='top'?-1:10):position==='top'?10:position==='middle'?50:-1;}
  function setLine(cue,position,secondary=false){const line=cueLine(position,secondary);cue.snapToLines=line===-1;cue.line=line;}
  function cueCSS(settings,height){
    const s=normalize(settings);
    const pixels=Math.round(Math.max(16,(height||0)*0.05)*s.size)/100;
    return `#media::cue { color: ${s.color}; background-color: rgba(0,0,0,${s.background/100}); font-family: ${s.font}; font-size: ${pixels}px; }`;}
  return {SETTINGS,CHAPTERS,pictures,defaults,normalize,read,write,plain,search,chapters,addChapter,nextChapter,cueLine,setLine,cueCSS};
})();
(function initCinemaPlus(){
  'use strict';
  if(typeof window==='undefined'||!window.__sapiraCore)return;
  const C=SapiraCinema,core=window.__sapiraCore,media=core.media,open=document.getElementById('sapira-cinema-open');
  if(!open)return;
  const translations={
    en:{title:'Cinema Plus',desc:'Subtitles, chapters and picture controls',close:'Close',subtitle:'Subtitle Studio',primary:'Load primary SRT / VTT',secondary:'Load second SRT / VTT',remove:'Remove second',size:'Text size',color:'Text color',background:'Background opacity',font:'Font',position:'Primary position',bottom:'Bottom',middle:'Middle',top:'Top',white:'White',yellow:'Yellow',cyan:'Cyan',sans:'Sans serif',serif:'Serif',mono:'Monospace',delay:'Primary delay (s)',delay2:'Second delay (s)',search:'Search dialogue…',track:'Search track',main:'Primary',second:'Second',empty:'No subtitles loaded or no matches.',chapter:'Chapters',chapterName:'Chapter name',add:'Mark current time',prev:'Previous chapter',next:'Next chapter',delete:'Remove',noChapter:'No chapters yet.',picture:'Picture presets',natural:'Natural',cinema:'Cinema',vivid:'Vivid',vintage:'Vintage',night:'Night',custom:'Custom',reset:'Reset subtitle style',invalid:'Could not read subtitles. Choose a valid SRT or VTT (max 2 MB).',storage:'Local storage is unavailable.',video:'Open a video first.',limit:'Up to 100 chapters per video.',note:'Native fullscreen and picture-in-picture may use system caption settings.',manual:'Chapters are manual, saved on this device.',loaded:'Second subtitles loaded',noName:'Enter a chapter name.',continued:'Showing up to 200 results.'},
    ro:{title:'Cinema Plus',desc:'Subtitrări, capitole și imagine',close:'Închide',subtitle:'Studio subtitrări',primary:'Încarcă SRT / VTT principal',secondary:'Încarcă al doilea SRT / VTT',remove:'Elimină al doilea',size:'Dimensiune text',color:'Culoare text',background:'Opacitate fundal',font:'Font',position:'Poziție principală',bottom:'Jos',middle:'Mijloc',top:'Sus',white:'Alb',yellow:'Galben',cyan:'Cyan',sans:'Fără serife',serif:'Cu serife',mono:'Monospațiat',delay:'Decalaj principal (s)',delay2:'Decalaj secundar (s)',search:'Caută în dialoguri…',track:'Caută în pista',main:'Principală',second:'Secundară',empty:'Nu sunt subtitrări sau rezultate.',chapter:'Capitole',chapterName:'Nume capitol',add:'Marchează momentul',prev:'Capitol anterior',next:'Capitol următor',delete:'Elimină',noChapter:'Nu există capitole.',picture:'Presetări imagine',natural:'Natural',cinema:'Cinema',vivid:'Intens',vintage:'Vintage',night:'Noapte',custom:'Personalizat',reset:'Resetează stilul subtitrării',invalid:'Subtitrare invalidă. Alege SRT sau VTT (max. 2 MB).',storage:'Stocarea locală nu este disponibilă.',video:'Deschide mai întâi un videoclip.',limit:'Maximum 100 capitole per videoclip.',note:'În redarea nativă pe ecran complet și în imagine în imagine se pot aplica setările sistemului.',manual:'Capitole manuale, salvate pe dispozitiv.',loaded:'Subtitrare secundară încărcată',noName:'Introdu un nume de capitol.',continued:'Sunt afișate maximum 200 rezultate.'},
    it:{title:'Cinema Plus',desc:'Sottotitoli, capitoli e immagine',close:'Chiudi',subtitle:'Studio sottotitoli',primary:'Carica SRT / VTT principale',secondary:'Carica secondo SRT / VTT',remove:'Rimuovi secondo',size:'Dimensione testo',color:'Colore testo',background:'Opacità sfondo',font:'Carattere',position:'Posizione principale',bottom:'Basso',middle:'Centro',top:'Alto',white:'Bianco',yellow:'Giallo',cyan:'Ciano',sans:'Senza grazie',serif:'Con grazie',mono:'Monospaziato',delay:'Ritardo principale (s)',delay2:'Ritardo secondario (s)',search:'Cerca nei dialoghi…',track:'Cerca nella traccia',main:'Principale',second:'Secondaria',empty:'Nessun sottotitolo o risultato.',chapter:'Capitoli',chapterName:'Nome capitolo',add:'Segna momento attuale',prev:'Capitolo precedente',next:'Capitolo successivo',delete:'Rimuovi',noChapter:'Nessun capitolo.',picture:'Preset immagine',natural:'Naturale',cinema:'Cinema',vivid:'Vivace',vintage:'Vintage',night:'Notte',custom:'Personalizzato',reset:'Ripristina stile sottotitoli',invalid:'Sottotitoli non validi. Scegli SRT o VTT (max 2 MB).',storage:'Memoria locale non disponibile.',video:'Apri prima un video.',limit:'Massimo 100 capitoli per video.',note:'A schermo intero nativo e in picture-in-picture possono essere usate le impostazioni di sistema.',manual:'Capitoli manuali, salvati sul dispositivo.',loaded:'Secondi sottotitoli caricati',noName:'Inserisci un nome del capitolo.',continued:'Massimo 200 risultati visualizzati.'}
  };
  const voiceLabels={
    ro:['Sincronizează','Alege o replică din lista de mai jos.','Se aude acum','Ascultă din nou','Adaugă al doilea reper','Anulează','Repere aplicate','Alege altă replică, în aceeași ordine ca în film.','Redă / Pauză','Renunță'],
    en:['Sync to speech','Choose a line from the list below.','I hear it now','Listen again','Add a second point','Undo','Sync points applied','Choose a different line in the same order as the film.','Play / Pause','Cancel'],
    it:['Sincronizza con la voce','Scegli una battuta dalla lista qui sotto.','La sento ora','Riascolta','Aggiungi il secondo punto','Annulla modifica','Punti applicati','Scegli una battuta diversa nello stesso ordine del film.','Riproduci / Pausa','Annulla']
  };
  const t=k=>translations[core.getLanguage()]?.[k]||translations.en[k]||k;
  let settings=C.normalize(C.read(C.SETTINGS,{})),second=[],secondDelay=0,secondTrack=null,loadId=0;
  const current=()=>core.getFiles()[core.getCurrent()];
  const available=()=>!!current()&&(!current()._isStream||current()._remoteVideo)&&!core.isPhoto(current())&&media.videoWidth>0&&Number.isFinite(media.duration);
  const toast=k=>core.showToast(t(k),'info');
  const style=document.createElement('style');document.head.append(style);
  const overlay=document.createElement('div');
  overlay.className='cinema-captions';
  media.after(overlay);
  const rows=[false,true].map(secondary=>{
    const row=document.createElement('div');
    row.className='cinema-caption-row';
    overlay.append(row);
    return {row,secondary,track:null,cues:[]};
  });
  function drawCaptions(){
    for(const entry of rows){
      const active=Array.from(entry.track?.activeCues||[]);
      if(active.length===entry.cues.length && active.every((cue,i)=>cue===entry.cues[i]))continue;
      entry.cues=active;
      entry.row.replaceChildren(...active.map(cue=>{
        const line=document.createElement('span');
        line.append(cue.getCueAsHTML());
        return line;
      }));
    }
  }
  function sizeCaptions(){
    const scale=Math.min(media.clientWidth/media.videoWidth,media.clientHeight/media.videoHeight);
    const height=Number.isFinite(scale)?media.videoHeight*scale:0;
    const width=Number.isFinite(scale)?media.videoWidth*scale:0;
    const px=Math.max(16,height*.05)*settings.size/100;
    Object.assign(overlay.style,{width:width+'px',height:height+'px',left:(media.offsetLeft+(media.clientWidth-width)/2)+'px',top:(media.offsetTop+(media.clientHeight-height)/2)+'px',fontSize:px+'px'});
    const css=C.cueCSS(settings,height);
    if(style.textContent!==css)style.textContent=css;
  }
  function applyStyle(){
    sizeCaptions();
    const fullscreen=document.fullscreenElement||document.webkitFullscreenElement;
    const native=fullscreen===media||document.pictureInPictureElement===media||media.webkitDisplayingFullscreen||['fullscreen','picture-in-picture'].includes(media.webkitPresentationMode);
    overlay.hidden=Boolean(native);
    overlay.style.color=settings.color;
    overlay.style.fontFamily=settings.font;
    overlay.style.setProperty('--caption-bg','rgba(0,0,0,'+settings.background/100+')');
    const tracks=[core.getSubtitles().track,secondTrack];
    rows.forEach((entry,index)=>{
      const track=tracks[index];
      entry.row.dataset.position=entry.secondary?(settings.position==='top'?'bottom':'top'):settings.position;
      if(entry.track!==track){
        entry.track?.removeEventListener('cuechange',drawCaptions);
        entry.track=track;
        track?.addEventListener('cuechange',drawCaptions);
      }
      if(!track||track.mode==='disabled')return;
      track.mode=native?'showing':'hidden';
      if(native)for(const cue of Array.from(track.cues||[]))C.setLine(cue,settings.position,entry.secondary);
    });
    drawCaptions();
  }
  if(typeof ResizeObserver==='function')new ResizeObserver(sizeCaptions).observe(media);
  else window.addEventListener('resize',sizeCaptions);
  for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,applyStyle);
  for(const event of ['enterpictureinpicture','leavepictureinpicture','webkitpresentationmodechanged','webkitbeginfullscreen','webkitendfullscreen'])media.addEventListener(event,()=>requestAnimationFrame(applyStyle));
  for(const event of ['seeked','timeupdate','pause'])media.addEventListener(event,drawCaptions);
  const dialog=document.createElement('dialog');dialog.id='sapira-cinema';dialog.className='sapira-cinema';dialog.setAttribute('aria-labelledby','sapira-cinema-title');
  dialog.innerHTML=`<div class="cinema-head"><div><h2 id="sapira-cinema-title" data-cinema="title"></h2><p data-cinema="desc"></p></div><button type="button" data-action="close" data-cinema="close"></button></div>
  <div class="cinema-grid"><section class="cinema-section"><h3 data-cinema="subtitle"></h3><div class="cinema-actions"><button type="button" data-action="primary" data-cinema="primary"></button><button type="button" data-action="secondary" data-cinema="secondary"></button><button type="button" data-action="remove" data-cinema="remove"></button><input type="file" accept=".srt,.vtt" id="cinema-second-file" hidden><input type="file" accept=".srt,.vtt" id="cinema-primary-file" hidden></div>
  <div class="cinema-controls"><label><span data-cinema="size"></span><output id="cinema-size-value"></output><input type="range" min="75" max="175" step="5" data-setting="size"></label><label><span data-cinema="background"></span><output id="cinema-background-value"></output><input type="range" min="0" max="100" step="5" data-setting="background"></label><label><span data-cinema="color"></span><select data-setting="color"><option value="white" data-cinema="white"></option><option value="yellow" data-cinema="yellow"></option><option value="cyan" data-cinema="cyan"></option></select></label><label><span data-cinema="font"></span><select data-setting="font"><option value="sans-serif" data-cinema="sans"></option><option value="serif" data-cinema="serif"></option><option value="monospace" data-cinema="mono"></option></select></label><label><span data-cinema="position"></span><select data-setting="position"><option value="bottom" data-cinema="bottom"></option><option value="middle" data-cinema="middle"></option><option value="top" data-cinema="top"></option></select></label><label><span data-cinema="delay"></span><input id="cinema-delay" type="number" min="-120" max="120" step="0.25"></label><label><span data-cinema="delay2"></span><input id="cinema-delay2" type="number" min="-120" max="120" step="0.25"></label></div><div class="cinema-preview"><span id="cinema-preview-text">Sapira · Cinema Plus</span></div><button type="button" data-action="reset" data-cinema="reset"></button><p class="cinema-note" data-cinema="note"></p></section>
  <section class="cinema-section"><h3 data-cinema="picture"></h3><div class="cinema-actions" id="cinema-pictures"></div><h3 data-cinema="chapter"></h3><p class="cinema-note" data-cinema="manual"></p><div class="cinema-actions"><input id="cinema-chapter-name" maxlength="100" type="text"><button type="button" data-action="add" data-cinema="add"></button></div><div class="cinema-actions"><button type="button" data-action="prev" data-cinema="prev"></button><button type="button" data-action="next" data-cinema="next"></button></div><div id="cinema-chapters" class="cinema-list"></div></section></div>
  <section class="cinema-section"><h3 data-cinema="search"></h3><div class="cinema-actions"><input id="cinema-search" type="search"><label><span data-cinema="track"></span> <select id="cinema-track"><option value="main" data-cinema="main"></option><option value="second" data-cinema="second"></option></select></label></div><p class="cinema-note" data-cinema="continued"></p><div id="cinema-voice" class="cinema-actions"></div><div id="cinema-results" class="cinema-list"></div></section>`;
  document.body.append(dialog);const $=s=>dialog.querySelector(s),all=s=>Array.from(dialog.querySelectorAll(s));
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);return b;}
  function translate(){all('[data-cinema]').forEach(n=>n.textContent=t(n.dataset.cinema));$('#cinema-search').placeholder=t('search');$('#cinema-search').setAttribute('aria-label',t('search'));$('#cinema-chapter-name').placeholder=t('chapterName');$('#cinema-chapter-name').setAttribute('aria-label',t('chapterName'));renderPictures();renderChapters();renderSearch();}
  function persist(){if(!C.write(C.SETTINGS,settings))toast('storage');}
  function sync(){all('[data-setting]').forEach(n=>n.value=settings[n.dataset.setting]);$('#cinema-size-value').textContent=settings.size+'%';$('#cinema-background-value').textContent=settings.background+'%';$('#cinema-delay').value=core.getSubtitles().delay;$('#cinema-delay').disabled=!core.getSubtitles().cues.length;$('#cinema-delay2').value=secondDelay;$('#cinema-delay2').disabled=!second.length;$('[data-action=remove]').disabled=!second.length;const p=$('#cinema-preview-text');p.style.cssText=`color:${settings.color};background-color:rgba(0,0,0,${settings.background/100});font-family:${settings.font};font-size:${settings.size}%`;applyStyle();}
  let applyingPicture=false;
  const pictureInputs=['vid-brightness','vid-contrast','vid-saturation'];
  function applyPicture(){if(!available())return;const values=C.pictures[settings.picture];if(!values)return;applyingPicture=true;try{pictureInputs.forEach((id,i)=>{const n=document.getElementById(id);if(n){n.value=values[i];n.dispatchEvent(new Event('input',{bubbles:true}));}});}finally{applyingPicture=false;}}
  function manualPicture(){if(applyingPicture||settings.picture==='custom')return;settings.picture='custom';persist();renderPictures();}
  pictureInputs.forEach(id=>document.getElementById(id)?.addEventListener('input',manualPicture));document.getElementById('btn-vid-reset')?.addEventListener('click',manualPicture);
  function renderPictures(){const el=$('#cinema-pictures');el.replaceChildren();Object.keys(C.pictures).forEach(key=>{const b=button(t(key),()=>{settings.picture=key;persist();applyPicture();renderPictures();});b.setAttribute('aria-pressed',String(settings.picture===key));el.append(b);});if(settings.picture==='custom'){const note=document.createElement('span');note.className='cinema-note';note.textContent=t('custom');el.append(note);}}
  function renderSecond(){if(second.length&&!secondTrack)secondTrack=media.addTextTrack('subtitles','Sapira · Second');if(secondTrack){secondTrack.mode='hidden';for(const cue of Array.from(secondTrack.cues||[]))secondTrack.removeCue(cue);for(const c of second){if(c.end+secondDelay<=0)continue;const cue=new VTTCue(Math.max(0,c.start+secondDelay),c.end+secondDelay,c.text);C.setLine(cue,settings.position,true);secondTrack.addCue(cue);}secondTrack.mode=second.length?'showing':'disabled';}sync();renderSearch();}
  function clearSecond(){++loadId;second=[];secondDelay=0;renderSecond();}
  async function loadSecond(file){const id=++loadId,source=current();let cues=[];try{if(file.size<=2*1024*1024&&typeof VTTCue==='function')cues=parseSubtitles(await file.text());}catch{}if(id!==loadId||source!==current()||!available())return;if(!cues.length){toast('invalid');return;}second=cues;secondDelay=0;renderSecond();toast('loaded');}
  function seekTo(time){if(!available()||!Number.isFinite(time))return;media.currentTime=Math.max(0,Math.min(media.duration,time));dialog.close();}
  let voiceMode='',picked=null,lastKey='',voiceError=false;
  function resetPicker(){voiceMode='';picked=null;voiceError=false;}
  const voiceShortcut=button('',()=>{
    dialog.querySelector('.s-cinetabs')?.lastElementChild?.click();
    $('#cinema-track').value='main';
    voiceMode=core.getVoice().points.length?'':'first';
    picked=null;voiceError=false;renderSearch();
    $('#cinema-search').focus();
  });
  $('[data-action=primary]').parentElement.append(voiceShortcut);
  function renderSearch(){
    const list=$('#cinema-results'),tools=$('#cinema-voice'),state=core.getSubtitles();
    const isSecond=$('#cinema-track').value==='second',voice=core.getVoice();
    const words=voiceLabels[core.getLanguage()]||voiceLabels.en;
    voiceShortcut.textContent=words[0];voiceShortcut.hidden=!voice.key;
    if(lastKey!==voice.key||isSecond){resetPicker();lastKey=voice.key;}
    tools.replaceChildren();list.replaceChildren();
    function action(index,fn){tools.append(button(words[index],fn));}
    function note(text){const label=document.createElement('span');label.setAttribute('role','status');label.textContent=text;tools.append(label);}
    function choose(mode){voiceMode=mode;picked=null;voiceError=false;renderSearch();$('#cinema-search').focus();}
    if(!isSecond&&voice.key&&state.cues.length){
      if(voiceMode){
        note(voiceError?words[7]:picked?C.plain(picked.text):words[1]);
        if(picked){
          action(8,()=>{if(media.paused)media.play().catch(()=>{});else media.pause();});
          action(2,()=>{if(core.markVoice(picked.start,media.currentTime,voiceMode==='second'))resetPicker();else voiceError=true;renderSearch();});
        }
        action(9,()=>{resetPicker();renderSearch();});
      }else if(!voice.points.length)action(0,()=>choose('first'));
      else{
        note(words[6]+' · '+voice.points.length);
        action(3,()=>{const point=voice.points[voice.points.length-1];media.currentTime=Math.max(0,point.target+state.delay-2);media.play().catch(()=>{});});
        if(voice.points.length===1)action(4,()=>choose('second'));
        action(5,()=>{core.undoVoice();renderSearch();});
      }
    }
    const rows=C.search(isSecond?second:state.cues,$('#cinema-search').value,isSecond?secondDelay:state.delay);
    if(!rows.length){list.textContent=t('empty');return;}
    for(const row of rows){
      const time=isSecond?row.seek:Math.max(0,core.voiceTime(row.start)+state.delay);
      const item=button(core.formatTime(time)+' · '+C.plain(row.text),()=>{
        if(!voiceMode)return seekTo(time);
        picked=row;voiceError=false;renderSearch();tools.querySelectorAll('button')[1]?.focus();
      });
      if(voiceMode)item.setAttribute('aria-pressed',String(picked?.start===row.start&&picked?.text===row.text));
      list.append(item);
    }
  }
  const key=()=>available()?core.fileKey(current()):null;
  function records(){const data=C.read(C.CHAPTERS,[]);return Array.isArray(data)?data.filter(r=>r&&typeof r.key==='string'&&Array.isArray(r.items)).slice(0,200):[];}
  function currentChapters(){const k=key();return k?C.chapters(records().find(r=>r.key===k)?.items,media.duration):[];}
  function saveChapters(items){const k=key();if(!k)return;const data=records().filter(r=>r.key!==k);if(items.length)data.unshift({key:k,items});if(!C.write(C.CHAPTERS,data.slice(0,200)))toast('storage');renderChapters();}
  function renderChapters(){const list=$('#cinema-chapters'),items=currentChapters();list.replaceChildren();if(!items.length){list.textContent=t('noChapter');return;}for(const item of items){const row=document.createElement('div');row.className='cinema-chapter-row';row.append(button(core.formatTime(item.time)+' · '+item.title,()=>seekTo(item.time)),button(t('delete'),()=>saveChapters(currentChapters().filter(c=>c.time!==item.time))));list.append(row);}}
  function add(){if(!available())return toast('video');const title=$('#cinema-chapter-name').value.trim(),items=currentChapters(),time=media.currentTime;if(!title)return toast('noName');if(items.length>=100&&!items.some(c=>Math.abs(c.time-time)<.001))return toast('limit');if(time>=media.duration)return;saveChapters(C.addChapter(items,time,title,media.duration));$('#cinema-chapter-name').value='';}
  const actions={close:()=>dialog.close(),primary:()=>$('#cinema-primary-file').click(),secondary:()=>$('#cinema-second-file').click(),remove:clearSecond,reset:()=>{settings={...C.defaults(),picture:settings.picture};persist();sync();},add,prev:()=>{const c=C.nextChapter(currentChapters(),media.currentTime,-1);if(c)seekTo(c.time);},next:()=>{const c=C.nextChapter(currentChapters(),media.currentTime,1);if(c)seekTo(c.time);}};
  all('[data-action]').forEach(n=>n.addEventListener('click',actions[n.dataset.action]));
  all('[data-setting]').forEach(n=>n.addEventListener('input',()=>{settings=C.normalize({...settings,[n.dataset.setting]:n.type==='range'?Number(n.value):n.value});persist();sync();}));
  $('#cinema-delay').addEventListener('change',e=>{if(e.target.value!=='')core.setSubtitleDelay(Number(e.target.value));sync();renderSearch();});
  $('#cinema-delay2').addEventListener('change',e=>{if(e.target.value!==''&&Number.isFinite(Number(e.target.value)))secondDelay=Math.max(-120,Math.min(120,Number(e.target.value)));renderSecond();});
  $('#cinema-primary-file').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f||!available())return;const source=current();const ok=await core.loadSubtitleFile(f,{silent:true});if(source===current()&&!ok)toast('invalid');});
  $('#cinema-second-file').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)loadSecond(f);});$('#cinema-search').addEventListener('input',renderSearch);$('#cinema-track').addEventListener('change',renderSearch);
  open.addEventListener('click',()=>{if(!available())return toast('video');translate();sync();if(!dialog.open){if(dialog.parentElement.id==="s-cinepanel")dialog.show();else dialog.showModal();}});dialog.addEventListener('keydown',e=>e.stopPropagation());
  document.addEventListener('sapira:subtitles',()=>{applyStyle();if(dialog.open){sync();renderSearch();}});
  document.addEventListener('sapira:source-release',()=>{resetPicker();clearSecond();$('#cinema-search').value='';$('#cinema-track').value='main';$('#cinema-chapter-name').value='';if(dialog.open)dialog.close();});
  media.addEventListener('loadedmetadata',()=>{if(available())applyPicture();applyStyle();if(dialog.open){sync();renderChapters();}});
  document.addEventListener('sapira:lang',()=>{translate();sync();});translate();sync();
})();
