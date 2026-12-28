const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('fs'),assert=require('assert');
(async()=>{
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const w=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}).window,d=w.document;
w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.BAMCO_PORTAL={token:async()=>'fixture',rpc:async()=>({data:{id:'prompt-fixture',definition:{title:'Test prompt',content:'Analyse recorded answers.',version:1}}})};w.AbortSignal=AbortSignal;
w.fetch=async()=>{throw Error('offline')};
for(const f of ['excel-fonts.js','translations-en.js','translations-zh.js','planning-translations.js','dashboard-translations.js','pre-drive-checklist.js','i18n.js','data.js','durability-planner.js','legacy-planner.js','route-map.js','review-contract.js','catalog-banks.js','report-charts.js','report-export.js','workbook-metadata.js','report-model.js','app.js','dropdowns.js','polish.js','day-workflow.js','report-art.js','equipment-catalog.js','equipment.js','report-ui.js'])w.eval(fs.readFileSync(f,'utf8'));
assert.equal(typeof w.BAMCO_REPORT_EXPORT.build,'function');for(const file of ['report-charts.js','review-contract.js','report-export.js','report-model.js','report-art.js','equipment-catalog.js','equipment.js','report-ui.js'])assert([...d.querySelector("#caseAssets").content.querySelectorAll("script[src]")].some(s=>s.src.includes('/'+file+'?')),file+' must be loaded in production');
d.getElementById('caseView').hidden=false;
d.getElementById('workspaceMain').hidden=false;
const api=w.BAMCO_ASSESSMENT,R=w.BAMCO_REPORT,tick=()=>new Promise(r=>setTimeout(r,20)),click=s=>{require('./navigation.cjs')(d,s);if(s==='[data-open="results"]'&&d.getElementById('assessmentDashboard'))return;assert(d.querySelector(s),s);d.querySelector(s).click()},change=(id,v)=>{const e=d.getElementById(id);assert(e,id);e.value=v;e.dispatchEvent(new w.Event('change',{bubbles:true}))};
let saved,writes=0,current='A';w.BAMCO_CASES={current:()=>({id:current,title:current==='A'?'CURRENT':'SECOND',createdAt:'2026-11-11'}),listCompleted:async()=>[{id:'A',title:'CURRENT',status:'completed'},{id:'B',title:'SECOND',status:'completed'},{id:'X',title:'ACTIVE',status:'active'}],read:async()=>({id:'B',title:'SECOND',status:'completed',snapshot:comparison})};
api.open({setupComplete:true},v=>{saved=structuredClone(v);writes++},false);
const config=api.snapshot().config,drive=api.eligibleTests('drive').find(t=>t.days.length>1),dur=api.eligibleTests('durability')[0],stat=api.eligibleTests('supplementary')[0];assert(drive&&dur&&stat);
const [day1,day2]=drive.days,source={setupComplete:true,config,records:{[`drive:${day1}:${drive.id}`]:{score:8,note:'KEEP USER TEXT'},[`drive:${day2}:${drive.id}`]:{score:4},[`supplementary:general:${stat.id}`]:{score:9}},missions:{},mileage:{drive:{[day1]:100,[day2]:200},durability:{}}};
source.records[`durability:1:${dur.id}@urban-1`]={score:6};source.records[`durability:1:${dur.id}@urban-2`]={score:8};source.records[`durability:3:${dur.id}@urban-3`]={score:9};
source.missions['drive:2']={customTests:[{id:'custom-test',cat:drive.cat,sub:'CUSTOM',name:'USER ADDED',score:7,note:'CUSTOM NOTE'}]};
source.missions['drive:'+day1]={...source.missions['drive:'+day1],otherNotes:'FORM NOTE',preDrive:{comments:{engine:'INSPECTION NOTE'}}};
const mix=[{day:1,legs:[{route:'A',roadId:'A',routeId:'urban',km:30},{route:'B',roadId:'B',routeId:'rural',km:70}]},{day:2,route:'C',km:200,routeId:'mountain'}];
const daily={mileage:{drive:{1:100,2:200}},missions:{'drive:1':{fuelOdometer:'۱۰۰۰',fuelLiters:30},'drive:2':{fuelOdometer:1300,fuelLiters:'۲۴'}}};
let trip=R.journey(daily,'drive',mix);
assert.equal(trip.sum.unassigned,100);assert.equal(trip.sum.actual,300);
assert.equal(trip.tank.actual,null);assert.equal(trip.tank.rate,null,'Fill-up readings never replace daily endpoints');
daily.missions['drive:1'].legMileage=[{key:'A',km:40},{key:'B',km:60}];
trip=R.journey(daily,'drive',mix);assert.equal(trip.sum.unassigned,0);assert.deepEqual(Array.from(trip.routes,r=>r.actual),[40,60,200]);
// The distance between the first start and last finish includes gaps in daily mileage.
// The two refuelling odometers are deliberately out of order.
Object.assign(daily.missions['drive:1'],{startKm:'۱٬۰۰۰',endKm:1100,fuelOdometer:1090});
Object.assign(daily.missions['drive:2'],{startKm:1400,endKm:'۱٬۶۰۰',fuelOdometer:1050});
const combined=R.journey(daily,'drive',[...mix,{day:3,km:777}]);
assert.equal(combined.sum.actual,300,'Route tracking keeps the recorded daily distances');
assert.equal(combined.tank.actual,600);assert.equal(combined.tank.liters,54);assert.equal(combined.tank.fills,2);
assert.equal(combined.tank.rate,9);assert.equal(combined.tank.ranges[0].last,2);
assert(!('phases' in combined.tank));assert(!combined.fuel.some(f=>'rate' in f||'phase' in f));
const journeyOf=missions=>R.journey({missions},'drive').tank;
const single=journeyOf({'drive:1':{startKm:0,endKm:100,fuelLiters:'۶٫۵'}});
assert.equal(single.rate,6.5);assert.equal(single.actual,100);
assert.equal(journeyOf({'drive:1':{startKm:500,endKm:500,fuelLiters:30}}).rate,null);
assert.equal(journeyOf({'drive:1':{startKm:500,endKm:400,fuelLiters:30}}).actual,null);
assert.equal(journeyOf({'drive:1':{startKm:0,endKm:50}}).rate,null);
assert.equal(journeyOf({'drive:1':{startKm:0,endKm:50,fuelLiters:10},'drive:2':{startKm:50}}).rate,null);
assert.equal(journeyOf({'drive:1':{endKm:100},'drive:2':{startKm:100,endKm:200,fuelLiters:10}}).rate,10);
assert.equal(R.journey({missions:{'drive:2':{startKm:100,endKm:200,fuelLiters:10}}},'drive',mix).tank.rate,10);
// Only mark values that still match their stored source. A partial replacement
// can change the origin of the aggregate without changing another day's label.
{
 const marked={startKm:'۱٬۰۰۰',endKm:'۱۱۰۰',fuelLiters:'۲۵٫۵'};
 const sample={missions:{'drive:1':{startKm:1000,endKm:1100,fuelLiters:25.5,simulatedReadings:marked},
  'drive:2':{startKm:1100,endKm:1300,fuelLiters:10}}};
 const before=JSON.stringify(sample),j=R.journey(sample,'drive');
 assert(j.days[0].simulated.distanceKm&&j.fuel[0].simulated);
 assert(!j.days[1].simulated.distanceKm&&!j.fuel[1].simulated);
 assert(j.tank.simulatedDistance&&j.tank.simulatedLiters);
 assert(j.tank.ranges[0].simulatedStart&&!j.tank.ranges[0].simulatedEnd);
 assert.equal(j.tank.liters,35.5);assert.equal(j.tank.actual,300);
 assert.equal(JSON.stringify(sample),before);
 sample.missions['drive:1'].dailyFormDraft={startKm:1001,fuelLiters:24};
 const changed=R.journey(sample,'drive');
 assert(!changed.tank.simulatedDistance&&!changed.tank.simulatedLiters);
 assert(changed.days[0].simulated.endKm&&changed.days[0].simulated.distanceKm);
 assert(!R.simulatedReadings({startKm:'',simulatedReadings:{startKm:0}}).startKm);
}
const latePlan=Array.from({length:12},(_,i)=>({day:i+1,km:200}));
for(const [tab,prefix] of [['drive','drive:'],['durability','durability:'],['comprehensive','comprehensive:day-']]){
 const late=R.journey({missions:{
  [prefix+10]:{startKm:1350,endKm:1500,fuelLiters:20},
  [prefix+1]:{dailyFormDraft:{startKm:300,endKm:400}},
  [prefix+2]:{startKm:'',preDrive:{reviewed:{oil:true}}},
  [prefix+3]:{dailyInfo:{startKm:'۱٬۰۰۰',endKm:1200},fuelLiters:25}
 }},tab,latePlan).tank;
 assert.deepEqual([late.ranges[0].first,late.ranges[0].start,late.ranges[0].last,late.actual,late.rate],[1,300,10,1200,3.75]);
 const another=R.journey({missions:{[prefix+5]:{startKm:0,endKm:100,fuelLiters:7}}},tab,latePlan).tank;
 assert.deepEqual([another.ranges[0].first,another.ranges[0].start,another.rate],[5,0,7]);
}
// Every module consumes saved partial forms, without mutating or finalizing them.
for(const [tab,prefix] of [['drive','drive:'],['durability','durability:'],['comprehensive','comprehensive:day-']]){
 const raw={dailyInfo:{startKm:50,endKm:100},startKm:100,endKm:200,distanceKm:100,fuelLiters:9,
  dailyFormDraft:{startKm:'۱۰۰',endKm:'۳۵۰',distanceKm:250,fuelLiters:'۲۰',refueled:true,driver:'',date:'۱۴۰۵/۰۹/۲۸'}};
 const partial={missions:{[prefix+1]:raw},mileage:{[tab]:{1:100}}},before=JSON.stringify(partial);
 const j=R.journey(partial,tab,[{day:1,km:300,routeId:'urban'}]);
 assert.equal(j.sum.actual,250);assert.equal(j.types[0].actual,250);
 assert.equal(j.tank.liters,20);assert.equal(j.tank.fills,1);assert.equal(j.tank.rate,8);
 assert.equal(j.days[0].m.date,'۱۴۰۵/۰۹/۲۸');assert(j.days[0].m.dailyFormDraft);
 assert.equal(JSON.stringify(partial),before);
 Object.assign(raw.dailyFormDraft,{refueled:false,fuelLiters:''});
 assert.equal(R.journey(partial,tab).tank.fills,0,'A cleared refuel choice overrides old fuel metadata');
 raw.dailyFormDraft.endKm='';
 assert.equal(R.journey(partial,tab).sum.count,0,'Missing finish must not revive stale mileage');
 raw.dailyFormDraft.endKm=90;
 assert.equal(R.journey(partial,tab).sum.count,0,'Reversed readings must not count');
 raw.dailyFormDraft.endKm=100;
 assert.equal(R.journey(partial,tab).days[0].actual,0,'Zero distance is valid');
}
assert.equal(R.dailyDistance({dailyFormDraft:{distanceKm:'۱۲۳'}},999),123);
assert.equal(R.dailyDistance({dailyFormDraft:{distanceKm:''}},999),null);
assert.equal(R.dailyDistance({},'۲۵'),25);
const partialScores=structuredClone(source);
partialScores.missions['drive:'+day1]={dailyFormDraft:{startKm:100,endKm:250,date:'۱۴۰۵/۰۹/۲۸'}};
partialScores.missions['drive:'+day2]={dailyFormDraft:{startKm:250,endKm:500}};
const partialEntries=R.build(partialScores,{mode:'drive'}).entries.filter(e=>e.baseId===drive.id);
assert.deepEqual(Array.from(partialEntries,e=>e.distance),[150,250]);
assert.deepEqual(Array.from(partialEntries,e=>e.cumulative),[150,400]);
assert.equal(partialEntries[0].date,'۱۴۰۵/۰۹/۲۸');
const unsorted=journeyOf({'drive:10':{endKm:400},'drive:2':{fuelLiters:30},'drive:1':{startKm:100},'drive:11':{dailyFormDraft:{endKm:800}}});
assert.equal(unsorted.actual,700);assert.equal(unsorted.rate,100*30/700);
const durability=R.journey({missions:{'durability:1':{dailyInfo:{startKm:2500,endKm:2700,liters:18}}}},'durability');
assert.equal(durability.tank.rate,9);
const aggregateTank=R.fuelSummary([combined,durability]);
assert.equal(aggregateTank.actual,800);assert.equal(aggregateTank.rate,9,'Independent day calendars must not be joined at their odometers');
const comprehensive=R.journey({missions:{'comprehensive:day-1':{startKm:100,endKm:150,roadType:'urban'},'comprehensive:day-2':{startKm:150,endKm:200,roadType:'mountain',fuelLiters:6}}},'comprehensive');
assert.equal(comprehensive.tank.rate,6);assert.equal(comprehensive.tank.actual,100);
const otherDay=api.drivePlan().find(p=>p.day!==day1&&p.day!==2&&R.routeKind(p)!==R.routeKind(api.drivePlan().find(d=>d.day===day1)));
source.missions['drive:'+otherDay.day]={otherNotes:'OTHER ROAD'};
let model=R.build(source),unit=model.units.find(u=>u.key==='drive:'+drive.id),trend=R.trends(model,unit.key);assert.equal(unit.avg,6);assert.equal(trend.days.length,2);assert.equal(trend.delta,-4);assert.equal(trend.entries[1].cumulative,300);assert.equal(model.entries.length,7);assert(model.provisional);assert(model.final>0&&model.final<=100);assert(model.completion<=1);
assert.deepEqual(Object.values(model.pointBands).map(v=>v.length),[4,3,0]);
const extremes=structuredClone(source);extremes.records[`drive:${day1}:${drive.id}`].score=2;extremes.records[`drive:${day2}:${drive.id}`].score=10;const extremeModel=R.build(extremes);assert(extremeModel.pointBands.weakness.some(e=>e.score===2));assert(extremeModel.pointBands.strength.some(e=>e.score===10));
// Repeated scores 9,9,9 and one different test scored 6 give (9+6)/2
// for the subcriterion. Flattening the four observations would give 8.25.
const sample=(id,sub,score)=>({id,cat:drive.cat,sub,name:'SAMPLE TEST',score});
const summaryFixture={config,missions:{
 'drive:1':{customTests:[sample('A','Repeated',9),sample('B','Repeated',6),sample('C','Strong',8),sample('D','Weak',3)],preDrive:{comments:{engine:'INSPECTION NOTE'}}},
 'drive:2':{customTests:[sample('A','Repeated',9),sample('E','Review',4)]},
 'drive:3':{customTests:[sample('A','Repeated',9)]}
}};
const grouped=R.pointSummary(R.build(summaryFixture,{mode:'drive'}));
const names=band=>Array.from(grouped[band].flatMap(row=>row.subs));
assert.deepEqual(names('review').sort(),['Repeated','Review']);
assert.deepEqual(names('strength'),['Strong']);assert.deepEqual(names('weakness'),['Weak']);
assert(!JSON.stringify(grouped).includes('INSPECTION NOTE'));
// The score partition matches the histogram even at decimal boundaries,
// including a nameless child, zero-weight rows, and empty or invalid inputs.
{
 const values=[1,3,3.8,4,7,7.99,8,10,0,null,'',11,'۳'];
 const tests=values.map((v,i)=>sample('bound-'+i,i===0?'':'Same name',v));
 tests.push({...sample('elsewhere','Same name',3),cat:R.criteria[1].name});
 const configForTest={config,missions:{'drive:1':{customTests:tests}}};
 const fixture=R.build(configForTest,{mode:'drive'});
 const raw=R.pointDistribution(fixture),averages=R.pointDistribution(fixture,'subcriteria');
 assert.deepEqual(Array.from(raw.groups,g=>g.count),[2,3,5]);
 assert.equal(averages.total,2);
 assert.equal(raw.groups[2].rows.length,2);
 assert.equal(raw.total,fixture.histogram.reduce((a,b)=>a+b,0));
 assert.equal(raw.total,new Set(raw.groups.flatMap(g=>g.rows.flatMap(row=>row.items.flatMap(item=>item.entries.map(e=>e.recordKey))))).size);
 for(let grade=1;grade<=10;grade++)for(const e of R.qualityEntries(fixture,grade))
  assert.equal(w.BAMCO_REVIEW_CONTRACT.band(e.score),w.BAMCO_REVIEW_CONTRACT.band(grade));
 configForTest.missions['results:general']={weights:{[R.criteria[1].id]:0}};
 const restricted=R.build(configForTest,{mode:'drive'});
 assert.equal(R.pointDistribution(restricted).total,9);
 assert.equal(R.pointDistribution(restricted,'subcriteria').total,1);
 assert.equal(R.pointDistribution(R.build({})).total,0);
}
const twoDays=structuredClone(extremes);
twoDays.records[`drive:${day2}:${drive.id}`].score=9;
const repeated=R.build(twoDays,{mode:'drive'});
assert.equal(repeated.units.find(u=>u.key==='drive:'+drive.id).avg,5.5);
const evidenceGroup=R.pointDetails(repeated,R.categoryId(drive),[drive.sub]);assert.equal(evidenceGroup.average,5.5);assert.deepEqual(Array.from(evidenceGroup.observations,e=>e.score),[2,9]);
const repeatedSummary=R.pointSummary(repeated);
assert(repeatedSummary.review.some(g=>g.subs.includes(drive.sub)));
for(const group of ['strength','weakness'])assert(!repeatedSummary[group].some(g=>g.subs.includes(drive.sub)));
const du=model.units.find(u=>u.key==='durability:'+dur.id);assert.equal(du.avg,(6+8+9)/3,'average all three occurrences before weighting, including the two recorded the same day');assert.equal(R.trends(model,du.key,'urban').days.length,2);assert.equal(R.trends(model,du.key,'hot').days.length,0);
assert.equal(R.build({...source,records:{},missions:{}}).final,null);assert.equal(R.build(source,{mode:'drive'}).entries.length,3);assert.equal(R.routeKind({type:'جاده برون‌شهری'}),'rural');assert.equal(R.routeKind({type:'شهری'}),'urban');
const weights=R.criteria.map(c=>({id:c.id,weight:1}));assert(R.validateWeights(weights).valid);assert(R.parseWeightRows([['Form title'],['Expert name','Name'],['No.','Criterion','Weight'],...R.criteria.map((c,i)=>[i+1,c.name,1/15]),['','Total',1]]).valid);assert(R.parseWeightRows([['ID','Criterion','Weight'],...R.criteria.map(c=>[c.id,c.name,1])]).valid);assert(!R.validateWeights([...weights,weights[0]]).valid);assert(!R.validateWeights(weights.slice(1)).valid);assert(!R.validateWeights(weights.map(c=>({...c,weight:0}))).valid);assert(!R.validateWeights(weights.map((c,i)=>({...c,weight:i?-1:1}))).valid);
// Main defaults follow criterion titles, with active policy precedence and equal fallback.
for(const f of ['weighting-catalog.js','weighting-policy.js'])w.eval(fs.readFileSync(f,'utf8'));
const policy=w.BAMCO_WEIGHTING_POLICY;
const pair={missions:{'supplementary:general':{customTests:R.criteria.slice(0,2).map((c,i)=>({id:'custom-'+i,cat:c.name,sub:w.BAMCO_WEIGHTING_CATALOG[i].items[0][0],name:c.name}))}},records:{'supplementary:general:custom-0':{score:8},'supplementary:general:custom-1':{score:4}}};
policy.active={mode:'aggregate',method:'bayesian-bwm',weights:{0:[.75,.25,...Array(13).fill(0)]}};
assert.equal(R.build(pair).final,70);
const partial=R.build({...pair,records:{'supplementary:general:custom-0':{score:8}}});
assert.equal(partial.final,80);
assert.equal(partial.rows.reduce((sum,r)=>sum+(r.contribution||0),0),partial.final);
assert.deepEqual(R.mainWeightDefaults([{name:R.criteria[1].name,id:'1'},{name:R.criteria[0].name,id:'2'}]),{'1':.25,'2':.75});
pair.missions['results:general']={weights:{C1:0,C2:1}};assert.equal(R.build(pair).final,70);
delete pair.missions['results:general'];policy.active={mode:'expert',weights:{}};assert.equal(R.build(pair).final,60);
policy.active=null;
source.missions['results:general']={weights:Object.fromEntries(R.criteria.map(c=>[c.id,c.id===R.categoryId(drive)?1:0]))};model=R.build(source,{mode:'drive'});assert.equal(model.final,65);assert.equal(model.histogram.reduce((a,b)=>a+b),3);
Object.assign(source.missions['results:general'],{managerComment:'ARCHIVED MANAGER',evaluatorComment:'ARCHIVED EVALUATOR'});
const oldPhoto='data:image/jpeg;base64,QQ==';
source.missions['results:general'].photos={rear:oldPhoto,left:'data:image/jpeg;base64,Qg=='};
source.missions['results:general'].history=[{at:'2026-03-16',action:'PRIVATE CHANGE'}];
source.config.documentFuel={urban:8.7,nonUrban:6,combined:7.5};
Object.assign(source.missions['drive:'+day1],{startKm:900,endKm:990,fuelLiters:1,dailyFormDraft:{startKm:1000,endKm:1100,fuelOdometer:1000,fuelLiters:30,driver:''}});
source.mileage.drive[day1]=999; // Dashboard, PDF and Excel must prefer the saved draft over this old cache.
source.missions['drive:'+day2]={...source.missions['drive:'+day2],startKm:1400,endKm:1600,fuelOdometer:1300,fuelLiters:24};
const comparison=structuredClone(source);comparison.records[`drive:${day1}:${drive.id}`].score=10;comparison.records[`drive:${day2}:${drive.id}`].score=8;
api.open(source,v=>{saved=structuredClone(v);writes++},false);click('[data-open="results"]');await tick();assert(d.querySelector('.reference-score'));assert(d.querySelectorAll('.report-tabs [data-report-tab]').length===11);
assert.equal(d.querySelectorAll('#assessmentTabActions button').length,2);
assert.equal(d.querySelector('#assessmentTabActions [data-dashboard-excel]').textContent.trim(),'خروجی اکسل');
assert.equal(d.querySelector('[data-dashboard-pdf]').textContent.trim(),'گزارش ارزیابی');
assert.equal(d.querySelectorAll('[data-report-photo]').length,1);
assert(d.querySelector('[data-dashboard-pdf]').classList.contains('secondary'));assert(!d.querySelector('[data-dashboard-pdf]').classList.contains('primary'));
assert.equal(d.querySelector('.rd-preview img').src,oldPhoto);
assert.equal(d.querySelectorAll('table.rd-specs tbody td').length,6);
assert(!d.querySelector('.rd-grades'));
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
click('[data-classification]');
assert.equal(d.querySelectorAll('.rd-guide-dialog[open] .rd-dialog-body .rd-grades li').length,5);
assert(d.querySelector('.rd-guide-dialog[open] > header .rd-art'));
assert(d.querySelector('.rd-guide-dialog[open] > header button[aria-label]'));
assert.equal(d.querySelector('.rd-grades [aria-current]').className,w.BAMCO_DASHBOARD.model().decision);
d.querySelector('.rd-guide-dialog').remove();
for(const name of ['weighted-columns','quality-frequency','weighted-radar'])assert(d.querySelector('[data-report-chart="'+name+'"]'));assert.equal(w.BAMCO_DASHBOARD.exportCharts().length,3);
// Keep the full set of columns legible in a local scroll area, independently of print sizing.
const columnsFrame=()=>d.querySelector('[data-chart-container="weighted-columns"]');
assert.equal(columnsFrame().dir,'ltr','Start at the vertical scale even in Persian');
assert.equal(columnsFrame().tabIndex,0);
const onScreen=columnsFrame().querySelector('svg');
const fixedAxis=columnsFrame().parentElement.querySelector('.rd-column-axis');
assert(fixedAxis&&!columnsFrame().contains(fixedAxis));
assert.equal(fixedAxis.querySelectorAll('text').length,6);
assert.equal(onScreen.querySelectorAll(':scope > text').length,0);
const chartWidth=Number(onScreen.getAttribute('viewBox').split(' ')[2]);
assert.equal(columnsFrame().style.getPropertyValue('--column-width'),chartWidth+'px');
assert(chartWidth>=onScreen.querySelectorAll('[data-report-detail]').length*110);
const printColumns=w.BAMCO_DASHBOARD.exportCharts(false)[0].svg;
{
 const charts=w.BAMCO_REPORT_CHARTS;
 const input=Object.freeze([null,26,80,0,80,26.01].map((visual,i)=>({id:'C'+(i+1),name:'Test '+i,visual})));
 const order=el=>Array.from(el.querySelectorAll('g[data-report-detail]'),g=>g.getAttribute('data-report-detail'));
 const parse=svg=>new w.DOMParser().parseFromString(svg,'image/svg+xml');
 for(const screenWidth of [0,744]){
  const plot=parse(charts.columns(input,{screenWidth,label:'Performance',n:String,tx:s=>s}));
  assert.deepEqual(order(plot),['C3','C5','C6','C2','C4','C1']);
  const first=plot.querySelector('g[data-report-detail]');
  assert.equal(first.querySelector('rect').getAttribute('fill'),charts.colors[2]);
  assert.equal(first.querySelector('tspan').textContent,'Test 2');
  assert.equal(plot.querySelector('g[data-report-detail="C1"] rect'),null);
 }
 assert.deepEqual(order(onScreen),order(parse(printColumns)));
 const pdfColumns=w.BAMCO_DASHBOARD.pdfData({sections:new Set(['overview'])}).blocks.find(b=>b.part==='performance');
 assert.equal(pdfColumns.svg,printColumns);
}
assert.equal(Number(printColumns.match(/viewBox="0 0 (\d+)/)[1]),Math.max(720,100*w.BAMCO_DASHBOARD.model().rows.length+80));
columnsFrame().scrollLeft=310;
w.BAMCO_DASHBOARD.render();
assert.equal(columnsFrame().scrollLeft,310,'A dashboard refresh should not move the chart back to the first column');
assert.equal(w.BAMCO_DASHBOARD.exportCharts(false)[0].svg,printColumns);
const bars=[...d.querySelectorAll('[data-report-chart="quality-frequency"] .rd-quality-track i')];
assert.equal(bars.length,10);
assert.equal(Math.max(...bars.map(e=>parseFloat(e.style.width))),100);
const qualitySvg=w.BAMCO_DASHBOARD.exportCharts().find(c=>c.svg.includes('quality-frequency')).svg;
const qualityDoc=new w.DOMParser().parseFromString(qualitySvg,'image/svg+xml');
const qualityRects=[...qualityDoc.querySelectorAll('rect')];
for(let i=0;i<qualityRects.length;i+=2)assert.equal(qualityRects[i].getAttribute('x'),qualityRects[i+1].getAttribute('x'));
const counts=w.BAMCO_DASHBOARD.model().histogram;
bars.forEach((bar,i)=>assert.equal(parseFloat(bar.style.width),counts[i]/Math.max(...counts)*100));
// Grade drilldowns must match the plotted occurrences, including active weights.
for(let grade=1;grade<=10;grade++){
 const entries=R.qualityEntries(w.BAMCO_DASHBOARD.model(),grade),bar=d.querySelector('[data-quality-grade="'+grade+'"]');
 assert.equal(entries.length,counts[grade-1]);assert.equal(bar.tagName,'BUTTON');assert.equal(bar.getAttribute('aria-haspopup'),'dialog');
 bar.querySelector('i').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
 const modal=d.querySelector('.rd-quality-dialog[open]');assert(modal);
 assert.equal(modal.querySelectorAll('.rd-point-record').length,counts[grade-1]);
 for(const entry of entries){assert(modal.textContent.includes(entry.test.name));if(entry.note)assert(modal.textContent.includes(entry.note));}
 assert(!modal.textContent.includes('ARCHIVED MANAGER'));modal.remove();
}
assert.equal(R.qualityEntries(w.BAMCO_DASHBOARD.model(),0).length,0);
const qualityPdf=w.BAMCO_DASHBOARD.pdfData();
function checkMeters(selector,meters){
 const shown=[...d.querySelectorAll(selector)];
 assert.equal(shown.length,meters.length);
 shown.forEach((element,i)=>{
  const bar=element.querySelector('[role="progressbar"]'),{percent,value}=meters[i];
  assert.equal(element.dataset.tone,value<50?'red':value<80?'yellow':'green');
  assert.equal(bar.previousElementSibling.querySelector('b').textContent,percent);
  assert.equal(Number(bar.getAttribute('aria-valuenow')),value);
  assert.equal(parseFloat(bar.firstElementChild.style.width),value);
 });
}
checkMeters('.rd-progress',[qualityPdf.meter]);
assert.equal(qualityPdf.pct,qualityPdf.meter.percent);
click('[data-report-tab="summaryNav"]');
const summaryMeters=qualityPdf.blocks.find(b=>b.meters).meters;
assert.equal(summaryMeters.length,w.BAMCO_DASHBOARD.model().rows.length);
checkMeters('.rd-meter-summary',summaryMeters);
const summaryCards=[...d.querySelectorAll('.rd-criterion-tile')];
assert.equal(summaryCards.length,summaryMeters.length);
assert.equal(d.querySelectorAll('#rd-symbols').length,1);
for(const [i,row] of w.BAMCO_DASHBOARD.model().rows.entries()){
 const tile=summaryCards[i];
 assert.equal(tile.querySelector('button').dataset.reportDetail,row.id);
 assert.equal(tile.querySelector('use').getAttribute('href'),'#rd-art-'+row.id);
 assert.equal(qualityPdf.artwork[row.id],w.BAMCO_REPORT_ART.svg(row.id));
 assert.equal(qualityPdf.blocks.find(b=>b.kind==='criteria').criteria[i].id,row.id);
}
assert.equal(new Set(R.criteria.map(c=>w.BAMCO_REPORT_ART.svg(c.id))).size,R.criteria.length);
summaryCards[0].querySelector('button').click();
assert.equal(d.getElementById('reportDetailCriterion').value,w.BAMCO_DASHBOARD.model().rows[0].id);
assert(d.querySelector('.rd-test-grid [data-report-trend]'));
click('[data-report-tab="overview"]');
const qualityIndex=qualityPdf.blocks.findIndex(b=>b.label===w.BAMCO_DASHBOARD_TEXT.qualityTests[0]);
assert(qualityIndex>0);const qualityRows=qualityPdf.blocks[qualityIndex+1].rows;
assert.equal(qualityRows.reduce((sum,row)=>sum+R.num(row[4]),0),counts.reduce((a,b)=>a+b));
for(let grade=1;grade<=10;grade++)assert.equal(qualityRows.filter(row=>row[0]===w.BAMCO_DASHBOARD_TEXT['grade'+grade][0]).reduce((sum,row)=>sum+R.num(row[4]),0),counts[grade-1]);
assert(!d.querySelector('[data-report-chart="weighted-radar"]').textContent.includes(R.criteria.find(c=>c.id!==R.categoryId(drive)).name));
click('[data-report-tab="details"]');
const detailRows=w.BAMCO_DASHBOARD.model().rows;
assert.equal(d.getElementById('reportDetailCriterion').options.length,detailRows.length+1);
for(const row of detailRows.slice(0,2)){
 change('reportDetailCriterion',row.id);
 const shown=d.querySelectorAll('.report-criterion');
 assert.equal(shown.length,1);assert.equal(shown[0].dataset.criterionId,row.id);
 assert.equal(shown[0].tagName,'SECTION');assert(!shown[0].querySelector('summary'));assert(shown[0].querySelector('.report-sub'));
}
change('reportDetailCriterion','');
assert.equal(d.querySelectorAll('.report-criterion').length,detailRows.length);
assert(!/سوابق تغییرات|PRIVATE CHANGE/.test(d.querySelector('.report-content').textContent));
click('[data-report-tab="pointSummary"]');assert.equal(d.querySelectorAll('[data-point-band]').length,3);
assert(!d.querySelector('[data-point-band]').textContent.includes('KEEP USER TEXT'));
const bandCount=()=>Array.from(d.querySelectorAll('.rd-band-chart div>b'),e=>R.num(e.textContent));
assert.deepEqual(bandCount(),[4,3,0]);
assert(d.querySelector('[data-point-basis=scores][aria-pressed=true]'));
assert(!d.querySelector('.rd-low'));
click('[data-point-basis=subcriteria]');
const uniqueSubs=[...d.querySelectorAll('.rd-bands li')].map(li=>li.closest('article').querySelector('b button span').textContent+'|'+li.querySelector('button span').textContent);
assert.equal(new Set(uniqueSubs).size,uniqueSubs.length);
assert.equal(bandCount().reduce((a,b)=>a+b,0),uniqueSubs.length);
assert.deepEqual(Array.from(w.BAMCO_DASHBOARD.pdfData({sections:new Set(['points'])}).blocks.find(b=>b.kind==='bandChart').groups,g=>g.count),bandCount());
click('[data-point-basis=scores]');
const shownSubs=[...d.querySelectorAll('.rd-bands li')].map(li=>li.closest('[data-point-band]').dataset.pointBand+'|'+li.closest('article').querySelector('b button span').textContent+'|'+li.querySelector('button span').textContent);
assert(shownSubs.length>0);assert.equal(new Set(shownSubs).size,shownSubs.length);
for(const excluded of ['KEEP USER TEXT','FORM NOTE','INSPECTION NOTE','USER ADDED'])assert(!d.querySelector('.rd-bands').textContent.includes(excluded));
// All visible group and subcriterion buttons open their own recorded test evidence.
const groupLinks=[...d.querySelectorAll('[data-point-group]')];
for(const link of groupLinks){
 link.click();const modal=d.querySelector('.rd-point-dialog[open]');assert(modal);
 assert.equal(modal.getAttribute('aria-label'),link.querySelector('span').textContent);
 assert.equal(modal.querySelectorAll('.rd-point-record').length,R.num(link.querySelector('bdi').textContent));
 for(const item of modal.querySelectorAll('.rd-point-score'))assert(item.classList.contains(link.closest('[data-point-band]').dataset.pointBand));
 assert(modal.querySelector('.rd-point-record h3'));assert(modal.querySelector('.rd-point-score'));
 assert(!modal.textContent.includes('ARCHIVED MANAGER'));modal.remove();
}
const subLink=groupLinks.find(link=>link.closest('li')&&link.closest('[data-point-band=strength]')&&link.querySelector('span').textContent===drive.sub);
assert(subLink);subLink.click();assert(d.querySelector('.rd-point-dialog').textContent.includes('KEEP USER TEXT'));d.querySelector('.rd-point-dialog').remove();
click('[data-report-tab="feedback"]');
const dailyNotes=()=>d.querySelector('.dailyNotes').textContent,testNotes=()=>d.querySelector('.testNotes').textContent;
for(const note of ['FORM NOTE','INSPECTION NOTE']){assert(dailyNotes().includes(note));assert(!testNotes().includes(note))}
for(const note of ['KEEP USER TEXT','CUSTOM NOTE']){assert(testNotes().includes(note));assert(!dailyNotes().includes(note))}
assert(!d.querySelector('#reportDetailsForm'));assert(!/نظر نهایی|ARCHIVED/.test(d.querySelector('.report-content').textContent));
assert(!d.querySelector('#reportCategory option[value="daily"]'));
change('reportCategory',R.criteria.find(c=>c.id!==R.categoryId(drive)).id);
assert(!testNotes().includes('KEEP USER TEXT'));assert(dailyNotes().includes('FORM NOTE'));
change('reportCategory',R.categoryId(drive));change('reportDay',String(day1));
assert(testNotes().includes('KEEP USER TEXT'));assert(dailyNotes().includes('INSPECTION NOTE'));
if(day1!==2)assert(!testNotes().includes('CUSTOM NOTE'));
change('reportDay','');change('reportTrendRoute',R.routeKind(otherDay));assert(dailyNotes().includes('OTHER ROAD'));
assert(!testNotes().includes('KEEP USER TEXT'));assert(!dailyNotes().includes('FORM NOTE'));
click('[data-report-tab="fuel"]');
const displayedFuel=[...d.querySelectorAll('.rd-fuel .report-metric strong')].map(e=>R.num(e.textContent));
assert.deepEqual(displayedFuel,[600,2,54,9]);
assert(!d.querySelector('.rd-fuel-phases,[data-phase].rd-fuel-tag'));
assert(d.querySelector('.rd-fuel-efficiency').textContent.includes('مصرف ترکیبی'));
assert.deepEqual([...d.querySelectorAll('.rd-fuel-range strong')].map(e=>R.num(e.textContent)),[1000,1600]);
assert.equal(d.querySelectorAll('.rd-fuel-log tbody tr').length,2);
assert.equal(d.querySelectorAll('.rd-fuel-log th').length,6);
assert.equal(d.querySelectorAll('.rd-fuel-day .rd-art').length,2);
const fuelPdf=w.BAMCO_DASHBOARD.pdfData().blocks;
assert.equal(d.querySelectorAll('.rd-fuel-symbol svg').length,4);
assert.equal(d.querySelectorAll('.spec-fuel article .spec-fuel-icon>svg').length,3);
assert.deepEqual([...d.querySelectorAll('.spec-fuel article strong')].map(e=>R.num(e.textContent)),[8.7,6,7.5]);
assert(fuelPdf.some(b=>b.kind==='metrics'&&b.heads[0]==='شهری'&&R.num(b.rows[0][2])===7.5));
const topFuel=fuelPdf.find(b=>b.kind==='metrics');
assert.deepEqual(Array.from(topFuel.rows[0],R.num),displayedFuel);
assert(topFuel.heads.at(-1).includes('مصرف ترکیبی'));
assert.deepEqual(Array.from(fuelPdf.find(b=>b.kind==='fuelRange').rows[0],R.num),[1000,1600]);
assert(!fuelPdf.some(b=>b.phases||b.heads?.includes('فاز بازه')));
assert.equal(fuelPdf.find(b=>b.heads?.includes('حجم (لیتر)')).rows.length,2);
click('[data-report-tab="routes"]');
const routeRows=[...d.querySelector('.rd-grid-types').querySelectorAll('.rd-trip')].map(card=>[card.querySelector('h3').textContent,R.num(card.querySelector('dd').textContent)]);
assert.equal(routeRows.find(r=>r[0]==='شهری')[1],1800);
assert.equal(routeRows.find(r=>r[0]==='جاده برون‌شهری')[1],445);
assert(!d.querySelector('.rd-route-list table,.rd-journey table'));
const tripCards=[...d.querySelector('.rd-grid-routes').querySelectorAll('article')];
assert(tripCards.length>0);
const routeProgram=tripCards.map(tile=>{
 const val=sel=>tile.querySelector(sel).textContent;
 assert(tile.querySelector('.rd-trip-art svg[viewBox="0 0 180 208"]'));
 assert(parseFloat(tile.querySelector('.rd-trip-progress i').style.width)<=100);
 return [val('h3'),val('.rd-trip-type'),val('.rd-day-badge'),...[...tile.querySelectorAll('dd')].map(e=>e.textContent),val('.rd-trip-progress bdi')];
});
const firstDay=d.querySelector('svg [data-mileage="drive"]');
assert(firstDay&&d.querySelector('.rd-grid-types .rd-trip-art svg'));
const dayCard=d.querySelector('.rd-grid-days button[data-mileage="drive"]');
dayCard.click();
assert(d.querySelector('.rd-dialog[open] dl').textContent.includes('پیمایش ثبت‌شده'));
d.querySelector('.rd-dialog[open]').remove();
firstDay.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
assert(d.querySelector('.rd-dialog[open] dl').textContent.includes('پیمایش ثبت‌شده'));
d.querySelector('.rd-dialog[open]').remove();
const exported=w.BAMCO_DASHBOARD.reportSheets();assert.equal(exported.find(s=>s.name==='Drive routes').rows.slice(1).reduce((sum,row)=>sum+(Number(row[3])||0),0),300,'Excel route totals include draft values instead of stale cached mileage');assert(exported.some(s=>s.name==='Drive routes'));assert(exported.find(s=>s.name==='Test records').rows.length===8);assert(api.buildExcelReport(exported).size>10000);
w.Blob=Blob;const Excel=require('exceljs'),workbookBlob=await w.BAMCO_REPORT_EXPORT.build(Excel,JSON.parse(JSON.stringify(exported)),[],{rtl:true}),roundtrip=new Excel.Workbook();await roundtrip.xlsx.load(await workbookBlob.arrayBuffer());assert.equal(roundtrip.getWorksheet('Point groups').columnCount,5);
assert.equal(roundtrip.getWorksheet('Point groups').rowCount,shownSubs.length+1);
assert(!roundtrip.getWorksheet('Comments'));
assert(JSON.stringify(roundtrip.getWorksheet('Daily notes').getSheetValues()).includes('INSPECTION NOTE'));
assert(JSON.stringify(roundtrip.getWorksheet('Test notes').getSheetValues()).includes('KEEP USER TEXT'));
assert(!roundtrip.getWorksheet('Change log'));assert(roundtrip.getWorksheet('Charts'));assert.equal(roundtrip.getWorksheet('Test records').rowCount,8);
click('[data-report-tab="trends"]');
assert(d.querySelector('button#reportTrendTest'));
assert(d.querySelector('section.rd-records table'));assert(!d.querySelector('details.rd-records, .rd-records summary'));
click('#reportTrendTest');
const query=d.getElementById('reportTrendSearch');
assert.equal(d.activeElement,query);
const key=key=>query.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
key('Escape');assert(d.querySelector('.rd-menu').hidden);
click('#reportTrendTest');
query.value=drive.id;query.dispatchEvent(new w.Event('input',{bubbles:true}));
const match=[...d.querySelectorAll('#rdTestList [role=option]')].find(o=>o.dataset.key==='drive:'+drive.id);
assert(match);
for(let i=0;i<d.querySelectorAll('#rdTestList [role=option]').length;i++){
 key('ArrowDown');if(query.getAttribute('aria-activedescendant')===match.id)break;
}
key('Enter');
assert(d.querySelector('.rd-menu').hidden);
assert.equal(d.querySelector('#reportTrendTest span').textContent,drive.name);
assert(d.querySelector('.report-line-chart svg'));assert(d.querySelector('.report-content').textContent.includes('KEEP USER TEXT'));
assert.equal(d.querySelector('.rd-records').tagName,'SECTION');assert.equal(d.querySelectorAll('.rd-records tbody tr').length,2);
d.querySelector('[data-point]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));assert(d.querySelector('.rd-dialog[open]').textContent.includes('KEEP USER TEXT'));d.querySelector('.rd-dialog').remove();
change('reportDay',String(day1));change('reportCategory',R.categoryId(drive));change('reportTrendRoute',R.routeKind(api.drivePlan().find(d=>d.day===day1)));
assert(d.querySelector('[data-point]'));const pdf=w.BAMCO_DASHBOARD.pdfData();
assert.equal(pdf.pictures.length,1);assert.equal(pdf.pictures[0][1],oldPhoto);
assert.equal(pdf.subtitle,'گزارش ارزیابی');
const chapters=Array.from(pdf.blocks).filter(b=>b.section).map(b=>b.section);
assert.deepEqual(chapters,['overview','equipment','summary','details','trends','points','notes','technical','compare','fuel','routes','quality','records']);
assert(!pdf.reportLabels.executiveSummary&&!pdf.executive);
assert.equal(pdf.reportLabels.contents,'فهرست گزارش');
const expectedGroups=w.BAMCO_DASHBOARD.model().pointBands;
assert.deepEqual(Array.from(pdf.blocks.find(b=>b.kind==='bandChart').groups,g=>g.count),Object.values(expectedGroups).map(entries=>entries.length));
assert(pdf.blocks.find(b=>b.kind==='analysis').heads.length===6);
assert(!pdf.blocks.some(b=>b.section==='prompt'));
assert.deepEqual(Object.keys(pdf.roads).sort(),['hot','mountain','offroad','rural','urban']);
for(const [id,art] of Object.entries(pdf.roads))assert(art.svg.includes(api.phaseIllustration({routeId:id}).icon.split('>')[1]+'>'));
assert.equal(pdf.blocks.find(b=>b.kind==='roadPanels').panels.length,routeRows.length);
const pdfTrips=pdf.blocks.find(b=>b.group==='routes');
assert.equal(pdfTrips.panels.length,routeProgram.length);
for(const [i,row] of pdfTrips.rows.entries()){
 const {kind,dayLabel}=pdfTrips.panels[i];
 assert(pdf.roads[kind].scene.includes('viewBox="0 0 180 208"'));
 assert.deepEqual([row[0],row[1],dayLabel,...row.slice(3)],routeProgram[i]);
}
assert.equal(pdf.blocks.find(b=>b.group==='days').panels.length,api.drivePlan().length);
assert(pdf.blocks.some(b=>b.svg?.includes('پیمایش روزانه و هدف برنامه')));
assert(pdf.blocks.some(b=>b.kind==='bandChart'));
assert(pdf.blocks.find(b=>b.criteria).criteria.every(a=>a.path));
assert(chapters.every(ch=>pdf.chapterArt[ch]?.path));

const pdfGroups=Array.from(pdf.blocks).filter(b=>b.band&&b.criteria);
assert.deepEqual(pdfGroups.map(b=>b.band),['strength','review','weakness']);
assert(pdfGroups.every(b=>b.heads.length===4&&b.rows.every(r=>r.length===4||r.length===1)));
assert(pdf.blocks.some(b=>b.band&&b.proseColumn===4&&b.rows.some(r=>r.length===5)));
assert(pdf.blocks.some(b=>b.svg?.includes('weighted-subcriteria-')));
assert(pdf.blocks.some(b=>b.svg?.includes('data-report-chart="trend"')));
assert(!/سوابق تغییرات|PRIVATE CHANGE/.test(JSON.stringify(pdf.blocks)));
assert(pdf.blocks.some(b=>b.label===w.BAMCO_DASHBOARD_TEXT.records[0]));
const sectionRows=key=>JSON.stringify(pdf.blocks[pdf.blocks.findIndex(b=>b.label===w.BAMCO_DASHBOARD_TEXT[key][0])+1].rows);
assert(sectionRows('dailyNotes').includes('INSPECTION NOTE'));assert(!sectionRows('dailyNotes').includes('KEEP USER TEXT'));
assert(sectionRows('testNotes').includes('KEEP USER TEXT'));assert(!sectionRows('testNotes').includes('FORM NOTE'));
assert(!/نظر نهایی|ARCHIVED/.test(JSON.stringify(pdf.blocks)));
assert(pdf.blocks.some(b=>b.heads&&b.rows.length===7),'PDF includes observations outside the current filter');
click('[data-report-tab="compare"]');await tick();
assert.equal(d.querySelector('.rd-compare-toolbar b').textContent,w.BAMCO_DASHBOARD_TEXT.closed[0]);
assert(d.querySelector('[data-compare-id="B"]'));assert(!d.querySelector('[data-compare-id="A"]'));assert(!d.querySelector('[data-compare-id="X"]'));d.querySelector('[data-compare-id="B"]').click();click('[data-case-compare]');await tick();assert.equal(d.querySelectorAll('.report-compare-cards article').length,2);click('[data-radar-mode="separate"]');assert.equal(writes,0,'reports and comparison must not write');
checkMeters('.rd-meter-compare',w.BAMCO_DASHBOARD.pdfData().blocks.find(b=>b.meters&&b.heads.length===3).meters);
assert(d.querySelector('[data-report-chart="comparison-criterion-columns"]'));assert.equal(d.querySelectorAll('[data-report-chart="comparison-radar-separate"]').length,2);click('[data-radar-mode="overlap"]');assert(d.querySelector('[data-report-chart="comparison-radar-overlay"]'));assert.equal(w.BAMCO_DASHBOARD.exportCharts().length,7);click('button[data-compare-detail]');assert(d.querySelector('[data-report-chart="comparison-test-columns"]'));assert(w.BAMCO_DASHBOARD.exportCharts().some(c=>c.svg.includes('comparison-test-columns')));click('[data-compare-back]');
click('[data-report-tab="technical"]');assert(!d.querySelector('a[href="https://chatgpt.com/"]'));
assert.equal(d.querySelectorAll('.report-content button').length,1);
const reviewExcel='[data-review-excel=technical]';
assert(!d.querySelector(reviewExcel),'Do not offer a workbook until the review exists');
assert(d.querySelector('.rd-studio use[href="#rd-art-technical"]'));
assert.equal(d.querySelector('[data-ai-run]').textContent,'تحلیل');const payload=w.BAMCO_DASHBOARD.analysisPayload();assert.equal(payload.version,4);assert(!JSON.stringify(payload).includes('ARCHIVED'));assert.equal(payload.criteria.flatMap(c=>c.subgroups.flatMap(s=>s.items)).length,7);assert.equal(payload.photos.length,2);assert.equal(payload.photos[0].src,oldPhoto);assert(payload.dailyForms.some(day=>day.fields.some(f=>f.value==='FORM NOTE')));assert(payload.dailyForms.some(day=>day.checklist.some(f=>f.value==='INSPECTION NOTE')));assert(payload.vehicle.specifications.length);assert(!payload.criteria.some(c=>c.subgroups.some(sub=>sub.items.some(e=>e.route==='rural'))));assert(!w.BAMCO_DASHBOARD.validReport({suggestions:[]}));
// A missing bank prompt blocks inference instead of silently using an embedded default.
const workingRpc=w.BAMCO_PORTAL.rpc;w.BAMCO_PORTAL.rpc=async()=>({data:null});
click('[data-report-tab="feedback"]');click('[data-report-tab="technical"]');await tick();
assert(d.querySelector('[data-ai-run]').disabled);assert.equal(d.querySelector('#rdPrompt').value,'');
assert(d.querySelector('[data-prompt-reload]'));w.BAMCO_PORTAL.rpc=workingRpc;
click('[data-prompt-reload]');await tick();assert.equal(d.querySelector('#rdPrompt').value,'Analyse recorded answers.');assert(!d.querySelector('.rd-prompt-hint'));
const report={suggestions:Array.from({length:5},(_,i)=>({improvementOpportunity:'Opportunity '+i,linkedResultsReasoning:'Evidence',probableCauses:['Possible'],diagnosticTest:'Diagnostic',correctiveActionIfConfirmed:'Conditional'}))};
w.fetch=async(url,options)=>{assert(url.endsWith('/vehicle-technical-review'));assert(JSON.parse(options.body).criteria.length);assert.equal(JSON.parse(options.body).bankPromptId,'prompt-fixture');assert(!Object.hasOwn(JSON.parse(options.body),'prompt'));return {ok:true,json:async()=>({ok:true,report})}};
await tick();assert(d.querySelector('#rdPrompt').readOnly);d.querySelector('#rdPrompt').value='Attempted local edit';d.querySelector('#rdPrompt').dispatchEvent(new w.Event('input',{bubbles:true}));assert(!d.querySelector('[data-ai-run]').disabled);click('[data-ai-run]');await tick();assert(saved.missions['results:general'].technicalReview);assert.equal(saved.missions['results:general'].technicalReview.prompt,'Analyse recorded answers.');assert(!d.querySelector('[data-ai-export]'));
assert.equal(d.querySelector('.report-content .result-table tbody').rows.length,5);
assert(!JSON.stringify(w.BAMCO_DASHBOARD.pdfData()).includes('Analyse recorded answers.'),'Saved prompts remain in the editor only');
assert.equal(d.querySelectorAll('.report-content button').length,2);
assert.equal(d.querySelector(reviewExcel).textContent,'');assert.equal(d.querySelector(reviewExcel).getAttribute('aria-label'),'خروجی اکسل');assert(d.querySelector(reviewExcel+' svg'));

// A rerun leaves the previous result visible until a complete replacement is saved.
const successfulFetch=w.fetch;
let rejectReview;
w.fetch=()=>new Promise(resolve=>{rejectReview=()=>resolve({ok:false,json:async()=>({ok:false,error:'offline'})})});
click('[data-ai-run]');await tick();
assert(d.querySelector(reviewExcel));assert(d.querySelector('.rd-analysis-table').textContent.includes('Opportunity 0'));
rejectReview();await tick();
assert(d.querySelector('.rd-analysis-table').textContent.includes('Opportunity 0'));
click('[data-report-tab="feedback"]');click('[data-report-tab="technical"]');await tick();
assert(d.querySelector(reviewExcel));assert.equal(d.querySelectorAll('.rd-analysis-table tbody tr').length,5);
w.fetch=successfulFetch;
// A failed local Excel load should keep the result and allow a fresh download.
const oldExcel=w.BAMCO_EXCEL;
w.BAMCO_EXCEL={load:async()=>{throw Error('offline')}};
click(reviewExcel);await tick();
assert.match(d.querySelector('.rd-review-caption [role=status]').textContent,/اکسل/);
assert(!d.querySelector(reviewExcel).disabled);
assert.equal(d.querySelector('.report-content .result-table tbody').rows.length,5);
w.BAMCO_EXCEL=oldExcel;
// Replace the cover without deleting prior photos or including them as extra pages.
click('[data-report-tab="overview"]');
const newPhoto='data:image/jpeg;base64,Qw==',upload=d.querySelector('[data-report-photo]');
const OriginalImage=w.Image,canvas=w.HTMLCanvasElement.prototype;
const {getContext,toDataURL}=canvas;
w.Image=class {width=1200;height=900;set src(value){this.onload()}};
canvas.getContext=()=>({fillRect(){},drawImage(){}});
canvas.toDataURL=()=>newPhoto;
Object.defineProperty(upload,'files',{value:[new w.File(['fixture'],'sample.png',{type:'image/png'})]});
upload.dispatchEvent(new w.Event('change',{bubbles:true}));
await api.waitForImages();await tick();
canvas.getContext=getContext;canvas.toDataURL=toDataURL;w.Image=OriginalImage;
assert.equal(saved.missions['results:general'].photos.rear,oldPhoto);
assert.equal(saved.missions['results:general'].managerComment,'ARCHIVED MANAGER');
assert.equal(saved.records[`drive:${day1}:${drive.id}`].score,8);
assert.equal(saved.missions['results:general'].photos.cover,newPhoto);
assert.equal(d.querySelector('.rd-preview img').src,newPhoto);
assert.equal(w.BAMCO_DASHBOARD.pdfData().pictures[0][1],newPhoto);
// No writes in a completed/read-only assessment; AI can be inspected without saving.
api.open(source,()=>{throw Error('readonly write')},true);click('[data-open="results"]');assert(!d.querySelector('[data-report-photo]'));assert(d.querySelector('.rd-preview img'));click('[data-report-tab="technical"]');await tick();click('[data-ai-run]');await tick();assert(!d.querySelector('[data-ai-export]'));
assert.equal(d.querySelector('.report-content .result-table tbody').rows.length,5);
assert(!JSON.stringify(w.BAMCO_DASHBOARD.pdfData()).includes('Analyse recorded answers.'),'Saved prompts remain in the editor only');
assert.equal(d.querySelectorAll('.report-content button').length,2);
assert.equal(d.querySelector(reviewExcel).textContent,'');assert.equal(d.querySelector(reviewExcel).getAttribute('aria-label'),'خروجی اکسل');assert(d.querySelector(reviewExcel+' svg'));
click('[data-report-tab="feedback"]');assert(!d.querySelector('#reportDetailsForm'));assert(dailyNotes().includes('FORM NOTE'));assert(testNotes().includes('KEEP USER TEXT'));
// Late comparison responses must not cross assessment boundaries.
let resolve;w.BAMCO_CASES.listCompleted=()=>new Promise(r=>resolve=r);click('[data-report-tab="compare"]');click('[data-case-refresh]');await tick();current='C';api.open(source,()=>{},false);click('[data-open="results"]');resolve([{id:'LEAK',title:'OLD CASE'}]);await tick();click('[data-report-tab="compare"]');assert(!d.querySelector('[data-compare-id="LEAK"]'));resolve([]);await tick();
// All new screens translate, while user-supplied notes remain untouched.
for(const language of ['en','zh']){w.BAMCO_I18N.setLanguage(language);await tick();for(const condition of new Set(Object.values(w.BAMCO_WORKBOOK.tests).flatMap(t=>t.loads)))assert(!/[\u0600-\u06ff]/.test(w.BAMCO_I18N.text(condition)),condition);for(const tab of ['overview','summaryNav','details','trends','compare','technical','feedback','pointSummary','fuel','routes']){click('[data-report-tab="'+tab+'"]');await tick();w.BAMCO_I18N.apply();const walker=d.createTreeWalker(d.getElementById('assessmentDashboard'),4);let node,bad=[];while(node=walker.nextNode())if(!node.parentElement.closest('.report-user-text,textarea,input,[hidden]')&&/[\u0621-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]/.test(node.nodeValue))bad.push(node.nodeValue);assert.deepEqual(bad,[],language+' '+tab);assert.equal(d.documentElement.dir,'ltr')}}
w.BAMCO_I18N.setLanguage('fa');api.open(source,()=>{},false);click('[data-open="supplementary"]');assert(d.getElementById('questionsPanel').lastElementChild.classList.contains('static-test-builder'));assert(!d.getElementById('questionsPanel').textContent.includes('حالت بار'));assert(d.getElementById('pageTitle').textContent.includes('بررسی استاتیک'));
api.open(source,()=>{},false);click('[data-open="drive"]');click('[data-day="'+day1+'"]');click('[data-daysection="scores"]');assert(!d.getElementById('questionsPanel').textContent.includes('حالت بار'));
api.open(source,()=>{},false);click('[data-open="durability"]');click('[data-day="1"]');click('[data-daysection="scores"]');const shown=api.currentTests();for(const test of shown.slice(0,12)){const expected=w.BAMCO_WORKBOOK.tests[test.sourceId].loads.join(' / '),question=d.getElementById('q-'+test.id);if(question&&expected)assert([...question.querySelectorAll('dd')].some(e=>e.textContent===expected));}

for(const mode of ['drive','durability','supplementary','comprehensive']){
 api.open(source,()=>{throw Error('Navigation must not save evaluation data')},false);
 click('[data-open="assessmentTypes"]');click('[data-open="'+mode+'Menu"]');
 click('[data-module-dashboard="'+mode+'"]');
 assert.equal(api.reportMode(),mode);
 assert(w.BAMCO_DASHBOARD.model().entries.every(entry=>entry.tab===mode));
 assert.equal(w.BAMCO_DASHBOARD.model().total,R.build(api.snapshot(),{mode}).total);
 assert(!d.getElementById('reportMode'));
 assert.equal(d.getElementById('backModulesBtn').dataset.open,mode+'Menu');
 click('#backModulesBtn');
 assert(d.querySelector('[data-module-dashboard="'+mode+'"]'));
}
// Inventory selections belong to a case, including mixed/legacy cases.
const inventory=w.BAMCO_EQUIPMENT_CATALOG.flatMap(g=>g.items);
assert.equal(inventory.length,766);
assert.equal(new Set(inventory.map(r=>r[0])).size,766);
assert(inventory.every(([id,fa,en,zh])=>/^[FA]\d{3}$/.test(id)&&fa&&en&&zh));
const selectItem=(id,state)=>d.querySelector(`[data-eq-id="${id}"][value="${state}"]`);
const equipmentKey='equipment:general';
for(const type of ['drive','durability','static','comprehensive',null]){
 let record;
 api.open({setupComplete:false,missions:{'drive:1':{date:'1405/01/01'}}},s=>record=structuredClone(s),false,()=>true,type);
 click('[data-open="equipment"]');
 assert.equal(d.body.dataset.view,'equipment');
 assert.equal(d.querySelectorAll('.eq-section').length,55);
 assert(!selectItem('F001','present').checked);
 selectItem('F001','optional').click();assert.equal(record.missions[equipmentKey].F001,'optional');
 selectItem('F001','present').click();assert(!selectItem('F001','optional').checked);
 selectItem('F002','present').click();
 selectItem('F002','required').click();
 assert(!selectItem('F002','present').checked);
 selectItem('F003','required').click();
 selectItem('F003','required').click();
 click('[data-eq-kind="A"]');
 const query=d.querySelector('[data-eq-query]');
 query.value='A۲۲۰';query.dispatchEvent(new w.Event('input',{bubbles:true}));
 selectItem('A220','required').click();
 let verified=false;
 w.BAMCO_CASES.confirmSave=async()=>{verified=true;return false};
 click('#saveEquipment');await tick();
 assert(verified);assert(!d.querySelector('#saveEquipment').disabled);
 const failure=d.querySelector('#toast').textContent;
 w.BAMCO_CASES.confirmSave=async()=>true;
 click('#saveEquipment');await tick();
 assert.notEqual(d.querySelector('#toast').textContent,failure);
 delete w.BAMCO_CASES.confirmSave;
 assert.deepEqual(record.missions[equipmentKey],{F001:'present',F002:'required',A220:'required'});
 assert.equal(record.missions['drive:1'].date,'1405/01/01');
 record.setupComplete=true;
 api.open(record,()=>assert.fail('Locked case was edited'),true,()=>true,type);
 click('[data-open="equipment"]');
 assert(selectItem('F001','present').checked);
 assert(selectItem('F001','present').disabled);
 assert(!d.querySelector('#saveEquipment'));
 click('#backModulesBtn');
 if(type)click('[data-module-dashboard]');else click('[data-open="results"]');
 click('[data-show-equipment]');
 assert.equal(d.querySelectorAll('.eq-results .eq-present li').length,1);
 assert.equal(d.querySelectorAll('.eq-results .eq-required li').length,2);
 const report=w.BAMCO_DASHBOARD.pdfData();
 assert.deepEqual(Array.from(report.blocks.filter(b=>b.equipmentState),b=>b.rows.length),[1,2]);
 assert(!JSON.stringify(report.blocks.filter(b=>b.equipmentState)).includes(inventory[2][1]));
}
// Existing results users retain the case grant until it is explicitly disabled.
api.open({setupComplete:true},()=>{},false,k=>k==='results','drive');
click('[data-open="equipment"]');
assert(!selectItem('F001','present').disabled);
assert(!selectItem('F001','present').checked);
assert.equal(w.BAMCO_EQUIPMENT.report().length,0);
api.open({setupComplete:true},()=>assert.fail('Archived results edited'),true,k=>k==='results','drive');
click('[data-open="equipment"]');
assert(selectItem('F001','present').disabled);
api.open({setupComplete:true},()=>assert.fail('Explicit denial edited'),false,k=>['results','equipment-custom'].includes(k),'drive');
assert(!d.querySelector('[data-open="equipment"]'));
// Decision thresholds use the exact weighted score, including 60 in E.
for(const [score,id] of [[null,'unrated'],[0,'reject'],[60,'reject'],[60.0001,'revise'],[69.999,'revise'],[70,'conditional'],[79.99,'conditional'],[80,'pass'],[89.99,'pass'],[90,'approval'],[100,'approval']])assert.equal(R.decision(score),id);
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
w.eval(fs.readFileSync('question-review.js','utf8'));
const record1='drive:'+day1+':'+drive.id,record2='drive:'+day2+':'+drive.id;
let submitted;
const startReview=(snap,locked=false)=>{
 api.open(structuredClone(snap),v=>{submitted=structuredClone(v)},locked,()=>true,'drive');
 assert(!d.querySelector('#finalReview'));
 click('[data-open="drive"]');
 assert(!d.querySelector('#finalReview'));
 click('#backModulesBtn');click('#caseTools #caseReview');
 assert(d.querySelector('#caseToolPage > section#frReview'));
};
const reviewSearch=value=>{
 const input=d.querySelector('#frReview input');input.value=value;input.dispatchEvent(new w.Event('input',{bubbles:true}));
};
startReview(source);
const before=R.build(api.snapshot(),{mode:'drive'});
const progress=()=>api.progressSections()[0].days.find(day=>day.day===day1).scores;
const prev=progress(),ctx=api.reviewContext();
reviewSearch('KEEP USER TEXT');assert.equal(d.querySelectorAll('[data-fr-row]').length,1);
click('[data-fr-remove]');click('[data-fr-cancel]');assert(!submitted);
click('[data-fr-remove]');click('[data-fr-confirm]');
assert.equal(progress().total,prev.total-1);assert.equal(progress().answered,prev.answered-1);
const result=R.build(submitted,{mode:'drive'});
assert.equal(result.total,before.total-1);assert.equal(result.answered,before.answered-1);
assert(!result.observations.some(o=>o.recordKey===record1));assert(result.entries.some(o=>o.recordKey===record2&&o.score===4));
assert.equal(result.units.find(u=>u.key==='drive:'+drive.id).avg,4);
assert.equal(submitted.records[record1].note,'KEEP USER TEXT');
click('#backModulesBtn');
api.openDashboard('drive');assert(!d.querySelector('#finalReview'));
const updatedPdf=w.BAMCO_DASHBOARD.pdfData();
assert(!JSON.stringify(updatedPdf).includes('KEEP USER TEXT'));
assert.equal(updatedPdf.bands.length,5);
for(const [i,l] of [...'ABCDE'].entries())assert(updatedPdf.bands[i][1].includes(l));
startReview(submitted);
assert(!ctx.valid());assert.equal(ctx.rows().length,0);
reviewSearch(drive.name);click('[data-fr-status=answered]');click('[data-fr-score="9"]');
assert.equal(submitted.records[record2].score,9);assert.equal(submitted.records[record1].score,8);
click('[data-fr-status=removed]');assert.equal(d.querySelectorAll('[data-fr-row]').length,1);
click('[data-fr-undo]');assert(!api.excluded('drive:'+day1,drive.id));assert.equal(progress().total,prev.total);
assert.equal(R.build(submitted,{mode:'drive'}).units.find(u=>u.key==='drive:'+drive.id).avg,8.5);
click('[data-fr-status=all]');reviewSearch('KEEP USER TEXT');
const writeNote=value=>{
 const field=d.querySelector('[data-fr-note]');field.value=value;
 field.dispatchEvent(new w.Event('input',{bubbles:true}));
};
assert.equal(d.querySelector('[data-fr-note]').value,'KEEP USER TEXT');
assert(!d.querySelector('.fr-rate strong'));
writeNote('Updated note');reviewSearch('Updated note');
assert.equal(submitted.records[record1].note,'Updated note');assert.equal(submitted.records[record1].score,8);
assert.equal(d.querySelectorAll('[data-fr-row]').length,1);
reviewSearch('CUSTOM NOTE');writeNote('Edited extra');click('[data-fr-score="3"]');
assert.equal(submitted.missions['drive:2'].customTests[0].note,'Edited extra');
reviewSearch('Edited extra');
assert.equal(submitted.missions['drive:2'].customTests[0].score,3);
click('[data-fr-clear]');assert.equal(submitted.missions['drive:2'].customTests[0].score,null);
click('#backModulesBtn');startReview(submitted,true);
assert(!d.querySelector('[data-fr-score],[data-fr-remove],[data-fr-undo],[data-fr-note]'));
click('#backModulesBtn');api.home();
{
 const sample=structuredClone(source);
 const dailyText='مقدار 12.50 در ٣ روز، قبلاً ۲٫۴ بود.';
 const testText='آزمون 4 در سرعت ٨٠ و 1٬000 دور';
 const itemKey='drive:'+day1+':'+drive.id;
 sample.records[itemKey].note=testText;
 Object.assign(sample.missions['drive:'+day1].dailyFormDraft,{driver:'ارزیاب 25',date:'1405/08/01',otherNotes:dailyText});
 sample.missions['drive:'+day1].simulatedReadings={startKm:'1000',endKm:1100,fuelLiters:30};
 w.BAMCO_I18N.setLanguage('fa');
 api.open(sample,()=>{},false);click('[data-open="results"]');await tick();
 click('[data-report-tab="fuel"]');
 const assertPlainReadings=sel=>{
  const section=d.querySelector(sel);
  assert(section,sel);
  assert.doesNotMatch(section.outerHTML,/simulated-reading|شبیه‌سازی|نمایشی|Simulated reading|模拟读数/);
 };
 assertPlainReadings('.report-content');
 assert.deepEqual([...d.querySelectorAll('.rd-fuel .report-metric strong')].map(e=>R.num(e.textContent)),displayedFuel);
 assert.equal(R.num(d.querySelector('.rd-fuel-log tbody td:nth-child(5)').textContent),30);
 const dashboard=w.BAMCO_DASHBOARD;
 click('[data-report-tab="feedback"]');
 const checkPersian=()=>{
  assert(dailyNotes().includes('مقدار ۱۲٫۵۰ در ۳ روز، قبلاً ۲٫۴ بود.'));
  assert(testNotes().includes('آزمون ۴ در سرعت ۸۰ و ۱٬۰۰۰ دور'));
  assert(testNotes().includes('ارزیاب ۲۵'));assert(testNotes().includes('۱۴۰۵/۰۸/۰۱'));
  assert(!/[0-9٠-٩]/.test(d.querySelector('.rd-comments').textContent));
 };
 checkPersian();
 change('reportDay',String(day1));checkPersian();change('reportDay','');
 for(const locale of ['en','zh']){
  w.BAMCO_I18N.setLanguage(locale);await tick();
  assert(testNotes().includes('آزمون 4 در سرعت 80 و 1,000 دور'));
  assert(dailyNotes().includes('مقدار 12.50 در 3 روز، قبلاً 2.4 بود.'));
  assert(!/[۰-۹٠-٩]/.test(d.querySelector('.rd-comments').textContent));
 }
 w.BAMCO_I18N.setLanguage('fa');await tick();checkPersian();
 const noteBlocks=dashboard.pdfData().blocks.filter(b=>b.kind==='notes');
 assert(noteBlocks.some(b=>b.rows.some(r=>r.at(-1).includes('آزمون ۴ در سرعت ۸۰'))));
 assert(noteBlocks.some(b=>b.rows.some(r=>r.at(-1).includes('۱۲٫۵۰ در ۳ روز'))));
 assert.equal(api.snapshot().records[itemKey].note,testText);
 const forms=dashboard.analysisPayload().dailyForms;
 assert(forms.some(f=>f.fields.some(row=>row.value===dailyText)));

 const flagged=day=>forms.find(f=>f.day===day).fields.filter(f=>f.name.includes('نمایشی'));
 assert(flagged(day1).some(f=>f.value==='30'));assert(!flagged(day2).length);
 const pdf=dashboard.pdfData().blocks;
 assert(pdf.find(b=>b.kind==='fuelRange').heads[0].includes('شبیه‌سازی'));
 assert(pdf.find(b=>b.heads?.includes('حجم (لیتر)')).rows[0][4].includes('شبیه‌سازی'));
 click('[data-report-tab="routes"]');
 assertPlainReadings('.report-content');
 const point=d.querySelector('svg [data-trip="'+day1+'"]');
 assert.doesNotMatch(point.textContent,/\*/);
 d.querySelector('.rd-grid-days [data-trip="'+day1+'"]').click();
 assertPlainReadings('.rd-dialog[open] dl');
 d.querySelector('.rd-dialog[open]').remove();
 const sheets=dashboard.reportSheets();
 assert(sheets.every(s=>!s.readingLabels));
 const bytes=await w.BAMCO_REPORT_EXPORT.build(Excel,JSON.parse(JSON.stringify(sheets)),[],{rtl:true});
 const check=new Excel.Workbook();await check.xlsx.load(await bytes.arrayBuffer());
 for(const name of ['Daily notes','Test notes'])assert.equal(check.getWorksheet(name).getCell('A2').font.name,'B Nazanin');
 const sheet=check.getWorksheet('Test records');
 const rowFor=day=>sheet.getRows(2,sheet.rowCount-1).find(r=>r.getCell(5).value===day&&r.getCell(9).value!=null);
 const km=rowFor(day1).getCell(9);
 assert.equal(km.value,100);
 assert.equal(rowFor(day2).getCell(9).value,200);
 assert.equal(rowFor(day2).getCell(10).value,300);
 for(const s of check.worksheets){
  s.eachRow(r=>r.eachCell(cell=>{
   assert.doesNotMatch(cell.numFmt||'',/نمایشی|شبیه‌سازی/);
   assert.equal(cell.note,undefined);
  }));
 }
 assert.deepEqual(structuredClone(api.snapshot().missions['drive:'+day1].simulatedReadings),sample.missions['drive:'+day1].simulatedReadings);
 api.home();
 sample.missions['readingPolicy:general']={caseId:current,driveEdits:'databaseOnly'};
 assert(!R.databaseOnlyReadings({caseId:'other',driveEdits:'databaseOnly'}));
 api.open(sample,()=>{},false);click('[data-open="results"]');await tick();
 for(const language of ['fa','en','zh']){
  w.BAMCO_I18N.setLanguage(language);await tick();
  const blocks=dashboard.pdfData().blocks;
  assert(blocks.some(b=>b.kind==='fuelRange'));
  assert(R.databaseOnlyReadings(api.snapshot().missions['readingPolicy:general']));
  const label=/[(](?:[*] )?(?:شبیه‌سازی|نمایشی|آزمایشی|Simulated|模拟)[)]/;
  assert.equal(JSON.stringify(blocks).match(label)?.[0],undefined,language);
  assert(!dashboard.analysisPayload().dailyForms.some(f=>f.fields.some(row=>label.test(row.name))));
 }
 assert.deepEqual(structuredClone(api.snapshot().missions['drive:'+day1].simulatedReadings),sample.missions['drive:'+day1].simulatedReadings);
 api.home();
}
w.BAMCO_I18N.setLanguage('en');
const measured=structuredClone(source);
Object.assign(measured.config,{body:'Off-road',bedMeasurementsMm:{cabLeft:14},bedReadingsMm:{before:{cabLeft:4.6,seatPanel:0,cabRight:452.5,cabLeftLower:0,axisLeft:30},after:{cabLeft:4.9,cabRight:451.3,cabLeftLower:0,axisLeft:60}}});
api.open(measured,()=>{},false);click('[data-open="results"]');await tick();
click('[data-report-tab="bed"]');
assert.equal(d.querySelectorAll('.bed-report .bed-line').length,7);
const bedPoint=id=>d.querySelector('.bed-report .bed-line[data-bed-row="'+id+'"]');
const bedPair=key=>d.querySelector('.bed-report [data-bed-pair="'+key+'"]');
const bedMm=el=>el.querySelector('[data-bed-mm]').textContent.trim();
const bedLevel=el=>el.getAttribute('data-bed-level');
const bedFinal=()=>bedLevel(d.querySelector('.bed-report [data-bed-final]'));
const pointIds=[1,2,3,4,5,6,7],pairKeys=['1-2','3-4','5-6'];
assert.deepEqual([...d.querySelectorAll('.bed-report .bed-line')].map(el=>Number(el.dataset.bedRow)),pointIds);
assert.deepEqual(pointIds.map(id=>bedPoint(id).querySelector('[data-sign]').textContent),['−0.27%','+6.52%','—','—','—','—','—']);
assert.deepEqual(pointIds.map(id=>bedMm(bedPoint(id))),['−1.2','+0.3','—','—','—','0','—']);
assert.deepEqual(pointIds.map(id=>bedLevel(bedPoint(id))),['2','0','','','','0','']);
assert.equal(d.querySelectorAll('.bed-report [data-bed-pair]').length,3);
assert.equal(bedPair('1-2').querySelector('[data-gap-before]').textContent,'447.9');
assert.equal(bedPair('1-2').querySelector('[data-gap-after]').textContent,'446.4');
assert.deepEqual(pairKeys.map(key=>bedMm(bedPair(key))),['1.5','—','—']);
assert.deepEqual(pairKeys.map(key=>bedLevel(bedPair(key))),['2','','']);
assert.strictEqual(bedFinal(),'','Missing readings prevent a final classification');
assert.equal(bedPoint(2).querySelector('.bed-old bdi').textContent,'14');
const bedToggle=d.querySelector('.bed-report .bed-toggle');
bedToggle.click();
assert.equal(bedToggle.getAttribute('aria-pressed'),'false');
const bedBlocks=w.BAMCO_DASHBOARD.pdfData().blocks;
bedToggle.click();
const bedIndex=bedBlocks.findIndex(b=>b.section==='bed');
assert(bedIndex>=0);
const bedEnd=bedBlocks.findIndex((b,i)=>i>bedIndex&&b.section);
const bedChapter=bedBlocks.slice(bedIndex,bedEnd);
assert.equal(bedChapter.filter(b=>b.svg).length,3);
// Each detached diagram must resolve its own image, clips and paint servers.
// The printable version always carries its arrows, including in photo mode.
for(const block of bedChapter.filter(b=>b.svg)){
 const xml=new w.DOMParser().parseFromString(block.svg,'image/svg+xml');
 assert(!xml.querySelector('parsererror,.bed-whole'));
 assert.match(xml.querySelector('image[data-bed-art]').getAttribute('href'),/rely-r8-bed\.webp/);
 assert.equal(xml.querySelectorAll('.bed-dim').length,3);
 for(const use of xml.querySelectorAll('use'))assert(xml.getElementById(use.getAttribute('href').slice(1)));
 for(const [,id] of block.svg.matchAll(/url\(#([^)]+)\)/g))assert(xml.getElementById(id));
}
const diagramLabels=bedChapter.filter(b=>b.svg).flatMap(b=>Array.from(new w.DOMParser().parseFromString(b.svg,'image/svg+xml').querySelectorAll('text'),node=>node.textContent));
assert.deepEqual([...new Set(diagramLabels)].sort(),['1','2','3','4','5','6','7']);
assert(bedChapter.some(b=>b.heads?.includes(w.BAMCO_DASHBOARD_TEXT.bedAlerts[1])));
const bedPdfPoints=bedChapter.find(b=>b.bedColumn===5).rows,bedPdfPairs=bedChapter.find(b=>b.bedColumn===4).rows;
assert.equal(bedPdfPoints.length,7);
const pointNames=['Right bed edge to cab gap','Left bed edge to cab gap','Right cargo bed-to-cab gap','Left bed-to-cab gap',
 'Cab centreline to right side of bed','Cab centreline to left side of bed','Centre of bed edge to panel behind seat'];
assert.deepStrictEqual(Array.from(bedPdfPoints,row=>row[0]),pointNames.map((name,i)=>(i+1)+' · '+name));
assert.deepStrictEqual(Array.from(bedPdfPairs,row=>row[0]),['1 ↔ 2','3 ↔ 4','5 ↔ 6']);
for(const id of pointIds){
 const pin=d.querySelector('.bed-report [data-bed-pin="'+id+'"]');
 assert.equal(pin.getAttribute('aria-controls'),bedPoint(id).id);
 assert(bedPoint(id).textContent.includes(pointNames[id-1]));
}
assert.deepStrictEqual([...d.querySelectorAll('.bed-report .bed-duo')].map(duo=>[
 ...[...duo.querySelectorAll('[data-bed-row]')].map(el=>el.dataset.bedRow),
 duo.querySelector('.bed-balance').dataset.bedPair
]),[['1','2','1-2'],['3','4','3-4'],['5','6','5-6']]);
assert.deepEqual(Array.from(bedPdfPoints,row=>row[3]),['−1.2','+0.3','—','—','—','0','—']);
assert.equal(bedPdfPoints[0][4],'−0.27%');
assert.equal(bedPdfPoints[1][6],'14');
assert.deepEqual(Array.from(bedPdfPairs,row=>row[3]),['1.5','—','—']);
// Reconcile new measurements while the dashboard is open. The first pair's
// differential displacement exceeds 2 mm although neither point does.
const completeBed=structuredClone(measured);
completeBed.config.bedReadingsMm={
 before:{cabLeft:10,seatPanel:0,cabRight:10,cabLeftMiddle:12,cabLeftLower:14,cabRightMiddle:15,cabRightLower:12},
 after:{cabLeft:11.2,seatPanel:0.7,cabRight:8.8,cabLeftMiddle:12.4,cabLeftLower:14,cabRightMiddle:16.6,cabRightLower:12}
};
api.applyReconciledSnapshot(completeBed);
assert.deepEqual(pointIds.map(id=>bedLevel(bedPoint(id))),['2','2','0','0','3','0','1']);
assert.deepEqual(pairKeys.map(key=>bedMm(bedPair(key))),['2.4','0.4','1.6']);
assert.deepEqual(pairKeys.map(key=>bedLevel(bedPair(key))),['4','0','3']);
assert.strictEqual(bedFinal(),'4');
assert.equal(d.querySelector('.bed-alerts button').dataset.bedTarget,'1-2');
click('[data-bed-target="1-2"]');
assert.equal(d.activeElement,bedPair('1-2'));
assert.equal(d.querySelector('.bed-report [data-bed-final] strong').textContent,'Unsatisfactory, root cause analysis required');
for(const [locale,expected,centre] of [
 ['fa','نامطلوب و نیازمند ریشه‌یابی','فاصله لبه اتاق بار وسط از سینی پشت صندلی'],
 ['zh','不合格，需进行根因分析','货箱边缘中点至座椅后方钣金的距离'],
 ['en','Unsatisfactory, root cause analysis required',pointNames[6]]
]){
 w.BAMCO_I18N.setLanguage(locale);await tick();
 assert.strictEqual(d.querySelector('.bed-report [data-bed-final] strong').textContent,expected);
 assert.strictEqual(bedPair('1-2').querySelector('[data-bed-status]').textContent,expected);
 assert(bedPoint(7).textContent.includes(centre));
 assert.deepEqual(pairKeys.map(key=>bedLevel(bedPair(key))),['4','0','3']);
}
const stableBed=structuredClone(completeBed);
stableBed.config.bedReadingsMm.after={...stableBed.config.bedReadingsMm.before};
api.applyReconciledSnapshot(stableBed);
assert.strictEqual(bedFinal(),'0','All warnings clear when the new readings are unchanged');
assert(pairKeys.every(key=>bedMm(bedPair(key))==='0'));
assert(!d.querySelector('.bed-alerts'));
api.applyReconciledSnapshot(measured);
assert.strictEqual(bedFinal(),'','A later partial record must not keep an old final grade');
api.home();
assert.deepEqual(errors,[]);w.close();console.log('PASS reports: route totals, daily aggregation, checkpoint trends, custom scores, weights, XLSX, completed-case comparison, persistence, readonly, stale requests, AI contract, static form placement and Excel load labels.');
})().catch(e=>{console.error(e);process.exit(1)});
