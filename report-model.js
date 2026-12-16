(function(){
'use strict';
const DB=window.BAMCO_DATA, workbook=window.BAMCO_WORKBOOK;
const modes=['drive','durability','supplementary'];
const canonical=s=>String(s||'').replace(/ي/g,'ی').replace(/ك/g,'ک').trim();
const num=v=>v===null||v===undefined||v===''?NaN:Number(String(v).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬]/g,'').replace('٫','.'));
const valid=v=>Number.isFinite(num(v))&&num(v)>=1&&num(v)<=10;
const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
const criteria=workbook.criteria.map(c=>({...c,name:canonical(c.name)}));
const categoryId=t=>criteria.find(c=>c.name===canonical(t.cat))?.id||workbook.tests[t.sourceId]?.categoryId||'custom';
function applicable(t,c){return Object.entries({cls:c.vclass,body:c.body==='Station Wagon'?'Station':c.body,power:c.power,gear:c.gear,drive:c.driveType}).every(([k,value])=>{const rule=t.vehicle?.[k];if(Array.isArray(rule))return rule.includes(value);return !rule||rule==='All'||(rule!=='None'&&String(rule).split(/\s*[/|]\s*/).includes(String(value)))})}
function routeKind(p){if(p?.routeId)return p.routeId;const s=canonical(p?.type||p?.route);if(/برون.?شهری|بین.?شهری|آزادراه|بزرگراه/.test(s))return 'rural';if(/گرمسیر/.test(s))return 'hot';if(/کوهستان|دیزین/.test(s))return 'mountain';if(/خاکی|خارج.?جاده|آفرود/.test(s))return 'offroad';return /شهری/.test(s)?'urban':'unknown'}
function activeRoutes(snapshot){try{return window.BAMCO_DURABILITY_PLANNER.calculate({target:num(snapshot.config?.durKm)||5000,twoDiff:snapshot.config?.twoDiff,caps:snapshot.config?.routeCaps,shares:snapshot.config?.routeShares}).rows.filter(r=>r.km>0).map(r=>r.id)}catch{return [...new Set((snapshot.durabilitySchedule||[]).map(routeKind))].filter(x=>x!=='unknown')}}
// Shared policy takes precedence over legacy imports. Match by criterion title
// because dashboard and workbook IDs use different formats.
function mainWeightDefaults(targets=criteria){
 const policy=window.BAMCO_WEIGHTING_POLICY?.active,catalog=window.BAMCO_WEIGHTING_CATALOG;
 const vector=policy?.weights?.[0];
 if(policy?.mode==='equal'||!Array.isArray(vector)||!catalog?.length||vector.length!==catalog.length||
    vector.some(w=>!Number.isFinite(w)||w<0)||Math.abs(vector.reduce((a,b)=>a+b,0)-1)>1e-6)return null;
 const byTitle=new Map(catalog.map((c,i)=>[canonical(c.title[0]),vector[i]]));
 if(!targets.every(c=>byTitle.has(canonical(c.name))))return null;
 return Object.fromEntries(targets.map(c=>[c.id,byTitle.get(canonical(c.name))]));
}
// A question can recur at several checkpoints on one day and in several
// modules. Each scored occurrence counts once in that question's mean.
// Use the current phase records in preference to superseded daily scores.
function questionValues(entries){
 const current=entries.filter(e=>!e.legacy);
 return (current.length?current:entries).map(e=>e.score);
}
function questionMeans(rated){
 const questions=new Map();
 for(const unit of rated){
  const key=unit.test.id;
  if(!questions.has(key))questions.set(key,{sub:unit.test.sub,values:[]});
  questions.get(key).values.push(...questionValues(unit.entries));
 }
 return Array.from(questions,([key,q])=>({key,sub:q.sub,value:mean(q.values)}));
}
function criterionAverage(rated,id){
 const means=questionMeans(rated).map(q=>({sub:q.sub||q.key,value:q.value}));
 return window.BAMCO_WEIGHTING_POLICY?.score(means,Number(id.slice(1)))||{avg:mean(means.map(q=>q.value)),fallback:false};
}
function build(snapshot={},filter={}){
 const excluded=snapshot.missions?.['excluded:general']||{};
 // Legacy mileage checkpoints are planned by route and quarter, but recorded against a day.
 const omittedCheckpoints=new Set(Object.keys(excluded).filter(key=>excluded[key]&&/^durability:\d+:.+@/.test(key))
  .map(key=>key.replace(/^durability:\d+:/,'durability:')));
 const phaseMode=Boolean(snapshot.config?.durabilityPhaseVersion),phaseCount=window.BAMCO_DURABILITY_PLANNER.phaseCount(snapshot.config);
 const config={vclass:'M1',body:'Sedan',power:'ICE',gear:'Automatic',driveType:'FWD',...snapshot.config};
 const staticTests=snapshot.missions?.['supplementary:general']?.customTests||[];
 const testMap=new Map([...DB.tests,...staticTests].map(t=>[t.id,t]));
 const plan={drive:config.driveDays||DB.driveDays,durability:snapshot.durabilitySchedule||[]};
 const driveDays=new Set(plan.drive.map(p=>p.day));
 const units=new Map(),entries=[],observations=[],routes=activeRoutes(snapshot),expected=new Set();
 const comprehensive=filter.mode==='comprehensive';
 const included=tab=>!filter.mode||filter.mode==='all'||filter.mode===tab;
 function ensure(tab,test){const key=tab+':'+test.id;if(!units.has(key))units.set(key,{key,tab,test,categoryId:categoryId(test),entries:[],expected:new Set(),avg:null});return units.get(key)}
 function expect(unit,key,recorded=false){
  if(excluded[key]||(!recorded&&omittedCheckpoints.has(key)))return;
  unit.expected.add(key);expected.add(key);
 }
 for(const test of [...DB.tests,...staticTests.map(t=>({...t,scope:['supplementary']}))])if((filter.archived||test.active!==false)&&applicable(test,config))for(const tab of comprehensive?['comprehensive']:staticTests.some(t=>t.id===test.id)?['supplementary']:window.BAMCO_ASSESSMENT_RULES?.scopeFor(test)||test.scope||[])if(included(tab)){
  const unit=ensure(tab,test);
  if(tab==='drive')for(const day of test.days||[])if(driveDays.has(day))expect(unit,'drive:'+day+':'+test.id);
  if(tab==='supplementary'||tab==='comprehensive')expect(unit,tab+':general:'+test.id);
  if(tab==='durability'&&phaseMode)for(let phase=1;phase<=phaseCount;phase++)expect(unit,'durability:phase-'+phase+':'+test.id);
  if(tab==='durability'&&!phaseMode)for(const route of routes)if(test.routeIds?.includes(route)||(!test.routeIds?.length&&test.stationary))for(let quarter=1;quarter<=4;quarter++)expect(unit,'durability:'+test.id+'@'+route+'-'+quarter);
 }
 function add(tab,day,id,record,test,custom=false){
  if(!included(tab)||!test||!record||excluded[tab+':'+day+':'+id])return;
  const phase=tab==='durability'&&/^phase-[1-9][0-9]*$/.test(day)?Number(day.slice(6)):null;
  const match=id.match(/@([a-z]+)-([1-4])$/),routeId=match?.[1]||routeKind(plan[tab]?.find(p=>p.day===Number(day))),quarter=match?Number(match[2]):null;
  const key=tab==='durability'&&match?'durability:'+test.id+'@'+match[1]+'-'+match[2]:tab+':'+day+':'+id;
  const rated=valid(record.score);if(!rated&&!record.note&&!record.photo)return;
  const unit=ensure(tab,test);if(rated&&!expected.has(key)&&!(phaseMode&&tab==='durability'&&!phase))expect(unit,key,true);
  const daily=snapshot.missions?.[tab+':'+day]||{},mileage=snapshot.mileage?.[tab]||{};
  const distance=Object.hasOwn(mileage,day)?num(mileage[day]):null;
  const cumulative=distance===null?null:Object.entries(mileage).filter(([d,v])=>Number(d)<=Number(day)&&Number.isFinite(num(v))).reduce((sum,[,v])=>sum+num(v),0);
  const entry={key,recordKey:tab+':'+day+':'+id,unitKey:unit.key,tab,day:day==='general'||phase?null:Number(day),phase,legacy:phaseMode&&tab==='durability'&&!phase,id,baseId:test.id,sourceId:test.sourceId||test.id,test,score:rated?num(record.score):null,note:record.note||'',photo:record.photo||'',routeId,quarter,distance,cumulative,date:daily.date||daily.dailyInfo?.date||'',updatedAt:record.updatedAt||daily.updatedAt||'',custom};
  observations.push(entry);if(rated){entries.push(entry);unit.entries.push(entry)}
 }
 for(const [key,record] of Object.entries(snapshot.records||{})){const [tab,day,...parts]=key.split(':'),id=parts.join(':');if(!modes.includes(tab)&&!(comprehensive&&tab==='comprehensive'))continue;add(tab,day,id,record,testMap.get(id.split('@')[0]));}
 for(const [key,mission] of Object.entries(snapshot.missions||{})){const [tab,day]=key.split(':');if(!['drive','durability'].includes(tab)||!included(tab))continue;for(const test of mission.customTests||[]){const unit=ensure(tab,test);expect(unit,tab+':'+day+':'+test.id);add(tab,day,test.id,test,test,true)}}
 let allUnits=[...units.values()].filter(u=>u.expected.size||u.entries.length);
 if(filter.category)allUnits=allUnits.filter(u=>u.categoryId===filter.category);
 const selectedKeys=new Set(allUnits.map(u=>u.key)),selectedEntries=entries.filter(e=>selectedKeys.has(e.unitKey));
 for(const unit of allUnits){
  unit.avg=mean(questionValues(unit.entries));
  unit.answered=new Set(unit.entries.filter(e=>unit.expected.has(e.key)).map(e=>e.key)).size;
  unit.total=unit.expected.size;
  unit.entries.sort((a,b)=>(a.phase??a.day??0)-(b.phase??b.day??0)||(a.quarter??0)-(b.quarter??0));
 }
 const settings=snapshot.missions?.['results:general']||{},defaults=mainWeightDefaults();
 const weights=window.BAMCO_WEIGHTING_POLICY?.active?(defaults||{}):(settings.weights||{});
 const rows=criteria.map(c=>{const group=allUnits.filter(u=>u.categoryId===c.id),rated=group.filter(u=>u.avg!==null),raw=Object.hasOwn(weights,c.id)?num(weights[c.id]):1;const score=criterionAverage(rated,c.id);return {...c,units:group,avg:score.avg,weightFallback:score.fallback,rated: rated.length,tests:group.length,answered:group.reduce((s,u)=>s+u.answered,0),total:group.reduce((s,u)=>s+u.total,0),rawWeight:Number.isFinite(raw)&&raw>=0?raw:0}}).filter(r=>r.tests>0);
 const totalWeight=rows.reduce((s,r)=>s+r.rawWeight,0),maxWeight=Math.max(0,...rows.map(r=>r.rawWeight));
 for(const row of rows){row.weight=totalWeight?row.rawWeight/totalWeight:0;row.contribution=row.avg===null?null:row.avg*10*row.weight;row.visual=row.avg===null?null:maxWeight?row.avg*10*row.rawWeight/maxWeight:0;row.completion=row.total?row.answered/row.total:0;}
 const rated=rows.filter(r=>r.avg!==null&&r.weight>0),ratedWeight=rated.reduce((s,r)=>s+r.weight,0),final=ratedWeight?rated.reduce((s,r)=>s+r.contribution,0)/ratedWeight:null;
 // A provisional result redistributes unscored criteria. Its displayed
 // contributions must sum to the same score, while policy weights stay visible.
 if(ratedWeight)for(const r of rated)r.contribution/=ratedWeight;
 const total=rows.reduce((s,r)=>s+r.total,0),answered=rows.reduce((s,r)=>s+r.answered,0),completion=total?answered/total:0;
 const histogram=Array(10).fill(0);for(const entry of selectedEntries)if(rows.find(r=>r.id===categoryId(entry.test))?.weight>0)histogram[Math.round(entry.score)-1]++;
 return {snapshot,filter,settings,observations:observations.filter(e=>!filter.category||categoryId(e.test)===filter.category),hasMainDefaults:!!defaults,weighting:window.BAMCO_WEIGHTING_POLICY?.active||null,rows,units:allUnits,entries:selectedEntries,total,answered,completion,final,histogram,pointBands:pointBands(selectedEntries,rows),provisional:completion<1,decision:decision(final)};
}
// Use exactly the same scored occurrences and active weights as the histogram.
function qualityEntries(model,grade){
 if(!Number.isInteger(grade)||grade<1||grade>10)return [];
 const active=new Set(model.rows.filter(row=>row.weight>0).map(row=>row.id));
 return model.entries.filter(e=>active.has(categoryId(e.test))&&Math.round(e.score)===grade);
}
function pointBands(entries,rows){const result={strength:[],review:[],weakness:[]};for(const e of entries){if(!(rows.find(r=>r.id===categoryId(e.test))?.weight>0))continue;const band=window.BAMCO_REVIEW_CONTRACT.band(e.score);if(band)result[band].push(e);}result.strength.sort((a,b)=>b.score-a.score);result.review.sort((a,b)=>a.score-b.score);result.weakness.sort((a,b)=>a.score-b.score);return result;}
const grades=[
 ['rangeApproval','approval','A'],['rangePass','pass','B'],['rangeConditional','conditional','C'],
 ['rangeRevise','revise','D'],['rangeReject','reject','E']
];
function decision(score){
 if(!Number.isFinite(score))return 'unrated';
 // Remove floating-point noise at the boundaries without rounding to the displayed precision.
 const value=Number(score.toFixed(10));
 return value>=90?'approval':value>=80?'pass':value>=70?'conditional':value>60?'revise':'reject';
}
function trends(model,unitKey,route='all'){
 const unit=model.units.find(u=>u.key===unitKey);if(!unit)return {entries:[],days:[],first:null,last:null,delta:null};
 const entries=unit.entries.filter(e=>route==='all'||e.routeId===route),groups=new Map();
 for(const entry of entries){const day=entry.phase?'phase-'+entry.phase:entry.day??'general';if(!groups.has(day))groups.set(day,[]);groups.get(day).push(entry)}
 const days=[...groups].map(([day,items])=>({day:day==='general'?null:String(day).startsWith('phase-')?Number(day.slice(6)):Number(day),phase:String(day).startsWith('phase-'),avg:mean(items.map(e=>e.score)),count:items.length,min:Math.min(...items.map(e=>e.score)),max:Math.max(...items.map(e=>e.score))})).sort((a,b)=>(a.day??0)-(b.day??0));
 const first=days[0]?.avg??null,last=days.at(-1)?.avg??null;return {unit,entries,days,first,last,delta:days.length>1?last-first:null};
}
// The summary assigns each subcriterion once. Observations and their
// individual bands stay intact for the detailed records and technical review.
function pointSummary(model){
 const groups={strength:[],review:[],weakness:[]};
 for(const row of model.rows){
  if(!(row.weight>0))continue;
  const bySub=new Map();
  for(const q of questionMeans(row.units.filter(unit=>unit.avg!==null))){
   const sub=canonical(q.sub);
   if(!sub)continue;
   if(!bySub.has(sub))bySub.set(sub,[]);
   bySub.get(sub).push(q.value);
  }
  const buckets={strength:[],review:[],weakness:[]};
  for(const [sub,values] of bySub){
   const band=window.BAMCO_REVIEW_CONTRACT.band(mean(values));
   if(band)buckets[band].push(sub);
  }
  for(const [key,subs] of Object.entries(buckets)){
   if(subs.length)groups[key].push({id:row.id,name:row.name,subs});
  }
 }
 return groups;
}
function pointDetails(model,criterionId,subs){
 const names=new Set(subs.map(canonical));
 const row=model.rows.find(r=>r.id===criterionId);
 const questions=questionMeans((row?.units||[]).filter(u=>u.avg!==null)).filter(q=>names.has(canonical(q.sub)));
 return {average:mean(questions.map(q=>q.value)),observations:model.observations.filter(e=>categoryId(e.test)===criterionId&&names.has(canonical(e.test.sub)))};
}
function routeIds(day){
 const ids=[...new Set((day?.legs?.length?day.legs:[day]).map(routeKind))];
 return ids.length>1?['mixed',...ids]:ids;
}
function fuelSegments(legs,actual,allocation){
 const phases=legs.map(leg=>{
  const kind=routeKind(leg);
  if(!leg.routeId&&/غیر[\s‌]*شهری/.test(canonical(leg.type||leg.route)))return 'nonUrban';
  return kind==='urban'?'urban':['rural','hot','mountain','offroad','nonUrban'].includes(kind)?'nonUrban':'unassigned';
 });
 if(allocation)return phases.map((phase,i)=>({phase,km:num(allocation[i].km)}));
 // Multiple roads can belong to one phase even without individual distances.
 return [{phase:new Set(phases).size===1?phases[0]:'unassigned',km:actual}];
}
function intervalPhase(days,from,to){
 // Locate both fill-ups on the recorded itinerary, including partial first
 // and last days. Never substitute planned distances for missing mileage.
 const eps=.01,span=to-from,segments=[];
 let distance=0,offset=null;
 for(const d of days){
  if(d.actual===null)return 'unassigned';
  const start=num(d.m.startKm),end=num(d.m.endKm);
  for(const anchor of [start,end-d.actual]){
   if(!Number.isFinite(anchor))continue;
   const next=from-anchor+distance;
   if(offset!==null&&Math.abs(next-offset)>eps)return 'unassigned';
   offset=next;
  }
  let position=distance;
  for(const s of d.fuelSegments){
   if(s.km>0)segments.push({phase:s.phase,start:position,end:position+s.km});
   position+=s.km;
  }
  distance+=d.actual;
 }
 // Older forms sometimes have only daily totals. Use them only when every
 // feasible position of the fill-ups yields the same phase.
 let lo=Math.max(0,distance-days.at(-1).actual-span),hi=Math.min(days[0].actual,distance-span);
 if(offset!==null){lo=Math.max(lo,offset);hi=Math.min(hi,offset)}
 if(lo>hi+eps)return 'unassigned';
 const phases=new Set(segments.filter(s=>s.end>lo+1e-7&&s.start<hi+span-1e-7).map(s=>s.phase));
 if(phases.size===1)return [...phases][0];
 return phases.size>1&&!phases.has('unassigned')&&hi-lo<=eps?'mixed':'unassigned';
}
function fuelSummary(journeys){
 const bucket=()=>({actual:0,km:0,used:0,rate:null});
 const phases={urban:bucket(),nonUrban:bucket(),mixed:bucket(),unassigned:bucket()};
 const tank={...bucket(),liters:0,fills:0,phases};
 for(const {days,fuel} of journeys){
  for(const d of days)if(d.actual!==null){
   tank.actual+=d.actual;
   for(const s of d.fuelSegments)phases[s.phase].actual+=s.km;
  }
  for(const f of fuel){
   tank.fills++;
   if(Number.isFinite(f.liters)&&f.liters>0)tank.liters+=f.liters;
   if(f.span)for(const b of [tank,phases[f.phase]]){b.km+=f.span;b.used+=f.liters}
  }
 }
 for(const b of [tank,...Object.values(phases)])if(b.km)b.rate=100*b.used/b.km;
 return tank;
}
function journey(snapshot,tab,plan=[]){
 const mileage=snapshot.mileage?.[tab]||{},missions=snapshot.missions||{};
 const prefix=tab==='comprehensive'?'comprehensive:day-':tab+':';
 const dailyKeys=Object.keys(missions).filter(k=>k.startsWith(prefix)).map(k=>Number(k.slice(prefix.length)));
 const dates=[...new Set([...plan.map(p=>Number(p.day)),...Object.keys(mileage).map(Number),...dailyKeys])].filter(d=>Number.isInteger(d)&&d>0).sort((a,b)=>a-b);
 const routes=new Map(),types=new Map(),days=[],fuel=[],sum={km:0,actual:0,count:0,unassigned:0};
 function add(map,key,kind,label,day,km,actual,unknown=false){
  if(!map.has(key))map.set(key,{kind,label,days:new Set(),km:0,actual:0,recorded:0,unknown:false});
  const r=map.get(key);if(day)r.days.add(day);r.km+=km;
  if(actual!==null){r.actual+=actual;r.recorded++}
  if(unknown)r.unknown=true;
 }
 function tally(leg,day,km,actual,uncertain=false){
  const kind=routeKind(leg),label=leg.route||leg.name||[leg.origin,leg.destination].filter(Boolean).join(' — ')||leg.type||'—';
  add(routes,kind+'|'+canonical(label),kind,label,day,km,actual,uncertain);
  add(types,kind,kind,'',day,km,actual,uncertain);
  sum.km+=km;
 }
 if(tab==='comprehensive')for(const g of missions['comprehensive:routing']?.groups||[])
  for(const trip of g.itineraries||[])for(const leg of trip.legs||[])if(leg)tally({...leg,route:[leg.origin,leg.destination].join(' — ')},null,num(leg.km)||0,null);
 let prior=null;
 for(const day of dates){
  const raw=missions[prefix+day]||{},m={...raw.dailyInfo,...raw};
  const p=plan.find(p=>Number(p.day)===day)||{origin:m.origin,destination:m.destination,routeId:m.roadType,km:0};
  const legs=p.legs?.length?p.legs:[p],km=legs.reduce((s,l)=>s+(num(l.km)||0),0);
  const a=[num(mileage[day]),num(m.distanceKm),num(m.endKm)-num(m.startKm)].find(v=>Number.isFinite(v)&&v>=0)??null;
  const manual=m.legMileage||[];
  const valid=manual.length===legs.length&&legs.every((leg,i)=>manual[i]?.key===(leg.roadId||leg.route||'')&&num(manual[i].km)>=0)&&a!==null&&Math.abs(manual.reduce((s,x)=>s+num(x.km),0)-a)<.01;
  const split=legs.length>1&&a!==null&&!valid;
  if(a!==null){sum.actual+=a;sum.count++;if(split)sum.unassigned+=a}
  for(const [i,l] of legs.entries())tally(l,day,num(l.km)||0,split?null:valid?num(manual[i].km):a,split);
  const d={tab,day,km,actual:a,split,m,legs,kinds:routeIds(p),fuelSegments:fuelSegments(legs,a,valid?manual:null),label:legs.map(l=>l.route||[l.origin,l.destination].filter(Boolean).join(' — ')||l.type||'—').join(' / ')};
  days.push(d);
  const liters=num(m.fuelLiters??m.liters),odo=num(m.fuelOdometer);
  if(!(m.refueled||m.fuelType||m.fuel||m.fuelStation||m.station||liters>0||Number.isFinite(odo)&&odo>=0))continue;
  const span=prior&&Number.isFinite(odo)&&odo>prior.odo&&Number.isFinite(liters)&&liters>0?odo-prior.odo:null;
  const phase=span?intervalPhase(days.slice(prior.index),prior.odo,odo):null;
  fuel.push({...d,liters,odo,span,phase,rate:span?100*liters/span:null});
  prior=Number.isFinite(odo)&&odo>=0?{odo,index:days.length-1}:null;
 }
 const tank=fuelSummary([{days,fuel}]);
 return {tab,days,fuel,tank,sum,routes:[...routes.values()],types:[...types.values()]};
}

function validateWeights(rows){
 const weights={},issues=[],seen=new Set();
 for(const row of rows){const id=String(row.id||'').trim(),weight=num(row.weight);if(!criteria.some(c=>c.id===id)){issues.push('unknown');continue}if(seen.has(id))issues.push('duplicate');seen.add(id);if(!Number.isFinite(weight)||weight<0)issues.push('invalid');weights[id]=weight;}
 if(criteria.some(c=>!seen.has(c.id)))issues.push('missing');if(!Object.values(weights).some(w=>w>0))issues.push('zero');
 return {valid:issues.length===0,weights,issues:[...new Set(issues)]};
}
function parseWeightRows(data,aliases={}){
 const norm=value=>canonical(value).replace(/[\u200c\u200f]/g,' ').replace(/\([^)]*\)/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
 const names=new Map();for(const c of criteria)for(const label of [c.id,c.name,...(aliases[c.id]||[])])names.set(norm(label),c.id);
 const rows=[];
 for(const values of data){let found=false;for(let i=0;i<values.length;i++){const id=names.get(norm(values[i]));if(!id)continue;const candidates=values.slice(i+1).filter(x=>x!==null&&x!==undefined&&String(x).trim()!=='');const weight=candidates.find(x=>Number.isFinite(num(x)));rows.push({id,weight:weight??NaN});found=true;break}if(!found&&values.some(x=>/^C\d+$/i.test(String(x).trim())))rows.push({id:String(values.find(x=>/^C\d+$/i.test(String(x).trim()))),weight:NaN});}
 return validateWeights(rows);
}
window.BAMCO_REPORT={build,journey,fuelSummary,pointSummary,pointDetails,qualityEntries,routeIds,trends,criteria,mainWeightDefaults,categoryId,decision,grades,routeKind,validateWeights,parseWeightRows,num,mean,valid};
})();
