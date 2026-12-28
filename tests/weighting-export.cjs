const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const ExcelJS = require('exceljs');
const JSZip = require('node:module').createRequire(require.resolve('exceljs'))('jszip');

const errors = [], events = new VirtualConsole();
events.on('jsdomError', error => errors.push(error.message));
const w = new JSDOM('<main></main>', {
  url:'https://example.test/assessment/?view=weighting#forms', runScripts:'outside-only', virtualConsole:events
}).window;
Object.assign(w, {TextEncoder, TextDecoder, Blob, Response, CompressionStream, scrollTo(){}});
const d = w.document, get = selector => d.querySelector(selector);
const tick = () => new Promise(resolve => setTimeout(resolve, 5));
async function until(test) {
  for (let i=0; i<500; i++) {
    assert.deepEqual(errors, []);
    if (test()) return;
    await tick();
  }
  assert.fail('Timed out waiting for '+test+' – '+get('main').textContent.slice(0,250));
}

const blobs = new Map(), downloads = [];
w.URL.createObjectURL = blob => {
  const url = 'blob:https://example.test/'+blobs.size;
  blobs.set(url,blob);
  return url;
};
w.URL.revokeObjectURL = url => blobs.delete(url);
w.HTMLAnchorElement.prototype.click = function(){
  downloads.push({name:this.download, blob:blobs.get(this.href)});
};
for (const file of ['excel-fonts.js','weighting-catalog.js','weighting-content.js','weighting-export.js','weighting.js']) {
  w.eval(fs.readFileSync(file, 'utf8'));
}

const catalog = w.BAMCO_WEIGHTING_CATALOG, copy = w.BAMCO_WEIGHTING_COPY;
const first = '11111111-1111-4111-8111-111111111111', second = '22222222-2222-4222-8222-222222222222';
const panel = '33333333-3333-4333-8333-333333333333', key = 'a'.repeat(64), invite = 'b'.repeat(64);
const name = 'آزمون A5 PRO / هم‌نام : * ? " < > | \\';
const account = {id:'qa',admin:true};
w.BAMCO_PORTAL = {user:account};
w.localStorage.setItem('bamco-bwm-account:'+account.id+':edit/'+first, JSON.stringify(key));

// Exercise every comparison in a complete response, plus a partial response submitted by invitation.
function respondent(id, partial) {
  const profile = {name, org:partial?'واحد دوم':'واحد اول', position:'=1+2', experience:'0',
    specialty:[1,4], other:'آزمون & توسعه 4WD 测试', familiarity:'2'};
  const forms = {}, weights = {};
  for (let g=0;g<=catalog.length;g++) {
    if (partial && g>1) continue;
    const size = g ? catalog[g-1].items.length : catalog.length;
    const best = partial ? size-1 : 0, worst = partial ? 0 : size-1;
    const bo = Array.from({length:size}, (_,i) => 2+(i+g)%7);
    const ow = Array.from({length:size}, (_,i) => 2+(2*i+g)%7);
    bo[best] = ow[worst] = 1;
    bo[worst] = ow[best] = partial ? 8 : 9;
    if (partial) {
      bo[1] = null;
      ow[2] = null;
    } else weights[g] = Array(size).fill(1/size);
    forms[g] = {best,worst,bo,ow};
  }
  return {id,panel,respondent:partial?2:1,profile,forms,weights,readOnly:partial,invited:partial};
}
const records = [respondent(first,false),respondent(second,true)];
const rows = records.map(rec=>({id:rec.id,name:rec.profile.name,respondent:rec.respondent,
  readOnly:rec.readOnly,invited:rec.invited,completed:Object.keys(rec.weights).length,revision:'v1'}));
let empty = false, fail = false;
const calls = [];
async function requestRpc(api,{operation,args}) {
  calls.push({api,operation,args});
  if (operation==='list_subcriteria') return {data:empty ? [] : structuredClone(rows)};
  if (operation==='open') {
    if (fail && args.id===second) return {error:{code:'42501',message:'Not allowed'}};
    return {data:structuredClone(records.find(rec=>rec.id===args.id))};
  }
  throw Error('Unexpected RPC '+operation);
}
const mount = (options={})=>w.BAMCO_WEIGHTING.mount(get('main'),{language:'fa',requestRpc,home(){},...options});
const button = ()=>get('.bw-download-responses');

const sheets = [
  ['مشخصات ارزیاب','شاخص‌های اصلی','زیرشاخص‌ها'],
  ['Evaluator details','Main criteria','Subcriteria'],
  ['评估员资料','主指标','子指标']
];
const combinedNames = ['مقایسه پاسخ خبرگان','Expert response comparison','专家答卷对比'];
const states = [
  ['تکمیل‌شده','در حال تکمیل','شروع نشده'],
  ['Complete','In progress','Not started'],
  ['已完成','填写中','未开始']
];
const literal = value=>value?.richText ? value.richText.map(part=>part.text).join('') : value;
function checkFonts(book) {
  let mixed=0;
  for (const sheet of book.worksheets) sheet.eachRow(row=>row.eachCell(cell=>{
    if (cell.type===ExcelJS.ValueType.Merge || typeof cell.value==='number') return;
    const runs=cell.value?.richText || [{text:cell.value,font:cell.font}];
    if (runs.length>1) mixed++;
    for (const {text,font} of runs) {
      if (/\p{Script=Arabic}/u.test(text)) assert.equal(font.name,'B Nazanin',text);
      if (/[0-9\p{Script=Latin}]/u.test(text)) assert.equal(font.name,'Times New Roman',text);
      if (/\p{Script=Han}/u.test(text)) assert.equal(font.name,'Ma Shan Zheng',text);
      if (cell.value?.richText) {
        assert.equal(font.color.argb,cell.font.color.argb,'Preserve rich text foreground');
        assert.equal(!!font.bold,!!cell.font.bold,'Preserve rich text emphasis');
      }
    }
  }));
  assert(mixed>0,'Expected mixed-script names in both types of workbook');
}
function checkAnswers(sheet,rec,main,li) {
  let index = 1;
  for (let group=main?0:1;group<=(main?0:catalog.length);group++) {
    const form = rec.forms[group];
    const title = main ? sheets[li][1] : catalog[group-1].title[li];
    const labels = main ? catalog.map(c=>c.title[li]) : catalog[group-1].items.map(item=>item[li]);
    labels.forEach((label,i)=>{
      const row = sheet.getRow(++index);
      assert.equal(row.getCell('B').text,title);
      assert.equal(row.getCell('C').text,label);
      assert.equal(literal(row.getCell('D').value),form ? labels[form.best] : null);
      assert.equal(literal(row.getCell('E').value),form ? labels[form.worst] : null);
      assert.equal(row.getCell('F').value,form?.bo[i] ?? null,'best to other, '+label);
      assert.equal(row.getCell('G').value,form?.ow[i] ?? null,'other to worst, '+label);
      assert.equal(row.getCell('H').value,states[li][rec.weights[group] ? 0 : form ? 1 : 2]);
    });
  }
  assert.equal(sheet.rowCount,index);
}

// Compare the combined workbook to the independently validated respondent files.
function checkCombined(book,individuals,li) {
  const [main,sub,choices] = book.worksheets;
  assert.equal(book.worksheets.length,3);
  assert.deepEqual([main.name,sub.name],sheets[li].slice(1));
  const names = [main.getCell('D1').text,main.getCell('F1').text];
  assert(names.every(label=>label.includes(name)));
  assert.notEqual(names[0],names[1],'Duplicate display names need distinct headings');
  for (const [tab,sheet] of [main,sub].entries()) {
    const sources = records.map(rec=>individuals.get(rec.id).worksheets[tab+1]);
    assert.equal(sheet.rowCount,sources[0].rowCount+1);
    assert.equal(sheet.columnCount,7);
    assert.equal(sheet.views[0].rightToLeft,li===0);
    assert.equal(sheet.views[0].xSplit,3);
    assert.equal(sheet.views[0].ySplit,2);
    assert.equal(sheet.autoFilter,'A2:G'+sheet.rowCount);
    sources.forEach((source,person)=>{
      const col = 4+2*person;
      assert.equal(sheet.getCell(1,col).text,names[person]);
      assert.equal(sheet.getCell(1,col+1).master.address,sheet.getCell(1,col).address);
      assert.match(sheet.getCell(2,col).text,/BO/);
      assert.match(sheet.getCell(2,col+1).text,/OW/);
      for (let r=2;r<=source.rowCount;r++) {
        const row = sheet.getRow(r+1), individual = source.getRow(r);
        for (const column of ['A','B','C']) assert.equal(literal(row.getCell(column).value),literal(individual.getCell(column).value));
        assert.equal(row.getCell(col).value,individual.getCell('F').value);
        assert.equal(row.getCell(col+1).value,individual.getCell('G').value);
      }
    });
  }
  assert.equal(choices.rowCount,1+3*(catalog.length+1));
  assert.equal(choices.columnCount,5);
  assert.equal(choices.views[0].rightToLeft,li===0);
  const labels = [2,3,4].map(r=>choices.getCell(r,3).value);
  assert(labels.every(Boolean));
  assert.equal(new Set(labels).size,3);
  records.forEach((rec,person)=>{
    assert.equal(choices.getCell(1,4+person).text,names[person]);
    for (let g=0;g<=catalog.length;g++) {
      const form = rec.forms[g];
      const titles = g ? catalog[g-1].items.map(t=>t[li]) : catalog.map(c=>c.title[li]);
      const expected = [form ? titles[form.best] : null,form ? titles[form.worst] : null,
        states[li][rec.weights[g] ? 0 : form ? 1 : 2]];
      expected.forEach((value,i)=>{
        const row = choices.getRow(2+3*g+i);
        assert.equal(row.getCell('B').text,g ? catalog[g-1].title[li] : sheets[li][1]);
        assert.equal(row.getCell('C').text,labels[i]);
        assert.equal(literal(row.getCell(4+person).value),value);
      });
    }
  });
}

async function checkArchive(download,li=0) {
  assert.match(download.name,/\.zip$/i);
  assert.equal(download.blob.type,'application/zip');
  const zip = await JSZip.loadAsync(await download.blob.arrayBuffer(),{checkCRC32:true});
  const entries = Object.values(zip.files);
  assert.equal(entries.length,records.length+1, 'Expected one workbook per respondent plus the combined workbook');
  const individuals = new Map();
  let combined;
  for (const file of entries) {
    assert.match(file.name,/\.xlsx$/i);
    assert.doesNotMatch(file.unsafeOriginalName || file.name, /[\\/:*?"<>|]/);
    const bytes = await file.async('nodebuffer');
    const xlsx = await JSZip.loadAsync(bytes,{checkCRC32:true});
    for (const entry of Object.values(xlsx.files)) {
      if (entry.dir) continue;
      const xml = await entry.async('string');
      if(li!==0)assert.doesNotMatch(xml,/[۰-۹٠-٩]/,'Unexpected localized digits in an international workbook');
      assert(!xml.includes(key) && !xml.includes(invite), 'credentials in workbook');
    }
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(bytes);
    checkFonts(book);
    assert(!file.name.startsWith('00-'));
    if (file.name===combinedNames[li]+'.xlsx') {
      assert(!combined);
      combined = book;
      continue;
    }
    assert.match(file.name,/آزمون.*\.xlsx$/i);
    assert.deepEqual(book.worksheets.map(s=>s.name),sheets[li]);
    for (const sheet of book.worksheets) {
      assert.equal(sheet.views[0].rightToLeft,li===0);
      assert.equal(sheet.views[0].ySplit,1);
    }
    const [profile,main,sub] = book.worksheets;
    const values = profile.getSheetValues().flat().map(literal);
    const rec = records.find(r=>values.includes(r.profile.org));
    assert(rec && !individuals.has(rec.id),'One workbook per respondent');
    individuals.set(rec.id,book);
    assert(values.includes(name),'Name preserved in the workbook');
    assert(values.includes(rec.profile.position),'User-supplied values beginning with = must be literal text');
    assert(values.includes(copy.years[0][li]) && values.includes(copy.levels[2][li]));
    assert(values.join(' ').includes(copy.fields[1][li]) && values.join(' ').includes(rec.profile.other));
    assert(!values.includes(records.find(r=>r!==rec).profile.org));
    checkAnswers(main,rec,true,li);
    checkAnswers(sub,rec,false,li);
  }
  assert.equal(individuals.size,records.length);
  assert(combined,'Missing consolidated workbook');
  checkCombined(combined,individuals,li);
}

async function checkWideMatrix() {
  const groups = [{title:'شاخص‌های اصلی',names:['الف','ب']},{title:'الف',names:['اول','دوم']}];
  const archive = w.BAMCO_WEIGHTING_EXPORT.create({language:'fa',groups});
  const reserved = combinedNames[0];
  for(let i=1;i<=13;i++){
    const form={best:0,worst:1,bo:[1,7],ow:[7,1]};
    await archive.add({name:i===1?reserved:'خبره '+i},{0:form},['done','fresh']);
  }
  const zip = await JSZip.loadAsync(await (await archive.finish()).arrayBuffer(),{checkCRC32:true});
  assert.equal(Object.keys(zip.files).length,14);
  assert(zip.file(reserved+' (2).xlsx'),'Individual file must not overwrite the combined workbook');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await zip.file(reserved+'.xlsx').async('nodebuffer'));
  const [main,sub] = book.worksheets;
  for(const sheet of [main,sub]){
    assert.equal(sheet.autoFilter,'A2:AC4');
    assert.equal(sheet.getCell('AA1').master.address,'Z1');
    assert.equal(sheet.getCell('AB1').text,'خبره 13');
    assert.deepEqual(sheet.getCell('AB1').value.richText.map(part=>part.font.name),['B Nazanin','Times New Roman']);
  }
  assert.equal(main.getCell('AC3').value,7);
  assert.equal(sub.getCell('AC3').value,null);
}

async function run() {
  empty = true;
  mount();
  await tick();
  assert(button()?.disabled,'No responses to download');
  empty = false;
  mount();
  await until(()=>button() && !button().disabled);
  assert.equal(button().textContent.trim(),'دانلود پاسخ');
  assert.equal(get('.assessment-page-toolbar .assessment-back-action').nextElementSibling,button());
  assert.equal(calls.filter(c=>c.operation==='open').length,0,'Do not prefetch individual answers');

  fail = true;
  button().click();
  assert(button().disabled);
  await until(()=>!button().disabled && get('.bw-export-status')?.textContent.trim());
  assert.match(get('.bw-export-status').textContent,/در دسترس نیست/);
  assert.equal(downloads.length,0,'Do not download a partial archive when a response cannot be opened');

  fail = false;
  const form = records[1].forms[1];
  const last = form.bo.pop();
  button().click();
  await until(()=>!button().disabled);
  assert.match(get('.bw-export-status').textContent,/شاخص/);
  assert.equal(downloads.length,0,'Mismatched catalog sizes must not shift answers into the wrong rows');
  form.bo.push(last);

  calls.length = 0;
  button().click();
  button().click();
  await until(()=>downloads.length && !button().disabled);
  assert.equal(downloads.length,1);
  assert(calls.every(c=>c.api==='bamco_weighting' && ['list_subcriteria','open'].includes(c.operation)));
  assert.equal(calls.filter(c=>c.operation==='list_subcriteria').length,1);
  const opens = calls.filter(c=>c.operation==='open').map(c=>c.args);
  assert.deepEqual(opens.map(c=>c.id).sort(),[first,second]);
  assert.equal(opens.find(c=>c.id===first).key,key);
  assert(!opens.find(c=>c.id===second).key);
  await checkArchive(downloads[0]);

  // Both absent and unsupported deflate-raw must fall back to valid stored ZIP entries.
  for (const [li,language,title] of [[1,'en','Download responses'],[2,'zh','下载答卷']]) {
    w.CompressionStream = li===1 ? undefined : class {constructor(){throw Error('Unsupported')}};
    mount({language});
    await until(()=>button() && !button().disabled);
    assert.equal(button().textContent.trim(),title);
    button().click();
    await until(()=>downloads.length===li+1 && !button().disabled);
    await checkArchive(downloads[li],li);
  }

  // Switch into an invitation before the refreshed list resolves. A stale request must stop.
  button().click();
  const count = calls.length;
  w.history.replaceState(null,'','#invite/'+panel+'/'+invite+'/forms');
  const prefix = 'bamco-bwm-guest:'+panel+':';
  w.localStorage.setItem(prefix+'respondent',JSON.stringify(second));
  w.localStorage.setItem(prefix+'edit/'+second,JSON.stringify(key));
  mount({guest:{panel,invite}});
  await tick();
  assert(get('.bw-guest-home'));
  assert(!button(),'A guest must never be able to download other responses');
  assert.equal(calls.length,count);
  assert.equal(downloads.length,3);
  await checkWideMatrix();
  assert.deepEqual(errors,[]);
  console.log('PASS weighting export: script-specific fonts, individual and combined workbooks, paired expert responses, drafts, errors and guest isolation.');
}
run().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>w.close());
