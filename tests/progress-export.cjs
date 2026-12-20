const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const Excel = require('exceljs');

(async()=>{
 const w=new JSDOM('',{runScripts:'outside-only'}).window;
 Object.assign(w,{structuredClone,TextEncoder,TextDecoder});
 w.eval(fs.readFileSync('vendor/exceljs.min.js','utf8'));
 w.BAMCO_WORKBOOK={criteria:[]};
 for(const file of ['report-model.js','progress-export.js'])w.eval(fs.readFileSync(file,'utf8'));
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
  'drive:3':{date:'1405/09/20',dailyFormDraft:{refueled:false}},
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
 const copy=await reload(doc);
 assert.equal(copy.worksheets.length,3);
 const [drive,durability,comprehensive]=copy.worksheets;
 assert.equal(drive.views[0].rightToLeft,true);
 assert.equal(drive.getCell('B3').font.name,'B Nazanin');
 assert.deepEqual(drive.getRow(3).values.slice(1),['روز','مسیر','مسافت مرجع','کیلومتر شروع پیمایش','کیلومتر پایان پیمایش','اختلاف میزان پیمایش','سوخت‌گیری','حجم سوخت‌گیری']);
 assert.equal(drive.getCell('B4').value,'تهران\nقم');
 assert.equal(drive.getCell('C4').value,180);
 assert.equal(drive.getCell('D4').value,1000);
 assert.equal(drive.getCell('F4').result,100);
 assert.equal(drive.getCell('G4').value,'خیر');
 assert.equal(drive.getCell('G5').value,'بله');
 assert.equal(drive.getCell('A5').value,2);
 assert.equal(drive.getCell('D5').value,1400);
 assert.equal(drive.getCell('E5').value,1600);
 assert.equal(drive.getCell('F5').result,200);
 assert.match(drive.getCell('F5').formula,/E5-D5/);
 assert.equal(drive.getCell('H5').value,54);
 drive.eachRow(row=>row.eachCell(cell=>{
  assert.doesNotMatch([cell.numFmt,cell.text].join(' '),/پیش‌نویس/);
 }));
 assert.equal(drive.getCell('G6').value,'نامشخص');
 assert.equal(drive.getCell('G7').value,'نامشخص');
 assert.equal(drive.getCell('F7').value,null);
 assert.equal(drive.getCell('C8').result,625);
 assert.equal(drive.getCell('F8').result,300);
 assert.equal(drive.getCell('G8').result,1);
 assert.equal(drive.getCell('H8').result,54);
 assert.equal(drive.getCell('C9').result,600);
 assert.match(drive.getCell('C9').formula,/E5-D4/);
 assert.equal(drive.getCell('H9').result,9);
 assert.match(drive.getCell('H9').formula,/H8\/C9/);
 assert.equal(durability.getCell('D4').value,0);
 assert.equal(durability.getCell('H6').result,6.5);
 assert.equal(comprehensive.getCell('B4').value,'تهران — قم');
 assert.equal(comprehensive.getCell('C4').value,null);
 assert.equal(comprehensive.getCell('A4').value,5);
 assert.equal(comprehensive.getCell('H6').value,'—');
 assert.equal(build(w.ExcelJS,[groups[3]],context).worksheets.length,0);
 for(const language of ['en','zh']){
  const localized=await reload(build(w.ExcelJS,[groups[0]],context,{language}));
  assert.equal(localized.worksheets[0].getCell('H9').result,9);
  const only=build(w.ExcelJS,[groups[1]],context,{language});
  assert.equal(only.worksheets.length,1);
  assert.equal(only.worksheets[0].views[0].rightToLeft,false);
  assert.equal(only.worksheets[0].getCell('G4').value,language==='en'?'Yes':'是');
 }
 assert.deepEqual(context,source);
 for(const bad of [{startKm:1100,endKm:''},{startKm:1450,endKm:950},{startKm:1000,endKm:1000}]){
  const one=build(w.ExcelJS,[groups[0]],{drivePlan,snapshot:{missions:{'drive:1':{...bad,refueled:true,fuelLiters:6}}}}).worksheets[0];
  assert.equal(one.getCell('H9').value,'—');
  if(bad.startKm!==bad.endKm)assert.equal(one.getCell('F4').value,null);
 }
 const noFuel=build(w.ExcelJS,[groups[0]],{drivePlan,snapshot:{missions:{'drive:1':{startKm:100,endKm:200,refueled:true}}}}).worksheets[0];
 assert.equal(noFuel.getCell('G4').value,'بله');
 assert.equal(noFuel.getCell('H4').value,null);
 assert.equal(noFuel.getCell('H9').value,'—');
 assert.match(noFuel.getColumn(1).values.slice(10).join('\n'),/اطلاعات سوخت‌گیری بعضی روزها ناقص است/);
 const legacy=build(w.ExcelJS,[groups[1]],{snapshot:{missions:{'durability:1':{distanceKm:92,refueled:false}}}}).worksheets[0];
 assert.equal(legacy.getCell('F4').value,92);
 assert.equal(legacy.getCell('H5').result,0);
 assert.equal(legacy.getCell('H6').value,'—');
 assert.match(legacy.getCell('A8').value,/مسافت روزانه/);
 assert.match(fs.readFileSync('case.html','utf8'),/progress-export\.js\?v=/);
 w.close();
 console.log('PASS progress Excel in all three languages, comment-free cells, source preservation, formulas and odometer ranges.');
})().catch(err=>{console.error(err);process.exitCode=1});
