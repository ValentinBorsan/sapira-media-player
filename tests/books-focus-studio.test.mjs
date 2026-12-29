import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/desk/books/writingSessions.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const sandbox = { exports: {}, Intl, Date, Number, Math, Set, Array, String, Error };
vm.runInNewContext(compiled, sandbox);
const api = sandbox.exports;
const storeSource = fs.readFileSync(new URL('../src/desk/books/booksStore.ts', import.meta.url), 'utf8');
const storeCompiled = ts.transpileModule(storeSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const storeSandbox = { exports: {}, require: () => api, crypto: globalThis.crypto, TextEncoder, Blob, document: { createElement: () => { let html = ''; return { content: { querySelectorAll: () => [] }, style: { cssText: '', length: 0, item: () => '', getPropertyValue: () => '' }, set innerHTML(value) { html = value; }, get innerHTML() { return html; } }; } } };
vm.runInNewContext(storeCompiled, storeSandbox);

test('writing session deltas retain signed word changes and local-day metadata', () => {
  const first = api.makeWritingDelta('d1', 'chapter-1', 18, Date.parse('2026-12-27T09:00:00Z'), 'Europe/Rome');
  const second = api.makeWritingDelta('d2', 'chapter-1', -3, Date.parse('2026-12-27T09:02:00Z'), 'Europe/Rome');
  const session = { id: 's1', status: 'finished', startedAt: first.at - 1, endedAt: second.at, elapsedMs: 120000, checkpointAt: second.at, timeZone: 'Europe/Rome', deltas: [first, second] };
  assert.equal(first.dayKey, '2026-12-27');
  assert.equal(api.confirmedSessionWords(session), 15);
  assert.equal(api.dailySessionWords([session], '2026-12-27'), 15);
  assert.equal(api.dailySessionWords([session], '2026-12-26'), 0);
});

test('writing session duration counts only persisted elapsed time plus a running checkpoint interval', () => {
  const base = { id: 's1', status: 'running', startedAt: 10, elapsedMs: 5000, checkpointAt: 10000, timeZone: 'UTC', deltas: [] };
  assert.equal(api.activeSessionMilliseconds(base, 13001), 8001);
  assert.equal(api.activeSessionMilliseconds({ ...base, status: 'paused' }, 13001), 5000);
});

test('writing studio validation rejects duplicate sessions, bad goals and malformed deltas', () => {
  const base = { sessions: [{ id: 's1', status: 'finished', startedAt: 10, endedAt: 20, elapsedMs: 10, checkpointAt: 20, timeZone: 'UTC', deltas: [] }] };
  assert.equal(api.validateWritingStudioData(base).sessions.length, 1);
  assert.throws(() => api.validateWritingStudioData({ ...base, dailyWordGoal: 0 }), /book-writing-goal-invalid/);
  assert.throws(() => api.validateWritingStudioData({ sessions: [...base.sessions, base.sessions[0]] }), /book-writing-session-invalid/);
  assert.throws(() => api.validateWritingStudioData({ sessions: [{ ...base.sessions[0], deltas: [{ id: 'd1', at: 9, dayKey: '2026-12-27', timeZone: 'UTC', chapterId: 'chapter-1', delta: 2 }] }] }), /book-writing-delta-invalid/);
});

test('native schema v2 accepts writing session data and rejects references to missing chapters', () => {
  const project = storeSandbox.exports.makeBookProject({ title: 'Focus QA', subtitle: '', author: 'QA', genre: 'novel', language: 'ro' });
  const chapterId = project.chapters[0].id;
  const delta = api.makeWritingDelta('delta-1', chapterId, 6, project.createdAt + 1, 'Europe/Rome');
  const session = { id: 'session-1', status: 'finished', startedAt: project.createdAt, endedAt: project.createdAt + 10, elapsedMs: 10, checkpointAt: project.createdAt + 10, timeZone: 'Europe/Rome', deltas: [delta] };
  const validated = storeSandbox.exports.validateBookProject({ ...project, writingStudio: { dailyWordGoal: 500, sessions: [session] } });
  assert.equal(validated.schemaVersion, 2);
  assert.equal(validated.writingStudio.sessions[0].deltas[0].chapterId, chapterId);
  assert.throws(() => storeSandbox.exports.validateBookProject({ ...project, writingStudio: { sessions: [{ ...session, deltas: [{ ...delta, chapterId: 'missing-chapter' }] }] } }), /book-writing-chapter-reference-invalid/);
});

test('native .spb JSON export keeps writing goals and finished history without changing schema version', async () => {
  const project = storeSandbox.exports.makeBookProject({ title: 'Focus export QA', subtitle: '', author: 'QA', genre: 'novel', language: 'ro' });
  const chapterId = project.chapters[0].id;
  const startedAt = Date.now() - 10_000;
  const session = { id: 'session-export', status: 'finished', startedAt, endedAt: startedAt + 5000, elapsedMs: 5000, checkpointAt: startedAt + 5000, timeZone: 'Europe/Rome', deltas: [api.makeWritingDelta('delta-export', chapterId, 12, startedAt + 1000, 'Europe/Rome')] };
  const exported = await storeSandbox.exports.exportBookProject({ ...project, writingStudio: { dailyWordGoal: 400, sessions: [session] } });
  const restored = storeSandbox.exports.validateBookProject(JSON.parse(await exported.text()));
  assert.equal(restored.schemaVersion, 2);
  assert.equal(restored.writingStudio.dailyWordGoal, 400);
  assert.equal(restored.writingStudio.sessions[0].status, 'finished');
  assert.equal(restored.writingStudio.sessions[0].deltas[0].chapterId, chapterId);
  assert.equal(api.confirmedSessionWords(restored.writingStudio.sessions[0]), 12);
});
