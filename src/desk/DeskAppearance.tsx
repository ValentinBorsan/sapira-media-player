import { useId } from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import { tr, type SapiraLanguage, type SapiraInterfaceMode } from '../utils/i18n';

type Appearance = { mode: SapiraInterfaceMode; saved: boolean };
declare global {
  interface Window {
    sapiraDeskAppearance: {
      initial: Appearance;
      initialize(): Appearance;
      save(mode: SapiraInterfaceMode): boolean;
    };
  }
}

export function DeskAppearance({mode, language, onChange}: {
  mode: SapiraInterfaceMode;
  language: SapiraLanguage;
  onChange: (mode: SapiraInterfaceMode) => void;
}) {
  const name = useId();
  return <div className="desk-appearance" role="radiogroup"
    aria-label={tr(language,{ro:'Mod interfață',it:'Modalità interfaccia',en:'Interface mode'})}>
    {(['pure','classic'] as const).map(value => {
      const Icon = value === 'pure' ? Sun : Moon;
      return <label key={value} data-mode={value}>
        <input type="radio" name={name} value={value} checked={value===mode}
          onChange={()=>onChange(value)}
          onKeyDown={event=>{
            if (event.key==='Enter') { event.preventDefault(); event.currentTarget.click(); }
          }}/>
        <span><Icon size={17} aria-hidden/>{value==='pure'?'Pure':'Classic'}
          {value===mode && <Check className="desk-choice-check" size={16} aria-hidden/>}
        </span>
        <span className="desk-mode-preview" aria-hidden><i/><i/><i/><i/><i/></span>
      </label>;
    })}
  </div>;
}
