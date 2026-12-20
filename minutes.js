(() => {
'use strict';
const app=window.BAMCO_ASSESSMENT, current=()=>window.BAMCO_CASES?.current?.();
const anchor=document.getElementById('assessmentTabActions');
if(!app||!anchor)return;
const lang=()=>window.BAMCO_I18N?.language||'fa';
const copy={
 title:['صورت‌جلسات روزانه','Daily meeting minutes','每日会议纪要'],
 close:['بستن','Close','关闭'], blank:['فرم خام صورت‌جلسه','Blank meeting form','空白会议表'],
 full:['دستورالعمل و فرم','Instructions and form','操作指南和表格'],
 templates:['دریافت فرم‌ها','Download templates','下载模板'],
 add:['بارگذاری صورت‌جلسه','Upload minutes','上传纪要'],
 drive:['قابلیت رانندگی','Drivability','驾驶性能'],durability:['دوام','Durability','耐久性'],
 static:['بررسی استاتیک','Static inspection','静态检查'],comprehensive:['ارزیابی جامع','Comprehensive assessment','综合评估'],
 section:['بخش ارزیابی','Assessment','评估项目'],day:['روز','Day','第'],testDay:['روز آزمون','Test day','试验日'],
 phase:['فاز','Phase','阶段'],manual:['شماره روز دیگر','Other day number','其他天数'],
 date:['تاریخ شمسی جلسه (اختیاری)','Jalali meeting date (optional)','波斯历会议日期（选填）'],
 pick:['انتخاب فایل','Choose files','选择文件'],drop:['یا فایل‌ها را اینجا رها کنید','or drop files here','或将文件拖放到此处'],
 limit:['PDF، ورد، اکسل یا تصویر · هر فایل تا ۲۰ مگابایت','PDF, Word, Excel or images · 20 MB per file','PDF、Word、Excel 或图片 · 每个文件限 20 MB'],
 upload:['بارگذاری','Upload','上传'],clear:['لغو انتخاب','Clear selection','清除选择'],
 archive:['بایگانی صورت‌جلسات','Minutes archive','会议纪要档案'],
 file:['فایل','files','个文件'],
 zip:['دانلود همه در ZIP','Download all as ZIP','下载全部 ZIP'],
 download:['دانلود','Download','下载'],remove:['حذف','Delete','删除'],refresh:['به‌روزرسانی','Refresh','刷新'],
 uploaded:['بارگذاری','Uploaded','上传时间'],empty:['هنوز صورت‌جلسه‌ای در این پرونده ثبت نشده است.','This case has no meeting minutes yet.','此档案暂无会议纪要。'],
 locked:['پرونده تکمیل شده است. فقط دریافت فایل‌ها امکان‌پذیر است.','Completed case · Downloads only.','档案已完成，仅可下载。'],
 loading:['در حال دریافت فهرست…','Loading files…','正在加载文件…'],receiving:['در حال دریافت فایل…','Downloading…','正在下载…'],
 sending:['در حال بارگذاری','Uploading','正在上传'],packing:['در حال آماده‌سازی ZIP','Creating ZIP','正在创建 ZIP'],
 success:['فایل‌های انتخاب‌شده ذخیره شدند.','Selected files saved.','所选文件已保存。'],
 deleted:['فایل حذف شد.','File deleted.','文件已删除。'],
 confirm:['این فایل از پرونده حذف شود؟','Delete this file from the case?','确定从档案中删除此文件吗？'],
 leave:['بارگذاری هنوز کامل نشده است. پنجره بسته شود؟','The upload is unfinished. Close the window?','上传尚未完成，确定关闭吗？'],
 invalidDay:['شمارهٔ روز معتبر وارد کنید.','Enter a valid day number.','请输入有效的天数。'],
 invalidDate:['تاریخ را به شکل ۱۴۰۵/۰۹/۲۸ وارد کنید.','Enter a Jalali date as 1405/09/28.','请输入波斯历日期，如 1405/09/28。'],
 invalidFile:['قالب، نام یا اندازهٔ فایل مجاز نیست.','Unsupported file type, name or size.','文件格式、名称或大小不符合要求。'],
 failure:['عملیات کامل نشد. اتصال و دسترسی پرونده را بررسی و دوباره تلاش کنید.','Could not finish. Check your connection and case access, then retry.','操作失败，请检查网络及权限后重试。'],
 partial:['همهٔ فایل‌ها تأیید نشدند. فهرست را به‌روز کنید و فایل‌های باقی‌مانده را دوباره بارگذاری کنید.','Some uploads were not confirmed. Refresh and retry the remaining files.','部分文件未确认，请刷新并重试。'],
 zipFail:['دریافت همهٔ فایل‌ها ممکن نشد. ZIP ناقص ساخته نشد.','Some files could not be retrieved. No partial ZIP was created.','部分文件下载失败，未生成不完整的 ZIP 文件。'],
 zipLimit:['حجم بایگانی از ظرفیت ZIP بیشتر است. فایل‌ها را جداگانه دریافت کنید.','Archive exceeds ZIP capacity. Download files separately.','超出 ZIP 容量，请分别下载文件。']
};
const t=key=>copy[key][lang()==='fa'?0:lang()==='zh'?2:1];
const num=value=>Number(value).toLocaleString(lang()==='fa'?'fa-IR':'en-US',{useGrouping:false,maximumFractionDigits:1});
const digits=s=>String(s??'').replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16);
const visible=s=>window.BAMCO_I18N?.displayDigits?.(s)??s;
const dayName=day=>lang()==='zh'?'第'+num(day)+'天':t('day')+' '+num(day);
const formatSize=bytes=>bytes>=1048576?num(bytes/1048576)+' MB':num(Math.max(1,Math.round(bytes/1024)))+' KB';
const mime={
 pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heif'
};
const icons={
 minutes:'M8 5H5v16h14V5h-3M9 3h6v4H9zM8 12l1.5 1.5 3-3M14 12h2M8 17h8',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 upload:'M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5',
 close:'M6 6l12 12M6 18 18 6',remove:'M3 6h18M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7',
 refresh:'M20 6v5h-5M4 18v-5h5M5 8a8 8 0 0 1 15 3M4 13a8 8 0 0 0 15 3',
 file:'M6 2h8l5 5v15H5V2zM14 2v6h5M9 12h6M9 16h6',
 zip:'M4 8h16v13H4zM3 3h18v5H3zM10 12h4M12 12v5'
};
const icon=key=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
const modes=['drive','durability','comprehensive','static'];
const modeOf=tab=>tab==='supplementary'?'static':tab;
const safeLeaf=s=>String(s).replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'_').replace(/^[. ]+|[. ]+$/g,'');
const encode=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function unpack(row,caseId){
 const [id,mode,day,date,uuid,leaf,...extra]=row.path.split('/');
 if(id!==caseId||!modes.includes(mode)||!Number.isInteger(+day)||+day<1||!uuid||!leaf||extra.length)throw Error('Invalid attachment path');
 const [stem,ext]=leaf.split('.');
 if(!Object.hasOwn(mime,ext)||!Number.isSafeInteger(row.size)||row.size<1)throw Error('Invalid attachment metadata');
 let filename;
 try{filename=safeLeaf(new TextDecoder().decode(bytes(stem.replace(/-/g,'+').replace(/_/g,'/'))))}catch{}
 if(!filename?.toLowerCase().endsWith('.'+ext))filename='Minutes-'+day+'.'+ext;
 return {...row,mode,day:+day,date:date==='0'?'':date.replace(/-/g,'/'),filename,ext};
}
function dateKey(input){
 const text=digits(input).trim();
 if(!text)return '0';
 const m=/^(1[0-9]{3})[/-](\d{1,2})[/-](\d{1,2})$/.exec(text);
 if(!m||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>(+m[2]<=6?31:30))return null;
 return [m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-');
}
// Older daily forms used Gregorian ISO dates. Never infer a date for a blank day.
function meetingDate(value){
 const s=digits(value).trim();
 if(/^(?:19|20)\d{2}-\d{2}-\d{2}$/.test(s)){
  const at=new Date(s+'T12:00:00Z');
  if(!Number.isFinite(+at)||at.toISOString().slice(0,10)!==s)return '';
  const parts=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'UTC'}).formatToParts(at);
  return visible(['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('/'));
 }
 return s&&dateKey(s)?visible(s):'';
}
function download(blob,name){
 const link=document.createElement('a'),url=URL.createObjectURL(blob);
 link.href=url;link.download=safeLeaf(name);document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
const button=document.createElement('button');
button.id='caseMinutes';button.type='button';button.className='secondary';button.dataset.noTranslate='';
button.setAttribute('aria-haspopup','dialog');button.hidden=true;
anchor.before(button);
let active;
function available(){
 const page=document.body.dataset.view==='modules'&&!document.getElementById('moduleLanding')?.classList.contains('hidden');
 return Boolean(current()?.id&&app.canCheckProgress?.()&&(page||app.dayContext?.()?.section==='form'));
}
function close(){
 if(!active)return;
 const old=active;active=null;old.controller.abort();old.dialog.remove();
 if(!button.hidden)button.focus({preventScroll:true});
}
function sync(){
 const label=t('title');
 if(button.textContent!==label)button.innerHTML=icon('minutes')+'<span>'+label+'</span>';
 button.hidden=!available();
 if(active&&(button.hidden||active.id!==current()?.id))close();
}
function reset(){close();button.hidden=true}
button.onclick=()=>{
 if(!available()||active)return;
 const row=current(),id=row.id,context=app.dayContext?.();
 const dialog=document.createElement('dialog'),controller=new AbortController(),signal=controller.signal;
 active={id,controller,dialog};
 const live=()=>active?.dialog===dialog&&current()?.id===id&&!signal.aborted;
 const portal=window.BAMCO_PORTAL;
 const find=selector=>dialog.querySelector(selector);
 const all=selector=>dialog.querySelectorAll(selector);
 const templates=(key,file)=>'<div class="mn-template"><span class="mn-doc">'+icon(key==='blank'?'minutes':'file')+'</span><strong>'+t(key)+'</strong>'+
 ['docx','pdf'].map(ext=>'<button type="button" class="mn-'+ext+'" data-minutes-template="'+file+'.'+ext+'" aria-label="'+t(key)+' '+ext+'">'+icon('download')+(ext==='pdf'?'PDF':'Word')+'</button>').join('')+'</div>';
 dialog.id='minutesDialog';dialog.dir=lang()==='fa'?'rtl':'ltr';dialog.dataset.noTranslate='';
 dialog.setAttribute('aria-labelledby','mnTitle');
 dialog.innerHTML=`
 <header class="mn-head"><span class="mn-mark">${icon('minutes')}</span><div><h2 id="mnTitle">${t('title')}</h2><span class="mn-case"></span></div>
 <button type="button" class="mn-icon" data-minutes-close aria-label="${t('close')}">${icon('close')}</button></header>
 <div class="mn-scroll">
  <section class="mn-templates" aria-label="${t('templates')}">${templates('blank','minutes')}${templates('full','SOP')}</section>
  <section class="mn-uploader" hidden>
   <h3>${t('add')}</h3>
   <div class="mn-fields"><div class="mn-mode" hidden><label id="mnModeLabel">${t('section')}</label><select aria-labelledby="mnModeLabel" data-minutes-mode></select></div>
    <div class="mn-days"><label id="mnDayLabel">${t('testDay')}</label><select aria-labelledby="mnDayLabel" data-minutes-day></select></div>
    <label class="mn-manual" hidden>${t('testDay')}<input data-minutes-manual maxlength="5" inputmode="numeric" dir="ltr"></label>
    <label>${t('date')}<input data-minutes-date placeholder="${visible('1405/09/28')}" maxlength="10" inputmode="text" dir="ltr"></label>
   </div>
   <div class="mn-target">
    <input type="file" data-minutes-file multiple hidden accept="${Object.keys(mime).map(k=>'.'+k).join(',')}">
    <button class="mn-pick" type="button" data-minutes-pick>${icon('upload')}<span><b>${t('pick')}</b> ${t('drop')}<small>${t('limit')}</small></span></button>
    <button class="mn-primary" type="button" data-minutes-upload disabled>${t('upload')}</button>
   </div><div class="mn-queue" hidden><span></span><button type="button" data-minutes-clear>${t('clear')}</button></div>
  </section>
  <p class="mn-locked" hidden>${t('locked')}</p>
  <div class="mn-status" role="status" aria-live="polite"></div>
  <section class="mn-library"><div class="mn-tools"><h3>${t('archive')} <span class="mn-count"></span></h3>
   <button type="button" class="mn-icon" data-minutes-refresh aria-label="${t('refresh')}" title="${t('refresh')}">${icon('refresh')}</button>
   <button type="button" class="mn-primary" data-minutes-zip disabled>${icon('zip')}${t('zip')}</button></div>
   <div class="mn-list"></div>
  </section>
 </div>`;
 find('.mn-case').textContent=row.title;
 const mode=find('[data-minutes-mode]'),day=find('[data-minutes-day]'),manual=find('[data-minutes-manual]'),date=find('[data-minutes-date]');
 const picker=find('[data-minutes-file]'),upload=find('[data-minutes-upload]'),zip=find('[data-minutes-zip]');
 const queue=find('.mn-queue'),target=find('.mn-target'),list=find('.mn-list');
 let files=[],pending=[],busy=false,status='',ready=false,groups=[];
 const writable=()=>live()&&status==='active'&&current()?.status==='active'&&!app.isReadOnly();
 const tell=(text='',error=false)=>{find('.mn-status').textContent=text;find('.mn-status').classList.toggle('mn-error',error)};
 const rpc=async(operation,template)=>{
  const args=template?{id,template}:{id};
  const {data,error}=await portal.rpc('bamco_minutes',{operation,args},signal);
  if(error||!data||!live())throw error||Error('Closed');
  return data;
 };
 function controls(){
  for(const node of all('button:not([data-minutes-close]),select,input'))node.disabled=busy;
  for(const el of [mode,day])el._refreshDropdown?.();
  const canWrite=writable();
  find('.mn-uploader').hidden=!canWrite;
  find('.mn-locked').hidden=!ready||canWrite;
  zip.disabled=busy||!files.length;
  upload.disabled=busy||!canWrite||!pending.length;
  queue.hidden=!pending.length;
  queue.querySelector('span').textContent=pending.map(item=>item.file.name).join(' · ');
 }
 async function run(task,failure='failure'){
  if(busy||!live())return;
  busy=true;controls();tell();
  try{await task()}catch(e){if(live())tell(t(e?.code==='zip_limit'?'zipLimit':failure),true)}
  finally{if(live()){busy=false;controls()}}
 }
 function renderFiles(){
  list.replaceChildren();find('.mn-count').textContent=num(files.length)+' '+t('file');
  if(!files.length){const p=document.createElement('p');p.className='mn-empty';p.textContent=t('empty');list.append(p);return}
  for(const item of files){
   const el=document.createElement('article');el.className='mn-record';
   const label=dayName(item.day);
   el.innerHTML=`<span class="mn-day">${label}</span><div class="mn-info"><bdi></bdi><small></small></div>
    <button type="button" data-minutes-download class="mn-icon">${icon('download')}</button>
    ${writable()&&item.can_delete?'<button type="button" data-minutes-remove class="mn-icon mn-delete">'+icon('remove')+'</button>':''}`;
   el.querySelector('bdi').textContent=item.filename;
   const uploadedAt=new Date(item.created_at);
   const stamp=item.date?visible(item.date):Number.isFinite(+uploadedAt)?t('uploaded')+' '+uploadedAt.toLocaleDateString(lang()==='fa'?'fa-IR':lang(),{timeZone:'Asia/Tehran'}):'';
   el.querySelector('small').textContent=[t(item.mode),stamp,item.ext.toUpperCase(),formatSize(item.size)].filter(Boolean).join(' · ');
   for(const action of ['download','remove']){
    const b=el.querySelector('[data-minutes-'+action+']');if(!b)continue;
    b.title=t(action);b.setAttribute('aria-label',b.title+' '+item.filename);
    b.onclick=()=>action==='download'?run(async()=>{
     tell(t('receiving'));const blob=await fetchFile(item);if(live()){download(blob,item.filename);tell()}
    }):remove(item);
   }
   list.append(el);
  }
 }
 function updateDate(){
  const group=groups.find(g=>modeOf(g.tab)===mode.value),d=group?.days.find(p=>String(p.day)===day.value);
  const ownForm=context?.section==='form'&&modeOf(context.tab)===mode.value&&String(context.day)===day.value;
  const source=ownForm?document.querySelector('#bamco-day-form [name=date]')?.value??d?.date:d?.date;
  date.value=meetingDate(source);
  find('.mn-manual').hidden=day.value!=='manual';
  if(!find('.mn-manual').hidden)manual.value='';
 }
 function updateDays(){
  const group=groups.find(g=>modeOf(g.tab)===mode.value);
  day.replaceChildren();
  for(const p of group?.days||[]){
   const label=[dayName(p.day),p.phase?t('phase')+' '+num(p.phase):'',p.route?visible(p.route):''].filter(Boolean).join(' · ');
   day.add(new Option(label,String(p.day)));
  }
  const hasPlan=day.length>0;
  day.add(new Option(t('manual'),'manual'));
  const dayInForm=context?.section==='form'&&modeOf(context.tab)===mode.value?Number(context.day):0;
  if(dayInForm&&![...day.options].some(o=>+o.value===dayInForm))day.add(new Option(dayName(dayInForm),String(dayInForm)),0);
  if(dayInForm)day.value=String(dayInForm);
  find('.mn-days').hidden=!hasPlan&&!dayInForm;
  day._refreshDropdown?.();updateDate();
 }
 async function refresh(){
  const data=await rpc('list');
  if(!Array.isArray(data.files))throw Error('Invalid listing');
  status=data.status;
  files=data.files.map(item=>unpack(item,id)).sort((a,b)=>a.mode.localeCompare(b.mode)||a.day-b.day||String(b.created_at).localeCompare(String(a.created_at)));
  if(!mode.options.length&&writable()){
   groups=app.progressSections().filter(g=>modes.includes(modeOf(g.tab))&&(!data.kind||modeOf(g.tab)===data.kind));
   if(!groups.length&&modes.includes(data.kind))groups=[{tab:data.kind,days:[]}];
   if(!groups.length)throw Error('Missing assessment');
   for(const g of groups)mode.add(new Option(t(modeOf(g.tab)),modeOf(g.tab)));
   if(context&&groups.some(g=>modeOf(g.tab)===modeOf(context.tab)))mode.value=modeOf(context.tab);
   find('.mn-mode').hidden=groups.length===1;
   updateDays();window.BAMCO_DROPDOWNS?.(find('.mn-fields'));
  }
  ready=true;
  pending=pending.filter(p=>!files.some(f=>f.path===p.path&&f.size===p.file.size));
  renderFiles();
 }
 mode.onchange=updateDays;day.onchange=updateDate;
 for(const field of [manual,date])field.oninput=()=>{
  const at=field.selectionStart,next=visible(field.value);
  if(field.value!==next){field.value=next;field.setSelectionRange(at,at)}
 };
 function selectFiles(batch){
  if(!batch.length||busy||!writable())return;
  const items=[];
  for(const file of batch){
   const name=safeLeaf(file.name),ext=name.split('.').pop().toLowerCase();
   if(!name.includes('.')||!Object.hasOwn(mime,ext)||!file.size||file.size>20971520||new TextEncoder().encode(name).length>510){
    tell(t('invalidFile')+' '+file.name,true);return;
   }
   items.push({file,name,ext});
  }
  pending.push(...items);tell();controls();
 }
 picker.onchange=()=>{selectFiles([...picker.files]);picker.value=''};
 find('[data-minutes-pick]').onclick=()=>picker.click();
 find('[data-minutes-clear]').onclick=()=>{pending=[];tell();controls()};
 target.ondragover=e=>{e.preventDefault();target.classList.add('mn-over')};
 target.ondragleave=()=>target.classList.remove('mn-over');
 target.ondrop=e=>{e.preventDefault();target.classList.remove('mn-over');selectFiles([...e.dataTransfer.files])};
 upload.onclick=()=>{
  if(!pending.length||!writable()||busy)return;
  const dayNo=digits(day.value==='manual'?manual.value:day.value).trim();
  if(!/^[1-9][0-9]{0,4}$/.test(dayNo)){tell(t('invalidDay'),true);manual.focus();return}
  const when=dateKey(date.value);if(!when){tell(t('invalidDate'),true);date.focus();return}
  const folder=[id,mode.value,dayNo,when].join('/');
  run(async()=>{
   const batch=[...pending];let failed=false;
   for(const [i,p] of batch.entries()){
    if(!writable())throw Error('Closed');
    tell(t('sending')+' '+num(i+1)+' / '+num(batch.length));
    if(p.folder!==folder){
     p.folder=folder;p.path=folder+'/'+crypto.randomUUID()+'/'+encode(p.name)+'.'+p.ext;
    }
    try{
     await portal.minuteFile(p.path,{method:'POST',file:p.file.slice(0,p.file.size,mime[p.ext]),signal});
    }catch{failed=true;break}
   }
   if(!live())return;
   await refresh();
   if(pending.length||(failed&&!files.some(item=>item.path===batch.at(-1)?.path)))throw Error('Unconfirmed upload');
   tell(t('success'));
  },'partial');
 };
 async function fetchFile(item){
  if(!live())throw Error('Closed');
  const blob=await portal.minuteFile(item.path,{method:'GET',signal});
  if(!live()||blob.size!==item.size)throw Error('Missing file');
  return blob;
 }
 function remove(item){
  if(!writable()||!item.can_delete||!window.confirm(t('confirm')+'\n'+dayName(item.day)+' · '+item.filename))return;
  run(async()=>{
   await portal.minuteFile(item.path,{method:'DELETE',signal});
   await refresh();
   if(files.some(f=>f.path===item.path))throw Error('Delete not confirmed');
   tell(t('deleted'));
  });
 }
 for(const b of all('[data-minutes-template]'))b.onclick=()=>run(async()=>{
  tell(t('receiving'));
  const key=b.dataset.minutesTemplate,ext=key.split('.').pop(),file=await rpc('template',key);
  if(!file.content)throw Error('Missing template');
  const blob=new Blob([bytes(file.content)],{type:mime[ext]});
  download(blob,(key.startsWith('minutes')?'BAMCO-Daily-Minutes':'BAMCO-Road-Test-SOP')+'.'+ext);tell();
 });
 zip.onclick=()=>run(async()=>{
  tell(t('packing'));await refresh();
  if(!files.length){tell(t('empty'));return}
  const blob=await window.BAMCO_MINUTES_ZIP.create(files,fetchFile,(done,total)=>{if(live())tell(t('packing')+' '+num(done)+' / '+num(total))});
  if(live()){download(blob,(row.title||'BAMCO')+' - '+t('title')+'.zip');tell()}
 },'zipFail');
 const load=()=>run(async()=>{tell(t('loading'));await refresh();tell()});
 find('[data-minutes-refresh]').onclick=load;
 function dismiss(){if(!pending.length||window.confirm(t('leave')))close()}
 find('[data-minutes-close]').onclick=dismiss;
 dialog.oncancel=e=>{e.preventDefault();dismiss()};
 document.body.append(dialog);dialog.showModal();load();
};
document.addEventListener('bamco:render',sync);
document.addEventListener('bamco:day-render',sync);
document.addEventListener('bamco:assessment-close',reset);
document.addEventListener('bamco:session-expired',reset);
document.addEventListener('bamco:language',sync);
sync();
})();
