import '../../sapira-website/public/player/local-editors.css';
import localEditorsScriptUrl from '../../sapira-website/public/player/local-editors.js?url';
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

interface EditorFile extends File {
  sapiraUrl: string;
  sapiraKind: 'audio' | 'video';
}

interface EditorCore {
  media: HTMLMediaElement;
  getFiles: () => EditorFile[];
  getCurrent: () => number;
  getLanguage: () => SapiraLanguage;
  getLoop: () => AbLoopState;
  isPhoto: () => false;
  getFileFormat: (file: EditorFile) => { kind: 'audio' | 'video' };
}

interface SapiraLocalEditorApi {
  open: () => Promise<void>;
  label: (kind: 'audio' | 'video') => string;
}

declare global {
  interface Window {
    __sapiraCore?: EditorCore;
    sapiraEditors?: SapiraLocalEditorApi;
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

let activeHost: EditorHost | undefined;
let activeEditorFile: EditorFile | undefined;
let editorScriptPromise: Promise<void> | undefined;

function makeEditorFile(source: EditorSource, size: number): EditorFile {
  const file = new Blob([], { type: source.kind === 'video' ? 'video/mp4' : 'audio/mpeg' }) as EditorFile;
  Object.defineProperties(file, {
    name: { value: source.name, enumerable: true },
    size: { get: () => size, enumerable: true },
    sapiraUrl: { value: source.url },
    sapiraKind: { value: source.kind },
    arrayBuffer: {
      value: async () => {
        const response = await fetch(source.url);
        if (!response.ok) throw new Error('Unable to read media file');
        return response.arrayBuffer();
      },
    },
  });
  return file;
}

function loadEditorScript(): Promise<void> {
  if (window.sapiraEditors) return Promise.resolve();
  if (editorScriptPromise) return editorScriptPromise;
  editorScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = localEditorsScriptUrl;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      editorScriptPromise = undefined;
      reject(new Error('Audio editor could not be loaded'));
    };
    document.head.append(script);
  });
  return editorScriptPromise;
}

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
  activeEditorFile = makeEditorFile(activeHost.getSource(), track.size);
  window.__sapiraCore = {
    media,
    getFiles: () => (activeEditorFile ? [activeEditorFile] : []),
    getCurrent: () => 0,
    getLanguage: () => activeHost?.getLanguage() ?? language,
    getLoop: () => activeHost?.getLoop() ?? loop,
    isPhoto: () => false,
    getFileFormat: (file) => ({ kind: file.sapiraKind }),
  };
  await loadEditorScript();
  if (!window.sapiraEditors) throw new Error('Audio editor is unavailable');

  // Ensure dialog inherits active Aurora Glass theme variables
  const shell = document.querySelector<HTMLElement>('.sapira-shell');
  const dlg = document.querySelector<HTMLDialogElement>('dialog.local-editor');
  if (shell && dlg && dlg.parentElement !== shell) {
    shell.appendChild(dlg);
  }

  return window.sapiraEditors.open();
}
