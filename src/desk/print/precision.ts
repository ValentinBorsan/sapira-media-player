import {PDFDocument,rgb} from 'pdf-lib';
import {mmToPt} from './printModel';
import {safeFrame, type Insets,type PhotoPrintPlan} from './photoPrintModel';

export type Shift={dx:number;dy:number};
export type Profile=Shift & {schemaVersion:1; key:string; measured:number; verified?:number};
export type Measurement=Insets & {horizontal:number; vertical:number; skew:number};

export function calibration(w:number,h:number,insets?:Insets) {
  const [x,y,width,height]=safeFrame(w,h,10,insets??{left:0,right:0,top:0,bottom:0});
  if(width<110||height<110) throw Error('TEST_FRAME_TOO_SMALL');
  return {x,y,width,height,w,h};
}

export function measure(target:ReturnType<typeof calibration>,m:Measurement) {
  const {left,right,top,bottom,horizontal,vertical,skew}=m;
  if(![left,right,top,bottom,horizontal,vertical,skew].every(n=>Number.isFinite(n)&&n>=0) ||
     Math.max(Math.abs(horizontal-100),Math.abs(vertical-100),skew,
       Math.abs(left+right+target.width-target.w),Math.abs(top+bottom+target.height-target.h))>0.5)
    return null;
  const dx=(right-left)/2,dy=(bottom-top)/2;
  return Math.abs(dx)<=20&&Math.abs(dy)<=20?{dx,dy}:null;
}

export function compatible(p:Profile|undefined,key:string,enabled:boolean,native:boolean) {
  if(!native||!enabled||p?.schemaVersion!==1||p.key!==key||!key||
     !Number.isFinite(p.measured)||p.measured<=0||
     (p.verified!==undefined&&(!Number.isFinite(p.verified)||p.verified<p.measured))||![p.dx,p.dy].every(n=>Number.isFinite(n)&&Math.abs(n)<=20)) return undefined;
  return {dx:p.dx,dy:p.dy};
}

export function findings(plan:PhotoPrintPlan,native:boolean,current:string,shift?:Shift,verified=false){
  const blocks=plan.errors.filter(e=>native||e!=='PRINTER_DISAPPEARED');
  if(current!==plan.revision) blocks.push('STALE_PLAN');
  const warnings=plan.warnings.filter(e=>native||e==='LOW_EFFECTIVE_PPI'||e==='FILL_CROPS_PHOTO');
  if(native&&shift){
    if(!verified) warnings.push('PROFILE_UNCONFIRMED');
    const hw=plan.request.hardware;
    for(const f of plan.placements){
      const x=f.frameXMm+shift.dx,y=f.frameYMm+shift.dy;
      if(x<0||y<0||x+f.frameWMm>plan.sheetWidthMm||y+f.frameHMm>plan.sheetHeightMm)
        blocks.push('OFFSET_OUTSIDE');
      else if(hw&&(x<hw.left||y<hw.top||x+f.frameWMm>plan.sheetWidthMm-hw.right||y+f.frameHMm>plan.sheetHeightMm-hw.bottom))
        warnings.push('CLIPPING_RISK');
    }
  }
  return [...new Set([...blocks,...warnings])].map(code=>({code,severity:blocks.includes(code)?'blocker':'warning'}));
}

export async function testPdf(t:ReturnType<typeof calibration>){
  const doc=await PDFDocument.create();
  const p=doc.addPage([mmToPt(t.w),mmToPt(t.h)]);
  const x=t.w/2,y=t.h/2;
  const point=(a:number,b:number)=>({x:mmToPt(a),y:mmToPt(t.h-b)});
  const line=(a:number,b:number,c:number,d:number)=>p.drawLine({start:point(a,b),end:point(c,d),thickness:0.35});
  p.drawRectangle({...point(t.x,t.y+t.height),width:mmToPt(t.width),height:mmToPt(t.height),borderWidth:0.35,borderColor:rgb(0,0,0),color:undefined});
  line(x-50,y,x+50,y);line(x,y-50,x,y+50);
  for(const d of [-50,0,50]){ line(x+d,y-2,x+d,y+2);line(x-2,y+d,x+2,y+d); }
  p.drawText(`TOP  /  ${t.width.toFixed(2)} x ${t.height.toFixed(2)} mm  /  X ${t.x}  Y ${t.y} mm`,{...point(t.x+4,t.y+6),size:8});
  p.drawText('100 mm',{...point(x+22,y-3),size:9});
  p.drawText('100 mm',{...point(x+3,y+35),size:9});
  return doc.save({useObjectStreams:false});
}

export function diagnostic(plan:PhotoPrintPlan,id:string,bridge:string,profile:Profile|undefined,shift?:Shift){
  const {sheetWidthMm:w,sheetHeightMm:h,request:r}=plan;
  return {schemaVersion:1,engine:'1.4.1',id,bridge,orientation:plan.orientation,paperMm:[w,h],
    expectedMediaBoxPt:[0,0,plan.sheetWidthPt,plan.sheetHeightPt],requestedScalePercent:100,
    hardware:{source:plan.hardwareSource,at:r.hardwareAt,insets:r.hardware,borderless:'unknown'},
    requestedMarginMm:r.frameMode==='margins'?r.marginMm:null,offsetMm:[r.offsetXMm,r.offsetYMm],
    nativeCorrection:shift,profileRevision:profile?.measured,verifiedAt:profile?.verified,
    portable:findings(plan,false,plan.revision),native:findings(plan,true,plan.revision,shift,!!profile?.verified),
    pages:plan.placements.map(({displayName,assetId,...geometry})=>geometry)};
}
