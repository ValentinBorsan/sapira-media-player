import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import * as pdfLib from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

function loadTsModule(relPath, extraDeps = {}) {
  const fullPath = path.resolve(relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;
  const mod = { exports: {} };
  const localRequire = (spec) => {
    if (spec === 'pdf-lib') return pdfLib;
    if (spec === '@pdf-lib/fontkit') return { __esModule: true, default: fontkit };
    if (extraDeps[spec]) return extraDeps[spec];
    return {};
  };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, localRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const printModel = loadTsModule('src/desk/print/printModel.ts');
const model = loadTsModule('src/desk/print/photoPrintModel.ts', { './printModel': printModel });
const bytes = fs.readFileSync('tests/fixtures/print/orientation.png');
const asset = {id:'a',widthPx:1200,heightPx:900,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
const plan = args => model.buildPhotoPrintPlan([asset],'a',{...model.DEFAULT_PHOTO_PRINT_SETTINGS,frameMode:'margins',marginMm:10,...args},[]);
const close = (a,b) => assert.ok(Math.abs(a-b)<0.00001, a+' vs '+b);
function stream(page){
 const obj=page.node.Contents();
 return pdfLib.decodePDFRawStream(obj.lookup ? obj.lookup(0) : obj).decode();
}
for (const marginMm of [2,10]) test('Physical photo clip '+marginMm,async()=>{
 const p=plan({marginMm,fitMode:'fill'});
 const out=await model.buildPhotoPrintPdf(p,async()=>({bytes,mime:'image/png'}));
 const page=(await pdfLib.PDFDocument.load(out.bytes)).getPage(0);
 close(page.getWidth(),595.27559055);close(page.getHeight(),841.88976378);
 assert.deepEqual(page.getMediaBox(),page.getCropBox());
 const rect=Buffer.from(stream(page)).toString().match(/([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re/).slice(1).map(x=>Number(x)*25.4/72);
 console.log('clip mm',rect);
 const pl=p.placements[0];
 rect.forEach((v,i)=>close(v,[pl.frameXMm,297-pl.frameYMm-pl.frameHMm,pl.frameWMm,pl.frameHMm][i]));
});
test('Reject non-finite offsets and overshoot',()=>{
 for(const offsetXMm of [NaN,Infinity,10.1]) assert.equal(plan({offsetXMm}).canDispatch,false);
});
test('Fit stays full precision',()=>close(plan({rotateDeg:90}).placements[0].drawHMm,190*4/3));

const cases=JSON.parse(fs.readFileSync('Sapira-Print-Studio-Phase-1.4.1-Kit/fixtures/geometry-cases.json')).cases;
const sample=id=>cases.find(c=>c.id===id);
const precision=loadTsModule('src/desk/print/precision.ts',{'./printModel':printModel,'./photoPrintModel':model});
const native=loadTsModule('electron/printTransport.ts');

test('A4, landscape, explicit size and asymmetric hardware fixtures',()=>{
 for(const c of cases.filter(c=>c.expectedFrame)){
  const [w,h]=c.paper;
  if(c.hardware){
   assert.deepEqual(model.safeFrame(w,h,c.margin,c.hardware),c.expectedFrame);
   assert.ok(plan({marginMm:c.margin,hardware:c.hardware}).warnings.includes('CLIPPING_RISK'));
   continue;
  }
  const p=plan(c.frameSize?{frameMode:'size',presetId:'custom',customWidthMm:100,customHeightMm:150}:
    {marginMm:c.margin,orientation:w>h?'landscape':'portrait'});
  assert.ok(p.warnings.includes('UNKNOWN_HARDWARE_MARGINS'));
  const f=p.placements[0];
  assert.deepEqual([f.frameXMm,f.frameYMm,f.frameWMm,f.frameHMm],c.expectedFrame);
 }
 assert.equal(plan({paperId:'a5'}).sheetWidthMm,148);
 for(const marginMm of [NaN,Infinity,-1,sample('invalid-margin').margin])assert.equal(plan({marginMm}).canDispatch,false);
 for(const c of cases.filter(c=>c.raw))assert.equal(model.parseMm(c.raw),c.expected);
 for(const v of ['','2,','Infinity','--1','1e3'])assert.equal(model.parseMm(v),null);
});

test('Fit, Fill, pan and four SVG orientations are derived from the PDF placement',()=>{
 for(const rotateDeg of [0,90,180,270]){
  for(const fitMode of ['fit','fill']){
   const p=plan({rotateDeg,fitMode}).placements[0];
   const r=model.previewRect(p);
   close(r.width/r.height,4/3);
   close(r.x+r.width/2,p.frameWMm/2);close(r.y+r.height/2,p.frameHMm/2);
   const c=sample(rotateDeg%180?'rotation-90-fit':fitMode);
   if(fitMode==='fit'||rotateDeg%180===0)
    (c.expectedContent??c.expectedUnclippedContent).forEach((v,i)=>close(v,[p.drawXMm,p.drawYMm,p.drawWMm,p.drawHMm][i]));
   close(p.ppi.minPpi,p.ppi.cropPxW*25.4/p.ppi.drawWMm);
  }
 }
 close(plan({fitMode:'fill',panX:-1}).placements[0].drawXMm,10);
 assert.equal(plan({fitMode:'fill',panX:1.1}).canDispatch,false);
});

test('Frozen snapshots, target isolation, stale plan and redaction',()=>{
 const p=plan({printerDeviceId:'private-id'});
 assert.throws(()=>{p.placements[0].frameXMm=5});
 assert.equal(p.canExport,true);assert.equal(p.canDispatch,false);
 assert.equal(precision.findings(p,false,p.revision).some(f=>f.severity==='blocker'),false);
 assert.ok(precision.findings(p,true,plan({marginMm:2}).revision).some(f=>f.code==='STALE_PLAN'));
 assert.ok(precision.findings(p,true,p.revision,{dx:11,dy:0}).some(f=>f.code==='OFFSET_OUTSIDE'));
 const json=JSON.stringify(precision.diagnostic(p,'id','NOT_RUN'));
 assert.ok(!json.includes('private-id')&&!json.includes(asset.sha256));
});

test('Manual translation, scale, skew, consistency, wrong key and portable PDF',()=>{
 const t=precision.calibration(210,297);
 const m={left:7,right:13,top:12,bottom:8,horizontal:100,vertical:100,skew:0};
 const offset=precision.measure(t,m);
 assert.deepEqual([offset.dx,offset.dy],sample('offset-sign').expectedCorrection);
 for(const invalid of [{horizontal:95},{vertical:100.51},{skew:0.51},{left:6.4},{left:-1}])
   assert.equal(precision.measure(t,{...m,...invalid}),null);
 const profile={schemaVersion:1,...offset,key:'A4',measured:1};
 assert.deepEqual(precision.compatible(profile,'A4',true,true),offset);
 for(const args of [['A5',true,true],['A4',false,true],['A4',true,false]])
   assert.equal(precision.compatible(profile,...args),undefined);
});

test('Vector calibration page, 10 mm frame and both 100 mm references',async()=>{
 const data=await precision.testPdf(precision.calibration(210,297));
 const doc=await pdfLib.PDFDocument.load(data);
 assert.equal(doc.getPageCount(),1);
 const page=doc.getPage(0);
 close(page.getWidth(),595.27559055);close(page.getHeight(),841.88976378);
 const content=Buffer.from(stream(page)).toString();
 assert.ok(!content.includes(' Do'));
 assert.match(content,/h\s+S/);
 if(process.env.SAPIRA_TEST_OUTPUT) fs.writeFileSync(path.join(process.env.SAPIRA_TEST_OUTPUT,'Test-A4.pdf'),data,{flag:'wx'});
 const points=Array.from(content.matchAll(/([\d.]+) ([\d.]+) [ml]\b/g),m=>m.slice(1).map(v=>+v*25.4/72));
 for(const [x,y] of [[190,277],[55,148.5],[155,148.5],[105,98.5],[105,198.5]])
   assert.ok(points.some(([a,b])=>Math.abs(a-x)<.01&&Math.abs(b-y)<.01),content);
});

test('Native adapter requests actual paper, no reflow and no silent jobs',()=>{
 const opts=native.nativeOptions(297,210,3,'qa');
 assert.deepEqual(opts.pageSize,{width:210000,height:297000});
 assert.equal(opts.landscape,true);assert.equal(opts.copies,3);
 assert.equal(opts.scaleFactor,100);assert.equal(opts.silent,false);assert.equal(opts.pagesPerSheet,1);
 assert.equal(opts.margins.marginType,'none');
 assert.doesNotMatch(native.printCss(210,297),/vw|vh|contain/);
 assert.equal(native.pageStyle({x:3,y:-2,width:210,height:297}),'left:3mm;top:-2mm;width:210mm;height:297mm');
 assert.throws(()=>native.pageStyle({x:'0;hack',y:0,width:1,height:1}));
 assert.deepEqual([[true],[false,'Cancelled'],[false,'Offline'],[false]].map(a=>native.printResult(...a).status),
  ['accepted','cancelled','failed','unknown']);
});

test('Prepared PDF mock uses snapshot geometry and cancels before rendering', async()=>{
 let rendered=0,sent=0,confirm=false;
 const renderer={
  inspectScanPdf:async()=>({pageCount:2,pageBoxesPt:[1,2].map(()=>({width:printModel.mmToPt(210),height:printModel.mmToPt(297)}))}),
  renderScanPdfPagePreview:async()=>{rendered++;return 'data:image/png;base64,QQ=='}
 };
 const bridge=loadTsModule('src/desk/print/printNativeHelper.ts',{
  './printModel':printModel,'../scan/scanPdfRenderer':renderer,'../../utils/i18n':{tr:(_,v)=>v.en}
 });
 const job={pdfBytes:bytes,language:'en',sheetWidthMm:210,sheetHeightMm:297,landscape:false,copies:2,correction:{dx:3,dy:-2}};
 globalThis.window={confirm:()=>confirm,sapira:{printDispatchPdf:async payload=>{
  sent++;
  assert.equal(payload.copies,2);assert.equal(payload.pageImages.length,2);
  assert.deepEqual(payload.pageRects,[1,2].map(()=>({x:3,y:-2,width:210,height:297})));
  return {status:'unknown'};
 }}};
 try{
  const send=bridge.dispatchPreparedPdfToNativePrint;
  assert.equal((await send(job)).status,'cancelled');assert.equal(rendered,0);
  confirm=true;
  await assert.rejects(send({...job,current:()=>false}),/STALE_PLAN/);
  await assert.rejects(send({...job,sheetHeightMm:298}),/PAGE_BOX_MISMATCH/);
  assert.equal((await send(job)).status,'unknown');
  assert.equal(rendered,2);assert.equal(sent,1);
 }finally{delete globalThis.window}
});
