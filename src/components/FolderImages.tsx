import { useState } from 'react';
import { FolderOpen, ImageIcon, Star } from 'lucide-react';
import type { ScannedFolder, ScannedMediaFile } from '../types/media';
import { formatFileSize } from '../utils/format';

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
  const ro = language === 'ro';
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
          <FolderOpen size={14} /> {ro ? 'Deschide folder' : 'Open folder'}
        </button>
        <button type="button" className={`drawer-chip-btn ${favoritesOnly ? 'accent' : ''}`} aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>
          <Star size={14} /> {ro ? 'Favorite' : 'Favorites'} ({favorites.length})
        </button>
        <button type="button" className="drawer-chip-btn" disabled={items.length < 2} onClick={() => onStartSlideshow(items)}>
          {ro ? 'Pornește prezentarea' : 'Start slideshow'}
        </button>
      </div>
      <div className="folder-image-summary">
        <strong title={favoritesOnly ? undefined : folder?.path}>
          {favoritesOnly ? (ro ? 'Imagini favorite' : 'Favorite images') : folder?.name ?? (ro ? 'Imagini din folder' : 'Folder images')}
        </strong>
        <span>{items.length} {ro ? (items.length === 1 ? 'imagine' : 'imagini') : (items.length === 1 ? 'image' : 'images')}</span>
        <label>
          {ro ? 'Sortare' : 'Sort by'}
          <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
            <option value="name">{ro ? 'Nume (A–Z)' : 'Name (A–Z)'}</option>
            <option value="size">{ro ? 'Mărime (descrescător)' : 'Size (largest first)'}</option>
            <option value="format">{ro ? 'Format' : 'Format'}</option>
          </select>
        </label>
      </div>
      {saveError && <p role="status">{ro ? 'Favoritele nu au putut fi salvate.' : 'Favorites could not be saved.'}</p>}
      {items.length ? (
        <ul className="queue-list folder-image-list">
          {items.map((item) => (
            <FolderImageRow key={item.path} item={item} ro={ro}
              favorite={favoritePaths.has(item.path)}
              onSelect={() => onSelect(item)} onFavorite={() => toggleFavorite(item)} />
          ))}
        </ul>
      ) : (
        <p className="folder-image-summary">
          {favoritesOnly ? (ro ? 'Nu ai imagini favorite.' : 'No favorite images yet.') :
            folder ? (ro ? 'Folderul nu conține imagini acceptate.' : 'No supported images in this folder.') :
            (ro ? 'Deschide un folder pentru a-i vedea imaginile.' : 'Open a folder to see its images.')}
        </p>
      )}
    </>
  );
}

function FolderImageRow({ item, ro, favorite, onSelect, onFavorite }: {
  item: ScannedMediaFile;
  ro: boolean;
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
            <img src={window.sapira.toMediaUrl(item.path)} alt="" loading="lazy"
              onLoad={({ currentTarget }) => setDimensions(`${currentTarget.naturalWidth} × ${currentTarget.naturalHeight}`)}
              onError={() => setFailed(true)} />
          ) : <ImageIcon size={18} />}
        </span>
        <span className="queue-item-info">
          <span className="queue-item-name">{item.name}</span>
          <span className="queue-item-meta">{[item.ext, dimensions, formatFileSize(item.size)].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      <button type="button" className="icon-btn" aria-label={`${ro ? 'Imagine favorită' : 'Favorite image'}: ${item.name}`} aria-pressed={favorite} onClick={onFavorite}>
        <Star size={16} fill={favorite ? 'currentColor' : 'none'} />
      </button>
    </li>
  );
}
