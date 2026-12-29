import { useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { Search } from 'lucide-react';

type Action = ComponentPropsWithoutRef<'button'> & {
  tone?: 'primary' | 'secondary' | 'ghost' | 'danger';
  iconLabel?: string;
};

export function DeskButton({tone = 'secondary', iconLabel, className = '', ...props}: Action) {
  return <button type="button" aria-label={iconLabel} title={iconLabel} {...props}
    className={`${iconLabel ? 'sp-icon-btn' : 'sp-btn is-sm'} sig-action is-${tone} ${className}`} />;
}

export function DeskSegments<T extends string>({label, options, value, onChange}: {
  label: string;
  options: {id:T; label:string; icon:ReactNode}[];
  value:T;
  onChange:(value:T)=>void;
}) {
  return <div className="sig-segments" role="radiogroup" aria-label={label}>
    {options.map(({id, label, icon}, i) => <DeskButton key={id} role="radio" iconLabel={label}
      aria-checked={value === id} tabIndex={value === id ? 0 : -1} onClick={() => onChange(id)}
      onKeyDown={event => {
        const {key, currentTarget} = event;
        const rtl = getComputedStyle(currentTarget).direction === 'rtl';
        const delta = ({ArrowRight:rtl ? -1 : 1, ArrowLeft:rtl ? 1 : -1, ArrowUp:-1, ArrowDown:1} as Record<string,number>)[key];
        if (!delta) return;
        event.preventDefault();
        const next = (i + delta + options.length) % options.length;
        currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
        onChange(options[next].id);
      }}>{icon}</DeskButton>)}
  </div>;
}

export function DeskSearch({label, value, onChange}: {label:string; value:string; onChange:(text:string)=>void}) {
  return <label className="sig-search"><Search size={16} aria-hidden />
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={e=>onChange(e.target.value)} />
  </label>;
}

export function PanelSection({title, children, open}: {title:string; children:ReactNode; open?:boolean}) {
  return <details className="desk-coloring-section" open={open}><summary>{title}</summary>{children}</details>;
}

type RangeProps = {label:string; value:number; min:number; max:number; step?:number; unit?:string; onChange:(value:number)=>void};

export function DeskRange({label, value, min, max, step = 1, unit = '', onChange}: RangeProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const bounds = {min, max, step, 'aria-label':label + (unit ? ' (' + unit + ')' : '')};
  return <div className="sig-range">
    <div><span>{label}</span>
      <input type="number" {...bounds} value={editing ?? value}
        onChange={e=>setEditing(e.target.value)}
        onBlur={({currentTarget:field})=>{
          if (field.value && field.validity.valid && field.valueAsNumber !== value) onChange(field.valueAsNumber);
          setEditing(null);
        }}
        onKeyDown={e=>{
          if (e.key === 'Escape' || e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') e.currentTarget.value = String(value);
            e.currentTarget.blur();
          }
        }} />{unit}
    </div>
    <input type="range" {...bounds} value={value} aria-valuetext={value + unit} onChange={e=>onChange(e.target.valueAsNumber)} />
  </div>;
}
