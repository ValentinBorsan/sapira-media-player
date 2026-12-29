// Local worker domain. No printer APIs or file paths.
import {TYPE_RGB_8,cmsFLAGS_GAMUTCHECK,cmsFLAGS_BLACKPOINTCOMPENSATION,cmsFLAGS_SOFTPROOFING} from './lcms.mjs';
const limit=4*1024*1024;
const ascii=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n));
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
function check(ok,code='ICC_INVALID'){if(!ok)throw Error(code)}
export async function hash(bytes){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function inspect(cms,bytes){
  check(bytes instanceof Uint8Array && bytes.length>=132 && bytes.length<=limit);
  const v=view(bytes),count=v.getUint32(128),kind=ascii(bytes,12,4),space=ascii(bytes,16,4).trim(),pcs=ascii(bytes,20,4).trim();
  check(v.getUint32(0)===bytes.length && ascii(bytes,36,4)==='acsp' && [2,4].includes(bytes[8]));
  check(count>0 && count<=256 && 132+12*count<=bytes.length);
  const tags=new Set();
  for(let i=132;i<132+12*count;i+=12){
    const tag=ascii(bytes,i,4),start=v.getUint32(i+4),size=v.getUint32(i+8);
    check(!tags.has(tag)&&start%4===0&&start>=132+12*count&&size>=8&&start+size<=bytes.length);
    tags.add(tag);
  }
  check(cms,'CMS_UNAVAILABLE');
  const p=cms.cmsOpenProfileFromMem(bytes,bytes.length);
  check(p);
  try{
    check(cms.cmsGetColorSpaceASCII(p).trim()===space);
    const name=cms.cmsGetProfileInfoASCII(p,0,'en','US').replace(/[\x00-\x1f]/g,'').slice(0,120);
    const rgb=space==='RGB',source=rgb&&kind==='scnr'&&['XYZ','Lab'].includes(pcs);
    const proof=kind==='prtr'&&['RGB','CMYK'].includes(space)&&['XYZ','Lab'].includes(pcs);
    if(source||proof||kind==='mntr'&&rgb){
      const srgb=cms.cmsCreate_sRGBProfile();
      try{
        const tr=proof?cms.cmsCreateProofingTransform(srgb,TYPE_RGB_8,srgb,TYPE_RGB_8,p,1,1,cmsFLAGS_SOFTPROOFING)
          :cms.cmsCreateTransform(p,TYPE_RGB_8,srgb,TYPE_RGB_8,1,0);
        check(tr,'ICC_TRANSFORM');
        cms.cmsDeleteTransform(tr);
      }finally{cms.cmsCloseProfile(srgb)}
    }
    return {name,kind,space,pcs,version:bytes[8]+'.'+(bytes[9]>>4),source,proof,id:await hash(bytes)};
  }finally{cms.cmsCloseProfile(p)}
}

export async function zip(bytes,inflate=false){
  const reader=new Blob([bytes]).stream().pipeThrough(inflate?new DecompressionStream('deflate'):new CompressionStream('deflate')).getReader();
  const parts=[];let total=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    total+=value.length;
    if(inflate&&total>limit){await reader.cancel();throw Error('ICC_LIMIT')}
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

function crc(b){
  let c=-1;
  for(const x of b){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}
  return (c^-1)>>>0;
}
export async function sourceInfo(cms,b){
  const v=view(b),tags=[];
  let profile,depth,space,alpha=false,format;
  if(b[0]===255&&b[1]===216){
    format='JPEG';
    const chunks=new Map();let count=0,total=0;
    for(let i=2;i<b.length;){
      check(b[i++]===255,'JPEG_INVALID');
      while(b[i]===255)i++;
      const marker=b[i++];
      if(marker===218||marker===217)break;
      const len=v.getUint16(i),start=i+2;
      check(len>=2&&i+len<=b.length,'JPEG_INVALID');
      if(marker===226&&ascii(b,start,12)==='ICC_PROFILE\0'){
        const seq=b[start+12],n=b[start+13];
        check(len>16&&seq>=1&&seq<=n&&(!count||count===n)&&!chunks.has(seq));
        count=n;total+=len-16;check(total<=limit);
        chunks.set(seq,b.subarray(start+14,i+len));
      }
      if([192,193,194].includes(marker)){
        check(len>=8,'JPEG_INVALID');depth=b[start];space=({1:'GRAY',3:'RGB',4:'CMYK'})[b[start+5]];
      }
      i+=len;
    }
    if(count){
      check(chunks.size===count);
      profile=new Uint8Array(total);let at=0;
      for(let j=1;j<=count;j++){profile.set(chunks.get(j),at);at+=chunks.get(j).length}
    }
  }else if(ascii(b,1,3)==='PNG'){
    format='PNG';depth=b[24];space=[0,4].includes(b[25])?'GRAY':'RGB';alpha=[4,6].includes(b[25]);
    for(let i=8;i+12<=b.length;){
      const len=v.getUint32(i),k=ascii(b,i+4,4),end=i+8+len;
      check(end+4<=b.length,'PNG_INVALID');
      if(['iCCP','sRGB','gAMA','cHRM','cICP'].includes(k)){
        check(!tags.includes(k)&&len<=limit&&crc(b.subarray(i+4,end))===v.getUint32(end));tags.push(k);
      }
      if(k==='tRNS')alpha=true;
      if(k==='iCCP'){
        const data=b.subarray(i+8,end),zero=data.indexOf(0);
        check(zero>0&&zero<=79&&data[zero+1]===0);
        profile=await zip(data.subarray(zero+2),true);
      }
      if(k==='acTL')throw Error('ANIMATION_UNSUPPORTED');
      i=end+4;
    }
    check(!tags.includes('cICP')&&!(profile&&tags.includes('sRGB')),'COLOR_CONFLICT');
  }else if(ascii(b,8,4)==='WEBP'){
    format='WebP';depth=8;space='RGB';
    for(let i=12;i+8<=b.length;){
      const len=v.getUint32(i+4,true),k=ascii(b,i,4);
      check(i+8+len<=b.length,'WEBP_INVALID');
      if(k==='ICCP'){check(!profile);profile=b.subarray(i+8,i+8+len)}
      if(k==='ANIM')throw Error('ANIMATION_UNSUPPORTED');
      if(k==='VP8X')alpha=!!(b[i+8]&16);
      if(k==='VP8L')alpha=!!(b[i+12]&16);
      i+=8+len+(len%2);
    }
  }else throw Error('FORMAT_UNSUPPORTED');
  const embedded=profile?await inspect(cms,profile):undefined;
  if(embedded)check(embedded.space===space&&['scnr','mntr'].includes(embedded.kind),'ICC_MISMATCH');
  const blocker=space!=='RGB'?'SPACE_UNSUPPORTED':depth!==8?'DEPTH_UNSUPPORTED':undefined;
  return {format,depth,space,alpha,embedded,tags,blocker,
    provenance:embedded?'embedded':blocker?'unknown':tags.length?'PNG':'sRGB fallback'};
}

// Explicit assignment writes an in-memory container. The encoded samples never change.
export async function assign(b,info,icc){
  check(!info.embedded&&!info.tags.length&&!info.blocker,'ASSIGN_UNAVAILABLE');
  if(info.format==='JPEG'){
    const parts=[b.subarray(0,2)],n=Math.ceil(icc.length/65519);
    for(let i=0;i<n;i++){
      const piece=icc.subarray(i*65519,(i+1)*65519),len=piece.length+16;
      parts.push(new Uint8Array([255,226,len>>8,len&255]),'ICC_PROFILE\0',new Uint8Array([i+1,n]),piece);
    }
    return new Uint8Array(await new Blob([...parts,b.subarray(2)]).arrayBuffer());
  }
  check(info.format==='PNG','ASSIGN_UNAVAILABLE');
  const packed=await zip(icc),chunk=new Uint8Array(packed.length+20);
  view(chunk).setUint32(0,packed.length+8);
  chunk.set(new TextEncoder().encode('iCCPSapira\0\0'),4);chunk.set(packed,16);
  view(chunk).setUint32(chunk.length-4,crc(chunk.subarray(4,-4)));
  return new Uint8Array(await new Blob([b.subarray(0,33),chunk,b.subarray(33)]).arrayBuffer());
}

const linear=Float64Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
const encode=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055));
export function adjust(data,r){
  const {ev,contrast,black,white,mono,shadows=0,highlights=0}=r;
  check([ev,contrast,black,white,shadows,highlights].every(Number.isFinite)&&Math.abs(shadows)<=1&&Math.abs(highlights)<=1&&Math.abs(ev)<=2&&Math.abs(contrast)<=1&&black>=0&&white<=1&&white>black,'RECIPE_INVALID');
  const scale=2**ev;
  const tone=x=>{
    const v=Math.min(1,Math.max(0,(((x*scale-black)/(white-black))-.18)*(1+contrast)+.18));
    // Monotone cubic endpoint curves, in linear sRGB.
    return v+v*(1-v)*(shadows*(1-v)+highlights*v);
  };
  for(let i=0;i<data.length;i+=4){
    const a=data[i+3]/255;
    if(a===1&&!ev&&!contrast&&!shadows&&!highlights&&!black&&white===1&&!mono)continue;
    const y=mono ? .2126*linear[data[i]]+.7152*linear[data[i+1]]+.0722*linear[data[i+2]]:0;
    for(let j=i;j<i+3;j++)data[j]=encode(a*tone(mono?y:linear[data[j]])+1-a);
    data[i+3]=255;
  }
}
export function simulate(cms,icc,pixels,intent,bpc,gamut=false){
  const device=cms.cmsOpenProfileFromMem(icc,icc.length),srgb=cms.cmsCreate_sRGBProfile();
  let tr,alarm;
  try{
    check(device&&srgb&&[0,1].includes(intent));
    tr=cms.cmsCreateProofingTransform(srgb,TYPE_RGB_8,srgb,TYPE_RGB_8,device,intent,1,
       cmsFLAGS_SOFTPROOFING|(bpc?cmsFLAGS_BLACKPOINTCOMPENSATION:0));
    check(tr,'ICC_TRANSFORM');
    const mask=gamut?new Uint8Array(pixels.length/3):undefined;
    if(gamut){
      // Floating output gives an unambiguous -1 alarm instead of an in-gamut RGB triplet.
      const floatRGB=cms.cmsFormatterForColorspaceOfProfile(srgb,4,true);
      alarm=cms.cmsCreateProofingTransform(srgb,TYPE_RGB_8,srgb,floatRGB,device,intent,1,
        cmsFLAGS_SOFTPROOFING|cmsFLAGS_GAMUTCHECK|(bpc?cmsFLAGS_BLACKPOINTCOMPENSATION:0));
      check(alarm,'GAMUT_UNAVAILABLE');
    }
    for(let i=0;i<pixels.length;i+=196608){
      const part=pixels.subarray(i,i+196608);
      if(alarm){
        const values=cms.cmsDoTransform(alarm,part,part.length/3);
        for(let j=0;j<values.length;j+=3)
          if(values[j]===-1&&values[j+1]===-1&&values[j+2]===-1)mask[(i+j)/3]=1;
      }
      part.set(cms.cmsDoTransform(tr,part,part.length/3));
    }
    return mask;
  }finally{
    if(alarm)cms.cmsDeleteTransform(alarm);
    if(tr)cms.cmsDeleteTransform(tr);
    if(device)cms.cmsCloseProfile(device);
    if(srgb)cms.cmsCloseProfile(srgb);
  }
}
