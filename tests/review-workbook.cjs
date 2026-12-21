'use strict';
const assert=require('node:assert/strict');
const ExcelJS=require('../vendor/exceljs.min.js');
global.window={BAMCO_EXCEL_FONTS:require('../excel-fonts.js'),BAMCO_ALIGNMENT_EVIDENCE:require('../alignment-evidence.js')};
require('../review-workbook.js');
const {build}=window.BAMCO_REVIEW_WORKBOOK;
const base={language:'fa',title:'خودرو',section:'آزمون دوام',at:'۱۴۰۵/۰۹/۲۹'};
const values=ws=>ws.getSheetValues().flat().filter(x=>x!=null);
async function exportAndRead(data){
 const book=build(ExcelJS,{...base,...data}),copy=new ExcelJS.Workbook();
 await copy.xlsx.load(await book.xlsx.writeBuffer());
 for(const ws of copy.worksheets){
  assert(ws.getCell('A1').isMerged);
  assert.equal(ws.views[0].state,'frozen');
  assert.equal(ws.views[0].rightToLeft,book.worksheets[0].views[0].rightToLeft);
  assert.equal(ws.autoFilter,undefined);
  ws.eachRow(row=>{
   assert(row.height<=409);
   row.eachCell(c=>assert.equal(c.formula,undefined));
  });
 }
 return copy.worksheets;
}
(async()=>{
 const suggestion={improvementOpportunity:'=1+2',linkedResultsReasoning:'شواهد',probableCauses:['علت ۱','علت ۲'],
  diagnosticTest:'آزمون',correctiveActionIfConfirmed:'اصلاح',relatedStandards:'استاندارد',
  standardSources:[{title:'عنوان منبع',url:'https://example.test/a'}]};
 const [technical]=await exportAndRead({kind:'technical',report:{suggestions:Array(5).fill(suggestion)}});
 assert.equal(technical.getCell('A1').font.name,'B Nazanin');
 assert.equal(technical.views[0].rightToLeft,true);
 assert.equal(technical.rowCount,technical.views[0].ySplit+5);
 assert.equal(technical.lastRow.getCell(2).value,'=1+2');
 assert.match(technical.lastRow.getCell(4).text,/علت ۱.*\n.*علت ۲/);
 assert.deepEqual(technical.lastRow.getCell(8).value.richText.map(part=>part.font.name),['B Nazanin','Times New Roman']);
 assert.equal(technical.lastRow.getCell(8).text,'عنوان منبع\nhttps://example.test/a');

 const note='نظر کارشناس\n'.repeat(650);
 const data={kind:'alignment',author:'خبره',opinionAt:'۱۴۰۵/۰۹/۲۸',stale:'داده‌ها تغییر کرده‌اند',notice:'پاسخ کامل نیست',provisional:true,
  report:{claims:[
   {quote:'پاسخ مناسب بود',verdict:'partial',reason:'افت موردی',question:'کدام روز؟',supports:['T8.1','T8.3'],opposes:['T8.2']},
   {quote:'بهبود یابد',verdict:'insufficient',reason:'پیشنهاد',question:'چگونه؟',supports:[],opposes:[]}
  ],omissions:[{reason:'افت ثبت‌شده',refs:['T8.2']}]},
  tests:[{section:'durability',criterion:'شاخص',subcriterion:'زیرشاخص',title:'آزمون',citations:[
   ['T8.1',{score:9,day:1,phase:1,checkpoint:50,road:'شهری',note:'=1+2'}],
   ['T8.2',{score:2,day:2,phase:2,checkpoint:100,road:'شهری',note:'یادداشت'}],
   ['T8.3',{score:null,note}]
  ]}]};
 const [claims,evidence,omitted]=await exportAndRead(data);
 assert.deepEqual([claims.name,evidence.name,omitted.name],['نتیجه تطبیق','شواهد آزمون‌ها','ضعف‌های ذکرنشده']);
 assert(values(claims).includes('تا حدی منطبق')&&values(claims).includes('کدام روز؟')&&values(claims).includes('شواهد ناکافی'));
 assert(values(claims).some(v=>String(v).includes(data.stale)));
 assert(values(claims).some(v=>String(v).includes(data.notice)));
 const rows=evidence.getSheetValues().slice(evidence.views[0].ySplit+1);
 assert.equal(rows[0][9],.5);
 assert.equal(rows[0][12],'=۱+۲');
 assert.equal(rows.slice(1,-1).map(r=>r[12]).join(''),note);
 assert.deepEqual(rows.map(r=>r[11]).filter(Number.isFinite),[9,2]);
 assert.equal(rows.at(-1)[2],'مخالف');
 assert.equal(omitted.lastRow.getCell(2).value,'افت ثبت‌شده');
 assert.equal(omitted.lastRow.getCell(11).value,2);
 assert(!values(evidence).some(v=>String(v).includes('T8.')));
 const localized=structuredClone(data);
 localized.report.claims[0].reason='میانگین T8 برابر 7.9444 است.';
 localized.report.claims[0].quote='در روز 12 و دمای ٣١';
 localized.report.claims[0].question='T۸.۱ در روز 2 چه نمره‌ای دارد؟';
 localized.report.omissions[0].reason='نمره T8.2 کمتر از 4 بود';
 localized.tests[0].citations[0][1].note='آزمون T8.1 در دمای 30';
 const sheets=await exportAndRead(localized);
 const prose=sheets.flatMap(values).filter(v=>typeof v==='string').join('\n');
 assert(prose.includes('میانگین «آزمون» برابر ۷٫۹۴۴۴ است.'));
 assert(prose.includes('روز ۱۲ و دمای ۳۱'));
 assert(prose.includes('در دمای ۳۰'));
 assert.doesNotMatch(prose,/[0-9٠-٩]|CR-|T[۰-۹]/u);
 const scoreCell=sheets[1].getRow(sheets[1].views[0].ySplit+1).getCell(11);
 assert.equal(scoreCell.value,9);
 assert.equal(scoreCell.numFmt,'[$-3020429]0');
 assert.equal(localized.report.claims[0].reason,'میانگین T8 برابر 7.9444 است.');
 for(const language of ['zh','en']){
  const [results]=await exportAndRead({...data,language,tests:[],report:{claims:data.report.claims.slice(1),omissions:[]}});
  assert.equal(results.views[0].rightToLeft,false);
  assert.equal(results.name,language==='zh'?'核对结果':'Review results');
 }
 const proposed=structuredClone(data);proposed.report.proposals=[{title:'سؤال بانک',criterion:'ایمنی',subcriterion:'ترمز',options:[{day:5},{day:7}],profile:'روش آزمون',score:3,comment:'HIDDEN_COMMENT',reason:'HIDDEN_REASON'}];
 const proposedSheets=await exportAndRead(proposed);const proposedSheet=proposedSheets.find(s=>s.name==='سؤال‌های پیشنهادی');assert(proposedSheet);
 const content=values(proposedSheet).join(' ');assert(content.includes('۵، ۷'));assert.doesNotMatch(content,/HIDDEN_|نمره پیشنهادی|کامنت/);
 window.BAMCO_QUESTION_BANK={frequency:(d,count)=>d.alignmentOnly&&count===5?'تناوب پنج فاز':''};
 proposed.report.phaseCount=5;
 proposed.report.proposals[0].claimIndexes=[0,1];
 proposed.report.proposals.push({claimIndexes:[1],newQuestion:{name:'سؤال تازه',measure:'اندازه‌گیری',vehicle:{gear:['Manual','Automatic']}}});
 const covered=values((await exportAndRead(proposed)).find(ws=>ws.name==='سؤال‌های پیشنهادی')).join(' ');
 for(const field of ['سؤال تازه','اندازه‌گیری','تناوب پنج فاز','Manual','Automatic','پاسخ مناسب بود','بهبود یابد'])assert(covered.includes(field));
 console.log('PASS AI workbook exports: technical, alignment, omissions, snapshot scores, multilingual labels and literal text.');
})().catch(err=>{console.error(err);process.exitCode=1});
