import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  ExternalLink,
  Headphones,
  Puzzle,
  SlidersHorizontal,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { tr, type SapiraInterfaceMode, type SapiraLanguage } from '../utils/i18n';
import {
  CURRENT_FALLBACK_VERSION,
  getReleaseForVersion,
  loadWhatsNewAutoShow,
  markWhatsNewVersionSeen,
  saveWhatsNewAutoShow,
  type ReleaseHighlightItem,
} from '../utils/releaseNotes';

interface WhatsNewModalProps {
  open: boolean;
  version: string;
  language: SapiraLanguage;
  interfaceMode: SapiraInterfaceMode;
  showBass: boolean;
  onOpenUpdates?: () => void;
  onClose: () => void;
}

function renderHighlightIcon(icon: ReleaseHighlightItem['icon']) {
  switch (icon) {
    case 'stories':
      return <Headphones size={16} aria-hidden="true" />;
    case 'docs':
      return <BookOpen size={16} aria-hidden="true" />;
    case 'puzzle':
      return <Puzzle size={16} aria-hidden="true" />;
    case 'sliders':
      return <SlidersHorizontal size={16} aria-hidden="true" />;
    case 'tv':
      return <Tv size={16} aria-hidden="true" />;
    case 'sparkles':
    default:
      return <Sparkles size={16} aria-hidden="true" />;
  }
}

export function WhatsNewModal({
  open,
  version,
  language,
  interfaceMode,
  showBass,
  onOpenUpdates,
  onClose,
}: WhatsNewModalProps) {
  const [autoShow, setAutoShow] = useState<boolean>(() => loadWhatsNewAutoShow());

  useEffect(() => {
    if (!open) return;
    setAutoShow(loadWhatsNewAutoShow());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const cleanVersion = (version || CURRENT_FALLBACK_VERSION).trim().replace(/^v/i, '');
  const release = getReleaseForVersion(cleanVersion);

  const handleConfirm = () => {
    markWhatsNewVersionSeen(cleanVersion);
    onClose();
  };

  const handleToggleAutoShow = (checked: boolean) => {
    setAutoShow(checked);
    saveWhatsNewAutoShow(checked);
  };

  const getCategoryLabel = (category: ReleaseHighlightItem['category']) => {
    if (category === 'new') {
      return tr(language, { ro: 'Nou', en: 'New', it: 'Nuovo' });
    }
    if (category === 'improved') {
      return tr(language, { ro: 'Îmbunătățit', en: 'Improved', it: 'Migliorato' });
    }
    return tr(language, { ro: 'Reparat', en: 'Fixed', it: 'Corretto' });
  };

  return (
    <div
      className="rel-backdrop"
      data-interface-mode={interfaceMode}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rel-whatsnew-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="rel-panel">
        <header className="rel-head">
          <div className="rel-head-left">
            <img src="./sapira-prism.svg" alt="" className="rel-brand-mark" aria-hidden="true" />
            <div>
              <h2 id="rel-whatsnew-title" className="rel-title">
                {tr(language, { ro: 'Ce e nou', en: "What's New", it: 'Novità' })}
              </h2>
              <p className="rel-subtitle">
                {tr(language, {
                  ro: `Sapira Desktop · Versiunea instalată v${cleanVersion}`,
                  en: `Sapira Desktop · Installed version v${cleanVersion}`,
                  it: `Sapira Desktop · Versione installata v${cleanVersion}`,
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="rel-close"
            onClick={onClose}
            aria-label={tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
          >
            <X size={16} />
          </button>
        </header>

        <div className="rel-body">
          <div className="rel-new-layout">
            <div className="rel-main">
              <div className="rel-hero">
                <span className="rel-ver-tag">
                  v{cleanVersion}
                  {release?.edition ? ` · ${release.edition}` : ''}
                </span>
                <h3>
                  {release
                    ? release.headline[language]
                    : tr(language, {
                        ro: `Sapira Desktop v${cleanVersion}`,
                        en: `Sapira Desktop v${cleanVersion}`,
                        it: `Sapira Desktop v${cleanVersion}`,
                      })}
                </h3>
                <p>
                  {release
                    ? release.summary[language]
                    : tr(language, {
                        ro: 'Această ediție rulează versiunea curentă instalată pe sistemul tău.',
                        en: 'This edition is running the currently installed build on your system.',
                        it: 'Questa edizione esegue la versione corrente installata sul tuo sistema.',
                      })}
                </p>
              </div>

              {release && release.highlights.length > 0 ? (
                <div className="rel-list">
                  {release.highlights.map((item) => (
                    <article key={item.id} className="rel-item">
                      <div className="rel-item-icon">{renderHighlightIcon(item.icon)}</div>
                      <div>
                        <div className="rel-item-head">
                          <h4 className="rel-item-title">{item.title[language]}</h4>
                          <span className="rel-item-badge">{getCategoryLabel(item.category)}</span>
                        </div>
                        <p className="rel-item-desc">{item.description[language]}</p>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rel-status">
                  <div>
                    <strong>
                      {tr(language, {
                        ro: 'Notele detaliate sunt disponibile pe pagina de lansare.',
                        en: 'Detailed release notes are available on the release page.',
                        it: 'Le note di rilascio dettagliate sono disponibili sulla pagina di rilascio.',
                      })}
                    </strong>
                    <span>
                      {tr(language, {
                        ro: 'Nu există intrări locale suplimentare pentru această versiune.',
                        en: 'No additional local entries are bundled for this build.',
                        it: 'Non ci sono voci locali aggiuntive per questa build.',
                      })}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <aside className="rel-side" aria-label={tr(language, { ro: 'Detalii ediție', en: 'Edition details', it: 'Dettagli edizione' })}>
              <div className="rel-side-meta">
                <h4>{tr(language, { ro: 'Ediție curentă', en: 'Current edition', it: 'Edizione corrente' })}</h4>
                <div className="rel-meta-row">
                  <span>{tr(language, { ro: 'Versiune', en: 'Version', it: 'Versione' })}</span>
                  <strong>v{cleanVersion}</strong>
                </div>
                <div className="rel-meta-row">
                  <span>{tr(language, { ro: 'Canal', en: 'Channel', it: 'Canale' })}</span>
                  <strong>{release ? release.channel[language] : tr(language, { ro: 'Stabil', en: 'Stable', it: 'Stabile' })}</strong>
                </div>
                <div className="rel-meta-row">
                  <span>{tr(language, { ro: 'Interfață', en: 'Interface', it: 'Interfaccia' })}</span>
                  <strong>{interfaceMode === 'pure' ? 'Sapira Pure' : 'Sapira Classic'}</strong>
                </div>
              </div>

              <a
                href={release?.releasePageUrl ?? 'https://sapiraplayer.com/#download'}
                target="_blank"
                rel="noopener noreferrer"
                className="rel-btn"
                style={{ textDecoration: 'none', justifyContent: 'space-between' }}
              >
                <span>{tr(language, { ro: 'Pagina de lansări', en: 'Release page', it: 'Pagina rilasci' })}</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>

              {showBass && (
                <div className="rel-bass-wrap" aria-hidden="true">
                  <img
                    src="./welcome-assets/Bass-Welcome-small.webp"
                    alt=""
                    className="rel-bass"
                    width={168}
                    height={168}
                    decoding="async"
                  />
                </div>
              )}
            </aside>
          </div>
        </div>

        <footer className="rel-foot">
          <label className="rel-check">
            <input
              type="checkbox"
              checked={autoShow}
              onChange={(e) => handleToggleAutoShow(e.target.checked)}
            />
            <span>
              {tr(language, {
                ro: 'Afișează automat după actualizări',
                en: 'Show automatically after updates',
                it: 'Mostra automaticamente dopo gli aggiornamenti',
              })}
            </span>
          </label>

          <div className="rel-actions">
            {onOpenUpdates && (
              <button
                type="button"
                className="rel-btn"
                onClick={() => {
                  onClose();
                  onOpenUpdates();
                }}
              >
                <ArrowDownToLine size={14} aria-hidden="true" />
                <span>{tr(language, { ro: 'Actualizări', en: 'Updates', it: 'Aggiornamenti' })}</span>
              </button>
            )}
            <button type="button" className="rel-btn is-primary" onClick={handleConfirm}>
              {tr(language, { ro: 'Am înțeles', en: 'Got it', it: 'Ho capito' })}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
