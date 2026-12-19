const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

async function guestTests(){
  const panel='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
  const prefix='bamco-bwm-guest:'+panel+':',edit='a'.repeat(64),root='#invite/'+panel+'/'+'b'.repeat(64);
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
  async function guest({path='',language='fa',respondent=JSON.stringify(id),key=JSON.stringify(edit),
    checks=[true,true],open='42501'}={}){
    const w=new JSDOM(fs.readFileSync('expert.html','utf8'),{
      url:'https://example.test/assessment/expert.html?lang='+language+root+path,runScripts:'outside-only'
    }).window;
    const get=selector=>w.document.querySelector(selector),calls=[];
    w.scrollTo=()=>{};
    if(respondent!==null)w.localStorage.setItem(prefix+'respondent',respondent);
    if(key!==null)w.localStorage.setItem(prefix+'edit/'+id,key);
    w.fetch=async(url,options)=>{
      const {operation,args}=JSON.parse(options.body);
      calls.push(operation);
      if(operation==='check'){
        const active=checks.shift();
        if(active==='offline')throw Error('offline');
        return {ok:true,json:async()=>({active})};
      }
      if(operation==='open'&&args.id===id&&args.key===edit&&open==='ok')
        return {ok:true,json:async()=>({id,profile:{name:'Example'},forms:{},weights:{}})};
      return {ok:false,json:async()=>({code:open})};
    };
    for(const file of ['weighting-catalog.js','weighting-content.js','weighting.js','weighting-guest.js'])
      w.eval(fs.readFileSync(file,'utf8'));
    await tick();
    return {get,calls,w,click:async selector=>{get(selector).click();await tick()}};
  }
  const active=await guest({path:'/'});
  assert.deepEqual(active.calls,['check','open','check']);
  assert.match(active.get('[role=alert]').textContent,/لینک فعال است/);
  assert.equal(active.w.location.hash,root);
  await active.click('.bw-guest-home .bw-new-form');
  assert(active.get('.bw-fields input'));
  await active.click('[data-language=en]');
  assert(active.get('.bw-fields input'));
  assert.deepEqual(active.calls,['check','open','check'],'Do not submit a profile or repeat open on a language change');
  assert.equal(active.w.localStorage.getItem(prefix+'edit/'+id),JSON.stringify(edit));
  assert.equal(active.w.localStorage.getItem(prefix+'respondent'),JSON.stringify(id));
  active.w.close();
  for(const settings of [{key:null},{key:'{'},{respondent:'{'},{respondent:'"bad-id"'}]){
    const page=await guest({...settings,language:'zh'});
    assert.match(page.get('[role=alert]').textContent,/链接有效/);
    await page.click('.bw-new-form');
    assert(page.get('.bw-fields input'));
    assert.deepEqual(page.calls,['check']);
    page.w.close();
  }
  const revoked=await guest({checks:[true,false]});
  assert.match(revoked.get('[role=alert]').textContent,/غیرفعال/);
  assert(!revoked.get('.bw-new-form'));
  revoked.w.close();
  const offline=await guest({checks:[true,'offline',true,true],language:'en'});
  assert.match(offline.get('[role=alert]').textContent,/connection/);
  assert(!offline.get('.bw-new-form'));
  await offline.click('.guest-state button');
  assert.match(offline.get('[role=alert]').textContent,/link is active/);
  offline.w.close();
  const network=await guest({open:'network'});
  assert(!network.get('.bw-new-form'));
  await network.click('.assessment-back-action');
  assert.equal(network.w.location.hash,root+'/forms');
  assert.deepEqual(network.calls,['check','open']);
  network.w.close();
  const existing=await guest({open:'ok',path:'/new'});
  assert(existing.get('.bw-main-tile'));
  assert.deepEqual(existing.calls,['check','open']);
  existing.w.close();
  const fresh=await guest({respondent:null,key:null});
  assert(fresh.get('.bw-fields input'));
  assert.deepEqual(fresh.calls,['check']);
  fresh.w.close();
}

(async () => {
  const w = new JSDOM('<main></main>', {
    url:'https://example.test/assessment/?view=weighting#forms',runScripts:'outside-only'
  }).window;
  const get = selector => w.document.querySelector(selector);
  const tick = () => new Promise(resolve => setTimeout(resolve,0));
  const click = async selector => {
    const button=get(selector);
    assert(button && !button.disabled,selector);
    button.click();
    await tick();
  };
  w.HTMLDialogElement.prototype.showModal ??= function(){this.open=true};
  w.HTMLDialogElement.prototype.close ??= function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  let copied;
  Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async url=>{copied=url}}});
  for(const file of ['weighting-catalog.js','weighting-content.js','weighting.js']) w.eval(fs.readFileSync(file,'utf8'));

  const issued=[], revoked=[];
  async function requestRpc(name,{operation,args}) {
    assert.equal(name,'bamco_weighting');
    if(operation==='list_subcriteria')return {data:[]};
    if(operation==='list_invites')return {data:issued.filter(r=>!revoked.includes(r.panel)).reverse()
      .map(({panel})=>({panel,createdAt:'2026-12-15T10:00:00Z',responses:0}))};
    if(operation==='issue_invite'){
      issued.push({...args});
      return {data:{panel:args.panel}};
    }
    if(operation==='revoke_invite'){
      revoked.push(args.panel);
      return {data:{revoked:true}};
    }
    throw Error('Unexpected RPC '+operation);
  }
  const link = i => 'https://example.test/assessment/expert.html?lang=fa#invite/'+issued[i].panel+'/'+issued[i].invite;
  const current = () => get('dialog.bw-links[open] .bw-link-row input').value;
  w.BAMCO_WEIGHTING.mount(get('main'),{language:'fa',requestRpc,home(){}});
  await tick();
  assert(!get('details.bw-links, dialog.bw-links[open]'));
  assert.equal(issued.length,0);
  await click('.bw-issue');
  assert.equal(issued.length,1);
  assert.equal(current(),link(0));
  await click('.bw-copy-invite');
  assert.equal(copied,link(0));
  assert(get('.bw-copy-invite.is-copied'));
  assert.equal(get('.bw-link-preview bdi').textContent, link(0).slice(-6));
  w.navigator.clipboard.writeText=async()=>{throw new Error('Clipboard unavailable')};
  await click('.bw-copy-invite');
  const field=get('.bw-link-row input');
  assert.equal(field.selectionStart,0);
  assert.equal(field.selectionEnd,link(0).length);
  assert(get('.bw-link-feedback:not(.bw-copy-announcement)'));
  await click('.bw-close-invite');
  assert(!get('dialog.bw-links[open]'));
  await click('.bw-issue');
  assert.equal(issued.length,1,'Reopening must reuse the existing link');
  assert.equal(current(),link(0));
  await click('.bw-add-invite');
  assert.equal(issued.length,2);
  assert.notEqual(issued[0].panel,issued[1].panel);
  assert.equal(current(),link(1));
  await click('.bw-next-invite');
  assert.equal(current(),link(0));
  await click('.bw-previous-invite');
  assert.equal(current(),link(1));
  await click('.bw-revoke-invite');
  await click('.bw-invite-cancel');
  assert.equal(current(),link(1));
  await click('.bw-revoke-invite');
  assert.deepEqual(revoked,[]);
  await click('dialog.bw-links[open] .bw-confirm-revoke');
  assert.deepEqual(revoked,[issued[1].panel]);
  assert.equal(current(),link(0));
  await click('.bw-close-invite');
  w.localStorage.clear();
  await click('.bw-issue');
  assert(get('.bw-link-remote'));
  assert(!get('.bw-copy-invite'));
  assert.equal(issued.length,2);
  w.close();
  await guestTests();
  console.log('PASS invitation dialog, copy, scoped revocation, guest resume, recovery and retry.');
})().catch(error=>{console.error(error);process.exitCode=1});
