import type { ManuscriptBookmark } from './booksStore';

export interface TextMatch {
  start: number;
  end: number;
}

/** Search is literal and canonical-equivalent (NFC), without changing manuscript text. */
export function findLiteralMatches(text: string, query: string, caseSensitive = false): TextMatch[] {
  if (!query) return [];
  const sourceMap: Array<{ start: number; end: number }> = [];
  let normalized = '';
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;
  const segments: Array<{ segment: string; index: number }> = segmenter
    ? Array.from(segmenter.segment(text), (part) => ({ segment: part.segment, index: part.index }))
    : (() => { const result: Array<{ segment: string; index: number }> = []; let index = 0; for (const segment of text) { result.push({ segment, index }); index += segment.length; } return result; })();
  for (let index = 0; index < segments.length; index++) {
    const part = segments[index];
    const start = part.index;
    const end = segments[index + 1]?.index ?? text.length;
    const value = caseSensitive ? part.segment.normalize('NFC') : part.segment.normalize('NFC').toLowerCase();
    normalized += value;
    for (let unit = 0; unit < value.length; unit++) sourceMap.push({ start, end });
  }
  const needle = caseSensitive ? query.normalize('NFC') : query.normalize('NFC').toLowerCase();
  if (!needle) return [];
  const matches: TextMatch[] = [];
  let cursor = 0;
  while (cursor <= normalized.length - needle.length) {
    const found = normalized.indexOf(needle, cursor);
    if (found < 0) break;
    const first = sourceMap[found];
    const last = sourceMap[found + needle.length - 1];
    if (first && last) matches.push({ start: first.start, end: last.end });
    cursor = found + Math.max(needle.length, 1);
  }
  return matches;
}

export function createBookmarkAnchor(text: string, position: number, selectedText: string, input: Pick<ManuscriptBookmark, 'id' | 'projectId' | 'chapterId' | 'label' | 'revision'>, now = Date.now()): ManuscriptBookmark {
  const safePosition = Math.max(0, Math.min(text.length, position));
  const quote = selectedText || text.slice(Math.max(0, safePosition - 18), Math.min(text.length, safePosition + 18));
  const quotePosition = selectedText ? safePosition : Math.max(0, safePosition - 18);
  return {
    ...input,
    position: safePosition,
    offsetInQuote: selectedText ? 0 : safePosition - quotePosition,
    quote,
    prefix: text.slice(Math.max(0, quotePosition - 32), quotePosition),
    suffix: text.slice(quotePosition + quote.length, quotePosition + quote.length + 32),
    createdAt: now,
    updatedAt: now,
  };
}

/** Returns a location only when stored context resolves uniquely. */
export function resolveBookmarkPosition(text: string, bookmark: ManuscriptBookmark, currentRevision: number): number | null {
  if (currentRevision === bookmark.revision && bookmark.position <= text.length) {
    const start = bookmark.position - bookmark.offsetInQuote;
    if (start >= 0 && text.slice(start, start + bookmark.quote.length) === bookmark.quote) return bookmark.position;
  }
  if (!bookmark.quote) return null;
  const candidates: number[] = [];
  let cursor = 0;
  while (cursor <= text.length - bookmark.quote.length) {
    const found = text.indexOf(bookmark.quote, cursor);
    if (found < 0) break;
    const hasPrefix = !bookmark.prefix || text.slice(Math.max(0, found - bookmark.prefix.length), found) === bookmark.prefix;
    const after = found + bookmark.quote.length;
    const hasSuffix = !bookmark.suffix || text.slice(after, after + bookmark.suffix.length) === bookmark.suffix;
    if (hasPrefix && hasSuffix) candidates.push(found);
    cursor = found + 1;
  }
  return candidates.length === 1 ? candidates[0] + bookmark.offsetInQuote : null;
}
