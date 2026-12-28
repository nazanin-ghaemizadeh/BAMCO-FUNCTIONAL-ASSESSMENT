(()=>{
'use strict';
const app=window.BAMCO_ASSESSMENT;
const labels={
 note:['نظر ارزیاب','Evaluator comment','评价意见'],addNote:['نظر خود را بنویسید…','Add a comment…','填写评价意见…'],
 drive:['قابلیت رانندگی','Drivability','驾驶性能'],durability:['دوام','Durability','耐久性'],
 comprehensive:['ارزیابی جامع','Comprehensive assessment','综合评估'],supplementary:['ارزیابی استاتیک','Static assessment','静态评估'],
 find:['جستجوی آزمون، مسیر یا یادداشت','Search tests, routes or notes','搜索测试、路线或备注'],
 day:['روز','Day','第'],phase:['فاز','Phase','阶段'],periods:['همه نوبت‌ها','All occurrences','全部场次'],
 categories:['شاخص‌های ارزیابی','Assessment criteria','评估指标'],response:['وضعیت پاسخ','Response status','作答状态'],
 criteria:['همه شاخص‌ها','All criteria','所有指标'],modes:['همه بخش‌ها','All sections','所有部分'],
 all:['همه','All','全部'],answered:['پاسخ‌داده‌شده','Answered','已作答'],open:['بدون پاسخ','Unanswered','未作答'],
 removed:['حذف‌شده‌ها','Excluded','已排除'],undo:['بازگردانی','Restore','恢复'],
 empty:['موردی پیدا نشد','No matching questions','未找到匹配的问题'],score:['امتیاز','Score','评分'],
 clear:['پاک کردن نمره','Clear score','清除评分'],photo:['تصویر آزمون','Test photo','测试照片'],
 page:['صفحه','Page','页码'],prev:['قبلی','Previous','上一页'],next:['بعدی','Next','下一页'],
 mileage:['در انتظار ثبت پیمایش','Mileage required','需先记录里程'],
 exclude:['حذف این نوبت از ارزیابی','Exclude this occurrence','排除本次评估'],
 warning:['این نوبت از ارزیابی حذف شود؟','Exclude this occurrence?','确认排除本次评估？'],
 detail:['فقط همین نوبت از فهرست سؤال‌ها، نمره و درصد پیشرفت کنار گذاشته می‌شود.','Only this occurrence will be removed from the list, score and progress calculation.','仅从问题列表、评分和进度统计中排除本次记录。'],
 confirm:['حذف این نوبت','Exclude occurrence','排除本次'],cancel:['انصراف','Cancel','取消'],
 failed:['ذخیره انجام نشد','Could not save','保存失败'],
 history:['سوابق سؤالات خارج‌شده از ارزیابی','Questions no longer in scope','已移出评估的问题记录'],
 historyHint:['این سوابق محفوظ‌اند و در امتیاز و پیشرفت فعلی اثری ندارند.','These records are retained and do not count toward the current score or progress.','以下记录仅供查阅，不计入当前评分和进度。'],
 historyReason:['علت خروج','Reason','移出原因'],
 historyUnknown:['سؤال در بانک فعلی یافت نشد','Question missing from the current bank','当前题库中无此问题'],
 historyInactive:['سؤال غیرفعال شده است','Question deactivated','问题已停用'],
 historyVehicle:['مشخصات خودرو با شرایط سؤال مطابقت ندارد','Vehicle outside the question’s scope','车辆规格不符合问题的适用条件'],
 historyMode:['سؤال در این نوع آزمون کاربرد ندارد','Question outside this assessment type','问题不适用于此评估类型'],
 historyDay:['سؤال برای این روز برنامه‌ریزی نشده است','Question not scheduled for this day','当天未安排此问题'],
 historyPhase:['سؤال به این فاز اختصاص ندارد','Question not scheduled for this phase','此阶段未安排该问题'],
 historyEquipment:['خودرو تجهیز مورد نیاز را ندارد','Required equipment not fitted','车辆未配备所需设备'],
 historyReplaced:['مفهوم سؤال تغییر کرده است','Question meaning changed','问题含义已更改']
};
const locale=()=>window.BAMCO_I18N?.language||'fa';
const t=k=>labels[k][['fa','en','zh'].indexOf(locale())]||labels[k][0];
const number=x=>x.toLocaleString(locale()==='fa'?'fa-IR':'en-US');
const tr=x=>window.BAMCO_I18N?.text(x)||x||'';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=r=>r.custom||r.test.id.startsWith('CUSTOM-')?(window.BAMCO_COMMENTS?.reviewed?.(r.test.name,locale())??r.test.name):tr(r.test.name);
const period=r=>r.phase?(locale()==='zh'?'第'+number(r.phase)+'阶段':t('phase')+' '+number(r.phase)):r.day?(locale()==='zh'?'第'+number(r.day)+'天':t('day')+' '+number(r.day)):'';
const digits=value=>locale()==='fa'?(window.BAMCO_I18N?.displayDigits?.(value)??value):(window.BAMCO_I18N?.formatDigits?.(value)??value);
const location=r=>[t(r.tab),period(r),digits(r.date),digits(tr(r.route))].filter(Boolean).join(' · ');
const textKey=value=>String(value).toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,d=>d.charCodeAt(0)-1776).replace(/[\s\u200c]+/g,'');
const card=document.getElementById('caseReview');
let panel,warning,context;
function exclusionDialog(html){
 const el=document.createElement('dialog');
 el.id='frWarning';el.className='fr-dialog';el.setAttribute('data-no-translate','');
 el.setAttribute('aria-labelledby','frWarningTitle');
 el.setAttribute('role','alertdialog');
 el.innerHTML=html;document.body.appendChild(el);
 if(el.showModal)el.showModal();else el.setAttribute('open','');
 el.addEventListener('click',e=>{if(e.target===el){
  const b=el.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)el.close();
 }});
 return el;
}
function confirmExclusion(row,ctx,done){
 if(warning||ctx.readOnly||!ctx.valid()||row.excluded)return;
 const box=warning=exclusionDialog(`
  <div class="fr-warn-symbol" aria-hidden="true">!</div>
  <h2 id="frWarningTitle">${t('warning')}</h2>
  <div class="fr-confirm-test"><small>${esc(location(row))}</small><strong>${esc(name(row))}</strong></div>
  <p>${t('detail')}</p><footer><button type="button" class="secondary" data-fr-cancel autofocus>${t('cancel')}</button>
  <button type="button" data-fr-confirm>${t('confirm')}</button></footer>`);
 box.onclose=()=>{box.remove();if(warning===box)warning=null};
 box.querySelector('[data-fr-cancel]').onclick=()=>box.close();
 box.querySelector('[data-fr-confirm]').onclick=()=>{
  if(!ctx.valid()){box.close();return}
  if(!ctx.setExcluded(row,true)){box.querySelector('p').textContent=t('failed');return}
  box.close();done();
 };
}
function filter(key,title,values){
 const options=[...new Set(values.filter(Boolean))];
 if(!options.length)return '';
 return `<select data-fr-filter="${key}" aria-label="${t(title)}"><option value="">${t(title)}</option>${options.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')}</select>`;
}
// Keep historical occurrences separate from the editable rows and their counters.
function historySection(records){
 if(!records?.length)return '';
 const reasons={inactive:'historyInactive',vehicle:'historyVehicle',mode:'historyMode',day:'historyDay',
  phase:'historyPhase',equipment:'historyEquipment',replaced:'historyReplaced'};
 const items=records.map(r=>{
  const reason=Object.hasOwn(reasons,r.reason)?reasons[r.reason]:'historyUnknown';
  const section=[labels[r.tab]?t(r.tab):'',period(r)].filter(Boolean).join(' · ');
  const score=Number(r.score);
  return `<li>
   <div class="fr-history-meta"><span>${esc(section)}</span><strong>${score>=1&&score<=10?t('score')+' '+number(score):t('open')}</strong></div>
   <bdi>${esc(r.name?tr(r.name):r.id)}</bdi>
   <div class="fr-history-reason"><b>${t('historyReason')}</b> ${t(reason)}</div>
   ${r.note?`<p class="report-user-text" data-local-comment dir="auto">${esc(r.note)}</p>`:''}
  </li>`;
 }).join('');
 return `<details class="fr-history" hidden data-no-translate>
  <summary><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6M12 7v5l3 2"/></svg>
   <span>${t('history')}</span><b>${number(records.length)}</b></summary>
  <p>${t('historyHint')}</p><ul>${items}</ul>
 </details>`;
}
function openReview(){
 if(panel)return;
 const ctx=app.reviewContext();
 if(!ctx.tabs.length)return;
 context=ctx;
 const rows=ctx.rows(),size=20;
 const searchKey=r=>textKey([name(r),tr(r.cat),tr(r.sub),r.note,window.BAMCO_COMMENTS?.reviewed?.(r.note,locale()),location(r)].join(' '));
 rows.forEach((r,index)=>{
  r.index=index;r.cat=tr(r.test.cat);r.sub=tr(r.test.sub);r.period=period(r);r.section=t(r.tab);
  r.search=searchKey(r);
 });
 const categories=app.questionFilters.orderedCategories(new Set(rows.map(row=>row.test.cat)));
 const categorySources=new Map(categories.map(cat=>[tr(cat),cat]));
 const catFilter=filter('cat','criteria',[...categorySources.keys()]);
 const dlg=panel=document.createElement('section');
 dlg.id='frReview';dlg.className='fr-dialog';dlg.setAttribute('aria-labelledby','pageTitle');
 dlg.innerHTML=`
  <span class="fr-sync" role="status"></span>
  ${catFilter?`<aside class="surface sidebar fr-sidebar"><h3>${t('categories')}</h3><div class="fr-categories"></div></aside>`:''}
  <div class="fr-content">
  <div class="fr-filters comprehensive-filters question-filters">
   <div class="fr-tabs question-status" role="group" aria-label="${t('response')}"></div>
   <div class="fr-fields">
    <input type="search" aria-label="${t('find')}" placeholder="${t('find')}">
    ${ctx.tabs.length>1?filter('section','modes',rows.map(r=>r.section)):''}
    ${catFilter?`<div class="fr-cat-filter">${catFilter}</div>`:''}
    ${filter('period','periods',rows.map(r=>r.period))}
    ${ctx.tabs.includes('comprehensive')?`<select data-fr-filter="score" aria-label="${t('score')}">${app.questionFilters.scoreOptions('',tr)}</select>`:''}
   </div>
  </div>
  <div class="fr-items"></div>
  <footer><button type="button" class="secondary" data-fr-prev>${t('prev')}</button>
   <select data-fr-page aria-label="${t('page')}"></select><button type="button" class="secondary" data-fr-next>${t('next')}</button></footer>
   ${historySection(ctx.history?.(rows))}</div>`;
 document.getElementById('caseToolPage').append(dlg);
 const $=q=>dlg.querySelector(q),list=$('.fr-items'),tabs=$('.fr-tabs');
 const scoreFilter=$('[data-fr-filter="score"]'),category=$('[data-fr-filter="cat"]');
 // The desktop sidebar and compact dropdown control one filter.
 const categoryList=$('.fr-categories');
 if(categoryList)categoryList.innerHTML=Array.from(category.options,(item,index)=>
  `<button type="button" class="cat-item" data-fr-category="${index}">${app.questionFilters.categoryContents(categorySources.get(item.value),item.textContent)}</button>`).join('');
 function updateCategories(filtered){
  if(!categoryList)return;
  const counts=new Map();
  for(const row of filtered)counts.set(row.cat,(counts.get(row.cat)||0)+1);
  [...categoryList.children].forEach((item,i)=>{
   const selected=category.selectedIndex===i;
   item.classList.toggle('active',selected);
   item.setAttribute('aria-pressed',String(selected));
   item.querySelector('.cat-count').textContent=number(i?(counts.get(category.options[i].value)||0):filtered.length);
  });
 }
 let status='all',page=0;
 function card(r){
  const editable=!ctx.readOnly&&!r.excluded;
  const action=ctx.readOnly?'':r.excluded?`<button type="button" class="secondary" data-fr-undo>${t('undo')}</button>`:
    `<button type="button" class="question-exclude" data-fr-remove title="${t('exclude')}" aria-label="${t('exclude')}">×</button>`;
  const conditions=app.questionConditions(r.test,r.tab).map(([label,value])=>
   `<div><dt>${esc(tr(label))}</dt><dd>${esc(digits(r.custom||r.test.id.startsWith('CUSTOM-')?(window.BAMCO_COMMENTS?.reviewed?.(value,locale())??value):tr(value)))}</dd></div>`).join('');
  const selected=app.scoreScale.find(choice=>choice.value===r.score);
  const rating=editable&&!r.blocked?`<div class="fr-scale scores" role="group" aria-label="${t('score')}">
   ${app.scoreScale.map(({value,label,style})=>`<button type="button" data-fr-score="${value}" class="score${r.score===value?' selected':''}" aria-pressed="${r.score===value}" style="${style}"><strong>${number(value)}</strong><small>${esc(tr(label))}</small></button>`).join('')}
   </div>`:'';
  const picture=typeof r.photo==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(r.photo);
  const evidence=editable||r.note||picture?`<details class="assessment-attachment fr-evidence" ${r.note||picture?'open':''}>
      <summary><span class="attachment-plus" aria-hidden="true">+</span>${t('note')}${picture?' · '+t('photo'):''}</summary>
      <div class="note-wrap fr-note">${picture?`<img loading="lazy" src="${r.photo}" alt="${t('photo')}">`:''}${editable?
       `<textarea rows="2" dir="${locale()==='fa'?'rtl':'ltr'}" data-fr-note aria-label="${t('note')}" placeholder="${t('addNote')}">${esc(r.note)}</textarea>`:
       `<span class="report-user-text" data-local-comment dir="auto">${esc(r.note)}</span>`}</div>
    </details>`:'';
  return `<article data-fr-row="${r.index}" class="question${r.excluded?' fr-muted':''}">
    <div class="question-head">
     <div><div class="test-hierarchy fr-meta"><b>${esc(location(r))}</b>
      ${r.cat?`<span>${esc(tr('شاخص'))}: ${esc(r.cat)}</span>`:''}
      ${r.sub?`<span>${esc(tr('زیرشاخص'))}: ${esc(r.sub)}</span>`:''}</div>
      <h3 dir="auto">${esc(name(r))}</h3>
     </div>${action}
    </div>
    ${conditions?`<dl class="test-conditions">${conditions}</dl>`:''}
    ${rating||`<div class="fr-score-summary"><strong style="${selected?.style||''}">${r.score?t('score')+' '+number(r.score):t('open')}${selected?' · '+esc(tr(selected.label)):''}</strong>
       ${r.blocked&&!r.excluded?`<span>${t('mileage')}</span>`:''}</div>`}
    <div class="fr-answer">${evidence}
     ${rating&&r.score?`<button type="button" data-fr-clear>${t('clear')}</button>`:''}</div>
   </article>`;
 }
 let pendingNote,timer;
 function flushNote(){
  clearTimeout(timer);
  if(!pendingNote)return;
  const {row,value}=pendingNote;
  pendingNote=null;
  if(row.note===value||!ctx.valid())return;
  if(!ctx.setNote(row,value)){pendingNote={row,value};$('.fr-sync').textContent=t('failed');return false}
  row.search=searchKey(row);
 }
 dlg.savePendingNote=flushNote;
 list.addEventListener('input',e=>{
  if(!e.target.matches('[data-fr-note]'))return;
  const row=rows[e.target.closest('[data-fr-row]').dataset.frRow];
  if(pendingNote&&pendingNote.row!==row)flushNote();
  pendingNote={row,value:e.target.value};
  clearTimeout(timer);timer=setTimeout(flushNote,500);
 });
 list.addEventListener('focusout',flushNote);
 function draw(reset=false){
  flushNote();
  if(reset)page=0;
  const q=textKey($('input').value),filters=[...dlg.querySelectorAll('[data-fr-filter]')].filter(s=>s!==scoreFilter&&s!==category&&s.value);
  const matches=rows.filter(r=>(!q||r.search.includes(q))&&filters.every(s=>r[s.dataset.frFilter]===s.value));
  const groups=app.questionFilters.groups(matches,scoreFilter?.value);
  if(categoryList)updateCategories(groups[status]);
  if(category?.value)for(const key of Object.keys(groups))groups[key]=groups[key].filter(r=>r.cat===category.value);
  tabs.innerHTML=Object.entries(groups).map(([key,items])=>`<button type="button" data-fr-status="${key}" aria-pressed="${status===key}">${t(key)} <b>${number(items.length)}</b></button>`).join('');
  const history=$('.fr-history');
  if(history){history.hidden=status!=='removed';if(history.hidden)history.open=false;}
  const selected=groups[status],total=Math.max(1,Math.ceil(selected.length/size));
  page=Math.min(total-1,Math.max(page,0));
  const scroll=reset?0:list.scrollTop;
  list.innerHTML=selected.slice(page*size,(page+1)*size).map(card).join('')||`<div class="fr-empty">${t('empty')}</div>`;
  list.scrollTop=scroll;
  $('footer').hidden=total===1;
  const picker=$('[data-fr-page]');
  if(picker.options.length!==total)picker.innerHTML=Array.from({length:total},(_,i)=>{
   const label=locale()==='fa'?'صفحه '+number(i+1)+' از '+number(total):locale()==='zh'?'第'+number(i+1)+'页 / 共'+number(total)+'页':'Page '+number(i+1)+' of '+number(total);
   return `<option value="${i}">${label}</option>`;
  }).join('');
  picker.selectedIndex=page;
  window.BAMCO_DROPDOWNS?.($('footer'));
  $('[data-fr-prev]').disabled=page===0;$('[data-fr-next]').disabled=page>=total-1;
 }
 function scrollToList(){
  dlg.scrollIntoView?.({block:'start',behavior:'instant'});
 }
 $('input').oninput=()=>draw(true);
 dlg.onchange=e=>{
  if(e.target===scoreFilter&&scoreFilter.value&&status==='open')status='answered';
  if(e.target.matches('[data-fr-filter]'))draw(true);
  if(e.target.matches('[data-fr-page]')){page=Number(e.target.value);list.scrollTop=0;draw();scrollToList()}
 };
 dlg.onclick=e=>{
  const btn=e.target.closest('button');
  if(!btn||!context?.valid())return;
  flushNote();
  if(btn.hasAttribute('data-fr-category')){
   category.selectedIndex=Number(btn.dataset.frCategory);
   window.BAMCO_DROPDOWNS?.(category);
   draw(true);scrollToList();return;
  }
  if(btn.dataset.frStatus){
   status=btn.dataset.frStatus;
   if(status==='open'&&scoreFilter){scoreFilter.value='';window.BAMCO_DROPDOWNS?.(scoreFilter)}
   draw(true);$('[data-fr-status="'+status+'"]').focus();return;
  }
  if(btn.matches('[data-fr-prev],[data-fr-next]')){page+=btn.hasAttribute('data-fr-prev')?-1:1;list.scrollTop=0;draw();scrollToList();return}
  const index=btn.closest('[data-fr-row]')?.dataset.frRow,r=rows[index];
  if(!r||ctx.readOnly)return;
  function refresh(){
   draw();
   $('[data-fr-row="'+index+'"] [data-fr-score="'+(r.score||1)+'"]')?.focus({preventScroll:true});
  }
  if(btn.hasAttribute('data-fr-remove'))return confirmExclusion(r,ctx,refresh);
  if(btn.hasAttribute('data-fr-undo')){if(ctx.setExcluded(r,false))refresh();return}
  if(btn.matches('[data-fr-score],[data-fr-clear]')){
   const score=Number(btn.dataset.frScore)||null;
   if(score!==r.score&&ctx.setScore(r,score))refresh();
  }
 };
 draw(true);
}
function dismiss(){
 warning?.remove();warning=null;
 panel?.remove();panel=context=null;
}
function sync(){
 if(context&&!context.valid())dismiss();
 const inCase=document.body.dataset.view==='modules';
 const reviewing=document.body.dataset.view==='caseReview';
 const allowed=app.reviewContext().tabs.length>0;
 card.hidden=!inCase||!window.BAMCO_CASES?.current?.()?.id||!app.canCheckProgress();
 card.disabled=!allowed;
 if(reviewing&&allowed&&!panel)openReview();
}
document.addEventListener('bamco:before-tool-leave',event=>{
 if(panel?.savePendingNote?.()===false)event.preventDefault();
});
document.addEventListener('bamco:language',()=>{
 if(!panel?.savePendingNote||panel.savePendingNote()===false)return;
 dismiss();sync();
});
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-exclude-test]');
 if(!button||panel)return;
 const ctx=app.reviewContext(),key=app.scoreContext()?.key;
 const row=ctx.rows().find(r=>r.key===key&&r.test.id===button.dataset.excludeTest);
 if(row)confirmExclusion(row,ctx,()=>app.refresh());
});
function reset(){dismiss();card.hidden=true}
document.addEventListener('bamco:assessment-close',reset);
document.addEventListener('bamco:session-expired',reset);
document.addEventListener('bamco:render',sync);
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
sync();
})();
