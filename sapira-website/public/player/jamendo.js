/* Sapira Jamendo Music Studio 1.0 — Home / Playlist Studio / Immersive Now Playing */
(() => {
  "use strict";

  function createJamendo(core, desktop) {


  const prefix = desktop ? "sapira.desktop.jamendo" : "sapira.web.jamendo";
  const PREF_KEY = prefix + ".v1";
  let savedClientId = desktop?.savedClientId || "";
  let CLIENT_ID = desktop?.clientId || "cd70837c"; // Public Jamendo application identifier; never a client secret.
  const API_BASE = "https://api.jamendo.com/v3.0/tracks/";
  const SITE_URL = "https://www.jamendo.com/";
  const PAGE_SIZE = 24;
  const TAGS = [
    "pop", "indie", "dance", "funk", "hiphop", "folk", "metal",
    "ambient",
    "piano",
    "electronic",
    "rock",
    "jazz",
    "classical",
    "chillout",
    "synthwave",
  ];

  // Direct official streaming only; proxy pending Jamendo clarification.
  function officialStream(url) {
    try {
      const u = new URL(url);
      if (u.protocol === "https:" && !u.username && !u.password &&
          (u.hostname === "jamendo.com" || u.hostname.endsWith(".jamendo.com"))) return u.href;
    } catch {}
    return "";
  }
  function entityId(value) { return /^\d+$/.test(String(value || "")) ? String(value) : ""; }
  function entityLink(kind, id, shareurl) {
    if (!entityId(id)) return "";
    try {
      const u = new URL(shareurl);
      if (u.protocol === "https:" && !u.username && !u.password &&
          ["www.jamendo.com", "jamendo.com"].includes(u.hostname)) return u.href;
    } catch {}
    return `https://www.jamendo.com/${kind === "album" ? "list/a" : "artist/"}${id}`;
  }
  function trackLink(track) {
    const id = String(track.id || "");
    if (!/^\d+$/.test(id)) return "";
    return `https://www.jamendo.com/track/${id}`;
  }

  const i18n = {
    ro: {
      backDiscovery: "Înapoi la descoperire",
      scopeBack: "Înapoi",
      artistType: "Artist",
      albumType: "Album",
      tracksTab: "Piese",
      albumsTab: "Albume",
      noAlbums: "Niciun album găsit",
      artistOriginal: "Artist pe Jamendo",
      albumOriginal: "Album pe Jamendo",
      joinedSince: "Pe Jamendo din",
      moreAlbums: "Mai multe albume",
      openArtist: "Deschide profilul",
      openAlbum: "Deschide albumul",
      discover: "Descoperă muzică independentă",
      trending: "Populare acum",
      recent: "Lansări recente",
      allTypes: "Toate tipurile",
      instrumental: "Instrumental",
      vocal: "Cu voce",
      openOriginal: "Deschide pe Jamendo",
      noStream: "Flux audio indisponibil. Deschide piesa pe Jamendo.",
      rateLimit: "Prea multe solicitări. Reîncearcă mai târziu.",
      allTime: "Popularitate totală",
      tabLabel: "Jamendo",
      back: "Înapoi la player",
      title: "Jamendo",
      eyebrow: "Muzică Creative Commons",
      subtitle: "Caută piese și adaugă-le în player sau în coadă.",
      enableLabel: "Activează Jamendo",
      enableShort: "Activ",
      settings: "Setări Jamendo",
      clientIdLabel: "Client ID",
      clientIdPlaceholder: "Client ID Jamendo",
      clientIdHint: "Gratuit, din portalul pentru dezvoltatori Jamendo.",
      getClientId: "Obține un Client ID",
      savePref: "Salvează",
      savedToast: "Preferințele Jamendo au fost salvate.",
      searchPlaceholder: "Caută muzică…",
      searchBtn: "Caută",
      clear: "Șterge căutarea",
      popular: "Populare",
      resultsFor: "Rezultate pentru",
      searching: "Se caută pe Jamendo…",
      loadMore: "Mai multe piese",
      loadingMore: "Se încarcă…",
      retry: "Încearcă din nou",
      disabledTitle: "Jamendo este oprit",
      disabledHint: "Integrarea Jamendo este oprită. Activeaz-o din comutator.",
      enableCta: "Activează",
      needKeyTitle: "Adaugă un Client ID",
      missingClientId: "Introdu un Client ID Jamendo pentru a căuta.",
      openSettings: "Deschide setările",
      emptyTitle: "Nicio piesă găsită",
      noResults: "Nu s-au găsit piese pentru această căutare.",
      errorTitle: "Conexiune eșuată",
      networkError: "Eroare la conectarea cu Jamendo.",
      apiError: "Jamendo a refuzat cererea. Verifică Client ID-ul.",
      playNow: "Redă",
      addQueue: "În coadă",
      addedToast: "Adăugat în coadă:",
      alreadyQueued: "Este deja în coadă:",
      licenseLabel: "Licență",
      attrPre: "Muzică oferită de ",
      attrPost: ", sub licențe Creative Commons.",
      tags: {
        ambient: "Ambient",
        piano: "Pian",
        electronic: "Electronică",
        rock: "Rock",
        jazz: "Jazz",
        classical: "Clasică",
        chillout: "Chillout",
        synthwave: "Synthwave",
      },
    },
    en: {
      backDiscovery: "Back to discovery",
      scopeBack: "Back",
      artistType: "Artist",
      albumType: "Album",
      tracksTab: "Tracks",
      albumsTab: "Albums",
      noAlbums: "No albums found",
      artistOriginal: "Artist on Jamendo",
      albumOriginal: "Album on Jamendo",
      joinedSince: "On Jamendo since",
      moreAlbums: "Load more albums",
      openArtist: "Open artist profile",
      openAlbum: "Open album",
      discover: "Discover independent music",
      trending: "Trending",
      recent: "New releases",
      allTypes: "All types",
      instrumental: "Instrumental",
      vocal: "Vocal",
      openOriginal: "Open on Jamendo",
      noStream: "Audio stream unavailable. Open the track on Jamendo.",
      rateLimit: "Too many requests. Try again later.",
      allTime: "All-time popular",
      tabLabel: "Jamendo",
      back: "Back to player",
      title: "Jamendo",
      eyebrow: "Creative Commons music",
      subtitle: "Search tracks and add them to the player or queue.",
      enableLabel: "Enable Jamendo",
      enableShort: "On",
      settings: "Jamendo settings",
      clientIdLabel: "Client ID",
      clientIdPlaceholder: "Jamendo Client ID",
      clientIdHint: "Free, from the Jamendo developer portal.",
      getClientId: "Get a Client ID",
      savePref: "Save",
      savedToast: "Jamendo preferences saved.",
      searchPlaceholder: "Search music…",
      searchBtn: "Search",
      clear: "Clear search",
      popular: "Popular",
      resultsFor: "Results for",
      searching: "Searching Jamendo…",
      loadMore: "Load more tracks",
      loadingMore: "Loading…",
      retry: "Try again",
      disabledTitle: "Jamendo is off",
      disabledHint: "Jamendo integration is off. Enable it from the toggle.",
      enableCta: "Enable",
      needKeyTitle: "Add a Client ID",
      missingClientId: "Enter a Jamendo Client ID to search.",
      openSettings: "Open settings",
      emptyTitle: "No tracks found",
      noResults: "No tracks found for this query.",
      errorTitle: "Connection failed",
      networkError: "Failed to connect to Jamendo.",
      apiError: "Jamendo rejected the request. Check your Client ID.",
      playNow: "Play",
      addQueue: "Queue",
      addedToast: "Added to queue:",
      alreadyQueued: "Already in queue:",
      licenseLabel: "License",
      attrPre: "Music provided by ",
      attrPost: " under Creative Commons licenses.",
      tags: {
        ambient: "Ambient",
        piano: "Piano",
        electronic: "Electronic",
        rock: "Rock",
        jazz: "Jazz",
        classical: "Classical",
        chillout: "Chillout",
        synthwave: "Synthwave",
      },
    },
    it: {
      backDiscovery: "Torna alla scoperta",
      scopeBack: "Indietro",
      artistType: "Artista",
      albumType: "Album",
      tracksTab: "Brani",
      albumsTab: "Album",
      noAlbums: "Nessun album trovato",
      artistOriginal: "Artista su Jamendo",
      albumOriginal: "Album su Jamendo",
      joinedSince: "Su Jamendo dal",
      moreAlbums: "Altri album",
      openArtist: "Apri profilo artista",
      openAlbum: "Apri album",
      discover: "Scopri musica indipendente",
      trending: "Di tendenza",
      recent: "Nuove uscite",
      allTypes: "Tutti i tipi",
      instrumental: "Strumentale",
      vocal: "Vocale",
      openOriginal: "Apri su Jamendo",
      noStream: "Flusso audio non disponibile. Apri il brano su Jamendo.",
      rateLimit: "Troppe richieste. Riprova più tardi.",
      allTime: "Popolarità totale",
      tabLabel: "Jamendo",
      back: "Torna al player",
      title: "Jamendo",
      eyebrow: "Musica Creative Commons",
      subtitle: "Cerca brani e aggiungili al player o alla coda.",
      enableLabel: "Abilita Jamendo",
      enableShort: "Attivo",
      settings: "Impostazioni Jamendo",
      clientIdLabel: "Client ID",
      clientIdPlaceholder: "Client ID Jamendo",
      clientIdHint: "Gratuito, dal portale sviluppatori Jamendo.",
      getClientId: "Ottieni un Client ID",
      savePref: "Salva",
      savedToast: "Preferenze Jamendo salvate.",
      searchPlaceholder: "Cerca musica…",
      searchBtn: "Cerca",
      clear: "Cancella ricerca",
      popular: "Popolari",
      resultsFor: "Risultati per",
      searching: "Ricerca su Jamendo…",
      loadMore: "Altri brani",
      loadingMore: "Caricamento…",
      retry: "Riprova",
      disabledTitle: "Jamendo è disattivato",
      disabledHint:
        "L’integrazione Jamendo è disattivata. Attivala dall’interruttore.",
      enableCta: "Attiva",
      needKeyTitle: "Aggiungi un Client ID",
      missingClientId: "Inserisci un Client ID Jamendo per cercare.",
      openSettings: "Apri impostazioni",
      emptyTitle: "Nessun brano trovato",
      noResults: "Nessun brano trovato per questa ricerca.",
      errorTitle: "Connessione non riuscita",
      networkError: "Errore di connessione a Jamendo.",
      apiError: "Jamendo ha rifiutato la richiesta. Controlla il Client ID.",
      playNow: "Riproduci",
      addQueue: "In coda",
      addedToast: "Aggiunto in coda:",
      alreadyQueued: "Già in coda:",
      licenseLabel: "Licenza",
      attrPre: "Musica offerta da ",
      attrPost: " con licenze Creative Commons.",
      tags: {
        ambient: "Ambient",
        piano: "Pianoforte",
        electronic: "Elettronica",
        rock: "Rock",
        jazz: "Jazz",
        classical: "Classica",
        chillout: "Chillout",
        synthwave: "Synthwave",
      },
    },
  };

  // Sapira-curated presets: live queries, not official Jamendo playlists.
  const MIXES = [
    {id:"focus", icon:"◎", color:"#5d70a4", tags:"ambient+piano+classical", speed:"verylow+low", vocal:"instrumental"},
    {id:"chill", icon:"≈", color:"#337f85", tags:"chillout+ambient+downtempo", speed:"verylow+low+medium"},
    {id:"energy", icon:"ϟ", color:"#b15f47", tags:"dance+electronic+funk", speed:"high+veryhigh"},
    {id:"night", icon:"☾", color:"#775d9c", tags:"ambient+chillout+jazz", speed:"verylow+low"},
    {id:"acoustic", icon:"♬", color:"#8a7651", tags:"folk+acoustic+guitar", acoustic:"acoustic"},
    {id:"road", icon:"↗", color:"#537d63", tags:"rock+pop+indie", speed:"medium+high"},
    {id:"jazz", icon:"♪", color:"#9c657b", tags:"jazz+blues", speed:"low+medium"},
  ];
  const mixCopy = {
    ro:{mixHeading:"Discovery Mix",mixHint:"Selecții Sapira după atmosferă · muzică prin Jamendo",mixExit:"Ieși din mix",mixAdd:"Adaugă în coadă",mixAdded:"Piese adăugate",mixNone:"Nicio piesă nouă disponibilă",mixFailed:"Nu s-a putut adăuga mixul",mixLimit:"Maximum 24 de piese din rezultatele încărcate",focus:"Focus",chill:"Relaxare",energy:"Energie",night:"Noapte",acoustic:"Acustic",road:"La drum",jazz:"Jazz Lounge",focusDesc:"Instrumental · concentrare",chillDesc:"Calm · ambient",energyDesc:"Ritm alert · dance",nightDesc:"Sunete lente · seară",acousticDesc:"Folk · chitară",roadDesc:"Indie · rock · pop",jazzDesc:"Jazz · blues"},
    en:{mixHeading:"Discovery Mix",mixHint:"Sapira mood selections · music via Jamendo",mixExit:"Exit mix",mixAdd:"Add to queue",mixAdded:"Tracks added",mixNone:"No new tracks available",mixFailed:"Could not add mix",mixLimit:"Up to 24 tracks from loaded results",focus:"Focus",chill:"Chill",energy:"Energy",night:"Night",acoustic:"Acoustic",road:"Road Trip",jazz:"Jazz Lounge",focusDesc:"Instrumental · concentration",chillDesc:"Calm · ambient",energyDesc:"Upbeat · dance",nightDesc:"Slow sounds · evening",acousticDesc:"Folk · guitar",roadDesc:"Indie · rock · pop",jazzDesc:"Jazz · blues"},
    it:{mixHeading:"Discovery Mix",mixHint:"Selezioni Sapira per atmosfera · musica via Jamendo",mixExit:"Esci dal mix",mixAdd:"Aggiungi alla coda",mixAdded:"Brani aggiunti",mixNone:"Nessun nuovo brano disponibile",mixFailed:"Impossibile aggiungere il mix",mixLimit:"Fino a 24 brani dai risultati caricati",focus:"Focus",chill:"Relax",energy:"Energia",night:"Notte",acoustic:"Acustico",road:"In viaggio",jazz:"Jazz Lounge",focusDesc:"Strumentale · concentrazione",chillDesc:"Calma · ambient",energyDesc:"Ritmo vivace · dance",nightDesc:"Suoni lenti · sera",acousticDesc:"Folk · chitarra",roadDesc:"Indie · rock · pop",jazzDesc:"Jazz · blues"},
  };
  for (const lang of Object.keys(mixCopy)) Object.assign(i18n[lang],mixCopy[lang]);

  const compactCopy = {
    ro:{searchFilters:"Căutare și filtre",mixBrowse:"Discovery Mix",showControls:"Extinde",hideControls:"Restrânge"},
    en:{searchFilters:"Search & filters",mixBrowse:"Discovery Mix",showControls:"Expand",hideControls:"Collapse"},
    it:{searchFilters:"Ricerca e filtri",mixBrowse:"Discovery Mix",showControls:"Espandi",hideControls:"Comprimi"},
  };
  for (const lang of Object.keys(compactCopy)) Object.assign(i18n[lang],compactCopy[lang]);

  const collectionCopy = {"en": {"collection": "My collection", "favoriteTracks": "Favorite tracks", "favoriteArtists": "Favorite artists", "playlists": "Playlists", "favorite": "Save favorite", "unfavorite": "Remove favorite", "savePlaylist": "Save to playlist", "createPlaylist": "New playlist", "playlistName": "Playlist name", "renamePlaylist": "Rename", "deletePlaylist": "Delete playlist", "removePlaylistTrack": "Remove from playlist", "playlistSaved": "Saved to playlist", "localOnly": "Saved on this browser · streaming requires internet", "emptyCollection": "Nothing saved here yet", "emptyCollectionHint": "Use the heart or playlist button beside a track, or the heart on an artist profile.", "collectionError": "Could not save your collection in this browser.", "collectionLimit": "Collection limit reached.", "queueLoaded": "Add up to 24 loaded tracks to queue", "closeCollection": "Cancel", "unavailableItem": "Unavailable item"}, "ro": {"collection": "Colecția mea", "favoriteTracks": "Piese favorite", "favoriteArtists": "Artiști favoriți", "playlists": "Playlisturi", "favorite": "Adaugă la favorite", "unfavorite": "Elimină din favorite", "savePlaylist": "Salvează în playlist", "createPlaylist": "Playlist nou", "playlistName": "Nume playlist", "renamePlaylist": "Redenumește", "deletePlaylist": "Șterge playlistul", "removePlaylistTrack": "Elimină din playlist", "playlistSaved": "Salvat în playlist", "localOnly": "Salvat în acest browser · redarea necesită internet", "emptyCollection": "Nimic salvat aici încă", "emptyCollectionHint": "Folosește inima sau butonul de playlist de lângă piesă, ori inima din profilul artistului.", "collectionError": "Colecția nu a putut fi salvată în browser.", "collectionLimit": "Limita colecției a fost atinsă.", "queueLoaded": "Adaugă până la 24 de piese încărcate în coadă", "closeCollection": "Anulează", "unavailableItem": "Element indisponibil"}, "it": {"collection": "La mia raccolta", "favoriteTracks": "Brani preferiti", "favoriteArtists": "Artisti preferiti", "playlists": "Playlist", "favorite": "Aggiungi ai preferiti", "unfavorite": "Rimuovi dai preferiti", "savePlaylist": "Salva nella playlist", "createPlaylist": "Nuova playlist", "playlistName": "Nome playlist", "renamePlaylist": "Rinomina", "deletePlaylist": "Elimina playlist", "removePlaylistTrack": "Rimuovi dalla playlist", "playlistSaved": "Salvato nella playlist", "localOnly": "Salvato in questo browser · serve internet per ascoltare", "emptyCollection": "Non hai ancora salvato nulla", "emptyCollectionHint": "Usa il cuore o il pulsante playlist accanto al brano, oppure il cuore nel profilo artista.", "collectionError": "Impossibile salvare la raccolta nel browser.", "collectionLimit": "Limite della raccolta raggiunto.", "queueLoaded": "Aggiungi fino a 24 brani caricati alla coda", "closeCollection": "Annulla", "unavailableItem": "Elemento non disponibile"}};
  for(const lang of Object.keys(collectionCopy)) Object.assign(i18n[lang],collectionCopy[lang]);

  const exploreCopy = {"en": {"explore": "Explore", "spotlight": "Artist Spotlight", "recommendations": "For you", "popularArtists": "Popular this week", "newArtists": "Recently joined", "spotlightHint": "Discover independent artists on Jamendo. Selections by Sapira, not sponsored placements.", "recommendHint": "Suggestions from your local favorites. No listening history is collected.", "recGenre": "Based on favorite genres", "recArtist": "Based on favorite artists", "recGeneral": "General popular picks — save favorites to personalize", "recNoMatch": "No new matches on this page. Try more or explore another artist.", "recRefresh": "Refresh suggestions", "artistList": "Independent artists", "recTracks": "Suggested tracks"}, "ro": {"explore": "Explorează", "spotlight": "Artist Spotlight", "recommendations": "Pentru tine", "popularArtists": "Populari săptămâna aceasta", "newArtists": "Înscriși recent", "spotlightHint": "Descoperă artiști independenți pe Jamendo. Selecții Sapira, fără promovare plătită.", "recommendHint": "Sugestii din favoritele locale. Nu colectăm istoricul de ascultare.", "recGenre": "Pe baza genurilor favorite", "recArtist": "Pe baza artiștilor favoriți", "recGeneral": "Selecție populară generală — adaugă favorite pentru personalizare", "recNoMatch": "Nicio potrivire nouă pe această pagină. Încarcă mai multe sau explorează alt artist.", "recRefresh": "Actualizează sugestiile", "artistList": "Artiști independenți", "recTracks": "Piese recomandate"}, "it": {"explore": "Esplora", "spotlight": "Artist Spotlight", "recommendations": "Per te", "popularArtists": "Popolari della settimana", "newArtists": "Iscritti di recente", "spotlightHint": "Scopri artisti indipendenti su Jamendo. Selezioni Sapira, senza promozioni a pagamento.", "recommendHint": "Suggerimenti dai preferiti locali. Non raccogliamo la cronologia di ascolto.", "recGenre": "In base ai generi preferiti", "recArtist": "In base agli artisti preferiti", "recGeneral": "Selezione popolare generica — salva i preferiti per personalizzare", "recNoMatch": "Nessuna nuova corrispondenza in questa pagina. Carica altro o esplora un altro artista.", "recRefresh": "Aggiorna suggerimenti", "artistList": "Artisti indipendenti", "recTracks": "Brani consigliati"}};
  for(const lang of Object.keys(exploreCopy)) Object.assign(i18n[lang],exploreCopy[lang]);

  const t = (key) =>
    (i18n[core.getLanguage?.()] || i18n.ro)[key] || i18n.ro[key] || key;

  const tagLabel = (tag) =>
    (i18n[core.getLanguage?.()] || i18n.ro).tags?.[tag] ||
    i18n.ro.tags[tag] ||
    tag;

  function decodeHtml(str) {
    if (!str || !str.includes("&")) return str || "";
    const el = document.createElement("textarea");
    el.innerHTML = str;
    return el.value;
  }

  function formatDuration(sec) {
    const total = Number(sec) || 0;
    if (total <= 0) return "";
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }

  // Doar linkuri către creativecommons.org (datele vin din API, deci le validăm)
  function parseLicense(rawUrl) {
    const url = String(rawUrl || "").replace(/^http:/i, "https:");
    if (!/^https:\/\/(www\.)?creativecommons\.org\//i.test(url)) return null;
    const match = url.match(/\/licenses\/([a-z-]+)\//i);
    return { url, type: match ? match[1].toUpperCase() : "" };
  }

  function loadPrefs() {
    try {
      const raw =
        typeof sapiraStorage !== "undefined"
          ? sapiraStorage.getItem(PREF_KEY)
          : localStorage.getItem(PREF_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        enabled: parsed?.enabled !== false,
      };
    } catch {
      return { enabled: true };
    }
  }

  let prefs = loadPrefs();
  let isOpen = false;
  const LAYOUT_KEY = prefix + ".layout.v1";
  function loadLayout() {
    try {
      const raw = typeof sapiraStorage !== "undefined" ? sapiraStorage.getItem(LAYOUT_KEY) : localStorage.getItem(LAYOUT_KEY);
      const value = JSON.parse(raw || "{}");
      return {search: value?.search === true, mix: value?.mix === true};
    } catch { return {search:false,mix:false}; }
  }
  const layout = loadLayout();
  function persistLayout() {
    try {
      const raw = JSON.stringify(layout);
      if (typeof sapiraStorage !== "undefined") sapiraStorage.setItem(LAYOUT_KEY,raw);
      else localStorage.setItem(LAYOUT_KEY,raw);
    } catch { /* Optional local UI preference. */ }
  }

  function savePrefs(next) {
    prefs = {
      enabled: next.enabled === true,
    };
    try {
      const serialized = JSON.stringify(desktop ? { ...prefs, clientId: savedClientId } : prefs);
      if (typeof sapiraStorage !== "undefined") {
        sapiraStorage.setItem(PREF_KEY, serialized);
      } else {
        localStorage.setItem(PREF_KEY, serialized);
      }
    } catch {
      core.showToast?.(t("networkError"), "error");
    }
    syncUI();
  }

  function createEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const PANEL_CSS = `
#jamendo-panel .jm-favorite[aria-pressed="true"] {color:var(--accent);border-color:var(--accent);}
#jamendo-panel .jm-favorite[aria-pressed="true"] svg {fill:currentColor;}
#jamendo-panel .jm-collection-heading {display:grid;gap:3px;}
#jamendo-panel .jm-collection-heading .jm-hint {margin:0;}
#jamendo-panel .jm-collection-form {display:flex;flex-wrap:wrap;gap:8px;align-items:center;}
#jamendo-panel .jm-collection-form input {flex:1 1 140px;min-width:0;min-height:40px;padding:8px 12px;border:1px solid var(--border-2);border-radius:12px;background:var(--surface-2);color:var(--text);font:inherit;}
#jamendo-panel .jm-collection-dialog {width:min(440px,calc(100vw - 32px));max-height:80vh;overflow:auto;padding:20px;border:1px solid var(--border-2);border-radius:18px;background:var(--surface-1);color:var(--text);box-shadow:0 12px 60px #0006;}
#jamendo-panel .jm-collection-dialog[open] {display:grid;gap:12px;}
#jamendo-panel .jm-collection-dialog h3 {margin:0;}
#jamendo-panel .jm-collection-dialog::backdrop {background:#0008;}
#jamendo-panel .jm-collection-choices {display:grid;gap:6px;max-height:35vh;overflow:auto;}
#jamendo-panel .jm-collection-choices button {white-space:normal;overflow-wrap:anywhere;}
@media(max-width:680px){#jamendo-panel .jm-row .jm-actions {display:grid;grid-template-columns:repeat(2,34px);gap:4px;}#jamendo-panel .jm-row .jm-actions .jm-iconbtn {width:34px;height:34px;}#jamendo-panel .jm-row .jm-actions .jm-iconbtn-accent {display:none;}#jamendo-panel .jm-collection-open {flex:1 1 100%;}}

/* Discovery compact layout — 1.2 */
#jamendo-panel .jm-discovery-toolbar {display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0;min-width:0;}
#jamendo-panel .jm-disclosure.jm-btn {display:flex;align-items:center;justify-content:flex-start;gap:8px;min-height:38px;min-width:0;padding:0 12px;border-radius:12px;background:var(--surface-2);color:var(--text-dim);font-size:.82rem;}
#jamendo-panel .jm-disclosure[aria-expanded="true"] {border-color:rgba(var(--accent-rgb),.55);color:var(--accent);background:rgba(var(--accent-rgb),.09);}
#jamendo-panel .jm-disclosure .jm-chevron {margin-left:auto;transition:transform .18s ease;flex:none;}
#jamendo-panel .jm-disclosure[aria-expanded="true"] .jm-chevron {transform:rotate(180deg);}
#jamendo-panel .jm-search-controls,#jamendo-panel .jm-mix-content {display:grid;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0;flex-shrink:0;}
#jamendo-panel .jm-search-controls > * {min-width:0;}
#jamendo-panel .jm-search-controls {padding:2px 0 10px;border-bottom:1px solid var(--border-2);}
#jamendo-panel .jm-mix-content {gap:6px;}
#jamendo-panel .jm-mix-actions {padding-bottom:4px;}
#jamendo-panel .jm-foot .jm-direct-notice {margin:5px 0 0;}
#jamendo-panel .jm-topbar,#jamendo-panel .jm-head,#jamendo-panel .jm-foot {flex-shrink:0;}
#jamendo-panel .jm-tags {margin-inline:0;padding-inline:0;}
@media (max-width:680px) {
  #jamendo-panel .jm-disclosure.jm-btn {flex:1 1 130px;min-height:42px;}
  #jamendo-panel .jm-search-controls .jm-tags {margin-inline:0;padding-inline:0 3px;}
}
@media (prefers-reduced-motion:reduce) {#jamendo-panel .jm-disclosure .jm-chevron {transition:none;}}

#jamendo-panel .jm-mixes {display:grid;gap:8px;flex-shrink:0;min-width:0;}
#jamendo-panel .jm-mixes[hidden],#jamendo-panel .jm-mix-actions[hidden] {display:none!important;}
#jamendo-panel .jm-mix-heading {margin:0;font-size:1rem;font-weight:650;}
#jamendo-panel .jm-mix-strip {display:flex;gap:8px;overflow-x:auto;padding:3px 3px 7px;scrollbar-width:thin;scroll-snap-type:x proximity;}
#jamendo-panel .jm-mix-card {flex:0 0 124px;min-height:84px;display:grid;gap:4px;align-content:center;text-align:left;padding:10px 12px;border:1px solid var(--border-2);border-radius:14px;background:linear-gradient(145deg,color-mix(in srgb,var(--mix-color) 35%,transparent),transparent),var(--surface-2);color:var(--text);font:inherit;cursor:pointer;scroll-snap-align:start;}
#jamendo-panel .jm-mix-card[aria-pressed="true"] {border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);}
#jamendo-panel .jm-mix-card:hover {border-color:var(--accent);}
#jamendo-panel .jm-mix-card:focus-visible {outline:2px solid var(--accent);outline-offset:2px;}
#jamendo-panel .jm-mix-symbol {font-size:1.35rem;line-height:1;color:var(--text);}
#jamendo-panel .jm-mix-name {font-size:.85rem;font-weight:650;}
#jamendo-panel .jm-mix-desc {font-size:.68rem;color:var(--text-dim);line-height:1.3;}
#jamendo-panel .jm-mix-actions {display:flex;flex-wrap:wrap;align-items:center;gap:8px;}
#jamendo-panel .jm-mix-actions .jm-hint {flex:1 1 100%;margin:0;}
@media(max-width:680px){#jamendo-panel .jm-mix-card {flex-basis:116px;min-height:80px;}}

#jamendo-panel [hidden] {display:none!important;}
#jamendo-panel .jm-scope {display:grid;gap:12px;flex-shrink:0;}
#jamendo-panel .jm-scope-hero {display:flex;align-items:center;gap:16px;padding:16px;border:1px solid var(--border-2);border-radius:var(--radius-xl);background:linear-gradient(125deg,rgba(var(--accent-rgb),.12),transparent 75%),var(--surface-2);min-width:0;}
#jamendo-panel .jm-scope-image {display:grid;place-items:center;flex:none;width:clamp(64px,18vw,108px);aspect-ratio:1;border-radius:var(--radius-md);overflow:hidden;background:var(--surface-3);color:var(--text-faint);}
#jamendo-panel .jm-scope-image img {width:100%;height:100%;object-fit:cover;}
#jamendo-panel .jm-scope-copy {min-width:0;display:grid;gap:6px;}
#jamendo-panel .jm-scope-title {font-size:clamp(1.2rem,4vw,2rem);line-height:1.15;margin:0;overflow-wrap:anywhere;}
#jamendo-panel .jm-scope-tabs {display:flex;flex-wrap:wrap;gap:8px;}
#jamendo-panel .jm-scope-back {justify-self:start;}
#jamendo-panel .jm-entity-button {font:inherit;color:inherit;background:none;border:0;padding:0;text-align:left;cursor:pointer;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:underline;text-underline-offset:3px;}
#jamendo-panel .jm-entity-button:hover {color:var(--accent);}
#jamendo-panel .jm-entity-button:focus-visible {outline:2px solid var(--accent);outline-offset:2px;}
#jamendo-panel .jm-album-card {display:flex;align-items:center;gap:12px;min-width:0;padding:12px;border:1px solid var(--border-2);border-radius:var(--radius-md);background:var(--surface-2);}
#jamendo-panel .jm-album-card .jm-scope-image {width:64px;}
#jamendo-panel .jm-album-card .jm-meta {flex:1;}
#jamendo-panel .jm-album-card .jm-entity-button {color:var(--text);font-weight:600;}
#jamendo-panel .jm-album-card .jm-entity-button:hover {color:var(--accent);}
#jamendo-panel .jm-scope .jm-original {white-space:normal;}

#jamendo-panel {
  --jm-pad: clamp(14px, 3vw, 26px);
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: clamp(12px, 2.2vw, 18px);
  padding: var(--jm-pad);
  max-height: calc(100vh - 9.5rem);
  max-height: min(calc(100dvh - 9.5rem), 52rem);
  overflow: hidden;
  text-align: left;
  color: var(--text);
  font-family: var(--font-body);
  position: relative;
  isolation: isolate;
  background: var(--surface-1);
  border: 1px solid var(--border-2);
  border-radius: var(--radius-xl);
  box-shadow:
    0 24px 80px rgba(0, 0, 0, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
#jamendo-panel::before {
  content: "";
  position: absolute;
  inset: 0 0 auto 0;
  height: min(100%, 340px);
  border-radius: inherit;
  background: radial-gradient(
    90% 100% at 100% 0%,
    rgba(var(--accent-rgb), 0.1),
    transparent 70%
  );
  pointer-events: none;
  z-index: -1;
}
#jamendo-panel[hidden] {
  display: none !important;
}
#jamendo-panel .jm-ico {
  display: inline-grid;
  place-items: center;
  line-height: 0;
}

/* Antet */
#jamendo-panel .jm-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
#jamendo-panel .jm-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
#jamendo-panel .jm-brand {
  min-width: 0;
  display: grid;
  gap: 2px;
}
#jamendo-panel .jm-eyebrow {
  font-size: 0.68rem;
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--accent);
}
#jamendo-panel .jm-title {
  margin: 0;
  font: 400 clamp(2rem, 5vw, 2.8rem) / 1 var(--font-display);
  letter-spacing: -0.01em;
  color: var(--text);
}
#jamendo-panel .jm-subtitle {
  margin: 0.4rem 0 0;
  max-width: 46ch;
  font-size: 0.88rem;
  color: var(--text-dim);
}
#jamendo-panel .jm-head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
#jamendo-panel .jm-back {
  min-height: 40px;
  padding: 0 16px 0 10px;
  gap: 4px;
  font-size: 0.85rem;
  background: transparent;
  color: var(--text-dim);
}
#jamendo-panel .jm-back:hover {
  background: rgba(var(--accent-rgb), 0.08);
}

/* Comutator On/Off */
#jamendo-panel .jm-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  cursor: pointer;
  user-select: none;
  font-size: 0.8rem;
  color: var(--text-dim);
}
#jamendo-panel .jm-switch input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  opacity: 0;
  pointer-events: none;
}
#jamendo-panel .jm-switch-ui {
  position: relative;
  flex: none;
  width: 40px;
  height: 24px;
  border-radius: 99px;
  background: var(--surface-3);
  border: 1px solid var(--border-3);
  transition:
    background 0.2s var(--ease-out),
    border-color 0.2s var(--ease-out);
}
#jamendo-panel .jm-switch-ui::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--text-dim);
  transition:
    transform 0.22s var(--ease-spring),
    background 0.2s var(--ease-out);
}
#jamendo-panel .jm-switch input:checked + .jm-switch-ui {
  background: var(--accent);
  border-color: var(--accent);
}
#jamendo-panel .jm-switch input:checked + .jm-switch-ui::after {
  transform: translateX(16px);
  background: var(--bg);
}
#jamendo-panel .jm-switch input:checked ~ .jm-switch-text {
  color: var(--text);
}
#jamendo-panel .jm-switch input:focus-visible + .jm-switch-ui {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

/* Butoane */
#jamendo-panel .jm-iconbtn {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  min-height: 0;
  padding: 0;
  border-radius: 50%;
  border: 1px solid var(--border-2);
  background: transparent;
  color: var(--text-dim);
  transition:
    color 0.18s var(--ease-out),
    border-color 0.18s var(--ease-out),
    background 0.18s var(--ease-out),
    transform 0.12s var(--ease-out);
}
#jamendo-panel .jm-iconbtn:hover,
#jamendo-panel .jm-iconbtn.is-active {
  color: var(--accent);
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.08);
}
#jamendo-panel .jm-iconbtn:active {
  transform: scale(0.94);
}
#jamendo-panel .jm-iconbtn-accent {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--bg);
}
#jamendo-panel .jm-iconbtn-accent:hover {
  color: var(--bg);
  background: var(--accent);
  filter: brightness(1.08);
}
#jamendo-panel .jm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 20px;
  border-radius: 99px;
  border: 1px solid var(--border-2);
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
  font-size: 0.9rem;
  font-weight: 500;
  white-space: nowrap;
  transition:
    color 0.18s var(--ease-out),
    border-color 0.18s var(--ease-out),
    filter 0.18s var(--ease-out),
    transform 0.12s var(--ease-out);
}
#jamendo-panel .jm-btn:hover {
  color: var(--accent);
  border-color: var(--accent);
}
#jamendo-panel .jm-btn:active {
  transform: scale(0.98);
}
#jamendo-panel .jm-btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--bg);
  font-weight: 600;
}
#jamendo-panel .jm-btn-primary:hover {
  color: var(--bg);
  filter: brightness(1.07);
}
#jamendo-panel .jm-btn:disabled,
#jamendo-panel .jm-chip:disabled {
  opacity: 0.45;
  cursor: default;
  pointer-events: none;
}
#jamendo-panel .jm-link {
  color: var(--accent);
  font-size: 0.85rem;
  text-decoration: underline;
  text-underline-offset: 3px;
}
#jamendo-panel :is(.jm-btn, .jm-iconbtn, .jm-chip):focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

/* Setări (Client ID) */
#jamendo-panel .jm-settings {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  padding: 14px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}
#jamendo-panel .jm-field-label {
  font-size: 0.7rem;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-dim);
}
#jamendo-panel .jm-client-row {
  min-width: 0;
  display: flex;
  gap: 8px;
}
#jamendo-panel .jm-client-row input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 0 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-2);
  background: var(--surface-1);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 1rem;
  transition:
    border-color 0.18s var(--ease-out),
    box-shadow 0.18s var(--ease-out);
}
#jamendo-panel .jm-client-row input:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.6);
  box-shadow: 0 0 0 4px rgba(var(--accent-rgb), 0.14);
}
#jamendo-panel .jm-client-row input::placeholder,
#jamendo-panel .jm-search input::placeholder {
  color: var(--text-faint);
  font-family: var(--font-body);
}
#jamendo-panel .jm-hint {
  margin: 0;
  font-size: 0.8rem;
  color: var(--text-dim);
}
#jamendo-panel .jm-hint .jm-link {
  font-size: inherit;
}

/* Căutare */
#jamendo-panel .jm-search {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  padding: 4px 4px 4px 16px;
  background: var(--surface-2);
  border: 1px solid var(--border-2);
  border-radius: 99px;
  transition:
    border-color 0.18s var(--ease-out),
    box-shadow 0.18s var(--ease-out);
}
#jamendo-panel .jm-search:focus-within {
  border-color: rgba(var(--accent-rgb), 0.6);
  box-shadow: 0 0 0 4px rgba(var(--accent-rgb), 0.14);
}
#jamendo-panel .jm-search-ico {
  color: var(--text-faint);
}
#jamendo-panel .jm-search input {
  flex: 1;
  min-width: 0;
  height: 44px;
  margin: 0;
  padding: 0 4px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  outline: none;
  color: var(--text);
  font: inherit;
  font-size: 1rem;
  -webkit-appearance: none;
  appearance: none;
}
#jamendo-panel .jm-search input::-webkit-search-cancel-button,
#jamendo-panel .jm-search input::-webkit-search-decoration {
  -webkit-appearance: none;
  display: none;
}
#jamendo-panel .jm-search input:disabled {
  opacity: 0.55;
}
#jamendo-panel .jm-clear {
  width: 32px;
  height: 32px;
  border-color: transparent;
}

/* Genuri rapide */
#jamendo-panel .jm-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
#jamendo-panel .jm-chip {
  flex: none;
  min-height: 34px;
  padding: 0 14px;
  border-radius: 99px;
  border: 1px solid var(--border-2);
  background: transparent;
  color: var(--text-dim);
  font: inherit;
  font-size: 0.82rem;
  transition:
    color 0.18s var(--ease-out),
    border-color 0.18s var(--ease-out),
    background 0.18s var(--ease-out);
}
#jamendo-panel .jm-chip:hover {
  color: var(--text);
  border-color: var(--border-3);
}
#jamendo-panel .jm-chip[aria-pressed="true"] {
  color: var(--accent);
  border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.14);
}

#jamendo-panel .jm-discovery-filters {display:flex;gap:8px;flex-wrap:wrap;}
#jamendo-panel :is(.jm-discovery-filters,.jm-tags,.jm-search,.jm-scope)[hidden] {display:none!important;}
#jamendo-panel .jm-filter {flex:1;min-width:120px;padding:8px 12px;border:1px solid var(--border-2);border-radius:12px;background:var(--surface-1);color:var(--text);font:inherit;font-size:.82rem;}
#jamendo-panel .jm-direct-notice {margin:0;color:var(--text-dim);font-size:.72rem;line-height:1.4;}
#jamendo-panel .jm-original {color:var(--text-dim);font-size:.72rem;line-height:1.5;text-decoration:underline;text-underline-offset:2px;justify-self:start;}
#jamendo-panel .jm-original:hover {color:var(--accent);}
/* Corp: scroll intern doar pe desktop */
#jamendo-panel .jm-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-inline: calc(-1 * var(--jm-pad));
  padding-inline: var(--jm-pad);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--border-3) transparent;
}
#jamendo-panel .jm-listlabel {
  margin: 0;
  font-size: 0.7rem;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-faint);
}
#jamendo-panel .jm-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  gap: 6px 14px;
  align-content: start;
}

/* Rând piesă */
#jamendo-panel .jm-row {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 12px;
  padding: 8px 10px 8px 8px;
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  cursor: pointer;
  outline: none;
  transition:
    background 0.18s var(--ease-out),
    border-color 0.18s var(--ease-out),
    box-shadow 0.18s var(--ease-out);
}
#jamendo-panel .jm-row:focus-visible {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.18);
}
#jamendo-panel .jm-row.is-playing {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.28);
}
#jamendo-panel .jm-row.is-skeleton {
  grid-template-columns: auto minmax(0, 1fr);
  cursor: default;
  pointer-events: none;
}
@media (hover: hover) {
  #jamendo-panel .jm-row:hover {
    background: var(--surface-2);
    border-color: var(--border);
  }
  #jamendo-panel .jm-row.is-playing:hover {
    background: rgba(var(--accent-rgb), 0.12);
    border-color: rgba(var(--accent-rgb), 0.35);
  }
  #jamendo-panel .jm-row:hover .jm-cover-play {
    opacity: 1;
  }
}
#jamendo-panel .jm-row:focus-visible .jm-cover-play {
  opacity: 1;
}

#jamendo-panel .jm-cover {
  position: relative;
  flex: none;
  width: 52px;
  height: 52px;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--surface-3);
  border: 1px solid var(--border);
  color: var(--text-faint);
}
#jamendo-panel .jm-cover-art {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}
#jamendo-panel .jm-cover-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
#jamendo-panel .jm-cover-play {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(4, 5, 10, 0.6);
  color: var(--text);
  opacity: 0;
  transition: opacity 0.16s var(--ease-out);
}
#jamendo-panel .jm-row.is-playing .jm-cover-play {
  display: none;
}

/* Indicator "se redă" (animat doar când body.is-playing) */
#jamendo-panel .jm-eq {
  position: absolute;
  inset: 0;
  display: none;
  align-items: flex-end;
  justify-content: center;
  gap: 3px;
  padding-bottom: 16px;
  background: rgba(4, 5, 10, 0.55);
}
#jamendo-panel .jm-row.is-playing .jm-eq {
  display: flex;
}
#jamendo-panel .jm-eq i {
  display: block;
  width: 3px;
  height: 20px;
  border-radius: 2px;
  background: var(--accent);
  transform-origin: bottom;
  transform: scaleY(0.4);
  animation: jm-eq 0.9s ease-in-out infinite;
  animation-play-state: paused;
}
#jamendo-panel .jm-eq i:nth-child(2) {
  animation-delay: -0.3s;
}
#jamendo-panel .jm-eq i:nth-child(3) {
  animation-delay: -0.6s;
}
body.is-playing #jamendo-panel .jm-row.is-playing .jm-eq i {
  animation-play-state: running;
}
@keyframes jm-eq {
  0%,
  100% {
    transform: scaleY(0.3);
  }
  50% {
    transform: scaleY(1);
  }
}

#jamendo-panel .jm-meta {
  min-width: 0;
  display: grid;
  gap: 3px;
}
#jamendo-panel .jm-name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 0.95rem;
  font-weight: 500;
  line-height: 1.25;
  color: var(--text);
}
#jamendo-panel .jm-row.is-playing .jm-name {
  color: var(--accent);
}
#jamendo-panel .jm-sub {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 0.8rem;
  color: var(--text-dim);
}
#jamendo-panel .jm-artist {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
#jamendo-panel .jm-cc {
  flex: none;
  padding: 1px 7px;
  border-radius: 99px;
  border: 1px solid var(--border-2);
  font-size: 0.64rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  line-height: 1.6;
  color: var(--text-faint);
  text-decoration: none;
  transition:
    color 0.18s var(--ease-out),
    border-color 0.18s var(--ease-out);
}
#jamendo-panel .jm-cc:hover {
  color: var(--accent);
  border-color: var(--accent);
}
#jamendo-panel .jm-dur {
  font-size: 0.78rem;
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}
#jamendo-panel .jm-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
#jamendo-panel .jm-actions .jm-iconbtn {
  width: 38px;
  height: 38px;
}

/* Skeleton */
#jamendo-panel .jm-skel {
  display: block;
  border-radius: var(--radius-sm);
  background: linear-gradient(
    90deg,
    var(--surface-2) 25%,
    var(--surface-3) 50%,
    var(--surface-2) 75%
  );
  background-size: 200% 100%;
  animation: jm-shimmer 1.4s linear infinite;
}
#jamendo-panel .jm-skel-cover {
  width: 52px;
  height: 52px;
}
#jamendo-panel .jm-skel-line {
  width: 70%;
  height: 12px;
  margin: 4px 0;
}
#jamendo-panel .jm-skel-line.is-short {
  width: 40%;
}
@keyframes jm-shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}

/* Stări: oprit / fără Client ID / fără rezultate / eroare */
#jamendo-panel .jm-state {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: clamp(28px, 6vw, 56px) 16px;
  text-align: center;
}
#jamendo-panel .jm-state-ico {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  color: var(--accent);
}
#jamendo-panel .jm-state-title {
  margin: 6px 0 0;
  font: 400 1.6rem / 1.1 var(--font-display);
  color: var(--text);
}
#jamendo-panel .jm-state-text {
  margin: 0;
  max-width: 40ch;
  font-size: 0.9rem;
  color: var(--text-dim);
}
#jamendo-panel .jm-state-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 8px;
}

#jamendo-panel .jm-more {
  align-self: center;
  min-width: 200px;
  margin: 6px 0 4px;
}

/* Subsol: atribuire Jamendo */
#jamendo-panel .jm-foot {
  padding-top: 12px;
  border-top: 1px solid var(--border);
  font-size: 0.74rem;
  color: var(--text-faint);
}
#jamendo-panel .jm-foot .jm-link {
  font-size: inherit;
  color: var(--text-dim);
}
#jamendo-panel .jm-foot .jm-link:hover {
  color: var(--accent);
}

@media (pointer: coarse) {
  #jamendo-panel .jm-chip {
    min-height: 38px;
  }
  #jamendo-panel .jm-actions .jm-iconbtn {
    width: 42px;
    height: 42px;
  }
}

/* Mobil: fără scroll imbricat, genurile se derulează orizontal */
@media (max-width: 680px) {
  #jamendo-panel {
    max-height: none;
    overflow: visible;
    border-radius: var(--radius-lg);
  }
  #jamendo-panel .jm-topbar {
    position: sticky;
    top: env(safe-area-inset-top, 0px);
    z-index: 6;
    margin: calc(-1 * var(--jm-pad)) calc(-1 * var(--jm-pad)) 0;
    padding: 10px var(--jm-pad);
    background: var(--surface-1);
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    border-bottom: 1px solid var(--border);
  }
  #jamendo-panel .jm-body {
    flex: none;
    margin-inline: 0;
    padding-inline: 0;
    overflow: visible;
  }
  #jamendo-panel .jm-tags {
    flex-wrap: nowrap;
    margin-inline: calc(-1 * var(--jm-pad));
    padding-inline: var(--jm-pad);
    overflow-x: auto;
    scrollbar-width: none;
  }
  #jamendo-panel .jm-tags::-webkit-scrollbar {
    display: none;
  }
  #jamendo-panel .jm-list {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 520px) {
  #jamendo-panel .jm-name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    white-space: normal;
  }
  #jamendo-panel .jm-switch-text,
  #jamendo-panel .jm-dur,
  #jamendo-panel .jm-cc-type {
    display: none;
  }
  #jamendo-panel .jm-row {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  #jamendo-panel .jm-row.is-skeleton {
    grid-template-columns: auto minmax(0, 1fr);
  }
}

/* Telefon: atingerea rândului sau a copertei redă; rămâne doar butonul „în coadă" */
@media (hover: none) and (max-width: 560px) {
  #jamendo-panel .jm-actions .jm-iconbtn-accent {
    display: none;
  }
  #jamendo-panel .jm-cover-play {
    opacity: 1;
    background: rgba(4, 5, 10, 0.4);
  }
}

@media (prefers-reduced-motion: reduce) {
  #jamendo-panel *,
  #jamendo-panel *::before,
  #jamendo-panel *::after {
    animation: none !important;
    transition: none !important;
  }
  #jamendo-panel .jm-eq i {
    transform: scaleY(0.6);
  }
}
/* Liquid Glass Discovery 1.0 — presentation only, theme-aware. */
#jamendo-panel {
  --jm-pad: clamp(12px, 2.2vw, 22px);
  --jm-glass: color-mix(in srgb, var(--surface-2) 85%, transparent);
  --jm-edge: color-mix(in srgb, var(--border-2) 80%, var(--text) 20%);
  container-type: inline-size;
  gap: 10px;
  border-radius: 22px;
  border-color: var(--jm-edge);
  background: linear-gradient(145deg, rgba(var(--accent-rgb), .075), transparent 37%), var(--surface-1);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.09), 0 14px 40px #0003;
}
#jamendo-panel::before {height: 190px; background:radial-gradient(ellipse at 85% 0%,rgba(var(--accent-rgb),.14),transparent 72%);}
#jamendo-panel [hidden] {display:none!important;}
#jamendo-panel .jm-topbar {gap:8px;}
#jamendo-panel .jm-back {min-height:34px;padding:0 10px;}
#jamendo-panel .jm-head {gap:4px;}
#jamendo-panel .jm-brand {gap:3px;}
#jamendo-panel .jm-eyebrow {font-size:.64rem;letter-spacing:.13em;}
#jamendo-panel .jm-title {font-size:clamp(1.7rem,3.8vw,2.4rem);line-height:1.04;}
#jamendo-panel .jm-subtitle {font-size:.78rem;margin:0;max-width:none;}
#jamendo-panel .jm-discovery-toolbar {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;}
#jamendo-panel .jm-disclosure.jm-btn {min-height:39px;border-radius:11px;padding:0 10px;gap:6px;background:var(--jm-glass);border-color:var(--border-2);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);white-space:normal;text-align:left;line-height:1.2;}
#jamendo-panel .jm-disclosure.jm-btn > .jm-ico {flex:none;}
#jamendo-panel .jm-disclosure[aria-expanded=true] {background:rgba(var(--accent-rgb),.12);border-color:rgba(var(--accent-rgb),.48);}
#jamendo-panel .jm-collection-open {color:var(--accent);}
#jamendo-panel .jm-search-controls,#jamendo-panel .jm-mix-content {padding:10px;border:1px solid var(--border-2);border-radius:14px;background:var(--jm-glass);gap:8px;}
#jamendo-panel .jm-search {min-height:44px;padding:3px 3px 3px 12px;border-radius:12px;background:var(--surface-1);}
#jamendo-panel .jm-search input {height:36px;font-size:.88rem;}
#jamendo-panel .jm-search .jm-btn {min-height:34px;padding:0 12px;border-radius:9px;font-size:.8rem;}
#jamendo-panel .jm-chip {border-radius:9px;min-height:30px;font-size:.76rem;}
#jamendo-panel .jm-filter {min-width:0;min-height:36px;border-radius:10px;}
#jamendo-panel .jm-body {gap:9px;}
#jamendo-panel .jm-listlabel {padding:5px 2px 2px;font-size:.68rem;letter-spacing:.09em;color:var(--text-dim);}
/* Use the actual available panel width, not the viewport width. */
#jamendo-panel .jm-list {grid-template-columns:minmax(0,1fr);gap:4px;}
#jamendo-panel .jm-row {grid-template-columns:auto minmax(0,1fr) auto auto;gap:10px;padding:7px 8px;border-radius:12px;border-color:var(--border);background:color-mix(in srgb,var(--surface-2) 48%,transparent);min-width:0;}
#jamendo-panel .jm-row.is-skeleton {grid-template-columns:auto minmax(0,1fr);}
#jamendo-panel .jm-row.is-playing {border-color:rgba(var(--accent-rgb),.5);background:rgba(var(--accent-rgb),.11);box-shadow:inset 3px 0 0 var(--accent);}
#jamendo-panel .jm-cover {width:48px;height:48px;border-radius:9px;box-shadow:0 3px 9px #0003;}
#jamendo-panel .jm-meta {gap:2px;}
#jamendo-panel .jm-name {font-size:.92rem;font-weight:600;}
#jamendo-panel .jm-sub {gap:5px;font-size:.76rem;}
#jamendo-panel .jm-entity-button {text-decoration:none;}
#jamendo-panel .jm-entity-button:hover,#jamendo-panel .jm-entity-button:focus-visible {text-decoration:underline;}
#jamendo-panel .jm-original {color:var(--text-dim);font-size:.68rem;line-height:1.35;}
#jamendo-panel .jm-cc {font-size:.61rem;padding:0 5px;color:var(--text-dim);}
#jamendo-panel .jm-actions {display:flex;gap:5px;}
#jamendo-panel .jm-actions .jm-iconbtn {width:34px;height:34px;border-radius:10px;background:var(--jm-glass);}
#jamendo-panel .jm-actions .jm-iconbtn-accent {background:var(--accent);color:var(--bg);}
#jamendo-panel .jm-actions .jm-iconbtn:disabled {opacity:.4;cursor:default;}
#jamendo-panel .jm-mix-strip {gap:7px;padding:3px 2px 6px;}
#jamendo-panel .jm-mix-card {position:relative;overflow:hidden;flex-basis:138px;min-height:86px;border-radius:13px;border-color:color-mix(in srgb,var(--mix-color) 45%,var(--border-2));background:radial-gradient(ellipse at 95% 0%,color-mix(in srgb,var(--mix-color) 45%,transparent),transparent 75%),var(--surface-2);box-shadow:inset 0 1px 0 #ffffff12;}
#jamendo-panel .jm-mix-card::after {content:"";position:absolute;inset:auto -12px -25px auto;width:76px;height:76px;border:1px solid #ffffff15;border-radius:50%;box-shadow:0 0 0 8px #ffffff08,0 0 0 17px #ffffff06;pointer-events:none;}
#jamendo-panel .jm-mix-card > span {position:relative;z-index:1;}
#jamendo-panel .jm-mix-symbol {color:var(--text);}
#jamendo-panel .jm-scope-hero,#jamendo-panel .jm-album-card,#jamendo-panel .jm-collection-heading {border-radius:14px;border:1px solid var(--border-2);background:linear-gradient(135deg,rgba(var(--accent-rgb),.09),transparent),var(--surface-2);padding:12px;}
#jamendo-panel .jm-scope {gap:8px;}
#jamendo-panel .jm-scope-image {border-radius:11px;}
#jamendo-panel .jm-scope-title {font-size:clamp(1.15rem,3vw,1.65rem);}
#jamendo-panel .jm-scope-tabs {gap:5px;}
#jamendo-panel .jm-scope-tabs .jm-btn {min-height:36px;padding:0 12px;border-radius:10px;font-size:.8rem;white-space:normal;}
#jamendo-panel .jm-collection-dialog {border-radius:20px;box-shadow:inset 0 1px 0 #ffffff18,0 16px 70px #0007;}
#jamendo-panel .jm-foot {font-size:.69rem;padding-top:7px;line-height:1.35;}
#jamendo-panel .jm-foot .jm-direct-notice {font-size:.66rem;margin-top:3px;}
@supports (backdrop-filter:blur(10px)) {
  #jamendo-panel .jm-collection-dialog::backdrop {backdrop-filter:blur(6px);}
}
@container (min-width: 1030px) {
  #jamendo-panel .jm-list {grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 10px;}
}
@container (max-width: 520px) {
  #jamendo-panel .jm-row {grid-template-columns:auto minmax(0,1fr) auto;gap:7px;padding:6px;}
  #jamendo-panel .jm-row.is-skeleton {grid-template-columns:auto minmax(0,1fr);}
  #jamendo-panel .jm-cover {width:43px;height:43px;}
  #jamendo-panel .jm-dur {display:none;}
  #jamendo-panel .jm-row .jm-actions {display:grid;grid-template-columns:repeat(2,34px);gap:3px;}
  #jamendo-panel .jm-row .jm-actions .jm-iconbtn-accent {display:none;}
  #jamendo-panel .jm-cover-play {opacity:1;background:#0004;}
  #jamendo-panel .jm-name {font-size:.86rem;}
  #jamendo-panel .jm-sub {font-size:.7rem;}
  #jamendo-panel .jm-cc-type {display:none;}
  #jamendo-panel .jm-disclosure.jm-btn {font-size:.73rem;padding:6px;gap:4px;min-height:44px;}
  #jamendo-panel .jm-disclosure .jm-chevron {width:12px;}
  #jamendo-panel .jm-disclosure.jm-btn > span:not(.jm-ico) {min-width:0;overflow-wrap:anywhere;}
}
@container (max-width: 320px) {
  #jamendo-panel .jm-discovery-toolbar {grid-template-columns:repeat(2,minmax(0,1fr));}
  #jamendo-panel .jm-collection-open {grid-column:1/-1;}
}
@media (max-width:680px) {
  #jamendo-panel .jm-topbar {background:var(--surface-1);border-radius:20px 20px 0 0;padding-block:7px;}
}
@media (pointer:coarse) {
  #jamendo-panel .jm-chip {min-height:38px;}
  #jamendo-panel .jm-actions .jm-iconbtn {min-height:36px;min-width:36px;}
  @container (max-width:520px) {#jamendo-panel .jm-row .jm-actions {grid-template-columns:repeat(2,36px);}}
}

/* Mini Player 1.0 — one shared transport, never an additional audio source. */
#jamendo-panel .jm-mini {flex:0 0 auto;min-width:0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:8px 10px;border:1px solid rgba(var(--accent-rgb),.35);border-radius:14px;background:linear-gradient(125deg,rgba(var(--accent-rgb),.12),transparent 65%),var(--surface-1);box-shadow:0 5px 18px #0003,inset 0 1px 0 #ffffff12;}
#jamendo-panel .jm-mini-info {display:flex;align-items:center;gap:9px;min-width:0;}
#jamendo-panel .jm-mini-art {width:42px;height:42px;flex:none;border-radius:8px;display:grid;place-items:center;overflow:hidden;background:var(--surface-3);color:var(--text-dim);}
#jamendo-panel .jm-mini-art img {width:100%;height:100%;object-fit:cover;}
#jamendo-panel .jm-mini-copy {display:grid;gap:2px;min-width:0;}
#jamendo-panel .jm-mini-title,#jamendo-panel .jm-mini-artist {overflow:hidden;white-space:nowrap;text-overflow:ellipsis;line-height:1.25;}
#jamendo-panel .jm-mini-title {font-size:.87rem;font-weight:650;color:var(--text);}
#jamendo-panel .jm-mini-artist {font-size:.72rem;color:var(--text-dim);}
#jamendo-panel .jm-mini-controls {display:flex;gap:4px;align-items:center;}
#jamendo-panel .jm-mini .jm-iconbtn {width:34px;height:34px;border-radius:10px;flex:none;}
#jamendo-panel .jm-mini .jm-iconbtn-accent {width:39px;height:39px;}
#jamendo-panel .jm-mini .jm-iconbtn:disabled {opacity:.35;cursor:default;}
#jamendo-panel .jm-mini-timeline {grid-column:1/-1;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px;align-items:center;font-size:.67rem;color:var(--text-dim);font-variant-numeric:tabular-nums;}
#jamendo-panel .jm-mini-seek {width:100%;min-width:0;margin:0;height:22px;accent-color:var(--accent);cursor:pointer;}
#jamendo-panel .jm-mini-seek:disabled {cursor:default;opacity:.5;}
#jamendo-panel .jm-mini-state {grid-column:1/-1;color:var(--text-dim);font-size:.68rem;line-height:1.3;}
#jamendo-panel .jm-mini-source {font-size:.66rem;color:var(--accent);justify-self:start;white-space:nowrap;}
@container (max-width:390px) {#jamendo-panel .jm-mini {padding:7px;gap:3px 6px;}#jamendo-panel .jm-mini-art {width:34px;height:34px;}#jamendo-panel .jm-mini-info {gap:5px;}#jamendo-panel .jm-mini .jm-iconbtn {width:30px;height:34px;}#jamendo-panel .jm-mini .jm-iconbtn-accent {width:36px;}#jamendo-panel .jm-mini-controls {gap:2px;}}
@media (max-width:680px) {#jamendo-panel .jm-mini {position:sticky;bottom:calc(8px + env(safe-area-inset-bottom,0px));z-index:5;}}
@media (pointer:coarse) {#jamendo-panel .jm-mini .jm-iconbtn {min-height:44px;min-width:36px;}}

`;

  function injectStyles() {
    if (document.getElementById("jm-style")) return;
    const style = document.createElement("style");
    style.id = "jm-style";
    style.textContent = PANEL_CSS + `
#jamendo-panel .jm-discovery-toolbar {grid-template-columns:repeat(4,minmax(0,1fr));}
#jamendo-panel .jm-explore-open {color:var(--accent);}
#jamendo-panel .jm-explore-head {display:grid;gap:4px;padding:8px 0 2px;}
#jamendo-panel .jm-explore-reason {margin:0;color:var(--text-dim);font-size:.77rem;line-height:1.35;overflow-wrap:anywhere;}
#jamendo-panel .jm-explore-artist .jm-meta {min-width:0;}
#jamendo-panel .jm-explore-artist .jm-entity-button {overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;}
@container (max-width:560px) {#jamendo-panel .jm-discovery-toolbar {grid-template-columns:repeat(2,minmax(0,1fr));}#jamendo-panel .jm-collection-open {grid-column:auto;}}

#jamendo-panel .jm-discovery-toolbar {grid-template-columns:repeat(5,minmax(0,1fr));}
#jamendo-panel .jm-listening-tools {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:12px;min-width:0;}
#jamendo-panel .jm-listening-tools[hidden],#jamendo-panel .jm-listening-tools [hidden]{display:none!important;}
#jamendo-panel .jm-listen-card{min-width:0;display:grid;align-content:start;gap:8px;padding:12px;border:1px solid var(--border-2);background:var(--surface-1);border-radius:var(--radius-md);}
#jamendo-panel .jm-listen-opt{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.8rem;}
#jamendo-panel .jm-listen-opt input{accent-color:var(--accent);}
#jamendo-panel .jm-listen-actions{display:flex;gap:6px;flex-wrap:wrap;}
#jamendo-panel .jm-listen-stats{display:grid;gap:6px;min-width:0;}
#jamendo-panel .jm-listen-stats h4{font-size:.8rem;margin:5px 0 0;}
#jamendo-panel .jm-listen-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;}
#jamendo-panel .jm-listen-metric{display:grid;gap:4px;padding:8px;border-radius:10px;background:var(--surface-2);}
#jamendo-panel .jm-listen-metric small,#jamendo-panel .jm-listen-day small{font-size:.7rem;color:var(--text-dim);}
#jamendo-panel .jm-listen-metric strong{font-size:.9rem;overflow-wrap:anywhere;}
#jamendo-panel .jm-listen-chart{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;}
#jamendo-panel .jm-listen-day{display:grid;gap:3px;text-align:center;min-width:0;}
#jamendo-panel .jm-listen-bar{height:42px;border-radius:6px;background:var(--surface-2);display:flex;align-items:end;overflow:hidden;}
#jamendo-panel .jm-listen-bar i{display:block;width:100%;background:var(--accent);border-radius:5px;}
#jamendo-panel .jm-listen-rank{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:.8rem;}
#jamendo-panel .jm-listen-rank span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
#jamendo-panel .jm-listen-rank small{white-space:nowrap;color:var(--text-dim);}
@container (max-width:760px){#jamendo-panel .jm-discovery-toolbar{grid-template-columns:repeat(2,minmax(0,1fr));}#jamendo-panel .jm-discovery-toolbar > :last-child{grid-column:1/-1;}#jamendo-panel .jm-listening-tools{grid-template-columns:1fr;}}
`;
    style.textContent += `
/* Music Studio 1.0 */
#jamendo-panel .jm-studio-nav{display:flex;gap:6px;flex-wrap:wrap;flex:0 0 auto;align-items:center}
#jamendo-panel .jm-studio-nav .jm-btn{flex:1 1 105px;min-height:40px;font-size:.8rem;white-space:normal;line-height:1.2}
#jamendo-panel .jm-studio-nav [aria-pressed=true]{color:var(--accent);border-color:var(--accent);background:rgba(var(--accent-rgb),.12)}
#jamendo-panel .jm-home{display:grid;gap:12px;min-width:0}
#jamendo-panel .jm-home-hero{position:relative;overflow:hidden;isolation:isolate;display:grid;justify-items:start;gap:10px;padding:clamp(16px,4vw,32px);border:1px solid var(--border-2);border-radius:18px;background:linear-gradient(125deg,rgba(var(--accent-rgb),.24),transparent 82%),var(--surface-2)}
#jamendo-panel .jm-home-hero:after{content:'';position:absolute;z-index:-1;width:245px;height:245px;right:-75px;top:-60px;transform:rotate(-25deg);border-radius:50%;background:repeating-radial-gradient(ellipse at center,transparent 0 12px,rgba(var(--accent-rgb),.28) 13px 14px,transparent 15px 19px);pointer-events:none}
#jamendo-panel .jm-home-hero h3{margin:0;font:500 clamp(1.7rem,5vw,2.7rem)/1.08 Georgia,serif;max-width:16ch;color:var(--text)}
#jamendo-panel .jm-home-hero p{margin:0;max-width:34ch;font-size:.82rem;color:var(--text-dim)}
#jamendo-panel .jm-home-section{margin:0;font-size:.9rem;font-weight:650}
#jamendo-panel .jm-home-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;min-width:0}
#jamendo-panel .jm-home-card{display:grid;gap:5px;text-align:left;align-content:start;min-width:0;min-height:90px;padding:11px;border:1px solid var(--border-2);border-radius:13px;background:linear-gradient(140deg,rgba(var(--accent-rgb),.12),transparent 80%),var(--surface-1);color:var(--text);font:inherit;cursor:pointer;white-space:normal;overflow-wrap:anywhere;box-shadow:inset 0 1px 0 #ffffff0d}
#jamendo-panel .jm-home-card:hover,#jamendo-panel .jm-home-card:focus-visible{border-color:var(--accent)}
#jamendo-panel .jm-home-card strong{font-size:.84rem;line-height:1.2}
#jamendo-panel .jm-home-card small{font-size:.7rem;line-height:1.3;color:var(--text-dim)}
#jamendo-panel .jm-home-card .jm-home-symbol{font-size:1.35rem;color:var(--accent);line-height:1}
#jamendo-panel .jm-studio-form{display:grid;gap:10px;padding:12px;border:1px solid var(--border-2);border-radius:15px;background:var(--surface-1);min-width:0}
#jamendo-panel .jm-studio-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
#jamendo-panel .jm-studio-form label{display:grid;gap:5px;font-size:.78rem;color:var(--text-dim);min-width:0}
#jamendo-panel .jm-studio-form :is(select,input){width:100%;min-width:0}
#jamendo-panel .jm-studio-actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
#jamendo-panel .jm-studio-save{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#jamendo-panel .jm-studio-save input{flex:1 1 140px;min-width:0;padding:9px 10px;border:1px solid var(--border-2);border-radius:10px;background:var(--surface-2);color:var(--text);font:inherit}
#jamendo-panel .jm-immersive-launch{flex:none}
#jamendo-panel .jm-immersive{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(760px,100%);max-width:100%;max-height:100vh;max-height:100dvh;overflow:auto;overscroll-behavior:contain;border:1px solid var(--border-2);border-radius:20px;padding:clamp(12px,3vw,26px);background:radial-gradient(ellipse at 50% 25%,rgba(var(--accent-rgb),.18),transparent 60%),var(--surface-1);color:var(--text);box-shadow:0 20px 70px #0007}
#jamendo-panel .jm-immersive[open]{display:flex;flex-direction:column;align-items:center;gap:10px}
#jamendo-panel .jm-immersive::backdrop{background:#000c;backdrop-filter:blur(8px)}
#jamendo-panel .jm-immersive:fullscreen{width:100%;max-width:none;height:100%;max-height:none;border:0;border-radius:0;justify-content:center}
#jamendo-panel .jm-immersive-top{display:flex;width:100%;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap}
#jamendo-panel .jm-immersive-top .jm-btn{min-height:40px}
#jamendo-panel .jm-immersive-art{position:relative;flex:none;width:min(56vw,34vh,270px);aspect-ratio:1;display:grid;place-items:center;isolation:isolate}
#jamendo-panel .jm-immersive-art:before,#jamendo-panel .jm-immersive-art:after{content:'';position:absolute;inset:4%;border:1px solid rgba(var(--accent-rgb),.24);border-radius:50%;pointer-events:none}
#jamendo-panel .jm-immersive-art:after{inset:10%;border-color:rgba(var(--accent-rgb),.15)}
#jamendo-panel .jm-immersive-cover{width:54%;height:54%;border-radius:50%;overflow:hidden;display:grid;place-items:center;position:relative;z-index:2;background:var(--surface-3);color:var(--accent);box-shadow:0 0 30px rgba(var(--accent-rgb),.24)}
#jamendo-panel .jm-immersive-cover img{width:100%;height:100%;object-fit:cover}
#jamendo-panel .jm-immersive-waves{position:absolute;inset:0;pointer-events:none}
#jamendo-panel .jm-immersive-waves i{position:absolute;left:calc(50% - 1px);top:50%;width:2px;height:16%;transform-origin:50% 0;transform:rotate(var(--angle)) translateY(178%) scaleY(var(--wave));background:var(--accent);opacity:.65;border-radius:2px;animation:jm-ambient-wave var(--speed) ease-in-out infinite alternate;animation-delay:var(--delay);animation-play-state:paused}
#jamendo-panel .jm-immersive[data-playing=true] .jm-immersive-waves i{animation-play-state:running}
#jamendo-panel .jm-immersive[data-playing=false] .jm-immersive-waves i{animation:none;transform:rotate(var(--angle)) translateY(178%) scaleY(.18)}
@keyframes jm-ambient-wave{from{transform:rotate(var(--angle)) translateY(178%) scaleY(.18);opacity:.35}to{transform:rotate(var(--angle)) translateY(178%) scaleY(var(--wave));opacity:.85}}
#jamendo-panel .jm-immersive-title{font:500 clamp(1.45rem,4vw,2.35rem)/1.15 Georgia,serif;margin:0;text-align:center;overflow-wrap:anywhere;max-width:100%}
#jamendo-panel .jm-immersive-artist{margin:0;color:var(--text-dim);text-align:center;overflow-wrap:anywhere}
#jamendo-panel .jm-immersive-timeline{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;width:min(100%,500px);font-size:.76rem;font-variant-numeric:tabular-nums}
#jamendo-panel .jm-immersive-timeline input{width:100%;min-width:0;accent-color:var(--accent)}
#jamendo-panel .jm-immersive-controls{display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap}
#jamendo-panel .jm-immersive-controls .jm-iconbtn{width:46px;height:46px;border-radius:15px}
#jamendo-panel .jm-immersive-controls .jm-iconbtn-accent{width:56px;height:56px;border-radius:18px}
#jamendo-panel .jm-immersive-links{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;font-size:.75rem}
#jamendo-panel .jm-immersive-links a{color:var(--accent)}
#jamendo-panel .jm-immersive-status{font-size:.78rem;text-align:center;color:var(--text-dim);margin:0}
#jamendo-panel .jm-immersive[data-autohide=true] .jm-immersive-chrome{opacity:0;pointer-events:none}
#jamendo-panel .jm-immersive[data-autohide=true] .jm-immersive-chrome:focus-within{opacity:1;pointer-events:auto}
#jamendo-panel .jm-immersive-chrome{transition:opacity .25s ease}
@media(prefers-reduced-motion:reduce){#jamendo-panel .jm-immersive-waves i{animation:none!important}#jamendo-panel .jm-immersive-chrome{transition:none}}
@container (min-width:650px){#jamendo-panel .jm-home-hero{grid-template-columns:minmax(0,1fr) auto;gap:6px 16px;padding:18px 22px}#jamendo-panel .jm-home-hero h3{grid-column:1;max-width:100%;font-size:clamp(1.7rem,3vw,2.2rem)}#jamendo-panel .jm-home-hero p{grid-column:1;max-width:60ch}#jamendo-panel .jm-home-hero>.jm-btn{grid-column:2;grid-row:1/4;align-self:center;white-space:normal;max-width:180px}#jamendo-panel .jm-home-card{min-height:77px;padding:9px 11px}}
@container (max-width:480px){#jamendo-panel .jm-home-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#jamendo-panel .jm-studio-fields{grid-template-columns:1fr 1fr}#jamendo-panel .jm-studio-fields label:last-child{grid-column:1/-1}}
@media(max-width:480px){#jamendo-panel .jm-home-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#jamendo-panel .jm-studio-fields{grid-template-columns:1fr 1fr}#jamendo-panel .jm-studio-fields label:last-child{grid-column:1/-1}#jamendo-panel .jm-immersive{border-radius:0}#jamendo-panel .jm-immersive-art{width:min(65vw,32vh,230px)}#jamendo-panel .jm-immersive-controls{gap:7px}}

`;
    document.head.append(style);
  }
  injectStyles();

  // Iconițe inline (stringuri statice, fără date externe)
  const ICONS = {
    expand: '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    pause: '<path d="M9 5v14M15 5v14" stroke-width="3"/>',
    previous: '<path d="M6 5v14M19 6l-10 6 10 6z"/>',
    next: '<path d="M18 5v14M5 6l10 6-10 6z"/>',
    retry: '<path d="M20 7v5h-5M20 12a8 8 0 1 0-2 5"/>',
    heart: '<path d="M20.8 8.6c0 3.4-4.1 6.7-8.8 10.4-4.7-3.7-8.8-7-8.8-10.4a4.8 4.8 0 0 1 8.8-2.5 4.8 4.8 0 0 1 8.8 2.5Z"/>',
    playlist: '<path d="M4 6h13M4 11h13M4 16h7M17 14v7M13.5 17.5h7"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    sliders:
      '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    play: '<path d="M8 5.6v12.8a1 1 0 0 0 1.52.85l10.4-6.4a1 1 0 0 0 0-1.7L9.52 4.75A1 1 0 0 0 8 5.6Z" fill="currentColor" stroke="none"/>',
    queue: '<path d="M4 6h11M4 12h7M4 18h7M17 13v6M14 16h6"/>',
    note: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
    power: '<path d="M12 3v8"/><path d="M6.3 7.2a8 8 0 1 0 11.4 0"/>',
    empty: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8.5 11h5"/>',
  };

  function icon(name, size = 18) {
    const span = createEl("span", "jm-ico");
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">${ICONS[name] || ""}</svg>`;
    return span;
  }

  // A. Tab în bara de sus a playerului simplificat (#s-modes: Muzică | Radio | Jamendo)
  const simpleModes = document.querySelector("#simple .sh-modes");
  const simpleRadioBtn = document.getElementById("s-radio");
  let simpleJamendoTab = null;

  if (simpleModes) {
    simpleJamendoTab = document.createElement("button");
    simpleJamendoTab.type = "button";
    simpleJamendoTab.id = "s-jamendo";
    simpleJamendoTab.setAttribute("aria-pressed", "false");
    simpleJamendoTab.textContent = t("tabLabel");
    if (simpleRadioBtn) {
      simpleRadioBtn.after(simpleJamendoTab);
    } else {
      simpleModes.append(simpleJamendoTab);
    }
  }

  // B. Buton în coada playerului complet (lângă #btn-radio)
  const fullRadioBtn = document.getElementById("btn-radio");
  let fullJamendoBtn = null;
  if (fullRadioBtn?.parentNode) {
    fullJamendoBtn = createEl("button", "secondary jamendo-queue-btn");
    fullJamendoBtn.type = "button";
    fullJamendoBtn.id = "btn-jamendo-tab";
    fullJamendoBtn.textContent = t("tabLabel");
    fullRadioBtn.after(fullJamendoBtn);
  }

  // C. Panou integrat în workspace (fără dialog peste ecran)
  const panel = createEl("section", "jm-panel");
  panel.id = "jamendo-panel";
  panel.setAttribute("aria-label", "Jamendo");
  panel.hidden = true;

  // — Antet: înapoi la player + comutator + setări, apoi titlul
  const headEl = createEl("header", "jm-head");
  const topBar = createEl("div", "jm-topbar");

  const backBtn = createEl("button", "jm-btn jm-back");
  backBtn.type = "button";
  const backLabel = createEl("span");
  backBtn.append(icon("back", 18), backLabel);

  const headActions = createEl("div", "jm-head-actions");
  const switchLabel = createEl("label", "jm-switch");
  const enableInput = document.createElement("input");
  enableInput.type = "checkbox";
  enableInput.id = "jamendo-enabled";
  enableInput.setAttribute("role", "switch");
  enableInput.checked = prefs.enabled;
  const switchUi = createEl("span", "jm-switch-ui");
  switchUi.setAttribute("aria-hidden", "true");
  const enableText = createEl("span", "jm-switch-text");
  switchLabel.append(enableInput, switchUi, enableText);

  headActions.append(switchLabel);
  topBar.append(backBtn, headActions);

  const brandEl = createEl("div", "jm-brand");
  const eyebrowEl = createEl("span", "jm-eyebrow");
  const titleEl = createEl("h2", "jm-title");
  const subEl = createEl("p", "jm-subtitle");
  brandEl.append(eyebrowEl, titleEl, subEl);
  headEl.append(brandEl);

  // — Căutare
  const searchForm = createEl("form", "jm-search");
  searchForm.setAttribute("role", "search");
  const searchIco = icon("search", 18);
  searchIco.classList.add("jm-search-ico");
  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.id = "jamendo-search-input";
  searchInput.autocomplete = "off";
  searchInput.enterKeyHint = "search";
  const clearBtn = createEl("button", "jm-iconbtn jm-clear");
  clearBtn.type = "button";
  clearBtn.hidden = true;
  clearBtn.append(icon("close", 16));
  const searchBtn = createEl("button", "jm-btn jm-btn-primary");
  searchBtn.type = "submit";
  searchForm.append(searchIco, searchInput, clearBtn, searchBtn);

  // — Genuri rapide
  const tagsEl = createEl("div", "jm-tags");
  tagsEl.setAttribute("role", "group");
  const chipEls = ["", ...TAGS].map((tag) => {
    const chip = createEl("button", "jm-chip");
    chip.type = "button";
    chip.dataset.tag = tag;
    chip.setAttribute("aria-pressed", "false");
    tagsEl.append(chip);
    return chip;
  });

  const filtersEl = createEl("div", "jm-discovery-filters");
  const sortSelect = createEl("select", "jm-filter");
  const vocalSelect = createEl("select", "jm-filter");
  function setOptions(select, options) {
    const previous = select.value;
    select.replaceChildren(...options.map(([value, key]) => {
      const option = createEl("option", "", t(key));
      option.value = value;
      return option;
    }));
    if (options.some(([value]) => value === previous)) select.value = previous;
  }
  filtersEl.append(sortSelect, vocalSelect);
  const discoveryToolbar = createEl("div", "jm-discovery-toolbar");
  function disclosure(iconName, target) {
    const button = createEl("button", "jm-btn jm-disclosure");
    button.type = "button";
    button.setAttribute("aria-controls",target);
    const label = createEl("span");
    const chevron = icon("chevron",16); chevron.classList.add("jm-chevron");
    button.append(icon(iconName,16),label,chevron);
    return {button,label};
  }
  const searchToggle = disclosure("search","jm-search-controls");
  const mixToggle = disclosure("note","jm-mix-content");
  const collectionOpen=createEl('button','jm-btn jm-disclosure jm-collection-open');collectionOpen.type='button';
  const collectionLabel=createEl('span');collectionOpen.append(icon('heart',16),collectionLabel);collectionOpen.addEventListener('click',openCollection);
  const exploreOpen=createEl('button','jm-btn jm-disclosure jm-explore-open');exploreOpen.type='button';
  const exploreLabel=createEl('span');exploreOpen.append(icon('compass',16),exploreLabel);exploreOpen.addEventListener('click',openExplore);
  discoveryToolbar.append(searchToggle.button,mixToggle.button,collectionOpen,exploreOpen);
  const searchControls = createEl("section","jm-search-controls");
  searchControls.id = "jm-search-controls";
  searchControls.append(searchForm,tagsEl,filtersEl);

  // — Corp: stări / listă / paginare
  const bodyEl = createEl("div", "jm-body");
  const stateEl = createEl("div", "jm-state");
  stateEl.setAttribute("role", "status");
  stateEl.hidden = true;
  const labelEl = createEl("p", "jm-listlabel");
  labelEl.setAttribute("aria-live", "polite");
  labelEl.hidden = true;
  const listEl = createEl("div", "jm-list");
  listEl.setAttribute("role", "list");
  const moreBtn = createEl("button", "jm-btn jm-more");
  moreBtn.type = "button";
  moreBtn.hidden = true;
  const scopeEl = createEl("section", "jm-scope");
  scopeEl.hidden = true;
  const mixEl = createEl("section", "jm-mixes");
  const mixHeading = createEl("h3", "jm-mix-heading"); mixHeading.id="jm-mix-heading";
  mixEl.setAttribute("aria-labelledby",mixHeading.id);
  const mixHint = createEl("p", "jm-hint"); mixHint.style.margin="0";
  const mixStrip = createEl("div", "jm-mix-strip");
  const mixCards = MIXES.map(mix => {
    const card = createEl("button","jm-mix-card"); card.type="button";
    card.dataset.mix=mix.id; card.style.setProperty("--mix-color",mix.color);
    const symbol=createEl("span","jm-mix-symbol",mix.icon);symbol.setAttribute("aria-hidden","true");
    const name=createEl("span","jm-mix-name"), desc=createEl("span","jm-mix-desc");
    card.append(symbol,name,desc);mixStrip.append(card);
    card.addEventListener("click",()=>{if(view.mix!==mix.id) runSearch({mix:mix.id});});
    return {mix,card,name,desc};
  });
  const mixActions=createEl("div","jm-mix-actions");
  const mixExit=createEl("button","jm-btn");mixExit.type="button";
  const mixQueue=createEl("button","jm-btn jm-btn-primary");mixQueue.type="button";
  const mixLimit=createEl("p","jm-hint");
  const mixContent = createEl("div","jm-mix-content"); mixContent.id="jm-mix-content";
  mixContent.append(mixHeading,mixHint,mixStrip);
  mixActions.append(mixExit,mixQueue,mixLimit);mixEl.append(mixContent,mixActions);
  mixEl.removeAttribute("aria-labelledby");
  mixExit.addEventListener("click",()=>runSearch({query:"",tag:""}));
  mixQueue.addEventListener("click",enqueueMix);
  bodyEl.append(searchControls, scopeEl, mixEl, stateEl, labelEl, listEl, moreBtn);

  const footEl = createEl("footer", "jm-foot");

  panel.append(topBar, headEl, discoveryToolbar, bodyEl, footEl);
  // Keep the search and mix toggles independent of result rendering and API requests.
  for (const [key,control] of [["search",searchToggle],["mix",mixToggle]]) {
    control.button.addEventListener("click",()=>{
      layout[key] = !layout[key];
      persistLayout();
      renderDiscoveryLayout();
      if (layout[key]) {
        if (key === "search") bodyEl.scrollTop = 0;
        else mixEl.scrollIntoView({block:"nearest",inline:"nearest"});
      }
    });
  }

  // Mini Player uses the existing Direct Playback 2.0 transport and queue.
  const miniCopy = {
    en:{miniPlayer:"Jamendo mini player",miniPlay:"Play",miniPause:"Pause",miniPrev:"Previous track",miniNext:"Next track",miniSeek:"Playback position",miniLoading:"Loading audio…",miniError:"Playback interrupted. Retry.",miniRetry:"Retry playback",miniSource:"On Jamendo"},
    ro:{miniPlayer:"Mini player Jamendo",miniPlay:"Redă",miniPause:"Pauză",miniPrev:"Piesa anterioară",miniNext:"Piesa următoare",miniSeek:"Poziție de redare",miniLoading:"Se încarcă muzica…",miniError:"Redare întreruptă. Reîncearcă.",miniRetry:"Reîncearcă redarea",miniSource:"Pe Jamendo"},
    it:{miniPlayer:"Mini player Jamendo",miniPlay:"Riproduci",miniPause:"Pausa",miniPrev:"Brano precedente",miniNext:"Brano successivo",miniSeek:"Posizione di riproduzione",miniLoading:"Caricamento audio…",miniError:"Riproduzione interrotta. Riprova.",miniRetry:"Riprova la riproduzione",miniSource:"Su Jamendo"}
  };
  for (const lang of Object.keys(miniCopy)) Object.assign(i18n[lang],miniCopy[lang]);
  const mini = createEl("section","jm-mini"); mini.hidden=true;
  const miniInfo=createEl("div","jm-mini-info"), miniArt=createEl("div","jm-mini-art"), miniCopyEl=createEl("div","jm-mini-copy");
  const miniTitle=createEl("span","jm-mini-title"), miniArtist=createEl("span","jm-mini-artist"), miniSource=createEl("a","jm-mini-source");
  miniSource.target="_blank";miniSource.rel="noopener noreferrer";
  miniCopyEl.append(miniTitle,miniArtist,miniSource);miniInfo.append(miniArt,miniCopyEl);
  const miniControls=createEl("div","jm-mini-controls");
  function miniButton(symbol,accent,action) {
    const b=createEl("button","jm-iconbtn"+(accent?" jm-iconbtn-accent":""));b.type="button";b.append(icon(symbol,18));b.addEventListener("click",action);return b;
  }
  const miniPrev=miniButton("previous",false,()=>core.byId?.("previous")?.click());
  const miniToggle=miniButton("play",true,()=>{const el=miniTransport();if(!el)return;if(el.paused||el.ended||el.error)core.startPlayback?.();else core.pausePlayback?.();queueMiniUpdate();});
  const miniNext=miniButton("next",false,()=>core.byId?.("next")?.click());
  miniControls.append(miniPrev,miniToggle,miniNext);
  const miniTimeline=createEl("div","jm-mini-timeline"),miniTime=createEl("span"),miniDuration=createEl("span"),miniSeek=createEl("input","jm-mini-seek");
  miniSeek.type="range";miniSeek.min="0";miniSeek.max="1000";miniSeek.step="1";miniSeek.value="0";miniSeek.disabled=true;
  miniTimeline.append(miniTime,miniSeek,miniDuration);
  const miniState=createEl("span","jm-mini-state");miniState.hidden=true;miniState.setAttribute("role","status");
  mini.append(miniInfo,miniControls,miniTimeline,miniState);panel.insertBefore(mini,footEl);
  let miniFile=null, miniFrame=0, miniDragging=false, miniGlyph="play";
  function currentJamendo(){const f=core.getFiles?.()?.[core.getCurrent?.()];return f?._remoteAudio && officialStream(f._streamUrl) ? f : null;}
  function miniTransport(){return currentJamendo() ? core.getPlaybackElement?.() : null;}
  function miniClock(n){return Number.isFinite(n)&&n>=0 ? `${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,"0")}` : "–:––";}
  function miniLabel(el,key){const value=t(key);el.setAttribute("aria-label",value);el.title=value;}
  function updateMini(){
    miniLabel(immersiveLaunch,"immersive");updateImmersive();
    const file=currentJamendo(),el=miniTransport();
    mini.hidden=!(isOpen&&file&&el);
    if(mini.hidden){miniFile=null;miniDragging=false;return;}
    if(file!==miniFile){
      miniFile=file;miniDragging=false;miniTitle.textContent=file._streamTitle||file.name||"Jamendo";miniArtist.textContent=file._streamArtist||"Jamendo";
      miniArt.replaceChildren(icon("note",22));const url=officialStream(file._streamImage);
      if(url){const img=createEl("img");img.alt="";img.decoding="async";img.referrerPolicy="no-referrer";img.addEventListener("error",()=>{if(miniFile===file&&miniArt.contains(img))miniArt.replaceChildren(icon("note",22));},{once:true});miniArt.replaceChildren(img);img.src=url;}
      const link=trackLink({id:file._jamendoId});miniSource.hidden=!link;if(link)miniSource.href=link;else miniSource.removeAttribute("href");
    }
    mini.setAttribute("aria-label",t("miniPlayer"));miniSource.textContent=t("miniSource")+" ↗";
    miniLabel(miniPrev,"miniPrev");miniLabel(miniNext,"miniNext");miniLabel(miniSeek,"miniSeek");
    const stopped=el.paused||el.ended||!!el.error, glyph=el.error?"retry":stopped?"play":"pause";
    if(glyph!==miniGlyph){miniGlyph=glyph;miniToggle.replaceChildren(icon(glyph,19));}
    miniLabel(miniToggle,el.error?"miniRetry":stopped?"miniPlay":"miniPause");
    const prev=core.byId?.("previous"),next=core.byId?.("next");miniPrev.disabled=!prev||prev.disabled;miniNext.disabled=!next||next.disabled;
    const duration=Number.isFinite(el.duration)&&el.duration>0?el.duration:0;
    const estimate=Number(file._streamDuration)||0,time=Number(el.currentTime)||0;
    miniSeek.disabled=!duration||!!el.error||!el.seekable?.length;
    if(!miniDragging){miniSeek.value=String(duration?Math.round(Math.max(0,Math.min(1,time/duration))*1000):0);miniTime.textContent=miniClock(time);}
    miniDuration.textContent=miniClock(duration||estimate||NaN);
    miniSeek.setAttribute("aria-valuetext",`${miniTime.textContent} / ${miniDuration.textContent}`);
    const message=el.error?t("miniError"):!el.paused&&el.readyState<3?t("miniLoading"):"";
    if(miniState.textContent!==message)miniState.textContent=message;miniState.hidden=!message;
  }
  function queueMiniUpdate(){if(miniFrame)return;miniFrame=requestAnimationFrame(()=>{miniFrame=0;updateMini();});}
  miniSeek.addEventListener("input",()=>{const el=miniTransport();if(!el||miniSeek.disabled)return;miniDragging=true;miniTime.textContent=miniClock(el.duration*Number(miniSeek.value)/1000);miniSeek.setAttribute("aria-valuetext",`${miniTime.textContent} / ${miniDuration.textContent}`);});
  miniSeek.addEventListener("change",()=>{const el=miniTransport();if(el&&currentJamendo()===miniFile&&!miniSeek.disabled&&Number.isFinite(el.duration)){try{el.currentTime=el.duration*Number(miniSeek.value)/1000;}catch{}}miniDragging=false;queueMiniUpdate();});
  for(const name of ["blur","pointercancel"])miniSeek.addEventListener(name,()=>{miniDragging=false;queueMiniUpdate();});
  // Direct 2.0 forwards native transport events to the main media event target.
  for(const name of ["loadstart","loadedmetadata","durationchange","progress","canplay","play","playing","pause","timeupdate","seeking","seeked","waiting","stalled","ended","error","emptied"]){core.media?.addEventListener?.(name,queueMiniUpdate);}
  for(const name of ["sapira:streamselect","sapira:playback-selection","sapira:queuechange","sapira:queue-state","sapira:lang"]){document.addEventListener(name,queueMiniUpdate);}

  // ─── Stare căutare ───
  const view = {
    query: "",
    tag: "",
    tracks: [],
    offset: 0,
    hasMore: false,
    status: "idle", // idle | loading | ready | empty | error
    errorKind: "network", // network | api
    controller: null,
    playingUrl: "",
    scope: {kind:"home"},
    mix: "",
    history: [],
  };

  // Personal Collection: local references only, never audio or API response caching.
  const COLLECTION_KEY = prefix + ".collection.v1";
  const normalizeIds = a => [...new Set((Array.isArray(a) ? a : []).map(entityId).filter(Boolean))].slice(0,1000);
  function readCollection() {
    try {
      const x = JSON.parse(localStorage.getItem(COLLECTION_KEY) || '{}');
      return {tracks:normalizeIds(x.tracks),artists:normalizeIds(x.artists),playlists:(Array.isArray(x.playlists)?x.playlists:[]).filter(p=>p && typeof p.id==='string' && typeof p.name==='string').slice(0,50).map(p=>({id:p.id,name:p.name.slice(0,80),tracks:normalizeIds(p.tracks)}))};
    } catch {return {tracks:[],artists:[],playlists:[]};}
  }
  let collection = readCollection();
  function saveCollection(change) {
    const next = JSON.parse(JSON.stringify(collection));
    change(next);
    try { localStorage.setItem(COLLECTION_KEY,JSON.stringify(next)); }
    catch { core.showToast?.(t('collectionError'),'error',3000); return false; }
    collection=next; return true;
  }
  function collectionButton(label,action,cls='jm-btn') {
    const b=createEl('button',cls,label); b.type='button'; b.addEventListener('click',e=>{e.stopPropagation();action(b);});return b;
  }
  function isCollection(){return view.scope?.kind==='collection';}
  function collectionIds(scope=view.scope) {
    if(scope?.mode==='artists') return collection.artists;
    if(scope?.mode==='playlist') return collection.playlists.find(p=>p.id===scope.playlistId)?.tracks || [];
    return collection.tracks;
  }
  function refreshCollection() {
    // Any saved navigation snapshot may reference a changed collection; refresh on return.
    for(const entry of view.history) if(entry.scope?.kind==='collection') entry.status='loading';
    if(isCollection()) runSearch();
  }
  function favoriteButton(kind,id,label) {
    const b=collectionButton('',()=>{
      const was=collection[kind].includes(id);
      if(!was && collection[kind].length>=1000){core.showToast?.(t('collectionLimit'),'info');return;}
      if(!saveCollection(c=>{c[kind]=was?c[kind].filter(x=>x!==id):[id,...c[kind]];}))return;
      update();
      // Update other buttons for the same ID without rebuilding search results.
      for(const other of panel.querySelectorAll('.jm-favorite')) if(other!==b && other.dataset.kind===kind && other.dataset.id===id) other._syncFavorite?.();
      if(isCollection() && (kind==='artists'?view.scope.mode==='artists':view.scope.mode==='tracks')) refreshCollection();
      else for(const entry of view.history) if(entry.scope?.kind==='collection') entry.status='loading';
    },'jm-iconbtn jm-favorite');
    b.dataset.kind=kind;b.dataset.id=id;b.append(icon('heart',17));
    function update(){const on=collection[kind].includes(id);b.setAttribute('aria-pressed',String(on));b.title=t(on?'unfavorite':'favorite')+': '+label;b.setAttribute('aria-label',b.title);}
    b._syncFavorite=update;update();return b;
  }
  function openCollection() {
    if(getGate()||isCollection())return;
    view.history.push(snapshot()); view.scope={kind:'collection',mode:'tracks'};bodyEl.scrollTop=0;runSearch();
  }
  function collectionMode(mode,playlistId='') {
    if(view.scope.mode===mode && (mode!=='playlist'||view.scope.playlistId===playlistId))return;
    view.scope={kind:'collection',mode,playlistId}; bodyEl.scrollTop=0;runSearch();
  }
  function createPlaylist(name,trackId='') {
    name=String(name||'').trim().slice(0,80);
    if(!name)return null;
    if(collection.playlists.length>=50){core.showToast?.(t('collectionLimit'),'info');return null;}
    const p={id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),name,tracks:trackId?[trackId]:[]};
    return saveCollection(c=>c.playlists.push(p))?p:null;
  }
  function openPlaylistPicker(track) {
    const id=entityId(track.id); if(!id)return;
    const dialog=createEl('dialog','jm-collection-dialog');
    dialog.setAttribute('aria-label',t('savePlaylist'));
    const heading=createEl('h3','',t('savePlaylist'));
    const title=createEl('p','jm-hint',decodeHtml(track.name||'Track'));
    const choices=createEl('div','jm-collection-choices');
    const form=createEl('form','jm-collection-form');
    const name=createEl('input');name.required=true;name.maxLength=80;name.placeholder=t('playlistName');name.setAttribute('aria-label',t('playlistName'));
    const submit=createEl('button','jm-btn jm-btn-primary',t('createPlaylist'));submit.type='submit';form.append(name,submit);
    for(const p of collection.playlists){
      const b=collectionButton(`${p.name} (${p.tracks.length})`,()=>{
        if(p.tracks.length>=1000){core.showToast?.(t('collectionLimit'),'info');return;}
        if(saveCollection(c=>c.playlists.find(x=>x.id===p.id).tracks.push(id))){dialog.close();core.showToast?.(t('playlistSaved'),'success');refreshCollection();}
      }); b.disabled=p.tracks.includes(id); choices.append(b);
    }
    form.addEventListener('submit',e=>{e.preventDefault();if(createPlaylist(name.value,id)){dialog.close();core.showToast?.(t('playlistSaved'),'success');refreshCollection();}});
    dialog.append(heading,title,choices,form,collectionButton(t('closeCollection'),()=>dialog.close()));
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});panel.append(dialog);dialog.showModal();
  }
  function openTextDialog({ label, action, value, maxLength, validate, onSave }) {
    const dialog = createEl("dialog", "jm-collection-dialog");
    const form = createEl("form", "jm-collection-form");
    const heading = createEl("h3", "", label);
    const input = createEl("input");
    input.value = value;
    input.maxLength = maxLength;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("aria-label", label);
    const save = createEl("button", "jm-btn jm-btn-primary", action);
    save.type = "submit";
    const cancel = collectionButton(t("immersiveClose"), () => dialog.close());
    form.append(input, save, cancel);
    dialog.setAttribute("aria-label", label);
    dialog.append(heading, form);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    const check = () => { save.disabled = !validate(input.value.trim()); };
    input.addEventListener("input", check);
    check();
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (!validate(value)) return;
      dialog.close();
      onSave(value);
    });
    panel.append(dialog);
    dialog.showModal();
    input.select();
  }

  function renamePlaylist(playlist) {
    openTextDialog({
      label: t("playlistName"),
      action: t("renamePlaylist"),
      value: playlist.name,
      maxLength: 80,
      validate: Boolean,
      onSave: (name) => {
        if (saveCollection((c) => {
          const item = c.playlists.find((p) => p.id === playlist.id);
          if (item) item.name = name;
        })) renderScope();
      },
    });
  }

  function renderCollectionScope() {
    const scope=view.scope;
    scopeEl.append(collectionButton('← '+t('backDiscovery'),scopeBack,'jm-btn jm-scope-back'));
    const head=createEl('div','jm-collection-heading');head.append(createEl('h3','jm-scope-title',t('collection')) ,createEl('p','jm-hint',t('localOnly')));scopeEl.append(head);
    const tabs=createEl('div','jm-scope-tabs');
    for(const [mode,key,count] of [['tracks','favoriteTracks',collection.tracks.length],['artists','favoriteArtists',collection.artists.length],['playlist','playlists',collection.playlists.length]]){
      const b=collectionButton(`${t(key)} (${count})`,()=>collectionMode(mode,mode==='playlist'?(collection.playlists[0]?.id||''):''),'jm-chip');b.setAttribute('aria-pressed',String(scope.mode===mode));tabs.append(b);
    }
    scopeEl.append(tabs);
    if(scope.mode==='playlist'){
      const form=createEl('form','jm-collection-form');const name=createEl('input');name.required=true;name.maxLength=80;name.placeholder=t('playlistName');name.setAttribute('aria-label',t('playlistName'));
      const add=createEl('button','jm-btn',t('createPlaylist'));add.type='submit';form.append(name,add);form.addEventListener('submit',e=>{e.preventDefault();const p=createPlaylist(name.value);if(p)collectionMode('playlist',p.id);});scopeEl.append(form);
      const picker=createEl('div','jm-scope-tabs');for(const p of collection.playlists){const b=collectionButton(`${p.name} (${p.tracks.length})`,()=>collectionMode('playlist',p.id),'jm-chip');b.setAttribute('aria-pressed',String(scope.playlistId===p.id));picker.append(b);}scopeEl.append(picker);
      const active=collection.playlists.find(p=>p.id===scope.playlistId);
      if(active){const tools=createEl('div','jm-scope-tabs');tools.append(collectionButton(t('renamePlaylist'),()=>{
        renamePlaylist(active);
      }),collectionButton(t('deletePlaylist'),()=>{if(window.confirm(t('deletePlaylist')+' — '+active.name+'?')&&saveCollection(c=>c.playlists=c.playlists.filter(p=>p.id!==active.id)))collectionMode('playlist',collection.playlists[0]?.id||'');}));scopeEl.append(tools);}
    }
    if(scope.mode!=='artists' && collectionIds().length){
      const add=collectionButton(t('queueLoaded'),()=>{
        const tracks=collectionCandidates();if(!tracks.length)return;
        try{core.addFiles(tracks.map(createJamendoItem).filter(Boolean));core.showToast?.(`${t('mixAdded')}: ${tracks.length}`,'success');}catch{core.showToast?.(t('mixFailed'),'error');}renderScope();
      },'jm-btn jm-btn-primary');add.disabled=view.status!=="ready"||!collectionCandidates().length;scopeEl.append(add);
    }
  }
  function collectionCandidates(){
    const files=core.getFiles?.()||[],urls=new Set(files.map(f=>f?._streamUrl)),ids=new Set(files.map(f=>String(f?._jamendoId||'')));const tracks=[];
    for(const x of view.tracks){const id=entityId(x.id),url=officialStream(x.audio);if(!url||!id||ids.has(id)||urls.has(url))continue;ids.add(id);urls.add(url);tracks.push(x);if(tracks.length>=PAGE_SIZE)break;}return tracks;
  }
  function buildFavoriteArtist(artist){
    const row=createEl('div','jm-album-card');row.setAttribute('role','listitem');const id=entityId(artist.id),name=decodeHtml(artist.name||`${t('unavailableItem')} #${id}`);const meta=createEl('div','jm-meta');
    if(!artist._missing)meta.append(entityButton(name,t('openArtist'),()=>openScope({kind:'artist',id,name,image:artist.image,date:artist.joindate,shareurl:artist.shareurl})));
    else meta.append(createEl('span','jm-name',name));
    meta.append(sourceAnchor(entityLink('artist',id,artist.shareurl),t('artistOriginal')));row.append(scopeImage(artist.image),meta,favoriteButton('artists',id,name));return row;
  }
  async function searchCollection(append,controller){
    const scope=view.scope,ids=collectionIds(scope).slice(append?view.offset:0,(append?view.offset:0)+PAGE_SIZE);
    if(!ids.length){view.hasMore=false;view.status=view.tracks.length?'ready':'empty';render();return;}
    const artists=scope.mode==='artists';
    const params=new URLSearchParams({client_id:CLIENT_ID,format:'json',id:ids.join(' '),limit:String(ids.length)});
    if(!artists){params.set('audioformat','mp32');params.set('imagesize','200');params.set('type','single albumtrack');}
    const response=await fetch(`${artists?'https://api.jamendo.com/v3.0/artists/':API_BASE}?${params}`,{signal:controller.signal,cache:'no-store'});
    if(!response.ok){const e=new Error('HTTP '+response.status);e.kind=response.status===429?'rate':response.status===401||response.status===403?'api':'network';throw e;}
    const data=await response.json();if(data?.headers?.status==='failed'){const e=new Error('API');e.kind='api';throw e;}
    if(controller!==view.controller||scope!==view.scope)return;
    const byId=new Map((Array.isArray(data.results)?data.results:[]).map(x=>[entityId(x.id),x]));
    const items=ids.map(id=>byId.get(id)||{id,name:`${t('unavailableItem')} #${id}`,_missing:true});
    view.tracks=append?[...view.tracks,...items]:items;view.offset+=ids.length;view.hasMore=view.offset<collectionIds(scope).length;view.status='ready';render();
  }

  // Explore: explicit, bounded live queries; no listening history or new persistent data.
  function isExplore(){return view.scope?.kind==='explore';}
  function openExplore(){
    if(getGate()||isExplore())return;
    view.history.push(snapshot());view.scope={kind:'explore',mode:'spotlight',sort:'popularity_week'};
    bodyEl.scrollTop=0;runSearch();
  }
  function exploreMode(mode,sort='popularity_week'){
    if(view.scope.mode===mode && (mode==='recommendations'||view.scope.sort===sort))return;
    view.scope={kind:'explore',mode,sort};bodyEl.scrollTop=0;runSearch();
  }
  function renderExploreScope(){
    const scope=view.scope;
    scopeEl.append(collectionButton('← '+t('backDiscovery'),scopeBack,'jm-btn jm-scope-back'));
    const tabs=createEl('div','jm-scope-tabs');
    for(const [mode,label] of [['spotlight','spotlight'],['recommendations','recommendations']]){
      const b=collectionButton(t(label),()=>exploreMode(mode),'jm-chip');b.setAttribute('aria-pressed',String(scope.mode===mode));tabs.append(b);
    }
    scopeEl.append(tabs);
    const head=createEl('div','jm-explore-head');head.append(createEl('h3','jm-scope-title',t(scope.mode==='spotlight'?'spotlight':'recommendations')),createEl('p','jm-explore-reason',t(scope.mode==='spotlight'?'spotlightHint':'recommendHint')));scopeEl.append(head);
    if(scope.mode==='spotlight'){
      const filters=createEl('div','jm-scope-tabs');
      for(const [sort,label] of [['popularity_week','popularArtists'],['joindate_desc','newArtists']]){
        const b=collectionButton(t(label),()=>exploreMode('spotlight',sort),'jm-chip');b.setAttribute('aria-pressed',String(scope.sort===sort));filters.append(b);
      }scopeEl.append(filters);
    }else{
      if(scope.seed){const reason=scope.seed.kind==='genre'?t('recGenre')+': '+tagLabel(scope.seed.tag):scope.seed.kind==='artist'?t('recArtist'):t('recGeneral');scopeEl.append(createEl('p','jm-explore-reason',reason));}
      const refresh=collectionButton(t('recRefresh'),()=>{delete scope.seed;runSearch();});refresh.disabled=Boolean(view.controller)&&view.status==='loading';scopeEl.append(refresh);
    }
  }
  async function exploreFetch(endpoint,params,controller){
    const response=await fetch(endpoint+'?'+params,{signal:controller.signal,cache:'no-store'});
    if(!response.ok){const e=new Error('HTTP '+response.status);e.kind=response.status===429?'rate':response.status===401||response.status===403?'api':'network';throw e;}
    const data=await response.json();if(data?.headers?.status==='failed'){const e=new Error('API');e.kind='api';throw e;}
    return Array.isArray(data?.results)?data.results:[];
  }
  async function recommendationSeed(controller){
    // Resolve only the most recent 12 saved track IDs, on explicit request.
    const ids=collection.tracks.slice(0,12),artists=[...collection.artists.slice(0,8)],genres=new Map();
    if(ids.length){
      const params=new URLSearchParams({client_id:CLIENT_ID,format:'json',id:ids.join(' '),limit:String(ids.length),include:'musicinfo'});
      const tracks=await exploreFetch(API_BASE,params,controller);
      for(const x of tracks){
        const id=entityId(x.artist_id);if(id&&!artists.includes(id))artists.push(id);
        const tags=x.musicinfo?.tags?.genres;
        for(const tag of new Set((Array.isArray(tags)?tags:[]).filter(v=>typeof v==='string').map(v=>v.toLowerCase()).filter(v=>TAGS.includes(v)))) genres.set(tag,(genres.get(tag)||0)+1);
      }
    }
    const best=[...genres].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];
    return best?{kind:'genre',tag:best[0]}:artists.length?{kind:'artist',ids:artists.slice(0,8)}:{kind:'general'};
  }
  async function searchExplore(append,controller){
    const scope=view.scope, spotlight=scope.mode==='spotlight';
    const params=new URLSearchParams({client_id:CLIENT_ID,format:'json',limit:String(PAGE_SIZE),offset:String(append?view.offset:0),order:spotlight?scope.sort:'popularity_week'});
    if(!spotlight){
      const seed=scope.seed||await recommendationSeed(controller);
      if(controller!==view.controller||scope!==view.scope)return;
      scope.seed=seed;
      params.set('audioformat','mp32');params.set('imagesize','200');params.set('type','single albumtrack');params.set('include','musicinfo');
      if(seed.kind==='genre'){params.set('tags',seed.tag);params.delete('order');params.set('boost','popularity_week');}
      if(seed.kind==='artist')params.set('artist_id',seed.ids.join(' '));
    }
    const results=await exploreFetch(spotlight?'https://api.jamendo.com/v3.0/artists/':API_BASE,params,controller);
    if(controller!==view.controller||scope!==view.scope)return;
    const known=new Set((append?view.tracks:[]).map(x=>entityId(x.id)));
    const saved=new Set(spotlight?[]:collection.tracks);
    const fresh=results.filter(x=>{const id=entityId(x.id);if(!id||known.has(id)||saved.has(id)||(!spotlight&&!officialStream(x.audio)))return false;known.add(id);return true;});
    view.tracks=append?[...view.tracks,...fresh]:fresh;view.offset+=results.length;view.hasMore=results.length>=PAGE_SIZE;view.status=view.tracks.length?'ready':'empty';render();
  }
  function buildSpotlightArtist(artist){
    const row=buildFavoriteArtist(artist);row.classList.add('jm-explore-artist');return row;
  }
  // Listening Studio: optional local aggregates + bounded, user-started queue extension.
  const listenCopy={
    en:{listen:'Listening',insights:'Discovery Insights',insightOn:'Enable local listening statistics',insightPrivacy:'Only on this browser. Off by default. No audio, account sync or analytics upload.',listenTime:'Listening time',listenPlays:'Plays (10+ seconds)',listenWeek:'Last 7 days',listenArtists:'Top artists',listenGenres:'Top genres (when known)',listenEmpty:'No listening data yet.',listenReset:'Clear statistics',listenConfirm:'Delete all local listening statistics?',listenStoreError:'Local storage is unavailable.',radioTitle:'Smart Radio',radioHint:'Adds music to your existing queue, without replacing it. Automatic refill works during sequential playback with repeat off.',radioSeed:'Start from',radioGenre:'Genre',radioTrack:'Current track (related genre)',radioArtist:'Current artist',radioStart:'Start session',radioStop:'Stop session',radioReady:'Choose a seed to start.',radioLoading:'Finding tracks…',radioActive:'Session active',radioAdded:'Tracks added',radioWait:'Play a session track to continue. Shuffle/repeat must be off for automatic refill.',radioStopped:'Session stopped. Queued tracks remain.',radioExhausted:'No new tracks or session limit reached. Start again if you want more.',radioError:'Smart Radio stopped because the request failed.',radioLimit:'Maximum 4 batches of 6 tracks per session. No automatic retries.',radioPlay:'Play first added track',radioNoSeed:'No suitable seed found. Choose a genre.'},
    ro:{listen:'Ascultare',insights:'Discovery Insights',insightOn:'Activează statisticile locale',insightPrivacy:'Doar în acest browser. Oprite implicit. Fără audio, sincronizare sau trimiterea statisticilor.',listenTime:'Timp de ascultare',listenPlays:'Redări (10+ secunde)',listenWeek:'Ultimele 7 zile',listenArtists:'Artiști preferați',listenGenres:'Genuri preferate (când sunt cunoscute)',listenEmpty:'Nu există încă date de ascultare.',listenReset:'Șterge statisticile',listenConfirm:'Ștergi toate statisticile locale de ascultare?',listenStoreError:'Stocarea locală nu este disponibilă.',radioTitle:'Smart Radio',radioHint:'Adaugă muzică în coada existentă, fără să o înlocuiască. Completarea automată funcționează la redare secvențială, fără repetare.',radioSeed:'Pornește de la',radioGenre:'Gen muzical',radioTrack:'Piesa curentă (gen asemănător)',radioArtist:'Artistul curent',radioStart:'Pornește sesiunea',radioStop:'Oprește sesiunea',radioReady:'Alege o sursă pentru sesiune.',radioLoading:'Se caută piese…',radioActive:'Sesiune activă',radioAdded:'Piese adăugate',radioWait:'Redă o piesă din sesiune. Dezactivează aleatoriul și repetarea pentru completare automată.',radioStopped:'Sesiune oprită. Piesele din coadă rămân.',radioExhausted:'Nu mai sunt piese noi sau ai atins limita sesiunii. Poți porni alta.',radioError:'Smart Radio s-a oprit din cauza unei erori.',radioLimit:'Maximum 4 loturi de câte 6 piese pe sesiune. Fără reîncercări automate.',radioPlay:'Redă prima piesă adăugată',radioNoSeed:'Nu există o sursă potrivită. Alege un gen.'},
    it:{listen:'Ascolto',insights:'Discovery Insights',insightOn:'Attiva statistiche locali',insightPrivacy:'Solo in questo browser. Disattivate per impostazione predefinita. Nessun audio, sincronizzazione o invio di statistiche.',listenTime:'Tempo di ascolto',listenPlays:'Riproduzioni (10+ secondi)',listenWeek:'Ultimi 7 giorni',listenArtists:'Artisti preferiti',listenGenres:'Generi preferiti (se noti)',listenEmpty:'Nessun dato di ascolto.',listenReset:'Cancella statistiche',listenConfirm:'Eliminare tutte le statistiche locali di ascolto?',listenStoreError:'Archiviazione locale non disponibile.',radioTitle:'Smart Radio',radioHint:'Aggiunge musica alla coda esistente senza sostituirla. Il riempimento automatico funziona con riproduzione sequenziale e ripetizione disattivata.',radioSeed:'Inizia da',radioGenre:'Genere',radioTrack:'Brano corrente (genere simile)',radioArtist:'Artista corrente',radioStart:'Avvia sessione',radioStop:'Ferma sessione',radioReady:'Scegli una sorgente.',radioLoading:'Ricerca brani…',radioActive:'Sessione attiva',radioAdded:'Brani aggiunti',radioWait:'Riproduci un brano della sessione. Disattiva casuale e ripetizione per il riempimento automatico.',radioStopped:'Sessione fermata. I brani in coda rimangono.',radioExhausted:'Nessun nuovo brano o limite raggiunto. Puoi avviare un’altra sessione.',radioError:'Smart Radio si è fermata per un errore.',radioLimit:'Massimo 4 gruppi di 6 brani per sessione. Nessun tentativo automatico.',radioPlay:'Riproduci il primo brano aggiunto',radioNoSeed:'Nessuna sorgente adatta. Scegli un genere.'}
  };
  for(const lang of Object.keys(listenCopy))Object.assign(i18n[lang],listenCopy[lang]);
  const listenToggle=disclosure('note','jm-listening-tools'); discoveryToolbar.append(listenToggle.button);
  const listenPanel=createEl('section','jm-listening-tools');listenPanel.id='jm-listening-tools';listenPanel.hidden=true;
  bodyEl.prepend(listenPanel);
  let listeningOpen=false;
  listenToggle.button.addEventListener('click',()=>{listeningOpen=!listeningOpen;syncListening();if(listeningOpen)bodyEl.scrollTop=0;});
  const insightBox=createEl('section','jm-listen-card'),insightTitle=createEl('h3','jm-scope-title'),privacy=createEl('p','jm-hint');
  const optLabel=createEl('label','jm-listen-opt'),optCheck=createEl('input');optCheck.type='checkbox';const optText=createEl('span');optLabel.append(optCheck,optText);
  const insightStats=createEl('div','jm-listen-stats'),resetStats=collectionButton('',()=>{if(!window.confirm(t('listenConfirm')))return;stats={...blankStats(),enabled:stats.enabled};sample=null;playSeconds=0;counted=false;persistStats();renderInsights();});
  insightBox.append(insightTitle,privacy,optLabel,insightStats,resetStats);
  const radioBox=createEl('section','jm-listen-card'),radioTitle=createEl('h3','jm-scope-title'),radioHint=createEl('p','jm-hint'),radioLimit=createEl('p','jm-hint');
  const seedLabel=createEl('label','jm-listen-opt'),seedText=createEl('span'),seedSelect=createEl('select','jm-filter');seedLabel.append(seedText,seedSelect);
  const genreSelect=createEl('select','jm-filter');const radioActions=createEl('div','jm-listen-actions');
  const radioStart=collectionButton('',startRadio,'jm-btn jm-btn-primary'),radioStop=collectionButton('',()=>stopRadio('radioStopped')),radioPlay=collectionButton('',()=>{const f=core.getFiles?.()||[];const i=f.indexOf(radioFirst);if(i>=0)core.select?.(i,true);});
  const radioStatus=createEl('p','jm-hint');radioStatus.setAttribute('role','status');radioActions.append(radioStart,radioStop,radioPlay);radioBox.append(radioTitle,radioHint,seedLabel,genreSelect,radioActions,radioStatus,radioLimit);listenPanel.append(insightBox,radioBox);
  seedSelect.addEventListener('change',renderRadio);

  const STATS_KEY=prefix + ".insights.v1";
  const blankStats=()=>({enabled:false,seconds:0,plays:0,days:{},artists:{},genres:{}});
  const safeNumber=n=>Number.isFinite(n)&&n>=0?Math.min(n,1e10):0;
  function readStats(){try{const x=JSON.parse(localStorage.getItem(STATS_KEY)||'null');if(!x)return blankStats();const map=(v,limit)=>Object.fromEntries(Object.entries(v||{}).filter(([k,n])=>typeof k==='string'&&k.length<=120&&Number.isFinite(n)&&n>=0).slice(0,limit));return {enabled:x.enabled===true,seconds:safeNumber(x.seconds),plays:safeNumber(x.plays),days:map(x.days,90),artists:map(x.artists,100),genres:map(x.genres,40)};}catch{return blankStats();}}
  let stats=readStats(),sample=null,playFile=null,playSeconds=0,counted=false,lastWrite=0,dirty=false;
  const dateKey=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  function persistStats(){try{localStorage.setItem(STATS_KEY,JSON.stringify(stats));dirty=false;lastWrite=performance.now();return true;}catch{stats.enabled=false;sample=null;optCheck.checked=false;core.showToast?.(t('listenStoreError'),'error');return false;}}
  function bump(map,key,seconds,limit){if(!key)return;const k=String(key).slice(0,120);if(!Object.hasOwn(map,k)&&Object.keys(map).length>=limit){const low=Object.entries(map).sort((a,b)=>a[1]-b[1])[0];if(low)delete map[low[0]];}Object.defineProperty(map,k,{value:(Object.hasOwn(map,k)?safeNumber(map[k]):0)+seconds,enumerable:true,writable:true,configurable:true});}
  function statsSample(){
    const file=currentJamendo(),el=miniTransport(),now=performance.now();
    if(file!==playFile){playFile=file;playSeconds=0;counted=false;sample=null;}
    if(!stats.enabled||!prefs.enabled||!file||!el||el.paused||el.ended||el.seeking||el.error||el.readyState<2||!Number.isFinite(el.currentTime)){sample=null;return;}
    const next={file,now,pos:el.currentTime};const prev=sample;sample=next;if(!prev||prev.file!==file)return;
    const wall=(now-prev.now)/1000,delta=next.pos-prev.pos,rate=Number(el.playbackRate)||1;
    if(wall<=0||wall>5||delta<=0||delta>wall*Math.max(rate,1)+0.5)return;
    const seconds=Math.min(wall,delta/Math.max(rate,0.25));if(seconds<=0)return;
    stats.seconds+=seconds;playSeconds+=seconds;if(!counted&&playSeconds>=10){stats.plays++;counted=true;}
    const day=dateKey();bump(stats.days,day,seconds,90);const days=Object.keys(stats.days).sort();while(days.length>90)delete stats.days[days.shift()];
    bump(stats.artists,file._streamArtist,seconds,100);for(const g of (Array.isArray(file._jmGenres)?file._jmGenres:[]).slice(0,1))bump(stats.genres,g,seconds,40);
    dirty=true;if(now-lastWrite>10000){persistStats();if(listeningOpen)renderInsights();}
  }
  optCheck.addEventListener('change',()=>{stats.enabled=optCheck.checked;sample=null;playSeconds=0;counted=false;persistStats();renderInsights();});
  function durationText(s){return `${Math.floor(s/3600)}h ${Math.floor(s/60)%60}m ${Math.floor(s)%60}s`;}
  function renderInsights(){insightTitle.textContent=t('insights');privacy.textContent=t('insightPrivacy');optText.textContent=t('insightOn');optCheck.checked=stats.enabled;resetStats.textContent=t('listenReset');resetStats.disabled=!stats.seconds&&!stats.plays;insightStats.replaceChildren();const metrics=createEl('div','jm-listen-metrics');for(const [label,value] of [['listenTime',durationText(stats.seconds)],['listenPlays',String(stats.plays)]]){const m=createEl('div','jm-listen-metric');m.append(createEl('small','',t(label)),createEl('strong','',value));metrics.append(m);}insightStats.append(metrics);const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return {label:new Intl.DateTimeFormat(core.getLanguage?.()||'en',{weekday:'short'}).format(d),seconds:stats.days[dateKey(d)]||0};});const max=Math.max(1,...days.map(d=>d.seconds));const chart=createEl('div','jm-listen-chart');for(const d of days){const item=createEl('div','jm-listen-day'),bar=createEl('div','jm-listen-bar'),fill=createEl('i');fill.style.height=`${d.seconds/max*100}%`;bar.append(fill);item.title=`${d.label}: ${durationText(d.seconds)}`;item.append(bar,createEl('small','',d.label),createEl('small','',`${Math.round(d.seconds/60)}m`));chart.append(item);}insightStats.append(createEl('h4','',t('listenWeek')),chart);for(const [label,map] of [['listenArtists',stats.artists],['listenGenres',stats.genres]]){const entries=Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,5);if(!entries.length)continue;insightStats.append(createEl('h4','',t(label)));for(const [name,time] of entries){const row=createEl('div','jm-listen-rank');row.append(createEl('span','',label==='listenGenres'?tagLabel(name):name),createEl('small','',durationText(time)));insightStats.append(row);}}if(!stats.seconds)insightStats.append(createEl('p','jm-hint',t('listenEmpty')));}
  window.addEventListener('pagehide',()=>{if(dirty)persistStats();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)persistStats();});
  for(const name of ['pause','seeking','seeked','waiting','stalled','emptied','ended','error','ratechange','loadstart'])core.media?.addEventListener?.(name,()=>{sample=null;if(dirty&&(name==='pause'||name==='ended'))persistStats();});

  let session=null,radioFirst=null,radioMessage='radioReady',radioTotal=0;
  const RADIO_BATCH=6,RADIO_MAX=4,RADIO_SCAN=24;
  function renderRadio(){radioTitle.textContent=t('radioTitle');radioHint.textContent=t('radioHint');radioLimit.textContent=t('radioLimit');seedText.textContent=t('radioSeed');setOptions(seedSelect,[['genre','radioGenre'],['track','radioTrack'],['artist','radioArtist']]);const last=genreSelect.value;genreSelect.replaceChildren(...TAGS.map(g=>{const option=createEl('option','',tagLabel(g));option.value=g;return option;}));genreSelect.value=TAGS.includes(last)?last:'rock';genreSelect.setAttribute('aria-label',t('radioGenre'));genreSelect.hidden=seedSelect.value!=='genre';for(const opt of seedSelect.options)if(opt.value!=='genre')opt.disabled=!currentJamendo();if(!currentJamendo()&&seedSelect.value!=='genre'){seedSelect.value='genre';genreSelect.hidden=false;}radioStart.textContent=t('radioStart');radioStop.textContent=t('radioStop');radioPlay.textContent=t('radioPlay');radioStart.disabled=Boolean(session)||!prefs.enabled;radioStop.disabled=!session;seedSelect.disabled=genreSelect.disabled=Boolean(session);radioPlay.hidden=!(radioFirst&&(core.getFiles?.()||[]).includes(radioFirst));radioStatus.textContent=t(radioMessage)+(radioTotal?` · ${t('radioAdded')}: ${radioTotal}`:'')+(session&&!session.busy?' · '+t('radioWait'):'');}
  function stopRadio(reason='radioStopped'){const s=session;session=null;s?.controller?.abort();radioMessage=reason;renderRadio();}
  async function startRadio(){if(session||!prefs.enabled)return;radioFirst=null;radioTotal=0;const mode=seedSelect.value,file=currentJamendo(),id=entityId(file?._jamendoId);if(mode!=='genre'&&!id){radioMessage='radioNoSeed';renderRadio();return;}const s={seed:null,mode,id,genre:genreSelect.value,owned:new Set(file?[file]:[]),seen:new Set(id?[id]:[]),offset:0,batches:0,busy:true,controller:new AbortController(),started:false};session=s;radioMessage='radioLoading';renderRadio();let timeout=setTimeout(()=>s.controller.abort(),15000);try{if(mode==='genre'){s.seed={tag:TAGS.includes(s.genre)?s.genre:'rock'};}else{const q=new URLSearchParams({client_id:CLIENT_ID,format:'json',id,limit:'1',include:'musicinfo'});const [track]=await exploreFetch(API_BASE,q,s.controller);if(session!==s)return;const artist=entityId(track?.artist_id),genre=(track?.musicinfo?.tags?.genres||[]).find?.(g=>TAGS.includes(g));s.seed=mode==='artist'?(artist?{artist}:null):genre?{tag:genre}:artist?{artist}:null;if(!s.seed){stopRadio('radioNoSeed');return;}}}catch(e){if(session===s)stopRadio(e?.kind==='rate'?'rateLimit':'radioError');return;}finally{clearTimeout(timeout);}if(session!==s)return;s.busy=false;await refillRadio(s);}
  async function refillRadio(s){if(session!==s||s.busy||!prefs.enabled)return;if(s.batches>=RADIO_MAX){stopRadio('radioExhausted');return;}s.busy=true;s.controller=new AbortController();radioMessage='radioLoading';renderRadio();const timeout=setTimeout(()=>s.controller.abort(),15000);try{const q=new URLSearchParams({client_id:CLIENT_ID,format:'json',limit:String(RADIO_SCAN),offset:String(s.offset),audioformat:'mp32',imagesize:'200',include:'musicinfo',type:'single albumtrack'});if(s.seed.tag){q.set('tags',s.seed.tag);q.set('boost','popularity_week');}else{q.set('artist_id',s.seed.artist);q.set('order','popularity_week');}const results=await exploreFetch(API_BASE,q,s.controller);if(session!==s||!prefs.enabled)return;s.batches++;s.offset+=results.length;const existing=core.getFiles?.()||[],ids=new Set(existing.map(f=>String(f._jamendoId||''))),urls=new Set(existing.map(f=>f._streamUrl));const items=[];for(const track of results){const id=entityId(track.id),url=officialStream(track.audio);if(!id||!url||!parseLicense(track.license_ccurl)||s.seen.has(id)||ids.has(id)||urls.has(url))continue;const item=createJamendoItem(track);if(!item)continue;items.push(item);ids.add(id);urls.add(url);s.seen.add(id);s.owned.add(item);if(items.length>=RADIO_BATCH)break;}if(!items.length){stopRadio('radioExhausted');return;}const before=currentJamendo(),transport=miniTransport();core.addFiles(items);const actual=(core.getFiles?.()||[]);const added=items.filter(f=>actual.includes(f));if(!added.length){stopRadio('radioError');return;}radioTotal+=added.length;radioFirst=added[0];radioMessage='radioActive';if(before&&s.owned.has(before)&&before===currentJamendo()&&transport?.ended&&s.started&&!core.getShuffle?.()&&!core.getRepeat?.())core.advance?.();if(s.batches>=RADIO_MAX||results.length<RADIO_SCAN){stopRadio('radioExhausted');return;}}catch(e){if(session===s)stopRadio(e?.kind==='rate'?'rateLimit':'radioError');}finally{clearTimeout(timeout);if(session===s){s.busy=false;renderRadio();}}}
  function radioTick(){const s=session;if(!s||s.busy||!prefs.enabled)return;const file=currentJamendo(),el=miniTransport();if(!file||!s.owned.has(file)||!el||el.paused||el.ended||el.error)return;s.started=true;if(core.getRepeat?.()||core.getShuffle?.()||typeof core.nextIndex!=='function'||core.nextIndex()!==undefined)return;if(!Number.isFinite(el.duration)||el.duration-el.currentTime>45)return;refillRadio(s);}
  function sourceChanged(){sample=null;const file=currentJamendo();if(file!==playFile){playFile=file;playSeconds=0;counted=false;}const s=session;if(s&&s.started&&!s.owned.has(file))stopRadio('radioStopped');if(listeningOpen)renderRadio();}
  core.media?.addEventListener?.('timeupdate',()=>{statsSample();radioTick();});core.media?.addEventListener?.('playing',()=>{sample=null;statsSample();radioTick();});core.media?.addEventListener?.('ended',()=>{if(dirty)persistStats();if(listeningOpen)renderInsights();});
  for(const name of ['sapira:streamselect','sapira:playback-selection'])document.addEventListener(name,sourceChanged);
  document.addEventListener('sapira:queue-state',()=>{if(session?.started&&!(core.getFiles?.()||[]).some(f=>session.owned.has(f)))stopRadio('radioStopped');if(listeningOpen)renderRadio();});
  function syncListening(){const blocked=Boolean(getGate()||view.scope);listenToggle.label.textContent=t('listen');listenToggle.button.setAttribute('aria-expanded',String(!blocked&&listeningOpen));listenPanel.hidden=blocked||!listeningOpen;if(!listenPanel.hidden){renderInsights();renderRadio();}}

  // Music Studio: Home navigation, bounded mix generation and shared-transport immersive view.
  const studioCopy={
    en:{home:'Home',catalog:'Catalog',studio:'Playlist Studio',homeHero:'Beyond the ordinary.',homeIntro:'Discover independent music and find your next favorite.',homeMixes:'Explore moods',homeDiscover:'Discover more',homeForYou:'For you',homeNew:'New releases',homePlaylist:'Create your own mix',studioHint:'Choose a mood, duration and vocal preference. Generate a playlist, save it or add it to your queue.',studioMood:'Mood',studioDuration:'Target duration',studioVocals:'Vocals',studioDiversity:'Prefer new artists',studioFamiliar:'Familiar',studioNew:'Discovery',studioGenerate:'Generate mix',studioRegenerate:'Regenerate',studioResult:'Your mix',studioActual:'Actual duration',studioShort:'The available tracks do not fill the target duration.',studioSave:'Save mix',studioQueue:'Add mix to queue',studioSaved:'Playlist saved',studioMin:'min',immersive:'Now Playing',immersiveClose:'Close',immersiveFull:'Fullscreen',immersiveExit:'Exit fullscreen',immersiveHide:'Auto-hide controls',immersiveHint:'Tap to reveal controls',immersiveMotion:'Ambient motion',immersiveFavorite:'Favorite track',immersiveAttribution:'Music provided by Jamendo'},
    ro:{home:'Acasă',catalog:'Catalog',studio:'Playlist Studio',homeHero:'Dincolo de obișnuit.',homeIntro:'Descoperă muzică independentă și găsește următoarea piesă preferată.',homeMixes:'Explorează atmosfere',homeDiscover:'Descoperă mai mult',homeForYou:'Pentru tine',homeNew:'Lansări noi',homePlaylist:'Creează propriul mix',studioHint:'Alege atmosfera, durata și tipul de voce. Generează un playlist, salvează-l sau adaugă-l în coadă.',studioMood:'Atmosferă',studioDuration:'Durată dorită',studioVocals:'Voce',studioDiversity:'Preferă artiști noi',studioFamiliar:'Cunoscuți',studioNew:'Descoperire',studioGenerate:'Generează mix',studioRegenerate:'Regenerează',studioResult:'Mixul tău',studioActual:'Durată reală',studioShort:'Piesele disponibile nu acoperă durata dorită.',studioSave:'Salvează mixul',studioQueue:'Adaugă mixul în coadă',studioSaved:'Playlist salvat',studioMin:'min',immersive:'În redare',immersiveClose:'Închide',immersiveFull:'Ecran complet',immersiveExit:'Ieși din ecran complet',immersiveHide:'Ascunde automat comenzile',immersiveHint:'Atinge pentru a afișa comenzile',immersiveMotion:'Animație ambientală',immersiveFavorite:'Piesă favorită',immersiveAttribution:'Muzică oferită de Jamendo'},
    it:{home:'Home',catalog:'Catalogo',studio:'Playlist Studio',homeHero:'Oltre l’ordinario.',homeIntro:'Scopri la musica indipendente e trova il tuo prossimo brano preferito.',homeMixes:'Esplora atmosfere',homeDiscover:'Scopri di più',homeForYou:'Per te',homeNew:'Nuove uscite',homePlaylist:'Crea il tuo mix',studioHint:'Scegli atmosfera, durata e voce. Genera una playlist, salvala o aggiungila alla coda.',studioMood:'Atmosfera',studioDuration:'Durata desiderata',studioVocals:'Voce',studioDiversity:'Preferisci nuovi artisti',studioFamiliar:'Conosciuti',studioNew:'Scoperta',studioGenerate:'Genera mix',studioRegenerate:'Rigenera',studioResult:'Il tuo mix',studioActual:'Durata effettiva',studioShort:'I brani disponibili non raggiungono la durata desiderata.',studioSave:'Salva mix',studioQueue:'Aggiungi mix alla coda',studioSaved:'Playlist salvata',studioMin:'min',immersive:'In riproduzione',immersiveClose:'Chiudi',immersiveFull:'Schermo intero',immersiveExit:'Esci da schermo intero',immersiveHide:'Nascondi automaticamente i comandi',immersiveHint:'Tocca per mostrare i comandi',immersiveMotion:'Animazione ambientale',immersiveFavorite:'Brano preferito',immersiveAttribution:'Musica fornita da Jamendo'}
  };
  for(const lang of Object.keys(studioCopy))Object.assign(i18n[lang],studioCopy[lang]);
  const studioNav=createEl('nav','jm-studio-nav');
  const homeBtn=collectionButton('',openHome),catalogBtn=collectionButton('',()=>openCatalog('popularity_week',true)),studioBtn=collectionButton('',openStudio);
  studioNav.append(homeBtn,catalogBtn,studioBtn);panel.insertBefore(studioNav,discoveryToolbar);
  function isHome(){return view.scope?.kind==='home';}
  function isStudio(){return view.scope?.kind==='studio';}
  function openHome(){if(getGate())return;cancelSearch();clearScope();Object.assign(view,{scope:{kind:'home'},tracks:[],offset:0,hasMore:false,status:'idle',query:'',tag:'',mix:''});bodyEl.scrollTop=0;render();}
  function openCatalog(order='popularity_week',showSearch=false){if(getGate())return;sortSelect.value=order;if(showSearch){layout.search=true;persistLayout();}runSearch({query:'',tag:''});bodyEl.scrollTop=0;}
  function openStudio(){if(getGate()||isStudio())return;cancelSearch();view.history.push(snapshot());view.scope={kind:'studio',config:{mood:'chill',minutes:60,vocal:'',diversity:65},generated:null};Object.assign(view,{tracks:[],offset:0,hasMore:false,status:'idle'});bodyEl.scrollTop=0;render();}
  function studioNavigation(){studioNav.hidden=!!getGate();homeBtn.textContent=t('home');catalogBtn.textContent=t('catalog');studioBtn.textContent=t('studio');homeBtn.setAttribute('aria-pressed',String(isHome()));catalogBtn.setAttribute('aria-pressed',String(!view.scope));studioBtn.setAttribute('aria-pressed',String(isStudio()));}
  function homeCard(symbol,title,description,action){const b=collectionButton('',action,'jm-home-card');b.append(createEl('span','jm-home-symbol',symbol),createEl('strong','',title),createEl('small','',description));return b;}
  function renderHome(){const home=createEl('section','jm-home'),hero=createEl('div','jm-home-hero');hero.append(createEl('span','jm-eyebrow',t('eyebrow')),createEl('h3','',t('homeHero')),createEl('p','',t('homeIntro')),collectionButton(t('homePlaylist'),openStudio,'jm-btn jm-btn-primary'));home.append(hero,createEl('h3','jm-home-section',t('homeMixes')));const moods=createEl('div','jm-home-grid');for(const m of MIXES)moods.append(homeCard(m.icon,t(m.id),t(m.id+'Desc'),()=>runSearch({mix:m.id})));home.append(moods,createEl('h3','jm-home-section',t('homeDiscover')));const cards=createEl('div','jm-home-grid');cards.append(homeCard('✦',t('homeForYou'),t('recommendations'),()=>{view.history.push(snapshot());view.scope={kind:'explore',mode:'recommendations'};runSearch();}),homeCard('◉',t('homeNew'),t('recent'),()=>openCatalog('releasedate_desc')),homeCard('◎',t('spotlight'),t('popularArtists'),openExplore),homeCard('♡',t('favoriteTracks'),String(collection.tracks.length),openCollection),homeCard('≡',t('playlists'),String(collection.playlists.length),()=>{view.history.push(snapshot());view.scope={kind:'collection',mode:'playlist',playlistId:collection.playlists[0]?.id||''};runSearch();}),homeCard('⌕',t('catalog'),t('searchFilters'),()=>openCatalog('popularity_week',true)));home.append(cards);scopeEl.append(home);}
  function studioDuration(tracks){return Math.round(tracks.reduce((sum,x)=>sum+(Number(x.duration)||0),0));}
  function studioQueue(){if(!isStudio()||getGate()||view.status!=='ready')return;const files=core.getFiles?.()||[],ids=new Set(files.map(x=>String(x._jamendoId||''))),urls=new Set(files.map(x=>x._streamUrl));const items=[];for(const track of view.tracks){const id=entityId(track.id),url=officialStream(track.audio);if(!id||!url||ids.has(id)||urls.has(url))continue;const item=createJamendoItem(track);if(item){items.push(item);ids.add(id);urls.add(url);}}try{if(items.length){core.addFiles(items);core.showToast?.(`${t('mixAdded')}: ${items.length}`,'success');}else core.showToast?.(t('mixNone'),'info');}catch{core.showToast?.(t('mixFailed'),'error');}}
  function studioSave(name){if(!isStudio()||view.status!=='ready'||getGate())return;name=String(name||'').trim().slice(0,80);if(!name)return;if(collection.playlists.length>=50){core.showToast?.(t('collectionLimit'),'info');return;}const ids=normalizeIds(view.tracks.map(x=>x.id));if(!ids.length)return;const p={id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),name,tracks:ids};if(saveCollection(c=>c.playlists.push(p))){core.showToast?.(t('studioSaved'),'success');refreshCollection();}}
  function renderStudio(){const scope=view.scope,cfg=scope.config,busy=view.status==='loading';scopeEl.append(collectionButton('← '+t('home'),openHome,'jm-btn jm-scope-back'),createEl('h3','jm-scope-title',t('studio')),createEl('p','jm-hint',t('studioHint')));const form=createEl('form','jm-studio-form'),fields=createEl('div','jm-studio-fields');function selectField(key,name,options){const label=createEl('label'),select=createEl('select','jm-filter');select.name=name;for(const [v,labelText] of options){const o=createEl('option','',labelText);o.value=String(v);select.append(o);}select.value=String(cfg[name]);select.disabled=busy;select.addEventListener('change',()=>{cfg[name]=name==='minutes'?Number(select.value):select.value;});label.append(createEl('span','',t(key)),select);fields.append(label);}
    selectField('studioMood','mood',MIXES.map(m=>[m.id,t(m.id)]));selectField('studioDuration','minutes',[30,60,120].map(v=>[v,`${v} ${t('studioMin')}`]));selectField('studioVocals','vocal',[['',t('allTypes')],['instrumental',t('instrumental')],['vocal',t('vocal')]]);
    const divLabel=createEl('label'),divText=createEl('span','',`${t('studioDiversity')}: ${cfg.diversity}%`),slider=createEl('input');slider.type='range';slider.min='0';slider.max='100';slider.step='5';slider.value=String(cfg.diversity);slider.disabled=busy;slider.addEventListener('input',()=>{cfg.diversity=Number(slider.value);divText.textContent=`${t('studioDiversity')}: ${cfg.diversity}%`;});divLabel.append(divText,slider,createEl('small','jm-hint',`${t('studioFamiliar')} ← → ${t('studioNew')}`));const generate=createEl('button','jm-btn jm-btn-primary',t(busy?'searching':scope.generated?'studioRegenerate':'studioGenerate'));generate.type='submit';generate.disabled=busy;form.append(fields,divLabel,generate);form.addEventListener('submit',e=>{e.preventDefault();if(!busy)runSearch();});scopeEl.append(form);
    if(view.status==='ready'&&view.tracks.length){const total=studioDuration(view.tracks),goal=scope.generated.minutes*60;scopeEl.append(createEl('p','jm-hint',`${t('studioActual')}: ${Math.floor(total/60)}:${String(total%60).padStart(2,'0')} · ${view.tracks.length} ${t('tracksTab')}`));if(total<goal-60)scopeEl.append(createEl('p','jm-hint',t('studioShort')));const actions=createEl('div','jm-studio-actions');actions.append(collectionButton(t('studioQueue'),studioQueue,'jm-btn jm-btn-primary'));const save=createEl('form','jm-studio-save'),name=createEl('input');name.required=true;name.maxLength=80;name.value=scope.name||`${t(scope.generated.mood)} Mix`;name.setAttribute('aria-label',t('playlistName'));name.addEventListener('input',()=>{scope.name=name.value;});const submit=createEl('button','jm-btn',t('studioSave'));submit.type='submit';save.append(name,submit);save.addEventListener('submit',e=>{e.preventDefault();studioSave(name.value);});scopeEl.append(actions,save);}}
  async function searchStudio(controller){const scope=view.scope,config={...scope.config};const mix=MIXES.find(m=>m.id===config.mood)||MIXES[1];const target=Math.max(30,Math.min(120,Number(config.minutes)||60))*60;const familiar=new Set(collection.artists),saved=new Set(collection.tracks);if(config.diversity<100&&collection.tracks.length){const ids=collection.tracks.slice(0,12);const params=new URLSearchParams({client_id:CLIENT_ID,format:'json',id:ids.join(' '),limit:String(ids.length)});for(const x of await exploreFetch(API_BASE,params,controller)){const a=entityId(x.artist_id);if(a)familiar.add(a);}}
    const pool=[],seen=new Set(),urls=new Set();for(let page=0;page<3;page++){if(controller!==view.controller||scope!==view.scope)return;const params=new URLSearchParams({client_id:CLIENT_ID,format:'json',limit:'40',offset:String(page*40),audioformat:'mp32',imagesize:'200',include:'musicinfo',type:'single albumtrack',fuzzytags:mix.tags});if(mix.speed)params.set('speed',mix.speed);if(mix.acoustic)params.set('acousticelectric',mix.acoustic);if(config.vocal)params.set('vocalinstrumental',config.vocal);const rows=await exploreFetch(API_BASE,params,controller);for(const x of rows){const id=entityId(x.id),url=officialStream(x.audio),d=Number(x.duration);if(!id||!url||seen.has(id)||urls.has(url)||!Number.isFinite(d)||d<=0||d>target+120)continue;seen.add(id);urls.add(url);pool.push(x);}if(rows.length<40||studioDuration(pool)>=target*1.6)break;}
    if(controller!==view.controller||scope!==view.scope)return;
    // Bias selection toward favorite artists or discovery; avoid repeated artists when possible.
    const novelty=Math.max(0,Math.min(1,config.diversity/100)),rank=pool.map(x=>({x,known:saved.has(entityId(x.id))||familiar.has(entityId(x.artist_id)),j:Math.random()})),artists=new Map(),selected=[];let total=0;
    while(rank.length&&selected.length<120&&total<target){let best=-1,bestScore=-Infinity;for(let i=0;i<rank.length;i++){const r=rank[i],d=Number(r.x.duration),artist=entityId(r.x.artist_id)||String(r.x.artist_name||'');if(total+d>target+120&&selected.length)continue;const score=(r.known?1-novelty:novelty)*2+r.j*.7-(artists.get(artist)||0)*(.15+novelty*.65)-(total+d>target?0.25:0);if(score>bestScore){best=i;bestScore=score;}}if(best<0)break;const {x}=rank.splice(best,1)[0],artist=entityId(x.artist_id)||String(x.artist_name||'');selected.push(x);total+=Number(x.duration);artists.set(artist,(artists.get(artist)||0)+1);}
    scope.generated=config;view.tracks=selected;view.offset=selected.length;view.hasMore=false;view.status=selected.length?'ready':'empty';render();
  }
  // Immersive mode mirrors the existing transport. Decorative motion, never an audio analyser.
  let immersiveState=null;
  const immersiveLaunch=miniButton('expand',false,openImmersive);immersiveLaunch.classList.add('jm-immersive-launch');miniControls.append(immersiveLaunch);
  function closeImmersive(){const s=immersiveState;if(!s)return;immersiveState=null;clearTimeout(s.timer);if(document.fullscreenElement===s.dialog)document.exitFullscreen?.().catch(()=>{});if(s.dialog.open)s.dialog.close();s.dialog.remove();if(isOpen&&!mini.hidden)immersiveLaunch.focus({preventScroll:true});}
  function openImmersive(){if(immersiveState||!currentJamendo()||!miniTransport()||getGate())return;const dialog=createEl('dialog','jm-immersive');if(typeof dialog.showModal!=='function')return;dialog.setAttribute('aria-label',t('immersive'));const top=createEl('div','jm-immersive-top'),title=createEl('span','jm-eyebrow',t('immersive')),close=collectionButton(t('immersiveClose'),closeImmersive),full=collectionButton(t('immersiveFull'),async()=>{try{if(document.fullscreenElement===dialog)await document.exitFullscreen();else await dialog.requestFullscreen();}catch{}updateImmersive();});full.hidden=!document.fullscreenEnabled||typeof dialog.requestFullscreen!=='function';top.append(title,full,close);
    const art=createEl('div','jm-immersive-art'),waves=createEl('div','jm-immersive-waves'),cover=createEl('div','jm-immersive-cover');waves.setAttribute('aria-hidden','true');for(let i=0;i<72;i++){const bar=createEl('i');bar.style.setProperty('--angle',`${i*5}deg`);bar.style.setProperty('--wave',String(.26+.67*Math.abs(Math.sin(i*.27)*Math.cos(i*.47))));bar.style.setProperty('--speed',`${.8+(i%11)*.11}s`);bar.style.setProperty('--delay',`${-(i%13)*.13}s`);waves.append(bar);}art.append(waves,cover);
    const trackTitle=createEl('h2','jm-immersive-title'),artist=createEl('p','jm-immersive-artist'),motion=createEl('span','jm-hint',t('immersiveMotion')),timeline=createEl('div','jm-immersive-timeline jm-immersive-chrome'),time=createEl('span'),duration=createEl('span'),seek=createEl('input');seek.type='range';seek.min='0';seek.max='1000';seek.step='1';seek.value='0';timeline.append(time,seek,duration);
    const controls=createEl('div','jm-immersive-controls jm-immersive-chrome'),fav=miniButton('heart',false,()=>{const id=entityId(currentJamendo()?._jamendoId);if(!id)return;const on=collection.tracks.includes(id);if(!on&&collection.tracks.length>=1000){core.showToast?.(t('collectionLimit'),'info');return;}if(saveCollection(c=>{c.tracks=on?c.tracks.filter(x=>x!==id):[id,...c.tracks];})){refreshCollection();if(isHome())render();for(const b of listEl.querySelectorAll('button'))b._syncFavorite?.();updateImmersive();}}),prev=miniButton('previous',false,()=>core.byId?.('previous')?.click()),play=miniButton('play',true,()=>{const el=miniTransport();if(!el)return;if(el.paused||el.ended||el.error)core.startPlayback?.();else core.pausePlayback?.();queueMiniUpdate();}),next=miniButton('next',false,()=>core.byId?.('next')?.click());fav.classList.add('jm-favorite');controls.append(fav,prev,play,next);
    const links=createEl('div','jm-immersive-links'),original=sourceAnchor(SITE_URL,t('miniSource')),license=sourceAnchor('https://creativecommons.org/', 'Creative Commons'),attribution=sourceAnchor(SITE_URL,t('immersiveAttribution'));links.append(original,license,attribution);
    const state=createEl('p','jm-immersive-status'),autoLabel=createEl('label','jm-listen-opt'),auto=createEl('input');auto.type='checkbox';const autoText=createEl('span','',t('immersiveHide'));autoLabel.append(auto,autoText);const hint=createEl('p','jm-hint',t('immersiveHint'));hint.hidden=true;
    const s={dialog,title,close,full,cover,trackTitle,artist,motion,time,duration,seek,fav,prev,play,next,original,license,attribution,state,auto,autoText,hint,file:null,drag:false,glyph:'play',timer:0};immersiveState=s;dialog.append(top,art,trackTitle,artist,motion,timeline,controls,state,links,autoLabel,hint);panel.append(dialog);
    function reveal(){clearTimeout(s.timer);dialog.dataset.autohide='false';hint.hidden=true;controls.inert=false;timeline.inert=false;if(auto.checked)s.timer=setTimeout(()=>{if(!dialog.open)return;if(controls.contains(document.activeElement)||timeline.contains(document.activeElement))return;dialog.dataset.autohide='true';controls.inert=true;timeline.inert=true;hint.hidden=false;},8000);}
    dialog.addEventListener('pointerdown',reveal);dialog.addEventListener('pointermove',reveal);dialog.addEventListener('keydown',reveal);dialog.addEventListener('focusin',reveal);auto.addEventListener('change',()=>{reveal();});dialog.addEventListener('close',()=>{if(immersiveState===s)closeImmersive();});
    seek.addEventListener('input',()=>{const el=miniTransport();if(el&&!seek.disabled){s.drag=true;time.textContent=miniClock(el.duration*Number(seek.value)/1000);}});seek.addEventListener('change',()=>{const el=miniTransport();if(el&&currentJamendo()===s.file&&!seek.disabled){try{el.currentTime=el.duration*Number(seek.value)/1000;}catch{}}s.drag=false;queueMiniUpdate();});for(const ev of ['blur','pointercancel'])seek.addEventListener(ev,()=>{s.drag=false;queueMiniUpdate();});try{dialog.showModal();updateImmersive();}catch{closeImmersive();}}
  function updateImmersive(){const s=immersiveState;if(!s)return;const f=currentJamendo(),el=miniTransport();if(!f||!el||getGate()||!isOpen){closeImmersive();return;}if(s.file!==f){s.file=f;s.drag=false;s.trackTitle.textContent=f._streamTitle||f.name||'Jamendo';s.artist.textContent=f._streamArtist||'Jamendo';s.cover.replaceChildren(icon('note',48));const url=officialStream(f._streamImage);if(url){const img=createEl('img');img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{if(s.cover.contains(img))s.cover.replaceChildren(icon('note',48));},{once:true});s.cover.replaceChildren(img);img.src=url;}const link=trackLink({id:f._jamendoId});s.original.hidden=!link;if(link)s.original.href=link;const cc=parseLicense(f._streamLicense);s.license.hidden=!cc;if(cc){s.license.href=cc.url;s.license.textContent=cc.type?'CC '+cc.type:'Creative Commons';}}
    s.title.textContent=t('immersive');s.close.textContent=t('immersiveClose');s.full.textContent=t(document.fullscreenElement===s.dialog?'immersiveExit':'immersiveFull');s.motion.textContent=t('immersiveMotion');s.autoText.textContent=t('immersiveHide');s.hint.textContent=t('immersiveHint');s.original.textContent=t('miniSource')+' ↗';s.attribution.textContent=t('immersiveAttribution');const paused=el.paused||el.ended||!!el.error;const glyph=el.error?'retry':paused?'play':'pause';if(s.glyph!==glyph){s.glyph=glyph;s.play.replaceChildren(icon(glyph,22));}s.dialog.dataset.playing=String(!paused&&el.readyState>=3);miniLabel(s.prev,'miniPrev');miniLabel(s.next,'miniNext');miniLabel(s.play,el.error?'miniRetry':paused?'miniPlay':'miniPause');miniLabel(s.seek,'miniSeek');miniLabel(s.fav,'immersiveFavorite');s.fav.setAttribute('aria-pressed',String(collection.tracks.includes(entityId(f._jamendoId))));s.prev.disabled=!core.byId?.('previous')||core.byId('previous').disabled;s.next.disabled=!core.byId?.('next')||core.byId('next').disabled;const d=Number.isFinite(el.duration)&&el.duration>0?el.duration:0,p=Number(el.currentTime)||0;s.seek.disabled=!d||!!el.error||!el.seekable?.length;if(!s.drag){s.seek.value=String(d?Math.round(Math.max(0,Math.min(1,p/d))*1000):0);s.time.textContent=miniClock(p);}s.duration.textContent=miniClock(d||Number(f._streamDuration)||NaN);s.seek.setAttribute('aria-valuetext',`${s.time.textContent} / ${s.duration.textContent}`);s.state.textContent=el.error?t('miniError'):!paused&&el.readyState<3?t('miniLoading'):'';s.state.hidden=!s.state.textContent;}
  document.addEventListener('fullscreenchange',updateImmersive);

  function activeClientId() {
    return CLIENT_ID;
  }

  function getGate() {
    if (!prefs.enabled) return "disabled";
    return null;
  }

  function entityButton(label, title, action) {
    const b = createEl("button", "jm-entity-button", label);
    b.type = "button";
    b.title = title;
    b.setAttribute("aria-label", `${title}: ${label}`);
    b.addEventListener("click", e => { e.stopPropagation(); action(); });
    return b;
  }
  function sourceAnchor(url, label) {
    const a = createEl("a", "jm-original", label + " ↗");
    a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.addEventListener("click", e => e.stopPropagation());
    return a;
  }
  function scopeImage(url) {
    const art = createEl("span", "jm-scope-image");
    const safe = officialStream(url);
    if (safe) {
      const img = createEl("img"); img.src = safe; img.alt = "";
      img.loading = "lazy"; img.decoding = "async"; img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => art.replaceChildren(icon("note", 26)), {once:true});
      art.append(img);
    } else art.append(icon("note", 26));
    return art;
  }
  function snapshot() {
    return {scope: view.scope ? {...view.scope} : null, tracks: [...view.tracks],
      offset:view.offset, hasMore:view.hasMore, status:view.status, errorKind:view.errorKind,
      query:view.query, tag:view.tag, mix:view.mix, scroll:bodyEl.scrollTop};
  }
  function cancelSearch() { view.controller?.abort(); view.controller = null; }
  function clearScope() { view.scope = null; view.history = []; }
  function openScope(scope) {
    if (getGate() || !entityId(scope.id)) return;
    if (view.scope?.kind === scope.kind && view.scope?.id === scope.id) return;
    view.history.push(snapshot());
    if (view.history.length > 12) view.history.shift();
    view.scope = {...scope, mode:"tracks"};
    bodyEl.scrollTop = 0;
    runSearch();
  }
  function scopeBack() {
    const leavingExplore=isExplore();
    const previous = view.history.pop();
    if (!previous) { clearScope(); runSearch(); return; }
    cancelSearch();
    const {scroll, ...rest} = previous;
    Object.assign(view, rest);
    render();
    bodyEl.scrollTop = scroll;
    if (view.status === "loading") runSearch();
    else (scopeEl.querySelector(".jm-scope-back") || (isHome()?homeBtn:leavingExplore?exploreOpen:searchToggle.button)).focus({preventScroll:true});
  }
  function renderDiscoveryLayout() {
    const blocked = Boolean(getGate() || view.scope);
    discoveryToolbar.hidden = blocked;
    syncListening();
    collectionLabel.textContent=t("collection");
    exploreLabel.textContent=t("explore");exploreOpen.title=t("spotlight")+" · "+t("recommendations");
    searchControls.hidden = blocked || !layout.search;
    mixContent.hidden = blocked || !layout.mix;
    mixEl.hidden = blocked || (!layout.mix && !view.mix);
    mixEl.setAttribute("aria-label",t("mixHeading"));
    for (const [key,control,labelKey] of [["search",searchToggle,"searchFilters"],["mix",mixToggle,"mixBrowse"]]) {
      const label = t(labelKey);
      control.label.textContent = label;
      control.button.setAttribute("aria-expanded",String(!blocked && layout[key]));
      control.button.title = `${t(layout[key] ? "hideControls" : "showControls")} ${label}`;
    }
  }
  function renderScope() {
    const scope = getGate() ? null : view.scope;
    scopeEl.hidden = !scope;
    renderDiscoveryLayout();
    studioNavigation();
    searchForm.hidden = tagsEl.hidden = Boolean(scope);
    filtersEl.hidden = Boolean(scope || view.mix);
    scopeEl.replaceChildren();
    if (!scope) return;
    if(isHome()){renderHome();return;}
    if(isStudio()){renderStudio();return;}
    if (isCollection()) {renderCollectionScope();return;}
    if (isExplore()) {renderExploreScope();return;}
    const back = createEl("button", "jm-btn jm-scope-back", "← " + t(view.history.length > 1 ? "scopeBack" : "backDiscovery"));
    back.type = "button"; back.addEventListener("click", scopeBack);
    const hero = createEl("div", "jm-scope-hero");
    const copy = createEl("div", "jm-scope-copy");
    copy.append(createEl("span", "jm-eyebrow", t(scope.kind === "artist" ? "artistType" : "albumType")),
      createEl("h3", "jm-scope-title", scope.name));
    if (scope.artist && scope.kind === "album") {
      if (entityId(scope.artistId)) copy.append(entityButton(scope.artist, t("openArtist"), () => openScope({kind:"artist",id:scope.artistId,name:scope.artist})));
      else copy.append(createEl("span", "jm-artist", scope.artist));
    }
    if (scope.date) copy.append(createEl("span", "jm-hint", (scope.kind === "artist" ? t("joinedSince") + " " : "") + scope.date));
    copy.append(sourceAnchor(entityLink(scope.kind,scope.id,scope.shareurl), t(scope.kind === "artist" ? "artistOriginal" : "albumOriginal")));
    hero.append(scopeImage(scope.image),copy);
    if(scope.kind==="artist")hero.append(favoriteButton("artists",scope.id,scope.name));
    scopeEl.append(back,hero);
    if (scope.kind === "artist") {
      const tabs = createEl("div", "jm-scope-tabs");
      for (const [mode,key] of [["tracks","tracksTab"],["albums","albumsTab"]]) {
        const tab = createEl("button", "jm-chip", t(key)); tab.type = "button";
        tab.setAttribute("aria-pressed", String(scope.mode === mode));
        tab.addEventListener("click", () => { if (scope.mode !== mode) {scope.mode=mode; runSearch();} });
        tabs.append(tab);
      }
      scopeEl.append(tabs);
    }
  }
  function buildAlbumRow(album) {
    const card = createEl("div", "jm-album-card"); card.setAttribute("role","listitem");
    const meta = createEl("div", "jm-meta");
    const id = entityId(album.id);
    const name = decodeHtml(album.name || "Album");
    if (id) {
      meta.append(entityButton(name,t("openAlbum"),() => openScope({kind:"album",id,name,image:album.image,date:album.releasedate,artist:decodeHtml(album.artist_name || view.scope?.name || ""),artistId:entityId(album.artist_id || view.scope?.id),shareurl:album.shareurl})));
      meta.append(sourceAnchor(entityLink("album",id,album.shareurl),t("albumOriginal")));
    } else meta.append(createEl("span","jm-name",name));
    if (album.releasedate) meta.append(createEl("span","jm-hint",String(album.releasedate)));
    card.append(scopeImage(album.image),meta);
    return card;
  }
  function buildResult(item) { if(isExplore()&&view.scope.mode==='spotlight')return buildSpotlightArtist(item); return isCollection() && view.scope.mode === "artists" ? buildFavoriteArtist(item) : view.scope?.mode === "albums" ? buildAlbumRow(item) : buildRow(item); }
  function listLabel() {
    if(isStudio())return t("studioResult");
    if(isExplore())return t(view.scope.mode==='spotlight'?'artistList':'recTracks');
    if (isCollection()) return view.scope.mode === "playlist" ? (collection.playlists.find(p=>p.id===view.scope.playlistId)?.name || t("playlists")) : t(view.scope.mode === "artists" ? "favoriteArtists" : "favoriteTracks");
    if (view.scope) return t(view.scope.mode === "albums" ? "albumsTab" : "tracksTab");
    if (view.mix) return t("mixHeading") + " · " + t(view.mix);
    if (view.query) return `${t("resultsFor")} “${view.query}”`;
    if (view.tag) return tagLabel(view.tag) + " · " + t(sortSelect.value === "releasedate_desc" ? "recent" : sortSelect.value === "popularity_week" ? "trending" : "allTime");
    return t(sortSelect.value === "releasedate_desc" ? "recent" : sortSelect.value === "popularity_week" ? "trending" : "allTime");
  }

  function syncChips() {
    for (const chip of chipEls) {
      const active = !view.mix && !view.query && chip.dataset.tag === view.tag;
      chip.setAttribute("aria-pressed", String(active));
    }
  }

  function markPlaying() {
    for (const row of listEl.querySelectorAll(".jm-row")) {
      const on = Boolean(view.playingUrl) && row.dataset.stream === view.playingUrl;
      row.classList.toggle("is-playing", on);
      if (on) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    }
  }

  function updateMore() {
    moreBtn.hidden = !view.hasMore;
    moreBtn.disabled = false;
    moreBtn.textContent = t(view.scope?.mode === "albums" ? "moreAlbums" : "loadMore");
  }

  function renderMixControls() {
    renderDiscoveryLayout();
    mixHeading.textContent=t("mixHeading");mixHint.textContent=t("mixHint");
    for (const {mix,card,name,desc} of mixCards) {
      name.textContent=t(mix.id);desc.textContent=t(mix.id+"Desc");
      card.setAttribute("aria-pressed",String(view.mix===mix.id));
      card.disabled=Boolean(getGate());
    }
    mixActions.hidden=!view.mix || Boolean(view.scope);
    mixExit.textContent=t("mixExit");
    const count=mixCandidates().length;
    mixQueue.textContent=`${t("mixAdd")} (${count})`;
    mixQueue.disabled=Boolean(getGate() || view.scope || view.status!=="ready" || !count || typeof core.createStreamFile!=="function" || typeof core.addFiles!=="function");
    mixLimit.textContent=t("mixLimit");
  }
  function mixCandidates() {
    if (!view.mix || view.scope || getGate()) return [];
    const seen=new Set((core.getFiles?.() || []).map(f=>f?._streamUrl));
    const ids=new Set((core.getFiles?.() || []).map(f=>String(f?._jamendoId||"")));const result=[];
    for(const track of view.tracks) {
      const url=officialStream(track.audio),id=entityId(track.id);
      if(!url || seen.has(url) || (id && ids.has(id))) continue;
      seen.add(url);if(id) ids.add(id);result.push(track);
      if(result.length>=PAGE_SIZE) break;
    }
    return result;
  }
  function createJamendoItem(track) {
    const url=officialStream(track.audio);
    if(!url) return null;
    const title=decodeHtml(track.name || "Track"),artist=decodeHtml(track.artist_name || "Jamendo");
    const item = core.createStreamFile(url,`${artist} — ${title}`,{
      title,artist,source:"jamendo",jamendoId:track.id,shareurl:trackLink(track),
      license:parseLicense(track.license_ccurl)?.url || "",duration:Number(track.duration) || 0,image:officialStream(track.album_image) || officialStream(track.image)
    });
    if(item)item._jmGenres=(Array.isArray(track.musicinfo?.tags?.genres)?track.musicinfo.tags.genres:[]).filter(g=>TAGS.includes(g)).slice(0,1);
    return item;
  }
  function enqueueMix() {
    if(mixQueue.disabled || getGate() || view.scope || view.status!=="ready") return;
    const tracks=mixCandidates();
    if(!tracks.length) {core.showToast?.(t("mixNone"),"info",2000);renderMixControls();return;}
    try {
      const items=tracks.map(createJamendoItem).filter(Boolean);
      if(items.length) {core.addFiles(items);core.showToast?.(`${t("mixAdded")}: ${items.length}`,"success",2000);}
    } catch {core.showToast?.(t("mixFailed"),"error",2500);}
    renderMixControls();
  }
  // ─── Redare / coadă ───
  function enqueueTrack(track, playNow = false) {
    if (!prefs.enabled) {
      core.showToast?.(t("disabledHint"), "info", 2200);
      return;
    }
    const streamUrl = officialStream(track.audio);
    if (!streamUrl) { core.showToast?.(t("noStream"), "info", 3000); return; }
    if (
      !streamUrl ||
      typeof core.createStreamFile !== "function" ||
      typeof core.addFiles !== "function"
    ) {
      return;
    }

    const cleanTitle = decodeHtml(track.name || "Track");
    const cleanArtist = decodeHtml(track.artist_name || "Jamendo");
    const label = `${cleanArtist} — ${cleanTitle}`;

    // Evităm dublurile în coadă
    const currentFiles = core.getFiles?.() || [];
    const existing = currentFiles.find((f) => f?._streamUrl === streamUrl || (entityId(track.id) && f?._jamendoId === entityId(track.id)));
    if (existing) {
      const idx = currentFiles.indexOf(existing);
      if (playNow && idx >= 0 && typeof core.select === "function") {
        existing._streamUrl = streamUrl;

        core.select(idx, true);
        return;
      }
      core.showToast?.(`${t("alreadyQueued")} ${label}`, "info", 2000);
      return;
    }

    const item = createJamendoItem(track);
    if (!item) return;
    core.addFiles([item]);
    renderMixControls();
    if(isCollection()) renderScope();
    if (playNow && typeof core.select === "function") {
      const files = core.getFiles?.() || [];
      const idx = files.indexOf(item);
      if (idx >= 0) {

        core.select(idx, true);
        return;
      }
    }
    core.showToast?.(`${t("addedToast")} ${label}`, "success", 2000);
  }

  // ─── Randare ───
  function buildRow(track) {
    const name = decodeHtml(track.name || "Untitled");
    const artist = decodeHtml(track.artist_name || "");
    const album = decodeHtml(track.album_name || "");

    const row = createEl("div", "jm-row");
    row.setAttribute("role", "listitem");
    row.tabIndex = 0;
    row.dataset.stream = officialStream(track.audio);

    // Copertă (cu overlay de play și indicator "se redă")
    const cover = createEl("div", "jm-cover");
    const art = createEl("span", "jm-cover-art");
    const coverUrl = track.album_image || track.image;
    if (coverUrl) {
      const img = document.createElement("img");
      img.src = coverUrl;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => art.replaceChildren(icon("note", 22)), {
        once: true,
      });
      art.append(img);
    } else {
      art.append(icon("note", 22));
    }
    const coverPlay = createEl("span", "jm-cover-play");
    coverPlay.append(icon("play", 20));
    const eq = createEl("span", "jm-eq");
    eq.setAttribute("aria-hidden", "true");
    eq.append(
      document.createElement("i"),
      document.createElement("i"),
      document.createElement("i"),
    );
    cover.append(art, coverPlay, eq);

    // Titlu + artist/album + licență
    const meta = createEl("div", "jm-meta");
    const nameEl = createEl("div", "jm-name", name);
    nameEl.title = name;
    const sub = createEl("div", "jm-sub");
    if (artist) {
      const artistId = entityId(track.artist_id);
      sub.append(artistId ? entityButton(artist,t("openArtist"),() => openScope({kind:"artist",id:artistId,name:artist})) : createEl("span","jm-artist",artist));
    }
    if (album) {
      if (artist) sub.append(createEl("span","", "·"));
      const albumId = entityId(track.album_id);
      sub.append(albumId ? entityButton(album,t("openAlbum"),() => openScope({kind:"album",id:albumId,name:album,image:track.album_image || track.image,artist,artistId:entityId(track.artist_id)})) : createEl("span","jm-artist",album));
    }

    const license = parseLicense(track.license_ccurl);
    if (license) {
      const cc = createEl("a", "jm-cc");
      cc.href = license.url;
      cc.target = "_blank";
      cc.rel = "noopener noreferrer";
      cc.title = `${t("licenseLabel")}: CC ${license.type}`.trim();
      cc.append("CC");
      if (license.type) {
        cc.append(createEl("span", "jm-cc-type", ` ${license.type}`));
      }
      cc.addEventListener("click", (e) => e.stopPropagation());
      sub.append(cc);
    }
    meta.append(nameEl, sub);
    const sourceUrl = trackLink(track);
    if (sourceUrl) {
      const original = createEl("a", "jm-original", t("openOriginal") + " ↗");
      original.href = sourceUrl;
      original.target = "_blank";
      original.rel = "noopener noreferrer";
      original.addEventListener("click", e => e.stopPropagation());
      meta.append(original);
    }

    const durEl = createEl("span", "jm-dur", formatDuration(track.duration));

    // Acțiuni
    const actions = createEl("div", "jm-actions");
    const playBtn = createEl("button", "jm-iconbtn jm-iconbtn-accent");
    playBtn.type = "button";
    playBtn.disabled = !row.dataset.stream;
    playBtn.title = t("playNow");
    playBtn.setAttribute("aria-label", `${t("playNow")}: ${name}`);
    playBtn.append(icon("play", 16));
    playBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      enqueueTrack(track, true);
    });

    const queueBtn = createEl("button", "jm-iconbtn");
    queueBtn.type = "button";
    queueBtn.disabled = !row.dataset.stream;
    queueBtn.title = t("addQueue");
    queueBtn.setAttribute("aria-label", `${t("addQueue")}: ${name}`);
    queueBtn.append(icon("queue", 18));
    queueBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      enqueueTrack(track, false);
    });
    actions.append(playBtn, queueBtn);
    const id=entityId(track.id);
    if(id){
      actions.append(favoriteButton('tracks',id,name));
      const inPlaylist=isCollection()&&view.scope.mode==='playlist';
      const playlistButton=collectionButton('',()=>{
        if(inPlaylist){const pid=view.scope.playlistId;if(saveCollection(c=>{const p=c.playlists.find(x=>x.id===pid);if(p)p.tracks=p.tracks.filter(x=>x!==id);}))refreshCollection();}
        else openPlaylistPicker(track);
      },'jm-iconbtn jm-playlist-action');playlistButton.append(icon(inPlaylist?'close':'playlist',17));playlistButton.title=t(inPlaylist?'removePlaylistTrack':'savePlaylist')+': '+name;playlistButton.setAttribute('aria-label',playlistButton.title);actions.append(playlistButton);
    }

    row.addEventListener("click", () => {if(row.dataset.stream)enqueueTrack(track, true);});
    row.addEventListener("keydown", (e) => {
      if (e.target !== row) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        enqueueTrack(track, true);
      }
    });

    row.append(cover, meta, durEl, actions);
    return row;
  }

  function renderSkeleton() {
    const rows = [];
    for (let i = 0; i < 8; i++) {
      const row = createEl("div", "jm-row is-skeleton");
      row.setAttribute("aria-hidden", "true");
      const cover = createEl("span", "jm-skel jm-skel-cover");
      const meta = createEl("div", "jm-meta");
      meta.append(
        createEl("span", "jm-skel jm-skel-line"),
        createEl("span", "jm-skel jm-skel-line is-short"),
      );
      row.append(cover, meta);
      rows.push(row);
    }
    listEl.replaceChildren(...rows);
  }

  function fillState(kind) {
    const cfg = {
      disabled: {
        icon: "power",
        title: t("disabledTitle"),
        text: t("disabledHint"),
        action: {
          label: t("enableCta"),
          run: () =>
            applyPrefs({ enabled: true }),
        },
      },
      empty: {
        icon: "empty",
        title: t(isCollection()?"emptyCollection":view.scope?.mode === "albums" ? "noAlbums" : "emptyTitle"),
        text: isExplore()&&view.scope.mode==='recommendations'?t('recNoMatch'):isCollection()?t("emptyCollectionHint"):view.scope?.mode === "albums" ? "" : t("noResults"),
        action: isExplore()&&view.hasMore?{label:t('loadMore'),run:()=>runSearch({append:true})}:null,
      },
      error: {
        icon: "alert",
        title: t("errorTitle"),
        text: view.errorKind === "rate" ? t("rateLimit") : view.errorKind === "api" ? t("apiError") : t("networkError"),
        action: { label: t("retry"), run: () => runSearch() },
      },
    }[kind];
    if (!cfg) return;

    const ico = createEl("span", "jm-state-ico");
    ico.append(icon(cfg.icon, 24));
    stateEl.append(
      ico,
      createEl("h3", "jm-state-title", cfg.title),
      createEl("p", "jm-state-text", cfg.text),
    );

    if (cfg.action || cfg.link) {
      const actions = createEl("div", "jm-state-actions");
      if (cfg.action) {
        const btn = createEl(
          "button",
          "jm-btn jm-btn-primary",
          cfg.action.label,
        );
        btn.type = "button";
        btn.addEventListener("click", cfg.action.run);
        actions.append(btn);
      }
      if (cfg.link) {
        const a = createEl("a", "jm-link", cfg.link.label);
        a.href = cfg.link.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        actions.append(a);
      }
      stateEl.append(actions);
    }
  }

  function render() {
    renderScope();
    syncChips();
    renderMixControls();
    const gate = getGate();
    let stateKey = gate;
    if (!stateKey && !view.tracks.length) {
      if (view.status === "error") stateKey = "error";
      else if (view.status === "empty") stateKey = "empty";
    }
    const loading = !gate && view.status === "loading" && !view.tracks.length;

    stateEl.replaceChildren();
    stateEl.hidden = !stateKey;
    listEl.hidden = Boolean(stateKey);
    listEl.setAttribute("aria-busy", String(loading));

    if (stateKey) {
      labelEl.hidden = true;
      listEl.replaceChildren();
      moreBtn.hidden = true;
      fillState(stateKey);
      return;
    }
    if (loading) {
      labelEl.hidden = false;
      labelEl.textContent = t("searching");
      renderSkeleton();
      moreBtn.hidden = true;
      return;
    }
    if (view.tracks.length) {
      labelEl.hidden = false;
      labelEl.textContent = listLabel();
      listEl.replaceChildren(...view.tracks.map(buildResult));
      markPlaying();
      updateMore();
      return;
    }
    labelEl.hidden = true;
    listEl.replaceChildren();
    moreBtn.hidden = true;
  }

  // ─── Căutare ───
  async function runSearch(opts = {}) {
    const append = opts.append === true;
    if ("query" in opts || "tag" in opts || "mix" in opts) {
      clearScope();
      view.mix=MIXES.some(m=>m.id===opts.mix)?opts.mix:"";
      if(view.mix) {view.query="";view.tag="";searchInput.value="";}
    }

    if (!append) {
      if ("query" in opts) {
        view.query = String(opts.query || "").trim();
        searchInput.value = view.query;
      }
      if ("tag" in opts) view.tag = opts.tag || "";
      clearBtn.hidden = !searchInput.value;
      syncChips();
    }

    if(isHome()&&!getGate()){render();return;}
    if (getGate()) {
      view.controller?.abort();
      view.controller = null;
      view.status = "idle";
      render();
      return;
    }
    if (append && (view.controller || !view.hasMore)) return;

    view.controller?.abort();
    const controller = new AbortController();
    view.controller = controller;

    if (append) {
      moreBtn.disabled = true;
      moreBtn.textContent = t("loadingMore");
    } else {
      view.tracks = [];
      view.offset = 0;
      view.hasMore = false;
      view.status = "loading";
      render();
    }

    try {
      if(isStudio()){await searchStudio(controller);return;}
      if(isCollection()){await searchCollection(append,controller);return;}
      if(isExplore()){await searchExplore(append,controller);return;}
      const params = new URLSearchParams({
        client_id: activeClientId(),
        format: "json",
        limit: String(PAGE_SIZE),
        offset: String(append ? view.offset : 0),
        audioformat: "mp32",
        imagesize: "200",
        include: "musicinfo",
        type: "single albumtrack",
      });
      const scope = view.scope;
      let endpoint = API_BASE;
      if (scope) {
        params.set(scope.kind === "artist" ? "artist_id" : "album_id", scope.id);
        if (scope.mode === "albums") {
          endpoint = "https://api.jamendo.com/v3.0/albums/";
          params.delete("audioformat"); params.delete("include"); params.delete("type");
          params.set("type", "album single");
          params.set("order", "releasedate_desc");
        } else params.set("order", scope.kind === "artist" ? "popularity_week" : "id_asc");
      } else if (view.mix) {
        const mix=MIXES.find(m=>m.id===view.mix);
        if(mix) {
          params.set("fuzzytags",mix.tags);
          if(mix.speed) params.set("speed",mix.speed);
          if(mix.vocal) params.set("vocalinstrumental",mix.vocal);
          if(mix.acoustic) params.set("acousticelectric",mix.acoustic);
        }
      } else {
        if (view.query) params.set("search", view.query);
        if (view.tag) params.set("tags", view.tag);
        if (vocalSelect.value) params.set("vocalinstrumental", vocalSelect.value);
        if (!view.query) params.set("order", sortSelect.value || "popularity_week");
      }
      const res = await fetch(`${endpoint}?${params.toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        if (res.status === 401 || res.status === 403) err.kind = "api";
        if (res.status === 429) err.kind = "rate";
        throw err;
      }
      const data = await res.json();
      if (data?.headers?.status === "failed") {
        const err = new Error(data.headers.error_message || "Jamendo API");
        err.kind = "api";
        throw err;
      }
      if (controller !== view.controller) return;

      const results = Array.isArray(data?.results) ? data.results : [];
      view.offset += results.length;
      view.hasMore = results.length >= PAGE_SIZE;

      if (append) {
        const known = new Set(view.tracks.map((x) => x.id));
        const fresh = results.filter((x) => !known.has(x.id));
        view.tracks.push(...fresh);
        listEl.append(...fresh.map(buildResult));
        markPlaying();
        updateMore();
        renderMixControls();
      } else {
        view.tracks = results;
        view.status = results.length ? "ready" : "empty";
        render();
      }
      // Optional artist metadata; failure must not discard successful track/album results.
      if (!append && scope?.kind === "artist" && !scope.profileAttempted) {
        scope.profileAttempted = true;
        try {
          const profileParams = new URLSearchParams({client_id:activeClientId(),format:"json",id:scope.id,limit:"1"});
          const response = await fetch(`https://api.jamendo.com/v3.0/artists/?${profileParams}`, {signal:controller.signal,cache:"no-store"});
          if (response.ok) {
            const profile = (await response.json())?.results?.[0];
            if (controller === view.controller && view.scope === scope && entityId(profile?.id) === scope.id) {
              scope.name = decodeHtml(profile.name || scope.name);
              scope.image = profile.image || scope.image;
              scope.date = profile.joindate;
              scope.shareurl = profile.shareurl;
              renderScope();
            }
          }
        } catch { /* profile metadata is optional */ }
      }
    } catch (err) {
      if (err?.name === "AbortError" || controller !== view.controller) return;
      if (append) {
        core.showToast?.(t(err?.kind === "rate" ? "rateLimit" : "networkError"), "error");
        updateMore();
      } else {
        view.status = "error";
        view.errorKind = err?.kind === "rate" ? "rate" : err?.kind === "api" ? "api" : "network";
        render();
      }
    } finally {
      if (view.controller === controller) view.controller = null;
    }
  }

  function maybeSearch() {
    if (
      isOpen &&
      !isHome() && !isStudio() &&
      !getGate() &&
      !view.tracks.length &&
      view.status !== "loading" && !((isCollection()||isExplore()) && view.status === "empty")
    ) {
      runSearch();
    }
  }

  function applyPrefs(next) {
    if (!next.enabled) {
      closeImmersive();
      if(session)stopRadio("radioStopped");
      sample=null;if(dirty)persistStats();
      clearScope();
      view.mix="";
      view.controller?.abort();
      view.controller = null;
      view.tracks = [];
      view.status = "idle";
      view.offset = 0;
      view.hasMore = false;
    }
    if(next.enabled&&!prefs.enabled){view.scope={kind:"home"};view.status="idle";}
    savePrefs(next);
    maybeSearch();
  }

  // ─── Evenimente UI ───
  enableInput.addEventListener("change", () => {
    applyPrefs({ enabled: enableInput.checked });
  });

  searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    runSearch({ query: searchInput.value, tag: "" });
  });
  searchInput.addEventListener("input", () => {
    clearBtn.hidden = !searchInput.value;
  });
  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    clearBtn.hidden = true;
    searchInput.focus();
    if (view.query) runSearch({ query: "", tag: "" });
  });
  for (const chip of chipEls) {
    chip.addEventListener("click", () =>
      runSearch({ query: "", tag: chip.dataset.tag || "" }),
    );
  }
  moreBtn.addEventListener("click", () => runSearch({ append: true }));
  sortSelect.addEventListener("change", () => runSearch());
  vocalSelect.addEventListener("change", () => runSearch());

  // Înapoi la player: închide panoul, restaurează playerul și urcă în pagină
  backBtn.addEventListener("click", () => {
    if (desktop) { desktop.close(); return; }
    setJamendoOpen(false);
    window.scrollTo({ top: 0 });
    (simpleJamendoTab || fullJamendoBtn)?.focus({ preventScroll: true });
  });

  // Evidențiem piesa care se redă acum
  document.addEventListener("sapira:streamselect", (e) => {
    view.playingUrl = e.detail?.file?._streamUrl || "";
    markPlaying();
  });

  // Alegem containerul activ în funcție de modul vizibil (Simple sau Full)
  function getTargetHost() {
    if (desktop) return desktop.host;
    const simpleSection = document.getElementById("simple");
    const isSimpleVisible =
      simpleSection &&
      getComputedStyle(simpleSection).display !== "none" &&
      document.body.classList.contains("simple-view");

    if (isSimpleVisible) {
      return document.querySelector("#simple .s-workspace") || simpleSection;
    }
    return (
      document.querySelector(".player-shell .workspace .player-wrap") ||
      document.querySelector(".player-shell")
    );
  }

  function setHiddenWithBackup(el, hidden) {
    if (!el || el === panel) return;
    if (hidden) {
      if (!el.hasAttribute("data-jamendo-was-hidden")) {
        el.setAttribute("data-jamendo-was-hidden", el.hidden ? "1" : "0");
      }
      el.hidden = true;
    } else if (el.hasAttribute("data-jamendo-was-hidden")) {
      el.hidden = el.getAttribute("data-jamendo-was-hidden") === "1";
      el.removeAttribute("data-jamendo-was-hidden");
    }
  }

  function setJamendoOpen(open) {
    isOpen = Boolean(open);
    if(!isOpen)closeImmersive();
    queueMiniUpdate();
    const host = getTargetHost();

    if (isOpen && host) {
      if (panel.parentElement !== host) {
        host.prepend(panel);
      }
      panel.hidden = false;

      if (!desktop) Array.from(host.children).forEach((child) => {
        if (child !== panel) {
          setHiddenWithBackup(child, true);
        }
      });

      if (simpleJamendoTab) {
        simpleJamendoTab.setAttribute("aria-pressed", "true");
        simpleJamendoTab.classList.add("active");
      }
      if (fullJamendoBtn) {
        fullJamendoBtn.setAttribute("aria-pressed", "true");
        fullJamendoBtn.classList.add("active");
      }

      syncUI();
      maybeSearch();
    } else {
      panel.hidden = true;
      if (!desktop && panel.parentElement) {
        Array.from(panel.parentElement.children).forEach((child) => {
          if (child !== panel) {
            setHiddenWithBackup(child, false);
          }
        });
      }
      if (simpleJamendoTab) {
        simpleJamendoTab.setAttribute("aria-pressed", "false");
        simpleJamendoTab.classList.remove("active");
      }
      if (fullJamendoBtn) {
        fullJamendoBtn.setAttribute("aria-pressed", "false");
        fullJamendoBtn.classList.remove("active");
      }
    }
  }

  simpleJamendoTab?.addEventListener("click", () => setJamendoOpen(!isOpen));
  fullJamendoBtn?.addEventListener("click", () => setJamendoOpen(!isOpen));

  // Când se apasă Muzică, Radio, Bibliotecă, Coadă sau Studio în Simple View, închidem panoul Jamendo
  document
    .querySelectorAll("#simple .sh-primary button:not(#s-jamendo)")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        if (isOpen) setJamendoOpen(false);
      });
    });

  const desktopSettings = desktop && collectionButton("Client ID", () => {
    const save = { en: "Save", ro: "Salvează", it: "Salva" };
    openTextDialog({
      label: "Jamendo Client ID",
      action: save[core.getLanguage()] || save.en,
      value: savedClientId,
      maxLength: 64,
      validate: (id) => !id || /^[a-z0-9]{6,64}$/i.test(id),
      onSave: (id) => {
        if (id === savedClientId) return;
        savedClientId = id;
        CLIENT_ID = id || desktop.defaultClientId;
        if (session) stopRadio();
        cancelSearch();
        savePrefs(prefs);
        openHome();
      },
    });
  });
  if (desktopSettings) headActions.prepend(desktopSettings);

  function syncUI() {
    queueMiniUpdate();
    if (simpleJamendoTab) simpleJamendoTab.textContent = t("tabLabel");
    if (fullJamendoBtn) fullJamendoBtn.textContent = t("tabLabel");

    backLabel.textContent = t("back");
    backBtn.title = t("back");
    eyebrowEl.textContent = t("eyebrow");
    titleEl.textContent = t("title");
    subEl.textContent = t("discover");
    setOptions(sortSelect, [["popularity_week", "trending"], ["releasedate_desc", "recent"], ["popularity_total", "allTime"]]);
    setOptions(vocalSelect, [["", "allTypes"], ["instrumental", "instrumental"], ["vocal", "vocal"]]);
    sortSelect.setAttribute("aria-label", t("discover"));
    vocalSelect.setAttribute("aria-label", t("allTypes"));
    sortSelect.disabled = vocalSelect.disabled = !prefs.enabled;

    enableText.textContent = t("enableShort");
    enableInput.setAttribute("aria-label", t("enableLabel"));
    enableInput.checked = prefs.enabled;

    searchForm.setAttribute("aria-label", t("searchBtn"));
    searchInput.placeholder = t("searchPlaceholder");
    searchInput.disabled = !prefs.enabled;
    searchBtn.textContent = t("searchBtn");
    searchBtn.disabled = !prefs.enabled;
    clearBtn.title = t("clear");
    clearBtn.setAttribute("aria-label", t("clear"));

    for (const chip of chipEls) {
      chip.textContent = chip.dataset.tag
        ? tagLabel(chip.dataset.tag)
        : t("popular");
      chip.disabled = !prefs.enabled;
    }
    syncChips();

    footEl.replaceChildren(t("attrPre"));
    const siteLink = createEl("a", "jm-link", "Jamendo");
    siteLink.href = SITE_URL;
    siteLink.target = "_blank";
    siteLink.rel = "noopener noreferrer";
    footEl.append(siteLink, t("attrPost"));

    render();
  }

  const getJamendoCommands = () => {
    const lang = core.getLanguage?.() || "ro";
    const isEn = lang === "en";
    const isIt = lang === "it";

    return [
      {
        id: "jamendo.open",
        label: isEn
          ? "Jamendo: Open tab"
          : isIt
            ? "Jamendo: Apri scheda"
            : "Jamendo: Deschide tab-ul",
        keywords: ["jamendo", "music", "muzica", "musica", "tab"],
        run: () => setJamendoOpen(true),
      },
      {
        id: "jamendo.toggle",
        label: isEn
          ? `Jamendo: Toggle (${prefs.enabled ? "ON" : "OFF"})`
          : isIt
            ? `Jamendo: Attiva/Disattiva (${prefs.enabled ? "ON" : "OFF"})`
            : `Jamendo: Comută (${prefs.enabled ? "ON" : "OFF"})`,
        keywords: ["jamendo", "toggle", "on", "off", "comuta"],
        run: () => applyPrefs({ ...prefs, enabled: !prefs.enabled }),
      },
    ];
  };

  document.addEventListener("sapira:lang", syncUI);
  syncUI();

  return {
    isEnabled: () => prefs.enabled,
    setEnabled: (enabled) => applyPrefs({ ...prefs, enabled: Boolean(enabled) }),
    toggle: () => applyPrefs({ ...prefs, enabled: !prefs.enabled }),
    // Compatibility with older Sapira integrations; the public application ID is fixed.
    setClientId: () => CLIENT_ID,
    getCommands: getJamendoCommands,
    search: (query = "") => runSearch({ query: query || "", tag: "" }),
    open: () => setJamendoOpen(true),
    close: () => setJamendoOpen(false),
  };
  }

  if (typeof document === "undefined") return;
  if (window.__sapiraCore) window.__sapiraJamendo = createJamendo(window.__sapiraCore);
  else window.createSapiraJamendo = createJamendo;
})();
