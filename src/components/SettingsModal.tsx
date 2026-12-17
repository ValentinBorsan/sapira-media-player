import { useEffect, useRef, useState } from 'react';
import { updateCopy } from './AppUpdate';
import { Download, RotateCcw, Sliders, Trash2, Upload, X } from 'lucide-react';
import type { AspectMode, SubtitleSize } from '../types/media';
import {
  claimQuickTransferCode,
  createQuickTransferCode,
  exportPortableBackupJson,
  importPortableBackupJson,
} from '../utils/backup';
import {
  getThemeLabel,
  SAPIRA_THEMES,
  STRINGS,
  tr,
  type SapiraLanguage,
  type SapiraTheme,
} from '../utils/i18n';
import type { SapiraSettings } from '../utils/settings';

interface SettingsModalProps {
  open: boolean;
  settings: SapiraSettings;
  onClose: () => void;
  onChange: <K extends keyof SapiraSettings>(key: K, value: SapiraSettings[K]) => void;
  onCheckUpdates?: () => void;
  onReset: () => void;
  onClearResumeHistory: () => void;
  onBackupImported?: (res: { theme?: SapiraTheme; language?: SapiraLanguage }) => void;
}

const SEEK_STEPS: Array<3 | 5 | 10 | 15> = [3, 5, 10, 15];
const ASPECTS: AspectMode[] = ['fit', 'fill', '16:9', '21:9'];
const RATES = [0.75, 1, 1.25, 1.5];

export function SettingsModal({
  open,
  settings,
  onClose,
  onChange,
  onReset,
  onCheckUpdates,
  onClearResumeHistory,
  onBackupImported,
}: SettingsModalProps) {
  const [about, setAbout] = useState(false);
  const [version, setVersion] = useState<string>();
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [transferCodeOut, setTransferCodeOut] = useState<string | null>(null);
  const [transferCodeIn, setTransferCodeIn] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || !about) return;
    let active = true;
    window.sapira?.getAppVersion?.().then(
      (value) => { if (active) setVersion(value); },
      () => { if (active) setVersion(''); },
    );
    return () => { active = false; };
  }, [open, about]);

  if (!open) return null;

  const t = STRINGS[settings.language];
  const hudDelays: Array<{ label: string; value: 1500 | 2500 | 4000 | 0 }> = [
    { label: '1.5s', value: 1500 },
    { label: '2.5s', value: 2500 },
    { label: '4s', value: 4000 },
    { label: t.never, value: 0 },
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="shortcuts-header">
          <div className="drawer-title-group">
            <Sliders size={15} style={{ color: 'var(--prism-cyan)' }} />
            <h2 className="drawer-title">{t.settings}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={16} />
          </button>
        </div>

        <div className="settings-tabs" role="group" aria-label={t.settings}>
          <button type="button" className="drawer-chip-btn" aria-pressed={!about} onClick={() => setAbout(false)}>{t.settingsGeneral}</button>
          <button type="button" className="drawer-chip-btn" aria-pressed={about} onClick={() => setAbout(true)}>{t.settingsAbout}</button>
        </div>

        <div className="settings-body" key={String(about)}>
          {!about ? (<>
          {/* Identity & Language Section */}
          <div className="settings-section">
            <div className="settings-section-title">{t.appearanceSection}</div>

            <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div className="setting-copy">
                <span className="setting-label">{t.themeLabel}</span>
                <span className="setting-desc">{t.themeDesc}</span>
              </div>
              <div className="theme-swatches">
                {SAPIRA_THEMES.map((th) => {
                  const selected = settings.theme === th.id;
                  const label = getThemeLabel(th, settings.language);
                  return (
                    <button
                      key={th.id}
                      type="button"
                      className={`theme-chip ${selected ? 'selected' : ''}`}
                      onClick={() => onChange('theme', th.id)}
                    >
                      <span className="theme-dot" style={{ background: th.swatch }} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.languageLabel}</span>
                <span className="setting-desc">{t.languageDesc}</span>
              </div>
              <div className="pill-group">
                <button
                  className={`pill-opt ${settings.language === 'ro' ? 'selected' : ''}`}
                  onClick={() => onChange('language', 'ro')}
                >
                  ROMÂNĂ
                </button>
                <button
                  className={`pill-opt ${settings.language === 'en' ? 'selected' : ''}`}
                  onClick={() => onChange('language', 'en')}
                >
                  ENGLISH
                </button>
                <button
                  className={`pill-opt ${settings.language === 'it' ? 'selected' : ''}`}
                  onClick={() => onChange('language', 'it')}
                >
                  ITALIANO
                </button>
              </div>
            </div>
          </div>

          {/* Playback Section */}
          <div className="settings-section">
            <div className="settings-section-title">{t.playbackSection}</div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.autoResumeLabel}</span>
                <span className="setting-desc">{t.autoResumeDesc}</span>
              </div>
              <button
                className={`toggle-switch ${settings.autoResume ? 'on' : ''}`}
                onClick={() => onChange('autoResume', !settings.autoResume)}
                role="switch"
                aria-checked={settings.autoResume}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.seekStepLabel}</span>
                <span className="setting-desc">{t.seekStepDesc}</span>
              </div>
              <div className="pill-group">
                {SEEK_STEPS.map((sec) => (
                  <button
                    key={sec}
                    className={`pill-opt ${settings.seekStepSeconds === sec ? 'selected' : ''}`}
                    onClick={() => onChange('seekStepSeconds', sec)}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.defaultSpeedLabel}</span>
                <span className="setting-desc">{t.defaultSpeedDesc}</span>
              </div>
              <div className="pill-group">
                {RATES.map((rate) => (
                  <button
                    key={rate}
                    className={`pill-opt ${settings.defaultPlaybackRate === rate ? 'selected' : ''}`}
                    onClick={() => onChange('defaultPlaybackRate', rate)}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.defaultAspectLabel}</span>
                <span className="setting-desc">{t.defaultAspectDesc}</span>
              </div>
              <div className="pill-group">
                {ASPECTS.map((aspect) => (
                  <button
                    key={aspect}
                    className={`pill-opt ${settings.defaultAspectMode === aspect ? 'selected' : ''}`}
                    onClick={() => onChange('defaultAspectMode', aspect)}
                  >
                    {aspect.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Subtitles Section */}
          <div className="settings-section">
            <div className="settings-section-title">{t.subtitlesSection}</div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.autoSubLabel}</span>
                <span className="setting-desc">{t.autoSubDesc}</span>
              </div>
              <button
                className={`toggle-switch ${settings.autoLoadSubtitles ? 'on' : ''}`}
                onClick={() => onChange('autoLoadSubtitles', !settings.autoLoadSubtitles)}
                role="switch"
                aria-checked={settings.autoLoadSubtitles}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.subSizeLabel}</span>
                <span className="setting-desc">{t.subSizeDesc}</span>
              </div>
              <div className="pill-group">
                {(['sm', 'md', 'lg'] as SubtitleSize[]).map((sz) => (
                  <button
                    key={sz}
                    className={`pill-opt ${settings.defaultSubtitleSize === sz ? 'selected' : ''}`}
                    onClick={() => onChange('defaultSubtitleSize', sz)}
                  >
                    {sz.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interface & Audio Section */}
          <div className="settings-section">
            <div className="settings-section-title">{t.interfaceSection}</div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.hudDelayLabel}</span>
                <span className="setting-desc">{t.hudDelayDesc}</span>
              </div>
              <div className="pill-group">
                {hudDelays.map((item) => (
                  <button
                    key={String(item.value)}
                    className={`pill-opt ${settings.hudHideDelayMs === item.value ? 'selected' : ''}`}
                    onClick={() => onChange('hudHideDelayMs', item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.telemetryLabel}</span>
                <span className="setting-desc">{t.telemetryDesc}</span>
              </div>
              <button
                className={`toggle-switch ${settings.showHudTelemetry ? 'on' : ''}`}
                onClick={() => onChange('showHudTelemetry', !settings.showHudTelemetry)}
                role="switch"
                aria-checked={settings.showHudTelemetry}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.visualizerLabel}</span>
                <span className="setting-desc">{t.visualizerDesc}</span>
              </div>
              <button
                className={`toggle-switch ${settings.audioVisualizer ? 'on' : ''}`}
                onClick={() => onChange('audioVisualizer', !settings.audioVisualizer)}
                role="switch"
                aria-checked={settings.audioVisualizer}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.osdLabel}</span>
                <span className="setting-desc">{t.osdDesc}</span>
              </div>
              <button
                className={`toggle-switch ${settings.showOsd ? 'on' : ''}`}
                onClick={() => onChange('showOsd', !settings.showOsd)}
                role="switch"
                aria-checked={settings.showOsd}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-label">{t.onlineLyricsLabel}</span>
                <span className="setting-desc">{t.onlineLyricsDesc}</span>
              </div>
              <button
                className={`toggle-switch ${settings.autoFetchOnlineLyrics ? 'on' : ''}`}
                onClick={() => onChange('autoFetchOnlineLyrics', !settings.autoFetchOnlineLyrics)}
                role="switch"
                aria-checked={settings.autoFetchOnlineLyrics}
              >
                <span className="toggle-knob" />
              </button>
            </div>
          </div>

          <div className="settings-section">
            <div className="settings-section-title">
              {tr(settings.language, {
                ro: 'Backup Portabil (Sapira Web ↔ Desktop)',
                en: 'Portable Backup (Sapira Web ↔ Desktop)',
                it: 'Backup Portatile (Sapira Web ↔ Desktop)',
              })}
            </div>
            <p className="setting-desc">
              {tr(settings.language, {
                ro: 'Exportă sau importă fișierul JSON compatibil cu Sapira Web (temă, posturi radio favorite, Audio Lab, semne de timp și poziții).',
                en: 'Export or import a JSON backup compatible with Sapira Web (theme, radio favorites, Audio Lab, bookmarks, and positions).',
                it: 'Esporta o importa un file JSON compatibile con Sapira Web (tema, radio preferite, Audio Lab, segnalibri e posizioni).',
              })}
            </p>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const text = await file.text().catch(() => '');
                const res = importPortableBackupJson(text);
                if (res.ok) {
                  setBackupMsg(
                    tr(settings.language, {
                      ro: 'Copia de rezervă a fost importată cu succes!',
                      en: 'Backup imported successfully!',
                      it: 'Backup importato con successo!',
                    })
                  );
                  onBackupImported?.(res);
                } else {
                  setBackupMsg(
                    tr(settings.language, {
                      ro: 'Fișier JSON invalid.',
                      en: 'Invalid backup JSON file.',
                      it: 'File JSON di backup non valido.',
                    })
                  );
                }
              }}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              <button
                type="button"
                className="drawer-chip-btn accent"
                onClick={() => {
                  exportPortableBackupJson();
                  setBackupMsg(
                    tr(settings.language, {
                      ro: 'Copia de rezervă JSON a fost exportată.',
                      en: 'Backup JSON exported.',
                      it: 'Backup JSON esportato.',
                    })
                  );
                }}
              >
                <Download size={13} />
                Export JSON
              </button>
              <button
                type="button"
                className="drawer-chip-btn"
                onClick={() => backupInputRef.current?.click()}
              >
                <Upload size={13} />
                Import JSON
              </button>
              <button
                type="button"
                className="drawer-chip-btn"
                disabled={transferBusy}
                onClick={async () => {
                  setTransferBusy(true);
                  setBackupMsg(null);
                  const res = await createQuickTransferCode();
                  setTransferBusy(false);
                  if (res.ok && res.code) {
                    setTransferCodeOut(res.code);
                    setBackupMsg(
                      tr(settings.language, {
                        ro: 'Cod generat (valabil 10 min, o singură utilizare).',
                        en: 'Transfer code created (valid 10 min, one-time use).',
                        it: 'Codice generato (valido 10 min, uso singolo).',
                      })
                    );
                  } else {
                    setBackupMsg(res.error || 'Transfer indisponibil.');
                  }
                }}
              >
                {tr(settings.language, {
                  ro: 'Cod 6 cifre → Web',
                  en: '6-digit code → Web',
                  it: 'Codice 6 cifre → Web',
                })}
              </button>
            </div>

            {transferCodeOut && (
              <div
                style={{
                  marginTop: 8,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px dashed rgba(125, 211, 252, 0.45)',
                  background: 'rgba(2, 6, 23, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {tr(settings.language, {
                    ro: 'Introdu codul în Sapira Web → Backup:',
                    en: 'Enter this code in Sapira Web → Backup:',
                    it: 'Inserisci il codice in Sapira Web → Backup:',
                  })}
                </span>
                <strong
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 18,
                    letterSpacing: '0.2em',
                    color: 'var(--accent)',
                  }}
                >
                  {transferCodeOut.slice(0, 3)} {transferCodeOut.slice(3)}
                </strong>
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="stream-input"
                style={{ flex: 1, fontFamily: 'var(--font-mono)', letterSpacing: '0.12em' }}
                value={transferCodeIn}
                onChange={(e) => setTransferCodeIn(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={tr(settings.language, {
                  ro: 'Cod 6 cifre din Sapira Web…',
                  en: '6-digit code from Sapira Web…',
                  it: 'Codice 6 cifre da Sapira Web…',
                })}
              />
              <button
                type="button"
                className="drawer-chip-btn accent"
                disabled={transferBusy || transferCodeIn.length !== 6}
                onClick={async () => {
                  setTransferBusy(true);
                  setBackupMsg(null);
                  const res = await claimQuickTransferCode(transferCodeIn);
                  setTransferBusy(false);
                  if (res.ok) {
                    setTransferCodeIn('');
                    setBackupMsg(
                      tr(settings.language, {
                        ro: 'Date transferate cu succes din Sapira Web!',
                        en: 'Synced successfully from Sapira Web!',
                        it: 'Sincronizzato con successo da Sapira Web!',
                      })
                    );
                    onBackupImported?.(res);
                  } else {
                    setBackupMsg(res.error || 'Cod invalid sau expirat.');
                  }
                }}
              >
                {tr(settings.language, { ro: 'Importă cod', en: 'Claim code', it: 'Importa codice' })}
              </button>
            </div>
            {backupMsg && (
              <span style={{ fontSize: 12, color: 'var(--accent)', marginTop: 4 }}>{backupMsg}</span>
            )}
          </div>

          </>) : (
          <div className="settings-section">
            <h3 className="settings-section-title">Sapira Media Player</h3>
            <p className="setting-desc">{t.appVersion} · {version || '—'}</p>
            <h3 className="settings-section-title">{t.creditsSection}</h3>
            <p className="setting-desc">{t.developerCredit}</p>
            <p className="setting-desc">{t.aiCredit}</p>
            {onCheckUpdates && <button className="drawer-chip-btn" onClick={onCheckUpdates}>{updateCopy[settings.language][0]}</button>}
          </div>
          )}
        </div>

        {!about && <div className="settings-footer">
          <button className="drawer-chip-btn danger" onClick={onClearResumeHistory}>
            <Trash2 size={13} />
            {t.clearResume}
          </button>
          <button className="drawer-chip-btn" onClick={onReset}>
            <RotateCcw size={13} />
            {t.resetDefaults}
          </button>
        </div>}
      </div>
    </div>
  );
}
