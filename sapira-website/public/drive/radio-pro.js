/* Quality preferences rank available streams; no transcoding or invented bitrate. */
(()=>{'use strict';
const modes=['auto','data','high'];const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function rank(items,mode='auto',last=''){const unique=new Map();for(const x of items){if(!x?.url)continue;const old=unique.get(x.url);if(!old||(!old.bitrate&&x.bitrate))unique.set(x.url,x)}return [...unique.values()].sort((a,b)=>{if(mode==='auto')return Number(b.url===last)-Number(a.url===last);const score=x=>!x.bitrate?1e6:mode==='data'?x.bitrate:-x.bitrate;return score(a)-score(b)||Number(b.url===last)-Number(a.url===last)})}
function bankData(input,legacy){return Array.from({length:3},(_,i)=>Array.from({length:6},(_,j)=>Array.isArray(input?.[i])?input[i][j]||null:i===0?legacy?.[j]||null:null))}
window.SapiraDriveRadioPro={rank,bankData,norm,modes};})();
