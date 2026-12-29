import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createTransfer } from '../dist-electron/connectServer.js';

test('Connect shares only selected files and saves approved uploads without replacing files', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'sapira-transfer-'));
  const file = join(folder, 'test & song.mp3');
  await writeFile(file, 'music');
  const { server, route } = createTransfer('127.0.0.1', [file], async name =>
    name === 'refused.mp3' ? undefined : folder);
  t.after(async () => {
    server.close();
    server.closeAllConnections();
    await rm(folder, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const url = origin + route;
  assert.equal((await fetch(origin + '/wrong')).status, 404);
  assert.match(await (await fetch(url)).text(), /test &amp; song.mp3/);
  assert.equal(await (await fetch(url + '0')).text(), 'music');
  assert.equal((await fetch(url + '1')).ok, false);
  const send = (name, source = origin) => fetch(url + 'upload', {
    method: 'POST', headers: { origin: source, 'X-Sapira-File': encodeURIComponent(name) }, body: 'photo',
  });
  assert.equal((await send('photo.jpg', 'https://other.invalid')).status, 403);
  assert.equal((await send('refused.mp3')).status, 403);
  assert.equal((await send('../test.jpg')).status, 400);
  assert.equal((await send('photo.jpg')).status, 200);
  assert.equal(await readFile(join(folder, 'photo.jpg'), 'utf8'), 'photo');
  assert.equal((await send('test & song.mp3')).ok, false);
  assert.equal(await readFile(file, 'utf8'), 'music');
});
