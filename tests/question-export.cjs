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
  for (const script of ['question-bank.js', 'question-export.js']) w.eval(fs.readFileSync(script, 'utf8'));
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
  Object.assign(selected[2], {sub:'ترمز ABS', loadConditions:[]});
  const options = {language:'fa', driveDays:[{type:'شهری'}, {type:'کوهستانی'}]};
  const original = structuredClone(selected);

  const file = await api.build(w.ExcelJS, selected, options).xlsx.writeBuffer();
  const book = new Excel.Workbook();
  await book.xlsx.load(Buffer.from(file));
  assert.deepEqual(selected, original);
  assert.deepEqual(book.worksheets.map(ws => ws.name), ['Criteria','DropDown List','Test Numbers','Summary']);
  const [criteria, list, numbers, summary] = book.worksheets;
  assert.ok(book.worksheets.every(ws => ws.views[0].rightToLeft && ws.views[0].ySplit === 1));
  assert.equal(criteria.rowCount, 15);
  assert.equal(criteria.autoFilter, 'A1:U15');
  assert.equal(criteria.getCell('A1').font.name, 'B Nazanin');
  assert.equal(criteria.getCell('G2').font.name, 'Times New Roman');
  assert.deepEqual(criteria.getRow(2).values.slice(1), [
    2,'ایمنی','ترمز * ؟',1,'=1+1','N1','Pickup / SUV','ICE','Manual','4WD','روش اجرا','بار کامل / بدون بار',
    'روش اندازه‌گیری','تأیید نهایی','غیرفعال','ارزیابی جامع / قابلیت رانندگی / دوام عملکردی',
    'شهری / ایستا / کارگاهی','1، 2','حین توقف','QB-0','T0'
  ]);
  assert.equal(criteria.getCell('N3').value, 'در انتظار تأیید');
  assert.equal(criteria.getCell('O3').value, 'فعال');
  assert.ok(!criteria.getCell('R3').value);
  assert.ok(!criteria.getCell('L4').value);
  assert.equal(criteria.getCell('T15').value, 'QB-13');
  assert.equal(criteria.getCell('D15').value, 12);
  assert.deepEqual(list.getColumn('B').values.slice(2), ['Pickup','SUV','Pickup / SUV']);
  assert.equal(list.getCell('J3').value, 'کوهستانی');
  assert.deepEqual(criteria.getCell('G15').dataValidation.formulae, [`INDIRECT("'DropDown List'!$B$2:$B$4")`]);
  assert.equal(numbers.getCell('B2').result, 2);
  assert.equal(numbers.getCell('C2').result, 13);
  assert.equal(numbers.lastRow.getCell(3).result, 14);
  assert.equal(summary.getCell('D2').result, 12);
  assert.equal(summary.getCell('D4').result, 1);
  assert.match(summary.getCell('D2').formula, /EXACT\(Criteria!\$C\$2:\$C\$15,C2\)/);
  assert.equal(summary.lastRow.getCell(4).result, 14);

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
  console.log('Question bank workbook, summaries, validations and download passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
