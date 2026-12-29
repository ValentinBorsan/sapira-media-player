export type CoverPanel = 'back' | 'spine' | 'front';
export type CoverLayerKind = 'shape' | 'text' | 'image';
export interface CoverLayer {
  id: string; name: string; kind: CoverLayerKind; panel: CoverPanel; visible: boolean; locked: boolean;
  xMm: number; yMm: number; widthMm: number; heightMm: number; rotation: number; opacity: number;
  fill?: string; stroke?: string; strokeWidthMm?: number; borderRadiusMm?: number;
  text?: string; binding?: 'title' | 'subtitle' | 'author' | 'free'; fontFamily?: string; fontSizePt?: number;
  fontWeight?: 400 | 500 | 600 | 700; align?: 'left' | 'center' | 'right'; lineHeight?: number; letterSpacingEm?: number;
  imageAssetId?: string; fit?: 'contain' | 'cover'; aspectLocked?: boolean; focalX?: number; focalY?: number;
}
export interface CoverDesign {
  version: 1; mode: 'front' | 'wrap'; background: string;
  bleed: { leftMm: number; rightMm: number; topMm: number; bottomMm: number } | null;
  spine: { mode: 'manual'; widthMm: number; source: string; needsReview: boolean; confirmedBySupplier?: boolean; boundPagePlanFingerprint?: string };
  safeMm: number; layers: CoverLayer[];
}
export interface CoverPdfBoxes {
  mediaBox: { xPt: number; yPt: number; widthPt: number; heightPt: number };
  bleedBox: { xPt: number; yPt: number; widthPt: number; heightPt: number };
  trimBox: { xPt: number; yPt: number; widthPt: number; heightPt: number };
}
export interface CoverGeometry { widthMm: number; heightMm: number; back: { xMm: number; yMm: number; widthMm: number; heightMm: number }; spine: { xMm: number; yMm: number; widthMm: number; heightMm: number }; front: { xMm: number; yMm: number; widthMm: number; heightMm: number } }
export const DEFAULT_COVER_DESIGN: CoverDesign = { version: 1, mode: 'front', background: '#f5f0e7', bleed: null, spine: { mode: 'manual', widthMm: 0, source: '', needsReview: false }, safeMm: 5, layers: [] };
export function coverGeometry(widthMm: number, heightMm: number, design: CoverDesign): CoverGeometry {
  const bleed = design.bleed || { leftMm: 0, rightMm: 0, topMm: 0, bottomMm: 0 };
  const spine = design.mode === 'wrap' ? design.spine.widthMm : 0;
  const x = bleed.leftMm;
  return { widthMm: widthMm * 2 + spine + bleed.leftMm + bleed.rightMm, heightMm: heightMm + bleed.topMm + bleed.bottomMm,
    back: { xMm: x, yMm: bleed.topMm, widthMm, heightMm }, spine: { xMm: x + widthMm, yMm: bleed.topMm, widthMm: spine, heightMm }, front: { xMm: x + widthMm + spine, yMm: bleed.topMm, widthMm, heightMm } };
}
export function coverPdfBoxes(widthMm: number, heightMm: number, design: CoverDesign): CoverPdfBoxes {
  const mmToPt = 72 / 25.4;
  const bleed = design.bleed || { leftMm: 0, rightMm: 0, topMm: 0, bottomMm: 0 };
  const trimW = design.mode === 'wrap' ? widthMm * 2 + design.spine.widthMm : widthMm;
  const trimH = heightMm;
  const mediaW = (trimW + bleed.leftMm + bleed.rightMm) * mmToPt;
  const mediaH = (trimH + bleed.topMm + bleed.bottomMm) * mmToPt;
  return {
    mediaBox: { xPt: 0, yPt: 0, widthPt: mediaW, heightPt: mediaH },
    bleedBox: { xPt: 0, yPt: 0, widthPt: mediaW, heightPt: mediaH },
    trimBox: {
      xPt: bleed.leftMm * mmToPt,
      yPt: bleed.bottomMm * mmToPt,
      widthPt: trimW * mmToPt,
      heightPt: trimH * mmToPt,
    },
  };
}
export function fingerprintCoverDesign(design: CoverDesign, widthMm: number, heightMm: number): string {
  const text = JSON.stringify({ widthMm, heightMm, design });
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
export function validateCoverDesign(value: unknown): CoverDesign {
  if (!value || typeof value !== 'object') throw new Error('book-cover-design-invalid');
  const raw = value as CoverDesign;
  if (raw.version !== 1 || !['front', 'wrap'].includes(raw.mode) || !/^#[0-9a-f]{6}$/i.test(raw.background) || !Number.isFinite(raw.safeMm) || raw.safeMm < 0 || raw.safeMm > 100 || !raw.spine || raw.spine.mode !== 'manual' || !Number.isFinite(raw.spine.widthMm) || raw.spine.widthMm < 0 || raw.spine.widthMm > 100 || typeof raw.spine.source !== 'string' || raw.spine.source.length > 500 || typeof raw.spine.needsReview !== 'boolean' || (raw.spine.confirmedBySupplier !== undefined && typeof raw.spine.confirmedBySupplier !== 'boolean') || (raw.spine.boundPagePlanFingerprint !== undefined && (typeof raw.spine.boundPagePlanFingerprint !== 'string' || raw.spine.boundPagePlanFingerprint.length > 128)) || !Array.isArray(raw.layers) || raw.layers.length > 300) throw new Error('book-cover-design-invalid');
  const ids = new Set<string>();
  for (const layer of raw.layers) {
    if (!layer || typeof layer !== 'object') throw new Error('book-cover-layer-invalid');
    const invalidBase = typeof layer.id !== 'string' || !layer.id || ids.has(layer.id) || layer.id.length > 160 || typeof layer.name !== 'string' || layer.name.length > 160 || !['shape', 'text', 'image'].includes(layer.kind) || !['back', 'spine', 'front'].includes(layer.panel) || typeof layer.visible !== 'boolean' || typeof layer.locked !== 'boolean' || (layer.aspectLocked !== undefined && typeof layer.aspectLocked !== 'boolean') || ![layer.xMm, layer.yMm, layer.widthMm, layer.heightMm, layer.rotation, layer.opacity].every(Number.isFinite) || layer.widthMm <= 0 || layer.heightMm <= 0 || layer.widthMm > 1000 || layer.heightMm > 1000 || Math.abs(layer.xMm) > 2000 || Math.abs(layer.yMm) > 2000 || Math.abs(layer.rotation) > 3600 || layer.opacity < 0 || layer.opacity > 1 || (layer.fill !== undefined && !/^#[0-9a-f]{6}$/i.test(layer.fill)) || (layer.stroke !== undefined && layer.stroke !== '' && !/^#[0-9a-f]{6}$/i.test(layer.stroke)) || (layer.strokeWidthMm !== undefined && (!Number.isFinite(layer.strokeWidthMm) || layer.strokeWidthMm < 0 || layer.strokeWidthMm > 50)) || (layer.borderRadiusMm !== undefined && (!Number.isFinite(layer.borderRadiusMm) || layer.borderRadiusMm < 0 || layer.borderRadiusMm > 200));
    const invalidImage = layer.kind === 'image' && (typeof layer.imageAssetId !== 'string' || !layer.imageAssetId || (layer.fit !== undefined && !['contain', 'cover'].includes(layer.fit)) || (layer.focalX !== undefined && (!Number.isFinite(layer.focalX) || layer.focalX < 0 || layer.focalX > 1)) || (layer.focalY !== undefined && (!Number.isFinite(layer.focalY) || layer.focalY < 0 || layer.focalY > 1)));
    const invalidText = layer.kind === 'text' && (typeof layer.text !== 'string' || layer.text.length > 20_000 || (layer.binding !== undefined && !['title', 'subtitle', 'author', 'free'].includes(layer.binding)) || (layer.fontSizePt !== undefined && (!Number.isFinite(layer.fontSizePt) || layer.fontSizePt < 4 || layer.fontSizePt > 300)) || (layer.fontWeight !== undefined && ![400, 500, 600, 700].includes(layer.fontWeight)) || (layer.align !== undefined && !['left', 'center', 'right'].includes(layer.align)) || (layer.lineHeight !== undefined && (!Number.isFinite(layer.lineHeight) || layer.lineHeight < 0.7 || layer.lineHeight > 4)) || (layer.letterSpacingEm !== undefined && (!Number.isFinite(layer.letterSpacingEm) || layer.letterSpacingEm < -0.2 || layer.letterSpacingEm > 2)));
    if (invalidBase || invalidImage || invalidText) throw new Error('book-cover-layer-invalid');
    ids.add(layer.id);
  }
  const bleed = raw.bleed;
  if (bleed && ![bleed.leftMm,bleed.rightMm,bleed.topMm,bleed.bottomMm].every((item) => Number.isFinite(item) && item >= 0 && item <= 100)) throw new Error('book-cover-bleed-invalid');
  return structuredClone(raw);
}
