export interface MasteringMeterSignal {
  time: number;
  kick: number;
  mid: number;
  treble: number;
  moving: boolean;
  accent?: string;
}

let peakL = 0.08;
let peakR = 0.08;
let holdL = 0.08;
let holdR = 0.08;
let lufsMomentary = -24;
let lufsShortTerm = -24;
let correlation = 0.85;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function paintMasteringMeterStage(canvas: HTMLCanvasElement, signal: MasteringMeterSignal): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const accent = signal.accent || '#abc9ff';

  const baseEnergy = signal.moving
    ? clamp(signal.kick * 0.45 + signal.mid * 0.38 + signal.treble * 0.25, 0.03, 1)
    : 0.02;

  const stereoSpread = signal.moving
    ? 0.08 * Math.sin(signal.time * 2.7) + 0.05 * Math.cos(signal.time * 4.9)
    : 0;

  const targetL = clamp(baseEnergy + stereoSpread, 0.02, 0.99);
  const targetR = clamp(baseEnergy - stereoSpread * 0.9, 0.02, 0.99);

  peakL += (targetL - peakL) * (targetL > peakL ? 0.36 : 0.14);
  peakR += (targetR - peakR) * (targetR > peakR ? 0.36 : 0.14);
  holdL = targetL > holdL ? targetL : Math.max(0.03, holdL - 0.0045);
  holdR = targetR > holdR ? targetR : Math.max(0.03, holdR - 0.0045);

  const targetLufsM = signal.moving ? -34 + baseEnergy * 24 : -48;
  lufsMomentary += (targetLufsM - lufsMomentary) * 0.12;
  lufsShortTerm += (lufsMomentary - lufsShortTerm) * 0.025;

  const targetCorr = signal.moving
    ? clamp(0.76 + 0.2 * Math.cos(signal.time * 1.9) - Math.abs(stereoSpread) * 2.2, -0.35, 0.99)
    : 0.95;
  correlation += (targetCorr - correlation) * 0.1;

  ctx.save();
  ctx.setTransform(canvas.width / 320, 0, 0, canvas.height / 320, 0, 0);

  // Obsidian studio mastering chassis
  const bg = ctx.createLinearGradient(0, 0, 320, 320);
  bg.addColorStop(0, '#101628');
  bg.addColorStop(0.55, '#080c17');
  bg.addColorStop(1, '#04060d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 320, 320);

  ctx.strokeStyle = 'rgba(171, 201, 255, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(12, 12, 296, 296, 18);
  ctx.stroke();

  // Header
  ctx.fillStyle = 'rgba(171, 201, 255, 0.65)';
  ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SAPIRA DESKTOP · MASTERING SUITE · LUFS & PHASE', 160, 26);

  // ── Left Module: Dual True-Peak Bargraphs ──
  const mx = 22;
  const my = 36;
  const mw = 96;
  const mh = 188;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 12);
  ctx.fillStyle = '#050811';
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const barTop = my + 16;
  const barH = mh - 46;
  const segs = 22;
  const segGap = 1.5;
  const segH = barH / segs - segGap;
  const bars = [
    { x: mx + 18, lvl: peakL, hold: holdL, label: 'L' },
    { x: mx + 44, lvl: peakR, hold: holdR, label: 'R' },
  ];

  for (const b of bars) {
    const lit = Math.round(b.lvl * segs);
    const holdIdx = Math.min(segs - 1, Math.round(b.hold * segs));
    for (let s = 0; s < segs; s++) {
      const y = barTop + barH - (s + 1) * (segH + segGap);
      const frac = s / (segs - 1);
      const isLit = s < lit || s === holdIdx;
      if (isLit) {
        ctx.fillStyle =
          frac > 0.86 ? '#fb7185'
            : frac > 0.7 ? '#f59e0b'
              : frac > 0.42 ? accent
                : '#34d399';
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
      }
      ctx.beginPath();
      ctx.roundRect(b.x, y, 16, segH, 1.5);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(203, 213, 225, 0.7)';
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + 8, barTop + barH + 14);
  }

  // dB scale ticks on right of meters
  ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.font = '500 6.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  const ticks: Array<[number, string]> = [
    [0.02, '0'],
    [0.24, '-6'],
    [0.48, '-14'],
    [0.72, '-24'],
    [0.95, '-36'],
  ];
  for (const [ratio, lbl] of ticks) {
    const ty = barTop + barH * ratio;
    ctx.fillText(lbl, mx + mw - 7, ty + 2);
  }

  // -14 LUFS target line
  const targetY = barTop + barH * 0.48;
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.45)';
  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.moveTo(mx + 14, targetY);
  ctx.lineTo(mx + 64, targetY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(171, 201, 255, 0.72)';
  ctx.font = '600 7px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TRUE PEAK dB', mx + mw / 2, my + mh - 6);
  ctx.restore();

  // ── Top-Right Module: Dual-Trace Phosphor Waveform Scope ──
  const sx = 128;
  const sy = 36;
  const sw = 170;
  const sh = 112;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 12);
  ctx.fillStyle = '#050811';
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.clip();

  // Oscilloscope graticule
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 0.8;
  for (let gx = 1; gx < 4; gx++) {
    ctx.beginPath();
    ctx.moveTo(sx + (sw * gx) / 4, sy);
    ctx.lineTo(sx + (sw * gx) / 4, sy + sh);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(sx, sy + sh / 2);
  ctx.lineTo(sx + sw, sy + sh / 2);
  ctx.stroke();

  const trace = (color: string, phaseShift: number, ampScale: number) => {
    ctx.beginPath();
    const midY = sy + sh / 2;
    const amp = (signal.moving ? 10 + baseEnergy * 28 : 2.5) * ampScale;
    for (let x = 0; x <= sw; x += 2) {
      const t = (x / sw) * Math.PI * 4;
      const env = Math.sin((x / sw) * Math.PI);
      const y =
        midY +
        env *
          amp *
          (0.62 * Math.sin(t + signal.time * 5.4 + phaseShift) +
            0.28 * Math.sin(t * 2.3 - signal.time * 8.1 + phaseShift * 1.4) +
            0.14 * Math.cos(t * 4.1 + signal.time * 11.2));
      if (x === 0) ctx.moveTo(sx + x, y);
      else ctx.lineTo(sx + x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };

  trace(accent, 0, 1.0);
  trace('#c4b5fd', 0.85, 0.82);

  ctx.fillStyle = 'rgba(171, 201, 255, 0.6)';
  ctx.font = '600 7px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('DUAL-TRACE SCOPE', sx + 9, sy + 13);
  ctx.restore();

  // ── Middle-Right Module: LUFS OLED Readouts ──
  const lx = 128;
  const ly = 156;
  const lw = 170;
  const lh = 68;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(lx, ly, lw, lh, 12);
  ctx.fillStyle = '#050811';
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const fmtLufs = (v: number) => (v <= -45 ? '-∞' : `${v.toFixed(1)}`);

  // Momentary
  ctx.fillStyle = 'rgba(148, 163, 184, 0.68)';
  ctx.font = '600 7px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MOMENTARY (LUFS-M)', lx + 12, ly + 17);
  ctx.fillStyle = lufsMomentary > -10 ? '#f59e0b' : accent;
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(fmtLufs(lufsMomentary), lx + 12, ly + 40);

  // Short-Term
  ctx.fillStyle = 'rgba(148, 163, 184, 0.68)';
  ctx.font = '600 7px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('SHORT-TERM', lx + lw - 12, ly + 17);
  ctx.fillStyle = '#c4b5fd';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(fmtLufs(lufsShortTerm), lx + lw - 12, ly + 40);

  ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
  ctx.font = '500 7px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('EBU R128 TARGET · -14.0 LUFS', lx + lw / 2, ly + 58);
  ctx.restore();

  // ── Bottom Module: Stereo Phase Correlation Meter (-1 … 0 … +1) ──
  const px = 22;
  const py = 234;
  const pw = 276;
  const ph = 64;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 12);
  ctx.fillStyle = '#050811';
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = 'rgba(171, 201, 255, 0.68)';
  ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('PHASE CORRELATION', px + 14, py + 17);

  ctx.fillStyle = correlation >= 0 ? '#34d399' : '#fb7185';
  ctx.textAlign = 'right';
  ctx.fillText(`${correlation >= 0 ? '+' : ''}${correlation.toFixed(2)}`, px + pw - 14, py + 17);

  // Track bar
  const trackX = px + 14;
  const trackY = py + 28;
  const trackW = pw - 28;
  const trackH = 10;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.roundRect(trackX, trackY, trackW, trackH, 5);
  ctx.fill();

  const centerX = trackX + trackW / 2;
  const indicatorX = centerX + correlation * (trackW / 2 - 4);
  const fillStart = Math.min(centerX, indicatorX);
  const fillWidth = Math.abs(indicatorX - centerX);

  const corrGrad = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0);
  corrGrad.addColorStop(0, '#fb7185');
  corrGrad.addColorStop(0.5, accent);
  corrGrad.addColorStop(1, '#34d399');
  ctx.fillStyle = corrGrad;
  ctx.beginPath();
  ctx.roundRect(fillStart, trackY, Math.max(2, fillWidth), trackH, 4);
  ctx.fill();

  // Center zero notch
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(centerX - 0.75, trackY - 2, 1.5, trackH + 4);

  // Glowing cursor dot
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(indicatorX, trackY + trackH / 2, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
  ctx.font = '600 7px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('-1 OUT', trackX, py + 53);
  ctx.textAlign = 'center';
  ctx.fillText('0 STEREO', centerX, py + 53);
  ctx.textAlign = 'right';
  ctx.fillText('+1 MONO OK', trackX + trackW, py + 53);
  ctx.restore();

  ctx.restore();
}
