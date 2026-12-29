import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bold,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  FolderOpen,
  Grid,
  Image as ImageIcon,
  Italic,
  Layers,
  List,
  ListOrdered,
  Monitor,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Presentation,
  Redo2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  StickyNote,
  Table2,
  Trash2,
  Type,
  Underline,
  Undo2,
  Upload,
  Wallpaper,
  X,
} from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';
import { FONT_FAMILIES, FONT_LIBRARY_CHANGE_EVENT, listImportedFontFamilies } from '../../utils/fontLibrary';
import { SapiraSelect } from '../books/SapiraSelect';
import { publishDeskMenuCapabilities, subscribeDeskMenuCommand } from '../deskMenuBridge';
import {
  OFFICIAL_PRESENTATION_TEMPLATES,
  PRESENTATION_THEMES,
  addChartElement,
  addImageElement,
  addShapeElement,
  addSlide,
  addTableElement,
  addTextElement,
  alignElementOnSlide,
  applyBackgroundToAllSlides,
  applySlideLayout,
  createPresentationFromTemplate,
  deleteSlide,
  deleteSlideElement,
  duplicateSlide,
  duplicateSlideElement,
  getDeckCanvasDimensions,
  moveElementLayer,
  registerDeckAsset,
  reorderSlides,
  resolveSlideBackgroundCss,
  setImageElementAsSlideBackground,
  setSlideBackgroundImageAsset,
  updateDeckMeta,
  updateSlide,
  updateSlideElement,
  type OfficialTemplateId,
  type PresentationAspectRatio,
  type PresentationAsset,
  type PresentationDeck,
  type PresentationDeckSummary,
  type PresentationSlide,
  type PresentationThemeId,
  type SlideElement,
  type SlideElementAlignment,
  type SlideImageFit,
  type SlideLayoutKind,
  type SlideListStyle,
  type SlideStrokeStyle,
  type SlideTransitionKind,
} from './presentationModel';
import { CHART_ITEMS, ChartSvg, SHAPE_ITEMS, ShapeSvg } from './PresentationVisuals';
import {
  deletePresentationDeck,
  duplicatePresentationDeck,
  exportDeckAsSpdeckJson,
  listPresentationDecks,
  loadPresentationDeck,
  parseSpdeckJson,
  savePresentationDeck,
} from './presentationStore';
import { exportPresentationToPdf } from './presentationPdfExport';
import { exportPresentationToPptx } from './presentationPptxExport';
import './presentations.css';

interface PresentationStudioProps {
  language: SapiraLanguage;
  onOpenPptxPicker: () => void;
}

const LAYOUT_LIST: SlideLayoutKind[] = [
  'title',
  'section',
  'title-body',
  'two-column',
  'media-left',
  'media-right',
  'metrics-3',
  'quote',
  'blank',
];
const THEME_IDS = Object.keys(PRESENTATION_THEMES) as PresentationThemeId[];

function layoutLabel(layout: SlideLayoutKind, lang: SapiraLanguage): string {
  switch (layout) {
    case 'title': return tr(lang, { ro: 'Titlu', it: 'Titolo', en: 'Title slide' });
    case 'section': return tr(lang, { ro: 'Secțiune', it: 'Sezione', en: 'Section' });
    case 'title-body': return tr(lang, { ro: 'Titlu + Conținut', it: 'Titolo e contenuto', en: 'Title & Content' });
    case 'two-column': return tr(lang, { ro: 'Două coloane', it: 'Due colonne', en: 'Two columns' });
    case 'media-left': return tr(lang, { ro: 'Media stânga', it: 'Media a sinistra', en: 'Media left' });
    case 'media-right': return tr(lang, { ro: 'Media dreapta', it: 'Media a destra', en: 'Media right' });
    case 'metrics-3': return tr(lang, { ro: '3 Indicatori', it: '3 Metriche', en: '3 Metrics' });
    case 'quote': return tr(lang, { ro: 'Citat', it: 'Citazione', en: 'Quote' });
    case 'blank': return tr(lang, { ro: 'Gol', it: 'Vuoto', en: 'Blank' });
  }
}

function themeLabel(themeId: PresentationThemeId, lang: SapiraLanguage): string {
  const t = PRESENTATION_THEMES[themeId];
  return tr(lang, { ro: t.nameRo, it: t.nameIt, en: t.nameEn });
}

function placeholderForRole(role: string, lang: SapiraLanguage): string {
  switch (role) {
    case 'title': return tr(lang, { ro: 'Titlu slide…', it: 'Titolo slide…', en: 'Slide title…' });
    case 'subtitle': return tr(lang, { ro: 'Subtitlu sau autor…', it: 'Sottotitolo o autore…', en: 'Subtitle or author…' });
    case 'quote': return tr(lang, { ro: '„Scrie un citat memorabil…”', it: '«Scrivi una citazione…»', en: '“Write a memorable quote…”' });
    case 'caption': return tr(lang, { ro: '— Autor / Sursă', it: '— Autore / Fonte', en: '— Author / Source' });
    default: return tr(lang, { ro: 'Dublu-click pentru a scrie…', it: 'Doppio clic per scrivere…', en: 'Double-click to type…' });
  }
}

async function readLocalImageAsAsset(file: File): Promise<Omit<PresentationAsset, 'id'>> {
  const buf = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('image-read-failed'));
    reader.readAsDataURL(file);
  });
  const dims = await new Promise<{ w: number; h: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 600 });
    img.onerror = () => resolve({ w: 800, h: 600 });
    img.src = dataUrl;
  });
  return {
    name: file.name,
    mime: file.type || 'image/png',
    dataUrl,
    sha256,
    widthPx: dims.w,
    heightPx: dims.h,
  };
}

/** Tiny SVG wireframe icon representing each slide layout */
function LayoutWireframe({ layout }: { layout: SlideLayoutKind }) {
  return (
    <svg viewBox="0 0 48 30" className="sp-pres-layout-svg" aria-hidden="true">
      <rect x="1" y="1" width="46" height="28" rx="2.5" fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1" />
      {layout === 'title' && (
        <>
          <rect x="6" y="10" width="8" height="1.5" fill="var(--sp-accent)" />
          <rect x="6" y="13.5" width="32" height="3.5" rx="0.8" fill="currentColor" fillOpacity="0.72" />
          <rect x="6" y="19" width="22" height="2" rx="0.6" fill="currentColor" fillOpacity="0.35" />
        </>
      )}
      {layout === 'section' && (
        <>
          <rect x="20" y="10" width="8" height="1.5" fill="var(--sp-accent)" />
          <rect x="10" y="13.5" width="28" height="3.5" rx="0.8" fill="currentColor" fillOpacity="0.72" />
          <rect x="15" y="19" width="18" height="2" rx="0.6" fill="currentColor" fillOpacity="0.35" />
        </>
      )}
      {layout === 'title-body' && (
        <>
          <rect x="5" y="4.5" width="24" height="3" rx="0.8" fill="currentColor" fillOpacity="0.72" />
          <rect x="5" y="10.5" width="38" height="2" rx="0.6" fill="currentColor" fillOpacity="0.3" />
          <rect x="5" y="14.5" width="34" height="2" rx="0.6" fill="currentColor" fillOpacity="0.3" />
          <rect x="5" y="18.5" width="30" height="2" rx="0.6" fill="currentColor" fillOpacity="0.3" />
        </>
      )}
      {layout === 'two-column' && (
        <>
          <rect x="5" y="4.5" width="24" height="3" rx="0.8" fill="currentColor" fillOpacity="0.72" />
          <rect x="5" y="10" width="17.5" height="15" rx="1.2" fill="currentColor" fillOpacity="0.16" />
          <rect x="25.5" y="10" width="17.5" height="15" rx="1.2" fill="currentColor" fillOpacity="0.16" />
        </>
      )}
      {layout === 'media-left' && (
        <>
          <rect x="4.5" y="4.5" width="18.5" height="21" rx="1.5" fill="var(--sp-accent)" fillOpacity="0.22" stroke="var(--sp-accent)" strokeWidth="0.7" />
          <rect x="26" y="7" width="16" height="3" rx="0.8" fill="currentColor" fillOpacity="0.72" />
          <rect x="26" y="12.5" width="16" height="2" rx="0.6" fill="currentColor" fillOpacity="0.3" />
          <rect x="26" y="16.5" width="13" height="2" rx="0.6" fill="currentColor" fillOpacity="0.3" />
        </>
      )}
      {layout === 'media-right' && (
        <>
          <rect x="5" y="7" width="16" height="3" rx="0.8" fill="currentColor" fillOpacity="0.72" />
          <rect x="5" y="12.5" width="16" height="2" rx="0.6" fill="currentColor" fillOpacity="0.3" />
          <rect x="5" y="16.5" width="13" height="2" rx="0.6" fill="currentColor" fillOpacity="0.3" />
          <rect x="25" y="4.5" width="18.5" height="21" rx="1.5" fill="var(--sp-accent)" fillOpacity="0.22" stroke="var(--sp-accent)" strokeWidth="0.7" />
        </>
      )}
      {layout === 'metrics-3' && (
        <>
          <rect x="5" y="4.5" width="20" height="2.8" rx="0.8" fill="currentColor" fillOpacity="0.72" />
          <rect x="5" y="10" width="11" height="15" rx="1.5" fill="currentColor" fillOpacity="0.16" />
          <rect x="18.5" y="10" width="11" height="15" rx="1.5" fill="currentColor" fillOpacity="0.16" />
          <rect x="32" y="10" width="11" height="15" rx="1.5" fill="currentColor" fillOpacity="0.16" />
        </>
      )}
      {layout === 'quote' && (
        <>
          <rect x="7" y="9" width="1.6" height="12" fill="var(--sp-accent)" />
          <rect x="11" y="10" width="28" height="2.4" rx="0.6" fill="currentColor" fillOpacity="0.68" />
          <rect x="11" y="14.5" width="22" height="2.4" rx="0.6" fill="currentColor" fillOpacity="0.68" />
          <rect x="11" y="19.5" width="12" height="1.6" rx="0.5" fill="currentColor" fillOpacity="0.35" />
        </>
      )}
    </svg>
  );
}

/** Pure static + interactive slide renderer (memoized to avoid re-rendering filmstrip thumbnails during active edits) */
const SlideSurface = memo(function SlideSurface({
  slide,
  themeId,
  aspectRatio,
  widthPx,
  language,
  assets,
  slideNumber,
  totalSlides,
  footerText,
  showSlideNumbers,
  hideFooterOnTitle,
  interactive = false,
  selectedElementId = '',
  editingElementId = '',
  liveDrag,
  onSelectElement,
  onStartEdit,
  onChangeText,
  onChangeTableCell,
  onStopEdit,
  onPointerDownMove,
  onPointerDownResize,
  onQuickDuplicate,
  onQuickDelete,
  onQuickLayer,
  onCanvasBackgroundClick,
}: {
  slide: PresentationSlide;
  themeId: PresentationThemeId;
  aspectRatio: PresentationAspectRatio;
  widthPx: number;
  language: SapiraLanguage;
  assets?: Record<string, PresentationAsset>;
  slideNumber?: number;
  totalSlides?: number;
  footerText?: string;
  showSlideNumbers?: boolean;
  hideFooterOnTitle?: boolean;
  interactive?: boolean;
  selectedElementId?: string;
  editingElementId?: string;
  liveDrag?: {
    elementId: string;
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'w' | 'e';
    xPct: number;
    yPct: number;
    wPct: number;
    hPct: number;
    snappedX: boolean;
    snappedY: boolean;
  } | null;
  onSelectElement?: (id: string) => void;
  onStartEdit?: (id: string) => void;
  onChangeText?: (id: string, text: string) => void;
  onChangeTableCell?: (id: string, r: number, c: number, value: string) => void;
  onStopEdit?: () => void;
  onPointerDownMove?: (el: SlideElement, e: React.PointerEvent) => void;
  onPointerDownResize?: (el: SlideElement, handle: 'nw' | 'ne' | 'sw' | 'se' | 'w' | 'e', e: React.PointerEvent) => void;
  onQuickDuplicate?: (id: string) => void;
  onQuickDelete?: (id: string) => void;
  onQuickLayer?: (id: string, dir: 'forward' | 'backward') => void;
  onCanvasBackgroundClick?: () => void;
}) {
  const theme = PRESENTATION_THEMES[themeId] || PRESENTATION_THEMES['editorial-ivory'];
  const dims = getDeckCanvasDimensions(aspectRatio);
  const scale = widthPx / dims.width;
  const heightPx = Math.round(dims.height * scale);
  const bg = resolveSlideBackgroundCss(slide, themeId);
  const bgImgAsset = slide.backgroundImage ? assets?.[slide.backgroundImage.assetId] : undefined;
  const showFooter = !(hideFooterOnTitle && slide.layout === 'title' && slideNumber === 1);

  const renderCanvaSelection = (el: SlideElement) => (
    <>
      <div
        className="sp-pres-float-bar"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {el.kind === 'text' && (
          <button
            type="button"
            className="sp-pres-float-btn is-edit"
            title={tr(language, { ro: 'Editează textul', it: 'Modifica testo', en: 'Edit text' })}
            onClick={() => onStartEdit?.(el.id)}
          >
            <Type size={11} />{tr(language, { ro: 'Editează', it: 'Modifica', en: 'Edit' })}
          </button>
        )}
        <button type="button" className="sp-pres-float-btn" title={tr(language, { ro: 'Adu în față', it: 'Porta avanti', en: 'Forward' })} onClick={() => onQuickLayer?.(el.id, 'forward')}><ArrowUp size={11} /></button>
        <button type="button" className="sp-pres-float-btn" title={tr(language, { ro: 'Trimite în spate', it: 'Porta indietro', en: 'Backward' })} onClick={() => onQuickLayer?.(el.id, 'backward')}><ArrowDown size={11} /></button>
        <button type="button" className="sp-pres-float-btn" title={tr(language, { ro: 'Duplică', it: 'Duplica', en: 'Duplicate' })} onClick={() => onQuickDuplicate?.(el.id)}><Copy size={11} /></button>
        <button type="button" className="sp-pres-float-btn is-danger" title={tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Delete' })} onClick={() => onQuickDelete?.(el.id)}><Trash2 size={11} /></button>
      </div>
      {(['nw', 'ne', 'sw', 'se', 'w', 'e'] as const).map((h) => (
        <div
          key={h}
          className={`sp-pres-handle is-${h}`}
          onPointerDown={(e) => {
            e.stopPropagation();
            onPointerDownResize?.(el, h, e);
          }}
        />
      ))}
    </>
  );

  return (
    <div
      className="sp-pres-slide-surface"
      style={{
        width: widthPx,
        height: heightPx,
        background: bg,
        color: theme.ink,
        fontFamily: theme.bodyFont,
      }}
      onClick={(e) => {
        if (interactive && e.target === e.currentTarget) {
          onCanvasBackgroundClick?.();
        }
      }}
    >
      {bgImgAsset && slide.backgroundImage && (
        <>
          <img
            src={bgImgAsset.dataUrl}
            alt=""
            draggable={false}
            className="sp-pres-bg-img"
            style={{ objectFit: slide.backgroundImage.fitMode }}
          />
          {Boolean(slide.backgroundImage.overlayOpacity) && (
            <div
              className="sp-pres-bg-scrim"
              style={{
                background: slide.backgroundImage.overlayColor || theme.background,
                opacity: slide.backgroundImage.overlayOpacity,
              }}
            />
          )}
        </>
      )}
      {interactive && liveDrag?.snappedX && <div className="sp-pres-snap-guide is-v" />}
      {interactive && liveDrag?.snappedY && <div className="sp-pres-snap-guide is-h" />}

      {slide.elements.map((el) => {
        const activeDrag = interactive && liveDrag?.elementId === el.id ? liveDrag : null;
        const xPct = activeDrag ? activeDrag.xPct : el.xPct;
        const yPct = activeDrag ? activeDrag.yPct : el.yPct;
        const wPct = activeDrag ? activeDrag.wPct : el.wPct;
        const hPct = activeDrag ? activeDrag.hPct : el.hPct;
        const isSelected = interactive && selectedElementId === el.id;
        const isEditing = interactive && editingElementId === el.id && el.kind === 'text';

        const boxStyle: React.CSSProperties = {
          left: `${xPct}%`,
          top: `${yPct}%`,
          width: `${wPct}%`,
          height: `${hPct}%`,
          opacity: el.opacity ?? 1,
          transform: el.rotationDeg ? `rotate(${el.rotationDeg}deg)` : undefined,
        };

        if (el.kind === 'shape') {
          return (
            <div
              key={el.id}
              className={`sp-pres-el is-shape${isSelected ? ' is-selected' : ''}${interactive ? ' is-interactive' : ''}`}
              style={boxStyle}
              onPointerDown={(e) => {
                if (!interactive || e.button !== 0) return;
                e.stopPropagation();
                onSelectElement?.(el.id);
                onPointerDownMove?.(el, e);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <ShapeSvg
                shape={el.shape}
                fill={el.fill}
                fillTransparent={el.fillTransparent}
                stroke={el.stroke}
                strokeWidth={Math.max(0, (el.strokeWidth || 0) * scale * 1.4)}
                strokeStyle={el.strokeStyle}
                borderRadiusPx={el.borderRadiusPx}
              />
              {isSelected && renderCanvaSelection(el)}
            </div>
          );
        }

        if (el.kind === 'chart') {
          return (
            <div
              key={el.id}
              className={`sp-pres-el is-chart${isSelected ? ' is-selected' : ''}${interactive ? ' is-interactive' : ''}`}
              style={boxStyle}
              onPointerDown={(e) => {
                if (!interactive || e.button !== 0) return;
                e.stopPropagation();
                onSelectElement?.(el.id);
                onPointerDownMove?.(el, e);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <ChartSvg element={el} theme={theme} />
              {isSelected && renderCanvaSelection(el)}
            </div>
          );
        }

        if (el.kind === 'image') {
          const asset = assets?.[el.assetId];
          const radPx = Math.round((el.borderRadiusPx || 0) * scale * 2);
          const imgBorder = el.borderWidth && el.borderWidth > 0
            ? `${Math.max(1, el.borderWidth * scale * 1.5)}px ${el.borderStyle || 'solid'} ${el.borderColor || theme.accent}`
            : undefined;
          return (
            <div
              key={el.id}
              className={`sp-pres-el is-image${isSelected ? ' is-selected' : ''}${interactive ? ' is-interactive' : ''}`}
              style={{ ...boxStyle, borderRadius: `${radPx}px`, border: imgBorder }}
              onPointerDown={(e) => {
                if (!interactive || e.button !== 0) return;
                e.stopPropagation();
                onSelectElement?.(el.id);
                onPointerDownMove?.(el, e);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {asset ? (
                <img
                  src={asset.dataUrl}
                  alt={el.alt || asset.name}
                  draggable={false}
                  style={{ width: '100%', height: '100%', objectFit: el.fitMode, borderRadius: `${radPx}px`, display: 'block' }}
                />
              ) : (
                <div className="sp-pres-missing-img"><ImageIcon size={Math.max(12, Math.round(28 * scale))} /></div>
              )}
              {isSelected && renderCanvaSelection(el)}
            </div>
          );
        }

        if (el.kind === 'table') {
          const fontPx = Math.max(4, el.fontSizePt * 1.95 * scale);
          return (
            <div
              key={el.id}
              className={`sp-pres-el is-table${isSelected ? ' is-selected' : ''}${interactive ? ' is-interactive' : ''}`}
              style={{ ...boxStyle, fontSize: `${fontPx}px` }}
              onPointerDown={(e) => {
                if (!interactive || e.button !== 0) return;
                if ((e.target as HTMLElement).tagName === 'INPUT') return;
                e.stopPropagation();
                onSelectElement?.(el.id);
                onPointerDownMove?.(el, e);
              }}
              onClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                onSelectElement?.(el.id);
              }}
            >
              <table className="sp-pres-slide-table" style={{ borderColor: theme.muted }}>
                <tbody>
                  {el.rows.map((row, ri) => (
                    <tr
                      key={ri}
                      style={el.headerRow && ri === 0 ? { background: theme.accent, color: '#ffffff', fontWeight: 700 } : { background: ri % 2 === 1 ? theme.surface : 'transparent' }}
                    >
                      {row.map((cell, ci) => (
                        <td key={ci} style={{ borderColor: `${theme.muted}44` }}>
                          {interactive && isSelected ? (
                            <input
                              value={cell}
                              style={{ color: el.headerRow && ri === 0 ? '#ffffff' : theme.ink, fontSize: `${fontPx}px`, fontWeight: el.headerRow && ri === 0 ? 700 : 400 }}
                              onChange={(e) => onChangeTableCell?.(el.id, ri, ci, e.target.value)}
                            />
                          ) : (
                            <span>{cell}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {isSelected && renderCanvaSelection(el)}
            </div>
          );
        }

        // Text element (supports plain text, bullet list, and numbered list!)
        const fontPx = Math.max(4, el.fontSizePt * 1.95 * scale);
        const isDisplay = el.role === 'title' || el.role === 'quote';
        const textColor = el.color || (el.role === 'subtitle' || el.role === 'caption' ? theme.muted : theme.ink);
        const fontFamily = el.fontFamily || (isDisplay ? theme.displayFont : theme.bodyFont);
        const lineHeight = el.lineHeight ?? (isDisplay ? 1.15 : 1.42);
        const letterSpacing = el.letterSpacingEm ? `${el.letterSpacingEm}em` : undefined;
        const showPlaceholder = interactive && !el.text.trim() && !isEditing;
        const listStyle = el.listStyle || 'none';
        const lines = el.text ? el.text.split('\n') : [];

        const txtBorder = el.borderWidth && el.borderWidth > 0
          ? `${Math.max(1, el.borderWidth * scale * 1.5)}px ${el.borderStyle || 'solid'} ${el.borderColor || theme.accent}`
          : undefined;

        return (
          <div
            key={el.id}
            className={`sp-pres-el is-text${isSelected ? ' is-selected' : ''}${isEditing ? ' is-editing' : ''}${interactive ? ' is-interactive' : ''}`}
            style={{
              ...boxStyle,
              color: textColor,
              fontFamily,
              fontSize: `${fontPx}px`,
              fontWeight: el.fontWeight,
              fontStyle: el.italic ? 'italic' : 'normal',
              textDecoration: el.underline ? 'underline' : 'none',
              textAlign: el.align,
              lineHeight,
              letterSpacing,
              border: txtBorder,
              borderRadius: txtBorder ? `${Math.max(3, Math.round(6 * scale))}px` : undefined,
            }}
            onPointerDown={(e) => {
              if (!interactive || e.button !== 0 || isEditing) return;
              e.stopPropagation();
              onSelectElement?.(el.id);
              onPointerDownMove?.(el, e);
            }}
            onDoubleClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              onSelectElement?.(el.id);
              onStartEdit?.(el.id);
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {isEditing ? (
              <textarea
                autoFocus
                className="sp-pres-inline-textarea"
                value={el.text}
                placeholder={placeholderForRole(el.role, language)}
                style={{
                  color: textColor,
                  fontFamily,
                  fontSize: `${fontPx}px`,
                  fontWeight: el.fontWeight,
                  fontStyle: el.italic ? 'italic' : 'normal',
                  textDecoration: el.underline ? 'underline' : 'none',
                  textAlign: el.align,
                  lineHeight,
                  letterSpacing,
                }}
                onChange={(e) => onChangeText?.(el.id, e.target.value)}
                onBlur={() => onStopEdit?.()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    onStopEdit?.();
                  }
                }}
              />
            ) : !el.text.trim() ? (
              <div className={`sp-pres-text-view${showPlaceholder ? ' is-placeholder' : ''}`}>
                {showPlaceholder ? placeholderForRole(el.role, language) : ''}
              </div>
            ) : listStyle === 'none' ? (
              <div className="sp-pres-text-view">{el.text}</div>
            ) : (
              <div className="sp-pres-text-view sp-pres-list-view">
                {lines.map((line, li) => (
                  <div key={li} className="sp-pres-list-item">
                    <span className="sp-pres-list-marker" style={{ color: theme.accent }}>
                      {listStyle === 'bullet' ? '•' : `${li + 1}.`}
                    </span>
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            )}
            {isSelected && !isEditing && renderCanvaSelection(el)}
          </div>
        );
      })}
      {showFooter && (footerText || (showSlideNumbers && slideNumber && totalSlides)) && (
        <div
          className="sp-pres-slide-footer"
          style={{
            color: theme.muted,
            fontSize: `${Math.max(5, Math.round(20 * scale))}px`,
            padding: `0 ${Math.max(6, Math.round(64 * scale))}px ${Math.max(4, Math.round(26 * scale))}px`,
          }}
        >
          <span>{footerText || ''}</span>
          <span>{showSlideNumbers && slideNumber && totalSlides ? `${slideNumber} / ${totalSlides}` : ''}</span>
        </div>
      )}
    </div>
  );
});

const PRES_UI_PREFS_KEY = 'sapira.presentations.ui.v1';
function loadPresUiPrefs(): { left: boolean; right: boolean; leftTab: LeftPanelTab } {
  try {
    const raw = window.localStorage.getItem(PRES_UI_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{ left: boolean; right: boolean; leftTab: LeftPanelTab }>;
      return {
        left: Boolean(parsed.left),
        right: Boolean(parsed.right),
        leftTab: parsed.leftTab === 'elements' ? 'elements' : 'slides',
      };
    }
  } catch { /* ignore storage errors */ }
  return { left: false, right: false, leftTab: 'slides' };
}

type InspectorTab = 'element' | 'slide' | 'theme';
type LeftPanelTab = 'slides' | 'elements';
type ElementFilterKind = 'all' | 'text' | 'image' | 'shape' | 'table' | 'chart';
type ToolbarPopover = null | 'text' | 'shape' | 'chart' | 'export' | 'add-slide' | 'more';

export function PresentationStudio({ language, onOpenPptxPicker }: PresentationStudioProps) {
  const [summaries, setSummaries] = useState<PresentationDeckSummary[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [deck, setDeck] = useState<PresentationDeck | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [statusMessage, setStatusMessage] = useState('');

  // Available fonts from Sapira Font Library
  const [importedFonts, setImportedFonts] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    const sync = () => {
      void listImportedFontFamilies()
        .then((rows) => {
          if (active) setImportedFonts(Array.from(new Set(rows.map((r) => r.family))));
        })
        .catch(() => {});
    };
    sync();
    window.addEventListener(FONT_LIBRARY_CHANGE_EVENT, sync);
    return () => {
      active = false;
      window.removeEventListener(FONT_LIBRARY_CHANGE_EVENT, sync);
    };
  }, []);

  const fontOptions = useMemo(() => {
    const base = [
      { value: '', label: tr(language, { ro: 'Font temă', it: 'Font tema', en: 'Theme font' }) },
      ...FONT_FAMILIES.map((f) => ({ value: f.stack, label: f.family, style: { fontFamily: f.stack } })),
      ...importedFonts.map((name) => ({ value: `"${name}", sans-serif`, label: `${name} ★`, style: { fontFamily: `"${name}", sans-serif` } })),
    ];
    return base;
  }, [language, importedFonts]);

  // New deck modal
  const [newOpen, setNewOpen] = useState(false);
  const [newTemplateId, setNewTemplateId] = useState<OfficialTemplateId>('blank');
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newAspect, setNewAspect] = useState<PresentationAspectRatio>('16:9');
  const [newTheme, setNewTheme] = useState<PresentationThemeId>('editorial-ivory');
  const [exporting, setExporting] = useState<'' | 'pdf' | 'pptx'>('');

  // Editor state (UI preferences persisted locally in localStorage, never in deck document)
  const initialUiPrefs = useMemo(() => loadPresUiPrefs(), []);
  const [activeSlideId, setActiveSlideId] = useState('');
  const [selectedElId, setSelectedElId] = useState('');
  const [editingElId, setEditingElId] = useState('');
  const [leftTab, setLeftTab] = useState<LeftPanelTab>(initialUiPrefs.leftTab);
  const [elFilter, setElFilter] = useState<ElementFilterKind>('all');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('slide');
  const [openPopover, setOpenPopover] = useState<ToolbarPopover>(null);
  const [collapsed, setCollapsed] = useState({ left: initialUiPrefs.left, right: initialUiPrefs.right });
  const [notesOpen, setNotesOpen] = useState(false);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [dragSlideId, setDragSlideId] = useState('');
  const [undoStack, setUndoStack] = useState<PresentationDeck[]>([]);
  const [redoStack, setRedoStack] = useState<PresentationDeck[]>([]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PRES_UI_PREFS_KEY,
        JSON.stringify({ left: collapsed.left, right: collapsed.right, leftTab }),
      );
    } catch { /* ignore storage errors */ }
  }, [collapsed.left, collapsed.right, leftTab]);

  // Slideshow & Presenter Console mode
  const [presentIndex, setPresentIndex] = useState<number | null>(null);
  const [presenterConsole, setPresenterConsole] = useState(false);
  const [presentGridOpen, setPresentGridOpen] = useState(false);
  const [presentBlackout, setPresentBlackout] = useState<'none' | 'black' | 'white'>('none');
  const [timerSec, setTimerSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (presentIndex === null) {
      setTimerRunning(false);
      setPresentGridOpen(false);
      setPresentBlackout('none');
      return;
    }
    if (!timerRunning) return;
    const id = window.setInterval(() => setTimerSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [presentIndex, timerRunning]);

  // Live element drag / resize
  const [liveDrag, setLiveDrag] = useState<{
    elementId: string;
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'w' | 'e';
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    xPct: number;
    yPct: number;
    wPct: number;
    hPct: number;
    snappedX: boolean;
    snappedY: boolean;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const replaceImageElIdRef = useRef<string>('');
  const pickImageForBgRef = useRef<boolean>(false);
  const canvasViewportRef = useRef<HTMLDivElement | null>(null);
  const activeThumbRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ w: 800, h: 520 });

  // Keep active slide thumbnail scrolled into view when navigating via prev/next or adding slides
  useEffect(() => {
    if (leftTab !== 'slides' || collapsed.left) return;
    activeThumbRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeSlideId, leftTab, collapsed.left]);

  const refreshLibrary = useCallback(async () => {
    setLoadingLibrary(true);
    try {
      const list = await listPresentationDecks();
      setSummaries(list);
    } catch {
      setSummaries([]);
    } finally {
      setLoadingLibrary(false);
    }
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  // Measure drawable canvas viewport accurately for Fit mode
  useEffect(() => {
    const el = canvasViewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = (w: number, h: number) => {
      const nw = Math.floor(w);
      const nh = Math.floor(h);
      if (nw > 60 && nh > 60) {
        setViewportSize((prev) => (Math.abs(prev.w - nw) >= 2 || Math.abs(prev.h - nh) >= 2 ? { w: nw, h: nh } : prev));
      }
    };
    measure(el.clientWidth, el.clientHeight);
    const obs = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) measure(r.width, r.height);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [deck?.id, collapsed.left, collapsed.right, notesOpen, selectedElId]);

  // Persist active deck on changes (debounced local-first save)
  const saveTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
  }, []);
  const persistDeck = useCallback((next: PresentationDeck) => {
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void savePresentationDeck(next)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'));
    }, 260);
  }, []);

  const commit = useCallback(
    (next: PresentationDeck) => {
      if (deck) {
        setUndoStack((prev) => [...prev.slice(-29), deck]);
        setRedoStack([]);
      }
      setDeck(next);
      persistDeck(next);
    },
    [deck, persistDeck],
  );

  const undo = useCallback(() => {
    if (!undoStack.length || !deck) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-29), deck]);
    setDeck(prev);
    persistDeck(prev);
  }, [undoStack, deck, persistDeck]);

  const redo = useCallback(() => {
    if (!redoStack.length || !deck) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-29), deck]);
    setDeck(next);
    persistDeck(next);
  }, [redoStack, deck, persistDeck]);

  const activeSlideIndex = useMemo(() => {
    if (!deck) return -1;
    const idx = deck.slides.findIndex((s) => s.id === activeSlideId);
    return idx >= 0 ? idx : 0;
  }, [deck, activeSlideId]);

  const activeSlide = deck && activeSlideIndex >= 0 ? deck.slides[activeSlideIndex] : null;
  const selectedElement = useMemo(
    () => activeSlide?.elements.find((e) => e.id === selectedElId) || null,
    [activeSlide, selectedElId],
  );

  const canvasDims = deck ? getDeckCanvasDimensions(deck.aspectRatio) : { width: 1920, height: 1080 };
  const fitWidthPx = useMemo(() => {
    const availW = Math.max(240, viewportSize.w - 48);
    const availH = Math.max(160, viewportSize.h - 40);
    const scale = Math.min(availW / canvasDims.width, availH / canvasDims.height);
    return Math.max(240, Math.floor(canvasDims.width * scale));
  }, [viewportSize.w, viewportSize.h, canvasDims.width, canvasDims.height]);

  const slideWidthPx = zoomMode === 'fit' ? fitWidthPx : Math.round(960 * (zoomMode / 100));
  const effectiveZoomPct = Math.round((slideWidthPx / 960) * 100);

  // Global drag / resize pointer handlers
  useEffect(() => {
    if (!liveDrag || !deck || !activeSlide) return;
    const slideH = Math.round((canvasDims.height / canvasDims.width) * slideWidthPx);
    const onMove = (e: PointerEvent) => {
      const dxPct = ((e.clientX - liveDrag.startClientX) / Math.max(100, slideWidthPx)) * 100;
      const dyPct = ((e.clientY - liveDrag.startClientY) / Math.max(100, slideH)) * 100;
      if (liveDrag.mode === 'move') {
        let nx = Math.round((liveDrag.origX + dxPct) * 2) / 2;
        let ny = Math.round((liveDrag.origY + dyPct) * 2) / 2;
        const centerX = nx + liveDrag.origW / 2;
        const centerY = ny + liveDrag.origH / 2;
        const snappedX = Math.abs(centerX - 50) <= 1.2;
        const snappedY = Math.abs(centerY - 50) <= 1.2;
        if (snappedX) nx = Math.round((50 - liveDrag.origW / 2) * 2) / 2;
        if (snappedY) ny = Math.round((50 - liveDrag.origH / 2) * 2) / 2;
        nx = Math.max(-10, Math.min(96, nx));
        ny = Math.max(-10, Math.min(96, ny));
        setLiveDrag((prev) => (prev ? { ...prev, xPct: nx, yPct: ny, snappedX, snappedY } : null));
      } else {
        const m = liveDrag.mode;
        let nx = liveDrag.origX;
        let ny = liveDrag.origY;
        let nw = liveDrag.origW;
        let nh = liveDrag.origH;
        const roundHalf = (v: number) => Math.round(v * 2) / 2;
        if (m === 'e' || m === 'ne' || m === 'se') {
          nw = Math.max(4, Math.min(100 - nx, roundHalf(liveDrag.origW + dxPct)));
        }
        if (m === 'w' || m === 'nw' || m === 'sw') {
          const right = liveDrag.origX + liveDrag.origW;
          nx = Math.max(-10, Math.min(right - 4, roundHalf(liveDrag.origX + dxPct)));
          nw = roundHalf(right - nx);
        }
        if (m === 'se' || m === 'sw') {
          nh = Math.max(2, Math.min(100 - ny, roundHalf(liveDrag.origH + dyPct)));
        }
        if (m === 'nw' || m === 'ne') {
          const bottom = liveDrag.origY + liveDrag.origH;
          ny = Math.max(-10, Math.min(bottom - 2, roundHalf(liveDrag.origY + dyPct)));
          nh = roundHalf(bottom - ny);
        }
        setLiveDrag((prev) => (prev ? { ...prev, xPct: nx, yPct: ny, wPct: nw, hPct: nh } : null));
      }
    };
    const onUp = () => {
      const d = liveDrag;
      setLiveDrag(null);
      if (d.xPct !== d.origX || d.yPct !== d.origY || d.wPct !== d.origW || d.hPct !== d.origH) {
        commit(updateSlideElement(deck, activeSlide.id, d.elementId, {
          xPct: d.xPct,
          yPct: d.yPct,
          wPct: d.wPct,
          hPct: d.hPct,
        }));
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [liveDrag, deck, activeSlide, slideWidthPx, canvasDims.width, canvasDims.height, commit]);

  // Keyboard shortcuts
  const visibleSlidesForShow = useMemo(
    () => (deck ? deck.slides.filter((s) => !s.hidden) : []),
    [deck],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (presentIndex !== null) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (presentGridOpen) setPresentGridOpen(false);
          else if (presentBlackout !== 'none') setPresentBlackout('none');
          else setPresentIndex(null);
        } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
          e.preventDefault();
          setPresentBlackout('none');
          setPresentIndex((i) => (i !== null && i + 1 < visibleSlidesForShow.length ? i + 1 : i));
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          setPresentBlackout('none');
          setPresentIndex((i) => (i !== null && i > 0 ? i - 1 : i));
        } else if (e.key.toLowerCase() === 'p') {
          e.preventDefault();
          setPresenterConsole((v) => !v);
        } else if (e.key.toLowerCase() === 'g') {
          e.preventDefault();
          setPresentGridOpen((v) => !v);
        } else if (e.key.toLowerCase() === 'b') {
          e.preventDefault();
          setPresentBlackout((v) => (v === 'black' ? 'none' : 'black'));
        } else if (e.key.toLowerCase() === 'w') {
          e.preventDefault();
          setPresentBlackout((v) => (v === 'white' ? 'none' : 'white'));
        }
        return;
      }
      if (!deck || !activeSlide) return;
      const t = e.target as HTMLElement | null;
      const isTyping = t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable);
      if (e.key === 'Escape') {
        setOpenPopover(null);
        setEditingElId('');
        if (!isTyping) setSelectedElId('');
        return;
      }
      if (isTyping) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        // On macOS Electron the native Edit menu owns Cmd+Z / Shift+Cmd+Z to avoid double execution
        if (window.sapira?.platform === 'darwin' && window.sapira?.onDeskMenuCommand) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (selectedElement && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        commit(deleteSlideElement(deck, activeSlide.id, selectedElement.id));
        setSelectedElId('');
        setInspectorTab('slide');
        return;
      }
      if (selectedElement && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, {
          xPct: selectedElement.xPct + dx,
          yPct: selectedElement.yPct + dy,
        }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presentIndex, visibleSlidesForShow.length, deck, activeSlide, selectedElement, undo, redo, commit]);

  const handleOpenDeck = async (id: string) => {
    try {
      const loaded = await loadPresentationDeck(id);
      setDeck(loaded);
      setActiveSlideId(loaded.slides[0]?.id || '');
      setSelectedElId('');
      setEditingElId('');
      setInspectorTab('slide');
      setUndoStack([]);
      setRedoStack([]);
      setSaveState('saved');
    } catch {
      setStatusMessage(tr(language, { ro: 'Prezentarea nu a putut fi încărcată.', it: 'Impossibile caricare la presentazione.', en: 'Could not load presentation.' }));
    }
  };

  const handleCreateDeck = async (overrideTemplate?: OfficialTemplateId) => {
    const tplId = overrideTemplate || newTemplateId;
    const tplMeta = OFFICIAL_PRESENTATION_TEMPLATES.find((t) => t.id === tplId);
    const titleToUse = newTitle.trim() || (tplMeta ? tr(language, { ro: tplMeta.nameRo, it: tplMeta.nameIt, en: tplMeta.nameEn }) : '');
    if (!titleToUse) return;
    const created = createPresentationFromTemplate({
      templateId: tplId,
      title: titleToUse,
      author: newAuthor.trim(),
      aspectRatio: newAspect,
      themeId: overrideTemplate && tplMeta ? tplMeta.themeId : newTheme,
      locale: language,
    });
    await savePresentationDeck(created);
    setNewOpen(false);
    setNewTitle('');
    setNewAuthor('');
    setNewTemplateId('blank');
    setDeck(created);
    setActiveSlideId(created.slides[0]?.id || '');
    setSelectedElId('');
    setEditingElId('');
    setInspectorTab('slide');
    setUndoStack([]);
    setRedoStack([]);
    setSaveState('saved');
    void refreshLibrary();
  };

  const triggerDownload = (bytes: Uint8Array, mime: string, ext: string) => {
    if (!deck) return;
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deck.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) || 'presentation'}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (!deck || exporting) return;
    setExporting('pdf');
    setOpenPopover(null);
    try {
      const res = await exportPresentationToPdf(deck);
      triggerDownload(res.bytes, 'application/pdf', 'pdf');
    } catch {
      setStatusMessage(tr(language, { ro: 'Exportul PDF a eșuat.', it: 'Esportazione PDF non riuscita.', en: 'PDF export failed.' }));
    } finally {
      setExporting('');
    }
  };

  const handleExportPptx = () => {
    if (!deck || exporting) return;
    setExporting('pptx');
    setOpenPopover(null);
    try {
      const res = exportPresentationToPptx(deck);
      triggerDownload(res.bytes, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'pptx');
    } catch {
      setStatusMessage(tr(language, { ro: 'Exportul PPTX a eșuat.', it: 'Esportazione PPTX non riuscita.', en: 'PPTX export failed.' }));
    } finally {
      setExporting('');
    }
  };

  const handleExportSpdeck = () => {
    if (!deck) return;
    const json = exportDeckAsSpdeckJson(deck);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deck.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) || 'presentation'}.spdeck`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSpdeck = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseSpdeckJson(text);
      await savePresentationDeck(imported);
      await refreshLibrary();
      setDeck(imported);
      setActiveSlideId(imported.slides[0]?.id || '');
      setSelectedElId('');
      setStatusMessage('');
    } catch {
      setStatusMessage(tr(language, { ro: 'Fișierul .spdeck este invalid sau corupt.', it: 'File .spdeck non valido.', en: 'Invalid or corrupted .spdeck file.' }));
    }
  };

  const handlePickImageFile = async (file: File) => {
    if (!deck || !activeSlide) return;
    try {
      const assetData = await readLocalImageAsAsset(file);
      const forBg = pickImageForBgRef.current;
      pickImageForBgRef.current = false;
      const replaceId = replaceImageElIdRef.current;
      replaceImageElIdRef.current = '';
      if (forBg) {
        commit(setSlideBackgroundImageAsset(deck, activeSlide.id, assetData, 0.25));
        setInspectorTab('slide');
      } else if (replaceId) {
        const reg = registerDeckAsset(deck, assetData);
        commit(updateSlideElement(reg.deck, activeSlide.id, replaceId, { assetId: reg.asset.id, alt: assetData.name }));
      } else {
        const res = addImageElement(deck, activeSlide.id, assetData);
        if (res.element) {
          commit(res.deck);
          setSelectedElId(res.element.id);
          setInspectorTab('element');
        }
      }
    } catch {
      setStatusMessage(tr(language, { ro: 'Imaginea nu a putut fi importată.', it: 'Impossibile importare l’immagine.', en: 'Could not import image.' }));
    }
  };

  const handleApplyLayout = useCallback((lay: SlideLayoutKind) => {
    if (!deck || !activeSlide || activeSlide.layout === lay) return;
    const hasCustomContent = activeSlide.elements.some(
      (el) => el.kind !== 'text' || (el.kind === 'text' && el.text.trim().length > 0 && el.role !== 'title' && el.role !== 'subtitle'),
    );
    if (hasCustomContent) {
      const ok = window.confirm(
        tr(language, {
          ro: 'Schimbarea layout-ului va înlocui structura curentă a acestui slide (poți reveni cu Undo). Continui?',
          it: 'Cambiare layout sostituirà la struttura attuale della slide (puoi annullare con Undo). Continuare?',
          en: 'Changing the layout will replace the current structure of this slide (you can undo with Undo). Continue?',
        }),
      );
      if (!ok) return;
    }
    commit(applySlideLayout(deck, activeSlide.id, lay));
    setSelectedElId('');
    setEditingElId('');
  }, [deck, activeSlide, language, commit]);

  const handleCloseDeck = async () => {
    if (deck) {
      await savePresentationDeck(deck).catch(() => {});
    }
    setDeck(null);
    setSelectedElId('');
    setEditingElId('');
    void refreshLibrary();
  };

  // Publish Presentation Studio capabilities to the native macOS menu
  useEffect(() => {
    publishDeskMenuCapabilities({
      hasOpenDocument: Boolean(deck),
      isPresenting: presentIndex !== null,
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
      supportsPanels: Boolean(deck),
      leftPanelVisible: !collapsed.left,
      rightPanelVisible: !collapsed.right,
      supportsCanvasZoom: Boolean(deck),
      supportsSave: Boolean(deck),
    });
  }, [deck, presentIndex, undoStack.length, redoStack.length, collapsed.left, collapsed.right]);

  // Execute native macOS menu commands using the exact same handlers as the Atelier toolbar
  useEffect(() => subscribeDeskMenuCommand((cmd) => {
    if (cmd === 'file.new') {
      setNewOpen(true);
      return;
    }
    if (cmd === 'file.import.spdeck') {
      importInputRef.current?.click();
      return;
    }
    if (cmd === 'file.open' && !deck) {
      onOpenPptxPicker();
      return;
    }
    if (!deck || !activeSlide) return;
    if (cmd === 'file.save') {
      void savePresentationDeck(deck).then(() => setSaveState('saved')).catch(() => setSaveState('error'));
    } else if (cmd === 'file.export.pdf') {
      void handleExportPdf();
    } else if (cmd === 'file.export.pptx') {
      handleExportPptx();
    } else if (cmd === 'file.export.spdeck') {
      handleExportSpdeck();
    } else if (cmd === 'edit.undo') {
      undo();
    } else if (cmd === 'edit.redo') {
      redo();
    } else if (cmd === 'view.toggleLeftPanel') {
      setCollapsed((c) => ({ ...c, left: !c.left }));
    } else if (cmd === 'view.toggleRightPanel') {
      setCollapsed((c) => ({ ...c, right: !c.right }));
    } else if (cmd === 'view.zoomIn') {
      setZoomMode(Math.min(200, effectiveZoomPct + 15));
    } else if (cmd === 'view.zoomOut') {
      setZoomMode(Math.max(40, effectiveZoomPct - 15));
    } else if (cmd === 'view.zoomFit') {
      setZoomMode('fit');
    } else if (cmd === 'pres.newSlide') {
      const res = addSlide(deck, 'title-body', activeSlideIndex);
      commit(res.deck);
      setActiveSlideId(res.slide.id);
      setSelectedElId('');
      setEditingElId('');
    } else if (cmd === 'pres.duplicateSlide') {
      const res = duplicateSlide(deck, activeSlide.id);
      if (res.slide) { commit(res.deck); setActiveSlideId(res.slide.id); }
    } else if (cmd === 'pres.deleteSlide' && deck.slides.length > 1) {
      const next = deleteSlide(deck, activeSlide.id);
      commit(next);
      setActiveSlideId(next.slides[Math.max(0, activeSlideIndex - 1)]?.id || '');
    } else if (cmd === 'pres.toggleNotes') {
      setNotesOpen((v) => !v);
    } else if (cmd === 'pres.present' && visibleSlidesForShow.length > 0) {
      const idx = visibleSlidesForShow.findIndex((s) => s.id === activeSlide.id);
      setPresentIndex(Math.max(0, idx));
      setTimerSec(0);
      setTimerRunning(true);
    } else if (cmd === 'pres.insertText') {
      const res = addTextElement(deck, activeSlide.id);
      if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setEditingElId(res.element.id); setInspectorTab('element'); }
    } else if (cmd === 'pres.insertList') {
      const res = addTextElement(deck, activeSlide.id, '', { listStyle: 'bullet' });
      if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setEditingElId(res.element.id); setInspectorTab('element'); }
    } else if (cmd === 'pres.insertImage') {
      pickImageForBgRef.current = false;
      replaceImageElIdRef.current = '';
      imageInputRef.current?.click();
    } else if (cmd === 'pres.insertShape') {
      const res = addShapeElement(deck, activeSlide.id, 'rounded');
      if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
    } else if (cmd === 'pres.insertChart') {
      const res = addChartElement(deck, activeSlide.id, 'bar');
      if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
    } else if (cmd === 'pres.insertTable') {
      const res = addTableElement(deck, activeSlide.id, 3, 3);
      if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
    }
  }));

  // === LIBRARY VIEW ===
  if (!deck) {
    return (
      <section className="sp-pres-shell">
        <input
          ref={importInputRef}
          type="file"
          accept=".spdeck,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportSpdeck(f);
            e.target.value = '';
          }}
        />
        <header className="sp-pres-lib-head">
          <div>
            <h1>{tr(language, { ro: 'Prezentări', it: 'Presentazioni', en: 'Presentations' })}</h1>
            <p>{tr(language, { ro: 'Creează și prezintă slide-uri 100% local, fără cloud.', it: 'Crea e presenta slide 100% in locale.', en: 'Create and present slides 100% locally, offline.' })}</p>
          </div>
          <div className="sp-pres-lib-actions">
            <button type="button" className="sp-btn is-sm" onClick={onOpenPptxPicker}>
              <FolderOpen size={14} />{tr(language, { ro: 'Deschide .pptx', it: 'Apri .pptx', en: 'Open .pptx' })}
            </button>
            <button type="button" className="sp-btn is-sm" onClick={() => importInputRef.current?.click()}>
              <Upload size={14} />{tr(language, { ro: 'Importă .spdeck', it: 'Importa .spdeck', en: 'Import .spdeck' })}
            </button>
            <button type="button" className="sp-btn is-sm is-primary" onClick={() => setNewOpen(true)}>
              <FilePlus2 size={14} />{tr(language, { ro: 'Prezentare nouă', it: 'Nuova presentazione', en: 'New presentation' })}
            </button>
          </div>
        </header>

        {statusMessage && (
          <div className="sp-pres-banner" role="alert">
            <span>{statusMessage}</span>
            <button type="button" className="sp-icon-btn" onClick={() => setStatusMessage('')}><X size={13} /></button>
          </div>
        )}

        <div className="sp-pres-lib-body">
          {/* 3 Official Starter Templates */}
          <section className="sp-pres-tpl-section">
            <div className="sp-pres-tpl-head">
              <h2><Sparkles size={14} />{tr(language, { ro: 'Modele oficiale Sapira', it: 'Modelli ufficiali Sapira', en: 'Official Sapira Templates' })}</h2>
              <small>{tr(language, { ro: 'Click pentru a începe imediat un model editabil local', it: 'Clicca per iniziare subito un modello locale', en: 'Click to start an editable local template immediately' })}</small>
            </div>
            <div className="sp-pres-tpl-grid">
              {OFFICIAL_PRESENTATION_TEMPLATES.map((tpl) => {
                const tSpec = PRESENTATION_THEMES[tpl.themeId];
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className="sp-pres-tpl-card"
                    onClick={() => void handleCreateDeck(tpl.id)}
                  >
                    <div className="sp-pres-tpl-preview" style={{ background: tSpec.background, color: tSpec.ink, borderColor: tSpec.accent }}>
                      <i style={{ background: tSpec.accent }} />
                      <strong style={{ fontFamily: tSpec.displayFont }}>{tr(language, { ro: tpl.nameRo, it: tpl.nameIt, en: tpl.nameEn })}</strong>
                      <span style={{ color: tSpec.muted }}>{tpl.slideCount} {tr(language, { ro: 'slide-uri', it: 'slide', en: 'slides' })} · 16:9</span>
                    </div>
                    <div className="sp-pres-tpl-info">
                      <strong>{tr(language, { ro: tpl.nameRo, it: tpl.nameIt, en: tpl.nameEn })}</strong>
                      <small>{tr(language, { ro: tpl.descRo, it: tpl.descIt, en: tpl.descEn })}</small>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {loadingLibrary ? (
            <p className="sp-pres-muted">{tr(language, { ro: 'Se încarcă prezentările locale…', it: 'Caricamento presentazioni…', en: 'Loading local presentations…' })}</p>
          ) : summaries.length === 0 ? (
            <div className="sp-pres-empty">
              <Presentation size={38} />
              <h2>{tr(language, { ro: 'Nicio prezentare încă.', it: 'Nessuna presentazione.', en: 'No presentations yet.' })}</h2>
              <p>{tr(language, { ro: 'Începe o prezentare nouă 16:9 sau 4:3 cu teme editoriale curate, ori deschide un fișier .pptx existent.', it: 'Crea una nuova presentazione 16:9 o 4:3, oppure apri un file .pptx esistente.', en: 'Start a clean 16:9 or 4:3 presentation with editorial themes, or open an existing .pptx file.' })}</p>
              <div className="sp-pres-empty-actions">
                <button type="button" className="sp-btn is-primary" onClick={() => setNewOpen(true)}>
                  <Plus size={15} />{tr(language, { ro: 'Prezentare nouă', it: 'Nuova presentazione', en: 'New presentation' })}
                </button>
                <button type="button" className="sp-btn" onClick={onOpenPptxPicker}>
                  <FolderOpen size={15} />{tr(language, { ro: 'Deschide .pptx', it: 'Apri .pptx', en: 'Open .pptx' })}
                </button>
              </div>
            </div>
          ) : (
            <div className="sp-pres-deck-grid">
              {summaries.map((s) => (
                <article key={s.id} className="sp-pres-deck-card" onClick={() => void handleOpenDeck(s.id)}>
                  <div className="sp-pres-deck-thumb">
                    {s.firstSlide && (
                      <SlideSurface
                        slide={s.firstSlide}
                        themeId={s.themeId}
                        aspectRatio={s.aspectRatio}
                        widthPx={260}
                        language={language}
                        assets={s.assets}
                      />
                    )}
                  </div>
                  <div className="sp-pres-deck-meta">
                    <strong title={s.title}>{s.title}</strong>
                    <small>
                      {s.slideCount} {tr(language, { ro: s.slideCount === 1 ? 'slide' : 'slide-uri', it: 'slide', en: s.slideCount === 1 ? 'slide' : 'slides' })} · {s.aspectRatio} · {new Date(s.updatedAt).toLocaleDateString(language)}
                    </small>
                  </div>
                  <div className="sp-pres-deck-card-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="sp-icon-btn"
                      title={tr(language, { ro: 'Duplică', it: 'Duplica', en: 'Duplicate' })}
                      onClick={async () => {
                        await duplicatePresentationDeck(s.id, tr(language, { ro: '(Copie)', it: '(Copia)', en: '(Copy)' }));
                        void refreshLibrary();
                      }}
                    >
                      <Copy size={13} />
                    </button>
                    <button
                      type="button"
                      className="sp-icon-btn"
                      title={tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Delete' })}
                      onClick={async () => {
                        const ok = window.confirm(tr(language, { ro: `Ștergi prezentarea „${s.title}”?`, it: `Eliminare “${s.title}”?`, en: `Delete presentation “${s.title}”?` }));
                        if (!ok) return;
                        await deletePresentationDeck(s.id);
                        void refreshLibrary();
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* New Presentation Modal */}
        {newOpen && (
          <div className="sp-pres-modal-backdrop" onClick={() => setNewOpen(false)}>
            <div className="sp-pres-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <div className="sp-pres-modal-head">
                <h2>{tr(language, { ro: 'Prezentare nouă', it: 'Nuova presentazione', en: 'New presentation' })}</h2>
                <button type="button" className="sp-icon-btn" onClick={() => setNewOpen(false)}><X size={15} /></button>
              </div>
              <label className="sp-pres-field">
                <span>{tr(language, { ro: 'Titlu prezentare', it: 'Titolo presentazione', en: 'Presentation title' })}</span>
                <input
                  autoFocus
                  maxLength={140}
                  value={newTitle}
                  placeholder={tr(language, { ro: 'Ex. Raport trimestrial Q4', it: 'Es. Report trimestrale Q4', en: 'e.g. Q4 Product Review' })}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && newTitle.trim()) void handleCreateDeck(); }}
                />
              </label>
              <label className="sp-pres-field">
                <span>{tr(language, { ro: 'Autor / Subtitlu (opțional)', it: 'Autore / Sottotitolo (opzionale)', en: 'Author / Subtitle (optional)' })}</span>
                <input maxLength={120} value={newAuthor} onChange={(e) => setNewAuthor(e.target.value)} />
              </label>
              <div className="sp-pres-field">
                <span>{tr(language, { ro: 'Format slide', it: 'Formato slide', en: 'Aspect ratio' })}</span>
                <div className="sp-pres-seg">
                  <button type="button" className={newAspect === '16:9' ? 'is-active' : ''} onClick={() => setNewAspect('16:9')}>16:9 Widescreen</button>
                  <button type="button" className={newAspect === '4:3' ? 'is-active' : ''} onClick={() => setNewAspect('4:3')}>4:3 Classic</button>
                </div>
              </div>
              <div className="sp-pres-field">
                <span>{tr(language, { ro: 'Temă editorială', it: 'Tema editoriale', en: 'Editorial theme' })}</span>
                <div className="sp-pres-theme-grid">
                  {THEME_IDS.map((tid) => {
                    const t = PRESENTATION_THEMES[tid];
                    return (
                      <button
                        key={tid}
                        type="button"
                        className={`sp-pres-theme-swatch${newTheme === tid ? ' is-active' : ''}`}
                        onClick={() => setNewTheme(tid)}
                      >
                        <span className="sp-pres-swatch-preview" style={{ background: t.background, borderColor: t.accent }}>
                          <i style={{ background: t.accent }} />
                          <b style={{ color: t.ink }}>Aa</b>
                        </span>
                        <small>{themeLabel(tid, language)}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="sp-pres-modal-foot">
                <button type="button" className="sp-btn is-sm" onClick={() => setNewOpen(false)}>{tr(language, { ro: 'Anulează', it: 'Annulla', en: 'Cancel' })}</button>
                <button type="button" className="sp-btn is-sm is-primary" disabled={!newTitle.trim()} onClick={() => void handleCreateDeck()}>
                  {tr(language, { ro: 'Creează prezentarea', it: 'Crea presentazione', en: 'Create presentation' })}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  const currentTheme = PRESENTATION_THEMES[deck.themeId] || PRESENTATION_THEMES['editorial-ivory'];
  const bgMode: 'theme' | 'solid' | 'gradient' | 'image' = activeSlide?.backgroundImage
    ? 'image'
    : activeSlide?.backgroundGradient
      ? 'gradient'
      : activeSlide?.backgroundOverride
        ? 'solid'
        : 'theme';

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // === EDITOR / ATELIER VIEW ===
  return (
    <section
      className="sp-pres-shell"
      onClick={() => {
        if (openPopover) setOpenPopover(null);
      }}
    >
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handlePickImageFile(f);
          e.target.value = '';
        }}
      />

      {/* Presentation-Adapted Atelier Toolbar */}
      <header className="sp-pres-head">
        <div className="sp-pres-head-left">
          <button type="button" className="sp-pres-ghost-btn" onClick={() => void handleCloseDeck()}>
            <ArrowLeft size={14} />{tr(language, { ro: 'Bibliotecă', it: 'Libreria', en: 'Library' })}
          </button>
          <span className="sp-pres-vdiv" aria-hidden="true" />
          <input
            className="sp-pres-title-input"
            value={deck.title}
            aria-label={tr(language, { ro: 'Titlu prezentare', it: 'Titolo presentazione', en: 'Presentation title' })}
            onChange={(e) => commit(updateDeckMeta(deck, { title: e.target.value }))}
          />
          <small className="sp-pres-save-label">
            {saveState === 'saving'
              ? tr(language, { ro: 'Se salvează…', it: 'Salvataggio…', en: 'Saving…' })
              : saveState === 'error'
                ? tr(language, { ro: 'Eroare salvare', it: 'Errore salvataggio', en: 'Save error' })
                : tr(language, { ro: 'Salvat local', it: 'Salvato in locale', en: 'Saved locally' })}
          </small>
        </div>

        {/* Center: Presentation-adapted Insert tools (Canva-style Text Presets, List, Image, Shape, Table) */}
        {activeSlide && (
          <div className="sp-pres-head-center">
            <div className="sp-pres-menu-wrap">
              <button
                type="button"
                className={`sp-pres-ghost-btn${openPopover === 'text' ? ' is-active' : ''}`}
                title={tr(language, { ro: 'Adaugă casetă de text', it: 'Aggiungi casella di testo', en: 'Add text box' })}
                onClick={(e) => { e.stopPropagation(); setOpenPopover(openPopover === 'text' ? null : 'text'); }}
              >
                <Type size={14} />{tr(language, { ro: 'Text', it: 'Testo', en: 'Text' })}<ChevronDown size={12} />
              </button>
              {openPopover === 'text' && (
                <div className="sp-pres-pop-menu sp-pres-text-presets" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="is-h1"
                    onClick={() => {
                      const res = addTextElement(deck, activeSlide.id, '', { role: 'title', fontSizePt: 42 });
                      if (res.element) {
                        const next = updateSlideElement(res.deck, activeSlide.id, res.element.id, { fontWeight: 700, wPct: 72, hPct: 16 });
                        commit(next);
                        setSelectedElId(res.element.id);
                        setEditingElId(res.element.id);
                        setInspectorTab('element');
                      }
                      setOpenPopover(null);
                    }}
                  >
                    <strong>{tr(language, { ro: 'Adaugă un titlu', it: 'Aggiungi un titolo', en: 'Add a heading' })}</strong>
                    <small>42 pt · Bold</small>
                  </button>
                  <button
                    type="button"
                    className="is-h2"
                    onClick={() => {
                      const res = addTextElement(deck, activeSlide.id, '', { role: 'subtitle', fontSizePt: 26 });
                      if (res.element) {
                        const next = updateSlideElement(res.deck, activeSlide.id, res.element.id, { fontWeight: 600, wPct: 64, hPct: 12 });
                        commit(next);
                        setSelectedElId(res.element.id);
                        setEditingElId(res.element.id);
                        setInspectorTab('element');
                      }
                      setOpenPopover(null);
                    }}
                  >
                    <strong>{tr(language, { ro: 'Adaugă un subtitlu', it: 'Aggiungi un sottotitolo', en: 'Add a subheading' })}</strong>
                    <small>26 pt · Semi</small>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = addTextElement(deck, activeSlide.id, '', { role: 'body', fontSizePt: 18 });
                      if (res.element) {
                        commit(res.deck);
                        setSelectedElId(res.element.id);
                        setEditingElId(res.element.id);
                        setInspectorTab('element');
                      }
                      setOpenPopover(null);
                    }}
                  >
                    <span>{tr(language, { ro: 'Adaugă casetă de text', it: 'Aggiungi casella di testo', en: 'Add a text box' })}</span>
                    <small>18 pt</small>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = addTextElement(deck, activeSlide.id, '', { role: 'quote', fontSizePt: 26 });
                      if (res.element) {
                        const next = updateSlideElement(res.deck, activeSlide.id, res.element.id, { italic: true, wPct: 68, hPct: 20 });
                        commit(next);
                        setSelectedElId(res.element.id);
                        setEditingElId(res.element.id);
                        setInspectorTab('element');
                      }
                      setOpenPopover(null);
                    }}
                  >
                    <em>{tr(language, { ro: 'Adaugă citat', it: 'Aggiungi citazione', en: 'Add a quote' })}</em>
                    <small>26 pt · Italic</small>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="sp-pres-ghost-btn sp-pres-insert-secondary"
              title={tr(language, { ro: 'Adaugă listă', it: 'Aggiungi elenco', en: 'Add list' })}
              onClick={() => {
                const res = addTextElement(deck, activeSlide.id, '', { listStyle: 'bullet' });
                if (res.element) {
                  commit(res.deck);
                  setSelectedElId(res.element.id);
                  setEditingElId(res.element.id);
                  setInspectorTab('element');
                }
              }}
            >
              <List size={13} />{tr(language, { ro: 'Listă', it: 'Elenco', en: 'List' })}
            </button>
            <button
              type="button"
              className="sp-pres-ghost-btn"
              title={tr(language, { ro: 'Adaugă imagine locală', it: 'Aggiungi immagine', en: 'Add local image' })}
              onClick={() => {
                replaceImageElIdRef.current = '';
                imageInputRef.current?.click();
              }}
            >
              <ImageIcon size={13} />{tr(language, { ro: 'Imagine', it: 'Immagine', en: 'Image' })}
            </button>

            <div className="sp-pres-menu-wrap">
              <button
                type="button"
                className={`sp-pres-ghost-btn${openPopover === 'shape' ? ' is-active' : ''}`}
                onClick={(e) => { e.stopPropagation(); setOpenPopover(openPopover === 'shape' ? null : 'shape'); }}
              >
                <Square size={14} />{tr(language, { ro: 'Forme & Linii', it: 'Forme e linee', en: 'Shapes & Lines' })}<ChevronDown size={12} />
              </button>
              {openPopover === 'shape' && (
                <div className="sp-pres-pop-panel sp-pres-shape-pop" onClick={(e) => e.stopPropagation()}>
                  <span className="sp-pres-insp-label">{tr(language, { ro: 'Forme geometrice', it: 'Forme geometriche', en: 'Shapes' })}</span>
                  <div className="sp-pres-shape-grid">
                    {SHAPE_ITEMS.filter((s) => s.group === 'shape').map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="sp-pres-shape-btn"
                        title={tr(language, { ro: item.ro, it: item.it, en: item.en })}
                        onClick={() => {
                          const res = addShapeElement(deck, activeSlide.id, item.id);
                          if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
                          setOpenPopover(null);
                        }}
                      >
                        <span className="sp-pres-shape-ico"><ShapeSvg shape={item.id} fill="currentColor" stroke="currentColor" strokeWidth={5} preview /></span>
                        <small>{tr(language, { ro: item.ro, it: item.it, en: item.en })}</small>
                      </button>
                    ))}
                  </div>
                  <span className="sp-pres-insp-label">{tr(language, { ro: 'Linii & Borduri', it: 'Linee e cornici', en: 'Lines & Borders' })}</span>
                  <div className="sp-pres-shape-grid is-3">
                    {SHAPE_ITEMS.filter((s) => s.group === 'line').map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="sp-pres-shape-btn"
                        title={tr(language, { ro: item.ro, it: item.it, en: item.en })}
                        onClick={() => {
                          const res = addShapeElement(deck, activeSlide.id, item.id);
                          if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
                          setOpenPopover(null);
                        }}
                      >
                        <span className="sp-pres-shape-ico"><ShapeSvg shape={item.id} fill="currentColor" stroke="currentColor" strokeWidth={6} preview /></span>
                        <small>{tr(language, { ro: item.ro, it: item.it, en: item.en })}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="sp-pres-menu-wrap sp-pres-insert-secondary">
              <button
                type="button"
                className={`sp-pres-ghost-btn${openPopover === 'chart' ? ' is-active' : ''}`}
                onClick={(e) => { e.stopPropagation(); setOpenPopover(openPopover === 'chart' ? null : 'chart'); }}
              >
                <BarChart3 size={14} />{tr(language, { ro: 'Grafic', it: 'Grafico', en: 'Chart' })}<ChevronDown size={12} />
              </button>
              {openPopover === 'chart' && (
                <div className="sp-pres-pop-menu" onClick={(e) => e.stopPropagation()}>
                  {CHART_ITEMS.map((ci) => (
                    <button
                      key={ci.id}
                      type="button"
                      onClick={() => {
                        const res = addChartElement(deck, activeSlide.id, ci.id);
                        if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
                        setOpenPopover(null);
                      }}
                    >
                      <BarChart3 size={12} />{tr(language, { ro: ci.ro, it: ci.it, en: ci.en })}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className="sp-pres-ghost-btn sp-pres-insert-secondary"
              title={tr(language, { ro: 'Adaugă tabel', it: 'Aggiungi tabella', en: 'Add table' })}
              onClick={() => {
                const res = addTableElement(deck, activeSlide.id, 3, 3);
                if (res.element) {
                  commit(res.deck);
                  setSelectedElId(res.element.id);
                  setInspectorTab('element');
                }
              }}
            >
              <Table2 size={14} />{tr(language, { ro: 'Tabel', it: 'Tabella', en: 'Table' })}
            </button>

            <div className="sp-pres-menu-wrap sp-pres-overflow-wrap">
              <button
                type="button"
                className={`sp-pres-ghost-btn${openPopover === 'more' ? ' is-active' : ''}`}
                aria-label={tr(language, { ro: 'Mai multe instrumente de inserare', it: 'Altri strumenti', en: 'More insert tools' })}
                onClick={(e) => { e.stopPropagation(); setOpenPopover(openPopover === 'more' ? null : 'more'); }}
              >
                <MoreHorizontal size={15} />
              </button>
              {openPopover === 'more' && (
                <div className="sp-pres-pop-menu is-right" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      const res = addTextElement(deck, activeSlide.id, '', { listStyle: 'bullet' });
                      if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setEditingElId(res.element.id); setInspectorTab('element'); }
                      setOpenPopover(null);
                    }}
                  >
                    <List size={13} />{tr(language, { ro: 'Listă', it: 'Elenco', en: 'List' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = addChartElement(deck, activeSlide.id, 'bar');
                      if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
                      setOpenPopover(null);
                    }}
                  >
                    <BarChart3 size={13} />{tr(language, { ro: 'Grafic', it: 'Grafico', en: 'Chart' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = addTableElement(deck, activeSlide.id, 3, 3);
                      if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
                      setOpenPopover(null);
                    }}
                  >
                    <Table2 size={13} />{tr(language, { ro: 'Tabel', it: 'Tabella', en: 'Table' })}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="sp-pres-head-right">
          <div className="sp-pres-menu-wrap">
            <button
              type="button"
              className={`sp-pres-ghost-btn${openPopover === 'export' ? ' is-active' : ''}`}
              disabled={Boolean(exporting)}
              onClick={(e) => { e.stopPropagation(); setOpenPopover(openPopover === 'export' ? null : 'export'); }}
            >
              <Download size={14} />{exporting ? `${exporting.toUpperCase()}…` : tr(language, { ro: 'Export', it: 'Esporta', en: 'Export' })}<ChevronDown size={12} />
            </button>
            {openPopover === 'export' && (
              <div className="sp-pres-pop-menu is-right" onClick={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => void handleExportPdf()}>
                  <FileText size={13} />{tr(language, { ro: `Exportă PDF (${deck.aspectRatio})`, it: `Esporta PDF (${deck.aspectRatio})`, en: `Export PDF (${deck.aspectRatio})` })}
                </button>
                <button type="button" onClick={handleExportPptx}>
                  <Presentation size={13} />{tr(language, { ro: 'Exportă PowerPoint (.pptx)', it: 'Esporta PowerPoint (.pptx)', en: 'Export PowerPoint (.pptx)' })}
                </button>
                <button type="button" onClick={() => { handleExportSpdeck(); setOpenPopover(null); }}>
                  <Download size={13} />{tr(language, { ro: 'Backup local (.spdeck)', it: 'Backup locale (.spdeck)', en: 'Local backup (.spdeck)' })}
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            className="sp-btn is-sm is-primary"
            disabled={visibleSlidesForShow.length === 0}
            onClick={() => {
              const idx = activeSlide ? visibleSlidesForShow.findIndex((s) => s.id === activeSlide.id) : 0;
              setPresentIndex(Math.max(0, idx));
              setTimerSec(0);
              setTimerRunning(true);
            }}
          >
            <Play size={12} />{tr(language, { ro: 'Prezintă', it: 'Presenta', en: 'Present' })}
          </button>

          <span className="sp-pres-vdiv" aria-hidden="true" />

          <button type="button" className="sp-icon-btn" disabled={!undoStack.length} title="Undo (⌘Z)" onClick={undo}><Undo2 size={14} /></button>
          <button type="button" className="sp-icon-btn" disabled={!redoStack.length} title="Redo (⌘⇧Z)" onClick={redo}><Redo2 size={14} /></button>
          <button type="button" className="sp-icon-btn" aria-label="Toggle slides" onClick={() => setCollapsed((c) => ({ ...c, left: !c.left }))}>
            {collapsed.left ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
          <button type="button" className="sp-icon-btn" aria-label="Toggle inspector" onClick={() => setCollapsed((c) => ({ ...c, right: !c.right }))}>
            {collapsed.right ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
          </button>
        </div>
      </header>

      <div className={`sp-pres-body${collapsed.left ? ' is-left-collapsed' : ''}${collapsed.right ? ' is-right-collapsed' : ''}`}>
        {/* Left Panel: Slides | Separate Editable Elements */}
        {!collapsed.left && (
          <aside className="sp-pres-sidebar" aria-label={tr(language, { ro: 'Slide-uri și elemente', it: 'Slide ed elementi', en: 'Slides and elements' })}>
            <div className="sp-pres-left-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={leftTab === 'slides'} className={leftTab === 'slides' ? 'is-active' : ''} onClick={() => setLeftTab('slides')}>
                {tr(language, { ro: `Slide-uri (${deck.slides.length})`, it: `Slide (${deck.slides.length})`, en: `Slides (${deck.slides.length})` })}
              </button>
              <button type="button" role="tab" aria-selected={leftTab === 'elements'} className={leftTab === 'elements' ? 'is-active' : ''} onClick={() => setLeftTab('elements')}>
                {tr(language, { ro: `Elemente (${activeSlide?.elements.length || 0})`, it: `Elementi (${activeSlide?.elements.length || 0})`, en: `Elements (${activeSlide?.elements.length || 0})` })}
              </button>
            </div>

            {leftTab === 'slides' ? (
              <>
                <div className="sp-pres-side-head">
                  <strong>{tr(language, { ro: 'Ordine slide-uri', it: 'Ordine slide', en: 'Slide order' })}</strong>
                  <div className="sp-pres-menu-wrap">
                    <button
                      type="button"
                      className="sp-btn is-sm is-primary"
                      onClick={(e) => { e.stopPropagation(); setOpenPopover(openPopover === 'add-slide' ? null : 'add-slide'); }}
                    >
                      <Plus size={12} />{tr(language, { ro: 'Slide', it: 'Slide', en: 'Slide' })}
                    </button>
                    {openPopover === 'add-slide' && (
                      <div className="sp-pres-pop-menu is-right" onClick={(e) => e.stopPropagation()}>
                        {LAYOUT_LIST.map((lay) => (
                          <button
                            key={lay}
                            type="button"
                            onClick={() => {
                              const res = addSlide(deck, lay, activeSlideIndex);
                              commit(res.deck);
                              setActiveSlideId(res.slide.id);
                              setSelectedElId('');
                              setEditingElId('');
                              setInspectorTab('slide');
                              setOpenPopover(null);
                            }}
                          >
                            {layoutLabel(lay, language)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="sp-pres-filmstrip">
                  {deck.slides.map((s, idx) => {
                    const isActive = activeSlide?.id === s.id;
                    return (
                      <div
                        key={s.id}
                        ref={isActive ? activeThumbRef : undefined}
                        aria-current={isActive ? 'true' : undefined}
                        draggable
                        onDragStart={() => setDragSlideId(s.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragSlideId && dragSlideId !== s.id) commit(reorderSlides(deck, dragSlideId, s.id));
                          setDragSlideId('');
                        }}
                        className={`sp-pres-thumb-row${isActive ? ' is-active' : ''}${s.hidden ? ' is-hidden' : ''}`}
                        onClick={() => {
                          setActiveSlideId(s.id);
                          setSelectedElId('');
                          setEditingElId('');
                        }}
                      >
                        <span className="sp-pres-thumb-num">{idx + 1}</span>
                        <div className="sp-pres-thumb-frame">
                          <SlideSurface slide={s} themeId={deck.themeId} aspectRatio={deck.aspectRatio} widthPx={164} language={language} assets={deck.assets} />
                          {s.hidden && <span className="sp-pres-hidden-badge"><EyeOff size={10} /></span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              activeSlide && (
                <div className="sp-pres-el-panel">
                  <div className="sp-pres-el-add-grid">
                    <button
                      type="button"
                      onClick={() => {
                        const res = addTextElement(deck, activeSlide.id);
                        if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setEditingElId(res.element.id); setInspectorTab('element'); }
                      }}
                    >
                      <Type size={12} />+ Text
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pickImageForBgRef.current = false;
                        replaceImageElIdRef.current = '';
                        imageInputRef.current?.click();
                      }}
                    >
                      <ImageIcon size={12} />+ {tr(language, { ro: 'Img', it: 'Img', en: 'Img' })}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = addShapeElement(deck, activeSlide.id, 'rounded');
                        if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
                      }}
                    >
                      <Square size={12} />+ {tr(language, { ro: 'Formă', it: 'Forma', en: 'Shape' })}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = addTableElement(deck, activeSlide.id, 3, 3);
                        if (res.element) { commit(res.deck); setSelectedElId(res.element.id); setInspectorTab('element'); }
                      }}
                    >
                      <Table2 size={12} />+ {tr(language, { ro: 'Tabel', it: 'Tab.', en: 'Table' })}
                    </button>
                  </div>

                  <div className="sp-pres-el-filters">
                    {([
                      ['all', tr(language, { ro: 'Toate', it: 'Tutti', en: 'All' })],
                      ['text', 'Text'],
                      ['image', tr(language, { ro: 'Img', it: 'Img', en: 'Img' })],
                      ['shape', tr(language, { ro: 'Forme', it: 'Forme', en: 'Shapes' })],
                      ['chart', tr(language, { ro: 'Grafice', it: 'Grafici', en: 'Charts' })],
                      ['table', tr(language, { ro: 'Tabele', it: 'Tab.', en: 'Tables' })],
                    ] as Array<[ElementFilterKind, string]>).map(([fk, lbl]) => (
                      <button key={fk} type="button" className={elFilter === fk ? 'is-active' : ''} onClick={() => setElFilter(fk)}>{lbl}</button>
                    ))}
                  </div>

                  <div className="sp-pres-el-cards">
                    {[...activeSlide.elements]
                      .reverse()
                      .filter((el) => elFilter === 'all' || el.kind === elFilter)
                      .map((el) => {
                        const isSel = selectedElId === el.id;
                        const kindBadge =
                          el.kind === 'text' ? 'Text'
                            : el.kind === 'image' ? tr(language, { ro: 'Imagine', it: 'Immagine', en: 'Image' })
                              : el.kind === 'table' ? tr(language, { ro: 'Tabel', it: 'Tabella', en: 'Table' })
                                : el.kind === 'chart' ? tr(language, { ro: 'Grafic', it: 'Grafico', en: 'Chart' })
                                  : tr(language, { ro: 'Formă', it: 'Forma', en: 'Shape' });
                        const titleText =
                          el.kind === 'text'
                            ? (el.text.trim().slice(0, 32) || placeholderForRole(el.role, language))
                            : el.kind === 'image'
                              ? (el.alt || tr(language, { ro: 'Imagine locală', it: 'Immagine locale', en: 'Local image' }))
                              : el.kind === 'table'
                                ? `${tr(language, { ro: 'Tabel', it: 'Tabella', en: 'Table' })} ${el.rows.length}×${el.rows[0]?.length || 0}`
                                : el.kind === 'chart'
                                  ? (el.title?.trim() || el.chartKind)
                                  : el.shape;
                        return (
                          <div
                            key={el.id}
                            className={`sp-pres-el-card${isSel ? ' is-selected' : ''}`}
                            onClick={() => {
                              setSelectedElId(el.id);
                              setInspectorTab('element');
                            }}
                          >
                            <div className="sp-pres-el-card-top">
                              <span className={`sp-pres-el-badge is-${el.kind}`}>
                                {el.kind === 'text' ? <Type size={10} /> : el.kind === 'image' ? <ImageIcon size={10} /> : el.kind === 'table' ? <Table2 size={10} /> : <Square size={10} />}
                                {kindBadge}
                              </span>
                              <div className="sp-pres-el-card-acts" onClick={(e) => e.stopPropagation()}>
                                {el.kind === 'text' && (
                                  <button type="button" title={tr(language, { ro: 'Editează text', it: 'Modifica', en: 'Edit text' })} onClick={() => { setSelectedElId(el.id); setEditingElId(el.id); setInspectorTab('element'); }}><Type size={11} /></button>
                                )}
                                <button type="button" title={tr(language, { ro: 'Sus', it: 'Su', en: 'Up' })} onClick={() => commit(moveElementLayer(deck, activeSlide.id, el.id, 'forward'))}><ArrowUp size={11} /></button>
                                <button type="button" title={tr(language, { ro: 'Jos', it: 'Giù', en: 'Down' })} onClick={() => commit(moveElementLayer(deck, activeSlide.id, el.id, 'backward'))}><ArrowDown size={11} /></button>
                                <button type="button" title={tr(language, { ro: 'Duplică', it: 'Duplica', en: 'Duplicate' })} onClick={() => { const r = duplicateSlideElement(deck, activeSlide.id, el.id); if (r.element) { commit(r.deck); setSelectedElId(r.element.id); } }}><Copy size={11} /></button>
                                <button type="button" title={tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Delete' })} onClick={() => { commit(deleteSlideElement(deck, activeSlide.id, el.id)); if (selectedElId === el.id) setSelectedElId(''); }}><Trash2 size={11} /></button>
                              </div>
                            </div>
                            <strong title={titleText}>{titleText}</strong>
                          </div>
                        );
                      })}
                    {activeSlide.elements.filter((el) => elFilter === 'all' || el.kind === elFilter).length === 0 && (
                      <p className="sp-pres-muted" style={{ textAlign: 'center', padding: '16px 4px' }}>
                        {tr(language, { ro: 'Niciun element în această categorie.', it: 'Nessun elemento in questa categoria.', en: 'No elements in this category.' })}
                      </p>
                    )}
                  </div>
                </div>
              )
            )}
          </aside>
        )}

        {/* Central Slide Stage */}
        <main className="sp-pres-stage">
          {/* Canvas Navigation + Contextual Quick-Format Ribbon */}
          <div className="sp-pres-canvas-bar">
            <div className="sp-pres-canvas-nav">
              <button
                type="button"
                className="sp-icon-btn"
                disabled={activeSlideIndex <= 0}
                onClick={() => {
                  const prev = deck.slides[activeSlideIndex - 1];
                  if (prev) { setActiveSlideId(prev.id); setSelectedElId(''); setEditingElId(''); }
                }}
              >
                <ChevronLeft size={15} />
              </button>
              <span>{activeSlideIndex + 1} / {deck.slides.length}</span>
              <button
                type="button"
                className="sp-icon-btn"
                disabled={activeSlideIndex >= deck.slides.length - 1}
                onClick={() => {
                  const next = deck.slides[activeSlideIndex + 1];
                  if (next) { setActiveSlideId(next.id); setSelectedElId(''); setEditingElId(''); }
                }}
              >
                <ChevronRight size={15} />
              </button>
            </div>

            {/* Contextual Formatting Ribbon for selected element */}
            {activeSlide && selectedElement && (
              <div className="sp-pres-context-ribbon">
                {selectedElement.kind === 'text' && (
                  <>
                    <div style={{ width: 132 }}>
                      <SapiraSelect
                        className="is-compact"
                        value={selectedElement.fontFamily || ''}
                        ariaLabel="Font family"
                        options={fontOptions}
                        onChange={(val) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fontFamily: val || undefined }))}
                      />
                    </div>
                    <input
                      type="number"
                      className="sp-pres-mini-num"
                      min={8}
                      max={144}
                      step={2}
                      value={selectedElement.fontSizePt}
                      title="Font size (pt)"
                      onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fontSizePt: Number(e.target.value) }))}
                    />
                    <button type="button" className={`sp-pres-ribbon-btn${selectedElement.fontWeight === 700 ? ' is-active' : ''}`} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fontWeight: selectedElement.fontWeight === 700 ? 400 : 700 }))}><Bold size={12} /></button>
                    <button type="button" className={`sp-pres-ribbon-btn${selectedElement.italic ? ' is-active' : ''}`} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { italic: !selectedElement.italic }))}><Italic size={12} /></button>
                    <button type="button" className={`sp-pres-ribbon-btn${selectedElement.underline ? ' is-active' : ''}`} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { underline: !selectedElement.underline }))}><Underline size={12} /></button>
                    <input
                      type="color"
                      className="sp-pres-ribbon-color"
                      title={tr(language, { ro: 'Culoare text', it: 'Colore testo', en: 'Text color' })}
                      value={selectedElement.color || currentTheme.ink}
                      onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { color: e.target.value }))}
                    />
                    <span className="sp-pres-vdiv" aria-hidden="true" />
                    <button type="button" className={`sp-pres-ribbon-btn${selectedElement.listStyle === 'bullet' ? ' is-active' : ''}`} title={tr(language, { ro: 'Listă cu marcatori', it: 'Elenco puntato', en: 'Bullet list' })} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { listStyle: selectedElement.listStyle === 'bullet' ? 'none' : 'bullet' }))}><List size={12} /></button>
                    <button type="button" className={`sp-pres-ribbon-btn${selectedElement.listStyle === 'numbered' ? ' is-active' : ''}`} title={tr(language, { ro: 'Listă numerotată', it: 'Elenco numerato', en: 'Numbered list' })} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { listStyle: selectedElement.listStyle === 'numbered' ? 'none' : 'numbered' }))}><ListOrdered size={12} /></button>
                  </>
                )}
                {selectedElement.kind === 'image' && (
                  <>
                    <button type="button" className={`sp-pres-ghost-btn${selectedElement.fitMode === 'contain' ? ' is-active' : ''}`} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fitMode: 'contain' }))}>Contain</button>
                    <button type="button" className={`sp-pres-ghost-btn${selectedElement.fitMode === 'cover' ? ' is-active' : ''}`} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fitMode: 'cover' }))}>Cover</button>
                    <button
                      type="button"
                      className="sp-pres-ghost-btn"
                      onClick={() => {
                        replaceImageElIdRef.current = selectedElement.id;
                        imageInputRef.current?.click();
                      }}
                    >
                      <RefreshCw size={12} />{tr(language, { ro: 'Înlocuiește', it: 'Sostituisci', en: 'Replace' })}
                    </button>
                    <button
                      type="button"
                      className="sp-pres-ghost-btn"
                      onClick={() => {
                        commit(setImageElementAsSlideBackground(deck, activeSlide.id, selectedElement.id, 0.25));
                        setSelectedElId('');
                        setInspectorTab('slide');
                      }}
                    >
                      <Wallpaper size={12} />{tr(language, { ro: 'Ca fundal', it: 'Come sfondo', en: 'Use as background' })}
                    </button>
                  </>
                )}
                {selectedElement.kind === 'table' && (
                  <>
                    <button
                      type="button"
                      className="sp-pres-ghost-btn"
                      onClick={() => {
                        const cols = selectedElement.rows[0]?.length || 3;
                        commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { rows: [...selectedElement.rows, Array(cols).fill('')] }));
                      }}
                    >
                      + {tr(language, { ro: 'Rând', it: 'Riga', en: 'Row' })}
                    </button>
                    <button
                      type="button"
                      className="sp-pres-ghost-btn"
                      onClick={() => {
                        commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, {
                          rows: selectedElement.rows.map((r, ri) => [...r, ri === 0 ? `Col ${r.length + 1}` : '']),
                        }));
                      }}
                    >
                      + {tr(language, { ro: 'Coloană', it: 'Colonna', en: 'Column' })}
                    </button>
                  </>
                )}
                <span className="sp-pres-vdiv" aria-hidden="true" />
                <button type="button" className="sp-pres-ribbon-btn" title={tr(language, { ro: 'Centrează orizontal', it: 'Centra orizzontalmente', en: 'Center horizontally' })} onClick={() => commit(alignElementOnSlide(deck, activeSlide.id, selectedElement.id, 'center-h'))}><AlignHorizontalJustifyCenter size={12} /></button>
                <button type="button" className="sp-pres-ribbon-btn" title={tr(language, { ro: 'Centrează vertical', it: 'Centra verticalmente', en: 'Center vertically' })} onClick={() => commit(alignElementOnSlide(deck, activeSlide.id, selectedElement.id, 'center-v'))}><AlignVerticalJustifyCenter size={12} /></button>
              </div>
            )}

            <div className="sp-pres-canvas-right">
              <button type="button" className={`sp-pres-ghost-btn${notesOpen ? ' is-active' : ''}`} onClick={() => setNotesOpen((v) => !v)}>
                <StickyNote size={13} />{tr(language, { ro: 'Note', it: 'Note', en: 'Notes' })}
              </button>
              <span className="sp-pres-vdiv" aria-hidden="true" />
              <div className="sp-pres-zoom-group">
                <button type="button" onClick={() => setZoomMode(Math.max(40, effectiveZoomPct - 15))}>−</button>
                <button type="button" className={zoomMode === 'fit' ? 'is-active' : ''} onClick={() => setZoomMode(zoomMode === 'fit' ? 100 : 'fit')}>
                  {zoomMode === 'fit' ? `Fit (${effectiveZoomPct}%)` : `${zoomMode}%`}
                </button>
                <button type="button" onClick={() => setZoomMode(Math.min(200, effectiveZoomPct + 15))}>+</button>
              </div>
            </div>
          </div>

          <div
            className="sp-pres-canvas-viewport"
            ref={canvasViewportRef}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedElId('');
                setEditingElId('');
              }
            }}
          >
            {activeSlide && (
              <SlideSurface
                slide={activeSlide}
                themeId={deck.themeId}
                aspectRatio={deck.aspectRatio}
                widthPx={slideWidthPx}
                language={language}
                assets={deck.assets}
                slideNumber={activeSlideIndex + 1}
                totalSlides={deck.slides.length}
                footerText={deck.footerText}
                showSlideNumbers={deck.showSlideNumbers}
                hideFooterOnTitle={deck.hideFooterOnTitle}
                interactive
                selectedElementId={selectedElId}
                editingElementId={editingElId}
                liveDrag={liveDrag}
                onSelectElement={(id) => {
                  setSelectedElId(id);
                  setInspectorTab('element');
                  if (editingElId && editingElId !== id) setEditingElId('');
                }}
                onStartEdit={(id) => setEditingElId(id)}
                onChangeText={(id, text) => commit(updateSlideElement(deck, activeSlide.id, id, { text }))}
                onChangeTableCell={(id, r, c, value) => {
                  const target = activeSlide.elements.find((e) => e.id === id);
                  if (!target || target.kind !== 'table') return;
                  const rows = target.rows.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row));
                  commit(updateSlideElement(deck, activeSlide.id, id, { rows }));
                }}
                onStopEdit={() => setEditingElId('')}
                onCanvasBackgroundClick={() => {
                  setSelectedElId('');
                  setEditingElId('');
                  setInspectorTab('slide');
                }}
                onPointerDownMove={(el, e) => {
                  setLiveDrag({
                    elementId: el.id,
                    mode: 'move',
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: el.xPct,
                    origY: el.yPct,
                    origW: el.wPct,
                    origH: el.hPct,
                    xPct: el.xPct,
                    yPct: el.yPct,
                    wPct: el.wPct,
                    hPct: el.hPct,
                    snappedX: false,
                    snappedY: false,
                  });
                }}
                onPointerDownResize={(el, handle, e) => {
                  setLiveDrag({
                    elementId: el.id,
                    mode: handle,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: el.xPct,
                    origY: el.yPct,
                    origW: el.wPct,
                    origH: el.hPct,
                    xPct: el.xPct,
                    yPct: el.yPct,
                    wPct: el.wPct,
                    hPct: el.hPct,
                    snappedX: false,
                    snappedY: false,
                  });
                }}
                onQuickDuplicate={(id) => {
                  const res = duplicateSlideElement(deck, activeSlide.id, id);
                  if (res.element) { commit(res.deck); setSelectedElId(res.element.id); }
                }}
                onQuickDelete={(id) => {
                  commit(deleteSlideElement(deck, activeSlide.id, id));
                  if (selectedElId === id) { setSelectedElId(''); setInspectorTab('slide'); }
                }}
                onQuickLayer={(id, dir) => commit(moveElementLayer(deck, activeSlide.id, id, dir))}
              />
            )}
          </div>

          {notesOpen && activeSlide && (
            <div className="sp-pres-notes-bar">
              <textarea
                rows={3}
                value={activeSlide.notes}
                placeholder={tr(language, { ro: 'Note pentru prezentator (nu apar pe slide)…', it: 'Note per il relatore (non visibili nella slide)…', en: 'Speaker notes (not shown on slide)…' })}
                onChange={(e) => commit(updateSlide(deck, activeSlide.id, { notes: e.target.value }))}
              />
            </div>
          )}
        </main>

        {/* Right Atelier Inspector: Element | Slide | Temă */}
        {!collapsed.right && activeSlide && (
          <aside className="sp-pres-inspector" aria-label={tr(language, { ro: 'Inspector prezentare', it: 'Ispettore presentazione', en: 'Presentation inspector' })}>
            <div className="sp-pres-insp-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={inspectorTab === 'element'} className={inspectorTab === 'element' ? 'is-active' : ''} onClick={() => setInspectorTab('element')}>
                {tr(language, { ro: 'Element', it: 'Elemento', en: 'Element' })}
              </button>
              <button type="button" role="tab" aria-selected={inspectorTab === 'slide'} className={inspectorTab === 'slide' ? 'is-active' : ''} onClick={() => setInspectorTab('slide')}>
                Slide
              </button>
              <button type="button" role="tab" aria-selected={inspectorTab === 'theme'} className={inspectorTab === 'theme' ? 'is-active' : ''} onClick={() => setInspectorTab('theme')}>
                {tr(language, { ro: 'Temă', it: 'Tema', en: 'Theme' })}
              </button>
            </div>

            {inspectorTab === 'element' ? (
              selectedElement ? (
                <div className="sp-pres-insp-sections">
                  <div className="sp-pres-insp-sec">
                    <div className="sp-pres-insp-row-head">
                      <span className="sp-pres-insp-label">
                        {selectedElement.kind === 'text'
                          ? tr(language, { ro: 'Element Text', it: 'Elemento testo', en: 'Text element' })
                          : selectedElement.kind === 'image'
                            ? tr(language, { ro: 'Imagine', it: 'Immagine', en: 'Image' })
                            : selectedElement.kind === 'table'
                              ? tr(language, { ro: 'Tabel', it: 'Tabella', en: 'Table' })
                              : tr(language, { ro: 'Formă', it: 'Forma', en: 'Shape' })}
                      </span>
                      <div className="sp-pres-inline-icons">
                        <button type="button" className="sp-icon-btn" title={tr(language, { ro: 'Adu în față', it: 'Porta avanti', en: 'Bring forward' })} onClick={() => commit(moveElementLayer(deck, activeSlide.id, selectedElement.id, 'forward'))}><ArrowUp size={13} /></button>
                        <button type="button" className="sp-icon-btn" title={tr(language, { ro: 'Trimite în spate', it: 'Porta indietro', en: 'Send backward' })} onClick={() => commit(moveElementLayer(deck, activeSlide.id, selectedElement.id, 'backward'))}><ArrowDown size={13} /></button>
                        <button
                          type="button"
                          className="sp-icon-btn"
                          title={tr(language, { ro: 'Duplică', it: 'Duplica', en: 'Duplicate' })}
                          onClick={() => {
                            const res = duplicateSlideElement(deck, activeSlide.id, selectedElement.id);
                            if (res.element) { commit(res.deck); setSelectedElId(res.element.id); }
                          }}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          className="sp-icon-btn"
                          title={tr(language, { ro: 'Șterge', it: 'Elimina', en: 'Delete' })}
                          onClick={() => { commit(deleteSlideElement(deck, activeSlide.id, selectedElement.id)); setSelectedElId(''); setInspectorTab('slide'); }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {/* 6-way Slide Alignment Bar */}
                    <div className="sp-pres-align-bar">
                      {([
                        ['left', <AlignHorizontalJustifyStart size={12} />, tr(language, { ro: 'Aliniază stânga', it: 'Allinea a sinistra', en: 'Align left' })],
                        ['center-h', <AlignHorizontalJustifyCenter size={12} />, tr(language, { ro: 'Centrează orizontal', it: 'Centra orizzontalmente', en: 'Center horizontally' })],
                        ['right', <AlignHorizontalJustifyEnd size={12} />, tr(language, { ro: 'Aliniază dreapta', it: 'Allinea a destra', en: 'Align right' })],
                        ['top', <AlignVerticalJustifyStart size={12} />, tr(language, { ro: 'Aliniază sus', it: 'Allinea in alto', en: 'Align top' })],
                        ['center-v', <AlignVerticalJustifyCenter size={12} />, tr(language, { ro: 'Centrează vertical', it: 'Centra verticalmente', en: 'Center vertically' })],
                        ['bottom', <AlignVerticalJustifyEnd size={12} />, tr(language, { ro: 'Aliniază jos', it: 'Allinea in basso', en: 'Align bottom' })],
                      ] as Array<[SlideElementAlignment, React.ReactNode, string]>).map(([mode, icon, label]) => (
                        <button key={mode} type="button" title={label} onClick={() => commit(alignElementOnSlide(deck, activeSlide.id, selectedElement.id, mode))}>
                          {icon}
                        </button>
                      ))}
                    </div>

                    {/* Precision Geometry */}
                    <div className="sp-pres-num-grid">
                      <label className="sp-pres-num-field"><span>X</span><input type="number" step={1} value={selectedElement.xPct} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { xPct: Number(e.target.value) }))} /><em>%</em></label>
                      <label className="sp-pres-num-field"><span>Y</span><input type="number" step={1} value={selectedElement.yPct} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { yPct: Number(e.target.value) }))} /><em>%</em></label>
                      <label className="sp-pres-num-field"><span>W</span><input type="number" step={1} value={selectedElement.wPct} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { wPct: Number(e.target.value) }))} /><em>%</em></label>
                      <label className="sp-pres-num-field"><span>H</span><input type="number" step={1} value={selectedElement.hPct} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { hPct: Number(e.target.value) }))} /><em>%</em></label>
                    </div>
                  </div>

                  {selectedElement.kind === 'text' && (
                    <div className="sp-pres-insp-sec">
                      <span className="sp-pres-insp-label">{tr(language, { ro: 'Tipografie', it: 'Tipografia', en: 'Typography' })}</span>
                      <SapiraSelect
                        className="is-compact"
                        value={selectedElement.fontFamily || ''}
                        ariaLabel="Font family"
                        options={fontOptions}
                        onChange={(val) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fontFamily: val || undefined }))}
                      />
                      <div className="sp-pres-num-grid">
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Mărime', it: 'Dim.', en: 'Size' })}</span>
                          <input type="number" min={8} max={144} step={2} value={selectedElement.fontSizePt} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fontSizePt: Number(e.target.value) }))} />
                          <em>pt</em>
                        </label>
                        <label className="sp-pres-color-field">
                          <span>{tr(language, { ro: 'Culoare', it: 'Colore', en: 'Color' })}</span>
                          <input type="color" value={selectedElement.color || currentTheme.ink} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { color: e.target.value }))} />
                        </label>
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Interlinie', it: 'Interlinea', en: 'Leading' })}</span>
                          <input type="number" min={0.9} max={2.4} step={0.05} value={selectedElement.lineHeight ?? 1.35} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { lineHeight: Number(e.target.value) }))} />
                        </label>
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Spațiere', it: 'Tracking', en: 'Tracking' })}</span>
                          <input type="number" min={-0.08} max={0.35} step={0.01} value={selectedElement.letterSpacingEm ?? 0} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { letterSpacingEm: Number(e.target.value) }))} />
                          <em>em</em>
                        </label>
                      </div>
                      <div className="sp-pres-style-row">
                        <button type="button" className={selectedElement.fontWeight === 700 ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fontWeight: selectedElement.fontWeight === 700 ? 400 : 700 }))}><Bold size={13} /></button>
                        <button type="button" className={selectedElement.italic ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { italic: !selectedElement.italic }))}><Italic size={13} /></button>
                        <button type="button" className={selectedElement.underline ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { underline: !selectedElement.underline }))}><Underline size={13} /></button>
                        <span className="sp-pres-vdiv" aria-hidden="true" />
                        <button type="button" className={selectedElement.align === 'left' ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { align: 'left' }))}><AlignLeft size={13} /></button>
                        <button type="button" className={selectedElement.align === 'center' ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { align: 'center' }))}><AlignCenter size={13} /></button>
                        <button type="button" className={selectedElement.align === 'right' ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { align: 'right' }))}><AlignRight size={13} /></button>
                      </div>
                      <div className="sp-pres-seg is-3">
                        {([
                          ['none', tr(language, { ro: 'Normal', it: 'Normale', en: 'Plain' })],
                          ['bullet', tr(language, { ro: '• Listă', it: '• Puntato', en: '• Bullets' })],
                          ['numbered', tr(language, { ro: '1. Num.', it: '1. Num.', en: '1. Num.' })],
                        ] as Array<[SlideListStyle, string]>).map(([ls, lbl]) => (
                          <button key={ls} type="button" className={(selectedElement.listStyle || 'none') === ls ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { listStyle: ls }))}>{lbl}</button>
                        ))}
                      </div>
                      <span className="sp-pres-insp-label" style={{ marginTop: 4 }}>{tr(language, { ro: 'Bordură casetă', it: 'Bordo casella', en: 'Box border' })}</span>
                      <div className="sp-pres-num-grid">
                        <label className="sp-pres-color-field">
                          <span>{tr(language, { ro: 'Culoare', it: 'Colore', en: 'Color' })}</span>
                          <input type="color" value={selectedElement.borderColor || currentTheme.accent} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { borderColor: e.target.value, borderWidth: selectedElement.borderWidth || 2 }))} />
                        </label>
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Grosime', it: 'Spessore', en: 'Width' })}</span>
                          <input type="number" min={0} max={12} step={1} value={selectedElement.borderWidth || 0} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { borderWidth: Number(e.target.value) }))} />
                          <em>px</em>
                        </label>
                      </div>
                      {(selectedElement.borderWidth || 0) > 0 && (
                        <div className="sp-pres-seg is-3">
                          {(['solid', 'dashed', 'dotted'] as SlideStrokeStyle[]).map((st) => (
                            <button key={st} type="button" className={(selectedElement.borderStyle || 'solid') === st ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { borderStyle: st }))}>
                              {st === 'solid' ? '———' : st === 'dashed' ? '- - -' : '·····'}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {selectedElement.kind === 'image' && (
                    <div className="sp-pres-insp-sec">
                      <span className="sp-pres-insp-label">{tr(language, { ro: 'Imagine', it: 'Immagine', en: 'Image' })}</span>
                      <div className="sp-pres-seg">
                        {(['contain', 'cover'] as SlideImageFit[]).map((m) => (
                          <button key={m} type="button" className={selectedElement.fitMode === m ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fitMode: m }))}>
                            {m === 'contain' ? 'Contain' : 'Cover'}
                          </button>
                        ))}
                      </div>
                      <div className="sp-pres-num-grid">
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Colțuri', it: 'Raggio', en: 'Radius' })}</span>
                          <input type="number" min={0} max={120} step={4} value={selectedElement.borderRadiusPx || 0} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { borderRadiusPx: Number(e.target.value) }))} />
                          <em>px</em>
                        </label>
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Opacitate', it: 'Opacità', en: 'Opacity' })}</span>
                          <input type="number" min={5} max={100} step={5} value={Math.round((selectedElement.opacity ?? 1) * 100)} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { opacity: Number(e.target.value) / 100 }))} />
                          <em>%</em>
                        </label>
                      </div>
                      <span className="sp-pres-insp-label" style={{ marginTop: 4 }}>{tr(language, { ro: 'Bordură imagine', it: 'Bordo immagine', en: 'Image border' })}</span>
                      <div className="sp-pres-num-grid">
                        <label className="sp-pres-color-field">
                          <span>{tr(language, { ro: 'Culoare', it: 'Colore', en: 'Color' })}</span>
                          <input type="color" value={selectedElement.borderColor || currentTheme.accent} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { borderColor: e.target.value, borderWidth: selectedElement.borderWidth || 2 }))} />
                        </label>
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Grosime', it: 'Spessore', en: 'Width' })}</span>
                          <input type="number" min={0} max={16} step={1} value={selectedElement.borderWidth || 0} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { borderWidth: Number(e.target.value) }))} />
                          <em>px</em>
                        </label>
                      </div>
                      {(selectedElement.borderWidth || 0) > 0 && (
                        <div className="sp-pres-seg is-3">
                          {(['solid', 'dashed', 'dotted'] as SlideStrokeStyle[]).map((st) => (
                            <button key={st} type="button" className={(selectedElement.borderStyle || 'solid') === st ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { borderStyle: st }))}>
                              {st === 'solid' ? '———' : st === 'dashed' ? '- - -' : '·····'}
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        className="sp-btn is-sm"
                        onClick={() => {
                          pickImageForBgRef.current = false;
                          replaceImageElIdRef.current = selectedElement.id;
                          imageInputRef.current?.click();
                        }}
                      >
                        <RefreshCw size={12} />{tr(language, { ro: 'Înlocuiește imaginea', it: 'Sostituisci immagine', en: 'Replace image' })}
                      </button>
                      <button
                        type="button"
                        className="sp-btn is-sm"
                        onClick={() => {
                          commit(setImageElementAsSlideBackground(deck, activeSlide.id, selectedElement.id, 0.25));
                          setSelectedElId('');
                          setInspectorTab('slide');
                        }}
                      >
                        <Wallpaper size={12} />{tr(language, { ro: 'Folosește ca fundal slide', it: 'Usa come sfondo slide', en: 'Use as slide background' })}
                      </button>
                    </div>
                  )}

                  {selectedElement.kind === 'table' && (
                    <div className="sp-pres-insp-sec">
                      <span className="sp-pres-insp-label">{tr(language, { ro: 'Structură tabel', it: 'Struttura tabella', en: 'Table structure' })}</span>
                      <div className="sp-pres-seg">
                        <button
                          type="button"
                          onClick={() => {
                            const cols = selectedElement.rows[0]?.length || 3;
                            commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { rows: [...selectedElement.rows, Array(cols).fill('')] }));
                          }}
                        >
                          + {tr(language, { ro: 'Rând', it: 'Riga', en: 'Row' })}
                        </button>
                        <button
                          type="button"
                          disabled={selectedElement.rows.length <= 1}
                          onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { rows: selectedElement.rows.slice(0, -1) }))}
                        >
                          − {tr(language, { ro: 'Rând', it: 'Riga', en: 'Row' })}
                        </button>
                        <button
                          type="button"
                          onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { rows: selectedElement.rows.map((r, ri) => [...r, ri === 0 ? `Col ${r.length + 1}` : '']) }))}
                        >
                          + {tr(language, { ro: 'Coloană', it: 'Colonna', en: 'Column' })}
                        </button>
                        <button
                          type="button"
                          disabled={(selectedElement.rows[0]?.length || 1) <= 1}
                          onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { rows: selectedElement.rows.map((r) => r.slice(0, -1)) }))}
                        >
                          − {tr(language, { ro: 'Coloană', it: 'Colonna', en: 'Column' })}
                        </button>
                      </div>
                      <label className="sp-pres-check-row">
                        <input type="checkbox" checked={selectedElement.headerRow} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { headerRow: e.target.checked }))} />
                        <span>{tr(language, { ro: 'Rând antet evidențiat', it: 'Riga intestazione', en: 'Highlighted header row' })}</span>
                      </label>
                      <label className="sp-pres-num-field">
                        <span>{tr(language, { ro: 'Mărime text', it: 'Dim. testo', en: 'Font size' })}</span>
                        <input type="number" min={8} max={42} step={1} value={selectedElement.fontSizePt} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fontSizePt: Number(e.target.value) }))} />
                        <em>pt</em>
                      </label>
                    </div>
                  )}

                  {selectedElement.kind === 'shape' && (
                    <div className="sp-pres-insp-sec">
                      <span className="sp-pres-insp-label">{tr(language, { ro: 'Tip formă / linie', it: 'Tipo forma / linea', en: 'Shape / Line type' })}</span>
                      <div className="sp-pres-shape-grid is-insp">
                        {SHAPE_ITEMS.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`sp-pres-shape-btn is-mini${selectedElement.shape === item.id ? ' is-active' : ''}`}
                            title={tr(language, { ro: item.ro, it: item.it, en: item.en })}
                            onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, {
                              shape: item.id,
                              fillTransparent: item.id === 'frame' ? true : selectedElement.fillTransparent,
                              strokeStyle: item.id === 'divider-dashed' ? 'dashed' : selectedElement.strokeStyle,
                            }))}
                          >
                            <span className="sp-pres-shape-ico"><ShapeSvg shape={item.id} fill="currentColor" stroke="currentColor" strokeWidth={5} preview /></span>
                          </button>
                        ))}
                      </div>

                      <span className="sp-pres-insp-label" style={{ marginTop: 4 }}>{tr(language, { ro: 'Umplere & Bordură', it: 'Riempimento e bordo', en: 'Fill & Border' })}</span>
                      <label className="sp-pres-check-row">
                        <input type="checkbox" checked={Boolean(selectedElement.fillTransparent)} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fillTransparent: e.target.checked }))} />
                        <span>{tr(language, { ro: 'Fără umplere (doar contur)', it: 'Senza riempimento (solo bordo)', en: 'No fill (outline only)' })}</span>
                      </label>
                      <div className="sp-pres-num-grid">
                        <label className="sp-pres-color-field">
                          <span>{tr(language, { ro: 'Umplere', it: 'Riempimento', en: 'Fill' })}</span>
                          <input type="color" value={selectedElement.fill} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { fill: e.target.value, fillTransparent: false }))} />
                        </label>
                        <label className="sp-pres-color-field">
                          <span>{tr(language, { ro: 'Bordură', it: 'Bordo', en: 'Stroke' })}</span>
                          <input type="color" value={selectedElement.stroke || currentTheme.accent} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { stroke: e.target.value, strokeWidth: selectedElement.strokeWidth || 2 }))} />
                        </label>
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Grosime', it: 'Spessore', en: 'Width' })}</span>
                          <input type="number" min={0} max={16} step={1} value={selectedElement.strokeWidth || 0} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { strokeWidth: Number(e.target.value) }))} />
                          <em>px</em>
                        </label>
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Opacitate', it: 'Opacità', en: 'Opacity' })}</span>
                          <input type="number" min={5} max={100} step={5} value={Math.round((selectedElement.opacity ?? 1) * 100)} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { opacity: Number(e.target.value) / 100 }))} />
                          <em>%</em>
                        </label>
                      </div>
                      <div className="sp-pres-seg is-3">
                        {(['solid', 'dashed', 'dotted'] as SlideStrokeStyle[]).map((st) => (
                          <button key={st} type="button" className={(selectedElement.strokeStyle || 'solid') === st ? 'is-active' : ''} onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { strokeStyle: st }))}>
                            {st === 'solid' ? '———' : st === 'dashed' ? '- - -' : '·····'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedElement.kind === 'chart' && (
                    <div className="sp-pres-insp-sec">
                      <span className="sp-pres-insp-label">{tr(language, { ro: 'Tip grafic', it: 'Tipo grafico', en: 'Chart type' })}</span>
                      <div className="sp-pres-seg">
                        {CHART_ITEMS.map((ci) => (
                          <button
                            key={ci.id}
                            type="button"
                            className={selectedElement.chartKind === ci.id ? 'is-active' : ''}
                            onClick={() => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { chartKind: ci.id }))}
                          >
                            {tr(language, { ro: ci.ro, it: ci.it, en: ci.en })}
                          </button>
                        ))}
                      </div>
                      <label className="sp-pres-field">
                        <span>{tr(language, { ro: 'Titlu grafic', it: 'Titolo grafico', en: 'Chart title' })}</span>
                        <input
                          value={selectedElement.title || ''}
                          placeholder={tr(language, { ro: 'Ex. Evoluție vânzări', it: 'Es. Vendite', en: 'e.g. Revenue Growth' })}
                          onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { title: e.target.value }))}
                        />
                      </label>
                      <label className="sp-pres-check-row">
                        <input type="checkbox" checked={selectedElement.showValues !== false} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { showValues: e.target.checked }))} />
                        <span>{tr(language, { ro: 'Afișează valorile', it: 'Mostra valori', en: 'Show values' })}</span>
                      </label>
                      {(selectedElement.chartKind === 'pie' || selectedElement.chartKind === 'donut') && (
                        <label className="sp-pres-check-row">
                          <input type="checkbox" checked={Boolean(selectedElement.showLegend)} onChange={(e) => commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { showLegend: e.target.checked }))} />
                          <span>{tr(language, { ro: 'Afișează legenda', it: 'Mostra legenda', en: 'Show legend' })}</span>
                        </label>
                      )}
                      <div className="sp-pres-insp-row-head" style={{ marginTop: 4 }}>
                        <span className="sp-pres-insp-label">{tr(language, { ro: 'Date grafic', it: 'Dati grafico', en: 'Chart data' })}</span>
                        <button
                          type="button"
                          className="sp-pres-ghost-btn"
                          style={{ height: 22, fontSize: '.64rem' }}
                          onClick={() => {
                            const nextData = [...selectedElement.data, { label: `S${selectedElement.data.length + 1}`, value: 50 }];
                            commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { data: nextData }));
                          }}
                        >
                          <Plus size={11} />{tr(language, { ro: 'Punct', it: 'Dato', en: 'Point' })}
                        </button>
                      </div>
                      <div className="sp-pres-chart-rows">
                        {selectedElement.data.map((pt, pi) => (
                          <div key={pi} className="sp-pres-chart-row">
                            <input
                              value={pt.label}
                              aria-label="Label"
                              onChange={(e) => {
                                const nextData = selectedElement.data.map((d, i) => (i === pi ? { ...d, label: e.target.value } : d));
                                commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { data: nextData }));
                              }}
                            />
                            <input
                              type="number"
                              value={pt.value}
                              aria-label="Value"
                              onChange={(e) => {
                                const nextData = selectedElement.data.map((d, i) => (i === pi ? { ...d, value: Number(e.target.value) || 0 } : d));
                                commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { data: nextData }));
                              }}
                            />
                            <button
                              type="button"
                              className="sp-icon-btn"
                              disabled={selectedElement.data.length <= 1}
                              onClick={() => {
                                const nextData = selectedElement.data.filter((_, i) => i !== pi);
                                commit(updateSlideElement(deck, activeSlide.id, selectedElement.id, { data: nextData }));
                              }}
                            >
                              <X size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="sp-pres-insp-empty">
                  <p>{tr(language, { ro: 'Selectează un element de pe slide pentru a-i edita poziția, tipografia sau stilul.', it: 'Seleziona un elemento sulla slide per modificarlo.', en: 'Select an element on the slide to edit its position, typography, or style.' })}</p>
                </div>
              )
            ) : inspectorTab === 'slide' ? (
              <div className="sp-pres-insp-sections">
                <div className="sp-pres-insp-sec">
                  <div className="sp-pres-insp-row-head">
                    <span className="sp-pres-insp-label">{tr(language, { ro: `Slide ${activeSlideIndex + 1} · Layout`, it: `Slide ${activeSlideIndex + 1} · Layout`, en: `Slide ${activeSlideIndex + 1} · Layout` })}</span>
                    <div className="sp-pres-inline-icons">
                      <button type="button" className="sp-icon-btn" title={activeSlide.hidden ? tr(language, { ro: 'Arată slide', it: 'Mostra slide', en: 'Show slide' }) : tr(language, { ro: 'Ascunde la prezentare', it: 'Nascondi slide', en: 'Hide slide' })} onClick={() => commit(updateSlide(deck, activeSlide.id, { hidden: !activeSlide.hidden }))}>
                        {activeSlide.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                      <button
                        type="button"
                        className="sp-icon-btn"
                        title={tr(language, { ro: 'Duplică slide', it: 'Duplica slide', en: 'Duplicate slide' })}
                        onClick={() => {
                          const res = duplicateSlide(deck, activeSlide.id);
                          if (res.slide) { commit(res.deck); setActiveSlideId(res.slide.id); }
                        }}
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        className="sp-icon-btn"
                        disabled={deck.slides.length <= 1}
                        title={tr(language, { ro: 'Șterge slide', it: 'Elimina slide', en: 'Delete slide' })}
                        onClick={() => {
                          const next = deleteSlide(deck, activeSlide.id);
                          commit(next);
                          setActiveSlideId(next.slides[Math.max(0, activeSlideIndex - 1)]?.id || '');
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="sp-pres-layout-grid">
                    {LAYOUT_LIST.map((lay) => (
                      <button
                        key={lay}
                        type="button"
                        className={`sp-pres-layout-card${activeSlide.layout === lay ? ' is-active' : ''}`}
                        onClick={() => handleApplyLayout(lay)}
                      >
                        <LayoutWireframe layout={lay} />
                        <span>{layoutLabel(lay, language)}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Slide Background Section */}
                <div className="sp-pres-insp-sec">
                  <span className="sp-pres-insp-label">{tr(language, { ro: 'Fundal slide', it: 'Sfondo slide', en: 'Slide background' })}</span>
                  <div className="sp-pres-seg is-4">
                    <button type="button" className={bgMode === 'theme' ? 'is-active' : ''} onClick={() => commit(updateSlide(deck, activeSlide.id, { backgroundOverride: undefined, backgroundGradient: undefined, backgroundImage: undefined }))}>{tr(language, { ro: 'Temă deck', it: 'Tema deck', en: 'Deck' })}</button>
                    <button type="button" className={bgMode === 'solid' ? 'is-active' : ''} onClick={() => commit(updateSlide(deck, activeSlide.id, { backgroundOverride: activeSlide.backgroundOverride || currentTheme.surface, backgroundGradient: undefined, backgroundImage: undefined }))}>{tr(language, { ro: 'Solid', it: 'Unito', en: 'Solid' })}</button>
                    <button type="button" className={bgMode === 'gradient' ? 'is-active' : ''} onClick={() => commit(updateSlide(deck, activeSlide.id, { backgroundOverride: undefined, backgroundImage: undefined, backgroundGradient: activeSlide.backgroundGradient || { ...currentTheme.gradientPresets[0] } }))}>Grad.</button>
                    <button
                      type="button"
                      className={bgMode === 'image' ? 'is-active' : ''}
                      onClick={() => {
                        if (activeSlide.backgroundImage) return;
                        pickImageForBgRef.current = true;
                        replaceImageElIdRef.current = '';
                        imageInputRef.current?.click();
                      }}
                    >
                      {tr(language, { ro: 'Img', it: 'Img', en: 'Img' })}
                    </button>
                  </div>

                  {bgMode === 'solid' && (
                    <label className="sp-pres-color-field">
                      <span>{tr(language, { ro: 'Culoare fundal', it: 'Colore sfondo', en: 'Background color' })}</span>
                      <input type="color" value={activeSlide.backgroundOverride || currentTheme.background} onChange={(e) => commit(updateSlide(deck, activeSlide.id, { backgroundOverride: e.target.value, backgroundGradient: undefined, backgroundImage: undefined }))} />
                    </label>
                  )}

                  {bgMode === 'gradient' && activeSlide.backgroundGradient && (
                    <>
                      <div className="sp-pres-num-grid">
                        <label className="sp-pres-color-field">
                          <span>{tr(language, { ro: 'Start', it: 'Inizio', en: 'From' })}</span>
                          <input type="color" value={activeSlide.backgroundGradient.from} onChange={(e) => commit(updateSlide(deck, activeSlide.id, { backgroundGradient: { ...activeSlide.backgroundGradient!, from: e.target.value } }))} />
                        </label>
                        <label className="sp-pres-color-field">
                          <span>{tr(language, { ro: 'Final', it: 'Fine', en: 'To' })}</span>
                          <input type="color" value={activeSlide.backgroundGradient.to} onChange={(e) => commit(updateSlide(deck, activeSlide.id, { backgroundGradient: { ...activeSlide.backgroundGradient!, to: e.target.value } }))} />
                        </label>
                      </div>
                      <label className="sp-pres-num-field">
                        <span>{tr(language, { ro: 'Unghi', it: 'Angolo', en: 'Angle' })}</span>
                        <input type="number" min={0} max={360} step={15} value={activeSlide.backgroundGradient.angleDeg} onChange={(e) => commit(updateSlide(deck, activeSlide.id, { backgroundGradient: { ...activeSlide.backgroundGradient!, angleDeg: Number(e.target.value) } }))} />
                        <em>°</em>
                      </label>
                    </>
                  )}

                  {bgMode === 'image' && activeSlide.backgroundImage && (
                    <>
                      <div className="sp-pres-seg">
                        {(['cover', 'contain'] as SlideImageFit[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            className={activeSlide.backgroundImage?.fitMode === m ? 'is-active' : ''}
                            onClick={() => commit(updateSlide(deck, activeSlide.id, { backgroundImage: { ...activeSlide.backgroundImage!, fitMode: m } }))}
                          >
                            {m === 'cover' ? 'Cover' : 'Contain'}
                          </button>
                        ))}
                      </div>
                      <div className="sp-pres-num-grid">
                        <label className="sp-pres-color-field">
                          <span>{tr(language, { ro: 'Filtru', it: 'Velo', en: 'Scrim' })}</span>
                          <input
                            type="color"
                            value={activeSlide.backgroundImage.overlayColor || currentTheme.background}
                            onChange={(e) => commit(updateSlide(deck, activeSlide.id, { backgroundImage: { ...activeSlide.backgroundImage!, overlayColor: e.target.value } }))}
                          />
                        </label>
                        <label className="sp-pres-num-field">
                          <span>{tr(language, { ro: 'Opacitate', it: 'Opacità', en: 'Opacity' })}</span>
                          <input
                            type="number"
                            min={0}
                            max={85}
                            step={5}
                            value={Math.round((activeSlide.backgroundImage.overlayOpacity ?? 0) * 100)}
                            onChange={(e) => commit(updateSlide(deck, activeSlide.id, { backgroundImage: { ...activeSlide.backgroundImage!, overlayOpacity: Math.max(0, Math.min(0.85, Number(e.target.value) / 100)) } }))}
                          />
                          <em>%</em>
                        </label>
                      </div>
                      <button
                        type="button"
                        className="sp-btn is-sm"
                        onClick={() => {
                          pickImageForBgRef.current = true;
                          replaceImageElIdRef.current = '';
                          imageInputRef.current?.click();
                        }}
                      >
                        <RefreshCw size={12} />{tr(language, { ro: 'Schimbă imaginea fundal', it: 'Cambia immagine sfondo', en: 'Change background image' })}
                      </button>
                    </>
                  )}

                  {bgMode !== 'theme' && (
                    <button type="button" className="sp-btn is-sm" onClick={() => commit(applyBackgroundToAllSlides(deck, activeSlide.id))}>
                      {tr(language, { ro: 'Aplică tuturor slide-urilor', it: 'Applica a tutte le slide', en: 'Apply to all slides' })}
                    </button>
                  )}
                </div>

                {/* Elements Layer List */}
                <div className="sp-pres-insp-sec">
                  <div className="sp-pres-insp-row-head">
                    <span className="sp-pres-insp-label"><Layers size={11} style={{ marginRight: 4, verticalAlign: -1 }} />{tr(language, { ro: 'Elemente', it: 'Elementi', en: 'Elements' })}</span>
                    <small className="sp-pres-muted">{activeSlide.elements.length}</small>
                  </div>
                  <div className="sp-pres-layer-list">
                    {[...activeSlide.elements].reverse().map((el) => (
                      <button key={el.id} type="button" className="sp-pres-layer-item" onClick={() => { setSelectedElId(el.id); setInspectorTab('element'); }}>
                        {el.kind === 'text' ? <Type size={11} /> : el.kind === 'image' ? <ImageIcon size={11} /> : el.kind === 'table' ? <Table2 size={11} /> : <Square size={11} />}
                        <span>
                          {el.kind === 'text'
                            ? (el.text.trim().slice(0, 26) || placeholderForRole(el.role, language))
                            : el.kind === 'image'
                              ? (el.alt || tr(language, { ro: 'Imagine', it: 'Immagine', en: 'Image' }))
                              : el.kind === 'table'
                                ? `${tr(language, { ro: 'Tabel', it: 'Tabella', en: 'Table' })} ${el.rows.length}×${el.rows[0]?.length || 0}`
                                : el.kind === 'chart'
                                  ? (el.title?.trim() || el.chartKind)
                                  : el.shape}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Theme & Deck Tab */
              <div className="sp-pres-insp-sections">
                <div className="sp-pres-insp-sec">
                  <span className="sp-pres-insp-label">{tr(language, { ro: 'Teme editoriale', it: 'Temi editoriali', en: 'Editorial themes' })}</span>
                  <div className="sp-pres-theme-gallery">
                    {THEME_IDS.map((tid) => {
                      const t = PRESENTATION_THEMES[tid];
                      return (
                        <button
                          key={tid}
                          type="button"
                          className={`sp-pres-theme-swatch${deck.themeId === tid ? ' is-active' : ''}`}
                          onClick={() => commit(updateDeckMeta(deck, { themeId: tid }))}
                        >
                          <span className="sp-pres-swatch-preview" style={{ background: t.background, borderColor: t.accent }}>
                            <i style={{ background: t.accent }} />
                            <b style={{ color: t.ink, fontFamily: t.displayFont }}>Aa</b>
                          </span>
                          <small>{themeLabel(tid, language)}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="sp-pres-insp-sec">
                  <span className="sp-pres-insp-label">{tr(language, { ro: 'Format & Detalii', it: 'Formato e dettagli', en: 'Format & Details' })}</span>
                  <div className="sp-pres-seg">
                    <button type="button" className={deck.aspectRatio === '16:9' ? 'is-active' : ''} onClick={() => commit(updateDeckMeta(deck, { aspectRatio: '16:9' }))}>16:9 Widescreen</button>
                    <button type="button" className={deck.aspectRatio === '4:3' ? 'is-active' : ''} onClick={() => commit(updateDeckMeta(deck, { aspectRatio: '4:3' }))}>4:3 Classic</button>
                  </div>
                  <label className="sp-pres-field">
                    <span>{tr(language, { ro: 'Autor', it: 'Autore', en: 'Author' })}</span>
                    <input value={deck.author} onChange={(e) => commit(updateDeckMeta(deck, { author: e.target.value }))} />
                  </label>
                </div>

                {/* Phase 3: Footer, Slide Numbers & Transition */}
                <div className="sp-pres-insp-sec">
                  <span className="sp-pres-insp-label">{tr(language, { ro: 'Subsol & Prezentare', it: 'Piè di pagina e presentazione', en: 'Footer & Presentation' })}</span>
                  <label className="sp-pres-field">
                    <span>{tr(language, { ro: 'Text subsol', it: 'Testo piè di pagina', en: 'Footer text' })}</span>
                    <input
                      maxLength={80}
                      value={deck.footerText || ''}
                      placeholder={tr(language, { ro: 'Ex. Confidențial · 2026', it: 'Es. Riservato · 2026', en: 'e.g. Confidential · 2026' })}
                      onChange={(e) => commit(updateDeckMeta(deck, { footerText: e.target.value }))}
                    />
                  </label>
                  <label className="sp-pres-check-row">
                    <input type="checkbox" checked={Boolean(deck.showSlideNumbers)} onChange={(e) => commit(updateDeckMeta(deck, { showSlideNumbers: e.target.checked }))} />
                    <span>{tr(language, { ro: 'Afișează numărul slide-ului', it: 'Mostra numero slide', en: 'Show slide numbers' })}</span>
                  </label>
                  <label className="sp-pres-check-row">
                    <input type="checkbox" checked={deck.hideFooterOnTitle !== false} onChange={(e) => commit(updateDeckMeta(deck, { hideFooterOnTitle: e.target.checked }))} />
                    <span>{tr(language, { ro: 'Ascunde pe slide-ul de titlu', it: 'Nascondi sulla prima slide', en: 'Hide on title slide' })}</span>
                  </label>
                  <div className="sp-pres-field">
                    <span>{tr(language, { ro: 'Tranziție slide', it: 'Transizione slide', en: 'Slide transition' })}</span>
                    <div className="sp-pres-seg is-3">
                      {([
                        ['none', tr(language, { ro: 'Fără', it: 'Nessuna', en: 'None' })],
                        ['fade', 'Fade'],
                        ['slide', tr(language, { ro: 'Glisare', it: 'Scorrimento', en: 'Slide' })],
                      ] as Array<[SlideTransitionKind, string]>).map(([trKind, lbl]) => (
                        <button
                          key={trKind}
                          type="button"
                          className={(deck.transition || 'none') === trKind ? 'is-active' : ''}
                          onClick={() => commit(updateDeckMeta(deck, { transition: trKind }))}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Phase 3: Fullscreen Slideshow & Presenter Console Overlay */}
      {presentIndex !== null && visibleSlidesForShow[presentIndex] && (
        <div
          className={`sp-pres-slideshow${presenterConsole ? ' is-presenter' : ''}`}
          onClick={() => {
            if (presentBlackout !== 'none') setPresentBlackout('none');
            else if (!presenterConsole && !presentGridOpen) {
              setPresentIndex((i) => (i !== null && i + 1 < visibleSlidesForShow.length ? i + 1 : i));
            }
          }}
        >
          {presentBlackout !== 'none' ? (
            <div className={`sp-pres-blackout is-${presentBlackout}`}>
              <span>{tr(language, { ro: 'Apasă orice tastă sau click pentru a reveni', it: 'Premi un tasto o clicca per tornare', en: 'Press any key or click to resume' })}</span>
            </div>
          ) : presentGridOpen ? (
            <div className="sp-pres-show-grid-wrap" onClick={(e) => e.stopPropagation()}>
              <div className="sp-pres-show-grid">
                {visibleSlidesForShow.map((s, si) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`sp-pres-show-grid-item${si === presentIndex ? ' is-active' : ''}`}
                    onClick={() => { setPresentIndex(si); setPresentGridOpen(false); }}
                  >
                    <SlideSurface slide={s} themeId={deck.themeId} aspectRatio={deck.aspectRatio} widthPx={220} language={language} assets={deck.assets} slideNumber={si + 1} totalSlides={visibleSlidesForShow.length} footerText={deck.footerText} showSlideNumbers={deck.showSlideNumbers} hideFooterOnTitle={deck.hideFooterOnTitle} />
                    <span>{si + 1}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : presenterConsole ? (
            <div className="sp-pres-console-layout" onClick={(e) => e.stopPropagation()}>
              <div className="sp-pres-console-main">
                <div key={visibleSlidesForShow[presentIndex].id} className={`sp-pres-transition-${deck.transition || 'none'}`}>
                  <SlideSurface
                    slide={visibleSlidesForShow[presentIndex]}
                    themeId={deck.themeId}
                    aspectRatio={deck.aspectRatio}
                    widthPx={Math.min(Math.floor(window.innerWidth * 0.58), Math.floor(window.innerHeight * 0.72 * (canvasDims.width / canvasDims.height)))}
                    language={language}
                    assets={deck.assets}
                    slideNumber={presentIndex + 1}
                    totalSlides={visibleSlidesForShow.length}
                    footerText={deck.footerText}
                    showSlideNumbers={deck.showSlideNumbers}
                    hideFooterOnTitle={deck.hideFooterOnTitle}
                  />
                </div>
              </div>
              <aside className="sp-pres-console-side">
                <div className="sp-pres-console-timer">
                  <strong>{formatTimer(timerSec)}</strong>
                  <div>
                    <button type="button" onClick={() => setTimerRunning((r) => !r)} title={timerRunning ? 'Pause' : 'Start'}>
                      {timerRunning ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                    <button type="button" onClick={() => setTimerSec(0)} title="Reset"><RotateCcw size={14} /></button>
                  </div>
                </div>
                <div className="sp-pres-console-next">
                  <span>{tr(language, { ro: 'Slide următor', it: 'Slide successiva', en: 'Next slide' })}</span>
                  {visibleSlidesForShow[presentIndex + 1] ? (
                    <SlideSurface
                      slide={visibleSlidesForShow[presentIndex + 1]}
                      themeId={deck.themeId}
                      aspectRatio={deck.aspectRatio}
                      widthPx={260}
                      language={language}
                      assets={deck.assets}
                      slideNumber={presentIndex + 2}
                      totalSlides={visibleSlidesForShow.length}
                      footerText={deck.footerText}
                      showSlideNumbers={deck.showSlideNumbers}
                      hideFooterOnTitle={deck.hideFooterOnTitle}
                    />
                  ) : (
                    <div className="sp-pres-console-end">{tr(language, { ro: 'Sfârșitul prezentării', it: 'Fine presentazione', en: 'End of presentation' })}</div>
                  )}
                </div>
                <div className="sp-pres-console-notes">
                  <span>{tr(language, { ro: 'Note prezentator', it: 'Note relatore', en: 'Speaker notes' })}</span>
                  <p>{visibleSlidesForShow[presentIndex].notes.trim() || tr(language, { ro: 'Fără note pentru acest slide.', it: 'Nessuna nota per questa slide.', en: 'No notes for this slide.' })}</p>
                </div>
              </aside>
            </div>
          ) : (
            <div className="sp-pres-slideshow-stage">
              <div key={visibleSlidesForShow[presentIndex].id} className={`sp-pres-transition-${deck.transition || 'none'}`}>
                <SlideSurface
                  slide={visibleSlidesForShow[presentIndex]}
                  themeId={deck.themeId}
                  aspectRatio={deck.aspectRatio}
                  widthPx={Math.min(Math.floor(window.innerWidth * 0.94), Math.floor(window.innerHeight * 0.88 * (canvasDims.width / canvasDims.height)))}
                  language={language}
                  assets={deck.assets}
                  slideNumber={presentIndex + 1}
                  totalSlides={visibleSlidesForShow.length}
                  footerText={deck.footerText}
                  showSlideNumbers={deck.showSlideNumbers}
                  hideFooterOnTitle={deck.hideFooterOnTitle}
                />
              </div>
            </div>
          )}

          <div className="sp-pres-slideshow-hud" onClick={(e) => e.stopPropagation()}>
            <button type="button" disabled={presentIndex <= 0} onClick={() => setPresentIndex((i) => (i !== null && i > 0 ? i - 1 : i))}><ChevronLeft size={16} /></button>
            <span>{presentIndex + 1} / {visibleSlidesForShow.length}</span>
            <button type="button" disabled={presentIndex >= visibleSlidesForShow.length - 1} onClick={() => setPresentIndex((i) => (i !== null && i + 1 < visibleSlidesForShow.length ? i + 1 : i))}><ChevronRight size={16} /></button>
            <button type="button" className={presenterConsole ? 'is-active' : ''} title={tr(language, { ro: 'Consolă prezentator (P)', it: 'Vista relatore (P)', en: 'Presenter view (P)' })} onClick={() => setPresenterConsole((v) => !v)}><Monitor size={14} /></button>
            <button type="button" className={presentGridOpen ? 'is-active' : ''} title={tr(language, { ro: 'Grilă slide-uri (G)', it: 'Griglia slide (G)', en: 'Slide overview (G)' })} onClick={() => setPresentGridOpen((v) => !v)}><Grid size={14} /></button>
            <button type="button" title="Exit (Esc)" onClick={() => setPresentIndex(null)}><X size={15} /></button>
          </div>
        </div>
      )}
    </section>
  );
}
