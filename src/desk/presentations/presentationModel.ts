export const PRESENTATION_SCHEMA_VERSION = 1 as const;

export type PresentationAspectRatio = '16:9' | '4:3';

export type PresentationThemeId =
  | 'editorial-ivory'
  | 'slate-executive'
  | 'minimal-white'
  | 'nordic-sand'
  | 'obsidian-amber'
  | 'forest-sage'
  | 'cobalt-studio'
  | 'rose-atelier';

export type SlideLayoutKind =
  | 'title'
  | 'section'
  | 'title-body'
  | 'two-column'
  | 'media-left'
  | 'media-right'
  | 'metrics-3'
  | 'quote'
  | 'blank';

export type SlideTextRole = 'title' | 'subtitle' | 'body' | 'caption' | 'quote';
export type SlideTextAlign = 'left' | 'center' | 'right';
export type SlideListStyle = 'none' | 'bullet' | 'numbered';
export type SlideStrokeStyle = 'solid' | 'dashed' | 'dotted';
export type SlideShapeKind =
  | 'rect'
  | 'rounded'
  | 'pill'
  | 'circle'
  | 'triangle'
  | 'diamond'
  | 'hexagon'
  | 'star'
  | 'arrow-right'
  | 'arrow-left'
  | 'callout'
  | 'line'
  | 'divider-dashed'
  | 'frame';
export type SlideImageFit = 'contain' | 'cover';
export type SlideChartKind = 'bar' | 'bar-h' | 'line' | 'area' | 'pie' | 'donut';
export type SlideElementAlignment = 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom';
export type SlideTransitionKind = 'none' | 'fade' | 'slide';
export type OfficialTemplateId = 'blank' | 'executive-pitch' | 'editorial-report' | 'visual-portfolio';

export interface SlideBackgroundGradient {
  from: string;
  to: string;
  angleDeg: number;
}

export interface SlideBackgroundImage {
  assetId: string;
  fitMode: SlideImageFit;
  overlayColor?: string;
  overlayOpacity?: number; // 0..0.85
}

export interface PresentationAsset {
  id: string;
  name: string;
  mime: string;
  dataUrl: string;
  sha256: string;
  widthPx: number;
  heightPx: number;
}

export interface PresentationThemeSpec {
  id: PresentationThemeId;
  nameRo: string;
  nameIt: string;
  nameEn: string;
  background: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  displayFont: string;
  bodyFont: string;
  gradientPresets: SlideBackgroundGradient[];
}

export const PRESENTATION_THEMES: Record<PresentationThemeId, PresentationThemeSpec> = {
  'editorial-ivory': {
    id: 'editorial-ivory',
    nameRo: 'Ivoriu Editorial',
    nameIt: 'Avorio Editoriale',
    nameEn: 'Editorial Ivory',
    background: '#f7f4ec',
    surface: '#efe9dc',
    ink: '#1f2320',
    muted: '#5c635d',
    accent: '#18795e',
    displayFont: 'Georgia, "Noto Serif", serif',
    bodyFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    gradientPresets: [
      { from: '#f9f6ef', to: '#e9e1cf', angleDeg: 135 },
      { from: '#eef5f1', to: '#f7f4ec', angleDeg: 160 },
    ],
  },
  'slate-executive': {
    id: 'slate-executive',
    nameRo: 'Ardezie Executiv',
    nameIt: 'Ardesia Executive',
    nameEn: 'Slate Executive',
    background: '#111827',
    surface: '#1e293b',
    ink: '#f8fafc',
    muted: '#94a3b8',
    accent: '#60a5fa',
    displayFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    bodyFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    gradientPresets: [
      { from: '#0f172a', to: '#1e293b', angleDeg: 135 },
      { from: '#111827', to: '#1d3557', angleDeg: 145 },
    ],
  },
  'minimal-white': {
    id: 'minimal-white',
    nameRo: 'Alb Minimalist',
    nameIt: 'Bianco Minimal',
    nameEn: 'Minimal White',
    background: '#ffffff',
    surface: '#f3f4f6',
    ink: '#111827',
    muted: '#6b7280',
    accent: '#2563eb',
    displayFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    bodyFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    gradientPresets: [
      { from: '#ffffff', to: '#eef2ff', angleDeg: 135 },
      { from: '#f8fafc', to: '#e2e8f0', angleDeg: 150 },
    ],
  },
  'nordic-sand': {
    id: 'nordic-sand',
    nameRo: 'Nisip Nordic',
    nameIt: 'Sabbia Nordica',
    nameEn: 'Nordic Sand',
    background: '#f4efe9',
    surface: '#e8dfd5',
    ink: '#292524',
    muted: '#78716c',
    accent: '#b45309',
    displayFont: 'Georgia, "Noto Serif", serif',
    bodyFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    gradientPresets: [
      { from: '#f7f2eb', to: '#e5d8c8', angleDeg: 135 },
      { from: '#fdf8f3', to: '#f1dec9', angleDeg: 160 },
    ],
  },
  'obsidian-amber': {
    id: 'obsidian-amber',
    nameRo: 'Obsidian & Chihlimbar',
    nameIt: 'Ossidiana e Ambra',
    nameEn: 'Obsidian Amber',
    background: '#18181b',
    surface: '#27272a',
    ink: '#fafaf9',
    muted: '#a1a1aa',
    accent: '#f59e0b',
    displayFont: 'Georgia, "Noto Serif", serif',
    bodyFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    gradientPresets: [
      { from: '#18181b', to: '#292524', angleDeg: 135 },
      { from: '#1c1917', to: '#422006', angleDeg: 145 },
    ],
  },
  'forest-sage': {
    id: 'forest-sage',
    nameRo: 'Salvie & Pădure',
    nameIt: 'Salvia e Bosco',
    nameEn: 'Forest Sage',
    background: '#14231e',
    surface: '#1e332c',
    ink: '#f0f7f4',
    muted: '#9db8ae',
    accent: '#5eead4',
    displayFont: 'Georgia, "Noto Serif", serif',
    bodyFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    gradientPresets: [
      { from: '#0f1f1a', to: '#1e3a31', angleDeg: 135 },
      { from: '#14231e', to: '#134e4a', angleDeg: 150 },
    ],
  },
  'cobalt-studio': {
    id: 'cobalt-studio',
    nameRo: 'Studio Cobalt',
    nameIt: 'Studio Cobalto',
    nameEn: 'Cobalt Studio',
    background: '#f5f8ff',
    surface: '#e6eefc',
    ink: '#0f172a',
    muted: '#475569',
    accent: '#1d4ed8',
    displayFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    bodyFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    gradientPresets: [
      { from: '#f8faff', to: '#dbeafe', angleDeg: 135 },
      { from: '#eff6ff', to: '#e0e7ff', angleDeg: 160 },
    ],
  },
  'rose-atelier': {
    id: 'rose-atelier',
    nameRo: 'Atelier Roz',
    nameIt: 'Atelier Rosa',
    nameEn: 'Rose Atelier',
    background: '#fdf7f7',
    surface: '#f5e6e8',
    ink: '#2d1c20',
    muted: '#7c5d64',
    accent: '#be185d',
    displayFont: 'Georgia, "Noto Serif", serif',
    bodyFont: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    gradientPresets: [
      { from: '#fff7f8', to: '#f7dfe3', angleDeg: 135 },
      { from: '#fdf2f8', to: '#fae8ff', angleDeg: 150 },
    ],
  },
};

export interface SlideElementBase {
  id: string;
  xPct: number; // -20..98
  yPct: number; // -20..98
  wPct: number; // 0.5..100
  hPct: number; // 0.5..100
  rotationDeg?: number;
  opacity?: number; // 0.05..1
}

export interface SlideTextElement extends SlideElementBase {
  kind: 'text';
  role: SlideTextRole;
  text: string;
  fontSizePt: number;
  fontWeight: 400 | 600 | 700;
  italic?: boolean;
  underline?: boolean;
  align: SlideTextAlign;
  listStyle?: SlideListStyle;
  lineHeight?: number;
  letterSpacingEm?: number;
  color?: string;
  fontFamily?: string;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: SlideStrokeStyle;
}

export interface SlideShapeElement extends SlideElementBase {
  kind: 'shape';
  shape: SlideShapeKind;
  fill: string;
  fillTransparent?: boolean;
  stroke?: string;
  strokeWidth?: number;
  strokeStyle?: SlideStrokeStyle;
  borderRadiusPx?: number;
}

export interface SlideImageElement extends SlideElementBase {
  kind: 'image';
  assetId: string;
  fitMode: SlideImageFit;
  borderRadiusPx?: number;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: SlideStrokeStyle;
  alt?: string;
}

export interface SlideTableElement extends SlideElementBase {
  kind: 'table';
  rows: string[][];
  headerRow: boolean;
  fontSizePt: number;
}

export interface SlideChartPoint {
  label: string;
  value: number;
  color?: string;
}

export interface SlideChartElement extends SlideElementBase {
  kind: 'chart';
  chartKind: SlideChartKind;
  title?: string;
  showValues?: boolean;
  showLegend?: boolean;
  data: SlideChartPoint[];
}

export type SlideElement = SlideTextElement | SlideShapeElement | SlideImageElement | SlideTableElement | SlideChartElement;

export interface PresentationSlide {
  id: string;
  layout: SlideLayoutKind;
  backgroundOverride?: string;
  backgroundGradient?: SlideBackgroundGradient;
  backgroundImage?: SlideBackgroundImage;
  notes: string;
  hidden?: boolean;
  elements: SlideElement[];
}

export interface PresentationDeck {
  schemaVersion: typeof PRESENTATION_SCHEMA_VERSION;
  id: string;
  revision: number;
  title: string;
  author: string;
  aspectRatio: PresentationAspectRatio;
  themeId: PresentationThemeId;
  footerText?: string;
  showSlideNumbers?: boolean;
  hideFooterOnTitle?: boolean;
  transition?: SlideTransitionKind;
  createdAt: number;
  updatedAt: number;
  assets?: Record<string, PresentationAsset>;
  slides: PresentationSlide[];
}

export interface PresentationDeckSummary {
  id: string;
  title: string;
  author: string;
  aspectRatio: PresentationAspectRatio;
  themeId: PresentationThemeId;
  slideCount: number;
  revision: number;
  updatedAt: number;
  firstSlide?: PresentationSlide;
  assets?: Record<string, PresentationAsset>;
}

export function getDeckCanvasDimensions(aspectRatio: PresentationAspectRatio): { width: number; height: number } {
  return aspectRatio === '4:3' ? { width: 1440, height: 1080 } : { width: 1920, height: 1080 };
}

export function resolveSlideBackgroundCss(slide: PresentationSlide, themeId: PresentationThemeId): string {
  if (slide.backgroundGradient) {
    const g = slide.backgroundGradient;
    return `linear-gradient(${g.angleDeg}deg, ${g.from} 0%, ${g.to} 100%)`;
  }
  if (slide.backgroundOverride) return slide.backgroundOverride;
  return (PRESENTATION_THEMES[themeId] || PRESENTATION_THEMES['editorial-ivory']).background;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function createSlideFromLayout(
  layout: SlideLayoutKind,
  themeId: PresentationThemeId,
  defaults?: { title?: string; subtitle?: string },
): PresentationSlide {
  const theme = PRESENTATION_THEMES[themeId] || PRESENTATION_THEMES['editorial-ivory'];
  const elements: SlideElement[] = [];

  if (layout === 'title') {
    elements.push(
      {
        id: makeId('el'),
        kind: 'shape',
        shape: 'line',
        xPct: 10,
        yPct: 33,
        wPct: 8,
        hPct: 1,
        fill: theme.accent,
        opacity: 1,
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'title',
        text: defaults?.title || '',
        xPct: 10,
        yPct: 36,
        wPct: 80,
        hPct: 22,
        fontSizePt: 48,
        fontWeight: 700,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'subtitle',
        text: defaults?.subtitle || '',
        xPct: 10,
        yPct: 60,
        wPct: 72,
        hPct: 14,
        fontSizePt: 22,
        fontWeight: 400,
        align: 'left',
      },
    );
  } else if (layout === 'section') {
    elements.push(
      {
        id: makeId('el'),
        kind: 'shape',
        shape: 'line',
        xPct: 44,
        yPct: 38,
        wPct: 12,
        hPct: 1,
        fill: theme.accent,
        opacity: 1,
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'title',
        text: defaults?.title || '',
        xPct: 12,
        yPct: 42,
        wPct: 76,
        hPct: 18,
        fontSizePt: 42,
        fontWeight: 700,
        align: 'center',
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'subtitle',
        text: defaults?.subtitle || '',
        xPct: 18,
        yPct: 61,
        wPct: 64,
        hPct: 10,
        fontSizePt: 18,
        fontWeight: 400,
        align: 'center',
      },
    );
  } else if (layout === 'title-body') {
    elements.push(
      {
        id: makeId('el'),
        kind: 'text',
        role: 'title',
        text: defaults?.title || '',
        xPct: 7,
        yPct: 8,
        wPct: 86,
        hPct: 13,
        fontSizePt: 34,
        fontWeight: 700,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'body',
        text: defaults?.subtitle || '',
        xPct: 7,
        yPct: 25,
        wPct: 86,
        hPct: 65,
        fontSizePt: 20,
        fontWeight: 400,
        align: 'left',
        listStyle: 'bullet',
      },
    );
  } else if (layout === 'two-column') {
    elements.push(
      {
        id: makeId('el'),
        kind: 'text',
        role: 'title',
        text: defaults?.title || '',
        xPct: 7,
        yPct: 8,
        wPct: 86,
        hPct: 13,
        fontSizePt: 32,
        fontWeight: 700,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'body',
        text: '',
        xPct: 7,
        yPct: 25,
        wPct: 41,
        hPct: 65,
        fontSizePt: 19,
        fontWeight: 400,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'body',
        text: '',
        xPct: 52,
        yPct: 25,
        wPct: 41,
        hPct: 65,
        fontSizePt: 19,
        fontWeight: 400,
        align: 'left',
      },
    );
  } else if (layout === 'media-left') {
    elements.push(
      {
        id: makeId('el'),
        kind: 'shape',
        shape: 'rounded',
        xPct: 6,
        yPct: 12,
        wPct: 42,
        hPct: 76,
        fill: theme.surface,
        stroke: theme.accent,
        strokeWidth: 1,
        opacity: 1,
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'title',
        text: defaults?.title || '',
        xPct: 53,
        yPct: 16,
        wPct: 41,
        hPct: 18,
        fontSizePt: 32,
        fontWeight: 700,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'body',
        text: defaults?.subtitle || '',
        xPct: 53,
        yPct: 37,
        wPct: 41,
        hPct: 48,
        fontSizePt: 19,
        fontWeight: 400,
        align: 'left',
      },
    );
  } else if (layout === 'media-right') {
    elements.push(
      {
        id: makeId('el'),
        kind: 'text',
        role: 'title',
        text: defaults?.title || '',
        xPct: 6,
        yPct: 16,
        wPct: 41,
        hPct: 18,
        fontSizePt: 32,
        fontWeight: 700,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'body',
        text: defaults?.subtitle || '',
        xPct: 6,
        yPct: 37,
        wPct: 41,
        hPct: 48,
        fontSizePt: 19,
        fontWeight: 400,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'shape',
        shape: 'rounded',
        xPct: 52,
        yPct: 12,
        wPct: 42,
        hPct: 76,
        fill: theme.surface,
        stroke: theme.accent,
        strokeWidth: 1,
        opacity: 1,
      },
    );
  } else if (layout === 'metrics-3') {
    elements.push(
      {
        id: makeId('el'),
        kind: 'text',
        role: 'title',
        text: defaults?.title || '',
        xPct: 7,
        yPct: 9,
        wPct: 86,
        hPct: 13,
        fontSizePt: 32,
        fontWeight: 700,
        align: 'left',
      },
      ...[7, 36.5, 66].flatMap((x) => [
        {
          id: makeId('el'),
          kind: 'shape' as const,
          shape: 'rounded' as const,
          xPct: x,
          yPct: 28,
          wPct: 27,
          hPct: 54,
          fill: theme.surface,
          opacity: 1,
        },
        {
          id: makeId('el'),
          kind: 'text' as const,
          role: 'title' as const,
          text: '00%',
          xPct: x + 2.5,
          yPct: 35,
          wPct: 22,
          hPct: 18,
          fontSizePt: 40,
          fontWeight: 700 as const,
          align: 'left' as const,
          color: theme.accent,
        },
        {
          id: makeId('el'),
          kind: 'text' as const,
          role: 'body' as const,
          text: '',
          xPct: x + 2.5,
          yPct: 55,
          wPct: 22,
          hPct: 22,
          fontSizePt: 16,
          fontWeight: 400 as const,
          align: 'left' as const,
        },
      ]),
    );
  } else if (layout === 'quote') {
    elements.push(
      {
        id: makeId('el'),
        kind: 'shape',
        shape: 'rect',
        xPct: 10,
        yPct: 28,
        wPct: 0.7,
        hPct: 36,
        fill: theme.accent,
        opacity: 1,
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'quote',
        text: defaults?.title || '',
        xPct: 14,
        yPct: 28,
        wPct: 74,
        hPct: 36,
        fontSizePt: 30,
        fontWeight: 400,
        italic: true,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'text',
        role: 'caption',
        text: defaults?.subtitle || '',
        xPct: 14,
        yPct: 67,
        wPct: 60,
        hPct: 9,
        fontSizePt: 17,
        fontWeight: 600,
        align: 'left',
      },
    );
  }

  return {
    id: makeId('slide'),
    layout,
    notes: '',
    elements,
  };
}

export function createPresentationDeck(input: {
  title: string;
  author?: string;
  aspectRatio?: PresentationAspectRatio;
  themeId?: PresentationThemeId;
}): PresentationDeck {
  const title = input.title.trim();
  if (!title) throw new Error('presentation-title-required');
  const author = (input.author || '').trim();
  const aspectRatio: PresentationAspectRatio = input.aspectRatio === '4:3' ? '4:3' : '16:9';
  const themeId: PresentationThemeId = input.themeId && PRESENTATION_THEMES[input.themeId] ? input.themeId : 'editorial-ivory';
  const now = Date.now();
  return {
    schemaVersion: PRESENTATION_SCHEMA_VERSION,
    id: makeId('deck'),
    revision: 1,
    title,
    author,
    aspectRatio,
    themeId,
    createdAt: now,
    updatedAt: now,
    assets: {},
    slides: [createSlideFromLayout('title', themeId, { title, subtitle: author })],
  };
}

function touch(deck: PresentationDeck, patch: Partial<PresentationDeck>): PresentationDeck {
  return {
    ...deck,
    ...patch,
    revision: deck.revision + 1,
    updatedAt: Date.now(),
  };
}

export function updateDeckMeta(
  deck: PresentationDeck,
  patch: Partial<Pick<PresentationDeck, 'title' | 'author' | 'aspectRatio' | 'themeId' | 'footerText' | 'showSlideNumbers' | 'hideFooterOnTitle' | 'transition'>>,
): PresentationDeck {
  const nextTitle = patch.title !== undefined ? patch.title.trim() || deck.title : deck.title;
  const nextTheme = patch.themeId && PRESENTATION_THEMES[patch.themeId] ? patch.themeId : deck.themeId;
  const nextAspect = patch.aspectRatio === '4:3' || patch.aspectRatio === '16:9' ? patch.aspectRatio : deck.aspectRatio;
  return touch(deck, {
    title: nextTitle,
    author: patch.author !== undefined ? patch.author : deck.author,
    themeId: nextTheme,
    aspectRatio: nextAspect,
    footerText: patch.footerText !== undefined ? patch.footerText : deck.footerText,
    showSlideNumbers: patch.showSlideNumbers !== undefined ? patch.showSlideNumbers : deck.showSlideNumbers,
    hideFooterOnTitle: patch.hideFooterOnTitle !== undefined ? patch.hideFooterOnTitle : deck.hideFooterOnTitle,
    transition: patch.transition !== undefined ? patch.transition : deck.transition,
  });
}

export function addSlide(
  deck: PresentationDeck,
  layout: SlideLayoutKind,
  insertAfterIndex?: number,
): { deck: PresentationDeck; slide: PresentationSlide } {
  const slide = createSlideFromLayout(layout, deck.themeId);
  const slides = [...deck.slides];
  const at = insertAfterIndex !== undefined && insertAfterIndex >= 0 && insertAfterIndex < slides.length
    ? insertAfterIndex + 1
    : slides.length;
  slides.splice(at, 0, slide);
  return { deck: touch(deck, { slides }), slide };
}

export function duplicateSlide(
  deck: PresentationDeck,
  slideId: string,
): { deck: PresentationDeck; slide: PresentationSlide | null } {
  const idx = deck.slides.findIndex((s) => s.id === slideId);
  if (idx < 0) return { deck, slide: null };
  const src = deck.slides[idx];
  const copy: PresentationSlide = {
    ...src,
    id: makeId('slide'),
    backgroundGradient: src.backgroundGradient ? { ...src.backgroundGradient } : undefined,
    elements: src.elements.map((el) =>
      el.kind === 'table'
        ? { ...el, id: makeId('el'), rows: el.rows.map((r) => [...r]) }
        : { ...el, id: makeId('el') },
    ),
  };
  const slides = [...deck.slides];
  slides.splice(idx + 1, 0, copy);
  return { deck: touch(deck, { slides }), slide: copy };
}

export function deleteSlide(deck: PresentationDeck, slideId: string): PresentationDeck {
  if (deck.slides.length <= 1) return deck;
  const slides = deck.slides.filter((s) => s.id !== slideId);
  if (slides.length === deck.slides.length) return deck;
  return touch(deck, { slides });
}

export function reorderSlides(deck: PresentationDeck, fromId: string, toId: string): PresentationDeck {
  if (fromId === toId) return deck;
  const fromIdx = deck.slides.findIndex((s) => s.id === fromId);
  const toIdx = deck.slides.findIndex((s) => s.id === toId);
  if (fromIdx < 0 || toIdx < 0) return deck;
  const slides = [...deck.slides];
  const [moved] = slides.splice(fromIdx, 1);
  slides.splice(toIdx, 0, moved);
  return touch(deck, { slides });
}

export function updateSlide(
  deck: PresentationDeck,
  slideId: string,
  patch: Partial<Pick<PresentationSlide, 'notes' | 'hidden' | 'backgroundOverride' | 'backgroundGradient' | 'backgroundImage'>>,
): PresentationDeck {
  const slides = deck.slides.map((s) => (s.id === slideId ? { ...s, ...patch } : s));
  return touch(deck, { slides });
}

export function applyBackgroundToAllSlides(deck: PresentationDeck, sourceSlideId: string): PresentationDeck {
  const src = deck.slides.find((s) => s.id === sourceSlideId);
  if (!src) return deck;
  const slides = deck.slides.map((s) => ({
    ...s,
    backgroundOverride: src.backgroundOverride,
    backgroundGradient: src.backgroundGradient ? { ...src.backgroundGradient } : undefined,
    backgroundImage: src.backgroundImage ? { ...src.backgroundImage } : undefined,
  }));
  return touch(deck, { slides });
}

export function setImageElementAsSlideBackground(
  deck: PresentationDeck,
  slideId: string,
  elementId: string,
  overlayOpacity = 0.28,
): PresentationDeck {
  const slide = deck.slides.find((s) => s.id === slideId);
  const el = slide?.elements.find((e) => e.id === elementId);
  if (!slide || !el || el.kind !== 'image') return deck;
  const theme = PRESENTATION_THEMES[deck.themeId] || PRESENTATION_THEMES['editorial-ivory'];
  const bgImg: SlideBackgroundImage = {
    assetId: el.assetId,
    fitMode: 'cover',
    overlayColor: theme.background,
    overlayOpacity: clamp(overlayOpacity, 0, 0.85),
  };
  const slides = deck.slides.map((s) =>
    s.id === slideId
      ? {
          ...s,
          backgroundOverride: undefined,
          backgroundGradient: undefined,
          backgroundImage: bgImg,
          elements: s.elements.filter((item) => item.id !== elementId),
        }
      : s,
  );
  return touch(deck, { slides });
}

export function setSlideBackgroundImageAsset(
  deck: PresentationDeck,
  slideId: string,
  assetInput: Omit<PresentationAsset, 'id'>,
  overlayOpacity = 0.28,
): PresentationDeck {
  if (!deck.slides.some((s) => s.id === slideId)) return deck;
  const reg = registerDeckAsset(deck, assetInput);
  const theme = PRESENTATION_THEMES[deck.themeId] || PRESENTATION_THEMES['editorial-ivory'];
  return updateSlide(reg.deck, slideId, {
    backgroundOverride: undefined,
    backgroundGradient: undefined,
    backgroundImage: {
      assetId: reg.asset.id,
      fitMode: 'cover',
      overlayColor: theme.background,
      overlayOpacity: clamp(overlayOpacity, 0, 0.85),
    },
  });
}

export function applySlideLayout(
  deck: PresentationDeck,
  slideId: string,
  layout: SlideLayoutKind,
): PresentationDeck {
  const target = deck.slides.find((s) => s.id === slideId);
  if (!target || target.layout === layout) return deck;
  const existingTitle = target.elements.find((e): e is SlideTextElement => e.kind === 'text' && (e.role === 'title' || e.role === 'quote'))?.text || '';
  const existingSub = target.elements.find((e): e is SlideTextElement => e.kind === 'text' && (e.role === 'subtitle' || e.role === 'body' || e.role === 'caption'))?.text || '';
  const fresh = createSlideFromLayout(layout, deck.themeId, { title: existingTitle, subtitle: existingSub });
  const slides = deck.slides.map((s) =>
    s.id === slideId
      ? { ...s, layout, elements: fresh.elements }
      : s,
  );
  return touch(deck, { slides });
}

export function registerDeckAsset(
  deck: PresentationDeck,
  assetInput: Omit<PresentationAsset, 'id'>,
): { deck: PresentationDeck; asset: PresentationAsset } {
  const assets = { ...(deck.assets || {}) };
  // Deduplicate by SHA-256 hash so identical images are never stored twice
  const existing = Object.values(assets).find((a) => a.sha256 === assetInput.sha256);
  if (existing) {
    return { deck, asset: existing };
  }
  const asset: PresentationAsset = {
    ...assetInput,
    id: makeId('asset'),
  };
  assets[asset.id] = asset;
  return { deck: touch(deck, { assets }), asset };
}

export function addTextElement(
  deck: PresentationDeck,
  slideId: string,
  text = '',
  opts?: { listStyle?: SlideListStyle; role?: SlideTextRole; fontSizePt?: number },
): { deck: PresentationDeck; element: SlideTextElement | null } {
  const exists = deck.slides.some((s) => s.id === slideId);
  if (!exists) return { deck, element: null };
  const element: SlideTextElement = {
    id: makeId('el'),
    kind: 'text',
    role: opts?.role || 'body',
    text,
    xPct: 14,
    yPct: 30,
    wPct: 54,
    hPct: opts?.listStyle && opts.listStyle !== 'none' ? 32 : 16,
    fontSizePt: opts?.fontSizePt || 22,
    fontWeight: 400,
    align: 'left',
    listStyle: opts?.listStyle || 'none',
  };
  const slides = deck.slides.map((s) => (s.id === slideId ? { ...s, elements: [...s.elements, element] } : s));
  return { deck: touch(deck, { slides }), element };
}

export function addShapeElement(
  deck: PresentationDeck,
  slideId: string,
  shape: SlideShapeKind = 'rounded',
): { deck: PresentationDeck; element: SlideShapeElement | null } {
  const exists = deck.slides.some((s) => s.id === slideId);
  if (!exists) return { deck, element: null };
  const theme = PRESENTATION_THEMES[deck.themeId] || PRESENTATION_THEMES['editorial-ivory'];
  const isLine = shape === 'line' || shape === 'divider-dashed';
  const isFrame = shape === 'frame';
  const isPill = shape === 'pill';
  const isArrow = shape === 'arrow-right' || shape === 'arrow-left';
  const element: SlideShapeElement = {
    id: makeId('el'),
    kind: 'shape',
    shape,
    xPct: isLine ? 25 : 35,
    yPct: isLine ? 48 : 34,
    wPct: isLine ? 50 : isFrame ? 44 : isArrow ? 26 : 24,
    hPct: isLine ? 2 : isFrame ? 40 : isPill ? 10 : isArrow ? 14 : 24,
    fill: isLine ? theme.accent : theme.surface,
    fillTransparent: isFrame,
    stroke: isLine ? theme.accent : theme.accent,
    strokeWidth: isLine ? 3 : isFrame ? 3 : 2,
    strokeStyle: shape === 'divider-dashed' ? 'dashed' : 'solid',
    borderRadiusPx: shape === 'rounded' ? 14 : isFrame ? 10 : 0,
    opacity: 1,
  };
  const slides = deck.slides.map((s) => (s.id === slideId ? { ...s, elements: [...s.elements, element] } : s));
  return { deck: touch(deck, { slides }), element };
}

export function addImageElement(
  deck: PresentationDeck,
  slideId: string,
  assetInput: Omit<PresentationAsset, 'id'>,
): { deck: PresentationDeck; element: SlideImageElement | null } {
  if (!deck.slides.some((s) => s.id === slideId)) return { deck, element: null };
  const reg = registerDeckAsset(deck, assetInput);
  const ratio = assetInput.widthPx / Math.max(1, assetInput.heightPx);
  const wPct = clamp(Math.round(40 * Math.min(1.4, Math.max(0.65, ratio))), 18, 66);
  const hPct = clamp(Math.round((wPct * (16 / 9)) / Math.max(0.4, ratio)), 20, 74);
  const element: SlideImageElement = {
    id: makeId('el'),
    kind: 'image',
    assetId: reg.asset.id,
    fitMode: 'contain',
    borderRadiusPx: 8,
    alt: assetInput.name,
    xPct: Math.round((100 - wPct) / 2),
    yPct: Math.round((100 - hPct) / 2),
    wPct,
    hPct,
    opacity: 1,
  };
  const slides = reg.deck.slides.map((s) => (s.id === slideId ? { ...s, elements: [...s.elements, element] } : s));
  return { deck: touch(reg.deck, { slides }), element };
}

export function addTableElement(
  deck: PresentationDeck,
  slideId: string,
  rowCount = 3,
  colCount = 3,
): { deck: PresentationDeck; element: SlideTableElement | null } {
  if (!deck.slides.some((s) => s.id === slideId)) return { deck, element: null };
  const r = clamp(rowCount, 1, 12);
  const c = clamp(colCount, 1, 8);
  const rows: string[][] = Array.from({ length: r }, (_, ri) =>
    Array.from({ length: c }, (_, ci) => (ri === 0 ? `Col ${ci + 1}` : '')),
  );
  const element: SlideTableElement = {
    id: makeId('el'),
    kind: 'table',
    rows,
    headerRow: true,
    fontSizePt: 15,
    xPct: 12,
    yPct: 26,
    wPct: 76,
    hPct: 44,
    opacity: 1,
  };
  const slides = deck.slides.map((s) => (s.id === slideId ? { ...s, elements: [...s.elements, element] } : s));
  return { deck: touch(deck, { slides }), element };
}

export function addChartElement(
  deck: PresentationDeck,
  slideId: string,
  chartKind: SlideChartKind = 'bar',
): { deck: PresentationDeck; element: SlideChartElement | null } {
  if (!deck.slides.some((s) => s.id === slideId)) return { deck, element: null };
  const element: SlideChartElement = {
    id: makeId('el'),
    kind: 'chart',
    chartKind,
    title: '',
    showValues: true,
    showLegend: chartKind === 'pie' || chartKind === 'donut',
    data: [
      { label: 'Q1', value: 42 },
      { label: 'Q2', value: 68 },
      { label: 'Q3', value: 55 },
      { label: 'Q4', value: 86 },
    ],
    xPct: 16,
    yPct: 22,
    wPct: 68,
    hPct: 58,
    opacity: 1,
  };
  const slides = deck.slides.map((s) => (s.id === slideId ? { ...s, elements: [...s.elements, element] } : s));
  return { deck: touch(deck, { slides }), element };
}

export function updateSlideElement(
  deck: PresentationDeck,
  slideId: string,
  elementId: string,
  patch: Partial<SlideTextElement> & Partial<SlideShapeElement> & Partial<SlideImageElement> & Partial<SlideTableElement> & Partial<SlideChartElement>,
): PresentationDeck {
  const slides = deck.slides.map((s) => {
    if (s.id !== slideId) return s;
    return {
      ...s,
      elements: s.elements.map((el) => {
        if (el.id !== elementId) return el;
        const next = { ...el, ...patch } as SlideElement;
        next.xPct = clamp(Number.isFinite(next.xPct) ? next.xPct : el.xPct, -20, 98);
        next.yPct = clamp(Number.isFinite(next.yPct) ? next.yPct : el.yPct, -20, 98);
        next.wPct = clamp(Number.isFinite(next.wPct) ? next.wPct : el.wPct, 0.5, 100);
        next.hPct = clamp(Number.isFinite(next.hPct) ? next.hPct : el.hPct, 0.5, 100);
        if (next.opacity !== undefined) next.opacity = clamp(next.opacity, 0.05, 1);
        if (next.rotationDeg !== undefined) next.rotationDeg = clamp(Number(next.rotationDeg) || 0, -360, 360);
        if (next.kind === 'text') {
          next.fontSizePt = clamp(Number.isFinite(next.fontSizePt) ? next.fontSizePt : 20, 8, 144);
          if (next.lineHeight !== undefined) next.lineHeight = clamp(next.lineHeight, 0.9, 2.4);
          if (next.letterSpacingEm !== undefined) next.letterSpacingEm = clamp(next.letterSpacingEm, -0.1, 0.4);
        }
        if (next.kind === 'table') {
          next.fontSizePt = clamp(Number.isFinite(next.fontSizePt) ? next.fontSizePt : 15, 8, 48);
        }
        return next;
      }),
    };
  });
  return touch(deck, { slides });
}

export function alignElementOnSlide(
  deck: PresentationDeck,
  slideId: string,
  elementId: string,
  alignment: SlideElementAlignment,
): PresentationDeck {
  const slide = deck.slides.find((s) => s.id === slideId);
  const el = slide?.elements.find((e) => e.id === elementId);
  if (!slide || !el) return deck;
  const margin = 6;
  let xPct = el.xPct;
  let yPct = el.yPct;
  if (alignment === 'left') xPct = margin;
  else if (alignment === 'center-h') xPct = Math.round(((100 - el.wPct) / 2) * 2) / 2;
  else if (alignment === 'right') xPct = Math.round((100 - margin - el.wPct) * 2) / 2;
  else if (alignment === 'top') yPct = margin;
  else if (alignment === 'center-v') yPct = Math.round(((100 - el.hPct) / 2) * 2) / 2;
  else if (alignment === 'bottom') yPct = Math.round((100 - margin - el.hPct) * 2) / 2;
  return updateSlideElement(deck, slideId, elementId, { xPct, yPct });
}

export function deleteSlideElement(deck: PresentationDeck, slideId: string, elementId: string): PresentationDeck {
  const slides = deck.slides.map((s) =>
    s.id === slideId ? { ...s, elements: s.elements.filter((e) => e.id !== elementId) } : s,
  );
  return touch(deck, { slides });
}

export function duplicateSlideElement(
  deck: PresentationDeck,
  slideId: string,
  elementId: string,
): { deck: PresentationDeck; element: SlideElement | null } {
  const slide = deck.slides.find((s) => s.id === slideId);
  const src = slide?.elements.find((e) => e.id === elementId);
  if (!slide || !src) return { deck, element: null };
  const copy: SlideElement =
    src.kind === 'table'
      ? { ...src, id: makeId('el'), rows: src.rows.map((r) => [...r]), xPct: clamp(src.xPct + 3, 0, 92), yPct: clamp(src.yPct + 3, 0, 92) }
      : { ...src, id: makeId('el'), xPct: clamp(src.xPct + 3, 0, 92), yPct: clamp(src.yPct + 3, 0, 92) };
  const slides = deck.slides.map((s) => (s.id === slideId ? { ...s, elements: [...s.elements, copy] } : s));
  return { deck: touch(deck, { slides }), element: copy };
}

export function moveElementLayer(
  deck: PresentationDeck,
  slideId: string,
  elementId: string,
  direction: 'forward' | 'backward',
): PresentationDeck {
  const slides = deck.slides.map((s) => {
    if (s.id !== slideId) return s;
    const idx = s.elements.findIndex((e) => e.id === elementId);
    if (idx < 0) return s;
    const nextIdx = direction === 'forward' ? Math.min(s.elements.length - 1, idx + 1) : Math.max(0, idx - 1);
    if (nextIdx === idx) return s;
    const elements = [...s.elements];
    const [item] = elements.splice(idx, 1);
    elements.splice(nextIdx, 0, item);
    return { ...s, elements };
  });
  return touch(deck, { slides });
}

const VALID_LAYOUTS = new Set<SlideLayoutKind>(['title', 'section', 'title-body', 'two-column', 'media-left', 'media-right', 'metrics-3', 'quote', 'blank']);
const VALID_SHAPES = new Set<SlideShapeKind>(['rect', 'rounded', 'pill', 'circle', 'triangle', 'diamond', 'hexagon', 'star', 'arrow-right', 'arrow-left', 'callout', 'line', 'divider-dashed', 'frame']);
const VALID_CHARTS = new Set<SlideChartKind>(['bar', 'bar-h', 'line', 'area', 'pie', 'donut']);
const VALID_STROKES = new Set<SlideStrokeStyle>(['solid', 'dashed', 'dotted']);
const VALID_ROLES = new Set<SlideTextRole>(['title', 'subtitle', 'body', 'caption', 'quote']);
const VALID_ALIGNS = new Set<SlideTextAlign>(['left', 'center', 'right']);
const VALID_LISTS = new Set<SlideListStyle>(['none', 'bullet', 'numbered']);

export function validatePresentationDeck(raw: unknown): PresentationDeck {
  if (!raw || typeof raw !== 'object') throw new Error('presentation-invalid-root');
  const d = raw as Record<string, unknown>;
  if (d.schemaVersion !== PRESENTATION_SCHEMA_VERSION) {
    throw new Error(`presentation-unsupported-schema:${String(d.schemaVersion)}`);
  }
  if (typeof d.id !== 'string' || !d.id.trim()) throw new Error('presentation-invalid-id');
  if (typeof d.title !== 'string' || !d.title.trim()) throw new Error('presentation-invalid-title');
  if (typeof d.revision !== 'number' || !Number.isInteger(d.revision) || d.revision < 1) {
    throw new Error('presentation-invalid-revision');
  }
  const aspectRatio: PresentationAspectRatio = d.aspectRatio === '4:3' ? '4:3' : d.aspectRatio === '16:9' ? '16:9' : (() => { throw new Error('presentation-invalid-aspect'); })();
  const themeId = typeof d.themeId === 'string' && d.themeId in PRESENTATION_THEMES
    ? (d.themeId as PresentationThemeId)
    : (() => { throw new Error('presentation-invalid-theme'); })();
  if (!Array.isArray(d.slides) || d.slides.length === 0) throw new Error('presentation-empty-slides');

  const assets: Record<string, PresentationAsset> = {};
  if (d.assets && typeof d.assets === 'object') {
    for (const [aid, rawA] of Object.entries(d.assets as Record<string, unknown>)) {
      if (!rawA || typeof rawA !== 'object') continue;
      const a = rawA as Record<string, unknown>;
      if (typeof a.dataUrl === 'string' && typeof a.sha256 === 'string') {
        assets[aid] = {
          id: typeof a.id === 'string' ? a.id : aid,
          name: typeof a.name === 'string' ? a.name : 'image',
          mime: typeof a.mime === 'string' ? a.mime : 'image/png',
          dataUrl: a.dataUrl,
          sha256: a.sha256,
          widthPx: Math.max(1, Number(a.widthPx) || 1),
          heightPx: Math.max(1, Number(a.heightPx) || 1),
        };
      }
    }
  }

  const seenSlideIds = new Set<string>();
  const slides: PresentationSlide[] = d.slides.map((rawSlide) => {
    if (!rawSlide || typeof rawSlide !== 'object') throw new Error('presentation-invalid-slide');
    const s = rawSlide as Record<string, unknown>;
    if (typeof s.id !== 'string' || !s.id.trim() || seenSlideIds.has(s.id)) throw new Error('presentation-duplicate-slide-id');
    seenSlideIds.add(s.id);
    const layout = VALID_LAYOUTS.has(s.layout as SlideLayoutKind) ? (s.layout as SlideLayoutKind) : 'blank';
    if (!Array.isArray(s.elements)) throw new Error('presentation-invalid-elements');
    const seenElIds = new Set<string>();
    const elements: SlideElement[] = s.elements.map((rawEl) => {
      if (!rawEl || typeof rawEl !== 'object') throw new Error('presentation-invalid-element');
      const e = rawEl as Record<string, unknown>;
      if (typeof e.id !== 'string' || !e.id.trim() || seenElIds.has(e.id)) throw new Error('presentation-duplicate-element-id');
      seenElIds.add(e.id);
      const xPct = Number(e.xPct);
      const yPct = Number(e.yPct);
      const wPct = Number(e.wPct);
      const hPct = Number(e.hPct);
      if (![xPct, yPct, wPct, hPct].every(Number.isFinite)) throw new Error('presentation-invalid-geometry');
      const base: SlideElementBase = {
        id: e.id,
        xPct: clamp(xPct, -20, 98),
        yPct: clamp(yPct, -20, 98),
        wPct: clamp(wPct, 0.5, 100),
        hPct: clamp(hPct, 0.5, 100),
        rotationDeg: typeof e.rotationDeg === 'number' && Number.isFinite(e.rotationDeg) ? clamp(e.rotationDeg, -360, 360) : 0,
        opacity: typeof e.opacity === 'number' && Number.isFinite(e.opacity) ? clamp(e.opacity, 0.05, 1) : 1,
      };
      if (e.kind === 'text') {
        return {
          ...base,
          kind: 'text',
          role: VALID_ROLES.has(e.role as SlideTextRole) ? (e.role as SlideTextRole) : 'body',
          text: typeof e.text === 'string' ? e.text : '',
          fontSizePt: clamp(Number(e.fontSizePt) || 20, 8, 144),
          fontWeight: e.fontWeight === 700 ? 700 : e.fontWeight === 600 ? 600 : 400,
          italic: Boolean(e.italic),
          underline: Boolean(e.underline),
          align: VALID_ALIGNS.has(e.align as SlideTextAlign) ? (e.align as SlideTextAlign) : 'left',
          listStyle: VALID_LISTS.has(e.listStyle as SlideListStyle) ? (e.listStyle as SlideListStyle) : 'none',
          lineHeight: typeof e.lineHeight === 'number' && Number.isFinite(e.lineHeight) ? clamp(e.lineHeight, 0.9, 2.4) : undefined,
          letterSpacingEm: typeof e.letterSpacingEm === 'number' && Number.isFinite(e.letterSpacingEm) ? clamp(e.letterSpacingEm, -0.1, 0.4) : undefined,
          color: typeof e.color === 'string' ? e.color : undefined,
          fontFamily: typeof e.fontFamily === 'string' ? e.fontFamily : undefined,
          borderColor: typeof e.borderColor === 'string' ? e.borderColor : undefined,
          borderWidth: typeof e.borderWidth === 'number' && Number.isFinite(e.borderWidth) ? clamp(e.borderWidth, 0, 16) : 0,
          borderStyle: VALID_STROKES.has(e.borderStyle as SlideStrokeStyle) ? (e.borderStyle as SlideStrokeStyle) : 'solid',
        };
      }
      if (e.kind === 'shape') {
        return {
          ...base,
          kind: 'shape',
          shape: VALID_SHAPES.has(e.shape as SlideShapeKind) ? (e.shape as SlideShapeKind) : 'rect',
          fill: typeof e.fill === 'string' ? e.fill : '#e5e7eb',
          fillTransparent: Boolean(e.fillTransparent),
          stroke: typeof e.stroke === 'string' ? e.stroke : undefined,
          strokeWidth: typeof e.strokeWidth === 'number' && Number.isFinite(e.strokeWidth) ? clamp(e.strokeWidth, 0, 16) : 0,
          strokeStyle: VALID_STROKES.has(e.strokeStyle as SlideStrokeStyle) ? (e.strokeStyle as SlideStrokeStyle) : 'solid',
          borderRadiusPx: typeof e.borderRadiusPx === 'number' && Number.isFinite(e.borderRadiusPx) ? clamp(e.borderRadiusPx, 0, 120) : undefined,
        };
      }
      if (e.kind === 'image') {
        if (typeof e.assetId !== 'string' || !e.assetId.trim()) throw new Error('presentation-invalid-image-asset');
        return {
          ...base,
          kind: 'image',
          assetId: e.assetId,
          fitMode: e.fitMode === 'cover' ? 'cover' : 'contain',
          borderRadiusPx: typeof e.borderRadiusPx === 'number' && Number.isFinite(e.borderRadiusPx) ? clamp(e.borderRadiusPx, 0, 999) : 0,
          borderColor: typeof e.borderColor === 'string' ? e.borderColor : undefined,
          borderWidth: typeof e.borderWidth === 'number' && Number.isFinite(e.borderWidth) ? clamp(e.borderWidth, 0, 16) : 0,
          borderStyle: VALID_STROKES.has(e.borderStyle as SlideStrokeStyle) ? (e.borderStyle as SlideStrokeStyle) : 'solid',
          alt: typeof e.alt === 'string' ? e.alt : undefined,
        };
      }
      if (e.kind === 'table') {
        if (!Array.isArray(e.rows) || e.rows.length === 0) throw new Error('presentation-invalid-table');
        const rows = e.rows.map((r) => (Array.isArray(r) ? r.map((cell) => String(cell ?? '')) : ['']));
        return {
          ...base,
          kind: 'table',
          rows,
          headerRow: Boolean(e.headerRow),
          fontSizePt: clamp(Number(e.fontSizePt) || 15, 8, 48),
        };
      }
      if (e.kind === 'chart') {
        const rawData = Array.isArray(e.data) ? e.data : [];
        const data: SlideChartPoint[] = rawData.length > 0
          ? rawData.map((pt, idx) => {
              const p = (pt && typeof pt === 'object' ? pt : {}) as Record<string, unknown>;
              return {
                label: typeof p.label === 'string' ? p.label : `Item ${idx + 1}`,
                value: Number.isFinite(Number(p.value)) ? Number(p.value) : 0,
                color: typeof p.color === 'string' ? p.color : undefined,
              };
            })
          : [{ label: 'A', value: 50 }];
        return {
          ...base,
          kind: 'chart',
          chartKind: VALID_CHARTS.has(e.chartKind as SlideChartKind) ? (e.chartKind as SlideChartKind) : 'bar',
          title: typeof e.title === 'string' ? e.title : undefined,
          showValues: e.showValues !== false,
          showLegend: Boolean(e.showLegend),
          data,
        };
      }
      throw new Error('presentation-unknown-element-kind');
    });

    let backgroundGradient: SlideBackgroundGradient | undefined;
    if (s.backgroundGradient && typeof s.backgroundGradient === 'object') {
      const g = s.backgroundGradient as Record<string, unknown>;
      if (typeof g.from === 'string' && typeof g.to === 'string') {
        backgroundGradient = {
          from: g.from,
          to: g.to,
          angleDeg: typeof g.angleDeg === 'number' && Number.isFinite(g.angleDeg) ? clamp(g.angleDeg, 0, 360) : 135,
        };
      }
    }

    let backgroundImage: SlideBackgroundImage | undefined;
    if (s.backgroundImage && typeof s.backgroundImage === 'object') {
      const bi = s.backgroundImage as Record<string, unknown>;
      if (typeof bi.assetId === 'string' && bi.assetId.trim()) {
        backgroundImage = {
          assetId: bi.assetId,
          fitMode: bi.fitMode === 'contain' ? 'contain' : 'cover',
          overlayColor: typeof bi.overlayColor === 'string' ? bi.overlayColor : undefined,
          overlayOpacity: typeof bi.overlayOpacity === 'number' && Number.isFinite(bi.overlayOpacity) ? clamp(bi.overlayOpacity, 0, 0.85) : 0,
        };
      }
    }

    return {
      id: s.id,
      layout,
      backgroundOverride: typeof s.backgroundOverride === 'string' ? s.backgroundOverride : undefined,
      backgroundGradient,
      backgroundImage,
      notes: typeof s.notes === 'string' ? s.notes : '',
      hidden: Boolean(s.hidden),
      elements,
    };
  });

  return {
    schemaVersion: PRESENTATION_SCHEMA_VERSION,
    id: d.id,
    revision: d.revision,
    title: d.title.trim(),
    author: typeof d.author === 'string' ? d.author : '',
    aspectRatio,
    themeId,
    footerText: typeof d.footerText === 'string' ? d.footerText : undefined,
    showSlideNumbers: Boolean(d.showSlideNumbers),
    hideFooterOnTitle: d.hideFooterOnTitle !== false,
    transition: d.transition === 'fade' || d.transition === 'slide' ? d.transition : 'none',
    createdAt: typeof d.createdAt === 'number' && Number.isFinite(d.createdAt) ? d.createdAt : Date.now(),
    updatedAt: typeof d.updatedAt === 'number' && Number.isFinite(d.updatedAt) ? d.updatedAt : Date.now(),
    assets,
    slides,
  };
}

export interface OfficialPresentationTemplate {
  id: Exclude<OfficialTemplateId, 'blank'>;
  themeId: PresentationThemeId;
  slideCount: number;
  nameRo: string;
  nameIt: string;
  nameEn: string;
  descRo: string;
  descIt: string;
  descEn: string;
}

export const OFFICIAL_PRESENTATION_TEMPLATES: OfficialPresentationTemplate[] = [
  {
    id: 'executive-pitch',
    themeId: 'slate-executive',
    slideCount: 5,
    nameRo: 'Pitch Executiv',
    nameIt: 'Pitch Executive',
    nameEn: 'Executive Pitch',
    descRo: 'Copertă, agendă, 3 indicatori KPI, strategie în 2 coloane și concluzie.',
    descIt: 'Copertina, agenda, 3 KPI, strategia a 2 colonne e conclusione.',
    descEn: 'Cover, agenda, 3 KPI metrics, two-column strategy & closing.',
  },
  {
    id: 'editorial-report',
    themeId: 'editorial-ivory',
    slideCount: 5,
    nameRo: 'Raport Editorial',
    nameIt: 'Report Editoriale',
    nameEn: 'Editorial Report',
    descRo: 'Copertă caldă, rezumat cu listă, secțiune, tabel rezultate și citat.',
    descIt: 'Copertina avorio, sommario, sezione, tabella risultati e citazione.',
    descEn: 'Warm cover, executive summary, section divider, data table & quote.',
  },
  {
    id: 'visual-portfolio',
    themeId: 'nordic-sand',
    slideCount: 4,
    nameRo: 'Portofoliu Vizual',
    nameIt: 'Portfolio Visivo',
    nameEn: 'Visual Portfolio',
    descRo: 'Copertă minimalistă, 2 slide-uri media + text și slide de încheiere.',
    descIt: 'Copertina minimale, 2 slide media + testo e chiusura.',
    descEn: 'Minimal cover, two media + narrative slides & closing slide.',
  },
];

export function createPresentationFromTemplate(input: {
  templateId: OfficialTemplateId;
  title: string;
  author?: string;
  aspectRatio?: PresentationAspectRatio;
  themeId?: PresentationThemeId;
  locale?: string;
}): PresentationDeck {
  const loc = input.locale === 'it' ? 'it' : input.locale === 'ro' ? 'ro' : 'en';
  const pick = (ro: string, it: string, en: string) => (loc === 'ro' ? ro : loc === 'it' ? it : en);
  if (input.templateId === 'blank') {
    return createPresentationDeck(input);
  }

  const tpl = OFFICIAL_PRESENTATION_TEMPLATES.find((t) => t.id === input.templateId);
  const themeId = input.themeId || tpl?.themeId || 'editorial-ivory';
  const theme = PRESENTATION_THEMES[themeId];
  let deck = createPresentationDeck({
    title: input.title,
    author: input.author,
    aspectRatio: input.aspectRatio,
    themeId,
  });
  deck = updateDeckMeta(deck, { showSlideNumbers: true, hideFooterOnTitle: true, transition: 'fade', footerText: input.title.trim() });

  if (input.templateId === 'executive-pitch') {
    const s2 = createSlideFromLayout('title-body', themeId, {
      title: pick('Context & Obiective', 'Contesto e Obiettivi', 'Context & Objectives'),
      subtitle: pick(
        'Obiectivul principal al trimestrului\nProvocarea cheie identificată\nDirecția propusă și impactul estimat',
        'Obiettivo principale del trimestre\nSfida chiave identificata\nDirezione proposta e impatto stimato',
        'Primary quarterly objective\nKey challenge identified\nProposed direction & expected impact',
      ),
    });
    const s3 = createSlideFromLayout('metrics-3', themeId, {
      title: pick('Indicatori cheie', 'Indicatori chiave', 'Key Metrics'),
    });
    const kpiValues = ['+34%', '99.4%', '2.4×'];
    const kpiLabels = [
      pick('Creștere anuală', 'Crescita annua', 'YoY Growth'),
      pick('Disponibilitate', 'Affidabilità', 'Reliability'),
      pick('Eficiență operare', 'Efficienza operativa', 'Operational efficiency'),
    ];
    let kIdx = 0;
    let lIdx = 0;
    s3.elements = s3.elements.map((el) => {
      if (el.kind === 'text' && el.text === '00%') return { ...el, text: kpiValues[kIdx++] || '00%' };
      if (el.kind === 'text' && el.role === 'body' && !el.text) return { ...el, text: kpiLabels[lIdx++] || '' };
      return el;
    });
    const s4 = createSlideFromLayout('two-column', themeId, {
      title: pick('Strategie & Execuție', 'Strategia ed Esecuzione', 'Strategy & Execution'),
    });
    let colIdx = 0;
    s4.elements = s4.elements.map((el) => {
      if (el.kind === 'text' && el.role === 'body') {
        colIdx++;
        return {
          ...el,
          listStyle: 'bullet' as const,
          text: colIdx === 1
            ? pick('Consolidare produs de bază\nOptimizare flux de lucru\nAutomatizare verificare', 'Consolidamento prodotto\nOttimizzazione flusso\nAutomazione verifiche', 'Core product consolidation\nWorkflow optimization\nAutomated verification')
            : pick('Extindere piețe europene\nParteneriate strategice\nSuport dedicat clienților', 'Espansione europea\nPartnership strategiche\nSupporto dedicato', 'European expansion\nStrategic partnerships\nDedicated customer support'),
        };
      }
      return el;
    });
    const s5 = createSlideFromLayout('section', themeId, {
      title: pick('Următorii pași', 'Prossimi passi', 'Next Steps'),
      subtitle: input.author || pick('Întrebări & discuții', 'Domande e discussione', 'Questions & Discussion'),
    });
    s5.backgroundGradient = { ...theme.gradientPresets[0] };
    deck = { ...deck, slides: [deck.slides[0], s2, s3, s4, s5] };
  } else if (input.templateId === 'editorial-report') {
    const s2 = createSlideFromLayout('title-body', themeId, {
      title: pick('Rezumat Executiv', 'Sommario Esecutivo', 'Executive Summary'),
      subtitle: pick(
        'Rezultate principale obținute în perioada analizată\nObservații esențiale din teren\nRecomandări pentru etapa următoare',
        'Risultati principali nel periodo analizzato\nOsservazioni essenziali\nRaccomandazioni per la fase successiva',
        'Key outcomes achieved this period\nEssential field findings\nRecommendations for next phase',
      ),
    });
    const s3 = createSlideFromLayout('section', themeId, {
      title: pick('Analiză & Date', 'Analisi e Dati', 'Analysis & Data'),
      subtitle: pick('Secțiunea 02', 'Sezione 02', 'Section 02'),
    });
    const s4 = createSlideFromLayout('blank', themeId);
    s4.elements.push(
      {
        id: makeId('el'),
        kind: 'text',
        role: 'title',
        text: pick('Rezultate comparative', 'Risultati comparativi', 'Comparative Results'),
        xPct: 7,
        yPct: 8,
        wPct: 86,
        hPct: 12,
        fontSizePt: 32,
        fontWeight: 700,
        align: 'left',
      },
      {
        id: makeId('el'),
        kind: 'table',
        xPct: 7,
        yPct: 24,
        wPct: 86,
        hPct: 54,
        headerRow: true,
        fontSizePt: 16,
        rows: [
          [pick('Indicator', 'Indicatore', 'Metric'), 'Q1', 'Q2', 'Q3'],
          [pick('Proiecte finalizate', 'Progetti completati', 'Completed projects'), '14', '19', '26'],
          [pick('Timp mediu livrare', 'Tempo medio consegna', 'Avg. delivery time'), '5.2 d', '4.1 d', '3.4 d'],
          [pick('Satisfacție', 'Soddisfazione', 'Satisfaction'), '92%', '95%', '98%'],
        ],
      },
    );
    const s5 = createSlideFromLayout('quote', themeId, {
      title: pick('„Simplitatea este forma supremă a rafinamentului editorial.”', '«La semplicità è la forma suprema della raffinatezza.»', '“Simplicity is the ultimate sophistication in editorial craft.”'),
      subtitle: input.author || 'Sapira Desk',
    });
    deck = { ...deck, slides: [deck.slides[0], s2, s3, s4, s5] };
  } else if (input.templateId === 'visual-portfolio') {
    const s2 = createSlideFromLayout('media-left', themeId, {
      title: pick('Concept & Direcție', 'Concetto e Direzione', 'Concept & Direction'),
      subtitle: pick(
        'Înlocuiește zona din stânga cu o imagine locală sau apasă „Imagine” din bară pentru a adăuga lucrarea ta.',
        'Sostituisci l’area a sinistra con una tua immagine locale dal pulsante Immagine.',
        'Add your local artwork using the Image button in the toolbar to complete this showcase slide.',
      ),
    });
    const s3 = createSlideFromLayout('media-right', themeId, {
      title: pick('Detalii de execuție', 'Dettagli di esecuzione', 'Execution Details'),
      subtitle: pick(
        'Prezintă materialele, tipografia și structura proiectului într-un cadru aerisit.',
        'Presenta materiali, tipografia e struttura in un layout equilibrato.',
        'Highlight materials, typography, and craft in a balanced layout.',
      ),
    });
    const s4 = createSlideFromLayout('section', themeId, {
      title: pick('Mulțumesc!', 'Grazie!', 'Thank You'),
      subtitle: input.author || pick('Contact & Portofoliu', 'Contatti e Portfolio', 'Contact & Portfolio'),
    });
    deck = { ...deck, slides: [deck.slides[0], s2, s3, s4] };
  }

  return deck;
}

export function exportDeckAsSpdeckJson(deck: PresentationDeck): string {
  const validated = validatePresentationDeck(deck);
  return JSON.stringify({ format: 'sapira-presentation', ...validated }, null, 2);
}

export function parseSpdeckJson(rawText: string): PresentationDeck {
  const parsed = JSON.parse(rawText);
  return validatePresentationDeck(parsed);
}
