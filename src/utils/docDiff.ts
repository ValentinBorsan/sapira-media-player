/**
 * Zero-dependency paragraph/line Diff engine for Sapira Desk Document Compare
 * Supports .docx, .odt (via parseOfficeFile), and plain .txt / .md files.
 */

import { parseOfficeFile } from './officeParser';

export interface DiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
  leftNum?: number;
  rightNum?: number;
}

export interface DiffResult {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  sameCount: number;
  truncated: boolean;
}

export async function extractComparableLines(file: File): Promise<{ title: string; lines: string[] }> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.docx') || lower.endsWith('.odt')) {
    const doc = await parseOfficeFile(file);
    return {
      title: doc.title || file.name,
      lines: doc.blocks.map((b) => b.text).filter(Boolean),
    };
  }
  const text = await file.text();
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd());
  return { title: file.name, lines };
}

/**
 * Computes an exact LCS diff between two line arrays (capped cleanly for huge files).
 */
export function computeLineDiff(left: string[], right: string[]): DiffResult {
  const MAX_LINES = 800;
  const a = left.slice(0, MAX_LINES);
  const b = right.slice(0, MAX_LINES);
  const m = a.length;
  const n = b.length;

  // Classic DP LCS table (flat Int32Array for speed & low memory)
  const stride = n + 1;
  const dp = new Int32Array((m + 1) * stride);
  for (let i = m - 1; i >= 0; i--) {
    const rowOff = i * stride;
    const nextRowOff = (i + 1) * stride;
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[rowOff + j] = dp[nextRowOff + j + 1] + 1;
      } else {
        const down = dp[nextRowOff + j];
        const rightVal = dp[rowOff + j + 1];
        dp[rowOff + j] = down >= rightVal ? down : rightVal;
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;
  let sameCount = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ kind: 'same', text: a[i], leftNum: i + 1, rightNum: j + 1 });
      sameCount++;
      i++;
      j++;
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
      lines.push({ kind: 'removed', text: a[i], leftNum: i + 1 });
      removedCount++;
      i++;
    } else {
      lines.push({ kind: 'added', text: b[j], rightNum: j + 1 });
      addedCount++;
      j++;
    }
  }
  while (i < m) {
    lines.push({ kind: 'removed', text: a[i], leftNum: i + 1 });
    removedCount++;
    i++;
  }
  while (j < n) {
    lines.push({ kind: 'added', text: b[j], rightNum: j + 1 });
    addedCount++;
    j++;
  }

  return { lines, addedCount, removedCount, sameCount, truncated: left.length > MAX_LINES || right.length > MAX_LINES };
}

export function formatDiffReportText(leftTitle: string, rightTitle: string, diff: DiffResult): string {
  const header = [
    'Sapira Desk — Document Comparison Report',
    `Original:    ${leftTitle}`,
    `New version: ${rightTitle}`,
    `Summary:     +${diff.addedCount} added, -${diff.removedCount} removed, ${diff.sameCount} unchanged`,
    '------------------------------------------------------------',
  ];
  const body = diff.lines.map((line) => {
    const mark = line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' ';
    const num = line.leftNum ?? line.rightNum ?? '';
    return `${mark} [${String(num).padStart(4, ' ')}] ${line.text}`;
  });
  return [...header, ...body].join('\n');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function formatDiffReportHtml(leftTitle: string, rightTitle: string, diff: DiffResult): string {
  const rows = diff.lines
    .map((line) => {
      const cls = line.kind === 'added' ? 'add' : line.kind === 'removed' ? 'del' : 'same';
      const mark = line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' ';
      return `<tr class="${cls}"><td class="n">${line.leftNum ?? ''}</td><td class="n">${line.rightNum ?? ''}</td><td class="m">${mark}</td><td class="t">${escapeHtml(line.text || ' ')}</td></tr>`;
    })
    .join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Diff — ${escapeHtml(leftTitle)} vs ${escapeHtml(rightTitle)}</title><style>body{font:13px/1.5 system-ui,sans-serif;margin:24px;color:#1f2428;background:#faf9f5}h1{font-size:18px;margin:0 0 6px}p{margin:0 0 14px;color:#57606a}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d8d6ce;font-family:ui-monospace,monospace;font-size:12px}td{padding:3px 8px;border-bottom:1px solid #f0eee8;white-space:pre-wrap;vertical-align:top}.n{width:44px;text-align:right;color:#888;background:#faf9f5}.m{width:18px;text-align:center;font-weight:700}.add{background:#e6f6ec;color:#115e3b}.del{background:#fdecec;color:#9b1c1c}</style></head><body><h1>Document Comparison Report</h1><p><strong>Original:</strong> ${escapeHtml(leftTitle)} &nbsp;·&nbsp; <strong>New:</strong> ${escapeHtml(rightTitle)} &nbsp;·&nbsp; +${diff.addedCount} / −${diff.removedCount}</p><table>${rows}</table></body></html>`;
}
