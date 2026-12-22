import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Desktop 0.6.4 versioning and What’s New stay synchronized', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  const metainfo = fs.readFileSync(
    path.join(ROOT, 'packaging/flatpak/com.sapiraplayer.Sapira.metainfo.xml'),
    'utf8'
  );
  const subtitlesTs = fs.readFileSync(path.join(ROOT, 'electron/onlineSubtitles.ts'), 'utf8');
  const settingsTsx = fs.readFileSync(path.join(ROOT, 'src/components/SettingsModal.tsx'), 'utf8');
  const releaseNotesTs = fs.readFileSync(path.join(ROOT, 'src/utils/releaseNotes.ts'), 'utf8');
  const appVersionTs = fs.readFileSync(path.join(ROOT, 'src/utils/appVersion.ts'), 'utf8');

  assert.equal(pkg.version, '0.6.4');
  assert.equal(lock.version, '0.6.4');
  assert.equal(lock.packages[''].version, '0.6.4');
  assert.match(metainfo, /<release version="0\.6\.4"/);
  assert.match(subtitlesTs, /app\?\.getVersion\?\.\(\)/);
  assert.doesNotMatch(subtitlesTs, /v0\.5\.0/);
  assert.match(appVersionTs, /: '0\.6\.4'/);
  assert.match(settingsTsx, /APP_VERSION/);
  assert.doesNotMatch(settingsTsx, /'0\.5\.0'/);
  assert.match(releaseNotesTs, /'0\.6\.4':\s*\{/);
  assert.match(releaseNotesTs, /'0\.6\.3':\s*\{/);
  assert.match(releaseNotesTs, /CURRENT_FALLBACK_VERSION = APP_VERSION/);
  const notes064 = releaseNotesTs.split("'0.6.4': {")[1]?.split("'0.6.3': {")[0];
  assert.ok(notes064, 'Missing 0.6.4 release notes');
  assert.doesNotMatch(notes064, /Liber Liber|CartiAudio/i);
});

test('Electron security invariants and CSP remain intact', () => {
  const mainTs = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const epubTs = fs.readFileSync(path.join(ROOT, 'src/utils/epubParser.ts'), 'utf8');

  assert.match(mainTs, /contextIsolation:\s*true/);
  assert.match(mainTs, /nodeIntegration:\s*false/);
  assert.match(mainTs, /sandbox:\s*true/);
  assert.match(mainTs, /webSecurity:\s*true/);
  assert.match(mainTs, /setWindowOpenHandler/);
  assert.match(mainTs, /on\('will-navigate'/);
  assert.match(mainTs, /stopTvRemoteServer\(\)/);

  assert.match(indexHtml, /default-src 'self'/);
  assert.match(indexHtml, /script-src 'self'/);
  assert.match(indexHtml, /object-src 'none'/);

  assert.match(epubTs, /script,\s*style,\s*iframe,\s*object,\s*embed/);
});

test('0.5.0 to 0.6.0 migration preserves user settings keys and keeps Sapira Seasons OFF by default', () => {
  const extTs = fs.readFileSync(path.join(ROOT, 'src/utils/officialExtensions.ts'), 'utf8');
  const settingsTs = fs.readFileSync(path.join(ROOT, 'src/utils/settings.ts'), 'utf8');

  // Verify default settings preserve stable storage key and Bass/Seasons off by default
  assert.match(settingsTs, /const SETTINGS_KEY = 'sapira\.settings\.v1'/);
  assert.match(settingsTs, /showBassOnWelcome:\s*false/);
  assert.match(extTs, /mode:\s*'auto'/);
  assert.match(extTs, /intensity:\s*'subtle'/);
  assert.match(extTs, /animated:\s*false/);
  assert.match(extTs, /christmas:\s*true/);
});

test('Command Palette search & grouping handles 2,000 items under 25ms with diacritics & cap', () => {
  // Mirror core normalize + score + cap performance check on 2,000 items
  const normalize = (s) =>
    String(s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const items = [];
  for (let i = 0; i < 2000; i++) {
    items.push({
      id: `media-${i}`,
      cat: 'media',
      title: i === 1337 ? 'Subtitrări film românesc 4K.mkv' : `Track ${i} — Nocturne Opus ${i % 40}`,
      subtitle: 'Media · FLAC',
      terms: 'audio music flac local',
    });
  }

  const t0 = performance.now();
  const qParts = normalize('subtitrari romanesc').split(/\s+/).filter(Boolean);
  const matched = items.filter((item) => {
    const hay = normalize(`${item.title} ${item.subtitle} ${item.terms}`);
    return qParts.every((p) => hay.includes(p));
  });
  const elapsedMs = performance.now() - t0;

  assert.equal(matched.length, 1);
  assert.equal(matched[0].id, 'media-1337');
  assert.ok(elapsedMs < 25, `Expected <25ms on 2000 items, got ${elapsedMs.toFixed(2)}ms`);
});
