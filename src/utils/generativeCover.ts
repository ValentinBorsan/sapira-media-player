import { SAPIRA_THEMES, type SapiraLanguage, type SapiraTheme, STRINGS } from './i18n';

export type GenerativeCoverStyle = 'off' | 'bauhaus' | 'topo' | 'spectral' | 'vinyl';

export const GENERATIVE_STYLES: GenerativeCoverStyle[] = [
  'off',
  'bauhaus',
  'topo',
  'spectral',
  'vinyl',
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const coverCache = new Map<string, string>();

export function getGenerativeStyleLabel(
  style: GenerativeCoverStyle,
  language: SapiraLanguage
): string {
  const s = STRINGS[language];
  switch (style) {
    case 'bauhaus':
      return s.coverStyleBauhaus;
    case 'topo':
      return s.coverStyleTopo;
    case 'spectral':
      return s.coverStyleSpectral;
    case 'vinyl':
      return s.coverStyleVinyl;
    default:
      return s.coverArtGen;
  }
}

export function buildGenerativeCover(
  title: string,
  artist: string,
  style: GenerativeCoverStyle,
  theme: SapiraTheme
): string | null {
  if (style === 'off') return null;

  const cleanTitle = (title || 'Sapira').trim();
  const cleanArtist = (artist || 'SAPIRA STUDIO').trim();
  const cacheKey = `${cleanTitle}|${cleanArtist}|${style}|${theme}`;
  const cached = coverCache.get(cacheKey);
  if (cached) return cached;

  const themeSpec = SAPIRA_THEMES.find((t) => t.id === theme) ?? SAPIRA_THEMES[0];
  const [r1, g1, b1] = themeSpec.rgbPrimary;
  const [r2, g2, b2] = themeSpec.rgbSecondary;
  const seed = hashString(`${cleanTitle}|${cleanArtist}|${style}`);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#0b0e1a');
  bg.addColorStop(
    0.55,
    `rgb(${Math.round(r1 * 0.16)}, ${Math.round(g1 * 0.16)}, ${Math.round(b1 * 0.22)})`
  );
  bg.addColorStop(1, '#060811');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  if (style === 'bauhaus') {
    const angle = ((seed % 360) * Math.PI) / 180;
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(angle * 0.15);

    const orb = ctx.createRadialGradient(-40, -50, 12, 0, 0, 210);
    orb.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, 0.92)`);
    orb.addColorStop(0.6, `rgba(${r2}, ${g2}, ${b2}, 0.28)`);
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(0, 0, 195, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(0, 0, 65 + k * 28, (k * 0.7) % Math.PI, Math.PI * 1.35 + k * 0.35);
      ctx.strokeStyle =
        k % 2 === 0 ? `rgba(${r1}, ${g1}, ${b1}, 0.55)` : 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = k === 2 ? 6 : 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(0, -118);
    ctx.lineTo(106, 78);
    ctx.lineTo(-106, 78);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  } else if (style === 'topo') {
    const phase = (seed % 100) * 0.08;
    ctx.lineWidth = 1.6;
    for (let ring = 1; ring <= 14; ring++) {
      const base = ring * 18;
      ctx.beginPath();
      for (let a = 0; a <= 90; a++) {
        const th = (a / 90) * Math.PI * 2;
        const wobble =
          Math.sin(th * 3 + phase + ring * 0.25) * 14 + Math.cos(th * 5 - phase) * 8;
        const rr = base + wobble;
        const x = 256 + Math.cos(th) * rr;
        const y = 256 + Math.sin(th) * rr;
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle =
        ring % 4 === 0
          ? 'rgba(255, 255, 255, 0.62)'
          : `rgba(${r1}, ${g1}, ${b1}, ${(0.18 + (ring / 14) * 0.42).toFixed(2)})`;
      ctx.stroke();
    }
  } else if (style === 'spectral') {
    const glow = ctx.createRadialGradient(256, 224, 30, 256, 224, 220);
    glow.addColorStop(0, 'rgba(255,255,255,0.95)');
    glow.addColorStop(0.28, `rgba(${r1}, ${g1}, ${b1}, 0.85)`);
    glow.addColorStop(0.62, `rgba(${r2}, ${g2}, ${b2}, 0.28)`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 512, 512);

    ctx.beginPath();
    ctx.arc(266, 232, 92, 0, Math.PI * 2);
    ctx.fillStyle = '#080a14';
    ctx.fill();

    ctx.save();
    ctx.translate(256, 240);
    ctx.rotate(-0.34);
    ctx.beginPath();
    ctx.ellipse(0, 0, 205, 52, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  } else if (style === 'vinyl') {
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let g = 64; g < 512; g += 64) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 512);
      ctx.moveTo(0, g);
      ctx.lineTo(512, g);
      ctx.stroke();
    }

    const bars = 24;
    for (let i = 0; i < bars; i++) {
      const hVal = 28 + (hashString(`${seed}:${i}`) % 160);
      const x = 56 + i * 17;
      const grad = ctx.createLinearGradient(0, 290 - hVal, 0, 290);
      grad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, 0.95)`);
      grad.addColorStop(1, `rgba(${r2}, ${g2}, ${b2}, 0.22)`);
      ctx.fillStyle = grad;
      ctx.fillRect(x, 290 - hVal, 10, hVal);
    }
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('SAPIRA · HI-RES EDITION', 38, 52);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 400 34px Georgia, serif';
  const clippedTitle = cleanTitle.length > 22 ? `${cleanTitle.slice(0, 21)}…` : cleanTitle;
  ctx.fillText(clippedTitle, 38, 446);

  ctx.fillStyle = `rgb(${r1}, ${g1}, ${b1})`;
  ctx.font = '500 16px system-ui, -apple-system, sans-serif';
  const clippedArtist = cleanArtist.length > 30 ? `${cleanArtist.slice(0, 29)}…` : cleanArtist;
  ctx.fillText(clippedArtist.toUpperCase(), 38, 474);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 472);

  const dataUrl = canvas.toDataURL('image/png');
  if (coverCache.size > 24) {
    const oldest = coverCache.keys().next().value;
    if (oldest) coverCache.delete(oldest);
  }
  coverCache.set(cacheKey, dataUrl);
  return dataUrl;
}
