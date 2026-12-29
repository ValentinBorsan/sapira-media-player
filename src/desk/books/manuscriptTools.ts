import type { BookChapter } from './booksStore';

export interface ImportedManuscriptChapter {
  title: string;
  html: string;
}

/**
 * Splits parsed DOCX / ODT / Markdown HTML into logical chapters on `<h1>` boundaries.
 * If no `<h1>` headings exist, returns a single chapter with `fallbackTitle`.
 */
export function splitHtmlIntoImportedChapters(
  rawHtml: string,
  fallbackTitle = 'Capitol importat',
): ImportedManuscriptChapter[] {
  const html = (rawHtml || '').trim();
  if (!html) return [];

  const h1Regex = /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi;
  const matches = [...html.matchAll(h1Regex)];
  if (matches.length === 0) {
    return [{ title: fallbackTitle.trim() || 'Capitol importat', html }];
  }

  const out: ImportedManuscriptChapter[] = [];
  const stripTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

  // Preserve any leading preamble before the first <h1>
  const preamble = html.slice(0, matches[0].index ?? 0).trim();
  if (preamble && stripTags(preamble).length > 0) {
    out.push({ title: fallbackTitle.trim() || 'Introducere', html: preamble });
  }

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const start = (m.index ?? 0) + m[0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? html.length) : html.length;
    const title = stripTags(m[1]) || `${fallbackTitle} ${i + 1}`;
    const body = html.slice(start, end).trim() || '<p><br></p>';
    out.push({ title: title.slice(0, 140), html: body });
  }

  return out;
}

/**
 * Applies clean editorial typography ONLY to text segments outside HTML tags,
 * preserving all HTML attributes, URLs, and inline styles intact:
 * - Straight double quotes "..." -> Romanian „...”, Italian «...», or English “...”
 * - Dialogue hyphens at paragraph start (- Text) or double hyphens (--) -> em-dash (—)
 * - Collapses multiple consecutive spaces & removes orphan spaces before punctuation (.,;:!?)
 * - Three dots (...) -> ellipsis (…)
 */
export function applySmartTypographyHtml(
  html: string,
  locale: 'ro' | 'it' | 'en' = 'ro',
): { html: string; changes: number } {
  if (!html) return { html, changes: 0 };
  const [openQ, closeQ] = locale === 'ro' ? ['„', '”'] : locale === 'it' ? ['«', '»'] : ['“', '”'];
  let quoteOpen = false;
  let changes = 0;

  // Tokenize into HTML tags vs text nodes
  const parts = html.split(/(<[^>]+>)/g);
  const transformed = parts.map((part, idx) => {
    if (part.startsWith('<') && part.endsWith('>')) {
      // Reset quote pairing on block boundaries
      if (/^<\/?(?:p|div|h[1-6]|li|blockquote|br)\b/i.test(part)) quoteOpen = false;
      return part;
    }
    if (!part) return part;

    let text = part;
    const before = text;

    // 1. Leading dialogue dash right after a block opening tag (e.g. <p>- Buna -> <p>— Buna)
    const prevTag = parts[idx - 1] || '';
    if (/^<(?:p|div|li|blockquote)\b/i.test(prevTag)) {
      text = text.replace(/^(\s*)-\s+/, '$1— ');
    }

    // 2. Double hyphens -> em-dash
    text = text.replace(/--+/g, '—');

    // 3. Three dots -> typographic ellipsis
    text = text.replace(/\.{3}/g, '…');

    // 4. Straight double quotes -> locale editorial quotes
    text = text.replace(/"/g, () => {
      const q = quoteOpen ? closeQ : openQ;
      quoteOpen = !quoteOpen;
      return q;
    });

    // 5. Collapse multiple spaces (not newlines/nbsp) and strip orphan space before ,.;:!?
    text = text.replace(/ {2,}/g, ' ');
    text = text.replace(/ ([.,;:!?])/g, '$1');

    if (text !== before) changes++;
    return text;
  });

  return { html: transformed.join(''), changes };
}

export interface BookWideMatchSummary {
  chapterId: string;
  chapterTitle: string;
  count: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Counts literal text matches across all chapters (strictly outside HTML tags). */
export function findBookWideMatches(
  chapters: BookChapter[],
  query: string,
  caseSensitive = false,
): { total: number; perChapter: BookWideMatchSummary[] } {
  if (!query) return { total: 0, perChapter: [] };
  const rx = new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi');
  const perChapter: BookWideMatchSummary[] = [];
  let total = 0;

  for (const ch of chapters) {
    let count = 0;
    const parts = (ch.html || '').split(/(<[^>]+>)/g);
    for (const part of parts) {
      if (!part || (part.startsWith('<') && part.endsWith('>'))) continue;
      const m = part.match(rx);
      if (m) count += m.length;
    }
    if (count > 0) {
      perChapter.push({ chapterId: ch.id, chapterTitle: ch.title, count });
      total += count;
    }
  }
  return { total, perChapter };
}

/** Replaces literal matches across all chapters (strictly outside HTML tags). */
export function replaceBookWideLiteral(
  chapters: BookChapter[],
  query: string,
  replacement: string,
  caseSensitive = false,
): { chapters: BookChapter[]; replacedCount: number; affectedChapters: number } {
  if (!query) return { chapters, replacedCount: 0, affectedChapters: 0 };
  const rx = new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi');
  let replacedCount = 0;
  let affectedChapters = 0;
  const now = Date.now();

  const nextChapters = chapters.map((ch) => {
    let chapterReplaced = 0;
    const parts = (ch.html || '').split(/(<[^>]+>)/g);
    const updated = parts.map((part) => {
      if (!part || (part.startsWith('<') && part.endsWith('>'))) return part;
      return part.replace(rx, () => {
        chapterReplaced++;
        return replacement;
      });
    });
    if (chapterReplaced === 0) return ch;
    replacedCount += chapterReplaced;
    affectedChapters++;
    return { ...ch, html: updated.join(''), updatedAt: now };
  });

  return { chapters: nextChapters, replacedCount, affectedChapters };
}

export interface ExtractedFootnote {
  number: number;
  text: string;
}

/** Builds an inline footnote marker HTML element for the manuscript editor. */
export function makeFootnoteMarkerHtml(number: number, noteText: string): string {
  const safe = noteText
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<sup class="books-footnote-ref" data-footnote="${safe}" title="${safe}">[${number}]</sup>&nbsp;`;
}

/** Extracts ordered footnotes from a chapter's HTML for EPUB/PDF rendering. */
export function extractChapterFootnotes(html: string): ExtractedFootnote[] {
  const out: ExtractedFootnote[] = [];
  const rx = /<sup\b[^>]*data-footnote="([^"]*)"[^>]*>[\s\S]*?<\/sup>/gi;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(html || '')) !== null) {
    const decoded = match[1]
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .trim();
    if (decoded) out.push({ number: out.length + 1, text: decoded });
  }
  return out;
}

/**
 * Converts any non-PNG/JPEG `<img>` inside chapter HTML (e.g. WebP, GIF, SVG) into a
 * local PNG data URL using an offscreen HTMLCanvasElement (browser/Electron renderer only).
 */
export async function convertNonPdfImagesInChapters(
  chapters: BookChapter[],
): Promise<{ chapters: BookChapter[]; convertedCount: number; failedCount: number }> {
  const imgRx = /(<img\b[^>]*\bsrc\s*=\s*["'])(?!data:image\/(?:png|jpe?g);base64,)([^"']+)(["'][^>]*>)/gi;
  let convertedCount = 0;
  let failedCount = 0;
  const now = Date.now();

  const convertSrcToPng = (src: string): Promise<string | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if (!w || !h) return resolve(null);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const nextChapters: BookChapter[] = [];
  for (const ch of chapters) {
    const html = ch.html || '';
    const matches = [...html.matchAll(imgRx)];
    if (matches.length === 0) {
      nextChapters.push(ch);
      continue;
    }
    let nextHtml = html;
    let changed = false;
    for (const m of matches) {
      const full = m[0];
      const prefix = m[1];
      const src = m[2];
      const suffix = m[3];
      const pngDataUrl = await convertSrcToPng(src);
      if (pngDataUrl && pngDataUrl.startsWith('data:image/png;base64,')) {
        nextHtml = nextHtml.replace(full, `${prefix}${pngDataUrl}${suffix}`);
        convertedCount++;
        changed = true;
      } else {
        failedCount++;
      }
    }
    nextChapters.push(changed ? { ...ch, html: nextHtml, updatedAt: now } : ch);
  }

  return { chapters: nextChapters, convertedCount, failedCount };
}
