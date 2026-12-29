import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Search, Star, Trash2, Type, Upload } from 'lucide-react';
import { PanelModal } from './SapiraPanelKit';
import { tr, type SapiraLanguage } from '../utils/i18n';
import {
  discoverSystemFontFamilies,
  hydrateStoredCustomFonts,
  installCustomFontFile,
  isFontAvailable,
  removeCustomFont,
  type StoredCustomFont,
} from '../utils/fontLoader';
import { FONT_CATEGORIES, FONT_FAMILIES, FONT_LIBRARY_CHANGE_EVENT, listFontFavorites, saveFontFavorites } from '../utils/fontLibrary';

export function FontStudioModal({ open, language, onClose }: { open: boolean; language: SapiraLanguage; onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('favorites');
  const [sample, setSample] = useState('Sapira Desk · documents and ideas');
  const [imported, setImported] = useState<StoredCustomFont[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [dragging, setDragging] = useState(false);

  const refresh = async () => {
    const [fonts, savedFavorites] = await Promise.all([hydrateStoredCustomFonts(), listFontFavorites()]);
    setImported(fonts);
    setFavorites(savedFavorites);
  };

  useEffect(() => {
    if (open) void refresh();
  }, [open]);

  const rows = useMemo(() => {
    const importedRows = imported.map((font) => ({
      family: font.family, source: 'Imported' as const, category: 'imported', bundled: false,
      style: font.style || 'Regular', weight: font.weight || 400, metadata: font,
    }));
    const systemRows = systemFonts.length
      ? systemFonts.map((family) => ({
          family, source: 'System' as const,
          category: FONT_FAMILIES.find((font) => font.family.toLowerCase() === family.toLowerCase())?.category || 'system',
          bundled: false, style: 'Installed', weight: 400, metadata: null,
        }))
      : FONT_FAMILIES.filter((font) => font.source === 'System')
        .map((font) => ({ family: font.family, source: 'System' as const, category: font.category, bundled: false, style: 'Availability unknown', weight: 400, metadata: null }));
    const bundledRows = FONT_FAMILIES.filter((font) => font.source === 'Bundled')
      .map((font) => ({ family: font.family, source: 'Bundled' as const, category: font.category, bundled: true, style: 'Regular', weight: 400, metadata: null }));
    const all = [...bundledRows, ...systemRows, ...importedRows];
    const seen = new Set<string>();
    return all.filter((row) => {
      const key = row.family.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).filter((row) => {
      const matchesCategory = category === 'favorites' ? favorites.some((favorite) => favorite.toLowerCase() === row.family.toLowerCase())
        : category === 'imported' ? row.source === 'Imported' : row.category === category;
      return matchesCategory && row.family.toLowerCase().includes(query.trim().toLowerCase());
    });
  }, [category, favorites, imported, query, systemFonts]);

  const categoryName = (id: string, label: string) => {
    const names: Record<string, { ro: string; en: string; it: string }> = {
      favorites: { ro: 'Favorite', en: 'Favorites', it: 'Preferiti' },
      sapira: { ro: 'Semnătura Sapira', en: 'Sapira Signature', it: 'Firma Sapira' },
      serif: { ro: 'Serif', en: 'Serif', it: 'Serif' },
      'sans-serif': { ro: 'Sans serif', en: 'Sans serif', it: 'Sans serif' },
      editorial: { ro: 'Editorial', en: 'Editorial', it: 'Editoriale' },
      office: { ro: 'Office', en: 'Office', it: 'Office' },
      presentation: { ro: 'Prezentare', en: 'Presentation', it: 'Presentazione' },
      monospace: { ro: 'Monospațiat', en: 'Monospace', it: 'Monospazio' },
      system: { ro: 'Fonturi sistem', en: 'System Fonts', it: 'Font di sistema' },
      imported: { ro: 'Fonturi importate', en: 'Imported Fonts', it: 'Font importati' },
    };
    return tr(language, names[id] || { ro: label, en: label, it: label });
  };

  const toggleFavorite = (family: string) => {
    const next = favorites.some((favorite) => favorite.toLowerCase() === family.toLowerCase())
      ? favorites.filter((favorite) => favorite.toLowerCase() !== family.toLowerCase()) : [...favorites, family];
    setFavorites(next);
    saveFontFavorites(next);
    window.dispatchEvent(new Event(FONT_LIBRARY_CHANGE_EVENT));
  };

  const importFiles = async (files: FileList | File[]) => {
    const accepted = Array.from(files).filter((file) => /\.(ttf|otf|woff2?)$/i.test(file.name));
    if (!accepted.length) {
      setStatus(tr(language, { ro: 'Alege fișiere TTF, OTF, WOFF sau WOFF2.', en: 'Choose TTF, OTF, WOFF or WOFF2 files.', it: 'Scegli file TTF, OTF, WOFF o WOFF2.' }));
      return;
    }
    let loaded = 0;
    let failed = 0;
    for (const file of accepted) {
      try { await installCustomFontFile(file); loaded++; } catch { failed++; }
    }
    await refresh();
    if (loaded) window.dispatchEvent(new Event(FONT_LIBRARY_CHANGE_EVENT));
    setStatus(tr(language, {
      ro: `${loaded} importate${failed ? ` · ${failed} respinse (format, limită sau duplicat)` : ''}.`,
      en: `${loaded} imported${failed ? ` · ${failed} rejected (format, limit or duplicate)` : ''}.`,
      it: `${loaded} importati${failed ? ` · ${failed} rifiutati (formato, limite o duplicato)` : ''}.`,
    }));
  };

  return (
    <PanelModal open={open} onClose={onClose} title={tr(language, { ro: 'Font Studio', en: 'Font Studio', it: 'Font Studio' })} size="wide">
      <div className={`desk-font-studio ${dragging ? 'is-dragging' : ''}`}
        onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); event.stopPropagation(); setDragging(true); } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
        onDrop={(event) => { if (event.dataTransfer.files.length) { event.preventDefault(); event.stopPropagation(); setDragging(false); void importFiles(event.dataTransfer.files); } }}>
        <input ref={inputRef} type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" multiple hidden onChange={(event) => { if (event.target.files) void importFiles(event.target.files); event.target.value = ''; }} />
        <div className="desk-font-studio-tools">
          <label className="desk-font-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tr(language, { ro: 'Caută fonturi', en: 'Search fonts', it: 'Cerca font' })} /></label>
          <button type="button" className="sp-btn" onClick={() => inputRef.current?.click()}><Upload size={14} />{tr(language, { ro: 'Importă font', en: 'Import font', it: 'Importa font' })}</button>
          <button type="button" className="sp-btn" onClick={async () => { const found = await discoverSystemFontFamilies(); setSystemFonts(found); setStatus(found.length ? `${found.length} ${tr(language, { ro: 'fonturi de sistem detectate', en: 'system fonts detected', it: 'font di sistema rilevati' })}` : tr(language, { ro: 'Descoperirea fonturilor de sistem nu este disponibilă în acest runtime.', en: 'System font discovery is not available in this runtime.', it: 'Rilevamento font di sistema non disponibile in questo runtime.' })); }}>
            <Type size={14} />{tr(language, { ro: 'Detectează sistemul', en: 'Discover system', it: 'Rileva sistema' })}
          </button>
        </div>
        <div className="desk-font-studio-sample"><span>{tr(language, { ro: 'Previzualizare', en: 'Preview', it: 'Anteprima' })}</span><input aria-label={tr(language, { ro: 'Text de previzualizare', en: 'Preview text', it: 'Testo di anteprima' })} value={sample} onChange={(event) => setSample(event.target.value)} /></div>
        <div className="desk-font-studio-layout">
          <nav className="desk-font-categories" aria-label={tr(language, { ro: 'Categorii font', en: 'Font categories', it: 'Categorie font' })}>
            {FONT_CATEGORIES.map((item) => <button key={item.id} type="button" className={category === item.id ? 'is-active' : ''} onClick={() => setCategory(item.id)}>{categoryName(item.id, item.label)}</button>)}
          </nav>
          <div className="desk-font-results">
            {!rows.length && <div className="desk-font-empty">{tr(language, { ro: 'Niciun font în această categorie. Importă un font sau caută alt nume.', en: 'No fonts in this category. Import a font or search another name.', it: 'Nessun font in questa categoria. Importa un font o cerca un altro nome.' })}</div>}
            {rows.map((row) => (
              <article className="desk-font-card" key={`${row.source}-${row.family}`}>
                <div className="desk-font-card-top"><div><strong>{row.family}</strong><small>{row.source} · {row.style}{row.metadata?.axes?.length ? ` · ${row.metadata.axes.map((axis) => axis.tag).join(', ')}` : ''}</small></div>
                  <div className="desk-font-card-actions"><button type="button" aria-label={tr(language, { ro: favorites.includes(row.family) ? 'Elimină favorit' : 'Adaugă favorit', en: favorites.includes(row.family) ? 'Remove favorite' : 'Add favorite', it: 'Preferito' })} aria-pressed={favorites.includes(row.family)} onClick={() => toggleFavorite(row.family)}><Star size={15} fill={favorites.includes(row.family) ? 'currentColor' : 'none'} /></button>
                    {row.metadata && <button type="button" aria-label={tr(language, { ro: 'Elimină font', en: 'Remove font', it: 'Rimuovi font' })} onClick={async () => { await removeCustomFont(row.metadata!.id); await refresh(); window.dispatchEvent(new Event(FONT_LIBRARY_CHANGE_EVENT)); }}><Trash2 size={15} /></button>}
                  </div>
                </div>
                <div className="desk-font-preview" style={{ fontFamily: `"${row.family}", serif` }}>{sample || row.family}</div>
                <div className="desk-font-card-foot"><span>{row.bundled ? <><Check size={12} /> {tr(language, { ro: 'Inclus · local', en: 'Bundled · local', it: 'Incluso · locale' })}</> : row.source === 'Imported' ? `${row.metadata?.fileName} · ${row.metadata?.format?.toUpperCase()}` : (systemFonts.length ? tr(language, { ro: 'Disponibil în sistem', en: 'Available on system', it: 'Disponibile nel sistema' }) : (isFontAvailable(row.family) ? tr(language, { ro: 'Probabil disponibil', en: 'Likely available', it: 'Probabilmente disponibile' }) : tr(language, { ro: 'Nu este instalat', en: 'Not installed', it: 'Non installato' })))}</span>{row.metadata?.postScriptName && <small>{row.metadata.postScriptName}</small>}</div>
              </article>
            ))}
          </div>
        </div>
        {status && <div className="desk-font-status" role="status">{status}</div>}
        {dragging && <div className="desk-font-drop-hint"><Download size={18} />{tr(language, { ro: 'Eliberează fonturile pentru import local', en: 'Drop fonts to import locally', it: 'Rilascia i font per importarli in locale' })}</div>}
      </div>
    </PanelModal>
  );
}
