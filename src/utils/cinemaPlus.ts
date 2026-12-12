import type { ProbedChapter, VideoAdjustments } from '../types/media';

export const CINEMA_SETTINGS_KEY = 'sapira.desktop.cinema.settings.v1';
export const MANUAL_CHAPTERS_KEY = 'sapira.desktop.cinema.chapters.v1';

export type CaptionColor = 'white' | 'yellow' | 'cyan';
export type CaptionFont = 'sans' | 'serif' | 'mono';
export type CaptionPosition = 'bottom' | 'middle' | 'top';
export type PicturePresetId = 'natural' | 'cinema' | 'vivid' | 'vintage' | 'night' | 'custom';

export interface CinemaPlusSettings {
  scalePct: number; // 75..175
  color: CaptionColor;
  bgOpacity: number; // 0..100
  font: CaptionFont;
  position: CaptionPosition;
  picture: PicturePresetId;
}

export const PICTURE_PRESETS: Record<
  Exclude<PicturePresetId, 'custom'>,
  Pick<VideoAdjustments, 'brightness' | 'contrast' | 'saturation'>
> = {
  natural: { brightness: 100, contrast: 100, saturation: 100 },
  cinema: { brightness: 96, contrast: 112, saturation: 92 },
  vivid: { brightness: 105, contrast: 115, saturation: 130 },
  vintage: { brightness: 100, contrast: 90, saturation: 65 },
  night: { brightness: 78, contrast: 90, saturation: 85 },
};

export function defaultCinemaSettings(): CinemaPlusSettings {
  return {
    scalePct: 100,
    color: 'white',
    bgOpacity: 72,
    font: 'sans',
    position: 'bottom',
    picture: 'natural',
  };
}

export function loadCinemaSettings(): CinemaPlusSettings {
  try {
    const raw = localStorage.getItem(CINEMA_SETTINGS_KEY);
    if (!raw) return defaultCinemaSettings();
    const p = JSON.parse(raw) as Partial<CinemaPlusSettings>;
    return {
      scalePct: typeof p.scalePct === 'number' ? Math.min(175, Math.max(75, p.scalePct)) : 100,
      color: p.color === 'yellow' || p.color === 'cyan' ? p.color : 'white',
      bgOpacity: typeof p.bgOpacity === 'number' ? Math.min(100, Math.max(0, p.bgOpacity)) : 72,
      font: p.font === 'serif' || p.font === 'mono' ? p.font : 'sans',
      position: p.position === 'top' || p.position === 'middle' ? p.position : 'bottom',
      picture: p.picture && (p.picture in PICTURE_PRESETS || p.picture === 'custom') ? p.picture : 'natural',
    };
  } catch {
    return defaultCinemaSettings();
  }
}

export function saveCinemaSettings(s: CinemaPlusSettings): void {
  try {
    localStorage.setItem(CINEMA_SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

export type ManualChaptersMap = Record<string, ProbedChapter[]>;

export function loadManualChaptersMap(): ManualChaptersMap {
  try {
    const raw = localStorage.getItem(MANUAL_CHAPTERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as ManualChaptersMap) : {};
  } catch {
    return {};
  }
}

export function saveManualChaptersMap(map: ManualChaptersMap): void {
  try {
    localStorage.setItem(MANUAL_CHAPTERS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function captionColorHex(color: CaptionColor): string {
  if (color === 'yellow') return '#fde047';
  if (color === 'cyan') return '#67e8f9';
  return '#f8fbff';
}

export function captionFontFamily(font: CaptionFont): string {
  if (font === 'serif') return 'var(--font-display)';
  if (font === 'mono') return 'var(--font-mono)';
  return 'var(--font-body)';
}
