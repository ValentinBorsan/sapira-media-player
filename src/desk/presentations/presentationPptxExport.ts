import { buildStoredZipArchive } from '../../utils/officeWriter';
import {
  PRESENTATION_THEMES,
  type PresentationDeck,
  type SlideElement,
  type SlideTextElement,
} from './presentationModel';

function xmlEsc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hexNoHash(hex: string | undefined, fallback = '1F2320'): string {
  if (!hex) return fallback;
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean;
  return /^[0-9a-fA-F]{6}$/.test(full) ? full.toUpperCase() : fallback;
}

function dataUrlToBinary(dataUrl: string): { ext: 'png' | 'jpg'; mime: string; bytes: Uint8Array } | null {
  const m = /^data:([^;,]+);base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const mime = m[1].toLowerCase();
  const ext: 'png' | 'jpg' = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'png';
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { ext, mime: ext === 'jpg' ? 'image/jpeg' : 'image/png', bytes };
}

export function exportPresentationToPptx(
  deck: PresentationDeck,
  options?: { includeHidden?: boolean },
): { bytes: Uint8Array; slideCount: number } {
  const theme = PRESENTATION_THEMES[deck.themeId] || PRESENTATION_THEMES['editorial-ivory'];
  const slides = (options?.includeHidden ? deck.slides : deck.slides.filter((s) => !s.hidden));
  const list = slides.length > 0 ? slides : deck.slides;

  // Standard PowerPoint EMU dimensions: 16:9 = 12192000 x 6858000 (13.333 x 7.5 in), 4:3 = 9144000 x 6858000 (10 x 7.5 in)
  const slideCx = deck.aspectRatio === '4:3' ? 9144000 : 12192000;
  const slideCy = 6858000;

  const files: Array<{ name: string; content: string | Uint8Array }> = [];
  const mediaMap = new Map<string, { path: string; ext: 'png' | 'jpg' }>();
  let mediaCounter = 1;

  const registerMedia = (assetId: string): { path: string; ext: 'png' | 'jpg' } | null => {
    if (mediaMap.has(assetId)) return mediaMap.get(assetId)!;
    const asset = deck.assets?.[assetId];
    if (!asset) return null;
    const bin = dataUrlToBinary(asset.dataUrl);
    if (!bin) return null;
    const path = `ppt/media/image${mediaCounter++}.${bin.ext}`;
    files.push({ name: path, content: bin.bytes });
    const entry = { path, ext: bin.ext };
    mediaMap.set(assetId, entry);
    return entry;
  };

  const slideContentTypes: string[] = [];
  const presSlideRels: string[] = [];
  const presSlideIds: string[] = [];

  for (let i = 0; i < list.length; i++) {
    const slide = list[i];
    const sNum = i + 1;
    const rels: string[] = [
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`,
    ];
    let nextRelId = 2;
    const shapesXml: string[] = [];
    let shapeId = 2;

    // Background XML
    let bgXml = '';
    if (slide.backgroundGradient) {
      const c1 = hexNoHash(slide.backgroundGradient.from, 'F7F4EC');
      const c2 = hexNoHash(slide.backgroundGradient.to, 'E9E1CF');
      const ang = Math.round(((slide.backgroundGradient.angleDeg || 135) % 360) * 60000);
      bgXml = `<p:bg><p:bgPr><a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="${c1}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${c2}"/></a:gs></a:gsLst><a:lin ang="${ang}" scaled="1"/></a:gradFill><a:effectLst/></p:bgPr></p:bg>`;
    } else {
      const bgHex = hexNoHash(slide.backgroundOverride || theme.background, 'F7F4EC');
      bgXml = `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`;
    }

    // Background image rendered as full-bleed bottom picture + optional scrim rectangle
    if (slide.backgroundImage) {
      const media = registerMedia(slide.backgroundImage.assetId);
      if (media) {
        const rId = `rId${nextRelId++}`;
        rels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${media.path.split('/').pop()}"/>`);
        shapesXml.push(
          `<p:pic><p:nvPicPr><p:cNvPr id="${shapeId++}" name="BackgroundImage"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>` +
          `<p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
          `<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${slideCx}" cy="${slideCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`,
        );
        if (slide.backgroundImage.overlayOpacity && slide.backgroundImage.overlayOpacity > 0) {
          const scrimHex = hexNoHash(slide.backgroundImage.overlayColor || theme.background, '000000');
          const alpha = Math.round(slide.backgroundImage.overlayOpacity * 100000);
          shapesXml.push(
            `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="BackgroundScrim"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
            `<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${slideCx}" cy="${slideCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
            `<a:solidFill><a:srgbClr val="${scrimHex}"><a:alpha val="${alpha}"/></a:srgbClr></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`,
          );
        }
      }
    }

    // Elements
    for (const el of slide.elements as SlideElement[]) {
      const offX = Math.round((el.xPct / 100) * slideCx);
      const offY = Math.round((el.yPct / 100) * slideCy);
      const extX = Math.max(10000, Math.round((el.wPct / 100) * slideCx));
      const extY = Math.max(10000, Math.round((el.hPct / 100) * slideCy));

      if (el.kind === 'shape') {
        const prstMap: Record<string, string> = {
          circle: 'ellipse',
          rounded: 'roundRect',
          pill: 'roundRect',
          triangle: 'triangle',
          diamond: 'diamond',
          hexagon: 'hexagon',
          star: 'star5',
          'arrow-right': 'rightArrow',
          'arrow-left': 'leftArrow',
          callout: 'wedgeRoundRectCallout',
          line: 'line',
          'divider-dashed': 'line',
          frame: 'roundRect',
        };
        const prst = prstMap[el.shape] || 'rect';
        const fillHex = hexNoHash(el.fill, 'E5E7EB');
        const alpha = Math.round((el.opacity ?? 1) * 100000);
        const fillXml = el.fillTransparent || el.shape === 'frame' || el.shape === 'line' || el.shape === 'divider-dashed'
          ? '<a:noFill/>'
          : `<a:solidFill><a:srgbClr val="${fillHex}"><a:alpha val="${alpha}"/></a:srgbClr></a:solidFill>`;
        const dashVal = el.strokeStyle === 'dashed' || el.shape === 'divider-dashed' ? 'dash' : el.strokeStyle === 'dotted' ? 'sysDot' : 'solid';
        const lnXml = (el.stroke && el.strokeWidth) || el.shape === 'line' || el.shape === 'divider-dashed'
          ? `<a:ln w="${Math.round((el.strokeWidth || 2) * 12700)}"><a:solidFill><a:srgbClr val="${hexNoHash(el.stroke || el.fill)}"/></a:solidFill><a:prstDash val="${dashVal}"/></a:ln>`
          : `<a:ln><a:noFill/></a:ln>`;
        shapesXml.push(
          `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="Shape ${shapeId}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
          `<p:spPr><a:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${extX}" cy="${extY}"/></a:xfrm>` +
          `<a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>` +
          `${fillXml}${lnXml}</p:spPr></p:sp>`,
        );
      } else if (el.kind === 'image') {
        const media = registerMedia(el.assetId);
        if (media) {
          const rId = `rId${nextRelId++}`;
          rels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${media.path.split('/').pop()}"/>`);
          shapesXml.push(
            `<p:pic><p:nvPicPr><p:cNvPr id="${shapeId++}" name="${xmlEsc(el.alt || 'Image')}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>` +
            `<p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
            `<p:spPr><a:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${extX}" cy="${extY}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`,
          );
        }
      } else if (el.kind === 'table') {
        const cols = el.rows[0]?.length || 1;
        const colW = Math.round(extX / cols);
        const rowH = Math.round(extY / Math.max(1, el.rows.length));
        const gridCols = Array.from({ length: cols }, () => `<a:gridCol w="${colW}"/>`).join('');
        const accentHex = hexNoHash(theme.accent, '18795E');
        const surfHex = hexNoHash(theme.surface, 'EFE9DC');
        const inkHex = hexNoHash(theme.ink, '1F2320');
        const sz = Math.round(el.fontSizePt * 100);
        const rowsXml = el.rows.map((row, ri) => {
          const isH = el.headerRow && ri === 0;
          const cellsXml = row.map((cell) => {
            const fill = isH ? `<a:solidFill><a:srgbClr val="${accentHex}"/></a:solidFill>` : ri % 2 === 1 ? `<a:solidFill><a:srgbClr val="${surfHex}"/></a:solidFill>` : `<a:noFill/>`;
            const clr = isH ? 'FFFFFF' : inkHex;
            return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="${sz}" b="${isH ? 1 : 0}"><a:solidFill><a:srgbClr val="${clr}"/></a:solidFill></a:rPr><a:t>${xmlEsc(cell)}</a:t></a:r></a:p></a:txBody><a:tcPr>${fill}</a:tcPr></a:tc>`;
          }).join('');
          return `<a:tr h="${rowH}">${cellsXml}</a:tr>`;
        }).join('');
        shapesXml.push(
          `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${shapeId++}" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>` +
          `<p:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${extX}" cy="${extY}"/></p:xfrm>` +
          `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="${el.headerRow ? 1 : 0}" bandRow="1"/><a:tblGrid>${gridCols}</a:tblGrid>${rowsXml}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`,
        );
      } else if (el.kind === 'text') {
        const tEl = el as SlideTextElement;
        if (!tEl.text.trim()) continue;
        const alignAttr = tEl.align === 'center' ? 'ctr' : tEl.align === 'right' ? 'r' : 'l';
        const colorHex = hexNoHash(tEl.color || (tEl.role === 'subtitle' || tEl.role === 'caption' ? theme.muted : theme.ink));
        const sz = Math.round(tEl.fontSizePt * 100);
        const bold = tEl.fontWeight >= 600 ? 1 : 0;
        const italic = tEl.italic ? 1 : 0;
        const under = tEl.underline ? ' sng="1"' : '';
        const paragraphs = tEl.text.split('\n').map((line, li) => {
          const prefix = tEl.listStyle === 'bullet' ? '• ' : tEl.listStyle === 'numbered' ? `${li + 1}. ` : '';
          return `<a:p><a:pPr algn="${alignAttr}"/><a:r><a:rPr lang="en-US" sz="${sz}" b="${bold}" i="${italic}"${under}><a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill></a:rPr><a:t>${xmlEsc(prefix + line)}</a:t></a:r></a:p>`;
        }).join('');
        shapesXml.push(
          `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="Text ${shapeId}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
          `<p:spPr><a:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${extX}" cy="${extY}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
          `<p:txBody><a:bodyPr wrap="square" lIns="45720" tIns="22860" rIns="45720" bIns="22860"/><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`,
        );
      }
    }

    // Optional Footer & Slide Number
    const showFooter = !(deck.hideFooterOnTitle && slide.layout === 'title' && i === 0);
    if (showFooter && (deck.footerText || deck.showSlideNumbers)) {
      const fHex = hexNoHash(theme.muted, '64748B');
      if (deck.footerText) {
        shapesXml.push(
          `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="Footer"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
          `<p:spPr><a:xfrm><a:off x="400000" y="${slideCy - 360000}"/><a:ext cx="6000000" cy="240000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
          `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1000"><a:solidFill><a:srgbClr val="${fHex}"/></a:solidFill></a:rPr><a:t>${xmlEsc(deck.footerText)}</a:t></a:r></a:p></p:txBody></p:sp>`,
        );
      }
      if (deck.showSlideNumbers) {
        shapesXml.push(
          `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="SlideNum"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
          `<p:spPr><a:xfrm><a:off x="${slideCx - 1200000}" y="${slideCy - 360000}"/><a:ext cx="800000" cy="240000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
          `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="r"/><a:r><a:rPr lang="en-US" sz="1000"><a:solidFill><a:srgbClr val="${fHex}"/></a:solidFill></a:rPr><a:t>${sNum} / ${list.length}</a:t></a:r></a:p></p:txBody></p:sp>`,
        );
      }
    }

    const slideXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
      `<p:cSld>${bgXml}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapesXml.join('')}</p:spTree></p:cSld>` +
      `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

    files.push({ name: `ppt/slides/slide${sNum}.xml`, content: slideXml });
    files.push({
      name: `ppt/slides/_rels/slide${sNum}.xml.rels`,
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`,
    });

    slideContentTypes.push(`<Override PartName="/ppt/slides/slide${sNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
    const presRelId = `rId${sNum + 1}`;
    presSlideRels.push(`<Relationship Id="${presRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${sNum}.xml"/>`);
    presSlideIds.push(`<p:sldId id="${256 + sNum}" r:id="${presRelId}"/>`);
  }

  // Root & presentation boilerplate
  files.push({
    name: '[Content_Types].xml',
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Default Extension="png" ContentType="image/png"/>` +
      `<Default Extension="jpg" ContentType="image/jpeg"/>` +
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
      slideContentTypes.join('') +
      `</Types>`,
  });

  files.push({
    name: '_rels/.rels',
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>` +
      `</Relationships>`,
  });

  files.push({
    name: 'ppt/presentation.xml',
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
      `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${presSlideIds.join('')}</p:sldIdLst>` +
      `<p:sldSz cx="${slideCx}" cy="${slideCy}"/>` +
      `<p:notesSz cx="6858000" cy="9144000"/>` +
      `</p:presentation>`,
  });

  files.push({
    name: 'ppt/_rels/presentation.xml.rels',
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>` +
      presSlideRels.join('') +
      `</Relationships>`,
  });

  files.push({
    name: 'ppt/slideMasters/slideMaster1.xml',
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">` +
      `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>` +
      `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
      `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>` +
      `</p:sldMaster>`,
  });

  files.push({
    name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>` +
      `</Relationships>`,
  });

  files.push({
    name: 'ppt/slideLayouts/slideLayout1.xml',
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">` +
      `<p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>` +
      `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
  });

  files.push({
    name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    content:
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>` +
      `</Relationships>`,
  });

  return { bytes: buildStoredZipArchive(files), slideCount: list.length };
}
