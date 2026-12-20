const assert = require('node:assert/strict');
const fs = require('node:fs'),vm = require('node:vm'),crypto = require('node:crypto');
const w=vm.createContext({structuredClone});
w.window=w;
for(const f of ['data','assessment-rules'])vm.runInContext(fs.readFileSync(f+'.js','utf8'),w);
const rules=w.BAMCO_ASSESSMENT_RULES, bank=w.BAMCO_DATA.tests;
const id=t=>t.id,original=bank.find(t=>t.id==='CR-0263');
const freeze={base:'fa-v1',overrides:[],policy:{mode:'equal',weights:{}}};
const frozen=()=>rules.context({assessmentFreeze:freeze}).tests;
const hash=tests=>crypto.createHash('sha256').update(JSON.stringify(tests)).digest('hex');
// Keep fa-v1 intact. Publish a new base alongside it for any future seed refresh.
const baseline='ff49b26d7b03bf7826731cfa4d28f3124287dac5af7d52e4f0ac092a9aee7bbf';
assert.equal(hash(frozen()),baseline);
assert.equal(bank.length,1026);
assert.equal(bank.filter(t=>t.vehicle.cls.length===2).length,1008);
assert.equal(bank.filter(t=>t.approved).length,0);
for(const key of ['CR-0263','CR-0264','CR-0265'])assert.deepEqual([...bank.find(t=>id(t)===key).days],[12,13,14]);
const automatic={vclass:'N1',body:'Pickup',driveType:'4WD',power:'ICE',gear:'Automatic'};
assert(rules.applicable(original,automatic));
const lock=bank.find(t=>id(t)==='CR-0264');
for(const [decisions,eligible] of [[{},true],[{F495:'optional'},true],
 [{F495:'optional',F496:'required',F497:'optional'},false],
 [{F495:'present',F496:'required',F497:'optional'},true]]){
 assert.equal(rules.applicable(lock,automatic,{missions:{'equipment:general':decisions}}),eligible);
}
assert.equal(rules.applicable(lock,automatic,{blockedEquipment:['CR-0264']}),false);
const terrain={vehicle:{drive:['AWD','4WD']},routeIds:['offroad']};
for(const driveType of ['AWD','4WD','FWD','RWD'])assert.equal(rules.applicable(terrain,{driveType}),['AWD','4WD'].includes(driveType));
assert(rules.applicable({routeIds:['offroad','urban']},{driveType:'FWD'}));
for(const gear of ['Automatic','CVT','DCT','AT','AMT','eCVT','Manual']){
 assert.equal(rules.applicable({vehicle:{gear:['Automatic']}},{gear}),gear!=='Manual');
}
original.days.splice(0,3,2);
original.name='later correction';
bank.splice(0,bank.length);
assert.equal(hash(frozen()),baseline);
freeze.overrides.push({id:'CR-0263',definition:{days:[9],name:'as closed',active:false}},
 {id:'extra',definition:{name:'added',scope:['drive'],days:[8],meaningVersion:'rev1'}});
const cases=frozen(),closed=cases.find(t=>id(t)==='CR-0263');
assert.deepEqual([...closed.days],[9]);
assert.equal(closed.name,'as closed');
assert.equal(closed.active,false);
assert.equal(cases.at(-1).id,'extra~rev1');
assert.equal(cases.at(-1).bankId,'extra');
assert.equal(rules.context().tests.length,0);
console.log('PASS pinned bank, off-road days, equipment, drive system and frozen revisions.');
