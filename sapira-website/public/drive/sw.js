/* Sapira Drive shell 56 — parked notice toast. Only scoped app resources. */
const version=59,name='sapira-drive-v59',scope=new URL(self.registration.scope);
const shell=['./index.html','./deck.css?v=ambientfit48','./deck.js?v=ambientfit48','./sapira.svg','./drive.css?v=58','./drive-mobile.css?v=ambientfit48','./voice.js?v=voice22','./sapira-radio-engine.js?v=hybrid21','./drive.js?v=59','./radio-pro.js?v=34','./audio-studio.js?v=34','./automotive-design.js?v=57','./connectivity.js?v=58','./stations.js?v=34','./music-metadata.js?v=34','./music-library.js?v=34','./usb-media.js?v=34','./parking.js?v=34','./privacy.js?v=34','./privacy.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'].map(x=>new URL(x,scope).href);
const homeKey=shell[0],privacyKey=new URL('privacy.html',scope).href,readyKey=new URL('__sapira_cache_ready_v59__',scope).href;
let warming=null,nextRetry=0;
function validResponse(url,res){if(!res||!res.ok||res.status!==200||res.redirected||res.type==='opaqueredirect')return false;const path=new URL(url).pathname,type=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();if(path.endsWith('.html'))return type==='text/html';if(path.endsWith('.js'))return /^(?:application|text)\/(?:javascript|ecmascript|x-javascript)$/.test(type);if(path.endsWith('.css'))return type==='text/css';if(path.endsWith('.webmanifest'))return ['application/manifest+json','application/json','text/plain'].includes(type);if(path.endsWith('.png'))return type==='image/png';if(path.endsWith('.svg'))return type==='image/svg+xml';return false}
// Sapira Drive validated manifest repair — do not accept HTML or invalid JSON as a manifest.
const manifestKey=new URL('manifest.webmanifest',scope).href;
const expectedManifest={"name": "Sapira Drive", "start_url": "./", "scope": "./", "display": "standalone", "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"}]};
const expectedHomeRefs=["audio-studio.js?v=34", "automotive-design.js?v=57", "connectivity.js?v=58", "deck.css?v=ambientfit48", "deck.js?v=ambientfit48", "drive-mobile.css?v=ambientfit48", "drive.css?v=58", "drive.js?v=59", "music-library.js?v=34", "music-metadata.js?v=34", "parking.js?v=34", "radio-pro.js?v=34", "sapira-radio-engine.js?v=hybrid21", "stations.js?v=34", "usb-media.js?v=34", "voice.js?v=voice22"];
// Manifest-only MIME recovery: validate the original body before repairing a missing header.
function matchesManifest(m){
  if(!m||typeof m!=='object'||Array.isArray(m))return false;
  for(const k of ['name','start_url','scope','display'])if(m[k]!==expectedManifest[k])return false;
  return Array.isArray(m.icons)&&expectedManifest.icons.every(icon=>m.icons.some(i=>i&&i.src===icon.src&&i.sizes===icon.sizes&&i.type===icon.type));
}
async function normalizeManifest(res){
  if(!res||!res.ok||res.status!==200||res.redirected||res.type==='opaqueredirect'||res.type==='opaque'||res.type==='error')return res;
  if((res.headers.get('content-type')||'').trim())return res;
  try{
    const body=await res.clone().text();
    if(!matchesManifest(JSON.parse(body)))return res;
    return new Response(body,{status:200,headers:{'Content-Type':'application/manifest+json; charset=utf-8'}});
  }catch{return res}
}
async function validAsset(url,res){
  if(!validResponse(url,res))return false;
  if(url===homeKey){
    const html=await res.clone().text();
    return html.includes('name="sapira-drive-shell" content="'+version+'"') && expectedHomeRefs.every(ref=>html.includes(ref));
  }
  if(url===privacyKey)return (await res.clone().text()).includes('class="drive-privacy"');
  if(url===manifestKey){try{return matchesManifest(await res.clone().json())}catch{return false}}
  return true;
}
async function readAsset(key){
  // Pages redirects index.html to /drive/ and privacy.html to /drive/privacy.
  const canonical=key===homeKey?new URL(scope.href):key===privacyKey?new URL('privacy',scope):new URL(key);
  if(key===homeKey||key===privacyKey)canonical.searchParams.set('__sapira_shell',String(version));
  async function get(url){const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),8000);try{return await fetch(new Request(url,{cache:'no-store',redirect:'error',mode:'same-origin',signal:ac.signal}))}finally{clearTimeout(timer)}}
  let res=await get(canonical.href);
  if(key===manifestKey)res=await normalizeManifest(res);
  // Plain static hosts may expose privacy.html without an extensionless route.
  if(key===privacyKey&&!(await validAsset(key,res))){const alt=new URL(key);alt.searchParams.set('__sapira_shell',String(version));res=await get(alt.href)}
  if(!(await validAsset(key,res)))throw Error('Invalid or stale Drive resource: '+key+' | HTTP '+res.status+' | MIME '+(res.headers.get('content-type')||'(missing)')+' | expected shell '+version);
  return res;
}
async function complete(){try{if(!(await caches.has(name)))return false;const c=await caches.open(name);if(!(await c.match(readyKey)))return false;const hits=await Promise.all(shell.map(k=>c.match(k)));return hits.every((r,i)=>validResponse(shell[i],r))&&await validAsset(homeKey,hits[0])&&await validAsset(privacyKey,hits[shell.indexOf(privacyKey)])&&await validAsset(manifestKey,hits[shell.indexOf(manifestKey)])}catch{return false}}
async function prepare(){
  if(await complete())return true;
  try{
    // Validate every response before writing the new cache. Never mix versions.
    const assets=await Promise.all(shell.map(readAsset));
    await caches.delete(name);const c=await caches.open(name);
    for(let i=0;i<shell.length;i++)await c.put(shell[i],assets[i]);
    await c.put(readyKey,new Response('59',{headers:{'Content-Type':'text/plain'}}));
    return true;
  }catch(err){try{await caches.delete(name)}catch{};console.warn('[Sapira Drive] Offline cache not ready; online navigation remains available.',String(err));return false}
}
function warm(force=false){if(warming)return warming;if(!force&&Date.now()<nextRetry)return Promise.resolve(false);warming=(async()=>{const already=await complete();const ok=already||await prepare();nextRetry=Date.now()+(ok?300000:30000);if(ok&&!already){try{for(const c of await self.clients.matchAll({type:'window'}))c.postMessage({type:'DRIVE_CACHE_READY'})}catch{}}return ok})().catch(()=>false).finally(()=>{warming=null});return warming}
// Deliberate one-release recovery: do not leave a broken predecessor in charge
// merely because the CDN is serving an old HTML shell. No automatic reload.
self.addEventListener('install',e=>e.waitUntil((async()=>{if(!await warm(true))throw Error('Incomplete Drive release');await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// Older caches are retained for this migration; no user storage is touched.
self.addEventListener('message',e=>{
  if(e.data==='RETRY_DRIVE_CACHE')e.waitUntil(warm(true));
  if(e.data==='SKIP_WAITING')e.waitUntil((async()=>{const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});const others=clients.filter(c=>{const u=new URL(c.url);return u.origin===scope.origin&&u.pathname.startsWith(scope.pathname)&&c.id!==e.source?.id});if(others.length){e.source?.postMessage({type:'DRIVE_UPDATE_BLOCKED',count:others.length});return}await self.skipWaiting()})());
});
async function safeCache(key){try{if(!(await caches.has(name)))return null;const c=await caches.open(name);if(!(await c.match(readyKey)))return null;const hit=await c.match(key);return await validAsset(key,hit)?hit:null}catch{return null}}
function unavailable(){return new Response('Sapira Drive is temporarily unavailable. Reconnect and reload. / Sapira Drive este temporar indisponibil. Reconectează-te și reîncarcă pagina.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})}
async function navigation(request,key){
  try{
    const res=await fetch(request,{cache:'no-store'});
    // Preserve native manual redirects. A followed redirect must never be
    // replayed as a response to a request whose redirect mode is manual.
    if(res.type==='opaqueredirect'&&request.redirect==='manual')return res;
    if(res.redirected&&request.redirect!=='follow')throw Error('Unexpected followed redirect');
    if(res.type==='error'||res.type==='opaqueredirect')throw Error('Invalid navigation response');
    if(res.status<500)return res;
    return await safeCache(key)||res;
  }catch{return await safeCache(key)||unavailable()}
}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url),local=u.origin===scope.origin;
  if(!local)return;
  const nav=e.request.mode==='navigate';
  const home=nav&&(u.pathname===scope.pathname||u.pathname===scope.pathname+'index.html');
  const privacy=nav&&(u.pathname===scope.pathname+'privacy'||u.pathname===scope.pathname+'privacy.html');
  if(home||privacy){
    e.respondWith(navigation(e.request,home?homeKey:privacyKey));
    if(home)e.waitUntil(warm());
    return;
  }
  if(nav||!shell.includes(u.href)||u.href===homeKey||u.href===privacyKey)return;
  e.respondWith((async()=>{
    let response;
    try {
      response=await fetch(e.request,{cache:'no-cache'});
      if(u.href===manifestKey){
        response=await normalizeManifest(response);
        if(await validAsset(manifestKey,response))return response;
        return await safeCache(manifestKey)||(response.status!==200?response:new Response('Invalid Sapira Drive manifest',{status:502,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}}));
      }
      if(response.status<500)return response;
    } catch { /* The installed release can still serve offline assets. */ }
    return await safeCache(u.href)||response||Response.error();
  })());
});
