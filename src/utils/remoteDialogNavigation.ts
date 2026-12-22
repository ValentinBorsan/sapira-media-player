export type RemoteNavigationAction =
  | 'navUp'
  | 'navDown'
  | 'navLeft'
  | 'navRight'
  | 'navSelect'
  | 'navBack';

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const remoteSelection = new WeakMap<HTMLElement, { index: number; mediaMode: boolean }>();

export function navigateRemoteDialog(
  action: RemoteNavigationAction,
  includeQueueDrawer = false
): boolean {
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"][aria-modal="true"]')
  ).filter((dialog) => dialog.getClientRects().length > 0);
  const dialog = dialogs.at(-1) || (includeQueueDrawer
    ? document.querySelector<HTMLElement>('.queue-drawer.open')
    : null);
  if (!dialog) return false;

  if (action === 'navBack') {
    if (dialog.matches('.queue-drawer')) return false;
    (document.activeElement || dialog).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    return true;
  }

  const allControls = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden'
  );
  const mediaControls = allControls.filter((element) => element.hasAttribute('data-remote-item'));
  const controls = mediaControls.length > 0 ? mediaControls : allControls;
  const mediaMode = mediaControls.length > 0;
  if (controls.length === 0) return true;
  const active = document.activeElement as HTMLElement | null;
  const activeIndex = active ? controls.indexOf(active) : -1;
  const remembered = remoteSelection.get(dialog);
  const index = remembered?.mediaMode === mediaMode && remembered.index < controls.length
    ? remembered.index
    : activeIndex;

  if (action === 'navSelect') {
    const selected = controls[index >= 0 ? index : 0];
    remoteSelection.set(dialog, { index: index >= 0 ? index : 0, mediaMode });
    selected.focus();
    if (selected instanceof HTMLButtonElement || selected instanceof HTMLAnchorElement ||
        (selected instanceof HTMLInputElement && ['checkbox', 'radio'].includes(selected.type)) ||
        selected.getAttribute('role') === 'button') {
      selected.click();
      remoteSelection.delete(dialog);
    }
    return true;
  }

  if (index < 0) {
    remoteSelection.set(dialog, { index: 0, mediaMode });
    controls[0].focus();
    return true;
  }

  const origin = controls[index].getBoundingClientRect();
  const centerX = origin.left + origin.width / 2;
  const centerY = origin.top + origin.height / 2;
  let bestIndex = -1;
  let bestScore = Infinity;
  controls.forEach((element, candidateIndex) => {
    if (candidateIndex === index) return;
    const rect = element.getBoundingClientRect();
    const dx = rect.left + rect.width / 2 - centerX;
    const dy = rect.top + rect.height / 2 - centerY;
    const forward = action === 'navRight' ? dx : action === 'navLeft' ? -dx : action === 'navDown' ? dy : -dy;
    if (forward <= 4) return;
    const cross = action === 'navLeft' || action === 'navRight' ? Math.abs(dy) : Math.abs(dx);
    const score = forward + cross * 2;
    if (score < bestScore) {
      bestScore = score;
      bestIndex = candidateIndex;
    }
  });
  const fallback = action === 'navRight' || action === 'navDown'
    ? (index + 1) % controls.length
    : (index - 1 + controls.length) % controls.length;
  const next = bestIndex >= 0 ? bestIndex : fallback;
  remoteSelection.set(dialog, { index: next, mediaMode });
  controls[next].focus();
  return true;
}
