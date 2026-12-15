'use strict';
const dashboardHost=window.parent!==window?window.parent.BAMCO_MANAGER:null;
if(!dashboardHost)throw Error('این داشبورد را از پرونده خودرو باز کنید.');
const dashboardData=dashboardHost.data();
const dashboardValues={...(dashboardData.settings.storage||{})};
const dashboardStorage={
 getItem(key){return dashboardValues[key]??null},
 setItem(key,value){dashboardValues[key]=String(value)},
 removeItem(key){delete dashboardValues[key]}
};
const dashboardGroups=dashboardData.categories.map((cat,index)=>({id:String(index+1),titleFa:cat,subgroups:[]}));
for(const test of dashboardData.tests){
 let group=dashboardGroups.find(group=>group.titleFa===test.cat);
 if(!group){group={id:String(dashboardGroups.length+1),titleFa:test.cat,subgroups:[]};dashboardGroups.push(group)}
 let sub=group.subgroups.find(sub=>sub.titleFa===test.sub);
 if(!sub){sub={id:test.sub,titleFa:test.sub,items:[]};group.subgroups.push(sub)}
 sub.items.push({id:test.id,titleFa:test.name,textFa:test.measure,exampleFa:test.profile});
}
window.ASSESSMENT_CRITERIA=dashboardGroups;
function dashboardDefaultWeights(){
 return dashboardData.mainWeightDefaults?{...dashboardData.mainWeightDefaults}:Object.fromEntries(dashboardGroups.map(main=>[main.id,1/15]));
}
function dashboardDefaultLabel(){
 if(dashboardData.mainWeightDefaults)return locale==='fa'?'تنظیمات وزن‌دهی شاخص‌های اصلی':'Main criterion weighting settings';
 return locale==='fa'?'وزن‌های پیش‌فرض برابر':'Equal default weights';
}
// Shared defaults are resolved on each open, never frozen as case overrides.
function dashboardSavePayload(){
 const payload={...dashboardValues};
 if(dashboardData.mainWeightDefaults&&managerWeightState.activeSource==='default'){
  const assessment=JSON.parse(payload['bamco-vehicle-assessment']);
  assessment.weights={};
  payload['bamco-vehicle-assessment']=JSON.stringify(assessment);
 }
 return payload;
}
function comprehensiveCase(snapshot,title,includeSettings=false){
 let saved={},source;
 if(includeSettings){
  try{saved=JSON.parse(dashboardValues['bamco-vehicle-assessment'])||{}}catch{}
  try{source=JSON.parse(dashboardValues['bamco-manager-weight-control'])?.activeSource}catch{}
 }
 const weights=dashboardData.mainWeightDefaults&&(source==='default'||!Object.keys(saved.weights||{}).length)?dashboardDefaultWeights():saved.weights||{};
 const result={metadata:{...(saved.metadata||{}),model:title||'',date:snapshot.config.date||'',...snapshot.config},scores:{},notes:{},attachments:{},weights,vehiclePhotos:{},finalComments:saved.finalComments||{evaluator:'',expert:'',manager:''},auditTrail:saved.auditTrail||[]};
 for(const main of dashboardGroups)for(const sub of main.subgroups)for(const item of sub.items){
  const record=snapshot.records?.['comprehensive:general:'+item.id]||{},key=main.id+'/'+sub.id+'/'+item.id;
  if(Number(record.score)>=1&&Number(record.score)<=10)result.scores[key]=Number(record.score);
  if(record.note)result.notes[key]=record.note;
  if(record.photo)result.attachments[key]=[{name:item.id+'.jpg',type:'image/jpeg',data:record.photo}];
 }
 return result;
}
dashboardValues['bamco-vehicle-assessment']=JSON.stringify(comprehensiveCase(dashboardData.snapshot,dashboardData.case.title,true));

// All integrated dashboards use the same subcriterion policy as other case results.
function weightedMainAverage(main,scores=state.scores){
 const weighted=dashboardHost.criterionAverage?.(main,scores);
 if(weighted!==undefined)return weighted===null?NaN:weighted;
 const values=main.subgroups.flatMap(sub=>sub.items.map(item=>Number(scores[main.id+'/'+sub.id+'/'+item.id]))).filter(v=>v>=1&&v<=10);
 return values.length?values.reduce((sum,v)=>sum+v,0)/values.length:NaN;
}
