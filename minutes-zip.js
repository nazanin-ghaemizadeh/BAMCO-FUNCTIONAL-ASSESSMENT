// Meeting files are already compressed (PDF, Office or images). ZIP STORE
// keeps their bytes intact and lets the browser reuse the downloaded Blobs.
(() => {
'use strict';
const modes=new Set(['drive','durability','comprehensive','static']);
const table=Uint32Array.from({length:256},(_,c)=>{
  for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);
  return c>>>0;
});
function fail(code){throw Object.assign(new Error(code),{code})}
async function checksum(blob){
  let crc=0xffffffff;
  const chunk=1024*1024;
  for(let at=0;at<blob.size;at+=chunk){
    const bytes=new Uint8Array(await blob.slice(at,at+chunk).arrayBuffer());
    if(bytes.length!==Math.min(chunk,blob.size-at))fail('download_mismatch');
    for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^table[(crc^bytes[i])&255];
  }
  return (crc^0xffffffff)>>>0;
}
function pathFor({mode,day,filename},used,encoder){
  if(!modes.has(mode)||!Number.isSafeInteger(day)||day<1||typeof filename!=='string')fail('invalid_minutes');
  const folder=mode+'/Day-'+String(day).padStart(2,'0')+'/';
  let leaf=filename.normalize('NFC').split(/[\\/]/).pop()
    .replace(/[\x00-\x1f\x7f:*?"<>|\u202a-\u202e\u2066-\u2069]/g,'_')
    .replace(/^[. ]+|[. ]+$/g,'')||'minutes';
  if(/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i.test(leaf))leaf='_'+leaf;
  const ext=leaf.match(/\.[a-z0-9]{1,12}$/i)?.[0]||'';
  let stem=leaf.slice(0,leaf.length-ext.length);
  // Leave room for " (65534)" on filesystems with byte-based name limits.
  if(encoder.encode(leaf).length>240){
    const chars=Array.from(stem).slice(0,240);
    while(encoder.encode(chars.join('')+ext).length>240)chars.pop();
    stem=chars.join('').replace(/[. ]+$/g,'')||'minutes';
  }
  const base=(folder+stem+ext).toLowerCase();
  let serial=used.get(base)||1, path;
  do{
    path=folder+stem+(serial===1?'':' ('+serial+')')+ext;
    serial++;
  }while(used.has(path.toLowerCase()));
  used.set(path.toLowerCase(),2);
  used.set(base,serial);
  return encoder.encode(path);
}
async function create(items,fetchBlob,progress){
  if(!Array.isArray(items)||!items.length)fail('invalid_minutes');
  if(items.length>=0xffff)fail('zip_limit');
  const used=new Map(),encoder=new TextEncoder();
  let total=22;
  const plan=items.map(item=>{
    if(!Number.isSafeInteger(item?.size)||item.size<=0)fail('invalid_minutes');
    const name=pathFor(item,used,encoder);
    total+=76+2*name.length+item.size;
    if(total>=0xffffffff)fail('zip_limit');
    return {item,name,size:item.size};
  });
  const files=[],directory=[],now=new Date();
  const date=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate();
  const time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1;
  let offset=0,done=0;
  for(const {item,name,size} of plan){
    const blob=await fetchBlob(item);
    if(!(blob instanceof Blob)||blob.size!==size)fail('download_mismatch');
    const local=new DataView(new ArrayBuffer(30)),central=new DataView(new ArrayBuffer(46));
    local.setUint32(0,0x04034b50,true);
    local.setUint16(4,20,true);
    local.setUint16(6,0x0800,true); // UTF-8
    local.setUint16(10,time,true);
    local.setUint16(12,date,true);
    local.setUint32(14,await checksum(blob),true);
    local.setUint32(18,size,true);
    local.setUint32(22,size,true);
    local.setUint16(26,name.length,true);
    central.setUint32(0,0x02014b50,true);
    central.setUint16(4,20,true);
    new Uint8Array(central.buffer,6,26).set(new Uint8Array(local.buffer,4,26));
    central.setUint32(42,offset,true);
    files.push(local.buffer,name,blob);
    directory.push(central.buffer,name);
    offset+=local.byteLength+name.length+size;
    progress?.(++done,plan.length);
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,plan.length,true);
  end.setUint16(10,plan.length,true);
  end.setUint32(12,total-offset-end.byteLength,true);
  end.setUint32(16,offset,true);
  const archive=new Blob([...files,...directory,end.buffer],{type:'application/zip'});
  if(archive.size!==total)fail('zip_limit');
  return archive;
}
window.BAMCO_MINUTES_ZIP={create};
})();
