const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = file=>fs.readFileSync(file,'utf8');
const tick = ()=>new Promise(resolve=>setTimeout(resolve,10));
const errors = [], channels = new Set(), messages = [];
const id = '11111111-1111-4111-8111-111111111111';
const row = {id,title:'Demo truck',assessment_type:'drive',status:'active',revision:4,
  snapshot:{setupComplete:true,records:{},config:{},missions:{
    'drive:1':{customTests:[{id:'custom-qa',cat:'ایمنی',sub:'ترمز',name:'آزمون اختصاصی',score:4}]}
  }}};
const test = snapshot=>snapshot.missions['drive:1'].customTests[0];
function update(score) {
  row.revision++;
  test(row.snapshot).score=score;
}
async function until(check) {
  for(let i=0;i<240;i++) {
    assert.deepEqual(errors,[]);
    if(check())return;
    await tick();
  }
  assert.fail('Timed out waiting for '+check);
}
function barrier() {
  let release;
  const wait = new Promise(resolve=>{release=resolve});
  return {wait,release};
}

// Two real case documents, a shared synthetic server and a local-only message bus.
async function openCase() {
  const virtualConsole = new VirtualConsole().on('jsdomError',e=>errors.push(e.message));
  const w = new JSDOM(read('case.html'),{url:'https://example.test/case.html?id='+id,
    runScripts:'outside-only',pretendToBeVisual:true,virtualConsole}).window;
  const d=w.document,get=s=>d.querySelector(s),click=s=>{assert(get(s),s);get(s).click()};
  w.structuredClone=structuredClone;
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async()=>({ok:true,json:async()=>JSON.parse(read('release.json'))});
  w.BroadcastChannel=class extends w.EventTarget {
    constructor(name){super();this.name=name;this.owner=w;channels.add(this)}
    postMessage(data){
      messages.push(structuredClone(data));
      for(const peer of channels)if(peer!==this&&peer.name===this.name){
        queueMicrotask(()=>{
          const event=new peer.owner.MessageEvent('message',{data:structuredClone(data)});
          peer.dispatchEvent(event);peer.onmessage?.(event);
        });
      }
    }
    close(){channels.delete(this)}
  };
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
  require('./portal-fixture.cjs')(w,['active','results','drive','equipment']);
  const rpc=w.BAMCO_PORTAL.rpc,calls={checks:[],opens:0,saves:0},pause={};
  const realtime={};
  w.BAMCO_PORTAL.watchAssessment=(caseId,onRevision,onConnection)=>{
    assert.equal(caseId,id);
    assert(!realtime.current,'Only one dashboard subscription should be active per window');
    const subscription=realtime.current={onRevision,onConnection};
    return ()=>{if(realtime.current===subscription)delete realtime.current};
  };
  w.BAMCO_PORTAL.rpc=async(name,args)=>{
    if(name==='bamco_assessment_revision'){
      calls.checks.push(structuredClone(args));
      if(pause.offline)return {error:{code:'offline'}};
      const data={revision:row.revision,status:row.status};
      if(pause.check)await pause.check.wait;
      return {data};
    }
    if(name!=='bamco_assessment')return rpc(name,args);
    if(args.args.id!==id)errors.push('Wrong assessment');
    if(args.operation==='open'){
      calls.opens++;
      const data=structuredClone(row);
      if(pause.open)await pause.open.wait;
      return {data};
    }
    if(args.operation==='save'){
      calls.saves++;
      if(pause.save)await pause.save.wait;
      if(args.args.revision!==row.revision)errors.push('Stale save');
      row.snapshot=structuredClone(args.args.snapshot);
      return {data:{revision:++row.revision}};
    }
    errors.push('Unexpected request '+args.operation);
    return {error:{code:'unexpected'}};
  };
  for(const script of [...d.scripts])if(script.id!=='portal-runtime')w.eval(script.textContent);
  await until(()=>!get('#caseView').hidden);
  assert.equal(calls.opens,1);
  return {w,d,get,click,calls,pause,realtime,focus:()=>w.dispatchEvent(new w.Event('focus'))};
}

(async()=>{
  const reader=await openCase();
  const {w,d,get,click,calls,pause,realtime,focus}=reader;
  const api=w.BAMCO_ASSESSMENT,board=w.BAMCO_DASHBOARD,cases=w.BAMCO_CASES;
  let writer;
  const selected='[data-report-tab=summaryNav][aria-current=page]';
  const scoreCell=()=>get('.rd-criterion-tile [data-report-detail=C1]')?.closest('article').querySelector('.rd-point-score');
  async function checkSummary(score) {
    await until(()=>board.model()?.entries[0]?.score===score&&cases.current().revision===row.revision);
    assert(get(selected),'Updating scores must retain the selected dashboard tab');
    assert.equal(d.body.dataset.view,'results');
    assert.equal(test(api.snapshot()).score,score);
    assert.equal(scoreCell().textContent,score.toLocaleString('fa-IR'));
    assert.equal(Math.round(board.model().final),score*10);
    assert.equal(board.model().histogram[score-1],1);
    assert.equal(board.model().answered,1);
    assert.equal(calls.saves,0);
    await tick();
  }
  try{
    // A save between opening the case and entering the dashboard is picked up on entry.
    update(5);
    click('[data-module-dashboard=drive]');
    click('[data-report-tab=summaryNav]');
    await checkSummary(5);
    assert.equal(calls.opens,2);

    // Repeated visits without any revision change should never download the snapshot again.
    for(let i=0;i<2;i++){
      const before=calls.checks.length;
      focus();
      await until(()=>calls.checks.length>before);
      await tick();
    }
    assert.equal(calls.opens,2);
    update(7);focus();
    await checkSummary(7);
    assert.equal(calls.opens,3);

    // A revision read that started before the second focus cannot suppress a later update.
    const hold=pause.check=barrier(),before=calls.checks.length;
    focus();await until(()=>calls.checks.length>before);
    update(8);focus();
    delete pause.check;hold.release();
    await checkSummary(8);
    assert.equal(calls.opens,4);

    // Saving a score can finish after the author has already opened the dashboard.
    writer=await openCase();
    const writerApi=writer.w.BAMCO_ASSESSMENT;
    writer.click('[data-open=drive]');
    writer.click('[data-day="1"]');
    writer.click('[data-daysection=scores]');
    const ack=writer.pause.save=barrier();
    writer.click('[data-custom-score="9"][data-custom-id=custom-qa]');
    await until(()=>writer.calls.saves===1);
    writerApi.openDashboard('drive');
    writer.click('[data-report-tab=summaryNav]');
    await tick();
    assert.equal(messages.length,0,'No notification before the server confirms the save');
    assert.equal(board.model().entries[0].score,8);
    delete writer.pause.save;ack.release();
    await until(()=>writer.w.BAMCO_CASES.saveStatus()==='saved');
    assert(writer.get(selected));
    assert.equal(writer.w.BAMCO_DASHBOARD.model().entries[0].score,9);
    assert.equal(writer.w.BAMCO_CASES.current().revision,row.revision);
    assert.equal(writer.calls.opens,1);

    // The other window receives the confirmed score without a focus event.
    await checkSummary(9);
    assert.equal(writer.calls.saves,1);
    assert(messages.length>0);
    assert(!JSON.stringify(messages).includes('custom-qa'),'Only a change notification should cross tabs');
    assert.equal(calls.opens,5);
    writer.click('#backModulesBtn');

    // Realtime should also pick up saves made on another device, without reloading on duplicates.
    const subscription=realtime.current;
    subscription.onConnection(true);
    await tick();
    update(10);
    subscription.onRevision(row.revision);
    await checkSummary(10);
    subscription.onRevision(row.revision);
    subscription.onRevision(row.revision-1);
    await tick();
    assert.equal(calls.opens,6);

    // Leaving the page invalidates an in-flight response and its old subscription.
    const stale=pause.open=barrier();
    update(2);focus();await until(()=>calls.opens===7);
    click('#backModulesBtn');
    assert.equal(d.body.dataset.view,'modules');
    assert(!realtime.current);
    delete pause.open;stale.release();
    subscription.onRevision(row.revision);
    await tick();await tick();
    assert.equal(test(api.snapshot()).score,10);
    assert.equal(d.body.dataset.view,'modules');
    assert.equal(calls.opens,7);
    click('[data-module-dashboard=drive]');
    click('[data-report-tab=summaryNav]');
    await checkSummary(2);
    assert.notEqual(realtime.current,subscription);
    assert.equal(calls.opens,8);

    // A failed check is visible. A reconnect re-checks without a full reload.
    pause.offline=true;focus();
    await until(()=>get('#assessmentSync').textContent.includes('نمره'));
    assert.equal(board.model().entries[0].score,2);
    delete pause.offline;
    w.dispatchEvent(new w.Event('online'));
    await until(()=>!get('#assessmentSync').textContent);
    assert.equal(calls.opens,8);

    // A score of 3 remains visible even when the subcriterion averages 6.
    click('[data-report-tab=pointSummary]');
    const low='[data-point-band=weakness] li [data-point-group]';
    const distribution=()=>Array.from(d.querySelectorAll('.rd-band-chart div>b'),e=>w.BAMCO_REPORT.num(e.textContent));
    assert.deepEqual(distribution(),[0,0,1]);
    click(low);
    const dialog='.rd-point-dialog[open]';
    assert(get(dialog+' .rd-point-score.weakness').textContent.includes('۲'));
    row.snapshot.missions['drive:1'].customTests.push({...test(row.snapshot),id:'custom-other',name:'Other',score:9});
    update(3);focus();
    await until(()=>get(dialog+' .rd-point-score.weakness')?.textContent.includes('۳'));
    assert.equal(d.querySelectorAll(dialog+' .rd-point-record').length,1);
    assert.deepEqual(distribution(),[1,0,1]);
    assert.equal(d.querySelectorAll(low).length,1);
    assert(get('[data-point-band=strength]').textContent.includes('ترمز'));
    assert(get('[data-point-band=weakness]').textContent.includes('ترمز'));
    update(4);focus();
    await until(()=>!get(low)&&board.model().entries.some(e=>e.score===4));
    assert(!get(dialog),'A stale group must close when its last score changes band');
    assert.deepEqual(distribution(),[1,1,0]);
    click('[data-point-basis=subcriteria]');
    assert.deepEqual(distribution(),[0,1,0]);
    assert(get('[data-point-band=review]').textContent.includes('ترمز'));
    click('[data-point-basis=scores]');
    assert.deepEqual(distribution(),[1,1,0]);
    row.snapshot.missions['drive:1'].customTests.pop();
    click('[data-report-tab=summaryNav]');
    const opensBeforeDraft=calls.opens;
    // A new local draft must survive even if the server response was already on its way.
    const delayed=pause.open=barrier();
    update(6);focus();await until(()=>calls.opens===opensBeforeDraft+1);
    api.setMission('results:general',{photos:{cover:'data:image/png;base64,QQ=='}});
    delete pause.open;delayed.release();
    await tick();await tick();
    function checkDraft() {
      assert.equal(api.editSession().missions['results:general'].photos.cover,'data:image/png;base64,QQ==');
      assert.equal(api.mission('results:general').photos.cover,'data:image/png;base64,QQ==');
      assert(get(selected));
      assert.equal(calls.saves,0);
      assert(!row.snapshot.missions['results:general']);
    }
    checkDraft();
    // Future focus events must also leave the same unsaved draft intact.
    update(3);focus();
    await tick();await tick();
    checkDraft();
    assert.equal(calls.opens,opensBeforeDraft+1);
    for(const args of calls.checks)assert.deepEqual(args,{case_id:id});
    assert.deepEqual(errors,[]);
    console.log('PASS dashboard sync: revision checks, focus, delayed saves, cross-tab and Realtime updates, navigation and drafts.');
  }finally{writer?.w.close();w.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
