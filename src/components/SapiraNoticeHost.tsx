import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type SapiraNoticeKind = 'info' | 'success' | 'warning';

export interface SapiraNoticeItem {
  id: number;
  message: string;
  kind: SapiraNoticeKind;
  durationMs: number;
}

type Listener = (notice: SapiraNoticeItem | null) => void;

let nextId = 1;
let currentNotice: SapiraNoticeItem | null = null;
let dismissTimer: number | null = null;
const listeners = new Set<Listener>();

function emit(notice: SapiraNoticeItem | null): void {
  currentNotice = notice;
  listeners.forEach((fn) => fn(notice));
}

export const SapiraNoticeBus = {
  show(message: string, kind: SapiraNoticeKind = 'info', durationMs?: number): void {
    const clean = message.trim();
    if (!clean) return;
    const ms = durationMs ?? (kind === 'warning' ? 3600 : 2200);
    if (dismissTimer !== null) {
      window.clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    const item: SapiraNoticeItem = { id: nextId++, message: clean, kind, durationMs: ms };
    emit(item);
    dismissTimer = window.setTimeout(() => {
      if (currentNotice?.id === item.id) {
        emit(null);
      }
    }, ms);
  },
  dismiss(): void {
    if (dismissTimer !== null) {
      window.clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    emit(null);
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(currentNotice);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function SapiraNoticeHost() {
  const [notice, setNotice] = useState<SapiraNoticeItem | null>(null);

  useEffect(() => SapiraNoticeBus.subscribe(setNotice), []);

  if (!notice) return null;

  return (
    <div className="sp-notice-host" role="status" aria-live="polite">
      <div className={`sp-notice-pill is-${notice.kind}`} key={notice.id}>
        <span className="sp-notice-icon" aria-hidden="true">
          {notice.kind === 'success' ? (
            <CheckCircle2 size={15} />
          ) : notice.kind === 'warning' ? (
            <AlertCircle size={15} />
          ) : (
            <Info size={15} />
          )}
        </span>
        <span className="sp-notice-text">{notice.message}</span>
        <button
          type="button"
          className="sp-notice-close"
          aria-label="Dismiss"
          onClick={() => SapiraNoticeBus.dismiss()}
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
