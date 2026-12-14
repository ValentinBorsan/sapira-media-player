export interface SpectrumRackSignal {
  time: number;
  kick: number;
  mid: number;
  treble: number;
  moving: boolean;
  accent?: string;
}

const BAND_COUNT = 16;
const barLevels = new Float32Array(BAND_COUNT);
const peakCaps = new Float32Array(BAND_COUNT);

export function paintSpectrumRackStage(canvas: HTMLCanvasElement, signal: SpectrumRackSignal): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const accent = signal.accent || '#abc9ff';

  ctx.save();
  ctx.scale(canvas.width / 320, canvas.height / 320);

  // Dark brushed studio chassis
  const bg = ctx.createLinearGradient(0, 0, 320, 320);
  bg.addColorStop(0, '#12172a');
  bg.addColorStop(0.55, '#090d1a');
  bg.addColorStop(1, '#05070f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 320, 320);

  // Outer rack border
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(12, 12, 296, 296, 18);
  ctx.stroke();

  // Header legend
  ctx.fillStyle = 'rgba(171, 201, 255, 0.58)';
  ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SAPIRA STUDIO · 16-BAND RTA & VECTORSCOPE', 160, 27);

  // Top Module: 16-Band Segmented LED Analyzer
  const ax = 22;
  const ay = 38;
  const aw = 276;
  const ah = 128;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ax, ay, aw, ah, 12);
  ctx.fillStyle = '#050812';
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.22)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.clip();

  // Subtle horizontal dB gridlines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let row = 1; row < 4; row++) {
    const gy = ay + (ah * row) / 4;
    ctx.beginPath();
    ctx.moveTo(ax, gy);
    ctx.lineTo(ax + aw, gy);
    ctx.stroke();
  }

  const innerPadX = 12;
  const innerPadTop = 14;
  const innerPadBot = 18;
  const plotW = aw - innerPadX * 2;
  const plotH = ah - innerPadTop - innerPadBot;
  const segCount = 14;
  const colW = plotW / BAND_COUNT;
  const barW = colW - 4;
  const segH = plotH / segCount - 1.5;

  for (let i = 0; i < BAND_COUNT; i++) {
    const normIdx = i / (BAND_COUNT - 1);
    const bandWeight =
      normIdx < 0.3
        ? signal.kick * (1.05 - normIdx * 0.4)
        : normIdx < 0.72
          ? signal.mid * (0.95 + Math.sin(normIdx * 9 + signal.time * 4.5) * 0.18)
          : signal.treble * (0.92 + Math.cos(normIdx * 11 - signal.time * 6.2) * 0.22);
    const ripple = signal.moving
      ? 0.08 + 0.14 * Math.abs(Math.sin(signal.time * (5.2 + i * 0.65) + i * 1.1))
      : 0;
    const target = signal.moving ? Math.min(1, Math.max(0.04, bandWeight * 0.92 + ripple)) : 0;

    barLevels[i] += (target - barLevels[i]) * (target > barLevels[i] ? 0.42 : 0.16);
    if (barLevels[i] >= peakCaps[i]) {
      peakCaps[i] = barLevels[i];
    } else {
      peakCaps[i] = Math.max(0, peakCaps[i] - 0.012);
    }

    const litSegs = Math.round(barLevels[i] * segCount);
    const capSeg = Math.min(segCount - 1, Math.floor(peakCaps[i] * segCount));
    const bx = ax + innerPadX + i * colW + 2;

    for (let s = 0; s < segCount; s++) {
      const sy = ay + innerPadTop + plotH - (s + 1) * (segH + 1.5);
      const isLit = s < litSegs;
      const isCap = signal.moving && peakCaps[i] > 0.05 && s === capSeg;
      const frac = s / (segCount - 1);

      if (isCap) {
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = accent;
        ctx.shadowBlur = 6;
      } else if (isLit) {
        ctx.fillStyle =
          frac > 0.84
            ? '#f87171'
            : frac > 0.62
              ? '#c084fc'
              : frac > 0.32
                ? accent
                : '#38bdf8';
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.shadowBlur = 0;
      }
      ctx.beginPath();
      ctx.roundRect(bx, sy, barW, segH, 1.5);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  // Frequency labels along bottom
  ctx.fillStyle = 'rgba(180, 195, 225, 0.5)';
  ctx.font = '600 7px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  const freqLabels: Array<[number, string]> = [
    [0, '32'],
    [3, '125'],
    [7, '500'],
    [11, '2k'],
    [15, '16k'],
  ];
  for (const [idx, lbl] of freqLabels) {
    ctx.fillText(lbl, ax + innerPadX + idx * colW + colW / 2, ay + ah - 6);
  }
  ctx.restore();

  // Bottom Module: Stereo Phase Vectorscope (Lissajous)
  const vx = 22;
  const vy = 176;
  const vw = 276;
  const vh = 120;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(vx, vy, vw, vh, 12);
  ctx.fillStyle = '#050812';
  ctx.fill();
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.22)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.clip();

  const cx = vx + vw / 2;
  const cy = vy + vh / 2;
  const r = 46;

  // Polar reticle
  ctx.strokeStyle = 'rgba(171, 201, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  // Diagonal L / R axes
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.85, cy - r * 0.85);
  ctx.lineTo(cx + r * 0.85, cy + r * 0.85);
  ctx.moveTo(cx + r * 0.85, cy - r * 0.85);
  ctx.lineTo(cx - r * 0.85, cy + r * 0.85);
  ctx.stroke();

  // Lissajous stereo cloud trace
  const energy = signal.moving ? 0.22 + signal.kick * 0.45 + signal.mid * 0.33 : 0.05;
  ctx.beginPath();
  const steps = 140;
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const f1 = 2 + Math.floor((signal.kick * 2 + 1) % 3);
    const f2 = 3 + Math.floor((signal.treble * 2 + 1) % 3);
    const lx = Math.sin(theta * f1 + signal.time * 3.1) * r * energy;
    const ly = Math.cos(theta * f2 - signal.time * 2.4 + signal.mid * 2.5) * r * energy;
    const px = cx + lx;
    const py = cy + ly;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.shadowColor = '#c084fc';
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Reticle markings
  ctx.fillStyle = 'rgba(171, 201, 255, 0.52)';
  ctx.font = '600 7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('L', cx - r - 12, cy - r + 10);
  ctx.textAlign = 'right';
  ctx.fillText('R', cx + r + 12, cy - r + 10);
  ctx.textAlign = 'left';
  ctx.fillText('VECTORSCOPE · PHASE', vx + 10, vy + 13);
  ctx.textAlign = 'right';
  ctx.fillText(signal.moving ? '+0.88 CORR' : 'IDLE', vx + vw - 10, vy + 13);

  ctx.restore();
  ctx.restore();
}
