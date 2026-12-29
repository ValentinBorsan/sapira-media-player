// Check the unpacked inputs selected by electron-builder.desk.cjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import config from '../electron-builder.desk.cjs';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const lock = read('package-lock.json');
const desk = read('electron/deskIdentity.json');
const app = read('package.json');
for (const key of ['dependencies', 'devDependencies']) {
  assert.deepEqual(app[key], lock.packages[''][key], 'package-lock mismatch for ' + key);
}
assert.equal(config.appId, desk.appId);
assert.equal(config.extraMetadata.version, desk.version);
assert.notEqual(config.extraMetadata.name, app.name);
assert.equal(config.publish, null);
assert.deepEqual(read('dist-electron/deskIdentity.json'), desk);

const mapping = config.files.find(item => item.from === 'dist-desk');
const files = [];
for (const dir of ['dist-electron', mapping.from]) {
  for (const entry of readdirSync(dir, {recursive:true,withFileTypes:true})) {
    if (!entry.isFile()) continue;
    const file = (entry.parentPath + '/' + entry.name).replaceAll('\\','/');
    const relative = file.slice(dir.length + 1);
    if (dir === mapping.from && !mapping.filter.some(pattern => matchesGlob(relative,pattern))) continue;
    files.push(file);
  }
}
const required = ['desk.html','sapira-desk-logo.png','sapira-suite-logo.png',
  'fonts/pdf/NotoSerif-Regular.ttf','fonts/pdf/NotoSans-Regular.ttf',
  ...['eng','ita','ron'].map(code => 'ocr/tessdata/'+code+'.traineddata.gz')];
for (const match of readFileSync('dist-desk/desk.html','utf8').matchAll(/(?:src|href)="\.\/([^"]+)"/g)) {
  required.push(match[1]);
}
for (const file of [...required.map(f=>'dist-desk/'+f), app.main, 'dist-electron/preload.js']) {
  assert.ok(files.includes(file) && statSync(file).size > 0, 'Missing package input '+file);
}
assert.ok(!files.includes('dist-desk/index.html'));
const manifest = {
  identity: desk,
  node: process.version,
  lock: digest('package-lock.json'),
  files: Object.fromEntries(files.sort().map(f=>[f,digest(f)])),
};
mkdirSync(config.directories.output, {recursive:true});
const output = config.directories.output+'/build-manifest.json';
if (process.argv[2]) assert.deepEqual(manifest, read(process.argv[2]), 'Desk build differs from reference');
writeFileSync(output, JSON.stringify(manifest,null,2)+'\n');
console.log('Verified Desk build inputs', files.length, digest(output));
