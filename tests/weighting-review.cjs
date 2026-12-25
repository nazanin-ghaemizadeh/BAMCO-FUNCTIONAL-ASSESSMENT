const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

async function questionnaire(language, invited, readOnly){
  const id='22222222-2222-4222-8222-222222222222', key='a'.repeat(64);
  const guest=invited?{panel:'11111111-1111-4111-8111-111111111111',invite:'b'.repeat(64)}:null;
  const url='https://example.test/assessment/'+(guest?'expert.html#invite/'+guest.panel+'/'+guest.invite+'/':'?view=weighting#')+'e/'+id;
  const w=new JSDOM('<main></main>',{url,runScripts:'outside-only'}).window;
  const d=w.document,get=q=>d.querySelector(q),all=q=>d.querySelectorAll(q);
  const tick=()=>new Promise(resolve=>setTimeout(()=>setTimeout(resolve,0),0));
  const select=(name,value)=>get('input[name="'+name+'"][value="'+value+'"]').click();
  w.scrollTo=()=>{};
  w.HTMLElement.prototype.scrollIntoView=function(){this.dataset.jumped='yes'};
  if(guest){
    const prefix='bamco-bwm-guest:'+guest.panel+':';
    w.localStorage.setItem(prefix+'respondent',JSON.stringify(id));
    w.localStorage.setItem(prefix+'edit/'+id,JSON.stringify(key));
  }
  for(const file of ['weighting-catalog','weighting-content','weighting-results','weighting-consistency','weighting-review','weighting'])
    w.eval(fs.readFileSync(file+'.js','utf8'));
  const original={best:0,worst:2,bo:[1,2,6],ow:[6,4,1]};
  const rec={id,readOnly,profile:{name:'Example'},forms:{7:structuredClone(original)},weights:{7:[.6,.3,.1]}};
  const calls=[];
  const requestRpc=async (name,{operation,args})=>{
    calls.push(operation);
    if(guest)assert.equal(args.key,key);
    assert.equal(args.id,id);
    if(operation==='open')return {data:structuredClone(rec)};
    assert(!readOnly);
    assert.equal(operation,'save_subcriteria');
    assert.equal(args.group,7);
    assert.deepEqual(structuredClone(args.previous),original);
    rec.forms[7]=structuredClone(args.form);
    return {data:{id}};
  };
  w.BAMCO_WEIGHTING.mount(get('main'),{language,guest,requestRpc});
  await tick();
  assert.equal(all('.wr-summary .wr-section').length,1);
  get('.wr-summary summary').click();get('.wr-section').click();await tick();
  assert.equal(all('.wr-mark').length,2);
  assert(get('.wr-target[data-jumped] input[name="bo-1"]'));
  get('.wr-rail .wr-ref[data-side=ow]').click();
  assert(get('.wr-target input[name="ow-1"]'));
  get('.wr-rail .wr-open').click();
  assert(get('.wr-panel[open] .wr-local'));
  assert(get('.wr-explain bdi').textContent.includes('≠'));
  assert.deepEqual(rec.forms[7],original);
  assert.deepEqual(calls,['open','open']);
  if(readOnly){
    assert(!get('.bw-ratings input:not(:disabled)'));
    assert(!get('.assessment-create-action'));
  }else{
    select('bo-1',7);
    assert(get('.wr-tabs .wr-bounds'));
    assert.match(get('.wr-panel summary bdi').textContent,/—/,'An invalid CR is not zero');
    assert(get('.wr-over'));
    get('.wr-tabs .wr-order').click();
    assert(get('.wr-issue strong').textContent.includes('↔'));
    get('.wr-issue .wr-ref').click();
    assert(get('.wr-target input:not(:disabled)'));
    select('bo-1',2);
    select('ow-1',3);
    assert(get('.wr-rail[data-state=clear]'));
    assert(!get('.wr-rail .wr-open'));
    assert.deepEqual(rec.forms[7],original,'Review actions must leave the saved copy intact');
    assert.deepEqual(calls,['open','open']);
    get('.assessment-create-action').click();await tick();
    assert.deepEqual(calls,['open','open','save_subcriteria','open']);
    assert.deepEqual(rec.forms[7].ow,[6,3,1]);
    assert(!get('.wr-summary'));
    get('.bw-group-tile').click();await tick();
    assert(!get('.wr-rail'));
    select('best',0);select('worst',7);
    assert(get('.wr-rail[data-state=draft]'));
    get('.wr-rail .wr-open').click();
    assert(get('.wr-target input[name="bo-1"]'));
    select('best',1);
    assert.equal(all('.wr-mark').length,0);
    assert(get('.wr-rail[data-state=draft]'));
    assert.equal(calls.filter(x=>x.startsWith('save')).length,1);
  }
  w.close();
}

async function reportNavigation(){
  const w=new JSDOM('<main></main>',{url:'https://example.test/?view=weighting#consistency',runScripts:'outside-only'}).window;
  const d=w.document,get=q=>d.querySelector(q);
  const tick=()=>new Promise(resolve=>setTimeout(()=>setTimeout(resolve,0),0));
  w.scrollTo=()=>{};
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  for(const name of ['dropdowns','weighting-catalog','weighting-content','weighting-results','weighting-board',
    'weighting-review','weighting-consistency','weighting'])w.eval(fs.readFileSync(name+'.js','utf8'));
  const rows=['Reader','Writer'].map((name,i)=>({name,id:'11111111-2222-4333-8444-55555555555'+i,
    readOnly:i===0,forms:{7:{best:0,worst:2,bo:[1,2,6],ow:[6,i?4:3,1]}}}));
  const calls=[];
  const requestRpc=async (name,{operation,args})=>{
    calls.push(operation);
    if(operation==='list_subcriteria')return {data:rows.map(({id,name,readOnly})=>({id,name,readOnly}))};
    if(operation==='bayes_inputs')return {data:structuredClone(rows)};
    assert.equal(args.id,rows[1].id);
    if(operation==='open')return {data:structuredClone(rows[1])};
    assert.equal(operation,'save_subcriteria');
    assert.equal(args.group,7);
    assert.deepEqual(structuredClone(args.previous),rows[1].forms[7]);
    rows[1].forms[7]=structuredClone(args.form);
    return {data:{id:args.id}};
  };
  w.BAMCO_WEIGHTING.mount(get('main'),{language:'en',requestRpc});
  await tick();
  const links=[...d.querySelectorAll('.sidebar .cat-item[data-rank-scope]')];
  const art=node=>node.querySelector('svg[aria-hidden=true] use').getAttribute('href').split('#').pop();
  assert.equal(links.length,18);
  assert.equal(new Set(links.map(art)).size,18);
  assert.equal(art(get('[data-rank-scope="7"]')), 'leaf');
  get('[data-rank-scope="7"] .cat-label').click();
  assert.equal(art(get('.wb-toggle')), 'leaf');
  get('[data-medal=gold] .wb-person').click();
  assert(!get('.cc-edit'));
  get('.cc-close').click();
  get('[data-medal=silver] .wb-person').click();
  const labels=[...d.querySelectorAll('.cc-detail-controls .vehicle-dropdown-trigger span:first-child')].map(e=>e.textContent);
  assert.deepEqual(labels,['Writer',w.BAMCO_WEIGHTING_CATALOG[6].title[1]]);
  get('.cc-jump').click();await tick();
  assert(get('.wr-mark input[name="bo-1"]'));assert(get('.wr-mark input[name="ow-1"]'));
  get('input[name="ow-1"][value="3"]').click();
  assert.deepEqual(calls,['bayes_inputs','list_subcriteria','open']);
  get('.assessment-create-action').click();await tick();
  assert.equal(get('.wb-link[aria-pressed=true]').dataset.rankScope,'7');
  assert.equal(rows[1].forms[7].ow[1],3);
  assert.equal(d.querySelectorAll('[data-medal=gold] .wb-person').length,2);
  assert.deepEqual(calls,['bayes_inputs','list_subcriteria','open','save_subcriteria','bayes_inputs','list_subcriteria']);
  w.close();
}

(async()=>{
  await reportNavigation();
  await questionnaire('fa',true,false);
  await questionnaire('en',false,false);
  await questionnaire('zh',false,true);
  console.log('PASS guided review for guests, staff and read-only users; live diagnostics and explicit saves.');
})().catch(err=>{console.error(err);process.exitCode=1});
