/**
 * Sapira Web — Fun / "Wow" Features Module
 * - Vinyl Visualizer (true 33⅓ & 45 RPM physics platter + animated pickup tonearm)
 * - Audiophile Spectrogram View (Cooley-Tukey STFT heatmap + live FFT stream fallback)
 * - Auto-DJ (BPM detection, trailing silence trim & beat-matched 4s crossfade)
 * - Party Mode (BroadcastChannel multi-tab sync + serverless WebRTC DataChannel P2P)
 * - Karaoke Scoring (real-time microphone pitch detection vs. melody pitch accuracy)
 */
(function initSapiraFunFeatures() {
  "use strict";

  const core = window.__sapiraCore;
  if (!core) return;

  const { byId, media, stage, labels, isPhoto, showToast } = core;

  // ─── I18N Extensions ────────────────────────────────────────────────────────
  Object.assign(labels.en, {
    autoDjBtn: "Auto-DJ",
    autoDjOn: "Auto-DJ enabled — beat-matched 4s transitions",
    autoDjOff: "Auto-DJ disabled",
    vizSpectrogram: "Spectrogram view enabled",
    vizWaveform: "Waveform view enabled",
    vinylPrism: "Prism",
    vinyl33: "Vinyl 33⅓",
    vinyl45: "Vinyl 45",
    partyBtn: "Party",
    partyTitle: "Party Mode",
    partyDesc:
      "Synchronize play, pause, seek, and track selection across browser tabs or directly peer-to-peer between devices.",
    partyTabSyncTitle: "Multi-tab sync (instant)",
    partyEnable: "Enable",
    partyDisable: "Disable",
    partyOff: "Off",
    partyLive: "Live",
    partyP2pTitle: "Cross-device WebRTC P2P",
    partyDisconnected: "Disconnected",
    partyGathering: "Generating…",
    partyWaitingAnswer: "Waiting answer",
    partyConnected: "Connected P2P",
    partyCreateHost: "1. Create invite (Host)",
    partyJoinPeer: "2. Accept invite (Guest)",
    partyConnectAnswer: "3. Connect answer",
    partyLeave: "Disconnect",
    partyCopyCode: "Copy code",
    partyCopied: "Party code copied!",
    partyInvalidCode: "Paste a valid Party code in the box first.",
    partySignalPlaceholder: "Invite or answer code appears here — copy or paste…",
    karaokeBtn: "Karaoke",
    karaokeMic: "MIC",
    karaokeSing: "Sing along!",
    karaokePerfect: "PERFECT!",
    karaokeGreat: "GREAT!",
    karaokeGood: "GOOD",
    karaokeDenied: "Microphone access was denied or is unavailable.",
  });

  Object.assign(labels.ro, {
    autoDjBtn: "Auto-DJ",
    autoDjOn: "Auto-DJ activat — tranziții 4s sincronizate pe BPM",
    autoDjOff: "Auto-DJ dezactivat",
    vizSpectrogram: "Vizualizare spectrogramă activată",
    vizWaveform: "Vizualizare formă de undă activată",
    vinylPrism: "Prismă",
    vinyl33: "Vinil 33⅓",
    vinyl45: "Vinil 45",
    partyBtn: "Party",
    partyTitle: "Mod Party",
    partyDesc:
      "Sincronizează redarea, pauza, poziția și schimbarea piesei între tab-uri sau direct peer-to-peer între dispozitive.",
    partyTabSyncTitle: "Sincronizare între tab-uri (instant)",
    partyEnable: "Activează",
    partyDisable: "Oprește",
    partyOff: "Oprit",
    partyLive: "Activ",
    partyP2pTitle: "Între dispozitive (WebRTC P2P)",
    partyDisconnected: "Deconectat",
    partyGathering: "Se generează…",
    partyWaitingAnswer: "Așteaptă răspuns",
    partyConnected: "Conectat P2P",
    partyCreateHost: "1. Creează invitație (Host)",
    partyJoinPeer: "2. Acceptă invitație (Oaspete)",
    partyConnectAnswer: "3. Conectează răspunsul",
    partyLeave: "Deconectează",
    partyCopyCode: "Copiază codul",
    partyCopied: "Cod Party copiat!",
    partyInvalidCode: "Lipește mai întâi un cod Party valid în casetă.",
    partySignalPlaceholder: "Codul de invitație sau răspuns apare aici — copiază sau lipește…",
    karaokeBtn: "Karaoke",
    karaokeMic: "MIC",
    karaokeSing: "Cântă cu piesa!",
    karaokePerfect: "PERFECT!",
    karaokeGreat: "EXCELENT!",
    karaokeGood: "BINE",
    karaokeDenied: "Accesul la microfon a fost refuzat sau nu este disponibil.",
  });

  Object.assign(labels.it, {
    autoDjBtn: "Auto-DJ",
    autoDjOn: "Auto-DJ attivo — transizioni 4s sincronizzate ai BPM",
    autoDjOff: "Auto-DJ disattivato",
    vizSpectrogram: "Vista spettrogramma attivata",
    vizWaveform: "Vista forma d'onda attivata",
    vinylPrism: "Prisma",
    vinyl33: "Vinile 33⅓",
    vinyl45: "Vinile 45",
    partyBtn: "Party",
    partyTitle: "Modalità Party",
    partyDesc:
      "Sincronizza riproduzione, pausa, posizione e selezione brano tra schede del browser o direttamente peer-to-peer tra dispositivi.",
    partyTabSyncTitle: "Sincronizzazione tra schede (istantanea)",
    partyEnable: "Attiva",
    partyDisable: "Disattiva",
    partyOff: "Disattivo",
    partyLive: "Attivo",
    partyP2pTitle: "Tra dispositivi (WebRTC P2P)",
    partyDisconnected: "Disconnesso",
    partyGathering: "Generazione…",
    partyWaitingAnswer: "In attesa risposta",
    partyConnected: "Connesso P2P",
    partyCreateHost: "1. Crea invito (Ospitante)",
    partyJoinPeer: "2. Accetta invito (Ospite)",
    partyConnectAnswer: "3. Connetti risposta",
    partyLeave: "Disconnetti",
    partyCopyCode: "Copia codice",
    partyCopied: "Codice Party copiato!",
    partyInvalidCode: "Incolla prima un codice Party valido nel riquadro.",
    partySignalPlaceholder: "Il codice di invito o risposta appare qui — copia o incolla…",
    karaokeBtn: "Karaoke",
    karaokeMic: "MIC",
    karaokeSing: "Canta insieme!",
    karaokePerfect: "PERFETTO!",
    karaokeGreat: "OTTIMO!",
    karaokeGood: "BENE",
    karaokeDenied: "Accesso al microfono negato o non disponibile.",
  });

  const t = (key) => labels[core.getLanguage()]?.[key] || labels.en[key] || key;

  function refreshStaticTexts() {
    document.querySelectorAll("[data-text]").forEach((node) => {
      const val = labels[core.getLanguage()]?.[node.dataset.text];
      if (val) node.textContent = val;
    });
    const sigBox = byId("party-signal-box");
    if (sigBox) sigBox.placeholder = t("partySignalPlaceholder");
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. VINYL VISUALIZER (33⅓ & 45 RPM TRUE PHYSICS + PICKUP TONEARM)
  // ═══════════════════════════════════════════════════════════════════════════
  const STAGE_MODE_KEY = "sapira.web.stageMode";
  const STAGE_MODES = ["prism", "vinyl33", "vinyl45"];
  const btnVinylMode = byId("btn-vinyl-mode");
  const vinylModeLabel = byId("vinyl-mode-label");
  const audioArt = byId("audio-art");
  const audioDisc = byId("audio-disc");
  const vinylTonearm = byId("vinyl-tonearm");

  let stageMode = sapiraStorage.getItem(STAGE_MODE_KEY) || "prism";
  if (!STAGE_MODES.includes(stageMode)) stageMode = "prism";

  let vinylAngle = 0;
  let vinylVelocity = 0; // deg/sec
  let vinylLastTs = 0;
  let vinylRaf = null;

  function renderStageModeUI() {
    if (window.__sapiraArtworksActive) return;
    const isAudio = stage.classList.contains("has-audio");
    if (btnVinylMode) btnVinylMode.hidden = !isAudio;

    const isVinyl = stageMode !== "prism";
    audioArt?.classList.toggle("is-vinyl", isVinyl);
    if (vinylTonearm) vinylTonearm.hidden = !isVinyl;

    if (vinylModeLabel) {
      vinylModeLabel.textContent =
        stageMode === "vinyl33"
          ? t("vinyl33")
          : stageMode === "vinyl45"
            ? t("vinyl45")
            : t("vinylPrism");
    }
    btnVinylMode?.classList.toggle("is-active", isVinyl);

    if (isVinyl && isAudio) {
      startVinylLoop();
    } else {
      stopVinylLoop();
      audioDisc?.style.removeProperty("--vinyl-deg");
    }
  }

  function stepVinylPhysics(now) {
    if (window.__sapiraArtworksActive) {
      vinylRaf = null;
      return;
    }
    if (stageMode === "prism" || !stage.classList.contains("has-audio")) {
      vinylRaf = null;
      return;
    }
    const dt = vinylLastTs ? Math.min(0.06, (now - vinylLastTs) / 1000) : 0.016;
    vinylLastTs = now;

    const playing = !media.paused && !media.ended && !document.hidden;
    const rpm = stageMode === "vinyl45" ? 45 : 100 / 3;
    const targetVel = playing ? (rpm / 60) * 360 * (media.playbackRate || 1) : 0;

    // Smooth spin-up & realistic platter coast-down inertia
    const accel = playing ? 0.14 : 0.06;
    vinylVelocity += (targetVel - vinylVelocity) * accel;
    if (!playing && vinylVelocity < 0.4) vinylVelocity = 0;

    vinylAngle = (vinylAngle + vinylVelocity * dt) % 360;
    audioDisc?.style.setProperty("--vinyl-deg", `${vinylAngle.toFixed(2)}deg`);

    // Tonearm tracking: -18deg on rest, +2deg outer groove → +16deg inner groove
    if (vinylTonearm) {
      const dur = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : 0;
      const prog = dur > 0 ? Math.min(1, Math.max(0, media.currentTime / dur)) : 0;
      const armDeg = playing ? 2 + prog * 14 : -18;
      vinylTonearm.style.setProperty("--arm-deg", `${armDeg.toFixed(2)}deg`);
    }

    if (playing || vinylVelocity > 0) {
      vinylRaf = requestAnimationFrame(stepVinylPhysics);
    } else {
      vinylRaf = null;
      vinylLastTs = 0;
    }
  }

  function startVinylLoop() {
    if (vinylRaf || stageMode === "prism") return;
    vinylLastTs = 0;
    vinylRaf = requestAnimationFrame(stepVinylPhysics);
  }

  function stopVinylLoop() {
    if (vinylRaf) cancelAnimationFrame(vinylRaf);
    vinylRaf = null;
    vinylLastTs = 0;
  }

  btnVinylMode?.addEventListener("click", () => {
    if (window.__sapiraArtworksActive) return;
    const idx = STAGE_MODES.indexOf(stageMode);
    stageMode = STAGE_MODES[(idx + 1) % STAGE_MODES.length];
    sapiraStorage.setItem(STAGE_MODE_KEY, stageMode);
    renderStageModeUI();
  });

  for (const ev of ["loadedmetadata", "play", "playing", "pause", "ended", "emptied"]) {
    media.addEventListener(ev, () => {
      renderStageModeUI();
      if (stageMode !== "prism") startVinylLoop();
    });
  }

  // Observe stage class changes (e.g. when clearing queue or opening photo)
  if ("MutationObserver" in window) {
    new MutationObserver(renderStageModeUI).observe(stage, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. SPECTROGRAM VIEW & 3. AUTO-DJ (BPM DETECTION + BEAT-MATCHED CROSSFADE)
  // ═══════════════════════════════════════════════════════════════════════════
  const VIZ_MODE_KEY = "sapira.web.vizMode";
  const AUTODJ_KEY = "sapira.web.autodj";
  const btnVizMode = byId("btn-viz-mode");
  const btnAutoDj = byId("btn-autodj");
  const bpmBadge = byId("bpm-badge");
  const seekWrap = byId("seek-wrap");

  let vizMode = sapiraStorage.getItem(VIZ_MODE_KEY) === "spectrogram" ? "spectrogram" : "waveform";
  let autoDjEnabled = sapiraStorage.getItem(AUTODJ_KEY) === "1";
  let autoDjLockTrack = -1;

  const trackAnalysis = new WeakMap(); // File -> { bpm, outroSec, specCanvas }
  let currentSpecCanvas = null;

  // In-place Radix-2 Cooley-Tukey FFT (N = power of 2)
  function fftRadix2(re, im) {
    const n = re.length;
    let j = 0;
    for (let i = 0; i < n; i++) {
      if (i < j) {
        const tr = re[i];
        re[i] = re[j];
        re[j] = tr;
        const ti = im[i];
        im[i] = im[j];
        im[j] = ti;
      }
      let m = n >> 1;
      while (m >= 1 && j >= m) {
        j -= m;
        m >>= 1;
      }
      j += m;
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const ang = (-2 * Math.PI) / len;
      const wLenR = Math.cos(ang);
      const wLenI = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let wR = 1;
        let wI = 0;
        for (let k = 0; k < half; k++) {
          const uR = re[i + k];
          const uI = im[i + k];
          const vR = re[i + k + half] * wR - im[i + k + half] * wI;
          const vI = re[i + k + half] * wI + im[i + k + half] * wR;
          re[i + k] = uR + vR;
          im[i + k] = uI + vI;
          re[i + k + half] = uR - vR;
          im[i + k + half] = uI - vI;
          const nextWR = wR * wLenR - wI * wLenI;
          wI = wR * wLenI + wI * wLenR;
          wR = nextWR;
        }
      }
    }
  }

  // Audiophile colormap (0..1 -> [R, G, B])
  const SPEC_STOPS = [
    [0.0, [8, 10, 22]],
    [0.24, [49, 24, 102]],
    [0.48, [147, 51, 234]],
    [0.72, [34, 211, 238]],
    [0.9, [250, 204, 21]],
    [1.0, [255, 255, 255]],
  ];
  const SPEC_LUT = new Uint8Array(256 * 3);
  (function buildSpecLut() {
    for (let i = 0; i < 256; i++) {
      const v = i / 255;
      let s0 = SPEC_STOPS[0];
      let s1 = SPEC_STOPS[SPEC_STOPS.length - 1];
      for (let k = 0; k < SPEC_STOPS.length - 1; k++) {
        if (v >= SPEC_STOPS[k][0] && v <= SPEC_STOPS[k + 1][0]) {
          s0 = SPEC_STOPS[k];
          s1 = SPEC_STOPS[k + 1];
          break;
        }
      }
      const span = s1[0] - s0[0] || 1;
      const f = (v - s0[0]) / span;
      SPEC_LUT[i * 3] = Math.round(s0[1][0] + (s1[1][0] - s0[1][0]) * f);
      SPEC_LUT[i * 3 + 1] = Math.round(s0[1][1] + (s1[1][1] - s0[1][1]) * f);
      SPEC_LUT[i * 3 + 2] = Math.round(s0[1][2] + (s1[1][2] - s0[1][2]) * f);
    }
  })();

  function buildSpectrogramCanvas(audioBuffer) {
    const samples = audioBuffer.getChannelData(0);
    const cols = 280;
    const rows = 48;
    const fftN = 256;
    if (samples.length < fftN * 2) return null;

    const canvas = document.createElement("canvas");
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(cols, rows);
    const px = img.data;

    const hann = new Float32Array(fftN);
    for (let i = 0; i < fftN; i++) {
      hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftN - 1)));
    }
    const re = new Float32Array(fftN);
    const im = new Float32Array(fftN);
    const maxBin = (fftN >> 1) - 1;

    for (let x = 0; x < cols; x++) {
      const start = Math.min(
        samples.length - fftN,
        Math.floor((x / cols) * (samples.length - fftN)),
      );
      for (let i = 0; i < fftN; i++) {
        re[i] = samples[start + i] * hann[i];
        im[i] = 0;
      }
      fftRadix2(re, im);

      for (let y = 0; y < rows; y++) {
        // Perceptual log-frequency mapping (bottom = bass, top = treble)
        const norm = 1 - y / (rows - 1);
        const bin = Math.max(1, Math.min(maxBin, Math.round(Math.pow(maxBin, norm))));
        const mag = Math.hypot(re[bin], im[bin]) / (fftN * 0.25);
        const dbNorm = Math.max(0, Math.min(1, (20 * Math.log10(mag + 1e-4) + 52) / 50));
        const lutIdx = Math.min(255, Math.round(dbNorm * 255)) * 3;
        const p = (y * cols + x) * 4;
        px[p] = SPEC_LUT[lutIdx];
        px[p + 1] = SPEC_LUT[lutIdx + 1];
        px[p + 2] = SPEC_LUT[lutIdx + 2];
        px[p + 3] = 245;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function detectBpmAndOutro(audioBuffer) {
    const sr = audioBuffer.sampleRate || 44100;
    const data = audioBuffer.getChannelData(0);
    const duration = audioBuffer.duration || data.length / sr;

    // 1. Trailing silence detection (check last 12 seconds)
    const hop = 1024;
    let peakRms = 0;
    const totalFrames = Math.floor(data.length / hop);
    for (let f = 0; f < totalFrames; f += 4) {
      let s = 0;
      const base = f * hop;
      for (let i = 0; i < hop; i += 4) s += data[base + i] * data[base + i];
      const rms = Math.sqrt(s / (hop / 4));
      if (rms > peakRms) peakRms = rms;
    }

    let outroSec = Math.max(0, duration - 4);
    if (peakRms > 0.01 && duration > 16) {
      const thresh = peakRms * 0.05;
      const minCheckFrame = Math.max(0, Math.floor(((duration - 12) * sr) / hop));
      for (let f = totalFrames - 1; f >= minCheckFrame; f--) {
        let s = 0;
        const base = f * hop;
        for (let i = 0; i < hop; i += 4) s += data[base + i] * data[base + i];
        const rms = Math.sqrt(s / (hop / 4));
        if (rms > thresh) {
          outroSec = Math.min(duration - 0.5, (f * hop) / sr);
          break;
        }
      }
    }

    // 2. Envelope onset autocorrelation BPM (analyze up to 45s from middle of track)
    const sliceDur = Math.min(45, duration);
    const startSample = Math.max(0, Math.floor(((duration - sliceDur) / 2) * sr));
    const endSample = Math.min(data.length, startSample + Math.floor(sliceDur * sr));
    const envHop = Math.max(256, Math.round(sr / 86)); // ~86 Hz envelope rate
    const envRate = sr / envHop;
    const envLen = Math.floor((endSample - startSample) / envHop);
    if (envLen < 120) return { bpm: null, outroSec };

    const onset = new Float32Array(envLen);
    let prevE = 0;
    for (let i = 0; i < envLen; i++) {
      const base = startSample + i * envHop;
      let sum = 0;
      for (let k = 0; k < envHop; k += 2) {
        const v = data[base + k];
        sum += v * v;
      }
      const e = Math.sqrt(sum / (envHop / 2));
      onset[i] = Math.max(0, e - prevE);
      prevE = e;
    }

    const minLag = Math.round((envRate * 60) / 168);
    const maxLag = Math.min(envLen >> 1, Math.round((envRate * 60) / 76));
    let bestLag = 0;
    let bestScore = -1;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let corr = 0;
      const limit = envLen - lag;
      for (let i = 0; i < limit; i++) {
        corr += onset[i] * onset[i + lag];
      }
      // Slight perceptual prior toward 95–138 BPM dance/pop/electronic sweet spot
      const candBpm = (60 * envRate) / lag;
      const prior = 1 - Math.min(0.22, Math.abs(candBpm - 118) / 260);
      const score = (corr / limit) * prior;
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag;
      }
    }

    if (!bestLag || bestScore <= 0) return { bpm: null, outroSec };
    let bpm = Math.round((60 * envRate) / bestLag);
    while (bpm < 78) bpm *= 2;
    while (bpm > 168) bpm = Math.round(bpm / 2);
    return { bpm, outroSec };
  }

  function updateBpmBadgeForCurrent() {
    const file = core.getFiles()[core.getCurrent()];
    const info = file ? trackAnalysis.get(file) : null;
    if (bpmBadge) {
      if (info?.bpm && !isPhoto(file)) {
        bpmBadge.textContent = `${info.bpm} BPM`;
        bpmBadge.hidden = false;
      } else {
        bpmBadge.hidden = true;
      }
    }
  }

  async function preAnalyzeNextTrackIfNeeded() {
    if (!autoDjEnabled) return;
    const nextIdx = core.nextIndex();
    const nextFile = nextIdx !== undefined ? core.getFiles()[nextIdx] : null;
    if (
      !nextFile ||
      trackAnalysis.has(nextFile) ||
      isPhoto(nextFile) ||
      nextFile._isStream ||
      nextFile.size > 80 * 1024 * 1024
    )
      return;
    trackAnalysis.set(nextFile, { pending: true });
    try {
      const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!OfflineCtx) return;
      const buf = await nextFile.arrayBuffer();
      const audioBuf = await new OfflineCtx(1, 1, 44100).decodeAudioData(buf);
      const { bpm, outroSec } = detectBpmAndOutro(audioBuf);
      const specCanvas = buildSpectrogramCanvas(audioBuf);
      trackAnalysis.set(nextFile, { bpm, outroSec, specCanvas });
    } catch {
      trackAnalysis.delete(nextFile);
    }
  }

  // Receive decoded AudioBuffer from player.js waveform builder (zero double-decode!)
  window.__sapiraOnAudioBuffer = function (file, audioBuffer) {
    const existing = trackAnalysis.get(file);
    if (!existing || existing.pending) {
      const { bpm, outroSec } = detectBpmAndOutro(audioBuffer);
      const specCanvas = buildSpectrogramCanvas(audioBuffer);
      trackAnalysis.set(file, { bpm, outroSec, specCanvas });
    }
    if (core.getFiles()[core.getCurrent()] === file) {
      currentSpecCanvas = trackAnalysis.get(file)?.specCanvas || null;
      updateBpmBadgeForCurrent();
      if (vizMode === "spectrogram") {
        seekWrap?.classList.add("has-waveform");
        core.redrawTimeline();
      }
      preAnalyzeNextTrackIfNeeded();
    }
  };

  // ─── Live radio waterfall spectrogram (rolling, driven by the shared live spectrum) ───
  const LIVE_SPEC_W = 360;
  const LIVE_SPEC_H = 96;
  const LIVE_SPEC_MAX_BIN = 330;
  let liveSpecCanvas = null;
  let liveSpecCtx = null;
  let liveSpecColumn = null;
  let liveSpecRaf = null;
  let liveSpecLast = 0;
  const liveSpecBins = new Uint16Array(LIVE_SPEC_H);
  for (let y = 0; y < LIVE_SPEC_H; y++) {
    const f = 1 - y / (LIVE_SPEC_H - 1); // top = treble, bottom = bass
    liveSpecBins[y] = Math.min(
      LIVE_SPEC_MAX_BIN,
      Math.max(1, Math.round(Math.exp(Math.log(LIVE_SPEC_MAX_BIN) * f))),
    );
  }

  function currentIsStream() {
    return Boolean(core.getFiles()[core.getCurrent()]?._isStream);
  }

  function liveSpectrumData() {
    const synth = core.sampleLiveSpectrum?.();
    if (synth) return synth;
    if (core.isStreamCors?.()) {
      const a = core.getAnalyser?.();
      const s = core.getLiveSpectrum?.();
      if (a && s) {
        a.getByteFrequencyData(s);
        return s;
      }
    }
    return null;
  }

  function ensureLiveSpecCanvas() {
    if (liveSpecCanvas) return;
    liveSpecCanvas = document.createElement("canvas");
    liveSpecCanvas.width = LIVE_SPEC_W;
    liveSpecCanvas.height = LIVE_SPEC_H;
    liveSpecCtx = liveSpecCanvas.getContext("2d");
    liveSpecColumn = liveSpecCtx?.createImageData(1, LIVE_SPEC_H) || null;
    if (liveSpecCtx) {
      liveSpecCtx.fillStyle = "#000";
      liveSpecCtx.fillRect(0, 0, LIVE_SPEC_W, LIVE_SPEC_H);
    }
  }

  function clearLiveSpec() {
    if (liveSpecCtx) {
      liveSpecCtx.fillStyle = "#000";
      liveSpecCtx.fillRect(0, 0, LIVE_SPEC_W, LIVE_SPEC_H);
    }
  }

  function liveSpecStep(ts) {
    liveSpecRaf = null;
    if (vizMode !== "spectrogram" || !currentIsStream() || document.hidden) return;
    if (!media.paused && core.isStreamFlowing?.()) {
      if (ts - liveSpecLast >= (window.__sapiraPerformance?.interval("spectrum") ?? 33) - 1.5) {
        liveSpecLast = ts;
        const data = liveSpectrumData();
        if (data && liveSpecCtx && liveSpecColumn) {
          liveSpecCtx.drawImage(liveSpecCanvas, -1, 0);
          const px = liveSpecColumn.data;
          for (let y = 0; y < LIVE_SPEC_H; y++) {
            const v = data[liveSpecBins[y]] || 0;
            const p = y * 4;
            px[p] = SPEC_LUT[v * 3];
            px[p + 1] = SPEC_LUT[v * 3 + 1];
            px[p + 2] = SPEC_LUT[v * 3 + 2];
            px[p + 3] = 255;
          }
          liveSpecCtx.putImageData(liveSpecColumn, LIVE_SPEC_W - 1, 0);
          seekWrap?.classList.add("has-waveform");
          core.redrawTimeline();
        }
      }
      liveSpecRaf = requestAnimationFrame(liveSpecStep);
    }
  }

  function syncLiveSpectrogram() {
    if (vizMode === "spectrogram" && currentIsStream()) {
      ensureLiveSpecCanvas();
      seekWrap?.classList.add("has-waveform");
      if (!liveSpecRaf) liveSpecRaf = requestAnimationFrame(liveSpecStep);
      core.redrawTimeline();
    } else if (currentIsStream()) {
      if (liveSpecRaf) cancelAnimationFrame(liveSpecRaf);
      liveSpecRaf = null;
      seekWrap?.classList.remove("has-waveform");
    }
  }

  document.addEventListener("sapira:streamplaying", syncLiveSpectrogram);
  document.addEventListener("sapira:streamselect", (e) => {
    clearLiveSpec();
    if (e.detail?.file) syncLiveSpectrogram();
  });
  media.addEventListener("play", syncLiveSpectrogram);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) syncLiveSpectrogram();
  });

  function drawLiveSpectrogram(canvas) {
    if (!liveSpecCanvas) return false;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(liveSpecCanvas, 0, 0, w, h);
    ctx.restore();
    // Fade the oldest history on the left, glowing "now" edge on the right
    const fade = ctx.createLinearGradient(0, 0, w * 0.22, 0);
    fade.addColorStop(0, "rgba(0,0,0,0.55)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w * 0.22, h);
    ctx.fillStyle = "#fb7185";
    ctx.shadowColor = "#fb7185";
    ctx.shadowBlur = 8;
    ctx.fillRect(w - 2, 0, 2, h);
    ctx.shadowBlur = 0;
    return true;
  }

  // Custom Spectrogram Renderer plugged into #waveform-canvas
  window.__sapiraCustomCanvasRenderer = function (canvas, mediaEl) {
    if (vizMode !== "spectrogram") return false;
    const file = core.getFiles()[core.getCurrent()];
    if (!file || isPhoto(file)) return false;
    if (file._isStream) return drawLiveSpectrogram(canvas);
    const spec = trackAnalysis.get(file)?.specCanvas || currentSpecCanvas;
    if (!spec) return false;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.clearRect(0, 0, w, h);

    const dur = Number.isFinite(mediaEl.duration) ? mediaEl.duration : 0;
    const prog = dur > 0 ? Math.min(1, Math.max(0, mediaEl.currentTime / dur)) : 0;
    const progX = prog * w;

    // Unplayed region slightly dimmed, played region full luminosity
    ctx.save();
    ctx.globalAlpha = 0.48;
    ctx.drawImage(spec, 0, 0, w, h);
    if (progX > 0) {
      ctx.beginPath();
      ctx.rect(0, 0, progX, h);
      ctx.clip();
      ctx.globalAlpha = 0.98;
      ctx.drawImage(spec, 0, 0, w, h);
    }
    ctx.restore();

    if (prog > 0 && prog < 1) {
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 6;
      ctx.fillRect(progX - 1, 0, 2, h);
      ctx.shadowBlur = 0;
    }
    return true;
  };

  function syncVizToggleUI() {
    const file = core.getFiles()[core.getCurrent()];
    const isAudio = !!file && !isPhoto(file) && media.videoWidth === 0;
    if (btnVizMode) {
      btnVizMode.hidden = !isAudio;
      btnVizMode.setAttribute("aria-pressed", String(vizMode === "spectrogram"));
    }
  }

  btnVizMode?.addEventListener("click", () => {
    vizMode = vizMode === "spectrogram" ? "waveform" : "spectrogram";
    sapiraStorage.setItem(VIZ_MODE_KEY, vizMode);
    syncVizToggleUI();
    syncLiveSpectrogram();
    core.redrawTimeline();
    showToast(vizMode === "spectrogram" ? t("vizSpectrogram") : t("vizWaveform"), "info");
  });

  function renderAutoDjUI() {
    btnAutoDj?.setAttribute("aria-pressed", String(autoDjEnabled));
  }

  btnAutoDj?.addEventListener("click", () => {
    autoDjEnabled = !autoDjEnabled;
    sapiraStorage.setItem(AUTODJ_KEY, autoDjEnabled ? "1" : "0");
    renderAutoDjUI();
    if (autoDjEnabled) preAnalyzeNextTrackIfNeeded();
    showToast(autoDjEnabled ? t("autoDjOn") : t("autoDjOff"), "info");
  });

  // Auto-DJ transition monitor
  media.addEventListener("timeupdate", () => {
    if (!autoDjEnabled || media.paused || media.ended) return;
    const cur = core.getCurrent();
    const file = core.getFiles()[cur];
    const dur = media.duration;
    if (!file || isPhoto(file) || !Number.isFinite(dur) || dur < 12) return;

    const analysis = trackAnalysis.get(file);
    const mixPoint = analysis?.outroSec
      ? Math.min(dur - 3.5, Math.max(8, analysis.outroSec - 3.5))
      : dur - 4;

    if (media.currentTime >= mixPoint && autoDjLockTrack !== cur) {
      autoDjLockTrack = cur;
      const nextIdx = core.nextIndex();
      const nextFile = nextIdx !== undefined ? core.getFiles()[nextIdx] : null;
      const nextInfo = nextFile ? trackAnalysis.get(nextFile) : null;

      const userBaseRate =
        parseFloat(sapiraStorage.getItem("sapira.web.speed") || "1") || 1;
      let matchedRate = userBaseRate;
      if (analysis?.bpm && nextInfo?.bpm) {
        const ratio = Math.max(0.94, Math.min(1.06, analysis.bpm / nextInfo.bpm));
        matchedRate = userBaseRate * ratio;
      }

      const ok = window.__sapiraCrossfade?.triggerTransition?.(4, matchedRate);
      if (ok && Math.abs(matchedRate - userBaseRate) > 0.005) {
        // Ease incoming track smoothly back from beat-matched rate to normal 1.0× speed
        setTimeout(() => {
          const t0 = performance.now();
          const startR = media.playbackRate;
          const ramp = (now) => {
            const p = Math.min(1, (now - t0) / 4500);
            media.playbackRate = startR + (userBaseRate - startR) * p;
            if (p < 1 && !media.paused) requestAnimationFrame(ramp);
          };
          requestAnimationFrame(ramp);
        }, 3800);
      }
    }
  });

  media.addEventListener("loadedmetadata", () => {
    autoDjLockTrack = -1;
    const file = core.getFiles()[core.getCurrent()];
    currentSpecCanvas = file ? trackAnalysis.get(file)?.specCanvas || null : null;
    updateBpmBadgeForCurrent();
    syncVizToggleUI();
    preAnalyzeNextTrackIfNeeded();
  });
  media.addEventListener("emptied", () => {
    if (bpmBadge) bpmBadge.hidden = true;
    syncVizToggleUI();
  });

  window.__sapiraAutoDj = {
    isActive: () => autoDjEnabled,
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. PARTY MODE (BROADCASTCHANNEL MULTI-TAB + WEBRTC DATACHANNEL P2P)
  // ═══════════════════════════════════════════════════════════════════════════
  const btnParty = byId("btn-party");
  const partyModal = byId("party-modal");
  const partyClose = byId("party-close");
  const partyTabToggle = byId("party-tab-toggle");
  const partyRoomInput = byId("party-room-input");
  const partyTabStatus = byId("party-tab-status");
  const partyP2pStatus = byId("party-p2p-status");
  const partyHostBtn = byId("party-host-btn");
  const partyJoinBtn = byId("party-join-btn");
  const partyFinalizeBtn = byId("party-finalize-btn");
  const partyDisconnectBtn = byId("party-disconnect-btn");
  const partySignalBox = byId("party-signal-box");
  const partyCopySignal = byId("party-copy-signal");

  const peerId = Math.random().toString(36).slice(2, 10);
  let bcChannel = null;
  let rtcPeer = null;
  let rtcChannel = null;
  let suppressPartyEchoUntil = 0;

  function updatePartyIndicator() {
    const p2pLive = rtcChannel?.readyState === "open";
    const tabLive = !!bcChannel;
    btnParty?.classList.toggle("is-live", tabLive || p2pLive);

    if (partyTabToggle) {
      partyTabToggle.setAttribute("aria-pressed", String(tabLive));
      partyTabToggle.textContent = tabLive ? t("partyDisable") : t("partyEnable");
    }
    if (partyTabStatus) {
      partyTabStatus.textContent = tabLive ? t("partyLive") : t("partyOff");
      partyTabStatus.classList.toggle("is-live", tabLive);
    }
    if (partyP2pStatus && !rtcPeer) {
      partyP2pStatus.textContent = t("partyDisconnected");
      partyP2pStatus.classList.remove("is-live");
    }
  }

  function broadcastPartyEvent(payload) {
    if (Date.now() < suppressPartyEchoUntil) return;
    const msg = { ...payload, sender: peerId, sentAt: Date.now() };
    try {
      bcChannel?.postMessage(msg);
    } catch {}
    try {
      if (rtcChannel?.readyState === "open") {
        rtcChannel.send(JSON.stringify(msg));
      }
    } catch {}
  }

  function applyPartyEvent(msg) {
    if (!msg || msg.sender === peerId) return;
    suppressPartyEchoUntil = Date.now() + 450;

    if (msg.type === "select" && msg.fileName) {
      const idx = core.getFiles().findIndex((f) => f.name === msg.fileName);
      if (idx >= 0 && idx !== core.getCurrent()) {
        core.select(idx, !!msg.playing);
      }
    } else if (msg.type === "play") {
      if (Number.isFinite(msg.time)) {
        const latency = Math.max(0, Math.min(1.5, (Date.now() - (msg.sentAt || Date.now())) / 1000));
        const target = msg.time + latency;
        if (Math.abs(media.currentTime - target) > 0.35) {
          media.currentTime = target;
        }
      }
      if (media.paused) core.startPlayback();
    } else if (msg.type === "pause") {
      if (!media.paused) media.pause();
      if (Number.isFinite(msg.time) && Math.abs(media.currentTime - msg.time) > 0.25) {
        media.currentTime = msg.time;
      }
    } else if (msg.type === "seek" && Number.isFinite(msg.time)) {
      if (Math.abs(media.currentTime - msg.time) > 0.35) {
        media.currentTime = msg.time;
      }
    } else if (msg.type === "rate" && Number.isFinite(msg.rate)) {
      media.playbackRate = msg.rate;
    } else if (msg.type === "reorder" && Array.isArray(msg.order)) {
      const files = core.getFiles();
      const ordered = [];
      const used = new Set();
      msg.order.forEach((name) => {
        const idx = files.findIndex((f, i) => !used.has(i) && f.name === name);
        if (idx >= 0) {
          used.add(idx);
          ordered.push(files[idx]);
        }
      });
      if (ordered.length > 1) {
        const rest = files.filter((_, i) => !used.has(i));
        const active = files[core.getCurrent()];
        files.length = 0;
        files.push(...ordered, ...rest);
        const newIdx = files.indexOf(active);
        if (newIdx >= 0) core.reorderTrack(newIdx, newIdx);
      }
    }
  }

  // Wire outgoing media events to Party
  media.addEventListener("play", () => {
    broadcastPartyEvent({ type: "play", time: media.currentTime });
  });
  media.addEventListener("pause", () => {
    if (!media.ended) broadcastPartyEvent({ type: "pause", time: media.currentTime });
  });
  media.addEventListener("seeked", () => {
    broadcastPartyEvent({ type: "seek", time: media.currentTime });
  });
  media.addEventListener("ratechange", () => {
    broadcastPartyEvent({ type: "rate", rate: media.playbackRate });
  });
  media.addEventListener("loadedmetadata", () => {
    const f = core.getFiles()[core.getCurrent()];
    if (f) {
      broadcastPartyEvent({
        type: "select",
        fileName: f.name,
        playing: !media.paused,
      });
    }
  });
  document.addEventListener("sapira:queuechange", () => {
    broadcastPartyEvent({
      type: "reorder",
      order: core.getFiles().map((f) => f.name),
    });
  });

  // BroadcastChannel toggle
  partyTabToggle?.addEventListener("click", () => {
    if (bcChannel) {
      bcChannel.close();
      bcChannel = null;
      updatePartyIndicator();
      return;
    }
    if (typeof BroadcastChannel === "undefined") return;
    const room = (partyRoomInput?.value || "sapira-room").trim() || "sapira-room";
    bcChannel = new BroadcastChannel(`sapira-party-${room}`);
    bcChannel.onmessage = (ev) => applyPartyEvent(ev.data);
    updatePartyIndicator();
  });

  // WebRTC DataChannel serverless signaling helpers
  function encodeSignal(desc) {
    return btoa(unescape(encodeURIComponent(JSON.stringify({ t: desc.type, s: desc.sdp }))));
  }
  function decodeSignal(raw) {
    const obj = JSON.parse(decodeURIComponent(escape(atob(raw.trim()))));
    if (!obj?.t || !obj?.s) throw new Error("Invalid signal");
    return { type: obj.t, sdp: obj.s };
  }

  function teardownP2p() {
    try {
      rtcChannel?.close();
      rtcPeer?.close();
    } catch {}
    rtcChannel = null;
    rtcPeer = null;
    if (partyFinalizeBtn) partyFinalizeBtn.hidden = true;
    if (partyDisconnectBtn) partyDisconnectBtn.hidden = true;
    if (partyP2pStatus) {
      partyP2pStatus.textContent = t("partyDisconnected");
      partyP2pStatus.classList.remove("is-live");
    }
    updatePartyIndicator();
  }

  function bindDataChannel(ch) {
    rtcChannel = ch;
    ch.onopen = () => {
      if (partyP2pStatus) {
        partyP2pStatus.textContent = t("partyConnected");
        partyP2pStatus.classList.add("is-live");
      }
      if (partyFinalizeBtn) partyFinalizeBtn.hidden = true;
      if (partyDisconnectBtn) partyDisconnectBtn.hidden = false;
      updatePartyIndicator();
    };
    ch.onclose = () => teardownP2p();
    ch.onmessage = (ev) => {
      try {
        applyPartyEvent(JSON.parse(ev.data));
      } catch {}
    };
  }

  function waitIceComplete(pc) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === "complete") {
        resolve();
        return;
      }
      const timer = setTimeout(resolve, 2200);
      pc.addEventListener("icegatheringstatechange", () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
  }

  partyHostBtn?.addEventListener("click", async () => {
    if (typeof RTCPeerConnection === "undefined") return;
    teardownP2p();
    if (partyP2pStatus) partyP2pStatus.textContent = t("partyGathering");
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    rtcPeer = pc;
    bindDataChannel(pc.createDataChannel("sapira-sync"));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIceComplete(pc);
    if (partySignalBox && pc.localDescription) {
      partySignalBox.value = encodeSignal(pc.localDescription);
    }
    if (partyP2pStatus) partyP2pStatus.textContent = t("partyWaitingAnswer");
    if (partyFinalizeBtn) partyFinalizeBtn.hidden = false;
    if (partyDisconnectBtn) partyDisconnectBtn.hidden = false;
  });

  partyJoinBtn?.addEventListener("click", async () => {
    if (typeof RTCPeerConnection === "undefined") return;
    let remoteOffer;
    try {
      remoteOffer = decodeSignal(partySignalBox?.value || "");
    } catch {
      showToast(t("partyInvalidCode"), "warn");
      return;
    }
    teardownP2p();
    if (partyP2pStatus) partyP2pStatus.textContent = t("partyGathering");
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    rtcPeer = pc;
    pc.ondatachannel = (ev) => bindDataChannel(ev.channel);
    await pc.setRemoteDescription(remoteOffer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitIceComplete(pc);
    if (partySignalBox && pc.localDescription) {
      partySignalBox.value = encodeSignal(pc.localDescription);
    }
    if (partyDisconnectBtn) partyDisconnectBtn.hidden = false;
  });

  partyFinalizeBtn?.addEventListener("click", async () => {
    if (!rtcPeer) return;
    try {
      const answer = decodeSignal(partySignalBox?.value || "");
      await rtcPeer.setRemoteDescription(answer);
      if (partySignalBox) partySignalBox.value = "";
    } catch {
      showToast(t("partyInvalidCode"), "warn");
    }
  });

  partyDisconnectBtn?.addEventListener("click", teardownP2p);

  partyCopySignal?.addEventListener("click", async () => {
    const val = (partySignalBox?.value || "").trim();
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast(t("partyCopied"), "success");
    } catch {}
  });

  btnParty?.addEventListener("click", () => {
    if (partyModal) partyModal.hidden = false;
  });
  partyClose?.addEventListener("click", () => {
    if (partyModal) partyModal.hidden = true;
  });
  partyModal?.addEventListener("click", (e) => {
    if (e.target === partyModal) partyModal.hidden = true;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && partyModal && !partyModal.hidden) {
      partyModal.hidden = true;
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. KARAOKE PITCH SCORING (LIVE AUTOCORRELATION PITCH VS. VOCAL HARMONICS)
  // ═══════════════════════════════════════════════════════════════════════════
  const btnKaraoke = byId("btn-karaoke");
  const karaokeHud = byId("karaoke-hud");
  const karaokeStopBtn = byId("karaoke-stop");
  const karaokeNoteEl = byId("karaoke-note");
  const karaokeNeedle = byId("karaoke-needle");
  const karaokeFeedback = byId("karaoke-feedback");
  const karaokeScoreEl = byId("karaoke-score");
  const karaokeComboEl = byId("karaoke-combo");

  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  let micStream = null;
  let micCtx = null;
  let micAnalyser = null;
  let micBuf = null;
  let songFreqBuf = null;
  let karaokeRaf = null;
  let totalFramesScored = 0;
  let weightedPoints = 0;
  let comboCount = 0;

  function syncKaraokeToolVisibility() {
    const file = core.getFiles()[core.getCurrent()];
    const isAudio = !!file && !isPhoto(file) && media.videoWidth === 0;
    if (btnKaraoke) btnKaraoke.hidden = !isAudio;
    if (!isAudio && micStream) stopKaraoke();
  }

  // Normalized time-domain autocorrelation pitch detector (80 Hz – 950 Hz)
  function detectMicPitchHz(buf, sampleRate) {
    let rms = 0;
    for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / buf.length);
    if (rms < 0.018) return null; // silence gate

    const minLag = Math.floor(sampleRate / 950);
    const maxLag = Math.min(buf.length >> 1, Math.floor(sampleRate / 80));
    let bestLag = -1;
    let bestCorr = 0;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let sum = 0;
      let normA = 0;
      let normB = 0;
      const len = buf.length - lag;
      for (let i = 0; i < len; i += 2) {
        const a = buf[i];
        const b = buf[i + lag];
        sum += a * b;
        normA += a * a;
        normB += b * b;
      }
      const denom = Math.sqrt(normA * normB);
      const corr = denom > 0 ? sum / denom : 0;
      if (corr > 0.82 && corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
        if (corr > 0.94) break;
      }
    }
    return bestLag > 0 ? sampleRate / bestLag : null;
  }

  // Dominant vocal-band pitch from track AnalyserNode (170 Hz – 1050 Hz)
  function detectSongVocalMidi() {
    const analyser = core.getAnalyser();
    const audioCtx = core.getAudioContext();
    if (!analyser || !audioCtx) return null;
    if (!songFreqBuf || songFreqBuf.length !== analyser.frequencyBinCount) {
      songFreqBuf = new Uint8Array(analyser.frequencyBinCount);
    }
    analyser.getByteFrequencyData(songFreqBuf);
    const binHz = audioCtx.sampleRate / analyser.fftSize;
    const minBin = Math.max(2, Math.floor(170 / binHz));
    const maxBin = Math.min(songFreqBuf.length - 2, Math.ceil(1050 / binHz));
    let peakBin = -1;
    let peakVal = 85; // threshold
    for (let b = minBin; b <= maxBin; b++) {
      if (songFreqBuf[b] > peakVal) {
        peakVal = songFreqBuf[b];
        peakBin = b;
      }
    }
    if (peakBin < 0) return null;
    // Parabolic bin interpolation
    const alpha = songFreqBuf[peakBin - 1];
    const beta = songFreqBuf[peakBin];
    const gamma = songFreqBuf[peakBin + 1];
    const denom = alpha - 2 * beta + gamma;
    const shift = denom !== 0 ? (0.5 * (alpha - gamma)) / denom : 0;
    const freq = (peakBin + shift) * binHz;
    return 69 + 12 * Math.log2(freq / 440);
  }

  function stepKaraoke() {
    if (!micAnalyser || !micBuf || !micCtx) return;
    micAnalyser.getFloatTimeDomainData(micBuf);
    const micHz = detectMicPitchHz(micBuf, micCtx.sampleRate);

    if (micHz && !media.paused) {
      const micMidi = 69 + 12 * Math.log2(micHz / 440);
      const roundedMidi = Math.round(micMidi);
      const octave = Math.floor(roundedMidi / 12) - 1;
      const noteName = NOTE_NAMES[((roundedMidi % 12) + 12) % 12] + octave;
      if (karaokeNoteEl) karaokeNoteEl.textContent = noteName;

      const songMidi = detectSongVocalMidi();
      // Octave-invariant semitone difference (-6..+6)
      let diff = 0;
      if (songMidi !== null) {
        diff = ((micMidi - songMidi) % 12 + 18) % 12 - 6;
      } else {
        // Fallback: pitch stability against nearest tempered semitone
        diff = (micMidi - roundedMidi) * 3;
      }

      const needlePct = Math.max(6, Math.min(94, 50 + (diff / 6) * 44));
      if (karaokeNeedle) karaokeNeedle.style.left = `${needlePct.toFixed(1)}%`;

      const absDiff = Math.abs(diff);
      totalFramesScored++;
      if (absDiff <= 1.15) {
        weightedPoints += 1;
        comboCount++;
        if (karaokeFeedback) karaokeFeedback.textContent = t("karaokePerfect");
      } else if (absDiff <= 2.1) {
        weightedPoints += 0.78;
        comboCount++;
        if (karaokeFeedback) karaokeFeedback.textContent = t("karaokeGreat");
      } else if (absDiff <= 3.1) {
        weightedPoints += 0.45;
        if (karaokeFeedback) karaokeFeedback.textContent = t("karaokeGood");
      } else {
        comboCount = 0;
        weightedPoints += 0.1;
        if (karaokeFeedback) karaokeFeedback.textContent = t("karaokeSing");
      }

      const pct = Math.min(100, Math.round((weightedPoints / totalFramesScored) * 100));
      if (karaokeScoreEl) karaokeScoreEl.textContent = `${pct}%`;
      if (karaokeComboEl) karaokeComboEl.textContent = `×${Math.floor(comboCount / 6)}`;
    } else if (karaokeNoteEl && !micHz) {
      karaokeNoteEl.textContent = "—";
    }

    karaokeRaf = requestAnimationFrame(stepKaraoke);
  }

  let micRequestPending = false;

  async function startKaraoke() {
    if (micRequestPending || micStream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast(t("karaokeDenied"), "error");
      return;
    }
    micRequestPending = true;
    try {
      core.prepareAudioGraph();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStream = stream;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      micCtx = new Ctx();
      const src = micCtx.createMediaStreamSource(stream);
      micAnalyser = micCtx.createAnalyser();
      micAnalyser.fftSize = 2048;
      src.connect(micAnalyser); // Isolated from speakers — zero feedback!
      micBuf = new Float32Array(micAnalyser.fftSize);

      totalFramesScored = 0;
      weightedPoints = 0;
      comboCount = 0;
      if (karaokeScoreEl) karaokeScoreEl.textContent = "0%";
      if (karaokeComboEl) karaokeComboEl.textContent = "×0";
      if (karaokeFeedback) karaokeFeedback.textContent = t("karaokeSing");

      if (karaokeHud) karaokeHud.hidden = false;
      btnKaraoke?.setAttribute("aria-pressed", "true");

      // Automatically open synced lyrics so user can sing along
      if (!core.isLyricsOpen()) core.toggleLyrics();
      if (media.paused) core.startPlayback();

      karaokeRaf = requestAnimationFrame(stepKaraoke);
    } catch {
      showToast(t("karaokeDenied"), "error");
      stopKaraoke();
    } finally {
      micRequestPending = false;
    }
  }

  function stopKaraoke() {
    if (karaokeRaf) cancelAnimationFrame(karaokeRaf);
    karaokeRaf = null;
    if (micStream) {
      micStream.getTracks().forEach((tr) => tr.stop());
      micStream = null;
    }
    if (micCtx) {
      micCtx.close().catch(() => {});
      micCtx = null;
    }
    micAnalyser = null;
    if (karaokeHud) karaokeHud.hidden = true;
    btnKaraoke?.setAttribute("aria-pressed", "false");
  }

  btnKaraoke?.addEventListener("click", () => {
    if (micStream) stopKaraoke();
    else startKaraoke();
  });
  karaokeStopBtn?.addEventListener("click", stopKaraoke);
  window.addEventListener("pagehide", stopKaraoke);
  media.addEventListener("loadedmetadata", syncKaraokeToolVisibility);
  media.addEventListener("emptied", syncKaraokeToolVisibility);

  // Sync labels on language toggle
  document.addEventListener("sapira:lang", () => {
    refreshStaticTexts();
    renderStageModeUI();
    updatePartyIndicator();
  });

  // Init
  refreshStaticTexts();
  renderStageModeUI();
  syncVizToggleUI();
  renderAutoDjUI();
  updatePartyIndicator();
  syncKaraokeToolVisibility();
})();
