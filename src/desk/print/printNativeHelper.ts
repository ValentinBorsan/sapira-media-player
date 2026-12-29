import { inspectScanPdf, renderScanPdfPagePreview } from '../scan/scanPdfRenderer';
import {ptToMm,type PrintDispatchOutcome,type PrintPlanPageTransform} from './printModel';
import {tr,type SapiraLanguage} from '../../utils/i18n';

export async function dispatchPreparedPdfToNativePrint(params: {
  pdfBytes: Uint8Array;
  sheetWidthMm: number;
  sheetHeightMm: number;
  deviceName?: string;
  copies: number;
  landscape: boolean;
  language:SapiraLanguage;
  transforms?:PrintPlanPageTransform[];
  correction?:{dx:number;dy:number};
  summary?:string;
  current?:()=>boolean;
}): Promise<PrintDispatchOutcome> {
  if (!window.sapira?.printDispatchPdf) return {status:'failed',message:'electron-runtime-required'};
  const {sheetWidthMm:w,sheetHeightMm:h,language,transforms,correction,deviceName}=params;
  const info=await inspectScanPdf(params.pdfBytes);
  if(!info.pageCount || info.pageCount>200 || (transforms && transforms.length!==info.pageCount))
    throw Error('INVALID_PAGE_COUNT');
  const pageRects=info.pageBoxesPt.map(({width,height},i)=>{
    const t=transforms?.[i];
    if(Math.abs(ptToMm(width)-(t?ptToMm(t.sourceWidthPt):w))>0.05 ||
       Math.abs(ptToMm(height)-(t?ptToMm(t.sourceHeightPt):h))>0.05) throw Error('PAGE_BOX_MISMATCH');
    if(t) return {x:ptToMm(t.offsetXPt),y:ptToMm(t.offsetYPt),
      width:ptToMm(t.sourceWidthPt*t.scale),height:ptToMm(t.sourceHeightPt*t.scale)};
    return {x:correction?.dx??0,y:correction?.dy??0,width:w,height:h};
  });
  const title=tr(language,{ro:'Verifică în dialog hârtia, orientarea și imprimanta. O pagină pe coală, 100%, fără redimensionare. Setările finale nu pot fi verificate.',
    it:'Controlla carta, orientamento e stampante. Una pagina per foglio, 100%, senza adattamento. Impostazioni finali non verificabili.',
    en:'Check paper, orientation and printer. One page per sheet, 100%, no extra scaling. Final settings cannot be verified.'});
  const direction=params.landscape?tr(language,{ro:'Peisaj',it:'Orizzontale',en:'Landscape'}):tr(language,{ro:'Portret',it:'Verticale',en:'Portrait'});
  const summary=params.summary ?? tr(language,{ro:'Corecție oprită · margini hardware necunoscute',it:'Correzione disattivata · margini ignoti',en:'Correction off · hardware margins unknown'});
  if(!window.confirm([title,deviceName,`${w} × ${h} mm · ${direction} · ${info.pageCount} p. × ${params.copies}`,summary,
    `Δ X ${correction?.dx??0} mm · Y ${correction?.dy??0} mm`].filter(Boolean).join('\n'))) return {status:'cancelled'};
  const pageImages:string[]=[];
  let size=0;
  for(let i=0;i<info.pageCount;i++){
    if(params.current && !params.current()) throw Error('STALE_PLAN');
    const url=await renderScanPdfPagePreview(params.pdfBytes,i,3600,true);
    size+=url.length;
    if(size>256*1024*1024) throw Error('JOB_TOO_LARGE');
    pageImages.push(url);
  }
  if(params.current && !params.current()) throw Error('STALE_PLAN');
  return window.sapira.printDispatchPdf({pdfBytes:params.pdfBytes,pageImages,pageRects,
    sheetWidthMm:w,sheetHeightMm:h,deviceName,copies:params.copies,landscape:params.landscape});
}
