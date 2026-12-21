(() => {
'use strict';
const words = {
  hub:['وزن‌دهی','Weighting','权重设置'], forms:['پرسش‌نامه','Questionnaires','问卷'],
  results:['نتایج وزن‌دهی','Weighting results','权重结果'], back:['بازگشت','Back','返回'],
  consistency:['سازگاری نظرات خبرگان','Expert consistency','专家判断一致性'],
  agreement:['توافق بین خبرگان','Expert agreement','专家共识'],
  agreementAction:['مقایسه رتبه‌ها و وزن‌ها','Compare ranks and weights','比较排名与权重'],
  consistencyAction:['مدال‌ها و بررسی پاسخ‌ها','Medals and answer review','奖牌与答卷检查'],
  create:['ایجاد پرسش‌نامه','Create questionnaire','创建问卷'], save:['ذخیره','Save','保存'],
  saved:['ذخیره شد.','Saved.','已保存。'], retry:['تلاش مجدد','Retry','重试'],
  load:['در حال دریافت…','Loading…','正在加载…'], fail:['ارتباط با سامانه برقرار نشد. دوباره تلاش کنید.','Could not reach the service. Please try again.','无法连接服务，请重试。'],
  conflict:['این فرم در جای دیگری تغییر کرده است. برای دیدن آخرین نسخه، دوباره آن را باز کنید.','This form changed elsewhere. Reopen it to see the saved version.','此问卷已在其他位置更改，请重新打开以查看已保存版本。'],
  denied:['این پرسش‌نامه در دسترس نیست.','This questionnaire is unavailable.','此问卷不可用。'],
  storage:['برای ثبت پرسش‌نامه، ذخیره‌سازی مرورگر را فعال کنید.','Enable browser storage to save questionnaires.','请启用浏览器存储以保存问卷。'],
  empty:['هنوز پرسش‌نامه‌ای ثبت نشده است.','No questionnaires yet.','暂无问卷。'],
  noResults:['هنوز وزنی برای نمایش ثبت نشده است.','No weights have been recorded yet.','暂无已记录的权重。'],
  subgroup:['زیرشاخص‌ها','Subcriteria','子指标'],
  group:['گروه شاخص','Criterion group','指标组'], criterion:['شاخص','Criterion','指标'],
  number:['ردیف','No.','序号'], value:['مقدار','Value','数值'], meaning:['مفهوم','Meaning','含义'],
  done:['تکمیل‌شده','Complete','已完成'], draft:['در حال تکمیل','In progress','填写中'], fresh:['شروع نشده','Not started','未开始'],
  respondent:['ارزیاب','Evaluator','评估员'], profile:['ویرایش مشخصات ارزیاب','Edit evaluator details','编辑评估员信息'],
  choose:['انتخاب کنید','Select','请选择'], analysis:['نتیجه','Result','结果'],
  blocked:['ابتدا مهم‌ترین و کم‌اهمیت‌ترین شاخص را انتخاب کنید.','First select the most and least important criteria.','请先选择最重要和最不重要的指标。'],
  detail:['مشاهده زیرشاخص‌ها','View subcriteria','查看子指标'], start:['شروع پاسخ‌دهی','Start answering','开始填写'],
  groupCount:['فرم تکمیل‌شده','forms completed','份问卷已完成'], department:['مجموعه‌ی ارزیابان','Evaluator group','评估组'],
  openLatest:['باز کردن نسخه‌ی ذخیره‌شده','Open saved version','打开已保存版本'],
  linearModel:['مدل خطی','Linear model','线性模型'], nonlinearModel:['مدل غیرخطی','Nonlinear model','非线性模型'],
  model:['مدل','Model','模型'], deviation:['انحراف بهینه','Optimal deviation','最优偏差'], verdict:['وضعیت سازگاری','Consistency','一致性'],
  perfect:['کاملاً سازگار','Fully consistent','完全一致'], acceptable:['قابل قبول','Acceptable','可接受'], revisit:['نیازمند بازبینی','Review comparisons','建议复核'],
  intervalResults:['بازه‌های بهینه‌ی مدل غیرخطی','Optimal intervals of the nonlinear model','非线性模型的最优区间'],
  lower:['کران پایین','Lower bound','下界'], upper:['کران بالا','Upper bound','上界'], center:['مرکز بازه','Interval center','区间中心'],
  halfWidth:['نیم‌عرض بازه','Half-width','半宽'], rank:['رتبه','Rank','排名'], point:['وزن خطی','Linear weight','线性权重'],
  savedAnalysis:['نتیجه‌ی آخرین پاسخ‌های ذخیره‌شده','Results of the last saved answers','上次保存的答卷结果'],
  formsAction:['مدیریت پرسش‌نامه‌ها','Manage questionnaires','管理问卷'],
  resultsAction:['وزن شاخص‌ها و زیرشاخص‌ها','Criterion and subcriterion weights','查看主指标和子指标权重']
};
const legacyPrefix='bamco-bwm-v1:';
let storePrefix=legacyPrefix;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const token=/^[0-9a-f]{64}$/;
const locales=['fa-IR','en-GB','zh-CN'];
let host, service, language, li, activeRoute, version=0, editing, editingBase, pendingNew;
const clone = x => JSON.parse(JSON.stringify(x));
const tr = k => (words[k] || window.BAMCO_WEIGHTING_COPY[k])[li];
const num = n => Number(n).toLocaleString(locales[li]);
const pct = n => new Intl.NumberFormat(locales[li],{style:'percent',maximumFractionDigits:2}).format(n);
const text = (fa,en,zh) => [fa,en,zh][li];
const groupCount = () => window.BAMCO_WEIGHTING_CATALOG.length;
// Storage group 0 compares the main criteria in the same order used by groups 1…N.
const groupTitle = i => i===0 ? text('شاخص‌های اصلی','Main criteria','主指标') : window.BAMCO_WEIGHTING_CATALOG[i-1].title[li];
const items = i => i===0 ? window.BAMCO_WEIGHTING_CATALOG.map(c=>c.title[li]) : window.BAMCO_WEIGHTING_CATALOG[i-1].items.map(c=>c[li]);
const groupIcons=['layers','shield','lock','seat','wind','wheel','bolt','leaf','sound','chip','sun','balance','tool','cycle','gem','wallet'];
const artAsset = name => {
  const path='./assets/'+name+'.svg';
  return window.BAMCO_RELEASE?.asset(path)||path;
};
function icon(name,viewBox='0 0 24 24') {
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox',viewBox);svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  const use=document.createElementNS(ns,'use');use.setAttribute('href',artAsset('weighting-sections')+'#'+name);
  svg.append(use);return svg;
}
function stamp(name,tone='mint'){
  const badge=el('span',null,'bw-stamp');badge.dataset.tone=tone;badge.append(icon(name));return badge;
}
function el(tag,content,cls) {
  const e=document.createElement(tag);
  if(content!=null)e.textContent=content;
  if(cls)e.className=cls;
  return e;
}
function action(label,fn,cls='assessment-action') {
  const b=el('button',label,cls); b.type='button'; b.onclick=fn; return b;
}
function stored(key) {return JSON.parse(localStorage.getItem(storePrefix+key)||'null')}
function keep(key,value) {localStorage.setItem(storePrefix+key,JSON.stringify(value))}
function known(type) {
  const prefix=storePrefix+type+'/';
  return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>[k.slice(prefix.length),JSON.parse(localStorage.getItem(k))]);
}
function secret() {return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')}
function link(path) {
  const url=new URL(location.href);
  if(service.guest)url.hash='invite/'+service.guest.panel+'/'+service.guest.invite+(path?'/'+path:'');
  else{url.searchParams.set('view','weighting');url.hash=path}
  return url.href;
}
function go(path,replace=false,state=null) {
  history[replace?'replaceState':'pushState'](state,'',link(path));
  draw();window.scrollTo({top:0,behavior:'instant'});
}
function panel() { const id=stored('active');return id?stored('panel/'+id):null }
function activate(p) {
  const old=stored('panel/'+p.panel);
  keep('panel/'+p.panel,{...old,...p});keep('active',p.panel);
}
async function rpc(operation,args={}) {
  const {data,error}=await service.requestRpc('bamco_weighting',{operation,args});
  if(error)throw Object.assign(new Error(error.message||''),{code:error.code});
  return data;
}
function errorKey(e) {return e.code==='40001'?'conflict':e.code==='42501'?'denied':'fail'}
function errorBox(parent,error,fn) {
  const box=el('div',null,'bw-status');box.setAttribute('role','alert');box.append(el('p',tr(errorKey(error))));
  if(fn)box.append(action(tr(error.code==='40001'?'openLatest':'retry'),fn));
  parent.append(box);
}
function header(title,back,controls=[]) {
  const heading=el('h1',title,'gate-title welcome-title');
  const divider=el('div',null,'welcome-divider');divider.setAttribute('aria-hidden','true');divider.append(el('i'),el('i'),el('i'));
  const toolbar=el('div',null,'assessment-page-toolbar');
  toolbar.append(action(tr('back'),back,'assessment-action assessment-back-action'),...controls);
  host.replaceChildren(heading,divider,toolbar);
  return toolbar;
}
function reportStatus(parent,msg,style='bw-status') {const p=el('p',msg,style);p.setAttribute('role','status');parent.append(p);return p}
function emptyState(section,message){
  const box=el('div',null,'bw-empty'),art=icon(section,'0 0 160 128');
  box.append(art);reportStatus(box,tr(message),'bw-empty-copy');host.append(box);
}
function groupProgress(completed) {
  const total = groupCount()+1;
  const label = text(
    num(completed)+' از '+num(total)+' بخش تکمیل شده',
    num(completed)+' of '+num(total)+' sections completed',
    '已完成 '+num(completed)+' / '+num(total)+' 部分'
  );
  const progress = el('progress');
  progress.max = total;
  progress.value = completed;
  progress.setAttribute('aria-label', label);
  const block = el('div', null, 'bw-group-progress');
  block.append(el('span', label), progress);
  return block;
}
function guide(expanded=false) {
  const copy=window.BAMCO_WEIGHTING_COPY;
  const details=el('details',null,'surface bw-card bw-guide');details.open=expanded;
  const heading=el('summary',tr(0));heading.prepend(stamp('book','apricot'));details.append(heading);
  const body=el('div',null,'bw-prose');
  for(const [key] of Object.entries(copy).filter(([k])=>/^\d+$/.test(k)&&+k>0&&+k<65)){
    const n=+key, tag=[17,31,45].includes(n)?'h2':[19,24,27,36].includes(n)?'h3':'p';
    body.append(el(tag,tr(key)));
    if(n===33)body.append(table([tr('value'),tr('meaning')],copy.scale.map((s,i)=>[num(i+1),s[li]])));
  }
  details.append(body);return details;
}
function table(head,rows) {
  const scroll=el('div',null,'bw-table');const t=el('table');const h=t.createTHead().insertRow();
  for(const s of head){const th=el('th',s);th.scope='col';h.append(th)}
  const body=t.createTBody();for(const row of rows){const r=body.insertRow();for(const value of row)r.insertCell().textContent=value}
  scroll.append(t);return scroll;
}
function overview() {
  header(tr('hub'),service.home);
  const grid=el('div',null,'gate-grid bw-tiles');
  for(const page of ['forms','results','consistency','agreement']){
    const card=action('',()=>go(page),'gate-card bw-tile');

    const illustration=el('span',null,'gate-illustration');
    illustration.setAttribute('aria-hidden','true');
    illustration.append(icon(page,'0 0 160 128'));
    card.setAttribute('aria-label',tr(page));
    card.append(illustration,el('strong',tr(page)),el('span',tr(page+'Action'),'gate-cta'));
    grid.append(card);
  }
  host.append(grid);
}
// Only the invitation may be copied. Edit credentials belong to individual respondents.
function invitationBox(v,toolbar){
  const paths={
    link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8',
    close:'M6 6l12 12M6 18 18 6',copy:'M10 9h9q2 0 2 2v8q0 2-2 2h-9q-2 0-2-2v-8q0-2 2-2ZM15 6V5q0-2-2-2H5q-2 0-2 2v8q0 2 2 2h.5',
    done:'M4 13l5 5L20 6',add:'M12 5v14M5 12h14',off:'M12 3v9M7 5.5a9 9 0 1 0 10 0',
    calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4M8 14h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1',
    people:'M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7m2 3q4 1 4 6',
    left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7'
  };
  function glyph(id){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','bw-invite-glyph');path.setAttribute('d',paths[id]);svg.append(path);return svg;
  }
  function control(label,id,fn,cls,compact=false){
    const btn=action('',fn,cls);
    btn.append(glyph(id));
    if(compact){btn.setAttribute('aria-label',label);btn.title=label}
    else btn.append(document.createTextNode(label));
    return btn;
  }
  const launcher=control(text('لینک دعوت خبرگان','Expert invitations','专家邀请链接'),'link',open,'assessment-action bw-issue');
  launcher.setAttribute('aria-haspopup','dialog');toolbar.append(launcher);
  const dialog=el('dialog',null,'bw-links');
  const close=control(text('بستن','Close','关闭'),'close',()=>dialog.close(),'bw-close-invite',true);
  const art=el('img',null,'bw-invite-art');art.src=artAsset('expert-invite');art.alt='';
  const title=el('h2'),description=el('p',null,'bw-invite-description');
  title.id='bw-invite-heading';description.id='bw-invite-description';
  dialog.setAttribute('aria-labelledby',title.id);dialog.setAttribute('aria-describedby',description.id);
  const content=el('div',null,'bw-invite-content'),feedback=el('div',null,'bw-link-feedback');
  feedback.setAttribute('role','status');
  const badge=el('span',text('فعال','Active','有效'),'bw-invite-active');
  dialog.append(close,badge,art,title,description,content,feedback);toolbar.after(dialog);
  const current=()=>v===version&&dialog.isConnected;
  let rows=[],selected,pending,busy=false,copyTimer,session=0;
  let outside=false;
  const onBackdrop=e=>{
    const r=dialog.getBoundingClientRect();
    return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);
  };
  dialog.onpointerdown=e=>{outside=onBackdrop(e)};
  dialog.onclick=e=>{if(outside&&onBackdrop(e))dialog.close();outside=false};
  dialog.onclose=()=>{
    if(dialog.open)return;
    session++;clearTimeout(copyTimer);content.replaceChildren();feedback.replaceChildren();
    if(current())launcher.focus({preventScroll:true});
  };
  function view(heading,desc,active=false){
    clearTimeout(copyTimer);title.textContent=heading;description.textContent=desc;badge.hidden=!active;
    feedback.replaceChildren();content.replaceChildren();dialog.scrollTop=0;
  }
  const heading=text('لینک دعوت خبرگان','Expert invitation link','专家邀请链接');
  const hint=text('این لینک را برای یک یا چند خبره بفرستید. پاسخ هر نفر جداگانه ذخیره می‌شود.','Share this link with one or more experts. Each response is saved separately.','可将此链接分享给一位或多位专家。每份答卷将单独保存。');
  function open(){
    if(dialog.open)return;
    view(heading,tr('load'));
    dialog.showModal();
    if(!busy)load(!rows.length);
  }
  // Serialize mutations and re-use the same id on retry. Closing a dialog
  // must never issue a second link or silently undo a successful change.
  async function perform(task,retry){
    if(busy)return;
    busy=true;content.setAttribute('aria-busy','true');
    try{await task()}
    catch(e){
      if(current()&&dialog.open){
        view(heading,tr(errorKey(e)));
        content.append(action(tr('retry'),retry,'bw-invite-primary'));
      }
    }finally{busy=false;content.removeAttribute('aria-busy')}
  }
  function load(createIfEmpty=false){
    return perform(async()=>{
      view(heading,tr('load'));
      rows=await rpc('list_invites');
      if(!current()||!dialog.open)return;
      if(!rows.length&&createIfEmpty)await issue();
      else show();
    },()=>load(createIfEmpty));
  }
  async function issue(){
    view(heading,text('در حال ساخت لینک…','Creating your link…','正在创建链接…'));
    pending ||= {panel:crypto.randomUUID(),invite:secret()};
    keep('invitation/'+pending.panel,pending.invite);
    const entry=await rpc('issue_invite',pending);
    selected=entry.panel;pending=null;
    rows=await rpc('list_invites');
    if(current()&&dialog.open)show();
  }
  function add(){return perform(issue,()=>pending?add():load())}
  function confirmRevoke(row){
    const date=when(row);
    view(text('لینک غیرفعال شود؟','Deactivate this link?','停用此链接？'),
      text('دسترسی از طریق این لینک قطع می‌شود. همه‌ی پاسخ‌های ذخیره‌شده باقی می‌مانند.','Experts will lose access through this link. Saved responses will be retained.','专家将无法再通过此链接访问。已保存的答卷将保留。'));
    const actions=el('div',null,'bw-invite-confirm');
    const cancel=action(text('انصراف','Cancel','取消'),()=>show(row.panel),'bw-invite-cancel');
    const revoke=action(text('غیرفعال‌سازی لینک','Deactivate link','停用链接'),()=>perform(async()=>{
      view(heading,tr('load'));
      await rpc('revoke_invite',{panel:row.panel});
      rows=rows.filter(r=>r.panel!==row.panel);selected=null;
      if(!current())return;
      localStorage.removeItem(storePrefix+'invitation/'+row.panel);
      if(dialog.open)show();
    },()=>load()),'bw-confirm-revoke');
    actions.append(cancel,revoke);content.append(metadata(row,date),actions);cancel.focus({preventScroll:true});
  }
  const when=row=>new Date(row.createdAt).toLocaleString(locales[li],{dateStyle:'short',timeStyle:'short'});
  function metadata(row,date){
    const meta=el('div',null,'bw-link-meta');
    const created=el('span'),count=el('span');
    created.append(glyph('calendar'),el('bdi',date));
    count.append(glyph('people'),el('bdi',num(row.responses)+' '+text('پرسش‌نامه',row.responses===1?'response':'responses','份问卷')));
    meta.append(created,count);return meta;
  }
  function show(id=selected){
    const newLink=control(text('ساخت لینک جدید','New link','创建新链接'),'add',add,'bw-add-invite');
    if(!rows.length){
      view(text('لینک غیرفعال شد','Link deactivated','链接已停用'),text('پاسخ‌های ثبت‌شده در فهرست پرسش‌نامه‌ها باقی می‌مانند.','Saved responses remain in Questionnaires.','已保存的答卷仍在问卷列表中。'));
      content.append(newLink);newLink.focus({preventScroll:true});return;
    }
    const row=rows.find(r=>r.panel===id)||rows.find(r=>token.test(stored('invitation/'+r.panel)))||rows[0];
    selected=row.panel;
    const key=stored('invitation/'+row.panel);
    view(heading,hint,true);
    if(rows.length>1){
      const nav=el('div',null,'bw-invite-nav'),index=rows.indexOf(row),rtl=language==='fa';
      const step=d=>show(rows[(index+d+rows.length)%rows.length].panel);
      const prev=control(text('لینک قبلی','Previous link','上一个链接'),rtl?'right':'left',()=>step(-1),'bw-previous-invite',true);
      const next=control(text('لینک بعدی','Next link','下一个链接'),rtl?'left':'right',()=>step(1),'bw-next-invite',true);
      nav.append(prev,el('span',text('لینک '+num(index+1)+' از '+num(rows.length),'Link '+num(index+1)+' of '+num(rows.length),'链接 '+num(index+1)+' / '+num(rows.length))),next);
      content.append(nav);
    }
    if(token.test(key)){
      const url=new URL('./expert.html',location.href);url.searchParams.set('lang',language);
      url.hash='invite/'+row.panel+'/'+key;
      const field=el('div',null,'bw-link-row');
      const input=el('input');input.type='text';input.readOnly=true;input.dir='ltr';input.value=url.href;
      input.setAttribute('aria-label',text('لینک پاسخ‌دهی خبرگان','Expert response link','专家答卷链接'));
      input.onclick=()=>input.select();
      const label=text('کپی لینک','Copy link','复制链接');
      const copy=control(label,'copy',async()=>{
        const rev=session;
        try{
          await navigator.clipboard.writeText(input.value);
          if(rev!==session||!copy.isConnected)return;
          clearTimeout(copyTimer);
          copy.classList.add('is-copied');
          copy.replaceChildren(glyph('done'),text('کپی شد','Copied','已复制'));
          feedback.textContent=text('لینک کپی شد.','Link copied.','链接已复制。');
          feedback.classList.add('bw-copy-announcement');
          copyTimer=setTimeout(()=>{copy.classList.remove('is-copied');copy.replaceChildren(glyph('copy'),label)},2300);
        }catch{
          if(rev!==session||!copy.isConnected)return;
          input.focus();input.select();
          feedback.classList.remove('bw-copy-announcement');
          feedback.textContent=text('لینک انتخاب شد. آن را از کادر بالا کپی کنید.','Copy the selected link above.','请复制上方已选中的链接。');
        }
      },'bw-copy-invite bw-invite-primary');
      const address=el('div',null,'bw-link-address'),preview=el('span',null,'bw-link-preview');
      preview.setAttribute('aria-hidden','true');
      preview.append(el('span',url.href.slice(0,-6)),el('bdi',url.href.slice(-6)));
      address.append(input,preview);
      field.append(glyph('link'),address,copy);content.append(field);
    }else content.append(el('p',text('برای کپی این لینک از مرورگری که آن را ساخته‌اید استفاده کنید.','Copy this link from the browser that created it.','请在创建链接的浏览器中复制。'),'bw-link-remote'));
    const actions=el('div',null,'bw-link-actions');
    const revoke=control(text('غیرفعال‌سازی لینک','Deactivate link','停用链接'),'off',()=>confirmRevoke(row),'bw-revoke-invite');
    actions.append(newLink,revoke);content.append(metadata(row,when(row)),actions);
    content.querySelector('.bw-copy-invite,.bw-add-invite')?.focus({preventScroll:true});
  }
}
// Never infer a respondent or an edit credential from a shared link.
function guestAccess(){
  try{
    const id=stored('respondent');
    if(id===null)return {};
    if(typeof id==='string'&&uuid.test(id)){
      const key=stored('edit/'+id);
      if(typeof key==='string'&&token.test(key))return {id,key};
    }
  }catch(error){if(error.name!=='SyntaxError')throw error}
  return null;
}
function guestRecovery(){
  const section=el('section',null,'surface bw-card bw-guest-home');
  const message=el('p',text(
    'لینک فعال است، اما پاسخ قبلی در این مرورگر باز نشد. دوباره تلاش کنید یا یک پرسش‌نامه جدید باز کنید. پاسخ‌های قبلی حذف نمی‌شوند.',
    'This link is active, but this browser could not reopen your previous response. Try again or open a new questionnaire. Previous answers will not be deleted.',
    '链接有效，但此浏览器无法重新打开之前的答卷。请重试或打开新问卷。之前的回答不会被删除。'));
  message.setAttribute('role','alert');
  // The choice applies only to this history entry. Keep the old edit key and
  // respondent pointer until the user actually submits a new profile.
  const start=action(text('باز کردن پرسش‌نامه جدید','Open a new questionnaire','打开新问卷'),
    ()=>go('new',false,{newResponse:true}),'assessment-action assessment-create-action bw-new-form');
  section.append(message,action(tr('retry'),()=>draw()),start);
  host.replaceChildren(el('h1',tr('forms'),'gate-title welcome-title'),section);
}
function guestHome(id){
  if(!id)return go('new',true);
  const section=el('section',null,'surface bw-card bw-guest-home');
  const resume=action(text('ادامه‌ی پرسش‌نامه','Resume questionnaire','继续填写'),()=>go('e/'+id),'assessment-action assessment-create-action');
  const reset=action(text('خروج از این دستگاه','Leave this device','退出此设备'),()=>{
    if(!confirm(text('پاسخ‌های ثبت‌شده در سامانه باقی می‌مانند. پس از خروج، دسترسی به ویرایش این پاسخ در این مرورگر حذف می‌شود. ادامه می‌دهید؟','Saved responses will remain. This browser will lose access to edit your answers. Continue?','已保存的答卷将保留。退出后此浏览器将无法编辑原答卷。继续吗？')))return;
    localStorage.removeItem(storePrefix+'edit/'+id);
    localStorage.removeItem(storePrefix+'respondent');
    go('new',true);
  });
  const title=el('h1',tr('forms'),'gate-title welcome-title');
  section.append(el('p',text('هر بخشی که ذخیره کرده‌اید به سامانه ارسال شده است. می‌توانید این صفحه را ببندید یا پاسخ‌دهی را ادامه دهید.','All saved sections have been received. Close this page or continue answering.','已收到所有保存的部分。您可以关闭此页或继续填写。')),resume,reset);
  host.replaceChildren(title,section);
}

function visibleForms(){
  return rpc('list_subcriteria',{keys:Object.fromEntries(known('edit'))});
}
async function downloadResponses(v,button,status){
  if(service.guest||button.disabled||v!==version)return;
  const account=window.BAMCO_PORTAL?.user?.id;
  const current=()=>v===version&&button.isConnected&&!service.guest&&account===window.BAMCO_PORTAL?.user?.id;
  const show=message=>{status.hidden=false;status.textContent=message};
  button.disabled=true;button.setAttribute('aria-busy','true');
  show(text('در حال دریافت پاسخ‌های ذخیره‌شده…','Retrieving saved responses…','正在读取已保存的答卷…'));
  try{
    // Reload permissions and the respondent list. The results API omits drafts.
    const [rows]=await Promise.all([visibleForms(),service.loadExport?.()]);
    if(!current())return;
    if(!rows.length){show(tr('empty'));return}
    const groups=Array.from({length:groupCount()+1},(_,g)=>({title:groupTitle(g),names:items(g)}));
    const archive=window.BAMCO_WEIGHTING_EXPORT.create({language,groups});
    const batchSize=3;
    for(let i=0;i<rows.length;i+=batchSize){
      const batch=rows.slice(i,i+batchSize);
      const records=await Promise.all(batch.map(row=>rpc('open',auth(row.id))));
      if(!current())return;
      for(const [j,rec] of records.entries()){
        if(!rec?.profile?.name||rec.id!==batch[j].id||!rec.forms)throw Error('Missing questionnaire');
        if(Object.entries(rec.forms).some(([g,form])=>!groups[g]||!validDraft(form,groups[g].names.length))){
          show(text('پاسخ‌های «'+rec.profile.name+'» با فهرست شاخص‌ها هماهنگ نیست. فایل ناقص ساخته نشد.',
            'The answers for “'+rec.profile.name+'” do not match the criteria. No archive was created.',
            '“'+rec.profile.name+'”的答卷与指标不符，未生成压缩包。'));
          return;
        }
        const states=groups.map((_,g)=>mark(g,rec));
        await archive.add(rec.profile,rec.forms,states);
        if(!current())return;
        const count=num(i+j+1),total=num(rows.length);
        show(text('آماده‌سازی فایل اکسل '+count+' از '+total,'Preparing workbook '+count+' of '+total,'正在生成工作簿 '+count+' / '+total));
      }
    }
    show(text('در حال ساخت فایل مقایسه پاسخ خبرگان…','Building the comparison workbook…','正在生成专家答卷对比表…'));
    const blob=await archive.finish();
    if(!current())return;
    const url=URL.createObjectURL(blob),link=el('a');
    link.href=url;link.download='BAMCO-questionnaires-'+new Date().toISOString().slice(0,10)+'.zip';
    try{document.body.append(link);link.click()}
    finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
    show(text('فایل زیپ شامل '+num(rows.length)+' فایل جداگانه و یک فایل تجمیعی برای مقایسه پاسخ خبرگان آماده شد.',
      'ZIP ready with one comparison workbook and '+num(rows.length)+' individual '+(rows.length===1?'workbook.':'workbooks.'),
      '已生成压缩包，含 '+num(rows.length)+' 份个人答卷及一份专家答卷对比表。'));
  }catch(error){
    if(current())show(error.code==='42501'?tr('denied'):text(
      'دریافت همه پاسخ‌ها انجام نشد. برای دانلود دوباره تلاش کنید.',
      'Could not export all responses. Please try again.','无法导出全部答卷，请重试。'));
  }finally{
    if(current()){button.disabled=false;button.removeAttribute('aria-busy')}
  }
}
async function listForms(v) {
  const create = action(text('ایجاد پرسش‌نامه جدید','Create new questionnaire','创建新问卷'), () => go('new'), 'assessment-action assessment-create-action bw-new-form');
  const status=el('p',null,'bw-export-status');
  status.setAttribute('role','status');status.hidden=true;
  const download=action(text('دانلود پاسخ','Download responses','下载答卷'),()=>downloadResponses(v,download,status),'assessment-action bw-download-responses');
  download.title=text('فایل زیپ با اکسل جداگانه هر خبره و فایل تجمیعی مقایسه پاسخ‌ها','ZIP with individual Excel files and a comparison workbook','下载每位专家的 Excel 答卷及汇总对比表压缩包');
  download.disabled=true;
  const toolbar=header(tr('forms'),()=>go(''),[download,create]);
  invitationBox(v,toolbar);
  host.append(status);
  const wait=reportStatus(host,tr('load'));
  const rows=await visibleForms();
  if(v!==version||!host.isConnected)return;
  wait.remove();
  if(!rows.length){emptyState('forms','empty');return}
  download.disabled=false;
  const list=el('section',null,'assessment-list-section'),listHeading=el('div',null,'assessment-list-heading');
  listHeading.append(el('h2',text('پرسش‌نامه‌ها','Questionnaires','问卷列表')),el('span',num(rows.length),'assessment-count'));
  const grid=el('div',null,'assessment-card-grid'+(rows.length===1?' is-single':''));
  for(const row of rows){
    const item=el('article',null,'surface assessment-row bw-form-card');
    const title=el('div',null,'bw-form-heading');
    const name=el('h3',null,'bw-form-name');
    name.append(el('bdi',row.name));
    const complete=row.completed===groupCount()+1;
    title.append(stamp('person'),name,el('span',tr(complete?'done':'draft'),'assessment-status '+(complete?'is-completed':'is-active')));
    const actions=el('div',null,'assessment-row-actions bw-row-actions');
    const open=action(text('باز کردن','Open','打开'),()=>go('e/'+row.id),'assessment-action assessment-open-action');
    const edit=action(text('ویرایش','Edit','编辑'),()=>go('e/'+row.id+'/profile'),'assessment-action assessment-secondary-action');
    edit.title=tr('profile');
    const remove=action(text('حذف','Delete','删除'),async()=>{
      if(!window.confirm(text('پرسش‌نامه‌ی «'+row.name+'» و پاسخ‌های آن حذف شوند؟','Delete the questionnaire and answers for “'+row.name+'”?','删除“'+row.name+'”的问卷及答卷？')))return;
      remove.disabled=true;
      try{
        await rpc('delete',{...auth(row.id),revision:row.revision});
        localStorage.removeItem(storePrefix+'edit/'+row.id);
        if(v===version&&host.isConnected)await draw();
      }catch(e){
        if(v===version&&host.isConnected){item.querySelector('[role=alert]')?.remove();errorBox(item,e,()=>draw())}
      }finally{remove.disabled=false}
    },'assessment-action assessment-delete-action');
    actions.append(open);if(!row.readOnly)actions.append(edit,remove);
    item.append(title);
    if(row.invited)item.append(el('span',text('ثبت از طریق لینک خبرگان','Via expert link','专家链接提交'),'bw-invite-origin'));
    item.append(groupProgress(row.completed),actions);grid.append(item);
  }
  list.append(listHeading,grid);host.append(list);
}
function emptyProfile(){return {name:'',org:'',position:'',experience:'',specialty:[],other:'',familiarity:''}}
function profileUI(rec) {
  const isNew=!rec;
  if(!editing){editingBase=rec?clone(rec.profile):null;editing=clone(rec?.profile||emptyProfile())}
  const data=editing;
  if(isNew&&service.guest)host.replaceChildren(el('h1',tr('forms'),'gate-title welcome-title'));
  else header(tr(isNew?'create':'profile'),()=>go(isNew?'forms':'e/'+rec.id));
  host.append(guide(isNew&&!service.guest));
  const form=el('form',null,'surface bw-card');form.append(el('h2',text('مشخصات ارزیاب','Evaluator details','评估员资料')));
  const fields=el('div',null,'bw-fields');
  for(const key of ['name','org','position']){
    const label=el('label',tr(key)+(key==='name'?' *':'')),input=el('input');input.value=data[key]||'';input.required=key==='name';input.maxLength=150;
    input.oninput=()=>data[key]=input.value;label.append(input);fields.append(label);
  }
  form.append(fields);
  for(const [key,options,multiple] of [['experience','years',false],['specialty','fields',true],['familiarity','levels',false]]){
    const set=el('fieldset');set.append(el('legend',tr(key)));
    const optBox=el('div',null,'bw-options');const other=el('input');
    window.BAMCO_WEIGHTING_COPY[options].forEach((option,i)=>{
      const l=el('label');const input=el('input');input.type=multiple?'checkbox':'radio';input.name=key;input.value=String(i);
      input.checked=multiple?(data[key]||[]).includes(i):data[key]===String(i);
      input.onchange=()=>{
        if(multiple){data[key]=[...optBox.querySelectorAll('input:checked')].map(x=>+x.value);other.hidden=!data[key].includes(4)}
        else data[key]=String(i);
      };l.append(input,document.createTextNode(option[li]));optBox.append(l);
    });set.append(optBox);
    if(multiple){other.hidden=!(data.specialty||[]).includes(4);other.maxLength=200;other.value=data.other||'';other.setAttribute('aria-label',window.BAMCO_WEIGHTING_COPY.fields[4][li]);other.oninput=()=>data.other=other.value;set.append(other)}
    form.append(set);
  }
  const save=el('button',isNew&&service.guest?tr('start'):tr(isNew?'create':'save'),'assessment-action assessment-create-action');save.type='submit';form.append(save);
  form.onsubmit=async event=>{
    event.preventDefault();if(!data.name.trim()){fields.querySelector('input').focus();return}
    const v=version;save.disabled=true;form.querySelectorAll('.bw-status').forEach(n=>n.remove());
    try{
      let result;
      if(isNew){
        let p=service.guest||panel();if(!p){p={panel:crypto.randomUUID(),invite:secret(),manager:secret(),ready:false};activate(p)}
        pendingNew ||= {id:crypto.randomUUID(),key:secret()};
        keep('edit/'+pendingNew.id,pendingNew.key);
        result=await rpc('create',{...p,...pendingNew,profile:{...data,name:data.name.trim()}});
        if(service.guest)keep('respondent',result.id);else activate({...p,ready:true});
      }else result=await rpc('profile',{...auth(rec.id),profile:data,previous:editingBase});
      if(v===version&&host.isConnected)go('e/'+result.id,true);
    }catch(e){if(v===version&&host.isConnected)errorBox(form,e,e.code==='40001'?()=>{editing=null;draw()}:null)}
    finally{save.disabled=false}
  };host.append(form);
}
function auth(id){return {id,key:stored('edit/'+id)}}
function validDraft(f,n){
  const index=i=>i===null||(Number.isInteger(i)&&i>=0&&i<n);
  const ratings=values=>Array.isArray(values)&&values.length===n&&values.every(v=>v===null||(Number.isInteger(v)&&v>=1&&v<=9));
  return index(f.best)&&index(f.worst)&&ratings(f.bo)&&ratings(f.ow)
    &&(f.best===null||f.bo[f.best]===1)&&(f.worst===null||f.ow[f.worst]===1)
    &&(f.best===null||f.worst===null||(f.best!==f.worst&&f.bo[f.worst]===f.ow[f.best]));
}
function mark(g,rec){
  const f=rec.forms[g];
  if(!f)return 'fresh';
  return rec.weights[g]&&validDraft(f,items(g).length)&&f.best!==null&&f.worst!==null&&!f.bo.includes(null)&&!f.ow.includes(null)?'done':'draft';
}
let savedSection;
function dossier(rec) {
  const id=rec.id;const toolbar=header(rec.profile.name,()=>go('forms'),rec.readOnly?[]:[action(tr('profile'),()=>go('e/'+id+'/profile'))]);
  if(service.guest)toolbar.firstElementChild.textContent=text('پایان پاسخ‌دهی','Finish','结束');
  if(savedSection?.id===id){
    const g=savedSection.group,title=groupTitle(g);
    reportStatus(host,mark(g,rec)==='done'
      ? text('پاسخ‌های بخش «'+title+'» ذخیره شد.','Answers saved for “'+title+'”.','已保存“'+title+'”的答卷。')
      : text('پیش‌نویس بخش «'+title+'» ذخیره شد. برای محاسبه‌ی وزن‌ها، پاسخ‌های این بخش را کامل کنید.','Draft saved for “'+title+'”. Complete this section to calculate its weights.','已保存“'+title+'”的草稿。请完成此部分以计算权重。'));
  }
  savedSection=null;
  const summary=el('div');
  host.append(summary);
  window.BAMCO_WEIGHTING_REVIEW?.summary({host:summary,rec,li,items,groupTitle,
    open:(g,focusItems)=>go('e/'+id+'/g/'+g,false,{focusItems})});
  const mainState=mark(0,rec);
  const subCount=window.BAMCO_WEIGHTING_CATALOG.filter((_,i)=>mark(i+1,rec)==='done').length;
  const main=el('section',null,'assessment-list-section'),mainHeading=el('div',null,'assessment-list-heading');
  mainHeading.append(el('h2',groupTitle(0)),groupProgress(subCount+Number(mainState==='done')));
  const tile=action('',()=>go('e/'+id+'/g/0'),'bw-main-tile');
  const caption=el('span',null,'bw-main-caption');
  caption.append(el('strong',text('مقایسه‌ی '+num(groupCount())+' شاخص اصلی','Compare all '+num(groupCount())+' main criteria','比较全部 '+num(groupCount())+' 项主指标')),el('span',tr(mainState),'bw-main-state'));
  const next=rec.readOnly||mainState==='done'?text('بازبینی پاسخ‌ها','Review answers','查看答卷'):mainState==='draft'?text('ادامه‌ی پاسخ‌دهی','Continue answering','继续填写'):tr('start');
  tile.append(stamp(groupIcons[0]),caption,el('span',next,'bw-main-action'));
  main.append(mainHeading,tile);
  const section=el('section',null,'assessment-list-section'),heading=el('div',null,'assessment-list-heading');
  heading.append(el('h2',tr('subgroup')),el('span',num(subCount)+' / '+num(groupCount()),'assessment-count'));
  const grid=el('div',null,'gate-grid three bw-groups');
  for(let g=1;g<=groupCount();g++){
    const card=action('',()=>go('e/'+rec.id+'/g/'+g),'gate-card bw-group-tile');
    const art=el('span',null,'gate-illustration');art.setAttribute('aria-hidden','true');art.append(icon(groupIcons[g],'0 0 160 128'));
    card.append(art,el('strong',groupTitle(g)),el('span',tr(mark(g,rec)),'gate-cta'));grid.append(card);
  }
  section.append(heading,grid);host.append(main,el('hr',null,'bw-level-divider'),section,guide());
}
function newForm(n){return {best:null,worst:null,bo:Array(n).fill(null),ow:Array(n).fill(null)}}
function groupForm(rec,g) {
  const context=history.state;
  const fromReport=!service.guest&&['consistency','agreement'].includes(context?.report);
  const parent=fromReport?context.report:'e/'+rec.id;
  const returnToParent=(saved=false)=>go(parent,saved,fromReport?{scope:context.scope,reviewed:saved?g:null}:null);
  const names=items(g), base=rec.forms[g]||null;
  if(base&&!validDraft(base,names.length)){
    header(groupTitle(g),()=>returnToParent());
    reportStatus(host,text('پاسخ‌های ذخیره‌شده با فهرست فعلی شاخص‌ها هم‌خوانی ندارند. برای بررسی با مدیر سامانه تماس بگیرید.','Saved responses do not match the current criteria. Please contact the administrator.','已保存的答卷与当前指标列表不符，请联系管理员。'));
    return;
  }
  if(!editing){editingBase=base?clone(base):null;editing=clone(base||newForm(names.length))}
  const data=editing;
  const save=action(tr('save'),async()=>{
    if(rec.readOnly||save.disabled)return;
    const v=version;save.disabled=true;form.inert=true;
    status.replaceChildren();
    try{
      await rpc(g===0?'save':'save_subcriteria',{...auth(rec.id),group:g,form:data,previous:editingBase});
      if(v===version&&host.isConnected){if(!fromReport)savedSection={id:rec.id,group:g};returnToParent(true)}
    }
    catch(e){if(v===version&&host.isConnected){errorBox(status,e,e.code==='40001'?()=>{editing=null;draw()}:null);status.scrollIntoView?.({block:'center'})}}
    finally{save.disabled=false;form.inert=false}
  },'assessment-action assessment-create-action');
  header(groupTitle(g),()=>returnToParent(),rec.readOnly?[]:[save]);
  const status=el('div');host.append(status,guide());
  if(rec.readOnly)reportStatus(status,text('پاسخ‌ها فقط برای مشاهده در دسترس هستند.','These responses are read-only.','此答卷仅供查看。'));
  const form=el('div');host.append(form);
  const head=el(g===0?'details':'section',null,'surface bw-card');
  if(g===0){
    head.classList.add('bw-guide');
    const summary=el('summary',text('زیرشاخص‌های هر شاخص اصلی','Subcriteria for each main criterion','各主指标包含的子指标'));
    summary.prepend(stamp('layers'));
    const introduction=table(
      [tr('number'),tr('criterion'),tr('subgroup')],
      names.map((name,i)=>[num(i+1),name,items(i+1).join(['، ',', ','、'][li])])
    );
    introduction.classList.add('bw-definitions');
    head.append(summary,introduction);
  }else{
    const group=window.BAMCO_WEIGHTING_CATALOG[g-1];
    const introduction=table(
      [tr('number'),text('زیرشاخص','Subcriterion','子指标'),text('تعریف','Definition','定义')],
      group.items.map((item,i)=>[num(i+1),names[i],group.definitions[item[0]][li]])
    );
    introduction.classList.add('bw-definitions');
    head.append(el('h2',tr(81)),el('h3',tr('group')+' · '+groupTitle(g)),el('p',tr(84)),introduction);
  }
  form.append(head);
  const stage=el('section',null,'surface bw-card');const stageTitle=el('h2',tr(87));stageTitle.prepend(stamp('balance'));stage.append(stageTitle);form.append(stage);
  const choices=el('div',null,'bw-choices');stage.append(choices);
  const reviewPanel=el('div'),comparisons=el('div');form.append(reviewPanel,comparisons);
  const selectors=[];
  function updateComparisons(){
    comparisons.replaceChildren();
    if(data.best===null||data.worst===null){reportStatus(comparisons,tr('blocked'));return}
    const mirrors=[];
    for(const [key,title,desc,help] of [['bo',107,108,109],['ow',117,118,119]]){
      const card=el('section',null,'surface bw-card bw-stage');card.dataset.tone=key==='bo'?'mint':'violet';
      const stageTitle=el('h2',tr(title));stageTitle.prepend(stamp('sliders',card.dataset.tone));
      card.append(stageTitle,el('p',tr(desc)),el('p',tr(help),'bw-hint'));
      const questions=el('div',null,'bw-question-grid');
      names.forEach((name,i)=>{
        const from=key==='bo'?names[data.best]:name,to=key==='bo'?name:names[data.worst];
        const field=el('fieldset',null,'bw-comparison');
        const legend=el('legend'),reference=el('bdi',key.toUpperCase()+num(i+1));
        reference.dir='ltr';
        const question=key==='bo'
          ? 'شاخص بهترین («'+from+'») نسبت به شاخص «'+to+'» چقدر مهم‌تر است؟'
          : 'شاخص «'+from+'» نسبت به شاخص بدترین («'+to+'») چقدر مهم‌تر است؟';
        legend.append(reference,' ',text(question,'How much more important is “'+from+'” than “'+to+'”?','“'+from+'”相对于“'+to+'”有多重要？'));
        field.append(legend);
        const row=el('div',null,'bw-ratings');
        const self=i===(key==='bo'?data.best:data.worst);
        const common=i===(key==='bo'?data.worst:data.best);
        for(let j=1;j<=9;j++){
          const l=el('label'),r=el('input');r.type='radio';r.name=key+'-'+i;r.value=j;r.checked=data[key][i]===j;r.disabled=self||rec.readOnly;
          r.onchange=()=>{data[key][i]=j;if(common){data.bo[data.worst]=j;data.ow[data.best]=j;for(const m of mirrors)m.checked=+m.value===j}};
          if(common)mirrors.push(r);
          l.append(r,el('span',num(j)));row.append(l);
        }field.append(row);questions.append(field);
      });card.append(questions);comparisons.append(card);
    }
  }
  function syncAnchors(){
    for(const [key,i,r] of selectors){r.checked=data[key]===i;r.disabled=rec.readOnly||data[key==='best'?'worst':'best']===i}
    updateComparisons();
  }
  for(const [key,title] of [['best',88],['worst',95]]){
    const set=el('fieldset');set.append(el('legend',tr(title)));
    names.forEach((name,i)=>{
      const l=el('label'),r=el('input');r.type='radio';r.name=key;r.value=i;
      r.onchange=()=>{
        data[key]=i;
        // Judgments are relative to their anchor. Keep only comparisons whose pair is unchanged.
        if(key==='best'){data.bo=Array(names.length).fill(null);data.bo[i]=1;if(data.worst!==null)data.bo[data.worst]=data.ow[i]}
        else {data.ow=Array(names.length).fill(null);data.ow[i]=1;if(data.best!==null)data.ow[data.best]=data.bo[i]}
        syncAnchors();
      };
      selectors.push([key,i,r]);l.append(r,document.createTextNode(name));set.append(l);
    });choices.append(set);
  }syncAnchors();
  window.BAMCO_WEIGHTING_REVIEW?.attach({host:reviewPanel,form,comparisons,data,names,li,
    focusItems:Array.isArray(context?.focusItems)?context.focusItems:null,readOnly:rec.readOnly});
  if(!rec.readOnly){
    const endSave=action(tr('save'),()=>save.click(),'assessment-action assessment-create-action');
    const foot=el('div',null,'assessment-page-toolbar');foot.append(endSave);form.append(foot);
  }
}
const sectorColors=['#388478','#a17bc1','#e3aa60','#678fc3','#d48399','#53979b',
  '#a9ae65','#af8190','#5979a2','#d19470','#7f88b6','#78a183',
  '#bf7977','#648fba','#b6a35a','#82749c','#55998c','#bd8f64',
  '#9f7795','#729aaf','#8a9c6a','#aa8270'];
function weightChart(g,weights){
  const names=items(g),ranked=weights.map((weight,index)=>({weight,index})).sort((a,b)=>b.weight-a.weight);
  const chart=el('div',null,'bw-pie-layout'),figure=el('div',null,'bw-pie-figure');
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','-18 -18 276 294');svg.setAttribute('aria-hidden','true');
  const defs=document.createElementNS(ns,'defs');svg.append(defs);
  const depth=document.createElementNS(ns,'g'),surface=document.createElementNS(ns,'g'),numbers=document.createElementNS(ns,'g');
  depth.setAttribute('class','bw-pie-depth');surface.setAttribute('class','bw-pie-surface');
  svg.append(depth,surface,numbers);
  const center=el('div',null,'bw-pie-center'),centerValue=el('strong'),centerNumber=el('span');
  center.append(centerValue,centerNumber);figure.append(svg);
  const legend=el('ol',null,'bw-pie-legend'),buttons=[],sectors=[],sliceParts=[];
  function select(i){
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    sectors.forEach((p,j)=>p.classList.toggle('is-selected',j===i));
    sliceParts.forEach(({elements,dx,dy},j)=>{
      for(const part of elements)part.style.transform=j===i?'translate('+dx+'px,'+dy+'px)':'translate(0,0)';
    });
    centerValue.textContent=pct(weights[i]);centerNumber.textContent=(g===0?tr('criterion'):text('زیرشاخص','Subcriterion','子指标'))+' '+num(i+1);
    figure.style.setProperty('--slice-color',sectorColors[i]);
  }
  const total=weights.reduce((sum,w)=>sum+w,0);let angle=-Math.PI/2;
  const point=(radius,a)=>[120+radius*Math.cos(a),120+radius*Math.sin(a)].join(' ');
  for(const [position,{weight,index}] of ranked.entries()){
    const span=2*Math.PI*weight/total,end=angle+Math.min(span,2*Math.PI-1e-7),large=span>Math.PI?1:0;
    const color=sectorColors[index],sector=document.createElementNS(ns,'path');
    const path='M120 120 L'+point(114,angle)+' A114 114 0 '+large+' 1 '+point(114,end)+' Z';
    const gradient=document.createElementNS(ns,'linearGradient');
    gradient.id='bw-sector-'+g+'-'+index;
    gradient.setAttribute('x2','85%');gradient.setAttribute('y2','100%');
    for(const [offset,shade] of [['0%','color-mix(in srgb,'+color+' 58%,white)'],['38%',color],['100%','color-mix(in srgb,'+color+' 80%,#183c38)']]){
      const stop=document.createElementNS(ns,'stop');stop.setAttribute('offset',offset);
      stop.setAttribute('stop-color',shade);gradient.append(stop);
    }
    defs.append(gradient);
    sector.setAttribute('d',path);sector.setAttribute('fill','url(#'+gradient.id+')');
    sector.id='bw-sector-face-'+g+'-'+index;
    const sideGroup=document.createElementNS(ns,'g');
    sideGroup.setAttribute('class','bw-slice-motion');depth.append(sideGroup);
    const faceGroup=document.createElementNS(ns,'g');
    faceGroup.setAttribute('class','bw-slice-motion');surface.append(faceGroup);
    const numberGroup=document.createElementNS(ns,'g');
    numberGroup.setAttribute('class','bw-slice-motion');numbers.append(numberGroup);
    sliceParts[index]={elements:[sideGroup,faceGroup,numberGroup],dx:12*Math.cos(angle+span/2),dy:12*Math.sin(angle+span/2)};
    for(let layer=10;layer>=1;layer--){
      const side=document.createElementNS(ns,'use');
      side.setAttribute('href','#'+sector.id);side.setAttribute('transform','translate(0 '+layer+')');
      side.style.filter='brightness('+(.64+layer*.018)+')';
      sideGroup.append(side);
    }
    sectors[index]=sector;faceGroup.append(sector);
    const tip=document.createElementNS(ns,'title');tip.textContent=names[index]+' · '+pct(weight);sector.append(tip);
    {
      const radius=span<0.18?(position%2?101:79):91;
      const [x,y]=point(radius,angle+span/2).split(' ');
      const id=document.createElementNS(ns,'text');id.setAttribute('x',x);id.setAttribute('y',y);
      id.textContent=num(index+1);numberGroup.append(id);
    }
    angle=end;
    sector.onclick=()=>select(index);
    const row=el('li'),b=action('',()=>select(index),'bw-slice-key');
    const number=el('span',num(index+1),'bw-slice-number');number.style.setProperty('--slice-color',color);
    b.append(number,el('span',names[index]),el('bdi',pct(weight)));buttons[index]=b;row.append(b);legend.append(row);
  }
  const visual=el('div',null,'bw-pie-visual');visual.append(figure,center);
  chart.append(legend,visual);
  select(ranked[0].index);
  return chart;
}
function credentials(){
  const managers=Object.fromEntries(known('panel').filter(([,p])=>p.ready&&p.manager).map(([id,p])=>[id,p.manager]));
  return {managers,keys:Object.fromEntries(known('edit'))};
}
function chartOptions(){
  return {li,weightChart,groupTitle,items,workerUrl:window.BAMCO_RELEASE?.asset('./bayes-bwm.js')||'./bayes-bwm.js'};
}
async function results(v){
  header(tr('results'),()=>go(''),[action(text('به‌روزرسانی فهرست','Refresh respondents','刷新答卷列表'),()=>draw())]);
  const wait=reportStatus(host,tr('load'));
  const model=window.BAMCO_WEIGHTING_POLICY;
  const [rows,policy]=await Promise.all([
    rpc('bayes_inputs',credentials()),model?.request(service.requestRpc).catch(()=>null)
  ]);
  if(v!==version||!host.isConnected)return;
  wait.remove();
  const content=el('div');host.append(content);
  window.BAMCO_BAYES_RESULTS.mount(content,{rows,...chartOptions(),
    initial:model?.selection?.(policy),onCalculated:selection=>model?.remember?.(selection,policy?.revision)});
}
let disposeAnalysis;
async function analysis(v,report){
  const toolbar=header(tr(report),()=>go(''),[action(text('به‌روزرسانی فهرست','Refresh respondents','刷新答卷列表'),()=>draw())]);
  const wait=reportStatus(host,tr('load'));
  toolbar.classList.add('wb-toolbar');
  const [inputs,listed]=await Promise.all([rpc('bayes_inputs',credentials()),visibleForms()]);
  if(v!==version||!host.isConnected)return;
  // Only entries in the questionnaire list may link back to its editor.
  // The open RPC validates access again. Aggregated inputs confer no permissions.
  const editable=new Set(listed.filter(row=>!row.readOnly&&!row.is_example).map(row=>row.id));
  const rows=new Map(listed.map(row=>[row.id,{id:row.id,name:row.name,is_example:row.is_example,forms:{}}]));
  for(const row of inputs)rows.set(row.id,{...rows.get(row.id),...row});
  wait.remove();
  const scope=history.state?.scope,reviewed=history.state?.reviewed;
  if(Number.isInteger(reviewed)&&reviewed>=0&&reviewed<=groupCount()){
    reportStatus(host,text('پاسخ‌های «'+groupTitle(reviewed)+'» ذخیره شد.','Saved · '+groupTitle(reviewed),'已保存 · '+groupTitle(reviewed)));
    history.replaceState({scope},'',location.href);
  }
  const content=el('div');host.append(content);
  const controller=report==='agreement'?window.BAMCO_WEIGHTING_AGREEMENT:window.BAMCO_WEIGHTING_CONSISTENCY;
  const cleanup=controller.mount(content,{rows:[...rows.values()],...chartOptions(),initialScope:scope,
    groupArt:key=>icon(typeof key==='number'?groupIcons[key]:key,'0 0 160 128'),
    onScopeChange:key=>{if(v===version&&host.isConnected)history.replaceState({...history.state,scope:key},'',location.href)},
    canReview:id=>editable.has(id),
    review:(id,g,focusItems=[])=>{
      if(v===version&&host.isConnected&&editable.has(id))go('e/'+id+'/g/'+g,false,{report,scope:history.state?.scope,focusItems});
    }
  });
  if(typeof cleanup==='function'){
    // Also stop workers if the outer portal replaces the whole workspace.
    const watch=new MutationObserver(()=>{if(!content.isConnected)stop()});
    const stop=()=>{watch.disconnect();cleanup();if(disposeAnalysis===stop)disposeAnalysis=null};
    watch.observe(document.body,{childList:true,subtree:true});
    disposeAnalysis=stop;
  }
}
function consume(route) {
  const [kind,id,key,manager]=route.split('/');
  if(!['open','invite','manage'].includes(kind))return route;
  if(!uuid.test(id)||!token.test(key)||(kind==='manage'&&!token.test(manager)))throw Object.assign(new Error(),{code:'42501'});
  let next;
  if(kind==='open'){keep('edit/'+id,key);next='e/'+id}
  else{const p={panel:id,invite:key,ready:true};if(kind==='manage')p.manager=manager;activate(p);next=kind==='manage'?'results':'new'}
  activeRoute=null;history.replaceState(null,'',link(next));return next;
}
async function draw(){
  disposeAnalysis?.();
  const v=++version;
  try{
    let route,access;
    if(service.guest){
      const guestPrefix='#invite/'+service.guest.panel+'/'+service.guest.invite;
      if(!location.hash.startsWith(guestPrefix))throw Object.assign(new Error(),{code:'42501'});
      route=location.hash.slice(guestPrefix.length+1);
      if(route!=='new'||!history.state?.newResponse){
        access=guestAccess();
        if(!access)return guestRecovery();
        const current=access.id;
        if(!route||(route==='new'&&current))route=current?'e/'+current:'new';
        if(route!=='new'&&route!=='forms'&&(!current||route.split('/')[0]!=='e'||route.split('/')[1]!==current))return go('forms',true);
      }
    }else route=consume(location.hash.slice(1));
    if(route!==activeRoute){editing=null;pendingNew=null;activeRoute=route}
    if(!route)return overview();
    if(route==='forms')return service.guest?guestHome(access.id):await listForms(v);
    if(route==='new')return profileUI(null);
    if(route==='results')return await results(v);
    if(route==='consistency'||route==='agreement')return await analysis(v,route);
    if(route==='classic'||route==='sample')return go('results',true);
    const [kind,id,section,index]=route.split('/');
    if(kind!=='e'||!uuid.test(id))return go('',true);
    header(tr('forms'),()=>go('forms'));reportStatus(host,tr('load'));
    let rec;
    try{rec=await rpc('open',access||auth(id))}
    catch(error){
      if(!service.guest||error.code!=='42501')throw error;
      const current=()=>v===version&&host.isConnected;
      if(current()&&await service.checkInvite(current)&&current())guestRecovery();
      return;
    }
    if(v!==version||!host.isConnected)return;
    if(section==='profile'&&!rec.readOnly)profileUI(rec);
    else if(section==='g'&&/^(?:0|[1-9]\d*)$/.test(index)&&+index<=groupCount())groupForm(rec,+index);
    else if(section==='sub'||section==='g')return go('e/'+id,true);
    else dossier(rec);
  }catch(e){if(v===version&&host.isConnected){header(tr(['results','agreement','consistency'].includes(activeRoute)?activeRoute:'forms'),()=>go(service.guest?'forms':''));errorBox(host,e,()=>{editing=null;draw()})}}
}
window.BAMCO_WEIGHTING={mount(container,options){
  disposeAnalysis?.();
  host=container;service=options;language=options.language;li=['fa','en','zh'].indexOf(language);
  try{
    const account=window.BAMCO_PORTAL?.user;
    const scope=options.guest?'bamco-bwm-guest:'+options.guest.panel+':':account?'bamco-bwm-account:'+account.id+':':legacyPrefix;
    if(scope!==storePrefix){activeRoute=null;editing=null;pendingNew=null;savedSection=null}
    storePrefix=scope;
    if(account?.admin){
      for(const key of Object.keys(localStorage).filter(k=>k.startsWith(legacyPrefix))){
        const target=storePrefix+key.slice(legacyPrefix.length);
        if(localStorage.getItem(target)===null)localStorage.setItem(target,localStorage.getItem(key));
        localStorage.removeItem(key);
      }
    }
    localStorage.setItem(storePrefix+'check','1');localStorage.removeItem(storePrefix+'check')
  }
  catch{header(tr('hub'),service.home);reportStatus(host,tr('storage'));return}
  if(options.settings){
    window.BAMCO_WEIGHTING_POLICY.mount(container,{...options,...chartOptions(),credentials:credentials()});
  }else draw();
}};
})();
