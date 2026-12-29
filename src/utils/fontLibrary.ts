import { listStoredCustomFonts, type StoredCustomFont } from './fontLoader';

export type FontCategory = 'sapira' | 'serif' | 'sans-serif' | 'editorial' | 'office' | 'presentation' | 'monospace' | 'system';
export type FontSource = 'Bundled' | 'System' | 'Imported';
export const FONT_LIBRARY_CHANGE_EVENT = 'sapira:font-library-changed';

export interface FontFamilyRecord {
  family: string;
  stack: string;
  category: FontCategory;
  source: FontSource;
  description: string;
  bundled: boolean;
}

const BUNDLED: FontFamilyRecord[] = [
  { family: 'Instrument Serif', stack: '"Instrument Serif", Georgia, serif', category: 'sapira', source: 'Bundled', description: 'Sapira editorial serif', bundled: true },
  { family: 'Plus Jakarta Sans', stack: '"Plus Jakarta Sans", system-ui, sans-serif', category: 'sapira', source: 'Bundled', description: 'Sapira interface sans serif', bundled: true },
  { family: 'Outfit', stack: '"Outfit", system-ui, sans-serif', category: 'sapira', source: 'Bundled', description: 'Sapira display sans serif', bundled: true },
  { family: 'JetBrains Mono', stack: '"JetBrains Mono", ui-monospace, monospace', category: 'monospace', source: 'Bundled', description: 'Code and data', bundled: true },
];

const CATALOG: Array<[string, FontCategory, string]> = [
  ['Inter', 'sans-serif', 'system-ui, sans-serif'], ['Lato', 'sans-serif', 'Arial, sans-serif'],
  ['Roboto', 'sans-serif', 'Arial, sans-serif'], ['Open Sans', 'sans-serif', 'Arial, sans-serif'],
  ['Montserrat', 'presentation', 'Arial, sans-serif'], ['Poppins', 'presentation', 'Arial, sans-serif'],
  ['Raleway', 'presentation', 'Arial, sans-serif'], ['Oswald', 'presentation', 'Arial, sans-serif'],
  ['Manrope', 'sans-serif', 'Arial, sans-serif'], ['Playfair Display', 'editorial', 'Georgia, serif'],
  ['Lora', 'editorial', 'Georgia, serif'], ['Cormorant Garamond', 'editorial', 'Georgia, serif'],
  ['EB Garamond', 'editorial', 'Georgia, serif'], ['Libre Baskerville', 'editorial', 'Georgia, serif'],
  ['Crimson Pro', 'editorial', 'Georgia, serif'], ['Carlito', 'office', 'Arial, sans-serif'],
  ['Caladea', 'office', 'Georgia, serif'], ['Liberation Sans', 'office', 'Arial, sans-serif'],
  ['Liberation Serif', 'office', 'Georgia, serif'], ['Liberation Mono', 'office', 'monospace'],
  ['IBM Plex Mono', 'monospace', 'monospace'], ['Fira Code', 'monospace', 'monospace'],
  ['Source Code Pro', 'monospace', 'monospace'], ['Noto Sans', 'sans-serif', 'Arial, sans-serif'],
  ['Noto Serif', 'serif', 'Georgia, serif'], ['Georgia', 'system', 'serif'],
  ['Arial', 'system', 'sans-serif'], ['Times New Roman', 'system', 'serif'],
  ['Courier New', 'system', 'monospace'], ['Calibri', 'office', 'Arial, sans-serif'],
  ['Cambria', 'office', 'Georgia, serif'],
];

export const FONT_FAMILIES: readonly FontFamilyRecord[] = [
  ...BUNDLED,
  ...CATALOG.map(([family, category, fallback]) => ({
    family,
    stack: `"${family}", ${fallback}`,
    category: category as FontCategory,
    source: 'System' as const,
    description: 'Uses an installed system font when available; the listed fallback is not a metric equivalent.',
    bundled: false,
  })),
];

export const FONT_CATEGORIES: Array<{ id: FontCategory | 'favorites' | 'imported'; label: string }> = [
  { id: 'favorites', label: 'Favorites' }, { id: 'sapira', label: 'Sapira Signature' },
  { id: 'serif', label: 'Serif' }, { id: 'sans-serif', label: 'Sans Serif' },
  { id: 'editorial', label: 'Editorial' }, { id: 'office', label: 'Office' },
  { id: 'presentation', label: 'Presentation' }, { id: 'monospace', label: 'Monospace' },
  { id: 'system', label: 'System Fonts' }, { id: 'imported', label: 'Imported Fonts' },
];

const REPLACEMENTS: Record<string, string> = {
  calibri: 'Carlito', cambria: 'Caladea', arial: 'Liberation Sans',
  'times new roman': 'Liberation Serif', 'courier new': 'Liberation Mono',
};

export function suggestFontFamily(requested: string): string {
  return REPLACEMENTS[requested.trim().toLowerCase()] || '';
}

export async function listFontFavorites(): Promise<string[]> {
  try { return JSON.parse(localStorage.getItem('sapira.desk.font-favorites.v1') || '[]') as string[]; }
  catch { return []; }
}

export function saveFontFavorites(favorites: string[]): void {
  try { localStorage.setItem('sapira.desk.font-favorites.v1', JSON.stringify([...new Set(favorites)])); }
  catch { /* storage can be disabled */ }
}

export function fontStack(family: string, imported: StoredCustomFont[] = []): string {
  const found = FONT_FAMILIES.find((font) => font.family.toLowerCase() === family.toLowerCase());
  if (found) return found.stack;
  const importedFace = imported.find((font) => font.family.toLowerCase() === family.toLowerCase());
  return importedFace ? `"${importedFace.family}", sans-serif` : `"${family.replace(/["'\\]/g, '')}", sans-serif`;
}

export async function listImportedFontFamilies(): Promise<StoredCustomFont[]> {
  return listStoredCustomFonts();
}
