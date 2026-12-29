import { rememberColoring } from './overviewModel';
import { DeskButton, DeskSegments, DeskSearch } from '../SignatureControls';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  Folder,
  FolderInput,
  FolderPlus,
  Grid,
  ImagePlus,
  Info,
  List as ListIcon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import type { SapiraBookProject } from './booksStore';
import {
  ColoringImportError,
  DEFAULT_COLORING_RECIPE,
  addColoringImportIssue,
  addColoringMaterial,
  bytesToDataUrl,
  compareMaterialNamesNatural,
  createColoringCollection,
  defaultMaterialLabel,
  deleteColoringCollection,
  dismissColoringImportIssue,
  emptyColoringStudioData,
  evaluateColoringDiagnostic,
  findColoringAssetByHash,
  moveColoringMaterialsToCollection,
  normalizeUnicodeSearch,
  removeColoringMaterials,
  renameColoringCollection,
  reorderColoringCollections,
  reorderColoringMaterials,
  replaceColoringMaterialAsset,
  sanitizeColoringFileName,
  sha256HexBytes,
  sniffAndInspectColoringBytes,
  updateColoringMaterial,
  type ColoringAsset,
  type ColoringImportIssue,
  type ColoringImportIssueCode,
  type ColoringMaterial,
  type ColoringStudioData,
} from './coloringModel';
import { computeTarget300DpiGrid, convertColoringMaterialTo300DpiPng } from './coloringWorkshop';
import { SapiraSelect } from './SapiraSelect';

type SidebarScope = 'all' | 'attention' | 'unclassified' | string;
type SortMode = 'manual' | 'name-asc' | 'name-desc' | 'import-desc';
type FormatFilter = 'all' | 'png' | 'jpeg' | 'webp';
type StatusFilter = 'all' | 'READY' | 'ATTENTION';

interface ImportSummary {
  added: number;
  duplicatesSkipped: number;
  duplicatesLinked: number;
  rejected: number;
  canceled: boolean;
}

function formatBytes(bytes: number, language: SapiraLanguage): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString(language, { maximumFractionDigits: 1 })} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString(language, { maximumFractionDigits: 2 })} MB`;
}

function issueReasonLabel(code: ColoringImportIssueCode, language: SapiraLanguage): string {
  const map: Record<ColoringImportIssueCode, { ro: string; it: string; en: string }> = {
    EMPTY_FILE: { ro: 'Fișier gol (0 bytes)', it: 'File vuoto (0 byte)', en: 'Empty file (0 bytes)' },
    TOO_LARGE: { ro: 'Depășește limita de 20 MB per fișier', it: 'Supera il limite di 20 MB per file', en: 'Exceeds 20 MB per-file limit' },
    UNSUPPORTED_FORMAT: { ro: 'Format neacceptat (folosește PNG, JPEG sau WebP)', it: 'Formato non supportato (usa PNG, JPEG o WebP)', en: 'Unsupported format (use PNG, JPEG, or WebP)' },
    CORRUPT_IMAGE: { ro: 'Fișier imagine corupt sau trunchiat', it: 'Immagine corrotta o troncata', en: 'Corrupted or truncated image file' },
    DECODE_BOMB: { ro: 'Depășește limitele de siguranță (48 MP / 12000 px)', it: 'Supera i limiti di sicurezza (48 MP / 12000 px)', en: 'Exceeds safety limits (48 MP / 12000 px)' },
    DECODE_FAILED: { ro: 'Nu a putut fi decodat în browser', it: 'Impossibile decodificare l’immagine', en: 'Image decode failed' },
  };
  return tr(language, map[code]);
}

async function verifyBrowserDecode(dataUrl: string): Promise<boolean> {
  if (typeof Image === 'undefined') return true;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve((img.naturalWidth || img.width) > 0 && (img.naturalHeight || img.height) > 0);
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });
}

export function ColoringStudio({
  initialMaterialId,
  project,
  language,
  saveStateLabel,
  onChange,
  onExportBackup,
  onOpenMeta,
  onOpenFormat,
  onOpenWorkshop,
}: {
  project: SapiraBookProject;
  language: SapiraLanguage;
  saveStateLabel: string;
  onChange: (next: ColoringStudioData) => void;
  onExportBackup: () => void;
  onOpenMeta: () => void;
  onOpenFormat: () => void;
  initialMaterialId?: string;
  onOpenWorkshop: (materialId: string) => void;
}) {
  const data = project.coloringStudio || emptyColoringStudioData();
  const dataRef = useRef(data);
  dataRef.current = data;
  const projectIdRef = useRef(project.id);
  projectIdRef.current = project.id;

  const [scope, setScope] = useState<SidebarScope>('all');
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('manual');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedIssueId, setSelectedIssueId] = useState<string>('');
  const [lastAnchorId, setLastAnchorId] = useState<string>('');
  const [collapsed, setCollapsed] = useState({ left: false, right: false });
  const [newCollectionName, setNewCollectionName] = useState('');
  const [addingCollection, setAddingCollection] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dragMaterialId, setDragMaterialId] = useState<string>('');
  const [importProgress, setImportProgress] = useState<{ current: number; total: number; fileName: string } | null>(null);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [duplicatePolicy, setDuplicatePolicy] = useState<'ask' | 'skip' | 'link'>('ask');
  const [statusNotice, setStatusNotice] = useState('');
  const [converting300, setConverting300] = useState(false);
  const cancelImportRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetIdRef = useRef<string>('');

  // Reset transient UI state when switching projects
  useEffect(() => {
    cancelImportRef.current = true;
    setSelectedIds(initialMaterialId && data.materials.some(m=>m.id===initialMaterialId) ? [initialMaterialId] : []);
    setSelectedIssueId('');
    setImportProgress(null);
    setImportSummary(null);
    setStatusNotice('');
  }, [project.id]);

  // Precompute diagnostics per material (invalidates automatically when Book Design changes!)
  const diagnosticsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateColoringDiagnostic>>();
    for (const m of data.materials) {
      map.set(m.id, evaluateColoringDiagnostic(data.assets[m.assetRef], project.publicationDesign));
    }
    return map;
  }, [data.materials, data.assets, project.publicationDesign]);

  const selectedMaterialId = selectedIds[0];
  useEffect(() => {
    rememberColoring(project.id, 'coloring', selectedMaterialId);
  }, [project.id, selectedMaterialId]);

  const usedCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of data.pages || []) {
      if (p.kind === 'illustration' && p.materialId) {
        map.set(p.materialId, (map.get(p.materialId) || 0) + 1);
      }
    }
    return map;
  }, [data.pages]);

  const counts = useMemo(() => {
    let attention = data.importIssues.length;
    let unclassified = 0;
    const byCollection: Record<string, number> = {};
    for (const c of data.collections) byCollection[c.id] = 0;
    for (const m of data.materials) {
      const diag = diagnosticsById.get(m.id);
      if (diag && diag.status !== 'READY') attention++;
      if (!m.collectionId) unclassified++;
      else if (byCollection[m.collectionId] !== undefined) byCollection[m.collectionId]++;
    }
    return { all: data.materials.length, attention, unclassified, byCollection };
  }, [data.materials, data.collections, data.importIssues.length, diagnosticsById]);

  const sortedCollections = useMemo(
    () => [...data.collections].sort((a, b) => a.order - b.order),
    [data.collections],
  );

  const visibleMaterials = useMemo(() => {
    const q = normalizeUnicodeSearch(search);
    const filtered = data.materials.filter((m) => {
      const asset = data.assets[m.assetRef];
      const diag = diagnosticsById.get(m.id);
      if (scope === 'attention') {
        if (!diag || diag.status === 'READY') return false;
      } else if (scope === 'unclassified') {
        if (m.collectionId !== null) return false;
      } else if (scope !== 'all') {
        if (m.collectionId !== scope) return false;
      }
      if (formatFilter === 'png' && asset?.mime !== 'image/png') return false;
      if (formatFilter === 'jpeg' && asset?.mime !== 'image/jpeg') return false;
      if (formatFilter === 'webp' && asset?.mime !== 'image/webp') return false;
      if (statusFilter !== 'all' && diag?.status !== statusFilter) return false;
      if (q) {
        const hay = normalizeUnicodeSearch(`${m.label} ${m.originalFileName} ${m.notes}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'manual') return filtered.sort((a, b) => a.order - b.order);
    if (sortMode === 'name-asc') return filtered.sort((a, b) => compareMaterialNamesNatural(a.label, b.label, language));
    if (sortMode === 'name-desc') return filtered.sort((a, b) => compareMaterialNamesNatural(b.label, a.label, language));
    return filtered.sort((a, b) => b.createdAt - a.createdAt);
  }, [data.materials, data.assets, diagnosticsById, scope, formatFilter, statusFilter, search, sortMode, language]);

  const canManualReorder = sortMode === 'manual' && !search.trim() && formatFilter === 'all' && statusFilter === 'all' && scope !== 'attention';

  const commit = useCallback((next: ColoringStudioData) => {
    dataRef.current = next;
    onChange(next);
  }, [onChange]);

  const handleImportFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    const startedProjectId = projectIdRef.current;
    cancelImportRef.current = false;
    setImportSummary(null);
    setStatusNotice('');

    let working = dataRef.current;
    let added = 0;
    let duplicatesSkipped = 0;
    let duplicatesLinked = 0;
    let rejected = 0;
    let canceled = false;
    let batchDupChoice: 'ask' | 'skip' | 'link' = duplicatePolicy;

    const targetCollectionId = scope !== 'all' && scope !== 'attention' && scope !== 'unclassified' ? scope : null;

    for (let i = 0; i < files.length; i++) {
      if (cancelImportRef.current || projectIdRef.current !== startedProjectId) {
        canceled = true;
        break;
      }
      const file = files[i];
      const safeName = sanitizeColoringFileName(file.name);
      setImportProgress({ current: i + 1, total: files.length, fileName: safeName });

      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const inspected = sniffAndInspectColoringBytes(bytes);
        const sha = await sha256HexBytes(bytes);
        const existingAsset = findColoringAssetByHash(working, sha);

        if (existingAsset) {
          let action: 'skip' | 'link' = batchDupChoice === 'link' ? 'link' : 'skip';
          if (batchDupChoice === 'ask') {
            const linkDuplicate = window.confirm(tr(language, {
              ro: `Fișierul „${safeName}” are conținut identic (SHA-256) cu o ilustrație deja importată.\n\nOK = Adaugă referință separată (fără a duplica bytes)\nAnulează = Sari peste duplicat`,
              it: `Il file “${safeName}” ha contenuto identico (SHA-256) a un’illustrazione già importata.\n\nOK = Aggiungi riferimento separato (senza duplicare byte)\nAnnulla = Salta duplicato`,
              en: `File “${safeName}” has identical content (SHA-256) to an already imported illustration.\n\nOK = Add separate reference (reuses same bytes)\nCancel = Skip duplicate`,
            }));
            action = linkDuplicate ? 'link' : 'skip';
            if (files.length > 3) batchDupChoice = action;
          }
          if (action === 'skip') {
            duplicatesSkipped++;
            continue;
          }
          const res = addColoringMaterial(working, existingAsset, {
            originalFileName: safeName,
            collectionId: targetCollectionId,
          });
          working = res.data;
          duplicatesLinked++;
          continue;
        }

        const dataUrl = bytesToDataUrl(bytes, inspected.mime);
        const decodedOk = await verifyBrowserDecode(dataUrl);
        if (!decodedOk) {
          throw new ColoringImportError('DECODE_FAILED', inspected.mime);
        }

        const asset: ColoringAsset = {
          id: `col-asset-${sha.slice(0, 24)}`,
          sha256: sha,
          mime: inspected.mime,
          byteLength: inspected.byteLength,
          rawWidthPx: inspected.rawWidthPx,
          rawHeightPx: inspected.rawHeightPx,
          widthPx: inspected.widthPx,
          heightPx: inspected.heightPx,
          exifOrientation: inspected.exifOrientation,
          hasAlpha: inspected.hasAlpha,
          colorModel: inspected.colorModel,
          declaredDpiX: inspected.declaredDpiX,
          declaredDpiY: inspected.declaredDpiY,
          dataUrl,
          importedAt: Date.now(),
        };
        const res = addColoringMaterial(working, asset, {
          originalFileName: safeName,
          collectionId: targetCollectionId,
        });
        working = res.data;
        added++;
      } catch (err) {
        rejected++;
        const reason: ColoringImportIssueCode = err instanceof ColoringImportError ? err.reasonCode : 'DECODE_FAILED';
        const mime = err instanceof ColoringImportError ? err.detectedMime : null;
        working = addColoringImportIssue(working, {
          fileName: safeName,
          reasonCode: reason,
          byteLength: file.size || 0,
          detectedMime: mime,
        });
      }

      // Yield periodically during large imports so UI stays responsive
      if (i % 8 === 7) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (projectIdRef.current === startedProjectId) {
      commit(working);
      setImportProgress(null);
      setImportSummary({ added, duplicatesSkipped, duplicatesLinked, rejected, canceled });
    }
  }, [commit, duplicatePolicy, language, scope]);

  const handleReplaceFile = async (file: File | null) => {
    const targetId = replaceTargetIdRef.current;
    if (!file || !targetId) return;
    const mat = dataRef.current.materials.find((m) => m.id === targetId);
    if (!mat) return;
    setStatusNotice('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const inspected = sniffAndInspectColoringBytes(bytes);
      const sha = await sha256HexBytes(bytes);
      const dataUrl = bytesToDataUrl(bytes, inspected.mime);
      const decodedOk = await verifyBrowserDecode(dataUrl);
      if (!decodedOk) throw new ColoringImportError('DECODE_FAILED', inspected.mime);

      const safeName = sanitizeColoringFileName(file.name);
      const confirmReplace = window.confirm(tr(language, {
        ro: `Înlocuiești fișierul pentru „${mat.label}” cu „${safeName}” (${inspected.widthPx}×${inspected.heightPx} px)?\nID-ul materialului, colecția și ordinea rămân neschimbate. Fișierul sursă de pe disc nu este modificat.`,
        it: `Sostituire il file per “${mat.label}” con “${safeName}” (${inspected.widthPx}×${inspected.heightPx} px)?\nID, collezione e ordine restano invariati.`,
        en: `Replace the file for “${mat.label}” with “${safeName}” (${inspected.widthPx}×${inspected.heightPx} px)?\nMaterial ID, collection, and order stay intact. Source files on disk are never modified.`,
      }));
      if (!confirmReplace) return;

      const rename = window.confirm(tr(language, {
        ro: `Vrei să actualizezi și eticheta la „${defaultMaterialLabel(safeName)}”?\n(Anulează = păstrează eticheta „${mat.label}”)`,
        it: `Vuoi aggiornare anche l’etichetta a “${defaultMaterialLabel(safeName)}”?\n(Annulla = mantieni “${mat.label}”)`,
        en: `Also update the display label to “${defaultMaterialLabel(safeName)}”?\n(Cancel = keep “${mat.label}”)`,
      }));

      const newAsset: ColoringAsset = {
        id: `col-asset-${sha.slice(0, 24)}`,
        sha256: sha,
        mime: inspected.mime,
        byteLength: inspected.byteLength,
        rawWidthPx: inspected.rawWidthPx,
        rawHeightPx: inspected.rawHeightPx,
        widthPx: inspected.widthPx,
        heightPx: inspected.heightPx,
        exifOrientation: inspected.exifOrientation,
        hasAlpha: inspected.hasAlpha,
        colorModel: inspected.colorModel,
        declaredDpiX: inspected.declaredDpiX,
        declaredDpiY: inspected.declaredDpiY,
        dataUrl,
        importedAt: Date.now(),
      };
      const next = replaceColoringMaterialAsset(dataRef.current, targetId, newAsset, {
        originalFileName: safeName,
        renameTo: rename ? defaultMaterialLabel(safeName) : undefined,
      });
      commit(next);
      setStatusNotice(tr(language, { ro: 'Material înlocuit atomic. ID-ul logic a fost păstrat.', it: 'Materiale sostituito atomicamente.', en: 'Material replaced atomically. Logical ID preserved.' }));
    } catch (err) {
      const code: ColoringImportIssueCode = err instanceof ColoringImportError ? err.reasonCode : 'DECODE_FAILED';
      setStatusNotice(`${tr(language, { ro: 'Înlocuirea a eșuat (materialul vechi a rămas intact):', it: 'Sostituzione fallita (originale intatto):', en: 'Replace failed (existing material kept intact):' })} ${issueReasonLabel(code, language)}`);
    }
  };

  const selection = new Set(selectedIds);
  const allVisibleSelected = visibleMaterials.length > 0 && visibleMaterials.every(m => selection.has(m.id));
  const selectMaterial = (id: string, event: React.MouseEvent | React.KeyboardEvent, toggle = false) => {
    setSelectedIssueId('');
    if (event.shiftKey && lastAnchorId) {
      const ids = visibleMaterials.map((m) => m.id);
      const a = ids.indexOf(lastAnchorId);
      const b = ids.indexOf(id);
      if (a >= 0 && b >= 0) {
        const [start, end] = a < b ? [a, b] : [b, a];
        setSelectedIds(ids.slice(start, end + 1));
        return;
      }
    }
    if (toggle || event.metaKey || event.ctrlKey) {
      setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
      setLastAnchorId(id);
      return;
    }
    setSelectedIds([id]);
    setLastAnchorId(id);
  };

  const selectedMaterial: ColoringMaterial | null =
    selectedIds.length === 1 ? data.materials.find((m) => m.id === selectedIds[0]) || null : null;
  const selectedAsset: ColoringAsset | undefined = selectedMaterial ? data.assets[selectedMaterial.assetRef] : undefined;
  const selectedDiag = selectedMaterial ? diagnosticsById.get(selectedMaterial.id) : undefined;
  const selected300Plan = useMemo(
    () => (selectedAsset ? computeTarget300DpiGrid(selectedAsset.widthPx, selectedAsset.heightPx, project.publicationDesign, 300) : null),
    [selectedAsset, project.publicationDesign],
  );
  const selectedIssue: ColoringImportIssue | null =
    selectedIssueId ? data.importIssues.find((i) => i.id === selectedIssueId) || null : null;

  const handleConvertSelectedToPng300 = async (mode: 'add-to-project' | 'export-disk') => {
    if (!selectedMaterial || !selectedAsset || converting300) return;
    setConverting300(true);
    setStatusNotice('');
    try {
      const recipe = selectedMaterial.editRecipe || DEFAULT_COLORING_RECIPE;
      const result = await convertColoringMaterialTo300DpiPng(
        selectedAsset.dataUrl,
        recipe,
        project.publicationDesign,
        { reconstructLineArt: true },
      );
      const baseName = defaultMaterialLabel(selectedMaterial.label || selectedMaterial.originalFileName);
      const fileName = `${baseName}-300dpi.png`;

      if (mode === 'export-disk') {
        if (window.sapira?.saveEditedImage) {
          const ok = await window.sapira.saveEditedImage({ data: result.bytes, name: fileName, format: 'png' });
          if (ok) {
            setStatusNotice(tr(language, {
              ro: `Exportat PNG 300 DPI (${result.widthPx}×${result.heightPx} px, pHYs 300 DPI).`,
              it: `Esportato PNG 300 DPI (${result.widthPx}×${result.heightPx} px, pHYs 300 DPI).`,
              en: `Exported 300 DPI PNG (${result.widthPx}×${result.heightPx} px, 300 DPI pHYs).`,
            }));
          }
        } else {
          const url = URL.createObjectURL(new Blob([result.bytes as BlobPart], { type: 'image/png' }));
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.click();
          URL.revokeObjectURL(url);
          setStatusNotice(tr(language, {
            ro: `Descărcat PNG 300 DPI (${result.widthPx}×${result.heightPx} px).`,
            it: `Scaricato PNG 300 DPI (${result.widthPx}×${result.heightPx} px).`,
            en: `Downloaded 300 DPI PNG (${result.widthPx}×${result.heightPx} px).`,
          }));
        }
        return;
      }

      // Add lossless 300 DPI PNG as a new material in the same collection (keeping the original 100% immutable!)
      const inspected = sniffAndInspectColoringBytes(result.bytes);
      const sha = await sha256HexBytes(result.bytes);
      const newAsset: ColoringAsset = {
        id: `col-asset-${sha.slice(0, 24)}`,
        sha256: sha,
        mime: 'image/png',
        byteLength: result.bytes.byteLength,
        rawWidthPx: inspected.rawWidthPx,
        rawHeightPx: inspected.rawHeightPx,
        widthPx: inspected.widthPx,
        heightPx: inspected.heightPx,
        hasAlpha: inspected.hasAlpha,
        colorModel: inspected.colorModel,
        declaredDpiX: inspected.declaredDpiX,
        declaredDpiY: inspected.declaredDpiY,
        dataUrl: result.dataUrl,
        importedAt: Date.now(),
      };
      const added = addColoringMaterial(dataRef.current, newAsset, {
        originalFileName: fileName,
        label: `${baseName} · 300 DPI`,
        collectionId: selectedMaterial.collectionId,
        notes: result.reconstructed
          ? tr(language, { ro: `Re-conturat linie PNG 300 DPI din sursă ~${result.plan.sourceEffectivePpi} PPI.`, it: `Ricostruito linea PNG 300 DPI da sorgente ~${result.plan.sourceEffectivePpi} PPI.`, en: `Line-art reconstructed to 300 DPI PNG from ~${result.plan.sourceEffectivePpi} PPI source.` })
          : tr(language, { ro: 'Convertit lossless în PNG 300 DPI nativ.', it: 'Convertito lossless in PNG 300 DPI nativo.', en: 'Losslessly converted to native 300 DPI PNG.' }),
      });
      commit(added.data);
      setSelectedIds([added.material.id]);
      setStatusNotice(tr(language, {
        ro: `Creat „${added.material.label}” (${result.widthPx}×${result.heightPx} px · 300 DPI (metadate)). Originalul a rămas intact.`,
        it: `Creato “${added.material.label}” (${result.widthPx}×${result.heightPx} px · 300 DPI). Originale intatto.`,
        en: `Created “${added.material.label}” (${result.widthPx}×${result.heightPx} px · true 300 DPI). Original kept intact.`,
      }));
    } catch {
      setStatusNotice(tr(language, { ro: 'Conversia în PNG 300 DPI a eșuat.', it: 'Conversione PNG 300 DPI non riuscita.', en: '300 DPI PNG conversion failed.' }));
    } finally {
      setConverting300(false);
    }
  };

  const confirmRemoveSelected = () => {
    if (!selectedIds.length) return;
    const ok = window.confirm(tr(language, {
      ro: `Elimini ${selectedIds.length} material(e) din acest proiect? Fișierele originale de pe disc nu vor fi șterse.`,
      it: `Rimuovere ${selectedIds.length} materiali da questo progetto? I file originali su disco non verranno eliminati.`,
      en: `Remove ${selectedIds.length} material(s) from this project? Original files on disk will never be deleted.`,
    }));
    if (!ok) return;
    commit(removeColoringMaterials(data, selectedIds));
    setSelectedIds([]);
  };

  const handleCreateCollection = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newCollectionName.trim()) return;
    const res = createColoringCollection(data, newCollectionName);
    commit(res.data);
    setNewCollectionName('');
    setAddingCollection(false);
    setScope(res.collection.id);
  };

  const handleDeleteCollection = (colId: string, colName: string) => {
    const ok = window.confirm(tr(language, {
      ro: `Ștergi colecția „${colName}”? Toate materialele din ea vor fi mutate în „Neclasificate”, fără pierdere de fișiere.`,
      it: `Eliminare la collezione “${colName}”? Tutti i materiali verranno spostati in “Non classificati”, senza perdere file.`,
      en: `Delete collection “${colName}”? All its materials will move to “Unclassified” with zero data loss.`,
    }));
    if (!ok) return;
    commit(deleteColoringCollection(data, colId));
    if (scope === colId) setScope('all');
  };

  return (
    <section
      className={`desk-coloring-studio sig-library${dragOver ? ' is-drag-over' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        setDragOver(false);
        if (e.dataTransfer.files?.length) {
          if (importProgress) { e.preventDefault(); return; }
          e.preventDefault();
          void handleImportFiles(e.dataTransfer.files);
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        hidden
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        onChange={(e) => {
          if (e.target.files?.length) void handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        hidden
        onChange={(e) => {
          void handleReplaceFile(e.target.files?.[0] || null);
          e.target.value = '';
        }}
      />

      <header className="desk-coloring-head">
        <div className="desk-coloring-head-title">
          <span className="desk-coloring-badge">{tr(language, { ro: 'CARTE DE COLORAT', it: 'LIBRO DA COLORARE', en: 'COLORING BOOK' })}</span>
          <h1>{project.title}</h1>
          <small>{project.author || tr(language, { ro: 'Autor nespecificat', it: 'Autore non indicato', en: 'Author not set' })} · {saveStateLabel}</small>
        </div>
        <div className="desk-coloring-head-actions">
          <DeskButton tone="primary" disabled={!!importProgress} aria-busy={!!importProgress} onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} />{tr(language, { ro: 'Importă ilustrații', it: 'Importa illustrazioni', en: 'Import illustrations' })}
          </DeskButton>
          <DeskButton disabled={!!importProgress} aria-busy={!!importProgress} onClick={() => folderInputRef.current?.click()} title={tr(language, { ro: 'Importă un folder local cu imagini PNG/JPEG', it: 'Importa una cartella locale PNG/JPEG', en: 'Import a local folder of PNG/JPEG images' })}>
            <FolderInput size={14} />{tr(language, { ro: 'Importă folder', it: 'Importa cartella', en: 'Import folder' })}
          </DeskButton>
          <button type="button" className="sp-btn is-sm" onClick={onExportBackup} title={tr(language, { ro: 'Salvează backup portabil .spb', it: 'Salva backup portatile .spb', en: 'Save portable .spb backup' })}>
            <Download size={14} />.spb
          </button>
          <button type="button" className="sp-btn is-sm" onClick={onOpenMeta}>
            <Info size={14} />{tr(language, { ro: 'Detalii', it: 'Dettagli', en: 'Details' })}
          </button>
          <DeskButton iconLabel={tr(language, { ro: 'Panou colecții', it: 'Pannello collezioni', en: 'Toggle collections panel' })} aria-pressed={!collapsed.left} onClick={() => setCollapsed((c) => ({ ...c, left: !c.left }))}>
            {collapsed.left ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </DeskButton>
          <DeskButton iconLabel={tr(language, { ro: 'Inspector', it: 'Ispettore', en: 'Toggle inspector' })} aria-pressed={!collapsed.right} onClick={() => setCollapsed((c) => ({ ...c, right: !c.right }))}>
            {collapsed.right ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
          </DeskButton>
        </div>
      </header>

      <div className={`desk-coloring-body${collapsed.left ? ' is-left-collapsed' : ''}${collapsed.right ? ' is-right-collapsed' : ''}`}>
        {!collapsed.left && (
          <aside className="desk-coloring-sidebar" aria-label={tr(language, { ro: 'Colecții materiale', it: 'Collezioni materiali', en: 'Material collections' })}>
            <div className="desk-coloring-nav-group">
              <button type="button" aria-pressed={scope === 'all'} className={scope === 'all' ? 'is-active' : ''} onClick={() => { setScope('all'); setSelectedIssueId(''); }}>
                <span>{tr(language, { ro: 'Toate materialele', it: 'Tutti i materiali', en: 'All materials' })}</span>
                <b>{counts.all}</b>
              </button>
              <button type="button" className={`${scope === 'attention' ? 'is-active' : ''}${counts.attention > 0 ? ' is-warn' : ''}`} onClick={() => setScope('attention')}>
                <span><AlertTriangle size={13} />{tr(language, { ro: 'Necesită atenție', it: 'Richiede attenzione', en: 'Needs attention' })}</span>
                <b>{counts.attention}</b>
              </button>
              <button type="button" aria-pressed={scope === 'unclassified'} className={scope === 'unclassified' ? 'is-active' : ''} onClick={() => { setScope('unclassified'); setSelectedIssueId(''); }}>
                <span>{tr(language, { ro: 'Neclasificate', it: 'Non classificati', en: 'Unclassified' })}</span>
                <b>{counts.unclassified}</b>
              </button>
            </div>

            <div className="desk-coloring-col-head">
              <strong>{tr(language, { ro: 'Colecții', it: 'Collezioni', en: 'Collections' })}</strong>
              <button type="button" className="sp-icon-btn" title={tr(language, { ro: 'Colecție nouă', it: 'Nuova collezione', en: 'New collection' })} onClick={() => setAddingCollection((v) => !v)}>
                <FolderPlus size={14} />
              </button>
            </div>

            {addingCollection && (
              <form className="desk-coloring-col-form" onSubmit={handleCreateCollection}>
                <input
                  autoFocus
                  maxLength={100}
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder={tr(language, { ro: 'Nume colecție…', it: 'Nome collezione…', en: 'Collection name…' })}
                />
                <button type="submit" className="sp-btn is-sm is-primary"><Check size={13} /></button>
                <button type="button" className="sp-btn is-sm" aria-label={tr(language,{ro:'Anulează',it:'Annulla',en:'Cancel'})} onClick={() => setAddingCollection(false)}><X size={13} /></button>
              </form>
            )}

            <div className="desk-coloring-col-list">
              {sortedCollections.map((col, idx) => (
                <div key={col.id} className={`desk-coloring-col-row${scope === col.id ? ' is-active' : ''}`}>
                  <button type="button" className="desk-coloring-col-btn" aria-pressed={scope === col.id} onClick={() => { setScope(col.id); setSelectedIssueId(''); }}>
                    <Folder size={13} />
                    <span>{col.name}</span>
                    <b>{counts.byCollection[col.id] || 0}</b>
                  </button>
                  <div className="desk-coloring-col-actions">
                    <button type="button" disabled={idx === 0} title={tr(language, { ro: 'Mută sus', it: 'Sposta su', en: 'Move up' })} onClick={() => commit(reorderColoringCollections(data, col.id, -1))}><ArrowUp size={11} /></button>
                    <button type="button" disabled={idx === sortedCollections.length - 1} title={tr(language, { ro: 'Mută jos', it: 'Sposta giù', en: 'Move down' })} onClick={() => commit(reorderColoringCollections(data, col.id, 1))}><ArrowDown size={11} /></button>
                    <button type="button" title={tr(language, { ro: 'Redenumește', it: 'Rinomina', en: 'Rename' })} onClick={() => {
                      const nextName = window.prompt(tr(language, { ro: 'Nume nou pentru colecție', it: 'Nuovo nome collezione', en: 'New collection name' }), col.name);
                      if (nextName?.trim()) commit(renameColoringCollection(data, col.id, nextName));
                    }}><Edit3 size={11} /></button>
                    <button type="button" title={tr(language, { ro: 'Șterge colecția', it: 'Elimina collezione', en: 'Delete collection' })} onClick={() => handleDeleteCollection(col.id, col.name)}><Trash2 size={11} /></button>
                  </div>
                </div>
              ))}
              {!sortedCollections.length && (
                <p className="desk-coloring-hint">{tr(language, { ro: 'Creează colecții pentru a-ți grupa ilustrațiile (ex. Animale, Peisaje).', it: 'Crea collezioni per organizzare le tue illustrazioni.', en: 'Create collections to organize your illustrations.' })}</p>
              )}
            </div>

            <div className="desk-coloring-sidebar-foot">
              <div className="desk-coloring-field">
                <span>{tr(language, { ro: 'Duplicate SHA-256', it: 'Duplicati SHA-256', en: 'SHA-256 duplicates' })}</span>
                <SapiraSelect
                  value={duplicatePolicy}
                  ariaLabel={tr(language, { ro: 'Duplicate SHA-256', it: 'Duplicati SHA-256', en: 'SHA-256 duplicates' })}
                  options={[
                    { value: 'ask', label: tr(language, { ro: 'Întreabă', it: 'Chiedi', en: 'Ask' }) },
                    { value: 'skip', label: tr(language, { ro: 'Sari peste', it: 'Salta', en: 'Skip' }) },
                    { value: 'link', label: tr(language, { ro: 'Referință separată', it: 'Riferimento separato', en: 'Separate ref' }) },
                  ]}
                  onChange={(v) => setDuplicatePolicy(v as 'ask' | 'skip' | 'link')}
                />
              </div>
            </div>
          </aside>
        )}

        <main className="desk-coloring-main">
          {importProgress && (
            <div className="desk-coloring-banner is-progress" role="status">
              <span>{tr(language, { ro: `Import ${importProgress.current}/${importProgress.total}: ${importProgress.fileName}`, it: `Importazione ${importProgress.current}/${importProgress.total}: ${importProgress.fileName}`, en: `Importing ${importProgress.current}/${importProgress.total}: ${importProgress.fileName}` })}</span>
              <button type="button" className="sp-btn is-sm" onClick={() => { cancelImportRef.current = true; }}>{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Cancel' })}</button>
            </div>
          )}

          {importSummary && (
            <div className="desk-coloring-banner" role="status">
              <span>
                {tr(language, {
                  ro: `Import încheiat: ${importSummary.added} adăugate · ${importSummary.duplicatesLinked} referințe duplicate · ${importSummary.duplicatesSkipped} duplicate omise · ${importSummary.rejected} respinse${importSummary.canceled ? ' (anulat)' : ''}.`,
                  it: `Importazione completata: ${importSummary.added} aggiunte · ${importSummary.duplicatesLinked} riferimenti duplicati · ${importSummary.duplicatesSkipped} duplicati saltati · ${importSummary.rejected} respinte${importSummary.canceled ? ' (annullato)' : ''}.`,
                  en: `Import finished: ${importSummary.added} added · ${importSummary.duplicatesLinked} duplicate refs · ${importSummary.duplicatesSkipped} skipped · ${importSummary.rejected} rejected${importSummary.canceled ? ' (canceled)' : ''}.`,
                })}
              </span>
              <button type="button" className="sp-icon-btn" title={tr(language,{ro:"Închide",it:"Chiudi",en:"Close"})} onClick={() => setImportSummary(null)}><X size={14} /></button>
            </div>
          )}

          {statusNotice && (
            <div className="desk-coloring-banner" role="status">
              <span>{statusNotice}</span>
              <button type="button" className="sp-icon-btn" title={tr(language,{ro:"Închide",it:"Chiudi",en:"Close"})} onClick={() => setStatusNotice('')}><X size={14} /></button>
            </div>
          )}

          <div className="desk-coloring-toolbar">
            <DeskSearch label={tr(language, { ro: 'Caută ilustrații…', it: 'Cerca illustrazioni…', en: 'Search illustrations…' })} value={search} onChange={setSearch} />
            <SapiraSelect
              className="is-auto"
              value={formatFilter}
              ariaLabel="Format"
              options={[
                { value: 'all', label: tr(language, { ro: 'Toate formatele', it: 'Tutti i formati', en: 'All formats' }) },
                { value: 'png', label: 'PNG' },
                { value: 'jpeg', label: 'JPEG' },
                { value: 'webp', label: 'WebP' },
              ]}
              onChange={(v) => setFormatFilter(v as FormatFilter)}
            />
            <SapiraSelect
              className="is-auto"
              value={statusFilter}
              ariaLabel="Status"
              options={[
                { value: 'all', label: tr(language, { ro: 'Toate stările', it: 'Tutti gli stati', en: 'All statuses' }) },
                { value: 'READY', label: tr(language, { ro: 'Verificate (OK)', it: 'Verificate (OK)', en: 'Ready (OK)' }) },
                { value: 'ATTENTION', label: tr(language, { ro: 'Cu atenționare', it: 'Con avviso', en: 'Needs attention' }) },
              ]}
              onChange={(v) => setStatusFilter(v as StatusFilter)}
            />
            <SapiraSelect
              className="is-auto"
              value={sortMode}
              ariaLabel="Sort"
              options={[
                { value: 'manual', label: tr(language, { ro: 'Ordine manuală', it: 'Ordine manuale', en: 'Manual order' }) },
                { value: 'name-asc', label: tr(language, { ro: 'Nume A–Z (natural)', it: 'Nome A–Z (naturale)', en: 'Name A–Z (natural)' }) },
                { value: 'name-desc', label: tr(language, { ro: 'Nume Z–A', it: 'Nome Z–A', en: 'Name Z–A' }) },
                { value: 'import-desc', label: tr(language, { ro: 'Importate recent', it: 'Importate di recente', en: 'Recently imported' }) },
              ]}
              onChange={(v) => setSortMode(v as SortMode)}
            />
            <DeskSegments<'grid' | 'list'> label={tr(language, {ro:'Afișare', it:'Vista', en:'View'})}
              value={viewMode} onChange={setViewMode} options={[
                {id:'grid', label:tr(language, {ro:'Grilă', it:'Griglia', en:'Grid'}), icon:<Grid size={16}/>},
                {id:'list', label:tr(language, {ro:'Listă', it:'Elenco', en:'List'}), icon:<ListIcon size={16}/>},
              ]} />
          </div>
          <div className="sig-results">
            <span aria-live="polite">{tr(language, {ro:'Ilustrații', it:'Illustrazioni', en:'Illustrations'})} · {visibleMaterials.length}</span>
            {visibleMaterials.length > 0 && (
              <button
                type="button"
                className="sp-btn is-sm"
                onClick={() => setSelectedIds(allVisibleSelected ? [] : visibleMaterials.map((m) => m.id))}
              >
                <CheckSquare size={13} />{allVisibleSelected ? tr(language, { ro: 'Deselectează', it: 'Deseleziona', en: 'Deselect' }) : tr(language, { ro: 'Selectează tot', it: 'Seleziona tutto', en: 'Select all' })}
              </button>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="desk-coloring-bulk-bar">
              <strong>{selectedIds.length} {tr(language, { ro: 'selectate', it: 'selezionate', en: 'selected' })}</strong>
              <SapiraSelect
                className="is-auto is-compact"
                value=""
                placeholder={tr(language, { ro: 'Mută în colecție…', it: 'Sposta in collezione…', en: 'Move to collection…' })}
                ariaLabel={tr(language, { ro: 'Mută în colecție', it: 'Sposta in collezione', en: 'Move to collection' })}
                options={[
                  { value: '__none__', label: tr(language, { ro: 'Neclasificate', it: 'Non classificati', en: 'Unclassified' }) },
                  ...sortedCollections.map((c) => ({ value: c.id, label: c.name })),
                ]}
                onChange={(val) => {
                  if (!val) return;
                  commit(moveColoringMaterialsToCollection(data, selectedIds, val === '__none__' ? null : val));
                }}
              />
              <button type="button" className="sp-btn is-sm desk-scan-danger-btn" onClick={confirmRemoveSelected}>
                <Trash2 size={13} />{tr(language, { ro: 'Elimină din proiect', it: 'Rimuovi dal progetto', en: 'Remove from project' })}
              </button>
              <button type="button" className="sp-btn is-sm" onClick={() => setSelectedIds([])}>{tr(language, { ro: 'Golește selecția', it: 'Annulla selezione', en: 'Clear' })}</button>
            </div>
          )}

          {scope === 'attention' && data.importIssues.length > 0 && (
            <section className="desk-coloring-issues">
              <h3>{tr(language, { ro: `Fișiere neimportate (${data.importIssues.length})`, it: `File non importati (${data.importIssues.length})`, en: `Unimported files (${data.importIssues.length})` })}</h3>
              {data.importIssues.map((issue) => (
                <div
                  key={issue.id}
                  className={`desk-coloring-issue-row${selectedIssueId === issue.id ? ' is-selected' : ''}`}
                  onClick={() => { setSelectedIssueId(issue.id); setSelectedIds([]); }}
                >
                  <AlertTriangle size={14} />
                  <div>
                    <strong>{issue.fileName}</strong>
                    <small>{tr(language, { ro: 'Neimportat', it: 'Non importato', en: 'Unimported' })} · {issueReasonLabel(issue.reasonCode, language)}</small>
                  </div>
                  <button type="button" className="sp-btn is-sm" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}>
                    <RefreshCw size={12} />{tr(language, { ro: 'Reîncearcă', it: 'Riprova', en: 'Retry' })}
                  </button>
                  <button type="button" className="sp-icon-btn" title={tr(language, { ro: 'Elimină înregistrarea', it: 'Rimuovi avviso', en: 'Dismiss record' })} onClick={(e) => { e.stopPropagation(); commit(dismissColoringImportIssue(data, issue.id)); if (selectedIssueId === issue.id) setSelectedIssueId(''); }}>
                    <X size={13} />
                  </button>
                </div>
              ))}
            </section>
          )}

          {data.materials.length === 0 && (scope !== 'attention' || data.importIssues.length === 0) ? (
            <div className="desk-coloring-empty">
              <ImagePlus size={36} />
              <h2>{tr(language, { ro: 'Spațiul tău de ilustrații este gol.', it: 'Il tuo spazio illustrazioni è vuoto.', en: 'Your illustration workspace is empty.' })}</h2>
              <p>{tr(language, { ro: 'Importă propriile fișiere PNG sau JPEG locale prin butonul de mai jos sau trage-le aici. Nu preîncărcăm imagini de stock sau pagini fictive.', it: 'Importa i tuoi file PNG o JPEG locali con il pulsante qui sotto o trascinali qui. Nessuna immagine stock o pagina fittizia.', en: 'Import your own local PNG or JPEG files below or drag them here. No stock art or fictional pages are preloaded.' })}</p>
              <div className="desk-coloring-empty-actions">
                <button type="button" className="sp-btn is-primary" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={15} />{tr(language, { ro: 'Importă ilustrații (PNG / JPEG / WebP)', it: 'Importa illustrazioni (PNG / JPEG / WebP)', en: 'Import illustrations (PNG / JPEG / WebP)' })}
                </button>
                <button type="button" className="sp-btn" onClick={onOpenFormat}>
                  {tr(language, { ro: 'Verifică formatul cărții', it: 'Verifica formato libro', en: 'Review book format' })}
                </button>
              </div>
            </div>
          ) : visibleMaterials.length === 0 && !(scope === 'attention' && data.importIssues.length > 0) ? (
            <div className="desk-coloring-empty is-compact">
              <p>{tr(language, { ro: 'Niciun material nu corespunde filtrelor curente.', it: 'Nessun materiale corrisponde ai filtri attuali.', en: 'No materials match the current filters.' })}</p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="desk-coloring-grid" role="list">
              {visibleMaterials.map((m, idx) => {
                const asset = data.assets[m.assetRef];
                const diag = diagnosticsById.get(m.id);
                const selected = selection.has(m.id);
                const usedCount = usedCounts.get(m.id) || 0;
                const colName = m.collectionId ? data.collections.find((c) => c.id === m.collectionId)?.name : null;
                return (
                  <article
                    key={m.id}
                    role="listitem"
                    tabIndex={0}
                    draggable={canManualReorder}
                    onDragStart={() => setDragMaterialId(m.id)}
                    onDragOver={(e) => { if (canManualReorder) e.preventDefault(); }}
                    onDrop={(e) => {
                      if (!canManualReorder || !dragMaterialId) return;
                      e.preventDefault();
                      commit(reorderColoringMaterials(data, dragMaterialId, m.id));
                      setDragMaterialId('');
                    }}
                    className={`desk-coloring-card${usedCount > 0 ? ' is-used' : ''}${selected ? ' is-selected' : ''}`}
                    onClick={(e) => selectMaterial(m.id, e)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectMaterial(m.id, e); } }}
                  >
                    <input type="checkbox" className="sig-pick" aria-label={m.label} checked={selected}
                      onClick={e => { e.stopPropagation(); selectMaterial(m.id, e, true); }} readOnly />
                    <div className={`desk-coloring-thumb${asset?.hasAlpha ? ' has-alpha' : ''}`}>
                      {asset ? (
                        <img src={asset.dataUrl} alt={m.label} loading="lazy" decoding="async" />
                      ) : (
                        <span>{tr(language, { ro: 'Fără previzualizare', it: 'Nessuna anteprima', en: 'No preview' })}</span>
                      )}
                      {diag && diag.status !== 'READY' && (
                        <span className="desk-coloring-card-flag" title={tr(language, { ro: 'Necesită atenție', it: 'Richiede attenzione', en: 'Needs attention' })}><AlertTriangle size={12} /></span>
                      )}
                    </div>
                    <div className="desk-coloring-card-meta">
                      <strong title={m.label}>{m.label}</strong>
                      <small>{asset ? `${asset.mime === 'image/png' ? 'PNG' : asset.mime === 'image/webp' ? 'WebP' : 'JPEG'} · ${asset.widthPx}×${asset.heightPx}` : '—'}</small>
                      <div className="desk-coloring-card-chips">
                        {usedCount > 0 && (
                          <span className="desk-coloring-chip is-used-chip">
                            {tr(language, { ro: `Folosită ×${usedCount}`, it: `Usata ×${usedCount}`, en: `Used ×${usedCount}` })}
                          </span>
                        )}
                        {colName && <span className="desk-coloring-chip">{colName}</span>}
                      </div>
                    </div>
                    {canManualReorder && (
                      <div className="desk-coloring-card-order" onClick={(e) => e.stopPropagation()}>
                        <button type="button" disabled={idx === 0} title={tr(language,{ro:"Mută sus",it:"Sposta su",en:"Move up"})} onClick={() => commit(reorderColoringMaterials(data, m.id, visibleMaterials[idx - 1].id))}><ArrowUp size={11} /></button>
                        <button type="button" disabled={idx === visibleMaterials.length - 1} title={tr(language,{ro:"Mută jos",it:"Sposta giù",en:"Move down"})} onClick={() => commit(reorderColoringMaterials(data, m.id, visibleMaterials[idx + 1].id))}><ArrowDown size={11} /></button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="desk-coloring-list" role="list">
              {visibleMaterials.map((m, idx) => {
                const asset = data.assets[m.assetRef];
                const diag = diagnosticsById.get(m.id);
                const selected = selection.has(m.id);
                const usedCount = usedCounts.get(m.id) || 0;
                const colName = m.collectionId ? data.collections.find((c) => c.id === m.collectionId)?.name : tr(language, { ro: 'Neclasificate', it: 'Non classificati', en: 'Unclassified' });
                return (
                  <div
                    key={m.id}
                    role="listitem"
                    tabIndex={0}
                    className={`desk-coloring-list-row${usedCount > 0 ? ' is-used' : ''}${selected ? ' is-selected' : ''}`}
                    onClick={(e) => selectMaterial(m.id, e)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectMaterial(m.id, e); } }}
                  >
                    <input type="checkbox" className="sig-pick" aria-label={m.label} checked={selected}
                      onClick={e => { e.stopPropagation(); selectMaterial(m.id, e, true); }} readOnly />
                    <div className={`desk-coloring-list-thumb${asset?.hasAlpha ? ' has-alpha' : ''}`}>
                      {asset && <img src={asset.dataUrl} alt="" loading="lazy" decoding="async" />}
                    </div>
                    <strong className="desk-coloring-list-name">{m.label}
                      {usedCount > 0 && <small className="desk-coloring-chip is-used-chip">{tr(language,{ro:'Folosită',it:'Usata',en:'Used'})} ×{usedCount}</small>}
                    </strong>
                    <span>{asset ? (asset.mime === 'image/png' ? 'PNG' : asset.mime === 'image/webp' ? 'WebP' : 'JPEG') : '—'}</span>
                    <span>{asset ? `${asset.widthPx}×${asset.heightPx} px` : '—'}</span>
                    <span>{colName}</span>
                    <span className={`desk-coloring-status-pill is-${(diag?.status || 'UNAVAILABLE').toLowerCase()}`}>
                      {diag?.status === 'READY' ? 'OK' : diag?.status === 'ATTENTION' ? tr(language, { ro: 'Atenție', it: 'Attenzione', en: 'Attention' }) : tr(language, { ro: 'Indisponibil', it: 'Non disponibile', en: 'Unavailable' })}
                    </span>
                    {canManualReorder && (
                      <div className="desk-coloring-col-actions" onClick={(e) => e.stopPropagation()}>
                        <button type="button" disabled={idx === 0} title={tr(language,{ro:"Mută sus",it:"Sposta su",en:"Move up"})} onClick={() => commit(reorderColoringMaterials(data, m.id, visibleMaterials[idx - 1].id))}><ArrowUp size={11} /></button>
                        <button type="button" disabled={idx === visibleMaterials.length - 1} title={tr(language,{ro:"Mută jos",it:"Sposta giù",en:"Move down"})} onClick={() => commit(reorderColoringMaterials(data, m.id, visibleMaterials[idx + 1].id))}><ArrowDown size={11} /></button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {!collapsed.right && (
          <aside className="desk-coloring-inspector" aria-label={tr(language, { ro: 'Inspector material', it: 'Ispettore materiale', en: 'Material inspector' })}>
            {selectedIssue ? (
              <div className="desk-coloring-inspector-content">
                <span className="desk-coloring-status-pill is-unavailable">{tr(language, { ro: 'Neimportat', it: 'Non importato', en: 'Unimported' })}</span>
                <h2>{selectedIssue.fileName}</h2>
                <p className="desk-coloring-hint">{issueReasonLabel(selectedIssue.reasonCode, language)}</p>
                <dl className="desk-coloring-dl">
                  <dt>{tr(language, { ro: 'Mărime fișier', it: 'Dimensione', en: 'File size' })}</dt>
                  <dd>{formatBytes(selectedIssue.byteLength, language)}</dd>
                  <dt>{tr(language, { ro: 'MIME detectat', it: 'MIME rilevato', en: 'Detected MIME' })}</dt>
                  <dd>{selectedIssue.detectedMime || tr(language, { ro: 'Indisponibil', it: 'Non disponibile', en: 'Unavailable' })}</dd>
                </dl>
                <div className="desk-coloring-inspector-actions">
                  <DeskButton tone="primary" disabled={!!importProgress} aria-busy={!!importProgress} onClick={() => fileInputRef.current?.click()}>
                    <RefreshCw size={13} />{tr(language, { ro: 'Importă fișier valid', it: 'Importa file valido', en: 'Import valid file' })}
                  </DeskButton>
                  <button type="button" className="sp-btn is-sm" onClick={() => { commit(dismissColoringImportIssue(data, selectedIssue.id)); setSelectedIssueId(''); }}>
                    {tr(language, { ro: 'Elimină avizul', it: 'Rimuovi avviso', en: 'Dismiss' })}
                  </button>
                </div>
              </div>
            ) : selectedMaterial && selectedAsset && selectedDiag ? (
              <div className="desk-coloring-inspector-content desk-coloring-asset-insp">
                <div className={`desk-coloring-inspector-preview${selectedAsset.hasAlpha ? ' has-alpha' : ''}`}>
                  <img src={selectedAsset.dataUrl} alt={selectedMaterial.label} />
                </div>

                {/* Compact 1-line status & resolution bar */}
                <div
                  className="desk-coloring-asset-metrics"
                  title={
                    selectedDiag.estimatedPpiX !== null && selectedDiag.estimatedPpiY !== null
                      ? tr(language, {
                          ro: `Estimare pe zona utilă (${selectedDiag.usefulAreaWidthMm}×${selectedDiag.usefulAreaHeightMm} mm): ~${selectedDiag.estimatedPpiX}×${selectedDiag.estimatedPpiY} PPI`,
                          it: `Stima su area utile (${selectedDiag.usefulAreaWidthMm}×${selectedDiag.usefulAreaHeightMm} mm): ~${selectedDiag.estimatedPpiX}×${selectedDiag.estimatedPpiY} PPI`,
                          en: `Estimated at useful area (${selectedDiag.usefulAreaWidthMm}×${selectedDiag.usefulAreaHeightMm} mm): ~${selectedDiag.estimatedPpiX}×${selectedDiag.estimatedPpiY} PPI`,
                        })
                      : undefined
                  }
                >
                  <span className={`desk-coloring-status-pill is-${selectedDiag.status.toLowerCase()}`}>
                    {selectedDiag.estimatedPpiX !== null && selectedDiag.estimatedPpiY !== null
                      ? `~${selectedDiag.estimatedPpiX}×${selectedDiag.estimatedPpiY} PPI`
                      : selectedDiag.status === 'READY' ? 'OK' : tr(language, { ro: 'Atenție', it: 'Attenzione', en: 'Attention' })}
                  </span>
                  <span className="desk-coloring-asset-dim">
                    {selectedAsset.mime === 'image/png' ? 'PNG' : selectedAsset.mime === 'image/webp' ? 'WebP' : 'JPEG'} · {selectedAsset.widthPx}×{selectedAsset.heightPx}
                  </span>
                </div>

                {/* Primary actions immediately accessible */}
                <div className="desk-coloring-asset-primary-row">
                  <button
                    type="button"
                    className="sp-btn is-sm is-primary"
                    style={{ flex: 1 }}
                    onClick={() => onOpenWorkshop(selectedMaterial.id)}
                  >
                    <Edit3 size={13} />{tr(language, { ro: 'Atelier imagine', it: 'Laboratorio', en: 'Image Workshop' })}
                  </button>
                  <button
                    type="button"
                    className="sp-icon-btn"
                    title={tr(language, { ro: 'Înlocuiește fișierul', it: 'Sostituisci file', en: 'Replace file' })}
                    onClick={() => {
                      replaceTargetIdRef.current = selectedMaterial.id;
                      replaceInputRef.current?.click();
                    }}
                  >
                    <RefreshCw size={14} />
                  </button>
                  <button
                    type="button"
                    className="sp-icon-btn desk-scan-danger-btn"
                    title={tr(language, { ro: 'Elimină din proiect', it: 'Rimuovi dal progetto', en: 'Remove from project' })}
                    onClick={confirmRemoveSelected}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* Flat hairline section: Properties */}
                <div className="desk-coloring-insp-card">
                  <label className="desk-coloring-field">
                    <span>{tr(language, { ro: 'Etichetă', it: 'Etichetta', en: 'Label' })}</span>
                    <input
                      maxLength={160}
                      value={selectedMaterial.label}
                      onChange={(e) => commit(updateColoringMaterial(data, selectedMaterial.id, { label: e.target.value }))}
                    />
                  </label>
                  <div className="desk-coloring-field">
                    <span>{tr(language, { ro: 'Colecție', it: 'Collezione', en: 'Collection' })}</span>
                    <SapiraSelect
                      className="is-compact"
                      value={selectedMaterial.collectionId || ''}
                      ariaLabel={tr(language, { ro: 'Colecție', it: 'Collezione', en: 'Collection' })}
                      options={[
                        { value: '', label: tr(language, { ro: 'Neclasificate', it: 'Non classificati', en: 'Unclassified' }) },
                        ...sortedCollections.map((c) => ({ value: c.id, label: c.name })),
                      ]}
                      onChange={(v) => commit(updateColoringMaterial(data, selectedMaterial.id, { collectionId: v || null }))}
                    />
                  </div>
                </div>

                {/* Compact PNG 300 DPI section (no wall of text) */}
                {selected300Plan && (
                  <div className="desk-coloring-insp-card">
                    <div
                      className="desk-coloring-300-head"
                      title={
                        selected300Plan.isNative300Dpi
                          ? `${selected300Plan.targetWidthPx}×${selected300Plan.targetHeightPx} px + pHYs 300 DPI (lossless)`
                          : `${selected300Plan.targetWidthPx}×${selected300Plan.targetHeightPx} px (${selected300Plan.scaleFactor}×) + pHYs 300 DPI`
                      }
                    >
                      <span className="desk-coloring-insp-label">PNG · 300 DPI</span>
                      <span className={`desk-coloring-status-pill ${selected300Plan.isNative300Dpi ? 'is-ready' : 'is-attention'}`}>
                        {selected300Plan.isNative300Dpi
                          ? tr(language, { ro: 'Nativ', it: 'Nativo', en: 'Native' })
                          : `${selected300Plan.scaleFactor}× → 300`}
                      </span>
                    </div>
                    <div className="desk-coloring-asset-btn-grid">
                      <button
                        type="button"
                        className="sp-btn is-sm"
                        disabled={converting300}
                        onClick={() => void handleConvertSelectedToPng300('add-to-project')}
                      >
                        <ImagePlus size={12} />
                        {converting300
                          ? tr(language, { ro: 'Conversie…', it: 'In corso…', en: 'Working…' })
                          : tr(language, { ro: 'PNG 300 DPI', it: 'PNG 300 DPI', en: '300 DPI PNG' })}
                      </button>
                      <button
                        type="button"
                        className="sp-btn is-sm"
                        disabled={converting300}
                        onClick={() => void handleConvertSelectedToPng300('export-disk')}
                      >
                        <Download size={12} />
                        {tr(language, { ro: 'Salvează', it: 'Salva', en: 'Save' })}
                      </button>
                    </div>
                  </div>
                )}

                {/* Collapsible Notes & Technical Details */}
                <details className="desk-coloring-insp-details">
                  <summary>{tr(language, { ro: 'Notițe & Detalii fișier', it: 'Note e dettagli file', en: 'Notes & File details' })}</summary>
                  <div className="desk-coloring-insp-details-body">
                    <label className="desk-coloring-field">
                      <span>{tr(language, { ro: 'Notițe', it: 'Note', en: 'Notes' })}</span>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={selectedMaterial.notes}
                        onChange={(e) => commit(updateColoringMaterial(data, selectedMaterial.id, { notes: e.target.value }))}
                      />
                    </label>
                    <dl className="desk-coloring-dl">
                      <dt>{tr(language, { ro: 'Fișier', it: 'File', en: 'File' })}</dt>
                      <dd title={selectedMaterial.originalFileName}>{selectedMaterial.originalFileName}</dd>
                      <dt>{tr(language, { ro: 'Mărime', it: 'Dim.', en: 'Size' })}</dt>
                      <dd>{formatBytes(selectedAsset.byteLength, language)}</dd>
                      <dt>{tr(language, { ro: 'Raport', it: 'Rapporto', en: 'Aspect' })}</dt>
                      <dd>{(selectedAsset.widthPx / Math.max(1, selectedAsset.heightPx)).toFixed(2)}:1</dd>
                      <dt>{tr(language, { ro: 'Culoare', it: 'Colore', en: 'Color' })}</dt>
                      <dd>{selectedAsset.colorModel || '—'} · {selectedAsset.hasAlpha === null ? '—' : selectedAsset.hasAlpha ? tr(language, { ro: 'Alfa', it: 'Alfa', en: 'Alpha' }) : tr(language, { ro: 'Opac', it: 'Opaco', en: 'Opaque' })}</dd>
                      <dt>DPI meta</dt>
                      <dd>{selectedAsset.declaredDpiX && selectedAsset.declaredDpiY ? `${selectedAsset.declaredDpiX}×${selectedAsset.declaredDpiY}` : '—'}</dd>
                      <dt>SHA-256</dt>
                      <dd className="desk-coloring-hash">
                        <code>{selectedAsset.sha256.slice(0, 12)}…</code>
                        <button type="button" className="sp-icon-btn" title={tr(language,{ro:"Copiază SHA-256",it:"Copia SHA-256",en:"Copy SHA-256"})} onClick={() => void navigator.clipboard?.writeText(selectedAsset.sha256)}><Copy size={11} /></button>
                      </dd>
                    </dl>
                  </div>
                </details>
              </div>
            ) : selectedIds.length > 1 ? (
              <div className="desk-coloring-inspector-empty">
                <strong>{selectedIds.length} {tr(language, { ro: 'materiale selectate', it: 'materiali selezionati', en: 'materials selected' })}</strong>
                <p>{tr(language, { ro: 'Folosește bara de acțiuni în masă pentru a muta sau elimina selecția.', it: 'Usa la barra azioni per spostare o rimuovere la selezione.', en: 'Use the bulk action bar to move or remove the selection.' })}</p>
              </div>
            ) : (
              <div className="desk-coloring-inspector-empty">
                <p>{tr(language, { ro: 'Selectează o ilustrație pentru a vedea metadatele măsurate și diagnosticul orientativ.', it: 'Seleziona un’illustrazione per vedere metadati e diagnostica.', en: 'Select an illustration to inspect measured metadata and orientation diagnostics.' })}</p>
              </div>
            )}
          </aside>
        )}
      </div>
    </section>
  );
}
