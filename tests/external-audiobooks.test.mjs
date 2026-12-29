import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const books = JSON.parse(readFileSync(new URL('../src/data/externalAudiobooks.json', import.meta.url), 'utf8'));

test('external audiobook catalog has usable direct title links without media files', () => {
  const counts = { liberliber: 0, cartiaudio: 0 };
  const urls = new Set();
  for (const book of books) {
    assert.ok(book.source === 'liberliber' || book.source === 'cartiaudio');
    assert.ok(book.title.trim() && book.author.trim());
    const url = new URL(book.url);
    const host = book.source === 'liberliber' ? 'liberliber.it' : 'cartiaudio.eu';
    assert.equal(url.protocol, 'https:');
    assert.ok([host, `www.${host}`].includes(url.hostname));
    assert.notEqual(url.pathname, '/');
    assert.doesNotMatch(url.pathname, /\.(?:mp3|m4a|ogg|flac|wav)$/i);
    assert.ok(!urls.has(url.href), `Duplicate title link: ${url.href}`);
    urls.add(url.href);
    counts[book.source]++;
  }
  assert.ok(counts.liberliber >= 100, 'Liber Liber catalog unexpectedly small');
  assert.ok(counts.cartiaudio >= 300, 'CartiAudio free catalog unexpectedly small');
});
