import '../../sapira-website/public/player/local-editors.js';
import '../../sapira-website/public/player/local-editors.css';
import type { AbLoopState, MediaTrack } from '../types/media';
import type { SapiraLanguage } from './i18n';

interface EditorSource {
  kind: 'audio' | 'video';
  name: string;
  url: string;
  arrayBuffer: (signal: AbortSignal) => Promise<ArrayBuffer>;
}

interface EditorHost {
  getSource: () => EditorSource;
  getLanguage: () => SapiraLanguage;
  getLoop: () => AbLoopState;
  media: Pick<HTMLMediaElement, 'pause'>;
}

declare global {
  interface Window {
    createSapiraLocalEditors: (host: EditorHost) => { open: () => Promise<void> };
  }
}

const LEGACY_MEDIA_EXTS = new Set([
  'mkv',
  'avi',
  'wmv',
  'flv',
  'ts',
  'm2ts',
  'mts',
  'vob',
  'mpg',
  'mpeg',
  'rmvb',
  'ape',
  'ac3',
  'dts',
  'wma',
  'aiff',
  'aif',
  'caf',
  'mka',
]);

export function canEditLocalTrack(track: MediaTrack | null | undefined): boolean {
  if (!track || track.isRemote || track.kind === 'image') return false;
  return /^(blob:|sapira-media:|file:)/.test(track.url);
}

let editors: ReturnType<Window['createSapiraLocalEditors']> | undefined;
let activeHost: EditorHost;

export async function openLocalEditor(
  track: MediaTrack,
  language: SapiraLanguage,
  loop: AbLoopState,
  media: HTMLMediaElement
) {
  if (!canEditLocalTrack(track) || track.kind === 'image') return;
  const { kind, name, url } = track;
  const extLower = (track.ext || '').toLowerCase();

  let editorUrl = url;
  if (
    window.sapira &&
    !track.isObjectUrl &&
    LEGACY_MEDIA_EXTS.has(extLower)
  ) {
    const transcoded = await window.sapira
      .getTranscodeUrl({
        filePath: track.path,
        kind,
        startSeconds: 0,
        copyVideo: false,
      })
      .catch(() => null);
    if (transcoded) editorUrl = transcoded;
  }

  const displayName =
    extLower && !name.toLowerCase().endsWith(`.${extLower}`)
      ? `${name}.${extLower}`
      : name;

  activeHost = {
    getSource: () => ({
      kind,
      name: displayName,
      url: editorUrl,
      async arrayBuffer(signal) {
        const response = await fetch(editorUrl, { signal });
        if (!response.ok) throw new Error('Unable to read media file');
        return response.arrayBuffer();
      },
    }),
    getLanguage: () => language,
    getLoop: () => loop,
    media,
  };

  if (!editors && typeof window.createSapiraLocalEditors === 'function') {
    editors = window.createSapiraLocalEditors({
      getSource: () => activeHost.getSource(),
      getLanguage: () => activeHost.getLanguage(),
      getLoop: () => activeHost.getLoop(),
      media: { pause: () => activeHost.media.pause() },
    });
  }
  if (!editors) return;

  // Ensure dialog inherits active Aurora Glass theme variables
  const shell = document.querySelector<HTMLElement>('.sapira-shell');
  const dlg = document.querySelector<HTMLDialogElement>('dialog.local-editor');
  if (shell && dlg && dlg.parentElement !== shell) {
    shell.appendChild(dlg);
  }

  return editors.open();
}
