import { Check, Crop, Download, FlipHorizontal2, Redo2, RotateCw, ScanEye, Sun, Undo2, X } from 'lucide-react';
import type { PointerEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { MediaTrack } from '../types/media';

const initialEdits = { top: 0, right: 0, bottom: 0, left: 0, rotation: 0, mirror: false, brightness: 100 };
type Edits = typeof initialEdits;
type Format = 'png' | 'jpg' | 'webp';
type Box = { x: number; y: number; width: number; height: number };
const MAX_EXPORT_PIXELS = 32_000_000;
const MAX_EXPORT_EDGE = 8192;
const fullBox: Box = { x: 0, y: 0, width: 1, height: 1 };

function renderImage(canvas: HTMLCanvasElement, image: HTMLImageElement, edits: Edits, maxEdge: number) {
  const left = Math.floor(image.naturalWidth * edits.left / 100);
  const top = Math.floor(image.naturalHeight * edits.top / 100);
  const width = Math.max(1, image.naturalWidth - left - Math.floor(image.naturalWidth * edits.right / 100));
  const height = Math.max(1, image.naturalHeight - top - Math.floor(image.naturalHeight * edits.bottom / 100));
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const drawWidth = Math.max(1, Math.round(width * scale));
  const drawHeight = Math.max(1, Math.round(height * scale));
  const sideways = edits.rotation % 180 !== 0;
  canvas.width = sideways ? drawHeight : drawWidth;
  canvas.height = sideways ? drawWidth : drawHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(edits.rotation * Math.PI / 180);
  context.scale(edits.mirror ? -1 : 1, 1);
  context.filter = `brightness(${edits.brightness}%)`;
  context.drawImage(image, left, top, width, height, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
}

export function ImageEditor({ track, ro, onClose }: { track: MediaTrack; ro: boolean; onClose: () => void }) {
  const [history, setHistory] = useState({ entries: [initialEdits], index: 0 });
  const edits = history.entries[history.index];
  const commit = (next: Edits) => setHistory((state) => ({
    entries: [...state.entries.slice(0, state.index + 1), next],
    index: state.index + 1,
  }));
  const [brightnessDraft, setBrightnessDraft] = useState<number | null>(null);
  const brightnessDrag = useRef(false);
  const activeEdits = brightnessDraft === null ? edits : { ...edits, brightness: brightnessDraft };
  const [savedEdits, setSavedEdits] = useState(initialEdits);
  const dirty = Object.keys(initialEdits).some((name) => {
    const key = name as keyof Edits;
    return activeEdits[key] !== savedEdits[key];
  });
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
    source.onerror = () => setStatus(ro ? 'Imaginea nu a putut fi pregătită pentru editare.' : 'Unable to load the image for editing.');
    source.src = track.url;
    return () => { source.onload = null; source.onerror = null; };
  }, [track.url, track.isRemote, ro]);

  useEffect(() => {
    if (!image || !preview.current) return;
    const adjusted = brightnessDraft === null ? edits : { ...edits, brightness: brightnessDraft };
    renderImage(preview.current, image, crop || compare ? initialEdits : adjusted, 1200);
  }, [image, edits, brightnessDraft, crop, compare]);

  const save = async () => {
    if (!image || saving) return;
    setSaving(true);
    setStatus('');
    try {
      const width = Math.max(1, image.naturalWidth - Math.floor(image.naturalWidth * edits.left / 100) - Math.floor(image.naturalWidth * edits.right / 100));
      const height = Math.max(1, image.naturalHeight - Math.floor(image.naturalHeight * edits.top / 100) - Math.floor(image.naturalHeight * edits.bottom / 100));
      if (maxEdge === Infinity && (width * height > MAX_EXPORT_PIXELS || Math.max(width, height) > MAX_EXPORT_EDGE)) {
        setStatus(ro ? 'Imaginea este prea mare pentru export la 100%. Alege dimensiunea de 4096 px.' : 'Image too large for full-size export. Choose the 4096 px size.');
        return;
      }
      const canvas = document.createElement('canvas');
      renderImage(canvas, image, edits, maxEdge);
      const mime = format === 'jpg' ? 'image/jpeg' : `image/${format}`;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result?.type === mime ? resolve(result) : reject(new Error('Encoding failed')), mime, quality / 100);
      });
      if (window.sapira) {
        const saved = await window.sapira.saveEditedImage({
          data: new Uint8Array(await blob.arrayBuffer()), name: track.name, format,
        });
        if (saved) {
          setSavedEdits(edits);
          setStatus(ro ? 'Copia a fost salvată.' : 'Copy saved.');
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
      setStatus(ro ? 'Copia nu a putut fi salvată.' : 'Unable to save the copy.');
    } finally {
      setSaving(false);
    }
  };

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  };

  const moveCrop = (event: PointerEvent<HTMLDivElement>) => {
    if (!anchor.current || !image) return;
    const origin = anchor.current;
    const current = point(event);
    let width = Math.abs(current.x - origin.x);
    let height = Math.abs(current.y - origin.y);
    if (ratio) {
      const normalizedRatio = ratio * image.naturalHeight / image.naturalWidth;
      width = Math.min(width, height * normalizedRatio);
      height = width / normalizedRatio;
    }
    setBox({ x: current.x >= origin.x ? origin.x : origin.x - width, y: current.y >= origin.y ? origin.y : origin.y - height, width, height });
  };

  const applyCrop = () => {
    commit({ ...edits, left: box.x * 100, right: (1 - box.x - box.width) * 100,
      top: box.y * 100, bottom: (1 - box.y - box.height) * 100 });
    setCrop(false);
  };

  return (
    <dialog ref={dialog} className="image-stage image-editor" onCancel={(event) => { event.preventDefault(); if (confirmClose) setConfirmClose(false); else if (crop) setCrop(false); else requestClose(); }} aria-label={ro ? 'Editare imagine' : 'Image editor'}>
      <div className="image-editor-preview">
        {image && (
          <div className="image-crop-surface" data-crop={crop}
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
            onPointerUp={(event) => { moveCrop(event); anchor.current = null; }}
            onPointerCancel={() => { anchor.current = null; }}>
            <canvas ref={preview} role="img" aria-label={track.name} />
            {compare && <span className="image-original-indicator">Original</span>}
            {crop && <span className="image-crop-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}>
              {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => (
                <i key={corner} data-corner={corner} />
              ))}
            </span>}
          </div>
        )}
      </div>
      <div className="image-editor-tools">
        <header className="image-editor-heading">
          <h2>{crop ? (ro ? 'Decupare' : 'Crop') : (ro ? 'Editare fotografie' : 'Edit photo')}</h2>
          <button className="icon-btn" type="button" aria-label={ro ? 'Închide editorul' : 'Close editor'} disabled={saving} onClick={requestClose}><X size={18} /></button>
          <p title={track.name}>{track.name} · {track.ext.toUpperCase()}</p>
        </header>
        {confirmClose ? (
          <div className="image-toolbar" role="group" aria-label={ro ? 'Modificări nesalvate' : 'Unsaved changes'}>
            <p>{ro ? 'Renunți la modificările nesalvate?' : 'Discard unsaved changes?'}</p>
            <button type="button" autoFocus onClick={() => setConfirmClose(false)}>{ro ? 'Continuă editarea' : 'Keep editing'}</button>
            <button type="button" onClick={onClose}>{ro ? 'Renunță la modificări' : 'Discard changes'}</button>
          </div>
        ) : crop ? (
          <div className="image-toolbar image-edit-actions">
            <select aria-label={ro ? 'Proporții' : 'Aspect ratio'} value={ratio} onChange={(event) => {
              const next = Number(event.target.value);
              setRatio(next);
              if (!next || !image) { setBox(fullBox); return; }
              const normalized = next * image.naturalHeight / image.naturalWidth;
              const width = Math.min(1, normalized);
              const height = Math.min(1, 1 / normalized);
              setBox({ x: (1 - width) / 2, y: (1 - height) / 2, width, height });
            }}>
              <option value={0}>{ro ? 'Liber' : 'Free'}</option>
              <option value={1}>1:1</option>
              <option value={4 / 3}>4:3</option>
              <option value={16 / 9}>16:9</option>
            </select>
            <button type="button" disabled={box.width < .01 || box.height < .01} className="image-edit-primary" onClick={applyCrop}><Check />{ro ? 'Aplică' : 'Apply'}</button>
            <button type="button" onClick={() => setCrop(false)}>{ro ? 'Renunță' : 'Cancel'}</button>
          </div>
        ) : (
          <>
            <div className="image-toolbar image-edit-actions">
              <button type="button" disabled={history.index === 0} onClick={() => setHistory({ ...history, index: history.index - 1 })}><Undo2 />{ro ? 'Anulează' : 'Undo'}</button>
              <button type="button" disabled={history.index === history.entries.length - 1} onClick={() => setHistory({ ...history, index: history.index + 1 })}><Redo2 />{ro ? 'Refă' : 'Redo'}</button>
              <button type="button" disabled={!image} onClick={() => {
                setRatio(0);
                setBox({ x: edits.left / 100, y: edits.top / 100, width: 1 - (edits.left + edits.right) / 100, height: 1 - (edits.top + edits.bottom) / 100 });
                setCrop(true);
              }}><Crop />{ro ? 'Decupează' : 'Crop'}</button>
              <button type="button" disabled={!image} onClick={() => commit({ ...edits, rotation: (edits.rotation + 90) % 360 })}><RotateCw />{ro ? 'Rotește' : 'Rotate'}</button>
              <button type="button" disabled={!image} aria-pressed={edits.mirror} onClick={() => commit({ ...edits, mirror: !edits.mirror })}><FlipHorizontal2 />{ro ? 'Oglindește' : 'Mirror'}</button>
              <button type="button" disabled={!image}
                onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setCompare(true); }}
                onPointerUp={() => setCompare(false)} onPointerCancel={() => setCompare(false)}
                onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') setCompare(true); }}
                onKeyUp={() => setCompare(false)} onBlur={() => setCompare(false)}
                aria-pressed={compare} title={ro ? 'Ține apăsat pentru original' : 'Hold to see original'}><ScanEye />Original</button>
              <button type="button" disabled={!image} onClick={() => commit(initialEdits)}>{ro ? 'Resetează' : 'Reset'}</button>
            </div>
            <fieldset disabled={!image || saving}>
              <legend>{ro ? 'Ajustări' : 'Adjustments'}</legend>
              <label><span className="image-adjustment-label"><Sun size={15} />{ro ? 'Luminozitate' : 'Brightness'}<output>{activeEdits.brightness}%</output></span>
                <input type="range" min="40" max="160" step="5" value={activeEdits.brightness}
                  onPointerDown={(event) => {
                    brightnessDrag.current = true;
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onChange={(event) => {
                    const value = event.currentTarget.valueAsNumber;
                    if (brightnessDrag.current) setBrightnessDraft(value);
                    else commit({ ...edits, brightness: value });
                  }}
                  onPointerUp={(event) => {
                    if (!brightnessDrag.current) return;
                    brightnessDrag.current = false;
                    const value = event.currentTarget.valueAsNumber;
                    setBrightnessDraft(null);
                    if (value !== edits.brightness) commit({ ...edits, brightness: value });
                  }}
                  onLostPointerCapture={() => {
                    brightnessDrag.current = false;
                    setBrightnessDraft(null);
                  }} />
              </label>
            </fieldset>
            <fieldset disabled={!image || saving}>
              <legend>{ro ? 'Salvare' : 'Export'}</legend>
              <label>{ro ? 'Dimensiune' : 'Size'}
                <select value={String(maxEdge)} onChange={(event) => setMaxEdge(Number(event.target.value))}>
                  <option value="Infinity">{ro ? 'Rezoluție integrală' : 'Full resolution'}</option>
                  <option value="4096">{ro ? 'Maximum 4096 px' : 'Up to 4096 px'}</option>
                </select>
              </label>
              <label>Format
                <select value={format} onChange={(event) => setFormat(event.target.value as Format)}>
                  <option value="png">PNG</option><option value="jpg">JPG</option><option value="webp">WebP</option>
                </select>
              </label>
              {format !== 'png' && <label>{ro ? 'Calitate' : 'Quality'} · {quality}%
                <input type="range" min="10" max="100" value={quality} onChange={(event) => setQuality(event.target.valueAsNumber)} />
              </label>}
              <button type="button" className="image-edit-primary" onClick={save}><Download size={16} />{saving ? (ro ? 'Se salvează…' : 'Saving…') : (ro ? 'Salvează ca…' : 'Save as…')}</button>
            </fieldset>
          </>
        )}
        {track.ext.toUpperCase() === 'GIF' && <small>{ro ? 'Copia conține un singur cadru.' : 'The copy contains one frame.'}</small>}
        {status && <p role="status">{status}</p>}
      </div>
    </dialog>
  );
}
