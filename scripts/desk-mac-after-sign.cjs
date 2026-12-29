'use strict';
const path = require('node:path');
const { verifyApp, expectedArch } = require('./sapira-mac-verify.cjs');
const desk = require('../electron/deskIdentity.json');

module.exports = function(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(context.appOutDir, desk.productName + '.app');
  const arch = expectedArch(context.arch);
  verifyApp(app, arch, desk.version, desk.appId);
  require('./desk-mac-native.cjs').verifyNative(app, arch);
};
