import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Clock, Mic, Play } from 'lucide-react';
import type { LibriVoxBook } from '../plugins/librivoxPlugin';
import { formatTime } from '../utils/format';
import { tr, type SapiraLanguage } from '../utils/i18n';
import type { PodcastEpisode, PodcastShow } from '../utils/podcasts';
import {
  loadLastStoriesSubtab,
  loadStoriesHistory,
  saveLastStoriesSubtab,
  type StoriesHistoryEntry,
  type StoriesSubtab,
} from '../utils/storiesStore';
import { AudiobooksModal } from './AudiobooksModal';
import { PodcastModal } from './PodcastModal';
import { PanelModal, PanelTabs, type PanelTabItem } from './SapiraPanelKit';

interface StoriesModalProps {
  open: boolean;
  initialSubtab?: StoriesSubtab | null;
  language: SapiraLanguage;
  activeStreamUrl?: string | null;
  isPlaying: boolean;
  onClose: () => void;
  onPlayEpisode: (show: PodcastShow, episode: PodcastEpisode) => void;
  onQueueEpisode: (show: PodcastShow, episode: PodcastEpisode) => void;
  onPlayChapter: (
    book: LibriVoxBook,
    chapter: PodcastEpisode,
    allChapters?: PodcastEpisode[],
    chapterIndex?: number
  ) => void;
  onQueueChapter: (book: LibriVoxBook, chapter: PodcastEpisode) => void;
  onResumeHistoryEntry: (entry: StoriesHistoryEntry) => void;
}

export function StoriesModal({
  open,
  initialSubtab = null,
  language,
  activeStreamUrl,
  isPlaying,
  onClose,
  onPlayEpisode,
  onQueueEpisode,
  onPlayChapter,
  onQueueChapter,
  onResumeHistoryEntry,
}: StoriesModalProps) {
  const [subtab, setSubtab] = useState<StoriesSubtab>(() => initialSubtab ?? loadLastStoriesSubtab());
  const [mountedTabs, setMountedTabs] = useState<{ podcast: boolean; audiobook: boolean }>(() => ({
    podcast: (initialSubtab ?? loadLastStoriesSubtab()) === 'podcast',
    audiobook: (initialSubtab ?? loadLastStoriesSubtab()) === 'audiobook',
  }));
  const [history, setHistory] = useState<StoriesHistoryEntry[]>([]);

  useEffect(() => {
    if (!open) return;
    setHistory(loadStoriesHistory());
    if (initialSubtab) {
      setSubtab(initialSubtab);
      saveLastStoriesSubtab(initialSubtab);
      setMountedTabs((prev) => ({ ...prev, [initialSubtab]: true }));
    }
  }, [open, initialSubtab]);

  const handleSelectSubtab = useCallback((next: StoriesSubtab) => {
    setSubtab(next);
    saveLastStoriesSubtab(next);
    setMountedTabs((prev) => ({ ...prev, [next]: true }));
  }, []);

  const tabs: PanelTabItem<StoriesSubtab>[] = useMemo(
    () => [
      {
        id: 'podcast',
        label: tr(language, { ro: 'Podcasturi', en: 'Podcasts', it: 'Podcast' }),
      },
      {
        id: 'audiobook',
        label: tr(language, { ro: 'Cărți audio', en: 'Audiobooks', it: 'Audiolibri' }),
      },
    ],
    [language]
  );

  const recentForSubtab = useMemo(
    () => history.filter((item) => item.kind === subtab).slice(0, 3),
    [history, subtab]
  );

  if (!open) return null;

  return (
    <PanelModal
      open={open}
      onClose={onClose}
      title="Stories"
      subtitle={tr(language, {
        ro: 'Podcasturi și cărți audio',
        en: 'Podcasts and audiobooks',
        it: 'Podcast e audiolibri',
      })}
      size="wide"
      tabs={
        <PanelTabs
          items={tabs}
          activeId={subtab}
          onSelect={handleSelectSubtab}
          ariaLabel="Stories"
        />
      }
    >
      <div className="stories-modal-body">
      {recentForSubtab.length > 0 && (
        <section
          className="stories-continue-strip"
          aria-label={tr(language, {
            ro: 'Continuă ascultarea',
            en: 'Continue listening',
            it: 'Continua ascolto',
          })}
        >
          <div className="stories-continue-head">
            <Clock size={13} />
            <span>
              {tr(language, {
                ro: 'Continuă ascultarea',
                en: 'Continue listening',
                it: 'Continua ascolto',
              })}
            </span>
          </div>
          <div className="stories-continue-list">
            {recentForSubtab.map((entry) => (
              <button
                key={entry.audioUrl}
                type="button"
                className="stories-continue-card"
                data-remote-item="episode"
                onClick={() => {
                  onResumeHistoryEntry(entry);
                  onClose();
                }}
              >
                <span className="stories-continue-icon" aria-hidden="true">
                  {entry.kind === 'podcast' ? <Mic size={14} /> : <BookOpen size={14} />}
                </span>
                <span className="stories-continue-meta">
                  <strong>{entry.title}</strong>
                  <small>
                    {entry.subtitle}
                    {entry.positionSec > 5 ? ` · ${formatTime(entry.positionSec)}` : ''}
                  </small>
                </span>
                <Play size={13} className="stories-continue-play" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Keep mounted subtabs alive in DOM (hidden when inactive) to preserve search, filters, and scroll */}
      {mountedTabs.podcast && (
        <div
          className="stories-subtab-host"
          style={{ display: subtab === 'podcast' ? 'flex' : 'none' }}
          aria-hidden={subtab !== 'podcast'}
        >
          <PodcastModal
            open={open && subtab === 'podcast'}
            embedded
            language={language}
            activeStreamUrl={activeStreamUrl}
            isPlaying={isPlaying}
            onClose={onClose}
            onPlayEpisode={onPlayEpisode}
            onQueueEpisode={onQueueEpisode}
          />
        </div>
      )}

      {mountedTabs.audiobook && (
        <div
          className="stories-subtab-host"
          style={{ display: subtab === 'audiobook' ? 'flex' : 'none' }}
          aria-hidden={subtab !== 'audiobook'}
        >
          <AudiobooksModal
            open={open && subtab === 'audiobook'}
            embedded
            language={language}
            activeStreamUrl={activeStreamUrl}
            isPlaying={isPlaying}
            onClose={onClose}
            onPlayChapter={onPlayChapter}
            onQueueChapter={onQueueChapter}
          />
        </div>
      )}
      </div>
    </PanelModal>
  );
}
