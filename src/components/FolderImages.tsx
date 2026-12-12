import { useState } from 'react';
import { FolderOpen, ImageIcon, Star } from 'lucide-react';
import type { ScannedFolder, ScannedMediaFile } from '../types/media';
import { formatFileSize } from '../utils/format';
import { tr } from '../utils/i18n';

const favoritesKey = 'sapira.favorite-images.v1';
type Sort = 'name' | 'size' | 'format';

function loadFavorites(): ScannedMediaFile[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(favoritesKey) ?? '[]');
    return Array.isArray(value) ? value.filter((item) =>
      item?.kind === 'image' && typeof item.path === 'string' &&
      typeof item.name === 'string' && typeof item.ext === 'string' && typeof item.size === 'number'
    ) : [];
  } catch {
    return [];
  }
}

interface FolderImagesProps {
  folder: ScannedFolder | null;
  language: string;
  onSelect: (item: ScannedMediaFile) => void;
  onStartSlideshow: (items: ScannedMediaFile[]) => void;
  onOpenFolder: () => void;
}

export function FolderImages({ folder, language, onSelect, onStartSlideshow, onOpenFolder }: FolderImagesProps) {
  const [favorites, setFavorites] = useState(loadFavorites);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('name');
  const [saveError, setSaveError] = useState(false);
  const collator = new Intl.Collator(language, { numeric: true, sensitivity: 'base' });
  const favoritePaths = new Set(favorites.map(({ path }) => path));
  const images = folder?.items.filter((item) => item.kind === 'image') ?? [];
  const items = [...(favoritesOnly ? favorites : images)].sort((a, b) => {
    if (sort === 'size' && a.size !== b.size) return b.size - a.size;
    if (sort === 'format') return collator.compare(a.ext, b.ext) || collator.compare(a.name, b.name);
    return collator.compare(a.name, b.name);
  });

  const toggleFavorite = (item: ScannedMediaFile) => {
    const next = favorites.some(({ path }) => path === item.path)
      ? favorites.filter(({ path }) => path !== item.path)
      : [...favorites, item];
    try {
      localStorage.setItem(favoritesKey, JSON.stringify(next));
      setFavorites(next);
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  };

  return (
    <>
      <div className="drawer-toolbar">
        <button type="button" className="drawer-chip-btn" onClick={() => { setFavoritesOnly(false); onOpenFolder(); }}>
          <FolderOpen size={14} /> {tr(language, { ro: 'Deschide folder', en: 'Open folder', it: 'Apri cartella' })}
        </button>
        <button type="button" className={`drawer-chip-btn ${favoritesOnly ? 'accent' : ''}`} aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>
          <Star size={14} /> {tr(language, { ro: 'Favorite', en: 'Favorites', it: 'Preferiti' })} ({favorites.length})
        </button>
        <button type="button" className="drawer-chip-btn" disabled={items.length < 2} onClick={() => onStartSlideshow(items)}>
          {tr(language, { ro: 'Pornește prezentarea', en: 'Start slideshow', it: 'Avvia presentazione' })}
        </button>
      </div>
      <div className="folder-image-summary">
        <strong title={favoritesOnly ? undefined : folder?.path}>
          {favoritesOnly
            ? tr(language, { ro: 'Imagini favorite', en: 'Favorite images', it: 'Immagini preferite' })
            : folder?.name ?? tr(language, { ro: 'Imagini din folder', en: 'Folder images', it: 'Immagini cartella' })}
        </strong>
        <span>
          {items.length}{' '}
          {tr(language, {
            ro: items.length === 1 ? 'imagine' : 'imagini',
            en: items.length === 1 ? 'image' : 'images',
            it: items.length === 1 ? 'immagine' : 'immagini',
          })}
        </span>
        <label>
          {tr(language, { ro: 'Sortare', en: 'Sort by', it: 'Ordina per' })}
          <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
            <option value="name">{tr(language, { ro: 'Nume (A–Z)', en: 'Name (A–Z)', it: 'Nome (A–Z)' })}</option>
            <option value="size">{tr(language, { ro: 'Mărime (descrescător)', en: 'Size (largest first)', it: 'Dimensione (decrescente)' })}</option>
            <option value="format">{tr(language, { ro: 'Format', en: 'Format', it: 'Formato' })}</option>
          </select>
        </label>
      </div>
      {saveError && <p role="status">{tr(language, { ro: 'Favoritele nu au putut fi salvate.', en: 'Favorites could not be saved.', it: 'Impossibile salvare i preferiti.' })}</p>}
      {items.length ? (
        <ul className="queue-list folder-image-list">
          {items.map((item) => (
            <FolderImageRow key={item.path} item={item} language={language}
              favorite={favoritePaths.has(item.path)}
              onSelect={() => onSelect(item)} onFavorite={() => toggleFavorite(item)} />
          ))}
        </ul>
      ) : (
        <p className="folder-image-summary">
          {favoritesOnly ? tr(language, { ro: 'Nu ai imagini favorite.', en: 'No favorite images yet.', it: 'Nessuna immagine preferita.' }) :
            folder ? tr(language, { ro: 'Folderul nu conține imagini acceptate.', en: 'No supported images in this folder.', it: 'Nessuna immagine supportata in questa cartella.' }) :
            tr(language, { ro: 'Deschide un folder pentru a-i vedea imaginile.', en: 'Open a folder to see its images.', it: 'Apri una cartella per vederne le immagini.' })}
        </p>
      )}
    </>
  );
}

function FolderImageRow({ item, language, favorite, onSelect, onFavorite }: {
  item: ScannedMediaFile;
  language: string;
  favorite: boolean;
  onSelect: () => void;
  onFavorite: () => void;
}) {
  const [dimensions, setDimensions] = useState('');
  const [failed, setFailed] = useState(false);
  return (
    <li className="folder-image-row">
      <button type="button" className="folder-image-open" title={item.path} onClick={onSelect}>
        <span className="folder-image-thumb">
          {window.sapira && !failed ? (
            <img src={`${window.sapira.toMediaUrl(item.path)}&thumbnail=1`} alt="" loading="lazy"
              onLoad={({ currentTarget }) => setDimensions(`${currentTarget.naturalWidth} × ${currentTarget.naturalHeight}`)}
              onError={() => setFailed(true)} />
          ) : <ImageIcon size={18} />}
        </span>
        <span className="queue-item-info">
          <span className="queue-item-name">{item.name}</span>
          <span className="queue-item-meta">{[item.ext, dimensions, formatFileSize(item.size)].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      <button type="button" className="icon-btn" aria-label={`${tr(language, { ro: 'Imagine favorită', en: 'Favorite image', it: 'Immagine preferita' })}: ${item.name}`} aria-pressed={favorite} onClick={onFavorite}>
        <Star size={16} fill={favorite ? 'currentColor' : 'none'} />
      </button>
    </li>
  );
}
