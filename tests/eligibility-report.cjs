const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const w=vm.createContext({structuredClone});
w.window=w;
function load(name){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),w,{filename:name+'.js'});
}
for(const name of ['weighting-catalog','weighting-policy','durability-planner','review-contract'])load(name);
const catalog=w.BAMCO_WEIGHTING_CATALOG;
w.BAMCO_WORKBOOK={criteria:catalog.map((c,i)=>({id:'C'+(i+1),name:c.title[0]})),tests:{}};
w.BAMCO_DATA={tests:[],driveDays:[{day:1},{day:2}]};
load('assessment-rules');
load('report-model');
const R=w.BAMCO_REPORT;
const test=(id,options={},c=1,s=0)=>({
  id,name:id,cat:catalog[c-1].title[0],sub:catalog[c-1].items[s][0],
  days:[1],scope:['drive','durability'],routeIds:['urban'],...options
});
const stale={score:1,photo:'old photo',note:'old note'};
const version='620fa642-af3d-4c64-bf9a-e08e3784fb8b';
w.BAMCO_DATA.tests=[
  test('pending',{approved:false}),test('inactive',{active:false}),test('omitted'),
  test('moved',{scope:['durability']}),test('incompatible',{vehicle:{cls:['N1']}}),
  test('revised',{meaningVersion:version}),test('evidence')
];
const active={
  config:{vclass:'M1'},
  missions:{
    'excluded:general':{'drive:1:omitted':true},
    'drive:1':{customTests:[test('custom',{score:8})]},
    'drive:3':{customTests:[test('invalid-custom',stale)]}
  },
  records:{
    'drive:1:pending':{score:8},'drive:2:pending':stale,
    'drive:1:inactive':stale,'drive:1:omitted':stale,'drive:1:moved':stale,
    'drive:1:incompatible':stale,'drive:1:revised':stale,
    ['drive:1:revised~'+version]:{score:8},'drive:1:evidence':{note:'kept'},
    'drive:2:evidence':{photo:'old photo'},'drive:1:removed':stale
  }
};
const original=structuredClone(active);
const drive=R.build(active,{mode:'drive'});
assert.deepEqual(Array.from(drive.entries,e=>e.id),['pending','revised~'+version,'custom']);
assert.equal(drive.total,4);
assert.equal(drive.answered,3);
assert.equal(drive.final,80);
assert.equal(drive.histogram[0],0);
assert.deepEqual(Array.from(drive.observations.filter(e=>e.note||e.photo),e=>e.note),['kept']);
assert.deepEqual(active,original);
const legacy=R.build(active,{mode:'drive',archived:true});
assert(legacy.entries.some(e=>e.id==='inactive'));
assert(legacy.entries.some(e=>e.id==='revised'));
assert(!legacy.entries.some(e=>e.id==='omitted'));

const comprehensive=R.build({config:active.config,records:{
  'comprehensive:general:pending':{score:8},'comprehensive:general:incompatible':stale,
  'comprehensive:general:inactive':stale,'comprehensive:1:pending':stale
}},{mode:'comprehensive'});
assert.deepEqual(Array.from(comprehensive.observations,e=>e.id),['pending']);

w.BAMCO_DATA.tests=[
  test('automatic',{vehicle:{gear:['Automatic']}}),test('manual',{vehicle:{gear:['Manual']}}),
  test('terrain',{routeIds:['offroad']}),test('CR-0263')
];
const vehicle={
  config:{gear:'CVT',driveType:'FWD'},
  missions:{'equipment:general':{F494:'optional'}},
  records:{'drive:1:automatic':{score:8},'drive:1:manual':stale,'drive:1:terrain':stale,'drive:1:CR-0263':stale}
};
assert.deepEqual(Array.from(R.build(vehicle,{mode:'drive'}).observations,e=>e.id),['automatic']);
delete vehicle.missions['equipment:general'].F494;
assert.equal(R.build(vehicle,{mode:'drive'}).answered,2);
const olderVehicle=R.build({...vehicle,config:{gear:'DCT',twoDiff:'yes'}},{mode:'drive'});
assert.deepEqual(Array.from(olderVehicle.entries,e=>e.id),['automatic','terrain','CR-0263']);

w.BAMCO_DATA.tests=[test('eligible'),test('inactive',{active:false})];
const phased={config:{durabilityPhaseVersion:3},durabilitySchedule:[{day:1,routeId:'urban'}],records:{
  'durability:phase-1:eligible':{score:9},'durability:phase-5:eligible':stale,
  'durability:1:eligible@urban-1':{score:3},'durability:1:eligible@rural-1':stale,
  'durability:2:eligible':stale,'durability:1:inactive':stale,'durability:phase-1:inactive':stale
}};
const durability=R.build(phased,{mode:'durability'});
assert.deepEqual(Array.from(durability.observations,e=>e.score),[9,3]);
assert.equal(durability.total,4);
assert.equal(durability.answered,1);
assert.equal(durability.final,90);
delete phased.records['durability:phase-1:eligible'];
assert.equal(R.build(phased,{mode:'durability'}).final,30);
const checkpoint=R.build({
  durabilitySchedule:phased.durabilitySchedule,
  checkpointAssignments:{1:[{routeId:'urban',quarter:1}]},
  records:{'durability:1:eligible@urban-1':{score:7},'durability:1:eligible@urban-4':stale}
},{mode:'durability'});
assert.deepEqual(Array.from(checkpoint.observations,e=>e.score),[7]);

// Neither the live bank nor a new main or subcriterion weight can alter this report.
const policy={mode:'aggregate',weights:{
  0:catalog.map((_,i)=>[.75,.25][i]||0),
  1:catalog[0].items.map((_,i)=>[.75,.25][i]||0)
}};
const frozen={
  config:{driveDays:[{day:2,km:50}]},
  assessmentFreeze:{policy,driveDays:[{day:1,km:120}],tests:[
    test('a'),test('b',{},1,1),test('c',{},2),test('d',{active:false}),
    test('old-scope',{scope:['supplementary']})
  ]},
  records:{'drive:1:a':{score:8},'drive:1:b':{score:4},'drive:1:c':{score:4},
    'drive:1:d':stale,'drive:2:a':stale,'drive:1:eligible':stale,
    'supplementary:general:old-scope':{score:6}}
};
w.BAMCO_WEIGHTING_POLICY.active={mode:'equal',weights:{}};
const saved=R.build(frozen,{mode:'drive',archived:true});
assert.equal(saved.total,3);
assert.equal(saved.rows[0].weight,.75);
assert.equal(saved.rows[0].avg,7);
assert.equal(saved.final,62.5);
assert.equal(R.radarSubcriteria(saved,'C1')[0].weight,.75);
assert.equal(R.build(frozen,{mode:'supplementary',archived:true}).final,60);
assert.equal(R.journey(frozen,'drive',frozen.config.driveDays).sum.km,120);
assert.equal(w.BAMCO_WEIGHTING_POLICY.active.mode,'equal');
console.log('PASS report eligibility, retained evidence, historical checkpoints, frozen bank and weights.');

// A manager-approved bank question is assigned to this case only.
w.BAMCO_DATA.tests=[test('bank-only',{scope:['durability'],days:[]})];
const approved={config:{},missions:{'alignment:general':{assignments:[{id:'bank-only',section:'drive',day:2}]}},records:{'drive:2:bank-only':{score:7,note:'approved comment'}}};
const approvedReport=R.build(approved,{mode:'drive'});
assert.equal(approvedReport.answered,1);assert.equal(approvedReport.total,1);assert.equal(approvedReport.final,70);
assert.equal(approvedReport.entries[0].day,2);assert.equal(approvedReport.entries[0].note,'approved comment');
assert.equal(R.build({...approved,missions:{}},{mode:'drive'}).total,0);
assert.deepEqual(Array.from(w.BAMCO_DATA.tests[0].scope),['durability']);
const frozenApproved={...approved,assessmentFreeze:{tests:structuredClone(w.BAMCO_DATA.tests),policy:null}};
assert.equal(R.build(frozenApproved,{mode:'drive',archived:true}).final,70);

const pendingSlots={config:{},missions:{'alignment:general':{assignments:[{id:'bank-only',section:'drive',day:1},{id:'bank-only',section:'drive',day:2}]}},records:{}};
assert.equal(R.build(pendingSlots,{mode:'drive'}).total,2);assert.equal(R.build(pendingSlots,{mode:'drive'}).answered,0);assert.equal(R.build(pendingSlots,{mode:'drive'}).final,null);
