import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  Monitor,
  Pause,
  Play,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../utils/i18n';

type RecordSource = 'camera' | 'screen' | 'activeVideo';

interface RecordedVideoClip {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  durationSec: number;
  sizeBytes: number;
  createdAt: string;
}

interface VideoRecorderModalProps {
  open: boolean;
  language: SapiraLanguage;
  activeVideoElement: HTMLVideoElement | null;
  canCaptureActiveVideo: boolean;
  onAddClipToQueue: (blob: Blob, name: string) => void;
  onClose: () => void;
}

function pickMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const m of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return m;
    }
  }
  return '';
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function fmtBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function VideoRecorderModal({
  open,
  language,
  activeVideoElement,
  canCaptureActiveVideo,
  onAddClipToQueue,
  onClose,
}: VideoRecorderModalProps) {
  const [source, setSource] = useState<RecordSource>('camera');
  const [withAudio, setWithAudio] = useState(true);
  const [state, setState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [clips, setClips] = useState<RecordedVideoClip[]>([]);

  const previewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const clipsRef = useRef<RecordedVideoClip[]>([]);
  clipsRef.current = clips;

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (previewRef.current) {
      previewRef.current.srcObject = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    stopTimer();
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    setState('idle');
  }, [stopTimer]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopTimer();
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      stopTracks();
      clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url));
    };
  }, [stopTimer, stopTracks]);

  // Escape closes modal when not actively recording
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && state === 'idle') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, state, onClose]);

  const startRecording = async () => {
    setError(null);
    if (typeof MediaRecorder === 'undefined') {
      setError(
        tr(language, {
          ro: 'MediaRecorder nu este suportat în acest mediu.',
          en: 'MediaRecorder is not supported in this environment.',
          it: 'MediaRecorder non è supportato in questo ambiente.',
        })
      );
      return;
    }

    try {
      let stream: MediaStream;
      if (source === 'camera') {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: withAudio,
        });
      } else if (source === 'screen') {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: withAudio,
        });
      } else {
        if (!activeVideoElement || !canCaptureActiveVideo) {
          throw new Error(
            tr(language, {
              ro: 'Nu există niciun video local activ pentru captură.',
              en: 'No active local video is playing to capture.',
              it: 'Nessun video locale attivo da registrare.',
            })
          );
        }
        const vAny = activeVideoElement as HTMLVideoElement & {
          captureStream?: () => MediaStream;
          mozCaptureStream?: () => MediaStream;
        };
        const captured = vAny.captureStream?.() || vAny.mozCaptureStream?.();
        if (!captured) {
          throw new Error('captureStream() unavailable');
        }
        stream = captured;
      }

      streamRef.current = stream;
      if (previewRef.current) {
        previewRef.current.srcObject = stream;
        previewRef.current.play().catch(() => {});
      }

      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, videoBitsPerSecond: 3_000_000 } : { videoBitsPerSecond: 3_000_000 }
      );
      recorderRef.current = recorder;
      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stopTimer();
        const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
        chunksRef.current = [];
        // Only stop tracks for camera/screen (don't stop activeVideoElement playback tracks)
        if (source !== 'activeVideo') {
          stopTracks();
        } else if (previewRef.current) {
          previewRef.current.srcObject = null;
        }
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const now = new Date();
          const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
            now.getDate()
          ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
            now.getMinutes()
          ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
          const clip: RecordedVideoClip = {
            id: `vrec_${Date.now()}`,
            name: `Sapira-Rec-${stamp}.webm`,
            blob,
            url,
            durationSec: Math.max(1, elapsedRef.current),
            sizeBytes: blob.size,
            createdAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setClips((prev) => [clip, ...prev]);
        }
        setState('idle');
      };

      // If user stops screen sharing via OS bar
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
        };
      });

      recorder.start(500);
      setState('recording');
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSec(elapsedRef.current);
      }, 1000);
    } catch (err) {
      stopTracks();
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg || 'Permission denied or capture unavailable.');
      setState('idle');
    }
  };

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      stopTimer();
      setState('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      setState('recording');
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSec(elapsedRef.current);
      }, 1000);
    }
  };

  const deleteClip = (id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((c) => c.id !== id);
    });
  };

  const downloadClip = (clip: RecordedVideoClip) => {
    const a = document.createElement('a');
    a.href = clip.url;
    a.download = clip.name;
    a.click();
  };

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (state === 'idle') onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        className="plugins-modal-shell vrec-modal-shell"
        role="dialog"
        aria-modal="true"
        aria-label="Video Recorder Studio"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="plugins-modal-header">
          <div className="plugins-header-brand">
            <div className="plugins-header-icon">
              <Video size={19} />
            </div>
            <div>
              <div className="plugins-header-title-row">
                <h2>Video Recorder Studio</h2>
                {state !== 'idle' && (
                  <span className="vrec-live-pill">
                    ● {state === 'paused' ? 'PAUSED' : 'REC'} {fmtTime(elapsedSec)}
                  </span>
                )}
              </div>
              <p className="library-subtitle">
                {tr(language, {
                  ro: 'Înregistrează video din cameră, captură ecran sau clip local (.webm VP9/Opus)',
                  en: 'Record from webcam, screen capture, or active local video (.webm VP9/Opus)',
                  it: 'Registra da webcam, cattura schermo o video locale attivo (.webm VP9/Opus)',
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              if (state !== 'idle') stopRecording();
              onClose();
            }}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </header>

        <div className="vrec-body">
          <div className="vrec-source-row">
            <button
              type="button"
              disabled={state !== 'idle'}
              className={`plugins-filter-pill ${source === 'camera' ? 'is-active' : ''}`}
              onClick={() => setSource('camera')}
            >
              <Camera size={13} />
              <span>{tr(language, { ro: 'Cameră & Mic', en: 'Camera & Mic', it: 'Webcam & Mic' })}</span>
            </button>
            <button
              type="button"
              disabled={state !== 'idle'}
              className={`plugins-filter-pill ${source === 'screen' ? 'is-active' : ''}`}
              onClick={() => setSource('screen')}
            >
              <Monitor size={13} />
              <span>{tr(language, { ro: 'Captură Ecran', en: 'Screen Capture', it: 'Cattura Schermo' })}</span>
            </button>
            <button
              type="button"
              disabled={state !== 'idle' || !canCaptureActiveVideo}
              className={`plugins-filter-pill ${source === 'activeVideo' ? 'is-active' : ''}`}
              onClick={() => setSource('activeVideo')}
              title={
                !canCaptureActiveVideo
                  ? tr(language, {
                      ro: 'Deschide mai întâi un fișier video local',
                      en: 'Open a local video file first',
                      it: 'Apri prima un file video locale',
                    })
                  : undefined
              }
            >
              <Film size={13} />
              <span>{tr(language, { ro: 'Clip din Video Curent', en: 'Active Video Clip', it: 'Clip da Video Attivo' })}</span>
            </button>

            <label className="vrec-audio-toggle">
              <input
                type="checkbox"
                checked={withAudio}
                disabled={state !== 'idle' || source === 'activeVideo'}
                onChange={(e) => setWithAudio(e.target.checked)}
              />
              <span>Audio</span>
            </label>
          </div>

          <div className="vrec-preview-box">
            <video ref={previewRef} className="vrec-preview-video" muted playsInline autoPlay />
            {state === 'idle' && (
              <div className="vrec-preview-placeholder">
                <Video size={28} />
                <span>
                  {tr(language, {
                    ro: 'Apasă „Începe înregistrarea” pentru previzualizare live',
                    en: 'Click "Start Recording" for live preview',
                    it: 'Premi "Avvia registrazione" per l’anteprima live',
                  })}
                </span>
              </div>
            )}
          </div>

          {error && <div className="vrec-error">{error}</div>}

          <div className="vrec-controls-row">
            {state === 'idle' ? (
              <button type="button" className="library-btn primary vrec-rec-btn" onClick={() => void startRecording()}>
                <span className="vrec-dot" />
                <span>
                  {tr(language, {
                    ro: 'Începe înregistrarea',
                    en: 'Start Recording',
                    it: 'Avvia registrazione',
                  })}
                </span>
              </button>
            ) : (
              <>
                <button type="button" className="library-btn" onClick={togglePause}>
                  {state === 'paused' ? <Play size={14} /> : <Pause size={14} />}
                  <span>
                    {state === 'paused'
                      ? tr(language, { ro: 'Reia', en: 'Resume', it: 'Riprendi' })
                      : tr(language, { ro: 'Pauză', en: 'Pause', it: 'Pausa' })}
                  </span>
                </button>
                <button type="button" className="library-btn primary" onClick={stopRecording}>
                  <Square size={13} />
                  <span>{tr(language, { ro: 'Oprește & Salvează', en: 'Stop & Save', it: 'Ferma e Salva' })}</span>
                </button>
              </>
            )}
          </div>

          {clips.length > 0 && (
            <div className="vrec-clips-list">
              <div className="vrec-clips-title">
                {tr(language, {
                  ro: `Clipuri înregistrate (${clips.length})`,
                  en: `Recorded clips (${clips.length})`,
                  it: `Clip registrate (${clips.length})`,
                })}
              </div>
              {clips.map((clip) => (
                <div key={clip.id} className="vrec-clip-row">
                  <div className="vrec-clip-meta">
                    <strong>{clip.name}</strong>
                    <span>
                      {fmtTime(clip.durationSec)} · {fmtBytes(clip.sizeBytes)} · {clip.createdAt}
                    </span>
                  </div>
                  <div className="vrec-clip-actions">
                    <button
                      type="button"
                      className="library-btn primary"
                      onClick={() => {
                        onAddClipToQueue(clip.blob, clip.name);
                        onClose();
                      }}
                    >
                      <Play size={12} />
                      <span>{tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}</span>
                    </button>
                    <button type="button" className="library-btn" onClick={() => downloadClip(clip)}>
                      <Download size={12} />
                      <span>.webm</span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => deleteClip(clip.id)}
                      aria-label="Delete"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
