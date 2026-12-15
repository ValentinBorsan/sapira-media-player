// Sapira Desktop Plugin: Presentation Font Loader & Missing-Font Detector (IndexedDB persisted)

const DB_NAME = 'sapira-custom-fonts-v1';
const STORE_NAME = 'fonts';

export interface StoredCustomFont {
  id: string;
  family: string;
  fileName: string;
  data: ArrayBuffer;
  addedAt: number;
}

const loadedCustomFamilies = new Set<string>();
const loadedFontFaces = new Map<string, FontFace>();

function openFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function inferFontFamilyFromFile(fileName: string): string {
  const base = fileName.replace(/\.(ttf|otf|woff2?|ttc)$/i, '');
  return base
    .replace(/[-_](Regular|Bold|Italic|Light|Medium|SemiBold|ExtraBold|Black|Thin|Book|VariableFont.*|Static)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim() || 'CustomFont';
}

/**
 * Reliable check whether a font family is actually available on the system or loaded via FontFace.
 */
export function isFontAvailable(family: string): boolean {
  const clean = family.trim();
  if (!clean) return true;
  if (loadedCustomFamilies.has(clean.toLowerCase())) return true;

  // Generic CSS families are always available
  if (/^(sans-serif|serif|monospace|cursive|fantasy|system-ui)$/i.test(clean)) return true;

  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return true;
    const probe = 'mmmmmmmmmmlliWMQ0123456789@#%&';
    const size = '48px';

    ctx.font = `${size} monospace`;
    const baseMono = ctx.measureText(probe).width;
    ctx.font = `${size} "${clean}", monospace`;
    const testMono = ctx.measureText(probe).width;
    if (Math.abs(testMono - baseMono) > 0.5) return true;

    ctx.font = `${size} sans-serif`;
    const baseSans = ctx.measureText(probe).width;
    ctx.font = `${size} "${clean}", sans-serif`;
    const testSans = ctx.measureText(probe).width;
    if (Math.abs(testSans - baseSans) > 0.5) return true;

    ctx.font = `${size} serif`;
    const baseSerif = ctx.measureText(probe).width;
    ctx.font = `${size} "${clean}", serif`;
    const testSerif = ctx.measureText(probe).width;
    if (Math.abs(testSerif - baseSerif) > 0.5) return true;

    return false;
  } catch {
    return true;
  }
}

export function detectMissingFonts(families: string[]): string[] {
  return families.filter((f) => !isFontAvailable(f));
}

async function registerFontFace(rec: StoredCustomFont): Promise<void> {
  const copy = rec.data.slice(0);
  const face = new FontFace(rec.family, copy);
  await face.load();
  document.fonts.add(face);
  loadedFontFaces.set(rec.id, face);
  loadedCustomFamilies.add(rec.family.toLowerCase());
}

export async function listStoredCustomFonts(): Promise<StoredCustomFont[]> {
  try {
    const db = await openFontDb();
    return await new Promise<StoredCustomFont[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredCustomFont[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function hydrateStoredCustomFonts(): Promise<StoredCustomFont[]> {
  const list = await listStoredCustomFonts();
  for (const rec of list) {
    if (!loadedFontFaces.has(rec.id)) {
      try {
        await registerFontFace(rec);
      } catch {
        // Ignore corrupted font entry
      }
    }
  }
  return list;
}

export async function installCustomFontFile(
  file: File,
  overrideFamily?: string
): Promise<StoredCustomFont> {
  const data = await file.arrayBuffer();
  const family = (overrideFamily || inferFontFamilyFromFile(file.name))
    .replace(/["'\\;{}()<>]/g, '')
    .trim()
    .slice(0, 80) || 'CustomFont';
  const rec: StoredCustomFont = {
    id: `font_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    family,
    fileName: file.name,
    data,
    addedAt: Date.now(),
  };

  // Validate & load immediately via FontFace API
  await registerFontFace(rec);

  try {
    const db = await openFontDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Still works in current session even if IDB fails
  }
  return rec;
}

export async function removeCustomFont(id: string): Promise<void> {
  const face = loadedFontFaces.get(id);
  if (face) {
    try {
      document.fonts.delete(face);
    } catch {
      // ignore
    }
    loadedFontFaces.delete(id);
  }
  try {
    const db = await openFontDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  // Rebuild loadedCustomFamilies set
  loadedCustomFamilies.clear();
  for (const f of loadedFontFaces.values()) {
    loadedCustomFamilies.add(f.family.replace(/^["']|["']$/g, '').toLowerCase());
  }
}
