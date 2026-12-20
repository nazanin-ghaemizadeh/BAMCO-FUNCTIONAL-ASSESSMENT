const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = file=>fs.readFileSync(file,'utf8');
const caseA='11111111-1111-4111-a111-111111111111', caseB='22222222-2222-4222-a222-222222222222';
const author='کارشناس نمونه';
const first='بررسی در مسیر کوهستانی\nمتن <em>آزمایشی</em> & نتیجه';
const second='تکمیل آزمایش رانندگی · ۲\nبررسی حالت 4L';
const records=new Map([[caseA,[]],[caseB,[]]]);
const dialog='#expertOpinionDialog[open]', dashboard='#assessmentDashboard [data-expert-opinions]';
async function until(check){
  for(let i=0;i<200;i++){
    if(check())return;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.fail('Timed out waiting for '+check);
}

async function open(id, {history=false,grants=[history?'history':'active','results']}={}){
  const url='https://example.test/case.html?id='+id+(history?'&from=history':'');
  const w=new JSDOM(read('case.html'),{url,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new VirtualConsole()}).window;
  const d=w.document, find=s=>d.querySelector(s), adds=[], reads=[], changes=[];
  let confirmed=false, confirmations=0;
  w.confirm=()=>{confirmations++;return confirmed};
  const row={id,title:'QA',assessment_type:id===caseA?'drive':'static',status:history?'completed':'active',
    revision:1,snapshot:{setupComplete:true,missions:{},records:{}}};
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
  let loseReply=false,delayList=false,resolveList;
  w.BAMCO_PORTAL.rpc=async(name,payload)=>{
    if(name==='bamco_assessment'){
      assert.equal(payload.operation,'open','Adding an opinion must not replace the assessment snapshot');
      return {data:structuredClone(row)};
    }
    if(name!=='bamco_expert_opinions')return rpc(name,payload);
    const {operation,args}=payload;
    assert.equal(args.id,id);
    const entries=records.get(id);
    if(operation==='list'){
      reads.push(args.id);
      if(delayList){
        delayList=false;
        const snapshot=structuredClone(entries);
        return new Promise(resolve=>{resolveList=()=>resolve({data:snapshot})});
      }
    }
    else if(operation==='update'||operation==='delete'){
      const entry=entries.find(e=>e.id===args.request_id);
      assert(entry?.can_edit&&!history);
      changes.push(operation);
      if(entry.revision!==args.revision)return {error:{code:'40001',status:409}};
      if(operation==='delete')entries.splice(entries.indexOf(entry),1);
      else {assert(args.body.trim());entry.body=args.body;entry.revision++}
    }
    else {
      adds.push(structuredClone(args));
      assert.equal(operation,'add');
      assert(!history);
      assert.match(args.request_id,/^[0-9a-f-]{36}$/i);
      assert(args.body.trim());
      if(!entries.some(entry=>entry.id===args.request_id)){
        entries.unshift({id:args.request_id,body:args.body,author,can_edit:true,revision:1,created_at:new Date(Date.UTC(2026,11,19,7,entries.length)).toISOString()});
      }
      // The write committed, but this tab never received its confirmation.
      if(loseReply){loseReply=false;return {error:Error('Lost response')}}
    }
    return {data:structuredClone(entries)};
  };
  for(const script of [...d.scripts])if(script.id!=='portal-runtime')w.eval(script.textContent);
  await until(()=>!find('#caseView').hidden);
  const button=find('#expertOpinion');
  assert(button&&button.closest('#caseTools'));
  assert.equal(button.previousElementSibling,find('#caseReview'));
  assert.equal(button.nextElementSibling,find('#caseMinutes'));
  assert(!find('#assessmentPageActions #expertOpinion'));
  const input=()=>find(dialog+' textarea'), submit=()=>find(dialog+' [type=submit]');
  const entries=selector=>[...d.querySelectorAll(selector+' [data-expert-entry]')];
  async function show(){
    assert(!button.hidden);
    assert.equal(button.querySelector('strong').textContent.trim(),'نظر نهایی خبره');
    button.click();
    await until(()=>find(dialog)&&reads.length);
    if(!history)await until(()=>input()&&!input().disabled);
  }
  function type(text,field=input()){
    field.value=text;
    field.dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  async function checkEntries(selector, expected=second){
    await until(()=>entries(selector).length===2);
    const [latest,earlier]=entries(selector);
    assert(latest.textContent.includes(expected));
    assert(earlier.textContent.includes(first));
    assert(earlier.textContent.includes(author));
    assert.equal(earlier.querySelector('time').dateTime,records.get(id)[1].created_at);
    assert(!earlier.querySelector('em'),'User text must render literally');
  }
  async function checkDashboard(){
    find('[data-module-dashboard]').click();
    assert(button.hidden&&find('#caseProgress').hidden);
    await checkEntries(dashboard);
    assert(!find('#assessmentDashboard :is([data-expert-edit],[data-expert-delete])'));
    find('[data-report-tab=feedback]').click();
    await checkEntries(dashboard,second.replace('4L','۴L'));
    assert(!find('#assessmentDashboard :is([data-expert-edit],[data-expert-delete])'));
  }
  return {find,button,input,submit,adds,reads,changes,show,type,entries,checkEntries,checkDashboard,
    confirmDelete:()=>{confirmed=true},confirmations:()=>confirmations,
    failNext:()=>{loseReply=true},deferList:()=>{delayList=true},finishList:()=>resolveList(),close:()=>w.close()};
}

(async()=>{
  const editor=await open(caseA);
  assert(editor.find('#caseReview').disabled,'A results grant alone does not grant question review access');
  editor.find('#caseReview').click();
  assert(!editor.find('#frReview'));
  await editor.show();
  assert.equal(editor.input().placeholder,'نظر خود را درباره این خودرو بنویسید…');
  editor.type('   ');
  editor.submit().click();assert.equal(editor.adds.length,0);
  editor.type(first);editor.failNext();editor.submit().click();
  await until(()=>editor.adds.length===1&&!editor.submit().disabled&&editor.find(dialog+' [data-expert-status]').textContent);
  assert.equal(editor.input().value,first);
  editor.submit().click();
  await until(()=>editor.entries(dialog).length===1&&!editor.input().value);
  assert.equal(editor.adds[0].request_id,editor.adds[1].request_id);
  editor.type(second);editor.submit().click();
  await editor.checkEntries(dialog);
  assert.notEqual(editor.adds[1].request_id,editor.adds[2].request_id);
  assert.equal(records.get(caseA).length,2);
  editor.find(dialog+' [data-expert-close]').click();
  await editor.checkDashboard();
  editor.find('#backModulesBtn').click();
  await until(()=>!editor.button.hidden&&!editor.find('#caseProgress').hidden);
  editor.close();

  // An older record may have been stored with a combining hamza.
  const legacy=records.get(caseA)[1];
  legacy.body=first+'\u0654';
  legacy.can_edit=false;
  const reopened=await open(caseA);
  await reopened.show();await reopened.checkEntries(dialog);
  assert.equal(reopened.entries(dialog)[1].querySelector('.expert-body').textContent,first);
  assert(!reopened.entries(dialog)[1].querySelector('[data-expert-edit],[data-expert-delete]'));
  reopened.find(dialog+' [data-expert-close]').click();
  await reopened.checkDashboard();assert(reopened.reads.length);
  assert.equal(reopened.entries(dashboard)[1].querySelector('.expert-body').textContent,first);
  assert.equal(legacy.body,first+'\u0654');
  reopened.close();

  const other=await open(caseB,{grants:['active','static']});
  other.deferList();await other.show();assert.equal(other.entries(dialog).length,0);
  assert(!other.find(dialog).textContent.includes(first));
  // A slow initial read may arrive after an add already succeeded.
  other.type('نظر ارزیابی استاتیک');other.submit().click();
  await until(()=>other.entries(dialog).length===1);
  other.finishList();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(other.entries(dialog).length,1,'Late list response replaced the new opinion');
  assert.equal(records.get(caseA).length,2);
  const item=s=>other.entries(dialog)[0]?.querySelector(s);
  const note=records.get(caseB)[0], original=note.body;
  const bullets='نقاط قوت\n• فرمان نرم\n• ترمز مناسب\nنقاط ضعف\n• لرزش';
  item('[data-expert-edit]').click();
  assert.equal(item('textarea').value,original);
  other.type(bullets,item('textarea'));item('[data-expert-cancel]').click();
  assert.equal(note.body,original);assert.deepEqual(other.changes,[]);
  item('[data-expert-edit]').click();
  other.type(bullets,item('textarea'));item('[data-expert-save]').click();
  await until(()=>item('li')&&!item('textarea'));
  assert.equal(note.body,bullets);assert.equal(note.revision,2);
  assert.deepEqual([...other.entries(dialog)[0].querySelectorAll('li')].map(li=>li.textContent),['فرمان نرم','ترمز مناسب','لرزش']);
  item('[data-expert-delete]').click();
  assert.equal(other.confirmations(),1);assert.deepEqual(other.changes,['update']);

  // Another editor saved after this tab loaded. Preserve the unsaved draft.
  item('[data-expert-edit]').click();
  const draft='یادداشت جدید';
  other.type(draft,item('textarea'));note.revision++;
  item('[data-expert-save]').click();
  await until(()=>other.changes.length===2&&item('textarea')&&!item('textarea').disabled);
  assert.equal(item('textarea').value,draft);assert.equal(note.body,bullets);
  other.close();

  const refreshed=await open(caseB,{grants:['active','static','results']});
  refreshed.find('[data-module-dashboard]').click();
  await until(()=>refreshed.entries(dashboard).length===1);
  assert.equal(refreshed.entries(dashboard)[0].querySelectorAll('li').length,3);
  refreshed.find('#backModulesBtn').click();
  await until(()=>!refreshed.button.hidden);
  await refreshed.show();
  await until(()=>refreshed.find(dialog+' [data-expert-delete]'));
  refreshed.confirmDelete();refreshed.find(dialog+' [data-expert-delete]').click();
  await until(()=>!refreshed.entries(dialog).length);
  assert.equal(refreshed.confirmations(),1);assert.deepEqual(refreshed.changes,['delete']);
  assert.equal(records.get(caseB).length,0);assert.equal(records.get(caseA).length,2);
  refreshed.close();

  const archived=await open(caseA,{history:true});
  await archived.show();await archived.checkEntries(dialog);
  assert(!archived.find(dialog+' :is([data-expert-edit],[data-expert-delete])'));
  assert(!archived.input()||archived.input().disabled||archived.input().readOnly);
  assert(!archived.submit()||archived.submit().disabled||archived.submit().hidden);
  assert.equal(archived.adds.length,0);archived.close();

  const limited=await open(caseA,{grants:['active','equipment','equipment-custom']});
  assert(limited.button.hidden);assert.equal(limited.reads.length,0);limited.close();
  console.log('PASS expert opinions: retry, edit conflicts, delete, lists, safe text, dashboard, navigation, case isolation, history and permissions.');
})().catch(error=>{console.error(error);process.exit(1)});
