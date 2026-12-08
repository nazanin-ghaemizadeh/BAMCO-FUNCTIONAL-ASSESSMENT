const assert=require('node:assert/strict'),P=require('../durability-phases.js'),planner=require('../durability-planner.js');
const rows=planner.calculate({target:50000,fixed:true}).rows;
const catalog=[{id:'urban',name:'تهران',origin:'تهران',destination:'تهران',routeId:'urban',km:150,active:true},{id:'qazvin',name:'تهران — قزوین',origin:'تهران',destination:'قزوین',routeId:'rural',km:150,active:true,bidirectional:true},{id:'karaj',origin:'قزوین',destination:'کرج',routeId:'rural',km:100,active:true,bidirectional:true},{id:'tehran',origin:'کرج',destination:'تهران',routeId:'rural',km:50,active:true,bidirectional:true},{id:'kerman',origin:'کرمان',destination:'کرمان',routeId:'urban',km:100,active:true},{id:'oneway',origin:'تهران',destination:'قم',routeId:'rural',km:130,active:true,bidirectional:false}];
const base={setupComplete:true,config:{durKm:50000,twoDiff:'yes',startCity:'تهران',startOdo:5000,durabilityPhaseVersion:4},missions:{},records:{},mileage:{durability:{},drive:{}},durabilitySchedule:[]};
const programs=P.circuitPrograms(base),leg=(id,from='تهران',km)=>{const edge=P.optionsFrom(catalog,from).find(e=>e.id===id);return {...P.leg(edge,km??edge.km,1),id:'leg-'+id}},trip={id:'circle',order:1,legs:[leg('qazvin'),leg('qazvin:reverse','قزوین')]};
programs[0].groups=[{load:'فقط راننده',itineraries:[trip]},{load:'بار کامل',itineraries:[{id:'urbantrip',order:2,legs:[leg('urban')]}]}];
let schedule=P.circuitSchedule(base,programs,rows,catalog,1);assert.equal(schedule.length,3);assert.deepEqual(schedule.map(d=>d.day),[1,2,3]);assert.deepEqual(schedule.map(d=>d.km),[150,150,150]);assert.equal(schedule[0].legs[0].loadCondition,'فقط راننده');assert.equal(schedule[2].legs[0].loadCondition,'بار کامل');assert.equal(schedule[1].destination,'تهران');assert.equal(schedule[2].cum,450);assert.equal(schedule[2].odo,5450);
let draft=structuredClone(programs);draft[0].groups[0].itineraries[0].legs.pop();assert.throws(()=>P.circuitSchedule(base,draft,rows,catalog,1),/مسیر باز/);
draft=structuredClone(programs);draft[0].groups[0].itineraries[0].legs[1].origin='قم';assert.throws(()=>P.circuitSchedule(base,draft,rows,catalog,1),/شروع/);
draft=structuredClone(programs);draft[0].groups[0].itineraries[0].legs[0].km=701;assert.throws(()=>P.circuitSchedule(base,draft,rows,catalog,1),/سقف/);
draft=structuredClone(programs);draft[0].groups[0].load='';assert.throws(()=>P.circuitSchedule(base,draft,rows,catalog,1),/حالت بار/);
assert(!P.optionsFrom(catalog,'قم').some(r=>r.id==='oneway:reverse'));
// More than two edges can form a loop, and each generates exactly one day.
draft=structuredClone(programs);draft[0].groups[0].itineraries[0].legs=[leg('qazvin'),leg('karaj','قزوین'),leg('tehran','کرج')];assert.equal(P.circuitSchedule(base,draft,rows,catalog,1).length,4);
programs[1].startCity='کرمان';programs[1].groups=[{load:'بار کامل',itineraries:[{id:'kermantrip',order:1,legs:[leg('kerman','کرمان')]}]}];
schedule=P.circuitSchedule(base,programs,rows,catalog,2);assert.equal(schedule[3].phase,2);assert.equal(schedule[3].origin,'کرمان');
const saved={...base,durabilitySchedule:schedule,missions:Object.fromEntries(programs.map(p=>['durability:phase-plan-'+p.phase,p]))};assert.deepEqual(P.circuitPrograms(saved),programs);assert.deepEqual(P.manualPlan(saved,false,rows),schedule);
// Recorded days keep IDs, numbering, load, routes, actual km and forms unchanged.
const historic={...saved,mileage:{durability:{1:137}},missions:{...saved.missions,'durability:1':{date:'۱۴۰۵/۰۹/۱۶',driver:'ارزیاب'}},records:{'durability:phase-1:test':{score:8}}};
draft=P.circuitPrograms(historic);draft[0].groups[0].itineraries[0].legs[0].km=120;assert.throws(()=>P.circuitSchedule(historic,draft,rows,catalog,1),/ثبت‌شده/);
draft=P.circuitPrograms(historic);draft[0].groups[0].itineraries=[];assert.throws(()=>P.circuitSchedule(historic,draft,rows,catalog,1),/ثبت‌شده/);
draft=P.circuitPrograms(historic);draft[0].groups[0].itineraries.push({id:'later',order:3,legs:[{...leg('urban'),id:'laterleg'}]});const added=P.circuitSchedule(historic,draft,rows,catalog,1);assert.deepEqual(added[0],schedule[0]);assert.equal(added[3].planLegId,'laterleg');assert.equal(historic.mileage.durability[1],137);assert.equal(historic.missions['durability:1'].driver,'ارزیاب');
const laterActual={...saved,mileage:{durability:{4:90}}};assert.throws(()=>P.circuitSchedule(laterActual,draft,rows,catalog,1),/ثبت‌شده/);
// Legacy unrecorded multi-route days split; historic multi-route days stay intact.
const previous={...base,config:{...base.config,durabilityPhaseVersion:3},durabilitySchedule:[P.buildDay(1,1,trip.legs.map(l=>({...l,loadCondition:'فقط راننده'}))),P.buildDay(2,1,[{...leg('urban'),loadCondition:'بار کامل'}]),P.emptyDay(3,1)]};
const migrated=P.circuitPrograms(previous);assert.equal(P.circuitSchedule(previous,migrated,rows,catalog,1).length,3);
const recordedPrevious={...previous,mileage:{durability:{1:280}}};const preserved=P.circuitSchedule(recordedPrevious,P.circuitPrograms(recordedPrevious),rows,catalog,1);assert.equal(preserved.length,2);assert.deepEqual(preserved[0],previous.durabilitySchedule[0]);
// Intermediate trips still reconnect at the origin; only the last ends at the phase destination.
catalog.push({id:'bam',origin:'تهران',destination:'بم',routeId:'hot',km:400,active:true,bidirectional:true});
const destinationPlan=structuredClone(programs);destinationPlan[0].endCity='بم';
destinationPlan[0].groups[1].itineraries[0].legs.push({...leg('bam'),id:'last-leg'});
const destinationSchedule=P.circuitSchedule(base,destinationPlan,rows,catalog,1);
assert.equal(destinationSchedule[1].destination,'تهران');assert.equal(destinationSchedule.filter(d=>d.phase===1).at(-1).destination,'بم');
assert.equal(P.tripEnd(destinationPlan[0],destinationPlan[0].groups[0].itineraries[0]),'تهران');
assert.equal(P.tripEnd(destinationPlan[0],destinationPlan[0].groups[1].itineraries[0]),'بم');
destinationPlan[0].groups[1].itineraries[0].legs.pop();assert.throws(()=>P.circuitSchedule(base,destinationPlan,rows,catalog,1),/پایان.*بم/);
const daily={phase:1,version:5,startCity:'تهران',endCity:'بم',groups:[],days:[{id:'one',load:'بار کامل',legs:[leg('bam')]}]};
assert.deepEqual(P.dailyProgramIssues(daily,rows,catalog),[]);
assert(P.dailyProgramIssues({...daily,endCity:'تهران'},rows,catalog).some(message=>message.includes('پایان')));
daily.days[0].legs[0].origin='قم';assert(P.dailyProgramIssues(daily,rows,catalog).some(message=>message.includes('ادامه')));
console.log('PASS load circuits: closed loops, one edge per day, dynamic numbering, one-way roads, editable km, independent phases, migration and protected history');
