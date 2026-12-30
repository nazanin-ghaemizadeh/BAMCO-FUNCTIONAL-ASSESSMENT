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
function label(group){
 const locale=root.BAMCO_I18N?.language;
 const index=locale==='en'?1:locale==='zh'?2:0;
 return group.split('+').map(key=>labels[key]?.[index]||key).join(' / ');
}
// Input tests already respect vehicle, equipment, drive scope and case-specific alignment approvals.
// Keep one base ID across answers so the dashboard gives a recurring question only one weight.
function allocate(tests,config,missions={},records={}){
 if(!enabled(config))return null;
 const policy=config.driveSettings.allocation||{};
 const byDay=new Map(),byTest=new Map(),missing=[],routes=new Map(),assigned=new Map();
 for(const row of config.driveDays||[]){
  // A road type is one assessment group per day, even for repeated or return legs.
  const types=(row.legs?.length?row.legs:[row]).map(l=>l.routeId).filter(Boolean);
  routes.set(row.day,[...new Set(types)]);
  byDay.set(row.day,[]);
 }
 const days=[...byDay.keys()];
 for(const a of missions['alignment:general']?.assignments||[]){
  if(a.section!=='drive'||!byDay.has(a.day))continue;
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
 const stationary=[];
 for(const test of tests){
  const pins=assigned.get(test.id),tags=new Set(test.routeIds||[]),seen=new Set();
  if(!test.alignmentOnly&&tags.size){
   for(const [day,kinds] of routes){
    const matches=kinds.filter(k=>tags.has(k)&&(policy.roadFrequency!=='once'||!seen.has(k)));
    if(!matches.length)continue;
    for(const k of matches)seen.add(k);
    if(policy.multiRoad==='shared')place(test,day,matches.join('+'));
    else for(const k of matches)place(test,day,k);
   }
   if(!seen.size&&!pins?.size)missing.push({id:test.id,routeIds:[...tags]});
  }else if(!test.alignmentOnly&&!pins?.size)stationary.push(test);
  // A case-specific assignment survives even when it falls outside the ordinary road calendar.
  for(const day of pins||[]){
   if(!byTest.get(test.id)?.some(row=>row.day===day))place(test,day,'alignment');
  }
 }
 if(days.length&&stationary.length){
  // Incrementing the least loaded day minimizes the maximum count for indivisible unit tasks.
  // Stable ties make the result independent of locale and server ordering.
  stationary.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const old=new Map();
  for(const source of [records,missions['excluded:general']||{}]){
   for(const key of Object.keys(source)){
    const parts=/^drive:(\d+):([^@:]+)$/.exec(key);
    if(parts&&byDay.has(+parts[1])&&source[key])old.set(parts[2],+parts[1]);
   }
  }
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
 if(policy.groupByRoad!==false)for(const [day,rows] of byDay){
  const order=[...new Set([...routes.get(day),...rows.map(t=>t.driveGroup)])];
  rows.sort((a,b)=>order.indexOf(a.driveGroup)-order.indexOf(b.driveGroup));
 }
 return {byDay,byTest,missing};
}
const api={enabled,allocate,label};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.BAMCO_DRIVE_QUESTIONS=api;
})(typeof window==='object'?window:globalThis);
