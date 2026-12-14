const allowedOrigins = new Set(['https://download.sapiraplayer.com','https://sapira-downloads.afterluma.workers.dev']);
const known = {
 'macos:arm64:dmg':['macos','arm64','dmg','arm64.dmg'],
 'macos:x64:dmg':['macos','x64','dmg','x64.dmg'],
 'windows:x64:installer':['windows','x64','installer','x64.exe'],
 'windows:x64:portable':['windows','x64','portable','x64.exe'],
 'linux:amd64:deb':['linux','amd64','deb','amd64.deb'],
 'linux:x86_64:appimage':['linux','x86_64','appimage','x86_64.AppImage'],
 'android:universal:apk':['android','universal','apk','android.apk']
};
function urlMatches(raw, path){try{const u=new URL(raw);return allowedOrigins.has(u.origin)&&!u.username&&!u.password&&!u.search&&!u.hash&&decodeURIComponent(u.pathname)===path;}catch{return false;}}
export function validFile(f){if(!f||typeof f!=='object'||!Object.hasOwn(known,f.slot))return false;const [p,a,format,suffix]=known[f.slot];if(f.platform!==p||f.arch!==a||f.format!==format||typeof f.version!=='string'||!/^\d+\.\d+\.\d+$/.test(f.version)||typeof f.name!=='string'||!/^Sapira-Media-Player-[A-Za-z0-9._-]+$/.test(f.name)||!f.name.endsWith(suffix)||!f.name.includes(`-${f.version}-`)||!Number.isSafeInteger(f.size)||f.size<=0||typeof f.sha256!=='string'||!/^[a-f0-9]{64}$/i.test(f.sha256))return false;
 const expected = {'windows:x64:installer':`Sapira-Media-Player-Setup-${f.version}-x64.exe`,'windows:x64:portable':`Sapira-Media-Player-Portable-${f.version}-x64.exe`,'android:universal:apk':`Sapira-Media-Player-Full-${f.version}-android.apk`}[f.slot]||`Sapira-Media-Player-${f.version}-${suffix}`;
 return f.name===expected&&urlMatches(f.url,`/dl/v${f.version}/${f.name}`)&&urlMatches(f.checksumsUrl,`/dl/v${f.version}/SHA256SUMS.txt`);
}
export function selectCatalog(data){if(!data||data.schemaVersion!==2||data.channel!=='stable'||!Array.isArray(data.files))throw Error('Invalid catalog');const out=new Map();for(const f of data.files){if(validFile(f)){if(out.has(f.slot))throw Error('Duplicate slot');out.set(f.slot,f);}}return out;}
export function platformFromUA(ua){if(/Android/i.test(ua))return 'android';if(/iPhone|iPad|iPod/i.test(ua))return '';if(/Windows/i.test(ua))return 'windows';if(/Macintosh|Mac OS X/i.test(ua))return 'macos';if(/Linux/i.test(ua))return 'linux';return '';}
async function load(){const status=document.querySelector('#catalog-status');if(!status)return;const cards=[...document.querySelectorAll('[data-platform]')];const p=platformFromUA(navigator.userAgent);for(const card of cards){if(card.dataset.platform===p){card.dataset.recommended='true';card.querySelector('.recommend').hidden=false;}}status.textContent=status.dataset.loading;const rows=[...document.querySelectorAll('[data-slot]')];try{const response=await fetch('https://api.sapiraplayer.com/api/v1/latest?channel=stable',{cache:'no-store',signal:AbortSignal.timeout(8000),credentials:'omit'});if(!response.ok)throw Error('HTTP '+response.status);const files=selectCatalog(await response.json());let count=0;for(const row of rows){const f=files.get(row.dataset.slot);if(!f)continue;row.querySelector('[data-version]').textContent=f.version;row.querySelector('[data-size]').textContent=` · ${(f.size/1048576).toFixed(1)} MiB`;row.querySelector('[data-download]').href=f.url;row.querySelector('[data-checksum]').href=f.checksumsUrl;const vt=row.querySelector('[data-vt]');if(vt&&f.sha256){vt.href=`https://www.virustotal.com/gui/file/${f.sha256}`;vt.hidden=false;}count++;}const state=count===rows.length?'live':count?'partial':'fallback';status.dataset.state=state;status.textContent=status.dataset[state];}catch{status.dataset.state='fallback';status.textContent=status.dataset.fallback;}}
if(typeof document!=='undefined')load();

// Prismatic Motion: progressive enhancement, no external animation dependencies.
function motionExperience(){
 const nav=document.querySelector('.glass-nav');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 if(nav){
  const links=[...nav.querySelectorAll('a')]; const indicator=nav.querySelector('.nav-indicator');
  const active=()=>links.find(a=>a.getAttribute('aria-current')==='page')||links.find(a=>a.hash&&a.hash===location.hash)||links[0];
  const move=a=>{if(!a||!indicator)return; indicator.style.setProperty('--indicator-x',`${a.offsetLeft}px`);indicator.style.setProperty('--indicator-w',`${a.offsetWidth}px`);nav.classList.add('nav-ready');};
  const reset=()=>move(active()); links.forEach(a=>{a.addEventListener('pointerenter',()=>move(a));a.addEventListener('focus',()=>move(a));});nav.addEventListener('pointerleave',reset);nav.addEventListener('focusout',e=>{if(!nav.contains(e.relatedTarget))reset()});window.addEventListener('hashchange',reset);window.addEventListener('resize',reset);reset();
  const glass=nav.closest('.nav');glass?.addEventListener('pointermove',e=>{if(reduced.matches||e.pointerType==='touch')return;const r=glass.getBoundingClientRect();glass.style.setProperty('--light-x',`${e.clientX-r.left}px`);glass.style.setProperty('--light-y',`${e.clientY-r.top}px`);});glass?.addEventListener('pointerleave',()=>{glass.style.removeProperty('--light-x');glass.style.removeProperty('--light-y')});
  if('IntersectionObserver' in window&&!links.some(a=>a.getAttribute('aria-current')==='page')){const sections=['discover','ecosystem'].map(id=>document.getElementById(id)).filter(Boolean);const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const a=links.find(a=>a.hash===`#${entry.target.id}`);if(a&&!nav.matches(':hover')&&!nav.contains(document.activeElement))move(a)}},{rootMargin:'-20% 0px -45% 0px'});sections.forEach(s=>observer.observe(s));}
  const onScroll=()=>glass?.classList.toggle('is-scrolled',window.scrollY>24);
  window.addEventListener('scroll',onScroll,{passive:true});onScroll();
 }
 const detected=platformFromUA(navigator.userAgent);
 const osNames={macos:'macOS',windows:'Windows',linux:'Linux',android:'Android'};
 if(detected&&osNames[detected]){
  const heroCta=document.querySelector('[data-hero-download]');
  if(heroCta?.dataset.template)heroCta.textContent=`${heroCta.dataset.template.replace('{os}',osNames[detected])} ↓`;
  const chip=document.querySelector(`[data-platform-item="${detected}"]`);
  if(chip)chip.dataset.currentPlatform='true';
 }
 for(const el of document.querySelectorAll('[data-specular]')){
  el.addEventListener('pointermove',e=>{if(reduced.matches||e.pointerType==='touch')return;const r=el.getBoundingClientRect();el.style.setProperty('--sx',`${(e.clientX-r.left).toFixed(1)}px`);el.style.setProperty('--sy',`${(e.clientY-r.top).toFixed(1)}px`);el.style.setProperty('--specular-o','1');});
  el.addEventListener('pointerleave',()=>{el.style.setProperty('--specular-o','0');});
 }
 for(const card of document.querySelectorAll('[data-spotlight]')){
  card.addEventListener('pointermove',e=>{if(reduced.matches||e.pointerType==='touch')return;const r=card.getBoundingClientRect();card.style.setProperty('--light-x',`${(e.clientX-r.left).toFixed(1)}px`);card.style.setProperty('--light-y',`${(e.clientY-r.top).toFixed(1)}px`);card.style.setProperty('--spot-o','1');});
  card.addEventListener('pointerleave',()=>{card.style.setProperty('--spot-o','0');});
 }
 const contactForm=document.querySelector('[data-contact-form]');
 if(contactForm){
  const status=contactForm.querySelector('[data-contact-status]');
  const buildText=()=>{const fd=new FormData(contactForm);const name=String(fd.get('name')||'').trim(),from=String(fd.get('email')||'').trim(),topic=String(fd.get('topic')||'').trim(),msg=String(fd.get('message')||'').trim();return {subject:`[Sapira] ${topic||'Contact'}${name?` — ${name}`:''}`,body:`${msg}\n\n— ${name}${from?` (${from})`:''}`};};
  contactForm.addEventListener('submit',e=>{e.preventDefault();if(!contactForm.reportValidity())return;const email=contactForm.dataset.email;const {subject,body}=buildText();location.href=`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;if(status){status.textContent=contactForm.dataset.opened||'';status.hidden=false;}});
  const copyMsg=contactForm.querySelector('[data-copy-message]');
  copyMsg?.addEventListener('click',async()=>{if(!contactForm.reportValidity())return;const {subject,body}=buildText();const full=`To: ${contactForm.dataset.email}\nSubject: ${subject}\n\n${body}`;try{await navigator.clipboard.writeText(full);const orig=copyMsg.textContent;copyMsg.textContent=`${copyMsg.dataset.copied||'Copied'} ✓`;setTimeout(()=>{copyMsg.textContent=orig;},2200);}catch{}});
 }
 for(const btn of document.querySelectorAll('[data-copy-email]')){
  btn.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(btn.dataset.copyEmail);const orig=btn.textContent;btn.textContent=`${btn.dataset.copied||'Copied'} ✓`;setTimeout(()=>{btn.textContent=orig;},2200);}catch{}});
 }
 for(const stage of document.querySelectorAll('[data-showcase]')){
  const tabs=[...stage.querySelectorAll('[data-scene]')],panels=[...stage.querySelectorAll('[data-panel]')];if(!tabs.length||tabs.length!==panels.length)continue;
  const list=stage.querySelector('.showcase-tabs');list.setAttribute('role','tablist');
  function select(index,focus=false){tabs.forEach((tab,i)=>{const on=i===index;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;panels[i].hidden=!on;});stage.dataset.active=tabs[index].dataset.scene;if(focus)tabs[index].focus();}
  tabs.forEach((tab,i)=>{tab.hidden=false;tab.id=`tab-${tab.dataset.scene}`;tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panels[i].id);panels[i].setAttribute('role','tabpanel');panels[i].setAttribute('aria-labelledby',tab.id);panels[i].tabIndex=0;tab.addEventListener('click',()=>select(i));tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();select(next,true);});});
  stage.classList.add('interactive');select(0);
 }
 for(const filmStage of document.querySelectorAll('[data-film-stage]')){
  const video=filmStage.querySelector('video'),overlay=filmStage.querySelector('[data-film-play]'),playBtn=overlay?.querySelector('.film-play');
  if(!video||!overlay)continue;
  video.controls=false;overlay.hidden=false;
  const start=()=>{overlay.hidden=true;video.controls=true;filmStage.classList.add('is-playing');video.play().catch(()=>{});};
  overlay.addEventListener('click',start);
  video.addEventListener('play',()=>{overlay.hidden=true;video.controls=true;filmStage.classList.add('is-playing');});
  video.addEventListener('ended',()=>{filmStage.classList.remove('is-playing');video.controls=false;overlay.hidden=false;});
  if(playBtn){
   overlay.addEventListener('pointermove',e=>{if(reduced.matches||e.pointerType==='touch')return;const r=overlay.getBoundingClientRect();const dx=Math.max(-12,Math.min(12,(e.clientX-(r.left+r.width/2))*0.06));const dy=Math.max(-12,Math.min(12,(e.clientY-(r.top+r.height/2))*0.06));playBtn.style.transform=`translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(1.08)`;});
   overlay.addEventListener('pointerleave',()=>{playBtn.style.transform='';});
  }
 }
 if('IntersectionObserver' in window){const targets=[...document.querySelectorAll('.section-head,.showcase-stage,.film,.eco,.closing,.download-card')];const observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){e.target.classList.add('in-view');observer.unobserve(e.target)}},{threshold:.08});targets.forEach(el=>{el.classList.add('reveal');observer.observe(el)});const animations=new IntersectionObserver(entries=>entries.forEach(e=>e.target.classList.toggle('motion-visible',e.isIntersecting)));document.querySelectorAll('.showcase-stage,.hero-visual').forEach(el=>animations.observe(el));}
}
if(typeof document!=='undefined')motionExperience();
