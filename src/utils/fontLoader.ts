// Sapira Desktop Plugin: Presentation Font Loader & Missing-Font Detector (IndexedDB persisted)

const DB_NAME = 'sapira-custom-fonts-v1';
const STORE_NAME = 'fonts';

export interface StoredCustomFont {
  id: string;
  family: string;
  fileName: string;
  fullName?: string;
  postScriptName?: string;
  style?: string;
  weight?: number;
  format?: 'ttf' | 'otf' | 'woff' | 'woff2';
  axes?: Array<{ tag: string; min: number; default: number; max: number }>;
  sha256?: string;
  data: ArrayBuffer;
  addedAt: number;
}

export interface FontMetadata {
  family: string;
  fullName: string;
  postScriptName: string;
  style: string;
  weight: number;
  format: StoredCustomFont['format'];
  axes: Array<{ tag: string; min: number; default: number; max: number }>;
}

const MAX_FONT_BYTES = 25 * 1024 * 1024;
const MIN_FONT_BYTES = 512;

const loadedCustomFamilies = new Set<string>();
const loadedFontFaces = new Map<string, FontFace>();
const fontAvailabilityCache = new Map<string, boolean>();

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
  const inferred = base
    .replace(/[-_](latin(?:[-_]?ext)?|ext|wght|variable(?:font.*)?|regular|bold|italic|light|medium|semibold|extrabold|black|thin|book|static)(?:[-_].*)?$/i, '')
    .replace(/[-_](Regular|Bold|Italic|Light|Medium|SemiBold|ExtraBold|Black|Thin|Book|VariableFont.*|Static)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return inferred ? inferred.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()) : 'CustomFont';
}

function fixed16(view: DataView, offset: number): number {
  return view.getInt32(offset, false) / 65536;
}

function decodeName(bytes: Uint8Array, platform: number): string {
  try {
    if (platform === 0 || platform === 3) {
      let out = '';
      for (let i = 0; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
      return out.replace(/\0/g, '').trim();
    }
    return new TextDecoder('macintosh').decode(bytes).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

/** Reads bounded SFNT name and fvar tables; FontFace performs final format validation. */
export async function readFontMetadata(data: ArrayBuffer, fileName: string): Promise<FontMetadata> {
  const bytes = new Uint8Array(data);
  if (bytes.length < MIN_FONT_BYTES || bytes.length > MAX_FONT_BYTES) throw new Error('font-size');
  const view = new DataView(data);
  const signature = new TextDecoder().decode(bytes.subarray(0, 4));
  const format: StoredCustomFont['format'] = signature === 'wOF2' ? 'woff2' : signature === 'wOFF' ? 'woff'
    : signature === 'OTTO' ? 'otf' : 'ttf';
  const validSignature = signature === 'wOF2' || signature === 'wOFF' || signature === 'OTTO'
    || signature === 'true' || signature === 'typ1' || (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0);
  if (!validSignature) throw new Error('font-format');

  const tables = new Map<string, Uint8Array>();
  if (signature === 'wOFF') {
    const tableCount = view.getUint16(12, false);
    if (tableCount > 256 || 44 + tableCount * 20 > bytes.length) throw new Error('font-corrupt');
    for (let i = 0; i < tableCount; i++) {
      const base = 44 + i * 20;
      const tag = new TextDecoder().decode(bytes.subarray(base, base + 4));
      const offset = view.getUint32(base + 4, false);
      const compressedLength = view.getUint32(base + 8, false);
      const originalLength = view.getUint32(base + 12, false);
      if (offset > bytes.length || compressedLength > bytes.length - offset || originalLength > MAX_FONT_BYTES) throw new Error('font-corrupt');
      const compressed = bytes.slice(offset, offset + compressedLength);
      if (compressedLength === originalLength) tables.set(tag, compressed);
      else {
        if (typeof DecompressionStream === 'undefined') continue;
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'));
        const decoded = new Uint8Array(await new Response(stream).arrayBuffer());
        if (decoded.length !== originalLength) throw new Error('font-corrupt');
        tables.set(tag, decoded);
      }
    }
  } else if (signature !== 'wOF2' && bytes.length >= 12) {
    const tableCount = view.getUint16(4, false);
    if (tableCount > 256 || 12 + tableCount * 16 > bytes.length) throw new Error('font-corrupt');
    for (let i = 0; i < tableCount; i++) {
      const base = 12 + i * 16;
      const tag = new TextDecoder().decode(bytes.subarray(base, base + 4));
      const offset = view.getUint32(base + 8, false);
      const length = view.getUint32(base + 12, false);
      if (offset > bytes.length || length > bytes.length - offset) throw new Error('font-corrupt');
      tables.set(tag, bytes.slice(offset, offset + length));
    }
  }

  const names = new Map<number, string>();
  const nameTable = tables.get('name');
  if (nameTable && nameTable.length >= 6) {
    const nameView = new DataView(nameTable.buffer, nameTable.byteOffset, nameTable.byteLength);
    const count = nameView.getUint16(2, false);
    const stringOffset = nameView.getUint16(4, false);
    if (count > 2048 || 6 + count * 12 > nameTable.length || stringOffset > nameTable.length) throw new Error('font-corrupt');
    for (let i = 0; i < count; i++) {
      const pos = 6 + i * 12;
      const platform = nameView.getUint16(pos, false);
      const nameId = nameView.getUint16(pos + 6, false);
      const length = nameView.getUint16(pos + 8, false);
      const offset = nameView.getUint16(pos + 10, false);
      if (![1, 2, 4, 6, 16, 17].includes(nameId) || stringOffset + offset + length > nameTable.length) continue;
      const value = decodeName(nameTable.subarray(stringOffset + offset, stringOffset + offset + length), platform);
      if (value && !names.has(nameId)) names.set(nameId, value);
    }
  }
  const axes: FontMetadata['axes'] = [];
  const axisTable = tables.get('fvar');
  if (axisTable && axisTable.length >= 16) {
    const axisView = new DataView(axisTable.buffer, axisTable.byteOffset, axisTable.byteLength);
    const axesOffset = axisView.getUint16(4, false);
    const axisCount = axisView.getUint16(8, false);
    const axisSize = axisView.getUint16(10, false);
    if (axisCount > 64 || axisSize < 20 || axesOffset + axisCount * axisSize > axisTable.length) throw new Error('font-corrupt');
    for (let i = 0; i < axisCount; i++) {
      const pos = axesOffset + i * axisSize;
      axes.push({ tag: new TextDecoder().decode(axisTable.subarray(pos, pos + 4)), min: fixed16(axisView, pos + 4), default: fixed16(axisView, pos + 8), max: fixed16(axisView, pos + 12) });
    }
  }
  const style = names.get(17) || names.get(2) || 'Regular';
  return {
    family: names.get(16) || names.get(1) || inferFontFamilyFromFile(fileName),
    fullName: names.get(4) || `${names.get(1) || inferFontFamilyFromFile(fileName)} ${style}`,
    postScriptName: names.get(6) || '',
    style,
    weight: axes.find((axis) => axis.tag === 'wght')?.default || (/(bold|black|heavy)/i.test(style) ? 700 : /(light|thin)/i.test(style) ? 300 : 400),
    format,
    axes,
  };
}

/**
 * Reliable check whether a font family is actually available on the system or loaded via FontFace.
 */
export function isFontAvailable(family: string): boolean {
  const clean = family.trim();
  if (!clean) return true;
  if (loadedCustomFamilies.has(clean.toLowerCase())) return true;
  const cached = fontAvailabilityCache.get(clean.toLowerCase());
  if (cached !== undefined) return cached;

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
    if (Math.abs(testMono - baseMono) > 0.5) { fontAvailabilityCache.set(clean.toLowerCase(), true); return true; }

    ctx.font = `${size} sans-serif`;
    const baseSans = ctx.measureText(probe).width;
    ctx.font = `${size} "${clean}", sans-serif`;
    const testSans = ctx.measureText(probe).width;
    if (Math.abs(testSans - baseSans) > 0.5) { fontAvailabilityCache.set(clean.toLowerCase(), true); return true; }

    ctx.font = `${size} serif`;
    const baseSerif = ctx.measureText(probe).width;
    ctx.font = `${size} "${clean}", serif`;
    const testSerif = ctx.measureText(probe).width;
    if (Math.abs(testSerif - baseSerif) > 0.5) { fontAvailabilityCache.set(clean.toLowerCase(), true); return true; }

    fontAvailabilityCache.set(clean.toLowerCase(), false);
    return false;
  } catch {
    fontAvailabilityCache.set(clean.toLowerCase(), true);
    return true;
  }
}

export function detectMissingFonts(families: string[]): string[] {
  return families.filter((f) => !isFontAvailable(f));
}

async function registerFontFace(rec: StoredCustomFont): Promise<void> {
  const copy = rec.data.slice(0);
  const weightAxis = rec.axes?.find((axis) => axis.tag === 'wght');
  const face = new FontFace(rec.family, copy, {
    weight: weightAxis ? `${weightAxis.min} ${weightAxis.max}` : String(rec.weight || 400),
    style: /italic|oblique/i.test(rec.style || '') ? 'italic' : 'normal',
  });
  await face.load();
  document.fonts.add(face);
  loadedFontFaces.set(rec.id, face);
  loadedCustomFamilies.add(rec.family.toLowerCase());
  fontAvailabilityCache.set(rec.family.toLowerCase(), true);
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
  if (file.size < MIN_FONT_BYTES || file.size > MAX_FONT_BYTES) throw new Error('font-size');
  const data = await file.arrayBuffer();
  const metadata = await readFontMetadata(data, file.name);
  const family = (overrideFamily || metadata.family)
    .replace(/["'\\;{}()<>]/g, '')
    .trim()
    .slice(0, 80) || 'CustomFont';
  const subtle = globalThis.crypto?.subtle;
  const sha256 = subtle ? await subtle.digest('SHA-256', data).then((hash) =>
    Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
  ).catch(() => undefined) : undefined;
  const existing = await listStoredCustomFonts();
  if (existing.some((font) => (sha256 && font.sha256 === sha256) || (font.family.toLowerCase() === family.toLowerCase() && (font.style || 'Regular').toLowerCase() === metadata.style.toLowerCase()))) {
    throw new Error('font-duplicate');
  }
  const rec: StoredCustomFont = {
    id: `font_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    family,
    fileName: file.name,
    fullName: metadata.fullName,
    postScriptName: metadata.postScriptName,
    style: metadata.style,
    weight: metadata.weight,
    format: metadata.format,
    axes: metadata.axes,
    sha256,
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
    const face = loadedFontFaces.get(rec.id);
    if (face) document.fonts.delete(face);
    loadedFontFaces.delete(rec.id);
    loadedCustomFamilies.delete(rec.family.toLowerCase());
    fontAvailabilityCache.delete(rec.family.toLowerCase());
    throw new Error('font-storage');
  }
  return rec;
}

export async function discoverSystemFontFamilies(): Promise<string[]> {
  const api = window as Window & { queryLocalFonts?: () => Promise<Array<{ family: string }>> };
  if (!api.queryLocalFonts) return [];
  try {
    const fonts = await api.queryLocalFonts();
    return [...new Set(fonts.map((font) => font.family.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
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
  fontAvailabilityCache.clear();
  for (const f of loadedFontFaces.values()) {
    loadedCustomFamilies.add(f.family.replace(/^["']|["']$/g, '').toLowerCase());
  }
}
