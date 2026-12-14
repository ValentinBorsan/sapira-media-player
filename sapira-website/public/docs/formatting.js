export const fonts=['Georgia','Arial','Verdana','Times New Roman','Courier New','Open Sans','Trebuchet MS','Tahoma','Garamond','Palatino Linotype','Cambria','Calibri','DejaVu Sans','DejaVu Serif'];
export const shapes=['rectangle','ellipse','triangle','line'];
export const aligns=['left','center','right','justify'];
export function fontName(value){
 const name=String(value||'').split(',')[0].trim().replace(/^['"]|['"]$/g,'');
 return /^[\p{L}\p{N} ._-]{1,70}$/u.test(name)?name:'';
}
export function points(v){
 const n=parseFloat(v);return Number.isFinite(n)&&n>=1&&n<=400?Math.round(n*2)/2:0;
}
export function color(v){
 if(/^#[a-f\d]{6}$/i.test(v))return v.toLowerCase();
 const rgb=/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/.exec(v||'');
 return rgb?'#'+rgb.slice(1).map(x=>Math.min(255,+x).toString(16).padStart(2,'0')).join(''):'';
}
export function shapeNode(kind,fill,width){
 const n=document.createElement('span');n.className='doc-shape';n.dataset.shape=kind;
 n.contentEditable='false';n.setAttribute('role','img');n.setAttribute('aria-label',kind);
 n.dataset.fill=color(fill)||'#274a83';n.dataset.width=String(points(width)||48);
 n.style.setProperty('--fill',n.dataset.fill);
 n.style.setProperty('--width',(points(width)||48)+'pt');return n;
}
export function shapeRun(n){
 return {shape:n.dataset.shape,color:color(n.dataset.fill||n.style.getPropertyValue('--fill'))||'#274a83',width:points(n.dataset.width||n.style.getPropertyValue('--width'))||48};
}
export function inlineFormat(el,base){
 const s=el.style, out={...base};
 const font=fontName(s.fontFamily||el.getAttribute('face'));
 const raw=s.fontSize;
 const size=points(raw.endsWith('px')?parseFloat(raw)*.75:raw.endsWith('pt')?raw:0);
 const ink=color(s.color||el.getAttribute('color'));
 if(font)out.font=font;if(size)out.size=size;if(ink)out.color=ink;
 if(['B','STRONG'].includes(el.tagName)||s.fontWeight==='bold'||+s.fontWeight>=600)out.b=true;
 if(['I','EM'].includes(el.tagName)||s.fontStyle==='italic')out.i=true;
 if(el.tagName==='U'||s.textDecoration.includes('underline'))out.u=true;
 return out;
}
