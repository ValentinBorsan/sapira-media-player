export interface PageRect { x:number; y:number; width:number; height:number }

export function pageStyle(raw:unknown) {
  if(!raw || typeof raw!=='object') throw Error('invalid-print-rect');
  const {x,y,width,height}=raw as PageRect;
  if(![x,y,width,height].every(n=>Number.isFinite(n)&&Math.abs(n)<=10000) || width<=0 || height<=0)
    throw Error('invalid-print-rect');
  return `left:${x}mm;top:${y}mm;width:${width}mm;height:${height}mm`;
}

export function printCss(w:number,h:number){
  return `@page{size:${w}mm ${h}mm;margin:0}
    html,body{margin:0;padding:0;background:white}
    .p{position:relative;width:${w}mm;height:${h}mm;overflow:hidden;break-inside:avoid}
    .p+.p{break-before:page}
    .p img{position:absolute;display:block;max-width:none;max-height:none}`;
}

export function nativeOptions(w:number,h:number,copies:number,deviceName?:string){
  // Electron takes unoriented media in microns. CSS already describes the oriented sheet.
  return {silent:false,printBackground:true,margins:{marginType:'none' as const},
    copies,deviceName,landscape:w>h,pagesPerSheet:1,scaleFactor:100,
    pageSize:{width:Math.round(Math.min(w,h)*1000),height:Math.round(Math.max(w,h)*1000)}};
}

export function printResult(ok:boolean,reason?:string){
  if(ok) return {status:'accepted' as const};
  if(!reason) return {status:'unknown' as const};
  if(/cancel/i.test(reason)) return {status:'cancelled' as const};
  return {status:'failed' as const,message:reason};
}
