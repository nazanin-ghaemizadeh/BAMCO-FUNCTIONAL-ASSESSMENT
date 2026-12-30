const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(file,'utf8');
const initial={
  config:{drivePlanVersion:2,driveApproved:true,driveTarget:5000,startCity:'A',endCity:'C',
    driveDays:[{day:1,legs:[{roadId:'1',routeId:'rural',origin:'A',destination:'B',km:200}]},
      {day:2,legs:[{roadId:'2',routeId:'mountain',origin:'B',destination:'C',km:100}]}]},
  records:{'drive:1:a@rural':{score:8}},missions:{},mileage:{drive:{1:200}}
};
const edit=fn=>{const doc=structuredClone(initial);fn(doc);return doc};
const replan=edit(doc=>{doc.config.driveDays[1].legs[0].roadId='3';doc.config.driveQuestionLock={count:1}});
const daily=edit(doc=>{doc.records['drive:2:a@mountain']={score:9}});
const other=edit(doc=>{doc.missions['results:general']={title:'unrelated'}});

// Real workspace and retry queue, with a stale revision returned once by the RPC.
async function fixture(server,fail=false){
 const dom=new JSDOM(read('case.html'),{url:'https://example.test/case.html?id=test',runScripts:'outside-only'});
 const w=dom.window,requests=[];
 w.structuredClone=structuredClone;w.scrollTo=()=>{};
 require('./portal-fixture.cjs')(w);
 w.fetch=async(_,options)=>{
  const {operation,args}=JSON.parse(options.body);
  if(operation==='open')return {ok:true,json:async()=>({id:'test',title:'Drive',status:'active',assessment_type:'drive',
    revision:requests.length?2:1,snapshot:structuredClone(requests.length?server:initial)})};
  assert.equal(operation,'save');
  requests.push(args);
  if(fail&&requests.length===1)return {ok:false,json:async()=>({message:'offline'})};
  return {ok:true,json:async()=>requests.length===1?null:{revision:3}};
 };
 let opened;
 w.BAMCO_ASSESSMENT={open:()=>{opened=true},setDriveSettings(){},setDurabilitySettings(){},isReadOnly:()=>false,applyReconciledSnapshot(){}};
 w.BAMCO_BANKS={loadRoutes(){}};w.BAMCO_EQUIPMENT_STORE={load(){}};
 w.BAMCO_WEIGHTING_POLICY={request:async()=>({})};w.BAMCO_QUESTION_BANK={};w.BAMCO_I18N={language:'fa',setLanguage(){}};
 for(const path of ['snapshot-merge.js','assessment-workspace.js'])w.eval(read(path));
 await new Promise(resolve=>setImmediate(resolve));
 assert(opened);
 return {api:w.BAMCO_CASES,compare:w.BAMCO_RECONCILE,requests,status:w.document.getElementById('assessmentSync'),close:()=>dom.window.close()};
}
(async()=>{
 const first=await fixture(daily);
 const conflict=first.compare.driveConflict;
 for(const doc of [daily,edit(d=>{d.mileage.drive[2]=0}),edit(d=>{d.missions['drive:2']={dailyFormDraft:{driver:'A'}}}),
   edit(d=>{d.missions['excluded:general']={'drive:2:q':true}}),
   edit(d=>{d.missions['alignment:general']={assignments:[{section:'drive',day:2,id:'q'}]}}),
   edit(d=>{d.config.driveRequiredCities=['D']}),edit(d=>{d.config.driveForbiddenCities=['E']}),
   edit(d=>{d.config.driveDays[1].legs[0].routeMap={mapStops:['D']}}),
   edit(d=>{d.config.driveQuestionLock={count:2}}),edit(d=>{d.config.driveDays[1].legs[0].km=205})]){
  assert(conflict(initial,replan,doc));assert(conflict(initial,doc,replan));
 }
 for(const fields of [{gear:'Manual'},{body:'Pickup'},{power:'BEV'},{vclass:'N1'}]){
  const vehicle=edit(d=>Object.assign(d.config,fields));
  assert(conflict(initial,vehicle,daily));assert(conflict(initial,daily,vehicle));
  assert(!conflict(initial,vehicle,other));
 }
 assert(!conflict({},daily,replan));assert(!conflict(initial,daily,other));
 assert(!conflict(initial,replan,structuredClone(replan)));
 assert(!conflict(initial,replan,edit(d=>{d.config.driveRequiredCities=[];d.missions['durability:1']={}})));
 assert.equal(await first.api.saveNow(replan),false);
 assert.equal(first.api.saveStatus(),'driveConflict');assert.match(first.status.textContent,/دوباره باز/);
 assert.equal(first.api.hasUnsaved(),false);assert.equal(await first.api.saveNow(replan),false);
 assert.equal(first.requests.length,1);first.close();
 const stale=await fixture(replan);
 assert.equal(await stale.api.saveNow(daily),false);assert.equal(stale.api.saveStatus(),'driveConflict');
 assert.equal(stale.requests.length,1);assert(!stale.status.querySelector('button'));stale.close();
 const safe=await fixture(other);
 assert(await safe.api.saveNow(replan));assert.equal(safe.requests.length,2);
 assert.deepEqual(safe.requests[1].snapshot,{...replan,missions:other.missions});
 assert.equal(safe.requests[1].revision,2);safe.close();
 const failed=await fixture(initial,true);
 assert.equal(await failed.api.saveNow(replan),false);
 assert.equal(failed.api.hasUnsaved(),false);assert(!failed.status.querySelector('button'));
 assert(await failed.api.saveNow(daily));assert.deepEqual(failed.requests[1].snapshot,daily);failed.close();
 const pending=await fixture(initial,true);
 assert.equal(await pending.api.saveNow(daily),false);assert(pending.api.hasUnsaved());
 assert.equal(await pending.api.saveNow(replan),false);assert.equal(pending.requests.length,1);
 assert(pending.status.querySelector('button'));pending.close();
 console.log('PASS drive sync: stale routes, daily data and city constraints protected, unrelated edits merged, failed plan not retried.');
})().catch(err=>{console.error(err);process.exit(1)});
