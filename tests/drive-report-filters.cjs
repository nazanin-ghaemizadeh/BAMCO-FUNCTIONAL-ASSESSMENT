const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM,VirtualConsole}=require('jsdom');
const errors=[],vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(fs.readFileSync('case.html','utf8'),{
 url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc
});
const w=dom.window,d=w.document;
w.structuredClone=structuredClone;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
w.fetch=async()=>{throw Error('Network disabled for tests')};
try{
 for(const name of ['data','assessment-rules','durability-planner','drive-questions','legacy-planner',
  'route-map','workbook-metadata','review-contract','report-model','app','report-art','report-charts',
  'equipment-catalog','equipment','report-ui'])w.eval(fs.readFileSync(name+'.js','utf8'));
 const api=w.BAMCO_ASSESSMENT,planner=w.BAMCO_DURABILITY_PLANNER,R=w.BAMCO_REPORT;
 const {cat,sub,sourceId}=w.BAMCO_DATA.tests[0];
 const test=(id,...routeIds)=>({id,name:id,cat,sub,sourceId,routeIds,days:[1],scope:['drive']});
 w.BAMCO_DATA.tests=[test('hot-only','hot'),test('both','urban','hot'),test('workshop'),
  test('unanswered','hot'),{...test('proposal'),alignmentOnly:true}];
 const day=(n,...roads)=>planner.driveDay({day:n},roads.map(id=>({
  km:25,origin:'X',destination:'Y',type:id,routeId:id,route:id,roadKm:25
 })));
 const input={setupComplete:true,config:{
  drivePlanVersion:2,driveApproved:true,driveDays:[day(1,'urban','hot','urban')],
  driveSettings:{allocation:{multiRoad:'shared',roadFrequency:'daily'}}
 },missions:{'alignment:general':{assignments:[{section:'drive',day:1,id:'proposal'}]}},
 records:{
  'drive:1:hot-only@hot':{score:3,note:'hot note'},'drive:1:both@urban+hot':{score:4,note:'shared note'},
  'drive:1:workshop':{score:6,note:'bench note'},'drive:1:proposal':{score:7,note:'proposal note'}
 },mileage:{drive:{},durability:{}}};
 function open(snapshot){
  api.open(snapshot,()=>{},false,()=>true,'drive');
  api.openDashboard('drive');
  d.querySelector('[data-report-tab="trends"]').click();
  return w.BAMCO_DASHBOARD.model();
 }
 function change(id,value){
  const field=d.getElementById(id);
  field.value=value;assert.equal(field.value,value,id);
  field.dispatchEvent(new w.Event('change',{bubbles:true}));
 }
 function cards(road){
  change('reportTrendRoute',road);
  return Object.fromEntries(Array.from(d.querySelectorAll('.rd-question'),card=>
   [card.querySelector('h2').textContent,card.querySelectorAll('.rd-dot').length]));
 }
 const projected=R.build(input,{mode:'drive'});
 for(const road of ['urban','hot','mixed','all']){
  const points=R.trends(projected,'drive:both',road);
  assert.equal(points.entries.length,1);assert.equal(points.first,4);
 }
 assert.equal(R.trends(projected,'drive:workshop','urban').entries.length,0);
 const m=open(input);
 assert.deepEqual([m.total,m.answered],[5,4]);
 assert.deepEqual(cards('urban'),{both:1});
 assert.deepEqual(cards('hot'),{'hot-only':1,both:1,unanswered:0});
 assert.deepEqual(cards('mixed'),{'hot-only':1,both:1,unanswered:0});
 assert.deepEqual(cards('static'),{workshop:1});
 assert.deepEqual(cards('alignment'),{proposal:1});
 assert.equal(d.querySelector('.rd-road-tag').textContent,w.BAMCO_DRIVE_QUESTIONS.label('alignment'));
 d.querySelector('[data-report-tab="feedback"]').click();
 change('reportTrendRoute','urban');
 assert.deepEqual(Array.from(d.querySelectorAll('.testNotes blockquote'),e=>e.textContent),['shared note']);

 // No answer is needed for a planned group to be selectable.
 const pending=structuredClone(input);pending.records={};
 open(pending);
 assert.deepEqual(cards('static'),{workshop:0});
 assert.deepEqual(cards('alignment'),{proposal:0});
 assert.deepEqual(cards('urban'),{both:0});

 // On a separate-answer day, excluding one slot must leave the other
 // intact. A later day with the same base question is independent.
 const separate=structuredClone(input);
 separate.config.driveSettings.allocation.multiRoad='separate';
 separate.config.driveDays.push(day(2,'urban'));
 separate.missions['excluded:general']={'drive:1:both@urban':true};
 separate.records={'drive:1:both@urban':{score:9},'drive:1:both@hot':{score:5},'drive:2:both@urban':{score:7}};
 const scored=open(separate);
 assert.equal(scored.units.find(u=>u.key==='drive:both').avg,6);
 assert.deepEqual(cards('mixed'),{'hot-only':0,both:1,unanswered:0});
 change('reportDay','1');assert.deepEqual(cards('urban'),{});
 change('reportDay','2');assert.deepEqual(cards('urban'),{both:1});
 assert.deepEqual(cards('mixed'),{});

 const legacy=structuredClone(input);
 delete legacy.config.drivePlanVersion;
 legacy.records={'drive:1:hot-only':{score:5}};
 const old=open(legacy);
 assert.equal(old.driveSlots.size,0);
 assert.equal(cards('urban')['hot-only'],1);
 assert.deepEqual(errors,[]);
 console.log('PASS drive report filters: shared, separate, excluded, pending, workshop, alignment, mixed days, notes and legacy.');
}finally{w.close()}
