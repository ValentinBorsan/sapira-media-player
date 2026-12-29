import type { SapiraBookProject } from './booksStore';
import { sanitizeBookHtml } from './booksStore';
import { buildStoredZipArchive } from '../../utils/officeWriter';
import { extractChapterFootnotes } from './manuscriptTools';

export type PublishingTarget = 'interior-pdf' | 'cover-pdf' | 'print-both' | 'digital-pdf' | 'epub';
export type PublishingSeverity = 'BLOCKER' | 'WARNING' | 'OK' | 'NOT_APPLICABLE' | 'NOT_RUN';
export type PublishingCheckCategory = 'metadata' | 'content' | 'fonts' | 'images' | 'cover' | 'engine' | 'validation';
export interface PublishingCheck { code: string; severity: PublishingSeverity; target: PublishingTarget[]; message: string; evidence?: string; category?: PublishingCheckCategory }
export interface EpubImage { path: string; mediaType: string; bytes: Uint8Array; alt: string }
export interface EpubInput { projectId: string; title: string; author: string; language: string; modified: string; chapters: Array<{ id: string; title: string; html: string }>; images: EpubImage[]; coverPath?: string }

const xml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const xhtml = (title: string, body: string, lang: string, stylesheet = "../styles/book.css") => `<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${xml(lang)}" xml:lang="${xml(lang)}"><head><title>${xml(title)}</title><link rel="stylesheet" type="text/css" href="${stylesheet}" /></head><body>${body}</body></html>`;

export function normalizeEpubLanguage(value: string): string | null {
  const raw = value.trim().replace(/_/g, '-');
  if (/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(raw)) return raw;
  const known: Record<string, string> = { romanian:'ro', română:'ro', romana:'ro', italian:'it', italiano:'it', english:'en', inglese:'en', french:'fr', français:'fr', francese:'fr', german:'de', deutsch:'de', tedesco:'de', spanish:'es', español:'es', spagnolo:'es', portuguese:'pt', português:'pt', portoghese:'pt' };
  return known[raw.toLocaleLowerCase()] || null;
}

export function publishingPreflight(project: SapiraBookProject, installedStaticFontFamilies: string[] = []): PublishingCheck[] {
  const checks: PublishingCheck[] = [];
  const add = (code: string, severity: PublishingSeverity, target: PublishingTarget[], message: string, evidence?: string, category?: PublishingCheckCategory) => checks.push({ code, severity, target, message, evidence, category });
  if (!project.title.trim()) add('META_TITLE_MISSING', 'BLOCKER', ['epub','digital-pdf','interior-pdf','print-both'], 'Book title is empty.', undefined, 'metadata');
  else add('META_TITLE_PRESENT', 'OK', ['epub','digital-pdf','interior-pdf','print-both'], 'Book title is present.', undefined, 'metadata');
  const language = normalizeEpubLanguage(project.language || '');
  if (!language) add('META_LANGUAGE_UNMAPPED', 'BLOCKER', ['epub'], 'The author-entered manuscript language is not a recognized language tag. Enter a standard code such as ro, it, or en.', project.language || '(empty)', 'metadata');
  else add('META_LANGUAGE_PRESENT', 'OK', ['epub','digital-pdf','interior-pdf','cover-pdf','print-both'], 'Language metadata can be represented.', language, 'metadata');
  if (!project.chapters.length) add('CONTENT_EMPTY', 'BLOCKER', ['epub','digital-pdf','interior-pdf','print-both'], 'The project has no chapters.', undefined, 'content');
  else add('CONTENT_CHAPTERS_PRESENT', 'OK', ['epub','digital-pdf','interior-pdf','print-both'], `${project.chapters.length} chapters captured.`, undefined, 'content');
  if (!project.author.trim()) add('META_AUTHOR_ABSENT', 'WARNING', ['epub','digital-pdf','interior-pdf'], 'No author was supplied; the exporter will omit creator metadata.', undefined, 'metadata');
  if (project.chapters.some((chapter) => /<img\b(?![^>]*\balt\s*=)[^>]*>/i.test(chapter.html))) add('EPUB_IMAGE_ALT_MISSING', 'WARNING', ['epub'], 'One or more manuscript images do not have alternative text.', undefined, 'images');
  const unsupportedPdfImages = project.chapters.some((chapter) => /<img\b[^>]*\bsrc\s*=\s*["'](?!data:image\/(?:png|jpe?g);base64,)[^"']+["']/i.test(chapter.html));
  if (unsupportedPdfImages) add('PDF_IMAGE_FORMAT_UNSUPPORTED', 'BLOCKER', ['interior-pdf','print-both','digital-pdf'], 'One or more manuscript images are not local PNG/JPEG data URLs and cannot be embedded into PDF.', undefined, 'images');
  const bodyFamily = project.publicationDesign?.typography?.bodyFamily || 'Georgia';
  const titleFamily = project.publicationDesign?.typography?.titleFamily || 'Georgia';
  const availableFamilies = new Set([
    'noto serif',
    'noto sans',
    ...installedStaticFontFamilies.map((f) => f.trim().toLowerCase()).filter(Boolean),
  ]);
  const nonBundled = [...new Set([bodyFamily, titleFamily].filter((f) => !availableFamilies.has(f.trim().toLowerCase())))];
  if (nonBundled.length) {
    add('PDF_FONT_FALLBACK_NOTICE', 'WARNING', ['interior-pdf','cover-pdf','print-both','digital-pdf'], 'Selected system font is not bundled as a static TTF; PDF export will embed bundled Noto Serif / Noto Sans (SIL OFL 1.1) unless a static TTF/OTF is imported.', nonBundled.join(', '), 'fonts');
  } else {
    add('PDF_FONTS_BUNDLED', 'OK', ['interior-pdf','cover-pdf','print-both','digital-pdf'], 'Static TrueType/OpenType fonts are available and will be embedded and subsetted in PDF.', [...new Set([bodyFamily, titleFamily])].join(', '), 'fonts');
  }
  add('PDF_ENGINE_AVAILABLE', 'OK', ['interior-pdf','cover-pdf','print-both','digital-pdf'], 'Sapira Books PDF engine (pdf-lib + fontkit) consumes the immutable Page Layout and Cover Studio plans with MediaBox/BleedBox/TrimBox verification.', undefined, 'engine');
  add('EPUBCHECK_UNAVAILABLE', 'NOT_RUN', ['epub'], 'External EPUBCheck validation is not available in this repository run.', undefined, 'validation');
  if (project.coverDesign) {
    const missingCoverImage = project.coverDesign.layers.find((layer) => layer.visible && layer.kind === 'image' && (layer.imageAssetId === '__legacy__' ? !project.coverDataUrl : !project.coverAssets?.[layer.imageAssetId || '']));
    if (missingCoverImage) add('COVER_IMAGE_MISSING', 'BLOCKER', ['cover-pdf','print-both'], 'A visible cover image layer references a missing asset.', missingCoverImage.name || missingCoverImage.id, 'cover');
  }
  if (project.coverDesign?.mode === 'wrap' && (!project.coverDesign.spine.widthMm || project.coverDesign.spine.needsReview || !project.coverDesign.spine.source.trim())) add('COVER_SPINE_MISSING', 'BLOCKER', ['cover-pdf','print-both'], 'The wrap cover has no confirmed spine width for this configuration.', undefined, 'cover');
  else if (project.coverDesign?.mode === 'wrap' && !project.coverDesign.spine.confirmedBySupplier) add('COVER_SPINE_PROVISIONAL', 'WARNING', ['cover-pdf','print-both'], 'A manual spine width is not supplier-confirmed; output is labeled as a provisional proof.', `${project.coverDesign.spine.widthMm} mm`, 'cover');
  return checks;
}

function stableIdentifier(projectId: string) { return /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(projectId) ? `urn:uuid:${projectId}` : `urn:sapira:project:${encodeURIComponent(projectId)}`; }

export function buildEpubPackage(input: EpubInput): Uint8Array {
  if (!input.title.trim() || !input.chapters.length || !normalizeEpubLanguage(input.language)) throw new Error('epub-metadata-or-content-invalid');
  const lang = normalizeEpubLanguage(input.language)!;
  const chapterNames = input.chapters.map((_, index) => `text/chapter-${String(index + 1).padStart(4, '0')}.xhtml`);
  const imagePaths = new Set<string>();
  for (const image of input.images) {
    if (!/^images\/[a-f0-9]{64}\.(?:png|jpe?g|webp)$/i.test(image.path) || imagePaths.has(image.path) || !['image/png','image/jpeg','image/webp'].includes(image.mediaType) || image.bytes.length > 32 * 1024 * 1024) throw new Error('epub-image-invalid');
    imagePaths.add(image.path);
  }
  if (input.coverPath && !imagePaths.has(input.coverPath)) throw new Error('epub-cover-reference-invalid');
  const entries: Array<{ name: string; content: string | Uint8Array }> = [
    { name: 'mimetype', content: 'application/epub+zip' },
    { name: 'META-INF/container.xml', content: '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
    { name: 'EPUB/styles/book.css', content: 'html{font-size:100%;}body{margin:5%;line-height:1.55;font-family:serif;color:#202020;}h1,h2,h3{line-height:1.2;break-after:avoid;}p{orphans:2;widows:2;}img{max-width:100%;height:auto;} .chapter{break-before:page;} .cover{text-align:center;break-after:page}.cover img{max-height:90vh;}' },
  ];
  const manifest: string[] = [];
  const spine: string[] = [];
  if (input.coverPath) {
    const cover = input.images.find((item) => item.path === input.coverPath)!;
    entries.push({ name: 'EPUB/text/cover.xhtml', content: xhtml(input.title, `<section class="cover"><img src="../${xml(cover.path)}" alt="${xml(cover.alt || input.title)}" /></section>`, lang) });
    manifest.push('<item id="cover-page" href="text/cover.xhtml" media-type="application/xhtml+xml"/><item id="cover-image" href="' + xml(cover.path) + '" media-type="' + cover.mediaType + '" properties="cover-image"/>');
    spine.push('<itemref idref="cover-page"/>');
  }
  for (let index = 0; index < input.chapters.length; index++) {
    const chapter = input.chapters[index];
    const id = `chapter-${index + 1}`;
    const body = `<section class="chapter"><h1>${xml(chapter.title || `Chapter ${index + 1}`)}</h1>${chapter.html}</section>`;
    entries.push({ name: `EPUB/${chapterNames[index]}`, content: xhtml(chapter.title, body, lang) });
    manifest.push(`<item id="${id}" href="${chapterNames[index]}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="${id}"/>`);
  }
  const nav = input.chapters.map((chapter, index) => `<li><a href="${chapterNames[index]}">${xml(chapter.title || `Chapter ${index + 1}`)}</a></li>`).join('');
  entries.push({ name: 'EPUB/nav.xhtml', content: xhtml(`${input.title} contents`, `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${nav}</ol></nav>`, lang, 'styles/book.css') });
  manifest.push('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>', '<item id="style" href="styles/book.css" media-type="text/css"/>');
  for (let index = 0; index < input.images.length; index++) {
    const image = input.images[index];
    const filename = image.path.slice('images/'.length);
    entries.push({ name: `EPUB/images/${filename}`, content: image.bytes });
    manifest.push(`<item id="image-${index + 1}" href="images/${xml(filename)}" media-type="${image.mediaType}"/>`);
  }
  entries.push({ name: 'EPUB/package.opf', content: `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="${xml(lang)}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="pub-id">${xml(stableIdentifier(input.projectId))}</dc:identifier><dc:title>${xml(input.title)}</dc:title>${input.author.trim() ? `<dc:creator>${xml(input.author.trim())}</dc:creator>` : ''}<dc:language>${xml(lang)}</dc:language><meta property="dcterms:modified">${xml(input.modified)}</meta></metadata><manifest>${manifest.join('')}</manifest><spine>${spine.join('')}</spine></package>` });
  return buildStoredZipArchive(entries);
}

function decodeDataImage(dataUrl: string, alt: string): { mediaType: string; bytes: Uint8Array } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) return null;
  const raw = atob(match[2]);
  const bytes = Uint8Array.from(raw, (char) => char.charCodeAt(0));
  if (!bytes.length || bytes.length > 32 * 1024 * 1024) return null;
  void alt;
  return { mediaType: match[1].toLowerCase(), bytes };
}
async function validateImageDecode(bytes: Uint8Array, mediaType: string) {
  if (typeof createImageBitmap !== 'function') throw new Error('epub-image-decoder-unavailable');
  const copy = new Uint8Array(bytes.byteLength); copy.set(bytes);
  const bitmap = await createImageBitmap(new Blob([copy.buffer], { type: mediaType }));
  try {
    if (bitmap.width < 1 || bitmap.height < 1) throw new Error('epub-image-decode-invalid-dimensions');
  } finally { bitmap.close(); }
}
async function sha256(bytes: Uint8Array) { const copy = new Uint8Array(bytes.byteLength); copy.set(bytes); return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', copy.buffer))).map((value) => value.toString(16).padStart(2, '0')).join(''); }

export async function makeBookEpub(project: SapiraBookProject, includeLegacyCover: boolean): Promise<{ bytes: Uint8Array; warnings: string[] }> {
  const lang = normalizeEpubLanguage(project.language || '');
  if (!lang || !project.title.trim() || !project.chapters.length) throw new Error('epub-preflight-blocked');
  const images: EpubImage[] = [];
  const warnings: string[] = [];
  const imageByData = new Map<string, string>();
  const addImage = async (dataUrl: string, alt: string) => {
    const decoded = decodeDataImage(dataUrl, alt);
    if (!decoded) throw new Error('epub-image-invalid-or-unsupported');
    await validateImageDecode(decoded.bytes, decoded.mediaType);
    const hash = await sha256(decoded.bytes);
    const ext = decoded.mediaType === 'image/jpeg' ? 'jpg' : decoded.mediaType.split('/')[1];
    const path = `images/${hash}.${ext}`;
    if (!images.some((item) => item.path === path)) images.push({ path, mediaType: decoded.mediaType, bytes: decoded.bytes, alt });
    imageByData.set(dataUrl, path);
    return path;
  };
  const chapters: EpubInput['chapters'] = [];
  for (const chapter of project.chapters) {
    const sourceTemplate = document.createElement('template');
    sourceTemplate.innerHTML = chapter.html;
    const before = sourceTemplate.content.textContent || '';
    const clean = sanitizeBookHtml(sourceTemplate.innerHTML);
    const template = document.createElement('template'); template.innerHTML = clean;
    if ((template.content.textContent || '').replace(/\s+/g,' ').trim() !== before.replace(/\s+/g,' ').trim()) throw new Error('epub-sanitizer-would-remove-text');
    for (const img of Array.from(template.content.querySelectorAll('img'))) {
      const source = img.getAttribute('src') || '';
      if (!source.startsWith('data:image/')) throw new Error('epub-remote-or-missing-image-reference');
      const imagePath = imageByData.get(source) || await addImage(source, img.getAttribute('alt') || '');
      if (!img.getAttribute('alt')) warnings.push(`Image in chapter “${chapter.title}” has no alternative text.`);
      img.setAttribute('src', `../${imagePath}`);
    }
    for (const anchor of Array.from(template.content.querySelectorAll('a[href]'))) {
      const href = anchor.getAttribute('href') || '';
      if (/^(?:\/\/|\/|\\\\|javascript:|vbscript:|file:|data:|blob:)/i.test(href) || /(?:^|\/)\.\.(?:\/|$)/.test(href) || /^(?:https?:|mailto:)/i.test(href) === false && /^[a-z][a-z0-9+.-]*:/i.test(href)) throw new Error('epub-external-or-unsafe-link');
    }
    const footnotes = extractChapterFootnotes(chapter.html);
    const footnoteSection = footnotes.length > 0
      ? `<aside epub:type="footnotes" class="books-footnotes"><hr/><ol>${footnotes.map((fn) => `<li id="fn-${fn.number}">[${fn.number}] ${xml(fn.text)}</li>`).join('')}</ol></aside>`
      : '';
    chapters.push({ id: chapter.id, title: chapter.title, html: template.innerHTML + footnoteSection });
  }
  let coverPath: string | undefined;
  if (includeLegacyCover && project.coverDataUrl) coverPath = await addImage(project.coverDataUrl, project.title);
  const bytes = buildEpubPackage({ projectId: project.id, title: project.title, author: project.author, language: lang, modified: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), chapters, images, coverPath });
  return { bytes, warnings };
}

export async function fingerprintBookProject(project: SapiraBookProject): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify(project));
  return sha256(data);
}
