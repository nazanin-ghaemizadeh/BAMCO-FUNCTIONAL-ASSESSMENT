const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
(async()=>{
const w=new JSDOM('<main><div class="assessment-page-toolbar"></div></main>',{runScripts:'outside-only'}).window;
for(const file of ['weighting-policy.js','weighting-catalog.js','data.js','workbook-metadata.js','review-contract.js','report-model.js'])w.eval(fs.readFileSync(file,'utf8'));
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
let state={definition:{mode:'equal',expertWeights:{a:3,b:1}},revision:4,canEdit:true,experts,aggregate:result};let calls=0;
const rpc=async(name,args)=>{assert.equal(name,'bamco_weighting_policy');if(args.operation==='save'){calls++;assert.equal(args.expected_revision,state.revision);state={...state,definition:args.definition,revision:state.revision+1}}return {data:state}};
P.mount(w.document.querySelector('main'),{language:'fa',requestRpc:rpc});await new Promise(r=>setTimeout(r,0));
assert.equal(w.document.querySelectorAll('input[type=radio]').length,3);
const select=w.document.querySelector('select');w.document.querySelector('input[value=expert]').click();assert(!select.parentNode.hidden);
w.document.querySelector('.assessment-page-toolbar button').click();await new Promise(r=>setTimeout(r,0));assert.equal(calls,0);
select.value='b';w.document.querySelector('.assessment-page-toolbar button').click();await new Promise(r=>setTimeout(r,0));assert.equal(state.definition.mode,'expert');assert.equal(state.definition.expertId,'b');assert.equal(state.definition.expertWeights.a,3);
w.close();console.log('PASS weighted means, normalization, missing groups, zero coefficients, equal/specific/aggregate scores and persisted settings.');
})().catch(error=>{console.error(error);process.exitCode=1});
