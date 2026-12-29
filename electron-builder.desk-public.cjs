'use strict';
// Dedicated macOS release config. Never fall back to ad-hoc signing.
const base = require('./electron-builder.desk.cjs');
const team = process.env.APPLE_TEAM_ID;
if (!/^[A-Z0-9]{10}$/.test(team || '')) throw Error('Set APPLE_TEAM_ID for Developer ID signing');
if (!process.env.APPLE_KEYCHAIN_PROFILE?.trim()) throw Error('Set APPLE_KEYCHAIN_PROFILE for notarization');
if (process.env.APPLE_ID || process.env.APPLE_APP_SPECIFIC_PASSWORD || process.env.APPLE_API_KEY ||
    process.env.APPLE_API_KEY_ID || process.env.APPLE_API_ISSUER) {
  throw Error('Use only the selected Keychain profile for notarization');
}
const entitlements = 'build/desk-public.plist';
module.exports = {
  ...base, forceCodeSigning:true,
  directories: {...base.directories, output:'release/desk/public-mac'},
  mac: {...base.mac, identity:team, type:'distribution', notarize:true,
    entitlements, entitlementsInherit:entitlements, target:['zip']},
  afterSign:'./scripts/desk-mac-public.cjs',
};
