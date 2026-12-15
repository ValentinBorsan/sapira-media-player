import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  FolderOpen,
  Maximize2,
  Minimize2,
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
import { tr, type SapiraLanguage } from '../utils/i18n';
import {
  detectMissingFonts,
  hydrateStoredCustomFonts,
  installCustomFontFile,
  removeCustomFont,
  type StoredCustomFont,
} from '../utils/fontLoader';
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
  fontLoaderEnabled?: boolean;
  onOpenAnother: () => void;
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

function SlideCanvas({
  slide,
  widthPt,
  heightPt,
  mini = false,
}: {
  slide: PptxSlide;
  widthPt: number;
  heightPt: number;
  mini?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(mini ? 0.14 : 0.75);

  useEffect(() => {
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
  }, [widthPt, heightPt]);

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
                    return (
                      <span
                        key={rIdx}
                        style={{
                          fontWeight: run.bold ? 700 : 400,
                          fontStyle: run.italic ? 'italic' : 'normal',
                          color: run.color || defaultInk,
                          fontSize: `${scaledPx.toFixed(1)}px`,
                          fontFamily: run.fontFamily ? `"${run.fontFamily}", sans-serif` : undefined,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {renderRunTextWithSymbolFallback(run.text, run.fontFamily)}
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
}

export function PptxViewerModal({
  open,
  source,
  language,
  fontLoaderEnabled = false,
  onOpenAnother,
  onClose,
}: PptxViewerModalProps) {
  const [parsed, setParsed] = useState<ParsedPptx | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showNotes, setShowNotes] = useState(false);
  const [showFontPanel, setShowFontPanel] = useState(false);
  const [missingFonts, setMissingFonts] = useState<string[]>([]);
  const [customFonts, setCustomFonts] = useState<StoredCustomFont[]>([]);
  const [fontTargetFamily, setFontTargetFamily] = useState<string | null>(null);
  const [fontStatusMsg, setFontStatusMsg] = useState<string | null>(null);
  const [fontRevision, setFontRevision] = useState(0);
  const [autoPlaySec, setAutoPlaySec] = useState<0 | 5 | 10 | 15>(0);
  const [laserMode, setLaserMode] = useState<'off' | 'red' | 'cyan'>('off');
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [presenterSec, setPresenterSec] = useState(0);
  const [presenterRunning, setPresenterRunning] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);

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
            ctx.font = `${r0?.italic ? 'italic ' : ''}${r0?.bold ? '700 ' : '400 '}${px.toFixed(1)}px ${
              r0?.fontFamily ? `"${r0.fontFamily}", sans-serif` : 'sans-serif'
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

  // Hydrate custom fonts & detect missing presentation fonts when Font Loader plugin is ON
  useEffect(() => {
    if (!open || !fontLoaderEnabled) {
      setMissingFonts([]);
      setShowFontPanel(false);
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
    setSlideIndex(0);
    setAutoPlaySec(0);

    parsePptxBuffer(source.data)
      .then((doc) => {
        if (cancelled) {
          doc.dispose();
          return;
        }
        activeDoc = doc;
        setParsed(doc);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to parse .pptx presentation');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeDoc) activeDoc.dispose();
    };
  }, [open, source]);

  const totalSlides = parsed?.slides.length ?? 0;

  // Auto-play slideshow timer
  useEffect(() => {
    if (!open || !autoPlaySec || totalSlides <= 1) return;
    const id = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % totalSlides);
    }, autoPlaySec * 1000);
    return () => window.clearInterval(id);
  }, [open, autoPlaySec, totalSlides]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        } else {
          onClose();
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setSlideIndex((i) => Math.min(Math.max(0, totalSlides - 1), i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setSlideIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setSlideIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setSlideIndex(Math.max(0, totalSlides - 1));
      } else if (e.key.toLowerCase() === 'n') {
        setShowNotes((v) => !v);
      } else if (e.key.toLowerCase() === 'l') {
        setLaserMode((m) => (m === 'off' ? 'red' : m === 'red' ? 'cyan' : 'off'));
      } else if (e.key.toLowerCase() === 'f') {
        const el = shellRef.current;
        if (!el) return;
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        } else {
          void el.requestFullscreen?.().catch(() => {});
        }
      }
    };
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [open, totalSlides, onClose]);

  if (!open) return null;

  const activeSlide = parsed?.slides[slideIndex] ?? null;

  return (
    <div className="pptx-backdrop" role="dialog" aria-modal="true" aria-label="PowerPoint Viewer">
      <div ref={shellRef} className="pptx-shell">
        <header className="pptx-toolbar">
          <div className="pptx-brand">
            <Presentation size={17} />
            <span className="pptx-doc-name" title={source?.name || 'PowerPoint'}>
              {source?.name || 'PowerPoint (.pptx)'}
            </span>
            {totalSlides > 0 && (
              <span className="pptx-counter">
                {slideIndex + 1} / {totalSlides}
              </span>
            )}
          </div>

          <div className="pptx-actions">
            <button
              type="button"
              className={`drawer-chip-btn ${showSidebar ? 'accent' : ''}`}
              onClick={() => setShowSidebar((v) => !v)}
              title={tr(language, { ro: 'Miniaturi', en: 'Thumbnails', it: 'Miniature' })}
            >
              <PanelLeft size={14} />
            </button>

            <button
              type="button"
              className={`drawer-chip-btn ${showNotes ? 'accent' : ''}`}
              onClick={() => setShowNotes((v) => !v)}
              title={tr(language, { ro: 'Notițe vorbitor (N)', en: 'Speaker Notes (N)', it: 'Note relatore (N)' })}
            >
              <StickyNote size={14} />
              <span>{tr(language, { ro: 'Notițe', en: 'Notes', it: 'Note' })}</span>
            </button>

            {fontLoaderEnabled && (
              <button
                type="button"
                className={`drawer-chip-btn ${showFontPanel || missingFonts.length > 0 ? 'accent' : ''}`}
                onClick={() => setShowFontPanel((v) => !v)}
                title={tr(language, { ro: 'Manager fonturi prezentare', en: 'Presentation Font Loader', it: 'Gestore font presentazione' })}
              >
                <Type size={14} />
                <span>
                  {tr(language, { ro: 'Fonturi', en: 'Fonts', it: 'Font' })}
                  {missingFonts.length > 0 ? ` (${missingFonts.length})` : ''}
                </span>
              </button>
            )}

            <button
              type="button"
              className={`drawer-chip-btn ${laserMode !== 'off' ? 'accent' : ''}`}
              onClick={() => setLaserMode((m) => (m === 'off' ? 'red' : m === 'red' ? 'cyan' : 'off'))}
              title={tr(language, { ro: 'Laser Pointer (L)', en: 'Laser Pointer (L)', it: 'Puntatore laser (L)' })}
            >
              <Crosshair size={14} />
              <span>{laserMode === 'off' ? 'Laser' : laserMode === 'red' ? 'Red' : 'Cyan'}</span>
            </button>

            <button
              type="button"
              className={`drawer-chip-btn ${presenterRunning ? 'accent' : ''}`}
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
              <span style={{ fontFamily: 'var(--font-mono)' }}>{fmtPresenterClock(presenterSec)}</span>
            </button>

            <button
              type="button"
              className="drawer-chip-btn"
              disabled={exportingPng || !activeSlide}
              onClick={() => void handleExportSlidePng()}
              title={tr(language, { ro: 'Exportă slide ca PNG', en: 'Export slide as PNG', it: 'Esporta slide come PNG' })}
            >
              <Camera size={14} />
            </button>

            <button
              type="button"
              className={`drawer-chip-btn ${autoPlaySec > 0 ? 'accent' : ''}`}
              onClick={() =>
                setAutoPlaySec((prev) => (prev === 0 ? 5 : prev === 5 ? 10 : prev === 10 ? 15 : 0))
              }
              title={tr(language, { ro: 'Prezentare automată', en: 'Auto-play slideshow', it: 'Presentazione automatica' })}
            >
              {autoPlaySec > 0 ? <Square size={12} /> : <Play size={13} />}
              <span>{autoPlaySec > 0 ? `${autoPlaySec}s` : 'Auto'}</span>
            </button>

            <button
              type="button"
              className="drawer-chip-btn"
              onClick={() => {
                const el = shellRef.current;
                if (!el) return;
                if (document.fullscreenElement) {
                  void document.exitFullscreen().catch(() => {});
                } else {
                  void el.requestFullscreen?.().catch(() => {});
                }
              }}
              title="Fullscreen (F)"
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>

            <button
              type="button"
              className="drawer-chip-btn"
              onClick={onOpenAnother}
              title={tr(language, { ro: 'Deschide altă prezentare', en: 'Open another .pptx', it: 'Apri un’altra presentazione' })}
            >
              <FolderOpen size={14} />
            </button>

            <button type="button" className="drawer-chip-btn" onClick={onClose} title="Esc">
              <X size={15} />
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

        {fontLoaderEnabled && missingFonts.length > 0 && (
          <div className="pptx-font-warning" role="status">
            <div className="pptx-font-warn-text">
              <AlertTriangle size={15} />
              <span>
                {tr(language, {
                  ro: `Lipsesc ${missingFonts.length} fonturi: `,
                  en: `Missing ${missingFonts.length} fonts: `,
                  it: `Mancano ${missingFonts.length} font: `,
                })}
                <strong>{missingFonts.slice(0, 5).join(', ')}</strong>
                {missingFonts.length > 5 ? ` +${missingFonts.length - 5}` : ''}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="drawer-chip-btn accent"
                onClick={() => {
                  setFontTargetFamily(missingFonts.length === 1 ? missingFonts[0] : null);
                  fontInputRef.current?.click();
                }}
              >
                <Upload size={13} />
                <span>{tr(language, { ro: 'Încarcă fonturi', en: 'Load fonts', it: 'Carica font' })}</span>
              </button>
              <button type="button" className="drawer-chip-btn" onClick={() => setShowFontPanel((v) => !v)}>
                {tr(language, { ro: 'Detalii', en: 'Details', it: 'Dettagli' })}
              </button>
            </div>
          </div>
        )}

        {fontLoaderEnabled && showFontPanel && (
          <div className="pptx-font-drawer">
            <div className="pptx-font-drawer-head">
              <div>
                <strong>{tr(language, { ro: 'Presentation Font Loader', en: 'Presentation Font Loader', it: 'Presentation Font Loader' })}</strong>
                <span style={{ marginLeft: 8, color: 'var(--text-dim)', fontSize: 11.5 }}>
                  .ttf · .otf · .woff · .woff2
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="drawer-chip-btn accent"
                  onClick={() => {
                    setFontTargetFamily(null);
                    fontInputRef.current?.click();
                  }}
                >
                  <Upload size={13} />
                  <span>{tr(language, { ro: '+ Adaugă font manual', en: '+ Load font file', it: '+ Carica font' })}</span>
                </button>
                <button type="button" className="drawer-chip-btn" onClick={() => setShowFontPanel(false)}>
                  <X size={13} />
                </button>
              </div>
            </div>

            {fontStatusMsg && <div className="pptx-font-status">{fontStatusMsg}</div>}

            {parsed && parsed.usedFonts.length > 0 && (
              <div className="pptx-font-list">
                {parsed.usedFonts.map((fam) => {
                  const isMissing = missingFonts.includes(fam);
                  return (
                    <div key={fam} className={`pptx-font-chip ${isMissing ? 'is-missing' : 'is-ok'}`}>
                      {isMissing ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
                      <span>{fam}</span>
                      {isMissing && (
                        <button
                          type="button"
                          className="pptx-font-bind-btn"
                          onClick={() => {
                            setFontTargetFamily(fam);
                            fontInputRef.current?.click();
                          }}
                        >
                          + {tr(language, { ro: 'Încarcă', en: 'Load', it: 'Carica' })}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {customFonts.length > 0 && (
              <div className="pptx-custom-fonts">
                <span className="pptx-notes-label">
                  {tr(language, { ro: 'FONTURI ÎNCĂRCATE MANUAL', en: 'MANUALLY LOADED FONTS', it: 'FONT CARICATI MANUALMENTE' })}
                </span>
                <div className="pptx-font-list">
                  {customFonts.map((cf) => (
                    <div key={cf.id} className="pptx-font-chip is-ok">
                      <span>{cf.family}</span>
                      <small style={{ opacity: 0.65 }}>{cf.fileName}</small>
                      <button
                        type="button"
                        className="pptx-font-del-btn"
                        title="Remove"
                        onClick={() => {
                          void removeCustomFont(cf.id).then(() => setFontRevision((r) => r + 1));
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="pptx-workspace">
          {showSidebar && parsed && parsed.slides.length > 0 && (
            <aside className="pptx-sidebar">
              {parsed.slides.map((s) => (
                <button
                  key={s.index}
                  type="button"
                  className={`pptx-thumb-item ${s.index === slideIndex ? 'is-active' : ''}`}
                  onClick={() => setSlideIndex(s.index)}
                >
                  <span className="pptx-thumb-num">{s.index + 1}</span>
                  <div className="pptx-thumb-frame">
                    <SlideCanvas slide={s} widthPt={parsed.widthPt} heightPt={parsed.heightPt} mini />
                  </div>
                </button>
              ))}
            </aside>
          )}

          <main
            className={`pptx-stage ${laserMode !== 'off' ? 'has-laser' : ''}`}
            onMouseMove={(e) => {
              if (laserMode === 'off') return;
              const rect = e.currentTarget.getBoundingClientRect();
              setLaserPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
            }}
            onMouseLeave={() => setLaserPos(null)}
          >
            {laserMode !== 'off' && laserPos && (
              <div
                className={`pptx-laser-dot is-${laserMode}`}
                style={{ left: `${laserPos.x}px`, top: `${laserPos.y}px` }}
                aria-hidden="true"
              />
            )}
            {loading && (
              <div className="pptx-empty">
                {tr(language, { ro: 'Se încarcă prezentarea…', en: 'Loading presentation…', it: 'Caricamento presentazione…' })}
              </div>
            )}
            {!loading && error && <div className="pptx-empty">{error}</div>}
            {!loading && !error && activeSlide && parsed && (
              <div className="pptx-stage-wrap" key={`slide-${slideIndex}-f${fontRevision}`}>
                <SlideCanvas slide={activeSlide} widthPt={parsed.widthPt} heightPt={parsed.heightPt} />
              </div>
            )}

            {totalSlides > 1 && (
              <div className="pptx-nav-overlay">
                <button
                  type="button"
                  className="pptx-nav-btn"
                  disabled={slideIndex <= 0}
                  onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                  aria-label="Previous slide"
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="pptx-nav-pill">
                  {slideIndex + 1} / {totalSlides}
                </span>
                <button
                  type="button"
                  className="pptx-nav-btn"
                  disabled={slideIndex >= totalSlides - 1}
                  onClick={() => setSlideIndex((i) => Math.min(totalSlides - 1, i + 1))}
                  aria-label="Next slide"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </main>
        </div>

        {showNotes && activeSlide && (
          <footer className="pptx-notes-bar">
            <div className="pptx-notes-label">
              {tr(language, { ro: 'NOTIȚE VORBITOR', en: 'SPEAKER NOTES', it: 'NOTE RELATORE' })} · #{slideIndex + 1}
            </div>
            <div className="pptx-notes-body">
              {activeSlide.notes ||
                tr(language, {
                  ro: 'Nicio notiță pentru acest slide.',
                  en: 'No speaker notes on this slide.',
                  it: 'Nessuna nota per questa diapositiva.',
                })}
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
