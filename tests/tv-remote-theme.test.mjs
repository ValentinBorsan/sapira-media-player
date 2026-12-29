import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildRemoteHtml } from '../dist-electron/tvRemoteServer.js';

test('TV Remote follows Classic/Pure and theme changes without replacing the QR session', async () => {
  const html = buildRemoteHtml('test-nonce');
  const script = html.match(/<script nonce="test-nonce">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'Remote page script is present');
  assert.match(html, /data-interface="classic"/);
  assert.match(html, /data-interface="pure"/);
  assert.match(html, /data-a="openPodcasts" id="l-podcasts"/);

  const elements = new Map();
  const getElementById = (id) => {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        textContent: '',
        style: {},
        classList: {
          add: (value) => classes.add(value),
          remove: (value) => classes.delete(value),
          contains: (value) => classes.has(value),
        },
      });
    }
    return elements.get(id);
  };
  const root = { dataset: { interface: 'classic', theme: 'sapphire' }, lang: 'ro' };
  let state = {
    title: 'Test song', subtitle: 'Test artist', currentTime: 30, duration: 120,
    isPlaying: true, muted: false, volume: 0.8, bigScreen: false,
    interfaceMode: 'classic', theme: 'ruby', language: 'ro',
  };
  const context = vm.createContext({
    document: { documentElement: root, getElementById, querySelectorAll: () => [] },
    fetch: async () => ({ ok: true, json: async () => state }),
    setInterval: () => 0,
  });
  vm.runInContext(script, context);
  await vm.runInContext('pull()', context);
  assert.equal(root.dataset.interface, 'classic');
  assert.equal(root.dataset.theme, 'ruby');
  assert.equal(getElementById('mode').textContent, 'CLASSIC');
  assert.equal(getElementById('t').textContent, 'Test song');

  state = { ...state, interfaceMode: 'pure', theme: 'emerald', language: 'it' };
  await vm.runInContext('pull()', context);
  assert.equal(root.dataset.interface, 'pure');
  assert.equal(root.dataset.theme, 'emerald');
  assert.equal(root.lang, 'it');
  assert.equal(getElementById('mode').textContent, 'PURE');
  assert.equal(getElementById('l-now').textContent, 'IN RIPRODUZIONE');
  assert.equal(getElementById('l-podcasts').textContent, 'Podcast');
});
