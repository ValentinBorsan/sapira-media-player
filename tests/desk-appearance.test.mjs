import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const bootstrap=readFileSync('public/desk/appearance.js','utf8');
const shared='sapira.settings.v1', desk='sapira.desk.interface.v1';
function fixture(raw,mode) {
  const values=new Map([[shared,raw],[desk,mode]]);
  const writes=[];
  const storage={
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>{writes.push(key);values.set(key,value)}
  };
  function boot(){
    const window={},dataset={};
    runInNewContext(bootstrap,{localStorage:storage,window,document:{documentElement:{dataset}}});
    return {dataset,api:window.sapiraDeskAppearance};
  }
  return {values,writes,storage,boot};
}
for(const mode of ['classic','pure']) test('Desk preserves '+mode+' across legacy palettes',()=>{
  for(const theme of ['sapphire','emerald','amber','ruby','violet','cybernova']){
    const raw=JSON.stringify({theme,interfaceMode:mode,language:'it',unknown:[1,2]});
    const {boot,values,writes}=fixture(raw);
    assert.deepEqual(boot().dataset,{interface:mode,theme:'jade'});
    const {api}=boot();
    assert.deepEqual(writes,[desk]);
    assert.equal(api.save('auto'),false);
    const next=mode==='pure'?'classic':'pure';
    assert.ok(api.save(next));
    assert.deepEqual(boot().dataset,{interface:next,theme:'jade'});
    assert.deepEqual(writes,[desk,desk]);
    assert.equal(values.get(shared),raw);
  }
});
test('Desk defaults to Pure without repairing unrelated storage',()=>{
  for(const raw of [null,'{','{}','{"interfaceMode":"dark"}','{"interfaceMode":3}']){
    const {boot,values}=fixture(raw);
    assert.equal(boot().dataset.interface,'pure');
    assert.equal(values.get(shared),raw);
  }
  assert.equal(fixture('{"interfaceMode":"classic"}','auto').boot().dataset.interface,'pure');
});
test('failed reads never overwrite the existing choice, failed writes can retry',()=>{
  const {storage,writes,boot,values}=fixture('{"interfaceMode":"classic"}');
  const {getItem,setItem}=storage;
  storage.getItem=()=>{throw Error('denied')};
  const {api}=boot();
  assert.equal(api.initial.saved,false);
  assert.deepEqual(writes,[]);
  storage.getItem=getItem;
  storage.setItem=()=>{throw Error('quota')};
  assert.equal(api.initialize().saved,false);
  storage.setItem=setItem;
  assert.equal(api.initialize().mode,'classic');
  assert.equal(values.get(desk),'classic');
});
