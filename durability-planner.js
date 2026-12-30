(function(root){'use strict';
const routes=[{id:'urban',name:'شهری',weights:[25,25],cap:300},{id:'rural',name:'جاده برون‌شهری',weights:[40,40],cap:700},{id:'hot',name:'جاده گرمسیری',weights:[25,15],cap:500},{id:'offroad',name:'خارج‌جاده/مسیر خاکی',weights:[0,2],cap:200},{id:'mountain',name:'جاده کوهستانی',weights:[10,18],cap:350}];
const precision=n=>Math.round(n*1000)/1000;
const defaultOrigins=['تهران','بم'];
const destinations=['تهران','بم'];
const cityName=value=>String(value||'').trim().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ');
function phaseCount(value){const config=value?.config||value;const n=Number(typeof config==='object'?config?.durabilityPhaseCount??config?.durabilitySettings?.phaseCount??config?.phaseCount:config);return Number.isInteger(n)&&n>=1&&n<=100?n:4;}
function origins(settings){return [...new Set([...defaultOrigins,...(Array.isArray(settings?.origins)?settings.origins:[])].map(cityName).filter(name=>name&&name.length<=80))];}
function destinationOptions(settings){return [...new Set([...destinations,...(Array.isArray(settings?.destinations)?settings.destinations:[])].map(cityName).filter(name=>name&&name.length<=80))];}
function startCity(settings){const choices=origins(settings),selected=cityName(settings?.startCity);return choices.includes(selected)?selected:choices[0];}
function endCity(settings,origin=startCity(settings)){const choices=destinationOptions(settings),selected=cityName(settings?.endCity);return choices.includes(selected)?selected:choices.includes(origin)?origin:choices[0];}
function allocate(target,weights){const total=weights.reduce((a,b)=>a+b,0);let before=0;return weights.map(weight=>{const km=Math.round(target*(before+weight)/total)-Math.round(target*before/total);before+=weight;return km})}
function optionsFrom(catalog,origin,routeId){catalog=catalog.filter(r=>r.active!==false);const edges=catalog.filter(r=>r.routeId===routeId&&r.origin===origin).map(r=>({...r}));for(const r of catalog.filter(r=>r.routeId===routeId&&r.destination===origin&&r.origin!==origin&&r.bidirectional!==false))if(!edges.some(e=>e.id===r.id+':reverse'))edges.push({...r,id:r.id+':reverse',origin,destination:r.origin,referenceReverse:true});return edges;}
function suggestedEdge(catalog,origin,routeId){const choices=optionsFrom(catalog,origin,routeId);const coverage=city=>routes.filter(r=>optionsFrom(catalog,city,r.id).length>0).length;return choices.sort((a,b)=>coverage(b.destination)-coverage(a.destination))[0]}
const defaultRange={min:10000,max:50000,step:5000};
const fixedShares=Object.fromEntries(routes.map(route=>[route.id,route.weights[1]]));
function nextDistance(row,remaining,cycle){
 // In the reference program the first 700 rural kilometres span two 350 km days.
 if(row.splitOpeningDay&&cycle===1){
  const covered=precision(row.km/(row.phases||4)-remaining);
  for(const boundary of [350,700])if(covered<boundary)return precision(Math.min(remaining,boundary-covered));
 }
 return precision(Math.min(remaining,row.cap));
}
function calculate({target,twoDiff=false,caps={},startOdo=0,shares,fixed=false,range,origin='تهران',catalog=[],phaseCount:count=4}){
 if(!Number.isSafeInteger(target)||target<1||target>200000)throw Error('هدف پیمایش دوام باید عدد صحیح بین ۱ تا ۲۰۰٬۰۰۰ کیلومتر باشد.');
 if(!Number.isFinite(startOdo)||startOdo<0)throw Error('کیلومترشمار شروع معتبر نیست.');
 if(fixed){
  const {min,max,step}=range||defaultRange;
  if(target<min||target>max||(target-min)%step!==0)throw Error('هدف پیمایش باید بین '+min.toLocaleString('fa-IR')+' و '+max.toLocaleString('fa-IR')+' کیلومتر و منطبق با گام '+step.toLocaleString('fa-IR')+' باشد.');
  if(!range)shares=fixedShares;
 }
 count=phaseCount(count);
 const dual=twoDiff===true||twoDiff==='yes',weights=routes.map(r=>shares?Number(shares[r.id]??0):r.weights[dual?1:0]);
 if(weights.some(x=>!Number.isFinite(x)||x<0)||Math.abs(weights.reduce((a,b)=>a+b,0)-100)>0.001)throw Error('جمع سهم مسیرها باید ۱۰۰ درصد باشد.');
 if(!fixed&&!dual&&weights[3]>0)throw Error('سهم مسیر خارج‌جاده برای خودروی فاقد دو دیفرانسیل باید صفر باشد.');
 const allocation=allocate(target,weights),rows=routes.map((r,i)=>{const cap=Number(caps[r.id]??r.cap);if(!Number.isSafeInteger(cap)||cap<1||cap>200000)throw Error('سقف روزانه '+r.name+' باید عدد صحیح مثبت باشد.');return {...r,phases:count,splitOpeningDay:count===4&&fixed&&target===35000&&r.id==='rural'&&cap===700,weight:weights[i],share:weights[i]/100,cap,km:allocation[i],days:0,lastKm:0}});
 const schedule=[];let cum=0,city=origin;
 for(let cycle=1;cycle<=count;cycle++){const left=rows.map(r=>precision(precision(r.km*cycle/count)-precision(r.km*(cycle-1)/count)));while(left.some(x=>x>0.0001))for(let i=0;i<rows.length;i++){if(left[i]<=0.0001)continue;const row=rows[i],km=nextDistance(row,left[i],cycle);left[i]=precision(left[i]-km);cum=precision(cum+km);const edge=suggestedEdge(catalog,city,row.id),destination=edge?.destination||city;schedule.push({day:schedule.length+1,cycle,routeId:row.id,type:row.name,origin:city,destination,roadId:edge?.id||null,roadKm:edge?.km||null,route:edge?.name||(city===destination?city+' ـ '+row.name:city+' → '+destination),km,cum,odo:precision(startOdo+cum),cap:row.cap,over:false,needsRoute:!edge&&row.id!=='urban'});city=destination;row.days++;row.lastKm=km;}}
 return {target,days:schedule.length,rows,schedule};
}
function totals(plan,mileage={},beforeDay=Infinity){const sums=Object.fromEntries(routes.map(r=>[r.id,0]));for(const p of plan)if(p.day<beforeDay){const actual=Number(mileage[p.day]);if(Number.isFinite(actual)&&actual>=0)sums[p.routeId]=precision((sums[p.routeId]||0)+actual)}return sums}
function checkpoints(plan,mileage,targets,day){const before=totals(plan,mileage,day),after=totals(plan,mileage,day+1),result=[];for(const r of targets)if(r.km>0)for(let quarter=1;quarter<=4;quarter++){const km=r.km*quarter/4;if(before[r.id]<km-0.00001&&after[r.id]>=km-0.00001)result.push({routeId:r.id,quarter,km,percent:quarter*25})}return result}
function replan({plan,fromDay,replacement,mileage={},rows,startOdo=0,catalog=[],origin}){
 const count=phaseCount(rows[0]?.phases);
 if(!Number.isInteger(fromDay)||fromDay<1||fromDay>plan.length+1)throw Error('روز معتبر نیست.');
 if(plan.some(p=>p.day>=fromDay&&Object.hasOwn(mileage,p.day)))throw Error('برای این روز یا روزهای بعد پیمایش ثبت شده است؛ بازبرنامه‌ریزی را از اولین روز انجام‌نشده آغاز کنید.');
 const prefix=plan.slice(0,fromDay-1).map(p=>({...p})),tot=Object.fromEntries(rows.map(r=>[r.id,0]));for(const p of prefix)tot[p.routeId]=precision(tot[p.routeId]+(Object.hasOwn(mileage,p.day)?Number(mileage[p.day]):p.km));
 const selected=replacement&&rows.find(r=>r.id===replacement.routeId);if(replacement&&!selected)throw Error('نوع مسیر معتبر نیست.');
 const remaining=selected?precision(selected.km-tot[selected.id]):0,currentCycle=Math.min(count,Math.floor(Math.min(...rows.filter(r=>r.km>0).map(r=>tot[r.id]/r.km))*count+0.000001)+1),cycleRemaining=selected?precision(selected.km*currentCycle/count-tot[selected.id]):0;
 if(replacement&&(!(replacement.km>0)||replacement.km>selected.cap+0.001||replacement.km>remaining+0.001||replacement.km>cycleRemaining+0.001))throw Error('مسافت انتخابی از سهم باقی‌مانده چرخه یا سقف روزانه بیشتر است.');
 let cum=Object.values(tot).reduce((a,b)=>a+b,0),city=replacement?.origin||origin||prefix.at(-1)?.destination||plan[0]?.origin||'تهران';
 const append=(r,km,extra={})=>{cum=precision(cum+km);const edge=suggestedEdge(catalog,city,r.id),destination=extra.destination||edge?.destination||city,day=prefix.length+1;prefix.push({day,cycle:extra.cycle||currentCycle,routeId:r.id,type:r.name,origin:city,destination,route:edge?.name||(city===destination?city+' ـ '+r.name:city+' → '+destination),roadId:edge?.id||null,km,cum,odo:precision(startOdo+cum),cap:r.cap,needsRoute:!edge&&r.id!=='urban',...extra});city=destination;tot[r.id]=precision(tot[r.id]+km)};
 if(replacement)append(selected,replacement.km,{...replacement,cycle:currentCycle});
 for(let cycle=currentCycle;cycle<=count;cycle++)while(rows.some(r=>tot[r.id]<r.km*cycle/count-0.001))for(const r of rows){const left=precision(r.km*cycle/count-tot[r.id]);if(left>0.001)append(r,nextDistance(r,left,cycle),{cycle})}
 return prefix;
}
// Shared daily-plan helpers keep legacy single-route days and multi-route days compatible.
function driveLegs(day={}){
 return (Array.isArray(day.legs)&&day.legs.length?day.legs:[day]).map(value=>{
  const {legs,day,stage,stageDay,cum,...route}=value;
  return {...route};
 });
}
function driveDay(day,legs=driveLegs(day)){
 const first=legs[0]||{},multiple=legs.length>1;
 const kinds=[...new Set(legs.map(leg=>leg.routeId).filter(Boolean))];
 const types=[...new Set(legs.map(leg=>leg.type).filter(Boolean))];
 return {...day,...first,legs,
  ...(multiple?{route:legs.map(leg=>leg.route||'').join(' / ').slice(0,180),type:types.join(' + '),
   routeId:kinds.length===1?kinds[0]:'mixed',roadId:null,roadKm:null,routeMap:null,
   origin:first.origin,destination:legs.at(-1).destination}:{}),
  km:precision(legs.reduce((sum,leg)=>sum+Number(leg.km),0))};
}
const driveCityNames=Object.freeze(['تهران','بم']);
const driveDefaultRange=Object.freeze({min:1000,max:20000,step:500});
function validDriveRange(range){
 if(!range)return false;
 const {min,max,step}=range;
 return [min,max,step].every(Number.isSafeInteger)&&min>0&&max<=200000&&max>min&&step>0&&(max-min)%step===0;
}
function driveRange(settings){return {...(validDriveRange(settings?.range)?settings.range:driveDefaultRange)}}
function driveTarget(settings,requested=5000){
 const {min,max,step}=driveRange(settings);
 return Math.max(min,Math.min(max,min+Math.round((requested-min)/step)*step));
}
function driveCities(settings={}){
 const chosen=names=>{
  const allowed=Array.isArray(names)?driveCityNames.filter(city=>names.includes(city)):[];
  return allowed.length?allowed:[...driveCityNames];
 };
 return {startCity:chosen(settings.origins),endCity:chosen(settings.destinations)};
}
// Capture the two road profiles at creation. Durability only seeds a first-time setup.
function driveSettings(settings={}){
 const current=settings.drive?.definition||{},seed=settings.durability?.definition||{};
 const profiles={};
 for(const [index,key] of ['no','yes'].entries()){
  profiles[key]=Object.fromEntries(routes.map(r=>{
   const initial=(current.profiles||seed.profiles)?.[key]?.[r.id];
   return [r.id,{share:key==='no'&&r.id==='offroad'?0:initial?.share??r.weights[index],cap:initial?.cap??r.cap}];
  }));
 }
 const {startCity:origins,endCity:destinations}=driveCities(current);
 return {version:2,profiles,range:driveRange(current),origins,destinations,
  startCity:origins.includes(current.startCity)?current.startCity:origins[0],
  endCity:destinations.includes(current.endCity)?current.endCity:destinations[0],
  limits:{maxOverrun:5,maxPasses:4,maxTypes:3,minUrban:100,mix:true,continuous:true,reverse:true,combined:true,allowShortfall:false,splitUrban:true,splitOther:false,...current.limits},
  allocation:{roadFrequency:'daily',multiRoad:'separate',balanceStatic:true,groupByRoad:true,...current.allocation}};
}
const api={routes,driveSettings,driveCities,driveCityNames,driveRange,validDriveRange,driveTarget,defaultRange,defaultOrigins,destinations,destinationOptions,phaseCount,origins,startCity,endCity,cityName,fixedShares,calculate,optionsFrom,totals,checkpoints,replan,precision,driveLegs,driveDay};if(typeof module==='object'&&module.exports)module.exports=api;else root.BAMCO_DURABILITY_PLANNER=api;
})(typeof window==='object'?window:globalThis);
