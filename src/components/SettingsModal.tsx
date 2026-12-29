import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Globe,
  HardDrive,
  Info,
  Palette,
  PlayCircle,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { updateCopy } from './AppUpdate';
import { APP_VERSION } from '../utils/appVersion';
import type { AspectMode, SubtitleSize } from '../types/media';
import {
  claimQuickTransferCode,
  createQuickTransferCode,
  exportPortableBackupJson,
  importPortableBackupJson,
} from '../utils/backup';
import {
  getThemeLabel,
  SAPIRA_LANGUAGES,
  SAPIRA_THEMES,
  STRINGS,
  tr,
  type SapiraInterfaceMode,
  type SapiraLanguage,
  type SapiraMotionLevel,
  type SapiraTheme,
  type SapiraTypography,
} from '../utils/i18n';
import type { SapiraSettings } from '../utils/settings';
import { getResonanceSceneLabel, RESONANCE_SCENES } from '../utils/resonanceRegistry';
import { PanelModal, PanelSegmented, PanelToggle } from './SapiraPanelKit';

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

type SettingsSectionId = 'appearance' | 'general' | 'playback' | 'backup' | 'system';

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
  const [section, setSection] = useState<SettingsSectionId>('appearance');
  const [version, setVersion] = useState<string>();
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [transferCodeOut, setTransferCodeOut] = useState<string | null>(null);
  const [transferCodeIn, setTransferCodeIn] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || section !== 'system') return;
    let active = true;
    window.sapira?.getAppVersion?.().then(
      (value) => {
        if (active) setVersion(value);
      },
      () => {
        if (active) setVersion('');
      }
    );
    return () => {
      active = false;
    };
  }, [open, section]);

  const t = STRINGS[settings.language];
  const lang = settings.language;
  const labelOn = tr(lang, { ro: 'Activ', en: 'On', it: 'Attivo' });
  const labelOff = tr(lang, { ro: 'Oprit', en: 'Off', it: 'Spento' });

  const hudDelays: Array<{ id: string; label: string; value: 1500 | 2500 | 4000 | 0 }> = [
    { id: '1500', label: '1.5s', value: 1500 },
    { id: '2500', label: '2.5s', value: 2500 },
    { id: '4000', label: '4s', value: 4000 },
    { id: '0', label: t.never, value: 0 },
  ];

  const navItems: Array<{ id: SettingsSectionId; label: string; icon: typeof Palette }> = [
    {
      id: 'appearance',
      label: tr(lang, { ro: 'Aspect și tipografie', en: 'Appearance & Typography', it: 'Aspetto e tipografia' }),
      icon: Palette,
    },
    {
      id: 'general',
      label: tr(lang, { ro: 'General', en: 'General', it: 'Generale' }),
      icon: Globe,
    },
    {
      id: 'playback',
      label: tr(lang, { ro: 'Redare și subtitrări', en: 'Playback & Subtitles', it: 'Riproduzione e sottotitoli' }),
      icon: PlayCircle,
    },
    {
      id: 'backup',
      label: tr(lang, { ro: 'Backup și sincronizare', en: 'Backup & Sync', it: 'Backup e sincronizzazione' }),
      icon: HardDrive,
    },
    {
      id: 'system',
      label: tr(lang, { ro: 'Sistem și actualizări', en: 'System & Updates', it: 'Sistema e aggiornamenti' }),
      icon: Info,
    },
  ];

  return (
    <PanelModal
      open={open}
      size="medium"
      title={t.settings}
      subtitle={tr(lang, {
        ro: 'Personalizarea Sapira Desktop',
        en: 'Customize Sapira Desktop',
        it: 'Personalizzazione di Sapira Desktop',
      })}
      ariaLabel={t.settings}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="sp-btn is-sm is-danger" onClick={onClearResumeHistory}>
            <Trash2 size={13} />
            <span>{t.clearResume}</span>
          </button>
          <button type="button" className="sp-btn is-sm" onClick={onReset}>
            <RotateCcw size={13} />
            <span>{t.resetDefaults}</span>
          </button>
        </>
      }
    >
      <div className="sp-settings-layout">
        <nav
          className="sp-settings-nav"
          aria-label={tr(lang, { ro: 'Categorii setări', en: 'Settings categories', it: 'Categorie impostazioni' })}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`sp-settings-nav-btn ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setSection(item.id)}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div>
          {/* 1. Appearance & Typography */}
          {section === 'appearance' && (
            <>
              <section className="sp-setting-block">
                <h2>{tr(lang, { ro: 'Interfață', en: 'Interface', it: 'Interfaccia' })}</h2>
                <div className="sp-theme-options">
                  {(
                    [
                      ['pure', 'Sapira Pure', 'is-pure'],
                      ['classic', 'Sapira Classic', 'is-classic'],
                    ] as Array<[SapiraInterfaceMode, string, string]>
                  ).map(([mode, label, cls]) => (
                    <button
                      key={mode}
                      type="button"
                      className="sp-theme-card"
                      aria-pressed={settings.interfaceMode === mode}
                      onClick={() => onChange('interfaceMode', mode)}
                    >
                      <div className={`sp-theme-sample ${cls}`} aria-hidden="true">
                        <i />
                        <span />
                      </div>
                      {label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="sp-setting-block">
                <h2>{t.themeLabel}</h2>
                <div className="sp-accent-choices">
                  {SAPIRA_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      className="sp-accent-btn"
                      aria-pressed={settings.theme === th.id}
                      onClick={() => onChange('theme', th.id)}
                    >
                      <i className="sp-swatch" style={{ background: th.swatch }} aria-hidden="true" />
                      <span>{getThemeLabel(th, lang)}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="sp-setting-block">
                <h2>{tr(lang, { ro: 'Tipografie și animații', en: 'Typography & Motion', it: 'Tipografia e animazioni' })}</h2>

                <div className="sp-setting-row">
                  <div>
                    <strong>{tr(lang, { ro: 'Sistem tipografic', en: 'Typography system', it: 'Sistema tipografico' })}</strong>
                    <small>{tr(lang, { ro: 'Aplicat global tuturor panourilor', en: 'Applied globally across all panels', it: 'Applicato globalmente a tutti i pannelli' })}</small>
                  </div>
                  <div style={{ minWidth: 230 }}>
                    <PanelSegmented<SapiraTypography>
                      value={settings.typography}
                      ariaLabel={tr(lang, { ro: 'Tipografie', en: 'Typography', it: 'Tipografia' })}
                      options={[
                        { id: 'editorial', label: tr(lang, { ro: 'Editorial', en: 'Editorial', it: 'Editoriale' }) },
                        { id: 'modern', label: tr(lang, { ro: 'Modern', en: 'Modern', it: 'Moderno' }) },
                        { id: 'technical', label: tr(lang, { ro: 'Tehnic', en: 'Technical', it: 'Tecnico' }) },
                      ]}
                      onChange={(v) => onChange('typography', v)}
                    />
                  </div>
                </div>

                <div className="sp-setting-row">
                  <div>
                    <strong>{tr(lang, { ro: 'Intensitatea animațiilor', en: 'Animation intensity', it: 'Intensità animazioni' })}</strong>
                    <small>{tr(lang, { ro: 'Animațiile scenelor Resonance', en: 'Resonance stage artwork motion', it: 'Animazioni delle scene Resonance' })}</small>
                  </div>
                  <div style={{ minWidth: 230 }}>
                    <PanelSegmented<SapiraMotionLevel>
                      value={settings.motionLevel}
                      ariaLabel={tr(lang, { ro: 'Animații', en: 'Animations', it: 'Animazioni' })}
                      options={[
                        { id: 'off', label: tr(lang, { ro: 'Oprite', en: 'Off', it: 'Spente' }) },
                        { id: 'subtle', label: tr(lang, { ro: 'Discrete', en: 'Subtle', it: 'Discrete' }) },
                        { id: 'full', label: tr(lang, { ro: 'Complete', en: 'Full', it: 'Complete' }) },
                      ]}
                      onChange={(v) => onChange('motionLevel', v)}
                    />
                  </div>
                </div>

                <div className="sp-setting-row">
                  <div>
                    <strong>{tr(lang, { ro: 'Copertă album în scenă', en: 'Show album cover', it: 'Mostra copertina album' })}</strong>
                    <small>{tr(lang, { ro: 'Afișează miniatura copertei lângă artist și album', en: 'Show album thumbnail beside artist and album', it: 'Mostra la miniatura accanto ad artista e album' })}</small>
                  </div>
                  <PanelToggle
                    checked={settings.showAlbumCover}
                    labelOn={labelOn}
                    labelOff={labelOff}
                    onToggle={() => onChange('showAlbumCover', !settings.showAlbumCover)}
                  />
                </div>

                <div className="sp-setting-row">
                  <div>
                    <strong>
                      {tr(lang, {
                        ro: 'Afișează Bass pe ecranul de întâmpinare',
                        en: 'Show Bass on the welcome screen',
                        it: 'Mostra Bass nella schermata iniziale',
                      })}
                    </strong>
                    <small>
                      {tr(lang, {
                        ro: 'Mascota apare doar pe ecranul de întâmpinare, fără media activă',
                        en: 'The companion appears only on the welcome screen when no media is active',
                        it: 'La mascotte appare solo nella schermata iniziale senza media attivi',
                      })}
                    </small>
                  </div>
                  <PanelToggle
                    checked={settings.showBassOnWelcome}
                    labelOn={labelOn}
                    labelOff={labelOff}
                    onToggle={() => onChange('showBassOnWelcome', !settings.showBassOnWelcome)}
                  />
                </div>
              </section>

              <section className="sp-setting-block">
                <h2>{tr(lang, { ro: 'Artwork implicit', en: 'Default artwork', it: 'Artwork predefinito' })}</h2>
                <div className="resonance-picker-grid">
                  {RESONANCE_SCENES.filter((s) => s.id !== 'cover').map((scene) => (
                    <button
                      key={scene.id}
                      type="button"
                      className="resonance-picker-item"
                      aria-pressed={settings.resonanceArtwork === scene.id}
                      onClick={() => onChange('resonanceArtwork', scene.id)}
                    >
                      <img className="resonance-picker-thumb" src={scene.thumb} alt="" />
                      <span>{getResonanceSceneLabel(scene, lang)}</span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* 2. General */}
          {section === 'general' && (
            <section className="sp-setting-block">
              <h2>{tr(lang, { ro: 'General și interfață', en: 'General & Interface', it: 'Generale e interfaccia' })}</h2>

              <div className="sp-setting-row">
                <div>
                  <strong>{t.languageLabel}</strong>
                  <small>{t.languageDesc}</small>
                </div>
                <div>
                  <select
                    className="sp-input"
                    aria-label={t.languageLabel}
                    value={settings.language}
                    onChange={(e) => onChange('language', e.target.value as SapiraLanguage)}
                    style={{ minWidth: 180 }}
                  >
                    {SAPIRA_LANGUAGES.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sp-setting-row">
                <div>
                  <strong>{t.hudDelayLabel}</strong>
                  <small>{t.hudDelayDesc}</small>
                </div>
                <div style={{ minWidth: 230 }}>
                  <PanelSegmented
                    value={String(settings.hudHideDelayMs)}
                    ariaLabel={t.hudDelayLabel}
                    options={hudDelays.map((d) => ({ id: d.id, label: d.label }))}
                    onChange={(v) => onChange('hudHideDelayMs', Number(v) as 0 | 1500 | 2500 | 4000)}
                  />
                </div>
              </div>

              <div className="sp-setting-row">
                <div>
                  <strong>{t.telemetryLabel}</strong>
                  <small>{t.telemetryDesc}</small>
                </div>
                <PanelToggle
                  checked={settings.showHudTelemetry}
                  labelOn={labelOn}
                  labelOff={labelOff}
                  onToggle={() => onChange('showHudTelemetry', !settings.showHudTelemetry)}
                />
              </div>

              <div className="sp-setting-row">
                <div>
                  <strong>{t.visualizerLabel}</strong>
                  <small>{t.visualizerDesc}</small>
                </div>
                <PanelToggle
                  checked={settings.audioVisualizer}
                  labelOn={labelOn}
                  labelOff={labelOff}
                  onToggle={() => onChange('audioVisualizer', !settings.audioVisualizer)}
                />
              </div>

              <div className="sp-setting-row">
                <div>
                  <strong>{t.osdLabel}</strong>
                  <small>{t.osdDesc}</small>
                </div>
                <PanelToggle
                  checked={settings.showOsd}
                  labelOn={labelOn}
                  labelOff={labelOff}
                  onToggle={() => onChange('showOsd', !settings.showOsd)}
                />
              </div>

              <div className="sp-setting-row">
                <div>
                  <strong>{t.onlineLyricsLabel}</strong>
                  <small>{t.onlineLyricsDesc}</small>
                </div>
                <PanelToggle
                  checked={settings.autoFetchOnlineLyrics}
                  labelOn={labelOn}
                  labelOff={labelOff}
                  onToggle={() => onChange('autoFetchOnlineLyrics', !settings.autoFetchOnlineLyrics)}
                />
              </div>
            </section>
          )}

          {/* 3. Playback & Subtitles */}
          {section === 'playback' && (
            <>
              <section className="sp-setting-block">
                <h2>{t.playbackSection}</h2>

                <div className="sp-setting-row">
                  <div>
                    <strong>{t.autoResumeLabel}</strong>
                    <small>{t.autoResumeDesc}</small>
                  </div>
                  <PanelToggle
                    checked={settings.autoResume}
                    labelOn={labelOn}
                    labelOff={labelOff}
                    onToggle={() => onChange('autoResume', !settings.autoResume)}
                  />
                </div>

                <div className="sp-setting-row">
                  <div>
                    <strong>{t.seekStepLabel}</strong>
                    <small>{t.seekStepDesc}</small>
                  </div>
                  <div style={{ minWidth: 210 }}>
                    <PanelSegmented
                      value={String(settings.seekStepSeconds)}
                      ariaLabel={t.seekStepLabel}
                      options={SEEK_STEPS.map((s) => ({ id: String(s), label: `${s}s` }))}
                      onChange={(v) => onChange('seekStepSeconds', Number(v) as 3 | 5 | 10 | 15)}
                    />
                  </div>
                </div>

                <div className="sp-setting-row">
                  <div>
                    <strong>{t.defaultSpeedLabel}</strong>
                    <small>{t.defaultSpeedDesc}</small>
                  </div>
                  <div style={{ minWidth: 210 }}>
                    <PanelSegmented
                      value={String(settings.defaultPlaybackRate)}
                      ariaLabel={t.defaultSpeedLabel}
                      options={RATES.map((r) => ({ id: String(r), label: `${r}×` }))}
                      onChange={(v) => onChange('defaultPlaybackRate', Number(v))}
                    />
                  </div>
                </div>

                <div className="sp-setting-row">
                  <div>
                    <strong>{t.defaultAspectLabel}</strong>
                    <small>{t.defaultAspectDesc}</small>
                  </div>
                  <div style={{ minWidth: 230 }}>
                    <PanelSegmented<AspectMode>
                      value={settings.defaultAspectMode}
                      ariaLabel={t.defaultAspectLabel}
                      options={ASPECTS.map((a) => ({ id: a, label: a.toUpperCase() }))}
                      onChange={(v) => onChange('defaultAspectMode', v)}
                    />
                  </div>
                </div>
              </section>

              <section className="sp-setting-block">
                <h2>{t.subtitlesSection}</h2>

                <div className="sp-setting-row">
                  <div>
                    <strong>{t.autoSubLabel}</strong>
                    <small>{t.autoSubDesc}</small>
                  </div>
                  <PanelToggle
                    checked={settings.autoLoadSubtitles}
                    labelOn={labelOn}
                    labelOff={labelOff}
                    onToggle={() => onChange('autoLoadSubtitles', !settings.autoLoadSubtitles)}
                  />
                </div>

                <div className="sp-setting-row">
                  <div>
                    <strong>{t.subSizeLabel}</strong>
                    <small>{t.subSizeDesc}</small>
                  </div>
                  <div style={{ minWidth: 190 }}>
                    <PanelSegmented<SubtitleSize>
                      value={settings.defaultSubtitleSize}
                      ariaLabel={t.subSizeLabel}
                      options={[
                        { id: 'sm', label: 'SM' },
                        { id: 'md', label: 'MD' },
                        { id: 'lg', label: 'LG' },
                      ]}
                      onChange={(v) => onChange('defaultSubtitleSize', v)}
                    />
                  </div>
                </div>
              </section>
            </>
          )}

          {/* 4. Backup & Sync */}
          {section === 'backup' && (
            <section className="sp-setting-block">
              <h2>
                {tr(lang, {
                  ro: 'Backup Portabil (Sapira Web ↔ Desktop)',
                  en: 'Portable Backup (Sapira Web ↔ Desktop)',
                  it: 'Backup Portatile (Sapira Web ↔ Desktop)',
                })}
              </h2>
              <p className="sp-panel-sub" style={{ marginTop: 0, marginBottom: 14 }}>
                {tr(lang, {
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
                      tr(lang, {
                        ro: 'Copia de rezervă a fost importată cu succes!',
                        en: 'Backup imported successfully!',
                        it: 'Backup importato con successo!',
                      })
                    );
                    onBackupImported?.(res);
                  } else {
                    setBackupMsg(
                      tr(lang, {
                        ro: 'Fișier JSON invalid.',
                        en: 'Invalid backup JSON file.',
                        it: 'File JSON di backup non valido.',
                      })
                    );
                  }
                }}
              />

              <div className="sp-toolbar">
                <button
                  type="button"
                  className="sp-btn is-sm is-primary"
                  onClick={() => {
                    exportPortableBackupJson();
                    setBackupMsg(
                      tr(lang, {
                        ro: 'Copia de rezervă JSON a fost exportată.',
                        en: 'Backup JSON exported.',
                        it: 'Backup JSON esportato.',
                      })
                    );
                  }}
                >
                  <Download size={13} />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  className="sp-btn is-sm"
                  onClick={() => backupInputRef.current?.click()}
                >
                  <Upload size={13} />
                  <span>Import JSON</span>
                </button>
                <button
                  type="button"
                  className="sp-btn is-sm"
                  disabled={transferBusy}
                  onClick={async () => {
                    setTransferBusy(true);
                    setBackupMsg(null);
                    const res = await createQuickTransferCode();
                    setTransferBusy(false);
                    if (res.ok && res.code) {
                      setTransferCodeOut(res.code);
                      setBackupMsg(
                        tr(lang, {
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
                  {tr(lang, {
                    ro: 'Cod 6 cifre → Web',
                    en: '6-digit code → Web',
                    it: 'Codice 6 cifre → Web',
                  })}
                </button>
              </div>

              {transferCodeOut && (
                <div className="sp-row-card" style={{ marginBottom: 12 }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--sp-muted)' }}>
                    {tr(lang, {
                      ro: 'Introdu codul în Sapira Web → Backup:',
                      en: 'Enter this code in Sapira Web → Backup:',
                      it: 'Inserisci il codice in Sapira Web → Backup:',
                    })}
                  </span>
                  <strong
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '1.1rem',
                      letterSpacing: '0.18em',
                      color: 'var(--sp-accent)',
                    }}
                  >
                    {transferCodeOut.slice(0, 3)} {transferCodeOut.slice(3)}
                  </strong>
                </div>
              )}

              <div className="sp-toolbar" style={{ marginBottom: 0 }}>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="sp-input"
                  style={{ flex: 1, fontFamily: 'var(--font-mono)', letterSpacing: '0.12em' }}
                  value={transferCodeIn}
                  onChange={(e) => setTransferCodeIn(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={tr(lang, {
                    ro: 'Cod 6 cifre din Sapira Web…',
                    en: '6-digit code from Sapira Web…',
                    it: 'Codice 6 cifre da Sapira Web…',
                  })}
                />
                <button
                  type="button"
                  className="sp-btn is-sm is-primary"
                  disabled={transferBusy || transferCodeIn.length !== 6}
                  onClick={async () => {
                    setTransferBusy(true);
                    setBackupMsg(null);
                    const res = await claimQuickTransferCode(transferCodeIn);
                    setTransferBusy(false);
                    if (res.ok) {
                      setTransferCodeIn('');
                      setBackupMsg(
                        tr(lang, {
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
                  {tr(lang, { ro: 'Importă cod', en: 'Claim code', it: 'Importa codice' })}
                </button>
              </div>

              {backupMsg && (
                <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--sp-accent)' }}>
                  {backupMsg}
                </p>
              )}
            </section>
          )}

          {/* 5. System, About & Offline Privacy */}
          {section === 'system' && (
            <>
              <section className="sp-setting-block">
                <h2>Sapira Media Player</h2>
                <div className="sp-setting-row">
                  <div>
                    <strong>{t.appVersion}</strong>
                    <small>
                      {tr(lang, {
                        ro: 'Creat de Sapira Dev · Dezvoltator: Valentin Borșan',
                        en: 'Created by Sapira Dev · Developer: Valentin Borșan',
                        it: 'Creato da Sapira Dev · Sviluppatore: Valentin Borșan',
                      })}
                    </small>
                  </div>
                  <span className="sp-value">{version || APP_VERSION}</span>
                </div>
                {onCheckUpdates && (
                  <div className="sp-setting-row">
                    <div>
                      <strong>
                        {tr(lang, { ro: 'Actualizări', en: 'Updates', it: 'Aggiornamenti' })}
                      </strong>
                      <small>
                        {tr(lang, {
                          ro: 'Verifică manual dacă există o versiune nouă',
                          en: 'Manually check for a new version',
                          it: 'Controlla manualmente se è disponibile una nuova versione',
                        })}
                      </small>
                    </div>
                    <button type="button" className="sp-btn is-sm" onClick={onCheckUpdates}>
                      {updateCopy[lang][0]}
                    </button>
                  </div>
                )}
              </section>

              <section className="sp-setting-block">
                <h2>
                  {tr(lang, {
                    ro: 'Conținut și responsabilitate',
                    en: 'Content & Disclaimer',
                    it: 'Contenuti e responsabilità',
                  })}
                </h2>
                <p className="sp-panel-sub" style={{ marginTop: 0, lineHeight: 1.55 }}>
                  {tr(lang, {
                    ro: 'Tot conținutul din cataloagele integrate (muzică Creative Commons, audiobook-uri, filme clasice, posturi radio publice și podcasturi) provine exclusiv din domeniul public sau din surse publice terțe. Sapira Player nu găzduiește și nu stochează fișiere media pe servere proprii și nu este responsabilă pentru sursele externe, fișierele locale sau acțiunile utilizatorilor.',
                    en: 'All content in the built-in catalogs (Creative Commons music, audiobooks, classic films, public radio stations, and podcasts) comes exclusively from the public domain or open third-party public sources. Sapira Player does not host or store media files on its own servers and is not responsible for external content, local files, or user actions.',
                    it: 'Tutti i contenuti dei cataloghi integrati (musica Creative Commons, audiolibri, film classici, stazioni radio pubbliche e podcast) provengono esclusivamente dal pubblico dominio o da fonti pubbliche di terze parti. Sapira Player non ospita né archivia file multimediali sui propri server e non è responsabile per contenuti esterni, file locali o azioni degli utenti.',
                  })}
                </p>
              </section>

              <section className="sp-setting-block">
                <h2>
                  {tr(lang, {
                    ro: 'Politica de confidențialitate (offline)',
                    en: 'Privacy Policy (Offline)',
                    it: 'Informativa sulla privacy (offline)',
                  })}
                </h2>
                <p className="sp-panel-sub" style={{ marginTop: 0, lineHeight: 1.55 }}>
                  {tr(lang, {
                    ro: 'Sapira Player funcționează 100% local pentru biblioteca ta, documentele din Sapira Work, egalizator și setări. Nu colectăm date personale, nu folosim telemetrie, reclame sau conturi obligatorii. Conexiunile externe au loc doar când deschizi explicit un post radio, podcast, catalog public, versuri online sau verificarea actualizărilor.',
                    en: 'Sapira Player works 100% locally for your library, Sapira Work documents, equalizer, and preferences. We collect no personal data and use no telemetry, ads, or mandatory accounts. External connections occur only when you explicitly open radio, podcasts, public catalogs, online lyrics, or update checks.',
                    it: 'Sapira Player funziona al 100% in locale per libreria, documenti Sapira Work, equalizzatore e preferenze. Non raccogliamo dati personali né usiamo telemetria, pubblicità o account obbligatori. Le connessioni esterne avvengono solo quando apri esplicitamente radio, podcast, cataloghi pubblici, testi online o verifica aggiornamenti.',
                  })}
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </PanelModal>
  );
}
