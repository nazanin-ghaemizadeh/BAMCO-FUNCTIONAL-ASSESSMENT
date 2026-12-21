const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const tick = () => new Promise(resolve=>setImmediate(resolve));

(async()=>{
  const dom = new JSDOM(fs.readFileSync('case.html','utf8'), {
    url:'https://example.test/case.html?id=fixture',runScripts:'outside-only',virtualConsole:new VirtualConsole()
  });
  const w = dom.window, d = w.document;
  w.structuredClone = structuredClone;
  w.scrollTo = w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLDialogElement.prototype.showModal = function(){this.open=true};
  w.HTMLDialogElement.prototype.close = function(){this.dispatchEvent(new w.Event('close'))};
  const load = name => w.eval(fs.readFileSync(name+'.js','utf8'));
  load('data'); load('workbook-metadata');
  const base = {...w.BAMCO_DATA.tests[0],active:false,scope:[],days:[]};
  w.BAMCO_DATA.tests = [base];
  for(const name of ['assessment-rules','question-bank','durability-planner','legacy-planner','route-map',
    'review-contract','report-charts','report-model','app']) load(name);
  const bank = w.BAMCO_QUESTION_BANK, rules = w.BAMCO_ASSESSMENT_RULES, app = w.BAMCO_ASSESSMENT;
  const id = 'QB-11111111-1111-4111-a111-111111111111';
  const {id:ignore,sourceId,...definition} = base;
  let row = {id,revision:1,definition:{...definition,active:true,approved:false,scope:['drive','durability'],
    days:[1],alignmentOnly:true,loadConditions:['فقط راننده'],name:'آزمون جدید',vehicle:{...base.vehicle,cls:['M1']}}};
  const empty = {setupComplete:true,config:{},records:{},missions:{}};
  const assigned = {...empty,missions:{'alignment:general':{assignments:[{id,day:2,section:'drive'}]}}};
  const report = (snapshot,mode='drive',archived=false)=>w.BAMCO_REPORT.build(snapshot,{mode,archived});
  w.BAMCO_PORTAL = {can:()=>true,async rpc(name,{operation,args}){
    assert.equal(name,'bamco_question_bank');
    if(operation==='list')return {data:[structuredClone(row)]};
    assert.equal(args.id,id);assert.equal(args.revision,row.revision);
    row = {...structuredClone(args),revision:row.revision+1};
    return {data:structuredClone(row)};
  }};
  app.open(empty,()=>{},false);
  bank.mergeRow(row);
  app.applyReconciledSnapshot(assigned,empty);
  assert.deepEqual([...app.eligibleTests('drive').find(t=>t.id===id).days],[2]);
  assert(!app.eligibleTests('comprehensive').some(t=>t.id===id));
  assert.deepEqual([...w.BAMCO_DATA.tests.find(t=>t.id===id).days],[1]);
  assert.equal(report(assigned).total,1);
  assert.equal(report(assigned).answered,0);
  assert.equal(report(assigned,'comprehensive').total,0);
  assert.equal(report(assigned,'durability').total,0);
  assert.equal(report({...assigned,config:{vclass:'N1'}}).total,0);
  assert.equal(report(empty).total,0);
  const frozen = {...assigned,assessmentFreeze:{base:'fa-v1',overrides:[structuredClone(row)]}};
  assert.equal(report(frozen,'drive',true).total,1);
  assert.equal(report({...frozen,missions:{}},'drive',true).total,0);
  assert.equal(report(empty,'drive',true).total,0);
  assert.equal(rules.context(empty).tests.some(t=>t.id===id),false);
  app.open(empty,()=>{},false);
  assert(!app.eligibleTests('drive').some(t=>t.id===id));

  const host = d.createElement('section');d.body.append(host);
  bank.mount(host,{home(){}});await tick();
  const chips = ()=>host.querySelector('[data-question="'+id+'"] .qb-placement');
  assert(chips().querySelector('.qb-chip-alignment'));
  assert.equal(chips().querySelector('.qb-chip-comprehensive'),null);
  const edit = ()=>host.querySelector('[data-question="'+id+'"] [data-qb-action="edit"]').click();
  edit();
  const control = ()=>host.querySelector('[name="alignmentOnly"]');
  assert(control().checked);
  host.querySelector('dialog form').requestSubmit();await tick();
  assert.equal(row.definition.alignmentOnly,true);
  edit();control().click();
  host.querySelector('dialog form').requestSubmit();await tick();
  assert.equal(row.definition.alignmentOnly,false);
  assert(chips().querySelector('.qb-chip-comprehensive'));
  assert.equal(report(empty).total,1);
  assert.equal(report(empty,'drive',true).total,0);
  assert.equal(report(frozen,'drive',true).total,1);
  assert.equal(report({...frozen,missions:{}},'drive',true).total,0);
  dom.window.close();
  console.log('PASS bank proposal refresh, case-only days, eligibility, frozen and legacy reports, explicit release.');
})().catch(err=>{console.error(err);process.exit(1)});
