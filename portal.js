(() => {
'use strict';
const root='https://cwpfzvcwuiawjtvsnpkq.supabase.co';
const functionsRoot='https://cwpfzvcwuiawjtvsnpkq.functions.supabase.co';
const connection=functionsRoot+'/assessment-connection';
const routeKey='bamco-functional.connection.v1';
let alternate=false;
try{alternate=sessionStorage.getItem(routeKey)==='functions'}catch{}
function selectRoute(value){
 alternate=value;
 try{if(value)sessionStorage.setItem(routeKey,'functions');else sessionStorage.removeItem(routeKey)}catch{}
}
function functionURL(url){
 const prefix=root+'/functions/v1/';
 return alternate&&url.startsWith(prefix)?functionsRoot+'/'+url.slice(prefix.length):url;
}
function endpoint(path,body){
 if(!alternate)return root+path;
 if(path.startsWith('/functions/v1/'))return functionURL(root+path);
 const files='/storage/v1/object/';
 if(path.startsWith(files)){
  const file=body?.prefixes?.[0]||path.slice(files.length).replace(/^(?:authenticated\/)?bamco-assessment-minutes\//,'');
  return connection+'?op=minutes&file='+encodeURIComponent(file);
 }
 const rpc='/rest/v1/rpc/';
 const op=path.startsWith(rpc)?path.slice(rpc.length):({
  '/auth/v1/token?grant_type=password':'password',
  '/auth/v1/token?grant_type=refresh_token':'refresh',
  '/auth/v1/user':'password-change',
  '/auth/v1/logout?scope=local':'logout'
 })[path];
 if(!op)throw Error('Unsupported request');
 return connection+'?op='+encodeURIComponent(op);
}
// A probe contains neither a password nor a bearer token. Only this project's
// two hard-coded HTTPS origins can be selected. Never follow a redirect.
async function reachable(useAlternate){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
 try{
  const r=await fetch(useAlternate?connection:root+'/auth/v1/health',{
   method:'GET',headers:useAlternate?{}:{apikey:apiKey},cache:'no-store',
   redirect:'error',credentials:'omit',signal:controller.signal
  });
  if(!r.ok)return false;
  const result=await r.json();
  return useAlternate?result?.ready===true:Boolean(result?.name||result?.version||result?.ready);
 }catch{return false}finally{clearTimeout(timer)}
}
const apiKey='sb_publishable_EWHLDNy9MiO26ZqdRYvSxQ_UU9pe3GM';
const key='bamco-functional.auth.v1';
const $=id=>document.getElementById(id);
const words={
 motto1:['کیفیت از','Quality starts with','品质源于'],motto2:['ارزیابی دقیق','precise assessment','精准评估'],motto3:['آغاز می‌شود.','.','。'],
 signIn:['ورود به سامانه','Sign in','登录系统'],username:['نام کاربری','Username','用户名'],email:['نام کاربری یا ایمیل','Username or email','用户名或邮箱'],password:['رمز عبور','Password','密码'],
 show:['نمایش رمز عبور','Show password','显示密码'],hide:['پنهان کردن رمز عبور','Hide password','隐藏密码'],close:['بستن','Close','关闭'],
 ownPassword:['تغییر رمز من','Change my password','修改我的密码'],currentPassword:['رمز عبور فعلی','Current password','当前密码'],
 newPass:['رمز عبور جدید','New password','新密码'],set:['ذخیره رمز عبور','Save password','保存密码'],
 changed:['رمز عبور شما تغییر کرد.','Your password was changed.','您的密码已修改。'],
 savedPass:['رمز ذخیره شد. اکنون وارد شوید.','Password saved. You can now sign in.','密码已保存，请登录。'],
 loginFailed:['نام کاربری یا رمز عبور صحیح نیست.','Incorrect username or password.','用户名或密码有误。'],forbidden:['این حساب مجوز ورود به سامانه را ندارد.','This account has no portal access.','此账户无权访问此系统。'],
 network:['اتصال به سرویس برقرار نشد. دوباره تلاش کنید.','Could not reach the service. Try again.','无法连接服务，请重试。'],
 reconnect:['ارتباط قطع شد. در حال تلاش دوباره…','Connection interrupted. Retrying…','连接中断，正在重试…'],
 offline:['اتصال اینترنت قطع است. پس از برقراری اتصال دوباره تلاش کنید.','You are offline. Reconnect and try again.','网络已断开，请联网后重试。'],
 signInUnavailable:['سرویس ورود پاسخ نداد. اتصال شبکه را بررسی کنید و دوباره وارد شوید.','The sign-in service did not respond. Check your connection and sign in again.','登录服务未响应，请检查网络连接后重新登录。'],
 bothUnavailable:['هیچ‌کدام از دو مسیر ورود پاسخ نداد. با یک شبکه دیگر امتحان کنید.','Neither sign-in route responded. Try another network.','两条登录线路均未响应，请尝试切换网络。'],
 switching:['در حال بررسی مسیر دوم اتصال…','Checking the alternate connection…','正在检查备用连接…'],
 accessUnavailable:['دریافت سطح دسترسی انجام نشد. برای ادامه با همین حساب، «تلاش دوباره» را بزنید.','Could not load permissions. Select Retry to continue with this account.','未能获取访问权限。请选择“重试”以继续使用此账户。'],
 sessionEnded:['نشست شما پایان یافته است. دوباره وارد شوید.','Your session has ended. Please sign in again.','会话已结束，请重新登录。'],
 backToLogin:['بازگشت به صفحه ورود','Back to sign-in','返回登录页'],
 openFailed:['سامانه باز نشد. صفحه را دوباره بارگذاری کنید.','Could not open the workspace. Reload the page.','无法打开工作区，请重新加载页面。'],
 limited:['تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.','Too many attempts. Try again shortly.','请求过多，请稍后重试。'],
 out:['خروج','Sign out','退出'],users:['مدیریت کاربران','User management','用户管理'],add:['تعریف کاربر','Add user','添加用户'],edit:['ویرایش','Edit','编辑'],
 editUser:['ویرایش کاربر','Edit user','编辑用户'],account:['اطلاعات حساب','Account details','账户信息'],permissions:['سطح دسترسی','Permissions','访问权限'],
 allGrants:['همه بخش‌ها','All sections','全部模块'],noGrants:['بدون دسترسی','No access','无权限'],sections:['بخش','sections','个模块'],
 selectAll:['انتخاب همه','Select all','全选'],clearAll:['برداشتن همه','Clear all','取消全选'],
 savedUser:['اطلاعات کاربر ذخیره شد.','User saved.','用户信息已保存。'],retry:['تلاش دوباره','Retry','重试'],
 loadingPassword:['در حال دریافت رمز…','Loading password…','正在读取密码…'],readFailed:['رمز فعلی دریافت نشد. می‌توانید رمز جدید بنویسید.','Could not load the current password. You can enter a replacement.','未能读取当前密码，可以输入新密码。'],
 full:['دسترسی کامل مدیر','Full administrator access','完整管理权限'],name:['نام و نام خانوادگی','Full name','姓名'],
 optional:['رمز جدید (اختیاری)','New password (optional)','新密码（可选）'],save:['ذخیره کاربر','Save user','保存用户'],back:['بازگشت','Back','返回'],
 error:['ذخیره انجام نشد. اطلاعات را بررسی کنید و دوباره تلاش کنید.','Could not save. Check the form and try again.','保存失败，请检查后重试。'],
 removeUser:['حذف کاربر','Remove user','移除用户'],userRemoved:['کاربر از سامانه حذف شد.','User removed from this application.','用户已从本系统移除。'],
 removePrompt:['«{user}» از سامانه ارزیابی عملکرد خودرو حذف شود؟ با حذف کاربر، دسترسی او قطع می‌شود و سوابق ارزیابی حفظ می‌شوند.','Remove {user} from Vehicle Performance Assessment? Their access will end and assessment records will be kept.','要从车辆性能评估系统移除 {user} 吗？该用户将失去访问权限，已有的评估记录将保留。'],
 removeFailed:['حذف کاربر انجام نشد. دوباره تلاش کنید.','Could not remove the user. Try again.','未能移除用户，请重试。'],
 restoredEmail:['دسترسی کاربر برقرار شد. برای ورود از رمز فعلی حساب ایمیل استفاده می‌شود.','Access restored. Sign in with the existing account password.','访问权限已恢复，请使用该邮箱账户的现有密码登录。'],
 duplicate:['این نام کاربری قبلا ثبت شده است.','This login is already registered.','此邮箱已注册。'],
 main:['بخش‌های اصلی','Main sections','主要模块'],inside:['داخل هر پرونده','Inside each case','档案内模块'],
 equipment:['آپشن‌ها و اکسسوری‌ها','Options & accessories','选装配置与附件'],
 active:['ارزیابی‌های فعال','Active assessments','进行中的评估'],history:['تاریخچه ارزیابی‌ها','Assessment history','评估历史'],weighting:['وزن‌دهی','Weighting','权重设置'],observer:['نظارت بر موقعیت مکانی','Location monitoring','位置监控'],
 setup:['مشخصات خودرو','Vehicle specifications','车辆规格'],drive:['قابلیت رانندگی','Drivability','驾驶性能'],durability:['آزمون دوام','Durability testing','耐久试验'],static:['بررسی استاتیک','Static inspection','静态检查'],
 comprehensive:['ارزیابی جامع','Comprehensive assessment','综合评估'],results:['گزارش و نتایج','Reports and results','报告与结果'],
 weak:['رمز باید حداقل ۸ نویسه و حداکثر ۷۲ بایت باشد.','Use at least 8 characters and at most 72 bytes.','密码至少八个字符，最多七十二字节。'],
 managedWeak:['رمز باید حداقل ۶ نویسه و حداکثر ۷۲ بایت باشد.','Use at least 6 characters and at most 72 bytes.','密码至少六个字符，最多七十二字节。'],
 resume:['در حال باز کردن سامانه…','Opening the workspace…','正在打开工作区…'],
 wait:['در حال اتصال…','Connecting…','正在连接…'],car:['خودروی خندان در حال ارزیابی','A smiling car being inspected','正在接受检查的微笑汽车']
};
const staffDomain='staff.bamco.invalid';
const isHandle=value=>/^[a-z][a-z0-9_]{2,31}$/.test(value);
function clearLegacyLogin(){
 // Old bookmarks should open the regular sign-in form without their fragment.
 if(new URLSearchParams(location.hash.slice(1)).has('staff'))history.replaceState(null,'',location.pathname+location.search);
 try{
  for(const name of Object.keys(localStorage))if(name.startsWith('bamco-functional.device.'))localStorage.removeItem(name);
 }catch{}
}
function signIn(input,password){
 const username=input.trim().toLowerCase();
 if(isHandle(username))return accessRequest('/functions/v1/assessment-staff-login',{username,password});
 if(!username.includes('@')||username.endsWith('@'+staffDomain))throw Object.assign(Error(),{ui:'loginFailed'});
 return accessRequest('/auth/v1/token?grant_type=password',{email:username,password});
}
const groups={main:['active','history','weighting','observer'],inside:['setup','drive','durability','static','comprehensive','results','equipment']};
function granted(person,id){
 if(!person)return id==='equipment';
 const has=key=>person.grants.includes(key);
 if(groups.inside.includes(id)&&!has('active')&&!has('history'))return false;
 if(id==='equipment'&&!has('equipment-custom'))return groups.inside.some(has);
 if(['questions','routes','prompts'].includes(id)&&!has('settings-custom'))return true;
 return has(id);
}
words.settingsGroup=['تنظیمات','Settings','设置'];
function configureSections(sections){
 Object.assign(words,sections);
 groups.settingsGroup=Object.keys(sections);
}
let userPage;
function userHost(title){
 if(!userPage?.isConnected)return openDialog(title);
 userPage.closest('.functional-settings')?.querySelector('.portal-add')?.remove();
 userPage.replaceChildren();
 if(title!=='users')userPage.append(element('h2',t(title)));
 return userPage;
}
function userViewActive(el){return el.isConnected&&(userPage?.contains(el)||$('portalDialog').open)}
let session,profile,refreshing,startWorkspace,lang='fa';
const t=id=>words[id][['fa','en','zh'].indexOf(lang)]||words[id][0];
const can=id=>Boolean(profile&&(profile.admin||profile.grants.includes(id)));
function element(tag,text,cls){const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el}
function button(label,fn,cls='portal-secondary'){const b=element('button',t(label),cls);b.type='button';b.onclick=fn;return b}
function notice(id=''){
 const node=$('portalNotice');
 if(id)node.dataset.pt=id;else delete node.dataset.pt;
 node.textContent=id?t(id):'';
}
const maxSessionMs=3*60*60*1000,warningMs=5*60*1000;
let expiryTimer,noticeTimer;
function storeSession(){
 try{if(session)sessionStorage.setItem(key,JSON.stringify(session));else sessionStorage.removeItem(key)}catch{}
}
function warnExpiry(){
 if(!session||!profile||expired())return;
 let banner=$('portalExpiry');
 if(!banner){
  banner=element('div');banner.id='portalExpiry';banner.setAttribute('role','status');
  document.body.append(banner);
 }
 banner.textContent=lang==='fa'?'کمتر از ۵ دقیقه تا خروج خودکار مانده است. تغییرات را ذخیره کنید.':lang==='zh'?'距离自动退出不足 5 分钟，请保存更改。':'Automatic sign-out in under 5 minutes. Save your changes.';
}
function schedule(){
 clearTimeout(expiryTimer);clearTimeout(noticeTimer);
 if(!session){$('portalExpiry')?.remove();return}
 const left=session.deadline-Date.now();
 expiryTimer=setTimeout(()=>{if(!expired())schedule()},Math.max(0,left));
 if(profile)noticeTimer=setTimeout(warnExpiry,Math.max(0,left-warningMs));
}
function remember(s,deadline=Date.now()+maxSessionMs){
 session=s?{access_token:s.access_token,refresh_token:s.refresh_token,until:Date.now()+1000*(s.expires_in||3600),deadline}:null;
 storeSession();schedule();
}
function expired(){
 if(!session||Date.now()<session.deadline)return false;
 const access=session.access_token;
 lock();
 // Remove access immediately, even when the network is down or a refresh races expiry.
 document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
 document.dispatchEvent(new Event('bamco:session-expired'));
 fetch(endpoint('/auth/v1/logout?scope=local'),{method:'POST',keepalive:true,redirect:'error',headers:{apikey:apiKey,Authorization:'Bearer '+access}}).catch(()=>{});
 location.replace('./');
 return true;
}
function applyLimit(p,since){
 if(!session)return false;
 if(Number.isFinite(p?.sessionRemainingMs)){
  session.deadline=Math.min(session.deadline,since+p.sessionRemainingMs);
  storeSession();
 }
 if(expired())return false;
 schedule();return true;
}
async function request(path,body,token,method='POST',signal,requireJson=false){
 // Both public sign-in functions parse JSON directly. Avoid a separate OPTIONS
 // round-trip for those two paths. All protected calls retain their bearer.
 const simple=path==='/functions/v1/assessment-staff-login'||(alternate&&path.startsWith('/auth/v1/token?'));
 const headers=simple?{'Content-Type':'text/plain;charset=UTF-8'}:
  {apikey:apiKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};
 const response=await fetch(endpoint(path,body),{method,signal,cache:'no-store',redirect:'error',credentials:'omit',headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await response.json().catch(()=>{if(requireJson&&response.ok)throw Object.assign(Error('Incomplete response'),{unavailable:true});return null});
 if(!response.ok){const e=new Error('Request failed');e.status=response.status;e.code=data?.error||data?.code;throw e}
 return data;
}
// Only the sign-in exchange, session refresh and permission check use this policy.
// Never replay a business write or an explicit credential/permission rejection.
const profilePath='/rest/v1/rpc/bamco_access_profile';
async function accessRequest(path,body,access){
 const owner=session,startedAt=Date.now();
 let failedProbe=false;
 for(let attempt=0;;attempt++){
  const onBackup=alternate;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
   const data=await request(path,body,access,'POST',controller.signal,true);
   if(path!==profilePath && (!data || typeof data.access_token!=='string'||!data.access_token||
     typeof data.refresh_token!=='string'||!data.refresh_token))throw Object.assign(Error('Incomplete session'),{unavailable:true});
   return data;
  }catch(e){
   // A definite HTTP rejection takes precedence even if its body timed out.
   const transient=e.status ? [408,500,502,503,504,520,521,522,523,524].includes(e.status) :
    controller.signal.aborted||e.name==='TypeError'||e.name==='NetworkError'||e.name==='TimeoutError'||e.unavailable;
   if(!transient)throw e;
   e.unavailable=true;
   // A delayed refresh may have rotated the previous token already.
   if(attempt||navigator.onLine===false||(path.includes('refresh_token')&&Date.now()-startedAt>8000)){
    if(failedProbe&&!e.status)e.noRoute=true;
    throw e;
   }
  }finally{clearTimeout(timer)}
  if(!owner)notice('switching');
  else if(!$('portalSessionState').hidden)sessionStatus('switching');
  const [available]=await Promise.all([reachable(!onBackup),new Promise(resolve=>setTimeout(resolve,750))]);
  if(session!==owner||expired())throw Error('Session changed');
  if(available)selectRoute(!onBackup);
  else failedProbe=true;
  if(!owner)notice('reconnect');
  else if(!$('portalSessionState').hidden)sessionStatus('reconnect');
 }
}
function lock(){remember(null);profile=null;$('portalSessionState').hidden=true;$('workspaceMain').hidden=true;$('portalGate').hidden=false;$('portalTools').hidden=true;if($('portalDialog').open)$('portalDialog').close()}
async function token(){
 if(!session||expired())throw Error('No session');
 if(Date.now()+60000<session.until)return session.access_token;
 if(!refreshing){const old=session;refreshing=accessRequest('/auth/v1/token?grant_type=refresh_token',{refresh_token:old.refresh_token}).then(s=>{if(session!==old||expired())throw Error('Session changed');remember(s,old.deadline);return session.access_token}).catch(e=>{if(session===old&&[400,401,403].includes(e.status)){lock();location.reload()}throw e}).finally(()=>refreshing=null)}
 return refreshing;
}
async function rpc(name,args={},signal){try{return {data:await request('/rest/v1/rpc/'+name,args,await token(),'POST',signal),error:null}}catch(error){return {data:null,error}}}
// Private storage only. Object access is checked against the case on every request.
async function minuteFile(path,{method='GET',file,signal}={}){
 const bucket='bamco-assessment-minutes';
 if(!/^[a-zA-Z0-9_/-]+[.][a-z]+$/.test(path)||!['GET','POST','DELETE'].includes(method))throw Error('Invalid attachment');
 const base='/storage/v1/object/',access=await token();
 if(method==='DELETE'){
  await request(base+bucket,{prefixes:[path]},access,'DELETE',signal);
  return true;
 }
 const upload=method==='POST';
 const headers={apikey:apiKey,Authorization:'Bearer '+access};
 if(upload){headers['Content-Type']=file.type;headers['x-upsert']='false'}
 const response=await fetch(endpoint(base+(upload?'':'authenticated/')+bucket+'/'+path),{
  method,headers,cache:'no-store',redirect:'error',signal,body:upload?file:undefined
 });
 if(!response.ok){const e=new Error('Attachment request failed');e.status=response.status;throw e}
 return upload?true:response.blob();
}
// Realtime carries only a revision hint. Read the actual case through the normal, authorized RPC.
function watchAssessment(id,onRevision,onConnection){
 if(alternate||typeof window.WebSocket!=='function'||!session||!profile||!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id))return ()=>{};
 const topic='realtime:bamco-case:'+id.toLowerCase(),account=profile.id;
 const endpoint=root.replace(/^https:/,'wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(apiKey)+'&vsn=1.0.0';
 let current,retry,stopped=false,delay=1000;
 function disconnect(){
  const c=current;
  if(!c)return;
  current=null;
  clearTimeout(c.timeout);clearInterval(c.pulse);
  if(c.socket){
   c.socket.onmessage=c.socket.onopen=c.socket.onclose=c.socket.onerror=null;
   try{c.socket.close()}catch{}
  }
  onConnection?.(false);
 }
 function stop(){
  stopped=true;clearTimeout(retry);
  document.removeEventListener('bamco:session-expired',stop);
  disconnect();
 }
 async function connect(){
  if(stopped||!session||profile?.id!==account)return stop();
  const c=current={};
  let serial=0,access,joined=false,heartbeat;
  function lost(){
   if(current!==c)return;
   disconnect();
   if(stopped||!session||profile?.id!==account)return stop();
   retry=setTimeout(connect,delay+Math.random()*500);
   delay=Math.min(delay*2,30000);
  }
  function send(event,payload,channel=topic){
   const ref=String(++serial);
   try{c.socket.send(JSON.stringify({topic:channel,event,payload,ref,join_ref:channel===topic?'1':null}))}
   catch{lost()}
   return ref;
  }
  c.timeout=setTimeout(lost,12000);
  try{
   access=await token();
   if(current!==c)return;
   const socket=c.socket=new window.WebSocket(endpoint);
   socket.onerror=socket.onclose=lost;
   socket.onopen=()=>send('phx_join',{access_token:access,config:{
    private:true,broadcast:{ack:false,self:false},presence:{enabled:false,key:''},postgres_changes:[]
   }});
   socket.onmessage=({data})=>{
    if(current!==c)return;
    let m;
    try{m=JSON.parse(data)}catch{return}
    if(m?.topic==='phoenix'&&m.event==='phx_reply'&&heartbeat&&m.ref===heartbeat){
     if(m.payload?.status!=='ok')return lost();
     heartbeat=null;delay=1000;return;
    }
    if(m?.topic!==topic)return;
    if(m.event==='phx_close'||m.event==='phx_error'||(m.event==='system'&&m.payload?.status==='error'))return lost();
    if(m.event==='phx_reply'){
     if(m.payload?.status!=='ok')return lost();
     if(m.ref!=='1'||joined)return;
     joined=true;clearTimeout(c.timeout);
     c.pulse=setInterval(async()=>{
      if(current!==c)return;
      if(heartbeat)return lost();
      heartbeat=send('heartbeat',{},'phoenix');
      try{
       const fresh=await token();
       if(current!==c)return;
       if(fresh!==access){access=fresh;send('access_token',{access_token:access})}
      }catch{lost()}
     },20000);
     onConnection?.(true);
    }else if(joined&&m.event==='broadcast'&&m.payload?.event==='revision'){
     const revision=m.payload.payload?.revision;
     if(Number.isSafeInteger(revision)&&revision>=0)onRevision(revision);
    }
   };
  }catch{lost()}
 }
 document.addEventListener('bamco:session-expired',stop);
 connect();
 return stop;
}
function applyLanguage(value){
 lang=value;for(const el of document.querySelectorAll('[data-pt]'))el.textContent=t(el.dataset.pt);
 $('portalClose').setAttribute('aria-label',t('close'));$('portalCar').alt=t('car');$('portalReveal').setAttribute('aria-label',t($('portalPassword').type==='text'?'hide':'show'));
 if(profile)toolsBar();
 if($('portalExpiry'))warnExpiry();
}
let lastVisit='';
async function activity(action,section='',assessmentId){
 if(!profile)return false;
 try{
  return await request('/rest/v1/rpc/bamco_functional_activity',
   {action,section,...(assessmentId?{assessment_id:assessmentId}:{})},await token(),'POST',AbortSignal.timeout(3000));
 }catch{return false}
}
function visit(section,assessmentId){
 const key=section+':'+(assessmentId||'');
 if(key===lastVisit)return;
 lastVisit=key;
 activity('visit',section,assessmentId).then(saved=>{if(!saved&&lastVisit===key)lastVisit=''});
}
async function authenticate(interactive=false){
 const access=await token(),owner=session,since=Date.now();
 const p=await accessRequest(profilePath,{},access);
 if(owner!==session||expired())return;
 if(!applyLimit(p,since))throw Error('Session ended');
 if(!p||!Array.isArray(p.grants)){lock();throw Object.assign(Error('No portal access'),{accessDenied:true})}
 profile=p;schedule();if(interactive)void activity('login');
 if(profile!==p||expired())return;
 $('portalSessionState').hidden=true;$('portalGate').hidden=true;$('workspaceMain').hidden=false;toolsBar();startWorkspace();
}
function messageFor(e,fallback){if(e.status===429)return 'limited';if(e.accessDenied)return 'forbidden';if(!e.status||e.status>=500)return 'network';return fallback}
let checking=false;
async function recheck(){
 if(expired()||!profile||checking||document.visibilityState==='hidden')return;
 checking=true;
 try{
  const access=await token(),since=Date.now();
  const current=await accessRequest(profilePath,{},access);
  if(!profile||!applyLimit(current,since))return;
  if(!current){lock();location.reload();return}
  if(current.admin!==profile.admin||JSON.stringify(current.grants)!==JSON.stringify(profile.grants)){
    $('workspaceMain').hidden=true;location.reload();
  }
 }catch(e){if(e.status===401||e.status===403){lock();location.reload()}}finally{checking=false}
}
async function signOut(){
 if(window.BAMCO_CASES?.hasUnsaved?.()&&!confirm(lang==='fa'?'تغییرات ذخیره‌نشده دارید. خارج می‌شوید؟':lang==='en'?'Discard unsaved changes and sign out?':'放弃未保存的更改并退出？'))return;
 const currentSection=lastVisit.split(':')[0];
 await activity('logout',currentSection,lastVisit.split(':')[1]);
 const access=session?.access_token;try{if(access)await request('/auth/v1/logout?scope=local',{},access)}finally{lock();location.replace('./')}
}
function toolsBar(){
 const host=$('portalTools');host.hidden=false;host.replaceChildren();
 host.append(button('out',signOut));
}
function openDialog(title){
 $('portalDialogTitle').textContent=t(title);const host=$('portalDialogBody');host.replaceChildren();
 $('portalDialog').dataset.view=title;
 if(!$('portalDialog').open)$('portalDialog').showModal();
 host.scrollTop=0;
 return host;
}
function field(form,title,type,value='',required=true){
 const label=element('label'),input=element('input');label.append(element('span',t(title)));input.type=type;input.required=required;input.value=value;
 if(type==='email'||type==='password')input.dir='ltr';if(type==='password')input.autocomplete='new-password';
 label.append(input);form.append(label);return input;
}
function tasks(form,label,submit,back){
 const area=element('div','','portal-actions'),ok=element('button',t(label),'portal-primary');ok.type='submit';area.append(ok);
 if(back)area.append(button('back',back));
 const status=element('p','','portal-notice');status.setAttribute('role','status');form.append(status,area);
 form.onsubmit=async e=>{e.preventDefault();if(ok.disabled)return;ok.disabled=true;status.textContent='';
 try{await submit()}catch(err){status.textContent=t(err.ui||messageFor(err,err.code==='duplicate_email'?'duplicate':'error'))}finally{ok.disabled=false}};
 return area;
}
function validatePassword(p,managed=false){if(p.length<(managed?6:8)||new TextEncoder().encode(p).length>72)throw Object.assign(Error(),{ui:managed?'managedWeak':'weak'})}
function changeOwnPassword(){
 if(!profile?.admin)return;
 const host=userHost('ownPassword'),form=element('form','','portal-fields');host.append(form);
 const current=field(form,'currentPassword','password'),next=field(form,'newPass','password');
 current.autocomplete='current-password';
 tasks(form,'set',async()=>{
  validatePassword(next.value);
  await request('/auth/v1/user',{current_password:current.value,password:next.value},await token(),'PUT');
  form.reset();
  const status=element('p',t('changed'));status.setAttribute('role','status');
  host.replaceChildren(status,button('back',openUsers));
 },openUsers);
}
function recoveryLanding(){
 const hash=new URLSearchParams(location.hash.slice(1));if(hash.get('type')!=='recovery'||!hash.has('access_token'))return false;
 const recovery=hash.get('access_token');history.replaceState(null,'',location.pathname+location.search);
 const form=element('form','','portal-fields');openDialog('newPass').append(form);
 const pw=field(form,'newPass','password');tasks(form,'set',async()=>{validatePassword(pw.value);await request('/auth/v1/user',{password:pw.value},recovery,'PUT');await request('/auth/v1/logout?scope=local',{},recovery).catch(()=>{});$('portalDialog').close();notice('savedPass')});
 return true;
}
async function openUsers(status,page){
 if(!profile?.admin)return;
 if(page)userPage=page;
 const host=userHost('users'),panel=element('div','','portal-directory');
 host.append(panel);
 const tools=element('div','','portal-directory-tools');
 const add=button('add',()=>editUser(null),'portal-primary portal-add');
 (userPage?.isConnected?userPage.closest('.functional-settings').querySelector('.assessment-page-toolbar'):tools).append(add);
 const message=element('span',['savedUser','userRemoved','restoredEmail'].includes(status)?t(status):'','portal-save-note');
 message.setAttribute('role','status');
 tools.append(message);
 const list=element('div','','portal-user-list');
 panel.append(tools,list);
 list.setAttribute('aria-busy','true');
 const response=await rpc('bamco_access_users');
 if(!userViewActive(panel))return;
 list.removeAttribute('aria-busy');
 if(response.error){
  list.append(element('p',t('network'),'portal-notice'),button('retry',openUsers));
  return;
 }
 const sectionCount=Object.values(groups).flat().length;
 for(const person of response.data){
  const editable=!person.admin||person.id===profile.id;
  const row=element(editable?'button':'div','','portal-person');
  if(editable){
   row.type='button';
   row.onclick=person.admin?changeOwnPassword:()=>editUser(person);
  }
  const avatar=element('span',Array.from(person.name.trim())[0]||'–','portal-avatar');
  avatar.setAttribute('aria-hidden','true');
  const identity=element('span','','portal-identity');
  const line=element('small'),identifier=element('bdi',person.username||person.email);
  identifier.dir='ltr';line.append(identifier);
  identity.append(element('b',person.name),line);
  const count=Object.values(groups).flat().filter(id=>granted(person,id)).length;
  let access=count===sectionCount?t('allGrants'):count?count.toLocaleString(lang)+' '+t('sections'):t('noGrants');
  if(person.admin)access=t('full');
  row.append(avatar,identity,element('span',access,'portal-access-summary'));
  if(editable){const arrow=element('span','','portal-arrow');arrow.setAttribute('aria-hidden','true');row.append(arrow)}
  list.append(row);
 }
}
function permissionFields(form,person){
 const section=element('section','','portal-section portal-permissions'),head=element('div','','portal-section-heading');
 const boxes=new Map(),sets={};
 const select=button('selectAll',()=>{
  const checked=![...boxes.values()].every(input=>input.checked);
  for(const input of boxes.values())input.checked=checked;
  sync();
 },'portal-text-button');
 head.append(element('h3',t('permissions')),select);section.append(head);
 const columns=element('div','','portal-permission-columns');
 for(const [key,ids] of Object.entries(groups)){
  const set=element('fieldset','','portal-scope portal-scope-'+key),wrap=element('div','','portal-checks');
  sets[key]=set;set.append(element('legend',t(key)),wrap);
  for(const id of ids){
   const label=element('label'),input=element('input');
   input.type='checkbox';input.dataset.grant=id;input.checked=granted(person,id);boxes.set(id,input);
   label.append(input,element('span',t(id)));wrap.append(label);
  }
  columns.append(set);
 }
 const read=()=>[...boxes].filter(([,input])=>input.checked&&!input.closest('fieldset').disabled).map(([id])=>id);
 function sync(){
  sets.inside.disabled=!boxes.get('active').checked&&!boxes.get('history').checked;
  select.textContent=t(read().length===boxes.size?'clearAll':'selectAll');
 }
 columns.onchange=sync;sync();
 section.append(columns);form.append(section);
 return read;
}
function editUser(person){
 if(!profile?.admin)return;
 const host=userHost(person?'editUser':'add'),form=element('form','','portal-fields portal-editor');
 const account=element('section','','portal-section portal-account'),fields=element('div','','portal-account-fields');
 account.append(element('h3',t('account')),fields);form.append(account);host.append(form);
 const managed=Boolean(person?.username);
 const name=field(fields,'name','text',person?.name);
 const login=field(fields,'username','text',person?.username||person?.email);
 const password=field(fields,person&&!managed?'optional':'password','text','',!person);
 name.maxLength=80;login.maxLength=254;
 for(const input of [login,password]){
  input.dir='ltr';input.autocapitalize='none';input.spellcheck=false;input.autocomplete='off';
 }
 password.className='portal-issued-password';
 const readGrants=permissionFields(form,person);
 let originalPassword='';
 const actions=tasks(form,'save',async()=>{
  const changed=password.value!==originalPassword?password.value:'';
  if(changed)validatePassword(changed,isHandle(login.value.trim().toLowerCase()));
  const result=await request('/functions/v1/assessment-user-admin',{
   id:person?.id,name:name.value.trim(),email:login.value.trim(),password:changed,grants:[...readGrants(),'equipment-custom',...(groups.settingsGroup?['settings-custom']:[])]
  },await token());
  if(userViewActive(form))await openUsers(result?.existing_password?'restoredEmail':'savedUser');
 },openUsers);
 if(person&&!person.admin&&person.id!==profile.id){
  const remove=button('removeUser',async()=>{
   if(actions.querySelector('[type=submit]').disabled)return;
   const identity=person.name+' ('+(person.username||person.email)+')';
   if(!window.confirm(t('removePrompt').replace('{user}',()=>identity)))return;
   const controls=actions.querySelectorAll('button');
   controls.forEach(control=>control.disabled=true);
   const response=await rpc('bamco_remove_access',{staff_id:person.id});
   if(!userViewActive(form))return;
   if(response.error){
    form.querySelector('.portal-notice').textContent=t('removeFailed');
    controls.forEach(control=>control.disabled=false);
    return;
   }
   await openUsers('userRemoved');
  },'portal-remove');
  actions.append(remove);
 }
 if(!managed)return;
 const utilities=element('div','','portal-account-tools');
 const status=element('span','','portal-hint');status.setAttribute('role','status');
 const retry=button('retry',loadPassword,'portal-text-button');
 utilities.append(retry,status);account.append(utilities);
 async function loadPassword(){
  password.disabled=true;password.placeholder=t('loadingPassword');
  retry.hidden=true;status.textContent='';
  const response=await rpc('bamco_staff_credential',{staff_id:person.id});
  if(!userViewActive(form))return;
  password.disabled=false;password.placeholder='';
  if(response.error||typeof response.data?.password!=='string'){
   status.textContent=t('readFailed');retry.hidden=false;return;
  }
  originalPassword=response.data.password;
  if(!password.value)password.value=originalPassword;
  password.required=true;
 }
 loadPassword();
}
function sessionStatus(id){
 const status=$('portalSessionState').querySelector('[role=status]');
 status.dataset.pt=id;status.textContent=t(id);
}
let started=false;
async function start(onReady,initialLanguage){
 startWorkspace=onReady;applyLanguage(initialLanguage);
 if(started)return;started=true;
 window.addEventListener('pageshow',e=>{if(e.persisted)recheck()});
 for(const type of ['pointerdown','keydown','click','submit'])document.addEventListener(type,e=>{
  if(expired()){e.preventDefault();e.stopImmediatePropagation()}
 },true);
 document.addEventListener('visibilitychange',recheck);window.addEventListener('focus',recheck);setInterval(recheck,300000);
 $('portalDialog').addEventListener('close',()=>{$('portalDialogBody').replaceChildren()});
 $('portalClose').onclick=()=>$('portalDialog').close();
 clearLegacyLogin();
 $('portalReveal').onclick=()=>{const f=$('portalPassword'),show=f.type==='password';f.type=show?'text':'password';$('portalReveal').setAttribute('aria-pressed',String(show));$('portalReveal').setAttribute('aria-label',t(show?'hide':'show'))};
 const form=$('portalLogin'),submit=form.querySelector('[type=submit]');
 const state=$('portalSessionState'),retry=$('portalSessionRetry'),back=$('portalSessionBack');
 let opening=false,interactive=false,reconnect=false;
 // A valid grant must not be discarded or requested again just because the
 // subsequent profile read failed. Keep protected content hidden until verified.
 async function resume(){
  if(opening||!session||expired())return;
  opening=true;reconnect=false;
  retry.hidden=back.hidden=true;
  $('portalGate').hidden=true;$('workspaceMain').hidden=true;
  sessionStatus('resume');state.hidden=false;
  try{
   await authenticate(interactive);
   interactive=false;
  }catch(e){
   if(e.accessDenied||[400,401,403].includes(e.status)){
    lock();notice(e.accessDenied||e.status===403?'forbidden':'sessionEnded');return;
   }
   if(!session||expired())return;
   if(!e.unavailable&&!e.status){lock();notice('openFailed');return}
   reconnect=Boolean(e.unavailable);
   sessionStatus(e.status===429?'limited':navigator.onLine===false?'offline':'accessUnavailable');
   retry.hidden=back.hidden=false;
  }finally{opening=false}
 }
 retry.onclick=resume;
 back.onclick=()=>{
  if(opening||state.hidden)return;
  const access=session?.access_token;
  interactive=reconnect=false;lock();notice();
  if(access)request('/auth/v1/logout?scope=local',{},access).catch(()=>{});
  $('portalEmail').focus();
 };
 window.addEventListener('online',()=>{if(reconnect&&!state.hidden&&!retry.hidden)resume()});
 form.onsubmit=async e=>{
  e.preventDefault();
  if(submit.disabled||opening||$('portalGate').hidden)return;
  submit.disabled=true;notice('wait');
  try{
   const s=await signIn($('portalEmail').value,$('portalPassword').value);
   remember(s);interactive=true;
   form.reset();$('portalPassword').type='password';$('portalReveal').setAttribute('aria-pressed','false');
   $('portalReveal').setAttribute('aria-label',t('show'));notice();
   await resume();
  }catch(err){
   const unavailable=navigator.onLine===false?'offline':err.noRoute?'bothUnavailable':'signInUnavailable';
   notice(err.ui||(err.status===429?'limited':[400,401,403,422].includes(err.status)?'loginFailed':
    err.unavailable||err.status?unavailable:'openFailed'));
  }finally{submit.disabled=false}
 };
 if(recoveryLanding()){$('portalGate').hidden=false;return}
 try{session=JSON.parse(sessionStorage.getItem(key)||'null')}catch{}
 if(!session?.access_token||!session?.refresh_token){lock();return}
 // Pre-upgrade tabs receive the original remaining duration from the profile RPC.
 session.deadline=Math.min(Number.isFinite(session.deadline)?session.deadline:Infinity,Date.now()+maxSessionMs);
 if(expired())return;
 schedule();
 await resume();
}
window.BAMCO_PORTAL={start,can,rpc,token,minuteFile,watchAssessment,applyLanguage,openUsers,configureSections,activity,visit,functionURL,text:t,get user(){return profile}};
})();
