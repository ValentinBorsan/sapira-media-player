import frDict from '../data/i18n/fr.json';
import esDict from '../data/i18n/es.json';
import deDict from '../data/i18n/de.json';
import arDict from '../data/i18n/ar.json';

export type SapiraLanguage = 'ro' | 'en' | 'it' | 'fr' | 'es' | 'de' | 'ar';
export type SapiraInterfaceMode = 'pure' | 'classic';
export type SapiraTypography = 'editorial' | 'modern' | 'technical';
export type SapiraMotionLevel = 'off' | 'subtle' | 'full';
export type SapiraTheme = 'sapphire' | 'emerald' | 'amber' | 'ruby' | 'violet';

export const SAPIRA_LANGUAGES: ReadonlyArray<{ code: SapiraLanguage; label: string; rtl?: boolean }> = [
  { code: 'en', label: 'English' },
  { code: 'ro', label: 'Română' },
  { code: 'it', label: 'Italiano' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ar', label: 'العربية', rtl: true },
];

export function isRtlLanguage(lang: string | undefined): boolean {
  return lang === 'ar';
}

const EXTRA_DICTS: Record<'fr' | 'es' | 'de' | 'ar', Record<string, string>> = {
  fr: frDict as Record<string, string>,
  es: esDict as Record<string, string>,
  de: deDict as Record<string, string>,
  ar: arDict as Record<string, string>,
};

function translateExtra(lang: string, en: string): string {
  if (lang === 'fr' || lang === 'es' || lang === 'de' || lang === 'ar') {
    return EXTRA_DICTS[lang][en] || en;
  }
  return en;
}

export function normalizeSapiraTheme(raw: unknown): SapiraTheme {
  if (raw === 'sapphire' || raw === 'emerald' || raw === 'amber' || raw === 'ruby' || raw === 'violet') {
    return raw;
  }
  if (raw === 'cybernova') return 'violet';
  return 'sapphire';
}

export interface ThemeMeta {
  id: SapiraTheme;
  labelRo: string;
  labelEn: string;
  labelIt: string;
  swatch: string;
  colors: [string, string, string];
  rgbPrimary: [number, number, number];
  rgbSecondary: [number, number, number];
}

export const SAPIRA_THEMES: ThemeMeta[] = [
  {
    id: 'sapphire',
    labelRo: 'Safir',
    labelEn: 'Sapphire',
    labelIt: 'Zaffiro',
    swatch: 'linear-gradient(135deg, #3b82f6 0%, #60a5fa 55%, #93c5fd 100%)',
    colors: ['rgb(224, 242, 254)', 'rgb(96, 165, 250)', 'rgb(147, 197, 253)'],
    rgbPrimary: [96, 165, 250],
    rgbSecondary: [165, 180, 252],
  },
  {
    id: 'emerald',
    labelRo: 'Smarald',
    labelEn: 'Emerald',
    labelIt: 'Smeraldo',
    swatch: 'linear-gradient(135deg, #059669 0%, #10b981 55%, #6ee7b7 100%)',
    colors: ['rgb(167, 243, 208)', 'rgb(52, 211, 153)', 'rgb(94, 234, 212)'],
    rgbPrimary: [52, 211, 153],
    rgbSecondary: [94, 234, 212],
  },
  {
    id: 'amber',
    labelRo: 'Chihlimbar',
    labelEn: 'Amber',
    labelIt: 'Ambra',
    swatch: 'linear-gradient(135deg, #d97706 0%, #f59e0b 55%, #fcd34d 100%)',
    colors: ['rgb(253, 186, 116)', 'rgb(245, 158, 11)', 'rgb(252, 211, 77)'],
    rgbPrimary: [245, 158, 11],
    rgbSecondary: [253, 186, 116],
  },
  {
    id: 'ruby',
    labelRo: 'Rubin',
    labelEn: 'Ruby',
    labelIt: 'Rubino',
    swatch: 'linear-gradient(135deg, #be123c 0%, #e11d48 55%, #fda4af 100%)',
    colors: ['rgb(254, 205, 211)', 'rgb(244, 63, 94)', 'rgb(251, 113, 133)'],
    rgbPrimary: [244, 63, 94],
    rgbSecondary: [251, 113, 133],
  },
  {
    id: 'violet',
    labelRo: 'Violet',
    labelEn: 'Violet',
    labelIt: 'Viola',
    swatch: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 55%, #d8b4fe 100%)',
    colors: ['rgb(233, 213, 255)', 'rgb(168, 85, 247)', 'rgb(192, 132, 252)'],
    rgbPrimary: [168, 85, 247],
    rgbSecondary: [216, 180, 254],
  },
];

export function getThemeLabel(theme: ThemeMeta, language: SapiraLanguage): string {
  if (language === 'ro') return theme.labelRo;
  if (language === 'it') return theme.labelIt;
  return translateExtra(language, theme.labelEn);
}

export function tr<T>(language: string, values: { ro: T; en: T; it: T }): T {
  if (language === 'ro') return values.ro;
  if (language === 'it') return values.it;
  if (typeof values.en === 'string' && (language === 'fr' || language === 'es' || language === 'de' || language === 'ar')) {
    return translateExtra(language, values.en) as T;
  }
  return values.en;
}

export interface UiStrings {
  openMedia: string;
  openFolder: string;
  openUrl: string;
  playlists: string;
  queue: string;
  recents: string;
  settings: string;
  shortcuts: string;
  commandPalette: string;
  commandPlaceholder: string;
  emptySubtitle1: string;
  emptySubtitle2: string;
  telemetryRight: string;
  signalActive: string;
  signalStandby: string;
  audioCore: string;
  appearanceSection: string;
  themeLabel: string;
  themeDesc: string;
  languageLabel: string;
  languageDesc: string;
  playbackSection: string;
  autoResumeLabel: string;
  autoResumeDesc: string;
  seekStepLabel: string;
  seekStepDesc: string;
  defaultSpeedLabel: string;
  defaultSpeedDesc: string;
  defaultAspectLabel: string;
  defaultAspectDesc: string;
  subtitlesSection: string;
  autoSubLabel: string;
  autoSubDesc: string;
  subSizeLabel: string;
  subSizeDesc: string;
  interfaceSection: string;
  settingsGeneral: string;
  settingsAbout: string;
  appVersion: string;
  developerCredit: string;
  creditsSection: string;
  aiCredit: string;
  hudDelayLabel: string;
  hudDelayDesc: string;
  never: string;
  telemetryLabel: string;
  telemetryDesc: string;
  visualizerLabel: string;
  visualizerDesc: string;
  osdLabel: string;
  osdDesc: string;
  onlineLyricsLabel: string;
  onlineLyricsDesc: string;
  clearResume: string;
  resetDefaults: string;
  // Stage Artworks & Generative Covers
  deckPrism: string;
  deckVinyl: string;
  deckCassette: string;
  deckReel: string;
  deckCd: string;
  deckAurora: string;
  coverArtGen: string;
  coverStyleOff: string;
  coverStyleBauhaus: string;
  coverStyleTopo: string;
  coverStyleSpectral: string;
  coverStyleVinyl: string;
}

const BASE_STRINGS: Record<'ro' | 'en' | 'it', UiStrings> = {
  ro: {
    openMedia: 'Deschide Media',
    openFolder: 'Deschide Folder',
    openUrl: 'Deschide URL',
    playlists: 'Playlisturi',
    queue: 'Coadă',
    recents: 'Recente',
    settings: 'Setări',
    shortcuts: 'Scurtături',
    commandPalette: 'Paletă Comenzi',
    commandPlaceholder: 'Caută melodii, filme, playlisturi, posturi radio sau comenzi…',
    emptySubtitle1: 'Trage fișiere video sau audio oriunde în fereastră.',
    emptySubtitle2: 'Redare locală de precizie. Zero aglomerație.',
    telemetryRight: 'LOCAL · OPEN SOURCE',
    signalActive: 'SEMNAL // ACTIV',
    signalStandby: 'SEMNAL // AȘTEPTARE',
    audioCore: 'NUCLEU AUDIO',
    appearanceSection: 'Identitate Vizuală & Limbă',
    themeLabel: 'Temă cromatică',
    themeDesc: 'Paleta de accente luminoase și auroră audio',
    languageLabel: 'Limba interfeței',
    languageDesc: 'Comută instant între Română, Engleză și Italiană',
    playbackSection: 'Redare',
    autoResumeLabel: 'Reluare automată (Auto-resume)',
    autoResumeDesc: 'Memorează poziția rămasă pentru fișierele locale',
    seekStepLabel: 'Pas derulare (← / →)',
    seekStepDesc: 'Intervalul sărit la apăsarea săgeților',
    defaultSpeedLabel: 'Viteză implicită',
    defaultSpeedDesc: 'Rata inițială de redare',
    defaultAspectLabel: 'Format imagine implicit',
    defaultAspectDesc: 'Modul de încadrare video',
    subtitlesSection: 'Subtitrări',
    autoSubLabel: 'Auto-încărcare subtitrări',
    autoSubDesc: 'Caută automat .srt / .vtt / .ass lângă film',
    subSizeLabel: 'Dimensiune subtitrare',
    subSizeDesc: 'Mărimea implicită a textului',
    interfaceSection: 'Interfață & Audio',
    settingsGeneral: 'General',
    settingsAbout: 'Despre',
    appVersion: 'Versiune',
    developerCredit: 'Dezvoltat de Sapira Dev',
    creditsSection: 'Credite',
    aiCredit:
      'Instrumente de inteligență artificială au fost folosite la proiectarea și implementarea aplicației Sapira Media Player.',
    hudDelayLabel: 'Ascundere automată HUD',
    hudDelayDesc: 'Ascunde controalele în timpul redării video',
    never: 'Niciodată',
    telemetryLabel: 'Grilă & telemetrie Prism HUD',
    telemetryDesc: 'Matricea discretă de puncte și colțarele',
    visualizerLabel: 'Vizualizator auroral audio',
    visualizerDesc: 'Coroana reactivă la muzică în Audio Core',
    osdLabel: 'Notificări pe ecran (OSD)',
    osdDesc: 'Afișează confirmări scurte la volum, seek, viteză',
    onlineLyricsLabel: 'Căutare automată versuri online (LRCLIB)',
    onlineLyricsDesc: 'Dezactivat implicit pentru 100% confidențialitate offline',
    clearResume: 'Șterge Istoric Resume',
    resetDefaults: 'Resetează Setările',
    deckPrism: 'Prismă',
    deckVinyl: 'Vinil',
    deckCassette: 'Casetă',
    deckReel: 'Magnetofon',
    deckCd: 'CD',
    deckAurora: 'Auroră',
    coverArtGen: 'Copertă',
    coverStyleOff: 'Implicit',
    coverStyleBauhaus: 'Bauhaus',
    coverStyleTopo: 'Topografic',
    coverStyleSpectral: 'Spectral',
    coverStyleVinyl: 'Ediție Press',
  },
  en: {
    openMedia: 'Open Media',
    openFolder: 'Open Folder',
    openUrl: 'Open URL',
    playlists: 'Playlists',
    queue: 'Queue',
    recents: 'Recents',
    settings: 'Settings',
    shortcuts: 'Shortcuts',
    commandPalette: 'Command Palette',
    commandPlaceholder: 'Search songs, movies, playlists, radio stations, or commands…',
    emptySubtitle1: 'Drop video or music files anywhere into the chamber.',
    emptySubtitle2: 'Precision local playback. Zero clutter.',
    telemetryRight: 'LOCAL · OPEN SOURCE',
    signalActive: 'SIGNAL // ACTIVE',
    signalStandby: 'SIGNAL // STANDBY',
    audioCore: 'AUDIO CORE',
    appearanceSection: 'Visual Identity & Language',
    themeLabel: 'Color theme',
    themeDesc: 'Accent spectrum and audio aurora palette',
    languageLabel: 'Interface language',
    languageDesc: 'Switch instantly between Romanian, English, and Italian',
    playbackSection: 'Playback',
    autoResumeLabel: 'Auto-resume playback',
    autoResumeDesc: 'Remember position for local media files',
    seekStepLabel: 'Seek step (← / →)',
    seekStepDesc: 'Arrow key jump interval',
    defaultSpeedLabel: 'Default speed',
    defaultSpeedDesc: 'Initial playback rate',
    defaultAspectLabel: 'Default aspect ratio',
    defaultAspectDesc: 'Video framing mode',
    subtitlesSection: 'Subtitles',
    autoSubLabel: 'Auto-load folder subtitles',
    autoSubDesc: 'Match .srt / .vtt / .ass next to video file',
    subSizeLabel: 'Subtitle size',
    subSizeDesc: 'Default caption scale',
    interfaceSection: 'Interface & Audio',
    settingsGeneral: 'General',
    settingsAbout: 'About',
    appVersion: 'Version',
    developerCredit: 'Developed by Sapira Dev',
    creditsSection: 'Credits',
    aiCredit:
      'Artificial intelligence tools helped design and implement Sapira Media Player.',
    hudDelayLabel: 'HUD auto-hide delay',
    hudDelayDesc: 'Hide controls during video playback',
    never: 'Never',
    telemetryLabel: 'Prism HUD grid & telemetry',
    telemetryDesc: 'Dot matrix and corner reticles',
    visualizerLabel: 'Audio aurora visualizer',
    visualizerDesc: 'Music-reactive corona in Audio Core',
    osdLabel: 'On-screen notifications (OSD)',
    osdDesc: 'Show brief pills on volume, seek, speed',
    onlineLyricsLabel: 'Auto-fetch online lyrics (LRCLIB)',
    onlineLyricsDesc: 'Off by default for strict offline privacy',
    clearResume: 'Clear Resume History',
    resetDefaults: 'Reset Defaults',
    deckPrism: 'Prism',
    deckVinyl: 'Vinyl',
    deckCassette: 'Cassette',
    deckReel: 'Reel',
    deckCd: 'CD',
    deckAurora: 'Aurora',
    coverArtGen: 'Art',
    coverStyleOff: 'Default',
    coverStyleBauhaus: 'Bauhaus',
    coverStyleTopo: 'Topo',
    coverStyleSpectral: 'Spectral',
    coverStyleVinyl: 'Pressing',
  },
  it: {
    openMedia: 'Apri Media',
    openFolder: 'Apri Cartella',
    openUrl: 'Apri URL',
    playlists: 'Playlist',
    queue: 'Coda',
    recents: 'Recenti',
    settings: 'Impostazioni',
    shortcuts: 'Scorciatoie',
    commandPalette: 'Palette Comandi',
    commandPlaceholder: 'Cerca brani, film, playlist, stazioni radio o comandi…',
    emptySubtitle1: 'Trascina file video o musicali ovunque nella finestra.',
    emptySubtitle2: 'Riproduzione locale di precisione. Zero ingombro.',
    telemetryRight: 'LOCALE · OPEN SOURCE',
    signalActive: 'SEGNALE // ATTIVO',
    signalStandby: 'SEGNALE // ATTESA',
    audioCore: 'NUCLEO AUDIO',
    appearanceSection: 'Identità Visiva e Lingua',
    themeLabel: 'Tema cromatico',
    themeDesc: 'Spettro di accenti luminosi e aurora audio',
    languageLabel: 'Lingua interfaccia',
    languageDesc: 'Passa istantaneamente tra Rumeno, Inglese e Italiano',
    playbackSection: 'Riproduzione',
    autoResumeLabel: 'Ripresa automatica (Auto-resume)',
    autoResumeDesc: 'Ricorda la posizione per i file multimediali locali',
    seekStepLabel: 'Passo avanzamento (← / →)',
    seekStepDesc: 'Intervallo di salto con i tasti freccia',
    defaultSpeedLabel: 'Velocità predefinita',
    defaultSpeedDesc: 'Velocità iniziale di riproduzione',
    defaultAspectLabel: 'Proporzioni predefinite',
    defaultAspectDesc: 'Modalità di inquadratura video',
    subtitlesSection: 'Sottotitoli',
    autoSubLabel: 'Caricamento automatico sottotitoli',
    autoSubDesc: 'Cerca file .srt / .vtt / .ass accanto al video',
    subSizeLabel: 'Dimensione sottotitoli',
    subSizeDesc: 'Scala predefinita dei sottotitoli',
    interfaceSection: 'Interfaccia e Audio',
    settingsGeneral: 'Generali',
    settingsAbout: 'Informazioni',
    appVersion: 'Versione',
    developerCredit: 'Sviluppato da Sapira Dev',
    creditsSection: 'Crediti',
    aiCredit:
      'Strumenti di intelligenza artificiale hanno contribuito alla progettazione e allo sviluppo di Sapira Media Player.',
    hudDelayLabel: 'Scomparsa automatica HUD',
    hudDelayDesc: 'Nascondi i controlli durante la riproduzione video',
    never: 'Mai',
    telemetryLabel: 'Griglia e telemetria Prism HUD',
    telemetryDesc: 'Matrice di punti discreta e mirini angolari',
    visualizerLabel: 'Visualizzatore aurora audio',
    visualizerDesc: 'Corona reattiva alla musica in Audio Core',
    osdLabel: 'Notifiche su schermo (OSD)',
    osdDesc: 'Mostra indicatori rapidi per volume, avanzamento e velocità',
    onlineLyricsLabel: 'Ricerca automatica testi online (LRCLIB)',
    onlineLyricsDesc: 'Disattivata di default per la massima privacy offline',
    clearResume: 'Cancella Cronologia Ripresa',
    resetDefaults: 'Ripristina Predefiniti',
    deckPrism: 'Prisma',
    deckVinyl: 'Vinile',
    deckCassette: 'Cassetta',
    deckReel: 'Bobina',
    deckCd: 'CD',
    deckAurora: 'Aurora',
    coverArtGen: 'Copertina',
    coverStyleOff: 'Predefinita',
    coverStyleBauhaus: 'Bauhaus',
    coverStyleTopo: 'Topografica',
    coverStyleSpectral: 'Spettrale',
    coverStyleVinyl: 'Stampa',
  },
};

function buildTranslatedStrings(lang: 'fr' | 'es' | 'de' | 'ar'): UiStrings {
  const base = BASE_STRINGS.en;
  const out = {} as Record<keyof UiStrings, string>;
  for (const key of Object.keys(base) as Array<keyof UiStrings>) {
    out[key] = translateExtra(lang, base[key]);
  }
  return out as UiStrings;
}

export const STRINGS: Record<SapiraLanguage, UiStrings> = {
  ro: BASE_STRINGS.ro,
  en: BASE_STRINGS.en,
  it: BASE_STRINGS.it,
  fr: buildTranslatedStrings('fr'),
  es: buildTranslatedStrings('es'),
  de: buildTranslatedStrings('de'),
  ar: buildTranslatedStrings('ar'),
};
