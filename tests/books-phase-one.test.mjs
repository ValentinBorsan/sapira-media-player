import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/desk/books/booksStore.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const sessionSource = fs.readFileSync(new URL('../src/desk/books/writingSessions.ts', import.meta.url), 'utf8');
const sessionCompiled = ts.transpileModule(sessionSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const sessionSandbox = { exports: {}, Intl, Date, Number, Math, Set, Array, String, Error };
vm.runInNewContext(sessionCompiled, sessionSandbox);
const sandbox = { exports: {}, require: () => sessionSandbox.exports, crypto: globalThis.crypto, TextEncoder, document: { createElement: () => { let html = ''; return { content: { querySelectorAll: () => [] }, style: { cssText: '', length: 0, item: () => '', getPropertyValue: () => '' }, set innerHTML(value) { html = value; }, get innerHTML() { return html; } }; } } };
vm.runInNewContext(compiled, sandbox);

const writingSource = fs.readFileSync(new URL('../src/desk/books/writingTools.ts', import.meta.url), 'utf8');
const writingCompiled = ts.transpileModule(writingSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const writingSandbox = { exports: {}, require: () => ({}) };
vm.runInNewContext(writingCompiled, writingSandbox);

test('Books word and character metrics ignore markup and count text', () => {
  assert.equal(sandbox.exports.countBookWords('<p>Salută, lume!</p><p>Al doilea</p>'), 4);
  assert.equal(sandbox.exports.countBookCharacters('<p>Book</p>'), 4);
  assert.equal(sandbox.exports.countBookWords('<p><br></p>'), 0);
});

test('new Sapira Book projects are versioned and start with one editable chapter', () => {
  const project = sandbox.exports.makeBookProject({ title: 'Test', subtitle: '', author: 'A', genre: 'novel', language: 'ro' });
  assert.equal(project.schemaVersion, 2);
  assert.equal(project.chapters.length, 1);
  assert.equal(project.lastChapterId, project.chapters[0].id);
  assert.equal(project.chapters[0].status, 'draft');
  assert.deepEqual(Object.keys(project.story).sort(), ['characters', 'events', 'locations', 'notes', 'preferences', 'relationships', 'scenes', 'tags']);
});

test('Sapira Book project filename recognition accepts new and legacy extensions without rewriting names', () => {
  assert.equal(sandbox.exports.isSapiraBookProjectPath('/tmp/Lumina.spb'), true);
  assert.equal(sandbox.exports.isSapiraBookProjectPath('/tmp/Old-Backup.SAPIRABOOK'), true);
  assert.equal(sandbox.exports.isSapiraBookProjectPath('/tmp/Lumina.spb.json'), false);
  assert.equal(sandbox.exports.SAPIRA_BOOK_PROJECT_EXTENSION, 'spb');
  assert.equal(sandbox.exports.LEGACY_SAPIRA_BOOK_PROJECT_EXTENSION, 'sapirabook');
});

test('phase one projects migrate to schema 2 without dropping manuscript metadata', () => {
  const project = sandbox.exports.makeBookProject({ title: 'Legacy', subtitle: 'A', author: 'B', genre: 'novel', language: 'Română' });
  const legacy = { ...project, schemaVersion: 1, chapters: [] };
  delete legacy.story;
  const migrated = sandbox.exports.validateBookProject(legacy);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.title, 'Legacy');
  assert.equal(migrated.language, 'Română');
  assert.deepEqual(Array.from(migrated.story.characters), []);
  assert.equal(migrated.story.preferences.timelineOrder, 'chronological');
});

test('duplicate project regenerates every project-scoped ID and remaps internal relationships', () => {
  const project = sandbox.exports.makeBookProject({ title: 'Linked', subtitle: '', author: 'A', genre: 'novel', language: 'ro' });
  const chapterId = project.chapters[0].id;
  const character = { id: 'character-a', name: 'A', chapterIds: [chapterId], sceneIds: ['scene-a'], locationIds: ['location-a'], eventIds: ['event-a'] };
  const characterB = { id: 'character-b', name: 'B', chapterIds: [], sceneIds: [], locationIds: [], eventIds: [] };
  const location = { id: 'location-a', name: 'L' };
  const scene = { id: 'scene-a', title: 'S', chapterId, locationId: 'location-a', characterIds: ['character-a'], povCharacterId: 'character-a' };
  const event = { id: 'event-a', title: 'E', characterIds: ['character-a'], locationId: 'location-a', sceneId: 'scene-a', chapterId };
  const relationship = { id: 'relationship-a', fromCharacterId: 'character-a', toCharacterId: 'character-b' };
  const note = { id: 'note-a', title: 'N', tags: ['tag-a'], references: [{ type: 'chapter', id: chapterId }, { type: 'scene', id: 'scene-a' }] };
  const source = { ...project, story: { ...project.story, characters: [character, characterB], relationships: [relationship], locations: [location], scenes: [scene], events: [event], notes: [note], tags: [{ id: 'tag-a', label: 'x' }] } };
  const copy = sandbox.exports.duplicateBookProject(source, 'Linked copy');
  const copiedCharacter = copy.story.characters[0]; const copiedLocation = copy.story.locations[0]; const copiedScene = copy.story.scenes[0]; const copiedEvent = copy.story.events[0];
  assert.notEqual(copy.id, source.id);
  assert.notEqual(copy.chapters[0].id, source.chapters[0].id);
  assert.notEqual(copiedCharacter.id, character.id);
  assert.notEqual(copiedLocation.id, location.id);
  assert.notEqual(copiedScene.id, scene.id);
  assert.notEqual(copiedEvent.id, event.id);
  assert.equal(copy.lastChapterId, copy.chapters[0].id);
  assert.deepEqual(Array.from(copiedCharacter.chapterIds), [copy.chapters[0].id]);
  assert.equal(copiedScene.chapterId, copy.chapters[0].id);
  assert.equal(copiedScene.characterIds[0], copiedCharacter.id);
  assert.equal(copiedScene.locationId, copiedLocation.id);
  assert.equal(copiedEvent.sceneId, copiedScene.id);
  assert.equal(copy.story.relationships[0].fromCharacterId, copiedCharacter.id);
  assert.equal(copy.story.notes[0].references[0].id, copy.chapters[0].id);
  assert.equal(copy.story.notes[0].references[1].id, copiedScene.id);
  assert.notEqual(copy.story.notes[0].tags[0], 'tag-a');
  assert.equal(copy.story.notes[0].tags[0], copy.story.tags[0].id);
});

test('partial story data is normalized and author data survives backup validation', () => {
  const project = sandbox.exports.makeBookProject({ title: 'Story', subtitle: '', author: 'A', genre: 'novel', language: 'Magyar' });
  const character = { id: 'character-1', name: 'Éva' };
  const imported = sandbox.exports.validateBookProject({ ...project, chapters: [], story: { characters: [character], scenes: [{ id: 'scene-1', chapterId: 'missing-chapter' }], events: [{ id: 'event-1', date: { kind: 'relative', value: 'Day 4' } }] } });
  assert.equal(imported.story.characters[0].name, 'Éva');
  assert.deepEqual(Array.from(imported.story.characters[0].chapterIds), []);
  assert.equal(imported.story.scenes[0].title, '');
  assert.equal(imported.story.events[0].date.value, 'Day 4');
  assert.equal(imported.language, 'Magyar');
});

test('manuscript language is an author-entered label rather than a fixed locale list', () => {
  const project = sandbox.exports.makeBookProject({ title: 'Test', subtitle: '', author: 'A', genre: 'novel', language: 'Magyar / Hungarian' });
  assert.equal(project.language, 'Magyar / Hungarian');
  assert.equal(sandbox.exports.validateBookProject({ ...project, chapters: [] }).language, 'Magyar / Hungarian');
});

test('Navigator search is literal, case-aware, and maps NFC-equivalent text to original offsets', () => {
  const search = writingSandbox.exports.findLiteralMatches;
  assert.deepEqual(Array.from(search('Cafe\u0301 noir and Café noir', 'café'), (match) => ({ ...match })), [{ start: 0, end: 5 }, { start: 15, end: 19 }]);
  assert.deepEqual(Array.from(search('Case case CASE', 'case'), (match) => ({ ...match })), [{ start: 0, end: 4 }, { start: 5, end: 9 }, { start: 10, end: 14 }]);
  assert.deepEqual(Array.from(search('Case case CASE', 'case', true), (match) => ({ ...match })), [{ start: 5, end: 9 }]);
  assert.deepEqual(Array.from(search('a.b aXb', 'a.b'), (match) => ({ ...match })), [{ start: 0, end: 3 }]);
  assert.deepEqual(Array.from(search('anything', '')), []);
});

test('Navigator bookmarks anchor selection context and refuse ambiguous stale resolution', () => {
  const { createBookmarkAnchor, resolveBookmarkPosition } = writingSandbox.exports;
  const base = { id: 'mark-1', projectId: 'project-1', chapterId: 'chapter-1', label: 'Important', revision: 3 };
  const source = 'Before the unique passage after.';
  const bookmark = createBookmarkAnchor(source, 11, 'unique passage', base, 100);
  assert.equal(resolveBookmarkPosition(source, bookmark, 3), 11);
  assert.equal(resolveBookmarkPosition(`${'x'.repeat(50)}${source}`, bookmark, 4), 61);
  assert.equal(resolveBookmarkPosition('the unique passage x the unique passage', bookmark, 4), null);
});

test('Navigator literal matching scans a 100-chapter, 100k-word sample without altering source text', () => {
  const search = writingSandbox.exports.findLiteralMatches;
  const chapters = Array.from({ length: 100 }, (_, chapter) => `chapter ${chapter} ${'ordinary '.repeat(996)}needle ${chapter}`);
  const started = performance.now();
  const results = chapters.flatMap((text, chapter) => search(text, 'needle').map((match) => ({ chapter, start: match.start, end: match.end })));
  const elapsedMs = performance.now() - started;
  assert.equal(results.length, 100);
  assert.equal(chapters[0].includes('needle 0'), true);
  console.log(`Navigator search sample: 100 chapters / 100k words, ${elapsedMs.toFixed(1)} ms (Node, algorithm-only; not an interactive UI benchmark).`);
});

test('Optional manuscript bookmarks survive schema-v2 validation and remap on duplicate', () => {
  const project = sandbox.exports.makeBookProject({ title: 'Bookmarks', subtitle: '', author: 'A', genre: 'novel', language: 'ro' });
  const chapterId = project.chapters[0].id;
  const bookmark = { id: 'mark-a', projectId: project.id, chapterId, label: 'Anchor', position: 2, offsetInQuote: 0, quote: 'text', prefix: '', suffix: '', revision: 0, createdAt: 1, updatedAt: 1 };
  const checked = sandbox.exports.validateBookProject({ ...project, manuscriptBookmarks: [bookmark] });
  assert.equal(checked.schemaVersion, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(checked.manuscriptBookmarks)), [bookmark]);
  const copy = sandbox.exports.duplicateBookProject(checked, 'Bookmarks copy');
  assert.notEqual(copy.id, project.id);
  assert.notEqual(copy.manuscriptBookmarks[0].id, bookmark.id);
  assert.equal(copy.manuscriptBookmarks[0].projectId, copy.id);
  assert.equal(copy.manuscriptBookmarks[0].chapterId, copy.chapters[0].id);
  assert.throws(() => sandbox.exports.validateBookProject({ ...project, manuscriptBookmarks: [{ ...bookmark, projectId: 'wrong' }] }), /book-bookmark-invalid/);
});

test('backup import rejects an unsupported schema version', () => {
  assert.throws(() => sandbox.exports.validateBookProject({ schemaVersion: 999 }), /book-version/);
});

test('Story Studio model handles the requested collection sizes and 100k manuscript words', () => {
  const project = sandbox.exports.makeBookProject({ title: 'Scale', subtitle: '', author: 'A', genre: 'novel', language: 'English' });
  const makeIds = (prefix, count) => Array.from({ length: count }, (_, index) => ({ id: `${prefix}-${index}`, name: `${prefix} ${index}` }));
  const started = performance.now();
  const validated = sandbox.exports.validateBookProject({
    ...project,
    chapters: [],
    story: {
      characters: makeIds('character', 200),
      relationships: [],
      locations: makeIds('location', 100),
      scenes: makeIds('scene', 500),
      events: makeIds('event', 1000),
      notes: makeIds('note', 500),
      tags: [],
      preferences: {},
    },
  });
  const validationMs = performance.now() - started;
  const manuscript = `<p>${'word '.repeat(100_000)}</p>`;
  const countStarted = performance.now();
  assert.equal(sandbox.exports.countBookWords(manuscript), 100_000);
  const wordCountMs = performance.now() - countStarted;
  assert.equal(validated.story.characters.length, 200);
  assert.equal(validated.story.locations.length, 100);
  assert.equal(validated.story.scenes.length, 500);
  assert.equal(validated.story.events.length, 1000);
  assert.equal(validated.story.notes.length, 500);
  console.log(`Story Studio scale sample: validation ${validationMs.toFixed(1)} ms, 100k word count ${wordCountMs.toFixed(1)} ms (Node, in-memory; not an interactive UI benchmark).`);
});
