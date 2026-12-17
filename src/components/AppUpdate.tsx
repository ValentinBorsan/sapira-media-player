import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Palette,
  ShieldCheck,
  Sliders,
  Subtitles,
  Tv2,
  Video,
  X,
} from 'lucide-react';
import type { UpdateProgressEvent, UpdateStatus } from '../../electron/appUpdates';
import { tr, type SapiraLanguage } from '../utils/i18n';

export const updateCopy = {
  en: ['Check for updates', 'Update available', 'Install update now', 'Later', 'Sapira is up to date.', 'Could not check for updates. Try again later.', 'Updates are managed by Microsoft Store.', 'Open Store', 'Installed', 'Update could not be installed.'],
  ro: ['Verifică actualizările', 'Actualizare disponibilă', 'Instalează actualizarea acum', 'Mai târziu', 'Sapira este la zi.', 'Verificarea a eșuat. Încearcă din nou mai târziu.', 'Microsoft Store gestionează actualizările.', 'Deschide magazinul', 'Instalată', 'Actualizarea nu a putut fi instalată.'],
  it: ['Controlla aggiornamenti', 'Aggiornamento disponibile', 'Installa aggiornamento ora', 'Più tardi', 'Sapira è aggiornato.', 'Verifica non riuscita. Riprova più tardi.', 'Microsoft Store gestisce gli aggiornamenti.', 'Apri lo Store', 'Installata', 'Impossibile installare l’aggiornamento.'],
};

const RELEASE_HIGHLIGHTS = [
  {
    icon: Cpu,
    title: { ro: 'Sapira Adaptive Engine v2.0', en: 'Sapira Adaptive Engine v2.0', it: 'Sapira Adaptive Engine v2.0' },
    text: {
      ro: 'Decodare și encodare GPU, Zero-Copy Remux, HDR10 → SDR și audio Hi-Res FLAC / DSD.',
      en: 'GPU decode/encode, Zero-Copy Remux, HDR10 → SDR tone-mapping, and Hi-Res FLAC / DSD audio.',
      it: 'Decodifica/codifica GPU, Zero-Copy Remux, HDR10 → SDR e audio Hi-Res FLAC / DSD.',
    },
  },
  {
    icon: Sliders,
    title: { ro: 'Codec Library', en: 'Codec Library', it: 'Libreria Codec' },
    text: {
      ro: 'Alegi manual codecul Video/Audio, profilul (Auto, Studio Max, Eco) sau un binar FFmpeg propriu.',
      en: 'Pick preferred Video/Audio codecs, profile (Auto, Studio Max, Eco), or a custom FFmpeg binary.',
      it: 'Scegli codec Video/Audio, profilo (Auto, Studio Max, Eco) o un binario FFmpeg personalizzato.',
    },
  },
  {
    icon: Tv2,
    title: { ro: 'Mod Big Screen & Telecomandă QR', en: 'Big Screen Mode & QR Remote', it: 'Modalità TV & Telecomando QR' },
    text: {
      ro: 'Interfață 10-Foot pentru TV (F10), navigare D-Pad / Gamepad și telecomandă pe telefon prin Wi-Fi local.',
      en: '10-Foot TV UI (F10), D-Pad / Gamepad navigation, and local Wi-Fi phone remote via QR code.',
      it: 'Interfaccia TV 10-Foot (F10), navigazione D-Pad / Gamepad e telecomando QR su Wi-Fi locale.',
    },
  },
  {
    icon: Subtitles,
    title: { ro: 'Auto-Subtitrări & Sincronizare', en: 'Auto-Subtitles & Sync', it: 'Sottotitoli Automatici' },
    text: {
      ro: 'Caută automat în Subs/, repară diacriticele Windows-1250 și sincronizează fin cu G / H (±100 ms).',
      en: 'Scans Subs/ folders, fixes legacy encodings automatically, and fine-tunes sync with G / H (±100 ms).',
      it: 'Cerca in Subs/, corregge la codifica caratteri e sincronizza con G / H (±100 ms).',
    },
  },
  {
    icon: Palette,
    title: { ro: 'CyberNova 2099 & HoloCore 2099', en: 'CyberNova 2099 & HoloCore 2099', it: 'CyberNova 2099 & HoloCore 2099' },
    text: {
      ro: 'Temă completă HUD cu geometrie unghiulară și plugin de artwork holografic 60fps pe scena audio.',
      en: 'Full angular HUD theme and 60fps holographic quantum-core stage artwork plugin.',
      it: 'Tema HUD completo e plugin artwork olografico 60fps sulla scena audio.',
    },
  },
  {
    icon: Video,
    title: { ro: 'Video Recorder & YouTube Studio', en: 'Video Recorder & YouTube Studio', it: 'Video Recorder & YouTube Studio' },
    text: {
      ro: 'Înregistrare locală .webm (cameră, ecran, clip video) și redare link-uri YouTube prin embed oficial.',
      en: 'Local .webm recording (webcam, screen, video clip) and official privacy-enhanced YouTube embed player.',
      it: 'Registrazione locale .webm (webcam, schermo, clip) e player YouTube embed ufficiale.',
    },
  },
] as const;

function fmtMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AppUpdate({ language, busy, manual }: { language: SapiraLanguage; busy: boolean; manual: number }) {
  const [status, setStatus] = useState<UpdateStatus>();
  const [progress, setProgress] = useState<UpdateProgressEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const copy = updateCopy[language];

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const result = await window.sapira?.checkUpdate();
        if (cancelled || !result) return;
        if (
          manual ||
          (result.kind === 'update' && localStorage.getItem('sapira.update.dismissed') !== result.version)
        ) {
          setErrorMsg(null);
          setProgress(null);
          setInstalling(false);
          setStatus(result);
        }
      } catch {
        if (manual && !cancelled) setStatus({ kind: 'unavailable' });
      }
    }, manual ? 0 : 4000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [manual]);

  useEffect(() => {
    const unsub = window.sapira?.onUpdateProgress?.((ev) => {
      setProgress(ev);
      if (ev.phase === 'error') {
        setInstalling(false);
        setErrorMsg(ev.message || copy[9]);
      } else if (ev.phase === 'done') {
        setInstalling(false);
      }
    });
    return () => {
      unsub?.();
    };
  }, [copy]);

  const visible = Boolean(status && (!busy || manual));

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !installing) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [visible, installing, status]);

  function close() {
    if (installing) return;
    if (status?.kind === 'update') {
      localStorage.setItem('sapira.update.dismissed', status.version);
    }
    setStatus(undefined);
    setProgress(null);
    setErrorMsg(null);
  }

  async function handleDirectInstall() {
    if (!status) return;
    setErrorMsg(null);
    if (status.kind === 'store') {
      try {
        await window.sapira?.openUpdate();
        close();
      } catch {
        setErrorMsg(copy[9]);
      }
      return;
    }
    if (status.kind !== 'update') return;
    if (!window.sapira?.installUpdate) {
      await window.sapira?.openUpdate();
      close();
      return;
    }
    setInstalling(true);
    setProgress({ phase: 'downloading', percent: 0, receivedBytes: 0, totalBytes: status.sizeBytes || 0 });
    const res = await window.sapira.installUpdate().catch(() => ({ ok: false, error: copy[9] }));
    if (!res.ok) {
      setInstalling(false);
      setErrorMsg(res.error || copy[9]);
    }
  }

  if (!visible || !status) return null;

  const isUpdate = status.kind === 'update';
  const phaseLabel =
    progress?.phase === 'downloading'
      ? tr(language, {
          ro: `Se descarcă pachetul… ${progress.percent}% (${fmtMb(progress.receivedBytes)}${progress.totalBytes > 0 ? ` / ${fmtMb(progress.totalBytes)}` : ''})`,
          en: `Downloading package… ${progress.percent}% (${fmtMb(progress.receivedBytes)}${progress.totalBytes > 0 ? ` / ${fmtMb(progress.totalBytes)}` : ''})`,
          it: `Download pacchetto… ${progress.percent}% (${fmtMb(progress.receivedBytes)}${progress.totalBytes > 0 ? ` / ${fmtMb(progress.totalBytes)}` : ''})`,
        })
      : progress?.phase === 'verifying'
        ? tr(language, {
            ro: 'Se verifică integritatea SHA-256…',
            en: 'Verifying SHA-256 checksum…',
            it: 'Verifica integrità SHA-256…',
          })
        : progress?.phase === 'launching'
          ? tr(language, {
              ro: 'Se deschide installer-ul verificat…',
              en: 'Launching verified installer…',
              it: 'Avvio programma di installazione…',
            })
          : progress?.phase === 'done'
            ? tr(language, {
                ro: 'Installer-ul a fost deschis. Urmează pașii de pe ecran.',
                en: 'Installer opened. Follow the on-screen steps to finish.',
                it: 'Installer avviato. Segui i passaggi sullo schermo.',
              })
            : null;

  return (
    <div
      className="app-update-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-title"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="app-update-card">
        <header className="app-update-head">
          <div className="app-update-brand">
            <div className="app-update-icon">
              {status.kind === 'current' ? <CheckCircle2 size={24} /> : <ArrowDownToLine size={24} />}
            </div>
            <div>
              <div className="app-update-title-row">
                <h2 id="app-update-title">{isUpdate ? copy[1] : copy[0]}</h2>
                {isUpdate ? (
                  <span className="app-update-ver-pill">
                    v{status.installed} → v{status.version}
                  </span>
                ) : status.installed ? (
                  <span className="app-update-ver-pill">v{status.installed}</span>
                ) : null}
              </div>
              <p className="app-update-sub">
                {isUpdate
                  ? tr(language, {
                      ro: `Pachet oficial verificat SHA-256 · ${status.fileName}`,
                      en: `Official SHA-256 verified package · ${status.fileName}`,
                      it: `Pacchetto ufficiale verificato SHA-256 · ${status.fileName}`,
                    })
                  : status.kind === 'store'
                    ? copy[6]
                    : status.kind === 'current'
                      ? copy[4]
                      : copy[5]}
              </p>
            </div>
          </div>

          {!installing && (
            <button type="button" className="icon-btn" onClick={close} aria-label="Close">
              <X size={18} />
            </button>
          )}
        </header>

        <div className="app-update-body">
          {isUpdate && status.notes && status.notes.length > 0 && (
            <div className="app-update-notes">
              <div className="vrec-clips-title">
                {tr(language, { ro: 'Note de versiune', en: 'Release Notes', it: 'Note di rilascio' })}
              </div>
              <ul>
                {status.notes.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="app-update-highlights-head">
            <div className="vrec-clips-title">
              {tr(language, { ro: 'Ce este nou în Sapira', en: 'What’s New in Sapira', it: 'Novità in Sapira' })}
            </div>
          </div>

          <div className="app-update-grid">
            {RELEASE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title.en} className="app-update-feature">
                  <div className="app-update-feature-icon">
                    <Icon size={17} />
                  </div>
                  <div>
                    <strong>{item.title[language]}</strong>
                    <p>{item.text[language]}</p>
                  </div>
                </article>
              );
            })}
          </div>

          {progress && progress.phase !== 'error' && (
            <div className="app-update-progress-box">
              <div className="app-update-progress-meta">
                <span>{phaseLabel}</span>
                <strong>{progress.percent}%</strong>
              </div>
              <div className="app-update-progress-track">
                <div className="app-update-progress-fill" style={{ width: `${progress.percent}%` }} />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="vrec-error" role="alert">
              {errorMsg}
            </div>
          )}
        </div>

        <footer className="app-update-footer">
          <span className="app-update-trust">
            <ShieldCheck size={14} />
            <span>
              {tr(language, {
                ro: 'Descărcare directă cu verificare SHA-256 înainte de lansare.',
                en: 'Direct download with SHA-256 verification before launch.',
                it: 'Download diretto con verifica SHA-256 prima dell’avvio.',
              })}
            </span>
          </span>

          <div className="app-update-actions">
            {isUpdate && !installing && (
              <button
                type="button"
                className="library-btn"
                onClick={() => {
                  void window.sapira?.openUpdate();
                }}
              >
                <span>{tr(language, { ro: 'Browser', en: 'Browser', it: 'Browser' })}</span>
                <ExternalLink size={12} />
              </button>
            )}
            <button type="button" className="library-btn" disabled={installing} onClick={close}>
              {isUpdate ? copy[3] : 'OK'}
            </button>
            {(isUpdate || status.kind === 'store') && (
              <button
                type="button"
                className="library-btn primary"
                disabled={installing || progress?.phase === 'done'}
                onClick={() => void handleDirectInstall()}
              >
                <ArrowDownToLine size={14} />
                <span>{status.kind === 'store' ? copy[7] : copy[2]}</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
