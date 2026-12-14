/**
 * Sapira Web — Pro Features Module
 * - Ambient theme extracted from album artwork & video frames
 * - Video frame thumbnail preview & hover/scrub time tooltip on seek
 * - Drag-to-reorder play queue (mouse + mobile touch grip)
 * - Overlapping GainNode Crossfade (Off / 2s / 3s / 4s)
 * - Per-file Bookmarks with timeline pins & sidebar list
 * - Full-resolution Video Screenshot capture
 */
(function initSapiraProFeatures() {
  "use strict";

  const core = window.__sapiraCore;
  if (!core) return;

  const {
    byId,
    media,
    stage,
    artwork,
    labels,
    isPhoto,
    fileKey,
    cleanFileName,
    formatTime,
    showToast,
  } = core;

  // ─── I18N Extensions ────────────────────────────────────────────────────────
  Object.assign(labels.en, {
    themeAmbient: "Ambient Artwork",
    bookmarkBtn: "Bookmark",
    bookmarksTitle: "Bookmarks",
    bookmarksEmpty: "No bookmarks yet — press Bookmark or K while playing.",
    bookmarkAdded: "Bookmark saved at {t}",
    bookmarkRemoved: "Bookmark removed",
    screenshotBtn: "Snap",
    screenshotSaved: "Screenshot saved ({w}×{h})",
    screenshotError: "Could not capture video frame.",
    crossfadeOff: "Crossfade: Off",
    crossfadeSec: "Crossfade: {s}s",
    crossfadeToast: "Crossfade set to {s}s",
    crossfadeToastOff: "Crossfade disabled",
    shortcutBookmark: "Add timestamp bookmark",
    shortcutScreenshot: "Capture video screenshot",
  });

  Object.assign(labels.ro, {
    themeAmbient: "Ambient din copertă",
    bookmarkBtn: "Semn",
    bookmarksTitle: "Semne de timp",
    bookmarksEmpty: "Niciun semn salvat — apasă Semn sau tasta K în timpul redării.",
    bookmarkAdded: "Semn salvat la {t}",
    bookmarkRemoved: "Semn șters",
    screenshotBtn: "Captură",
    screenshotSaved: "Captură salvată ({w}×{h})",
    screenshotError: "Cadrul video nu a putut fi capturat.",
    crossfadeOff: "Crossfade: Oprit",
    crossfadeSec: "Crossfade: {s}s",
    crossfadeToast: "Crossfade setat la {s}s",
    crossfadeToastOff: "Crossfade dezactivat",
    shortcutBookmark: "Adaugă semn de timp",
    shortcutScreenshot: "Captură cadru video",
  });

  Object.assign(labels.it, {
    themeAmbient: "Ambiente dalla copertina",
    bookmarkBtn: "Segnalibro",
    bookmarksTitle: "Segnalibri",
    bookmarksEmpty: "Nessun segnalibro — premi Segnalibro o K durante la riproduzione.",
    bookmarkAdded: "Segnalibro salvato a {t}",
    bookmarkRemoved: "Segnalibro rimosso",
    screenshotBtn: "Scatta",
    screenshotSaved: "Istantanea salvata ({w}×{h})",
    screenshotError: "Impossibile acquisire il fotogramma video.",
    crossfadeOff: "Dissolvenza: Off",
    crossfadeSec: "Dissolvenza: {s}s",
    crossfadeToast: "Dissolvenza impostata a {s}s",
    crossfadeToastOff: "Dissolvenza disattivata",
    shortcutBookmark: "Aggiungi segnalibro temporale",
    shortcutScreenshot: "Cattura fotogramma video",
  });

  const t = (key) => labels[core.getLanguage()]?.[key] || labels.en[key] || key;

  function applyDomTranslations() {
    document.querySelectorAll("[data-text]").forEach((node) => {
      const val = labels[core.getLanguage()]?.[node.dataset.text];
      if (val) node.textContent = val;
    });
    core.applyTheme(document.documentElement.dataset.theme);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. AMBIENT THEME FROM ARTWORK & VIDEO FRAMES
  // ═══════════════════════════════════════════════════════════════════════════
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = 32;
  sampleCanvas.height = 32;
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  let currentPalette = null;
  let videoArtBlobUrl = null;

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        case b:
          h = (r - g) / d + 4;
          break;
      }
      h /= 6;
    }
    return [h * 360, s, l];
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function rgbHex([r, g, b]) {
    return (
      "#" +
      [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")
    );
  }

  function extractPaletteFromSource(sourceEl) {
    if (!sampleCtx || !sourceEl) return null;
    try {
      sampleCtx.clearRect(0, 0, 32, 32);
      sampleCtx.drawImage(sourceEl, 0, 0, 32, 32);
      const { data } = sampleCtx.getImageData(0, 0, 32, 32);
      const buckets = Array.from({ length: 12 }, () => ({
        weight: 0,
        hSum: 0,
        sSum: 0,
      }));
      let totalChroma = 0;

      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
        if (l < 0.08 || l > 0.94 || s < 0.12) continue;
        const weight = s * (1 - Math.abs(l - 0.5) * 1.35);
        if (weight <= 0) continue;
        const idx = Math.min(11, Math.floor(h / 30));
        buckets[idx].weight += weight;
        buckets[idx].hSum += h * weight;
        buckets[idx].sSum += s * weight;
        totalChroma += weight;
      }

      if (totalChroma < 1.5) {
        return {
          accent: [225, 231, 239],
          accent2: [186, 230, 253],
          art: "#262c3a",
          wash: "#1e2230",
        };
      }

      buckets.sort((a, b) => b.weight - a.weight);
      const primary = buckets[0];
      const baseHue = primary.hSum / primary.weight;
      const baseSat = Math.min(0.88, Math.max(0.58, (primary.sSum / primary.weight) * 1.15));
      const secondBucket = buckets[1]?.weight > primary.weight * 0.28 ? buckets[1] : null;
      const secondHue = secondBucket
        ? secondBucket.hSum / secondBucket.weight
        : (baseHue + 34) % 360;

      const accentRgb = hslToRgb(baseHue, baseSat, 0.78);
      const accent2Rgb = hslToRgb(secondHue, Math.min(0.9, baseSat * 1.05), 0.74);
      const artRgb = hslToRgb(baseHue, Math.min(0.55, baseSat * 0.75), 0.22);
      const washRgb = hslToRgb(baseHue, Math.min(0.5, baseSat * 0.7), 0.16);

      return {
        accent: accentRgb,
        accent2: accent2Rgb,
        art: rgbHex(artRgb),
        wash: rgbHex(washRgb),
      };
    } catch {
      return null;
    }
  }

  const AMBIENT_PROPS = [
    "--accent",
    "--accent-rgb",
    "--accent-2",
    "--accent-2-rgb",
    "--art",
    "--wash",
  ];

  function clearAmbientCssVars() {
    const rootStyle = document.documentElement.style;
    AMBIENT_PROPS.forEach((p) => rootStyle.removeProperty(p));
    core.invalidateVizColors();
  }

  function applyAmbientCssVars(palette) {
    const root = document.documentElement;
    const isAmbientMode = root.dataset.theme === "ambient";
    if (!palette) {
      clearAmbientCssVars();
      return;
    }
    if (isAmbientMode) {
      root.style.setProperty("--accent", rgbHex(palette.accent));
      root.style.setProperty("--accent-rgb", palette.accent.join(", "));
      root.style.setProperty("--accent-2", rgbHex(palette.accent2));
      root.style.setProperty("--accent-2-rgb", palette.accent2.join(", "));
      root.style.setProperty("--art", palette.art);
      root.style.setProperty("--wash", palette.wash);
    } else {
      clearAmbientCssVars();
      // Subtle transport tint from cover art even in named themes
      root.style.setProperty("--art", palette.art);
    }
    core.invalidateVizColors();
  }

  function refreshArtworkPalette() {
    if (!artwork || !artwork.complete || !artwork.naturalWidth) return;
    const hasCover = artwork.classList.contains("cover-image");
    currentPalette = hasCover ? extractPaletteFromSource(artwork) : null;
    applyAmbientCssVars(currentPalette);
  }

  artwork?.addEventListener("load", refreshArtworkPalette);
  document.addEventListener("sapira:artwork", () => {
    if (artwork?.complete) refreshArtworkPalette();
  });

  // Video frame ambient extraction + Media Session video frame artwork
  function sampleVideoAmbientAndArtwork() {
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    if (!file || isPhoto(file) || media.videoWidth === 0) return;
    const pal = extractPaletteFromSource(media);
    if (pal) {
      currentPalette = pal;
      applyAmbientCssVars(currentPalette);
    }
    // Also capture a 256px frame for mobile Lock Screen MediaSession if video
    try {
      const c = document.createElement("canvas");
      const ratio = media.videoWidth / media.videoHeight || 16 / 9;
      c.width = 320;
      c.height = Math.max(1, Math.round(320 / ratio));
      c.getContext("2d")?.drawImage(media, 0, 0, c.width, c.height);
      c.toBlob(
        (blob) => {
          if (!blob || core.getFiles()[core.getCurrent()] !== file) return;
          if (videoArtBlobUrl) URL.revokeObjectURL(videoArtBlobUrl);
          videoArtBlobUrl = URL.createObjectURL(blob);
          if (navigator.mediaSession?.metadata) {
            const meta = navigator.mediaSession.metadata;
            navigator.mediaSession.metadata = new MediaMetadata({
              title: meta.title,
              artist: meta.artist,
              album: meta.album,
              artwork: [{ src: videoArtBlobUrl, sizes: `${c.width}x${c.height}`, type: "image/jpeg" }],
            });
          }
        },
        "image/jpeg",
        0.82,
      );
    } catch {}
  }

  media.addEventListener("loadeddata", () => {
    if (media.videoWidth > 0) {
      setTimeout(sampleVideoAmbientAndArtwork, 180);
    }
  });

  byId("theme")?.addEventListener("change", () => {
    applyAmbientCssVars(currentPalette);
  });

  // Restore "ambient" selection if previously saved
  if (sapiraStorage.getItem("sapira.web.theme") === "ambient") {
    core.applyTheme("ambient");
    applyAmbientCssVars(currentPalette);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. VIDEO THUMBNAIL PREVIEW ON SEEK (+ AUDIO TIME TOOLTIP)
  // ═══════════════════════════════════════════════════════════════════════════
  const seekWrap = byId("seek-wrap");
  const seekPreview = byId("seek-preview");
  const seekThumbCanvas = byId("seek-thumb-canvas");
  const seekPreviewTime = byId("seek-preview-time");

  const thumbVideo = document.createElement("video");
  thumbVideo.muted = true;
  thumbVideo.playsInline = true;
  thumbVideo.preload = "metadata";

  let thumbVideoSrc = "";
  let thumbBusy = false;
  let pendingThumbTime = null;
  const thumbFrameCache = new Map(); // bucketKey -> ImageBitmap / Canvas

  function resetThumbExtractor() {
    thumbVideoSrc = "";
    thumbBusy = false;
    pendingThumbTime = null;
    thumbFrameCache.clear();
    thumbVideo.removeAttribute("src");
    thumbVideo.load();
    if (seekPreview) seekPreview.hidden = true;
  }

  function ensureThumbVideoReady() {
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    const url = core.getObjectUrl();
    if (!file || isPhoto(file) || media.videoWidth === 0 || !url) return false;
    if (thumbVideoSrc !== url) {
      thumbFrameCache.clear();
      thumbVideoSrc = url;
      thumbVideo.src = url;
    }
    return true;
  }

  function drawCachedThumb(source) {
    if (!seekThumbCanvas || !source) return;
    const ratio = (media.videoWidth || 16) / (media.videoHeight || 9);
    const w = 160;
    const h = Math.max(68, Math.min(120, Math.round(w / ratio)));
    if (seekThumbCanvas.width !== w) seekThumbCanvas.width = w;
    if (seekThumbCanvas.height !== h) seekThumbCanvas.height = h;
    const ctx = seekThumbCanvas.getContext("2d");
    ctx?.drawImage(source, 0, 0, w, h);
    seekThumbCanvas.hidden = false;
  }

  function requestVideoThumb(timeSec) {
    if (!ensureThumbVideoReady()) {
      if (seekThumbCanvas) seekThumbCanvas.hidden = true;
      return;
    }
    const bucket = Math.round(timeSec * 2) / 2;
    if (thumbFrameCache.has(bucket)) {
      drawCachedThumb(thumbFrameCache.get(bucket));
      return;
    }
    pendingThumbTime = bucket;
    if (thumbBusy) return;
    processNextThumb();
  }

  function processNextThumb() {
    if (pendingThumbTime === null || !thumbVideoSrc) {
      thumbBusy = false;
      return;
    }
    const target = pendingThumbTime;
    pendingThumbTime = null;
    thumbBusy = true;

    const finish = () => {
      thumbVideo.removeEventListener("seeked", onSeeked);
      thumbVideo.removeEventListener("error", onError);
      thumbBusy = false;
      if (pendingThumbTime !== null) processNextThumb();
    };

    const onSeeked = () => {
      try {
        if (thumbVideo.videoWidth > 0) {
          const snap = document.createElement("canvas");
          snap.width = 160;
          snap.height = Math.max(
            68,
            Math.round(160 / (thumbVideo.videoWidth / thumbVideo.videoHeight)),
          );
          snap.getContext("2d")?.drawImage(thumbVideo, 0, 0, snap.width, snap.height);
          if (thumbFrameCache.size >= 36) {
            const oldest = thumbFrameCache.keys().next().value;
            thumbFrameCache.delete(oldest);
          }
          thumbFrameCache.set(target, snap);
          if (pendingThumbTime === null) drawCachedThumb(snap);
        }
      } catch {}
      finish();
    };

    const onError = () => finish();

    thumbVideo.addEventListener("seeked", onSeeked, { once: true });
    thumbVideo.addEventListener("error", onError, { once: true });
    try {
      thumbVideo.currentTime = Math.max(0, target);
    } catch {
      finish();
    }
  }

  function updateSeekPreviewFromClientX(clientX) {
    if (!seekWrap || !seekPreview || !seekPreviewTime) return;
    if (core.getFiles()[core.getCurrent()]?._isStream) {
      seekPreview.hidden = true;
      return;
    }
    const dur = media.duration;
    if (!Number.isFinite(dur) || dur <= 0) {
      seekPreview.hidden = true;
      return;
    }
    const rect = seekWrap.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const hoverTime = ratio * dur;
    seekPreviewTime.textContent = formatTime(hoverTime);

    const isVideo = media.videoWidth > 0 && !!core.getObjectUrl();
    seekPreview.classList.toggle("is-video-thumb", isVideo);
    if (isVideo) {
      requestVideoThumb(hoverTime);
    } else if (seekThumbCanvas) {
      seekThumbCanvas.hidden = true;
    }

    seekPreview.hidden = false;
    const halfW = isVideo ? 84 : 28;
    const clampedX = Math.max(halfW, Math.min(rect.width - halfW, ratio * rect.width));
    seekPreview.style.left = `${clampedX}px`;
  }

  seekWrap?.addEventListener("pointermove", (e) => {
    updateSeekPreviewFromClientX(e.clientX);
  });
  seekWrap?.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") updateSeekPreviewFromClientX(e.clientX);
  });
  seekWrap?.addEventListener("pointerleave", () => {
    if (seekPreview) seekPreview.hidden = true;
  });
  seekWrap?.addEventListener("pointerup", (e) => {
    if (e.pointerType !== "mouse" && seekPreview) {
      setTimeout(() => {
        seekPreview.hidden = true;
      }, 280);
    }
  });
  media.addEventListener("emptied", resetThumbExtractor);

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. DRAG TO REORDER QUEUE (MOUSE + TOUCH GRIP)
  // ═══════════════════════════════════════════════════════════════════════════
  const tracksList = byId("tracks");
  let dragFromIdx = -1;
  let dragToIdx = -1;
  let dragRowEl = null;

  function clearDropIndicators() {
    tracksList?.querySelectorAll("li").forEach((li) => {
      li.classList.remove("is-dragging-row", "drop-before", "drop-after");
    });
  }

  tracksList?.addEventListener("pointerdown", (e) => {
    const handle = e.target instanceof Element ? e.target.closest(".drag-handle") : null;
    if (!handle) return;
    const row = handle.closest("li");
    if (!row || core.getFiles().length < 2) return;

    e.preventDefault();
    dragFromIdx = Number(row.dataset.index);
    dragToIdx = dragFromIdx;
    dragRowEl = row;
    row.classList.add("is-dragging-row");
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {}

    const onMove = (ev) => {
      const rows = [...tracksList.querySelectorAll("li")];
      let targetIdx = dragFromIdx;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i].getBoundingClientRect();
        const midY = r.top + r.height / 2;
        if (ev.clientY < midY) {
          targetIdx = i;
          break;
        }
        targetIdx = i;
      }
      rows.forEach((li, idx) => {
        li.classList.remove("drop-before", "drop-after");
        if (idx === targetIdx && idx !== dragFromIdx) {
          li.classList.add(targetIdx < dragFromIdx ? "drop-before" : "drop-after");
        }
      });
      dragToIdx = targetIdx;
    };

    const onEnd = (ev) => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onEnd);
      handle.removeEventListener("pointercancel", onEnd);
      try {
        handle.releasePointerCapture(ev.pointerId);
      } catch {}
      clearDropIndicators();
      if (dragFromIdx >= 0 && dragToIdx >= 0 && dragFromIdx !== dragToIdx) {
        core.reorderTrack(dragFromIdx, dragToIdx);
      }
      dragFromIdx = -1;
      dragToIdx = -1;
      dragRowEl = null;
    };

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onEnd);
    handle.addEventListener("pointercancel", onEnd);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. OVERLAPPING GAINNODE CROSSFADE (OFF / 2s / 3s / 4s)
  // ═══════════════════════════════════════════════════════════════════════════
  const CROSSFADE_KEY = "sapira.web.crossfade";
  const CROSSFADE_STEPS = [0, 2, 3, 4];
  const btnCrossfade = byId("btn-crossfade");
  let crossfadeSec = Number(sapiraStorage.getItem(CROSSFADE_KEY)) || 0;
  if (!CROSSFADE_STEPS.includes(crossfadeSec)) crossfadeSec = 0;

  let crossfadeLockTrack = -1;
  let activeTailCleanup = null;

  function renderCrossfadeBtn() {
    if (!btnCrossfade) return;
    btnCrossfade.setAttribute("aria-pressed", String(crossfadeSec > 0));
    btnCrossfade.textContent =
      crossfadeSec > 0
        ? t("crossfadeSec").replace("{s}", String(crossfadeSec))
        : t("crossfadeOff");
  }

  function stopActiveTail() {
    if (activeTailCleanup) {
      activeTailCleanup();
      activeTailCleanup = null;
    }
  }

  function triggerCrossfadeTransition(fadeDurationSec, nextPlaybackRate = null) {
    const files = core.getFiles();
    const cur = core.getCurrent();
    const nextIdx = core.nextIndex();
    if (
      nextIdx === undefined ||
      nextIdx === cur ||
      core.getRepeat() === 2 ||
      !files[cur] ||
      !files[nextIdx] ||
      isPhoto(files[cur]) ||
      isPhoto(files[nextIdx]) ||
      files[cur]._isStream ||
      files[nextIdx]._isStream
    ) {
      return false;
    }

    const outgoingUrl = core.getObjectUrl();
    if (!outgoingUrl) return false;

    core.prepareAudioGraph();
    const audioCtx = core.getAudioContext();
    const mainGain = core.getMainGain();
    const analyser = core.getAnalyser();
    if (!audioCtx || !mainGain || !analyser) return false;

    stopActiveTail();
    crossfadeLockTrack = nextIdx;

    const outStartTime = media.currentTime;
    const outRate = media.playbackRate || 1;
    const outVolume = media.muted ? 0 : media.volume;
    const dur = Math.max(1, Math.min(6, fadeDurationSec || 3));

    // Spawn auxiliary tail deck for outgoing track
    const tailAudio = new Audio();
    tailAudio.preload = "auto";
    tailAudio.src = outgoingUrl;
    tailAudio.playbackRate = outRate;
    tailAudio.volume = outVolume;

    let tailSource = null;
    const tailGain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    tailGain.gain.setValueAtTime(1, now);
    tailGain.gain.linearRampToValueAtTime(0.0001, now + dur);

    try {
      tailSource = audioCtx.createMediaElementSource(tailAudio);
      tailSource.connect(tailGain);
      tailGain.connect(analyser);
      tailAudio.currentTime = outStartTime;
      tailAudio.play().catch(() => {});
    } catch {}

    // Ramp incoming track on main media GainNode 0 → 1
    mainGain.gain.cancelScheduledValues(now);
    mainGain.gain.setValueAtTime(0.0001, now);
    mainGain.gain.linearRampToValueAtTime(1, now + dur);

    core.select(nextIdx, true);
    if (nextPlaybackRate && Number.isFinite(nextPlaybackRate)) {
      media.playbackRate = nextPlaybackRate;
    }

    const timer = setTimeout(() => {
      stopActiveTail();
    }, dur * 1000 + 250);

    activeTailCleanup = () => {
      clearTimeout(timer);
      try {
        tailAudio.pause();
        tailAudio.removeAttribute("src");
        tailAudio.load();
        tailSource?.disconnect();
        tailGain.disconnect();
      } catch {}
    };

    return true;
  }

  btnCrossfade?.addEventListener("click", () => {
    const idx = CROSSFADE_STEPS.indexOf(crossfadeSec);
    crossfadeSec = CROSSFADE_STEPS[(idx + 1) % CROSSFADE_STEPS.length];
    sapiraStorage.setItem(CROSSFADE_KEY, String(crossfadeSec));
    renderCrossfadeBtn();
    showToast(
      crossfadeSec > 0
        ? t("crossfadeToast").replace("{s}", String(crossfadeSec))
        : t("crossfadeToastOff"),
      "info",
    );
  });

  media.addEventListener("loadedmetadata", () => {
    crossfadeLockTrack = -1;
  });

  media.addEventListener("timeupdate", () => {
    // Yield to Auto-DJ if Auto-DJ is actively managing transitions
    if (window.__sapiraAutoDj?.isActive?.()) return;
    if (crossfadeSec <= 0 || media.paused || media.ended) return;
    const dur = media.duration;
    if (!Number.isFinite(dur) || dur < crossfadeSec * 2 + 2) return;
    const remaining = dur - media.currentTime;
    if (remaining <= crossfadeSec && remaining > 0.3 && crossfadeLockTrack !== core.getCurrent()) {
      crossfadeLockTrack = core.getCurrent();
      triggerCrossfadeTransition(crossfadeSec);
    }
  });

  window.__sapiraCrossfade = {
    triggerTransition: triggerCrossfadeTransition,
    getSeconds: () => crossfadeSec,
    stopTail: stopActiveTail,
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. BOOKMARKS PER FILE (BUTTON + PINS + SIDEBAR LIST)
  // ═══════════════════════════════════════════════════════════════════════════
  const BOOKMARKS_KEY = "sapira.web.bookmarks";
  const btnBookmark = byId("btn-bookmark");
  const bookmarksList = byId("bookmarks-list");
  const bookmarksCount = byId("bookmarks-count");
  const bookmarkPins = byId("bookmark-pins");

  function loadBookmarksStore() {
    try {
      const parsed = JSON.parse(sapiraStorage.getItem(BOOKMARKS_KEY) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveBookmarksStore(store) {
    try {
      const keys = Object.keys(store);
      if (keys.length > 50) {
        keys.slice(0, keys.length - 50).forEach((k) => delete store[k]);
      }
      sapiraStorage.setItem(BOOKMARKS_KEY, JSON.stringify(store));
    } catch {}
  }

  function addBookmarkForCurrent() {
    const file = core.getFiles()[core.getCurrent()];
    if (!file || isPhoto(file) || !Number.isFinite(media.duration)) return;
    const time = Math.max(0, Math.round(media.currentTime * 10) / 10);
    const key = fileKey(file);
    const store = loadBookmarksStore();
    const entry = store[key] || { name: file.name, items: [] };
    entry.name = file.name;
    if (!entry.items.some((b) => Math.abs(b.time - time) < 0.8)) {
      entry.items.push({ time, createdAt: Date.now() });
      entry.items.sort((a, b) => a.time - b.time);
      if (entry.items.length > 25) entry.items.length = 25;
    }
    store[key] = entry;
    saveBookmarksStore(store);
    renderBookmarksUI();
    core.redrawTimeline();
    showToast(t("bookmarkAdded").replace("{t}", formatTime(time)), "success");
  }

  function removeBookmark(key, time) {
    const store = loadBookmarksStore();
    if (!store[key]) return;
    store[key].items = store[key].items.filter((b) => Math.abs(b.time - time) > 0.05);
    if (!store[key].items.length) delete store[key];
    saveBookmarksStore(store);
    renderBookmarksUI();
    core.redrawTimeline();
    showToast(t("bookmarkRemoved"), "info");
  }

  function renderBookmarkPins() {
    if (!bookmarkPins) return;
    bookmarkPins.replaceChildren();
    const file = core.getFiles()[core.getCurrent()];
    const dur = media.duration;
    if (!file || isPhoto(file) || !Number.isFinite(dur) || dur <= 0) return;
    const store = loadBookmarksStore();
    const items = store[fileKey(file)]?.items || [];
    items.forEach((bm) => {
      if (bm.time > dur) return;
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "bookmark-pin";
      pin.style.left = `${(bm.time / dur) * 100}%`;
      pin.title = formatTime(bm.time);
      pin.setAttribute("aria-label", `Bookmark ${formatTime(bm.time)}`);
      pin.addEventListener("click", (e) => {
        e.stopPropagation();
        media.currentTime = bm.time;
        if (media.paused) core.startPlayback();
      });
      bookmarkPins.append(pin);
    });
  }

  function renderBookmarksUI() {
    renderBookmarkPins();
    if (!bookmarksList) return;
    const store = loadBookmarksStore();
    const files = core.getFiles();
    const curFile = files[core.getCurrent()];
    const curKey = curFile ? fileKey(curFile) : "";

    const allRows = [];
    Object.entries(store).forEach(([key, group]) => {
      if (!Array.isArray(group?.items)) return;
      const inQueueIdx = files.findIndex((f) => fileKey(f) === key);
      group.items.forEach((bm) => {
        allRows.push({
          key,
          name: group.name || "Track",
          time: bm.time,
          isCurrent: key === curKey,
          inQueueIdx,
        });
      });
    });

    allRows.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return a.time - b.time;
    });

    if (bookmarksCount) {
      bookmarksCount.textContent = String(allRows.length);
      bookmarksCount.hidden = allRows.length === 0;
    }

    bookmarksList.replaceChildren();
    if (!allRows.length) {
      const p = document.createElement("p");
      p.className = "recent-empty";
      p.textContent = t("bookmarksEmpty");
      bookmarksList.append(p);
      return;
    }

    allRows.forEach((item) => {
      const wrap = document.createElement("div");
      wrap.className = "bookmark-row" + (item.isCurrent ? " is-current" : "");

      const jumpBtn = document.createElement("button");
      jumpBtn.type = "button";
      jumpBtn.className = "recent-item bookmark-jump";

      const badge = document.createElement("span");
      badge.className = "bookmark-time-pill";
      badge.textContent = formatTime(item.time);

      const titleSpan = document.createElement("span");
      titleSpan.className = "recent-name";
      titleSpan.textContent = cleanFileName(item.name);

      jumpBtn.append(badge, titleSpan);
      jumpBtn.addEventListener("click", () => {
        if (item.isCurrent) {
          media.currentTime = item.time;
          if (media.paused) core.startPlayback();
        } else if (item.inQueueIdx >= 0) {
          core.select(item.inQueueIdx, true);
          media.addEventListener(
            "loadedmetadata",
            () => {
              media.currentTime = Math.min(item.time, media.duration || item.time);
            },
            { once: true },
          );
        } else {
          showToast(labels[core.getLanguage()].recentReselect, "warn");
          byId("files")?.click();
        }
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "bookmark-del";
      delBtn.textContent = "×";
      delBtn.setAttribute("aria-label", "Remove bookmark");
      delBtn.addEventListener("click", () => removeBookmark(item.key, item.time));

      wrap.append(jumpBtn, delBtn);
      bookmarksList.append(wrap);
    });
  }

  btnBookmark?.addEventListener("click", addBookmarkForCurrent);
  media.addEventListener("loadedmetadata", renderBookmarksUI);
  media.addEventListener("emptied", renderBookmarksUI);

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. SCREENSHOT FROM VIDEO (FULL NATIVE RESOLUTION)
  // ═══════════════════════════════════════════════════════════════════════════
  const btnScreenshot = byId("btn-screenshot");
  const shutterFlash = byId("shutter-flash");

  function syncVideoToolVisibility() {
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    const isVideo = !!file && !isPhoto(file) && media.videoWidth > 0;
    if (btnScreenshot) btnScreenshot.hidden = !isVideo;
  }

  function captureVideoScreenshot() {
    const idx = core.getCurrent();
    const file = core.getFiles()[idx];
    if (!file || isPhoto(file) || media.videoWidth === 0) return;

    try {
      const w = media.videoWidth;
      const h = media.videoHeight;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(media, 0, 0, w, h);

      if (shutterFlash) {
        shutterFlash.hidden = false;
        shutterFlash.classList.remove("flash-run");
        void shutterFlash.offsetWidth;
        shutterFlash.classList.add("flash-run");
        setTimeout(() => {
          shutterFlash.hidden = true;
        }, 380);
      }

      canvas.toBlob((blob) => {
        if (!blob) {
          showToast(t("screenshotError"), "error");
          return;
        }
        const stamp = formatTime(media.currentTime).replace(":", "m") + "s";
        const base = cleanFileName(file.name) || "sapira-frame";
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${base} - ${stamp}.png`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        showToast(
          t("screenshotSaved").replace("{w}", String(w)).replace("{h}", String(h)),
          "success",
        );
      }, "image/png");
    } catch {
      showToast(t("screenshotError"), "error");
    }
  }

  btnScreenshot?.addEventListener("click", captureVideoScreenshot);
  media.addEventListener("loadedmetadata", syncVideoToolVisibility);
  media.addEventListener("emptied", syncVideoToolVisibility);

  // Keyboard shortcuts: K → Bookmark, C → Video Screenshot
  document.addEventListener("keydown", (e) => {
    const tag = e.target?.tagName;
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      e.target?.isContentEditable ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    if (e.key === "k" || e.key === "K") {
      if (core.getCurrent() >= 0 && !isPhoto(core.getFiles()[core.getCurrent()])) {
        e.preventDefault();
        addBookmarkForCurrent();
      }
    } else if (e.key === "c" || e.key === "C") {
      if (media.videoWidth > 0) {
        e.preventDefault();
        captureVideoScreenshot();
      }
    }
  });

  // Sync labels on language toggle
  document.addEventListener("sapira:lang", () => {
    applyDomTranslations();
    renderCrossfadeBtn();
    renderBookmarksUI();
  });

  // Initial render
  applyDomTranslations();
  renderCrossfadeBtn();
  renderBookmarksUI();
  syncVideoToolVisibility();
})();
