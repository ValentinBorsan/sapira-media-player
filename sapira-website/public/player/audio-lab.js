/* Sapira Web Evolution — Audio Lab Pro. Interactive Parametric EQ · Stereo · Signal Monitor. */
const SapiraAudioLab = (() => {
  'use strict';
  const KEY = 'sapira.web.audioLab.v1';
  const FREQ = [80, 250, 1000, 3500, 10000];
  const TYPES = ['lowshelf', 'peaking', 'highshelf'];
  const clamp = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const defaults = () => ({
    enabled: false,
    preamp: 0,
    balance: 0,
    width: 1,
    bands: FREQ.map((f, i) => ({
      frequency: f,
      gain: 0,
      q: 1.4,
      type: i === 0 ? 'lowshelf' : i === FREQ.length - 1 ? 'highshelf' : 'peaking',
      enabled: true,
    })),
  });
  function normalize(value) {
    const v = value || {};
    return {
      enabled: v.enabled === true,
      preamp: clamp(v.preamp, -18, 0, 0),
      balance: clamp(v.balance, -1, 1, 0),
      width: clamp(v.width, 0, 2, 1),
      bands: FREQ.map((f, i) => {
        const b = v.bands?.[i] || {};
        const defType = i === 0 ? 'lowshelf' : i === FREQ.length - 1 ? 'highshelf' : 'peaking';
        return {
          frequency: clamp(b.frequency, 20, 20000, f),
          gain: clamp(b.gain, -12, 12, 0),
          q: clamp(b.q, 0.2, 10, 1.4),
          type: TYPES.includes(b.type) ? b.type : (b.type === undefined ? defType : 'peaking'),
          enabled: b.enabled !== false,
        };
      }),
    };
  }
  function matrix(width, balance) {
    const w = clamp(width, 0, 2, 1), b = clamp(balance, -1, 1, 0), a = (1 + w) / 2, c = (1 - w) / 2;
    const l = 1 - Math.max(0, b), r = 1 + Math.min(0, b);
    return [a * l, c * l, c * r, a * r];
  }
  function levels(data) {
    let peak = 0, sum = 0;
    for (const x of data) {
      if (!Number.isFinite(x)) continue;
      peak = Math.max(peak, Math.abs(x));
      sum += x * x;
    }
    const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
    return { peak: db(peak), rms: db(Math.sqrt(sum / Math.max(1, data.length))), over: peak >= 1 };
  }
  function load() {
    try { return normalize(JSON.parse(sapiraStorage.getItem(KEY))); } catch { return defaults(); }
  }
  function save(v) {
    try { sapiraStorage.setItem(KEY, JSON.stringify(normalize(v))); return true; } catch { return false; }
  }
  function presets(v) {
    if (!Array.isArray(v)) return [];
    const seen = new Set();
    return v
      .filter((p) => p && typeof p.name === 'string' && p.name.trim())
      .map((p) => ({ name: p.name.trim().slice(0, 60), settings: normalize(p.settings) }))
      .filter((p) => {
        const k = p.name.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 20);
  }
  function createGraph(ctx, source, destination) {
    const input = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), out = ctx.createGain(), pre = ctx.createGain();
    const stereo = ctx.createGain();
    stereo.channelCount = 2; stereo.channelCountMode = 'explicit'; stereo.channelInterpretation = 'speakers';
    const split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(2);
    const filters = FREQ.map((f, i) => {
      const n = ctx.createBiquadFilter();
      n.type = i === 0 ? 'lowshelf' : i === FREQ.length - 1 ? 'highshelf' : 'peaking';
      n.frequency.value = f;
      n.Q.value = 1.4;
      return n;
    });
    const mix = Array.from({ length: 4 }, () => ctx.createGain());
    input.connect(dry); dry.connect(out);
    input.connect(stereo); stereo.connect(pre);
    let last = pre;
    for (const n of filters) { last.connect(n); last = n; }
    last.connect(split);
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([from, to], i) => {
      split.connect(mix[i], from);
      mix[i].connect(merge, 0, to);
    });
    merge.connect(wet); wet.connect(out);
    const tap = ctx.createGain();
    tap.channelCount = 2; tap.channelCountMode = 'explicit'; tap.channelInterpretation = 'speakers';
    const meterSplit = ctx.createChannelSplitter(2);
    out.connect(tap); tap.connect(meterSplit);
    const meters = [0, 1].map((i) => {
      const n = ctx.createAnalyser(); n.fftSize = 2048; meterSplit.connect(n, i); return n;
    });
    const buffers = meters.map((n) => new Float32Array(n.fftSize));
    function apply(value, immediate = false) {
      const v = normalize(value), t = ctx.currentTime;
      function param(p, x) {
        if (immediate) { p.value = x; return; }
        p.cancelScheduledValues(t);
        p.setTargetAtTime(x, t, 0.012);
      }
      param(dry.gain, v.enabled ? 0 : 1);
      param(wet.gain, v.enabled ? 1 : 0);
      param(pre.gain, 10 ** (v.preamp / 20));
      filters.forEach((f, i) => {
        const b = v.bands[i];
        if (f.type !== b.type) f.type = b.type;
        param(f.frequency, Math.min(b.frequency, ctx.sampleRate * 0.49));
        param(f.Q, b.q);
        param(f.gain, b.enabled ? b.gain : 0);
      });
      matrix(v.width, v.balance).forEach((x, i) => param(mix[i].gain, x));
    }
    function measure() {
      return meters.map((n, i) => { n.getFloatTimeDomainData(buffers[i]); return levels(buffers[i]); });
    }
    function response(value) {
      const v = normalize(value), hi = Math.min(20000, ctx.sampleRate * 0.49);
      const freq = Float32Array.from({ length: 140 }, (_, i) => 20 * (hi / 20) ** (i / 139));
      const mag = new Float32Array(freq.length), phase = new Float32Array(freq.length);
      const sum = new Float32Array(freq.length).fill(v.enabled ? v.preamp : 0);
      if (v.enabled) {
        for (const f of filters) {
          f.getFrequencyResponse(freq, mag, phase);
          for (let i = 0; i < sum.length; i++) sum[i] += 20 * Math.log10(Math.max(1e-10, mag[i]));
        }
      }
      return { freq, sum };
    }
    apply(load(), true);
    out.connect(destination);
    source.connect(input);
    return { apply, measure, response, context: ctx };
  }
  async function inspect(file) {
    if (!file?.slice) return null;
    const bytes = new Uint8Array(await file.slice(0, 65536).arrayBuffer()), d = new DataView(bytes.buffer);
    const str = (p, n) => String.fromCharCode(...bytes.subarray(p, p + n));
    if (bytes.length >= 42 && str(0, 4) === 'fLaC' && (bytes[4] & 127) === 0 && bytes[5] === 0 && bytes[6] === 0 && bytes[7] === 34) {
      const sampleRate = (bytes[18] << 12) | (bytes[19] << 4) | (bytes[20] >> 4);
      const channels = ((bytes[20] >> 1) & 7) + 1;
      const bitDepth = (((bytes[20] & 1) << 4) | (bytes[21] >> 4)) + 1;
      return sampleRate ? { codec: 'FLAC', sampleRate, channels, bitDepth } : null;
    }
    if (bytes.length >= 12 && str(0, 4) === 'RIFF' && str(8, 4) === 'WAVE') {
      for (let p = 12; p + 8 <= bytes.length;) {
        const n = d.getUint32(p + 4, true), o = p + 8;
        if (str(p, 4) === 'fmt ' && n >= 16 && o + 16 <= bytes.length) {
          const tag = d.getUint16(o, true);
          return {
            codec: tag === 1 ? 'PCM' : tag === 3 ? 'IEEE float' : 'WAV',
            channels: d.getUint16(o + 2, true),
            sampleRate: d.getUint32(o + 4, true),
            bitDepth: [1, 3].includes(tag) ? d.getUint16(o + 14, true) : null,
          };
        }
        p = o + n + (n % 2);
      }
    }
    return null;
  }
  return { KEY, defaults, normalize, matrix, levels, load, save, presets, createGraph, inspect };
})();

(function initAudioLab() {
  if (typeof document === 'undefined' || !window.__sapiraCore) return;
  const core = window.__sapiraCore, L = SapiraAudioLab;
  const dict = {
    en: {
      open: 'Audio Lab', title: 'Audio Lab', sub: 'Interactive Parametric EQ · Stereo · Signal Monitor',
      close: 'Close', enable: 'Enable Audio Lab', bypass: 'Lab bypassed — drag any point or enable to sculpt sound.',
      active: 'Audio Lab active · drag points on curve · scroll for Q · double-click to reset.',
      pre: 'Preamp', bal: 'Balance', width: 'Stereo width', freq: 'Frequency', gain: 'Gain', q: 'Q Factor',
      band: 'Band', reset: 'Reset Flat', mono: 'Mono', preset: 'Preset', name: 'Preset name',
      save: 'Save preset', remove: 'Delete preset', flat: 'Flat', warm: 'Warm', voice: 'Voice',
      bass: 'Deep Bass', acoustic: 'Acoustic', studio: 'Studio Air', night: 'Late Night', custom: 'Custom',
      sample: 'Context sample rate', source: 'Source information', unknown: 'Not available',
      waiting: 'Play a local file or compatible stream to activate the audio graph.',
      unavailable: 'Live stream bypasses Web Audio; signal measurements unavailable.',
      peak: 'Sample peak', rms: 'RMS', clip: 'Sample overload ≥ 0 dBFS', clear: 'Clear peak hold',
      note: 'Live windowed measurements, not LUFS or true peak. Reduce preamp if overload occurs.',
      curve: 'Drag nodes to adjust Freq & Gain · Scroll for Q · Double-click for 0 dB',
      storage: 'Could not save settings on this device.', read: 'Source metadata',
      channels: 'channels', bits: 'bit', signal: 'Signal monitor', equalizer: 'Parametric EQ',
      stereo: 'Stereo & gain', presets: 'Presets', preview: 'Preview · 48 kHz', settings: 'Band controls',
      lowshelf: 'Low Shelf', peaking: 'Peak', highshelf: 'High Shelf',
      bandOn: 'Active', bandOff: 'Bypassed', zeroDb: '0 dB', compareAb: 'Compare A/B',
    },
    ro: {
      open: 'Audio Lab', title: 'Audio Lab', sub: 'Egalizator Parametric Interactiv · Stereo · Monitor',
      close: 'Închide', enable: 'Activează Audio Lab', bypass: 'Lab ocolit — trage punctele de pe grafic sau activează.',
      active: 'Audio Lab activ · trage punctele pe curbă · scroll pentru Q · dublu-click pentru 0 dB.',
      pre: 'Preamplificare', bal: 'Balans', width: 'Lățime stereo', freq: 'Frecvență', gain: 'Amplificare', q: 'Factor Q',
      band: 'Bandă', reset: 'Resetează Neutru', mono: 'Mono', preset: 'Preset', name: 'Nume preset',
      save: 'Salvează preset', remove: 'Șterge preset', flat: 'Neutru', warm: 'Cald', voice: 'Voce',
      bass: 'Bas Profund', acoustic: 'Acustic', studio: 'Studio Air', night: 'Nocturn', custom: 'Personalizat',
      sample: 'Rată de eșantionare', source: 'Informații sursă', unknown: 'Indisponibil',
      waiting: 'Redă un fișier local sau un flux compatibil pentru a activa motorul audio.',
      unavailable: 'Fluxul ocolește Web Audio; măsurătorile nu sunt disponibile.',
      peak: 'Vârf', rms: 'RMS', clip: 'Depășire ≥ 0 dBFS', clear: 'Resetează vârful',
      note: 'Măsurători live pe ferestre. Redu preamplificarea dacă apare depășirea.',
      curve: 'Trage nodurile pentru Frecvență & Gain · Scroll pentru Q · Dublu-click pentru 0 dB',
      storage: 'Setările nu au putut fi salvate.', read: 'Metadate sursă',
      channels: 'canale', bits: 'biți', signal: 'Monitor semnal', equalizer: 'Egalizator EQ',
      stereo: 'Stereo & Gain', presets: 'Preseturi', preview: 'Previzualizare · 48 kHz', settings: 'Control benzi',
      lowshelf: 'Low Shelf', peaking: 'Peak', highshelf: 'High Shelf',
      bandOn: 'Activ', bandOff: 'Ocolit', zeroDb: '0 dB', compareAb: 'Compară A/B',
    },
    it: {
      open: 'Audio Lab', title: 'Audio Lab', sub: 'Equalizzatore Parametrico Interattivo · Stereo · Monitor',
      close: 'Chiudi', enable: 'Attiva Audio Lab', bypass: 'Lab bypassato — trascina i nodi o attiva per scolpire il suono.',
      active: 'Audio Lab attivo · trascina i nodi · scroll per Q · doppio click per 0 dB.',
      pre: 'Preamplificazione', bal: 'Bilanciamento', width: 'Ampiezza stereo', freq: 'Frequenza', gain: 'Guadagno', q: 'Fattore Q',
      band: 'Banda', reset: 'Ripristina Neutro', mono: 'Mono', preset: 'Preset', name: 'Nome preset',
      save: 'Salva preset', remove: 'Elimina preset', flat: 'Neutro', warm: 'Caldo', voice: 'Voce',
      bass: 'Bassi Profondi', acoustic: 'Acustico', studio: 'Studio Air', night: 'Notturno', custom: 'Personalizzato',
      sample: 'Frequenza campionamento', source: 'Informazioni sorgente', unknown: 'Non disponibile',
      waiting: 'Riproduci un file locale o uno stream compatibile per attivare il motore audio.',
      unavailable: 'Lo stream bypassa Web Audio; misurazioni non disponibili.',
      peak: 'Picco', rms: 'RMS', clip: 'Sovraccarico ≥ 0 dBFS', clear: 'Azzera picco',
      note: 'Misure live su finestre. Riduci il preamp in caso di sovraccarico.',
      curve: 'Trascina i nodi per Freq & Gain · Scroll per Q · Doppio click per 0 dB',
      storage: 'Impossibile salvare le impostazioni.', read: 'Metadati sorgente',
      channels: 'canali', bits: 'bit', signal: 'Monitor segnale', equalizer: 'Equalizzatore EQ',
      stereo: 'Stereo & Gain', presets: 'Preset', preview: 'Anteprima · 48 kHz', settings: 'Controllo bande',
      lowshelf: 'Low Shelf', peaking: 'Peak', highshelf: 'High Shelf',
      bandOn: 'Attiva', bandOff: 'Bypass', zeroDb: '0 dB', compareAb: 'Confronta A/B',
    },
  };
  const t = (k) => (dict[core.getLanguage()] || dict.en)[k] || k;
  let state = L.load(), saved = [];
  try { saved = L.presets(JSON.parse(sapiraStorage.getItem('sapira.web.audioLab.presets.v1'))); } catch {}
  let compareBypass = false;
  const graph = () => window.__sapiraEq?.lab;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
  const button = (key, fn, extraCls = '') => { const e = el('button', `pill-btn ${extraCls}`.trim()); e.type = 'button'; e.dataset.labText = key; e.addEventListener('click', fn); return e; };
  const txt = (tag, key, cls) => { const e = el(tag, cls); e.dataset.labText = key; return e; };

  const dialog = el('dialog', 'sapira-lab');
  dialog.id = 'sapira-audio-lab';
  dialog.setAttribute('aria-labelledby', 'sapira-lab-title');
  const open = button('open', () => { if (!dialog.open) { dialog.showModal(); sync(); tick(); inspectCurrent(); } });
  open.id = 'sapira-audio-lab-open';
  document.querySelector('.library-entry')?.append(open);
  document.body.append(dialog);

  const top = el('div', 'lab-top');
  const h = txt('h2', 'title'); h.id = 'sapira-lab-title';
  const heading = el('div', 'lab-heading');
  heading.append(el('span', 'lab-eyebrow', 'SAPIRA / SOUND'), h, txt('p', 'sub', 'lab-muted'));
  const topActions = el('div', 'lab-top-actions');
  const abBtn = button('compareAb', () => {
    compareBypass = !compareBypass;
    applyLive();
    sync();
  }, 'lab-ab-btn');
  topActions.append(abBtn, button('close', () => dialog.close()));
  top.append(heading, topActions);
  dialog.append(top);

  const switchRow = el('label', 'lab-switch');
  const enabled = el('input'); enabled.type = 'checkbox';
  enabled.addEventListener('change', () => { state.enabled = enabled.checked; compareBypass = false; commit(); });
  switchRow.append(enabled, txt('span', 'enable'));
  const status = el('p', 'lab-muted');

  const meters = el('div', 'lab-meters');
  const meterRows = ['L', 'R'].map((ch) => {
    const row = el('div', 'lab-meter');
    const bar = el('meter');
    bar.min = -60; bar.max = 0; bar.low = -18; bar.high = -3; bar.optimum = -30; bar.value = -60;
    bar.setAttribute('aria-label', ch + ' RMS dBFS');
    const val = el('span', 'lab-value');
    row.append(el('strong', '', ch), bar, val);
    meters.append(row);
    return { bar, val };
  });
  const warning = el('p', 'lab-warning'); warning.setAttribute('role', 'status');
  const info = el('p', 'lab-muted');
  const source = el('p', 'lab-muted');
  const signal = el('section', 'lab-signal');
  const signalHead = el('div', 'lab-section-head');
  signalHead.append(txt('h3', 'signal'), button('clear', () => { held = false; warning.textContent = ''; }));
  signal.append(signalHead, meters, warning, info, source);

  const graphWrap = el('div', 'lab-graph');
  const canvas = el('canvas');
  canvas.width = 960; canvas.height = 300;
  canvas.className = 'lab-canvas-interactive';
  canvas.setAttribute('role', 'img');
  const graphHead = el('div', 'lab-section-head');
  const graphState = el('span', 'lab-graph-state');
  graphHead.append(txt('h3', 'equalizer'), graphState);
  graphWrap.append(graphHead, canvas, txt('p', 'curve', 'lab-muted'));

  const controls = [];
  function slider(parent, key, min, max, step, get, set, format) {
    const label = el('label', 'lab-control lab-control-' + key);
    const line = el('span', 'lab-control-head'), out = el('output');
    line.append(txt('span', key), out);
    const input = el('input');
    Object.assign(input, {
      type: 'range',
      min: String(key === 'freq' ? Math.log10(min) : min),
      max: String(key === 'freq' ? Math.log10(max) : max),
      step: String(key === 'freq' ? 0.001 : step),
    });
    label.append(line, input);
    parent.append(label);
    input.addEventListener('input', () => {
      if (!state.enabled) state.enabled = true;
      compareBypass = false;
      set(key === 'freq' ? Math.round(10 ** +input.value) : +input.value);
      commit();
    });
    controls.push(() => {
      input.value = String(key === 'freq' ? Math.log10(get()) : get());
      input.style.setProperty('--lab-fill', (((+input.value - +input.min) / (+input.max - +input.min)) * 100) + '%');
      out.textContent = format(get());
    });
  }

  const basic = el('div', 'lab-basic');
  slider(basic, 'pre', -18, 0, 0.5, () => state.preamp, (v) => (state.preamp = v), (v) => v.toFixed(1) + ' dB');
  slider(basic, 'bal', -1, 1, 0.05, () => state.balance, (v) => (state.balance = v), (v) => (v === 0 ? 'C' : Math.round(Math.abs(v) * 100) + '% ' + (v < 0 ? 'L' : 'R')));
  slider(basic, 'width', 0, 2, 0.05, () => state.width, (v) => (state.width = v), (v) => Math.round(v * 100) + '%');

  const bands = el('div', 'lab-bands'), bandPicker = el('div', 'lab-band-picker'), bandButtons = [];
  let selectedBand = 0;
  bandPicker.setAttribute('role', 'group');

  state.bands.forEach((_, i) => {
    const card = el('section', 'lab-band');
    const cardHead = el('div', 'lab-band-head');
    const title = el('h3'); title.dataset.labBand = String(i + 1);
    const bandTools = el('div', 'lab-band-tools');

    const typeGroup = el('div', 'lab-type-group');
    const typeBtns = ['lowshelf', 'peaking', 'highshelf'].map((tp) => {
      const tb = button(tp, () => {
        if (!state.enabled) state.enabled = true;
        compareBypass = false;
        state.bands[i].type = tp;
        commit();
      }, 'lab-type-btn');
      tb.dataset.filterType = tp;
      typeGroup.append(tb);
      return tb;
    });

    const toggleBand = el('button', 'pill-btn lab-band-toggle');
    toggleBand.type = 'button';
    toggleBand.addEventListener('click', () => {
      state.bands[i].enabled = !state.bands[i].enabled;
      commit();
    });

    const zeroBtn = button('zeroDb', () => {
      state.bands[i].gain = 0;
      commit();
    }, 'lab-zero-btn');

    bandTools.append(typeGroup, toggleBand, zeroBtn);
    cardHead.append(title, bandTools);
    card.append(cardHead);

    slider(card, 'freq', 20, 20000, 1, () => state.bands[i].frequency, (v) => (state.bands[i].frequency = v), (v) => (v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 2 : 0) + ' kHz' : v + ' Hz'));
    slider(card, 'gain', -12, 12, 0.5, () => state.bands[i].gain, (v) => (state.bands[i].gain = v), (v) => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB');
    slider(card, 'q', 0.2, 10, 0.1, () => state.bands[i].q, (v) => (state.bands[i].q = v), (v) => v.toFixed(1));
    card.id = 'lab-band-' + (i + 1);
    bands.append(card);

    const chip = el('button', 'lab-band-chip'), label = el('span'), summary = el('small');
    label.dataset.labBand = String(i + 1);
    chip.type = 'button';
    chip.setAttribute('aria-controls', card.id);
    chip.append(label, summary);
    chip.addEventListener('click', () => { selectedBand = i; syncBands(); draw(); });
    bandPicker.append(chip);
    bandButtons.push({ chip, summary, card, typeBtns, toggleBand });
  });

  function syncBands() {
    bandButtons.forEach(({ chip, summary, card, typeBtns, toggleBand }, i) => {
      const b = state.bands[i];
      chip.setAttribute('aria-pressed', String(i === selectedBand));
      chip.classList.toggle('is-muted', !b.enabled);
      card.hidden = i !== selectedBand;
      summary.textContent =
        (b.frequency >= 1000 ? (b.frequency / 1000).toFixed(b.frequency % 1000 ? 1 : 0) + 'k' : b.frequency) +
        ' Hz · ' + (b.enabled ? (b.gain > 0 ? '+' : '') + b.gain.toFixed(1) + ' dB' : 'OFF');
      typeBtns.forEach((tb) => tb.setAttribute('aria-pressed', String(tb.dataset.filterType === b.type)));
      toggleBand.textContent = t(b.enabled ? 'bandOn' : 'bandOff');
      toggleBand.setAttribute('aria-pressed', String(b.enabled));
    });
  }

  // Interactive EQ Canvas Pointer Drag (Freq X, Gain Y), Wheel (Q), Double-click (0 dB)
  const plotBounds = () => ({ left: 62, right: canvas.width - 20, top: 18, bottom: canvas.height - 38 });
  const xToFreq = (px, hi) => {
    const { left, right } = plotBounds();
    const norm = Math.max(0, Math.min(1, (px - left) / (right - left)));
    return Math.round(20 * (hi / 20) ** norm);
  };
  const yToGain = (py) => {
    const { top, bottom } = plotBounds();
    const norm = Math.max(0, Math.min(1, (py - top) / (bottom - top)));
    return Math.round((12 - norm * 24) * 2) / 2;
  };
  const canvasCoords = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      cx: ((e.clientX - rect.left) / rect.width) * canvas.width,
      cy: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  let draggingBand = -1;
  canvas.addEventListener('pointerdown', (e) => {
    const { cx, cy } = canvasCoords(e);
    const { left, right, top, bottom } = plotBounds();
    const hi = 20000;
    const xOf = (f) => left + (Math.log(Math.max(20, f) / 20) / Math.log(hi / 20)) * (right - left);
    const yOf = (db) => top + ((12 - Math.max(-12, Math.min(12, db))) * (bottom - top)) / 24;
    let best = -1, bestDist = 36;
    state.bands.forEach((b, i) => {
      const d = Math.hypot(cx - xOf(b.frequency), cy - yOf(b.enabled ? b.gain : 0));
      if (d < bestDist) { bestDist = d; best = i; }
    });
    if (best >= 0) {
      selectedBand = best;
      draggingBand = best;
      if (!state.enabled) state.enabled = true;
      compareBypass = false;
      state.bands[best].enabled = true;
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('is-dragging');
      syncBands();
      draw();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (draggingBand < 0) return;
    const { cx, cy } = canvasCoords(e);
    state.bands[draggingBand].frequency = Math.max(20, Math.min(20000, xToFreq(cx, 20000)));
    state.bands[draggingBand].gain = Math.max(-12, Math.min(12, yToGain(cy)));
    commit();
  });
  const endDrag = () => {
    if (draggingBand >= 0) {
      draggingBand = -1;
      canvas.classList.remove('is-dragging');
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('dblclick', () => {
    state.bands[selectedBand].gain = 0;
    commit();
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (!state.enabled) state.enabled = true;
    compareBypass = false;
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    state.bands[selectedBand].q = Math.round(Math.max(0.2, Math.min(10, state.bands[selectedBand].q + delta)) * 10) / 10;
    commit();
  }, { passive: false });

  const makePreset = (preamp, gains) => () => {
    const v = L.defaults();
    v.enabled = true;
    v.preamp = preamp;
    gains.forEach((g, i) => { v.bands[i].gain = g; });
    return v;
  };
  const builtin = {
    flat: () => { const v = L.defaults(); v.enabled = true; return v; },
    warm: makePreset(-3, [3.5, 1.5, 0, -1, -2]),
    voice: makePreset(-3, [-4, -1, 2.5, 3.5, 1]),
    bass: makePreset(-4, [6, 3.5, -0.5, 0, 1.5]),
    acoustic: makePreset(-2.5, [2, 1, 0.5, 2.5, 3]),
    studio: makePreset(-2, [1.5, -1, 0, 2, 4]),
    night: makePreset(-3.5, [3, 1, -1.5, -1, -2.5]),
  };

  const actions = el('div', 'lab-actions'), stereoActions = el('div', 'lab-stereo-actions');
  const mono = button('mono', () => { state.width = state.width === 0 ? 1 : 0; commit(); });
  stereoActions.append(mono, button('reset', () => { state = L.defaults(); compareBypass = false; commit(); }));
  const select = el('select'); select.setAttribute('aria-label', t('preset'));
  const name = el('input'); name.type = 'text'; name.maxLength = 60;
  select.addEventListener('change', () => {
    const k = select.value;
    compareBypass = false;
    if (builtin[k]) { state = builtin[k](); state.enabled = true; }
    else if (k.startsWith('u:') && saved[+k.slice(2)]) state = L.normalize(saved[+k.slice(2)].settings);
    else return;
    commit(false);
  });
  function storePresets() {
    try { sapiraStorage.setItem('sapira.web.audioLab.presets.v1', JSON.stringify(saved)); } catch { core.showToast(t('storage')); }
  }
  actions.append(
    select,
    name,
    button('save', () => {
      const n = name.value.trim(); if (!n) return;
      const i = saved.findIndex((x) => x.name.toLowerCase() === n.toLowerCase());
      if (i < 0 && saved.length >= 20) { core.showToast('20 / 20'); return; }
      const p = { name: n, settings: L.normalize(state) };
      if (i >= 0) saved[i] = p; else saved.push(p);
      storePresets(); options(); select.value = 'u:' + (i >= 0 ? i : saved.length - 1); name.value = '';
    }),
    button('remove', () => {
      if (!select.value.startsWith('u:')) return;
      saved.splice(+select.value.slice(2), 1); storePresets(); options();
    })
  );

  // Quick preset pills right inside EQ view for 1-click access
  const quickPresets = el('div', 'lab-quick-presets');
  ['flat', 'warm', 'voice', 'bass', 'acoustic', 'studio', 'night'].forEach((key) => {
    const pb = button(key, () => {
      compareBypass = false;
      state = builtin[key]();
      select.value = key;
      commit(false);
    }, 'lab-preset-pill');
    quickPresets.append(pb);
  });

  const stereo = el('section', 'lab-stereo'); stereo.append(txt('h3', 'stereo'), basic, stereoActions);
  const presetBox = el('section', 'lab-presets'); presetBox.append(txt('h3', 'presets'), actions);
  const eq = el('section', 'lab-eq'); eq.append(quickPresets, graphWrap, txt('h3', 'settings', 'lab-filter-title'), bandPicker, bands);
  signal.append(txt('p', 'note', 'lab-muted lab-footnote'));

  const columns = el('div', 'lab-columns');
  const stateRow = el('div', 'lab-state-row'); stateRow.append(switchRow, status);
  const labTabs = el('div', 'lab-view-tabs'); labTabs.setAttribute('role', 'group');
  const pages = [eq, stereo, signal, presetBox];
  const pageKeys = ['equalizer', 'stereo', 'signal', 'presets'];
  function showLabPage(index) {
    pages.forEach((page, i) => {
      page.hidden = i !== index;
      labTabs.children[i].setAttribute('aria-pressed', String(i === index));
    });
    dialog.scrollTop = 0;
    draw();
  }
  pageKeys.forEach((key, i) => {
    const tab = button(key, () => showLabPage(i));
    pages[i].id = 'lab-page-' + key;
    tab.setAttribute('aria-controls', pages[i].id);
    labTabs.append(tab);
  });
  columns.append(...pages);
  dialog.append(stateRow, labTabs, columns);
  showLabPage(0);

  function options() {
    const old = select.value;
    select.replaceChildren();
    for (const k of ['custom', 'flat', 'warm', 'voice', 'bass', 'acoustic', 'studio', 'night']) {
      const o = el('option', '', t(k)); o.value = k; select.append(o);
    }
    saved.forEach((p, i) => { const o = el('option', '', p.name); o.value = 'u:' + i; select.append(o); });
    if ([...select.options].some((o) => o.value === old)) select.value = old;
  }
  function translate() {
    for (const e of [open, ...dialog.querySelectorAll('[data-lab-text]')]) e.textContent = t(e.dataset.labText);
    for (const e of dialog.querySelectorAll('[data-lab-band]')) e.textContent = t('band') + ' ' + e.dataset.labBand;
    name.placeholder = t('name'); name.setAttribute('aria-label', t('name'));
    select.setAttribute('aria-label', t('preset'));
    canvas.setAttribute('aria-label', t('curve'));
    bandPicker.setAttribute('aria-label', t('settings'));
    options();
    syncBands();
  }

  let previewContext = null, previewFilters = null;
  function effectiveState() {
    return compareBypass ? { ...state, enabled: false } : state;
  }
  function applyLive(immediate = false) {
    graph()?.apply(effectiveState(), immediate);
  }
  function referenceResponse(st) {
    try {
      if (!previewContext) {
        const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!C) return null;
        previewContext = new C(1, 1, 48000);
        previewFilters = st.bands.map(() => previewContext.createBiquadFilter());
      }
      const freq = Float32Array.from({ length: 160 }, (_, i) => 20 * 1000 ** (i / 159));
      const sum = new Float32Array(freq.length).fill(st.enabled ? st.preamp : 0);
      const mag = new Float32Array(freq.length), phase = new Float32Array(freq.length);
      if (st.enabled) {
        previewFilters.forEach((f, i) => {
          const b = st.bands[i];
          f.type = b.type;
          f.frequency.value = b.frequency;
          f.Q.value = b.q;
          f.gain.value = b.enabled ? b.gain : 0;
          f.getFrequencyResponse(freq, mag, phase);
          for (let j = 0; j < sum.length; j++) sum[j] += 20 * Math.log10(Math.max(1e-10, mag[j]));
        });
      }
      return { freq, sum };
    } catch { return null; }
  }

  function draw() {
    if (!dialog.open) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    const { left, right, top, bottom } = plotBounds();
    const style = getComputedStyle(dialog);
    const accent = style.getPropertyValue('--accent').trim() || '#abc9ff';
    const dim = style.getPropertyValue('--text-dim').trim() || '#b4b8cc';
    const st = effectiveState();
    const g = graph(), r = g?.response(st) || referenceResponse(st);
    const hi = r?.freq[r.freq.length - 1] || 20000;
    graphState.textContent = compareBypass ? 'A/B · FLAT' : (g ? g.context.sampleRate + ' Hz' : t('preview'));
    ctx.clearRect(0, 0, w, h);

    const x = (f) => left + (Math.log(Math.max(20, f) / 20) / Math.log(hi / 20)) * (right - left);
    const y = (dbVal) => top + ((12 - Math.max(-12, Math.min(12, dbVal))) * (bottom - top)) / 24;

    ctx.font = '14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = dim;
    ctx.textAlign = 'right';
    for (const dbVal of [12, 6, 0, -6, -12]) {
      ctx.strokeStyle = dbVal === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.moveTo(left, y(dbVal)); ctx.lineTo(right, y(dbVal)); ctx.stroke();
      ctx.fillText((dbVal > 0 ? '+' : '') + dbVal, left - 10, y(dbVal) + 5);
    }
    ctx.textAlign = 'center';
    for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) {
      if (f > hi) continue;
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath(); ctx.moveTo(x(f), top); ctx.lineTo(x(f), bottom); ctx.stroke();
      ctx.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x(f), h - 12);
    }
    if (!r) return;

    const points = Array.from(r.sum, (v, i) => [x(r.freq[i]), y(v)]);
    ctx.beginPath();
    ctx.moveTo(points[0][0], y(0));
    points.forEach((p) => ctx.lineTo(p[0], p[1]));
    ctx.lineTo(points.at(-1)[0], y(0));
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.globalAlpha = st.enabled ? 0.16 : 0.05;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.strokeStyle = st.enabled ? accent : 'rgba(180,184,204,0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Draw interactive band nodes
    state.bands.forEach((b, i) => {
      const px = x(Math.min(b.frequency, hi));
      const py = y(b.enabled && st.enabled ? b.gain : 0);
      const isSel = i === selectedBand;
      ctx.beginPath();
      ctx.arc(px, py, isSel ? 13 : 9, 0, Math.PI * 2);
      ctx.fillStyle = b.enabled && st.enabled ? accent : 'rgba(140,150,175,0.45)';
      ctx.fill();
      if (isSel) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.fillStyle = '#060812';
      ctx.font = 'bold 12px ui-monospace, system-ui';
      ctx.fillText(String(i + 1), px, py + 4);
    });
  }

  function sync() {
    enabled.checked = state.enabled;
    abBtn.setAttribute('aria-pressed', String(compareBypass));
    abBtn.disabled = !state.enabled;
    controls.forEach((fn) => fn());
    syncBands();
    mono.setAttribute('aria-pressed', String(state.width === 0));
    status.textContent = compareBypass ? 'A/B · Flat' : t(state.enabled ? 'active' : 'bypass');
    dialog.dataset.labEnabled = String(state.enabled && !compareBypass);
    draw();
  }
  function commit(custom = true) {
    state = L.normalize(state);
    if (!L.save(state)) core.showToast(t('storage'));
    applyLive();
    if (custom) select.value = 'custom';
    sync();
  }

  let held = false, timer = null, request = 0;
  const db = (v) => (Number.isFinite(v) ? v.toFixed(1) + ' dBFS' : '−∞ dBFS');
  function available() {
    const f = core.getFiles()[core.getCurrent()];
    return f && !core.isPhoto(f) && (!(f._isStream || f._streamUrl) || core.isStreamCors());
  }
  function tick() {
    if (!dialog.open || document.hidden) return;
    const g = graph(), ok = g && g.context.state === 'running' && available() && !core.media.paused;
    info.textContent = g ? t('sample') + ': ' + g.context.sampleRate + ' Hz' : t('waiting');
    if (g && !available()) {
      const f = core.getFiles()[core.getCurrent()];
      info.textContent = t(f && (f._isStream || f._streamUrl) ? 'unavailable' : 'waiting');
    }
    const values = ok ? g.measure() : [];
    meterRows.forEach((r, i) => {
      const v = values[i];
      r.bar.value = v ? Math.max(-60, Math.min(0, v.rms)) : -60;
      r.val.textContent = v ? t('rms') + ' ' + db(v.rms) + ' · ' + t('peak') + ' ' + db(v.peak) : '—';
      if (v?.over) held = true;
    });
    warning.textContent = held ? t('clip') : '';
    draw();
    clearTimeout(timer);
    timer = setTimeout(tick, 180);
  }
  async function inspectCurrent() {
    const id = ++request, f = core.getFiles()[core.getCurrent()];
    source.textContent = t('source') + ': ' + (f?.name || t('unknown'));
    if (!f || f._isStream || core.isPhoto(f)) return;
    try {
      const v = await L.inspect(f);
      if (id !== request || !dialog.open || !v) return;
      source.textContent = t('read') + ': ' + v.codec + ' · ' + v.sampleRate + ' Hz · ' + (v.bitDepth ? v.bitDepth + ' ' + t('bits') : t('unknown')) + ' · ' + v.channels + ' ' + t('channels');
    } catch {}
  }

  dialog.addEventListener('close', () => { clearTimeout(timer); timer = null; });
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (!document.hidden && dialog.open) tick(); });
  document.addEventListener('sapira:lang', () => { translate(); sync(); if (dialog.open) inspectCurrent(); });
  document.addEventListener('sapira:audiograph', () => { applyLive(true); if (dialog.open) { sync(); tick(); } });
  core.media.addEventListener('loadedmetadata', () => { held = false; if (dialog.open) inspectCurrent(); });
  document.addEventListener('sapira:source-release', () => { request++; held = false; source.textContent = ''; });
  translate(); sync();
})();
