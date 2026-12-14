/**
 * Sapira Web — Cinema Video Pro & Studio Audio DSP Module
 * - Real-time GPU Video Ambilight Halo around player
 * - Frame-by-frame step (, / .), 90° rotation, aspect-ratio modes & live video filters
 * - Studio DSP Bus: Night Mode Compressor, Auto-Gain (RMS), Slowed+Reverb, Nightcore, 432 Hz
 * - Local A–B Loop WAV Clip Exporter (16-bit PCM RIFF WAVE)
 */
(function initSapiraStudioFeatures() {
  "use strict";

  const core = window.__sapiraCore;
  if (!core) return;

  const {
    byId,
    media,
    stage,
    labels,
    isPhoto,
    cleanFileName,
    formatTime,
    showToast,
  } = core;

  // ─── I18N Extensions ────────────────────────────────────────────────────────
  Object.assign(labels.en, {
    subsPaired: "Paired local subtitles loaded automatically",
    ambilightBtn: "Ambilight",
    ambilightOn: "GPU Ambilight enabled",
    ambilightOff: "GPU Ambilight disabled",
    videoToolsBtn: "Frame",
    vidReset: "Reset",
    aspectFit: "Aspect: Fit",
    aspectFill: "Aspect: Fill",
    aspect169: "Aspect: 16:9",
    aspect219: "Aspect: 21:9",
    dspDynamics: "Dynamics",
    dspCreative: "Studio FX",
    nightModeBtn: "Night Mode",
    nightModeOn: "Night Mode compressor enabled",
    nightModeOff: "Night Mode disabled",
    autoGainBtn: "Auto-Gain (RMS)",
    autoGainOn: "Auto-Gain loudness normalization enabled",
    autoGainOff: "Auto-Gain disabled",
    fxNormal: "Normal",
    fxSlowed: "Slowed + Reverb",
    fxNightcore: "Nightcore",
    exportAbBtn: "Save clip",
    exportAbDone: "Saved A–B clip ({dur}s WAV)",
    exportAbBusy: "Encoding WAV clip…",
    exportAbError: "Could not export audio clip for this source.",
    shortcutFrame: "Frame step back / forward (video)",
    shortcutPalette: "Open Command Palette",
  });

  Object.assign(labels.ro, {
    subsPaired: "Subtitrarea locală a fost asociată automat",
    ambilightBtn: "Ambilight",
    ambilightOn: "GPU Ambilight activat",
    ambilightOff: "GPU Ambilight dezactivat",
    videoToolsBtn: "Cadru",
    vidReset: "Resetează",
    aspectFit: "Aspect: Încadrat",
    aspectFill: "Aspect: Umplere",
    aspect169: "Aspect: 16:9",
    aspect219: "Aspect: 21:9",
    dspDynamics: "Dinamică",
    dspCreative: "Efecte Studio",
    nightModeBtn: "Mod Noapte",
    nightModeOn: "Compresor Mod Noapte activat",
    nightModeOff: "Mod Noapte dezactivat",
    autoGainBtn: "Auto-Gain (RMS)",
    autoGainOn: "Normalizare volum Auto-Gain activată",
    autoGainOff: "Auto-Gain dezactivat",
    fxNormal: "Normal",
    fxSlowed: "Slowed + Reverb",
    fxNightcore: "Nightcore",
    exportAbBtn: "Salvează clip",
    exportAbDone: "Clip A–B salvat ({dur}s WAV)",
    exportAbBusy: "Se exportă clipul WAV…",
    exportAbError: "Nu s-a putut exporta clipul audio pentru această sursă.",
    shortcutFrame: "Pas cadru înapoi / înainte (video)",
    shortcutPalette: "Deschide Command Palette",
  });

  Object.assign(labels.it, {
    subsPaired: "Sottotitoli locali associati automaticamente",
    ambilightBtn: "Ambilight",
    ambilightOn: "GPU Ambilight attivato",
    ambilightOff: "GPU Ambilight disattivato",
    videoToolsBtn: "Quadro",
    vidReset: "Ripristina",
    aspectFit: "Proporzioni: Adatta",
    aspectFill: "Proporzioni: Riempi",
    aspect169: "Proporzioni: 16:9",
    aspect219: "Proporzioni: 21:9",
    dspDynamics: "Dinamica",
    dspCreative: "Effetti Studio",
    nightModeBtn: "Modalità Notte",
    nightModeOn: "Compressore Modalità Notte attivato",
    nightModeOff: "Modalità Notte disattivata",
    autoGainBtn: "Volume Auto (RMS)",
    autoGainOn: "Normalizzazione volume Auto-Gain attivata",
    autoGainOff: "Volume Auto disattivato",
    fxNormal: "Normale",
    fxSlowed: "Rallentato + Riverbero",
    fxNightcore: "Nightcore",
    exportAbBtn: "Salva clip",
    exportAbDone: "Clip A–B salvata ({dur}s WAV)",
    exportAbBusy: "Codifica clip WAV in corso…",
    exportAbError: "Impossibile esportare la clip audio per questa sorgente.",
    shortcutFrame: "Fotogramma indietro / avanti (video)",
    shortcutPalette: "Apri Command Palette",
  });

  const t = (key) => labels[core.getLanguage()]?.[key] || labels.en[key] || key;

  function applyStaticLabels() {
    document.querySelectorAll("[data-text]").forEach((node) => {
      const val = labels[core.getLanguage()]?.[node.dataset.text];
      if (val != null) node.textContent = val;
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. REAL-TIME GPU VIDEO AMBILIGHT HALO
  // ═══════════════════════════════════════════════════════════════════════════
  const AMBILIGHT_KEY = "sapira.web.ambilight";
  const ambilightCanvas = byId("ambilight-canvas");
  const ambilightCtx = ambilightCanvas?.getContext("2d");
  const btnAmbilight = byId("btn-ambilight");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let ambilightEnabled = sapiraStorage.getItem(AMBILIGHT_KEY) !== "0";
  let ambilightRaf = null;
  let lastAmbilightTs = 0;

  function isVideoActive() {
    const file = core.getFiles()[core.getCurrent()];
    return !!file && !isPhoto(file) && media.videoWidth > 0;
  }

  function paintAmbilightFrame() {
    if (!ambilightCtx || !ambilightCanvas || !isVideoActive()) return;
    try {
      ambilightCtx.drawImage(
        media,
        0,
        0,
        ambilightCanvas.width,
        ambilightCanvas.height,
      );
    } catch {}
  }

  function stepAmbilight(now) {
    if (
      !ambilightEnabled ||
      reduceMotion.matches ||
      !isVideoActive() ||
      media.paused ||
      media.ended ||
      document.hidden
    ) {
      ambilightRaf = null;
      return;
    }
    if (now - lastAmbilightTs >= (window.__sapiraPerformance?.interval("halo") ?? 48) - 1.5) {
      lastAmbilightTs = now;
      paintAmbilightFrame();
    }
    ambilightRaf = requestAnimationFrame(stepAmbilight);
  }

  function syncAmbilightState() {
    const video = isVideoActive();
    if (btnAmbilight) {
      btnAmbilight.hidden = !video;
      btnAmbilight.setAttribute("aria-pressed", String(ambilightEnabled));
    }
    const showHalo = video && ambilightEnabled && !reduceMotion.matches;
    if (ambilightCanvas) {
      ambilightCanvas.hidden = !showHalo;
      if (showHalo) paintAmbilightFrame();
    }
    if (showHalo && !media.paused && !media.ended && !ambilightRaf) {
      ambilightRaf = requestAnimationFrame(stepAmbilight);
    } else if (!showHalo && ambilightRaf) {
      cancelAnimationFrame(ambilightRaf);
      ambilightRaf = null;
    }
  }

  function toggleAmbilight() {
    ambilightEnabled = !ambilightEnabled;
    sapiraStorage.setItem(AMBILIGHT_KEY, ambilightEnabled ? "1" : "0");
    syncAmbilightState();
    showToast(ambilightEnabled ? t("ambilightOn") : t("ambilightOff"), "info");
  }

  btnAmbilight?.addEventListener("click", toggleAmbilight);
  for (const ev of ["loadedmetadata", "loadeddata", "play", "playing", "pause", "seeked", "emptied"]) {
    media.addEventListener(ev, syncAmbilightState);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. VIDEO PRO: FRAME STEP, ROTATE 90°, ASPECT RATIO & LIVE PICTURE FILTERS
  // ═══════════════════════════════════════════════════════════════════════════
  const btnVideoPro = byId("btn-video-pro");
  const videoProPanel = byId("video-pro-panel");
  const btnFramePrev = byId("btn-frame-prev");
  const btnFrameNext = byId("btn-frame-next");
  const btnVidRotate = byId("btn-vid-rotate");
  const btnVidAspect = byId("btn-vid-aspect");
  const vidAspectLabel = byId("vid-aspect-label");
  const btnVidReset = byId("btn-vid-reset");
  const vidBrightness = byId("vid-brightness");
  const vidContrast = byId("vid-contrast");
  const vidSaturation = byId("vid-saturation");

  const ASPECT_MODES = ["fit", "fill", "16:9", "21:9"];
  let vidTurns = 0;
  let vidAspectIdx = 0;

  function applyVideoTransformsAndFilters() {
    if (!isVideoActive()) {
      media.style.removeProperty("transform");
      media.style.removeProperty("filter");
      media.style.removeProperty("object-fit");
      media.style.removeProperty("aspect-ratio");
      stage.style.removeProperty("aspect-ratio");
      return;
    }

    const b = Number(vidBrightness?.value ?? 100);
    const c = Number(vidContrast?.value ?? 100);
    const s = Number(vidSaturation?.value ?? 100);
    if (b === 100 && c === 100 && s === 100) {
      media.style.removeProperty("filter");
    } else {
      media.style.filter = `brightness(${b}%) contrast(${c}%) saturate(${s}%)`;
    }

    const mode = ASPECT_MODES[vidAspectIdx];
    media.style.objectFit = mode === "fill" ? "cover" : "contain";
    if (mode === "16:9") stage.style.aspectRatio = "16 / 9";
    else if (mode === "21:9") stage.style.aspectRatio = "21 / 9";
    else stage.style.removeProperty("aspect-ratio");

    const sideways = vidTurns % 2 === 1;
    const scale = sideways ? 0.5625 : 1;
    if (vidTurns === 0) {
      media.style.removeProperty("transform");
    } else {
      media.style.transform = `rotate(${vidTurns * 90}deg) scale(${scale})`;
    }

    if (vidAspectLabel) {
      const mapKey = {
        fit: "aspectFit",
        fill: "aspectFill",
        "16:9": "aspect169",
        "21:9": "aspect219",
      }[mode];
      vidAspectLabel.textContent = t(mapKey);
    }
  }

  function resetVideoTransforms() {
    vidTurns = 0;
    vidAspectIdx = 0;
    if (vidBrightness) vidBrightness.value = "100";
    if (vidContrast) vidContrast.value = "100";
    if (vidSaturation) vidSaturation.value = "100";
    applyVideoTransformsAndFilters();
  }

  function stepVideoFrame(dir) {
    if (!isVideoActive()) return;
    if (!media.paused) media.pause();
    const frameDur = 1 / 30;
    const dur = Number.isFinite(media.duration) ? media.duration : Infinity;
    media.currentTime = Math.max(0, Math.min(dur, media.currentTime + dir * frameDur));
  }

  function syncVideoProVisibility() {
    const video = isVideoActive();
    if (btnVideoPro) {
      btnVideoPro.hidden = !video;
      if (!video) {
        btnVideoPro.setAttribute("aria-pressed", "false");
        if (videoProPanel) videoProPanel.hidden = true;
      }
    }
    if (!video) resetVideoTransforms();
    else applyVideoTransformsAndFilters();
  }

  btnVideoPro?.addEventListener("click", () => {
    if (!videoProPanel) return;
    const show = videoProPanel.hidden;
    videoProPanel.hidden = !show;
    btnVideoPro.setAttribute("aria-pressed", String(show));
  });

  btnFramePrev?.addEventListener("click", () => stepVideoFrame(-1));
  btnFrameNext?.addEventListener("click", () => stepVideoFrame(1));
  btnVidRotate?.addEventListener("click", () => {
    vidTurns = (vidTurns + 1) % 4;
    applyVideoTransformsAndFilters();
  });
  btnVidAspect?.addEventListener("click", () => {
    vidAspectIdx = (vidAspectIdx + 1) % ASPECT_MODES.length;
    applyVideoTransformsAndFilters();
  });
  btnVidReset?.addEventListener("click", resetVideoTransforms);
  [vidBrightness, vidContrast, vidSaturation].forEach((el) =>
    el?.addEventListener("input", applyVideoTransformsAndFilters),
  );

  media.addEventListener("loadedmetadata", syncVideoProVisibility);
  media.addEventListener("emptied", syncVideoProVisibility);

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. STUDIO AUDIO DSP BUS (NIGHT MODE, AUTO-GAIN RMS, SLOWED+REVERB, 432HZ)
  // ═══════════════════════════════════════════════════════════════════════════
  const NIGHT_KEY = "sapira.web.nightMode";
  const AUTOGAIN_KEY = "sapira.web.autoGain";
  const btnNightMode = byId("btn-night-mode");
  const btnAutoGain = byId("btn-autogain");
  const fxButtons = [...document.querySelectorAll("[data-fx]")];

  let nightMode = sapiraStorage.getItem(NIGHT_KEY) === "1";
  let autoGainEnabled = sapiraStorage.getItem(AUTOGAIN_KEY) === "1";
  let currentFx = "normal";

  let dspNodes = null; // { autoGain, dry, wet, convolver, comp, makeup }
  const trackGainMap = new WeakMap(); // File -> linear gain (0.45..2.1)
  const decodedBuffers = new WeakMap(); // File -> AudioBuffer (for A-B WAV export)

  function createWarmHallImpulse(context, durationSec = 1.85, decay = 2.6) {
    const sr = context.sampleRate;
    const len = Math.floor(sr * durationSec);
    const impulse = context.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const tNorm = i / len;
        const env = Math.pow(1 - tNorm, decay);
        const white = Math.random() * 2 - 1;
        // One-pole lowpass damping for warm acoustic hall tail
        lp = lp * 0.68 + white * 0.32;
        data[i] = lp * env * 0.55;
      }
    }
    return impulse;
  }

  function attachStudioDspGraph() {
    const eq = window.__sapiraEq;
    if (!eq?.dspIn || !eq?.meter || !eq?.context || dspNodes) return;
    const ctx = eq.context;

    try {
      eq.dspIn.disconnect();

      const autoGain = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const convolver = ctx.createConvolver();
      convolver.buffer = createWarmHallImpulse(ctx);

      const comp = ctx.createDynamicsCompressor();
      const makeup = ctx.createGain();

      // dspIn → autoGain → (dry + convolver→wet) → comp → makeup → meter
      eq.dspIn.connect(autoGain);
      autoGain.connect(dry);
      autoGain.connect(convolver);
      convolver.connect(wet);
      dry.connect(comp);
      wet.connect(comp);
      comp.connect(makeup);
      makeup.connect(eq.meter);

      dspNodes = { autoGain, dry, wet, convolver, comp, makeup, ctx };
      syncDspNodeParams();
    } catch {}
  }

  function computeTrackAutoGain(audioBuffer) {
    const data = audioBuffer.getChannelData(0);
    const step = 8;
    let sumSq = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += step) {
      const v = data[i];
      const sq = v * v;
      if (sq > 1e-5) {
        // Gate silence below -50 dBFS
        sumSq += sq;
        count++;
      }
    }
    if (count < 100) return 1;
    const rms = Math.sqrt(sumSq / count);
    const targetRms = 0.165; // ~ -15.6 dBFS perceptual target
    return Math.max(0.45, Math.min(2.05, targetRms / rms));
  }

  function setMediaPreservesPitch(preserve) {
    if ("preservesPitch" in media) media.preservesPitch = preserve;
    if ("mozPreservesPitch" in media) media.mozPreservesPitch = preserve;
    if ("webkitPreservesPitch" in media) media.webkitPreservesPitch = preserve;
  }

  function syncDspNodeParams() {
    btnNightMode?.setAttribute("aria-pressed", String(nightMode));
    btnAutoGain?.setAttribute("aria-pressed", String(autoGainEnabled));
    fxButtons.forEach((b) => b.classList.toggle("active", b.dataset.fx === currentFx));

    if (!dspNodes) return;
    const { autoGain, dry, wet, comp, makeup, ctx } = dspNodes;
    const now = ctx.currentTime;

    // 1. Auto-Gain
    const file = core.getFiles()[core.getCurrent()];
    const normFactor = autoGainEnabled && file ? trackGainMap.get(file) || 1 : 1;
    autoGain.gain.setTargetAtTime(normFactor, now, 0.05);

    // 2. Night Mode Compressor vs Transparent Safety Limiter
    if (nightMode) {
      comp.threshold.setValueAtTime(-28, now);
      comp.knee.setValueAtTime(22, now);
      comp.ratio.setValueAtTime(6, now);
      comp.attack.setValueAtTime(0.005, now);
      comp.release.setValueAtTime(0.22, now);
      makeup.gain.setTargetAtTime(1.65, now, 0.05);
    } else {
      comp.threshold.setValueAtTime(-2.5, now);
      comp.knee.setValueAtTime(6, now);
      comp.ratio.setValueAtTime(12, now);
      comp.attack.setValueAtTime(0.003, now);
      comp.release.setValueAtTime(0.12, now);
      makeup.gain.setTargetAtTime(1, now, 0.05);
    }

    // 3. Creative Reverb Wet/Dry
    if (currentFx === "slowed") {
      dry.gain.setTargetAtTime(0.86, now, 0.04);
      wet.gain.setTargetAtTime(0.38, now, 0.04);
    } else if (currentFx === "nightcore") {
      dry.gain.setTargetAtTime(0.95, now, 0.04);
      wet.gain.setTargetAtTime(0.09, now, 0.04);
    } else {
      dry.gain.setTargetAtTime(1, now, 0.04);
      wet.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  function applyCreativeFx(fxName) {
    currentFx = fxName;
    if (fxName !== "normal") core.prepareAudioGraph();
    attachStudioDspGraph();

    if (fxName === "slowed") {
      setMediaPreservesPitch(false);
      media.playbackRate = 0.86;
    } else if (fxName === "nightcore") {
      setMediaPreservesPitch(false);
      media.playbackRate = 1.22;
    } else if (fxName === "432hz") {
      setMediaPreservesPitch(false);
      media.playbackRate = 432 / 440;
    } else {
      setMediaPreservesPitch(true);
      const savedSpeed = parseFloat(sapiraStorage.getItem("sapira.web.speed") || "1") || 1;
      media.playbackRate = savedSpeed;
    }
    syncDspNodeParams();
  }

  document.addEventListener("sapira:audiograph", attachStudioDspGraph);
  if (window.__sapiraEq) attachStudioDspGraph();

  btnNightMode?.addEventListener("click", () => {
    nightMode = !nightMode;
    sapiraStorage.setItem(NIGHT_KEY, nightMode ? "1" : "0");
    core.prepareAudioGraph();
    attachStudioDspGraph();
    syncDspNodeParams();
    showToast(nightMode ? t("nightModeOn") : t("nightModeOff"), "info");
  });

  btnAutoGain?.addEventListener("click", () => {
    autoGainEnabled = !autoGainEnabled;
    sapiraStorage.setItem(AUTOGAIN_KEY, autoGainEnabled ? "1" : "0");
    core.prepareAudioGraph();
    attachStudioDspGraph();
    syncDspNodeParams();
    showToast(autoGainEnabled ? t("autoGainOn") : t("autoGainOff"), "info");
  });

  fxButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyCreativeFx(btn.dataset.fx || "normal"));
  });

  media.addEventListener("loadedmetadata", () => {
    if (currentFx !== "normal") {
      // Re-apply pitch/rate mode to newly loaded element source
      applyCreativeFx(currentFx);
    } else {
      syncDspNodeParams();
    }
  });

  // Chain onto AudioBuffer hook (shared with BPM & Spectrogram — single decode!)
  const prevOnBuffer = window.__sapiraOnAudioBuffer;
  window.__sapiraOnAudioBuffer = function (file, audioBuffer, peaks) {
    prevOnBuffer?.(file, audioBuffer, peaks);
    decodedBuffers.set(file, audioBuffer);
    trackGainMap.set(file, computeTrackAutoGain(audioBuffer));
    if (core.getFiles()[core.getCurrent()] === file) {
      syncDspNodeParams();
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. EXPORT A–B LOOP SEGMENT AS 16-BIT PCM .WAV
  // ═══════════════════════════════════════════════════════════════════════════
  const btnExportAb = byId("btn-export-ab");

  function syncExportAbVisibility() {
    if (!btnExportAb) return;
    const { a, b } = core.getLoop();
    const file = core.getFiles()[core.getCurrent()];
    const canExport =
      a !== null &&
      b !== null &&
      b > a &&
      !!file &&
      !isPhoto(file) &&
      !file._isStream;
    btnExportAb.hidden = !canExport;
  }

  function encodeWavFromSlice(audioBuffer, startSec, endSec) {
    const sr = audioBuffer.sampleRate;
    const numCh = Math.min(2, audioBuffer.numberOfChannels || 1);
    const s0 = Math.max(0, Math.floor(startSec * sr));
    const s1 = Math.min(audioBuffer.length, Math.ceil(endSec * sr));
    const frameCount = Math.max(1, s1 - s0);
    const fadeSamples = Math.min(Math.floor(sr * 0.018), frameCount >> 2);

    const bytesPerSample = 2;
    const blockAlign = numCh * bytesPerSample;
    const dataSize = frameCount * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeAscii = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };

    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numCh, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeAscii(36, "data");
    view.setUint32(40, dataSize, true);

    const channels = [];
    for (let c = 0; c < numCh; c++) channels.push(audioBuffer.getChannelData(c));

    let offset = 44;
    for (let i = 0; i < frameCount; i++) {
      let env = 1;
      if (fadeSamples > 0) {
        if (i < fadeSamples) env = i / fadeSamples;
        else if (i > frameCount - fadeSamples) env = (frameCount - i) / fadeSamples;
      }
      for (let c = 0; c < numCh; c++) {
        const sample = Math.max(-1, Math.min(1, channels[c][s0 + i] * env));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([buffer], { type: "audio/wav" });
  }

  async function exportCurrentAbLoop() {
    const file = core.getFiles()[core.getCurrent()];
    const { a, b } = core.getLoop();
    if (!file || a === null || b === null || b <= a) return;

    btnExportAb.disabled = true;
    try {
      let audioBuf = decodedBuffers.get(file);
      if (!audioBuf) {
        showToast(t("exportAbBusy"), "info", 2000);
        const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const raw = await file.arrayBuffer();
        audioBuf = await new OfflineCtx(2, 1, 44100).decodeAudioData(raw);
        decodedBuffers.set(file, audioBuf);
      }
      const wavBlob = encodeWavFromSlice(audioBuf, a, b);
      const url = URL.createObjectURL(wavBlob);
      const link = document.createElement("a");
      const base = cleanFileName(file.name) || "sapira-clip";
      const stampA = formatTime(a).replace(":", "m") + "s";
      const stampB = formatTime(b).replace(":", "m") + "s";
      link.href = url;
      link.download = `${base} [${stampA}-${stampB}].wav`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      showToast(
        t("exportAbDone").replace("{dur}", (b - a).toFixed(1)),
        "success",
      );
    } catch {
      showToast(t("exportAbError"), "error");
    } finally {
      btnExportAb.disabled = false;
    }
  }

  btnExportAb?.addEventListener("click", exportCurrentAbLoop);
  document.addEventListener("sapira:loopchange", syncExportAbVisibility);
  media.addEventListener("loadedmetadata", syncExportAbVisibility);
  media.addEventListener("emptied", syncExportAbVisibility);

  // Video keyboard shortcuts: , / . (frame step), A (Ambilight when video)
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
    if (e.key === ",") {
      if (isVideoActive()) {
        e.preventDefault();
        stepVideoFrame(-1);
      }
    } else if (e.key === ".") {
      if (isVideoActive()) {
        e.preventDefault();
        stepVideoFrame(1);
      }
    } else if (e.key === "a" || e.key === "A") {
      if (isVideoActive()) {
        e.preventDefault();
        toggleAmbilight();
      }
    }
  });

  // Expose Studio API for Command Palette
  window.__sapiraStudio = {
    toggleAmbilight,
    toggleNightMode: () => btnNightMode?.click(),
    toggleAutoGain: () => btnAutoGain?.click(),
    applyCreativeFx,
    exportCurrentAbLoop,
    rotateVideo: () => btnVidRotate?.click(),
    cycleAspect: () => btnVidAspect?.click(),
  };

  document.addEventListener("sapira:lang", () => {
    applyStaticLabels();
    applyVideoTransformsAndFilters();
  });

  applyStaticLabels();
  applyVideoTransformsAndFilters();
  syncDspNodeParams();
  syncAmbilightState();
  syncVideoProVisibility();
  syncExportAbVisibility();
})();
