const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const JSZip=require('node:module').createRequire(require.resolve('exceljs'))('jszip');
const window={};
vm.runInNewContext(fs.readFileSync('minutes-zip.js','utf8'),{window,Blob,TextEncoder});
const {create}=window.BAMCO_MINUTES_ZIP;

(async()=>{
  const rows=[
    ['drive',1,'صورت‌جلسه روز ۱.pdf','drive/Day-01/صورت‌جلسه روز ۱.pdf'],
    ['drive',1,'صورت‌جلسه روز ۱.PDF','drive/Day-01/صورت‌جلسه روز ۱ (2).PDF'],
    ['drive',2,'صورت‌جلسه روز ۱.pdf','drive/Day-02/صورت‌جلسه روز ۱.pdf'],
    ['durability',120,'../../c:\\fakepath\\NUL.docx','durability/Day-120/_NUL.docx'],
    ['comprehensive',5,'A:B?C\u0000x|.jpg. ','comprehensive/Day-05/A_B_C_x_.jpg'],
    ['static',4,'فایل\u202ex.png','static/Day-04/فایل_x.png'],
    ['drive',1,'A (2).docx','drive/Day-01/A (2).docx'],
    ['drive',1,'a.docx','drive/Day-01/a.docx'],
    ['drive',1,'A.docx','drive/Day-01/A (3).docx'],
    ['drive',1,'..','drive/Day-01/minutes'],
    ['drive',1,'a'.repeat(270)+'.pdf','drive/Day-01/'+'a'.repeat(236)+'.pdf']
  ];
  const contents=rows.map((row,i)=>i===0?Buffer.alloc(1024*1024+53,0xab):Buffer.from('سند '+i));
  const items=rows.map(([mode,day,filename],i)=>({mode,day,filename,size:contents[i].length}));
  const updates=[],order=[];
  const zip=await create(items,async item=>{
    const index=items.indexOf(item);
    order.push(index);
    const data=new Blob([contents[index]]);
    data.arrayBuffer=()=>assert.fail('Read the file in bounded chunks');
    return data;
  },(done,total)=>updates.push([done,total]));
  assert.equal(zip.type,'application/zip');
  assert.deepEqual(order,items.map((_,i)=>i));
  assert.deepEqual(updates,items.map((_,i)=>[i+1,items.length]));
  const parsed=await JSZip.loadAsync(await zip.arrayBuffer(),{checkCRC32:true,createFolders:false});
  assert.deepEqual(Object.keys(parsed.files),rows.map(r=>r[3]));
  for(const [index,row] of rows.entries()){
    const f=parsed.file(row[3]);
    assert.equal(f.unsafeOriginalName,row[3]);
    assert.deepEqual(await f.async('nodebuffer'),contents[index]);
  }
  const one=items[1],never=()=>assert.fail('Validate metadata before downloading');
  for(const patch of [{size:0},{size:-1},{size:null},{size:2.5},{mode:'../drive'},{day:0},{day:1.2},{filename:null}]){
    await assert.rejects(create([one,{...one,...patch}],never),{code:'invalid_minutes'});
  }
  await assert.rejects(create([],never),{code:'invalid_minutes'});
  await assert.rejects(create(new Array(65535).fill(one),never),{code:'zip_limit'});
  await assert.rejects(create([{...one,size:0xfffffffe}],never),{code:'zip_limit'});
  await assert.rejects(create([one],async()=>null),{code:'download_mismatch'});
  await assert.rejects(create([one],async()=>new Blob(['short'])),{code:'download_mismatch'});
  const downloaded=[];
  await assert.rejects(create(items,async item=>{
    if(item===items[1])throw new Error('offline');
    return new Blob([contents[0]]);
  },n=>downloaded.push(n)),/offline/);
  assert.deepEqual(downloaded,[1]);
  console.log('PASS meeting ZIP: nested UTF-8 paths, name collisions, CRC/byte matching, progress and failure handling');
})().catch(error=>{console.error(error);process.exit(1)});
