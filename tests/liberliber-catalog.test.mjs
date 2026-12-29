import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url);
const script = new URL('../scripts/liberliber_catalog.py', import.meta.url);
const index = new URL('./fixtures/liberliber/index-page-2013100.json', import.meta.url);
const dante = new URL('./fixtures/liberliber/detail-page-2354135.json', import.meta.url);
const phase12 = new URL('./fixtures/liberliber/phase-1-2/', import.meta.url);
const rawHttpValidation = new URL('./fixtures/liberliber/phase-1-2/http-validation.json', import.meta.url);
const validation = new URL('../docs/audit/fixtures/liberliber-pilot-audio-validation.json', import.meta.url);

test('real REST pilot fixture groups equivalent MP3 and FLAC files into 101 ordered chapters', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sapira-liberliber-test-'));
  const output = join(dir, 'catalog.json');
  try {
    const result = spawnSync('python3', [
      script.pathname,
      '--index', index.pathname,
      '--page', dante.pathname,
      '--audio-validation', validation.pathname,
      '--output', output,
    ], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const catalog = JSON.parse(readFileSync(output, 'utf8'));
    assert.equal(catalog.summary.candidatePages, 106);
    assert.equal(catalog.summary.pendingPages, 105);
    assert.equal(catalog.summary.validatedBooks, 1);
    assert.equal(catalog.summary.uniqueChapters, 101);
    assert.equal(catalog.summary.mp3Variants, 101);
    assert.equal(catalog.summary.flacVariants, 101);
    const book = catalog.books[0];
    assert.equal(book.id, 'liberliber:2354135');
    assert.equal(book.title, 'La Divina Commedia');
    assert.equal(book.author, 'Dante Alighieri');
    assert.equal(book.narrator, 'Jenna, Veniero');
    assert.equal(book.license.url, 'https://creativecommons.org/licenses/by-nc-sa/4.0/');
    assert.equal(book.chapters[1].id, 'liberliber:2354135:002');
    assert.equal(book.chapters[1].title, 'Inferno canto I');
    assert.deepEqual(book.chapters[1].variants.map((variant) => variant.format), ['mp3', 'flac']);
    assert.equal(book.chapters[1].variants[0].filename.replace(/\.mp3$/, ''), book.chapters[1].variants[1].filename.replace(/\.flac$/, ''));
    assert.equal(book.chapters[1].variants[0].mimeType, 'audio/mpeg');
    assert.equal(book.chapters[1].variants[1].mimeType, 'audio/flac');
    assert.equal(catalog.audioTransportEvidence.sampleCount, 10);
    assert.equal(catalog.audioTransportEvidence.books['liberliber:2354135'].formats.flac.samples[0].chapterId, 'liberliber:2354135:001');
    assert.equal(catalog.audioTransportEvidence.additionalPriorEvidence.chapterId, 'liberliber:2354135:002');
    assert.equal(catalog.summary.availableBooks, 1);
    assert.equal(Object.hasOwn(book.chapters[1].variants[0], 'transportValidation'), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pilot records no fabricated duration, bitrate, sample rate, or language', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sapira-liberliber-test-'));
  const output = join(dir, 'catalog.json');
  try {
    const result = spawnSync('python3', [script.pathname, '--index', index.pathname, '--page', dante.pathname, '--output', output], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const book = JSON.parse(readFileSync(output, 'utf8')).books[0];
    assert.equal(book.language, null);
    for (const chapter of book.chapters) {
      assert.equal(Object.hasOwn(chapter, 'durationSec'), false);
      for (const variant of chapter.variants) {
        assert.equal(Object.hasOwn(variant, 'bitrate'), false);
        assert.equal(Object.hasOwn(variant, 'sampleRate'), false);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('mismatching audio filenames are not merged into one chapter', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sapira-liberliber-test-'));
  const detailPath = join(dir, 'detail.json');
  const output = join(dir, 'catalog.json');
  try {
    const detail = JSON.parse(readFileSync(dante, 'utf8'));
    detail.content.rendered = detail.content.rendered.replace(
      '101_alighieri_commedia_par_33.flac',
      '101_alighieri_commedia_par_33-alt.flac'
    );
    writeFileSync(detailPath, JSON.stringify(detail));
    const result = spawnSync('python3', [script.pathname, '--index', index.pathname, '--page', detailPath, '--output', output], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const catalog = JSON.parse(readFileSync(output, 'utf8'));
    const book = catalog.books[0];
    assert.equal(book.chapters.length, 102);
    assert.equal(new Set(book.chapters.map((chapter) => chapter.id)).size, 102);
    assert.equal(book.chapters.filter((chapter) => chapter.variants.length === 2).length, 100);
    assert.equal(book.chapters.filter((chapter) => chapter.variants.length === 1).length, 2);
    assert.equal(book.chapters.filter((chapter) => chapter.id.startsWith('liberliber:2354135:101')).length, 2);
    assert.ok(catalog.issues[0].issues.includes('mp3_without_flac:101_alighieri_commedia_par_33'));
    assert.ok(catalog.issues[0].issues.includes('flac_without_mp3:101_alighieri_commedia_par_33-alt'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('audio URLs outside the allowlisted Liber Liber host are rejected', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sapira-liberliber-test-'));
  const detailPath = join(dir, 'detail.json');
  const output = join(dir, 'catalog.json');
  try {
    const detail = JSON.parse(readFileSync(dante, 'utf8'));
    detail.content.rendered = detail.content.rendered.replaceAll(
      'https://www.liberliber.eu/mediateca',
      'https://www.liberliber.eu.attacker.example/mediateca'
    );
    writeFileSync(detailPath, JSON.stringify(detail));
    const result = spawnSync('python3', [script.pathname, '--index', index.pathname, '--page', detailPath, '--output', output], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const catalog = JSON.parse(readFileSync(output, 'utf8'));
    assert.equal(catalog.summary.mp3Variants, 0);
    assert.equal(catalog.summary.flacVariants, 0);
    assert.equal(catalog.books[0].chapters.length, 0);
    assert.ok(catalog.issues[0].issues.some((issue) => issue.startsWith('invalid_mp3_url:')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Phase 1.2 five-work pilot preserves all stable records and exact MP3/FLAC pairs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sapira-liberliber-phase12-'));
  const output = join(dir, 'catalog.json');
  try {
    const result = spawnSync('python3', [
      script.pathname,
      '--index', index.pathname,
      '--page', new URL('detail-page-2353757.json', phase12).pathname,
      '--page', new URL('detail-page-2353794.json', phase12).pathname,
      '--page', new URL('detail-page-2353806.json', phase12).pathname,
      '--page', new URL('detail-page-2353835.json', phase12).pathname,
      '--page', dante.pathname,
      '--audio-validation', validation.pathname,
      '--output', output,
    ], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const catalog = JSON.parse(readFileSync(output, 'utf8'));
    assert.equal(catalog.summary.validatedBooks, 5);
    assert.equal(catalog.summary.uniqueChapters, 362);
    assert.equal(catalog.summary.mp3Variants, 362);
    assert.equal(catalog.summary.flacVariants, 362);
    assert.equal(catalog.summary.pendingPages, 101);
    assert.deepEqual(catalog.issues, []);

    const expected = new Map([
      [2353757, ['Alice nel paese delle meraviglie', 'Lewis Carroll (alias Charles Lutwidge Dodgson)', 13]],
      [2353794, ["L'albero del riccio", 'Antonio Gramsci', 4]],
      [2353806, ['Anna Karenina', 'Lev Nikolaevič Tolstoj', 240]],
      [2353835, ['Apologia di Socrate', 'Plato (Platone)', 4]],
      [2354135, ['La Divina Commedia', 'Dante Alighieri', 101]],
    ]);
    assert.equal(catalog.books.length, expected.size);
    for (const format of ['mp3', 'flac']) {
      const filenames = catalog.books.flatMap((book) => book.chapters.flatMap((chapter) => chapter.variants
        .filter((variant) => variant.format === format).map((variant) => variant.filename)));
      assert.equal(filenames.length, 362);
      assert.equal(new Set(filenames).size, 362);
    }
    for (const [pageId, [title, author, chapterCount]] of expected) {
      const book = catalog.books.find((row) => row.sourcePageId === pageId);
      assert.ok(book, `missing canonical page ID ${pageId}`);
      assert.equal(book.id, `liberliber:${pageId}`);
      assert.equal(book.title, title);
      assert.equal(book.author, author);
      assert.equal(book.catalogStatus, 'validated');
      assert.equal(book.chapters.length, chapterCount);
      assert.equal(book.license.url, 'https://creativecommons.org/licenses/by-nc-sa/4.0/');
      assert.equal(new Set(book.chapters.map((chapter) => chapter.id)).size, chapterCount);
      assert.equal(book.chapters[0].order, 1);
      assert.match(book.chapters[0].variants[0].filename, /coper/i);
      for (let index = 0; index < book.chapters.length; index += 1) {
        const chapter = book.chapters[index];
        assert.equal(chapter.order, index + 1);
        assert.equal(chapter.variants.length, 2);
        assert.deepEqual(chapter.variants.map((variant) => variant.format), ['mp3', 'flac']);
        assert.equal(chapter.variants[0].filename.replace(/\.mp3$/i, ''), chapter.variants[1].filename.replace(/\.flac$/i, ''));
        assert.ok(chapter.variants.every((variant) => ['liberliber.eu', 'www.liberliber.eu'].includes(new URL(variant.url).hostname)));
      }
    }
    assert.equal(catalog.audioTransportEvidence.sampleCount, 10);
    assert.equal(catalog.audioTransportEvidence.passCount, 10);
    assert.equal(catalog.audioTransportEvidence.failCount, 0);
    assert.equal(catalog.audioTransportEvidence.sampleCount, 10);
    assert.equal(catalog.books.reduce((count, book) => count + book.chapters.length, 0), 362);
    assert.notEqual(catalog.audioTransportEvidence.sampleCount, 724);
    assert.equal(catalog.audioTransportEvidence.books['liberliber:2353806'].formats.flac.samples[0].chapterId, 'liberliber:2353806:001');
    assert.equal(catalog.audioTransportEvidence.books['liberliber:2354135'].formats.flac.samples.length, 2);
    assert.equal(catalog.audioTransportEvidence.additionalPriorEvidence.chapterId, 'liberliber:2354135:002');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('WordPress detail lookup uses the official REST slug endpoint', () => {
  const result = spawnSync('python3', ['-c', [
    'import runpy, json',
    `m=runpy.run_path(${JSON.stringify(script.pathname)})`,
    `print(m['wp_detail_url']('https://liberliber.it/autori/autori-c/alice-audiolibro/'))`,
  ].join('; ')], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'https://liberliber.it/wp-json/wp/v2/pages?slug=alice-audiolibro&_fields=id,modified,modified_gmt,link,title,content,excerpt');
});

test('REST HTTP 403 is not retried or bypassed', () => {
  const result = spawnSync('python3', ['-c', [
    'from pathlib import Path',
    'from urllib.error import HTTPError',
    'm={}',
    `exec(compile(Path(${JSON.stringify(script.pathname)}).read_text(), 'liberliber_catalog.py', 'exec'),m)`,
    'class Blocked:',
    ' calls=0',
    ' def open(self, request, timeout=20):',
    '  self.calls+=1',
    "  raise HTTPError(request.full_url,403,'Forbidden',{},None)",
    'blocked=Blocked()',
    "m['OFFICIAL_OPENER']=blocked",
    'try:',
    " m['fetch_json']('https://liberliber.it/wp-json/wp/v2/pages?slug=blocked',0)",
    ' raise AssertionError("403 was bypassed")',
    'except RuntimeError as exc:',
    ' assert "403" in str(exc)',
    'assert blocked.calls == 1, blocked.calls',
  ].join('\n')], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('raw Mac HTTP capture contains ten valid sample HEAD and Range results, not 724 checks', () => {
  const rows = JSON.parse(readFileSync(rawHttpValidation, 'utf8'));
  assert.equal(rows.length, 10);
  assert.equal(rows.filter((row) => row.status === 'PASS').length, 10);
  assert.equal(rows.filter((row) => row.headError || row.rangeError || row.status !== 'PASS').length, 0);
  const keys = new Set();
  const hosts = new Set();
  for (const row of rows) {
    const format = row.format.slice(1);
    assert.ok(['mp3', 'flac'].includes(format));
    const audio = new URL(row.url);
    hosts.add(audio.hostname);
    assert.ok(['liberliber.eu', 'www.liberliber.eu'].includes(audio.hostname));
    const headStatus = row.head.match(/HTTP\/\S+\s+(\d+)/)?.[1];
    const rangeStatus = row.range.match(/HTTP\/\S+\s+(\d+)/)?.[1];
    assert.equal(headStatus, '200');
    assert.equal(rangeStatus, '206');
    const getHeader = (text, name) => text.match(new RegExp(`^${name}:\\s*([^\\r\\n]+)`, 'im'))?.[1]?.trim();
    const headMime = getHeader(row.head, 'content-type');
    assert.equal(headMime, format === 'mp3' ? 'audio/mpeg' : 'audio/x-flac');
    assert.equal(getHeader(row.range, 'content-type'), headMime);
    assert.equal(getHeader(row.head, 'accept-ranges'), 'bytes');
    const size = Number(getHeader(row.head, 'content-length'));
    assert.equal(Number(getHeader(row.range, 'content-length')), 1024);
    assert.equal(getHeader(row.range, 'content-range'), `bytes 0-1023/${size}`);
    const bookId = row.book.replace(/^audio-/, 'liberliber:');
    const chapterId = `${bookId}:${audio.pathname.split('/').pop().slice(0, 3)}`;
    const key = `${chapterId}:${format}`;
    assert.ok(!keys.has(key), `duplicate HTTP probe ${key}`);
    keys.add(key);
  }
  assert.equal(keys.size, 10);
  assert.deepEqual([...hosts].sort(), ['liberliber.eu', 'www.liberliber.eu']);
});
