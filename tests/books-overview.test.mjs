import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import vm from 'node:vm';

const storage = new Map();
const bundle = buildSync({ entryPoints:['src/desk/books/overviewModel.ts'], format:'cjs', bundle:true, write:false });
const mod = {exports:{}};
vm.runInNewContext(bundle.outputFiles[0].text, {module:mod,localStorage:{
  getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)
}});
const {overviewMetrics,resumeBook,rememberColoring,publicationHistory} = mod.exports;
const project = {id:'p',revision:4,projectKind:'coloring',coloringStudio:{
  chapters:[{id:'one'}],materials:[{id:'a'},{id:'b'}],pages:[
    {kind:'illustration',materialId:'a',id:'1',order:0},{kind:'blank',blankRole:'generated-protection',id:'2',order:1},
    {kind:'illustration',materialId:'a',id:'3',order:2},{kind:'blank',id:'4',order:3},{kind:'title',id:'5',order:4}
  ]}};
test('6.1 counts placements separately from materials and physical blanks',()=>{
  const m=overviewMetrics(project);
  assert.deepEqual([m.chapters,m.imported,m.used,m.unused,m.placements,m.genProtection,m.manualBlanks,m.specials,m.total],[1,2,1,1,2,1,1,1,5]);
});
test('6.1 validates resume refs after deletion, reorder, project or type change',()=>{
  rememberColoring('p','coloring-pages','3');
  assert.equal(resumeBook(project).id,'3');
  const moved=structuredClone(project);
  moved.coloringStudio.pages.reverse();
  assert.equal(resumeBook(moved).id,'3');
  moved.coloringStudio.pages=[];
  assert.equal(resumeBook(moved).view,'coloring');
  rememberColoring('p','coloring-workshop','missing');
  assert.equal(resumeBook(project).view,'coloring');
  rememberColoring('p','coloring-workshop','a');
  assert.equal(resumeBook(project).id,'a');
  assert.equal(resumeBook({...project,id:'other'}).id,undefined);
  assert.equal(resumeBook({id:'p',chapters:[{id:'first'}],lastChapterId:'gone'}).id,'first');
  assert.equal(resumeBook({chapters:[]}).id,undefined);
});
test('6.1 per-target history is stale when dirty or another revision, missing checks are not success',()=>{
  const key='sapira.coloring.exports.v1.p';
  const job={projectId:'p',target:'proof',revision:4,fingerprint:'fixture',status:'completed',receiptId:'fixture',postflight:{ok:true},diagnostics:{notRun:[{}]}};
  storage.set(key,JSON.stringify([job]));
  const state=(p,saved=true)=>publicationHistory(p,saved).find(row=>row.target==='proof').state;
  assert.equal(state(project),'unchecked');
  assert.equal(state({...project,revision:5}),'stale');
  assert.equal(state(project,false),'stale');
  assert.equal(publicationHistory(project,true)[0].state,'absent');
  storage.set(key,JSON.stringify([{...job,status:'cancelled'}]));
  assert.equal(state(project),'absent');
  storage.set(key,'invalid');
  assert.equal(publicationHistory(project,true),null);
});
