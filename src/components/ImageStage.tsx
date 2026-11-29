import { useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize, Minimize, Pencil, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { ImageEditor } from './ImageEditor';
import type { MediaTrack } from '../types/media';

interface ImageStageProps {
  track: MediaTrack;
  language: string;
  isFullscreen: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onFullscreen: () => void;
  onStopSlideshow?: () => void;
}

const zoomLevels = [1, 1.25, 1.5, 2, 3];

export function ImageStage({ track, language, isFullscreen, onPrev, onNext, onFullscreen, onStopSlideshow }: ImageStageProps) {
  const [editing, setEditing] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [failed, setFailed] = useState(false);
  const ro = language === 'ro';
  const fullscreenLabel = isFullscreen
    ? (ro ? 'Ieși din ecran complet' : 'Exit fullscreen')
    : (ro ? 'Ecran complet' : 'Fullscreen');

  if (editing) return <ImageEditor track={track} ro={ro} onClose={() => setEditing(false)} />;

  return (
    <section className="image-stage" aria-label={ro ? 'Vizualizator de imagini' : 'Image viewer'}>
      <div className="image-viewport" onDoubleClick={onFullscreen}>
        {failed ? (
          <p role="status">{ro ? 'Imaginea nu a putut fi deschisă.' : 'Unable to open this image.'}</p>
        ) : (
          <img
            className={rotation % 180 ? 'image-preview sideways' : 'image-preview'}
            src={track.url}
            alt={track.name}
            draggable={false}
            onError={() => setFailed(true)}
            style={{ transform: `rotate(${rotation}deg) scale(${zoomLevels[zoom]})` }}
          />
        )}
      </div>
      <div className="image-toolbar image-viewer-toolbar">
        {onStopSlideshow && <button type="button" onClick={onStopSlideshow}>{ro ? 'Oprește prezentarea' : 'Stop slideshow'}</button>}
        <button type="button" className="image-edit-primary" disabled={failed} onClick={() => { onStopSlideshow?.(); setEditing(true); }}><Pencil />{ro ? 'Editează' : 'Edit'}</button>
        <button type="button" onClick={onPrev} disabled={!onPrev} aria-label={ro ? 'Anterior' : 'Previous'}><ChevronLeft /></button>
        <button type="button" onClick={onNext} disabled={!onNext} aria-label={ro ? 'Următor' : 'Next'}><ChevronRight /></button>
        <button type="button" onClick={() => setZoom(zoom - 1)} disabled={failed || zoom === 0} aria-label={ro ? 'Micșorează' : 'Zoom out'}><ZoomOut /></button>
        <button type="button" onClick={() => { setZoom(0); setRotation(0); }} disabled={failed} title={ro ? 'Resetează imaginea' : 'Reset image'}>{Math.round(zoomLevels[zoom] * 100)}%</button>
        <button type="button" onClick={() => setZoom(zoom + 1)} disabled={failed || zoom === zoomLevels.length - 1} aria-label={ro ? 'Mărește' : 'Zoom in'}><ZoomIn /></button>
        <button type="button" onClick={() => setRotation((rotation + 90) % 360)} disabled={failed} aria-label={ro ? 'Rotește' : 'Rotate'}><RotateCw /></button>
        <button type="button" onClick={onFullscreen} aria-label={fullscreenLabel}>{isFullscreen ? <Minimize /> : <Maximize />}</button>
      </div>
    </section>
  );
}
