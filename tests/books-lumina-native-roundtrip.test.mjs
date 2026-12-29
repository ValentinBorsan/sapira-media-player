import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';

const sourcePath = new URL('../src/desk/books/booksStore.ts', import.meta.url);
const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const sessionsSource = await readFile(new URL('../src/desk/books/writingSessions.ts', import.meta.url), 'utf8');
const sessionsCompiled = ts.transpileModule(sessionsSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const sessionsModel = { exports: {}, Intl, Date, Number, Math, Set, Array, String, Error };
vm.runInNewContext(sessionsCompiled, sessionsModel);
const mockDocument = {
  createElement() {
    let html = '';
    return { content: { querySelectorAll: () => [] }, get innerHTML() { return html; }, set innerHTML(value) { html = value; } };
  },
};
const nativeModel = { exports: {}, require: () => sessionsModel.exports, crypto: webcrypto, TextEncoder, Blob, document: mockDocument };
vm.runInNewContext(compiled, nativeModel);
const { makeBookProject, validateBookProject, exportBookProject } = nativeModel.exports;

test('native schema validator and serializer preserve Lumina mapped Story Studio fields', async () => {
  const project = makeBookProject({ title: 'Lumina mapping test', subtitle: 'QA', author: 'Test', genre: 'novel', language: 'ro', targetWords: undefined, coverDataUrl: undefined });
  project.chapters = [{ id: 'ch1', title: 'Capitol', html: '<p>Text</p>', summary: '', notes: '', status: 'draft', updatedAt: 1 }];
  project.lastChapterId = 'ch1';
  project.story = {
    characters: [{ id: 'c1', name: 'Elena', age: '32', role: 'protagonist', customRole: '', motivations: 'Caută adevărul', innerConflicts: 'Loialitate vs adevăr', arc: { initialSituation: 'Start', mainConflict: 'Conflict', decisiveMoments: 'Cotitură', transformation: 'Schimbare', finalSituation: 'Final' } }],
    relationships: [{ id: 'r1', fromCharacterId: 'c1', toCharacterId: 'c1', kind: 'custom', customKind: 'Aliat' }],
    locations: [],
    scenes: [{ id: 's1', title: 'Scenă', chapterId: 'ch1', characterIds: ['c1'], status: 'complete', order: 1 }],
    events: [{ id: 'e1', title: 'Interval', date: { kind: 'period', value: '2019', calendar: '' }, endDate: { kind: 'period', value: '2026', calendar: '' }, duration: '7 years', description: 'Perioadă de test', characterIds: ['c1'], chronologicalOrder: 1, narrativeOrder: 1 }],
    notes: [{ id: 'n1', title: 'Notă', body: 'Text', category: 'research', customCategory: 'Documentare', tags: [], references: [], pinned: false }],
    tags: [], preferences: { listMode: false, timelineOrder: 'chronological', timelineMode: 'horizontal', timelineZoom: 1 },
  };

  const imported = validateBookProject(project);
  const exportedBlob = await exportBookProject(imported);
  const restored = validateBookProject(JSON.parse(await exportedBlob.text()));
  const character = restored.story.characters[0];
  assert.equal(character.age, '32');
  assert.equal(character.role, 'protagonist');
  assert.equal(character.motivations, 'Caută adevărul');
  assert.equal(character.innerConflicts, 'Loialitate vs adevăr');
  assert.deepEqual(JSON.parse(JSON.stringify(character.arc)), { initialSituation: 'Start', mainConflict: 'Conflict', decisiveMoments: 'Cotitură', transformation: 'Schimbare', finalSituation: 'Final' });
  assert.equal(restored.story.relationships[0].customKind, 'Aliat');
  assert.equal(restored.story.scenes[0].status, 'complete');
  assert.equal(restored.story.events[0].endDate.value, '2026');
  assert.equal(restored.story.events[0].duration, '7 years');
  assert.equal(restored.story.events[0].description, 'Perioadă de test');
  assert.equal(restored.story.notes[0].category, 'research');
  assert.equal(restored.story.notes[0].customCategory, 'Documentare');
});
