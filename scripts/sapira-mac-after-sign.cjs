'use strict';
const path=require('node:path');
const {verifyApp,expectedArch,APP}=require('./sapira-mac-verify.cjs');
module.exports=async function(context){
  if(context.electronPlatformName !== 'darwin') return;
  verifyApp(path.join(context.appOutDir,APP),expectedArch(context.arch),context.packager.appInfo.version);
};
