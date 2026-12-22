import type { SapiraLanguage } from '../utils/i18n';
import { tr } from '../utils/i18n';

export interface StoriesLanguageOption {
  value: string;
  label: string;
}

export function StoriesLanguageFilter({
  language,
  value,
  options,
  onChange,
}: {
  language: SapiraLanguage;
  value: string;
  options: StoriesLanguageOption[];
  onChange: (value: string) => void;
}) {
  return (
    <div
      className="stories-language-filter"
      role="group"
      aria-label={tr(language, { ro: 'Limba catalogului', en: 'Catalog language', it: 'Lingua del catalogo' })}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`stories-language-option ${value === option.value ? 'active' : ''}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
