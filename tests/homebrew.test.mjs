import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,copyFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {generateKeyPairSync,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {makeEnvelope} from '../scripts/sapira-release-trust.mjs';
import {generate} from '../scripts/sapira-homebrew.mjs';
test('signed cask creation and failure paths',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sapira-brew-'));
 try {
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const key=join(dir,'pub.pem'),sig=join(dir,'signed.json'),out=join(dir,'Casks','sapira-media-player.rb');
  await writeFile(key,publicKey.export({format:'pem',type:'spki'}));
  const files=[];
  for(const arch of ['arm64','x64']) {
   const name=`Sapira-Media-Player-0.2.2-${arch}.dmg`, data=Buffer.from('test '+arch);
   await writeFile(join(dir,name),data);
   files.push({slot:`macos:${arch}:dmg`,platform:'macos',arch,format:'dmg',version:'0.2.2',name,size:data.length,sha256:createHash('sha256').update(data).digest('hex'),url:`https://download.sapiraplayer.com/dl/v0.2.2/${name}`});
  }
  const m={schemaVersion:2,channel:'stable',revision:4,updatedAt:new Date().toISOString(),files};
  const signed=makeEnvelope(Buffer.from(JSON.stringify(m)),privateKey.export({type:'pkcs8',format:'pem'}));
  await writeFile(sig,JSON.stringify(signed));
  await assert.rejects(generate(sig,key,dir,out,5),/revision/);
  await generate(sig,key,dir,out,4);
  const ruby=await readFile(out,'utf8');assert.match(ruby,/version "0.2.2"/);for(const f of files)assert.ok(ruby.includes(f.sha256));
  execFileSync('ruby',['-c',out]);
  await assert.rejects(generate(sig,key,dir,out,4),/EEXIST/);
  await rm(out);await writeFile(join(dir,files[0].name),'modified');
  await assert.rejects(generate(sig,key,dir,out,4),/mismatch/);
  await writeFile(sig,JSON.stringify({...signed,signature:Buffer.alloc(64).toString('base64')}));
  await assert.rejects(generate(sig,key,dir,out,4),/signature/);
 } finally {await rm(dir,{recursive:true,force:true});}
});
test('icon patch preserves all other configuration',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sapira-icons-'));
 try {
  const icons=join(dir,'build','platform-icons');await mkdir(icons,{recursive:true});
  for(const n of ['macos.icns','windows.ico','linux.png'])await copyFile(new URL('../build/platform-icons/'+n,import.meta.url),join(icons,n));
  const path=join(dir,'electron-builder.json');const config={appId:'org.sapira.mediaplayer',mac:{identity:'-',hardenedRuntime:true,icon:'old'},win:{icon:'old'},linux:{icon:'old'},appx:{identityName:'unchanged'},afterSign:'unchanged',afterAllArtifactBuild:'unchanged'};
  await writeFile(path,JSON.stringify(config));
  const script=new URL('../scripts/sapira-platform-icons.mjs',import.meta.url).pathname;
  execFileSync(process.execPath,[script],{cwd:dir});assert.deepEqual(JSON.parse(await readFile(path)),config);
  execFileSync(process.execPath,[script,'--apply'],{cwd:dir});
  config.mac.icon='build/platform-icons/macos.icns';config.win.icon='build/platform-icons/windows.ico';config.linux.icon='build/platform-icons/linux.png';assert.deepEqual(JSON.parse(await readFile(path)),config);
 }finally{await rm(dir,{recursive:true,force:true});}
});
