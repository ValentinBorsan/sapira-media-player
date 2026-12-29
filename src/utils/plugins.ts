import type { SapiraLanguage } from './i18n';
import {
  EXT_ID_MEDIA_INSPECTOR,
  EXT_ID_SEASONS,
  EXT_ID_SESSIONS,
} from './officialExtensions';

export type PluginKind = 'visualizer' | 'source' | 'theme' | 'utility';

export type PluginPermission =
  | 'audio:fft'
  | 'stage:visualizer'
  | 'playback:play'
  | 'queue:write'
  | 'network:librivox.org'
  | 'ui:panel'
  | 'ui:theme'
  | 'ui:decoration'
  | 'session:storage'
  | 'media:inspect';

export interface SapiraPluginManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  kind: PluginKind;
  builtIn: boolean;
  permissions: PluginPermission[];
  description: {
    ro: string;
    en: string;
    it: string;
  };
  license: string;
}

export interface PluginRuntimeEntry {
  manifest: SapiraPluginManifest;
  enabled: boolean;
}

// Legacy native feature IDs preserved for backward compatibility
export const PLUGIN_ID_ANALOG_VU = 'org.sapira.analog-vu';
export const PLUGIN_ID_LIBRIVOX = 'org.sapira.librivox';
export const PLUGIN_ID_SPECTRUM_RACK = 'org.sapira.spectrum-rack';
export const PLUGIN_ID_SOLARIS_THEME = 'org.sapira.solaris-theme';
export const PLUGIN_ID_CONSOLE_DOCK = 'org.sapira.console-dock';
export const PLUGIN_ID_MASTERING_METER = 'org.sapira.desktop-mastering';
export const PLUGIN_ID_UI_SFX = 'org.sapira.ui-sfx';
export const PLUGIN_ID_VIDEO_STATS_HUD = 'org.sapira.desktop-video-hud';
export const PLUGIN_ID_PPTX_FONT_LOADER = 'org.sapira.desktop-font-loader';
export const PLUGIN_ID_VOICE_MEMO = 'org.sapira.desktop-voice-memo';
export const PLUGIN_ID_PRISMATIC_DOCK = 'org.sapira.prismatic-dock';
export const PLUGIN_ID_VIDEO_RECORDER = 'org.sapira.video-recorder';
export const PLUGIN_ID_YOUTUBE_STREAM = 'org.sapira.youtube-stream';
export const PLUGIN_ID_HOLOCORE_ART = 'org.sapira.holocore-art';
export const PLUGIN_ID_OWL_ART = 'org.sapira.owl-art';

export type PrismaticDockStyle = 'capsule' | 'blade' | 'retro';

export interface PrismaticDockPalette {
  id: string;
  label: string;
  c1: string;
  c2: string;
  rgb: string;
}

export const PRISMATIC_DOCK_PALETTES: PrismaticDockPalette[] = [
  { id: 'emerald', label: 'Emerald', c1: '#34d399', c2: '#06b6d4', rgb: '52, 211, 153' },
  { id: 'rose', label: 'Rose Neon', c1: '#fb7185', c2: '#c084fc', rgb: '251, 113, 133' },
  { id: 'cyan', label: 'Electric Cyan', c1: '#38bdf8', c2: '#818cf8', rgb: '56, 189, 248' },
  { id: 'amber', label: 'Solar Amber', c1: '#f59e0b', c2: '#ef4444', rgb: '245, 158, 11' },
  { id: 'violet', label: 'Ultraviolet', c1: '#a855f7', c2: '#ec4899', rgb: '168, 85, 247' },
  { id: 'silver', label: 'Ice Silver', c1: '#e2e8f0', c2: '#94a3b8', rgb: '226, 232, 240' },
];

export interface PrismaticDockConfig {
  style: PrismaticDockStyle;
  paletteId: string;
}

const PRISMATIC_DOCK_KEY = 'sapira.plugins.prismatic-dock.v1';

export function loadPrismaticDockConfig(): PrismaticDockConfig {
  try {
    const raw = localStorage.getItem(PRISMATIC_DOCK_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<PrismaticDockConfig>;
      const style: PrismaticDockStyle =
        p.style === 'blade' || p.style === 'retro' ? p.style : 'capsule';
      const paletteId = PRISMATIC_DOCK_PALETTES.some((x) => x.id === p.paletteId)
        ? (p.paletteId as string)
        : 'emerald';
      return { style, paletteId };
    }
  } catch {
    // ignore
  }
  return { style: 'capsule', paletteId: 'emerald' };
}

export function savePrismaticDockConfig(cfg: PrismaticDockConfig): void {
  try {
    localStorage.setItem(PRISMATIC_DOCK_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export const SOLARIS_AURORA_THEME_VARS: Record<string, string> = {
  '--bg': '#07050c',
  '--surface-1': '#100b1a',
  '--surface-2': '#191229',
  '--surface-3': '#251b3b',
  '--accent': '#f4a261',
  '--accent-rgb': '244, 162, 97',
  '--accent-2': '#c084fc',
  '--accent-2-rgb': '192, 132, 252',
  '--art': '#3b1d4a',
  '--wash': '#2e1530',
};

/**
 * Official Sapira Desktop Extensions Catalog v1.1.0
 * Contains exclusively: Sapira Sessions, Sapira Seasons, and Sapira Media Inspector.
 * All three are OFF by default on a fresh install.
 */
export const BUILTIN_PLUGINS: SapiraPluginManifest[] = [
  {
    id: EXT_ID_SESSIONS,
    name: 'Sapira Sessions',
    version: '1.1.0',
    author: 'Sapira Official',
    kind: 'source',
    builtIn: true,
    permissions: ['session:storage', 'queue:write', 'ui:panel'],
    description: {
      ro: 'Salvează și restaurează sesiuni multimedia complete: coadă, ordine, poziție, viteză, artwork, Shuffle/Repeat, import/export JSON și salvare automată opțională.',
      en: 'Save and restore complete media sessions: queue, order, playback position, speed, artwork, Shuffle/Repeat, JSON import/export, and opt-in autosave.',
      it: 'Salva e ripristina sessioni multimediali complete: coda, ordine, posizione, velocità, artwork, Shuffle/Repeat, import/export JSON e salvataggio automatico opzionale.',
    },
    license: 'MIT',
  },
  {
    id: EXT_ID_SEASONS,
    name: 'Sapira Seasons',
    version: '1.1.0',
    author: 'Sapira Official',
    kind: 'theme',
    builtIn: true,
    permissions: ['ui:decoration'],
    description: {
      ro: 'Decor sezonier discret (Primăvară, Vară, Toamnă, Iarnă și Christmas Edition) cu 15 ilustrații WebP transparente, calendar local automat și compatibilitate completă Pure & Classic.',
      en: 'Subtle seasonal decorations (Spring, Summer, Autumn, Winter, and Christmas Edition) with 15 transparent WebP artworks, automatic local calendar, and full Pure & Classic support.',
      it: 'Decorazioni stagionali discrete (Primavera, Estate, Autunno, Inverno e Christmas Edition) con 15 illustrazioni WebP trasparenti, calendario locale automatico e supporto Pure e Classic.',
    },
    license: 'MIT',
  },
  {
    id: EXT_ID_MEDIA_INSPECTOR,
    name: 'Sapira Media Inspector',
    version: '1.1.0',
    author: 'Sapira Official',
    kind: 'utility',
    builtIn: true,
    permissions: ['media:inspect', 'ui:panel'],
    description: {
      ro: 'Analiză tehnică locală asincronă pentru fișiere audio și video: container, codecuri, bitrate, sample rate, bit depth, canale, rezoluție, piste, capitole și export JSON/TXT.',
      en: 'Asynchronous local technical inspection for audio and video files: container, codecs, bitrate, sample rate, bit depth, channels, resolution, streams, chapters, and JSON/TXT export.',
      it: 'Analisi tecnica locale asincrona per file audio e video: contenitore, codec, bitrate, sample rate, bit depth, canali, risoluzione, tracce, capitoli ed export JSON/TXT.',
    },
    license: 'MIT',
  },
];

const EXTENSIONS_STATE_KEY = 'sapira.extensions.v1';
const LEGACY_PLUGIN_STATE_KEY = 'sapira.plugins.enabled.v1';

export function loadEnabledPluginMap(): Record<string, boolean> {
  // All three official extensions are disabled by default on a fresh install.
  const defaults: Record<string, boolean> = {
    [EXT_ID_SESSIONS]: false,
    [EXT_ID_SEASONS]: false,
    [EXT_ID_MEDIA_INSPECTOR]: false,
    // Keep LibriVox built-in source enabled as native media source
    [PLUGIN_ID_LIBRIVOX]: true,
  };

  try {
    const rawNew = localStorage.getItem(EXTENSIONS_STATE_KEY);
    if (rawNew) {
      const parsed = JSON.parse(rawNew) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        const result: Record<string, boolean> = { ...defaults };
        for (const [k, v] of Object.entries(parsed)) {
          // Never migrate deprecated Graphite flag into Seasons
          if (k === 'org.sapira.graphite') continue;
          if (typeof v === 'boolean') result[k] = v;
        }
        return result;
      }
    }

    // Idempotent one-time migration from legacy plugin state (preserves user plugins; never auto-enables official v1.1 extensions)
    const rawLegacy = localStorage.getItem(LEGACY_PLUGIN_STATE_KEY);
    if (rawLegacy) {
      const legacy = JSON.parse(rawLegacy) as Record<string, unknown>;
      if (legacy && typeof legacy === 'object') {
        const migrated: Record<string, boolean> = { ...defaults };
        for (const [k, v] of Object.entries(legacy)) {
          if (k === 'org.sapira.graphite') continue;
          if (k === EXT_ID_SESSIONS || k === EXT_ID_SEASONS || k === EXT_ID_MEDIA_INSPECTOR) continue;
          if (typeof v === 'boolean') migrated[k] = v;
        }
        saveEnabledPluginMap(migrated);
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }
  return defaults;
}

export function saveEnabledPluginMap(map: Record<string, boolean>): void {
  try {
    const clean: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(map)) {
      if (k === 'org.sapira.graphite') continue;
      if (typeof v === 'boolean') clean[k] = v;
    }
    localStorage.setItem(EXTENSIONS_STATE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPluginEntries(enabledMap: Record<string, boolean>): PluginRuntimeEntry[] {
  return BUILTIN_PLUGINS.map((manifest) => ({
    manifest,
    enabled: enabledMap[manifest.id] === true,
  }));
}

export function describePermission(perm: PluginPermission, language: SapiraLanguage): string {
  const labels: Record<PluginPermission, { ro: string; en: string; it: string }> = {
    'audio:fft': { ro: 'Spectru audio FFT', en: 'Audio FFT spectrum', it: 'Spettro audio FFT' },
    'stage:visualizer': { ro: 'Scenă vizualizator', en: 'Stage visualizer', it: 'Visualizzatore scena' },
    'playback:play': { ro: 'Redare media', en: 'Media playback', it: 'Riproduzione media' },
    'queue:write': { ro: 'Coadă de redare', en: 'Playback queue', it: 'Coda di riproduzione' },
    'network:librivox.org': { ro: 'Rețea: librivox.org', en: 'Network: librivox.org', it: 'Rete: librivox.org' },
    'ui:panel': { ro: 'Panou UI dedicat', en: 'Dedicated UI panel', it: 'Pannello UI dedicato' },
    'ui:theme': { ro: 'Temă vizuală UI', en: 'UI visual theme', it: 'Tema visivo UI' },
    'ui:decoration': { ro: 'Strat decorativ scenă', en: 'Stage decorative layer', it: 'Livello decorativo scena' },
    'session:storage': { ro: 'Stocare sesiuni locale', en: 'Local session storage', it: 'Archivio sessioni locali' },
    'media:inspect': { ro: 'Inspecție fișiere locale', en: 'Local file inspection', it: 'Ispezione file locali' },
  };
  const entry = labels[perm];
  return entry ? (language === 'ro' ? entry.ro : language === 'it' ? entry.it : entry.en) : perm;
}
