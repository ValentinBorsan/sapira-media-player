import type { SapiraLanguage } from './i18n';

export type PluginKind = 'visualizer' | 'source' | 'theme';

export type PluginPermission =
  | 'audio:fft'
  | 'stage:visualizer'
  | 'playback:play'
  | 'queue:write'
  | 'network:librivox.org'
  | 'ui:panel'
  | 'ui:theme';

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

export const PLUGIN_ID_ANALOG_VU = 'org.sapira.analog-vu';
export const PLUGIN_ID_LIBRIVOX = 'org.sapira.librivox';
export const PLUGIN_ID_SPECTRUM_RACK = 'org.sapira.spectrum-rack';
export const PLUGIN_ID_SOLARIS_THEME = 'org.sapira.solaris-theme';
export const PLUGIN_ID_CONSOLE_DOCK = 'org.sapira.console-dock';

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

export const BUILTIN_PLUGINS: SapiraPluginManifest[] = [
  {
    id: PLUGIN_ID_ANALOG_VU,
    name: 'Analog VU & Scope',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'visualizer',
    builtIn: true,
    permissions: ['audio:fft', 'stage:visualizer'],
    description: {
      ro: 'VU-metre analogice stereo cu ac balistic și osciloscop fosfor în timp real pe scena audio.',
      en: 'Dual stereo vintage analog VU meters with ballistic needles and live phosphor oscilloscope on the audio stage.',
      it: 'VU-meter analogici stereo con aghi balistici e oscilloscopio al fosforo dal vivo sulla scena audio.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_LIBRIVOX,
    name: 'LibriVox Audiobooks',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'source',
    builtIn: true,
    permissions: ['network:librivox.org', 'playback:play', 'queue:write', 'ui:panel'],
    description: {
      ro: 'Mii de cărți audio din domeniul public (100% gratuite și legale), citite de voluntari în română, engleză și italiană.',
      en: 'Thousands of 100% free public-domain audiobooks read by volunteers in English, Romanian, Italian, and more.',
      it: 'Migliaia di audiolibri di pubblico dominio (100% gratuiti e legali), letti da volontari.',
    },
    license: 'Public Domain / MIT',
  },
  {
    id: PLUGIN_ID_SPECTRUM_RACK,
    name: 'Neon Spectrum Rack',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'visualizer',
    builtIn: true,
    permissions: ['audio:fft', 'stage:visualizer'],
    description: {
      ro: 'Analizor LED pe 16 benzi cu peak-hold și vectorscop Lissajous de fază stereo în stil rack de mastering.',
      en: '16-band segmented LED RTA spectrum analyzer with peak-hold caps and stereo phase Lissajous vectorscope.',
      it: 'Analizzatore LED a 16 bande con peak-hold e vettorscopio di fase stereo Lissajous.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_SOLARIS_THEME,
    name: 'Solaris Aurora Theme',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'theme',
    builtIn: true,
    permissions: ['ui:theme'],
    description: {
      ro: 'Temă premium Obsidian + Solar Gold & Violet Prism care transformă întreaga interfață Aurora Glass.',
      en: 'Signature Obsidian + Solar Gold & Violet Prism theme that transforms the entire Aurora Glass interface.',
      it: 'Tema esclusivo Obsidian + Solar Gold & Violet Prism per l’intera interfaccia Aurora Glass.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_CONSOLE_DOCK,
    name: 'Studio Console Dock',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'theme',
    builtIn: true,
    permissions: ['ui:theme'],
    description: {
      ro: 'Transformă bara de redare și volumul într-o consolă hardware de studio: cursor vertical LED, timecode OLED și fader fizic de volum.',
      en: 'Transforms the playback bar and volume into a hardware studio console: vertical LED playhead, OLED timecode pills, and precision volume fader.',
      it: 'Trasforma la barra di riproduzione e il volume in una console da studio con cursore LED verticale, timecode OLED e fader di precisione.',
    },
    license: 'MIT',
  },
];

const PLUGIN_STATE_KEY = 'sapira.plugins.enabled.v1';

export function loadEnabledPluginMap(): Record<string, boolean> {
  const defaults: Record<string, boolean> = {
    [PLUGIN_ID_ANALOG_VU]: true,
    [PLUGIN_ID_LIBRIVOX]: true,
    [PLUGIN_ID_SPECTRUM_RACK]: false,
    [PLUGIN_ID_SOLARIS_THEME]: false,
    [PLUGIN_ID_CONSOLE_DOCK]: false,
  };
  try {
    const raw = localStorage.getItem(PLUGIN_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    return { ...defaults, ...(parsed as Record<string, boolean>) };
  } catch {
    return defaults;
  }
}

export function saveEnabledPluginMap(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(PLUGIN_STATE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPluginEntries(enabledMap: Record<string, boolean>): PluginRuntimeEntry[] {
  return BUILTIN_PLUGINS.map((manifest) => ({
    manifest,
    enabled: enabledMap[manifest.id] !== false,
  }));
}

export function describePermission(perm: PluginPermission, language: SapiraLanguage): string {
  const labels: Record<PluginPermission, { ro: string; en: string; it: string }> = {
    'audio:fft': { ro: 'Spectru audio FFT', en: 'Audio FFT spectrum', it: 'Spettro audio FFT' },
    'stage:visualizer': { ro: 'Scenă vizualizator', en: 'Stage visualizer', it: 'Visualizzatore scena' },
    'playback:play': { ro: 'Redare media', en: 'Media playback', it: 'Riproduzione media' },
    'queue:write': { ro: 'Adăugare în coadă', en: 'Add to queue', it: 'Aggiungi alla coda' },
    'network:librivox.org': { ro: 'Rețea: librivox.org', en: 'Network: librivox.org', it: 'Rete: librivox.org' },
    'ui:panel': { ro: 'Panou UI dedicat', en: 'Dedicated UI panel', it: 'Pannello UI dedicato' },
    'ui:theme': { ro: 'Temă vizuală UI', en: 'UI visual theme', it: 'Tema visivo UI' },
  };
  return labels[perm]?.[language] || perm;
}
