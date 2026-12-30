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
const frozenDriveDays=snapshot=>window.BAMCO_DRIVE_QUESTIONS?.enabled(snapshot.config)?snapshot.config.driveDays:
 Array.isArray(snapshot.assessmentFreeze?.driveDays)?snapshot.assessmentFreeze.driveDays:null;
function activeRoutes(snapshot,config){try{return window.BAMCO_DURABILITY_PLANNER.calculate({target:num(config.durKm)||5000,twoDiff:config.twoDiff,caps:config.routeCaps,shares:config.routeShares}).rows.filter(r=>r.km>0).map(r=>r.id)}catch{return [...new Set((snapshot.durabilitySchedule||[]).map(routeKind))].filter(x=>x!=='unknown')}}
// Shared policy takes precedence over legacy imports. Match by criterion title
// because dashboard and workbook IDs use different formats.
function mainWeightDefaults(targets=criteria,policy=window.BAMCO_WEIGHTING_POLICY?.active){
 const catalog=window.BAMCO_WEIGHTING_CATALOG;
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
function effectiveEntries(entries){
 const current=entries.filter(e=>!e.legacy);
 return current.length?current:entries;
}
const questionValues=entries=>effectiveEntries(entries).map(e=>e.score);
function questionMeans(rated){
 const questions=new Map();
 for(const unit of rated){
  const key=unit.test.id;
  if(!questions.has(key))questions.set(key,{sub:unit.test.sub,values:[]});
  questions.get(key).values.push(...questionValues(unit.entries));
 }
 return Array.from(questions,([key,q])=>({key,sub:q.sub,value:mean(q.values)}));
}
const criterionMeans=rated=>questionMeans(rated).map(q=>({sub:q.sub||q.key,value:q.value}));
function criterionAverage(rated,id,policy){
 const means=criterionMeans(rated);
 return window.BAMCO_WEIGHTING_POLICY?.score(means,Number(id.slice(1)),policy)||{avg:mean(means.map(q=>q.value)),fallback:false};
}
function radarSubcriteria(model,criterionId){
 const row=model.rows.find(r=>r.id===criterionId);
 if(!row)return [];
 const rated=row.units.filter(unit=>unit.avg!==null),group=Number(criterionId.slice(1));
 const {groups}=window.BAMCO_WEIGHTING_POLICY.subcriterionGroups(criterionMeans(rated),group,model.weighting);
 const items=groups.filter(g=>Number.isFinite(g.weight)&&g.weight>0);
 const total=items.reduce((sum,g)=>sum+g.weight,0),max=Math.max(0,...items.map(g=>g.weight));
 // Keep the overview's 0–100 scale, relative to the strongest weight within this criterion.
 const order=g=>g.index<0?Number.MAX_SAFE_INTEGER:g.index;
 return items.sort((a,b)=>order(a)-order(b)).map(g=>{
  const avg=g.sum/g.count,labels=window.BAMCO_WEIGHTING_CATALOG?.[group-1]?.items[g.index];
  const name=labels?.[0]||rated.find(u=>!u.test.sub&&u.test.id===g.name)?.test.name||g.name;
  return {name,labels,avg,weight:g.weight/total,visual:avg*10*(g.weight/max)};
 });
}
function build(snapshot={},filter={}){
 const rules=window.BAMCO_ASSESSMENT_RULES,context=rules?.context?.(snapshot);
 const frozen=Boolean(context?.frozen),legacyArchive=filter.archived&&!frozen;
 const tests=legacyArchive?DB.tests.filter(t=>t.alignmentOnly===undefined):context?.tests??DB.tests.filter(t=>!t.alignmentOnly);
 const policy=frozen?context.policy??null:context?.policy??window.BAMCO_WEIGHTING_POLICY?.active??null;
 const excluded=snapshot.missions?.['excluded:general']||{};
 // Legacy mileage checkpoints are planned by route and quarter, but recorded against a day.
 const omittedCheckpoints=new Set(Object.keys(excluded).filter(key=>excluded[key]&&/^durability:\d+:.+@/.test(key))
  .map(key=>key.replace(/^durability:\d+:/,'durability:')));
 const phaseMode=Boolean(snapshot.config?.durabilityPhaseVersion),phaseCount=window.BAMCO_DURABILITY_PLANNER.phaseCount(snapshot.config);
 const config={vclass:'M1',body:'Sedan',power:'ICE',gear:'Automatic',driveType:'FWD',...snapshot.config};
 // Comparison snapshots have not gone through the case editor's normalization.
 if(!snapshot.config?.driveType&&config.twoDiff==='yes')config.driveType='4WD';
 if(!legacyArchive||config.twoDiff===undefined)config.twoDiff=['AWD','4WD'].includes(config.driveType)?'yes':'no';
 const staticTests=snapshot.missions?.['supplementary:general']?.customTests||[];
 const testMap=new Map([...tests,...staticTests].map(t=>[t.id,t]));
 const plan={drive:frozenDriveDays(snapshot)??config.driveDays??DB.driveDays,durability:snapshot.durabilitySchedule||[]};
 const driveDays=new Set(plan.drive.map(p=>p.day)),durabilityDays=new Set(plan.durability.map(p=>p.day));
 const dailyJourneys=new Map();
 const dailyJourney=tab=>{if(!dailyJourneys.has(tab))dailyJourneys.set(tab,journey(snapshot,tab,plan[tab]||[]));return dailyJourneys.get(tab)};
 const units=new Map(),entries=[],observations=[],routes=activeRoutes(snapshot,config),expected=new Set();
 const comprehensive=filter.mode==='comprehensive';
 const included=tab=>!filter.mode||filter.mode==='all'||filter.mode===tab;
 function ensure(tab,test){const key=tab+':'+test.id;if(!units.has(key))units.set(key,{key,tab,test,categoryId:categoryId(test),entries:[],expected:new Set(),avg:null});return units.get(key)}
 function expect(unit,key,recorded=false){
  if(excluded[key]||(!recorded&&omittedCheckpoints.has(key)))return;
  unit.expected.add(key);expected.add(key);
 }
 function placements(test){
  if(!legacyArchive&&test.active===false)return [];
  const allowed=!legacyArchive&&rules?.applicable?rules.applicable(test,config,snapshot):applicable(test,config);
  if(!allowed)return [];
  if(comprehensive)return test.alignmentOnly?[]:['comprehensive'];
  if(staticTests.includes(test))return ['supplementary'];
  return (!frozen&&rules?.scopeFor?.(test))||test.scope||[];
 }
 const driveAllocation=included('drive')&&window.BAMCO_DRIVE_QUESTIONS?.enabled(config)
  ?window.BAMCO_DRIVE_QUESTIONS.allocate([...testMap.values()].filter(t=>placements(t).includes('drive')),config,snapshot.missions,snapshot.records)
  :null;
 // Resolve filters by scheduled occurrence, including unanswered questions. Bare
 // IDs can be either workshop tests or approved case-specific assignments.
 const driveSlots=new Map();
 const mixedDays=new Set(driveAllocation?plan.drive.filter(d=>routeIds(d).includes('mixed')).map(d=>d.day):[]);
 for(const test of testMap.values())for(const tab of placements(test))if(included(tab)){
  const unit=ensure(tab,test);
  if(tab==='drive'){
   if(driveAllocation){
    for(const row of driveAllocation.byTest.get(test.id)||[]){
     const key='drive:'+row.day+':'+row.id,group=row.driveGroup;
     expect(unit,key);
     if(!expected.has(key))continue;
     const kinds=group.split('+');
     // Mixed means road questions on a mixed day. Distinct road filters
     // still match only the actual roads assigned to this occurrence.
     if(mixedDays.has(row.day)&&group!=='static'&&group!=='alignment')kinds.push('mixed');
     driveSlots.set(key,{day:row.day,group,kinds});
    }
   }else for(const day of test.days||[])if(driveDays.has(day))expect(unit,'drive:'+day+':'+test.id);
  }
  if(tab==='supplementary'||tab==='comprehensive')expect(unit,tab+':general:'+test.id);
  if(tab==='durability'&&phaseMode)for(let phase=1;phase<=phaseCount;phase++)expect(unit,'durability:phase-'+phase+':'+test.id);
  if(tab==='durability'&&!phaseMode)for(const route of routes)if(test.routeIds?.includes(route)||(!test.routeIds?.length&&test.stationary))for(let quarter=1;quarter<=4;quarter++)expect(unit,'durability:'+test.id+'@'+route+'-'+quarter);
 }
 // Older mileage records can have plain IDs or route checkpoints on a
 // numbered day, even after a case switches to phase-based scoring. A
 // legacy record still has to belong to an eligible durability question.
 function validDailyDurability(test,day,id,match){
  if(!/^[1-9]\d*$/.test(day)||!units.has('durability:'+test.id))return false;
  if(durabilityDays.size&&!durabilityDays.has(Number(day)))return false;
  if(!match)return id===test.id;
  if(id!==test.id+match[0])return false;
  const assigned=snapshot.checkpointAssignments?.[day];
  if(!phaseMode&&Array.isArray(assigned)&&!assigned.some(c=>c.routeId===match[1]&&c.quarter===Number(match[2])))return false;
  return test.routeIds?.length?test.routeIds.includes(match[1]):test.stationary;
 }
 function add(tab,day,id,record,test,custom=false){
  if(!included(tab)||!test||!record||excluded[tab+':'+day+':'+id])return;
  const phase=tab==='durability'&&/^phase-[1-9][0-9]*$/.test(day)?Number(day.slice(6)):null;
  const slot=driveSlots.get(tab+':'+day+':'+id);
  const match=id.match(/@([a-z]+)-([1-4])$/),routeId=slot?.group||match?.[1]||routeKind(plan[tab]?.find(p=>p.day===Number(day))),quarter=match?Number(match[2]):null;
  const key=tab==='durability'&&match?'durability:'+test.id+'@'+match[1]+'-'+match[2]:tab+':'+day+':'+id;
  // An old answer or attachment must never create a new scheduled slot.
  // Closed snapshots use their own bank; pre-snapshot archives retain
  // the original reporting rules.
  if(!legacyArchive&&!custom){
   if(tab==='durability'&&!phase){
    if(!validDailyDurability(test,day,id,match))return;
   }else if(!expected.has(key)||(phase&&match))return;
  }
  const rated=valid(record.score);if(!rated&&!record.note&&!record.photo)return;
  const unit=ensure(tab,test);if(rated&&!expected.has(key)&&!(phaseMode&&tab==='durability'&&!phase))expect(unit,key,true);
  const days=dailyJourney(tab).days,recordedDay=days.find(d=>d.day===Number(day));
  const daily=recordedDay?.m||dailyInfo(snapshot.missions?.[tab+':'+day]),distance=recordedDay?.actual??null;
  const cumulative=distance===null?null:days.filter(d=>d.day<=Number(day)&&d.actual!==null).reduce((sum,d)=>sum+d.actual,0);
  const entry={key,recordKey:tab+':'+day+':'+id,unitKey:unit.key,tab,day:day==='general'||phase?null:Number(day),phase,legacy:phaseMode&&tab==='durability'&&!phase,id,baseId:test.id,sourceId:test.sourceId||test.id,test,score:rated?num(record.score):null,note:record.note||'',photo:record.photo||'',routeId,quarter,distance,cumulative,date:daily.date||'',updatedAt:record.updatedAt||daily.updatedAt||'',custom};
  // Only the assigned road(s) receive this answer on a mixed driving day.
  if(slot&&routeId!=='static'&&routeId!=='alignment')entry.assignedRoads=routeId.split('+');
  if(recordedDay?.simulated.distanceKm)entry.simulatedDistance=true;
  if(cumulative!==null&&days.some(d=>d.day<=Number(day)&&d.simulated.distanceKm))entry.simulatedCumulative=true;
  observations.push(entry);if(rated){entries.push(entry);unit.entries.push(entry)}
 }
 for(const [key,record] of Object.entries(snapshot.records||{})){const [tab,day,...parts]=key.split(':'),id=parts.join(':');if(!modes.includes(tab)&&!(comprehensive&&tab==='comprehensive'))continue;add(tab,day,id,record,testMap.get(id.split('@')[0]));}
 for(const [key,mission] of Object.entries(snapshot.missions||{})){
  const [tab,day]=key.split(':');
  if(!['drive','durability'].includes(tab)||!included(tab))continue;
  if(!legacyArchive){
   if(!/^[1-9]\d*$/.test(day))continue;
   if(tab==='drive'&&!driveDays.has(Number(day)))continue;
   if(tab==='durability'&&durabilityDays.size&&!durabilityDays.has(Number(day)))continue;
  }
  for(const test of mission.customTests||[]){
   const unit=ensure(tab,test);
   expect(unit,tab+':'+day+':'+test.id);
   add(tab,day,test.id,test,test,true);
  }
 }
 let allUnits=[...units.values()].filter(u=>u.expected.size||u.entries.length);
 if(filter.category)allUnits=allUnits.filter(u=>u.categoryId===filter.category);
 const selectedKeys=new Set(allUnits.map(u=>u.key)),selectedEntries=entries.filter(e=>selectedKeys.has(e.unitKey));
 for(const unit of allUnits){
  unit.avg=mean(questionValues(unit.entries));
  unit.answered=new Set(unit.entries.filter(e=>unit.expected.has(e.key)).map(e=>e.key)).size;
  unit.total=unit.expected.size;
  unit.entries.sort((a,b)=>(a.phase??a.day??0)-(b.phase??b.day??0)||(a.quarter??0)-(b.quarter??0));
 }
 const settings=snapshot.missions?.['results:general']||{},defaults=mainWeightDefaults(criteria,policy);
 const weights=policy?(defaults||{}):(settings.weights||{});
 const rows=criteria.map(c=>{const group=allUnits.filter(u=>u.categoryId===c.id),rated=group.filter(u=>u.avg!==null),raw=Object.hasOwn(weights,c.id)?num(weights[c.id]):1;const score=criterionAverage(rated,c.id,policy);return {...c,units:group,avg:score.avg,weightFallback:score.fallback,rated: rated.length,tests:group.length,answered:group.reduce((s,u)=>s+u.answered,0),total:group.reduce((s,u)=>s+u.total,0),rawWeight:Number.isFinite(raw)&&raw>=0?raw:0}}).filter(r=>r.tests>0);
 const totalWeight=rows.reduce((s,r)=>s+r.rawWeight,0),maxWeight=Math.max(0,...rows.map(r=>r.rawWeight));
 for(const row of rows){row.weight=totalWeight?row.rawWeight/totalWeight:0;row.contribution=row.avg===null?null:row.avg*10*row.weight;row.visual=row.avg===null?null:maxWeight?row.avg*10*row.rawWeight/maxWeight:0;row.completion=row.total?row.answered/row.total:0;}
 const rated=rows.filter(r=>r.avg!==null&&r.weight>0),ratedWeight=rated.reduce((s,r)=>s+r.weight,0),final=ratedWeight?rated.reduce((s,r)=>s+r.contribution,0)/ratedWeight:null;
 // A provisional result redistributes unscored criteria. Its displayed
 // contributions must sum to the same score, while policy weights stay visible.
 if(ratedWeight)for(const r of rated)r.contribution/=ratedWeight;
 const total=rows.reduce((s,r)=>s+r.total,0),answered=rows.reduce((s,r)=>s+r.answered,0),completion=total?answered/total:0;
 // Derive both score charts and their drill-downs from the same eligible occurrences.
 const active=new Set(rows.filter(r=>r.weight>0).map(r=>r.id));
 const scoredEntries=selectedEntries.filter(e=>active.has(categoryId(e.test)));
 const histogram=Array(10).fill(0);
 for(const entry of scoredEntries)histogram[qualityGrade(entry.score)-1]++;
 return {snapshot,filter,settings,driveSlots,observations:observations.filter(e=>!filter.category||categoryId(e.test)===filter.category),hasMainDefaults:!!defaults,weighting:policy,rows,units:allUnits,entries:selectedEntries,scoredEntries,total,answered,completion,final,histogram,pointBands:pointBands(scoredEntries),provisional:completion<1,decision:decision(final)};
}
// Nearest grade within the recorded band. Imported decimals such as 3.9
// and 7.9 must not cross a threshold when drawn on a ten-bin chart.
function qualityGrade(score){
 const rounded=Math.round(score),band=window.BAMCO_REVIEW_CONTRACT.band;
 return band(rounded)===band(score)?rounded:Math.floor(score);
}
// Use exactly the same scored occurrences and active weights as the histogram.
function qualityEntries(model,grade){
 if(!Number.isInteger(grade)||grade<1||grade>10)return [];
 return model.scoredEntries.filter(e=>qualityGrade(e.score)===grade);
}
function pointBands(entries){
 const result={strength:[],review:[],weakness:[]};
 for(const e of entries){
  const band=window.BAMCO_REVIEW_CONTRACT.band(e.score);
  if(band)result[band].push(e);
 }
 result.strength.sort((a,b)=>b.score-a.score);
 result.review.sort((a,b)=>a.score-b.score);
 result.weakness.sort((a,b)=>a.score-b.score);
 return result;
}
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
 const entries=unit.entries.filter(e=>route==='all'||e.routeId===route||model.driveSlots?.get(e.key)?.kinds.includes(route)),groups=new Map();
 for(const entry of entries){const day=entry.phase?'phase-'+entry.phase:entry.day??'general';if(!groups.has(day))groups.set(day,[]);groups.get(day).push(entry)}
 const days=[...groups].map(([day,items])=>({day:day==='general'?null:String(day).startsWith('phase-')?Number(day.slice(6)):Number(day),phase:String(day).startsWith('phase-'),avg:mean(items.map(e=>e.score)),count:items.length,min:Math.min(...items.map(e=>e.score)),max:Math.max(...items.map(e=>e.score))})).sort((a,b)=>(a.day??0)-(b.day??0));
 const first=days[0]?.avg??null,last=days.at(-1)?.avg??null;return {unit,entries,days,first,last,delta:days.length>1?last-first:null};
}
// Scores count each observation once. Subcriteria count each named child once
// within its parent, with equal shares for questions regardless of repeat count.
function pointDistribution(model,basis='scores'){
 if(!['scores','subcriteria'].includes(basis))throw new RangeError('Unknown point distribution basis');
 const byScore=basis==='scores';
 const groups=Object.keys(model.pointBands).map(key=>({key,count:0,rows:[]}));
 const buckets=new Map(groups.map(g=>[g.key,new Map()]));
 function bucket(key,id,name){
  const byCriterion=buckets.get(key);
  if(!byCriterion.has(id))byCriterion.set(id,new Map());
  const subs=byCriterion.get(id);
  if(!subs.has(name))subs.set(name,{name,count:0,average:null,entries:[]});
  return subs.get(name);
 }
 if(byScore){
  for(const {key} of groups)for(const e of model.pointBands[key]){
   const item=bucket(key,categoryId(e.test),canonical(e.test.sub));
   item.entries.push(e);
   item.count++;
  }
 }else{
  for(const row of model.rows){
   if(!(row.weight>0))continue;
   const units=row.units.filter(u=>u.avg!==null),subs=new Map();
   for(const q of questionMeans(units)){
    const name=canonical(q.sub);
    if(!name)continue;
    if(!subs.has(name))subs.set(name,{values:[],entries:[]});
    subs.get(name).values.push(q.value);
   }
   for(const u of units)subs.get(canonical(u.test.sub))?.entries.push(...effectiveEntries(u.entries));
   for(const [name,{values,entries}] of subs){
    const average=mean(values),key=window.BAMCO_REVIEW_CONTRACT.band(average);
    if(key)Object.assign(bucket(key,row.id,name),{average,entries,count:1});
   }
  }
 }
 for(const group of groups)for(const {id,name} of model.rows){
  const subs=buckets.get(group.key).get(id);
  if(!subs)continue;
  const items=[...subs.values()];
  if(byScore){
   for(const item of items)item.average=mean(item.entries.map(e=>e.score));
   items.sort((a,b)=>b.count-a.count);
  }
  const count=items.reduce((sum,item)=>sum+item.count,0);
  group.rows.push({id,name,count,items});
  group.count+=count;
 }
 return {basis,groups,total:groups.reduce((sum,g)=>sum+g.count,0)};
}
function pointSummary(model){
 return Object.fromEntries(pointDistribution(model,'subcriteria').groups.map(({key,rows})=>
  [key,rows.map(({id,name,items})=>({id,name,subs:items.map(item=>item.name)}))]));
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
function reading(value){
 const v=num(String(value??'').trim());
 return Number.isFinite(v)&&v>=0?v:null;
}
function databaseOnlyReadings(policy){
 return policy?.driveEdits==='databaseOnly' && !!policy.caseId && policy.caseId===window.BAMCO_CASES?.current?.()?.id;
}
// Some cases confirm refuelling separately from the other daily fields.
function binaryFuelStatus(tab,policy){
 return tab==='drive' && policy?.driveFuelStatus==='binary' && !!policy.caseId && policy.caseId===window.BAMCO_CASES?.current?.()?.id;
}
function editedReadings(prior,values){
 const next={...prior.simulatedReadings};
 for(const key of ['startKm','endKm','fuelLiters','fuelOdometer']){
  const before=reading(key==='fuelLiters'?prior.fuelLiters??prior.liters:prior[key]);
  const after=reading(values[key]);
  if(after===null)delete next[key];
  else if(before!==after)next[key]=after;
  else if(reading(next[key])!==after)delete next[key];
 }
 return next;
}
// Compare the values actually being shown (including edits in a draft) to the
// marked readings. A replacement must not inherit the previous value's label.
function simulatedReadings(m={}){
 const source=m.simulatedReadings;
 const matches=(key,value=m[key])=>reading(source?.[key])!==null&&reading(source[key])===reading(value);
 const startKm=matches('startKm'),endKm=matches('endKm');
 const distanceKm=(startKm||endKm)&&reading(m.startKm)!==null&&reading(m.endKm)!==null&&reading(m.endKm)>=reading(m.startKm);
 return {startKm,endKm,distanceKm,fuelLiters:matches('fuelLiters',m.fuelLiters??m.liters)};
}
const simulationLabel=(language,mode)=>language==='en'?'Simulated':language==='zh'?'模拟':
 mode==='drive'||mode==='all'?'شبیه‌سازی':'نمایشی';
// Saved drafts are the latest daily values, independent of form completion.
// Never mutate stored missions or promote a draft to a completed form.
const fuelAliases=[['fuelType','fuel'],['fuelStation','station'],['fuelLiters','liters']];
function dailyInfo(raw={}){
 const current={...raw.dailyInfo,...raw,...raw.dailyFormDraft};
 // Resolve aliases within each version. A cleared field must also clear the
 // old spelling, while a field absent from a partial draft retains its value.
 for(const layer of [raw.dailyInfo,raw,raw.dailyFormDraft]){
  if(!layer)continue;
  for(const [key,alias] of fuelAliases){
   if(Object.hasOwn(layer,key))current[key]=current[alias]=layer[key];
   else if(Object.hasOwn(layer,alias))current[key]=current[alias]=layer[alias];
  }
 }
 return current;
}
function dailyFuel(m){
 const liters=num(m.fuelLiters),odo=reading(m.fuelOdometer);
 return {liters,odo,hasFill:Boolean(m.refueled||m.fuelType||m.fuelStation||liters>0||odo!==null)};
}
function dailyDistance(raw={},cached){
 const m=dailyInfo(raw),start=reading(m.startKm),end=reading(m.endKm);
 if(start!==null&&end!==null)return end>=start?end-start:null;
 // Explicitly missing readings must not revive an older cached distance.
 if(Object.hasOwn(m,'startKm')||Object.hasOwn(m,'endKm'))return null;
 if(Object.hasOwn(m,'distanceKm'))return reading(m.distanceKm);
 return reading(cached);
}
function fuelSummary(journeys){
 // Each assessment has its own day numbering. Never bridge two independent odometers.
 const ranges=[];
 let liters=0,fills=0,simulatedLiters=false;
 for(const {tab,days,fuel} of journeys){
  const recorded=days.filter(d=>d.actual!==null||d.m.dailyInfoSavedAt||d.start!==null||d.end!==null||d.hasFill);
  if(!recorded.length)continue;
  // Days are ordered numerically. A case may start several days into the plan.
  const first=recorded.find(d=>d.start!==null)??recorded[0];
  const last=recorded.at(-1),start=first.start,end=last.end;
  const distance=start!==null&&end!==null&&end>=start?end-start:null;
  ranges.push({tab,first:first.day,last:last.day,start,end,distance,simulatedStart:first.simulated?.startKm,simulatedEnd:last.simulated?.endKm});
  fills+=fuel.length;
  for(const f of fuel)if(Number.isFinite(f.liters)&&f.liters>0){
   liters+=f.liters;
   if(f.simulated)simulatedLiters=true;
  }
 }
 const actual=ranges.length&&ranges.every(r=>r.distance!==null)?ranges.reduce((s,r)=>s+r.distance,0):null;
 const rate=actual>0&&liters>0?100*liters/actual:null;
 const simulatedDistance=actual!==null&&ranges.some(r=>r.simulatedStart||r.simulatedEnd);
 return {actual,fills,liters,rate,ranges,simulatedDistance,simulatedLiters};
}
function journey(snapshot,tab,plan=[]){
 if(tab==='drive')plan=frozenDriveDays(snapshot)??plan;
 const mileage=snapshot.mileage?.[tab]||{},missions=snapshot.missions||{};
 const prefix=tab==='comprehensive'?'comprehensive:day-':tab+':';
 const dailyKeys=Object.keys(missions).filter(k=>k.startsWith(prefix)).map(k=>Number(k.slice(prefix.length)));
 const dates=[...new Set([...plan.map(p=>Number(p.day)),...Object.keys(mileage).map(Number),...dailyKeys])].filter(d=>Number.isInteger(d)&&d>0).sort((a,b)=>a-b);
 const routes=new Map(),types=new Map(),days=[],fuel=[],sum={km:0,actual:0,count:0,unassigned:0};
 function add(map,key,kind,label,day,km,actual,unknown=false,simulated=false){
  if(!map.has(key))map.set(key,{kind,label,days:new Set(),km:0,actual:0,recorded:0,unknown:false});
  const r=map.get(key);if(day)r.days.add(day);r.km+=km;
  if(actual!==null){r.actual+=actual;r.recorded++;if(simulated)r.simulated=true}
  if(unknown)r.unknown=true;
 }
 function tally(leg,day,km,actual,uncertain=false,simulated=false){
  const kind=routeKind(leg),label=leg.route||leg.name||[leg.origin,leg.destination].filter(Boolean).join(' — ')||leg.type||'—';
  add(routes,kind+'|'+canonical(label),kind,label,day,km,actual,uncertain,simulated);
  add(types,kind,kind,'',day,km,actual,uncertain,simulated);
  sum.km+=km;
 }
 if(tab==='comprehensive')for(const g of missions['comprehensive:routing']?.groups||[])
  for(const trip of g.itineraries||[])for(const leg of trip.legs||[])if(leg)tally({...leg,route:[leg.origin,leg.destination].join(' — ')},null,num(leg.km)||0,null);
 for(const day of dates){
  const raw=missions[prefix+day]||{},m=dailyInfo(raw);
  const p=plan.find(p=>Number(p.day)===day)||{origin:m.origin,destination:m.destination,routeId:m.roadType,km:0};
  const legs=p.legs?.length?p.legs:[p],km=legs.reduce((s,l)=>s+(num(l.km)||0),0);
  const a=dailyDistance(raw,mileage[day]),simulated=simulatedReadings(m);
  const manual=m.legMileage||[];
  const valid=manual.length===legs.length&&legs.every((leg,i)=>manual[i]?.key===(leg.roadId||leg.route||'')&&num(manual[i].km)>=0)&&a!==null&&Math.abs(manual.reduce((s,x)=>s+num(x.km),0)-a)<.01;
  const split=legs.length>1&&a!==null&&!valid;
  if(a!==null){sum.actual+=a;sum.count++;if(split)sum.unassigned+=a}
  if(simulated.distanceKm){sum.simulated=true;if(split)sum.simulatedUnassigned=true}
  for(const [i,l] of legs.entries())tally(l,day,num(l.km)||0,split?null:valid?num(manual[i].km):a,split,simulated.distanceKm);
  const d={tab,day,km,actual:a,split,m,legs,kinds:routeIds(p),start:reading(m.startKm),end:reading(m.endKm),label:legs.map(l=>l.route||[l.origin,l.destination].filter(Boolean).join(' — ')||l.type||'—').join(' / ')};
  d.simulated=simulated;
  days.push(d);
  const {liters,odo,hasFill}=dailyFuel(m);
  d.hasFill=hasFill;
  if(d.hasFill)fuel.push({tab,day,m,liters,odo,simulated:simulated.fuelLiters});
 }
 const tank=fuelSummary([{tab,days,fuel}]);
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
window.BAMCO_REPORT={build,journey,dailyInfo,dailyDistance,dailyFuel,binaryFuelStatus,databaseOnlyReadings,editedReadings,simulatedReadings,simulationLabel,fuelSummary,pointDistribution,pointSummary,pointDetails,qualityGrade,qualityEntries,radarSubcriteria,routeIds,trends,criteria,mainWeightDefaults,categoryId,decision,grades,routeKind,validateWeights,parseWeightRows,num,mean,valid};
})();
