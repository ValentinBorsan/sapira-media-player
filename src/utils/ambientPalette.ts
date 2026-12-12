export interface AmbientPalette {
  accent: [number, number, number];
  accent2: [number, number, number];
  art: string;
  wash: string;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

export function rgbHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

let sharedCanvas: HTMLCanvasElement | null = null;
let sharedCtx: CanvasRenderingContext2D | null = null;

export function extractPaletteFromDrawable(source: CanvasImageSource): AmbientPalette | null {
  try {
    if (!sharedCanvas) {
      sharedCanvas = document.createElement('canvas');
      sharedCanvas.width = 32;
      sharedCanvas.height = 32;
      sharedCtx = sharedCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!sharedCtx) return null;
    sharedCtx.clearRect(0, 0, 32, 32);
    sharedCtx.drawImage(source, 0, 0, 32, 32);
    const { data } = sharedCtx.getImageData(0, 0, 32, 32);

    const buckets = Array.from({ length: 12 }, () => ({ weight: 0, hSum: 0, sSum: 0 }));
    let totalChroma = 0;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (l < 0.08 || l > 0.94 || s < 0.12) continue;
      const weight = s * (1 - Math.abs(l - 0.5) * 1.35);
      if (weight <= 0) continue;
      const idx = Math.min(11, Math.floor(h / 30));
      buckets[idx].weight += weight;
      buckets[idx].hSum += h * weight;
      buckets[idx].sSum += s * weight;
      totalChroma += weight;
    }

    if (totalChroma < 1.5) {
      return {
        accent: [225, 231, 239],
        accent2: [186, 230, 253],
        art: '#262c3a',
        wash: '#1e2230',
      };
    }

    buckets.sort((a, b) => b.weight - a.weight);
    const primary = buckets[0];
    const baseHue = primary.hSum / primary.weight;
    const baseSat = Math.min(0.88, Math.max(0.58, (primary.sSum / primary.weight) * 1.15));
    const secondBucket = buckets[1]?.weight > primary.weight * 0.28 ? buckets[1] : null;
    const secondHue = secondBucket ? secondBucket.hSum / secondBucket.weight : (baseHue + 34) % 360;

    return {
      accent: hslToRgb(baseHue, baseSat, 0.78),
      accent2: hslToRgb(secondHue, Math.min(0.9, baseSat * 1.05), 0.74),
      art: rgbHex(hslToRgb(baseHue, Math.min(0.55, baseSat * 0.75), 0.22)),
      wash: rgbHex(hslToRgb(baseHue, Math.min(0.5, baseSat * 0.7), 0.16)),
    };
  } catch {
    return null;
  }
}

export function extractPaletteFromImageUrl(url: string): Promise<AmbientPalette | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(extractPaletteFromDrawable(img));
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

const AMBIENT_STYLE_PROPS = [
  '--accent',
  '--accent-rgb',
  '--accent-2',
  '--accent-2-rgb',
  '--art',
  '--wash',
  '--prism-cyan',
  '--prism-violet',
  '--prism-gradient',
  '--prism-beam',
];

export function applyAmbientCssVars(el: HTMLElement | null, palette: AmbientPalette | null): void {
  if (!el) return;
  if (!palette) {
    AMBIENT_STYLE_PROPS.forEach((p) => el.style.removeProperty(p));
    return;
  }
  const c1 = rgbHex(palette.accent);
  const c2 = rgbHex(palette.accent2);
  el.style.setProperty('--accent', c1);
  el.style.setProperty('--accent-rgb', palette.accent.join(', '));
  el.style.setProperty('--accent-2', c2);
  el.style.setProperty('--accent-2-rgb', palette.accent2.join(', '));
  el.style.setProperty('--art', palette.art);
  el.style.setProperty('--wash', palette.wash);
  el.style.setProperty('--prism-cyan', c1);
  el.style.setProperty('--prism-violet', c2);
  el.style.setProperty('--prism-gradient', `linear-gradient(135deg, ${c2} 0%, ${c1} 100%)`);
  el.style.setProperty('--prism-beam', `linear-gradient(90deg, ${c2} 0%, ${c1} 100%)`);
}
