import { convertedImageExtensions } from '../../electron/imageFormats';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize, Minimize, Pencil, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { ImageEditor } from './ImageEditor';
import type { MediaTrack } from '../types/media';
import { tr } from '../utils/i18n';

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
  const openError = convertedImageExtensions.has(track.ext.toLowerCase())
    ? tr(language, {
        ro: 'Imaginea nu a putut fi decodată. Formatul sau modelul camerei poate necesita un decodor suplimentar.',
        en: 'Unable to decode this image. The format or camera model may require an additional decoder.',
        it: 'Impossibile decodificare questa immagine. Il formato o il modello della fotocamera potrebbe richiedere un decoder aggiuntivo.',
      })
    : tr(language, {
        ro: 'Imaginea nu a putut fi deschisă.',
        en: 'Unable to open this image.',
        it: 'Impossibile aprire questa immagine.',
      });
  const fullscreenLabel = isFullscreen
    ? tr(language, { ro: 'Ieși din ecran complet', en: 'Exit fullscreen', it: 'Esci da schermo intero' })
    : tr(language, { ro: 'Ecran complet', en: 'Fullscreen', it: 'Schermo intero' });

  if (editing) return <ImageEditor track={track} language={language} onClose={() => setEditing(false)} />;

  return (
    <section className="image-stage" aria-label={tr(language, { ro: 'Vizualizator de imagini', en: 'Image viewer', it: 'Visualizzatore immagini' })}>
      <div className="image-viewport" onDoubleClick={onFullscreen}>
        {failed ? (
          <p role="status">{openError}</p>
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
        {onStopSlideshow && <button type="button" onClick={onStopSlideshow}>{tr(language, { ro: 'Oprește prezentarea', en: 'Stop slideshow', it: 'Ferma presentazione' })}</button>}
        <button type="button" className="image-edit-primary" disabled={failed} onClick={() => { onStopSlideshow?.(); setEditing(true); }}><Pencil />{tr(language, { ro: 'Photo Studio', en: 'Photo Studio', it: 'Photo Studio' })}</button>
        <button type="button" onClick={onPrev} disabled={!onPrev} aria-label={tr(language, { ro: 'Anterior', en: 'Previous', it: 'Precedente' })}><ChevronLeft /></button>
        <button type="button" onClick={onNext} disabled={!onNext} aria-label={tr(language, { ro: 'Următor', en: 'Next', it: 'Successivo' })}><ChevronRight /></button>
        <button type="button" onClick={() => setZoom(zoom - 1)} disabled={failed || zoom === 0} aria-label={tr(language, { ro: 'Micșorează', en: 'Zoom out', it: 'Riduci zoom' })}><ZoomOut /></button>
        <button type="button" onClick={() => { setZoom(0); setRotation(0); }} disabled={failed} title={tr(language, { ro: 'Resetează imaginea', en: 'Reset image', it: 'Ripristina immagine' })}>{Math.round(zoomLevels[zoom] * 100)}%</button>
        <button type="button" onClick={() => setZoom(zoom + 1)} disabled={failed || zoom === zoomLevels.length - 1} aria-label={tr(language, { ro: 'Mărește', en: 'Zoom in', it: 'Ingrandisci' })}><ZoomIn /></button>
        <button type="button" onClick={() => setRotation((rotation + 90) % 360)} disabled={failed} aria-label={tr(language, { ro: 'Rotește', en: 'Rotate', it: 'Ruota' })}><RotateCw /></button>
        <button type="button" onClick={onFullscreen} aria-label={fullscreenLabel}>{isFullscreen ? <Minimize /> : <Maximize />}</button>
      </div>
    </section>
  );
}
