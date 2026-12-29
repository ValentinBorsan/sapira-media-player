import type { BookChapter, SapiraBookProject } from './booksStore';
import { extractChapterFootnotes } from './manuscriptTools';
import { calculateBookDesignGeometry, type PublicationDesign } from './bookDesign';

export type LayoutZone = 'front' | 'body' | 'back';
export type LayoutSectionKind = 'title' | 'copyright' | 'dedication' | 'toc' | 'preface' | 'acknowledgements' | 'blank' | 'custom';
export type ChapterStart = 'next-page' | 'recto' | 'verso' | 'continuous';
export type FolioStyle = 'none' | 'roman' | 'arabic';
export type FolioPosition = 'center' | 'outside' | 'none';

export interface EditorialSection {
  id: string;
  kind: LayoutSectionKind;
  zone: 'front' | 'back';
  title: string;
  html: string;
  includeInContents: boolean;
}
export interface ChapterLayoutRule { chapterId: string; start: ChapterStart }
export interface BookPageLayoutSettings {
  version: 1;
  sections: EditorialSection[];
  contents: { enabled: boolean; title: string; leaders: boolean; includeFrontMatter: boolean };
  numbering: { front: FolioStyle; bodyStart: number; backContinues: boolean };
  rules: {
    bodyStart: 'recto' | 'verso';
    defaultChapterStart: ChapterStart;
    chapterOverrides: ChapterLayoutRule[];
    headerLeft: 'none' | 'book' | 'chapter' | 'author';
    headerRight: 'none' | 'book' | 'chapter' | 'author';
    suppressHeaderOnOpenings: boolean;
    footerPosition: FolioPosition;
    suppressFolioOnOpenings: boolean;
    minimumWidowOrphanLines: 1 | 2 | 3;
    keepHeadingWithNext: boolean;
  };
}

export const DEFAULT_PAGE_LAYOUT: BookPageLayoutSettings = {
  version: 1, sections: [],
  contents: { enabled: false, title: 'Contents', leaders: true, includeFrontMatter: false },
  numbering: { front: 'none', bodyStart: 1, backContinues: true },
  rules: { bodyStart: 'recto', defaultChapterStart: 'next-page', chapterOverrides: [], headerLeft: 'none', headerRight: 'none', suppressHeaderOnOpenings: true, footerPosition: 'outside', suppressFolioOnOpenings: true, minimumWidowOrphanLines: 2, keepHeadingWithNext: true },
};

const allowedSectionKinds = ['title', 'copyright', 'dedication', 'toc', 'preface', 'acknowledgements', 'blank', 'custom'];
const allowedStarts = ['next-page', 'recto', 'verso', 'continuous'];
const allowedFolio = ['none', 'roman', 'arabic'];
const allowedHeader = ['none', 'book', 'chapter', 'author'];

export function validatePageLayout(value: unknown): BookPageLayoutSettings {
  if (!value || typeof value !== 'object') throw new Error('book-page-layout-invalid');
  const raw = value as BookPageLayoutSettings;
  if (raw.version !== 1 || !Array.isArray(raw.sections) || raw.sections.length > 200 || !raw.contents || !raw.numbering || !raw.rules) throw new Error('book-page-layout-invalid');
  const ids = new Set<string>();
  const sections = raw.sections.map((section) => {
    if (!section || typeof section.id !== 'string' || !section.id || section.id.length > 160 || ids.has(section.id) || !allowedSectionKinds.includes(section.kind) || !['front', 'back'].includes(section.zone) || typeof section.title !== 'string' || section.title.length > 500 || typeof section.html !== 'string' || section.html.length > 2_000_000) throw new Error('book-page-layout-section-invalid');
    ids.add(section.id);
    return { ...section };
  });
  if (typeof raw.contents.enabled !== 'boolean' || typeof raw.contents.title !== 'string' || raw.contents.title.length > 240 || typeof raw.contents.leaders !== 'boolean' || typeof raw.contents.includeFrontMatter !== 'boolean') throw new Error('book-page-layout-contents-invalid');
  if (!allowedFolio.includes(raw.numbering.front) || !Number.isSafeInteger(raw.numbering.bodyStart) || raw.numbering.bodyStart < 1 || raw.numbering.bodyStart > 10000 || typeof raw.numbering.backContinues !== 'boolean') throw new Error('book-page-layout-numbering-invalid');
  const rules = raw.rules;
  if (!['recto', 'verso'].includes(rules.bodyStart) || !allowedStarts.includes(rules.defaultChapterStart) || !Array.isArray(rules.chapterOverrides) || rules.chapterOverrides.length > 10000 || rules.chapterOverrides.some((item) => !item || typeof item.chapterId !== 'string' || !allowedStarts.includes(item.start)) || !allowedHeader.includes(rules.headerLeft) || !allowedHeader.includes(rules.headerRight) || typeof rules.suppressHeaderOnOpenings !== 'boolean' || !['center', 'outside', 'none'].includes(rules.footerPosition) || typeof rules.suppressFolioOnOpenings !== 'boolean' || ![1, 2, 3].includes(rules.minimumWidowOrphanLines) || typeof rules.keepHeadingWithNext !== 'boolean') throw new Error('book-page-layout-rules-invalid');
  return structuredClone({ ...raw, sections });
}

export interface LayoutSourceBlock {
  id: string;
  chapterId?: string;
  sectionId?: string;
  title?: string;
  text: string;
  kind: 'paragraph' | 'heading' | 'image' | 'blank';
  imageWidthUm?: number;
  imageHeightUm?: number;
  imageSrc?: string;
  zone: LayoutZone;
  html?: string;
}
export interface LayoutRect { xUm: number; yUm: number; widthUm: number; heightUm: number }
export interface PdfBoxPt { xPt: number; yPt: number; widthPt: number; heightPt: number }
export interface LayoutPagePdfBoxes { mediaBox: PdfBoxPt; bleedBox: PdfBoxPt; trimBox: PdfBoxPt }
export interface LayoutTextRun { text: string; bold?: boolean; italic?: boolean }
export interface LayoutLine {
  text: string;
  textStart: number;
  textEnd: number;
  xUm: number;
  baselineYUm: number;
  widthUm: number;
  lineHeightUm: number;
  fontFamily: string;
  fontSizePt: number;
  alignment: 'left' | 'center' | 'right' | 'justify';
  runs: LayoutTextRun[];
}
export interface LayoutFragment { blockId: string; chapterId?: string; sectionId?: string; textStart?: number; textEnd?: number; text: string; kind: LayoutSourceBlock['kind']; sourceHtml?: string; assetReference?: string; imageSrc?: string; xUm: number; yUm: number; widthUm: number; heightUm: number; lines?: LayoutLine[] }
export interface LayoutPage {
  physicalIndex: number;
  zone: LayoutZone;
  role: 'content' | 'intentional-blank' | 'generated-blank';
  printedLabel: string | null;
  parity: 'recto' | 'verso';
  trim: LayoutRect;
  bleed: LayoutRect;
  text: LayoutRect;
  header: LayoutRect;
  footer: LayoutRect;
  pdfBoxes: LayoutPagePdfBoxes;
  chapterId?: string;
  chapterTitle?: string;
  opening: boolean;
  headerLeftText: string;
  headerRightText: string;
  footerText: string;
  footerPosition: FolioPosition;
  fragments: LayoutFragment[];
  diagnostics: string[];
}
export interface PageLayoutPlan {
  version: 1;
  engineVersion: 'sapira-page-layout-1';
  fingerprint: string;
  projectId: string;
  sourceRevision: number;
  fontIdentity: string;
  designSnapshot: PublicationDesign;
  pages: LayoutPage[];
  contentsEntries: Array<{ title: string; chapterId?: string; sectionId?: string; physicalPage: number; printedLabel: string | null }>;
  contentsConverged: boolean;
  iterations: number;
  diagnostics: string[];
  createdAt: number;
}
export interface LayoutInput {
  project: Pick<SapiraBookProject, 'id' | 'revision' | 'title' | 'author' | 'chapters'>;
  design: PublicationDesign;
  settings: BookPageLayoutSettings;
  blocks: LayoutSourceBlock[];
  fontIdentity: string;
  measureTextUm: (text: string, family: string, sizePt: number, weight?: number, italic?: boolean) => number;
}

const umPerPoint = 25_400 / 72;
const ptPerUm = 72 / 25_400;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)));
}

function extractInlineStyleRuns(html: string | undefined, plainText: string): Array<{ start: number; end: number; bold: boolean; italic: boolean }> {
  if (!html || !/<(?:strong|b|em|i)\b/i.test(html)) {
    return [{ start: 0, end: plainText.length, bold: false, italic: false }];
  }
  const tokens = html.split(/(<\/?[a-z0-9]+(?:\s[^>]*)?>)/gi);
  let boldDepth = 0;
  let italicDepth = 0;
  let built = '';
  const rawRuns: Array<{ start: number; end: number; bold: boolean; italic: boolean }> = [];
  for (const token of tokens) {
    if (!token) continue;
    const tagMatch = /^<(\/?)([a-z0-9]+)\b/i.exec(token);
    if (tagMatch) {
      const closing = tagMatch[1] === '/';
      const name = tagMatch[2].toLowerCase();
      if (name === 'strong' || name === 'b') boldDepth = Math.max(0, boldDepth + (closing ? -1 : 1));
      else if (name === 'em' || name === 'i') italicDepth = Math.max(0, italicDepth + (closing ? -1 : 1));
      continue;
    }
    const decoded = decodeHtmlEntities(token).replace(/\s+/gu, ' ');
    if (!decoded) continue;
    const trimmedStart = built.length === 0 ? decoded.replace(/^\s+/u, '') : decoded;
    if (!trimmedStart) continue;
    const start = built.length;
    built += trimmedStart;
    rawRuns.push({ start, end: built.length, bold: boldDepth > 0, italic: italicDepth > 0 });
  }
  const normalizedBuilt = built.replace(/\s+$/u, '');
  if (normalizedBuilt !== plainText) {
    return [{ start: 0, end: plainText.length, bold: false, italic: false }];
  }
  return rawRuns.length ? rawRuns : [{ start: 0, end: plainText.length, bold: false, italic: false }];
}

function sliceLineRuns(styleRuns: Array<{ start: number; end: number; bold: boolean; italic: boolean }>, plainText: string, lineStart: number, lineEnd: number, defaultBold: boolean): LayoutTextRun[] {
  const out: LayoutTextRun[] = [];
  for (const run of styleRuns) {
    const s = Math.max(lineStart, run.start);
    const e = Math.min(lineEnd, run.end);
    if (e <= s) continue;
    const text = plainText.slice(s, e);
    const bold = defaultBold || run.bold;
    const italic = run.italic;
    const prev = out.at(-1);
    if (prev && Boolean(prev.bold) === bold && Boolean(prev.italic) === italic) prev.text += text;
    else out.push({ text, ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}) });
  }
  return out.length ? out : [{ text: plainText.slice(lineStart, lineEnd), ...(defaultBold ? { bold: true } : {}) }];
}

export function computePagePdfBoxes(design: PublicationDesign, side: 'recto' | 'verso'): LayoutPagePdfBoxes {
  const geometry = calculateBookDesignGeometry(design, side);
  const leftBleedUm = side === 'recto' ? design.bleed.innerUm : design.bleed.outerUm;
  const mediaW = geometry.extendedWidthUm * ptPerUm;
  const mediaH = geometry.extendedHeightUm * ptPerUm;
  return {
    mediaBox: { xPt: 0, yPt: 0, widthPt: mediaW, heightPt: mediaH },
    bleedBox: { xPt: 0, yPt: 0, widthPt: mediaW, heightPt: mediaH },
    trimBox: {
      xPt: leftBleedUm * ptPerUm,
      yPt: design.bleed.bottomUm * ptPerUm,
      widthPt: design.trimWidthUm * ptPerUm,
      heightPt: design.trimHeightUm * ptPerUm,
    },
  };
}
function safeHash(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
function parity(index: number): 'recto' | 'verso' { return index % 2 ? 'recto' : 'verso'; }
function roman(value: number): string {
  const symbols: Array<[number, string]> = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
  let n = value; let out = '';
  for (const [amount, symbol] of symbols) while (n >= amount) { out += symbol; n -= amount; }
  return out.toLowerCase();
}
function graphemes(text: string): Array<{ value: string; start: number; end: number }> {
  const Segmenter = (Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: string }) => { segment(text: string): Iterable<{ segment: string; index: number }> } }).Segmenter;
  if (Segmenter) return Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (part) => ({ value: part.segment, start: part.index, end: part.index + part.segment.length }));
  let offset = 0;
  return Array.from(text, (value) => { const start = offset; offset += value.length; return { value, start, end: offset }; });
}

function makePage(index: number, zone: LayoutZone, design: PublicationDesign, settings: BookPageLayoutSettings, role: LayoutPage['role'] = 'content'): LayoutPage {
  const side = parity(index);
  const geometry = calculateBookDesignGeometry(design, side);
  const innerBleed = side === 'recto' ? design.bleed.innerUm : design.bleed.outerUm;
  const opening = false;
  return {
    physicalIndex: index, zone, role,
    printedLabel: zone === 'front' ? (settings.numbering.front === 'none' ? null : `${settings.numbering.front === 'roman' ? roman(index) : index}`) : zone === 'body' ? String(settings.numbering.bodyStart + index - 1) : settings.numbering.backContinues ? String(settings.numbering.bodyStart + index - 1) : null,
    parity: side,
    trim: { xUm: 0, yUm: 0, widthUm: design.trimWidthUm, heightUm: design.trimHeightUm },
    bleed: { xUm: -innerBleed, yUm: -design.bleed.topUm, widthUm: geometry.extendedWidthUm, heightUm: geometry.extendedHeightUm },
    text: { xUm: geometry.textXUm, yUm: geometry.textYUm, widthUm: geometry.textWidthUm, heightUm: geometry.textHeightUm },
    header: { xUm: geometry.textXUm, yUm: Math.max(0, design.margins.topUm - Math.round(umPerPoint * 14)), widthUm: geometry.textWidthUm, heightUm: Math.round(umPerPoint * 10) },
    footer: { xUm: geometry.textXUm, yUm: design.trimHeightUm - design.margins.bottomUm + Math.round(umPerPoint * 4), widthUm: geometry.textWidthUm, heightUm: Math.round(umPerPoint * 10) },
    pdfBoxes: computePagePdfBoxes(design, side),
    opening, headerLeftText: '', headerRightText: '', footerText: '', footerPosition: settings.rules.footerPosition, fragments: [], diagnostics: [],
  };
}

function assignFolioLabels(pages: LayoutPage[], settings: BookPageLayoutSettings) {
  const bodyStartIndex = pages.findIndex((item) => item.zone === 'body');
  pages.forEach((item, index) => {
    const bodyPosition = settings.numbering.bodyStart + index - Math.max(0, bodyStartIndex);
    item.physicalIndex = index + 1;
    item.parity = parity(index + 1);
    item.printedLabel = item.role !== 'content' || item.opening && settings.rules.suppressFolioOnOpenings
      ? null
      : item.zone === 'front'
        ? settings.numbering.front === 'none' ? null : settings.numbering.front === 'roman' ? roman(index + 1) : String(index + 1)
        : item.zone === 'body' ? String(bodyPosition)
          : settings.numbering.backContinues ? String(bodyPosition) : null;
  });
}

function wrapText(block: LayoutSourceBlock, widthUm: number, family: string, sizePt: number, measure: LayoutInput['measureTextUm']): Array<{ text: string; start: number; end: number; widthUm: number }> {
  const out: Array<{ text: string; start: number; end: number; widthUm: number }> = [];
  const source = block.text;
  if (!source) return out;
  const words = Array.from(source.matchAll(/\S+|\s+/gu), (match) => ({ value: match[0], start: match.index || 0, end: (match.index || 0) + match[0].length }));
  let line = '', start = 0, end = 0;
  const flush = () => { if (line) out.push({ text: line, start, end, widthUm: measure(line, family, sizePt) }); line = ''; };
  for (const word of words) {
    const candidate = line + word.value;
    if (measure(candidate, family, sizePt) <= widthUm || !line && /^\s+$/u.test(word.value)) {
      if (!line) start = word.start;
      line = candidate; end = word.end;
      continue;
    }
    if (line) flush();
    if (/^\s+$/u.test(word.value)) {
      // Preserve source coverage at a visual line boundary; trailing spaces do not consume visible ink.
      if (out.length) {
        const previous = out.at(-1)!;
        previous.text += word.value;
        previous.end = word.end;
      } else {
        line = word.value; start = word.start; end = word.end;
      }
      continue;
    }
    if (measure(word.value, family, sizePt) <= widthUm) { line = word.value.replace(/^\s+/u, ''); start = word.start + (word.value.length - word.value.trimStart().length); end = word.end; continue; }
    let chunk = '';
    for (const part of graphemes(word.value)) {
      if (chunk && measure(chunk + part.value, family, sizePt) > widthUm) {
        out.push({ text: chunk, start, end: part.start, widthUm: measure(chunk, family, sizePt) });
        chunk = ''; start = part.start;
      }
      if (!chunk) start = part.start;
      chunk += part.value; end = part.end;
    }
    line = chunk;
  }
  flush();
  return out;
}

export function paginateBook(input: LayoutInput): PageLayoutPlan {
  const { project, design, settings, blocks } = input;
  const withoutDisabledToc = settings.contents.enabled ? blocks : blocks.filter((block) => block.title !== '__toc-anchor__');
  const sourceBlocks = settings.contents.enabled && !withoutDisabledToc.some((block) => block.title === '__toc-anchor__')
    ? (() => { const copy = [...withoutDisabledToc]; const index = copy.findIndex((block) => block.zone === 'body'); copy.splice(index < 0 ? 0 : index, 0, { id: 'layout:toc-anchor', title: '__toc-anchor__', text: '', kind: 'blank' as const, zone: 'front' as const }); return copy; })()
    : withoutDisabledToc;
  const canonical = JSON.stringify({ projectId: project.id, revision: project.revision, design, settings, blocks: sourceBlocks.map(({ id, chapterId, sectionId, text, kind, html, imageWidthUm, imageHeightUm, imageSrc }) => ({ id, chapterId, sectionId, text, kind, html, imageWidthUm, imageHeightUm, image: imageSrc ? safeHash(imageSrc) : undefined })), fontIdentity: input.fontIdentity });
  const fingerprint = safeHash(canonical);
  const pages: LayoutPage[] = [];
  const allDiagnostics: string[] = [];
  const appendPage = (zone: LayoutZone, role: LayoutPage['role'] = 'content') => { const page = makePage(pages.length + 1, zone, design, settings, role); pages.push(page); return page; };
  const currentZone = () => pages.at(-1)?.zone;
  const ensurePage = (zone: LayoutZone) => currentZone() === zone && pages.at(-1)?.role === 'content' ? pages.at(-1)! : appendPage(zone);
  let page = appendPage(sourceBlocks.some((block) => block.zone === 'front') ? 'front' : sourceBlocks.some((block) => block.zone === 'body') ? 'body' : 'back');
  const placeBlock = (block: LayoutSourceBlock) => {
    if (block.kind === 'blank') {
      if (currentZone() === block.zone && page.role === 'content' && page.fragments.length === 0) page.role = 'intentional-blank';
      else page = appendPage(block.zone, 'intentional-blank');
      return;
    }
    page = ensurePage(block.zone);
    if (block.sectionId && block.kind === 'heading' && page.fragments.length && page.fragments.at(-1)?.sectionId !== block.sectionId) page = appendPage(block.zone);
    if (block.chapterId && page.chapterId !== block.chapterId) {
      const rule = settings.rules.chapterOverrides.find((item) => item.chapterId === block.chapterId)?.start || settings.rules.defaultChapterStart;
      const isChapterOpening = block.kind === 'heading';
      if (isChapterOpening && rule !== 'continuous' && page.fragments.length) page = appendPage('body');
      const hasEarlierBodyPage = pages.some((candidate) => candidate !== page && candidate.zone === 'body');
      if (isChapterOpening && !hasEarlierBodyPage && page.parity !== settings.rules.bodyStart) { page.role = 'generated-blank'; page = appendPage('body'); }
      if (isChapterOpening && rule === 'recto' && page.parity !== 'recto') { appendPage('body', 'generated-blank'); page = appendPage('body'); }
      if (isChapterOpening && rule === 'verso' && page.parity !== 'verso') { appendPage('body', 'generated-blank'); page = appendPage('body'); }
      if (isChapterOpening) { page.chapterId = block.chapterId; page.chapterTitle = block.title || ''; page.opening = true; }
      else if (page.zone === 'body') { page.chapterId = block.chapterId; page.chapterTitle = project.chapters.find((chapter) => chapter.id === block.chapterId)?.title || ''; }
    }
    const titleBlock = block.kind === 'heading';
    const family = titleBlock ? design.typography.titleFamily : design.typography.bodyFamily;
    const size = titleBlock ? design.typography.chapterTitleSizePt : design.typography.bodySizePt;
    const lineHeightUm = Math.max(1, Math.round(size * umPerPoint * (titleBlock ? 1.2 : design.typography.bodyLineHeight)));
    let cursor = 0;
    if (block.kind === 'image') {
      const maxWidth = page.text.widthUm;
      const sourceWidth = block.imageWidthUm || maxWidth;
      const sourceHeight = block.imageHeightUm || Math.round(maxWidth * .66);
      if (!block.imageWidthUm || !block.imageHeightUm) { const diagnostic = `image-dimensions-unavailable:${block.id}`; page.diagnostics.push(diagnostic); allDiagnostics.push(diagnostic); }
      const scale = Math.min(1, maxWidth / sourceWidth, page.text.heightUm / sourceHeight);
      const w = Math.max(1, Math.round(sourceWidth * scale));
      const h = Math.max(1, Math.round(sourceHeight * scale));
      if (page.text.yUm + page.fragments.reduce((sum, item) => sum + item.heightUm, 0) + h > page.text.yUm + page.text.heightUm) page = appendPage(block.zone);
      if (block.chapterId && page.zone === 'body') { page.chapterId = block.chapterId; page.chapterTitle = project.chapters.find((chapter) => chapter.id === block.chapterId)?.title || ''; }
      page.fragments.push({ blockId: block.id, chapterId: block.chapterId, sectionId: block.sectionId, text: '', kind: block.kind, assetReference: block.imageSrc ? safeHash(block.imageSrc) : block.id, imageSrc: block.imageSrc, xUm: page.text.xUm, yUm: page.text.yUm + page.fragments.reduce((sum, item) => sum + item.heightUm, 0), widthUm: w, heightUm: Math.min(h, page.text.heightUm) });
      return;
    }
    const lines = wrapText(block, page.text.widthUm, family, size, input.measureTextUm);
    if (!lines.length) return;
    const styleRuns = extractInlineStyleRuns(block.html, block.text);
    const alignment: LayoutLine['alignment'] = titleBlock ? design.typography.chapterTitleAlignment : design.typography.bodyAlignment;
    const baselineOffsetUm = Math.round(size * umPerPoint * 0.82);
    while (cursor < lines.length) {
      page = ensurePage(block.zone);
      const used = page.fragments.reduce((sum, item) => sum + item.heightUm, 0);
      const available = page.text.heightUm - used;
      const capacity = Math.max(1, Math.floor(available / lineHeightUm));
      if (available < lineHeightUm && used > 0) { page = appendPage(block.zone); continue; }
      if (available < lineHeightUm) {
        const diagnostic = `line-exceeds-text-area:${block.id}`;
        page.diagnostics.push(diagnostic); allDiagnostics.push(diagnostic);
      }
      if (block.chapterId && page.zone === 'body' && !page.chapterId) {
        page.chapterId = block.chapterId;
        page.chapterTitle = project.chapters.find((chapter) => chapter.id === block.chapterId)?.title || '';
      }
      let take = Math.min(capacity, lines.length - cursor);
      if (take < lines.length - cursor && take < settings.rules.minimumWidowOrphanLines) { page = appendPage(block.zone); continue; }
      if (take < lines.length - cursor && lines.length - cursor - take < settings.rules.minimumWidowOrphanLines && take > settings.rules.minimumWidowOrphanLines) take -= settings.rules.minimumWidowOrphanLines - (lines.length - cursor - take);
      const selected = lines.slice(cursor, cursor + take);
      const textStart = selected[0].start, textEnd = selected.at(-1)!.end;
      const gap = block.kind === 'paragraph' ? Math.round((cursor === 0 ? design.typography.paragraphSpaceBeforeUm : 0) + design.typography.paragraphSpaceAfterUm) : 0;
      const y = page.text.yUm + used + gap;
      const placedLines: LayoutLine[] = selected.map((line, lineIdx) => {
        const isFirstLineOfParagraph = !titleBlock && cursor === 0 && lineIdx === 0;
        const indentUm = isFirstLineOfParagraph ? design.typography.firstLineIndentUm : 0;
        return {
          text: line.text,
          textStart: line.start,
          textEnd: line.end,
          xUm: page.text.xUm + indentUm,
          baselineYUm: y + lineIdx * lineHeightUm + baselineOffsetUm,
          widthUm: line.widthUm,
          lineHeightUm,
          fontFamily: family,
          fontSizePt: size,
          alignment,
          runs: sliceLineRuns(styleRuns, block.text, line.start, line.end, titleBlock),
        };
      });
      page.fragments.push({ blockId: block.id, chapterId: block.chapterId, sectionId: block.sectionId, textStart, textEnd, text: block.text.slice(textStart, textEnd), kind: block.kind, sourceHtml: cursor === 0 && take === lines.length ? block.html : undefined, xUm: page.text.xUm, yUm: y, widthUm: page.text.widthUm, heightUm: take * lineHeightUm + gap, lines: placedLines });
      cursor += take;
      if (cursor < lines.length) page = appendPage(block.zone);
    }
    if (titleBlock && page.fragments.length) {
      const used = page.fragments.reduce((sum, item) => sum + item.heightUm, 0);
      const space = design.typography.chapterTitleSpaceAfterUm;
      if (used + space < page.text.heightUm) page.fragments.push({ blockId: `${block.id}:space`, chapterId: block.chapterId, text: '', kind: 'blank', xUm: page.text.xUm, yUm: page.text.yUm + used, widthUm: page.text.widthUm, heightUm: space });
    }
  };
  const tocBlock = (label: string, title: string, id: string): LayoutSourceBlock => {
    let leaders = '';
    const width = calculateBookDesignGeometry(design, 'recto').textWidthUm;
    const family = design.typography.bodyFamily;
    const size = design.typography.bodySizePt;
    if (settings.contents.leaders && label !== '—') while (leaders.length < 120 && input.measureTextUm(`${title}   ${leaders} ${label}`, family, size) <= width) leaders += '·';
    return { id, title, text: `${title}${leaders ? `   ${leaders} ` : '   '}${label}`, kind: 'paragraph', zone: 'front' };
  };
  const layoutOnce = (tocEntries: Array<{ title: string; physical: number; label: string | null }>) => {
    pages.length = 0; allDiagnostics.length = 0;
    page = appendPage(sourceBlocks.some((block) => block.zone === 'front') ? 'front' : sourceBlocks.some((block) => block.zone === 'body') ? 'body' : 'back');
    const ordered = [...sourceBlocks];
    for (let blockIndex = 0; blockIndex < ordered.length; blockIndex++) {
      const block = ordered[blockIndex];
      if (settings.contents.enabled && block.kind === 'blank' && block.title === '__toc-anchor__') {
        placeBlock({ id: 'layout:toc:title', sectionId: 'layout:toc', title: settings.contents.title, text: settings.contents.title, kind: 'heading', zone: 'front' });
        for (const entry of tocEntries) placeBlock(tocBlock(entry.label || '—', entry.title, `layout:toc:${entry.title}`));
      } else {
        if (block.kind === 'heading' && settings.rules.keepHeadingWithNext && ordered[blockIndex + 1] && page.zone === block.zone && page.fragments.length) {
          const titleHeight = Math.round(design.typography.chapterTitleSizePt * umPerPoint * 1.2);
          const bodyLineHeight = Math.round(design.typography.bodySizePt * umPerPoint * design.typography.bodyLineHeight);
          const used = page.fragments.reduce((sum, fragment) => sum + fragment.heightUm, 0);
          if (used + titleHeight + bodyLineHeight > page.text.heightUm) page = appendPage(block.zone);
        }
        placeBlock(block);
      }
    }
  };
  let tocEntries: Array<{ title: string; physical: number; label: string | null }> = [];
  let previous = '';
  let converged = !settings.contents.enabled;
  let iterations = 0;
  const seenSignatures = new Set<string>();
  let finalContentsEntries: PageLayoutPlan['contentsEntries'] = [];
  while (iterations < 6) {
    iterations++;
    layoutOnce(tocEntries);
    assignFolioLabels(pages, settings);
    const chapterEntries = pages.filter((item) => item.opening && item.chapterId).map((item) => ({ title: item.chapterTitle || project.chapters.find((chapter) => chapter.id === item.chapterId)?.title || '', chapterId: item.chapterId, physical: item.physicalIndex, label: item.printedLabel }));
    const frontEntries = settings.contents.includeFrontMatter
      ? settings.sections.filter((section) => section.zone === 'front' && section.includeInContents && section.kind !== 'blank' && section.kind !== 'toc').flatMap((section) => {
        const target = pages.find((candidate) => candidate.fragments.some((fragment) => fragment.sectionId === section.id));
        return target ? [{ title: section.title, sectionId: section.id, physical: target.physicalIndex, label: target.printedLabel }] : [];
      })
      : [];
    const next: Array<{ title: string; chapterId?: string; sectionId?: string; physical: number; label: string | null }> = [...frontEntries, ...chapterEntries];
    finalContentsEntries = next.map((entry) => ({ title: entry.title, chapterId: entry.chapterId, sectionId: entry.sectionId, physicalPage: entry.physical, printedLabel: entry.label }));
    const signature = JSON.stringify(next);
    if (signature === previous || !settings.contents.enabled) { converged = true; break; }
    if (signature === JSON.stringify(tocEntries)) { converged = true; break; }
    if (seenSignatures.has(signature)) break;
    seenSignatures.add(signature);
    previous = signature; tocEntries = next;
  }
  if (!converged) allDiagnostics.push('contents-did-not-converge');
  pages.forEach((item) => {
    if (item.role !== 'content') {
      item.headerLeftText = '';
      item.headerRightText = '';
      item.footerText = '';
      item.header.heightUm = 0;
      item.footer.heightUm = 0;
      item.printedLabel = null;
      return;
    }
    const headerValue = (kind: typeof settings.rules.headerLeft) => kind === 'book' ? project.title : kind === 'author' ? project.author : kind === 'chapter' ? item.chapterTitle || '' : '';
    const leftKind = item.parity === 'recto' ? settings.rules.headerLeft : settings.rules.headerRight;
    const rightKind = item.parity === 'recto' ? settings.rules.headerRight : settings.rules.headerLeft;
    item.headerLeftText = item.opening && settings.rules.suppressHeaderOnOpenings ? '' : headerValue(leftKind);
    item.headerRightText = item.opening && settings.rules.suppressHeaderOnOpenings ? '' : headerValue(rightKind);
    item.footerText = item.opening && settings.rules.suppressFolioOnOpenings || settings.rules.footerPosition === 'none' ? '' : item.printedLabel || '';
    if (item.opening && settings.rules.suppressHeaderOnOpenings) item.header.heightUm = 0;
    if (item.opening && settings.rules.suppressFolioOnOpenings) item.printedLabel = null;
  });
  assignFolioLabels(pages, settings);
  const normalizedPages = pages.map((item, index) => {
    const side = parity(index + 1);
    return { ...item, physicalIndex: index + 1, parity: side, pdfBoxes: computePagePdfBoxes(design, side) };
  });
  return { version: 1, engineVersion: 'sapira-page-layout-1', fingerprint, projectId: project.id, sourceRevision: project.revision, fontIdentity: input.fontIdentity, designSnapshot: structuredClone(design), pages: normalizedPages, contentsEntries: finalContentsEntries, contentsConverged: converged, iterations, diagnostics: [...new Set(allDiagnostics)], createdAt: Date.now() };
}

export function blocksFromProject(project: Pick<SapiraBookProject, 'chapters'>, sections: EditorialSection[]): LayoutSourceBlock[] {
  const blocks: LayoutSourceBlock[] = [];
  const sectionBlocks = (section: EditorialSection): LayoutSourceBlock[] => {
    if (section.kind === 'blank') return [{ id: `section:${section.id}:blank`, sectionId: section.id, title: section.title, text: '', kind: 'blank', zone: section.zone }];
    if (section.kind === 'toc') return [{ id: 'layout:toc-anchor', sectionId: section.id, title: '__toc-anchor__', text: '', kind: 'blank', zone: 'front' }];
    const parser = new DOMParser();
    const doc = parser.parseFromString(section.html, 'text/html');
    const nodes = Array.from(doc.body.querySelectorAll('h1,h2,h3,p,blockquote,li,div'));
    const selected = nodes.filter((node) => !Array.from(node.parentElement ? [node.parentElement] : []).some((parent) => ['P', 'DIV', 'BLOCKQUOTE', 'LI'].includes(parent.tagName)) || ['P','H1','H2','H3','BLOCKQUOTE','LI'].includes(node.tagName));
    const list = selected.length ? selected : doc.body.childNodes.length ? [doc.body] : [];
    const blocks = list.map((node, index) => ({ id: `section:${section.id}:${index}`, sectionId: section.id, title: section.title, text: (node.textContent || '').replace(/\s+/gu, ' ').trim(), kind: /^H[1-3]$/u.test(node.nodeName) ? 'heading' as const : 'paragraph' as const, zone: section.zone, html: (node as Element).outerHTML || node.textContent || '' })).filter((block) => block.text);
    if (!blocks.length && section.title && ['dedication','preface','acknowledgements','custom'].includes(section.kind)) blocks.push({ id: `section:${section.id}:heading`, sectionId: section.id, title: section.title, text: section.title, kind: 'heading', zone: section.zone, html: `<h1>${section.title.replace(/[&<>"']/gu, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)}</h1>` });
    return blocks;
  };
  for (const section of sections.filter((item) => item.zone === 'front')) blocks.push(...sectionBlocks(section));
  for (const chapter of project.chapters) {
    blocks.push({ id: `chapter:${chapter.id}:title`, chapterId: chapter.id, title: chapter.title, text: chapter.title, kind: 'heading', zone: 'body' });
    const doc = new DOMParser().parseFromString(chapter.html, 'text/html');
    const elements = Array.from(doc.body.querySelectorAll('h1,h2,h3,h4,p,blockquote,li,pre,img'));
    const leafBlocks = elements.filter((element) => !Array.from(element.children).some((child) => ['P','DIV','BLOCKQUOTE','LI'].includes(child.tagName)));
    const source = leafBlocks.length ? leafBlocks : doc.body.textContent?.trim() ? [doc.body] : [];
    source.forEach((element, index) => {
      if (element.tagName === 'IMG') {
        const image = element as HTMLImageElement;
        const match = /data:image\//iu.test(image.src);
        if (match) blocks.push({ id: `chapter:${chapter.id}:image:${index}`, chapterId: chapter.id, text: '', kind: 'image', imageSrc: image.src, imageWidthUm: image.width ? Math.round(image.width * 25400 / 96) : undefined, imageHeightUm: image.height ? Math.round(image.height * 25400 / 96) : undefined, zone: 'body' });
        else blocks.push({ id: `chapter:${chapter.id}:image-missing:${index}`, chapterId: chapter.id, text: '', kind: 'image', zone: 'body' });
        return;
      }
      const text = (element.textContent || '').replace(/\s+/gu, ' ').trim();
      if (!text) return;
      blocks.push({ id: `chapter:${chapter.id}:block:${index}`, chapterId: chapter.id, title: element.tagName.startsWith('H') ? text : undefined, text, kind: element.tagName.startsWith('H') ? 'heading' : 'paragraph', zone: 'body', html: (element as Element).outerHTML || text });
    });
    const footnotes = extractChapterFootnotes(chapter.html);
    footnotes.forEach((fn) => {
      const line = `[${fn.number}] ${fn.text}`;
      blocks.push({ id: `chapter:${chapter.id}:footnote:${fn.number}`, chapterId: chapter.id, text: line, kind: 'paragraph', zone: 'body', html: `<p class="books-footnote-item">${line}</p>` });
    });
  }
  for (const section of sections.filter((item) => item.zone === 'back')) blocks.push(...sectionBlocks(section));
  return blocks;
}

export function chapterStartRule(settings: BookPageLayoutSettings, chapter: BookChapter): ChapterStart {
  return settings.rules.chapterOverrides.find((item) => item.chapterId === chapter.id)?.start || settings.rules.defaultChapterStart;
}
