export function safeLink(raw){
 try{const u=new URL(raw);return ['https:','http:','mailto:'].includes(u.protocol)?u.href:'';}catch{return '';}
}
export const isImage=src=>typeof src==='string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(src);
export function imgNode(r){
 const n=document.createElement('img');n.src=r.image;n.alt=r.alt||'';n.width=Math.max(1,Math.min(1800,r.width||240));n.dataset.height=String(r.height||150);return n;
}
export async function picture(file){
 if(!file || file.size>24*1024*1024)throw Error('size');
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();
 const ratio=Math.min(1,1600/img.width,1600/img.height), c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 const width=Math.min(c.width,560);return {image:c.toDataURL(file.type==='image/jpeg'?'image/jpeg':'image/png',.9),width,height:Math.round(width*c.height/c.width),alt:file.name};
 }finally{URL.revokeObjectURL(url);}
}
