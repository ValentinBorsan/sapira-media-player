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
  PLUGIN_ID_LIBRIVOX,
} from '../utils/plugins';
import { fetchAndParsePodcastFeed } from '../utils/podcasts';

interface PluginManagerModalProps {
  open: boolean;
  language: SapiraLanguage;
  enabledMap: Record<string, boolean>;
  onTogglePlugin: (pluginId: string) => void;
  onOpenLibriVox: () => void;
  onPlayUserPluginAudio: (payload: {
    url: string;
    title: string;
    artist?: string;
    duration?: number;
  }) => void;
  onApplyUserPluginTheme: (plugin: UserPluginManifest) => void;
  onClose: () => void;
}

export function PluginManagerModal({
  open,
  language,
  enabledMap,
  onTogglePlugin,
  onOpenLibriVox,
  onPlayUserPluginAudio,
  onApplyUserPluginTheme,
  onClose,
}: PluginManagerModalProps) {
  const [userPlugins, setUserPlugins] = useState<UserPluginManifest[]>([]);
  const [banner, setBanner] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [busyFeedUrl, setBusyFeedUrl] = useState<string | null>(null);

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
      if (item.kind === 'stream') {
        onPlayUserPluginAudio({
          url: item.url,
          title: item.title,
          artist: item.author || plugin.name,
        });
        onClose();
        return;
      }
      setBusyFeedUrl(item.url);
      setBanner(null);
      try {
        const parsed = await fetchAndParsePodcastFeed(item.url, {
          title: item.title,
          author: item.author || plugin.name,
        });
        const first = parsed.episodes[0];
        if (!first) {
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
        onPlayUserPluginAudio({
          url: first.audioUrl,
          title: first.title,
          artist: parsed.show.title || item.title,
          duration: first.durationSec > 0 ? first.durationSec : undefined,
        });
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

  return (
    <div className="modal-backdrop" onClick={onClose} onKeyDown={(e) => e.stopPropagation()}>
      <div
        className="modal-panel plugins-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Sapira Plugins"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Puzzle size={18} style={{ color: 'var(--accent)' }} />
            <div>
              <h2 style={{ margin: 0 }}>
                {tr(language, { ro: 'Pluginuri Sapira', en: 'Sapira Plugins', it: 'Plugin Sapira' })}
              </h2>
              <p className="library-subtitle">
                {tr(language, {
                  ro: 'Extensii curate, izolate și verificate anti-piraterie',
                  en: 'Clean, sandboxed, copyright-verified extensions',
                  it: 'Estensioni pulite, isolate e verificate contro la pirateria',
                })}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {/* User Plugin Install Toolbar */}
        {window.sapira && (
          <div className="plugins-toolbar">
            <button
              type="button"
              className="library-btn primary"
              onClick={() => void handleInstallPlugin()}
            >
              <Plus size={14} />
              <span>
                {tr(language, {
                  ro: 'Instalează plugin (.json)',
                  en: 'Install plugin (.json)',
                  it: 'Installa plugin (.json)',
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
                  ro: 'Descarcă șablon',
                  en: 'Download template',
                  it: 'Scarica modello',
                })}
              </span>
            </button>
          </div>
        )}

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

        <div className="plugins-list">
          {/* Official Built-in Plugins */}
          {builtInEntries.map(({ manifest, enabled }) => (
            <article key={manifest.id} className={`plugin-card ${enabled ? 'is-enabled' : ''}`}>
              <div className="plugin-card-top">
                <div className="plugin-icon-box">
                  {manifest.kind === 'visualizer' ? (
                    <Gauge size={19} />
                  ) : manifest.kind === 'theme' ? (
                    <Palette size={19} />
                  ) : (
                    <BookOpen size={19} />
                  )}
                </div>
                <div className="plugin-info">
                  <div className="plugin-title-row">
                    <strong>{manifest.name}</strong>
                    <span className="library-ext-tag">v{manifest.version}</span>
                    <span className="library-status-pill">{manifest.license}</span>
                  </div>
                  <p className="plugin-desc">{manifest.description[language]}</p>
                  <div className="plugin-perms">
                    <ShieldCheck size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    {manifest.permissions.map((perm) => (
                      <span key={perm} className="plugin-perm-pill">
                        {describePermission(perm, language)}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="plugin-actions">
                  {manifest.id === PLUGIN_ID_LIBRIVOX && enabled && (
                    <button
                      type="button"
                      className="library-btn primary"
                      onClick={() => {
                        onClose();
                        onOpenLibriVox();
                      }}
                    >
                      <ExternalLink size={13} />
                      <span>{tr(language, { ro: 'Deschide', en: 'Open', it: 'Apri' })}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={`audiolab-power-btn ${enabled ? 'is-on' : ''}`}
                    onClick={() => onTogglePlugin(manifest.id)}
                  >
                    <span>
                      {enabled
                        ? tr(language, { ro: 'ACTIV', en: 'ENABLED', it: 'ATTIVO' })
                        : tr(language, { ro: 'OPRIT', en: 'OFF', it: 'SPENTO' })}
                    </span>
                  </button>
                </div>
              </div>
            </article>
          ))}

          {/* User-Installed Verified Plugins */}
          {userPlugins.map((plugin) => {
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

        <div className="plugins-footer">
          <ShieldCheck size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span>
            {tr(language, {
              ro: 'Toate pluginurile sunt declarative (fără execuție de cod arbitrar) și blocate automat dacă încalcă drepturile de autor, DRM sau politica anti-piraterie.',
              en: 'All plugins are declarative (no arbitrary code execution) and automatically blocked if they violate copyright, DRM, or anti-piracy policy.',
              it: 'Tutti i plugin sono dichiarativi (nessuna esecuzione di codice) e bloccati automaticamente in caso di violazione del copyright o DRM.',
            })}
          </span>
        </div>
      </div>
    </div>
  );
}
