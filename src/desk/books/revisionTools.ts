import type { BookChapter, ChapterRevisionSnapshot } from './booksStore';

export type RevisionDiffKind = 'same' | 'added' | 'removed' | 'changed' | 'format';
export interface RevisionDiffRow { kind: RevisionDiffKind; before?: string; after?: string; beforeHtml?: string; afterHtml?: string }
export interface LocalLanguageSuggestion { id: string; rule: 'repeated-word' | 'double-space' | 'space-before-punctuation'; start: number; end: number; original: string; replacement?: string; message: string }

/** Count Unicode word runs for per-snapshot display and diff summaries. */
export function countRevisionWords(value: string): number {
  return Array.from(value.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)).length;
}

/** Count net word insertions/removals without treating unchanged words as edits. */
export function countRevisionWordChanges(before: string, after: string): { added: number; removed: number } {
  const tokenize = (value: string) => value.toLocaleLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
  const counts = (words: string[]) => words.reduce((map, word) => map.set(word, (map.get(word) || 0) + 1), new Map<string, number>());
  const a = counts(tokenize(before));
  const b = counts(tokenize(after));
  let added = 0;
  let removed = 0;
  for (const [word, amount] of b) added += Math.max(0, amount - (a.get(word) || 0));
  for (const [word, amount] of a) removed += Math.max(0, amount - (b.get(word) || 0));
  return { added, removed };
}

function chapterBlocks(html: string): Array<{ html: string; text: string; signature: string }> {
  const template = document.createElement('template');
  template.innerHTML = html;
  const nodes = Array.from(template.content.childNodes).filter((node) => node.nodeType === Node.ELEMENT_NODE || node.textContent?.trim());
  return nodes.map((node) => {
    const element = node.nodeType === Node.ELEMENT_NODE ? node as HTMLElement : null;
    const safeHtml = element?.outerHTML || node.textContent || '';
    // Keep text whitespace significant. Normalize only the serialization of
    // attributes and local image payloads, never the text nodes themselves.
    const text = element?.textContent || node.textContent || '';
    const signature = canonicalNode(node);
    return { html: safeHtml, text, signature };
  });
}

function canonicalNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return `#text:${node.textContent || ''}`;
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const element = node as Element;
  const attributes = Array.from(element.attributes)
    .map(({ name, value }) => [name.toLowerCase(), value.trim()])
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => `${name}=${JSON.stringify(value)}`).join(';');
  return `<${element.tagName.toLowerCase()} ${attributes}>${Array.from(element.childNodes).map(canonicalNode).join('')}</${element.tagName.toLowerCase()}>`;
}

/** Bounded block-level semantic comparison; inline formatting and structure are part of the signature. */
export function compareChapterHtml(beforeHtml: string, afterHtml: string, maxCells = 300_000): RevisionDiffRow[] {
  const before = chapterBlocks(beforeHtml);
  const after = chapterBlocks(afterHtml);
  const rows: RevisionDiffRow[] = [];
  const cells = before.length * after.length;
  if (cells > maxCells) {
    let prefix = 0;
    while (prefix < before.length && prefix < after.length && before[prefix].signature === after[prefix].signature) {
      rows.push({ kind: 'same', before: before[prefix].text, after: after[prefix].text, beforeHtml: before[prefix].html, afterHtml: after[prefix].html }); prefix++;
    }
    const tail: RevisionDiffRow[] = [];
    let bi = before.length - 1; let ai = after.length - 1;
    while (bi >= prefix && ai >= prefix && before[bi].signature === after[ai].signature) {
      tail.unshift({ kind: 'same', before: before[bi].text, after: after[ai].text, beforeHtml: before[bi].html, afterHtml: after[ai].html }); bi--; ai--;
    }
    for (let i = prefix; i <= bi; i++) rows.push({ kind: 'removed', before: before[i].text, beforeHtml: before[i].html });
    for (let i = prefix; i <= ai; i++) rows.push({ kind: 'added', after: after[i].text, afterHtml: after[i].html });
    rows.push(...tail);
  } else {
    const width = after.length + 1;
    const dp = new Uint16Array((before.length + 1) * width);
    for (let i = before.length - 1; i >= 0; i--) for (let j = after.length - 1; j >= 0; j--) {
      dp[i * width + j] = before[i].signature === after[j].signature ? dp[(i + 1) * width + j + 1] + 1 : Math.max(dp[(i + 1) * width + j], dp[i * width + j + 1]);
    }
    let i = 0; let j = 0; const pendingRemoved: typeof before = []; const pendingAdded: typeof after = [];
    const flush = () => {
      while (pendingRemoved.length && pendingAdded.length) {
        const oldBlock = pendingRemoved.shift()!; const newBlock = pendingAdded.shift()!;
        rows.push({ kind: oldBlock.text === newBlock.text ? 'format' : 'changed', before: oldBlock.text, after: newBlock.text, beforeHtml: oldBlock.html, afterHtml: newBlock.html });
      }
      while (pendingRemoved.length) { const item = pendingRemoved.shift()!; rows.push({ kind: 'removed', before: item.text, beforeHtml: item.html }); }
      while (pendingAdded.length) { const item = pendingAdded.shift()!; rows.push({ kind: 'added', after: item.text, afterHtml: item.html }); }
    };
    while (i < before.length && j < after.length) {
      if (before[i].signature === after[j].signature) {
        flush(); rows.push({ kind: 'same', before: before[i].text, after: after[j].text, beforeHtml: before[i].html, afterHtml: after[j].html }); i++; j++;
      } else if (dp[(i + 1) * width + j] >= dp[i * width + j + 1]) pendingRemoved.push(before[i++]);
      else pendingAdded.push(after[j++]);
    }
    while (i < before.length) pendingRemoved.push(before[i++]);
    while (j < after.length) pendingAdded.push(after[j++]);
    flush();
  }
  return rows;
}

/** Small deterministic offline checks. This is not a dictionary-backed spell checker. */
export function checkLocalLanguage(text: string, language: 'ro' | 'it' | 'en' | 'auto' | 'off'): LocalLanguageSuggestion[] {
  if (language === 'off') return [];
  const checks: Array<{ rule: LocalLanguageSuggestion['rule']; regex: RegExp; replacement?: (match: RegExpExecArray) => string; message: string }> = [
    { rule: 'repeated-word', regex: /(?<![\p{L}\p{N}_])([\p{L}]+)\s+\1(?![\p{L}\p{N}_])/giu, replacement: (match) => match[1], message: 'Repeated word' },
    { rule: 'double-space', regex: / {2,}/gu, replacement: () => ' ', message: 'Repeated spaces' },
    { rule: 'space-before-punctuation', regex: /\s+([,.;:!?])/gu, replacement: (match) => match[1], message: 'Space before punctuation' },
  ];
  const results: LocalLanguageSuggestion[] = [];
  for (const check of checks) {
    check.regex.lastIndex = 0;
    for (let match = check.regex.exec(text); match && results.length < 500; match = check.regex.exec(text)) {
      results.push({ id: `${check.rule}:${match.index}:${match[0].length}`, rule: check.rule, start: match.index, end: match.index + match[0].length, original: match[0], replacement: check.replacement?.(match), message: check.message });
      if (match[0].length === 0) check.regex.lastIndex++;
    }
  }
  return results.sort((a, b) => a.start - b.start || a.end - b.end);
}

export function makeChapterSnapshot(projectId: string, sourceRevision: number, chapter: BookChapter, input: { id: string; label?: string; note?: string; kind?: ChapterRevisionSnapshot['kind']; createdAt?: number }): ChapterRevisionSnapshot {
  return { id: input.id, projectId, chapterId: chapter.id, sourceRevision, createdAt: input.createdAt ?? Date.now(), label: input.label?.trim().slice(0, 240) || chapter.title, note: input.note?.slice(0, 4000) || '', kind: input.kind || 'manual', chapter: { ...chapter } };
}
