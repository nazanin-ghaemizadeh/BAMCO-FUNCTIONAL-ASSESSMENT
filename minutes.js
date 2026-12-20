(() => {
'use strict';
const app=window.BAMCO_ASSESSMENT, current=()=>window.BAMCO_CASES?.current?.();
const button=document.getElementById('caseMinutes');
if(!app||!button)return;
const lang=()=>window.BAMCO_I18N?.language||'fa';
const copy={
 title:['صورت‌جلسات روزانه','Daily meeting minutes','每日会议纪要'],
 blank:['فرم خام صورت‌جلسه','Blank meeting form','空白会议表'],
 full:['دستورالعمل و فرم','Instructions and form','操作指南和表格'],
 templates:['دریافت فرم‌ها','Download templates','下载模板'],
 add:['بارگذاری صورت‌جلسه','Upload minutes','上传纪要'],
 drive:['قابلیت رانندگی','Drivability','驾驶性能'],durability:['دوام','Durability','耐久性'],
 static:['بررسی استاتیک','Static inspection','静态检查'],comprehensive:['ارزیابی جامع','Comprehensive assessment','综合评估'],
 section:['بخش ارزیابی','Assessment','评估项目'],day:['روز','Day','第'],
 phase:['فاز','Phase','阶段'],
 back:['بازگشت به روزها','Back to days','返回日期列表'],
 noDate:['بدون تاریخ','No date','无日期'],
 noFile:['بدون فایل','No files','暂无文件'],
 noDays:['هنوز روزی برای این بخش ثبت نشده است.','No days recorded for this assessment.','此评估尚未记录日期。'],
 dailyFiles:['فایل‌های این روز','Files for this day','当天文件'],
 date:['تاریخ شمسی جلسه (اختیاری)','Jalali meeting date (optional)','波斯历会议日期（选填）'],
 pick:['انتخاب فایل','Choose files','选择文件'],drop:['یا فایل‌ها را اینجا رها کنید','or drop files here','或将文件拖放到此处'],
 limit:['PDF، ورد، اکسل یا تصویر · هر فایل تا ۲۰ مگابایت','PDF, Word, Excel or images · 20 MB per file','PDF、Word、Excel 或图片 · 每个文件限 20 MB'],
 upload:['بارگذاری','Upload','上传'],clear:['لغو انتخاب','Clear selection','清除选择'],
 archive:['بایگانی صورت‌جلسات','Minutes archive','会议纪要档案'],
 file:['فایل','files','个文件'],
 zip:['دانلود همه','Download all','全部下载'],
 download:['دانلود','Download','下载'],remove:['حذف','Delete','删除'],
 uploaded:['بارگذاری','Uploaded','上传时间'],empty:['هنوز صورت‌جلسه‌ای برای این روز ثبت نشده است.','No minutes uploaded for this day.','当天尚未上传会议纪要。'],
 locked:['پرونده تکمیل شده است. فقط دریافت فایل‌ها امکان‌پذیر است.','Completed case · Downloads only.','档案已完成，仅可下载。'],
 loading:['در حال دریافت فهرست…','Loading files…','正在加载文件…'],receiving:['در حال دریافت فایل…','Downloading…','正在下载…'],
 sending:['در حال بارگذاری','Uploading','正在上传'],packing:['در حال آماده‌سازی ZIP','Creating ZIP','正在创建 ZIP'],
 success:['فایل‌های انتخاب‌شده ذخیره شدند.','Selected files saved.','所选文件已保存。'],
 deleted:['حذف انجام شد.','Deletion complete.','已删除。'],
 confirmDay:['این فایل‌ها از پرونده حذف شوند؟','Delete these files from the case?','确定从档案中删除以下文件吗？'],
 protected:['فایل‌های سایر ارزیابان باقی می‌مانند.','Other evaluators’ files will be kept.','其他评估员的文件将保留。'],
 retry:['تلاش دوباره','Try again','重试'],
 confirm:['این فایل از پرونده حذف شود؟','Delete this file from the case?','确定从档案中删除此文件吗？'],
 leave:['بارگذاری هنوز کامل نشده است. از صفحه خارج می‌شوید؟','The upload is unfinished. Leave this page?','上传尚未完成，确定离开当前页面吗？'],
 deleteTitle:['حذف صورت‌جلسه','Delete minutes','删除会议纪要'],
 cancel:['انصراف','Cancel','取消'],
 deleteFile:['حذف فایل','Delete file','删除文件'],
 deleteFiles:['حذف فایل‌ها','Delete files','删除文件'],
 general:['صورت‌جلسه','Minutes','会议纪要'],
 invalidDate:['تاریخ را به شکل ۱۴۰۵/۰۹/۲۸ وارد کنید.','Enter a Jalali date as 1405/09/28.','请输入波斯历日期，如 1405/09/28。'],
 invalidFile:['قالب، نام یا اندازه فایل مجاز نیست.','Unsupported file type, name or size.','文件格式、名称或大小不符合要求。'],
 failure:['عملیات کامل نشد. اتصال و دسترسی پرونده را بررسی و دوباره تلاش کنید.','Could not finish. Check your connection and case access, then retry.','操作失败，请检查网络及权限后重试。'],
 partial:['بارگذاری کامل نشد. برای ادامه، دوباره «بارگذاری» را بزنید.','Upload incomplete. Select Upload again to retry.','上传未完成，请再次点击上传。'],
 zipFail:['دریافت همه فایل‌ها ممکن نشد. ZIP ناقص ساخته نشد.','Some files could not be retrieved. No partial ZIP was created.','部分文件下载失败，未生成不完整的 ZIP 文件。'],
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
const fileCount=n=>num(n)+' '+(lang()==='en'&&n===1?'file':t('file'));
const folderArt=filled=>`<svg class="mn-folder" viewBox="0 0 116 84" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
 <ellipse cx="57" cy="78" rx="33" ry="4" fill="currentColor" opacity=".14" stroke="none"/>
 <path d="M11 23q7 1 7 8 1-7 8-8-7-1-8-8-1 7-7 8M88 11q5 1 6 6 1-5 6-6-5-1-6-6-1 5-6 6" fill="#ffca68" stroke="none"/>
 <path d="M23 58V22q0-7 7-7h14l9 8h32q7 0 7 7v29z" fill="var(--mn-folder)"/>
 <g transform="rotate(7 63 30)">
  <rect x="39" y="9" width="46" height="51" rx="6" fill="#fff"/>
  <path d="M40 21V15q0-5 5-5h34q5 0 5 5v6" stroke="none" fill="#ffb5ad"/>
  <path d="M50 6v8M74 6v8M47 28h20M47 34h30"/>
 </g>
 <path d="M16 45q-1-7 7-7h69q8 0 7 7l-4 18q-2 9-10 9H30q-9 0-10-9z" fill="var(--mn-folder)"/>
 <path d="M24 44h30" stroke="#fff" opacity=".84"/>
 <g stroke="none" fill="#324860"><circle cx="47" cy="53" r="2.7"/><circle cx="68" cy="53" r="2.7"/>
 <ellipse cx="42" cy="59" rx="4" ry="2.25" fill="#ff9aa8"/><ellipse cx="73" cy="59" rx="4" ry="2.25" fill="#ff9aa8"/></g>
 <path d="M54 57q3.5 5 7 0" stroke="#324860"/>
 ${filled?'<circle cx="93" cy="63" r="13" fill="#e1fff0" stroke="#32967e"/><path d="M87 63l4 4 8-9" stroke="#25896e" stroke-width="3.3"/>':''}
</svg>`;
const icons={
 minutes:'M8 5H5v16h14V5h-3M9 3h6v4H9zM8 12l1.5 1.5 3-3M14 12h2M8 17h8',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 upload:'M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5',
 remove:'M3 6h18M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7',
 file:'M6 2h8l5 5v15H5V2zM14 2v6h5M9 12h6M9 16h6',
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
let active;
function unmount(){
 if(!active)return;
 const old=active;active=null;old.controller.abort();old.page.remove();
 for(const action of old.actions)action.remove();
}
function sync(){
 const row=current(),view=document.body.dataset.view;
 const allowed=Boolean(row?.id&&app.canCheckProgress?.());
 button.hidden=!allowed||view!=='modules'||document.getElementById('moduleLanding')?.classList.contains('hidden');
 const host=document.getElementById('caseToolPage');
 if(!allowed||view!=='caseMinutes'||!host){unmount();return}
 if(active&&(active.id!==row.id||active.status!==row.status||!host.contains(active.page)))unmount();
 if(!active)mount(host,row);
 // app.render() clears tab actions, even if the same page remains mounted.
 const bar=document.getElementById('assessmentTabActions');
 for(const action of active.actions)if(action.parentNode!==bar)bar.append(action);
}
function reset(){unmount();button.hidden=true}
function mount(host,row){
 const id=row.id,page=document.createElement('section'),controller=new AbortController(),signal=controller.signal;
 const action=(key,attr)=>{
  const el=document.createElement('button');
  el.type='button';el.className='assessment-action';el.dataset.noTranslate='';
  el.dataset[attr]='';el.textContent=t(key);return el;
 };
 const zip=action('zip','minutesZip');
 active={id,status:row.status,controller,page,actions:[zip]};
 const live=()=>active?.page===page&&current()?.id===id&&!signal.aborted;
 const portal=window.BAMCO_PORTAL;
 const find=selector=>page.querySelector(selector);
 const all=selector=>page.querySelectorAll(selector);
 const label=key=>'<span data-mn-label="'+key+'">'+t(key)+'</span>';
 const templates=(key,file)=>'<div class="mn-template"><span class="mn-doc">'+icon(key==='blank'?'minutes':'file')+'</span><strong>'+label(key)+'</strong>'+
 ['docx','pdf'].map(ext=>'<button type="button" class="mn-'+ext+'" data-minutes-template="'+file+'.'+ext+'" aria-label="'+t(key)+' '+ext+'">'+icon('download')+(ext==='pdf'?'PDF':'Word')+'</button>').join('')+'</div>';
 page.id='minutesDialog';page.dir=lang()==='fa'?'rtl':'ltr';page.dataset.noTranslate='';
 page.setAttribute('aria-labelledby','pageTitle');
 page.innerHTML=`
 <div class="mn-scroll">
  <section class="mn-templates" aria-label="${t('templates')}">${templates('blank','minutes')}${templates('full','SOP')}</section>
  <div class="mn-tools"><h3>${label('archive')} <span class="mn-count"></span></h3>
  </div>
  <p class="mn-locked" hidden>${label('locked')}</p>
  <div class="mn-status" role="status" aria-live="polite"></div>
  <section class="mn-overview" hidden>
   <div class="mn-mode" hidden><label id="mnModeLabel">${label('section')}</label><select aria-labelledby="mnModeLabel" data-minutes-mode></select></div>
   <div class="mn-grid" data-minutes-grid></div>
   <p class="mn-empty" data-minutes-no-days hidden>${label('noDays')}</p>

  </section>
  <section class="mn-detail" hidden>
   <div class="mn-detail-title"><h3 tabindex="-1"></h3><button type="button" data-minutes-back>${label('back')}</button></div>
  <section class="mn-uploader" hidden>
   <h3>${label('add')}</h3>
   <div class="mn-fields">
    <label>${label('date')}<input data-minutes-date placeholder="${visible('1405/09/28')}" maxlength="10" inputmode="text" dir="ltr"></label>
   </div>
   <div class="mn-target">
    <input type="file" data-minutes-file multiple hidden accept="${Object.keys(mime).map(k=>'.'+k).join(',')}">
    <button class="mn-pick" type="button" data-minutes-pick>${icon('upload')}<span><b>${label('pick')}</b> ${label('drop')}<small>${label('limit')}</small></span></button>
    <button class="mn-primary" type="button" data-minutes-upload disabled>${label('upload')}</button>
   </div><div class="mn-queue" hidden><span></span><button type="button" data-minutes-clear>${label('clear')}</button></div>
  </section>
  <section class="mn-library"><h3>${label('dailyFiles')}</h3><div class="mn-list"></div></section>
  </section>
 </div>`;
 const mode=find('[data-minutes-mode]'),date=find('[data-minutes-date]');
 const grid=find('[data-minutes-grid]'),back=find('[data-minutes-back]');
 const picker=find('[data-minutes-file]'),upload=find('[data-minutes-upload]');
 const queue=find('.mn-queue'),target=find('.mn-target'),list=find('.mn-list');
 // Only an interrupted upload needs the detailed retry form.
 let files=[],pending=[],busy=false,status='',ready=false,groups=[],selected=null,quickDay=null;
 const dayTitle=day=>mode.value==='static'&&day===1?t('general'):dayName(day);
 const writable=()=>live()&&status==='active'&&current()?.status==='active'&&!app.isReadOnly();
 const tell=(text='',error=false)=>{find('.mn-status').textContent=text;find('.mn-status').classList.toggle('mn-error',error)};
 const rpc=async(operation,template)=>{
  const args=template?{id,template}:{id};
  const {data,error}=await portal.rpc('bamco_minutes',{operation,args},signal);
  if(error||!data||!live())throw error||Error('Closed');
  return data;
 };
 function controls(){
  for(const node of all('button,select,input'))node.disabled=busy;
  mode._refreshDropdown?.();
  const canWrite=writable();
  find('.mn-overview').hidden=!ready||selected!==null;
  find('.mn-detail').hidden=!ready||selected===null;
  find('.mn-uploader').hidden=!canWrite||selected===null;
  find('.mn-library').hidden=selected===null;
  if(!canWrite)for(const tile of all('[data-minutes-day][data-filled=false]'))tile.disabled=true;
  find('.mn-locked').hidden=!ready||canWrite;
  zip.disabled=busy||!files.length;
  upload.disabled=busy||!canWrite||!pending.length;
  queue.hidden=!pending.length;
  queue.querySelector('span').textContent=pending.map(item=>item.file.name).join(' · ');
 }
 async function run(task,failure='failure'){
  if(busy||!live())return;
  busy=true;controls();tell();
  try{await task()}catch(e){
   if(!live())return;
   tell(t(e?.code==='zip_limit'?'zipLimit':failure),true);
   if(!ready){
    const retry=action('retry','minutesRetry');retry.onclick=load;
    find('.mn-status').append(' ',retry);
   }
  }
  finally{if(live()){busy=false;controls()}}
 }
 function calendar(){
  const days=new Map();
  for(const p of groups.find(g=>modeOf(g.tab)===mode.value)?.days||[]){
   if(Number.isSafeInteger(+p.day)&&+p.day>0)days.set(+p.day,{...p,day:+p.day,date:meetingDate(p.date),count:0});
  }
  for(const file of files){
   if(file.mode!==mode.value)continue;
   if(!days.has(file.day))days.set(file.day,{day:file.day,count:0});
   const d=days.get(file.day);
   d.count++;d.date ||= meetingDate(file.date);
  }
  // A static inspection has no calendar. Reuse its first storage slot without
  // creating a day in the assessment or hiding earlier uploaded attachments.
  if(!days.size&&mode.value==='static'&&writable())days.set(1,{day:1,count:0});
  return days;
 }
 function openForm(d){
  selected=d.day;date.value=d.date||'';
  renderArchive();controls();
  find('.mn-detail-title h3').focus();
 }
 function dayFiles(day){return files.filter(item=>item.mode===mode.value&&item.day===day)}
 function focusDay(day){(find('[data-minutes-day="'+day+'"]')||document.getElementById('backModulesBtn'))?.focus({preventScroll:true})}
 function renderArchive(){
  find('.mn-count').textContent=fileCount(files.length);
  const days=calendar();
  grid.replaceChildren();
  if(selected!==null){
   const d=days.get(selected);
   const name=dayTitle(selected);
   find('.mn-detail-title h3').textContent=[name,t(mode.value),d?.phase?t('phase')+' '+num(d.phase):'',d?.route?visible(d.route):'',d?.date].filter(Boolean).join(' · ');
   renderFiles();return;
  }
  list.replaceChildren();
  find('[data-minutes-no-days]').hidden=!!days.size;
  const fragment=document.createDocumentFragment();
  for(const d of [...days.values()].sort((a,b)=>a.day-b.day)){
   const wrapper=document.createElement('div'),items=dayFiles(d.day);
   wrapper.className='mn-slot';
   const tile=document.createElement('button');
   tile.type='button';tile.className='mn-tile';tile.dataset.minutesDay=d.day;
   tile.dataset.filled=String(d.count>0);
   tile.innerHTML=folderArt(d.count>0)+'<strong></strong><span class="mn-date"></span><span class="mn-badge"></span>';
   tile.querySelector('strong').textContent=dayTitle(d.day);
   const stamp=tile.querySelector('.mn-date');
   stamp.textContent=d.date||t('noDate');if(d.date)stamp.dir='ltr';
   tile.querySelector('.mn-badge').textContent=d.count?fileCount(d.count):t('noFile');
   const name=dayTitle(d.day),hint=[name,d.date,d.route,d.count?fileCount(d.count):t('noFile')];
   if(d.count){
    tile.setAttribute('aria-label',[t('download'),...hint].filter(Boolean).join(' · '));
    tile.title=[t('download'),...items.map(item=>item.filename)].join(' · ');
    tile.onclick=()=>downloadDay(d.day);
   }else if(writable()){
    tile.setAttribute('aria-label',[t('add'),...hint].filter(Boolean).join(' · '));
    tile.title=[t('add'),d.route,t('limit')].filter(Boolean).join(' · ');
    tile.onclick=()=>{
     if(busy||!writable())return;
     quickDay=d;picker.click();
    };
    tile.ondragover=e=>{e.preventDefault();tile.classList.add('mn-over')};
    tile.ondragleave=()=>tile.classList.remove('mn-over');
    tile.ondrop=e=>{
     e.preventDefault();tile.classList.remove('mn-over');
     selectFiles([...e.dataTransfer.files],d);
    };
   }else tile.disabled=true;
   wrapper.append(tile);
   if(writable()&&items.some(item=>item.can_delete)){
    const clear=document.createElement('button');
    clear.type='button';clear.className='mn-clear-day';clear.dataset.minutesRemoveDay=d.day;
    clear.title=t('remove')+' · '+name;clear.setAttribute('aria-label',clear.title);
    clear.textContent='×';clear.onclick=()=>removeFiles(items,d.day);
    wrapper.append(clear);
   }
   fragment.append(wrapper);
  }
  grid.append(fragment);
 }
 back.onclick=()=>{
  if(busy||!live()||pending.length&&!window.confirm(t('leave')))return;
  const previous=selected;
  pending=[];selected=null;date.value='';
  tell();renderArchive();controls();
  focusDay(previous);
 };
 function renderFiles(){
  const daily=dayFiles(selected);
  list.replaceChildren();
  if(!daily.length){const p=document.createElement('p');p.className='mn-empty';p.textContent=t('empty');list.append(p);return}
  for(const item of daily){
   const el=document.createElement('article');el.className='mn-record';
   const label=dayTitle(item.day);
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
    }):removeFiles([item]);
   }
   list.append(el);
  }
 }
 async function refresh(){
  const data=await rpc('list');
  if(!Array.isArray(data.files))throw Error('Invalid listing');
  status=data.status;
  files=data.files.map(item=>unpack(item,id)).sort((a,b)=>a.mode.localeCompare(b.mode)||a.day-b.day||String(b.created_at).localeCompare(String(a.created_at)));
  if(!mode.options.length){
   groups=app.progressSections().filter(g=>modes.includes(modeOf(g.tab))&&(!data.kind||modeOf(g.tab)===data.kind));
   if(!groups.length&&modes.includes(data.kind))groups=[{tab:data.kind,days:[]}];
   for(const file of files)if(!groups.some(g=>modeOf(g.tab)===file.mode))groups.push({tab:file.mode,days:[]});
   if(!groups.length)throw Error('Missing assessment');
   for(const g of groups)mode.add(new Option(t(modeOf(g.tab)),modeOf(g.tab)));
   find('.mn-mode').hidden=groups.length===1;
   window.BAMCO_DROPDOWNS?.(find('.mn-mode'));
  }
  ready=true;
  pending=pending.filter(p=>!files.some(f=>f.path===p.path&&f.size===p.file.size));
  renderArchive();
 }
 mode.onchange=()=>{if(selected===null){quickDay=null;tell();renderArchive()}};
 date.oninput=()=>{
  const at=date.selectionStart,next=visible(date.value);
  if(date.value!==next){date.value=next;date.setSelectionRange(at,at)}
 };
 function selectFiles(batch,d=null){
  if(!batch.length||busy||!writable()||(!d&&selected===null))return;
  const items=[];
  for(const file of batch){
   const name=safeLeaf(file.name),ext=name.split('.').pop().toLowerCase();
   if(!name.includes('.')||!Object.hasOwn(mime,ext)||!file.size||file.size>20971520||new TextEncoder().encode(name).length>510){
    tell(t('invalidFile')+' '+file.name,true);return;
   }
   items.push({file,name,ext});
  }
  pending.push(...items);tell();controls();
  if(d)send(d);
 }
 picker.onchange=()=>{
  const batch=[...picker.files],d=quickDay;
  quickDay=null;picker.value='';selectFiles(batch,d);
 };
 picker.oncancel=()=>{quickDay=null};
 find('[data-minutes-pick]').onclick=()=>picker.click();
 find('[data-minutes-clear]').onclick=()=>{pending=[];tell();controls()};
 target.ondragover=e=>{e.preventDefault();target.classList.add('mn-over')};
 target.ondragleave=()=>target.classList.remove('mn-over');
 target.ondrop=e=>{e.preventDefault();target.classList.remove('mn-over');selectFiles([...e.dataTransfer.files])};
 upload.onclick=()=>send();
 function send(d){
  if(!pending.length||!writable()||busy)return;
  const dayNo=d?.day||selected;
  if(!dayNo||!calendar().has(dayNo))return;
  const when=dateKey(d?d.date:date.value);if(!when){tell(t('invalidDate'),true);date.focus();return}
  const folder=[id,mode.value,dayNo,when].join('/');
  run(async()=>{
   // Retry only files not already saved if the previous listing timed out.
   if(pending.some(p=>p.path))await refresh();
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
   selected=null;date.value='';renderArchive();
   tell(t('success'));
  },'partial').then(()=>{
   if(!live())return;
   if(pending.length){if(d)openForm(d);return}
   focusDay(dayNo);
  });
 }
 async function fetchFile(item){
  if(!live())throw Error('Closed');
  const blob=await portal.minuteFile(item.path,{method:'GET',signal});
  if(!live()||blob.size!==item.size)throw Error('Missing file');
  return blob;
 }
 async function downloadZip(items,name){
  tell(t('packing'));
  const blob=await window.BAMCO_MINUTES_ZIP.create(items,fetchFile,(done,total)=>{if(live())tell(t('packing')+' '+num(done)+' / '+num(total))});
  if(live()){download(blob,name+'.zip');tell()}
 }
 function downloadDay(day){
  const items=dayFiles(day);
  if(!items.length)return;
  run(async()=>{
   if(items.length>1)return downloadZip(items,[row.title||'BAMCO',t(mode.value),dayTitle(day)].join(' - '));
   tell(t('receiving'));const blob=await fetchFile(items[0]);
   if(live()){download(blob,items[0].filename);tell()}
  },items.length>1?'zipFail':'failure');
 }
 function removeFiles(items,day){
  const allowed=items.filter(item=>item.can_delete);
  if(!writable()||busy||!allowed.length||find('#mnDeleteDialog'))return;
  const first=allowed[0],entry=calendar().get(first.day);
  const box=document.createElement('dialog');
  box.id='mnDeleteDialog';box.setAttribute('role','alertdialog');
  box.setAttribute('aria-labelledby','mnDeleteTitle');
  box.setAttribute('aria-describedby','mnDeleteScope mnDeletePrompt mnDeleteNote');
  box.innerHTML=`
   <div class="mn-warning-art" aria-hidden="true">${folderArt(false)}<span>!</span></div>
   <h3 id="mnDeleteTitle">${t('deleteTitle')}</h3>
   <div id="mnDeleteScope"></div>
   <p id="mnDeletePrompt">${t(allowed.length===1?'confirm':'confirmDay')}</p>
   <ul class="mn-delete-list"></ul>
   <p id="mnDeleteNote" ${allowed.length===items.length?'hidden':''}>${t('protected')}</p>
   <div class="mn-delete-actions">
    <button type="button" data-mn-cancel autofocus>${t('cancel')}</button>
    <button type="button" data-mn-confirm>${t(allowed.length===1?'deleteFile':'deleteFiles')}</button>
   </div>`;
  const scope=box.querySelector('#mnDeleteScope');
  for(const value of [t(first.mode),dayTitle(first.day),entry?.date,fileCount(allowed.length)].filter(Boolean)){
   const part=document.createElement('bdi');
   part.textContent=value;
   if(value===entry?.date)part.dir='ltr';
   scope.append(part);
  }
  const names=box.querySelector('ul');
  for(const item of allowed){
   const li=document.createElement('li'),filename=document.createElement('bdi');
   li.innerHTML=icon('file');filename.textContent=item.filename;
   li.append(filename);names.append(li);
  }
  const cancel=box.querySelector('[data-mn-cancel]');
  const dismiss=()=>{
   if(box.open)box.close();
   box.remove();
  };
  box.onclose=()=>box.remove();
  box.oncancel=e=>{e.preventDefault();dismiss()};
  cancel.onclick=dismiss;
  box.onclick=e=>{
   if(e.target!==box)return;
   const r=box.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();
  };
  box.querySelector('[data-mn-confirm]').onclick=()=>{
   if(!box.open||!box.isConnected||!writable()||busy||first.mode!==mode.value)return;
   dismiss();
   deleteFiles(allowed,day);
  };
  page.append(box);box.showModal();cancel.focus({preventScroll:true});
 }
 function deleteFiles(allowed,day){
  run(async()=>{
   try{
    for(const item of allowed){
     if(!writable())throw Error('Closed');
     await portal.minuteFile(item.path,{method:'DELETE',signal});
    }
   }finally{if(live())await refresh()}
   if(allowed.some(item=>files.some(f=>f.path===item.path)))throw Error('Delete not confirmed');
   tell(t('deleted'));
  }).then(()=>{if(day&&live())focusDay(day)});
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
  await downloadZip(files,(row.title||'BAMCO')+' - '+t('title'));
 },'zipFail');
 const load=()=>run(async()=>{tell(t('loading'));await refresh();tell()});

 // Preserve draft files, upload paths and the selected date when switching languages.
 active.translate=()=>{
  find('#mnDeleteDialog [data-mn-cancel]')?.click();
  page.dir=lang()==='fa'?'rtl':'ltr';
  for(const node of all('[data-mn-label]'))node.textContent=t(node.dataset.mnLabel);
  find('.mn-templates').setAttribute('aria-label',t('templates'));
  for(const b of all('[data-minutes-template]')){
   const [key,ext]=b.dataset.minutesTemplate.split('.');
   b.setAttribute('aria-label',t(key==='minutes'?'blank':'full')+' '+ext);
  }
  zip.textContent=t('zip');
  const retry=find('[data-minutes-retry]');if(retry)retry.textContent=t('retry');
  date.placeholder=visible('1405/09/28');
  date.value=visible(digits(date.value));
  for(const option of mode.options)option.textContent=t(option.value);
  if(ready)renderArchive();
  controls();
 };
 active.hasPending=()=>pending.length>0;
 host.append(page);load();
}
document.addEventListener('bamco:before-tool-leave',event=>{
 if(!event.defaultPrevented&&active?.hasPending()&&!window.confirm(t('leave')))event.preventDefault();
});
window.addEventListener('beforeunload',event=>{
 if(active?.hasPending()){event.preventDefault();event.returnValue=''}
});
document.addEventListener('bamco:render',sync);
document.addEventListener('bamco:assessment-close',reset);
document.addEventListener('bamco:session-expired',reset);
document.addEventListener('bamco:language',()=>active?.translate());
sync();
})();
