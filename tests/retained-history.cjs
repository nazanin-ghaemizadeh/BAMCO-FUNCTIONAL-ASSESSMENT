const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const errors = [], log = new VirtualConsole();
log.on('jsdomError', e => errors.push(e.message));
const w = new JSDOM(fs.readFileSync('case.html', 'utf8'), {
  url: 'https://example.test/case.html?id=fixture', runScripts: 'outside-only',
  pretendToBeVisual: true, virtualConsole: log
}).window;
const d = w.document;
w.structuredClone = structuredClone;
w.BAMCO_CASES = {current: () => ({id: 'fixture'})};
w.scrollTo = w.HTMLElement.prototype.scrollIntoView = () => {};
const load = file => w.eval(fs.readFileSync(file, 'utf8'));
load('data.js');
const test = (id, fields = {}) => ({
  id, name: id, cat: 'ایمنی', sub: 'ترمز', scope: ['drive'], days: [1], ...fields
});
const first = '12345678-9abc-4def-8123-456789012345';
const second = '12345678-9abc-4def-8123-456789012346';
w.BAMCO_DATA.tests = [
  test('moved', {days: [2]}), test('inactive', {active: false}),
  test('other', {scope: ['durability'], days: []}),
  test('manual', {vehicle: {gear: ['Manual']}}), test('CR-0268'),
  test('updated', {meaningVersion: second, meaningHistory: [
    {token: '', name: 'Initial question'}, {token: first, name: 'Previous question'}
  ]})
];
for(const file of ['assessment-rules.js', 'durability-planner.js', 'legacy-planner.js',
  'route-map.js', 'review-contract.js', 'app.js', 'question-review.js']) load(file);
const app = w.BAMCO_ASSESSMENT;
const data = {setupComplete: true, config: {gear: 'Automatic'}, records: {
  'drive:1:moved': {score: 2, note: '<b>literal note</b>'},
  'drive:2:moved': {score: 8},
  'drive:1:inactive': {score: 9}, 'drive:1:other': {score: 7},
  'drive:1:manual': {score: 4}, 'drive:1:CR-0268': {score: 2}, 'drive:1:updated': {score: 6},
  ['drive:1:updated~' + first]: {score: 5}, ['drive:1:updated~' + second]: {score: 9},
  'drive:1:unavailable': {score: 7}, 'drive:1:excluded': {score: 2},
  'drive:4:empty': {score: null}, 'drive:1:CUSTOM-old': {score: 8},
  'comprehensive:general:private': {score: 3}
}, missions: {'excluded:general': {'drive:1:excluded': true}, 'equipment:general': {F447: 'optional'}}};
let writes = 0;
const open = (locked = false, permission = () => true, snapshot = data, type = 'drive') => {
  w.history.replaceState(null, '', '/case.html?id=fixture');
  app.open(structuredClone(snapshot), () => writes++, locked, permission, type);
};
open();
const ctx = app.reviewContext(), history = ctx.history();
assert.deepEqual(Array.from(history, r => r.reason).sort(),
  ['day', 'equipment', 'inactive', 'mode', 'replaced', 'replaced', 'unknown', 'vehicle']);
assert.deepEqual(Array.from(history.filter(r => r.reason === 'replaced'), r => r.name),
  ['Initial question', 'Previous question']);
assert.equal(history.find(r => r.id === 'moved').day, 1);
assert.deepEqual(Array.from(ctx.rows(), r => r.score).sort(), [8, 9]);
d.getElementById('caseReview').click();
assert.equal(ctx.history().length, 0, 'A stale review context must not expose history');
const section = d.querySelector('#frReview .fr-history');
assert.equal(section.querySelectorAll('li').length, 8);
assert.equal(section.hidden, true, 'Historical records stay hidden on the default review page');
assert.equal(section.previousElementSibling.tagName, 'FOOTER', 'History is below the current question list');
d.querySelector('[data-fr-status=removed]').click();
assert.equal(section.hidden, false, 'History remains available under Excluded');
assert.equal(section.open, false, 'History is collapsed until requested');
section.open = true;
d.querySelector('[data-fr-status=all]').click();
assert.equal(section.hidden, true);
assert.equal(section.open, false);

assert.equal(section.querySelector('button,textarea,[data-fr-row],p b'), null);
assert(section.textContent.includes('<b>literal note</b>'));
assert.equal(d.querySelector('[data-fr-status=all] b').textContent, '۲');
assert.deepEqual(structuredClone(app.snapshot().records), data.records);
assert.equal(writes, 0);
open(true);
assert.equal(app.reviewContext().history().length, 0, 'Legacy archive stays untouched');
open(true, undefined, {...data, assessmentFreeze: {tests: [test('moved', {name: 'Frozen question', days: [1]})]}});
const frozen = app.reviewContext().history().find(r => r.id === 'moved');
assert.equal(frozen.day, 2);
assert.equal(frozen.name, 'Frozen question');
open(false, permission => permission !== 'drive');
assert.equal(app.reviewContext().history().length, 0);
open(false, undefined, {...data, records: {
  'durability:phase-6:other': {score: 3},
  ['durability:3:updated~' + first + '@urban-1']: {score: 9}
}}, 'durability');
const durability = app.reviewContext().history();
assert.equal(durability.find(r => r.phase === 6).reason, 'phase');
assert.equal(durability.find(r => r.day === 3).name, 'Previous question');
assert.equal(writes, 0);
assert.deepEqual(errors, []);
w.close();
console.log('PASS retained score history, permissions, read-only rendering and prior question versions.');
