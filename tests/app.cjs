const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('fs'),assert=require('assert');
(async()=>{
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(fs.readFileSync('./case.html','utf8'),{url:'https://preview.example',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}),w=dom.window,d=w.document;
w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;w.structuredClone=structuredClone;w.fetch=async()=>{throw Error('offline test')};
for(const f of ['data.js','durability-planner.js','legacy-planner.js','route-map.js','review-contract.js','report-charts.js','workbook-metadata.js','report-model.js','app.js','dropdowns.js','polish.js','pre-drive-checklist.js','day-workflow.js','report-art.js','equipment-catalog.js','equipment.js','report-ui.js'])w.eval(fs.readFileSync('./'+f,'utf8'));
const api=w.BAMCO_ASSESSMENT;let saved;
// A change of exactly 0.5, 1, 1.5 or 2 mm belongs to the lower severity band.
// The decimal endpoints deliberately produce floating-point noise with raw subtraction.
{
 const keys=['cabRight','cabLeft','cabRightLower','cabLeftMiddle','cabRightMiddle','cabLeftLower','seatPanel'];
 const readings=values=>Object.fromEntries(keys.map((key,i)=>[key,values[i]]));
 for(const [a,b,mm,level] of [
  [0,0,0,0],[0.6,1.1,0.5,0],[0,0.501,0.501,1],[1.2,2.2,1,1],[0,1.001,1.001,2],
  [0.7,2.2,1.5,2],[0,1.501,1.501,3],[2.4,4.4,2,3],[0,2.001,2.001,4]
 ]){
  for(const [start,end,expected] of [[a,b,mm],[b,a,mm===0?0:-mm]]){
   const before=readings(keys.map(()=>0)),after={...before};
   before.seatPanel=start;after.seatPanel=end;
   const result=api.bedAnalysis({bedReadingsMm:{before,after}});
   assert.strictEqual(result.complete,true);
   assert.strictEqual(result.rows[6].delta,expected);
   assert.strictEqual(result.rows[6].level,level);
   assert.strictEqual(result.peak,mm);
   assert.strictEqual(result.level,level);
   assert(result.pairs.every(p=>p.delta===0&&p.level===0),'The centre point affects no pair');
  }
 }
 // The first pair swaps sides. Its unsigned gaps are identical, but the sides
 // moved in opposite directions and their differential displacement is 2.5 mm.
 const before=readings([10,11.25,20,21.3,33.25,33.5,0]);
 const after=readings([11.25,10,20.8,22.1,32.25,33.75,0.5]);
 const result=api.bedAnalysis({bedReadingsMm:{before,after}});
 assert.deepStrictEqual(Array.from(result.rows,r=>r.key),keys);
 assert.deepStrictEqual(Array.from(result.rows,r=>[r.id,r.delta,r.level]),[
  [1,1.25,2],[2,-1.25,2],[3,0.8,1],[4,0.8,1],[5,-1,1],[6,0.25,0],[7,0.5,0]
 ]);
 assert.strictEqual(result.rows[6].change,null,'A zero reference has no percentage but a valid mm change');
 assert.deepStrictEqual(Array.from(result.pairs,p=>[p.left,p.right,p.before,p.after,p.delta,p.level]),[
  [2,1,1.25,1.25,2.5,4],[4,3,1.3,1.3,0,0],[6,5,0.25,1.5,1.25,2]
 ]);
 assert.strictEqual(result.level,4,'The worst result may come from a pair');
 assert.strictEqual(result.peak,2.5);
 const partial={...after};delete partial.cabRightLower;
 const open=api.bedAnalysis({bedReadingsMm:{before,after:partial},bedMeasurementsMm:{cabRightLower:99}});
 assert.strictEqual(open.complete,false);
 assert.strictEqual(open.level,null,'Do not certify incomplete measurements');
 assert.strictEqual(open.peak,2.5,'Retain measured warnings while other readings are pending');
 assert.strictEqual(open.rows[2].legacy,99);
 assert.strictEqual(open.pairs[1].before,1.3);
 assert.strictEqual(open.pairs[1].after,null);
 for(const missing of [open.rows[2],open.pairs[1],...api.bedAnalysis({}).rows]){
  assert.strictEqual(missing.delta,null);
  assert.strictEqual(missing.level,null);
 }
}
const click=s=>{require('./navigation.cjs')(d,s);if(s==='[data-open="results"]'&&d.getElementById('assessmentDashboard'))return;assert(d.querySelector(s),s);d.querySelector(s).click()},set=(id,v)=>{d.getElementById(id).value=v;d.getElementById(id).dispatchEvent(new w.Event('change',{bubbles:true}))},submit=id=>d.getElementById(id).dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
api.open({setupComplete:false},v=>saved=structuredClone(v),false);d.querySelector('[data-open="setup"]').click();
assert.equal(d.getElementById('driveKm').value,'۶۸۹۵');assert(d.getElementById('driveKm').readOnly);
submit('vehicleForm');assert(!saved);
assert(d.getElementById('bedMeasurements').hidden);
assert(!d.getElementById('twoDiff'));assert(!d.querySelector('#body option[value="Off-road"]'));
set('driveType','4WD');assert(!d.getElementById('bedMeasurements').hidden);
set('driveType','FWD');assert(d.getElementById('bedMeasurements').hidden);
// Cargo bed diagrams belong to the body type even on a two-wheel-drive pickup.
set('body','Pickup');
for(const driveType of ['FWD','RWD','AWD','4WD']){
 set('driveType',driveType);
 assert(!d.getElementById('bedMeasurements').hidden);
 assert(api.hasBed({body:'Pickup',driveType,twoDiff:'no'}));
}
const setupViews=d.querySelector('#bedMeasurements .bed-views');
assert.equal(setupViews.querySelectorAll('svg image[data-bed-art]').length,3);
const toggle=setupViews.querySelector('.bed-toggle');
for(const hidden of [true,false]){
 toggle.click();
 assert.equal(toggle.getAttribute('aria-pressed'),String(!hidden));
 assert.equal(setupViews.classList.contains('bed-unmarked'),hidden);
 assert(!saved,'Changing the illustration must not submit the form');
}
set('body','Sedan');set('driveType','RWD');assert(d.getElementById('bedMeasurements').hidden);
set('docFuel-urban','۹٫۲');set('docFuel-nonUrban','6.7');set('docFuel-combined','7,8');
set('driveType','4WD');set('body','Pickup');
assert(!d.querySelector('#bedMeasurements').hidden);
for(const attr of ['bed-pin','bed-dim']){
 const maps=[...d.querySelectorAll('#bedMeasurements .bed-view')].map(view=>[...view.querySelectorAll('[data-'+attr+']')].map(el=>Number(el.getAttribute('data-'+attr))).sort());
 assert.deepEqual(maps,[[1,2,7],[2,4,6],[1,3,5]]);
}
for(const id of [1,2]){
 const pins=d.querySelectorAll('#bedMeasurements [data-bed-pin="'+id+'"]');
 assert.equal(pins.length,2);
 assert([...pins].every(pin=>pin.getAttribute('aria-controls')==='bed-'+id));
 assert.equal(d.querySelectorAll('#bedMeasurements [data-bed-dim="'+id+'"]').length,2);
}
assert.equal(api.bedPercent(api.bedRows({bedReadingsMm:{before:{cabLeft:10},after:{cabLeft:10}}})[1].change),'0%');
assert.deepStrictEqual([...d.querySelectorAll('#bedMeasurements [data-bed-row]')].map(e=>Number(e.dataset.bedRow)),[1,2,3,4,5,6,7]);
const formPair=d.querySelector('#bedMeasurements [data-bed-pair="3-4"]');
for(const [field,value] of [['bed-3','۰'],['bed-4','۱۲٫۵'],['bed-after-3','۱٫۱'],['bed-after-4','۱۱٫۴']])set(field,value);
assert.equal(formPair.querySelector('[data-bed-mm]').textContent,'2.2');
assert.equal(formPair.dataset.bedLevel,'4');
for(const field of ['bed-3','bed-4','bed-after-3','bed-after-4'])set(field,'');
assert.equal(formPair.querySelector('[data-bed-mm]').textContent,'—');
assert.equal(formPair.dataset.bedLevel,'');
const axisInput=d.getElementById('bed-1');
let focused=false;axisInput.focus=()=>{focused=true};
d.querySelector('[data-bed-pin="1"]').click();assert(focused);delete axisInput.focus;
set('bed-after-2','10');assert.equal(d.getElementById('bed-delta-2').textContent,'—');
set('bed-after-1','۳۸۰٫۲');set('bed-after-6','0');set('bed-1','۳۸۰٫۵');
assert.equal(d.getElementById('bed-delta-1').textContent,'−0.08%');set('bed-6','0');set('bed-3','-2');submit('vehicleForm');assert(!saved);
set('bed-3','12,5');d.querySelector('#bed-3').dispatchEvent(new w.Event('input',{bubbles:true}));
set('gear','Manual');set('share-urban','20');set('share-hot','20');submit('vehicleForm');assert(saved);assert.deepEqual(saved.config.bedReadingsMm.before,{cabRight:380.5,cabLeftLower:0,cabRightLower:12.5});
assert.deepEqual(saved.config.bedReadingsMm.after,{cabRight:380.2,cabLeftLower:0,cabLeft:10});assert.deepEqual(saved.config.documentFuel,{urban:9.2,nonUrban:6.7,combined:7.8});assert.equal(saved.durabilitySchedule.length,saved.config.durDays);
assert.equal(api.drivePlan().reduce((s,p)=>s+p.km,0),6895);assert.equal(api.drivePlan().length,26);
assert(api.eligibleTests('drive').every(t=>t.vehicle.gear.includes('Manual')));
assert(!api.eligibleTests('drive').some(t=>t.sourceId==='T6.11.36'));
// Case navigation follows the same hierarchy for every assessment type.
assert.deepEqual([...d.querySelectorAll('#moduleLanding [data-open]')].map(el=>el.dataset.open),['setup','equipment','assessmentTypes','results']);
click('[data-open="assessmentTypes"]');
assert.equal(d.querySelectorAll('#moduleLanding [data-open]').length,4);
for(const mode of ['drive','durability','supplementary','comprehensive']){
 click('[data-open="'+mode+'Menu"]');
 assert(d.querySelector('#moduleLanding [data-open="'+mode+'"]'));
 assert(d.querySelector('#moduleLanding [data-module-dashboard="'+mode+'"]'));
 assert.equal(d.getElementById('backModulesBtn').dataset.open,'assessmentTypes');
 click('#backModulesBtn');
}
click('#backModulesBtn');
const initial=structuredClone(saved);
// Historic records use physical keys, not display numbers. Both time points,
// unassigned readings and retired fields must survive reopening and editing.
{
 const oldBed=structuredClone(initial);
 oldBed.config.bedReadingsMm={
  before:{cabLeft:11,seatPanel:17,cabRight:12,cabLeftMiddle:13,cabLeftLower:15,cabRightMiddle:16,cabRightLower:14,axisLeft:99},
  after:{cabLeft:21,seatPanel:27,cabRight:22,cabLeftMiddle:23,cabLeftLower:25,cabRightMiddle:26,cabRightLower:24,axisLeft:100}
 };
 oldBed.config.bedMeasurementsMm={seatPanel:37,cabRightLower:34};
 const expected=structuredClone(oldBed.config.bedReadingsMm);
 const reopen=record=>{api.open(record,v=>saved=structuredClone(v),false);click('[data-open="setup"]')};
 reopen(oldBed);
 for(let id=1;id<=7;id++){
  assert.equal(d.getElementById('bed-'+id).value,String([12,11,14,13,16,15,17][id-1]));
  assert.equal(d.getElementById('bed-after-'+id).value,String([22,21,24,23,26,25,27][id-1]));
 }
 for(const id of [3,7])assert.equal(d.querySelector('#bedMeasurements [data-bed-row="'+id+'"] .bed-old bdi').textContent,String(id===3?34:37));
 set('bed-3','14.5');set('bed-after-7','27.5');submit('vehicleForm');
 expected.before.cabRightLower=14.5;expected.after.seatPanel=27.5;
 assert.deepStrictEqual(saved.config.bedReadingsMm,expected);
 assert.deepStrictEqual(saved.config.bedMeasurementsMm,{seatPanel:37,cabRightLower:34});
 reopen(structuredClone(saved));
 assert.equal(d.getElementById('bed-3').value,'14.5');
 assert.equal(d.getElementById('bed-after-7').value,'27.5');
}
api.open(initial,v=>saved=structuredClone(v),false);click('[data-open="setup"]');assert.equal(d.getElementById('share-urban').value,'۲۰');
assert.equal(d.getElementById('bed-1').value,'380.5');
assert.equal(d.getElementById('bed-after-1').value,'380.2');
assert.equal(d.getElementById('bed-delta-6').textContent,'—');assert.equal(d.getElementById('bed-6').value,'0');
submit('vehicleForm');api.open({...initial,records:{'durability:1:CR-0002':{score:8,note:'HISTORY'}}},v=>saved=structuredClone(v),false);
api.setMission('durability:1',{driver:'UNCHANGED',dailyInfoSavedAt:'test'});api.setDayMileage('durability',1,100);
const before=structuredClone(saved),planBefore=structuredClone(api.durabilityPlan());
click('[data-open="durability"]');click('[data-day="2"]');click('[data-daysection="route"]');assert(d.getElementById('routeDestination').options.length);
set('routeDistance','50');submit('routeEditor');
assert.deepEqual(saved.missions,before.missions);assert.deepEqual(saved.mileage,before.mileage);assert.deepEqual(saved.records,before.records);assert.deepEqual(saved.durabilitySchedule[0],planBefore[0]);assert.equal(saved.durabilitySchedule[1].km,50);assert.notDeepEqual(saved.durabilitySchedule.slice(2),planBefore.slice(2));
const after=structuredClone(saved);api.open(after,v=>saved=structuredClone(v),false);assert.deepEqual(JSON.parse(JSON.stringify(api.durabilityPlan())),after.durabilitySchedule);
click('[data-open="durability"]');click('[data-day="1"]');click('[data-daysection="route"]');assert(d.querySelector('#routeEditor fieldset').disabled);assert([...d.querySelectorAll('#routeEditor .vehicle-dropdown-trigger')].every(b=>b.disabled));
api.open(initial,v=>saved=structuredClone(v),false);click('[data-open="supplementary"]');
const f=d.getElementById('staticTestForm');f.elements.name.value='USER TEST';f.elements.sub.value='USER SUB';f.elements.profile.value='USER METHOD';f.elements.measure.value='USER EVIDENCE';submit('staticTestForm');assert(api.eligibleTests('supplementary').some(t=>t.name==='USER TEST'));
const custom=api.eligibleTests('supplementary').find(t=>t.name==='USER TEST');set('questionSearch','USER TEST');d.getElementById('questionSearch').dispatchEvent(new w.Event('input',{bubbles:true}));click('[data-test="'+custom.id+'"][data-score="8"]');await api.saveDraft();assert.equal(saved.records['supplementary:general:'+custom.id].score,8);
api.open(saved,v=>saved=structuredClone(v),false);assert(api.eligibleTests('supplementary').some(t=>t.id===custom.id));
const legacy={setupComplete:true,config:{documentFuel:saved.config.documentFuel,durabilityPlannerVersion:1,durKm:45000,durDays:107,twoDiff:'yes'},records:{'durability:1:CR-0002':{score:9}},missions:{'durability:1':{driver:'KEEP'}},mileage:{drive:{},durability:{1:250}}};
api.open(legacy,v=>saved=structuredClone(v),false);const old=JSON.stringify(api.durabilityPlan());click('[data-open="setup"]');submit('vehicleForm');assert.equal(JSON.stringify(api.durabilityPlan()),old);assert.equal(saved.records['durability:1:CR-0002'].score,9);
// Edit an assessment with mileage, scores and notes, then close and reopen the confirmed snapshot.
const started=structuredClone(after);
started.records['durability:1:CR-0241@urban-4']={score:6,note:'Historic checkpoint'};
started.records['drive:1:CR-0443']={score:9,note:'Manual gearbox'};
let server=structuredClone(started),online=false;
const editSaved=()=>{api.open(structuredClone(server),()=>assert.fail('Explicit setup save expected'),false);click('[data-open="setup"]')};
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
w.BAMCO_CASES={current:()=>({id:'active'}),saveNow:async snapshot=>{
 if(online)server=structuredClone(snapshot);
 return online;
}};
editSaved();
set('gear','Automatic');set('driveType','FWD');
set('durKm','۱۰۰۰');set('cap-urban','۴۰');set('startCity','قم');
submit('vehicleForm');await tick();
assert.deepEqual(server,started);assert.match(d.getElementById('toast').textContent,/تأیید نشد/);
assert(!d.getElementById('setupPanel').classList.contains('hidden'));
online=true;submit('vehicleForm');await tick();
assert(!d.getElementById('moduleLanding').classList.contains('hidden'));assert.equal(server.config.durKm,1000);
assert.equal(server.config.routeCaps.urban,40);assert.equal(server.config.routeShares.offroad,0);assert.equal(server.config.gear,'Automatic');
assert.deepEqual(server.durabilitySchedule[0],started.durabilitySchedule[0]);assert.equal(server.durabilitySchedule[1].origin,'قم');
assert.equal(server.durabilitySchedule.slice(1).reduce((n,day)=>n+day.km,100),1000);
assert.deepEqual(server.records,started.records);assert.deepEqual(server.mileage,started.mileage);assert.deepEqual(server.missions,started.missions);
assert.deepEqual(server.checkpointAssignments[1].map(c=>c.quarter),[1]);
api.open(structuredClone(server),()=>{},false);click('[data-open="durability"]');click('[data-day="1"]');click('[data-daysection="scores"]');
assert(api.currentTests().some(t=>t.id==='CR-0241@urban-1'));assert(!api.currentTests().some(t=>t.id==='CR-0241@urban-4'));
api.open(structuredClone(server),()=>{},false);click('[data-open="drive"]');
for(const day of api.drivePlan()){
 const tile=d.querySelector('[data-day="'+day.day+'"]');
 assert.equal(tile.querySelector('.drive-card-category').textContent,day.type);
 assert.equal(tile.querySelector('.day-route-label').textContent,day.route);
 if(day.stage===3)assert.equal(day.type,'گرمسیری');
}
click('[data-day="1"]');click('[data-daysection="scores"]');
assert(!api.currentTests().some(t=>t.id==='CR-0443'));assert(api.currentTests().some(t=>t.id==='CR-0447'));
editSaved();set('gear','Manual');set('body','Station Wagon');set('durKm','۵۰۰۰');set('share-urban','15');set('share-rural','50');
submit('vehicleForm');await tick();assert.equal(server.config.routeShares.urban,15);
assert.deepEqual(server.checkpointAssignments[1],[]);assert.deepEqual(server.records,started.records);
click('[data-open="drive"]');click('[data-day="1"]');click('[data-daysection="scores"]');
assert(d.querySelector('[data-test="CR-0443"][data-score="9"].selected'));assert.equal(d.querySelector('[data-note="CR-0443"]').value,'Manual gearbox');
delete w.BAMCO_CASES;
// Changing origin/type must rebuild the same dropdown component, without saving a route.
api.open(initial,v=>saved=structuredClone(v),false);click('[data-open="durability"]');click('[data-day="2"]');click('[data-daysection="route"]');
const persisted=JSON.stringify(saved);set('routeOrigin','قم');set('routeKind','rural');
const destination=d.getElementById('routeDestination'),menu=()=>destination.nextElementSibling.nextElementSibling;
assert.deepEqual([...menu().querySelectorAll('[data-value]')].map(x=>x.textContent),[...destination.options].map(x=>x.textContent));
assert(destination.options.length>1);destination.nextElementSibling.click();const chosen=menu().querySelectorAll('[data-value]')[1],chosenValue=chosen.dataset.value,chosenText=chosen.textContent;chosen.click();assert.equal(destination.value,chosenValue);assert.equal(destination.nextElementSibling.firstElementChild.textContent,chosenText);assert(menu().hidden);assert.equal(JSON.stringify(saved),persisted);
set('routeKind','urban');assert.equal(destination.options.length,0);assert(destination.nextElementSibling.disabled);assert.equal(menu().children.length,0);
// The vehicle-wide bank is a single list with independent records, filtered only by the vehicle.
const surveySource=structuredClone(initial);
surveySource.records={'drive:1:CR-0443':{score:4}};
const surveyOpen=(source,locked=false)=>{
 api.open(structuredClone(source),v=>saved=structuredClone(v),locked);
 click('[data-open="comprehensive"]');
 click('[data-comprehensive-section="scores"]');
};
surveyOpen(surveySource);
assert.equal(d.querySelectorAll('#questionsPanel .question').length,12);
assert(d.querySelector('#questionsPanel [data-pagejump]'));
assert.equal(api.scoreContext().key,'comprehensive:general');
const search=d.getElementById('questionSearch');search.value='CR-0443';search.dispatchEvent(new w.Event('input',{bubbles:true}));
click('[data-test="CR-0443"][data-score="9"]');
await api.saveDraft();assert.equal(saved.records['comprehensive:general:CR-0443'].score,9);assert.equal(saved.records['drive:1:CR-0443'].score,4);
assert.deepEqual(saved.mileage,surveySource.mileage);
// Live scoring writes only the selected grade and keeps unsaved comments out of the report.
api.open(structuredClone(surveySource),v=>saved=structuredClone(v),false,()=>true,null,{liveScores:true});
click('[data-open="comprehensive"]');
click('[data-comprehensive-section="scores"]');
const liveSearch=d.getElementById("questionSearch");liveSearch.value="CR-0443";liveSearch.dispatchEvent(new w.Event("input",{bubbles:true}));
const liveNote=d.querySelector('[data-note="CR-0443"]');
liveNote.value='private draft';liveNote.dispatchEvent(new w.Event('input',{bubbles:true}));
click('[data-test="CR-0443"][data-score="6"]');
assert.equal(saved.records['comprehensive:general:CR-0443'].score,6);
assert.equal(saved.records['drive:1:CR-0443'].score,4);
assert(!saved.records['comprehensive:general:CR-0443'].note);
assert.equal(api.snapshot().records['comprehensive:general:CR-0443'].note,'private draft');
click('[data-test="CR-0443"][data-score="6"]');
assert.equal(saved.records['comprehensive:general:CR-0443'].score,null);
assert.equal(saved.missions['audit:general'].entries.at(-1).from,6);

assert.deepEqual(errors,[]);console.log('PASS app: setup, final drive program, Excel vehicle filters, route editing with frozen history, database snapshot reopen, actual/preview separation, custom static test scoring, legacy preservation.');dom.window.close();

})().catch(error=>{console.error(error);process.exitCode=1});
