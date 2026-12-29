import { validateWritingStudioData, type WritingStudioData } from './writingSessions';
import { validatePublicationDesign, type PublicationDesign } from './bookDesign';
import { validatePageLayout, type BookPageLayoutSettings } from './pageLayout';
import { validateCoverDesign, type CoverDesign } from './coverDesign';
import {
  emptyColoringStudioData,
  makeDefaultColoringDesign,
  validateColoringStudioData,
  type BookProjectKind,
  type ColoringStudioData,
} from './coloringModel';

export type { BookProjectKind, ColoringStudioData } from './coloringModel';

export const SAPIRA_BOOK_SCHEMA_VERSION = 2;
const DB_NAME = 'sapira-desk-books-v1';
const STORE_NAME = 'projects';
const MAX_PROJECT_BYTES = 128 * 1024 * 1024;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
export const SAPIRA_BOOK_PROJECT_EXTENSION = 'spb';
export const LEGACY_SAPIRA_BOOK_PROJECT_EXTENSION = 'sapirabook';
export const SAPIRA_BOOK_PROJECT_IMPORT_EXTENSIONS = [SAPIRA_BOOK_PROJECT_EXTENSION, LEGACY_SAPIRA_BOOK_PROJECT_EXTENSION] as const;

export function isSapiraBookProjectPath(filePath: string): boolean {
  const extension = filePath.split(/[?#]/, 1)[0].split(/[\\/]/).pop()?.split('.').pop()?.toLowerCase();
  return SAPIRA_BOOK_PROJECT_IMPORT_EXTENSIONS.includes(extension as (typeof SAPIRA_BOOK_PROJECT_IMPORT_EXTENSIONS)[number]);
}

export type BookKind = 'novel' | 'novella' | 'poetry' | 'biography' | 'children' | 'essay' | 'education' | 'nonfiction' | 'free';
export type ChapterStatus = 'draft' | 'writing' | 'review' | 'complete';
export type CharacterRole = 'protagonist' | 'antagonist' | 'supporting' | 'episodic' | 'custom';
export type RelationshipKind = 'family' | 'friendship' | 'romantic' | 'rivalry' | 'conflict' | 'professional' | 'custom';
export type SceneStatus = 'idea' | 'planned' | 'writing' | 'written' | 'review' | 'complete';
export type StoryNoteCategory = 'ideas' | 'research' | 'dialogue' | 'fragments' | 'observations' | 'questions' | 'general' | 'custom';
export type StoryEntityType = 'character' | 'location' | 'scene' | 'event' | 'chapter';

export interface CharacterArc {
  initialSituation: string;
  mainConflict: string;
  decisiveMoments: string;
  transformation: string;
  finalSituation: string;
}

export interface BookCharacter {
  id: string;
  name: string;
  alias: string;
  portraitDataUrl?: string;
  age: string;
  birthDate: string;
  birthplace: string;
  occupation: string;
  role: CharacterRole;
  customRole: string;
  physicalDescription: string;
  personality: string;
  personalHistory: string;
  motivations: string;
  goals: string;
  fears: string;
  strengths: string;
  weaknesses: string;
  innerConflicts: string;
  speechTraits: string;
  secrets: string;
  notes: string;
  favorite: boolean;
  archived: boolean;
  arc: CharacterArc;
  chapterIds: string[];
  sceneIds: string[];
  locationIds: string[];
  eventIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface CharacterRelationship {
  id: string;
  fromCharacterId: string;
  toCharacterId: string;
  kind: RelationshipKind;
  customKind: string;
  description: string;
  direction: string;
  createdAt: number;
}

export interface BookLocation {
  id: string;
  name: string;
  parentId?: string;
  imageDataUrl?: string;
  isReal: boolean;
  type: string;
  region: string;
  city: string;
  historicalPeriod: string;
  description: string;
  atmosphere: string;
  climate: string;
  architecture: string;
  sounds: string;
  smells: string;
  particulars: string;
  storyImportance: string;
  notes: string;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BookScene {
  id: string;
  title: string;
  chapterId?: string;
  manuscriptAnchorId?: string;
  summary: string;
  locationId?: string;
  characterIds: string[];
  povCharacterId?: string;
  storyMoment: string;
  objective: string;
  conflict: string;
  outcome: string;
  atmosphere: string;
  notes: string;
  targetWords?: number;
  status: SceneStatus;
  order: number;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StoryDate {
  kind: 'exact' | 'relative' | 'period' | 'unset';
  value: string;
  calendar: string;
}

export interface StoryEvent {
  id: string;
  title: string;
  description: string;
  date: StoryDate;
  endDate?: StoryDate;
  duration: string;
  characterIds: string[];
  locationId?: string;
  sceneId?: string;
  chapterId?: string;
  narrativeImportance: string;
  notes: string;
  chronologicalOrder: number;
  narrativeOrder: number;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StoryReference { type: StoryEntityType; id: string }
export interface StoryTag { id: string; label: string }
export interface StoryNote {
  id: string;
  title: string;
  body: string;
  category: StoryNoteCategory;
  customCategory: string;
  tags: string[];
  references: StoryReference[];
  pinned: boolean;
  archived: boolean;
  imageDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoryViewPreferences {
  listMode: boolean;
  timelineOrder: 'chronological' | 'narrative';
  timelineMode: 'horizontal' | 'list';
  timelineZoom: number;
}

export interface StoryStudioData {
  characters: BookCharacter[];
  relationships: CharacterRelationship[];
  locations: BookLocation[];
  scenes: BookScene[];
  events: StoryEvent[];
  notes: StoryNote[];
  tags: StoryTag[];
  preferences: StoryViewPreferences;
}

export interface BookChapter {
  id: string;
  parentId?: string;
  title: string;
  html: string;
  summary: string;
  notes: string;
  status: ChapterStatus;
  updatedAt: number;
}

/** Manual, project-local chapter version. Kept as an optional schema-v2 extension. */
export interface ChapterRevisionSnapshot {
  id: string;
  projectId: string;
  chapterId: string;
  sourceRevision: number;
  createdAt: number;
  label: string;
  note: string;
  kind: 'manual' | 'safety';
  chapter: BookChapter;
}

export interface RevisionStudioData {
  version: 1;
  proofingLanguage: 'auto' | 'ro' | 'it' | 'en' | 'off';
  snapshots: ChapterRevisionSnapshot[];
}

export interface ManuscriptBookmark {
  id: string;
  projectId: string;
  chapterId: string;
  label: string;
  position: number;
  offsetInQuote: number;
  quote: string;
  prefix: string;
  suffix: string;
  revision: number;
  createdAt: number;
  updatedAt: number;
}

export interface SapiraBookProject {
  id: string;
  schemaVersion: number;
  /** Optional discriminator; absent in legacy projects (treated as 'literary' without rewriting). */
  projectKind?: BookProjectKind;
  revision: number;
  title: string;
  subtitle: string;
  author: string;
  genre: BookKind;
  /** Author-entered manuscript language label; not the Desk UI locale. */
  language: string;
  targetWords?: number;
  coverDataUrl?: string;
  /** Optional schema-v2 editable cover document; image payloads are stored once by asset ID. */
  coverDesign?: CoverDesign;
  coverAssets?: Record<string, string>;
  /** Optional schema-v2 Coloring Studio 5.1 materials, collections & deduplicated original assets. */
  coloringStudio?: ColoringStudioData;
  chapters: BookChapter[];
  /** Optional schema-v2 writing navigator anchors; absent in legacy projects. */
  manuscriptBookmarks?: ManuscriptBookmark[];
  /** Optional schema-v2 local writing-session history and daily goal. */
  writingStudio?: WritingStudioData;
  /** Optional schema-v2 manual chapter snapshots and language-tools preference. */
  revisionStudio?: RevisionStudioData;
  /** Optional schema-v2 print design; absent means the author has not configured print settings. */
  publicationDesign?: PublicationDesign;
  /** Optional schema-v2 editorial page-layout intent; computed pages are never persisted. */
  pageLayout?: BookPageLayoutSettings;
  story: StoryStudioData;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
  lastChapterId: string;
}

export class BookConflictError extends Error {
  constructor(public readonly current: SapiraBookProject) {
    super('book-conflict');
    this.name = 'BookConflictError';
  }
}

const emptyStory = (): StoryStudioData => ({ characters: [], relationships: [], locations: [], scenes: [], events: [], notes: [], tags: [], preferences: { listMode: false, timelineOrder: 'chronological', timelineMode: 'horizontal', timelineZoom: 1 } });
const textValue = (value: unknown) => typeof value === 'string' ? value : '';
const textIds = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

function normalizeStoryData(value: Partial<StoryStudioData> | undefined): StoryStudioData {
  if (!value) return emptyStory();
  return {
    characters: (Array.isArray(value.characters) ? value.characters : []).map((item) => ({
      ...item, name: textValue(item.name), alias: textValue(item.alias), age: textValue(item.age), birthDate: textValue(item.birthDate), birthplace: textValue(item.birthplace), occupation: textValue(item.occupation), role: ['protagonist', 'antagonist', 'supporting', 'episodic', 'custom'].includes(item.role) ? item.role : 'supporting', customRole: textValue(item.customRole), physicalDescription: textValue(item.physicalDescription), personality: textValue(item.personality), personalHistory: textValue(item.personalHistory), motivations: textValue(item.motivations), goals: textValue(item.goals), fears: textValue(item.fears), strengths: textValue(item.strengths), weaknesses: textValue(item.weaknesses), innerConflicts: textValue(item.innerConflicts), speechTraits: textValue(item.speechTraits), secrets: textValue(item.secrets), notes: textValue(item.notes), favorite: Boolean(item.favorite), archived: Boolean(item.archived), arc: { initialSituation: textValue(item.arc?.initialSituation), mainConflict: textValue(item.arc?.mainConflict), decisiveMoments: textValue(item.arc?.decisiveMoments), transformation: textValue(item.arc?.transformation), finalSituation: textValue(item.arc?.finalSituation) }, chapterIds: textIds(item.chapterIds), sceneIds: textIds(item.sceneIds), locationIds: textIds(item.locationIds), eventIds: textIds(item.eventIds), createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0,
    })),
    relationships: (Array.isArray(value.relationships) ? value.relationships : []).map((item) => ({ ...item, fromCharacterId: textValue(item.fromCharacterId), toCharacterId: textValue(item.toCharacterId), kind: ['family', 'friendship', 'romantic', 'rivalry', 'conflict', 'professional', 'custom'].includes(item.kind) ? item.kind : 'custom', customKind: textValue(item.customKind), description: textValue(item.description), direction: textValue(item.direction), createdAt: Number(item.createdAt) || 0 })),
    locations: (Array.isArray(value.locations) ? value.locations : []).map((item) => ({ ...item, name: textValue(item.name), type: textValue(item.type), region: textValue(item.region), city: textValue(item.city), historicalPeriod: textValue(item.historicalPeriod), description: textValue(item.description), atmosphere: textValue(item.atmosphere), climate: textValue(item.climate), architecture: textValue(item.architecture), sounds: textValue(item.sounds), smells: textValue(item.smells), particulars: textValue(item.particulars), storyImportance: textValue(item.storyImportance), notes: textValue(item.notes), isReal: Boolean(item.isReal), archived: Boolean(item.archived), createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0 })),
    scenes: (Array.isArray(value.scenes) ? value.scenes : []).map((item) => ({ ...item, title: textValue(item.title), summary: textValue(item.summary), characterIds: textIds(item.characterIds), storyMoment: textValue(item.storyMoment), objective: textValue(item.objective), conflict: textValue(item.conflict), outcome: textValue(item.outcome), atmosphere: textValue(item.atmosphere), notes: textValue(item.notes), status: ['idea', 'planned', 'writing', 'written', 'review', 'complete'].includes(item.status) ? item.status : 'idea', order: Number(item.order) || 0, archived: Boolean(item.archived), createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0 })),
    events: (Array.isArray(value.events) ? value.events : []).map((item) => ({ ...item, title: textValue(item.title), description: textValue(item.description), date: { kind: ['exact', 'relative', 'period', 'unset'].includes(item.date?.kind) ? item.date.kind : 'unset', value: textValue(item.date?.value), calendar: textValue(item.date?.calendar) }, endDate: item.endDate ? { kind: ['exact', 'relative', 'period', 'unset'].includes(item.endDate.kind) ? item.endDate.kind : 'unset', value: textValue(item.endDate.value), calendar: textValue(item.endDate.calendar) } : undefined, duration: textValue(item.duration), characterIds: textIds(item.characterIds), narrativeImportance: textValue(item.narrativeImportance), notes: textValue(item.notes), chronologicalOrder: Number(item.chronologicalOrder) || 0, narrativeOrder: Number(item.narrativeOrder) || 0, archived: Boolean(item.archived), createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0 })),
    notes: (Array.isArray(value.notes) ? value.notes : []).map((item) => ({ ...item, title: textValue(item.title), body: textValue(item.body), category: ['ideas', 'research', 'dialogue', 'fragments', 'observations', 'questions', 'general', 'custom'].includes(item.category) ? item.category : 'general', customCategory: textValue(item.customCategory), tags: textIds(item.tags), references: Array.isArray(item.references) ? item.references.filter((ref) => ref && typeof ref.id === 'string' && ['character', 'location', 'scene', 'event', 'chapter'].includes(ref.type)) : [], pinned: Boolean(item.pinned), archived: Boolean(item.archived), createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0 })),
    tags: (Array.isArray(value.tags) ? value.tags : []).map((item) => ({ ...item, label: textValue(item.label) })),
    preferences: { ...emptyStory().preferences, ...(value.preferences || {}), listMode: Boolean(value.preferences?.listMode), timelineOrder: value.preferences?.timelineOrder === 'narrative' ? 'narrative' : 'chronological', timelineMode: value.preferences?.timelineMode === 'list' ? 'list' : 'horizontal', timelineZoom: Math.max(1, Math.min(3, Number(value.preferences?.timelineZoom) || 1)) },
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('book-db-open'));
    request.onblocked = () => reject(new Error('book-db-blocked'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('book-db-request'));
  });
}

export async function listBookProjects(includeArchived = false): Promise<SapiraBookProject[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const stored = await requestResult(tx.objectStore(STORE_NAME).getAll() as IDBRequest<SapiraBookProject[]>);
    const projects = stored.map((project) => project.schemaVersion === 1 ? validateBookProject(project) : project);
    return projects.filter((project) => includeArchived || !project.archived).sort((a, b) => b.updatedAt - a.updatedAt);
  } finally { db.close(); }
}

export async function getBookProject(id: string): Promise<SapiraBookProject | null> {
  const db = await openDb();
  try {
    const result = await requestResult(db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id) as IDBRequest<SapiraBookProject | undefined>);
    return result ? result.schemaVersion === 1 ? validateBookProject(result) : result : null;
  } finally { db.close(); }
}

export async function saveBookProject(project: SapiraBookProject, expectedRevision?: number): Promise<SapiraBookProject> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      let saved: SapiraBookProject | null = null;
      let conflict: SapiraBookProject | null = null;
      const get = store.get(project.id);
      get.onsuccess = () => {
        const existing = get.result as SapiraBookProject | undefined;
        if (existing && expectedRevision !== undefined && existing.revision !== expectedRevision) {
          conflict = existing;
          tx.abort();
          return;
        }
        saved = { ...project, schemaVersion: SAPIRA_BOOK_SCHEMA_VERSION, revision: (existing?.revision || 0) + 1, updatedAt: Date.now() };
        store.put(saved);
      };
      tx.oncomplete = () => {
        if (!saved) { reject(new Error('book-save-empty')); return; }
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('sapira-desk-books');
          channel.postMessage({ id: saved.id, revision: saved.revision });
          channel.close();
        }
        resolve(saved);
      };
      tx.onerror = () => conflict ? reject(new BookConflictError(conflict)) : reject(tx.error || new Error('book-save-failed'));
      tx.onabort = () => conflict ? reject(new BookConflictError(conflict)) : reject(tx.error || new Error('book-save-aborted'));
    });
  } finally { db.close(); }
}

export async function deleteBookProject(id: string): Promise<void> {
  const db = await openDb();
  try { await requestResult(db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(id)); }
  finally { db.close(); }
}

export function validateBookProject(input: unknown): SapiraBookProject {
  if (!input || typeof input !== 'object') throw new Error('book-invalid');
  const value = input as Partial<SapiraBookProject>;
  if ((value.schemaVersion !== 1 && value.schemaVersion !== SAPIRA_BOOK_SCHEMA_VERSION) || typeof value.id !== 'string' || value.id.length > 100) throw new Error('book-version');
  if (value.projectKind !== undefined && value.projectKind !== 'literary' && value.projectKind !== 'coloring') {
    throw new Error('book-unknown-project-kind');
  }
  if (typeof value.title !== 'string' || value.title.length > 500 || typeof value.subtitle !== 'string' || typeof value.author !== 'string' || !Array.isArray(value.chapters) || value.chapters.length > 10000) throw new Error('book-invalid');
  if (typeof value.language !== 'string' || value.language.length > 80 || !['novel', 'novella', 'poetry', 'biography', 'children', 'essay', 'education', 'nonfiction', 'free'].includes(value.genre || '')) throw new Error('book-invalid');
  if (value.coverDataUrl && (value.coverDataUrl.length > MAX_IMAGE_BYTES * 1.4 || !/^data:image\/(png|jpeg|webp);base64,/i.test(value.coverDataUrl))) throw new Error('book-image-invalid');
  for (const chapter of value.chapters) {
    if (!chapter || typeof chapter.id !== 'string' || typeof chapter.title !== 'string' || typeof chapter.html !== 'string' || typeof chapter.notes !== 'string' || typeof chapter.summary !== 'string' || !['draft', 'writing', 'review', 'complete'].includes(chapter.status)) throw new Error('book-chapter-invalid');
    if (chapter.html.length > MAX_PROJECT_BYTES || chapter.notes.length > 2_000_000) throw new Error('book-too-large');
  }
  const chapters = value.chapters.map((chapter) => ({ ...chapter, html: sanitizeBookHtml(chapter.html) }));
  const incomingStory = value.story && typeof value.story === 'object' ? value.story as Partial<StoryStudioData> : {};
  for (const collection of Object.values(incomingStory)) if (Array.isArray(collection) && (collection.length > 100_000 || collection.some((entity) => !entity || typeof entity !== 'object' || typeof entity.id !== 'string' || entity.id.length > 160))) throw new Error('book-story-invalid');
  const story = normalizeStoryData(incomingStory);
  for (const image of [
    ...story.characters.map((item) => item.portraitDataUrl),
    ...story.locations.map((item) => item.imageDataUrl),
    ...story.notes.map((item) => item.imageDataUrl),
  ]) if (image && (image.length > MAX_IMAGE_BYTES * 1.4 || !/^data:image\/(png|jpeg|webp);base64,/i.test(image))) throw new Error('book-image-invalid');
  const manuscriptBookmarks = Array.isArray(value.manuscriptBookmarks)
    ? value.manuscriptBookmarks.map((bookmark) => {
      if (!bookmark || typeof bookmark !== 'object' || typeof bookmark.id !== 'string' || bookmark.id.length > 160 || bookmark.projectId !== value.id || typeof bookmark.chapterId !== 'string' || bookmark.chapterId.length > 160 || typeof bookmark.label !== 'string' || bookmark.label.length > 240 || !Number.isSafeInteger(bookmark.position) || bookmark.position < 0 || !Number.isSafeInteger(bookmark.offsetInQuote) || bookmark.offsetInQuote < 0 || typeof bookmark.quote !== 'string' || bookmark.quote.length > 4000 || typeof bookmark.prefix !== 'string' || bookmark.prefix.length > 128 || typeof bookmark.suffix !== 'string' || bookmark.suffix.length > 128 || !Number.isSafeInteger(bookmark.revision) || bookmark.revision < 0 || !Number.isFinite(bookmark.createdAt) || !Number.isFinite(bookmark.updatedAt)) throw new Error('book-bookmark-invalid');
      return { ...bookmark };
    })
    : undefined;
  const writingStudio = validateWritingStudioData(value.writingStudio);
  if (writingStudio?.sessions.some((session) => session.deltas.some((delta) => !chapters.some((chapter) => chapter.id === delta.chapterId)))) throw new Error('book-writing-chapter-reference-invalid');
  let revisionStudio: RevisionStudioData | undefined;
  if (value.revisionStudio !== undefined) {
    const raw = value.revisionStudio as Partial<RevisionStudioData>;
    if (!raw || raw.version !== 1 || !Array.isArray(raw.snapshots) || raw.snapshots.length > 10000 || !['auto', 'ro', 'it', 'en', 'off'].includes(raw.proofingLanguage || 'auto')) throw new Error('book-revisions-invalid');
    const seen = new Set<string>();
    revisionStudio = { version: 1, proofingLanguage: raw.proofingLanguage || 'auto', snapshots: raw.snapshots.map((snapshot) => {
      if (!snapshot || typeof snapshot !== 'object' || typeof snapshot.id !== 'string' || snapshot.id.length > 160 || seen.has(snapshot.id) || snapshot.projectId !== value.id || typeof snapshot.chapterId !== 'string' || !chapters.some((chapter) => chapter.id === snapshot.chapterId) || !Number.isSafeInteger(snapshot.sourceRevision) || snapshot.sourceRevision < 0 || !Number.isFinite(snapshot.createdAt) || typeof snapshot.label !== 'string' || snapshot.label.length > 240 || typeof snapshot.note !== 'string' || snapshot.note.length > 4000 || !['manual', 'safety'].includes(snapshot.kind) || !snapshot.chapter || snapshot.chapter.id !== snapshot.chapterId || typeof snapshot.chapter.title !== 'string' || typeof snapshot.chapter.html !== 'string' || typeof snapshot.chapter.summary !== 'string' || typeof snapshot.chapter.notes !== 'string' || !['draft', 'writing', 'review', 'complete'].includes(snapshot.chapter.status)) throw new Error('book-revision-invalid');
      seen.add(snapshot.id);
      return { ...snapshot, chapter: { ...snapshot.chapter, html: sanitizeBookHtml(snapshot.chapter.html) } };
    }) };
  }
  const publicationDesign = value.publicationDesign === undefined ? undefined : validatePublicationDesign(value.publicationDesign);
  const coverDesign = value.coverDesign === undefined ? undefined : validateCoverDesign(value.coverDesign);
  let coverAssets: Record<string, string> | undefined;
  if (value.coverAssets !== undefined) {
    if (!value.coverAssets || typeof value.coverAssets !== 'object' || Array.isArray(value.coverAssets) || Object.keys(value.coverAssets).length > 300) throw new Error('book-cover-assets-invalid');
    coverAssets = {};
    for (const [assetId, dataUrl] of Object.entries(value.coverAssets)) {
      if (!/^[\w-]{1,160}$/.test(assetId) || typeof dataUrl !== 'string' || dataUrl.length > MAX_IMAGE_BYTES * 1.4 || !/^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl)) throw new Error('book-cover-asset-invalid');
      coverAssets[assetId] = dataUrl;
    }
    for (const layer of coverDesign?.layers || []) if (layer.kind === 'image' && layer.imageAssetId !== '__legacy__' && !coverAssets[layer.imageAssetId || '']) throw new Error('book-cover-asset-reference-invalid');
  }
  const rawPageLayout = value.pageLayout === undefined ? undefined : validatePageLayout(value.pageLayout);
  const pageLayout = rawPageLayout ? { ...rawPageLayout, sections: rawPageLayout.sections.map((section) => ({ ...section, html: sanitizeBookHtml(section.html) })) } : undefined;
  const coloringStudio = value.coloringStudio === undefined ? undefined : validateColoringStudioData(value.coloringStudio);
  const normalized = { ...value, schemaVersion: SAPIRA_BOOK_SCHEMA_VERSION, story, chapters, ...(manuscriptBookmarks ? { manuscriptBookmarks } : {}), ...(writingStudio ? { writingStudio } : {}), ...(revisionStudio ? { revisionStudio } : {}) } as SapiraBookProject;
  if (publicationDesign) normalized.publicationDesign = publicationDesign;
  if (coverDesign) normalized.coverDesign = coverDesign;
  if (coverAssets) normalized.coverAssets = coverAssets;
  if (pageLayout) normalized.pageLayout = pageLayout;
  if (coloringStudio) normalized.coloringStudio = coloringStudio;
  const serializedSize = new TextEncoder().encode(JSON.stringify(normalized)).byteLength;
  if (serializedSize > MAX_PROJECT_BYTES) throw new Error('book-too-large');
  return normalized;
}

export function sanitizeBookHtml(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  template.content.querySelectorAll('script,style,iframe,object,embed,link,meta,form,svg,math,audio,video,source,track').forEach((node) => node.remove());
  const allowedStyles = new Set(['font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'text-decoration', 'text-align', 'text-indent', 'line-height', 'letter-spacing', 'word-spacing', 'color', 'background-color', 'margin', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom', 'padding', 'padding-left', 'padding-right', 'padding-top', 'padding-bottom', 'vertical-align', 'white-space', 'width', 'max-width', 'height', 'display', 'border-radius']);
  template.content.querySelectorAll<HTMLElement>('*').forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (name.startsWith('on') || name === 'srcdoc' || name === 'srcset' || name === 'ping' || name === 'formaction' || name === 'action' || name === 'background') element.removeAttribute(attribute.name);
      else if (name === 'href' && (/^(?:javascript|vbscript|file|data):/i.test(value) || /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^(?:https?|mailto):/i.test(value))) element.removeAttribute(attribute.name);
      else if (name === 'target' && value.toLowerCase() === '_blank') element.setAttribute('rel', 'noopener noreferrer');
      else if (name === 'src' && (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(value) || value.length > MAX_IMAGE_BYTES * 1.4)) element.removeAttribute(attribute.name);
      else if (name === 'xlink:href') element.removeAttribute(attribute.name);
      else if (name === 'style') {
        const parsed = document.createElement('span'); parsed.style.cssText = value;
        const safe: Array<[string, string]> = [];
        for (let index = 0; index < parsed.style.length; index++) {
          const property = parsed.style.item(index).toLowerCase();
          const styleValue = parsed.style.getPropertyValue(property).trim();
          if (allowedStyles.has(property) && !/(?:url\s*\(|expression\s*\(|behavior\s*:|@import|\bvar\s*\()/i.test(styleValue)) safe.push([property, styleValue]);
        }
        element.removeAttribute(attribute.name);
        for (const [property, styleValue] of safe) element.style.setProperty(property, styleValue);
        if (!safe.length) element.removeAttribute('style');
      }
    }
  });
  return template.innerHTML;
}

export async function importBookProject(file: File): Promise<SapiraBookProject> {
  if (file.size < 2 || file.size > MAX_PROJECT_BYTES) throw new Error('book-file-size');
  const project = validateBookProject(JSON.parse(await file.text()));
  const existing = await getBookProject(project.id);
  if (existing) throw new Error('book-already-exists');
  const id = crypto.randomUUID();
  return saveBookProject({ ...project, id, revision: 0, createdAt: Date.now(), updatedAt: Date.now(), manuscriptBookmarks: project.manuscriptBookmarks?.map((bookmark) => ({ ...bookmark, projectId: id })), revisionStudio: project.revisionStudio ? { ...project.revisionStudio, snapshots: project.revisionStudio.snapshots.map((snapshot) => ({ ...snapshot, projectId: id })) } : undefined, writingStudio: project.writingStudio ? { ...project.writingStudio, sessions: project.writingStudio.sessions.map((session) => ({ ...session, status: session.status === 'running' ? 'interrupted' : session.status })) } : undefined });
}

export async function exportBookProject(project: SapiraBookProject): Promise<Blob> {
  const checked = validateBookProject(project);
  return new Blob([JSON.stringify(checked, null, 2)], { type: 'application/vnd.sapira.book+json' });
}

export function countBookWords(html: string): number {
  const text = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return text ? text.split(/\s+/u).filter(Boolean).length : 0;
}

export function countBookCharacters(html: string): number {
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').length;
}

export function isColoringProject(project: Pick<SapiraBookProject, 'projectKind'> | null | undefined): boolean {
  return project?.projectKind === 'coloring';
}

export function makeBookProject(
  input: Pick<SapiraBookProject, 'title' | 'subtitle' | 'author' | 'genre' | 'language' | 'targetWords' | 'coverDataUrl'> & {
    projectKind?: BookProjectKind;
    publicationDesign?: PublicationDesign;
  },
): SapiraBookProject {
  const now = Date.now();
  if (input.projectKind === 'coloring') {
    return {
      ...input,
      projectKind: 'coloring',
      id: crypto.randomUUID(),
      schemaVersion: SAPIRA_BOOK_SCHEMA_VERSION,
      revision: 0,
      story: emptyStory(),
      chapters: [],
      publicationDesign: input.publicationDesign || makeDefaultColoringDesign('a4', 'portrait'),
      coloringStudio: emptyColoringStudioData(),
      archived: false,
      createdAt: now,
      updatedAt: now,
      lastChapterId: '',
    };
  }
  const chapterId = crypto.randomUUID();
  return { ...input, id: crypto.randomUUID(), schemaVersion: SAPIRA_BOOK_SCHEMA_VERSION, revision: 0, story: emptyStory(), chapters: [{ id: chapterId, title: 'Chapter 1', html: '<p><br></p>', summary: '', notes: '', status: 'draft', updatedAt: now }], archived: false, createdAt: now, updatedAt: now, lastChapterId: chapterId };
}

/** Makes an isolated project copy while preserving every internal relationship. */
export function duplicateBookProject(project: SapiraBookProject, title: string): SapiraBookProject {
  type EntityType = 'chapter' | 'character' | 'relationship' | 'location' | 'scene' | 'event' | 'note' | 'tag';
  const maps: Record<EntityType, Map<string, string>> = { chapter: new Map(), character: new Map(), relationship: new Map(), location: new Map(), scene: new Map(), event: new Map(), note: new Map(), tag: new Map() };
  const register = (kind: EntityType, value: string) => { if (!maps[kind].has(value)) maps[kind].set(value, crypto.randomUUID()); };
  const mapped = (kind: EntityType, value: string) => maps[kind].get(value) || value;
  const remap = (kind: EntityType, ids: string[]) => ids.map((value) => mapped(kind, value));
  project.chapters.forEach((item) => register('chapter', item.id));
  project.story.characters.forEach((item) => register('character', item.id));
  project.story.relationships.forEach((item) => register('relationship', item.id));
  project.story.locations.forEach((item) => register('location', item.id));
  project.story.scenes.forEach((item) => register('scene', item.id));
  project.story.events.forEach((item) => register('event', item.id));
  project.story.notes.forEach((item) => register('note', item.id));
  project.story.tags.forEach((item) => register('tag', item.id));
  const idOrUndefined = (kind: EntityType, value?: string) => value ? mapped(kind, value) : undefined;
  const chapters = project.chapters.map((item) => ({ ...item, id: mapped('chapter', item.id), parentId: idOrUndefined('chapter', item.parentId) }));
  const story: StoryStudioData = {
    ...project.story,
    characters: project.story.characters.map((item) => ({ ...item, id: mapped('character', item.id), chapterIds: remap('chapter', item.chapterIds), sceneIds: remap('scene', item.sceneIds), locationIds: remap('location', item.locationIds), eventIds: remap('event', item.eventIds) })),
    relationships: project.story.relationships.map((item) => ({ ...item, id: mapped('relationship', item.id), fromCharacterId: mapped('character', item.fromCharacterId), toCharacterId: mapped('character', item.toCharacterId) })),
    locations: project.story.locations.map((item) => ({ ...item, id: mapped('location', item.id), parentId: idOrUndefined('location', item.parentId) })),
    scenes: project.story.scenes.map((item) => ({ ...item, id: mapped('scene', item.id), chapterId: idOrUndefined('chapter', item.chapterId), locationId: idOrUndefined('location', item.locationId), characterIds: remap('character', item.characterIds), povCharacterId: idOrUndefined('character', item.povCharacterId) })),
    events: project.story.events.map((item) => ({ ...item, id: mapped('event', item.id), characterIds: remap('character', item.characterIds), locationId: idOrUndefined('location', item.locationId), sceneId: idOrUndefined('scene', item.sceneId), chapterId: idOrUndefined('chapter', item.chapterId) })),
    notes: project.story.notes.map((item) => ({ ...item, id: mapped('note', item.id), tags: remap('tag', item.tags), references: item.references.map((reference) => ({ ...reference, id: mapped(reference.type === 'character' ? 'character' : reference.type === 'location' ? 'location' : reference.type === 'scene' ? 'scene' : reference.type === 'event' ? 'event' : 'chapter', reference.id) })) })),
    tags: project.story.tags.map((item) => ({ ...item, id: mapped('tag', item.id) })),
  };
  const id = crypto.randomUUID();
  let coloringStudio: ColoringStudioData | undefined;
  if (project.coloringStudio) {
    // Remap forward as well as backward page links within the new project only.
    const data = structuredClone(project.coloringStudio);
    const pageIds = new Map(data.pages?.map(page => [page.id, crypto.randomUUID()] as const));
    const pageRef = (ref?: string | null) => ref ? pageIds.get(ref) ?? null : ref;
    for (const chapter of data.chapters ?? []) {
      if (chapter.openingPageId) chapter.openingPageId = pageRef(chapter.openingPageId);
      if (chapter.anchorAfterPageId) chapter.anchorAfterPageId = pageRef(chapter.anchorAfterPageId);
    }
    const colMap = new Map<string, string>();
    const matMap = new Map<string, string>();
    const collections = data.collections.map((c) => {
      const nextId = crypto.randomUUID();
      colMap.set(c.id, nextId);
      return { ...c, id: nextId };
    });
    const materials = data.materials.map((m) => {
      const nextId = crypto.randomUUID();
      matMap.set(m.id, nextId);
      return {
        ...m,
        id: nextId,
        collectionId: m.collectionId ? (colMap.get(m.collectionId) || null) : null,
      };
    });
    const pages = data.pages?.map((p) => ({
      ...p,
      id: pageIds.get(p.id)!,
      ...(p.associatedPageId ? { associatedPageId: pageRef(p.associatedPageId) } : {}),
      materialId: p.materialId ? (matMap.get(p.materialId) || null) : null,
    }));
    coloringStudio = {
      ...data,
      collections,
      materials,
      ...(pages ? { pages } : {}),
      importIssues: data.importIssues.map((i) => ({ ...i, id: crypto.randomUUID() })),
    };
  }
  return { ...project, id, schemaVersion: SAPIRA_BOOK_SCHEMA_VERSION, revision: 0, title, createdAt: Date.now(), updatedAt: Date.now(), chapters, story, ...(coloringStudio ? { coloringStudio } : {}), manuscriptBookmarks: project.manuscriptBookmarks?.map((bookmark) => ({ ...bookmark, id: crypto.randomUUID(), projectId: id, chapterId: mapped('chapter', bookmark.chapterId) })), revisionStudio: project.revisionStudio ? { ...project.revisionStudio, snapshots: project.revisionStudio.snapshots.map((snapshot) => ({ ...snapshot, id: crypto.randomUUID(), projectId: id, chapterId: mapped('chapter', snapshot.chapterId), chapter: { ...snapshot.chapter, id: mapped('chapter', snapshot.chapterId) } })) } : undefined, writingStudio: project.writingStudio ? { ...project.writingStudio, sessions: project.writingStudio.sessions.map((session) => ({ ...session, id: crypto.randomUUID(), status: session.status === 'running' ? 'interrupted' : session.status, deltas: session.deltas.map((delta) => ({ ...delta, id: crypto.randomUUID(), chapterId: mapped('chapter', delta.chapterId) })) })) } : undefined, lastChapterId: idOrUndefined('chapter', project.lastChapterId) || chapters[0]?.id || '' };
}
