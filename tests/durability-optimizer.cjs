const assert=require('node:assert/strict'),O=require('../durability-optimizer.js'),P=require('../durability-phases.js');
const caps={urban:200,rural:200,hot:200,mountain:200,offroad:200};
const catalog=[{id:'urban',origin:'تهران',destination:'تهران',routeId:'urban',km:100},{id:'mountain',origin:'تهران',destination:'فشم',routeId:'mountain',km:50,bidirectional:true}];
const input={phase:1,origin:'تهران',loads:['وزن خالص خودرو','بار کامل'],targets:{urban:200,mountain:200},caps,curbKm:100,maxDays:5,catalog};
(async()=>{
 const runtime=await require('../vendor/highs/highs.js')();
 function solve(data){const m=O.model(data);assert(!m.errors,JSON.stringify(m.errors));const result=O.solve(runtime,m.lp,{time_limit:10,output_flag:false,mip_rel_gap:0,random_seed:7});return {m,result,plan:result.Status==='Optimal'?O.decode(m,result):null};}
 let {m,result,plan}=solve(input);assert.equal(result.Status,'Optimal');assert.equal(plan.dayCount,3);assert.equal(plan.km,400);assert.equal(plan.days.filter(d=>O.curb(d.load)).length,1);assert(plan.days.some(d=>d.legs.length>=2));assert.equal(plan.days.at(-1).legs.at(-1).destination,'تهران');assert.deepEqual(O.validate(m.input,plan.days),[]);
 // Neither the reference day count nor idle padding is an objective.
 assert.equal(solve({...input,maxDays:8}).plan.dayCount,3);
 // A single short mountain edge is repeated physically, in connected directions.
 assert.equal(plan.days.flatMap(d=>d.legs).filter(l=>l.routeId==='mountain').length,4);
 // Mixed days use one shared capacity, not a full independent cap for each road.
 const mixed=solve({...input,targets:{urban:200,mountain:100}}).plan;assert.equal(mixed.dayCount,2);assert(mixed.days.some(d=>new Set(d.legs.map(l=>l.routeId)).size===2));
 assert.equal(solve({...input,maxDays:2}).result.Status,'Infeasible');
 const oneWay={...input,catalog:catalog.map(e=>({...e,bidirectional:false}))};assert(O.prepare(oneWay).errors.some(e=>e.includes('بازگشت')));
 const remote={...input,catalog:[catalog[0],{id:'remote',origin:'کرمان',destination:'کرمان',routeId:'mountain',km:50}]};assert(O.prepare(remote).errors.some(e=>e.includes('بازگشت')));
 const short={...input,caps:{...caps,mountain:30}};assert(O.prepare(short).errors.length);assert(O.prepare(short).warnings.some(e=>e.includes('سقف')));
 const inactive={...input,catalog:catalog.map(e=>({...e,active:false}))};assert(O.prepare(inactive).errors.length);
 // All non-curb loads must receive all positive-share road types.
 const many={...input,loads:['وزن خالص خودرو','بار کامل','فقط راننده'],targets:{urban:300,mountain:200},maxDays:6};const several=solve(many);for(const b of many.loads.filter(b=>!O.curb(b)))assert.deepEqual([...new Set(several.plan.days.filter(d=>d.load===b).flatMap(d=>d.legs.map(l=>l.routeId)))].sort(),['mountain','urban']);
 // Strict fixed bank distances reject incompatible quotas; the urban permission is explicit.
 assert(O.prepare({...input,targets:{urban:225,mountain:200}}).errors.some(e=>e.includes('مضرب')));
 const flexible=solve({...input,targets:{urban:225,mountain:200},urbanFlexible:true});assert(flexible.plan);assert.equal(flexible.plan.days.flatMap(d=>d.legs).filter(l=>l.routeId==='urban').reduce((s,l)=>s+l.km,0),225);
 const damaged=structuredClone(flexible.plan.days);damaged.find(d=>!O.curb(d.load)).legs[0].km+=10;assert(O.validate(flexible.m.input,damaged).length);
 // A permitted road-share tolerance never relaxes the total phase distance.
 const tolerant=solve({...input,targets:{urban:225,mountain:175},tolerance:25});assert(tolerant.plan);assert.equal(tolerant.plan.days.flatMap(d=>d.legs).reduce((s,l)=>s+l.km,0),400);
 // Prefix is fixed: complete the last load from its present city, return, then change load.
 const prefix=[{...P.buildDay(1,1,[{...P.leg(catalog[1],50,1),loadCondition:'بار کامل'}]),planDayId:'recorded'}];
 const continued=solve({...input,prefix});assert(continued.plan);assert.equal(continued.plan.days[0].load,'بار کامل');assert.equal(continued.plan.days[0].legs[0].origin,'فشم');
 const base={config:{durabilityPhaseVersion:5,startOdo:5000},durabilitySchedule:prefix,mileage:{durability:{1:47}},missions:{'durability:1':{driver:'ارزیاب'}},records:{}};
 const program={version:5,phase:1,startCity:'تهران',groups:[],days:[{id:'recorded',lockedDay:1,load:'بار کامل',legs:structuredClone(prefix[0].legs)},...continued.plan.days],optimizer:continued.plan.options};
 const programs=[program,...[2,3,4].map(phase=>({version:4,phase,startCity:'تهران',groups:[]}))];const schedule=P.circuitSchedule(base,programs,[],catalog,1);assert.deepEqual(schedule[0],prefix[0]);assert.equal(schedule.length,continued.plan.dayCount);assert.equal(base.mileage.durability[1],47);assert.equal(base.missions['durability:1'].driver,'ارزیاب');
 const bad=structuredClone(programs);bad[0].days[0].legs[0].km=51;assert.throws(()=>P.circuitSchedule(base,bad,[],catalog,1),/ثبت‌شده/);
 const missing=structuredClone(programs);missing[0].days.shift();assert.throws(()=>P.circuitSchedule(base,missing,[],catalog,1),/ثبت‌شده/);
 // Aggregate initialization is independently checked, including all route lengths and coverage.
 const a=O.aggregate(many),r=O.solve(runtime,a.lp,{time_limit:10,output_flag:false,mip_rel_gap:0}),packed=O.pack(a,r);assert.deepEqual(O.validate(a.input,packed.days),[]);
 // A disconnected cheap urban loop cannot satisfy the quota in an active day.
 const disconnected=solve({...input,targets:{urban:300,mountain:100},catalog:[...catalog,{id:'ru',origin:'کرج',destination:'کرج',routeId:'urban',km:50},{id:'link',origin:'تهران',destination:'کرج',routeId:'mountain',km:100}]});assert(disconnected.plan);for(const d of disconnected.plan.days)for(let i=1;i<d.legs.length;i++)assert.equal(d.legs[i-1].destination,d.legs[i].origin);
 console.log('PASS optimizer: exact quotas, minimum days, mixed capacity, repeat directions, load coverage, curb exception, one-way/disconnected banks, explicit urban flexibility/tolerance, fixed records, packing and v5 schedules');
})().catch(error=>{console.error(error);process.exitCode=1;});
