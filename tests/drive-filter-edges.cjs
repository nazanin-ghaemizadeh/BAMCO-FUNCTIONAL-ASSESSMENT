const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
(async()=>{
 const dom=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
 const w=dom.window,d=w.document;w.structuredClone=structuredClone;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data','assessment-rules','durability-planner','drive-solver','drive-questions','legacy-planner','route-map','workbook-metadata','review-contract','report-model','app','dropdowns'])w.eval(fs.readFileSync(file+'.js','utf8'));
 const app=w.BAMCO_ASSESSMENT,settings=w.BAMCO_DURABILITY_PLANNER.driveSettings(),get=id=>d.getElementById(id);
 const click=selector=>{require('./navigation.cjs')(d,selector);assert(d.querySelector(selector),selector);d.querySelector(selector).click()};
 const submit=async()=>{assert(get('vehicleForm').checkValidity(),[...get('vehicleForm').querySelectorAll(':invalid')].map(e=>e.id).join(','));get('vehicleForm').requestSubmit();await new Promise(r=>setImmediate(r))};
 const open=(data)=>{
  app.open(structuredClone(data),()=>{},false,()=>true,'drive');
  click('[data-open="setup"]');
 };
 const road=(id,origin,destination)=>({id,origin,destination,active:true,routeId:'rural',km:100,bidirectional:false});
 w.BAMCO_DATA.roadCatalog=[road('1','تهران','A'),road('2','A','تهران')];
 const question=(id,name,gear,routeId)=>({id,cat:'Test',name,routeIds:[routeId],scope:['durability'],vehicle:{gear}});
 w.BAMCO_DATA.tests=[question('CR-0002','شیشه‌های جانبی','All','rural'),question('CR-0012','حرکت','All','rural'),
  question('CR-0112','گیربکس',['Automatic'],'urban')];
 for(const [key,r] of Object.entries(settings.profiles.no)){r.cap=100;r.share=key==='rural'?100:0}
 settings.range={min:200,max:400,step:100};settings.limits.maxPasses=1;
 settings.allocation.groupByRoad=false;
 const config={drivePlanVersion:2,driveTarget:200,driveSettings:settings,gear:'Manual',driveDays:[],documentFuel:{urban:7,nonUrban:6,combined:6.5}};
 open({config,records:{},missions:{},mileage:{drive:{},durability:{}}});await submit();
 const saved=structuredClone(app.snapshot());
 assert.equal(saved.config.driveDays.length,2,get('drivePlanStatus').textContent);
 open(saved);get('gear').value='Automatic';await submit();
 assert(get('drivePlanStatus').classList.contains('has-error'));
 assert.deepEqual(structuredClone(app.snapshot().config),saved.config);
 app.open(structuredClone(saved),()=>{},false,()=>true,'drive');
 click('[data-open="drive"]');click('[data-day="1"]');click('[data-daysection="scores"]');
 assert(!d.querySelector('[data-drive-group]'));
 for(const query of ['CR-۰۰۰۲','cr-٠٠٠٢','شيشه های جانبی']){
  const input=get('questionSearch');input.value=query;input.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert(d.querySelector('[data-test="CR-0002@rural"]'),query);
  assert(!d.querySelector('[data-test="CR-0012@rural"]'),query);
  assert.equal(d.querySelector('#categories .active .cat-count').textContent,'۱');
 }
 // Supported stored aliases must survive re-opening and saving an unchanged case.
 w.BAMCO_DATA.tests[2].routeIds=['rural'];
 const cvt=structuredClone(saved);cvt.config.gear='CVT';cvt.config.body='Station';
 open(cvt);assert.equal(get('gear').value,'CVT');assert.equal(get('body').value,'Station');
 assert(app.eligibleTests('drive').some(q=>q.id==='CR-0112'));
 await submit();assert.equal(app.snapshot().config.gear,'CVT');assert.equal(app.snapshot().config.body,'Station');
 open(saved);assert(!get('gear').querySelector('[data-saved-vehicle-value]'));
 assert.deepEqual(errors,[]);w.close();console.log('PASS saved vehicle aliases, changed eligibility, Persian search and filtered counts.');
})().catch(err=>{console.error(err);process.exit(1)});
