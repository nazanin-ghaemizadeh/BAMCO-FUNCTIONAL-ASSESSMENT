const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const Excel=require('exceljs');
const tools=require('../route-bank-tools.js');

(async()=>{
 const leg=(route,km,routeId='rural')=>({route,km,routeId});
 // Count each planned leg once, including a return trip with a pre-calculated distance.
 const days=[{km:9000,legs:[leg('تهران — قم',127.125),leg('قم — تهران',128.875)]},
  {...leg('تهران',150,'urban'),day:2},
  {legs:[{...leg('تهران — کرج',92),roundTrip:true,oneWayKm:46},leg('تهران',100,'urban')]}];
 const original=structuredClone(days);
 const read=async bytes=>{const wb=new Excel.Workbook();await wb.xlsx.load(bytes);return wb.worksheets[0]};
 const sheet=await read(await tools.buildDriveWorkbook(Excel,days).xlsx.writeBuffer());
 assert.deepEqual(days,original);
 assert.equal(sheet.views[0].rightToLeft,true);
 assert.equal(sheet.views[0].ySplit,2);
 assert.equal(sheet.pageSetup.printTitlesRow,'1:2');
 assert.equal(sheet.getCell('F2').text,'جمع روز (کیلومتر)');
 assert.equal(sheet.getCell('G2').text,'پیمایش تجمعی (کیلومتر)');
 assert.equal(sheet.getCell('B3').text,'تهران - قم');
 assert.equal(sheet.getCell('E3').value,127.125);
 assert.equal(sheet.getCell('F3').value,null);
 assert.equal(sheet.getCell('G6').value,null);
 for(const [row,sum,cum] of [[4,256,256],[5,150,406],[7,192,598]]){
  assert.deepEqual(sheet.getCell('F'+row).value,{formula:'SUMIF($A$3:$A$7,A'+row+',$E$3:$E$7)',result:sum});
  assert.deepEqual(sheet.getCell('G'+row).value,{formula:'SUMIF($A$3:$A$7,"<="&A'+row+',$E$3:$E$7)',result:cum});
  for(const col of ['A','E','F','G'])assert(sheet.getCell(col+row).numFmt.startsWith('[$-3020429]'));
 }
 assert.deepEqual(sheet.getCell('E8').value,{formula:'SUM(E3:E7)',result:598});
 sheet.eachRow(row=>row.eachCell(c=>{
  if(!c.isMerged||c.master===c)assert.equal(c.font.name,'B Nazanin',c.address);
 }));
 const long=Array.from({length:110},(_,i)=>leg('تهران — کرج',1.125));
 const big=await read(await tools.buildDriveWorkbook(Excel,[{legs:long},days[1]]).xlsx.writeBuffer());
 assert.equal(big.getCell('F112').result,123.75);
 assert.equal(big.getCell('G113').result,273.75);
 assert.equal(big.getCell('E114').result,273.75);
 assert.equal(big.rowCount,114);
 // Exercise the same offline browser entrypoint used by the schedule toolbar.
 const dom=new JSDOM('<html lang="en"><body></body></html>',{runScripts:'outside-only',url:'https://example.test/'});
 const w=dom.window;
 w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Blob=Blob;
 let downloaded,objectURL,filename;
 w.URL.createObjectURL=blob=>{downloaded=blob;return 'blob:test'};
 w.HTMLAnchorElement.prototype.click=function(){objectURL=this.href;filename=this.download};
 const timer=w.setTimeout.bind(w);w.setTimeout=(fn,ms,...a)=>ms===10000?0:timer(fn,ms,...a);
 const exec=file=>w.eval(fs.readFileSync(file,'utf8'));
 for(const file of ['persian-text.js','excel-fonts.js','excel-loader.js','route-bank-tools.js'])exec(file);
 const loaded=[];
 w.document.head.append=script=>{
  const file=new URL(script.src).pathname.slice(1);loaded.push(file);
  assert.equal(file,'vendor/exceljs.min.js');exec(file);script.onload();
 };
 await w.BAMCO_ROUTE_BANK_TOOLS.downloadDriveExcel(days);
 assert.deepEqual(loaded,['vendor/exceljs.min.js']);assert.equal(objectURL,'blob:test');
 assert.match(filename,/^BAMCO-driving-program-.*\.xlsx$/);
 const browser=await read(await downloaded.arrayBuffer());
 assert.equal(browser.views[0].rightToLeft,true);
 assert.equal(browser.getCell('F7').result,192);
 assert.equal(browser.getCell('G7').result,598);
 assert.equal(browser.getCell('E8').font.name,'B Nazanin');
 dom.window.close();
 console.log('PASS drive Excel: offline download, Persian number style and font, ordered legs, per-day and cumulative formulas and totals.');
})().catch(err=>{console.error(err);process.exit(1)});
