import {
  validatePresentationDeck,
  type PresentationDeck,
  type PresentationDeckSummary,
} from './presentationModel';

const IDB_NAME = 'sapira-presentations-v1';
const STORE_DECKS = 'decks';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DECKS)) {
        db.createObjectStore(STORE_DECKS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function listPresentationDecks(): Promise<PresentationDeckSummary[]> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DECKS, 'readonly');
    const req = tx.objectStore(STORE_DECKS).getAll();
    req.onsuccess = () => {
      const rows: PresentationDeckSummary[] = [];
      for (const raw of req.result || []) {
        try {
          const deck = validatePresentationDeck(raw);
          rows.push({
            id: deck.id,
            title: deck.title,
            author: deck.author,
            aspectRatio: deck.aspectRatio,
            themeId: deck.themeId,
            slideCount: deck.slides.length,
            revision: deck.revision,
            updatedAt: deck.updatedAt,
            firstSlide: deck.slides[0],
            assets: deck.assets,
          });
        } catch {
          // Skip malformed entries safely without crashing the library
        }
      }
      rows.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function loadPresentationDeck(deckId: string): Promise<PresentationDeck> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DECKS, 'readonly');
    const req = tx.objectStore(STORE_DECKS).get(deckId);
    req.onsuccess = () => {
      if (!req.result) reject(new Error('presentation-not-found'));
      else resolve(validatePresentationDeck(req.result));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function savePresentationDeck(deck: PresentationDeck): Promise<{ sha256: string }> {
  const validated = validatePresentationDeck(deck);
  const sha256 = await sha256Hex(JSON.stringify(validated));
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_DECKS, 'readwrite');
    tx.objectStore(STORE_DECKS).put(validated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return { sha256 };
}

export async function deletePresentationDeck(deckId: string): Promise<void> {
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_DECKS, 'readwrite');
    tx.objectStore(STORE_DECKS).delete(deckId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function duplicatePresentationDeck(deckId: string, suffix = '(Copy)'): Promise<PresentationDeck> {
  const src = await loadPresentationDeck(deckId);
  const now = Date.now();
  const copy: PresentationDeck = {
    ...src,
    id: `deck_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    title: `${src.title} ${suffix}`.trim(),
    revision: 1,
    createdAt: now,
    updatedAt: now,
    slides: src.slides.map((s) => ({
      ...s,
      id: `slide_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      elements: s.elements.map((e) => ({
        ...e,
        id: `el_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      })),
    })),
  };
  await savePresentationDeck(copy);
  return copy;
}

export { exportDeckAsSpdeckJson, parseSpdeckJson } from './presentationModel';
