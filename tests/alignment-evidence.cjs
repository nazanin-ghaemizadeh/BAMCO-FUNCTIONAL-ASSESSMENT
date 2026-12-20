const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {build} = require('../alignment-evidence.js');

// Use the dashboard's own model to check the contract in both runtimes.
const question = (id, name) => ({
  id, name, cat:'دینامیک خودرو', sub:'تعویض دنده', profile:'تغییر از دنده ۲ به ۳',
  measure:'ارزیابی پیوستگی شتاب', days:[1,2,3], scope:['drive','durability'], routeIds:['urban']
});
const tests = [question('PRIVATE-A','  پیوستگی شتاب  '), question('PRIVATE-B','ضربه'),
  question('PRIVATE-C','صدا'), question('PRIVATE-D','لرزش')];
const w = vm.createContext({
  BAMCO_DATA:{tests,driveDays:[{day:1},{day:2},{day:3}]},
  BAMCO_WORKBOOK:{criteria:[{id:'C1',name:tests[0].cat}], tests:{}}
});
w.window = w;
for (const name of ['durability-planner','review-contract','report-model','alignment-evidence']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),w);
}
const report = w.BAMCO_REPORT.build;
const drive = report({
  config:{driveDays:[{day:1,routeId:'mountain'},{day:2,routeId:'offroad'},{day:3}]},
  missions:{
    'drive:1':{dailyInfoSavedAt:'time',driver:'PRIVATE-DRIVER',roadType:'urban',otherNotes:'PRIVATE-FORM'},
    'drive:2':{dailyInfoSavedAt:'time',roadType:'hot',dailyFormDraft:{roadType:'rural'}},
    'excluded:general':{'drive:3:PRIVATE-A':true}
  },
  records:{
    'drive:2:PRIVATE-A':{score:'۸',note:'  تقه ایجاد نشد  ',photo:'PRIVATE-IMAGE'},
    'drive:1:PRIVATE-A':{score:3,author:'PRIVATE-AUTHOR'},
    'drive:3:PRIVATE-A':{score:2,note:'PRIVATE-EXCLUDED'},
    'drive:2:PRIVATE-B':{score:11,note:'نمره نامعتبر است'},
    'drive:1:PRIVATE-C':{photo:'PRIVATE-IMAGE'},
    'drive:1:PRIVATE-D':{note:'   '},
    'durability:1:PRIVATE-A':{score:1,note:'PRIVATE-DURABILITY'}
  }
},{mode:'drive'});
drive.observations.push({...drive.observations[0]});
drive.observations.push({...drive.observations[0],recordKey:'drive:3:PRIVATE-A',day:3,note:'PRIVATE-EXCLUDED'});
const before = JSON.stringify(drive);
const data = build(drive);
assert.equal(JSON.stringify(w.BAMCO_ALIGNMENT_EVIDENCE.build(drive)), JSON.stringify(data));
assert.equal(JSON.stringify(drive), before);
assert(!JSON.stringify(data).includes('PRIVATE-'));
assert.equal(data.mode,'drive');
assert.equal(data.provisional,true);
assert.equal(data.final,55);
assert.deepEqual(data.criteria,[{name:tests[0].cat,mean:5.5,weight:1}]);
assert.equal(data.tests.length,2);
assert.deepEqual(data.tests[0],{
  id:'T1',criterion:tests[0].cat,subcriterion:tests[0].sub,title:tests[0].name,
  profile:tests[0].profile,method:tests[0].measure,section:'drive',mean:5.5,
  observations:[{score:3,day:1,road:'شهری'},{score:8,day:2,note:'  تقه ایجاد نشد  '}]
});
assert.equal(data.tests[1].id,'T2');
assert.equal(data.tests[1].mean,null);
assert.deepEqual(data.tests[1].observations,[{score:null,day:2,note:'نمره نامعتبر است'}]);

const phases = build(report({
  config:{durabilityPhaseVersion:2,durabilityPhaseCount:5},
  records:{
    'durability:1:PRIVATE-A@urban-1':{score:1,note:'PRIVATE-OLD'},
    'durability:phase-5:PRIVATE-A':{score:10},
    'durability:phase-1:PRIVATE-A':{score:8},
    'durability:1:PRIVATE-B@urban-2':{score:3},
    'durability:2:PRIVATE-B@urban-2':{score:7},
    'durability:phase-2:PRIVATE-B':{note:'ثبت بدون امتیاز'}
  }
},{mode:'durability'}));
assert.equal(phases.final,70);
assert.equal(phases.tests[0].mean,9);
assert.deepEqual(phases.tests[0].observations,[{phase:1,score:8},{phase:5,score:10}]);
assert.equal(phases.tests[1].mean,5);
assert.deepEqual(phases.tests[1].observations,[
  {day:1,checkpoint:50,road:'شهری',score:3},
  {phase:2,score:null,note:'ثبت بدون امتیاز'},
  {day:2,checkpoint:50,road:'شهری',score:7}
]);

const comprehensive = build(report({
  missions:{'comprehensive:day-1':{roadType:'offroad',dailyInfoSavedAt:'time'}},
  records:{'comprehensive:general:PRIVATE-A':{score:7}}
},{mode:'comprehensive'}));
assert.deepEqual(comprehensive.tests[0].observations,[{score:7}]);
const both = build(report({records:{
  'drive:1:PRIVATE-A':{score:8},'durability:1:PRIVATE-A@urban-1':{score:5}
}}));
assert.deepEqual(both.tests.map(t => [t.section,t.mean]),[['drive',8],['durability',5]]);
const empty = build(report({}));
assert.deepEqual(empty.tests,[]);
assert.equal(empty.final,null);
// The prose must use the frozen title and the exact printed precision.
const cited=[{title:'سرمایش کابین',citations:[['T89.1',{score:8}]]}];
const faText=w.BAMCO_ALIGNMENT_EVIDENCE.displayText('fa',cited);
assert.equal(faText('میانگین T89 برابر 7.9444 است.'),'میانگین «سرمایش کابین» برابر ۷٫۹۴۴۴ است.');
assert.equal(faText('T۸۹٫۱ در روز 12، فاز ٤ و 25% از 2,500 کیلومتر'),'«سرمایش کابین» در روز ۱۲، فاز ۴ و ۲۵٪ از ۲٬۵۰۰ کیلومتر');
assert.doesNotMatch(faText('T1.1.2 · CR-0003 | T99 | T۸۹٫۱'),/[0-9٠-٩]|CR-|T[۰-۹]/u);
assert.equal(faText('ABS، AT6 و 1.50'),'ABS، AT۶ و ۱٫۵۰');
assert.equal(w.BAMCO_ALIGNMENT_EVIDENCE.displayText('en',cited,()=> 'Cabin cooling')('T89 mean 7.9444'),'Cabin cooling mean 7.9444');
assert.equal(cited[0].citations[0][0],'T89.1');
console.log('Alignment evidence tests passed.');
