const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = file=>fs.readFileSync(file,'utf8');
const caseA='11111111-1111-4111-a111-111111111111', caseB='22222222-2222-4222-a222-222222222222';
const author='کارشناس نمونه';
const first='بررسی در مسیر کوهستانی\nمتن <em>آزمایشی</em> & نتیجه';
const second='تکمیل آزمایش رانندگی · ۲\nبررسی حالت 4L';
const records=new Map([[caseA,[]],[caseB,[]]]);
const page='#caseToolPage section#expertOpinionDialog', dashboard='#assessmentDashboard [data-expert-opinions]';
async function until(check){
  for(let i=0;i<200;i++){
    if(check())return;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.fail('Timed out waiting for '+check);
}

async function open(id, {history=false,direct=false,grants=[history?'history':'active','results']}={}){
  const url='https://example.test/case.html?id='+id+(history?'&from=history':'')+(direct?'#expert-opinion':'');
  const w=new JSDOM(read('case.html'),{url,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new VirtualConsole()}).window;
  const d=w.document, find=s=>d.querySelector(s), adds=[], reads=[], changes=[];
  let confirmed=false, confirmations=0;
  w.confirm=()=>{confirmations++;return confirmed};
  const row={id,title:'QA',assessment_type:id===caseA?'drive':'static',status:history?'completed':'active',
    revision:1,snapshot:{setupComplete:true,missions:{},records:{}}};
  w.structuredClone=structuredClone;
  w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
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
  const input=()=>find(page+' textarea'), submit=()=>find(page+' [type=submit]');
  const entries=selector=>[...d.querySelectorAll(selector+' [data-expert-entry]')];
  async function show(){
    assert(!button.hidden);
    assert.equal(button.querySelector('strong').textContent.trim(),'نظر نهایی ارزیاب');
    button.click();
    await until(()=>find(page)&&reads.length);
    assert.equal(w.location.hash,'#expert-opinion');
    assert.equal(find('#pageTitle').textContent.trim(),'نظر نهایی ارزیاب');
    assert.equal(d.body.dataset.view,'expertOpinion');
    assert(!find('dialog[open], [data-expert-close]'));
    assert(!find('#caseToolPage').classList.contains('hidden'));
    assert(find('#moduleLanding').classList.contains('hidden'));
    assert(!find('#backModulesBtn').classList.contains('hidden'));
    if(!history)await until(()=>input()&&!input().disabled);
  }
  async function back(){
    find('#backModulesBtn').click();
    await until(()=>!button.hidden&&!find(page)&&!w.location.hash);
  }
  async function language(code){
    const readsBefore=reads.length;
    find('#assessmentLanguages [data-language="'+code+'"]').click();
    await until(()=>d.documentElement.lang===code);
    assert.equal(reads.length,readsBefore,'Changing language must not reload the opinion list');
    assert.equal(w.location.hash,'#expert-opinion');
    const title={fa:'نظر نهایی ارزیاب',en:'Final evaluator opinion',zh:'评估员最终意见'}[code];
    assert.equal(find('#pageTitle').textContent.trim(),title);
    assert.equal(input().getAttribute('aria-label'),title);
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
    assert(!find(dashboard),'The overview must not display final evaluator opinions');
    assert(find('[data-report-tab=opinions]').textContent.includes('نظر نهایی ارزیاب'));
    assert(!find('#assessmentDashboard :is([data-expert-edit],[data-expert-delete])'));
    find('[data-report-tab=feedback]').click();
    assert(!find(dashboard),'The evaluator comments tab must not repeat final evaluator opinions');
    assert(find('.rd-feedback-filters'),'The evaluator comments filters remain visible');
    find('[data-report-tab=opinions]').click();
    await checkEntries(dashboard);
    assert(!find('#assessmentDashboard :is([data-expert-edit],[data-expert-delete])'));
  }
  return {find,button,input,submit,adds,reads,changes,show,back,language,type,entries,checkEntries,checkDashboard,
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
  editor.type(first);
  await editor.language('en');
  assert.equal(editor.input().value,first);
  assert.equal(editor.input().placeholder,'Write your opinion about this vehicle…');
  assert.equal(editor.submit().textContent,'Add opinion');
  await editor.language('fa');
  await editor.back();
  await editor.show();
  assert.equal(editor.input().value,first,'The add draft must survive a round trip to the case.');
  editor.failNext();editor.submit().click();
  editor.find('#backModulesBtn').click();
  assert(editor.find(page),'Cannot leave while saving');
  await until(()=>editor.adds.length===1&&!editor.submit().disabled&&editor.find(page+' [data-expert-status]').textContent);
  assert.equal(editor.input().value,first);
  editor.submit().click();
  await until(()=>editor.entries(page).length===1&&!editor.input().value);
  assert.equal(editor.adds[0].request_id,editor.adds[1].request_id);
  editor.type(second);editor.submit().click();
  await editor.checkEntries(page);
  assert.notEqual(editor.adds[1].request_id,editor.adds[2].request_id);
  assert.equal(records.get(caseA).length,2);
  await editor.back();
  await editor.checkDashboard();
  editor.find('#backModulesBtn').click();
  await until(()=>!editor.button.hidden&&!editor.find('#caseProgress').hidden);
  editor.close();

  // An older record may have been stored with a combining hamza.
  const legacy=records.get(caseA)[1];
  legacy.body=first+'\u0654';
  legacy.can_edit=false;
  const reopened=await open(caseA);
  await reopened.show();await reopened.checkEntries(page);
  assert.equal(reopened.entries(page)[1].querySelector('.expert-body').textContent,first);
  assert(!reopened.entries(page)[1].querySelector('[data-expert-edit],[data-expert-delete]'));
  await reopened.back();
  await reopened.checkDashboard();assert(reopened.reads.length);
  assert.equal(reopened.entries(dashboard)[1].querySelector('.expert-body').textContent,first);
  assert.equal(legacy.body,first+'\u0654');
  reopened.close();

  const other=await open(caseB,{grants:['active','static']});
  other.deferList();await other.show();assert.equal(other.entries(page).length,0);
  assert(!other.find(page).textContent.includes(first));
  // A slow initial read may arrive after an add already succeeded.
  other.type('نظر ارزیابی استاتیک');other.submit().click();
  await until(()=>other.entries(page).length===1);
  other.finishList();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(other.entries(page).length,1,'Late list response replaced the new opinion');
  assert.equal(records.get(caseA).length,2);
  const item=s=>other.entries(page)[0]?.querySelector(s);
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
  assert.deepEqual([...other.entries(page)[0].querySelectorAll('li')].map(li=>li.textContent),['فرمان نرم','ترمز مناسب','لرزش']);
  item('[data-expert-delete]').click();
  assert.equal(other.confirmations(),1);assert.deepEqual(other.changes,['update']);

  // Another editor saved after this tab loaded. Preserve the unsaved draft.
  item('[data-expert-edit]').click();
  const draft='یادداشت جدید';
  other.type(draft,item('textarea'));note.revision++;
  await other.language('zh');
  assert.equal(item('textarea').value,draft);
  assert.equal(item('[data-expert-save]').textContent,'保存更改');
  await other.language('fa');
  assert.equal(item('textarea').value,draft);
  item('[data-expert-save]').click();
  await until(()=>other.changes.length===2&&item('textarea')&&!item('textarea').disabled);
  assert.equal(item('textarea').value,draft);assert.equal(note.body,bullets);
  other.find('#backModulesBtn').click();
  assert.equal(other.confirmations(),2);
  assert.equal(item('textarea').value,draft,'Declining discard keeps the edit visible');
  other.close();

  const refreshed=await open(caseB,{grants:['active','static','results']});
  refreshed.find('[data-module-dashboard]').click();
  assert(!refreshed.find(dashboard),'Overview remains free of final evaluator opinions');
  refreshed.find('[data-report-tab=opinions]').click();
  await until(()=>refreshed.entries(dashboard).length===1);
  assert.equal(refreshed.entries(dashboard)[0].querySelectorAll('li').length,3);
  refreshed.find('#backModulesBtn').click();
  await until(()=>!refreshed.button.hidden);
  await refreshed.show();
  await until(()=>refreshed.find(page+' [data-expert-delete]'));
  refreshed.confirmDelete();refreshed.find(page+' [data-expert-delete]').click();
  await until(()=>!refreshed.entries(page).length);
  assert.equal(refreshed.confirmations(),1);assert.deepEqual(refreshed.changes,['delete']);
  assert.equal(records.get(caseB).length,0);assert.equal(records.get(caseA).length,2);
  refreshed.close();

  const archived=await open(caseA,{history:true,direct:true});
  await archived.checkEntries(page);
  assert(!archived.find(page+' :is([data-expert-edit],[data-expert-delete])'));
  assert(!archived.input()||archived.input().disabled||archived.input().readOnly);
  assert(!archived.submit()||archived.submit().disabled||archived.submit().hidden);
  assert.equal(archived.adds.length,0);archived.close();

  const limited=await open(caseA,{direct:true,grants:['active','equipment','equipment-custom']});
  assert(!limited.find(page));
  assert(limited.button.hidden);assert.equal(limited.reads.length,0);limited.close();
  console.log('PASS evaluator opinions: retry, edit conflicts, delete, lists, safe text, dashboard, navigation, case isolation, history and permissions.');
})().catch(error=>{console.error(error);process.exit(1)});
