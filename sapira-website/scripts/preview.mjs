// Offline demo: uses exactly the same HTML render functions as the Astro components.
import {mkdir,cp,writeFile,rm} from 'node:fs/promises';
import {document} from '../src/lib/render.mjs';
const root=new URL('../.demo/',import.meta.url);
await rm(root,{recursive:true,force:true});await mkdir(root,{recursive:true});await cp(new URL('../public/',import.meta.url),root,{recursive:true});
for(const lang of ['en','it','ro'])for(const page of ['home','downloads']){
 const paths=lang==='en'?['','en/']:[`${lang}/`];for(const p of paths){const dir=new URL(p+(page==='downloads'?'downloads/':''),root);await mkdir(dir,{recursive:true});await writeFile(new URL('index.html',dir),document(lang,page));}}
await writeFile(new URL('404.html',root),document('en','404'));
console.log('Offline demo generated: .demo/ (serve with python3 -m http.server 4321 --directory .demo)');
