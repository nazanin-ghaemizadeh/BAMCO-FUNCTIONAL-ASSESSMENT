
(function(){
'use strict';
const DB=window.BAMCO_DATA;
const KEY='bamco-functional-assessment-v1';
const scoreWords=['','غیرقابل قبول','بحرانی','بسیار ضعیف','ضعیف','حداقل پذیرش','مرزی','قابل قبول','رضایت‌بخش','بسیار عالی','ممتاز'];
const planner=window.BAMCO_DURABILITY_PLANNER;
const defaultConfig={vclass:'M1',body:'Sedan',power:'ICE',gear:'Automatic',driveType:'FWD',twoDiff:'no',driveKm:DB.driveDays.reduce((sum,day)=>sum+day.km,0),durKm:5000,durDays:20,startOdo:5000,durabilityPlannerVersion:2};
const fuelKeys=['urban','nonUrban','combined'];
const vehicleKeys=['vclass','body','power','gear','driveType'];
let caseType=null,startAfterSetup=false,liveDurabilitySettings=null,liveDriveSettings=null,phaseSettingsNotice='';
const phases=window.BAMCO_DURABILITY_PHASES;
const phaseView=()=>Boolean(phases)&&state.tab==='durability'&&['phases','phase','phaseScores'].includes(dayScreen);
const hasDurabilitySetup=()=>!caseType||caseType==='durability';
const caseMode=()=>caseType==='static'?'supplementary':caseType;
const driveProfile=drive=>['AWD','4WD'].includes(drive)?'yes':'no';
function normalizeConfig(config={},complete=false){
 const range=config.durabilitySettings?.range||planner.defaultRange;
 const defaultTarget=range.min+Math.max(0,Math.min((range.max-range.min)/range.step,Math.round((35000-range.min)/range.step)))*range.step;
 const result={...defaultConfig,...(caseType==='durability'?{durKm:defaultTarget}:{}),...config,routeCaps:{...config.routeCaps}};
 const days=usesDrivePolicy(config)?config.driveDays||[]:assessmentFreeze?.driveDays||caseType==='drive'&&!readOnly&&liveDriveSettings?.days||config.driveDays||DB.driveDays;
 const resolvedDays=days.map(day=>planner.driveDay(day,planner.driveLegs(day).map(leg=>{
  const source=caseType==='drive'&&!usesDrivePolicy(config)&&!readOnly&&DB.roadCatalog.find(route=>route.id===leg.roadId?.replace(/:reverse$/,''));
  if(!source)return leg;
  const reverse=source.origin!==leg.origin&&source.destination===leg.origin;
  const routeMap=reverse?{...source,origin:source.destination,destination:source.origin,originPoint:source.destinationPoint,destinationPoint:source.originPoint,mapPoints:source.mapPoints?.slice().reverse(),mapStops:source.mapStops?.slice().reverse(),name:source.destination+' — '+source.origin}:{...source};
  return {...leg,roadKm:source.km,routeMap};
 })));
 if(config.driveDays||caseType==='drive')result.driveDays=resolvedDays;
 result.driveKm=planner.precision(resolvedDays.reduce((sum,day)=>sum+day.km,0));
 if(!config.driveType&&config.twoDiff==='yes')result.driveType='4WD';
 if(!readOnly||assessmentFreeze||config.twoDiff===undefined)result.twoDiff=driveProfile(result.driveType);
 if(complete&&config.durDays!==undefined&&!config.durabilityPlannerVersion)result.durabilityPlannerVersion=0;
 return result;
}
function twoDifferentials(){return conf().twoDiff==='yes'}
const questionDefaults={questionStatus:'all',scoreFilter:'',evidenceFilter:''};
const state={config:{...defaultConfig},tab:'setup',driveDay:1,durDay:1,category:'همه',query:'',loadFilter:'',roadFilter:'',...questionDefaults,page:0,records:{},mileage:{drive:{},durability:{}},setupComplete:false};
function sourceFields(t){return {load:(t.loadConditions??window.BAMCO_WORKBOOK?.tests[t.sourceId]?.loads??[]).join(" / ")}}
let activeBank=DB.tests,assessmentFreeze=null,blockedEquipment=null;
function selectBank(data){
 assessmentFreeze=readOnly?data.assessmentFreeze:null;
 blockedEquipment=data.blockedEquipment;
 activeBank=readOnly&&!assessmentFreeze?DB.tests.filter(t=>t.alignmentOnly===undefined):
  window.BAMCO_ASSESSMENT_RULES?.context?.({...data,assessmentFreeze})?.tests||DB.tests.filter(t=>!t.alignmentOnly);
 testById.clear();
 for(const test of activeBank)testById.set(test.id,test);
 categories.splice(0,categories.length,...new Set(activeBank.map(x=>x.cat)));
}
const categories=[...new Set(DB.tests.map(x=>x.cat))];
const testById=new Map(DB.tests.map(x=>[x.id,x]));
const lookupTest=testById.get.bind(testById);testById.get=id=>lookupTest(id)||lookupTest(String(id).split('@')[0])||staticCustomTests().find(t=>t.id===id);
const byId=id=>document.getElementById(id);
const num=v=>Number(typeof v==='string'?v.replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,]/g,'').replace('٫','.'):v);
const validScore=value=>num(value)>=1&&num(value)<=10;
const numberFormats={fa:new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}),en:new Intl.NumberFormat('en-US',{maximumFractionDigits:3})};
const number=n=>numberFormats[window.BAMCO_I18N?.language==='fa'||!window.BAMCO_I18N?'fa':'en'].format(num(n||0)).replace(/٫/g,'.').replace(/٬/g,',');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fa=s=>(window.BAMCO_I18N?.plainHeh?.(s)??String(s||'').replace(/\u0629/g,'ه')).replace(/ي/g,'ی').replace(/ك/g,'ک');
let cloudSave, readOnly = false, dayScreen = 'days';
function snapshot(){return {...(assessmentFreeze?{assessmentFreeze}:{}),...(blockedEquipment?{blockedEquipment}:{}),config:state.config,records:state.records,mileage:state.mileage,setupComplete:state.setupComplete,missions:state.missions||{},durabilitySchedule:state.durabilitySchedule,checkpointAssignments:state.checkpointAssignments||{}}}
function save(data=snapshot()){if(readOnly)return false;if(cloudSave){cloudSave(data);return true}try{localStorage.setItem(KEY,JSON.stringify(data));return true}catch(e){toast('حافظه مرورگر پر شده است؛ نسخه پشتیبان بگیرید.');return false}}
// Only the active editing screen owns these changes. Navigation drops the overlay.
let draft = null, caseGeneration = 0, liveScores = false;
function scoreContext(){
 if(phases&&state.tab==='durability'&&dayScreen==='phaseScores')return {tab:'durability',phase:state.durPhase,day:null,key:'durability:phase-'+state.durPhase,section:'scores'};
 if(state.tab==='comprehensive')return dayScreen==='scores'?{tab:state.tab,key:'comprehensive:general',section:'scores'}:dayContext();
 if(state.tab==='supplementary')return {tab:state.tab,key:state.tab+':general',section:'scores'};
 return dayContext();
}
function syncDraft(){
 const c=scoreContext();
 const key=c?.section==='scores'?c.key:state.tab==='comprehensiveDashboard'?state.tab:
   state.tab==='results'?'results:'+dashboardModule:null;
 if(key!==(draft?.key??null))draft=key?{key,records:{},missions:{},version:0,pictures:new Set()}:null;
}
function mission(key){return draft?.missions[key]??state.missions?.[key]??{}}
function dailyFormValues(saved){
 return window.BAMCO_REPORT?.dailyInfo?.(saved)??{...saved.dailyInfo,...saved,...saved.dailyFormDraft};
}
function workingSnapshot(){
 const data=snapshot();
 return draft?{...data,records:{...data.records,...draft.records},missions:{...data.missions,...draft.missions}}:data;
}
function edit(group,key,value){
 if(draft){
  draft[group][key]=value;
  draft.version++;
  document.dispatchEvent(new Event('bamco:draft-change'));
 }else{
  state[group][key]=value;
  save();
 }
}
// A completed analysis belongs to the case, not to the current form's draft.
// Only submit the review and the committed snapshot. Never submit edits on a
// different form if an analysis finishes in the background.
async function saveAnalysis(generation,key,entry){
 if(generation!==caseGeneration||readOnly||!cloudSave||!hasPermission('results'))return false;
 const id='results:general';
 const withReview=(old={})=>({...old,...(key?
  {alignmentReviews:{...old.alignmentReviews,[key]:entry}}:{technicalReview:entry}),
  history:[...(old.history||[]),{at:entry.at,action:'reportChange'}].slice(-300)});
 state.missions={...state.missions,[id]:withReview(state.missions[id])};
 if(draft?.missions[id])draft.missions[id]=withReview(draft.missions[id]);
 const submitted=snapshot();
 // The ordinary workspace queue retains a failed save for retry. Keep the
 // result visible in this case until the write succeeds or the case closes.
 return window.BAMCO_CASES?.saveNow?window.BAMCO_CASES.saveNow(submitted):save(submitted);
}
async function saveDraft(){
 const page=draft;
 if(!page||readOnly)return false;
 const original=snapshot(),submitted=workingSnapshot();
 const changes={records:page.records,missions:page.missions};
 // Subsequent submissions must include the edits already submitted, while later typing stays staged.
 for(const group of ['records','missions']){
  state[group]=submitted[group];
  page[group]={};
 }
 const generation=caseGeneration;
 let ok=false;
 try{ok=window.BAMCO_CASES?.saveNow?await window.BAMCO_CASES.saveNow(submitted):save(submitted)}
 finally{
  if(!ok&&generation===caseGeneration){
   for(const group of ['records','missions']){
    for(const [key,value] of Object.entries(changes[group])){
     if(state[group][key]!==value)continue;
     if(draft===page&&!Object.hasOwn(page[group],key))page[group][key]=value;
     if(Object.hasOwn(original[group],key))state[group][key]=original[group][key];
     else delete state[group][key];
    }
   }
   if(state.tab==='results'&&draft!==page)window.BAMCO_DASHBOARD?.render();
  }
 }
 return ok;
}
let tm;function toast(s){const t=byId('toast');t.textContent=s;t.classList.remove('hidden');clearTimeout(tm);tm=setTimeout(()=>t.classList.add('hidden'),3200)}
function conf(){return state.config}
function parts(s){return String(s||'').split(/\s*\/\s*|\s*\|\s*/).map(x=>x.trim()).filter(Boolean)}
function allowed(rule,value){if(Array.isArray(rule))return rule.includes(String(value));if(rule==='None')return false;if(!rule||rule==='All')return true;return parts(rule).includes(String(value))}
function applicable(t){
 if((!readOnly||assessmentFreeze)&&window.BAMCO_ASSESSMENT_RULES?.applicable)return window.BAMCO_ASSESSMENT_RULES.applicable(t,conf(),snapshot());
 const v=t.vehicle||{},c=conf();return allowed(v.cls,c.vclass)&&allowed(v.body,c.body==='Station Wagon'?'Station':c.body)&&allowed(v.power,c.power)&&allowed(v.gear,c.gear)&&allowed(v.drive,c.driveType)}
function staticCustomTests(){return (mission('supplementary:general').customTests||[]).map(t=>({...t,scope:['supplementary']}))}
function candidates(tab){
 const all=tab==='comprehensive';
 const bank=all||tab==='supplementary'?[...activeBank,...staticCustomTests()]:activeBank;
 return bank.filter(t=>((readOnly&&!assessmentFreeze)||t.active!==false)&&(all?!t.alignmentOnly:((!assessmentFreeze&&window.BAMCO_ASSESSMENT_RULES?.scopeFor(t))||t.scope).includes(tab))&&applicable(t));
}
function driveAssignments(tests){
 return window.BAMCO_DRIVE_QUESTIONS?.allocate(tests,conf(),state.missions,state.records);
}
function setupProfileConfig(twoDiff=conf().twoDiff){
 if(caseType!=='durability')return {...conf(),twoDiff};
 return {...conf(),twoDiff,durabilitySettings:liveDurabilitySettings||conf().durabilitySettings,routeShares:undefined,routeCaps:undefined};
}
function routeProfile(c){return c.durabilitySettings?.profiles?.[c.twoDiff]}
function routeShare(c,r){return c.routeShares?.[r.id]??routeProfile(c)?.[r.id]?.share??r.weights[c.twoDiff==='yes'?1:0]}
function routeCap(c,r){return c.routeCaps?.[r.id]??routeProfile(c)?.[r.id]?.cap??r.cap}
function plannerConfig(c=conf()){
 const fixed=caseType==='durability';
 const shares=fixed?Object.fromEntries(planner.routes.map(r=>[r.id,routeShare(c,r)])):c.routeShares;
 const caps=fixed?Object.fromEntries(planner.routes.map(r=>[r.id,routeCap(c,r)])):c.routeCaps;
 return {target:num(c.durKm),fixed,range:fixed?(c.durabilitySettings?.range||planner.defaultRange):undefined,
  twoDiff:c.twoDiff,caps,startOdo:num(c.startOdo),shares,phaseCount:planner.phaseCount(c),origin:c.startCity||planner.startCity(c.durabilitySettings),catalog:DB.roadCatalog};
}
function targetRows(){return planner.calculate(plannerConfig()).rows}
function phaseCount(){return planner.phaseCount(conf())}
function originOptions(config=conf()){return [...new Set([...planner.origins(liveDurabilitySettings||config.durabilitySettings),config.startCity].filter(Boolean))]}
function destinationOptions(config=conf()){return [...new Set([...planner.destinationOptions(liveDurabilitySettings||config.durabilitySettings),config.endCity].filter(Boolean))]}
function syncPhaseSettings(){
 if(!phases||!hasDurabilitySetup())return;
 const result=phases.configure(snapshot(),liveDurabilitySettings,readOnly);
 state.config=result.snapshot.config;state.missions=result.snapshot.missions;state.durabilitySchedule=result.snapshot.durabilitySchedule;phaseSettingsNotice=result.notice;
}

function activeRoutes(){const a=DB.routes.filter(r=>twoDifferentials()||(!/خارج.?جاده|خاکی/i.test(r.name)));const total=a.reduce((v,x)=>v+Math.max(0,x.durShare),0);return a.map(x=>({...x,share:x.durShare/total}))}
function dayCategoryPlan(){
 if(!hasDurabilitySetup())return [];
 if(state.durabilitySchedule)return phases?phases.normalize(state.durabilitySchedule,conf()):state.durabilitySchedule;
 if(phases)return phases.manualPlan(snapshot(),readOnly,targetRows());
 const version=conf().durabilityPlannerVersion;
 const plan=version===2?planner.calculate(plannerConfig()).schedule:
   version===1?window.BAMCO_LEGACY_PLANNER.calculate(plannerConfig()).schedule:legacyDayCategoryPlan();
 if(!state.setupComplete)return plan;
 state.durabilitySchedule=plan.map(p=>({...p,routeId:p.routeId||dayRouteAppearance(p).kind}));
 state.config.durDays=plan.length;
 return state.durabilitySchedule;
}
function legacyDayCategoryPlan(){
const n=Math.max(1,Math.min(365,num(conf().durDays)||90)),totalKm=Math.max(100,num(conf().durKm)||45000),routes=activeRoutes();
const raw=routes.map(r=>n*r.share),counts=raw.map(Math.floor),left=n-counts.reduce((a,b)=>a+b,0);
const order=raw.map((v,i)=>({i,frac:v-Math.floor(v)})).sort((a,b)=>b.frac-a.frac);
for(let j=0;j<left;j++)counts[order[j%order.length].i]++;
const used=counts.map(()=>0),picked=[];
for(let d=1;d<=n;d++){let chosen=-1,best=-Infinity;for(let i=0;i<routes.length;i++){if(used[i]>=counts[i])continue;const v=d*counts[i]/n-used[i];if(v>best){best=v;chosen=i}}if(chosen<0)chosen=0;used[chosen]++;picked.push(chosen)}
const alloc=counts.map((count,i)=>count?Math.max(0,Math.round(totalKm*routes[i].share)):0),assigned=alloc.reduce((a,b)=>a+b,0);
if(alloc.length)alloc[alloc.length-1]+=totalKm-assigned;
const countLeft=counts.slice(),kmLeft=alloc.slice(),out=[];let sum=0;
for(let d=1;d<=n;d++){const i=picked[d-1];const km=countLeft[i]>1?Math.max(0,Math.floor(kmLeft[i]/countLeft[i])):kmLeft[i];countLeft[i]--;kmLeft[i]-=km;sum+=km;const r=routes[i];out.push({day:d,type:r.name,route:r.suggest||r.name,km,cum:sum,odo:num(conf().startOdo)+sum,cap:r.cap,over:km>r.cap});}
return out
}
function driveProgram(){
 let cum=0;
 return (conf().driveDays||DB.driveDays).map(row=>{
  const [origin,to]=row.route.split(/ ـ | → /);
  const destination=to&&row.route.includes(' → ')?to.split(' از ')[0]:origin;
  return {...row,origin:row.origin||origin,destination:row.destination||destination,cum:cum+=row.km};
 });
}
function dayCheckpoints(day,plan,actualOnly=false){
 if(state.checkpointAssignments?.[day])return state.checkpointAssignments[day];
 const mileage={...state.mileage.durability};
 if(!actualOnly)for(const p of plan)if(p.day<=day&&!Object.hasOwn(mileage,p.day))mileage[p.day]=p.km;
 return planner.checkpoints(plan,mileage,targetRows(),day);
}
function checksOnPlan(plan){return new Map(plan.map(p=>[p.day,dayCheckpoints(p.day,plan).map(c=>c.percent)]))}
function durabilityTestsForDay(day,plan){
 const checks=phases?[]:dayCheckpoints(day,plan,Object.hasOwn(state.mileage.durability,day)),items=[];
 const eligible=candidates('durability');
 for(const c of checks)for(const t of eligible)if(t.routeIds?.length?t.routeIds.includes(c.routeId):t.stationary){
  const name=planner.routes.find(r=>r.id===c.routeId)?.name||c.routeId;
  const clone={...t,id:t.id+'@'+c.routeId+'-'+c.quarter,baseId:t.id,checkpoint:c,name:t.name+' · '+c.percent+'٪ · '+name+' · '+(t.stationary?'حین توقف':'حین حرکت')};
  testById.set(clone.id,clone);items.push(clone);
 }
 // Older assessments used plain test IDs before route-specific checkpoints existed.
 const prefix='durability:'+day+':';
 for(const [key,record] of Object.entries(state.records)){
  if(!key.startsWith(prefix)||!(record.score||record.note||record.photo))continue;
  const id=key.slice(prefix.length),base=lookupTest(id.split('@')[0]);
  if(!base||!eligible.includes(base)||items.some(item=>item.id===id))continue;
  if(id!==base.id){
   // Non-phased checkpoints are accounted for by the current assignments above.
   const match=id.match(/@([a-z]+)-[1-4]$/);
   if(!phases||!match||id!==base.id+match[0]||!(base.routeIds?.length?base.routeIds.includes(match[1]):base.stationary))continue;
  }
  const test=id===base.id?base:{...base,id};
  testById.set(id,test);items.push(test);
 }
 return items;
}

function currentDay(){return state.tab==='drive'?state.driveDay:state.durDay}
function scope(){return state.tab}
// Exclusions use the full score key. The question bank and the original evidence stay intact.
const omissionKey='excluded:general';
function excluded(key,id){return state.missions?.[omissionKey]?.[key+':'+id]===true}
function dayItems(){
 const context=scoreContext();
 return scheduledItems().filter(t=>!context||!excluded(context.key,t.id));
}
function scheduledItems(){
if(phases&&state.tab==='durability'&&dayScreen==='phaseScores')return candidates('durability');
if(['comprehensive','supplementary'].includes(state.tab))return candidates(state.tab);
if(state.tab==='drive'){
 const tests=candidates('drive'),allocation=driveAssignments(tests);
 if(!allocation)return tests.filter(t=>t.days.includes(state.driveDay));
 const rows=allocation.byDay.get(state.driveDay)||[];
 // The editor and its notes, photos and exclusions are keyed by this precise occurrence.
 for(const row of rows)testById.set(row.id,row);
 return rows;
}
return durabilityTestsForDay(state.durDay,dayCategoryPlan())
}
function updateDayMileage(tab, day, km) {
  state.mileage[tab] ??= {};
  state.mileage[tab][day] = km;
  if(tab !== 'durability'||phases) return;
  state.durabilitySchedule ??= dayCategoryPlan();
  state.checkpointAssignments ??= {};
  state.checkpointAssignments[day] = planner.checkpoints(dayCategoryPlan(),state.mileage.durability,targetRows(),day);
  const plan = dayCategoryPlan();
  const last = Math.max(day,lastRecordedDurabilityDay(plan));
  state.durabilitySchedule = planner.replan({plan,fromDay:last+1,rows:targetRows(),mileage:state.mileage.durability,startOdo:num(conf().startOdo),catalog:DB.roadCatalog});
  state.config.durDays = state.durabilitySchedule.length;
  state.config.durabilityPlannerVersion = 2;
}
function ratedKey(t){return (scoreContext()?.key||state.tab+':general')+':'+t.id}
function record(t){const key=ratedKey(t);return draft?.records[key]??state.records[key]??{}}
function avg(items){if(!items.length)return null;return items.reduce((a,b)=>a+b,0)/items.length}
function viewSummary(items){const scored=items.filter(t=>num(record(t).score)>0).length;return [items.length,scored]}
function readSetup(){
 const config={...conf()};
 if(caseType==='durability'&&liveDurabilitySettings)config.durabilitySettings={...liveDurabilitySettings,phaseCount:phaseCount()};
 for(const key of vehicleKeys)config[key]=byId(key).value;
 config.twoDiff=driveProfile(config.driveType);
 if(!hasDurabilitySetup())return config;
 Object.assign(config,{durabilityPlannerVersion:2,durKm:num(byId('durKm').value),routeCaps:{},routeShares:{},startCity:byId('startCity').value,endCity:byId('endCity').value});
 for(const route of planner.routes){config.routeCaps[route.id]=num(byId('cap-'+route.id).value);config.routeShares[route.id]=num(byId('share-'+route.id).value);}
 return config;
}
function planForSetup(config) {
 const plan=planner.calculate(plannerConfig(config));
 if(phases){
  const schedule=phases.manualPlan({...snapshot(),config},readOnly,plan.rows);
  const old=phases.normalize(state.durabilitySchedule||[],conf());
  const protectedDay=phases.protectedDay(snapshot());
  if(old.some(row=>row.day<=protectedDay&&row.phase!==schedule[row.day-1]?.phase))
   throw Error('برنامه جدید فاز روزهای ثبت‌شده را تغییر می‌دهد. برای ذخیره، هدف یا سقف روزانه را طوری تنظیم کنید که فاز این روزها حفظ شود.');

  return {...plan,rows:plan.rows.map(r=>({...r,days:phases.targets(plan.rows,config).reduce((sum,t)=>sum+Math.ceil(t[r.id]/r.cap),0),lastKm:r.km?(phases.precision(phases.targets(plan.rows,config).at(-1)[r.id]%r.cap)||r.cap):0})),schedule,days:schedule.length,targetsChanged:num(conf().durKm)!==plan.target};
 }
 if(!state.setupComplete)return plan;
 const previous=dayCategoryPlan();
 const old=conf();
 const targetsChanged=num(old.durKm)!==plan.target||planner.routes.some(r=>
  num(old.routeShares?.[r.id]??r.weights[twoDifferentials()?1:0])!==config.routeShares[r.id]
 );
 const originChanged=config.startCity!==(old.startCity||'تهران');
 const routeSettingsChanged=targetsChanged||originChanged||planner.routes.some(r=>num(old.routeCaps?.[r.id]??r.cap)!==config.routeCaps[r.id]);
 let schedule=previous;
 if(routeSettingsChanged){
  const last=lastRecordedDurabilityDay(previous);
  if(caseType&&targetsChanged&&last){
   const used={};
   for(const p of previous.slice(0,last))used[p.routeId]=(used[p.routeId]||0)+num(state.mileage.durability?.[p.day]??p.km);
   if(plan.rows.some(row=>(used[row.id]||0)>row.km))throw Error('هدف جدید از پیمایش ثبت‌شده این مسیر کمتر است.');
  }
  schedule=last===0 ? plan.schedule : planner.replan({
   plan:previous.map(p=>p.routeId?p:{...p,routeId:dayRouteAppearance(p).kind}),
   fromDay:last+1, rows:plan.rows, mileage:state.mileage.durability,
   startOdo:num(config.startOdo), catalog:DB.roadCatalog,
   origin:originChanged?config.startCity:undefined
  });
 }
 // The setup preview and the saved plan use the same retained days and remaining routes.
 const byRoute=new Map(plan.rows.map(row=>{
  row.days=0;row.lastKm=0;
  return [row.id,row];
 }));
 for(const day of schedule){
  const row=byRoute.get(day.routeId||dayRouteAppearance(day).kind);
  if(row){row.days++;row.lastKm=day.km}
 }
 return {...plan,schedule,days:schedule.length,targetsChanged};
}
function updatePlannerPreview(){
 try{
  const config=readSetup();
  if(!hasDurabilitySetup())return {config,plan:null};
  for(const meter of byId('durabilityCaps').querySelectorAll('meter[data-share]')){
   const share=config.routeShares[meter.dataset.share];
   meter.value=Number.isFinite(share)?share:0;
  }
  const amount=byId('durTargetValue');
  amount.textContent=number(config.durKm);
  let plan,warning;
  try{plan=planForSetup(config)}catch(error){
   if(!phases||caseType!=='durability')throw error;
   plan=planner.calculate(plannerConfig(config));
   warning=error.message;
  }
  byId('durDays').value=number(plan.days);
  byId('durabilityPreview').innerHTML='<div class="planner-summary"><div class="planner-metric"><span>هدف پیمایش دوام</span><strong>'+number(plan.target)+' <small>کیلومتر</small></strong></div><div class="planner-metric"><span>مدت برنامه دوام</span><strong>'+number(plan.days)+' <small>روز</small></strong></div></div><div class="route-table-scroll"><table class="result-table"><thead><tr><th>نوع مسیر</th><th>سهم مسیر</th><th>کیلومتر تخصیصی</th><th>سقف روزانه</th><th>تعداد روزها</th><th>پیمایش روز آخر</th></tr></thead><tbody>'+plan.rows.map(row=>'<tr><th scope="row">'+esc(row.name)+'</th><td>'+number(row.weight)+'٪</td><td>'+number(row.km)+'</td><td>'+number(row.cap)+'</td><td>'+number(row.days)+'</td><td>'+number(row.lastKm)+'</td></tr>').join('')+'</tbody><tfoot><tr><th>جمع</th><td>۱۰۰٪</td><td>'+number(plan.target)+'</td><td>—</td><td>'+number(plan.days)+'</td><td>—</td></tr></tfoot></table></div>';
  byId('setupInfo').textContent=phaseSettingsNotice||(phases?'برنامه شامل '+number(planner.phaseCount(config))+' فاز است؛ برنامه هر فاز در بخش شروع ارزیابی تنظیم می‌شود.':'برنامه در '+number(planner.phaseCount(config))+' چرخه اجرا می‌شود.');
  if(warning){
   const notice=document.createElement('p');notice.className='settings-share-total is-invalid';notice.setAttribute('role','alert');notice.textContent=warning;
   byId('durabilityPreview').append(notice);
   return null;
  }
  return {config,plan};
 }catch(error){byId('durDays').value='—';byId('durabilityPreview').textContent=error.message;return null}
}
function fuelIcon(key){
 const city=dayRouteAppearance({routeId:'urban'}).icon;
 const highway=dayRouteAppearance({routeId:'rural'}).icon;
 const combined=()=>`<svg viewBox="0 0 124 96" aria-hidden="true">
  <path d="M12 72Q55 48 111 70" fill="none" stroke="#ad97c6" stroke-dasharray="4 5" stroke-width="4"/>
  <g transform="translate(-5 0) scale(.86)">${city.slice(city.indexOf('>')+1,-6)}</g>
  <g transform="translate(50 19) scale(.78)">${highway.slice(highway.indexOf('>')+1,-6)}</g></svg>`;
 return '<span class="spec-fuel-icon" aria-hidden="true">'+(key==='urban'?city:key==='nonUrban'?highway:combined())+'</span>';
}
// This is the display order. Persist by the original physical keys, including
// the historical right-side names, so renumbering never moves a measurement.
const bedMeasures=[
 ['cabRight','فاصله لبه اتاق بار با کابین سمت راست'],
 ['cabLeft','فاصله لبه اتاق بار با کابین سمت چپ'],
 ['cabRightLower','فاصله بین اتاق بار و کابین سمت راست'],
 ['cabLeftMiddle','فاصله بین اتاق بار و کابین سمت چپ'],
 ['cabRightMiddle','خط مرکزی کابین با اتاق بار سمت راست'],
 ['cabLeftLower','خط مرکزی کابین با اتاق بار سمت چپ'],
 ['seatPanel','فاصله لبه اتاق بار وسط از سینی پشت صندلی']
];
const bedSides=[[1,2],[3,4],[5,6]];
const bedCentre=7;
const bedGroup=id=>['edge','gap','axis','centre'][Math.floor((id-1)/2)];
const bedInk={edge:'#147765',gap:'#346da4',axis:'#7953a0',centre:'#9b5b13'};
function bedToggleLabel(){
 return ({en:'Show measurement points',zh:'显示测量点'})[document.documentElement.lang]||'نمایش نقاط اندازه‌گیری';
}
function bedDiagram(prefix='bed-',print=false){
 const path='./assets/rely-r8-bed.webp',src=esc(window.BAMCO_RELEASE?.asset(path)||path);
 const pin=(n,x,y,h)=>`<button type="button" class="bed-pin" data-bed-group="${bedGroup(n)}" data-bed-pin="${n}" style="left:${x/4.8}%;top:${y/h*100}%" aria-label="${bedMeasures[n-1][1]}" aria-controls="${prefix}${n}"><span data-no-translate style="pointer-events:none">${bedValue(n)}</span></button>`;
 const measure=(n,x1,x2,y,line)=>{
  const arrow=`M${x1} ${y}H${x2}M${x1+6} ${y-5}L${x1} ${y}l6 5M${x2-6} ${y-5}L${x2} ${y}l-6 5`;
  return `<g class="bed-dim" data-bed-group="${bedGroup(n)}" data-bed-dim="${n}" color="${bedInk[bedGroup(n)]}" fill="none" stroke-linecap="round" stroke-linejoin="round">
   <path d="${line}" stroke="#fff" opacity=".92" stroke-width="3.1"/><path d="${line}" stroke="currentColor" stroke-width="1.45" stroke-dasharray="3.2 3.2"/>
   <path d="${arrow}" stroke="#fff" stroke-width="4.3"/><path d="${arrow}" stroke="currentColor" stroke-width="2.55"/></g>`;
 };
 // Each view can be serialized independently for PDF. Keep clip IDs local to
 // its surface and orientation, even when the form and report share a page.
 function view(kind,title,reverse=false){
  const top=kind==='top',h=top?210:176,id=prefix+kind+'-';
  const [upper,middle,lower]=bedSides.map(pair=>pair[reverse?0:1]);
  const mirror=x=>reverse?480-x:x;
  const layer=(clip,x,y,scale)=>`<g transform="translate(${x} ${y}) scale(${scale})"><g clip-path="url(#${id}${clip})"><use href="#${id}truck"/></g></g>`;
  // Source coordinates are in the 1402 x 1122 two-view illustration.
  const clips=top?`
   <clipPath id="${id}cab"><rect width="923.5" height="555"/></clipPath>
   <clipPath id="${id}box"><rect x="924.5" width="477.5" height="555"/></clipPath>`:`
   <clipPath id="${id}cab"><path d="M0 575H960V754L930 760 923 876 918 983 918 1040H0Z M0 1040H680V1122H0Z"/></clipPath>
   <clipPath id="${id}box"><path d="M932 757H1402V1122H944V989H923L929 845Z"/></clipPath>
   <linearGradient id="${id}frame" x1="0" x2="0" y1="0" y2="100%"><stop stop-color="#08191c"/><stop offset=".38" stop-color="#475357"/><stop offset="1" stop-color="#1f2c30"/></linearGradient>
   <radialGradient id="${id}ground"><stop stop-color="#132f30" stop-opacity=".19"/><stop offset="1" stop-color="#355a54" stop-opacity="0"/></radialGradient>`;
  const shadow=(x1,x2)=>`<g fill="url(#${id}ground)"><ellipse cx="240" cy="155" rx="221" ry="7"/><ellipse cx="${x1}" cy="155.3" rx="47" ry="3.8"/><ellipse cx="${x2}" cy="155.3" rx="47" ry="3.8"/></g>`;
  const whole=print?'':`<g class="bed-whole">${top?'':shadow(109,349)}<g class="bed-truck">${top?layer('all',20.5,18.3,.314):layer('all',29.5,-175.3,.30)}</g></g>`;
  const drawing=top?`
   <rect x="287.4" y="50" width="37.5" height="110" rx="3" fill="#eaf3f1"/>
   <g class="bed-truck">${layer('cab',13.1,22.2,.3)}${layer('box',45.8,22.2,.3)}</g>
   <path d="M289.6 46v118M323.5 46v118" stroke="#28594f" opacity=".6"/>
   ${measure(bedSides[0][0],291,322,52,'M306.5 52V20')}${measure(bedSides[0][1],291,322,158,'M306.5 158V190')}${measure(bedCentre,291,322,105,'M322 105H369')}`:`
   ${shadow(93.1,364.4)}
   <g class="bed-truck">${layer('cab',16.15,-168.7,.294)}${layer('box',49.2,-168.7,.294)}</g>
   <path d="M284 120h44v5h-44z" fill="#111b20"/><path d="M284 124h44v6h-44z" fill="url(#${id}frame)"/>
   <path d="M289.5 54L286.45 120M323.2 54L320.8 120" stroke="#28594f" opacity=".6"/>
   ${measure(upper,291,322,61,'M306.5 61V24')}${measure(middle,290,321,86,'M290 86H235')}${measure(lower,289,320,111,'M306.5 111V151')}`;
  const pins=top?pin(bedSides[0][0],306.5,19,h)+pin(bedSides[0][1],306.5,191,h)+pin(bedCentre,369,105,h):
   pin(upper,mirror(306.5),24,h)+pin(middle,mirror(235),86,h)+pin(lower,mirror(306.5),151,h);
  const toggle=top&&!print?`<button type="button" class="bed-toggle" data-no-translate aria-pressed="true" aria-label="${bedToggleLabel()}" title="${bedToggleLabel()}">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.5"/><path class="bed-eye-off" d="M3 3l18 18"/></svg></button>`:'';
  return `<div class="bed-view"><span>${title}</span>${toggle}<div class="bed-sketch">
   <svg viewBox="0 0 480 ${h}" aria-hidden="true" data-no-translate>
    <defs><image id="${id}truck" data-bed-art="" width="1402" height="1122" href="${src}"/>
     ${clips}${print?'':`<clipPath id="${id}all"><rect y="${top?0:575}" width="1402" height="${top?555:547}"/></clipPath>`}</defs>
    <g transform="${reverse?'translate(480 0) scale(-1 1)':'translate(0 0)'}">${whole}<g class="bed-separated">${drawing}</g></g>
   </svg>${pins}</div></div>`;
 }
 return view('top','نمای بالا')+view('left','نمای سمت چپ')+view('right','نمای سمت راست',true);
}
function hasBed({body,driveType}){
 return body==='Pickup'||body==='Off-road'||driveType==='4WD';
}
function bedChange(before,after){
 if(!Number.isFinite(before)||!Number.isFinite(after)||before===0)return null;
 const percentage=(after-before)/before*100;
 return Number.isFinite(percentage)?percentage:null;
}
function bedPercent(value,signed=true){
 if(!Number.isFinite(value))return '—';
 const sign=value<0?'−':signed&&value>0?'+':'';
 const amount=Math.abs(value);
 const text=amount>0&&amount<0.01?'<'+bedValue(0.01):bedValue(Number(amount.toFixed(2)));
 return sign+text+(window.BAMCO_I18N?.language==='fa'?'٪':'%');
}
const bedLimits=[0.5,1,1.5,2];
const bedRatings=['عالی','مطلوب','قابل قبول مشروط','نیازمند بررسی مهندسی','نامطلوب و نیازمند ریشه‌یابی'];
function bedDifference(a,b,absolute=false){
 if(!Number.isFinite(a)||!Number.isFinite(b))return null;
 // Subtract at the recorded decimal precision, including values such as 4.4 − 2.4.
 const decimals=v=>{
  const [base,exp=0]=String(v).split('e');
  return (base.split('.')[1]?.length||0)-Number(exp);
 };
 const diff=Number((a-b).toFixed(Math.min(100,Math.max(0,decimals(a),decimals(b)))));
 return absolute?Math.abs(diff):diff;
}
function bedLevel(mm){
 if(!Number.isFinite(mm))return null;
 return bedLimits.filter(limit=>Math.abs(mm)>limit).length;
}
function bedRating(level){
 const label=bedRatings[level]||'اندازه‌گیری ناقص';
 return window.BAMCO_I18N?.text(label)||label;
}
function bedRows(config={}){
 return bedMeasures.map(([key,label],i)=>{
  const before=config.bedReadingsMm?.before?.[key],after=config.bedReadingsMm?.after?.[key];
  const delta=bedDifference(after,before);
  return {id:i+1,key,label,before,after,delta,level:bedLevel(delta),change:bedChange(before,after),legacy:config.bedMeasurementsMm?.[key]};
 });
}
function bedAnalysis(config){
 const rows=bedRows(config);
 const pairs=bedSides.map(([right,left])=>{
  const a=rows[left-1],b=rows[right-1];
  // Opposing movements count even when the absolute left/right gap stays the same.
  const delta=bedDifference(a.delta,b.delta,true);
  return {left,right,delta,level:bedLevel(delta),
   before:bedDifference(a.before,b.before,true),after:bedDifference(a.after,b.after,true)};
 });
 const all=[...rows,...pairs],available=all.filter(r=>r.level!==null);
 const peak=available.length?Math.max(...available.map(r=>Math.abs(r.delta))):null;
 const complete=available.length===all.length;
 return {rows,pairs,peak,complete,level:complete?bedLevel(peak):null,worst:bedLevel(peak)};
}
function bedValue(value,signed=false){
 if(!Number.isFinite(value))return '—';
 const digits=String(Math.abs(value));
 const localized=window.BAMCO_I18N?.formatDigits(digits,undefined,'decimal')??digits;
 return (value<0?'−':signed&&value>0?'+':'')+localized;
}
function showBedMeasurements(){
 const panel=byId('bedMeasurements');
 panel.hidden=!hasBed({body:byId('body').value,driveType:byId('driveType').value});
 for(const input of panel.querySelectorAll('input'))input.disabled=panel.hidden||readOnly;
}
function bedNumber(field){
 const raw=field.value.trim();
 if(!raw)return null;
 return /^[0-9۰-۹٠-٩]+(?:[.,٫][0-9۰-۹٠-٩]+)?$/.test(raw)?num(raw.replace(',','.')):NaN;
}
function bedFields(analysis,report=false){
 const tr=label=>esc(window.BAMCO_I18N?.text(label)||label);
 const badge=r=>`<span class="bed-badge" data-bed-status data-no-translate>${esc(bedRating(r.level))}</span>`;
 const value=(label,v,attrs)=>`<div><span>${tr(label)}</span><strong dir="ltr" data-no-translate ${attrs}>${esc(v)}</strong></div>`;
 const point=id=>{
  const r=analysis.rows[id-1];
  const field=(label,after)=>report?value(label,bedValue(after?r.after:r.before),''):
   `<label><span>${tr(label)}</span><input id="bed-${after?'after-':''}${id}" aria-describedby="bed-name-${id}" type="text" inputmode="decimal" dir="ltr" data-numeric="decimal" data-bed-field="${id}" autocomplete="off" placeholder="—"></label>`;
  const name=report?`<span>${tr(r.label)}</span>`:`<label id="bed-name-${id}" for="bed-${id}">${tr(r.label)}</label>`;
  const percent=report?value('درصد تغییر',bedPercent(r.change),'data-sign="'+(r.change===null?'':Math.sign(r.change))+'"'):
   `<div><span>${tr('درصد تغییر')}</span><output data-no-translate dir="ltr" id="bed-delta-${id}" for="bed-${id} bed-after-${id}"></output></div>`;
  return `<div class="bed-line" data-bed-group="${bedGroup(id)}" data-bed-row="${id}" data-bed-level="${r.level??''}" ${report?'id="rd-bed-'+id+'" tabindex="0"':''}>
   <b data-no-translate>${bedValue(id)}</b>${name}
   <div class="bed-pair">
    ${field('قبل از پیمایش',false)}${field('بعد از پیمایش',true)}
    ${value('تغییر (میلی‌متر)',bedValue(r.delta,true),'data-bed-mm')}${percent}
   </div>
   <div class="bed-verdict">${badge(r)}</div>
   <div class="bed-old" ${Number.isFinite(r.legacy)?'':'hidden'}><span>${tr('ثبت قبلی بدون تعیین زمان')}</span><bdi dir="ltr" data-no-translate>${bedValue(r.legacy)}</bdi></div>
  </div>`;
 };
 const paired=analysis.pairs.map(p=>`<div class="bed-duo" data-bed-group="${bedGroup(p.right)}">
    ${point(p.right)}${point(p.left)}
    <div class="bed-balance" ${report?'id="rd-bed-'+p.right+'-'+p.left+'" tabindex="-1"':''} data-bed-pair="${p.right}-${p.left}" data-bed-level="${p.level??''}">
     <b>${tr('عدم تقارن')} <bdi dir="ltr" data-bed-ids data-no-translate>${bedValue(p.right)} ↔ ${bedValue(p.left)}</bdi></b>
     ${value('اختلاف قبل',bedValue(p.before),'data-gap-before')}
     ${value('اختلاف بعد',bedValue(p.after),'data-gap-after')}
     ${value('عدم تقارن (میلی‌متر)',bedValue(p.delta),'data-bed-mm')}
     ${badge(p)}
    </div>
   </div>`).join('');
 return paired+point(bedCentre);
}
function refreshBedFields(panel){
 const readings={before:{},after:{}};
 bedMeasures.forEach(([key],i)=>{
  readings.before[key]=bedNumber(byId('bed-'+(i+1)));
  readings.after[key]=bedNumber(byId('bed-after-'+(i+1)));
 });
 const result=bedAnalysis({bedReadingsMm:readings});
 const write=(node,text)=>{if(node.textContent!==text)node.textContent=text};
 const update=(el,r,signed)=>{
  el.dataset.bedLevel=r.level??'';
  write(el.querySelector('[data-bed-mm]'),bedValue(r.delta,signed));
  write(el.querySelector('[data-bed-status]'),bedRating(r.level));
 };
 for(const r of result.rows){
  const out=byId('bed-delta-'+r.id);
  out.dataset.sign=r.change===null?'':Math.sign(r.change);
  write(out,bedPercent(r.change));
  update(out.closest('.bed-line'),r,true);
 }
 for(const p of result.pairs){
  const el=panel.querySelector('[data-bed-pair="'+p.right+'-'+p.left+'"]');
  update(el,p,false);
  write(el.querySelector('[data-gap-before]'),bedValue(p.before));
  write(el.querySelector('[data-gap-after]'),bedValue(p.after));
  write(el.querySelector('[data-bed-ids]'),bedValue(p.right)+' ↔ '+bedValue(p.left));
 }
}
function highlightBed(panel,n){
 const selected=String(n||'').split('-');
 for(const node of panel.querySelectorAll('[data-bed-row],[data-bed-dim],[data-bed-pin]')){
  const {bedRow,bedDim,bedPin}=node.dataset;
  node.classList.toggle('bed-selected',selected.includes(bedRow||bedDim||bedPin));
 }
}
function renderBedMeasurements(){
 const panel=byId('bedMeasurements');
 if(!panel.querySelector('.bed-sketch')){
  panel.querySelector('.bed-views').innerHTML=bedDiagram();
  panel.querySelector('.bed-fields').innerHTML=bedFields(bedAnalysis(conf()));
  panel.addEventListener('focusin',e=>highlightBed(panel,e.target.dataset.bedField||e.target.dataset.bedPin));
  panel.addEventListener('click',e=>{
   const n=e.target.closest('[data-bed-pin]')?.dataset.bedPin;
   if(!n)return;
   const before=byId('bed-'+n),after=byId('bed-after-'+n);
   highlightBed(panel,n);
   (before.value&&!after.value?after:before).focus();
   before.closest('.bed-line').scrollIntoView?.({block:'nearest'});
  });
  const refresh=e=>{if(e.target.dataset.bedField){e.target.setCustomValidity('');refreshBedFields(panel)}};
  panel.addEventListener('input',refresh);
  panel.addEventListener('change',refresh);
  new MutationObserver(()=>{
   const toggle=panel.querySelector('.bed-toggle');
   toggle.title=bedToggleLabel();toggle.setAttribute('aria-label',toggle.title);
   for(const node of panel.querySelectorAll('[data-bed-row]>b,[data-bed-pin]>span')){
    node.textContent=bedValue(Number(node.parentElement.dataset.bedRow||node.parentElement.dataset.bedPin));
   }
   refreshBedFields(panel);
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 }
 showBedMeasurements();
 const toggle=panel.querySelector('.bed-toggle');
 toggle.disabled=false;
 toggle.setAttribute('aria-pressed','true');
 panel.querySelector('.bed-views').classList.remove('bed-unmarked');
 highlightBed(panel,'');
 for(const {id,before,after,legacy} of bedRows(conf())){
  const a=byId('bed-'+id),b=byId('bed-after-'+id);
  a.value=before??'';b.value=after??'';
  a.setCustomValidity('');b.setCustomValidity('');
  const prior=a.closest('.bed-line').querySelector('.bed-old');
  prior.hidden=!Number.isFinite(legacy);
  prior.querySelector('bdi').textContent=bedValue(legacy);
 }
 refreshBedFields(panel);
}
function readBedMeasurements(config){
 if(byId('bedMeasurements').hidden)return true;
 // Retain retired wheel-arch readings without assigning them to the new cab gaps.
 const old=config.bedReadingsMm;
 const readings={before:{...old?.before},after:{...old?.after}};
 for(const [i,[key]] of bedMeasures.entries()){
  for(const period of ['before','after']){
   const field=byId((period==='before'?'bed-':'bed-after-')+(i+1));
   const value=bedNumber(field);
   if(value===null){delete readings[period][key];continue}
   if(!Number.isFinite(value)){
    field.setCustomValidity(window.BAMCO_I18N?.text('فاصله را به میلی‌متر وارد کنید.')||'فاصله را به میلی‌متر وارد کنید.');
    field.reportValidity();return false;
   }
   readings[period][key]=value;
  }
 }
 config.bedReadingsMm=readings;
 return true;
}
function usesDrivePolicy(config){
 return caseType==='drive'&&config.drivePlanVersion===2&&!!config.driveSettings;
}
// A score, even a draft form or zero mileage, fixes the route up to that day.
// Protect the entire prefix, including gaps before the last recorded day.
function protectedDriveDays(){
 let last=conf().driveQuestionLock?.count||0;
 const keep=day=>{if(Number.isInteger(+day)&&day>last)last=+day};
 for(const day of Object.keys(state.mileage?.drive||{}))keep(day);
 for(const rows of [state.records,state.missions,state.missions?.['excluded:general']]){
  for(const key of Object.keys(rows||{})){
   const match=/^drive:(\d+)(?::|$)/.exec(key);
   if(match)keep(match[1]);
  }
 }
 for(const a of state.missions?.['alignment:general']?.assignments||[])if(a.section==='drive')keep(a.day);
 return last;
}
const driveIcons={
 required:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><path d="m9 10 2 2 4-4"/>',
 expand:'<path d="m6 9 6 6 6-6"/>',
 route:'<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M9 6h8a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h8"/>',
 lock:'<rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/>',
 edit:'<path d="m15 5 4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
 distance:'<path d="M3 18a10 10 0 1 1 18 0Z"/><path d="m12 14 5-5M6 13h1m5-6v1m5 5h1"/><circle cx="12" cy="14" r="1"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 avoid:'<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6 18.4 18.4"/>',
 arrow:'<path d="M4 12h16M10 6l-6 6 6 6"/>'
};
function driveIcon(name){
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+driveIcons[name]+'</svg>';
}
function driveLock(day){
 return driveIcon('lock')+'<span>ثابت تا پایان روز '+number(day)+'</span>';
}
let driveEditor;
function driveCityEditor(config,minimum){
 const solver=window.BAMCO_DRIVE_SOLVER,box=byId('drivePolicyPreview');
 const approved=config.driveApproved,days=config.driveDays||[];
 const submit=byId('vehicleForm').querySelector('[type=submit]');
 const normalize=solver?.normalizeCity||planner.cityName;
 const fromRoad=row=>solver?.routeCities?.(row)||[row.origin,row.destination];
 const available=(DB.roadCatalog||[]).filter(r=>r.active!==false).flatMap(fromRoad);
 const groups=[
  {id:'driveRequiredCities',title:'شهرهای اجباری',icon:'required'},
  {id:'driveForbiddenCities',title:'شهرهای ممنوع',icon:'avoid'}
 ];
 const names=[...new Set(available.concat(groups.flatMap(g=>config[g.id]||[])).map(normalize).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fa'));
 const card=byId('driveRevision'),select=byId('driveKeepDays'),toggle=byId('driveEditRemaining');
 const canEdit=!readOnly&&hasPermission('setup');
 let revising=false;
 const count=()=>revising?Number(select.value):0;
 const frozen=()=>!canEdit||!!(minimum&&!revising);
 const resetGroup=g=>{g.selected=new Set((config[g.id]||[]).map(normalize))};
 function refreshCities(){
  const blocked=[count()?days[count()-1]?.destination:byId('driveOrigin').value,byId('driveDestination').value].map(normalize);
  for(const g of groups){
   const other=groups.find(row=>row!==g);
   g.trigger.disabled=frozen();
   g.trigger.querySelector('span').textContent=g.selected.size?number(g.selected.size)+' شهر':'انتخاب شهرها';
   if(frozen())g.close();
   for(const input of g.inputs){
    input.checked=g.selected.has(input.value);
    const conflict=other.selected.has(input.value)||(g===groups[1]&&blocked.includes(input.value));
    input.disabled=frozen()||!input.checked&&conflict;
   }
   g.tags.replaceChildren();
   for(const city of g.selected){
    const tag=document.createElement('button');
    tag.type='button';tag.disabled=frozen();tag.textContent=city;tag.dataset.city=city;
    if(!frozen()){
     tag.setAttribute('aria-label','حذف '+city);
     tag.insertAdjacentHTML('beforeend',driveIcon('close'));
     tag.onclick=()=>{g.selected.delete(city);g.trigger.dispatchEvent(new Event('change',{bubbles:true}));g.trigger.focus()};
    }
    g.tags.append(tag);
   }
  }
 }
 for(const g of groups){
  resetGroup(g);
  const el=document.createElement('div');el.className='drive-city-filter';el.id=g.id;
  el.innerHTML=`
   <div class="drive-filter-title"><strong id="${g.id}Label">${driveIcon(g.icon)}${g.title}</strong>
    <button type="button" class="drive-choose" aria-labelledby="${g.id}Label ${g.id}Button" id="${g.id}Button" aria-controls="${g.id}Panel" aria-expanded="false"><span></span>${driveIcon('expand')}</button>
   </div>
   <div class="drive-filter-tags" aria-live="polite"></div>
   <div class="drive-filter-body" id="${g.id}Panel" hidden>
    <input type="search" autocomplete="off" placeholder="جستجوی شهر" aria-label="جستجوی شهر">
    <div role="group" aria-labelledby="${g.id}Label" class="drive-city-options"></div>
    <small hidden>شهری پیدا نشد.</small>
   </div>`;
  byId('driveCityFilters').append(el);
  const panel=el.querySelector('.drive-filter-body'),search=el.querySelector('[type=search]'),list=el.querySelector('.drive-city-options');
  g.trigger=el.querySelector('button');g.tags=el.querySelector('.drive-filter-tags');
  g.inputs=names.map(name=>{
   const label=document.createElement('label'),input=document.createElement('input');
   input.type='checkbox';input.value=name;
   label.append(input,document.createTextNode(name));list.append(label);
   input.onchange=()=>{if(!input.disabled)input.checked?g.selected.add(name):g.selected.delete(name)};
   return input;
  });
  const clean=s=>normalize(s).replace(/[\s\u200c]/g,'').replace(/آ/g,'ا');
  search.oninput=()=>{
   const q=clean(search.value);
   for(const input of g.inputs)input.parentElement.hidden=!clean(input.value).includes(q);
   el.querySelector('small').hidden=g.inputs.some(input=>!input.parentElement.hidden);
  };
  g.close=()=>{panel.hidden=true;g.trigger.setAttribute('aria-expanded','false')};
  g.trigger.onclick=()=>{
   if(!panel.hidden){g.close();return}
   groups.forEach(item=>item.close());panel.hidden=false;
   g.trigger.setAttribute('aria-expanded','true');search.value='';search.oninput();search.focus();
  };
  panel.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();g.close();g.trigger.focus()}
   if(e.key==='Enter'&&e.target===search){e.preventDefault();g.inputs.find(i=>!i.disabled&&!i.parentElement.hidden)?.focus()}
  };
 }
 function refresh(){
  const fixed=count(),saved=days[fixed-1];
  for(const key of vehicleKeys){
   const el=byId(key);el.disabled=!canEdit||!!minimum||revising;el._refreshDropdown?.();
  }
  byId('driveKm').disabled=byId('driveKm').readOnly=frozen();
  byId('driveOrigin').disabled=frozen()||revising;
  byId('driveDestination').disabled=frozen();
  for(const id of ['driveOrigin','driveDestination'])byId(id)._refreshDropdown?.();
  byId('driveRevisionOptions').hidden=!revising;
  toggle.setAttribute('aria-expanded',String(revising));
  toggle.innerHTML=revising?driveIcon('close')+'انصراف':driveIcon('edit')+'ویرایش ادامه مسیر';
  byId('driveRevisionNote').hidden=revising||!minimum;
  submit.textContent=revising?'پیش‌نمایش ادامه مسیر':'ذخیره مشخصات';
  if(saved){
   const km=planner.precision(days.slice(0,fixed).reduce((s,d)=>s+d.km,0));
   byId('driveRevisionOrigin').innerHTML=`
    <div>${driveIcon('pin')}<span>شروع روز ${number(fixed+1)}</span><strong><bdi>${esc(saved.destination)}</bdi></strong></div>
    <div>${driveIcon('distance')}<span>مسافت ثابت</span><strong>${number(km)} کیلومتر</strong></div>`;
  }
  refreshCities();showDriveQuotas();
 }
 card.hidden=!approved||!days.length||(!canEdit&&!minimum)||(!minimum&&days.length<2);
 toggle.hidden=!canEdit||minimum>=days.length;
 if(!card.hidden){
  if(minimum)byId('driveRevisionNote').innerHTML=minimum>days.length
   ?'برای روزی خارج از برنامه اطلاعات ثبت شده است. روزهای تخصیص سوالات را بررسی کنید.'
   :minimum===days.length?driveIcon('lock')+'همه روزها ثابت‌اند':driveLock(minimum);
  for(let n=Math.max(minimum,1);n<days.length;n++)select.add(new Option('روز '+number(n)+' · '+days[n-1].destination,String(n)));
  select.onchange=refresh;
  toggle.onclick=()=>{
   if(!canEdit||!select.value)return;
   revising=!revising;
   if(!revising){
    for(const g of groups){resetGroup(g);g.close()}
    byId('driveKm').value=config.driveTarget;
    byId('driveDestination').value=config.endCity;
   }
   for(const key of vehicleKeys)byId(key).value=config[key];
   byId('driveOrigin').value=config.startCity;
   showBedMeasurements();
   toggle.dispatchEvent(new Event('change',{bubbles:true}));refresh();
  };
 }
 box.addEventListener('change',e=>{
  if(e.target.closest('#driveCityFilters')&&!e.target.matches('[type=search]')||['driveOrigin','driveDestination'].includes(e.target.id)){
   refreshCities();showDriveQuotas();
  }
 });
 const changed=()=>revising||groups.some(g=>g.selected.size!==(config[g.id]||[]).length||(config[g.id]||[]).some(city=>!g.selected.has(normalize(city))));
 driveEditor={config,count,changed,values:()=>groups.map(g=>[...g.selected])};
 refresh();
}
function reviewDriveRevision(config,count,allocation){
 const dialog=document.createElement('dialog'),previous=conf();
 dialog.id='driveRevisionPreview';dialog.className='day-picker-dialog';dialog.setAttribute('aria-labelledby','driveRevisionTitle');
 const solver=window.BAMCO_DRIVE_SOLVER,required=config.driveRequiredCities;
 const covered=new Map();
 for(const day of config.driveDays)for(const leg of day.legs){
  const names=solver.routeCities(leg.routeMap||leg);
  for(const name of names)if(required.includes(name)&&!covered.has(name))covered.set(name,day.day);
 }
 const badges=[...covered].map(([name,day])=>`<span>${driveIcon('pin')}<bdi>${esc(name)}</bdi> · روز ${number(day)}</span>`);
 if(config.driveForbiddenCities.length){
  const names=config.driveForbiddenCities.map(name=>'<bdi>'+esc(name)+'</bdi>').join('، ');
  badges.push(`<span class="forbidden">${driveIcon('avoid')}<span>ممنوع در ادامه مسیر · ${names}</span></span>`);
 }
 const dayRows=config.driveDays.slice(count).map(day=>{
  const stops=[];
  for(const leg of day.legs){
   if(stops.at(-1)!==leg.origin)stops.push(leg.origin);
   if(leg.routeMap&&leg.offset==null)for(const name of solver.routeCities(leg.routeMap)){
    if(name!==leg.origin&&name!==leg.destination&&required.includes(name))stops.push(name);
   }
   stops.push(leg.destination);
  }
  const path=stops.map(name=>`<bdi>${required.includes(name)?'<mark>'+esc(name)+'</mark>':esc(name)}</bdi>`).join(driveIcon('arrow'));
  return `<tr><th scope="row">${number(day.day)}</th><td><div class="drive-preview-route">${path}</div></td><td>${number(day.km)}</td><td>${number(allocation.byDay.get(day.day)?.length)}</td></tr>`;
 }).join('');
 const details=c=>`<strong><span>${number(c.driveDays.length)} روز</span><span>${number(c.driveKm)} کیلومتر</span></strong>`;
 dialog.innerHTML=`<header class="day-picker-heading">
   <span class="drive-revision-symbol">${driveIcon('calendar')}</span>
   <h2 id="driveRevisionTitle">پیش‌نمایش برنامه</h2>
   <button type="button" id="drivePreviewClose" aria-label="بستن">${driveIcon('close')}</button>
  </header>
  <div class="drive-preview-body">
   <div class="planner-summary">
    <div class="planner-metric"><span>برنامه فعلی</span>${details(previous)}</div>
    <div class="planner-metric"><span>برنامه جدید</span>${details(config)}</div>
   </div>
   <div class="drive-revision-cities"><span class="drive-locked">${driveLock(count)}</span>${badges.join('')}</div>
   ${dayRows?`<table aria-label="ادامه مسیر">
    <thead><tr><th scope="col">روز</th><th scope="col">مسیر</th><th scope="col">کیلومتر</th><th scope="col">سؤال</th></tr></thead>
    <tbody>${dayRows}</tbody>
   </table>`:'<div class="drive-preview-empty">روز جدیدی اضافه نمی‌شود.</div>'}
  </div>
  <footer>
   <button type="button" id="driveConfirmRevision" class="primary">${driveIcon('check')}تأیید و ذخیره</button>
   <button type="button" id="driveCancelRevision" autofocus>بازگشت</button>
  </footer>`;
 document.body.append(dialog);
 return new Promise(resolve=>{
  function finish(ok){
   window.removeEventListener('popstate',cancel);
   document.removeEventListener('bamco:assessment-close',cancel);
   document.removeEventListener('bamco:render',check);
   dialog.onclose=dialog.oncancel=null;
   if(dialog.open)dialog.close?.();
   dialog.remove();resolve(ok);
  }
  const cancel=()=>finish(false),check=()=>{if(state.tab!=='setup'||conf()!==previous)cancel()};
  dialog.oncancel=cancel;dialog.onclose=cancel;
  byId('driveConfirmRevision').onclick=()=>finish(true);
  byId('drivePreviewClose').onclick=cancel;
  byId('driveCancelRevision').onclick=cancel;
  window.addEventListener('popstate',cancel);
  document.addEventListener('bamco:assessment-close',cancel);
  document.addEventListener('bamco:render',check);
  if(dialog.showModal)dialog.showModal();else dialog.open=true;
 });
}
function plannerCities(originId,city,destinationId,destination){
 return `
   <div class="durability-cities">
    <div class="durability-city">
     <label for="${originId}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
       <path d="M20 10c0 5.3-8 12-8 12S4 15.3 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
      </svg>شهر شروع</label>${city}
    </div>
    <div class="start-city-illustration" aria-hidden="true"></div>
    <div class="durability-city">
     <label for="${destinationId}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
       <path d="M5 22V4c6-4 8 4 15 0v11c-7 4-9-4-15 0"/>
       <path fill="currentColor" stroke="none" d="M5 4q2-1.6 5-.4v5.5q-3-1.2-5 .4Zm5 5.1 5 1.4V16l-5-1.4Zm5-4.1q2.5.8 5-1v5.5q-2.5 1.8-5 1Z"/>
      </svg>شهر پایان</label>${destination}
    </div>
   </div>`;
}
function renderDriveSetup(config){
 const modern=usesDrivePolicy(config);
 driveEditor=null;
 byId('vehicleForm').querySelector('[type=submit]').textContent='ذخیره مشخصات';
 for(const key of vehicleKeys)byId(key).disabled=readOnly;
 const distance=byId('driveKm'),field=distance.closest('.field');
 byId('drivePolicyPreview')?.remove();
 byId('driveRevision')?.remove();
 byId('driveTargetValue')?.remove();byId('driveTargetLimits')?.remove();
 field.classList.toggle('dp-slider',modern);
 const caption=field.querySelector('label');
 distance.setCustomValidity('');distance.disabled=readOnly;
 if(!modern){
  if(caption.dataset.modern)caption.textContent='قابلیت رانندگی (کیلومتر)';
  delete caption.dataset.modern;
  distance.type='text';distance.readOnly=true;distance.dataset.numeric='true';
  distance.value=number(config.driveKm).replace(/[,٬]/g,'');
  return;
 }
 caption.textContent='هدف پیمایش قابلیت رانندگی (کیلومتر)';caption.dataset.modern='yes';
 const settings=config.driveSettings,cities=planner.driveCities(settings);
 const minimum=config.driveApproved?protectedDriveDays():0;
 const frozen=readOnly||!!minimum;
 const range=planner.driveRange(settings),target=config.driveTarget||planner.driveTarget(settings);
 // Never round an already assigned distance to a new step.
 if(config.driveApproved&&planner.driveTarget(settings,target)!==target){
  range.min=Math.min(range.min,target);range.max=Math.max(range.max,target);range.step=1;
 }
 distance.type='range';delete distance.dataset.numeric;
 Object.assign(distance,{min:range.min,max:range.max,step:range.step,value:String(target),readOnly:!!frozen,disabled:!!frozen});
 const output=document.createElement('output');output.id='driveTargetValue';output.setAttribute('for','driveKm');
 const bounds=document.createElement('div');bounds.id='driveTargetLimits';bounds.dir='ltr';
 for(const value of [range.min,range.max]){
  const el=document.createElement('bdi');el.textContent=number(value);bounds.append(el);
 }
 field.append(output,bounds);
 const box=document.createElement('section');
 box.id='drivePolicyPreview';box.className='durability-planner-setup';
 box.setAttribute('aria-labelledby','driveCapsTitle');
 box.innerHTML=`
  <h2 id="driveCapsTitle">سقف پیمایش روزانه مسیرهای قابلیت رانندگی</h2>
  <div id="driveCaps" class="formgrid">
   ${plannerCities('driveOrigin','<select required id="driveOrigin"></select>','driveDestination','<select required id="driveDestination"></select>')}
   <div id="driveCityFilters"></div>
   <div id="driveQuotas" class="durability-routes" role="group" aria-labelledby="driveCapsTitle"></div>
  </div>
  <div class="planner-summary">
   <div class="planner-metric"><span>هدف پیمایش قابلیت رانندگی</span><strong><bdi id="driveTargetSummary"></bdi> <small>کیلومتر</small></strong></div>
   <div class="planner-metric"><span>سیستم محرک</span><strong id="driveProfileName"></strong></div>
  </div>
  <p role="status" id="drivePlanStatus"></p>`;
 byId('durabilityCaps').closest('section').after(box);
 box.insertAdjacentHTML('afterend',`
  <section id="driveRevision" class="drive-revision-card" hidden aria-labelledby="driveRevisionHeading">
   <div class="drive-revision-head">
    <span class="drive-revision-symbol">${driveIcon('route')}</span>
    <h2 id="driveRevisionHeading">تغییر برنامه</h2>
    <div id="driveRevisionNote" class="drive-locked" hidden></div>
    <button id="driveEditRemaining" type="button" aria-controls="driveRevisionOptions" aria-expanded="false"></button>
   </div>
   <div id="driveRevisionOptions" hidden>
    <div class="drive-keep"><label for="driveKeepDays">ثابت تا پایان</label><select id="driveKeepDays"></select></div>
    <div id="driveRevisionOrigin" role="status"></div>
   </div>
  </section>`);
 for(const [id,key] of [['driveOrigin','startCity'],['driveDestination','endCity']]){
  const select=byId(id),value=config[key]||settings[key];
  const options=config.driveApproved&&value&&!cities[key].includes(value)?[value,...cities[key]]:cities[key];
  for(const name of options)select.add(new Option(name,name));
  select.value=options.includes(value)?value:options[0];
  select.disabled=!!frozen;
 }
 driveCityEditor(config,minimum);
}
function driveInputsChanged(config){
 return driveEditor?.changed()||num(byId('driveKm').value)!==config.driveTarget||byId('driveType').value!==conf().driveType
  ||byId('driveOrigin').value!==config.startCity||byId('driveDestination').value!==config.endCity;
}
function showDriveQuotas(){
 const config=conf(),settings=config.driveSettings;
 if(!byId('driveQuotas')||!usesDrivePolicy(config))return;
 const target=num(byId('driveKm').value),key=driveProfile(byId('driveType').value),profile=settings.profiles[key];
 byId('driveTargetValue').textContent=byId('driveTargetSummary').textContent=number(target);
 byId('driveKm').setAttribute('aria-valuetext',number(target)+' کیلومتر');
 byId('driveProfileName').textContent=key==='yes'?'خودروی دو دیفرانسیل':'خودروی فاقد دو دیفرانسیل';
 const host=byId('driveQuotas');
 if(host.dataset.profile!==key){
  host.dataset.profile=key;
  host.innerHTML=planner.routes.map(r=>plannerRouteCard(r,profile[r.id],{drive:true})).join('');
 }
 for(const r of planner.routes)host.querySelector('[data-road="'+r.id+'"] [data-km]').textContent=number(planner.precision(target*profile[r.id].share/100));
 const status=byId('drivePlanStatus');status.classList.remove('has-error');
 status.textContent=config.driveApproved&&!driveInputsChanged(config)?number(config.driveDays.length)+' روز · '+number(config.driveKm)+' کیلومتر':'';
}
function validateDriveQuestions(config){
 const rules=window.BAMCO_ASSESSMENT_RULES;
 const eligible=activeBank.filter(t=>t.active!==false&&(rules.scopeFor(t)||[]).includes('drive')&&rules.applicable(t,config,snapshot()));
 const allocation=window.BAMCO_DRIVE_QUESTIONS.allocate(eligible,config,state.missions,state.records);
 if(allocation.invalidAssignments?.length)throw Error('روز تخصیص سؤال با برنامهٔ پرونده یا روزهای ثابت سازگار نیست.');
 if(allocation.missing.length){
  if(allocation.missing.some(t=>!t.routeIds.length))throw Error('برای سوالات ایستا و کارگاهی باقیمانده، دست‌کم یک روز جدید لازم است.');
  const missing=new Set(allocation.missing.flatMap(t=>t.routeIds));
  throw Error('برای سوالات این مسیرها برنامه‌ای وجود ندارد. سهم مسیرها را بررسی کنید. '+planner.routes.filter(r=>missing.has(r.id)).map(r=>r.name).join('، '));
 }
 return allocation;
}
async function createDriveSchedule(config){
 if(!usesDrivePolicy(config))return true;
 const settings=config.driveSettings,profile=settings.profiles[config.twoDiff],target=num(byId('driveKm').value);
 const status=byId('drivePlanStatus'),startCity=byId('driveOrigin').value,endCity=byId('driveDestination').value;
 const generation=caseGeneration,form=byId('vehicleForm'),button=form.querySelector('[type="submit"]');
 let dirty=false;
 const mark=()=>{dirty=true};
 try{
  const current=conf(),editor=driveEditor;
  const stale='مشخصات تغییر کرده است. دوباره ذخیره کنید.';
  if(editor?.config!==current||!hasPermission('setup'))throw Error('پرونده را دوباره باز کنید.');
  const keep=editor.count(),minimum=protectedDriveDays();
  if((keep||minimum)&&vehicleKeys.some(key=>config[key]!==current[key]))throw Error('مشخصات خودرو باید برای روزهای ثابت حفظ شود.');
  if(config.driveApproved&&!driveInputsChanged(config)){
   // A change of vehicle can introduce questions that need an absent road type.
   // Check the existing calendar without rebuilding it or moving saved days.
   if(vehicleKeys.some(key=>config[key]!==current[key]))validateDriveQuestions(config);
   return true;
  }
  if(!Number.isInteger(keep)||keep<minimum||keep>current.driveDays.length||keep&&startCity!==current.startCity)throw Error('روزهای دارای اطلاعات و شهر شروع باید ثابت بمانند.');
  const [requiredCities,forbiddenCities]=editor.values();
  const lockedDays=current.driveDays.slice(0,keep);
  const checkCurrent=()=>{
   if(dirty||editor!==driveEditor||current!==conf()||keep<protectedDriveDays()||!hasPermission('setup')||readOnly)throw Error(stale);
  };
  if(!Number.isSafeInteger(target)||target!==planner.driveTarget(settings,target))throw Error('پیمایش انتخابی با بازه و گام تنظیمات سازگار نیست.');
  const cities=planner.driveCities(settings);
  if(!cities.startCity.includes(startCity)||!cities.endCity.includes(endCity))throw Error('شهر شروع و پایان را از فهرست مجاز انتخاب کنید.');
  const input={target,profile,startCity,endCity,catalog:DB.roadCatalog,limits:settings.limits,
   requiredCities,forbiddenCities,lockedDays,previousDays:keep?current.driveDays:[]};
  status.textContent='در حال ساخت برنامه پیمایش…';status.classList.remove('has-error');
  button.disabled=true;form.addEventListener('input',mark);form.addEventListener('change',mark);
  const rows=await window.BAMCO_DRIVE_SOLVER.plan(input);
  if(generation!==caseGeneration||!status.isConnected||state.tab!=='setup')return false;
  checkCurrent();
  // Never replace a locked day with a generated object, even after a worker round trip.
  const driveDays=rows.map((row,i)=>i<keep?lockedDays[i]:planner.driveDay({...row,day:i+1,stage:1,stageDay:i+1}));
  if(driveDays.length<keep||keep&&driveDays[keep]&&driveDays[keep].origin!==lockedDays.at(-1).destination)throw Error('ادامه مسیر به روزهای ثابت متصل نیست.');
  const questions=window.BAMCO_DRIVE_QUESTIONS;
  if(keep)config.driveQuestionLock=questions.freeze(candidates('drive'),current,state.missions,state.records,keep);
  const driveKm=planner.precision(driveDays.reduce((sum,row)=>sum+row.km,0));
  Object.assign(config,{driveApproved:true,driveTarget:target,driveDays,driveKm,startCity,endCity,
   driveRequiredCities:requiredCities,driveForbiddenCities:forbiddenCities});
  const allocation=validateDriveQuestions(config);
  if(keep){
   status.textContent='';
   if(!await reviewDriveRevision(config,keep,allocation))return false;
   if(generation!==caseGeneration||!status.isConnected||state.tab!=='setup')return false;
   checkCurrent();
  }
  status.textContent=number(driveDays.length)+' روز · '+number(driveKm)+' کیلومتر';
  return true;
 }catch(error){
  if(generation===caseGeneration&&status.isConnected){
   status.classList.add('has-error');status.textContent=error.message;status.scrollIntoView?.({block:'nearest'});
  }
  return false;
 }finally{
  form.removeEventListener('input',mark);form.removeEventListener('change',mark);
  if(generation===caseGeneration)button.disabled=readOnly;
 }
}
function durabilityRouteCard(route,setupConfig,fixed){
 const share=routeShare(setupConfig,route);
 const cap=(fixed&&!liveDurabilitySettings?conf().routeCaps?.[route.id]:undefined)??routeCap(setupConfig,route);
 return plannerRouteCard(route,{cap,share},{fixed});
}
// Use the same route controls in both tests. Drivability values come from the case's settings.
function plannerRouteCard({id,name},{cap,share},{fixed=false,drive=false}){
 const {icon}=dayRouteAppearance({routeId:id});
 const prefix=drive?'drive-':'';
 return `<div class="durability-route" data-route="${id}" ${drive?'data-road="'+id+'"':''} role="group" aria-label="${esc(name)}">
  <div class="durability-route-head">${icon}<strong id="${prefix}roadTitle-${id}">${esc(name)}</strong></div>
  <label id="${prefix}roadLimit-${id}" for="${prefix}cap-${id}">سقف روزانه (کیلومتر)</label>
  <input id="${prefix}cap-${id}" aria-labelledby="${prefix}roadTitle-${id} ${prefix}roadLimit-${id}" type="text" inputmode="numeric" data-numeric="true" ${drive?'readonly':'required'} value="${number(cap)}">
  <div class="durability-share">
   <label id="${prefix}roadShare-${id}" for="${prefix}share-${id}">سهم مسیر (درصد)</label>
   <input id="${prefix}share-${id}" aria-labelledby="${prefix}roadTitle-${id} ${prefix}roadShare-${id}" type="text" inputmode="decimal" data-numeric="true" ${drive||fixed?'readonly':'required'} value="${number(share)}">
  </div>
  <meter data-share="${id}" min="0" max="100" value="${num(share)}" aria-hidden="true"></meter>
  ${drive?'<div class="drive-allocation"><span>هدف مسیر</span><span><bdi data-km></bdi> <span>کیلومتر</span></span></div>':''}
 </div>`;
}
function renderSetup(){
 const fixed=caseType==='durability',durability=hasDurabilitySetup();
 byId('vehicleForm').dataset.type=caseType||'legacy';
 for(const key of vehicleKeys){
  const field=byId(key),saved=conf()[key];
  field.querySelector('[data-saved-vehicle-value]')?.remove();
  if(saved&&![...field.options].some(o=>o.value===saved)){
   const option=new Option(saved,saved);option.dataset.savedVehicleValue='';field.add(option);
  }
  field.value=saved;
  field.required=true;
 }
 renderBedMeasurements();
 for(const key of fuelKeys){
  const field=byId('docFuel-'+key);
  if(!field.parentElement.querySelector('.spec-fuel-icon'))field.parentElement.insertAdjacentHTML('afterbegin',fuelIcon(key));
  field.value=conf().documentFuel?.[key]??'';
  field.setCustomValidity('');
 }
 const drive=byId('driveKm'),target=byId('durKm'),days=byId('durDays');
 drive.value=number(conf().driveKm).replace(/,/g,'');
 drive.closest('.field').hidden=Boolean(caseType&&caseType!=='drive');
 renderDriveSetup(conf());
 target.closest('.field').hidden=!durability;
 days.closest('.field').hidden=Boolean(caseType);
 byId('setupInfo').hidden=!durability;
 byId('durabilityCaps').closest('section').hidden=!durability;
 const limits=byId('durTargetLimits');limits.hidden=!fixed;byId('durTargetValue').hidden=!fixed;
 target.type=fixed?'range':'text';
 const setupConfig=setupProfileConfig();
 const range=setupConfig.durabilitySettings?.range||planner.defaultRange;
 target.min=fixed?range.min:1;target.max=fixed?range.max:200000;target.step=fixed?range.step:1;
 if(fixed){const [minimum,maximum]=limits.children;minimum.textContent=number(range.min);maximum.textContent=number(range.max)}
 if(fixed)delete target.dataset.numeric;else target.dataset.numeric='true';
 target.value=fixed?String(conf().durKm):number(conf().durKm);
 target.disabled=readOnly||!durability;
 byId('durabilityCaps').replaceChildren();
 if(durability){
  const city='<select id="startCity">'+(fixed?originOptions():[...new Set(DB.roadCatalog.map(r=>r.origin))]).map(city=>'<option value="'+esc(city)+'" '+(city===(conf().startCity||planner.startCity(setupConfig.durabilitySettings))?'selected':'')+'>'+esc(city)+'</option>').join('')+'</select>';
  const destination='<select id="endCity">'+destinationOptions().map(city=>'<option value="'+esc(city)+'" '+(city===planner.endCity({...setupConfig.durabilitySettings,destinations:destinationOptions(),endCity:conf().endCity||setupConfig.durabilitySettings?.endCity},conf().startCity)?'selected':'')+'>'+esc(city)+'</option>').join('')+'</select>';
  byId('durabilityCaps').innerHTML=`
   ${plannerCities('startCity',city,'endCity',destination)}
   <div class="durability-routes" role="group" aria-labelledby="durabilityCapsTitle">
    ${planner.routes.map(route=>durabilityRouteCard(route,setupConfig,fixed)).join('')}
   </div>`;
 }
 updatePlannerPreview();
 document.querySelectorAll('#vehicleForm select').forEach(el=>el._refreshDropdown?.());
}

function mapHtml(p){
 if(state.tab==='drive'&&usesDrivePolicy(conf())&&window.BAMCO_ROUTE_MAP?.chainHtml)return window.BAMCO_ROUTE_MAP.chainHtml(p);
 if(state.tab==='durability'&&p.legs?.length){return progressBars(p)+'<div class="drive-multi-route">'+p.legs.map((leg,i)=>{
  const source=leg.routeMap||DB.roadCatalog.find(r=>r.id===leg.roadId?.replace(/:reverse$/,''));let d=source&&{...source};
  if(d&&d.origin!==leg.origin&&d.destination===leg.origin)d={...d,origin:d.destination,destination:d.origin,originPoint:d.destinationPoint,destinationPoint:d.originPoint,mapStops:d.mapStops?.slice().reverse(),mapPoints:d.mapPoints?.slice().reverse()};
  return '<section class="drive-bank-route"><div class="route-info"><h3>مسیر '+number(i+1)+' · '+esc(leg.route)+'</h3><p>'+esc(leg.loadCondition)+' · '+number(leg.km)+' کیلومتر</p></div>'+(d?window.BAMCO_ROUTE_MAP.bankHtml(d):window.BAMCO_ROUTE_MAP.html(leg))+'</section>';
 }).join('')+'</div>';}
 if(state.tab==='drive'&&p.legs?.length>1){
  let cum=p.cum-p.km;
  return '<div class="drive-multi-route"><div class="drive-plan-summary"><strong>روز '+number(p.day)+'</strong><span>'+number(p.legs.length)+' مسیر · '+number(p.km)+' کیلومتر</span></div>'+p.legs.map((leg,i)=>mapHtml({...leg,day:p.day,cum:cum+=leg.km,legNumber:i+1})).join('')+'</div>';
 }
 if(p.roadId){const id=p.roadId.replace(/:reverse$/,''),source=p.routeMap||DB.roadCatalog.find(r=>r.id===id);if(source){let d={...source};if(d.origin!==p.origin&&d.destination===p.origin)d={...d,origin:d.destination,destination:d.origin,originPoint:d.destinationPoint,destinationPoint:d.originPoint,mapStops:d.mapStops?.slice().reverse(),mapPoints:d.mapPoints?.slice().reverse()};return state.tab==='drive'?window.BAMCO_ROUTE_MAP.bankDriveHtml(p,d):(!phases?routeEditor(p):'')+progressBars(p)+window.BAMCO_ROUTE_MAP.bankHtml(d)}}
 if(phases&&state.tab==='durability')return progressBars(p)+window.BAMCO_ROUTE_MAP.html(p);
 if(state.tab==='drive')return p.roadId?window.BAMCO_ROUTE_MAP.html({...p,driveBankRoute:true}):window.BAMCO_ROUTE_MAP.driveHtml(p);
 return routeEditor(p)+progressBars(p)+window.BAMCO_ROUTE_MAP.html(p);
}
function lastRecordedDurabilityDay(plan){
 const days=new Set(Object.keys(state.mileage.durability||{}).map(Number));
 for(const key of Object.keys(state.records)){
  if(key.startsWith('durability:'))days.add(Number(key.split(':')[1]));
 }
 for(const [key,mission] of Object.entries(state.missions||{})){
  if(key.startsWith('durability:')&&Object.keys(mission||{}).length)days.add(Number(key.split(':')[1]));
 }
 return plan.findLast(day=>days.has(day.day))?.day||0;
}
function hasProtectedDay(fromDay){return lastRecordedDurabilityDay(dayCategoryPlan())>=fromDay}
function progressBars(p){const rows=targetRows(),actual=planner.totals(dayCategoryPlan(),state.mileage.durability);return '<section class="route-progress"><h3>پیشرفت پیمایش مسیرها</h3><p>پیمایش ثبت‌شده / انتخاب فعلی / باقی‌مانده</p>'+rows.filter(r=>r.km>0).map(r=>{const got=actual[r.id]||0,preview=!Object.hasOwn(state.mileage.durability,p.day)?(phases?.dayLegs(p)||[p]).filter(l=>l.routeId===r.id).reduce((sum,l)=>sum+Number(l.km||0),0):0;return '<div class="route-progress-row"><span>'+esc(r.name)+'</span><div class="route-progress-track"><i style="width:'+Math.min(100,got/r.km*100)+'%"></i><b style="width:'+Math.max(0,Math.min(100-got/r.km*100,preview/r.km*100))+'%"></b></div><small>'+number(got)+' / '+number(preview)+' / '+number(Math.max(0,r.km-got-preview))+' <span>کیلومتر</span></small></div>'}).join('')+(actual.mixed?'<p>پیمایش ثبت‌شده روزهای چندنوع‌جاده: '+number(actual.mixed)+' کیلومتر (بدون تفکیک نوع جاده)</p>':'')+'</section>'}
function routeEditor(p){
 const locked=hasProtectedDay(p.day),cities=[...new Set([p.origin||conf().startCity||'تهران',...DB.roadCatalog.flatMap(r=>[r.origin,...(r.bidirectional!==false?[r.destination]:[])])])];
 return '<form id="routeEditor" class="route-editor"><h3>انتخاب مسیر روز</h3><p>'+(locked?'این روز یا روزهای بعد اطلاعات ثبت‌شده دارند؛ مسیرهای ثبت‌شده ثابت می‌مانند.':'با تغییر مسیر، روزهای قبل ثابت می‌مانند و برنامه از این روز به بعد محاسبه می‌شود.')+'</p><fieldset '+(locked||readOnly?'disabled':'')+'><div class="formgrid"><div class="field"><label for="routeOrigin">شهر مبدأ</label><select id="routeOrigin">'+cities.map(city=>'<option value="'+esc(city)+'" '+(city===(p.origin||conf().startCity||'تهران')?'selected':'')+'>'+esc(city)+'</option>').join('')+'</select></div><div class="field"><label for="routeKind">نوع مسیر</label><select id="routeKind">'+targetRows().filter(r=>r.km).map(r=>'<option value="'+r.id+'" '+(r.id===p.routeId?'selected':'')+'>'+esc(r.name)+'</option>').join('')+'</select></div><div class="field"><label for="routeDestination">مقصد از بانک مسیرها</label><select id="routeDestination"></select></div><div class="field"><label for="routeDistance">پیمایش روز (کیلومتر)</label><input id="routeDistance" data-numeric inputmode="decimal" value="'+number(p.km)+'"></div></div><p id="routeChoiceInfo"></p><button class="primary" type="submit">اعمال مسیر و به‌روزرسانی روزهای بعد</button></fieldset></form>';
}
function routeChoices(){
 const el=byId('routeDestination');if(!el)return;
 const choices=planner.optionsFrom(DB.roadCatalog,byId('routeOrigin').value,byId('routeKind').value),p=dayCategoryPlan()[state.durDay-1];
 el.innerHTML=choices.map((r,i)=>'<option value="'+i+'" '+((r.id===p.roadId||(!p.roadId&&r.destination===p.destination))?'selected':'')+'>'+esc((r.name?r.name+' · ':'')+r.destination)+'</option>').join('');
 el._choices=choices;routeChoiceInfo();window.BAMCO_DROPDOWNS?.(byId('routeEditor'));
}
function routeChoiceInfo(adjust=false){const el=byId('routeDestination'),edge=el?._choices?.[num(el.value)];if(!el)return;if(adjust&&edge){const rows=targetRows(),row=rows.find(r=>r.id===edge.routeId),plan=dayCategoryPlan(),prior=plan.filter(p=>p.day<state.durDay),total=Object.fromEntries(rows.map(r=>[r.id,0]));for(const p of prior)total[p.routeId]+=(Object.hasOwn(state.mileage.durability,p.day)?state.mileage.durability[p.day]:p.km);const cycle=Math.min(4,Math.floor(Math.min(...rows.filter(r=>r.km>0).map(r=>total[r.id]/r.km))*4+.000001)+1);byId('routeDistance').value=number(Math.max(0,Math.min(edge.km||row.cap,row.cap,row.km*cycle/4-total[row.id])));}byId('routeChoiceInfo').textContent=edge?(edge.km?'مسافت مرجع در بانک مسیرها: '+number(edge.km)+' کیلومتر. ':'')+'مسافت روز با مسیر جاده‌ای و تکرار حلقه یا رفت‌وبرگشت تکمیل می‌شود.':'برای این مبدأ و نوع مسیر، مسیر فعالی در بانک ثبت نشده است.';}
document.addEventListener('change',e=>{if(['routeOrigin','routeKind'].includes(e.target.id)){routeChoices();routeChoiceInfo(true)}if(e.target.id==='routeDestination')routeChoiceInfo(true);});
document.addEventListener('submit',e=>{if(e.target.id!=='routeEditor')return;e.preventDefault();if(readOnly||hasProtectedDay(state.durDay))return;
 try{const el=byId('routeDestination'),edge=el._choices?.[num(el.value)];if(!edge)throw Error('یک مسیر از بانک مسیرها انتخاب کنید.');
 const plan=planner.replan({plan:dayCategoryPlan(),fromDay:state.durDay,replacement:{origin:edge.origin,destination:edge.destination,routeId:edge.routeId,roadId:edge.id,roadKm:edge.km,route:edge.name||(edge.origin+' → '+edge.destination),needsRoute:false,km:num(byId('routeDistance').value)},mileage:state.mileage.durability,rows:targetRows(),startOdo:num(conf().startOdo),catalog:DB.roadCatalog});
 state.durabilitySchedule=plan;state.config.durDays=plan.length;state.config.durabilityPlannerVersion=2;save();render();toast('مسیر انتخابی و برنامه روزهای بعد به‌روزرسانی شد.');
 }catch(error){toast(error.message)}
});

// Keep the catalog order across views. Locally added categories follow the standard ones.
function orderedCategories(visible){
 const standard=window.BAMCO_WEIGHTING_CATALOG?.map(group=>group.title[0])||[];
 return [...new Set([...standard,...categories,...visible])].filter(key=>visible.has(key));
}
// Use the original criterion, independent of filters, display order and locale.
function categoryContents(category,label,count=''){
 const icon=category ? window.BAMCO_WEIGHTING_CATALOG?.find(group=>group.title[0]===category)?.icon||'book' : 'layers';
 const path='./assets/weighting-sections.svg';
 const sprite=window.BAMCO_RELEASE?.asset(path)||path;
 return '<svg aria-hidden="true" focusable="false" viewBox="0 0 160 128"><use href="'+esc(sprite+'#'+icon)+'"/></svg>'+
   '<span class="cat-label">'+esc(label)+'</span><span class="cat-count">'+esc(count)+'</span>';
}
function renderCategories(items,available=items){
 const visible=new Set(available.map(t=>t.cat));
 const grouped=new Map();items.forEach(t=>grouped.set(t.cat,(grouped.get(t.cat)||0)+1));
 const list=byId('categories'),focused=list.contains(document.activeElement);
 const keys=orderedCategories(visible);
 list.innerHTML=['همه',...keys].map(key=>{
   const all=key==='همه',active=state.category===key;
   const content=categoryContents(all?null:key,all?'همه شاخص‌ها':key,numberFormats.fa.format(all?items.length:grouped.get(key)||0));
   return '<button type="button" class="cat-item'+(active?' active':'')+'" aria-pressed="'+active+'" data-category="'+esc(key)+'">'+content+'</button>';
 }).join('');
 if(focused)list.querySelector('.active')?.focus({preventScroll:true});
}

function comprehensiveDays(){
 return Object.keys(state.missions||{}).map(key=>/^comprehensive:day-([1-9]\d*)$/.exec(key)).filter(Boolean).map(match=>Number(match[1])).sort((a,b)=>a-b);
}
function openComprehensive(section,day){
 if(state.tab!=='comprehensive'||!['menu','forms','form','routing','scores'].includes(section))return;
 if(section==='form'){if(!comprehensiveDays().includes(day))return;state.comprehensiveDay=day;}
 dayScreen=section;state.page=0;finishNavigation();
}
let addingComprehensiveDay=false,deletingComprehensiveDay=false;
async function addComprehensiveDay(){
 if(addingComprehensiveDay||deletingComprehensiveDay||readOnly||!cloudSave||state.tab!=='comprehensive'||dayScreen!=='forms')return;
 const generation=caseGeneration,day=Math.max(0,...comprehensiveDays())+1,key='comprehensive:day-'+day;
 const entry={createdAt:new Date().toISOString()};
 addingComprehensiveDay=true;state.missions={...state.missions,[key]:entry};
 const button=byId('addComprehensiveDay');if(button)button.disabled=true;
 let ok=false;
 try{ok=window.BAMCO_CASES?.saveNow?await window.BAMCO_CASES.saveNow(snapshot()):save()}
 catch{}finally{
  addingComprehensiveDay=false;
  if(generation===caseGeneration){
   if(!ok&&state.missions[key]===entry)delete state.missions[key];
   if(state.tab==='comprehensive'&&dayScreen==='forms'){
    if(ok)openComprehensive('form',day);
    else{render();toast('افزودن روز تأیید نشد. دوباره تلاش کنید.');}
   }
  }
 }
}
async function deleteComprehensiveDay(day){
 if(addingComprehensiveDay||deletingComprehensiveDay||readOnly||!cloudSave||state.tab!=='comprehensive'||dayScreen!=='forms'||!comprehensiveDays().includes(day))return;
 const prompt='روز '+number(day)+' و تمام اطلاعات فرم آن حذف شود؟';
 if(!window.confirm(window.BAMCO_I18N?.text(prompt)||prompt))return;
 const generation=caseGeneration,key='comprehensive:day-'+day,previous=state.missions[key];
 deletingComprehensiveDay=true;state.missions={...state.missions};delete state.missions[key];
 document.querySelectorAll('[data-delete-comprehensive-day],[data-comprehensive-day],#addComprehensiveDay').forEach(button=>button.disabled=true);
 let ok=false;
 try{ok=window.BAMCO_CASES?.saveNow?await window.BAMCO_CASES.saveNow(snapshot()):save()}
 catch{}finally{
  deletingComprehensiveDay=false;
  if(generation===caseGeneration){
   if(!ok&&!Object.hasOwn(state.missions,key))state.missions={...state.missions,[key]:previous};
   if(state.tab==='comprehensive'&&dayScreen==='forms'){
    render();toast(ok?'روز ارزیابی حذف شد.':'حذف روز تأیید نشد. دوباره تلاش کنید.');
   }
  }
 }
}
function renderComprehensiveNavigation(host){
 host.classList.toggle('hidden',!['menu','forms'].includes(dayScreen));host.replaceChildren();
 if(dayScreen==='menu'){
  host.innerHTML='<div class="gate-grid comprehensive-sections">'+[['forms','فرم ارزیابی','comprehensive'],['routing','مسیریابی','observer'],['scores','امتیازدهی','results']].map(([section,title,icon])=>'<button type="button" class="gate-card" data-comprehensive-section="'+section+'" data-gate-icon="'+icon+'"><span class="gate-illustration" aria-hidden="true"></span><strong>'+title+'</strong><span class="gate-cta">ورود به بخش</span></button>').join('')+'</div>';
 }else if(dayScreen==='forms'){
  const days=comprehensiveDays();
  host.innerHTML=days.length?'<div class="assessment-days-grid comprehensive-days">'+days.map(day=>{
   const saved=mission('comprehensive:day-'+day),meta=dailyFormValues(saved),theme=dayRouteAppearance({routeId:meta.roadType});
   const icon=meta.roadType?theme.icon:sectionIcon('comprehensive');
   const status=saved.dailyFormDraft?'پیش‌نویس':saved.dailyInfoSavedAt?'ذخیره شده':'ثبت نشده';
   return '<article class="comprehensive-day-card"><button type="button" class="assessment-day-tile" data-route="'+esc(meta.roadType||'urban')+'" data-comprehensive-day="'+day+'"'+(deletingComprehensiveDay?' disabled':'')+'><span class="day-card-top"><strong>روز '+number(day)+'</strong></span><span class="day-route-icon">'+icon+'</span><span class="day-card-footer"><span class="day-route-label report-user-text">'+esc([meta.origin,meta.destination].filter(Boolean).join(' — '))+'</span><small>'+esc(meta.date||'')+'</small><span class="comprehensive-day-status">'+status+'</span></span></button>'+(readOnly?'':'<button type="button" class="comprehensive-day-delete" data-delete-comprehensive-day="'+day+'" aria-label="حذف روز '+number(day)+'"'+(addingComprehensiveDay||deletingComprehensiveDay?' disabled':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg><span>حذف روز</span></button>')+'</article>';
  }).join('')+'</div>':'<div class="empty">هنوز روزی برای ارزیابی ثبت نشده است.</div>';
 }
}

function dayContext(){
 if(state.tab==='comprehensive')return dayScreen==='form'?{tab:'comprehensive',day:state.comprehensiveDay,key:'comprehensive:day-'+state.comprehensiveDay,section:'form'}:null;
 if(!['drive','durability'].includes(state.tab)||phaseView())return null;
 const day=currentDay();
 return {tab:state.tab,day,key:state.tab+':'+day,section:dayScreen};
}
function progressAppearance(context){
 const plan=context.tab==='drive'?driveProgram():context.tab==='durability'?dayCategoryPlan():[];
 const days=context.day?plan.filter(row=>row.day===context.day):context.phase?plan.filter(row=>row.phase===context.phase):[];
 const routes=new Set(days.flatMap(planner.driveLegs).filter(row=>!row.needsRoute&&(row.routeId||row.route||row.type)).map(row=>dayRouteAppearance(row).kind));
 return {body:conf().body,road:routes.size===1?[...routes][0]:'neutral'};
}
function dayRouteAppearance(p){
 if(p.legs?.length>1){
  const themes=[...new Map(p.legs.map(leg=>{const theme=dayRouteAppearance(leg);return [theme.kind,theme]})).values()];
  return {kind:themes.length===1?themes[0].kind:'mixed',icon:themes.map(theme=>theme.icon).join(''),label:p.route};
 }
 const text=p.type||p.route||'';
 const kind=p.routeId||(/گرم|سرد/.test(text)?'hot':/خاکی|خارج.?جاده|ناهموار/.test(text)?'offroad':/کوهستان|شیب/.test(text)?'mountain':/شهری/.test(text)&&!/برون/.test(text)?'urban':'rural');
 const icons={
 hot:'<ellipse cx="48" cy="83" rx="30" ry="5" fill="#eacb9d" opacity=".22"/><g stroke="#e5b774" stroke-width="5" stroke-linecap="round"><path d="M48 7v8m0 56v8M12 43h8m56 0h8M22 17l6 6m40 40 6 6M22 69l6-6m40-40 6-6"/></g><circle cx="48" cy="43" r="27" fill="#ffdc8d" stroke="#d9a75e" stroke-width="2.5"/><path d="M28 35q5-13 16-15" stroke="#fff2ce" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="38" cy="42" rx="3" ry="4" fill="#976d42"/><ellipse cx="58" cy="42" rx="3" ry="4" fill="#976d42"/><ellipse cx="31" cy="51" rx="6" ry="3.5" fill="#f2b2a1"/><ellipse cx="65" cy="51" rx="6" ry="3.5" fill="#f2b2a1"/><path d="M41 51q7 10 14 0" fill="#fff6e5" stroke="#b0804c" stroke-width="2" stroke-linecap="round"/><path d="M10 73q1-6 7-6 1-7 8-6 7-1 9 7 7 0 7 5z" fill="#fffaf0" stroke="#e8d3ac" stroke-width="1.5"/>',
 urban:'<ellipse cx="48" cy="85" rx="35" ry="5" fill="#bddbcb" opacity=".32"/><rect x="13" y="33" width="33" height="47" rx="10" fill="#c4e4d2" stroke="#79aa91" stroke-width="2.5"/><rect x="43" y="15" width="37" height="65" rx="11" fill="#d0e2ee" stroke="#8eaac2" stroke-width="2.5"/><path d="M21 44h7m5 0h5m-17 9h7m5 0h5M53 28h7m7 0h5m-19 10h7m7 0h5" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="23" cy="64" r="2.4" fill="#537f6c"/><circle cx="36" cy="64" r="2.4" fill="#537f6c"/><path d="M26 70q4 5 7 0" stroke="#537f6c" stroke-width="1.8" fill="none" stroke-linecap="round"/><ellipse cx="19" cy="69" rx="4" ry="2" fill="#edb6b5"/><ellipse cx="39" cy="69" rx="4" ry="2" fill="#edb6b5"/><circle cx="55" cy="57" r="2.8" fill="#627f9b"/><circle cx="69" cy="57" r="2.8" fill="#627f9b"/><path d="M58 64q5 6 9 0" stroke="#627f9b" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="51" cy="63" rx="4.5" ry="2.5" fill="#edc0c6"/><ellipse cx="74" cy="63" rx="4.5" ry="2.5" fill="#edc0c6"/><path d="M8 23h8m-4-4v8" stroke="#d5b1d7" stroke-width="2.5" stroke-linecap="round"/>',
 rural:'<ellipse cx="48" cy="84" rx="34" ry="5" fill="#c7dbea" opacity=".35"/><path d="m19 81 10-57h38l10 57" fill="#e5edf5"/><path d="M48 69v10M48 19v8" stroke="#b5cbdc" stroke-width="3" stroke-linecap="round"/><rect x="20" y="63" width="13" height="16" rx="5" fill="#729f90"/><rect x="63" y="63" width="13" height="16" rx="5" fill="#729f90"/><path d="m24 43 8-22q2-6 9-6h14q7 0 9 6l8 22" fill="#bfe4d5" stroke="#77ac98" stroke-width="2.5"/><path d="m32 38 5-15h22l5 15z" fill="#f0f8ff" stroke="#a9c9d4" stroke-width="1.5"/><path d="m40 25-5 10" stroke="#fff" stroke-width="3" stroke-linecap="round"/><rect x="16" y="39" width="64" height="32" rx="13" fill="#ccebdd" stroke="#77ac98" stroke-width="2.5"/><circle cx="31" cy="51" r="5" fill="#fff9e9"/><circle cx="65" cy="51" r="5" fill="#fff9e9"/><circle cx="32" cy="51" r="2.4" fill="#527e70"/><circle cx="64" cy="51" r="2.4" fill="#527e70"/><ellipse cx="27" cy="60" rx="5" ry="2.5" fill="#edb9bd"/><ellipse cx="69" cy="60" rx="5" ry="2.5" fill="#edb9bd"/><path d="M40 58q8 9 16 0" fill="#fff" stroke="#77ac98" stroke-width="2" stroke-linecap="round"/><path d="M9 24h8m-4-4v8m65-5h7m-3.5-3.5v7" stroke="#c3afd9" stroke-width="2.5" stroke-linecap="round"/>',
 mountain:'<ellipse cx="48" cy="84" rx="35" ry="5" fill="#d3c7e4" opacity=".3"/><path d="m9 78 29-59q3-6 6 0l28 59z" fill="#c9b5df" stroke="#9f83bb" stroke-width="2.5" stroke-linejoin="round"/><path d="m46 78 19-41q3-6 6 0l18 41z" fill="#e1d5ed" stroke="#b29cc8" stroke-width="2" stroke-linejoin="round"/><path d="m28 42 10-23q3-6 6 0l10 23-9-5-6 6-5-6z" fill="#fff9ff"/><circle cx="33" cy="59" r="2.8" fill="#82679b"/><circle cx="49" cy="59" r="2.8" fill="#82679b"/><path d="M36 66q5 6 10 0" fill="#fff" stroke="#967aac" stroke-width="2" stroke-linecap="round"/><ellipse cx="27" cy="66" rx="5" ry="2.5" fill="#e9b9cc"/><ellipse cx="55" cy="66" rx="5" ry="2.5" fill="#e9b9cc"/><circle cx="74" cy="17" r="8" fill="#f3dbab"/><path d="M6 22q0-5 6-5 0-7 7-6 6 0 7 6 6 0 6 5z" fill="#f4f7fc" stroke="#d5deed" stroke-width="1.5"/>',
 offroad:'<ellipse cx="48" cy="84" rx="35" ry="5" fill="#dbcbb5" opacity=".35"/><path d="M7 79q16-14 32-6t50-5v15H7z" fill="#eadac0"/><rect x="19" y="61" width="13" height="18" rx="5" fill="#a58b6a"/><rect x="64" y="61" width="13" height="18" rx="5" fill="#a58b6a"/><path d="m24 41 7-21q2-5 9-5h17q7 0 9 5l6 21" fill="#f3d6a5" stroke="#b99b6d" stroke-width="2.5"/><path d="m33 36 4-14h23l4 14z" fill="#edf6f7" stroke="#d1b88d" stroke-width="1.5"/><rect x="15" y="37" width="66" height="34" rx="12" fill="#f2debb" stroke="#b99b6d" stroke-width="2.5"/><circle cx="30" cy="50" r="5.5" fill="#fffaf0"/><circle cx="66" cy="50" r="5.5" fill="#fffaf0"/><circle cx="31" cy="50" r="2.6" fill="#947650"/><circle cx="65" cy="50" r="2.6" fill="#947650"/><ellipse cx="25" cy="60" rx="5" ry="2.5" fill="#eeb8a6"/><ellipse cx="71" cy="60" rx="5" ry="2.5" fill="#eeb8a6"/><path d="M40 58q8 9 16 0" fill="#fff" stroke="#ad9067" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="72" r="3" fill="#ceb896"/><circle cx="86" cy="76" r="4" fill="#d8c4a6"/>'
 };
 return {kind,icon:'<svg viewBox="0 0 96 96" aria-hidden="true">'+(icons[kind]||icons.rural)+'</svg>',label:p.name||p.route||text};
}
function sectionIcon(id){
 const file='./assets/assessment-modules.svg',src=window.BAMCO_RELEASE?.asset(file)||file;
 return '<svg viewBox="0 0 160 128" width="100%" height="100%" aria-hidden="true"><use href="'+esc(src)+'#'+id+'"></use></svg>';
}
function renderDriveCalendar(host,plan){
 const icons={
  map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16"/>',
  overview:'<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M9 6h8a3 3 0 010 6H7a3 3 0 000 6h8"/>',
  daily:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1"/>',
  excel:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 9v12m6-12v12"/>'
 };
 const actions=[['map','نقشه کل مسیر'],['overview','نمودار کل مسیر'],['daily','مسیرهای روزانه'],['excel','اکسل برنامه']];
 const sprite=window.BAMCO_RELEASE?.asset('./assets/route-types.svg')||'./assets/route-types.svg';
 const total=planner.precision(plan.reduce((sum,d)=>sum+d.km,0));
 const extra=planner.precision(total-conf().driveTarget);
 const km=n=>'<bdi>'+number(planner.precision(n))+'</bdi> <span>کیلومتر</span>';
 function segment(leg,i){
  const kind=dayRouteAppearance(leg).kind;
  const name=leg.origin&&leg.destination&&leg.origin!==leg.destination?
   '<bdi>'+esc(leg.origin)+'</bdi><svg class="dp-arrow" aria-hidden="true" viewBox="0 0 20 12" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M1 6h17m-5-5 5 5-5 5"/></svg><bdi>'+esc(leg.destination)+'</bdi>':
   esc(leg.route||leg.origin||leg.type);
  return '<span class="dp-leg" data-route="'+esc(kind)+'"><span class="dp-leg-top"><b>'+number(i+1)+'</b>'+
   '<svg class="dp-illustration" aria-hidden="true" viewBox="0 0 96 96"><use href="'+esc(sprite)+'#'+esc(kind)+'"/></svg>'+
   '<span>'+esc(leg.type||planner.routes.find(r=>r.id===kind)?.name||'')+'</span></span>'+
   '<strong class="dp-towns">'+name+'</strong><span class="dp-leg-km">'+km(leg.km)+(leg.roundTrip?' · رفت‌وبرگشت':'')+'</span></span>';
 }
 function dayRow(day){
  const legs=planner.driveLegs(day);
  return '<button type="button" class="dp-day" data-day="'+day.day+'">'+
   '<span class="dp-date"><strong>روز '+number(day.day)+'</strong><span>'+number(legs.length)+' مسیر</span></span>'+
   '<span class="dp-legs">'+legs.map(segment).join('')+'</span>'+
   '<span class="dp-subtotal"><span>جمع روز</span><strong>'+km(day.km)+'</strong><small>تجمعی <bdi>'+number(planner.precision(day.cum))+'</bdi></small></span></button>';
 }
 host.innerHTML='<section class="dp-calendar"><div class="dp-toolbar">'+
  '<div class="dp-totals"><strong>'+number(plan.length)+' روز</strong><strong>'+km(total)+'</strong>'+
  (extra>0?'<span>اضافه‌پیمایش '+km(extra)+'</span>':'')+'</div>'+
  '<div class="dp-actions">'+actions.map(([key,label])=>'<button type="button" data-plan-action="'+key+'"'+
   (key==='map'?' aria-controls="driveOverviewMap" aria-expanded="false"':'')+'>'+
   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[key]+'</svg>'+
   '<span>'+label+'</span>'+(key==='overview'||key==='daily'?'<bdi>PDF</bdi>':'')+'</button>').join('')+'</div></div>'+
  '<div id="driveOverviewMap" hidden></div><div class="dp-days">'+plan.map(dayRow).join('')+'</div></section>';
 const panel=host.querySelector('#driveOverviewMap');
 for(const button of host.querySelectorAll('[data-plan-action]')){
  button.onclick=async()=>{
   const action=button.dataset.planAction;
   if(action==='map'){
    panel.hidden=!panel.hidden;
    button.setAttribute('aria-expanded',String(!panel.hidden));
    panel.innerHTML=panel.hidden?'':window.BAMCO_ROUTE_MAP.chainHtml(plan);
    return;
   }
   button.disabled=true;
   try{
    if(action==='excel')await window.BAMCO_ROUTE_BANK_TOOLS.downloadDriveExcel(plan,{language:'fa'});
    else await window.BAMCO_DRIVE_PDF.download(plan,action,{title:'آزمون قابلیت رانندگی',target:conf().driveTarget,language:window.BAMCO_I18N?.language||'fa'});
   }catch{toast('دریافت فایل انجام نشد. دوباره تلاش کنید.')}
   finally{button.disabled=false}
  };
 }
}
function renderDayNavigation(){
 if(state.tab==='comprehensive'){renderComprehensiveNavigation(byId('dayNavigation'));return}
 if(phaseView()){const host=byId('dayNavigation');host.classList.toggle('hidden',dayScreen==='phaseScores');if(dayScreen!=='phaseScores')window.BAMCO_PHASE_UI?.render(host,dayScreen,state.durPhase);return}
 const c=dayContext(),host=byId('dayNavigation');
 host.classList.toggle('hidden',!c||!['days','menu'].includes(dayScreen));
 if(!c){host.replaceChildren();return}
 if(dayScreen==='days'){
  const plan=state.tab==='drive'?driveProgram():dayCategoryPlan().filter(p=>!phases||p.phase===state.durPhase&&(phases.dayLegs(p).length||p.day<=phases.protectedDay(snapshot())));
  if(state.tab==='durability'&&phases&&!plan.length){host.innerHTML='<div class="surface panel cr-empty">هنوز مسیری برای این فاز ثبت نشده است.</div>';return}
  if(state.tab==='drive'&&usesDrivePolicy(conf())&&plan.length){renderDriveCalendar(host,plan);return}
  host.innerHTML=(state.tab==='drive'?'<div class="drive-plan-summary"><span>'+number(plan.length)+' روز</span><strong>جمع پیمایش برنامه: '+number(plan.reduce((sum,day)=>sum+day.km,0))+' کیلومتر</strong></div>':'')+'<div class="assessment-days-grid">'+plan.map(p=>{
   const theme=dayRouteAppearance(p),drive=state.tab==='drive';
   const pending=!drive&&phases&&!phases.assigned(p)&&p.day>phases.protectedDay(snapshot());
   const title=pending?'ابتدا مسیر این روز را تعیین کن':drive?p.route:theme.label;
   const category=drive?'<span class="drive-card-category">'+esc(p.type)+'</span>':p.legs?.length?'<span class="drive-card-category">'+esc([...new Set(p.legs.map(l=>l.loadCondition).filter(Boolean))].join(' / '))+'</span>':'';
   return '<button type="button" class="assessment-day-tile" data-route="'+esc(theme.kind)+'" data-needs-route="'+Boolean(p.needsRoute)+'" data-day="'+p.day+'"'+(pending?' disabled':'')+'>'+
    '<span class="day-card-top"><strong><span class="day-word">روز </span>'+number(p.day)+'</strong></span>'+
    '<span class="day-route-icon">'+theme.icon+'</span><span class="day-card-footer">'+category+
    '<span class="day-route-label">'+(p.legs?.length>1?p.legs.map(leg=>'<span class="drive-card-leg">'+esc(leg.route)+'<small>'+number(leg.km)+' کیلومتر'+(leg.roundTrip?' · رفت‌وبرگشت':'')+'</small></span>').join(''):esc(title))+'</span><small>'+number(p.km)+' کیلومتر'+(drive&&p.legs?.length===1&&p.legs[0].roundTrip?' · رفت‌وبرگشت':'')+'</small>'+
    (p.needsRoute?'<small>نیازمند انتخاب مسیر</small>':'')+'</span></button>';
  }).join('')+'</div>';
 }else if(dayScreen==='menu'){
  host.innerHTML='<div class="assessment-day-sections">'+[
   ['form','فرم روزانه','ثبت اطلاعات پیمایش و شرایط روز',sectionIcon('form')],
   ['route','مسیر پیمایش','مشاهده نقشه و مشخصات مسیر',sectionIcon('routes')],
   [phases&&state.tab==='durability'?'phaseScores':'scores',phases&&state.tab==='durability'?'امتیازدهی فاز':'امتیازدهی','ثبت نمره، یادداشت و تصویر آزمون‌ها',sectionIcon('rating')],
   ...(phases&&state.tab==='durability'&&Object.keys(state.records).some(k=>k.startsWith('durability:'+state.durDay+':'))?[['scores','پاسخ‌های قبلی این روز','مشاهده سوابق ثبت‌شده',sectionIcon('history')]]:[])
  ].map(([key,title,detail,icon])=>'<button type="button" class="assessment-day-card" data-daysection="'+key+'"><span class="assessment-day-icon" aria-hidden="true">'+icon+'</span><strong>'+title+'</strong><small>'+detail+'</small></button>').join('')+'</div>';
 }
}
function navigateDay(section){
 if(phases&&state.tab==='durability'&&section==='phaseScores'){dayScreen='phaseScores';finishNavigation();return}
 if(!dayContext()||!['days','menu','form','route','scores'].includes(section))return;
 checklistTarget=false;dayScreen=section;finishNavigation();
}

function renderSchedule(){
const s=byId('schedulePanel');
if(state.tab==='supplementary'){s.innerHTML='<div class="section-heading"><div><h2>بررسی استاتیک</h2><p>این موارد برنامه روزانه ندارند و بر اساس وضعیت خودرو قابل ارزیابی هستند.</p></div><span class="chip">بدون روز و کیلومتر</span></div>';return}
const plan=state.tab==='drive'?driveProgram():dayCategoryPlan(),d=state.tab==='drive'?state.driveDay:state.durDay,p=plan[d-1],milestone=state.tab==='durability'&&!phases?(checksOnPlan(plan).get(d)||[]):[];
if(!p){s.innerHTML='<div class="empty">برنامه روزانه پیدا نشد.</div>';return}
const indexText=state.tab==='drive'?'برنامه ۲۶ روزه قابلیت رانندگی':'برنامه انعطاف‌پذیر دوام';

const remainingMeta=(state.tab==='durability'?'<span class="meta-tag">پیمایش تجمعی برنامه: '+number(p.cum)+' کیلومتر</span>':'')+(milestone.length?'<span class="meta-tag">کنترل: '+milestone.map(x=>number(x)+'٪').join('، ')+'</span>':'');
s.innerHTML='<div id="bamco-day-route" class="bamco-day-route">'+(remainingMeta?'<div class="day-meta">'+remainingMeta+'</div>':'')+(p.over?'<div class="notice">هدف پیمایش این روز از سقف پیشنهادی نوع مسیر بیشتر است. پیش از اجرای میدانی مسیر یا تعداد روزها را بازبینی کنید.</div>':'')+mapHtml(p)+'</div>'

}
const scoreColors=[null,['#f9e6ea','#e7b0ba','#ac2441'],['#fae1e5','#eba2b0','#be304a'],['#fae8e1','#f5b49d','#c84c33'],['#fff0df','#f5c09a','#cf752a'],['#fff4df','#f5ce8f','#cb8a1d'],['#fff7dd','#e9d075','#b79817'],['#eff6df','#bdd889','#619825'],['#e4f4e8','#9fd5ad','#22834e'],['#def1eb','#93ceb6','#167d55'],['#dcefe8','#85c1aa','#0e7451']];
function excludeButton(test){
 if(readOnly)return '';
 return '<button type="button" class="question-exclude" data-exclude-test="'+esc(test.id)+'" aria-label="حذف این نوبت از ارزیابی" title="حذف این نوبت از ارزیابی">×</button>';
}
function reviewModes(view=state.tab){
 if(!state.setupComplete)return [];
 const overview=['modules','caseReview','assessmentTypes'].includes(view);
 if(!overview&&['form','forms','phase','routing','route'].includes(dayScreen))return [];
 const mode=view.replace(/Menu$/,'');
 const list=overview?Object.keys(modes):[mode];
 return list.filter(tab=>Object.hasOwn(modes,tab)&&(!caseType||caseMode()===tab)&&hasPermission(tab==='supplementary'?'static':tab));
}
// Share the same plan, optional tests and phase assignments as the progress window.
function reviewRows(tab){
 const tests=candidates(tab),rows=[];
 function append(key,items,day=null,phase=null,route='',custom=false){
  const info=dailyFormValues(mission(key));
  for(const test of items){
   const recordKey=key+':'+test.id;
   const rec=custom?test:draft?.records[recordKey]??state.records[recordKey]??{};
   const blocked=tab==='durability'&&day!==null&&!custom&&!Object.hasOwn(state.mileage.durability,day);
   rows.push({key,recordKey,tab,day,phase,route,date:info.date||'',test,custom,blocked,
    excluded:excluded(key,test.id),score:num(rec.score)||null,note:rec.note||'',photo:rec.photo||''});
  }
 }
 if(tab==='supplementary'||tab==='comprehensive')append(tab+':general',tests);
 else{
  const drive=tab==='drive',plan=drive?driveProgram():dayCategoryPlan();
  const allocation=drive&&driveAssignments(tests);
  if(!drive&&phases)for(let phase=1;phase<=phaseCount();phase++)append('durability:phase-'+phase,tests,null,phase);
  for(const p of plan){
   const day=p.day,key=tab+':'+day,route=p.route||p.type||'';
   const planned=drive?(allocation?.byDay.get(day)??tests.filter(t=>t.days?.includes(day))):durabilityTestsForDay(day,plan);
   append(key,planned,day,null,route);
   append(key,mission(key).customTests||[],day,null,route,true);
  }
 }
 return rows;
}
function reviewContext(){
 const generation=caseGeneration,tabs=reviewModes(),start=state.tab;
 const section=dayScreen,origin=scoreContext()?.key;
 const valid=()=>generation===caseGeneration&&state.tab===start&&dayScreen===section&&scoreContext()?.key===origin;
 const canChange=row=>valid()&&!readOnly&&tabs.includes(row.tab);
 function history(rows){
  if(!valid()||!tabs.length||(readOnly&&!assessmentFreeze))return [];
  // Match a whole occurrence, not just its question ID. One day can fall out of
  // scope while a score for the same question on another day is still current.
  const current=new Set((rows??tabs.flatMap(reviewRows)).map(row=>row.recordKey));
  const bank=new Map(activeBank.map(test=>[test.bankId||test.id,test]));
  const rules=window.BAMCO_ASSESSMENT_RULES,retained=[];
  for(const [key,record] of Object.entries(state.records)){
   if(current.has(key)||!validScore(record?.score)||state.missions?.[omissionKey]?.[key])continue;
   const [tab,period,id]=key.split(':');
   if(!tabs.includes(tab)||!id||/^custom-/i.test(id))continue;
   const day=/^\d+$/.test(period)?Number(period):null;
   const phase=/^phase-\d+$/.test(period)?Number(period.slice(6)):null;
   const base=id.split('@')[0],[bankId,token='']=base.split('~');
   const test=bank.get(bankId);
   let name=test?.name,reason='unknown';
   if(test){
    if(test.id!==base){
     reason='replaced';
     name=test.meaningHistory?.find(entry=>entry.token===token)?.name;
    }else if(test.active===false)reason='inactive';
    else if(tab!=='comprehensive'&&!((!assessmentFreeze&&rules?.scopeFor(test))||test.scope||[]).includes(tab))reason='mode';
    else if(rules?.equipmentBlocked?.(test,snapshot()))reason='equipment';
    else if(!applicable(test))reason='vehicle';
    else reason=phase?'phase':'day';
   }
   retained.push({key,id,tab,day,phase,reason,name:name||record.name||bankId,score:num(record.score),note:record.note||''});
  }
  return retained;
 }
 function includeDefinition(row){
  // A newly authored question can still be in the current page draft.
  if(!row.custom&&!row.test.id.startsWith('CUSTOM-'))return;
  const key=row.custom?row.key:'supplementary:general',meta=state.missions[key]||{},items=meta.customTests||[];
  if(!items.some(test=>test.id===row.test.id)){
   const definition=row.custom?{...row.test,note:'',photo:''}:row.test;
   state.missions[key]={...meta,customTests:[...items,definition]};
  }
 }
 function updateAnswer(row,fields){
   if(!canChange(row)||excluded(row.key,row.test.id))return false;
   const at=new Date().toISOString(),key=row.recordKey,scoring='score' in fields;
   const patch=record=>({...record,...fields,updatedAt:at});
   const original={records:state.records,missions:state.missions};
   const logged=prev=>({entries:[...(prev?.entries||[]),{at,action:'scoreChange',testId:row.test.id,recordKey:key,from:row.score,to:fields.score}].slice(-2000)});
   if(scoring)state.missions={...state.missions,'audit:general':logged(state.missions['audit:general'])};
   else if(row.custom||row.test.id.startsWith('CUSTOM-'))state.missions={...state.missions};
   const updateExtras=meta=>({...meta,customTests:meta.customTests.map(t=>t.id===row.test.id?patch(t):t),updatedAt:at});
   includeDefinition(row);
   if(row.custom)state.missions[row.key]=updateExtras(state.missions[row.key]);
   else state.records={...state.records,[key]:patch(state.records[key])};
   if(!save()){Object.assign(state,original);return false}
   if(draft?.records[key])draft.records[key]=patch(draft.records[key]);
   if(row.custom&&draft?.missions[row.key])draft.missions[row.key]=updateExtras(draft.missions[row.key]);
   if(scoring&&draft?.missions['audit:general'])draft.missions['audit:general']=logged(draft.missions['audit:general']);
   Object.assign(row,fields);
   return true;
 }
 return {tabs,setupComplete:state.setupComplete,readOnly,generation,valid,history,rows:()=>valid()?tabs.flatMap(reviewRows):[],
  setExcluded(row,value){
   if(!canChange(row))return false;
   const original=state.missions,next={...original[omissionKey]};
   if(value)next[row.recordKey]=true;else delete next[row.recordKey];
   state.missions={...original,[omissionKey]:next};
   includeDefinition(row);
   if(!save()){state.missions=original;return false}
   row.excluded=value;
   return true;
  },
  setNote(row,note){
   if(typeof note!=='string')return false;
   return updateAnswer(row,{note});
  },
  setScore(row,score){
   if(row.blocked||score!==null&&(!Number.isInteger(score)||score<1||score>10))return false;
   return updateAnswer(row,{score,band:window.BAMCO_REVIEW_CONTRACT.band(score)});
  }
 };
}
// The assessment and final review share one scale and the same test context.
const scoreScale=Object.freeze(scoreWords.slice(1).map((label,index)=>{
 const value=index+1,[bg,border,text]=scoreColors[value];
 return Object.freeze({value,label,style:'--score-bg:'+bg+';--score-border:'+border+';--score-text:'+text});
}));
function questionConditions(t,tab){
 const extra=sourceFields(t);
 const details=[['شرایط آزمون',t.profile],...(['durability','comprehensive'].includes(tab)?[['حالت بار',extra.load]]:[]),['روش سنجش',t.measure]];
 return details.filter(([label,value])=>value!==undefined&&value!==null&&String(value).trim()!=='');
}
function questionCard(t,compact=false,print=false,removed=false){
let html='';
const rec=record(t);
if(!compact)html+='<article class="question '+(t.id.startsWith('CUSTOM-')?'user-authored':'')+'" id="q-'+esc(t.id)+'"><div class="question-head"><div><div class="test-hierarchy"><span>شاخص: '+esc(fa(t.cat))+'</span><span>زیرشاخص: '+esc(fa(t.sub))+'</span></div><h3>'+esc(fa(t.name))+'</h3></div>'+(removed&&!readOnly?'<button type="button" class="secondary" data-restore-test="'+esc(t.id)+'">بازگردانی</button>':!removed&&!print?excludeButton(t):'')+'</div>';
html+='<dl class="test-conditions">'+questionConditions(t,state.tab).map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(fa(value))+'</dd></div>').join('')+'</dl>';
if(removed){
 const previous=validScore(rec.score)?'<span>نمره پیش از حذف</span> <b>'+numberFormats.fa.format(num(rec.score))+'</b>':'<span>بدون پاسخ</span>';
 const picture=typeof rec.photo==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(rec.photo);
 return html+'<div class="removed-answer"><div>'+previous+'</div>'+
  (rec.note?'<p class="report-user-text" data-local-comment dir="auto">'+esc(fa(rec.note))+'</p>':'')+
  (picture?'<img loading="lazy" src="'+esc(rec.photo)+'" alt="تصویر آزمون">':'')+'</div></article>';
}
html+='<div class="scores" role="group" aria-label="نمره آزمون از ۱ تا ۱۰">';
for(const {value,label,style} of scoreScale){
 html+='<button class="score '+(num(rec.score)===value?'selected':'')+'" data-score="'+value+'" data-test="'+esc(t.id)+'" title="'+esc(label)+'" style="'+style+'"><strong>'+number(value)+'</strong><small>'+esc(label)+'</small></button>';
}
html+='</div><details class="assessment-attachment" '+(rec.note||rec.photo?'open':'')+'><summary><span class="attachment-plus" aria-hidden="true">+</span>افزودن یادداشت یا تصویر</summary><div class="note-wrap"><div class="note-actions"><label class="label-block" for="note-'+esc(t.id)+'">یادداشت ارزیاب</label><span class="tiny">در صورت نیاز تصویر هم پیوست کنید.</span></div><textarea id="note-'+esc(t.id)+'" data-note="'+esc(t.id)+'" placeholder="مشاهده، ایراد یا نکته قابل پیگیری را ثبت کنید...">'+esc(rec.note||'')+'</textarea><div class="note-actions"><label class="photo-picker"><input class="photo-input" type="file" accept="image/*" data-photo="'+esc(t.id)+'" aria-label="انتخاب تصویر آزمون"><span class="photo-picker-button">انتخاب تصویر</span><span class="photo-file-name">'+(rec.photo?'تصویر ثبت شده است':'تصویری انتخاب نشده است')+'</span></label>'+(rec.photo?'<img src="'+rec.photo+'" alt="تصویر ثبت‌شده برای آزمون">':'')+'</div></div></details>'
return compact?html:html+'</article>';
}
// Use the same eligibility, calendar and record keys as each scoring screen.
// This read must not change the selected day, filters or the active edit session.
function progressSections(){
 const groups=[];
 const data=workingSnapshot(),records=data.records;
 const count=(key,items,extra=[])=>{
  items=items.filter(t=>!excluded(key,t.id));extra=extra.filter(t=>!excluded(key,t.id));
  return {
  total:items.length+extra.length,
  answered:items.filter(t=>validScore(records[key+':'+t.id]?.score)).length+extra.filter(t=>validScore(t.score)).length,
  draft:draft?.key===key&&Boolean(Object.keys(draft.records).length||Object.keys(draft.missions).length||draft.pictures.size)
  };
 };
 const input=byId('bamco-day-form'),editing=dayContext();
 const checks=(window.BAMCO_PRE_DRIVE||[]).flatMap(g=>g.items.map(i=>i.key));
 function formStatus(key,hasChecklist){
  const saved=mission(key),m=dailyFormValues(saved),drive=key.startsWith('drive:');
  const live=editing?.key===key&&editing.section==='form'&&input?.dataset.progressChanged==='1';
  const fields=['date','startTime','endTime','startKm','endKm','driver','temperature','weather'];
  if(!hasChecklist)fields.push('origin','destination','roadType');
  if(live?input.elements.breakdown?.checked:m.breakdown)fields.push('breakdownTime','breakdownCause','correctiveAction');
  const filled=v=>v!=null&&String(v).trim()!=='';
  let reviewed=m.preDrive?.reviewed||{};
  if(live){
   for(const name of fields)if(input.elements[name])m[name]=input.elements[name].value;
   reviewed=Object.fromEntries([...input.querySelectorAll('[data-inspection]:checked')].map(e=>[e.dataset.inspection,true]));
  }
  const missing=fields.filter(k=>!filled(m[k]));
  const recorded=saved.dailyFormDraft||saved.dailyInfoSavedAt||missing.length<fields.length;
  // A partial daily report has been saved too. Count readiness from the latest
  // fields, even if a previous revision of this day had been completed.
  let report='empty';
  if(live)report='unsaved';
  else if(drive&&recorded)report=missing.length?'saved':'complete';
  else if(saved.dailyFormDraft)report='draft';
  else if(saved.dailyInfoSavedAt||!missing.length)report='complete';
  else if(recorded)report='draft';
  return {date:m.date,report,missing,check:hasChecklist?{answered:checks.filter(k=>reviewed[k]===true).length,total:checks.length}:null};
 }
 const types=caseType?[caseMode()]:Object.keys(modes);
 for(const tab of types){
  if(!hasPermission('results')&&!hasPermission(tab==='supplementary'?'static':tab))continue;
  const items=candidates(tab),group={tab,days:[],scores:[],accessible:state.setupComplete&&pageAllowed(pages.get(tab))};
  if(tab==='comprehensive'||tab==='supplementary'){
   group.scores.push(count(tab+':general',items));
   if(tab==='comprehensive')for(const day of comprehensiveDays())group.days.push({day,...formStatus('comprehensive:day-'+day,false)});
  }else{
   const drive=tab==='drive',plan=drive?driveProgram():dayCategoryPlan();
   const protectedDay=!drive&&phases?phases.protectedDay(snapshot()):0;
   const allocation=drive&&driveAssignments(items);
   const byDay=allocation?.byDay||new Map();
   if(drive&&!allocation)for(const test of items)for(const day of new Set(test.days||[])){
    if(!byDay.has(day))byDay.set(day,[]);
    byDay.get(day).push(test);
   }
   for(const p of plan){
    const day=p.day,key=tab+':'+day;
    if(!drive&&phases&&!phases.dayLegs(p).length&&day>protectedDay&&!data.missions[key])continue;
    const tests=drive?byDay.get(day)||[]:durabilityTestsForDay(day,plan);
    const extra=mission(key).customTests||[];
    const scores=drive||tests.length||extra.length?count(key,tests,extra):null;
    group.days.push({day,phase:p.phase,route:p.route,...formStatus(key,true),scores});
   }
   if(!drive&&phases)for(let phase=1;phase<=phaseCount();phase++)
    group.scores.push({phase,...count('durability:phase-'+phase,items)});
  }
  groups.push(group);
 }
 return groups;
}
function questionPager(page,pages){
 // Retain a stable source for labels, option text and the accessible name on language changes.
 const label=i=>'صفحه '+numberFormats.fa.format(i+1)+' از '+numberFormats.fa.format(pages);
 if(state.tab!=='comprehensive'||pages<2)return '<span class="tiny">'+label(page)+'</span>';
 return '<span class="case-page-picker"><select id="questionPage" aria-label="'+label(page)+'">'+
  Array.from({length:pages},(_,i)=>'<option value="'+i+'"'+(i===page?' selected':'')+'>'+label(i)+'</option>').join('')+'</select></span>';
}
function jumpToQuestions(page){
 state.page=page;renderQuestions();byId('questionsPanel').scrollIntoView({behavior:'smooth',block:'start'});
}
const filterLabels={
 'وضعیت پاسخ':['Response status','作答状态'],'سوالات فعال':['Active questions','有效问题'],
 'پاسخ‌داده‌شده':['Answered','已作答'],'بدون پاسخ':['Unanswered','未作答'],'حذف‌شده‌ها':['Excluded','已排除'],
 'بازگردانی':['Restore','恢复'],'نمره پیش از حذف':['Previous score','排除前评分'],'تصویر آزمون':['Test photo','测试照片'],
 'نمره':['Score','评分'],'همه نمره‌ها':['All scores','全部评分'],
 'نقطه ضعف (۱ تا ۳)':['Weakness (1–3)','弱项（1–3）'],
 'نیازمند بهبود (۴ تا ۷)':['Needs improvement (4–7)','需改进（4–7）'],
 'نقطه قوت (۸ تا ۱۰)':['Strength (8–10)','优势（8–10）'],
 'یادداشت و تصویر':['Notes and photos','备注与图片'],'همه موارد':['All items','全部'],
 'دارای یادداشت':['With note','有备注'],'دارای تصویر':['With photo','有图片'],
 'بدون یادداشت و تصویر':['No note or photo','无备注和图片'],'پاک کردن فیلترها':['Clear filters','清除筛选']
};
for(const [source,[en,zh]] of Object.entries(filterLabels)){
 const catalogs=window.BAMCO_TRANSLATIONS;
 if(catalogs?.en)catalogs.en[source]??=en;
 if(catalogs?.zh)catalogs.zh[source]??=zh;
}
const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>';
function scoreOptions(selected='',translate=value=>value){
 const items=[['','همه نمره‌ها'],['weakness','نقطه ضعف (۱ تا ۳)'],['review','نیازمند بهبود (۴ تا ۷)'],['strength','نقطه قوت (۸ تا ۱۰)']];
 for(let i=1;i<=10;i++)items.push([String(i),numberFormats.fa.format(i)]);
 return items.map(([value,label])=>option(value,translate(label),selected)).join('');
}
// Keep the unanswered count available even with a score selected. Opening it clears the score.
function questionGroups(rows,score){
 const groups={all:[],answered:[],open:[],removed:[]};
 const exact=Number(score);
 for(const row of rows){
  const answered=validScore(row.score);
  if(!row.excluded&&!answered)groups.open.push(row);
  if(score){
   if(!answered)continue;
   const value=num(row.score);
   if(exact?value!==exact:window.BAMCO_REVIEW_CONTRACT.band(value)!==score)continue;
  }
  if(row.excluded)groups.removed.push(row);
  else{
   groups.all.push(row);
   if(answered)groups.answered.push(row);
  }
 }
 return groups;
}
function matchesEvidence(rec){
 const note=!!String(rec.note??'').trim(),photo=!!rec.photo;
 switch(state.evidenceFilter){
  case 'note':return note;
  case 'photo':return photo;
  case 'none':return !note&&!photo;
  default:return true;
 }
}
function comprehensiveFilters(all,counts,bank){
 const statuses={all:'سوالات فعال',answered:'پاسخ‌داده‌شده',open:'بدون پاسخ',removed:'حذف‌شده‌ها'};
 const evidence=[['','همه موارد'],['note','دارای یادداشت'],['photo','دارای تصویر'],['none','بدون یادداشت و تصویر']];
 let html='<div class="comprehensive-filters question-filters"><div class="question-status" role="group" aria-label="وضعیت پاسخ">'+
  Object.entries(statuses).map(([key,label])=>'<button type="button" data-question-status="'+key+'" aria-pressed="'+(state.questionStatus===key)+'"><span>'+label+'</span> <b>'+numberFormats.fa.format(counts[key])+'</b></button>').join('')+'</div>'+
  '<label for="comprehensiveScore">نمره<select id="comprehensiveScore">'+scoreOptions(state.scoreFilter)+'</select></label>'+
  '<label for="comprehensiveEvidence">یادداشت و تصویر<select id="comprehensiveEvidence">'+evidence.map(([value,label])=>option(value,label,state.evidenceFilter)).join('')+'</select></label>';
 if(bank){
  const loads=[...new Set(all.flatMap(bank.loads))];
  const roads=Object.entries(bank.routeNames).filter(([id])=>all.some(test=>bank.roads(test).includes(id)));
  html+='<label for="comprehensiveLoad">'+bank.label('loads')+'<select id="comprehensiveLoad">'+option('',bank.label('allLoads'),state.loadFilter)+loads.map(value=>option(value,value,state.loadFilter)).join('')+'</select></label>'+
   '<label for="comprehensiveRoad">'+bank.label('roads')+'<select id="comprehensiveRoad">'+option('',bank.label('allRoads'),state.roadFilter)+roads.map(([id])=>option(id,bank.label(id),state.roadFilter)).join('')+'</select></label>';
 }
 return html+'<button type="button" class="secondary" data-clear-question-filters>پاک کردن فیلترها</button></div>';
}
function driveQuestionGroups(items){
 const groups=new Map([['all',items]]);
 for(const t of items){
  if(!groups.has(t.driveGroup))groups.set(t.driveGroup,[]);
  groups.get(t.driveGroup).push(t);
 }
 if(!groups.has(state.roadFilter))state.roadFilter='all';
 if(groups.size<3)return '';
 return '<div class="drive-question-groups">'+[...groups].map(([key,tests])=>{
  const label=window.BAMCO_DRIVE_QUESTIONS.label(key);
  const road=planner.routes.find(r=>r.id===key);
  const icon=road?'<svg viewBox="0 0 96 96" aria-hidden="true"><use href="./assets/route-types.svg?v=06b7be2620213e0f#'+road.id+'"/></svg>':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(key==='all'?'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z':'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 12l3 3 5-5')+'"/></svg>';
  return '<button type="button" data-drive-group="'+esc(key)+'" aria-pressed="'+(state.roadFilter===key)+'">'+icon+
   '<span>'+esc(label)+'</span><bdi dir="ltr">'+number(tests.filter(t=>validScore(record(t).score)).length)+' / '+number(tests.length)+'</bdi></button>';
 }).join('')+'</div>';
}
function renderQuestions(){
const comprehensive=state.tab==='comprehensive',all=comprehensive?scheduledItems():dayItems();
if(state.category!=='همه'&&!all.some(t=>t.cat===state.category))state.category='همه';
const searchText=window.BAMCO_I18N?.searchable || (values=>values.join(' '));
const searchKey=value=>fa(value).toLowerCase().replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16)
 .replace(/[\s\u200c]+/g,' ').trim();
const q=searchKey(state.query);
const bank=window.BAMCO_QUESTION_BANK;
const inCategory=t=>state.category==='همه'||t.cat===state.category;
const found=all.filter(t=>!q||searchKey(searchText([t.id,t.cat,t.sub,t.name])).includes(q));
let matching=found,controls='',total=all.length;
const driveGroups=state.tab==='drive'&&window.BAMCO_DRIVE_QUESTIONS?.enabled(conf())&&conf().driveSettings.allocation?.groupByRoad!==false;
if(driveGroups){
 controls=driveQuestionGroups(all);
 if(state.roadFilter!=='all')matching=matching.filter(t=>t.driveGroup===state.roadFilter);
}
if(comprehensive){
 const key=scoreContext().key,rows=[];
 // Keep removed questions available for restoration without counting them as active.
 total=all.filter(t=>!excluded(key,t.id)).length;
 for(const test of found){
  if(bank&&!bank.matches(test,state.loadFilter,state.roadFilter))continue;
  const rec=record(test);
  if(matchesEvidence(rec))rows.push({test,score:rec.score,excluded:excluded(key,test.id)});
 }
 const groups=questionGroups(rows,state.scoreFilter);
 matching=groups[state.questionStatus].map(row=>row.test);
 const counts=Object.fromEntries(Object.entries(groups).map(([status,items])=>[status,items.filter(row=>inCategory(row.test)).length]));
 controls=comprehensiveFilters(all,counts,bank);
}
renderCategories(comprehensive||state.tab==='drive'?matching:all,all);
const filtered=matching.filter(inCategory);
const size=12,pages=Math.max(1,Math.ceil(filtered.length/size)),page=Math.min(state.page,pages-1);state.page=page;
const select=filtered.slice(page*size,(page+1)*size);
let html='<div class="section-heading"><div><h2>فهرست آزمون‌های '+(state.tab==='drive'?'قابلیت رانندگی':state.tab==='durability'?'دوام عملکردی':state.tab==='comprehensive'?'ارزیابی جامع خودرو':'استاتیک')+'</h2><p>'+number(total)+' آزمون در این بخش · '+number(filtered.length)+' مورد مطابق فیلتر</p></div><input class="search" id="questionSearch" placeholder="جست‌وجوی شاخص یا عنوان آزمون" value="'+esc(state.query)+'"></div>';
html+=controls;
if(state.tab==='durability'&&dayScreen!=='phaseScores'&&!Object.hasOwn(state.mileage.durability,state.durDay))html+='<p class="notice">پیش‌نمایش آزمون‌ها بر اساس برنامه است؛ برای ثبت نمره ابتدا پیمایش واقعی روز را ذخیره کنید.</p>';
if(!select.length)html+='<div class="empty">آزمونی مطابق فیلتر یا روز انتخاب‌شده پیدا نشد.</div>';
let lastGroup=null;
for(const t of select){
 if(driveGroups&&t.driveGroup!==lastGroup){
  lastGroup=t.driveGroup;
  html+='<h3 class="drive-question-heading">'+esc(window.BAMCO_DRIVE_QUESTIONS.label(t.driveGroup))+'</h3>';
 }
 html+=questionCard(t,false,false,comprehensive&&state.questionStatus==='removed');
}
html+='<div class="toolbar"><button class="secondary" data-pagejump="'+(page-1)+'" '+(page===0?'disabled':'')+'>صفحه قبل</button>'+questionPager(page,pages)+'<button class="secondary" data-pagejump="'+(page+1)+'" '+(page>=pages-1?'disabled':'')+'>صفحه بعد</button></div>';
byId('questionsPanel').innerHTML=html+(state.tab==='supplementary'?staticTestForm():'');
if(readOnly)byId('questionsPanel').querySelectorAll('[data-score],[data-note],[data-photo]').forEach(el=>el.disabled=true);
window.BAMCO_DROPDOWNS?.(byId('questionsPanel'))
}

const modes={
 drive:{label:'قابلیت رانندگی',activity:'تقویم روزانه',path:'calendar'},
 durability:{label:'آزمون دوام',activity:'تقویم روزانه',path:'calendar'},
 supplementary:{label:'بررسی استاتیک',activity:'امتیازدهی',path:'scores'},
 comprehensive:{label:'ارزیابی جامع',activity:'شروع ارزیابی',path:'start'}
};
const pages=new Map();
let dashboardModule=null;
let hasPermission=()=>true;
function equipmentPermission(){
 const types=['drive','durability','static','comprehensive'];
 const authorized=hasPermission('setup')||hasPermission('results')||(caseType?hasPermission(caseType):types.some(hasPermission));
 if(hasPermission('equipment'))return authorized||!types.some(hasPermission);
 return !hasPermission('equipment-custom')&&authorized;
}
const caseToolRoutes={
 caseProgress:['progress','کنترل پیشرفت'],
 caseReview:['review','بررسی نهایی سوالات'],
 expertOpinion:['expert-opinion','نظر نهایی ارزیاب'],
 caseMinutes:['minutes','صورت‌جلسه‌ها']
};
const isCaseTool=tab=>Object.hasOwn(caseToolRoutes,tab);
function canCheckProgress(){
 return hasPermission('results')||(caseType?hasPermission(caseType):['drive','durability','static','comprehensive'].some(key=>hasPermission(key)));
}
function pageAllowed(page){
 if(!page)return false;
 if(page.tab==='modules')return true;
 if(isCaseTool(page.tab)){
  if(!window.BAMCO_CASES?.current?.()?.id||!canCheckProgress())return false;
  return page.tab!=='caseReview'||(state.setupComplete&&reviewModes('caseReview').length>0);
 }
 if(page.tab==='results')return hasPermission('results');
 if(page.tab==='setup')return hasPermission('setup');
 if(page.tab==='equipment')return equipmentPermission();
 if(caseType){
   const mode=caseMode();
   if(page.scope)return page.scope===mode&&hasPermission('results');
   if(page.tab===mode+'Menu')return hasPermission(caseType)||hasPermission('results');
   return page.tab===mode&&hasPermission(caseType);
 }
 if(page.tab==='assessmentTypes')return hasPermission('results')||Object.keys(modes).some(mode=>hasPermission(mode==='supplementary'?'static':mode));
 if(page.scope)return hasPermission('results');
 const mode=page.tab.replace(/Menu$/,'');
 return hasPermission(mode==='supplementary'?'static':mode)||(page.tab.endsWith('Menu')&&hasPermission('results'));
}
function definePage(tab,path,parent,title,cards=null,scope=null){
 pages.set(tab,{tab,path,parent,title,cards,scope});
}
definePage('modules','',null,'پرونده خودرو',[['setup','مشخصات','editSetup'],['equipment','آپشن‌ها و اکسسوری‌ها','equipment'],['assessmentTypes','شروع ارزیابی','comprehensive'],['results','داشبورد نتایج','results']]);
for(const [tab,[path,title]] of Object.entries(caseToolRoutes))definePage(tab,path,'modules',title);
definePage('equipment','equipment','modules','آپشن‌ها و اکسسوری‌ها');
definePage('results','dashboard','modules','داشبورد نتایج');
definePage('setup','specifications','modules','تنظیم مشخصات خودرو و برنامه آزمون');
definePage('assessmentTypes','types','modules','انتخاب نوع ارزیابی',Object.entries(modes).map(([key,m])=>[key+'Menu',m.label,key]));
for(const [key,mode] of Object.entries(modes)){
 const path='types/'+key,menu=key+'Menu';
 definePage(menu,path,'assessmentTypes',mode.label,[[key,mode.activity,key],[key+'Dashboard','داشبورد نتایج','results']]);
 definePage(key,path+'/'+mode.path,menu,mode.label);
 definePage(key+'Dashboard',path+'/dashboard',menu,'داشبورد نتایج '+mode.label,null,key);
}
const pathPages=new Map([...pages.values()].map(page=>[page.path,page]));
function currentPage(){
 return pages.get(state.tab==='results'&&dashboardModule?dashboardModule+'Dashboard':state.tab);
}
// A progress shortcut opens the existing editor with its own permissions and history.
let checklistTarget=false;
function backToProgress(){
 return caseDocument()&&Object.hasOwn(modes,state.tab)&&history.state?.from==='progress'&&location.hash.slice(1)===routePath();
}
function openProgressTarget(tab,action,value){
 if(state.tab!=='caseProgress'||!state.setupComplete||!pageAllowed(pages.get(tab)))return false;
 const group=progressSections().find(g=>g.tab===tab);
 if(!group?.accessible)return false;
 const day=group.days.find(d=>d.day===value);
 let section;
 if(action==='group'){
   if(!group.scores.some(s=>(s.phase||0)===value))return false;
   section=value?'phaseScores':'scores';
 }else{
   if(!day)return false;
   if(action==='day')section=tab==='comprehensive'?'form':'menu';
   else if(action==='report'||(action==='check'&&day.check))section='form';
   else if(action==='scores'&&day.scores)section='scores';
   else return false;
 }
 if(!mayLeaveTool())return false;
 activatePage(pages.get(tab));
 dayScreen=section;checklistTarget=action==='check';
 if(tab==='durability'){
   state.durPhase=day?.phase||value||1;
   if(day)state.durDay=day.day;
 }else if(day&&tab==='drive')state.driveDay=day.day;
 else if(day&&tab==='comprehensive')state.comprehensiveDay=day.day;
 finishNavigation();
 return true;
}
function scrollToSection(){
 if(checklistTarget&&dayScreen==='form'){
  const title=byId('preDriveTitle');
  if(title){
   title.tabIndex=-1;
   title.focus({preventScroll:true});
   title.scrollIntoView?.({block:'start',behavior:'instant'});
   return;
  }
 }
 window.scrollTo({top:0,behavior:'instant'});
}
function caseCaption(destination,scope){
 if(destination==='setup')return readOnly?'مشاهده مشخصات خودرو':'ثبت و ویرایش مشخصات خودرو';
 if(destination==='equipment')return readOnly?'مرور تجهیزات موجود و الزامی':'ثبت تجهیزات موجود و الزامی';
 if(scope||destination==='results')return 'تحلیل نمرات و دریافت گزارش';
 return readOnly?'مرور فرم‌ها و نمرات':'تکمیل فرم‌ها و امتیازدهی';
}
function renderGate(){
 const page=currentPage(),modules=byId('moduleLanding');
 modules.classList.toggle('hidden',!page?.cards);
 byId('caseToolLanding').classList.toggle('hidden',state.tab!=='modules'||!canCheckProgress());
 byId('caseToolPage').classList.toggle('hidden',!isCaseTool(state.tab));
 modules.replaceChildren();
 if(page?.cards){
   const grid=document.createElement('div');grid.className='gate-grid';
   const cards=page.tab==='modules'&&caseType
     ?[['setup','مشخصات','editSetup'],['equipment','آپشن‌ها و اکسسوری‌ها','equipment'],[caseMode(),'شروع ارزیابی',caseMode()],[caseMode()+'Dashboard','داشبورد نتایج','results']]:page.cards;
   for(const [destination,label,icon] of cards){
     if(!pageAllowed(pages.get(destination)))continue;
     const card=document.createElement('button');card.type='button';card.className='gate-card';card.dataset.gateIcon=icon;
     const scope=pages.get(destination).scope;
     if(scope)card.dataset.moduleDashboard=scope;else card.dataset.open=destination;
     const caption=page.tab==='modules'?caseCaption(destination,scope):'ورود به بخش ←';
     card.innerHTML='<span class="gate-illustration" aria-hidden="true"></span><strong>'+label+'</strong><span class="gate-cta">'+caption+'</span>';
     grid.append(card);
   }
   modules.append(grid);
 }
 byId('innerHero').classList.toggle('hidden',state.tab==='home');
 const back=byId('backModulesBtn');
 back.classList.toggle('hidden',(state.tab==='comprehensive'&&dayScreen!=='menu')||state.tab==='home'||state.tab==='modules'||Boolean(dayContext()&&dayScreen!=='days')||Boolean(phases&&state.tab==='durability'&&dayScreen!=='phases'));
 back.dataset.open=caseType&&page?.scope?'modules':caseType&&[caseMode()+'Menu','assessmentTypes'].includes(page?.parent)?'modules':page?.parent||'modules';
 if(backToProgress()){back.classList.remove('hidden');back.dataset.open='caseProgress'}
 back.textContent='بازگشت';
 byId('assessmentBack').classList.toggle('hidden',state.tab!=='modules');
}
function routePath(){
 if(state.tab==='comprehensive')return 'types/comprehensive/'+(dayScreen==='menu'?'start':dayScreen==='form'?'forms/'+state.comprehensiveDay:dayScreen);
 if(phases&&state.tab==='durability'){if(dayScreen==='phases')return 'types/durability/phases';if(['phase','phaseScores','days'].includes(dayScreen))return 'types/durability/phases/'+state.durPhase+(dayScreen==='phaseScores'?'/scores':dayScreen==='days'?'/days':'')}
 const page=currentPage();
 if(!page)return '';
 const daily=dayContext();
 if(checklistTarget&&daily&&dayScreen==='form')return page.path+'/'+daily.day+'/checklist';
 return daily&&dayScreen!=='days'?page.path+'/'+daily.day+(dayScreen==='menu'?'':'/'+dayScreen):page.path;
}
function caseDocument(){return location.pathname.endsWith('/case.html')}
function finishNavigation(){
 const path=routePath(),previous=location.hash.slice(1);
 if(caseDocument()&&path!==previous){
   const url=new URL(location.href);url.hash=path;
   if(history.state?.from===path)history.back();
   else history.pushState({from:previous},'',url);
 }
 render();
 window.BAMCO_PORTAL?.visit?.(path||'case',window.BAMCO_CASES?.current()?.id);
 scrollToSection();
}
function restoreRoute(){
 const path=location.hash.slice(1);
 let page=pathPages.get(path),section=page?.tab==='comprehensive'?'menu':'days',day=1,phase=1;
 const comprehensive=/^types\/comprehensive\/(start|scores|forms|routing)(?:\/([1-9]\d*))?$/.exec(path);
 if(comprehensive){
  page=pages.get('comprehensive');section=comprehensive[1]==='start'?'menu':comprehensive[1];
  if(comprehensive[2]){day=Number(comprehensive[2]);section=section==='forms'&&comprehensiveDays().includes(day)?'form':'forms';}
 }
 if(phases){const match=/^types\/durability\/phases(?:\/([1-9][0-9]*)(?:\/(scores|days))?)?$/.exec(path);if(match){page=pages.get('durability');phase=Number(match[1]||1);if(phase>phaseCount()){phase=1;match[1]=undefined;}section=match[1]?(match[2]==='scores'?'phaseScores':match[2]==='days'?'days':'phase'):'phases'}else if(page?.tab==='durability')section='phases';}
 if(!page){
   const daily=/^(types\/(?:drive|durability)\/calendar)\/([1-9]\d*)(?:\/(form|checklist|route|scores))?$/.exec(path);
   if(daily && state.setupComplete){
     const max=daily[1].includes('/drive/')?driveProgram().length:dayCategoryPlan().length;
     day=Number(daily[2]);
     if(day<=max){page=pathPages.get(daily[1]);section=daily[3]||'menu'}
   }
 }
 if(!pageAllowed(page)){page=pages.get('modules');section='days'}
 if(!state.setupComplete&&!page.cards&&!isCaseTool(page.tab)&&!['setup','equipment'].includes(page.tab)){page=pages.get(hasPermission('setup')?'setup':'modules');section='days'}
 activatePage(page);
 checklistTarget=section==='checklist';
 dayScreen=checklistTarget?'form':section;
 if(page.tab==='comprehensive')state.comprehensiveDay=day;
 if(page.tab==='drive')state.driveDay=day;
 if(page.tab==='durability'){state.durDay=day;state.durPhase=dayScreen==='menu'||['form','route','scores'].includes(dayScreen)?dayCategoryPlan().find(p=>p.day===day)?.phase||1:phase;}
 const canonical=routePath();
 if(path!==canonical){const url=new URL(location.href);url.hash=canonical;history.replaceState(null,'',url)}
 render();
 window.BAMCO_PORTAL?.visit?.(canonical||'case',window.BAMCO_CASES?.current()?.id);
 scrollToSection();
}
function mayLeaveTool(){
 return !isCaseTool(state.tab)||document.dispatchEvent(new Event('bamco:before-tool-leave',{cancelable:true}));
}
window.addEventListener('popstate',()=>{
 if(!cloudSave||!caseDocument()||location.hash.slice(1)===routePath())return;
 if(!mayLeaveTool()){
  const url=new URL(location.href);url.hash=routePath();
  history.pushState({from:location.hash.slice(1)},'',url);
  return;
 }
 restoreRoute();
});
function activatePage(page){
 checklistTarget=false;
 const keepFilters=state.tab==='comprehensive'&&page.tab==='comprehensive';
 dashboardModule=page.scope;
 state.tab=page.scope?'results':page.tab;
 dayScreen=page.tab==='comprehensive'?'menu':phases&&page.tab==='durability'?'phases':'days';if(!keepFilters){state.query='';state.category='همه';Object.assign(state,questionDefaults)}state.page=0;
}
function renderResults(){
 byId('resultsPanel').innerHTML='<div class="toolbar"><button type="button" class="secondary" data-dashboard-pdf>گزارش ارزیابی</button><button type="button" class="secondary" data-dashboard-excel>خروجی اکسل</button></div><div id="assessmentDashboard"></div>';
 window.BAMCO_DASHBOARD?.render();
}

function render(){
syncDraft();
document.body.dataset.view=state.tab;
renderGate();
const titles={home:['',''],modules:['پرونده خودرو',''],setup:['تنظیم مشخصات خودرو و برنامه آزمون','اطلاعات خودرو و طول برنامه، مبنای فیلتر و زمان‌بندی هستند.'],drive:['آزمون قابلیت رانندگی','برنامه ۲۶ روزه با شاخص‌ها و مسیرهای قابل‌اجرا'],durability:['آزمون دوام عملکردی','پایش روزانه و مقایسه عملکرد تا پایان کیلومتر هدف'],comprehensive:['ارزیابی جامع خودرو',''],supplementary:['بررسی استاتیک','ارزیابی‌های مستقل از برنامه کیلومتری'],results:['داشبورد و نتایج','خلاصه نمره هر شاخص و هر حوزه ارزیابی']};
const daily=dayContext();
const page=currentPage();
const sectionNames={menu:'',form:'فرم روزانه',route:'مسیر پیمایش',scores:'امتیازدهی'};
byId('pageTitle').toggleAttribute('data-no-translate',isCaseTool(state.tab));
byId('pageTitle').textContent=state.tab==='comprehensive'&&dayScreen==='routing'?'مسیریابی ارزیابی جامع':state.tab==='comprehensive'&&['forms','form'].includes(dayScreen)?'فرم ارزیابی جامع':(state.tab==='setup'&&caseType)?'ویرایش مشخصات':(page?.cards||page?.scope)?page.title:(titles[state.tab]?.[0]||page?.title||'پرونده خودرو');
let pageContext=byId('pageContext');
if(!pageContext){pageContext=document.createElement('div');pageContext.id='pageContext';pageContext.className='page-context';byId('pageTitle').insertAdjacentElement('afterend',pageContext)}
pageContext.replaceChildren();
pageContext.classList.toggle('hidden',(!daily||dayScreen==='days')&&!phaseView());
if(phaseView()&&dayScreen!=='phases'){const phase=document.createElement('span');phase.className='page-day-chip';phase.textContent='فاز '+number(state.durPhase);pageContext.append(phase);}
if(daily&&dayScreen!=='days'){
 const day=document.createElement('span');day.className='page-day-chip';day.textContent='روز '+number(daily.day);pageContext.append(day);
 if(sectionNames[dayScreen]){const section=document.createElement('span');section.className='page-section-chip';section.textContent=sectionNames[dayScreen];pageContext.append(section)}
}
byId('pageSub').textContent=state.tab==='setup'&&caseType?'':titles[state.tab]?.[1]||'';
byId('headerVehicle').textContent=conf().vclass+' · '+conf().body+' · '+conf().power+' · '+conf().driveType;
byId('setupPanel').classList.toggle('hidden',state.tab!=='setup');
const equipment=byId('equipmentPanel');
if(equipment){
 equipment.classList.toggle('hidden',state.tab!=='equipment');
 if(state.tab==='equipment'){
  const generation=caseGeneration;
  window.BAMCO_EQUIPMENT?.mount(equipment,generation,readOnly||!equipmentPermission(),choices=>{
   if(generation!==caseGeneration||state.tab!=='equipment'||readOnly||!equipmentPermission())return false;
   const before=state.missions;
   state.missions={...before,'equipment:general':choices};
   if(save())return true;
   state.missions=before;
   return false;
  });
 }else if(equipment.childElementCount)equipment.replaceChildren();
}
byId('workPanel').classList.toggle('hidden',!['drive','durability','supplementary','comprehensive'].includes(state.tab));
byId('resultsPanel').classList.toggle('hidden',state.tab!=='results');
document.querySelectorAll('.bamco-day-final,.bamco-day-extra').forEach(el=>el.remove());
renderDayNavigation();
const workspace=byId('workPanel').querySelector('.workspace');
workspace.classList.toggle('hidden',(state.tab==='comprehensive'&&['menu','forms','routing'].includes(dayScreen))||Boolean(daily)&&['days','menu'].includes(dayScreen)||phaseView()&&dayScreen!=='phaseScores');
workspace.classList.toggle('assessment-single-section',Boolean(daily)&&dayScreen!=='scores');
byId('schedulePanel').classList.toggle('hidden',state.tab==='comprehensive'&&dayScreen!=='form'||phaseView()||Boolean(daily)&&dayScreen==='scores');
byId('questionsPanel').classList.toggle('hidden',Boolean(daily)&&dayScreen!=='scores');
workspace.querySelector('.sidebar').classList.toggle('hidden',Boolean(daily)&&dayScreen!=='scores');
if(state.tab==='setup')renderSetup();
else if(state.tab==='results')renderResults();
else if(Object.hasOwn(modes,state.tab)){
 if(phaseView()){if(dayScreen==='phaseScores')renderQuestions()}
 else if(state.tab==='comprehensive'&&dayScreen!=='form'){byId('schedulePanel').replaceChildren();byId('questionsPanel').replaceChildren();if(dayScreen==='scores')renderQuestions()}
 else if(!daily){renderSchedule();renderQuestions()}
 else {
  byId('schedulePanel').replaceChildren();byId('questionsPanel').replaceChildren();
  if(dayScreen==='route')renderSchedule();
  if(dayScreen==='scores')renderQuestions();
  document.dispatchEvent(new CustomEvent('bamco:day-render'));
 }
}
document.body.classList.toggle('assessment-readonly',readOnly);
if(readOnly)document.querySelectorAll('#vehicleForm button,#vehicleForm input,#vehicleForm select,[data-score],[data-note],[data-photo],[data-import],[data-clear]').forEach(el=>el.disabled=true);
const actions=byId('assessmentTabActions');
actions.replaceChildren();
if(state.tab==='equipment'&&!readOnly&&equipmentPermission()){
 const generation=caseGeneration,button=document.createElement('button');
 const label=text=>window.BAMCO_I18N?.text(text)||text;
 button.type='button';button.className='primary';button.id='saveEquipment';
 button.textContent=label('ذخیره آپشن‌ها');
 button.onclick=async()=>{
  if(button.disabled||generation!==caseGeneration||state.tab!=='equipment'||readOnly||!equipmentPermission())return;
  if(!Object.keys(mission('equipment:general')).length&&!window.BAMCO_CASES?.saveStatus?.()){
   toast(label('هنوز وضعیتی برای تجهیزات انتخاب نشده است.'));
   return;
  }
  button.disabled=true;button.textContent=label('در حال ذخیره آپشن‌ها…');
  let ok=false;
  try{ok=cloudSave?await window.BAMCO_CASES?.confirmSave?.():save()}
  catch{ok=false}
  if(generation!==caseGeneration||state.tab!=='equipment'||readOnly||!equipmentPermission())return;
  button.disabled=false;button.textContent=label('ذخیره آپشن‌ها');
  // A conflict retry can replace the original button while the request is in flight.
  byId('equipmentBackup')?.remove();
  if(!ok){
   const backup=document.createElement('button');
   backup.id='equipmentBackup';backup.type='button';backup.className='secondary';
   backup.textContent=label('دریافت پشتیبان آپشن‌ها');
   backup.onclick=()=>{
    if(generation!==caseGeneration||state.tab!=='equipment')return;
    const data={title:window.BAMCO_CASES?.current()?.title,assessmentType:caseType,
     savedAt:new Date().toISOString(),missions:{'equipment:general':mission('equipment:general')}};
    exportFile(JSON.stringify(data,null,2),'BAMCO-equipment.json','application/json;charset=utf-8');
   };
   actions.append(backup);
  }
  toast(label(ok?'آپشن‌ها ذخیره شدند.':'ذخیره آپشن‌ها تأیید نشد.'));
 };
 actions.append(button);
}
const resultActions=byId('resultsPanel').querySelector('.toolbar');
if(phases&&state.tab==='durability'&&['phase','phaseScores','days'].includes(dayScreen)){
 const back=document.createElement('button');back.type='button';back.className='secondary';back.textContent=dayScreen==='phase'?'بازگشت به فازها':'بازگشت به برنامه فاز';back.onclick=()=>{dayScreen=dayScreen==='phase'?'phases':'phase';finishNavigation()};actions.append(back);
}
if(state.tab==='results'&&resultActions){actions.append(...resultActions.children);resultActions.remove()}
if(state.tab==='comprehensive'&&dayScreen!=='menu'){
 const back=document.createElement('button');back.type='button';back.className='secondary';back.textContent=dayScreen==='form'?'بازگشت به روزهای ارزیابی':'بازگشت';back.onclick=()=>openComprehensive(dayScreen==='form'?'forms':'menu');actions.append(back);
 if(dayScreen==='forms'&&!readOnly){const add=document.createElement('button');add.type='button';add.className='primary';add.id='addComprehensiveDay';add.textContent='افزودن روز';add.disabled=addingComprehensiveDay||deletingComprehensiveDay;add.onclick=addComprehensiveDay;actions.append(add);}
}
if(daily&&daily.tab!=='comprehensive'&&dayScreen!=='days'){
 const back=document.createElement('button');back.type='button';back.className='secondary';
 back.textContent=dayScreen==='menu'?'بازگشت به تقویم روزانه':'بازگشت به بخش‌های روز';
 back.addEventListener('click',()=>navigateDay(dayScreen==='menu'?'days':'menu'));
 actions.prepend(back);
}
if(state.tab!=='results'&&actions.firstElementChild?.classList.contains('secondary')){
 if(backToProgress())actions.firstElementChild.remove();
 else actions.firstElementChild.classList.add('case-inner-back');
}
const routing=state.tab==='comprehensive'&&dayScreen==='routing',routingHost=byId('comprehensiveRoutingPanel');
if(routingHost){routingHost.classList.toggle('hidden',!routing);if(routing)window.BAMCO_COMPREHENSIVE_ROUTING?.mount(routingHost,actions);else window.BAMCO_COMPREHENSIVE_ROUTING?.unmount();}
if(state.tab==='durability'&&dayScreen==='phase')window.BAMCO_PHASE_UI?.actions(actions);else window.BAMCO_PHASE_UI?.unmount();
document.dispatchEvent(new Event('bamco:render'));
}
function changeTab(tab){
 let page=pages.get(tab);
 if(!pageAllowed(page)||!mayLeaveTool())return;
 startAfterSetup=Boolean(caseType&&tab===caseMode()&&!state.setupComplete);
 if(!state.setupComplete&&!page.cards&&!isCaseTool(page.tab)&&!['setup','equipment'].includes(tab)){
   toast('ابتدا مشخصات خودرو را ثبت کنید.');
   page=pages.get(hasPermission('setup')?'setup':'modules');
 }
 activatePage(page);finishNavigation();
}
function exportFile(content,name,mime){const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=window.BAMCO_EXCEL_FONTS?.display?.(name,window.BAMCO_I18N?.language)??name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function exportJSON(){exportFile(JSON.stringify({schema:1,savedAt:new Date().toISOString(),...snapshot()},null,2),'BAMCO-assessment-backup.json','application/json;charset=utf-8');toast('فایل پشتیبان آماده شد.')}
function csvCell(x){return '"'+String(x??'').replace(/"/g,'""')+'"'}

function scoreForDay(tab,day,id){const prefix=tab+':'+day+':'+id;const values=Object.entries(state.records).filter(([k])=>!state.missions?.[omissionKey]?.[k]&&(k===prefix||k.startsWith(prefix+'@'))).map(([,v])=>num(v.score)).filter(x=>x>=1&&x<=10);return avg(values)}
function excelReportSheets(){
 const specs=[
  {tab:'drive',name:'قابلیت رانندگی',days:driveProgram().length},
  {tab:'durability',name:'آزمون دوام',days:phases?phaseCount():dayCategoryPlan().length},
  {tab:'supplementary',name:'بررسی استاتیک',days:0}
 ];
 return specs.filter(spec=>!dashboardModule||spec.tab===dashboardModule).map(({tab,name,days})=>{
  const items=candidates(tab),allocation=tab==='drive'&&driveAssignments(items);
  const assigned=t=>allocation.byTest.get(t.id)?.filter(v=>!excluded('drive:'+v.day,v.id))||[];
  const eligible=items.filter(t=>{
   if(allocation)return assigned(t).length>0;
   if(!days)return !excluded(tab+':general',t.id);
   if(tab==='drive')return t.days?.some(day=>day>=1&&day<=days&&!excluded('drive:'+day,t.id));
   return !phases||Array.from({length:days},(_,i)=>i+1).some(phase=>!excluded('durability:phase-'+phase,t.id));
  });
  const headers=['شاخص','زیرشاخص','آزمون',...(days?Array.from({length:days},(_,i)=>(phases&&tab==='durability'?'فاز ':'روز ')+(i+1)):['نمره']), 'میانگین آزمون','میانگین زیرشاخص','میانگین شاخص'];
  const testMeans=new Map(),subMeans=new Map(),catMeans=new Map(),rows=[headers];
  const subKey=t=>t.cat+'\u0001'+t.sub;
  for(const t of eligible){
   if(allocation){
    const scores=assigned(t).map(v=>num(state.records['drive:'+v.day+':'+v.id]?.score)).filter(validScore);
    testMeans.set(t.id,avg(scores));continue;
   }
   const scores=[];
   for(let day=1;day<=(days||1);day++){
    if(tab==='drive'&&!t.days?.includes(day))continue;
    const score=scoreForDay(tab,days?(phases&&tab==='durability'?'phase-'+day:day):'general',t.id);
    if(score>=1&&score<=10)scores.push(score);
   }
   testMeans.set(t.id,avg(scores));
  }
  for(const t of eligible){
   const val=testMeans.get(t.id);
   if(val==null)continue;
   const sub=subKey(t);
   if(!subMeans.has(sub))subMeans.set(sub,[]);
   subMeans.get(sub).push(val);
   if(!catMeans.has(t.cat))catMeans.set(t.cat,[]);
   catMeans.get(t.cat).push(val);
  }
  for(const t of eligible){
   const values=days?Array.from({length:days},(_,i)=>{
    if(allocation){
     const scores=assigned(t).filter(v=>v.day===i+1).map(v=>num(state.records['drive:'+v.day+':'+v.id]?.score)).filter(validScore);
     return avg(scores)??'';
    }
    if(tab==='drive'&&!t.days?.includes(i+1))return '';
    const v=scoreForDay(tab,phases&&tab==='durability'?'phase-'+(i+1):i+1,t.id);
    return v>=1&&v<=10?v:'';
   }):[(()=>{const v=scoreForDay(tab,'general',t.id);return v>=1&&v<=10?v:'';})()];
   const mean=testMeans.get(t.id);
   rows.push([fa(t.cat),fa(t.sub),fa(t.name),...values,mean??'',avg(subMeans.get(subKey(t))||[])??'',avg(catMeans.get(t.cat)||[])??'']);
  }
  const widths=[30,42,75,...Array.from({length:days||1},()=>12),20,22,20];
  return {name,rows,widths};
 });
}
function buildExcelReport(sheets){
 const reportLanguage=window.BAMCO_I18N?.language||'fa',rtl=reportLanguage==='fa';
 const typography=window.BAMCO_EXCEL_FONTS,reportFont=typography.faces[reportLanguage]||typography.faces.fa;
 if(window.BAMCO_I18N)sheets=sheets.map(sheet=>({...sheet,name:window.BAMCO_I18N.text(sheet.name),rows:sheet.rows.map(row=>row.map(value=>typeof value==='string'?window.BAMCO_I18N.text(value):value))}));
 const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const col=i=>{let out='';for(i++;i;i=Math.floor((i-1)/26))out=String.fromCharCode(65+(i-1)%26)+out;return out;};
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',files=[];
 const add=(name,text)=>files.push({name,data:new TextEncoder().encode(text)});
 add('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>');
 add('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 add('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(typography.display(s.name,reportLanguage))+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
 add('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
 // Both the default cell style and rich runs must retain the foreground on the header fill.
 const faces=[...new Set([reportFont,...Object.values(typography.faces)])];
 const properties=(name,heading,run=false)=>'<'+(run?'rFont':'name')+' val="'+xml(name)+'"/>'+(heading?'<b/>':'')+
  '<color rgb="'+(heading?'FFFFFFFF':'FF25443B')+'"/><sz val="12"/>';
 const fonts=faces.flatMap(face=>[false,true].map(header=>'<font>'+properties(face,header)+'</font>'));
 const formats=['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
 const xf=(font,fill,align,number=0)=>'<xf numFmtId="'+number+'" fontId="'+font+'" fillId="'+fill+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"'+(number?' applyNumberFormat="1"':'')+'>'+
  '<alignment horizontal="'+align+'" vertical="center"'+(number?'':' wrapText="1"')+'/></xf>';
 faces.forEach((_,i)=>formats.push(xf(i*2,0,rtl?'right':'left'),xf(i*2+1,2,'center')));
 const numericStyle=formats.length,numberFont=2*faces.indexOf(typography.numeric(reportLanguage));
 for(const format of [164,10,3])formats.push(xf(numberFont,3,'center',format));
 add('xl/styles.xml','<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0"/></numFmts>'+
  '<fonts count="'+fonts.length+'">'+fonts.join('')+'</fonts>'+
  '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF226C54"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F7F2"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom style="hair"><color rgb="FFDCE7E1"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="'+formats.length+'">'+formats.join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 const literal=text=>'<t xml:space="preserve">'+xml(text)+'</t>';
 function cell(value,c,r,sheet){
  const start='<c r="'+col(c)+(r+1)+'" s="';
  if(typeof value==='number'&&Number.isFinite(value)){
   const style=r===0?numberFont+2:numericStyle+(sheet.percentCols?.includes(c)?1:Number.isInteger(value)?2:0);
   return start+style+'"><v>'+value+'</v></c>';
  }
  const heading=r===0, runs=typography.segments(String(value??''),reportFont);
  const style=1+2*faces.indexOf(runs[0]?.name||reportFont)+Number(heading);
  const text=runs.length<2?literal(runs[0].text):runs.map(run=>'<r><rPr>'+properties(run.name,heading,true)+'</rPr>'+literal(run.text)+'</r>').join('');
  return start+style+'" t="inlineStr"><is>'+text+'</is></c>';
 }
 sheets.forEach((s,i)=>{
  const range='A1:'+col(s.rows[0].length-1)+s.rows.length;
  add('xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+ns+'"><dimension ref="'+range+'"/><sheetViews><sheetView workbookViewId="0" rightToLeft="'+(rtl?1:0)+'"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="28"/><cols>'+s.widths.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+s.rows.map((row,r)=>'<row r="'+(r+1)+'" ht="'+(r===0?36:42)+'" customHeight="1">'+row.map((v,c)=>cell(v,c,r,s)).join('')+'</row>').join('')+'</sheetData><autoFilter ref="'+range+'"/><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup orientation="landscape" paperSize="9"/></worksheet>');
 });
 const chunks=[],central=[];let offset=0;
 const header=(size)=>new Uint8Array(size),set=(b,o,v,n)=>{const d=new DataView(b.buffer);n===2?d.setUint16(o,v,true):d.setUint32(o,v,true);};
 const crc=data=>{let c=0xffffffff;for(const v of data){c^=v;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
 for(const f of files){const name=new TextEncoder().encode(f.name),sum=crc(f.data),local=header(30);set(local,0,0x04034b50,4);set(local,4,20,2);set(local,14,sum,4);set(local,18,f.data.length,4);set(local,22,f.data.length,4);set(local,26,name.length,2);chunks.push(local,name,f.data);
 const c=header(46);set(c,0,0x02014b50,4);set(c,4,20,2);set(c,6,20,2);set(c,16,sum,4);set(c,20,f.data.length,4);set(c,24,f.data.length,4);set(c,28,name.length,2);set(c,42,offset,4);central.push(c,name);offset+=30+name.length+f.data.length;}
 const len=central.reduce((n,b)=>n+b.length,0),end=header(22);set(end,0,0x06054b50,4);set(end,8,files.length,2);set(end,10,files.length,2);set(end,12,len,4);set(end,16,offset,4);return new Blob([...chunks,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function exportCSV(){exportFile(buildExcelReport(excelReportSheets()),'BAMCO-assessment-report.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');toast('گزارش Excel آماده شد.')}

// Use the same score-only write as final review. Notes and attachments can
// remain in the editor until the user explicitly saves them.
function saveLiveScore(test,score,custom=false){
 if(!liveScores)return false;
 const c=scoreContext();
 if(!c||c.section!=='scores'||readOnly)return false;
 const row={key:c.key,tab:c.tab,recordKey:ratedKey(test),test,custom,
   score:num(custom?test.score:record(test).score)||null};
 if(!reviewContext().setScore(row,score))return false;
 if(draft)draft.version++;
 document.dispatchEvent(new Event('bamco:draft-change'));
 return true;
}
function updateRating(btn){
 if(state.tab==='durability'&&dayScreen!=='phaseScores'&&!Object.hasOwn(state.mileage.durability,state.durDay)){toast('ابتدا پیمایش واقعی روز را در فرم روزانه ثبت کنید.');return}
 const test=testById.get(btn.dataset.test);if(!test||excluded(scoreContext().key,test.id))return;
 const previous=record(test),rec={...previous},selected=num(btn.dataset.score);
 if(saveLiveScore(test,num(previous.score)===selected?null:selected)){
   const sy=window.scrollY;render();window.scrollTo(0,sy);return;
 }
 if(num(rec.score)===selected)delete rec.score;else rec.score=selected;
 rec.band=window.BAMCO_REVIEW_CONTRACT.band(rec.score);
 rec.updatedAt=new Date().toISOString();
 const audit=mission('audit:general');
 edit('missions','audit:general',{entries:[...(audit.entries||[]),{at:rec.updatedAt,action:'scoreChange',testId:test.id,from:previous.score??null,to:rec.score??null}].slice(-2000)});
 edit('records',ratedKey(test),rec);
 const sy=window.scrollY;render();window.scrollTo(0,sy)}
const pendingPictures=new Set();
function currentPictures(){return draft?.pictures??pendingPictures}
function trackPicture(task){const pictures=currentPictures();pictures.add(task);task.finally(()=>pictures.delete(task)).catch(()=>{});return task}
function uploadPicture(file,testId){
 const page=draft,assessment=cloudSave,t=testById.get(testId);if(!file||!file.type.startsWith('image/')||!t)return;const k=ratedKey(t);
 trackPicture(new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=()=>reject(Error('Image read failed'));
  reader.onload=()=>{const im=new Image();im.onerror=()=>reject(Error('Image decode failed'));im.onload=()=>{try{
   if(page!==draft||assessment!==cloudSave){resolve();return}
   const canvas=document.createElement('canvas'),max=850,ratio=Math.min(1,max/Math.max(im.width,im.height));canvas.width=Math.max(1,Math.round(im.width*ratio));canvas.height=Math.max(1,Math.round(im.height*ratio));canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/jpeg',.55);
   edit('records',k,{...record(t),photo:data});const sy=window.scrollY;render();window.scrollTo(0,sy);resolve();
  }catch(error){reject(error)}};im.src=reader.result};reader.readAsDataURL(file);
 })).catch(()=>toast('ثبت تصویر انجام نشد؛ دوباره تصویر را انتخاب کنید.'));
}
function refreshSetup(event){
 if(usesDrivePolicy(conf())&&['driveType','driveKm','driveOrigin','driveDestination'].includes(event.target.id))showDriveQuotas();
 if(['body','driveType'].includes(event.target.id))showBedMeasurements();
 if(hasDurabilitySetup()&&event.target.id==='driveType'){
  const twoDiff=driveProfile(event.target.value);
  const selected=caseType==='durability'?setupProfileConfig(twoDiff):{...conf(),twoDiff,routeShares:undefined,routeCaps:undefined};
  for(const route of planner.routes){
   byId('share-'+route.id).value=number(routeShare(selected,route));
   if(caseType==='durability')byId('cap-'+route.id).value=number(routeCap(selected,route));
  }
 }
 updatePlannerPreview();
}
byId('vehicleForm').addEventListener('input',e=>{if(e.target.matches('[data-doc-fuel],[data-bed-field]'))e.target.setCustomValidity('');else refreshSetup(e)});
byId('vehicleForm').addEventListener('change',refreshSetup);
byId('vehicleForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const form=e.currentTarget,button=form.querySelector('[type="submit"]');
 if(readOnly||button.disabled)return;
 const result=updatePlannerPreview();if(!result){toast('هدف و سقف‌های پیمایش را بررسی کنید.');return}
 const {config,plan}=result;
 config.documentFuel={};
 for(const key of fuelKeys){
  const field=byId('docFuel-'+key),raw=field.value.trim(),value=num(raw.replace(',','.'));
  if(!/^[0-9۰-۹٠-٩]+(?:[.,٫][0-9۰-۹٠-٩]+)?$/.test(raw)||!Number.isFinite(value)){
   const msg='مصرف سوخت را به صورت عدد وارد کنید.';
   field.setCustomValidity(window.BAMCO_I18N?.text(msg)||msg);field.reportValidity();return;
  }
  config.documentFuel[key]=value;
 }
 if(!readBedMeasurements(config))return;
 if(usesDrivePolicy(config)&&!await createDriveSchedule(config))return;
 const original=snapshot();
 state.config=config;
 if(plan){
  config.durDays=plan.days;
  if(phases){config.durabilityPhaseVersion=Math.max(2,Number(config.durabilityPhaseVersion)||0);config.durabilityPhaseTargets=phases.targets(plan.rows,config)}
  state.durabilitySchedule=plan.schedule;
  state.durDay=Math.min(state.durDay,plan.days);
 }
 state.setupComplete=true;
 if(plan?.targetsChanged){
  const mileage=state.mileage.durability||{};
  state.checkpointAssignments=Object.fromEntries(Object.keys(mileage).map(day=>[
   day,planner.checkpoints(plan.schedule,mileage,plan.rows,Number(day))
  ]));
 }
 // Confirm the same snapshot that will be used to select the assessment's questions.
 const confirmation=window.BAMCO_CASES;
 if(cloudSave&&confirmation?.saveNow){
  const id=confirmation.current?.()?.id;
  let edited=false;
  const onEdit=()=>{edited=true};
  form.addEventListener('input',onEdit);
  form.addEventListener('change',onEdit);
  button.disabled=true;
  let saved=false;
  try{saved=await confirmation.saveNow(snapshot())}
  catch{saved=false}
  finally{
   form.removeEventListener('input',onEdit);
   form.removeEventListener('change',onEdit);
   if(confirmation.current?.()?.id===id)button.disabled=readOnly;
  }
  if(confirmation.current?.()?.id!==id)return;
  if(!saved&&state.config===config){
   for(const key of ['config','durabilitySchedule','setupComplete','checkpointAssignments'])state[key]=original[key];
  }
  if(state.tab!=='setup')return;
  if(!saved){
   if(usesDrivePolicy(config))showDriveQuotas();
   toast(confirmation.saveStatus?.()==='driveConflict'?'برنامه تغییر کرده است. پرونده را دوباره باز کنید.':'ذخیره تأیید نشد. دوباره ذخیره را بزنید.');return
  }
  if(edited)return;
 }else if(!save()){
  for(const key of ['config','durabilitySchedule','setupComplete','checkpointAssignments'])state[key]=original[key];
  return;
 }
 if(usesDrivePolicy(config))state.driveDay=Math.min(state.driveDay,conf().driveDays.length);
 changeTab(startAfterSetup?caseMode():'modules');
 toast('مشخصات خودرو ثبت شد.');
});
document.addEventListener('click',e=>{const el=e.target.closest('button');if(!el)return;if(el.dataset.moduleDashboard){
 changeTab(el.dataset.moduleDashboard+'Dashboard');return;
}
if(el.classList.contains('bed-toggle')){
 const hidden=el.closest('.bed-views').classList.toggle('bed-unmarked');
 el.setAttribute('aria-pressed',String(!hidden));return;
}
if(el.dataset.open){
 if(isCaseTool(el.dataset.open)&&(el.hidden||el.disabled||(state.tab!=='modules'&&!(el.id==='backModulesBtn'&&backToProgress()))))return;
 changeTab(el.dataset.open);return;
}
if(el.dataset.deleteComprehensiveDay){deleteComprehensiveDay(Number(el.dataset.deleteComprehensiveDay));return}
if(el.dataset.comprehensiveSection){openComprehensive(el.dataset.comprehensiveSection);return}
if(el.dataset.comprehensiveDay){openComprehensive('form',Number(el.dataset.comprehensiveDay));return}
if(el.dataset.daysection){navigateDay(el.dataset.daysection);return}
if(el.dataset.day){
 const plan=state.tab==='drive'?driveProgram():dayCategoryPlan(),day=num(el.dataset.day);
 if(!dayContext()||!Number.isInteger(day)||day<1||day>plan.length)return;
 if(state.tab==='drive'){state.driveDay=day;state.roadFilter=''}else state.durDay=day;
 state.page=0;state.category='همه';state.query='';navigateDay('menu');return;
}
if(el.dataset.driveGroup&&state.tab==='drive'&&dayScreen==='scores'){
 state.roadFilter=el.dataset.driveGroup;state.category='همه';state.page=0;renderQuestions();
 byId('questionsPanel').querySelector('[data-drive-group][aria-pressed=true]')?.focus({preventScroll:true});return;
}
if(el.dataset.questionStatus&&state.tab==='comprehensive'&&dayScreen==='scores'){
 state.questionStatus=el.dataset.questionStatus;
 if(state.questionStatus==='open')state.scoreFilter='';
 state.page=0;renderQuestions();byId('questionsPanel').querySelector('[data-question-status][aria-pressed=true]')?.focus({preventScroll:true});return;
}
if(el.dataset.restoreTest&&state.tab==='comprehensive'&&dayScreen==='scores'&&!readOnly){
 const ctx=reviewContext(),row=ctx.rows().find(r=>r.key==='comprehensive:general'&&r.test.id===el.dataset.restoreTest&&r.excluded);
 if(row&&ctx.setExcluded(row,false))render();
 return;
}
if(el.dataset.category){state.category=el.dataset.category;state.page=0;render();return}
if(el.dataset.score){if(!readOnly)updateRating(el);return}
if(el.dataset.pagejump){jumpToQuestions(num(el.dataset.pagejump));return}
if(el.dataset.exportcsv){exportCSV();return}
if(el.dataset.import){if(readOnly)return;byId('importBackup').click();return}
if(el.dataset.clear){if(readOnly)return;if(confirm('تمام نمره‌ها و یادداشت‌های ثبت‌شده پاک شوند؟')){state.records={};save();render();toast('نتایج پاک شدند.')}return}
});
document.addEventListener('input',e=>{const el=e.target;if(readOnly||scoreContext()?.section!=='scores'||!el.dataset.note)return;const t=testById.get(el.dataset.note);if(!t)return;if(record(t).note!==el.value)edit('records',ratedKey(t),{...record(t),note:el.value,updatedAt:new Date().toISOString()})});
document.addEventListener('change',e=>{const el=e.target;if(readOnly||scoreContext()?.section!=='scores')return;if(el.dataset.note){const t=testById.get(el.dataset.note);if(!t)return;if(record(t).note!==el.value)edit('records',ratedKey(t),{...record(t),note:el.value,updatedAt:new Date().toISOString()});return}if(el.dataset.photo){uploadPicture(el.files?.[0],el.dataset.photo);return}});
document.addEventListener('change',e=>{
 if(e.target.id==='questionPage'){jumpToQuestions(e.target.selectedIndex);return}
 const key={comprehensiveLoad:'loadFilter',comprehensiveRoad:'roadFilter',comprehensiveScore:'scoreFilter',comprehensiveEvidence:'evidenceFilter'}[e.target.id];
 if(key){
  state[key]=e.target.value;
  if(key==='scoreFilter'&&state.scoreFilter&&state.questionStatus==='open')state.questionStatus='answered';
  state.page=0;renderQuestions();
  const select=byId(e.target.id);
  (select?.closest('.vehicle-dropdown')?.querySelector('.vehicle-dropdown-trigger')||select)?.focus({preventScroll:true});
 }
});
document.addEventListener('click',e=>{
 if(e.target.closest('[data-clear-question-filters]')){
  Object.assign(state,{...questionDefaults,loadFilter:'',roadFilter:'',query:'',category:'همه',page:0});renderQuestions();
 }
});
document.addEventListener('input',e=>{if(e.target.id==='questionSearch'){state.query=e.target.value;state.page=0;const field=e.target;const pos=field.selectionStart;renderQuestions();const newField=byId('questionSearch');newField.focus();newField.setSelectionRange(pos,pos)}});
byId('importBackup').addEventListener('change',e=>{const file=e.target.files?.[0];if(!file)return;const assessment=cloudSave;const fr=new FileReader();fr.onload=()=>{if(assessment!==cloudSave)return;try{const obj=JSON.parse(fr.result);if(!obj||!obj.records||!obj.config)throw Error('Invalid');if(!confirm('اطلاعات موجود با فایل پشتیبان جایگزین شود؟'))return;state.config=normalizeConfig(obj.config,true);state.records=obj.records;state.mileage=obj.mileage||{drive:{},durability:{}};state.missions=obj.missions||{};state.durabilitySchedule=obj.durabilitySchedule;state.checkpointAssignments=obj.checkpointAssignments||{};state.setupComplete=true;save();render();toast('بازیابی پشتیبان انجام شد.')}catch(err){toast('فایل JSON معتبر نیست.')}};fr.readAsText(file);e.target.value=''});
window.BAMCO_ASSESSMENT={
  scoreScale,questionConditions,
  setDriveSettings(settings){liveDriveSettings=settings},
  setDurabilitySettings(settings){liveDurabilitySettings=settings},
  open(data,onSave,locked,permission=()=>true,type=null,options={}){
    liveScores=!!(options.liveScores&&onSave&&!locked);
    caseType=type||null;startAfterSetup=false;hasPermission=permission;phaseSettingsNotice='';
    checklistTarget=false;caseGeneration++;draft=null;cloudSave=onSave;readOnly=locked;dayScreen='days';dashboardModule=null;
    selectBank(data);
    document.querySelectorAll('#vehicleForm button,#vehicleForm input,#vehicleForm select').forEach(el=>el.disabled=locked);
    Object.assign(state,{
      config:normalizeConfig(data.config||{},Boolean(data.setupComplete)),
      records:data.records||{},mileage:data.mileage||{drive:{},durability:{}},durabilitySchedule:data.durabilitySchedule,checkpointAssignments:data.checkpointAssignments||{},
      setupComplete:Boolean(data.setupComplete),missions:data.missions||{},driveDay:1,durDay:1,durPhase:1,comprehensiveDay:1,
      category:'همه',query:'',loadFilter:'',roadFilter:'',...questionDefaults,page:0,tab:'modules'
    });
    syncPhaseSettings();
    if(phases&&hasDurabilitySetup()){state.durabilitySchedule=phases.manualPlan(snapshot(),readOnly,targetRows());state.config.durabilityPhaseVersion=Math.max(2,Number(state.config.durabilityPhaseVersion)||0);}
    if(state.durabilitySchedule)state.config.durDays=state.durabilitySchedule.length;
    if(caseDocument())restoreRoute();else render();
  },
  applyReconciledSnapshot(data,submitted){
    // Keep only edits made after Save, including when the user resolves a conflict.
    if(draft&&submitted){
      const staged={...submitted};
      for(const group of ['records','missions'])staged[group]={...submitted[group],...draft[group]};
      const rebased=window.BAMCO_RECONCILE(submitted,staged,data,false,window.BAMCO_CASES?.current?.()?.id).snapshot;
      for(const group of ['records','missions']){
        for(const key of Object.keys(draft[group])){
          const next=rebased[group]?.[key];
          if(next===data[group]?.[key])delete draft[group][key];
          else draft[group][key]=next;
        }
      }
    }
    selectBank(data);
    state.config=normalizeConfig(data.config||{},Boolean(data.setupComplete));
    state.records=data.records||{};
    state.missions=data.missions||{};
    state.mileage=data.mileage||{drive:{},durability:{}};
    state.setupComplete=Boolean(data.setupComplete);
    state.durabilitySchedule=data.durabilitySchedule;
    state.checkpointAssignments=data.checkpointAssignments||{};
    syncPhaseSettings();
    if(phases&&hasDurabilitySetup()){state.durabilitySchedule=phases.manualPlan(snapshot(),readOnly,targetRows());state.config.durDays=state.durabilitySchedule.length;state.config.durabilityPhaseVersion=Math.max(2,Number(state.config.durabilityPhaseVersion)||0);}
    // The daily and setup forms may contain drafts that have not been submitted.
    if(scoreContext()?.section==='scores'||state.tab==='results'||state.tab==='equipment'){
      const focus=document.activeElement;
      const editingNote=focus?.matches('textarea[data-note],textarea[data-custom-note]');
      const cursor=editingNote?[focus.selectionStart,focus.selectionEnd]:null;
      render();
      const replacement=editingNote && document.getElementById(focus.id);
      if(replacement){replacement.focus({preventScroll:true});replacement.setSelectionRange(...cursor)}
    }
  },
  saveNow:save,saveDraft,saveLiveScore,saveAnalysis,caseSession(){return caseGeneration},editSession(){return draft},hasPendingImages(){return currentPictures().size>0},trackPicture,async waitForImages(){const pictures=currentPictures();while(pictures.size)await Promise.all([...pictures])},
  openDashboard(mode){if(Object.hasOwn(modes,mode))changeTab(mode+'Dashboard');else if(hasPermission('results')){dashboardModule=null;state.tab='results';dayScreen='days';render()}},
  navigateModule(mode){if(Object.hasOwn(modes,mode))changeTab(mode+'Menu')},reportMode(){return dashboardModule},
  dayContext,scoreContext,progressAppearance,
  routingContext(){return {active:state.tab==='comprehensive'&&dayScreen==='routing',generation:caseGeneration,readOnly:readOnly||!hasPermission('comprehensive')||!cloudSave,tests:candidates('comprehensive').filter(t=>!excluded('comprehensive:general',t.id)),saved:mission('comprehensive:routing'),filters:{category:state.category==='همه'?'':state.category,query:state.query,load:state.loadFilter,road:state.roadFilter}}},
  setRoutingFilters(filters){if(state.tab!=='comprehensive')return;Object.assign(state,{category:filters.category||'همه',query:filters.query||'',loadFilter:filters.load||'',roadFilter:filters.road||'',page:0})},
  async saveRoutingPlan(plan){
    if(readOnly||!cloudSave||!hasPermission('comprehensive')||state.tab!=='comprehensive'||dayScreen!=='routing')return false;
    const key='comprehensive:routing',previous=state.missions[key],generation=caseGeneration;
    const entry={...previous,...structuredClone(plan),updatedAt:new Date().toISOString()};
    state.missions={...state.missions,[key]:entry};let ok=false;
    try{ok=window.BAMCO_CASES?.saveNow?await window.BAMCO_CASES.saveNow(snapshot()):save()}
    finally{if(!ok&&generation===caseGeneration&&state.missions[key]===entry){if(previous)state.missions[key]=previous;else delete state.missions[key]}}
    return Boolean(ok&&generation===caseGeneration);
  },
  criterionNames(){return categories.slice()},
  canCheckProgress,
  questionFilters:{scoreOptions,groups:questionGroups,orderedCategories,categoryContents},
  dailyFormValues,progressSections,openProgressTarget,excluded,excludeButton,reviewContext,snapshot:workingSnapshot,sourceFields,buildExcelReport,exportFile,reportContext(){return {snapshot:snapshot(),drivePlan:driveProgram(),durabilityPlan:dayCategoryPlan(),categories}},eligibleTests:candidates,currentTests:dayItems,dayQuestionCards(){return scoreContext()?.section==='scores'?dayItems().map(t=>({id:t.id,html:questionCard(t,false,true)})):[]},drivePlan:driveProgram,refresh:render,
  durabilityPlan(){return dayCategoryPlan()},
  phaseState(){return {settingsNotice:phaseSettingsNotice,origins:originOptions(),destinations:destinationOptions(),phaseCount:phaseCount(),active:state.tab==='durability'&&dayScreen==='phase',generation:caseGeneration,snapshot:workingSnapshot(),plan:dayCategoryPlan(),rows:targetRows(),phase:state.durPhase,tests:candidates('durability'),catalog:DB.roadCatalog,readOnly:readOnly||!hasPermission('durability')}},
  openPhase(phase,section='phase'){if(!phases||!Number.isInteger(phase)||phase<1||phase>phaseCount())return;state.durPhase=phase;dayScreen=section;state.category='همه';state.query='';state.page=0;finishNavigation()},
  phaseIllustration:dayRouteAppearance,fuelIcon,hasBed,bedRows,bedAnalysis,bedFields,bedRating,bedLimits,bedDiagram,bedInk,highlightBed,bedValue,bedPercent,
  async savePhaseCircuit(program){
    if(readOnly||!cloudSave||!hasPermission('durability')||state.tab!=='durability'||dayScreen!=='phase')return false;
    const original=snapshot(),generation=caseGeneration,phase=program.phase;
    if(phase!==state.durPhase||!Number.isInteger(phase)||phase<1||phase>phaseCount())throw Error('فاز معتبر نیست.');
    const base={...original,durabilitySchedule:dayCategoryPlan()},programs=phases.circuitPrograms(base),prior=programs[phase-1];
    if(![...originOptions(),prior.startCity].includes(program.startCity))throw Error('مبدأ را از فهرست تنظیمات آزمون دوام انتخاب کنید.');
    if(program.endCity!==undefined&&![...destinationOptions(),prior.endCity].includes(program.endCity))throw Error('مقصد را از فهرست تنظیمات آزمون دوام انتخاب کنید.');
    if(base.durabilitySchedule.some(d=>d.phase===phase&&d.day<=phases.protectedDay(base))&&(program.startCity!==prior.startCity||phases.programEnd(program)!==phases.programEnd(prior)))throw Error('مبدأ و مقصد فاز دارای روز ثبت‌شده قابل تغییر نیستند.');
    if(program.version===5){
      const fixed=base.durabilitySchedule.filter(d=>d.phase===phase&&d.day<=phases.protectedDay(base));
      const locked=new Set(fixed.flatMap(d=>[d.day,d.planDayId]).filter(v=>v!==undefined));
      const issues=phases.dailyProgramIssues(program,targetRows(),DB.roadCatalog,locked);
      if(issues.length)throw Error(issues[0]);
    }
    programs[phase-1]=structuredClone({...program,version:program.version===5?5:4});
    const plan=phases.circuitSchedule(base,programs,targetRows(),DB.roadCatalog,phase),missions={...state.missions},entries={};
    for(const entry of programs){const key='durability:phase-plan-'+entry.phase;entries[key]={...entry,updatedAt:entry.phase===phase?new Date().toISOString():entry.updatedAt};missions[key]=entries[key]}
    state.config={...state.config,durabilityPhaseVersion:programs.some(p=>p.version===5)?5:4,durabilityPhaseTargets:phases.targets(targetRows(),conf()),durDays:plan.length};state.missions=missions;state.durabilitySchedule=plan;
    const submitted=snapshot();let ok=false;
    try{ok=window.BAMCO_CASES?.saveNow?await window.BAMCO_CASES.saveNow(submitted):save(submitted)}
    finally{if(!ok&&generation===caseGeneration){if(state.config===submitted.config)state.config=original.config;if(state.durabilitySchedule===submitted.durabilitySchedule)state.durabilitySchedule=original.durabilitySchedule;for(const [key,entry]of Object.entries(entries))if(state.missions[key]===entry){if(original.missions[key])state.missions[key]=original.missions[key];else delete state.missions[key]}}}
    return Boolean(ok&&generation===caseGeneration);
  },

  mission,
  setMission(key,mission){if(!cloudSave||readOnly)return;edit('missions',key,mission)},
  setDayMileage(tab,day,value){
    if(!cloudSave || readOnly || !['drive','durability'].includes(tab)) return;
    const km = num(value);
    if(!Number.isFinite(km) || km<0) return;
    updateDayMileage(tab, day, km);
    save();
  },
  async saveDailyForm(context, mission, distance){
    if(!cloudSave || readOnly || dayContext()?.key !== context.key) return false;
    const before=snapshot(),generation=caseGeneration;
    if(distance!==null&&context.tab!=='comprehensive'){
      state.config={...state.config};
      state.mileage={...state.mileage,[context.tab]:{...state.mileage[context.tab]}};
      state.checkpointAssignments={...state.checkpointAssignments};
      updateDayMileage(context.tab,context.day,distance);
    }
    state.missions={...state.missions,[context.key]:mission};
    const submitted=snapshot();
    let ok=false;
    try{ok=window.BAMCO_CASES?.saveNow?await window.BAMCO_CASES.saveNow(submitted):save(submitted)}
    finally{
      if(!ok&&generation===caseGeneration){
        for(const key of ['config','mileage','durabilitySchedule','checkpointAssignments']){
          if(state[key]===submitted[key])state[key]=before[key];
        }
        if(state.missions[context.key]===mission){
          if(Object.hasOwn(before.missions,context.key))state.missions[context.key]=before.missions[context.key];
          else delete state.missions[context.key];
        }
      }
    }
    return ok;
  },
  dayProgress(){const items=dayItems(),scored=items.filter(t=>validScore(record(t).score)).length;return {total:items.length,scored,remaining:Math.max(0,items.length-scored),complete:items.length===0||scored===items.length}},
  isReadOnly(){return readOnly},
  home(){liveScores=false;caseGeneration++;document.dispatchEvent(new Event('bamco:assessment-close'));cloudSave=null;readOnly=false;state.tab='home';render()},
  legacy(){try{
    const data=JSON.parse(localStorage.getItem(KEY)||'null');
    if(data)data.missions=JSON.parse(localStorage.getItem('bamco-drive-day-metadata-v2')||'{}');
    return data;
  }catch{return null}}
};

function staticTestForm(){return '<details class="static-test-builder"><summary>افزودن آزمون جدید</summary><form id="staticTestForm"><div class="formgrid"><label>شاخص<select name="cat">'+categories.filter(c=>!window.BAMCO_ASSESSMENT_RULES||window.BAMCO_ASSESSMENT_RULES.isStatic({cat:c})).map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label><label>عنوان آزمون<input name="name" required maxlength="250"></label><label>زیرشاخص<input name="sub" required maxlength="200"></label></div><label>روش اجرای آزمون<textarea name="profile" required maxlength="3000"></textarea></label><label>راهنمای ارزیابی کیفی<textarea name="measure" required maxlength="3000"></textarea></label><button class="primary" '+(readOnly?'disabled':'')+'>افزودن آزمون</button></form></details>'}
document.addEventListener('submit',e=>{if(e.target.id!=='staticTestForm')return;e.preventDefault();if(readOnly)return;const f=new FormData(e.target),test={id:'CUSTOM-'+crypto.randomUUID(),cat:f.get('cat'),sub:f.get('sub').trim(),name:f.get('name').trim(),profile:f.get('profile').trim(),measure:f.get('measure').trim(),vehicle:{},scope:['supplementary']};if(!test.name||!test.sub||!test.profile||!test.measure)return;const previous=mission('supplementary:general');edit('missions','supplementary:general',{...previous,customTests:[...(previous.customTests||[]),test]});render();toast('آزمون استاتیک افزوده شد.');});
document.addEventListener('bamco:render',routeChoices);

state.tab='home';
})();

