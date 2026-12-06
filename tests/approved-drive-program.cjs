const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM,VirtualConsole}=require('jsdom');
(async()=>{
 const dom=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new VirtualConsole()});
 const w=dom.window,d=w.document;w.structuredClone=structuredClone;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.fetch=async()=>{throw Error('Network must not supply the daily mileage')};
 for(const file of ['data.js','durability-planner.js','legacy-planner.js','route-map.js','workbook-metadata.js','app.js'])w.eval(fs.readFileSync(file,'utf8'));
 const expectedKm=[150,150,150,250,100,120,220,150,150,230,1000,100,100,100,200,520,520,520,270,270,300,680,150,250,100,250];
 const expectedRoutes=['تهران','تهران','تهران','تهران - قزوین','تهران - دربندسر','تهران - دیزین','دیزین - ساری','ساری','ساری','ساری - تهران','تهران - کرمان','کرمان - شهداد','کرمان - شهداد','کرمان - شهداد','کرمان - بم','بم - زاهدان','بم - زاهدان','بم - زاهدان','بم - جیرفت','بم - جیرفت','بم - یزد','یزد - تهران','تهران','تهران - قزوین','تهران - دربندسر','تهران - قم'];
 const approved=JSON.parse(fs.readFileSync('database/drive-program-2026-12-06.json','utf8'));
 assert.deepEqual(JSON.parse(JSON.stringify(w.BAMCO_DATA.driveDays)),approved.days);
 const api=w.BAMCO_ASSESSMENT,next=()=>new Promise(resolve=>setImmediate(resolve));
 const click=selector=>{require('./navigation.cjs')(d,selector);assert(d.querySelector(selector),selector);d.querySelector(selector).click()};
 const prior={setupComplete:true,config:{driveKm:6930,driveDays:[{...approved.days[0],km:17}]},records:{'drive:1:test':{score:8,note:'keep'}},mileage:{drive:{1:139},durability:{}},missions:{'drive:1':{driver:'keep'}}};
 api.setDriveSettings(approved);api.open(structuredClone(prior),()=>{},false,()=>true,'drive');
 assert.equal(api.snapshot().config.driveKm,7000);
 for(const key of ['records','mileage','missions'])assert.deepEqual(JSON.parse(JSON.stringify(api.snapshot()[key])),prior[key]);
 const plan=api.drivePlan();assert.deepEqual(Array.from(plan,p=>p.km),expectedKm);assert.deepEqual(Array.from(plan,p=>p.route),expectedRoutes);assert.equal(plan.at(-1).cum,7000);
 assert.deepEqual([1,2,3,4].map(stage=>plan.filter(p=>p.stage===stage).reduce((sum,p)=>sum+p.km,0)),[800,870,4580,750]);
 click('[data-open="setup"]');assert.equal(d.getElementById('driveKm').value,'۷۰۰۰');
 let drawn;w.BAMCO_ROUTE_BANK_TOOLS={mountRoute(host,route){drawn=route}};
 for(const p of plan){
  api.open(structuredClone(prior),()=>{},false,()=>true,'drive');click('[data-open="drive"]');
  const tile=d.querySelector('[data-day="'+p.day+'"]');assert.equal(tile.dataset.route,p.routeId);assert.equal(tile.querySelector('.day-route-label').textContent,p.route);
  assert.equal(tile.querySelector('.drive-card-category').textContent,p.type);assert.match(d.querySelector('.drive-plan-summary').textContent,/۷,۰۰۰/);
  click('[data-day="'+p.day+'"]');click('[data-daysection="route"]');await next();
  const target=d.querySelector('.drive-bank-route .route-day-target strong');assert.equal(target.textContent,p.km.toLocaleString('fa-IR')+' کیلومتر');
  assert.equal(drawn.origin,p.origin);assert.equal(drawn.destination,p.destination);assert.equal(drawn.routeId,p.routeId);
  assert.deepEqual(Array.from(drawn.mapPoints[0]),Array.from(drawn.originPoint));assert.deepEqual(Array.from(drawn.mapPoints.at(-1)),Array.from(drawn.destinationPoint));
  assert.equal(drawn.km,p.roadKm,'reference road length stays independent of the test target');
 }
 assert.equal(plan[20].km,300);assert.equal(plan[20].roadKm,551);assert.equal(plan[20].routeId,'hot');assert.equal(plan[20].routeMap.routeId,'rural');
 assert.equal(plan[3].routeMap.mapStops[0],'تهران');assert.equal(plan[3].routeMap.mapStops.at(-1),'قزوین');
 assert.equal(plan[21].routeMap.mapStops[0],'یزد');assert.equal(plan[21].routeMap.mapStops.at(-1),'تهران');
 api.open(structuredClone(prior),()=>{},true,()=>true,'drive');assert.equal(api.snapshot().config.driveKm,17);assert.equal(api.drivePlan().length,1);
 dom.window.close();console.log('PASS 26 approved days, 7,000 km total, stages, case settings sync, all daily cards/maps, reverse axes and existing answers preserved.');
})().catch(error=>{console.error(error);process.exitCode=1});
