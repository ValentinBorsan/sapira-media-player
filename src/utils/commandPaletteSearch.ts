export type PaletteCategory =
  | 'all'
  | 'commands'
  | 'media'
  | 'radio'
  | 'stories'
  | 'docs'
  | 'playlist';

export interface PaletteCommandRecord {
  id: string;
  cat: Exclude<PaletteCategory, 'all'>;
  title: string;
  subtitle: string;
  terms: string;
  shortcut?: string;
  disabled?: boolean;
  disabledReason?: string;
  quickAccess?: boolean;
}

export interface PaletteGroup<T extends PaletteCommandRecord> {
  key: string;
  label: string;
  items: T[];
}

const RECENT_CMD_KEY = 'sapira.commandPalette.recents.v1';
const MAX_RECENT_IDS = 5;
export const MAX_RENDERED_ITEMS = 80;

/**
 * Normalizes text for diacritic-insensitive, case-insensitive search.
 * Handles Romanian (ă, â, î, ș, ț, ş, ţ), Italian (à, è, é, ì, ò, ù), etc.
 */
export function normalizeSearchText(input: string): string {
  return String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Scores an item against a multi-term query.
 * Priority: exact title match > prefix title match > partial title match > subtitle/alias match.
 * Returns -1 when any query token does not match.
 */
export function scorePaletteItem(
  item: Pick<PaletteCommandRecord, 'title' | 'subtitle' | 'terms'>,
  query: string,
  categoryLabel = ''
): number {
  const parts = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 0;

  const titleNorm = normalizeSearchText(item.title);
  const otherNorm = normalizeSearchText(`${item.subtitle} ${item.terms} ${categoryLabel}`);

  let total = 0;
  for (const part of parts) {
    if (titleNorm === part) {
      total += 100;
    } else if (titleNorm.startsWith(part)) {
      total += 45;
    } else if (titleNorm.includes(part)) {
      total += 25;
    } else if (otherNorm.includes(part)) {
      total += 8;
    } else {
      return -1;
    }
  }
  return total;
}

/**
 * Groups and ranks palette items with zero duplicates across Recente, Acces rapid, and Categories.
 * Caps total rendered rows to MAX_RENDERED_ITEMS for smooth performance on large libraries.
 */
export function groupPaletteItems<T extends PaletteCommandRecord>(params: {
  items: T[];
  query: string;
  activeCategory: PaletteCategory;
  recentIds: string[];
  categoryLabels: Record<Exclude<PaletteCategory, 'all'>, string>;
  recentLabel: string;
  quickAccessLabel: string;
  maxResults?: number;
}): { groups: Array<PaletteGroup<T>>; totalMatched: number } {
  const {
    items,
    query,
    activeCategory,
    recentIds,
    categoryLabels,
    recentLabel,
    quickAccessLabel,
    maxResults = MAX_RENDERED_ITEMS,
  } = params;

  const trimmedQuery = query.trim();

  // Filter by category and score against query
  const scored: Array<{ item: T; rank: number }> = [];
  for (const item of items) {
    if (activeCategory !== 'all' && item.cat !== activeCategory) continue;
    const rank = scorePaletteItem(item, trimmedQuery, categoryLabels[item.cat]);
    if (rank >= 0) {
      scored.push({ item, rank });
    }
  }

  const totalMatched = scored.length;
  const groups: Array<PaletteGroup<T>> = [];
  const usedIds = new Set<string>();
  let remaining = maxResults;

  const pushGroup = (key: string, label: string, list: T[]) => {
    if (remaining <= 0 || list.length === 0) return;
    const sliced = list.slice(0, remaining);
    if (sliced.length === 0) return;
    groups.push({ key, label, items: sliced });
    remaining -= sliced.length;
  };

  if (!trimmedQuery && activeCategory === 'all') {
    const byId = new Map(scored.map((entry) => [entry.item.id, entry.item]));

    // 1. Recent executed commands (stored IDs only, max 5)
    const recentItems: T[] = [];
    for (const id of recentIds) {
      const found = byId.get(id);
      if (found && !usedIds.has(found.id)) {
        usedIds.add(found.id);
        recentItems.push(found);
      }
    }
    pushGroup('recent', recentLabel, recentItems);

    // 2. Quick Access commands
    const quickItems: T[] = [];
    for (const entry of scored) {
      if (entry.item.quickAccess && !usedIds.has(entry.item.id)) {
        usedIds.add(entry.item.id);
        quickItems.push(entry.item);
      }
    }
    pushGroup('quick', quickAccessLabel, quickItems);
  }

  // 3. Remaining items grouped by category
  const buckets = new Map<Exclude<PaletteCategory, 'all'>, Array<{ item: T; rank: number }>>();
  for (const entry of scored) {
    if (usedIds.has(entry.item.id)) continue;
    usedIds.add(entry.item.id);
    const list = buckets.get(entry.item.cat);
    if (list) list.push(entry);
    else buckets.set(entry.item.cat, [entry]);
  }

  const catKeys = Array.from(buckets.keys());
  if (trimmedQuery) {
    catKeys.sort((a, b) => {
      const maxA = Math.max(...(buckets.get(a)?.map((x) => x.rank) ?? [0]));
      const maxB = Math.max(...(buckets.get(b)?.map((x) => x.rank) ?? [0]));
      return maxB - maxA;
    });
  }

  for (const cat of catKeys) {
    const entries = buckets.get(cat) ?? [];
    if (trimmedQuery) {
      entries.sort((a, b) => b.rank - a.rank);
    }
    pushGroup(`cat-${cat}`, categoryLabels[cat], entries.map((e) => e.item));
  }

  return { groups, totalMatched };
}

export function loadRecentCommandIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_CMD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.startsWith('cmd-')).slice(0, MAX_RECENT_IDS);
  } catch {
    return [];
  }
}

export function recordRecentCommandId(id: string): string[] {
  // Only persist safe command IDs (not private local file paths)
  if (!id.startsWith('cmd-') && !id.startsWith('theme-') && !id.startsWith('lang-')) {
    return loadRecentCommandIds();
  }
  const next = [id, ...loadRecentCommandIds().filter((existing) => existing !== id)].slice(0, MAX_RECENT_IDS);
  try {
    localStorage.setItem(RECENT_CMD_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}
