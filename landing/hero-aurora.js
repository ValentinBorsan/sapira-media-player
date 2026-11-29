/*
 * Sapira hero — "the prism is listening".
 *
 * The crystal play-button in the artwork behaves like a player that is
 * actually playing: a synthetic 8-bar groove (kick, backbeat, hats, build,
 * drop) drives
 *   - a radial spectrum lying on the water under the prism (the same motif
 *     as the Audio Core preview further down the page),
 *   - ripples that leave the stage on every other beat,
 *   - a light that travels around the crystal edge like track progress,
 *   - a five-bar equaliser inside the crystal (the bars from the logo),
 *   - a faint response in the aurora.
 * Nothing here uses the microphone or any audio file; it is a deterministic
 * score so the hero looks the same for everybody and costs ~nothing.
 *
 * Keeps the contract of the previous script: canvas.hero-aurora inside
 * .hero-inner, data-motion-paused / data-motion-offscreen pause it,
 * prefers-reduced-motion shows a still frame.
 */
(function initHeroSound() {
  const canvas = document.querySelector(".hero-aurora");
  const frame = canvas?.closest(".hero-inner");
  const image = frame?.querySelector(".hero-prism-img");
  const ctx = canvas?.getContext("2d");
  if (!ctx || !frame || !image) return;

  const root = document.documentElement;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const bump = (v, centre, width) => Math.exp(-(((v - centre) / width) ** 2));
  const hash = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  /* ---------- Scene, in pixels of the 1376 x 768 source artwork ---------- */
  const SRC_W = 1376;
  const SRC_H = 768;
  const HORIZON = 503;
  const PRISM_CENTRE = [950, 314]; // inner "play" triangle
  const STAGE_CENTRE = [954, 598]; // where the ring lies on the water
  const STAGE_RADIUS = 204;
  const STAGE_SQUASH = 0.17; // perspective flattening of the water plane
  // Rounded outline of the crystal: [x, y, corner radius], clockwise.
  const OUTLINE = [
    [819, 91, 40],
    [1153, 313.5, 24],
    [819, 533, 40],
  ];

  // Curtains of light in the sky, following the ribbons painted in the artwork.
  const CURTAINS = [
    {
      from: [1150, 292],
      to: [1376, 126],
      dir: [-0.13, -1],
      colour: "violet",
      count: 22,
      length: 150,
    },
    {
      from: [1052, 222],
      to: [1094, 112],
      dir: [0.12, -1],
      colour: "cyan",
      count: 12,
      length: 125,
    },
  ];

  /* ---------- Palette: the colours already in the artwork ---------- */
  const BASE = {
    violet: [160, 118, 255],
    blue: [118, 154, 255],
    cyan: [103, 235, 255],
    ice: [226, 248, 255],
    pink: [245, 208, 254],
  };
  // Mirrors the per-theme filter on .hero-prism-img in styles.css, so the
  // light on the canvas is graded exactly like the picture underneath it.
  const THEME_FILTER = {
    violet: { hue: 42, sat: 1.14 },
    emerald: { hue: -62, sat: 1.12 },
    amber: { hue: 150, sat: 1.2 },
    monochrome: { sat: 0.08, contrast: 1.08 },
  };

  function tint([r, g, b], { hue = 0, sat = 1, contrast = 1 } = {}) {
    const a = Math.cos((hue * Math.PI) / 180);
    const s = Math.sin((hue * Math.PI) / 180);
    const h = [
      0.213 + 0.787 * a - 0.213 * s,
      0.715 - 0.715 * a - 0.715 * s,
      0.072 - 0.072 * a + 0.928 * s,
      0.213 - 0.213 * a + 0.143 * s,
      0.715 + 0.285 * a + 0.14 * s,
      0.072 - 0.072 * a - 0.283 * s,
      0.213 - 0.213 * a - 0.787 * s,
      0.715 - 0.715 * a + 0.715 * s,
      0.072 + 0.928 * a + 0.072 * s,
    ];
    const rr = h[0] * r + h[1] * g + h[2] * b;
    const gg = h[3] * r + h[4] * g + h[5] * b;
    const bb = h[6] * r + h[7] * g + h[8] * b;
    const lum = 0.213 * rr + 0.715 * gg + 0.072 * bb;
    return [rr, gg, bb].map((v) =>
      clamp((lum + (v - lum) * sat - 127.5) * contrast + 127.5, 0, 255),
    );
  }

  const palette = {};
  let paletteTarget = {};
  function readTheme() {
    const filter = THEME_FILTER[root.dataset.theme] || {};
    paletteTarget = Object.fromEntries(
      Object.entries(BASE).map(([k, v]) => [k, tint(v, filter)]),
    );
    if (!palette.cyan)
      for (const k in paletteTarget) palette[k] = paletteTarget[k].slice();
  }

  // Eases the palette toward the active theme (the picture itself transitions over .6s).
  function easePalette(dt) {
    const k = 1 - Math.exp(-dt * 7);
    let moving = false;
    for (const name in paletteTarget) {
      for (let i = 0; i < 3; i++) {
        const d = paletteTarget[name][i] - palette[name][i];
        if (Math.abs(d) > 0.4) {
          palette[name][i] += d * k;
          moving = true;
        } else palette[name][i] = paletteTarget[name][i];
      }
    }
    return moving;
  }

  const rgb = (c) => `${c[0] | 0},${c[1] | 0},${c[2] | 0}`;
  const mixRgb = (a, b, t) => [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
  ];

  /* ---------- The score: 104 BPM, 8-bar phrase ---------- */
  const BEAT = 60 / 104;
  const BAR = BEAT * 4;
  const LOOP = BAR * 8;
  const SECTION = [0.95, 0.55, 0.6, 0.72, 0.86, 1, 0.94, 0.8]; // how hard each bar plays
  const mix = {
    kick: 0,
    snare: 0,
    hat: 0,
    swell: 0,
    drop: 0,
    intensity: 0.6,
    energy: 0,
  };

  function groove(t, still) {
    if (still) {
      Object.assign(mix, {
        kick: 0,
        snare: 0,
        hat: 0,
        swell: 0.35,
        drop: 0,
        intensity: 0.55,
        energy: 0.25,
      });
      return;
    }
    const time = t % LOOP;
    const beatPos = time / BEAT;
    const bar = Math.floor(beatPos / 4);
    const beatInBar = Math.floor(beatPos) % 4;
    const sinceBeat = (beatPos % 1) * BEAT;
    mix.intensity = lerp(
      SECTION[bar],
      SECTION[(bar + 1) % 8],
      smooth(0.75, 1, (beatPos / 4) % 1),
    );
    mix.kick = Math.exp(-sinceBeat * 9) * (beatInBar === 0 ? 1 : 0.82);

    mix.snare = 0;
    if (bar >= 4) {
      if (bar === 7 && beatInBar >= 2)
        mix.snare =
          Math.exp(-(time % (BEAT / 4)) * 18) *
          (0.55 + 0.25 * ((beatPos % 4) - 2));
      else if (beatInBar % 2 === 1) mix.snare = Math.exp(-sinceBeat * 12);
    }
    mix.hat = 0;
    if (bar >= 2) {
      const eighth = time / (BEAT / 2);
      mix.hat =
        Math.exp(-(((eighth % 1) * BEAT) / 2) * 34) *
        (Math.floor(eighth) % 2 ? 1 : 0.5);
    }
    mix.swell = 0.5 + 0.5 * Math.sin((TAU * time) / (BAR * 2) - 1.2);
    mix.drop = bar === 0 ? Math.exp(-time * 3.2) : 0;
    mix.energy = clamp(
      (mix.kick * 0.6 + mix.snare * 0.5 + mix.hat * 0.25 + mix.drop) *
        mix.intensity,
    );
  }

  /* ---------- Spectrum bands (0 = bass … 1 = treble) ---------- */
  const BANDS = 32;
  const bands = new Float32Array(BANDS);

  function stepBands(dt, t) {
    for (let b = 0; b < BANDS; b++) {
      const f = b / (BANDS - 1);
      const low = mix.kick * (1 - smooth(0, 0.42, f));
      const body = mix.swell * 0.3 * (1 - smooth(0.1, 0.6, f));
      const mid = mix.snare * 0.9 * bump(f, 0.5, 0.3);
      const high = (mix.hat * 0.8 + mix.snare * 0.35) * smooth(0.45, 1, f);
      const idle =
        0.07 +
        0.05 * Math.sin(t * 1.7 + b * 0.9) +
        0.04 * Math.sin(t * 2.9 - b * 1.7);
      const target = clamp(
        (low + body + mid + high) * mix.intensity +
          mix.drop * (1.2 - f * 0.7) +
          idle,
        0,
        1.25,
      );
      const prev = bands[b];
      bands[b] =
        target > prev
          ? prev + (target - prev) * (1 - Math.exp(-dt * 55))
          : Math.max(target, prev * Math.exp(-dt * 6.5));
    }
  }
  const band = (f) => bands[Math.round(clamp(f) * (BANDS - 1))];

  /* ---------- Geometry (rebuilt on resize) ---------- */
  let width = 0,
    height = 0,
    ratio = 1;
  let ox = 0,
    oy = 0,
    iw = 0,
    ih = 0,
    unit = 1;
  let horizon = 0,
    stage = null,
    prism = null;
  let outline = null,
    outlinePath = null;

  const RING_BARS = 120;
  const ringCos = new Float32Array(RING_BARS);
  const ringSin = new Float32Array(RING_BARS);
  const ringF = new Float32Array(RING_BARS);
  const ringJitter = new Float32Array(RING_BARS);
  for (let i = 0; i < RING_BARS; i++) {
    const a = (i / RING_BARS) * TAU - Math.PI / 2;
    ringCos[i] = Math.cos(a);
    ringSin[i] = Math.sin(a);
    ringF[i] = 1 - Math.abs(ringCos[i]); // bass at the sides, treble front and back
    ringJitter[i] = 0.82 + hash(i) * 0.36;
  }

  function roundedOutline(vertices, samples) {
    const loop = [];
    const n = vertices.length;
    for (let i = 0; i < n; i++) {
      const [vx, vy, r] = vertices[i];
      const [px, py] = vertices[(i + n - 1) % n];
      const [nx, ny] = vertices[(i + 1) % n];
      let ax = px - vx,
        ay = py - vy,
        bx = nx - vx,
        by = ny - vy;
      const al = Math.hypot(ax, ay),
        bl = Math.hypot(bx, by);
      ax /= al;
      ay /= al;
      bx /= bl;
      by /= bl;
      const half = Math.acos(clamp(ax * bx + ay * by, -1, 1)) / 2;
      const tangent = r / Math.tan(half);
      let mx = ax + bx,
        my = ay + by;
      const ml = Math.hypot(mx, my);
      mx /= ml;
      my /= ml;
      const cx = vx + mx * (r / Math.sin(half));
      const cy = vy + my * (r / Math.sin(half));
      const start = Math.atan2(vy + ay * tangent - cy, vx + ax * tangent - cx);
      let end = Math.atan2(vy + by * tangent - cy, vx + bx * tangent - cx);
      let sweep = end - start;
      while (sweep > Math.PI) sweep -= TAU;
      while (sweep < -Math.PI) sweep += TAU;
      for (let s = 0; s <= 12; s++) {
        const a = start + sweep * (s / 12);
        loop.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    }
    // resample at equal arc length so the travelling light moves at constant speed
    const lengths = [0];
    for (let i = 1; i <= loop.length; i++) {
      const a = loop[i - 1],
        b = loop[i % loop.length];
      lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const total = lengths[lengths.length - 1];
    const out = [];
    let seg = 1;
    for (let k = 0; k < samples; k++) {
      const d = (k / samples) * total;
      while (lengths[seg] < d) seg++;
      const a = loop[seg - 1],
        b = loop[seg % loop.length];
      const u = (d - lengths[seg - 1]) / (lengths[seg] - lengths[seg - 1] || 1);
      out.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u)]);
    }
    return out;
  }
  const OUTLINE_SOURCE = roundedOutline(OUTLINE, 180);

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    ratio = Math.min(devicePixelRatio || 1, quality.maxRatio);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const naturalWidth = image.naturalWidth || SRC_W;
    const naturalHeight = image.naturalHeight || SRC_H;
    const mobile = getComputedStyle(image).objectFit === "contain";
    const fit = (mobile ? Math.min : Math.max)(
      width / naturalWidth,
      height / naturalHeight,
    );
    iw = naturalWidth * fit;
    ih = naturalHeight * fit;
    ox = (width - iw) * (mobile ? 0.5 : 0.7);
    oy = mobile ? 0 : (height - ih) * 0.5;
    unit = clamp(iw / 1290, 0.55, 1.35);

    const sx = (px) => ox + (px / SRC_W) * iw;
    const sy = (py) => oy + (py / SRC_H) * ih;
    horizon = sy(HORIZON);
    prism = { x: sx(PRISM_CENTRE[0]), y: sy(PRISM_CENTRE[1]) };
    stage = {
      x: sx(STAGE_CENTRE[0]),
      y: sy(STAGE_CENTRE[1]),
      rx: (STAGE_RADIUS / SRC_W) * iw,
    };
    outline = OUTLINE_SOURCE.map(([px, py]) => [sx(px), sy(py)]);
    outlinePath = new Path2D();
    outline.forEach(([x, y], i) =>
      i ? outlinePath.lineTo(x, y) : outlinePath.moveTo(x, y),
    );
    outlinePath.closePath();
    maskDirty = true;
    draw();
  }

  /* ---------- Keeping clear of the copy ---------- */
  // The light backs off from wherever text actually sits (not the whole column),
  // using a soft mask built from the real line boxes. It is rebuilt when the
  // layout, the language or the web fonts change.
  const maskCanvas = document.createElement("canvas");
  const TEXT_TARGETS =
    ".hero-kicker, .hero-title > span, .hero-subtitle, .hero-note, .hero-specs li";
  const BOX_TARGETS = ".btn-primary, .hero-quiet-link";
  let maskDirty = true;

  function buildMask() {
    maskDirty = false;
    if (!width || !height) return;
    const origin = canvas.getBoundingClientRect();
    maskCanvas.width = Math.round(width);
    maskCanvas.height = Math.round(height);
    const m = maskCanvas.getContext("2d");
    const range = document.createRange();
    const rects = [];
    frame.querySelectorAll(TEXT_TARGETS).forEach((el) => {
      range.selectNodeContents(el);
      rects.push(...range.getClientRects());
    });
    frame
      .querySelectorAll(BOX_TARGETS)
      .forEach((el) => rects.push(el.getBoundingClientRect()));
    const far = 20000; // draw the shape off-canvas, keep only its blurred shadow
    m.shadowColor = "rgba(0,0,0,.94)";
    m.shadowBlur = 26;
    m.shadowOffsetX = far;
    m.fillStyle = "#000";
    for (const r of rects) {
      if (r.width < 1 || r.height < 1) continue;
      m.fillRect(
        r.left - origin.left - far - 10,
        r.top - origin.top - 8,
        r.width + 20,
        r.height + 16,
      );
    }
  }

  /* ---------- Drawing ---------- */
  const quality = { maxRatio: 2, halo: true };

  // Keep the visual accents on the score, but give each layer its own window.
  const skyBeat = 1;
  const waterBeat = 2.5;
  const prismBeat = 0;

  function accent(t, beat, length, attack) {
    if (reducedMotion.matches || t < beat * BEAT) return 0;
    const age = (t - beat * BEAT) % BAR / BEAT;
    return smooth(0, attack, age) * (1 - smooth(attack, length, age));
  }

  function drawSky(t) {
    const breathe = 0.55 + 0.45 * Math.sin(t * 0.5);
    const pulse = mix.intensity * accent(t, skyBeat, 1.35, 0.25);
    const glows = [
      [1070, 120, 70, 230, palette.cyan, 0.05 + 0.07 * breathe + 0.12 * pulse],
      [
        1290,
        190,
        150,
        170,
        palette.violet,
        0.05 + 0.06 * (1 - breathe) + 0.13 * pulse,
      ],
      [
        640,
        440,
        260,
        52,
        palette.blue,
        0.035 + 0.045 * mix.swell + 0.045 * pulse,
      ],
    ];
    for (const [gx, gy, rx, ry, c, a] of glows) {
      const x = ox + (gx / SRC_W) * iw,
        y = oy + (gy / SRC_H) * ih;
      const w = (rx / SRC_W) * iw,
        h = (ry / SRC_H) * ih;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, h / w);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
      g.addColorStop(0, `rgba(${rgb(c)},${a})`);
      g.addColorStop(1, `rgba(${rgb(c)},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-w, -w, w * 2, w * 2);
      ctx.restore();
    }

    // Sweep across the curtains a fraction of a beat apart.
    ctx.lineCap = "round";
    CURTAINS.forEach((curtain, k) => {
      const response = mix.intensity * accent(t, skyBeat + k * 0.14, 1.15, 0.23);
      const colour = rgb(palette[curtain.colour]);
      for (let i = 0; i < curtain.count; i++) {
        const seed = i + k * 40;
        const u = clamp(
          (i + 0.5 + (hash(seed * 3.1) - 0.5) * 0.7) / curtain.count,
        );
        const shimmer =
          (0.5 +
            0.5 *
              Math.sin(t * (0.6 + hash(seed) * 0.9) + hash(seed + 9) * TAU)) **
          2.2;
        const power = shimmer * (0.13 + 0.75 * response);
        if (power < 0.03) continue;
        const sx = ox + (lerp(curtain.from[0], curtain.to[0], u) / SRC_W) * iw;
        const sy = oy + (lerp(curtain.from[1], curtain.to[1], u) / SRC_H) * ih;
        const length =
          (curtain.length / SRC_W) *
          iw *
          (0.55 + 0.7 * power) *
          (0.75 + 0.5 * hash(seed + 5));
        const ex =
          sx + curtain.dir[0] * length * (0.9 + 0.2 * Math.sin(t * 0.8 + seed));
        const ey = sy + curtain.dir[1] * length;
        const g = ctx.createLinearGradient(sx, sy, ex, ey);
        g.addColorStop(0, `rgba(${colour},${0.18 * power})`);
        g.addColorStop(0.16, `rgba(${colour},${0.5 * power})`);
        g.addColorStop(1, `rgba(${colour},0)`);
        ctx.strokeStyle = g;
        const thickness = (1.6 + hash(seed + 2) * 2) * unit;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        if (quality.halo && power > 0.3) {
          ctx.lineWidth = thickness * 4;
          ctx.globalAlpha = 0.16;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.lineWidth = thickness;
        ctx.stroke();
      }
    });
  }

  function drawPrismReflection(t) {
    const reflection = accent(t, 1.85, 1.35, 0.22) * mix.intensity;
    const depth = height - horizon;
    if (reflection < 0.01 || depth <= 0) return;

    const span = Math.min(depth, ih * 0.2);
    const streaks = quality.halo ? 14 : 9;
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(0.75, unit * 1.3);

    for (let i = 0; i < streaks; i++) {
      const distance = (i + 1) / streaks;
      const center = prism.x + Math.sin(t * 5 - distance * 8) * distance * unit * 8;
      const y = horizon + span * distance;
      const spread = unit * (9 + distance * 42) * (0.7 + hash(i + 3) * 0.6);
      const color = rgb(mixRgb(palette.ice, palette.violet, distance));
      const opacity = reflection * (1 - distance) ** 1.4 * 0.65;
      const light = ctx.createLinearGradient(center - spread, y, center + spread, y);
      light.addColorStop(0, `rgba(${color},0)`);
      light.addColorStop(0.5, `rgba(${color},${opacity})`);
      light.addColorStop(1, `rgba(${color},0)`);
      ctx.strokeStyle = light;
      ctx.beginPath();
      ctx.moveTo(center - spread, y);
      ctx.lineTo(center + spread, y);
      ctx.stroke();
    }
  }

  function drawWater(t) {
    const { x: cx, y: cy, rx } = stage;
    const sq = STAGE_SQUASH;
    const response = mix.intensity * accent(t, waterBeat, 1.32, 0.2);

    // light on the waterline, strongest under the prism
    const hg = ctx.createLinearGradient(0, 0, width, 0);
    const hx = clamp(cx / width);
    hg.addColorStop(0, `rgba(${rgb(palette.blue)},0)`);
    hg.addColorStop(clamp(hx - 0.3), `rgba(${rgb(palette.blue)},0)`);
    hg.addColorStop(hx, `rgba(${rgb(palette.ice)},${0.1 + response * 0.32})`);
    hg.addColorStop(clamp(hx + 0.22), `rgba(${rgb(palette.blue)},0)`);
    hg.addColorStop(1, `rgba(${rgb(palette.blue)},0)`);
    ctx.fillStyle = hg;
    ctx.fillRect(0, horizon - 0.5 * unit, width, 1.5 * unit);

    drawPrismReflection(t);

    // Ripples follow the reflected light late in each bar.
    const spawn = BAR;
    const life = BEAT * 1.5;
    const first = Math.floor((t - waterBeat * BEAT) / spawn);
    const age = t - first * spawn - waterBeat * BEAT;
    if (first >= 0 && age <= life) {
      const u = age / life;
      const strength = reducedMotion.matches ? 0 : 0.48 + 0.38 * SECTION[first % SECTION.length];
      const radius = rx * 1.04 + (iw * 0.5 - rx) * (1 - (1 - u) ** 3);
      const c = mixRgb(palette.violet, palette.cyan, smooth(0, 0.9, u));
      const fade = ctx.createLinearGradient(0, horizon, 0, horizon + ih * 0.1);
      fade.addColorStop(0, `rgba(${rgb(c)},0)`);
      fade.addColorStop(1, `rgba(${rgb(c)},1)`);
      ctx.strokeStyle = fade;
      for (let ring = 0; ring < 2; ring++) {
        ctx.globalAlpha = strength * smooth(0, 0.12, u) * (1 - u) ** 1.5 * (ring ? 0.4 : 0.95);
        ctx.lineWidth = (ring ? 2.8 : 1.5) * unit;
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          radius * (1 - ring * 0.045),
          radius * sq * (1 - ring * 0.045),
          0,
          0,
          TAU,
        );
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // pool of light under the prism
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, sq);
    const pool = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx * 1.35);
    pool.addColorStop(
      0,
      `rgba(${rgb(palette.blue)},${0.05 + response * 0.16})`,
    );
    pool.addColorStop(
      0.7,
      `rgba(${rgb(palette.violet)},${0.03 + response * 0.06})`,
    );
    pool.addColorStop(1, `rgba(${rgb(palette.violet)},0)`);
    ctx.fillStyle = pool;
    ctx.fillRect(-rx * 1.4, -rx * 1.4, rx * 2.8, rx * 2.8);
    ctx.restore();

    // radial spectrum lying flat on the water
    const maxLen = iw * 0.072;
    ctx.lineCap = "round";
    for (let i = 0; i < RING_BARS; i++) {
      const f = ringF[i];
      const level = clamp(band(f) * ringJitter[i], 0, 1.3);
      const len = unit * 3 + level * maxLen * (0.34 + response * 0.6);
      const front = ringSin[i] * 0.5 + 0.5; // near side of the ring is brighter
      const c = mixRgb(palette.violet, palette.cyan, f);
      const hot = smooth(0.75, 1.2, level);
      const colour = rgb(mixRgb(c, palette.ice, hot * 0.8));
      const x1 = cx + ringCos[i] * rx,
        y1 = cy + ringSin[i] * rx * sq;
      const x2 = cx + ringCos[i] * (rx + len),
        y2 = cy + ringSin[i] * (rx + len) * sq;
      const alpha = (0.24 + clamp(level) * 0.38 + response * 0.23) * (0.55 + 0.45 * front);
      if (quality.halo) {
        ctx.globalAlpha = alpha * 0.2;
        ctx.strokeStyle = `rgb(${colour})`;
        ctx.lineWidth = 5.5 * unit;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.9 * unit;
      ctx.strokeStyle = `rgb(${colour})`;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.3 + response * 0.3;
    ctx.lineWidth = 1 * unit;
    ctx.strokeStyle = `rgb(${rgb(palette.ice)})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.985, rx * 0.985 * sq, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawPrism(t) {
    const response = mix.intensity * accent(t, prismBeat, 0.95, 0.09);
    const rim = 0.13 + response * 0.64;
    ctx.lineJoin = "round";
    ctx.strokeStyle = `rgb(${rgb(palette.ice)})`;
    ctx.globalAlpha = rim * 0.3;
    ctx.lineWidth = 7 * unit;
    ctx.stroke(outlinePath);
    ctx.globalAlpha = rim;
    ctx.lineWidth = 1.6 * unit;
    ctx.stroke(outlinePath);

    // a light travelling round the edge, once every four bars
    const n = outline.length;
    const head = ((t / (BAR * 4)) % 1) * n;
    const edgeIntensity = 0.29 + response * 0.56;
    const tail = 46;
    ctx.lineCap = "butt";
    for (let j = 0; j < tail; j++) {
      const i1 = (((Math.floor(head) - j) % n) + n) % n;
      const i0 = (i1 + n - 1) % n;
      const k = 1 - j / tail;
      ctx.globalAlpha = k ** 1.6 * edgeIntensity;
      ctx.lineWidth = (1.2 + 2.2 * k) * unit;
      ctx.strokeStyle = `rgb(${rgb(mixRgb(palette.cyan, palette.ice, k))})`;
      ctx.beginPath();
      ctx.moveTo(outline[i0][0], outline[i0][1]);
      ctx.lineTo(outline[i1][0], outline[i1][1]);
      ctx.stroke();
    }
    ctx.lineCap = "round";
    const [hx, hy] = outline[Math.floor(head) % n];
    const hr = 16 * unit;
    const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
    hg.addColorStop(0, `rgba(${rgb(palette.ice)},.9)`);
    hg.addColorStop(1, `rgba(${rgb(palette.cyan)},0)`);
    ctx.globalAlpha = 1;
    ctx.globalAlpha = edgeIntensity;
    ctx.fillStyle = hg;
    ctx.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);

    ctx.globalAlpha = 1;

    // glow inside the crystal
    const gr = iw * 0.13;
    const ig = ctx.createRadialGradient(
      prism.x,
      prism.y,
      0,
      prism.x,
      prism.y,
      gr,
    );
    ig.addColorStop(0, `rgba(${rgb(palette.blue)},${0.09 + response * 0.27})`);
    ig.addColorStop(1, `rgba(${rgb(palette.blue)},0)`);
    ctx.fillStyle = ig;
    ctx.fillRect(prism.x - gr, prism.y - gr, gr * 2, gr * 2);

    // five bars, as in the logo
    const gap = iw * 0.0155;
    const barMax = ih * 0.1;
    const bw = Math.max(2, iw * 0.0042);
    const shape = [0.58, 0.32, 0.06, 0.3, 0.56];
    const wobble = [0.9, 1.05, 1, 0.95, 1.1];
    const eq = ctx.createLinearGradient(
      0,
      prism.y - barMax / 2,
      0,
      prism.y + barMax / 2,
    );
    eq.addColorStop(0, `rgb(${rgb(palette.ice)})`);
    eq.addColorStop(0.5, `rgb(${rgb(mixRgb(palette.cyan, palette.ice, 0.5))})`);
    eq.addColorStop(1, `rgb(${rgb(palette.pink)})`);
    ctx.lineCap = "round";
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? eq : `rgb(${rgb(palette.cyan)})`;
      ctx.lineWidth = pass ? bw : bw * 3.4;
      for (let i = 0; i < 5; i++) {
        const level = clamp(band(shape[i]) * wobble[i], 0, 1.1);
        const h = ih * 0.012 + level * barMax * (0.54 + response * 0.36);
        const x = prism.x + (i - 2) * gap;
        ctx.globalAlpha = (0.5 + clamp(level) * 0.5) * (pass ? 1 : 0.16);
        ctx.beginPath();
        ctx.moveTo(x, prism.y - h / 2);
        ctx.lineTo(x, prism.y + h / 2);
        ctx.stroke();
      }
    }

    // A quiet ring follows the prism accent on the downbeat.
    const ringAge = clamp((t % BAR) / BEAT);
    const pr = iw * (0.05 + 0.06 * (1 - (1 - ringAge) ** 3));
    ctx.globalAlpha = smooth(0, 0.12, ringAge) * (1 - ringAge) ** 2 * 0.3 * response;
    ctx.lineWidth = 1.1 * unit;
    ctx.strokeStyle = `rgb(${rgb(palette.ice)})`;
    ctx.beginPath();
    ctx.arc(prism.x, prism.y, pr, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function phraseDim(t) {
    if (reducedMotion.matches) return 0;
    const phase = t % LOOP;
    const fadeOut = smooth(LOOP - BEAT, LOOP, phase);
    const fadeIn = t < LOOP ? 0 : 1 - smooth(0, BEAT * 0.35, phase);
    return Math.max(fadeOut, fadeIn) * 0.62;
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    if (!stage) return;
    if (maskDirty) buildMask();
    const t = reducedMotion.matches ? 2.9 : elapsed;
    ctx.globalCompositeOperation = "lighter";
    drawSky(t);
    drawWater(t);
    drawPrism(t);
    ctx.globalCompositeOperation = "destination-out";
    const dim = phraseDim(t);
    if (dim > 0) {
      ctx.fillStyle = "#000";
      ctx.globalAlpha = dim;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(maskCanvas, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  /* ---------- Loop ---------- */
  let elapsed = 0;
  let previousTime = null;
  let request = null;
  let slowFrames = 0;

  const soundToggle = document.getElementById("hero-sound-toggle");
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  let audio = null;
  let output = null;
  let noise = null;
  let soundEnabled = false;
  let nextNote = 0;
  const subdivision = BEAT / 4;

  function stopSound() {
    if (output) output.disconnect();
    output = null;
  }

  function disableSound() {
    soundEnabled = false;
    stopSound();
    soundToggle?.setAttribute("aria-pressed", "false");
  }

  function tone(time, frequency, endFrequency, length, volume, type = "sine") {
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, time);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + length);
    envelope.gain.setValueAtTime(0.001, time);
    envelope.gain.linearRampToValueAtTime(volume, time + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + length);
    oscillator.connect(envelope).connect(output);
    oscillator.start(time);
    oscillator.stop(time + length);
  }

  function percussion(time, frequency, length, volume) {
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const envelope = audio.createGain();
    source.buffer = noise;
    filter.type = "highpass";
    filter.frequency.value = frequency;
    envelope.gain.setValueAtTime(volume, time);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + length);
    source.connect(filter).connect(envelope).connect(output);
    source.start(time);
    source.stop(time + length);
  }

  function scheduleSound() {
    if (!soundEnabled || audio?.state !== "running") return;
    if (!output) {
      output = audio.createGain();
      output.gain.value = 0.16;
      output.connect(audio.destination);
      nextNote = Math.ceil(elapsed / subdivision);
    }
    if (nextNote * subdivision < elapsed - 0.05) {
      nextNote = Math.ceil(elapsed / subdivision);
    }
    while (nextNote * subdivision <= elapsed + 0.075) {
      const index = nextNote++ % 128;
      const bar = Math.floor(index / 16);
      const beat = index % 16;
      const time = audio.currentTime + Math.max(0.005, (nextNote - 1) * subdivision - elapsed);
      const intensity = SECTION[bar];
      if (beat % 4 === 0) {
        tone(time, 115, 44, 0.22, 0.42 * intensity);
      }
      if (bar >= 4 && (beat === 4 || beat === 12 || (bar === 7 && beat >= 8))) {
        percussion(time, 1400, 0.09, 0.13 * intensity);
      }
      if (bar >= 2 && beat % 2 === 0) {
        percussion(time, 6900, 0.035, beat % 4 ? 0.055 : 0.03);
      }
      if (beat === 0) {
        const frequency = [110, 110, 130.81, 98, 110, 146.83, 130.81, 98][bar];
        tone(time, frequency, frequency, 1.5, 0.13, "triangle");
        if (bar === 0 || bar === 5) {
          tone(time, frequency * 4, frequency * 3.98, 0.85, 0.12);
        }
      }
    }
  }

  if (soundToggle && AudioContextClass) {
    reducedMotion.addEventListener("change", () => {
      soundToggle.hidden = reducedMotion.matches;
    });
    soundToggle.hidden = reducedMotion.matches;
    soundToggle.addEventListener("click", async () => {
      soundEnabled = !soundEnabled;
      soundToggle.setAttribute("aria-pressed", String(soundEnabled));
      if (!soundEnabled) {
        stopSound();
        return;
      }
      try {
        if (!audio) {
          audio = new AudioContextClass();
          noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.12), audio.sampleRate);
          const samples = noise.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        await audio.resume();
      } catch {
        disableSound();
      }
    });
  }

  function step(dt) {
    easePalette(dt);
    groove(elapsed, reducedMotion.matches);
    stepBands(reducedMotion.matches ? 1 : dt, elapsed);
  }

  function tick(time) {
    const dt =
      previousTime === null ? 0 : Math.min((time - previousTime) / 1000, 0.05);
    previousTime = time;
    elapsed += dt;
    try {
      scheduleSound();
    } catch {
      disableSound();
    }
    const started = performance.now();
    step(dt);
    draw();
    // a weak device gets lighter strokes and a lower resolution instead of dropped frames
    slowFrames =
      performance.now() - started > 9
        ? slowFrames + 1
        : Math.max(0, slowFrames - 2);
    if (slowFrames > 40 && (quality.halo || quality.maxRatio > 1)) {
      quality.halo = false;
      quality.maxRatio = 1;
      slowFrames = 0;
      resize();
    }
    request = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    const paused =
      reducedMotion.matches ||
      document.hidden ||
      frame.hasAttribute("data-motion-paused") ||
      frame.hasAttribute("data-motion-offscreen");
    if (paused) {
      stopSound();
      if (request !== null) cancelAnimationFrame(request);
      request = null;
      previousTime = null;
      if (reducedMotion.matches) {
        step(1);
        draw();
      }
    } else if (request === null) {
      request = requestAnimationFrame(tick);
    }
  }

  readTheme();
  new ResizeObserver(resize).observe(canvas);
  new MutationObserver(syncPlayback).observe(frame, {
    attributeFilter: ["data-motion-paused", "data-motion-offscreen"],
  });
  new MutationObserver(() => {
    readTheme();
    if (request === null) {
      easePalette(9);
      draw();
    }
  }).observe(root, { attributeFilter: ["data-theme"] });
  const copy = frame.querySelector(".hero-copy");
  if (copy) {
    const remask = () => {
      maskDirty = true;
      if (request === null) draw();
    };
    new ResizeObserver(remask).observe(copy);
    new MutationObserver(remask).observe(copy, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    document.fonts?.addEventListener?.("loadingdone", remask);
    document.fonts?.ready.then(remask);
  }
  image.addEventListener("load", resize);
  reducedMotion.addEventListener("change", syncPlayback);
  document.addEventListener("visibilitychange", syncPlayback);
  resize();
  syncPlayback();
})();
