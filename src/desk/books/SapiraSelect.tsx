import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SapiraSelectOption {
  value: string;
  label: string;
  style?: CSSProperties;
  disabled?: boolean;
}

export function SapiraSelect({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder,
  className = '',
  disabled = false,
  onFocusTrigger,
}: {
  value: string;
  options: SapiraSelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  onFocusTrigger?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxMenuH = Math.min(280, Math.max(120, options.length * 34 + 12));
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const openUp = spaceBelow < Math.min(maxMenuH, 180) && rect.top > spaceBelow;
    const width = Math.min(window.innerWidth - 16, Math.max(rect.width, 190));
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    setMenuStyle(
      openUp
        ? {
            position: 'fixed',
            left,
            bottom: window.innerHeight - rect.top + 4,
            minWidth: width,
            maxWidth: window.innerWidth - left - 8,
            maxHeight: Math.min(280, rect.top - 12),
            zIndex: 9999,
          }
        : {
            position: 'fixed',
            left,
            top: rect.bottom + 4,
            minWidth: width,
            maxWidth: window.innerWidth - left - 8,
            maxHeight: Math.max(0, Math.min(280, spaceBelow)),
            zIndex: 9999,
          },
    );
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScrollOrResize = (event: Event) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) return;
      updatePosition();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  const choose = (index: number) => {
    const opt = options[index];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const toggle = () => {
    if (disabled) return;
    if (!open) {
      onFocusTrigger?.();
      setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={selected?.label}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`sp-select-trigger${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) {
              onFocusTrigger?.();
              setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
              setOpen(true);
            } else if (options.length > 0) {
              setActiveIndex((i) => (i + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
            }
          } else if ((event.key === 'Enter' || event.key === ' ') && open) {
            event.preventDefault();
            choose(activeIndex);
          }
        }}
      >
        <span style={selected?.style}>{selected?.label ?? placeholder ?? ''}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          className="sp-select-menu"
          role="listbox"
          aria-label={ariaLabel}
          style={menuStyle}
        >
          {options.map((opt, idx) => (
            <button
              key={`${opt.value}:${idx}`}
              type="button"
              role="option"
              disabled={opt.disabled}
              aria-selected={opt.value === value}
              className={`sp-select-option${opt.value === value ? ' is-selected' : ''}${activeIndex === idx ? ' is-active' : ''}`}
              style={opt.style}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(idx)}
            >
              <span>{opt.label}</span>
              {opt.value === value && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
