// Sapira Creative — Public Editorial Gallery, Lightbox & Sticky Audio Player
(() => {
  'use strict';

  const API_URL = 'https://api.sapiraplayer.com/api/v1/creative/catalog';
  const SUBMIT_URL = 'https://api.sapiraplayer.com/api/v1/creative/submit';
  const lang = (document.documentElement.lang || 'ro').slice(0, 2).toLowerCase();

  const COPY = {
    ro: {
      startGallery: 'Pornește galeria',
      photosWord: 'fotografii',
      tracksWord: 'piese',
      recentPhotos: 'Fotografii recente',
      indieMusic: 'Muzică independentă',
      allPhotos: 'Toate fotografiile',
      allTracks: 'Toată muzica independentă',
      artistsTitle: 'Artiști & Autori',
      emptyPhotos: 'Prima selecție de fotografii este în pregătire. Trimite-ne lucrările tale prin „Participă”.',
      emptyTracks: 'Primele piese independente sunt în pregătire. Trimite-ne muzica ta prin „Participă”.',
      emptyArtists: 'Profilurile autorilor vor apărea pe măsură ce publicăm lucrările lor.',
      noTrack: 'Alege o melodie din librăria ta',
      noTrackSub: 'Ascultă local în timp ce explorezi galeria',
      pickLocal: 'Alege o melodie locală',
      openWebPlayer: 'Deschide Sapira Web Player ↗',
      localLibrary: 'Librăria ta locală',
      play: 'Redă',
      pause: 'Pauză',
      portfolio: 'Portofoliu ↗',
      slideshowOn: 'Slideshow activ',
      slideshowOff: 'Slideshow',
    },
    en: {
      startGallery: 'Start gallery',
      photosWord: 'photos',
      tracksWord: 'tracks',
      recentPhotos: 'Recent photography',
      indieMusic: 'Independent music',
      allPhotos: 'All photography',
      allTracks: 'All independent music',
      artistsTitle: 'Artists & Authors',
      emptyPhotos: 'Our first curated photography showcase is coming soon. Submit your work via Participate.',
      emptyTracks: 'Our first independent music showcase is coming soon. Submit your tracks via Participate.',
      emptyArtists: 'Author profiles will appear as works are published.',
      noTrack: 'Pick a song from your library',
      noTrackSub: 'Listen locally while browsing the gallery',
      pickLocal: 'Pick local song',
      openWebPlayer: 'Open Sapira Web Player ↗',
      localLibrary: 'Your local library',
      play: 'Play',
      pause: 'Pause',
      portfolio: 'Portfolio ↗',
      slideshowOn: 'Slideshow on',
      slideshowOff: 'Slideshow',
    },
    it: {
      startGallery: 'Avvia galleria',
      photosWord: 'fotografie',
      tracksWord: 'brani',
      recentPhotos: 'Fotografie recenti',
      indieMusic: 'Musica indipendente',
      allPhotos: 'Tutte le fotografie',
      allTracks: 'Tutta la musica indipendente',
      artistsTitle: 'Artisti e Autori',
      emptyPhotos: 'La prima selezione fotografica è in preparazione. Invia i tuoi scatti tramite Partecipa.',
      emptyTracks: 'I primi brani indipendenti sono in preparazione. Invia la tua musica tramite Partecipa.',
      emptyArtists: 'I profili degli autori appariranno man mano che pubblichiamo le opere.',
      noTrack: 'Scegli un brano dalla tua libreria',
      noTrackSub: 'Ascolta in locale mentre esplori la galleria',
      pickLocal: 'Scegli brano locale',
      openWebPlayer: 'Apri Sapira Web Player ↗',
      localLibrary: 'La tua libreria locale',
      play: 'Riproduci',
      pause: 'Pausa',
      portfolio: 'Portfolio ↗',
      slideshowOn: 'Slideshow attivo',
      slideshowOff: 'Slideshow',
    },
  };
  const T = COPY[lang] || COPY.en;
  const $ = (id) => document.getElementById(id);

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  const pick = (obj, field, fallback = '') => {
    if (!obj) return fallback;
    const loc = obj.i18n?.[lang]?.[field];
    if (typeof loc === 'string' && loc.trim()) return loc.trim();
    return obj[field] || fallback;
  };

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  let data = null;
  let activeTab = 'featured';
  let heroList = [];
  let heroIdx = 0;

  // Audio player state (indie catalog OR local user library)
  const audio = new Audio();
  audio.preload = 'metadata';
  let trackQueue = [];
  let trackIdx = -1;
  let localObjectUrls = [];

  // Lightbox / Slideshow state
  let lbList = [];
  let lbIdx = 0;
  let slideshowTimer = 0;

  function renderHero() {
    if (!data) return;
    const f = data.featured || {};
    const hero = heroList[heroIdx] || f.heroPhoto || data.photos[0] || null;
    const defaultEyebrow = lang === 'en' ? 'COLLECTION OF THE MONTH' : lang === 'it' ? 'COLLEZIONE DEL MESE' : 'COLECȚIA LUNII';
    const rawEyebrow = pick(f, 'eyebrow', defaultEyebrow);
    const localizedEyebrow = (!f.i18n?.[lang]?.eyebrow && rawEyebrow.toUpperCase() === 'COLECȚIA LUNII') ? defaultEyebrow : rawEyebrow;
    $('cr-hero-eyebrow').textContent = localizedEyebrow;
    $('cr-hero-title').textContent = pick(f, 'title', hero ? pick(hero, 'title') : 'Sapira Creative');
    const pCount = (f.photoIds?.length || data.photos.length);
    const tCount = (f.trackIds?.length || data.tracks.length);
    const countParts = [];
    if (pCount > 0) countParts.push(`${pCount} ${T.photosWord}`);
    if (tCount > 0) countParts.push(`${tCount} ${T.tracksWord}`);
    const sub = pick(f, 'subtitle');
    $('cr-hero-meta').textContent = sub;
    $('cr-hero-meta').hidden = !sub;
    const countsEl = $('cr-hero-counts');
    if (countsEl) {
      countsEl.textContent = countParts.join(' · ');
      countsEl.hidden = !countParts.length;
    }

    const img = $('cr-hero-img');
    if (hero?.imageUrl) {
      img.src = hero.imageUrl;
      img.alt = pick(hero, 'title');
      img.hidden = false;
      const creditName = $('cr-hero-credit-name');
      if (creditName) creditName.textContent = hero.artistName;
      $('cr-hero-credit').hidden = false;
    } else {
      img.hidden = true;
      $('cr-hero-credit').hidden = true;
    }
    const multi = heroList.length > 1;
    $('cr-hero-prev').hidden = !multi;
    $('cr-hero-next').hidden = !multi;
  }

  function buildPhotoCard(photo, list, index) {
    const card = el('article', 'cr-photo-card');
    card.tabIndex = 0;
    const frame = el('div', 'cr-photo-frame');
    const img = document.createElement('img');
    const pTitle = pick(photo, 'title');
    img.src = photo.thumbUrl || photo.imageUrl;
    img.alt = `${pTitle} — ${photo.artistName}`;
    img.loading = 'lazy';
    frame.append(img);
    card.append(frame, el('div', 'cr-photo-title', pTitle), el('div', 'cr-photo-author', photo.artistName));
    const open = () => openLightbox(list, index, false);
    card.onclick = open;
    card.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    return card;
  }

  function buildTrackRow(track, list, index) {
    const current = trackQueue[trackIdx];
    const isPlaying = current && current.id === track.id && !audio.paused;
    const row = el('div', `cr-track-row${current && current.id === track.id ? ' is-playing' : ''}`);

    let cover;
    if (track.coverUrl) {
      cover = document.createElement('img');
      cover.className = 'cr-track-cover';
      cover.src = track.coverUrl;
      cover.alt = track.title;
      cover.loading = 'lazy';
    } else {
      cover = el('div', 'cr-track-cover', '♪');
    }

    const tTitle = pick(track, 'title');
    const info = el('div', 'cr-track-info');
    info.append(el('div', 'cr-track-title', tTitle), el('div', 'cr-track-artist', track.artistName));

    const dur = el('span', 'cr-track-dur', fmtTime(track.durationSec));
    const btn = el('button', 'cr-track-play', isPlaying ? '❚❚' : '▶');
    btn.type = 'button';
    btn.setAttribute('aria-label', `${isPlaying ? T.pause : T.play}: ${tTitle}`);

    const trigger = () => {
      if (current && current.id === track.id) {
        togglePlay();
      } else {
        trackQueue = list.slice();
        playTrackAt(index);
      }
    };
    row.onclick = trigger;
    row.append(cover, info, dur, btn);
    return row;
  }

  function buildEmptyInvite(text, isMusic = false) {
    const box = el('div', 'cr-empty');
    box.append(el('span', '', text));
    const actions = el('div', 'cr-empty-actions');
    if (isMusic) {
      const pickBtn = el('button', 'cr-cta-primary', `♪ ${T.pickLocal}`);
      pickBtn.type = 'button';
      pickBtn.onclick = () => $('cr-local-audio')?.click();
      const webLink = el('a', 'cr-pill-outline cr-no-ul', T.openWebPlayer);
      webLink.href = '/player/';
      webLink.target = '_blank';
      webLink.rel = 'noopener';
      actions.append(pickBtn, webLink);
    }
    const partBtn = el('button', 'cr-pill-outline', $('cr-participate')?.textContent || 'Participate ↗');
    partBtn.type = 'button';
    partBtn.onclick = () => $('cr-submit-dialog')?.showModal();
    actions.append(partBtn);
    box.append(actions);
    return box;
  }

  function renderView() {
    if (!data) return;
    for (const b of document.querySelectorAll('.cr-nav button[data-tab]')) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === activeTab));
    }
    $('cr-view-featured').hidden = activeTab !== 'featured';
    $('cr-view-photos').hidden = activeTab !== 'photos';
    $('cr-view-music').hidden = activeTab !== 'music';
    $('cr-view-artists').hidden = activeTab !== 'artists';

    // Featured split
    const recPhotos = $('cr-recent-photos');
    recPhotos.replaceChildren();
    const topPhotos = data.photos.slice(0, 6);
    if (!topPhotos.length) recPhotos.append(buildEmptyInvite(T.emptyPhotos, false));
    else topPhotos.forEach((p, i) => recPhotos.append(buildPhotoCard(p, data.photos, i)));

    const recTracks = $('cr-recent-tracks');
    recTracks.replaceChildren();
    const topTracks = data.tracks.slice(0, 6);
    if (!topTracks.length) recTracks.append(buildEmptyInvite(T.emptyTracks, true));
    else topTracks.forEach((t, i) => recTracks.append(buildTrackRow(t, data.tracks, i)));

    // All Photos
    const allPhotos = $('cr-all-photos');
    allPhotos.replaceChildren();
    if (!data.photos.length) allPhotos.append(buildEmptyInvite(T.emptyPhotos, false));
    else data.photos.forEach((p, i) => allPhotos.append(buildPhotoCard(p, data.photos, i)));

    // All Tracks
    const allTracks = $('cr-all-tracks');
    allTracks.replaceChildren();
    if (!data.tracks.length) allTracks.append(buildEmptyInvite(T.emptyTracks, true));
    else data.tracks.forEach((t, i) => allTracks.append(buildTrackRow(t, data.tracks, i)));

    // Artists
    const artGrid = $('cr-artists-grid');
    artGrid.replaceChildren();
    if (!data.artists.length) {
      artGrid.append(el('div', 'cr-empty', T.emptyArtists));
    } else {
      for (const a of data.artists) {
        const card = el('article', 'cr-artist-card');
        card.append(el('h3', '', a.name), el('div', 'cr-photo-author', [a.role, pick(a, 'location')].filter(Boolean).join(' · ')));
        const aBio = pick(a, 'bio');
        if (aBio) card.append(el('p', '', aBio));
        const linkUrl = a.website || a.socialUrl;
        if (linkUrl) {
          const link = el('a', '', T.portfolio);
          link.href = linkUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          card.append(link);
        }
        artGrid.append(card);
      }
    }
  }

  // ── Sticky Audio Player ──
  function syncPlayerUI() {
    const tr = trackQueue[trackIdx];
    if (!tr) {
      $('cr-p-title').textContent = T.noTrack;
      $('cr-p-artist').textContent = T.noTrackSub;
      $('cr-p-cover').hidden = true;
      $('cr-p-play').textContent = '▶';
      return;
    }
    $('cr-p-title').textContent = pick(tr, 'title');
    const subParts = [tr.artistName, pick(tr, 'license')].filter(Boolean);
    $('cr-p-artist').textContent = subParts.join(' · ');
    const cov = $('cr-p-cover');
    if (tr.coverUrl) {
      cov.src = tr.coverUrl;
      cov.hidden = false;
    } else {
      cov.hidden = true;
    }
    $('cr-p-play').textContent = audio.paused ? '▶' : '❚❚';
    renderView();
  }

  function loadLocalFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
    if (!files.length) return;
    for (const u of localObjectUrls) URL.revokeObjectURL(u);
    localObjectUrls = [];
    trackQueue = files.map((f, idx) => {
      const objUrl = URL.createObjectURL(f);
      localObjectUrls.push(objUrl);
      return {
        id: `local-${idx}-${f.name}`,
        title: f.name.replace(/\.[^.]+$/, ''),
        artistName: T.localLibrary,
        license: '',
        coverUrl: '',
        audioUrl: objUrl,
        durationSec: 0,
      };
    });
    playTrackAt(0);
  }

  function playTrackAt(idx) {
    if (!trackQueue.length) return;
    trackIdx = (idx + trackQueue.length) % trackQueue.length;
    const tr = trackQueue[trackIdx];
    audio.src = tr.audioUrl;
    audio.play().catch(() => {});
    syncPlayerUI();
  }

  function togglePlay() {
    if (trackIdx < 0 && data?.tracks?.length) {
      trackQueue = data.tracks.slice();
      playTrackAt(0);
      return;
    }
    if (trackIdx < 0) {
      $('cr-local-audio')?.click();
      return;
    }
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
    syncPlayerUI();
  }

  audio.addEventListener('timeupdate', () => {
    const dur = Number.isFinite(audio.duration) ? audio.duration : (trackQueue[trackIdx]?.durationSec || 0);
    $('cr-p-cur').textContent = fmtTime(audio.currentTime);
    $('cr-p-dur').textContent = fmtTime(dur);
    if (dur > 0) $('cr-p-seek').value = String(Math.round((audio.currentTime / dur) * 1000));
  });
  audio.addEventListener('play', syncPlayerUI);
  audio.addEventListener('pause', syncPlayerUI);
  audio.addEventListener('ended', () => playTrackAt(trackIdx + 1));

  $('cr-p-play').onclick = togglePlay;
  $('cr-p-prev').onclick = () => playTrackAt(trackIdx - 1);
  $('cr-p-next').onclick = () => playTrackAt(trackIdx + 1);
  $('cr-p-seek').oninput = (e) => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = (Number(e.target.value) / 1000) * audio.duration;
    }
  };
  $('cr-p-vol').oninput = (e) => { audio.volume = Number(e.target.value); };
  $('cr-p-pick')?.addEventListener('click', () => $('cr-local-audio')?.click());
  $('cr-local-audio')?.addEventListener('change', (e) => {
    loadLocalFiles(e.target.files);
    e.target.value = '';
  });

  // ── Lightbox & Gallery Slideshow ──
  const lb = $('cr-lightbox');

  function stopSlideshow() {
    if (slideshowTimer) {
      clearInterval(slideshowTimer);
      slideshowTimer = 0;
    }
    $('cr-lb-slide').textContent = T.slideshowOff;
  }

  function renderLightbox() {
    const p = lbList[lbIdx];
    if (!p) return;
    const pTitle = pick(p, 'title');
    $('cr-lb-img').src = p.imageUrl;
    $('cr-lb-img').alt = pTitle;
    $('cr-lb-title').textContent = pTitle;
    $('cr-lb-sub').textContent = [p.artistName, p.camera, pick(p, 'license')].filter(Boolean).join(' · ');
    const link = $('cr-lb-link');
    if (p.artistUrl) {
      link.href = p.artistUrl;
      link.hidden = false;
    } else {
      link.hidden = true;
    }
  }

  function openLightbox(list, index, startSlideshow) {
    if (!list.length) return;
    lbList = list;
    lbIdx = (index + list.length) % list.length;
    renderLightbox();
    if (!lb.open) lb.showModal();
    stopSlideshow();
    if (startSlideshow && list.length > 1) {
      slideshowTimer = setInterval(() => {
        lbIdx = (lbIdx + 1) % lbList.length;
        renderLightbox();
      }, 6000);
      $('cr-lb-slide').textContent = T.slideshowOn;
    }
  }

  $('cr-lb-prev').onclick = () => { lbIdx = (lbIdx - 1 + lbList.length) % lbList.length; renderLightbox(); };
  $('cr-lb-next').onclick = () => { lbIdx = (lbIdx + 1) % lbList.length; renderLightbox(); };
  $('cr-lb-close').onclick = () => { stopSlideshow(); lb.close(); };
  $('cr-lb-slide').onclick = () => {
    if (slideshowTimer) stopSlideshow();
    else openLightbox(lbList, lbIdx, true);
  };
  lb.addEventListener('close', stopSlideshow);
  lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });

  // Hero actions
  $('cr-hero-prev').onclick = () => { if (heroList.length) { heroIdx = (heroIdx - 1 + heroList.length) % heroList.length; renderHero(); } };
  $('cr-hero-next').onclick = () => { if (heroList.length) { heroIdx = (heroIdx + 1) % heroList.length; renderHero(); } };
  $('cr-start-gallery').onclick = () => {
    if (!data) return;
    const featPhotos = (data.featured?.photoIds || []).map((id) => data.photos.find((p) => p.id === id)).filter(Boolean);
    const list = featPhotos.length ? featPhotos : data.photos;
    const featTracks = (data.featured?.trackIds || []).map((id) => data.tracks.find((t) => t.id === id)).filter(Boolean);
    const tList = featTracks.length ? featTracks : data.tracks;
    if (tList.length && audio.paused) {
      trackQueue = tList;
      playTrackAt(0);
    }
    if (list.length) openLightbox(list, 0, true);
  };

  // Tabs & Participate Modal
  for (const b of document.querySelectorAll('.cr-nav button[data-tab]')) {
    b.onclick = () => { activeTab = b.dataset.tab; renderView(); };
  }
  $('cr-more-photos').onclick = () => { activeTab = 'photos'; renderView(); };
  $('cr-more-music').onclick = () => { activeTab = 'music'; renderView(); };
  $('cr-p-gallery').onclick = () => { if (data?.photos?.length) openLightbox(data.photos, 0, false); };

  const submitDlg = $('cr-submit-dialog');
  $('cr-participate').onclick = () => {
    const st = $('cr-sub-status');
    if (st) st.hidden = true;
    submitDlg.showModal();
  };
  $('cr-submit-close').onclick = () => submitDlg.close();
  submitDlg.addEventListener('click', (e) => { if (e.target === submitDlg) submitDlg.close(); });

  const submitForm = $('cr-submit-form');
  if (submitForm) {
    submitForm.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('cr-sub-btn');
      const st = $('cr-sub-status');
      btn.disabled = true;
      st.hidden = false;
      st.className = 'cr-sub-status';
      st.textContent = lang === 'ro' ? 'Se trimite propunerea…' : lang === 'it' ? 'Invio in corso…' : 'Sending submission…';
      try {
        const hp = submitForm.querySelector('input[name="website_hp"]')?.value || '';
        const resp = await fetch(SUBMIT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: $('cr-sub-name').value.trim(),
            email: $('cr-sub-email').value.trim(),
            category: $('cr-sub-cat').value,
            license: $('cr-sub-license').value,
            title: $('cr-sub-title').value.trim(),
            link: $('cr-sub-link').value.trim(),
            message: $('cr-sub-msg').value.trim(),
            consent: $('cr-sub-consent').checked,
            lang,
            website_hp: hp,
          }),
        });
        const out = await resp.json().catch(() => ({}));
        if (!resp.ok || !out.ok) throw new Error(out.error || `HTTP ${resp.status}`);
        submitForm.reset();
        st.className = 'cr-sub-status is-ok';
        st.textContent = lang === 'ro'
          ? 'Mulțumim! Propunerea ta a fost trimisă și vei primi în câteva clipe un email de confirmare.'
          : lang === 'it'
          ? 'Grazie! La tua candidatura è stata inviata e riceverai a breve un’email di conferma.'
          : 'Thank you! Your submission has been sent and you will receive a confirmation email shortly.';
      } catch (err) {
        st.className = 'cr-sub-status is-err';
        st.textContent = err.message || 'Could not send submission.';
      } finally {
        btn.disabled = false;
      }
    };
  }

  // Load live catalog
  fetch(API_URL, { mode: 'cors' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((json) => {
      data = json;
      const featPhotos = (json.featured?.photoIds || []).map((id) => json.photos.find((p) => p.id === id)).filter(Boolean);
      heroList = featPhotos.length ? featPhotos : json.photos.slice(0, 6);
      if (json.featured?.heroPhotoId) {
        const hi = heroList.findIndex((p) => p.id === json.featured.heroPhotoId);
        if (hi >= 0) heroIdx = hi;
      }
      renderHero();
      renderView();
      syncPlayerUI();
    })
    .catch(() => {
      data = { featured: {}, artists: [], photos: [], tracks: [] };
      renderHero();
      renderView();
      syncPlayerUI();
    });
})();
