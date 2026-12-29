import type { SapiraInterfaceMode } from '../utils/i18n';

type BooksBrandProps = {
  interfaceMode: SapiraInterfaceMode;
  variant: 'logo' | 'symbol';
  compact?: boolean;
  alt?: string;
  className?: string;
};

export function BooksBrand({ interfaceMode, variant, compact = false, alt = '', className = '' }: BooksBrandProps) {
  const asset = variant === 'logo'
    ? `sapira-books-logo-${interfaceMode}.webp`
    : `sapira-books-symbol-${interfaceMode}${compact ? '-128' : ''}.webp`;

  return (
    <img
      className={`desk-books-brand desk-books-brand-${variant} ${className}`.trim()}
      src={`./desk/books/branding/${asset}`}
      alt={alt}
      draggable={false}
    />
  );
}
