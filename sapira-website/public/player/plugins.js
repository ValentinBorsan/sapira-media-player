/* Sapira Web — Official Plugins, Anti-Piracy Guard, Visualizers & LibriVox Audiobooks */
(() => {
  "use strict";
  const core = window.__sapiraCore;
  if (!core) return;

  const STORAGE_KEY = "sapira.web.plugins.v1";

  const IDS = {
    ANALOG_VU: "org.sapira.analog-vu",
    LIBRIVOX: "org.sapira.librivox",
    SPECTRUM_RACK: "org.sapira.spectrum-rack",
    SOLARIS: "org.sapira.solaris-theme",
    STUDIO_CONSOLE: "org.sapira.studio-console",
  };

  const DEFAULT_ENABLED = {
    [IDS.ANALOG_VU]: true,
    [IDS.LIBRIVOX]: true,
    [IDS.SPECTRUM_RACK]: false,
    [IDS.SOLARIS]: false,
    [IDS.STUDIO_CONSOLE]: false,
  };

  const BLOCKED_COPYRIGHT_TERMS = [
    "piratebay", "1337x", "rarbg", "yts.", "yify", "nyaa.si", "rutracker", "filelist",
    "torrent", "magnet:", "warez", "cracked", "keygen", "streamrip", "yt-dlp", "youtube-dl",
    "spotify-dl", "spotdl", "deezer-dl", "deemix", "tidal-dl", "widevine", "drm-bypass",
    "drm bypass", "remove drm", "mp3skull", "mp3juices", "y2mate", "flvto", "savefrom",
    "ssyoutube", "snaptube", "fmovies", "123movies", "putlocker", "soap2day", "cuevana",
    "pelisplus", "sci-hub", "libgen", "z-lib", "annas-archive",
  ];

  const BLOCKED_COMMERCIAL_DOMAINS = [
    "spotify.com", "music.apple.com", "tidal.com", "deezer.com", "qobuz.com",
    "netflix.com", "disneyplus.com", "hbomax.com", "max.com", "primevideo.com",
    "hulu.com", "youtube.com", "youtu.be", "music.youtube.com", "soundcloud.com",
    "audible.com",
  ];

  const CODE_INJECTION_PATTERNS = [
    /<script[\s>]/i,
    /javascript:/i,
    /data:text\/html/i,
    /\beval\s*\(/i,
    /\bnew\s+Function\s*\(/i,
  ];

  const I18N = {
    ro: {
      eyebrow: "SAPIRA · PLUGINURI",
      title: "Pluginuri",
      policy: "Protecție activă: doar pluginuri declarate legal (CC / domeniu public / surse HTTPS). Pluginurile care implică piraterie, DRM bypass sau platforme comerciale sunt blocate automat.",
      installJson: "+ Încarcă plugin .json",
      openAudiobooks: "Deschide Cărți audio",
      officialSec: "Pluginuri oficiale Sapira",
      userSec: "Pluginuri instalate de utilizator",
      noUserPlugins: "Nu ai încărcat încă niciun plugin .json personalizat.",
      play: "Redă",
      useScene: "Activează scena",
      uninstall: "Dezinstalează",
      installedOk: "Plugin instalat cu succes:",
      blockedPrefix: "Blocat (drepturi de autor): ",
      invalidPrefix: "Plugin respins: ",
      abEyebrow: "LIBRIVOX · DOMENIU PUBLIC",
      abTitle: "Cărți audio",
      abSearchPh: "Caută titlu sau autor în LibriVox…",
      abSearch: "Caută",
      abBack: "← Înapoi la cărți",
      abLoading: "Se încarcă catalogul LibriVox…",
      abCuratedNote: "Se afișează colecția clasică LibriVox (domeniu public).",
      abNoBooks: "Nu s-au găsit cărți pentru căutarea ta.",
      plugins: {
        [IDS.ANALOG_VU]: {
          name: "Analog VU & Scope",
          tag: "Vizualizator · Activ implicit",
          desc: "Două VU-metre analogice stereo cu ac iluminat + osciloscop fosfor reactiv în timp real.",
        },
        [IDS.LIBRIVOX]: {
          name: "LibriVox Audiobooks",
          tag: "Sursă audio · Domeniu public",
          desc: "Cărți audio clasice 100% legale din catalogul public LibriVox, cu capitole redate direct pe scenă.",
        },
        [IDS.SPECTRUM_RACK]: {
          name: "Neon Spectrum Rack",
          tag: "Vizualizator · Opțional",
          desc: "Analizor spectral LED pe 12 benzi cu peak-hold + vectorscop stereo Lissajous.",
        },
        [IDS.SOLARIS]: {
          name: "Solaris Aurora Theme",
          tag: "Temă · Opțional",
          desc: "Temă cromatică caldă Chihlimbar & Ametist pentru întregul player web.",
        },
        [IDS.STUDIO_CONSOLE]: {
          name: "Studio Console Dock",
          tag: "Bară redare & volum · Opțional",
          desc: "Transformă bara de redare și faderul de volum într-o consolă de studio anodizată.",
        },
      },
    },
    en: {
      eyebrow: "SAPIRA · PLUGINS",
      title: "Plugins",
      policy: "Active guard: only legal, declarative plugins (CC / public domain / HTTPS sources) are allowed. Piracy, DRM bypass, or commercial platform scrapers are blocked automatically.",
      installJson: "+ Load .json plugin",
      openAudiobooks: "Open Audiobooks",
      officialSec: "Official Sapira Plugins",
      userSec: "User-installed Plugins",
      noUserPlugins: "No custom .json plugins installed yet.",
      play: "Play",
      useScene: "Use scene",
      uninstall: "Uninstall",
      installedOk: "Plugin installed:",
      blockedPrefix: "Blocked (copyright policy): ",
      invalidPrefix: "Plugin rejected: ",
      abEyebrow: "LIBRIVOX · PUBLIC DOMAIN",
      abTitle: "Audiobooks",
      abSearchPh: "Search LibriVox titles or authors…",
      abSearch: "Search",
      abBack: "← Back to books",
      abLoading: "Loading LibriVox catalog…",
      abCuratedNote: "Showing curated LibriVox public-domain classics.",
      abNoBooks: "No audiobooks found for your search.",
      plugins: {
        [IDS.ANALOG_VU]: {
          name: "Analog VU & Scope",
          tag: "Visualizer · On by default",
          desc: "Dual illuminated stereo analog VU needles + live phosphor oscilloscope.",
        },
        [IDS.LIBRIVOX]: {
          name: "LibriVox Audiobooks",
          tag: "Audio Source · Public Domain",
          desc: "100% legal public-domain classic audiobooks from LibriVox with direct chapter playback.",
        },
        [IDS.SPECTRUM_RACK]: {
          name: "Neon Spectrum Rack",
          tag: "Visualizer · Optional",
          desc: "12-band segmented LED spectrum analyzer with peak-hold + Lissajous stereo vectorscope.",
        },
        [IDS.SOLARIS]: {
          name: "Solaris Aurora Theme",
          tag: "Theme · Optional",
          desc: "Warm Amber & Amethyst studio palette applied across the web player.",
        },
        [IDS.STUDIO_CONSOLE]: {
          name: "Studio Console Dock",
          tag: "Playback & Volume · Optional",
          desc: "Transforms the playback bar and volume slider into an anodized studio console deck.",
        },
      },
    },
    it: {
      eyebrow: "SAPIRA · PLUGIN",
      title: "Plugin",
      policy: "Protezione attiva: sono ammessi solo plugin dichiarativi legali (CC / dominio pubblico / HTTPS). Pirateria, bypass DRM o piattaforme commerciali sono bloccati automaticamente.",
      installJson: "+ Carica plugin .json",
      openAudiobooks: "Apri Audiolibri",
      officialSec: "Plugin ufficiali Sapira",
      userSec: "Plugin installati dall'utente",
      noUserPlugins: "Nessun plugin .json personalizzato installato.",
      play: "Riproduci",
      useScene: "Usa scena",
      uninstall: "Disinstalla",
      installedOk: "Plugin installato:",
      blockedPrefix: "Bloccato (copyright): ",
      invalidPrefix: "Plugin rifiutato: ",
      abEyebrow: "LIBRIVOX · DOMINIO PUBBLICO",
      abTitle: "Audiolibri",
      abSearchPh: "Cerca titoli o autori su LibriVox…",
      abSearch: "Cerca",
      abBack: "← Torna ai libri",
      abLoading: "Caricamento catalogo LibriVox…",
      abCuratedNote: "Collezione classica LibriVox (dominio pubblico).",
      abNoBooks: "Nessun audiolibro trovato.",
      plugins: {
        [IDS.ANALOG_VU]: {
          name: "Analog VU & Scope",
          tag: "Visualizzatore · Attivo",
          desc: "Doppio VU-meter analogico stereo illuminato + oscilloscopio al fosforo in tempo reale.",
        },
        [IDS.LIBRIVOX]: {
          name: "LibriVox Audiobooks",
          tag: "Fonte audio · Dominio pubblico",
          desc: "Audiolibri classici 100% legali dal catalogo pubblico LibriVox con capitoli diretti.",
        },
        [IDS.SPECTRUM_RACK]: {
          name: "Neon Spectrum Rack",
          tag: "Visualizzatore · Opzionale",
          desc: "Analizzatore spettrale LED a 12 bande + vettorscopio stereo Lissajous.",
        },
        [IDS.SOLARIS]: {
          name: "Solaris Aurora Theme",
          tag: "Tema · Opzionale",
          desc: "Palette calda Ambra e Ametista applicata all'intero player web.",
        },
        [IDS.STUDIO_CONSOLE]: {
          name: "Studio Console Dock",
          tag: "Barra e volume · Opzionale",
          desc: "Trasforma la barra di riproduzione e il volume in una console da studio anodizzata.",
        },
      },
    },
  };

  // Curated 100% legal public-domain LibriVox classics (hosted on Internet Archive) as instant fallback
  const CURATED_LIBRIVOX = [
    {
      id: "curated-art-of-war",
      title: "The Art of War",
      author: "Sun Tzu",
      language: "English",
      totalTime: "1:18:00",
      chapters: [
        { title: "01 - Laying Plans", url: "https://archive.org/download/art_of_war_librivox/art_of_war_01-02_sun_tzu_64kb.mp3" },
        { title: "02 - Attack by Stratagem", url: "https://archive.org/download/art_of_war_librivox/art_of_war_03-04_sun_tzu_64kb.mp3" },
        { title: "03 - Energy & Weak Points", url: "https://archive.org/download/art_of_war_librivox/art_of_war_05-06_sun_tzu_64kb.mp3" },
      ],
    },
    {
      id: "curated-alice",
      title: "Alice's Adventures in Wonderland",
      author: "Lewis Carroll",
      language: "English",
      totalTime: "2:55:00",
      chapters: [
        { title: "01 - Down the Rabbit-Hole", url: "https://archive.org/download/alices_adventures_1003_librivox/wonderland_01_carroll_64kb.mp3" },
        { title: "02 - The Pool of Tears", url: "https://archive.org/download/alices_adventures_1003_librivox/wonderland_02_carroll_64kb.mp3" },
        { title: "03 - A Caucus-Race and a Long Tale", url: "https://archive.org/download/alices_adventures_1003_librivox/wonderland_03_carroll_64kb.mp3" },
      ],
    },
    {
      id: "curated-sherlock",
      title: "The Adventures of Sherlock Holmes",
      author: "Arthur Conan Doyle",
      language: "English",
      totalTime: "10:15:00",
      chapters: [
        { title: "01 - A Scandal in Bohemia", url: "https://archive.org/download/adventures_holmes/adventureholmes_01_doyle_64kb.mp3" },
        { title: "02 - The Red-Headed League", url: "https://archive.org/download/adventures_holmes/adventureholmes_02_doyle_64kb.mp3" },
      ],
    },
    {
      id: "curated-pride",
      title: "Pride and Prejudice",
      author: "Jane Austen",
      language: "English",
      totalTime: "11:35:00",
      chapters: [
        { title: "01 - Chapter 1", url: "https://archive.org/download/pride_and_prejudice_librivox/prideandprejudice_01_austen_64kb.mp3" },
        { title: "02 - Chapter 2", url: "https://archive.org/download/pride_and_prejudice_librivox/prideandprejudice_02_austen_64kb.mp3" },
      ],
    },
    {
      id: "curated-meditations",
      title: "Meditations",
      author: "Marcus Aurelius",
      language: "English",
      totalTime: "4:45:00",
      chapters: [
        { title: "01 - Book 1", url: "https://archive.org/download/meditations_0706_librivox/meditations_01_aurelius_64kb.mp3" },
        { title: "02 - Book 2", url: "https://archive.org/download/meditations_0706_librivox/meditations_02_aurelius_64kb.mp3" },
      ],
    },
  ];

  function getLang() {
    const l = (document.documentElement.lang || "ro").slice(0, 2).toLowerCase();
    return I18N[l] ? l : "en";
  }

  function dict() {
    return I18N[getLang()];
  }

  function isPrivateHost(host) {
    const h = String(host || "").toLowerCase();
    if (!h) return true;
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "::1" || h === "0.0.0.0") return true;
    if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
    const m172 = h.match(/^172\.(\d+)\./);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
    return false;
  }

  function validateWebPluginJson(rawText) {
    if (typeof rawText !== "string" || !rawText.trim()) {
      return { ok: false, reason: "Empty plugin file." };
    }
    if (rawText.length > 256 * 1024) {
      return { ok: false, reason: "Plugin JSON exceeds 256 KB limit." };
    }
    for (const pat of CODE_INJECTION_PATTERNS) {
      if (pat.test(rawText)) {
        return { ok: false, reason: "Executable scripts or HTML payloads are not allowed in plugins." };
      }
    }
    let obj;
    try {
      obj = JSON.parse(rawText);
    } catch {
      return { ok: false, reason: "Invalid JSON syntax." };
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      return { ok: false, reason: "Plugin manifest must be a JSON object." };
    }
    const id = String(obj.id || "").trim();
    const name = String(obj.name || "").trim();
    const version = String(obj.version || "1.0.0").trim();
    const author = String(obj.author || "Community").trim();
    const license = String(obj.license || "CC / Public Domain").trim();
    const description = String(obj.description || "").trim();
    if (!/^[a-z0-9][a-z0-9._-]{2,63}$/i.test(id)) {
      return { ok: false, reason: "Invalid plugin id (use reverse-domain format, e.g. org.example.radio)." };
    }
    if (id.startsWith("org.sapira.")) {
      return { ok: false, reason: "Reserved official Sapira plugin namespace." };
    }
    if (!name || name.length > 80) {
      return { ok: false, reason: "Plugin name is required (max 80 chars)." };
    }

    const metaBlob = `${id} ${name} ${author} ${license} ${description}`.toLowerCase();
    for (const term of BLOCKED_COPYRIGHT_TERMS) {
      if (metaBlob.includes(term)) {
        return { ok: false, copyrightBlocked: true, reason: `Matched prohibited term "${term}".` };
      }
    }

    const rawFeeds = Array.isArray(obj.feeds) ? obj.feeds : [];
    if (rawFeeds.length === 0 || rawFeeds.length > 100) {
      return { ok: false, reason: "Plugin must include between 1 and 100 feeds." };
    }
    const feeds = [];
    for (const f of rawFeeds) {
      if (!f || typeof f !== "object") continue;
      const fTitle = String(f.title || "").trim();
      const fAuthor = String(f.author || author).trim();
      const fUrl = String(f.url || "").trim();
      if (!fTitle || !/^https:\/\//i.test(fUrl)) {
        return { ok: false, reason: "Every feed requires a title and an https:// URL." };
      }
      const feedBlob = `${fTitle} ${fAuthor} ${fUrl}`.toLowerCase();
      for (const term of BLOCKED_COPYRIGHT_TERMS) {
        if (feedBlob.includes(term)) {
          return { ok: false, copyrightBlocked: true, reason: `Feed matched prohibited term "${term}".` };
        }
      }
      let parsed;
      try {
        parsed = new URL(fUrl);
      } catch {
        return { ok: false, reason: `Invalid URL: ${fUrl}` };
      }
      if (isPrivateHost(parsed.hostname)) {
        return { ok: false, reason: "Local/private network URLs are blocked." };
      }
      for (const dom of BLOCKED_COMMERCIAL_DOMAINS) {
        if (parsed.hostname === dom || parsed.hostname.endsWith(`.${dom}`)) {
          return { ok: false, copyrightBlocked: true, reason: `Blocked commercial domain (${dom}).` };
        }
      }
      feeds.push({ title: fTitle, author: fAuthor, url: fUrl, kind: f.kind === "stream" ? "stream" : "audio" });
    }
    if (!feeds.length) {
      return { ok: false, reason: "No valid feeds found." };
    }
    return {
      ok: true,
      plugin: { id, name, version, author, license, description, feeds },
    };
  }

  function loadStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      const enabled = { ...DEFAULT_ENABLED, ...(parsed.enabled || {}) };
      const rawUsers = Array.isArray(parsed.userPlugins) ? parsed.userPlugins : [];
      const userPlugins = rawUsers
        .map((p) => validateWebPluginJson(JSON.stringify(p)))
        .filter((r) => r.ok && r.plugin)
        .map((r) => r.plugin);
      return { enabled, userPlugins, activeScene: parsed.activeScene || null };
    } catch {
      return { enabled: { ...DEFAULT_ENABLED }, userPlugins: [], activeScene: null };
    }
  }

  let store = loadStore();

  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch { /* ignore quota errors */ }
  }

  // ── Apply Theme & Dock Plugins ──
  function applyVisualPlugins() {
    const root = document.documentElement;
    if (store.enabled[IDS.SOLARIS]) {
      root.dataset.pluginTheme = "solaris";
    } else {
      delete root.dataset.pluginTheme;
    }
    if (store.enabled[IDS.STUDIO_CONSOLE]) {
      root.dataset.pluginDock = "studio-console";
    } else {
      delete root.dataset.pluginDock;
    }
    core.invalidateVizColors?.();
  }

  // ── Plugin Visualizer Engine (Analog VU & Scope + Neon Spectrum Rack) ──
  let vizRaf = 0;
  let vizLayer = null;
  let vizCanvas = null;
  let vuLeft = 0.12;
  let vuRight = 0.12;
  const rackPeaks = new Float32Array(12);

  function ensureVizLayer() {
    const host = document.getElementById("audio-art");
    if (!host) return null;
    if (!vizLayer || !host.contains(vizLayer)) {
      vizLayer = document.createElement("div");
      vizLayer.className = "sp-viz-layer";
      vizCanvas = document.createElement("canvas");
      vizCanvas.className = "sp-viz-canvas";
      vizLayer.appendChild(vizCanvas);
      host.appendChild(vizLayer);
    }
    return host;
  }

  function stopVizLoop() {
    if (vizRaf) {
      cancelAnimationFrame(vizRaf);
      vizRaf = 0;
    }
    const host = document.getElementById("audio-art");
    if (host) delete host.dataset.pluginScene;
    if (vizLayer) vizLayer.remove();
    vizLayer = null;
    vizCanvas = null;
  }

  function sampleAudioBands(ts) {
    const playing = !core.isPlaybackPaused?.();
    const spec = core.getLiveSpectrum?.() || core.sampleLiveSpectrum?.();
    const bands = new Float32Array(12);
    let hasSignal = false;
    if (spec && spec.length >= 24) {
      const step = Math.floor(spec.length / 12);
      for (let i = 0; i < 12; i++) {
        let sum = 0;
        for (let j = 0; j < step; j++) sum += spec[i * step + j] || 0;
        const v = (sum / step) / 255;
        if (v > 0.01) hasSignal = true;
        bands[i] = v;
      }
    }
    if (!hasSignal) {
      const t = ts * 0.001;
      const amp = playing ? 0.52 : 0.12;
      for (let i = 0; i < 12; i++) {
        bands[i] = Math.max(
          0.04,
          amp * (0.55 + 0.45 * Math.sin(t * (2.1 + i * 0.37) + i * 0.8)) * (1 - i * 0.03),
        );
      }
    }
    return { bands, playing };
  }

  function drawAnalogVu(ctx, w, h, bands, ts) {
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#141827");
    bg.addColorStop(1, "#090b13");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const targetL = Math.min(1, (bands[0] + bands[1] + bands[2] + bands[3]) * 0.36);
    const targetR = Math.min(1, (bands[4] + bands[5] + bands[6] + bands[7]) * 0.38);
    vuLeft += (targetL - vuLeft) * 0.18;
    vuRight += (targetR - vuRight) * 0.18;

    const pad = Math.round(w * 0.055);
    const dialW = (w - pad * 3) / 2;
    const dialH = h * 0.5;
    const topY = pad;

    const drawMeter = (x, label, level) => {
      ctx.save();
      ctx.fillStyle = "#1b1610";
      ctx.strokeStyle = "rgba(244, 198, 122, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, topY, dialW, dialH, 12);
      ctx.fill();
      ctx.stroke();

      const glow = ctx.createRadialGradient(x + dialW / 2, topY + dialH * 0.85, 6, x + dialW / 2, topY + dialH * 0.5, dialW * 0.7);
      glow.addColorStop(0, "rgba(255, 206, 122, 0.24)");
      glow.addColorStop(1, "rgba(255, 180, 80, 0.02)");
      ctx.fillStyle = glow;
      ctx.fill();

      const cx = x + dialW / 2;
      const cy = topY + dialH * 0.92;
      const r = Math.min(dialW * 0.44, dialH * 0.74);

      for (let i = 0; i <= 10; i++) {
        const frac = i / 10;
        const ang = (-0.78 + frac * 1.56) - Math.PI / 2;
        ctx.strokeStyle = frac >= 0.75 ? "#f87171" : "rgba(255, 224, 170, 0.7)";
        ctx.lineWidth = i % 2 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * (r * 0.84), cy + Math.sin(ang) * (r * 0.84));
        ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(255, 222, 168, 0.75)";
      ctx.font = `600 ${Math.max(10, Math.round(w * 0.028))}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.fillText(`VU ${label}`, cx, topY + dialH * 0.48);

      const needleAng = (-0.78 + Math.min(1, level) * 1.56) - Math.PI / 2;
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(needleAng) * (r * 0.92), cy + Math.sin(needleAng) * (r * 0.92));
      ctx.stroke();

      ctx.fillStyle = "#f5f3ff";
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawMeter(pad, "L", vuLeft);
    drawMeter(pad * 2 + dialW, "R", vuRight);

    // Phosphor oscilloscope
    const scopeY = topY + dialH + pad * 0.8;
    const scopeH = h - scopeY - pad;
    const scopeW = w - pad * 2;
    ctx.save();
    ctx.fillStyle = "#071311";
    ctx.strokeStyle = "rgba(74, 222, 128, 0.3)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pad, scopeY, scopeW, scopeH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(74, 222, 128, 0.1)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, scopeY + scopeH / 2);
    ctx.lineTo(pad + scopeW, scopeY + scopeH / 2);
    ctx.stroke();

    ctx.strokeStyle = "#4ade80";
    ctx.shadowColor = "#4ade80";
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const energy = (vuLeft + vuRight) * 0.5;
    const t = ts * 0.004;
    for (let i = 0; i <= 64; i++) {
      const px = pad + (i / 64) * scopeW;
      const b = bands[Math.min(11, Math.floor((i / 64) * 12))];
      const py = scopeY + scopeH / 2 + Math.sin(i * 0.32 + t) * (scopeH * 0.34 * (0.2 + energy * 0.9 + b * 0.4));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawSpectrumRack(ctx, w, h, bands, ts) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#080a12";
    ctx.fillRect(0, 0, w, h);

    const pad = Math.round(w * 0.055);
    const barAreaH = h * 0.56;
    const barW = (w - pad * 2 - 11 * 6) / 12;
    const segs = 12;

    for (let i = 0; i < 12; i++) {
      const val = Math.min(1, bands[i] * 1.15);
      rackPeaks[i] = Math.max(val, rackPeaks[i] - 0.012);
      const x = pad + i * (barW + 6);
      const lit = Math.round(val * segs);
      const segH = (barAreaH - (segs - 1) * 3) / segs;

      for (let s = 0; s < segs; s++) {
        const y = pad + barAreaH - (s + 1) * segH - s * 3;
        const active = s < lit;
        const col = s >= 10 ? "#f87171" : s >= 7 ? "#facc15" : "#38bdf8";
        ctx.fillStyle = active ? col : "rgba(255, 255, 255, 0.06)";
        ctx.beginPath();
        ctx.roundRect(x, y, barW, segH, 3);
        ctx.fill();
      }
      const peakY = pad + barAreaH - Math.max(1, rackPeaks[i] * barAreaH);
      ctx.fillStyle = "#f5f3ff";
      ctx.fillRect(x, peakY, barW, 2);
    }

    // Lissajous stereo vectorscope
    const vecY = pad + barAreaH + pad * 0.7;
    const vecH = h - vecY - pad;
    const cx = w / 2;
    const cy = vecY + vecH / 2;
    const rx = (w - pad * 2) * 0.36;
    const ry = vecH * 0.42;

    ctx.strokeStyle = "rgba(192, 132, 252, 0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pad, vecY, w - pad * 2, vecH, 12);
    ctx.stroke();

    const t = ts * 0.0022;
    const amp = 0.35 + (bands[1] + bands[4] + bands[7]) * 0.3;
    ctx.strokeStyle = "#c084fc";
    ctx.shadowColor = "#c084fc";
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const x = cx + Math.sin(3 * a + t) * rx * amp;
      const y = cy + Math.sin(4 * a + t * 1.3) * ry * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function renderVizFrame(ts) {
    if (!store.activeScene || !vizCanvas) {
      vizRaf = 0;
      return;
    }
    const rect = vizCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(160, Math.round(rect.width * dpr));
    const h = Math.max(160, Math.round(rect.height * dpr));
    if (vizCanvas.width !== w || vizCanvas.height !== h) {
      vizCanvas.width = w;
      vizCanvas.height = h;
    }
    const ctx = vizCanvas.getContext("2d");
    if (ctx) {
      ctx.save();
      ctx.scale(dpr, dpr);
      const { bands } = sampleAudioBands(ts);
      if (store.activeScene === "analog-vu") {
        drawAnalogVu(ctx, rect.width, rect.height, bands, ts);
      } else if (store.activeScene === "spectrum-rack") {
        drawSpectrumRack(ctx, rect.width, rect.height, bands, ts);
      }
      ctx.restore();
    }
    vizRaf = requestAnimationFrame(renderVizFrame);
  }

  function setPluginScene(sceneId) {
    if (sceneId === "analog-vu" && !store.enabled[IDS.ANALOG_VU]) sceneId = null;
    if (sceneId === "spectrum-rack" && !store.enabled[IDS.SPECTRUM_RACK]) sceneId = null;
    store.activeScene = sceneId;
    saveStore();
    if (!sceneId) {
      stopVizLoop();
      return;
    }
    const host = ensureVizLayer();
    if (!host) return;
    host.dataset.pluginScene = sceneId;
    if (!vizRaf) vizRaf = requestAnimationFrame(renderVizFrame);
  }

  // Clear plugin scene whenever user picks any standard artwork tab
  document.addEventListener("click", (e) => {
    const tab = e.target?.closest?.("[data-art-mode]");
    if (tab && store.activeScene) {
      setPluginScene(null);
    }
  });

  // ── Plugin Manager Modal ──
  let pluginsDialog = null;
  let pluginBanner = null;
  let fileInput = null;

  function ensurePluginsDialog() {
    if (pluginsDialog) return pluginsDialog;
    pluginsDialog = document.createElement("dialog");
    pluginsDialog.id = "sapira-plugins-dialog";
    pluginsDialog.className = "sp-dialog";
    pluginsDialog.addEventListener("click", (e) => {
      if (e.target === pluginsDialog) pluginsDialog.close();
    });
    fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".json,application/json";
    fileInput.hidden = true;
    fileInput.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f) return;
      const d = dict();
      try {
        const text = await f.text();
        const res = validateWebPluginJson(text);
        if (!res.ok || !res.plugin) {
          const prefix = res.copyrightBlocked ? d.blockedPrefix : d.invalidPrefix;
          pluginBanner = { ok: false, text: `${prefix}${res.reason || ""}` };
        } else {
          store.userPlugins = [res.plugin, ...store.userPlugins.filter((p) => p.id !== res.plugin.id)];
          saveStore();
          pluginBanner = { ok: true, text: `${d.installedOk} ${res.plugin.name}` };
        }
      } catch {
        pluginBanner = { ok: false, text: `${d.invalidPrefix}Could not read file.` };
      }
      renderPluginsDialog();
    });
    document.body.append(pluginsDialog, fileInput);
    return pluginsDialog;
  }

  function renderPluginsDialog() {
    const dlg = ensurePluginsDialog();
    const d = dict();
    dlg.replaceChildren();

    const shell = document.createElement("div");
    shell.className = "sp-shell";

    const head = document.createElement("div");
    head.className = "sp-head";
    const headText = document.createElement("div");
    const eye = document.createElement("div");
    eye.className = "sp-eyebrow";
    eye.textContent = d.eyebrow;
    const h2 = document.createElement("h2");
    h2.className = "sp-title";
    h2.textContent = d.title;
    headText.append(eye, h2);
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sp-close";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.onclick = () => dlg.close();
    head.append(headText, closeBtn);

    const body = document.createElement("div");
    body.className = "sp-body";

    const policy = document.createElement("div");
    policy.className = "sp-policy";
    policy.textContent = d.policy;
    body.append(policy);

    if (pluginBanner) {
      const b = document.createElement("div");
      b.className = `sp-banner ${pluginBanner.ok ? "is-ok" : "is-err"}`;
      b.textContent = pluginBanner.text;
      body.append(b);
    }

    const actions = document.createElement("div");
    actions.className = "sp-actions-row";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "sp-btn is-primary";
    addBtn.textContent = d.installJson;
    addBtn.onclick = () => fileInput.click();
    actions.append(addBtn);

    if (store.enabled[IDS.LIBRIVOX]) {
      const abBtn = document.createElement("button");
      abBtn.type = "button";
      abBtn.className = "sp-btn";
      abBtn.textContent = d.openAudiobooks;
      abBtn.onclick = () => {
        dlg.close();
        openAudiobooksDialog();
      };
      actions.append(abBtn);
    }
    body.append(actions);

    const offLabel = document.createElement("div");
    offLabel.className = "sp-sec-label";
    offLabel.textContent = d.officialSec;
    body.append(offLabel);

    const grid = document.createElement("div");
    grid.className = "sp-grid";

    for (const id of [IDS.ANALOG_VU, IDS.LIBRIVOX, IDS.SPECTRUM_RACK, IDS.SOLARIS, IDS.STUDIO_CONSOLE]) {
      const info = d.plugins[id];
      const on = Boolean(store.enabled[id]);
      const card = document.createElement("div");
      card.className = `sp-card${on ? " is-on" : ""}`;

      const top = document.createElement("div");
      top.className = "sp-card-top";
      const metaBox = document.createElement("div");
      const nameEl = document.createElement("div");
      nameEl.className = "sp-card-name";
      nameEl.textContent = info.name;
      const tagEl = document.createElement("div");
      tagEl.className = "sp-card-meta";
      tagEl.textContent = info.tag;
      metaBox.append(nameEl, tagEl);

      const sw = document.createElement("label");
      sw.className = "sp-switch";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = on;
      cb.onchange = () => {
        store.enabled[id] = cb.checked;
        if (!cb.checked && id === IDS.ANALOG_VU && store.activeScene === "analog-vu") setPluginScene(null);
        if (!cb.checked && id === IDS.SPECTRUM_RACK && store.activeScene === "spectrum-rack") setPluginScene(null);
        saveStore();
        applyVisualPlugins();
        renderPluginsDialog();
      };
      const slider = document.createElement("span");
      slider.className = "sp-slider";
      sw.append(cb, slider);
      top.append(metaBox, sw);

      const desc = document.createElement("p");
      desc.className = "sp-card-desc";
      desc.textContent = info.desc;
      card.append(top, desc);

      if (on && (id === IDS.ANALOG_VU || id === IDS.SPECTRUM_RACK)) {
        const sceneKey = id === IDS.ANALOG_VU ? "analog-vu" : "spectrum-rack";
        const useBtn = document.createElement("button");
        useBtn.type = "button";
        useBtn.className = "sp-btn";
        useBtn.textContent = d.useScene;
        useBtn.onclick = () => {
          setPluginScene(sceneKey);
          dlg.close();
          core.showToast?.(info.name, "info", 1800);
        };
        card.append(useBtn);
      }

      grid.append(card);
    }
    body.append(grid);

    const userLabel = document.createElement("div");
    userLabel.className = "sp-sec-label";
    userLabel.textContent = d.userSec;
    body.append(userLabel);

    if (!store.userPlugins.length) {
      const empty = document.createElement("div");
      empty.className = "sp-empty";
      empty.textContent = d.noUserPlugins;
      body.append(empty);
    } else {
      for (const up of store.userPlugins) {
        const card = document.createElement("div");
        card.className = "sp-card is-on";
        const top = document.createElement("div");
        top.className = "sp-card-top";
        const metaBox = document.createElement("div");
        const nameEl = document.createElement("div");
        nameEl.className = "sp-card-name";
        nameEl.textContent = `${up.name} v${up.version}`;
        const tagEl = document.createElement("div");
        tagEl.className = "sp-card-meta";
        tagEl.textContent = `${up.author} · ${up.license}`;
        metaBox.append(nameEl, tagEl);

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "sp-btn is-danger";
        delBtn.textContent = d.uninstall;
        delBtn.onclick = () => {
          store.userPlugins = store.userPlugins.filter((p) => p.id !== up.id);
          saveStore();
          renderPluginsDialog();
        };
        top.append(metaBox, delBtn);
        card.append(top);

        if (up.description) {
          const desc = document.createElement("p");
          desc.className = "sp-card-desc";
          desc.textContent = up.description;
          card.append(desc);
        }

        const flist = document.createElement("div");
        flist.className = "sp-feed-list";
        for (const feed of up.feeds) {
          const row = document.createElement("div");
          row.className = "sp-feed-item";
          const label = document.createElement("span");
          label.textContent = feed.title;
          const pbtn = document.createElement("button");
          pbtn.type = "button";
          pbtn.className = "sp-btn";
          pbtn.textContent = `▶ ${d.play}`;
          pbtn.onclick = () => {
            core.addStream(feed.url, feed.title, {
              source: "plugin",
              title: feed.title,
              artist: feed.author || up.name,
              autoplay: true,
            });
            dlg.close();
          };
          row.append(label, pbtn);
          flist.append(row);
        }
        card.append(flist);
        body.append(card);
      }
    }

    shell.append(head, body);
    dlg.append(shell);
  }

  function openPluginsDialog() {
    pluginBanner = null;
    renderPluginsDialog();
    if (!pluginsDialog.open) pluginsDialog.showModal();
  }

  // ── LibriVox Audiobooks Modal ──
  let abDialog = null;
  let abBooks = [];
  let abSelected = null;
  let abLoading = false;
  let abUsedFallback = false;
  let abQuery = "";

  async function loadLibriVoxCatalog(query) {
    abLoading = true;
    abUsedFallback = false;
    abSelected = null;
    renderAudiobooksDialog();
    const q = String(query || "").trim();
    try {
      const base = "https://librivox.org/api/feed/audiobooks/?format=json&extended=1&limit=20";
      const url = q ? `${base}&title=${encodeURIComponent("^" + q)}` : base;
      const resp = await fetch(url, { mode: "cors" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const raw = Array.isArray(json.books) ? json.books : (json.books ? Object.values(json.books) : []);
      const mapped = raw
        .map((b) => {
          const authors = Array.isArray(b.authors)
            ? b.authors.map((a) => `${a.first_name || ""} ${a.last_name || ""}`.trim()).filter(Boolean).join(", ")
            : "";
          const sections = Array.isArray(b.sections) ? b.sections : [];
          const chapters = sections
            .map((s) => ({
              title: String(s.title || `Chapter ${s.section_number || ""}`).trim(),
              url: String(s.listen_url || "").replace(/^http:\/\//i, "https://"),
            }))
            .filter((c) => /^https:\/\//i.test(c.url));
          return {
            id: String(b.id || b.title),
            title: String(b.title || "Untitled").trim(),
            author: authors || "LibriVox",
            language: String(b.language || ""),
            totalTime: String(b.totaltime || ""),
            chapters,
          };
        })
        .filter((b) => b.chapters.length > 0);
      if (mapped.length) {
        abBooks = mapped;
      } else {
        throw new Error("empty");
      }
    } catch {
      abUsedFallback = true;
      const ql = q.toLowerCase();
      abBooks = ql
        ? CURATED_LIBRIVOX.filter((b) => b.title.toLowerCase().includes(ql) || b.author.toLowerCase().includes(ql))
        : CURATED_LIBRIVOX.slice();
    } finally {
      abLoading = false;
      renderAudiobooksDialog();
    }
  }

  function ensureAudiobooksDialog() {
    if (abDialog) return abDialog;
    abDialog = document.createElement("dialog");
    abDialog.id = "sapira-audiobooks-dialog";
    abDialog.className = "sp-dialog";
    abDialog.addEventListener("click", (e) => {
      if (e.target === abDialog) abDialog.close();
    });
    document.body.append(abDialog);
    return abDialog;
  }

  function renderAudiobooksDialog() {
    const dlg = ensureAudiobooksDialog();
    const d = dict();
    dlg.replaceChildren();

    const shell = document.createElement("div");
    shell.className = "sp-shell";

    const head = document.createElement("div");
    head.className = "sp-head";
    const headText = document.createElement("div");
    const eye = document.createElement("div");
    eye.className = "sp-eyebrow";
    eye.textContent = d.abEyebrow;
    const h2 = document.createElement("h2");
    h2.className = "sp-title";
    h2.textContent = abSelected ? abSelected.title : d.abTitle;
    headText.append(eye, h2);
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sp-close";
    closeBtn.textContent = "×";
    closeBtn.onclick = () => dlg.close();
    head.append(headText, closeBtn);

    const body = document.createElement("div");
    body.className = "sp-body";

    if (abSelected) {
      const backBtn = document.createElement("button");
      backBtn.type = "button";
      backBtn.className = "sp-btn";
      backBtn.textContent = d.abBack;
      backBtn.onclick = () => {
        abSelected = null;
        renderAudiobooksDialog();
      };
      body.append(backBtn);

      const list = document.createElement("div");
      list.className = "sp-book-list";
      for (const ch of abSelected.chapters) {
        const row = document.createElement("div");
        row.className = "sp-feed-item";
        const span = document.createElement("span");
        span.textContent = ch.title;
        const pbtn = document.createElement("button");
        pbtn.type = "button";
        pbtn.className = "sp-btn is-primary";
        pbtn.textContent = `▶ ${d.play}`;
        pbtn.onclick = () => {
          core.addStream(ch.url, `${abSelected.title} — ${ch.title}`, {
            source: "podcast",
            title: `${abSelected.title} — ${ch.title}`,
            artist: abSelected.author || "LibriVox",
            autoplay: true,
          });
          dlg.close();
        };
        row.append(span, pbtn);
        list.append(row);
      }
      body.append(list);
    } else {
      const form = document.createElement("form");
      form.className = "sp-search-form";
      const inp = document.createElement("input");
      inp.type = "search";
      inp.className = "sp-input";
      inp.placeholder = d.abSearchPh;
      inp.value = abQuery;
      const sub = document.createElement("button");
      sub.type = "submit";
      sub.className = "sp-btn is-primary";
      sub.textContent = d.abSearch;
      form.onsubmit = (e) => {
        e.preventDefault();
        abQuery = inp.value.trim();
        loadLibriVoxCatalog(abQuery);
      };
      form.append(inp, sub);
      body.append(form);

      if (abUsedFallback) {
        const note = document.createElement("div");
        note.className = "sp-policy";
        note.textContent = d.abCuratedNote;
        body.append(note);
      }

      if (abLoading) {
        const l = document.createElement("div");
        l.className = "sp-empty";
        l.textContent = d.abLoading;
        body.append(l);
      } else if (!abBooks.length) {
        const empty = document.createElement("div");
        empty.className = "sp-empty";
        empty.textContent = d.abNoBooks;
        body.append(empty);
      } else {
        const list = document.createElement("div");
        list.className = "sp-book-list";
        for (const book of abBooks) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "sp-book-row";
          const left = document.createElement("div");
          const tEl = document.createElement("div");
          tEl.className = "sp-book-title";
          tEl.textContent = book.title;
          const sEl = document.createElement("div");
          sEl.className = "sp-book-sub";
          sEl.textContent = [book.author, book.language, book.totalTime].filter(Boolean).join(" · ");
          left.append(tEl, sEl);
          const right = document.createElement("span");
          right.className = "sp-card-meta";
          right.textContent = `${book.chapters.length} ch ›`;
          btn.append(left, right);
          btn.onclick = () => {
            abSelected = book;
            renderAudiobooksDialog();
          };
          list.append(btn);
        }
        body.append(list);
      }
    }

    shell.append(head, body);
    dlg.append(shell);
  }

  function openAudiobooksDialog() {
    if (!store.enabled[IDS.LIBRIVOX]) return;
    renderAudiobooksDialog();
    if (!abDialog.open) abDialog.showModal();
    if (!abBooks.length && !abLoading) loadLibriVoxCatalog("");
  }

  // Initialize visual plugins & restore active scene
  applyVisualPlugins();
  if (store.activeScene) {
    setTimeout(() => setPluginScene(store.activeScene), 250);
  }

  document.addEventListener("sapira:lang", () => {
    if (pluginsDialog?.open) renderPluginsDialog();
    if (abDialog?.open) renderAudiobooksDialog();
  });

  window.__sapiraPlugins = {
    open: openPluginsDialog,
    openAudiobooks: openAudiobooksDialog,
    isEnabled: (id) => Boolean(store.enabled[id]),
    getActiveScene: () => store.activeScene,
    setScene: setPluginScene,
    clearScene: () => setPluginScene(null),
    IDS,
  };
})();
