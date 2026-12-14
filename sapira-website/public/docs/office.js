import {isImage,safeLink} from './content.js?v=69a7b027f2';
import {aligns,shapes,fontName,points,color} from './formatting.js?v=6934510164';
import {pack,archive} from './package.js?v=ae118b8e06';
import {exportContents,pageDimensions,pageFromDimensions,pageSettings} from './workspace.js?v=2';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const O='urn:oasis:names:tc:opendocument:xmlns:';
const T=O+'text:1.0', S=O+'style:1.0', F=O+'xsl-fo-compatible:1.0';
const odtType='application/vnd.oasis.opendocument.text';
const R='http://schemas.openxmlformats.org/package/2006/relationships';
const baseRel='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const esc=s=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
function xml(s){if(!s)throw Error('format');const d=new DOMParser().parseFromString(s,'application/xml');if(d.querySelector('parsererror')||d.doctype)throw Error('format');return d;}
const nodes=(root,ns,tag)=>Array.from(root.getElementsByTagNameNS(ns,tag));
const attr=(e,ns,k)=>e?.getAttributeNS(ns,k)||'';
const V='urn:schemas-microsoft-com:vml', D=O+'drawing:1.0', SVG=O+'svg-compatible:1.0';
const A='http://schemas.openxmlformats.org/drawingml/2006/main';
const WP='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const PIC='http://schemas.openxmlformats.org/drawingml/2006/picture';
function lengthPt(s,limit=true){
 const m=/^([\d.]+)(pt|cm|in|mm|px)$/.exec(s||'');
 if(!m)return 0;
 const value=Number(m[1])*({pt:1,cm:72/2.54,in:72,mm:72/25.4,px:.75})[m[2]];
 return limit?points(value):value;
}
function geometry(kind,ink,width){
 return {shape:kind,color:color(ink)||'#274a83',width:points(width)||48};
}
const XL='http://www.w3.org/1999/xlink', TB=O+'table:1.0', REL=baseRel.slice(0,-1);
async function loadPicture(get,path){
 if(!/\.(?:png|jpe?g)$/i.test(path))return '';
 const bytes=await get(path,true);if(!bytes)return '';
 const mime=/\.png$/i.test(path)?'image/png':'image/jpeg';
 return new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(new Blob([bytes],{type:mime}));});
}
async function readBlocks(root,ns,para,table,row,cell,parse){
 const out=[];
 for(const node of root.children){
  if(node.namespaceURI===ns&&node.localName===table){
   const cells=[];
   for(const tr of node.children){if(tr.localName!==row)continue;const line=[];
    for(const td of tr.children)if(td.localName===cell)line.push(await readBlocks(td,ns,para,table,row,cell,parse));
    if(line.length)cells.push(line);
   }
   if(cells.length)out.push({kind:'table',cells});
  }else if(para(node))out.push(parse(node));
  else if(node.children.length)out.push(...await readBlocks(node,ns,para,table,row,cell,parse));
 }
 return out;
}
function odRuns(parent,styles,inherited={}){
 const runs=[];
 for(const n of parent.childNodes){
  if(n.nodeType===3){runs.push({...inherited,s:n.data});continue;}
  if(n.nodeType!==1)continue;
  const name=n.localName;
  if(n.namespaceURI===D){
   const image=n.querySelector('[data-sapira-src]');
   if(image){runs.push({image:image.getAttribute('data-sapira-src'),width:lengthPt(attr(n,SVG,'width'))/0.75||240,height:lengthPt(attr(n,SVG,'height'))/0.75||150,alt:nodes(n,SVG,'desc')[0]?.textContent || nodes(n,SVG,'title')[0]?.textContent || ''});continue;}
   const kind=attr(n,D,'name').split('_')[0];
   if(shapes.includes(kind))runs.push(geometry(kind,styles.get(attr(n,D,'style-name'))?.fill,lengthPt(attr(n,SVG,'width'))));
   continue;
  }
  if(n.namespaceURI!==T)continue;
  if(name==='s')runs.push({...inherited,s:' '.repeat(Math.min(4096,Math.max(1,Number(attr(n,T,'c'))||1)))});
  else if(name==='tab'||name==='line-break')runs.push({...inherited,s:name==='tab'?'\t':'\n'});
  else if(['span','a'].includes(name))runs.push(...odRuns(n,styles,{...inherited,...styles.get(attr(n,T,'style-name'))?.text,...(name==='a'?{href:safeLink(attr(n,XL,'href'))}:{})}));
 }
 return runs;
}
export async function readOffice(file,fmt,onPage){
 const get=await archive(file);
 if(fmt==='docx'){
  const d=xml(await get('word/document.xml'));
  const numbering=await get('word/numbering.xml'), nums=new Map(), types=new Map();
  if(numbering){const n=xml(numbering);
   for(const a of nodes(n,W,'abstractNum'))types.set(attr(a,W,'abstractNumId'),attr(nodes(a,W,'numFmt')[0],W,'val'));
   for(const a of nodes(n,W,'num'))nums.set(attr(a,W,'numId'),types.get(attr(nodes(a,W,'abstractNumId')[0],W,'val')));}
  const styles=new Map(), stylePart=await get('word/styles.xml');
  if(stylePart)for(const e of nodes(xml(stylePart),W,'style'))styles.set(attr(e,W,'styleId'),e);
  function numberFor(style){
   const seen=new Set();
   while(styles.has(style)&&!seen.has(style)){
    seen.add(style);const e=styles.get(style),num=nodes(e,W,'numId')[0];
    if(num)return num;
    style=attr(nodes(e,W,'basedOn')[0],W,'val');
   }
  }
  const body=nodes(d,W,'body')[0];if(!body)throw Error('format');
  const rels=new Map(), part=await get('word/_rels/document.xml.rels');
  if(part)for(const e of xml(part).documentElement.children)rels.set(e.getAttribute('Id'),e);
  if(onPage){
   const section=nodes(d,W,'sectPr').at(-1), size=nodes(section||d,W,'pgSz')[0], margin=nodes(section||d,W,'pgMar')[0];
   const settings=pageFromDimensions(Number(attr(size,W,'w'))/20,Number(attr(size,W,'h'))/20,Number(attr(margin,W,'left'))/20);
   for(const type of ['header','footer']){
    const ref=nodes(section||d,W,type+'Reference').find(node=>attr(node,W,'type')==='default');
    const target=rels.get(attr(ref,REL,'id'));
    if(!target||target.getAttribute('TargetMode')==='External')continue;
    const filename=new URL(target.getAttribute('Target'),'https://package.invalid/word/').pathname.slice(1);
    const data=await get(filename);
    if(!data)continue;
    const part=xml(data);
    for(const field of nodes(part,W,'fldSimple')){
     if(attr(field,W,'instr').trim()==='PAGE'){settings.pageNumbers=true;field.remove();}
    }
    settings[type]=nodes(part,W,'t').map(node=>node.textContent).join('').trim();
   }
   onPage(pageSettings(settings));
  }
  const pictures=new Map();
  for(const image of [...nodes(d,V,'imagedata'),...nodes(d,A,'blip')]){
   const id=attr(image,REL,'id')||attr(image,REL,'embed'),rel=rels.get(id);
   if(!rel||rel.getAttribute('TargetMode')==='External')continue;
   const path=new URL(rel.getAttribute('Target'),'https://package.invalid/word/').pathname.slice(1);
   if(!pictures.has(path))pictures.set(path,await loadPicture(get,path));
   if(pictures.get(path))image.setAttribute('data-sapira-src',pictures.get(path));
  }
  return readBlocks(body,W,n=>n.namespaceURI===W&&n.localName==='p','tbl','tr','tc',p=>{
   const style=attr(nodes(p,W,'pStyle')[0],W,'val'),num=nodes(p,W,'numId')[0]||numberFor(style);
   const kind=num?(nums.get(attr(num,W,'val'))==='decimal'?'ol':'ul'):/^Heading[1-6]$/i.test(style)?'h'+style.slice(-1):'p';
   const runs=nodes(p,W,'r').filter(r=>r.closest('p')===p || !r.closest('p')).map(r=>{
    const on=k=>{const el=nodes(r,W,k)[0];return !!el&&!['0','false','off'].includes(attr(el,W,'val'));};
    const pict=nodes(r,W,'pict')[0],vector=pict?.firstElementChild;
    const inlineImage=r.querySelector('[data-sapira-src]');
    if(inlineImage){
     const ext=nodes(r,WP,'extent')[0],style=vector?.getAttribute('style')||'';
     const metadata=nodes(r,WP,'docPr')[0], picture=nodes(r,PIC,'cNvPr')[0];
     const alt=metadata?.getAttribute('descr') || picture?.getAttribute('descr')
      || metadata?.getAttribute('title') || vector?.getAttribute('alt') || '';
     return {image:inlineImage.getAttribute('data-sapira-src'),width:ext?Number(ext.getAttribute('cx'))/9525:lengthPt(/width:([^;]+)/.exec(style)?.[1])/.75,height:ext?Number(ext.getAttribute('cy'))/9525:lengthPt(/height:([^;]+)/.exec(style)?.[1])/.75,alt};
    }
    if(vector?.namespaceURI===V){
     const kind=vector.getAttribute('id')?.split('_')[1];
     if(shapes.includes(kind))return geometry(kind,vector.getAttribute('fillcolor'),lengthPt(/width:([^;]+)/.exec(vector.getAttribute('style'))?.[1]));
    }
    const s=Array.from(r.children).map(x=>x.localName==='t'?x.textContent:x.localName==='tab'?'\t':['br','cr'].includes(x.localName)?'\n':'').join('');
    return {s,href:safeLink(rels.get(attr(r.parentElement,REL,'id'))?.getAttribute('Target')),b:on('b'),i:on('i'),u:!!nodes(r,W,'u')[0]&&attr(nodes(r,W,'u')[0],W,'val')!=='none',
      font:fontName(attr(nodes(r,W,'rFonts')[0],W,'ascii')),size:points(+attr(nodes(r,W,'sz')[0],W,'val')/2),
      color:color('#'+attr(nodes(r,W,'color')[0],W,'val'))};
   });
   const jc=attr(nodes(p,W,'jc')[0],W,'val');return {kind,runs,indent:(+attr(nodes(p,W,'ind')[0],W,'left')||0)/20,spacing:(+attr(nodes(p,W,'spacing')[0],W,'line')||0)/240,align:jc==='both'?'justify':aligns.includes(jc)?jc:undefined};
  });
 }
 const d=xml(await get('content.xml')), body=nodes(d,O+'office:1.0','text')[0];
 if(!body)throw Error('format');
 const styles=new Map();const ext=await get('styles.xml');
 const externalStyles=ext&&xml(ext);
 if(onPage){
  const standard=externalStyles&&nodes(externalStyles,S,'master-page')[0];
  const layouts=[...(externalStyles?nodes(externalStyles,S,'page-layout'):[]),...nodes(d,S,'page-layout')];
  const layout=layouts.find(e=>attr(e,S,'name')===attr(standard,S,'page-layout-name'))||layouts[0];
  const props=layout&&nodes(layout,S,'page-layout-properties')[0];
  const settings=pageFromDimensions(lengthPt(attr(props,F,'page-width'),false),lengthPt(attr(props,F,'page-height'),false),lengthPt(attr(props,F,'margin-left')||attr(props,F,'margin')));
  for(const type of ['header','footer']){
   const part=standard&&nodes(standard,S,type)[0]?.cloneNode(true);
   if(!part)continue;
   for(const field of nodes(part,T,'page-number')){settings.pageNumbers=true;field.remove();}
   settings[type]=part.textContent.trim();
  }
  onPage(pageSettings(settings));
 }
 for(const root of [externalStyles,d].filter(Boolean))for(const e of nodes(root,S,'style')){
  const props=nodes(e,S,'text-properties')[0];
  const text={};
  if(attr(props,F,'font-weight')==='bold')text.b=true;
  if(attr(props,F,'font-style')==='italic')text.i=true;
  if(attr(props,S,'text-underline-style')&&attr(props,S,'text-underline-style')!=='none')text.u=true;
  const font=fontName(attr(props,F,'font-family')||attr(props,S,'font-name')),size=lengthPt(attr(props,F,'font-size')),ink=color(attr(props,F,'color'));
  if(font)text.font=font;if(size)text.size=size;if(ink)text.color=ink;
  const headingName=/^Heading[ _]([1-6])$/i.exec(attr(e,S,'display-name') || attr(e,S,'name').replace(/_20_/g,' '));
  const outline=Number(attr(e,S,'default-outline-level')) || Number(headingName?.[1]);
  styles.set(attr(e,S,'name'),{parent:attr(e,S,'parent-style-name'),outline,text,indent:lengthPt(attr(nodes(e,S,'paragraph-properties')[0],F,'margin-left')),spacing:parseFloat(attr(nodes(e,S,'paragraph-properties')[0],F,'line-height'))/100||0,align:attr(nodes(e,S,'paragraph-properties')[0],F,'text-align'),fill:attr(nodes(e,S,'graphic-properties')[0],D,'fill-color')});
 }
 function paragraphStyle(name){
  const chain=[],seen=new Set();
  while(styles.has(name)&&!seen.has(name)){
   seen.add(name);
   const style=styles.get(name);
   chain.unshift(style);
   name=style.parent;
  }
  const resolved={text:{}};
  for(const style of chain){
   Object.assign(resolved.text,style.text);
   for(const key of ['outline','indent','spacing','align']){
    if(style[key])resolved[key]=style[key];
   }
  }
  return resolved;
 }
 const lists=new Map();
 for(const root of [externalStyles,d].filter(Boolean))for(const e of nodes(root,T,'list-style'))
  lists.set(attr(e,S,'name'),e.firstElementChild?.localName==='list-level-style-number'?'ol':'ul');
 for(const img of nodes(body,D,'image')){const path=attr(img,XL,'href').replace(/^\.\//,'');const data=await loadPicture(get,path);if(data)img.setAttribute('data-sapira-src',data);}
 return readBlocks(body,TB,n=>n.namespaceURI===T&&['p','h'].includes(n.localName),'table','table-row','table-cell',e=>{
  let parent=e.parentElement;while(parent&&!(parent.namespaceURI===T&&parent.localName==='list'))parent=parent.parentElement;
  const para=paragraphStyle(attr(e,T,'style-name'));
  const outline=Number(attr(e,T,'outline-level'))||para.outline||(e.localName==='h'?1:0);
  const kind=parent?(lists.get(attr(parent,T,'style-name'))||'ul'):outline?'h'+Math.max(1,Math.min(6,outline)):'p';
  return {indent:para.indent,spacing:para.spacing,align:para.align,kind,runs:odRuns(e,styles,para.text)};
 });
}
function grouped(rows,render,list){
 let out='',group=[],kind='';
 const flush=()=>{if(group.length){out+=list(kind,group);group=[];}};
 for(const row of rows){if(kind!==row.kind)flush();kind=row.kind;
  if(kind==='ol'||kind==='ul')group.push(render(row));else out+=render(row);}
 flush();return out;
}
function shapeHeight(kind,width){return kind==='ellipse'?width:kind==='line'?2:width*(kind==='triangle'?.85:.6);}
function wordRun(r,id){
 if(shapes.includes(r.shape)){
  const width=points(r.width)||48,tag={rectangle:'rect',ellipse:'oval',triangle:'shape',line:'rect'}[r.shape];
  const attrs=' id="sapira_'+r.shape+'_'+id+'" style="width:'+width+'pt;height:'+shapeHeight(r.shape,width)+'pt" fillcolor="'+(color(r.color)||'#274a83')+'" stroked="f"';
  return '<w:r><w:pict><v:'+tag+attrs+(r.shape==='triangle'?' coordsize="100,100" path="m 50,0 l 100,100 0,100 x e"':'')+'/></w:pict></w:r>';
 }
 const font=fontName(r.font),ink=color(r.color),size=points(r.size);
 const props=(font?'<w:rFonts w:ascii="'+esc(font)+'" w:hAnsi="'+esc(font)+'"/>':'')+(r.b?'<w:b/>':'')+(r.i?'<w:i/>':'')+
  (ink?'<w:color w:val="'+ink.slice(1)+'"/>':'')+(size?'<w:sz w:val="'+size*2+'"/>':'')+(r.u?'<w:u w:val="single"/>':'');
 const text=r.s.split(/([\n\t])/).map(t=>t==='\n'?'<w:br/>':t==='\t'?'<w:tab/>':'<w:t xml:space="preserve">'+esc(t)+'</w:t>').join('');
 return '<w:r><w:rPr>'+props+'</w:rPr>'+text+'</w:r>';
}
export function writeOffice(rows,fmt,page){
 const {width:pageWidth,height:pageHeight,margin:pageMargin}=pageDimensions(page);
 const {header,footer,pageNumbers}=pageSettings(page);
 rows=exportContents(rows);
 const assets={},links=[],pathFor=new Map();
 function imagePath(r){
  if(pathFor.has(r.image))return pathFor.get(r.image);
  if(!isImage(r.image))throw Error('format');
  const ext=r.image.startsWith('data:image/png;')?'png':'jpg',id='im'+(pathFor.size+1);
  const path=(fmt==='odt'?'Pictures/':'word/media/')+id+'.'+ext;
  assets[path]=Uint8Array.from(atob(r.image.split(',')[1]),c=>c.charCodeAt(0));
  const result={id,path};pathFor.set(r.image,result);return result;
 }
 if(fmt==='odt'){
 const ns='xmlns:office="'+O+'office:1.0" xmlns:text="'+T+'" xmlns:style="'+S+'" xmlns:fo="'+F+'"';
 const definitions=new Map();
 function styleName(family,properties){
  if(!properties)return '';
  const key=family+properties;
  if(!definitions.has(key)){const name='S'+(definitions.size+1);
   definitions.set(key,{name,xml:'<style:style style:name="'+name+'" style:family="'+family+'">'+properties+'</style:style>'});}
  return definitions.get(key).name;
 }
 let objectId=0;
 const styles=
 '<text:list-style style:name="ul"><text:list-level-style-bullet text:level="1" text:bullet-char="•"/></text:list-style><text:list-style style:name="ol"><text:list-level-style-number text:level="1" style:num-format="1"/></text:list-style>';
 function renderODT(blocks){return grouped(blocks,row=>{
  if(row.kind==='table'){
   const border=styleName('table-cell','<style:table-cell-properties fo:border="0.5pt solid #9faab5" fo:padding="3pt"/>');
   return '<table:table table:name="Table'+(++objectId)+'"><table:table-column table:number-columns-repeated="'+Math.max(1,...row.cells.map(r=>r.length))+'"/>'+row.cells.map(c=>'<table:table-row>'+c.map(cell=>'<table:table-cell table:style-name="'+border+'">'+renderODT(cell.length?cell:[{kind:'p',runs:[]}])+'</table:table-cell>').join('')+'</table:table-row>').join('')+'</table:table>';
  }
  const h=row.kind.startsWith('h'),tag=h?'text:h':'text:p';
  const props=[aligns.includes(row.align)&&'fo:text-align="'+row.align+'"',row.indent&&'fo:margin-left="'+Number(row.indent)+'pt"',row.spacing&&'fo:line-height="'+Math.round(row.spacing*100)+'%"'].filter(Boolean).join(' ');
  const align=props?styleName('paragraph','<style:paragraph-properties '+props+'/>'):'';
  return '<'+tag+(align?' text:style-name="'+align+'"':'')+(h?' text:outline-level="'+row.kind[1]+'"':'')+'>'+row.runs.map(r=>{
   if(r.image){const {path}=imagePath(r);return '<draw:frame draw:name="Image'+(++objectId)+'" text:anchor-type="as-char" svg:width="'+(r.width*.75)+'pt" svg:height="'+(r.height*.75)+'pt"><draw:image xlink:href="'+path+'" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>'+(r.alt?'<svg:desc>'+esc(r.alt)+'</svg:desc>':'')+'</draw:frame>';}
   if(shapes.includes(r.shape)){
    const width=points(r.width)||48,height=shapeHeight(r.shape,width),ink=color(r.color)||'#274a83';
    const name=styleName('graphic','<style:graphic-properties draw:fill="solid" draw:fill-color="'+ink+'" draw:stroke="none"/>');
    const tag={ellipse:'ellipse',rectangle:'rect',triangle:'polygon',line:'rect'}[r.shape];
    return '<draw:'+tag+' draw:name="'+r.shape+'_'+(++objectId)+'" draw:style-name="'+name+'" text:anchor-type="as-char" svg:width="'+width+'pt" svg:height="'+height+'pt"'+(tag==='polygon'?' svg:viewBox="0 0 100 100" draw:points="50,0 100,100 0,100"':'')+'/>';
   }
   const props=[r.b&&'fo:font-weight="bold"',r.i&&'fo:font-style="italic"',r.u&&'style:text-underline-style="solid" style:text-underline-type="single"',
     fontName(r.font)&&'fo:font-family="'+esc(fontName(r.font))+'"',points(r.size)&&'fo:font-size="'+points(r.size)+'pt"',color(r.color)&&'fo:color="'+color(r.color)+'"'].filter(Boolean).join(' ');
   const k=props?styleName('text','<style:text-properties '+props+'/>'):'';
   const t=esc(r.s).replace(/ +/g,x=>'<text:s text:c="'+x.length+'"/>').replace(/\t/g,'<text:tab/>').replace(/\n/g,'<text:line-break/>');
   const span=k?'<text:span text:style-name="'+k+'">'+t+'</text:span>':t;return safeLink(r.href)?'<text:a xlink:type="simple" xlink:href="'+esc(r.href)+'">'+span+'</text:a>':span;
  }).join('')+'</'+tag+'>';
 },(k,g)=>'<text:list text:style-name="'+k+'">'+g.map(x=>'<text:list-item>'+x+'</text:list-item>').join('')+'</text:list>');}
 const body=renderODT(rows);
 const odtHeader=header?'<style:header><text:p>'+esc(header)+'</text:p></style:header>':'';
 const odtFooter=footer||pageNumbers?'<style:footer><text:p>'+esc(footer||'')+
  (pageNumbers?' <text:page-number text:select-page="current">1</text:page-number>':'')+
  '</text:p></style:footer>':'';
 const odtPage='<office:document-styles '+ns+' office:version="1.2"><office:automatic-styles>'+
  '<style:page-layout style:name="SapiraPage"><style:page-layout-properties fo:page-width="'+pageWidth+'pt" fo:page-height="'+pageHeight+
  'pt" fo:margin="'+pageMargin+'pt" style:print-orientation="'+(pageWidth>pageHeight?'landscape':'portrait')+
  '"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="SapiraPage">'+odtHeader+odtFooter+'</style:master-page></office:master-styles></office:document-styles>';
 return pack({mimetype:odtType,'content.xml':'<office:document-content '+ns+' xmlns:table="'+TB+'" xmlns:xlink="'+XL+'" xmlns:draw="'+D+'" xmlns:svg="'+SVG+'" office:version="1.2"><office:automatic-styles>'+styles+[...definitions.values()].map(s=>s.xml).join('')+'</office:automatic-styles><office:body><office:text>'+body+'</office:text></office:body></office:document-content>',
 'styles.xml':odtPage,
 'META-INF/manifest.xml':'<manifest:manifest xmlns:manifest="'+O+'manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="'+odtType+'"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>'+Object.keys(assets).map(path=>'<manifest:file-entry manifest:full-path="'+path+'" manifest:media-type="image/'+(path.endsWith('.png')?'png':'jpeg')+'"/>').join('')+'</manifest:manifest>',...assets},odtType);
 }
 const rel=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+baseRel+type+'" Target="'+target+'"/>';
 const rels=body=>'<Relationships xmlns="'+R+'">'+body+'</Relationships>';
 const typ='application/vnd.openxmlformats-officedocument.wordprocessingml.';
 const instances=[];
 let objectCount=0;
 function docRun(r){
  const n=++objectCount;
  if(r.image){
   const {id}=imagePath(r),cx=Math.round((r.width||240)*9525),cy=Math.round((r.height||150)*9525);
   const size=' cx="'+cx+'" cy="'+cy+'"';
   const alt=r.alt?' descr="'+esc(r.alt)+'"':'';
   return '<w:r><w:drawing><wp:inline><wp:extent'+size+'/><wp:docPr id="'+n+'" name="Image '+n+'"'+alt+'/>'+
    '<a:graphic><a:graphicData uri="'+PIC+'"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="Image '+n+'"'+alt+'/><pic:cNvPicPr/></pic:nvPicPr>'+
    '<pic:blipFill><a:blip r:embed="'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
    '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext'+size+'/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'+
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  const run=wordRun(r,n);if(!safeLink(r.href))return run;
  const id='link'+n;links.push('<Relationship Id="'+id+'" Type="'+baseRel+'hyperlink" Target="'+esc(r.href)+'" TargetMode="External"/>');return '<w:hyperlink r:id="'+id+'">'+run+'</w:hyperlink>';
 }
 function renderWord(blocks){
  let prev='',numId=0;
  return blocks.map(row=>{
  if(row.kind==='table'){
   prev='';
   const cols=Math.max(1,...row.cells.map(r=>r.length)),width=Math.floor(9000/cols);
   return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="9FAAB5"/>').join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+('<w:gridCol w:w="'+width+'"/>').repeat(cols)+'</w:tblGrid>'+row.cells.map(line=>'<w:tr>'+line.map(cell=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/></w:tcPr>'+renderWord(cell.length?cell:[{kind:'p',runs:[]}])+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>';
  }
  const list=['ol','ul'].includes(row.kind);
  if(list&&row.kind!==prev){
   numId=instances.length+1;
   instances.push('<w:num w:numId="'+numId+'"><w:abstractNumId w:val="'+(row.kind==='ul'?0:1)+'"/></w:num>');
  }
  prev=row.kind;
  const p=list?'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="'+numId+'"/></w:numPr>':row.kind.startsWith('h')?'<w:pStyle w:val="Heading'+row.kind[1]+'"/>':'';
  const align=aligns.includes(row.align)?'<w:jc w:val="'+(row.align==='justify'?'both':row.align)+'"/>':'';
  const metrics=(row.spacing?'<w:spacing w:line="'+Math.round(row.spacing*240)+'" w:lineRule="auto"/>':'')+(row.indent?'<w:ind w:left="'+Math.round(row.indent*20)+'"/>':'');
  return '<w:p><w:pPr>'+p+metrics+align+'</w:pPr>'+row.runs.map(docRun).join('')+'</w:p>';
 }).join('');}
 const body=renderWord(rows);
 const marginTwips=pageMargin*20, parts={}, overrides=[], relationships=[], references=[];
 const addPagePart=(type,tag,text,number)=>{
  const path=type+'1.xml', id='sapira-'+type;
  overrides.push('<Override PartName="/word/'+path+'" ContentType="'+typ+type+'+xml"/>');
  relationships.push(rel(id,type,path));
  references.push('<w:'+type+'Reference w:type="default" r:id="'+id+'"/>');
  parts['word/'+path]='<w:'+tag+' xmlns:w="'+W+'"><w:p>'+
   (text?wordRun({s:text},0):'')+
   (number?'<w:r><w:t xml:space="preserve"> </w:t></w:r><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple>':'')+
   '</w:p></w:'+tag+'>';
 };
 if(header)addPagePart('header','hdr',header,false);
 if(footer||pageNumbers)addPagePart('footer','ftr',footer,pageNumbers);
 const wordPage='<w:sectPr>'+references.join('')+'<w:pgSz w:w="'+pageWidth*20+'" w:h="'+pageHeight*20+'"'+(pageWidth>pageHeight?' w:orient="landscape"':'')+'/><w:pgMar '+
  ['top','right','bottom','left'].map(side=>'w:'+side+'="'+marginTwips+'"').join(' ')+' w:header="'+Math.min(360,marginTwips/2)+'" w:footer="'+Math.min(360,marginTwips/2)+'" w:gutter="0"/></w:sectPr>';
 const styles=Array.from({length:6},(_,i)=>'<w:style w:type="paragraph" w:styleId="Heading'+(i+1)+'"><w:name w:val="heading '+(i+1)+'"/><w:pPr><w:outlineLvl w:val="'+i+'"/></w:pPr><w:rPr><w:b/><w:sz w:val="'+Math.max(24,40-i*3)+'"/></w:rPr></w:style>').join('');
 const num=['bullet','decimal'].map((type,i)=>'<w:abstractNum w:abstractNumId="'+i+'"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="'+type+'"/><w:lvlText w:val="'+(i?'%1.':'•')+'"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>').join('');
 return pack({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+[['document','document.main'],['styles','styles'],['numbering','numbering']].map(([n,t])=>'<Override PartName="/word/'+n+'.xml" ContentType="'+typ+t+'+xml"/>').join('')+overrides.join('')+'</Types>',
 '_rels/.rels':rels(rel('rId1','officeDocument','word/document.xml')),
 'word/_rels/document.xml.rels':rels(rel('rId1','styles','styles.xml')+rel('rId2','numbering','numbering.xml')+relationships.join('')+links.join('')+[...pathFor.values()].map(({id,path})=>rel(id,'image',path.slice(5))).join('')),
 'word/document.xml':'<w:document xmlns:w="'+W+'" xmlns:v="'+V+'" xmlns:r="'+REL+'" xmlns:wp="'+WP+'" xmlns:a="'+A+'" xmlns:pic="'+PIC+'"><w:body>'+body+wordPage+'</w:body></w:document>',
 'word/styles.xml':'<w:styles xmlns:w="'+W+'">'+styles+'</w:styles>',
 'word/numbering.xml':'<w:numbering xmlns:w="'+W+'">'+num+instances.join('')+'</w:numbering>',...parts,...assets},typ+'document');
}
