(() => {
'use strict';
const panel=document.getElementById('caseTools');
const app=window.BAMCO_ASSESSMENT;
if(!panel||!app)return;

const sparkle=(x,y,s,color='#ffcb69')=>
 '<path transform="translate('+x+' '+y+') scale('+s+')" d="M0 -10Q1 -1 9 0Q1 1 0 10Q-1 1 -9 0Q-1 -1 0 -10" fill="'+color+'" stroke="none"/>';
const face=(x,y,scale=1)=>`
 <g transform="translate(${x} ${y}) scale(${scale})">
  <g stroke="none" fill="#28455a"><ellipse cx="-15" cy="-2" rx="3.1" ry="4"/><ellipse cx="15" cy="-2" rx="3.1" ry="4"/>
   <g fill="#fff"><circle cx="-16" cy="-3.6" r="1.1"/><circle cx="14" cy="-3.6" r="1.1"/></g>
   <g fill="#ff9aa7"><ellipse cx="-22" cy="4" rx="5.4" ry="2.8"/><ellipse cx="22" cy="4" rx="5.4" ry="2.8"/></g>
  </g><path d="M-5 2Q0 9 5 2" fill="none" stroke="#28455a" stroke-width="2.7"/>
 </g>`;
const art={
 caseProgress:`
  <g stroke="#338c80">
   <path d="M44 98C25 98 18 84 21 65A54 54 0 0 1 128 65C131 84 125 98 106 98Z" fill="#86d5c1"/>
   <path d="M44 91C33 91 27 82 29 66A46 46 0 0 1 120 66Q123 91 106 91Z" fill="#f3fffb" stroke-width="2.4"/>
   <g stroke-width="9" fill="none"><path d="M39 62Q41 52 47 46" stroke="#ffafa3"/>
    <path d="M54 39Q61 34 70 33" stroke="#ffd273"/><path d="M80 33Q90 35 96 40" stroke="#9cd5ac"/>
    <path d="M103 47Q108 54 110 62" stroke="#52bba4"/></g>
   <path d="M72 61L98 44L79 67" stroke="#37776e" stroke-width="2" fill="#66b29c"/>
   <circle cx="75" cy="63" r="5.5" fill="#ffd47c" stroke-width="2.5"/>
   ${face(75,78,.97)}
   <circle cx="119" cy="87" r="18" fill="#eaffee" stroke="#399780"/>
   <path d="M111 87l6 6 11-13" stroke-width="5" stroke="#28987f" fill="none"/>
  </g>`,
 caseReview:`
  <g transform="rotate(-7 73 58)" stroke="#916bb6">
   <rect x="34" y="13" width="79" height="90" rx="14" fill="#c6a9e8"/>
   <rect x="40" y="19" width="67" height="78" rx="10" fill="#fffefe" stroke-width="2"/>
   <rect x="56" y="8" width="35" height="16" rx="7" stroke="#d79c4c" fill="#ffda88"/>
   <circle cx="73" cy="15" r="2.4" fill="white" stroke="none"/>
   ${face(73,40,.87)}
   <path d="M50 59l4 4 7-8m-11 20 4 4 7-8" stroke="#4aac8e" fill="none" stroke-width="4"/>
   <path d="M68 60h25M68 76h20" stroke="#c1addf" stroke-width="4"/>
  </g>
  <g stroke="#68549c">
   <path d="M121 85l15 15q5 7-3 9-3 0-5-3l-14-16" fill="#bda5e5"/>
   <circle cx="104" cy="73" r="24" fill="#77cebd" stroke="#3b9188"/>
   <circle cx="104" cy="73" r="18.5" fill="#f4fffe" stroke="none"/>
   <path d="M96 73l6 6 11-13" stroke="#329481" stroke-width="4.3" fill="none"/>
  </g>`,
 expertOpinion:`
  <g stroke="#bd7152">
   <ellipse cx="77" cy="78" rx="37" ry="28" fill="#ffc47b"/>
   <ellipse cx="77" cy="88" rx="24" ry="17" fill="#fff6dc" stroke="none"/>
   <path d="M42 67Q26 77 36 95Q50 91 52 76M112 67Q128 77 118 95Q104 91 102 76" fill="#f6a263"/>
   <path d="M40 43Q33 28 37 15Q51 17 58 24Q77 17 95 24Q103 17 117 15Q120 28 114 43C131 94 23 94 40 43Z" fill="#ffd998"/>
   <path d="M77 40C51 19 29 63 58 70Q77 77 96 70C125 63 103 19 77 40Z" stroke="none" fill="#fffbef"/>
   <g fill="none" stroke="#58678a" stroke-width="3"><circle cx="60" cy="51" r="14"/><circle cx="94" cy="51" r="14"/><path d="M74 50q3-3 6 0"/></g>
   <g fill="#324960" stroke="none"><circle cx="60" cy="51" r="5"/><circle cx="94" cy="51" r="5"/>
    <g fill="white"><circle cx="59" cy="49" r="1.7"/><circle cx="93" cy="49" r="1.7"/></g>
    <g fill="#ff9f95"><ellipse cx="51" cy="66" rx="6" ry="2.5"/><ellipse cx="103" cy="66" rx="6" ry="2.5"/></g>
   </g>
   <path d="M72 60Q77 56 82 60L77 66Z" stroke="#db8e37" stroke-width="2" fill="#ffbf52"/>
   <path d="M77 88l-10-5q-5-2-5 5t5 5l10-5 10 5q5 2 5-5t-5-5Z" fill="#89cabb" stroke="#3e9187" stroke-width="2.5"/>
  </g>
  <path d="M107 13h24q9 0 9 10v10q0 9-9 9h-10l-11 7 1-7h-5q-8 0-8-9V23q0-10 9-10Z" fill="#f1fbff" stroke="#719dc4"/>
  <path d="M110 27h.1m9 0h.1m9 0h.1" stroke="#6192bd" stroke-width="5"/>`,
 caseMinutes:`
  <g stroke="#5189b9">
   <path d="M27 89V35q0-10 10-10h22l10 10h52q10 0 10 11v43Z" fill="#93b9ea"/>
   <g transform="rotate(6 87 45)">
    <rect x="51" y="14" width="66" height="66" rx="9" fill="#fff"/>
    <path d="M51 31v-8q0-9 9-9h48q9 0 9 9v8Z" fill="#ffb3af" stroke="#d78180" stroke-width="2.5"/>
    <path d="M67 9v11m34-11v11" stroke-width="5" stroke="#567297"/>
    <path d="M63 42h15m8 0h15M63 52h15m8 0h15" stroke="#a9c7e4" stroke-width="5"/>
   </g>
   <path d="M19 62q-2-10 8-10h104q10 0 8 10l-6 28q-2 12-15 12H40q-13 0-15-12Z" fill="#b5ddff"/>
   <path d="M27 62q0-3 5-3h92" stroke="#eaf7ff" fill="none" stroke-width="3.4"/>
   ${face(78,79,1.08)}
   <g transform="rotate(18 125 81)" stroke="#b37c3a" stroke-width="2.5">
    <rect x="118" y="63" width="15" height="34" rx="2" fill="#ffce74"/>
    <path d="M118 97h15l-7.5 10Z" fill="#fff4dd"/>
    <path d="M118 73v-6a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v6Z" fill="#ffaaa8"/>
   </g>
  </g>`
};
const labels={
 caseProgress:['کنترل پیشرفت','Progress check','进度检查'],
 caseReview:['بررسی نهایی سوالات','Final question review','问题最终复核'],
 expertOpinion:['نظر نهایی ارزیاب','Final evaluator opinion','评估员最终意见'],
 caseMinutes:['صورت‌جلسه‌ها','Meeting minutes','会议纪要'],
 progress:['وضعیت تکمیل فرم‌ها و پاسخ‌ها','Form and answer completion','表单和答题完成情况'],
 review:['مرور نمرات و یادداشت‌ها','Review scores and notes','复核评分与备注'],
 setup:['ابتدا مشخصات خودرو را ثبت کنید','Complete vehicle details first','请先填写车辆信息'],
 denied:['نیاز به دسترسی ارزیابی','Assessment access required','需要评估权限'],
 opinion:['ثبت و مرور جمع‌بندی تخصصی','Add or read evaluator feedback','记录与查看评估员意见'],
 opinionsRead:['مشاهده نظرهای ثبت‌شده','Read evaluator feedback','查看评估员意见'],
 minutes:['فرم خام، بارگذاری و دریافت','Templates, uploads and downloads','模板、上传与下载'],
 minutesRead:['فرم خام و دریافت صورت‌جلسه‌ها','Templates and minutes downloads','模板与会议纪要下载']
};
for(const card of panel.querySelectorAll('button')){
 card.innerHTML=`<span class="gate-illustration" aria-hidden="true"><svg viewBox="0 0 160 122" aria-hidden="true" focusable="false" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
 <ellipse cx="79" cy="112" rx="45" ry="5.2" fill="currentColor" opacity=".12"/>
 <circle cx="79" cy="60" r="53" fill="currentColor" opacity=".08"/>
 ${sparkle(20,33,.88)}${sparkle(141,57,.76,'currentColor')}
 <circle cx="124" cy="14" r="3.4" fill="#ffadc2"/><circle cx="21" cy="91" r="2.7" fill="currentColor" opacity=".6"/>
 ${art[card.id]}</svg></span><strong></strong><small class="gate-cta"></small>`;
}
function refresh(){
 const i18n=window.BAMCO_I18N, index={fa:0,en:1,zh:2}[i18n?.language]||0;
 const t=k=>i18n?.plainHeh?.(labels[k][index])??labels[k][index];
 const locked=app.isReadOnly(), review=app.reviewContext?.();
 const descriptions={
  caseProgress:'progress',
  caseReview:review&&!review.setupComplete?'setup':review&&!review.tabs.length?'denied':'review',
  expertOpinion:locked?'opinionsRead':'opinion',
  caseMinutes:locked?'minutesRead':'minutes'
 };
 for(const card of panel.querySelectorAll('button')){
  card.querySelector('strong').textContent=t(card.id);
  if(document.body.dataset.view===card.id)document.getElementById('pageTitle').textContent=t(card.id);
  card.querySelector('small').textContent=t(descriptions[card.id]);
 }
}
document.addEventListener('bamco:language',refresh);
document.addEventListener('bamco:render',()=>{if(document.body.dataset.view==='modules'||art[document.body.dataset.view])refresh()});
refresh();
})();
