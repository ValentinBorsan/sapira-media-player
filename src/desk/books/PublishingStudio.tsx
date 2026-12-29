import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronDown, Eye, EyeOff, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, RotateCcw, Ruler, Scan } from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { FONT_FAMILIES } from '../../utils/fontLibrary';
import { sanitizeBookHtml, type BookChapter, type SapiraBookProject } from './booksStore';
import { SapiraSelect } from './SapiraSelect';
import {
  BOOK_FORMAT_PRESETS, DEFAULT_PUBLICATION_DESIGN, calculateBookDesignGeometry,
  formatLocalizedPhysical, getBookDesignErrors, parseLocalizedPhysical, ptToMm,
  resolveBookFormatPreset, type BookDesignUnit, type PublicationDesign,
} from './bookDesign';

const copy = (language: SapiraLanguage, ro: string, it: string, en: string) => tr(language, { ro, it, en });
const cloneDesign = (design: PublicationDesign) => structuredClone(design);

function PhysicalField({ label, value, unit, language, onValue, help }: {
  label: string; value: number; unit: BookDesignUnit; language: SapiraLanguage;
  onValue: (next: number) => void; help?: string;
}) {
  const [raw, setRaw] = useState(() => formatLocalizedPhysical(value, unit, language));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setRaw(formatLocalizedPhysical(value, unit, language)); }, [value, unit, language, focused]);
  return <label className="desk-book-design-field"><span>{label}</span><div className="desk-book-design-input-unit"><input type="text" inputMode="decimal" value={raw} aria-label={`${label} (${unit})`} onChange={(event) => {
    setRaw(event.target.value);
  }} onFocus={() => setFocused(true)} onBlur={() => {
    setFocused(false);
    const parsed = parseLocalizedPhysical(raw, unit, language);
    if (parsed === null) { setRaw(formatLocalizedPhysical(value, unit, language)); }
    else { onValue(parsed); setRaw(formatLocalizedPhysical(parsed, unit, language)); }
  }} /><abbr>{unit}</abbr></div>{help && <small>{help}</small>}</label>;
}

function PublishingSelect({ value, options, label, onChange, className = '' }: {
  value: string; options: Array<{ value: string; label: string }>; label: string;
  onChange: (value: string) => void; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(Math.max(0, options.findIndex((option) => option.value === value)));
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); root.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [open]);
  const selected = options.find((option) => option.value === value) || options[0];
  const choose = (index: number) => { const option = options[index]; if (option) onChange(option.value); setOpen(false); root.current?.querySelector('button')?.focus(); };
  return <div ref={root} className={`desk-book-design-select ${className}`}>
    <button type="button" className="desk-book-design-select-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => { setActive(Math.max(0, options.findIndex((option) => option.value === value))); setOpen((current) => !current); }} onKeyDown={(event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); if (!open) { setOpen(true); setActive(Math.max(0, options.findIndex((option) => option.value === value))); } else setActive((current) => (current + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length); }
      else if (event.key === 'Enter' && open) { event.preventDefault(); choose(active); }
    }}><span>{selected?.label}</span><ChevronDown size={15} aria-hidden="true" /></button>
    {open && <div className="desk-book-design-select-menu" role="listbox" aria-label={label}>{options.map((option, index) => <button key={option.value} type="button" role="option" aria-selected={option.value === value} className={`desk-book-design-select-option${active === index ? ' is-active' : ''}`} onMouseEnter={() => setActive(index)} onClick={() => choose(index)}><span>{option.label}</span>{option.value === value && <Check size={15} aria-hidden="true" />}</button>)}</div>}
  </div>;
}

function manuscriptFragment(html: string): string {
  if (!html) return '';
  const template = document.createElement('template');
  template.innerHTML = sanitizeBookHtml(html);
  const fragment = document.createElement('div');
  let count = 0;
  for (const child of Array.from(template.content.childNodes)) {
    fragment.append(child.cloneNode(true));
    count += child.textContent?.length || 0;
    if (count >= 650) break;
  }
  return sanitizeBookHtml(fragment.innerHTML);
}

export function PublishingStudio({ onDraftChange, project, chapter, draftHtml, language, onApply }: {
  project: SapiraBookProject;
  chapter?: BookChapter;
  draftHtml: string;
  language: SapiraLanguage;
  onDraftChange?: (pending: boolean) => void;
  onApply: (design: PublicationDesign) => Promise<void>;
}) {
  const [design, setDesign] = useState<PublicationDesign>(() => cloneDesign(project.publicationDesign || DEFAULT_PUBLICATION_DESIGN));
  const [savedDesign, setSavedDesign] = useState<PublicationDesign>(() => cloneDesign(project.publicationDesign || DEFAULT_PUBLICATION_DESIGN));
  const isColoring = project.projectKind === 'coloring';
  const [unit, setUnit] = useState<BookDesignUnit>('mm');
  const [section, setSection] = useState<'format' | 'margins' | 'typography'>('format');
  useEffect(() => {
    if (isColoring && section === 'typography') setSection('format');
  }, [isColoring, section]);
  const [view, setView] = useState<'single' | 'spread'>('spread');
  const [parity, setParity] = useState<'recto' | 'verso'>('recto');
  const [guides, setGuides] = useState({ trim: true, bleed: true, text: true });
  const [zoom, setZoom] = useState(100);
  const [collapsed, setCollapsed] = useState({ settings: false, geometry: false });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [previewWidth, setPreviewWidth] = useState(820);
  const errors = useMemo(() => getBookDesignErrors(design), [design]);
  const dirty = JSON.stringify(design) !== JSON.stringify(savedDesign);
  useEffect(() => {
    onDraftChange?.(dirty || busy);
    return () => onDraftChange?.(false);
  }, [dirty, busy, onDraftChange]);
  const geometry = useMemo(() => calculateBookDesignGeometry(design, parity), [design, parity]);
  const previewHtml = useMemo(() => manuscriptFragment(draftHtml || chapter?.html || ''), [draftHtml, chapter?.html]);
  const preset = resolveBookFormatPreset(design.trimWidthUm, design.trimHeightUm);
  const physical = (label: string, value: number, onValue: (next: number) => void, help?: string) => <PhysicalField key={`${label}-${unit}`} label={label} value={value} unit={unit} language={language} onValue={onValue} help={help} />;
  const f = (ro: string, it: string, en: string) => copy(language, ro, it, en);
  const presetLabels: Record<string, [string, string, string]> = {
    'mass-market': ['Paperback de buzunar · 4,25 × 6,87 in', 'Tascabile · 4,25 × 6,87 in', 'Mass market paperback · 4.25 × 6.87 in'],
    pocket: ['Pocket · 110 × 180 mm', 'Pocket · 110 × 180 mm', 'Pocket · 110 × 180 mm'],
    a6: ['A6 · 105 × 148 mm', 'A6 · 105 × 148 mm', 'A6 · 105 × 148 mm'],
    b6: ['B6 · 125 × 176 mm', 'B6 · 125 × 176 mm', 'B6 · 125 × 176 mm'],
    roman: ['Roman · 130 × 200 mm', 'Romanzo · 130 × 200 mm', 'Roman · 130 × 200 mm'],
    '5x8': ['Paperback · 5 × 8 in', 'Tascabile · 5 × 8 in', 'Trade paperback · 5 × 8 in'],
    a5: ['A5 · 148 × 210 mm', 'A5 · 148 × 210 mm', 'A5 · 148 × 210 mm'],
    digest: ['Digest · 5,5 × 8,5 in', 'Digest · 5,5 × 8,5 in', 'Digest · 5.5 × 8.5 in'],
    royal: ['Royal · 156 × 234 mm', 'Royal · 156 × 234 mm', 'Royal · 156 × 234 mm'],
    'trade-6x9': ['Trade · 6 × 9 in', 'Trade · 6 × 9 in', 'Trade · 6 × 9 in'],
    '7x10': ['Manual · 7 × 10 in', 'Manuale · 7 × 10 in', 'Textbook · 7 × 10 in'],
    b5: ['B5 · 176 × 250 mm', 'B5 · 176 × 250 mm', 'B5 · 176 × 250 mm'],
    'crown-quarto': ['Crown quarto · 189 × 246 mm', 'Crown quarto · 189 × 246 mm', 'Crown quarto · 189 × 246 mm'],
    '8x10': ['Format mare · 8 × 10 in', 'Formato grande · 8 × 10 in', 'Large format · 8 × 10 in'],
    a4: ['A4 · 210 × 297 mm', 'A4 · 210 × 297 mm', 'A4 · 210 × 297 mm'],
    letter: ['US Letter · 8,5 × 11 in', 'US Letter · 8,5 × 11 in', 'US Letter · 8.5 × 11 in'],
  };
  const presetOptions = [...BOOK_FORMAT_PRESETS.map((item) => {
    const p = presetLabels[item.id];
    return { value: item.id, label: p ? tr(language, { ro: p[0], it: p[1], en: p[2] }) : item.label };
  }), { value: 'custom', label: f('Personalizat', 'Personalizzato', 'Custom') }];
  const patchDesign = (patch: Partial<PublicationDesign>) => setDesign((current) => ({ ...current, ...patch }));
  const patchMargins = (patch: Partial<PublicationDesign['margins']>) => setDesign((current) => ({ ...current, margins: { ...current.margins, ...patch } }));
  const patchBleed = (patch: Partial<PublicationDesign['bleed']>) => setDesign((current) => ({ ...current, bleed: { ...current.bleed, ...patch } }));
  const patchTypography = (patch: Partial<PublicationDesign['typography']>) => setDesign((current) => ({ ...current, typography: { ...current.typography, ...patch } }));

  useEffect(() => {
    const next = cloneDesign(project.publicationDesign || DEFAULT_PUBLICATION_DESIGN);
    setDesign(next); setSavedDesign(next); setStatus('');
  }, [project.id, project.publicationDesign]);

  useEffect(() => {
    const node = previewRef.current;
    const target = node?.parentElement || node;
    if (!target || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0]?.contentRect.width || 820);
      setPreviewWidth((prev) => (Math.abs(next - prev) >= 4 ? next : prev));
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const apply = async () => {
    if (!dirty || errors.length || busy) return;
    setBusy(true); setStatus('');
    try { await onApply(cloneDesign(design)); setSavedDesign(cloneDesign(design)); setStatus(copy(language, 'Designul ediției a fost salvat local.', 'Il design editoriale è stato salvato in locale.', 'Edition design saved locally.')); }
    catch { setStatus(copy(language, 'Salvarea nu a fost confirmată. Verifică starea proiectului și încearcă din nou.', 'Salvataggio non confermato. Controlla lo stato del progetto e riprova.', 'Save was not confirmed. Check the project state and try again.')); }
    finally { setBusy(false); }
  };
  const revert = () => { const next = cloneDesign(savedDesign); setDesign(next); setStatus(copy(language, 'Modificările din editorul de design au fost anulate.', 'Le modifiche al design sono state annullate.', 'Design draft changes were reverted.')); };
  const setOrientation = (orientation: 'portrait' | 'landscape') => {
    const isLandscape = design.trimWidthUm > design.trimHeightUm;
    if ((orientation === 'landscape') !== isLandscape) setDesign((current) => ({ ...current, trimWidthUm: current.trimHeightUm, trimHeightUm: current.trimWidthUm }));
  };
  const setPreset = (value: string) => {
    const selected = BOOK_FORMAT_PRESETS.find((item) => item.id === value);
    if (selected) setDesign((current) => ({ ...current, trimWidthUm: selected.widthUm, trimHeightUm: selected.heightUm }));
  };
  const requestedPageWidth = 390 * zoom / 100;
  const pageWidthPx = Math.max(150, Math.min(requestedPageWidth, view === 'spread' ? (previewWidth - 46) / 2 : previewWidth - 42));
  const pageHeightPx = pageWidthPx * design.trimHeightUm / Math.max(1, design.trimWidthUm);
  const pxPerUm = pageWidthPx / Math.max(1, design.trimWidthUm);
  const bleedLeftUm = parity === 'recto' ? design.bleed.innerUm : design.bleed.outerUm;
  const bleedRightUm = parity === 'recto' ? design.bleed.outerUm : design.bleed.innerUm;
  const sheetWidthPx = pageWidthPx + (bleedLeftUm + bleedRightUm) * pxPerUm;
  const sheetHeightPx = pageHeightPx + (design.bleed.topUm + design.bleed.bottomUm) * pxPerUm;
  const activeDesign = project.publicationDesign;
  const fitPreview = (fit: 'page' | 'spread') => {
    const node = previewRef.current;
    if (!node) return;
    const width = Math.max(100, node.clientWidth - 48);
    const height = Math.max(100, node.clientHeight - 92);
    const baseWidth = sheetWidthPx * 100 / zoom;
    const baseHeight = sheetHeightPx * 100 / zoom;
    const scale = Math.min(width / (fit === 'spread' ? baseWidth * 2 + 14 : baseWidth), height / baseHeight);
    setView(fit === 'spread' ? 'spread' : 'single');
    setZoom(Math.max(65, Math.min(115, Math.round(scale * 100 / 5) * 5)));
  };

  return <section className="desk-book-design" aria-label={f('Publishing Studio', 'Publishing Studio', 'Publishing Studio')}>
    <header className="desk-book-design-header"><div><span>{isColoring ? f('COLORING STUDIO', 'COLORING STUDIO', 'COLORING STUDIO') : f('PUBLISHING STUDIO', 'PUBLISHING STUDIO', 'PUBLISHING STUDIO')}</span><h1>{isColoring ? f('Format carte', 'Formato libro', 'Book format') : f('Book Design', 'Book Design', 'Book Design')}</h1><p>{isColoring ? f('Configurează formatul fizic al cărții de colorat. Materialele originale și hash-urile rămân neschimbate.', 'Configura il formato fisico del libro da colorare. I materiali originali e gli hash restano invariati.', 'Configure the physical format of this coloring book. Original materials and hashes remain untouched.') : f('Configurează formatul tipărit al acestei cărți. Manuscrisul rămâne neschimbat.', 'Configura il formato di stampa del libro. Il manoscritto resta invariato.', 'Configure this book’s print design. The manuscript remains unchanged.')}</p></div><div className="desk-book-design-actions">{dirty && <button className="sp-btn" type="button" onClick={revert}><RotateCcw size={15} />{f('Anulează', 'Annulla', 'Revert')}</button>}<button className="sp-btn is-primary" type="button" disabled={!dirty || Boolean(errors.length) || busy} onClick={() => void apply()}><Check size={15} />{busy ? f('Se salvează…', 'Salvataggio…', 'Saving…') : f('Aplică designul', 'Applica design', 'Apply design')}</button></div></header>
    <div className="desk-book-design-toolbar"><div className="desk-book-design-tabs" role="tablist" aria-label={f('Setări de design', 'Impostazioni design', 'Design settings')}>
      {(isColoring ? (['format', 'margins'] as const) : (['format', 'margins', 'typography'] as const)).map((id) => <button key={id} type="button" role="tab" aria-selected={section === id} className={section === id ? 'is-active' : ''} onClick={() => setSection(id)}>{id === 'format' ? f('Format', 'Formato', 'Format') : id === 'margins' ? f('Margini și bleed', 'Margini e bleed', 'Margins & bleed') : f('Tipografie', 'Tipografia', 'Typography')}</button>)}
    </div><div className="desk-book-design-unit"><span>{f('Unitate', 'Unità', 'Unit')}</span><SapiraSelect className="is-auto is-compact" value={unit} ariaLabel={f('Unitate', 'Unità', 'Unit')} options={[{ value: 'mm', label: 'mm' }, { value: 'in', label: 'inch' }]} onChange={(v) => setUnit(v as BookDesignUnit)} /></div><div className="desk-book-design-preview-actions"><button type="button" className={view === 'single' ? 'is-active' : ''} onClick={() => setView('single')}>{f('Pagină', 'Pagina', 'Page')}</button><button type="button" className={view === 'spread' ? 'is-active' : ''} onClick={() => setView('spread')}>{f('Deschidere', 'Aperta', 'Spread')}</button></div></div>
    <div className={`desk-book-design-layout${collapsed.settings ? ' is-settings-collapsed' : ''}${collapsed.geometry ? ' is-geometry-collapsed' : ''}`}>
      <aside className="desk-book-design-inspector">
        {section === 'format' && <><div className="desk-book-design-section-heading"><Ruler size={17} /><div><h2>{f('Format fizic', 'Formato fisico', 'Physical format')}</h2><p>{f('Dimensiunile sunt dimensiuni finale de tăiere.', 'Le dimensioni sono quelle finali di rifilo.', 'Dimensions describe the final trimmed page.')}</p></div></div>
          <label className="desk-book-design-field"><span>{f('Format', 'Formato', 'Format')}</span><PublishingSelect value={preset} label={f('Format de carte', 'Formato del libro', 'Book format')} options={presetOptions} onChange={setPreset} className="is-format" /></label>
          <div className="desk-book-design-field-grid">{physical(f('Lățime', 'Larghezza', 'Width'), design.trimWidthUm, (value) => patchDesign({ trimWidthUm: value }))}{physical(f('Înălțime', 'Altezza', 'Height'), design.trimHeightUm, (value) => patchDesign({ trimHeightUm: value }))}</div>
          <label className="desk-book-design-field"><span>{f('Orientare', 'Orientamento', 'Orientation')}</span><PublishingSelect value={design.trimWidthUm > design.trimHeightUm ? 'landscape' : 'portrait'} label={f('Orientare', 'Orientamento', 'Orientation')} options={[{ value: 'portrait', label: f('Portret', 'Verticale', 'Portrait') }, { value: 'landscape', label: f('Peisaj', 'Orizzontale', 'Landscape') }]} onChange={(value) => setOrientation(value as 'portrait' | 'landscape')} /></label>
          <label className="desk-book-design-field"><span>{f('Legare', 'Rilegatura', 'Binding')}</span><PublishingSelect value={design.binding} label={f('Legare', 'Rilegatura', 'Binding')} options={[{ value: 'unspecified', label: f('Nespecificată', 'Non specificata', 'Unspecified') }, { value: 'paperback', label: f('Broșată', 'Brossura', 'Paperback') }, { value: 'hardcover', label: f('Cartonată', 'Copertina rigida', 'Hardcover') }]} onChange={(value) => patchDesign({ binding: value as PublicationDesign['binding'] })} /></label>
          <label className="desk-book-design-field"><span>{f('Hârtie (opțional)', 'Carta (facoltativa)', 'Paper (optional)')}</span><input maxLength={120} value={design.paperName} onChange={(event) => patchDesign({ paperName: event.target.value })} placeholder={f('Denumire introdusă de autor', 'Nome inserito dall’autore', 'Author-entered paper name')} /></label>
          {design.paperCaliperUm !== undefined && physical(f('Caliper specificat', 'Spessore specificato', 'Specified caliper'), design.paperCaliperUm, (value) => patchDesign({ paperCaliperUm: value }))}
          <button type="button" className="desk-books-text-link" onClick={() => patchDesign({ paperCaliperUm: design.paperCaliperUm === undefined ? 100 : undefined })}>{design.paperCaliperUm === undefined ? f('+ Adaugă caliper furnizor', '+ Aggiungi spessore fornitore', '+ Add supplier caliper') : f('Elimină caliper', 'Rimuovi spessore', 'Remove caliper')}</button>
        </>}
        {section === 'margins' && <><div className="desk-book-design-section-heading"><Ruler size={17} /><div><h2>{f('Margini și bleed', 'Margini e bleed', 'Margins & bleed')}</h2><p>{f('Gutter-ul suplimentar se adaugă la marginea interioară.', 'Il gutter aggiuntivo si somma al margine interno.', 'Extra gutter is added to the inner margin.')}</p></div></div>
          <div className="desk-book-design-field-grid">{physical(f('Interior', 'Interno', 'Inner'), design.margins.innerUm, (value) => patchMargins({ innerUm: value }))}{physical(f('Exterior', 'Esterno', 'Outer'), design.margins.outerUm, (value) => patchMargins({ outerUm: value }))}{physical(f('Sus', 'Superiore', 'Top'), design.margins.topUm, (value) => patchMargins({ topUm: value }))}{physical(f('Jos', 'Inferiore', 'Bottom'), design.margins.bottomUm, (value) => patchMargins({ bottomUm: value }))}{physical(f('Gutter suplimentar', 'Gutter aggiuntivo', 'Extra gutter'), design.extraGutterUm, (value) => patchDesign({ extraGutterUm: value }))}</div>
          <h3>{f('Bleed per latură', 'Bleed per lato', 'Bleed per side')}</h3><div className="desk-book-design-field-grid">{physical(f('Interior', 'Interno', 'Inner'), design.bleed.innerUm, (value) => patchBleed({ innerUm: value }))}{physical(f('Exterior', 'Esterno', 'Outer'), design.bleed.outerUm, (value) => patchBleed({ outerUm: value }))}{physical(f('Sus', 'Superiore', 'Top'), design.bleed.topUm, (value) => patchBleed({ topUm: value }))}{physical(f('Jos', 'Inferiore', 'Bottom'), design.bleed.bottomUm, (value) => patchBleed({ bottomUm: value }))}</div><p className="desk-book-design-warning">{f('Verifică valorile cerute de tipografia aleasă. Bleed-ul nu este o regulă universală.', 'Verifica i valori richiesti dalla tipografia scelta. Il bleed non è universale.', 'Check the requirements of your chosen printer. Bleed is not universal.')}</p>
          <fieldset className="desk-book-design-guides"><legend>{f('Ghiduri de previzualizare', 'Guide anteprima', 'Preview guides')}</legend>{(['trim', 'bleed', 'text'] as const).map((key) => <label key={key}><input type="checkbox" checked={guides[key]} onChange={(event) => setGuides((current) => ({ ...current, [key]: event.target.checked }))} />{key === 'trim' ? f('Tăiere', 'Taglio', 'Trim') : key === 'bleed' ? 'Bleed' : f('Zonă de text', 'Area testo', 'Text area')}</label>)}</fieldset>
          <label className="desk-book-design-field"><span>{f('Paritate în vizualizarea paginii', 'Parità nella pagina', 'Single-page parity')}</span><PublishingSelect value={parity} label={f('Paritate în vizualizarea paginii', 'Parità nella pagina', 'Single-page parity')} options={[{ value: 'recto', label: 'Recto' }, { value: 'verso', label: 'Verso' }]} onChange={(value) => setParity(value as 'recto' | 'verso')} /></label>
        </>}
        {section === 'typography' && <><div className="desk-book-design-section-heading"><Ruler size={17} /><div><h2>{f('Tipografie editorială', 'Tipografia editoriale', 'Editorial typography')}</h2><p>{f('Separată de fontul și dimensiunea editorului.', 'Separata dal font e dalla dimensione dell’editor.', 'Separate from the writing editor’s font and size.')}</p></div></div>
          <h3>{f('Text de corp', 'Testo principale', 'Body text')}</h3><label className="desk-book-design-field"><span>{f('Familie de font', 'Famiglia font', 'Font family')}</span><PublishingSelect value={design.typography.bodyFamily} label={f('Font textului de corp', 'Font del testo principale', 'Body text font')} onChange={(value) => patchTypography({ bodyFamily: value })} options={[...(!FONT_FAMILIES.some((font) => font.family === design.typography.bodyFamily) ? [{ value: design.typography.bodyFamily, label: `${design.typography.bodyFamily} · ${f('indisponibil', 'non disponibile', 'unavailable')}` }] : []), ...FONT_FAMILIES.map((font) => ({ value: font.family, label: font.family }))]} /></label>
          <div className="desk-book-design-field-grid"><label className="desk-book-design-field"><span>{f('Dimensiune', 'Dimensione', 'Size')} · pt</span><input type="number" min="6" max="96" step="0.5" value={Number.isFinite(design.typography.bodySizePt) ? design.typography.bodySizePt : ''} onChange={(event) => patchTypography({ bodySizePt: Number(event.target.value) })} /></label><label className="desk-book-design-field"><span>{f('Înălțime rând', 'Interlinea', 'Line height')}</span><input type="number" min="1" max="3" step="0.05" value={Number.isFinite(design.typography.bodyLineHeight) ? design.typography.bodyLineHeight : ''} onChange={(event) => patchTypography({ bodyLineHeight: Number(event.target.value) })} /></label></div>
          <label className="desk-book-design-field"><span>{f('Aliniere', 'Allineamento', 'Alignment')}</span><PublishingSelect value={design.typography.bodyAlignment} label={f('Aliniere text de corp', 'Allineamento testo principale', 'Body text alignment')} onChange={(value) => patchTypography({ bodyAlignment: value as PublicationDesign['typography']['bodyAlignment'] })} options={[{ value: 'left', label: f('Stânga', 'Sinistra', 'Left') }, { value: 'center', label: f('Centru', 'Centro', 'Center') }, { value: 'right', label: f('Dreapta', 'Destra', 'Right') }, { value: 'justify', label: f('Justificat', 'Giustificato', 'Justified') }]} /></label>
          <div className="desk-book-design-field-grid">{physical(f('Indentare prima linie', 'Rientro prima riga', 'First-line indent'), design.typography.firstLineIndentUm, (value) => patchTypography({ firstLineIndentUm: value }))}{physical(f('Spațiere înainte', 'Spazio prima', 'Paragraph spacing before'), design.typography.paragraphSpaceBeforeUm, (value) => patchTypography({ paragraphSpaceBeforeUm: value }))}{physical(f('Spațiere după paragraf', 'Spazio dopo paragrafo', 'Paragraph spacing after'), design.typography.paragraphSpaceAfterUm, (value) => patchTypography({ paragraphSpaceAfterUm: value }))}</div>
          <h3>{f('Titlu de capitol', 'Titolo capitolo', 'Chapter title')}</h3><label className="desk-book-design-field"><span>{f('Familie de font', 'Famiglia font', 'Font family')}</span><PublishingSelect value={design.typography.titleFamily} label={f('Font titlu capitol', 'Font titolo capitolo', 'Chapter title font')} onChange={(value) => patchTypography({ titleFamily: value })} options={[...(!FONT_FAMILIES.some((font) => font.family === design.typography.titleFamily) ? [{ value: design.typography.titleFamily, label: `${design.typography.titleFamily} · ${f('indisponibil', 'non disponibile', 'unavailable')}` }] : []), ...FONT_FAMILIES.map((font) => ({ value: font.family, label: font.family }))]} /></label>
          <div className="desk-book-design-field-grid"><label className="desk-book-design-field"><span>{f('Dimensiune titlu', 'Dimensione titolo', 'Title size')} · pt</span><input type="number" min="6" max="96" step="0.5" value={Number.isFinite(design.typography.chapterTitleSizePt) ? design.typography.chapterTitleSizePt : ''} onChange={(event) => patchTypography({ chapterTitleSizePt: Number(event.target.value) })} /></label>{physical(f('Spațiu după titlu', 'Spazio dopo il titolo', 'Space after title'), design.typography.chapterTitleSpaceAfterUm, (value) => patchTypography({ chapterTitleSpaceAfterUm: value }))}</div><label className="desk-book-design-field"><span>{f('Aliniere titlu', 'Allineamento titolo', 'Title alignment')}</span><PublishingSelect value={design.typography.chapterTitleAlignment} label={f('Aliniere titlu capitol', 'Allineamento titolo capitolo', 'Chapter title alignment')} onChange={(value) => patchTypography({ chapterTitleAlignment: value as PublicationDesign['typography']['chapterTitleAlignment'] })} options={[{ value: 'left', label: f('Stânga', 'Sinistra', 'Left') }, { value: 'center', label: f('Centru', 'Centro', 'Center') }, { value: 'right', label: f('Dreapta', 'Destra', 'Right') }]} /></label>
        </>}
        {errors.length > 0 && <div className="desk-book-design-error" role="alert">{f('Valorile nu formează o zonă de text validă. Corectează câmpurile evidențiate înainte de salvare.', 'I valori non definiscono un’area di testo valida. Correggi i campi prima di salvare.', 'These values do not produce a valid text area. Correct the settings before saving.')} <small>{errors.join(', ')}</small></div>}
        {status && <p className="desk-book-design-status" role="status">{status}</p>}
      </aside>
      <main className="desk-book-design-preview"><div className="desk-book-design-preview-head"><div><strong>{f('Previzualizare de design', 'Anteprima design', 'Design preview')}</strong><span>{f('Paginarea finală în Page Layout', 'Impaginazione finale in Page Layout', 'Final pagination belongs to Page Layout')}</span></div><div className="desk-publishing-view-tools"><button type="button" onClick={() => { const show = !(guides.trim || guides.bleed || guides.text); setGuides({trim:show,bleed:show,text:show}); }} aria-pressed={guides.trim || guides.bleed || guides.text} title={f('Comută ghidurile', 'Mostra o nascondi guide', 'Toggle guides')} aria-label={f('Comută ghidurile', 'Mostra o nascondi guide', 'Toggle guides')}>{guides.trim || guides.bleed || guides.text ? <Eye size={15}/> : <EyeOff size={15}/>}</button><button type="button" title={f('Potrivește pagina', 'Adatta pagina', 'Fit page')} aria-label={f('Potrivește pagina', 'Adatta pagina', 'Fit page')} onClick={() => fitPreview('page')}><Scan size={15}/></button><button type="button" title={f('Potrivește deschiderea', 'Adatta apertura', 'Fit spread')} aria-label={f('Potrivește deschiderea', 'Adatta apertura', 'Fit spread')} onClick={() => { setView('spread'); fitPreview('spread'); }}><Scan size={15}/><span>{f('Deschidere', 'Apertura', 'Spread')}</span></button><button type="button" aria-label={f('Retrage setările', 'Nascondi impostazioni', 'Collapse settings')} onClick={() => setCollapsed((v) => ({...v, settings: !v.settings}))}>{collapsed.settings ? <PanelLeftOpen size={15}/> : <PanelLeftClose size={15}/>}</button><button type="button" aria-label={f('Retrage geometria', 'Nascondi geometria', 'Collapse geometry')} onClick={() => setCollapsed((v) => ({...v, geometry: !v.geometry}))}>{collapsed.geometry ? <PanelRightOpen size={15}/> : <PanelRightClose size={15}/>}</button><label>{f('Zoom', 'Zoom', 'Zoom')} <input type="range" min="65" max="115" step="5" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} aria-label={f('Zoom previzualizare', 'Zoom anteprima', 'Preview zoom')} /> {zoom}%</label></div></div>
        <div className={`desk-book-design-sheets ${view === 'single' ? 'is-single' : 'is-spread'}`} ref={previewRef}>
          {view === 'spread' && <div className="desk-book-design-page-frame is-blank" style={{ width: `${sheetWidthPx}px`, height: `${sheetHeightPx}px` }}><div className="desk-book-design-trim" /><span>{parity === 'recto' ? 'Verso' : 'Recto'}</span></div>}
          <div className="desk-book-design-page-frame" style={{ width: `${sheetWidthPx}px`, height: `${sheetHeightPx}px` }}>
          {guides.bleed && <div className="desk-book-design-bleed" />}
            {guides.trim && <div className="desk-book-design-trim" style={{ left: `${bleedLeftUm * pxPerUm}px`, top: `${design.bleed.topUm * pxPerUm}px`, width: `${pageWidthPx}px`, height: `${pageHeightPx}px` }} />}
            {guides.text && <div className="desk-book-design-text-guide" style={{ left: `${(bleedLeftUm + geometry.textXUm) * pxPerUm}px`, top: `${(design.bleed.topUm + geometry.textYUm) * pxPerUm}px`, width: `${Math.max(0, geometry.textWidthUm) * pxPerUm}px`, height: `${Math.max(0, geometry.textHeightUm) * pxPerUm}px` }} />}
            {!isColoring && <div className="desk-book-design-page-content" style={{ left: `${(bleedLeftUm + geometry.textXUm) * pxPerUm}px`, top: `${(design.bleed.topUm + geometry.textYUm) * pxPerUm}px`, width: `${Math.max(0, geometry.textWidthUm) * pxPerUm}px`, maxHeight: `${Math.max(0, geometry.textHeightUm) * pxPerUm}px`, '--book-design-body-family': design.typography.bodyFamily, '--book-design-title-family': design.typography.titleFamily, '--book-design-body-size': `${ptToMm(design.typography.bodySizePt) * pageWidthPx / (design.trimWidthUm / 1_000)}px`, '--book-design-title-size': `${ptToMm(design.typography.chapterTitleSizePt) * pageWidthPx / (design.trimWidthUm / 1_000)}px`, '--book-design-line-height': design.typography.bodyLineHeight, '--book-design-indent': `${design.typography.firstLineIndentUm * pxPerUm}px`, '--book-design-paragraph-before': `${design.typography.paragraphSpaceBeforeUm * pxPerUm}px`, '--book-design-paragraph-gap': `${design.typography.paragraphSpaceAfterUm * pxPerUm}px`, '--book-design-title-gap': `${design.typography.chapterTitleSpaceAfterUm * pxPerUm}px`, '--book-design-alignment': design.typography.bodyAlignment, '--book-design-title-alignment': design.typography.chapterTitleAlignment } as CSSProperties}>
              <div className="desk-book-design-kicker">{project.title}</div><h2>{chapter?.title || f('Capitol fără titlu', 'Capitolo senza titolo', 'Untitled chapter')}</h2>{previewHtml ? <div className="desk-book-design-manuscript" dangerouslySetInnerHTML={{ __html: previewHtml }} /> : <p className="desk-book-design-blank">{f('Adaugă text în manuscris pentru a-l vedea aici.', 'Aggiungi testo al manoscritto per vederlo qui.', 'Add manuscript text to preview it here.')}</p>}
            </div>}
          </div>
        </div><p className="desk-book-design-preview-note">{isColoring ? f('Previzualizare geometrică a paginii albe la trim. Ghidurile sunt doar orientative și nu sunt tipărite.', 'Anteprima geometrica della pagina bianca al rifilo. Le guide sono solo orientative e non vengono stampate.', 'Geometric preview of a blank trimmed page. Guides are design aids and are not printed.') : f('Fragmentul provine din manuscrisul real. Ghidurile sunt doar pentru proiectare și nu sunt tipărite.', 'Il frammento proviene dal manoscritto reale. Le guide sono solo progettuali e non vengono stampate.', 'The excerpt comes from the actual manuscript. Guides are design aids and are not printed.')}</p>
      </main>
      <aside className="desk-book-design-specs"><h2>{f('Geometrie', 'Geometria', 'Geometry')}</h2><dl><div><dt>{f('Format tăiat', 'Formato rifilato', 'Trim size')}</dt><dd>{formatLocalizedPhysical(design.trimWidthUm, unit, language)} × {formatLocalizedPhysical(design.trimHeightUm, unit, language)} {unit}</dd></div><div><dt>{isColoring ? f('Zonă utilă', 'Area utile', 'Useful area') : f('Zonă text', 'Area testo', 'Text area')}</dt><dd>{formatLocalizedPhysical(geometry.textWidthUm, unit, language)} × {formatLocalizedPhysical(geometry.textHeightUm, unit, language)} {unit}</dd></div><div><dt>{f('Canvas cu bleed', 'Canvas con bleed', 'Canvas with bleed')}</dt><dd>{formatLocalizedPhysical(geometry.extendedWidthUm, unit, language)} × {formatLocalizedPhysical(geometry.extendedHeightUm, unit, language)} {unit}</dd></div><div><dt>{f('Interior efectiv', 'Interno effettivo', 'Effective inner')}</dt><dd>{formatLocalizedPhysical(geometry.effectiveInnerUm, unit, language)} {unit}</dd></div><div><dt>{f('Hârtie', 'Carta', 'Paper')}</dt><dd>{design.paperName || f('Nespecificată', 'Non specificata', 'Unspecified')}</dd></div></dl>
        <div className="desk-book-design-legend"><h3>{f('Legendă', 'Legenda', 'Legend')}</h3><span><i className="is-trim" />{f('Linie de tăiere', 'Linea di taglio', 'Trim line')}</span><span><i className="is-bleed" />Bleed</span><span><i className="is-text" />{isColoring ? f('Zonă utilă', 'Area utile', 'Useful area') : f('Zonă de text', 'Area testo', 'Text area')}</span></div>
        <div className="desk-book-design-sync-pill">
          {activeDesign && !dirty
            ? f('Salvat în proiect (.spb & PDF)', 'Salvato nel progetto (.spb e PDF)', 'Saved in project (.spb & PDF)')
            : f('Modificări locale — apasă „Aplică designul”', 'Modifiche locali — premi “Applica design”', 'Unsaved changes — click “Apply design”')}
        </div>
      </aside>
    </div>
  </section>;
}
