export type OcrLangCode = 'ron' | 'ita' | 'eng';
export type OcrWordReviewState = 'pending' | 'accepted' | 'corrected' | 'skipped';

export interface OcrBBoxPx {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrWordBox {
  id: string;
  rawText: string;
  text: string;
  confidence: number | null;
  bbox: OcrBBoxPx;
  blockIndex: number;
  lineIndex: number;
  reviewState: OcrWordReviewState;
}

export interface OcrResult {
  version: 1;
  engineVersion: string;
  languages: OcrLangCode[];
  sourceRecipeRevision: number;
  imageWidthPx: number;
  imageHeightPx: number;
  meanConfidence: number | null;
  words: OcrWordBox[];
  createdAt: number;
}

/** Normalizes legacy cedilla S/T (ŞşŢţ) to standard Romanian comma-below (ȘșȚț) while keeping rawText intact. */
export function normalizeRomanianDiacritics(input: string): string {
  return input
    .replace(/\u015E/g, '\u0218')
    .replace(/\u015F/g, '\u0219')
    .replace(/\u0162/g, '\u021A')
    .replace(/\u0163/g, '\u021B');
}

/** Maps derivation raster bbox (top-left px) to normalized viewport percentage rect [0..100]. */
export function ocrBoxToViewportPct(
  bbox: OcrBBoxPx,
  imageWidthPx: number,
  imageHeightPx: number,
): { leftPct: number; topPct: number; widthPct: number; heightPct: number } {
  const w = Math.max(1, imageWidthPx);
  const h = Math.max(1, imageHeightPx);
  return {
    leftPct: (bbox.x0 / w) * 100,
    topPct: (bbox.y0 / h) * 100,
    widthPct: Math.max(0.2, ((bbox.x1 - bbox.x0) / w) * 100),
    heightPct: Math.max(0.2, ((bbox.y1 - bbox.y0) / h) * 100),
  };
}

/** Maps derivation raster bbox (top-left px) to PDF bottom-left point coordinates (for S4 Searchable PDF). */
export function ocrBoxToPdfPt(
  bbox: OcrBBoxPx,
  imageWidthPx: number,
  imageHeightPx: number,
  pdfPageWidthPt: number,
  pdfPageHeightPt: number,
): { xPt: number; yPt: number; widthPt: number; heightPt: number } {
  const sx = pdfPageWidthPt / Math.max(1, imageWidthPx);
  const sy = pdfPageHeightPt / Math.max(1, imageHeightPx);
  const widthPt = Math.max(0.5, (bbox.x1 - bbox.x0) * sx);
  const heightPt = Math.max(0.5, (bbox.y1 - bbox.y0) * sy);
  return {
    xPt: bbox.x0 * sx,
    yPt: pdfPageHeightPt - bbox.y1 * sy,
    widthPt,
    heightPt,
  };
}

/** Returns pending low-confidence words sorted ascending by engine score (lowest first). */
export function getLowConfidenceQueue(result: OcrResult, threshold = 82): OcrWordBox[] {
  return result.words
    .filter((w) => w.reviewState === 'pending' && (w.confidence === null || w.confidence < threshold))
    .sort((a, b) => (a.confidence ?? -1) - (b.confidence ?? -1));
}

/** Reconstructs clean reading-order plain text from current (reviewed/corrected) word boxes, excluding skipped noise. */
export function assembleOcrPlainText(result: OcrResult): string {
  const lines = new Map<string, string[]>();
  const lineKeys: string[] = [];
  for (const word of result.words) {
    if (word.reviewState === 'skipped' || !word.text.trim()) continue;
    const key = `${word.blockIndex}:${word.lineIndex}`;
    if (!lines.has(key)) {
      lines.set(key, []);
      lineKeys.push(key);
    }
    lines.get(key)!.push(word.text);
  }
  let out = '';
  let prevBlock = -1;
  for (const key of lineKeys) {
    const block = Number(key.split(':')[0]);
    if (out) out += block !== prevBlock ? '\n\n' : '\n';
    out += lines.get(key)!.join(' ');
    prevBlock = block;
  }
  return out;
}

export function removeOcrWordInResult(result: OcrResult, wordId: string): OcrResult {
  return {
    ...result,
    words: result.words.filter((w) => w.id !== wordId),
  };
}

/** Removes pending low-confidence noise tokens (e.g. photo texture false positives) below minConfidence. */
export function pruneNoiseOcrWords(result: OcrResult, minConfidence = 25): OcrResult {
  return {
    ...result,
    words: result.words.filter(
      (w) => w.reviewState !== 'pending' || (w.confidence !== null && w.confidence >= minConfidence),
    ),
  };
}

export function updateOcrWordInResult(
  result: OcrResult,
  wordId: string,
  patch: { text?: string; reviewState?: OcrWordReviewState },
): OcrResult {
  return {
    ...result,
    words: result.words.map((w) => {
      if (w.id !== wordId) return w;
      const nextText = patch.text !== undefined ? patch.text : w.text;
      const nextState = patch.reviewState !== undefined
        ? patch.reviewState
        : (nextText !== w.rawText ? 'corrected' : 'accepted');
      return { ...w, text: nextText, reviewState: nextState };
    }),
  };
}

export function buildOcrResultFromRaw(input: {
  engineVersion: string;
  languages: OcrLangCode[];
  sourceRecipeRevision: number;
  imageWidthPx: number;
  imageHeightPx: number;
  meanConfidence: number | null;
  rawWords: Array<{ text: string; confidence: number | null; bbox: OcrBBoxPx; blockIndex: number; lineIndex: number }>;
}): OcrResult {
  const isRo = input.languages.includes('ron');
  const words: OcrWordBox[] = input.rawWords
    .filter((w) => w.text && w.text.trim().length > 0)
    .map((w, idx) => {
      const normalized = isRo ? normalizeRomanianDiacritics(w.text.trim()) : w.text.trim();
      return {
        id: `w-${idx}`,
        rawText: w.text.trim(),
        text: normalized,
        confidence: w.confidence,
        bbox: w.bbox,
        blockIndex: w.blockIndex,
        lineIndex: w.lineIndex,
        reviewState: 'pending',
      };
    });
  return {
    version: 1,
    engineVersion: input.engineVersion,
    languages: [...input.languages],
    sourceRecipeRevision: input.sourceRecipeRevision,
    imageWidthPx: input.imageWidthPx,
    imageHeightPx: input.imageHeightPx,
    meanConfidence: input.meanConfidence,
    words,
    createdAt: Date.now(),
  };
}
