const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
(async()=>{
 const dom=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
 const w=dom.window,d=w.document;w.structuredClone=structuredClone;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','assessment-rules.js','durability-planner.js','drive-solver.js','drive-questions.js','legacy-planner.js','route-map.js','workbook-metadata.js','review-contract.js','report-model.js','app.js'])w.eval(fs.readFileSync(file,'utf8'));
 const app=w.BAMCO_ASSESSMENT,planner=w.BAMCO_DURABILITY_PLANNER,get=k=>d.getElementById(k);
 const catalog=process.env.TEST_DRIVE_CATALOG?JSON.parse(fs.readFileSync(process.env.TEST_DRIVE_CATALOG,'utf8')):
  planner.routes.map((r,i)=>({id:'loop-'+r.id,origin:'تهران',destination:'تهران',name:r.name,routeId:r.id,km:100,active:true}));
 w.BAMCO_DATA.roadCatalog=catalog;
 const configure=(id,value,event='change')=>{const el=get(id);el.value=value;el.dispatchEvent(new w.Event(event,{bubbles:true}))};
 const persian=n=>n.toLocaleString('fa-IR',{maximumFractionDigits:3}).replace(/٬/g,',').replace(/٫/g,'.');
 const cities=id=>Array.from(get(id).options,o=>o.value);
 const openSetup=(data,locked=false)=>{
  app.open(data,()=>{},locked,()=>true,'drive');
  d.querySelector('[data-open="setup"]').click();
 };
 function checkLocked(locked){
  assert.equal(get('driveKm').readOnly,locked);
  for(const id of ['driveKm','driveType','driveOrigin','driveDestination'])assert.equal(get(id).disabled,locked,id);
 }
 function checkDriveSetup(profile){
  const section=d.querySelector('#drivePolicyPreview.durability-planner-setup');
  assert(section);
  assert.equal(section.querySelector(':scope > h2')?.textContent.trim(),'سقف پیمایش روزانه مسیرهای قابلیت رانندگی');
  const cities=section.querySelector('.durability-cities');
  assert(cities?.querySelector('.start-city-illustration'));
  for(const id of ['driveOrigin','driveDestination'])assert(cities.contains(get(id)));
  const grid=section.querySelector('#driveQuotas.durability-routes');
  assert.equal(grid?.querySelectorAll('.durability-route').length,5);
  for(const {id,name} of planner.routes){
   const card=grid.querySelector('.durability-route[data-road="'+id+'"][role="group"]');
   assert.equal(card?.getAttribute('aria-label'),name);
   assert(card.querySelector('.durability-route-head svg'));
   assert.equal(card.querySelector('.durability-route-head strong')?.textContent.trim(),name);
   const {share,cap}=profile[id];
   const daily=Array.from(card.querySelectorAll('input[readonly]')).find(el=>!el.closest('.durability-share'));
   assert.equal(daily?.value,persian(cap),id+' daily limit');
   assert.equal(card.querySelector('.durability-share input[readonly]')?.value,persian(share),id+' route share');
   const meter=card.querySelector('meter');
   assert.deepEqual([meter?.min,meter?.max,meter?.value],[0,100,share],id+' share meter');
  }
 }
 const submit=async()=>{
  const form=get('vehicleForm');assert(form.checkValidity(),Array.from(form.querySelectorAll(':invalid'),v=>v.id).join(','));
  form.requestSubmit();await new Promise(r=>setImmediate(r));
  assert.equal(get('drivePlanStatus')?.classList.contains('has-error')||false,false,get('drivePlanStatus')?.textContent);
  return structuredClone(app.snapshot());
 };
 const solver=w.BAMCO_DRIVE_SOLVER,planSchedule=solver.plan;
 let builds=0;
 solver.plan=payload=>{builds++;return planSchedule(payload)};
 const target=process.env.TEST_DRIVE_CATALOG?5000:500;
 for(const mode of ['FWD','4WD','RWD','AWD']){
  const settings=planner.driveSettings(),dual=['4WD','AWD'].includes(mode);
  if(!process.env.TEST_DRIVE_CATALOG){
   settings.range={min:500,max:5000,step:500};
   for(const [key,weights] of [['no',[20,40,20,0,20]],['yes',[20,20,20,20,20]]]){
    planner.routes.forEach((r,i)=>settings.profiles[key][r.id].share=weights[i]);
   }
  }
  const input={config:{drivePlanVersion:2,driveSettings:settings,driveTarget:target,driveDays:[],driveKm:0},records:{},missions:{},mileage:{drive:{},durability:{}}};
  app.setDriveSettings({days:w.BAMCO_DATA.driveDays});
  if(mode==='FWD'){
   const restricted=structuredClone(input);
   Object.assign(restricted.config.driveSettings,{origins:['بم','شیراز'],destinations:['تهران']});
   openSetup(restricted);
   assert.deepEqual(cities('driveOrigin'),['بم']);assert.deepEqual(cities('driveDestination'),['تهران']);
   assert.equal(get('driveOrigin').value,'بم');
  }
  openSetup(input);
  assert.equal(app.drivePlan().length,0);
  checkLocked(false);
  for(const id of ['driveOrigin','driveDestination']){
   assert.deepEqual(cities(id),['تهران','بم']);
   assert.equal(get(id).value,'تهران');
  }
  const slider=get('driveKm'),{min,max,step}=settings.range;
  assert.equal(slider.type,'range');assert.equal(slider.value,String(target));
  assert.deepEqual([+slider.min,+slider.max,+slider.step],[min,max,step]);
  assert.deepEqual(Array.from(get('driveTargetLimits').children,v=>v.textContent),[min,max].map(persian));
  assert.equal(get('driveTargetValue').getAttribute('for'),slider.id);
  configure('driveType',mode);
  if(dual){configure('body','Pickup');configure('vclass','N1');configure('gear','Manual')}
  assert.equal(get('driveProfileName').textContent,dual?'خودروی دو دیفرانسیل':'خودروی فاقد دو دیفرانسیل');
  const profile=settings.profiles[dual?'yes':'no'];
  checkDriveSetup(profile);
  for(const value of [target+step,target]){
   configure('driveKm',value,'input');
   assert.equal(get('driveTargetValue').textContent,persian(value));
   assert.equal(slider.getAttribute('aria-valuetext'),persian(value)+' کیلومتر');
   for(const {id} of planner.routes){
    const row=get('driveQuotas').querySelector('[data-road="'+id+'"]');
    assert.equal(row.querySelector('[data-km]').textContent,persian(value*profile[id].share/100));
   }
  }
  for(const key of ['urban','nonUrban','combined'])configure('docFuel-'+key,'7.5');
  const saved=await submit();
  assert.equal(saved.config.driveApproved,true,get('drivePlanStatus')?.textContent+JSON.stringify(errors.map(e=>e.message)));
  const plan=app.drivePlan();
  assert(plan.length);assert.equal(saved.config.driveTarget,target);
  assert(saved.config.driveKm>=target&&saved.config.driveKm<=target*1.05);
  const km={};let city=settings.startCity;
  for(const day of plan){
   let used=0;const types=new Set();
   for(const leg of day.legs){
    assert.equal(leg.origin,city);city=leg.destination;
    km[leg.routeId]=(km[leg.routeId]||0)+leg.km;
    used+=leg.km/profile[leg.routeId].cap;types.add(leg.routeId);
   }
   assert(used<=1.000001);assert(types.size<=3);
  }
  assert.equal(city,settings.endCity);
  for(const r of planner.routes)assert((km[r.id]||0)+1e-6>=target*profile[r.id].share/100);
  if(!dual)assert(!km.offroad);
  console.log(mode,plan.length,saved.config.driveKm,km);
  app.setDriveSettings({days:[w.BAMCO_DATA.driveDays[0]]});
  openSetup(saved);assert.equal(app.drivePlan().length,plan.length);
  checkLocked(false);
  const previous=builds;
  assert.equal(get('driveKm').value,String(target));
  assert(get('drivePlanStatus').textContent.includes(persian(saved.config.driveKm)));
  const unchanged=await submit();
  assert.equal(builds,previous);
  assert.deepEqual(unchanged.config.driveDays,saved.config.driveDays);
  if(mode==='FWD'){
   openSetup(saved);
   configure('driveKm',target+step,'input');
   assert.equal(get('drivePlanStatus').textContent,'');
   const revised=await submit();
   assert.equal(builds,previous+1);
   assert.equal(revised.config.driveTarget,target+step);
   assert(revised.config.driveKm>=target+step);
   assert.notDeepEqual(revised.config.driveDays,saved.config.driveDays);
   if(!process.env.TEST_DRIVE_CATALOG){
    w.BAMCO_DATA.roadCatalog=catalog.map(row=>({...row,origin:'بم',destination:'بم'}));
    openSetup(saved);
    configure('driveOrigin','بم');configure('driveDestination','بم');
    const changed=await submit();
    assert.equal(changed.config.startCity,'بم');assert.equal(changed.config.endCity,'بم');
    assert.equal(changed.config.driveDays[0].origin,'بم');assert.equal(changed.config.driveDays.at(-1).destination,'بم');
    w.BAMCO_DATA.roadCatalog=catalog;
   }
  }
  const started=structuredClone(saved);started.mileage.drive[1]=80;
  openSetup(started);checkLocked(true);
  assert.deepEqual(structuredClone(app.snapshot().config.driveDays),saved.config.driveDays);
  const frozen={...saved,assessmentFreeze:{base:'fa-v1',overrides:[],driveDays:w.BAMCO_DATA.driveDays}};
  openSetup(frozen,true);checkLocked(true);assert.equal(app.drivePlan().length,plan.length);
 }
 assert.deepEqual(errors.map(e=>e.message),[]);
 dom.window.close();
})().catch(err=>{console.error(err);process.exit(1)});
