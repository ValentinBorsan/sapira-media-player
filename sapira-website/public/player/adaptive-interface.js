/* Sapira Evolution 06 — local, presentation-only preferences. */
const SapiraAdaptive = (() => {
  const modes = [
    "auto",
    "music",
    "cinema",
    "radio",
    "photo",
    "minimal",
    "sport",
  ];
  const normalize = (v) => ({
    mode: modes.includes(v?.mode) ? v.mode : "auto",
    large: v?.large === true,
    contrast: v?.contrast === true,
    calm: v?.calm === true,
  });
  function detect(file, photo = false, video = false) {
    if (!file) return "music";
    if (file._remoteVideo) return "cinema";
    if (file._remoteAudio) return "music";
    if (file._isStream || file._streamUrl) return "radio";
    if (photo) return "photo";
    if (
      video ||
      /^video\//i.test(file.type || "") ||
      /\.(mp4|webm|mkv|mov|m4v|ogv|avi|mpeg|mpg|ts|m2ts)$/i.test(
        file.name || "",
      )
    )
      return "cinema";
    return "music";
  }
  return { modes, normalize, detect };
})();
if (typeof module !== "undefined" && module.exports)
  module.exports = SapiraAdaptive;

(() => {
  "use strict";
  if (typeof document === "undefined" || !window.__sapiraCore) return;
  const core = window.__sapiraCore,
    A = SapiraAdaptive,
    key = "sapira.web.interface.v1";
  const dict = {
    en: {
      auto: "Auto",
      music: "Music",
      cinema: "Cinema",
      radio: "Radio",
      photo: "Photo",
      minimal: "Minimal",
      center: "Control Center",
      title: "Your workspace",
      sub: "One player, a layout for every moment.",
      mode: "Workspace mode",
      access: "Accessibility",
      large: "Larger controls & text",
      contrast: "High contrast",
      calm: "Reduce decorative motion",
      calmNote:
        "Reduces CSS animation and decorative effects; live audio visualizers remain available.",
      reset: "Reset interface",
      close: "Close",
      tools: "Quick tools",
      library: "Library",
      lab: "Audio Lab",
      cinemaTools: "Cinema Plus",
      radioTools: "Radio stations",
      files: "Open files",
      folder: "Open folder",
      backup: "Backup",
      shortcuts: "Keyboard shortcuts",
      commands: "Command palette",
      theme: "Theme",
      language: "Language",
      queue: "Show full workspace",
      autoHint: "Following the active media",
      manualHint: "Layout only · playback unchanged",
      unavailable: "Open a compatible video to use Cinema Plus.",
      saveError: "Interface preferences could not be saved.",
    },
    ro: {
      auto: "Auto",
      music: "Muzică",
      cinema: "Cinema",
      radio: "Radio",
      photo: "Foto",
      minimal: "Minimal",
      center: "Centru de control",
      title: "Spațiul tău",
      sub: "Un player, o interfață pentru fiecare moment.",
      mode: "Mod de lucru",
      access: "Accesibilitate",
      large: "Controale și text mai mari",
      contrast: "Contrast ridicat",
      calm: "Reduce animațiile decorative",
      calmNote:
        "Reduce animațiile CSS și efectele decorative; vizualizatoarele audio live rămân disponibile.",
      reset: "Resetează interfața",
      close: "Închide",
      tools: "Instrumente rapide",
      library: "Bibliotecă",
      lab: "Audio Lab",
      cinemaTools: "Cinema Plus",
      radioTools: "Posturi radio",
      files: "Deschide fișiere",
      folder: "Deschide folder",
      backup: "Backup",
      shortcuts: "Scurtături de tastatură",
      commands: "Paletă de comenzi",
      theme: "Temă",
      language: "Limbă",
      queue: "Arată spațiul complet",
      autoHint: "Se adaptează la fișierul activ",
      manualHint: "Doar interfața · redarea nu se schimbă",
      unavailable: "Deschide un video compatibil pentru Cinema Plus.",
      saveError: "Preferințele nu au putut fi salvate.",
    },
    it: {
      auto: "Auto",
      music: "Musica",
      cinema: "Cinema",
      radio: "Radio",
      photo: "Foto",
      minimal: "Minimal",
      center: "Centro di controllo",
      title: "Il tuo spazio",
      sub: "Un player, un layout per ogni momento.",
      mode: "Modalità spazio",
      access: "Accessibilità",
      large: "Controlli e testo più grandi",
      contrast: "Contrasto elevato",
      calm: "Riduci animazioni decorative",
      calmNote:
        "Riduce animazioni CSS ed effetti decorativi; i visualizzatori audio live restano disponibili.",
      reset: "Ripristina interfaccia",
      close: "Chiudi",
      tools: "Strumenti rapidi",
      library: "Libreria",
      lab: "Audio Lab",
      cinemaTools: "Cinema Plus",
      radioTools: "Stazioni radio",
      files: "Apri file",
      folder: "Apri cartella",
      backup: "Backup",
      shortcuts: "Scorciatoie tastiera",
      commands: "Palette comandi",
      theme: "Tema",
      language: "Lingua",
      queue: "Mostra spazio completo",
      autoHint: "Segue il contenuto attivo",
      manualHint: "Solo layout · riproduzione invariata",
      unavailable: "Apri un video compatibile per Cinema Plus.",
      saveError: "Impossibile salvare le preferenze.",
    },
  };
  for (const [lang, label] of Object.entries({
    en: "Sport",
    ro: "Sport",
    it: "Sport",
  }))
    dict[lang].sport = label;
  const t = (k) => (dict[core.getLanguage()] || dict.en)[k] || k;
  let state;
  try {
    state = A.normalize(JSON.parse(sapiraStorage.getItem(key)));
  } catch {
    state = A.normalize(null);
  }
  const el = (tag, cls) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    return n;
  };
  const txt = (tag, k, cls) => {
    const n = el(tag, cls);
    n.dataset.adaptiveText = k;
    return n;
  };
  const btn = (k, fn, cls = "pill-btn") => {
    const n = txt("button", k, cls);
    n.type = "button";
    n.addEventListener("click", fn);
    return n;
  };
  const dock = el("section", "adaptive-dock");
  dock.id = "sapira-adaptive-dock";
  const nav = el("div", "adaptive-modes");
  nav.setAttribute("role", "group");
  const context = el("div", "adaptive-context");
  const hint = el("span", "adaptive-hint");
  const quick = el("div", "adaptive-quick");
  context.append(hint, quick);
  dock.append(nav, context);
  const entry = document.querySelector(".library-entry");
  if (!entry) return;
  entry.after(dock);
  const dialog = el("dialog", "sapira-control-center");
  dialog.id = "sapira-control-center";
  dialog.setAttribute("aria-labelledby", "adaptive-title");
  const open = btn("center", () => {
    if (!dialog.open) {
      refresh();
      dialog.showModal();
    }
  });
  open.id = "sapira-control-center-open";
  entry.append(open);
  document.body.append(dialog);
  const head = el("div", "adaptive-head"),
    heading = el("div");
  const title = txt("h2", "title");
  title.id = "adaptive-title";
  heading.append(title, txt("p", "sub"));
  head.append(
    heading,
    btn("close", () => dialog.close()),
  );
  dialog.append(head);
  const grid = el("div", "adaptive-grid");
  dialog.append(grid);
  const section = (k) => {
    const n = el("section", "adaptive-section");
    n.append(txt("h3", k));
    grid.append(n);
    return n;
  };
  const appearance = section("mode");
  const modeSelect = el("select");
  modeSelect.id = "adaptive-mode";
  A.modes.forEach((m) => {
    const o = txt("option", m);
    o.value = m;
    modeSelect.append(o);
  });
  modeSelect.addEventListener("change", () =>
    update({ mode: modeSelect.value }),
  );
  appearance.append(modeSelect);
  const themeLabel = txt("label", "theme");
  themeLabel.htmlFor = "adaptive-theme";
  const theme = el("select");
  theme.id = "adaptive-theme";
  for (const input of document.querySelectorAll("input[name=theme]")) {
    const o = el("option");
    o.value = input.value;
    o.textContent = input.labels?.[0]?.textContent.trim() || input.value;
    theme.append(o);
  }
  theme.addEventListener("change", () => {
    const input = [...document.querySelectorAll("input[name=theme]")].find(
      (n) => n.value === theme.value,
    );
    input?.click();
  });
  appearance.append(themeLabel, theme);
  const langLabel = txt("label", "language");
  langLabel.htmlFor = "adaptive-language";
  const language = el("select");
  language.id = "adaptive-language";
  for (const [v, n] of [
    ["en", "English"],
    ["ro", "Română"],
    ["it", "Italiano"],
  ]) {
    const o = el("option");
    o.value = v;
    o.textContent = n;
    language.append(o);
  }
  language.addEventListener("change", () => {
    for (let i = 0; i < 3 && core.getLanguage() !== language.value; i++)
      core.byId("language")?.click();
  });
  appearance.append(langLabel, language);
  const access = section("access"),
    checks = {};
  for (const k of ["large", "contrast", "calm"]) {
    const label = el("label", "adaptive-check"),
      input = el("input");
    input.type = "checkbox";
    input.id = "adaptive-" + k;
    input.addEventListener("change", () => update({ [k]: input.checked }));
    label.append(input, txt("span", k));
    checks[k] = input;
    access.append(label);
  }
  access.append(
    txt("p", "calmNote"),
    btn("reset", () => {
      state = A.normalize(null);
      persist();
      refresh();
    }),
  );
  const tools = section("tools");
  tools.classList.add("adaptive-tools");
  const destinations = {
    library: "sapira-library-open",
    lab: "sapira-audio-lab-open",
    cinemaTools: "sapira-cinema-open",
    radioTools: "btn-radio",
    files: "open-stage",
    folder: "open-folder",
    backup: "btn-backup",
    shortcuts: "btn-shortcuts-help",
    commands: "btn-cmd-palette",
  };
  function trigger(k) {
    const n = core.byId(destinations[k]);
    if (
      !n ||
      n.disabled ||
      (k === "cinemaTools" && (n.hidden || n.closest("[hidden]")))
    ) {
      core.showToast(t("unavailable"));
      return;
    }
    if (dialog.open) dialog.close();
    n.click();
  }
  for (const k of Object.keys(destinations))
    tools.append(btn(k, () => trigger(k)));
  const buttons = {};
  for (const m of A.modes) {
    const b = btn(m, () => update({ mode: m }));
    b.dataset.mode = m;
    nav.append(b);
    buttons[m] = b;
  }
  const shortcuts = {
    music: ["library", "lab"],
    cinema: ["cinemaTools", "files"],
    radio: ["radioTools"],
    photo: ["files", "folder"],
    minimal: [],
    sport: ["library", "radioTools"],
  };
  let shown = "";
  function persist() {
    try {
      sapiraStorage.setItem(key, JSON.stringify(state));
    } catch {
      core.showToast(t("saveError"));
    }
  }
  function update(p) {
    state = A.normalize({ ...state, ...p });
    persist();
    refresh();
  }
  function effective() {
    const f = core.getFiles()[core.getCurrent()];
    return state.mode === "auto"
      ? A.detect(
          f,
          !!f && core.isPhoto(f),
          core.media.readyState > 0 && core.media.videoWidth > 0,
        )
      : state.mode;
  }
  function refresh() {
    const mode = effective(),
      root = document.documentElement;
    root.dataset.sapiraMode = mode;
    root.dataset.sapiraLarge = String(state.large);
    root.dataset.sapiraContrast = String(state.contrast);
    root.dataset.sapiraCalm = String(state.calm);
    modeSelect.value = state.mode;
    theme.value = root.dataset.theme || "sapphire";
    language.value = core.getLanguage();
    for (const k of Object.keys(checks)) checks[k].checked = state[k];
    for (const m of A.modes)
      buttons[m].setAttribute("aria-pressed", String(m === state.mode));
    nav.setAttribute("aria-label", t("mode"));
    hint.textContent =
      state.mode === "auto" ? t("autoHint") + " · " + t(mode) : t("manualHint");
    if (shown !== mode) {
      shown = mode;
      quick.replaceChildren();
      if (mode === "minimal")
        quick.append(btn("queue", () => update({ mode: "auto" })));
      else
        for (const k of shortcuts[mode]) quick.append(btn(k, () => trigger(k)));
    }
    translate();
    const c = core.byId("sapira-cinema-open");
    for (const b of [
      ...quick.querySelectorAll("[data-adaptive-text=cinemaTools]"),
      ...tools.querySelectorAll("[data-adaptive-text=cinemaTools]"),
    ])
      b.disabled = !c || c.hidden || !!c.closest("[hidden]");
  }
  function translate() {
    for (const n of [
      open,
      ...dock.querySelectorAll("[data-adaptive-text]"),
      ...dialog.querySelectorAll("[data-adaptive-text]"),
    ])
      n.textContent = t(n.dataset.adaptiveText);
    modeSelect.setAttribute("aria-label", t("mode"));
    for (const o of theme.options) {
      const input = [...document.querySelectorAll("input[name=theme]")].find(
        (n) => n.value === o.value,
      );
      if (input)
        o.textContent = input.labels?.[0]?.textContent.trim() || o.value;
    }
  }
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      refresh();
    });
  }
  for (const e of [
    "sapira:lang",
    "sapira:queuechange",
    "sapira:queue-state",
    "sapira:streamselect",
    "sapira:source-release",
  ])
    document.addEventListener(e, schedule);
  core.media.addEventListener("loadedmetadata", schedule);
  new MutationObserver(schedule).observe(core.stage, {
    attributes: true,
    attributeFilter: ["class"],
  });
  const cinema = core.byId("sapira-cinema-open");
  if (cinema)
    new MutationObserver(schedule).observe(cinema, {
      attributes: true,
      attributeFilter: ["hidden", "disabled"],
    });
  new MutationObserver(schedule).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  dialog.addEventListener("keydown", (e) => e.stopPropagation());
  refresh();

  document.dispatchEvent(new Event("sapira:adaptive-ready"));
})();
