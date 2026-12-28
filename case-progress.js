(()=>{
'use strict';
const app=window.BAMCO_ASSESSMENT;
const trigger=document.getElementById('caseProgress');
const words={
 excel:['خروجی اکسل','Export to Excel','导出 Excel'],wait:['در حال آماده‌سازی…','Preparing…','正在准备…'],
 workbook:['کنترل پیشرفت','Progress','进度跟踪'],
 allDays:['خروجی همه روزها','Export all days','导出所有日期'],
 failed:['ساخت فایل اکسل انجام نشد. دوباره تلاش کنید.','Could not create the Excel file. Please try again.','生成 Excel 文件失败，请重试。'],
 viewOnly:['دسترسی به این بخش فقط برای مشاهده پیشرفت است.','Progress view only','仅可查看进度'],
 drive:['قابلیت رانندگی','Drivability','驾驶性能'],durability:['دوام','Durability','耐久性'],
 comprehensive:['ارزیابی جامع','Comprehensive assessment','综合评估'],supplementary:['ارزیابی استاتیک','Static assessment','静态评估'],
 day:['روز','Day','天'],phase:['فاز','Phase','阶段'],scoring:['امتیازدهی','Scoring','评分'],
 report:['گزارش پیمایش روز','Daily trip report','每日行驶报告'],checks:['چک‌لیست پیش از پیمایش','Pre-drive checklist','行驶前检查'],
 scores:['امتیازدهی روز','Daily scoring','每日评分'],empty:['ثبت نشده','Not recorded','未记录'],draft:['پیش‌نویس','Draft','草稿'],
 saved:['ذخیره شده','Saved','已保存'],missing:['مورد باقی مانده','required fields left','项待填写'],
 unsaved:['ذخیره نشده','Unsaved','未保存'],complete:['تکمیل شده','Complete','已完成'],remaining:['فقط روزهای ناقص','Incomplete days only','仅未完成日期'],
 done:['روزهای کامل','Complete days','已完成天数'],count:['پرسش‌های پاسخ‌داده‌شده','Answered questions','已答问题'],none:['موردی برای نمایش وجود ندارد.','No items to show.','暂无数据。']
};
const locale=()=>window.BAMCO_I18N?.language||'fa';
const t=k=>words[k][['fa','en','zh'].indexOf(locale())]||words[k][0];
const n=v=>v.toLocaleString(locale()==='fa'?'fa-IR':'en-US');
const ratio=(a,b)=>'<bdi dir="ltr">'+n(a)+' / '+n(b)+'</bdi>';
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cpArt=(()=>{
 const face=(x,y,k=1)=>`<g transform="translate(${x} ${y}) scale(${k})" stroke="none">
  <g fill="#27475b"><ellipse cx="-12" rx="3.1" ry="3.9"/><ellipse cx="12" rx="3.1" ry="3.9"/></g>
  <g fill="#fff"><circle cx="-13" cy="-1.4" r="1"/><circle cx="11" cy="-1.4" r="1"/></g>
  <g fill="#ff96a7"><ellipse cx="-18" cy="5" rx="4.6" ry="2.6"/><ellipse cx="18" cy="5" rx="4.6" ry="2.6"/></g>
  <path d="M-4 3Q0 9 4 3" fill="none" stroke="#27475b" stroke-width="2.7"/></g>`;
 const designs={
  day:`<g stroke="#658ab5">
   <rect x="14" y="18" width="68" height="64" rx="12" fill="#c6e2fc"/>
   <rect x="14" y="16" width="68" height="61" rx="12" fill="#fff"/>
   <path d="M14 35V27Q14 16 26 16H70Q82 16 82 27V35Z" fill="#ffadae" stroke="#d47080"/>
   <path d="M31 10V23M65 10V23" stroke-width="6"/>
   <path d="M26 44H34M44 44H52M62 44H70" stroke="#adcbe9" stroke-width="5"/>
   ${face(48,59,1.08)}</g>`,
  report:`<g transform="rotate(-6 44 48)" stroke="#6688bc">
   <rect x="16" y="13" width="59" height="68" rx="9" fill="#bfddff"/>
   <rect x="23" y="17" width="48" height="59" rx="6" fill="white" stroke-width="2"/>
   <path d="M12 27H22M12 41H22M12 55H22M12 69H22" stroke-width="5"/>
   ${face(46,34,.86)}
   <path d="M32 51H59M32 61H51" stroke="#9bbde2" stroke-width="4.5"/></g>
   <g transform="translate(74 55) rotate(25)" stroke="#b37c3a" stroke-width="2.5">
   <rect x="-7" y="-23" width="14" height="42" rx="2" fill="#ffce74"/>
   <path d="M-7 19H7L0 30Z" fill="#fff4dd"/>
   <path d="M-7-13V-19Q-7-25 0-25T7-19V-13Z" fill="#ffabba"/></g>`,
  check:`<g stroke="#398c7a">
   <rect x="17" y="13" width="62" height="70" rx="10" fill="#91dfc6"/>
   <rect x="23" y="19" width="50" height="58" rx="6" fill="#fafffc" stroke-width="2.4"/>
   <rect x="35" y="8" width="26" height="14" rx="5" stroke="#d79c4c" fill="#ffda88"/>
   <circle cx="48" cy="14.5" r="2.2" fill="white" stroke="none"/>
   ${face(48,36,.88)}
   <path d="M30 53L34 57 40 49M30 66L34 70 40 62" fill="none" stroke="#239978" stroke-width="3.7"/>
   <path d="M47 54H65M47 67H60" stroke="#91bfc1" stroke-width="4"/></g>`,
  scores:`<path d="M34 55L24 81L37 78L43 87L51 58M62 55L72 81L59 78L53 87L45 58" fill="#cfb4f1" stroke="#8667ad"/>
   <path d="M43 13Q48 3 53 13L62 30L80 33Q91 35 83 43L69 56L72 74Q73 82 66 78L48 69L30 78Q23 82 24 74L27 56L13 43Q5 35 16 33L34 30Z" fill="#ffdc79" stroke="#ce8d37"/>
   <path d="M22 39L38 36 47 20" fill="none" stroke="#fff4c2" stroke-width="4"/>
   ${face(48,48,1.1)}`,
  phase:`<g stroke="#8664aa">
   <path d="M36 21H13Q9 48 36 52M60 21H83Q87 48 60 52" fill="none" stroke-width="6"/>
   <path d="M42 54H54L57 74H39Z" fill="#bba0de"/>
   <path d="M22 19H74Q74 63 48 63T22 19Z" fill="#ddc3f6"/>
   <rect x="19" y="12" width="58" height="11" rx="5" fill="#ffda84" stroke="#d49644"/>
   ${face(48,40,.94)}
   <rect x="27" y="72" width="42" height="11" rx="5" fill="#bca0e5"/>
   <path d="M48 56L52 64L61 65L54 72L55 81L48 77L40 81L42 72L35 65L44 64Z" fill="#ffdd86" stroke="#ca8b3b" stroke-width="2.5"/></g>`
 };
 const art={};
 for(const [key,shape] of Object.entries(designs))art[key]=`<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.2">
  <ellipse cx="48" cy="88" rx="30" ry="4" fill="#345576" opacity=".11"/>
  <path d="M11 7Q12 14 18 15Q12 16 11 23Q10 16 4 15Q10 14 11 7" fill="#ffbe58"/>
  <circle cx="84" cy="12" r="3" fill="#f7a3b6"/>
  <path d="M86 66Q87 72 92 73Q87 74 86 80Q85 74 80 73Q85 72 86 66" fill="#8fc8bf"/>
  ${shape}</svg>`;
 return key=>art[key]||'';
})();
const digits=s=>window.BAMCO_I18N?.displayDigits?.(String(s??''))??s;
const ordinal=(key,value)=>locale()==='zh'?'第'+n(value)+t(key):t(key)+' '+n(value);
function subtitleText(value){
 const source=String(value??''),i18n=window.BAMCO_I18N;
 if(locale()==='fa'||!i18n?.text)return digits(source);
 // Translate a known description or an itinerary of known stops. Leave free-form notes intact.
 const table=window.BAMCO_TRANSLATIONS?.[locale()]||{};
 const known=part=>Object.hasOwn(table,i18n.plainHeh?.(part.trim())??part.trim());
 if(known(source)||/^[\d۰-۹٠-٩/ .-]+$/.test(source))return i18n.text(source);
 const parts=source.split(/(\s*[-–—→←/]\s*)/);
 return parts.length>1&&parts.every((part,i)=>i%2||known(part))?
  parts.map(part=>i18n.text(part)).join(''):source;
}
let page,resume;
const finished=s=>!s||!s.total||s.answered===s.total&&!s.draft;
const ready=d=>d.report==='complete'&&finished(d.check)&&finished(d.scores);
const meterState=s=>s.draft?'unsaved':finished(s)?'complete':s.answered?'draft':'empty';
function progress(s){
 if(!s?.total)return '<span class="cp-na">—</span>';
 const percent=s.answered===s.total?100:Math.min(99,Math.round(s.answered*100/s.total));
 const value=n(percent)+(locale()==='fa'?'٪':'%');
 return `<span class="cp-meter" data-state="${meterState(s)}">
  <span>${ratio(s.answered,s.total)}<b>${value}</b></span>
  <progress max="${s.total}" value="${s.answered}" aria-label="${value}"></progress>
  ${s.draft?'<small>'+t('unsaved')+'</small>':''}</span>`;
}
const arrow='<svg class="cp-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 5-5 5 5 5"/></svg>';
function section(group){
 const {tab,days,scores,accessible}=group;
 const totals=[...scores,...days.map(d=>d.scores)].filter(Boolean);
 const sum=key=>totals.reduce((x,v)=>x+v[key],0);
 const total=sum('total'),done=days.filter(ready).length;
 const summary=`<div class="cp-summary"><h3>${t(tab)}</h3>
  ${days.length?'<span>'+t('done')+ratio(done,days.length)+'</span>':''}
  ${total?'<span>'+t('count')+ratio(sum('answered'),total)+'</span>':''}
  ${accessible?'':'<small>'+t('viewOnly')+'</small>'}</div>`;
 function target(action,value,key,title,content,hint=''){
  return `<button type="button" class="cp-link cp-${key}" data-cp-open="${action}" data-cp-value="${value}"
    ${accessible?'':'disabled'} ${hint?'aria-label="'+safe(hint)+'"':''}>
    <span class="cp-art" aria-hidden="true">${cpArt(key)}</span>
    <span class="cp-info"><strong>${title}</strong>${content}</span>${accessible?arrow:''}</button>`;
 }
 const groups=scores.length?'<div class="cp-groups">'+scores.map(s=>{
  const label=t('scoring')+(s.phase?' · '+ordinal('phase',s.phase):'');
  return '<article data-done="'+finished(s)+'">'+target('group',s.phase||0,s.phase?'phase':'scores',label,progress(s))+'</article>';
 }).join('')+'</div>':'';
 const rows=days.map(d=>{
  const day=ordinal('day',d.day)+(d.phase?' · '+ordinal('phase',d.phase):'');
  const subtitle=[d.date,d.route].filter(Boolean).map(v=>'<small dir="auto">'+safe(subtitleText(v))+'</small>').join('');
  const left=d.report==='saved'&&d.missing?.length;
  const detail=left?n(left)+(locale()==='zh'?'':' ')+(left===1&&locale()==='en'?'required field left':t('missing')):'';
  const report='<span class="cp-badge" data-state="'+d.report+'">'+t(d.report)+'</span>'+(detail?'<small>'+detail+'</small>':'');
  const reportLabel=[t(d.report),detail].filter(Boolean).join(' · ');
  const labels=[['report','report',report]];
  if(d.check)labels.push(['check','checks',progress(d.check)]);
  if(d.scores)labels.push(['scores','scores',progress(d.scores)]);
  const links=labels.map(([key,label,content])=>target(key,d.day,key,t(label),content,day+' · '+t(label)+' · '+(key==='report'?reportLabel:n(d[key].answered)+' / '+n(d[key].total)))).join('');
  return `<article class="cp-day-row" data-day-progress="${d.day}" data-done="${ready(d)}" aria-label="${day}">
   ${target('day',d.day,'day',day,subtitle)}${links}</article>`;
 }).join('');
 return summary+groups+rows;
}
function exportAction(id,groups){
 const bar=document.getElementById('assessmentTabActions');
 if(!bar||!groups.some(group=>group.days.length))return;
 const button=document.createElement('button'),status=document.createElement('p');
 button.id='cpExcel';button.type='button';button.className='assessment-action';
 button.dataset.noTranslate='';button.textContent=t('excel');button.title=t('allDays');
 status.setAttribute('role','status');status.hidden=true;status.className='cp-empty';
 page.prepend(status);bar.append(button);
 const active=()=>button.isConnected&&document.body.dataset.view==='caseProgress'&&
  window.BAMCO_CASES?.current?.()?.id===id&&app.canCheckProgress();
 button.addEventListener('click',async()=>{
  if(button.disabled||!active())return;
  button.disabled=true;button.textContent=t('wait');status.hidden=true;
  try{
   const Excel=await window.BAMCO_EXCEL.load();
   if(!active())return;
   const title=window.BAMCO_CASES.current().title||document.getElementById('assessmentName')?.textContent||'BAMCO';
   const book=await window.BAMCO_PROGRESS_EXPORT.buildLocalized(Excel,app.progressSections(),app.reportContext(),{title,language:locale()});
   if(!book.worksheets.length){status.textContent=t('none');status.hidden=false;return}
   const buffer=await book.xlsx.writeBuffer();
   if(active())app.exportFile(buffer,title.replace(/[\\/:*?"<>|]/g,'-').slice(0,100)+' - '+t('workbook')+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }catch{
   if(active()){status.textContent=t('failed');status.hidden=false}
  }finally{
   if(active()){button.disabled=false;button.textContent=t('excel')}
  }
 });
}
function reset(){
 document.getElementById('cpExcel')?.remove();
 page?.remove();page=null;trigger.hidden=true;
}
function sync(){
 const view=document.body.dataset.view;
 const id=window.BAMCO_CASES?.current?.()?.id;
 const allowed=Boolean(id)&&app.canCheckProgress();
 if(!allowed||view==='modules'||resume?.id!==id)resume=null;
 const onlyIncomplete=page?.querySelector('#cpRemaining')?.checked??resume?.filtered;
 reset();
 trigger.hidden=!allowed||view!=='modules';
 if(!allowed||view!=='caseProgress')return;
 const groups=app.progressSections();
 page=document.createElement('section');
 page.id='caseProgressDialog';page.dataset.noTranslate='';page.setAttribute('aria-labelledby','pageTitle');
 const filter=groups.some(g=>g.days.length)?'<label class="cp-filter"><input type="checkbox" id="cpRemaining"><span>'+t('remaining')+'</span></label>':'';
 page.innerHTML='<div class="cp-body">'+groups.map(g=>'<section data-progress-tab="'+g.tab+'">'+section(g)+'</section>').join('')+'<p class="cp-empty" hidden>'+t('none')+'</p></div>';
 document.getElementById('caseToolPage').append(page);
 exportAction(id,groups);
 if(filter)page.querySelector('.cp-summary').insertAdjacentHTML('beforeend',filter);
 const only=page.querySelector('#cpRemaining');
 function filterRows(){
  for(const row of page.querySelectorAll('[data-done]'))row.hidden=!!only?.checked&&row.dataset.done==='true';
  page.querySelector('.cp-body .cp-empty').hidden=!!page.querySelector('[data-done]:not([hidden])');
 }
 if(only){only.checked=!!onlyIncomplete;only.onchange=filterRows}
 filterRows();
 page.addEventListener('click',event=>{
  const button=event.target.closest('button[data-cp-open]');
  if(!button||button.disabled)return;
  const tab=button.closest('[data-progress-tab]').dataset.progressTab;
  const {cpOpen:action,cpValue:value}=button.dataset;
  resume={id,tab,action,value,filtered:only?.checked};
  if(!app.openProgressTarget(tab,action,Number(value)))resume=null;
 });
 if(resume){
  const {tab,action,value}=resume;resume=null;
  const target=page.querySelector(`[data-progress-tab="${tab}"] [data-cp-open="${action}"][data-cp-value="${value}"]`);
  if(target&&!target.closest('[hidden]'))requestAnimationFrame(()=>{
   if(!target.isConnected)return;
   target.focus({preventScroll:true});target.scrollIntoView?.({block:'center',behavior:'instant'});
  });
 }
}
document.addEventListener('bamco:assessment-close',()=>{resume=null;reset()});
document.addEventListener('bamco:session-expired',()=>{resume=null;reset()});
document.addEventListener('bamco:render',sync);
document.addEventListener('bamco:language',sync);
sync();
})();
