const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const w=new JSDOM('<main></main>',{runScripts:'outside-only',url:'https://example.test/'}).window;
const d=w.document,get=s=>d.querySelector(s),all=s=>d.querySelectorAll(s);
w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
w.HTMLDialogElement.prototype.close=function(){this.open=false};
for(const name of ['weighting-board','weighting-agreement-engine','weighting-agreement'])w.eval(fs.readFileSync(name+'.js','utf8'));
const items=g=>['Air','Power','Fuel'].map(label=>label+' '+g);
const rows=['<img onerror=alert(1)>','Second','Third'].map((name,i)=>{
  const weights=Array(4).fill([[.6,.25,.15],[.55,.30,.15],[.30,.55,.15]][i]);
  return {id:String(i),name,weights};
});
const before=JSON.stringify(rows);
const engine=w.BAMCO_AGREEMENT_ENGINE,mount=w.BAMCO_WEIGHTING_AGREEMENT.mount;
const options={items,groupTitle:g=>'Group '+g,rows,li:1};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const render=async(args={})=>{const off=mount(get('main'),{...options,...args});await settle();return off};
const report=(indices,people=rows)=>({...engine.aggregate(people,indices,items),excluded:[],issues:[]});
(async()=>{
  for(const li of [0,1,2]){
    let visited,called;
    engine.run=async ({indices,onProgress})=>{called=indices;onProgress({done:1,total:2});return report(indices)};
    const off=await render({li,canReview:id=>id==='1',review:(id,g,js)=>{visited={id,g,j:js[0]}}});
    assert.deepEqual([...called],[0,1,2,3]);
    assert.equal(all('.ag-metric').length,3);
    assert(!get('[onerror]'));
    assert.equal(all('.ag-heat').length,6);
    assert.equal(all('.ag-self').length,3);
    assert.equal(get('.ag-person strong').textContent,'Second');
    assert.equal(get('[data-medal=gold] .wb-person').textContent,'Second');
    assert.equal(get('.ag-person bdi').textContent,li===0?'۸۵٪':'85%');
    assert.equal(get('.ag-metric strong').textContent,li===0?'۰٫۷۷۷۸':'0.7778');
    assert.equal(all('.ag-dispute').length,6);
    get('.ag-nav button:last-child').click();
    assert(!get('.ag-nav').textContent.includes('NaN'));
    const search=get('.ag-query');
    search.value='Fuel 3';search.dispatchEvent(new w.Event('input'));
    assert.equal(all('.ag-dispute').length,1);
    get('.ag-dispute').click();
    assert(get('dialog').open);assert.equal(all('.ag-value').length,3);
    assert.equal(all('.ag-value button').length,1);
    get('.ag-value button').click();
    assert.deepEqual(visited,{id:'1',g:3,j:2});
    assert(!get('dialog').open);
    get('.ag-heat').click();
    assert(get('dialog').open);assert.equal(all('.ag-compare').length,4);
    assert.equal(all('.ag-compare button').length,4);
    get('.ag-dialog-head button').click();
    get('[data-medal=bronze] .wb-person').click();
    assert(get('dialog').open);assert(!get('.ag-compare button'));
    get('.ag-dialog-head button').click();
    for(const [key,expected] of [['sub',[1,2,3]],['main',[0]],['2',[2]]]){
      get('[data-rank-scope="'+key+'"]').click();await settle();
      assert.deepEqual([...called],expected);
      assert(get('.ag-heat'));
    }
    off();
  }
  assert.equal(JSON.stringify(rows),before);
  engine.run=async({indices})=>({...report(indices,rows.slice(0,1)),
    excluded:[{id:'4',name:'Partial',completed:3,total:4,incomplete:[2]}],
    issues:[{id:'5',name:'No fit',g:3,reason:'convergence'}]});
  let off=await render();
  assert(get('.ag-empty'));assert(!get('.wb-stage'));assert(!get('.ag-heat'));
  assert.equal(all('.ag-exception').length,2);assert(!get('.ag-exception button'));
  assert.match(get('.ag-fold').textContent,/Convergence/);off();
  const signals=[];
  engine.run=({signal})=>{signals.push(signal);return new Promise(()=>{})};
  off=await render();get('[data-rank-scope=main]').click();
  assert(signals[0].aborted);off();assert(signals[1].aborted);
  w.close();console.log('PASS agreement UI: scopes, ranks, heatmap, search, pager, authorized review, exclusions, cancellation and three languages.');
})().catch(error=>{console.error(error);w.close();process.exitCode=1});
