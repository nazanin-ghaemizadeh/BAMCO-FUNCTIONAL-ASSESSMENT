const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
require('../bayes-bwm.js');

(async () => {
  const w = new JSDOM('<main></main>', {url:'https://example.test/?view=weighting',runScripts:'outside-only'}).window;
  const d = w.document;
  w.scrollTo = () => {};
  for (const file of ['weighting-policy.js','weighting-catalog.js','weighting-content.js','weighting-results.js','weighting-consistency.js','weighting.js']) w.eval(fs.readFileSync(file,'utf8'));
  // Use the real solver on the synthetic forms, with short chains for UI coverage.
  let latest;
  w.Worker=class {
    postMessage({id,judgments}){
      latest=BayesBwm.solve(structuredClone(judgments),{draws:200,warmup:60});
      queueMicrotask(()=>this.onmessage({data:{id,result:latest}}));
    }
    terminate(){}
  };
  const catalog = w.BAMCO_WEIGHTING_CATALOG;
  assert.equal(catalog.length,15);
  assert.equal(catalog.reduce((n,c)=>n+c.items.length,0),131);
  for(const file of ['weighting.js','weighting-catalog.js','weighting-content.js']){
    assert(!/[ۀةەھہۃۂﻩﻪﻫﻬ]|ه\u0654/.test(fs.readFileSync(file,'utf8')),file);
  }
  const expectedSizes = catalog.map(c=>c.items.length);
  const sql = fs.readFileSync('database/assessment-weighting.sql','utf8');
  assert(sql.includes('array['+[15,...expectedSizes].join(',')+']'));
  const sets = new Map();
  const panels = new Map();
  async function requestRpc(name, {operation,args}={}) {
    if(name==='bamco_weighting_policy')return {data:{definition:{mode:'equal'},revision:0,canEdit:false,experts:null,effective:{mode:'equal',weights:{}}}};
    if (operation==='list_invites')return {data:[]};
    if (operation==='create') {
      panels.set(args.panel,args.manager);
      sets.set(args.id,{id:args.id,panel:args.panel,key:args.key,respondent:sets.size+1,profile:structuredClone(args.profile),forms:{},weights:{},analyses:{}});
    }
    if(operation==='list_subcriteria')return {data:[...sets.values()].filter(r=>!r.is_example && (w.BAMCO_PORTAL?.user?.admin || args.keys[r.id]===r.key)).map(r=>({...r,name:r.profile.name,revision:'v1',completed:catalog.filter((_,i)=>r.weights[i+1]).length}))};
    if(operation==='bayes_inputs'){
      return {data:[...sets.values()].filter(r=>!r.is_example && Object.keys(r.weights).length &&
        (args.keys[r.id]===r.key || args.managers[r.panel]===panels.get(r.panel) && panels.has(r.panel)))
        .map(r=>({id:r.id,name:r.profile.name,respondent:r.respondent,
          forms:Object.fromEntries(Object.entries(r.forms).filter(([g])=>g in r.weights))}))};
    }
    const rec=sets.get(args.id);
    assert(rec&&(w.BAMCO_PORTAL?.user?.admin || args.key===rec.key));
    if(operation==='delete'){assert.equal(args.revision,'v1');sets.delete(args.id);return {data:{id:args.id}}}
    if(operation==='save_subcriteria'||operation==='save'){
      assert(operation==='save'?args.group===0:args.group>0&&args.group<=15);
      assert.equal(JSON.stringify(args.previous),JSON.stringify(rec.forms[args.group]||null));
      rec.forms[args.group]=structuredClone(args.form);
      const f=args.form;
      if(f.bo.every(x=>x!==null)&&f.ow.every(x=>x!==null)){
        rec.weights[args.group]=f.bo.map(()=>1/f.bo.length);
        rec.analyses[args.group]={epsilon:0,xi:0,ci:0.44,linearCR:0,nonlinearCR:0,intervals:f.bo.map(()=>[1/f.bo.length,1/f.bo.length])};
      }
    }
    return {data:structuredClone(rec)};
  }
  const mount=()=>w.BAMCO_WEIGHTING.mount(d.querySelector('main'),{language:'fa',requestRpc,home(){}});
  const byText=(sel,t)=>[...d.querySelectorAll(sel)].find(b=>b.textContent===t);
  const wait=()=>new Promise(resolve=>setTimeout(resolve,0));
  const sprite = new w.DOMParser().parseFromString(fs.readFileSync('assets/weighting-sections.svg','utf8'),'image/svg+xml');
  assert(!sprite.querySelector('parsererror'));
  const artwork = selector=>[...d.querySelectorAll(selector)].map(card=>{
    const image=card.querySelector('.gate-illustration img');
    if(image){const url=new URL(image.src);assert.equal(url.pathname,'/assets/consistency-mascot.webp');assert.equal(url.searchParams.get('v'),'qa');assert.equal(image.alt,'');return 'consistency'}
    const ref=card.querySelector('.gate-illustration svg use').getAttribute('href');
    const url=new URL(ref,w.location.href),symbol=sprite.getElementById(url.hash.slice(1));
    assert.equal(url.pathname,'/assets/weighting-sections.svg');
    assert.equal(url.searchParams.get('v'),'qa');
    assert.equal(symbol?.getAttribute('viewBox'),'0 0 160 128');
    return symbol.id;
  });
  w.BAMCO_RELEASE={asset:file=>file+'?v=qa'};
  mount();assert.equal(d.querySelectorAll('.bw-tile').length,3);
  assert.deepEqual(artwork('.bw-tile'),['forms','results','consistency']);
  d.querySelectorAll('.bw-tile')[2].click();await wait();assert(d.querySelector('.bw-consistency .bw-status'));
  d.querySelector('.assessment-back-action').click();await wait();
  d.querySelector('.bw-tile').click();await wait();d.querySelector('.assessment-page-toolbar .bw-new-form').click();
  assert(d.querySelector('.bw-guide[open]'));
  const name=d.querySelector('.bw-fields input');name.value='QA';name.dispatchEvent(new w.Event('input'));
  d.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));await wait();
  assert.deepEqual([...d.querySelectorAll('.bw-group-tile strong')].map(x=>x.textContent),Array.from(catalog,x=>x.title[0]));
  assert.equal(new Set(artwork('.bw-group-tile')).size,catalog.length);
  delete w.BAMCO_RELEASE;
  const id=[...sets.keys()][0];
  function nav(route) {w.history.pushState(null,'','#'+route);mount()}
  for(let g=1;g<=15;g++){
    const n=expectedSizes[g-1];
    d.querySelectorAll('.bw-group-tile')[g-1].click();await wait();
    assert.equal(d.querySelectorAll('input[name=best]').length,n);
    const definitions=[...d.querySelectorAll('.bw-definitions tbody tr')];
    assert.equal(definitions.length,n);
    definitions.forEach((row,i)=>{
      const item=catalog[g-1].items[i];
      const translations=catalog[g-1].definitions[item[0]];
      assert.equal(translations.length,3);
      assert(translations.every(description=>description.trim().length>10));
      assert.deepEqual([...row.cells].slice(1).map(cell=>cell.textContent),[item[0],translations[0]]);
    });
    assert(!/\b(?:C|SC)\d/.test(d.querySelector('main').textContent));
    if(g===1){
      const observed=[...d.querySelectorAll('input[name=best]')].map(r=>r.parentNode.textContent);
      assert.deepEqual(observed,Array.from(catalog[0].items,s=>s[0]));
    }
    const select=(key,i)=>d.querySelector('input[name="'+key+'"][value="'+i+'"]').click();
    select('best',0);select('worst',n-1);
    assert(d.querySelector('input[name=bo-0][value="1"]').disabled);
    select('bo-'+(n-1),2);assert(d.querySelector('input[name=ow-0][value="2"]').checked);
    if(g===1){
      byText('button','ذخیره').click();await wait();
      assert.equal(d.querySelector('.bw-group-tile .gate-cta').textContent,'در حال تکمیل');
      d.querySelector('.bw-group-tile').click();await wait();assert(d.querySelector('input[name=ow-0][value="2"]').checked);
      select('bo-1',5);byText('button','بازگشت').click();await wait();d.querySelector('.bw-group-tile').click();await wait();
      assert(!d.querySelector('input[name=bo-1][value="5"]').checked);
    }
    for(let j=1;j<n-1;j++){select('bo-'+j,1);select('ow-'+j,2)}
    byText('button','ذخیره').click();await wait();
    assert.equal(w.location.hash,'#e/'+id);
  }
  assert.equal(Object.keys(sets.get(id).weights).length,15);
  // Main criteria use the historic group 0 in addition to the 15 local groups.
  assert.equal(d.querySelector('progress').max,16);
  assert.equal(d.querySelector('progress').value,15);
  d.querySelector('.bw-main-tile').click();await wait();
  assert.equal(w.location.hash,'#e/'+id+'/g/0');
  assert.equal(d.querySelectorAll('input[name=best]').length,15);
  d.querySelector('input[name=best][value="0"]').click();
  d.querySelector('input[name=worst][value="14"]').click();
  for(let i=1;i<15;i++)d.querySelector('input[name=bo-'+i+'][value="2"]').click();
  for(let i=1;i<14;i++)d.querySelector('input[name=ow-'+i+'][value="1"]').click();
  byText('button','ذخیره').click();await wait();
  assert.equal(d.querySelector('progress').value,16);
  assert.equal(sets.get(id).weights[0].length,15);
  assert.equal(w.location.hash,'#e/'+id);
  nav('e/'+id+'/g/5');await wait();
  assert(!d.querySelector('.bw-pie-legend,.bw-selection,.bw-metrics'));
  assert(!d.querySelector('main').textContent.includes('نتیجه‌ی آخرین پاسخ‌های ذخیره‌شده'));
  assert(d.querySelector('input[name=best][value="0"]').checked);
  // Legacy bookmarks must land on the Bayesian view, with no second results UI.
  nav('classic');await wait();
  assert.equal(w.location.hash,'#results');
  assert(!d.querySelector('.bw-bayes-classic,.bw-result-filters,.bw-expert-editor'));
  assert(!d.querySelector('.bw-metrics,.bw-selection,.bw-bounds,table'));
  assert(!d.querySelector('main').textContent.includes('آزمایشی'));
  assert.equal(d.querySelectorAll('select[name=bw-group] option').length,16);
  function selectGroup(i){
    const select=d.querySelector('select[name=bw-group]');
    select.value=String(i);select.dispatchEvent(new w.Event('change'));
    if(i)assert(select.selectedOptions[0].textContent.includes(catalog[i-1].title[0]));
  }
  async function renderPie(n){
    const run=d.querySelector('.bw-bayes-run');
    assert(!run.disabled);
    run.click();await wait();
    assert.equal(d.querySelectorAll('.bw-pie-figure path').length,n);
    assert(!d.querySelector('.bw-bayes-caption,.bw-bayes-global'));
    const keys=d.querySelectorAll('.bw-slice-key');
    const ranked=latest.weights.map((_,i)=>i).sort((a,b)=>latest.weights[b]-latest.weights[a]);
    const pct=v=>v.toLocaleString('fa-IR',{style:'percent',maximumFractionDigits:2});
    assert.equal(keys.length,n);
    keys.forEach((key,position)=>{
      const index=ranked[position];
      const value=key.querySelector('bdi'),interval=key.querySelector('.bw-bayes-interval');
      assert.equal(value.textContent,pct(latest.weights[index]));
      assert(!key.querySelector('.bw-bayes-arrow'));assert.equal(value.nextElementSibling,interval);
      assert(value.compareDocumentPosition(interval)&w.Node.DOCUMENT_POSITION_FOLLOWING);
      assert(!key.children[1].contains(interval),'The interval should be next to the weight, outside the title');
      for(const bound of latest.intervals[index])assert(interval.textContent.includes(pct(bound)));
    });
    keys[1].click();
    assert.equal(keys[1].getAttribute('aria-pressed'),'true');
    assert.equal(d.querySelector('.bw-pie-center strong').textContent,keys[1].querySelector('bdi').textContent);
  }
  for(let i=0;i<=15;i++){
    selectGroup(i);
    d.querySelector('[name=bw-expert]').click();
    await renderPie(i?expectedSizes[i-1]:15);
  }
  const other={...sets.get(id),id:'second',profile:{name:'QA 2'},respondent:24,
    forms:{11:{best:1,worst:0,bo:[3,1],ow:[1,3]}},weights:{11:[.25,.75]}};
  sets.set(other.id,other);
  sets.set('example',{...other,id:'example',is_example:true});
  sets.set('empty',{...other,id:'empty',weights:{},forms:{}});
  w.localStorage.setItem('bamco-bwm-v1:edit/empty',JSON.stringify(other.key));
  nav('results');await wait();
  selectGroup(11);
  assert.deepEqual([...d.querySelectorAll('.bw-bayes-person')].map(e=>e.textContent.trim()),['QA','QA 2']);
  d.querySelector('[name=bw-expert][value=second]').click();
  await renderPie(2);
  assert(latest.weights[1]>latest.weights[0]);
  selectGroup(1);
  assert(!d.querySelector('[name=bw-expert][value=second]'));
  assert(!d.querySelector('.bw-pie-figure'));
  selectGroup(11);d.querySelector('[name=bw-expert][value=second]').click();
  await renderPie(2);
  const beforeReview=JSON.stringify([...sets]);
  nav('consistency');await wait();assert(d.querySelector('.bw-consistency'));
  assert.equal(d.querySelector('[data-consistency-expert]').options.length,3,'completed, partial and empty respondents, without samples');
  assert.equal(JSON.stringify([...sets]),beforeReview,'consistency review never changes comparisons or weights');
  for(const key of ['second','empty','example'])sets.delete(key);
  nav('forms');await wait();assert(d.querySelector('.bw-issue'));
  w.confirm=()=>false;byText('button','حذف').click();await wait();assert.equal(sets.size,1);
  w.confirm=()=>true;byText('button','حذف').click();await wait();assert.equal(sets.size,0);
  assert.equal(d.querySelector('.assessment-row'),null);
  nav('classic');await wait();assert.equal(d.querySelector('.bw-pie-figure'),null);
  nav('sample');await wait();
  assert.equal(w.location.hash,'#results');
  assert(!d.querySelector('main').textContent.includes('نمونه'));
  // A manager on a fresh browser must see and open responses saved elsewhere.
  const remoteId=w.crypto.randomUUID();
  sets.set(remoteId,{...other,id:remoteId,invited:true,forms:{11:{best:0,worst:1,bo:[1,3],ow:[3,1]}},analyses:{}});
  w.localStorage.clear();
  w.BAMCO_PORTAL={user:{id:'manager-account',admin:true}};
  nav('forms');await wait();
  assert.equal(d.querySelector('.bw-invite-origin').textContent,'ثبت از طریق لینک خبرگان');
  assert.equal(d.querySelector('progress').value,1);
  byText('button','باز کردن').click();await wait();
  assert.equal(w.location.hash,'#e/'+remoteId);
  assert.equal(d.querySelector('progress').value,1);
  d.querySelectorAll('.bw-group-tile')[10].click();await wait();
  assert(d.querySelector('input[name=best][value="0"]').checked);
  w.close();console.log('PASS questionnaire creation, 15 subcriterion groups, drafts, exact saves, pie selections and deletion.');
})().catch(e=>{console.error(e);process.exitCode=1});
