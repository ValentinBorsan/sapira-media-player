import {instantiate} from './lcms.mjs';
import {hash,inspect,sourceInfo,assign,adjust,simulate,zip} from './color.mjs';

function local(name){
  const xhr=new XMLHttpRequest();
  xhr.open('GET',new URL(name,import.meta.url),false);
  xhr.responseType='arraybuffer';
  xhr.send();
  if(!xhr.response)throw Error('CMS_UNAVAILABLE');
  return new Uint8Array(xhr.response);
}
async function run({bytes,target,rotation=0,recipe,proof,assignment,intent,bpc,gamut}){
  let cms;
  try{cms=await instantiate({wasmBinary:local('lcms.wasm')})}catch{cms=null}
  if(target==='library')return {profile:await inspect(cms,bytes)};
  const info=await sourceInfo(cms,bytes);
  if(target==='inspect'||info.blocker)return {info};
  if(assignment){
    const p=await inspect(cms,assignment.bytes);
    if(!p.source||p.id!==assignment.id)throw Error('ICC_MISMATCH');
    bytes=await assign(bytes,info,assignment.bytes);
    info.assigned=p.id;
  }
  const output=target==='output';
  if(output&&proof)throw Error('PROOF_NOT_OUTPUT');
  const bitmap=await createImageBitmap(new Blob([bytes]),{imageOrientation:'from-image',colorSpaceConversion:'default'});
  const factor=output?1:Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
  const w=Math.max(1,Math.round(bitmap.width*factor)),h=Math.max(1,Math.round(bitmap.height*factor));
  if(w*h>64000000)throw Error('PIXEL_LIMIT');
  const swap=rotation%180!==0,width=swap?h:w,height=swap?w:h;
  const canvas=new OffscreenCanvas(width,height);
  const ctx=canvas.getContext('2d',{colorSpace:'srgb',willReadFrequently:true});
  if(!ctx)throw Error('DECODE_FAILED');
  ctx.translate(width/2,height/2);ctx.rotate(rotation*Math.PI/180);
  ctx.drawImage(bitmap,-w/2,-h/2,w,h);bitmap.close();
  // Chromium performs embedded -> canvas sRGB. Never assign the source ICC to these samples.
  const rgb=new Uint8Array(width*height*3);
  const rows=output?Math.max(1,Math.floor(1048576/width)):height;
  let pixels;
  for(let y=0;y<height;y+=rows){
    pixels=ctx.getImageData(0,y,width,Math.min(rows,height-y),{colorSpace:'srgb'});
    if(pixels.colorSpace!=='srgb')throw Error('DECODE_SPACE');
    adjust(pixels.data,recipe);
    for(let i=0,j=y*width*3;i<pixels.data.length;i+=4){
      rgb[j++]=pixels.data[i];rgb[j++]=pixels.data[i+1];rgb[j++]=pixels.data[i+2];
    }
  }
  if(output){
    canvas.width=1;
    const profile=local('sRGB.icc');
    if(await hash(profile)!=='2c5862c8504610459ab7bcd07e246e852cd6161625d7868ffd4a31ff45b7343f')throw Error('OUTPUT_PROFILE');
    return {info,compressed:await zip(rgb),width,height,profile};
  }
  let mask;
  if(target==='proof'){
    if(!proof)throw Error('PROOF_MISSING');
    const p=await inspect(cms,proof.bytes);
    if(!p.proof||p.id!==proof.id)throw Error('ICC_MISMATCH');
    mask=simulate(cms,proof.bytes,rgb,intent,bpc,gamut);
  }
  const bins=Array(64).fill(0);
  let dark=0,bright=0;
  for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
    pixels.data[j]=r;pixels.data[j+1]=g;pixels.data[j+2]=b;
    bins[Math.floor((r+g+b)/12)]++;
    if(Math.min(r,g,b)===0)dark++;
    if(Math.max(r,g,b)===255)bright++;
    if(mask?.[i/3] && (i/3+Math.floor(i/3/width))%8<4){
      pixels.data[j]=255;pixels.data[j+1]=0;pixels.data[j+2]=190;
    }
  }
  ctx.putImageData(pixels,0,0);
  return {info,blob:await canvas.convertToBlob({type:'image/png'}),bins,dark,bright,width,height};
}
self.onmessage=async({data})=>{
  try{
    const result=await run(data);
    self.postMessage(result,result.compressed?[result.compressed.buffer]:[]);
  }catch(e){self.postMessage({error:/^[A-Z_]+$/.test(e.message)?e.message:'INVALID_DATA'})}
};
