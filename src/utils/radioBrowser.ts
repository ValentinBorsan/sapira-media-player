import type { MediaKind } from '../types/media';
import type { SapiraLanguage } from './i18n';

export interface RadioStationItem {
  id: string;
  name: string;
  url: string;
  fallbacks?: string[];
  country: string;
  tags: string;
  language?: string;
  codec?: string;
  bitrate: number;
  favicon?: string;
  homepage?: string;
  kind: MediaKind;
}

export interface RadioCollection {
  id: string;
  name: string;
  stations: RadioStationItem[];
}

export interface RadioFilterPrefs {
  country: string;
  genre: RadioGenreFilter;
  languageFilter: string;
  alphabetical: boolean;
  favoritesOnly: boolean;
}

export type RadioGenreFilter =
  | 'top'
  | 'news'
  | 'pop'
  | 'rock'
  | 'jazz'
  | 'classical'
  | 'dance'
  | 'chill'
  | 'synthwave';

// Keep backwards-compatible alias
export type RadioPresetFilter = RadioGenreFilter;

export interface CuratedPublicStation {
  id: string;
  country: string;
  genre: Exclude<RadioGenreFilter, 'top'>;
  name: string;
  badge: string;
  color: string;
  homepage: string;
  streams: string[];
  rbSearch: string;
  network: {
    ro: string;
    en: string;
    it: string;
  };
}

export const CURATED_PUBLIC_STATIONS: CuratedPublicStation[] = [
  // ─── ROMÂNIA (SRR Public Service & Licensed National Broadcasters) ───
  {
    id: 'ro-rra',
    country: 'RO',
    genre: 'news',
    name: 'Radio România Actualități',
    badge: 'SRR',
    color: '#60a5fa',
    homepage: 'https://www.romania-actualitati.ro/',
    streams: [],
    rbSearch: 'Radio Romania Actualitati',
    network: {
      en: 'SRR · National Public Radio',
      ro: 'SRR · Post Public Național',
      it: 'SRR · Radio Pubblica Nazionale',
    },
  },
  {
    id: 'ro-cultural',
    country: 'RO',
    genre: 'classical',
    name: 'Radio România Cultural',
    badge: 'SRR',
    color: '#c084fc',
    homepage: 'https://www.radioromaniacultural.ro/',
    streams: [],
    rbSearch: 'Radio Romania Cultural',
    network: {
      en: 'SRR · Culture, Theatre & Ideas',
      ro: 'SRR · Cultură, Teatru & Idei',
      it: 'SRR · Cultura, Teatro & Idee',
    },
  },
  {
    id: 'ro-muzical',
    country: 'RO',
    genre: 'classical',
    name: 'Radio România Muzical',
    badge: 'SRR',
    color: '#fbbf24',
    homepage: 'https://www.romania-muzical.ro/',
    streams: [],
    rbSearch: 'Radio Romania Muzical',
    network: {
      en: 'SRR · Symphonic, Opera & Jazz',
      ro: 'SRR · Simfonic, Operă & Jazz',
      it: 'SRR · Sinfonica, Opera & Jazz',
    },
  },
  {
    id: 'ro-bucuresti',
    country: 'RO',
    genre: 'pop',
    name: 'București FM 98.3',
    badge: 'SRR',
    color: '#38bdf8',
    homepage: 'https://www.bucurestifm.ro/',
    streams: [],
    rbSearch: 'Bucuresti FM',
    network: {
      en: 'SRR · Urban Public Radio',
      ro: 'SRR · Public Regional Urban',
      it: 'SRR · Radio Pubblica Urbana',
    },
  },
  {
    id: 'ro-cluj',
    country: 'RO',
    genre: 'news',
    name: 'Radio Cluj',
    badge: 'SRR',
    color: '#93c5fd',
    homepage: 'https://www.radiocluj.ro/',
    streams: [],
    rbSearch: 'Radio Cluj',
    network: {
      en: 'SRR · Transylvania Regional Public',
      ro: 'SRR · Post Public Regional Transilvania',
      it: 'SRR · Radio Pubblica Transilvania',
    },
  },
  {
    id: 'ro-europafm',
    country: 'RO',
    genre: 'pop',
    name: 'Europa FM',
    badge: 'RO',
    color: '#3b82f6',
    homepage: 'https://www.europafm.ro/',
    streams: ['https://astreaming.edi.ro:8443/EuropaFM_aac'],
    rbSearch: 'Europa FM',
    network: {
      en: 'News & Pop-Rock · National',
      ro: 'Știri & Pop-Rock · Național',
      it: 'Notizie & Pop-Rock · Nazionale',
    },
  },
  {
    id: 'ro-digifm',
    country: 'RO',
    genre: 'news',
    name: 'Digi FM',
    badge: 'RO',
    color: '#22d3ee',
    homepage: 'https://www.digifm.ro/',
    streams: [],
    rbSearch: 'Digi FM',
    network: {
      en: 'News & Music · National',
      ro: 'Știri & Muzică · Național',
      it: 'Notizie & Musica · Nazionale',
    },
  },
  {
    id: 'ro-profm',
    country: 'RO',
    genre: 'pop',
    name: 'ProFM România',
    badge: 'HITS',
    color: '#f43f5e',
    homepage: 'https://www.profm.ro/',
    streams: [],
    rbSearch: 'ProFM',
    network: {
      en: 'Hit Radio & Entertainment',
      ro: 'Hit Radio & Matinal Național',
      it: 'Hit Radio & Intrattenimento',
    },
  },
  {
    id: 'ro-rockfm',
    country: 'RO',
    genre: 'rock',
    name: 'Rock FM',
    badge: 'ROCK',
    color: '#f87171',
    homepage: 'https://www.rockfm.ro/',
    streams: ['https://live.rockfm.ro/rockfm.aacp'],
    rbSearch: 'Rock FM',
    network: {
      en: 'Classic & Alternative Rock',
      ro: 'Rock Clasic & Alternativ',
      it: 'Rock Classico & Alternativo',
    },
  },
  {
    id: 'ro-guerrilla',
    country: 'RO',
    genre: 'rock',
    name: 'Radio Guerrilla',
    badge: 'ALT',
    color: '#4ade80',
    homepage: 'https://www.guerrillaradio.ro/',
    streams: [],
    rbSearch: 'Guerrilla',
    network: {
      en: 'Alternative, Indie & Culture',
      ro: 'Alternativ, Indie & Cultură',
      it: 'Alternativa, Indie & Cultura',
    },
  },
  {
    id: 'ro-kissfm',
    country: 'RO',
    genre: 'pop',
    name: 'Kiss FM România',
    badge: 'HITS',
    color: '#fb7185',
    homepage: 'https://www.kissfm.ro/',
    streams: ['https://live.kissfm.ro/kissfm.aacp'],
    rbSearch: 'Kiss FM',
    network: {
      en: 'Top 40 · Hit Radio',
      ro: 'Top 40 · Hit Radio',
      it: 'Top 40 · Grandi Hit',
    },
  },
  {
    id: 'ro-magicfm',
    country: 'RO',
    genre: 'chill',
    name: 'Magic FM',
    badge: 'SOFT',
    color: '#a78bfa',
    homepage: 'https://www.magicfm.ro/',
    streams: ['https://live.magicfm.ro/magicfm.aacp'],
    rbSearch: 'Magic FM',
    network: {
      en: 'Soft Pop, 80s & 90s',
      ro: "Soft Pop, Anii '80 & '90",
      it: "Soft Pop, Anni '80 & '90",
    },
  },
  {
    id: 'ro-virgin',
    country: 'RO',
    genre: 'pop',
    name: 'Virgin Radio România',
    badge: 'CHR',
    color: '#ef4444',
    homepage: 'https://virginradio.ro/',
    streams: ['https://astreaming.edi.ro:8443/VirginRadio_aac'],
    rbSearch: 'Virgin Radio',
    network: {
      en: 'Pop, Urban & New Music',
      ro: 'Pop, Urban & Muzică Nouă',
      it: 'Pop, Urban & Nuove Uscite',
    },
  },
  {
    id: 'ro-vibefm',
    country: 'RO',
    genre: 'dance',
    name: 'Vibe FM',
    badge: 'VIBE',
    color: '#fb923c',
    homepage: 'https://www.vibefm.ro/',
    streams: ['https://astreaming.edi.ro:8443/VibeFM_aac'],
    rbSearch: 'Vibe FM',
    network: {
      en: 'Retro Dance & 90s-00s Grooves',
      ro: 'Dance Retro & Groove 90s–00s',
      it: 'Dance Retro & Groove 90s–00s',
    },
  },
  {
    id: 'ro-dancefm',
    country: 'RO',
    genre: 'dance',
    name: 'Dance FM 89.5',
    badge: 'CLUB',
    color: '#2dd4bf',
    homepage: 'https://www.dancefm.ro/',
    streams: [],
    rbSearch: 'Dance FM',
    network: {
      en: 'House, Club & Electronic',
      ro: 'House, Club & Electronic',
      it: 'House, Club & Elettronica',
    },
  },
  {
    id: 'ro-rfi',
    country: 'RO',
    genre: 'news',
    name: 'RFI România',
    badge: 'RFI',
    color: '#f87171',
    homepage: 'https://www.rfi.ro/',
    streams: [],
    rbSearch: 'RFI Romania',
    network: {
      en: 'International News, Europe & Francophonie',
      ro: 'Actualitate Internațională & Cultură',
      it: 'Attualità Internazionale & Cultura',
    },
  },

  // ─── REPUBLICA MOLDOVA ───
  {
    id: 'md-radiomoldova',
    country: 'MD',
    genre: 'news',
    name: 'Radio Moldova Actualități',
    badge: 'TRM',
    color: '#60a5fa',
    homepage: 'https://radiomoldova.md/',
    streams: [],
    rbSearch: 'Radio Moldova',
    network: {
      en: 'TRM · National Public Broadcaster',
      ro: 'TRM · Postul Public Național Chișinău',
      it: 'TRM · Emittente Pubblica Nazionale',
    },
  },
  {
    id: 'md-muzical',
    country: 'MD',
    genre: 'classical',
    name: 'Radio Moldova Muzical',
    badge: 'TRM',
    color: '#fbbf24',
    homepage: 'https://radiomoldova.md/',
    streams: [],
    rbSearch: 'Radio Moldova Muzical',
    network: {
      en: 'TRM · Classical, Jazz & Heritage',
      ro: 'TRM · Muzică Clasică, Jazz & Patrimoniu',
      it: 'TRM · Classica, Jazz & Patrimonio',
    },
  },
  {
    id: 'md-jurnalfm',
    country: 'MD',
    genre: 'pop',
    name: 'Jurnal FM',
    badge: 'MD',
    color: '#38bdf8',
    homepage: 'https://www.jurnalfm.md/',
    streams: [],
    rbSearch: 'Jurnal FM',
    network: {
      en: 'News & Adult Contemporary · Chișinău',
      ro: 'Știri & Muzică · Chișinău',
      it: 'Notizie & Musica · Chișinău',
    },
  },
  {
    id: 'md-chisinau',
    country: 'MD',
    genre: 'news',
    name: 'Radio Chișinău',
    badge: 'SRR',
    color: '#a78bfa',
    homepage: 'https://radiochisinau.md/',
    streams: [],
    rbSearch: 'Radio Chisinau',
    network: {
      en: 'SRR · News, Culture & Music',
      ro: 'SRR · Informație, Cultură & Muzică',
      it: 'SRR · Informazione, Cultura & Musica',
    },
  },

  // ─── ITALIA (RAI Servizio Pubblico & Emittenti Nazionali Licenziate) ───
  {
    id: 'it-rai1',
    country: 'IT',
    genre: 'news',
    name: 'Rai Radio 1',
    badge: 'RAI',
    color: '#60a5fa',
    homepage: 'https://www.raiplaysound.it/radio1',
    streams: ['https://icestreaming.rai.it/1.mp3'],
    rbSearch: 'Rai Radio 1',
    network: {
      en: 'RAI · Public Service · News & Sport',
      ro: 'RAI · Post Public · Știri & Sport',
      it: 'RAI · Servizio Pubblico · Notizie & Sport',
    },
  },
  {
    id: 'it-rai2',
    country: 'IT',
    genre: 'pop',
    name: 'Rai Radio 2',
    badge: 'RAI',
    color: '#f472b6',
    homepage: 'https://www.raiplaysound.it/radio2',
    streams: ['https://icestreaming.rai.it/2.mp3'],
    rbSearch: 'Rai Radio 2',
    network: {
      en: 'RAI · Public Service · Pop & Shows',
      ro: 'RAI · Post Public · Pop & Emisiuni',
      it: 'RAI · Servizio Pubblico · Pop & Intrattenimento',
    },
  },
  {
    id: 'it-rai3',
    country: 'IT',
    genre: 'classical',
    name: 'Rai Radio 3',
    badge: 'RAI',
    color: '#34d399',
    homepage: 'https://www.raiplaysound.it/radio3',
    streams: ['https://icestreaming.rai.it/3.mp3'],
    rbSearch: 'Rai Radio 3',
    network: {
      en: 'RAI · Culture, Theatre & Concerts',
      ro: 'RAI · Cultură, Teatru & Concerte',
      it: 'RAI · Cultura, Teatro & Concerti',
    },
  },
  {
    id: 'it-raiclassica',
    country: 'IT',
    genre: 'classical',
    name: 'Rai Radio Classica',
    badge: 'RAI',
    color: '#fbbf24',
    homepage: 'https://www.raiplaysound.it/radioclassica',
    streams: ['https://icestreaming.rai.it/5.mp3'],
    rbSearch: 'Rai Radio Classica',
    network: {
      en: 'RAI · Symphonic, Opera & Chamber',
      ro: 'RAI · Simfonic, Operă & Cameră',
      it: 'RAI · Sinfonica, Opera & Camera',
    },
  },
  {
    id: 'it-raitutta',
    country: 'IT',
    genre: 'pop',
    name: 'Rai Tutta Italiana',
    badge: 'RAI',
    color: '#38bdf8',
    homepage: 'https://www.raiplaysound.it/radiotuttaitaliana',
    streams: ['https://icestreaming.rai.it/4.mp3'],
    rbSearch: 'Rai Radio Tutta Italiana',
    network: {
      en: 'RAI · Italian Songwriters & Classics',
      ro: 'RAI · Muzică Italiană & Cantautori',
      it: "RAI · Canzone d'Autore & Italiana",
    },
  },
  {
    id: 'it-deejay',
    country: 'IT',
    genre: 'pop',
    name: 'Radio Deejay',
    badge: 'DJ',
    color: '#fb7185',
    homepage: 'https://www.deejay.it/',
    streams: ['https://4c4b867c89244861ac216426883d1ad0.msvdn.net/radiodeejay/radiodeejay/master_ma.m3u8'],
    rbSearch: 'Radio Deejay',
    network: {
      en: 'One Nation One Station · Pop & Talk',
      ro: 'Pop, Show-uri & Cultură Urbană · Milano',
      it: 'One Nation One Station · Milano',
    },
  },
  {
    id: 'it-radio24',
    country: 'IT',
    genre: 'news',
    name: 'Radio 24 · Il Sole 24 Ore',
    badge: '24',
    color: '#fb923c',
    homepage: 'https://www.radio24.ilsole24ore.com/',
    streams: [],
    rbSearch: 'Radio 24',
    network: {
      en: 'News, Economics & Talk · Il Sole 24 Ore',
      ro: 'Știri, Economie & Dezbateri · Milano',
      it: 'Notizie, Economia & Attualità · Il Sole 24 Ore',
    },
  },
  {
    id: 'it-capital',
    country: 'IT',
    genre: 'rock',
    name: 'Radio Capital',
    badge: 'CAP',
    color: '#a78bfa',
    homepage: 'https://www.capital.it/',
    streams: [],
    rbSearch: 'Radio Capital',
    network: {
      en: 'Classic Soul, Rock & Quality Pop',
      ro: 'Soul Clasic, Rock & Muzică de Colecție',
      it: 'Classici, Soul, Rock & Musica di Qualità',
    },
  },
  {
    id: 'it-rtl1025',
    country: 'IT',
    genre: 'pop',
    name: 'RTL 102.5',
    badge: 'IT',
    color: '#ef4444',
    homepage: 'https://www.rtl.it/',
    streams: ['https://streamingv2.shoutcast.com/rtl-1025'],
    rbSearch: 'RTL 102.5',
    network: {
      en: 'National Hit Radio · Pop & Live',
      ro: 'Hit Radio Național · Pop & Live',
      it: 'Radiovisione Nazionale · Grandi Hit',
    },
  },
  {
    id: 'it-rds',
    country: 'IT',
    genre: 'pop',
    name: 'RDS 100% Grandi Successi',
    badge: 'RDS',
    color: '#fb923c',
    homepage: 'https://www.rds.it/',
    streams: ['https://icstream.rds.radio/rds'],
    rbSearch: 'RDS',
    network: {
      en: 'Pop & Greatest Hits',
      ro: 'Pop & Mari Succese',
      it: 'Pop & 100% Grandi Successi',
    },
  },
  {
    id: 'it-virgin',
    country: 'IT',
    genre: 'rock',
    name: 'Virgin Radio Italia',
    badge: 'ROCK',
    color: '#f87171',
    homepage: 'https://www.virginradio.it/',
    streams: ['https://icecast.unitedradio.it/Virgin.mp3'],
    rbSearch: 'Virgin Radio',
    network: {
      en: 'Style Rock · Milan',
      ro: 'Style Rock · Milano',
      it: 'Style Rock · Milano',
    },
  },
  {
    id: 'it-rmc',
    country: 'IT',
    genre: 'jazz',
    name: 'Radio Monte Carlo (RMC)',
    badge: 'RMC',
    color: '#eab308',
    homepage: 'https://www.radiomontecarlo.net/',
    streams: ['https://icecast.unitedradio.it/RMC.mp3'],
    rbSearch: 'Radio Monte Carlo',
    network: {
      en: 'Jazz, Soul & Refined Lounge',
      ro: 'Jazz, Soul & Lounge Rafinat',
      it: 'Jazz, Soul, Lounge & Gran Classe',
    },
  },
  {
    id: 'it-radio105',
    country: 'IT',
    genre: 'pop',
    name: 'Radio 105',
    badge: '105',
    color: '#fde047',
    homepage: 'https://www.105.net/',
    streams: ['https://icecast.unitedradio.it/Radio105.mp3'],
    rbSearch: 'Radio 105',
    network: {
      en: 'Pop, Urban & Entertainment',
      ro: 'Pop, Urban & Divertisment',
      it: 'Pop, Urban & Intrattenimento',
    },
  },
  {
    id: 'it-m2o',
    country: 'IT',
    genre: 'dance',
    name: 'Radio m2o',
    badge: 'M2O',
    color: '#2dd4bf',
    homepage: 'https://www.m2o.it/',
    streams: [],
    rbSearch: 'm2o',
    network: {
      en: 'Dance, Club & Electronic · Italy',
      ro: 'Dance, Electronic & Club · Italia',
      it: 'Deejay Station · Dance & Elettronica',
    },
  },
  {
    id: 'it-radiofreccia',
    country: 'IT',
    genre: 'rock',
    name: 'Radiofreccia',
    badge: 'ROCK',
    color: '#c084fc',
    homepage: 'https://www.rtl.it/radiofreccia/',
    streams: ['https://streamingv2.shoutcast.com/radiofreccia'],
    rbSearch: 'Radiofreccia',
    network: {
      en: 'Classic & Indie Rock',
      ro: 'Rock Clasic & Indie',
      it: 'Libera Come Noi · Rock Classico & Indie',
    },
  },
  {
    id: 'it-kisskiss',
    country: 'IT',
    genre: 'dance',
    name: 'Radio Kiss Kiss',
    badge: 'IT',
    color: '#f43f5e',
    homepage: 'https://kisskiss.it/',
    streams: ['https://ice07.fluidstream.net/KissKiss.mp3'],
    rbSearch: 'Radio Kiss Kiss',
    network: {
      en: 'Pop, Soul & Feel-Good',
      ro: 'Pop, Soul & Bună Dispoziție',
      it: 'Pop, Soul & Energia Positiva',
    },
  },

  // ─── INTERNATIONAL FLAGSHIP PUBLIC & AUDIOPHILE STATIONS ───
  {
    id: 'gb-bbc-world',
    country: 'GB',
    genre: 'news',
    name: 'BBC World Service',
    badge: 'BBC',
    color: '#f87171',
    homepage: 'https://www.bbc.co.uk/sounds/play/live:bbc_world_service',
    streams: ['https://stream.live.vc.bbcmedia.co.uk/bbc_world_service'],
    rbSearch: 'BBC World Service',
    network: {
      en: 'BBC · Global News & Documentaries',
      ro: 'BBC · Știri Globale & Documentare',
      it: 'BBC · Notizie Globali & Documentari',
    },
  },
  {
    id: 'gb-bbc-6music',
    country: 'GB',
    genre: 'rock',
    name: 'BBC Radio 6 Music',
    badge: 'BBC',
    color: '#34d399',
    homepage: 'https://www.bbc.co.uk/6music',
    streams: [],
    rbSearch: 'BBC Radio 6 Music',
    network: {
      en: 'BBC · Alternative, Indie, Soul & Electronic',
      ro: 'BBC · Alternativ, Indie, Soul & Electronic',
      it: 'BBC · Alternativa, Indie, Soul & Elettronica',
    },
  },
  {
    id: 'gb-classicfm',
    country: 'GB',
    genre: 'classical',
    name: 'Classic FM UK',
    badge: 'UK',
    color: '#fbbf24',
    homepage: 'https://www.classicfm.com/',
    streams: [],
    rbSearch: 'Classic FM',
    network: {
      en: 'Classical Masterpieces & Film Scores',
      ro: 'Capodopere Clasice & Muzică de Film',
      it: 'Capolavori Classici & Colonne Sonore',
    },
  },
  {
    id: 'fr-fip',
    country: 'FR',
    genre: 'jazz',
    name: 'FIP · Radio France',
    badge: 'FIP',
    color: '#f472b6',
    homepage: 'https://www.radiofrance.fr/fip',
    streams: ['https://icecast.radiofrance.fr/fip-hifi.aac'],
    rbSearch: 'FIP',
    network: {
      en: 'Radio France · Eclectic Jazz, Groove & World (Ad-Free)',
      ro: 'Radio France · Jazz Eclectic, Groove & World (Fără reclame)',
      it: 'Radio France · Jazz Eclettico, Groove & World (Senza pubblicità)',
    },
  },
  {
    id: 'fr-franceinter',
    country: 'FR',
    genre: 'news',
    name: 'France Inter',
    badge: 'RF',
    color: '#fb7185',
    homepage: 'https://www.radiofrance.fr/franceinter',
    streams: ['https://icecast.radiofrance.fr/franceinter-hifi.aac'],
    rbSearch: 'France Inter',
    network: {
      en: 'Radio France · News, Talk & Culture',
      ro: 'Radio France · Actualitate, Idei & Cultură',
      it: 'Radio France · Attualità, Idee & Cultura',
    },
  },
  {
    id: 'fr-francemusique',
    country: 'FR',
    genre: 'classical',
    name: 'France Musique',
    badge: 'RF',
    color: '#c084fc',
    homepage: 'https://www.radiofrance.fr/francemusique',
    streams: ['https://icecast.radiofrance.fr/francemusique-hifi.aac'],
    rbSearch: 'France Musique',
    network: {
      en: 'Radio France · Classical, Concerts & Jazz',
      ro: 'Radio France · Muzică Clasică, Concerte & Jazz',
      it: 'Radio France · Classica, Concerti & Jazz',
    },
  },
  {
    id: 'de-dlf',
    country: 'DE',
    genre: 'news',
    name: 'Deutschlandfunk',
    badge: 'DLF',
    color: '#60a5fa',
    homepage: 'https://www.deutschlandfunk.de/',
    streams: ['https://st01.sslstream.dlf.de/dlf/01/high/aac/stream.aac'],
    rbSearch: 'Deutschlandfunk',
    network: {
      en: 'German National Public News & Culture',
      ro: 'Postul Public German de Știri & Cultură',
      it: 'Radio Pubblica Tedesca · Notizie & Cultura',
    },
  },
  {
    id: 'de-1live',
    country: 'DE',
    genre: 'pop',
    name: 'WDR 1LIVE',
    badge: 'WDR',
    color: '#38bdf8',
    homepage: 'https://www1.wdr.de/radio/1live/',
    streams: [],
    rbSearch: '1LIVE',
    network: {
      en: 'WDR · Pop, Indie & Electronic · Cologne',
      ro: 'WDR · Pop, Indie & Electronic · Köln',
      it: 'WDR · Pop, Indie & Elettronica · Colonia',
    },
  },
  {
    id: 'es-rne3',
    country: 'ES',
    genre: 'rock',
    name: 'Radio 3 · RNE España',
    badge: 'RNE',
    color: '#fb7185',
    homepage: 'https://www.rtve.es/play/radio/radio-3/',
    streams: [],
    rbSearch: 'Radio 3 RNE',
    network: {
      en: 'RTVE · Indie, Alternative & Culture · Madrid',
      ro: 'RTVE · Indie, Alternativ & Cultură · Madrid',
      it: 'RTVE · Indie, Alternativa & Cultura · Madrid',
    },
  },
  {
    id: 'ch-swissjazz',
    country: 'CH',
    genre: 'jazz',
    name: 'Radio Swiss Jazz',
    badge: 'SRG',
    color: '#fbbf24',
    homepage: 'https://www.radioswissjazz.ch/',
    streams: ['https://stream.srg-ssr.ch/m/rsj/mp3_128'],
    rbSearch: 'Radio Swiss Jazz',
    network: {
      en: 'SRG SSR · Pure Jazz, Soul & Blues (Ad-Free)',
      ro: 'SRG SSR · Jazz Pur, Soul & Blues (Fără reclame)',
      it: 'SRG SSR · Jazz, Soul & Blues (Senza pubblicità)',
    },
  },
  {
    id: 'ch-swissclassic',
    country: 'CH',
    genre: 'classical',
    name: 'Radio Swiss Classic',
    badge: 'SRG',
    color: '#93c5fd',
    homepage: 'https://www.radioswissclassic.ch/',
    streams: ['https://stream.srg-ssr.ch/m/rsc_de/mp3_128'],
    rbSearch: 'Radio Swiss Classic',
    network: {
      en: 'SRG SSR · 24/7 Classical Music (Ad-Free)',
      ro: 'SRG SSR · Muzică Clasică 24/7 (Fără reclame)',
      it: 'SRG SSR · Musica Classica 24/7 (Senza pubblicità)',
    },
  },
  {
    id: 'ch-swisspop',
    country: 'CH',
    genre: 'pop',
    name: 'Radio Swiss Pop',
    badge: 'SRG',
    color: '#f472b6',
    homepage: 'https://www.radioswisspop.ch/',
    streams: ['https://stream.srg-ssr.ch/m/rsp/mp3_128'],
    rbSearch: 'Radio Swiss Pop',
    network: {
      en: 'SRG SSR · Melodic Pop & Classics (Ad-Free)',
      ro: 'SRG SSR · Pop Melodic & Clasice (Fără reclame)',
      it: 'SRG SSR · Pop Melodico & Classici (Senza pubblicità)',
    },
  },
  {
    id: 'us-kexp',
    country: 'US',
    genre: 'rock',
    name: 'KEXP 90.3 FM Seattle',
    badge: 'KEXP',
    color: '#fb923c',
    homepage: 'https://www.kexp.org/',
    streams: ['https://kexp-mp3-128.streamguys1.com/kexp128.mp3'],
    rbSearch: 'KEXP',
    network: {
      en: 'Listener-Powered Indie, Rock & Global Music',
      ro: 'Indie, Rock & Muzică Curată de DJ · Seattle',
      it: 'Indie, Rock & Musica Selezionata · Seattle',
    },
  },
  {
    id: 'us-somafm-groove',
    country: 'US',
    genre: 'chill',
    name: 'SomaFM · Groove Salad',
    badge: 'SOMA',
    color: '#4ade80',
    homepage: 'https://somafm.com/groovesalad/',
    streams: ['https://ice2.somafm.com/groovesalad-128-mp3'],
    rbSearch: 'SomaFM Groove Salad',
    network: {
      en: 'Ambient, Downtempo & Chill Beats · San Francisco',
      ro: 'Ambient, Downtempo & Chill · San Francisco',
      it: 'Ambient, Downtempo & Chill · San Francisco',
    },
  },
];

export function getCuratedSubtitle(st: CuratedPublicStation, language: SapiraLanguage): string {
  return language === 'ro' ? st.network.ro : language === 'it' ? st.network.it : st.network.en;
}

const MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

export const DEFAULT_RADIO_COUNTRIES = [
  'RO', 'MD', 'IT', 'GB', 'FR', 'DE', 'ES', 'PT', 'NL', 'BE', 'CH', 'AT', 'IE',
  'PL', 'CZ', 'SK', 'HU', 'BG', 'GR', 'HR', 'SI', 'RS', 'BA', 'ME', 'AL', 'MK',
  'UA', 'TR', 'CY', 'SE', 'NO', 'DK', 'FI', 'IS', 'EE', 'LV', 'LT', 'LU', 'MT',
  'US', 'CA', 'MX', 'BR', 'AR', 'CL', 'CO', 'PE', 'UY',
  'AU', 'NZ', 'JP', 'KR', 'SG', 'TW', 'HK', 'IN', 'ID', 'PH', 'TH', 'VN', 'AE', 'IL',
  'ZA', 'EG', 'MA', 'TN', 'KE', 'NG',
];

const RADIO_CACHE_TTL_MS = 10 * 60 * 1000;
const RADIO_PERSIST_TTL_MS = 12 * 60 * 60 * 1000;
const RADIO_PERSIST_KEY = 'sapira.desktop.radio.cache.v1';
const RADIO_MIRROR_KEY = 'sapira.desktop.radio.mirror.v1';

const radioJsonCache = new Map<string, { ts: number; data: unknown[] }>();
let preferredRadioMirror: string | null = (() => {
  try {
    const saved = localStorage.getItem(RADIO_MIRROR_KEY);
    return saved && MIRRORS.includes(saved) ? saved : null;
  } catch {
    return null;
  }
})();
let radioPersistLoaded = false;

function hydrateRadioCache(): void {
  if (radioPersistLoaded) return;
  radioPersistLoaded = true;
  try {
    const raw = localStorage.getItem(RADIO_PERSIST_KEY);
    if (!raw) return;
    const entries = JSON.parse(raw) as Array<[string, { ts: number; data: unknown[] }]>;
    if (!Array.isArray(entries)) return;
    const now = Date.now();
    for (const [k, v] of entries) {
      if (typeof k === 'string' && v && typeof v.ts === 'number' && now - v.ts < RADIO_PERSIST_TTL_MS && Array.isArray(v.data)) {
        radioJsonCache.set(k, v);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistRadioCache(): void {
  try {
    const recent = Array.from(radioJsonCache.entries()).slice(-10);
    localStorage.setItem(RADIO_PERSIST_KEY, JSON.stringify(recent));
  } catch {
    // ignore quota errors
  }
}

function rememberRadioMirror(host: string): void {
  preferredRadioMirror = host;
  try {
    localStorage.setItem(RADIO_MIRROR_KEY, host);
  } catch {
    // ignore
  }
}

async function fetchSingleMirror(
  host: string,
  endpointPath: string,
  parentSignal?: AbortSignal,
  timeoutMs = 2400
): Promise<{ host: string; data: unknown[] }> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  parentSignal?.addEventListener('abort', abort, { once: true });
  const timer = window.setTimeout(abort, timeoutMs);
  try {
    const res = await fetch(`${host}${endpointPath}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Invalid JSON array');
    return { host, data };
  } finally {
    window.clearTimeout(timer);
    parentSignal?.removeEventListener('abort', abort);
  }
}

function storeRadioCache(endpointPath: string, data: unknown[]): void {
  if (radioJsonCache.size > 60) {
    const oldestKey = radioJsonCache.keys().next().value;
    if (oldestKey) radioJsonCache.delete(oldestKey);
  }
  radioJsonCache.set(endpointPath, { ts: Date.now(), data });
  persistRadioCache();
}

async function refreshRadioJsonInBackground(endpointPath: string): Promise<unknown[] | null> {
  if (preferredRadioMirror) {
    try {
      const hit = await fetchSingleMirror(preferredRadioMirror, endpointPath, undefined, 2400);
      storeRadioCache(endpointPath, hit.data);
      return hit.data;
    } catch {
      preferredRadioMirror = null;
    }
  }
  const raceController = new AbortController();
  try {
    const winner = await Promise.any(
      MIRRORS.map((host) => fetchSingleMirror(host, endpointPath, raceController.signal, 2800))
    );
    rememberRadioMirror(winner.host);
    storeRadioCache(endpointPath, winner.data);
    raceController.abort();
    return winner.data;
  } catch {
    return null;
  }
}

async function fetchRadioJson(endpointPath: string, signal?: AbortSignal): Promise<unknown[] | null> {
  hydrateRadioCache();
  const cached = radioJsonCache.get(endpointPath);
  if (cached) {
    const age = Date.now() - cached.ts;
    if (age < RADIO_CACHE_TTL_MS) return cached.data;
    if (age < RADIO_PERSIST_TTL_MS) {
      // Stale-while-revalidate: return cached stations immediately in 0ms and refresh silently
      void refreshRadioJsonInBackground(endpointPath);
      return cached.data;
    }
  }
  if (signal?.aborted) return null;

  // Fast path: if we already know the fastest mirror, try it first
  if (preferredRadioMirror) {
    try {
      const hit = await fetchSingleMirror(preferredRadioMirror, endpointPath, signal, 2200);
      storeRadioCache(endpointPath, hit.data);
      return hit.data;
    } catch {
      if (signal?.aborted) return null;
      preferredRadioMirror = null;
    }
  }

  // Cold start or failover: race all mirrors in parallel and abort slower ones immediately
  const raceController = new AbortController();
  const abortRace = () => raceController.abort();
  signal?.addEventListener('abort', abortRace, { once: true });
  try {
    const winner = await Promise.any(
      MIRRORS.map((host) => fetchSingleMirror(host, endpointPath, raceController.signal, 2800))
    );
    rememberRadioMirror(winner.host);
    storeRadioCache(endpointPath, winner.data);
    raceController.abort();
    return winner.data;
  } catch {
    return cached?.data ?? null;
  } finally {
    signal?.removeEventListener('abort', abortRace);
  }
}

export async function fetchRadioCountries(signal: AbortSignal): Promise<string[]> {
  const values = await fetchRadioJson('/json/countrycodes?hidebroken=true', signal);
  const codes = (values ?? []).flatMap((value) => {
    const row = value as { name?: unknown; stationcount?: unknown } | null;
    const code = row?.name;
    const count = Number(row?.stationcount ?? 1);
    return typeof code === 'string' && /^[A-Z]{2}$/.test(code) && count >= 3 ? [code] : [];
  });
  return [...new Set([...DEFAULT_RADIO_COUNTRIES, ...codes])];
}

function isSafeFavicon(url: unknown): url is string {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false;
  return !/hj0758\.cn|90s3nergy\.com|fbcdn\.net|fbsbx\.com|cdninstagram\.com/i.test(url);
}

function isSupportedRadioStream(raw: Record<string, unknown>, url: string): boolean {
  if (!/^https:\/\//i.test(url)) return false;
  if (raw.lastcheckok === 0) return false;
  if (/\.(pls|asx|ram|wax|wma|flv)(\?|$)/i.test(url)) return false;
  const codec = String(raw.codec || '').toUpperCase().trim();
  if (!codec || codec === 'UNKNOWN') return true;
  return (
    codec.includes('MP3') ||
    codec.includes('AAC') ||
    codec.includes('OGG') ||
    codec.includes('OPUS') ||
    codec.includes('FLAC') ||
    codec.includes('HLS')
  );
}

function normalizeStationKey(name: string, country: string): string {
  const folded = name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b(hd|aac|aacp|mp3|128k|192k|256k|320k|live|stream|online|hq)\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
  return `${country}:${folded || name.toLowerCase()}`;
}

function normalizeStations(rawList: unknown[]): RadioStationItem[] {
  const seenUrls = new Set<string>();
  const byKey = new Map<string, RadioStationItem>();

  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const url = String(r.url_resolved || r.url || '').trim();
    const name = String(r.name || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!url || !name || seenUrls.has(url)) continue;
    if (!isSupportedRadioStream(r, url)) continue;
    seenUrls.add(url);

    const country = String(r.countrycode || r.country || '').toUpperCase();
    const key = normalizeStationKey(name, country);
    const bitrate = Number(r.bitrate || 0);
    const codecRaw = String(r.codec || '').toUpperCase().trim();
    const codec = codecRaw && codecRaw !== 'UNKNOWN' ? codecRaw : undefined;
    const hp =
      typeof r.homepage === 'string' && /^https?:\/\//i.test(r.homepage) ? r.homepage : undefined;

    const existing = byKey.get(key);
    if (existing) {
      const nextFallbacks = [...(existing.fallbacks ?? [])];
      if (bitrate > existing.bitrate && existing.bitrate > 0) {
        // Promote higher-quality stream and keep old URL as fallback
        if (!nextFallbacks.includes(existing.url)) nextFallbacks.unshift(existing.url);
        existing.url = url;
        existing.bitrate = bitrate;
        existing.codec = codec || existing.codec;
      } else if (!nextFallbacks.includes(url)) {
        nextFallbacks.push(url);
      }
      existing.fallbacks = nextFallbacks.slice(0, 5);
      if (!existing.favicon && isSafeFavicon(r.favicon)) existing.favicon = r.favicon;
      if (!existing.homepage && hp) existing.homepage = hp;
      continue;
    }

    byKey.set(key, {
      id: String(r.stationuuid || url),
      name,
      url,
      fallbacks: [],
      country,
      tags: String(r.tags || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(' · '),
      language: String(r.language || '').trim() || undefined,
      codec,
      bitrate,
      favicon: isSafeFavicon(r.favicon) ? r.favicon : undefined,
      homepage: hp,
      kind: 'audio',
    });
  }

  return [...byKey.values()];
}

const GENRE_TAG_MAP: Record<Exclude<RadioGenreFilter, 'top'>, string> = {
  news: 'news',
  pop: 'pop',
  rock: 'rock',
  jazz: 'jazz',
  classical: 'classical',
  dance: 'dance',
  chill: 'chillout',
  synthwave: 'synthwave',
};

export async function searchRadioStations(params: {
  query?: string;
  preset?: RadioGenreFilter;
  countryCode?: string;
  signal?: AbortSignal;
}): Promise<RadioStationItem[] | null> {
  const q = new URLSearchParams({
    hidebroken: 'true',
    is_https: 'true',
    order: 'clickcount',
    reverse: 'true',
    limit: '65',
  });

  const query = params.query?.trim();
  if (query) q.set('name', query);
  if (params.countryCode) q.set('countrycode', params.countryCode);
  if (params.preset && params.preset !== 'top') {
    q.set('tag', GENRE_TAG_MAP[params.preset] || params.preset);
  }

  const raw = await fetchRadioJson(`/json/stations/search?${q.toString()}`, params.signal);
  return raw ? normalizeStations(raw).slice(0, 45) : null;
}

const resolvedCuratedCache = new Map<string, string[]>();

export async function resolveCuratedStationStreams(
  preset: CuratedPublicStation
): Promise<string[]> {
  const cached = resolvedCuratedCache.get(preset.id) ?? [];
  const staticUrls = preset.streams.filter((u) => u.startsWith('https://'));
  if (staticUrls.length > 0 && cached.length > 0) {
    return [...new Set([...staticUrls, ...cached])];
  }
  if (staticUrls.length > 0) {
    return staticUrls;
  }
  if (cached.length > 0) return cached;

  const q = new URLSearchParams({
    countrycode: preset.country,
    name: preset.rbSearch || preset.name,
    is_https: 'true',
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    limit: '12',
  });
  const raw = await fetchRadioJson(`/json/stations/search?${q.toString()}`);
  const urls: string[] = [];
  for (const item of raw ?? []) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const u = String(r.url_resolved || r.url || '').trim();
    if (u && isSupportedRadioStream(r, u) && !urls.includes(u)) {
      urls.push(u);
    }
  }
  if (urls.length > 0) {
    resolvedCuratedCache.set(preset.id, urls);
  }
  return urls;
}

export async function resolveCuratedStationUrl(
  preset: CuratedPublicStation
): Promise<string | null> {
  const urls = await resolveCuratedStationStreams(preset);
  return urls[0] ?? null;
}

export async function resolveRadioFailoverUrls(params: {
  stationName: string;
  countryCode?: string;
  excludeUrl?: string;
}): Promise<string[]> {
  const q = new URLSearchParams({
    name: params.stationName,
    is_https: 'true',
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    limit: '12',
  });
  if (params.countryCode && /^[A-Z]{2}$/.test(params.countryCode)) {
    q.set('countrycode', params.countryCode);
  }
  const raw = await fetchRadioJson(`/json/stations/search?${q.toString()}`);
  const urls: string[] = [];
  for (const item of raw ?? []) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const u = String(r.url_resolved || r.url || '').trim();
    if (u && u !== params.excludeUrl && isSupportedRadioStream(r, u) && !urls.includes(u)) {
      urls.push(u);
    }
  }
  return urls;
}

const FAVORITE_STREAMS_KEY = 'sapira.favorite.streams.v1';

export function loadFavoriteStreams(): RadioStationItem[] {
  try {
    const raw = localStorage.getItem(FAVORITE_STREAMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RadioStationItem[]) : [];
  } catch {
    return [];
  }
}

export function saveFavoriteStreams(items: RadioStationItem[]): void {
  try {
    localStorage.setItem(FAVORITE_STREAMS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function toggleFavoriteStream(
  prev: RadioStationItem[],
  station: RadioStationItem
): RadioStationItem[] {
  const exists = prev.some((s) => s.url === station.url || (s.id && s.id === station.id));
  const next = exists
    ? prev.filter((s) => s.url !== station.url && s.id !== station.id)
    : [station, ...prev];
  saveFavoriteStreams(next);
  return next;
}

export function moveFavoriteStream(
  prev: RadioStationItem[],
  station: RadioStationItem,
  delta: -1 | 1
): RadioStationItem[] {
  const idx = prev.findIndex((s) => s.url === station.url || (s.id && s.id === station.id));
  if (idx < 0) return prev;
  const target = idx + delta;
  if (target < 0 || target >= prev.length) return prev;
  const next = [...prev];
  const [item] = next.splice(idx, 1);
  next.splice(target, 0, item);
  saveFavoriteStreams(next);
  return next;
}

const RECENT_RADIOS_KEY = 'sapira.radio.recent.v1';
const RADIO_COLLECTIONS_KEY = 'sapira.radio.collections.v1';
const RADIO_FILTER_PREFS_KEY = 'sapira.radio.filters.v1';

export function loadRecentRadios(): RadioStationItem[] {
  try {
    const raw = localStorage.getItem(RECENT_RADIOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RadioStationItem[]) : [];
  } catch {
    return [];
  }
}

export function saveRecentRadios(items: RadioStationItem[]): void {
  try {
    localStorage.setItem(RECENT_RADIOS_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // Ignore
  }
}

export function recordRecentRadio(prev: RadioStationItem[], station: RadioStationItem): RadioStationItem[] {
  const next = [station, ...prev.filter((s) => s.url !== station.url && s.id !== station.id)].slice(0, 30);
  saveRecentRadios(next);
  return next;
}

export function removeRecentRadio(prev: RadioStationItem[], station: RadioStationItem): RadioStationItem[] {
  const next = prev.filter((s) => s.url !== station.url && s.id !== station.id);
  saveRecentRadios(next);
  return next;
}

export function clearRecentRadios(): RadioStationItem[] {
  saveRecentRadios([]);
  return [];
}

export function loadRadioCollections(): RadioCollection[] {
  try {
    const raw = localStorage.getItem(RADIO_COLLECTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RadioCollection[]) : [];
  } catch {
    return [];
  }
}

export function saveRadioCollections(items: RadioCollection[]): void {
  try {
    localStorage.setItem(RADIO_COLLECTIONS_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

export function loadRadioFilterPrefs(defaultCountry: string): RadioFilterPrefs {
  try {
    const raw = localStorage.getItem(RADIO_FILTER_PREFS_KEY);
    if (!raw) {
      return { country: defaultCountry, genre: 'top', languageFilter: '', alphabetical: true, favoritesOnly: false };
    }
    const p = JSON.parse(raw) as Partial<RadioFilterPrefs>;
    return {
      country: typeof p.country === 'string' ? p.country : defaultCountry,
      genre: (p.genre as RadioGenreFilter) || 'top',
      languageFilter: typeof p.languageFilter === 'string' ? p.languageFilter : '',
      alphabetical: typeof p.alphabetical === 'boolean' ? p.alphabetical : true,
      favoritesOnly: Boolean(p.favoritesOnly),
    };
  } catch {
    return { country: defaultCountry, genre: 'top', languageFilter: '', alphabetical: true, favoritesOnly: false };
  }
}

export function saveRadioFilterPrefs(prefs: RadioFilterPrefs): void {
  try {
    localStorage.setItem(RADIO_FILTER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}
