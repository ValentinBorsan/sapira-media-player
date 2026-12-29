import type { AspectMode, SubtitleSize } from '../types/media';
import {
  isRtlLanguage,
  normalizeSapiraTheme,
  type SapiraInterfaceMode,
  type SapiraLanguage,
  type SapiraMotionLevel,
  type SapiraTheme,
  type SapiraTypography,
} from './i18n';

export type ResonanceSceneId =
  | 'resonance'
  | 'signature'
  | 'analog-vu'
  | 'studio-master'
  | 'vinyl'
  | 'aurora-synth'
  | 'master-reel'
  | 'spectral-core'
  | 'cover';

export interface SapiraSettings {
  interfaceMode: SapiraInterfaceMode;
  theme: SapiraTheme;
  typography: SapiraTypography;
  motionLevel: SapiraMotionLevel;
  resonanceArtwork: ResonanceSceneId;
  showAlbumCover: boolean;
  showBassOnWelcome: boolean;
  language: SapiraLanguage;
  autoResume: boolean;
  seekStepSeconds: 3 | 5 | 10 | 15;
  defaultPlaybackRate: number;
  defaultAspectMode: AspectMode;
  autoLoadSubtitles: boolean;
  defaultSubtitleSize: SubtitleSize;
  hudHideDelayMs: 1500 | 2500 | 4000 | 0;
  showHudTelemetry: boolean;
  audioVisualizer: boolean;
  showOsd: boolean;
  autoFetchOnlineLyrics: boolean;
  queuePinned: boolean;
}

export const DEFAULT_SETTINGS: SapiraSettings = {
  interfaceMode: 'classic',
  theme: 'sapphire',
  typography: 'editorial',
  motionLevel: 'full',
  resonanceArtwork: 'resonance',
  showAlbumCover: true,
  showBassOnWelcome: false,
  language: 'ro',
  autoResume: true,
  seekStepSeconds: 5,
  defaultPlaybackRate: 1,
  defaultAspectMode: 'fit',
  autoLoadSubtitles: true,
  defaultSubtitleSize: 'md',
  hudHideDelayMs: 2500,
  showHudTelemetry: false,
  audioVisualizer: true,
  showOsd: true,
  autoFetchOnlineLyrics: false,
  queuePinned: false,
};

const SETTINGS_KEY = 'sapira.settings.v1';

const VALID_SCENES: ReadonlySet<string> = new Set<ResonanceSceneId>([
  'resonance',
  'signature',
  'analog-vu',
  'studio-master',
  'vinyl',
  'aurora-synth',
  'master-reel',
  'spectral-core',
  'cover',
]);

export function migrateLegacySceneId(raw: unknown): ResonanceSceneId {
  if (typeof raw === 'string' && VALID_SCENES.has(raw)) return raw as ResonanceSceneId;
  switch (raw) {
    case 'aurora':
      return 'aurora-synth';
    case 'prism':
    case 'holocore':
      return 'signature';
    case 'cassette':
      return 'studio-master';
    case 'reel':
      return 'master-reel';
    case 'spectrum-rack':
    case 'mastering-meter':
      return 'spectral-core';
    default:
      return 'resonance';
  }
}

export function loadSettings(): SapiraSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SapiraSettings> & { theme?: unknown };
    const merged: SapiraSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      theme: normalizeSapiraTheme(parsed.theme),
      interfaceMode: parsed.interfaceMode === 'pure' ? 'pure' : 'classic',
      typography:
        parsed.typography === 'modern' || parsed.typography === 'technical'
          ? parsed.typography
          : 'editorial',
      motionLevel:
        parsed.motionLevel === 'off' || parsed.motionLevel === 'subtle'
          ? parsed.motionLevel
          : 'full',
      resonanceArtwork: migrateLegacySceneId(parsed.resonanceArtwork),
      showAlbumCover: parsed.showAlbumCover !== false,
      showBassOnWelcome: parsed.showBassOnWelcome === true,
    };
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: SapiraSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyDesktopDesignTokens(
  settings: Pick<SapiraSettings, 'interfaceMode' | 'theme' | 'typography' | 'motionLevel'> & { language?: SapiraLanguage }
): void {
  const root = document.documentElement;
  root.setAttribute('data-interface', settings.interfaceMode);
  root.setAttribute('data-theme', settings.theme);
  root.setAttribute('data-typography', settings.typography);
  root.setAttribute('data-motion', settings.motionLevel);
  if (settings.language) {
    root.lang = settings.language;
    root.dir = isRtlLanguage(settings.language) ? 'rtl' : 'ltr';
  }
}
