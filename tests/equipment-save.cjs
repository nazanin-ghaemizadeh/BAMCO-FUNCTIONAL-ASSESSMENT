const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const key = 'equipment:general';
const choices = {F001:'present', F002:'required', F003:'optional'};
const html = fs.readFileSync('case.html','utf8');
const read = file => fs.readFileSync(file,'utf8');
async function until(check) {
  for(let i=0;i<200;i++){
    if(check())return;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.fail('Timed out waiting for '+check);
}

// Keep the stored case independent of the page, including across reloads.
function server() {
  const row={id:'veh',title:'QA',assessment_type:'drive',status:'active',revision:1,
    snapshot:{setupComplete:true,missions:{}}};
  const calls=[];
  return {row,calls,mode:'ok',async request({operation,args}){
    calls.push(operation);
    if(operation==='open'){
      const data=structuredClone(row);
      if(this.mode==='hidden')delete data.snapshot.missions[key];
      return {data};
    }
    if(operation!=='save'||this.mode==='denied')return {error:{code:'42501'}};
    if(args.revision!==row.revision)return {data:null};
    row.snapshot=structuredClone(args.snapshot);
    if(this.mode==='stripped')delete row.snapshot.missions[key];
    return {data:{revision:++row.revision}};
  }};
}

async function open(db,grants,{blocked=false}={}) {
  const url='https://example.test/case.html?id=veh'+(blocked?'#equipment':'');
  const w=new JSDOM(html,{url,runScripts:'outside-only',
    pretendToBeVisual:true,virtualConsole:new VirtualConsole()}).window;
  const d=w.document;
  w.structuredClone=structuredClone;
  w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async()=>({ok:true,json:async()=>JSON.parse(read('release.json'))});
  const append=d.head.append.bind(d.head);
  d.head.append=(...nodes)=>{
    append(...nodes);
    for(const node of nodes)if(node.tagName==='SCRIPT')queueMicrotask(()=>{
      w.eval(read(new URL(node.src).pathname.slice(1)));
      node.onload();
    });
  };
  new w.MutationObserver(changes=>{
    for(const {target} of changes)if(target.matches('link[data-style][href]'))target.onload();
  }).observe(d.head,{subtree:true,attributes:true,attributeFilter:['href']});
  require('./portal-fixture.cjs')(w,grants);
  const rpc=w.BAMCO_PORTAL.rpc;
  w.BAMCO_PORTAL.rpc=(name,args)=>name==='bamco_assessment'?db.request(args):rpc(name,args);
  for(const script of [...d.scripts])if(script.id!=='portal-runtime')w.eval(script.textContent);
  await until(()=>!d.getElementById('caseView').hidden);
  const gate=d.querySelector('[data-open="equipment"]');
  if(blocked){
    assert.equal(d.body.dataset.view,'modules','A direct equipment link must also respect an explicit denial');
    assert.equal(gate,null);
    assert.equal(d.querySelector('[data-eq-id],#saveEquipment,#equipmentBackup'),null);
    w.close();
    return;
  }
  assert(gate,'Equipment access expected for '+JSON.stringify(grants));
  if(grants?.includes('equipment')&&!grants.includes('results')){
    assert(d.querySelector('#caseProgress').hidden);
    assert.equal(d.querySelectorAll('#moduleLanding button').length,1,'Equipment-only permission must not expose other modules');
  }
  gate.click();
  const input=(id,value)=>d.querySelector('input[data-eq-id="'+id+'"][value="'+value+'"]');
  await until(()=>input('F001','present'));
  return {w,d,input,async confirm(success){
    const toast=d.getElementById('toast');
    toast.textContent='';
    const start=db.calls.length;
    d.getElementById('saveEquipment').click();
    await until(()=>toast.textContent!=='');
    if(success){
      assert.equal(toast.textContent,'آپشن‌ها ذخیره شدند.');
      assert.equal(db.calls.slice(start).at(-1),'open','Confirm against a fresh server read after saving');
    }else{
      assert.equal(toast.textContent,'ذخیره آپشن‌ها تأیید نشد.');
    }
  }};
}

(async()=>{
  const db=server();
  for(const grants of [['active','drive'],['active','setup'],['active','results'],null,
    ['active','equipment'],['active','equipment-custom','equipment'],['active','equipment-custom','equipment','results']]){
    db.row.snapshot={setupComplete:true,missions:{}};
    const page=await open(db,grants);
    for(const [id,value] of Object.entries(choices)){
      assert.equal(page.input(id,value).disabled,false,JSON.stringify(grants));
      page.input(id,value).click();
    }
    page.d.querySelector('[data-eq-kind="A"]').click();
    page.input('A001','present').click();
    await page.confirm(true);
    assert.deepEqual(db.row.snapshot.missions[key],{...choices,A001:'present'});
    page.w.close();
  }
  const denied=server();
  for(const grants of [['active','results','equipment-custom'],['active','drive','setup','equipment-custom']]){
    await open(denied,grants,{blocked:true});
  }
  assert(!denied.calls.includes('save'));
  // A concurrent edit arrives between the initial open and the first click.
  // A new click while the conflict retry is in flight must retain both authors' edits.
  const shared=server(), editor=await open(shared,['active','drive']);
  shared.row.snapshot.missions[key]={F003:'optional'};
  shared.row.revision++;
  let release;
  const request=shared.request.bind(shared);
  shared.request=async body=>{
    if(body.operation==='save'&&body.args.revision===2)await new Promise(resolve=>{release=resolve});
    return request(body);
  };
  editor.input('F001','present').click();
  await until(()=>release);
  editor.input('F002','required').click();
  release();
  await editor.confirm(true);
  assert.deepEqual(shared.row.snapshot.missions[key],choices);
  editor.w.close();
  const reopened=await open(db,['active','drive']);
  for(const [id,value] of Object.entries(choices))assert(reopened.input(id,value).checked);
  reopened.d.querySelector('[data-eq-kind="A"]').click();
  assert(reopened.input('A001','present').checked);
  await reopened.confirm(true); // A drained queue still needs verification.
  reopened.w.close();
  db.row.status='completed';
  const archived=await open(db,['history','drive']);
  assert(archived.input('F001','present').disabled);
  assert.equal(archived.d.getElementById('saveEquipment'),null);
  archived.w.close();
  for(const mode of ['denied','stripped','hidden']){
    const faulty=server();
    const page=await open(faulty,['active','drive']);
    faulty.mode=mode;
    page.input('F001','present').click();
    await page.confirm(false);
    assert(page.input('F001','present').checked,'Keep local choices after failed confirmation');
    let download;
    page.w.URL.createObjectURL=blob=>{download=blob;return 'blob:test'};
    page.w.HTMLAnchorElement.prototype.click=function(){assert.equal(this.download,'BAMCO-equipment.json')};
    page.d.getElementById('equipmentBackup').click();
    const backup=JSON.parse(await new Promise((resolve,reject)=>{
      const reader=new page.w.FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=reject;
      reader.readAsText(download);
    }));
    assert.deepEqual(backup.missions,{[key]:{F001:'present'}});
    assert(!backup.records&&!backup.config);
    faulty.mode='ok';
    await page.confirm(true);
    assert.equal(page.d.getElementById('equipmentBackup'),null);
    assert.equal(faulty.row.snapshot.missions[key].F001,'present');
    page.input('F001','present').click();
    await page.confirm(true);
    assert.deepEqual(faulty.row.snapshot.missions[key],{});
    page.w.close();
  }
  console.log('PASS legacy and explicit equipment grants, editing, fresh confirmation, reopen, read-only archive and failed saves.');
})().catch(error=>{console.error(error);process.exit(1)});
