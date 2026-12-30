const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM,VirtualConsole}=require('jsdom');
const vc=new VirtualConsole(),errors=[];
vc.on('jsdomError',e=>{errors.push(e);console.error(e)});
(async()=>{
 const dom=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
 const w=dom.window,d=w.document;w.structuredClone=structuredClone;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.fetch=async()=>{throw Error('Network disabled for tests')};
 for(const file of ['data.js','assessment-rules.js','durability-planner.js','drive-questions.js','legacy-planner.js','route-map.js','workbook-metadata.js','review-contract.js','report-model.js','app.js'])w.eval(fs.readFileSync(file,'utf8'));
 const api=w.BAMCO_ASSESSMENT,pq=w.BAMCO_DRIVE_QUESTIONS,pl=w.BAMCO_DURABILITY_PLANNER;
 const click=selector=>{require('./navigation.cjs')(d,selector);assert(d.querySelector(selector),selector);d.querySelector(selector).click()};
 const leg=(id)=>({km:25,origin:'X',destination:'Y',type:id,routeId:id,route:id,roadKm:25});
 const day=(i,...ids)=>pl.driveDay({day:i},ids.map(leg));
 const input={
  setupComplete:true,config:{vclass:'N1',body:'Pickup',power:'ICE',gear:'Manual',driveType:'4WD',drivePlanVersion:2,driveApproved:true,driveDays:[day(1,'urban','hot','urban'),day(2,'urban'),day(3,'mountain','rural'),day(4,'offroad')],driveSettings:{allocation:{roadFrequency:'daily',multiRoad:'separate',balanceStatic:true,groupByRoad:true}}},
  missions:{},records:{},mileage:{drive:{},durability:{}}
 };
 const t=(id,...k)=>({id,name:id,routeIds:k,days:[4]});
 const tests=[t('abc','urban','hot'),t('def','hot'),t('ghi','urban'),t('sta1'),t('sta2'),t('sta3')];
 const assignment=pq.allocate(tests,input.config);
 assert.deepEqual(Array.from(assignment.byDay.get(1),t=>t.id),['abc@urban','ghi@urban','abc@hot','def@hot']);
 assert.deepEqual(Array.from(assignment.byDay.get(2),t=>t.id),['abc@urban','ghi@urban']);
 assert.deepEqual(Array.from(assignment.byDay.get(3),t=>t.id),['sta1','sta3']);
 assert.deepEqual(Array.from(assignment.byDay.get(4),t=>t.id),['sta2']);
 const cfg2=structuredClone(input.config);cfg2.driveSettings.allocation.multiRoad='shared';cfg2.driveSettings.allocation.roadFrequency='once';
 const shared=pq.allocate(tests,cfg2);
 assert.deepEqual(Array.from(shared.byTest.get('abc'),t=>t.id),['abc@urban+hot']);
 const noBalance=structuredClone(cfg2);noBalance.driveSettings.allocation.balanceStatic=false;
 assert.equal(pq.allocate(tests,noBalance).byTest.get('sta1')[0].day,1);
 assert.equal(pq.allocate(tests,noBalance,{}, {'drive:4:sta1':{score:3}}).byTest.get('sta1')[0].day,4);
 assert.equal(pq.allocate(tests,{...cfg2,driveApproved:false}),null);
 const align=pq.allocate([...tests,{id:'xyz',alignmentOnly:true}],cfg2,{'alignment:general':{assignments:[{id:'xyz',section:'drive',day:2}]}});
 assert.deepEqual(Array.from(align.byDay.get(2),t=>t.id).includes('xyz'),true);
 // Confirm the 12-day workload with independent, synthetic road counts.
 const counts={urban:99,rural:120,hot:42,mountain:47,offroad:30,static:565};
 const jobs=Object.entries(counts).flatMap(([k,c])=>Array.from({length:c},(_,i)=>t(k+i,...(k==='static'?[]:[k]))));
 const sequence=['urban','urban','urban hot mountain','rural hot mountain','mountain offroad','mountain offroad','rural mountain offroad','rural mountain offroad','rural urban offroad','rural hot','rural hot','rural urban offroad'];
 const fixture={...input.config,driveDays:sequence.map((k,i)=>day(i+1,...k.split(' ')))};
 const plan=pq.allocate(jobs,fixture);
 assert.deepEqual(Array.from(plan.byDay.values(),d=>d.length),[203,203,203,209,203,203,202,202,249,202,202,249]);
 assert.deepEqual(Array.from(plan.byDay.values(),d=>d.filter(t=>t.driveGroup==='static').length),[104,104,15,0,126,126,5,5,0,40,40,0]);
 // App scope + role filtering, day groups, review and dashboard.
 api.open(input,()=>{},false,()=>true,'drive');
 const scope=api.eligibleTests('drive'),compiled=pq.allocate(scope,input.config);
 const common=scope.find(t=>t.routeIds.includes('urban')&&t.routeIds.includes('hot'));
 assert(common);
 click('[data-open="drive"]');click('[data-day="1"]');click('[data-daysection="scores"]');
 assert.equal(api.currentTests().length,compiled.byDay.get(1).length);
 click('[data-drive-group="urban"]');
 const setScore=(id,n)=>{
   const el=d.getElementById('questionSearch');el.value=id;el.dispatchEvent(new w.Event('input',{bubbles:true}));
   click('[data-test="'+id+'"][data-score="'+n+'"]');
   d.getElementById('questionSearch').value='';d.getElementById('questionSearch').dispatchEvent(new w.Event('input',{bubbles:true}));
 };
 setScore(common.id+'@urban',2);
 click('[data-drive-group="hot"]');setScore(common.id+'@hot',8);
 await api.saveDraft();
 const snap=api.snapshot(),review=api.reviewContext().rows(),progress=api.progressSections();
 const model=w.BAMCO_REPORT.build(snap,{mode:'drive'});
 const unit=model.units.find(t=>t.test.id===common.id);
 assert.equal(snap.records['drive:1:'+common.id+'@urban'].score,2);assert.equal(snap.records['drive:1:'+common.id+'@hot'].score,8);
 assert.equal(unit.avg,5);assert.equal(model.answered,2);
 assert.equal(progress[0].days[0].scores.answered,2);
 assert.equal(review.length,model.total);
 assert.equal(Array.from(compiled.byDay.values()).flat().length,model.total);
 assert.equal(errors.length,0);
 const old=structuredClone(input);delete old.config.drivePlanVersion;api.open(old,()=>{},false,()=>true,'drive');
 click('[data-open="drive"]');click('[data-day="1"]');click('[data-daysection="scores"]');
 assert.equal(api.currentTests().length,scope.filter(t=>t.days.includes(1)).length);
 assert.equal(d.querySelectorAll('[data-drive-group]').length,0);
 console.log('PASS drive question allocation, mixed roads, answers, reports, legacy gating.');
 dom.window.close();
})().catch(err=>{console.error(err);process.exit(1)});
