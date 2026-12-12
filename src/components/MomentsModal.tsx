import { useMemo, useState } from 'react';
import { Bookmark, Clock, Download, Play, Repeat, Scissors, Search, Trash2, X } from 'lucide-react';
import type { AbLoopState, MediaTrack, SubtitleCue } from '../types/media';
import { exportAudioSegmentToWav, type SavedAbClip } from '../utils/bookmarksAndClips';
import { formatTime } from '../utils/format';
import { tr, type SapiraLanguage } from '../utils/i18n';
import type { TimelineBookmark } from './PlayerControls';

interface MomentsModalProps {
  open: boolean;
  initialTab?: 'jump' | 'bookmarks' | 'clips';
  language: SapiraLanguage;
  track: MediaTrack | null;
  currentTime: number;
  duration: number;
  abLoop: AbLoopState;
  subtitleCues: SubtitleCue[];
  subtitleOffset: number;
  bookmarks: TimelineBookmark[];
  savedClips: SavedAbClip[];
  onClose: () => void;
  onJumpTo: (seconds: number) => void;
  onLoopCue: (start: number, end: number) => void;
  onAddBookmark: (label?: string) => void;
  onRemoveBookmark: (time: number) => void;
  onSaveCurrentClip: (name: string) => void;
  onPlaySavedClip: (clip: SavedAbClip) => void;
  onRemoveSavedClip: (clipId: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

function parseJumpTimeInput(raw: string, currentTime: number): number | null {
  const q = raw.trim().replace(/^−/, '-');
  if (!q) return null;
  if (/^[+-]\d+(\.\d+)?$/.test(q)) {
    return currentTime + Number(q);
  }
  if (/^\d+(?::[0-5]\d){0,2}$/.test(q)) {
    return q.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
  }
  return null;
}

export function MomentsModal({
  open,
  initialTab = 'jump',
  language,
  track,
  currentTime,
  duration,
  abLoop,
  subtitleCues,
  subtitleOffset,
  bookmarks,
  savedClips,
  onClose,
  onJumpTo,
  onLoopCue,
  onAddBookmark,
  onRemoveBookmark,
  onSaveCurrentClip,
  onPlaySavedClip,
  onRemoveSavedClip,
  onNotify,
}: MomentsModalProps) {
  const [tab, setTab] = useState<'jump' | 'bookmarks' | 'clips'>(initialTab);
  const [query, setQuery] = useState('');
  const [bookmarkNote, setBookmarkNote] = useState('');
  const [clipName, setClipName] = useState('');
  const [exportingClip, setExportingClip] = useState(false);

  const parsedJumpSec = useMemo(() => parseJumpTimeInput(query, currentTime), [query, currentTime]);

  const matchingCues = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || parsedJumpSec !== null || subtitleCues.length === 0) return [];
    const words = q.split(/\s+/).filter(Boolean);
    return subtitleCues
      .filter((c) => words.every((w) => c.text.toLowerCase().includes(w)))
      .slice(0, 30);
  }, [query, parsedJumpSec, subtitleCues]);

  if (!open) return null;

  const canExportWav = Boolean(
    track && !track.isRemote && abLoop.a !== null && abLoop.b !== null && abLoop.b > abLoop.a
  );

  const handleExportWav = async () => {
    if (!track || abLoop.a === null || abLoop.b === null || exportingClip) return;
    setExportingClip(true);
    const ok = await exportAudioSegmentToWav(track.url, abLoop.a, abLoop.b, clipName || track.name);
    setExportingClip(false);
    if (ok) {
      onNotify(
        tr(language, {
          ro: `Clip WAV exportat (${Math.round(abLoop.b - abLoop.a)}s)`,
          en: `Exported WAV clip (${Math.round(abLoop.b - abLoop.a)}s)`,
          it: `Clip WAV esportata (${Math.round(abLoop.b - abLoop.a)}s)`,
        })
      );
    } else {
      onNotify(
        tr(language, {
          ro: 'Exportul WAV nu a reușit pentru această sursă.',
          en: 'Could not export WAV clip for this source.',
          it: 'Impossibile esportare la clip WAV per questa sorgente.',
        }),
        true
      );
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="settings-modal"
        style={{ width: 'min(580px, 100%)', maxHeight: 'min(84vh, 680px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shortcuts-header">
          <div className="drawer-tabs">
            <button
              type="button"
              className={`drawer-tab ${tab === 'jump' ? 'active' : ''}`}
              onClick={() => setTab('jump')}
            >
              <Clock size={13} />
              {tr(language, { ro: 'Salt / Replică', en: 'Jump / Line', it: 'Salta / Battuta' })}
            </button>
            <button
              type="button"
              className={`drawer-tab ${tab === 'bookmarks' ? 'active' : ''}`}
              onClick={() => setTab('bookmarks')}
            >
              <Bookmark size={13} />
              {tr(language, { ro: 'Semne', en: 'Bookmarks', it: 'Segnalibri' })}
              <span className="drawer-count">{bookmarks.length}</span>
            </button>
            <button
              type="button"
              className={`drawer-tab ${tab === 'clips' ? 'active' : ''}`}
              onClick={() => setTab('clips')}
            >
              <Scissors size={13} />
              {tr(language, { ro: 'Fragmente A–B', en: 'A–B Clips', it: 'Clip A–B' })}
              <span className="drawer-count">{savedClips.length}</span>
            </button>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {tab === 'jump' && (
          <div className="settings-body" style={{ gap: 12 }}>
            <div className="search-input-wrap">
              <Search size={14} className="search-icon" />
              <input
                type="text"
                className="drawer-input search"
                placeholder={tr(language, {
                  ro: 'Introdu timp (ex: 12:30, +30, -15) sau caută o replică din subtitrare…',
                  en: 'Enter time (e.g. 12:30, +30, -15) or search subtitle dialogue…',
                  it: 'Inserisci tempo (es. 12:30, +30, -15) o cerca nei sottotitoli…',
                })}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && parsedJumpSec !== null && duration > 0) {
                    onJumpTo(Math.max(0, Math.min(duration, parsedJumpSec)));
                    onClose();
                  }
                }}
                autoFocus
              />
            </div>

            {parsedJumpSec !== null && duration > 0 && (
              <button
                type="button"
                className="btn-bright"
                style={{ alignSelf: 'flex-start', height: 38 }}
                onClick={() => {
                  onJumpTo(Math.max(0, Math.min(duration, parsedJumpSec)));
                  onClose();
                }}
              >
                <Play size={14} fill="currentColor" />
                <span>
                  {tr(language, { ro: 'Mergi la', en: 'Jump to', it: 'Vai a' })}{' '}
                  {formatTime(Math.max(0, Math.min(duration, parsedJumpSec)))}
                </span>
              </button>
            )}

            {query.trim() && parsedJumpSec === null && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {matchingCues.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
                    {subtitleCues.length === 0
                      ? tr(language, {
                          ro: 'Nicio subtitrare încărcată pentru căutare în dialoguri.',
                          en: 'No subtitles loaded for dialogue search.',
                          it: 'Nessun sottotitolo caricato per la ricerca nei dialoghi.',
                        })
                      : tr(language, {
                          ro: 'Nicio replică găsită.',
                          en: 'No matching dialogue found.',
                          it: 'Nessuna battuta trovata.',
                        })}
                  </p>
                ) : (
                  matchingCues.map((cue, idx) => {
                    const start = Math.max(0, cue.start + subtitleOffset);
                    const end = Math.max(start + 0.5, cue.end + subtitleOffset);
                    return (
                      <div key={`${idx}-${cue.start}`} className="playlist-card" style={{ padding: '8px 11px' }}>
                        <div
                          className="playlist-card-info"
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            onJumpTo(start);
                            onClose();
                          }}
                        >
                          <span className="queue-item-meta" style={{ color: 'var(--accent)' }}>
                            {formatTime(start)}
                          </span>
                          <span className="queue-item-name" style={{ whiteSpace: 'normal' }}>
                            {cue.text}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="drawer-chip-btn"
                          onClick={() => {
                            onLoopCue(start, end);
                            onClose();
                          }}
                          title={tr(language, {
                            ro: 'Repetă replica în buclă A–B',
                            en: 'Loop this line (A–B)',
                            it: 'Ripeti la battuta (A–B)',
                          })}
                        >
                          <Repeat size={12} />
                          {tr(language, { ro: 'Repetă', en: 'Loop', it: 'Ripeti' })}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'bookmarks' && (
          <div className="settings-body" style={{ gap: 12 }}>
            {track && duration > 0 && (
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  className="drawer-input"
                  placeholder={tr(language, {
                    ro: `Notă opțională la ${formatTime(currentTime)}…`,
                    en: `Optional note at ${formatTime(currentTime)}…`,
                    it: `Nota opzionale a ${formatTime(currentTime)}…`,
                  })}
                  value={bookmarkNote}
                  onChange={(e) => setBookmarkNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onAddBookmark(bookmarkNote.trim() || undefined);
                      setBookmarkNote('');
                    }
                  }}
                />
                <button
                  type="button"
                  className="drawer-chip-btn accent"
                  onClick={() => {
                    onAddBookmark(bookmarkNote.trim() || undefined);
                    setBookmarkNote('');
                  }}
                >
                  + {formatTime(currentTime)}
                </button>
              </div>
            )}

            {bookmarks.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
                {tr(language, {
                  ro: 'Niciun semn salvat pentru acest fișier. Apasă tasta K în timpul redării.',
                  en: 'No bookmarks for this file yet. Press K while playing.',
                  it: 'Nessun segnalibro per questo file. Premi K durante la riproduzione.',
                })}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {bookmarks.map((bm) => (
                  <div key={bm.time} className="playlist-card" style={{ padding: '8px 11px' }}>
                    <div
                      className="playlist-card-info"
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        onJumpTo(bm.time);
                        onClose();
                      }}
                    >
                      <span className="queue-item-name">
                        <strong style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
                          {formatTime(bm.time)}
                        </strong>
                        {bm.label ? ` · ${bm.label}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="queue-mini-btn danger"
                      onClick={() => onRemoveBookmark(bm.time)}
                      aria-label="Delete bookmark"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'clips' && (
          <div className="settings-body" style={{ gap: 12 }}>
            {track && abLoop.a !== null && abLoop.b !== null && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border-2)',
                }}
              >
                <span style={{ fontSize: 12, color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
                  A–B: {formatTime(abLoop.a)} – {formatTime(abLoop.b)} (
                  {Math.max(1, Math.round(abLoop.b - abLoop.a))}s)
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="drawer-input"
                    style={{ flex: 1, minWidth: 160 }}
                    placeholder={tr(language, {
                      ro: 'Nume fragment…',
                      en: 'Segment name…',
                      it: 'Nome frammento…',
                    })}
                    value={clipName}
                    onChange={(e) => setClipName(e.target.value)}
                  />
                  <button
                    type="button"
                    className="drawer-chip-btn accent"
                    onClick={() => {
                      onSaveCurrentClip(
                        clipName.trim() || `${formatTime(abLoop.a!)}–${formatTime(abLoop.b!)}`
                      );
                      setClipName('');
                    }}
                  >
                    {tr(language, { ro: 'Salvează', en: 'Save clip', it: 'Salva' })}
                  </button>
                  {canExportWav && (
                    <button
                      type="button"
                      className="drawer-chip-btn"
                      onClick={handleExportWav}
                      disabled={exportingClip}
                    >
                      <Download size={13} />
                      {exportingClip ? 'WAV…' : 'Export WAV'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {savedClips.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
                {tr(language, {
                  ro: 'Niciun fragment A–B salvat încă. Setează A și B (tasta B) pentru a salva sau exporta un clip.',
                  en: 'No saved A–B segments yet. Mark A and B (press B) to save or export a clip.',
                  it: 'Nessun frammento A–B salvato. Imposta A e B (tasto B) per salvare o esportare una clip.',
                })}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {savedClips.map((clip) => (
                  <div key={clip.id} className="playlist-card" style={{ padding: '8px 11px' }}>
                    <div
                      className="playlist-card-info"
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        onPlaySavedClip(clip);
                        onClose();
                      }}
                    >
                      <span className="queue-item-name">{clip.name}</span>
                      <span className="queue-item-meta">
                        {clip.fileName} · {formatTime(clip.a)} – {formatTime(clip.b)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="queue-mini-btn danger"
                      onClick={() => onRemoveSavedClip(clip.id)}
                      aria-label="Delete clip"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
