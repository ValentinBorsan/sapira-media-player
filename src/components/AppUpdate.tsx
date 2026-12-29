import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { tr, type SapiraInterfaceMode, type SapiraLanguage } from '../utils/i18n';
import {
  CURRENT_FALLBACK_VERSION,
  loadLastUpdateCheckAt,
  loadUpdateAutoCheck,
  saveLastUpdateCheckAt,
  saveUpdateAutoCheck,
} from '../utils/releaseNotes';

type UpdateStatus =
  | { kind: 'current'; installed?: string }
  | { kind: 'unavailable' | 'store'; installed?: string }
  | {
      kind: 'update';
      installed: string;
      version: string;
      fileName: string;
      sha256: string;
      sizeBytes?: number;
      notes?: string[];
    };

type UpdateProgress = {
  phase: 'downloading' | 'verifying' | 'launching' | 'done' | 'error';
  percent: number;
  receivedBytes: number;
  totalBytes: number;
  message?: string;
};

interface AppUpdateProps {
  language: SapiraLanguage;
  interfaceMode: SapiraInterfaceMode;
  busy: boolean;
  manual: number;
  onOpenWhatsNew?: () => void;
}

const SKIP_KEY = 'sapira.update.skipped';

export const updateCopy: Record<SapiraLanguage, [string]> = {
  ro: ['Verifică actualizări'],
  en: ['Check for updates'],
  it: ['Controlla aggiornamenti'],
  fr: ['Rechercher des mises à jour'],
  es: ['Buscar actualizaciones'],
  de: ['Nach Updates suchen'],
  ar: ['التحقق من التحديثات'],
};

function fmtMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatCheckTime(ts: number | null, language: SapiraLanguage): string {
  if (!ts) {
    return tr(language, { ro: 'Niciodată', en: 'Never', it: 'Mai' });
  }
  try {
    const locale = language === 'ro' ? 'ro-RO' : language === 'it' ? 'it-IT' : 'en-US';
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export function AppUpdate({
  language,
  interfaceMode,
  busy,
  manual,
  onOpenWhatsNew,
}: AppUpdateProps) {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoCheck, setAutoCheck] = useState<boolean>(() => loadUpdateAutoCheck());
  const [lastCheckAt, setLastCheckAt] = useState<number | null>(() => loadLastUpdateCheckAt());

  const runCheck = useCallback(
    async (isManual: boolean) => {
      const api = window.sapira;
      if (isManual) {
        setVisible(true);
        setChecking(true);
        setErrorMsg(null);
        setProgress(null);
        setInstalling(false);
      }

      if (!api?.checkUpdate) {
        if (isManual) {
          const fallbackInstalled = CURRENT_FALLBACK_VERSION;
          setStatus({ kind: 'unavailable', installed: fallbackInstalled });
          setChecking(false);
        }
        return;
      }

      try {
        const res = (await api.checkUpdate()) as UpdateStatus | null;
        const now = Date.now();
        saveLastUpdateCheckAt(now);
        setLastCheckAt(now);

        if (!res) {
          if (isManual) {
            setStatus({ kind: 'unavailable', installed: CURRENT_FALLBACK_VERSION });
          }
          setChecking(false);
          return;
        }

        setStatus(res);
        setChecking(false);

        if (res.kind === 'update') {
          let skipped: string | null = null;
          try {
            skipped = localStorage.getItem(SKIP_KEY);
          } catch {
            skipped = null;
          }
          if (isManual || (skipped !== res.version && !busy)) {
            setVisible(true);
          }
        } else if (isManual) {
          setVisible(true);
        }
      } catch {
        setChecking(false);
        if (isManual) {
          setStatus({ kind: 'unavailable', installed: status?.installed || CURRENT_FALLBACK_VERSION });
          setVisible(true);
        }
      }
    },
    [busy, status?.installed],
  );

  // Startup automatic check (only if enabled in preferences)
  useEffect(() => {
    if (!window.sapira?.checkUpdate) return;
    if (!loadUpdateAutoCheck()) return;
    const timer = window.setTimeout(() => {
      void runCheck(false);
    }, 4000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Manual trigger from Studio menu or Settings
  useEffect(() => {
    if (manual <= 0) return;
    void runCheck(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manual]);

  // Listen to real installer/downloader progress events from Electron main process
  useEffect(() => {
    if (!window.sapira?.onUpdateProgress) return;
    return window.sapira.onUpdateProgress((p: UpdateProgress) => {
      setProgress(p);
      if (p.phase === 'error') {
        setInstalling(false);
        setErrorMsg(
          p.message ||
            tr(language, {
              ro: 'Descărcarea sau verificarea actualizării a eșuat. Verifică conexiunea și încearcă din nou.',
              en: 'Update download or verification failed. Check your connection and try again.',
              it: 'Download o verifica dell’aggiornamento non riuscita. Controlla la connessione e riprova.',
            }),
        );
      } else if (p.phase === 'done') {
        setInstalling(false);
      }
    });
  }, [language]);

  const close = useCallback(() => {
    if (installing) return;
    if (status?.kind === 'update') {
      try {
        localStorage.setItem(SKIP_KEY, status.version);
      } catch {
        // ignore storage errors
      }
    }
    setVisible(false);
    setProgress(null);
    setErrorMsg(null);
  }, [installing, status]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !installing) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [visible, installing, close]);

  async function handlePrimaryAction() {
    if (!status) return;
    setErrorMsg(null);

    if (status.kind === 'store') {
      try {
        await window.sapira?.openUpdate();
        close();
      } catch {
        setErrorMsg(
          tr(language, {
            ro: 'Nu am putut deschide Microsoft Store.',
            en: 'Could not open Microsoft Store.',
            it: 'Impossibile aprire Microsoft Store.',
          }),
        );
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
    setProgress({
      phase: 'downloading',
      percent: 0,
      receivedBytes: 0,
      totalBytes: status.sizeBytes || 0,
    });
    const res = await window.sapira.installUpdate().catch(() => ({
      ok: false,
      error: tr(language, {
        ro: 'Descărcarea sau verificarea actualizării a eșuat.',
        en: 'Update download or verification failed.',
        it: 'Download o verifica non riuscita.',
      }),
    }));
    if (!res.ok) {
      setInstalling(false);
      setErrorMsg(
        res.error ||
          tr(language, {
            ro: 'Descărcarea sau verificarea actualizării a eșuat.',
            en: 'Update download or verification failed.',
            it: 'Download o verifica non riuscita.',
          }),
      );
    }
  }

  const handleToggleAutoCheck = (checked: boolean) => {
    setAutoCheck(checked);
    saveUpdateAutoCheck(checked);
  };

  if (!visible) return null;

  const isUpdate = status?.kind === 'update';
  const isStore = status?.kind === 'store';
  const isCurrent = status?.kind === 'current';
  const isUnavailable = status?.kind === 'unavailable';
  const installedVer = (status?.installed || CURRENT_FALLBACK_VERSION).replace(/^v/i, '');

  const isIndeterminate =
    checking ||
    progress?.phase === 'verifying' ||
    progress?.phase === 'launching' ||
    (progress?.phase === 'downloading' && (!progress.totalBytes || progress.totalBytes <= 0));

  const progressPhaseText = checking
    ? tr(language, {
        ro: 'Se verifică serverul oficial de lansări…',
        en: 'Checking official release server…',
        it: 'Verifica sul server ufficiale dei rilasci…',
      })
    : progress?.phase === 'downloading'
      ? tr(language, {
          ro: `Se descarcă pachetul…${progress.totalBytes > 0 ? ` (${fmtMb(progress.receivedBytes)} / ${fmtMb(progress.totalBytes)})` : ''}`,
          en: `Downloading package…${progress.totalBytes > 0 ? ` (${fmtMb(progress.receivedBytes)} / ${fmtMb(progress.totalBytes)})` : ''}`,
          it: `Download pacchetto…${progress.totalBytes > 0 ? ` (${fmtMb(progress.receivedBytes)} / ${fmtMb(progress.totalBytes)})` : ''}`,
        })
      : progress?.phase === 'verifying'
        ? tr(language, {
            ro: 'Se verifică integritatea SHA-256…',
            en: 'Verifying SHA-256 checksum…',
            it: 'Verifica integrità SHA-256…',
          })
        : progress?.phase === 'launching'
          ? tr(language, {
              ro: 'Se deschide pachetul verificat…',
              en: 'Launching verified installer…',
              it: 'Avvio programma di installazione…',
            })
          : progress?.phase === 'done'
            ? tr(language, {
                ro: 'Installer-ul a fost deschis. Urmează pașii de pe ecran.',
                en: 'Installer launched. Follow the on-screen steps to finish.',
                it: 'Installer avviato. Segui i passaggi sullo schermo.',
              })
            : null;

  const bannerClass = checking
    ? 'rel-status'
    : isCurrent || isStore || progress?.phase === 'done'
      ? 'rel-status is-good'
      : isUpdate
        ? 'rel-status is-warn'
        : 'rel-status is-error';

  return (
    <div
      className="rel-backdrop"
      data-interface-mode={interfaceMode}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rel-update-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !installing) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="rel-panel is-update">
        <header className="rel-head">
          <div className="rel-head-left">
            <img src="./sapira-prism.svg" alt="" className="rel-brand-mark" aria-hidden="true" />
            <div>
              <h2 id="rel-update-title" className="rel-title">
                {tr(language, {
                  ro: 'Actualizări Sapira',
                  en: 'Sapira Updates',
                  it: 'Aggiornamenti Sapira',
                })}
              </h2>
              <p className="rel-subtitle">
                {isStore
                  ? tr(language, {
                      ro: 'Ediție distribuită prin Microsoft Store',
                      en: 'Edition distributed via Microsoft Store',
                      it: 'Edizione distribuita tramite Microsoft Store',
                    })
                  : tr(language, {
                      ro: 'Verificare oficială cu semnătură SHA-256',
                      en: 'Official release check with SHA-256 verification',
                      it: 'Verifica ufficiale con controllo SHA-256',
                    })}
              </p>
            </div>
          </div>

          {!installing && (
            <button
              type="button"
              className="rel-close"
              onClick={close}
              aria-label={tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
            >
              <X size={16} />
            </button>
          )}
        </header>

        <div className="rel-body">
          <div className={bannerClass} role="status" aria-live="polite">
            <div className="rel-status-icon" aria-hidden="true">
              {checking ? (
                <Loader2 size={18} className="spin" />
              ) : isStore ? (
                <Store size={18} />
              ) : isCurrent || progress?.phase === 'done' ? (
                <CheckCircle2 size={18} />
              ) : isUpdate ? (
                <ArrowDownToLine size={18} />
              ) : (
                <AlertTriangle size={18} />
              )}
            </div>
            <div>
              <strong>
                {checking
                  ? tr(language, {
                      ro: 'Se verifică actualizările…',
                      en: 'Checking for updates…',
                      it: 'Controllo aggiornamenti in corso…',
                    })
                  : progress?.phase === 'done'
                    ? tr(language, {
                        ro: 'Actualizarea este pregătită',
                        en: 'Update is ready to install',
                        it: 'Aggiornamento pronto per l’installazione',
                      })
                    : isUpdate
                      ? tr(language, {
                          ro: `Versiunea v${status.version} este disponibilă`,
                          en: `Version v${status.version} is available`,
                          it: `Versione v${status.version} disponibile`,
                        })
                      : isStore
                        ? tr(language, {
                            ro: 'Actualizările sunt gestionate de Microsoft Store',
                            en: 'Updates are managed by Microsoft Store',
                            it: 'Gli aggiornamenti sono gestiti da Microsoft Store',
                          })
                        : isCurrent
                          ? tr(language, {
                              ro: 'Aplicația este la zi',
                              en: 'You are up to date',
                              it: 'L’app è aggiornata',
                            })
                          : tr(language, {
                              ro: 'Nu am putut verifica actualizările',
                              en: 'Could not check for updates',
                              it: 'Impossibile controllare gli aggiornamenti',
                            })}
              </strong>
              <span>
                {checking
                  ? tr(language, {
                      ro: 'Contactăm sursa oficială de lansări Sapira.',
                      en: 'Contacting the official Sapira release feed.',
                      it: 'Connessione al canale ufficiale dei rilasci Sapira.',
                    })
                  : isUpdate
                    ? tr(language, {
                        ro: `Pachet verificat: ${status.fileName}${status.sizeBytes ? ` · ${fmtMb(status.sizeBytes)}` : ''}`,
                        en: `Verified package: ${status.fileName}${status.sizeBytes ? ` · ${fmtMb(status.sizeBytes)}` : ''}`,
                        it: `Pacchetto verificato: ${status.fileName}${status.sizeBytes ? ` · ${fmtMb(status.sizeBytes)}` : ''}`,
                      })
                    : isStore
                      ? tr(language, {
                          ro: 'Această instalare folosește canalul Microsoft Store pentru actualizări automate.',
                          en: 'This installation uses the Microsoft Store channel for automatic updates.',
                          it: 'Questa installazione utilizza il canale Microsoft Store per gli aggiornamenti.',
                        })
                      : isCurrent
                        ? tr(language, {
                            ro: `Rulezi deja cea mai recentă versiune stabilă (v${installedVer}).`,
                            en: `You are already running the latest stable build (v${installedVer}).`,
                            it: `Stai già eseguendo l’ultima versione stabile (v${installedVer}).`,
                          })
                        : tr(language, {
                            ro: 'Verifică conexiunea la internet și încearcă din nou. Redarea locală continuă normal.',
                            en: 'Check your internet connection and try again. Local playback continues unaffected.',
                            it: 'Controlla la connessione internet e riprova. La riproduzione locale continua normalmente.',
                          })}
              </span>
            </div>
          </div>

          <div className="rel-version-grid">
            <div className="rel-version-card">
              <div className="rel-version-label">
                {tr(language, { ro: 'Versiune instalată', en: 'Installed version', it: 'Versione installata' })}
              </div>
              <div className="rel-version-val">v{installedVer}</div>
              <div className="rel-version-sub">
                {isStore
                  ? 'Microsoft Store'
                  : tr(language, { ro: 'Canal stabil · Desktop', en: 'Stable channel · Desktop', it: 'Canale stabile · Desktop' })}
              </div>
            </div>

            <div className="rel-version-card">
              <div className="rel-version-label">
                {isUpdate
                  ? tr(language, { ro: 'Versiune disponibilă', en: 'Available version', it: 'Versione disponibile' })
                  : tr(language, { ro: 'Stare canal', en: 'Channel status', it: 'Stato canale' })}
              </div>
              <div className="rel-version-val">
                {checking
                  ? '…'
                  : isUpdate
                    ? `v${status.version}`
                    : isStore
                      ? 'Store'
                      : isCurrent
                        ? `v${installedVer}`
                        : tr(language, { ro: 'Indisponibil', en: 'Unavailable', it: 'Non disponibile' })}
              </div>
              <div className="rel-version-sub">
                {isUpdate && status.sha256
                  ? `SHA-256 · ${status.sha256.slice(0, 12)}…`
                  : tr(language, {
                      ro: `Ultima verificare: ${formatCheckTime(lastCheckAt, language)}`,
                      en: `Last checked: ${formatCheckTime(lastCheckAt, language)}`,
                      it: `Ultimo controllo: ${formatCheckTime(lastCheckAt, language)}`,
                    })}
              </div>
            </div>
          </div>

          {(checking || (progress && progress.phase !== 'error')) && (
            <div className="rel-progress-box">
              <div className="rel-progress-meta">
                <span>{progressPhaseText}</span>
                {!isIndeterminate && progress && <strong>{Math.round(progress.percent)}%</strong>}
              </div>
              <div className={`rel-progress-track ${isIndeterminate ? 'is-indeterminate' : ''}`}>
                <div
                  className="rel-progress-fill"
                  style={isIndeterminate ? undefined : { width: `${Math.max(0, Math.min(100, progress?.percent ?? 0))}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rel-error" role="alert">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isUpdate && status.notes && status.notes.length > 0 && (
            <details className="rel-notes-box" open>
              <summary>
                {tr(language, {
                  ro: `Noutăți în versiunea disponibilă (v${status.version})`,
                  en: `What’s new in available version (v${status.version})`,
                  it: `Novità nella versione disponibile (v${status.version})`,
                })}
              </summary>
              <ul>
                {status.notes.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </details>
          )}

          <div className="rel-subsettings">
            <label className="rel-check">
              <input
                type="checkbox"
                checked={autoCheck}
                onChange={(e) => handleToggleAutoCheck(e.target.checked)}
              />
              <span>
                {tr(language, {
                  ro: 'Verifică automat actualizările la pornire',
                  en: 'Automatically check for updates at startup',
                  it: 'Controlla automaticamente gli aggiornamenti all’avvio',
                })}
              </span>
            </label>
            {isUpdate && !installing && (
              <button
                type="button"
                className="rel-btn"
                onClick={() => {
                  void window.sapira?.openUpdate();
                }}
              >
                <span>{tr(language, { ro: 'Descarcă în browser', en: 'Open in browser', it: 'Apri nel browser' })}</span>
                <ExternalLink size={12} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <footer className="rel-foot">
          <span className="rel-trust">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>
              {isStore
                ? tr(language, {
                    ro: 'Distribuție verificată Microsoft Store.',
                    en: 'Verified Microsoft Store distribution.',
                    it: 'Distribuzione verificata Microsoft Store.',
                  })
                : tr(language, {
                    ro: 'Verificare SHA-256 înainte de lansarea installer-ului.',
                    en: 'SHA-256 verified before launching the installer.',
                    it: 'Verifica SHA-256 prima dell’avvio dell’installer.',
                  })}
            </span>
          </span>

          <div className="rel-actions">
            {onOpenWhatsNew && !installing && (
              <button
                type="button"
                className="rel-btn"
                onClick={() => {
                  close();
                  onOpenWhatsNew();
                }}
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>{tr(language, { ro: 'Ce e nou', en: "What's New", it: 'Novità' })}</span>
              </button>
            )}

            {(isCurrent || isUnavailable || Boolean(errorMsg)) && !checking && !installing && (
              <button type="button" className="rel-btn" onClick={() => void runCheck(true)}>
                <RefreshCw size={13} aria-hidden="true" />
                <span>{tr(language, { ro: 'Verifică din nou', en: 'Check again', it: 'Controlla di nuovo' })}</span>
              </button>
            )}

            <button type="button" className="rel-btn" disabled={installing} onClick={close}>
              {isUpdate
                ? tr(language, { ro: 'Mai târziu', en: 'Later', it: 'Più tardi' })
                : tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
            </button>

            {(isUpdate || isStore) && (
              <button
                type="button"
                className="rel-btn is-primary"
                disabled={installing || checking || progress?.phase === 'done'}
                onClick={() => void handlePrimaryAction()}
              >
                {isStore ? <Store size={14} aria-hidden="true" /> : <ArrowDownToLine size={14} aria-hidden="true" />}
                <span>
                  {isStore
                    ? tr(language, {
                        ro: 'Deschide Microsoft Store',
                        en: 'Open Microsoft Store',
                        it: 'Apri Microsoft Store',
                      })
                    : tr(language, {
                        ro: 'Instalează actualizarea acum',
                        en: 'Install update now',
                        it: 'Installa aggiornamento ora',
                      })}
                </span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
