export interface OwlArtFrameInput {
  time: number;
  moving: boolean;
  kick: number;
  mid: number;
  treble: number;
  accent?: string;
  spectrum?: Uint8Array;
}

interface OwlMotionState {
  smoothKick: number;
  smoothMid: number;
  smoothTreble: number;
  prevKick: number;
  ripples: Array<{ radius: number; alpha: number }>;
  featherLevels: Float32Array;
}

const stateMap = new WeakMap<HTMLCanvasElement, OwlMotionState>();

function getState(canvas: HTMLCanvasElement): OwlMotionState {
  let st = stateMap.get(canvas);
  if (!st) {
    st = {
      smoothKick: 0,
      smoothMid: 0,
      smoothTreble: 0,
      prevKick: 0,
      ripples: [],
      featherLevels: new Float32Array(7),
    };
    stateMap.set(canvas, st);
  }
  return st;
}

/**
 * Built-in Official Plugin Renderer: Sapphire Owl Artwork (Music-Synchronized Nocturnal Art)
 * - Crescent sapphire moon + nocturnal aurora mist
 * - 14 sculpted crystal wing feathers (7 per side) driven individually by real FFT frequency bands
 * - Expanding sonic shockwave rings on beat/kick transients
 * - Subtle head groove, reactive ear tufts, layered luminous eyes with periodic blink,
 *   and a 5-bar crystal equalizer embedded in the chest plumage
 */
export function paintOwlArtStage(canvas: HTMLCanvasElement, input: OwlArtFrameInput): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  if (w < 8 || h < 8) return;

  const st = getState(canvas);
  const t = input.time;
  const rawKick = input.moving ? Math.max(0, Math.min(1, input.kick)) : 0;
  const rawMid = input.moving ? Math.max(0, Math.min(1, input.mid)) : 0;
  const rawTreble = input.moving ? Math.max(0, Math.min(1, input.treble)) : 0;

  // Responsive attack, smooth release
  st.smoothKick += (rawKick - st.smoothKick) * (rawKick > st.smoothKick ? 0.42 : 0.14);
  st.smoothMid += (rawMid - st.smoothMid) * (rawMid > st.smoothMid ? 0.36 : 0.14);
  st.smoothTreble += (rawTreble - st.smoothTreble) * (rawTreble > st.smoothTreble ? 0.4 : 0.16);

  // Beat transient detection -> spawn expanding sonic ripple
  if (input.moving && rawKick > 0.34 && rawKick - st.prevKick > 0.06 && st.ripples.length < 4) {
    st.ripples.push({ radius: 0.18, alpha: 0.55 + rawKick * 0.35 });
  }
  st.prevKick = rawKick;

  // Sample 7 real frequency bands (inner bass -> outer treble) for the 7 pairs of wing feathers
  const spec = input.spectrum;
  for (let i = 0; i < 7; i++) {
    let target = 0;
    if (input.moving) {
      if (spec && spec.length >= 16) {
        const binStart = Math.floor(Math.pow(i / 7, 1.35) * (spec.length * 0.55));
        const binEnd = Math.max(binStart + 1, Math.floor(Math.pow((i + 1) / 7, 1.35) * (spec.length * 0.55)));
        let sum = 0;
        for (let b = binStart; b < binEnd && b < spec.length; b++) sum += spec[b];
        target = Math.min(1, (sum / Math.max(1, binEnd - binStart) / 255) * 1.18);
      } else {
        const wMix = i < 2 ? rawKick : i < 5 ? rawMid : rawTreble;
        target = Math.min(1, wMix * (0.75 + 0.25 * Math.sin(t * 4.5 + i * 1.1)));
      }
    }
    st.featherLevels[i] += (target - st.featherLevels[i]) * (target > st.featherLevels[i] ? 0.45 : 0.16);
  }

  const kick = st.smoothKick;
  const mid = st.smoothMid;
  const treble = st.smoothTreble;
  const energy = kick * 0.5 + mid * 0.35 + treble * 0.15;

  const cx = w * 0.5;
  const cy = h * 0.52;
  const r = Math.min(w, h) * 0.44;

  // 1. Deep nocturnal twilight gradient (distinct organic darkroom sky)
  const sky = ctx.createRadialGradient(cx, cy * 0.62, r * 0.06, cx, cy, r * 1.55);
  sky.addColorStop(0, '#132448');
  sky.addColorStop(0.45, '#091124');
  sky.addColorStop(1, '#04060d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // 2. Soft nocturnal aurora veil behind the moon (breathes with mid/kick)
  ctx.save();
  const auroraY = cy * 0.62 + Math.sin(t * 0.65) * r * 0.05;
  const aurora = ctx.createRadialGradient(
    cx + Math.sin(t * 0.4) * r * 0.14,
    auroraY,
    r * 0.08,
    cx,
    cy,
    r * (1.15 + kick * 0.18)
  );
  aurora.addColorStop(0, `rgba(130, 200, 255, ${(0.18 + kick * 0.22).toFixed(3)})`);
  aurora.addColorStop(0.42, `rgba(167, 139, 250, ${(0.1 + mid * 0.16).toFixed(3)})`);
  aurora.addColorStop(1, 'rgba(4, 6, 13, 0)');
  ctx.fillStyle = aurora;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 3. Crescent Sapphire Moon behind upper-right shoulder
  const moonX = cx;
  const moonY = cy - r * 0.18;
  const moonR = r * (0.48 + kick * 0.03);
  ctx.save();
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(224, 242, 254, ${(0.14 + treble * 0.22).toFixed(2)})`;
  ctx.lineWidth = Math.max(1.1, r * 0.008);
  ctx.stroke();

  // Subtle crescent rim highlight
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 0.99, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.strokeStyle = `rgba(186, 230, 253, ${(0.34 + kick * 0.35).toFixed(2)})`;
  ctx.lineWidth = Math.max(1.8, r * 0.015);
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(130, 200, 255, 0.55)';
  ctx.shadowBlur = 12 + kick * 10;
  ctx.stroke();
  ctx.restore();

  // 4. Drifting starlight dust (twinkles on treble)
  for (let i = 0; i < 22; i++) {
    const seed = i * 23.71;
    const px = ((Math.sin(seed * 1.4 + t * 0.05) * 0.5 + 0.5) * 0.9 + 0.05) * w;
    const py = (((seed * 0.17 - t * (0.018 + (i % 3) * 0.008 + kick * 0.02)) % 1 + 1) % 1) * h;
    const twinkle = ((Math.sin(t * 2.8 + seed) + 1) * 0.5) * (0.45 + treble * 0.55);
    const pr = (0.65 + (i % 3) * 0.5) * (1 + treble * 0.35);
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0
      ? `rgba(196, 181, 253, ${(0.14 + twinkle * 0.45).toFixed(2)})`
      : `rgba(224, 242, 254, ${(0.14 + twinkle * 0.48).toFixed(2)})`;
    ctx.fill();
  }

  // 5. Expanding sonic shockwave rings on beats
  for (let i = st.ripples.length - 1; i >= 0; i--) {
    const rp = st.ripples[i];
    rp.radius += 0.016 + kick * 0.012;
    rp.alpha *= 0.935;
    if (rp.alpha < 0.02 || rp.radius > 1.25) {
      st.ripples.splice(i, 1);
      continue;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * rp.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(130, 200, 255, ${rp.alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(1.2, r * 0.012 * rp.alpha);
    ctx.stroke();
  }

  // 6. Musical Owl Groove Transform (subtle float + bass bounce + micro head tilt)
  const bobY = input.moving
    ? -kick * r * 0.055 + Math.sin(t * 2.2) * r * 0.016
    : Math.sin(t * 0.9) * r * 0.01;
  const tilt = input.moving ? Math.sin(t * 1.35) * (0.018 + mid * 0.032) : 0;
  const bodyScale = (r * 0.0172) * (1 + kick * 0.055);

  ctx.save();
  ctx.translate(cx, cy + bobY);
  ctx.rotate(tilt);

  // 7. 14 Sculpted Crystal Wing Feathers (7 pairs, each synced to its own real FFT frequency band!)
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.scale(dir, 1);
    for (let i = 0; i < 7; i++) {
      const lvl = st.featherLevels[i];
      // Fan from upper outer wingtip (i=6) down to lower primary feather (i=0)
      const baseAngle = -0.58 + i * 0.21;
      const spreadAngle = baseAngle - lvl * (0.24 + kick * 0.14);
      const innerX = r * 0.18;
      const innerY = r * (-0.06 + i * 0.042);
      const featherLen = r * (0.4 + (6 - Math.abs(i - 2.5)) * 0.055 + lvl * 0.34);
      const featherW = r * (0.052 + lvl * 0.018);

      ctx.save();
      ctx.translate(innerX, innerY);
      ctx.rotate(spreadAngle);

      // Sculpted crystal feather diamond-blade path
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(featherLen * 0.45, -featherW, featherLen, -featherW * 0.15);
      ctx.quadraticCurveTo(featherLen * 0.58, featherW * 0.85, 0, featherW * 0.22);
      ctx.closePath();

      const fGrad = ctx.createLinearGradient(0, 0, featherLen, 0);
      if (i < 2) {
        fGrad.addColorStop(0, `rgba(99, 102, 241, ${(0.22 + lvl * 0.38).toFixed(2)})`);
        fGrad.addColorStop(1, `rgba(180, 167, 255, ${(0.18 + lvl * 0.58).toFixed(2)})`);
      } else if (i < 5) {
        fGrad.addColorStop(0, `rgba(56, 189, 248, ${(0.2 + lvl * 0.36).toFixed(2)})`);
        fGrad.addColorStop(1, `rgba(130, 200, 255, ${(0.22 + lvl * 0.62).toFixed(2)})`);
      } else {
        fGrad.addColorStop(0, `rgba(130, 200, 255, ${(0.18 + lvl * 0.35).toFixed(2)})`);
        fGrad.addColorStop(1, `rgba(240, 249, 255, ${(0.26 + lvl * 0.68).toFixed(2)})`);
      }

      ctx.fillStyle = fGrad;
      ctx.fill();
      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.24 + lvl * 0.62).toFixed(2)})`;
      ctx.lineWidth = Math.max(0.9, r * 0.0055);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 8. Sculpted Faceted Sapphire Owl Silhouette (64x64 coordinate space)
  ctx.save();
  ctx.scale(bodyScale, bodyScale);
  ctx.translate(-32, -34);

  const earLift = treble * 2.4 + kick * 1.2;

  const owlStroke = ctx.createLinearGradient(10, 6, 54, 58);
  owlStroke.addColorStop(0, '#f0f9ff');
  owlStroke.addColorStop(0.5, '#82c8ff');
  owlStroke.addColorStop(1, '#b4a7ff');

  const owlFill = ctx.createLinearGradient(32, 8, 32, 58);
  owlFill.addColorStop(0, `rgba(130, 200, 255, ${(0.26 + kick * 0.16).toFixed(2)})`);
  owlFill.addColorStop(0.5, 'rgba(20, 34, 68, 0.88)');
  owlFill.addColorStop(1, 'rgba(9, 14, 28, 0.94)');

  // Outer crystal body with reactive ear tufts
  ctx.beginPath();
  ctx.moveTo(14.5 - earLift * 0.35, 9 - earLift);
  ctx.lineTo(24.5, 17.5);
  ctx.lineTo(32, 14.5);
  ctx.lineTo(39.5, 17.5);
  ctx.lineTo(49.5 + earLift * 0.35, 9 - earLift);
  ctx.lineTo(47.2, 23.5);
  ctx.bezierCurveTo(50.6, 28.2, 52.2, 34.4, 50.4, 42.2);
  ctx.bezierCurveTo(48.3, 50.6, 41, 56.5, 32, 58);
  ctx.bezierCurveTo(23, 56.5, 15.7, 50.6, 13.6, 42.2);
  ctx.bezierCurveTo(11.8, 34.4, 13.4, 28.2, 16.8, 23.5);
  ctx.closePath();
  ctx.fillStyle = owlFill;
  ctx.fill();
  ctx.strokeStyle = owlStroke;
  ctx.lineWidth = 1.85;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(130, 200, 255, 0.52)';
  ctx.shadowBlur = 10 + kick * 12;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Inner prism brow crown
  ctx.beginPath();
  ctx.moveTo(24.5, 17.5);
  ctx.lineTo(32, 24.5);
  ctx.lineTo(39.5, 17.5);
  ctx.strokeStyle = owlStroke;
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.72;
  ctx.stroke();

  // Facial disc brow arcs
  ctx.beginPath();
  ctx.moveTo(18, 22.5);
  ctx.bezierCurveTo(21.5, 21, 26.8, 23.2, 32, 28.5);
  ctx.bezierCurveTo(37.2, 23.2, 42.5, 21, 46, 22.5);
  ctx.lineWidth = 1.75;
  ctx.globalAlpha = 0.94;
  ctx.stroke();

  // Expressive Music-Synced Sapphire Eyes + periodic natural blink
  const blinkPhase = (t % 5.4) / 5.4;
  const blinkScaleY =
    blinkPhase > 0.94 && blinkPhase < 0.98
      ? Math.max(0.1, Math.abs(blinkPhase - 0.96) / 0.02)
      : 1;

  for (const ex of [24.2, 39.8]) {
    ctx.save();
    ctx.translate(ex, 29.5);
    ctx.scale(1, blinkScaleY);

    // Outer dashed rotating iris ring
    ctx.save();
    ctx.rotate(t * (ex < 32 ? 0.5 : -0.5));
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.setLineDash([4.2, 2.2]);
    ctx.strokeStyle = owlStroke;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.52 + treble * 0.4;
    ctx.stroke();
    ctx.restore();

    // Luminous eye core (flares on kick/mid)
    const eyeR = 2.85 + energy * 0.65;
    const eyeGrad = ctx.createRadialGradient(-0.8, -0.8, 0.3, 0, 0, eyeR + 0.5);
    eyeGrad.addColorStop(0, '#ffffff');
    eyeGrad.addColorStop(0.5, '#82c8ff');
    eyeGrad.addColorStop(1, '#6366f1');
    ctx.beginPath();
    ctx.arc(0, 0, eyeR, 0, Math.PI * 2);
    ctx.fillStyle = eyeGrad;
    ctx.globalAlpha = 1;
    ctx.shadowColor = 'rgba(130, 200, 255, 0.95)';
    ctx.shadowBlur = 8 + energy * 14;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Specular white highlight dot
    ctx.beginPath();
    ctx.arc(-1.0, -1.05, 0.95, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  // Diamond prism beak
  ctx.beginPath();
  ctx.moveTo(32, 30.8);
  ctx.lineTo(29.4, 35.4);
  ctx.lineTo(32, 38.4);
  ctx.lineTo(34.6, 35.4);
  ctx.closePath();
  ctx.fillStyle = owlStroke;
  ctx.globalAlpha = 0.96;
  ctx.fill();

  // 5-Bar Symmetrical Crystal Equalizer embedded in chest plumage
  const eqBands = [
    st.featherLevels[5],
    st.featherLevels[2],
    st.featherLevels[0],
    st.featherLevels[2],
    st.featherLevels[5],
  ];
  for (let b = 0; b < 5; b++) {
    const bx = 24 + b * 4;
    const barH = 2.2 + eqBands[b] * (b === 2 ? 9.5 : b === 1 || b === 3 ? 7.5 : 5.5);
    const by = 48.5 - barH * 0.5;
    ctx.beginPath();
    ctx.roundRect(bx - 1.1, by, 2.2, barH, 1.1);
    ctx.fillStyle = b === 2 ? '#e0f2fe' : b === 1 || b === 3 ? '#82c8ff' : '#b4a7ff';
    ctx.globalAlpha = 0.45 + eqBands[b] * 0.55;
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();

  // 9. Minimalist signature caption at bottom (clean luxury look, zero HUD clutter)
  const fontSize = Math.max(9, Math.round(w * 0.024));
  ctx.font = `500 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(186, 214, 255, ${(0.36 + energy * 0.34).toFixed(2)})`;
  ctx.fillText('SAPPHIRE OWL', cx, h - Math.round(h * 0.055));
}
