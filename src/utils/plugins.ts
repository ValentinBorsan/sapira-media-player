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
  {
    id: PLUGIN_ID_MASTERING_METER,
    name: 'Mastering Meter & Phase Scope',
    version: '1.0.0',
    author: 'Sapira Official · Desktop',
    kind: 'visualizer',
    builtIn: true,
    permissions: ['audio:fft', 'stage:visualizer'],
    description: {
      ro: 'Exclusiv Desktop: consolă pro de mastering cu VU True-Peak stereo, citiri EBU R128 LUFS Momentary/Short-Term, Phase Correlation (-1…+1) și osciloscop dual-trace.',
      en: 'Desktop-only: pro mastering console with stereo True-Peak bargraphs, EBU R128 LUFS Momentary/Short-Term readouts, Phase Correlation (-1…+1), and dual-trace phosphor scope.',
      it: 'Solo Desktop: console di mastering pro con True-Peak stereo, misurazioni EBU R128 LUFS, correlazione di fase (-1…+1) e oscilloscopio dual-trace.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_UI_SFX,
    name: 'Tactile UI SFX',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'theme',
    builtIn: true,
    permissions: ['ui:theme'],
    description: {
      ro: 'Sunete tactile subtile de studio (Web Audio) la click-uri, selecții de tab-uri/scene, comutatoare, play/pauză și slidere.',
      en: 'Subtle procedural studio sound effects (Web Audio) on button clicks, tab/scene selections, toggles, play/pause, and sliders.',
      it: 'Sottili effetti sonori tattili da studio (Web Audio) per clic, selezioni di schede/scene, interruttori, play/pausa e slider.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_VIDEO_STATS_HUD,
    name: 'Video Stats HUD (Stats for Nerds)',
    version: '1.0.0',
    author: 'Sapira Official · Desktop',
    kind: 'visualizer',
    builtIn: true,
    permissions: ['ui:panel'],
    description: {
      ro: 'Exclusiv Desktop: overlay tehnic stil mpv/IINA peste video cu rezoluție, FPS live, cadre pierdute, timecode, zoom și stare Night DRC.',
      en: 'Desktop-only: mpv/IINA-style technical overlay on video showing resolution, live FPS, dropped frames, timecode, zoom, and Night DRC status.',
      it: 'Solo Desktop: overlay tecnico stile mpv/IINA sul video con risoluzione, FPS, fotogrammi persi, timecode, zoom e stato Night DRC.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_PPTX_FONT_LOADER,
    name: 'Presentation Font Loader',
    version: '1.0.0',
    author: 'Sapira Official · Desktop',
    kind: 'theme',
    builtIn: true,
    permissions: ['ui:panel', 'ui:theme'],
    description: {
      ro: 'Exclusiv Desktop: detectează automat fonturile lipsă din prezentările PowerPoint (.pptx), afișează atenționare și îți permite să încarci manual fișiere .ttf / .otf / .woff2.',
      en: 'Desktop-only: automatically detects missing fonts in PowerPoint (.pptx) decks, alerts you, and lets you manually load .ttf / .otf / .woff2 font files.',
      it: 'Solo Desktop: rileva automaticamente i font mancanti nelle presentazioni PowerPoint (.pptx), ti avvisa e permette di caricare manualmente file .ttf / .otf / .woff2.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_VOICE_MEMO,
    name: 'Voice Memo & Repetiții Studio',
    version: '1.0.0',
    author: 'Sapira Official · Desktop',
    kind: 'source',
    builtIn: true,
    permissions: ['ui:panel', 'playback:play', 'queue:write'],
    description: {
      ro: 'Exclusiv Desktop: înregistrează rapid notițe vocale, idei muzicale sau repetiții de prezentări direct din microfon, cu VU-metru live și export .webm.',
      en: 'Desktop-only: record voice memos, musical ideas, or presentation rehearsals from your microphone with a live VU scope and instant .webm export.',
      it: 'Solo Desktop: registra note vocali, idee musicali o prove di presentazioni dal microfono con VU-meter dal vivo ed export .webm.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_PRISMATIC_DOCK,
    name: 'Prismatic Dock & Color',
    version: '1.0.0',
    author: 'Sapira Official · Desktop',
    kind: 'theme',
    builtIn: true,
    permissions: ['ui:theme'],
    description: {
      ro: 'Personalizează forma barei de redare (Capsule Glow, Blade Neon, Retro Tape) și alege din 6 culori luminoase pentru scrubber, volum și butonul Play.',
      en: 'Customize the playback bar shape (Capsule Glow, Blade Neon, Retro Tape) and pick from 6 luminous color palettes for the scrubber, volume, and Play button.',
      it: 'Personalizza la forma della barra di riproduzione (Capsule Glow, Blade Neon, Retro Tape) e scegli tra 6 palette luminose per scrubber, volume e Play.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_VIDEO_RECORDER,
    name: 'Video Recorder Studio',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'source',
    builtIn: true,
    permissions: ['ui:panel', 'playback:play', 'queue:write'],
    description: {
      ro: 'Înregistrează video din cameră + microfon, captură de ecran sau clip din fișierul video local aflat în redare, cu pauză/reluare, export .webm și redare instant.',
      en: 'Record video from webcam + microphone, screen capture, or a clip from the active local video, with pause/resume, .webm export, and instant playback.',
      it: 'Registra video da webcam + microfono, cattura schermo o clip dal video locale in riproduzione, con pausa/ripresa, export .webm e riproduzione istantanea.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_YOUTUBE_STREAM,
    name: 'YouTube Live & Stream Studio',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'source',
    builtIn: true,
    permissions: ['ui:panel', 'playback:play'],
    description: {
      ro: 'Redă orice stream live sau clip YouTube prin player-ul oficial privacy-enhanced (youtube-nocookie.com), cu favorite salvate local.',
      en: 'Play any YouTube live stream or video via the official privacy-enhanced embed player (youtube-nocookie.com), with local bookmarks.',
      it: 'Riproduci qualsiasi diretta o video YouTube tramite il player ufficiale privacy-enhanced (youtube-nocookie.com), con preferiti locali.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_HOLOCORE_ART,
    name: 'HoloCore 2099 Artwork',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'visualizer',
    builtIn: true,
    permissions: ['audio:fft', 'stage:visualizer'],
    description: {
      ro: 'Artwork holografic futurist pe scena audio: reactor cuantic hexagonal, 3 inele giroscopice orbitale, spectru laser radial pe 48 de raze și telemetrie live HUD.',
      en: 'Futuristic holographic stage artwork: hexagonal quantum core reactor, 3 orbital gyroscope rings, 48-beam radial laser FFT spectrum, and live HUD telemetry.',
      it: 'Artwork olografico futuristico sulla scena audio: reattore quantico esagonale, 3 anelli giroscopici orbitali, spettro laser radiale a 48 raggi e telemetria HUD live.',
    },
    license: 'MIT',
  },
  {
    id: PLUGIN_ID_OWL_ART,
    name: 'Sapphire Owl Artwork',
    version: '1.0.0',
    author: 'Sapira Official',
    kind: 'visualizer',
    builtIn: true,
    permissions: ['audio:fft', 'stage:visualizer'],
    description: {
      ro: 'Artwork animat 60fps cu Bufnița de Safir: aripi acustice reactive pe medii și bass, halou radial cu 48 de raze FFT, particule nocturne și clipit natural.',
      en: '60fps animated Sapphire Owl artwork: audio-reactive acoustic wings, 48-ray radial FFT soundwave halo, drifting starlight dust, and natural eye blink.',
      it: 'Artwork animato 60fps con il Gufo di Zaffiro: ali acustiche reattive ai bassi e medi, alone FFT radiale a 48 raggi, polvere stellare e battito naturale.',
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
    [PLUGIN_ID_MASTERING_METER]: false,
    [PLUGIN_ID_UI_SFX]: false,
    [PLUGIN_ID_VIDEO_STATS_HUD]: false,
    [PLUGIN_ID_PPTX_FONT_LOADER]: false,
    [PLUGIN_ID_VOICE_MEMO]: false,
    [PLUGIN_ID_PRISMATIC_DOCK]: false,
    [PLUGIN_ID_VIDEO_RECORDER]: false,
    [PLUGIN_ID_YOUTUBE_STREAM]: false,
    [PLUGIN_ID_HOLOCORE_ART]: false,
    [PLUGIN_ID_OWL_ART]: false,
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
