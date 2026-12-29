/**
 * Lightweight renderer-side bridge connecting Sapira Desk modules to the native macOS
 * application menu via Electron preload IPC (`window.sapira.updateDeskMenuContext` / `onDeskMenuCommand`).
 * Keeps all module capabilities strictly decoupled from main-process internals.
 */

export interface DeskMenuModuleCapabilities {
  booksSubmode?: 'library' | 'manuscript' | 'coloring';
  hasOpenDocument?: boolean;
  isPresenting?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  supportsPanels?: boolean;
  leftPanelVisible?: boolean;
  rightPanelVisible?: boolean;
  supportsCanvasZoom?: boolean;
  supportsFind?: boolean;
  supportsPrint?: boolean;
  supportsSave?: boolean;
}

type CommandListener = (commandId: string) => void;
type CapsListener = (caps: DeskMenuModuleCapabilities) => void;

const commandListeners = new Set<CommandListener>();
const capsListeners = new Set<CapsListener>();
let currentModuleCaps: DeskMenuModuleCapabilities = {};

export function subscribeDeskMenuCommand(listener: CommandListener): () => void {
  commandListeners.add(listener);
  return () => {
    commandListeners.delete(listener);
  };
}

export function dispatchDeskMenuCommand(commandId: string): void {
  for (const listener of commandListeners) {
    try {
      listener(commandId);
    } catch {
      // Isolate individual listener errors so menu routing remains stable
    }
  }
}

export function publishDeskMenuCapabilities(caps: DeskMenuModuleCapabilities): void {
  currentModuleCaps = caps;
  for (const listener of capsListeners) {
    listener(currentModuleCaps);
  }
}

export function subscribeDeskMenuCapabilities(listener: CapsListener): () => void {
  capsListeners.add(listener);
  listener(currentModuleCaps);
  return () => {
    capsListeners.delete(listener);
  };
}
