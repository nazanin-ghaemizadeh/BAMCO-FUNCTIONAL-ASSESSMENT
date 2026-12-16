const {JSDOM,VirtualConsole}=require('jsdom');
const Excel=require('exceljs'), fs=require('node:fs'), assert=require('node:assert/strict');

(async()=>{
  const errors=[], console=new VirtualConsole();
  console.on('jsdomError',e=>errors.push(e.message));
  const w=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:console}).window;
  const d=w.document;
  w.structuredClone=structuredClone;w.ExcelJS=Excel;w.scrollTo=()=>{};
  for(const f of ['translations-en.js','translations-zh.js','pre-drive-checklist.js','i18n.js','data.js','durability-planner.js','legacy-planner.js','route-map.js','review-contract.js','app.js','dropdowns.js','polish.js','day-workflow.js','case-progress.js','day-scores.js']) w.eval(fs.readFileSync(f,'utf8'));
  const app=w.BAMCO_ASSESSMENT, find=s=>{const el=d.querySelector(s);assert(el,s);return el};
  const click=s=>{require('./navigation.cjs')(d,s);find(s).click()};
  const enter=(tab='drive',day=1)=>{click('[data-open="'+tab+'"]');click('[data-day="'+day+'"]');click('[data-daysection="form"]')};
  const id=s=>d.getElementById(s), saveButton=id('bamco-day-start'), controls=id('dayFormActions');
  const form=()=>id('bamco-day-form');
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
  let confirmed=true, stored, writes=0;
  w.BAMCO_CASES={current:()=>({title:'Case A',id:'test'}),saveNow:async snapshot=>{writes++;if(confirmed)stored=structuredClone(snapshot);return confirmed}};
  const save=async()=>{saveButton.click();await tick()};
  app.open({setupComplete:true,missions:{'drive:1':{preDrive:{note:'یادداشت قدیمی'}}}},()=>{},false);assert(controls.hidden);enter();
  assert.equal(saveButton.form,form());assert.equal(saveButton.closest('nav').id,'assessmentPageActions');assert(!controls.hidden);
  assert.equal(form().lastElementChild.className,'bamco-day-block pre-drive');
  assert.equal(form().querySelector('.section-heading h2').id,'preDriveTitle');
  const km = (name,value) => {
    const field=form().elements[name];field.value=value;
    field.dispatchEvent(new w.Event('input',{bubbles:true}));
    return field.value;
  };
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  function inspect(state,checks){
    const before=writes;
    click('#caseProgress');
    const row=find('[data-progress-tab=drive] tr[data-day-progress="1"]');
    assert.equal(row.querySelector('.cp-badge').dataset.state,state);
    assert.equal(row.querySelector('progress').value,checks);
    assert.equal(row.querySelector('progress').max,d.querySelectorAll('[data-inspection]').length);
    click('#caseProgressDialog header button');assert.equal(writes,before);
  }
  km('startKm','7788');click('[data-inspection="engine-oil-level"]');
  inspect('unsaved',1);
  click('#assessmentTabActions button');click('[data-daysection="form"]');
  assert.equal(writes,0);assert.equal(form().elements.startKm.value,'');
  assert.equal(find('[data-inspection="engine-oil-level"]').checked,false);
  assert.equal(km('startKm','1200'),'۱۲۰۰');
  assert.equal(km('endKm','١٥٠٠'),'۱۵۰۰');
  assert.equal(form().elements.distanceKm.value,'۳۰۰');
  assert.equal(km('startKm','۱٬۲۰۰٫۵'),'۱٬۲۰۰٫۵');
  assert.equal(form().elements.distanceKm.value,'۲۹۹٫۵');
  w.BAMCO_I18N.setLanguage('en');assert.equal(form().elements.distanceKm.value,'299.5');
  w.BAMCO_I18N.setLanguage('fa');assert.equal(form().elements.distanceKm.value,'۲۹۹٫۵');
  km('endKm','1200');assert(form().elements.endKm.validity.customError);
  assert.equal(form().elements.distanceKm.value,'');
  for(const value of ['-1','12.34','abc','1,20']) {
    km('endKm',value);await save();
    assert(form().elements.endKm.validity.customError);assert.equal(writes,0);
  }
  km('startKm','۰');km('endKm','0');assert.equal(form().elements.distanceKm.value,'۰');
  km('endKm','');assert.equal(form().elements.distanceKm.value,'');
  assert.equal(d.querySelectorAll('[data-inspection]').length,71);
  assert.equal(d.querySelectorAll('[data-inspection-comment]').length,8);
  assert.equal(d.querySelectorAll('[data-inspection]:checked').length,0);
  assert.equal(new Set(w.BAMCO_PRE_DRIVE.flatMap(g=>g.items.map(x=>x.key))).size,71);
  const cards=d.querySelectorAll('.pre-drive-grid > section');
  assert.equal(cards.length,8);
  const sprite=new w.DOMParser().parseFromString(fs.readFileSync('checklist-icons.svg','utf8'),'image/svg+xml');
  cards.forEach((card,i)=>{
    const group=w.BAMCO_PRE_DRIVE[i];
    assert.equal(card.querySelector('h4').textContent,group.title);
    const comment=card.querySelector('details.pre-drive-comment');
    assert(!comment.open);
    assert.equal(comment.querySelector('summary').textContent,'توضیحات');
    assert.equal(comment.querySelector('textarea').dataset.inspectionComment,group.id);
    assert(!card.querySelector('.pre-drive-items').closest('details'));
    assert.equal(card.querySelector('use').getAttribute('href'),'./checklist-icons.svg#'+group.id);
    assert(sprite.getElementById(group.id));
  });
  assert(!form().querySelector('[data-inspection-count]'));
  click('[data-inspection="engine-oil-level"]');assert(find('[data-inspection="engine-oil-level"]').checked);
  const engineComment=()=>find('[data-inspection-comment="engine"]');
  const engineDetails=()=>engineComment().closest('details');
  const toggleEngine=()=>engineDetails().querySelector('summary').click();
  toggleEngine();assert(engineDetails().open);assert.equal(form().querySelectorAll('details[open]').length,1);
  engineComment().value='<با توضیح>';
  toggleEngine();assert(!engineDetails().open);
  assert.equal(form().elements.preDriveNote,undefined);
  assert.equal(controls.previousElementSibling.id,'assessmentStop');assert.equal(controls.nextElementSibling.id,'dayFormExcel');
  form().elements.startTime.value='۰۸:۳۰';km('startKm','۱۲۰٫۵');
  await save();assert(stored);assert.match(id('bamco-live-state').textContent,/پیش‌نویس/);
  inspect('draft',1);
  assert.equal(stored.missions['drive:1'].preDrive.reviewed['engine-oil-level'],true);
  assert.equal(stored.mileage.drive[1],undefined);assert.equal(stored.missions['drive:1'].dailyInfoSavedAt,undefined);
  app.open(stored,()=>{},false);enter();assert(find('[data-inspection="engine-oil-level"]').checked);
  assert.equal(form().elements.startTime.value,'۰۸:۳۰');assert.equal(form().elements.endKm.value,'');
  assert.equal(form().elements.startKm.value,'۱۲۰٫۵');assert.equal(stored.missions['drive:1'].dailyFormDraft.startKm,120.5);
  assert(!engineDetails().open);toggleEngine();assert.equal(engineComment().value,'<با توضیح>');
  toggleEngine();
  assert.equal(stored.missions['drive:1'].preDrive.note,'یادداشت قدیمی');
  async function exportBook(){
    const next=new Promise(resolve=>{app.exportFile=(blob,name)=>{const reader=new w.FileReader();reader.onload=()=>resolve({bytes:Buffer.from(reader.result),name});reader.readAsArrayBuffer(blob)}});
    const before=writes;click('#dayFormExcel');const {bytes,name}=await next;assert.equal(writes,before);
    const book=new Excel.Workbook();await book.xlsx.load(bytes);return {book,name,bytes};
  }
  form().elements.driver.value='Driver A';km('endKm','۱۳۰٫۵');form().elements.endTime.value='۱۰:۰۰';
  form().elements.temperature.value='0';form().elements.weather.value='آفتابی';form().elements.date.value='۱۴۰۵/۰۸/۲۳';
  const {book,name}=await exportBook();assert.equal(name,'Case A-driveability-day-1-daily-form.xlsx');
  const [report,list]=book.worksheets;assert.equal(report.name,'فرم روزانه');assert.equal(list.name,'چک‌لیست پیش از پیمایش');
  assert.equal(report.getCell('A1').value,'Case A | قابلیت رانندگی | روز 1 | ۱۴۰۵/۰۸/۲۳');
  for(const ws of book.worksheets){
    assert(ws.views[0].rightToLeft);assert.equal(ws.views[0].ySplit,2);assert(ws.getTables()[0].model.tableRef.startsWith('A2:'));
    assert.equal(ws.getCell('B2').fill.fgColor.argb,'FF216C56');assert.equal(ws.getCell('B3').font.name,'B Nazanin');
    assert.equal(ws.getCell('B3').border.bottom.style,'thin');
  }
  let serial=1;
  for (const group of w.BAMCO_PRE_DRIVE) {
    for (const item of group.items) {
      const row=list.getRow(serial+2);
      assert.equal(row.getCell(1).value,serial++);
      assert.equal(row.getCell(2).value,group.title);
      assert.equal(row.getCell(3).value,item.title);
    }
  }
  assert.equal(list.rowCount,73);assert.equal(list.getCell('E3').value,'<با توضیح>');
  assert.match(list.getCell('D3').value,/✓/);assert.match(list.getCell('D4').value,/×/);
  assert.notEqual(list.getCell('A3').fill.fgColor.argb,list.getCell('A13').fill.fgColor.argb);
  const values=Object.fromEntries(report.getRows(3,report.rowCount-2).map(r=>[r.getCell(3).value,r.getCell(4).value]));
  assert.equal(values['کیلومتر شروع پیمایش'],120.5);assert.equal(values['کیلومتر پایان پیمایش'],130.5);
  assert(!Object.hasOwn(values,'توضیحات کلی چک‌لیست'));assert.equal(values['کیلومتر طی‌شده'],10);assert.equal(values['دمای هوا (درجه سانتی‌گراد)'],0);
  confirmed=false;await save();assert.match(id('bamco-live-state').textContent,/تأیید نشد/);
  confirmed=true;await save();assert.equal(stored.missions['drive:1'].dailyFormDraft,undefined);assert.equal(stored.mileage.drive[1],10);assert.equal(stored.missions['drive:1'].driver,'Driver A');
  inspect('complete',1);
  click('[data-inspection="engine-oil-level"]');find('[data-inspection-comment="engine"]').value='';await save();
  assert.equal(stored.missions['drive:1'].preDrive.reviewed['engine-oil-level'],undefined);
  assert.equal(stored.missions['drive:1'].preDrive.comments.engine,undefined);
  app.open(stored,()=>{},false);enter('drive',2);assert.equal(form().elements.preDriveNote,undefined);assert.equal(d.querySelectorAll('[data-inspection]:checked').length,0);
  app.open(stored,()=>{},true);enter('durability');assert(controls.hidden);assert(find('[data-inspection]').disabled);assert(!id('dayFormExcel').hidden);
  assert.equal((await exportBook()).name,'Case A-durability-day-1-daily-form.xlsx');
  click('#assessmentTabActions button');assert(id('dayFormExcel').hidden);assert(controls.hidden);
  const items=app.eligibleTests('drive').filter(t=>t.days.includes(1));
  assert(items.length);
  const records=Object.fromEntries(items.map(t=>['drive:1:'+t.id,{score:'۸'}]));
  const reviewed=Object.fromEntries(w.BAMCO_PRE_DRIVE.flatMap(g=>g.items.map(i=>[i.key,true])));
  const data={setupComplete:true,records,missions:{'drive:1':{dailyInfoSavedAt:'saved',preDrive:{reviewed},customTests:[{id:'custom',score:4}]}}};
  app.open(data,()=>{},true,()=>true,'drive');
  click('#caseProgress');
  const first=find('tr[data-day-progress="1"]');
  assert.equal(first.dataset.done,'true');
  assert.equal(first.querySelector('td:last-child progress').value,items.length+1);
  click('#cpRemaining');assert(first.hidden);assert(!find('tr[data-day-progress="2"]').hidden);
  click('#caseProgressDialog header button');
  delete data.records['drive:1:'+items[0].id];
  app.open(data,()=>{},true,()=>true,'drive');
  click('#caseProgress');assert.equal(find('tr[data-day-progress="1"] td:last-child progress').value,items.length);
  app.home();assert(!id('caseProgressDialog'));
  assert.deepEqual(errors,[]);w.close();
  process.stdout.write('PASS daily form: 71 items, draft/full saves, comments, reopen, read-only, isolation, toolbar and styled Excel.\n');
})().catch(error=>{console.error(error);process.exit(1)});
