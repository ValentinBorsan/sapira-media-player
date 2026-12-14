/**
 * Sapira Web — Legal Public Radio Hub (România 🇷🇴 & Italia 🇮🇹)
 *
 * - Direct client-side reception of official unencrypted public broadcasts:
 *   • România: SRR (Societatea Română de Radiodifuziune) & licensed national free-to-air stations
 *   • Italia: RAI Radio (Servizio Pubblico) & licensed national free-to-air networks
 * - Official broadcaster website attribution links (↗) & legal notice (zero re-streaming or ripping)
 * - Hybrid instant playback + automatic Radio Browser HTTPS failover on CDN/port changes
 * - Favorites (★) persisted locally, genre chips, quick sidebar tuner & live "● LIVE" transport badge
 */
(function initSapiraRadioHub() {
  "use strict";

  const core = window.__sapiraCore;
  if (!core) return;

  window.__sapiraRadioHubActive = true;

  const { byId, media, labels, showToast } = core;

  const stationActionLabels={en:{play:"Play",save:"Save",remove:"Remove from favorites"},ro:{play:"Redă",save:"Salvează",remove:"Elimină din favorite"},it:{play:"Riproduci",save:"Salva",remove:"Rimuovi dai preferiti"}};
  const actionText=(key)=>stationActionLabels[core.getLanguage()]?.[key]||stationActionLabels.en[key];
  function syncStar(btn,on,name){btn.classList.toggle("is-starred",on);btn.textContent=on?"★":"☆";btn.setAttribute("aria-pressed",String(on));btn.setAttribute("aria-label",`${actionText(on?"remove":"save")} ${name||btn.dataset.stationName||""}`);}
  // ─── Bilingual Labels (EN & RO) ─────────────────────────────────────────────
  Object.assign(labels.en, {
    browseRadio: "Radio RO · IT & World",
    radioTitle: "Public & Free-to-Air Radio",
    radioSubRoIt: "Official public & licensed free-to-air broadcasts",
    radioTabRo: "România",
    radioTabIt: "Italia",
    radioTabFav: "Saved",
    radioTabGlobal: "Global",
    radioGenreAll: "All",
    radioGenrePublic: "Public & News",
    radioGenrePop: "Pop & Hits",
    radioGenreRock: "Rock & Indie",
    radioGenreClassical: "Classical & Jazz",
    radioGenreDance: "Dance & Lounge",
    radioCuratedHeading: "Official public & national broadcasters",
    radioDirectoryHeading: "Verified public directory (HTTPS)",
    radioOfficialSite: "Official site",
    radioFavEmpty: "Star any Romanian or Italian station (★) to pin it here.",
    radioResolving: "Connecting to official broadcast…",
    radioSwitchedMirror: "Switched to backup official stream",
    radioStreamUnavailable: "This broadcast is temporarily unreachable. Try another station or open its official site.",
    radioLegalNote:
      "Direct listener connection to official public free-to-air streams (SRR, RAI & licensed broadcasters). No re-broadcasting or recording; trademarks and broadcasts belong to their respective owners.",
  });

  Object.assign(labels.ro, {
    browseRadio: "Radio RO · IT & Global",
    radioTitle: "Radio Public & Licențiat",
    radioSubRoIt: "Fluxuri oficiale publice și posturi libere la recepție",
    radioTabRo: "România",
    radioTabIt: "Italia",
    radioTabFav: "Salvate",
    radioTabGlobal: "Global",
    radioGenreAll: "Toate",
    radioGenrePublic: "Public & Știri",
    radioGenrePop: "Pop & Hituri",
    radioGenreRock: "Rock & Indie",
    radioGenreClassical: "Clasică & Jazz",
    radioGenreDance: "Dance & Lounge",
    radioCuratedHeading: "Posturi publice oficiale și rețele naționale",
    radioDirectoryHeading: "Director public verificat (HTTPS)",
    radioOfficialSite: "Site oficial",
    radioFavEmpty: "Apasă pe stea (★) la orice post din România sau Italia pentru a-l salva aici.",
    radioResolving: "Conectare la fluxul oficial…",
    radioSwitchedMirror: "Comutat automat pe fluxul oficial secundar",
    radioStreamUnavailable: "Fluxul nu răspunde momentan. Încearcă alt post sau deschide site-ul oficial.",
    radioLegalNote:
      "Conexiune directă la fluxurile publice oficiale (SRR, RAI și radiodifuzori licențiați). Fără retransmisie sau înregistrare; mărcile și emisiunile aparțin radiodifuzorilor.",
  });

  Object.assign(labels.it, {
    browseRadio: "Radio RO · IT & Mondo",
    radioTitle: "Radio Pubbliche & Licenziate",
    radioSubRoIt: "Flussi ufficiali pubblici ed emittenti libere in chiaro",
    radioTabRo: "Romania",
    radioTabIt: "Italia",
    radioTabFav: "Preferite",
    radioTabGlobal: "Mondo",
    radioGenreAll: "Tutte",
    radioGenrePublic: "Pubbliche & News",
    radioGenrePop: "Pop & Hit",
    radioGenreRock: "Rock & Indie",
    radioGenreClassical: "Classica & Jazz",
    radioGenreDance: "Dance & Lounge",
    radioCuratedHeading: "Emittenti pubbliche ufficiali e reti nazionali",
    radioDirectoryHeading: "Directory pubblica verificata (HTTPS)",
    radioOfficialSite: "Sito ufficiale",
    radioFavEmpty:
      "Tocca la stella (★) su qualsiasi stazione italiana o romena per salvarla qui.",
    radioResolving: "Connessione al flusso ufficiale…",
    radioSwitchedMirror: "Passato automaticamente al flusso ufficiale di riserva",
    radioStreamUnavailable:
      "Flusso temporaneamente non raggiungibile. Prova un'altra stazione o apri il sito ufficiale.",
    radioLegalNote:
      "Connessione diretta dell'ascoltatore ai flussi pubblici ufficiali in chiaro (RAI, SRR ed emittenti licenziate). Nessuna ritrasmissione o registrazione; marchi e trasmissioni appartengono ai rispettivi editori.",
  });

  Object.assign(labels.en,{radioSourceAll:"All stations",radioSourceOfficial:"Featured",radioSourceDirectory:"Directory"});
  Object.assign(labels.ro,{radioSourceAll:"Toate posturile",radioSourceOfficial:"Selectate",radioSourceDirectory:"Director"});
  Object.assign(labels.it,{radioSourceAll:"Tutte le radio",radioSourceOfficial:"Selezionate",radioSourceDirectory:"Directory"});
  const t = (key) => labels[core.getLanguage()]?.[key] || labels.en[key] || key;

  function applyStaticRadioTexts() {
    document
      .querySelectorAll(
        "#radio-modal [data-text], #radio-quick-strip [data-text], #btn-radio [data-text], #live-station-site [data-text]",
      )
      .forEach((node) => {
        const val = labels[core.getLanguage()]?.[node.dataset.text];
        if (val) node.textContent = val;
      });
    const searchEl = byId("radio-search");
    if (searchEl) {
      const lang = core.getLanguage();
      searchEl.placeholder =
        lang === "ro"
          ? "Caută posturi, orașe sau genuri…"
          : lang === "it"
            ? "Cerca stazioni, città o generi…"
            : "Search stations, cities, or genres…";
    }
  }

  // Check native HLS support (Safari / iOS)
  const canPlayNativeHls = Boolean(
    media.canPlayType("application/vnd.apple.mpegurl") ||
      media.canPlayType("audio/mpegurl"),
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. CURATED OFFICIAL BROADCASTERS — ROMÂNIA 🇷🇴 & ITALIA 🇮🇹
  // ═══════════════════════════════════════════════════════════════════════════
  const CURATED_STATIONS = [
    // ─── ROMÂNIA (SRR Public Service & Licensed National Broadcasters) ───
    {
      id: "ro-rra",
      country: "RO",
      name: "Radio România Actualități",
      network: {
        en: "SRR · National Public Radio",
        ro: "SRR · Post Public Național",
        it: "SRR · Radio Pubblica Nazionale",
      },
      genre: "public",
      badge: "SRR",
      color: "#60a5fa",
      homepage: "https://www.romania-actualitati.ro/",
      streams: ["https://stream4.srr.ro:8443/romania-actualitati"],
      rbSearch: "Radio Romania Actualitati",
    },
    {
      id: "ro-cultural",
      country: "RO",
      name: "Radio România Cultural",
      network: {
        en: "SRR · Culture, Theatre & Ideas",
        ro: "SRR · Cultură, Teatru & Idei",
        it: "SRR · Cultura, Teatro & Idee",
      },
      genre: "public",
      badge: "SRR",
      color: "#c084fc",
      homepage: "https://www.radioromaniacultural.ro/",
      streams: ["https://stream4.srr.ro:8443/romania-cultural"],
      rbSearch: "Radio Romania Cultural",
    },
    {
      id: "ro-muzical",
      country: "RO",
      name: "Radio România Muzical",
      network: {
        en: "SRR · Symphonic, Opera & Jazz",
        ro: "SRR · Simfonic, Operă & Jazz",
        it: "SRR · Sinfonica, Opera & Jazz",
      },
      genre: "classical",
      badge: "SRR",
      color: "#fbbf24",
      homepage: "https://www.romania-muzical.ro/",
      streams: ["https://stream4.srr.ro:8443/romania-muzical"],
      rbSearch: "Radio Romania Muzical",
    },
    {
      id: "ro-bucuresti",
      country: "RO",
      name: "București FM 98.3",
      network: {
        en: "SRR · Urban Public Radio",
        ro: "SRR · Public Regional Urban",
        it: "SRR · Radio Pubblica Urbana",
      },
      genre: "public",
      badge: "SRR",
      color: "#38bdf8",
      homepage: "https://www.bucurestifm.ro/",
      streams: ["https://stream4.srr.ro:8443/bucuresti-fm"],
      rbSearch: "Bucuresti FM",
    },
    {
      id: "ro-europafm",
      country: "RO",
      name: "Europa FM",
      network: {
        en: "News & Pop-Rock · National",
        ro: "Știri & Pop-Rock · Național",
        it: "Notizie & Pop-Rock · Nazionale",
      },
      genre: "pop",
      badge: "RO",
      color: "#3b82f6",
      homepage: "https://www.europafm.ro/",
      streams: ["https://astreaming.edi.ro:8443/EuropaFM_aac"],
      rbSearch: "Europa FM",
    },
    {
      id: "ro-digifm",
      country: "RO",
      name: "Digi FM",
      network: {
        en: "News & Music · National",
        ro: "Știri & Muzică · Național",
        it: "Notizie & Musica · Nazionale",
      },
      genre: "public",
      badge: "RO",
      color: "#22d3ee",
      homepage: "https://www.digifm.ro/",
      streams: ["https://edge76.rcs-rds.ro/digifm/digifm.mp3"],
      rbSearch: "Digi FM",
    },
    {
      id: "ro-rockfm",
      country: "RO",
      name: "Rock FM",
      network: {
        en: "Classic & Alternative Rock",
        ro: "Rock Clasic & Alternativ",
        it: "Rock Classico & Alternativo",
      },
      genre: "rock",
      badge: "ROCK",
      color: "#f87171",
      homepage: "https://www.rockfm.ro/",
      streams: ["https://live.rockfm.ro/rockfm.aacp"],
      rbSearch: "Rock FM",
    },
    {
      id: "ro-guerrilla",
      country: "RO",
      name: "Radio Guerrilla",
      network: {
        en: "Alternative, Indie & Culture",
        ro: "Alternativ, Indie & Cultură",
        it: "Alternativa, Indie & Cultura",
      },
      genre: "rock",
      badge: "ALT",
      color: "#4ade80",
      homepage: "https://www.guerrillaradio.ro/",
      streams: ["https://live.guerrillaradio.ro:8443/guerrilla.aac"],
      rbSearch: "Guerrilla",
    },
    {
      id: "ro-kissfm",
      country: "RO",
      name: "Kiss FM România",
      network: {
        en: "Top 40 · Hit Radio",
        ro: "Top 40 · Hit Radio",
        it: "Top 40 · Grandi Hit",
      },
      genre: "pop",
      badge: "HITS",
      color: "#fb7185",
      homepage: "https://www.kissfm.ro/",
      streams: ["https://live.kissfm.ro/kissfm.aacp"],
      rbSearch: "Kiss FM",
    },
    {
      id: "ro-magicfm",
      country: "RO",
      name: "Magic FM",
      network: {
        en: "Soft Pop, 80s & 90s",
        ro: "Soft Pop, Anii '80 & '90",
        it: "Soft Pop, Anni '80 & '90",
      },
      genre: "pop",
      badge: "SOFT",
      color: "#a78bfa",
      homepage: "https://www.magicfm.ro/",
      streams: ["https://live.magicfm.ro/magicfm.aacp"],
      rbSearch: "Magic FM",
    },
    {
      id: "ro-virgin",
      country: "RO",
      name: "Virgin Radio România",
      network: {
        en: "Pop, Urban & New Music",
        ro: "Pop, Urban & Muzică Nouă",
        it: "Pop, Urban & Nuove Uscite",
      },
      genre: "pop",
      badge: "CHR",
      color: "#ef4444",
      homepage: "https://virginradio.ro/",
      streams: ["https://astreaming.edi.ro:8443/VirginRadio_aac"],
      rbSearch: "Virgin Radio",
    },
    {
      id: "ro-dancefm",
      country: "RO",
      name: "Dance FM 89.5",
      network: {
        en: "House, Club & Electronic",
        ro: "House, Club & Electronic",
        it: "House, Club & Elettronica",
      },
      genre: "dance",
      badge: "CLUB",
      color: "#2dd4bf",
      homepage: "https://www.dancefm.ro/",
      streams: ["https://edge126.rcs-rds.ro/profm/dancefm.mp3"],
      rbSearch: "Dance FM",
    },

    // ─── ITALIA (RAI Servizio Pubblico & Emittenti Nazionali Licenziate) ───
    {
      id: "it-rai1",
      country: "IT",
      name: "Rai Radio 1",
      network: {
        en: "RAI · Public Service · News & Sport",
        ro: "RAI · Post Public · Știri & Sport",
        it: "RAI · Servizio Pubblico · Notizie & Sport",
      },
      genre: "public",
      badge: "RAI",
      color: "#60a5fa",
      homepage: "https://www.raiplaysound.it/radio1",
      streams: ["https://icestreaming.rai.it/1.mp3"],
      rbSearch: "Rai Radio 1",
    },
    {
      id: "it-rai2",
      country: "IT",
      name: "Rai Radio 2",
      network: {
        en: "RAI · Public Service · Pop & Shows",
        ro: "RAI · Post Public · Pop & Emisiuni",
        it: "RAI · Servizio Pubblico · Pop & Intrattenimento",
      },
      genre: "pop",
      badge: "RAI",
      color: "#f472b6",
      homepage: "https://www.raiplaysound.it/radio2",
      streams: ["https://icestreaming.rai.it/2.mp3"],
      rbSearch: "Rai Radio 2",
    },
    {
      id: "it-rai3",
      country: "IT",
      name: "Rai Radio 3",
      network: {
        en: "RAI · Culture, Theatre & Concerts",
        ro: "RAI · Cultură, Teatru & Concerte",
        it: "RAI · Cultura, Teatro & Concerti",
      },
      genre: "public",
      badge: "RAI",
      color: "#34d399",
      homepage: "https://www.raiplaysound.it/radio3",
      streams: ["https://icestreaming.rai.it/3.mp3"],
      rbSearch: "Rai Radio 3",
    },
    {
      id: "it-raiclassica",
      country: "IT",
      name: "Rai Radio Classica",
      network: {
        en: "RAI · Symphonic, Opera & Chamber",
        ro: "RAI · Simfonic, Operă & Cameră",
        it: "RAI · Sinfonica, Opera & Camera",
      },
      genre: "classical",
      badge: "RAI",
      color: "#fbbf24",
      homepage: "https://www.raiplaysound.it/radioclassica",
      streams: ["https://icestreaming.rai.it/5.mp3"],
      rbSearch: "Rai Radio Classica",
    },
    {
      id: "it-raitutta",
      country: "IT",
      name: "Rai Tutta Italiana",
      network: {
        en: "RAI · Italian Songwriters & Classics",
        ro: "RAI · Muzică Italiană & Cantautori",
        it: "RAI · Canzone d'Autore & Italiana",
      },
      genre: "pop",
      badge: "RAI",
      color: "#38bdf8",
      homepage: "https://www.raiplaysound.it/radiotuttaitaliana",
      streams: ["https://icestreaming.rai.it/4.mp3"],
      rbSearch: "Rai Radio Tutta Italiana",
    },
    {
      id: "it-rtl1025",
      country: "IT",
      name: "RTL 102.5",
      network: {
        en: "National Hit Radio · Pop & Live",
        ro: "Hit Radio Național · Pop & Live",
        it: "Radiovisione Nazionale · Grandi Hit",
      },
      genre: "pop",
      badge: "IT",
      color: "#ef4444",
      homepage: "https://www.rtl.it/",
      streams: ["https://streamingv2.shoutcast.com/rtl-1025"],
      rbSearch: "RTL 102.5",
    },
    {
      id: "it-rds",
      country: "IT",
      name: "RDS 100% Grandi Successi",
      network: {
        en: "Pop & Greatest Hits",
        ro: "Pop & Mari Succese",
        it: "Pop & 100% Grandi Successi",
      },
      genre: "pop",
      badge: "RDS",
      color: "#fb923c",
      homepage: "https://www.rds.it/",
      streams: ["https://icstream.rds.radio/rds"],
      rbSearch: "RDS",
    },
    {
      id: "it-virgin",
      country: "IT",
      name: "Virgin Radio Italia",
      network: {
        en: "Style Rock · Milan",
        ro: "Style Rock · Milano",
        it: "Style Rock · Milano",
      },
      genre: "rock",
      badge: "ROCK",
      color: "#f87171",
      homepage: "https://www.virginradio.it/",
      streams: ["https://icecast.unitedradio.it/Virgin.mp3"],
      rbSearch: "Virgin Radio",
    },
    {
      id: "it-rmc",
      country: "IT",
      name: "Radio Monte Carlo (RMC)",
      network: {
        en: "Jazz, Soul & Refined Lounge",
        ro: "Jazz, Soul & Lounge Rafinat",
        it: "Jazz, Soul, Lounge & Gran Classe",
      },
      genre: "classical",
      badge: "RMC",
      color: "#eab308",
      homepage: "https://www.radiomontecarlo.net/",
      streams: ["https://icecast.unitedradio.it/RMC.mp3"],
      rbSearch: "Radio Monte Carlo",
    },
    {
      id: "it-radio105",
      country: "IT",
      name: "Radio 105",
      network: {
        en: "Pop, Urban & Entertainment",
        ro: "Pop, Urban & Divertisment",
        it: "Pop, Urban & Intrattenimento",
      },
      genre: "pop",
      badge: "105",
      color: "#fde047",
      homepage: "https://www.105.net/",
      streams: ["https://icecast.unitedradio.it/Radio105.mp3"],
      rbSearch: "Radio 105",
    },
    {
      id: "it-radiofreccia",
      country: "IT",
      name: "Radiofreccia",
      network: {
        en: "Classic & Indie Rock",
        ro: "Rock Clasic & Indie",
        it: "Libera Come Noi · Rock Classico & Indie",
      },
      genre: "rock",
      badge: "ROCK",
      color: "#c084fc",
      homepage: "https://www.rtl.it/radiofreccia/",
      streams: ["https://streamingv2.shoutcast.com/radiofreccia"],
      rbSearch: "Radiofreccia",
    },
    {
      id: "it-kisskiss",
      country: "IT",
      name: "Radio Kiss Kiss",
      network: {
        en: "Pop, Soul & Feel-Good",
        ro: "Pop, Soul & Bună Dispoziție",
        it: "Pop, Soul & Energia Positiva",
      },
      genre: "dance",
      badge: "IT",
      color: "#f43f5e",
      homepage: "https://kisskiss.it/",
      streams: ["https://ice07.fluidstream.net/KissKiss.mp3"],
      rbSearch: "Radio Kiss Kiss",
    },
    {
      id: "ro-cluj",
      country: "RO",
      name: "Radio Cluj",
      network: {
        en: "SRR · Transylvania Regional Public",
        ro: "SRR · Post Public Regional Transilvania",
        it: "SRR · Radio Pubblica Transilvania",
      },
      genre: "public",
      badge: "SRR",
      color: "#93c5fd",
      homepage: "https://www.radiocluj.ro/",
      streams: [],
      rbSearch: "Radio Cluj",
    },
    {
      id: "ro-profm",
      country: "RO",
      name: "ProFM România",
      network: {
        en: "Hit Radio & Morning Show",
        ro: "Hit Radio & Matinal Național",
        it: "Hit Radio & Intrattenimento",
      },
      genre: "pop",
      badge: "HITS",
      color: "#f43f5e",
      homepage: "https://www.profm.ro/",
      streams: [],
      rbSearch: "ProFM",
    },
    {
      id: "ro-vibefm",
      country: "RO",
      name: "Vibe FM",
      network: {
        en: "Retro Dance & 90s–00s Grooves",
        ro: "Dance Retro & Groove 90s–00s",
        it: "Dance Retro & Groove 90s–00s",
      },
      genre: "dance",
      badge: "VIBE",
      color: "#fb923c",
      homepage: "https://www.vibefm.ro/",
      streams: ["https://astreaming.edi.ro:8443/VibeFM_aac"],
      rbSearch: "Vibe FM",
    },
    {
      id: "ro-rfi",
      country: "RO",
      name: "RFI România",
      network: {
        en: "International News, Europe & Culture",
        ro: "Actualitate Internațională & Cultură",
        it: "Attualità Internazionale & Cultura",
      },
      genre: "public",
      badge: "RFI",
      color: "#f87171",
      homepage: "https://www.rfi.ro/",
      streams: [],
      rbSearch: "RFI Romania",
    },
    {
      id: "md-radiomoldova",
      country: "MD",
      name: "Radio Moldova Actualități",
      network: {
        en: "TRM · National Public Broadcaster",
        ro: "TRM · Postul Public Național Chișinău",
        it: "TRM · Emittente Pubblica Nazionale",
      },
      genre: "public",
      badge: "TRM",
      color: "#60a5fa",
      homepage: "https://radiomoldova.md/",
      streams: [],
      rbSearch: "Radio Moldova",
    },
    {
      id: "md-muzical",
      country: "MD",
      name: "Radio Moldova Muzical",
      network: {
        en: "TRM · Classical, Jazz & Heritage",
        ro: "TRM · Muzică Clasică, Jazz & Patrimoniu",
        it: "TRM · Classica, Jazz & Patrimonio",
      },
      genre: "classical",
      badge: "TRM",
      color: "#fbbf24",
      homepage: "https://radiomoldova.md/",
      streams: [],
      rbSearch: "Radio Moldova Muzical",
    },
    {
      id: "md-jurnalfm",
      country: "MD",
      name: "Jurnal FM",
      network: {
        en: "News & Music · Chișinău",
        ro: "Știri & Muzică · Chișinău",
        it: "Notizie & Musica · Chișinău",
      },
      genre: "pop",
      badge: "MD",
      color: "#38bdf8",
      homepage: "https://www.jurnalfm.md/",
      streams: [],
      rbSearch: "Jurnal FM",
    },
    {
      id: "md-chisinau",
      country: "MD",
      name: "Radio Chișinău",
      network: {
        en: "SRR · News, Culture & Music",
        ro: "SRR · Informație, Cultură & Muzică",
        it: "SRR · Informazione, Cultura & Musica",
      },
      genre: "public",
      badge: "SRR",
      color: "#a78bfa",
      homepage: "https://radiochisinau.md/",
      streams: [],
      rbSearch: "Radio Chisinau",
    },
    {
      id: "it-deejay",
      country: "IT",
      name: "Radio Deejay",
      network: {
        en: "One Nation One Station · Milan",
        ro: "Pop, Show-uri & Cultură Urbană · Milano",
        it: "One Nation One Station · Milano",
      },
      genre: "pop",
      badge: "DJ",
      color: "#fb7185",
      homepage: "https://www.deejay.it/",
      streams: ["https://4c4b867c89244861ac216426883d1ad0.msvdn.net/radiodeejay/radiodeejay/master_ma.m3u8"],
      rbSearch: "Radio Deejay",
    },
    {
      id: "it-radio24",
      country: "IT",
      name: "Radio 24 · Il Sole 24 Ore",
      network: {
        en: "News, Economics & Talk · Milan",
        ro: "Știri, Economie & Dezbateri · Milano",
        it: "Notizie, Economia & Attualità · Il Sole 24 Ore",
      },
      genre: "public",
      badge: "24",
      color: "#fb923c",
      homepage: "https://www.radio24.ilsole24ore.com/",
      streams: [],
      rbSearch: "Radio 24",
    },
    {
      id: "it-capital",
      country: "IT",
      name: "Radio Capital",
      network: {
        en: "Classic Soul, Rock & Quality Pop",
        ro: "Soul Clasic, Rock & Muzică de Colecție",
        it: "Classici, Soul, Rock & Musica di Qualità",
      },
      genre: "rock",
      badge: "CAP",
      color: "#a78bfa",
      homepage: "https://www.capital.it/",
      streams: [],
      rbSearch: "Radio Capital",
    },
    {
      id: "it-m2o",
      country: "IT",
      name: "Radio m2o",
      network: {
        en: "Dance, Club & Electronic · Italy",
        ro: "Dance, Electronic & Club · Italia",
        it: "Deejay Station · Dance & Elettronica",
      },
      genre: "dance",
      badge: "M2O",
      color: "#2dd4bf",
      homepage: "https://www.m2o.it/",
      streams: [],
      rbSearch: "m2o",
    },
    {
      id: "gb-bbc-world",
      country: "GB",
      name: "BBC World Service",
      network: {
        en: "BBC · Global News & Documentaries",
        ro: "BBC · Știri Globale & Documentare",
        it: "BBC · Notizie Globali & Documentari",
      },
      genre: "public",
      badge: "BBC",
      color: "#f87171",
      homepage: "https://www.bbc.co.uk/sounds/play/live:bbc_world_service",
      streams: ["https://stream.live.vc.bbcmedia.co.uk/bbc_world_service"],
      rbSearch: "BBC World Service",
    },
    {
      id: "gb-bbc-6music",
      country: "GB",
      name: "BBC Radio 6 Music",
      network: {
        en: "BBC · Alternative, Indie & Electronic",
        ro: "BBC · Alternativ, Indie & Electronic",
        it: "BBC · Alternativa, Indie & Elettronica",
      },
      genre: "rock",
      badge: "BBC",
      color: "#34d399",
      homepage: "https://www.bbc.co.uk/6music",
      streams: [],
      rbSearch: "BBC Radio 6 Music",
    },
    {
      id: "fr-fip",
      country: "FR",
      name: "FIP · Radio France",
      network: {
        en: "Radio France · Eclectic Jazz, Groove & World",
        ro: "Radio France · Jazz Eclectic, Groove & World",
        it: "Radio France · Jazz Eclettico, Groove & World",
      },
      genre: "classical",
      badge: "FIP",
      color: "#f472b6",
      homepage: "https://www.radiofrance.fr/fip",
      streams: ["https://icecast.radiofrance.fr/fip-hifi.aac"],
      rbSearch: "FIP",
    },
    {
      id: "fr-franceinter",
      country: "FR",
      name: "France Inter",
      network: {
        en: "Radio France · News, Talk & Culture",
        ro: "Radio France · Actualitate, Idei & Cultură",
        it: "Radio France · Attualità, Idee & Cultura",
      },
      genre: "public",
      badge: "RF",
      color: "#fb7185",
      homepage: "https://www.radiofrance.fr/franceinter",
      streams: ["https://icecast.radiofrance.fr/franceinter-hifi.aac"],
      rbSearch: "France Inter",
    },
    {
      id: "de-dlf",
      country: "DE",
      name: "Deutschlandfunk",
      network: {
        en: "German National Public News & Culture",
        ro: "Postul Public German de Știri & Cultură",
        it: "Radio Pubblica Tedesca · Notizie & Cultura",
      },
      genre: "public",
      badge: "DLF",
      color: "#60a5fa",
      homepage: "https://www.deutschlandfunk.de/",
      streams: ["https://st01.sslstream.dlf.de/dlf/01/high/aac/stream.aac"],
      rbSearch: "Deutschlandfunk",
    },
    {
      id: "es-rne3",
      country: "ES",
      name: "Radio 3 · RNE España",
      network: {
        en: "RTVE · Indie, Alternative & Culture",
        ro: "RTVE · Indie, Alternativ & Cultură",
        it: "RTVE · Indie, Alternativa & Cultura",
      },
      genre: "rock",
      badge: "RNE",
      color: "#fb7185",
      homepage: "https://www.rtve.es/play/radio/radio-3/",
      streams: [],
      rbSearch: "Radio 3 RNE",
    },
    {
      id: "ch-swissjazz",
      country: "CH",
      name: "Radio Swiss Jazz",
      network: {
        en: "SRG SSR · Pure Jazz, Soul & Blues (Ad-Free)",
        ro: "SRG SSR · Jazz Pur, Soul & Blues (Fără reclame)",
        it: "SRG SSR · Jazz, Soul & Blues (Senza pubblicità)",
      },
      genre: "classical",
      badge: "SRG",
      color: "#fbbf24",
      homepage: "https://www.radioswissjazz.ch/",
      streams: ["https://stream.srg-ssr.ch/m/rsj/mp3_128"],
      rbSearch: "Radio Swiss Jazz",
    },
    {
      id: "ch-swissclassic",
      country: "CH",
      name: "Radio Swiss Classic",
      network: {
        en: "SRG SSR · 24/7 Classical Music (Ad-Free)",
        ro: "SRG SSR · Muzică Clasică 24/7 (Fără reclame)",
        it: "SRG SSR · Musica Classica 24/7 (Senza pubblicità)",
      },
      genre: "classical",
      badge: "SRG",
      color: "#93c5fd",
      homepage: "https://www.radioswissclassic.ch/",
      streams: ["https://stream.srg-ssr.ch/m/rsc_de/mp3_128"],
      rbSearch: "Radio Swiss Classic",
    },
    {
      id: "us-kexp",
      country: "US",
      name: "KEXP 90.3 FM Seattle",
      network: {
        en: "Listener-Powered Indie, Rock & Global Music",
        ro: "Indie, Rock & Muzică Curată de DJ · Seattle",
        it: "Indie, Rock & Musica Selezionata · Seattle",
      },
      genre: "rock",
      badge: "KEXP",
      color: "#fb923c",
      homepage: "https://www.kexp.org/",
      streams: ["https://kexp-mp3-128.streamguys1.com/kexp128.mp3"],
      rbSearch: "KEXP",
    },
    {
      id: "us-somafm-groove",
      country: "US",
      name: "SomaFM · Groove Salad",
      network: {
        en: "Ambient, Downtempo & Chill · San Francisco",
        ro: "Ambient, Downtempo & Chill · San Francisco",
        it: "Ambient, Downtempo & Chill · San Francisco",
      },
      genre: "dance",
      badge: "SOMA",
      color: "#4ade80",
      homepage: "https://somafm.com/groovesalad/",
      streams: ["https://ice2.somafm.com/groovesalad-128-mp3"],
      rbSearch: "SomaFM Groove Salad",
    },
  ];

  function getStationSub(st) {
    if (!st || !st.network) return "";
    if (typeof st.network === "string") return st.network;
    const lang = core.getLanguage();
    return st.network[lang] || st.network.en || "";
  }

  // ─── State & Persistence ────────────────────────────────────────────────────
  const FAV_KEY = "sapira.web.radioFavs";
  const TAB_KEY = "sapira.web.radioCountry";

  const defaultCountry = core.getLanguage() === "it" ? "IT" : "RO";
  const countries = [
    "RO", "MD", "IT", "GB", "FR", "DE", "ES", "PT", "NL", "BE", "CH", "AT", "IE",
    "PL", "CZ", "SK", "HU", "BG", "GR", "HR", "SI", "RS", "BA", "ME", "AL", "MK",
    "UA", "TR", "CY", "SE", "NO", "DK", "FI", "IS", "EE", "LV", "LT", "LU", "MT",
    "US", "CA", "MX", "BR", "AR", "CL", "CO", "PE", "UY",
    "AU", "NZ", "JP", "KR", "SG", "TW", "HK", "IN", "ID", "PH", "TH", "VN", "AE", "IL",
    "ZA", "EG", "MA", "TN", "KE", "NG",
  ];
  const scopes = [...countries, "FAV", "ALL"];
  let countriesExpanded = false;
  let activeCountry = sapiraStorage.getItem(TAB_KEY) || defaultCountry;
  if (!scopes.includes(activeCountry) && !/^[A-Z]{2}$/.test(activeCountry)) activeCountry = defaultCountry;
  let activeGenre = "";
  let searchDebounce = null;
  let directoryToken = 0;

  // Cache dynamically resolved URLs per station id
  const resolvedCache = new Map();
  let favorites = [];
  try {
    const raw = JSON.parse(sapiraStorage.getItem(FAV_KEY) || "[]");
    if (Array.isArray(raw)) favorites = raw.slice(0, 80);
  } catch {}

  function saveFavorites() {
    try {
      sapiraStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch {}
    syncFavCounts();
  }

  function isFav(stationKey) {
    return favorites.some((f) => f.key === stationKey);
  }

  function toggleFav(entry) {
    const idx = favorites.findIndex((f) => f.key === entry.key);
    if (idx >= 0) {
      favorites.splice(idx, 1);
    } else {
      favorites.unshift(entry);
    }
    saveFavorites();
    renderCuratedGrid();
    if (activeCountry === "FAV") {
      ++directoryToken; // invalidate requests from the previous country
      renderFavoritesDirectory();
    } else {
      updateStarButtonsInList();
    }
  }

  // DOM References
  const radioModal = byId("radio-modal");
  const radioSearch = byId("radio-search");
  const radioList = byId("radio-list");
  const curatedWrap = byId("radio-curated-wrap");
  const curatedGrid = byId("radio-curated-grid");
  const directoryWrap = byId("radio-directory-wrap");
  const favCountTab = byId("radio-fav-count");
  const favQuickCount = byId("radio-fav-quick-count");
  const liveRadioBadge = byId("live-radio-badge");
  const liveStationSite = byId("live-station-site");

  const countryTabs = [...document.querySelectorAll("#radio-country-tabs .radio-country-tab")];
  const genreChips = [...document.querySelectorAll("#radio-genre-chips .radio-genre-chip")];
  const quickCountryBtns = [...document.querySelectorAll("[data-open-radio]")];

  const local=(ro,en,it)=>({ro,en,it}[core.getLanguage()]||en);
  const scopePicker=document.createElement('select');
  scopePicker.id='station-country';
  const scopeBar=document.createElement('div');
  scopeBar.className='station-scope';
  const scopeLabel=document.createElement('label');
  scopeLabel.htmlFor=scopePicker.id;
  scopeBar.append(scopeLabel,scopePicker);
  byId('radio-country-tabs').before(scopeBar);
  const presets=document.createElement('section');
  presets.className='station-memories';
  const head=document.createElement('div'),caption=document.createElement('strong'),save=document.createElement('button');
  save.type='button';head.append(caption,save);
  const slots=document.createElement('div');slots.className='station-slots';
  presets.append(head,slots);scopeBar.after(presets);
  const slotKey='sapira.web.stationSlots.v1';
  function loadSlots(){
    try{const data=JSON.parse(sapiraStorage.getItem(slotKey));return Array.from({length:6},(_,i)=>data?.[i]?.url?.startsWith('https://')?data[i]:null)}catch{return Array(6).fill(null)}
  }
  let assigning=null;
  function selectedStation(){
    const f=core.getFiles()[core.getCurrent()];
    if(!f?._isStream||f._remoteVideo||f._remoteAudio||!f._streamUrl?.startsWith('https://'))return null;
    return {name:f._streamTitle||f.name,url:f._streamUrl,id:f._stationId,country:f._streamCountry,artist:f._streamArtist,homepage:f._streamHomepage,query:f._searchQuery,fallbacks:f._streamFallbacks};
  }
  function playMemory(entry){
          const curated=CURATED_STATIONS.find(st=>st.id===entry.id);
          if(curated)tuneCuratedStation(curated);
          else{core.addStream(entry.url,entry.name,{stationId:entry.id,title:entry.name,artist:entry.artist,countryCode:entry.country,homepage:entry.homepage,searchQuery:entry.query,fallbacks:entry.fallbacks,autoplay:true});radioModal.hidden=true}
  }
  function showSlots(){
    const current=selectedStation(),memory=loadSlots();
    caption.textContent=assigning?local('Alege poziția pentru ','Choose a slot for ','Scegli una posizione per ')+assigning.name:local('Preseturi','Presets','Preselezioni');
    save.textContent=assigning?local('Anulează','Cancel','Annulla'):local('Memorează postul','Save current station','Memorizza stazione');
    save.disabled=!current&&!assigning;
    save.title=current?current.name:local('Alege întâi un post','Choose a station first','Scegli prima una stazione');
    slots.replaceChildren();
    memory.forEach((entry,i)=>{
      const b=document.createElement('button'),num=document.createElement('b'),name=document.createElement('small');
      b.type='button';num.textContent=String(i+1);name.textContent=entry?.name||'—';
      b.append(num,name);b.disabled=!entry&&!assigning;
      const label=(i+1)+' · '+(entry?.name||local('Liber','Empty','Libero'));
      b.title=label;b.setAttribute('aria-label',(assigning?local('Salvează la','Save to','Salva in'):actionText('play'))+' '+label);
      if(entry&&current&&entry.url===current.url)b.setAttribute('aria-current','true');
      b.onclick=()=>{
        if(assigning){
          const next=loadSlots();next[i]=assigning;
          try{sapiraStorage.setItem(slotKey,JSON.stringify(next));assigning=null;showSlots()}catch{showToast(local('Salvarea a eșuat','Could not save','Salvataggio non riuscito'),'warn')}
        }else if(entry){
          playMemory(entry);
        }
      };
      slots.append(b);
    });
  }
  save.onclick=()=>{assigning=assigning?null:selectedStation();showSlots();if(assigning)slots.querySelector('button').focus()};
  function syncCountries(){
    const lang=core.getLanguage();
    const names=new Intl.DisplayNames([lang],{type:'region'});
    const priority=lang==='it'?['IT','RO','CH','FR','GB','DE','ES','US']:['RO','MD','IT','GB','FR','DE','ES','CH','US'];
    const sortedCountries=[...countries].sort((a,b)=>{
      const pa=priority.indexOf(a),pb=priority.indexOf(b);
      if(pa!==-1&&pb!==-1)return pa-pb;
      if(pa!==-1)return -1;
      if(pb!==-1)return 1;
      return (names.of(a)||a).localeCompare(names.of(b)||b,lang);
    });
    const orderedScopes=['ALL','FAV',...sortedCountries];
    scopeLabel.textContent=local('Țară sau listă','Country or list','Paese o elenco');
    scopePicker.replaceChildren(...orderedScopes.map(code=>new Option(code==='ALL'?t('radioTabGlobal'):code==='FAV'?t('radioTabFav'):`${names.of(code)||code} (${code})`,code)));
    if(!orderedScopes.includes(activeCountry))scopePicker.append(new Option(`${names.of(activeCountry)||activeCountry} (${activeCountry})`,activeCountry));
    scopePicker.value=activeCountry;
  }
  async function expandCountryDirectory(){
    if(countriesExpanded||!core.radioFetch)return;
    countriesExpanded=true;
    try{
      const rows=await core.radioFetch('/json/countrycodes?hidebroken=true');
      if(!Array.isArray(rows))return;
      let added=false;
      for(const r of rows){
        const code=String(r?.name||'').toUpperCase();
        if(/^[A-Z]{2}$/.test(code)&&Number(r?.stationcount||0)>=3&&!countries.includes(code)){
          countries.push(code);scopes.splice(scopes.length-2,0,code);added=true;
        }
      }
      if(added)syncCountries();
    }catch{countriesExpanded=false;}
  }
  scopePicker.onchange=()=>openRadioHub(scopePicker.value);
  document.addEventListener('sapira:lang',()=>{syncCountries();showSlots()});
  document.addEventListener('sapira:streamselect',()=>queueMicrotask(()=>{if(!radioModal.hidden)showSlots()}));

  function syncFavCounts() {
    const count = favorites.length;
    if (favCountTab) {
      favCountTab.textContent = String(count);
      favCountTab.hidden = count === 0;
    }
    if (favQuickCount) {
      favQuickCount.textContent = String(count);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. RADIO BROWSER OPEN API HELPERS & AUTO-HEALING STREAM RESOLVER
  // ═══════════════════════════════════════════════════════════════════════════
  const mobileRadio = core.isMobileRadio?.() === true;
  let mobileNoticeShown = false, lastMobileNotice = 0;
  function showMobileRadioNotice(onFailure = false) {
    if (!mobileRadio) return;
    const now = Date.now();
    if ((!onFailure && mobileNoticeShown) || (onFailure && now - lastMobileNotice < 9000)) return;
    mobileNoticeShown = true;
    lastMobileNotice = now;
    const message = {
      ro: "Unele posturi radio pot să nu funcționeze în browserul mobil. Pentru o experiență mai stabilă, recomandăm aplicația mobilă Sapira Media Player.",
      en: "Some radio stations may not work in your mobile browser. For a more stable experience, we recommend the Sapira Media Player mobile app.",
      it: "Alcune stazioni radio potrebbero non funzionare nel browser mobile. Per un'esperienza più stabile, consigliamo l'app mobile Sapira Media Player."
    }[core.getLanguage()] || "Some radio stations may not work in your mobile browser. We recommend the Sapira Media Player mobile app.";
    showToast(message, "warn", 8500);
  }
  const workingStreams = new Map(), directoryStreams = new Map();
  function stationNameKey(name) {
    return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/\b(hd|aacp?|mp3|live|online|stream|hq|stereo|\d{2,3}\s*k(?:bps)?)\b/g, "")
      .replace(/^\s*radio\s+(?=\S)/, "").replace(/[^a-z0-9]/g, "");
  }
  function directoryKey(country, name) { return `${country || ""}:${stationNameKey(name)}`; }
  function streamPriority(s) {
    const codec = String(s.codec || "").toUpperCase(), url = s.url_resolved || s.url || "";
    if (codec.includes("MP3") || /\.mp3(?:[?#]|$)/i.test(url)) return 0;
    if (codec.includes("AAC")) return 1;
    return 2;
  }
  function cacheDirectoryStations(stations) {
    for (const s of stations) {
      if (!isPlayableRbStation(s) || s.lastcheckok === 0) continue;
      const key = directoryKey(s.countrycode, s.name), url = s.url_resolved || s.url;
      const candidates = directoryStreams.get(key) || [];
      if (!candidates.some(x => (x.url_resolved || x.url) === url)) candidates.push(s);
      directoryStreams.set(key, candidates.sort((a,b) => streamPriority(a)-streamPriority(b)).slice(0,5));
    }
  }
  function cachedDirectoryUrls(country, name) {
    return (directoryStreams.get(directoryKey(country, name)) || []).map(s => s.url_resolved || s.url);
  }
  document.addEventListener("sapira:streamselect", e => {
    const file = e.detail?.file;
    if (file?._isStream && !file._remoteAudio && !file._remoteVideo) showMobileRadioNotice();
  });
  document.addEventListener("sapira:streamplaying", () => {
    const file = core.getFiles()[core.getCurrent()];
    if (file?._stationId && !file._remoteAudio && !file._remoteVideo) workingStreams.set(file._stationId, file._streamUrl);
  });

  function isPlayableRbStation(s) {
    const url = (s?.url_resolved || s?.url || "").trim();
    if (!url.startsWith("https://")) return false;
    const codec = String(s.codec || "").toUpperCase();
    const isHls = Boolean(s.hls) || /\.m3u8(\?|$)/i.test(url) || codec.includes("HLS");
    if (isHls && !canPlayNativeHls) return false;
    if (!codec) return true;
    if (mobileRadio && !isHls) {
      const mime = codec.includes("MP3") ? "audio/mpeg" : codec.includes("AAC") ? "audio/aac" : codec.includes("OPUS") ? 'audio/ogg; codecs="opus"' : codec.includes("OGG") ? "audio/ogg" : codec.includes("FLAC") ? "audio/flac" : "";
      // AAC has several containers; do not reject it solely on an inconclusive MIME hint.
      if (mime && !codec.includes("AAC") && !media.canPlayType(mime)) return false;
    }
    return (
      codec.includes("MP3") ||
      codec.includes("AAC") ||
      codec.includes("OGG") ||
      codec.includes("OPUS") ||
      codec.includes("FLAC") ||
      (isHls && canPlayNativeHls)
    );
  }

  function notifyRadioBrowserClick(uuid) {
    if (!uuid || !core.radioFetch) return;
    core.radioFetch(`/json/url/${encodeURIComponent(uuid)}`).catch(() => {});
  }

  async function resolveHttpsStreamsFromApi(countryCode, nameQuery) {
    if (!core.radioFetch) return [];
    const params = new URLSearchParams({
      name: nameQuery,
      is_https: "true",
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "15",
    });
    if (countryCode && countryCode !== "ALL") {
      params.set("countrycode", countryCode);
    }
    try {
      const list = await core.radioFetch(`/json/stations/search?${params}`);
      if (!Array.isArray(list)) return [];
      cacheDirectoryStations(list);
      const expected = stationNameKey(nameQuery);
      const valid = list.filter(s => isPlayableRbStation(s) && s.lastcheckok !== 0 &&
        (!countryCode || countryCode === "ALL" || s.countrycode === countryCode) &&
        stationNameKey(s.name) === expected);
      if (mobileRadio) valid.sort((a,b) => streamPriority(a)-streamPriority(b));
      if (valid[0]?.stationuuid) notifyRadioBrowserClick(valid[0].stationuuid);
      const urls = [];
      for (const s of valid) {
        const u = s.url_resolved || s.url;
        if (u && !urls.includes(u)) urls.push(u);
      }
      return urls;
    } catch {
      return [];
    }
  }

  let tuneGeneration = 0;
  document.addEventListener("sapira:source-release", () => { tuneGeneration++; });
  async function tuneCuratedStation(preset, stillWanted = () => true) {
    if (!stillWanted()) return;
    const generation = ++tuneGeneration;
    const cached = resolvedCache.get(preset.id) || [];
    const directory = cachedDirectoryUrls(preset.country, preset.rbSearch || preset.name);
    const compatUrl = window.SapiraRadioCompatibility?.candidate(preset.id);
    const candidates = [...new Set([compatUrl, workingStreams.get(preset.id), ...(mobileRadio ? directory : []), ...(preset.streams || []), ...cached, ...directory].filter(Boolean))];

    if (candidates.length > 0) {
      const [primary, ...rest] = candidates;
      const countryDisp = new Intl.DisplayNames([core.getLanguage()], { type: "region" }).of(preset.country) || preset.country;
      core.addStream(primary, preset.name, {
        stationId: preset.id,
        title: preset.name,
        artist: `${countryDisp} · ${getStationSub(preset)}`,
        countryCode: preset.country,
        homepage: preset.homepage,
        fallbacks: rest,
        searchQuery: { country: preset.country, name: preset.rbSearch || preset.name },
        autoplay: true,
      });
      if (radioModal) radioModal.hidden = true;
      return;
    }

    // Station relies on dynamic HTTPS mount resolution (e.g. SRR nodes)
    showToast(t("radioResolving"), "info", 1800);
    const urls = await resolveHttpsStreamsFromApi(
      preset.country,
      preset.rbSearch || preset.name,
    );
    if (!stillWanted()) return;
    if (generation !== tuneGeneration) return;
    if (!urls.length) {
      showToast(t("radioStreamUnavailable"), "warn", 3800);
      showMobileRadioNotice(true);
      return;
    }
    resolvedCache.set(preset.id, urls);
    const [primary, ...rest] = urls;
    const countryDisp = new Intl.DisplayNames([core.getLanguage()], { type: "region" }).of(preset.country) || preset.country;
    core.addStream(primary, preset.name, {
      stationId: preset.id,
      title: preset.name,
      artist: `${countryDisp} · ${getStationSub(preset)}`,
      countryCode: preset.country,
      homepage: preset.homepage,
      fallbacks: rest,
      searchQuery: { country: preset.country, name: preset.rbSearch || preset.name },
      autoplay: true,
    });
    if (radioModal) radioModal.hidden = true;
  }

  function tuneDirectoryStation(st) {
    const url = st.url_resolved || st.url;
    if (!url) return;
    if (st.stationuuid) notifyRadioBrowserClick(st.stationuuid);
    const countryLabel =
      st.countrycode === "RO"
        ? "România"
        : st.countrycode === "IT"
          ? "Italia"
          : st.country || "Radio";
    const subParts = [
      countryLabel,
      st.codec ? String(st.codec).toUpperCase() : "",
      st.bitrate ? `${st.bitrate} kbps` : "",
    ].filter(Boolean);

    core.addStream(url, st.name || "Radio Stream", {
      stationId: st.stationuuid || url,
      title: st.name || "Radio",
      artist: subParts.join(" · "),
      countryCode: st.countrycode || "",
      homepage: st.homepage && /^https?:\/\//i.test(st.homepage) ? st.homepage : null,
      fallbacks: cachedDirectoryUrls(st.countrycode, st.name).filter(u => u !== url),
      searchQuery: st.name
        ? { country: st.countrycode || "", name: st.name }
        : null,
      autoplay: true,
    });
    if (radioModal) radioModal.hidden = true;
  }

  // Auto-healing failover if an active stream URL fails or rotated CDN edge
  const healingState = new WeakMap();
  document.addEventListener("sapira:streamselect", (e) => {
    const f = e.detail?.file;
    if (f && !f._remoteAudio && !f._remoteVideo) healingState.delete(f);
  });
  document.addEventListener("sapira:radio-state", (e) => {
    const file = e.detail?.file;
    if (e.detail.state === "live") { healingState.delete(file); return; }
    const state = healingState.get(file);
    if (!state) return;
    if (e.detail.state === "paused") state.cancelled = true;
    if (e.detail.state === "connecting" && (state.cancelled || state.finished)) healingState.delete(e.detail.file);
  });
  document.addEventListener("sapira:streamerror", async (e) => {
    const file = e.detail?.file;
    if (!file || file._remoteAudio || file._remoteVideo || core.getFiles()[core.getCurrent()] !== file) return;
    let state = healingState.get(file);
    if (!state) {
      state = { tried: new Set(), searching: false, searched: false, cancelled: false };
      healingState.set(file, state);
    }
    const failed = e.detail?.url || file._streamUrl;
    if (state.cancelled || state.searching || failed !== file._streamUrl || state.tried.has(failed)) return;
    state.tried.add(failed);
    if (workingStreams.get(file._stationId) === failed) workingStreams.delete(file._stationId);
    const active = () => healingState.get(file) === state && !state.cancelled && core.getFiles()[core.getCurrent()] === file && file._streamUrl === failed;
    const report = value => document.dispatchEvent(new CustomEvent("sapira:radio-state", {detail:{file,state:value}}));
    const tryNext = (urls) => {
      const fresh = [...new Set(urls || [])].filter(u => typeof u === "string" && u.startsWith("https://") && !state.tried.has(u));
      if (!fresh.length || !active() || state.tried.size >= 4) return false;
      const [next, ...rest] = fresh;
      file._streamFallbacks = rest;
      report("alternate");
      core.updateActiveStreamUrl?.(file, next);
      showToast(({ro:"Se încearcă o sursă alternativă…",en:"Trying an alternative stream…",it:"Ricerca di una sorgente alternativa…"})[core.getLanguage()] || "Trying an alternative stream…", "info", 2200);
      return true;
    };
    if (tryNext(file._streamFallbacks)) return;
    if (state.tried.size < 4 && !state.searched && file._searchQuery?.name) {
      state.searched = true;
      state.searching = true;
      report("alternate");
      const q = file._searchQuery;
      const urls = await resolveHttpsStreamsFromApi(q.country, q.name);
      state.searching = false;
      if (!active()) return;
      if (tryNext(urls)) return;
    }
    if (!active()) return;
    state.finished = true;
    report("failed");
    showToast(t("radioStreamUnavailable"), "warn", 4000);
    showMobileRadioNotice(true);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. LIVE TRANSPORT BADGE ("● LIVE" + OFFICIAL SITE ATTRIBUTION LINK)
  // ═══════════════════════════════════════════════════════════════════════════
  function syncLiveTransportUI() {
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    const isLive = Boolean(file && file._isStream && !file._remoteVideo && !file._remoteAudio);

    if (liveRadioBadge) {
      liveRadioBadge.hidden = !isLive;
      const labelSpan = liveRadioBadge.querySelector("span");
      if (labelSpan) {
        labelSpan.textContent = file?._streamCountry
          ? `LIVE · ${file._streamCountry}`
          : "LIVE";
      }
    }

    if (liveStationSite) {
      const homepage = file?._streamHomepage;
      if (isLive && homepage && /^https?:\/\//i.test(homepage)) {
        liveStationSite.href = homepage;
        liveStationSite.hidden = false;
      } else {
        liveStationSite.hidden = true;
      }
    }
  }

  document.addEventListener("sapira:streamselect", syncLiveTransportUI);
  document.addEventListener("sapira:playback-selection", syncLiveTransportUI);
  for (const ev of ["loadedmetadata", "play", "emptied"]) {
    media.addEventListener(ev, syncLiveTransportUI);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. RENDER CURATED OFFICIAL GRID & VERIFIED PUBLIC DIRECTORY
  // ═══════════════════════════════════════════════════════════════════════════
  function getActiveStationUrl() {
    const f = core.getFiles()[core.getCurrent()];
    return f?._isStream && !f._remoteAudio ? f._streamUrl : "";
  }
  function getActiveStationId() {
    const f = core.getFiles()[core.getCurrent()];
    return f?._isStream && !f._remoteAudio ? f._stationId : "";
  }

  const sourceSwitch=byId("radio-source-switch");
  let sourceView="all";
  function syncSourceSwitch(){
    const available=CURATED_STATIONS.some(s=>activeCountry==="ALL"||s.country===activeCountry)&&!curatedWrap?.hidden;
    if(sourceSwitch)sourceSwitch.hidden=!available;
    if(!available)sourceView="all";
    radioModal?.setAttribute("data-source-view",sourceView);
    sourceSwitch?.querySelectorAll("button").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.radioSource===sourceView)));
  }
  sourceSwitch?.addEventListener("click",e=>{const btn=e.target.closest("[data-radio-source]");if(!btn)return;sourceView=btn.dataset.radioSource;syncSourceSwitch();const body=radioModal.querySelector(".radio-scroll-body");if(body)body.scrollTop=0;});
  function renderCuratedGrid() {
    if (!curatedGrid || !curatedWrap) return;
    const q = (radioSearch?.value || "").trim().toLowerCase();

    if (activeCountry === "FAV" || (activeCountry !== "ALL" && !CURATED_STATIONS.some((s) => s.country === activeCountry))) {
      curatedWrap.hidden = true;
      syncSourceSwitch();
      return;
    }

    const filtered = CURATED_STATIONS.filter((s) => {
      if (activeCountry !== "ALL" && s.country !== activeCountry) return false;
      if (activeGenre && s.genre !== activeGenre) return false;
      if (q) {
        const hay = `${s.name} ${getStationSub(s)} ${s.badge} ${s.country}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).slice(0, activeCountry === "ALL" && !q ? 10 : 24);

    curatedWrap.hidden = filtered.length === 0;
    syncSourceSwitch();
    curatedGrid.replaceChildren();

    const activeId = getActiveStationId();

    for (const st of filtered) {
      const card = document.createElement("div");
      card.className = "radio-preset-card";
      if (activeId && activeId === st.id) card.classList.add("is-playing-station");
      card.setAttribute("role", "group");
      card.setAttribute("aria-label", st.name);
      card.style.setProperty("--preset-color", st.color);

      const top = document.createElement("div");
      top.className = "radio-preset-top";

      const badge = document.createElement("span");
      badge.className = "radio-preset-badge";
      badge.textContent = st.badge;

      const actions = document.createElement("div");
      actions.className = "radio-preset-actions";

      if (st.homepage) {
        const siteLink = document.createElement("a");
        siteLink.className = "radio-site-icon";
        siteLink.href = st.homepage;
        siteLink.target = "_blank";
        siteLink.rel = "noopener noreferrer";
        siteLink.title = `${t("radioOfficialSite")} — ${st.name}`;
        siteLink.setAttribute("aria-label", `${t("radioOfficialSite")} ${st.name}`);
        siteLink.textContent = "↗";
        siteLink.addEventListener("click", (e) => e.stopPropagation());
        actions.append(siteLink);
      }

      const favKey = `preset:${st.id}`;
      const starBtn = document.createElement("button");
      starBtn.type = "button";
      starBtn.className = "radio-star-btn";
      const starred = isFav(favKey);
      starBtn.dataset.stationName=st.name;
      syncStar(starBtn,starred,st.name);
      starBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFav({
          key: favKey,
          isPreset: true,
          presetId: st.id,
          name: st.name,
          countrycode: st.country,
          meta: getStationSub(st),
          homepage: st.homepage,
        });
      });
      actions.append(starBtn);
      const play=document.createElement("button");play.type="button";play.className="radio-station-play radio-preset-play";play.textContent="▶";play.setAttribute("aria-label",`${actionText("play")} ${st.name}`);play.addEventListener("click",e=>{e.stopPropagation();tuneCuratedStation(st);});actions.append(play);
      top.append(badge, actions);

      const title = document.createElement("strong");
      title.className = "radio-preset-name";
      title.textContent = st.name;

      const sub = document.createElement("span");
      sub.className = "radio-preset-sub";
      sub.textContent = getStationSub(st);

      card.append(top, title, sub);
      card.addEventListener("click", () => tuneCuratedStation(st));


      curatedGrid.append(card);
    }
  }

  function renderDirectoryRow(st, favKey) {
    const row = document.createElement("div");
    row.className = "radio-station-row";
    const activeUrl = getActiveStationUrl();
    const activeId = getActiveStationId();
    if (
      (st.stationuuid && activeId === st.stationuuid) ||
      (st.url_resolved && activeUrl === st.url_resolved)
    ) {
      row.classList.add("is-playing-station");
    }
    row.setAttribute("role", "group");
    row.setAttribute("aria-label",st.name||"Radio");

    const favicon = core.radioArtwork(st);

    const info = document.createElement("div");
    info.className = "radio-station-info";
    const nameEl = document.createElement("span");
    nameEl.className = "radio-station-name";
    nameEl.textContent = st.name || "Radio";

    const metaEl = document.createElement("span");
    metaEl.className = "radio-station-meta";
    const tagShort = st.tags
      ? String(st.tags)
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 2)
          .join(", ")
      : "";
    metaEl.textContent = [
      st.state || st.country,
      st.codec ? String(st.codec).toUpperCase() : null,
      st.bitrate ? `${st.bitrate} kbps` : null,
      tagShort || null,
    ]
      .filter(Boolean)
      .join(" · ");
    info.append(nameEl, metaEl);

    const rightBox = document.createElement("div");
    rightBox.className = "radio-row-actions";

    if (st.homepage && /^https?:\/\//i.test(st.homepage)) {
      const link = document.createElement("a");
      link.className = "radio-site-icon";
      link.href = st.homepage;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = t("radioOfficialSite");
      link.setAttribute("aria-label",`${t("radioOfficialSite")} ${st.name||"Radio"}`);
      link.textContent = "↗";
      link.addEventListener("click", (e) => e.stopPropagation());
      rightBox.append(link);
    }

    const starBtn = document.createElement("button");
    starBtn.type = "button";
    starBtn.className = "radio-star-btn";
    starBtn.dataset.favKey = favKey;
    const starred = isFav(favKey);
    starBtn.dataset.stationName=st.name||"Radio";
    syncStar(starBtn,starred);
    starBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleFav({
        key: favKey,
        isPreset: false,
        stationuuid: st.stationuuid || "",
        name: st.name || "Radio",
        url_resolved: st.url_resolved || st.url,
        countrycode: st.countrycode || "",
        country: st.country || "",
        state: st.state || "",
        codec: st.codec || "",
        bitrate: st.bitrate || 0,
        favicon: st.favicon || "",
        homepage: st.homepage || "",
        tags: st.tags || "",
      });
    });
    rightBox.append(starBtn);

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "radio-station-play";
    playBtn.textContent = "▶";
    playBtn.setAttribute("aria-label", `${actionText("play")} ${st.name || "Radio"}`);
    rightBox.append(playBtn);

    const trigger = () => tuneDirectoryStation(st);
    playBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      trigger();
    });
    row.addEventListener("click", trigger);


    row.append(favicon, info, rightBox);
    return row;
  }

  function updateStarButtonsInList() {
    radioList?.querySelectorAll(".radio-star-btn[data-fav-key]").forEach((btn) => {
      const on = isFav(btn.dataset.favKey);
      syncStar(btn,on);
    });
  }

  const stabilityText = {
    en: {retry:"Retry", offline:"You are offline. Saved stations remain available, but live playback needs internet."},
    ro: {retry:"Încearcă din nou", offline:"Ești offline. Posturile salvate rămân disponibile, dar redarea live necesită internet."},
    it: {retry:"Riprova", offline:"Sei offline. Le stazioni salvate restano disponibili, ma lo streaming richiede Internet."}
  };
  const stability = key => (stabilityText[core.getLanguage()] || stabilityText.en)[key];
  function renderDirectoryMessage(msg, cls = "radio-loading") {
    if (!radioList) return;
    radioList.replaceChildren();
    const p = document.createElement("p");
    p.className = cls;
    p.textContent = msg;
    p.setAttribute("role", "status");
    radioList.append(p);
    if (cls === "radio-error") {
      const retry = document.createElement("button");
      retry.type = "button"; retry.className = "pill-btn radio-retry";
      retry.textContent = stability("retry");
      retry.addEventListener("click", loadLiveDirectory);
      radioList.append(retry);
    }
  }

  function renderFavoritesDirectory() {
    if (curatedWrap) curatedWrap.hidden = true;
    if (directoryWrap) directoryWrap.hidden = false;
    if (!radioList) return;

    const q = (radioSearch?.value || "").trim().toLowerCase();
    const list = favorites.filter((item) => {
      if (!q) return true;
      return `${item.name} ${item.meta || ""} ${item.countrycode || ""}`
        .toLowerCase()
        .includes(q);
    });

    radioList.replaceChildren();
    if (!list.length) {
      renderDirectoryMessage(t("radioFavEmpty"), "radio-empty");
      return;
    }

    for (const fav of list) {
      if (fav.isPreset) {
        const preset = CURATED_STATIONS.find((p) => p.id === fav.presetId);
        if (!preset) continue;
        const fakeSt = {
          stationuuid: preset.id,
          name: preset.name,
          countrycode: preset.country,
          country: getStationSub(preset),
          homepage: preset.homepage,
          url_resolved: preset.streams[0] || "https://preset",
        };
        const r = renderDirectoryRow(fakeSt, fav.key);
        const cleanRow = r.cloneNode(true);
        cleanRow.addEventListener("click", () => tuneCuratedStation(preset));

        cleanRow
          .querySelector(".radio-star-btn")
          ?.addEventListener("click", (ev) => {
            ev.stopPropagation();
            toggleFav(fav);
          });
        cleanRow
          .querySelector(".radio-site-icon")
          ?.addEventListener("click", (ev) => ev.stopPropagation());
        cleanRow
          .querySelector(".radio-station-play")
          ?.addEventListener("click", (ev) => {
            ev.stopPropagation();
            tuneCuratedStation(preset);
          });
        radioList.append(cleanRow);
      } else {
        radioList.append(renderDirectoryRow(fav, fav.key));
      }
    }
  }

  const GENRE_TAG_MAP = {
    public: "news",
    pop: "pop",
    rock: "rock",
    classical: "classical",
    dance: "dance",
  };

  async function loadLiveDirectory() {
    if (!radioList) return;
    if (activeCountry === "FAV") {
      ++directoryToken; // invalidate requests from the previous country
      renderFavoritesDirectory();
      return;
    }

    if (directoryWrap) directoryWrap.hidden = false;
    const token = ++directoryToken;
    if (navigator.onLine === false) {
      renderDirectoryMessage(stability("offline"), "radio-error");
      return;
    }
    renderDirectoryMessage(t("radioLoading"), "radio-loading");

    const q = (radioSearch?.value || "").trim();
    const params = new URLSearchParams({
      is_https: "true",
      hidebroken: "true",
      order: "clickcount",
      reverse: "true",
      limit: "75",
    });

    if (activeCountry !== "ALL" && activeCountry !== "FAV" && /^[A-Z]{2}$/.test(activeCountry)) {
      params.set("countrycode", activeCountry);
    }
    if (q) {
      params.set("name", q);
    }
    if (activeGenre && GENRE_TAG_MAP[activeGenre]) {
      params.set("tag", GENRE_TAG_MAP[activeGenre]);
    }

    try {
      const path =
        !q && !activeGenre && activeCountry === "ALL"
          ? "/json/stations/topclick/60?hidebroken=true"
          : `/json/stations/search?${params}`;
      const raw = await core.radioFetch(path);
      if (token !== directoryToken) return;

      if (!Array.isArray(raw)) throw new Error("Invalid directory response");
      const list = raw.filter(isPlayableRbStation);
      cacheDirectoryStations(list);
      // De-duplicate stations by normalized title + country
      const seenNames = new Set();
      const unique = [];
      for (const s of list) {
        if (s.lastcheckok === 0) continue;
        const norm = String(s.name || "")
          .normalize("NFD")
          .replace(/\p{Diacritic}/gu, "")
          .toLowerCase()
          .replace(/\b(hd|aac|aacp|mp3|128k|192k|256k|320k|live|stream|online|hq)\b/g, "")
          .replace(/[^a-z0-9]+/g, "")
          .trim();
        const key = `${s.countrycode || ""}:${norm}`;
        if (!norm || seenNames.has(key)) continue;
        seenNames.add(key);
        unique.push(s);
      }

      radioList.replaceChildren();
      if (!unique.length) {
        renderDirectoryMessage(t("radioEmpty"), "radio-empty");
        return;
      }

      for (const st of unique) {
        const favKey = `rb:${st.stationuuid || st.url_resolved}`;
        radioList.append(renderDirectoryRow(st, favKey));
      }
    } catch {
      if (token === directoryToken) {
        renderDirectoryMessage(navigator.onLine === false ? stability("offline") : t("radioError"), "radio-error");
      }
    }
  }

  function refreshRadioView() {
    syncCountries();showSlots();
    countryTabs.forEach((tab) => {
      const on = tab.dataset.country === activeCountry;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", String(on));
    });
    genreChips.forEach((chip) => {
      const on=chip.dataset.genre===activeGenre;
      chip.classList.toggle("is-active",on);chip.setAttribute("aria-pressed",String(on));
    });
    const genreBar = byId("radio-genre-chips");
    if (genreBar) genreBar.hidden = activeCountry === "FAV";

    renderCuratedGrid();
    loadLiveDirectory();
  }

  function openRadioHub(countryCode) {
    if (countryCode && (scopes.includes(countryCode) || /^[A-Z]{2}$/.test(countryCode))) {
      sourceView="all";
      activeCountry = countryCode;
      sapiraStorage.setItem(TAB_KEY, activeCountry);
    }
    if (!radioModal) return;
    assigning=null;radioModal.hidden = false;
    showMobileRadioNotice();
    void expandCountryDirectory();
    applyStaticRadioTexts();
    refreshRadioView();
  }

  // ─── UI Event Listeners ─────────────────────────────────────────────────────
  byId("btn-radio")?.addEventListener("click", () => openRadioHub());

  quickCountryBtns.forEach((btn) => {
    btn.addEventListener("click", () => openRadioHub(btn.dataset.openRadio));
  });

  countryTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      sourceView="all";
      activeCountry = tab.dataset.country || "RO";
      sapiraStorage.setItem(TAB_KEY, activeCountry);
      refreshRadioView();
    });
  });

  genreChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      activeGenre = chip.dataset.genre || "";
      refreshRadioView();
    });
  });

  radioSearch?.addEventListener("input", () => {
    ++directoryToken; // prevent old results appearing during the debounce
    renderCuratedGrid();
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => loadLiveDirectory(), 300);
  });

  document.addEventListener("sapira:lang", () => {
    applyStaticRadioTexts();
    renderCuratedGrid();
    if (activeCountry === "FAV" && radioModal && !radioModal.hidden) {
      renderFavoritesDirectory();
    }
  });

  // ─── Mobile bottom sheet: page scroll lock + swipe-down to close ───────────
  (function setupMobileSheet() {
    if (!radioModal) return;
    const sheet = radioModal.querySelector(".radio-content");
    const header = radioModal.querySelector(".radio-header");
    const scrollBody = radioModal.querySelector(".radio-scroll-body");
    const isSheet = () => matchMedia("(max-width: 680px)").matches;

    let wasOpen=false,previousFocus=null;
    const syncOpenState = () => {
      const open = !radioModal.hidden;
      document.documentElement.classList.toggle("radio-sheet-open", open && isSheet());
      if (!open && sheet) {
        sheet.style.removeProperty("--sheet-drag");
        sheet.classList.remove("is-dragging");
      }
      if(open&&!wasOpen){previousFocus=document.activeElement;byId("radio-close")?.focus({preventScroll:true});}
      if(!open&&wasOpen&&previousFocus?.isConnected){previousFocus.focus({preventScroll:true});previousFocus=null;}
      if (open && !wasOpen && isSheet()) {
        // Scroll the playing station into view
        requestAnimationFrame(() => {
          radioModal
            .querySelector(".is-playing-station")
            ?.scrollIntoView({ block: "nearest" });
        });
      }
      wasOpen=open;
    };
    radioModal.addEventListener("keydown",e=>{if(e.key!=="Tab"||radioModal.hidden)return;const focusable=[...radioModal.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled)')].filter(el=>el.getClientRects().length);if(!focusable.length)return;const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}});
    window.addEventListener("resize",syncOpenState);
    new MutationObserver(syncOpenState).observe(radioModal, {
      attributes: true,
      attributeFilter: ["hidden"],
    });

    if (!sheet) return;
    let startY = 0;
    let dragY = 0;
    let dragging = false;
    let startTs = 0;

    const begin = (e) => {
      if (!isSheet() || e.touches.length !== 1) return;
      if (e.target.closest("button, input, a")) return;
      // Drag only on sheet chrome. The station list is exclusively for scrolling.
      if (!(header && header.contains(e.target)) && e.target !== sheet) return;
      startY = e.touches[0].clientY;
      startTs = performance.now();
      dragY = 0;
      dragging = true;
    };
    const move = (e) => {
      if (!dragging) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0) {
        if (dragY > 0) {
          dragY = 0;
          sheet.style.setProperty("--sheet-drag", "0px");
        }
        return;
      }
      if (e.cancelable) e.preventDefault();
      dragY = dy;
      sheet.classList.add("is-dragging");
      sheet.style.setProperty("--sheet-drag", `${Math.round(dy)}px`);
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      sheet.classList.remove("is-dragging");
      const velocity = dragY / Math.max(1, performance.now() - startTs);
      if (dragY > 120 || (dragY > 40 && velocity > 0.6)) {
        sheet.style.setProperty("--sheet-drag", "100%");
        navigator.vibrate?.(8);
        setTimeout(() => byId("radio-close")?.click(), 200);
      } else {
        sheet.style.setProperty("--sheet-drag", "0px");
      }
    };
    sheet.addEventListener("touchstart", begin, { passive: true });
    sheet.addEventListener("touchmove", move, { passive: false });
    sheet.addEventListener("touchend", end);
    sheet.addEventListener("touchcancel",()=>{dragging=false;sheet.classList.remove("is-dragging");sheet.style.setProperty("--sheet-drag","0px");});
  })();

  // Initial setup
  syncFavCounts();
  applyStaticRadioTexts();
  syncLiveTransportUI();

  // Deep-link boot: ?radio=ro-rockfm / ?radio=it-rai1 or ?country=RO|IT
  (function applyRadioDeepLink() {
    try {
      const params = new URLSearchParams(window.location.search);
      const stationParam = (params.get("radio") || "").trim().toLowerCase();
      if (stationParam) {
        const match = CURATED_STATIONS.find(
          (p) => p.id.toLowerCase() === stationParam,
        );
        if (match) {
          setTimeout(() => tuneCuratedStation(match), 120);
          return;
        }
      }
      const countryParam = (params.get("country") || "").trim().toUpperCase();
      if (countries.includes(countryParam)) {
        setTimeout(() => openRadioHub(countryParam), 160);
      }
    } catch {}
  })();

  // Public API for Command Palette (⌘K)
  window.__sapiraRadioHub = {
    getSavedSlots:loadSlots,playSavedSlot:playMemory,
    openCountry: openRadioHub,
    playPreset: (id, stillWanted) => {
      const st = CURATED_STATIONS.find((p) => p.id === id);
      if (st) return tuneCuratedStation(st, stillWanted);
    },
    getFavorites: () => favorites.map(f=>({...f})),
    playFavorite: (key, stillWanted = () => true) => {
      const f = favorites.find(x=>x.key===key);
      if (!f || !stillWanted()) return;
      if (f.isPreset) {const st=CURATED_STATIONS.find(x=>x.id===f.presetId);if(st)return tuneCuratedStation(st,stillWanted);}
      else if (/^https:\/\//i.test(f.url_resolved||f.url||'')) return tuneDirectoryStation(f);
    },
    getPresets: () => CURATED_STATIONS,
    getStationSub,
  };
})();
