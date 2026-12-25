const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');

const errors = [], log = new VirtualConsole();
log.on('jsdomError', error => errors.push(error.message));
const w = new JSDOM(fs.readFileSync('case.html', 'utf8'), {
  url: 'https://example.test/case.html?id=fixture', runScripts: 'outside-only',
  pretendToBeVisual: true, virtualConsole: log
}).window;
const d = w.document;
w.structuredClone = structuredClone;
w.BAMCO_CASES = {current: () => ({id: 'fixture'})};
w.scrollTo = w.HTMLElement.prototype.scrollIntoView = () => {};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new w.Event('close'));
};
const load = file => w.eval(fs.readFileSync(file, 'utf8'));
for (const file of ['translations-en.js','translations-zh.js','planning-translations.js',
  'dashboard-translations.js','pre-drive-checklist.js','i18n.js','data.js','weighting-catalog.js']) load(file);

// Ten scores, three unanswered questions, and two exclusions. The active set spans two pages.
const scores = Array.from({length: 10}, (_, i) => i + 1);
const tests = w.BAMCO_DATA.tests = Array.from({length: 15}, (_, i) => ({
  id: 'TEST-' + (i + 1), name: 'Test ' + String.fromCharCode(65 + i),
  cat: i < 5 ? 'ترمز' : 'فرمان', sub: 'عملکرد', scope: ['comprehensive'],
  loadConditions: [i % 2 ? 'full' : 'empty'], routeIds: [i % 3 ? 'urban' : 'mountain']
}));
const key = n => 'comprehensive:general:' + tests[n - 1].id;
const photo = 'data:image/png;base64,AAAA';
const records = Object.fromEntries(scores.map(n => [key(n), {score: n}]));
records[key(4)].note = 'ترمز';
records[key(8)].photo = photo;
records[key(11)] = {note: 'بدون نمره'};
records[key(12)] = {photo};
records[key(14)] = {score: 4, note: 'حفظ شود'};
// The same question's score and exclusion in another module must not affect this list.
records['drive:1:TEST-11'] = {score: 10, photo};
const fixture = {setupComplete: true, records, missions: {
  'excluded:general': {[key(14)]: true, [key(15)]: true, 'drive:1:TEST-11': true}
}};
for (const file of ['durability-planner.js','legacy-planner.js','route-map.js','review-contract.js',
  'question-bank.js','app.js','dropdowns.js','question-review.js']) load(file);

const app = w.BAMCO_ASSESSMENT;
const find = selector => {
  assert.deepEqual(errors, []);
  const el = d.querySelector(selector);
  assert(el, selector);
  return el;
};
const click = selector => find(selector).click();
const change = (selector, value) => {
  const field = find(selector);
  field.value = value;
  assert.equal(field.value, value, selector + ' option ' + value);
  field.dispatchEvent(new w.Event(field.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true}));
};
const cards = (...ids) => assert.deepEqual(
  [...d.querySelectorAll('#questionsPanel .question')].map(el => el.id),
  ids.map(n => 'q-' + tests[n - 1].id)
);
const rows = (...ids) => assert.deepEqual(
  [...d.querySelectorAll('#frReview [data-fr-row] h3')].map(el => el.textContent),
  ids.map(n => tests[n - 1].name)
);
const status = value => click('[data-question-status="' + value + '"]');
const score = value => change('#comprehensiveScore', value);
const evidence = value => change('#comprehensiveEvidence', value);
const reviewScore = value => change('#frReview [data-fr-filter=score]', value);
const reset = () => click('[data-clear-question-filters]');
let writes = 0;
function open(locked = false) {
  w.history.replaceState(null, '', '/case.html?id=fixture');
  app.open(structuredClone(fixture), () => writes++, locked, () => true, 'comprehensive');
  enterScores();
}
function enterScores() {
  click('[data-open=comprehensive]');
  click('[data-comprehensive-section=scores]');
  assert(!d.querySelector('#finalReview'));
}
async function back(selector, hash) {
  click(selector);
  for (let i = 0; i < 50 && w.location.hash !== hash; ++i) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(w.location.hash, hash);
}
async function openReview() {
  await back('#assessmentTabActions .case-inner-back', '#types/comprehensive/start');
  await back('#backModulesBtn', '');
  click('#caseTools #caseReview');
  assert.equal(w.location.hash, '#review');
  find('#caseToolPage > section#frReview');
}
async function returnToScores() {
  await back('#backModulesBtn', '');
  enterScores();
}
function checkScores(select, expect) {
  for (const n of scores) { select(String(n)); expect(n); }
  select('weakness'); expect(1, 2, 3);
  select('review'); expect(4, 5, 6, 7);
  select('strength'); expect(8, 9, 10);
  select('');
}

async function checkLanguages() {
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const labels = {
    en: ['All scores', 'Weakness (1–3)', 'Needs improvement (4–7)', 'Strength (8–10)'],
    zh: ['全部评分', '弱项（1–3）', '需改进（4–7）', '优势（8–10）'],
    fa: ['همه نمره‌ها', 'نقطه ضعف (۱ تا ۳)', 'نیازمند بهبود (۴ تا ۷)', 'نقطه قوت (۸ تا ۱۰)']
  };
  score('4');
  for (const [locale, bands] of Object.entries(labels)) {
    const format = n => n.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US');
    const checkOptions = selector => assert.deepEqual(
      [...find(selector).options].map(option => option.textContent), [...bands, ...scores.map(format)]
    );
    w.BAMCO_I18N.setLanguage(locale);
    await tick();
    checkOptions('#comprehensiveScore');
    assert.equal(find('#comprehensiveScore + button span').textContent, format(4));
    assert.equal(find('[data-question-status=answered] b').textContent, format(1));
    assert.equal(find('[data-question-status=open] b').textContent, format(3));
    const scaleLabels = [...find('#questionsPanel .question .scores').querySelectorAll('small')].map(e=>e.textContent);
    const scoreStyle = find('#questionsPanel [data-score="4"]').style.cssText;
    await openReview();
    await tick();
    checkOptions('#frReview [data-fr-filter=score]');
    const scale = find('#frReview .question .scores');
    assert.deepEqual([...scale.querySelectorAll('strong')].map(e=>e.textContent),scores.map(format));
    assert.deepEqual([...scale.querySelectorAll('small')].map(e=>e.textContent),scaleLabels);
    assert.equal(scale.querySelector('.selected').dataset.frScore,'1');
    assert.equal(scale.querySelector('[data-fr-score="4"]').style.cssText, scoreStyle);
    assert(!scale.querySelector('[data-score]'),'Review controls must not also trigger the day score handler');
    assert(find('#frReview .fr-evidence[open] [data-fr-note]').value);
    assert(find('#frReview .question .test-conditions dd').textContent);
    reviewScore('strength'); rows(8, 9, 10);
    const title = () => find('#frReview [data-fr-filter=score] + button span').textContent;
    assert.equal(title(), bands[3]);
    click('[data-fr-status=open]'); rows(11, 12, 13);
    assert.equal(title(), bands[0]);
    await returnToScores();
    // Rerender in this language before switching so sources survive both directions.
    score('4'); cards(4);
    await tick();
  }
  reset();
}

async function run() {
  open();
  const before = structuredClone(app.snapshot());
  const icon = item => item.querySelector('svg[aria-hidden=true] use').getAttribute('href').split('#').pop();
  const catalog = w.BAMCO_WEIGHTING_CATALOG;
  const titles = Array.from(catalog, group => group.title[0]);
  assert.deepEqual([...app.questionFilters.orderedCategories(new Set(['custom',...titles.slice().reverse()]))], [...titles,'custom']);
  for (const group of catalog) {
    const button = d.createElement('button');
    button.innerHTML = app.questionFilters.categoryContents(group.title[0],group.title[1],3);
    assert.equal(icon(button),group.icon);
    assert.equal(button.querySelector('.cat-label').textContent,group.title[1]);
    assert.equal(button.querySelector('.cat-count').textContent,'3');
  }
  assert.equal(icon(find('#categories .active')), 'layers');
  assert.equal(icon(find('[data-category="ترمز"]')), 'book');
  const progress = structuredClone(app.progressSections());
  await checkLanguages();
  cards(...scores, 11, 12);
  change('#questionPage', '1'); cards(13);
  status('answered'); cards(...scores);
  checkScores(score, cards);
  score('4'); status('open'); cards(11, 12, 13);
  assert.equal(find('#comprehensiveScore').value, '');
  evidence('note'); cards(11);
  evidence('photo'); cards(12);
  evidence('none'); cards(13);

  reset(); cards(...scores, 11, 12);
  evidence('photo'); cards(8, 12);
  evidence('note'); cards(4, 11);
  status('answered'); cards(4);
  score('review'); cards(4);
  evidence(''); cards(4, 5, 6, 7);
  change('#comprehensiveLoad', 'full'); cards(4, 6);
  change('#comprehensiveRoad', 'mountain'); cards(4);
  change('#comprehensiveRoad', ''); cards(4, 6);
  click('[data-category="ترمز"] .cat-label'); cards(4);
  assert.equal(find('[data-category="ترمز"]').getAttribute('aria-pressed'),'true');
  change('#questionSearch', tests[3].name); cards(4);
  change('#questionSearch', 'missing'); cards();
  reset(); cards(...scores, 11, 12);
  status('removed'); cards(14, 15);
  score('4'); cards(14);
  assert(!d.querySelector('#q-TEST-14 :is([data-score],[data-note],[data-photo],[data-exclude-test]):enabled'));
  find('#q-TEST-14 [data-restore-test]');
  assert.equal(app.currentTests().length, 13);
  assert.deepEqual(structuredClone(app.progressSections()), progress);
  assert.deepEqual(structuredClone(app.snapshot()), before);

  await openReview();
  assert.equal(icon(find('.fr-categories .active')), 'layers');
  click('[data-fr-category="1"] .cat-label'); rows(1,2,3,4,5);
  assert.equal(find('.fr-categories [aria-pressed=true] .cat-count').textContent, '۵');
  click('[data-fr-category="0"] .cat-label');
  click('[data-fr-status=answered]'); rows(...scores);
  checkScores(reviewScore, rows);
  reviewScore('review');
  change('#frReview [data-fr-filter=cat]', 'ترمز'); rows(4, 5);
  change('#frReview [data-fr-filter=cat]', '');
  click('[data-fr-status=removed]'); rows(14);
  reviewScore(''); rows(14, 15);
  reviewScore('4');
  click('[data-fr-status=open]'); rows(11, 12, 13);
  assert.equal(find('#frReview [data-fr-filter=score]').value, '');
  await returnToScores();
  assert.deepEqual(structuredClone(app.snapshot()), before);
  assert.equal(writes, 0);

  // Scoring a draft should immediately remove the question from the unanswered list.
  reset(); status('open');
  click('#q-TEST-11 [data-score="6"]'); cards(12, 13);
  status('answered'); score('6'); cards(6, 11);
  assert.equal(app.snapshot().records[key(11)].note, records[key(11)].note);
  assert.deepEqual([...app.reviewContext().rows()].filter(r => r.score === 6).map(r => r.recordKey), [key(6), key(11)]);
  assert(!d.querySelector('#finalReview'));
  click('#q-TEST-11 [data-score="6"]'); cards(6);
  assert.equal(writes, 0);

  reset(); status('removed');
  click('#q-TEST-14 [data-restore-test]'); cards(15);
  assert.equal(app.excluded('comprehensive:general', 'TEST-14'), false);
  assert.deepEqual(structuredClone(app.snapshot().records[key(14)]), records[key(14)]);
  status('answered'); score('4'); cards(4, 14);
  assert.equal(writes, 1);
  click('#q-TEST-14 [data-exclude-test]');
  click('[data-fr-confirm]'); cards(4);
  status('removed'); cards(14);
  assert.equal(find('#q-TEST-14 .removed-answer p').textContent, records[key(14)].note);
  assert.equal(app.currentTests().length, 13);
  status('open'); cards(11, 12, 13);
  score('8'); cards(8);
  assert.equal(find('[data-question-status=answered]').getAttribute('aria-pressed'), 'true');
  assert.equal(writes, 2);

  open(true);
  cards(...scores, 11, 12);
  score('4'); cards(4);
  assert(!d.querySelector('#questionsPanel :is([data-score],[data-note],[data-photo],[data-exclude-test]):enabled'));
  score('');
  status('removed'); cards(14, 15);
  assert(!d.querySelector('[data-restore-test]'));
  await openReview(); click('[data-fr-status=removed]');
  reviewScore('4'); rows(14);
  assert(!d.querySelector('#frReview [data-fr-undo]'));
  await back('#backModulesBtn', '');
  assert.equal(writes, 2);
  assert.deepEqual(errors, []);
  console.log('Comprehensive filters, final review, draft scoring and exclusions passed.');
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => w.close());
