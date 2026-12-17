// Zero-dependency EPUB (.epub) parser using native DecompressionStream + DOMParser

export interface EpubChapter {
  index: number;
  title: string;
  href: string;
  html: string;
}

export interface ParsedEpub {
  title: string;
  author: string;
  coverUrl?: string;
  chapters: EpubChapter[];
  dispose: () => void;
}

interface ZipEntry {
  name: string;
  method: number;
  compSize: number;
  localHeaderOffset: number;
}

function readZipEntries(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = bytes.byteLength;
  let eocdOffset = -1;
  const searchStart = Math.max(0, len - 65557);
  for (let i = len - 22; i >= searchStart; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid EPUB archive (missing ZIP directory).');

  const cdCount = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const map = new Map<string, ZipEntry>();
  let pos = cdOffset;

  for (let i = 0; i < cdCount && pos + 46 <= len; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    map.set(name, { name, method, compSize, localHeaderOffset });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return map;
}

const MAX_ZIP_ENTRY_BYTES = 25 * 1024 * 1024;
const MAX_ZIP_TOTAL_BYTES = 120 * 1024 * 1024;
const MAX_EPUB_CHAPTERS = 300;

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error('Archive entry exceeds safe decompression limit.');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function extractBytes(bytes: Uint8Array, entry: ZipEntry, remainingBudget: number): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lh = entry.localHeaderOffset;
  if (view.getUint32(lh, true) !== 0x04034b50) throw new Error(`Corrupt EPUB entry: ${entry.name}`);
  const nameLen = view.getUint16(lh + 26, true);
  const extraLen = view.getUint16(lh + 28, true);
  const start = lh + 30 + nameLen + extraLen;
  const comp = bytes.subarray(start, start + entry.compSize);
  const cap = Math.min(MAX_ZIP_ENTRY_BYTES, Math.max(0, remainingBudget));
  if (entry.method === 0) {
    if (comp.byteLength > cap) throw new Error('Archive entry exceeds safe size limit.');
    return comp;
  }
  if (entry.method === 8) {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(comp.byteLength);
    copy.set(comp);
    writer.write(copy).catch(() => {});
    writer.close().catch(() => {});
    return readStreamWithLimit(ds.readable, cap);
  }
  throw new Error(`Unsupported compression method ${entry.method}`);
}

function resolveRelPath(baseDir: string, rel: string): string {
  const clean = decodeURIComponent(rel.split('#')[0].split('?')[0]);
  if (clean.startsWith('/')) return clean.slice(1);
  const parts = (baseDir ? `${baseDir}/${clean}` : clean).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return out.join('/');
}

function guessMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'svg') return 'image/svg+xml';
  return 'application/octet-stream';
}

function byLocal(root: Element | Document, name: string): Element[] {
  const res: Element[] = [];
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === name) res.push(all[i]);
  }
  return res;
}

export async function parseEpubBuffer(input: Uint8Array | ArrayBuffer, fallbackTitle = 'E-Book'): Promise<ParsedEpub> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const entries = readZipEntries(bytes);
  const decoder = new TextDecoder('utf-8');
  const blobUrls: string[] = [];
  let totalDecompressed = 0;

  const safeExtract = async (entry: ZipEntry): Promise<Uint8Array> => {
    const raw = await extractBytes(bytes, entry, MAX_ZIP_TOTAL_BYTES - totalDecompressed);
    totalDecompressed += raw.byteLength;
    return raw;
  };

  const readText = async (path: string): Promise<string | null> => {
    const e = entries.get(path);
    if (!e) return null;
    return decoder.decode(await safeExtract(e));
  };

  const mediaCache = new Map<string, string>();
  const getBlobUrl = async (path: string): Promise<string | null> => {
    if (mediaCache.has(path)) return mediaCache.get(path)!;
    const e = entries.get(path);
    if (!e) return null;
    const raw = await safeExtract(e);
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    const url = URL.createObjectURL(new Blob([copy], { type: guessMime(path) }));
    blobUrls.push(url);
    mediaCache.set(path, url);
    return url;
  };

  // Locate OPF via META-INF/container.xml
  let opfPath = '';
  const containerXml = await readText('META-INF/container.xml');
  if (containerXml) {
    const cDoc = new DOMParser().parseFromString(containerXml, 'application/xml');
    const rootfile = byLocal(cDoc, 'rootfile')[0];
    opfPath = rootfile?.getAttribute('full-path') || '';
  }
  if (!opfPath) {
    for (const k of entries.keys()) {
      if (/\.opf$/i.test(k)) {
        opfPath = k;
        break;
      }
    }
  }
  if (!opfPath) throw new Error('Invalid EPUB (missing OPF package file).');

  const opfXml = await readText(opfPath);
  if (!opfXml) throw new Error('Invalid EPUB (unreadable OPF package).');
  const opfDoc = new DOMParser().parseFromString(opfXml, 'application/xml');
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';

  const title = byLocal(opfDoc, 'title')[0]?.textContent?.trim() || fallbackTitle.replace(/\.epub$/i, '');
  const author = byLocal(opfDoc, 'creator')[0]?.textContent?.trim() || '';

  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  for (const item of byLocal(opfDoc, 'item')) {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    const mediaType = item.getAttribute('media-type') || '';
    const properties = item.getAttribute('properties') || '';
    if (id && href) manifest.set(id, { href, mediaType, properties });
  }

  // Locate cover image from OPF manifest (EPUB3 properties="cover-image" or EPUB2 <meta name="cover">)
  let coverBlobUrl: string | undefined;
  let coverItem = Array.from(manifest.values()).find((m) =>
    /\bcover-image\b/i.test(m.properties)
  );
  if (!coverItem) {
    const coverMeta = byLocal(opfDoc, 'meta').find(
      (el) => (el.getAttribute('name') || '').toLowerCase() === 'cover'
    );
    const coverId = coverMeta?.getAttribute('content') || '';
    if (coverId) coverItem = manifest.get(coverId);
  }
  if (coverItem && /^image\//i.test(coverItem.mediaType)) {
    const coverPath = resolveRelPath(opfDir, coverItem.href);
    coverBlobUrl = (await getBlobUrl(coverPath)) || undefined;
  }

  // Optional TOC labels from NCX
  const tocLabels = new Map<string, string>();
  const ncxItem = Array.from(manifest.values()).find((m) => m.mediaType.includes('ncx') || /\.ncx$/i.test(m.href));
  if (ncxItem) {
    const ncxPath = resolveRelPath(opfDir, ncxItem.href);
    const ncxDir = ncxPath.includes('/') ? ncxPath.slice(0, ncxPath.lastIndexOf('/')) : '';
    const ncxXml = await readText(ncxPath);
    if (ncxXml) {
      const nDoc = new DOMParser().parseFromString(ncxXml, 'application/xml');
      for (const np of byLocal(nDoc, 'navPoint')) {
        const lbl = byLocal(np, 'text')[0]?.textContent?.trim() || '';
        const src = byLocal(np, 'content')[0]?.getAttribute('src') || '';
        if (lbl && src) {
          tocLabels.set(resolveRelPath(ncxDir, src), lbl);
        }
      }
    }
  }

  const spineIds = byLocal(opfDoc, 'itemref')
    .map((ir) => ir.getAttribute('idref') || '')
    .filter(Boolean);

  const chapters: EpubChapter[] = [];

  for (const idref of spineIds.slice(0, MAX_EPUB_CHAPTERS)) {
    const item = manifest.get(idref);
    if (!item || !/html|xhtml|xml/i.test(item.mediaType)) continue;
    const chPath = resolveRelPath(opfDir, item.href);
    const chDir = chPath.includes('/') ? chPath.slice(0, chPath.lastIndexOf('/')) : '';
    const rawHtml = await readText(chPath);
    if (!rawHtml) continue;

    const parsedDoc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const body = parsedDoc.body;
    if (!body) continue;

    // Convert SVG-wrapped cover/illustration images (<svg><image xlink:href="..."/></svg>) into safe <img> before stripping <svg>
    const svgs = Array.from(body.querySelectorAll('svg'));
    for (const svg of svgs) {
      const svgImg = svg.querySelector('image');
      const rawHref =
        svgImg?.getAttribute('xlink:href') ||
        svgImg?.getAttribute('href') ||
        svgImg?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ||
        '';
      if (rawHref && !/^https?:|^data:|^javascript:|^vbscript:/i.test(rawHref.trim())) {
        const imgEl = parsedDoc.createElement('img');
        imgEl.setAttribute('src', rawHref.trim());
        imgEl.setAttribute('alt', title);
        imgEl.setAttribute('class', 'epub-cover-img');
        svg.replaceWith(imgEl);
      } else {
        svg.remove();
      }
    }

    // Strict XSS & external-resource sanitization
    body
      .querySelectorAll('script, style, iframe, object, embed, form, link, meta, base, noscript, template, svg, math, audio, video, source, canvas')
      .forEach((el) => el.remove());

    // Resolve local embedded images to Blob URLs before stripping unsafe URLs
    const imgs = Array.from(body.querySelectorAll('img'));
    for (const img of imgs) {
      const srcAttr = img.getAttribute('src');
      if (!srcAttr) continue;
      if (/^https?:|^data:|^javascript:|^vbscript:/i.test(srcAttr.trim())) {
        img.removeAttribute('src');
        continue;
      }
      const imgPath = resolveRelPath(chDir, srcAttr);
      const blobUrl = await getBlobUrl(imgPath);
      if (blobUrl) {
        img.setAttribute('src', blobUrl);
        const cls = (img.getAttribute('class') || '').toLowerCase();
        const parentCls = (img.parentElement?.getAttribute('class') || '').toLowerCase();
        const alt = (img.getAttribute('alt') || '').trim();
        const nextText = (img.nextSibling?.textContent || '').trimStart();
        const parentText = (img.parentElement?.textContent || '').trim();
        const isDropcap =
          /\b(dropcap|drop-cap|initial|lettrine|firstletter|first-letter|cap)\b/i.test(`${cls} ${parentCls}`) ||
          (alt.length === 1 && /[a-zA-ZĂÂÎȘȚăâîșț]/.test(alt) && nextText.length > 0 && parentText.length > 10);
        if (isDropcap && alt.length === 1) {
          // Replace decorative letter image with real text so words read correctly in every theme
          const letter = parsedDoc.createElement('span');
          letter.setAttribute('class', 'epub-dropcap-letter');
          letter.textContent = alt;
          img.replaceWith(letter);
          continue;
        }
        if (isDropcap) {
          img.setAttribute('class', 'epub-dropcap');
          const parent = img.parentElement;
          if (
            parent &&
            parent.tagName === 'DIV' &&
            parent.children.length === 1 &&
            parentText.length === 0 &&
            parent.nextElementSibling?.tagName === 'P'
          ) {
            parent.nextElementSibling.prepend(img);
            parent.remove();
          }
        } else if (/\bcover\b/i.test(`${cls} ${parentCls}`) || /\bcover\b/i.test(imgPath)) {
          img.setAttribute('class', 'epub-cover-img');
        } else if (parentText.length > 0 && img.parentElement && ['P', 'SPAN', 'DIV'].includes(img.parentElement.tagName)) {
          img.setAttribute('class', 'epub-inline-img');
        }
      } else {
        img.removeAttribute('src');
      }
    }

    body.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim();
        if (
          name.startsWith('on') ||
          name === 'style' ||
          name === 'srcdoc' ||
          name === 'formaction' ||
          name === 'xlink:href' ||
          /^(javascript|vbscript|data):/i.test(val)
        ) {
          el.removeAttribute(attr.name);
        } else if (name === 'href') {
          if (!val.startsWith('#')) {
            el.removeAttribute(attr.name);
          }
        } else if (name === 'src' && !val.startsWith('blob:')) {
          el.removeAttribute(attr.name);
        }
      }
    });

    const heading =
      tocLabels.get(chPath) ||
      body.querySelector('h1, h2, h3')?.textContent?.trim() ||
      parsedDoc.title?.trim() ||
      `Chapter ${chapters.length + 1}`;

    let cleanHtml = body.innerHTML.trim();
    const isCoverChapter =
      /cover/i.test(chPath) || /cover/i.test(heading) || /cover/i.test(idref);
    if (isCoverChapter && coverBlobUrl && !/<img\b/i.test(cleanHtml)) {
      cleanHtml = `<div class="epub-cover-wrap"><img class="epub-cover-img" src="${coverBlobUrl}" alt="${title.replace(/"/g, '&quot;')}" /></div>`;
    }
    if (!cleanHtml) continue;

    chapters.push({
      index: chapters.length,
      title: heading.slice(0, 80),
      href: chPath,
      html: cleanHtml,
    });
  }

  return {
    title,
    author,
    coverUrl: coverBlobUrl,
    chapters,
    dispose: () => {
      for (const u of blobUrls) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
    },
  };
}
