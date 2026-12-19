(()=>{
'use strict';
const app=window.BAMCO_ASSESSMENT;
const trigger=document.createElement('button');
trigger.id='caseProgress';trigger.type='button';trigger.className='secondary';trigger.hidden=true;
trigger.setAttribute('aria-haspopup','dialog');
trigger.appendChild(document.createElement('span'));
document.getElementById('assessmentTabActions').before(trigger);
const words={
 title:['کنترل پیشرفت','Progress check','进度检查'],close:['بستن','Close','关闭'],
 drive:['قابلیت رانندگی','Drivability','驾驶性能'],durability:['دوام','Durability','耐久性'],
 comprehensive:['ارزیابی جامع','Comprehensive assessment','综合评估'],supplementary:['ارزیابی استاتیک','Static assessment','静态评估'],
 day:['روز','Day','天'],phase:['فاز','Phase','阶段'],scoring:['امتیازدهی','Scoring','评分'],
 report:['گزارش پیمایش روز','Daily trip report','每日行驶报告'],checks:['چک‌لیست پیش از پیمایش','Pre-drive checklist','行驶前检查'],
 scores:['امتیازدهی روز','Daily scoring','每日评分'],empty:['ثبت نشده','Not recorded','未记录'],draft:['پیش‌نویس','Draft','草稿'],
 unsaved:['ذخیره نشده','Unsaved','未保存'],complete:['تکمیل شده','Complete','已完成'],remaining:['فقط روزهای ناقص','Incomplete days only','仅未完成日期'],
 done:['روزهای کامل','Complete days','已完成天数'],count:['پرسش‌های پاسخ‌داده‌شده','Answered questions','已答问题'],none:['موردی برای نمایش وجود ندارد.','No items to show.','暂无数据。']
};
const locale=()=>window.BAMCO_I18N?.language||'fa';
const t=k=>words[k][['fa','en','zh'].indexOf(locale())]||words[k][0];
const n=v=>v.toLocaleString(locale()==='fa'?'fa-IR':'en-US');
const ratio=(a,b)=>'<bdi dir="ltr">'+n(a)+' / '+n(b)+'</bdi>';
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let dialog;
function label(){trigger.lastChild.textContent=t('title')}
label();
new MutationObserver(label).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
const finished=s=>!s||!s.total||s.answered===s.total&&!s.draft;
const ready=d=>d.report==='complete'&&finished(d.check)&&finished(d.scores);
function progress(s){
 if(!s?.total)return '<span class="cp-na">—</span>';
 const percent=s.answered===s.total?100:Math.min(99,Math.round(s.answered*100/s.total));
 return `<div class="cp-meter" data-state="${s.answered===s.total?'complete':s.answered?'draft':'empty'}">
  <span>${ratio(s.answered,s.total)}<b>${n(percent)}${locale()==='fa'?'٪':'%'}</b></span>
  <progress max="${s.total}" value="${s.answered}" aria-label="${n(percent)}%"></progress>
  ${s.draft?'<small>'+t('unsaved')+'</small>':''}</div>`;
}
function section(group){
 const {tab,days,scores}=group;
 const check=days.some(d=>d.check),daily=tab==='drive'||days.some(d=>d.scores);
 const totals=[...scores,...days.map(d=>d.scores)].filter(Boolean);
 const sum=key=>totals.reduce((x,v)=>x+v[key],0);
 const total=sum('total'),done=days.filter(ready).length;
 const summary=`<div class="cp-summary"><h3>${t(tab)}</h3>
  ${days.length?' <span>'+t('done')+' '+ratio(done,days.length)+'</span>':''}
  ${total?' <span>'+t('count')+' '+ratio(sum('answered'),total)+'</span>':''}</div>`;
 const groups=scores.length?'<div class="cp-groups">'+scores.map(s=>'<article><strong>'+t('scoring')+(s.phase?' · '+t('phase')+' '+n(s.phase):'')+'</strong>'+progress(s)+'</article>').join('')+'</div>':'';
 if(!days.length)return summary+groups;
 const headers=['day','report',...check?['checks']:[],...daily?['scores']:[]];
 const rows=days.map(d=>{
  const subtitle=[d.date,d.route].filter(Boolean).join(' · ');
  return `<tr data-day-progress="${d.day}" data-done="${ready(d)}">
   <th scope="row">${t('day')} ${n(d.day)}${d.phase?' · '+t('phase')+' '+n(d.phase):''}
    ${subtitle?'<small>'+safe(subtitle)+'</small>':''}</th>
   <td data-label="${t('report')}"><span class="cp-badge" data-state="${d.report}">${t(d.report)}</span></td>
   ${check?'<td data-label="'+t('checks')+'">'+progress(d.check)+'</td>':''}
   ${daily?'<td data-label="'+t('scores')+'">'+progress(d.scores)+'</td>':''}</tr>`;
 }).join('');
 return summary+groups+'<table><thead><tr>'+headers.map(key=>'<th scope="col">'+t(key)+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table>';
}
function dismiss(){dialog?.remove();dialog=null}
function available(){
 return document.body.dataset.view==='modules'&&Boolean(window.BAMCO_CASES?.current?.()?.id)&&
  !document.getElementById('moduleLanding').classList.contains('hidden')&&app.canCheckProgress();
}
trigger.onclick=()=>{
 if(trigger.hidden||!available())return;
 dismiss();
 const groups=app.progressSections();
 dialog=document.createElement('dialog');
 dialog.id='caseProgressDialog';dialog.setAttribute('aria-labelledby','cpTitle');
 const filter=groups.some(g=>g.days.length)?'<label><input type="checkbox" id="cpRemaining">'+t('remaining')+'</label>':'';
 dialog.innerHTML=`<header><h2 id="cpTitle">${t('title')}</h2>${filter}<button type="button" aria-label="${t('close')}" autofocus>×</button></header>
  <div class="cp-body">${groups.map(g=>'<section data-progress-tab="'+g.tab+'">'+section(g)+'</section>').join('')}<p ${groups.length?'hidden':''}>${t('none')}</p></div>`;
 const only=dialog.querySelector('#cpRemaining');
 if(only)only.onchange=()=>{
  const rows=dialog.querySelectorAll('tr[data-done]');
  for(const row of rows)row.hidden=only.checked&&row.dataset.done==='true';
  for(const section of dialog.querySelectorAll('section'))section.hidden=only.checked&&!section.querySelector('tr[data-done=false]');
  dialog.querySelector('p').hidden=!!dialog.querySelector('section:not([hidden])');
  dialog.querySelector('.cp-body').scrollTop=0;
 };
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=event=>{if(event.target===dialog)dismiss()};
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 document.body.append(dialog);dialog.showModal();
};
function reset(){dismiss();trigger.hidden=true}
document.addEventListener('bamco:assessment-close',reset);
document.addEventListener('bamco:session-expired',reset);
function sync(){
 dismiss();
 trigger.hidden=!available();
}
document.addEventListener('bamco:render',sync);
sync();
})();
