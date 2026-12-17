export interface HoloCoreSignal {
  time: number;
  kick: number;
  mid: number;
  treble: number;
  moving: boolean;
  accent?: string;
}

const SPIKES = 48;
const spikeLevels = new Float32Array(SPIKES);

export function paintHoloCoreStage(canvas: HTMLCanvasElement, signal: HoloCoreSignal): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const t = signal.time || 0;
  const kick = Math.max(0, Math.min(1, signal.kick || 0));
  const mid = Math.max(0, Math.min(1, signal.mid || 0));
  const treble = Math.max(0, Math.min(1, signal.treble || 0));
  const active = signal.moving;
  const cx = 160;
  const cy = 160;

  ctx.save();
  ctx.scale(canvas.width / 320, canvas.height / 320);

  // 1. Deep void space obsidian + radial plasma nebula
  const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, 190);
  bg.addColorStop(0, `rgba(14, 34, 68, ${0.95})`);
  bg.addColorStop(0.45, '#050b1c');
  bg.addColorStop(1, '#02040a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 320, 320);

  // Subtle plasma bloom responding to bass/mid
  const cyanBloom = ctx.createRadialGradient(cx - 28, cy - 22, 4, cx - 28, cy - 22, 125);
  cyanBloom.addColorStop(0, `rgba(0, 245, 255, ${0.14 + kick * 0.22})`);
  cyanBloom.addColorStop(1, 'rgba(0, 245, 255, 0)');
  ctx.fillStyle = cyanBloom;
  ctx.fillRect(0, 0, 320, 320);

  const magBloom = ctx.createRadialGradient(cx + 34, cy + 28, 4, cx + 34, cy + 28, 125);
  magBloom.addColorStop(0, `rgba(255, 43, 214, ${0.12 + mid * 0.2})`);
  magBloom.addColorStop(1, 'rgba(255, 43, 214, 0)');
  ctx.fillStyle = magBloom;
  ctx.fillRect(0, 0, 320, 320);

  // 2. Subtle holographic blueprint grid
  ctx.strokeStyle = 'rgba(0, 245, 255, 0.055)';
  ctx.lineWidth = 0.7;
  for (let p = 20; p < 320; p += 20) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 320);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(320, p);
    ctx.stroke();
  }

  // 3. Drifting holographic dust particles
  for (let i = 0; i < 24; i++) {
    const angle = i * 2.39996 + t * (0.14 + (i % 4) * 0.05);
    const orbit = 38 + ((i * 19 + t * 8) % 116);
    const px = cx + Math.cos(angle) * orbit;
    const py = cy + Math.sin(angle) * orbit;
    const alpha = 0.22 + (i % 3) * 0.14 + treble * 0.35;
    ctx.fillStyle = i % 2 === 0 ? `rgba(0, 245, 255, ${alpha})` : `rgba(255, 43, 214, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, 0.9 + (i % 2) * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Outer segmented telemetry ring (clockwise)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t * 0.22);
  const outerR = 114 + kick * 5;
  ctx.strokeStyle = 'rgba(0, 245, 255, 0.32)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const len = i % 3 === 0 ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (outerR - len), Math.sin(a) * (outerR - len));
    ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
    ctx.stroke();
  }
  // 4 arc segments
  ctx.strokeStyle = 'rgba(0, 245, 255, 0.65)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    const start = k * (Math.PI / 2) + 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, outerR + 4, start, start + 0.95);
    ctx.stroke();
  }
  ctx.restore();

  // 5. Mid counter-rotating plasma-magenta gyroscope ring with orbital nodes
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-t * 0.45);
  const midR = 92 + mid * 4;
  ctx.strokeStyle = 'rgba(255, 43, 214, 0.48)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, midR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let n = 0; n < 3; n++) {
    const a = (n / 3) * Math.PI * 2;
    const nx = Math.cos(a) * midR;
    const ny = Math.sin(a) * midR;
    ctx.fillStyle = '#ff2bd6';
    ctx.shadowColor = '#ff2bd6';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(nx, ny, 3 + kick * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();

  // 6. Radial 48-spike holographic laser spectrum ring
  const baseR = 58 + kick * 6;
  for (let i = 0; i < SPIKES; i++) {
    const ratio = i / SPIKES;
    const wave =
      Math.sin(t * 5.2 + i * 0.55) * 0.35 +
      Math.cos(t * 3.1 - i * 0.9) * 0.25 +
      0.4;
    const bandEnergy =
      ratio < 0.33 ? kick : ratio < 0.66 ? mid : treble;
    const target = active
      ? Math.min(1, 0.1 + bandEnergy * 0.85 * (0.55 + wave * 0.65))
      : 0.08 + Math.sin(t * 1.4 + i * 0.4) * 0.04;
    spikeLevels[i] += (target - spikeLevels[i]) * 0.28;

    const a = ratio * Math.PI * 2 - Math.PI / 2;
    const len = 5 + spikeLevels[i] * 30;
    const x1 = cx + Math.cos(a) * baseR;
    const y1 = cy + Math.sin(a) * baseR;
    const x2 = cx + Math.cos(a) * (baseR + len);
    const y2 = cy + Math.sin(a) * (baseR + len);

    const hue = 185 + ratio * 125; // cyan -> violet -> magenta
    ctx.strokeStyle = `hsla(${hue}, 100%, 62%, ${0.45 + spikeLevels[i] * 0.55})`;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // 7. Central Quantum Hex-Prism Reactor Core
  ctx.save();
  ctx.translate(cx, cy);
  const coreR = 38 + kick * 7;

  const coreGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, coreR + 12);
  coreGlow.addColorStop(0, `rgba(224, 254, 255, ${0.82 + kick * 0.18})`);
  coreGlow.addColorStop(0.35, `rgba(0, 245, 255, ${0.5 + kick * 0.3})`);
  coreGlow.addColorStop(0.7, `rgba(139, 92, 246, ${0.32 + mid * 0.25})`);
  coreGlow.addColorStop(1, 'rgba(255, 43, 214, 0)');
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(0, 0, coreR + 12, 0, Math.PI * 2);
  ctx.fill();

  // Outer rotating hexagon
  ctx.save();
  ctx.rotate(t * 0.65);
  ctx.strokeStyle = 'rgba(0, 245, 255, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * coreR;
    const y = Math.sin(a) * coreR;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Inner counter-rotating hexagon
  ctx.save();
  ctx.rotate(-t * 0.95);
  const innerHexR = coreR * 0.62;
  ctx.strokeStyle = 'rgba(255, 43, 214, 0.85)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * innerHexR;
    const y = Math.sin(a) * innerHexR;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Live horizontal plasma oscilloscope slicing through core
  ctx.strokeStyle = '#e6fbff';
  ctx.shadowColor = '#00f5ff';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = -coreR * 0.9; x <= coreR * 0.9; x += 2) {
    const norm = x / (coreR * 0.9);
    const env = Math.cos(norm * (Math.PI / 2));
    const amp = active ? (5 + kick * 13 + treble * 7) * env : 2.5 * env;
    const y = Math.sin(norm * 8 + t * 9) * amp * 0.7 + Math.sin(norm * 17 - t * 14) * amp * 0.3;
    if (x === -coreR * 0.9) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();

  // 8. Corner L-Bracket HUD Reticle & Telemetry Labels
  ctx.strokeStyle = 'rgba(0, 245, 255, 0.65)';
  ctx.lineWidth = 1.6;
  const pad = 14;
  const brk = 14;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(pad, pad + brk);
  ctx.lineTo(pad, pad);
  ctx.lineTo(pad + brk, pad);
  ctx.stroke();
  // Top-right
  ctx.beginPath();
  ctx.moveTo(320 - pad - brk, pad);
  ctx.lineTo(320 - pad, pad);
  ctx.lineTo(320 - pad, pad + brk);
  ctx.stroke();
  // Bottom-left
  ctx.strokeStyle = 'rgba(255, 43, 214, 0.65)';
  ctx.beginPath();
  ctx.moveTo(pad, 320 - pad - brk);
  ctx.lineTo(pad, 320 - pad);
  ctx.lineTo(pad + brk, 320 - pad);
  ctx.stroke();
  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(320 - pad - brk, 320 - pad);
  ctx.lineTo(320 - pad, 320 - pad);
  ctx.lineTo(320 - pad, 320 - pad - brk);
  ctx.stroke();

  // Telemetry text
  ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(0, 245, 255, 0.8)';
  ctx.textAlign = 'left';
  ctx.fillText('HOLOCORE // 2099', 22, 26);

  ctx.textAlign = 'right';
  ctx.fillStyle = active ? 'rgba(52, 211, 153, 0.9)' : 'rgba(154, 216, 232, 0.6)';
  ctx.fillText(active ? '● SYNC LIVE' : '○ STANDBY', 298, 26);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(154, 216, 232, 0.72)';
  const energyPct = Math.round(((kick + mid + treble) / 3) * 100);
  ctx.fillText(`FLUX ${String(energyPct).padStart(2, '0')}%`, 22, 300);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 43, 214, 0.82)';
  ctx.fillText(`SUB ${Math.round(kick * 100)}% · HI ${Math.round(treble * 100)}%`, 298, 300);

  ctx.restore();
}
