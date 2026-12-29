import { validateScanSession, type ScanSession, type ScanSessionSummary } from './scanModel';

const IDB_NAME = 'sapira-scan-studio-v1';
const STORE_SESSIONS = 'sessions';
const STORE_ASSETS = 'assets';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_ASSETS)) db.createObjectStore(STORE_ASSETS, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function listScanSessions(): Promise<ScanSessionSummary[]> {
  if (window.sapira?.scanListSessions) {
    return window.sapira.scanListSessions();
  }
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readonly');
    const req = tx.objectStore(STORE_SESSIONS).getAll();
    req.onsuccess = () => {
      const rows = (req.result as ScanSession[])
        .map((s) => ({ id: s.id, title: s.title, revision: s.revision, pageCount: s.orderedPageIds.length, updatedAt: s.updatedAt }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function loadScanSession(sessionId: string): Promise<ScanSession> {
  if (window.sapira?.scanLoadSession) {
    const raw = await window.sapira.scanLoadSession(sessionId);
    return validateScanSession(JSON.parse(raw));
  }
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readonly');
    const req = tx.objectStore(STORE_SESSIONS).get(sessionId);
    req.onsuccess = () => {
      if (!req.result) reject(new Error('scan-session-not-found'));
      else resolve(validateScanSession(req.result));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveScanSession(session: ScanSession): Promise<{ sha256: string }> {
  const validated = validateScanSession(session);
  const json = JSON.stringify(validated);
  const bytes = new TextEncoder().encode(json);
  const hash = await sha256Hex(bytes);
  if (window.sapira?.scanSaveSession) {
    const res = await window.sapira.scanSaveSession({ sessionId: validated.id, json, expectedSha256: hash });
    if (res.sha256 !== hash) throw new Error('scan-session-checksum-mismatch');
    return { sha256: res.sha256 };
  }
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readwrite');
    tx.objectStore(STORE_SESSIONS).put(validated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return { sha256: hash };
}

export async function deleteScanSession(sessionId: string): Promise<void> {
  if (window.sapira?.scanDeleteSession) {
    await window.sapira.scanDeleteSession(sessionId);
    return;
  }
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_SESSIONS, STORE_ASSETS], 'readwrite');
    tx.objectStore(STORE_SESSIONS).delete(sessionId);
    const cursorReq = tx.objectStore(STORE_ASSETS).openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        if (typeof cursor.key === 'string' && cursor.key.startsWith(`${sessionId}:`)) cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveScanAssetBytes(sessionId: string, assetId: string, bytes: Uint8Array): Promise<{ sha256: string; byteLength: number }> {
  const hash = await sha256Hex(bytes);
  if (window.sapira?.scanSaveAsset) {
    const res = await window.sapira.scanSaveAsset({ sessionId, assetId, data: bytes });
    if (res.sha256 !== hash || res.byteLength !== bytes.byteLength) throw new Error('scan-asset-integrity-mismatch');
    return res;
  }
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put({ key: `${sessionId}:${assetId}`, bytes: new Uint8Array(bytes) });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return { sha256: hash, byteLength: bytes.byteLength };
}

export async function readScanAssetBytes(sessionId: string, assetId: string): Promise<Uint8Array> {
  if (window.sapira?.scanReadAsset) {
    const raw = await window.sapira.scanReadAsset({ sessionId, assetId });
    return raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  }
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const req = tx.objectStore(STORE_ASSETS).get(`${sessionId}:${assetId}`);
    req.onsuccess = () => {
      if (!req.result?.bytes) reject(new Error('scan-asset-not-found'));
      else resolve(new Uint8Array(req.result.bytes));
    };
    req.onerror = () => reject(req.error);
  });
}
