'use strict';
const assert = require('node:assert/strict');
const {allocate, freeze} = require('../drive-questions.js');

// All non-empty subsets of three roads, both as question tags and as daily routes.
const roads = ['urban', 'hot', 'mountain'];
const masks = [1, 2, 3, 4, 5, 6, 7];
const types = mask => roads.filter((_, i) => mask & (1 << i));
const tests = masks.map(mask => ({id: 'Q' + mask, name: 'Road ' + mask, routeIds: types(mask)}));
for (let i = 1; i <= 3; i++) tests.push({id: 'S' + i, name: 'Workshop ' + i, routeIds: []});
const reversed = [...tests].reverse();
const calendar = sequence => sequence.map((mask, i) => {
  const kinds = types(mask);
  if (i === 1) kinds.reverse();
  // Repeat the first type on a return leg. It must not add another question.
  return {day: i + 1, legs: [...kinds, kinds[0]].map(routeId => ({routeId}))};
});

function verify(plan, sequence, policy, locked) {
  const {byDay, byTest, missing} = plan;
  assert.deepEqual([...byDay.keys()], [1, 2, 3]);
  // Independent oracle: mask out the union of all earlier days before
  // intersecting with each question. Shared rows use the day's travel order.
  const [a, b, c] = sequence;
  const active = policy.roadFrequency === 'once' ? [a, b & ~a, c & ~(a | b)] : sequence;
  const expected = [];
  for (const q of masks) {
    for (let i = 0; i < 3; i++) {
      const tags = types(q & active[i]);
      if (!tags.length) continue;
      if (i === 1) tags.reverse();
      const groups = policy.multiRoad === 'shared' ? [tags.join('+')] : tags;
      for (const group of groups) expected.push((i + 1) + ':Q' + q + '@' + group);
    }
  }
  assert.deepEqual(missing.map(t => t.id).sort(), masks.filter(q => !(q & (a | b | c))).map(q => 'Q' + q));
  const actual = [], loads = [], withStatic = [];
  for (const [day, rows] of byDay) {
    assert.equal(new Set(rows.map(t => t.id)).size, rows.length);
    const groups = rows.map(t => t.driveGroup);
    if (policy.groupByRoad) {
      const blocks = groups.filter((group, i) => group !== groups[i - 1]);
      assert.equal(blocks.length, new Set(blocks).size, 'each group must be contiguous');
    }
    const stationary = rows.filter(t => t.driveGroup === 'static').length;
    if (day > locked) {
      const load = policy.balanceStatic ? rows.length : stationary;
      loads.push(load);
      if (stationary) withStatic.push(load);
    }
    for (const row of rows) {
      assert.equal(row.day, day);
      assert.deepEqual(row.days, [day]);
      assert(byTest.get(row.baseId).includes(row));
      if (row.driveGroup !== 'static') actual.push(day + ':' + row.id);
    }
  }
  assert.deepEqual(actual.sort(), expected.sort());
  for (let i = 1; i <= 3; i++) {
    const rows = byTest.get('S' + i);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].driveGroup, 'static');
    assert.equal(rows[0].id, 'S' + i);
  }
  // Any transferable static row on a day more than one above the minimum
  // could be moved to improve the balance of the remaining days.
  for (const load of withStatic) assert(load <= Math.min(...loads) + 1);
  const count = expected.length + 3;
  for (const index of [byDay, byTest]) {
    assert.equal([...index.values()].reduce((sum, rows) => sum + rows.length, 0), count);
  }
  return count;
}

// Expected totals per 7³ calendars, including 3 × 343 workshop occurrences.
const totals = {daily: {separate: 8085, shared: 6468}, once: {separate: 4821, shared: 4186}};
let plans = 0, revisions = 0, occurrences = 0;
for (const roadFrequency of ['once', 'daily']) for (const multiRoad of ['separate', 'shared'])
for (const balanceStatic of [false, true]) for (const groupByRoad of [false, true]) {
  const allocation = {roadFrequency, multiRoad, balanceStatic, groupByRoad};
  let count = 0;
  for (const a of masks) for (const b of masks) for (const c of masks) {
    const sequence = [a, b, c];
    const config = {driveApproved: true, drivePlanVersion: 2, driveSettings: {allocation}, driveDays: calendar(sequence)};
    const initial = allocate(tests, config);
    count += verify(initial, sequence, allocation, 0);
    plans++;
    for (const locked of [1, 2]) {
      const driveQuestionLock = freeze(tests, config, {}, {}, locked);
      // Change every remaining day and reverse bank order before replanning.
      const next = sequence.map((mask, i) => i < locked ? mask : mask % 7 + 1);
      const revised = allocate(reversed, {...config, driveDays: calendar(next), driveQuestionLock});
      for (let day = 1; day <= locked; day++) {
        assert.deepEqual(revised.byDay.get(day), initial.byDay.get(day));
      }
      verify(revised, next, allocation, locked);
      revisions++;
    }
  }
  assert.equal(count, totals[roadFrequency][multiRoad]);
  occurrences += count;
}
assert.deepEqual({plans, revisions, occurrences}, {plans: 5488, revisions: 10976, occurrences: 94240});

// Saving a later expert assignment must not make any earlier answer disappear.
const workshop = {id: 'S~v2', name: 'Workshop', routeIds: []};
const config = {driveApproved: true, drivePlanVersion: 2, driveSettings: {}, driveDays: calendar([1, 2, 4, 5, 6, 3, 7])};
const pin = (day, id = workshop.id) => ({section: 'drive', day, id});
const missions = {
  'alignment:general': {assignments: [pin(5), pin(7), pin(5)]},
  'excluded:general': {'drive:4:S~v2': true, 'drive:5:S~v2': true, 'drive:6:S~v2': false}
};
const records = {
  'drive:1:S~v2': {score: '۸٫۵'}, 'drive:2:S~v2': {note: 'Evidence'},
  'drive:3:S~v2': {photo: 'photo'}, 'drive:5:S~v2': {score: 6},
  'drive:6:S~v2': {score: null, note: ' ', photo: '', updatedAt: '2026-01-01'},
  'drive:6:S~v1': {score: 9}, 'drive:6:S~v2@urban': {score: 9}, 'drive:8:S~v2': {score: 9}
};
const expectedHistory = ['1:static', '2:static', '3:static', '4:static', '5:alignment', '7:alignment'];
const schedule = plan => [...plan.byDay].flatMap(([day, rows]) => rows.map(t => day + ':' + t.driveGroup));
const original = structuredClone({missions, records});
for (const answers of [records, Object.fromEntries(Object.entries(records).reverse())]) {
  let current = config;
  for (const count of [0, 1, 4, 5, 7]) {
    if (count) current = {...current, driveQuestionLock: freeze([workshop], current, missions, answers, count)};
    const plan = allocate([workshop], current, missions, answers);
    assert.deepEqual(schedule(plan), expectedHistory);
    assert.equal(plan.byTest.get(workshop.id).length, expectedHistory.length);
    assert.deepEqual(plan.invalidAssignments, []);
  }
}
assert.deepEqual({missions, records}, original);
// Restoring the case after a change of pins still retains all substantive days.
assert.deepEqual(schedule(allocate([workshop], config, {'excluded:general': missions['excluded:general']}, records)),
  ['1:static', '2:static', '3:static', '4:static', '5:static']);
assert.deepEqual(schedule(allocate([workshop], config, {}, {'drive:6:S~v2': {score: 4}})), ['6:static']);
assert.deepEqual(schedule(allocate([workshop], config, {}, {'drive:6:S~v2': {score: 0}})), ['1:static']);
const proposal = {...workshop, id: 'P', alignmentOnly: true};
const frozen = {...config, driveQuestionLock: freeze([workshop], config, missions, records, 1)};
const mixedPins = {'alignment:general': {assignments: [
  null, {section: 'durability', day: 2, id: 'P'}, pin(1, 'P'), pin(8, 'P'), pin(8, 'P'),
  pin(3, 'P'), pin(3, 'P'), pin(2.5, 'P'), pin('2', 'P')
]}};
const checked = allocate([proposal], frozen, mixedPins, {'drive:2:P': {score: 7}});
assert.deepEqual(schedule(checked), ['3:alignment']);
assert.deepEqual(checked.invalidAssignments, [1, 8, 2.5, '2'].map(day => ({id: 'P', day})));
assert.deepEqual(schedule(allocate([workshop], config, {'alignment:general': {assignments: [pin(8)]}})), ['1:static']);
console.log('PASS drive allocation: 16 policies, 5488 plans, 94240 initial occurrences, 10976 revisions.');
