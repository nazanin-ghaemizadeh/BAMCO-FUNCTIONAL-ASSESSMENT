const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = f=>fs.readFileSync(f,'utf8');
const bank = new Map();
let simulatedFailure;
async function until(check){
  for(let i=0;i<120;i++){
    if(check())return;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.fail('Timed out waiting for '+check);
}

function page(caseView=false,grants=['settings-equipment','settings-custom']){
  const path=caseView?'case.html':'index.html';
  const url='https://example.test/'+path+(caseView?'?id=test':'?view=settings-equipment');
  const w=new JSDOM(read(path),{url,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new VirtualConsole()}).window;
  const d=w.document;
  w.structuredClone=structuredClone;
  w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  w.fetch=async()=>({ok:true,json:async()=>JSON.parse(read('release.json'))});
  const append=d.head.append.bind(d.head);
  d.head.append=(...nodes)=>{
    append(...nodes);
    for(const node of nodes)if(node.tagName==='SCRIPT')queueMicrotask(()=>{
      w.eval(read(new URL(node.src).pathname.slice(1)));node.onload();
    });
  };
  new w.MutationObserver(changes=>{
    for(const {target} of changes)if(target.matches('link[data-style][href]'))target.onload();
  }).observe(d.head,{subtree:true,attributes:true,attributeFilter:['href']});
  require('./portal-fixture.cjs')(w,grants);
  const rpc=w.BAMCO_PORTAL.rpc;
  const row={id:'test',title:'QA',assessment_type:'drive',status:'active',revision:1,snapshot:{missions:{}}};
  w.BAMCO_PORTAL.rpc=async(name,body)=>{
    if(name==='bamco_assessment'){
      assert(caseView);
      if(body.operation==='open')return {data:structuredClone(row)};
      assert.equal(body.operation,'save');
      row.snapshot=structuredClone(body.args.snapshot);
      return {data:{revision:++row.revision}};
    }
    if(name!=='bamco_equipment_bank')return rpc(name,body);
    if(body.operation==='list')return {data:structuredClone([...bank.values()])};
    assert(grants.includes('settings-equipment'));assert.equal(body.operation,'save');
    if(simulatedFailure){const response=simulatedFailure;simulatedFailure=null;return response}
    const args=structuredClone(body.args);
    const id=args.id||'A1000',revision=bank.get(id)?.revision||0;
    if(revision!==args.revision)return {data:{conflict:true}};
    const data={...args,id,revision:revision+1};
    bank.set(id,data);return {data};
  };
  for(const script of [...d.scripts])if(script.id!=='portal-runtime')w.eval(script.textContent);
  const find=s=>d.querySelector(s);
  function set(selector,value){
    const el=find(selector);assert(el,selector);el.value=value;
    el.dispatchEvent(new w.Event(el.type==='search'?'input':'change',{bubbles:true}));
  }
  const action=(key,host=d)=>{
    const el=host.querySelector('[data-eb-action="'+key+'"]');assert(el,key);el.click();
  };
  return {w,d,find,set,action,row};
}

(async()=>{
  const {w,d,find,set,action}=page();
  await until(()=>find('[data-eb-action="create"]'));
  const store=w.BAMCO_EQUIPMENT_STORE;
  assert.equal(store.items().length,766);
  assert.equal(store.categories().length,55);
  assert.equal(find('.equipment-bank h1').textContent,'آپشن‌ها و اکسسوری‌ها');
  const article=id=>find('article[data-equipment-id="'+id+'"]');
  const saved=()=>until(()=>!find('.eb-dialog[open]'));
  const filter=value=>set('[data-filter="query"]',value);
  const checkCard=id=>{
    assert(article(id));
    assert(!article(id).textContent.includes(id));
    assert(!article(id).querySelector('.eb-id'));
  };
  const checkFields=()=>{
    const form=find('.eb-dialog form');
    assert.deepEqual([...form.querySelectorAll('input[name],select[name]')].map(e=>e.name),['kind','groupId','fa']);
    assert.doesNotMatch(form.textContent,/نام انگلیسی|نام چینی/);
    assert(form.querySelector('[name=fa]').required);
  };
  checkCard('F001');
  const translations=Array.from(store.items()[0].name).slice(1);
  action('next');assert(!article('F001'));action('previous');assert(article('F001'));
  filter('F۰۰۱');assert(article('F001'));
  action('edit',article('F001'));
  checkFields();
  const fa='.eb-dialog [name="fa"]';
  set(fa,'نمونه ویرایش فارسی');
  simulatedFailure={data:{conflict:true}};
  action('save');await until(()=>find('[data-eb-action="reload"]:not([hidden])'));
  action('reload');await until(()=>find(fa)?.value===store.items()[0].name[0]);
  set(fa,'نمونه ویرایش فارسی');action('save');await saved();
  assert.equal(bank.get('F001').revision,1);
  assert.equal(bank.get('F001').name[0],'نمونه ویرایش فارسی');
  assert.deepEqual(bank.get('F001').name.slice(1),translations);
  action('clearFilters');
  set('[data-filter=kind]','A');action('create');
  checkFields();
  assert.equal(find('[name=kind]').value,'A');
  assert.equal(find('[name=groupId]').value,'A001');
  const title='نمونه <i>تجهیز</i>';
  set(fa,title);simulatedFailure={data:{duplicate:true}};action('save');
  await until(()=>find('.eb-dialog .qb-error')?.textContent);
  assert.equal(find(fa).value,title);
  simulatedFailure={error:Error('offline')};action('save');
  await until(()=>!find('[data-eb-action="save"]').disabled);
  assert.equal(find(fa).value,title);
  action('save');await saved();checkCard('A1000');
  assert.deepEqual(bank.get('A1000').name,[title,'','']);
  assert(article('A1000').textContent.includes(title));assert(!article('A1000').querySelector('i'));
  action('edit',article('A1000'));
  set('[name=kind]','F');assert.equal(find('[name=groupId]').value,'F001');
  action('save');await saved();
  assert.equal(bank.get('A1000').groupId,'F001');
  action('clearFilters');filter('A1000');
  // Another tab, with only case permission, consumes the newly published catalog.
  const vehicle=page(true,['active','equipment','equipment-custom','settings-custom']);
  await until(()=>vehicle.find('[data-open=equipment]'));
  vehicle.find('[data-open=equipment]').click();
  const control=()=>vehicle.find('[data-eq-id="A1000"][value=present]');
  await until(control);
  assert(vehicle.find('[data-eq-item="A1000"]').textContent.includes(title));
  assert(vehicle.find('[data-eq-section=F001] [data-eq-item="A1000"]'));
  control().click();
  await until(()=>vehicle.row.snapshot.missions['equipment:general']?.A1000==='present');
  assert.equal(vehicle.w.BAMCO_EQUIPMENT.report()[0].rows[0][2],title);
  await assert.rejects(vehicle.w.BAMCO_EQUIPMENT_STORE.save(bank.get('A1000')),/Forbidden/);
  action('delete',article('A1000'));action('cancel');assert(!bank.get('A1000').deleted);
  action('delete',article('A1000'));action('confirm');await saved();assert(!article('A1000'));
  assert(bank.get('A1000').deleted);
  await vehicle.w.BAMCO_EQUIPMENT_STORE.load();
  assert.equal(vehicle.w.BAMCO_EQUIPMENT.report()[0].rows[0][2],title);
  assert(!vehicle.w.BAMCO_EQUIPMENT.dashboard().includes('<i>'));
  const app=vehicle.w.BAMCO_ASSESSMENT;
  app.open(vehicle.row.snapshot,()=>{},false,k=>k==='equipment','drive');
  if(!control())vehicle.find('[data-open=equipment]').click();
  assert(control().checked);assert(vehicle.find('[data-eq-item="A1000"] .eq-archived'));
  assert(vehicle.find('[data-eq-id="A1000"][value=required]').disabled);
  control().click();assert(!control());
  set('[data-filter=state]','deleted');assert(article('A1000'));
  action('restore',article('A1000'));action('confirm');await saved();
  assert(!bank.get('A1000').deleted);assert(!article('A1000'));
  action('back');assert.equal(d.querySelectorAll('.settings-grid button').length,1);
  d.querySelector('.settings-grid button').click();
  await until(()=>article('A1000'));assert.equal(store.items().length,767);
  vehicle.w.close();w.close();
  console.log('PASS equipment bank: delegated access, add/edit, retries, conflict, move, case save, archive, historical report and restore.');
})().catch(err=>{console.error(err);process.exit(1)});
