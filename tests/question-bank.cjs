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
  let download;
  w.BAMCO_QUESTION_EXPORT = {download:async (tests, options)=>{ download = {tests, options}; }};
  const host = d.createElement('section'); d.body.append(host);
  bank.mount(host, {home() {}});
  await until(() => host.querySelector('.qb-question'));
  assert.equal(host.querySelectorAll('.qb-question').length, 12);
  assert.equal(host.querySelectorAll('select').length, host.querySelectorAll('.vehicle-dropdown-trigger').length);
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
  for (const card of host.querySelectorAll('.qb-question')) {
    const {id,sourceId} = w.BAMCO_DATA.tests.find(test=>test.id===card.dataset.question);
    assert(!card.textContent.includes(id) && !card.textContent.includes(sourceId),'Keep internal codes off the card');
  }
  const [vehicles,conditions] = first.querySelectorAll('.qb-specs');
  assert.equal(vehicles.querySelectorAll('dt').length,5);
  assert.equal(conditions.querySelectorAll('dt').length,4);
  assert.equal(vehicles.querySelector('.qb-condition-body dt').textContent,'نوع بدنه');
  assert.equal(vehicles.querySelectorAll('.qb-condition-body bdi svg[aria-hidden="true"]').length,original.vehicle.body.length);
  assert.equal(conditions.querySelector('.qb-condition-days dd').textContent,'تعیین‌نشده');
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
  assert.equal(download.options.driveDays.length,w.BAMCO_DATA.driveDays.length);
  assert.deepEqual([...download.tests[0].loadConditions],[...bank.loads(original)]);
  assert(download.tests.every(row=>row.approved===false));
  const filters = {
    category:original.cat,sub:original.sub,placement:'durability',review:'pending',state:'active',
    days:'__unspecified__',roads:'stationary',loads:bank.loads(original)[0],freq:original.freq,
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
  change('[name=name]', 'Discarded draft');
  host.querySelector('.qb-dialog [data-qb-action=cancel]').click();
  assert.equal(writes, 0);
  assert.equal(w.BAMCO_DATA.tests[0].name, original.name);
  firstEdit();
  change('[name=name]', 'Updated fixture question');
  change('[name=scope][value=drive]', true);
  const submit = () => host.querySelector('.qb-dialog form').dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  submit(); assert.equal(writes, 0); assert.match(host.querySelector('.qb-error').textContent, /روز/);
  change('[name=days][value="3"]', true);
  change('[name=days][value="26"]', true);
  change('[name=loadConditions][value="وزن خالص خودرو"]', false);
  change('[name=loadConditions][value="بار کامل"]', true);
  offline = true; submit(); await until(() => !host.querySelector('[type=submit]').disabled);
  assert.match(host.querySelector('.qb-error').textContent, /انجام نشد/);
  assert.equal(w.BAMCO_DATA.tests[0].name, original.name);
  offline = false; submit(); await until(() => !host.querySelector('.qb-dialog'));
  let edited = w.BAMCO_DATA.tests[0];
  assert.equal(edited.id, original.id); assert.equal(edited.sourceId, original.sourceId);
  assert.equal(edited.name, 'Updated fixture question');
  assert.deepEqual([...edited.days], [3,26]); assert.deepEqual([...bank.loads(edited)], ['بار کامل']);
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
  change('[data-filter=days]','26');
  assert(host.querySelector('[data-question="'+original.id+'"] .qb-day-list'));
  change('[data-filter=query]','Edited procedure');
  assert.equal(host.querySelectorAll('.qb-question').length,1);

  bank.mount(host,{home(){},driveDays:w.BAMCO_DATA.driveDays.slice(0,5)});
  await until(()=>host.querySelector('.qb-question'));
  firstEdit();
  assert.deepEqual([...host.querySelectorAll('.qb-days input')].map(input=>Number(input.value)),[1,2,3,4,5]);
  assert(host.querySelector('.qb-days input[value="3"]').checked);
  assert(!host.querySelector('.qb-days input[value="26"]'),'Out-of-plan historical days are not offered for selection');
  host.querySelector('[data-qb-action=everyDay]').click();
  assert.equal(host.querySelectorAll('.qb-days input:checked').length,5);
  host.querySelector('.qb-dialog [data-qb-action=cancel]').click();
  assert.deepEqual([...w.BAMCO_DATA.tests[0].days],[3,26],'Opening or cancelling must not rewrite saved assignments');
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
  change('[name=scope][value=drive]', true); change('[name=days][value="7"]', true);
  change('[name=roads][value=rural]', true); change('[name=loadConditions][value="نیمه بار"]', true);
  submit(); await until(() => !host.querySelector('.qb-dialog'));
  const added = w.BAMCO_DATA.tests.find(test => test.name === 'New fixture test');
  assert.equal(added.approved,false);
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
  assert(app.currentTests().some(test => test.id === added.id));
  assert.equal(app.currentTests().filter(test => test.id === original.id).length,0);
  w.BAMCO_DATA.tests.find(test => test.id === added.id).active = false;
  assert(!app.eligibleTests('drive').some(test => test.id === added.id));
  app.open(snapshot, () => {}, true);
  assert(app.eligibleTests('drive').some(test => test.id === added.id));
  assert.equal(app.snapshot().records['drive:1:' + original.id].score,8);
  dom.window.close();
  console.log('PASS question bank: complete cards, field filters, all matching rows exported, review and edit conflicts, persisted approvals, activation, retries, permissions, assigned days and preserved scores.');
})().catch(error => {console.error(error); process.exit(1)});
