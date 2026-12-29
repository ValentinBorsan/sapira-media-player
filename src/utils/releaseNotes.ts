import type { SapiraLanguage } from './i18n';
import { APP_VERSION } from './appVersion';

export type ReleaseLocalizedText = { ro: string; en: string; it: string } & Partial<Record<SapiraLanguage, string>>;

export interface ReleaseHighlightItem {
  id: string;
  category: 'new' | 'improved' | 'fixed';
  icon: 'sparkles' | 'stories' | 'docs' | 'puzzle' | 'sliders' | 'tv';
  title: ReleaseLocalizedText;
  description: ReleaseLocalizedText;
}

export interface DesktopReleaseEntry {
  version: string;
  edition?: string;
  channel: ReleaseLocalizedText;
  headline: ReleaseLocalizedText;
  summary: ReleaseLocalizedText;
  highlights: ReleaseHighlightItem[];
  releasePageUrl: string;
}

export const CURRENT_FALLBACK_VERSION = APP_VERSION;

/**
 * Real shipped release notes for Sapira Desktop.
 * No fabricated demo versions or placeholder copy.
 */
export const DESKTOP_RELEASES: Record<string, DesktopReleaseEntry> = {
  '0.6.4': {
    version: '0.6.4',
    edition: 'Desktop Studio',
    channel: { ro: 'Stabil', en: 'Stable', it: 'Stabile' },
    headline: {
      ro: 'Stories, mai ușor de explorat.',
      en: 'Explore Stories more easily.',
      it: 'Stories, più facile da esplorare.',
    },
    summary: {
      ro: 'Filtre de limbă mai clare pentru cărți audio, paginare în catalogul LibriVox și selecție regională pentru căutarea podcasturilor.',
      en: 'Clearer audiobook language controls, paginated LibriVox browsing, and regional podcast catalog selection.',
      it: 'Filtri lingua più chiari per gli audiolibri, catalogo LibriVox a pagine e selezione regionale per la ricerca dei podcast.',
    },
    releasePageUrl: 'https://sapiraplayer.com/#download',
    highlights: [
      {
        id: 'audiobook-catalog-064',
        category: 'improved',
        icon: 'stories',
        title: {
          ro: 'Mai multe cărți audio în fiecare limbă',
          en: 'More audiobooks in each language',
          it: 'Più audiolibri in ogni lingua',
        },
        description: {
          ro: 'Catalogul LibriVox se parcurge în loturi. „Mai multe cărți” continuă căutarea în limba aleasă din poziția precedentă.',
          en: 'Browse LibriVox in batches. “More books” continues from the previous position in the selected language.',
          it: 'Sfoglia LibriVox a lotti. “Altri libri” riprende dalla posizione precedente nella lingua selezionata.',
        },
      },
      {
        id: 'podcast-region-064',
        category: 'improved',
        icon: 'stories',
        title: {
          ro: 'Catalog de podcasturi în EN, IT și RO',
          en: 'Podcast catalogs for EN, IT, and RO',
          it: 'Cataloghi podcast per EN, IT e RO',
        },
        description: {
          ro: 'Selectorul schimbă regiunea catalogului folosit la căutare, fără să modifice limba interfeței.',
          en: 'The selector changes the catalog region used for search without changing the app language.',
          it: 'Il selettore cambia la regione del catalogo per la ricerca senza modificare la lingua dell’app.',
        },
      },
      {
        id: 'stories-language-controls-064',
        category: 'fixed',
        icon: 'sliders',
        title: {
          ro: 'Selectoare de limbă mai clare',
          en: 'Clearer language selectors',
          it: 'Selettori lingua più chiari',
        },
        description: {
          ro: 'Opțiunile din Stories sunt butoane accesibile; schimbările rapide nu mai lasă rezultate vechi peste selecția curentă.',
          en: 'Stories uses accessible language buttons, and late responses no longer replace the current selection.',
          it: 'Stories usa pulsanti lingua accessibili; le risposte in ritardo non sostituiscono più la selezione corrente.',
        },
      },
    ],
  },
  '0.6.3': {
    version: '0.6.3',
    edition: 'Desktop Studio',
    channel: { ro: 'Stabil', en: 'Stable', it: 'Stabile' },
    headline: {
      ro: 'Conectare radio mult mai rapidă.',
      en: 'Much faster live radio connection.',
      it: 'Connessione radio live molto più rapida.',
    },
    summary: {
      ro: 'Eliminarea reconectării duble pe stream-uri radio, HLS live cu latență redusă, failover rapid la 4,5 s și optimizările Windows & cache din 0.6.2.',
      en: 'Eliminated double stream reconnects on live radio, low-latency HLS startup, 4.5s automatic mirror failover, plus all 0.6.2 Windows and caching improvements.',
      it: 'Eliminata la doppia riconnessione sui flussi radio, avvio HLS a bassa latenza, failover automatico in 4,5 s e tutti i miglioramenti Windows e cache della 0.6.2.',
    },
    releasePageUrl: 'https://sapiraplayer.com/#download',
    highlights: [
      {
        id: 'radio-fast-connect-063',
        category: 'improved',
        icon: 'sparkles',
        title: {
          ro: 'Conectare rapidă a posturilor radio live',
          en: 'Faster live radio stream connection',
          it: 'Connessione rapida delle stazioni radio live',
        },
        description: {
          ro: 'Corectat resetul CORS la re-render, eliminat dublul handshake TCP/TLS, watchdog rapid de 4,5 s pe mirror-uri de rezervă și pre-încărcare HLS live.',
          en: 'Fixed CORS attribute reset during render, removed duplicate TCP/TLS handshake, added 4.5s mirror failover watchdog, and tuned low-latency HLS startup.',
          it: 'Corretto il reset CORS durante il render, rimosso il doppio handshake TCP/TLS, watchdog rapido di 4,5 s e avvio HLS a bassa latenza.',
        },
      },
      {
        id: 'windows-cache-063',
        category: 'improved',
        icon: 'tv',
        title: {
          ro: 'Fluiditate Windows & cache Radio/Jamendo',
          en: 'Windows smoothness & Radio/Jamendo cache',
          it: 'Fluidità Windows & cache Radio/Jamendo',
        },
        description: {
          ro: 'Profil nativ DirectComposition fără blocaje zero-copy, mirror-uri Radio Browser în paralel și cache rapid de 5 minute.',
          en: 'Native DirectComposition Windows profile, parallel Radio Browser mirror racing, and 5-minute in-memory caching.',
          it: 'Profilo nativo DirectComposition per Windows, selezione parallela dei mirror Radio Browser e cache rapida in memoria.',
        },
      },
      {
        id: 'studio-suite-063',
        category: 'new',
        icon: 'puzzle',
        title: {
          ro: 'Ecosistem complet Sapira 0.6',
          en: 'Complete Sapira 0.6 Desktop Studio',
          it: 'Ecosistema completo Sapira 0.6',
        },
        description: {
          ro: 'Sapira Pure & Classic, Resonance Motion, Stories, vizualizatoare PDF/EPUB/PPTX, Extensii oficiale v1.1 și Paleta de comenzi.',
          en: 'Sapira Pure & Classic, Resonance Motion, Stories, PDF/EPUB/PPTX viewers, Official Extensions v1.1, and Command Palette.',
          it: 'Sapira Pure & Classic, Resonance Motion, Stories, visualizzatori PDF/EPUB/PPTX, Estensioni ufficiali v1.1 e Palette comandi.',
        },
      },
    ],
  },
  '0.6.2': {
    version: '0.6.2',
    edition: 'Desktop Studio',
    channel: { ro: 'Stabil', en: 'Stable', it: 'Stabile' },
    headline: {
      ro: 'Radio și Jamendo instant. Fluid pe Windows.',
      en: 'Instant Radio & Jamendo. Smooth on Windows.',
      it: 'Radio e Jamendo istantanei. Fluido su Windows.',
    },
    summary: {
      ro: 'Cache rapid și selecție automată a celui mai rapid server pentru Radio și Jamendo, plus optimizările de randare Windows din 0.6.1.',
      en: 'Fast in-memory caching and automatic fastest-mirror routing for Radio and Jamendo, plus the 0.6.1 Windows rendering optimizations.',
      it: 'Cache veloce in memoria e selezione automatica del server più rapido per Radio e Jamendo, oltre alle ottimizzazioni Windows 0.6.1.',
    },
    releasePageUrl: 'https://sapiraplayer.com/#download',
    highlights: [
      {
        id: 'radio-jamendo-speed-062',
        category: 'improved',
        icon: 'sparkles',
        title: {
          ro: 'Încărcare rapidă pentru Radio și Jamendo',
          en: 'Faster Radio & Jamendo catalog loading',
          it: 'Caricamento rapido per Radio e Jamendo',
        },
        description: {
          ro: 'Memorare automată a celui mai rapid mirror Radio Browser, timeout redus și cache în memorie de 5 minute pentru Radio și Jamendo.',
          en: 'Sticky fastest Radio Browser mirror, shorter per-mirror timeout, and 5-minute in-memory caching for Radio and Jamendo.',
          it: 'Selezione del mirror Radio Browser più veloce, timeout ridotto e cache in memoria di 5 minuti per Radio e Jamendo.',
        },
      },
      {
        id: 'windows-perf-062',
        category: 'improved',
        icon: 'tv',
        title: {
          ro: 'Fluiditate nativă pe Windows 10/11',
          en: 'Native smoothness on Windows 10/11',
          it: 'Fluidità nativa su Windows 10/11',
        },
        description: {
          ro: 'Profil DirectComposition fără blocaje zero-copy și compoziție ușoară fără blur multi-pass greu pe overlay-uri Windows.',
          en: 'DirectComposition path without zero-copy stalls and lighter compositing for Windows overlays, docks, and dialogs.',
          it: 'Percorso DirectComposition senza blocchi zero-copy e compositing leggero per overlay e pannelli Windows.',
        },
      },
      {
        id: 'studio-suite-062',
        category: 'new',
        icon: 'puzzle',
        title: {
          ro: 'Sapira Pure & Classic, Stories, Viewers & Command Palette',
          en: 'Sapira Pure & Classic, Stories, Viewers & Command Palette',
          it: 'Sapira Pure & Classic, Stories, Visualizzatori & Palette',
        },
        description: {
          ro: 'Toate funcționalitățile ediției 0.6: Resonance Motion, Stories, PDF/EPUB/PPTX, Extensii oficiale v1.1 și Paleta de comenzi.',
          en: 'Full 0.6 suite: Resonance Motion, Stories, PDF/EPUB/PPTX viewers, Official Extensions v1.1, and Command Palette.',
          it: 'Suite completa 0.6: Resonance Motion, Stories, visualizzatori PDF/EPUB/PPTX, Estensioni ufficiali v1.1 e Palette comandi.',
        },
      },
    ],
  },
  '0.6.1': {
    version: '0.6.1',
    edition: 'Desktop Studio',
    channel: { ro: 'Stabil', en: 'Stable', it: 'Stabile' },
    headline: {
      ro: 'Mai fluid pe Windows. Mai rapid.',
      en: 'Smoother on Windows. Faster.',
      it: 'Più fluido su Windows. Più veloce.',
    },
    summary: {
      ro: 'Optimizări dedicate de randare și latență pe Windows 10/11 (inclusiv Microsoft Store), plus toate noutățile din ediția 0.6.0.',
      en: 'Dedicated Windows 10/11 rendering and responsiveness optimizations (including Microsoft Store), plus all 0.6.0 Studio features.',
      it: 'Ottimizzazioni dedicate di rendering e reattività su Windows 10/11 (incluso Microsoft Store), più tutte le novità della versione 0.6.0.',
    },
    releasePageUrl: 'https://sapiraplayer.com/#download',
    highlights: [
      {
        id: 'windows-perf-061',
        category: 'improved',
        icon: 'sparkles',
        title: {
          ro: 'Fluiditate și latență redusă pe Windows 10/11',
          en: 'Smoother UI & lower input latency on Windows 10/11',
          it: 'Interfaccia più fluida e minore latenza su Windows 10/11',
        },
        description: {
          ro: 'Profil nativ DirectComposition fără blocaje zero-copy și eliminarea blur-ului multi-pass greu pe overlay-uri și panouri Windows.',
          en: 'Native DirectComposition path without zero-copy stalls and lighter compositing for overlays, docks, and dialogs on Windows.',
          it: 'Percorso nativo DirectComposition senza blocchi zero-copy e compositing più leggero per overlay e pannelli su Windows.',
        },
      },
      {
        id: 'pure-classic-resonance-061',
        category: 'new',
        icon: 'tv',
        title: {
          ro: 'Sapira Pure & Classic, Stories & Command Palette',
          en: 'Sapira Pure & Classic, Stories & Command Palette',
          it: 'Sapira Pure & Classic, Stories & Palette comandi',
        },
        description: {
          ro: 'Interfețele Pure/Classic, colecția Resonance, spațiul Stories, vizualizatoarele PDF/EPUB/PPTX și Paleta de comenzi Ctrl+K.',
          en: 'Pure/Classic visual identities, Resonance collection, Stories, unified PDF/EPUB/PPTX viewers, and Ctrl+K Command Palette.',
          it: 'Identità visive Pure/Classic, collezione Resonance, Stories, visualizzatori PDF/EPUB/PPTX e Palette comandi Ctrl+K.',
        },
      },
      {
        id: 'official-extensions-061',
        category: 'improved',
        icon: 'puzzle',
        title: {
          ro: 'Extensii oficiale v1.1 & Audio Lab DSP',
          en: 'Official Extensions v1.1 & Audio Lab DSP',
          it: 'Estensioni ufficiali v1.1 & Audio Lab DSP',
        },
        description: {
          ro: 'Sapira Sessions, Sapira Seasons (dezactivat implicit), Media Inspector local și EQ parametric pe 8 benzi.',
          en: 'Sapira Sessions, Sapira Seasons (off by default), local Media Inspector, and 8-band parametric EQ.',
          it: 'Sapira Sessions, Sapira Seasons (disattivo di default), Media Inspector locale ed EQ parametrico a 8 bande.',
        },
      },
    ],
  },
  '0.6.0': {
    version: '0.6.0',
    edition: 'Desktop Studio',
    channel: { ro: 'Stabil', en: 'Stable', it: 'Stabile' },
    headline: {
      ro: 'Mai coerent. Mai rapid. Mai Sapira.',
      en: 'More coherent. Faster. More Sapira.',
      it: 'Più coerente. Più veloce. Più Sapira.',
    },
    summary: {
      ro: 'Interfețele Sapira Pure și Classic, colecția Resonance Motion, Sapira Stories, vizualizatoarele unificate de documente, extensiile oficiale v1.1 și noua Paletă de comenzi.',
      en: 'Sapira Pure & Classic interfaces, Resonance Motion collection, Sapira Stories, unified document viewers, official extensions v1.1, and the redesigned Command Palette.',
      it: 'Interfacce Sapira Pure e Classic, collezione Resonance Motion, Sapira Stories, visualizzatori documenti unificati, estensioni ufficiali v1.1 e nuova Palette comandi.',
    },
    releasePageUrl: 'https://sapiraplayer.com/#download',
    highlights: [
      {
        id: 'pure-classic-resonance-060',
        category: 'new',
        icon: 'sparkles',
        title: {
          ro: 'Sapira Pure & Classic + Resonance Motion',
          en: 'Sapira Pure & Classic + Resonance Motion',
          it: 'Sapira Pure & Classic + Resonance Motion',
        },
        description: {
          ro: 'Două identități vizuale complete, 5 teme cromatice, 3 sisteme tipografice și 7 scene animate calibrate pe semnal audio real.',
          en: 'Two complete visual identities, 5 chromatic themes, 3 typography systems, and 7 animated scenes driven by real audio levels.',
          it: 'Due identità visive complete, 5 temi cromatici, 3 tipografie e 7 scene animate guidate dal segnale audio reale.',
        },
      },
      {
        id: 'stories-edition-060',
        category: 'new',
        icon: 'stories',
        title: {
          ro: 'Sapira Stories (Podcasturi & Cărți audio)',
          en: 'Sapira Stories (Podcasts & Audiobooks)',
          it: 'Sapira Stories (Podcast & Audiolibri)',
        },
        description: {
          ro: 'Spațiu dedicat cu artwork-urile Sapira Broadcast și Sapira Folio, salturi −15s/+30s, continuare pe capitole și istoric persistent.',
          en: 'Dedicated spoken-word space with Sapira Broadcast and Sapira Folio artworks, −15s/+30s skips, chapter resume, and listening history.',
          it: 'Spazio dedicato con artwork Sapira Broadcast e Sapira Folio, salti −15s/+30s, ripresa capitoli e cronologia di ascolto.',
        },
      },
      {
        id: 'doc-viewers-060',
        category: 'new',
        icon: 'docs',
        title: {
          ro: 'Vizualizatoare PDF, EPUB, PPTX și Biblioteca Gutenberg',
          en: 'PDF, EPUB, PPTX Viewers & Gutenberg Library',
          it: 'Visualizzatori PDF, EPUB, PPTX e Biblioteca Gutenberg',
        },
        description: {
          ro: 'Sistem comun Pure/Classic, miniaturi virtualizate, căutare reală în text, semne de carte și moduri de lectură independente.',
          en: 'Unified Pure/Classic shell, virtualized thumbnails, real text search, persistent bookmarks, and independent paper modes.',
          it: 'Interfaccia comune Pure/Classic, miniature virtualizzate, ricerca reale nel testo, segnalibri e modalità carta indipendenti.',
        },
      },
      {
        id: 'command-palette-060',
        category: 'improved',
        icon: 'tv',
        title: {
          ro: 'Paleta de comenzi, Welcome & Release Panels',
          en: 'Command Palette, Welcome & Release Panels',
          it: 'Palette comandi, Welcome & Release Panels',
        },
        description: {
          ro: 'Căutare rapidă ⌘K/Ctrl+K cu diacritice și filtre pe categorii, ecran de întâmpinare rafinat cu Bass opțional și panouri reale de actualizare.',
          en: 'Fast ⌘K/Ctrl+K search with diacritics and category filters, refined welcome screen with optional Bass, and real update panels.',
          it: 'Ricerca rapida ⌘K/Ctrl+K con diacritici e filtri per categoria, schermata iniziale rifinita con Bass opzionale e pannelli di aggiornamento.',
        },
      },
      {
        id: 'official-extensions-060',
        category: 'improved',
        icon: 'puzzle',
        title: {
          ro: 'Extensii oficiale v1.1 & Audio Lab DSP',
          en: 'Official Extensions v1.1 & Audio Lab DSP',
          it: 'Estensioni ufficiali v1.1 & Audio Lab DSP',
        },
        description: {
          ro: 'Sapira Sessions, Sapira Seasons (dezactivat implicit), Media Inspector local și EQ parametric pe 8 benzi cu compresor dinamic.',
          en: 'Sapira Sessions, Sapira Seasons (off by default), local Media Inspector, and 8-band parametric EQ with dynamic compressor.',
          it: 'Sapira Sessions, Sapira Seasons (disattivo di default), Media Inspector locale ed EQ parametrico a 8 bande con compressore dinamico.',
        },
      },
    ],
  },
  '0.5.0': {
    version: '0.5.0',
    edition: 'Desktop Studio',
    channel: { ro: 'Stabil', en: 'Stable', it: 'Stabile' },
    headline: {
      ro: 'Mai coerent. Mai Sapira.',
      en: 'More coherent. More Sapira.',
      it: 'Più coerente. Più Sapira.',
    },
    summary: {
      ro: 'Interfețele Sapira Pure și Classic, colecția Resonance, spațiul Stories, vizualizatoarele de documente și extensiile oficiale v1.1.',
      en: 'Sapira Pure & Classic interfaces, the Resonance collection, Stories, unified document viewers, and official extensions v1.1.',
      it: 'Interfacce Sapira Pure e Classic, collezione Resonance, spazio Stories, visualizzatori documenti ed estensioni ufficiali v1.1.',
    },
    releasePageUrl: 'https://sapiraplayer.com/#download',
    highlights: [
      {
        id: 'pure-classic-resonance',
        category: 'new',
        icon: 'sparkles',
        title: {
          ro: 'Sapira Pure & Classic + Resonance Motion',
          en: 'Sapira Pure & Classic + Resonance Motion',
          it: 'Sapira Pure & Classic + Resonance Motion',
        },
        description: {
          ro: 'Două identități vizuale complete, 5 teme cromatice, 3 sisteme tipografice și 7 scene animate calibrate pe semnal audio real.',
          en: 'Two complete visual identities, 5 chromatic themes, 3 typography systems, and 7 animated scenes driven by real audio levels.',
          it: 'Due identità visive complete, 5 temi cromatici, 3 tipografie e 7 scene animate guidate dal segnale audio reale.',
        },
      },
      {
        id: 'stories-edition',
        category: 'new',
        icon: 'stories',
        title: {
          ro: 'Sapira Stories (Podcasturi & Cărți audio)',
          en: 'Sapira Stories (Podcasts & Audiobooks)',
          it: 'Sapira Stories (Podcast & Audiolibri)',
        },
        description: {
          ro: 'Spațiu dedicat cu artwork-urile Sapira Broadcast și Sapira Folio, salturi −15s/+30s, continuare pe capitole și istoric persistent.',
          en: 'Dedicated spoken-word space with Sapira Broadcast and Sapira Folio artworks, −15s/+30s skips, chapter resume, and listening history.',
          it: 'Spazio dedicato con artwork Sapira Broadcast e Sapira Folio, salti −15s/+30s, ripresa capitoli e cronologia di ascolto.',
        },
      },
      {
        id: 'doc-viewers',
        category: 'new',
        icon: 'docs',
        title: {
          ro: 'Vizualizatoare PDF, EPUB, PPTX și Biblioteca de cărți',
          en: 'PDF, EPUB, PPTX Viewers & Books Library',
          it: 'Visualizzatori PDF, EPUB, PPTX e Biblioteca libri',
        },
        description: {
          ro: 'Miniaturi virtualizate, căutare reală în text, semne de carte, aspect editorial independent și catalogul Project Gutenberg.',
          en: 'Virtualized thumbnails, real text search, persistent bookmarks, independent editorial paper modes, and Project Gutenberg catalog.',
          it: 'Miniature virtualizzate, ricerca reale nel testo, segnalibri, carta editoriale indipendente e catalogo Project Gutenberg.',
        },
      },
      {
        id: 'official-extensions',
        category: 'improved',
        icon: 'puzzle',
        title: {
          ro: 'Extensii oficiale v1.1',
          en: 'Official Extensions v1.1',
          it: 'Estensioni ufficiali v1.1',
        },
        description: {
          ro: 'Sapira Sessions (salvare/restaurare în pauză), Sapira Seasons (decor sezonier opțional) și Sapira Media Inspector local.',
          en: 'Sapira Sessions (paused save/restore), Sapira Seasons (optional seasonal overlay), and local Sapira Media Inspector.',
          it: 'Sapira Sessions (salvataggio/ripristino in pausa), Sapira Seasons (decoro stagionale opzionale) e Sapira Media Inspector locale.',
        },
      },
      {
        id: 'audio-lab-engine',
        category: 'improved',
        icon: 'sliders',
        title: {
          ro: 'Audio Lab DSP & Adaptive Engine',
          en: 'Audio Lab DSP & Adaptive Engine',
          it: 'Audio Lab DSP & Adaptive Engine',
        },
        description: {
          ro: 'EQ parametric pe 8 benzi, compresor dinamic, telemetrie stereo și redare locală/radio fără întreruperi.',
          en: '8-band parametric EQ, dynamic compressor, stereo telemetry, and seamless local and live radio playback.',
          it: 'EQ parametrico a 8 bande, compressore dinamico, telemetria stereo e riproduzione locale e radio senza interruzioni.',
        },
      },
    ],
  },
};

const SEEN_VERSION_KEY = 'sapira.whatsnew.seenVersion.v1';
const AUTO_SHOW_KEY = 'sapira.whatsnew.autoShow.v1';
const AUTO_CHECK_KEY = 'sapira.update.autoCheck.v1';
const LAST_CHECK_KEY = 'sapira.update.lastCheckAt.v1';

export function getReleaseForVersion(version: string): DesktopReleaseEntry | null {
  const clean = version.trim().replace(/^v/i, '');
  return DESKTOP_RELEASES[clean] ?? null;
}

export function loadSeenWhatsNewVersion(): string | null {
  try {
    return localStorage.getItem(SEEN_VERSION_KEY);
  } catch {
    return null;
  }
}

export function markWhatsNewVersionSeen(version: string): void {
  try {
    localStorage.setItem(SEEN_VERSION_KEY, version.trim().replace(/^v/i, ''));
  } catch {
    // ignore storage errors
  }
}

export function loadWhatsNewAutoShow(): boolean {
  try {
    const raw = localStorage.getItem(AUTO_SHOW_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveWhatsNewAutoShow(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_SHOW_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function loadUpdateAutoCheck(): boolean {
  try {
    const raw = localStorage.getItem(AUTO_CHECK_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveUpdateAutoCheck(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_CHECK_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function loadLastUpdateCheckAt(): number | null {
  try {
    const raw = Number(localStorage.getItem(LAST_CHECK_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function saveLastUpdateCheckAt(ts: number = Date.now()): void {
  try {
    localStorage.setItem(LAST_CHECK_KEY, String(ts));
  } catch {
    // ignore
  }
}

/**
 * Determines whether What's New should auto-open after an upgrade.
 * Never opens on a brand-new install without prior version OR if the current
 * version was already confirmed seen, or if auto-show is disabled.
 */
export function shouldAutoShowWhatsNew(installedVersion: string): boolean {
  const clean = installedVersion.trim().replace(/^v/i, '');
  if (!clean || !getReleaseForVersion(clean)) return false;
  if (!loadWhatsNewAutoShow()) return false;
  const seen = loadSeenWhatsNewVersion();
  if (!seen) {
    // First-ever migration: record current version so existing users aren't spammed on first launch;
    // future real upgrades (installedVersion !== seen) will auto-open once!
    markWhatsNewVersionSeen(clean);
    return false;
  }
  return seen !== clean;
}
