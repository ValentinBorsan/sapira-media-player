'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const APP = 'Sapira Media Player.app';
const ID = 'org.sapira.mediaplayer';
const TOOLS = {codesign:'/usr/bin/codesign', plist:'/usr/libexec/PlistBuddy', lipo:'/usr/bin/lipo', hdiutil:'/usr/bin/hdiutil', ditto:'/usr/bin/ditto', spctl:'/usr/sbin/spctl'};
function run(tool, args) {
  try { return execFileSync(TOOLS[tool], args, {encoding:'utf8', stdio:['ignore','pipe','pipe'], maxBuffer:16*1024*1024, timeout:300000}); }
  catch (e) { throw new Error(`${tool} failed: ${e.stderr || e.stdout || e.message}`.trim(), {cause:e}); }
}
function signature(app) {
  // codesign displays metadata on stderr even on success.
  const {spawnSync} = require('node:child_process');
  const r = spawnSync(TOOLS.codesign,['-dv','--verbose=4',app],{encoding:'utf8',timeout:30000});
  if (r.error || r.status !== 0) throw new Error(`codesign display failed: ${r.error || r.stderr}`);
  return `${r.stdout || ''}\n${r.stderr || ''}`;
}
function insist(ok, message) { if (!ok) throw new Error(`[Sapira Verify] ${message}`); }
function expectedArch(arch) {
  // builder-util Arch: ia32=0, x64=1, armv7l=2, arm64=3, universal=4.
  if (arch === 1 || arch === 'x64') return 'x86_64';
  if (arch === 3 || arch === 'arm64') return 'arm64';
  if (arch === 4 || arch === 'universal') return 'universal';
  throw new Error(`Unsupported macOS architecture: ${arch}`);
}
function verifyApp(app, arch, version) {
  insist(process.platform === 'darwin', 'Run macOS verification on macOS.');
  insist(fs.statSync(app).isDirectory(), `Missing app: ${app}`);
  const plist = path.join(app,'Contents','Info.plist');
  const read = key => run('plist',['-c',`Print ${key}`,plist]).trim();
  insist(read('CFBundleIdentifier') === ID, 'Wrong CFBundleIdentifier');
  if(version) insist(read('CFBundleShortVersionString') === version, `Wrong application version (expected ${version})`);
  const exe = read('CFBundleExecutable');
  insist(exe && path.basename(exe) === exe, 'Invalid executable name');
  const binary = path.join(app,'Contents','MacOS',exe);
  const slices = run('lipo',['-archs',binary]).trim().split(/\s+/);
  insist(arch === 'universal' ? slices.includes('arm64') && slices.includes('x86_64') : slices.length===1 && slices[0]===arch, `Unexpected architecture: ${slices.join(' ')} (expected ${arch})`);
  run('codesign',['--verify','--deep','--strict','--verbose=4',app]);
  const sig = signature(app);
  insist(/^Identifier=org\.sapira\.mediaplayer\s*$/m.test(sig), 'Incorrect signature identifier');
  insist(/^Signature=adhoc\s*$/m.test(sig), 'Expected ad-hoc signature');
  insist(/flags=0x[0-9a-f]+\([^\n)]*\bruntime\b/i.test(sig), 'Hardened Runtime missing');
  insist(/^Info\.plist entries=\d+/m.test(sig), 'Info.plist not sealed');
  insist(/^Sealed Resources version=\d+.*\bfiles=[1-9]\d*/m.test(sig), 'No sealed resources');
  insist(fs.existsSync(path.join(app,'Contents','_CodeSignature','CodeResources')), 'CodeResources missing');
  console.log(`[Sapira Verify] PASS ${arch} — ${app}`);
}
function archFromName(file) {
  const name=path.basename(file);
  if(/(?:^|[-_])arm64(?:[-_.]|$)/i.test(name)) return 'arm64';
  if(/(?:^|[-_])(?:x64|x86_64)(?:[-_.]|$)/i.test(name)) return 'x86_64';
  if(/(?:^|[-_])universal(?:[-_.]|$)/i.test(name)) return 'universal';
  // The existing config produces only an ARM64 ZIP; no inference for DMG.
  if(/\.zip$/i.test(name)) return 'arm64';
  throw new Error(`No architecture in DMG filename: ${name}`);
}
function verifyDmg(file, arch, version) {
  run('hdiutil',['verify',file]);
  const mount=fs.mkdtempSync(path.join(os.tmpdir(),'sapira-dmg-'));
  let attached=false;
  try {
    run('hdiutil',['attach','-readonly','-nobrowse','-noautoopen','-mountpoint',mount,file]);
    attached=true;
    insist(fs.readlinkSync(path.join(mount,'Applications')) === '/Applications','Missing or incorrect Applications shortcut');
    verifyApp(path.join(mount,APP),arch,version);
  } finally {
    // Never delete files inside a still-mounted image, even on failure.
    if(attached) run('hdiutil',['detach',mount]);
    fs.rmdirSync(mount);
  }
  console.log(`[Sapira Verify] PASS DMG — ${path.basename(file)}`);
}
function verifyZip(file, arch, version) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sapira-zip-'));
  try {
    run('ditto',['-x','-k',file,dir]);
    verifyApp(path.join(dir,APP),arch,version);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
  console.log(`[Sapira Verify] PASS ZIP — ${path.basename(file)}`);
}
module.exports={verifyApp,verifyDmg,verifyZip,archFromName,expectedArch,APP};
