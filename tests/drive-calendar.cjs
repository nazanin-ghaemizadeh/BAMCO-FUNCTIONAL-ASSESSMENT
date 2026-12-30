const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push(e));
(async()=>{
 const dom=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
 const w=dom.window,d=w.document;w.structuredClone=structuredClone;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','assessment-rules.js','durability-planner.js','drive-questions.js','legacy-planner.js','route-map.js','workbook-metadata.js','review-contract.js','report-model.js','drive-route-pdf.js','app.js'])w.eval(fs.readFileSync(file,'utf8'));
 const app=w.BAMCO_ASSESSMENT,planner=w.BAMCO_DURABILITY_PLANNER;
 const click=selector=>{require('./navigation.cjs')(d,selector);assert(d.querySelector(selector),selector);d.querySelector(selector).click()};
 const leg=(origin,destination,km,routeId='rural')=>({origin,destination,route:origin+' — '+destination,km,routeId,type:planner.routes.find(r=>r.id===routeId).name});
 const driveDays=process.env.TEST_DRIVE_PROGRAM?JSON.parse(fs.readFileSync(process.env.TEST_DRIVE_PROGRAM,'utf8')):[
  {day:1,legs:[leg('تهران','کرج',46),leg('کرج','کرج',110,'urban'),leg('کرج','تهران',46)]},
  {day:2,legs:[leg('تهران','تهران',300,'urban')]}
 ];
 const target=process.env.TEST_DRIVE_PROGRAM?5000:500;
 const original=w.BAMCO_DRIVE_PDF.describe(driveDays),runs=[];
 const input={setupComplete:true,config:{vclass:'M1',body:'Sedan',power:'ICE',gear:'Automatic',driveType:'FWD',driveTarget:target,drivePlanVersion:2,driveApproved:true,driveDays,driveSettings:planner.driveSettings()},missions:{},records:{},mileage:{drive:{},durability:{}}};
 w.BAMCO_ROUTE_MAP.chainHtml=plan=>'<div class="chain-test">'+(Array.isArray(plan)?plan.length+' days':plan.legs.length+' legs')+'</div>';
 w.BAMCO_ROUTE_BANK_TOOLS={downloadDriveExcel:(plan,opts)=>runs.push(['excel',plan,opts])};
 w.BAMCO_DRIVE_PDF.download=(plan,key,opts)=>runs.push([key,plan,opts]);
 app.open(input,()=>{},false,()=>true,'drive');
 click('[data-open="drive"]');
 const days=[...d.querySelectorAll('#dayNavigation .dp-day')];
 const digits=n=>n.toLocaleString('fa-IR').replace(/٬/g,',');
 assert.equal(days.length,original.days.length);
 for(const [i,row] of days.entries()){
  const day=original.days[i];
  assert.equal(row.dataset.day,String(i+1));
  assert.deepEqual([...row.querySelectorAll('.dp-leg')].map(e=>e.dataset.route),Array.from(day.legs,l=>l.kind));
  assert.deepEqual([...row.querySelectorAll('.dp-leg-km bdi')].map(e=>e.textContent),Array.from(day.legs,l=>digits(l.km)));
  assert.equal(row.querySelector('.dp-subtotal strong bdi').textContent,digits(day.km));
  assert.equal(row.querySelector('.dp-subtotal small bdi').textContent,digits(day.total));
 }
 assert(d.querySelector('.dp-totals').textContent.includes(digits(original.total)));
 assert(d.querySelector('.dp-totals>span').textContent.includes(digits(original.total-target)));
 const panel=d.getElementById('driveOverviewMap');
 assert(panel.hidden);
 click('[data-plan-action="map"]');assert.equal(panel.textContent,days.length+' days');
 click('[data-plan-action="map"]');assert(panel.hidden);assert(!panel.childElementCount);
 for(const action of ['overview','daily','excel']){
  click('[data-plan-action="'+action+'"]');await Promise.resolve();
  const [key,plan,options]=runs.shift();
  assert.equal(key,action);assert.equal(options.language,'fa');
  if(key!=='excel')assert.equal(options.target,target);
  assert.deepEqual(w.BAMCO_DRIVE_PDF.describe(plan),original);
 }
 days[0].querySelector('.dp-leg-km').click();click('[data-daysection="route"]');
 assert.equal(d.querySelector('#schedulePanel .chain-test').textContent,original.days[0].legs.length+' legs');
 assert.deepEqual(errors,[]);
 console.log('PASS drive calendar: '+days.length+' days, '+original.total+' km, ordered legs, daily and cumulative totals, map and three exports.');
 w.close();
})().catch(err=>{console.error(err);process.exit(1)});
