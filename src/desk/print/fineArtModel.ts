import type { ColorRaster, PhotoPrintPlan } from './photoPrintModel';

export interface Profile {
  id:string; name:string; space:string; kind:string; pcs:string; version:string;
  proof:boolean; source:boolean;
}
export interface Stored extends Profile {
  bytes:Uint8Array; label:string; conditions:string; imported:number; schema:1;
}
export interface Source {
  format:string; depth:number; space:string; alpha:boolean; embedded?:Profile;
  tags:string[]; blocker?:string; provenance:string; assigned?:string;
}
export interface Recipe {ev:number; contrast:number; black:number; white:number; mono:boolean; shadows:number; highlights:number}
export const neutral:Recipe=Object.freeze({ev:0,contrast:0,black:0,white:1,mono:false,shadows:0,highlights:0});
export type Recipes=Record<string,Recipe>;
export type View='original'|'adjusted'|'proof';
export type Intent=0|1;
export interface Rendered {
  info:Source; blob:Blob; bins:number[]; dark:number; bright:number; width:number; height:number;
}
export type Request={bytes:Uint8Array;assignment?:Stored;recipe:Recipe};
type Task={target:'library'|'inspect';bytes:Uint8Array} |
  (Request & {target:View;proof?:Stored;gamut?:boolean;intent:Intent;bpc:boolean}) |
  (Request & {target:'output';rotation:number});

export function execute<T>(task:Task,signal?:AbortSignal):Promise<T>{
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('desk/icc/render.mjs',document.baseURI),{type:'module'});
    const finish=()=>{
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      worker.terminate();
    };
    const fail=(code:string)=>{finish();reject(Error(code))};
    const cancel=()=>fail('CANCELLED');
    const timer=setTimeout(()=>fail('TIME_LIMIT'),task.target==='output'?120000:30000);
    if(signal?.aborted)return cancel();
    signal?.addEventListener('abort',cancel,{once:true});
    worker.onerror=()=>fail('CMS_UNAVAILABLE');
    worker.onmessage=({data})=>{
      if(data.error||data.info?.blocker&&task.target!=='inspect')return fail(data.error||data.info.blocker);
      finish();resolve(data);
    };
    try{worker.postMessage(task)}catch{fail('INVALID_DATA')}
  });
}

export async function output(request:Request,rotation:number,signal?:AbortSignal){
  return execute<ColorRaster>({...request,target:'output',rotation},signal);
}

// IndexedDB stores immutable profile bytes under the SHA-256 key. No filesystem paths.
export async function library(op:'list'|'add'|'remove'|'edit',profile?:Stored):Promise<Stored[]>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const open=indexedDB.open('sapira.print.icc',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('profiles',{keyPath:'id'});
    open.onerror=()=>reject(Error('STORAGE'));
    open.onsuccess=()=>resolve(open.result);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('profiles',op==='list'?'readonly':'readwrite');
      const store=tx.objectStore('profiles');
      if(profile){
        if(op==='remove')store.delete(profile.id);
        else if(op==='edit'){
          const read=store.get(profile.id);
          read.onsuccess=()=>{if(read.result)store.put({...read.result,label:profile.label,conditions:profile.conditions})};
        }else if(op==='add'){
          const read=store.getKey(profile.id);
          read.onsuccess=()=>{if(!read.result)store.add(profile)};
        }
      }
      const result=store.getAll();
      tx.oncomplete=()=>op==='list'?resolve(result.result.filter(row=>row.schema===1)):resolve([]);
      tx.onabort=()=>reject(Error('STORAGE'));
    });
  }finally{db.close()}
}

export function snapshot(plan:PhotoPrintPlan,recipes:Recipes,assigned:Record<string,string>,proof:string,intent:Intent,bpc:boolean){
  return Object.freeze({schema:1,physical:plan.revision,recipes:Object.freeze({...recipes}),
    assigned:Object.freeze({...assigned}),proof,intent,bpc,owner:'printer',outputICC:null,
    monitor:'browser-sRGB',driverNeutrality:'unknown',engine:'lcms-wasm 1.0.5',working:'sRGB8'} as const);
}
export function preflight(plan:PhotoPrintPlan,sources:Record<string,Source>,assigned:Record<string,string>,profiles:Stored[],owner:string,proof:string,threshold=240){
  const blocks=new Set<string>(),warnings=new Set(['MEDIA_UNKNOWN']);
  if(owner!=='printer')blocks.add('DRIVER_UNVERIFIABLE');
  for(const p of plan.placements){
    const src=sources[p.assetId];
    if(!src)blocks.add('INSPECTING');
    else if(src.blocker)blocks.add(src.blocker);
    else if(assigned[p.assetId]){
      if(!profiles.some(i=>i.source&&i.id===assigned[p.assetId]))blocks.add('ICC_MISSING');
    }else if(src.provenance==='sRGB fallback')warnings.add('RGB_UNTAGGED');
    if(p.ppi.minPpi!==null&&p.ppi.minPpi<threshold)warnings.add('PPI_LOW');
  }
  return {blocks:[...blocks],warnings:[...warnings],proof:profiles.some(p=>p.id===proof&&p.proof)?[]:['PROOF_MISSING']};
}
