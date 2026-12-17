import {
  Camera,
  Check,
  Copy,
  Crop,
  Download,
  FlipHorizontal2,
  Frame,
  Pipette,
  Redo2,
  RotateCcw,
  RotateCw,
  ScanEye,
  Search,
  ShieldCheck,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import type { PointerEvent } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaTrack } from '../types/media';
import { tr } from '../utils/i18n';

type FilmPresetId = 'none' | 'portra' | 'velvia' | 'ilford' | 'cinestill' | 'matte' | 'noir';
type FrameStyleId = 'none' | 'white' | 'black' | 'polaroid';
type WatermarkPos = 'br' | 'bl' | 'tr' | 'center';
type Format = 'png' | 'jpg' | 'webp';
type Box = { x: number; y: number; width: number; height: number };
type PhotoTab = 'adjust' | 'film' | 'inspect' | 'export';

const FILM_PRESETS: Array<{ id: FilmPresetId; label: string; filter: string; tint?: string }> = [
  { id: 'none', label: 'Original', filter: '' },
  {
    id: 'portra',
    label: 'Portra 400',
    filter: 'contrast(1.06) saturate(1.12) sepia(0.14) brightness(1.03)',
    tint: 'rgba(255, 224, 185, 0.08)',
  },
  {
    id: 'velvia',
    label: 'Velvia 50',
    filter: 'contrast(1.18) saturate(1.42) brightness(0.98)',
    tint: 'rgba(56, 189, 248, 0.05)',
  },
  {
    id: 'ilford',
    label: 'Ilford B&W',
    filter: 'grayscale(1) contrast(1.22) brightness(1.02)',
  },
  {
    id: 'cinestill',
    label: 'CineStill 800T',
    filter: 'contrast(1.12) saturate(1.16) hue-rotate(-8deg)',
    tint: 'rgba(0, 212, 255, 0.09)',
  },
  {
    id: 'matte',
    label: 'Matte Vintage',
    filter: 'contrast(0.9) saturate(0.86) sepia(0.22) brightness(1.06)',
    tint: 'rgba(245, 214, 174, 0.1)',
  },
  {
    id: 'noir',
    label: 'Noir Cinema',
    filter: 'grayscale(1) contrast(1.45) brightness(0.92)',
  },
];

const initialEdits = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  rotation: 0,
  straighten: 0,
  mirror: false,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  vignette: 0,
  filmPreset: 'none' as FilmPresetId,
  filmGrain: 0,
  frameStyle: 'none' as FrameStyleId,
};

type Edits = typeof initialEdits;

const MAX_EXPORT_PIXELS = 32_000_000;
const MAX_EXPORT_EDGE = 8192;
const fullBox: Box = { x: 0, y: 0, width: 1, height: 1 };

interface ExifInfo {
  make?: string;
  model?: string;
  date?: string;
  iso?: number;
  aperture?: string;
  shutter?: string;
  focalLength?: string;
  hasGps?: boolean;
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function parseJpegExif(buffer: ArrayBuffer): ExifInfo {
  const d = new DataView(buffer);
  if (d.byteLength < 12 || d.getUint16(0) !== 0xffd8) return {};
  try {
    for (let p = 2; p + 4 <= d.byteLength; ) {
      if (d.getUint8(p) !== 0xff) break;
      const marker = d.getUint8(p + 1);
      if (marker === 0xda || marker === 0xd9) break;
      const len = d.getUint16(p + 2);
      if (len < 2 || p + 2 + len > d.byteLength) break;
      if (marker === 0xe1 && len >= 16 && d.getUint32(p + 4) === 0x45786966 && d.getUint16(p + 8) === 0) {
        const base = p + 10;
        const end = p + 2 + len;
        const le = d.getUint16(base) === 0x4949;
        if (!le && d.getUint16(base) !== 0x4d4d) return {};
        const u16 = (o: number) => d.getUint16(o, le);
        const u32 = (o: number) => d.getUint32(o, le);
        if (u16(base + 2) !== 42) return {};
        const out: ExifInfo = {};
        let exifSub = 0;
        const readRational = (valOff: number) => {
          const at = base + u32(valOff);
          if (at < base || at + 8 > end) return 0;
          const num = u32(at);
          const den = u32(at + 4);
          return den ? num / den : 0;
        };
        const walk = (offset: number, root: boolean) => {
          if (!offset) return;
          const start = base + offset;
          if (start + 2 > end) return;
          const count = Math.min(u16(start), 128);
          for (let i = 0; i < count; i++) {
            const e = start + 2 + i * 12;
            if (e + 12 > end) break;
            const tag = u16(e);
            const type = u16(e + 2);
            const n = u32(e + 4);
            if (root && tag === 0x8769 && type === 4 && n === 1) {
              exifSub = u32(e + 8);
              continue;
            }
            if (root && tag === 0x8825) {
              out.hasGps = true;
              continue;
            }
            if (type === 2 && n > 0 && n <= 256) {
              const at = n <= 4 ? e + 8 : base + u32(e + 8);
              if (at < base || at + n > end) continue;
              const str = new TextDecoder()
                .decode(new Uint8Array(buffer, at, n))
                .replace(/\0.*$/s, '')
                .trim();
              if (root && tag === 271) out.make = str;
              else if (root && tag === 272) out.model = str;
              else if (!root && tag === 36867) out.date = str;
            } else if (!root && tag === 34855 && n === 1 && (type === 3 || type === 4)) {
              out.iso = type === 3 ? u16(e + 8) : u32(e + 8);
            } else if (!root && tag === 0x829d) {
              const f = readRational(e + 8);
              if (f > 0) out.aperture = `f/${f.toFixed(1).replace(/\.0$/, '')}`;
            } else if (!root && tag === 0x829a) {
              const exp = readRational(e + 8);
              if (exp > 0) out.shutter = exp >= 1 ? `${exp.toFixed(1)}s` : `1/${Math.round(1 / exp)}s`;
            } else if (!root && tag === 0x920a) {
              const fl = readRational(e + 8);
              if (fl > 0) out.focalLength = `${Math.round(fl)}mm`;
            }
          }
        };
        walk(u32(base + 4), true);
        walk(exifSub, false);
        return out;
      }
      p += 2 + len;
    }
  } catch {
    // ignore
  }
  return {};
}

function applyTonePixels(ctx: CanvasRenderingContext2D, w: number, h: number, edits: Edits): void {
  const { temperature, tint, highlights, shadows } = edits;
  if (temperature === 0 && tint === 0 && highlights === 0 && shadows === 0) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const tone = 0.65 * (highlights * l * l + shadows * (1 - l) * (1 - l));
    data[i] = Math.min(255, Math.max(0, r + tone + temperature * 0.32 + tint * 0.13));
    data[i + 1] = Math.min(255, Math.max(0, g + tone - tint * 0.25));
    data[i + 2] = Math.min(255, Math.max(0, b + tone - temperature * 0.32 + tint * 0.13));
  }
  ctx.putImageData(imgData, 0, 0);
}

interface RenderExtras {
  frameCaption?: string;
  watermarkText?: string;
  watermarkPos?: WatermarkPos;
  watermarkOpacity?: number;
}

function renderImage(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  edits: Edits,
  maxEdge: number,
  extras?: RenderExtras
) {
  const left = Math.floor((image.naturalWidth * edits.left) / 100);
  const top = Math.floor((image.naturalHeight * edits.top) / 100);
  const width = Math.max(
    1,
    image.naturalWidth - left - Math.floor((image.naturalWidth * edits.right) / 100)
  );
  const height = Math.max(
    1,
    image.naturalHeight - top - Math.floor((image.naturalHeight * edits.bottom) / 100)
  );
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const drawWidth = Math.max(1, Math.round(width * scale));
  const drawHeight = Math.max(1, Math.round(height * scale));
  const sideways = edits.rotation % 180 !== 0;
  const imgW = sideways ? drawHeight : drawWidth;
  const imgH = sideways ? drawWidth : drawHeight;

  const hasFrame = edits.frameStyle !== 'none';
  const padSide = hasFrame ? Math.round(Math.min(imgW, imgH) * 0.05) : 0;
  const padBottom = hasFrame
    ? edits.frameStyle === 'polaroid'
      ? Math.round(Math.min(imgW, imgH) * 0.15)
      : Math.round(Math.min(imgW, imgH) * 0.1)
    : 0;

  // Render photo into an offscreen buffer first when framed so tone/vignette stay inside photo bounds
  const photoCanvas = hasFrame ? document.createElement('canvas') : canvas;
  photoCanvas.width = imgW;
  photoCanvas.height = imgH;
  const context = photoCanvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas unavailable');

  const preset = FILM_PRESETS.find((p) => p.id === edits.filmPreset) ?? FILM_PRESETS[0];

  context.save();
  context.translate(imgW / 2, imgH / 2);
  const rad = ((edits.rotation + edits.straighten) * Math.PI) / 180;
  context.rotate(rad);
  if (edits.straighten !== 0) {
    const ar = width / height;
    const c = Math.abs(Math.cos((edits.straighten * Math.PI) / 180));
    const s = Math.abs(Math.sin((edits.straighten * Math.PI) / 180));
    const zoom = Math.max(c + s / ar, c + s * ar, 1);
    context.scale(zoom, zoom);
  }
  context.scale(edits.mirror ? -1 : 1, 1);
  const baseFilter = `brightness(${edits.brightness}%) contrast(${edits.contrast}%) saturate(${edits.saturation}%)`;
  context.filter = preset.filter ? `${baseFilter} ${preset.filter}` : baseFilter;
  context.drawImage(image, left, top, width, height, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
  context.restore();

  if (preset.tint) {
    context.fillStyle = preset.tint;
    context.fillRect(0, 0, imgW, imgH);
  }

  applyTonePixels(context, imgW, imgH, edits);

  if (edits.filmGrain > 0) {
    const alpha = (edits.filmGrain / 100) * 0.22;
    context.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    const step = Math.max(2, Math.round(Math.min(imgW, imgH) / 150));
    for (let y = 0; y < imgH; y += step * 2) {
      for (let x = 0; x < imgW; x += step * 2) {
        if (((x * 37 + y * 17) & 7) === 0) {
          context.fillRect(x, y, step, step);
        }
      }
    }
  }

  if (edits.vignette > 0) {
    const cx = imgW / 2;
    const cy = imgH / 2;
    const outer = Math.hypot(cx, cy);
    const grad = context.createRadialGradient(cx, cy, outer * 0.35, cx, cy, outer);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(edits.vignette / 100) * 0.78})`);
    context.fillStyle = grad;
    context.fillRect(0, 0, imgW, imgH);
  }

  // Watermark inside photo bounds
  const wm = extras?.watermarkText?.trim();
  if (wm) {
    context.save();
    const fontSize = Math.max(12, Math.round(imgW * 0.028));
    context.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
    context.fillStyle = `rgba(255,255,255,${((extras?.watermarkOpacity ?? 55) / 100).toFixed(2)})`;
    context.shadowColor = 'rgba(0,0,0,0.65)';
    context.shadowBlur = 6;
    const margin = Math.round(fontSize * 0.9);
    const pos = extras?.watermarkPos ?? 'br';
    if (pos === 'br') {
      context.textAlign = 'right';
      context.textBaseline = 'bottom';
      context.fillText(wm, imgW - margin, imgH - margin);
    } else if (pos === 'bl') {
      context.textAlign = 'left';
      context.textBaseline = 'bottom';
      context.fillText(wm, margin, imgH - margin);
    } else if (pos === 'tr') {
      context.textAlign = 'right';
      context.textBaseline = 'top';
      context.fillText(wm, imgW - margin, margin);
    } else {
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(wm, imgW / 2, imgH / 2);
    }
    context.restore();
  }

  if (hasFrame) {
    canvas.width = imgW + padSide * 2;
    canvas.height = imgH + padSide + padBottom;
    const outCtx = canvas.getContext('2d', { willReadFrequently: true });
    if (!outCtx) throw new Error('Canvas unavailable');
    outCtx.fillStyle = edits.frameStyle === 'black' ? '#0b0e14' : '#f8fafc';
    outCtx.fillRect(0, 0, canvas.width, canvas.height);
    outCtx.drawImage(photoCanvas, padSide, padSide);
    const cap = (extras?.frameCaption || '').trim().slice(0, 80);
    if (cap) {
      const fontSize = Math.max(11, Math.round(padBottom * 0.25));
      outCtx.save();
      outCtx.font = `500 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      outCtx.fillStyle = edits.frameStyle === 'black' ? 'rgba(226,232,240,0.82)' : 'rgba(15,23,42,0.8)';
      outCtx.textAlign = 'center';
      outCtx.textBaseline = 'middle';
      outCtx.fillText(cap, canvas.width / 2, padSide + imgH + padBottom / 2);
      outCtx.restore();
    }
  }
}

function analyzeCanvas(sourceCanvas: HTMLCanvasElement, histCanvas: HTMLCanvasElement | null): string[] {
  const sample = document.createElement('canvas');
  sample.width = 96;
  sample.height = 96;
  const sCtx = sample.getContext('2d', { willReadFrequently: true });
  if (!sCtx) return [];
  sCtx.drawImage(sourceCanvas, 0, 0, 96, 96);
  const data = sCtx.getImageData(0, 0, 96, 96).data;
  const bins = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 120) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      bins[0][r]++;
      bins[1][g]++;
      bins[2][b]++;
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
      const cur = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
      cur.count++;
      cur.r += r;
      cur.g += g;
      cur.b += b;
      buckets.set(key, cur);
    }
  }

  if (histCanvas) {
    const ctx = histCanvas.getContext('2d');
    if (ctx) {
      const w = histCanvas.width;
      const h = histCanvas.height;
      ctx.clearRect(0, 0, w, h);
      let max = 1;
      for (let c = 0; c < 3; c++) {
        for (let i = 4; i < 252; i++) if (bins[c][i] > max) max = bins[c][i];
      }
      const fills = ['#f8717148', '#34d39948', '#60a5fa48'];
      const strokes = ['#f87171', '#34d399', '#60a5fa'];
      bins.forEach((b, idx) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i < 256; i++) {
          ctx.lineTo((i * w) / 255, h - 2 - (h - 4) * Math.sqrt(Math.min(1, b[i] / max)));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = fills[idx];
        ctx.fill();
        ctx.strokeStyle = strokes[idx];
        ctx.lineWidth = 1.1;
        ctx.stroke();
      });
    }
  }

  const sorted = [...buckets.values()].sort((a, b) => b.count - a.count);
  const picked: Array<{ r: number; g: number; b: number }> = [];
  for (const b of sorted) {
    const r = Math.round(b.r / b.count);
    const g = Math.round(b.g / b.count);
    const bl = Math.round(b.b / b.count);
    if (!picked.some((p) => Math.hypot(p.r - r, p.g - g, p.b - bl) < 42)) {
      picked.push({ r, g, b: bl });
      if (picked.length >= 5) break;
    }
  }
  return picked.map((p) => rgbToHex(p.r, p.g, p.b));
}

export function ImageEditor({
  track,
  language,
  onClose,
}: {
  track: MediaTrack;
  language: string;
  onClose: () => void;
}) {
  const [history, setHistory] = useState({ entries: [initialEdits], index: 0 });
  const edits = history.entries[history.index];
  const commit = (next: Edits) =>
    setHistory((state) => ({
      entries: [...state.entries.slice(0, state.index + 1), next],
      index: state.index + 1,
    }));

  const [draftEdits, setDraftEdits] = useState<Edits | null>(null);
  const activeEdits = draftEdits ?? edits;
  const [savedEdits, setSavedEdits] = useState(initialEdits);
  const dirty = (Object.keys(initialEdits) as Array<keyof Edits>).some(
    (k) => activeEdits[k] !== savedEdits[k]
  );

  const [photoTab, setPhotoTab] = useState<PhotoTab>('adjust');
  const [splitPct, setSplitPct] = useState(0);
  const [exif, setExif] = useState<ExifInfo>({});
  const [palette, setPalette] = useState<string[]>([]);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [pickedColor, setPickedColor] = useState<{ hex: string; rgb: string } | null>(null);

  // Focus Loupe (0 = off, 2 = 2x, 4 = 4x)
  const [loupeZoom, setLoupeZoom] = useState<0 | 2 | 4>(0);
  const [loupePos, setLoupePos] = useState<{ x: number; y: number; nx: number; ny: number } | null>(null);

  // Frame caption & watermark
  const [customCaption, setCustomCaption] = useState('');
  const [watermarkText, setWatermarkText] = useState('');
  const [watermarkPos, setWatermarkPos] = useState<WatermarkPos>('br');
  const [watermarkOpacity, setWatermarkOpacity] = useState(55);

  const [confirmClose, setConfirmClose] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [maxEdge, setMaxEdge] = useState(Infinity);
  const [format, setFormat] = useState<Format>('jpg');
  const [quality, setQuality] = useState(92);
  const [compare, setCompare] = useState(false);
  const [crop, setCrop] = useState(false);
  const [ratio, setRatio] = useState(0);
  const [box, setBox] = useState(fullBox);
  const anchor = useRef<{ x: number; y: number } | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const beforeCanvas = useRef<HTMLCanvasElement>(null);
  const histCanvas = useRef<HTMLCanvasElement>(null);
  const loupeCanvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);

  const requestClose = () => {
    if (saving) return;
    if (dirty) setConfirmClose(true);
    else onClose();
  };

  useEffect(() => {
    const source = new Image();
    source.crossOrigin = 'anonymous';
    source.onload = () => setImage(source);
    source.onerror = () =>
      setStatus(
        tr(language, {
          ro: 'Imaginea nu a putut fi pregătită pentru editare.',
          en: 'Unable to load the image for editing.',
          it: "Impossibile caricare l'immagine per la modifica.",
        })
      );
    source.src = track.url;

    fetch(track.url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => {
        if (buf) setExif(parseJpegExif(buf.slice(0, 131072)));
      })
      .catch(() => {});

    return () => {
      source.onload = null;
      source.onerror = null;
    };
  }, [track.url, track.isRemote, language]);

  const autoCaption = useMemo(() => {
    const parts: string[] = [];
    if (exif.model) parts.push(exif.model);
    if (exif.focalLength) parts.push(exif.focalLength);
    if (exif.aperture) parts.push(exif.aperture);
    if (exif.shutter) parts.push(exif.shutter);
    if (exif.iso) parts.push(`ISO ${exif.iso}`);
    if (parts.length === 0 && image) parts.push(`${image.naturalWidth} × ${image.naturalHeight}`);
    return parts.join(' · ');
  }, [exif, image]);

  const renderExtras: RenderExtras = useMemo(
    () => ({
      frameCaption: customCaption.trim() || autoCaption || track.name,
      watermarkText,
      watermarkPos,
      watermarkOpacity,
    }),
    [customCaption, autoCaption, track.name, watermarkText, watermarkPos, watermarkOpacity]
  );

  useEffect(() => {
    if (!image || !preview.current) return;
    const isOrig = crop || compare;
    renderImage(preview.current, image, isOrig ? initialEdits : activeEdits, 1280, isOrig ? undefined : renderExtras);
    if (splitPct > 0 && !crop && !compare && beforeCanvas.current) {
      const alignedOriginal: Edits = {
        ...initialEdits,
        top: activeEdits.top,
        right: activeEdits.right,
        bottom: activeEdits.bottom,
        left: activeEdits.left,
        rotation: activeEdits.rotation,
        frameStyle: activeEdits.frameStyle,
      };
      renderImage(beforeCanvas.current, image, alignedOriginal, 1280, renderExtras);
    }
    const cols = analyzeCanvas(preview.current, histCanvas.current);
    setPalette(cols);
  }, [image, activeEdits, crop, compare, splitPct, renderExtras]);

  // Draw Focus Loupe
  useEffect(() => {
    if (!loupePos || loupeZoom === 0 || !image || !loupeCanvas.current) return;
    const lc = loupeCanvas.current;
    const ctx = lc.getContext('2d');
    if (!ctx) return;
    const size = lc.width;
    const srcSize = Math.max(24, Math.round(size / loupeZoom));
    const sx = Math.max(0, Math.min(image.naturalWidth - srcSize, Math.round(loupePos.nx * image.naturalWidth - srcSize / 2)));
    const sy = Math.max(0, Math.min(image.naturalHeight - srcSize, Math.round(loupePos.ny * image.naturalHeight - srcSize / 2)));
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, sx, sy, srcSize, srcSize, 0, 0, size, size);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  }, [loupePos, loupeZoom, image]);

  const copyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex).catch(() => {});
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1400);
  };

  const save = async () => {
    if (!image || saving) return;
    setSaving(true);
    setStatus('');
    try {
      const width = Math.max(
        1,
        image.naturalWidth -
          Math.floor((image.naturalWidth * edits.left) / 100) -
          Math.floor((image.naturalWidth * edits.right) / 100)
      );
      const height = Math.max(
        1,
        image.naturalHeight -
          Math.floor((image.naturalHeight * edits.top) / 100) -
          Math.floor((image.naturalHeight * edits.bottom) / 100)
      );
      if (
        maxEdge === Infinity &&
        (width * height > MAX_EXPORT_PIXELS || Math.max(width, height) > MAX_EXPORT_EDGE)
      ) {
        setStatus(
          tr(language, {
            ro: 'Imaginea este prea mare pentru export 100%. Alege 4096 px.',
            en: 'Image too large for full-size export. Choose 4096 px.',
            it: 'Immagine troppo grande per export 100%. Scegli 4096 px.',
          })
        );
        return;
      }
      const canvas = document.createElement('canvas');
      renderImage(canvas, image, edits, maxEdge, renderExtras);
      const mime = format === 'jpg' ? 'image/jpeg' : `image/${format}`;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result?.type === mime ? resolve(result) : reject(new Error('Encoding failed'))),
          mime,
          quality / 100
        );
      });
      if (window.sapira) {
        const saved = await window.sapira.saveEditedImage({
          data: new Uint8Array(await blob.arrayBuffer()),
          name: track.name,
          format,
        });
        if (saved) {
          setSavedEdits(edits);
          setStatus(
            tr(language, {
              ro: 'Fotografia a fost salvată (fără GPS/EXIF).',
              en: 'Photo saved (GPS/EXIF stripped).',
              it: 'Foto salvata (GPS/EXIF rimossi).',
            })
          );
        }
      } else {
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = `${track.name}-studio.${format}`;
        link.click();
        setSavedEdits(edits);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setStatus(
        tr(language, {
          ro: 'Copia nu a putut fi salvată.',
          en: 'Unable to save the copy.',
          it: 'Impossibile salvare la copia.',
        })
      );
    } finally {
      setSaving(false);
    }
  };

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    return {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    };
  };

  const moveCrop = (event: PointerEvent<HTMLDivElement>) => {
    if (!anchor.current || !image) return;
    const origin = anchor.current;
    const current = point(event);
    let width = Math.abs(current.x - origin.x);
    let height = Math.abs(current.y - origin.y);
    if (ratio) {
      const normalizedRatio = (ratio * image.naturalHeight) / image.naturalWidth;
      width = Math.min(width, height * normalizedRatio);
      height = width / normalizedRatio;
    }
    setBox({
      x: current.x >= origin.x ? origin.x : origin.x - width,
      y: current.y >= origin.y ? origin.y : origin.y - height,
      width,
      height,
    });
  };

  const applyCrop = () => {
    commit({
      ...edits,
      left: box.x * 100,
      right: (1 - box.x - box.width) * 100,
      top: box.y * 100,
      bottom: (1 - box.y - box.height) * 100,
    });
    setCrop(false);
  };

  const renderSlider = (
    key: keyof Edits,
    label: string,
    min: number,
    max: number,
    step: number,
    unit = ''
  ) => {
    const val = activeEdits[key] as number;
    return (
      <label key={String(key)} className="ps-slider-row">
        <span className="image-adjustment-label">
          <span>{label}</span>
          <output>
            {val > 0 && min < 0 ? `+${val}` : val}
            {unit}
          </output>
        </span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={val}
          onChange={(e) => setDraftEdits({ ...activeEdits, [key]: e.currentTarget.valueAsNumber })}
          onPointerUp={(e) => {
            const v = e.currentTarget.valueAsNumber;
            setDraftEdits(null);
            if (v !== edits[key]) commit({ ...edits, [key]: v });
          }}
          onKeyUp={(e) => {
            const v = e.currentTarget.valueAsNumber;
            setDraftEdits(null);
            if (v !== edits[key]) commit({ ...edits, [key]: v });
          }}
        />
      </label>
    );
  };

  return (
    <dialog
      ref={dialog}
      className="image-stage image-editor photo-studio-shell"
      onCancel={(event) => {
        event.preventDefault();
        if (confirmClose) setConfirmClose(false);
        else if (crop) setCrop(false);
        else requestClose();
      }}
      aria-label="Sapira Photo Studio"
    >
      <div className="image-editor-preview">
        {image && (
          <div
            className="image-crop-surface"
            data-crop={crop}
            style={{
              position: 'relative',
              cursor: crop ? 'crosshair' : eyedropperActive ? 'crosshair' : loupeZoom > 0 ? 'zoom-in' : 'default',
            }}
            onPointerDown={(event) => {
              if (crop && event.button === 0) {
                event.currentTarget.setPointerCapture(event.pointerId);
                const corner = (event.target as HTMLElement).dataset.corner;
                if (corner) {
                  anchor.current = {
                    x: corner.includes('left') ? box.x + box.width : box.x,
                    y: corner.includes('top') ? box.y + box.height : box.y,
                  };
                } else {
                  anchor.current = point(event);
                  setBox({ ...anchor.current, width: 0, height: 0 });
                }
                return;
              }
              if (eyedropperActive && preview.current) {
                const rect = preview.current.getBoundingClientRect();
                const px = Math.floor(((event.clientX - rect.left) / Math.max(1, rect.width)) * preview.current.width);
                const py = Math.floor(((event.clientY - rect.top) / Math.max(1, rect.height)) * preview.current.height);
                const ctx = preview.current.getContext('2d');
                if (ctx) {
                  try {
                    const [r, g, b] = ctx.getImageData(px, py, 1, 1).data;
                    const hex = rgbToHex(r, g, b);
                    setPickedColor({ hex, rgb: `rgb(${r}, ${g}, ${b})` });
                    copyHex(hex);
                    setPhotoTab('inspect');
                  } catch {
                    // ignore
                  }
                }
              }
            }}
            onPointerMove={(event) => {
              if (crop) {
                moveCrop(event);
                return;
              }
              if (loupeZoom > 0 && preview.current) {
                const rect = preview.current.getBoundingClientRect();
                const x = event.clientX - rect.left;
                const y = event.clientY - rect.top;
                setLoupePos({
                  x,
                  y,
                  nx: Math.max(0, Math.min(1, x / Math.max(1, rect.width))),
                  ny: Math.max(0, Math.min(1, y / Math.max(1, rect.height))),
                });
              }
            }}
            onPointerLeave={() => setLoupePos(null)}
            onPointerUp={(event) => {
              if (crop) {
                moveCrop(event);
                anchor.current = null;
              }
            }}
            onPointerCancel={() => {
              anchor.current = null;
            }}
          >
            <canvas ref={preview} role="img" aria-label={track.name} />
            {splitPct > 0 && !crop && !compare && (
              <canvas
                ref={beforeCanvas}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  clipPath: `inset(0 ${100 - splitPct}% 0 0)`,
                  pointerEvents: 'none',
                }}
              />
            )}
            {loupeZoom > 0 && loupePos && !crop && (
              <canvas
                ref={loupeCanvas}
                width={138}
                height={138}
                className="ps-loupe-lens"
                style={{
                  left: Math.max(12, loupePos.x + 24),
                  top: Math.max(12, loupePos.y - 69),
                }}
              />
            )}
            {(compare || splitPct > 0 || loupeZoom > 0 || eyedropperActive) && (
              <span className="image-original-indicator">
                {compare
                  ? tr(language, { ro: 'Original', en: 'Original', it: 'Originale' })
                  : splitPct > 0
                    ? `Split ${splitPct}%`
                    : eyedropperActive
                      ? tr(language, { ro: 'Pipetă activă', en: 'Eyedropper', it: 'Contagocce' })
                      : `Lupă ${loupeZoom}×`}
              </span>
            )}
            {crop && (
              <span
                className="image-crop-box"
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.width * 100}%`,
                  height: `${box.height * 100}%`,
                }}
              >
                {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => (
                  <i key={corner} data-corner={corner} />
                ))}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="image-editor-tools ps-sidebar">
        <header className="ps-header">
          <div style={{ minWidth: 0 }}>
            <span className="scene-eyebrow" style={{ fontSize: 9.5 }}>SAPIRA · PHOTO STUDIO</span>
            <h2 className="ps-title">
              {crop ? tr(language, { ro: 'Decupare', en: 'Crop', it: 'Ritaglia' }) : 'Photo Studio'}
            </h2>
            <p className="ps-subtitle" title={track.name}>
              {track.name} · {track.ext.replace('.', '').toUpperCase()}
              {image ? ` · ${image.naturalWidth}×${image.naturalHeight}` : ''}
            </p>
          </div>
          <button
            className="icon-btn"
            type="button"
            aria-label={tr(language, { ro: 'Închide Photo Studio', en: 'Close Photo Studio', it: 'Chiudi Photo Studio' })}
            disabled={saving}
            onClick={requestClose}
          >
            <X size={16} />
          </button>
        </header>

        <canvas ref={histCanvas} width={280} height={54} className="ps-histogram" />

        {confirmClose ? (
          <div className="ps-confirm-box" role="group">
            <p>
              {tr(language, {
                ro: 'Renunți la modificările nesalvate?',
                en: 'Discard unsaved changes?',
                it: 'Annullare le modifiche non salvate?',
              })}
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="drawer-chip-btn accent" autoFocus onClick={() => setConfirmClose(false)}>
                {tr(language, { ro: 'Continuă', en: 'Keep editing', it: 'Continua' })}
              </button>
              <button type="button" className="drawer-chip-btn" onClick={onClose}>
                {tr(language, { ro: 'Renunță', en: 'Discard', it: 'Scarta' })}
              </button>
            </div>
          </div>
        ) : crop ? (
          <div className="ps-crop-panel">
            <select
              aria-label={tr(language, { ro: 'Proporții', en: 'Aspect ratio', it: 'Proporzioni' })}
              value={ratio}
              onChange={(event) => {
                const next = Number(event.target.value);
                setRatio(next);
                if (!next || !image) {
                  setBox(fullBox);
                  return;
                }
                const normalized = (next * image.naturalHeight) / image.naturalWidth;
                const width = Math.min(1, normalized);
                const height = Math.min(1, 1 / normalized);
                setBox({ x: (1 - width) / 2, y: (1 - height) / 2, width, height });
              }}
            >
              <option value={0}>{tr(language, { ro: 'Liber', en: 'Free', it: 'Libero' })}</option>
              <option value={1}>1:1</option>
              <option value={4 / 3}>4:3</option>
              <option value={16 / 9}>16:9</option>
            </select>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="drawer-chip-btn accent"
                style={{ flex: 1, justifyContent: 'center' }}
                disabled={box.width < 0.01 || box.height < 0.01}
                onClick={applyCrop}
              >
                <Check size={13} />
                {tr(language, { ro: 'Aplică decuparea', en: 'Apply crop', it: 'Applica' })}
              </button>
              <button type="button" className="drawer-chip-btn" onClick={() => setCrop(false)}>
                {tr(language, { ro: 'Renunță', en: 'Cancel', it: 'Annulla' })}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Compact single-row tool bar */}
            <div className="ps-icon-bar" role="toolbar">
              <button
                type="button"
                className="ps-tool-btn"
                disabled={history.index === 0}
                onClick={() => setHistory({ ...history, index: history.index - 1 })}
                title={tr(language, { ro: 'Anulează', en: 'Undo', it: 'Annulla' })}
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                className="ps-tool-btn"
                disabled={history.index === history.entries.length - 1}
                onClick={() => setHistory({ ...history, index: history.index + 1 })}
                title={tr(language, { ro: 'Refă', en: 'Redo', it: 'Ripeti' })}
              >
                <Redo2 size={14} />
              </button>
              <span className="ps-tool-sep" />
              <button
                type="button"
                className="ps-tool-btn"
                disabled={!image}
                onClick={() => {
                  setRatio(0);
                  setBox({
                    x: edits.left / 100,
                    y: edits.top / 100,
                    width: 1 - (edits.left + edits.right) / 100,
                    height: 1 - (edits.top + edits.bottom) / 100,
                  });
                  setCrop(true);
                }}
                title={tr(language, { ro: 'Decupează', en: 'Crop', it: 'Ritaglia' })}
              >
                <Crop size={14} />
              </button>
              <button
                type="button"
                className="ps-tool-btn"
                disabled={!image}
                onClick={() => commit({ ...edits, rotation: (edits.rotation + 90) % 360 })}
                title={tr(language, { ro: 'Rotește 90°', en: 'Rotate 90°', it: 'Ruota 90°' })}
              >
                <RotateCw size={14} />
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${edits.mirror ? 'is-active' : ''}`}
                disabled={!image}
                onClick={() => commit({ ...edits, mirror: !edits.mirror })}
                title={tr(language, { ro: 'Oglindește', en: 'Flip horizontal', it: 'Specchia' })}
              >
                <FlipHorizontal2 size={14} />
              </button>
              <span className="ps-tool-sep" />
              <button
                type="button"
                className={`ps-tool-btn ${loupeZoom > 0 ? 'is-active' : ''}`}
                disabled={!image}
                onClick={() => {
                  setEyedropperActive(false);
                  setLoupeZoom((z) => (z === 0 ? 2 : z === 2 ? 4 : 0));
                }}
                title={tr(language, { ro: 'Lupă Focus (2× / 4×)', en: 'Focus Loupe (2× / 4×)', it: 'Lente Focus' })}
              >
                <Search size={14} />
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${eyedropperActive ? 'is-active' : ''}`}
                disabled={!image}
                onClick={() => {
                  setLoupeZoom(0);
                  setEyedropperActive((v) => !v);
                }}
                title={tr(language, { ro: 'Pipetă culoare', en: 'Color Eyedropper', it: 'Contagocce' })}
              >
                <Pipette size={14} />
              </button>
              <button
                type="button"
                className={`ps-tool-btn ${compare ? 'is-active' : ''}`}
                disabled={!image}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setCompare(true);
                }}
                onPointerUp={() => setCompare(false)}
                onPointerCancel={() => setCompare(false)}
                title={tr(language, { ro: 'Ține apăsat pentru original', en: 'Hold for original', it: 'Tieni premuto per originale' })}
              >
                <ScanEye size={14} />
              </button>
              <button
                type="button"
                className="ps-tool-btn"
                disabled={!image}
                onClick={() => {
                  commit(initialEdits);
                  setSplitPct(0);
                  setLoupeZoom(0);
                  setEyedropperActive(false);
                }}
                title={tr(language, { ro: 'Resetează tot', en: 'Reset all', it: 'Ripristina tutto' })}
              >
                <RotateCcw size={14} />
              </button>
            </div>

            {/* Clean single-line 4-tab bar */}
            <div className="ps-tabs" role="tablist">
              <button
                type="button"
                className={`ps-tab ${photoTab === 'adjust' ? 'is-active' : ''}`}
                onClick={() => setPhotoTab('adjust')}
              >
                {tr(language, { ro: 'Ajustări', en: 'Adjust', it: 'Regola' })}
              </button>
              <button
                type="button"
                className={`ps-tab ${photoTab === 'film' ? 'is-active' : ''}`}
                onClick={() => setPhotoTab('film')}
              >
                {tr(language, { ro: 'Film', en: 'Film', it: 'Film' })}
              </button>
              <button
                type="button"
                className={`ps-tab ${photoTab === 'inspect' ? 'is-active' : ''}`}
                onClick={() => setPhotoTab('inspect')}
              >
                EXIF
              </button>
              <button
                type="button"
                className={`ps-tab ${photoTab === 'export' ? 'is-active' : ''}`}
                onClick={() => setPhotoTab('export')}
              >
                Export
              </button>
            </div>

            <div className="ps-scroll-body">
              {photoTab === 'adjust' && (
                <fieldset className="ps-fieldset" disabled={!image || saving}>
                  <div className="ps-group-label">{tr(language, { ro: 'Lumină', en: 'Light', it: 'Luce' })}</div>
                  {renderSlider('brightness', tr(language, { ro: 'Luminozitate', en: 'Brightness', it: 'Luminosità' }), 40, 160, 2, '%')}
                  {renderSlider('contrast', tr(language, { ro: 'Contrast', en: 'Contrast', it: 'Contrasto' }), 40, 160, 2, '%')}
                  {renderSlider('highlights', tr(language, { ro: 'Zone luminoase', en: 'Highlights', it: 'Alte luci' }), -60, 60, 2)}
                  {renderSlider('shadows', tr(language, { ro: 'Umbre', en: 'Shadows', it: 'Ombre' }), -60, 60, 2)}
                  {renderSlider('vignette', tr(language, { ro: 'Vignetă', en: 'Vignette', it: 'Vignettatura' }), 0, 100, 5, '%')}

                  <div className="ps-group-label" style={{ marginTop: 8 }}>
                    {tr(language, { ro: 'Culoare & Geometrie', en: 'Color & Geometry', it: 'Colore & Geometria' })}
                  </div>
                  {renderSlider('saturation', tr(language, { ro: 'Saturație', en: 'Saturation', it: 'Saturazione' }), 0, 200, 2, '%')}
                  {renderSlider('temperature', tr(language, { ro: 'Temperatură', en: 'Temperature', it: 'Temperatura' }), -60, 60, 2)}
                  {renderSlider('tint', tr(language, { ro: 'Tentă', en: 'Tint', it: 'Tinta' }), -60, 60, 2)}
                  {renderSlider('straighten', tr(language, { ro: 'Îndreptare fină', en: 'Straighten', it: 'Raddrizza' }), -15, 15, 0.5, '°')}

                  <label className="ps-slider-row">
                    <span className="image-adjustment-label">
                      <span>{tr(language, { ro: 'Split Înainte / După', en: 'Before / After Split', it: 'Split Prima / Dopo' })}</span>
                      <output>{splitPct === 0 ? 'Off' : `${splitPct}%`}</output>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={2}
                      value={splitPct}
                      onChange={(e) => setSplitPct(e.currentTarget.valueAsNumber)}
                    />
                  </label>
                </fieldset>
              )}

              {photoTab === 'film' && (
                <fieldset className="ps-fieldset" disabled={!image || saving}>
                  <div className="ps-group-label">
                    <Sparkles size={11} /> {tr(language, { ro: 'Preset-uri Film Analog', en: 'Analog Film Presets', it: 'Preset Pellicola' })}
                  </div>
                  <div className="ps-chip-grid">
                    {FILM_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`drawer-chip-btn ${activeEdits.filmPreset === p.id ? 'accent' : ''}`}
                        onClick={() => commit({ ...edits, filmPreset: p.id })}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  {renderSlider('filmGrain', tr(language, { ro: 'Granulație film', en: 'Film grain', it: 'Grana pellicola' }), 0, 40, 2, '%')}

                  <div className="ps-group-label" style={{ marginTop: 10 }}>
                    <Frame size={11} /> {tr(language, { ro: 'Ramă de Galerie / EXIF', en: 'Gallery / EXIF Frame', it: 'Cornice Galleria' })}
                  </div>
                  <div className="ps-chip-grid">
                    {([
                      ['none', tr(language, { ro: 'Fără', en: 'None', it: 'Nessuna' })],
                      ['white', tr(language, { ro: 'Albă', en: 'White', it: 'Bianca' })],
                      ['black', tr(language, { ro: 'Neagră', en: 'Black', it: 'Nera' })],
                      ['polaroid', 'Polaroid'],
                    ] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`drawer-chip-btn ${activeEdits.frameStyle === id ? 'accent' : ''}`}
                        onClick={() => commit({ ...edits, frameStyle: id })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {activeEdits.frameStyle !== 'none' && (
                    <input
                      type="text"
                      className="stream-input"
                      value={customCaption}
                      onChange={(e) => setCustomCaption(e.target.value)}
                      placeholder={autoCaption || track.name}
                    />
                  )}
                </fieldset>
              )}

              {photoTab === 'inspect' && (
                <div className="ps-fieldset">
                  <div className="ps-info-card">
                    <div className="ps-group-label" style={{ justifyContent: 'space-between' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Camera size={11} /> EXIF & Senzor
                      </span>
                      {exif.hasGps && (
                        <span className="ps-gps-badge">GPS</span>
                      )}
                    </div>
                    <div className="ps-exif-grid">
                      {image && (
                        <div><span>Rezoluție</span><strong>{image.naturalWidth} × {image.naturalHeight}</strong></div>
                      )}
                      <div><span>Format</span><strong>{track.ext.replace('.', '').toUpperCase()}</strong></div>
                      {(exif.make || exif.model) && (
                        <div style={{ gridColumn: '1 / -1' }}>
                          <span>Cameră</span>
                          <strong>{[exif.make, exif.model].filter(Boolean).join(' ')}</strong>
                        </div>
                      )}
                      {exif.focalLength && <div><span>Focală</span><strong>{exif.focalLength}</strong></div>}
                      {exif.aperture && <div><span>Diafragmă</span><strong>{exif.aperture}</strong></div>}
                      {exif.shutter && <div><span>Expunere</span><strong>{exif.shutter}</strong></div>}
                      {exif.iso && <div><span>ISO</span><strong>{exif.iso}</strong></div>}
                      {exif.date && (
                        <div style={{ gridColumn: '1 / -1' }}>
                          <span>Data</span><strong>{exif.date}</strong>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="ps-info-card">
                    <div className="ps-group-label" style={{ justifyContent: 'space-between' }}>
                      <span>{tr(language, { ro: 'Pipetă & Paletă dominantă', en: 'Eyedropper & Palette', it: 'Contagocce & Palette' })}</span>
                    </div>
                    {pickedColor && (
                      <div className="ps-picked-row">
                        <span className="ps-swatch" style={{ background: pickedColor.hex }} />
                        <code>{pickedColor.hex}</code>
                        <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{pickedColor.rgb}</span>
                      </div>
                    )}
                    <div className="ps-palette-grid">
                      {palette.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          className="ps-palette-chip"
                          onClick={() => copyHex(hex)}
                          title="Copiază HEX"
                        >
                          <span className="ps-swatch" style={{ background: hex }} />
                          <span>{hex}</span>
                          {copiedHex === hex ? <Check size={10} /> : <Copy size={10} />}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {photoTab === 'export' && (
                <fieldset className="ps-fieldset" disabled={!image || saving}>
                  <div className="ps-privacy-pill">
                    <ShieldCheck size={13} />
                    <span>
                      {tr(language, {
                        ro: 'Export privat: elimină automat GPS & EXIF.',
                        en: 'Private export: strips GPS & EXIF automatically.',
                        it: 'Export privato: rimuove GPS & EXIF.',
                      })}
                    </span>
                  </div>

                  <label className="ps-select-row">
                    <span>{tr(language, { ro: 'Dimensiune', en: 'Size', it: 'Dimensioni' })}</span>
                    <select value={String(maxEdge)} onChange={(e) => setMaxEdge(Number(e.target.value))}>
                      <option value="Infinity">{tr(language, { ro: 'Rezoluție integrală', en: 'Full resolution', it: 'Risoluzione intera' })}</option>
                      <option value="4096">Max 4096 px</option>
                      <option value="2048">Max 2048 px (Web)</option>
                    </select>
                  </label>

                  <div className="ps-chip-grid">
                    {(['jpg', 'webp', 'png'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        className={`drawer-chip-btn ${format === fmt ? 'accent' : ''}`}
                        onClick={() => setFormat(fmt)}
                      >
                        {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>

                  {format !== 'png' && (
                    <label className="ps-slider-row">
                      <span className="image-adjustment-label">
                        <span>{tr(language, { ro: 'Calitate', en: 'Quality', it: 'Qualità' })}</span>
                        <output>{quality}%</output>
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        value={quality}
                        onChange={(e) => setQuality(e.currentTarget.valueAsNumber)}
                      />
                    </label>
                  )}

                  <div className="ps-group-label" style={{ marginTop: 6 }}>
                    {tr(language, { ro: 'Watermark discret (opțional)', en: 'Subtle watermark (optional)', it: 'Watermark (opzionale)' })}
                  </div>
                  <input
                    type="text"
                    className="stream-input"
                    value={watermarkText}
                    onChange={(e) => setWatermarkText(e.target.value)}
                    placeholder="© Sapira / Numele tău"
                  />
                  {watermarkText.trim() && (
                    <>
                      <div className="ps-chip-grid">
                        {([
                          ['br', 'Jos-Dr'],
                          ['bl', 'Jos-St'],
                          ['tr', 'Sus-Dr'],
                          ['center', 'Centru'],
                        ] as const).map(([pos, label]) => (
                          <button
                            key={pos}
                            type="button"
                            className={`drawer-chip-btn ${watermarkPos === pos ? 'accent' : ''}`}
                            onClick={() => setWatermarkPos(pos)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <label className="ps-slider-row">
                        <span className="image-adjustment-label">
                          <span>{tr(language, { ro: 'Opacitate', en: 'Opacity', it: 'Opacità' })}</span>
                          <output>{watermarkOpacity}%</output>
                        </span>
                        <input
                          type="range"
                          min={15}
                          max={100}
                          value={watermarkOpacity}
                          onChange={(e) => setWatermarkOpacity(e.currentTarget.valueAsNumber)}
                        />
                      </label>
                    </>
                  )}

                  <button
                    type="button"
                    className="drawer-chip-btn accent"
                    style={{ justifyContent: 'center', padding: '10px 14px', fontWeight: 600, marginTop: 6 }}
                    onClick={save}
                  >
                    <Download size={15} />
                    {saving
                      ? tr(language, { ro: 'Se salvează…', en: 'Saving…', it: 'Salvataggio…' })
                      : tr(language, { ro: 'Salvează fotografia', en: 'Save photo', it: 'Salva foto' })}
                  </button>
                </fieldset>
              )}
            </div>
          </>
        )}

        {track.ext.toUpperCase() === '.GIF' && (
          <small style={{ color: 'var(--text-tertiary)' }}>
            {tr(language, { ro: 'Copia conține un singur cadru.', en: 'Copy contains a single frame.', it: 'La copia contiene un solo fotogramma.' })}
          </small>
        )}
        {status && <p className="ps-status" role="status">{status}</p>}
      </div>
    </dialog>
  );
}
