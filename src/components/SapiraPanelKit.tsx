import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface PanelModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  size?: 'medium' | 'default' | 'wide';
  ariaLabel?: string;
  headerActions?: ReactNode;
  tabs?: ReactNode;
  banner?: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

export function PanelModal({
  open,
  title,
  subtitle,
  size = 'default',
  ariaLabel,
  headerActions,
  tabs,
  banner,
  footer,
  onClose,
  children,
}: PanelModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const focusables = Array.from(
          panel.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      prevFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="sp-backdrop" onKeyDown={(e) => e.stopPropagation()}>
      <div className="sp-scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className={`sp-panel ${size === 'wide' ? 'is-wide' : size === 'medium' ? 'is-medium' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel || title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sp-panel-top">
          <div className="sp-panel-title-wrap">
            <h1 className="sp-panel-title">{title}</h1>
            {subtitle && <p className="sp-panel-sub">{subtitle}</p>}
          </div>
          <div className="sp-header-actions">
            {headerActions}
            <button type="button" className="sp-close" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </header>
        {tabs}
        {banner}
        <div className="sp-body">{children}</div>
        {footer && <footer className="sp-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export interface PanelTabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: number | string;
}

export function PanelTabs<T extends string>({
  items,
  activeId,
  ariaLabel,
  onSelect,
}: {
  items: ReadonlyArray<PanelTabItem<T>>;
  activeId: T;
  ariaLabel: string;
  onSelect: (id: T) => void;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const buttons = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []
    );
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (idx < 0 || buttons.length === 0) return;
    e.preventDefault();
    const nextIdx =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? buttons.length - 1
          : (idx + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
    const target = items[nextIdx];
    if (target) onSelect(target.id);
  };

  return (
    <div ref={listRef} className="sp-tabs" role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown}>
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            className={`sp-tab ${active ? 'is-active' : ''}`}
            onClick={() => onSelect(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && <span className="sp-tab-badge">{item.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function PanelSegmented<T extends string>({
  options,
  value,
  ariaLabel,
  onChange,
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  ariaLabel?: string;
  onChange: (next: T) => void;
}) {
  return (
    <div className="sp-segment" role="group" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            className={`sp-segment-btn ${active ? 'is-active' : ''}`}
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function PanelToggle({
  checked,
  labelOn,
  labelOff,
  onToggle,
}: {
  checked: boolean;
  labelOn: string;
  labelOff: string;
  onToggle: () => void;
}) {
  return (
    <button type="button" className="sp-toggle" aria-pressed={checked} onClick={onToggle}>
      <span>{checked ? labelOn : labelOff}</span>
      <i className="sp-toggle-dot" aria-hidden="true" />
    </button>
  );
}
