import { useEffect, useState } from 'react';
import { Bookmark, ExternalLink, Play, ShieldCheck, Trash2, Youtube, X } from 'lucide-react';
import { tr, type SapiraLanguage } from '../utils/i18n';

interface YouTubePreset {
  id: string;
  label: string;
  badge: string;
  embedUrl: string;
  watchUrl: string;
}

const SAVED_KEY = 'sapira.youtube.saved.v1';

function loadSavedStreams(): YouTubePreset[] {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (x): x is YouTubePreset =>
            x && typeof x.id === 'string' && typeof x.label === 'string' && typeof x.embedUrl === 'string'
        )
      : [];
  } catch {
    return [];
  }
}

function saveSavedStreams(items: YouTubePreset[]): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // ignore
  }
}

export function parseYouTubeInput(raw: string): { embedUrl: string; watchUrl: string; label: string } | null {
  const input = raw.trim();
  if (!input) return null;

  // Direct Channel ID (UC...)
  if (/^UC[a-zA-Z0-9_-]{22}$/.test(input)) {
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/live_stream?channel=${input}&autoplay=1&rel=0`,
      watchUrl: `https://www.youtube.com/channel/${input}/live`,
      label: `YouTube Live (${input.slice(0, 10)}…)`,
    };
  }

  // Direct 11-char video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/${input}?autoplay=1&rel=0`,
      watchUrl: `https://www.youtube.com/watch?v=${input}`,
      label: `YouTube (${input})`,
    };
  }

  try {
    const url = new URL(input.startsWith('http') ? input : `https://${input}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (!['youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
      return null;
    }

    let videoId: string | null = null;
    let channelId: string | null = null;

    if (host === 'youtu.be') {
      videoId = url.pathname.slice(1).split('/')[0] || null;
    } else {
      const vParam = url.searchParams.get('v');
      if (vParam) videoId = vParam;
      const parts = url.pathname.split('/').filter(Boolean);
      if (!videoId && (parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'shorts') && parts[1]) {
        videoId = parts[1];
      }
      if (parts[0] === 'channel' && parts[1] && /^UC[a-zA-Z0-9_-]{22}$/.test(parts[1])) {
        channelId = parts[1];
      }
      const chParam = url.searchParams.get('channel');
      if (chParam && /^UC[a-zA-Z0-9_-]{22}$/.test(chParam)) {
        channelId = chParam;
      }
    }

    if (channelId) {
      return {
        embedUrl: `https://www.youtube-nocookie.com/embed/live_stream?channel=${channelId}&autoplay=1&rel=0`,
        watchUrl: `https://www.youtube.com/channel/${channelId}/live`,
        label: `YouTube Live (${channelId.slice(0, 10)}…)`,
      };
    }

    if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return {
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`,
        watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
        label: `YouTube (${videoId})`,
      };
    }
  } catch {
    return null;
  }
  return null;
}

interface YouTubeStreamModalProps {
  open: boolean;
  language: SapiraLanguage;
  onPauseMainPlayer?: () => void;
  onClose: () => void;
}

export function YouTubeStreamModal({
  open,
  language,
  onPauseMainPlayer,
  onClose,
}: YouTubeStreamModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [active, setActive] = useState<YouTubePreset | null>(null);
  const [saved, setSaved] = useState<YouTubePreset[]>(() => loadSavedStreams());
  const [error, setError] = useState<string | null>(null);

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

  const playPreset = (preset: YouTubePreset) => {
    setError(null);
    onPauseMainPlayer?.();
    setActive(preset);
  };

  const handleLoadUrl = (saveToBookmarks: boolean) => {
    const parsed = parseYouTubeInput(urlInput);
    if (!parsed) {
      setError(
        tr(language, {
          ro: 'Link YouTube invalid. Folosește un URL youtube.com/watch?v=..., youtu.be/..., youtube.com/live/... sau un Channel ID (UC...).',
          en: 'Invalid YouTube link. Use youtube.com/watch?v=..., youtu.be/..., youtube.com/live/... or a Channel ID (UC...).',
          it: 'Link YouTube non valido. Usa youtube.com/watch?v=..., youtu.be/..., youtube.com/live/... o un Channel ID (UC...).',
        })
      );
      return;
    }
    setError(null);
    const preset: YouTubePreset = {
      id: `yt_custom_${Date.now()}`,
      label: titleInput.trim() || parsed.label,
      badge: 'YT',
      embedUrl: parsed.embedUrl,
      watchUrl: parsed.watchUrl,
    };
    if (saveToBookmarks) {
      setSaved((prev) => {
        const next = [preset, ...prev.filter((x) => x.embedUrl !== preset.embedUrl)];
        saveSavedStreams(next);
        return next;
      });
    }
    onPauseMainPlayer?.();
    setActive(preset);
  };

  const removeSaved = (id: string) => {
    setSaved((prev) => {
      const next = prev.filter((x) => x.id !== id);
      saveSavedStreams(next);
      return next;
    });
  };

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} onKeyDown={(e) => e.stopPropagation()}>
      <div
        className="plugins-modal-shell yt-modal-shell"
        role="dialog"
        aria-modal="true"
        aria-label="YouTube Live & Stream Studio"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="plugins-modal-header">
          <div className="plugins-header-brand">
            <div className="plugins-header-icon">
              <Youtube size={19} />
            </div>
            <div>
              <div className="plugins-header-title-row">
                <h2>YouTube Stream Studio</h2>
                <span className="plugins-count-pill">OFFICIAL EMBED</span>
              </div>
              <p className="library-subtitle">
                {tr(language, {
                  ro: 'Redare oficială privacy-enhanced (youtube-nocookie.com) pentru stream-uri live și clipuri YouTube',
                  en: 'Official privacy-enhanced embed player (youtube-nocookie.com) for YouTube live streams & videos',
                  it: 'Player ufficiale privacy-enhanced (youtube-nocookie.com) per dirette e video YouTube',
                })}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </header>

        <div className="yt-body">
          <form
            className="yt-url-bar"
            onSubmit={(e) => {
              e.preventDefault();
              handleLoadUrl(false);
            }}
          >
            <input
              type="text"
              className="yt-input"
              placeholder={tr(language, {
                ro: 'Lipește URL YouTube (watch, live, youtu.be) sau Channel ID (UC…)',
                en: 'Paste YouTube URL (watch, live, youtu.be) or Channel ID (UC…)',
                it: 'Incolla URL YouTube (watch, live, youtu.be) o Channel ID (UC…)',
              })}
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
            />
            <input
              type="text"
              className="yt-input yt-input-title"
              placeholder={tr(language, { ro: 'Etichetă (opțional)', en: 'Label (optional)', it: 'Etichetta (opz.)' })}
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
            />
            <button type="submit" className="library-btn primary">
              <Play size={13} />
              <span>{tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}</span>
            </button>
            <button
              type="button"
              className="library-btn"
              onClick={() => handleLoadUrl(true)}
              title={tr(language, { ro: 'Salvează și redă', en: 'Save & play', it: 'Salva e riproduci' })}
            >
              <Bookmark size={13} />
            </button>
          </form>

          {error && <div className="vrec-error">{error}</div>}

          {active && (
            <div className="yt-stage-wrap">
              <iframe
                key={active.embedUrl}
                src={active.embedUrl}
                title={active.label}
                className="yt-iframe"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
              <div className="yt-stage-foot">
                <strong>{active.label}</strong>
                <a href={active.watchUrl} target="_blank" rel="noopener noreferrer" className="library-btn">
                  <ExternalLink size={12} />
                  <span>YouTube</span>
                </a>
              </div>
            </div>
          )}

          {saved.length > 0 ? (
            <div className="yt-section">
              <div className="vrec-clips-title">
                {tr(language, { ro: 'Stream-uri salvate', en: 'Saved streams', it: 'Stream salvati' })}
              </div>
              <div className="yt-presets-grid">
                {saved.map((item) => (
                  <div
                    key={item.id}
                    className={`yt-preset-card ${active?.embedUrl === item.embedUrl ? 'is-active' : ''}`}
                  >
                    <button type="button" className="yt-preset-main" onClick={() => playPreset(item)}>
                      <span className="tv-country-badge">{item.badge}</span>
                      <span className="yt-preset-label">{item.label}</span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => removeSaved(item.id)}
                      aria-label="Delete"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : !active ? (
            <div className="vrec-preview-placeholder" style={{ position: 'relative', padding: '32px 16px' }}>
              <Youtube size={26} />
              <span>
                {tr(language, {
                  ro: 'Lipește un link YouTube mai sus pentru redare sau salvează-l în lista ta.',
                  en: 'Paste any YouTube link above to play or bookmark it in your list.',
                  it: 'Incolla un link YouTube qui sopra per riprodurlo o salvarlo nei preferiti.',
                })}
              </span>
            </div>
          ) : null}
        </div>

        <footer className="plugins-footer">
          <ShieldCheck size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span>
            {tr(language, {
              ro: 'Folosește exclusiv player-ul oficial YouTube Embed (youtube-nocookie.com), fără extragere de stream-uri și 100% conform termenilor YouTube.',
              en: 'Uses exclusively the official YouTube Embed player (youtube-nocookie.com), with no stream extraction and 100% compliant with YouTube Terms.',
              it: 'Utilizza esclusivamente il player ufficiale YouTube Embed (youtube-nocookie.com), senza estrazione di flussi e 100% conforme ai termini YouTube.',
            })}
          </span>
        </footer>
      </div>
    </div>
  );
}
