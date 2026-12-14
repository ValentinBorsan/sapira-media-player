/* Sapira Podcast — Open RSS player powered by Podcast Index + Apple iTunes */
const API_BASE = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ? `${location.origin}/_dev-podcast`
  : 'https://podcast.sapiraplayer.com';

const SUBS_KEY = 'sapira.podcast.subs.v1';
const POS_KEY = 'sapira.podcast.positions.v1';
const LANG_KEY = 'sapira.podcast.lang.v1';
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const SLEEPS = [0, 15, 30, 60];

const COPY = {
  en: {
    discover: 'Discover', library: 'Subscriptions', webPlayer: 'Web Player',
    heading: 'Listen without walls.',
    subtitle: 'Open RSS podcasts in English, Romanian, and Italian. Direct from creators — no account, no tracking.',
    searchPh: 'Search podcasts (Podcast Index + iTunes)…', searchBtn: 'Search',
    addRss: '+ Add RSS', importOpml: 'Import OPML', exportOpml: 'Export OPML',
    contentLang: 'Catalog language:', trending: 'Trending podcasts', searchResults: 'Search results',
    clearSearch: 'Back to trending', yourSubs: 'Your subscriptions',
    emptySubs: 'No subscriptions yet. Open any podcast and click Subscribe, or import an OPML file.',
    subscribe: 'Subscribe', subscribed: 'Subscribed ✓', officialSite: 'Official site ↗', rssFeed: 'RSS ↗',
    addRssTitle: 'Add RSS feed', addRssDesc: 'Paste any public HTTPS podcast RSS feed URL to open and subscribe directly.',
    openFeed: 'Open feed', loading: 'Loading…', loadingFeed: 'Loading episodes from RSS…',
    noResults: 'No podcasts found.', feedError: 'Could not load this RSS feed.',
    workerHint: 'Deploy podcast.sapiraplayer.com worker to parse RSS feeds.',
    sourcePi: 'Podcast Index', sourceIt: 'iTunes', sourceRss: 'RSS',
    resumeAt: 'Resume', sleepOff: '☾', sleepMin: 'm',
  },
  it: {
    discover: 'Esplora', library: 'Iscrizioni', webPlayer: 'Web Player',
    heading: 'Ascolta senza limiti.',
    subtitle: 'Podcast RSS aperti in italiano, romeno e inglese. Direttamente dai creator — nessun account, nessun tracciamento.',
    searchPh: 'Cerca podcast (Podcast Index + iTunes)…', searchBtn: 'Cerca',
    addRss: '+ Aggiungi RSS', importOpml: 'Importa OPML', exportOpml: 'Esporta OPML',
    contentLang: 'Lingua catalogo:', trending: 'Podcast di tendenza', searchResults: 'Risultati di ricerca',
    clearSearch: 'Torna alle tendenze', yourSubs: 'Le tue iscrizioni',
    emptySubs: 'Nessuna iscrizione. Apri un podcast e clicca Iscriviti, oppure importa un file OPML.',
    subscribe: 'Iscriviti', subscribed: 'Iscritto ✓', officialSite: 'Sito ufficiale ↗', rssFeed: 'RSS ↗',
    addRssTitle: 'Aggiungi feed RSS', addRssDesc: 'Incolla un URL RSS HTTPS pubblico di un podcast per aprirlo e iscriverti.',
    openFeed: 'Apri feed', loading: 'Caricamento…', loadingFeed: 'Caricamento episodi dal feed RSS…',
    noResults: 'Nessun podcast trovato.', feedError: 'Impossibile caricare questo feed RSS.',
    workerHint: 'Pubblica il worker podcast.sapiraplayer.com per leggere i feed RSS.',
    sourcePi: 'Podcast Index', sourceIt: 'iTunes', sourceRss: 'RSS',
    resumeAt: 'Riprendi', sleepOff: '☾', sleepMin: 'm',
  },
  ro: {
    discover: 'Explorează', library: 'Abonamente', webPlayer: 'Player Web',
    heading: 'Ascultă fără bariere.',
    subtitle: 'Podcasturi RSS deschise în română, italiană și engleză. Direct de la creatori — fără cont, fără tracking.',
    searchPh: 'Caută podcasturi (Podcast Index + iTunes)…', searchBtn: 'Caută',
    addRss: '+ Adaugă RSS', importOpml: 'Importă OPML', exportOpml: 'Exportă OPML',
    contentLang: 'Limbă catalog:', trending: 'Podcasturi populare', searchResults: 'Rezultate căutare',
    clearSearch: 'Înapoi la populare', yourSubs: 'Abonamentele tale',
    emptySubs: 'Nu ai încă abonamente. Deschide orice podcast și apasă Abonează-te sau importă un fișier OPML.',
    subscribe: 'Abonează-te', subscribed: 'Abonat ✓', officialSite: 'Site oficial ↗', rssFeed: 'RSS ↗',
    addRssTitle: 'Adaugă feed RSS', addRssDesc: 'Lipește adresa HTTPS a unui feed RSS public de podcast pentru a-l deschide direct.',
    openFeed: 'Deschide feed', loading: 'Se încarcă…', loadingFeed: 'Se încarcă episoadele din RSS…',
    noResults: 'Nu s-au găsit podcasturi.', feedError: 'Nu am putut încărca acest feed RSS.',
    workerHint: 'Publică worker-ul podcast.sapiraplayer.com pentru citirea feed-urilor RSS.',
    sourcePi: 'Podcast Index', sourceIt: 'iTunes', sourceRss: 'RSS',
    resumeAt: 'Continuă', sleepOff: '☾', sleepMin: 'm',
  },
};

const $ = (id) => document.getElementById(id);
let uiLang = detectLang();
let catalogLang = uiLang;
let activeView = 'discover';
let currentShow = null;
let currentEp = null;
let speedIdx = 1;
let sleepIdx = 0;
let sleepTimer = null;

function detectLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (COPY[saved]) return saved;
  } catch {}
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return COPY[nav] ? nav : 'en';
}

const t = (k) => COPY[uiLang]?.[k] ?? COPY.en[k] ?? k;

function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function saveJson(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

function getSubs() { return loadJson(SUBS_KEY, []); }
function setSubs(list) { saveJson(SUBS_KEY, list); updateSubCount(); }
function getPositions() { return loadJson(POS_KEY, {}); }
function savePosition(guid, sec) {
  if (!guid || !Number.isFinite(sec)) return;
  const map = getPositions();
  map[guid] = Math.floor(sec);
  const keys = Object.keys(map);
  if (keys.length > 200) delete map[keys[0]];
  saveJson(POS_KEY, map);
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    : `${m}:${String(r).padStart(2, '0')}`;
}

function applyI18n() {
  document.documentElement.lang = uiLang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-ph]')) el.placeholder = t(el.dataset.i18nPh);
  for (const btn of document.querySelectorAll('[data-lang]')) {
    btn.setAttribute('aria-current', String(btn.dataset.lang === uiLang));
  }
  for (const btn of document.querySelectorAll('[data-catalog-lang]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.catalogLang === catalogLang));
  }
  updateSubCount();
}

function updateSubCount() {
  $('sub-count').textContent = String(getSubs().length);
}

// Direct Apple iTunes fallback if podcast.sapiraplayer.com Worker is not deployed yet
async function directItunesFallback(term, lang) {
  const country = { ro: 'RO', it: 'IT', en: 'US' }[lang] || 'US';
  const url = `https://itunes.apple.com/search?media=podcast&entity=podcast&country=${country}&limit=18&term=${encodeURIComponent(term)}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results || [])
    .filter((r) => r.feedUrl && r.feedUrl.startsWith('https://'))
    .map((r) => ({
      id: `it:${r.collectionId}`,
      source: 'itunes',
      title: r.collectionName || r.trackName || '',
      author: r.artistName || '',
      artwork: r.artworkUrl600 || r.artworkUrl100 || '',
      feedUrl: r.feedUrl,
      website: r.collectionViewUrl || '',
    }));
}

async function fetchTrending() {
  const grid = $('shows-grid');
  $('results-heading').textContent = t('trending');
  $('btn-clear-search').hidden = true;
  grid.innerHTML = `<p class="empty-note">${t('loading')}</p>`;
  try {
    const res = await fetch(`${API_BASE}/trending?lang=${catalogLang}&limit=20`);
    if (!res.ok) throw new Error('worker');
    const data = await res.json();
    if (!Array.isArray(data.shows) || !data.shows.length) throw new Error('empty');
    const badges = [data.providers?.podcastIndex ? 'Podcast Index' : null, data.providers?.itunes ? 'iTunes' : null].filter(Boolean);
    $('provider-status').textContent = badges.length ? `● ${badges.join(' + ')}` : '';
    renderShows(grid, data.shows);
  } catch {
    $('provider-status').textContent = '● iTunes (direct)';
    const fallbackTerm = { ro: 'podcast romania', it: 'podcast italia', en: 'technology science stories' }[catalogLang];
    const shows = await directItunesFallback(fallbackTerm, catalogLang).catch(() => []);
    renderShows(grid, shows);
  }
}

async function runSearch(query) {
  const grid = $('shows-grid');
  $('results-heading').textContent = `${t('searchResults')}: "${query}"`;
  $('btn-clear-search').hidden = false;
  grid.innerHTML = `<p class="empty-note">${t('loading')}</p>`;
  try {
    const res = await fetch(`${API_BASE}/search?q=${encodeURIComponent(query)}&lang=${catalogLang}&limit=24`);
    if (!res.ok) throw new Error('worker');
    const data = await res.json();
    if (!Array.isArray(data.shows) || !data.shows.length) throw new Error('empty');
    const badges = [data.providers?.podcastIndex ? 'Podcast Index' : null, data.providers?.itunes ? 'iTunes' : null].filter(Boolean);
    $('provider-status').textContent = badges.length ? `● ${badges.join(' + ')}` : '';
    renderShows(grid, data.shows);
  } catch {
    $('provider-status').textContent = '● iTunes (direct)';
    const shows = await directItunesFallback(query, catalogLang).catch(() => []);
    renderShows(grid, shows);
  }
}

function renderShows(container, shows) {
  container.replaceChildren();
  if (!shows.length) {
    const p = document.createElement('p');
    p.className = 'empty-note';
    p.textContent = t('noResults');
    container.append(p);
    return;
  }
  for (const show of shows) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'show-card';
    const img = document.createElement('img');
    img.className = 'show-art';
    img.loading = 'lazy';
    img.alt = '';
    img.src = show.artwork || '/assets/prism.svg';
    img.onerror = () => { img.src = '/assets/prism.svg'; };
    const h3 = document.createElement('h3');
    h3.textContent = show.title;
    const author = document.createElement('p');
    author.textContent = show.author || '';
    const src = document.createElement('span');
    src.className = 'show-src';
    src.textContent = show.source === 'podcastindex' ? t('sourcePi') : show.source === 'itunes' ? t('sourceIt') : t('sourceRss');
    btn.append(img, h3, author, src);
    btn.addEventListener('click', () => openShow(show));
    container.append(btn);
  }
}

function renderLibrary() {
  const subs = getSubs();
  $('library-empty').hidden = subs.length > 0;
  renderShows($('library-grid'), subs);
}

function syncSubButton() {
  if (!currentShow) return;
  const isSub = getSubs().some((s) => s.feedUrl === currentShow.feedUrl);
  $('dlg-sub').textContent = isSub ? t('subscribed') : t('subscribe');
}

async function openShow(show) {
  currentShow = show;
  const dlg = $('show-dialog');
  $('dlg-title').textContent = show.title || 'Podcast';
  $('dlg-author').textContent = show.author || '';
  $('dlg-art').src = show.artwork || '/assets/prism.svg';
  $('dlg-desc').textContent = show.description || '';
  $('dlg-rss').href = show.feedUrl;
  const site = $('dlg-website');
  if (show.website) { site.href = show.website; site.hidden = false; } else { site.hidden = true; }
  syncSubButton();
  $('dlg-episodes').replaceChildren();
  const status = $('dlg-status');
  status.textContent = t('loadingFeed');
  status.hidden = false;
  if (!dlg.open) dlg.showModal();

  try {
    const res = await fetch(`${API_BASE}/feed?url=${encodeURIComponent(show.feedUrl)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const feed = await res.json();
    if (!Array.isArray(feed.episodes)) throw new Error('empty');
    currentShow = { ...show, title: feed.title || show.title, author: feed.author || show.author, artwork: feed.artwork || show.artwork, website: feed.website || show.website, description: feed.description || show.description };
    $('dlg-title').textContent = currentShow.title;
    $('dlg-author').textContent = currentShow.author;
    if (currentShow.artwork) $('dlg-art').src = currentShow.artwork;
    $('dlg-desc').textContent = currentShow.description;
    if (currentShow.website) { site.href = currentShow.website; site.hidden = false; }
    status.hidden = true;
    renderEpisodes(feed.episodes, currentShow);
  } catch {
    status.textContent = `${t('feedError')} (${t('workerHint')})`;
    status.hidden = false;
  }
}

function renderEpisodes(episodes, show) {
  const list = $('dlg-episodes');
  list.replaceChildren();
  const positions = getPositions();
  for (const ep of episodes) {
    const li = document.createElement('li');
    li.className = 'ep-row';
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'ep-play';
    play.textContent = '▶';
    play.setAttribute('aria-label', ep.title);
    play.addEventListener('click', () => playEpisode(ep, show));

    const body = document.createElement('div');
    body.className = 'ep-body';
    const h4 = document.createElement('h4');
    h4.textContent = ep.title;
    const meta = document.createElement('div');
    meta.className = 'ep-meta';
    const parts = [];
    if (ep.pubDate) {
      const d = new Date(ep.pubDate);
      if (!Number.isNaN(d.getTime())) parts.push(d.toLocaleDateString(uiLang));
    }
    if (ep.duration > 0) parts.push(fmtTime(ep.duration));
    if (positions[ep.guid] > 10) parts.push(`${t('resumeAt')} ${fmtTime(positions[ep.guid])}`);
    meta.textContent = parts.join(' · ');

    const desc = document.createElement('p');
    desc.className = 'ep-desc';
    desc.textContent = ep.description || '';
    body.append(h4, meta, desc);
    li.append(play, body);
    list.append(li);
  }
}

function playEpisode(ep, show) {
  currentEp = { ...ep, showTitle: show.title, showArt: ep.image || show.artwork || '/assets/prism.svg' };
  const audio = $('pod-audio');
  $('player-bar').hidden = false;
  $('now-title').textContent = ep.title;
  $('now-show').textContent = show.title;
  $('now-art').src = currentEp.showArt;

  const saved = getPositions()[ep.guid] || 0;
  audio.src = ep.audioUrl;
  audio.playbackRate = SPEEDS[speedIdx];
  if (saved > 5) {
    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && saved < audio.duration - 5) audio.currentTime = saved;
    }, { once: true });
  }
  audio.play().catch(() => {});
}

// OPML Import & Export
function exportOpml() {
  const subs = getSubs();
  const outlines = subs.map((s) => `      <outline type="rss" text="${s.title.replace(/"/g, '&quot;')}" xmlUrl="${s.feedUrl.replace(/"/g, '&quot;')}" />`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>Sapira Podcast Subscriptions</title></head>\n  <body>\n    <outline text="Subscriptions">\n${outlines}\n    </outline>\n  </body>\n</opml>\n`;
  const url = URL.createObjectURL(new Blob([xml], { type: 'text/x-opml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `sapira-podcasts-${new Date().toISOString().slice(0, 10)}.opml`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function importOpml(file) {
  const text = await file.text();
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  const outlines = [...doc.querySelectorAll('outline[xmlUrl]')];
  const subs = getSubs();
  let added = 0;
  for (const node of outlines) {
    const feedUrl = node.getAttribute('xmlUrl') || '';
    if (!feedUrl.startsWith('https://') || subs.some((s) => s.feedUrl === feedUrl)) continue;
    subs.push({
      id: `rss:${feedUrl}`,
      source: 'rss',
      title: node.getAttribute('text') || node.getAttribute('title') || feedUrl,
      author: '',
      artwork: '',
      feedUrl,
      website: node.getAttribute('htmlUrl') || '',
    });
    added++;
  }
  if (added) {
    setSubs(subs);
    if (activeView === 'library') renderLibrary();
  }
}

// Wire events
function init() {
  applyI18n();
  fetchTrending();

  for (const btn of document.querySelectorAll('[data-lang]')) {
    btn.addEventListener('click', () => {
      uiLang = btn.dataset.lang;
      try { localStorage.setItem(LANG_KEY, uiLang); } catch {}
      applyI18n();
      if (activeView === 'library') renderLibrary();
    });
  }

  for (const btn of document.querySelectorAll('[data-catalog-lang]')) {
    btn.addEventListener('click', () => {
      catalogLang = btn.dataset.catalogLang;
      applyI18n();
      fetchTrending();
    });
  }

  for (const btn of document.querySelectorAll('[data-view]')) {
    btn.addEventListener('click', () => {
      activeView = btn.dataset.view;
      for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === activeView));
      $('view-discover').hidden = activeView !== 'discover';
      $('view-library').hidden = activeView !== 'library';
      if (activeView === 'library') renderLibrary();
    });
  }

  $('search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('search-input').value.trim();
    if (q) runSearch(q);
  });
  $('btn-clear-search').addEventListener('click', () => {
    $('search-input').value = '';
    fetchTrending();
  });

  $('dlg-close').addEventListener('click', () => $('show-dialog').close());
  $('show-dialog').addEventListener('click', (e) => { if (e.target === $('show-dialog')) $('show-dialog').close(); });
  $('dlg-sub').addEventListener('click', () => {
    if (!currentShow) return;
    const subs = getSubs();
    const idx = subs.findIndex((s) => s.feedUrl === currentShow.feedUrl);
    if (idx >= 0) subs.splice(idx, 1);
    else subs.unshift(currentShow);
    setSubs(subs);
    syncSubButton();
    if (activeView === 'library') renderLibrary();
  });

  $('btn-add-rss').addEventListener('click', () => $('rss-dialog').showModal());
  $('rss-close').addEventListener('click', () => $('rss-dialog').close());
  $('rss-dialog').addEventListener('click', (e) => { if (e.target === $('rss-dialog')) $('rss-dialog').close(); });
  $('rss-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = $('rss-url').value.trim();
    if (!url.startsWith('https://')) return;
    $('rss-dialog').close();
    $('rss-url').value = '';
    openShow({ id: `rss:${url}`, source: 'rss', title: url, author: '', artwork: '', feedUrl: url, website: '' });
  });

  $('btn-export-opml').addEventListener('click', exportOpml);
  $('btn-import-opml').addEventListener('click', () => $('opml-file').click());
  $('opml-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) importOpml(file);
  });

  const audio = $('pod-audio');
  const playBtn = $('btn-play');
  const seek = $('seek');
  playBtn.addEventListener('click', () => { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); });
  $('btn-back').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
  $('btn-fwd').addEventListener('click', () => { audio.currentTime = Math.min(audio.duration || audio.currentTime + 30, audio.currentTime + 30); });
  $('btn-speed').addEventListener('click', () => {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    audio.playbackRate = SPEEDS[speedIdx];
    $('btn-speed').textContent = `${SPEEDS[speedIdx]}×`;
  });
  $('btn-sleep').addEventListener('click', () => {
    clearTimeout(sleepTimer);
    sleepIdx = (sleepIdx + 1) % SLEEPS.length;
    const mins = SLEEPS[sleepIdx];
    $('btn-sleep').textContent = mins ? `${mins}${t('sleepMin')}` : t('sleepOff');
    if (mins) sleepTimer = setTimeout(() => { audio.pause(); sleepIdx = 0; $('btn-sleep').textContent = t('sleepOff'); }, mins * 60000);
  });
  audio.addEventListener('play', () => { playBtn.textContent = 'Ⅱ'; });
  audio.addEventListener('pause', () => { playBtn.textContent = '▶'; if (currentEp) savePosition(currentEp.guid, audio.currentTime); });
  audio.addEventListener('timeupdate', () => {
    $('time-cur').textContent = fmtTime(audio.currentTime);
    $('time-dur').textContent = fmtTime(audio.duration);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      seek.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    }
    if (currentEp && Math.floor(audio.currentTime) % 10 === 0) savePosition(currentEp.guid, audio.currentTime);
  });
  seek.addEventListener('input', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
    }
  });
}

init();
