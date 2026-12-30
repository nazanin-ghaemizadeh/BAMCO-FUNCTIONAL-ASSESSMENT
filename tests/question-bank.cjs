const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
async function until(condition) {
  for (let attempt = 0; attempt < 100; attempt++) { if (condition()) return; await tick(); }
  assert.fail('Question bank operation timed out');
}

(async () => {
  const dom = new JSDOM(fs.readFileSync('case.html','utf8'), {
    url: 'https://example.test/case.html?id=fixture', runScripts: 'outside-only', virtualConsole: new VirtualConsole()
  });
  const w = dom.window, d = w.document;
  w.structuredClone = structuredClone;
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLDialogElement.prototype.showModal = function() { this.open = true; };
  w.HTMLDialogElement.prototype.close = function() { this.open = false; this.dispatchEvent(new w.Event('close')); };
  const rows = new Map();
  let offline = false, writes = 0, editable = true;
  w.BAMCO_PORTAL = {can: () => editable, async rpc(name, {operation, args}) {
    assert.equal(name, 'bamco_question_bank');
    if (offline) return {data: null, error: {status: 503}};
    if (operation === 'list') return {data: structuredClone([...rows.values()]), error: null};
    writes++;
    const previous = rows.get(args.id);
    if ((previous?.revision || 0) !== args.revision) return {data: {conflict: true}, error: null};
    const row = {id: args.id, definition: structuredClone(args.definition), revision: args.revision + 1};
    rows.set(args.id, row);
    return {data: structuredClone(row), error: null};
  }};
  for (const file of ['data.js','workbook-metadata.js','dropdowns.js','question-bank.js']) w.eval(fs.readFileSync(file,'utf8'));
  const bank = w.BAMCO_QUESTION_BANK, original = structuredClone(w.BAMCO_DATA.tests[0]);
  assert.equal(bank.frequency(original,4),'۴ مرتبه در ۲۵٪، ۵۰٪، ۷۵٪ و ۱۰۰٪ پیمایش برنامه‌ریزی‌شده مسیر منتخب، حین توقف');
  const moving = {...original, freq:'', stationary:false, routeIds:['urban']};
  assert.match(bank.frequency(moving,3),/^۳ مرتبه در ۳۳٫۳۳٪، ۶۶٫۶۷٪ و ۱۰۰٪ .*حین حرکت$/);
  assert.match(bank.frequency(moving,1,'en'),/^1 time at 100% .*while moving$/);
  assert.match(bank.frequency({...original,freq:''},5,'zh'),/^共5次，.*20%、40%、60%、80%和100%处停车时进行$/);
  assert.doesNotMatch(bank.frequency({...moving,stationary:true},2),/حین/);
  assert.equal(bank.frequency({...original,scope:['supplementary']},5),'');
  assert.equal(bank.frequency(original,100).match(/٪/g).length,100);
  // The pending question is a real bank card, even before the bank is mounted.
  const proposal = {...original, id:undefined, approved:true, name:'آزمون جدید <iframe>', routeIds:['urban','mountain'],
    stationary:false, days:[], loadConditions:['بار کامل'], profile:'مسیر آزمون', measure:'سنجش <script>'};
  const before = structuredClone(proposal), beforeCount = w.BAMCO_DATA.tests.length;
  const preview=bank.preview(proposal,{phaseCount:3});
  assert(preview.matches('.qb-bank.qb-preview'));
  assert.equal(preview.dir,'rtl');
  assert(!preview.querySelector('button,input,textarea,details,script,iframe,[hidden],[data-question]'));
  assert.equal(preview.querySelector('h2').textContent,proposal.name);
  assert.equal(preview.querySelector('.qb-proposed').textContent,'سؤال جدید');
  assert.equal(preview.querySelector('.qb-review').dataset.review,'pending');
  assert.equal(preview.querySelector('.qb-chip-alignment').textContent,'فقط با تخصیص به پرونده');
  assert.equal(preview.querySelector('.qb-chip-drive').textContent,'قابلیت رانندگی');
  assert.equal(preview.querySelectorAll('.qb-chip').length,2);
  assert.deepEqual([...preview.querySelectorAll('.qb-taxonomy span')].map(e=>e.textContent),[proposal.cat,proposal.sub]);
  assert.equal(preview.querySelector('.qb-profile p').textContent,proposal.profile);
  assert.equal(preview.querySelector('.qb-measure p').textContent,proposal.measure);
  const road = preview.querySelector('.qb-condition-roads dd');
  assert.equal(road.textContent,'شهریکوهستانی');
  assert.equal(preview.querySelector('.qb-condition-loads dd').textContent,'بار کامل');
  assert.equal(preview.querySelector('.qb-condition-freq dd').textContent,bank.frequency(moving,3));
  const parked = {...proposal, alignmentOnly:true, scope:['drive'], stationary:true, freq:'حین حرکت'};
  assert.equal(bank.frequency(parked,5),bank.frequency(original,5),'Use the current setting and edited mode, not a stale frequency');
  const stationaryPreview = bank.preview(parked,{language:'en',phaseCount:2});
  assert.match(stationaryPreview.querySelector('.qb-condition-freq dd').textContent,/^2 times at 50% and 100% .*while stationary$/);
  assert(!stationaryPreview.querySelector('.qb-chip-durability'),'Frequency does not schedule another assessment');
  const previewDays = () => preview.querySelector('.qb-condition-days dd');
  assert.equal(previewDays().textContent,'انتخاب نشده');
  preview.updateDays(new Set([15,4]));
  assert.deepEqual([...previewDays().querySelectorAll('bdi')].map(n=>n.textContent),['۴','۱۵']);
  assert.equal(preview.querySelector('.qb-condition-roads dd'),road);
  preview.updateDays([]); assert.equal(previewDays().textContent,'انتخاب نشده');
  assert.deepEqual(proposal,before);
  assert.equal(w.BAMCO_DATA.tests.length,beforeCount);
  assert.equal(writes,0);
  const english=bank.preview({...proposal,days:[4]},{language:'en'});
  assert.equal(english.dir,'ltr');
  assert.equal(english.querySelector('.qb-proposed').textContent,'New question');
  assert.equal(english.querySelector('.qb-condition-days dd').textContent,'4');
  let download;
  w.BAMCO_QUESTION_EXPORT = {download:async (tests, options)=>{ download = {tests, options}; }};
  const host = d.createElement('section'); d.body.append(host);
  bank.mount(host, {home() {},phaseCount:5});
  await until(() => host.querySelector('.qb-question'));
  assert.equal(host.querySelectorAll('.qb-question').length, 12);
  assert.equal(host.querySelectorAll('select').length, host.querySelectorAll('.vehicle-dropdown-trigger').length);
  const checkCaptions = root => {
    for (const select of root.querySelectorAll('select')) {
      const label = select.closest('label'), trigger = select.nextElementSibling;
      assert.equal(label.control, trigger, 'Bank captions must never activate the hidden native picker');
      assert.equal(trigger.getAttribute('aria-label'), label.firstChild.textContent.trim());
    }
  };
  checkCaptions(host);
  assert(!host.querySelector('[data-filter=days],.qb-condition-days'));
  const placement = host.querySelector('select[data-filter=placement]'), placementTrigger = placement.nextElementSibling;
  let nativeClicks = 0;
  placement.addEventListener('click', () => nativeClicks++);
  placement.closest('label').click();
  assert.equal(nativeClicks, 0);
  assert.equal(placementTrigger.getAttribute('aria-expanded'), 'true');
  assert.equal(host.querySelectorAll('.vehicle-dropdown-list:not([hidden])').length, 1);
  placementTrigger.nextElementSibling.querySelector('[data-value="drive"]').click();
  assert.equal(placement.value, 'drive');
  assert.equal(placementTrigger.getAttribute('aria-expanded'), 'false');
  await host.querySelector('[data-qb-action=export]').onclick();
  const automatic = w.BAMCO_DATA.tests.filter(test=>test.scope.includes('drive') || test.scope.includes('durability'));
  assert.deepEqual(Array.from(download.tests,t=>t.id),Array.from(automatic,t=>t.id));
  assert.equal(download.tests[0].id,original.id);
  assert(!original.scope.includes('drive'),'Exercise automatic inclusion of existing durability questions');
  host.querySelector('[data-qb-action=clearFilters]').click();
  checkCaptions(host);
  const change = (selector, value) => {
    const control = host.querySelector(selector); assert(control, selector);
    if(control.type === 'checkbox') control.checked = value;
    else control.value = value;
    control.dispatchEvent(new w.Event(control.type === 'search' ? 'input' : 'change', {bubbles: true}));
  };
  const firstEdit = () => host.querySelector('.qb-question .qb-actions button').click();
  const firstReview = () => host.querySelector('.qb-question button.qb-review');
  const excel = () => host.querySelector('[data-qb-action=export]');
  const reset = () => host.querySelector('[data-qb-action=clearFilters]').click();
  const first = host.querySelector('.qb-question');
  assert(!first.querySelector('details'));
  for(const name of ['body','gear','cls','power','vehicleDrive']){
    const selector='.qb-condition-'+name;
    assert.equal(preview.querySelector(selector).outerHTML,first.querySelector(selector).outerHTML);
  }
  assert.equal(preview.querySelector('.qb-question').style.getPropertyValue('--qb-accent'),first.style.getPropertyValue('--qb-accent'));
  for (const card of host.querySelectorAll('.qb-question')) {
    const {id,sourceId} = w.BAMCO_DATA.tests.find(test=>test.id===card.dataset.question);
    assert(!card.textContent.includes(id) && !card.textContent.includes(sourceId),'Keep internal codes off the card');
  }
  const [vehicles,conditions] = first.querySelectorAll('.qb-specs');
  assert.equal(vehicles.querySelectorAll('dt').length,5);
  assert.equal(conditions.querySelectorAll('dt').length,3);
  assert.equal(vehicles.querySelector('.qb-condition-body dt').textContent,'نوع بدنه');
  assert.equal(vehicles.querySelectorAll('.qb-condition-body bdi svg[aria-hidden="true"]').length,original.vehicle.body.length);
  assert(first.querySelector('.qb-chip-drive') && first.querySelector('.qb-chip-durability'));
  assert.equal(conditions.querySelector('.qb-condition-freq dd').textContent,bank.frequency(original,5));
  assert.match(conditions.querySelector('.qb-condition-freq dd').textContent,/^۵ مرتبه در ۲۰٪، ۴۰٪، ۶۰٪، ۸۰٪ و ۱۰۰٪ /);
  assert.equal(first.querySelector('.qb-profile p').textContent,original.profile);
  assert.equal(first.querySelector('.qb-measure p').textContent,original.measure);
  assert.match(first.querySelector('.qb-condition-body dd').textContent,/Pickup/);
  assert.equal(first.querySelector('.qb-condition-gear dd').textContent,'ManualAutomatic');
  assert(first.querySelector('.qb-condition-body dd').hasAttribute('data-no-translate'));
  assert.equal(host.querySelector('select[data-filter=gear] option[value=Manual]').textContent,'Manual');
  assert(host.querySelector('select[data-filter=gear]').closest('[data-no-translate]'));
  assert.equal(first.querySelector('.qb-condition-loads dd').textContent,bank.loads(original)[0]);
  assert.equal(firstReview().getAttribute('aria-pressed'),'false');
  for (const query of ['CR-0003','T1.1.2']) {
    change('[data-filter=query]',query);
    const match = host.querySelector('[data-question="CR-0003"]');
    assert(match && !match.textContent.includes(query),'Search by either hidden identifier');
  }
  reset();
  await excel().onclick();
  assert.equal(download.tests.length,w.BAMCO_DATA.tests.length,'All pages are exported');
  assert.equal(download.options.language,'fa');
  assert.equal(download.options.phaseCount,5);
  assert.equal(download.tests[0].freq,original.freq,'Displayed milestones do not overwrite raw question data');
  assert(!('driveDays' in download.options));
  assert.deepEqual([...download.tests[0].loadConditions],[...bank.loads(original)]);
  assert(download.tests.every(row=>row.approved===false));
  const filters = {
    category:original.cat,sub:original.sub,placement:'durability',review:'pending',state:'active',
    roads:'stationary',loads:bank.loads(original)[0],freq:'stopped',
    cls:'M1',body:'Pickup',power:'ICE',gear:'Manual',vehicleDrive:'FWD',query:original.sourceId
  };
  for (const [key,value] of Object.entries(filters)) {
    const selector = '[data-filter='+key+']';
    change(selector,value);
    assert.equal(host.querySelector(selector).value,value);
  }
  assert.equal(host.querySelector('.qb-question').dataset.question,original.id);
  await excel().onclick();
  assert(download.tests.length>0 && download.tests.length<12);
  assert.equal(download.tests[0].id,original.id);
  change('[data-filter=review]','approved');
  assert(!host.querySelector('.qb-question')); assert(excel().disabled);
  reset();
  assert.equal(host.querySelectorAll('.qb-question').length,12);
  change('[data-filter=query]','5 مرتبه در 20%');
  assert.equal(host.querySelector('.qb-question').dataset.question,original.id);
  change('[data-filter=query]','25%، 50%، 75% و 100%');
  assert.equal(host.querySelectorAll('.qb-question').length,0,'No obsolete quarter marks in search');
  reset();
  change('[data-filter=body]','Pickup');
  await excel().onclick();
  const pickup = w.BAMCO_DATA.tests.filter(test=>test.vehicle.body.includes('Pickup'));
  assert.equal(download.tests.length,pickup.length);
  assert(pickup.length > 12 && pickup.length < w.BAMCO_DATA.tests.length);
  assert(pickup.some(test=>test.vehicle.body.length===1) && pickup.some(test=>test.vehicle.body.length>1));
  assert.deepEqual(Array.from(download.tests,t=>t.id),Array.from(pickup,t=>t.id),'Include both specific and multi-body matches');
  change('[data-filter=body]','');
  change('[data-filter=loads]','__unspecified__');
  await excel().onclick();
  assert(download.tests.length > 0);
  assert.deepEqual(Array.from(download.tests,t=>t.id),
    Array.from(w.BAMCO_DATA.tests.filter(test=>!bank.loads(test).length),t=>t.id));
  reset();
  firstEdit();
  checkCaptions(host.querySelector('.qb-dialog'));
  assert.doesNotMatch(host.querySelector('.qb-dialog').textContent,/در مجموع چهار مرتبه/);
  change('[name=name]', 'Discarded draft');
  host.querySelector('.qb-dialog [data-qb-action=cancel]').click();
  assert.equal(writes, 0);
  assert.equal(w.BAMCO_DATA.tests[0].name, original.name);
  firstEdit();
  change('[name=name]', 'Updated fixture question');
  const checkAutomatic = () => {
    assert(!host.querySelector('.qb-dialog [name=days],.qb-days,[data-qb-action=everyDay],[data-qb-action=clearDays]'));
    assert(host.querySelector('.qb-dialog [name=scope][value=drive]:disabled:checked'));
    assert.match(host.querySelector('.qb-auto-schedule:not([hidden])').textContent,/خودکار/);
  };
  checkAutomatic();
  const submit = () => host.querySelector('.qb-dialog form').dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  change('[name=loadConditions][value="وزن خالص خودرو"]', false);
  change('[name=loadConditions][value="بار کامل"]', true);
  offline = true; submit(); await until(() => !host.querySelector('[type=submit]').disabled);
  assert.match(host.querySelector('.qb-error').textContent, /انجام نشد/);
  assert.equal(w.BAMCO_DATA.tests[0].name, original.name);
  offline = false; submit(); await until(() => !host.querySelector('.qb-dialog'));
  let edited = w.BAMCO_DATA.tests[0];
  assert.equal(edited.id, original.id); assert.equal(edited.sourceId, original.sourceId);
  assert.equal(edited.name, 'Updated fixture question');
  assert.equal(edited.freq,original.freq);
  assert.deepEqual([...edited.scope],original.scope); assert.deepEqual([...edited.days],original.days); assert.deepEqual([...bank.loads(edited)], ['بار کامل']);
  assert(bank.matches(edited, 'بار کامل', 'stationary'));
  assert(!bank.matches(edited, 'وزن خالص خودرو', 'stationary'));
  assert(!bank.matches(edited, 'بار کامل', 'rural'));
  await bank.load(); assert.equal(w.BAMCO_DATA.tests[0].name, edited.name);

  offline = true;
  firstReview().click();
  await until(()=>host.querySelector('.qb-inline-error').textContent);
  assert(!firstReview().disabled); assert.equal(firstReview().dataset.review,'pending');
  assert.equal(rows.get(original.id).definition.approved,false);
  offline = false;
  firstReview().click();
  await until(()=>firstReview().dataset.review==='approved');
  assert.equal(rows.get(original.id).definition.approved,true);
  const saved = w.BAMCO_DATA.tests[0];
  assert.deepEqual(structuredClone(saved),{...structuredClone(edited),approved:true});
  await bank.load();
  assert.equal(w.BAMCO_DATA.tests[0].approved,true);
  change('[data-filter=review]','approved');
  assert.equal(host.querySelectorAll('.qb-question').length,1);
  await excel().onclick();
  assert.equal(download.tests.length,1); assert.equal(download.tests[0].approved,true);
  firstReview().click();
  await until(()=>!host.querySelector('.qb-question'));
  assert.equal(rows.get(original.id).definition.approved,false);
  reset();
  rows.get(original.id).revision++;
  firstReview().click();
  await until(()=>host.querySelector('.qb-status').textContent.includes('نسخه تازه'));
  assert.equal(firstReview().dataset.review,'pending','A stale approval cannot overwrite a newer revision');
  firstReview().click();
  await until(()=>firstReview().dataset.review==='approved');
  firstEdit();
  assert(host.querySelector('.qb-review-reset'));
  change('[name=profile]','Edited procedure'); submit();
  await until(()=>!host.querySelector('.qb-dialog'));
  assert.equal(rows.get(original.id).definition.approved,false,'Edited content requires a new review');
  change('[data-filter=placement]','drive');
  assert(host.querySelector('[data-question="'+original.id+'"] .qb-chip-drive'));
  change('[data-filter=query]','Edited procedure');
  assert.equal(host.querySelectorAll('.qb-question').length,1);

  bank.mount(host,{home(){},driveDays:w.BAMCO_DATA.driveDays.slice(0,5)});
  await until(()=>host.querySelector('.qb-question'));
  assert.equal(host.querySelector('.qb-condition-freq dd').textContent, bank.frequency(original,4));
  const historical=structuredClone(w.BAMCO_DATA.tests.find(test=>test.id==='CR-0027'));
  assert(historical.days.includes(26));
  change('[data-filter=query]',historical.id);
  assert(!host.querySelector('.qb-condition-days'));
  firstEdit(); checkAutomatic();
  change('[name=profile]','Edited legacy question');
  submit(); await until(()=>!host.querySelector('.qb-dialog'));
  assert.deepEqual(rows.get(historical.id).definition.days,historical.days,'Do not prune legacy days to the current plan');
  assert.deepEqual(rows.get(historical.id).definition.scope,historical.scope);
  bank.mount(host,{home(){}});
  await until(()=>host.querySelector('.qb-question'));

  firstEdit();
  const remote = rows.get(original.id); remote.definition.name = 'Concurrent change'; remote.revision++;
  change('[name=name]', 'Stale change'); submit();
  await until(() => host.querySelector('.qb-error').textContent.includes('هم‌زمان'));
  assert.equal(rows.get(original.id).definition.name, 'Concurrent change');
  host.querySelector('.qb-dialog [data-qb-action=cancel]').click();
  host.querySelector('.qb-question .qb-actions button:last-child').click();
  await until(() => w.BAMCO_DATA.tests[0].active === false);
  change('[data-filter=state]', 'inactive'); assert.equal(host.querySelectorAll('.qb-question').length,1);
  assert.match(host.querySelector('.qb-badge').textContent, /غیرفعال/);
  host.querySelector('.qb-question .qb-actions button:last-child').click();
  await until(() => w.BAMCO_DATA.tests[0].active === true);
  change('[data-filter=state]', '');
  host.querySelector('.qb-header [data-qb-action=create]').click();
  change('[name=name]', 'New fixture test'); change('[name=sub]', '__new__');
  assert(!host.querySelector('[name=subCustom]').parentElement.hidden);
  change('[name=subCustom]', 'زیرشاخص آزمایشی');
  checkAutomatic();
  change('[name=roads][value=rural]', true); change('[name=loadConditions][value="نیمه بار"]', true);
  submit(); await until(() => !host.querySelector('.qb-dialog'));
  const added = w.BAMCO_DATA.tests.find(test => test.name === 'New fixture test');
  assert.equal(added.approved,false);
  assert.deepEqual([...added.days],[]);assert.deepEqual([...added.scope],['drive','durability']);
  assert(added && added.id.startsWith('QB-')); assert.equal(added.sub, 'زیرشاخص آزمایشی'); assert.equal(w.BAMCO_DATA.tests.length,1027);
  change('[data-filter=query]', added.name); assert.equal(host.querySelectorAll('.qb-question').length,1);
  editable = false; bank.mount(host, {home() {}});
  await until(() => host.querySelector('.qb-question'));
  assert(!host.querySelector('.qb-question .qb-actions')); assert(!host.querySelector('.qb-header [data-qb-action=create]'));
  assert(!firstReview()); assert(host.querySelector('.qb-question span.qb-review[data-review=pending]'));

  for (const file of ['durability-planner.js','legacy-planner.js','route-map.js','review-contract.js','report-charts.js','report-model.js','app.js']) w.eval(fs.readFileSync(file,'utf8'));
  const app = w.BAMCO_ASSESSMENT;
  const snapshot = {setupComplete: true, config: {}, records: {['drive:1:' + original.id]: {score:8}}};
  app.open(snapshot, () => {}, false);
  app.navigateModule('comprehensive'); d.querySelector('[data-open=comprehensive]').click();d.querySelector('[data-comprehensive-section=scores]').click();
  const filter = (id, value) => { const input = d.getElementById(id); input.value = value; input.dispatchEvent(new w.Event('change',{bubbles:true})); };
  filter('comprehensiveLoad','نیمه بار'); filter('comprehensiveRoad','rural');
  assert(d.getElementById('q-' + added.id));
  const visible = [...d.querySelectorAll('#questionsPanel .question')].map(node => node.id.slice(2));
  assert(visible.every(id => bank.matches(w.BAMCO_DATA.tests.find(test => test.id === id),'نیمه بار','rural')));
  assert.equal(app.snapshot().records['drive:1:' + original.id].score,8);
  app.navigateModule('drive'); d.querySelector('[data-open=drive]').click();
  d.querySelector('[data-day="7"]').click(); d.querySelector('[data-daysection=scores]').click();
  assert(app.currentTests().some(test => test.id === historical.id),'Existing day assignments still work on the legacy plan');
  assert(!app.currentTests().some(test => test.id === added.id),'Do not assign a fixed legacy day to a new question');
  assert.equal(app.currentTests().filter(test => test.id === original.id).length,0);
  w.BAMCO_DATA.tests.find(test => test.id === added.id).active = false;
  assert(!app.eligibleTests('drive').some(test => test.id === added.id));
  app.open(snapshot, () => {}, true);
  assert(app.eligibleTests('drive').some(test => test.id === added.id));
  assert.equal(app.snapshot().records['drive:1:' + original.id].score,8);
  // A saved edit invalidates only the translation of the changed field.
  const source = {...original, name:'آزمون نمونه', profile:'شرایط نمونه'};
  const revision = (rows.get(original.id)?.revision || 0) + 10;
  bank.mergeRow({id:original.id, definition:source, revision, translations:{
    name:{en:'Sample test',zh:'示例试验'}, profile:{en:'Sample conditions',zh:'示例条件'}
  }});
  assert.equal(bank.translation(source.name,'zh'),'示例试验');
  assert.equal(bank.translation(source.name,'en'),'Sample test');
  bank.mergeRow({id:original.id, definition:{...source,name:'نام جدید'}, revision:revision+1});
  assert.equal(bank.translation(source.name,'en'),undefined);
  assert.equal(bank.translation('نام جدید','zh'),undefined);
  assert.equal(bank.translation(source.profile,'zh'),'示例条件');
  dom.window.close();
  console.log('PASS question bank: complete cards, field filters, all matching rows exported, review and edit conflicts, persisted approvals, activation, retries, permissions, automatic drivability inclusion, proposal days and legacy scores.');
})().catch(error => {console.error(error); process.exit(1)});
