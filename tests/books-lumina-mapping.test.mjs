import test from 'node:test';
import assert from 'node:assert/strict';
import { mapCharacter, mapChapterStatus, mapEvent, mapExternalProject, mapNote, mapRelationship, mapSceneStatus } from '../scripts/books-lumina-mapping.mjs';

test('character mapping preserves localized role, numeric age, motivations, conflicts, and all native arc fields', () => {
  const mapped = mapCharacter({
    id: 'c1', name: 'Elena', role: 'Protagonistă', age: 32, motivation: 'Caută adevărul', conflict: 'Loialitate vs adevăr',
    arc: { start: 'Situație inițială', conflict: 'Conflict principal', turningPoint: 'Moment decisiv', transformation: 'Schimbare', end: 'Situație finală' },
  });
  assert.equal(mapped.role, 'protagonist');
  assert.equal(mapped.customRole, '');
  assert.equal(mapped.age, '32');
  assert.equal(mapped.motivations, 'Caută adevărul');
  assert.equal(mapped.innerConflicts, 'Loialitate vs adevăr');
  assert.deepEqual(mapped.arc, {
    initialSituation: 'Situație inițială', mainConflict: 'Conflict principal', decisiveMoments: 'Moment decisiv', transformation: 'Schimbare', finalSituation: 'Situație finală',
  });
});

test('antagonist and supporting aliases map to native role values and unknown roles remain custom', () => {
  assert.equal(mapCharacter({ id: 'a', role: 'Antagonist' }).role, 'antagonist');
  assert.equal(mapCharacter({ id: 's', role: 'Personaj secundar' }).role, 'supporting');
  const custom = mapCharacter({ id: 'x', role: 'Cartograf' });
  assert.equal(custom.role, 'custom');
  assert.equal(custom.customRole, 'Cartograf');
});

test('relationship kind preserves native values and stores external labels in customKind', () => {
  assert.deepEqual(mapRelationship({ id: 'r1', fromCharacterId: 'a', toCharacterId: 'b', type: 'Aliat' }), {
    id: 'r1', fromCharacterId: 'a', toCharacterId: 'b', kind: 'custom', customKind: 'Aliat', description: '', direction: '', createdAt: 0,
  });
  assert.equal(mapRelationship({ id: 'r2', kind: 'family' }).kind, 'family');
});

test('scene and chapter statuses map legacy/localized aliases; unsupported statuses are rejected', () => {
  assert.equal(mapSceneStatus('done'), 'complete');
  assert.equal(mapSceneStatus('revision'), 'review');
  assert.equal(mapSceneStatus('in-progress'), 'writing');
  assert.equal(mapSceneStatus('Finalizată'), 'complete');
  assert.equal(mapChapterStatus('Schiță'), 'draft');
  assert.throws(() => mapSceneStatus('unknown-status'), /Unsupported scene status/);
  assert.throws(() => mapChapterStatus('unknown-status'), /Unsupported chapter status/);
});

test('relative, interval, duration and flashback label map without losing temporal descriptions', () => {
  const relative = mapEvent({ id: 'e1', title: 'Scrisoare', narrativeOrder: 2, temporal: { kind: 'relative', unit: 'day', value: 1, label: 'Ziua 1 · seara', duration: { value: 0.125, unit: 'day' } } });
  assert.deepEqual(relative.date, { kind: 'relative', value: 'Day 1', calendar: '' });
  assert.equal(relative.duration, '0.125 day');
  assert.equal(relative.description, 'Ziua 1 · seara');

  const interval = mapEvent({ id: 'e2', temporal: { kind: 'calendar', start: '2019', end: '2026', label: '2019–2026 — perioadă' } });
  assert.deepEqual(interval.date, { kind: 'period', value: '2019', calendar: '' });
  assert.deepEqual(interval.endDate, { kind: 'period', value: '2026', calendar: '' });
  assert.equal(interval.description, '2019–2026 — perioadă');

  const flashback = mapEvent({ id: 'e3', temporal: { kind: 'calendar', start: '2018-05-12', end: '2018-05-12', label: 'Flashback declarat' } });
  assert.equal(flashback.date.kind, 'exact');
  assert.equal(flashback.endDate.value, '2018-05-12');
  assert.equal(flashback.description, 'Flashback declarat');
  assert.equal(mapEvent({ id: 'e4', temporal: { kind: 'unknown', label: 'Dată incertă' } }).date.kind, 'unset');
});

test('note content and localized categories map to native categories without losing the source label', () => {
  const research = mapNote({ id: 'n1', title: 'Registru', content: 'Text', category: 'Documentare' });
  assert.equal(research.body, 'Text');
  assert.equal(research.category, 'research');
  assert.equal(research.customCategory, 'Documentare');
  const clue = mapNote({ id: 'n2', title: 'Indiciu', body: 'Detaliu', category: 'Indiciu' });
  assert.equal(clue.category, 'custom');
  assert.equal(clue.customCategory, 'Indiciu');
});

test('whole-project mapping preserves IDs, manuscript, metadata and fills native chronology', () => {
  const source = {
    schemaVersion: 2, id: 'book-source', title: 'Lumina', subtitle: 'QA', author: 'Autor', genre: 'novel', language: 'Română',
    wordGoal: 1200, description: 'Auxiliar păstrat', lastChapterId: 'ch-source',
    chapters: [{ id: 'ch-source', title: 'Capitol', html: '<p>Text cu diacritice</p>', summary: 'Rezumat', notes: 'Notă', state: 'Schiță' }],
    story: {
      characters: [{ id: 'c-source', name: 'Elena', role: 'Antagonist', age: 58, motivation: 'Motiv', conflict: 'Conflict', arc: { start: 'Start', turningPoint: 'Cotitură', end: 'Final' } }],
      relationships: [{ id: 'r-source', fromCharacterId: 'c-source', toCharacterId: 'c-source', type: 'Mentor' }],
      locations: [], scenes: [{ id: 's-source', chapterId: 'ch-source', title: 'Scenă', state: 'revision' }],
      events: [
        { id: 'e-period', title: 'Perioadă', temporal: { kind: 'calendar', start: '2019', end: '2026', label: 'Interval' }, narrativeOrder: 1 },
        { id: 'e-relative', title: 'Seară', temporal: { kind: 'relative', unit: 'day', value: 1, label: 'Ziua 1 · seara', duration: { value: 0.125, unit: 'day' } }, narrativeOrder: 2 },
        { id: 'e-unknown', title: 'Fără dată', temporal: { kind: 'unknown', label: 'Dată incertă' }, narrativeOrder: 3 },
      ],
      notes: [{ id: 'n-source', title: 'Documentare', content: 'Corp', category: 'Documentare' }],
    },
  };
  const nativeBase = { story: { preferences: { timelineOrder: 'chronological', timelineMode: 'horizontal', listMode: false, timelineZoom: 1 } } };
  const mapped = mapExternalProject(source, nativeBase);
  assert.equal(mapped.targetWords, 1200);
  assert.equal('wordGoal' in mapped, false);
  assert.equal(mapped.description, 'Auxiliar păstrat');
  assert.equal(mapped.lastChapterId, 'ch-source');
  assert.equal(mapped.chapters[0].id, 'ch-source');
  assert.equal(mapped.chapters[0].status, 'draft');
  assert.equal(mapped.story.characters[0].id, 'c-source');
  assert.equal(mapped.story.characters[0].role, 'antagonist');
  assert.equal(mapped.story.characters[0].age, '58');
  assert.equal(mapped.story.relationships[0].customKind, 'Mentor');
  assert.equal(mapped.story.scenes[0].status, 'review');
  assert.deepEqual(mapped.story.events.map((item) => item.chronologicalOrder), [1, 2, 3]);
  assert.equal(mapped.story.events[0].endDate.value, '2026');
  assert.equal(mapped.story.events[1].duration, '0.125 day');
  assert.equal(mapped.story.events[2].date.kind, 'unset');
  assert.equal(mapped.story.notes[0].customCategory, 'Documentare');
});
