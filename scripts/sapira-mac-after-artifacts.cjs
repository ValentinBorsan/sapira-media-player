'use strict';
const path=require('node:path');
const {verifyDmg,verifyZip,archFromName}=require('./sapira-mac-verify.cjs');
module.exports=async function(result){
  const files=[...new Set(result.artifactPaths)].filter(file=>/^Sapira[- ]Media[- ]Player.*\.(dmg|zip)$/i.test(path.basename(file)));
  // A directory-only build does not produce a distributable.
  const macTargets=[...(result.platformToTargets || new Map())].filter(([platform])=>platform.nodeName==='darwin').flatMap(([,targets])=>[...targets.keys()]);
  for(const type of ['dmg','zip']) {
    if(macTargets.includes(type) && !files.some(f=>f.toLowerCase().endsWith('.'+type)))
      throw new Error(`[Sapira Verify] Expected macOS ${type.toUpperCase()} artifact is missing or has an unexpected name.`);
  }
  if(!files.length) return [];
  const version=require('../package.json').version;
  for(const file of files){
    const absolute=path.resolve(file);
    const verify=/\.dmg$/i.test(file)?verifyDmg:verifyZip;
    verify(absolute,archFromName(file),version);
  }
  console.log(`[Sapira Verify] ${files.length} macOS distributable(s) validated. No upload performed by this hook.`);
  return [];
};
