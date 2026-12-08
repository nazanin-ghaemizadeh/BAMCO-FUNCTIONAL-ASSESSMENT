(function(root){'use strict';
const precision=n=>Math.round(Number(n)*1000)/1000;
const ids=['urban','rural','hot','offroad','mountain'];
const fa=n=>Number(n).toLocaleString('fa-IR');
const city=s=>String(s||'').trim().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ');
const planner=typeof module==='object'&&module.exports?require('./durability-planner.js'):root.BAMCO_DURABILITY_PLANNER;
const count=value=>planner.phaseCount(value);
// Spread metre rounding between phases so every road's total is preserved.
function targets(rows,value){const n=count(value);return Array.from({length:n},(_,i)=>Object.fromEntries(rows.map(r=>[r.id,precision(precision(r.km*(i+1)/n)-precision(r.km*i/n))])))}
function daysPerPhase(rows,value){return Math.max(...targets(rows,value).map(target=>rows.reduce((sum,r)=>sum+Math.ceil(target[r.id]/r.cap),0)))}
function phaseOf(day,plan,value){if(Number.isInteger(Number(day.phase))&&day.phase>=1&&day.phase<=100)return Number(day.phase);if(Number.isInteger(Number(day.cycle))&&day.cycle>=1&&day.cycle<=100)return Number(day.cycle);const n=count(value);return Math.min(n,Math.floor((day.day-1)/Math.max(1,plan.length/n))+1)}
function normalize(plan,value){return plan.map(p=>({...p,phase:phaseOf(p,plan,value)}))}
function emptyDay(day,phase){return {day,phase,cycle:phase,routeId:null,roadId:null,origin:'',destination:'',route:'',km:0,needsRoute:true}}
function dayLegs(day){return Array.isArray(day?.legs)?day.legs:day?.roadId?[day]:[]}
function assigned(day){return Boolean(!day?.needsRoute&&(Array.isArray(day?.legs)?day.legs.length&&day.legs.every(p=>p.roadId&&p.loadCondition&&p.km>0):day?.roadId))}
function phaseStart(snapshot,plan,phase){const first=plan.find(p=>p.phase===phase);return snapshot.missions?.['durability:phase-plan-'+phase]?.startCity||(assigned(first)?first.origin:null)||snapshot.config?.startCity||'تهران'}
function dayOrigin(snapshot,plan,day){const current=plan.find(p=>p.day===day),previous=plan.find(p=>p.day===day-1);return !previous||previous.phase!==current?.phase?phaseStart(snapshot,plan,current?.phase):assigned(previous)?city(previous.destination):null}
function buildDay(day,phase,legs){
 if(!legs.length)return emptyDay(day,phase);
 const kinds=[...new Set(legs.map(p=>p.routeId).filter(Boolean))],first=legs[0],last=legs.at(-1),complete=legs.every(p=>p.roadId&&p.loadCondition&&p.km>0);
 return {day,phase,cycle:phase,legs:legs.map(p=>({...p})),origin:first.origin||'',destination:last.destination||'',route:legs.map(p=>p.route||p.name).filter(Boolean).join(' / '),routeId:kinds.length===1?kinds[0]:'mixed',roadId:legs.length===1?first.roadId:null,km:precision(legs.reduce((s,p)=>s+(Number(p.km)||0),0)),needsRoute:!complete};
}
function dayIssues(snapshot,plan,day,rows=[]){
 const legs=dayLegs(day),issues=[];if(!legs.length)return issues;
 const expected=dayOrigin(snapshot,plan,day.day);
 if(!expected)issues.push('ابتدا مسیر روز قبل را مشخص کنید.');
 else if(city(legs[0].origin)!==city(expected))issues.push('مسیر این روز باید از '+expected+' شروع شود.');
 const distances={};
 legs.forEach((p,index)=>{
  if(!p.roadId||!ids.includes(p.routeId))issues.push('مسیر بخش '+fa(index+1)+' را انتخاب کنید.');
  if(!p.loadCondition&&Array.isArray(day.legs))issues.push('حالت بار بخش '+fa(index+1)+' را انتخاب کنید.');
  if(!Number.isFinite(p.km)||p.km<=0||p.km>200000)issues.push('پیمایش بخش '+fa(index+1)+' باید بیشتر از صفر و حداکثر ۲۰۰٬۰۰۰ کیلومتر باشد.');
  if(index&&city(legs[index-1].destination)!==city(p.origin))issues.push('بخش '+fa(index+1)+' باید از '+legs[index-1].destination+' شروع شود.');
  distances[p.routeId]=(distances[p.routeId]||0)+(Number(p.km)||0);
 });
 for(const row of rows)if(distances[row.id]>row.cap+.001)issues.push('پیمایش '+row.name+' در این روز از سقف '+fa(row.cap)+' کیلومتر بیشتر است.');
 return issues;
}
function protectedDay(snapshot){const used=new Set(Object.keys(snapshot.mileage?.durability||{}).map(Number));for(const [key,value]of Object.entries(snapshot.records||{}))if(key.startsWith('durability:')&&Object.keys(value||{}).length)used.add(Number(key.split(':')[1]));for(const [key,value]of Object.entries(snapshot.missions||{}))if(key.startsWith('durability:')&&Object.keys(value||{}).length)used.add(Number(key.split(':')[1]));return Math.max(0,...[...used].filter(Number.isFinite))}
function recalculate(plan,startOdo=0,last=0){let cumulative=0;return plan.map(p=>{cumulative=precision(cumulative+Number(p.km||0));return p.day<=last?p:{...p,cum:cumulative,odo:precision(Number(startOdo||0)+cumulative)}})}
function manualPlan(snapshot,readOnly=false,rows){
 const phases=count(snapshot);
 if(Number(snapshot.config?.durabilityPhaseVersion)>=4)return normalize(snapshot.durabilitySchedule||[],phases);
 const old=normalize(snapshot.durabilitySchedule||[],phases),last=protectedDay(snapshot),slotsPerPhase=Math.max(daysPerPhase(rows,phases),Math.ceil(last/phases));
 const slots=Array.from({length:slotsPerPhase*phases},(_,i)=>emptyDay(i+1,Math.floor(i/slotsPerPhase)+1));
 const manual=Number(snapshot.config?.durabilityPhaseVersion)>=1||Array.isArray(snapshot.config?.durabilityPhaseTargets);
 for(const p of old){
  if(p.day<=last){slots[p.day-1]={...p,phase:slots[p.day-1].phase,cycle:slots[p.day-1].phase};continue}
  if(!manual||!assigned(p))continue;
  const slot=Number(snapshot.config?.durabilityPhaseVersion)>=2?slots[p.day-1]:slots.find(d=>d.phase===p.phase&&d.day>last&&!assigned(d));
  if(!slot)throw Error('برای مسیرهای ذخیره‌شده، روز کافی در برنامه جدید وجود ندارد. ابتدا برنامه مسیرها را اصلاح کن.');
  slots[slot.day-1]={...p,day:slot.day,phase:slot.phase,cycle:slot.phase};
 }
 return recalculate(slots,snapshot.config?.startOdo,last);
}
function originForDay(plan,day,start='تهران'){if(day===1)return city(start);const previous=plan.find(p=>p.day===day-1);return previous?.destination&&(assigned(previous)||!previous.needsRoute)?city(previous.destination):null}
function optionsFrom(catalog,origin,kind=''){
 if(!origin)return [];
 const choices=[];for(const edge of catalog||[]){if(edge.active===false||!ids.includes(edge.routeId)||(kind&&edge.routeId!==kind))continue;
  if(city(edge.origin)===city(origin))choices.push({...edge});
  else if(edge.bidirectional!==false&&city(edge.destination)===city(origin))choices.push({...edge,id:edge.id+':reverse',origin:edge.destination,destination:edge.origin,name:edge.destination+' — '+edge.origin,referenceReverse:true});
 }return choices;
}
function coverage(plan,phase,allocation,mileage={}){return ids.map(id=>{const days=plan.filter(p=>phaseOf(p,plan)===phase),legs=days.flatMap(dayLegs).filter(p=>p.routeId===id),target=Number(allocation[id]||0),selected=precision(legs.reduce((s,p)=>s+Number(p.km||0),0)),actual=precision(days.filter(p=>p.routeId===id).reduce((s,p)=>s+Number(mileage[p.day]||0),0)),missing=days.some(p=>dayLegs(p).some(l=>l.routeId===id)&&!assigned(p));return {id,target,selected,actual,delta:precision(selected-target),missing,status:missing?'route':Math.abs(selected-target)<=.001?'ready':selected>target?'over':'under'}})}
function leg(edge,km,phase){const value=Number(km);if(!edge||edge.active===false||!ids.includes(edge.routeId))throw Error('یک مسیر فعال از بانک مسیرها انتخاب کن.');if(!Number.isFinite(value)||value<=0||value>200000)throw Error('مسافت باید بیشتر از صفر و حداکثر ۲۰۰٬۰۰۰ کیلومتر باشد.');return {routeMap:{...edge,origin:edge.referenceReverse?edge.destination:edge.origin,destination:edge.referenceReverse?edge.origin:edge.destination},phase,cycle:phase,routeId:edge.routeId,origin:edge.origin,destination:edge.destination,route:edge.name||edge.origin+' — '+edge.destination,roadId:edge.id,roadKm:edge.km||null,km:precision(value),needsRoute:false}}
function assignDay(snapshot,plan,day,edge,km){
 const last=protectedDay(snapshot),old=plan.find(p=>p.day===day);if(!old||day<=last)throw Error('روزهای دارای اطلاعات و روزهای پیش از آن قابل تغییر نیستند.');
 const origin=originForDay(plan,day,snapshot.config?.startCity||'تهران');if(edge&&(!origin||city(edge.origin)!==origin))throw Error(origin?'مسیر این روز باید از '+origin+' شروع شود.':'ابتدا مسیر روز قبل را مشخص کن.');
 const next=plan.map(p=>({...p}));next[day-1]=edge?{...leg(edge,km,old.phase),day}:emptyDay(day,old.phase);
 const cleared=[];for(let i=day;i<next.length;i++){const p=next[i];if(!assigned(p))continue;const start=originForDay(next,p.day,snapshot.config?.startCity||'تهران');if(!start||city(p.origin)!==start){if(p.day<=last)throw Error('مسیر روز ثبت‌شده قابل تغییر نیست.');cleared.push(p.day);next[i]=emptyDay(p.day,p.phase)}}
 return {plan:recalculate(next,snapshot.config?.startOdo,last),cleared};
}
function validatePlan(snapshot,plan,rows=[]){
 const previous=snapshot.durabilitySchedule||[],last=protectedDay(snapshot);
 if(plan.length!==previous.length)throw Error('تعداد روزهای برنامهٔ ذخیره‌شده ثابت است.');
 for(let i=0;i<plan.length;i++){const p=plan[i],old=previous[i];if(p.day!==i+1||p.phase!==old.phase)throw Error('شماره روزها و فازها ثابت است.');
  if(p.day<=last){if(JSON.stringify(p)!==JSON.stringify(old))throw Error('روزهای ثبت‌شده قابل تغییر نیستند.');continue}
  if(Number(snapshot.config?.durabilityPhaseVersion)>=3&&dayLegs(p).length){const issues=dayIssues(snapshot,plan,p,rows);if(issues.length)throw Error('روز '+fa(p.day)+': '+issues[0]);continue}
  if(!assigned(p))continue;
  if(!Number.isFinite(p.km)||p.km<=0||p.km>200000)throw Error('مسافت روز '+fa(p.day)+' معتبر نیست.');
  const origin=originForDay(plan,p.day,snapshot.config?.startCity||'تهران');if(!origin||city(origin)!==city(p.origin))throw Error('مسیر روز '+fa(p.day)+' با مقصد روز قبل پیوسته نیست.');
 }return recalculate(plan,snapshot.config?.startOdo,last);
}
function replacePhase(snapshot,phase,legs){const next=normalize(snapshot.durabilitySchedule||[]).map(p=>p.phase===phase?legs.find(l=>l.day===p.day):p);if(next.some(p=>!p))throw Error('تعداد روزهای فاز ثابت است.');return validatePlan(snapshot,next)}
// Load-based circuits generate one day for each bank-route segment.
function circuitPrograms(snapshot){
 const plan=normalize(snapshot.durabilitySchedule||[],snapshot),last=protectedDay(snapshot);
 return Array.from({length:count(snapshot)},(_,i)=>{
  const phase=i+1,saved=snapshot.missions?.['durability:phase-plan-'+phase];
  if(saved?.version>=4&&Array.isArray(saved.groups))return structuredClone({...saved,phase});
  const program={version:4,phase,startCity:phaseStart(snapshot,plan,phase),groups:[]};let previous=null,order=0;
  if(snapshot.config?.endCity&&!plan.some(d=>d.phase===phase&&dayLegs(d).length))program.endCity=snapshot.config.endCity;
  for(const day of plan.filter(p=>p.phase===phase&&p.day>last))for(const [index,source]of dayLegs(day).entries()){
   if(!source.roadId)continue;
   const load=source.loadCondition||'',id='legacy-'+phase+'-'+day.day+'-'+index;
   let group=program.groups.find(g=>g.load===load);if(!group){group={load,itineraries:[]};program.groups.push(group)}
   if(!previous||previous.load!==load||city(previous.trip.legs.at(-1)?.destination)!==city(source.origin)||city(previous.trip.legs.at(-1)?.destination)===city(program.startCity)){
    const trip={id:'trip-'+id,order:++order,legs:[]};group.itineraries.push(trip);previous={load,trip};
   }
   previous.trip.legs.push({...structuredClone(source),id});
  }
  return program;
 });
}
function circuitTrips(program){return program.groups.flatMap(group=>group.itineraries.map(trip=>({group,trip}))).sort((a,b)=>(a.trip.order||0)-(b.trip.order||0))}
function programEnd(program){return city(program.endCity||program.startCity)}
function tripEnd(program,trip){return circuitTrips(program).at(-1)?.trip===trip?programEnd(program):city(program.startCity)}
function circuitIssues(program,group,trip,rows=[],catalog=[],lockedIds=new Set()){
 const issues=[],legs=trip.legs||[],start=city(program.startCity),end=tripEnd(program,trip);
 if(!group.load?.trim())issues.push('حالت بار را مشخص کنید.');
 if(!legs.length)issues.push('یک مسیر از بانک انتخاب کنید.');
 legs.forEach((p,i)=>{
  if(!p?.roadId){issues.push('مسیر بخش '+fa(i+1)+' را انتخاب کنید.');return}
  const from=i?legs[i-1]?.destination:start;
  if(!from||city(p.origin)!==city(from))issues.push('بخش '+fa(i+1)+' باید از '+(from||'مقصد بخش قبل')+' شروع شود.');
  if(lockedIds.has(p.id))return;
  const current=optionsFrom(catalog,p.origin).find(r=>r.id===p.roadId);
  if(!current||city(current.destination)!==city(p.destination)||current.routeId!==p.routeId)issues.push('مسیر بخش '+fa(i+1)+' در بانک تغییر کرده یا غیرفعال است؛ دوباره انتخاب کنید.');
  if(!Number.isFinite(p.km)||p.km<=0||p.km>200000)issues.push('پیمایش بخش '+fa(i+1)+' باید بیشتر از صفر و حداکثر ۲۰۰٬۰۰۰ کیلومتر باشد.');
  const row=rows.find(r=>r.id===p.routeId);if(row&&p.km>row.cap+.001)issues.push('پیمایش بخش '+fa(i+1)+' از سقف روزانه '+fa(row.cap)+' کیلومتر بیشتر است.');
 });
 if(legs.length&&legs.every(p=>p?.roadId)&&city(legs.at(-1).destination)!==end)issues.push(end===start?'مسیر باز است؛ از '+legs.at(-1).destination+' به '+program.startCity+' برگردید.':'مسیر کامل نیست؛ پایان این مسیر باید '+end+' باشد.');
 return [...new Set(issues)];
}
function dailyProgramIssues(program,rows=[],catalog=[],locked=new Set()){
 const issues=[];let from=city(program.startCity);
 for(const [index,day]of (program.days||[]).entries()){
  const legs=day.legs||[],totals={};
  if(!day.load?.trim())issues.push('حالت بار روز '+fa(index+1)+' را مشخص کنید.');
  if(!legs.length)issues.push('مسیر روز '+fa(index+1)+' را انتخاب کنید.');
  for(const leg of legs){
   if(city(leg.origin)!==from)issues.push('مسیر روز '+fa(index+1)+' باید از '+from+' ادامه یابد.');
   if(!locked.has(day.id)&&!locked.has(day.lockedDay)){
    const edge=optionsFrom(catalog,leg.origin).find(r=>r.id===leg.roadId);
    if(!edge||city(edge.destination)!==city(leg.destination)||edge.routeId!==leg.routeId)issues.push('مسیر روز '+fa(index+1)+' در بانک تغییر کرده است؛ دوباره انتخاب کنید.');
    if(!Number.isFinite(leg.km)||leg.km<=0||leg.km>200000)issues.push('پیمایش روز '+fa(index+1)+' معتبر نیست.');
   }
   totals[leg.routeId]=(totals[leg.routeId]||0)+Number(leg.km||0);from=city(leg.destination);
  }
  if(!locked.has(day.id)&&!locked.has(day.lockedDay)&&rows.reduce((sum,r)=>sum+(totals[r.id]||0)/r.cap,0)>1.000001)issues.push('پیمایش روز '+fa(index+1)+' از ظرفیت روزانه بیشتر است.');
 }
 if(program.days?.length&&from!==programEnd(program))issues.push('پایان برنامهٔ فاز باید '+programEnd(program)+' باشد.');
 return [...new Set(issues)];
}
function circuitSchedule(snapshot,programs,rows=[],catalog=[],strictPhase=0){
 const old=normalize(snapshot.durabilitySchedule||[]),last=protectedDay(snapshot),protectedRows=old.filter(d=>d.day<=last),locked=new Map(protectedRows.filter(d=>d.planLegId).map(d=>[d.planLegId,d])),lockedIds=new Set(locked.keys());
 const output=[],seen=new Set();
 for(const program of programs.slice().sort((a,b)=>a.phase-b.phase)){
  if(program.version===5){
   for(const source of program.days||[]){
    const day=output.length+1,recorded=protectedRows.find(d=>source.lockedDay===d.day||source.id&&source.id===d.planDayId);
    if(recorded){
     if(strictPhase&&(recorded.day!==day||recorded.phase!==program.phase||JSON.stringify(dayLegs(recorded))!==JSON.stringify(source.legs)))throw Error('مسیر و شماره روزهای ثبت‌شده قابل تغییر نیستند.');
     output.push(structuredClone(recorded));
    }else{
     if(!source.id||seen.has(source.id))throw Error('شناسه روزها تکراری یا نامعتبر است.');seen.add(source.id);
     output.push({...buildDay(day,program.phase,(source.legs||[]).map(l=>({...l,loadCondition:source.load}))),planDayId:source.id});
    }
   }
   continue;
  }
  for(const day of protectedRows.filter(d=>d.phase===program.phase&&!d.planLegId))output.push(structuredClone(day));
  for(const {group,trip}of circuitTrips(program)){
   const issues=circuitIssues(program,group,trip,rows,catalog,lockedIds);
   if(strictPhase===program.phase&&issues.length)throw Error(group.load+' · '+issues[0]);
   for(const source of trip.legs){
    if(!source?.roadId)continue;
    if(!source.id||seen.has(source.id))throw Error('شناسه بخش‌های مسیر تکراری یا نامعتبر است.');seen.add(source.id);
    const leg={...structuredClone(source),loadCondition:group.load},day=output.length+1,recorded=locked.get(source.id);
    if(recorded){
     const before=dayLegs(recorded)[0];
     if(strictPhase&&(['roadId','origin','destination','routeId','km','loadCondition'].some(k=>before[k]!==leg[k])||recorded.day!==day||recorded.phase!==program.phase||recorded.planTripId!==trip.id))throw Error('مسیر، بار و شماره روزهای ثبت‌شده قابل تغییر نیستند.');
     output.push(structuredClone(recorded));
    }else output.push({...buildDay(day,program.phase,[leg]),planLegId:source.id,planTripId:trip.id,needsRoute:issues.length>0});
   }
  }
 }
 if(strictPhase)for(const day of protectedRows)if(JSON.stringify(output[day.day-1])!==JSON.stringify(day))throw Error('این تغییر، روزهای ثبت‌شده را جابه‌جا یا حذف می‌کند. مسیر جدید را پس از روزهای ثبت‌شده اضافه کنید.');
 return recalculate(output,snapshot.config?.startOdo,last);
}

// Global layout changes never delete recorded days, phase scores or planned routes.
function configure(snapshot,settings,readOnly=false){
 const before=count(snapshot),requested=count(settings),plan=normalize(snapshot.durabilitySchedule||[],before);
 const programs=circuitPrograms(snapshot),hasRoutes=plan.some(d=>dayLegs(d).length)||programs.some(p=>(p.days||[]).length||p.groups.some(g=>g.itineraries.some(t=>t.legs.some(l=>l?.roadId))));
 const history=protectedDay(snapshot)>0||Object.entries(snapshot.records||{}).some(([k,v])=>k.startsWith('durability:')&&Object.keys(v||{}).length)||Object.entries(snapshot.missions||{}).some(([k,v])=>/^durability:phase-\d+$/.test(k)&&Object.keys(v||{}).length);
 const wouldDrop=programs.some(p=>p.phase>requested&&((p.days||[]).length||p.groups.some(g=>g.itineraries.some(t=>t.legs.some(l=>l?.roadId)))))||plan.some(d=>d.phase>requested&&dayLegs(d).length);
 const keep=readOnly||!settings||history||wouldDrop,phases=keep?before:requested;
 const layout=settings&&!readOnly?{phaseCount:phases,origins:planner.origins(settings),destinations:planner.destinationOptions(settings),startCity:planner.startCity(settings),endCity:planner.endCity(settings)}:{};
 const config={...snapshot.config,durabilityPhaseCount:phases,durabilitySettings:{...snapshot.config?.durabilitySettings,...layout}};
 if(!config.startCity||!readOnly&&!history&&!hasRoutes&&!planner.origins(config.durabilitySettings).includes(config.startCity))config.startCity=planner.startCity(config.durabilitySettings);
 if(!config.endCity&&!readOnly&&!history&&!hasRoutes&&config.durabilitySettings?.endCity)config.endCity=planner.endCity(config.durabilitySettings,config.startCity);
 let result={...snapshot,config};
 if(phases!==before&&hasRoutes&&!history){
  const updated=Array.from({length:phases},(_,i)=>programs[i]||{version:4,phase:i+1,startCity:config.startCity,...(config.endCity?{endCity:config.endCity}:{}),groups:[]});
  result={...result,config:{...config,durabilityPhaseVersion:updated.some(p=>p.version===5)?5:4},missions:{...snapshot.missions}};
  for(const p of updated)result.missions['durability:phase-plan-'+p.phase]=p;
  result.durabilitySchedule=circuitSchedule(snapshot,updated);
 }
 return {snapshot:result,notice:!readOnly&&settings&&requested!==phases?'تعداد فازهای این پرونده '+fa(phases)+' باقی مانده است؛ تغییر به '+fa(requested)+' فاز با سوابق یا مسیرهای ذخیره‌شدهٔ آن تداخل دارد.':''};
}

const api={count,configure,circuitPrograms,circuitTrips,programEnd,tripEnd,dailyProgramIssues,circuitIssues,circuitSchedule,ids,precision,targets,daysPerPhase,phaseOf,normalize,coverage,protectedDay,manualPlan,replacePhase,leg,emptyDay,assigned,originForDay,optionsFrom,assignDay,validatePlan,dayLegs,phaseStart,dayOrigin,buildDay,dayIssues};
if(typeof module==='object'&&module.exports)module.exports=api;else root.BAMCO_DURABILITY_PHASES=api;
})(typeof window==='object'?window:globalThis);
