import type { SapiraBookProject } from './booksStore';
import {
  emptyColoringStudioData,
  getBlankRole,
  type ColoringBookPage,
  type ColoringChapter,
  type ColoringChapterStatus,
  type ColoringPageKind,
  type ColoringStudioData,
} from './coloringModel';

export interface ColoringBlockPageEntry {
  page: ColoringBookPage;
  globalIndex: number;
  globalPageNumber: number;
  parity: 'recto' | 'verso';
  localIndex: number; // 1-based within its block
}

export interface ColoringChapterBlock {
  kind: 'chapter';
  blockId: string;
  chapter: ColoringChapter;
  pages: ColoringBlockPageEntry[];
  startPageNumber: number | null;
  endPageNumber: number | null;
  firstParity: 'recto' | 'verso' | null;
  nonContiguous?: boolean;
}

export interface ColoringUnassignedBlock {
  kind: 'unassigned';
  blockId: string;
  pages: ColoringBlockPageEntry[];
  startPageNumber: number;
  endPageNumber: number;
}

export type ColoringBookBlock = ColoringChapterBlock | ColoringUnassignedBlock;

export interface ColoringChapterSummary {
  chapterId: string;
  totalPages: number;
  illustrations: number;
  generatedBlanks: number;
  manualBlanks: number;
  specials: number;
  missingAssets: number;
  startPageNumber: number | null;
  endPageNumber: number | null;
  firstParity: 'recto' | 'verso' | null;
  rectoPolicySatisfied: boolean;
  nonContiguous: boolean;
}

export function getOrderedChapters(data: ColoringStudioData): ColoringChapter[] {
  return [...(data.chapters || [])].sort((a, b) => a.order - b.order);
}

export function getOrderedPages(data: ColoringStudioData): ColoringBookPage[] {
  return [...(data.pages || [])].sort((a, b) => a.order - b.order);
}

/**
 * Derives the deterministic canonical block list (contiguous chapters, empty chapters at their
 * explicit anchors, and unassigned page spans) directly from the single authoritative physical page list.
 */
export function deriveColoringBookBlocks(data: ColoringStudioData): ColoringBookBlock[] {
  const orderedPages = getOrderedPages(data);
  const orderedChapters = getOrderedChapters(data);
  const chapterById = new Map<string, ColoringChapter>();
  for (const ch of orderedChapters) chapterById.set(ch.id, ch);

  const filledChapterIds = new Set<string>();
  const chapterSpanCount = new Map<string, number>();
  const rawRuns: Array<{ chapterId: string | null; entries: ColoringBlockPageEntry[] }> = [];

  for (let i = 0; i < orderedPages.length; i++) {
    const page = orderedPages[i];
    const cid = page.chapterId && chapterById.has(page.chapterId) ? page.chapterId : null;
    if (cid) filledChapterIds.add(cid);
    const prev = rawRuns[rawRuns.length - 1];
    if (prev && prev.chapterId === cid) {
      prev.entries.push({
        page,
        globalIndex: i,
        globalPageNumber: i + 1,
        parity: (i + 1) % 2 === 1 ? 'recto' : 'verso',
        localIndex: prev.entries.length + 1,
      });
    } else {
      if (cid) chapterSpanCount.set(cid, (chapterSpanCount.get(cid) || 0) + 1);
      rawRuns.push({
        chapterId: cid,
        entries: [
          {
            page,
            globalIndex: i,
            globalPageNumber: i + 1,
            parity: (i + 1) % 2 === 1 ? 'recto' : 'verso',
            localIndex: 1,
          },
        ],
      });
    }
  }

  const blocks: ColoringBookBlock[] = rawRuns.map((run, runIdx) => {
    if (run.chapterId) {
      const chapter = chapterById.get(run.chapterId)!;
      return {
        kind: 'chapter',
        blockId: `ch:${chapter.id}:${runIdx}`,
        chapter,
        pages: run.entries,
        startPageNumber: run.entries[0].globalPageNumber,
        endPageNumber: run.entries[run.entries.length - 1].globalPageNumber,
        firstParity: run.entries[0].parity,
        nonContiguous: (chapterSpanCount.get(chapter.id) || 0) > 1,
      };
    }
    return {
      kind: 'unassigned',
      blockId: `unassigned:${run.entries[0].page.id}`,
      pages: run.entries,
      startPageNumber: run.entries[0].globalPageNumber,
      endPageNumber: run.entries[run.entries.length - 1].globalPageNumber,
    };
  });

  // Insert empty chapters at their explicit anchor or canonical order position
  const emptyChapters = orderedChapters.filter((ch) => !filledChapterIds.has(ch.id));
  for (const ch of emptyChapters) {
    const emptyBlock: ColoringChapterBlock = {
      kind: 'chapter',
      blockId: `ch:${ch.id}:empty`,
      chapter: ch,
      pages: [],
      startPageNumber: null,
      endPageNumber: null,
      firstParity: null,
    };

    if (ch.anchorAfterPageId === null) {
      // Leading empty chapter before all physical pages (keep relative order among leading empty chapters)
      let insertAt = 0;
      while (
        insertAt < blocks.length &&
        blocks[insertAt].kind === 'chapter' &&
        blocks[insertAt].pages.length === 0 &&
        (blocks[insertAt] as ColoringChapterBlock).chapter.order < ch.order
      ) {
        insertAt++;
      }
      blocks.splice(insertAt, 0, emptyBlock);
      continue;
    }

    if (typeof ch.anchorAfterPageId === 'string') {
      const anchorBlockIdx = blocks.findIndex((b) => b.pages.some((p) => p.page.id === ch.anchorAfterPageId));
      if (anchorBlockIdx >= 0) {
        let insertAt = anchorBlockIdx + 1;
        while (
          insertAt < blocks.length &&
          blocks[insertAt].kind === 'chapter' &&
          blocks[insertAt].pages.length === 0 &&
          (blocks[insertAt] as ColoringChapterBlock).chapter.anchorAfterPageId === ch.anchorAfterPageId &&
          (blocks[insertAt] as ColoringChapterBlock).chapter.order < ch.order
        ) {
          insertAt++;
        }
        blocks.splice(insertAt, 0, emptyBlock);
        continue;
      }
    }

    // Fallback: place right after the last chapter block with smaller canonical `order`, or at end
    let lastPrecedingIdx = -1;
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.kind === 'chapter' && b.chapter.order < ch.order) {
        lastPrecedingIdx = bi;
      }
    }
    if (lastPrecedingIdx >= 0) {
      blocks.splice(lastPrecedingIdx + 1, 0, emptyBlock);
    } else if (blocks.length > 0 && ch.order === 0) {
      blocks.unshift(emptyBlock);
    } else {
      blocks.push(emptyBlock);
    }
  }

  return blocks;
}

export function summarizeColoringChapter(data: ColoringStudioData, chapterId: string): ColoringChapterSummary {
  const blocks = deriveColoringBookBlocks(data).filter(
    (b): b is ColoringChapterBlock => b.kind === 'chapter' && b.chapter.id === chapterId,
  );
  const allEntries = blocks.flatMap((b) => b.pages);
  const chapter = (data.chapters || []).find((c) => c.id === chapterId);
  let illustrations = 0;
  let generatedBlanks = 0;
  let manualBlanks = 0;
  let specials = 0;
  let missingAssets = 0;

  for (const e of allEntries) {
    if (e.page.kind === 'illustration') {
      illustrations++;
      const mat = e.page.materialId ? data.materials.find((m) => m.id === e.page.materialId) : null;
      if (!mat || !data.assets[mat.assetRef]) missingAssets++;
    } else if (e.page.kind === 'blank') {
      if (getBlankRole(e.page) === 'manual') manualBlanks++;
      else generatedBlanks++;
    } else {
      specials++;
    }
  }

  const first = allEntries[0] || null;
  const last = allEntries[allEntries.length - 1] || null;
  const firstParity = first ? first.parity : null;
  const rectoPolicySatisfied = !chapter?.startOnRecto || !firstParity || firstParity === 'recto';

  return {
    chapterId,
    totalPages: allEntries.length,
    illustrations,
    generatedBlanks,
    manualBlanks,
    specials,
    missingAssets,
    startPageNumber: first ? first.globalPageNumber : null,
    endPageNumber: last ? last.globalPageNumber : null,
    firstParity,
    rectoPolicySatisfied,
    nonContiguous: blocks.length > 1,
  };
}

/** Creates an empty chapter (metadata-only; never creates physical pages). */
export function createColoringChapter(
  data: ColoringStudioData,
  input: {
    name: string;
    subtitle?: string;
    notes?: string;
    status?: ColoringChapterStatus;
    startOnRecto?: boolean;
    insertAtIndex?: number;
    anchorAfterPageId?: string | null;
  },
): { data: ColoringStudioData; chapter: ColoringChapter } {
  const name = input.name.trim().slice(0, 140);
  if (!name) throw new Error('coloring-chapter-name-empty');
  const existing = getOrderedChapters(data);
  const idx = input.insertAtIndex !== undefined ? Math.max(0, Math.min(existing.length, input.insertAtIndex)) : existing.length;
  const now = Date.now();
  const chapter: ColoringChapter = {
    id: crypto.randomUUID(),
    name,
    ...(input.subtitle?.trim() ? { subtitle: input.subtitle.trim().slice(0, 240) } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim().slice(0, 2000) } : {}),
    status: input.status || 'planned',
    startOnRecto: input.startOnRecto ?? false,
    openingPageId: null,
    order: idx,
    ...(input.anchorAfterPageId !== undefined ? { anchorAfterPageId: input.anchorAfterPageId } : {}),
    createdAt: now,
    updatedAt: now,
  };
  existing.splice(idx, 0, chapter);
  const reindexed = existing.map((c, i) => ({ ...c, order: i }));
  return { data: { ...data, chapters: reindexed }, chapter };
}

/** Updates chapter metadata only — never silently edits any printed title page. */
export function updateColoringChapter(
  data: ColoringStudioData,
  chapterId: string,
  patch: Partial<Pick<ColoringChapter, 'name' | 'subtitle' | 'notes' | 'status' | 'startOnRecto' | 'openingPageId'>>,
): ColoringStudioData {
  const now = Date.now();
  const chapters = getOrderedChapters(data).map((c) => {
    if (c.id !== chapterId) return c;
    const nextName = patch.name !== undefined ? patch.name.trim().slice(0, 140) || c.name : c.name;
    return {
      ...c,
      ...patch,
      name: nextName,
      subtitle: patch.subtitle !== undefined ? patch.subtitle.slice(0, 240) : c.subtitle,
      notes: patch.notes !== undefined ? patch.notes.slice(0, 2000) : c.notes,
      updatedAt: now,
    };
  });
  return { ...data, chapters };
}

/**
 * Deletes a chapter.
 * - Safe default `'ungroup-keep-pages'`: removes chapter metadata and leaves all pages in their exact physical positions as unassigned.
 * - Explicit `'delete-with-pages'`: removes the chapter and its assigned physical pages (never touches library assets).
 */
export function deleteColoringChapter(
  data: ColoringStudioData,
  chapterId: string,
  mode: 'ungroup-keep-pages' | 'delete-with-pages' = 'ungroup-keep-pages',
): ColoringStudioData {
  const chapters = getOrderedChapters(data)
    .filter((c) => c.id !== chapterId)
    .map((c, idx) => ({ ...c, order: idx }));

  const orderedPages = getOrderedPages(data);
  const pages =
    mode === 'delete-with-pages'
      ? orderedPages.filter((p) => p.chapterId !== chapterId).map((p, idx) => ({ ...p, order: idx }))
      : orderedPages.map((p) => (p.chapterId === chapterId ? { ...p, chapterId: null, updatedAt: Date.now() } : p));

  return { ...data, chapters, pages };
}

/**
 * Explicitly creates a chapter from selected pages.
 * If selected pages are contiguous, preserves their exact physical order.
 * If non-contiguous, moves them together to the position of the first selected page (caller should preview first).
 */
export function createChapterFromPages(
  data: ColoringStudioData,
  name: string,
  pageIds: string[],
  options?: { status?: ColoringChapterStatus; startOnRecto?: boolean },
): { data: ColoringStudioData; chapter: ColoringChapter; reordered: boolean } {
  const orderedPages = getOrderedPages(data);
  const idSet = new Set(pageIds);
  const selectedIndices = orderedPages.map((p, i) => (idSet.has(p.id) ? i : -1)).filter((i) => i >= 0);
  if (selectedIndices.length === 0) {
    const res = createColoringChapter(data, { name, status: options?.status || 'planned', startOnRecto: options?.startOnRecto });
    return { ...res, reordered: false };
  }

  const isContiguous = selectedIndices.every((v, idx) => idx === 0 || v === selectedIndices[idx - 1] + 1);
  const created = createColoringChapter(data, {
    name,
    status: options?.status || 'in-progress',
    startOnRecto: options?.startOnRecto ?? false,
  });
  const chId = created.chapter.id;

  let nextPages: ColoringBookPage[];
  if (isContiguous) {
    nextPages = orderedPages.map((p) => (idSet.has(p.id) ? { ...p, chapterId: chId, updatedAt: Date.now() } : p));
  } else {
    const firstIdx = selectedIndices[0];
    const moving = orderedPages.filter((p) => idSet.has(p.id)).map((p) => ({ ...p, chapterId: chId, updatedAt: Date.now() }));
    const before = orderedPages.slice(0, firstIdx).filter((p) => !idSet.has(p.id));
    const after = orderedPages.slice(firstIdx).filter((p) => !idSet.has(p.id));
    nextPages = [...before, ...moving, ...after].map((p, i) => ({ ...p, order: i }));
  }

  return {
    data: { ...created.data, pages: nextPages },
    chapter: created.chapter,
    reordered: !isContiguous,
  };
}

/**
 * Adds a new page directly into a specific chapter (at its end, or before/after an anchor page),
 * keeping chapter contiguity intact.
 */
export function addPageToColoringChapter(
  data: ColoringStudioData,
  chapterId: string | null,
  kind: ColoringPageKind,
  materialId: string | null = null,
  options?: { position?: 'start' | 'end' | 'before' | 'after'; anchorPageId?: string },
): { data: ColoringStudioData; page: ColoringBookPage } {
  const orderedPages = getOrderedPages(data);
  const now = Date.now();
  const newPage: ColoringBookPage = {
    id: crypto.randomUUID(),
    kind,
    materialId: kind === 'illustration' ? materialId : null,
    chapterId,
    ...(kind === 'blank' ? { blankRole: 'manual', associatedPageId: null } : {}),
    fitMode: 'contain',
    scalePct: 100,
    offsetXMm: 0,
    offsetYMm: 0,
    rotationDeg: 0,
    borderStyle: 'none',
    caption: '',
    captionPosition: ['title', 'copyright', 'dedication', 'instructions'].includes(kind) ? 'top' : 'none',
    ...(kind === 'color-test' ? { colorTestSwatches: 16, colorTestShape: 'rounded' } : {}),
    showPageNumber: kind === 'illustration',
    order: orderedPages.length,
    updatedAt: now,
  };

  let insertIdx = orderedPages.length;
  if (options?.anchorPageId) {
    const ai = orderedPages.findIndex((p) => p.id === options.anchorPageId);
    if (ai >= 0) insertIdx = options.position === 'before' ? ai : ai + 1;
  } else if (chapterId) {
    const chIndices = orderedPages.map((p, i) => (p.chapterId === chapterId ? i : -1)).filter((i) => i >= 0);
    if (chIndices.length > 0) {
      insertIdx = options?.position === 'start' ? chIndices[0] : chIndices[chIndices.length - 1] + 1;
    } else {
      // Empty chapter: inspect its block position to insert at its exact anchor!
      const blocks = deriveColoringBookBlocks(data);
      const bIdx = blocks.findIndex((b) => b.kind === 'chapter' && b.chapter.id === chapterId);
      if (bIdx >= 0) {
        // Find last physical page before this empty block
        let prevLastGlobal = -1;
        for (let k = bIdx - 1; k >= 0; k--) {
          if (blocks[k].pages.length > 0) {
            prevLastGlobal = blocks[k].pages[blocks[k].pages.length - 1].globalIndex;
            break;
          }
        }
        insertIdx = prevLastGlobal + 1;
      }
    }
  }

  orderedPages.splice(insertIdx, 0, newPage);
  const reindexed = orderedPages.map((p, i) => ({ ...p, order: i }));
  return { data: { ...data, pages: reindexed }, page: reindexed[insertIdx] };
}

/**
 * Moves selected pages into a target chapter (or unassigned `null`), optionally keeping generated protection pairs together.
 */
export function movePagesToColoringChapter(
  data: ColoringStudioData,
  pageIds: string[],
  targetChapterId: string | null,
  options?: { position?: 'start' | 'end' | 'before' | 'after'; anchorPageId?: string; keepPairsTogether?: boolean },
): ColoringStudioData {
  const orderedPages = getOrderedPages(data);
  const expanded = new Set(pageIds);
  if (options?.keepPairsTogether) {
    for (let i = 0; i < orderedPages.length; i++) {
      const p = orderedPages[i];
      if (expanded.has(p.id) && p.kind === 'illustration') {
        const next = orderedPages[i + 1];
        if (next && next.kind === 'blank' && getBlankRole(next) === 'generated-protection' && next.associatedPageId === p.id) {
          expanded.add(next.id);
        }
      }
    }
  }

  const moving = orderedPages.filter((p) => expanded.has(p.id)).map((p) => ({
    ...p,
    chapterId: targetChapterId,
    updatedAt: Date.now(),
  }));
  if (moving.length === 0) return data;

  const remaining = orderedPages.filter((p) => !expanded.has(p.id));
  let insertIdx = remaining.length;

  if (options?.anchorPageId) {
    const ai = remaining.findIndex((p) => p.id === options.anchorPageId);
    if (ai >= 0) insertIdx = options.position === 'before' ? ai : ai + 1;
  } else if (targetChapterId) {
    const chIndices = remaining.map((p, i) => (p.chapterId === targetChapterId ? i : -1)).filter((i) => i >= 0);
    if (chIndices.length > 0) {
      insertIdx = options?.position === 'start' ? chIndices[0] : chIndices[chIndices.length - 1] + 1;
    } else {
      const blocks = deriveColoringBookBlocks({ ...data, pages: remaining });
      const bIdx = blocks.findIndex((b) => b.kind === 'chapter' && b.chapter.id === targetChapterId);
      if (bIdx >= 0) {
        let prevLastGlobal = -1;
        for (let k = bIdx - 1; k >= 0; k--) {
          if (blocks[k].pages.length > 0) {
            prevLastGlobal = blocks[k].pages[blocks[k].pages.length - 1].globalIndex;
            break;
          }
        }
        insertIdx = prevLastGlobal + 1;
      }
    }
  }

  remaining.splice(insertIdx, 0, ...moving);
  return { ...data, pages: remaining.map((p, i) => ({ ...p, order: i })) };
}

/**
 * Splits a chapter at a real physical page boundary (`splitAtPageId` becomes the first page of the new chapter).
 * Retains original chapter ID for the first segment and creates a new chapter ID for the second segment.
 */
export function splitColoringChapter(
  data: ColoringStudioData,
  chapterId: string,
  splitAtPageId: string,
  newChapterName: string,
): { data: ColoringStudioData; newChapter: ColoringChapter | null } {
  const orderedPages = getOrderedPages(data);
  const chPages = orderedPages.filter((p) => p.chapterId === chapterId);
  const splitLocalIdx = chPages.findIndex((p) => p.id === splitAtPageId);
  if (splitLocalIdx <= 0) return { data, newChapter: null };

  const secondIds = new Set(chPages.slice(splitLocalIdx).map((p) => p.id));
  const chapters = getOrderedChapters(data);
  const chOrderIdx = chapters.findIndex((c) => c.id === chapterId);
  const created = createColoringChapter(data, {
    name: newChapterName.trim() || `${chapters[chOrderIdx]?.name || 'Capitol'} (2)`,
    status: chapters[chOrderIdx]?.status || 'in-progress',
    startOnRecto: chapters[chOrderIdx]?.startOnRecto ?? false,
    insertAtIndex: chOrderIdx >= 0 ? chOrderIdx + 1 : chapters.length,
  });

  const nextPages = orderedPages.map((p) =>
    secondIds.has(p.id) ? { ...p, chapterId: created.chapter.id, updatedAt: Date.now() } : p,
  );
  return { data: { ...created.data, pages: nextPages }, newChapter: created.chapter };
}

/**
 * Merges `sourceChapterId` into `targetChapterId`.
 * If adjacent in canonical order, preserves exact physical page order without moving pages.
 * If non-adjacent, moves source's pages contiguously to the end of target.
 */
export function mergeColoringChapters(
  data: ColoringStudioData,
  sourceChapterId: string,
  targetChapterId: string,
): { data: ColoringStudioData; reordered: boolean } {
  if (sourceChapterId === targetChapterId) return { data, reordered: false };
  const blocks = deriveColoringBookBlocks(data);
  const srcIdx = blocks.findIndex((b) => b.kind === 'chapter' && b.chapter.id === sourceChapterId);
  const tgtIdx = blocks.findIndex((b) => b.kind === 'chapter' && b.chapter.id === targetChapterId);
  if (srcIdx < 0 || tgtIdx < 0) return { data, reordered: false };

  const orderedPages = getOrderedPages(data);
  const srcPages = orderedPages.filter((p) => p.chapterId === sourceChapterId);
  const chapters = getOrderedChapters(data)
    .filter((c) => c.id !== sourceChapterId)
    .map((c, idx) => ({ ...c, order: idx }));

  if (srcPages.length === 0) {
    return { data: { ...data, chapters }, reordered: false };
  }

  const isAdjacent = Math.abs(srcIdx - tgtIdx) === 1;
  if (isAdjacent) {
    const pages = orderedPages.map((p) =>
      p.chapterId === sourceChapterId ? { ...p, chapterId: targetChapterId, updatedAt: Date.now() } : p,
    );
    return { data: { ...data, chapters, pages }, reordered: false };
  }

  const moved = movePagesToColoringChapter(
    data,
    srcPages.map((p) => p.id),
    targetChapterId,
    { position: 'end' },
  );
  return { data: { ...moved, chapters }, reordered: true };
}

export interface ChapterReorderInterval {
  chapterId: string;
  name: string;
  pageCount: number;
  beforeRange: string;
  afterRange: string;
  parityChanged: boolean;
}

export interface ChapterReorderPreview {
  intervals: ChapterReorderInterval[];
  changed: boolean;
  proposedData: ColoringStudioData;
}

/**
 * Previews reordering chapters as contiguous physical units, preserving unassigned spans at their anchors
 * and empty chapters in their new positions.
 */
export function previewChapterReorder(
  data: ColoringStudioData,
  proposedChapterOrderIds: string[],
): ChapterReorderPreview {
  const currentChapters = getOrderedChapters(data);
  const currentMap = new Map(currentChapters.map((c) => [c.id, c]));
  const orderedIds = proposedChapterOrderIds.filter((id) => currentMap.has(id));
  for (const c of currentChapters) {
    if (!orderedIds.includes(c.id)) orderedIds.push(c.id);
  }

  const beforeSummary = new Map(currentChapters.map((c) => [c.id, summarizeColoringChapter(data, c.id)]));

  // Extract chapter blocks and preserve unassigned spans at their relative slot positions
  const currentBlocks = deriveColoringBookBlocks(data);
  const pagesByChapter = new Map<string, ColoringBookPage[]>();
  for (const c of currentChapters) pagesByChapter.set(c.id, []);
  for (const p of getOrderedPages(data)) {
    if (p.chapterId && pagesByChapter.has(p.chapterId)) {
      pagesByChapter.get(p.chapterId)!.push(p);
    }
  }

  // Reconstruct canonical block order: replace chapter slots with proposedChapterOrderIds while keeping unassigned slots in place
  const nextPages: ColoringBookPage[] = [];
  const nextChapters: ColoringChapter[] = [];
  let chCursor = 0;

  for (const blk of currentBlocks) {
    if (blk.kind === 'unassigned') {
      nextPages.push(...blk.pages.map((e) => e.page));
    } else if (chCursor < orderedIds.length) {
      const nextCid = orderedIds[chCursor++];
      const ch = currentMap.get(nextCid)!;
      const chPages = pagesByChapter.get(nextCid) || [];
      const prevLastPageId = nextPages.length > 0 ? nextPages[nextPages.length - 1].id : null;
      nextChapters.push({
        ...ch,
        order: nextChapters.length,
        anchorAfterPageId: chPages.length === 0 ? prevLastPageId : undefined,
        updatedAt: Date.now(),
      });
      nextPages.push(...chPages);
    }
  }
  while (chCursor < orderedIds.length) {
    const nextCid = orderedIds[chCursor++];
    const ch = currentMap.get(nextCid)!;
    const chPages = pagesByChapter.get(nextCid) || [];
    const prevLastPageId = nextPages.length > 0 ? nextPages[nextPages.length - 1].id : null;
    nextChapters.push({
      ...ch,
      order: nextChapters.length,
      anchorAfterPageId: chPages.length === 0 ? prevLastPageId : undefined,
      updatedAt: Date.now(),
    });
    nextPages.push(...chPages);
  }

  const proposedData: ColoringStudioData = {
    ...data,
    chapters: nextChapters,
    pages: nextPages.map((p, i) => ({ ...p, order: i })),
  };

  const fmtRange = (s: number | null, e: number | null) => (s && e ? (s === e ? `p.${s}` : `p.${s}–${e}`) : '—');
  const intervals: ChapterReorderInterval[] = nextChapters.map((c) => {
    const bef = beforeSummary.get(c.id)!;
    const aft = summarizeColoringChapter(proposedData, c.id);
    return {
      chapterId: c.id,
      name: c.name,
      pageCount: aft.totalPages,
      beforeRange: fmtRange(bef.startPageNumber, bef.endPageNumber),
      afterRange: fmtRange(aft.startPageNumber, aft.endPageNumber),
      parityChanged: bef.firstParity !== aft.firstParity,
    };
  });

  const changed =
    currentChapters.some((c, i) => nextChapters[i]?.id !== c.id) ||
    getOrderedPages(data).some((p, i) => proposedData.pages?.[i]?.id !== p.id);

  return { intervals, changed, proposedData };
}

export function applyChapterReorder(data: ColoringStudioData, proposedChapterOrderIds: string[]): ColoringStudioData {
  return previewChapterReorder(data, proposedChapterOrderIds).proposedData;
}

/** Explicitly inserts a chapter opening title page and binds `openingPageId`. */
export function createChapterOpeningPage(
  data: ColoringStudioData,
  chapterId: string,
  options?: { title?: string; subtitle?: string },
): { data: ColoringStudioData; page: ColoringBookPage } {
  const ch = (data.chapters || []).find((c) => c.id === chapterId);
  const res = addPageToColoringChapter(data, chapterId, 'title', null, { position: 'start' });
  const pages = (res.data.pages || []).map((p) =>
    p.id === res.page.id
      ? {
          ...p,
          caption: (options?.title ?? ch?.name ?? '').slice(0, 200),
          subtitle: (options?.subtitle ?? ch?.subtitle ?? '').slice(0, 240),
          showPageNumber: false,
        }
      : p,
  );
  const chapters = getOrderedChapters(res.data).map((c) =>
    c.id === chapterId ? { ...c, openingPageId: res.page.id, updatedAt: Date.now() } : c,
  );
  return {
    data: { ...res.data, pages, chapters },
    page: pages.find((p) => p.id === res.page.id)!,
  };
}

export interface ChapterRectoAlignmentPreview {
  beforeCount: number;
  afterCount: number;
  insertedForChapters: Array<{ chapterId: string; chapterName: string; beforeStart: number; afterStart: number }>;
  proposedData: ColoringStudioData;
}

/**
 * Sequentially simulates recto-start alignment for chapters with `startOnRecto: true`
 * across canonical global order. Idempotent: inserts nothing when already aligned.
 */
export function previewChapterRectoAlignment(
  data: ColoringStudioData,
  scopeChapterIds?: string[],
): ChapterRectoAlignmentPreview {
  const scopeSet = scopeChapterIds ? new Set(scopeChapterIds) : null;
  const chapters = getOrderedChapters(data);
  const chMap = new Map(chapters.map((c) => [c.id, c]));
  const ordered = getOrderedPages(data);
  const result: ColoringBookPage[] = [];
  const insertedForChapters: ChapterRectoAlignmentPreview['insertedForChapters'] = [];
  const seenChapters = new Set<string>();

  for (let i = 0; i < ordered.length; i++) {
    const p = ordered[i];
    const cid = p.chapterId || null;
    if (cid && !seenChapters.has(cid)) {
      seenChapters.add(cid);
      const ch = chMap.get(cid);
      const currentPos = result.length + 1; // 1-based global page number
      if (ch && ch.startOnRecto && (!scopeSet || scopeSet.has(cid)) && currentPos % 2 === 0) {
        // Chapter currently starts on even (verso) page -> insert explicit alignment blank immediately before it
        const prevPage = result[result.length - 1];
        const alignBlank: ColoringBookPage = {
          id: crypto.randomUUID(),
          kind: 'blank',
          materialId: null,
          chapterId: prevPage?.chapterId ?? null,
          blankRole: 'generated-recto-alignment',
          associatedPageId: p.id,
          fitMode: 'contain',
          scalePct: 100,
          offsetXMm: 0,
          offsetYMm: 0,
          rotationDeg: 0,
          borderStyle: 'none',
          caption: '',
          captionPosition: 'none',
          showPageNumber: false,
          order: result.length,
          updatedAt: Date.now(),
        };
        result.push(alignBlank);
        insertedForChapters.push({
          chapterId: cid,
          chapterName: ch.name,
          beforeStart: currentPos,
          afterStart: currentPos + 1,
        });
      }
    }
    result.push(p);
  }

  return {
    beforeCount: ordered.length,
    afterCount: result.length,
    insertedForChapters,
    proposedData: {
      ...data,
      pages: result.map((p, idx) => ({ ...p, order: idx })),
    },
  };
}

export function applyChapterRectoAlignment(data: ColoringStudioData, scopeChapterIds?: string[]): ColoringStudioData {
  return previewChapterRectoAlignment(data, scopeChapterIds).proposedData;
}

export interface ChapterSmartVersoOptions {
  scope: 'book' | 'chapter' | 'selected';
  chapterId?: string;
  selectedPageIds?: string[];
  ensureProtectionVerso: boolean;
  alignIllustrationsToRecto: boolean;
  alignChapterStartsToRecto?: boolean;
}

export interface ChapterSmartVersoPreview {
  beforeCount: number;
  afterCount: number;
  insertions: Array<{ role: 'generated-protection' | 'generated-recto-alignment'; associatedPageId: string; chapterId: string | null; atGlobalPage: number }>;
  alreadySatisfied: number;
  satisfiedByManualBlank: number;
  conflicts: Array<{ pageId: string; globalPageNumber: number; reason: 'illustration-on-verso' | 'boundary-protected-by-next-chapter' }>;
  outsideScopeParityChanged: boolean;
  proposedData: ColoringStudioData;
}

/**
 * Chapter-aware Smart Verso simulation that operates strictly in canonical global physical parity:
 * - Generated protection blanks inherit the exact `chapterId` of their associated recto illustration.
 * - Manual blanks that already sit on the immediate even verso satisfy adjacency without being relabeled.
 * - Optional chapter start-on-recto alignment is computed sequentially in the same pass.
 * - Strictly idempotent on unchanged state.
 */
export function simulateChapterSmartVerso(
  data: ColoringStudioData,
  options: ChapterSmartVersoOptions,
): ChapterSmartVersoPreview {
  const ordered = getOrderedPages(data);
  const chapters = getOrderedChapters(data);
  const chMap = new Map(chapters.map((c) => [c.id, c]));
  const selectedSet = new Set(options.selectedPageIds || []);

  const isInScope = (p: ColoringBookPage) => {
    if (options.scope === 'book') return true;
    if (options.scope === 'chapter') return Boolean(options.chapterId && p.chapterId === options.chapterId);
    return selectedSet.has(p.id);
  };

  const result: ColoringBookPage[] = [];
  const insertions: ChapterSmartVersoPreview['insertions'] = [];
  const conflicts: ChapterSmartVersoPreview['conflicts'] = [];
  let alreadySatisfied = 0;
  let satisfiedByManualBlank = 0;
  let outsideScopeParityChanged = false;
  const seenChapters = new Set<string>();

  for (let i = 0; i < ordered.length; i++) {
    const p = ordered[i];
    const cid = p.chapterId || null;

    // Optional sequential chapter recto-start alignment
    if (options.alignChapterStartsToRecto && cid && !seenChapters.has(cid)) {
      seenChapters.add(cid);
      const ch = chMap.get(cid);
      const curPos = result.length + 1;
      if (ch?.startOnRecto && isInScope(p) && curPos % 2 === 0) {
        const prevPage = result[result.length - 1];
        const alignBlank: ColoringBookPage = {
          id: crypto.randomUUID(),
          kind: 'blank',
          materialId: null,
          chapterId: prevPage?.chapterId ?? null,
          blankRole: 'generated-recto-alignment',
          associatedPageId: p.id,
          fitMode: 'contain',
          scalePct: 100,
          offsetXMm: 0,
          offsetYMm: 0,
          rotationDeg: 0,
          borderStyle: 'none',
          caption: '',
          captionPosition: 'none',
          showPageNumber: false,
          order: result.length,
          updatedAt: Date.now(),
        };
        result.push(alignBlank);
        insertions.push({
          role: 'generated-recto-alignment',
          associatedPageId: p.id,
          chapterId: alignBlank.chapterId ?? null,
          atGlobalPage: result.length,
        });
      }
    }

    const inScope = isInScope(p);
    if (!inScope && (result.length + 1) % 2 !== (i + 1) % 2) {
      outsideScopeParityChanged = true;
    }

    if (p.kind !== 'illustration' || !inScope) {
      result.push(p);
      continue;
    }

    // Check recto alignment for this illustration
    let currentPos = result.length + 1;
    if (currentPos % 2 === 0) {
      if (options.alignIllustrationsToRecto) {
        const alignBlank: ColoringBookPage = {
          id: crypto.randomUUID(),
          kind: 'blank',
          materialId: null,
          chapterId: cid,
          blankRole: 'generated-recto-alignment',
          associatedPageId: p.id,
          fitMode: 'contain',
          scalePct: 100,
          offsetXMm: 0,
          offsetYMm: 0,
          rotationDeg: 0,
          borderStyle: 'none',
          caption: '',
          captionPosition: 'none',
          showPageNumber: false,
          order: result.length,
          updatedAt: Date.now(),
        };
        result.push(alignBlank);
        insertions.push({
          role: 'generated-recto-alignment',
          associatedPageId: p.id,
          chapterId: cid,
          atGlobalPage: result.length,
        });
        currentPos = result.length + 1;
      } else {
        conflicts.push({ pageId: p.id, globalPageNumber: currentPos, reason: 'illustration-on-verso' });
        result.push(p);
        continue;
      }
    }

    // Place the odd-recto illustration
    result.push(p);

    if (options.ensureProtectionVerso) {
      const nextOrig = ordered[i + 1];
      if (nextOrig && nextOrig.kind === 'blank') {
        alreadySatisfied++;
        if (getBlankRole(nextOrig) === 'manual') satisfiedByManualBlank++;
      } else {
        const protBlank: ColoringBookPage = {
          id: crypto.randomUUID(),
          kind: 'blank',
          materialId: null,
          chapterId: cid, // Strictly stays in the same chapter as source illustration!
          blankRole: 'generated-protection',
          associatedPageId: p.id,
          fitMode: 'contain',
          scalePct: 100,
          offsetXMm: 0,
          offsetYMm: 0,
          rotationDeg: 0,
          borderStyle: 'none',
          caption: '',
          captionPosition: 'none',
          showPageNumber: false,
          order: result.length,
          updatedAt: Date.now(),
        };
        result.push(protBlank);
        insertions.push({
          role: 'generated-protection',
          associatedPageId: p.id,
          chapterId: cid,
          atGlobalPage: result.length,
        });
      }
    }
  }

  return {
    beforeCount: ordered.length,
    afterCount: result.length,
    insertions,
    alreadySatisfied,
    satisfiedByManualBlank,
    conflicts,
    outsideScopeParityChanged,
    proposedData: {
      ...data,
      pages: result.map((p, idx) => ({ ...p, order: idx })),
    },
  };
}

export function applyChapterSmartVerso(data: ColoringStudioData, options: ChapterSmartVersoOptions): ColoringStudioData {
  return simulateChapterSmartVerso(data, options).proposedData;
}

export interface ColoringChapterIntegrityFinding {
  id: string;
  severity: 'blocker' | 'warning' | 'info';
  code:
    | 'DANGLING_CHAPTER_REF'
    | 'NON_CONTIGUOUS_CHAPTER'
    | 'CROSS_CHAPTER_PROTECTION_PAIR'
    | 'CHAPTER_RECTO_POLICY_UNMET'
    | 'EMPTY_PLANNED_CHAPTER'
    | 'MISSING_CHAPTER_OPENING';
  chapterId?: string;
  chapterName?: string;
  pageIds?: string[];
  pageNumbers?: number[];
}

/** Evaluates chapter-specific structural & parity integrity checks. */
export function evaluateColoringChapterIntegrity(
  data: ColoringStudioData,
  scopeChapterId?: string,
): ColoringChapterIntegrityFinding[] {
  const findings: ColoringChapterIntegrityFinding[] = [];
  const chapters = getOrderedChapters(data);
  const chMap = new Map(chapters.map((c) => [c.id, c]));
  const orderedPages = getOrderedPages(data);
  const pageById = new Map(orderedPages.map((p, i) => [p.id, { page: p, num: i + 1 }]));

  // 1. Dangling chapterId references on pages
  const danglingPages = orderedPages
    .map((p, i) => ({ p, num: i + 1 }))
    .filter(({ p }) => p.chapterId && !chMap.has(p.chapterId));
  if (danglingPages.length > 0 && !scopeChapterId) {
    findings.push({
      id: 'chapter-dangling-refs',
      severity: 'blocker',
      code: 'DANGLING_CHAPTER_REF',
      pageIds: danglingPages.map((x) => x.p.id),
      pageNumbers: danglingPages.map((x) => x.num),
    });
  }

  // 2. Cross-chapter generated protection blank provenance
  const crossPairs = orderedPages
    .map((p, i) => ({ p, num: i + 1 }))
    .filter(({ p }) => {
      if (p.kind !== 'blank' || getBlankRole(p) !== 'generated-protection' || !p.associatedPageId) return false;
      const assoc = pageById.get(p.associatedPageId);
      if (!assoc) return false;
      if (scopeChapterId && p.chapterId !== scopeChapterId && assoc.page.chapterId !== scopeChapterId) return false;
      return (p.chapterId || null) !== (assoc.page.chapterId || null);
    });
  if (crossPairs.length > 0) {
    findings.push({
      id: 'chapter-cross-pairs',
      severity: 'warning',
      code: 'CROSS_CHAPTER_PROTECTION_PAIR',
      pageIds: crossPairs.map((x) => x.p.id),
      pageNumbers: crossPairs.map((x) => x.num),
    });
  }

  // 3. Per-chapter checks (contiguity, empty planned info, recto policy, missing opening)
  const targetChapters = scopeChapterId ? chapters.filter((c) => c.id === scopeChapterId) : chapters;
  for (const ch of targetChapters) {
    const sum = summarizeColoringChapter(data, ch.id);
    if (sum.nonContiguous) {
      findings.push({
        id: `chapter-noncontig-${ch.id}`,
        severity: 'warning',
        code: 'NON_CONTIGUOUS_CHAPTER',
        chapterId: ch.id,
        chapterName: ch.name,
      });
    }
    if (sum.totalPages === 0) {
      findings.push({
        id: `chapter-empty-${ch.id}`,
        severity: 'info',
        code: 'EMPTY_PLANNED_CHAPTER',
        chapterId: ch.id,
        chapterName: ch.name,
      });
    } else if (!sum.rectoPolicySatisfied && sum.startPageNumber) {
      const firstPage = orderedPages[sum.startPageNumber - 1];
      findings.push({
        id: `chapter-recto-${ch.id}`,
        severity: 'warning',
        code: 'CHAPTER_RECTO_POLICY_UNMET',
        chapterId: ch.id,
        chapterName: ch.name,
        pageIds: firstPage ? [firstPage.id] : [],
        pageNumbers: [sum.startPageNumber],
      });
    }
    if (ch.openingPageId && !pageById.has(ch.openingPageId)) {
      findings.push({
        id: `chapter-opening-missing-${ch.id}`,
        severity: 'warning',
        code: 'MISSING_CHAPTER_OPENING',
        chapterId: ch.id,
        chapterName: ch.name,
      });
    }
  }

  return findings;
}

export interface ColoringChapterProofPlan {
  chapterIds: string[];
  chapterNames: string[];
  sourcePageCount: number;
  outputPageCount: number;
  globalRanges: string[];
  firstGlobalPageNumber: number | null;
  firstOriginalParity: 'recto' | 'verso' | null;
  parityShiftWarning: boolean;
  leadingBlankAdded: boolean;
  /** Immutable cloned page list ready for `buildColoringInteriorPdf` without mutating project state. */
  pages: ColoringBookPage[];
}

/**
 * Derives an immutable Chapter Proof export plan for 1 or more selected chapters in canonical book order.
 * Never mutates the project, its pages, or its cover plan.
 */
export function buildChapterProofExportPlan(
  project: SapiraBookProject,
  chapterIds: string[],
  options: { preserveOriginalParity?: boolean } = {},
): ColoringChapterProofPlan {
  const data = project.coloringStudio || emptyColoringStudioData();
  const idSet = new Set(chapterIds);
  const blocks = deriveColoringBookBlocks(data).filter(
    (b): b is ColoringChapterBlock => b.kind === 'chapter' && idSet.has(b.chapter.id),
  );

  const chapterNames: string[] = [];
  const seenNames = new Set<string>();
  const globalRanges: string[] = [];
  const entries: ColoringBlockPageEntry[] = [];

  for (const b of blocks) {
    if (!seenNames.has(b.chapter.id)) {
      seenNames.add(b.chapter.id);
      chapterNames.push(b.chapter.name);
    }
    if (b.startPageNumber && b.endPageNumber) {
      globalRanges.push(b.startPageNumber === b.endPageNumber ? `p.${b.startPageNumber}` : `p.${b.startPageNumber}–${b.endPageNumber}`);
    }
    entries.push(...b.pages);
  }

  const first = entries[0] || null;
  const firstGlobalPageNumber = first ? first.globalPageNumber : null;
  const firstOriginalParity = first ? first.parity : null;
  const startsEven = firstOriginalParity === 'verso';
  const leadingBlankAdded = Boolean(options.preserveOriginalParity && startsEven && entries.length > 0);
  const parityShiftWarning = Boolean(startsEven && !leadingBlankAdded);

  const clonedPages: ColoringBookPage[] = entries.map((e, i) => ({
    ...structuredClone(e.page),
    order: i,
  }));

  if (leadingBlankAdded) {
    clonedPages.unshift({
      id: `proof-leading-blank-${crypto.randomUUID()}`,
      kind: 'blank',
      materialId: null,
      chapterId: null,
      blankRole: 'generated-recto-alignment',
      associatedPageId: entries[0].page.id,
      fitMode: 'contain',
      scalePct: 100,
      offsetXMm: 0,
      offsetYMm: 0,
      rotationDeg: 0,
      borderStyle: 'none',
      caption: '',
      captionPosition: 'none',
      showPageNumber: false,
      order: 0,
      updatedAt: Date.now(),
    });
  }

  return {
    chapterIds: [...seenNames],
    chapterNames,
    sourcePageCount: entries.length,
    outputPageCount: clonedPages.length,
    globalRanges,
    firstGlobalPageNumber,
    firstOriginalParity,
    parityShiftWarning,
    leadingBlankAdded,
    pages: clonedPages.map((p, idx) => ({ ...p, order: idx })),
  };
}
