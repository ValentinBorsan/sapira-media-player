import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  LayoutGrid,
  Mic,
  Radio,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import type { AudioMetadata, MediaTrack, ProbedAudioTrack } from '../types/media';
import type { DesktopAudioLabController } from '../utils/audioLab';
import { formatFileSize, formatTime } from '../utils/format';
import { tr, type SapiraInterfaceMode, type SapiraLanguage, type SapiraMotionLevel } from '../utils/i18n';
import type { ResonanceSceneId } from '../utils/settings';
import {
  getResonanceSceneLabel,
  getResonanceSceneMeta,
  RESONANCE_SCENES,
} from '../utils/resonanceRegistry';
import { loadAudiobookProgressMap } from '../utils/storiesStore';
import { ResonanceMotionStage, type ContextualArtworkMode } from './ResonanceMotionStage';

interface DesktopMusicStageProps {
  track: MediaTrack;
  metadata: AudioMetadata;
  audioProbe?: ProbedAudioTrack | null;
  isPlaying: boolean;
  progressRatio?: number;
  showAlbumCover?: boolean;
  analyser: AnalyserNode | null;
  audioLabController?: DesktopAudioLabController | null;
  language: SapiraLanguage;
  interfaceMode: SapiraInterfaceMode;
  sceneId: ResonanceSceneId;
  motionLevel: SapiraMotionLevel;
  onSelectScene: (scene: ResonanceSceneId) => void;
  onTogglePlay: () => void;
  onOpenAudioLab?: () => void;
  onCoverChange?: (coverUrl: string | null) => void;
}

function inferFormatLabel(track: MediaTrack, audioProbe?: ProbedAudioTrack | null): string | null {
  if (audioProbe?.codec) return audioProbe.codec.toUpperCase();
  const m = (track.path || track.name || '').match(/\.([a-z0-9]{2,5})(\?|$)/i);
  if (m) return m[1].toUpperCase();
  if (track.isRemote && !track.remoteSource) return 'RADIO';
  return null;
}

function inferContextMode(track: MediaTrack): ContextualArtworkMode {
  if (track.remoteSource === 'audiobook' || Boolean(track.remoteBookId)) return 'audiobook';
  if (track.remoteSource === 'podcast') {
    if (/librivox|archive\.org\/download/i.test(track.path || '')) return 'audiobook';
    return 'podcast';
  }
  if (/librivox|archive\.org\/download/i.test(track.path || '')) return 'audiobook';
  return 'music';
}

export const DesktopMusicStage = memo(function DesktopMusicStage({
  track,
  metadata,
  audioProbe = null,
  isPlaying,
  progressRatio = 0,
  showAlbumCover = true,
  analyser,
  audioLabController = null,
  language,
  interfaceMode,
  sceneId,
  motionLevel,
  onSelectScene,
  onTogglePlay,
  onOpenAudioLab,
  onCoverChange,
}: DesktopMusicStageProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDescExpanded(false);
  }, [track.id]);

  const contextMode = useMemo(() => inferContextMode(track), [track]);
  const coverUrl = metadata.coverDataUrl || track.remoteCoverUrl || null;
  const isSpoken = contextMode === 'podcast' || contextMode === 'audiobook';

  const publishedDateLabel = useMemo(() => {
    if (!track.remotePublishedAt) return null;
    try {
      const locale = language === 'ro' ? 'ro-RO' : language === 'it' ? 'it-IT' : 'en-US';
      return new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(track.remotePublishedAt));
    } catch {
      return null;
    }
  }, [track.remotePublishedAt, language]);

  const realBookProgressRatio = useMemo(() => {
    if (contextMode !== 'audiobook' || !track.remoteBookId || !track.remoteBookTotalDurationSec) {
      return null;
    }
    const rec = loadAudiobookProgressMap()[track.remoteBookId];
    if (!rec) return null;
    let listened = 0;
    for (const ch of Object.values(rec.chapters)) {
      listened += ch.completed ? ch.durationSec : Math.min(ch.durationSec || ch.positionSec, ch.positionSec);
    }
    if (track.remoteBookTotalDurationSec <= 0) return null;
    return Math.min(1, Math.max(0, listened / track.remoteBookTotalDurationSec));
  }, [contextMode, track.remoteBookId, track.remoteBookTotalDurationSec, progressRatio]);

  useEffect(() => {
    onCoverChange?.(coverUrl);
  }, [coverUrl, onCoverChange]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (e: PointerEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen]);

  const availableScenes = useMemo(
    () => RESONANCE_SCENES.filter((s) => s.id !== 'cover' || Boolean(coverUrl)),
    [coverUrl]
  );

  const activeSceneId: ResonanceSceneId =
    sceneId === 'cover' && !coverUrl ? 'resonance' : sceneId;
  const activeMeta = useMemo(() => getResonanceSceneMeta(activeSceneId), [activeSceneId]);

  const stepScene = (dir: -1 | 1) => {
    const idx = availableScenes.findIndex((s) => s.id === activeSceneId);
    const next = availableScenes[(idx + dir + availableScenes.length) % availableScenes.length];
    if (next) onSelectScene(next.id);
  };

  const displayTitle = metadata.title?.trim() || track.name.replace(/\.[^.]+$/, '');
  const rawArtist = metadata.artist?.trim() || null;
  const artist = rawArtist && language === 'ro'
    ? rawArtist
        .replace(/\bRadio Pubblica Nazionale\b/gi, 'Radio Public Național')
        .replace(/^Romania\b/i, 'România')
    : rawArtist;
  const albumLine = [metadata.album?.trim(), metadata.year ? `(${metadata.year})` : null]
    .filter(Boolean)
    .join(' ');
  const isLiveRadio = Boolean(track.isRemote) && !track.remoteSource;
  const formatBadge = inferFormatLabel(track, audioProbe);

  const statusText = isLiveRadio
    ? 'LIVE'
    : isPlaying
      ? tr(language, { ro: 'ÎN REDARE', en: 'PLAYING', it: 'IN RIPRODUZIONE' })
      : tr(language, { ro: 'PAUZĂ', en: 'PAUSED', it: 'IN PAUSA' });

  const techRows: Array<[string, string]> = [];
  if (formatBadge && formatBadge !== 'RADIO') {
    techRows.push([
      tr(language, { ro: 'Format', en: 'Format', it: 'Formato' }),
      formatBadge === 'FLAC' ? 'FLAC (Lossless)' : formatBadge,
    ]);
  }
  if (audioProbe?.bitDepth) {
    techRows.push([
      tr(language, { ro: 'Calitate', en: 'Bit depth', it: 'Profondità' }),
      `${audioProbe.bitDepth} ${tr(language, { ro: 'biți', en: 'bit', it: 'bit' })}`,
    ]);
  }
  if (audioProbe?.channels) {
    const ch =
      audioProbe.channels === 1
        ? 'Mono'
        : audioProbe.channels === 2
          ? 'Stereo'
          : `${audioProbe.channels} ch`;
    techRows.push([
      tr(language, { ro: 'Canale', en: 'Channels', it: 'Canali' }),
      ch,
    ]);
  }
  if (audioProbe?.sampleRate) {
    techRows.push([
      tr(language, { ro: 'Rată de eșantionare', en: 'Sample rate', it: 'Campionamento' }),
      `${(audioProbe.sampleRate / 1000).toFixed(1)} kHz`,
    ]);
  }
  if (track.size && track.size > 0) {
    techRows.push([
      tr(language, { ro: 'Dimensiune', en: 'File size', it: 'Dimensione' }),
      formatFileSize(track.size),
    ]);
  }

  return (
    <section className="resonance-stage" aria-label={displayTitle}>
      {/* Left column: Calibrated Motion Artwork + Discreet Selector */}
      <div className="resonance-left">
        <ResonanceMotionStage
          sceneId={activeSceneId}
          contextMode={contextMode}
          interfaceMode={interfaceMode}
          isPlaying={isPlaying}
          progressRatio={progressRatio}
          motionLevel={motionLevel}
          analyser={analyser}
          audioLabController={audioLabController}
          coverUrl={coverUrl}
          trackLabel={artist ? `${artist} · ${displayTitle}` : displayTitle}
          chapterKey={contextMode === 'audiobook' ? track.id : null}
          onTogglePlay={onTogglePlay}
        />

        {contextMode === 'music' && (
          <div className="resonance-selector-bar" ref={pickerRef}>
            <div className="resonance-stepper">
              <button
                type="button"
                className="resonance-step-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => stepScene(-1)}
                aria-label={tr(language, { ro: 'Scena anterioară', en: 'Previous scene', it: 'Scena precedente' })}
              >
                <ChevronLeft size={16} />
              </button>
              <span className="resonance-scene-name">
                {getResonanceSceneLabel(activeMeta, language)}
              </span>
              <button
                type="button"
                className="resonance-step-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => stepScene(1)}
                aria-label={tr(language, { ro: 'Scena următoare', en: 'Next scene', it: 'Scena successiva' })}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <button
              type="button"
              className="resonance-grid-btn"
              aria-expanded={pickerOpen}
              aria-label={tr(language, { ro: 'Alege scena', en: 'Choose scene', it: 'Scegli scena' })}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setPickerOpen((v) => !v)}
            >
              <LayoutGrid size={15} />
            </button>

            {pickerOpen && (
              <div className="resonance-picker-popover" role="dialog">
                <div className="resonance-picker-grid">
                  {availableScenes.map((scene) => (
                    <button
                      key={scene.id}
                      type="button"
                      className="resonance-picker-item"
                      aria-pressed={scene.id === activeSceneId}
                      onClick={() => {
                        onSelectScene(scene.id);
                        setPickerOpen(false);
                      }}
                    >
                      <img
                        className="resonance-picker-thumb"
                        src={scene.id === 'cover' && coverUrl ? coverUrl : scene.thumb}
                        alt=""
                      />
                      <span>{getResonanceSceneLabel(scene, language)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right column: Editorial Metadata & Direct Controls */}
      <div className="resonance-right">
        <div className="resonance-badges">
          <span className="resonance-status-pill">
            {isLiveRadio && <Radio size={12} />}
            {contextMode === 'podcast' && <Mic size={12} />}
            {contextMode === 'audiobook' && <BookOpen size={12} />}
            {statusText}
          </span>
          {contextMode === 'podcast' ? (
            <span className="resonance-format-pill">PODCAST</span>
          ) : contextMode === 'audiobook' ? (
            <span className="resonance-format-pill">
              {tr(language, { ro: 'CARTE AUDIO', en: 'AUDIOBOOK', it: 'AUDIOLIBRO' })}
            </span>
          ) : (
            formatBadge && <span className="resonance-format-pill">{formatBadge}</span>
          )}
          {contextMode === 'audiobook' &&
            track.remoteChapterIndex !== undefined &&
            track.remoteChapterCount !== undefined &&
            track.remoteChapterCount > 0 && (
              <span className="resonance-format-pill">
                {tr(language, { ro: 'Cap.', en: 'Ch.', it: 'Cap.' })}{' '}
                {track.remoteChapterIndex + 1} / {track.remoteChapterCount}
              </span>
            )}
        </div>

        <h1 className="resonance-title" title={displayTitle}>
          {displayTitle}
        </h1>

        {(artist || albumLine || track.remoteShowTitle || track.remoteNarrator || publishedDateLabel || (showAlbumCover && coverUrl && activeSceneId !== 'cover')) && (
          <div className="resonance-meta-block">
            {showAlbumCover && coverUrl && activeSceneId !== 'cover' && (
              <img className="resonance-meta-cover" src={coverUrl} alt="" />
            )}
            <div className="resonance-meta-lines">
              {track.remoteShowTitle && (
                <div className="resonance-meta-line">
                  {contextMode === 'audiobook' ? <BookOpen size={15} /> : <Mic size={15} />}
                  <span>{track.remoteShowTitle}</span>
                </div>
              )}
              {artist && (
                <div className="resonance-meta-line">
                  <User size={15} />
                  <span>{artist}</span>
                </div>
              )}
              {track.remoteNarrator && (
                <div className="resonance-meta-line">
                  <Mic size={14} />
                  <span>
                    {tr(language, { ro: 'Narator:', en: 'Narrator:', it: 'Narratore:' })}{' '}
                    {track.remoteNarrator}
                  </span>
                </div>
              )}
              {!isSpoken && albumLine && (
                <div className="resonance-meta-line">
                  <Disc3 size={15} />
                  <span>{albumLine}</span>
                </div>
              )}
              {(publishedDateLabel || (isSpoken && track.remoteDuration && track.remoteDuration > 0)) && (
                <div className="resonance-meta-line stories-meta-sub">
                  {publishedDateLabel && (
                    <span className="stories-meta-chip">
                      <Calendar size={13} /> {publishedDateLabel}
                    </span>
                  )}
                  {isSpoken && track.remoteDuration && track.remoteDuration > 0 && (
                    <span className="stories-meta-chip">
                      <Clock size={13} /> {formatTime(track.remoteDuration)}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {contextMode === 'audiobook' && realBookProgressRatio !== null && (
          <div className="stories-book-progress">
            <div className="stories-book-progress-meta">
              <span>{tr(language, { ro: 'Progres carte', en: 'Book progress', it: 'Avanzamento libro' })}</span>
              <span>{Math.round(realBookProgressRatio * 100)}%</span>
            </div>
            <div className="stories-book-progress-track">
              <div
                className="stories-book-progress-fill"
                style={{ width: `${Math.round(realBookProgressRatio * 100)}%` }}
              />
            </div>
          </div>
        )}

        {isSpoken && track.remoteDescription && (
          <div className="stories-desc-box">
            <button
              type="button"
              className="stories-desc-toggle"
              aria-expanded={descExpanded}
              onClick={() => setDescExpanded((v) => !v)}
            >
              <span>{tr(language, { ro: 'Descriere', en: 'Description', it: 'Descrizione' })}</span>
              <ChevronDown size={14} className={descExpanded ? 'is-open' : ''} />
            </button>
            {descExpanded && <p className="stories-desc-text">{track.remoteDescription}</p>}
          </div>
        )}

        <div className="resonance-divider" />

        <div className="resonance-actions">
          {onOpenAudioLab && (
            <button
              type="button"
              className="resonance-action-btn is-primary-outline"
              onClick={onOpenAudioLab}
            >
              <SlidersHorizontal size={15} />
              <span>Audio Lab</span>
            </button>
          )}
        </div>

        {techRows.length > 0 && (
          <div className="resonance-tech-grid">
            {techRows.map(([k, v]) => (
              <div key={k} style={{ display: 'contents' }}>
                <span className="resonance-tech-key">{k}</span>
                <span className="resonance-tech-val">{v}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
});
