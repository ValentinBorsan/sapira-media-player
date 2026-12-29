const ROLE_ALIASES = new Map([
  ['protagonist', 'protagonist'], ['protagonista', 'protagonist'], ['protagonistă', 'protagonist'],
  ['antagonist', 'antagonist'], ['antagonista', 'antagonist'], ['antagonistă', 'antagonist'],
  ['supporting', 'supporting'], ['secondary', 'supporting'], ['personaj secundar', 'supporting'], ['personaggio secondario', 'supporting'],
  ['episodic', 'episodic'], ['episodic character', 'episodic'], ['personaj episodic', 'episodic'],
  ['custom', 'custom'], ['other', 'custom'],
]);
const NATIVE_RELATION_KINDS = new Set(['family', 'friendship', 'romantic', 'rivalry', 'conflict', 'professional', 'custom']);
const SCENE_STATUS_ALIASES = new Map([
  ['idea', 'idea'], ['idee', 'idea'],
  ['planned', 'planned'], ['planificată', 'planned'], ['planificata', 'planned'], ['planificato', 'planned'],
  ['writing', 'writing'], ['in-progress', 'writing'], ['in progress', 'writing'], ['în lucru', 'writing'], ['in lavorazione', 'writing'],
  ['written', 'written'], ['scrisă', 'written'], ['scrisa', 'written'], ['scritto', 'written'],
  ['review', 'review'], ['revision', 'review'], ['in review', 'review'], ['în revizuire', 'review'], ['in revisione', 'review'],
  ['complete', 'complete'], ['completed', 'complete'], ['done', 'complete'], ['finalizată', 'complete'], ['finalizata', 'complete'], ['completata', 'complete'],
]);
const CHAPTER_STATUS_ALIASES = new Map([
  ['draft', 'draft'], ['schiță', 'draft'], ['schita', 'draft'],
  ['writing', 'writing'], ['in-progress', 'writing'], ['în lucru', 'writing'],
  ['review', 'review'], ['revision', 'review'], ['în revizuire', 'review'],
  ['complete', 'complete'], ['completed', 'complete'], ['done', 'complete'], ['finalizat', 'complete'], ['finalizată', 'complete'],
]);
const NOTE_CATEGORY_ALIASES = new Map([
  ['ideas', 'ideas'], ['idee', 'ideas'], ['idea', 'ideas'],
  ['research', 'research'], ['documentare', 'research'],
  ['dialogue', 'dialogue'], ['dialog', 'dialogue'], ['dialogo', 'dialogue'],
  ['fragments', 'fragments'], ['fragment', 'fragments'], ['frammenti', 'fragments'],
  ['observations', 'observations'], ['observații', 'observations'], ['observatii', 'observations'],
  ['questions', 'questions'], ['întrebare deschisă', 'questions'], ['intrebare deschisa', 'questions'],
  ['general', 'general'], ['custom', 'custom'],
]);
const RELATIVE_UNITS = new Map([
  ['day', 'day'], ['days', 'day'], ['zi', 'day'], ['zile', 'day'],
  ['week', 'week'], ['weeks', 'week'], ['săptămână', 'week'], ['saptamana', 'week'],
  ['month', 'month'], ['months', 'month'], ['lună', 'month'], ['luna', 'month'],
  ['year', 'year'], ['years', 'year'], ['an', 'year'], ['ani', 'year'],
]);

const text = (value) => typeof value === 'string' ? value : value == null ? '' : String(value);
const normalized = (value) => text(value).trim().toLocaleLowerCase('ro');

export function mapCharacter(item) {
  const sourceRole = text(item.role);
  const nativeRole = ROLE_ALIASES.get(normalized(sourceRole));
  return {
    id: item.id,
    name: text(item.name), alias: text(item.alias), age: text(item.age), birthDate: text(item.birthDate), birthplace: text(item.birthplace),
    occupation: text(item.occupation), role: nativeRole || 'custom', customRole: nativeRole ? (nativeRole === 'custom' ? text(item.customRole) || sourceRole : '') : sourceRole,
    portraitDataUrl: item.portraitDataUrl,
    physicalDescription: text(item.physicalDescription ?? item.description), personality: text(item.personality), personalHistory: text(item.personalHistory),
    motivations: text(item.motivations ?? item.motivation), goals: text(item.goals), fears: text(item.fears), strengths: text(item.strengths), weaknesses: text(item.weaknesses),
    innerConflicts: text(item.innerConflicts ?? item.conflict), speechTraits: text(item.speechTraits), secrets: text(item.secrets), notes: text(item.notes),
    favorite: Boolean(item.favorite), archived: Boolean(item.archived),
    arc: {
      initialSituation: text(item.arc?.initialSituation ?? item.arc?.start),
      mainConflict: text(item.arc?.mainConflict ?? item.arc?.conflict ?? item.conflict),
      decisiveMoments: text(item.arc?.decisiveMoments ?? item.arc?.turningPoint),
      transformation: text(item.arc?.transformation),
      finalSituation: text(item.arc?.finalSituation ?? item.arc?.end),
    },
    chapterIds: [...(item.chapterIds || [])], sceneIds: [...(item.sceneIds || [])], locationIds: [...(item.locationIds || [])], eventIds: [...(item.eventIds || [])],
    createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0,
  };
}

export function mapRelationship(item) {
  const sourceKind = text(item.kind ?? item.type);
  const kind = NATIVE_RELATION_KINDS.has(sourceKind) ? sourceKind : 'custom';
  return { id: item.id, fromCharacterId: item.fromCharacterId, toCharacterId: item.toCharacterId, kind, customKind: kind === 'custom' ? text(item.customKind) || sourceKind : '', description: text(item.description), direction: text(item.direction), createdAt: Number(item.createdAt) || 0 };
}

export function mapSceneStatus(value) {
  const result = SCENE_STATUS_ALIASES.get(normalized(value));
  if (!result) throw new Error(`Unsupported scene status: ${text(value) || '(empty)'}`);
  return result;
}

export function mapChapterStatus(value) {
  const result = CHAPTER_STATUS_ALIASES.get(normalized(value));
  if (!result) throw new Error(`Unsupported chapter status: ${text(value) || '(empty)'}`);
  return result;
}

export function mapNote(item) {
  const sourceCategory = text(item.category);
  const category = NOTE_CATEGORY_ALIASES.get(normalized(sourceCategory));
  return {
    id: item.id, title: text(item.title), body: text(item.body ?? item.content), category: category || 'custom',
    customCategory: text(item.customCategory) || (category === 'custom' || !category || !['ideas', 'research', 'dialogue', 'fragments', 'observations', 'questions', 'general'].includes(sourceCategory) ? sourceCategory : ''),
    tags: [...(item.tags || [])], references: [...(item.references || [])], pinned: Boolean(item.pinned), archived: Boolean(item.archived),
    createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0,
  };
}

function nativeDate(kind, value, calendar = '') {
  return { kind, value: text(value), calendar: text(calendar) };
}

function inferCalendarDate(value, calendar = '') {
  const date = text(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return nativeDate('exact', date, calendar);
  if (/^\d{4}$/.test(date)) return nativeDate('period', date, calendar);
  throw new Error(`Unsupported calendar date: ${date || '(empty)'}`);
}

function durationText(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'object') return text(value);
  const amount = value.value ?? value.amount;
  const unit = text(value.unit);
  if (amount == null || !unit) throw new Error('Unsupported duration: amount and unit are required');
  return `${amount} ${unit}`;
}

export function mapEvent(item) {
  const temporal = item.temporal || {};
  const label = text(temporal.label ?? item.temporalDescription ?? item.dateDescription);
  let date;
  let endDate;
  let duration = durationText(item.duration ?? temporal.duration);
  const kind = normalized(temporal.kind ?? item.date?.kind);
  const calendar = text(temporal.calendar ?? item.date?.calendar);

  if (kind === 'relative') {
    const unit = RELATIVE_UNITS.get(normalized(temporal.unit)) || '';
    const value = temporal.value ?? item.date?.value;
    if (value == null || (temporal.unit && !unit)) throw new Error(`Unsupported relative date unit/value for event ${item.id}`);
    date = nativeDate('relative', unit ? `${unit[0].toUpperCase()}${unit.slice(1)} ${value}` : value, calendar);
    if (temporal.end != null) endDate = nativeDate('relative', unit ? `${unit[0].toUpperCase()}${unit.slice(1)} ${temporal.end}` : temporal.end, calendar);
  } else if (['calendar', 'interval', 'range', 'exact', 'period'].includes(kind)) {
    const start = temporal.start ?? temporal.value ?? item.date?.value;
    date = ['exact', 'period'].includes(kind) ? inferCalendarDate(start, calendar) : inferCalendarDate(start, calendar);
    const end = temporal.end ?? temporal.endValue ?? item.endDate?.value;
    if (end != null && text(end) !== '') endDate = inferCalendarDate(end, text(temporal.endCalendar ?? item.endDate?.calendar ?? calendar));
    if (kind === 'period' && date.kind !== 'period') throw new Error(`Period event ${item.id} has a non-year start`);
  } else if (['unplaced', 'unknown', 'unset', ''].includes(kind)) {
    date = nativeDate('unset', label || text(item.date?.value), calendar);
  } else {
    throw new Error(`Unsupported temporal kind for event ${item.id}: ${kind}`);
  }

  const sourceDescription = text(item.description);
  const description = [sourceDescription, label && label !== sourceDescription ? label : ''].filter(Boolean).join('\n');
  return {
    id: item.id, title: text(item.title), description, date, endDate, duration,
    characterIds: [...(item.characterIds || [])], locationId: item.locationId || undefined, sceneId: item.sceneId || undefined, chapterId: item.chapterId || undefined,
    narrativeImportance: text(item.narrativeImportance), notes: text(item.notes), chronologicalOrder: Number(item.chronologicalOrder) || 0,
    narrativeOrder: Number(item.narrativeOrder) || 0, archived: Boolean(item.archived), createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0,
  };
}

export function mapExternalProject(source, nativeBase) {
  if (!source || typeof source !== 'object' || source.schemaVersion !== 2) throw new Error('Unsupported external project: expected schemaVersion 2');
  const story = source.story && typeof source.story === 'object' ? source.story : {};
  const chapters = (Array.isArray(source.chapters) ? source.chapters : []).map((item) => {
    const status = mapChapterStatus(item.status ?? item.state);
    return { ...item, title: text(item.title), html: text(item.html), summary: text(item.summary), notes: text(item.notes), status, updatedAt: Number(item.updatedAt) || 0 };
  });
  const characters = (Array.isArray(story.characters) ? story.characters : []).map(mapCharacter);
  const relationships = (Array.isArray(story.relationships) ? story.relationships : []).map(mapRelationship);
  const locations = (Array.isArray(story.locations) ? story.locations : []).map((item) => ({
    ...item, name: text(item.name), isReal: Boolean(item.isReal), type: text(item.type), region: text(item.region), city: text(item.city),
    historicalPeriod: text(item.historicalPeriod), description: text(item.description), atmosphere: text(item.atmosphere), climate: text(item.climate),
    architecture: text(item.architecture), sounds: text(item.sounds), smells: text(item.smells), particulars: text(item.particulars),
    storyImportance: text(item.storyImportance), notes: text(item.notes), archived: Boolean(item.archived), createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0,
  }));
  const scenes = (Array.isArray(story.scenes) ? story.scenes : []).map((item) => ({
    ...item, title: text(item.title), summary: text(item.summary), characterIds: [...(item.characterIds || [])], storyMoment: text(item.storyMoment), objective: text(item.objective),
    conflict: text(item.conflict), outcome: text(item.outcome), atmosphere: text(item.atmosphere), notes: text(item.notes), status: mapSceneStatus(item.status ?? item.state),
    order: Number(item.order) || 0, archived: Boolean(item.archived), createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0,
  }));
  const events = (Array.isArray(story.events) ? story.events : []).map(mapEvent);
  if (events.some((item) => !item.chronologicalOrder)) {
    const chronologyKey = (item) => {
      if (item.date.kind === 'exact') return [0, Date.parse(item.date.value) || Number.MAX_SAFE_INTEGER, item.narrativeOrder];
      if (item.date.kind === 'period') return [0, Date.parse(`${item.date.value}-01-01`) || Number.MAX_SAFE_INTEGER, item.narrativeOrder];
      if (item.date.kind === 'relative') {
        const amount = Number(item.date.value.match(/-?\d+(?:\.\d+)?/)?.[0] || Number.MAX_SAFE_INTEGER);
        const dayPart = /seara|evening|night/i.test(item.description) ? 1 : 0;
        return [1, amount, dayPart, item.narrativeOrder];
      }
      return [2, Number.MAX_SAFE_INTEGER, item.narrativeOrder];
    };
    const sorted = [...events].sort((left, right) => {
      const a = chronologyKey(left); const b = chronologyKey(right);
      for (let index = 0; index < Math.max(a.length, b.length); index++) if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) - (b[index] ?? 0);
      return 0;
    });
    const nextOrder = Math.max(0, ...events.map((item) => item.chronologicalOrder));
    sorted.forEach((item, index) => { if (!item.chronologicalOrder) item.chronologicalOrder = nextOrder ? nextOrder + index + 1 : index + 1; });
  }
  const notes = (Array.isArray(story.notes) ? story.notes : []).map(mapNote);
  const targetWordsValue = source.targetWords ?? source.wordGoal;
  const targetWords = targetWordsValue == null || targetWordsValue === '' ? undefined : Number(targetWordsValue);
  if (targetWords !== undefined && (!Number.isFinite(targetWords) || targetWords < 1)) throw new Error(`Unsupported word goal: ${text(targetWordsValue)}`);
  const { wordGoal: _wordGoal, ...sourceFields } = source;
  return {
    ...nativeBase,
    ...sourceFields,
    schemaVersion: 2,
    targetWords,
    chapters,
    lastChapterId: text(source.lastChapterId),
    story: {
      ...nativeBase.story,
      ...story,
      characters, relationships, locations, scenes, events, notes,
      tags: Array.isArray(story.tags) ? story.tags : [],
      preferences: { ...nativeBase.story.preferences, ...(story.preferences || {}) },
    },
  };
}

export function mappingSummary(fixture) {
  const countBy = (items, get) => Object.fromEntries([...items.reduce((counts, item) => {
    const key = text(get(item)) || '(empty)'; counts.set(key, (counts.get(key) || 0) + 1); return counts;
  }, new Map()).entries()].sort(([left], [right]) => left.localeCompare(right)));
  return {
    converted: {
      numericAgesToNativeStrings: fixture.characters.filter((item) => typeof item.age === 'number').length,
      roles: fixture.characters.map((item) => ({ id: item.id, source: item.role, native: mapCharacter(item).role, customRole: mapCharacter(item).customRole })),
      characterArcFieldSets: fixture.characters.filter((item) => item.arc).length,
      relationships: fixture.relationships.map((item) => ({ id: item.id, source: item.kind ?? item.type, nativeKind: mapRelationship(item).kind, customKind: mapRelationship(item).customKind })),
      sceneStatuses: { sourceCounts: countBy(fixture.scenes, (item) => item.state ?? item.status), mappedCounts: countBy(fixture.scenes, (item) => mapSceneStatus(item.state ?? item.status)) },
      temporalEvents: fixture.events.map((item) => ({ id: item.id, source: item.temporal, native: mapEvent(item) })),
      noteCategories: fixture.notes.map((item) => ({ id: item.id, source: item.category, nativeCategory: mapNote(item).category, customCategory: mapNote(item).customCategory })),
    },
    unsupported: [],
    policy: 'Unknown enum-like values are retained in native custom fields where available; unsupported required statuses or dates throw an error before writing output.',
  };
}
