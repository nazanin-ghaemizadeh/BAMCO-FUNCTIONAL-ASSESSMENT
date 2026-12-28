const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM,VirtualConsole}=require('jsdom');
const {webcrypto}=require('node:crypto');
const tick=()=>new Promise(r=>setTimeout(r,0));
async function until(check){for(let i=0;i<80;i++){if(check())return;await tick()}assert.fail('Portal did not reach expected state')}
async function visit(admin,staff=false,legacyBookmark=false,grants=['active','drive']){
 const staffName='test_staff',staffPassword='Synthetic Password!42';
 const url='https://example.test/'+(legacyBookmark?'#staff=old_staff&key='+'ab'.repeat(24):'');
 const w=new JSDOM(fs.readFileSync('index.html','utf8'),{url,runScripts:'outside-only',virtualConsole:new VirtualConsole()}).window;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false};
 Object.defineProperty(w,'crypto',{value:webcrypto});
 const d=w.document;w.TextEncoder=TextEncoder;w.structuredClone=structuredClone;w.scrollTo=()=>{};
 const profile={id:'qa',name:'QA',email:'qa@example.invalid',admin,grants:admin?[]:grants};
 if(staff)profile.username=staffName;
 const calls=[],writes=[],activity=[];
 let newUser,issuedPassword,failCredential=false,allowRemoval=false;
 w.fetch=async(url,opts)=>{
  const path=new URL(url).pathname,data=JSON.parse(opts.body);calls.push(path);
  const response=(value,status=200)=>({ok:status<300,status,json:async()=>value});
  if(path==='/auth/v1/token'||path==='/functions/v1/assessment-staff-login'){
   assert.equal(path,staff?'/functions/v1/assessment-staff-login':'/auth/v1/token');
   const password=calls.length===1?'incorrect':staff?staffPassword:'synthetic-only';
   assert.deepEqual(data,staff?{username:staffName,password}:{email:profile.email,password});
   return password==='incorrect'?response({},400):response({access_token:'fixture-access',refresh_token:'fixture-refresh',expires_in:3600});
  }
  assert.equal(opts.headers.Authorization,'Bearer fixture-access');
  if(path==='/auth/v1/user'){assert.equal(opts.method,'PUT');assert.deepEqual(data,{current_password:'synthetic-only',password:'synthetic-next'});return response({id:'qa'})}
  if(path.endsWith('bamco_access_profile'))return response(profile);
  if(path.endsWith('bamco_functional_activity')){activity.push(data);return response(true)}
  if(path.endsWith('bamco_access_users')){assert(admin);return response(newUser?[profile,newUser]:[profile])}
  if(path.endsWith('bamco_remove_access')){
   assert(admin);assert.equal(data.staff_id,'new');
   if(!allowRemoval)return response({},503);
   newUser=null;return response(null);
  }
  if(path.endsWith('assessment-user-admin')){
   assert(admin);writes.push(data);
   newUser={id:'new',name:data.name,email:data.email+'@staff.bamco.invalid',username:data.email,grants:data.grants,admin:false};
   if(data.password)issuedPassword=data.password;
   return response({ok:true});
  }
  if(path.endsWith('bamco_staff_credential')){
   assert(admin);assert.equal(data.staff_id,newUser.id);
   return failCredential?response({},503):response({password:issuedPassword});
  }
  if(path.endsWith('bamco_assessment')){assert.equal(data.operation,'list');if(!admin)assert.equal(data.args.status,'active');return response([])}
  throw Error('Unexpected endpoint '+path);
 };
 for(const script of d.scripts)w.eval(script.textContent);
 assert.deepEqual(calls,[]);assert(d.querySelector('#workspaceMain').hidden);assert(!d.querySelector('#portalGate').hidden);
 assert.equal(d.querySelector('#portalGate').textContent.includes('بازیابی'),false);
 assert.equal(w.location.hash,'');
 assert.equal(d.querySelector('#portalEmail').value,'');
 assert(!d.querySelector('#portalTrust,#portalRemember'));
 d.querySelector('#portalEmail').value=staff?'  TEST_STAFF  ':profile.email;
 d.querySelector('#portalPassword').value='incorrect';
 const submit=f=>f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 submit(d.querySelector('#portalLogin'));await until(()=>d.querySelector('#portalNotice').textContent.includes('صحیح نیست'));
 assert(d.querySelector('#workspaceMain').hidden);
 d.querySelector('#portalPassword').value=staff?staffPassword:'synthetic-only';submit(d.querySelector('#portalLogin'));await until(()=>!d.querySelector('#workspaceMain').hidden);
 assert(d.querySelector('#portalGate').hidden);assert.equal(d.querySelector('#portalPassword').value,'');
 assert(!Object.keys(w.localStorage).some(k=>k.startsWith('bamco-functional.device.')));
 assert(activity.some(event=>event.action==='login'));
 const deadline=JSON.parse(w.sessionStorage.getItem('bamco-functional.auth.v1')).deadline;
 assert(deadline>Date.now()+10790000&&deadline<=Date.now()+10800000);
 assert(activity.some(event=>event.action==='visit'&&event.section==='home'));
 assert.equal(d.querySelectorAll('#portalTools button').length,1);
 const equipmentTitle='آپشن‌ها و اکسسوری‌ها';
 const settingsLabels=()=>[...d.querySelectorAll('.settings-grid button strong')].map(e=>e.textContent);
 if(admin){
  d.querySelector('[data-boot-screen="settings"]').click();
  assert.equal(d.querySelectorAll('.settings-grid button').length,9);
  assert(settingsLabels().includes(equipmentTitle));
  [...d.querySelectorAll('.settings-grid button')].find(button=>button.querySelector('strong')?.textContent==='مدیریت کاربران').click();await until(()=>d.querySelector('.portal-user-page .portal-person'));
  assert(!d.querySelector('#portalDialog').open);
  assert.equal(new URL(w.location.href).searchParams.get('view'),'users');
  d.querySelector('button.portal-person').click();
  const passwordForm=d.querySelector('.portal-user-page form');
  passwordForm.querySelector('[autocomplete=current-password]').value='synthetic-only';
  passwordForm.querySelector('[autocomplete=new-password]').value='synthetic-next';
  submit(passwordForm);await until(()=>d.querySelector('.portal-user-page').textContent.includes('تغییر کرد.'));
  d.querySelector('.portal-user-page button').click();await until(()=>d.querySelector('.portal-person'));
  d.querySelector('.assessment-page-toolbar .portal-add').click();
  const f=d.querySelector('.portal-user-page form'),fields=f.querySelectorAll('input');
  fields[0].value='Evaluator';fields[1].value='evaluator_test';fields[2].value='synthetic-example';
  const grant=(form,key)=>form.querySelector('input[data-grant="'+key+'"]');
  const equipment=grant(f,'equipment');
  assert(equipment.closest('fieldset').disabled);
  const bank=grant(f,'settings-equipment');
  assert.equal(bank.closest('label').textContent,equipmentTitle);
  assert(!bank.checked&&!bank.matches(':disabled'));
  bank.click();
  assert(bank.checked,'The equipment bank can be granted without active cases or history');
  bank.click();
  grant(f,'active').click();grant(f,'drive').click();
  assert(!equipment.closest('fieldset').disabled);
  assert(equipment.checked,'New case participants can record equipment by default');
  assert(!bank.checked,'Recording equipment does not grant bank management');
  submit(f);
  const directory=()=>d.querySelectorAll('button.portal-person');
  const credentialReads=()=>calls.filter(path=>path.endsWith('/bamco_staff_credential')).length;
  const openStaff=()=>directory()[1].click();
  const currentEditor=()=>d.querySelector('form.portal-editor');
  const visiblePassword=()=>currentEditor()?.querySelector('.portal-issued-password');
  const returnToList=()=>until(()=>directory().length===2);
  await returnToList();assert.equal(newUser.username,'evaluator_test');
  assert.deepEqual([...writes[0].grants].sort(),['active','drive','equipment','equipment-custom','settings-custom']);
  assert.equal(credentialReads(),0);assert(!d.querySelector('.portal-user-page').textContent.includes(issuedPassword));
  openStaff();await until(()=>visiblePassword()?.value===issuedPassword);
  assert.equal(visiblePassword().type,'text');assert(!visiblePassword().readOnly);
  assert.doesNotMatch(currentEditor().textContent,/کپی لینک|لینک اختصاصی|Copy sign-in link/);
  assert(!currentEditor().querySelector('.portal-account-tools input'));
  newUser.grants=['active','drive','settings-custom']; // An existing account predating equipment permissions.
  visiblePassword().value='discarded-fixture';currentEditor().querySelector('.portal-actions .portal-secondary').click();
  await returnToList();assert.equal(writes.length,1);
  openStaff();await until(()=>visiblePassword()?.value===issuedPassword);
  assert(grant(currentEditor(),'equipment').checked,'Preserve legacy case access');
  assert(!grant(currentEditor(),'settings-equipment').checked,'Legacy case access must not imply bank access');
  grant(currentEditor(),'equipment').click();
  grant(currentEditor(),'settings-equipment').click();
  visiblePassword().value='changed-fixture';assert.equal(issuedPassword,'synthetic-example');
  submit(currentEditor());await returnToList();assert.equal(issuedPassword,'changed-fixture');
  assert(newUser.grants.includes('equipment-custom')&&!newUser.grants.includes('equipment'));
  openStaff();await until(()=>visiblePassword()?.value==='changed-fixture');
  assert(!grant(currentEditor(),'equipment').checked,'Explicit restriction survives reopening');
  assert(grant(currentEditor(),'settings-equipment').checked,'Bank management survives reopening independently');
  currentEditor().querySelector('.portal-account-fields input').value='Renamed evaluator';
  currentEditor().querySelector('.portal-section-heading button').click();
  submit(currentEditor());await returnToList();
  assert.equal(writes.at(-1).password,'');assert.equal(newUser.grants.length,21);
  assert(newUser.grants.includes('equipment')&&newUser.grants.includes('equipment-custom'));
  assert(newUser.grants.includes('settings-equipment')&&newUser.grants.includes('settings-custom'));
  assert.equal(directory()[1].querySelector('.portal-access-summary').textContent,'همه بخش‌ها');
  assert(directory()[1].textContent.includes('Renamed evaluator'));
  failCredential=true;openStaff();await until(()=>currentEditor()?.textContent.includes('رمز فعلی دریافت نشد'));
  assert.equal(visiblePassword().value,'');assert(!visiblePassword().disabled);
  failCredential=false;currentEditor().querySelector('.portal-account-tools button:not([hidden])').click();
  await until(()=>visiblePassword()?.value==='changed-fixture');assert.equal(writes.length,3);
  const remove=()=>d.querySelector('.portal-remove').click();
  w.confirm=message=>{assert(message.includes(newUser.username));return false};remove();
  assert(!calls.some(path=>path.endsWith('bamco_remove_access')));assert(currentEditor());
  w.confirm=()=>true;remove();await until(()=>currentEditor()?.textContent.includes('حذف کاربر انجام نشد'));
  allowRemoval=true;remove();await until(()=>directory().length===1);
  assert(d.querySelector('.portal-save-note').textContent.includes('حذف شد'));assert(!newUser);
  directory()[0].click();assert(!d.querySelector('.portal-remove'));
 }else if(grants.includes('settings-equipment')){
  for(const card of d.querySelectorAll('[data-boot-screen]'))assert.equal(card.hidden,card.dataset.bootScreen!=='settings');
  d.querySelector('[data-boot-screen="settings"]').click();
  assert.deepEqual(settingsLabels(),[equipmentTitle]);
 }else{
  assert.equal(d.querySelectorAll('#portalTools button').length,1);
  for(const card of d.querySelectorAll('[data-boot-screen]'))assert.equal(card.hidden,!['active','settings'].includes(card.dataset.bootScreen));
  d.querySelector('[data-boot-screen="settings"]').click();
  assert.equal(d.querySelectorAll('.settings-grid button').length,3);
  assert(!settingsLabels().includes(equipmentTitle));
 }
 w.close();
}
async function testRestore(page,kind){
 const w=new JSDOM(fs.readFileSync(page,'utf8'),{url:'https://example.test/'+page,runScripts:'outside-only'}).window;
 const d=w.document, gate=d.getElementById('portalGate'),workspace=d.getElementById('workspaceMain'),state=d.getElementById('portalSessionState');
 assert(gate.hidden && workspace.hidden,'Neither screen should paint before session selection');
 w.sessionStorage.setItem('bamco-functional.auth.v1',JSON.stringify({access_token:'fixture',refresh_token:'fixture-refresh',until:Date.now()+3600000}));
 let respond,opened=0;
 const defer=w.setTimeout.bind(w);
 w.setTimeout=(fn,ms,...args)=>defer(fn,ms===750?0:ms,...args);
 w.fetch=(url,options)=>options.method==='GET'?Promise.resolve({ok:false,status:503}):
  new Promise(r=>respond=(data,status=200)=>r({ok:status===200,status,json:async()=>data}));
 w.eval(d.getElementById('portal-runtime').textContent);
 const boot=w.BAMCO_PORTAL.start(()=>opened++,'fa');
 await until(()=>respond);
 assert(gate.hidden && workspace.hidden && !state.hidden,'Wait for the profile without painting either form or protected content');
 const user={id:'fixture',admin:false,grants:['active']};
 if(kind==='rejected'){
  respond({},401);await boot;
  assert(!gate.hidden && workspace.hidden && state.hidden);assert.equal(opened,0);
 }else{
  if(kind==='retry'){
   const first=respond;respond=null;
   first({},503);await until(()=>respond);
   assert(gate.hidden && workspace.hidden && !state.hidden && d.getElementById('portalSessionRetry').hidden);
   respond({},503);await boot;
   assert(gate.hidden && workspace.hidden && !state.hidden);
   respond=null;d.getElementById('portalSessionRetry').click();await until(()=>respond);
  }
  respond(user);await boot;await until(()=>opened===1);
  assert(gate.hidden && !workspace.hidden && state.hidden);
 }
 w.close();
}
async function testConnection(page,scenario){
 const w=new JSDOM(fs.readFileSync(page,'utf8'),{url:'https://example.test/'+page,runScripts:'outside-only'}).window;
 try{
  const d=w.document,get=id=>d.getElementById(id),key='bamco-functional.auth.v1';
  const form=get('portalLogin'),gate=get('portalGate'),workspace=get('workspaceMain'),state=get('portalSessionState');
  const response=(data,status=200)=>({ok:status<300,status,json:async()=>data});
  const defer=w.setTimeout.bind(w);
  w.setTimeout=(fn,ms,...args)=>defer(fn,ms===750?0:ms===15000?8:ms,...args);
  let logins=0,reads=0,opened=0,logouts=0,probes=0;
  w.fetch=async(url,opts)=>{
   if(opts.method==='GET'){
    probes++;
    assert.equal(opts.headers.Authorization,undefined);assert.equal(opts.body,undefined);
    assert.equal(opts.redirect,'error');
    return response({ready:scenario==='alternate'});
   }
   if(scenario==='alternate'&&probes)assert(new URL(url).hostname.endsWith('.functions.supabase.co'));
   if(url.includes('assessment-staff-login')){
    logins++;
    if(scenario==='alternate'&&logins===1)throw new TypeError('Network interrupted');
    if(scenario==='throttled')return response({},429);
    if(scenario==='timeout'&&logins===1)return new Promise((resolve,reject)=>{
     opts.signal.addEventListener('abort',()=>reject(opts.signal.reason));
    });
    if(scenario==='incomplete')return response({});
    return response({access_token:'access',refresh_token:'refresh',expires_in:3600});
   }
   assert.equal(opts.headers.Authorization,'Bearer access');
   if(url.includes('bamco_access_profile')){
    reads++;
    if(scenario==='denied')return response(null);
    if(scenario==='drop'&&reads===1)throw new TypeError('Network interrupted');
    if(scenario==='truncated'&&reads===1)return {ok:true,status:200,json:async()=>{throw SyntaxError()}};
    if(['retry','online','back'].includes(scenario)&&reads<=2)return response({},503);
    return response({id:'fixture',grants:['active']});
   }
   if(url.includes('/logout'))logouts++;
   if(url.includes('bamco_functional_activity'))return new Promise(()=>{});
   return response({});
  };
  w.eval(get('portal-runtime').textContent);
  await w.BAMCO_PORTAL.start(()=>opened++,'fa');
  get('portalEmail').value='fixture';get('portalPassword').value='fixture-only';
  await form.onsubmit(new w.Event('submit'));
  assert.equal(logins,['timeout','incomplete','alternate'].includes(scenario)?2:1);
  if(scenario==='alternate'){
   assert.equal(probes,1);assert.equal(w.sessionStorage.getItem('bamco-functional.connection.v1'),'functions');
   assert.equal(reads,1);
  }
  if(scenario==='denied'||scenario==='throttled')assert.equal(probes,0);
  assert(!form.querySelector('[type=submit]').disabled);
  if(['denied','throttled','incomplete'].includes(scenario)){
   assert.equal(reads,scenario==='denied'?1:0);
   assert.equal(opened,0);assert(!gate.hidden&&workspace.hidden&&state.hidden);
   assert.equal(w.sessionStorage.getItem(key),null);return;
  }
  assert.equal(get('portalPassword').value,'');
  if(['retry','online','back'].includes(scenario)){
   assert.equal(reads,2);assert.equal(opened,0);assert(gate.hidden && workspace.hidden && !state.hidden);
   assert(!get('portalSessionRetry').hidden&&!get('portalSessionBack').hidden);
   if(scenario==='back'){
    get('portalSessionBack').click();w.dispatchEvent(new w.Event('online'));await tick();
    assert(!gate.hidden&&workspace.hidden&&state.hidden);
    assert.equal(w.sessionStorage.getItem(key),null);assert.equal(logouts,1);assert.equal(reads,2);return;
   }
   if(scenario==='online')w.dispatchEvent(new w.Event('online'));else get('portalSessionRetry').click();
   get('portalSessionRetry').click();
   await until(()=>opened===1);
   assert.equal(reads,3);assert.equal(logins,1);
  }
  assert.equal(opened,1);assert(gate.hidden && !workspace.hidden && state.hidden);
  assert(w.BAMCO_PORTAL.can('active'));
 }finally{w.close()}
}
async function testLimit(page,scenario){
 const w=new JSDOM(fs.readFileSync(page,'utf8'),{url:'https://example.test/'+page,runScripts:'outside-only',virtualConsole:new VirtualConsole()}).window;
 const d=w.document,key='bamco-functional.auth.v1',hour=3600000,base=Date.now();
 let now=base,opened=0,refreshes=0,logout=0,finishRefresh;
 const timers=new Map();let seq=0;
 w.Date.now=()=>now;
 w.setTimeout=(callback,delay)=>{timers.set(++seq,{at:now+delay,callback});return seq};
 w.clearTimeout=id=>timers.delete(id);
 function fire(){for(const [id,t] of [...timers])if(t.at<=now&&timers.delete(id))t.callback()}
 const read=()=>JSON.parse(w.sessionStorage.getItem(key));
 w.sessionStorage.setItem(key,JSON.stringify({access_token:'fixture',refresh_token:'fixture-refresh',until:now+hour,
  ...(scenario==='server'?{}:{deadline:scenario==='past'?base-1:base+3*hour})}));
 w.fetch=async url=>{
  const response=value=>({ok:true,status:200,json:async()=>value});
  if(url.includes('bamco_access_profile'))return response({id:'test',grants:['drive'],sessionRemainingMs:scenario==='server'?120000:3*hour});
  if(url.includes('grant_type=refresh_token')){
   refreshes++;
   if(scenario==='race')await new Promise(r=>finishRefresh=r);
   return response({access_token:'refreshed',refresh_token:'next',expires_in:14400});
  }
  if(url.includes('logout?scope=local')){logout++;return response({})}
  throw Error('Unexpected request');
 };
 w.eval(d.getElementById('portal-runtime').textContent);
 const api=w.BAMCO_PORTAL;await api.start(()=>opened++,'fa');
 if(scenario==='server'){
  assert.equal(read().deadline,base+120000);fire();assert(d.getElementById('portalExpiry'));
  now=base+120000;w.dispatchEvent(new w.Event('focus'));
 }else if(scenario!=='past'){
  assert.equal(opened,1);
  now=base+hour;
  const refresh=api.token();
  if(scenario==='race'){
   await until(()=>!!finishRefresh);
   now=base+3*hour;
   finishRefresh();await assert.rejects(refresh);
  }else{
   assert.equal(await refresh,'refreshed');assert.equal(refreshes,1);
   assert.equal(read().deadline,base+3*hour,'refresh cannot extend a session');
   now=base+3*hour-300000;fire();assert(d.getElementById('portalExpiry'));
   now=base+3*hour-1;assert.equal(await api.token(),'refreshed');
   now++;fire();
  }
 }else assert.equal(opened,0);
 assert.equal(logout,1);
 assert.equal(read(),null);assert.equal(api.user,null);
 assert(d.getElementById('workspaceMain').hidden);assert(!d.getElementById('portalGate').hidden);
 await assert.rejects(api.token());w.close();
}
(async()=>{
 for(const page of ['index.html','case.html'])for(const kind of ['valid','retry','rejected'])await testRestore(page,kind);
 for(const kind of ['timeout','drop','truncated','retry','online','back','denied','throttled','incomplete','alternate'])await testConnection('index.html',kind);
 for(const kind of ['past','server','timer','race'])await testLimit('case.html',kind);
 await visit(false);await visit(true);await visit(false,true);await visit(false,true,true);
 await visit(false,true,false,['active','drive','equipment','equipment-custom']);
 await visit(false,true,false,['settings-equipment','settings-custom','equipment-custom']);
 console.log('PASS email and username sign-in, obsolete bookmarks, session expiry, staff editing, equipment access and credential retry.');
})().catch(e=>{console.error(e);process.exit(1)});
