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
 const configure=(id,value)=>{const el=get(id);el.value=value;el.dispatchEvent(new w.Event('change',{bubbles:true}))};
 const target=process.env.TEST_DRIVE_CATALOG?5000:500;
 for(const mode of ['FWD','4WD','RWD','AWD']){
  const settings=planner.driveSettings(),dual=['4WD','AWD'].includes(mode);
  if(!process.env.TEST_DRIVE_CATALOG){
   for(const [key,weights] of [['no',[20,40,20,0,20]],['yes',[20,20,20,20,20]]]){
    planner.routes.forEach((r,i)=>settings.profiles[key][r.id].share=weights[i]);
   }
  }
  const input={config:{drivePlanVersion:2,driveSettings:settings,driveTarget:target,driveDays:[],driveKm:0},records:{},missions:{},mileage:{drive:{},durability:{}}};
  app.setDriveSettings({days:w.BAMCO_DATA.driveDays});
  app.open(input,()=>{},false,()=>true,'drive');
  assert.equal(app.drivePlan().length,0);
  d.querySelector('[data-open="setup"]').click();
  assert.equal(get('driveOrigin').value,'تهران');assert.equal(get('driveDestination').value,'تهران');
  assert.equal(get('driveKm').readOnly,false);
  configure('driveType',mode);
  if(dual){configure('body','Pickup');configure('vclass','N1');configure('gear','Manual')}
  assert.equal(get('driveProfileName').textContent,dual?'خودروی دو دیفرانسیل':'خودروی فاقد دو دیفرانسیل');
  for(const key of ['urban','nonUrban','combined'])configure('docFuel-'+key,'7.5');
  const form=get('vehicleForm');assert(form.checkValidity(),Array.from(form.querySelectorAll(':invalid'),v=>v.id).join(','));
  form.requestSubmit();await new Promise(r=>setImmediate(r));
  const saved=structuredClone(app.snapshot());
  assert.equal(saved.config.driveApproved,true,get('drivePlanStatus')?.textContent+JSON.stringify(errors.map(e=>e.message)));
  const plan=app.drivePlan();
  assert(plan.length);assert.equal(saved.config.driveTarget,target);
  assert(saved.config.driveKm>=target&&saved.config.driveKm<=target*1.05);
  const km={},profile=settings.profiles[dual?'yes':'no'];let city=settings.startCity;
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
  app.open(saved,()=>{},false,()=>true,'drive');assert.equal(app.drivePlan().length,plan.length);
  d.querySelector('[data-open="setup"]').click();assert(get('driveKm').readOnly);assert(get('driveType').disabled);
  const frozen={...saved,assessmentFreeze:{base:'fa-v1',overrides:[],driveDays:w.BAMCO_DATA.driveDays}};
  app.open(frozen,()=>{},true,()=>true,'drive');assert.equal(app.drivePlan().length,plan.length);
 }
 assert.deepEqual(errors.map(e=>e.message),[]);
 dom.window.close();
})().catch(err=>{console.error(err);process.exit(1)});
