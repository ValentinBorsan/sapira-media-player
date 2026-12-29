import type {
  PresentationThemeSpec,
  SlideChartElement,
  SlideChartKind,
  SlideShapeKind,
  SlideStrokeStyle,
} from './presentationModel';

export const SHAPE_ITEMS: Array<{ id: SlideShapeKind; group: 'shape' | 'line'; ro: string; it: string; en: string }> = [
  { id: 'rect', group: 'shape', ro: 'Dreptunghi', it: 'Rettangolo', en: 'Rectangle' },
  { id: 'rounded', group: 'shape', ro: 'Card rotunjit', it: 'Arrotondato', en: 'Rounded' },
  { id: 'pill', group: 'shape', ro: 'Pastilă', it: 'Pillola', en: 'Pill' },
  { id: 'circle', group: 'shape', ro: 'Cerc', it: 'Cerchio', en: 'Circle' },
  { id: 'triangle', group: 'shape', ro: 'Triunghi', it: 'Triangolo', en: 'Triangle' },
  { id: 'diamond', group: 'shape', ro: 'Romb', it: 'Rombo', en: 'Diamond' },
  { id: 'hexagon', group: 'shape', ro: 'Hexagon', it: 'Esagono', en: 'Hexagon' },
  { id: 'star', group: 'shape', ro: 'Stea', it: 'Stella', en: 'Star' },
  { id: 'arrow-right', group: 'shape', ro: 'Săgeată →', it: 'Freccia →', en: 'Arrow →' },
  { id: 'arrow-left', group: 'shape', ro: 'Săgeată ←', it: 'Freccia ←', en: 'Arrow ←' },
  { id: 'callout', group: 'shape', ro: 'Callout', it: 'Fumetto', en: 'Callout' },
  { id: 'line', group: 'line', ro: 'Linie continuă', it: 'Linea continua', en: 'Solid line' },
  { id: 'divider-dashed', group: 'line', ro: 'Linie punctată', it: 'Linea tratteggiata', en: 'Dashed line' },
  { id: 'frame', group: 'line', ro: 'Chenar / Ramă', it: 'Cornice', en: 'Border frame' },
];

export const CHART_ITEMS: Array<{ id: SlideChartKind; ro: string; it: string; en: string }> = [
  { id: 'bar', ro: 'Bare verticale', it: 'Barre verticali', en: 'Vertical bars' },
  { id: 'bar-h', ro: 'Bare orizontale', it: 'Barre orizzontali', en: 'Horizontal bars' },
  { id: 'line', ro: 'Linie', it: 'Linea', en: 'Line chart' },
  { id: 'area', ro: 'Arie', it: 'Area', en: 'Area chart' },
  { id: 'pie', ro: 'Plăcintă (Pie)', it: 'Torta (Pie)', en: 'Pie chart' },
  { id: 'donut', ro: 'Inel (Donut)', it: 'Ciambella (Donut)', en: 'Donut chart' },
];

function dashAttr(style?: SlideStrokeStyle, shape?: SlideShapeKind): string | undefined {
  if (style === 'dashed' || shape === 'divider-dashed') return '7 5';
  if (style === 'dotted') return '2 4';
  return undefined;
}

export function ShapeSvg({
  shape,
  fill = 'currentColor',
  fillTransparent = false,
  stroke,
  strokeWidth = 2,
  strokeStyle = 'solid',
  borderRadiusPx,
  preview = false,
}: {
  shape: SlideShapeKind;
  fill?: string;
  fillTransparent?: boolean;
  stroke?: string;
  strokeWidth?: number;
  strokeStyle?: SlideStrokeStyle;
  borderRadiusPx?: number;
  preview?: boolean;
}) {
  const isLine = shape === 'line' || shape === 'divider-dashed';
  const isFrame = shape === 'frame';
  const actualFill = isLine || isFrame || fillTransparent ? 'none' : fill;
  const actualStroke = isLine ? (stroke || fill) : stroke;
  const sw = preview ? 5 : Math.max(0, strokeWidth);
  const dash = dashAttr(strokeStyle, shape);

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio={preview ? 'xMidYMid meet' : 'none'}
      style={{ width: '100%', height: '100%', display: 'block', overflow: 'visible' }}
      aria-hidden="true"
    >
      {shape === 'rect' && (
        <rect x="3" y="3" width="94" height="94" rx={borderRadiusPx ? Math.min(40, borderRadiusPx) : 0} fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'rounded' && (
        <rect x="3" y="3" width="94" height="94" rx={borderRadiusPx !== undefined ? Math.min(45, borderRadiusPx) : 16} fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'frame' && (
        <rect x="4" y="4" width="92" height="92" rx={borderRadiusPx !== undefined ? Math.min(45, borderRadiusPx) : 10} fill="none" stroke={actualStroke || fill} strokeWidth={Math.max(2, sw)} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'pill' && (
        <rect x="3" y="18" width="94" height="64" rx="32" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'circle' && (
        <ellipse cx="50" cy="50" rx="46" ry="46" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'triangle' && (
        <polygon points="50,5 95,93 5,93" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'diamond' && (
        <polygon points="50,4 96,50 50,96 4,50" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'hexagon' && (
        <polygon points="25,6 75,6 96,50 75,94 25,94 4,50" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'star' && (
        <polygon points="50,4 63,35 96,38 71,60 79,93 50,75 21,93 29,60 4,38 37,35" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'arrow-right' && (
        <polygon points="4,30 60,30 60,12 96,50 60,88 60,70 4,70" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'arrow-left' && (
        <polygon points="96,30 40,30 40,12 4,50 40,88 40,70 96,70" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
      {shape === 'callout' && (
        <path d="M12,10 H88 A8,8 0 0 1 96,18 V66 A8,8 0 0 1 88,74 H40 L20,92 L24,74 H12 A8,8 0 0 1 4,66 V18 A8,8 0 0 1 12,10 Z" fill={actualFill} stroke={actualStroke} strokeWidth={sw} strokeDasharray={dash} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
      {(shape === 'line' || shape === 'divider-dashed') && (
        <line x1="2" y1="50" x2="98" y2="50" stroke={actualStroke} strokeWidth={Math.max(2, sw)} strokeLinecap="round" strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}

const CHART_PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316', '#6366f1'];

export function ChartSvg({
  element,
  theme,
}: {
  element: SlideChartElement;
  theme: PresentationThemeSpec;
}) {
  const data = element.data.length > 0 ? element.data : [{ label: 'A', value: 50 }];
  const colors = data.map((d, i) => d.color || (i === 0 ? theme.accent : CHART_PALETTE[i % CHART_PALETTE.length]));
  const maxVal = Math.max(1, ...data.map((d) => Math.max(0, d.value)));
  const totalVal = Math.max(1, data.reduce((sum, d) => sum + Math.max(0, d.value), 0));
  const topOffset = element.title ? 34 : 14;

  if (element.chartKind === 'pie' || element.chartKind === 'donut') {
    const cx = element.showLegend ? 135 : 200;
    const cy = 128 + (element.title ? 10 : 0);
    const r = 82;
    const innerR = element.chartKind === 'donut' ? 46 : 0;
    let angle = -Math.PI / 2;

    const slices = data.map((pt, i) => {
      const frac = Math.max(0, pt.value) / totalVal;
      const sweep = Math.max(0.001, frac * Math.PI * 2);
      const startA = angle;
      const endA = angle + sweep;
      angle = endA;
      const largeArc = sweep > Math.PI ? 1 : 0;
      const x1 = cx + r * Math.cos(startA);
      const y1 = cy + r * Math.sin(startA);
      const x2 = cx + r * Math.cos(endA);
      const y2 = cy + r * Math.sin(endA);
      let d = '';
      if (innerR > 0) {
        const ix1 = cx + innerR * Math.cos(endA);
        const iy1 = cy + innerR * Math.sin(endA);
        const ix2 = cx + innerR * Math.cos(startA);
        const iy2 = cy + innerR * Math.sin(startA);
        d = `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`;
      } else {
        d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
      }
      return { d, color: colors[i], pct: Math.round(frac * 100), pt };
    });

    return (
      <svg viewBox="0 0 400 250" style={{ width: '100%', height: '100%', display: 'block' }}>
        <rect x="0" y="0" width="400" height="250" rx="10" fill={theme.surface} fillOpacity="0.55" />
        {element.title && (
          <text x="18" y="26" fill={theme.ink} fontSize="14" fontWeight="700">{element.title}</text>
        )}
        {slices.map((s, i) => (
          <path key={i} d={s.d} fill={s.color} stroke={theme.background} strokeWidth="2" />
        ))}
        {element.chartKind === 'donut' && element.showValues && (
          <text x={cx} y={cy + 5} textAnchor="middle" fill={theme.ink} fontSize="16" fontWeight="700">{totalVal}</text>
        )}
        {element.showLegend && (
          <g transform={`translate(245, ${topOffset + 22})`}>
            {slices.map((s, i) => (
              <g key={i} transform={`translate(0, ${i * 26})`}>
                <rect x="0" y="0" width="11" height="11" rx="3" fill={s.color} />
                <text x="17" y="10" fill={theme.ink} fontSize="11">{s.pt.label.slice(0, 14)}</text>
                {element.showValues && (
                  <text x="136" y="10" textAnchor="end" fill={theme.muted} fontSize="11" fontWeight="600">{s.pct}%</text>
                )}
              </g>
            ))}
          </g>
        )}
      </svg>
    );
  }

  if (element.chartKind === 'bar-h') {
    const plotTop = topOffset + 10;
    const plotH = 225 - plotTop;
    const rowH = plotH / data.length;
    const barH = Math.min(28, rowH * 0.6);
    return (
      <svg viewBox="0 0 400 250" style={{ width: '100%', height: '100%', display: 'block' }}>
        <rect x="0" y="0" width="400" height="250" rx="10" fill={theme.surface} fillOpacity="0.55" />
        {element.title && (
          <text x="18" y="26" fill={theme.ink} fontSize="14" fontWeight="700">{element.title}</text>
        )}
        {data.map((pt, i) => {
          const y = plotTop + i * rowH + (rowH - barH) / 2;
          const bw = Math.max(6, (Math.max(0, pt.value) / maxVal) * 260);
          return (
            <g key={i}>
              <text x="16" y={y + barH / 2 + 4} fill={theme.ink} fontSize="11">{pt.label.slice(0, 10)}</text>
              <rect x="86" y={y} width={bw} height={barH} rx="5" fill={colors[i]} />
              {element.showValues && (
                <text x={92 + bw} y={y + barH / 2 + 4} fill={theme.muted} fontSize="11" fontWeight="600">{pt.value}</text>
              )}
            </g>
          );
        })}
      </svg>
    );
  }

  if (element.chartKind === 'line' || element.chartKind === 'area') {
    const plotLeft = 36;
    const plotRight = 376;
    const plotTop = topOffset + 16;
    const plotBottom = 212;
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;
    const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;
    const coords = data.map((pt, i) => ({
      x: data.length > 1 ? plotLeft + i * stepX : plotLeft + plotW / 2,
      y: plotBottom - (Math.max(0, pt.value) / maxVal) * plotH,
      pt,
    }));
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${plotBottom} L ${coords[0].x} ${plotBottom} Z`;

    return (
      <svg viewBox="0 0 400 250" style={{ width: '100%', height: '100%', display: 'block' }}>
        <rect x="0" y="0" width="400" height="250" rx="10" fill={theme.surface} fillOpacity="0.55" />
        {element.title && (
          <text x="18" y="26" fill={theme.ink} fontSize="14" fontWeight="700">{element.title}</text>
        )}
        {[0, 0.5, 1].map((g, gi) => (
          <line key={gi} x1={plotLeft} y1={plotTop + plotH * g} x2={plotRight} y2={plotTop + plotH * g} stroke={theme.muted} strokeOpacity="0.22" strokeDasharray="3 3" />
        ))}
        {element.chartKind === 'area' && <path d={areaPath} fill={theme.accent} fillOpacity="0.2" />}
        <path d={linePath} fill="none" stroke={theme.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r="4.5" fill={theme.background} stroke={theme.accent} strokeWidth="2.5" />
            {element.showValues && (
              <text x={c.x} y={c.y - 9} textAnchor="middle" fill={theme.ink} fontSize="10.5" fontWeight="600">{c.pt.value}</text>
            )}
            <text x={c.x} y={plotBottom + 18} textAnchor="middle" fill={theme.muted} fontSize="11">{c.pt.label.slice(0, 10)}</text>
          </g>
        ))}
      </svg>
    );
  }

  // Default: vertical bars
  const plotLeft = 26;
  const plotRight = 376;
  const plotTop = topOffset + 18;
  const plotBottom = 212;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;
  const slotW = plotW / data.length;
  const barW = Math.min(54, slotW * 0.58);

  return (
    <svg viewBox="0 0 400 250" style={{ width: '100%', height: '100%', display: 'block' }}>
      <rect x="0" y="0" width="400" height="250" rx="10" fill={theme.surface} fillOpacity="0.55" />
      {element.title && (
        <text x="18" y="26" fill={theme.ink} fontSize="14" fontWeight="700">{element.title}</text>
      )}
      {[0, 0.5, 1].map((g, gi) => (
        <line key={gi} x1={plotLeft} y1={plotTop + plotH * g} x2={plotRight} y2={plotTop + plotH * g} stroke={theme.muted} strokeOpacity="0.22" strokeDasharray="3 3" />
      ))}
      {data.map((pt, i) => {
        const bh = Math.max(4, (Math.max(0, pt.value) / maxVal) * plotH);
        const bx = plotLeft + i * slotW + (slotW - barW) / 2;
        const by = plotBottom - bh;
        return (
          <g key={i}>
            <rect x={bx} y={by} width={barW} height={bh} rx="5" fill={colors[i]} />
            {element.showValues && (
              <text x={bx + barW / 2} y={by - 6} textAnchor="middle" fill={theme.ink} fontSize="11" fontWeight="600">{pt.value}</text>
            )}
            <text x={bx + barW / 2} y={plotBottom + 18} textAnchor="middle" fill={theme.muted} fontSize="11">{pt.label.slice(0, 10)}</text>
          </g>
        );
      })}
    </svg>
  );
}
