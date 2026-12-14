/* One tap starts one recognition session. The transcript stays out of app storage. */
(() => {
  'use strict';
  const words={
    ro:{name:'Voce',start:'Ascultă o comandă',cancel:'Oprește ascultarea',help:'Apăsați pentru a vorbi. Browserul poate trimite vocea către serviciul său de recunoaștere.',examples:'„Ridică volumul”, „scade volumul”, „următorul radio”, „postul trei” sau doar „trei”, „pauză”.',listening:'Ascult…',unknown:'Comandă nerecunoscută. Încercați unul dintre exemple.',empty:'Preset liber.',none:'Niciun post disponibil.',paused:'În pauză.',volume:'Volum',station:'Post selectat',denied:'Accesul la microfon este blocat. Verificați permisiunea în browser.',unavailable:'Recunoașterea vocală este indisponibilă în acest browser.',error:'Ascultarea s-a oprit. Puteți încerca din nou.',quiet:'Nu am auzit o comandă.'},
    en:{name:'Voice',start:'Listen for a command',cancel:'Stop listening',help:'Tap to speak. Your browser may send audio to its recognition service.',examples:'“Volume up”, “volume down”, “next station”, “preset three” or just “three”, “pause”.',listening:'Listening…',unknown:'Command not recognized. Try one of the examples.',empty:'Empty preset.',none:'No stations available.',paused:'Paused.',volume:'Volume',station:'Selected station',denied:'Microphone access is blocked. Check your browser permission.',unavailable:'Speech recognition is unavailable in this browser.',error:'Listening stopped. You can try again.',quiet:'No command heard.'},
    it:{name:'Voce',start:'Ascolta un comando',cancel:'Termina ascolto',help:'Tocca per parlare. Il browser potrebbe inviare la voce al proprio servizio di riconoscimento.',examples:'“Alza il volume”, “abbassa il volume”, “prossima radio”, “stazione tre” o solo “tre”, “pausa”.',listening:'In ascolto…',unknown:'Comando non riconosciuto. Prova uno degli esempi.',empty:'Preset vuoto.',none:'Nessuna stazione disponibile.',paused:'In pausa.',volume:'Volume',station:'Stazione selezionata',denied:'Accesso al microfono bloccato. Controlla i permessi del browser.',unavailable:'Riconoscimento vocale non disponibile in questo browser.',error:'Ascolto terminato. Puoi riprovare.',quiet:'Nessun comando rilevato.'}
  };
  const phrases={
    ro:{up:['ridica volumul','mareste volumul','creste volumul','mai tare'],down:['scade volumul','redu volumul','micsoreaza volumul','mai incet'],next:['urmatorul radio','urmatorul post','postul urmator'],pause:['pauza','pune pauza'],numbers:['unu','doi','trei','patru','cinci','sase']},
    en:{up:['volume up','turn up the volume'],down:['volume down','turn down the volume'],next:['next station','next radio station'],pause:['pause'],numbers:['one','two','three','four','five','six']},
    it:{up:['alza il volume','aumenta il volume'],down:['abbassa il volume','riduci il volume'],next:['prossima radio','prossima stazione','stazione successiva'],pause:['pausa','metti in pausa'],numbers:['uno','due','tre','quattro','cinque','sei']}
  };
  const commands={
    ro:{play:['reda','play','continua redarea'],ambient:['ambient','deschide ambient','activeaza ambient'],favorite:['adauga la favorite','adauga postul la favorite','salveaza la favorite']},
    en:{play:['play','resume','resume playback'],ambient:['ambient','open ambient'],favorite:['add to favorites','add to favourites','save to favorites']},
    it:{play:['play','riproduci','riprendi'],ambient:['ambiente','ambient','apri ambiente'],favorite:['aggiungi ai preferiti','salva nei preferiti']}
  };
  Object.assign(words.ro,{guide:'Exemple de comenzi',samples:['Redă','Pauză','Mai tare','Mai încet','Postul următor','Preset trei','Ambient','Adaugă la favorite'],playing:'Redare',choose:'Selectați un fișier sau un post.',ambient:'Mod Ambient',favorite:'Adăugat la favorite',already:'Deja la favorite',radioOnly:'Selectați un post pentru a-l adăuga la favorite.',full:'Lista de favorite este plină.'});
  Object.assign(words.en,{guide:'Example commands',samples:['Play','Pause','Volume up','Volume down','Next station','Preset three','Ambient','Add to favorites'],playing:'Playback',choose:'Select a file or station.',ambient:'Ambient mode',favorite:'Added to favorites',already:'Already in favorites',radioOnly:'Select a station to add it to favorites.',full:'Your favorites list is full.'});
  Object.assign(words.it,{guide:'Esempi di comandi',samples:['Riproduci','Pausa','Alza il volume','Abbassa il volume','Prossima radio','Preset tre','Ambiente','Aggiungi ai preferiti'],playing:'Riproduzione',choose:'Seleziona un file o una stazione.',ambient:'Modalità Ambiente',favorite:'Aggiunta ai preferiti',already:'Già nei preferiti',radioOnly:'Seleziona una stazione da aggiungere ai preferiti.',full:'La lista dei preferiti è piena.'});
  // Sapira Voice 2.2: exact, localized commands; no background listening.
  const extra={
    ro:{previous:['postul anterior','radio anterior','post anterior','inapoi la postul anterior'],next:['urmatorul','urmatorul post radio'],pause:['opreste','opreste radioul','stop'],play:['porneste','reia','reia redarea'],volume:/^(?:seteaza |pune |regleaza )?volum(?:ul)?(?: la)? (\d{1,3})(?: (?:procente|la suta))?$/,station:/^(?:porneste|reda|pune|alege|asculta) (.+)$/,noMatch:'Postul nu este în catalog. Încearcă numele complet.',ambiguous:'Mai multe posturi au acest nume. Spune numele complet.',network:'Serviciul vocal nu răspunde. Verifică internetul.',mic:'Microfon indisponibil.',samples:['Pornește Europa FM','Postul anterior','Volum 50%']},
    en:{previous:['previous station','previous radio station','go back one station'],next:['next radio','next'],pause:['stop','stop radio'],play:['start playback','resume radio'],volume:/^(?:set )?(?:the )?volume(?: to)? (\d{1,3})(?: percent)?$/,station:/^(?:play|tune to|select|start) (.+)$/,noMatch:'Station not in the catalogue. Try its full name.',ambiguous:'Multiple stations match. Say the full name.',network:'Speech service unavailable. Check your internet.',mic:'Microphone unavailable.',samples:['Play Europa FM','Previous station','Volume 50%']},
    it:{previous:['stazione precedente','radio precedente','precedente stazione'],next:['prossima','radio successiva'],pause:['stop','ferma la radio','ferma'],play:['avvia','riprendi la riproduzione'],volume:/^(?:imposta |metti |regola )?(?:il )?volume(?: al| a)? (\d{1,3})(?: per cento)?$/,station:/^(?:riproduci|metti|seleziona|ascolta|avvia) (.+)$/,noMatch:'Stazione non in catalogo. Prova il nome completo.',ambiguous:'Più stazioni corrispondono. Pronuncia il nome completo.',network:'Servizio vocale non disponibile. Controlla Internet.',mic:'Microfono non disponibile.',samples:['Ascolta Europa FM','Stazione precedente','Volume 50%']}
  };
  for(const lang of Object.keys(extra)){
    const e=extra[lang];Object.assign(words[lang],{noMatch:e.noMatch,ambiguous:e.ambiguous,network:e.network,mic:e.mic});words[lang].samples.push(...e.samples);
  }
  function norm(text){return String(text??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\b(?:f[ .]+m)\b/g,'fm').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();}
  const aliases={'ro-rra':['rra','romania actualitati','radio actualitati'],'ro-cultural':['romania cultural'],'ro-muzical':['romania muzical'],'ro-kissfm':['kiss fm'],'ro-virgin':['virgin radio romania'],'ro-guerrilla':['guerrilla','guerrilla fm'],'ro-rfi':['rfi','rfi romania'],'ro-vibefm':['vibe fm']};
  function resolveStation(name,stations){
    const target=norm(name), matches=new Map();if(!target)return {error:'noMatch'};
    for(const s of stations||[]){if(!s?.id||!s.name)continue;const names=[s.name,s.rbSearch,...(aliases[s.id]||[])].filter(Boolean).map(norm);if(names.includes(target))matches.set(s.id,s);}
    return matches.size===1?{station:matches.values().next().value}:{error:matches.size?'ambiguous':'noMatch'};
  }
  // A number spoken alone selects a slot only during the explicitly started session.
  const slotPhrase={
    ro:/^(?:(?:(?:pune|reda|alege) )?(?:pre[ -]?set(?:ul)?|post(?:ul)?|radio|memoria)(?: (?:numarul|numar|nr\.?))?[ ,:-]*)?([a-z]+|0?[1-6])$/,
    en:/^(?:(?:(?:play|select) )?(?:pre[ -]?set|station)(?: number)?[ ,:-]*)?([a-z]+|0?[1-6])$/,
    it:/^(?:(?:(?:metti|seleziona) )?(?:pre[ -]?set|stazione|radio)(?: numero)?[ ,:-]*)?([a-z]+|0?[1-6])$/
  };
  function parse(text,lang){
    const value=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim();
    const p=phrases[lang]||phrases.en;
    const e=extra[lang]||extra.en;
    const clean=norm(value);
    for(const action of ['previous','next','pause','play'])if(e[action].includes(clean))return {action};
    const v=e.volume.exec(clean);if(v)return Number(v[1])<=100?{action:'volume',value:Number(v[1])}:null;
    for(const action of ['up','down','next','pause'])if(p[action].includes(value))return {action};
    for(const [action,forms] of Object.entries(commands[lang]||commands.en))if(forms.includes(value))return {action};
    const m=(slotPhrase[lang]||slotPhrase.en).exec(value);
    if(!m){const named=e.station.exec(clean);return named?{action:'named',name:named[1]}:null;}
    const number=lang==='ro'?({unul:'unu',una:'unu',doua:'doi'})[m[1]]||m[1]:m[1];
    const slot=/^0?[1-6]$/.test(number)?Number(number):p.numbers.indexOf(number)+1;
    if(slot)return {action:'preset',slot};const named=e.station.exec(clean);return named?{action:'named',name:named[1]}:null;
  }
  function init(language,execute){
    const get=id=>document.getElementById(id),panel=get('voice-panel'),trigger=get('voice-toggle'),button=get('voice-start'),status=get('voice-status');
    const Engine=window.SpeechRecognition||window.webkitSpeechRecognition;
    let active=null,timer;
    const labels=()=>words[language()]||words.en;
    function stop(){
      clearTimeout(timer);
      const old=active;active=null;
      if(old){try{old.abort();}catch{}}
      panel.dataset.listening='false';get('voice-start-label').textContent=labels().start;
    }
    function sync(){
      stop();const w=labels();trigger.textContent=w.name;trigger.setAttribute('aria-controls','voice-panel');get('voice-help').textContent=w.help;
      get('voice-guide').textContent=w.guide;
      get('voice-examples').replaceChildren(...w.samples.map(sample=>{
        const item=document.createElement('li');item.textContent=sample;return item;
      }));status.textContent=Engine?'':w.unavailable;button.disabled=!Engine;
    }
    function close(){stop();panel.hidden=true;trigger.setAttribute('aria-expanded','false');}
    trigger.onclick=()=>{
      if(!panel.hidden){close();return;}
      sync();panel.hidden=false;trigger.setAttribute('aria-expanded','true');
    };
    button.onclick=()=>{
      const w=labels();
      if(active){stop();status.textContent='';return;}
      if(!Engine||panel.hidden)return;
      try{
        const r=new Engine();active=r;r.lang=({ro:'ro-RO',it:'it-IT',en:'en-US'})[language()]||'en-US';
        r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
        r.onresult=e=>{
          if(active!==r)return;
          const result=e.results[e.resultIndex];if(!result?.isFinal)return;
          const command=parse(result[0].transcript,language());stop();
          if(!command){status.textContent=w.unknown;return;}
          try{const [key,detail]=execute(command);status.textContent=(w[key]||w.error)+(detail!==undefined?' · '+detail:'');}catch{status.textContent=w.error;}
        };
        r.onerror=e=>{if(active!==r)return;stop();status.textContent=['not-allowed','service-not-allowed'].includes(e.error)?w.denied:e.error==='no-speech'?w.quiet:e.error==='network'?w.network:e.error==='audio-capture'?w.mic:w.error;};
        r.onend=()=>{if(active===r){stop();status.textContent=w.quiet;}};
        r.start();panel.dataset.listening='true';get('voice-start-label').textContent=w.cancel;status.textContent=w.listening;
        timer=setTimeout(()=>{if(active===r){stop();status.textContent=w.quiet;}},9000);
      }catch{stop();status.textContent=w.error;}
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden)close();});
    window.addEventListener('pagehide',close);
    for(const id of ['ambient-toggle','parking-toggle','radio-tab','music-tab','settings-menu'])get(id)?.addEventListener('click',close);
    sync();return sync;
  }
  window.SapiraDriveVoice={init,parse,resolveStation,version:'2.2'};
})();
