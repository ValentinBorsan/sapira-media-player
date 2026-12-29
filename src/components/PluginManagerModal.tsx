import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { UserPluginFeedItem, UserPluginManifest } from '../../electron/pluginGuard';
import type { AudioMetadata, MediaProbeResult, MediaTrack } from '../types/media';
import { tr, type SapiraLanguage } from '../utils/i18n';
import {
  describePermission,
  getPluginEntries,
  type PrismaticDockConfig,
} from '../utils/plugins';
import {
  buildNormalizedMediaReport,
  createSavedSession,
  downloadTextFile,
  exportSessionJson,
  EXT_ID_MEDIA_INSPECTOR,
  EXT_ID_SEASONS,
  EXT_ID_SESSIONS,
  formatMediaReportTxt,
  getSeasonEditionLabel,
  getSeasonForDate,
  parseImportedSessionJson,
  resetSeasonsSettings,
  saveSeasonsSettings,
  saveSessionsStore,
  SEASONS_EDITIONS,
  type NormalizedMediaReport,
  type SavedSession,
  type SeasonEdition,
  type SeasonIntensity,
  type SeasonMode,
  type SeasonsSettings,
  type SessionSnapshot,
  type SessionsStoreData,
} from '../utils/officialExtensions';
import {
  AUDIO_SOURCE_ADAPTERS,
  BUILTIN_SOURCE_PLUGINS,
  type BuiltinSourcePanel,
} from '../plugins/sourceRegistry';
import {
  PanelModal,
  PanelSegmented,
  PanelTabs,
  PanelToggle,
  type PanelTabItem,
} from './SapiraPanelKit';

interface PluginManagerModalProps {
  open: boolean;
  language: SapiraLanguage;
  enabledMap: Record<string, boolean>;
  prismaticDockConfig?: PrismaticDockConfig;
  onChangePrismaticDock?: (next: PrismaticDockConfig) => void;
  seasonsSettings: SeasonsSettings;
  onChangeSeasonsSettings: (next: SeasonsSettings) => void;
  sessionsStore: SessionsStoreData;
  onChangeSessionsStore: (next: SessionsStoreData) => void;
  onCaptureSessionSnapshot: () => SessionSnapshot;
  onRestoreSessionPaused: (session: SavedSession) => { ok: boolean; missingCount: number; message: string };
  currentTrack: MediaTrack | null;
  currentProbe: MediaProbeResult | null;
  currentAudioMeta: AudioMetadata;
  currentDuration: number;
  onOpenMediaInfo?: () => void;
  onTogglePlugin: (pluginId: string) => void;
  onOpenBuiltinSource: (panel: BuiltinSourcePanel) => void;
  onPlayUserPluginAudio: (payload: {
    url: string;
    title: string;
    artist?: string;
    duration?: number;
    source?: 'podcast' | 'jamendo' | 'openverse';
  }) => void;
  onApplyUserPluginTheme: (plugin: UserPluginManifest) => void;
  onClose: () => void;
}

type ExtensionFilterKind = 'all' | 'source' | 'theme' | 'utility' | 'user';

export function PluginManagerModal({
  open,
  language,
  enabledMap,
  seasonsSettings,
  onChangeSeasonsSettings,
  sessionsStore,
  onChangeSessionsStore,
  onCaptureSessionSnapshot,
  onRestoreSessionPaused,
  currentTrack,
  currentProbe,
  currentAudioMeta,
  currentDuration,
  onOpenMediaInfo,
  onTogglePlugin,
  onOpenBuiltinSource,
  onPlayUserPluginAudio,
  onApplyUserPluginTheme,
  onClose,
}: PluginManagerModalProps) {
  const [userPlugins, setUserPlugins] = useState<UserPluginManifest[]>([]);
  const [banner, setBanner] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [busyFeedUrl, setBusyFeedUrl] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<ExtensionFilterKind>('all');

  // Sessions UI state
  const [sessionTitle, setSessionTitle] = useState('');
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renamingTitle, setRenamingTitle] = useState('');
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const sessionImportRef = useRef<HTMLInputElement | null>(null);

  // Media Inspector volatile report cache (cleared automatically when disabled)
  const [inspectedReport, setInspectedReport] = useState<NormalizedMediaReport | null>(null);
  const [inspecting, setInspecting] = useState(false);

  const inspectorEnabled = enabledMap[EXT_ID_MEDIA_INSPECTOR] === true;
  useEffect(() => {
    if (!inspectorEnabled) setInspectedReport(null);
  }, [inspectorEnabled]);

  const refreshUserPlugins = useCallback(async () => {
    if (!window.sapira?.listUserPlugins) return;
    try {
      const list = await window.sapira.listUserPlugins();
      setUserPlugins(Array.isArray(list) ? list : []);
    } catch {
      setUserPlugins([]);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setBanner(null);
    setConfirmRestoreId(null);
    setConfirmDeleteId(null);
    void refreshUserPlugins();
  }, [open, refreshUserPlugins]);

  const handleInstallPlugin = useCallback(async () => {
    if (!window.sapira?.installUserPlugin) return;
    setBanner(null);
    const res = await window.sapira.installUserPlugin();
    if (res.canceled) return;
    if (!res.ok || !res.plugin) {
      const prefix =
        res.code === 'copyright_blocked'
          ? tr(language, {
              ro: 'Blocat (drepturi de autor / anti-piraterie): ',
              en: 'Blocked (copyright / anti-piracy policy): ',
              it: 'Bloccato (copyright / anti-pirateria): ',
            })
          : res.code === 'security_blocked'
            ? tr(language, {
                ro: 'Blocat (securitate): ',
                en: 'Blocked (security): ',
                it: 'Bloccato (sicurezza): ',
              })
            : tr(language, {
                ro: 'Extensie invalidă: ',
                en: 'Invalid extension: ',
                it: 'Estensione non valida: ',
              });
      setBanner({ type: 'error', text: `${prefix}${res.reason || ''}` });
      return;
    }
    await refreshUserPlugins();
    setBanner({
      type: 'ok',
      text: `${tr(language, {
        ro: 'Extensie instalată și verificată',
        en: 'Extension installed and verified',
        it: 'Estensione installata e verificata',
      })}: ${res.plugin.name} v${res.plugin.version}`,
    });
  }, [language, refreshUserPlugins]);

  const handleUninstallPlugin = useCallback(
    async (plugin: UserPluginManifest) => {
      if (!window.sapira?.uninstallUserPlugin) return;
      const ok = await window.sapira.uninstallUserPlugin(plugin.id);
      if (ok) {
        await refreshUserPlugins();
        setBanner({
          type: 'ok',
          text: `${tr(language, {
            ro: 'Extensie dezinstalată',
            en: 'Extension uninstalled',
            it: 'Estensione disinstallata',
          })}: ${plugin.name}`,
        });
      }
    },
    [language, refreshUserPlugins]
  );

  const handlePlayFeed = useCallback(
    async (plugin: UserPluginManifest, item: UserPluginFeedItem) => {
      setBusyFeedUrl(item.url);
      setBanner(null);
      try {
        const playbackItem = await AUDIO_SOURCE_ADAPTERS.userFeed.resolve(plugin, item);
        if (!playbackItem) {
          setBanner({
            type: 'error',
            text: tr(language, {
              ro: 'Nu s-au găsit episoade audio în acest feed.',
              en: 'No audio episodes found in this feed.',
              it: 'Nessun episodio audio trovato in questo feed.',
            }),
          });
          return;
        }
        onPlayUserPluginAudio(playbackItem);
        onClose();
      } catch {
        setBanner({
          type: 'error',
          text: tr(language, {
            ro: 'Feed-ul RSS din extensie nu a putut fi încărcat.',
            en: 'Could not load RSS feed from this extension.',
            it: 'Impossibile caricare il feed RSS da questa estensione.',
          }),
        });
      } finally {
        setBusyFeedUrl(null);
      }
    },
    [language, onClose, onPlayUserPluginAudio]
  );

  // ── Sapira Sessions Handlers ───────────────────────────────────────────
  const handleSaveSession = () => {
    const snap = onCaptureSessionSnapshot();
    const defaultName = `${tr(language, { ro: 'Sesiune', en: 'Session', it: 'Sessione' })} ${new Date().toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}`;
    const saved = createSavedSession(sessionTitle.trim() || defaultName, snap);
    const next: SessionsStoreData = {
      ...sessionsStore,
      sessions: [saved, ...sessionsStore.sessions].slice(0, 40),
    };
    saveSessionsStore(next);
    onChangeSessionsStore(next);
    setSessionTitle('');
    setBanner({
      type: 'ok',
      text: `${tr(language, { ro: 'Sesiune salvată', en: 'Session saved', it: 'Sessione salvata' })}: ${saved.title} (${saved.snapshot.queue.length})`,
    });
  };

  const handleRenameSession = (id: string) => {
    const clean = renamingTitle.trim().slice(0, 80);
    if (!clean) return;
    const next: SessionsStoreData = {
      ...sessionsStore,
      sessions: sessionsStore.sessions.map((s) =>
        s.id === id ? { ...s, title: clean, updatedAt: new Date().toISOString() } : s
      ),
    };
    saveSessionsStore(next);
    onChangeSessionsStore(next);
    setRenamingSessionId(null);
  };

  const handleDeleteSession = (id: string) => {
    const next: SessionsStoreData = {
      ...sessionsStore,
      autoSession: sessionsStore.autoSession?.id === id ? null : sessionsStore.autoSession,
      sessions: sessionsStore.sessions.filter((s) => s.id !== id),
    };
    saveSessionsStore(next);
    onChangeSessionsStore(next);
    setConfirmDeleteId(null);
  };

  const handleRestoreSession = (session: SavedSession) => {
    const res = onRestoreSessionPaused(session);
    setConfirmRestoreId(null);
    setBanner({ type: res.ok ? 'ok' : 'error', text: res.message });
  };

  const handleImportSessionFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text().catch(() => '');
    const parsed = parseImportedSessionJson(text);
    if (!parsed.ok) {
      setBanner({ type: 'error', text: parsed.error });
      return;
    }
    const next: SessionsStoreData = {
      ...sessionsStore,
      sessions: [parsed.session, ...sessionsStore.sessions].slice(0, 40),
    };
    saveSessionsStore(next);
    onChangeSessionsStore(next);
    setBanner({
      type: 'ok',
      text: `${tr(language, { ro: 'Sesiune importată', en: 'Session imported', it: 'Sessione importata' })}: ${parsed.session.title}`,
    });
  };

  // ── Sapira Media Inspector Handler ─────────────────────────────────────
  const handleInspectCurrentMedia = async () => {
    if (!currentTrack) {
      setBanner({
        type: 'error',
        text: tr(language, {
          ro: 'Deschide un fișier audio sau video local pentru inspecție.',
          en: 'Open a local audio or video file to inspect.',
          it: 'Apri un file audio o video locale per analizzarlo.',
        }),
      });
      return;
    }
    if (currentTrack.isRemote) {
      setBanner({
        type: 'error',
        text: tr(language, {
          ro: 'Media Inspector analizează exclusiv fișiere locale (fără fluxuri externe).',
          en: 'Media Inspector analyzes local files only (no remote streams).',
          it: 'Media Inspector analizza solo file locali (nessuno stream remoto).',
        }),
      });
      return;
    }
    setInspecting(true);
    try {
      let probe = currentProbe;
      if (!probe && window.sapira?.probeMedia && currentTrack.path) {
        probe = await window.sapira.probeMedia(currentTrack.path);
      }
      const report = buildNormalizedMediaReport(currentTrack, probe, currentAudioMeta, currentDuration);
      setInspectedReport(report);
    } catch {
      setBanner({
        type: 'error',
        text: tr(language, {
          ro: 'Analiza fișierului a eșuat sau parserul nu este disponibil.',
          en: 'File inspection failed or parser is unavailable.',
          it: 'Analisi del file non riuscita o parser non disponibile.',
        }),
      });
    } finally {
      setInspecting(false);
    }
  };

  const builtInEntries = getPluginEntries(enabledMap);
  const activeCount =
    builtInEntries.filter((e) => e.enabled).length +
    userPlugins.filter((p) => enabledMap[p.id] !== false).length;
  const totalCount = builtInEntries.length + userPlugins.length;

  const visibleBuiltIn =
    filterKind === 'user'
      ? []
      : filterKind === 'all'
        ? builtInEntries
        : builtInEntries.filter((e) => e.manifest.kind === filterKind);
  const visibleUser =
    filterKind === 'all' || filterKind === 'user'
      ? userPlugins
      : filterKind === 'source'
        ? userPlugins.filter((plugin) => plugin.kind === 'source')
        : [];

  const tabItems: Array<PanelTabItem<ExtensionFilterKind>> = [
    { id: 'all', label: tr(language, { ro: 'Toate', en: 'All', it: 'Tutte' }), badge: totalCount },
    { id: 'source', label: tr(language, { ro: 'Sesiuni', en: 'Sessions', it: 'Sessioni' }) },
    { id: 'theme', label: tr(language, { ro: 'Personalizare', en: 'Personalization', it: 'Personalizzazione' }) },
    { id: 'utility', label: tr(language, { ro: 'Utilitare', en: 'Utilities', it: 'Utilità' }) },
    ...(userPlugins.length > 0
      ? [
          {
            id: 'user' as const,
            label: tr(language, { ro: 'Comunitate', en: 'Community', it: 'Utente' }),
            badge: userPlugins.length,
          },
        ]
      : []),
  ];

  const activeSources = BUILTIN_SOURCE_PLUGINS.filter(
    (source) => !source.pluginId || enabledMap[source.pluginId] !== false
  );

  const labelOn = tr(language, { ro: 'Activ', en: 'Active', it: 'Attivo' });
  const labelOff = tr(language, { ro: 'Oprit', en: 'Off', it: 'Spento' });
  const autoCalendarEdition = getSeasonForDate(new Date(), seasonsSettings.christmas);

  return (
    <PanelModal
      open={open}
      size="wide"
      title={tr(language, { ro: 'Extensii', en: 'Extensions', it: 'Estensioni' })}
      subtitle={tr(language, {
        ro: 'Catalog oficial Sapira și surse media verificate',
        en: 'Official Sapira catalog and verified media sources',
        it: 'Catalogo ufficiale Sapira e sorgenti media verificate',
      })}
      ariaLabel={tr(language, { ro: 'Extensii Sapira', en: 'Sapira Extensions', it: 'Estensioni Sapira' })}
      onClose={onClose}
      headerActions={
        window.sapira ? (
          <>
            <button
              type="button"
              className="sp-btn is-sm"
              onClick={() => void window.sapira?.exportPluginTemplate()}
            >
              <Download size={14} />
              <span>{tr(language, { ro: 'Șablon', en: 'Template', it: 'Modello' })}</span>
            </button>
            <button
              type="button"
              className="sp-btn is-sm is-primary"
              onClick={() => void handleInstallPlugin()}
            >
              <Plus size={14} />
              <span>{tr(language, { ro: 'Instalează', en: 'Install', it: 'Installa' })}</span>
            </button>
          </>
        ) : undefined
      }
      tabs={
        <PanelTabs
          items={tabItems}
          activeId={filterKind}
          ariaLabel={tr(language, { ro: 'Categorii extensii', en: 'Extension categories', it: 'Categorie estensioni' })}
          onSelect={setFilterKind}
        />
      }
      banner={
        banner ? (
          <div className={`sp-banner ${banner.type === 'error' ? 'is-error' : 'is-ok'}`} role="status">
            {banner.type === 'error' ? (
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            ) : (
              <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
            )}
            <span>{banner.text}</span>
          </div>
        ) : undefined
      }
      footer={
        <>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={14} style={{ color: 'var(--sp-accent)', flexShrink: 0 }} />
            <span>
              {tr(language, {
                ro: 'Extensii declarative JSON · fără cod executabil arbitrar',
                en: 'Declarative JSON extensions · no arbitrary code execution',
                it: 'Estensioni dichiarative JSON · nessuna esecuzione di codice arbitrario',
              })}
            </span>
          </span>
          <a
            href={`https://sapiraplayer.com/${language}/guide/#plugins`}
            target="_blank"
            rel="noopener noreferrer"
            className="sp-btn is-sm"
          >
            {tr(language, { ro: 'Ghid ↗', en: 'Guide ↗', it: 'Guida ↗' })}
          </a>
        </>
      }
    >
      <input
        ref={sessionImportRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => void handleImportSessionFile(e)}
      />

      <div className="sp-plugins-layout">
        {/* Left column: Built-in Media Sources (preserved intact) */}
        <aside>
          <h2 className="sp-section-title">
            {tr(language, { ro: 'Surse media', en: 'Media Sources', it: 'Sorgenti media' })}
          </h2>
          {activeSources.map((source) => (
            <div className="sp-source-row" key={source.id}>
              <div>
                <b>{tr(language, source.name)}</b>
                <small>{tr(language, source.description)}</small>
              </div>
              <button
                type="button"
                className="sp-btn is-sm"
                onClick={() => {
                  onClose();
                  onOpenBuiltinSource(source.panel);
                }}
              >
                <span>{tr(language, { ro: 'Deschide', en: 'Open', it: 'Apri' })}</span>
                <ExternalLink size={12} />
              </button>
            </div>
          ))}
        </aside>

        {/* Right column: Official Extensions (Sessions, Seasons, Media Inspector) + User Extensions */}
        <div>
          <div className="sp-field-top" style={{ marginBottom: 12 }}>
            <h2 className="sp-section-title" style={{ margin: 0 }}>
              {tr(language, { ro: 'Extensii oficiale', en: 'Official Extensions', it: 'Estensioni ufficiali' })}
            </h2>
            <span className="sp-value">
              {activeCount} / {totalCount}{' '}
              {tr(language, { ro: 'active', en: 'active', it: 'attive' })}
            </span>
          </div>

          <div className="sp-list-stack" style={{ gap: 12 }}>
            {visibleBuiltIn.map(({ manifest, enabled }) => (
              <article key={manifest.id} className={`sp-plug-card ${enabled ? 'is-enabled' : ''}`}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <h3>{manifest.name}</h3>
                    <span className="sp-plug-meta">
                      {manifest.author} · {manifest.license} · v{manifest.version}
                    </span>
                  </div>
                  <PanelToggle
                    checked={enabled}
                    labelOn={labelOn}
                    labelOff={labelOff}
                    onToggle={() => onTogglePlugin(manifest.id)}
                  />
                </div>

                <p>{tr(language, manifest.description)}</p>

                {manifest.permissions.length > 0 && (
                  <div className="sp-plug-perms">
                    {manifest.permissions.map((perm) => (
                      <span key={perm} className="sp-perm-tag">
                        {describePermission(perm, language)}
                      </span>
                    ))}
                  </div>
                )}

                {/* ── 1. Sapira Seasons Configuration Panel (when ON) ── */}
                {manifest.id === EXT_ID_SEASONS && enabled && (
                  <div className="sp-setting-block" style={{ marginTop: 6, marginBottom: 0 }}>
                    <div className="sp-setting-row">
                      <div>
                        <strong>{tr(language, { ro: 'Mod selecție', en: 'Selection mode', it: 'Modalità selezione' })}</strong>
                        <small>
                          {seasonsSettings.mode === 'auto'
                            ? `${tr(language, { ro: 'Calendar local activ:', en: 'Active local calendar:', it: 'Calendario locale attivo:' })} ${getSeasonEditionLabel(autoCalendarEdition, language)}`
                            : tr(language, { ro: 'Ediție aleasă manual', en: 'Manually chosen edition', it: 'Edizione scelta manualmente' })}
                        </small>
                      </div>
                      <div style={{ minWidth: 180 }}>
                        <PanelSegmented<SeasonMode>
                          value={seasonsSettings.mode}
                          ariaLabel="Seasons mode"
                          options={[
                            { id: 'auto', label: tr(language, { ro: 'Automat', en: 'Auto', it: 'Auto' }) },
                            { id: 'manual', label: tr(language, { ro: 'Manual', en: 'Manual', it: 'Manuale' }) },
                          ]}
                          onChange={(mode) =>
                            onChangeSeasonsSettings(saveSeasonsSettings({ ...seasonsSettings, mode }))
                          }
                        />
                      </div>
                    </div>

                    {seasonsSettings.mode === 'manual' && (
                      <div className="sp-setting-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                        <strong>{tr(language, { ro: 'Ediție sezonieră', en: 'Seasonal edition', it: 'Edizione stagionale' })}</strong>
                        <PanelSegmented<SeasonEdition>
                          value={seasonsSettings.season}
                          ariaLabel="Season edition"
                          options={SEASONS_EDITIONS.map((ed) => ({
                            id: ed,
                            label: getSeasonEditionLabel(ed, language),
                          }))}
                          onChange={(season) =>
                            onChangeSeasonsSettings(saveSeasonsSettings({ ...seasonsSettings, season }))
                          }
                        />
                      </div>
                    )}

                    <div className="sp-setting-row">
                      <div>
                        <strong>{tr(language, { ro: 'Intensitate decor', en: 'Decoration intensity', it: 'Intensità decorazione' })}</strong>
                        <small>{tr(language, { ro: 'Discretă (1) · Normală (2) · Festivă (3)', en: 'Subtle (1) · Normal (2) · Festive (3)', it: 'Discreta (1) · Normale (2) · Festiva (3)' })}</small>
                      </div>
                      <div style={{ minWidth: 230 }}>
                        <PanelSegmented<SeasonIntensity>
                          value={seasonsSettings.intensity}
                          ariaLabel="Season intensity"
                          options={[
                            { id: 'subtle', label: tr(language, { ro: 'Discretă', en: 'Subtle', it: 'Discreta' }) },
                            { id: 'normal', label: tr(language, { ro: 'Normală', en: 'Normal', it: 'Normale' }) },
                            { id: 'festive', label: tr(language, { ro: 'Festivă', en: 'Festive', it: 'Festiva' }) },
                          ]}
                          onChange={(intensity) =>
                            onChangeSeasonsSettings(saveSeasonsSettings({ ...seasonsSettings, intensity }))
                          }
                        />
                      </div>
                    </div>

                    <div className="sp-setting-row">
                      <div>
                        <strong>{tr(language, { ro: 'Animații subtile', en: 'Subtle animations', it: 'Animazioni sottili' })}</strong>
                        <small>{tr(language, { ro: 'Respectă preferința Reduced Motion a sistemului', en: 'Respects system Reduced Motion preference', it: 'Rispetta la preferenza Reduced Motion di sistema' })}</small>
                      </div>
                      <PanelToggle
                        checked={seasonsSettings.animated}
                        labelOn={labelOn}
                        labelOff={labelOff}
                        onToggle={() =>
                          onChangeSeasonsSettings(
                            saveSeasonsSettings({ ...seasonsSettings, animated: !seasonsSettings.animated })
                          )
                        }
                      />
                    </div>

                    <div className="sp-setting-row">
                      <div>
                        <strong>{tr(language, { ro: 'Christmas Edition automată', en: 'Automatic Christmas Edition', it: 'Christmas Edition automatica' })}</strong>
                        <small>{tr(language, { ro: '1 decembrie – 6 ianuarie (prioritate peste Iarnă)', en: 'Dec 1 – Jan 6 inclusive (priority over Winter)', it: '1 dic – 6 gen inclusi (priorità su Inverno)' })}</small>
                      </div>
                      <PanelToggle
                        checked={seasonsSettings.christmas}
                        labelOn={labelOn}
                        labelOff={labelOff}
                        onToggle={() =>
                          onChangeSeasonsSettings(
                            saveSeasonsSettings({ ...seasonsSettings, christmas: !seasonsSettings.christmas })
                          )
                        }
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                      <button
                        type="button"
                        className="sp-btn is-sm"
                        onClick={() => onChangeSeasonsSettings(resetSeasonsSettings())}
                      >
                        <RotateCcw size={13} />
                        <span>{tr(language, { ro: 'Resetează preferințele', en: 'Reset preferences', it: 'Ripristina preferenze' })}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* ── 2. Sapira Sessions Panel (when ON) ── */}
                {manifest.id === EXT_ID_SESSIONS && enabled && (
                  <div className="sp-setting-block" style={{ marginTop: 6, marginBottom: 0 }}>
                    <div className="sp-toolbar" style={{ marginBottom: 10 }}>
                      <input
                        type="text"
                        className="sp-input"
                        style={{ flex: 1 }}
                        value={sessionTitle}
                        onChange={(e) => setSessionTitle(e.target.value.slice(0, 80))}
                        placeholder={tr(language, {
                          ro: 'Nume sesiune (ex. Seară Jazz, Podcasturi)…',
                          en: 'Session name (e.g. Jazz Night, Podcasts)…',
                          it: 'Nome sessione (es. Serata Jazz, Podcast)…',
                        })}
                      />
                      <button type="button" className="sp-btn is-sm is-primary" onClick={handleSaveSession}>
                        <Save size={13} />
                        <span>{tr(language, { ro: 'Salvează sesiunea', en: 'Save session', it: 'Salva sessione' })}</span>
                      </button>
                      <button
                        type="button"
                        className="sp-btn is-sm"
                        onClick={() => sessionImportRef.current?.click()}
                      >
                        <Upload size={13} />
                        <span>Import</span>
                      </button>
                    </div>

                    <div className="sp-setting-row">
                      <div>
                        <strong>{tr(language, { ro: 'Salvare automată (opțional)', en: 'Auto-save (opt-in)', it: 'Salvataggio automatico' })}</strong>
                        <small>{tr(language, { ro: 'O sesiune automată separată, actualizată periodic', en: 'Separate auto-saved session, throttled on changes', it: 'Sessione automatica separata, aggiornata periodicamente' })}</small>
                      </div>
                      <PanelToggle
                        checked={sessionsStore.autosave.enabled}
                        labelOn={labelOn}
                        labelOff={labelOff}
                        onToggle={() => {
                          const next: SessionsStoreData = {
                            ...sessionsStore,
                            autosave: {
                              ...sessionsStore.autosave,
                              enabled: !sessionsStore.autosave.enabled,
                            },
                          };
                          saveSessionsStore(next);
                          onChangeSessionsStore(next);
                        }}
                      />
                    </div>

                    <div className="sp-list-stack" style={{ marginTop: 10 }}>
                      {[
                        ...(sessionsStore.autoSession ? [sessionsStore.autoSession] : []),
                        ...sessionsStore.sessions,
                      ].map((sess) => {
                        const isAuto = sessionsStore.autoSession?.id === sess.id;
                        return (
                          <div key={sess.id} className="sp-row-card" style={{ flexWrap: 'wrap' }}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              {renamingSessionId === sess.id ? (
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <input
                                    type="text"
                                    className="sp-input"
                                    style={{ minHeight: 30 }}
                                    value={renamingTitle}
                                    onChange={(e) => setRenamingTitle(e.target.value.slice(0, 80))}
                                    autoFocus
                                  />
                                  <button
                                    type="button"
                                    className="sp-btn is-sm is-primary"
                                    onClick={() => handleRenameSession(sess.id)}
                                  >
                                    <Check size={13} />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <strong style={{ display: 'block', fontSize: '0.84rem' }}>
                                    {sess.title} {isAuto ? '(Auto)' : ''}
                                  </strong>
                                  <small style={{ color: 'var(--sp-muted)', fontSize: '0.74rem' }}>
                                    {sess.snapshot.queue.length}{' '}
                                    {tr(language, { ro: 'elemente', en: 'items', it: 'elementi' })} ·{' '}
                                    {sess.snapshot.speed}× ·{' '}
                                    {new Date(sess.updatedAt).toLocaleDateString(language)}
                                  </small>
                                </>
                              )}
                            </div>

                            <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                              {confirmRestoreId === sess.id ? (
                                <>
                                  <button
                                    type="button"
                                    className="sp-btn is-sm is-primary"
                                    onClick={() => handleRestoreSession(sess)}
                                  >
                                    {tr(language, { ro: 'Confirmă restaurarea (în pauză)', en: 'Confirm restore (paused)', it: 'Conferma ripristino' })}
                                  </button>
                                  <button
                                    type="button"
                                    className="sp-btn is-sm"
                                    onClick={() => setConfirmRestoreId(null)}
                                  >
                                    {tr(language, { ro: 'Anulează', en: 'Cancel', it: 'Annulla' })}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="sp-btn is-sm is-selected"
                                  onClick={() => setConfirmRestoreId(sess.id)}
                                >
                                  {tr(language, { ro: 'Restaurează', en: 'Restore', it: 'Ripristina' })}
                                </button>
                              )}

                              {!isAuto && (
                                <button
                                  type="button"
                                  className="sp-btn is-sm"
                                  title={tr(language, { ro: 'Redenumește', en: 'Rename', it: 'Rinomina' })}
                                  onClick={() => {
                                    setRenamingSessionId(sess.id);
                                    setRenamingTitle(sess.title);
                                  }}
                                >
                                  <Pencil size={12} />
                                </button>
                              )}

                              <button
                                type="button"
                                className="sp-btn is-sm"
                                title="Export JSON"
                                onClick={() =>
                                  downloadTextFile(
                                    `${sess.title.replace(/[^a-z0-9-_]+/gi, '_')}.sapira-session.json`,
                                    exportSessionJson(sess),
                                    'application/json'
                                  )
                                }
                              >
                                <Download size={12} />
                              </button>

                              {confirmDeleteId === sess.id ? (
                                <button
                                  type="button"
                                  className="sp-btn is-sm is-danger"
                                  onClick={() => handleDeleteSession(sess.id)}
                                >
                                  {tr(language, { ro: 'Șterge?', en: 'Delete?', it: 'Elimina?' })}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="sp-btn is-sm is-danger"
                                  title={tr(language, { ro: 'Șterge', en: 'Delete', it: 'Elimina' })}
                                  onClick={() => setConfirmDeleteId(sess.id)}
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {sessionsStore.sessions.length === 0 && !sessionsStore.autoSession && (
                        <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--sp-muted)' }}>
                          {tr(language, {
                            ro: 'Nicio sesiune salvată încă. Salvează sesiunea curentă sau importă un fișier JSON.',
                            en: 'No saved sessions yet. Save the current session or import a JSON file.',
                            it: 'Nessuna sessione salvata. Salva la sessione corrente o importa un file JSON.',
                          })}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* ── 3. Sapira Media Inspector Panel (when ON) ── */}
                {manifest.id === EXT_ID_MEDIA_INSPECTOR && enabled && (
                  <div className="sp-setting-block" style={{ marginTop: 6, marginBottom: 0 }}>
                    <div className="sp-toolbar" style={{ marginBottom: inspectedReport ? 10 : 0 }}>
                      <button
                        type="button"
                        className="sp-btn is-sm is-primary"
                        disabled={inspecting || !currentTrack}
                        onClick={() => void handleInspectCurrentMedia()}
                      >
                        <Cpu size={13} />
                        <span>
                          {inspecting
                            ? tr(language, { ro: 'Se analizează…', en: 'Inspecting…', it: 'Analisi…' })
                            : tr(language, { ro: 'Analizează fișierul activ', en: 'Inspect active file', it: 'Analizza file attivo' })}
                        </span>
                      </button>

                      {inspectedReport && (
                        <>
                          <button
                            type="button"
                            className="sp-btn is-sm"
                            onClick={() =>
                              downloadTextFile(
                                `${inspectedReport.fileName}.report.json`,
                                JSON.stringify(inspectedReport, null, 2),
                                'application/json'
                              )
                            }
                          >
                            <Download size={13} />
                            <span>JSON</span>
                          </button>
                          <button
                            type="button"
                            className="sp-btn is-sm"
                            onClick={() =>
                              downloadTextFile(
                                `${inspectedReport.fileName}.report.txt`,
                                formatMediaReportTxt(inspectedReport),
                                'text/plain;charset=utf-8'
                              )
                            }
                          >
                            <FileText size={13} />
                            <span>TXT</span>
                          </button>
                        </>
                      )}

                      {onOpenMediaInfo && currentTrack && (
                        <button
                          type="button"
                          className="sp-btn is-sm"
                          onClick={() => {
                            onClose();
                            onOpenMediaInfo();
                          }}
                        >
                          {tr(language, { ro: 'Fereastră detalii', en: 'Details dialog', it: 'Finestra dettagli' })}
                        </button>
                      )}
                    </div>

                    {inspectedReport && (
                      <div className="sp-two" style={{ gap: 8, fontSize: '0.78rem' }}>
                        <div className="sp-row-card">
                          <span style={{ color: 'var(--sp-muted)' }}>Container</span>
                          <span className="sp-value">{inspectedReport.container ?? '—'}</span>
                        </div>
                        <div className="sp-row-card">
                          <span style={{ color: 'var(--sp-muted)' }}>Codec Audio / Video</span>
                          <span className="sp-value">
                            {[inspectedReport.audioCodec, inspectedReport.videoCodec].filter(Boolean).join(' · ') || '—'}
                          </span>
                        </div>
                        <div className="sp-row-card">
                          <span style={{ color: 'var(--sp-muted)' }}>Sample Rate / Bit Depth</span>
                          <span className="sp-value">
                            {inspectedReport.sampleRateHz
                              ? `${(inspectedReport.sampleRateHz / 1000).toFixed(1)} kHz`
                              : '—'}
                            {inspectedReport.bitDepth ? ` · ${inspectedReport.bitDepth}-bit` : ''}
                          </span>
                        </div>
                        <div className="sp-row-card">
                          <span style={{ color: 'var(--sp-muted)' }}>Bitrate / Canale</span>
                          <span className="sp-value">
                            {inspectedReport.bitrateBps
                              ? `${Math.round(inspectedReport.bitrateBps / 1000)} kbps`
                              : '—'}
                            {inspectedReport.channels ? ` · ${inspectedReport.channels}ch` : ''}
                          </span>
                        </div>
                        <div className="sp-row-card">
                          <span style={{ color: 'var(--sp-muted)' }}>Rezoluție / FPS</span>
                          <span className="sp-value">
                            {inspectedReport.resolution ?? '—'}
                            {inspectedReport.fps ? ` @ ${inspectedReport.fps} fps` : ''}
                          </span>
                        </div>
                        <div className="sp-row-card">
                          <span style={{ color: 'var(--sp-muted)' }}>Piste / Capitole</span>
                          <span className="sp-value">
                            A:{inspectedReport.audioTracksCount} · S:{inspectedReport.subtitleTracksCount} · C:{inspectedReport.chaptersCount}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            ))}

            {/* User-Installed Verified JSON Extensions */}
            {visibleUser.map((plugin) => {
              const enabled = enabledMap[plugin.id] !== false;
              return (
                <article key={plugin.id} className={`sp-plug-card ${enabled ? 'is-enabled' : ''}`}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                      <h3>{plugin.name}</h3>
                      <span className="sp-plug-meta">
                        {plugin.author} · {plugin.license} · v{plugin.version}
                      </span>
                    </div>
                    <PanelToggle
                      checked={enabled}
                      labelOn={labelOn}
                      labelOff={labelOff}
                      onToggle={() => onTogglePlugin(plugin.id)}
                    />
                  </div>
                  {plugin.description && <p>{plugin.description}</p>}
                  {plugin.kind === 'source' && enabled && plugin.feeds && plugin.feeds.length > 0 && (
                    <div className="sp-list-stack">
                      {plugin.feeds.map((feed) => (
                        <div key={feed.url} className="sp-row-card">
                          <div style={{ minWidth: 0 }}>
                            <strong style={{ display: 'block', fontSize: '0.8rem' }}>{feed.title}</strong>
                            {feed.author && (
                              <small style={{ color: 'var(--sp-muted)', fontSize: '0.72rem' }}>
                                {feed.author}
                              </small>
                            )}
                          </div>
                          <button
                            type="button"
                            className="sp-btn is-sm"
                            disabled={busyFeedUrl === feed.url}
                            onClick={() => void handlePlayFeed(plugin, feed)}
                          >
                            <Play size={12} />
                            <span>
                              {busyFeedUrl === feed.url
                                ? '…'
                                : tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}
                            </span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    {plugin.kind === 'theme' && enabled && (
                      <button
                        type="button"
                        className="sp-btn is-sm is-primary"
                        onClick={() => {
                          onApplyUserPluginTheme(plugin);
                          setBanner({
                            type: 'ok',
                            text: `${tr(language, { ro: 'Temă aplicată', en: 'Theme applied', it: 'Tema applicato' })}: ${plugin.name}`,
                          });
                        }}
                      >
                        {tr(language, { ro: 'Aplică', en: 'Apply', it: 'Applica' })}
                      </button>
                    )}
                    <button
                      type="button"
                      className="sp-btn is-sm is-danger"
                      title={tr(language, { ro: 'Dezinstalează', en: 'Uninstall', it: 'Disinstalla' })}
                      onClick={() => void handleUninstallPlugin(plugin)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </PanelModal>
  );
}
