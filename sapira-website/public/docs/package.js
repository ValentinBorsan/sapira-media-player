// Office packages use ZIP. Exports use stored entries so the ODT mimetype is first and uncompressed.
const enc = new TextEncoder(), dec = new TextDecoder();
function header(size) {
  const bytes=new Uint8Array(size), view=new DataView(bytes.buffer);
  return {bytes, short:(i,n)=>view.setUint16(i,n,true), long:(i,n)=>view.setUint32(i,n,true)};
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
export function pack(parts,type) {
  const files=[], directory=[]; let offset=0, directorySize=0;
  for(const [path,text] of Object.entries(parts)){
    const name=enc.encode(path), body=text instanceof Uint8Array?text:enc.encode(text);
    let crc=0xffffffff;
    for(const byte of body)crc=crcTable[(crc^byte)&255]^(crc>>>8);
    crc=(crc^0xffffffff)>>>0;
    const local=header(30), central=header(46);
    local.long(0,0x04034b50);local.short(4,20);local.short(12,33);local.long(14,crc);
    local.long(18,body.length);local.long(22,body.length);local.short(26,name.length);
    central.long(0,0x02014b50);central.short(4,20);central.short(6,20);central.short(14,33);
    central.long(16,crc);central.long(20,body.length);central.long(24,body.length);
    central.short(28,name.length);central.long(42,offset);
    files.push(local.bytes,name,body);directory.push(central.bytes,name);
    offset+=30+name.length+body.length;directorySize+=46+name.length;
  }
  const end=header(22), count=Object.keys(parts).length;
  end.long(0,0x06054b50);end.short(8,count);end.short(10,count);
  end.long(12,directorySize);end.long(16,offset);
  return new Blob([...files,...directory,end.bytes],{type});
}
export async function archive(file) {
  if(file.size>96*1024*1024)throw Error('size');
  const bytes=new Uint8Array(await file.arrayBuffer()), v=new DataView(bytes.buffer);
  const u16=i=>v.getUint16(i,true), u32=i=>v.getUint32(i,true);
  let end=bytes.length-22;
  while(end>=Math.max(0,bytes.length-65557) && u32(end)!==0x06054b50)end--;
  if(end<0 || u32(end)!==0x06054b50)throw Error('format');
  const paths=new Map();let at=u32(end+16);
  for(let i=0;i<u16(end+10);i++){
    if(u32(at)!==0x02014b50)throw Error('format');
    const n=u16(at+28),path=dec.decode(bytes.subarray(at+46,at+46+n));
    paths.set(path,{offset:u32(at+42),length:u32(at+20),size:u32(at+24),method:u16(at+10),flags:u16(at+8)});
    at+=46+n+u16(at+30)+u16(at+32);
  }
  return async (path,binary=false)=>{
    const f=paths.get(path);if(!f)return null;
    if(f.size>12*1024*1024)throw Error('size');
    if(f.flags&1 || ![0,8].includes(f.method))throw Error('format');
    const i=f.offset,start=i+30+u16(i+26)+u16(i+28);
    if(u32(i)!==0x04034b50 || start+f.length>bytes.length)throw Error('format');
    const data=bytes.subarray(start,start+f.length);
    if(f.method===0)return binary?data:dec.decode(data);
    const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks=[];let total=0;
    for(;;){const {done,value}=await reader.read();if(done)break;
      total+=value.length;if(total>f.size){await reader.cancel();throw Error('format');}chunks.push(value);}
    if(total!==f.size)throw Error('format');
    const blob=new Blob(chunks);return binary?new Uint8Array(await blob.arrayBuffer()):blob.text();
  };
}
