import { Disc3, FilePlus2, FolderOpen, History, ListMusic, Radio } from 'lucide-react';
import type { RecentMediaEntry } from '../utils/recents';
import { STRINGS, tr, type SapiraLanguage } from '../utils/i18n';
import { PrismLogo } from './PrismLogo';
import { SapiraOwlMark } from './SapiraOwlMark';

export interface StoredRadioStation {
  name: string;
  url: string;
  artist?: string;
}

interface EmptyStageProps {
  language: SapiraLanguage;
  showTelemetry: boolean;
  recentItem?: RecentMediaEntry | null;
  lastStation?: StoredRadioStation | null;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenStream: () => void;
  onOpenLibrary: () => void;
  onResumeRecent?: (entry: RecentMediaEntry) => void;
  onPlayLastStation?: (station: StoredRadioStation) => void;
}

export function EmptyStage({
  language,
  showTelemetry,
  recentItem,
  lastStation,
  onOpenFiles,
  onOpenFolder,
  onOpenStream,
  onOpenLibrary,
  onResumeRecent,
  onPlayLastStation,
}: EmptyStageProps) {
  const t = STRINGS[language];

  return (
    <section className="empty-stage">
      {showTelemetry && <div className="hud-grid-bg" />}
      <div className="prism-aura" />
      <div className="sapira-owl-watermark" aria-hidden="true">
        <SapiraOwlMark size={280} animated={false} variant="watermark" />
      </div>

      {showTelemetry && (
        <>
          <div className="hud-corners" aria-hidden="true">
            <span className="hud-corner tl" />
            <span className="hud-corner tr" />
            <span className="hud-corner bl" />
            <span className="hud-corner br" />
          </div>
          <span className="hud-telemetry top-left">SAPIRA MEDIA PLAYER // PRISM ENGINE</span>
          <span className="hud-telemetry top-right">{t.telemetryRight}</span>
        </>
      )}

      <div className="editorial-scene">
        <div className="record-sleeve" onClick={onOpenFiles} role="presentation">
          <div className="record-platter">
            <div className="record-grooves" aria-hidden="true" />
            <div className="record-prism-center">
              <PrismLogo size={96} idle className="emblem-logo-float" />
            </div>
          </div>
        </div>

        <div className="scene-copy">
          <span className="scene-eyebrow sapira-owl-badge">
            <SapiraOwlMark size={21} animated />
            <span>SAPIRA · DESKTOP STUDIO</span>
          </span>
          <h1 className="editorial-title">
            {tr(language, {
              ro: 'Ce deschidem?',
              en: 'What shall we play?',
              it: 'Cosa apriamo?',
            })}
          </h1>
          <p className="editorial-subtitle">
            {tr(language, {
              ro: 'Alege muzică lossless, filme 4K, fotografii sau posturi de radio live — ori trage fișiere direct în fereastră.',
              en: 'Choose lossless music, 4K movies, photos, or live radio stations — or drop files anywhere in the window.',
              it: 'Scegli musica lossless, film 4K, foto o stazioni radio live — oppure trascina i file nella finestra.',
            })}
          </p>

          {(recentItem || lastStation) && (
            <div className="editorial-resume-row">
              {recentItem && onResumeRecent && (
                <button
                  type="button"
                  className="resume-chip"
                  onClick={() => onResumeRecent(recentItem)}
                  title={recentItem.path}
                >
                  <History size={13} />
                  <span>
                    {tr(language, { ro: 'Continuă:', en: 'Continue:', it: 'Riprendi:' })}{' '}
                    <strong>{recentItem.name}</strong>
                  </span>
                </button>
              )}
              {lastStation && onPlayLastStation && (
                <button
                  type="button"
                  className="resume-chip"
                  onClick={() => onPlayLastStation(lastStation)}
                >
                  <Disc3 size={13} />
                  <span>
                    {tr(language, { ro: 'Ultimul post:', en: 'Last station:', it: 'Ultima stazione:' })}{' '}
                    <strong>{lastStation.name}</strong>
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="editorial-actions">
            <button type="button" className="btn-bright" onClick={onOpenFiles}>
              <FilePlus2 size={16} />
              <span>
                {tr(language, { ro: 'Deschide fișier', en: 'Open file', it: 'Apri file' })}
              </span>
            </button>
            <button type="button" className="btn-ghost" onClick={onOpenFolder}>
              <FolderOpen size={16} />
              <span>{t.openFolder}</span>
            </button>
            <button type="button" className="btn-ghost" onClick={onOpenStream}>
              <Radio size={16} />
              <span>
                {tr(language, { ro: 'Radio & URL', en: 'Radio & URL', it: 'Radio e URL' })}
              </span>
            </button>
            <button type="button" className="btn-ghost" onClick={onOpenLibrary}>
              <ListMusic size={16} />
              <span>{t.playlists}</span>
            </button>
          </div>

          <div className="empty-hints">
            <span className="hint-item">
              <kbd>Space</kbd> {tr(language, { ro: 'Redă', en: 'Play', it: 'Riproduci' })}
            </span>
            <span className="hint-item">
              <kbd>⌘K</kbd> {t.commandPalette}
            </span>
            <span className="hint-item">
              <kbd>Q</kbd> {t.queue}
            </span>
            <span className="hint-item">
              <kbd>F</kbd> Fullscreen
            </span>
            <span className="hint-item">
              <kbd>?</kbd> {t.shortcuts}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
