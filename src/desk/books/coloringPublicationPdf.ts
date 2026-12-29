import { buildColoringInteriorPdf, type ColoringRenderedPdfImage } from './coloringPdfExport';
import { renderColoringMaterialWithRecipe } from './coloringWorkshop';
import { sha256HexBytes, type ColoringOverlayFontId } from './coloringModel';
import type { PublicationPlan } from './coloringPublication';

const fontFiles = {serif:'NotoSerif-Regular.ttf','serif-bold':'NotoSerif-Bold.ttf','serif-italic':'NotoSerif-Italic.ttf',sans:'NotoSans-Regular.ttf','sans-bold':'NotoSans-Bold.ttf'};
const fonts = new Map<string,Uint8Array>();
async function font(name:string){
  const cached=fonts.get(name);
  if(cached) return cached;
  const bytes=window.sapira?.readBundledPdfFont ? await window.sapira.readBundledPdfFont(name) :
    new Uint8Array(await (await fetch('./fonts/pdf/'+name)).arrayBuffer());
  if(!bytes?.length) throw Error(name);
  fonts.set(name,bytes);
  return bytes;
}
function decode(url:string){
  return Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),c=>c.charCodeAt(0));
}
export async function makePublicationPdf(plan:PublicationPlan,locale:'ro'|'it'|'en',signal:AbortSignal,
  progress:(n:number)=>void, rows=plan.rows, edge=12000){
  const rendered:ColoringRenderedPdfImage[]=[];
  const cache=new Map<string,ColoringRenderedPdfImage>();
  const variants:Partial<Record<ColoringOverlayFontId,Uint8Array>>={};
  let size=0;
  for(const [i,row] of rows.entries()){
    signal.throwIfAborted();
    progress(i);
    const page=row.page;
    for(const overlay of page.textOverlays||[]) variants[overlay.fontId]=await font(fontFiles[overlay.fontId]);
    if(page.kind!=='illustration') continue;
    const asset=row.assetId && plan.data.assets[row.assetId];
    if(!asset||!page.materialId) throw Error('p. '+row.physicalIndex);
    let art=cache.get(page.materialId);
    if(!art){
      if(await sha256HexBytes(decode(asset.dataUrl))!==asset.sha256) throw Error('SHA-256 · p. '+row.physicalIndex);
      signal.throwIfAborted();
      const image=await renderColoringMaterialWithRecipe(asset.dataUrl,row.recipe,edge);
      const pngBytes=decode(image.dataUrl);
      size+=pngBytes.byteLength;
      if(size>256*1024*1024) throw Error('PDF > 256 MiB');
      art={pageId:page.id,widthPx:image.width,heightPx:image.height,pngBytes};
      cache.set(page.materialId,art);
    }
    rendered.push({...art,pageId:page.id});
  }
  signal.throwIfAborted();
  const result=await buildColoringInteriorPdf(plan.project,rendered,await font(fontFiles.serif),locale,variants,{
    overridePages:rows.map(r=>r.page), titleSuffix:plan.target==='proof'?'Chapter Proof':undefined,
    onPage:async i=>{
      if(i%4===0) await new Promise(resolve=>setTimeout(resolve,0));
      signal.throwIfAborted();
      progress(rows.length+i+1);
    }
  });
  signal.throwIfAborted();
  if(!result.postflight.ok) throw Error(result.postflight.errors.join(', '));
  if(rows===plan.rows){
    const {offlinePdfReader}=await import('../scan/scanPdfRenderer');
    const pdf=offlinePdfReader();
    const document=await pdf.getDocument({data:result.bytes.slice(),isEvalSupported:false,useSystemFonts:false,stopAtErrors:true}).promise;
    try{
      if(document.numPages!==rows.length) throw Error('PDF page count');
      for(const [i,row] of rows.entries()){
        signal.throwIfAborted();
        const page=await document.getPage(i+1);
        const ops=await page.getOperatorList();
        const image=ops.fnArray.some((op:number)=>op===pdf.OPS.paintImageXObject||op===pdf.OPS.paintInlineImageXObject||op===pdf.OPS.paintImageMaskXObject);
        if(image!==(row.page.kind==='illustration')) throw Error('PDF image · p. '+row.physicalIndex);
        const text=(await page.getTextContent()).items.map((item:{str?:string})=>item.str||'').join('').trim();
        if((row.page.kind==='blank'&&text)||(row.page.kind==='title'&&!text)||(row.folio&&!text.endsWith(String(row.folio)))) throw Error('PDF text · p. '+row.physicalIndex);
        page.cleanup();
        progress(rows.length*2+i+1);
      }
    }finally{await document.destroy();}
  }
  return result;
}

export async function previewPage(plan:PublicationPlan,locale:'ro'|'it'|'en',signal:AbortSignal,index:number,edge:number){
  const {renderScanPdfPagePreview}=await import('../scan/scanPdfRenderer');
  signal.throwIfAborted();
  if(index<0){
    const {renderCoverPdf,createBrowserFontProvider}=await import('./booksPdfEngine');
    const pdf=await renderCoverPdf({project:plan.project,fontProvider:createBrowserFontProvider()});
    if(!pdf.postflight.ok) throw Error('PDF');
    return renderScanPdfPagePreview(pdf.bytes,0,edge);
  }
  const pdf=await makePublicationPdf(plan,locale,signal,()=>{},[plan.rows[index]],edge<256?480:12000);
  return renderScanPdfPagePreview(pdf.bytes,0,edge);
}
