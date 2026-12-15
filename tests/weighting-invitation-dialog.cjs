const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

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
  console.log('PASS invitation dialog, copy, reopen, second invitation and scoped revocation.');
})().catch(error=>{console.error(error);process.exitCode=1});
