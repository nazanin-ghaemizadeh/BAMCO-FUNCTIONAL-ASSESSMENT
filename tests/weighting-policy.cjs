const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
(async()=>{
const w=new JSDOM('<main><div class="assessment-page-toolbar"></div></main>',{runScripts:'outside-only',url:'https://test.example/'}).window;
for(const file of ['weighting-policy.js','weighting-catalog.js','durability-planner.js','data.js','workbook-metadata.js','review-contract.js','report-model.js'])w.eval(fs.readFileSync(file,'utf8'));
const P=w.BAMCO_WEIGHTING_POLICY,R=w.BAMCO_REPORT;
const experts=[{id:'a',name:'Expert A',weights:{11:[.8,.2],1:[.6,.4]}},{id:'b',name:'Expert B',weights:{11:[.2,.8]}},{id:'excluded',name:'Excluded',weights:{11:[0,1]}}];
let result=P.aggregate(experts,{a:3,b:1,excluded:0});
assert(Math.abs(result[11][0]-.65)<1e-12);assert(Math.abs(result[11][1]-.35)<1e-12);
assert(Math.abs(result[1][0]-.6)<1e-12);assert.equal(Object.keys(P.aggregate(experts,{a:0,b:0,excluded:0})).length,0);
assert.equal(P.number('۲٫۵'),2.5);assert(Number.isNaN(P.number('')));assert.equal(P.number('۱٬۲۰۰'),1200);
assert.deepEqual(Array.from(P.aggregate([{id:'a',weights:{11:[8,2]}}])[11]),[.8,.2]);
// Unequal question counts do not multiply a subcriterion's influence.
const names=w.BAMCO_WEIGHTING_CATALOG[10].items.map(i=>i[0]);
const custom=[{id:'custom-a',cat:R.criteria[10].name,sub:names[0],name:'A'},{id:'custom-b',cat:R.criteria[10].name,sub:names[0],name:'B'},{id:'custom-c',cat:R.criteria[10].name,sub:names[1],name:'C'}];
const snapshot={missions:{'supplementary:general':{customTests:custom}},records:Object.fromEntries(custom.map((t,i)=>['supplementary:general:'+t.id,{score:i===2?10:2}]))};
P.active={mode:'aggregate',weights:{11:[.75,.25]}};
let report=R.build(snapshot,{mode:'supplementary'});assert.equal(report.rows.find(c=>c.id==='C11').avg,4);
P.active={mode:'equal',weights:{}};report=R.build(snapshot,{mode:'supplementary'});assert.equal(report.rows.find(c=>c.id==='C11').avg,6);
P.active={mode:'expert',weights:{11:[0,1]}};assert.equal(R.build(snapshot,{mode:'supplementary'}).rows.find(c=>c.id==='C11').avg,10);
P.active={mode:'expert',weights:{}};report=R.build(snapshot,{mode:'supplementary'});assert.equal(report.rows.find(c=>c.id==='C11').avg,6);assert(report.rows.find(c=>c.id==='C11').weightFallback);
// Two questions share a subcriterion. Repeat A across days, checkpoints and
// scopes. Aggregating daily means, or counting A twice, changes this result.
const first={...custom[0],scope:['drive','durability'],days:[1,2],routeIds:['urban']};
const bank=w.BAMCO_DATA.tests;
bank.push(first);
const repeated={...snapshot,missions:{'supplementary:general':{customTests:custom.slice(1)}},records:{
 'drive:1:custom-a':{score:2},'drive:2:custom-a':{score:4},
 'durability:1:custom-a@urban-1':{score:8},'durability:1:custom-a@urban-2':{score:8},'durability:2:custom-a@urban-3':{score:8},
 'supplementary:general:custom-b':{score:2},'supplementary:general:custom-c':{score:10}
}};
P.active={mode:'aggregate',weights:{11:[.75,.25]}};
const mixed=R.build(repeated);
assert.equal(mixed.rows.find(c=>c.id==='C11').avg,5.5); // ((6+2)/2)*.75 + 10*.25
assert.equal(mixed.final,55);
bank.pop();
for(const file of ['weighting-results.js','weighting-content.js','weighting.js'])w.eval(fs.readFileSync(file,'utf8'));
const d=w.document,get=s=>d.querySelector(s),tick=()=>new Promise(r=>setTimeout(r,0));
w.BAMCO_PORTAL={user:{id:'qa',admin:true}};
const response=(n,k)=>({best:0,worst:n-1,bo:[1,...Array(n-2).fill(2),k],ow:[k,...Array(n-2).fill(2),1]});
const forms=k=>Object.fromEntries([15,...w.BAMCO_WEIGHTING_CATALOG.map(g=>g.items.length)].map((n,g)=>[g,response(n,k)]));
const completed=[
  {id:'a',name:'A',version:'a1',forms:forms(3)},
  {id:'b',name:'B',version:'b1',forms:forms(5)},
  {id:'partial',name:'Partial',forms:{1:response(8,3)}},
  {id:'invalid',name:'Invalid',forms:{...forms(5),15:{}}}
];
let state={definition:{mode:'equal'},revision:4,canEdit:true,experts:completed},calls=0,stale=false;
const rpc=async(name,args)=>{
  assert.equal(name,'bamco_weighting_policy');
  if(args.operation==='save_bayes'){
    calls++;assert.equal(args.expected_revision,state.revision);
    if(stale)return {data:null};
    const definition=args.definition;
    state={...state,definition,revision:state.revision+1,effective:{mode:definition.mode,weights:definition.weights}};
  }else assert.equal(args.operation,'editor');
  return {data:state};
};
const jobs=[];
w.Worker=class {
  constructor(url){assert(url.endsWith('bayes-bwm.js'));jobs.push(this)}
  postMessage({id,judgments}){
    this.judgments=judgments;
    const n=judgments[0].best.length,top=judgments.length===1?.4:.6;
    const weights=[top,...Array(n-1).fill((1-top)/(n-1))];
    queueMicrotask(()=>this.onmessage({data:{id,result:{weights,intervals:weights.map(v=>[v/2,v*1.5])}}}));
  }
  terminate(){this.stopped=true}
};
const open=async()=>{
  d.body.innerHTML='<main><div class="assessment-page-toolbar"></div></main>';
  w.BAMCO_WEIGHTING.mount(get('main'),{language:'fa',requestRpc:rpc,settings:true});await tick();
};
const choose=async val=>{get('input[value="'+val+'"]').click();await tick()};
const save=async()=>{get('.bw-policy-save').click();await tick()};
await open();
assert.equal(d.querySelectorAll('input[name=weight-mode]').length,3);
assert.equal(get('[name=weight-mode]:checked').value,'equal');
assert.equal(d.querySelectorAll('.bw-slice-key').length,15);
assert.equal(get('.bw-bayes-interval'),null);
assert.equal(jobs.length,0);
await choose('expert');assert.equal(d.querySelectorAll('[name=weight-expert]').length,2);
assert(!get('[value=partial]')&&!get('[value=invalid]'));
assert(!/[ةۀٔ]/.test(get('main').textContent));
assert(get('.bw-bayes-value bdi + small'));
await choose('aggregate');
assert(!get('[value=partial]')&&!get('[value=invalid]'));
const field=get('[name=bw-group]');field.value='1';field.dispatchEvent(new w.Event('change'));await tick();
assert.equal(get('[name=bw-group]').value,'1');
assert.equal(d.querySelectorAll('input[name=weight-expert]:checked').length,2);
assert.equal(jobs.at(-1).judgments.length,2);
assert.equal(get('.bw-slice-key bdi').textContent,'۶۰٪');
assert.equal(calls,0,'preview must not save');
await choose('a');assert(get('.bw-policy-save').disabled);assert(!get('.bw-slice-key'));
await choose('a');await save();
assert.equal(calls,1);assert.equal(P.active.mode,'aggregate');
assert.deepEqual(Object.keys(P.active.weights),Object.keys(forms(3)));
assert.equal(P.active.weights[1][0],.6);assert.deepEqual(Array.from(state.definition.ids),['a','b']);
assert.equal(P.selection(state).mode,'group');
await open();assert.equal(get('[name=weight-mode]:checked').value,'aggregate');
await choose('expert');await choose('a');await save();
assert.deepEqual(Object.keys(P.active.weights),Object.keys(forms(3)));
assert.equal(P.active.weights[0][0],.4);assert.equal(P.active.weights[1][0],.4);
assert.equal(P.selection(state).mode,'single');
P.remember({group:1,mode:'group',ids:['a','b']},state.revision);
await open();assert.equal(get('[name=weight-mode]:checked').value,'aggregate');
assert.equal(P.active.mode,'expert');
await choose('equal');await save();assert.equal(P.active.mode,'equal');assert.equal(P.selection(state),undefined);
await choose('expert');stale=true;await save();assert.equal(P.active.mode,'equal');
assert(get('.bw-policy-status.is-error .bw-policy-retry'));
assert(get('.bw-policy-save').disabled);
w.close();console.log('PASS saved equal/individual/group settings, automatic preview, shared sections, stale saves and case scores.');
})().catch(error=>{console.error(error);process.exitCode=1});
