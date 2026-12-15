// Zero-dependency OpenXML PowerPoint (.pptx) parser using native DecompressionStream + DOMParser

export interface PptxTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fontSizePt?: number;
  fontFamily?: string;
}

export interface PptxParagraph {
  runs: PptxTextRun[];
  align: 'left' | 'center' | 'right' | 'justify';
  bullet: boolean;
  level: number;
}

export interface PptxTextElement {
  kind: 'text';
  x: number; // percentage 0..100
  y: number;
  w: number;
  h: number;
  rotDeg?: number;
  bgColor?: string;
  bgOpacity?: number;
  borderColor?: string;
  borderRadius?: string;
  vAlign?: 'top' | 'middle' | 'bottom';
  isBadge?: boolean;
  paragraphs: PptxParagraph[];
  isTitle?: boolean;
}

export interface PptxImageElement {
  kind: 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  rotDeg?: number;
  src: string;
}

export interface PptxTableElement {
  kind: 'table';
  x: number;
  y: number;
  w: number;
  h: number;
  rows: string[][];
}

export type PptxElement = PptxTextElement | PptxImageElement | PptxTableElement;

export interface PptxSlide {
  index: number;
  background: string;
  backgroundImage?: string;
  elements: PptxElement[];
  notes: string;
}

export interface ParsedPptx {
  widthPt: number;
  heightPt: number;
  aspectRatio: number;
  slides: PptxSlide[];
  usedFonts: string[];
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

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const searchStart = Math.max(0, len - 65557);
  for (let i = len - 22; i >= searchStart; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid PPTX archive (missing ZIP directory).');
  }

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

const MAX_PPTX_ENTRY_BYTES = 25 * 1024 * 1024;
const MAX_PPTX_TOTAL_BYTES = 120 * 1024 * 1024;
const MAX_PPTX_SLIDES = 250;

async function readStreamCapped(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array> {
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
          throw new Error('PPTX archive entry exceeds safe decompression limit.');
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

async function extractEntryBytes(bytes: Uint8Array, entry: ZipEntry, remainingBudget: number): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lh = entry.localHeaderOffset;
  if (view.getUint32(lh, true) !== 0x04034b50) {
    throw new Error(`Corrupt ZIP entry: ${entry.name}`);
  }
  const nameLen = view.getUint16(lh + 26, true);
  const extraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + nameLen + extraLen;
  const compressed = bytes.subarray(dataStart, dataStart + entry.compSize);
  const cap = Math.min(MAX_PPTX_ENTRY_BYTES, Math.max(0, remainingBudget));

  if (entry.method === 0) {
    if (compressed.byteLength > cap) throw new Error('PPTX archive entry exceeds safe size limit.');
    return compressed;
  }
  if (entry.method === 8) {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    writer.write(copy).catch(() => {});
    writer.close().catch(() => {});
    return readStreamCapped(ds.readable, cap);
  }
  throw new Error(`Unsupported ZIP compression method ${entry.method}`);
}

function normalizePath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (baseDir ? `${baseDir}/${target}` : target).split('/');
  const resolved: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') resolved.pop();
    else resolved.push(p);
  }
  return resolved.join('/');
}

function guessMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'bmp') return 'image/bmp';
  return 'application/octet-stream';
}

function byLocal(root: Element | Document, localName: string): Element[] {
  const out: Element[] = [];
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) out.push(all[i]);
  }
  return out;
}

function firstByLocal(root: Element | Document, localName: string): Element | null {
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) return all[i];
  }
  return null;
}

function directChildByLocal(parent: Element, localName: string): Element | null {
  for (let i = 0; i < parent.children.length; i++) {
    if (parent.children[i].localName === localName) return parent.children[i];
  }
  return null;
}

function resolveAlpha(node: Element | null): number | undefined {
  if (!node) return undefined;
  const alpha = firstByLocal(node, 'alpha');
  if (!alpha) return undefined;
  const val = Number(alpha.getAttribute('val') || 0);
  if (val > 0 && val <= 100000) return val / 100000;
  return undefined;
}

function hexToRgba(hex: string, alpha?: number): string {
  if (alpha === undefined || alpha >= 0.999) return hex;
  const m = hex.match(/^#([0-9a-fA-F]{6})$/);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function resolveColor(node: Element | null, themeColors: Record<string, string>): string | undefined {
  if (!node) return undefined;
  const srgb = firstByLocal(node, 'srgbClr');
  if (srgb) {
    const val = srgb.getAttribute('val');
    if (val && /^[0-9a-fA-F]{6}$/.test(val)) return `#${val}`;
  }
  const scheme = firstByLocal(node, 'schemeClr');
  if (scheme) {
    const val = scheme.getAttribute('val') || '';
    const mapped =
      val === 'tx1' || val === 'dk1' ? themeColors.dk1 || '#111827'
        : val === 'bg1' || val === 'lt1' ? themeColors.lt1 || '#ffffff'
          : val === 'tx2' || val === 'dk2' ? themeColors.dk2 || '#334155'
            : val === 'bg2' || val === 'lt2' ? themeColors.lt2 || '#f1f5f9'
              : themeColors[val];
    if (mapped) return mapped;
  }
  return undefined;
}

function parseRels(xmlText: string): Map<string, { target: string; type: string }> {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const map = new Map<string, { target: string; type: string }>();
  for (const rel of byLocal(doc, 'Relationship')) {
    const id = rel.getAttribute('Id') || '';
    const target = rel.getAttribute('Target') || '';
    const type = rel.getAttribute('Type') || '';
    if (id && target) map.set(id, { target, type });
  }
  return map;
}

export async function parsePptxBuffer(input: Uint8Array | ArrayBuffer): Promise<ParsedPptx> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const entries = readZipEntries(bytes);
  const decoder = new TextDecoder('utf-8');
  const blobUrls: string[] = [];
  let totalDecompressed = 0;

  const safeExtract = async (entry: ZipEntry): Promise<Uint8Array> => {
    const raw = await extractEntryBytes(bytes, entry, MAX_PPTX_TOTAL_BYTES - totalDecompressed);
    totalDecompressed += raw.byteLength;
    return raw;
  };

  const readText = async (path: string): Promise<string | null> => {
    const entry = entries.get(path);
    if (!entry) return null;
    const raw = await safeExtract(entry);
    return decoder.decode(raw);
  };

  const mediaCache = new Map<string, string>();
  const getMediaUrl = async (path: string): Promise<string | null> => {
    if (mediaCache.has(path)) return mediaCache.get(path)!;
    const entry = entries.get(path);
    if (!entry) return null;
    const raw = await safeExtract(entry);
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    const url = URL.createObjectURL(new Blob([copy], { type: guessMime(path) }));
    blobUrls.push(url);
    mediaCache.set(path, url);
    return url;
  };

  // Parse theme colors and theme major/minor fonts if available
  const themeColors: Record<string, string> = {};
  let themeMajorFont = '';
  let themeMinorFont = '';
  const themeXml = await readText('ppt/theme/theme1.xml');
  if (themeXml) {
    const tDoc = new DOMParser().parseFromString(themeXml, 'application/xml');
    const clrScheme = firstByLocal(tDoc, 'clrScheme');
    if (clrScheme) {
      for (let i = 0; i < clrScheme.children.length; i++) {
        const ch = clrScheme.children[i];
        const srgb = firstByLocal(ch, 'srgbClr');
        const sys = firstByLocal(ch, 'sysClr');
        const hex = srgb?.getAttribute('val') || sys?.getAttribute('lastClr');
        if (hex && /^[0-9a-fA-F]{6}$/.test(hex)) {
          themeColors[ch.localName] = `#${hex}`;
        }
      }
    }
    const fontScheme = firstByLocal(tDoc, 'fontScheme');
    if (fontScheme) {
      const maj = firstByLocal(fontScheme, 'majorFont');
      const min = firstByLocal(fontScheme, 'minorFont');
      themeMajorFont = firstByLocal(maj || fontScheme, 'latin')?.getAttribute('typeface') || '';
      themeMinorFont = firstByLocal(min || fontScheme, 'latin')?.getAttribute('typeface') || '';
    }
  }

  const usedFontSet = new Set<string>();
  const resolveFontName = (raw: string | null | undefined, isTitle: boolean): string | undefined => {
    let name = (raw || '').trim();
    if (!name) name = isTitle ? themeMajorFont : themeMinorFont;
    if (name === '+mj-lt' || name === '+mj-ea' || name === '+mj-cs') name = themeMajorFont;
    if (name === '+mn-lt' || name === '+mn-ea' || name === '+mn-cs') name = themeMinorFont;
    name = name.replace(/["'\\;{}()<>]/g, '').trim().slice(0, 80);
    if (!name || name.startsWith('+')) return undefined;
    usedFontSet.add(name);
    return name;
  };

  // Parse presentation.xml for slide dimensions & slide order
  const presXml = await readText('ppt/presentation.xml');
  const presRelsXml = await readText('ppt/_rels/presentation.xml.rels');
  if (!presXml) {
    throw new Error('Not a valid .pptx presentation (missing ppt/presentation.xml).');
  }

  const presDoc = new DOMParser().parseFromString(presXml, 'application/xml');
  const sldSz = firstByLocal(presDoc, 'sldSz');
  const slideCx = Number(sldSz?.getAttribute('cx')) || 12192000;
  const slideCy = Number(sldSz?.getAttribute('cy')) || 6858000;
  const aspectRatio = slideCx / slideCy;
  // In OpenXML, 1 point = 12700 EMUs (standard 16:9 slide = 960pt x 540pt)
  const widthPt = Math.round(slideCx / 12700);
  const heightPt = Math.round(slideCy / 12700);

  const presRels = presRelsXml ? parseRels(presRelsXml) : new Map();
  const slidePaths: string[] = [];
  for (const sldId of byLocal(presDoc, 'sldId')) {
    const rId =
      sldId.getAttribute('r:id') ||
      sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ||
      '';
    const rel = presRels.get(rId);
    if (rel?.target) {
      slidePaths.push(normalizePath('ppt', rel.target));
    }
  }

  // Fallback if sldId list was empty: sort ppt/slides/slide*.xml numerically
  if (slidePaths.length === 0) {
    for (const key of entries.keys()) {
      if (/^ppt\/slides\/slide\d+\.xml$/i.test(key)) slidePaths.push(key);
    }
    slidePaths.sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });
  }

  const slides: PptxSlide[] = [];

  const extractBgFromDoc = async (
    xmlDoc: Document,
    docDir: string,
    docRels: Map<string, { target: string; type: string }>
  ): Promise<{ background?: string; backgroundImage?: string }> => {
    const bgNode = firstByLocal(xmlDoc, 'bg');
    if (!bgNode) return {};
    let background: string | undefined;
    let backgroundImage: string | undefined;

    const solid = firstByLocal(bgNode, 'solidFill');
    const col = resolveColor(solid, themeColors);
    if (col) background = hexToRgba(col, resolveAlpha(solid));

    const grad = firstByLocal(bgNode, 'gradFill');
    if (grad) {
      const stops = byLocal(grad, 'gs')
        .map((gs) => resolveColor(gs, themeColors))
        .filter(Boolean) as string[];
      if (stops.length >= 2) {
        background = `linear-gradient(135deg, ${stops[0]}, ${stops[stops.length - 1]})`;
      }
    }

    const blip = firstByLocal(bgNode, 'blip');
    const rEmbed =
      blip?.getAttribute('r:embed') ||
      blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
    if (rEmbed && docRels.has(rEmbed)) {
      const target = normalizePath(docDir, docRels.get(rEmbed)!.target);
      const url = await getMediaUrl(target);
      if (url) backgroundImage = url;
    }
    return { background, backgroundImage };
  };

  const cappedSlidePaths = slidePaths.slice(0, MAX_PPTX_SLIDES);
  for (let idx = 0; idx < cappedSlidePaths.length; idx++) {
    const spath = cappedSlidePaths[idx];
    const xml = await readText(spath);
    if (!xml) continue;
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const slideDir = spath.slice(0, spath.lastIndexOf('/'));
    const fileName = spath.slice(spath.lastIndexOf('/') + 1);
    const relsText = await readText(`${slideDir}/_rels/${fileName}.rels`);
    const rels = relsText ? parseRels(relsText) : new Map();

    // Background (inherit from slide -> slideLayout -> slideMaster!)
    let background = '#ffffff';
    let backgroundImage: string | undefined;
    const ownBg = await extractBgFromDoc(doc, slideDir, rels);
    if (ownBg.background) background = ownBg.background;
    if (ownBg.backgroundImage) backgroundImage = ownBg.backgroundImage;

    const layoutBgPics: PptxElement[] = [];

    if (!ownBg.background && !ownBg.backgroundImage) {
      let layoutPath = '';
      for (const rel of rels.values()) {
        if (rel.type.includes('slideLayout')) {
          layoutPath = normalizePath(slideDir, rel.target);
          break;
        }
      }
      if (layoutPath) {
        const lXml = await readText(layoutPath);
        if (lXml) {
          const lDoc = new DOMParser().parseFromString(lXml, 'application/xml');
          const lDir = layoutPath.slice(0, layoutPath.lastIndexOf('/'));
          const lFile = layoutPath.slice(layoutPath.lastIndexOf('/') + 1);
          const lRelsText = await readText(`${lDir}/_rels/${lFile}.rels`);
          const lRels = lRelsText ? parseRels(lRelsText) : new Map();
          const lBg = await extractBgFromDoc(lDoc, lDir, lRels);
          if (lBg.background) background = lBg.background;
          if (lBg.backgroundImage) backgroundImage = lBg.backgroundImage;

          // Decorative background pictures on slideLayout
          const lSpTree = firstByLocal(lDoc, 'spTree');
          if (lSpTree) {
            for (const pic of byLocal(lSpTree, 'pic')) {
              const blip = firstByLocal(pic, 'blip');
              const rEmbed =
                blip?.getAttribute('r:embed') ||
                blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
              if (!rEmbed || !lRels.has(rEmbed)) continue;
              const target = normalizePath(lDir, lRels.get(rEmbed)!.target);
              const src = await getMediaUrl(target);
              if (!src) continue;
              const xfrm = firstByLocal(pic, 'xfrm');
              const off = xfrm ? directChildByLocal(xfrm, 'off') : null;
              const ext = xfrm ? directChildByLocal(xfrm, 'ext') : null;
              const x = off ? (Number(off.getAttribute('x') || 0) / slideCx) * 100 : 0;
              const y = off ? (Number(off.getAttribute('y') || 0) / slideCy) * 100 : 0;
              const w = ext ? (Number(ext.getAttribute('cx') || slideCx) / slideCx) * 100 : 100;
              const h = ext ? (Number(ext.getAttribute('cy') || slideCy) / slideCy) * 100 : 100;
              layoutBgPics.push({ kind: 'image', x, y, w, h, src });
            }
          }

          // Fallback to slideMaster if layout also had no bg
          if (!lBg.background && !lBg.backgroundImage) {
            let masterPath = '';
            for (const rel of lRels.values()) {
              if (rel.type.includes('slideMaster')) {
                masterPath = normalizePath(lDir, rel.target);
                break;
              }
            }
            if (masterPath) {
              const mXml = await readText(masterPath);
              if (mXml) {
                const mDoc = new DOMParser().parseFromString(mXml, 'application/xml');
                const mDir = masterPath.slice(0, masterPath.lastIndexOf('/'));
                const mFile = masterPath.slice(masterPath.lastIndexOf('/') + 1);
                const mRelsText = await readText(`${mDir}/_rels/${mFile}.rels`);
                const mRels = mRelsText ? parseRels(mRelsText) : new Map();
                const mBg = await extractBgFromDoc(mDoc, mDir, mRels);
                if (mBg.background) background = mBg.background;
                if (mBg.backgroundImage) backgroundImage = mBg.backgroundImage;
              }
            }
          }
        }
      }
    }

    const elements: PptxElement[] = [...layoutBgPics];
    const spTree = firstByLocal(doc, 'spTree');
    let fallbackBodyY = 24;

    interface BoxTransform {
      offX: number;
      offY: number;
      scaleX: number;
      scaleY: number;
      chOffX: number;
      chOffY: number;
    }

    const mapBox = (
      raw: { x: number; y: number; w: number; h: number; rotDeg?: number } | null,
      parentTx: BoxTransform | null
    ): { x: number; y: number; w: number; h: number; rotDeg?: number } | null => {
      if (!raw) return null;
      if (!parentTx) return raw;
      return {
        x: parentTx.offX + (raw.x - parentTx.chOffX) * parentTx.scaleX,
        y: parentTx.offY + (raw.y - parentTx.chOffY) * parentTx.scaleY,
        w: raw.w * parentTx.scaleX,
        h: raw.h * parentTx.scaleY,
        rotDeg: raw.rotDeg,
      };
    };

    const parseRawEmuBox = (el: Element): { x: number; y: number; w: number; h: number; rotDeg?: number } | null => {
      const xfrm = firstByLocal(el, 'xfrm');
      if (!xfrm) return null;
      const off = directChildByLocal(xfrm, 'off');
      const ext = directChildByLocal(xfrm, 'ext');
      if (!off || !ext) return null;
      const x = Number(off.getAttribute('x') || 0);
      const y = Number(off.getAttribute('y') || 0);
      const cx = Number(ext.getAttribute('cx') || 0);
      const cy = Number(ext.getAttribute('cy') || 0);
      if (cx <= 0 || cy <= 0) return null;
      const rotRaw = Number(xfrm.getAttribute('rot') || 0);
      const rotDeg = rotRaw ? Math.round((rotRaw / 60000) * 100) / 100 : undefined;
      return {
        x: (x / slideCx) * 100,
        y: (y / slideCy) * 100,
        w: (cx / slideCx) * 100,
        h: (cy / slideCy) * 100,
        rotDeg,
      };
    };

    const parseContainer = async (container: Element, parentTx: BoxTransform | null) => {
      for (let c = 0; c < container.children.length; c++) {
        const child = container.children[c];
        const tag = child.localName;

        if (tag === 'AlternateContent') {
          const fallback = directChildByLocal(child, 'Fallback') || directChildByLocal(child, 'Choice');
          if (fallback) await parseContainer(fallback, parentTx);
          continue;
        }

        if (tag === 'grpSp') {
          const grpSpPr = directChildByLocal(child, 'grpSpPr');
          const xfrm = grpSpPr ? directChildByLocal(grpSpPr, 'xfrm') : null;
          let nextTx = parentTx;
          if (xfrm) {
            const off = directChildByLocal(xfrm, 'off');
            const ext = directChildByLocal(xfrm, 'ext');
            const chOff = directChildByLocal(xfrm, 'chOff');
            const chExt = directChildByLocal(xfrm, 'chExt');
            if (off && ext && chOff && chExt) {
              const gx = (Number(off.getAttribute('x') || 0) / slideCx) * 100;
              const gy = (Number(off.getAttribute('y') || 0) / slideCy) * 100;
              const gw = (Number(ext.getAttribute('cx') || 1) / slideCx) * 100;
              const gh = (Number(ext.getAttribute('cy') || 1) / slideCy) * 100;
              const cx0 = (Number(chOff.getAttribute('x') || 0) / slideCx) * 100;
              const cy0 = (Number(chOff.getAttribute('y') || 0) / slideCy) * 100;
              const cw = (Number(chExt.getAttribute('cx') || 1) / slideCx) * 100;
              const ch = (Number(chExt.getAttribute('cy') || 1) / slideCy) * 100;
              const mappedGrp = mapBox({ x: gx, y: gy, w: gw, h: gh }, parentTx);
              if (mappedGrp && cw > 0 && ch > 0) {
                nextTx = {
                  offX: mappedGrp.x,
                  offY: mappedGrp.y,
                  scaleX: mappedGrp.w / cw,
                  scaleY: mappedGrp.h / ch,
                  chOffX: cx0,
                  chOffY: cy0,
                };
              }
            }
          }
          await parseContainer(child, nextTx);
          continue;
        }

        if (tag === 'sp') {
          const txBody = directChildByLocal(child, 'txBody');
          const spPr = directChildByLocal(child, 'spPr');
          const blipFill = spPr ? directChildByLocal(spPr, 'blipFill') : null;
          if (blipFill) {
            const blip = firstByLocal(blipFill, 'blip');
            const rEmbed =
              blip?.getAttribute('r:embed') ||
              blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
            if (rEmbed && rels.has(rEmbed)) {
              const target = normalizePath(slideDir, rels.get(rEmbed)!.target);
              const src = await getMediaUrl(target);
              const box = mapBox(parseRawEmuBox(child), parentTx);
              if (src && box) {
                elements.push({ kind: 'image', ...box, src });
                if (!txBody || byLocal(txBody, 't').every((t) => !(t.textContent || '').trim())) {
                  continue;
                }
              }
            }
          }

          const bgFill = spPr ? directChildByLocal(spPr, 'solidFill') : null;
          const rawBgColor = resolveColor(bgFill, themeColors);
          const bgColor = rawBgColor ? hexToRgba(rawBgColor, resolveAlpha(bgFill)) : undefined;

          const ln = spPr ? directChildByLocal(spPr, 'ln') : null;
          const lnFill = ln ? directChildByLocal(ln, 'solidFill') : null;
          const rawLnColor = resolveColor(lnFill, themeColors);
          const borderColor = rawLnColor ? hexToRgba(rawLnColor, resolveAlpha(lnFill)) : undefined;

          const prstGeom = spPr ? directChildByLocal(spPr, 'prstGeom') : null;
          const custGeom = spPr ? directChildByLocal(spPr, 'custGeom') : null;
          const prst = prstGeom?.getAttribute('prst') || '';
          const adjVal = Number(
            prstGeom ? firstByLocal(prstGeom, 'gd')?.getAttribute('fmla')?.replace(/^val\s+/i, '') || 0 : 0
          );
          const hasCurvedCustGeom = Boolean(
            custGeom && (firstByLocal(custGeom, 'cubicBezTo') || firstByLocal(custGeom, 'arcTo'))
          );
          let borderRadius: string | undefined =
            prst === 'ellipse' || prst === 'oval' || prst === 'flowChartConnector'
              ? '9999px'
              : prst === 'roundRect' || prst === 'snipRoundRect' || prst === 'round1Rect' || prst === 'round2SameRect'
                ? adjVal >= 40000
                  ? '9999px'
                  : '12px'
                : hasCurvedCustGeom
                  ? '10px'
                  : undefined;

          const ph = firstByLocal(child, 'ph');
          const phType = ph?.getAttribute('type') || '';
          const isTitle = phType === 'title' || phType === 'ctrTitle';
          const isSubtitle = phType === 'subTitle';

          const paragraphs: PptxParagraph[] = [];
          let vAlign: 'top' | 'middle' | 'bottom' = isTitle ? 'middle' : 'top';
          if (txBody) {
            const bodyPr = directChildByLocal(txBody, 'bodyPr');
            const anchor = bodyPr?.getAttribute('anchor') || '';
            if (anchor === 'ctr') vAlign = 'middle';
            else if (anchor === 'b') vAlign = 'bottom';
            else if (anchor === 't') vAlign = 'top';
            const normAutofit = bodyPr ? directChildByLocal(bodyPr, 'normAutofit') : null;
            const autofitScaleRaw = Number(normAutofit?.getAttribute('fontScale') || 0);
            const autofitScale = autofitScaleRaw > 10000 && autofitScaleRaw <= 100000 ? autofitScaleRaw / 100000 : 1;

            for (const pEl of byLocal(txBody, 'p')) {
              const pPr = directChildByLocal(pEl, 'pPr');
              const defRPr = pPr ? directChildByLocal(pPr, 'defRPr') : null;
              const defSz = Number(defRPr?.getAttribute('sz') || 0);
              const algn = pPr?.getAttribute('algn') || (isTitle || isSubtitle ? 'ctr' : 'l');
              const align: PptxParagraph['align'] =
                algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'just' ? 'justify' : 'left';
              const level = Number(pPr?.getAttribute('lvl') || 0);
              const hasBuNone = pPr ? Boolean(directChildByLocal(pPr, 'buNone')) : false;
              const bullet =
                !hasBuNone &&
                !isTitle &&
                !isSubtitle &&
                (Boolean(pPr && (directChildByLocal(pPr, 'buChar') || directChildByLocal(pPr, 'buAutoNum'))) || level > 0);

              const runs: PptxTextRun[] = [];
              for (let k = 0; k < pEl.children.length; k++) {
                const node = pEl.children[k];
                if (node.localName === 'r' || node.localName === 'fld') {
                  const tEl = directChildByLocal(node, 't');
                  const text = tEl?.textContent || '';
                  if (!text) continue;
                  const rPr = directChildByLocal(node, 'rPr');
                  const bold = rPr?.getAttribute('b') === '1' || (!rPr?.hasAttribute('b') && isTitle);
                  const italic = rPr?.getAttribute('i') === '1';
                  const szAttr = Number(rPr?.getAttribute('sz') || defSz || 0);
                  const rawPt = szAttr > 0 ? szAttr / 100 : isTitle ? 30 : isSubtitle ? 19 : 16;
                  const fontSizePt = Math.round(rawPt * autofitScale * 10) / 10;
                  const rFill = rPr ? directChildByLocal(rPr, 'solidFill') : null;
                  const color = resolveColor(rFill, themeColors) || resolveColor(defRPr, themeColors);
                  const rLatin = rPr ? firstByLocal(rPr, 'latin') : null;
                  const defLatin = defRPr ? firstByLocal(defRPr, 'latin') : null;
                  const fontFamily = resolveFontName(
                    rLatin?.getAttribute('typeface') || defLatin?.getAttribute('typeface'),
                    isTitle
                  );
                  runs.push({ text, bold, italic, color, fontSizePt, fontFamily });
                } else if (node.localName === 'br') {
                  runs.push({ text: '\n' });
                }
              }
              if (runs.length > 0) {
                paragraphs.push({ runs, align, bullet, level });
              }
            }
          }

          if (paragraphs.length === 0 && !bgColor) continue;

          let box = mapBox(parseRawEmuBox(child), parentTx);
          if (!box) {
            if (isTitle) {
              box = { x: 7, y: 7, w: 86, h: 16 };
            } else if (isSubtitle) {
              box = { x: 10, y: 26, w: 80, h: 14 };
            } else {
              box = { x: 7, y: fallbackBodyY, w: 86, h: 64 };
              fallbackBodyY = Math.min(72, fallbackBodyY + 18);
            }
          }

          const plainText = paragraphs.map((p) => p.runs.map((r) => r.text).join('')).join('').trim();
          const boxRatio = (box.w * aspectRatio) / Math.max(0.1, box.h);
          const isSmallSquareBadge =
            Boolean(bgColor) &&
            box.w <= 9 &&
            box.h <= 14 &&
            boxRatio >= 0.72 &&
            boxRatio <= 1.38 &&
            plainText.length <= 4;
          if (isSmallSquareBadge && !borderRadius) {
            borderRadius = '9999px';
          }
          if (isSmallSquareBadge) {
            vAlign = 'middle';
          }

          elements.push({
            kind: 'text',
            ...box,
            bgColor,
            borderColor,
            borderRadius,
            vAlign,
            isBadge: isSmallSquareBadge,
            paragraphs,
            isTitle,
          });
        } else if (tag === 'pic') {
          const blip = firstByLocal(child, 'blip');
          const rEmbed =
            blip?.getAttribute('r:embed') ||
            blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
          if (!rEmbed || !rels.has(rEmbed)) continue;
          const target = normalizePath(slideDir, rels.get(rEmbed)!.target);
          const src = await getMediaUrl(target);
          if (!src) continue;
          const box = mapBox(parseRawEmuBox(child), parentTx) || { x: 12, y: 18, w: 76, h: 64 };
          elements.push({ kind: 'image', ...box, src });
        } else if (tag === 'graphicFrame') {
          const tbl = firstByLocal(child, 'tbl');
          if (!tbl) continue;
          const rows: string[][] = [];
          for (const trEl of byLocal(tbl, 'tr')) {
            const cells: string[] = [];
            for (const tcEl of byLocal(trEl, 'tc')) {
              const texts = byLocal(tcEl, 't').map((t) => t.textContent || '').join(' ').trim();
              cells.push(texts);
            }
            if (cells.length > 0) rows.push(cells);
          }
          if (rows.length > 0) {
            const box = mapBox(parseRawEmuBox(child), parentTx) || { x: 8, y: 22, w: 84, h: 60 };
            elements.push({ kind: 'table', ...box, rows });
          }
        }
      }
    };

    if (spTree) {
      await parseContainer(spTree, null);
    }

    // Speaker notes
    let notes = '';
    for (const rel of rels.values()) {
      if (rel.type.includes('notesSlide')) {
        const notesPath = normalizePath(slideDir, rel.target);
        const notesXml = await readText(notesPath);
        if (notesXml) {
          const nDoc = new DOMParser().parseFromString(notesXml, 'application/xml');
          const paras = byLocal(nDoc, 'p')
            .map((p) => byLocal(p, 't').map((t) => t.textContent || '').join('').trim())
            .filter(Boolean);
          notes = paras.join('\n');
        }
        break;
      }
    }

    slides.push({
      index: idx,
      background,
      backgroundImage,
      elements,
      notes,
    });
  }

  return {
    widthPt,
    heightPt,
    aspectRatio,
    slides,
    usedFonts: Array.from(usedFontSet).sort((a, b) => a.localeCompare(b)),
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
