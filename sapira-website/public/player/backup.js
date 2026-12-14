(() => {
  "use strict";
  const core = window.__sapiraCore;
  if (!core) return;
  const { byId, labels, applyTheme, showToast } = core;
  const t = (key) => labels[core.getLanguage()]?.[key] ?? labels.en[key];

  Object.assign(labels.en, {
    backupLabel: "Backup",
    backupEyebrow: "PORTABLE BACKUP",
    backupTitle: "Settings backup",
    backupClose: "Close",
    backupDesc: "Export your preferences, radio favorites, bookmarks, and playback positions. Import the file on another device to transfer them.",
    backupStatSettings: "Preferences",
    backupStatRadio: "Radio",
    backupStatBookmarks: "Bookmarks",
    backupStatPositions: "Positions",
    backupExport: "Export JSON",
    backupImport: "Import JSON",
    backupDropHint: "Or drop a .json backup file anywhere in this window.",
    backupPrivacy: "Stored locally · never uploaded",
    backupReload: "Reload now",
    authExportDone: "Backup exported.",
    authImportDone: "Backup imported. Reload to apply all settings.",
    authImportInvalid: "Could not import this backup.",
  });
  Object.assign(labels.ro, {
    backupLabel: "Backup",
    backupEyebrow: "BACKUP PORTABIL",
    backupTitle: "Copie de rezervă",
    backupClose: "Închide",
    backupDesc: "Exportă preferințele, posturile radio favorite, marcajele și pozițiile de redare. Importă fișierul pe alt dispozitiv pentru a le transfera.",
    backupStatSettings: "Preferințe",
    backupStatRadio: "Radio",
    backupStatBookmarks: "Marcaje",
    backupStatPositions: "Poziții",
    backupExport: "Exportă JSON",
    backupImport: "Importă JSON",
    backupDropHint: "Sau trage un fișier .json direct în această fereastră.",
    backupPrivacy: "Salvat local · fără upload",
    backupReload: "Reîncarcă acum",
    authExportDone: "Copia de rezervă a fost exportată.",
    authImportDone: "Copia de rezervă a fost importată.",
    authImportInvalid: "Fișierul nu este un backup Sapira valid.",
  });
  Object.assign(labels.it, {
    backupLabel: "Backup",
    backupEyebrow: "BACKUP PORTATILE",
    backupTitle: "Backup impostazioni",
    backupClose: "Chiudi",
    backupDesc: "Esporta preferenze, radio preferite, segnalibri e posizioni di riproduzione. Importa il file su un altro dispositivo per trasferirli.",
    backupStatSettings: "Preferenze",
    backupStatRadio: "Radio",
    backupStatBookmarks: "Segnalibri",
    backupStatPositions: "Posizioni",
    backupExport: "Esporta JSON",
    backupImport: "Importa JSON",
    backupDropHint: "Oppure trascina un file .json direttamente in questa finestra.",
    backupPrivacy: "Salvato in locale · nessun upload",
    backupReload: "Ricarica ora",
    authExportDone: "Backup esportato.",
    authImportDone: "Backup importato.",
    authImportInvalid: "Impossibile importare questo backup.",
  });

  const SYNC_SCALAR_KEYS = [
    "sapira.web.theme",
    "sapira.web.lang",
    "sapira.web.volume",
    "sapira.web.eq",
    "sapira.web.eqPreset",
    "sapira.web.speed",
    "sapira.web.stageDeck",
    "sapira.web.vinylRpm",
    "sapira.web.genCoverStyle",
    "sapira.web.vizMode",
    "sapira.web.autodj",
    "sapira.web.crossfade",
    "sapira.web.ambilight",
    "sapira.web.nightMode",
    "sapira.web.autoGain",
    "sapira.web.radioCountry",
    "sapira.web.audioLab.v1",
    "sapira.web.audioLab.presets.v1",
    "sapira.web.cinema.settings.v1",
    "sapira.web.cinema.chapters.v1",
    "sapira.web.interface.v1",
    "sapira.web.performance.v1",
  ];

  const backupDialog = byId("backup-dialog");
  const backupFileInput = byId("backup-file-input");

  try {
    sapiraStorage.removeItem("sapira.auth.profile");
    sapiraStorage.removeItem("sapira.auth.googleClientId");
    sessionStorage.removeItem("sapira.auth.tokenSession");
  } catch {}

  function safeParseJson(str, fallback) {
    try {
      const v = JSON.parse(str);
      return v ?? fallback;
    } catch {
      return fallback;
    }
  }

  function buildLocalSyncPayload() {
    const scalars = {};
    for (const k of SYNC_SCALAR_KEYS) {
      const val = sapiraStorage.getItem(k);
      if (val !== null) scalars[k] = val;
    }
    return {
      schema: "sapira-sync-v1",
      updatedAt: Date.now(),
      scalars,
      radioFavs: safeParseJson(sapiraStorage.getItem("sapira.web.radioFavs") || "[]", []),
      bookmarks: safeParseJson(sapiraStorage.getItem("sapira.web.bookmarks") || "{}", {}),
      positions: safeParseJson(sapiraStorage.getItem("sapira.web.positions") || "[]", []),
      recent: safeParseJson(sapiraStorage.getItem("sapira.web.recent") || "[]", []),
    };
  }

  function mergeAndApplyPayload(remote) {
    if (!remote || remote.schema !== "sapira-sync-v1") return false;
    const pending = new Map();
    const local = buildLocalSyncPayload();

    // 1. Merge Radio Favorites by unique key
    const favMap = new Map();
    for (const f of [
      ...(Array.isArray(remote.radioFavs) ? remote.radioFavs : []),
      ...(Array.isArray(local.radioFavs) ? local.radioFavs : []),
    ]) {
      if (f && f.key && !favMap.has(f.key)) favMap.set(f.key, f);
    }
    const mergedFavs = [...favMap.values()].slice(0, 100);
    pending.set("sapira.web.radioFavs", JSON.stringify(mergedFavs));

    const mergedBookmarks = Object.assign(Object.create(null), local.bookmarks);
    for (const [key, incoming] of Object.entries(remote.bookmarks || {})) {
      const items = Array.isArray(incoming) ? incoming : incoming?.items;
      if (!Array.isArray(items)) continue;
      const previous = mergedBookmarks[key];
      const combined = [...(Array.isArray(previous) ? previous : previous?.items || [])];
      for (const mark of items) {
        if (Number.isFinite(mark?.time) && !combined.some(x => Math.abs(x.time - mark.time) < 0.8)) combined.push(mark);
      }
      mergedBookmarks[key] = {name: previous?.name || incoming?.name || key, items: combined.sort((a,b) => a.time-b.time).slice(0,25)};
    }
    pending.set("sapira.web.bookmarks", JSON.stringify(mergedBookmarks));
    const recent = new Map();
    for (const entry of [...(local.recent || []), ...(Array.isArray(remote.recent) ? remote.recent : [])]) {
      if (typeof entry?.key !== "string" || !Number.isFinite(entry.playedAt)) continue;
      if (!recent.has(entry.key) || recent.get(entry.key).playedAt < entry.playedAt) recent.set(entry.key, entry);
    }
    pending.set("sapira.web.recent", JSON.stringify([...recent.values()].sort((a,b) => b.playedAt-a.playedAt).slice(0,20)));

    // 3. Merge Resume Positions
    const posMap = new Map();
    for (const entry of [
      ...(Array.isArray(remote.positions) ? remote.positions : []),
      ...(Array.isArray(local.positions) ? local.positions : []),
    ]) {
      if (Array.isArray(entry) && typeof entry[0] === "string" && !posMap.has(entry[0])) {
        posMap.set(entry[0], entry[1]);
      }
    }
    pending.set(
      "sapira.web.positions",
      JSON.stringify([...posMap.entries()].slice(0, 100)),
    );

    // 4. Merge Scalars (Theme, EQ, Deck, DSP)
    if (remote.scalars && typeof remote.scalars === "object") {
      for (const k of SYNC_SCALAR_KEYS) {
        if (typeof remote.scalars[k] === "string") {
          pending.set(k, remote.scalars[k]);
        }
      }
    }

    const previous = new Map();
    try {
      for (const [key, value] of pending) {
        const old = sapiraStorage.getItem(key);
        sapiraStorage.setItem(key, value);
        previous.set(key, old);
      }
    } catch (error) {
      for (const [key, old] of [...previous].reverse()) {
        if (old === null) sapiraStorage.removeItem(key);
        else sapiraStorage.setItem(key, old);
      }
      throw error;
    }
    // Live-apply theme & stage artwork immediately without reload
    const nextTheme = sapiraStorage.getItem("sapira.web.theme");
    if (nextTheme) applyTheme(nextTheme);
    const nextDeck = sapiraStorage.getItem("sapira.web.stageDeck");
    if (nextDeck) window.__sapiraArtworks?.setDeck?.(nextDeck);

    // Update Radio Favorites badge count if present
    const favCountEl = byId("radio-fav-quick-count");
    if (favCountEl) favCountEl.textContent = String(mergedFavs.length);
    const favTabEl = byId("radio-fav-count");
    if (favTabEl) {
      favTabEl.textContent = String(mergedFavs.length);
      favTabEl.hidden = mergedFavs.length === 0;
    }
    return true;
  }

  function countBookmarks(map) {
    let total = 0;
    for (const entry of Object.values(map || {})) {
      const items = Array.isArray(entry) ? entry : entry?.items;
      if (Array.isArray(items)) total += items.length;
    }
    return total;
  }

  function refreshBackupSummary() {
    const payload = buildLocalSyncPayload();
    const bytes = new Blob([JSON.stringify(payload)]).size;
    const kb = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
    const set = (id, val) => { const el = byId(id); if (el) el.textContent = String(val); };
    set("backup-count-settings", Object.keys(payload.scalars || {}).length);
    set("backup-count-radio", Array.isArray(payload.radioFavs) ? payload.radioFavs.length : 0);
    set("backup-count-bookmarks", countBookmarks(payload.bookmarks));
    set("backup-count-positions", Array.isArray(payload.positions) ? payload.positions.length : 0);
    set("backup-size", `${kb} · JSON`);
  }

  function showBackupFeedback(message, kind = "success", showReload = false) {
    const box = byId("backup-feedback");
    const text = byId("backup-feedback-text");
    const reload = byId("backup-reload");
    if (!box || !text) return;
    box.dataset.kind = kind;
    text.textContent = message;
    if (reload) reload.hidden = !showReload;
    box.hidden = false;
  }

  function clearBackupFeedback() {
    const box = byId("backup-feedback");
    if (box) box.hidden = true;
  }

  function exportPortableBackup() {
    const payload = buildLocalSyncPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `sapira-backup-${stamp}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    refreshBackupSummary();
    showBackupFeedback(t("authExportDone"), "success", false);
    showToast(t("authExportDone"), "success", 2200);
  }

  async function importPortableBackup(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!mergeAndApplyPayload(parsed)) {
        showBackupFeedback(t("authImportInvalid"), "warn", false);
        showToast(t("authImportInvalid"), "warn", 3000);
        return;
      }
      refreshBackupSummary();
      showBackupFeedback(t("authImportDone"), "success", true);
      showToast(t("authImportDone"), "success", 2600);
    } catch {
      showBackupFeedback(t("authImportInvalid"), "warn", false);
      showToast(t("authImportInvalid"), "warn", 3000);
    }
  }

  function translateBackup() {
    for (const node of document.querySelectorAll("#btn-backup, #backup-dialog [data-text]")) {
      node.textContent = t(node.dataset.text) ?? node.textContent;
    }
    for (const node of document.querySelectorAll("#backup-dialog [data-aria]")) {
      node.setAttribute("aria-label", t(node.dataset.aria) ?? node.getAttribute("aria-label") ?? "");
    }
  }

  document.addEventListener("sapira:lang", translateBackup);
  translateBackup();

  function openBackup() {
    clearBackupFeedback();
    refreshBackupSummary();
    if (!backupDialog.open) backupDialog.showModal();
  }

  byId("btn-backup")?.addEventListener("click", openBackup);
  byId("backup-close")?.addEventListener("click", () => backupDialog.close());
  byId("backup-reload")?.addEventListener("click", () => location.reload());
  byId("btn-backup-export")?.addEventListener("click", exportPortableBackup);
  byId("btn-backup-import")?.addEventListener("click", () => backupFileInput.click());
  backupDialog?.addEventListener("click", (e) => {
    if (e.target === backupDialog) backupDialog.close();
  });
  for (const ev of ["dragenter", "dragover"]) {
    backupDialog?.addEventListener(ev, (e) => {
      e.preventDefault();
      backupDialog.classList.add("is-dragover");
    });
  }
  for (const ev of ["dragleave", "drop"]) {
    backupDialog?.addEventListener(ev, (e) => {
      if (ev === "dragleave" && e.target !== backupDialog) return;
      backupDialog.classList.remove("is-dragover");
    });
  }
  backupDialog?.addEventListener("drop", (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) importPortableBackup(file);
  });
  backupFileInput.addEventListener("change", () => {
    const [file] = backupFileInput.files;
    backupFileInput.value = "";
    if (file) importPortableBackup(file);
  });
  window.__sapiraBackup = { openBackup };
})();
