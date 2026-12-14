/**
 * Sapira Web — Audiophile Stage Artworks & Tactile Motion Engine
 *
 * Stage Artworks alongside Prism & Vinyl:
 *  1. Prism          — Refracted prism core + radial spectrum + 3D tilt glare
 *  2. Vinyl          — 33⅓ & 45 RPM turntable platter, groove sheen, interactive scrub & clickable tonearm
 *  3. Studio Cassette— Smoked CrO₂ C-90 deck, conservation-of-area tape reels, dynamic label & 7-LED peak meter
 *  4. Master Reel    — 1/4" open-reel studio deck, machined 3-slot NAB flanges, spring tension arms & ballistic L/R VU meters
 *  5. Optical CD     — Polycarbonate holographic diffraction disc + radial optical laser sled
 *  6. Aurora         — 60fps generative ferrofluid orb & harmonic silk aurora ribbons
 *
 * Plus:
 *  - Designer Generative Cover Artworks (Bauhaus, Topographic, Solaris, Nocturne) when files have no embedded cover
 *  - 3D magnetic cursor tilt & specular glass reflection on stage artworks
 *  - Interactive platter/reel scrub with floating time-delta HUD + sonic click ripples
 *  - Tactile button spring micro-animations, staggered metadata reveal & live 3-bar queue equalizer
 */
(function initSapiraArtworksAndMotion() {
  "use strict";

  const core = window.__sapiraCore;
  if (!core) return;

  window.__sapiraArtworksActive = true;

  const {
    byId,
    media,
    stage,
    artwork,
    labels,
    isPhoto,
    cleanFileName,
    formatTime,
    showToast,
  } = core;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // ─── I18N Extensions (EN & RO) ──────────────────────────────────────────────
  Object.assign(labels.en, {
    coverGallery: "Artwork gallery", coverGalleryDesc: "Generative covers for tracks without artwork. Your original cover is preserved.", coverClose: "Close", coverEmbedded: "This track has its own cover.",
    coverNebulosa: "Nebulosa", coverTessera: "Tessera", coverTidal: "Tidal Form",
    artPrism: "Prism",
    artVinyl: "Vinyl",
    artCassette: "Cassette",
    artReel: "Master Reel",
    artCd: "Optical CD",
    artAurora: "Aurora",
    coverArtGen: "Art",
    coverOriginal: "Sapira Emblem",
    coverBauhaus: "Bauhaus Prism",
    coverTopo: "Orbital Topo",
    coverSolaris: "Solaris Rings",
    coverNocturne: "Nocturne Poster",
    shortcutGallery: "Cycle stage artwork",
    shortcutAmbient: "Ambient fullscreen deck",
    ambientModeBtn: "Ambient",
    ambientEnterToast: "Ambient Deck active (press Esc or Z to exit)",
    shareLinkCopied: "Shareable player link copied",
    stageToastPrefix: "Stage",
    coverToastPrefix: "Cover Art",
  });

  Object.assign(labels.ro, {
    coverGallery: "Galerie de coperte", coverGalleryDesc: "Coperte generative pentru piesele fără imagine. Coperta originală este păstrată.", coverClose: "Închide", coverEmbedded: "Această piesă are propria copertă.",
    coverNebulosa: "Nebulosa", coverTessera: "Tessera", coverTidal: "Tidal Form",
    artPrism: "Prismă",
    artVinyl: "Vinil",
    artCassette: "Casetă",
    artReel: "Magnetofon",
    artCd: "CD Optic",
    artAurora: "Auroră",
    coverArtGen: "Copertă",
    coverOriginal: "Emblemă Sapira",
    coverBauhaus: "Bauhaus Prismă",
    coverTopo: "Topografic",
    coverSolaris: "Inele Solaris",
    coverNocturne: "Poster Nocturn",
    shortcutGallery: "Schimbă artwork-ul scenei",
    shortcutAmbient: "Scenă Ambient pe tot ecranul",
    ambientModeBtn: "Ambient",
    ambientEnterToast: "Mod Ambient activat (apasă Esc sau Z pentru ieșire)",
    shareLinkCopied: "Link partajabil copiat în clipboard",
    stageToastPrefix: "Scenă",
    coverToastPrefix: "Copertă",
  });

  Object.assign(labels.it, {
    coverGallery: "Galleria copertine", coverGalleryDesc: "Copertine generative per i brani senza immagine. La copertina originale viene conservata.", coverClose: "Chiudi", coverEmbedded: "Questo brano ha una copertina propria.",
    coverNebulosa: "Nebulosa", coverTessera: "Tessera", coverTidal: "Tidal Form",
    artPrism: "Prisma",
    artVinyl: "Vinile",
    artCassette: "Cassetta",
    artReel: "Bobina Master",
    artCd: "CD Ottico",
    artAurora: "Aurora",
    coverArtGen: "Copertina",
    coverOriginal: "Emblema Sapira",
    coverBauhaus: "Bauhaus Prisma",
    coverTopo: "Topografico",
    coverSolaris: "Anelli Solaris",
    coverNocturne: "Poster Notturno",
    shortcutGallery: "Cambia grafica di scena",
    shortcutAmbient: "Scena Ambient a schermo intero",
    ambientModeBtn: "Ambient",
    ambientEnterToast: "Modalità Ambient attiva (premi Esc o Z per uscire)",
    shareLinkCopied: "Link condivisibile copiato negli appunti",
    stageToastPrefix: "Scena",
    coverToastPrefix: "Copertina",
  });

  for (const language of ["ro", "en", "it"]) Object.assign(labels[language], {artRock:"Rock",artFunk:"Funk",artDance:"Dance"});

  for (const language of ["ro", "en", "it"]) Object.assign(labels[language], {artGlass:"Liquid Glass"});
  const t = (key) => labels[core.getLanguage()]?.[key] || labels.en[key] || key;

  function applyStaticTranslations() {
    document.querySelectorAll("#stage-top-bar [data-text]").forEach((el) => {
      const val = labels[core.getLanguage()]?.[el.dataset.text];
      if (val) el.textContent = val;
    });
    updateGenCoverLabel();
    if (coverGallery?.open) renderCoverGallery();
    requestAnimationFrame(updateDockIndicator);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. STAGE ARTWORK GALLERY & UNIFIED 60FPS PHYSICS ENGINE
  // ═══════════════════════════════════════════════════════════════════════════
  const DECK_KEY = "sapira.web.stageDeck";
  const RPM_KEY = "sapira.web.vinylRpm";
  const LEGACY_KEY = "sapira.web.stageMode";

  const DECKS = ["prism", "vinyl", "cassette", "reel", "cd", "aurora", "rock", "funk", "dance", "glass"];
  const DECK_LABEL_KEYS = {
    prism: "artPrism",
    vinyl: "artVinyl",
    cassette: "artCassette",
    reel: "artReel",
    cd: "artCd",
    aurora: "artAurora",
    rock: "artRock",
    funk: "artFunk",
    dance: "artDance",
    glass: "artGlass",
  };

  // Migrate legacy "vinyl33" / "vinyl45" seamlessly
  const legacyVal = sapiraStorage.getItem(LEGACY_KEY);
  let activeDeck = sapiraStorage.getItem(DECK_KEY) || "";
  let vinylRpm = sapiraStorage.getItem(RPM_KEY) === "45" ? 45 : 33;

  if (!DECKS.includes(activeDeck)) {
    if (legacyVal === "vinyl45") {
      activeDeck = "vinyl";
      vinylRpm = 45;
    } else if (legacyVal === "vinyl33") {
      activeDeck = "vinyl";
      vinylRpm = 33;
    } else {
      activeDeck = "prism";
    }
  }

  // DOM References
  const stageTopBar = byId("stage-top-bar");
  const stageArtDock = byId("stage-art-dock");
  const stageDockPill = byId("stage-dock-pill");
  const btnVinylModeLegacy = byId("btn-vinyl-mode");
  const btnVinylRpm = byId("btn-vinyl-rpm");
  const vinylRpmLabel = byId("vinyl-rpm-label");
  const btnGenCover = byId("btn-gen-cover");
  const genCoverLabel = byId("gen-cover-label");

  const audioArt = byId("audio-art");
  const audioViz = byId("audio-viz");
  const audioDisc = byId("audio-disc");
  const vinylTonearm = byId("vinyl-tonearm");
  const cdLaserSled = byId("cd-laser-sled");
  const cdLaserLens = byId("cd-laser-lens");
  const deckCassette = byId("deck-cassette");
  const deckReel = byId("deck-reel");
  const auroraCanvas = byId("aurora-canvas");
  const auroraCtx = auroraCanvas ? auroraCanvas.getContext("2d") : null;

  // Cassette sub-elements
  const cassetteStamp = byId("cassette-stamp");
  const cassetteTitle = byId("cassette-title");
  const cassetteSub = byId("cassette-sub");
  const cassettePackL = byId("cassette-pack-l");
  const cassettePackR = byId("cassette-pack-r");
  const cassetteHubL = byId("cassette-hub-l");
  const cassetteHubR = byId("cassette-hub-r");
  const cassetteScaleFill = byId("cassette-scale-fill");
  const cassetteVuLeds = byId("cassette-vu")
    ? [...byId("cassette-vu").querySelectorAll("i")]
    : [];
  const cassetteHead = byId("cassette-head");

  // Reel-to-Reel sub-elements
  const reelPackL = byId("reel-pack-l");
  const reelPackR = byId("reel-pack-r");
  const reelFlangeL = byId("reel-flange-l");
  const reelFlangeR = byId("reel-flange-r");
  const reelTensionL = byId("reel-tension-l");
  const reelTensionR = byId("reel-tension-r");
  const vuNeedleL = byId("vu-needle-l");
  const vuNeedleR = byId("vu-needle-r");
  const vuPeakLed = byId("vu-peak-led");
  const reelSpeedBadge = byId("reel-speed-badge");

  const dockTabs = stageArtDock
    ? [...stageArtDock.querySelectorAll(".stage-art-tab")]
    : [];

  // Physics State
  let physicsRaf = null;
  let lastTs = 0;
  let platterAngle = 0;
  let platterVel = 0;
  let hubAngleL = 0;
  let hubAngleR = 0;
  let vuLeftDeg = -40;
  let vuRightDeg = -40;
  let auroraPhase = 0;
  const auroraMotes = [];
  let fftScratch = null;
  let switchAnimTimer = null;

  // 3D Magnetic Tilt State
  let targetTiltX = 0;
  let targetTiltY = 0;
  let curTiltX = 0;
  let curTiltY = 0;
  let glareX = 50;
  let glareY = 35;
  let tiltRaf = null;

  // Scrubbing state
  let isScrubbingStage = false;

  function updateDockIndicator() {
    if (!stageArtDock || !stageDockPill) return;
    const activeTab = dockTabs.find((btn) => btn.dataset.artMode === activeDeck);
    if (!activeTab || stageTopBar?.hidden) return;
    const x = activeTab.offsetLeft;
    const w = activeTab.offsetWidth;
    if (w > 0) {
      stageArtDock.style.setProperty("--pill-x", `${x}px`);
      stageArtDock.style.setProperty("--pill-w", `${w}px`);
    }
  }

  if ("ResizeObserver" in window && stageArtDock) {
    new ResizeObserver(() => updateDockIndicator()).observe(stageArtDock);
  }

  function syncCassetteMetadata() {
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    const titleNode = byId("current-title");
    const artistNode = byId("artist");
    const fmtNode = byId("format-badge");

    const titleStr =
      (file ? titleNode?.textContent?.trim() : "") ||
      (file ? cleanFileName(file.name) : "Sapira Studio");
    const artistStr =
      artistNode && !artistNode.hidden && artistNode.textContent.trim()
        ? artistNode.textContent.trim()
        : "HIGH BIAS · 70µs EQ";
    const fmtStr =
      fmtNode && !fmtNode.hidden && fmtNode.textContent.trim()
        ? fmtNode.textContent.trim()
        : "STEREO";

    if (cassetteTitle) cassetteTitle.textContent = titleStr;
    if (cassetteSub) cassetteSub.textContent = `${artistStr} · ${fmtStr}`;
    if (cassetteStamp && artwork) {
      cassetteStamp.src = artwork.src;
      cassetteStamp.classList.toggle(
        "is-cover",
        artwork.classList.contains("cover-image") || genStyleIndex > 0,
      );
    }
  }

  // Sapira Motion Artworks: use the actual live-stream state, not the dummy media element.
  const genreDecks = new Set(["rock", "funk", "dance", "glass"]);
  function stageIsPlaying() {
    const file = core.getFiles()[core.getCurrent()];
    if (!file || core.isPhoto?.(file)) return false;
    if (file._isStream && !file._remoteVideo && !file._remoteAudio && typeof core.isStreamFlowing === "function") return !!core.isStreamFlowing();
    return !media.paused && !media.ended;
  }
  function syncGenreMotion() {
    const playing = stageIsPlaying();
    const active = !document.hidden && stage.classList.contains("has-audio") && playing;
    if (audioArt) audioArt.dataset.genrePlaying = String(active && genreDecks.has(activeDeck));
    document.body.classList.toggle("is-playing", playing);
    if (active && !genreDecks.has(activeDeck)) ensurePhysicsLoop();
  }

  function syncDeckDOM(animateSwitch = false) {
    const isAudio = stage.classList.contains("has-audio");
    if (btnVinylModeLegacy) btnVinylModeLegacy.hidden = true;
    if (stageTopBar) stageTopBar.hidden = !isAudio;

    if (!audioArt) return;
    audioArt.dataset.deck = activeDeck;
    audioArt.dataset.genrePlaying = String(!document.hidden && genreDecks.has(activeDeck) && stageIsPlaying());
    audioArt.classList.toggle("is-vinyl", activeDeck === "vinyl");
    audioArt.classList.toggle("is-cd", activeDeck === "cd");

    const showDiscAndViz =
      activeDeck === "prism" || activeDeck === "vinyl" || activeDeck === "cd";
    if (audioDisc) audioDisc.hidden = !showDiscAndViz;
    if (audioViz) {
      audioViz.hidden = genreDecks.has(activeDeck) || activeDeck === "cassette" || activeDeck === "reel" || activeDeck === "aurora";
    }
    if (vinylTonearm) vinylTonearm.hidden = activeDeck !== "vinyl";
    if (cdLaserSled) cdLaserSled.hidden = activeDeck !== "cd";
    if (deckCassette) deckCassette.hidden = activeDeck !== "cassette";
    if (deckReel) deckReel.hidden = activeDeck !== "reel";
    if (auroraCanvas) auroraCanvas.hidden = activeDeck !== "aurora";

    if (btnVinylRpm) {
      btnVinylRpm.hidden = !isAudio || activeDeck !== "vinyl";
    }
    if (vinylRpmLabel) {
      vinylRpmLabel.textContent = vinylRpm === 45 ? "45 RPM" : "33⅓ RPM";
    }
    if (btnGenCover) {
      btnGenCover.hidden = !isAudio || hasEmbeddedCover;
    }

    dockTabs.forEach((btn) => {
      const on = btn.dataset.artMode === activeDeck;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });

    if (activeDeck !== "vinyl" && activeDeck !== "cd") {
      audioDisc?.style.removeProperty("--vinyl-deg");
    }

    if (animateSwitch && !reduceMotion.matches) {
      audioArt.classList.remove("is-switching-deck");
      void audioArt.offsetWidth;
      audioArt.classList.add("is-switching-deck");
      clearTimeout(switchAnimTimer);
      switchAnimTimer = setTimeout(() => {
        audioArt.classList.remove("is-switching-deck");
      }, 420);
    }

    syncCassetteMetadata();
    requestAnimationFrame(updateDockIndicator);

    if (isAudio) {
      ensurePhysicsLoop();
    } else {
      stopPhysicsLoop();
    }
  }

  function setDeck(mode, { announce = false } = {}) {
    if (!DECKS.includes(mode)) return;
    const changed = mode !== activeDeck;
    activeDeck = mode;
    sapiraStorage.setItem(DECK_KEY, activeDeck);
    sapiraStorage.setItem(
      LEGACY_KEY,
      activeDeck === "vinyl" ? (vinylRpm === 45 ? "vinyl45" : "vinyl33") : "prism",
    );
    platterVel = 0;
    syncDeckDOM(changed);
    if (announce) {
      showToast(`${t("stageToastPrefix")}: ${t(DECK_LABEL_KEYS[activeDeck])}`, "info", 1800);
    }
  }

  function cycleDeck() {
    const idx = DECKS.indexOf(activeDeck);
    const next = DECKS[(idx + 1) % DECKS.length];
    setDeck(next, { announce: true });
  }

  dockTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.artMode;
      if (mode === activeDeck && mode === "vinyl") {
        toggleVinylRpm();
      } else {
        setDeck(mode);
      }
    });
  });

  function toggleVinylRpm() {
    vinylRpm = vinylRpm === 45 ? 33 : 45;
    sapiraStorage.setItem(RPM_KEY, String(vinylRpm));
    sapiraStorage.setItem(LEGACY_KEY, vinylRpm === 45 ? "vinyl45" : "vinyl33");
    if (vinylRpmLabel) {
      vinylRpmLabel.textContent = vinylRpm === 45 ? "45 RPM" : "33⅓ RPM";
    }
    btnVinylRpm?.classList.remove("is-pop");
    void btnVinylRpm?.offsetWidth;
    btnVinylRpm?.classList.add("is-pop");
    ensurePhysicsLoop();
  }

  btnVinylRpm?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleVinylRpm();
  });

  // Tonearm click toggles Play / Pause
  if (vinylTonearm) {
    vinylTonearm.style.pointerEvents = "auto";
    vinylTonearm.style.cursor = "pointer";
    vinylTonearm.addEventListener("click", (e) => {
      e.stopPropagation();
      byId("play")?.click();
    });
  }

  // Sample real-time audio energy (local files + CORS radio) or broadcast spectrum engine (non-CORS radio)
  function bandsFromSpectrum(s) {
    const sub = (s[1] + s[2]) / (2 * 255);
    const bass = (s[2] + s[3] + s[4] + s[5]) / (4 * 255);
    const lowMid = (s[8] + s[12] + s[16]) / (3 * 255);
    const highMid = (s[24] + s[36] + s[48]) / (3 * 255);
    const treble = (s[64] + s[96] + s[128]) / (3 * 255);
    return { sub, bass, lowMid, highMid, treble };
  }

  function sampleAudioBands(nowSec, playing) {
    const analyser = core.getAnalyser?.();
    const ctx = core.getAudioContext?.();
    if (playing) {
      const live = core.sampleLiveSpectrum?.();
      if (live) return bandsFromSpectrum(live);
    }
    if (analyser && ctx && ctx.state === "running" && playing) {
      if (!fftScratch || fftScratch.length !== analyser.frequencyBinCount) {
        fftScratch = new Uint8Array(analyser.frequencyBinCount);
      }
      analyser.getByteFrequencyData(fftScratch);
      return bandsFromSpectrum(fftScratch);
    }
    if (playing) {
      // Gentle procedural rhythm fallback (e.g. external radio stream without WebAudio)
      const b = 0.34 + 0.22 * Math.sin(nowSec * 6.2) + 0.12 * Math.sin(nowSec * 12.4);
      const m = 0.28 + 0.18 * Math.sin(nowSec * 4.7 + 1.1);
      const tr = 0.2 + 0.14 * Math.cos(nowSec * 8.3);
      return { sub: b * 0.9, bass: b, lowMid: m, highMid: m * 0.92, treble: tr };
    }
    return { sub: 0, bass: 0, lowMid: 0, highMid: 0, treble: 0 };
  }

  function parseThemeRgb(varName, fallback) {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue(varName)
      .trim();
    const parts = raw.split(",").map((n) => parseInt(n.trim(), 10));
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) return parts;
    return fallback;
  }

  function renderAuroraFrame(dt, nowSec, playing, bands) {
    if (!auroraCtx || !auroraCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = auroraCanvas.getBoundingClientRect();
    const targetW = Math.max(320, Math.round(rect.width * dpr));
    const targetH = Math.max(200, Math.round(rect.height * dpr));
    if (auroraCanvas.width !== targetW || auroraCanvas.height !== targetH) {
      auroraCanvas.width = targetW;
      auroraCanvas.height = targetH;
    }

    const w = auroraCanvas.width;
    const h = auroraCanvas.height;
    const cx = w * 0.5 + curTiltY * w * 0.012;
    const cy = h * 0.52 - curTiltX * h * 0.012;
    const minDim = Math.min(w, h);

    const [r1, g1, b1] = parseThemeRgb("--accent-rgb", [171, 201, 255]);
    const [r2, g2, b2] = parseThemeRgb("--accent-2-rgb", [147, 197, 253]);

    const speed = reduceMotion.matches ? 0 : playing ? 1 + bands.bass * 1.6 : 0.22;
    auroraPhase += dt * speed;

    auroraCtx.clearRect(0, 0, w, h);

    // 1. Deep atmospheric radial wash
    const bgGrad = auroraCtx.createRadialGradient(cx, cy, minDim * 0.04, cx, cy, minDim * 0.62);
    bgGrad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${(0.22 + bands.bass * 0.26).toFixed(3)})`);
    bgGrad.addColorStop(0.48, `rgba(${r2}, ${g2}, ${b2}, ${(0.09 + bands.lowMid * 0.14).toFixed(3)})`);
    bgGrad.addColorStop(1, "rgba(4, 5, 10, 0)");
    auroraCtx.fillStyle = bgGrad;
    auroraCtx.fillRect(0, 0, w, h);

    // 2. Four flowing silk harmonic aurora ribbons
    auroraCtx.save();
    auroraCtx.globalCompositeOperation = "screen";
    for (let layer = 0; layer < 4; layer++) {
      const phase = auroraPhase * (0.65 + layer * 0.22) + layer * 1.45;
      const amp = minDim * (0.06 + layer * 0.025 + bands.lowMid * 0.11 + bands.bass * 0.06);
      const yBase = cy + (layer - 1.5) * minDim * 0.055;
      const alpha = (0.14 + bands.highMid * 0.18) * (1 - layer * 0.14);

      const grad = auroraCtx.createLinearGradient(0, yBase - amp, w, yBase + amp);
      grad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, 0)`);
      grad.addColorStop(0.28, `rgba(${r1}, ${g1}, ${b1}, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.72, `rgba(${r2}, ${g2}, ${b2}, ${(alpha * 1.15).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r2}, ${g2}, ${b2}, 0)`);

      auroraCtx.beginPath();
      const steps = 36;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * w;
        const env = Math.sin(u * Math.PI);
        const y =
          yBase +
          env *
            (Math.sin(u * 5.2 + phase) * amp * 0.68 +
              Math.cos(u * 9.4 - phase * 1.3) * amp * 0.32);
        if (i === 0) auroraCtx.moveTo(x, y);
        else auroraCtx.lineTo(x, y);
      }
      auroraCtx.strokeStyle = grad;
      auroraCtx.lineWidth = Math.max(2, minDim * (0.035 - layer * 0.005));
      auroraCtx.lineCap = "round";
      auroraCtx.stroke();
    }

    // 3. Harmonic Ferrofluid / Liquid Glass Orb
    const baseR = minDim * (0.19 + bands.bass * 0.055 + bands.sub * 0.03);
    const pts = 96;
    auroraCtx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const ang = (i / pts) * Math.PI * 2;
      const deform =
        Math.sin(ang * 3 + auroraPhase * 1.7) * minDim * (0.008 + bands.bass * 0.022) +
        Math.cos(ang * 5 - auroraPhase * 2.3) * minDim * (0.005 + bands.lowMid * 0.016) +
        Math.sin(ang * 8 + auroraPhase * 3.1) * minDim * (bands.treble * 0.012);
      const r = baseR + deform;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) auroraCtx.moveTo(px, py);
      else auroraCtx.lineTo(px, py);
    }
    auroraCtx.closePath();

    const orbGrad = auroraCtx.createRadialGradient(
      cx - baseR * 0.32,
      cy - baseR * 0.34,
      baseR * 0.05,
      cx,
      cy,
      baseR * 1.18,
    );
    orbGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.72 + bands.treble * 0.24).toFixed(3)})`);
    orbGrad.addColorStop(0.34, `rgba(${r1}, ${g1}, ${b1}, 0.62)`);
    orbGrad.addColorStop(0.76, `rgba(${r2}, ${g2}, ${b2}, 0.26)`);
    orbGrad.addColorStop(1, `rgba(${r1}, ${g1}, ${b1}, 0.04)`);

    auroraCtx.fillStyle = orbGrad;
    auroraCtx.fill();
    auroraCtx.lineWidth = Math.max(1.4, minDim * 0.004);
    auroraCtx.strokeStyle = `rgba(255, 255, 255, ${(0.34 + bands.bass * 0.42).toFixed(3)})`;
    auroraCtx.stroke();

    // Inner orbital ring
    auroraCtx.beginPath();
    auroraCtx.ellipse(
      cx,
      cy,
      baseR * 1.42,
      baseR * 0.46,
      Math.sin(auroraPhase * 0.45) * 0.32,
      0,
      Math.PI * 2,
    );
    auroraCtx.strokeStyle = `rgba(${r1}, ${g1}, ${b1}, ${(0.18 + bands.highMid * 0.34).toFixed(3)})`;
    auroraCtx.lineWidth = Math.max(1, minDim * 0.003);
    auroraCtx.stroke();

    // 4. Starlight beat motes
    if (playing && !reduceMotion.matches && bands.bass > 0.42 && auroraMotes.length < 34) {
      const a = Math.random() * Math.PI * 2;
      auroraMotes.push({
        x: cx + Math.cos(a) * baseR * 0.9,
        y: cy + Math.sin(a) * baseR * 0.9,
        vx: Math.cos(a) * minDim * (0.08 + bands.bass * 0.18),
        vy: Math.sin(a) * minDim * (0.08 + bands.bass * 0.18),
        life: 1,
        size: Math.max(1.5, minDim * (0.004 + Math.random() * 0.005)),
      });
    }
    for (let i = auroraMotes.length - 1; i >= 0; i--) {
      const p = auroraMotes[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 0.95;
      if (p.life <= 0) {
        auroraMotes.splice(i, 1);
        continue;
      }
      auroraCtx.beginPath();
      auroraCtx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      auroraCtx.fillStyle = `rgba(255, 255, 255, ${(p.life * 0.75).toFixed(3)})`;
      auroraCtx.fill();
    }
    auroraCtx.restore();
  }

  function stepPhysics(now) {
    if (!stage.classList.contains("has-audio") || document.hidden) {
      physicsRaf = null;
      lastTs = 0;
      return;
    }

    if (window.__sapiraPerformance && !window.__sapiraPerformance.due(now, lastTs, "art")) {
      physicsRaf = requestAnimationFrame(stepPhysics); return;
    }
    const dt = lastTs ? Math.min(0.1, (now - lastTs) / 1000) : 0.016;
    lastTs = now;
    const nowSec = now / 1000;

    const playing = stageIsPlaying();
    const rate = media.playbackRate || 1;
    const curFile = core.getFiles()[core.getCurrent()];
    const isStream = Boolean(curFile?._isStream && !curFile._remoteAudio && !curFile._remoteVideo);
    const dur =
      !isStream && Number.isFinite(media.duration) && media.duration > 0
        ? media.duration
        : 0;
    const prog = isStream
      ? 0.5
      : dur > 0
        ? Math.min(1, Math.max(0, media.currentTime / dur))
        : 0;
    const bands = sampleAudioBands(nowSec, playing);

    let keepAlive = playing;

    if (activeDeck === "vinyl") {
      const rpm = vinylRpm === 45 ? 45 : 100 / 3;
      const targetVel = playing && !reduceMotion.matches ? (rpm / 60) * 360 * rate : 0;
      const accel = playing ? 0.14 : 0.048;
      platterVel += (targetVel - platterVel) * accel;
      if (!playing && Math.abs(platterVel) < 0.35) platterVel = 0;

      if (!isScrubbingStage) {
        platterAngle = (platterAngle + platterVel * dt + 360) % 360;
        audioDisc?.style.setProperty("--vinyl-deg", `${platterAngle.toFixed(2)}deg`);
      }

      if (vinylTonearm) {
        const armDeg = playing || isScrubbingStage ? 2 + prog * 14.5 : -18;
        vinylTonearm.style.setProperty("--arm-deg", `${armDeg.toFixed(2)}deg`);
        vinylTonearm.classList.toggle("is-tracking", playing);
      }
      if (Math.abs(platterVel) > 0) keepAlive = true;
    } else if (activeDeck === "cd") {
      // Optical CLV disc spin (faster on inner tracks, smooth shimmer)
      const baseDegPerSec = (2.1 - prog * 0.75) * 360 * rate;
      const targetVel = playing && !reduceMotion.matches ? baseDegPerSec : 0;
      platterVel += (targetVel - platterVel) * (playing ? 0.1 : 0.04);
      if (!playing && Math.abs(platterVel) < 0.5) platterVel = 0;

      if (!isScrubbingStage) {
        platterAngle = (platterAngle + platterVel * dt + 360) % 360;
        audioDisc?.style.setProperty("--vinyl-deg", `${platterAngle.toFixed(2)}deg`);
      }
      if (cdLaserLens) {
        cdLaserLens.style.setProperty("--laser-pos", `${(prog * 100).toFixed(1)}%`);
        cdLaserLens.style.setProperty(
          "--laser-glow",
          (playing ? 0.55 + bands.treble * 0.45 : 0.2).toFixed(2),
        );
      }
      if (Math.abs(platterVel) > 0) keepAlive = true;
    } else if (activeDeck === "cassette") {
      // Conservation of tape area between supply (L) and take-up (R) reels
      const minR = 0.44;
      const maxR = 1.0;
      const rLeft = Math.sqrt(maxR * maxR - prog * (maxR * maxR - minR * minR));
      const rRight = Math.sqrt(minR * minR + prog * (maxR * maxR - minR * minR));

      cassettePackL?.style.setProperty("--pack-scale", rLeft.toFixed(3));
      cassettePackR?.style.setProperty("--pack-scale", rRight.toFixed(3));
      if (cassetteScaleFill) {
        cassetteScaleFill.style.width = `${(prog * 100).toFixed(1)}%`;
      }
      cassetteHead?.classList.toggle("is-engaged", playing);

      if (playing && !reduceMotion.matches) {
        const linearSpeed = 72 * rate;
        hubAngleL = (hubAngleL - (linearSpeed / rLeft) * dt + 360) % 360;
        hubAngleR = (hubAngleR - (linearSpeed / rRight) * dt + 360) % 360;
        cassetteHubL?.style.setProperty("--hub-deg", `${hubAngleL.toFixed(1)}deg`);
        cassetteHubR?.style.setProperty("--hub-deg", `${hubAngleR.toFixed(1)}deg`);
      }

      // 7-segment stereo peak meter
      const level = playing
        ? Math.min(1, Math.max(bands.bass * 1.1, bands.lowMid * 0.95))
        : 0;
      const litCount = Math.round(level * cassetteVuLeds.length);
      cassetteVuLeds.forEach((led, idx) => {
        led.classList.toggle("is-on", idx < litCount);
        led.classList.toggle("is-hot", idx >= 5 && idx < litCount);
      });
    } else if (activeDeck === "reel") {
      const minR = 0.42;
      const maxR = 0.96;
      const rLeft = Math.sqrt(maxR * maxR - prog * (maxR * maxR - minR * minR));
      const rRight = Math.sqrt(minR * minR + prog * (maxR * maxR - minR * minR));

      reelPackL?.style.setProperty("--pack-scale", rLeft.toFixed(3));
      reelPackR?.style.setProperty("--pack-scale", rRight.toFixed(3));

      if (reelSpeedBadge) {
        reelSpeedBadge.textContent =
          rate > 1.06 ? "30 IPS" : rate < 0.94 ? "7.5 IPS" : "15 IPS";
      }

      if (playing && !reduceMotion.matches) {
        const linearSpeed = 92 * rate;
        hubAngleL = (hubAngleL - (linearSpeed / rLeft) * dt + 360) % 360;
        hubAngleR = (hubAngleR - (linearSpeed / rRight) * dt + 360) % 360;
        reelFlangeL?.style.setProperty("--reel-deg", `${hubAngleL.toFixed(1)}deg`);
        reelFlangeR?.style.setProperty("--reel-deg", `${hubAngleR.toFixed(1)}deg`);
      }

      // Spring tension roller micro-bounce on bass transients
      const flexL = playing ? -bands.bass * 4.5 : 0;
      const flexR = playing ? -bands.lowMid * 4.0 : 0;
      reelTensionL?.setAttribute("transform", `translate(0 ${flexL.toFixed(2)})`);
      reelTensionR?.setAttribute("transform", `translate(0 ${flexR.toFixed(2)})`);

      // Ballistic Analog VU Needles (-42deg rest -> +38deg +3dB)
      const targetL = playing ? -40 + Math.min(1, bands.bass * 1.15 + bands.lowMid * 0.35) * 76 : -42;
      const targetR = playing ? -40 + Math.min(1, bands.lowMid * 0.65 + bands.highMid * 0.78) * 76 : -42;
      vuLeftDeg += (targetL - vuLeftDeg) * (targetL > vuLeftDeg ? 0.32 : 0.1);
      vuRightDeg += (targetR - vuRightDeg) * (targetR > vuRightDeg ? 0.32 : 0.1);

      vuNeedleL?.style.setProperty("--vu-deg", `${vuLeftDeg.toFixed(2)}deg`);
      vuNeedleR?.style.setProperty("--vu-deg", `${vuRightDeg.toFixed(2)}deg`);
      vuPeakLed?.classList.toggle("is-hot", playing && (vuLeftDeg > 20 || vuRightDeg > 20));

      if (Math.abs(vuLeftDeg - -42) > 0.4 || Math.abs(vuRightDeg - -42) > 0.4) {
        keepAlive = true;
      }
    } else if (activeDeck === "aurora") {
      renderAuroraFrame(dt, nowSec, playing, bands);
      keepAlive = !reduceMotion.matches;
    }

    if (keepAlive) {
      physicsRaf = requestAnimationFrame(stepPhysics);
    } else {
      physicsRaf = null;
      lastTs = 0;
    }
  }

  function ensurePhysicsLoop() {
    if (genreDecks.has(activeDeck)) { stopPhysicsLoop(); return; }
    if (!stage.classList.contains("has-audio") || document.hidden) return;
    if (activeDeck === "aurora") {
      renderAuroraFrame(0.016, performance.now() / 1000, !media.paused && !media.ended, {
        sub: 0.1,
        bass: 0.12,
        lowMid: 0.1,
        highMid: 0.08,
        treble: 0.06,
      });
    }
    if (!physicsRaf) {
      lastTs = 0;
      physicsRaf = requestAnimationFrame(stepPhysics);
    }
  }

  function stopPhysicsLoop() {
    if (physicsRaf) cancelAnimationFrame(physicsRaf);
    physicsRaf = null;
    lastTs = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. DESIGNER GENERATIVE COVER ARTWORKS (Fallback when file has no ID3 art)
  // ═══════════════════════════════════════════════════════════════════════════
  const GEN_COVER_KEY = "sapira.web.genCoverStyle";
  const GEN_STYLES = ["emblem", "bauhaus", "topo", "solaris", "nocturne", "nebulosa", "tessera", "tidal"];
  const GEN_STYLE_LABELS = {
    emblem: "coverOriginal",
    bauhaus: "coverBauhaus",
    topo: "coverTopo",
    solaris: "coverSolaris",
    nocturne: "coverNocturne",
    nebulosa: "coverNebulosa",
    tessera: "coverTessera",
    tidal: "coverTidal",
  };

  let genStyleIndex = Math.max(
    0,
    GEN_STYLES.indexOf(sapiraStorage.getItem(GEN_COVER_KEY) || "emblem"),
  );
  let hasEmbeddedCover = false;
  let internalArtworkUpdate = false;
  const logoDefaultSrc = artwork?.getAttribute("src") || "./sapira.svg";

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function updateGenCoverLabel() {
    if (!genCoverLabel) return;
    const key = GEN_STYLE_LABELS[GEN_STYLES[genStyleIndex]];
    genCoverLabel.textContent =
      genStyleIndex === 0 ? t("coverArtGen") : t(key);
    btnGenCover?.classList.toggle("is-active", genStyleIndex > 0);
    if (btnGenCover) btnGenCover.title = t("coverGallery");
  }

  function buildGenerativeCoverDataUrl(styleName, preview = false) {
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    const titleStr = preview ? "Sapira" :
      byId("current-title")?.textContent?.trim() ||
      (file ? cleanFileName(file.name) : "Sapira");
    const artistStr = preview ? "ARTWORK COLLECTION" :
      byId("artist") && !byId("artist").hidden
        ? byId("artist").textContent.trim()
        : "SAPIRA STUDIO";

    const seed = hashString(`${titleStr}|${artistStr}|${styleName}`);
    const [r1, g1, b1] = parseThemeRgb("--accent-rgb", [171, 201, 255]);
    const [r2, g2, b2] = parseThemeRgb("--accent-2-rgb", [147, 197, 253]);

    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    if (!ctx) return logoDefaultSrc;

    // Editorial cover system — deterministic, theme-aware, static (no frame loop).
    const ink = (a=1) => `rgba(${r1},${g1},${b1},${a})`;
    const secondary = (a=1) => `rgba(${r2},${g2},${b2},${a})`;
    const rand = (i) => hashString(`${seed}:${i}`) / 4294967295;
    const tau = Math.PI * 2, phase = rand(0) * tau;
    const bg = ctx.createLinearGradient(0,0,512,512);
    bg.addColorStop(0,"#080a12"); bg.addColorStop(.55,`rgb(${Math.round(r1*.085)},${Math.round(g1*.09)},${Math.round(b1*.13)})`); bg.addColorStop(1,"#06070d");
    ctx.fillStyle=bg;ctx.fillRect(0,0,512,512);
    const halo=ctx.createRadialGradient(256,210,10,256,210,270);halo.addColorStop(0,ink(.12));halo.addColorStop(1,ink(0));ctx.fillStyle=halo;ctx.fillRect(0,0,512,512);
    function line(points, color, width=1, close=false) {
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));if(close)ctx.closePath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    function ellipse(x,y,rx,ry,angle,color,width=1,start=0,end=tau) {
      ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,start,end);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    ctx.save();ctx.beginPath();ctx.rect(22,22,468,378);ctx.clip();
    if(styleName === "topo") {
      // Sculpted contours — a coherent warped coordinate field, no overlapping random rings.
      for(let j=0;j<30;j++) {
        const rad=20+j*8, pts=[];
        for(let i=0;i<=200;i++){const t=i/200*tau;const d=rad*(1+.14*Math.sin(3*t+phase)+.055*Math.cos(5*t-phase));pts.push([256+Math.cos(t)*d+18*Math.sin(rad/95),205+Math.sin(t)*d*.76+12*Math.cos(rad/80)]);}
        line(pts,j%5===0?ink(.85):ink(.19+j/120),j%5===0?2:1, true);
      }
      for(let i=0;i<6;i++) {const x=50+i*82;line([[x,43],[x,50]],ink(.4));}
    } else if(styleName === "solaris") {
      const cx=256,cy=211;const glow=ctx.createRadialGradient(cx,cy,85,cx,cy,215);glow.addColorStop(0,ink(.04));glow.addColorStop(.45,ink(.25));glow.addColorStop(1,ink(0));ctx.fillStyle=glow;ctx.fillRect(0,0,512,400);
      for(let j=0;j<13;j++)ellipse(cx,cy,100+j*8,100+j*8,0,ink(j%4===0?.55:.13),j%4===0?1.8:1);
      for(let j=0;j<9;j++)ellipse(cx,cy,132+j*10,26+j*4,-.36,ink(.22+j*.045),j===7?2:1);
      const planet=ctx.createRadialGradient(cx-38,cy-36,4,cx,cy,108);planet.addColorStop(0,ink(.48));planet.addColorStop(.43,"#111a2b");planet.addColorStop(1,"#05060c");ctx.fillStyle=planet;ctx.beginPath();ctx.arc(cx,cy,103,0,tau);ctx.fill();ellipse(cx,cy,103,103,0,ink(.85),1.5);
      for(let j=0;j<9;j++)ellipse(cx,cy,132+j*10,26+j*4,-.36,ink(.25+j*.045),j===7?2:1,0,Math.PI);
      for(let j=0;j<45;j++){ctx.fillStyle=ink(.12+rand(j+500)*.5);ctx.fillRect(35+rand(j+100)*442,30+rand(j+200)*340,1+rand(j+300),1+rand(j+300));}
    } else if(styleName === "bauhaus") {
      // Swiss-inspired asymmetric architectural composition.
      for(let i=0;i<5;i++){const r=58+i*26;ellipse(214,211,r,r,0,ink(.18+i*.12),i===3?9:2,phase*.15+i*.32,phase*.15+i*.32+Math.PI*1.52);}
      const pts=[[184,72],[394,211],[184,350]];const face=ctx.createLinearGradient(184,72,394,350);face.addColorStop(0,ink(.6));face.addColorStop(1,secondary(.08));ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=face;ctx.fill();line(pts,ink(.92),2,true);line([[184,72],[240,211],[184,350]],ink(.5),1.4);line([[240,211],[394,211]],ink(.5));
      line([[52,96],[52,333],[110,333]],ink(.45));line([[404,96],[454,96],[454,333]],ink(.45));
    } else if(styleName === "nocturne") {
      for(let x=45;x<480;x+=26)line([[x,55],[x,365]],ink(.07));for(let y=55;y<380;y+=26)line([[45,y],[467,y]],ink(.07));
      for(let i=0;i<49;i++){const x=46+i*8.6;const h=(.3+.7*rand(i+10))*(55+130*Math.pow(Math.sin(i/48*Math.PI),2));const g=ctx.createLinearGradient(0,212-h,0,212+h);g.addColorStop(0,ink(.86));g.addColorStop(.5,ink(.12));g.addColorStop(1,secondary(.7));ctx.fillStyle=g;ctx.fillRect(x,212-h*.78,3.8,h*1.56);}
      line([[45,212],[467,212]],ink(.55));
    } else if(styleName === "nebulosa") {
      // Long-exposure optical filament, three interwoven orbits.
      for(let j=0;j<48;j++){const pts=[];for(let i=0;i<=240;i++){const t=i/240*tau;const a=t*3+phase+j*.013;const rad=114+46*Math.cos(t*2+j*.026);pts.push([256+Math.cos(a)*rad,212+Math.sin(a)*rad*.82]);}line(pts,j%12===0?ink(.63):secondary(.13),j%12===0?1.8:.8);}
      ellipse(256,212,190,154,-.15,ink(.12));
    } else if(styleName === "tessera") {
      // Cut-glass facets, softly illuminated in the current theme.
      const vertices=[];for(let ring=0;ring<4;ring++){const arr=[];for(let i=0;i<12;i++){const t=i/12*tau+(ring%2)*tau/24;const r=38+ring*48;arr.push([256+Math.cos(t)*r,211+Math.sin(t)*r*.9]);}vertices.push(arr);}
      function facet(pts,i){ctx.beginPath();pts.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=ink(.035+rand(i)*.35);ctx.fill();ctx.strokeStyle=ink(.12+rand(i+99)*.36);ctx.lineWidth=.85;ctx.stroke();}
      vertices[0].forEach((v,i)=>facet([[256,211],v,vertices[0][(i+1)%12]],i));for(let j=1;j<4;j++)for(let i=0;i<12;i++){const n=(i+1)%12;facet([vertices[j-1][i],vertices[j][i],vertices[j][n]],j*24+i);facet([vertices[j-1][i],vertices[j][n],vertices[j-1][n]],j*24+i+12);}
    } else if(styleName === "tidal") {
      // Oceanographic relief — layered ribbon geometry, not an audio waveform.
      for(let j=0;j<46;j++){const pts=[];for(let i=0;i<=170;i++){const x=22+i/170*468;const t=i/170*tau;const y=65+j*6.6+Math.sin(t*1.4+phase+j*.052)*38+Math.sin(t*2.7-j*.08)*13;pts.push([x,y]);}line(pts,j%7===0?ink(.72):secondary(.16+j*.005),j%7===0?1.6:.8);}
      ellipse(256,204,163,137,-.17,ink(.13));
    }
    ctx.restore();
    // Quiet editorial footer, enough room for names in every language.
    const fade=ctx.createLinearGradient(0,345,0,455);fade.addColorStop(0,"rgba(6,7,13,0)");fade.addColorStop(1,"#06070d");ctx.fillStyle=fade;ctx.fillRect(21,345,470,146);
    ctx.fillStyle=ink(.78);ctx.font="500 12px ui-monospace, Menlo, monospace";ctx.fillText("SAPIRA / ARTWORK",37,46);
    ctx.textAlign="right";ctx.fillText(String(GEN_STYLES.indexOf(styleName)).padStart(2,"0"),475,46);ctx.textAlign="left";
    line([[37,400],[475,400]],ink(.26));
    const fit=(str,max)=>{const chars=Array.from(str);while(chars.length&&ctx.measureText(chars.join("")).width>max)chars.pop();return chars.length<Array.from(str).length?chars.slice(0,-1).join("")+"…":str;};
    ctx.fillStyle="#f3f4fa";ctx.font="italic 400 37px Georgia, serif";ctx.fillText(fit(titleStr,438),37,445);
    ctx.fillStyle=ink(.88);ctx.font="500 13px system-ui, sans-serif";ctx.fillText(fit(artistStr.toUpperCase(),438),39,475);
    ctx.strokeStyle=ink(.21);ctx.lineWidth=1;ctx.strokeRect(20.5,20.5,471,471);

    return c.toDataURL("image/png");
  }

  let lastCoverKey = "", lastCoverUrl = "";
  function applyGenerativeCoverIfNeeded() {
    if (!artwork || hasEmbeddedCover || !stage.classList.contains("has-audio")) return;
    const styleName = GEN_STYLES[genStyleIndex];
    internalArtworkUpdate = true;
    if (styleName === "emblem") {
      artwork.src = logoDefaultSrc;
      artwork.classList.remove("cover-image");
    } else {
      const key = JSON.stringify([styleName, byId("current-title")?.textContent, byId("artist")?.textContent, byId("artist")?.hidden, parseThemeRgb("--accent-rgb", [171,201,255]), parseThemeRgb("--accent-2-rgb", [147,197,253])]);
      if (key !== lastCoverKey) { lastCoverUrl = buildGenerativeCoverDataUrl(styleName); lastCoverKey = key; }
      const dataUrl = lastCoverUrl;
      if (artwork.getAttribute("src") === dataUrl && artwork.classList.contains("cover-image")) { internalArtworkUpdate = false; return; }
      artwork.src = dataUrl;
      artwork.classList.add("cover-image");
      if ("mediaSession" in navigator && navigator.mediaSession.metadata) {
        try {
          const meta = navigator.mediaSession.metadata;
          navigator.mediaSession.metadata = new MediaMetadata({
            title: meta.title,
            artist: meta.artist,
            album: meta.album,
            artwork: [{ src: dataUrl, sizes: "512x512", type: "image/png" }],
          });
        } catch {}
      }
    }
    syncCassetteMetadata();
    setTimeout(() => {
      internalArtworkUpdate = false;
    }, 0);
  }

  function setCoverStyle(styleName) {
    if (hasEmbeddedCover || !GEN_STYLES.includes(styleName)) return;
    genStyleIndex = GEN_STYLES.indexOf(styleName);
    try { sapiraStorage.setItem(GEN_COVER_KEY, styleName); } catch {}
    updateGenCoverLabel();applyGenerativeCoverIfNeeded();
    showToast(`${t("coverToastPrefix")}: ${t(GEN_STYLE_LABELS[styleName])}`, "info", 1800);
  }
  function cycleCoverStyle() { setCoverStyle(GEN_STYLES[(genStyleIndex + 1) % GEN_STYLES.length]); }
  const coverGallery=document.createElement("dialog");
  coverGallery.id="sapira-cover-gallery";coverGallery.className="cover-gallery";coverGallery.setAttribute("aria-labelledby","cover-gallery-title");
  coverGallery.innerHTML='<header class="cover-gallery-head"><div><span class="cover-gallery-kicker">SAPIRA / ARTWORK</span><h2 id="cover-gallery-title"></h2></div><button type="button" class="cover-gallery-close"></button></header><p class="cover-gallery-description"></p><div class="cover-gallery-grid"></div>';
  document.body.append(coverGallery);
  const galleryClose=coverGallery.querySelector(".cover-gallery-close");
  galleryClose.addEventListener("click",()=>coverGallery.close());
  coverGallery.addEventListener("keydown",e=>e.stopPropagation());
  coverGallery.addEventListener("click",e=>{if(e.target===coverGallery){const r=coverGallery.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)coverGallery.close();}});
  function renderCoverGallery() {
    coverGallery.querySelector("h2").textContent=t("coverGallery");galleryClose.textContent=t("coverClose");
    coverGallery.querySelector("p").textContent=t("coverGalleryDesc");
    const grid=coverGallery.querySelector(".cover-gallery-grid");grid.replaceChildren();
    GEN_STYLES.forEach((style,i)=>{const button=document.createElement("button");button.type="button";button.className="cover-gallery-item";button.dataset.coverStyle=style;button.setAttribute("aria-pressed",String(i===genStyleIndex));
      const img=document.createElement("img");img.alt="";img.width=512;img.height=512;img.src=style==="emblem"?logoDefaultSrc:buildGenerativeCoverDataUrl(style,true);
      const name=document.createElement("span");name.textContent=t(GEN_STYLE_LABELS[style]);button.append(img,name);button.addEventListener("click",()=>{setCoverStyle(style);coverGallery.close();});grid.append(button);});
  }
  function openCoverGallery() {
    if(hasEmbeddedCover){showToast(t("coverEmbedded"),"info",1800);return;}
    if(!stage.classList.contains("has-audio"))return;
    renderCoverGallery();if(!coverGallery.open)coverGallery.showModal();
  }
  btnGenCover?.addEventListener("click",e=>{e.stopPropagation();openCoverGallery();});
  btnGenCover?.setAttribute("aria-haspopup","dialog");

  document.addEventListener("sapira:artwork", (e) => {
    if (internalArtworkUpdate) return;
    hasEmbeddedCover = !!e.detail?.hasCover;
    if (hasEmbeddedCover && coverGallery.open) coverGallery.close();
    if (btnGenCover) {
      btnGenCover.hidden = !stage.classList.contains("has-audio") || hasEmbeddedCover;
    }
    if (!hasEmbeddedCover && genStyleIndex > 0) {
      applyGenerativeCoverIfNeeded();
    } else {
      syncCassetteMetadata();
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. 3D MAGNETIC STAGE TILT, SONIC CLICK RIPPLES & INTERACTIVE SCRUBBING
  // ═══════════════════════════════════════════════════════════════════════════
  function stepTilt() {
    curTiltX += (targetTiltX - curTiltX) * 0.14;
    curTiltY += (targetTiltY - curTiltY) * 0.14;

    if (audioArt) {
      audioArt.style.setProperty("--tilt-x", `${curTiltX.toFixed(2)}deg`);
      audioArt.style.setProperty("--tilt-y", `${curTiltY.toFixed(2)}deg`);
      audioArt.style.setProperty("--glare-x", `${glareX.toFixed(1)}%`);
      audioArt.style.setProperty("--glare-y", `${glareY.toFixed(1)}%`);
    }

    if (
      Math.abs(targetTiltX - curTiltX) > 0.04 ||
      Math.abs(targetTiltY - curTiltY) > 0.04
    ) {
      tiltRaf = requestAnimationFrame(stepTilt);
    } else {
      tiltRaf = null;
    }
  }

  stage.addEventListener("pointermove", (e) => {
    if (reduceMotion.matches || !stage.classList.contains("has-audio")) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    targetTiltX = -ny * 11;
    targetTiltY = nx * 13;
    glareX = Math.min(95, Math.max(5, (nx + 0.5) * 100));
    glareY = Math.min(95, Math.max(5, (ny + 0.5) * 100));
    if (!tiltRaf) tiltRaf = requestAnimationFrame(stepTilt);
  });

  stage.addEventListener("pointerleave", () => {
    targetTiltX = 0;
    targetTiltY = 0;
    glareX = 50;
    glareY = 35;
    if (!tiltRaf) tiltRaf = requestAnimationFrame(stepTilt);
  });

  // Sonic Click Ripple helper
  const rippleLayer = byId("stage-ripple-layer");
  function spawnSonicRipple(clientX, clientY) {
    if (!rippleLayer || reduceMotion.matches) return;
    const rect = stage.getBoundingClientRect();
    const dot = document.createElement("span");
    dot.className = "sonic-ripple";
    dot.style.left = `${clientX - rect.left}px`;
    dot.style.top = `${clientY - rect.top}px`;
    rippleLayer.append(dot);
    dot.addEventListener("animationend", () => dot.remove(), { once: true });
    setTimeout(() => dot.remove(), 900);
  }

  // Interactive Platter / Tape Scrub + Click-to-Play/Pause on Audio Art
  const scrubHud = byId("stage-scrub-hud");
  const scrubTimeEl = byId("stage-scrub-time");
  const scrubDeltaEl = byId("stage-scrub-delta");

  let pointerDownInfo = null;

  audioArt?.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !stage.classList.contains("has-audio")) return;
    if (e.target.closest("#vinyl-tonearm")) return;

    const curFile = core.getFiles()[core.getCurrent()];
    const isStream = Boolean(curFile?._isStream && !curFile._remoteAudio && !curFile._remoteVideo);
    const dur =
      !isStream && Number.isFinite(media.duration) && media.duration > 0
        ? media.duration
        : 0;
    const rect = audioArt.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    pointerDownInfo = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: media.currentTime || 0,
      lastAngle: Math.atan2(e.clientY - cy, e.clientX - cx),
      accumDeg: 0,
      moved: false,
      dur,
      cx,
      cy,
    };
    try {
      audioArt.setPointerCapture(e.pointerId);
    } catch {}
  });

  audioArt?.addEventListener("pointermove", (e) => {
    if (!pointerDownInfo || e.pointerId !== pointerDownInfo.id) return;
    const dx = e.clientX - pointerDownInfo.startX;
    const dy = e.clientY - pointerDownInfo.startY;
    if (!pointerDownInfo.moved && Math.hypot(dx, dy) > 8 && pointerDownInfo.dur > 0) {
      pointerDownInfo.moved = true;
      isScrubbingStage = true;
      audioArt.classList.add("is-scrubbing");
    }
    if (!pointerDownInfo.moved || pointerDownInfo.dur <= 0) return;

    let deltaSec = 0;
    if (activeDeck === "vinyl" || activeDeck === "cd") {
      // Angular DJ platter scrub
      const ang = Math.atan2(e.clientY - pointerDownInfo.cy, e.clientX - pointerDownInfo.cx);
      let diff = ang - pointerDownInfo.lastAngle;
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      pointerDownInfo.lastAngle = ang;
      const degDelta = (diff * 180) / Math.PI;
      pointerDownInfo.accumDeg += degDelta;
      platterAngle = (platterAngle + degDelta + 360) % 360;
      audioDisc?.style.setProperty("--vinyl-deg", `${platterAngle.toFixed(2)}deg`);
      // 1 full revolution = 4 seconds of audio
      deltaSec = (pointerDownInfo.accumDeg / 360) * 4.5;
    } else {
      // Horizontal tape / ribbon shuttle scrub
      deltaSec = (dx / Math.max(180, stage.clientWidth * 0.6)) * Math.min(60, pointerDownInfo.dur * 0.35);
    }

    const nextTime = Math.min(
      pointerDownInfo.dur,
      Math.max(0, pointerDownInfo.startTime + deltaSec),
    );
    media.currentTime = nextTime;

    if (scrubHud && scrubTimeEl && scrubDeltaEl) {
      scrubHud.hidden = false;
      scrubTimeEl.textContent = `${formatTime(nextTime)} / ${formatTime(pointerDownInfo.dur)}`;
      const realDelta = nextTime - pointerDownInfo.startTime;
      const sign = realDelta >= 0 ? "+" : "−";
      scrubDeltaEl.textContent = `${sign}${formatTime(Math.abs(realDelta))}`;
    }
  });

  function finishStagePointer(e) {
    if (!pointerDownInfo || (e && e.pointerId !== pointerDownInfo.id)) return;
    const wasScrub = pointerDownInfo.moved;
    pointerDownInfo = null;
    isScrubbingStage = false;
    audioArt?.classList.remove("is-scrubbing");
    if (scrubHud) scrubHud.hidden = true;

    if (!wasScrub && e && e.type === "pointerup") {
      spawnSonicRipple(e.clientX, e.clientY);
      byId("play")?.click();
    }
    ensurePhysicsLoop();
  }

  audioArt?.addEventListener("pointerup", finishStagePointer);
  audioArt?.addEventListener("pointercancel", finishStagePointer);

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. PLAYER-WIDE MICRO-INTERACTIONS & MINI-ANIMATIONS
  // ═══════════════════════════════════════════════════════════════════════════

  // 4A. Body playing state + Live 3-bar mini-EQ inside active queue item
  function ensureQueueMiniEq() {
    const tracksList = byId("tracks");
    if (!tracksList) return;
    tracksList.querySelectorAll(".track-button").forEach((btn) => {
      if (!btn.querySelector(".queue-eq-bars")) {
        const bars = document.createElement("span");
        bars.className = "queue-eq-bars";
        bars.setAttribute("aria-hidden", "true");
        bars.innerHTML = "<i></i><i></i><i></i>";
        btn.prepend(bars);
      }
    });
  }

  const tracksEl = byId("tracks");
  if (tracksEl && "MutationObserver" in window) {
    new MutationObserver(() => {
      ensureQueueMiniEq();
    }).observe(tracksEl, { childList: true });
  }
  ensureQueueMiniEq();

  function syncPlayingBodyState() {
    const playing = stageIsPlaying();
    document.body.classList.toggle("is-playing", playing);
  }

  // 4B. Staggered Track Info Reveal on track change
  const trackInfoEl = document.querySelector(".track-info");
  let lastAnimatedKey = "";
  let metaAnimTimer = null;

  function triggerMetadataReveal() {
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    const key = file ? `${idx}:${file.name}` : "";
    syncCassetteMetadata();
    if (!trackInfoEl || !key || key === lastAnimatedKey || reduceMotion.matches) return;
    lastAnimatedKey = key;
    trackInfoEl.classList.remove("is-revealing");
    void trackInfoEl.offsetWidth;
    trackInfoEl.classList.add("is-revealing");
    clearTimeout(metaAnimTimer);
    metaAnimTimer = setTimeout(() => {
      trackInfoEl.classList.remove("is-revealing");
    }, 460);
  }

  // 4C. Tactile Button Spring Micro-Feedback (Play, Skip, Shuffle, Repeat, Mute, Tools)
  function attachSpringPop(el, cls = "micro-pop", duration = 280) {
    if (!el) return;
    el.addEventListener("click", () => {
      if (reduceMotion.matches) return;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), duration);
    });
  }

  attachSpringPop(byId("play"), "micro-play-pop", 340);
  attachSpringPop(byId("previous"), "micro-nudge-left", 280);
  attachSpringPop(byId("next"), "micro-nudge-right", 280);
  attachSpringPop(byId("shuffle"), "micro-pop", 260);
  attachSpringPop(byId("repeat"), "micro-pop", 260);
  attachSpringPop(byId("mute"), "micro-pop", 260);

  document.querySelectorAll(".tool-btn, .pill-btn").forEach((btn) => {
    attachSpringPop(btn, "micro-pop", 240);
  });

  // ─── Event Wiring ───────────────────────────────────────────────────────────
  for (const ev of ["loadedmetadata", "play", "playing", "pause", "ended", "emptied", "ratechange"]) {
    media.addEventListener(ev, () => {
      syncPlayingBodyState();
      syncDeckDOM(false);
      if (ev === "loadedmetadata") {
        triggerMetadataReveal();
        if (!hasEmbeddedCover && genStyleIndex > 0) {
          applyGenerativeCoverIfNeeded();
        }
      }
      if (stage.classList.contains("has-audio")) {
        ensurePhysicsLoop();
      }
    });
  }

  media.addEventListener("timeupdate", () => {
    // Keep tape pack radii accurate on manual timeline seek while paused
    if (media.paused && (activeDeck === "cassette" || activeDeck === "reel" || activeDeck === "cd")) {
      ensurePhysicsLoop();
    }
  });

  document.addEventListener("sapira:streamplaying", () => {
    if (stage.classList.contains("has-audio")) ensurePhysicsLoop();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && stage.classList.contains("has-audio")) {
      ensurePhysicsLoop();
    }
  });

  if ("MutationObserver" in window) {
    new MutationObserver(() => {
      syncDeckDOM(false);
    }).observe(stage, { attributes: true, attributeFilter: ["class"] });

    new MutationObserver(() => {
      if (!hasEmbeddedCover && genStyleIndex > 0) {
        applyGenerativeCoverIfNeeded();
      }
      if (activeDeck === "aurora" && stage.classList.contains("has-audio")) {
        ensurePhysicsLoop();
      }
    }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "style"],
    });
  }

  // Keyboard shortcut: G cycles Stage Artworks, Z toggles Ambient Fullscreen Deck
  const btnAmbientDeck = byId("btn-ambient-deck");
  const btnShareState = byId("btn-share-state");
  const ambientHud = byId("ambient-deck-hud");
  const ambientClock = byId("ambient-clock");
  const ambientTitle = byId("ambient-title");
  const ambientSub = byId("ambient-sub");
  const ambientPlay = byId("ambient-play");
  const ambientPrev = byId("ambient-prev");
  const ambientNext = byId("ambient-next");
  const ambientExit = byId("ambient-exit");

  let isAmbientDeck = false;
  let ambientClockTimer = null;
  let ambientIdleTimer = null;

  function updateAmbientClockAndMeta() {
    if (!isAmbientDeck) return;
    if (ambientClock) {
      const now = new Date();
      ambientClock.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes(),
      ).padStart(2, "0")}`;
    }
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    const tNode = byId("current-title");
    const aNode = byId("artist");
    if (ambientTitle) {
      ambientTitle.textContent =
        (file && tNode?.textContent?.trim()) ||
        (file ? cleanFileName(file.name) : "Sapira Studio");
    }
    if (ambientSub) {
      ambientSub.textContent =
        aNode && !aNode.hidden && aNode.textContent.trim()
          ? aNode.textContent.trim()
          : t(DECK_LABEL_KEYS[activeDeck]);
    }
    if (ambientPlay) {
      ambientPlay.textContent = !media.paused && !media.ended ? "❚❚" : "▶";
    }
  }

  function bumpAmbientHud() {
    if (!isAmbientDeck) return;
    document.body.classList.remove("ambient-cursor-idle");
    clearTimeout(ambientIdleTimer);
    ambientIdleTimer = setTimeout(() => {
      if (isAmbientDeck && !media.paused) {
        document.body.classList.add("ambient-cursor-idle");
      }
    }, 3200);
  }

  function setAmbientDeck(next, { announce = true } = {}) {
    const target = Boolean(next && stage.classList.contains("has-audio"));
    if (target === isAmbientDeck) return;
    isAmbientDeck = target;
    document.body.classList.toggle("is-ambient-deck", isAmbientDeck);
    document.body.classList.remove("ambient-cursor-idle");
    btnAmbientDeck?.classList.toggle("is-active", isAmbientDeck);
    btnAmbientDeck?.setAttribute("aria-pressed", String(isAmbientDeck));
    if (ambientHud) ambientHud.hidden = !isAmbientDeck;

    clearInterval(ambientClockTimer);
    clearTimeout(ambientIdleTimer);

    if (isAmbientDeck) {
      updateAmbientClockAndMeta();
      ambientClockTimer = setInterval(updateAmbientClockAndMeta, 15000);
      bumpAmbientHud();
      requestAnimationFrame(() => {
        updateDockIndicator();
        ensurePhysicsLoop();
      });
      if (announce) showToast(t("ambientEnterToast"), "info", 2400);
    } else {
      requestAnimationFrame(updateDockIndicator);
    }
  }

  function toggleAmbientDeck() {
    setAmbientDeck(!isAmbientDeck);
  }

  btnAmbientDeck?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleAmbientDeck();
  });
  ambientExit?.addEventListener("click", (e) => {
    e.stopPropagation();
    setAmbientDeck(false);
  });
  ambientPlay?.addEventListener("click", (e) => {
    e.stopPropagation();
    byId("play")?.click();
  });
  ambientPrev?.addEventListener("click", (e) => {
    e.stopPropagation();
    byId("prev")?.click();
  });
  ambientNext?.addEventListener("click", (e) => {
    e.stopPropagation();
    byId("next")?.click();
  });

  ["play", "pause", "loadedmetadata", "emptied"].forEach((ev) =>
    media.addEventListener(ev, updateAmbientClockAndMeta),
  );
  document.addEventListener("sapira:streamselect", updateAmbientClockAndMeta);
  stage.addEventListener("mousemove", bumpAmbientHud, { passive: true });
  stage.addEventListener("touchstart", bumpAmbientHud, { passive: true });

  // Shareable Deep-Link Builder (?radio=...&deck=...&theme=...)
  function copyShareableStateLink() {
    try {
      const url = new URL(window.location.href.split("#")[0]);
      url.search = "";
      url.searchParams.set("deck", activeDeck);
      if (activeDeck === "vinyl" && vinylRpm === 45) {
        url.searchParams.set("rpm", "45");
      }
      const themeVal = document.documentElement.dataset.color || "";
      if (themeVal && themeVal !== "sapphire") {
        url.searchParams.set("theme", themeVal);
      }
      const activeFile = core.getFiles()[core.getCurrent()];
      if (activeFile?._stationId && /^(ro|it)-/.test(String(activeFile._stationId))) {
        url.searchParams.set("radio", activeFile._stationId);
      }
      navigator.clipboard?.writeText(url.toString()).then(
        () => showToast(t("shareLinkCopied"), "info", 2200),
        () => {},
      );
    } catch {}
  }

  btnShareState?.addEventListener("click", (e) => {
    e.stopPropagation();
    copyShareableStateLink();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isAmbientDeck) {
      e.preventDefault();
      setAmbientDeck(false);
      return;
    }
    const tag = e.target?.tagName;
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      e.target?.isContentEditable
    ) {
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === "g" || e.key === "G") && stage.classList.contains("has-audio")) {
      e.preventDefault();
      cycleDeck();
    } else if ((e.key === "z" || e.key === "Z") && stage.classList.contains("has-audio")) {
      e.preventDefault();
      toggleAmbientDeck();
    }
  });

  document.addEventListener("sapira:lang", applyStaticTranslations);

  // Apply URL query deep-links (?theme=...&deck=...&rpm=45&ambient=1)
  (function applyStageDeepLinks() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qTheme = params.get("theme");
      if (
        qTheme &&
        ["sapphire", "violet", "emerald", "amber", "monochrome", "ambient"].includes(qTheme)
      ) {
        core.applyTheme?.(qTheme);
      }
      const qRpm = params.get("rpm");
      if (qRpm === "45" || qRpm === "33") {
        vinylRpm = qRpm === "45" ? 45 : 33;
        sapiraStorage.setItem(RPM_KEY, String(vinylRpm));
      }
      const qDeck = params.get("deck");
      if (qDeck && DECKS.includes(qDeck)) {
        activeDeck = qDeck;
        sapiraStorage.setItem(DECK_KEY, activeDeck);
      }
      if (params.get("ambient") === "1") {
        setTimeout(() => {
          if (stage.classList.contains("has-audio")) {
            setAmbientDeck(true, { announce: false });
          }
        }, 450);
      }
    } catch {}
  })();

  // Keep visual state synchronized even when native radio uses a separate audio element.
  // No polling while the page is hidden.
  let genreTimer = null;
  function syncMotionTimer() {
    if (genreTimer !== null) clearInterval(genreTimer);
    genreTimer = null;
    syncGenreMotion();
    if (!document.hidden) genreTimer = setInterval(syncGenreMotion, 350);
  }
  document.addEventListener("visibilitychange", syncMotionTimer);
  for (const event of ["sapira:streamplaying", "sapira:radio-state", "sapira:playback-selection", "sapira:source-release"]) document.addEventListener(event, syncGenreMotion);
  for (const event of ["playing", "pause", "ended", "emptied", "waiting"]) media.addEventListener(event, syncGenreMotion);
  syncMotionTimer();

  // Initial sync
  applyStaticTranslations();
  syncDeckDOM(false);
  syncPlayingBodyState();

  // Expose public API for Command Palette & external modules
  window.__sapiraArtworks = {
    setDeck: (mode) => setDeck(mode, { announce: true }),
    cycleDeck,
    getDeck: () => activeDeck,
    toggleVinylRpm,
    cycleCoverStyle,
    openCoverGallery,
    toggleAmbientDeck,
    copyShareableStateLink,
  };
})();
