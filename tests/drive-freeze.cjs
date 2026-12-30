const assert=require('node:assert/strict');
const {freeze,allocate}=require('../drive-questions.js');

const question=(id,...routeIds)=>({id,name:'Question '+id,routeIds});
const stationary=Array.from({length:80},(_,i)=>question('static-'+i));
const tests=[
 question('peak','mountain'),question('mixed','mountain','rural','hot'),
 question('city','urban'),question('hot','hot'),...stationary,
 {id:'custom',name:'Approved proposal',alignmentOnly:true}
];
const days=(...roads)=>roads.map((r,i)=>({day:i+1,legs:r.split(' ').map(routeId=>({routeId}))}));
const missions={
 'alignment:general':{assignments:[{section:'drive',day:2,id:'custom'}]},
 'excluded:general':{'drive:3:static-0':true,'drive:1:peak@mountain':true}
};
const records={'drive:4:static-1':{score:3,note:'keep this answer'}};
const pins=JSON.stringify({missions,records});

for(const roadFrequency of ['once','daily'])for(const multiRoad of ['separate','shared'])
for(const balanceStatic of [false,true])for(const groupByRoad of [false,true]){
 const config={
  driveApproved:true,drivePlanVersion:2,driveSettings:{allocation:{roadFrequency,multiRoad,balanceStatic,groupByRoad}},
  driveDays:days('mountain rural mountain','urban','urban','rural','urban','hot','hot','rural')
 };
 const old=allocate(tests,config,missions,records);
 assert.equal(freeze(tests,config,missions,records,0),null);
 const lock=JSON.parse(JSON.stringify(freeze(tests,config,missions,records,5)));
 assert.equal(lock.count,5);
 assert(!JSON.stringify(lock).includes('keep this answer'));
 const changed={...config,driveQuestionLock:lock,
  driveDays:days('mountain rural mountain','urban','urban','rural','urban','mountain mountain rural hot','hot')};
 // Changing bank order, adding a new road question and changing later roads
 // cannot change the contents or order of locked days, including unanswered rows.
 const bank=[...tests].reverse().concat(question('new','mountain'));
 const plan=allocate(bank,changed,missions,records);
 for(let d=1;d<=5;d++)assert.deepEqual(plan.byDay.get(d),old.byDay.get(d));
 const slots=id=>plan.byTest.get(id).map(t=>t.day+':'+t.driveGroup);
 assert.deepEqual(slots('static-0'),['3:static']);
 assert.deepEqual(slots('static-1'),['4:static']);
 assert.deepEqual(slots('custom'),['2:alignment']);
 assert.deepEqual(slots('new'),['6:mountain']);
 assert.deepEqual(slots('peak'),roadFrequency==='once'?['1:mountain']:['1:mountain','6:mountain']);
 const later=slots('mixed').filter(k=>k.startsWith('6:'));
 assert.deepEqual(later,roadFrequency==='once'?['6:hot']:multiRoad==='shared'?
  ['6:mountain+rural+hot']:['6:mountain','6:rural','6:hot']);
 assert.deepEqual(plan.missing,[]);
 for(const t of stationary)assert.equal(plan.byTest.get(t.id).length,1);
 const load=d=>plan.byDay.get(d).filter(t=>balanceStatic||t.driveGroup==='static').length;
 assert(Math.abs(load(6)-load(7))<=1);

 // A second replan can extend, but cannot shrink or overwrite, the prefix.
 assert.throws(()=>freeze(bank,changed,missions,records,4));
 assert.throws(()=>freeze(bank,changed,missions,records,8));
 const extended=freeze(bank,changed,missions,records,6);
 assert.equal(lock.days.length,5);
 const again=allocate(bank,{...changed,driveQuestionLock:extended,
  driveDays:changed.driveDays.slice(0,6).concat({day:7,routeId:'rural'},{day:8,routeId:'hot'})},missions,records);
 for(let d=1;d<=6;d++)assert.deepEqual(again.byDay.get(d),plan.byDay.get(d));
 for(const t of stationary)assert.equal(again.byTest.get(t.id).length,1);
 assert.equal(JSON.stringify({missions,records}),pins);
}
console.log('PASS drive question freeze, repeat replanning and policy combinations.');
