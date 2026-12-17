import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  Gauge,
  Palette,
  Play,
  Plus,
  Puzzle,
  Rss,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { UserPluginFeedItem, UserPluginManifest } from '../../electron/pluginGuard';
import { tr, type SapiraLanguage } from '../utils/i18n';
import {
  describePermission,
  getPluginEntries,
  PLUGIN_ID_PRISMATIC_DOCK,
  PRISMATIC_DOCK_PALETTES,
  type PrismaticDockConfig,
  type PrismaticDockStyle,
} from '../utils/plugins';
import {
  AUDIO_SOURCE_ADAPTERS,
  BUILTIN_SOURCE_PLUGINS,
  type BuiltinSourcePanel,
} from '../plugins/sourceRegistry';

interface PluginManagerModalProps {
  open: boolean;
  language: SapiraLanguage;
  enabledMap: Record<string, boolean>;
  prismaticDockConfig?: PrismaticDockConfig;
  onChangePrismaticDock?: (next: PrismaticDockConfig) => void;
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

export function PluginManagerModal({
  open,
  language,
  enabledMap,
  prismaticDockConfig,
  onChangePrismaticDock,
  onTogglePlugin,
  onOpenBuiltinSource,
  onPlayUserPluginAudio,
  onApplyUserPluginTheme,
  onClose,
}: PluginManagerModalProps) {
  const [userPlugins, setUserPlugins] = useState<UserPluginManifest[]>([]);
  const [banner, setBanner] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [busyFeedUrl, setBusyFeedUrl] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<'all' | 'visualizer' | 'theme' | 'source' | 'user'>('all');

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
    void refreshUserPlugins();
  }, [open, refreshUserPlugins]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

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
                ro: 'Plugin invalid: ',
                en: 'Invalid plugin: ',
                it: 'Plugin non valido: ',
              });
      setBanner({ type: 'error', text: `${prefix}${res.reason || ''}` });
      return;
    }
    await refreshUserPlugins();
    setBanner({
      type: 'ok',
      text: `${tr(language, {
        ro: 'Plugin instalat și verificat',
        en: 'Plugin installed and verified',
        it: 'Plugin installato e verificato',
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
            ro: 'Plugin dezinstalat',
            en: 'Plugin uninstalled',
            it: 'Plugin disinstallato',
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
            ro: 'Feed-ul RSS din plugin nu a putut fi încărcat.',
            en: 'Could not load RSS feed from this plugin.',
            it: 'Impossibile caricare il feed RSS da questo plugin.',
          }),
        });
      } finally {
        setBusyFeedUrl(null);
      }
    },
    [language, onClose, onPlayUserPluginAudio]
  );

  if (!open) return null;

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

  return (
    <div className="modal-backdrop" onClick={onClose} onKeyDown={(e) => e.stopPropagation()}>
      <div
        className="plugins-modal-shell"
        role="dialog"
        aria-modal="true"
        aria-label="Sapira Plugins"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="plugins-modal-header">
          <div className="plugins-header-brand">
            <div className="plugins-header-icon">
              <Puzzle size={19} />
            </div>
            <div>
              <div className="plugins-header-title-row">
                <h2>{tr(language, { ro: 'Pluginuri Sapira', en: 'Sapira Plugins', it: 'Plugin Sapira' })}</h2>
                <span className="plugins-count-pill">
                  {activeCount} / {totalCount}{' '}
                  {tr(language, { ro: 'active', en: 'active', it: 'attivi' })}
                </span>
              </div>
              <p className="library-subtitle">
                {tr(language, {
                  ro: 'Extensii curate, izolate și verificate anti-piraterie',
                  en: 'Clean, sandboxed, copyright-verified extensions',
                  it: 'Estensioni pulite, isolate e verificate contro la pirateria',
                })}
              </p>
            </div>
          </div>

          <div className="plugins-header-actions">
            {window.sapira && (
              <>
                <button
                  type="button"
                  className="library-btn primary"
                  onClick={() => void handleInstallPlugin()}
                >
                  <Plus size={14} />
                  <span>
                    {tr(language, {
                      ro: 'Instalează (.json)',
                      en: 'Install (.json)',
                      it: 'Installa (.json)',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  className="library-btn"
                  onClick={() => void window.sapira?.exportPluginTemplate()}
                >
                  <Download size={13} />
                  <span>
                    {tr(language, {
                      ro: 'Șablon',
                      en: 'Template',
                      it: 'Modello',
                    })}
                  </span>
                </button>
              </>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </header>

        {/* Category Filter Tabs */}
        <div className="plugins-filter-bar" role="tablist">
          {(
            [
              ['all', tr(language, { ro: 'Toate', en: 'All', it: 'Tutti' })],
              ['visualizer', tr(language, { ro: 'Vizualizatoare & HUD', en: 'Visualizers & HUD', it: 'Visualizzatori & HUD' })],
              ['theme', tr(language, { ro: 'Teme, UI & Fonturi', en: 'Themes, UI & Fonts', it: 'Temi, UI & Font' })],
              ['source', tr(language, { ro: 'Surse & Studio', en: 'Sources & Studio', it: 'Fonti & Studio' })],
              ...(userPlugins.length > 0
                ? ([['user', tr(language, { ro: 'Comunitate', en: 'Community', it: 'Utente' })]] as const)
                : []),
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filterKind === key}
              className={`plugins-filter-pill ${filterKind === key ? 'is-active' : ''}`}
              onClick={() => setFilterKind(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Validation / Copyright Guard Feedback Banner */}
        {banner && (
          <div
            className={`plugins-banner ${banner.type === 'error' ? 'is-error' : 'is-ok'}`}
            role="status"
          >
            {banner.type === 'error' ? (
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            ) : (
              <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
            )}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="plugins-grid-scroll">
          {(filterKind === 'all' || filterKind === 'source') && (
            <section className="codec-panel-group">
              <div className="vrec-clips-title">
                {tr(language, { ro: 'Surse media', en: 'Media Sources', it: 'Sorgenti media' })}
              </div>
              <div className="plugin-feeds-list">
                {BUILTIN_SOURCE_PLUGINS
                  .filter((source) => !source.pluginId || enabledMap[source.pluginId] !== false)
                  .map((source) => (
                    <div className="plugin-feed-row" key={source.id}>
                      <div className="plugin-feed-meta">
                        <strong>{source.name[language]}</strong>
                        <span>{source.description[language]}</span>
                      </div>
                      <button
                        type="button"
                        className="library-btn primary"
                        onClick={() => {
                          onClose();
                          onOpenBuiltinSource(source.panel);
                        }}
                      >
                        <ExternalLink size={12} />
                        <span>{tr(language, { ro: 'Deschide', en: 'Open', it: 'Apri' })}</span>
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* Official Built-in Plugins */}
          {visibleBuiltIn.map(({ manifest, enabled }) => (
              <article key={manifest.id} className={`plugin-card ${enabled ? 'is-enabled' : ''}`}>
                <div className="plugin-card-head">
                  <div className="plugin-icon-box">
                    {manifest.kind === 'visualizer' ? (
                      <Gauge size={18} />
                    ) : manifest.kind === 'theme' ? (
                      <Palette size={18} />
                    ) : (
                      <BookOpen size={18} />
                    )}
                  </div>
                  <div className="plugin-head-meta">
                    <div className="plugin-title-row">
                      <strong>{manifest.name}</strong>
                      <span className="library-ext-tag">v{manifest.version}</span>
                    </div>
                    <div className="plugin-sub-badges">
                      <span className="library-status-pill">{manifest.license}</span>
                      {manifest.author.includes('Desktop') && (
                        <span className="plugin-desktop-pill">Desktop</span>
                      )}
                    </div>
                  </div>
                  <div className="plugin-actions">
                    <button
                      type="button"
                      className={`audiolab-power-btn ${enabled ? 'is-on' : ''}`}
                      onClick={() => onTogglePlugin(manifest.id)}
                    >
                      <span>
                        {enabled
                          ? tr(language, { ro: 'ACTIV', en: 'ON', it: 'ATTIVO' })
                          : tr(language, { ro: 'OPRIT', en: 'OFF', it: 'SPENTO' })}
                      </span>
                    </button>
                  </div>
                </div>

                <p className="plugin-desc">{manifest.description[language]}</p>

                {manifest.id === PLUGIN_ID_PRISMATIC_DOCK && enabled && prismaticDockConfig && onChangePrismaticDock && (
                  <div className="prismatic-picker">
                    <div className="prismatic-swatches">
                      {PRISMATIC_DOCK_PALETTES.map((pal) => (
                        <button
                          key={pal.id}
                          type="button"
                          className={`prismatic-swatch ${prismaticDockConfig.paletteId === pal.id ? 'is-active' : ''}`}
                          style={{ background: `linear-gradient(135deg, ${pal.c1}, ${pal.c2})` }}
                          title={pal.label}
                          onClick={() => onChangePrismaticDock({ ...prismaticDockConfig, paletteId: pal.id })}
                        />
                      ))}
                    </div>
                    <div className="prismatic-styles">
                      {(
                        [
                          ['capsule', 'Capsule Glow'],
                          ['blade', 'Blade Neon'],
                          ['retro', 'Retro Tape'],
                        ] as Array<[PrismaticDockStyle, string]>
                      ).map(([st, lbl]) => (
                        <button
                          key={st}
                          type="button"
                          className={`prismatic-style-pill ${prismaticDockConfig.style === st ? 'is-active' : ''}`}
                          onClick={() => onChangePrismaticDock({ ...prismaticDockConfig, style: st })}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="plugin-card-foot">
                  <div className="plugin-perms">
                    <ShieldCheck size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    {manifest.permissions.map((perm) => (
                      <span key={perm} className="plugin-perm-pill">
                        {describePermission(perm, language)}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
          ))}

          {/* User-Installed Verified Plugins */}
          {visibleUser.map((plugin) => {
            const enabled = enabledMap[plugin.id] !== false;
            return (
              <article key={plugin.id} className={`plugin-card ${enabled ? 'is-enabled' : ''}`}>
                <div className="plugin-card-top">
                  <div className="plugin-icon-box">
                    {plugin.kind === 'theme' ? <Palette size={19} /> : <Rss size={19} />}
                  </div>
                  <div className="plugin-info">
                    <div className="plugin-title-row">
                      <strong>{plugin.name}</strong>
                      <span className="library-ext-tag">v{plugin.version}</span>
                      <span className="library-status-pill">{plugin.license}</span>
                      <span className="library-status-pill active">
                        {tr(language, { ro: 'Comunitate', en: 'User Plugin', it: 'Utente' })}
                      </span>
                    </div>
                    {plugin.description && <p className="plugin-desc">{plugin.description}</p>}
                    <span className="library-meta">
                      {plugin.author} · {plugin.id}
                    </span>
                  </div>
                  <div className="plugin-actions">
                    {plugin.kind === 'theme' && enabled && (
                      <button
                        type="button"
                        className="library-btn primary"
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
                      className={`audiolab-power-btn ${enabled ? 'is-on' : ''}`}
                      onClick={() => onTogglePlugin(plugin.id)}
                    >
                      <span>
                        {enabled
                          ? tr(language, { ro: 'ACTIV', en: 'ENABLED', it: 'ATTIVO' })
                          : tr(language, { ro: 'OPRIT', en: 'OFF', it: 'SPENTO' })}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="library-icon-btn"
                      title={tr(language, { ro: 'Dezinstalează', en: 'Uninstall', it: 'Disinstalla' })}
                      onClick={() => void handleUninstallPlugin(plugin)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {plugin.kind === 'source' && enabled && plugin.feeds && plugin.feeds.length > 0 && (
                  <div className="plugin-feeds-list">
                    {plugin.feeds.map((feed) => (
                      <div key={feed.url} className="plugin-feed-row">
                        <div className="plugin-feed-meta">
                          <strong>{feed.title}</strong>
                          {feed.author && <span>{feed.author}</span>}
                        </div>
                        <button
                          type="button"
                          className="library-btn"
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
              </article>
            );
          })}
        </div>

        <div className="plugins-footer" style={{ justifyContent: 'space-between' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>
              {tr(language, {
                ro: 'Pluginuri declarative .json, fără cod executabil.',
                en: 'Declarative .json plugins, no arbitrary code execution.',
                it: 'Plugin dichiarativi .json, nessuna esecuzione di codice.',
              })}
            </span>
          </span>
          <a
            href={`https://sapiraplayer.com/${language}/guide/#plugins`}
            target="_blank"
            rel="noopener noreferrer"
            className="library-btn"
            style={{ textDecoration: 'none' }}
          >
            {tr(language, { ro: 'Ghid ↗', en: 'Guide ↗', it: 'Guida ↗' })}
          </a>
        </div>
      </div>
    </div>
  );
}
