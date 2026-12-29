/**
 * Zero-dependency DOCX (.docx) and ODT (.odt) parser using native DecompressionStream + DOMParser.
 * Preserves headings, inline formatting (bold, italic, underline, strike), alignment, lists, and tables
 * so documents open cleanly in both read and edit mode inside Sapira Desk.
 */

export interface OfficeBlock {
  text: string;
  heading: boolean;
}

export type OfficeDocKind = 'DOCX' | 'ODT' | 'RTF' | 'MD' | 'TXT' | 'HTML';

export interface ParsedOfficeDoc {
  title: string;
  author: string;
  kind: OfficeDocKind;
  blocks: OfficeBlock[];
  html: string;
  plainText: string;
  wordCount: number;
  usedFonts?: string[];
}

interface ZipEntry {
  name: string;
  method: number;
  compSize: number;
  localHeaderOffset: number;
}

const MAX_ENTRY_BYTES = 20 * 1024 * 1024;
const MAX_BLOCKS = 4000;

function isLegacyDoc(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  if (eocdOffset < 0) throw new Error('Invalid archive');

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

async function readZipEntryText(bytes: Uint8Array, entries: Map<string, ZipEntry>, path: string): Promise<string | null> {
  const entry = entries.get(path) ?? entries.get(path.replace(/^\//, ''));
  if (!entry) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lh = entry.localHeaderOffset;
  if (lh + 30 > bytes.byteLength || view.getUint32(lh, true) !== 0x04034b50) return null;
  const nameLen = view.getUint16(lh + 26, true);
  const extraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + nameLen + extraLen;
  const slice = bytes.subarray(dataStart, dataStart + entry.compSize);

  let raw: Uint8Array;
  if (entry.method === 0) {
    if (slice.byteLength > MAX_ENTRY_BYTES) throw new Error('Entry too large');
    raw = slice;
  } else if (entry.method === 8) {
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([slice.slice().buffer]).stream().pipeThrough(ds);
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_ENTRY_BYTES) {
          await reader.cancel();
          throw new Error('Entry too large');
        }
        chunks.push(value);
      }
    }
    raw = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      raw.set(c, offset);
      offset += c.byteLength;
    }
  } else {
    return null;
  }
  return new TextDecoder('utf-8').decode(raw);
}

function xmlTagText(xml: string, localName: string): string {
  const re = new RegExp(`<(?:[\\w.]+:)?${localName}\\b[^>]*>([\\s\\S]*?)</(?:[\\w.]+:)?${localName}>`, 'i');
  const m = re.exec(xml);
  return m ? m[1].replace(/<[^>]+>/g, '').trim() : '';
}

function getAttr(el: Element, name: string): string {
  return (
    el.getAttribute(`w:${name}`) ||
    el.getAttribute(`fo:${name}`) ||
    el.getAttribute(`style:${name}`) ||
    el.getAttribute(`text:${name}`) ||
    el.getAttribute(name) ||
    ''
  );
}

function firstDirectChild(el: Element, localName: string): Element | null {
  for (const child of Array.from(el.children)) {
    if (child.localName === localName) return child;
  }
  return null;
}

function docxRunToHtml(r: Element): { html: string; text: string } {
  const rPr = firstDirectChild(r, 'rPr');
  let bold = false;
  let italic = false;
  let underline = false;
  let strike = false;
  let color = '';
  let fontFamily = '';

  if (rPr) {
    for (const prop of Array.from(rPr.children)) {
      const val = getAttr(prop, 'val');
      if (prop.localName === 'b' && val !== '0' && val !== 'false') bold = true;
      if (prop.localName === 'i' && val !== '0' && val !== 'false') italic = true;
      if (prop.localName === 'u' && val !== 'none' && val !== '0') underline = true;
      if ((prop.localName === 'strike' || prop.localName === 'dstrike') && val !== '0' && val !== 'false') {
        strike = true;
      }
      if (prop.localName === 'color' && /^[0-9a-fA-F]{6}$/.test(val)) {
        color = `#${val}`;
      }
      if (prop.localName === 'rFonts') {
        fontFamily = getAttr(prop, 'ascii') || getAttr(prop, 'hAnsi') || getAttr(prop, 'eastAsia') || getAttr(prop, 'cs');
      }
    }
  }

  const rawParts: string[] = [];
  const htmlParts: string[] = [];
  for (const child of Array.from(r.children)) {
    if (child.localName === 't') {
      const t = child.textContent || '';
      rawParts.push(t);
      htmlParts.push(escapeHtml(t));
    } else if (child.localName === 'tab') {
      rawParts.push(' ');
      htmlParts.push('&emsp;');
    } else if (child.localName === 'br' || child.localName === 'cr') {
      rawParts.push('\n');
      htmlParts.push('<br />');
    }
  }

  let html = htmlParts.join('');
  if (fontFamily && html) html = `<span style="font-family:${escapeHtml(fontFamily)}">${html}</span>`;
  if (color && html) html = `<span style="color:${color}">${html}</span>`;
  if (strike && html) html = `<s>${html}</s>`;
  if (underline && html) html = `<u>${html}</u>`;
  if (italic && html) html = `<em>${html}</em>`;
  if (bold && html) html = `<strong>${html}</strong>`;

  return { html, text: rawParts.join('') };
}

function docxParagraphToHtml(p: Element): { html: string; text: string; headingLevel: number; isList: boolean } {
  const pPr = firstDirectChild(p, 'pPr');
  let headingLevel = 0;
  let align = '';
  let isList = false;

  if (pPr) {
    const pStyle = firstDirectChild(pPr, 'pStyle');
    if (pStyle) {
      const val = getAttr(pStyle, 'val');
      const m = /^(?:heading|titlu)\s*([1-6])/i.exec(val);
      if (m) headingLevel = Math.min(3, Math.max(1, Number(m[1])));
      else if (/^title/i.test(val)) headingLevel = 1;
    }
    if (!headingLevel && firstDirectChild(pPr, 'outlineLvl')) {
      headingLevel = 2;
    }
    const jc = firstDirectChild(pPr, 'jc');
    if (jc) {
      const v = getAttr(jc, 'val').toLowerCase();
      if (v === 'center' || v === 'right' || v === 'left') align = v;
      else if (v === 'both' || v === 'distribute') align = 'justify';
    }
    if (firstDirectChild(pPr, 'numPr')) {
      isList = true;
    }
  }

  const textParts: string[] = [];
  const htmlParts: string[] = [];

  for (const child of Array.from(p.children)) {
    if (child.localName === 'r') {
      const res = docxRunToHtml(child);
      textParts.push(res.text);
      htmlParts.push(res.html);
    } else if (child.localName === 'hyperlink') {
      for (const hr of Array.from(child.children)) {
        if (hr.localName === 'r') {
          const res = docxRunToHtml(hr);
          textParts.push(res.text);
          htmlParts.push(res.html);
        }
      }
    }
  }

  const text = textParts.join('').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  const innerHtml = htmlParts.join('').trim();
  const styleAttr = align ? ` style="text-align:${align}"` : '';

  if (!innerHtml) return { html: '', text: '', headingLevel, isList };
  if (isList) return { html: `<li${styleAttr}>${innerHtml}</li>`, text, headingLevel: 0, isList: true };
  if (headingLevel > 0) {
    const tag = `h${headingLevel}`;
    return { html: `<${tag}${styleAttr}>${innerHtml}</${tag}>`, text, headingLevel, isList: false };
  }
  return { html: `<p${styleAttr}>${innerHtml}</p>`, text, headingLevel: 0, isList: false };
}

function extractFontFamilies(html: string): string[] {
  return [...new Set(Array.from(html.matchAll(/font-family\s*:\s*([^;"'}]+)/gi), (match) =>
    (match[1] || '').trim().replace(/^['"]|['"]$/g, '')
  ).filter(Boolean))].slice(0, 100);
}

function parseDocxContent(xml: string): { blocks: OfficeBlock[]; html: string; usedFonts: string[] } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const body = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'body');
  if (!body) return { blocks: [], html: '', usedFonts: [] };

  const blocks: OfficeBlock[] = [];
  const htmlChunks: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      htmlChunks.push('</ul>');
      inList = false;
    }
  };

  for (const child of Array.from(body.children)) {
    if (blocks.length >= MAX_BLOCKS) break;
    if (child.localName === 'p') {
      const parsed = docxParagraphToHtml(child);
      if (!parsed.text) continue;
      if (parsed.isList) {
        if (!inList) {
          htmlChunks.push('<ul>');
          inList = true;
        }
        htmlChunks.push(parsed.html);
      } else {
        closeList();
        htmlChunks.push(parsed.html);
      }
      blocks.push({ text: parsed.text, heading: parsed.headingLevel > 0 });
    } else if (child.localName === 'tbl') {
      closeList();
      const rows = Array.from(child.children).filter((el) => el.localName === 'tr');
      const rowHtmls: string[] = [];
      for (const tr of rows) {
        const cells = Array.from(tr.children).filter((el) => el.localName === 'tc');
        const cellTexts: string[] = [];
        const cellHtmls: string[] = [];
        for (const tc of cells) {
          const ps = Array.from(tc.children).filter((el) => el.localName === 'p');
          const pOut = ps.map((p) => docxParagraphToHtml(p));
          const cText = pOut.map((x) => x.text).filter(Boolean).join(' ');
          const cHtml = pOut.map((x) => x.html).filter(Boolean).join('') || '&nbsp;';
          cellTexts.push(cText);
          cellHtmls.push(`<td>${cHtml}</td>`);
        }
        if (cellTexts.some(Boolean)) {
          blocks.push({ text: cellTexts.join(' | '), heading: false });
        }
        rowHtmls.push(`<tr>${cellHtmls.join('')}</tr>`);
      }
      if (rowHtmls.length > 0) {
        htmlChunks.push(`<table><tbody>${rowHtmls.join('')}</tbody></table>`);
      }
    }
  }
  closeList();

  const html = htmlChunks.join('\n');
  return { blocks, html, usedFonts: extractFontFamilies(html) };
}

interface OdtStyleInfo {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  align?: string;
  color?: string;
  fontFamily?: string;
}

function collectOdtStyles(doc: Document): Map<string, OdtStyleInfo> {
  const map = new Map<string, OdtStyleInfo>();
  const styleEls = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'style');
  for (const st of styleEls) {
    const name = getAttr(st, 'name');
    if (!name) continue;
    const info: OdtStyleInfo = {};
    for (const child of Array.from(st.children)) {
      if (child.localName === 'text-properties') {
        info.fontFamily = getAttr(child, 'font-name') || getAttr(child, 'font-family') || info.fontFamily;
        if (getAttr(child, 'font-weight') === 'bold') info.bold = true;
        if (getAttr(child, 'font-style') === 'italic') info.italic = true;
        const ul = getAttr(child, 'text-underline-style');
        if (ul && ul !== 'none') info.underline = true;
        const lt = getAttr(child, 'text-line-through-style');
        if (lt && lt !== 'none') info.strike = true;
        const col = getAttr(child, 'color');
        if (/^#[0-9a-fA-F]{6}$/.test(col)) info.color = col;
      } else if (child.localName === 'paragraph-properties') {
        const align = getAttr(child, 'text-align');
        if (align === 'center' || align === 'right' || align === 'left' || align === 'justify') {
          info.align = align;
        } else if (align === 'end') {
          info.align = 'right';
        }
      }
    }
    map.set(name, info);
  }
  return map;
}

function wrapOdtStyle(html: string, style?: OdtStyleInfo): string {
  if (!style || !html) return html;
  let out = html;
  if (style.fontFamily) out = `<span style="font-family:${escapeHtml(style.fontFamily)}">${out}</span>`;
  if (style.color) out = `<span style="color:${style.color}">${out}</span>`;
  if (style.strike) out = `<s>${out}</s>`;
  if (style.underline) out = `<u>${out}</u>`;
  if (style.italic) out = `<em>${out}</em>`;
  if (style.bold) out = `<strong>${out}</strong>`;
  return out;
}

function odtInlineToHtml(node: Node, styles: Map<string, OdtStyleInfo>): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtml(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as Element;
  if (el.localName === 'line-break') return '<br />';
  if (el.localName === 'tab') return '&emsp;';
  if (el.localName === 's') {
    const count = Math.max(1, Math.min(20, Number(getAttr(el, 'c')) || 1));
    return '&nbsp;'.repeat(count);
  }
  const inner = Array.from(el.childNodes)
    .map((c) => odtInlineToHtml(c, styles))
    .join('');
  if (el.localName === 'span') {
    const st = styles.get(getAttr(el, 'style-name'));
    return wrapOdtStyle(inner, st);
  }
  return inner;
}

function parseOdtContent(xml: string): { blocks: OfficeBlock[]; html: string; usedFonts: string[] } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const styles = collectOdtStyles(doc);
  const textBody = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'text');
  if (!textBody) return { blocks: [], html: '', usedFonts: [] };

  const blocks: OfficeBlock[] = [];
  const htmlChunks: string[] = [];

  for (const child of Array.from(textBody.children)) {
    if (blocks.length >= MAX_BLOCKS) break;
    if (child.localName === 'h' || child.localName === 'p') {
      const text = (child.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const st = styles.get(getAttr(child, 'style-name'));
      const alignAttr = st?.align ? ` style="text-align:${st.align}"` : '';
      const inner = wrapOdtStyle(
        Array.from(child.childNodes)
          .map((c) => odtInlineToHtml(c, styles))
          .join('')
          .trim(),
        st
      );
      if (child.localName === 'h') {
        const lvl = Math.min(3, Math.max(1, Number(getAttr(child, 'outline-level')) || 1));
        htmlChunks.push(`<h${lvl}${alignAttr}>${inner}</h${lvl}>`);
        blocks.push({ text, heading: true });
      } else {
        htmlChunks.push(`<p${alignAttr}>${inner}</p>`);
        blocks.push({ text, heading: false });
      }
    } else if (child.localName === 'list') {
      const items = Array.from(child.children).filter((el) => el.localName === 'list-item');
      const liHtmls: string[] = [];
      for (const li of items) {
        const text = (li.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) continue;
        blocks.push({ text, heading: false });
        const inner = Array.from(li.childNodes)
          .map((c) => odtInlineToHtml(c, styles))
          .join('')
          .trim();
        liHtmls.push(`<li>${inner}</li>`);
      }
      if (liHtmls.length > 0) {
        htmlChunks.push(`<ul>${liHtmls.join('')}</ul>`);
      }
    } else if (child.localName === 'table') {
      const rows = Array.from(child.children).filter((el) => el.localName === 'table-row');
      const rowHtmls: string[] = [];
      for (const tr of rows) {
        const cells = Array.from(tr.children).filter((el) => el.localName === 'table-cell');
        const cellTexts: string[] = [];
        const cellHtmls: string[] = [];
        for (const tc of cells) {
          const text = (tc.textContent || '').replace(/\s+/g, ' ').trim();
          cellTexts.push(text);
          const inner = Array.from(tc.childNodes)
            .map((c) => odtInlineToHtml(c, styles))
            .join('')
            .trim();
          cellHtmls.push(`<td>${inner || '&nbsp;'}</td>`);
        }
        if (cellTexts.some(Boolean)) {
          blocks.push({ text: cellTexts.join(' | '), heading: false });
        }
        rowHtmls.push(`<tr>${cellHtmls.join('')}</tr>`);
      }
      if (rowHtmls.length > 0) {
        htmlChunks.push(`<table><tbody>${rowHtmls.join('')}</tbody></table>`);
      }
    }
  }

  const html = htmlChunks.join('\n');
  return { blocks, html, usedFonts: extractFontFamilies(html) };
}

function parseRtfToHtml(rtf: string): { blocks: OfficeBlock[]; html: string } {
  // Strip header groups like fonttbl, colortbl, stylesheet, info, pict
  let cleaned = rtf.replace(/\{\\\*?\\(?:fonttbl|colortbl|stylesheet|info|pict|header|footer|object)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi, '');
  // Decode RTF Unicode escapes \uN? (signed 16-bit)
  cleaned = cleaned.replace(/\\u(-?\d+)\??/g, (_, code) => {
    let n = Number(code);
    if (n < 0) n += 65536;
    return String.fromCharCode(n);
  });
  // Decode hex escapes \'xx (Windows-1250 / Latin-1 common)
  cleaned = cleaned.replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => {
    const byte = parseInt(hex, 16);
    const map1250: Record<number, string> = {
      0xe3: 'ă', 0xc3: 'Ă', 0xe2: 'â', 0xc2: 'Â', 0xee: 'î', 0xce: 'Î',
      0xba: 'ș', 0xaa: 'Ș', 0xfe: 'ț', 0xde: 'Ț', 0x96: '–', 0x97: '—',
      0x84: '„', 0x94: '”', 0x93: '“', 0x80: '€',
    };
    return map1250[byte] ?? String.fromCharCode(byte);
  });

  // Paragraph and line breaks
  cleaned = cleaned
    .replace(/\\par\b\s?/g, '\n\n')
    .replace(/\\line\b\s?/g, '\n')
    .replace(/\\tab\b\s?/g, '  ')
    .replace(/\\([\\{}])/g, '$1')
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '');

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const blocks: OfficeBlock[] = paragraphs.map((p, idx) => ({ text: p, heading: idx === 0 && p.length < 90 }));
  const html = paragraphs
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
    .join('\n');

  return { blocks, html: html || '<p><br /></p>' };
}

function parseMarkdownToHtml(md: string): { blocks: OfficeBlock[]; html: string } {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: OfficeBlock[] = [];
  const htmlChunks: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) { htmlChunks.push('</ul>'); inUl = false; }
    if (inOl) { htmlChunks.push('</ol>'); inOl = false; }
  };

  const inlineMd = (s: string) =>
    escapeHtml(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/_(.+?)_/g, '<em>$1</em>')
      .replace(/~~(.+?)~~/g, '<s>$1</s>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeLists();
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      closeLists();
      htmlChunks.push('<hr />');
      continue;
    }
    const hMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (hMatch) {
      closeLists();
      const lvl = hMatch[1].length;
      const txt = hMatch[2].trim();
      blocks.push({ text: txt, heading: true });
      htmlChunks.push(`<h${lvl}>${inlineMd(txt)}</h${lvl}>`);
      continue;
    }
    if (line.startsWith('> ')) {
      closeLists();
      const txt = line.slice(2).trim();
      blocks.push({ text: txt, heading: false });
      htmlChunks.push(`<blockquote>${inlineMd(txt)}</blockquote>`);
      continue;
    }
    const ulMatch = /^[-*+]\s+(.+)$/.exec(line);
    if (ulMatch) {
      if (inOl) { htmlChunks.push('</ol>'); inOl = false; }
      if (!inUl) { htmlChunks.push('<ul>'); inUl = true; }
      blocks.push({ text: ulMatch[1].trim(), heading: false });
      htmlChunks.push(`<li>${inlineMd(ulMatch[1].trim())}</li>`);
      continue;
    }
    const olMatch = /^\d+\.\s+(.+)$/.exec(line);
    if (olMatch) {
      if (inUl) { htmlChunks.push('</ul>'); inUl = false; }
      if (!inOl) { htmlChunks.push('<ol>'); inOl = true; }
      blocks.push({ text: olMatch[1].trim(), heading: false });
      htmlChunks.push(`<li>${inlineMd(olMatch[1].trim())}</li>`);
      continue;
    }
    closeLists();
    blocks.push({ text: line, heading: false });
    htmlChunks.push(`<p>${inlineMd(line)}</p>`);
  }
  closeLists();
  return { blocks, html: htmlChunks.join('\n') || '<p><br /></p>' };
}

function parsePlainHtml(rawHtml: string): { blocks: OfficeBlock[]; html: string; title: string } {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  doc.querySelectorAll('script, style, iframe, object, embed, link, meta').forEach((el) => el.remove());
  const title = (doc.title || '').trim();
  const bodyHtml = doc.body?.innerHTML?.trim() || '<p><br /></p>';
  const plain = (doc.body?.innerText || doc.body?.textContent || '').trim();
  const blocks: OfficeBlock[] = plain
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((text) => ({ text, heading: false }));
  return { blocks, html: bodyHtml, title };
}

export async function parseOfficeFile(file: File): Promise<ParsedOfficeDoc> {
  const lower = file.name.toLowerCase();
  const fallbackTitle = file.name.replace(/\.[^.]+$/, '');

  if (lower.endsWith('.rtf')) {
    const raw = await file.text();
    const { blocks, html } = parseRtfToHtml(raw);
    const plainText = blocks.map((b) => b.text).join('\n\n');
    const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
    return { title: fallbackTitle, author: '', kind: 'RTF', blocks, html, plainText, wordCount };
  }

  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    const raw = await file.text();
    const { blocks, html } = parseMarkdownToHtml(raw);
    const plainText = blocks.map((b) => b.text).join('\n\n');
    const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
    return { title: fallbackTitle, author: '', kind: 'MD', blocks, html, plainText, wordCount };
  }

  if (lower.endsWith('.txt')) {
    const raw = await file.text();
    const paras = raw.replace(/\r\n/g, '\n').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const blocks: OfficeBlock[] = paras.map((text) => ({ text, heading: false }));
    const html = paras.map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`).join('\n') || '<p><br /></p>';
    const plainText = raw.trim();
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;
    return { title: fallbackTitle, author: '', kind: 'TXT', blocks, html, plainText, wordCount };
  }

  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const raw = await file.text();
    const { blocks, html, title } = parsePlainHtml(raw);
    const plainText = blocks.map((b) => b.text).join('\n\n');
    const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
    return { title: title || fallbackTitle, author: '', kind: 'HTML', blocks, html, plainText, wordCount };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isLegacyDoc(bytes)) {
    throw new Error('legacy-doc');
  }
  const entries = readZipEntries(bytes);
  const isOdt =
    lower.endsWith('.odt') ||
    (entries.has('content.xml') && !entries.has('word/document.xml'));

  if (isOdt) {
    const content = await readZipEntryText(bytes, entries, 'content.xml');
    if (!content) throw new Error('missing-content');
    const meta = (await readZipEntryText(bytes, entries, 'meta.xml')) ?? '';
    const title = xmlTagText(meta, 'title') || fallbackTitle;
    const author = xmlTagText(meta, 'creator') || xmlTagText(meta, 'initial-creator');
    const { blocks, html, usedFonts } = parseOdtContent(content);
    if (blocks.length === 0) throw new Error('empty-document');
    const plainText = blocks.map((b) => b.text).join('\n\n');
    const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
    return { title, author, kind: 'ODT', blocks, html, plainText, wordCount, usedFonts };
  }

  const documentXml = await readZipEntryText(bytes, entries, 'word/document.xml');
  if (!documentXml) throw new Error('missing-document');
  const core = (await readZipEntryText(bytes, entries, 'docProps/core.xml')) ?? '';
  const title = xmlTagText(core, 'title') || fallbackTitle;
  const author = xmlTagText(core, 'creator');
  const { blocks, html, usedFonts } = parseDocxContent(documentXml);
  if (blocks.length === 0) throw new Error('empty-document');
  const plainText = blocks.map((b) => b.text).join('\n\n');
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  return { title, author, kind: 'DOCX', blocks, html, plainText, wordCount, usedFonts };
}
