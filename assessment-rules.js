(function(root){'use strict';
const staticNames=['فرآیند و طراحی برای تولید','سبک و طراحی ظاهری','هزینه و اقتصاد محصول'];
const canonical=s=>String(s||'').replace(/ي/g,'ی').replace(/ك/g,'ک').trim();
function isStatic(test){return staticNames.some(name=>canonical(test.cat)===name)}
function scopeFor(test){
 if(test.alignmentOnly)return test.scope||[];
 return [...((test.scope||[]).includes('drive')?['drive']:[]),isStatic(test)?'supplementary':'durability'];
}
// Project the live bank into road-based drivability without rewriting archived
// memberships, fixed-day calendars or explicitly assigned alignment proposals.
function bankScope(test){
 if(test.alignmentOnly)return ['drive'];
 const scope=scopeFor(test);
 return scope.includes('durability')&&!scope.includes('drive')?['drive',...scope]:scope;
}
function apply(test){return {...test,scope:scopeFor(test)}}
// Pin the first published baseline. Subsequent editor revisions take precedence.
const sharedClasses=new Set(["CR-0012","CR-0014","CR-0036","CR-0037","CR-0038","CR-0039","CR-0040","CR-0041","CR-0042","CR-0043","CR-0044","CR-0045","CR-0046","CR-0047","CR-0048","CR-0049","CR-0419","CR-0434","CR-0594","CR-0595","CR-0596","CR-0597","CR-0599","CR-0600","CR-0601","CR-0609","CR-0623","CR-0624","CR-0625","CR-0627"]);
const terrain=new Set(['CR-0267','CR-0296','CR-0478','CR-0598','CR-0968']);
const fieldDays=new Set(['CR-0263','CR-0264','CR-0265']);
const equipment={
 "CR-0263": ["F494"],
 "QB-1283c690-bb70-449a-a79c-b75167528502": ["F494"],
 "QB-12bad925-d36a-438c-975a-1b812bc1b273": ["F494"],
 "CR-0264": ["F495",
  "F496",
  "F497"],
 "CR-0270": ["F495",
  "F496",
  "F497"],
 "CR-0265": ["F447"],
 "CR-0268": ["F447"],
 "QB-0b667300-8549-4e53-848b-2d73512f67f2": ["F447"],
 "CR-0598": ["F498"],
 "QB-a9fd07da-0839-4cb0-9ece-b2b5678b49f6": ["F498"],
 "QB-adc92511-a957-43bf-9ed5-21765c90df6c": ["F498"],
 "QB-ae5e6e0e-e8f4-4b34-80fd-93e22b907c30": ["F498"],
 "QB-aee0ce0d-dc67-4946-a1cd-3c5fb70a61a1": ["F498"],
 "QB-134662f9-a475-4366-9824-e340809e82cf": ["F495"],
 "QB-135edb05-bb3a-41ef-b840-3bbc3e31f61c": ["F497"],
 "QB-17272018-4b61-487f-bbaa-de70b003f5a0": ["F496"],
 "QB-1b623db1-6916-44e7-ba66-ef72a7b7a51d": ["F449"],
 "QB-082926fb-d432-49ad-8a69-d3bd69f10d9d": ["F503"],
 "QB-929d409c-2f40-4a46-aea0-8d26577744f0": ["F499"],
 "QB-fb149545-507e-478c-9149-71048097f2a3": ["F505"]
};
function seed(source){
 const test=apply(source);
 if(sharedClasses.has(test.id))test.vehicle={...test.vehicle,cls:['M1','N1']};
 if(terrain.has(test.id))test.vehicle={...test.vehicle,drive:['AWD','4WD']};
 if(fieldDays.has(test.id))test.days=[12,13,14];
 return test;
}
function offroadOnly(test){return test.routeIds?.length===1&&test.routeIds[0]==='offroad'}
function allowed(rule,value){
 if(!rule||rule==='All')return true;
 if(rule==='None')return false;
 const list=Array.isArray(rule)?rule:String(rule).split(/[/|]/).map(s=>s.trim());
 return list.includes(String(value));
}
function equipmentBlocked(test,snapshot={}){
 if(test.meaningVersion)return false;
 const id=test.bankId||test.id;
 if(snapshot.blockedEquipment?.includes(id))return true;
 const decisions=snapshot.missions?.['equipment:general']||{};
 // Alternatives (e.g. any locking differential) must ALL be explicitly absent.
 return equipment[id]?.every(key=>['required','optional'].includes(decisions[key]))??false;
}
function applicable(test,c={},snapshot={}){
 const rule=test.vehicle||{};
 if(offroadOnly(test)&&!['AWD','4WD'].includes(c.driveType))return false;
 const gear=/^(?:AT|CVT|DCT|AMT|E-?CVT|[0-9]+AT|[0-9]+DCT)$/i.test(c.gear)?'Automatic':c.gear;
 return allowed(rule.cls,c.vclass)&&allowed(rule.body,c.body==='Station Wagon'?'Station':c.body)
  &&allowed(rule.power,c.power)&&allowed(rule.gear,gear)&&allowed(rule.drive,c.driveType)
  &&!equipmentBlocked(test,snapshot);
}
const baseline=(root.BAMCO_DATA?.tests||[]).map(seed);
function archivedTests(freeze){
 if(Array.isArray(freeze.tests))return freeze.tests;
 if(freeze.base!=='fa-v1'||!Array.isArray(freeze.overrides))throw Error('Missing archived assessment bank');
 const bank=new Map(baseline.map(t=>[t.id,t]));
 for(const {id,definition} of freeze.overrides)bank.set(id,apply({...bank.get(id),...definition,id}));
 return [...bank.values()];
}
function context(snapshot={}){
 const freeze=snapshot.assessmentFreeze;
 const tests=freeze?archivedTests(freeze):root.BAMCO_DATA?.tests||[];
 // Use the entire immutable answer key for exclusions, evidence, scores and checkpoints.
 const assignments=snapshot.missions?.['alignment:general']?.assignments||[];
 const automatic=snapshot.config?.drivePlanVersion===2&&!!snapshot.config.driveSettings;
 return {frozen:!!freeze,policy:freeze?freeze.policy:root.BAMCO_WEIGHTING_POLICY?.active,
  tests:tests.flatMap(t=>{
   const current=t.meaningVersion?{...t,bankId:t.id,id:t.id+'~'+t.meaningVersion}:t;
   const days=assignments.filter(a=>a.section==='drive'&&a.id===current.id&&Number.isInteger(a.day)&&a.day>0).map(a=>a.day);
   // A proposal's bank days describe its first placement. Only this case's
   // approved assignments determine eligibility, including in frozen reports.
   if(current.alignmentOnly)return days.length?{...current,scope:['drive'],days:[...new Set(days)]}:[];
   const placed=automatic?{...current,scope:bankScope(current)}:current;
   return days.length?{...placed,scope:[...new Set([...(placed.scope||[]),'drive'])],days:[...new Set([...(placed.days||[]),...days])]}:placed;
  })};
}
const api={staticNames,isStatic,scopeFor,bankScope,apply,seed,offroadOnly,equipmentBlocked,applicable,context};
if(typeof module==='object'&&module.exports)module.exports=api;
else{
 root.BAMCO_ASSESSMENT_RULES=api;
 if(root.BAMCO_DATA)root.BAMCO_DATA.tests=baseline.map(t=>structuredClone(t));
}
})(typeof window==='object'?window:globalThis);
