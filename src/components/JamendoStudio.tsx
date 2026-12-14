import { useLayoutEffect, useRef, type RefObject } from 'react';
import '../../sapira-website/public/player/jamendo.js';
import type { MediaTrack, RepeatMode } from '../types/media';
import type { SapiraLanguage } from '../utils/i18n';
import { DEFAULT_JAMENDO_CLIENT_ID, isJamendoClientId, loadJamendoPrefs, parseJamendoLicense } from '../utils/jamendo';
import type { StreamLaunchOptions } from './StreamModal';

interface StudioProps {
  open: boolean;
  language: SapiraLanguage;
  queue: MediaTrack[];
  currentIndex: number;
  mediaRef: RefObject<HTMLVideoElement | null>;
  repeat: RepeatMode;
  shuffle: boolean;
  buildTrack: (options: StreamLaunchOptions) => MediaTrack | null;
  addTracks: (tracks: MediaTrack[]) => void;
  select: (index: number) => void;
  previous: () => void;
  next: () => void;
  toast: (message: string, error?: boolean) => void;
  close: () => void;
}

interface StudioFile {
  track: MediaTrack;
  name: string;
  _remoteAudio: boolean;
  _streamUrl: string;
  _streamTitle: string;
  _streamArtist?: string;
  _streamImage?: string;
  _streamLicense?: string;
  _jamendoId?: string;
}

interface WebTrack {
  artist: string;
  title: string;
  image?: string;
  shareurl?: string;
  license?: string;
  duration?: number;
  jamendoId?: string;
}

interface StudioCore {
  media: EventTarget;
  getLanguage: () => SapiraLanguage;
  getCurrent: () => number;
  getFiles: () => StudioFile[];
  getPlaybackElement: () => HTMLVideoElement | null;
  getRepeat: () => boolean;
  getShuffle: () => boolean;
  nextIndex: () => number | undefined;
  advance: () => void;
  select: (index: number, play: boolean) => void;
  startPlayback: () => void;
  pausePlayback: () => void;
  byId: (id: string) => { disabled: boolean; click: () => void };
  createStreamFile: (url: string, label: string, data: WebTrack) => StudioFile | null;
  addFiles: (files: StudioFile[]) => void;
  showToast: (message: string, status?: string) => void;
}

interface Studio {
  open: () => void;
  close: () => void;
}

declare global {
  interface Window {
    createSapiraJamendo: (core: StudioCore, options: {
      host: HTMLElement;
      clientId: string;
      savedClientId: string;
      defaultClientId: string;
      close: () => void;
    }) => Studio;
  }
}

function toStudioFile(track: MediaTrack, jamendoId?: string): StudioFile {
  return {
    track,
    name: track.name,
    _remoteAudio: track.remoteSource === 'jamendo',
    _streamUrl: track.url,
    _streamTitle: track.name,
    _streamArtist: track.remoteArtist,
    _streamImage: track.remoteCoverUrl,
    _streamLicense: track.remoteLicenseUrl,
    _jamendoId: jamendoId ?? track.remotePageUrl?.match(/\/track\/(\d+)/)?.[1],
  };
}

const MEDIA_EVENTS = [
  'loadstart', 'loadedmetadata', 'durationchange', 'progress', 'canplay', 'play', 'playing', 'pause',
  'timeupdate', 'seeking', 'seeked', 'waiting', 'stalled', 'ended', 'error', 'emptied', 'ratechange',
];

export function JamendoStudio(props: StudioProps) {
  const latest = useRef(props);
  const files = useRef<StudioFile[]>([]);
  const mediaEvents = useRef(new EventTarget());
  const dialog = useRef<HTMLDialogElement>(null);
  const feedback = useRef<HTMLOutputElement>(null);
  const feedbackTimer = useRef<number | undefined>(undefined);
  const studio = useRef<Studio | null>(null);
  const { open, queue, currentIndex, language, mediaRef } = props;
  const selectedTrack = queue[currentIndex];

  useLayoutEffect(() => {
    latest.current = props;
  });

  useLayoutEffect(() => {
    const previous = new Map(files.current.map((file) => [file.track.id, file]));
    files.current = queue.map((track) => previous.get(track.id) ?? toStudioFile(track));
    if (studio.current) document.dispatchEvent(new Event('sapira:queue-state'));
  }, [queue]);

  useLayoutEffect(() => {
    const selection = files.current[currentIndex];
    if (studio.current) {
      document.dispatchEvent(new CustomEvent('sapira:streamselect', { detail: { file: selection } }));
    }
  }, [currentIndex, selectedTrack]);

  useLayoutEffect(() => {
    if (studio.current) document.dispatchEvent(new Event('sapira:lang'));
  }, [language]);

  const usesRemoteMedia = Boolean(selectedTrack?.isRemote);
  useLayoutEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    const forward = (event: Event) => mediaEvents.current.dispatchEvent(new Event(event.type));
    for (const event of MEDIA_EVENTS) media.addEventListener(event, forward);
    return () => {
      for (const event of MEDIA_EVENTS) media.removeEventListener(event, forward);
    };
  }, [mediaRef, usesRemoteMedia]);

  useLayoutEffect(() => {
    const host = dialog.current;
    if (!host) return;
    if (!open) {
      studio.current?.close();
      if (host.open) host.close();
      window.clearTimeout(feedbackTimer.current);
      if (feedback.current) feedback.current.textContent = '';
      return;
    }

    if (!studio.current) {
      const prefs = loadJamendoPrefs();
      const { clientId } = prefs;
      const playCurrent = () => {
        const media = latest.current.mediaRef.current;
        if (!media) return;
        if (media.error) media.load();
        void media.play().catch(() => {});
      };
      studio.current = window.createSapiraJamendo({
        media: mediaEvents.current,
        getLanguage: () => latest.current.language,
        getCurrent: () => latest.current.currentIndex,
        getFiles: () => files.current,
        getPlaybackElement: () => latest.current.mediaRef.current,
        getRepeat: () => latest.current.repeat !== 'off',
        getShuffle: () => latest.current.shuffle,
        nextIndex: () => {
          const index = latest.current.currentIndex + 1;
          return index < files.current.length ? index : undefined;
        },
        advance: () => {
          const index = latest.current.currentIndex + 1;
          if (index < files.current.length) latest.current.select(index);
        },
        select(index, play) {
          if (index === latest.current.currentIndex && play) {
            playCurrent();
          } else {
            latest.current.select(index);
          }
        },
        startPlayback: playCurrent,
        pausePlayback: () => latest.current.mediaRef.current?.pause(),
        byId(id) {
          const previous = id === 'previous';
          const { currentIndex: index, repeat, shuffle: shuffled } = latest.current;
          const navigable = repeat === 'all' || (shuffled && files.current.length > 1);
          return {
            disabled: previous
              ? index <= 0 && !navigable && (latest.current.mediaRef.current?.currentTime ?? 0) <= 3
              : index >= files.current.length - 1 && !navigable,
            click: () => previous ? latest.current.previous() : latest.current.next(),
          };
        },
        createStreamFile(url, _label, data) {
          const license = parseJamendoLicense(data.license);
          const track = latest.current.buildTrack({
            url,
            title: data.title,
            kind: 'audio',
            artist: data.artist,
            coverUrl: data.image,
            duration: data.duration,
            source: 'jamendo',
            pageUrl: data.shareurl,
            licenseUrl: license?.url,
            licenseType: license?.type,
          });
          return track ? toStudioFile(track, data.jamendoId && String(data.jamendoId)) : null;
        },
        addFiles(added) {
          files.current = [...files.current, ...added];
          latest.current.addTracks(added.map((file) => file.track));
          if (added.length && latest.current.currentIndex < 0) latest.current.select(0);
        },
        showToast: (message, status) => {
          const output = feedback.current;
          if (!host.open || !output) {
            latest.current.toast(message, status === 'error');
            return;
          }
          window.clearTimeout(feedbackTimer.current);
          output.textContent = message;
          feedbackTimer.current = window.setTimeout(() => { output.textContent = ''; }, 2600);
        },
      }, {
        host,
        clientId: isJamendoClientId(clientId) ? clientId : DEFAULT_JAMENDO_CLIENT_ID,
        savedClientId: clientId,
        defaultClientId: DEFAULT_JAMENDO_CLIENT_ID,
        close: () => latest.current.close(),
      });
    }
    if (!host.open) host.showModal();
    studio.current.open();
    document.dispatchEvent(new CustomEvent('sapira:streamselect', {
      detail: { file: files.current[latest.current.currentIndex] },
    }));
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className="desktop-jamendo"
      aria-label="Jamendo"
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        props.close();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <output ref={feedback} className="desktop-jamendo-feedback" role="status" />
    </dialog>
  );
}
