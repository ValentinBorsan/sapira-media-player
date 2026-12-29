import type { SapiraBookProject } from './booksStore';
import type { CoverLayer } from './coverDesign';

export function coverLayerSvg(project: SapiraBookProject, assets: Record<string,string>, layer: CoverLayer, s: number) {
  if (!layer.visible) return null;
  const asset = layer.imageAssetId === '__legacy__' ? project.coverDataUrl : (layer.imageAssetId ? assets[layer.imageAssetId] : undefined);
  const boundText = layer.binding === 'title' ? project.title : layer.binding === 'subtitle' ? project.subtitle : layer.binding === 'author' ? project.author : layer.text;
  const common = {
    opacity: layer.opacity,
    transform: `rotate(${layer.rotation} ${(layer.xMm + layer.widthMm / 2) * s} ${(layer.yMm + layer.heightMm / 2) * s})`,
  };
  if (layer.kind === 'image' && asset) {
    return <image key={layer.id} href={asset} x={layer.xMm * s} y={layer.yMm * s} width={layer.widthMm * s} height={layer.heightMm * s} preserveAspectRatio={layer.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'} {...common} />;
  }
  if (layer.kind === 'shape') {
    return (
      <rect
        key={layer.id}
        x={layer.xMm * s}
        y={layer.yMm * s}
        width={layer.widthMm * s}
        height={layer.heightMm * s}
        rx={(layer.borderRadiusMm || 0) * s}
        fill={layer.fill || '#20252b'}
        stroke={layer.stroke || 'none'}
        strokeWidth={(layer.strokeWidthMm || 0) * s}
        {...common}
      />
    );
  }
  if (layer.kind === 'text') {
    return (
      <foreignObject key={layer.id} x={layer.xMm * s} y={layer.yMm * s} width={layer.widthMm * s} height={layer.heightMm * s} {...common}>
        <div style={{
          width: '100%',
          height: '100%',
          color: layer.fill || '#20252b',
          fontFamily: `"${layer.fontFamily || 'Noto Serif'}", Georgia, serif`,
          fontSize: `${(layer.fontSizePt || 18) * (25.4 / 72) * s}px`,
          fontWeight: layer.fontWeight || 400,
          textAlign: layer.align || 'left',
          whiteSpace: 'pre-wrap',
          overflow: 'hidden',
          lineHeight: layer.lineHeight || 1.2,
          letterSpacing: layer.letterSpacingEm ? `${layer.letterSpacingEm}em` : undefined,
          wordBreak: 'break-word',
        }}>{boundText}</div>
      </foreignObject>
    );
  }
  return null;
}
