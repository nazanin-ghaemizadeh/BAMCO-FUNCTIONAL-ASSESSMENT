const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

(async()=>{
  const w=new JSDOM('<main></main>',{runScripts:'outside-only',url:'https://test.invalid/'}).window;
  const d=w.document, host=d.querySelector('main');
  const get=selector=>d.querySelector(selector);
  const count=selector=>d.querySelectorAll(selector).length;
  const change=(selector,value)=>{
    const field=get(selector);field.value=value;field.dispatchEvent(new w.Event('change'));
  };
  for (const file of ['dropdowns.js','weighting-results.js']) w.eval(fs.readFileSync(file,'utf8'));
  const jobs=[];
  w.Worker=class {
    constructor(url){assert.equal(url,'./bayes-bwm.js');jobs.push(this)}
    postMessage(data){this.job=JSON.parse(JSON.stringify(data))}
    terminate(){this.stopped=true}
    respond(result){this.onmessage({data:{id:this.job.id,result}})}
  };
  const full={best:0,worst:1,bo:[1,3],ow:[3,1]};
  const draft={...full,bo:[1,null]};
  const reverse={best:1,worst:0,bo:[4,1],ow:[1,4]};
  const rows=[
    {id:'a',name:'Alex',respondent:1,forms:{0:full,1:draft}},
    {id:'b',name:'Bea',respondent:2,forms:{0:reverse,1:full}},
    {id:'c',name:'Cam',respondent:3,forms:{0:full}},
    {id:'d',name:'Dana',respondent:4,forms:{0:draft}}
  ];
  const result={
    weights:[.6,.4],intervals:[[.3,.8],[.2,.7]],overlap:[[1,.62],[.62,1]],probability:[[.5,.75],[.25,.5]],
    densities:[0,1].map(n=>Array.from({length:201},(_,i)=>(n?200-i:i)/100)), diagnostics:{converged:true}
  };
  w.BAMCO_BAYES_RESULTS.mount(host,{
    rows,li:1,workerUrl:'./bayes-bwm.js',groupTitle:g=>['Main','Safety','Comfort'][g],
    items:g=>g?['A','B']:['Safety','Comfort'],weightChart:()=>d.createElement('div')
  });
  const run=get('.bw-bayes-run');
  assert.equal(count('[name=bw-expert]'),3);
  assert.deepEqual([...d.querySelectorAll('.bw-bayes-person')].map(e=>e.textContent.trim()),['Alex','Bea','Cam']);
  assert(!get('.bw-bayes-classic,.bw-bayes-id'));
  assert.equal(count('[name=bw-group] option'),3);
  assert(run.disabled);
  get('[name=bw-expert][value=a]').click();run.click();
  assert.deepEqual(jobs[0].job.judgments,[{best:full.bo,worst:full.ow}]);
  get('[name=bw-mode][value=group]').click();
  assert(jobs[0].stopped);
  jobs[0].respond(result);
  assert(!get('.bw-density-plot'));
  get('[name=bw-expert][value=b]').click();
  assert(run.disabled);
  get('[name=bw-expert][value=c]').click();run.click();
  assert.deepEqual(jobs[1].job.judgments,[{best:reverse.bo,worst:reverse.ow},{best:full.bo,worst:full.ow}]);
  jobs[1].respond(result);
  assert(jobs[1].stopped);
  assert(get('.bw-density-shared'));
  const yLabel=get('.bw-density-y-title');
  assert.equal(yLabel.textContent,'Density');
  assert.match(yLabel.getAttribute('transform'),/rotate\(-90\)$/);
  assert(!get('.bw-bayes-caption'));
  assert.equal(get('.bw-bayes-shared strong').textContent,'62%');
  assert.equal(get('.bw-bayes-greater strong').textContent,'75%');
  // Both visible dropdowns must allow the same criterion, with no automatic swap.
  const second=get('[name=bw-second]').closest('.vehicle-dropdown');
  const same=second.querySelector('button[role=option][data-value="0"]');
  assert(!same.disabled);
  same.click();
  assert.equal(get('[name=bw-first]').value,'0');
  assert.equal(get('[name=bw-second]').value,'0');
  assert.equal(get('.bw-bayes-shared strong').textContent,'100%');
  assert.equal(get('.bw-bayes-greater strong').textContent,'0%');
  change('[name=bw-second]','1');
  change('[name=bw-first]','1');
  assert.equal(get('[name=bw-second]').value,'1');
  assert.equal(get('.bw-bayes-shared strong').textContent,'100%');
  assert.equal(get('.bw-bayes-greater strong').textContent,'0%');
  change('[name=bw-second]','0');
  assert.equal(get('[name=bw-second]').value,'0');
  assert.equal(get('.bw-bayes-greater strong').textContent,'25%');
  change('[name=bw-group]','2');
  assert(!get('.bw-density-plot'));
  assert.equal(count('[name=bw-expert]'),0);assert(run.disabled);
  change('[name=bw-group]','1');
  assert.equal(count('[name=bw-expert]'),1);assert(run.disabled);
  get('[name=bw-mode][value=single]').click();get('[name=bw-expert][value=b]').click();
  run.click();jobs[2].onerror();
  assert(jobs[2].stopped && !run.disabled);
  run.click();
  assert.deepEqual(jobs[3].job.judgments,[{best:full.bo,worst:full.ow}]);
  assert(!('main' in jobs[3].job || 'parentIndex' in jobs[3].job));
  jobs[3].respond(result);
  assert(!get('.bw-bayes-global,.bw-bayes-caption'));
  assert(get('.bw-density-plot'));
  get('[name=bw-mode][value=group]').click();change('[name=bw-group]','0');
  get('.bw-bayes-all').click();
  assert.equal(count('[name=bw-expert]:checked'),3);
  run.click();host.remove();await new Promise(r=>setTimeout(r,0));
  assert(jobs[4].stopped);
  w.close();
  console.log('PASS individual/group selection, completed sections, cancellation, overlap, self-comparison and vertical density axis.');
})().catch(error=>{console.error(error);process.exitCode=1});
