import type { MediaKind } from '../types/media';

export type LibraryKind = MediaKind | 'pdf';
export type LibraryFilter =
  | 'all'
  | 'audio'
  | 'video'
  | 'image'
  | 'favorite'
  | 'recent'
  | 'continue'
  | 'playlists'
  | 'pdf';
export type LibrarySort = 'manual' | 'title' | 'artist' | 'album' | 'newest' | 'genre' | 'year';

export interface LibraryRecord {
  key: string;
  path: string;
  name: string;
  ext: string;
  size: number;
  kind: LibraryKind;
  title: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: string;
  added: number;
  favorite: boolean;
  lastPlayed: number;
}

export interface LibraryFolder {
  path: string;
  name: string;
}

export interface LibraryState {
  records: LibraryRecord[];
  order: string[];
  folders: LibraryFolder[];
}

const DB_NAME = 'sapira-desktop-library-v1';
const DB_VERSION = 1;
const STORE_MEDIA = 'media';
const STORE_ORDERING = 'ordering';
const ORDER_KEY = 'keys';

let dbPromise: Promise<IDBDatabase> | null = null;
let diskCache: LibraryState | null = null;
let diskLoadPromise: Promise<LibraryState> | null = null;

function openLibraryDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      if (event.oldVersion < 1) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'key' });
        db.createObjectStore(STORE_ORDERING);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open library database'));
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('Library database blocked'));
    };
  });
  return dbPromise;
}

function runTx<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  stores: string[],
  operation: (primary: IDBObjectStore, tx: IDBTransaction) => IDBRequest<T> | void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let resultRequest: IDBRequest<T> | void;
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    tx.onerror = () => reject(tx.error || new Error('Transaction error'));
    try {
      resultRequest = operation(tx.objectStore(stores[0]), tx);
      tx.oncomplete = () => resolve((resultRequest ? resultRequest.result : undefined) as T);
    } catch (err) {
      try {
        tx.abort();
      } catch {
        // Ignore
      }
      reject(err);
    }
  });
}

async function readIndexedDbState(): Promise<LibraryState> {
  try {
    const db = await openLibraryDb();
    const [records, order] = await Promise.all([
      runTx<LibraryRecord[]>(db, 'readonly', [STORE_MEDIA], (store) => store.getAll()),
      runTx<string[] | undefined>(db, 'readonly', [STORE_ORDERING], (store) => store.get(ORDER_KEY)),
    ]);
    return {
      records: Array.isArray(records) ? records : [],
      order: Array.isArray(order) ? order : [],
      folders: [],
    };
  } catch {
    return { records: [], order: [], folders: [] };
  }
}

async function persistDiskState(state: LibraryState): Promise<void> {
  diskCache = state;
  if (window.sapira?.saveLibrary) {
    await window.sapira.saveLibrary(state);
  }
}

export function cleanLibraryTitle(rawName: string): string {
  const withoutExt = rawName.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || rawName;
}

export function orderLibraryRecords(records: LibraryRecord[], keys: string[]): LibraryRecord[] {
  const rank = new Map(keys.map((key, index) => [key, index]));
  return [...records].sort(
    (a, b) =>
      (rank.get(a.key) ?? Infinity) - (rank.get(b.key) ?? Infinity) ||
      (a.added || 0) - (b.added || 0) ||
      a.key.localeCompare(b.key)
  );
}

function normalizeSearchText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function filterLibraryRecords(
  records: LibraryRecord[],
  order: string[],
  query: string,
  filter: LibraryFilter,
  sort: LibrarySort,
  getPosition: (record: LibraryRecord) => number
): LibraryRecord[] {
  const ordered = orderLibraryRecords(records, order);
  const words = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);

  const filtered = ordered.filter((r) => {
    const matchesType =
      filter === 'all' ||
      filter === r.kind ||
      (filter === 'favorite' && r.favorite) ||
      (filter === 'recent' && r.lastPlayed > 0) ||
      (filter === 'continue' && r.kind === 'video' && getPosition(r) > 0);
    if (!matchesType) return false;
    if (words.length === 0) return true;
    const haystack = normalizeSearchText(
      [r.title, r.name, r.artist, r.album, r.genre, r.year, r.ext].filter(Boolean).join(' ')
    );
    return words.every((w) => haystack.includes(w));
  });

  if (filter === 'recent') {
    return filtered.sort((a, b) => b.lastPlayed - a.lastPlayed);
  }
  if (sort === 'manual') {
    return filtered;
  }
  if (sort === 'newest') {
    return filtered.sort((a, b) => b.added - a.added);
  }
  return filtered.sort(
    (a, b) =>
      String(a[sort] || '').localeCompare(String(b[sort] || ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      }) ||
      String(a.title).localeCompare(String(b.title), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
  );
}

export async function loadLibraryState(): Promise<LibraryState> {
  if (window.sapira?.loadLibrary) {
    if (diskCache) return diskCache;
    if (!diskLoadPromise) {
      diskLoadPromise = (async () => {
        const raw = await window.sapira!.loadLibrary();
        let state: LibraryState = {
          records: Array.isArray(raw.records) ? (raw.records as LibraryRecord[]) : [],
          order: Array.isArray(raw.order) ? raw.order : [],
          folders: Array.isArray(raw.folders) ? raw.folders : [],
        };
        // One-time migration from IndexedDB if disk store is empty
        if (state.records.length === 0) {
          const legacy = await readIndexedDbState();
          if (legacy.records.length > 0) {
            state = { ...legacy, folders: state.folders };
            await window.sapira!.saveLibrary(state);
          }
        }
        diskCache = state;
        return state;
      })().finally(() => {
        diskLoadPromise = null;
      });
    }
    return diskLoadPromise;
  }
  return readIndexedDbState();
}

export async function saveLibraryRecord(record: LibraryRecord): Promise<void> {
  if (window.sapira?.saveLibrary) {
    const state = await loadLibraryState();
    const exists = state.records.some((r) => r.key === record.key);
    const nextRecords = exists
      ? state.records.map((r) => (r.key === record.key ? record : r))
      : [...state.records, record];
    await persistDiskState({ ...state, records: nextRecords });
    return;
  }
  const db = await openLibraryDb();
  await runTx(db, 'readwrite', [STORE_MEDIA], (store) => store.put(record));
}

export async function upsertLibraryRecords(records: LibraryRecord[]): Promise<void> {
  if (records.length === 0) return;
  if (window.sapira?.saveLibrary) {
    const state = await loadLibraryState();
    const map = new Map(state.records.map((r) => [r.key, r]));
    for (const rec of records) {
      map.set(rec.key, rec);
    }
    await persistDiskState({ ...state, records: [...map.values()] });
    return;
  }
  const db = await openLibraryDb();
  await runTx(db, 'readwrite', [STORE_MEDIA], (store) => {
    for (const rec of records) {
      store.put(rec);
    }
  });
}

export async function saveLibraryOrder(keys: string[]): Promise<void> {
  if (window.sapira?.saveLibrary) {
    const state = await loadLibraryState();
    await persistDiskState({ ...state, order: keys });
    return;
  }
  const db = await openLibraryDb();
  await runTx(db, 'readwrite', [STORE_ORDERING], (store) => store.put(keys, ORDER_KEY));
}

export async function addLibraryFolder(folder: LibraryFolder): Promise<LibraryFolder[]> {
  const state = await loadLibraryState();
  const exists = state.folders.some((f) => f.path === folder.path);
  const nextFolders = exists ? state.folders : [...state.folders, folder];
  if (window.sapira?.saveLibrary) {
    await persistDiskState({ ...state, folders: nextFolders });
  }
  return nextFolders;
}

export async function removeLibraryFolder(folderPath: string): Promise<LibraryFolder[]> {
  const state = await loadLibraryState();
  const nextFolders = state.folders.filter((f) => f.path !== folderPath);
  if (window.sapira?.saveLibrary) {
    await persistDiskState({ ...state, folders: nextFolders });
  }
  return nextFolders;
}

export async function deleteLibraryRecord(key: string): Promise<string[]> {
  let nextOrder: string[] = [];
  if (window.sapira?.saveLibrary) {
    const state = await loadLibraryState();
    nextOrder = state.order.filter((id) => id !== key);
    const nextRecords = state.records.filter((r) => r.key !== key);
    await persistDiskState({ ...state, records: nextRecords, order: nextOrder });
  } else {
    const db = await openLibraryDb();
    await runTx(db, 'readwrite', [STORE_MEDIA, STORE_ORDERING], (media, tx) => {
      const ordering = tx.objectStore(STORE_ORDERING);
      const req = ordering.get(ORDER_KEY);
      req.onsuccess = () => {
        nextOrder = ((req.result as string[] | undefined) || []).filter((id) => id !== key);
        ordering.put(nextOrder, ORDER_KEY);
      };
      return media.delete(key);
    });
  }
  try {
    localStorage.removeItem(`sapira.desktop.pdf.page:${key}`);
  } catch {
    // Ignore
  }
  return nextOrder;
}

export async function markLibraryPlayed(key: string): Promise<LibraryRecord | null> {
  if (!key) return null;
  try {
    if (window.sapira?.saveLibrary) {
      const state = await loadLibraryState();
      const existing = state.records.find((r) => r.key === key);
      if (!existing) return null;
      const now = Date.now();
      if (now - (existing.lastPlayed || 0) < 10000) return null;
      const updated: LibraryRecord = { ...existing, lastPlayed: now };
      const nextRecords = state.records.map((r) => (r.key === key ? updated : r));
      await persistDiskState({ ...state, records: nextRecords });
      return updated;
    }
    const db = await openLibraryDb();
    let updated: LibraryRecord | null = null;
    await runTx(db, 'readwrite', [STORE_MEDIA], (store) => {
      const req = store.get(key);
      req.onsuccess = () => {
        const existing = req.result as LibraryRecord | undefined;
        if (!existing) return;
        const now = Date.now();
        if (now - (existing.lastPlayed || 0) < 10000) return;
        updated = { ...existing, lastPlayed: now };
        store.put(updated);
      };
      return req;
    });
    return updated;
  } catch {
    return null;
  }
}
