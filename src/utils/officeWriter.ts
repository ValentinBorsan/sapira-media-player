/**
 * Zero-dependency offline writer for Microsoft Word (.docx) and LibreOffice Writer (.odt) documents.
 * Produces spec-compliant ZIP archives (Store method + CRC-32) with full support for:
 * - Headings (H1, H2, H3), paragraphs, blockquotes, horizontal rules, page breaks
 * - Inline runs: bold, italic, underline, strikethrough, text color, highlight
 * - Alignment (left, center, right, justify)
 * - Unordered & ordered lists
 * - Tables
 */

export interface OfficeExportMeta {
  title: string;
  author?: string;
}

interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  highlight?: string;
  lineBreak?: boolean;
}

type DocBlock =
  | { type: 'heading'; level: 1 | 2 | 3; align?: string; runs: TextRun[] }
  | { type: 'paragraph'; align?: string; quote?: boolean; runs: TextRun[] }
  | { type: 'list'; ordered: boolean; items: TextRun[][] }
  | { type: 'table'; rows: TextRun[][][] }
  | { type: 'hr' }
  | { type: 'pagebreak' };

/* ── Minimal CRC-32 + Store ZIP Builder ─────────────────────────────────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildStoredZipArchive(files: Array<{ name: string; content: string | Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const dataBytes = typeof file.content === 'string' ? enc.encode(file.content) : file.content;
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // method: store
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + dataBytes.length;
  }

  const cdStart = offset;
  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdStart, true);
  ev.setUint16(20, 0, true);

  const total = cdStart + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

/* ── HTML DOM → Structured Document Blocks ──────────────────────────────── */

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cssColorToHex(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const s = raw.trim().toLowerCase();
  const hex = /^#([0-9a-f]{6})$/.exec(s);
  if (hex) return hex[1].toUpperCase();
  const shortHex = /^#([0-9a-f]{3})$/.exec(s);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split('');
    return `${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(s);
  if (rgb) {
    const toHex = (n: string) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`.toUpperCase();
  }
  return undefined;
}

function extractRuns(node: Node, inherited: Omit<TextRun, 'text'> = {}): TextRun[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const txt = node.textContent || '';
    if (!txt) return [];
    return [{ ...inherited, text: txt }];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return [{ text: '', lineBreak: true }];

  const next: Omit<TextRun, 'text'> = { ...inherited };
  if (tag === 'b' || tag === 'strong') next.bold = true;
  if (tag === 'i' || tag === 'em') next.italic = true;
  if (tag === 'u') next.underline = true;
  if (tag === 's' || tag === 'strike' || tag === 'del') next.strike = true;
  if (tag === 'mark') next.highlight = 'FFF3A1';

  const st = el.style;
  if (st) {
    if (st.fontWeight === 'bold' || Number(st.fontWeight) >= 600) next.bold = true;
    if (st.fontStyle === 'italic') next.italic = true;
    if (st.textDecoration?.includes('underline')) next.underline = true;
    if (st.textDecoration?.includes('line-through')) next.strike = true;
    const c = cssColorToHex(st.color);
    if (c) next.color = c;
    const bg = cssColorToHex(st.backgroundColor);
    if (bg && bg !== 'FFFFFF' && bg !== '000000') next.highlight = bg;
  }
  if (tag === 'font') {
    const c = cssColorToHex(el.getAttribute('color'));
    if (c) next.color = c;
  }

  const out: TextRun[] = [];
  for (const child of Array.from(el.childNodes)) {
    out.push(...extractRuns(child, next));
  }
  return out;
}

function getAlign(el: HTMLElement): string | undefined {
  const a = (el.style?.textAlign || el.getAttribute('align') || '').toLowerCase();
  if (a === 'center' || a === 'right' || a === 'left' || a === 'justify') return a;
  return undefined;
}

function parseEditorHtmlToBlocks(html: string): DocBlock[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild as HTMLElement | null;
  if (!root) return [];

  const blocks: DocBlock[] = [];
  let looseRuns: TextRun[] = [];

  const flushLoose = () => {
    const hasText = looseRuns.some((r) => r.text.trim().length > 0);
    if (hasText) blocks.push({ type: 'paragraph', runs: looseRuns });
    looseRuns = [];
  };

  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = child.textContent || '';
      if (txt.trim()) looseRuns.push({ text: txt });
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (el.classList.contains('desk-page-break')) {
      flushLoose();
      blocks.push({ type: 'pagebreak' });
      continue;
    }
    if (tag === 'hr') {
      flushLoose();
      blocks.push({ type: 'hr' });
      continue;
    }
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      flushLoose();
      const level = Math.min(3, Number(tag[1])) as 1 | 2 | 3;
      const runs = extractRuns(el);
      if (runs.length > 0) blocks.push({ type: 'heading', level, align: getAlign(el), runs });
      continue;
    }
    if (tag === 'blockquote') {
      flushLoose();
      const runs = extractRuns(el, { italic: true });
      if (runs.length > 0) blocks.push({ type: 'paragraph', align: getAlign(el), quote: true, runs });
      continue;
    }
    if (tag === 'ul' || tag === 'ol') {
      flushLoose();
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'li')
        .map((li) => extractRuns(li))
        .filter((runs) => runs.length > 0);
      if (items.length > 0) blocks.push({ type: 'list', ordered: tag === 'ol', items });
      continue;
    }
    if (tag === 'table') {
      flushLoose();
      const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.children)
          .filter((c) => c.tagName.toLowerCase() === 'td' || c.tagName.toLowerCase() === 'th')
          .map((cell) => {
            const isTh = cell.tagName.toLowerCase() === 'th';
            return extractRuns(cell, isTh ? { bold: true } : {});
          })
      );
      if (rows.length > 0) blocks.push({ type: 'table', rows });
      continue;
    }
    if (tag === 'p' || tag === 'div') {
      flushLoose();
      const runs = extractRuns(el);
      blocks.push({ type: 'paragraph', align: getAlign(el), runs });
      continue;
    }
    looseRuns.push(...extractRuns(el));
  }
  flushLoose();

  if (blocks.length === 0) {
    blocks.push({ type: 'paragraph', runs: [{ text: '' }] });
  }
  return blocks;
}

/* ── DOCX Exporter (OOXML) ──────────────────────────────────────────────── */

function runToDocxXml(r: TextRun): string {
  if (r.lineBreak) return '<w:r><w:br/></w:r>';
  const props: string[] = [];
  if (r.bold) props.push('<w:b/>');
  if (r.italic) props.push('<w:i/>');
  if (r.underline) props.push('<w:u w:val="single"/>');
  if (r.strike) props.push('<w:strike/>');
  if (r.color) props.push(`<w:color w:val="${r.color}"/>`);
  if (r.highlight) props.push('<w:highlight w:val="yellow"/>');
  const rPr = props.length ? `<w:rPr>${props.join('')}</w:rPr>` : '';
  return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(r.text)}</w:t></w:r>`;
}

function alignToDocx(align?: string): string {
  if (!align) return '';
  if (align === 'justify') return '<w:jc w:val="both"/>';
  if (align === 'center' || align === 'right' || align === 'left') return `<w:jc w:val="${align}"/>`;
  return '';
}

function blocksToDocxBody(blocks: DocBlock[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    if (b.type === 'pagebreak') {
      parts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    } else if (b.type === 'hr') {
      parts.push(
        '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CCCCCC"/></w:pBdr></w:pPr></w:p>'
      );
    } else if (b.type === 'heading') {
      const styleId = `Heading${b.level}`;
      parts.push(
        `<w:p><w:pPr><w:pStyle w:val="${styleId}"/>${alignToDocx(b.align)}</w:pPr>${b.runs.map(runToDocxXml).join('')}</w:p>`
      );
    } else if (b.type === 'paragraph') {
      const quoteProps = b.quote
        ? '<w:ind w:left="720"/><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="999999"/></w:pBdr>'
        : '';
      const pPr = quoteProps || b.align ? `<w:pPr>${quoteProps}${alignToDocx(b.align)}</w:pPr>` : '';
      parts.push(`<w:p>${pPr}${b.runs.map(runToDocxXml).join('')}</w:p>`);
    } else if (b.type === 'list') {
      b.items.forEach((itemRuns, idx) => {
        const prefix = b.ordered ? `${idx + 1}. ` : '• ';
        parts.push(
          `<w:p><w:pPr><w:ind w:left="540" w:hanging="240"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(prefix)}</w:t></w:r>${itemRuns.map(runToDocxXml).join('')}</w:p>`
        );
      });
    } else if (b.type === 'table') {
      const tblBorders =
        '<w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>' +
        '<w:top w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>' +
        '<w:left w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>' +
        '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>' +
        '<w:right w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>' +
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>' +
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>' +
        '</w:tblBorders></w:tblPr>';
      const trXml = b.rows
        .map(
          (row) =>
            `<w:tr>${row
              .map(
                (cellRuns) =>
                  `<w:tc><w:tcPr><w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr><w:p>${cellRuns.map(runToDocxXml).join('')}</w:p></w:tc>`
              )
              .join('')}</w:tr>`
        )
        .join('');
      parts.push(`<w:tbl>${tblBorders}${trXml}</w:tbl>`);
    }
  }
  return parts.join('');
}

export function exportHtmlToDocxBlob(html: string, meta: OfficeExportMeta): Blob {
  const blocks = parseEditorHtmlToBlocks(html);
  const nowIso = new Date().toISOString();
  const title = escapeXml(meta.title || 'Document Sapira');
  const author = escapeXml(meta.author || 'Sapira Desk');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${title}</dc:title>
  <dc:creator>${author}</dc:creator>
  <dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>
</cp:coreProperties>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="280" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="36"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="28"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="24"/></w:rPr>
  </w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${blocksToDocxBody(blocks)}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const bytes = buildStoredZipArchive([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rels },
    { name: 'docProps/core.xml', content: coreXml },
    { name: 'word/_rels/document.xml.rels', content: docRels },
    { name: 'word/styles.xml', content: stylesXml },
    { name: 'word/document.xml', content: documentXml },
  ]);

  return new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

/* ── ODT Exporter (OpenDocument Text / LibreOffice Writer) ─────────────── */

export function exportHtmlToOdtBlob(html: string, meta: OfficeExportMeta): Blob {
  const blocks = parseEditorHtmlToBlocks(html);
  const nowIso = new Date().toISOString();
  const title = escapeXml(meta.title || 'Document Sapira');
  const author = escapeXml(meta.author || 'Sapira Desk');

  const autoTextStyles = new Map<string, string>();
  const autoParaStyles = new Map<string, string>();

  const getTextStyleName = (r: TextRun): string | null => {
    const attrs: string[] = [];
    if (r.bold) attrs.push('fo:font-weight="bold"');
    if (r.italic) attrs.push('fo:font-style="italic"');
    if (r.underline) attrs.push('style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"');
    if (r.strike) attrs.push('style:text-line-through-style="solid"');
    if (r.color) attrs.push(`fo:color="#${r.color}"`);
    if (r.highlight) attrs.push(`fo:background-color="#${r.highlight}"`);
    if (attrs.length === 0) return null;
    const key = attrs.join(' ');
    let name = autoTextStyles.get(key);
    if (!name) {
      name = `T${autoTextStyles.size + 1}`;
      autoTextStyles.set(key, name);
    }
    return name;
  };

  const getParaStyleName = (base: string, align?: string, quote?: boolean, pageBreak?: boolean): string => {
    if (!align && !quote && !pageBreak) return base;
    const attrs: string[] = [];
    if (align) attrs.push(`fo:text-align="${align}"`);
    if (quote) attrs.push('fo:margin-left="1.2cm" fo:border-left="2pt solid #999999" fo:padding-left="0.4cm"');
    if (pageBreak) attrs.push('fo:break-before="page"');
    const key = `${base}|${attrs.join(' ')}`;
    let name = autoParaStyles.get(key);
    if (!name) {
      name = `P${autoParaStyles.size + 1}`;
      autoParaStyles.set(key, name);
    }
    return name;
  };

  const renderRuns = (runs: TextRun[]): string =>
    runs
      .map((r) => {
        if (r.lineBreak) return '<text:line-break/>';
        const st = getTextStyleName(r);
        const escaped = escapeXml(r.text);
        return st ? `<text:span text:style-name="${st}">${escaped}</text:span>` : escaped;
      })
      .join('');

  const bodyParts: string[] = [];
  for (const b of blocks) {
    if (b.type === 'pagebreak') {
      const st = getParaStyleName('Standard', undefined, false, true);
      bodyParts.push(`<text:p text:style-name="${st}"/>`);
    } else if (b.type === 'hr') {
      bodyParts.push('<text:p text:style-name="Standard">────────────────────────────────────────</text:p>');
    } else if (b.type === 'heading') {
      const st = getParaStyleName(`Heading_${b.level}`, b.align);
      bodyParts.push(`<text:h text:style-name="${st}" text:outline-level="${b.level}">${renderRuns(b.runs)}</text:h>`);
    } else if (b.type === 'paragraph') {
      const st = getParaStyleName('Standard', b.align, b.quote);
      bodyParts.push(`<text:p text:style-name="${st}">${renderRuns(b.runs)}</text:p>`);
    } else if (b.type === 'list') {
      const lis = b.items
        .map((itemRuns) => `<text:list-item><text:p text:style-name="Standard">${renderRuns(itemRuns)}</text:p></text:list-item>`)
        .join('');
      bodyParts.push(`<text:list>${lis}</text:list>`);
    } else if (b.type === 'table') {
      const colCount = Math.max(1, ...b.rows.map((r) => r.length));
      const rowsXml = b.rows
        .map(
          (row) =>
            `<table:table-row>${row
              .map(
                (cellRuns) =>
                  `<table:table-cell office:value-type="string"><text:p text:style-name="Standard">${renderRuns(cellRuns)}</text:p></table:table-cell>`
              )
              .join('')}</table:table-row>`
        )
        .join('');
      bodyParts.push(
        `<table:table table:name="Table"><table:table-column table:number-columns-repeated="${colCount}"/>${rowsXml}</table:table>`
      );
    }
  }

  const autoStyleXml = [
    ...Array.from(autoTextStyles.entries()).map(
      ([attrs, name]) =>
        `<style:style style:name="${name}" style:family="text"><style:text-properties ${attrs}/></style:style>`
    ),
    ...Array.from(autoParaStyles.entries()).map(([key, name]) => {
      const [base, attrs] = key.split('|');
      return `<style:style style:name="${name}" style:family="paragraph" style:parent-style-name="${base}"><style:paragraph-properties ${attrs}/></style:style>`;
    }),
  ].join('\n    ');

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    ${autoStyleXml}
  </office:automatic-styles>
  <office:body>
    <office:text>
      ${bodyParts.join('\n      ')}
    </office:text>
  </office:body>
</office:document-content>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:styles>
    <style:style style:name="Standard" style:family="paragraph" style:class="text">
      <style:paragraph-properties fo:margin-bottom="0.24cm" fo:line-height="125%"/>
      <style:text-properties fo:font-family="Georgia" fo:font-size="11pt"/>
    </style:style>
    <style:style style:name="Heading_1" style:display-name="Heading 1" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:margin-top="0.45cm" fo:margin-bottom="0.2cm"/>
      <style:text-properties fo:font-size="18pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading_2" style:display-name="Heading 2" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:margin-top="0.38cm" fo:margin-bottom="0.18cm"/>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading_3" style:display-name="Heading 3" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:margin-top="0.3cm" fo:margin-bottom="0.14cm"/>
      <style:text-properties fo:font-size="12pt" fo:font-weight="bold"/>
    </style:style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="2.2cm" fo:margin-bottom="2.2cm" fo:margin-left="2.2cm" fo:margin-right="2.2cm"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="pm1"/>
  </office:master-styles>
</office:document-styles>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${title}</dc:title>
    <dc:creator>${author}</dc:creator>
    <dc:date>${nowIso}</dc:date>
    <meta:generator>Sapira Desk</meta:generator>
  </office:meta>
</office:document-meta>`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;

  // ODF spec requires `mimetype` to be the very first uncompressed entry.
  const bytes = buildStoredZipArchive([
    { name: 'mimetype', content: 'application/vnd.oasis.opendocument.text' },
    { name: 'META-INF/manifest.xml', content: manifestXml },
    { name: 'meta.xml', content: metaXml },
    { name: 'styles.xml', content: stylesXml },
    { name: 'content.xml', content: contentXml },
  ]);

  return new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.oasis.opendocument.text',
  });
}

export function downloadOfficeBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function exportHtmlToRtfBlob(html: string): Blob {
  const blocks = parseEditorHtmlToBlocks(html);
  const escapeRtf = (text: string): string => {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const code = text.charCodeAt(i);
      if (ch === '\\' || ch === '{' || ch === '}') {
        out += `\\${ch}`;
      } else if (code > 127) {
        const signed = code > 32767 ? code - 65536 : code;
        out += `\\u${signed}?`;
      } else {
        out += ch;
      }
    }
    return out;
  };

  const renderRuns = (runs: TextRun[]): string =>
    runs
      .map((r) => {
        if (r.lineBreak) return '\\line ';
        let s = escapeRtf(r.text);
        if (r.bold) s = `{\\b ${s}}`;
        if (r.italic) s = `{\\i ${s}}`;
        if (r.underline) s = `{\\ul ${s}}`;
        if (r.strike) s = `{\\strike ${s}}`;
        return s;
      })
      .join('');

  const alignTag = (align?: string) =>
    align === 'center' ? '\\qc ' : align === 'right' ? '\\qr ' : align === 'justify' ? '\\qj ' : '\\ql ';

  const body: string[] = [];
  for (const b of blocks) {
    if (b.type === 'pagebreak') {
      body.push('\\page ');
    } else if (b.type === 'hr') {
      body.push('\\pard\\sa160 ----------------------------------------\\par');
    } else if (b.type === 'heading') {
      const sz = b.level === 1 ? 36 : b.level === 2 ? 28 : 24;
      body.push(`\\pard${alignTag(b.align)}\\sb220\\sa120{\\b\\fs${sz} ${renderRuns(b.runs)}}\\par`);
    } else if (b.type === 'paragraph') {
      const indent = b.quote ? '\\li540 ' : '';
      body.push(`\\pard${alignTag(b.align)}${indent}\\sa140\\fs22 ${renderRuns(b.runs)}\\par`);
    } else if (b.type === 'list') {
      b.items.forEach((item, idx) => {
        const prefix = b.ordered ? `${idx + 1}. ` : '\\u8226? ';
        body.push(`\\pard\\li420\\sa80\\fs22 ${prefix}${renderRuns(item)}\\par`);
      });
    } else if (b.type === 'table') {
      for (const row of b.rows) {
        const line = row.map((c) => renderRuns(c)).join('  |  ');
        body.push(`\\pard\\sa80\\fs20 ${line}\\par`);
      }
    }
  }

  const rtf = `{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\froman Georgia;}}\\uc1\\f0\\fs22\n${body.join('\n')}\n}`;
  return new Blob([rtf], { type: 'application/rtf' });
}

export function exportHtmlToMarkdownBlob(html: string): Blob {
  const blocks = parseEditorHtmlToBlocks(html);
  const renderRuns = (runs: TextRun[]): string =>
    runs
      .map((r) => {
        if (r.lineBreak) return '  \n';
        let s = r.text;
        if (r.bold) s = `**${s}**`;
        if (r.italic) s = `*${s}*`;
        if (r.strike) s = `~~${s}~~`;
        return s;
      })
      .join('');

  const lines: string[] = [];
  for (const b of blocks) {
    if (b.type === 'pagebreak' || b.type === 'hr') {
      lines.push('---');
    } else if (b.type === 'heading') {
      lines.push(`${'#'.repeat(b.level)} ${renderRuns(b.runs)}`);
    } else if (b.type === 'paragraph') {
      const text = renderRuns(b.runs);
      lines.push(b.quote ? `> ${text}` : text);
    } else if (b.type === 'list') {
      lines.push(
        b.items
          .map((item, idx) => `${b.ordered ? `${idx + 1}.` : '-'} ${renderRuns(item)}`)
          .join('\n')
      );
    } else if (b.type === 'table' && b.rows.length > 0) {
      const colCount = Math.max(1, ...b.rows.map((r) => r.length));
      const padRow = (r: TextRun[][]) => {
        const cells = Array.from({ length: colCount }, (_, i) => renderRuns(r[i] || []).replace(/\|/g, '\\|').trim());
        return `| ${cells.join(' | ')} |`;
      };
      lines.push(padRow(b.rows[0]));
      lines.push(`| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`);
      for (let i = 1; i < b.rows.length; i++) {
        lines.push(padRow(b.rows[i]));
      }
    }
  }
  return new Blob([lines.join('\n\n') + '\n'], { type: 'text/markdown;charset=utf-8' });
}

export interface PrintEditorOptions {
  headerText?: string;
  footerText?: string;
  orientation?: 'portrait' | 'landscape';
  columns?: 1 | 2;
  watermark?: string;
  fontFamily?: string;
}

export function printEditorHtml(html: string, title: string, opts: PrintEditorOptions = {}): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  if (!doc) {
    iframe.remove();
    return;
  }
  const orientation = opts.orientation === 'landscape' ? 'A4 landscape' : 'A4 portrait';
  const colCss = opts.columns === 2 ? 'column-count: 2; column-gap: 1cm;' : '';
  const fontCss = opts.fontFamily || "Georgia, 'Times New Roman', serif";
  const headerHtml = opts.headerText?.trim()
    ? `<header class="print-hf print-header">${escapeXml(opts.headerText.trim())}</header>`
    : '';
  const footerHtml = opts.footerText?.trim()
    ? `<footer class="print-hf print-footer">${escapeXml(opts.footerText.trim())}</footer>`
    : '';
  const watermarkHtml = opts.watermark?.trim()
    ? `<div class="print-watermark">${escapeXml(opts.watermark.trim())}</div>`
    : '';

  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeXml(title)}</title>
<style>
  @page { size: ${orientation}; margin: 2.0cm; }
  body { font-family: ${fontCss}; font-size: 11.5pt; line-height: 1.55; color: #161616; position: relative; }
  .print-body { ${colCss} }
  .print-watermark { position: fixed; top: 45%; left: 50%; transform: translate(-50%, -50%) rotate(-32deg); font-size: 64pt; font-weight: 700; color: rgba(0, 0, 0, 0.06); letter-spacing: 0.14em; pointer-events: none; z-index: 0; white-space: nowrap; }
  .print-hf { font-size: 9pt; color: #666; padding: 4pt 0; }
  .print-header { border-bottom: 0.5pt solid #ddd; margin-bottom: 14pt; }
  .print-footer { border-top: 0.5pt solid #ddd; margin-top: 20pt; text-align: right; }
  h1 { font-size: 20pt; margin: 0 0 12pt; }
  h2 { font-size: 15pt; margin: 16pt 0 8pt; }
  h3 { font-size: 12.5pt; margin: 14pt 0 6pt; }
  p { margin: 0 0 10pt; }
  img { max-width: 100%; height: auto; }
  blockquote { margin: 10pt 0; padding: 6pt 12pt; border-left: 3pt solid #999; color: #444; font-style: italic; }
  table { width: 100%; border-collapse: collapse; margin: 12pt 0; }
  th, td { border: 1px solid #bbb; padding: 6pt 8pt; text-align: left; }
  th { background: #f3f3f3; }
  .desk-toc-box { border: 1px solid #d4d4d4; background: #fafafa; padding: 10pt 14pt; margin: 0 0 14pt; border-radius: 4pt; }
  .desk-footnote-ref { font-size: 0.78em; vertical-align: super; }
  .desk-page-break { page-break-before: always; border: 0; height: 0; }
</style>
</head>
<body>${watermarkHtml}${headerHtml}<div class="print-body">${html}</div>${footerHtml}</body>
</html>`);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 2000);
  }, 120);
}
