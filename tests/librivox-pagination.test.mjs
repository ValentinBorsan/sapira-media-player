import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: ['src/plugins/librivoxPlugin.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  logLevel: 'silent',
});
const { searchLibriVoxBooksPage } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

test('LibriVox pages advance by offset and preserve the raw result count', async () => {
  const originalFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (input) => {
    urls.push(new URL(input));
    return new Response(JSON.stringify({
      books: [
        { id: 1, title: 'Carte', language: 'Romanian', url_rss: 'https://librivox.org/rss/1' },
        { id: 2, title: 'Invalid', language: 'English' },
      ],
    }), { status: 200 });
  };
  try {
    const result = await searchLibriVoxBooksPage({ limit: 2, offset: 4, title: 'Carte' });
    assert.equal(urls[0].searchParams.get('offset'), '4');
    assert.equal(urls[0].searchParams.get('limit'), '2');
    assert.equal(urls[0].searchParams.get('sort_order'), 'desc');
    assert.equal(urls[0].searchParams.get('title'), '^Carte');
    assert.equal(result.rawCount, 2);
    assert.deepEqual(result.books.map((book) => book.id), ['1']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('LibriVox end of catalog returns an empty page', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('', { status: 404 });
  try {
    assert.deepEqual(await searchLibriVoxBooksPage({ offset: 100, limit: 50 }), {
      books: [],
      rawCount: 0,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
