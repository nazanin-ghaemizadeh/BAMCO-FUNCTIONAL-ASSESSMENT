const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const Excel = require('exceljs');

(async()=>{
 const w=new JSDOM('',{runScripts:'outside-only'}).window;
 Object.assign(w,{structuredClone,TextEncoder,TextDecoder});
 w.eval(fs.readFileSync('vendor/exceljs.min.js','utf8'));
 w.BAMCO_WORKBOOK={criteria:[]};
 for(const file of ['excel-fonts.js','report-model.js','progress-export.js'])w.eval(fs.readFileSync(file,'utf8'));
 const build=w.BAMCO_PROGRESS_EXPORT.build;
 const drivePlan=[
  {day:1,legs:[{route:'تهران',km:100,roadKm:50,roundTrip:true},{route:'قم',km:80}]},
  {day:2,route:'یزد',km:220},{day:3,route:'بم',km:95},{day:4,route:'کرمان',km:130}
 ];
 const missions={
  'drive:1':{startKm:'۱٬۰۰۰',endKm:1100,refueled:false,dailyInfoSavedAt:'a'},
  'drive:2':{dailyInfo:{startKm:1400,endKm:1700,fuelLiters:'۶۱'},dailyFormDraft:{
   endKm:'۱۶۰۰',fuelLiters:'۵۴',simulatedReadings:{startKm:1400,endKm:1700,fuelLiters:54}
  }},
  'drive:3':{date:'1405/09/20',dailyInfo:{fuel:'ordinary',station:'old',liters:22,fuelOdometer:1690,refueled:true},
   dailyFormDraft:{refueled:false,fuelType:'',fuelStation:'',fuelLiters:'',fuelOdometer:''}},
  'durability:1':{startKm:0,endKm:150,fuelLiters:'۹٫۷۵'},
  'comprehensive:day-5':{origin:'تهران',destination:'قم',startKm:25,endKm:30}
 };
 const context={snapshot:{missions},drivePlan,durabilityPlan:[{day:1,km:150,route:'بم'}]};
 const groups=[
  {tab:'drive',days:['complete','saved','saved','empty'].map((report,i)=>({day:i+1,report}))},
  {tab:'durability',days:[{day:1,report:'complete'}]},
  {tab:'comprehensive',days:[{day:5,report:'complete'}]},
  {tab:'supplementary',days:[]}
 ];
 const source=structuredClone(context);
 const doc=build(w.ExcelJS,groups,context,{title:'A5 PRO'});
 assert.deepEqual(context,source);
 async function reload(book){
  const buffer=Buffer.from(await book.xlsx.writeBuffer());
  assert(!buffer.includes(Buffer.from('xl/comments')));
  const copy=new Excel.Workbook();
  await copy.xlsx.load(buffer);
  for(const sheet of copy.worksheets)sheet.eachRow(row=>row.eachCell(cell=>{
   assert.equal(cell.note,undefined,sheet.name+' '+cell.address);
   assert.doesNotMatch([cell.numFmt,cell.text].join(' '),/نمایشی|شبیه‌سازی|آزمایشی|simulated|模拟读数/i);
  }));
  return copy;
 }
 function assertTableOnly(ws,days,language='fa'){
  const last=days+3;
  assert.equal(ws.columnCount,8);
  assert.equal(ws.rowCount,last);
  assert.equal(ws.getRow(1).actualCellCount,8);
  assert.equal(ws.views[0].ySplit,1);
  assert.equal(ws.pageSetup.printTitlesRow,'1:1');
  assert.equal(ws.pageSetup.printArea,'A1:H'+last);
  assert.equal(ws.getCell('A1').value,{fa:'روز',en:'Day',zh:'天'}[language]);
  assert.equal(ws.getCell('A'+(last-1)).value,{fa:'جمع',en:'Total',zh:'合计'}[language]);
  assert.equal(ws.getCell('E'+last).value,{fa:'مصرف سوخت (لیتر در ۱۰۰ کیلومتر)',en:'Fuel consumption (L/100 km)',zh:'百公里油耗（升）'}[language]);
  for(let i=2;i<=days+1;i++)assert.equal(typeof ws.getCell('A'+i).value,'number');
 }
 const copy=await reload(doc);
 assert.equal(copy.worksheets.length,3);
 const [drive,durability,comprehensive]=copy.worksheets;
 assertTableOnly(drive,4);
 assertTableOnly(durability,1);
 assertTableOnly(comprehensive,1);
 assert.equal(drive.views[0].rightToLeft,true);
 assert.equal(drive.getCell('B1').font.name,'B Nazanin');
 assert.deepEqual(drive.getRow(1).values.slice(1),['روز','مسیر','مسافت مرجع (کیلومتر)','کیلومتر شروع پیمایش','کیلومتر پایان پیمایش','اختلاف میزان پیمایش (کیلومتر)','سوخت‌گیری','حجم سوخت‌گیری (لیتر)']);
 assert.equal(drive.getCell('B2').value,'تهران\nقم');
 assert.equal(drive.getCell('C2').value,180);
 assert.equal(drive.getCell('D2').value,1000);
 assert.equal(drive.getCell('F2').result,100);
 assert.equal(drive.getCell('G2').value,'خیر');
 assert.equal(drive.getCell('G3').value,'بله');
 assert.equal(drive.getCell('A3').value,2);
 assert.equal(drive.getCell('D3').value,1400);
 assert.equal(drive.getCell('E3').value,1600);
 assert.equal(drive.getCell('F3').result,200);
 assert.match(drive.getCell('F3').formula,/E3-D3/);
 assert.equal(drive.getCell('H3').value,54);
 drive.eachRow(row=>row.eachCell(cell=>{
  assert.doesNotMatch([cell.numFmt,cell.text].join(' '),/پیش‌نویس/);
 }));
 assert.equal(drive.getCell('G4').value,'نامشخص');
 assert.equal(drive.getCell('G5').value,'نامشخص');
 const scoped=structuredClone(context);
 scoped.snapshot.missions['readingPolicy:general']={caseId:'fixture',driveFuelStatus:'binary'};
 w.BAMCO_CASES={current:()=>({id:'fixture'})};
 for(const [language,yes,no] of [['fa','بله','خیر'],['en','Yes','No'],['zh','是','否']]){
  const sheet=(await reload(build(w.ExcelJS,[groups[0]],scoped,{language}))).worksheets[0];
  assert.deepEqual([2,3,4,5].map(i=>sheet.getCell('G'+i).value),[no,yes,no,no]);
  assert.equal(sheet.getCell('G6').result,1);
  assert.equal(sheet.getCell('H6').result,54);
 }
 w.BAMCO_CASES={current:()=>({id:'different'})};
 assert.equal(build(w.ExcelJS,[groups[0]],scoped).worksheets[0].getCell('G4').value,'نامشخص');
 delete w.BAMCO_CASES;
 assert.equal(drive.getCell('F5').value,null);
 assert.equal(drive.getCell('C6').result,625);
 for(const col of ['C','F','G','H'])assert(drive.getCell(col+'6').formula.includes(col+'2:'+col+'5'));
 assert.equal(drive.getCell('F6').result,300);
 assert.equal(drive.getCell('G6').result,1);
 assert.equal(drive.getCell('H6').result,54);
 assert.equal(drive.getCell('C7').result,600);
 assert.match(drive.getCell('C7').formula,/E3-D2/);
 assert.equal(drive.getCell('H7').result,9);
 assert.match(drive.getCell('H7').formula,/H6\/C7/);
 assert.equal(durability.getCell('D2').value,0);
 assert.equal(durability.getCell('H4').result,6.5);
 assert.equal(comprehensive.getCell('B2').value,'تهران — قم');
 assert.equal(comprehensive.getCell('C2').value,null);
 assert.equal(comprehensive.getCell('A2').value,5);
 assert.equal(comprehensive.getCell('H4').value,'—');
 assert.equal(build(w.ExcelJS,[groups[3]],context).worksheets.length,0);
 for(const language of ['en','zh']){
  const zh=language==='zh',calls=[];
  w.BAMCO_I18N={language:'fa',text:(value,locale)=>{
   assert.equal(locale,language);
   return ({'یزد':zh?'亚兹德':'Yazd','بم':zh?'巴姆':'Bam','کرمان':zh?'克尔曼':'Kerman'})[value]||value;
  }};
  w.BAMCO_COMMENTS={
   reviewed:(value,locale)=>value==='تهران'?(zh?'德黑兰':'Tehran'):null,
   translate:async(value,locale)=>{assert.equal(locale,language);calls.push(value);return zh?'库姆':'Qom'}
  };
  const output=await reload(await w.BAMCO_PROGRESS_EXPORT.buildLocalized(w.ExcelJS,groups,context,{language}));
  assert.deepEqual(calls,['قم']);
  const [drive,durability,comprehensive]=output.worksheets;
  assert.equal(drive.getCell('B2').text,zh?'德黑兰\n库姆':'Tehran\nQom');
  assert.equal(drive.getCell('B3').text,zh?'亚兹德':'Yazd');
  assert.equal(durability.getCell('B2').text,zh?'巴姆':'Bam');
  assert.equal(comprehensive.getCell('B2').text,zh?'德黑兰 — 库姆':'Tehran — Qom');
  for(const sheet of output.worksheets)sheet.eachRow(row=>row.eachCell(cell=>assert.doesNotMatch(cell.text,/\p{Script=Arabic}/u)));
  assert.deepEqual(context,source);
  delete w.BAMCO_I18N;
  delete w.BAMCO_COMMENTS;
 }
 for(const language of ['en','zh']){
  const localized=await reload(build(w.ExcelJS,[groups[0]],context,{language}));
  assertTableOnly(localized.worksheets[0],4,language);
  assert.equal(localized.worksheets[0].getCell('H7').result,9);
  const only=await reload(build(w.ExcelJS,[groups[1]],context,{language}));
  assert.equal(only.worksheets.length,1);
  assert.equal(only.worksheets[0].getCell('A2').font.name,'Times New Roman');
  assert.equal(only.worksheets[0].views[0].rightToLeft,false);
  assert.equal(only.worksheets[0].getCell('G2').value,language==='en'?'Yes':'是');
  assert.equal(only.worksheets[0].getCell('G2').font.name,language==='en'?'Times New Roman':'Ma Shan Zheng');
 }
 assert.deepEqual(context,source);
 for(const bad of [{startKm:1100,endKm:''},{startKm:1450,endKm:950},{startKm:1000,endKm:1000}]){
  const one=build(w.ExcelJS,[groups[0]],{drivePlan,snapshot:{missions:{'drive:1':{...bad,refueled:true,fuelLiters:6}}}}).worksheets[0];
  assert.equal(one.getCell('H7').value,'—');
  if(bad.startKm!==bad.endKm)assert.equal(one.getCell('F2').value,null);
 }
 const noFuel=build(w.ExcelJS,[groups[0]],{drivePlan,snapshot:{missions:{'drive:1':{startKm:100,endKm:200,refueled:true}}}}).worksheets[0];
 assertTableOnly(noFuel,4);
 assert.equal(noFuel.getCell('G2').value,'بله');
 assert.equal(noFuel.getCell('H2').value,null);
 assert.equal(noFuel.getCell('H7').value,'—');
 const legacy=build(w.ExcelJS,[groups[1]],{snapshot:{missions:{'durability:1':{distanceKm:92,refueled:false}}}}).worksheets[0];
 assertTableOnly(legacy,1);
 assert.equal(legacy.getCell('F2').value,92);
 assert.equal(legacy.getCell('H3').result,0);
 assert.equal(legacy.getCell('H4').value,'—');
 assert.match(fs.readFileSync('case.html','utf8'),/progress-export\.js\?v=/);
 w.close();
 console.log('PASS table-only progress Excel in all three languages, print range, frozen header, comment-free cells, source preservation, formulas and odometer ranges.');
})().catch(err=>{console.error(err);process.exitCode=1});
