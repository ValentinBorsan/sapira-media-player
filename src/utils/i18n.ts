export type SapiraLanguage = 'ro' | 'en' | 'it';
export type SapiraTheme = 'sapphire' | 'violet' | 'emerald' | 'amber' | 'cybernova' | 'monochrome' | 'ambient';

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
    labelRo: 'Sapira Signature',
    labelEn: 'Sapira Signature',
    labelIt: 'Sapira Signature',
    swatch: 'linear-gradient(135deg, #e0f2fe 0%, #82c8ff 48%, #b4a7ff 100%)',
    colors: ['rgb(224, 242, 254)', 'rgb(130, 200, 255)', 'rgb(180, 167, 255)'],
    rgbPrimary: [130, 200, 255],
    rgbSecondary: [180, 167, 255],
  },
  {
    id: 'violet',
    labelRo: 'Nebuloasă Violet',
    labelEn: 'Cosmic Violet',
    labelIt: 'Viola Nebulosa',
    swatch: 'linear-gradient(135deg, #f472b6 0%, #a855f7 50%, #818cf8 100%)',
    colors: ['rgb(244, 114, 182)', 'rgb(192, 132, 252)', 'rgb(129, 140, 248)'],
    rgbPrimary: [192, 132, 252],
    rgbSecondary: [244, 114, 182],
  },
  {
    id: 'emerald',
    labelRo: 'Auroră Smarald',
    labelEn: 'Emerald Prism',
    labelIt: 'Smeraldo Prisma',
    swatch: 'linear-gradient(135deg, #34d399 0%, #10b981 50%, #5eead4 100%)',
    colors: ['rgb(167, 243, 208)', 'rgb(52, 211, 153)', 'rgb(94, 234, 212)'],
    rgbPrimary: [52, 211, 153],
    rgbSecondary: [94, 234, 212],
  },
  {
    id: 'amber',
    labelRo: 'Chihlimbar Solar',
    labelEn: 'Solar Amber',
    labelIt: 'Ambra Solare',
    swatch: 'linear-gradient(135deg, #fb923c 0%, #f59e0b 50%, #fde047 100%)',
    colors: ['rgb(253, 186, 116)', 'rgb(251, 191, 36)', 'rgb(254, 240, 138)'],
    rgbPrimary: [251, 191, 36],
    rgbSecondary: [253, 186, 116],
  },
  {
    id: 'cybernova',
    labelRo: 'CyberNova 2099',
    labelEn: 'CyberNova 2099',
    labelIt: 'CyberNova 2099',
    swatch: 'linear-gradient(135deg, #00f5ff 0%, #7c3aed 50%, #ff2bd6 100%)',
    colors: ['rgb(0, 245, 255)', 'rgb(139, 92, 246)', 'rgb(255, 43, 214)'],
    rgbPrimary: [0, 245, 255],
    rgbSecondary: [255, 43, 214],
  },
  {
    id: 'monochrome',
    labelRo: 'Monocrom Pur',
    labelEn: 'Pure Monochrome',
    labelIt: 'Monocromo Puro',
    swatch: 'linear-gradient(135deg, #94a3b8 0%, #e2e8f0 55%, #ffffff 100%)',
    colors: ['rgb(203, 213, 225)', 'rgb(226, 232, 240)', 'rgb(255, 255, 255)'],
    rgbPrimary: [226, 232, 240],
    rgbSecondary: [203, 213, 225],
  },
  {
    id: 'ambient',
    labelRo: 'Ambient din copertă',
    labelEn: 'Ambient Artwork',
    labelIt: 'Ambiente dalla copertina',
    swatch: 'conic-gradient(from 135deg, #abc9ff, #e3b4ff, #ffd18c, #83f2ca, #abc9ff)',
    colors: ['rgb(227, 180, 255)', 'rgb(171, 201, 255)', 'rgb(131, 242, 202)'],
    rgbPrimary: [171, 201, 255],
    rgbSecondary: [227, 180, 255],
  },
];

export function getThemeLabel(theme: ThemeMeta, language: SapiraLanguage): string {
  if (language === 'ro') return theme.labelRo;
  if (language === 'it') return theme.labelIt;
  return theme.labelEn;
}

export function tr<T>(language: string, values: { ro: T; en: T; it: T }): T {
  if (language === 'ro') return values.ro;
  if (language === 'it') return values.it;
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

export const STRINGS: Record<SapiraLanguage, UiStrings> = {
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
