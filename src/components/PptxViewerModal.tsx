import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  FolderOpen,
  MoreHorizontal,
  PanelLeft,
  Play,
  Presentation,
  Square,
  StickyNote,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { tr, type SapiraInterfaceMode, type SapiraLanguage } from '../utils/i18n';
import {
  detectMissingFonts,
  hydrateStoredCustomFonts,
  installCustomFontFile,
  isFontAvailable,
  removeCustomFont,
  type StoredCustomFont,
} from '../utils/fontLoader';
import { FONT_LIBRARY_CHANGE_EVENT } from '../utils/fontLibrary';
import { suggestFontFamily } from '../utils/fontLibrary';
import { parsePptxBuffer, type ParsedPptx, type PptxSlide } from '../utils/pptxParser';

export interface PptxDocumentSource {
  name: string;
  path?: string;
  data: Uint8Array;
}

interface PptxViewerModalProps {
  open: boolean;
  source: PptxDocumentSource | null;
  language: SapiraLanguage;
  interfaceMode?: SapiraInterfaceMode;
  onToggleInterfaceMode?: () => void;
  fontLoaderEnabled?: boolean;
  onOpenAnother: () => void;
  onReady?: () => void;
  onClose: () => void;
}

const brokenSymbolFontCache = new Map<string, boolean>();

/**
 * Detects decorative/demo fonts whose missing symbol glyphs (like '-' and '%')
 * both render the same placeholder/.notdef glyph (e.g. boxed "kk").
 */
function hasBrokenSymbolGlyphs(fontFamily?: string): boolean {
  if (!fontFamily) return false;
  const key = fontFamily.toLowerCase();
  const cached = brokenSymbolFontCache.get(key);
  if (cached !== undefined) return cached;

  try {
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 40;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    const drawChar = (ch: string): Uint8ClampedArray => {
      ctx.clearRect(0, 0, 40, 40);
      ctx.fillStyle = '#000';
      ctx.font = `28px "${fontFamily}", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, 2, 20);
      return ctx.getImageData(0, 0, 40, 40).data;
    };
    const d1 = drawChar('-');
    const d2 = drawChar('%');
    let diff = 0;
    for (let i = 3; i < d1.length; i += 4) {
      if (Math.abs(d1[i] - d2[i]) > 24) diff++;
    }
    const broken = diff < 8;
    brokenSymbolFontCache.set(key, broken);
    return broken;
  } catch {
    return false;
  }
}

function renderRunTextWithSymbolFallback(text: string, fontFamily?: string) {
  if (!fontFamily || !/[-–—%€$+×→]/.test(text) || !hasBrokenSymbolGlyphs(fontFamily)) {
    return text;
  }
  const parts = text.split(/([-–—%€$+×→]+)/g);
  return parts.map((part, idx) =>
    /^[-–—%€$+×→]+$/.test(part) ? (
      <span key={idx} style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', fontWeight: 700 }}>
        {part}
      </span>
    ) : (
      part
    )
  );
}

const SlideCanvas = memo(function SlideCanvas({
  slide,
  widthPt,
  heightPt,
  mini = false,
  zoom = 'fit',
  fontSubstitutions = {},
}: {
  slide: PptxSlide;
  widthPt: number;
  heightPt: number;
  mini?: boolean;
  zoom?: 'fit' | number;
  fontSubstitutions?: Record<string, string>;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(mini ? 0.16 : 0.85);

  useEffect(() => {
    if (!mini && typeof zoom === 'number') {
      setFitScale(zoom);
      return;
    }
    const el = hostRef.current?.parentElement || hostRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFitScale(Math.min(rect.width / widthPt, rect.height / heightPt));
      } else if (rect.width > 0) {
        setFitScale(rect.width / widthPt);
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [widthPt, heightPt, mini, zoom]);

  const isDarkBg =
    /^#([0-3]|4[0-5])/.test(slide.background.trim()) ||
    slide.background.toLowerCase().includes('#0') ||
    slide.background.toLowerCase().includes('#1');
  const defaultInk = isDarkBg ? '#f8fafc' : '#0f172a';
  const boxW = Math.max(1, Math.round(widthPt * fitScale));
  const boxH = Math.max(1, Math.round(heightPt * fitScale));

  return (
    <div
      ref={hostRef}
      className={`pptx-slide-surface ${mini ? 'is-mini' : ''}`}
      style={{
        width: `${boxW}px`,
        height: `${boxH}px`,
      }}
    >
      <div
        className="pptx-slide-native"
        style={{
          width: `${widthPt}px`,
          height: `${heightPt}px`,
          transform: `scale(${fitScale})`,
          transformOrigin: 'top left',
          background: slide.backgroundImage
            ? `url(${slide.backgroundImage}) center / cover no-repeat, ${slide.background}`
            : slide.background,
          color: defaultInk,
        }}
      >
        {slide.elements.map((el, i) => {
          const rotDeg = 'rotDeg' in el ? el.rotDeg : undefined;
          const posStyle: React.CSSProperties = {
            position: 'absolute',
            left: `${el.x}%`,
            top: `${el.y}%`,
            width: `${el.w}%`,
            height: `${el.h}%`,
            transform: rotDeg ? `rotate(${rotDeg}deg)` : undefined,
            transformOrigin: rotDeg ? 'center center' : undefined,
          };

          if (el.kind === 'image') {
            return (
              <img
                key={i}
                src={el.src}
                alt=""
                draggable={false}
                style={{ ...posStyle, objectFit: 'contain' }}
              />
            );
          }

          if (el.kind === 'table') {
            return (
              <div key={i} style={{ ...posStyle, overflow: 'hidden', padding: 4 }}>
                <table className="pptx-table" style={{ fontSize: '12px' }}>
                  <tbody>
                    {el.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} style={{ fontWeight: rIdx === 0 ? 700 : 400 }}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          const isBadge = Boolean(el.isBadge || el.borderRadius === '9999px');
          const justifyContent =
            el.vAlign === 'middle' || isBadge
              ? 'center'
              : el.vAlign === 'bottom'
                ? 'flex-end'
                : 'flex-start';

          return (
            <div
              key={i}
              style={{
                ...posStyle,
                backgroundColor: el.bgColor || 'transparent',
                border: el.borderColor ? `1px solid ${el.borderColor}` : undefined,
                borderRadius: el.borderRadius,
                padding: isBadge ? '0px' : '2px 5px',
                boxSizing: 'border-box',
                overflow: 'visible',
                display: 'flex',
                flexDirection: 'column',
                justifyContent,
                alignItems: isBadge ? 'center' : undefined,
                gap: isBadge ? '0px' : '3px',
              }}
            >
              {el.paragraphs.map((p, pIdx) => (
                <div
                  key={pIdx}
                  style={{
                    textAlign: isBadge ? 'center' : p.align,
                    paddingLeft: p.bullet ? `${14 + p.level * 14}px` : undefined,
                    position: 'relative',
                    lineHeight: isBadge ? 1 : 1.22,
                    whiteSpace: isBadge ? 'nowrap' : undefined,
                    wordBreak: isBadge ? 'normal' : 'break-word',
                  }}
                >
                  {p.bullet && (
                    <span
                      style={{
                        position: 'absolute',
                        left: `${p.level * 14}px`,
                        opacity: 0.75,
                      }}
                    >
                      •
                    </span>
                  )}
                {p.runs.map((run, rIdx) => {
                    const basePt = run.fontSizePt || 16;
                    const scaledPx = Math.max(9, basePt > 26 ? basePt * 0.84 : basePt * 0.94);
                  const renderedFont = run.fontFamily ? fontSubstitutions[run.fontFamily] || run.fontFamily : undefined;
                    return (
                      <span
                        key={rIdx}
                        style={{
                          fontWeight: run.bold ? 700 : 400,
                          fontStyle: run.italic ? 'italic' : 'normal',
                          color: run.color || defaultInk,
                          fontSize: `${scaledPx.toFixed(1)}px`,
                          fontFamily: renderedFont ? `"${renderedFont}", sans-serif` : undefined,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {renderRunTextWithSymbolFallback(run.text, renderedFont)}
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
});

const LazyThumbItem = memo(function LazyThumbItem({
  slide,
  widthPt,
  heightPt,
  active,
  fontRevision,
  fontSubstitutions,
  onSelect,
}: {
  slide: PptxSlide;
  widthPt: number;
  heightPt: number;
  active: boolean;
  fontRevision: number;
  fontSubstitutions: Record<string, string>;
  onSelect: (index: number) => void;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [visible, setVisible] = useState(slide.index < 8);

  useEffect(() => {
    if (visible) return;
    const el = btnRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '160px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (active) {
      btnRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [active]);

  const aspect = `${widthPt} / ${heightPt}`;
  return (
    <button
      ref={btnRef}
      type="button"
      className={`pptx-thumb-item ${active ? 'is-active' : ''}`}
      aria-current={active ? 'true' : undefined}
      onClick={() => onSelect(slide.index)}
    >
      <span className="pptx-thumb-num">{String(slide.index + 1).padStart(2, '0')}</span>
      <div className="pptx-thumb-frame" style={{ aspectRatio: aspect }}>
        {visible ? (
          <SlideCanvas
            key={`thumb-${slide.index}-f${fontRevision}`}
            slide={slide}
            widthPt={widthPt}
            heightPt={heightPt}
            mini
            fontSubstitutions={fontSubstitutions}
          />
        ) : (
          <div className="pptx-thumb-placeholder">{slide.index + 1}</div>
        )}
      </div>
    </button>
  );
});

function formatAspectLabel(widthPt: number, heightPt: number): string {
  const r = widthPt / Math.max(1, heightPt);
  if (Math.abs(r - 16 / 9) < 0.04) return '16:9';
  if (Math.abs(r - 4 / 3) < 0.04) return '4:3';
  if (Math.abs(r - 16 / 10) < 0.04) return '16:10';
  return `${Math.round(widthPt)}×${Math.round(heightPt)}`;
}

export function PptxViewerModal({
  open,
  source,
  language,
  interfaceMode = 'classic',
  onToggleInterfaceMode,
  fontLoaderEnabled = true,
  onOpenAnother,
  onReady,
  onClose,
}: PptxViewerModalProps) {
  const [parsed, setParsed] = useState<ParsedPptx | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [jumpText, setJumpText] = useState('1');
  const [showSidebar, setShowSidebar] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<null | 'notes' | 'fonts'>(null);
  const [zoomMode, setZoomMode] = useState<'fit' | '0.75' | '1' | '1.25'>('fit');
  const [missingFonts, setMissingFonts] = useState<string[]>([]);
  const [customFonts, setCustomFonts] = useState<StoredCustomFont[]>([]);
  const [fontTargetFamily, setFontTargetFamily] = useState<string | null>(null);
  const [fontStatusMsg, setFontStatusMsg] = useState<string | null>(null);
  const [fontRevision, setFontRevision] = useState(0);
  const [fontSubstitutions, setFontSubstitutions] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem('sapira.desk.font-substitutions.v1') || '{}') as Record<string, string>; }
    catch { return {}; }
  });
  const [autoPlaySec, setAutoPlaySec] = useState<0 | 5 | 10 | 15>(0);
  const [laserMode, setLaserMode] = useState<'off' | 'red' | 'cyan'>('off');
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [presenterSec, setPresenterSec] = useState(0);
  const [presenterRunning, setPresenterRunning] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [presentMode, setPresentMode] = useState(false);
  const [dockIdle, setDockIdle] = useState(false);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const moreActionsRef = useRef<HTMLDetailsElement | null>(null);
  const zoomMenuRef = useRef<HTMLDetailsElement | null>(null);
  const thumbListRef = useRef<HTMLDivElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const zoomBeforePresentRef = useRef<'fit' | '0.75' | '1' | '1.25' | null>(null);

  useEffect(() => {
    setJumpText(String(slideIndex + 1));
  }, [slideIndex]);

  useEffect(() => {
    thumbListRef.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [slideIndex, parsed]);

  const bumpPresentDock = useCallback(() => {
    setDockIdle(false);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    if (presentMode) {
      idleTimerRef.current = window.setTimeout(() => setDockIdle(true), 2600);
    }
  }, [presentMode]);

  useEffect(() => {
    if (!presentMode) {
      setDockIdle(false);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      return;
    }
    bumpPresentDock();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [presentMode, bumpPresentDock]);

  const enterPresentMode = useCallback(() => {
    zoomBeforePresentRef.current = zoomMode;
    setPresentMode(true);
    setZoomMode('fit');
    setPresenterRunning(true);
    const el = shellRef.current;
    if (el && !document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
    }
  }, [zoomMode]);

  const exitPresentMode = useCallback(() => {
    setPresentMode(false);
    setPresenterRunning(false);
    if (zoomBeforePresentRef.current) {
      setZoomMode(zoomBeforePresentRef.current);
      zoomBeforePresentRef.current = null;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Presenter timer
  useEffect(() => {
    if (!open || !presenterRunning) return;
    const id = window.setInterval(() => setPresenterSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [open, presenterRunning]);

  const fmtPresenterClock = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const handleExportSlidePng = async () => {
    if (!activeSlide || !parsed || exportingPng) return;
    setExportingPng(true);
    try {
      const scale = 2;
      const cw = Math.round(parsed.widthPt * scale);
      const ch = Math.round(parsed.heightPt * scale);
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(scale, scale);

      // Background
      if (activeSlide.background.startsWith('linear-gradient')) {
        const colors = activeSlide.background.match(/#[0-9a-fA-F]{6}|rgba?\([^)]+\)/g) || ['#ffffff', '#e2e8f0'];
        const grad = ctx.createLinearGradient(0, 0, parsed.widthPt, parsed.heightPt);
        grad.addColorStop(0, colors[0]);
        grad.addColorStop(1, colors[colors.length - 1]);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = activeSlide.background || '#ffffff';
      }
      ctx.fillRect(0, 0, parsed.widthPt, parsed.heightPt);

      const loadImg = (src: string) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        });

      if (activeSlide.backgroundImage) {
        const bgImg = await loadImg(activeSlide.backgroundImage);
        if (bgImg) ctx.drawImage(bgImg, 0, 0, parsed.widthPt, parsed.heightPt);
      }

      const isDarkBg =
        /^#([0-3]|4[0-5])/.test(activeSlide.background.trim()) ||
        activeSlide.background.toLowerCase().includes('#0') ||
        activeSlide.background.toLowerCase().includes('#1');
      const defaultInk = isDarkBg ? '#f8fafc' : '#0f172a';

      for (const el of activeSlide.elements) {
        const x = (el.x / 100) * parsed.widthPt;
        const y = (el.y / 100) * parsed.heightPt;
        const w = (el.w / 100) * parsed.widthPt;
        const h = (el.h / 100) * parsed.heightPt;

        ctx.save();
        const rot = 'rotDeg' in el ? el.rotDeg : undefined;
        if (rot) {
          ctx.translate(x + w / 2, y + h / 2);
          ctx.rotate((rot * Math.PI) / 180);
          ctx.translate(-(x + w / 2), -(y + h / 2));
        }

        if (el.kind === 'image') {
          const img = await loadImg(el.src);
          if (img) {
            const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
            const dw = img.naturalWidth * s;
            const dh = img.naturalHeight * s;
            ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
          }
        } else if (el.kind === 'text') {
          if (el.bgColor) {
            const rad = el.borderRadius === '9999px' ? Math.min(w, h) / 2 : el.borderRadius ? 10 : 0;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, rad);
            ctx.fillStyle = el.bgColor;
            ctx.fill();
            if (el.borderColor) {
              ctx.strokeStyle = el.borderColor;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }
          let cy = y + 16;
          for (const p of el.paragraphs) {
            const lineText = p.runs.map((r) => r.text).join('');
            const r0 = p.runs[0];
            const pt = r0?.fontSizePt || 16;
            const px = Math.max(9, pt > 26 ? pt * 0.84 : pt * 0.94);
            const resolvedFont = r0?.fontFamily ? fontSubstitutions[r0.fontFamily] || r0.fontFamily : 'sans-serif';
            ctx.font = `${r0?.italic ? 'italic ' : ''}${r0?.bold ? '700 ' : '400 '}${px.toFixed(1)}px ${
              `"${resolvedFont}", sans-serif`
            }`;
            ctx.fillStyle = r0?.color || defaultInk;
            ctx.textAlign = p.align === 'center' ? 'center' : p.align === 'right' ? 'right' : 'left';
            const tx = p.align === 'center' ? x + w / 2 : p.align === 'right' ? x + w - 6 : x + 6;
            ctx.fillText(lineText, tx, cy, Math.max(20, w - 10));
            cy += px * 1.28;
          }
        }
        ctx.restore();
      }

      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Sapira-Slide-${slideIndex + 1}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } finally {
      setExportingPng(false);
    }
  };

  // Hydrate custom fonts & detect missing presentation fonts
  useEffect(() => {
    const refreshPresentationFonts = () => setFontRevision((revision) => revision + 1);
    window.addEventListener(FONT_LIBRARY_CHANGE_EVENT, refreshPresentationFonts);
    return () => window.removeEventListener(FONT_LIBRARY_CHANGE_EVENT, refreshPresentationFonts);
  }, []);

  useEffect(() => {
    try { localStorage.setItem('sapira.desk.font-substitutions.v1', JSON.stringify(fontSubstitutions)); }
    catch { /* local preferences may be unavailable */ }
  }, [fontSubstitutions]);

  useEffect(() => {
    if (!open || !fontLoaderEnabled) {
      setMissingFonts([]);
      return;
    }
    let cancelled = false;
    void hydrateStoredCustomFonts().then((list) => {
      if (cancelled) return;
      setCustomFonts(list);
      if (parsed?.usedFonts?.length) {
        setMissingFonts(detectMissingFonts(parsed.usedFonts));
      } else {
        setMissingFonts([]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, fontLoaderEnabled, parsed, fontRevision]);

  // Real map of font family -> slide numbers where it is referenced in parsed slides
  const fontAffectedSlides = useMemo(() => {
    const map = new Map<string, number[]>();
    if (!parsed) return map;
    for (const slide of parsed.slides) {
      const seenOnSlide = new Set<string>();
      for (const el of slide.elements) {
        if (el.kind !== 'text') continue;
        for (const p of el.paragraphs) {
          for (const r of p.runs) {
            if (r.fontFamily && !seenOnSlide.has(r.fontFamily)) {
              seenOnSlide.add(r.fontFamily);
              const list = map.get(r.fontFamily) ?? [];
              list.push(slide.index + 1);
              map.set(r.fontFamily, list);
            }
          }
        }
      }
    }
    return map;
  }, [parsed]);

  const handleFontFilePicked = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFontStatusMsg(null);
    let loadedCount = 0;
    const targetOverride = files.length === 1 ? fontTargetFamily || undefined : undefined;
    for (const f of Array.from(files)) {
      try {
        await installCustomFontFile(f, targetOverride);
        loadedCount++;
      } catch {
        setFontStatusMsg(
          tr(language, {
            ro: `Nu am putut încărca fontul ${f.name}.`,
            en: `Could not load font ${f.name}.`,
            it: `Impossibile caricare il font ${f.name}.`,
          })
        );
      }
    }
    setFontTargetFamily(null);
    if (loadedCount > 0) {
      setFontStatusMsg(
        tr(language, {
          ro: `Încărcat cu succes (${loadedCount} ${loadedCount === 1 ? 'font' : 'fonturi'}).`,
          en: `Loaded successfully (${loadedCount} ${loadedCount === 1 ? 'font' : 'fonts'}).`,
          it: `Caricato con successo (${loadedCount} font).`,
        })
      );
      setFontRevision((r) => r + 1);
    }
  };

  useEffect(() => {
    if (!open || !source) return;
    let cancelled = false;
    let activeDoc: ParsedPptx | null = null;
    setLoading(true);
    setError(null);
    setParsed(null);
    setSlideIndex(0);
    setAutoPlaySec(0);

    parsePptxBuffer(source.data)
      .then((doc) => {
        if (cancelled) {
          doc.dispose();
          return;
        }
        activeDoc = doc;
        if (!doc.slides.length) throw Error('Empty presentation');
        setParsed(doc);
        onReady?.();
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError(tr(language, {
          ro: 'Prezentarea nu conține diapozitive lizibile sau este deteriorată.',
          en: 'The presentation has no readable slides or is damaged.',
          it: 'La presentazione non contiene diapositive leggibili o è danneggiata.',
        }));
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeDoc) activeDoc.dispose();
    };
  }, [open, source, language, onReady]);

  const totalSlides = parsed?.slides.length ?? 0;

  // Auto-play slideshow timer (single deterministic timer, stops at end)
  useEffect(() => {
    if (!open || !autoPlaySec || totalSlides <= 1) return;
    const id = window.setInterval(() => {
      setSlideIndex((prev) => {
        if (prev >= totalSlides - 1) {
          setAutoPlaySec(0);
          return prev;
        }
        return prev + 1;
      });
    }, autoPlaySec * 1000);
    return () => window.clearInterval(id);
  }, [open, autoPlaySec, totalSlides]);

  // Keyboard navigation & Fullscreen sync
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') target.blur();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (presentMode || document.fullscreenElement) {
          exitPresentMode();
        } else if (inspectorTab) {
          setInspectorTab(null);
        } else if (laserMode !== 'off') {
          setLaserMode('off');
          setLaserPos(null);
        } else if (autoPlaySec > 0) {
          setAutoPlaySec(0);
        } else {
          onClose();
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setSlideIndex((i) => Math.min(Math.max(0, totalSlides - 1), i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        setSlideIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSlideIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setSlideIndex(Math.max(0, totalSlides - 1));
      } else if (e.key.toLowerCase() === 'n' && !presentMode) {
        setInspectorTab((cur) => (cur === 'notes' ? null : 'notes'));
      } else if (e.key.toLowerCase() === 'l') {
        setLaserMode((m) => (m === 'off' ? 'red' : m === 'red' ? 'cyan' : 'off'));
        setLaserPos(null);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (presentMode || document.fullscreenElement) exitPresentMode();
        else enterPresentMode();
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement && presentMode) {
        exitPresentMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [open, totalSlides, presentMode, inspectorTab, laserMode, autoPlaySec, onClose, enterPresentMode, exitPresentMode]);

  if (!open) return null;

  const activeSlide = parsed?.slides[slideIndex] ?? null;
  const numericZoom = zoomMode === 'fit' ? 'fit' : Number(zoomMode);
  const toggleInspector = (tab: 'notes' | 'fonts') =>
    setInspectorTab((cur) => (cur === tab ? null : tab));

  const commitJump = (raw: string) => {
    const n = parseInt(raw, 10);
    if (Number.isFinite(n) && totalSlides > 0) {
      const clamped = Math.max(1, Math.min(totalSlides, n));
      setSlideIndex(clamped - 1);
      setJumpText(String(clamped));
    } else {
      setJumpText(String(slideIndex + 1));
    }
  };

  return (
    <div className="pptx-backdrop" role="dialog" aria-modal="true" aria-label="Sapira Presentation Viewer">
      <div
        ref={shellRef}
        className={`pptx-shell ${presentMode ? 'is-present' : ''} ${dockIdle ? 'dock-idle' : ''}`}
        data-interface={interfaceMode}
        onPointerMove={presentMode ? bumpPresentDock : undefined}
      >
        {/* Compact Top Bar */}
        <header className="pptx-bar">
          <div className="pptx-brand">
            <img className="pptx-brand-logo" src="./desk/brand/sapira-desk-icon.svg" alt="" />
            <span>SAPIRA DESK</span>
          </div>
          <div className="pptx-vline" aria-hidden="true" />
          <div className="pptx-file-meta">
            <div className="pptx-doc-name" title={source?.name || undefined}>
              {source?.name || tr(language, { ro: 'Nicio prezentare deschisă', en: 'No presentation open', it: 'Nessuna presentazione aperta' })}
            </div>
            <div className="pptx-doc-sub">
              {loading
                ? tr(language, { ro: 'Se încarcă…', en: 'Loading…', it: 'Caricamento…' })
                : parsed
                ? `${totalSlides} ${tr(language, {
                    ro: totalSlides === 1 ? 'diapozitiv' : 'diapozitive',
                    en: totalSlides === 1 ? 'slide' : 'slides',
                    it: totalSlides === 1 ? 'diapositiva' : 'diapositive',
                  })} · ${formatAspectLabel(parsed.widthPt, parsed.heightPt)}`
                : source
                  ? tr(language, { ro: 'Fișier PPTX local', en: 'Local PPTX file', it: 'File PPTX locale' })
                  : tr(language, { ro: 'Vizualizator de prezentări', en: 'Presentation viewer', it: 'Visualizzatore presentazioni' })}
            </div>
          </div>

          <div className="pptx-actions">
            <button
              type="button"
              className="pptx-btn"
              aria-pressed={showSidebar}
              onClick={() => setShowSidebar((v) => !v)}
              title={tr(language, { ro: 'Miniaturi', en: 'Thumbnails', it: 'Miniature' })}
              aria-label={tr(language, { ro: showSidebar ? 'Ascunde miniaturile' : 'Afișează miniaturile', en: showSidebar ? 'Hide thumbnails' : 'Show thumbnails', it: showSidebar ? 'Nascondi miniature' : 'Mostra miniature' })}
            >
              <PanelLeft size={14} />
              <span>{tr(language, { ro: 'Miniaturi', en: 'Slides', it: 'Miniature' })}</span>
            </button>

            <details className="pptx-overflow" ref={moreActionsRef}>
              <summary
                className="pptx-btn is-outline"
                aria-label={tr(language, { ro: 'Mai multe acțiuni', en: 'More actions', it: 'Altre azioni' })}
                title={tr(language, { ro: 'Mai multe acțiuni', en: 'More actions', it: 'Altre azioni' })}
              >
                <MoreHorizontal size={15} />
                <span>{tr(language, { ro: 'Mai multe', en: 'More', it: 'Altro' })}</span>
                <ChevronDown size={12} />
              </summary>
              <div className="pptx-overflow-menu" role="group" aria-label={tr(language, { ro: 'Acțiuni prezentare', en: 'Presentation actions', it: 'Azioni presentazione' })}>
                <button type="button" aria-pressed={inspectorTab === 'notes'} onClick={() => { toggleInspector('notes'); if (moreActionsRef.current) moreActionsRef.current.open = false; }}>
                  <StickyNote size={14} />
                  <span>{tr(language, { ro: 'Note vorbitor', en: 'Speaker notes', it: 'Note relatore' })}</span>
                </button>
                {fontLoaderEnabled && (
                  <button type="button" aria-pressed={inspectorTab === 'fonts'} onClick={() => { toggleInspector('fonts'); if (moreActionsRef.current) moreActionsRef.current.open = false; }}>
                    {missingFonts.length > 0 ? <AlertTriangle size={14} /> : <Type size={14} />}
                    <span>{tr(language, { ro: 'Fonturi', en: 'Fonts', it: 'Font' })}{missingFonts.length > 0 ? ` (${missingFonts.length})` : ''}</span>
                  </button>
                )}
                <button type="button" aria-pressed={laserMode !== 'off'} onClick={() => { setLaserMode((mode) => (mode === 'off' ? 'red' : mode === 'red' ? 'cyan' : 'off')); setLaserPos(null); if (moreActionsRef.current) moreActionsRef.current.open = false; }}>
                  <Crosshair size={14} />
                  <span>{laserMode === 'off' ? tr(language, { ro: 'Activează laserul', en: 'Enable laser pointer', it: 'Attiva puntatore laser' }) : `${tr(language, { ro: 'Laser', en: 'Laser', it: 'Laser' })} · ${laserMode === 'red' ? 'Red' : 'Cyan'}`}</span>
                </button>
                <button type="button" disabled={exportingPng || !activeSlide} onClick={() => { void handleExportSlidePng(); if (moreActionsRef.current) moreActionsRef.current.open = false; }}>
                  <Camera size={14} />
                  <span>{exportingPng ? tr(language, { ro: 'Se exportă…', en: 'Exporting…', it: 'Esportazione…' }) : tr(language, { ro: 'Exportă slide ca PNG', en: 'Export slide as PNG', it: 'Esporta slide come PNG' })}</span>
                </button>
              </div>
            </details>

            <button
              type="button"
              className="pptx-btn is-icon"
              onClick={onOpenAnother}
              title={tr(language, { ro: 'Deschide altă prezentare', en: 'Open another .pptx', it: 'Apri un’altra presentazione' })}
              aria-label={tr(language, { ro: 'Deschide altă prezentare', en: 'Open another .pptx', it: 'Apri un’altra presentazione' })}
            >
              <FolderOpen size={14} />
            </button>

            {onToggleInterfaceMode && (
              <button
                type="button"
                className="pptx-btn is-outline"
                onClick={onToggleInterfaceMode}
                title={tr(language, { ro: 'Comută între Pure și Classic', en: 'Switch Pure / Classic', it: 'Cambia tra Pure e Classic' })}
                aria-label={tr(language, { ro: 'Comută între temele Pure și Classic', en: 'Switch between Pure and Classic themes', it: 'Cambia tra i temi Pure e Classic' })}
              >
                {interfaceMode === 'pure' ? 'Pure' : 'Classic'}
              </button>
            )}

            <button
              type="button"
              className="pptx-btn is-primary"
              disabled={!activeSlide}
              onClick={enterPresentMode}
              title={tr(language, { ro: 'Mod Prezentare (F)', en: 'Present (F)', it: 'Presenta (F)' })}
            >
              <Play size={13} fill="currentColor" />
              <span>{tr(language, { ro: 'Prezintă', en: 'Present', it: 'Presenta' })}</span>
            </button>

            <button
              type="button"
              className="pptx-btn is-icon"
              onClick={onClose}
              title={tr(language, { ro: 'Închide (Esc)', en: 'Close (Esc)', it: 'Chiudi (Esc)' })}
              aria-label={tr(language, { ro: 'Închide', en: 'Close', it: 'Chiudi' })}
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <input
          ref={fontInputRef}
          type="file"
          multiple
          accept=".ttf,.otf,.woff,.woff2"
          style={{ display: 'none' }}
          onChange={(e) => {
            void handleFontFilePicked(e.target.files);
            e.target.value = '';
          }}
        />

        {/* 3-Column Workspace: Left Rail | Central Stage | Right Contextual Inspector */}
        <div
          className={[
            'pptx-workspace',
            !showSidebar ? 'no-rail' : '',
            inspectorTab ? 'has-inspector' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {/* Left Retractable Thumbnail Rail */}
          <aside
            className="pptx-rail"
            aria-label={tr(language, { ro: 'Diapozitive', en: 'Slides', it: 'Diapositive' })}
          >
            <div className="pptx-rail-head">
              <strong>{tr(language, { ro: 'Diapozitive', en: 'Slides', it: 'Diapositive' })}</strong>
              <span className="pptx-count">{String(totalSlides).padStart(2, '0')}</span>
            </div>
            <div className="pptx-thumb-list" ref={thumbListRef}>
              {parsed?.slides.map((s) => (
                <LazyThumbItem
                  key={s.index}
                  slide={s}
                  widthPt={parsed.widthPt}
                  heightPt={parsed.heightPt}
                  active={s.index === slideIndex}
                  fontRevision={fontRevision}
                  fontSubstitutions={fontSubstitutions}
                  onSelect={setSlideIndex}
                />
              ))}
            </div>
          </aside>

          {/* Central Neutral Stage */}
          <section className="pptx-stage">
            <div className="pptx-stage-meta">
              <span>
                <strong>
                  {tr(language, { ro: 'Diapozitiv', en: 'Slide', it: 'Diapositiva' })}{' '}
                  {totalSlides > 0 ? slideIndex + 1 : 0}
                </strong>
                {activeSlide?.notes ? ` · ${tr(language, { ro: 'Are notițe', en: 'Has notes', it: 'Con note' })}` : ''}
              </span>
              {parsed && <strong>{formatAspectLabel(parsed.widthPt, parsed.heightPt)}</strong>}
            </div>

            <div className="pptx-viewport">
              {loading && (
                <div className="pptx-empty">
                  {tr(language, {
                    ro: 'Se încarcă prezentarea…',
                    en: 'Loading presentation…',
                    it: 'Caricamento presentazione…',
                  })}
                </div>
              )}
              {!loading && error && (
                <div className="pptx-empty pptx-empty-action" role="alert">
                  {error}
                  <button type="button" className="pptx-btn is-outline" onClick={onOpenAnother}>
                    <FolderOpen size={14} />
                    {tr(language, { ro: 'Deschide alt PPTX', en: 'Open another PPTX', it: 'Apri un altro PPTX' })}
                  </button>
                </div>
              )}
              {!loading && !error && activeSlide && parsed && (
                <div
                  className={[
                    'pptx-stage-wrap',
                    zoomMode !== 'fit' ? 'is-zoomed' : '',
                    laserMode !== 'off' ? 'has-laser' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  key={`slide-${slideIndex}-f${fontRevision}`}
                  onPointerMove={(e) => {
                    if (laserMode === 'off') return;
                    const surface = e.currentTarget.querySelector('.pptx-slide-surface');
                    const rect = (surface || e.currentTarget).getBoundingClientRect();
                    const hostRect = e.currentTarget.getBoundingClientRect();
                    if (
                      e.clientX >= rect.left &&
                      e.clientX <= rect.right &&
                      e.clientY >= rect.top &&
                      e.clientY <= rect.bottom
                    ) {
                      setLaserPos({ x: e.clientX - hostRect.left, y: e.clientY - hostRect.top });
                    } else {
                      setLaserPos(null);
                    }
                  }}
                  onPointerLeave={() => setLaserPos(null)}
                >
                  <SlideCanvas
                    slide={activeSlide}
                    widthPt={parsed.widthPt}
                    heightPt={parsed.heightPt}
                    zoom={numericZoom}
                    fontSubstitutions={fontSubstitutions}
                  />
                  {laserMode !== 'off' && laserPos && (
                    <div
                      className={`pptx-laser-dot is-${laserMode}`}
                      style={{ left: `${laserPos.x}px`, top: `${laserPos.y}px` }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              )}
              {!loading && !error && !activeSlide && (
                <div className="pptx-empty pptx-empty-action">
                  <Presentation size={28} />
                  <p>{source
                    ? tr(language, { ro: 'Fișierul nu conține diapozitive randabile.', en: 'This file has no renderable slides.', it: 'Il file non contiene diapositive visualizzabili.' })
                    : tr(language, { ro: 'Deschide un fișier PPTX de pe acest dispozitiv.', en: 'Open a PPTX file from this device.', it: 'Apri un file PPTX da questo dispositivo.' })}</p>
                  <button type="button" className="pptx-btn is-primary" onClick={onOpenAnother}>
                    <FolderOpen size={14} />
                    {tr(language, { ro: 'Deschide PPTX', en: 'Open PPTX', it: 'Apri PPTX' })}
                  </button>
                </div>
              )}
            </div>

            {/* Integrated Bottom Dock */}
            <div className="pptx-dock" onFocus={presentMode ? bumpPresentDock : undefined}>
              <div className="pptx-dock-left">
                <button
                  type="button"
                  className="pptx-btn"
                  aria-pressed={autoPlaySec > 0}
                  disabled={totalSlides <= 1}
                  onClick={() => {
                    if (autoPlaySec === 0 && slideIndex >= totalSlides - 1) setSlideIndex(0);
                    setAutoPlaySec((prev) => (prev === 0 ? 5 : prev === 5 ? 10 : prev === 10 ? 15 : 0));
                  }}
                  title={tr(language, {
                    ro: 'Redare automată (5s / 10s / 15s / Oprit)',
                    en: 'Auto-advance (5s / 10s / 15s / Off)',
                    it: 'Avanzamento automatico (5s / 10s / 15s / Off)',
                  })}
                >
                  {autoPlaySec > 0 ? <Square size={12} /> : <Play size={13} />}
                  <span>{autoPlaySec > 0 ? `Auto · ${autoPlaySec}s` : 'Auto'}</span>
                </button>

                <button
                  type="button"
                  className="pptx-btn"
                  aria-pressed={presenterRunning}
                  onClick={() => setPresenterRunning((r) => !r)}
                  onDoubleClick={() => {
                    setPresenterRunning(false);
                    setPresenterSec(0);
                  }}
                  title={tr(language, {
                    ro: 'Cronometru prezentare (dublu-click = reset)',
                    en: 'Presenter timer (double-click to reset)',
                    it: 'Timer presentazione (doppio clic = reset)',
                  })}
                >
                  <Clock size={13} />
                  <span className="pptx-count">{fmtPresenterClock(presenterSec)}</span>
                </button>
              </div>

              <div className="pptx-nav-group">
                <button
                  type="button"
                  className="pptx-btn is-icon"
                  disabled={slideIndex <= 0}
                  onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                  title={tr(language, { ro: 'Diapozitiv anterior (←)', en: 'Previous slide (←)', it: 'Diapositiva precedente (←)' })}
                  aria-label={tr(language, { ro: 'Diapozitiv anterior', en: 'Previous slide', it: 'Diapositiva precedente' })}
                >
                  <ChevronLeft size={16} />
                </button>
                <input
                  type="number"
                  className="pptx-jump-input"
                  min={1}
                  max={Math.max(1, totalSlides)}
                  value={jumpText}
                  aria-label={tr(language, { ro: 'Salt la diapozitiv', en: 'Jump to slide', it: 'Vai alla diapositiva' })}
                  onChange={(e) => setJumpText(e.target.value)}
                  onBlur={() => commitJump(jumpText)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      commitJump(jumpText);
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                />
                <span className="pptx-count">/ {totalSlides}</span>
                <button
                  type="button"
                  className="pptx-btn is-icon"
                  disabled={slideIndex >= totalSlides - 1}
                  onClick={() => setSlideIndex((i) => Math.min(totalSlides - 1, i + 1))}
                  title={tr(language, { ro: 'Diapozitiv următor (→)', en: 'Next slide (→)', it: 'Diapositiva successiva (→)' })}
                  aria-label={tr(language, { ro: 'Diapozitiv următor', en: 'Next slide', it: 'Diapositiva successiva' })}
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <label className="pptx-progress-control">
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, totalSlides - 1)}
                  step={1}
                  value={totalSlides ? slideIndex : 0}
                  disabled={totalSlides <= 1}
                  aria-label={tr(language, { ro: 'Salt la diapozitiv', en: 'Go to slide', it: 'Vai alla diapositiva' })}
                  onChange={(event) => setSlideIndex(Number(event.target.value))}
                />
              </label>

              <div className="pptx-dock-right">
                {!presentMode ? (
                  <details className="pptx-zoom-picker" ref={zoomMenuRef}>
                    <summary className="pptx-btn is-outline" aria-label={tr(language, { ro: 'Mărire diapozitiv', en: 'Slide zoom', it: 'Zoom diapositiva' })}>
                      <span>{zoomMode === 'fit' ? tr(language, { ro: 'Încadrează', en: 'Fit', it: 'Adatta' }) : `${Number(zoomMode) * 100}%`}</span>
                      <ChevronDown size={12} />
                    </summary>
                    <div className="pptx-zoom-menu" role="group" aria-label={tr(language, { ro: 'Nivel de zoom', en: 'Zoom level', it: 'Livello zoom' })}>
                      {([
                        ['fit', tr(language, { ro: 'Încadrează slide-ul', en: 'Fit slide', it: 'Adatta diapositiva' })],
                        ['0.75', '75%'],
                        ['1', '100%'],
                        ['1.25', '125%'],
                      ] as const).map(([value, label]) => (
                        <button key={value} type="button" aria-pressed={zoomMode === value} onClick={() => { setZoomMode(value); if (zoomMenuRef.current) zoomMenuRef.current.open = false; }}>
                          <span>{label}</span>
                          {zoomMode === value && <span aria-hidden="true">✓</span>}
                        </button>
                      ))}
                    </div>
                  </details>
                ) : (
                  <button type="button" className="pptx-btn is-outline" onClick={exitPresentMode}>
                    {tr(language, { ro: 'Ieși', en: 'Exit', it: 'Esci' })}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Single Right Contextual Inspector (Notes OR Fonts) */}
          <aside
            className="pptx-inspector"
            aria-label={tr(language, { ro: 'Panou contextual', en: 'Contextual inspector', it: 'Pannello contestuale' })}
            aria-hidden={!inspectorTab}
          >
            <div className="pptx-inspector-head">
              <strong>
                {inspectorTab === 'notes'
                  ? `${tr(language, { ro: 'Note', en: 'Notes', it: 'Note' })} · ${slideIndex + 1}`
                  : tr(language, { ro: 'Fonturi prezentare', en: 'Presentation fonts', it: 'Font presentazione' })}
              </strong>
              <button
                type="button"
                className="pptx-btn is-icon"
                onClick={() => setInspectorTab(null)}
                aria-label={tr(language, { ro: 'Închide panoul', en: 'Close panel', it: 'Chiudi pannello' })}
              >
                <X size={15} />
              </button>
            </div>

            <div className="pptx-inspector-body">
              {inspectorTab === 'notes' && (
                <>
                  {activeSlide?.notes ? (
                    <p className="pptx-note-quote">{activeSlide.notes}</p>
                  ) : (
                    <p className="pptx-inspector-muted">
                      {tr(language, {
                        ro: 'Nicio notiță de vorbitor pe acest diapozitiv.',
                        en: 'No speaker notes on this slide.',
                        it: 'Nessuna nota del relatore su questa diapositiva.',
                      })}
                    </p>
                  )}
                </>
              )}

              {inspectorTab === 'fonts' && (
                <>
                  <p className="pptx-inspector-muted">
                    {missingFonts.length > 0
                      ? tr(language, {
                          ro: `${missingFonts.length} fonturi din prezentare nu sunt instalate în sistem. Browserul aplică substituție tehnică până la încărcarea locală.`,
                          en: `${missingFonts.length} presentation fonts are missing on this system. Technical fallback is active until loaded locally.`,
                          it: `${missingFonts.length} font della presentazione mancano sul sistema. È attivo il fallback tecnico fino al caricamento locale.`,
                        })
                      : tr(language, {
                          ro: 'Toate fonturile detectate în această prezentare sunt disponibile.',
                          en: 'All fonts detected in this presentation are available.',
                          it: 'Tutti i font rilevati in questa presentazione sono disponibili.',
                        })}
                  </p>

                  <button
                    type="button"
                    className="pptx-btn is-outline"
                    onClick={() => {
                      setFontTargetFamily(missingFonts.length === 1 ? missingFonts[0] : null);
                      fontInputRef.current?.click();
                    }}
                  >
                    <Upload size={13} />
                    <span>
                      {tr(language, {
                        ro: 'Încarcă font local (.ttf / .otf / .woff2)',
                        en: 'Load local font (.ttf / .otf / .woff2)',
                        it: 'Carica font locale (.ttf / .otf / .woff2)',
                      })}
                    </span>
                  </button>

                  {fontStatusMsg && <div className="pptx-font-status">{fontStatusMsg}</div>}

                  {parsed && parsed.usedFonts.length > 0 ? (
                    parsed.usedFonts.map((fam) => {
                      const isMissing = missingFonts.includes(fam);
                      const slidesList = fontAffectedSlides.get(fam) ?? [];
                      const suggestedFamily = suggestFontFamily(fam);
                      const replacementChoices = [...new Set([
                        suggestedFamily,
                        'Instrument Serif', 'Plus Jakarta Sans', 'Outfit', 'JetBrains Mono',
                        ...customFonts.map((font) => font.family),
                      ].filter((family) => family && family.toLowerCase() !== fam.toLowerCase() && isFontAvailable(family)))];
                      return (
                        <div key={fam} className="pptx-font-card">
                          <div className="pptx-font-card-head">
                            <strong title={fam}>{fam}</strong>
                            <span className={`pptx-font-badge ${isMissing ? 'is-missing' : 'is-ok'}`}>
                              {isMissing
                                ? tr(language, { ro: 'Lipsește', en: 'Missing', it: 'Mancante' })
                                : tr(language, { ro: 'Disponibil', en: 'Available', it: 'Disponibile' })}
                            </span>
                          </div>
                          {slidesList.length > 0 && (
                            <p className="pptx-inspector-muted">
                              {tr(language, { ro: 'Diapozitive:', en: 'Slides:', it: 'Diapositive:' })}{' '}
                              {slidesList.slice(0, 8).join(', ')}
                              {slidesList.length > 8 ? ` +${slidesList.length - 8}` : ''}
                            </p>
                          )}
                          {isMissing && (
                            <>
                              <p className="pptx-inspector-muted">
                                {tr(language, {
                                  ro: 'Substituție tehnică: sans-serif sistem',
                                  en: 'Technical fallback: system sans-serif',
                                  it: 'Sostituzione tecnica: sans-serif di sistema',
                                })}
                              </p>
                              {suggestedFamily && <p className="pptx-inspector-muted">{tr(language, { ro: 'Alternativă sugerată pentru vizualizare', en: 'Suggested viewing alternative', it: 'Alternativa suggerita per la visualizzazione' })}: <strong>{suggestedFamily}</strong>. {tr(language, { ro: 'Nu este o echivalență metrică verificată.', en: 'Metric equivalence has not been verified.', it: 'L’equivalenza metrica non è verificata.' })}</p>}
                              <label className="pptx-font-replacement">
                                <span>{tr(language, { ro: 'Înlocuire doar pentru previzualizare', en: 'Replace for preview only', it: 'Sostituisci solo nell’anteprima' })}</span>
                                <select value={fontSubstitutions[fam] || ''} onChange={(event) => setFontSubstitutions((current) => ({ ...current, [fam]: event.target.value }))}>
                                  <option value="">{tr(language, { ro: 'Fără înlocuire', en: 'No replacement', it: 'Nessuna sostituzione' })}</option>
                                  {replacementChoices.map((family) => <option key={family} value={family}>{family}{family === suggestedFamily ? ` · ${tr(language, { ro: 'sugerată', en: 'suggested', it: 'suggerita' })}` : ''}</option>)}
                                </select>
                              </label>
                              <button
                                type="button"
                                className="pptx-btn is-outline"
                                onClick={() => {
                                  setFontTargetFamily(fam);
                                  fontInputRef.current?.click();
                                }}
                              >
                                <Upload size={12} />
                                <span>
                                  {tr(language, { ro: 'Încarcă fișier font', en: 'Load font file', it: 'Carica file font' })}
                                </span>
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <p className="pptx-inspector-muted">
                      {tr(language, {
                        ro: 'Prezentarea nu declară familii de fonturi personalizate.',
                        en: 'This presentation declares no custom font families.',
                        it: 'Questa presentazione non dichiara famiglie di font personalizzate.',
                      })}
                    </p>
                  )}

                  {customFonts.length > 0 && (
                    <>
                      <strong style={{ fontSize: 12, marginTop: 4 }}>
                        {tr(language, {
                          ro: 'Fonturi încărcate local',
                          en: 'Locally loaded fonts',
                          it: 'Font caricati localmente',
                        })}
                      </strong>
                      {customFonts.map((cf) => (
                        <div key={cf.id} className="pptx-font-card">
                          <div className="pptx-font-card-head">
                            <strong title={cf.family}>{cf.family}</strong>
                            <button
                              type="button"
                              className="pptx-btn is-icon"
                              title={tr(language, { ro: 'Elimină', en: 'Remove', it: 'Rimuovi' })}
                              onClick={() => {
                                void removeCustomFont(cf.id).then(() => setFontRevision((r) => r + 1));
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                          <p className="pptx-inspector-muted">{cf.fileName}</p>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>

        <footer className="pptx-footer">
          <span>
            {tr(language, {
              ro: '← → Navigare · F Prezentare · N Note · L Laser · Esc Ieșire',
              en: '← → Navigate · F Present · N Notes · L Laser · Esc Exit',
              it: '← → Naviga · F Presenta · N Note · L Laser · Esc Esci',
            })}
          </span>
          <span>Sapira Presentation Viewer</span>
        </footer>
      </div>
    </div>
  );
}
