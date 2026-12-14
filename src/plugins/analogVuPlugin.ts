export interface AnalogVuSignal {
  time: number;
  kick: number;
  mid: number;
  treble: number;
  moving: boolean;
  accent?: string;
}

// Persistent needle ballistic state for realistic mechanical inertia
let needleL = 0;
let needleR = 0;
let peakHoldL = 0;
let peakHoldR = 0;

function drawVuDial(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  level: number,
  peakHold: number,
  channelLabel: string,
  accent: string
) {
  // Meter recess
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  const bg = ctx.createRadialGradient(x + w * 0.5, y + h * 0.85, 8, x + w * 0.5, y + h * 0.55, w * 0.78);
  bg.addColorStop(0, `rgba(171, 201, 255, ${0.18 + level * 0.14})`);
  bg.addColorStop(0.58, '#0c1528');
  bg.addColorStop(1, '#060a14');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.clip();

  const cx = x + w * 0.5;
  const cy = y + h * 1.06;
  const r = h * 0.82;
  const startAngle = -Math.PI * 0.78;
  const endAngle = -Math.PI * 0.22;
  const zeroAngle = startAngle + (endAngle - startAngle) * 0.74;

  // Normal arc (-20..0 dB)
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, zeroAngle);
  ctx.strokeStyle = 'rgba(216, 232, 255, 0.58)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Red peak arc (0..+3 dB)
  ctx.beginPath();
  ctx.arc(cx, cy, r, zeroAngle, endAngle);
  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Scale ticks & labels
  const ticks: Array<[number, string, boolean]> = [
    [0.0, '-20', false],
    [0.2, '-10', false],
    [0.4, '-7', false],
    [0.58, '-3', false],
    [0.74, '0', false],
    [0.88, '+1', true],
    [1.0, '+3', true],
  ];
  ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const [frac, label, isRed] of ticks) {
    const a = startAngle + (endAngle - startAngle) * frac;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(cx + cos * (r - 5), cy + sin * (r - 5));
    ctx.lineTo(cx + cos * (r + 3), cy + sin * (r + 3));
    ctx.strokeStyle = isRed ? '#f87171' : 'rgba(216, 232, 255, 0.7)';
    ctx.lineWidth = isRed ? 1.4 : 1;
    ctx.stroke();

    ctx.fillStyle = isRed ? '#fca5a5' : 'rgba(203, 213, 235, 0.78)';
    ctx.fillText(label, cx + cos * (r - 13), cy + sin * (r - 13));
  }

  // Channel & VU legend
  ctx.fillStyle = 'rgba(171, 201, 255, 0.65)';
  ctx.font = '700 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('VU', cx, y + h * 0.58);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(channelLabel, x + 8, y + 11);

  // Peak LED
  const isOver = peakHold > 0.84;
  ctx.beginPath();
  ctx.arc(x + w - 10, y + 11, 3, 0, Math.PI * 2);
  ctx.fillStyle = isOver ? '#ef4444' : 'rgba(255, 255, 255, 0.14)';
  if (isOver) {
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 8;
  }
  ctx.fill();
  ctx.shadowBlur = 0;

  // Needle
  const needleAngle = startAngle + (endAngle - startAngle) * Math.max(0, Math.min(1.04, level));
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * (r + 4), cy + Math.sin(needleAngle) * (r + 4));
  ctx.strokeStyle = level > 0.76 ? '#fca5a5' : accent;
  ctx.lineWidth = 1.8;
  ctx.shadowColor = level > 0.76 ? '#ef4444' : accent;
  ctx.shadowBlur = 6;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Pivot cap
  ctx.beginPath();
  ctx.arc(cx, cy - 2, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#141c30';
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();
}

export function paintAnalogVuStage(canvas: HTMLCanvasElement, signal: AnalogVuSignal): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const accent = signal.accent || '#abc9ff';

  const targetL = signal.moving
    ? Math.min(1, signal.kick * 0.62 + signal.mid * 0.42 + signal.treble * 0.16)
    : 0;
  const stereoOffset = signal.moving ? Math.sin(signal.time * 4.3) * 0.08 : 0;
  const targetR = signal.moving
    ? Math.max(0, Math.min(1, targetL + stereoOffset + (signal.treble - signal.kick) * 0.12))
    : 0;

  // Realistic VU meter ballistics (fast attack, smooth mechanical release)
  needleL += (targetL - needleL) * (targetL > needleL ? 0.34 : 0.12);
  needleR += (targetR - needleR) * (targetR > needleR ? 0.34 : 0.12);
  peakHoldL = targetL > peakHoldL ? targetL : peakHoldL * 0.96;
  peakHoldR = targetR > peakHoldR ? targetR : peakHoldR * 0.96;

  ctx.save();
  ctx.scale(canvas.width / 320, canvas.height / 320);

  // Chassis background
  const backdrop = ctx.createLinearGradient(0, 0, 320, 320);
  backdrop.addColorStop(0, '#141b2d');
  backdrop.addColorStop(0.5, '#0b101e');
  backdrop.addColorStop(1, '#060811');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 320, 320);

  // Outer brushed frame
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(12, 12, 296, 296, 18);
  ctx.stroke();

  // Top Header badge
  ctx.fillStyle = 'rgba(171, 201, 255, 0.55)';
  ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SAPIRA STUDIO · ANALOG VU & SCOPE', 160, 27);

  // Dual Stereo VU Meters
  drawVuDial(ctx, 22, 38, 132, 118, needleL, peakHoldL, 'CH L', accent);
  drawVuDial(ctx, 166, 38, 132, 118, needleR, peakHoldR, 'CH R', accent);

  // Bottom Phosphor Oscilloscope Screen
  const sx = 22;
  const sy = 168;
  const sw = 276;
  const sh = 128;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 12);
  ctx.fillStyle = '#050912';
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.clip();

  // CRT Graticule Grid
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const gx = sx + (sw * i) / 8;
    ctx.beginPath();
    ctx.moveTo(gx, sy);
    ctx.lineTo(gx, sy + sh);
    ctx.stroke();
  }
  for (let j = 1; j < 4; j++) {
    const gy = sy + (sh * j) / 4;
    ctx.beginPath();
    ctx.moveTo(sx, gy);
    ctx.lineTo(sx + sw, gy);
    ctx.stroke();
  }

  // Center axis
  const midY = sy + sh / 2;
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)';
  ctx.beginPath();
  ctx.moveTo(sx, midY);
  ctx.lineTo(sx + sw, midY);
  ctx.stroke();

  // Phosphor Waveform Trace
  const amp = signal.moving ? 8 + needleL * 32 + signal.kick * 16 : 2;
  ctx.beginPath();
  for (let px = 0; px <= sw; px += 2) {
    const norm = px / sw;
    const env = Math.sin(norm * Math.PI);
    const wave1 = Math.sin(norm * 14 + signal.time * 9.5) * (0.55 + signal.kick * 0.45);
    const wave2 = Math.sin(norm * 31 - signal.time * 15.2) * (0.28 + signal.mid * 0.4);
    const wave3 = Math.cos(norm * 62 + signal.time * 22.0) * (0.14 + signal.treble * 0.35);
    const py = midY + (wave1 + wave2 + wave3) * amp * env;
    if (px === 0) ctx.moveTo(sx + px, py);
    else ctx.lineTo(sx + px, py);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Scope micro-label
  ctx.fillStyle = 'rgba(171, 201, 255, 0.48)';
  ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('OSC · 20ms/DIV', sx + 9, sy + 13);
  ctx.textAlign = 'right';
  ctx.fillText(signal.moving ? 'SYNC LOCK' : 'STANDBY', sx + sw - 9, sy + 13);

  ctx.restore();
  ctx.restore();
}
