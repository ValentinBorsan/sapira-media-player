import { useEffect, useRef, useState } from 'react';
import { Download, Mic, Pause, Play, Square, Trash2, X } from 'lucide-react';
import { tr, type SapiraLanguage } from '../utils/i18n';

interface RecordedTake {
  id: string;
  name: string;
  url: string;
  blob: Blob;
  durationSec: number;
  createdAt: string;
}

interface VoiceMemoModalProps {
  open: boolean;
  language: SapiraLanguage;
  onPlayTake?: (blob: Blob, name: string) => void;
  onClose: () => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function VoiceMemoModal({ open, language, onPlayTake, onClose }: VoiceMemoModalProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [takes, setTakes] = useState<RecordedTake[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const chunksRef = useRef<Blob[]>([]);
  const elapsedRef = useRef<number>(0);
  const takesRef = useRef<RecordedTake[]>([]);
  takesRef.current = takes;

  const stopHardware = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    analyserRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      stopHardware();
      setStatus('idle');
      setElapsedSec(0);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      stopHardware();
      takesRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, []);

  useEffect(() => {
    if (status !== 'recording') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        elapsedRef.current = prev + 1;
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const paintMeter = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const data = new Uint8Array(analyser.frequencyBinCount);

    const loop = () => {
      analyser.getByteTimeDomainData(data);
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#070b16';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(171, 201, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      ctx.beginPath();
      const slice = w / data.length;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        const y = h / 2 + v * (h * 0.42);
        if (i === 0) ctx.moveTo(0, y);
        else ctx.lineTo(i * slice, y);
      }
      ctx.strokeStyle = '#abc9ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      analyserRef.current = analyser;

      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsedSec(0);

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size > 0) {
          const now = new Date();
          const stamp = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}`;
          const take: RecordedTake = {
            id: `memo_${Date.now().toString(36)}`,
            name: `Sapira-Memo-${stamp}.webm`,
            url: URL.createObjectURL(blob),
            blob,
            durationSec: Math.max(1, elapsedRef.current),
            createdAt: now.toLocaleTimeString(),
          };
          setTakes((prev) => [take, ...prev]);
        }
        stopHardware();
        setStatus('idle');
      };

      recorderRef.current = rec;
      rec.start(250);
      setStatus('recording');
      paintMeter();
    } catch {
      setError(
        tr(language, {
          ro: 'Nu am acces la microfon. Verifică permisiunile sistemului.',
          en: 'Microphone access denied or unavailable. Check system permissions.',
          it: 'Accesso al microfono negato o non disponibile.',
        })
      );
      stopHardware();
    }
  };

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setStatus('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      setStatus('recording');
    }
  };

  const stopRecording = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  if (!open) return null;

  return (
    <div className="pptx-backdrop" role="dialog" aria-modal="true" aria-label="Voice Memo Studio">
      <div className="voice-memo-shell">
        <header className="pptx-toolbar">
          <div className="pptx-brand">
            <Mic size={17} />
            <span className="pptx-doc-name">
              {tr(language, {
                ro: 'Voice Memo & Repetiții Studio',
                en: 'Voice Memo & Rehearsal Studio',
                it: 'Voice Memo & Prove Studio',
              })}
            </span>
          </div>
          <button type="button" className="drawer-chip-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </header>

        <div className="voice-memo-body">
          <canvas ref={canvasRef} width={520} height={110} className="voice-memo-canvas" />

          <div className="voice-memo-clock">
            <span className={`voice-memo-dot ${status === 'recording' ? 'is-live' : ''}`} />
            <span>{fmtSec(elapsedSec)}</span>
          </div>

          {error && <div className="pptx-font-warning">{error}</div>}

          <div className="voice-memo-controls">
            {status === 'idle' ? (
              <button type="button" className="drawer-chip-btn accent" onClick={() => void startRecording()}>
                <Mic size={15} />
                <span>{tr(language, { ro: 'Începe înregistrarea', en: 'Start Recording', it: 'Avvia registrazione' })}</span>
              </button>
            ) : (
              <>
                <button type="button" className="drawer-chip-btn" onClick={togglePause}>
                  {status === 'recording' ? <Pause size={15} /> : <Play size={15} />}
                  <span>
                    {status === 'recording'
                      ? tr(language, { ro: 'Pauză', en: 'Pause', it: 'Pausa' })
                      : tr(language, { ro: 'Continuă', en: 'Resume', it: 'Riprendi' })}
                  </span>
                </button>
                <button type="button" className="drawer-chip-btn accent" onClick={stopRecording}>
                  <Square size={14} />
                  <span>{tr(language, { ro: 'Oprește & Salvează', en: 'Stop & Save', it: 'Ferma e salva' })}</span>
                </button>
              </>
            )}
          </div>

          <div className="voice-memo-list">
            {takes.length === 0 ? (
              <div className="pptx-empty" style={{ textAlign: 'center', padding: '14px 0' }}>
                {tr(language, {
                  ro: 'Nicio înregistrare încă. Apasă „Începe înregistrarea” pentru o notiță vocală sau repetiție.',
                  en: 'No recordings yet. Click Start Recording for a voice memo or presentation rehearsal.',
                  it: 'Nessuna registrazione ancora. Premi Avvia registrazione.',
                })}
              </div>
            ) : (
              takes.map((t) => (
                <div key={t.id} className="voice-memo-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="pptx-doc-name" style={{ fontSize: 13 }}>{t.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
                      {fmtSec(t.durationSec)} · {t.createdAt}
                    </div>
                  </div>
                  <audio controls src={t.url} style={{ height: 30, maxWidth: 190 }} />
                  {onPlayTake && (
                    <button
                      type="button"
                      className="drawer-chip-btn accent"
                      onClick={() => onPlayTake(t.blob, t.name)}
                      title={tr(language, { ro: 'Redă în Sapira', en: 'Play in Sapira', it: 'Riproduci in Sapira' })}
                    >
                      <Play size={13} />
                    </button>
                  )}
                  <a className="drawer-chip-btn" href={t.url} download={t.name} title="Download .webm">
                    <Download size={13} />
                  </a>
                  <button
                    type="button"
                    className="drawer-chip-btn"
                    onClick={() => {
                      URL.revokeObjectURL(t.url);
                      setTakes((prev) => prev.filter((x) => x.id !== t.id));
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
