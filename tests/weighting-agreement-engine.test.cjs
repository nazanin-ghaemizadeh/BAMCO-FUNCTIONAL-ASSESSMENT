'use strict';
const assert=require('node:assert/strict');
global.window=globalThis;
require('../weighting-results.js');
require('../bayes-bwm.js');
require('../weighting-catalog.js');
require('../weighting-agreement-engine.js');
const {aggregate,run}=BAMCO_AGREEMENT_ENGINE;
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,actual+' ≠ '+expected);
const items=g=>g===0?['a','b','c']:['d','e'];
const panel=(...rows)=>rows.map((row,id)=>({id,name:'Expert '+id,weights:{0:row}}));
const sample=(...rows)=>aggregate(panel(...rows),[0],items);

// Illustrative three-expert panel. Sort the heatmap, item detail and peer means
// by the same rank order, while keeping the input order untouched.
const demo=sample([.6,.25,.15],[.55,.30,.15],[.30,.55,.15]);
near(demo.w,7/9);
near(demo.score,.8);
assert.deepEqual(demo.experts.map(e=>e.id),[1,0,2]);
[.85,.825,.725].forEach((value,i)=>near(demo.experts[i].score,value));
[[1,.95,.75],[.95,1,.70],[.75,.70,1]].forEach((row,i)=>row.forEach((v,j)=>near(demo.matrix[i][j],v)));
const first=demo.sections[0].items[0];
assert.deepEqual(first.weights,[.55,.6,.3]);
assert.deepEqual(first.ranks,[1,1,2]);
near(first.spread,.3);
near(first.peers[0],.45);
near(first.peers[1],.425);
near(first.peers[2],.575);
const same=sample([.8,.15,.05],[.35,.34,.31]);
near(same.w,1);
near(same.score,.55);
assert.deepEqual(same.experts.map(e=>e.rank),[1,1]);
near(sample([.6,.3,.1],[.1,.3,.6]).w,0);
const tied=sample([.4,.4,.2],[.4,.4,.2],[.2,.2,.6]);
near(tied.w,1/9);
assert.deepEqual(tied.sections[0].items[0].ranks,[1.5,1.5,2.5]);
assert.deepEqual(tied.experts.map(e=>e.rank),[1,1,3]);
const flat=Array(3).fill(1/3);
assert.equal(sample(flat,flat).w,null);
near(sample(flat,flat).score,1);
near(sample(flat,[.6,.3,.1]).w,.5);
assert.equal(sample(flat).experts[0].rank,null);
assert.equal(sample().score,null);
const pair=panel([.6,.3,.1],[.1,.3,.6]);
pair.forEach(person=>person.weights[1]=[.5,.5]);
const two=aggregate(pair,[0,1],items);
assert.equal(two.sections[1].w,null);
near(two.w,0);
near(two.score,.75);
near(two.matrix[0][1],.75);

const form=(b=2)=>({best:0,worst:2,bo:[1,b,6],ow:[6,3,1]});
const short={best:0,worst:1,bo:[1,5],ow:[5,1]};
const rows=[
  {id:'a',name:'A',forms:[form(),short]},
  {id:'b',name:'B',forms:[form(4),short]},
  {id:'c',name:'C',forms:[form(8)]},
  {id:'d',name:'Demo',forms:[form(9),short],is_example:true},
];
const input={rows,indices:[0,1],items,workerUrl:'./bayes-bwm.js'};
let running=0, peak=0, requests=0;
class TestWorker {
  constructor(url) {
    this.url=url;
    peak=Math.max(peak,++running);
  }
  postMessage(message) {
    const {id,judgments}=message;
    requests++;
    assert.deepEqual(Object.keys(message).sort(),['id','judgments']);
    assert.equal(judgments.length,1);
    if (this.url==='unresponsive') return;
    queueMicrotask(()=>{
      if (!this.onmessage) return;
      if (this.url==='broken') return this.onerror();
      const result=BayesBwm.solve(judgments);
      if (this.url==='mixed') {
        if (judgments[0].best[1]===2) result.diagnostics.converged=false;
        if (judgments[0].best[1]===4) result.weights[0]=NaN;
      }
      this.onmessage({data:{id,result}});
    });
  }
  terminate() { running--; }
}
global.Worker=TestWorker;

(async()=>{
  const snapshot=JSON.stringify(rows);
  const progress=[];
  const data=await run({...input,onProgress:p=>progress.push(p)});
  assert.equal(JSON.stringify(rows),snapshot);
  assert.equal(requests,3);
  assert.equal(running,0);
  assert.equal(data.experts.length,2);
  assert.equal(data.excluded.length,1);
  assert.deepEqual(data.excluded[0].incomplete,[1]);
  assert.deepEqual(progress.map(p=>p.done),[0,1,2,3]);
  const weights=BayesBwm.solve(BAMCO_BAYES_RESULTS.judgments([rows[0]],0)).weights;
  assert.deepEqual(data.sections[0].items.map(item=>item.weights[0]),weights);
  assert.deepEqual(await run(input),data);
  assert.equal(requests,3);
  const main=await run({...input,indices:[0]});
  assert.equal(main.experts.length,3);
  assert.equal(requests,4);
  rows[0].forms[0]=form(3);
  await run(input);
  assert.equal(requests,5);
  rows[0].forms[0]=form();
  const few=await run({...input,rows:[rows[0],rows[2]]});
  assert.equal(few.w,null);
  assert.equal(few.experts[0].rank,null);
  assert.equal(few.matrix.length,0);
  const mixed=await run({...input,workerUrl:'mixed'});
  assert.deepEqual(mixed.issues.map(x=>[x.id,x.g,x.reason]),[['a',0,'convergence'],['b',0,'error']]);
  assert.equal(mixed.experts.length,0);
  assert.equal((await run({...input,workerUrl:'broken'})).issues.length,4);
  assert.equal(running,0);
  const controller=new AbortController();
  const pending=run({...input,workerUrl:'unresponsive',signal:controller.signal});
  assert.ok(running>0);
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(run({...input,signal:controller.signal}),{name:'AbortError'});
  assert.equal(running,0);

  // The actual catalog has one main section plus one per main criterion.
  const catalog=BAMCO_WEIGHTING_CATALOG;
  const labels=g=>g===0?catalog.map(c=>c.title[0]):catalog[g-1].items.map(c=>c[0]);
  const indices=Array.from({length:catalog.length+1},(_,g)=>g);
  const experts=[2,3,4].map(v=>({id:v,forms:indices.map(g=>{
    const n=labels(g).length;
    const bo=Array(n).fill(v),ow=Array(n).fill(2);
    bo[0]=ow[n-1]=1;
    bo[n-1]=ow[0]=v+3;
    return {best:0,worst:n-1,bo,ow};
  })}));
  const full=await run({...input,indices,rows:experts,items:labels});
  assert.deepEqual(full.issues,[]);
  assert.equal(full.sections.length,16);
  assert.equal(full.sections[0].items.length,15);
  assert.equal(full.sections.slice(1).flatMap(s=>s.items).length,catalog.reduce((sum,c)=>sum+c.items.length,0));
  assert.equal(running,0);
  assert.ok(peak<=4);
  global.Worker=class {constructor(){throw new Error('Blocked')}};
  const failed=await run({...input,workerUrl:'blocked'});
  assert.equal(failed.issues.length,4);
  assert.equal(failed.score,null);
  console.log('Agreement engine tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
