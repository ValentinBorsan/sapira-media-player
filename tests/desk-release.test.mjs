import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

function check(env) {
  return spawnSync(process.execPath,['-e',`
    const config = require('./electron-builder.desk-public.cjs');
    const {validateConfiguration} = require('app-builder-lib/out/util/config/config.js');
    validateConfiguration(config,{isEnabled:false}).then(()=>console.log(JSON.stringify(config)));
  `],{env:{PATH:process.env.PATH,HOME:process.env.HOME,...env},encoding:'utf8'});
}
const team = {APPLE_TEAM_ID:'TEST123456'};
const profile = {...team,APPLE_KEYCHAIN_PROFILE:'test-only'};

test('Desk public configuration requires a team and an unambiguous notarization profile',()=>{
  for (const [env, reason] of [[{},/APPLE_TEAM_ID/],[team,/APPLE_KEYCHAIN_PROFILE/],
    [{...profile,APPLE_ID:'test'},/only the selected Keychain/]]) {
    const result = check(env);
    assert.notEqual(result.status,0);
    assert.match(result.stderr,reason);
  }
});

test('Desk public configuration requires signing and notarization without automatic publication',()=>{
  const result = check(profile);
  assert.equal(result.status,0,result.stderr);
  const config = JSON.parse(result.stdout);
  assert.equal(config.forceCodeSigning,true);
  assert.equal(config.mac.identity,team.APPLE_TEAM_ID);
  assert.equal(config.mac.notarize,true);
  assert.equal(config.mac.hardenedRuntime,true);
  assert.equal(config.afterSign,'./scripts/desk-mac-public.cjs');
  assert.equal(config.publish,null);
  for (const file of [config.mac.entitlements,config.mac.entitlementsInherit]) {
    assert.doesNotMatch(readFileSync(file,'utf8'),/disable-library-validation/);
  }
});
