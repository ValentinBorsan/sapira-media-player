import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {deflateSync,inflateSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {buildSync} from 'esbuild';
import {PDFDocument,PDFName,decodePDFRawStream} from 'pdf-lib';
import {instantiate} from '../public/desk/icc/lcms.mjs';
import {inspect,sourceInfo,assign,simulate,hash,adjust} from '../public/desk/icc/color.mjs';

function domain(name) {
  const built=buildSync({entryPoints:['src/desk/print/'+name+'.ts'],platform:'node',bundle:true,format:'cjs',packages:'external',write:false});
  const mod={exports:{}};
  new Function('module','exports','require',built.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url));
  return mod.exports;
}
const art=domain('fineArtModel'),photo=domain('photoPrintModel');
const cms=await instantiate();
const read=file=>new Uint8Array(fs.readFileSync(file));
const proof=read('tests/fixtures/print/synthetic-proof.icc');
const input=read('tests/fixtures/print/synthetic-input.icc');
const srgb=read('public/desk/icc/sRGB.icc');
const png=read('tests/fixtures/print/orientation.png');
const asset={id:'a',widthPx:4000,heightPx:3000,sha256:await hash(png)};
const plan=marginMm=>photo.buildPhotoPrintPlan([asset],'a',{...photo.DEFAULT_PHOTO_PRINT_SETTINGS,frameMode:'margins',marginMm},[]);
const kit=JSON.parse(fs.readFileSync('Sapira-Print-Studio-Phase-1.5-Kit/fixtures/color-workflow-cases.json'));
test('v2/v4, CMS validation, duplicate labels, identity and role gates',async()=>{
  const a=await inspect(cms,proof),b=await inspect(cms,input),c=await inspect(cms,srgb);
  assert.equal(c.kind,'mntr');assert.equal(c.version,'2.1');assert.ok(!c.proof&&!c.source);
  assert.equal(a.version,'4.3');assert.ok(a.proof&&!a.source);assert.ok(b.source&&!b.proof);
  assert.equal(a.name,b.name);assert.notEqual(a.id,b.id);assert.equal(a.id,await hash(proof.slice()));
  await assert.rejects(inspect(null,proof),/CMS_UNAVAILABLE/);
  const broken=proof.slice();broken.fill(255,136,140);
  for(const sample of [broken,proof.slice(0,130),new Uint8Array(4194305)])await assert.rejects(inspect(cms,sample));
});

test('PNG assignment preserves original bytes and correctly validates compressed tags',async()=>{
  const src=await sourceInfo(cms,png);
  assert.equal(src.provenance,'sRGB fallback');
  const assigned=await assign(png,src,input);
  assert.equal((await sourceInfo(cms,assigned)).embedded.id,await hash(input));
  assert.equal(await hash(png),asset.sha256);
  assigned[50]^=1;await assert.rejects(sourceInfo(cms,assigned));
  const gray=png.slice();gray[25]=0;
  assert.equal((await sourceInfo(cms,gray)).blocker,'SPACE_UNSUPPORTED');
  const deep=png.slice();deep[24]=16;
  assert.equal((await sourceInfo(cms,deep)).blocker,'DEPTH_UNSUPPORTED');
});

test('JPEG reassembles ordered APP2 chunks and rejects missing or duplicate pieces',async()=>{
  const app=(i,part)=>Buffer.concat([Buffer.from([255,226,(part.length+16)>>8,(part.length+16)&255]),Buffer.from('ICC_PROFILE\0'),Buffer.from([i,2]),part]);
  const a=app(1,input.slice(0,200)),b=app(2,input.slice(200));
  const jpeg=(n,...parts)=>Buffer.concat([Buffer.from([255,216]),...parts,Buffer.from([255,192,0,8,8,0,1,0,1,n,255,217])]);
  assert.equal((await sourceInfo(cms,jpeg(3,b,a))).embedded.id,await hash(input));
  for(const sample of [jpeg(3,a),jpeg(3,a,a),jpeg(3,a,app(2,proof))])await assert.rejects(sourceInfo(cms,sample));
  assert.equal((await sourceInfo(cms,jpeg(4))).blocker,'SPACE_UNSUPPORTED');
});

test('Little CMS proof compared to native 2.20 reference samples, no alteration of original',()=>{
  const raw=new Uint8Array(kit.referenceSamples.rgb8.flat());
  const pixels=raw.slice();
  const mask=simulate(cms,proof,pixels,1,false,true);
  assert.deepEqual([...mask],[0,0,0,0,0,0,0,0,1,1,1,1,1,1,0]);
  const reference=[0,0,0,128,128,128,255,255,255,255,80,66,111,255,57,38,98,255,184,119,84];
  const sample=[0,4,7,8,9,10,14].flatMap(i=>[...pixels.slice(i*3,i*3+3)]);
  sample.forEach((v,i)=>assert.ok(Math.abs(v-reference[i])<=1));
  assert.notDeepEqual(pixels,raw);assert.deepEqual([...raw],kit.referenceSamples.rgb8.flat());
  simulate(cms,proof,raw.slice(),0,true);
  assert.throws(()=>simulate(cms,proof,raw.slice(),4,false));
});

test('Neutral ramp, linear monochrome, alpha onto white and recipe reset',()=>{
  const data=Uint8ClampedArray.of(128,128,128,255,255,0,0,255,0,0,0,128,0,0,0,0);
  const neutral=data.slice();adjust(neutral,art.neutral);
  assert.deepEqual([...neutral],[128,128,128,255,255,0,0,255,187,187,187,255,255,255,255,255]);
  adjust(data,{...art.neutral,mono:true});
  assert.deepEqual([...data.slice(4,7)],[127,127,127]);
});
test('Proof unavailable does not block unrelated output, assignment and owner failures do',()=>{
  const p=plan(15),s={a:{provenance:'sRGB fallback'}};
  const check=(assigned,owner)=>art.preflight(p,s,assigned,[],owner,'missing');
  assert.deepEqual(check({},'printer').blocks,[]);
  assert.deepEqual(check({},'printer').proof,['PROOF_MISSING']);
  assert.ok(check({a:'deleted'},'printer').blocks.includes('ICC_MISSING'));
  assert.ok(check({},'application').blocks.includes('DRIVER_UNVERIFIABLE'));
  const original=art.snapshot(p,{}, {},'',1,false),changed=art.snapshot(p,{a:art.neutral},{},'proof',0,true);
  assert.equal(original.physical,changed.physical);assert.ok(Object.isFrozen(changed));
  assert.equal(changed.outputICC,null);
});
test('A4 ICCBased, exact ICC bytes and physical geometry at 10/15/20 mm',async()=>{
  const colors=Uint8Array.of(255,0,0,0,255,0,0,0,255,128,128,128);
  const render=async()=>({compressed:deflateSync(colors),profile:srgb,width:2,height:2});
  for(const margin of [10,15,20]){
    const p=plan(margin);
    const f=p.placements[0];assert.deepEqual([f.frameXMm,f.frameYMm,f.frameWMm,f.frameHMm],[margin,margin,210-2*margin,297-2*margin]);
    const {bytes}=await photo.buildPhotoPrintPdf(p,render);
    if(process.env.SAPIRA_COLOR_QA&&margin===15)fs.writeFileSync(process.env.SAPIRA_COLOR_QA+'/patches.pdf',bytes);
    const doc=await PDFDocument.load(bytes);
    const page=doc.getPage(0);
    assert.ok(Math.abs(page.getWidth()*25.4/72-210)<.01);assert.deepEqual(page.getMediaBox(),page.getCropBox());
    const images=page.node.Resources().lookup(PDFName.of('XObject'));
    const img=images.lookup(images.keys()[0]),cs=img.dict.lookup(PDFName.of('ColorSpace'));
    assert.equal(cs.get(0).toString(),'/ICCBased');
    assert.deepEqual(decodePDFRawStream(cs.lookup(1)).decode().slice(),srgb);
    assert.deepEqual([...inflateSync(img.contents)],[...colors]);
  }
  const sheet=await photo.buildTonalSheet(plan(10),0,render,['Original','Edit','Edit +0.5']);
  assert.equal((await PDFDocument.load(sheet)).getPageCount(),1);
});
