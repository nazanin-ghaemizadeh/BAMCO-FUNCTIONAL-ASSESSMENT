const {JSDOM,VirtualConsole}=require('jsdom');
const Excel=require('exceljs'), fs=require('node:fs'), assert=require('node:assert/strict');

(async()=>{
  const errors=[], console=new VirtualConsole();
  console.on('jsdomError',e=>errors.push(e.message));
  const w=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:console}).window;
  const d=w.document;
  w.structuredClone=structuredClone;w.ExcelJS=Excel;w.scrollTo=()=>{};
  for(const f of ['excel-fonts.js','translations-en.js','translations-zh.js','pre-drive-checklist.js','i18n.js','data.js','durability-planner.js','legacy-planner.js','route-map.js','review-contract.js','workbook-metadata.js','report-model.js','app.js','dropdowns.js','polish.js','day-workflow.js','case-progress.js','day-scores.js']) w.eval(fs.readFileSync(f,'utf8'));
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
    assert(id('caseProgress').hidden);
    click('#caseProgress');
    assert(!id('caseProgressDialog'));
    const row=app.progressSections().find(g=>g.tab==='drive').days.find(day=>day.day===1);
    assert.equal(row.report,state);
    assert.equal(row.check.answered,checks);
    assert.equal(row.check.total,d.querySelectorAll('[data-inspection]').length);
    assert.equal(writes,before);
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
  await save();assert(stored);assert.equal(id('bamco-live-state').textContent,'فرم روزانه ذخیره شد.');
  inspect('saved',1);
  const reminder=()=>form().querySelector('.daily-remaining');
  assert.match(reminder().textContent,/ساعت پایان پیمایش/);
  assert.doesNotMatch(reminder().textContent,/ساعت شروع پیمایش/);
  assert.equal(stored.missions['drive:1'].preDrive.reviewed['engine-oil-level'],true);
  assert.equal(stored.mileage.drive[1],undefined);assert.equal(stored.missions['drive:1'].dailyInfoSavedAt,undefined);
  app.open(stored,()=>{},false);enter();assert(find('[data-inspection="engine-oil-level"]').checked);
  assert.match(reminder().textContent,/نام و نام خانوادگی راننده/);
  for(const lang of ['en','zh']){
    w.BAMCO_I18N.setLanguage(lang);await tick();
    assert(!reminder().hidden);assert.doesNotMatch(reminder().textContent,/[آ-ی]/);
  }
  w.BAMCO_I18N.setLanguage('fa');await tick();
  assert.match(reminder().textContent,/ساعت پایان پیمایش/);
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
  const incomplete=(await exportBook()).book.worksheets[0];
  const draftFields=Object.fromEntries(incomplete.getRows(3,incomplete.rowCount-2).map(r=>[r.getCell(3).value,r.getCell(4).text]));
  assert.equal(draftFields['تاریخ شمسی'],'');
  assert.equal(draftFields['سوخت‌گیری ثبت شده'],'نامشخص');
  assert.equal(draftFields['کیلومتر طی‌شده'],'');
  form().elements.driver.value='Driver A';km('endKm','۱۳۰٫۵');form().elements.endTime.value='۱۰:۰۰';
  form().elements.temperature.value='0';form().elements.weather.value='آفتابی';form().elements.date.value='۱۴۰۵/۰۸/۲۳';
  const {book,name}=await exportBook();assert.equal(name,'Case A-driveability-day-1-daily-form.xlsx');
  const [report,list]=book.worksheets;assert.equal(report.name,'فرم روزانه');assert.equal(list.name,'چک‌لیست پیش از پیمایش');
  assert.equal(report.getCell('A1').text,'Case A | قابلیت رانندگی | روز 1 | ۱۴۰۵/۰۸/۲۳');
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
      assert.equal(row.getCell(2).text,group.title);
      assert.equal(row.getCell(3).text,item.title);
    }
  }
  assert.equal(list.rowCount,73);assert.equal(list.getCell('E3').value,'<با توضیح>');
  assert.match(list.getCell('D3').value,/✓/);assert.match(list.getCell('D4').value,/×/);
  assert.notEqual(list.getCell('A3').fill.fgColor.argb,list.getCell('A13').fill.fgColor.argb);
  const values=Object.fromEntries(report.getRows(3,report.rowCount-2).map(r=>[r.getCell(3).value,r.getCell(4).value]));
  assert.equal(values['سوخت‌گیری ثبت شده'],'خیر');
  assert.equal(values['کیلومتر شروع پیمایش'],120.5);assert.equal(values['کیلومتر پایان پیمایش'],130.5);
  const currentForm=app.currentDayForm;
  const initial=currentForm();
  for(const language of ['en','zh']){
    const zh=language==='zh';
    const source={...initial,values:{...initial.values,driver:'راننده نمونه',passengers:['مسافر نمونه','Guest'],
      fuelType:'معمولی',fuelStation:'جایگاه نمونه',otherNotes:'متن تازه'}};
    const original=structuredClone(source);
    app.currentDayForm=()=>source;
    const reviewed={
      'راننده نمونه':zh?'测试驾驶员':'Test driver','مسافر نمونه':zh?'测试乘客':'Test passenger',
      'جایگاه نمونه':zh?'测试加油站':'Test station','<با توضیح>':zh?'检查备注':'Inspection note'
    };
    const calls=[];
    w.BAMCO_I18N.setLanguage(language);await tick();
    w.BAMCO_COMMENTS={
      reviewed:(value,locale)=>reviewed[value]||null,
      translate:async(value,locale)=>{calls.push(value);return zh?'新备注':'New note'}
    };
    const [day,check]=(await exportBook()).book.worksheets;
    for(const ws of [day,check]){
      assert(!ws.views[0].rightToLeft);
      ws.eachRow(row=>row.eachCell(cell=>assert.doesNotMatch(cell.text,/\p{Script=Arabic}/u)));
    }
    assert.equal(day.name,w.BAMCO_I18N.text('فرم روزانه',language));
    assert.equal(day.getCell('D3').text,'1405/08/23');
    assert.equal(day.getCell('D4').text,'08:30');
    assert.equal(day.getCell('D6').value,120.5);
    assert.equal(day.getCell('D9').text,reviewed[source.values.driver]);
    assert.equal(day.getCell('D10').text,reviewed[source.values.passengers[0]]+(zh?'、':', ')+'Guest');
    assert.equal(day.getCell('D15').text,reviewed[source.values.fuelStation]);
    assert.equal(day.lastRow.getCell(4).text,zh?'新备注':'New note');
    assert.equal(check.rowCount,73);
    assert.equal(check.getCell('E3').text,reviewed['<با توضیح>']);
    assert.deepEqual(calls,['متن تازه']);
    assert.deepEqual(structuredClone(source),original);
    delete w.BAMCO_COMMENTS;
  }
  app.currentDayForm=currentForm;
  w.BAMCO_I18N.setLanguage('fa');await tick();
  assert(!Object.hasOwn(values,'توضیحات کلی چک‌لیست'));assert.equal(values['کیلومتر طی‌شده'],10);assert.equal(values['دمای هوا (درجه سانتی‌گراد)'],0);
  confirmed=false;await save();assert.match(id('bamco-live-state').textContent,/تأیید نشد/);
  confirmed=true;await save();assert.equal(stored.missions['drive:1'].dailyFormDraft,undefined);assert.equal(stored.mileage.drive[1],10);assert.equal(stored.missions['drive:1'].driver,'Driver A');
  inspect('complete',1);
  assert(reminder().hidden);
  click('[data-inspection="engine-oil-level"]');find('[data-inspection-comment="engine"]').value='';await save();
  assert.equal(stored.missions['drive:1'].preDrive.reviewed['engine-oil-level'],undefined);
  assert.equal(stored.missions['drive:1'].preDrive.comments.engine,undefined);
  app.open(stored,()=>{},false);enter('drive',2);assert.equal(form().elements.preDriveNote,undefined);assert.equal(d.querySelectorAll('[data-inspection]:checked').length,0);
  app.open(stored,()=>{},true);enter('durability');assert(controls.hidden);assert(find('[data-inspection]').disabled);assert(!id('dayFormExcel').hidden);
  assert.equal((await exportBook()).name,'Case A-durability-day-1-daily-form.xlsx');
  click('#assessmentTabActions button');assert(id('dayFormExcel').hidden);assert(controls.hidden);
  // An unrelated missing driver or date must not obscure a confirmed fuel status.
  const fuelCase={setupComplete:true,missions:{
    'readingPolicy:general':{caseId:'test',driveFuelStatus:'binary'},
    'drive:1':{dailyFormDraft:{startKm:100,endKm:130,refueled:false}},
    'drive:2':{dailyFormDraft:{startKm:130,endKm:160,refueled:true}}
  }};
  app.open(fuelCase,()=>{},false);enter();
  const fuelBadge=()=>find('summary [data-fuel-answer]').textContent;
  const fuelCell=async()=>{
    const sheet=(await exportBook()).book.worksheets[0];
    return sheet.getRows(3,sheet.rowCount-2).find(r=>r.getCell(3).value==='سوخت‌گیری ثبت شده').getCell(4).text;
  };
  assert.equal(fuelBadge(),'خیر');assert.equal(await fuelCell(),'خیر');
  km('fuelLiters','۲۵');assert.equal(fuelBadge(),'بله');assert.equal(await fuelCell(),'بله');
  w.BAMCO_I18N.setLanguage('zh');assert.equal(fuelBadge(),'是');
  km('fuelLiters','');assert.equal(fuelBadge(),'否');
  w.BAMCO_I18N.setLanguage('en');assert.equal(fuelBadge(),'No');
  w.BAMCO_I18N.setLanguage('fa');assert.equal(fuelBadge(),'خیر');
  app.open(fuelCase,()=>{},true);enter('drive',2);
  assert.equal(fuelBadge(),'بله');assert.equal(await fuelCell(),'بله');
  app.open(fuelCase,()=>{},true);enter('durability');
  assert(!form().querySelector('[data-fuel-answer]'));
  const source={startKm:100,endKm:130,fuelLiters:25};
  const demo={...stored.missions['drive:1'],...source,distanceKm:30,simulatedReadings:{...source},
    date:'1405/08/23',startTime:'08:30',driver:'Driver A5',passengers:['نفر ٢'],otherNotes:'A5، 7.8 لیتر',
    fuelType:'یورو 4',fuelStation:'جایگاه 9',fuelOdometer:124.5,preDrive:{comments:{engine:'موتور X8 نسخه 2.0'}}};
  app.open({setupComplete:true,missions:{'drive:1':demo}},()=>{},false);enter();await tick();
  const fields=form().elements;
  assert.equal(fields.driver.value,'Driver A۵');assert.equal(fields.passenger1.value,'نفر ۲');
  assert.equal(fields.otherNotes.value,'A۵، ۷٫۸ لیتر');assert.equal(engineComment().value,'موتور X۸ نسخه ۲٫۰');
  assert.equal(fields.fuelType.value,'یورو ۴');assert.equal(fields.fuelStation.value,'جایگاه ۹');assert.equal(fields.fuelOdometer.value,'۱۲۴٫۵');
  assert.equal(fields.fuelLiters.value,'۲۵');assert.equal(fields.startTime.value,'۰۸:۳۰');
  const fourWD=find('[data-inspection$="-4wd"]').closest('label');
  assert.match(fourWD.textContent,/۲H\/۴H\/۴L/);
  function checkReadingDisplay(){
    assert(!form().querySelector('.simulated-reading,[data-reading-hint]'));
    assert.doesNotMatch(form().textContent,/نمایشی|شبیه‌سازی|Simulated reading|模拟读数/);
    for(const name of ['startKm','endKm','distanceKm','fuelLiters','fuelOdometer']){
      const field=form().elements[name];
      assert.equal(field.title,'');assert(!field.hasAttribute('aria-description'));
    }
  }
  checkReadingDisplay();
  assert.deepEqual({...app.currentDayForm().simulated},{startKm:true,endKm:true,distanceKm:true,fuelLiters:true});
  w.BAMCO_I18N.setLanguage('en');await tick();checkReadingDisplay();
  assert.match(fourWD.textContent,/Check 2H\/4H\/4L/);
  assert.equal(fields.driver.value,demo.driver);assert.equal(fields.otherNotes.value,demo.otherNotes);
  assert.equal(fields.fuelOdometer.value,'124.5');
  w.BAMCO_I18N.setLanguage('fa');await tick();
  assert.equal(fields.driver.value,'Driver A۵');assert.equal(fields.otherNotes.value,'A۵، ۷٫۸ لیتر');
  await save();
  const savedDemo=stored.missions['drive:1'];
  for(const name of ['date','startTime','startKm','endKm','distanceKm','driver','passengers','fuelType','fuelStation','fuelOdometer','fuelLiters','otherNotes','simulatedReadings'])assert.deepEqual(savedDemo[name],demo[name],name);
  assert.deepEqual(savedDemo.preDrive.comments,demo.preDrive.comments);
  assert.equal(km('fuelLiters','٢٥٫٠٠'),'۲۵٫۰۰');checkReadingDisplay();
  const demoWorkbook=(await exportBook()).book;
  for(const ws of demoWorkbook.worksheets)ws.eachRow(row=>row.eachCell(cell=>assert.equal(cell.note,undefined)));
  const demoSheet=demoWorkbook.worksheets[0];
  const cells=Object.fromEntries(demoSheet.getRows(3,demoSheet.rowCount-2).map(r=>[r.getCell(3).value,r.getCell(4)]));
  assert.doesNotMatch(Object.keys(cells).join('\n'),/نمایشی|شبیه‌سازی/);
  for(const [name,value] of [['کیلومتر شروع پیمایش',100],['کیلومتر پایان پیمایش',130],['کیلومتر طی‌شده',30],['لیتر بنزین زده‌شده',25]]){
    assert.equal(cells[name].value,value);
    assert.doesNotMatch(cells[name].numFmt||'',/نمایشی|شبیه‌سازی/);
  }
  assert.match(cells['سایر توضیحات'].text,/A5/);
  assert.match(demoWorkbook.worksheets[1].getCell('E3').text,/X8/);
  const beforeInvalid=writes;
  for(const [name,value] of [['fuelLiters','7.891'],['fuelLiters','-1'],['fuelLiters','۱۲a'],['fuelOdometer','۱۳٫۲۵'],['fuelOdometer','-۵']]){
    km(name,value);await save();assert(fields[name].validity.customError);assert.equal(writes,beforeInvalid);
    km(name,'');
  }
  assert.equal(km('fuelLiters','٧,٢٩'),'۷٫۲۹');
  assert.equal(km('fuelOdometer','124.5'),'۱۲۴٫۵');
  fields.otherNotes.value='A۵ مدل 2026، ۷٫۸ لیتر';
  fields.otherNotes.setSelectionRange(11,11);
  fields.otherNotes.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.equal(fields.otherNotes.value,'A۵ مدل ۲۰۲۶، ۷٫۸ لیتر');assert.equal(fields.otherNotes.selectionStart,11);
  assert.equal(app.currentDayForm().values.otherNotes,'A5 مدل 2026، 7.8 لیتر');
  click('[data-add-passenger]');assert.equal(km('passenger2','Unit ٤2'),'Unit ۴۲');
  fields.driver.value='';await save();
  const partial=stored.missions['drive:1'].dailyFormDraft;
  assert.equal(partial.fuelLiters,7.29);assert.equal(partial.fuelOdometer,124.5);assert.equal(partial.passengers[1],'Unit ٤2');
  assert.equal(stored.missions['drive:1'].fuelLiters,25);
  km('startKm','105');km('fuelLiters','');form().elements.driver.value='';
  checkReadingDisplay();
  assert.deepEqual({...app.currentDayForm().simulated},{startKm:false,endKm:true,distanceKm:true,fuelLiters:false});
  await save();
  const draft=stored.missions['drive:1'];
  assert.equal(draft.dailyFormDraft.startKm,105);assert.equal(draft.dailyFormDraft.fuelLiters,'');
  assert.deepEqual(draft.simulatedReadings,source);assert.equal(draft.startKm,100);assert.equal(draft.fuelLiters,25);
  app.open(stored,()=>{},false);enter();
  checkReadingDisplay();
  assert.deepEqual({...app.currentDayForm().simulated},{startKm:false,endKm:true,distanceKm:true,fuelLiters:false});
  form().elements.driver.value='Driver B';await save();
  assert.deepEqual(stored.missions['drive:1'].simulatedReadings,{endKm:130});
  km('startKm','100');km('fuelLiters','25');km('endKm','150');
  checkReadingDisplay();
  km('fuelLiters','0.29');
  await save();assert(!Object.hasOwn(stored.missions['drive:1'],'simulatedReadings'));
  assert.equal(stored.missions['drive:1'].fuelLiters,0.29);
  const tracked=structuredClone(stored);
  tracked.missions['readingPolicy:general']={caseId:'test',driveEdits:'databaseOnly'};
  app.open(tracked,()=>{},false);enter();
  km('endKm','160');km('fuelLiters','31.25');form().elements.driver.value='';await save();
  const markers={endKm:160,fuelLiters:31.25};
  assert.deepEqual(stored.missions['drive:1'].dailyFormDraft.simulatedReadings,markers);
  assert(!stored.missions['drive:1'].simulatedReadings);
  app.open(stored,()=>{},false);enter();checkReadingDisplay();
  form().elements.driver.value='Driver B';await save();
  assert.deepEqual(stored.missions['drive:1'].simulatedReadings,markers);
  km('startKm','101');await save();
  assert.deepEqual(stored.missions['drive:1'].simulatedReadings,{...markers,startKm:101});
  const items=app.eligibleTests('drive').filter(t=>t.days.includes(1));
  assert(items.length);
  const records=Object.fromEntries(items.map(t=>['drive:1:'+t.id,{score:'۸'}]));
  app.open({setupComplete:true,records,missions:{'drive:1':demo}},()=>{},true);
  click('[data-open="drive"]');click('[data-day="1"]');click('[data-daysection="scores"]');await tick();
  assert(!find('.bamco-day-final').querySelector('.simulated-reading,strong[aria-description],strong[title]'));
  const summary=()=>find('.bamco-summary-grid').textContent;
  assert.match(summary(),/Driver A۵/);assert.match(summary(),/A۵، ۷٫۸ لیتر/);assert.doesNotMatch(summary(),/[0-9٠-٩]/);
  w.BAMCO_I18N.setLanguage('en');await tick();assert.match(summary(),/Driver A5/);
  w.BAMCO_I18N.setLanguage('fa');await tick();assert.doesNotMatch(summary(),/[0-9٠-٩]/);
  const reviewed=Object.fromEntries(w.BAMCO_PRE_DRIVE.flatMap(g=>g.items.map(i=>[i.key,true])));
  const data={setupComplete:true,records,missions:{
    'drive:1':{...demo,dailyInfoSavedAt:'saved',preDrive:{reviewed},customTests:[{id:'custom',score:4}]},
    'drive:2':{dailyInfo:demo,dailyInfoSavedAt:'earlier',dailyFormDraft:{endTime:''}},
    'drive:3':{dailyInfo:demo,dailyFormDraft:{temperature:0}}
  }};
  app.open(data,()=>{},true,()=>true,'drive');
  click('#caseProgress');
  const first=find('article[data-day-progress="1"]');
  assert.equal(first.dataset.done,'true');
  const second=find('article[data-day-progress="2"]');
  assert.equal(second.dataset.done,'false');
  assert.equal(second.querySelector('.cp-badge').textContent,'ذخیره شده');
  assert.match(second.querySelector('.cp-report').textContent,/۱ مورد باقی مانده/);
  assert.equal(find('article[data-day-progress="3"] .cp-badge').dataset.state,'complete');
  assert.equal(find('article[data-day-progress="4"] .cp-badge').dataset.state,'empty');
  assert.equal(first.querySelector('[data-cp-open="scores"] progress').value,items.length+1);
  assert.equal(first.querySelector('[data-cp-open="check"] progress').value,71);
  assert.equal(first.querySelectorAll('button[data-cp-open]').length,4);
  click('#cpRemaining');assert(first.hidden);assert(!find('article[data-day-progress="2"]').hidden);
  assert(find('#caseToolPage > section#caseProgressDialog'));click('#backModulesBtn');
  delete data.records['drive:1:'+items[0].id];
  app.open(data,()=>{},true,()=>true,'drive');
  click('#caseProgress');assert.equal(find('article[data-day-progress="1"] [data-cp-open="scores"] progress').value,items.length);
  let scrolled;
  w.HTMLElement.prototype.scrollIntoView=function(){scrolled=this};
  click('[data-day-progress="2"] [data-cp-open="check"]');
  assert.equal(app.dayContext().key,'drive:2');assert.equal(app.dayContext().section,'form');
  assert.equal(form().elements.startTime.value,'۰۸:۳۰');
  assert.equal(form().elements.endTime.value,'');
  assert.match(reminder().textContent,/ساعت پایان پیمایش/);
  assert.equal(scrolled,find('#bamco-day-form #preDriveTitle'));
  for(const [action,section] of [['day','menu'],['report','form'],['scores','scores']]){
   app.open(data,()=>{},true,()=>true,'drive');click('#caseProgress');
   click('[data-day-progress="1"] [data-cp-open="'+action+'"]');
   assert.equal(app.dayContext().key,'drive:1');assert.equal(app.dayContext().section,section);
  }
  app.open(data,()=>{},true,k=>k==='results','drive');click('#caseProgress');
  assert(find('[data-cp-open="day"]').disabled);
  assert.equal(app.openProgressTarget('drive','report',1),false);
  assert.equal(d.body.dataset.view,'caseProgress');
  app.home();assert(!id('caseProgressDialog'));
  assert.deepEqual(errors,[]);w.close();
  process.stdout.write('PASS daily form: 71 items, draft/full saves, comments, Persian display, fuel precision, simulation flags, reopen, read-only, isolation, toolbar and styled Excel.\n');
})().catch(error=>{console.error(error);process.exit(1)});
