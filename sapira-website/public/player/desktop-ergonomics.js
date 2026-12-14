/**
 * Sapira Web — Desktop-Class Ergonomics Module
 * - Command Palette (⌘K / Ctrl+K) for instant track jump, themes, DSP & tools
 * - Always-on-top Audio/Video Mini-Player (Document Picture-in-Picture API + compact fallback)
 * - Open Folder (showDirectoryPicker + webkitdirectory fallback) with recursive scan
 * - 1-Click Session Restore via IndexedDB FileSystemHandle persistence
 * - Live Queue Search Filter for large playlists
 */
(function initSapiraDesktopErgonomics() {
  "use strict";

  const core = window.__sapiraCore;
  if (!core) return;

  const {
    byId,
    media,
    artwork,
    labels,
    isPhoto,
    cleanFileName,
    formatTime,
    showToast,
  } = core;

  // ─── I18N Extensions ────────────────────────────────────────────────────────
  Object.assign(labels.en, {
    openFolder: "Open folder",
    folderLoaded: "Loaded {n} media files from folder",
    miniPlayerBtn: "Mini",
    miniPlayerOpen: "Mini-player active",
    cmdPlaceholder: "Search tracks, themes, EQ, DSP, commands…",
    cmdFilterQueue: "Filter queue…",
    cmdEmpty: "No matching tracks or commands.",
    cmdGroupQueue: "Queue Tracks",
    cmdGroupActions: "Playback & Studio",
    cmdGroupThemes: "Themes",
    cmdGroupRadio: "Radio RO · IT",
    cmdTuning432: "432 Hz Tuning",
    cmdSpecWave: "Spectrogram / Waveform",
    cmdRotateVid: "Rotate Video 90°",
    cmdAspectVid: "Cycle Aspect Ratio",
    cmdHintFiles: "Files",
    cmdHintFolder: "Folder",
    cmdHintTheme: "Theme",
    sessionResumeInstant: "Resume now",
    sessionRestoredToast: "Session restored at {t}",
  });

  Object.assign(labels.ro, {
    openFolder: "Deschide folder",
    folderLoaded: "S-au încărcat {n} fișiere din folder",
    miniPlayerBtn: "Mini",
    miniPlayerOpen: "Mini-player activ",
    cmdPlaceholder: "Caută piese, teme, EQ, efecte, comenzi…",
    cmdFilterQueue: "Filtrează lista…",
    cmdEmpty: "Nicio piesă sau comandă găsită.",
    cmdGroupQueue: "Piese din coadă",
    cmdGroupActions: "Redare & Studio",
    cmdGroupThemes: "Teme",
    cmdGroupRadio: "Radio RO · IT",
    cmdTuning432: "Acordaj 432 Hz",
    cmdSpecWave: "Spectrogramă / Formă de undă",
    cmdRotateVid: "Rotește video 90°",
    cmdAspectVid: "Schimbă raportul de aspect",
    cmdHintFiles: "Fișiere",
    cmdHintFolder: "Folder",
    cmdHintTheme: "Temă",
    sessionResumeInstant: "Reia direct",
    sessionRestoredToast: "Sesiune restaurată la {t}",
  });

  Object.assign(labels.it, {
    openFolder: "Apri cartella",
    folderLoaded: "Caricati {n} file multimediali dalla cartella",
    miniPlayerBtn: "Mini",
    miniPlayerOpen: "Mini-player attivo",
    cmdPlaceholder: "Cerca brani, temi, EQ, effetti, comenzi…",
    cmdFilterQueue: "Filtra coda…",
    cmdEmpty: "Nessun brano o comando corrispondente.",
    cmdGroupQueue: "Brani in coda",
    cmdGroupActions: "Riproduzione & Studio",
    cmdGroupThemes: "Temi",
    cmdGroupRadio: "Radio RO · IT",
    cmdTuning432: "Accordatura 432 Hz",
    cmdSpecWave: "Spettrogramma / Forma d'onda",
    cmdRotateVid: "Ruota video di 90°",
    cmdAspectVid: "Cambia proporzioni video",
    cmdHintFiles: "File",
    cmdHintFolder: "Cartella",
    cmdHintTheme: "Tema",
    sessionResumeInstant: "Riprendi subito",
    sessionRestoredToast: "Sessione ripristinata a {t}",
  });

  const t = (key) => labels[core.getLanguage()]?.[key] || labels.en[key] || key;

  function syncPlaceholdersAndLabels() {
    document.querySelectorAll("[data-text]").forEach((node) => {
      const val = labels[core.getLanguage()]?.[node.dataset.text];
      if (val != null) node.textContent = val;
    });
    const cmdInput = byId("cmd-input");
    if (cmdInput) cmdInput.placeholder = t("cmdPlaceholder");
    const qFilter = byId("queue-filter");
    if (qFilter) qFilter.placeholder = t("cmdFilterQueue");
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. INDEXEDDB HANDLE PERSISTENCE + OPEN FOLDER + 1-CLICK SESSION RESTORE
  // ═══════════════════════════════════════════════════════════════════════════
  const IDB_NAME = "sapira-fs-handles-v1";
  const IDB_STORE = "handles";
  const MEDIA_OR_SIDECAR_RE =
    /\.(mp3|wav|flac|ogg|oga|opus|aac|m4a|aiff?|caf|m4v|mp4|mov|mkv|webm|ogv|avi|mpeg|mpg|jpe?g|jfif|png|webp|avif|gif|bmp|srt|vtt|lrc)$/i;

  function openHandleDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("No IndexedDB"));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveHandleRecord(record) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(record, "lastSession");
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {}
  }

  async function loadHandleRecord() {
    try {
      const db = await openHandleDb();
      const res = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const r = tx.objectStore(IDB_STORE).get("lastSession");
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => reject(r.error);
      });
      db.close();
      return res;
    } catch {
      return null;
    }
  }

  async function collectFilesFromDirHandle(dirHandle, depth = 0, out = []) {
    if (depth > 3 || out.length >= 600) return out;
    for await (const entry of dirHandle.values()) {
      if (out.length >= 600) break;
      if (entry.kind === "file" && MEDIA_OR_SIDECAR_RE.test(entry.name)) {
        try {
          out.push(await entry.getFile());
        } catch {}
      } else if (entry.kind === "directory" && !entry.name.startsWith(".")) {
        await collectFilesFromDirHandle(entry, depth + 1, out);
      }
    }
    return out;
  }

  function sortFilesNaturally(list) {
    return list.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
    );
  }

  const openFolderBtn = byId("open-folder");
  const folderInput = byId("folder-input");

  async function triggerOpenFolder() {
    if (typeof window.showDirectoryPicker === "function") {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: "read" });
        const collected = sortFilesNaturally(await collectFilesFromDirHandle(dirHandle));
        if (collected.length) {
          const beforeLen = core.getFiles().length;
          core.addFiles(collected);
          const added = core.getFiles().length - beforeLen;
          await saveHandleRecord({ kind: "dir", handle: dirHandle, savedAt: Date.now() });
          if (added > 0) {
            showToast(t("folderLoaded").replace("{n}", String(added)), "success");
          }
        }
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    folderInput?.click();
  }

  openFolderBtn?.addEventListener("click", triggerOpenFolder);
  folderInput?.addEventListener("change", () => {
    if (!folderInput.files?.length) return;
    const sorted = sortFilesNaturally(Array.from(folderInput.files));
    const beforeLen = core.getFiles().length;
    core.addFiles(sorted);
    const added = core.getFiles().length - beforeLen;
    folderInput.value = "";
    if (added > 0) {
      showToast(t("folderLoaded").replace("{n}", String(added)), "success");
    }
  });

  // Capture FileSystemHandles on drag-and-drop in Chromium so 1-click restore works!
  document.addEventListener(
    "drop",
    async (e) => {
      const items = e.dataTransfer?.items;
      if (!items?.length || typeof items[0].getAsFileSystemHandle !== "function") return;
      const handles = [];
      for (const item of items) {
        if (item.kind === "file") {
          try {
            const h = await item.getAsFileSystemHandle();
            if (h) handles.push(h);
          } catch {}
        }
      }
      if (!handles.length) return;
      if (handles.length === 1 && handles[0].kind === "directory") {
        // Also expand dropped folder if browser didn't expand directory files automatically
        const dirFiles = sortFilesNaturally(await collectFilesFromDirHandle(handles[0]));
        if (dirFiles.length) core.addFiles(dirFiles);
        await saveHandleRecord({ kind: "dir", handle: handles[0], savedAt: Date.now() });
      } else {
        const fileHandles = handles.filter((h) => h.kind === "file");
        if (fileHandles.length) {
          await saveHandleRecord({ kind: "files", handles: fileHandles, savedAt: Date.now() });
        }
      }
    },
    true,
  );

  // Upgrade #session-restore to 1-click IndexedDB Handle restore when available
  const sessionBanner = byId("session-banner");
  const sessionRestoreBtn = byId("session-restore");
  let cachedHandleRec = null;

  async function checkInstantSessionHandle() {
    if (!sessionBanner || sessionBanner.hidden || !sessionRestoreBtn) return;
    const rec = await loadHandleRecord();
    if (!rec) return;
    cachedHandleRec = rec;
    sessionRestoreBtn.dataset.text = "sessionResumeInstant";
    sessionRestoreBtn.textContent = t("sessionResumeInstant");
  }
  checkInstantSessionHandle();

  sessionRestoreBtn?.addEventListener(
    "click",
    async (e) => {
      if (!cachedHandleRec) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      try {
        let restoredFiles = [];
        if (cachedHandleRec.kind === "dir" && cachedHandleRec.handle) {
          const perm = await cachedHandleRec.handle.requestPermission({ mode: "read" });
          if (perm === "granted") {
            restoredFiles = sortFilesNaturally(
              await collectFilesFromDirHandle(cachedHandleRec.handle),
            );
          }
        } else if (cachedHandleRec.kind === "files" && Array.isArray(cachedHandleRec.handles)) {
          for (const h of cachedHandleRec.handles) {
            const perm = await h.requestPermission({ mode: "read" });
            if (perm === "granted") restoredFiles.push(await h.getFile());
          }
        }

        if (!restoredFiles.length) {
          byId("files")?.click();
          if (sessionBanner) sessionBanner.hidden = true;
          return;
        }

        const savedSession = JSON.parse(
          sapiraStorage.getItem("sapira.web.session") || "null",
        );
        core.addFiles(restoredFiles);
        if (sessionBanner) sessionBanner.hidden = true;

        if (savedSession?.name) {
          const idx = core.getFiles().findIndex((f) => f.name === savedSession.name);
          if (idx >= 0) {
            core.select(idx, false);
            media.addEventListener(
              "loadedmetadata",
              () => {
                if (Number.isFinite(savedSession.position) && savedSession.position > 0) {
                  media.currentTime = Math.min(
                    savedSession.position,
                    Math.max(0, (media.duration || savedSession.position) - 1),
                  );
                }
                core.startPlayback();
                showToast(
                  t("sessionRestoredToast").replace(
                    "{t}",
                    formatTime(savedSession.position || 0),
                  ),
                  "success",
                );
              },
              { once: true },
            );
          }
        }
      } catch {
        byId("files")?.click();
        if (sessionBanner) sessionBanner.hidden = true;
      }
    },
    true,
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. QUEUE LIVE SEARCH FILTER (AUTO-SHOWN WHEN >= 5 FILES)
  // ═══════════════════════════════════════════════════════════════════════════
  const queueFilterWrap = byId("queue-filter-wrap");
  const queueFilterInput = byId("queue-filter");
  const tracksOl = byId("tracks");

  function normalizeStr(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function applyQueueFilter() {
    if (!tracksOl) return;
    const count = core.getFiles().length;
    if (queueFilterWrap) queueFilterWrap.hidden = count < 5;
    const q = normalizeStr(queueFilterInput?.value || "").trim();
    const rows = tracksOl.children;
    for (let i = 0; i < rows.length; i++) {
      const li = rows[i];
      if (!q) {
        li.hidden = false;
        continue;
      }
      const txt = normalizeStr(li.textContent || "");
      li.hidden = !txt.includes(q);
    }
  }

  queueFilterInput?.addEventListener("input", applyQueueFilter);
  if (tracksOl && "MutationObserver" in window) {
    new MutationObserver(applyQueueFilter).observe(tracksOl, { childList: true });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. ALWAYS-ON-TOP AUDIO MINI-PLAYER (DOCUMENT PICTURE-IN-PICTURE API)
  // ═══════════════════════════════════════════════════════════════════════════
  const btnDocPip = byId("btn-doc-pip");
  let docPipWin = null;
  let pipEls = null;

  function syncMiniPlayerVisibility() {
    const file = core.getFiles()[core.getCurrent()];
    const hasMedia = !!file && !isPhoto(file);
    if (btnDocPip) btnDocPip.hidden = !hasMedia;
    if (!hasMedia && docPipWin) {
      docPipWin.close();
      docPipWin = null;
    }
  }

  function updateDocPipContent() {
    if (!docPipWin || !pipEls) return;
    const title = byId("current-title")?.textContent || "Sapira Web";
    const artist = byId("artist")?.textContent || "";
    const activeLyric =
      document.querySelector("#lyrics-list .lyrics-line.active")?.textContent || "";

    pipEls.title.textContent = title;
    pipEls.artist.textContent = activeLyric || artist || "Sapira Media Player";
    pipEls.art.src = artwork?.src || "./sapira.svg";
    pipEls.play.textContent = (core.isPlaybackPaused?.() ?? media.paused) || (!core.isDirectRadio?.() && media.ended) ? "▶" : "❚❚";

    const curFile = core.getFiles()[core.getCurrent()];
    if (curFile?._isStream && !curFile._remoteAudio) {
      pipEls.seek.disabled = true;
      pipEls.seek.max = "1";
      pipEls.seek.value = "1";
      pipEls.time.textContent = "LIVE";
    } else {
      pipEls.seek.disabled = false;
      const dur = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : 0;
      pipEls.seek.max = String(dur);
      pipEls.seek.value = String(Math.min(media.currentTime || 0, dur));
      pipEls.time.textContent = `${formatTime(media.currentTime)} / ${formatTime(dur)}`;
    }

    const accent =
      getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() ||
      "#abc9ff";
    docPipWin.document.documentElement.style.setProperty("--accent", accent);
  }

  async function toggleDocMiniPlayer() {
    if (docPipWin) {
      docPipWin.close();
      docPipWin = null;
      btnDocPip?.setAttribute("aria-pressed", "false");
      return;
    }

    if (!("documentPictureInPicture" in window)) {
      // Fallback compact mode in-page for Safari/Firefox
      const compact = document.body.classList.toggle("is-compact-mini");
      btnDocPip?.setAttribute("aria-pressed", String(compact));
      return;
    }

    try {
      const pipWin = await window.documentPictureInPicture.requestWindow({
        width: 350,
        height: 205,
      });
      docPipWin = pipWin;
      btnDocPip?.setAttribute("aria-pressed", "true");

      const doc = pipWin.document;
      const style = doc.createElement("style");
      style.textContent = `
        :root { --accent: #abc9ff; color-scheme: dark; }
        * { box-sizing: border-box; }
        body {
          margin: 0; padding: 14px 16px; height: 100vh;
          font-family: "Outfit", system-ui, -apple-system, sans-serif;
          background: radial-gradient(circle at 20% 0%, rgba(171,201,255,0.16), transparent 65%), #070912;
          color: #f5f3ff; display: flex; flex-direction: column; justify-content: space-between;
          overflow: hidden; user-select: none;
        }
        .top { display: flex; align-items: center; gap: 12px; min-width: 0; }
        .art {
          width: 56px; height: 56px; border-radius: 12px; object-fit: cover;
          border: 1px solid rgba(255,255,255,0.16); background: #111421; flex-shrink: 0;
        }
        .meta { min-width: 0; flex: 1; }
        .title {
          font-size: 15px; font-weight: 600; white-space: nowrap;
          overflow: hidden; text-overflow: ellipsis; margin: 0 0 3px;
        }
        .sub {
          font-size: 12px; color: #b4b8cc; white-space: nowrap;
          overflow: hidden; text-overflow: ellipsis; margin: 0;
        }
        .bar { display: flex; align-items: center; gap: 8px; }
        .bar input { flex: 1; accent-color: var(--accent); cursor: pointer; margin: 0; }
        .time { font-size: 11px; color: #8c92a8; font-variant-numeric: tabular-nums; }
        .ctrls { display: flex; align-items: center; justify-content: center; gap: 14px; }
        button {
          border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.05);
          color: #f5f3ff; width: 36px; height: 36px; border-radius: 50%;
          cursor: pointer; font-size: 13px; display: grid; place-items: center;
        }
        button.play {
          width: 44px; height: 44px; background: var(--accent); color: #080a12;
          border: none; font-weight: 700;
        }
      `;
      doc.head.append(style);

      const top = doc.createElement("div");
      top.className = "top";
      const art = doc.createElement("img");
      art.className = "art";
      const meta = doc.createElement("div");
      meta.className = "meta";
      const titleEl = doc.createElement("p");
      titleEl.className = "title";
      const artistEl = doc.createElement("p");
      artistEl.className = "sub";
      meta.append(titleEl, artistEl);
      top.append(art, meta);

      const bar = doc.createElement("div");
      bar.className = "bar";
      const seekIn = doc.createElement("input");
      seekIn.type = "range";
      seekIn.min = "0";
      seekIn.step = "any";
      const timeEl = doc.createElement("span");
      timeEl.className = "time";
      bar.append(seekIn, timeEl);

      const ctrls = doc.createElement("div");
      ctrls.className = "ctrls";
      const prevBtn = doc.createElement("button");
      prevBtn.textContent = "⏮";
      const playBtn = doc.createElement("button");
      playBtn.className = "play";
      const nextBtn = doc.createElement("button");
      nextBtn.textContent = "⏭";
      ctrls.append(prevBtn, playBtn, nextBtn);

      doc.body.append(top, bar, ctrls);

      pipEls = { art, title: titleEl, artist: artistEl, seek: seekIn, time: timeEl, play: playBtn };

      playBtn.addEventListener("click", () => byId("play")?.click());
      prevBtn.addEventListener("click", () => byId("previous")?.click());
      nextBtn.addEventListener("click", () => byId("next")?.click());
      seekIn.addEventListener("input", () => {
        media.currentTime = Number(seekIn.value);
      });

      pipWin.addEventListener("pagehide", () => {
        docPipWin = null;
        pipEls = null;
        btnDocPip?.setAttribute("aria-pressed", "false");
      });

      updateDocPipContent();
      showToast(t("miniPlayerOpen"), "info");
    } catch {}
  }

  btnDocPip?.addEventListener("click", toggleDocMiniPlayer);
  for (const ev of ["loadedmetadata", "timeupdate", "play", "pause", "ended", "emptied"]) {
    media.addEventListener(ev, () => {
      syncMiniPlayerVisibility();
      updateDocPipContent();
    });
  }
  document.addEventListener("sapira:artwork", updateDocPipContent);
  document.addEventListener("sapira:radio-state", updateDocPipContent);
  document.addEventListener("sapira:streamplaying", updateDocPipContent);

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. COMMAND PALETTE (⌘K / Ctrl+K)
  // ═══════════════════════════════════════════════════════════════════════════
  const btnCmdPalette = byId("btn-cmd-palette");
  const cmdModal = byId("cmd-modal");
  const cmdInput = byId("cmd-input");
  const cmdResults = byId("cmd-results");

  let cmdItems = [];
  let cmdActiveIndex = 0;

  function buildCommandCatalog() {
    const items = [];
    if(document.body.classList.contains('simple-view')){
      const lang=core.getLanguage();
      for(const [id,ro,en,it] of [
        ['s-browse','Bibliotecă','Library','Libreria'],['s-queue','Coadă','Queue','Coda'],
        ['s-more','Studio','Studio','Studio'],['s-time','Mergi la un moment','Go to a moment','Vai a un momento'],
        ['s-subs','Subtitrare','Subtitles','Sottotitoli'],['s-cinema','Cinema Plus','Cinema Plus','Cinema Plus'],
        ['s-save-clip','Salvează fragmentul','Save segment','Salva frammento'],
        ['s-sleep','Somn','Sleep timer','Timer sonno'],['btn-shortcuts-help','Scurtături de tastatură','Keyboard shortcuts','Scorciatoie da tastiera']
      ]){
        const control=byId(id);
        if(!control||control.disabled||(id!=='btn-shortcuts-help'&&!control.getClientRects().length))continue;
        items.push({group:t('cmdGroupActions'),icon:'›',label:lang==='ro'?ro:lang==='it'?it:en,hint:'',run:()=>control.click()});
      }
    }
    const files = core.getFiles();
    const curIdx = core.getCurrent();
    const hasMedia = curIdx >= 0 && !isPhoto(files[curIdx]);
    const isVideo = hasMedia && media.videoWidth > 0;

    // 1. Tracks in queue
    files.forEach((f, idx) => {
      items.push({
        group: t("cmdGroupQueue"),
        icon: idx === curIdx ? "●" : "♪",
        label: cleanFileName(f.name),
        hint: `#${idx + 1}`,
        run: () => core.select(idx, true),
      });
    });

    // 2. Actions & Studio
    items.push(
      {
        group: t("cmdGroupActions"),
        icon: "＋",
        label: t("add"),
        hint: t("cmdHintFiles"),
        run: () => byId("open")?.click(),
      },
      {
        group: t("cmdGroupActions"),
        icon: "📂",
        label: t("openFolder"),
        hint: t("cmdHintFolder"),
        run: () => triggerOpenFolder(),
      },
      {
        group: t("cmdGroupActions"),
        icon: "📻",
        label: `${t("browseRadio")} — ${t("radioTabRo")}`,
        hint: "RO",
        run: () => window.__sapiraRadioHub?.openCountry?.("RO"),
      },
      {
        group: t("cmdGroupActions"),
        icon: "📻",
        label: `${t("browseRadio")} — ${t("radioTabIt")}`,
        hint: "IT",
        run: () => window.__sapiraRadioHub?.openCountry?.("IT"),
      },
      {
        group: t("cmdGroupActions"),
        icon: "↓",
        label: t("backupTitle"),
        hint: "JSON",
        run: () => window.__sapiraBackup?.openBackup(),
      },
      {
        group: t("cmdGroupActions"),
        icon: "⚡",
        label: t("partyTitle"),
        hint: "P2P",
        run: () => byId("btn-party")?.click(),
      },
      {
        group: t("cmdGroupActions"),
        icon: "🎚",
        label: t("equalizer"),
        hint: "E",
        run: () => byId("btn-eq")?.click(),
      },
      {
        group: t("cmdGroupActions"),
        icon: "🌙",
        label: t("nightModeBtn"),
        hint: "DSP",
        run: () => window.__sapiraStudio?.toggleNightMode?.(),
      },
      {
        group: t("cmdGroupActions"),
        icon: "📊",
        label: t("autoGainBtn"),
        hint: "LUFS",
        run: () => window.__sapiraStudio?.toggleAutoGain?.(),
      },
      {
        group: t("cmdGroupActions"),
        icon: "🌊",
        label: t("fxSlowed"),
        hint: "FX",
        run: () => window.__sapiraStudio?.applyCreativeFx?.("slowed"),
      },
      {
        group: t("cmdGroupActions"),
        icon: "⚡",
        label: t("fxNightcore"),
        hint: "FX",
        run: () => window.__sapiraStudio?.applyCreativeFx?.("nightcore"),
      },
      {
        group: t("cmdGroupActions"),
        icon: "〰",
        label: t("cmdTuning432"),
        hint: "FX",
        run: () => window.__sapiraStudio?.applyCreativeFx?.("432hz"),
      },
      {
        group: t("cmdGroupActions"),
        icon: "↺",
        label: `FX: ${t("fxNormal")}`,
        hint: "1.0×",
        run: () => window.__sapiraStudio?.applyCreativeFx?.("normal"),
      },
      {
        group: t("cmdGroupActions"),
        icon: "🎧",
        label: t("autoDjBtn"),
        hint: "BPM",
        run: () => byId("btn-autodj")?.click(),
      },
    );

    if (hasMedia) {
      items.push(
        {
          group: t("cmdGroupActions"),
          icon: "🔖",
          label: t("bookmarkBtn"),
          hint: "K",
          run: () => byId("btn-bookmark")?.click(),
        },
        {
          group: t("cmdGroupActions"),
          icon: "🗗",
          label: t("miniPlayerBtn"),
          hint: "PiP",
          run: () => toggleDocMiniPlayer(),
        },
      );
      if (!isVideo) {
        items.push(
          {
            group: t("cmdGroupActions"),
            icon: "♪",
            label: t("lyrics"),
            hint: "L",
            run: () => core.toggleLyrics(),
          },
          {
            group: t("cmdGroupActions"),
            icon: "🔺",
            label: `${t("stageToastPrefix")}: ${t("artPrism")}`,
            hint: "G",
            run: () => window.__sapiraArtworks?.setDeck?.("prism"),
          },
          {
            group: t("cmdGroupActions"),
            icon: "💿",
            label: `${t("stageToastPrefix")}: ${t("artVinyl")} (33⅓ / 45 RPM)`,
            hint: "G",
            run: () => window.__sapiraArtworks?.setDeck?.("vinyl"),
          },
          {
            group: t("cmdGroupActions"),
            icon: "📼",
            label: `${t("stageToastPrefix")}: ${t("artCassette")}`,
            hint: "G",
            run: () => window.__sapiraArtworks?.setDeck?.("cassette"),
          },
          {
            group: t("cmdGroupActions"),
            icon: "🎛",
            label: `${t("stageToastPrefix")}: ${t("artReel")}`,
            hint: "G",
            run: () => window.__sapiraArtworks?.setDeck?.("reel"),
          },
          {
            group: t("cmdGroupActions"),
            icon: "🪩",
            label: `${t("stageToastPrefix")}: ${t("artCd")}`,
            hint: "G",
            run: () => window.__sapiraArtworks?.setDeck?.("cd"),
          },
          {
            group: t("cmdGroupActions"),
            icon: "🌌",
            label: `${t("stageToastPrefix")}: ${t("artAurora")}`,
            hint: "G",
            run: () => window.__sapiraArtworks?.setDeck?.("aurora"),
          },
          {
            group: t("cmdGroupActions"),
            icon: "🎨",
            label: t("coverGallery"),
            hint: "Art",
            run: () => window.__sapiraArtworks?.openCoverGallery?.(),
          },
          {
            group: t("cmdGroupActions"),
            icon: "🌈",
            label: t("cmdSpecWave"),
            hint: "FFT",
            run: () => byId("btn-viz-mode")?.click(),
          },
          {
            group: t("cmdGroupActions"),
            icon: "🎤",
            label: t("karaokeBtn"),
            hint: "Mic",
            run: () => byId("btn-karaoke")?.click(),
          },
        );
      } else {
        items.push(
          {
            group: t("cmdGroupActions"),
            icon: "✨",
            label: t("ambilightBtn"),
            hint: "A",
            run: () => window.__sapiraStudio?.toggleAmbilight?.(),
          },
          {
            group: t("cmdGroupActions"),
            icon: "📷",
            label: t("screenshotBtn"),
            hint: "C",
            run: () => byId("btn-screenshot")?.click(),
          },
          {
            group: t("cmdGroupActions"),
            icon: "↻",
            label: t("cmdRotateVid"),
            hint: "Video",
            run: () => window.__sapiraStudio?.rotateVideo?.(),
          },
          {
            group: t("cmdGroupActions"),
            icon: "⬚",
            label: t("cmdAspectVid"),
            hint: "Video",
            run: () => window.__sapiraStudio?.cycleAspect?.(),
          },
        );
      }
      const { a, b } = core.getLoop();
      if (a !== null && b !== null && b > a) {
        items.push({
          group: t("cmdGroupActions"),
          icon: "✂",
          label: t("exportAbBtn"),
          hint: "WAV",
          run: () => window.__sapiraStudio?.exportCurrentAbLoop?.(),
        });
      }
    }

    // 3. Curated Official Radio Stations (RO & IT)
    const radioPresets = window.__sapiraRadioHub?.getPresets?.() || [];
    for (const st of radioPresets) {
      const sub = window.__sapiraRadioHub?.getStationSub?.(st) || st.network;
      items.push({
        group: t("cmdGroupRadio"),
        icon: "●",
        label: `${st.name} (${sub})`,
        hint: st.country,
        run: () => window.__sapiraRadioHub?.playPreset?.(st.id),
      });
    }

    // 4. Themes
    for (const [val, name] of [
      ["ambient", t("themeAmbient")],
      ["sapphire", t("themeSapphire")],
      ["violet", t("themeViolet")],
      ["emerald", t("themeEmerald")],
      ["amber", t("themeAmber")],
      ["monochrome", t("themeMono")],
    ]) {
      items.push({
        group: t("cmdGroupThemes"),
        icon: "●",
        label: name,
        hint: t("cmdHintTheme"),
        run: () => {
          core.applyTheme(val);
          sapiraStorage.setItem("sapira.web.theme", val);
          byId("theme")?.dispatchEvent(new Event("change"));
        },
      });
    }

    return items;
  }

  function renderCmdResults() {
    if (!cmdResults) return;
    const q = normalizeStr(cmdInput?.value || "").trim();
    const all = buildCommandCatalog();
    if(q){
      const score=item=>{
        const label=normalizeStr(item.label);
        if(label===q)return 0;
        if(label.startsWith(q))return 1;
        if(label.includes(q))return 2;
        return normalizeStr(item.group+' '+item.hint).includes(q)?3:4;
      };
      cmdItems=all.map(item=>({item,rank:score(item)})).filter(match=>match.rank<4)
        .sort((a,b)=>a.rank-b.rank).map(match=>match.item);
    }else cmdItems=all.slice(0,28);

    cmdActiveIndex = 0;
    cmdInput.removeAttribute("aria-activedescendant");
    cmdResults.replaceChildren();

    if (!cmdItems.length) {
      const empty = document.createElement("p");
      empty.className = "recent-empty";
      empty.textContent = t("cmdEmpty");
      cmdResults.append(empty);
      return;
    }

    let lastGroup = "";
    cmdItems.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        const g = document.createElement("div");
        g.className = "cmd-group-label";
        g.textContent = item.group;
        cmdResults.append(g);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cmd-item" + (idx === 0 ? " is-active" : "");
      btn.setAttribute("role", "option");
      btn.dataset.cmdIdx = String(idx);
      btn.id='cmd-option-'+idx;btn.tabIndex=-1;
      btn.setAttribute('aria-selected',String(idx===0));
      if(idx===0)cmdInput.setAttribute('aria-activedescendant',btn.id);

      const icon = document.createElement("span");
      icon.className = "cmd-item-icon";
      icon.textContent = item.icon;

      const lbl = document.createElement("span");
      lbl.className = "cmd-item-label";
      lbl.textContent = item.label;

      const hint = document.createElement("span");
      hint.className = "cmd-item-hint";
      hint.textContent = item.hint || "";

      btn.append(icon, lbl, hint);
      btn.addEventListener("click", () => {
        closeCmdPalette();
        item.run();
      });
      cmdResults.append(btn);
    });
  }

  function highlightCmdIndex(nextIdx) {
    if (!cmdItems.length || !cmdResults) return;
    cmdActiveIndex = (nextIdx + cmdItems.length) % cmdItems.length;
    const buttons = cmdResults.querySelectorAll(".cmd-item");
    buttons.forEach((b, i) => {
      const active = i === cmdActiveIndex;
      b.classList.toggle("is-active", active);
      b.setAttribute('aria-selected',String(active));
      if(active){cmdInput.setAttribute('aria-activedescendant',b.id);b.scrollIntoView({block:'nearest'});}
    });
  }

  function openCmdPalette() {
    if (!cmdModal||cmdModal.open) return;
    cmdModal.hidden = false;
    cmdModal.showModal();
    const label=({ro:'Paletă de comenzi',en:'Command palette',it:'Tavolozza dei comandi'})[core.getLanguage()];
    cmdModal.setAttribute('aria-label',label);
    cmdInput.setAttribute('aria-label',label);
    byId('cmd-dismiss').setAttribute('aria-label',({ro:'Închide',en:'Close',it:'Chiudi'})[core.getLanguage()]);
    if (cmdInput) cmdInput.value = "";
    renderCmdResults();
    cmdInput?.focus();
  }

  function closeCmdPalette() {
    if(cmdModal?.open)cmdModal.close();
    if(cmdModal)cmdModal.hidden=true;
  }

  byId('s-commands')?.addEventListener('click',openCmdPalette);
  byId('cmd-dismiss')?.addEventListener('click',closeCmdPalette);
  cmdModal?.addEventListener('cancel',e=>{e.preventDefault();closeCmdPalette();});
  cmdModal?.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();closeCmdPalette();}
    e.stopPropagation();
  });
  btnCmdPalette?.addEventListener("click", openCmdPalette);
  cmdModal?.addEventListener("click", (e) => {
    if (e.target === cmdModal) closeCmdPalette();
  });
  cmdInput?.addEventListener("input", renderCmdResults);
  cmdInput?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      highlightCmdIndex(cmdActiveIndex + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      highlightCmdIndex(cmdActiveIndex - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = cmdItems[cmdActiveIndex];
      if (chosen) {
        closeCmdPalette();
        chosen.run();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeCmdPalette();
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
      if(document.querySelector('dialog:modal')&&!cmdModal?.open)return;
      e.preventDefault();
      if (cmdModal?.hidden) openCmdPalette();
      else closeCmdPalette();
    } else if (e.key === "Escape" && cmdModal && !cmdModal.hidden) {
      e.preventDefault();
      closeCmdPalette();
    }
  });

  document.addEventListener("sapira:lang", () => {
    syncPlaceholdersAndLabels();
    if (cachedHandleRec && sessionRestoreBtn) {
      sessionRestoreBtn.textContent = t("sessionResumeInstant");
    }
  });

  syncPlaceholdersAndLabels();
  syncMiniPlayerVisibility();
  applyQueueFilter();
})();
