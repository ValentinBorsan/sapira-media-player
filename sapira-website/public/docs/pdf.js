// A4 pages in points. Raster pages keep the browser's fonts and Unicode glyphs offline.
import {isImage,safeLink} from './content.js?v=69a7b027f2';
import {exportContents,pageDimensions,pageSettings} from "./workspace.js?v=2";
function dataBytes(url){return Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),c=>c.charCodeAt(0));}
function pdfFile(pages,W,H){
 const enc=new TextEncoder(),chunks=[],offsets=[0];let cursor=0;
 function add(part){const bytes=typeof part==='string'?enc.encode(part):part;chunks.push(bytes);cursor+=bytes.length;}
 function object(id,...parts){offsets[id]=cursor;add(id+' 0 obj\n');parts.forEach(add);add('\nendobj\n');}
 add('%PDF-1.4\n');const pageIds=[];let id=3;
 // The visible page is rasterized. A Unicode text layer gives search and selection the original words.
 const chars=[...new Set(pages.flatMap(p=>p.words.flatMap(w=>Array.from(w.text))))];
 const glyphs=new Map(),fonts=[];const glyph=id++;object(glyph,'<< /Length 10 >>\nstream\n1000 0 d0\nendstream');
 const utf16=ch=>ch.split('').map(c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join('');
 for(let start=0;start<chars.length;start+=220){
  const subset=chars.slice(start,start+220),font=id++,map=id++,name='F'+fonts.length;fonts.push('/'+name+' '+font+' 0 R');
  const mappings=subset.map((ch,i)=>{const code=(i+1).toString(16).padStart(2,'0');glyphs.set(ch,{name,code});return '<'+code+'> <'+utf16(ch)+'>';});
  let cmap='/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Sapira) /Ordering (Unicode) /Supplement 0 >> def /CMapName /SapiraUnicode def /CMapType 2 def 1 begincodespacerange <01> <FF> endcodespacerange\n';
  for(let i=0;i<mappings.length;i+=100){const part=mappings.slice(i,i+100);cmap+=part.length+' beginbfchar\n'+part.join('\n')+'\nendbfchar\n';}
  cmap+='endcmap CMapName currentdict /CMap defineresource pop end end';
  object(map,'<< /Length '+cmap.length+' >>\nstream\n'+cmap+'\nendstream');
  object(font,'<< /Type /Font /Subtype /Type3 /Name /'+name+' /FontBBox [0 -200 1000 800] /FontMatrix [.001 0 0 .001 0 0] /FirstChar 1 /LastChar '+subset.length+' /Widths ['+subset.map(()=>1000).join(' ')+'] /Encoding << /Type /Encoding /Differences [1 '+subset.map((_,i)=>'/g'+i).join(' ')+'] >> /CharProcs << '+subset.map((_,i)=>'/g'+i+' '+glyph+' 0 R').join(' ')+' >> /Resources << >> /ToUnicode '+map+' 0 R >>');
 }
 function textLayer(word){
  const letters=Array.from(word.text);if(!letters.length||!word.w)return '';
  let x=word.x,out='',run='',face='';
  const advance=word.w/letters.length;
  function flush(){if(!run)return;out+=' BT /'+face+' '+word.size+' Tf 3 Tr '+(100*advance/word.size).toFixed(4)+' Tz 1 0 0 1 '+x.toFixed(3)+' '+(H-word.y-word.size*.8).toFixed(3)+' Tm <'+run+'> Tj ET';x+=advance*run.length/2;run='';}
  for(const ch of letters){const glyph=glyphs.get(ch);if(glyph.name!==face){flush();face=glyph.name;}run+=glyph.code;}
  flush();return out;
 }
 for(const p of pages){
  const page=id++,image=id++,content=id++,ann=[];
  pageIds.push(page+' 0 R');const stream='q '+W+' 0 0 '+H+' 0 0 cm /PageImage Do Q'+p.words.map(textLayer).join('');
  object(image,'<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width '+p.width+' /Height '+p.height+' /Filter /DCTDecode /Length '+p.bytes.length+' >>\nstream\n',p.bytes,'\nendstream');
  object(content,'<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
  for(const a of p.links){const link=id++;ann.push(link+' 0 R');const href=a.url.replace(/[\\()]/g,'\\$&');
   object(link,'<< /Type /Annot /Subtype /Link /Rect ['+[a.x,H-a.y-a.h,a.x+a.w,H-a.y].join(' ')+'] /Border [0 0 0] /A << /S /URI /URI ('+href+') >> >>');}
  object(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << '+fonts.join(' ')+' >> /XObject << /PageImage '+image+' 0 R >> >> /Contents '+content+' 0 R /Annots ['+ann.join(' ')+'] >>');
 }
 object(1,'<< /Type /Catalog /Pages 2 0 R >>');object(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pageIds.join(' ')+'] >>');
 const start=cursor;add('xref\n0 '+id+'\n0000000000 65535 f \n');
 for(let i=1;i<id;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size '+id+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF');
 return new Blob(chunks,{type:'application/pdf'});
}
export async function makePDF(rows,title,settings){
 const {width:W,height:H,margin:M}=pageDimensions(settings);
 const {header,footer,pageNumbers}=pageSettings(settings);
 await document.fonts.ready;
 const canvas=document.createElement('canvas');canvas.width=W*2;canvas.height=H*2;
 const c=canvas.getContext('2d');c.scale(2,2);
 const pages=[],images=new Map();let y=M,links=[],words=[];
 function clear(){c.fillStyle='#fff';c.fillRect(0,0,W,H);y=M;links=[];words=[];}
 function marginText(value,x,y,align='left',maxWidth=W-M*2){
  if(!value)return;
  c.font='9px Georgia';c.fillStyle='#455269';c.textBaseline='top';
  const width=Math.min(c.measureText(value).width,maxWidth);
  const left=align==='right'?x-width:x;
  c.fillText(value,left,y,maxWidth);
  words.push({text:value,x:left,y,size:9,w:width});
 }
 function finish(){
  marginText(header,M,Math.max(4,M/2-5));
  const bottom=H-M/2-5;
  marginText(footer,M,bottom,'left',W-M*2-(pageNumbers?42:0));
  if(pageNumbers)marginText(String(pages.length+1),W-M,bottom,'right');
  pages.push({width:canvas.width,height:canvas.height,bytes:dataBytes(canvas.toDataURL('image/jpeg',.92)),links,words});
  clear();
 }
 function ensure(h){if(y>M&&y+h>H-M)finish();}
 async function lines(row,width,listNumber){
  const heading=/^h[1-6]$/.test(row.kind),base=heading?Math.max(14,26-2*Number(row.kind[1])):12;
  const output=[];let pieces=[],used=0,lineHeight=base*1.35;
  const indent=Math.min(width/2,row.indent||0),avail=Math.max(15,width-indent);
  const gap=row.spacing||1.35;
  const flush=()=>{output.push({pieces,w:used,h:lineHeight,indent,align:row.align,avail});pieces=[];used=0;lineHeight=base*gap;};
  const push=p=>{if(used&&used+p.w>avail)flush();pieces.push(p);used+=p.w;lineHeight=Math.max(lineHeight,p.h);};
  const runs=[...(row.kind==='ul'||row.kind==='ol'?[{s:row.kind==='ol'?listNumber+'. ':'• '}]:[]),...row.runs];
  for(const r of runs){
   if(r.image||r.shape){
    const orig=r.image?(r.width||240)*.75:(r.width||48);
    const height=r.image?(r.height||150)*.75:r.shape==='ellipse'?orig:r.shape==='line'?2:orig*(r.shape==='triangle'?.85:.6);
    const scale=Math.min(1,avail/orig,(H-M*2-12)/height);
    let img;if(r.image&&isImage(r.image)){img=images.get(r.image);if(!img){img=new Image();img.src=r.image;await img.decode();images.set(r.image,img);}}
    push({r,img,w:orig*scale,h:height*scale+3});continue;
   }
   const size=Math.max(1,Math.min(400,r.size||base)),font=(r.i?'italic ':'')+(r.b||heading?'bold ':'')+size+'px "'+(r.font||'Georgia').replace(/["\\]/g,'')+'"';
   for(const token of (r.s||'').replace(/\u200b/g,'').split(/(\n|[^\S\n]+)/u).filter(Boolean)){
    if(token==='\n'){flush();continue;}
    c.font=font;const text=token.replace(/\t/g,'    '),p={r,font,size,h:size*gap};
    if(c.measureText(text).width<=avail)push({...p,text,w:c.measureText(text).width});
    else for(const ch of text)push({...p,text:ch,w:c.measureText(ch).width});
   }
  }
  flush();if(output.length)output[output.length-1].last=true;return output;
 }
 function paint(line,left){
  let x=left+line.indent+(line.align==='center'?(line.avail-line.w)/2:line.align==='right'?line.avail-line.w:0);
  const spaces=line.pieces.filter(p=>p.text?.trim()==='').length;
  const extra=line.align==='justify'&&!line.last&&spaces?(line.avail-line.w)/spaces:0;
  for(const p of line.pieces){const r=p.r;c.fillStyle=r.color||(r.href?'#27599b':'#192339');
   if(p.img)c.drawImage(p.img,x,y,p.w,p.h-3);
   else if(r.shape){if(r.shape==='ellipse'){c.beginPath();c.ellipse(x+p.w/2,y+(p.h-3)/2,p.w/2,(p.h-3)/2,0,0,Math.PI*2);c.fill();}
    else if(r.shape==='triangle'){c.beginPath();c.moveTo(x+p.w/2,y);c.lineTo(x+p.w,y+p.h-3);c.lineTo(x,y+p.h-3);c.closePath();c.fill();}else c.fillRect(x,y,p.w,p.h-3);}
   else{c.font=p.font;c.textBaseline='top';c.fillText(p.text,x,y);words.push({text:p.text,x,y,size:p.size,w:p.w});if(r.u||r.href)c.fillRect(x,y+p.size,p.w,.65);
    if(safeLink(r.href))links.push({x,y,w:p.w,h:p.h,url:safeLink(r.href)});}
   x+=p.w+(p.text?.trim()===''?extra:0);
  }
 }
 clear();let num=0;
 for(const row of [{kind:'h1',runs:[{s:title||''}]},...exportContents(rows)]){
  if(row.kind==='table'){
   const cols=Math.max(1,...row.cells.map(r=>r.length)),cw=(W-2*M)/cols;
   for(const cells of row.cells){
    const layout=await Promise.all(cells.map(async cell=>{const out=[];let number=0;for(const para of cell){if(para.kind==='table')continue;out.push(...await lines(para,cw-8,para.kind==='ol'?++number:(number=0)));}return out;}));
    const total=Math.max(1,...layout.map(x=>x.length));
    for(let i=0;i<total;i++){const h=Math.max(14,...layout.map(col=>col[i]?.h||0))+4;ensure(h);
     for(let j=0;j<cols;j++){const left=M+j*cw;c.strokeStyle='#9ea7b0';c.beginPath();c.moveTo(left,y);c.lineTo(left,y+h);if(i===0){c.moveTo(left,y);c.lineTo(left+cw,y);}if(i===total-1){c.moveTo(left,y+h);c.lineTo(left+cw,y+h);}if(j===cols-1){c.moveTo(left+cw,y);c.lineTo(left+cw,y+h);}c.stroke();
      if(layout[j]?.[i]){y+=2;paint(layout[j][i],left+4);y-=2;}}
     y+=h;
    }
   }y+=6;num=0;
  }else{
   const ls=await lines(row,W-2*M,row.kind==='ol'?++num:(num=0));
   for(const line of ls){ensure(line.h);paint(line,M);y+=line.h;}y+=4;
  }
 }
 finish();return pdfFile(pages,W,H);
}
