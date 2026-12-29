'use strict';
const { name, productName, appId, version } = require('./electron/deskIdentity.json');
const player = require('./electron-builder.json');
const icon = 'public/sapira-desk-logo.png';
const winIcon = 'build/desk/desk-store.ico';
const book = player.fileAssociations.find(a => a.ext === 'spb');
if (!book) throw Error('Missing Sapira Books file association');

// Microsoft Store / MSIX requires a strictly numeric 3-part semver (converted to X.Y.Z.0) without prerelease tags.
const isMsStoreBuild = process.argv.includes('appx') || process.env.SAPIRA_DESK_MSSTORE === '1';
const effectiveVersion = isMsStoreBuild ? version.replace(/-.*$/, '') : version;
if (isMsStoreBuild && !/^\d+\.\d+\.\d+$/.test(effectiveVersion)) {
  throw Error(`Invalid Microsoft Store version derived from "${version}": "${effectiveVersion}"`);
}

module.exports = {
  appId, productName,
  extraMetadata: {
    name, productName, version: effectiveVersion, desktopName: name + '.desktop',
    description: 'Sapira Desk · Local-first documents, books, spreadsheets, presentations, design, print & OCR',
    keywords: ['documents', 'books', 'pdf', 'ocr', 'spreadsheets', 'presentations', 'design', 'print'],
  },
  copyright: 'Copyright © 2026 Sapira Desk Contributors',
  directories: { output: 'release/desk', buildResources: 'build/desk' },
  artifactName: 'Sapira-Desk-${version}-${os}-${arch}.${ext}',
  files: [
    'dist-electron/**/*', 'package.json',
    { from: 'dist-desk', to: 'dist', filter: [
      'desk.html', 'assets/**/*', 'desk/**/*', 'fonts/**/*', 'icons/**/*', 'ocr/**/*',
      'sapira-desk-logo.png', 'sapira-suite-logo.png',
    ] },
  ],
  electronLanguages: ['en-US', 'ro', 'it', 'fr', 'es', 'de', 'ar'],
  fileAssociations: [{ ...book, ext: ['spb', 'sapirabook'] }],
  mac: {
    category: 'public.app-category.productivity', icon,
    identity: '-', hardenedRuntime: true, notarize: false,
    entitlements: player.mac.entitlements, entitlementsInherit: player.mac.entitlementsInherit,
    extendInfo: player.mac.extendInfo,
    target: ['dmg', 'zip'],
  },
  dmg: { title: 'Sapira Desk', icon },
  win: {
    icon: winIcon,
    target: ['nsis'],
    extraResources: isMsStoreBuild ? [] : player.win.extraResources,
  },
  appx: {
    applicationId: 'SapiraDesk',
    identityName: 'ValentinBorsan.SapiraDesk',
    displayName: 'Sapira Desk',
    publisher: 'CN=36BE7216-3EC5-45AD-B1FE-AEDAFE09590A',
    publisherDisplayName: 'Valentin Borsan',
    backgroundColor: '#F4F2EC',
    languages: ['en-US', 'ro-RO', 'it-IT', 'fr-FR', 'es-ES', 'de-DE', 'ar-SA'],
    showNameOnTiles: true,
    capabilities: ['runFullTrust'],
  },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true },
  linux: { icon, target: ['AppImage', 'deb'], category: 'Office', executableName: name,
    executableArgs: [],
    desktop: { entry: { Name: productName, GenericName: 'Office Suite', Categories: 'Office;', StartupWMClass: name } },
  },
  // Builder appends file associations in place. Keep each target's list independent.
  appImage: { mimeTypes: ['application/vnd.sapira.book+json'] },
  deb: { mimeTypes: ['application/vnd.sapira.book+json'] },
  afterSign: './scripts/desk-mac-after-sign.cjs',
  publish: null,
};
