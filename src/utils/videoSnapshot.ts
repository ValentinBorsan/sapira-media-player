import { formatTime } from './format';

function sanitizeFileName(raw: string): string {
  return (raw || 'video')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'video';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Steps a video element forward or backward by N frames (default 30fps = ~33.33ms).
 */
export function stepVideoFrame(video: HTMLVideoElement, deltaFrames: number, fps = 30): number {
  if (!video.paused) {
    video.pause();
  }
  const dur = Number.isFinite(video.duration) ? video.duration : 0;
  const frameStep = 1 / Math.max(15, Math.min(120, fps));
  const next = Math.max(0, Math.min(dur > 0 ? dur : Infinity, video.currentTime + deltaFrames * frameStep));
  video.currentTime = next;
  return next;
}

/**
 * Captures the current video frame at full native resolution as a PNG download.
 */
export async function captureVideoSnapshot(
  video: HTMLVideoElement,
  title: string
): Promise<boolean> {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return false;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.drawImage(video, 0, 0, w, h);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) return false;

  const tc = formatTime(video.currentTime || 0).replace(/:/g, '-');
  triggerBlobDownload(blob, `Sapira-${sanitizeFileName(title)}-${tc}.png`);
  return true;
}

/**
 * Generates an Aurora Glass 3x3 or 4x4 video Contact Sheet PNG with timestamps.
 */
export async function generateVideoContactSheet(
  videoSrc: string,
  title: string,
  durationSec: number,
  cols = 3,
  rows = 3
): Promise<boolean> {
  if (!videoSrc || !Number.isFinite(durationSec) || durationSec <= 1) return false;

  const probeVideo = document.createElement('video');
  probeVideo.muted = true;
  probeVideo.playsInline = true;
  probeVideo.preload = 'auto';
  probeVideo.crossOrigin = 'anonymous';
  probeVideo.src = videoSrc;

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 8000);
    probeVideo.onloadedmetadata = () => {
      clearTimeout(timer);
      resolve();
    };
    probeVideo.onerror = () => {
      clearTimeout(timer);
      reject(new Error('load-error'));
    };
  });

  const vw = probeVideo.videoWidth || 1280;
  const vh = probeVideo.videoHeight || 720;
  const aspect = vw / vh;

  const tileW = 360;
  const tileH = Math.round(tileW / aspect);
  const pad = 18;
  const gap = 12;
  const headerH = 68;
  const canvasW = pad * 2 + cols * tileW + (cols - 1) * gap;
  const canvasH = headerH + pad + rows * tileH + (rows - 1) * gap + pad;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Obsidian Aurora Glass sheet backdrop
  const bg = ctx.createLinearGradient(0, 0, canvasW, canvasH);
  bg.addColorStop(0, '#0d1224');
  bg.addColorStop(1, '#05070f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Header
  ctx.fillStyle = '#abc9ff';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('SAPIRA MEDIA PLAYER · VIDEO CONTACT SHEET', pad, 26);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(title.slice(0, 68), pad, 52);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${vw}×${vh} · ${formatTime(durationSec)}`, canvasW - pad, 50);
  ctx.textAlign = 'left';

  const total = cols * rows;
  for (let i = 0; i < total; i++) {
    const frac = (i + 0.5) / total;
    const targetTime = Math.min(durationSec - 0.25, Math.max(0.2, frac * durationSec));

    await new Promise<void>((resolve) => {
      const t = setTimeout(() => resolve(), 2200);
      const onSeeked = () => {
        clearTimeout(t);
        probeVideo.removeEventListener('seeked', onSeeked);
        resolve();
      };
      probeVideo.addEventListener('seeked', onSeeked);
      probeVideo.currentTime = targetTime;
    });

    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (tileW + gap);
    const y = headerH + row * (tileH + gap);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, tileW, tileH, 10);
    ctx.clip();
    ctx.drawImage(probeVideo, x, y, tileW, tileH);

    // Timestamp pill in bottom-right of each tile
    const label = formatTime(targetTime);
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(5, 8, 18, 0.8)';
    ctx.beginPath();
    ctx.roundRect(x + tileW - tw - 8, y + tileH - 26, tw, 19, 6);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(label, x + tileW - tw - 1, y + tileH - 13);
    ctx.restore();

    ctx.strokeStyle = 'rgba(171, 201, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, tileW, tileH, 10);
    ctx.stroke();
  }

  probeVideo.removeAttribute('src');
  probeVideo.load();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) return false;

  triggerBlobDownload(blob, `Sapira-ContactSheet-${sanitizeFileName(title)}.png`);
  return true;
}
