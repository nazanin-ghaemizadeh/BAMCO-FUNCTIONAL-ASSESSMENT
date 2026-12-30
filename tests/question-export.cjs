const assert = require('node:assert/strict');
const fs = require('node:fs');
const Excel = require('exceljs');
const {JSDOM} = require('jsdom');

(async () => {
  const dom = new JSDOM('<body></body>', {runScripts:'outside-only'});
  const w = dom.window;
  Object.assign(w, {structuredClone, TextEncoder, TextDecoder});
  w.eval(fs.readFileSync(require.resolve('exceljs/dist/exceljs.min.js'), 'utf8'));
  w.BAMCO_DATA = {tests:[]};
  w.BAMCO_WORKBOOK = {criteria:[{name:'سایر'}, {name:'ایمنی'}]};
  for (const script of ['excel-fonts.js', 'question-bank.js', 'question-export.js']) w.eval(fs.readFileSync(script, 'utf8'));
  const api = w.BAMCO_QUESTION_EXPORT;
  const test = {
    cat:'ایمنی', sub:'ترمز * ؟', name:'آزمون', profile:'روش اجرا', measure:'روش اندازه‌گیری',
    vehicle:{cls:['N1'], body:['Pickup','SUV'], power:['ICE'], gear:['Manual'], drive:['4WD']},
    loadConditions:['بار کامل','بدون بار'], scope:['drive','durability'], days:[1,2], routeIds:['urban'],
    stationary:true, freq:'حین توقف'
  };
  const selected = Array.from({length:14}, (_, i) => ({...test, id:'QB-' + i, sourceId:'T' + i}));
  Object.assign(selected[0], {approved:true, active:false, name:'=1+1'});
  Object.assign(selected[1], {cat:'سایر', scope:['supplementary'], days:[], sourceId:null});
  Object.assign(selected[2], {sub:'ترمز ABS', scope:['durability'], loadConditions:[], freq:'حین حرکت'});
  const options = {language:'fa', phaseCount:5};
  const original = structuredClone(selected);

  const file = await api.build(w.ExcelJS, selected, options).xlsx.writeBuffer();
  const book = new Excel.Workbook();
  await book.xlsx.load(Buffer.from(file));
  assert.deepEqual(selected, original);
  assert.deepEqual(book.worksheets.map(ws => ws.name), ['Criteria','Test Numbers','Summary']);
  const [criteria, numbers, summary] = book.worksheets;
  for (const ws of book.worksheets) {
    assert(ws.views[0].rightToLeft && ws.views[0].ySplit === 1);
    assert(!ws.autoFilter);
    assert.deepEqual(ws.dataValidations.model,{});
    ws.eachRow(row => row.eachCell(cell => {
      for(const run of cell.value?.richText||[{text:cell.text,font:cell.font}]){
        if(/\p{Script=Arabic}/u.test(run.text))assert.equal(run.font.name,'B Nazanin');
        if(/\p{Script=Latin}/u.test(run.text))assert.equal(run.font.name,'Times New Roman');
      }
    }));
  }
  assert.equal(criteria.rowCount, 15);
  assert.equal(criteria.columnCount, 16);
  assert.deepEqual(criteria.getRow(1).values.slice(1), [
    'شماره','شاخص','زیرشاخص','ردیف','آزمون','پروفایل یا شرایط آزمون','روش سنجش','رده خودرو','نوع بدنه',
    'قوای محرکه','گیربکس','سیستم محرک','حالت بار','نوع جاده','محل نمایش','تناوب اجرا در دوام'
  ]);
  assert.deepEqual(criteria.getRow(2).values.slice(1), [
    2,'ایمنی','ترمز * ؟',1,'=1+1','روش اجرا','روش اندازه‌گیری','N1','Pickup / SUV','ICE','Manual','4WD',
    'بار کامل / بدون بار','شهری / ایستا / کارگاهی','ارزیابی جامع / قابلیت رانندگی / دوام عملکردی',
    '۵ مرتبه در ۲۰٪، ۴۰٪، ۶۰٪، ۸۰٪ و ۱۰۰٪ پیمایش برنامه‌ریزی‌شده مسیر منتخب، حین توقف'
  ]);
  assert.deepEqual(criteria.model.merges.sort(),['A2:A14','B2:B14','C2:C13']);
  assert.deepEqual(summary.model.merges.sort(),['A2:A3','A5:C5','B2:B3']);
  assert.equal(criteria.getCell('C14').text,'ترمز ABS');
  assert.deepEqual(criteria.getCell('C14').value.richText.map(v=>v.font.name),['B Nazanin','Times New Roman']);
  assert.equal(criteria.getCell('D13').value,12);
  assert.equal(criteria.getCell('D14').value,1);
  assert.equal(criteria.getCell('D15').value,1);
  assert(!criteria.getCell('M14').value);
  assert.equal(criteria.getCell('O14').value,'ارزیابی جامع / قابلیت رانندگی / دوام عملکردی');
  assert.match(criteria.getCell('P14').value,/حین حرکت$/);
  assert.equal(criteria.getCell('O15').value,'ارزیابی جامع / استاتیک');
  assert(!criteria.getCell('P15').value);
  assert.equal(numbers.getCell('B2').result,2);
  assert.equal(numbers.getCell('C2').result,13);
  assert.equal(numbers.getCell('C2').formula,'SUM(Summary!D2:D3)');
  assert.equal(numbers.lastRow.getCell(3).result,14);
  assert.equal(summary.getCell('D2').result,12);
  assert.equal(summary.getCell('D4').result,1);
  assert.equal(summary.getCell('D2').formula,'COUNT(Criteria!D2:D13)');
  assert.equal(summary.getCell('D4').formula,'COUNT(Criteria!D15:D15)');
  assert.equal(summary.lastRow.getCell(4).result,14);

  const single = api.build(w.ExcelJS,[selected[0]],{phaseCount:4});
  assert.equal(single.worksheets[0].model.merges.length,0);
  assert.match(single.worksheets[0].getCell('P2').value,/۴ مرتبه در ۲۵٪، ۵۰٪، ۷۵٪ و ۱۰۰٪/);
  assert.equal(single.worksheets[2].lastRow.getCell(4).result,1);
  const approval = {...test, scope:['drive'], alignmentOnly:true, stationary:false};
  const scoped = api.build(w.ExcelJS,[approval],{phaseCount:2}).worksheets[0];
  assert.match(scoped.getCell('P2').value,/^۲ مرتبه در ۵۰٪ و ۱۰۰٪ .*حین حرکت$/);
  assert.equal(scoped.getCell('O2').value,'قابلیت رانندگی · فقط با تخصیص به پرونده');
  assert.deepEqual(approval.scope,['drive']);
  const existing = {...test,scope:['drive','supplementary']};
  assert.equal(api.build(w.ExcelJS,[existing]).worksheets[0].getCell('O2').value,'ارزیابی جامع / قابلیت رانندگی / استاتیک');
  w.BAMCO_ASSESSMENT_RULES = {bankScope:row => {
    assert.equal(row,selected[1]);
    return ['drive','supplementary'];
  }};
  assert.equal(api.build(w.ExcelJS,[selected[1]]).worksheets[0].getCell('O2').value,'ارزیابی جامع / قابلیت رانندگی / استاتیک');
  delete w.BAMCO_ASSESSMENT_RULES;
  assert.throws(()=>api.build(w.ExcelJS,[]),/Empty/);
  w.BAMCO_I18N={text:value=>value};
  for(const language of ['zh','en']){
    const sample={...test,name:'A۵ ١٢',profile:'km/h ۸۰',days:['۱','٢']};
    const exported=api.build(w.ExcelJS,[sample],{language,phaseCount:4});
    const saved=new Excel.Workbook();
    await saved.xlsx.load(Buffer.from(await exported.xlsx.writeBuffer()));
    const ws=saved.worksheets[0];
    assert.equal(ws.getCell('E2').text,'A5 12');
    assert.equal(ws.getCell('F2').text,'km/h 80');
    assert.equal(ws.columnCount,16);
    assert.equal(ws.getCell('P1').text,language==='zh'?'耐久性测试频次':'Durability test frequency');
    assert.match(ws.getCell('P2').text,language==='zh'?/^共4次/:/^4 times/);
    assert.equal(ws.getCell('D2').value,1);
    assert.equal(saved.worksheets[2].getCell('D2').result,1);
    assert.equal(sample.name,'A۵ ١٢');
  }

  w.BAMCO_EXCEL = {load:async () => { throw new Error('offline'); }};
  await assert.rejects(api.download(selected, options), /offline/);
  w.BAMCO_EXCEL.load = async () => w.ExcelJS;
  let download, blob;
  w.URL.createObjectURL = value => { blob = value; return 'blob:workbook'; };
  w.HTMLAnchorElement.prototype.click = function () { download = this.download; };
  await api.download([selected[1]], options);
  assert.equal(download, 'بانک سؤالات.xlsx');
  assert.ok(blob.size > 0);
  assert.equal(w.document.querySelector('a'), null);
  dom.window.close();
  console.log('PASS question export: 16 columns, placement, grouped merges, multilingual typography, phase settings, counts and download');
})().catch(error => { console.error(error); process.exitCode = 1; });
