(function(root){
'use strict';
// Only approved, versioned drive cases opt in. Legacy calendars retain their stored day lists.
function enabled(config){
 return Boolean(config?.drivePlanVersion===2 && config.driveApproved && config.driveSettings);
}
const labels={
 urban:['شهری','Urban','市区'],rural:['برون‌شهری','Interurban','城际'],
 hot:['گرمسیری','Hot climate','高温'],mountain:['کوهستانی','Mountain','山区'],
 offroad:['خارج‌جاده','Off-road','越野'],static:['ایستا و کارگاهی','Stationary and workshop','静态和车间'],
 alignment:['هم‌راستاسازی','Alignment','对齐'],all:['همه','All','全部']
};
function label(group,locale=root.BAMCO_I18N?.language){
 const index=locale==='en'?1:locale==='zh'?2:0;
 return group.split('+').map(key=>labels[key]?.[index]||key).join(' / ');
}
// Store only the ordered question IDs and groups, including unanswered and
// excluded rows. Repeated occurrences share one slot, never a copy of a score.
function freeze(tests,config,missions,records,count){
 const prior=config.driveQuestionLock,locked=prior?.count||0;
 if(!Number.isInteger(count)||count<locked||count>config.driveDays.length)throw Error('تعداد روزهای ثابت معتبر نیست.');
 if(count===locked)return prior||null;
 const {byDay}=allocate(tests,config,missions,records);
 const days=prior?.days.slice()||[],slots=prior?.slots.slice()||[];
 const indices=new Map(slots.map(([id,group],i)=>[id+':'+group,i]));
 for(let day=locked+1;day<=count;day++){
  days.push(byDay.get(day).map(({baseId,driveGroup})=>{
   const key=baseId+':'+driveGroup;
   if(!indices.has(key))indices.set(key,slots.push([baseId,driveGroup])-1);
   return indices.get(key);
  }));
 }
 return {count,days,slots};
}
// Input tests already respect vehicle, equipment, drive scope and case-specific alignment approvals.
// Keep one base ID across answers so the dashboard gives a recurring question only one weight.
function allocate(tests,config,missions={},records={}){
 if(!enabled(config))return null;
 const policy=config.driveSettings.allocation||{};
 const byDay=new Map(),byTest=new Map(),missing=[],routes=new Map(),assigned=new Map(),invalidAssignments=[];
 for(const row of config.driveDays||[]){
  // A road type is one assessment group per day, even for repeated or return legs.
  const types=(row.legs?.length?row.legs:[row]).map(l=>l.routeId).filter(Boolean);
  routes.set(row.day,[...new Set(types)]);
  byDay.set(row.day,[]);
 }
 const lock=config.driveQuestionLock,locked=lock?.count||0;
 const days=[...byDay.keys()].filter(day=>day>locked);
 const assignments=missions['alignment:general']?.assignments;
 for(const a of Array.isArray(assignments)?assignments:[]){
  if(a?.section!=='drive'||!a.id)continue;
  if(!assigned.has(a.id))assigned.set(a.id,new Set());
  assigned.get(a.id).add(a.day);
 }
 function place(test,day,group){
  const road=group!=='static'&&group!=='alignment';
  const id=road?test.id+'@'+group:test.id;
  const entry={...test,baseId:test.id,id,day,days:[day],driveGroup:group,
   name:road?test.name+' · '+label(group):test.name};
  byDay.get(day).push(entry);
  if(!byTest.has(test.id))byTest.set(test.id,[]);
  byTest.get(test.id).push(entry);
 }
 if(locked){
  const bank=new Map(tests.map(t=>[t.id,t]));
  for(const day of byDay.keys())if(day<=locked){
   for(const index of lock.days[day-1]){
    const [id,group]=lock.slots[index],test=bank.get(id);
    if(test)place(test,day,group);
   }
  }
 }
 // An expert may add more days after a workshop answer was saved. Keep every
 // substantive occurrence, independent of record insertion order. The lock
 // above is the sole source of placements on already frozen days.
 const history=new Map();
 function retain(key,record,excluded){
  const parts=/^drive:([1-9]\d*):([^@:]+)$/.exec(key);
  if(!parts)return;
  const day=Number(parts[1]),id=parts[2];
  if(day<=locked||!byDay.has(day))return;
  if(!excluded){
   const score=Number(String(record?.score??'').replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16).replace('٫','.'));
   if(!(score>=1&&score<=10)&&!String(record?.note??'').trim()&&!String(record?.photo??'').trim())return;
  }
  if(!history.has(id))history.set(id,new Set());
  history.get(id).add(day);
 }
 for(const key of Object.keys(records))retain(key,records[key],false);
 const exclusions=missions['excluded:general']||{};
 for(const key of Object.keys(exclusions))if(exclusions[key]===true)retain(key,null,true);
 const stationary=[],old=new Map();
 for(const test of tests){
  const pins=assigned.get(test.id),tags=new Set(test.routeIds||[]),seen=new Set();
  // Ignore a pin already represented in the frozen schedule. Report other
  // non-placeable pins separately from questions lacking a matching road.
  if(pins)for(const day of pins){
   if(Number.isInteger(day)&&day>locked&&byDay.has(day))continue;
   pins.delete(day);
   if(!byTest.get(test.id)?.some(row=>row.day===day))invalidAssignments.push({id:test.id,day});
  }
  if(!test.alignmentOnly&&tags.size){
   // A shared answer may already cover several once-per-test road groups.
   for(const row of byTest.get(test.id)||[])for(const k of row.driveGroup.split('+'))seen.add(k);
   for(const day of days){
    const kinds=routes.get(day);
    const matches=kinds.filter(k=>tags.has(k)&&(policy.roadFrequency!=='once'||!seen.has(k)));
    if(!matches.length)continue;
    for(const k of matches)seen.add(k);
    if(policy.multiRoad==='shared')place(test,day,matches.join('+'));
    else for(const k of matches)place(test,day,k);
   }
   if(!seen.size&&!pins?.size)missing.push({id:test.id,routeIds:[...tags]});
  }else if(!test.alignmentOnly){
   const saved=history.get(test.id);
   if(!pins?.size&&!byTest.has(test.id)&&(!saved||saved.size===1)){
    // Keep an ordinary single occurrence in the stable balancing pass.
    stationary.push(test);
    if(saved)old.set(test.id,saved.values().next().value);
   }else if(saved){
    for(const day of [...saved].sort((a,b)=>a-b))if(!pins?.has(day))place(test,day,'static');
   }
  }
  // A case-specific assignment survives even when it falls outside the ordinary road calendar.
  for(const day of pins||[]){
   if(!byTest.get(test.id)?.some(row=>row.day===day))place(test,day,'alignment');
  }
 }
 if(!days.length)for(const test of stationary)missing.push({id:test.id,routeIds:[]});
 if(days.length&&stationary.length){
  // Incrementing the least loaded day minimizes the maximum count for indivisible unit tasks.
  // Stable ties make the result independent of locale and server ordering.
  stationary.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  function distribute(keep){
   const loads=new Map(days.map(d=>[d,policy.balanceStatic===false?0:byDay.get(d).length]));
   const result=new Map();
   if(keep)for(const test of stationary){
    const day=old.get(test.id);
    if(day!==undefined){result.set(test.id,day);loads.set(day,loads.get(day)+1)}
   }
   for(const test of stationary){
    if(result.has(test.id))continue;
    const day=days.reduce((a,b)=>loads.get(b)<loads.get(a)?b:a);
    result.set(test.id,day);loads.set(day,loads.get(day)+1);
   }
   return result;
  }
  // Equipment changes can alter the available tests. Never move an answer or exclusion to another day.
  let mapping=distribute(false);
  if(stationary.some(t=>old.has(t.id)&&old.get(t.id)!==mapping.get(t.id)))mapping=distribute(true);
  for(const t of stationary)place(t,mapping.get(t.id),'static');
 }
 if(policy.groupByRoad!==false)for(const day of days){
  const rows=byDay.get(day);
  const order=[...new Set([...routes.get(day),...rows.map(t=>t.driveGroup)])];
  rows.sort((a,b)=>order.indexOf(a.driveGroup)-order.indexOf(b.driveGroup));
 }
 return {byDay,byTest,missing,invalidAssignments};
}
const api={enabled,allocate,label,freeze};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.BAMCO_DRIVE_QUESTIONS=api;
})(typeof window==='object'?window:globalThis);
