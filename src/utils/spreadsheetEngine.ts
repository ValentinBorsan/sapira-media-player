/**
 * Zero-dependency offline Spreadsheet engine for .xlsx (Excel), .ods (LibreOffice Calc),
 * .csv, and .tsv files — includes read, formula evaluation (SUM, AVERAGE, COUNT, MIN, MAX),
 * and CSV export of calculated cell values.
 */

export interface SheetData {
  name: string;
  rows: string[][];
}

export interface ParsedWorkbook {
  title: string;
  kind: 'XLSX' | 'ODS' | 'CSV' | 'TSV';
  sheets: SheetData[];
}

/* ── Minimal ZIP Reader (shared pattern, self-contained) ────────────────── */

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
  if (eocdOffset < 0) throw new Error('Invalid spreadsheet archive');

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

async function readZipText(bytes: Uint8Array, entries: Map<string, ZipEntry>, path: string): Promise<string | null> {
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
        chunks.push(value);
        total += value.byteLength;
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

/* ── Column Letter Helpers ──────────────────────────────────────────────── */

export function colIndexToLetter(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function letterToColIndex(letters: string): number {
  let res = 0;
  const up = letters.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    res = res * 26 + (up.charCodeAt(i) - 64);
  }
  return res - 1;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref.trim());
  if (!m) return null;
  return { col: letterToColIndex(m[1]), row: Number(m[2]) - 1 };
}

/* ── CSV / TSV Parser ───────────────────────────────────────────────────── */

function parseDelimitedText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return normalizeGrid(rows);
}

function detectCsvDelimiter(text: string): string {
  const sample = text.split(/\r?\n/, 12).join('\n');
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i];
    if (ch === '"' && sample[i + 1] === '"' && quoted) {
      i++;
    } else if (ch === '"') {
      quoted = !quoted;
    } else if (!quoted && ch in counts) {
      counts[ch as keyof typeof counts]++;
    }
  }
  if (counts[';'] > counts[',']) return ';';
  if (counts['\t'] > counts[',']) return '\t';
  return ',';
}

function normalizeGrid(rows: string[][], minRows = 12, minCols = 6): string[][] {
  const maxCols = Math.max(minCols, ...rows.map((r) => r.length));
  const targetRows = Math.max(minRows, rows.length);
  const out: string[][] = [];
  for (let r = 0; r < targetRows; r++) {
    const src = rows[r] || [];
    const next = new Array<string>(maxCols);
    for (let c = 0; c < maxCols; c++) {
      next[c] = src[c] ?? '';
    }
    out.push(next);
  }
  return out;
}

/* ── XLSX Parser ────────────────────────────────────────────────────────── */

async function parseXlsxFile(bytes: Uint8Array): Promise<SheetData[]> {
  const entries = readZipEntries(bytes);
  const sharedStrings: string[] = [];
  const sstXml = await readZipText(bytes, entries, 'xl/sharedStrings.xml');
  if (sstXml) {
    const doc = new DOMParser().parseFromString(sstXml, 'application/xml');
    const sis = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'si');
    for (const si of sis) {
      const ts = Array.from(si.getElementsByTagName('*')).filter((el) => el.localName === 't');
      sharedStrings.push(ts.map((t) => t.textContent || '').join(''));
    }
  }

  const sheetNames: string[] = [];
  const wbXml = await readZipText(bytes, entries, 'xl/workbook.xml');
  if (wbXml) {
    const doc = new DOMParser().parseFromString(wbXml, 'application/xml');
    const els = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'sheet');
    for (const el of els) {
      const name = el.getAttribute('name');
      if (name) sheetNames.push(name);
    }
  }

  const sheetPaths = Array.from(entries.keys())
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = Number(/(\d+)/.exec(a)?.[1] || 0);
      const nb = Number(/(\d+)/.exec(b)?.[1] || 0);
      return na - nb;
    });

  const sheets: SheetData[] = [];
  for (let i = 0; i < sheetPaths.length; i++) {
    const xml = await readZipText(bytes, entries, sheetPaths[i]);
    if (!xml) continue;
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const rowEls = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'row');
    const grid: string[][] = [];
    for (const rowEl of rowEls) {
      const rIdx = Math.max(0, (Number(rowEl.getAttribute('r')) || grid.length + 1) - 1);
      while (grid.length <= rIdx) grid.push([]);
      const cells = Array.from(rowEl.children).filter((el) => el.localName === 'c');
      for (const c of cells) {
        const ref = c.getAttribute('r') || '';
        const parsed = parseCellRef(ref);
        const colIdx = parsed ? parsed.col : grid[rIdx].length;
        const type = c.getAttribute('t') || '';
        const fEl = Array.from(c.children).find((el) => el.localName === 'f');
        const vEl = Array.from(c.children).find((el) => el.localName === 'v');
        const isEl = Array.from(c.children).find((el) => el.localName === 'is');
        let value = '';
        if (fEl && fEl.textContent) {
          value = `=${fEl.textContent}`;
        } else if (type === 's' && vEl?.textContent) {
          value = sharedStrings[Number(vEl.textContent)] ?? '';
        } else if (type === 'inlineStr' && isEl) {
          value = isEl.textContent || '';
        } else if (vEl?.textContent) {
          value = vEl.textContent;
        }
        while (grid[rIdx].length <= colIdx) grid[rIdx].push('');
        grid[rIdx][colIdx] = value;
      }
    }
    sheets.push({
      name: sheetNames[i] || `Sheet ${i + 1}`,
      rows: normalizeGrid(grid),
    });
  }
  return sheets.length > 0 ? sheets : [{ name: 'Sheet 1', rows: normalizeGrid([]) }];
}

/* ── ODS Parser (LibreOffice Calc) ──────────────────────────────────────── */

async function parseOdsFile(bytes: Uint8Array): Promise<SheetData[]> {
  const entries = readZipEntries(bytes);
  const xml = await readZipText(bytes, entries, 'content.xml');
  if (!xml) throw new Error('Missing content.xml');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const tables = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'table');

  const sheets: SheetData[] = [];
  for (let i = 0; i < tables.length; i++) {
    const tbl = tables[i];
    const name = tbl.getAttribute('table:name') || tbl.getAttribute('name') || `Sheet ${i + 1}`;
    const rowEls = Array.from(tbl.children).filter((el) => el.localName === 'table-row');
    const grid: string[][] = [];

    for (const rowEl of rowEls) {
      if (grid.length >= 1500) break;
      const rowRepeat = Math.min(50, Number(rowEl.getAttribute('table:number-rows-repeated')) || 1);
      const cellEls = Array.from(rowEl.children).filter(
        (el) => el.localName === 'table-cell' || el.localName === 'covered-table-cell'
      );
      const rowValues: string[] = [];
      for (const cell of cellEls) {
        if (rowValues.length >= 100) break;
        const colRepeat = Math.min(40, Number(cell.getAttribute('table:number-columns-repeated')) || 1);
      const formula = cell.getAttribute('table:formula') || '';
      const cachedValue = cell.getAttribute('office:value');
      const valueType = cell.getAttribute('office:value-type') || '';
      const textNode = Array.from(cell.children).find((child) => child.localName === 'p');
      const text = (textNode?.textContent || '').trim();
      const normalizedFormula = formula
        ? formula.replace(/^\s*(?:of:)?=/, '=').replace(/\[\.\$?([A-Z]+\$?\d+)\]/gi, '$1').replace(/\$([A-Z]+\$?\d+)/gi, '$1')
        : '';
      const value = normalizedFormula || (valueType === 'float' || valueType === 'percentage' || valueType === 'currency'
        ? cachedValue ?? text
        : text || cachedValue || '');
      for (let r = 0; r < colRepeat; r++) rowValues.push(value);
      }
      // Trim trailing empties
      while (rowValues.length > 0 && rowValues[rowValues.length - 1] === '') rowValues.pop();
      if (rowValues.length === 0 && rowRepeat > 5) continue;
      for (let r = 0; r < rowRepeat; r++) grid.push([...rowValues]);
    }
    sheets.push({ name, rows: normalizeGrid(grid) });
  }
  return sheets.length > 0 ? sheets : [{ name: 'Sheet 1', rows: normalizeGrid([]) }];
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedWorkbook> {
  const lower = file.name.toLowerCase();
  const title = file.name.replace(/\.[^.]+$/, '');

  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    const text = await file.text();
    const delim = lower.endsWith('.tsv') ? '\t' : detectCsvDelimiter(text);
    const rows = parseDelimitedText(text, delim);
    return {
      title,
      kind: lower.endsWith('.tsv') ? 'TSV' : 'CSV',
      sheets: [{ name: title.slice(0, 24) || 'Sheet 1', rows }],
    };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (lower.endsWith('.ods')) {
    const sheets = await parseOdsFile(bytes);
    return { title, kind: 'ODS', sheets };
  }
  const sheets = await parseXlsxFile(bytes);
  return { title, kind: 'XLSX', sheets };
}

/* ── Formula Evaluator ──────────────────────────────────────────────────── */

type FormulaToken = { kind: 'number'; value: number } | { kind: 'ref'; value: string } | { kind: 'op'; value: string };

function tokenizeFormula(source: string): FormulaToken[] | null {
  const tokens: FormulaToken[] = [];
  const normalized = source.replace(/(\d),(\d)/g, '$1.$2');
  const pattern = /\s*(?:(\d+(?:\.\d*)?|\.\d+)|(\$?[A-Z]+\$?\d+)|([()+\-*/]))/iy;
  let at = 0;
  while (at < normalized.length) {
    pattern.lastIndex = at;
    const match = pattern.exec(normalized);
    if (!match) return null;
    at = pattern.lastIndex;
    if (match[1] !== undefined) tokens.push({ kind: 'number', value: Number(match[1]) });
    else if (match[2] !== undefined) tokens.push({ kind: 'ref', value: match[2].replace(/\$/g, '').toUpperCase() });
    else if (match[3] !== undefined) tokens.push({ kind: 'op', value: match[3] });
  }
  return tokens;
}

function parseArithmetic(source: string, readRef: (ref: string) => number): number | null {
  const parsedTokens = tokenizeFormula(source);
  if (!parsedTokens || parsedTokens.length === 0) return null;
  const tokens: FormulaToken[] = parsedTokens;
  let index = 0;

  const factor = (): number | null => {
    const token = tokens[index];
    if (!token) return null;
    if (token.kind === 'op' && (token.value === '+' || token.value === '-')) {
      index++;
      const value = factor();
      return value === null ? null : token.value === '-' ? -value : value;
    }
    if (token.kind === 'op' && token.value === '(') {
      index++;
      const value = expression();
      if (tokens[index]?.kind !== 'op' || tokens[index]?.value !== ')') return null;
      index++;
      return value;
    }
    if (token.kind === 'number') {
      index++;
      return token.value;
    }
    if (token.kind === 'ref') {
      index++;
      return readRef(token.value);
    }
    return null;
  };

  const term = (): number | null => {
    let value = factor();
    while (value !== null) {
      const current = tokens[index];
      if (current?.kind !== 'op' || !['*', '/'].includes(current.value)) break;
      const op = current.value;
      index++;
      const rhs = factor();
      if (rhs === null || (op === '/' && rhs === 0)) return null;
      value = op === '*' ? value * rhs : value / rhs;
    }
    return value;
  };

  function expression(): number | null {
    let value = term();
    while (value !== null) {
      const current = tokens[index];
      if (current?.kind !== 'op' || !['+', '-'].includes(current.value)) break;
      const op = current.value;
      index++;
      const rhs = term();
      if (rhs === null) return null;
      value = op === '+' ? value + rhs : value - rhs;
    }
    return value;
  }

  const result = expression();
  return index === tokens.length && result !== null && Number.isFinite(result) ? result : null;
}

function numericValue(raw: string, rows: string[][], stack: Set<string>): number | string {
  if (!raw.trim()) return 0;
  const value = evaluateFormula(raw, rows, stack);
  if (value.startsWith('#')) return value;
  const num = Number(value.trim().replace(',', '.'));
  return Number.isFinite(num) ? num : '#VALUE!';
}

function evaluateFormula(raw: string, rows: string[][], stack: Set<string>): string {
  const trimmed = (raw || '').trim();
  if (!trimmed.startsWith('=')) return raw;
  const expr = trimmed.slice(1).trim();
  if (!expr) return '#ERR!';

  const fnMatch = /^(SUM|AVERAGE|AVG|COUNT|MIN|MAX)\(\s*(\$?[A-Z]+\$?\d+)\s*:\s*(\$?[A-Z]+\$?\d+)\s*\)$/i.exec(expr);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const start = parseCellRef(fnMatch[2]);
    const end = parseCellRef(fnMatch[3]);
    if (!start || !end) return '#REF!';
    const nums: number[] = [];
    for (let r = Math.min(start.row, end.row); r <= Math.max(start.row, end.row); r++) {
      for (let c = Math.min(start.col, end.col); c <= Math.max(start.col, end.col); c++) {
        const key = `${colIndexToLetter(c)}${r + 1}`;
        if (stack.has(key)) return '#CYCLE!';
        const rawCell = rows[r]?.[c] ?? '';
        if (!rawCell.trim()) continue;
        const value = numericValue(rawCell, rows, new Set([...stack, key]));
        if (typeof value === 'string') {
          if (rawCell.trim().startsWith('=')) return value.startsWith('#') ? value : '#VALUE!';
          continue;
        }
        nums.push(value);
      }
    }
    if (fn === 'COUNT') return String(nums.length);
    if (nums.length === 0) return fn === 'SUM' ? '0' : '#VALUE!';
    if (fn === 'SUM') return formatNum(nums.reduce((a, b) => a + b, 0));
    if (fn === 'AVERAGE' || fn === 'AVG') return formatNum(nums.reduce((a, b) => a + b, 0) / nums.length);
    if (fn === 'MIN') return formatNum(Math.min(...nums));
    if (fn === 'MAX') return formatNum(Math.max(...nums));
  }

  if (/^[A-Z]+\s*\(/i.test(expr)) return '#UNSUPPORTED!';
  try {
    const result = parseArithmetic(expr, (ref) => {
      const parsed = parseCellRef(ref);
      if (!parsed) throw new Error('#REF!');
      if (stack.has(ref)) throw new Error('#CYCLE!');
      const value = numericValue(rows[parsed.row]?.[parsed.col] ?? '', rows, new Set([...stack, ref]));
      if (typeof value === 'string') throw new Error(value.startsWith('#') ? value : '#VALUE!');
      return value;
    });
    return result === null ? '#ERR!' : formatNum(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return message.startsWith('#') ? message : '#ERR!';
  }
}

export function evaluateCell(raw: string, rows: string[][], _depth = 0): string {
  return evaluateFormula(raw, rows, new Set());
}

/** Remaps row references after a sheet sort; null means a range became non-contiguous. */
export function remapFormulaRowReferences(raw: string, rowMap: ReadonlyMap<number, number>): string | null {
  if (!raw.trim().startsWith('=')) return raw;
  let formula = raw;
  const ranges: Array<{ key: string; replacement: string }> = [];
  let hasNonContiguousRange = false;
  formula = formula.replace(/(\$?[A-Z]+\$?)(\d+)\s*:\s*(\$?[A-Z]+\$?)(\d+)/gi, (whole, leftCol: string, leftRowText: string, rightCol: string, rightRowText: string) => {
    const leftRow = Number(leftRowText);
    const rightRow = Number(rightRowText);
    const mappedLeft = rowMap.get(leftRow) ?? leftRow;
    const mappedRight = rowMap.get(rightRow) ?? rightRow;
    const mappedRows = new Set<number>();
    for (let row = Math.min(leftRow, rightRow); row <= Math.max(leftRow, rightRow); row++) mappedRows.add(rowMap.get(row) ?? row);
    const low = Math.min(mappedLeft, mappedRight);
    const high = Math.max(mappedLeft, mappedRight);
    if (mappedRows.size !== high - low + 1) {
      hasNonContiguousRange = true;
      return whole;
    }
    const replacement = `${leftCol}${mappedLeft}:${rightCol}${mappedRight}`;
    const key = `__RANGE_${ranges.length}__`;
    ranges.push({ key, replacement });
    return key;
  });
  if (hasNonContiguousRange) return null;
  if (/\b(?:SUM|AVERAGE|AVG|COUNT|MIN|MAX)\s*\(/i.test(formula) && /\b__RANGE_/i.test(formula) === false) return null;
  if (ranges.length === 0 && /\b(?:SUM|AVERAGE|AVG|COUNT|MIN|MAX)\s*\(/i.test(raw)) return null;
  formula = formula.replace(/(\$?[A-Z]+\$?)(\d+)/gi, (_whole, col: string, rowText: string) => {
    const row = Number(rowText);
    return `${col}${rowMap.get(row) ?? row}`;
  });
  for (const range of ranges) formula = formula.replace(range.key, range.replacement);
  return formula;
}

function formatNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10000) / 10000);
}

/* ── CSV Export ─────────────────────────────────────────────────────────── */

export function exportSheetToCsvBlob(rows: string[][]): Blob {
  // Trim trailing completely empty rows
  let lastRow = rows.length - 1;
  while (lastRow > 0 && rows[lastRow].every((c) => !c.trim())) lastRow--;

  const lines: string[] = [];
  for (let r = 0; r <= lastRow; r++) {
    const escaped = rows[r].map((cell) => {
      const val = evaluateCell(cell, rows);
      if (/[",\n\r]/.test(val)) return `"${val.replace(/"/g, '""')}"`;
      return val;
    });
    lines.push(escaped.join(','));
  }
  return new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
