import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Download,
  FolderPlus,
  Grid,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import type { ColoringBookPage, ColoringChapter, ColoringChapterStatus, ColoringStudioData } from './coloringModel';
import {
  deriveColoringBookBlocks,
  getOrderedChapters,
  previewChapterReorder,
  summarizeColoringChapter,
  type ColoringChapterBlock,
  type ColoringUnassignedBlock,
} from './coloringChapters';

export function chapterStatusLabel(status: ColoringChapterStatus | undefined, language: SapiraLanguage): string {
  switch (status) {
    case 'complete':
      return tr(language, { ro: 'Complet', it: 'Completato', en: 'Complete' });
    case 'in-progress':
      return tr(language, { ro: 'În lucru', it: 'In corso', en: 'In progress' });
    default:
      return tr(language, { ro: 'Planificat', it: 'Pianificato', en: 'Planned' });
  }
}

export function ColoringChaptersOverview({
  data,
  language,
  selectedChapterId,
  getMaterialPreviewUrl,
  onSelectChapter,
  onCreateChapter,
  onCreateFromUnassigned,
  onOpenChapterInPage,
  onOpenChapterInStoryboard,
  onAddPageToChapter,
  onOpenReorderModal,
  onOpenExportProof,
  onDeleteChapter,
}: {
  data: ColoringStudioData;
  language: SapiraLanguage;
  selectedChapterId: string;
  getMaterialPreviewUrl: (materialId: string | null) => string | null;
  onSelectChapter: (chapterId: string) => void;
  onCreateChapter: (name: string) => void;
  onCreateFromUnassigned: (name: string, pageIds: string[]) => void;
  onOpenChapterInPage: (chapterId: string) => void;
  onOpenChapterInStoryboard: (chapterId: string) => void;
  onAddPageToChapter: (chapterId: string) => void;
  onOpenReorderModal: () => void;
  onOpenExportProof: (chapterId: string) => void;
  onDeleteChapter: (chapterId: string, mode: 'ungroup-keep-pages' | 'delete-with-pages') => void;
}) {
  const [newName, setNewName] = useState('');
  const blocks = useMemo(() => deriveColoringBookBlocks(data), [data]);
  const chapters = useMemo(() => getOrderedChapters(data), [data]);
  const unassignedBlocks = useMemo(
    () => blocks.filter((b): b is ColoringUnassignedBlock => b.kind === 'unassigned'),
    [blocks],
  );
  const allUnassignedIds = useMemo(
    () => unassignedBlocks.flatMap((b) => b.pages.map((p) => p.page.id)),
    [unassignedBlocks],
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateChapter(trimmed);
    setNewName('');
  };

  return (
    <div className="desk-coloring-chapters-overview">
      <div className="desk-coloring-ch-toolbar">
        <form className="desk-coloring-ch-add-form" onSubmit={handleCreate}>
          <input
            value={newName}
            maxLength={140}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={tr(language, {
              ro: 'Nume capitol nou (ex. Capitolul 2 — Pădurea)…',
              it: 'Nome nuovo capitolo…',
              en: 'New chapter name (e.g. Chapter 2 — Forest)…',
            })}
          />
          <button type="submit" className="sp-btn is-sm is-primary" disabled={!newName.trim()}>
            <FolderPlus size={13} />{tr(language, { ro: 'Adaugă capitol', it: 'Aggiungi capitolo', en: 'Add chapter' })}
          </button>
        </form>
        <div className="desk-coloring-ch-toolbar-actions">
          {chapters.length > 1 && (
            <button type="button" className="sp-btn is-sm" onClick={onOpenReorderModal}>
              <Layers size={13} />{tr(language, { ro: 'Reordonează capitole', it: 'Riordina capitoli', en: 'Reorder chapters' })}
            </button>
          )}
          {allUnassignedIds.length > 0 && (
            <button
              type="button"
              className="sp-btn is-sm"
              onClick={() =>
                onCreateFromUnassigned(
                  tr(language, { ro: `Capitolul ${chapters.length + 1}`, it: `Capitolo ${chapters.length + 1}`, en: `Chapter ${chapters.length + 1}` }),
                  allUnassignedIds,
                )
              }
            >
              <Sparkles size={13} />
              {tr(language, {
                ro: `Creează capitol din nealocate (${allUnassignedIds.length} p.)`,
                it: `Crea capitolo da non assegnate (${allUnassignedIds.length} p.)`,
                en: `Create chapter from unassigned (${allUnassignedIds.length} p.)`,
              })}
            </button>
          )}
        </div>
      </div>

      {blocks.length === 0 ? (
        <div className="desk-coloring-empty is-compact">
          <BookOpen size={30} />
          <h2>{tr(language, { ro: 'Niciun capitol sau pagină încă.', it: 'Nessun capitolo o pagina.', en: 'No chapters or pages yet.' })}</h2>
          <p>{tr(language, { ro: 'Poți planifica capitole goale de acum sau poți genera pagini din ilustrațiile tale.', it: 'Puoi pianificare capitoli vuoti ora o generare pagine.', en: 'Plan empty chapters now or build pages from your illustrations.' })}</p>
        </div>
      ) : (
        <div className="desk-coloring-ch-grid">
          {blocks.map((blk) => {
            if (blk.kind === 'unassigned') {
              return (
                <article key={blk.blockId} className="desk-coloring-ch-card is-unassigned">
                  <div className="desk-coloring-ch-card-head">
                    <div>
                      <span className="desk-coloring-chip">{tr(language, { ro: 'Fără capitol', it: 'Senza capitolo', en: 'Unassigned' })}</span>
                      <h3>{tr(language, { ro: `Interval nealocat (p.${blk.startPageNumber}–${blk.endPageNumber})`, it: `Intervallo non assegnato (p.${blk.startPageNumber}–${blk.endPageNumber})`, en: `Unassigned span (p.${blk.startPageNumber}–${blk.endPageNumber})` })}</h3>
                    </div>
                    <strong>{blk.pages.length} p.</strong>
                  </div>
                  <div className="desk-coloring-ch-thumbs">
                    {blk.pages.slice(0, 4).map(({ page, globalPageNumber }) => {
                      const thumb = page.kind === 'illustration' ? getMaterialPreviewUrl(page.materialId) : null;
                      return (
                        <div key={page.id} className="desk-coloring-ch-mini">
                          {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span>{page.kind === 'blank' ? '—' : 'T'}</span>}
                          <b>p.{globalPageNumber}</b>
                        </div>
                      );
                    })}
                  </div>
                  <div className="desk-coloring-ch-card-actions">
                    <button
                      type="button"
                      className="sp-btn is-sm is-primary"
                      onClick={() =>
                        onCreateFromUnassigned(
                          tr(language, { ro: `Capitolul ${chapters.length + 1}`, it: `Capitolo ${chapters.length + 1}`, en: `Chapter ${chapters.length + 1}` }),
                          blk.pages.map((e) => e.page.id),
                        )
                      }
                    >
                      <FolderPlus size={12} />{tr(language, { ro: 'Transformă în capitol', it: 'Trasforma in capitolo', en: 'Make chapter' })}
                    </button>
                  </div>
                </article>
              );
            }

            const chBlk: ColoringChapterBlock = blk;
            const ch: ColoringChapter = chBlk.chapter;
            const sum = summarizeColoringChapter(data, ch.id);
            const isSel = selectedChapterId === ch.id;
            const rangeLabel =
              sum.startPageNumber && sum.endPageNumber
                ? sum.startPageNumber === sum.endPageNumber
                  ? `p.${sum.startPageNumber}`
                  : `p.${sum.startPageNumber}–${sum.endPageNumber}`
                : tr(language, { ro: '0 pagini · fără interval', it: '0 pagine · nessun intervallo', en: '0 pages · no range' });

            return (
              <article
                key={chBlk.blockId}
                className={`desk-coloring-ch-card${isSel ? ' is-selected' : ''}${sum.totalPages === 0 ? ' is-empty' : ''}`}
                onClick={() => onSelectChapter(ch.id)}
              >
                <div className="desk-coloring-ch-card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="desk-coloring-ch-badges">
                      <span className={`desk-coloring-ch-status is-${ch.status || 'planned'}`}>{chapterStatusLabel(ch.status, language)}</span>
                      {ch.startOnRecto && (
                        <span className={`desk-coloring-chip${!sum.rectoPolicySatisfied ? ' is-warn-chip' : ''}`}>
                          Recto {!sum.rectoPolicySatisfied ? '!' : '✓'}
                        </span>
                      )}
                      {chBlk.nonContiguous && <span className="desk-coloring-chip is-warn-chip">Split</span>}
                    </div>
                    <h3 title={ch.name}>{ch.name}</h3>
                    {ch.subtitle && <small className="desk-coloring-hint">{ch.subtitle}</small>}
                  </div>
                  <div className="desk-coloring-ch-range">
                    <strong>{sum.totalPages} p.</strong>
                    <small>{rangeLabel}</small>
                  </div>
                </div>

                {chBlk.pages.length > 0 ? (
                  <div className="desk-coloring-ch-thumbs">
                    {chBlk.pages.slice(0, 4).map(({ page, globalPageNumber }: { page: ColoringBookPage; globalPageNumber: number }) => {
                      const thumb = page.kind === 'illustration' ? getMaterialPreviewUrl(page.materialId) : null;
                      return (
                        <div key={page.id} className="desk-coloring-ch-mini">
                          {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span>{page.kind === 'blank' ? '—' : 'T'}</span>}
                          <b>p.{globalPageNumber}</b>
                        </div>
                      );
                    })}
                    {chBlk.pages.length > 4 && <span className="desk-coloring-ch-more">+{chBlk.pages.length - 4}</span>}
                  </div>
                ) : (
                  <div className="desk-coloring-ch-empty-box">
                    <span>{tr(language, { ro: 'Capitol planificat fără pagini fizice.', it: 'Capitolo pianificato senza pagine fisiche.', en: 'Planned chapter with zero physical pages.' })}</span>
                  </div>
                )}

                <div className="desk-coloring-ch-stats">
                  <span>{sum.illustrations} {tr(language, { ro: 'ilustrații', it: 'illustrazioni', en: 'art' })}</span>
                  <span>·</span>
                  <span>{sum.generatedBlanks + sum.manualBlanks} {tr(language, { ro: 'albe', it: 'bianche', en: 'blank' })}</span>
                  {sum.missingAssets > 0 && (
                    <>
                      <span>·</span>
                      <span style={{ color: '#b45309' }}>{sum.missingAssets} {tr(language, { ro: 'lipsă', it: 'mancanti', en: 'missing' })}</span>
                    </>
                  )}
                </div>

                <div className="desk-coloring-ch-card-actions" onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="sp-btn is-sm" disabled={sum.totalPages === 0} onClick={() => onOpenChapterInPage(ch.id)}>
                    <BookOpen size={12} />{tr(language, { ro: 'Deschide', it: 'Apri', en: 'Open' })}
                  </button>
                  <button type="button" className="sp-btn is-sm" onClick={() => onOpenChapterInStoryboard(ch.id)}>
                    <Grid size={12} />Storyboard
                  </button>
                  <button type="button" className="sp-btn is-sm" onClick={() => onAddPageToChapter(ch.id)}>
                    <Plus size={12} />{tr(language, { ro: 'Pagină', it: 'Pagina', en: 'Page' })}
                  </button>
                  <button type="button" className="sp-btn is-sm" disabled={sum.totalPages === 0} onClick={() => onOpenExportProof(ch.id)}>
                    <Download size={12} />Proof
                  </button>
                  <button
                    type="button"
                    className="sp-icon-btn"
                    title={tr(language, { ro: 'Elimină capitolul (păstrează paginile)', it: 'Rimuovi capitolo (mantieni pagine)', en: 'Remove chapter (keep pages)' })}
                    onClick={() => onDeleteChapter(ch.id, 'ungroup-keep-pages')}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ColoringChapterReorderModal({
  data,
  language,
  onClose,
  onApply,
}: {
  data: ColoringStudioData;
  language: SapiraLanguage;
  onClose: () => void;
  onApply: (proposedChapterIds: string[]) => void;
}) {
  const initialIds = useMemo(() => getOrderedChapters(data).map((c) => c.id), [data]);
  const [orderIds, setOrderIds] = useState<string[]>(initialIds);
  const preview = useMemo(() => previewChapterReorder(data, orderIds), [data, orderIds]);

  const move = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= orderIds.length) return;
    const copy = [...orderIds];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setOrderIds(copy);
  };

  return (
    <div className="desk-books-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="desk-books-modal" role="dialog" aria-modal="true" aria-label={tr(language, { ro: 'Reordonează capitole', it: 'Riordina capitoli', en: 'Reorder chapters' })}>
        <header>
          <div>
            <h2>{tr(language, { ro: 'Reordonează capitole', it: 'Riordina capitoli', en: 'Reorder chapters' })}</h2>
            <p>{tr(language, { ro: 'Mută blocurile contigue de pagini ca unități. ID-urile, imaginile și paginile nealocate sunt păstrate intacte.', it: 'Sposta blocchi contigui di pagine come unità.', en: 'Moves contiguous physical page blocks as units while preserving IDs, images, and unassigned spans.' })}</p>
          </div>
          <button type="button" className="sp-icon-btn" onClick={onClose}><X size={16} /></button>
        </header>

        <div className="desk-coloring-pf-list">
          {preview.intervals.map((item, idx) => (
            <div key={item.chapterId} className="desk-coloring-reorder-row">
              <div className="desk-coloring-icon-pair">
                <button type="button" className="sp-icon-btn" disabled={idx === 0} onClick={() => move(idx, -1)}><ArrowUp size={13} /></button>
                <button type="button" className="sp-icon-btn" disabled={idx === preview.intervals.length - 1} onClick={() => move(idx, 1)}><ArrowDown size={13} /></button>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: '.76rem' }}>{idx + 1}. {item.name}</strong>
                <small className="desk-coloring-hint" style={{ display: 'block' }}>
                  {item.pageCount} p. · {item.beforeRange} → <b>{item.afterRange}</b>
                  {item.parityChanged && (
                    <span style={{ color: '#b45309', marginLeft: 6 }}>
                      <AlertTriangle size={11} style={{ verticalAlign: '-1px' }} /> {tr(language, { ro: 'paritate schimbată', it: 'parità cambiata', en: 'parity shifted' })}
                    </span>
                  )}
                </small>
              </div>
            </div>
          ))}
        </div>

        <footer>
          <button type="button" className="sp-btn" onClick={onClose}>{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Cancel' })}</button>
          <button type="button" className="sp-btn is-primary" disabled={!preview.changed} onClick={() => { onApply(orderIds); onClose(); }}>
            {tr(language, { ro: 'Aplică noua ordine', it: 'Applica ordine', en: 'Apply order' })}
          </button>
        </footer>
      </section>
    </div>
  );
}
