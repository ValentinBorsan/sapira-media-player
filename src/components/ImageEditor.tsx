import {
  Check,
  Crop,
  Download,
  FlipHorizontal2,
  Redo2,
  RotateCw,
  ScanEye,
  Undo2,
  X,
} from 'lucide-react';
import type { PointerEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { MediaTrack } from '../types/media';
import { tr } from '../utils/i18n';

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
};

type Edits = typeof initialEdits;
type Format = 'png' | 'jpg' | 'webp';
type Box = { x: number; y: number; width: number; height: number };
type PhotoTab = 'light' | 'color' | 'export';

const MAX_EXPORT_PIXELS = 32_000_000;
const MAX_EXPORT_EDGE = 8192;
const fullBox: Box = { x: 0, y: 0, width: 1, height: 1 };

interface ExifInfo {
  make?: string;
  model?: string;
  date?: string;
  iso?: number;
}

function parseJpegExif(buffer: ArrayBuffer): ExifInfo {
  const d = new DataView(buffer);
  if (d.byteLength < 4 || d.getUint16(0) !== 0xffd8) return {};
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

function applyTonePixels(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  edits: Edits
): void {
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

function renderImage(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  edits: Edits,
  maxEdge: number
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
  canvas.width = sideways ? drawHeight : drawWidth;
  canvas.height = sideways ? drawWidth : drawHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas unavailable');

  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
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
  context.filter = `brightness(${edits.brightness}%) contrast(${edits.contrast}%) saturate(${edits.saturation}%)`;
  context.drawImage(image, left, top, width, height, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
  context.restore();

  applyTonePixels(context, canvas.width, canvas.height, edits);

  if (edits.vignette > 0) {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const outer = Math.hypot(cx, cy);
    const grad = context.createRadialGradient(cx, cy, outer * 0.35, cx, cy, outer);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(edits.vignette / 100) * 0.78})`);
    context.fillStyle = grad;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function drawHistogram(sourceCanvas: HTMLCanvasElement, histCanvas: HTMLCanvasElement) {
  const sample = document.createElement('canvas');
  sample.width = 96;
  sample.height = 96;
  const sCtx = sample.getContext('2d', { willReadFrequently: true });
  if (!sCtx) return;
  sCtx.drawImage(sourceCanvas, 0, 0, 96, 96);
  const data = sCtx.getImageData(0, 0, 96, 96).data;
  const bins = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0) {
      bins[0][data[i]]++;
      bins[1][data[i + 1]]++;
      bins[2][data[i + 2]]++;
    }
  }
  const ctx = histCanvas.getContext('2d');
  if (!ctx) return;
  const w = histCanvas.width;
  const h = histCanvas.height;
  ctx.clearRect(0, 0, w, h);
  let max = 1;
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < 256; i++) if (bins[c][i] > max) max = bins[c][i];
  }
  const fills = ['#fa777755', '#70e1a255', '#80aaff55'];
  const strokes = ['#fa7777', '#70e1a2', '#80aaff'];
  bins.forEach((b, idx) => {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i < 256; i++) {
      ctx.lineTo((i * w) / 255, h - 2 - (h - 4) * Math.sqrt(b[i] / max));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = fills[idx];
    ctx.fill();
    ctx.strokeStyle = strokes[idx];
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });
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

  const [photoTab, setPhotoTab] = useState<PhotoTab>('light');
  const [splitPct, setSplitPct] = useState(0);
  const [exif, setExif] = useState<ExifInfo>({});
  const [confirmClose, setConfirmClose] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [maxEdge, setMaxEdge] = useState(Infinity);
  const [format, setFormat] = useState<Format>('png');
  const [quality, setQuality] = useState(90);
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

  useEffect(() => {
    if (!image || !preview.current) return;
    renderImage(preview.current, image, crop || compare ? initialEdits : activeEdits, 1280);
    if (splitPct > 0 && !crop && !compare && beforeCanvas.current) {
      const alignedOriginal: Edits = {
        ...initialEdits,
        top: activeEdits.top,
        right: activeEdits.right,
        bottom: activeEdits.bottom,
        left: activeEdits.left,
        rotation: activeEdits.rotation,
      };
      renderImage(beforeCanvas.current, image, alignedOriginal, 1280);
    }
    if (histCanvas.current) {
      drawHistogram(preview.current, histCanvas.current);
    }
  }, [image, activeEdits, crop, compare, splitPct]);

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
            ro: 'Imaginea este prea mare pentru export la 100%. Alege dimensiunea de 4096 px.',
            en: 'Image too large for full-size export. Choose the 4096 px size.',
            it: 'Immagine troppo grande per esportazione al 100%. Scegli la dimensione 4096 px.',
          })
        );
        return;
      }
      const canvas = document.createElement('canvas');
      renderImage(canvas, image, edits, maxEdge);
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
          setStatus(tr(language, { ro: 'Copia a fost salvată.', en: 'Copy saved.', it: 'Copia salvata.' }));
        }
      } else {
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = `${track.name}-edit.${format}`;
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
      <label key={String(key)}>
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
      className="image-stage image-editor"
      onCancel={(event) => {
        event.preventDefault();
        if (confirmClose) setConfirmClose(false);
        else if (crop) setCrop(false);
        else requestClose();
      }}
      aria-label={tr(language, {
        ro: 'Photo Lab · Editare imagine',
        en: 'Photo Lab · Image editor',
        it: 'Photo Lab · Editor immagini',
      })}
    >
      <div className="image-editor-preview">
        {image && (
          <div
            className="image-crop-surface"
            data-crop={crop}
            style={{ position: 'relative' }}
            onPointerDown={(event) => {
              if (!crop || event.button !== 0) return;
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
            }}
            onPointerMove={moveCrop}
            onPointerUp={(event) => {
              moveCrop(event);
              anchor.current = null;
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
            {(compare || splitPct > 0) && (
              <span className="image-original-indicator">
                {compare
                  ? tr(language, { ro: 'Original', en: 'Original', it: 'Originale' })
                  : `Split ${splitPct}%`}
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

      <div className="image-editor-tools">
        <header className="image-editor-heading">
          <h2>
            {crop
              ? tr(language, { ro: 'Decupare', en: 'Crop', it: 'Ritaglia' })
              : 'Photo Lab'}
          </h2>
          <button
            className="icon-btn"
            type="button"
            aria-label={tr(language, { ro: 'Închide editorul', en: 'Close editor', it: 'Chiudi editor' })}
            disabled={saving}
            onClick={requestClose}
          >
            <X size={18} />
          </button>
          <p title={track.name}>
            {track.name} · {track.ext.toUpperCase()}
            {image ? ` · ${image.naturalWidth}×${image.naturalHeight}` : ''}
            {exif.make || exif.model ? ` · ${[exif.make, exif.model].filter(Boolean).join(' ')}` : ''}
            {exif.iso ? ` · ISO ${exif.iso}` : ''}
          </p>
        </header>

        <canvas
          ref={histCanvas}
          width={240}
          height={54}
          style={{
            width: '100%',
            height: 54,
            borderRadius: 10,
            background: 'var(--surface-1)',
            border: '1px solid var(--border)',
          }}
        />

        {confirmClose ? (
          <div
            className="image-toolbar"
            role="group"
            aria-label={tr(language, {
              ro: 'Modificări nesalvate',
              en: 'Unsaved changes',
              it: 'Modifiche non salvate',
            })}
          >
            <p>
              {tr(language, {
                ro: 'Renunți la modificările nesalvate?',
                en: 'Discard unsaved changes?',
                it: 'Annullare le modifiche non salvate?',
              })}
            </p>
            <button type="button" autoFocus onClick={() => setConfirmClose(false)}>
              {tr(language, { ro: 'Continuă editarea', en: 'Keep editing', it: 'Continua modifica' })}
            </button>
            <button type="button" onClick={onClose}>
              {tr(language, { ro: 'Renunță', en: 'Discard', it: 'Scarta' })}
            </button>
          </div>
        ) : crop ? (
          <div className="image-toolbar image-edit-actions">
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
            <button
              type="button"
              disabled={box.width < 0.01 || box.height < 0.01}
              className="image-edit-primary"
              onClick={applyCrop}
            >
              <Check />
              {tr(language, { ro: 'Aplică', en: 'Apply', it: 'Applica' })}
            </button>
            <button type="button" onClick={() => setCrop(false)}>
              {tr(language, { ro: 'Renunță', en: 'Cancel', it: 'Annulla' })}
            </button>
          </div>
        ) : (
          <>
            <div className="image-toolbar image-edit-actions">
              <button
                type="button"
                disabled={history.index === 0}
                onClick={() => setHistory({ ...history, index: history.index - 1 })}
              >
                <Undo2 />
                {tr(language, { ro: 'Anulează', en: 'Undo', it: 'Annulla' })}
              </button>
              <button
                type="button"
                disabled={history.index === history.entries.length - 1}
                onClick={() => setHistory({ ...history, index: history.index + 1 })}
              >
                <Redo2 />
                {tr(language, { ro: 'Refă', en: 'Redo', it: 'Ripeti' })}
              </button>
              <button
                type="button"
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
              >
                <Crop />
                {tr(language, { ro: 'Decupează', en: 'Crop', it: 'Ritaglia' })}
              </button>
              <button
                type="button"
                disabled={!image}
                onClick={() => commit({ ...edits, rotation: (edits.rotation + 90) % 360 })}
              >
                <RotateCw />
                90°
              </button>
              <button
                type="button"
                disabled={!image}
                aria-pressed={edits.mirror}
                onClick={() => commit({ ...edits, mirror: !edits.mirror })}
              >
                <FlipHorizontal2 />
              </button>
              <button
                type="button"
                disabled={!image}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setCompare(true);
                }}
                onPointerUp={() => setCompare(false)}
                onPointerCancel={() => setCompare(false)}
                aria-pressed={compare}
                title={tr(language, {
                  ro: 'Ține apăsat pentru original',
                  en: 'Hold to see original',
                  it: "Tieni premuto per l'originale",
                })}
              >
                <ScanEye />
              </button>
              <button type="button" disabled={!image} onClick={() => commit(initialEdits)}>
                {tr(language, { ro: 'Reset', en: 'Reset', it: 'Reset' })}
              </button>
            </div>

            <div className="drawer-tabs" style={{ alignSelf: 'stretch', justifyContent: 'space-between' }}>
              <button
                type="button"
                className={`drawer-tab ${photoTab === 'light' ? 'active' : ''}`}
                onClick={() => setPhotoTab('light')}
              >
                {tr(language, { ro: 'Lumină', en: 'Light', it: 'Luce' })}
              </button>
              <button
                type="button"
                className={`drawer-tab ${photoTab === 'color' ? 'active' : ''}`}
                onClick={() => setPhotoTab('color')}
              >
                {tr(language, { ro: 'Culoare & Geometrie', en: 'Color & Geometry', it: 'Colore e Geometria' })}
              </button>
              <button
                type="button"
                className={`drawer-tab ${photoTab === 'export' ? 'active' : ''}`}
                onClick={() => setPhotoTab('export')}
              >
                {tr(language, { ro: 'Export', en: 'Export', it: 'Esporta' })}
              </button>
            </div>

            {photoTab === 'light' && (
              <fieldset disabled={!image || saving}>
                {renderSlider(
                  'brightness',
                  tr(language, { ro: 'Luminozitate', en: 'Brightness', it: 'Luminosità' }),
                  40,
                  160,
                  2,
                  '%'
                )}
                {renderSlider(
                  'contrast',
                  tr(language, { ro: 'Contrast', en: 'Contrast', it: 'Contrasto' }),
                  40,
                  160,
                  2,
                  '%'
                )}
                {renderSlider(
                  'highlights',
                  tr(language, { ro: 'Zone luminoase', en: 'Highlights', it: 'Alte luci' }),
                  -60,
                  60,
                  2
                )}
                {renderSlider(
                  'shadows',
                  tr(language, { ro: 'Umbre', en: 'Shadows', it: 'Ombre' }),
                  -60,
                  60,
                  2
                )}
                {renderSlider(
                  'vignette',
                  tr(language, { ro: 'Vignetă', en: 'Vignette', it: 'Vignettatura' }),
                  0,
                  100,
                  5,
                  '%'
                )}
              </fieldset>
            )}

            {photoTab === 'color' && (
              <fieldset disabled={!image || saving}>
                {renderSlider(
                  'saturation',
                  tr(language, { ro: 'Saturație', en: 'Saturation', it: 'Saturazione' }),
                  0,
                  200,
                  2,
                  '%'
                )}
                {renderSlider(
                  'temperature',
                  tr(language, { ro: 'Temperatură', en: 'Temperature', it: 'Temperatura' }),
                  -60,
                  60,
                  2
                )}
                {renderSlider(
                  'tint',
                  tr(language, { ro: 'Tentă', en: 'Tint', it: 'Tinta' }),
                  -60,
                  60,
                  2
                )}
                {renderSlider(
                  'straighten',
                  tr(language, { ro: 'Îndreptare fină', en: 'Straighten', it: 'Raddrizza' }),
                  -15,
                  15,
                  0.5,
                  '°'
                )}
                <label>
                  <span className="image-adjustment-label">
                    <span>
                      {tr(language, {
                        ro: 'Comparator Înainte / După',
                        en: 'Before / After Split',
                        it: 'Confronto Prima / Dopo',
                      })}
                    </span>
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

            {photoTab === 'export' && (
              <fieldset disabled={!image || saving}>
                <label>
                  {tr(language, { ro: 'Dimensiune', en: 'Size', it: 'Dimensioni' })}
                  <select
                    value={String(maxEdge)}
                    onChange={(event) => setMaxEdge(Number(event.target.value))}
                  >
                    <option value="Infinity">
                      {tr(language, {
                        ro: 'Rezoluție integrală',
                        en: 'Full resolution',
                        it: 'Risoluzione intera',
                      })}
                    </option>
                    <option value="4096">
                      {tr(language, {
                        ro: 'Maximum 4096 px',
                        en: 'Up to 4096 px',
                        it: 'Fino a 4096 px',
                      })}
                    </option>
                  </select>
                </label>
                <label>
                  {tr(language, { ro: 'Format', en: 'Format', it: 'Formato' })}
                  <select
                    value={format}
                    onChange={(event) => setFormat(event.target.value as Format)}
                  >
                    <option value="png">PNG</option>
                    <option value="jpg">JPG</option>
                    <option value="webp">WebP</option>
                  </select>
                </label>
                {format !== 'png' && (
                  <label>
                    {tr(language, { ro: 'Calitate', en: 'Quality', it: 'Qualità' })} · {quality}%
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={quality}
                      onChange={(event) => setQuality(event.target.valueAsNumber)}
                    />
                  </label>
                )}
                <button type="button" className="image-edit-primary" onClick={save}>
                  <Download size={16} />
                  {saving
                    ? tr(language, { ro: 'Se salvează…', en: 'Saving…', it: 'Salvataggio…' })
                    : tr(language, { ro: 'Salvează ca…', en: 'Save as…', it: 'Salva come…' })}
                </button>
              </fieldset>
            )}
          </>
        )}
        {track.ext.toUpperCase() === 'GIF' && (
          <small>
            {tr(language, {
              ro: 'Copia conține un singur cadru.',
              en: 'The copy contains one frame.',
              it: 'La copia contiene un solo fotogramma.',
            })}
          </small>
        )}
        {status && <p role="status">{status}</p>}
      </div>
    </dialog>
  );
}
