/* Sapira Podcast Studio — native /player/ panel synced with Sapira Artworks & Audio Lab */
(() => {
  "use strict";
  const core = window.__sapiraCore;
  if (!core) return;

  const API_BASE = (location.hostname === "localhost" || location.hostname === "127.0.0.1")
    ? `${location.origin}/_dev-podcast`
    : "https://podcast.sapiraplayer.com";
  const SUBS_KEY = "sapira.podcast.subs.v1";

  const I18N = {
    en: {
      eyebrow: "SAPIRA · PODCAST",
      title: "Podcasts",
      discover: "Discover",
      subs: "Subscriptions",
      searchPh: "Search Podcast Index & iTunes…",
      search: "Search",
      addRss: "+ RSS",
      importOpml: "Import OPML",
      exportOpml: "Export OPML",
      back: "← Back",
      subscribe: "Subscribe",
      subscribed: "Subscribed ✓",
      official: "Site ↗",
      rss: "RSS ↗",
      loading: "Loading…",
      loadingFeed: "Loading episodes…",
      empty: "No podcasts found.",
      emptySubs: "No subscriptions yet. Open any podcast and click Subscribe.",
      feedErr: "Could not load this RSS feed.",
      rssPrompt: "Paste a public HTTPS podcast RSS feed URL:",
      play: "Play on stage",
    },
    it: {
      eyebrow: "SAPIRA · PODCAST",
      title: "Podcast",
      discover: "Esplora",
      subs: "Iscrizioni",
      searchPh: "Cerca su Podcast Index e iTunes…",
      search: "Cerca",
      addRss: "+ RSS",
      importOpml: "Importa OPML",
      exportOpml: "Esporta OPML",
      back: "← Indietro",
      subscribe: "Iscriviti",
      subscribed: "Iscritto ✓",
      official: "Sito ↗",
      rss: "RSS ↗",
      loading: "Caricamento…",
      loadingFeed: "Caricamento episodi…",
      empty: "Nessun podcast trovato.",
      emptySubs: "Nessuna iscrizione. Apri un podcast e clicca Iscriviti.",
      feedErr: "Impossibile caricare questo feed RSS.",
      rssPrompt: "Incolla l'URL HTTPS di un feed RSS podcast:",
      play: "Riproduci sul palco",
    },
    ro: {
      eyebrow: "SAPIRA · PODCAST",
      title: "Podcasturi",
      discover: "Explorează",
      subs: "Abonamente",
      searchPh: "Caută în Podcast Index și iTunes…",
      search: "Caută",
      addRss: "+ RSS",
      importOpml: "Importă OPML",
      exportOpml: "Exportă OPML",
      back: "← Înapoi",
      subscribe: "Abonează-te",
      subscribed: "Abonat ✓",
      official: "Site ↗",
      rss: "RSS ↗",
      loading: "Se încarcă…",
      loadingFeed: "Se încarcă episoadele…",
      empty: "Nu s-au găsit podcasturi.",
      emptySubs: "Nu ai abonamente încă. Deschide un podcast și apasă Abonează-te.",
      feedErr: "Nu am putut încărca acest feed RSS.",
      rssPrompt: "Lipește adresa HTTPS a unui feed RSS de podcast:",
      play: "Redă pe scenă",
    },
  };

  const lang = () => {
    const l = core.getLanguage?.() || "en";
    return I18N[l] ? l : "en";
  };
  const t = (k) => I18N[lang()][k] ?? I18N.en[k] ?? k;

  const getSubs = () => {
    try { return JSON.parse(localStorage.getItem(SUBS_KEY)) || []; } catch { return []; }
  };
  const setSubs = (list) => {
    try { localStorage.setItem(SUBS_KEY, JSON.stringify(list)); } catch {}
  };

  const fmtTime = (sec) => {
    if (!Number.isFinite(sec) || sec <= 0) return "";
    const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
  };

  let catalogLang = lang();
  let view = "discover"; // discover | subs | show
  let currentShow = null;
  let loadedOnce = false;

  const dialog = document.createElement("dialog");
  dialog.id = "sapira-podcast-dialog";
  dialog.className = "pod-dialog";
  dialog.setAttribute("aria-labelledby", "pod-dlg-title");
  dialog.innerHTML = `
    <div class="pod-head">
      <div class="pod-head-top">
        <div>
          <span class="pod-eyebrow" data-pt="eyebrow"></span>
          <h2 id="pod-dlg-title" data-pt="title"></h2>
        </div>
        <button type="button" class="pod-close" id="pod-close" aria-label="Close">×</button>
      </div>
      <div class="pod-tabs">
        <button type="button" class="pod-tab" data-pview="discover" aria-pressed="true" data-pt="discover"></button>
        <button type="button" class="pod-tab" data-pview="subs" aria-pressed="false"><span data-pt="subs"></span> <em id="pod-sub-n">0</em></button>
      </div>
    </div>
    <div class="pod-bar" id="pod-bar">
      <form id="pod-search-form" class="pod-search">
        <input id="pod-q" type="search" autocomplete="off" />
        <button type="submit" class="pod-btn primary" data-pt="search"></button>
      </form>
      <div class="pod-bar-row">
        <div class="pod-langs">
          <button type="button" data-plang="ro">RO</button>
          <button type="button" data-plang="it">IT</button>
          <button type="button" data-plang="en">EN</button>
        </div>
        <div class="pod-tools">
          <button type="button" class="pod-btn" id="pod-add-rss" data-pt="addRss"></button>
          <button type="button" class="pod-btn pod-subs-only" id="pod-imp-opml" data-pt="importOpml"></button>
          <button type="button" class="pod-btn pod-subs-only" id="pod-exp-opml" data-pt="exportOpml"></button>
          <input type="file" id="pod-opml-input" accept=".opml,.xml,text/xml,application/xml" hidden />
        </div>
      </div>
    </div>
    <div id="pod-grid" class="pod-grid" aria-live="polite"></div>
    <div id="pod-show" class="pod-show" hidden>
      <div class="pod-show-top">
        <button type="button" class="pod-btn" id="pod-back" data-pt="back"></button>
        <button type="button" class="pod-btn primary" id="pod-sub-btn"></button>
        <a class="pod-btn" id="pod-site" target="_blank" rel="noopener noreferrer" hidden data-pt="official"></a>
        <a class="pod-btn" id="pod-rss" target="_blank" rel="noopener noreferrer" data-pt="rss"></a>
      </div>
      <div class="pod-show-head">
        <img id="pod-show-art" src="./sapira.svg" alt="" width="84" height="84" />
        <div>
          <h3 id="pod-show-title"></h3>
          <p id="pod-show-author"></p>
          <p id="pod-show-desc" class="pod-show-desc"></p>
        </div>
      </div>
      <p id="pod-show-status" class="pod-note" hidden></p>
      <ol id="pod-episodes" class="pod-episodes"></ol>
    </div>
  `;
  document.body.append(dialog);

  const $ = (sel) => dialog.querySelector(sel);

  function translate() {
    for (const el of dialog.querySelectorAll("[data-pt]")) el.textContent = t(el.dataset.pt);
    $("#pod-q").placeholder = t("searchPh");
    $("#pod-sub-n").textContent = String(getSubs().length);
    for (const b of dialog.querySelectorAll("[data-plang]")) {
      b.setAttribute("aria-pressed", String(b.dataset.plang === catalogLang));
    }
    syncSubBtn();
  }

  function syncSubBtn() {
    if (!currentShow) return;
    const on = getSubs().some((s) => s.feedUrl === currentShow.feedUrl);
    $("#pod-sub-btn").textContent = on ? t("subscribed") : t("subscribe");
  }

  async function directItunes(term, l) {
    const country = { ro: "RO", it: "IT", en: "US" }[l] || "US";
    const res = await fetch(`https://itunes.apple.com/search?media=podcast&entity=podcast&country=${country}&limit=18&term=${encodeURIComponent(term)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || [])
      .filter((r) => r.feedUrl?.startsWith("https://"))
      .map((r) => ({
        id: `it:${r.collectionId}`,
        source: "itunes",
        title: r.collectionName || r.trackName || "",
        author: r.artistName || "",
        artwork: r.artworkUrl600 || r.artworkUrl100 || "",
        feedUrl: r.feedUrl,
        website: r.collectionViewUrl || "",
      }));
  }

  async function loadTrending() {
    const grid = $("#pod-grid");
    grid.innerHTML = `<p class="pod-note">${t("loading")}</p>`;
    try {
      const res = await fetch(`${API_BASE}/trending?lang=${catalogLang}&limit=20`);
      if (!res.ok) throw Error("worker");
      const data = await res.json();
      if (!Array.isArray(data.shows) || !data.shows.length) throw Error("empty");
      renderShows(data.shows);
    } catch {
      const fallback = { ro: "podcast romania", it: "podcast italia", en: "technology science stories" }[catalogLang];
      renderShows(await directItunes(fallback, catalogLang).catch(() => []));
    }
  }

  async function searchShows(q) {
    const grid = $("#pod-grid");
    grid.innerHTML = `<p class="pod-note">${t("loading")}</p>`;
    try {
      const res = await fetch(`${API_BASE}/search?q=${encodeURIComponent(q)}&lang=${catalogLang}&limit=24`);
      if (!res.ok) throw Error("worker");
      const data = await res.json();
      if (!Array.isArray(data.shows) || !data.shows.length) throw Error("empty");
      renderShows(data.shows);
    } catch {
      renderShows(await directItunes(q, catalogLang).catch(() => []));
    }
  }

  function renderShows(shows) {
    const grid = $("#pod-grid");
    grid.replaceChildren();
    if (!shows.length) {
      grid.innerHTML = `<p class="pod-note">${view === "subs" ? t("emptySubs") : t("empty")}</p>`;
      return;
    }
    for (const s of shows) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "pod-card";
      const img = document.createElement("img");
      img.loading = "lazy";
      img.alt = "";
      img.src = s.artwork || "./sapira.svg";
      img.onerror = () => { img.src = "./sapira.svg"; };
      const h3 = document.createElement("h3");
      h3.textContent = s.title;
      const p = document.createElement("p");
      p.textContent = s.author || "";
      card.append(img, h3, p);
      card.addEventListener("click", () => openShow(s));
      grid.append(card);
    }
  }

  function setView(next) {
    view = next;
    dialog.dataset.view = next;
    for (const b of dialog.querySelectorAll("[data-pview]")) {
      b.setAttribute("aria-pressed", String(b.dataset.pview === next));
    }
    $("#pod-bar").hidden = next === "show";
    $("#pod-grid").hidden = next === "show";
    $("#pod-show").hidden = next !== "show";
    if (next === "subs") renderShows(getSubs());
    else if (next === "discover") loadTrending();
  }

  async function openShow(show) {
    currentShow = show;
    setView("show");
    $("#pod-show-title").textContent = show.title || "Podcast";
    $("#pod-show-author").textContent = show.author || "";
    $("#pod-show-art").src = show.artwork || "./sapira.svg";
    $("#pod-show-desc").textContent = show.description || "";
    $("#pod-rss").href = show.feedUrl;
    const site = $("#pod-site");
    if (show.website) { site.href = show.website; site.hidden = false; } else site.hidden = true;
    syncSubBtn();

    const list = $("#pod-episodes");
    const status = $("#pod-show-status");
    list.replaceChildren();
    status.textContent = t("loadingFeed");
    status.hidden = false;

    try {
      const res = await fetch(`${API_BASE}/feed?url=${encodeURIComponent(show.feedUrl)}`);
      if (!res.ok) throw Error("feed");
      const feed = await res.json();
      if (!Array.isArray(feed.episodes) || !feed.episodes.length) throw Error("empty");
      currentShow = { ...show, title: feed.title || show.title, author: feed.author || show.author, artwork: feed.artwork || show.artwork, website: feed.website || show.website, description: feed.description || show.description };
      $("#pod-show-title").textContent = currentShow.title;
      $("#pod-show-author").textContent = currentShow.author;
      if (currentShow.artwork) $("#pod-show-art").src = currentShow.artwork;
      $("#pod-show-desc").textContent = currentShow.description;
      if (currentShow.website) { site.href = currentShow.website; site.hidden = false; }
      status.hidden = true;

      for (const ep of feed.episodes) {
        const li = document.createElement("li");
        li.className = "pod-ep";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "pod-ep-play";
        btn.textContent = "▶";
        btn.setAttribute("aria-label", `${t("play")}: ${ep.title}`);
        btn.addEventListener("click", () => {
          core.addStream(ep.audioUrl, ep.title, {
            source: "podcast",
            title: ep.title,
            artist: currentShow.title,
            image: ep.image || currentShow.artwork || "",
            duration: ep.duration || 0,
            website: ep.link || currentShow.website || "",
          });
          dialog.close();
        });
        const body = document.createElement("div");
        const h4 = document.createElement("h4");
        h4.textContent = ep.title;
        const meta = document.createElement("small");
        const parts = [];
        if (ep.pubDate) { const d = new Date(ep.pubDate); if (!Number.isNaN(d.getTime())) parts.push(d.toLocaleDateString(lang())); }
        if (ep.duration > 0) parts.push(fmtTime(ep.duration));
        meta.textContent = parts.join(" · ");
        const desc = document.createElement("p");
        desc.textContent = ep.description || "";
        body.append(h4, meta, desc);
        li.append(btn, body);
        list.append(li);
      }
    } catch {
      status.textContent = t("feedErr");
      status.hidden = false;
    }
  }

  function openDialog() {
    dialog.dataset.view = view;
    translate();
    if (!dialog.open) dialog.showModal();
    if (!loadedOnce) {
      loadedOnce = true;
      loadTrending();
    }
  }

  // Events
  $("#pod-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  for (const b of dialog.querySelectorAll("[data-pview]")) {
    b.addEventListener("click", () => setView(b.dataset.pview));
  }
  for (const b of dialog.querySelectorAll("[data-plang]")) {
    b.addEventListener("click", () => {
      catalogLang = b.dataset.plang;
      translate();
      if (view === "discover") loadTrending();
    });
  }
  $("#pod-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("#pod-q").value.trim();
    if (q) searchShows(q);
    else loadTrending();
  });
  $("#pod-back").addEventListener("click", () => setView("discover"));
  $("#pod-sub-btn").addEventListener("click", () => {
    if (!currentShow) return;
    const subs = getSubs();
    const i = subs.findIndex((s) => s.feedUrl === currentShow.feedUrl);
    if (i >= 0) subs.splice(i, 1);
    else subs.unshift(currentShow);
    setSubs(subs);
    $("#pod-sub-n").textContent = String(subs.length);
    syncSubBtn();
  });
  $("#pod-add-rss").addEventListener("click", () => {
    const raw = prompt(t("rssPrompt"));
    if (!raw || !raw.trim().startsWith("https://")) return;
    const feedUrl = raw.trim();
    openShow({ id: `rss:${feedUrl}`, source: "rss", title: feedUrl, author: "", artwork: "", feedUrl, website: "" });
  });
  $("#pod-exp-opml").addEventListener("click", () => {
    const subs = getSubs();
    const outlines = subs.map((s) => `      <outline type="rss" text="${s.title.replace(/"/g, "&quot;")}" xmlUrl="${s.feedUrl.replace(/"/g, "&quot;")}" />`).join("\n");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>Sapira Podcast</title></head>\n  <body>\n    <outline text="Subscriptions">\n${outlines}\n    </outline>\n  </body>\n</opml>\n`;
    const u = URL.createObjectURL(new Blob([xml], { type: "text/x-opml" }));
    const a = document.createElement("a");
    a.href = u; a.download = `sapira-podcasts-${new Date().toISOString().slice(0, 10)}.opml`; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  });
  $("#pod-imp-opml").addEventListener("click", () => $("#pod-opml-input").click());
  $("#pod-opml-input").addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const doc = new DOMParser().parseFromString(await f.text(), "text/xml");
    const subs = getSubs();
    for (const node of doc.querySelectorAll("outline[xmlUrl]")) {
      const feedUrl = node.getAttribute("xmlUrl") || "";
      if (!feedUrl.startsWith("https://") || subs.some((s) => s.feedUrl === feedUrl)) continue;
      subs.push({ id: `rss:${feedUrl}`, source: "rss", title: node.getAttribute("text") || feedUrl, author: "", artwork: "", feedUrl, website: node.getAttribute("htmlUrl") || "" });
    }
    setSubs(subs);
    $("#pod-sub-n").textContent = String(subs.length);
    if (view === "subs") renderShows(subs);
  });

  document.addEventListener("sapira:lang", () => { translate(); });
  document.getElementById("s-podcast")?.addEventListener("click", openDialog);
  if (new URLSearchParams(location.search).get("podcast") === "1") openDialog();
  window.__sapiraPodcast = { open: openDialog };
})();
