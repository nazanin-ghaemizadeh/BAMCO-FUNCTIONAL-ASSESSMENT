(function(){
'use strict';
const Charts=window.BAMCO_REPORT_CHARTS,Contract=window.BAMCO_REVIEW_CONTRACT;
const R=window.BAMCO_REPORT,api=window.BAMCO_ASSESSMENT,$=id=>document.getElementById(id);
const lang=()=>window.BAMCO_I18N?.language||'fa',t=key=>window.BAMCO_DASHBOARD_TEXT?.[key]?.[lang()==='fa'?0:lang()==='zh'?2:1]||key;
const phaseLabel=()=>({fa:'فاز',en:'Phase',zh:'阶段'}[lang()]);
const period=e=>e.phase?phaseLabel()+' '+n(e.phase):e.day?t('day')+' '+n(e.day):'';
const testName=test=>/^(CUSTOM-|custom-)/.test(test.id)?test.name:tx(test.name);
const tx=value=>lang()==='fa'?String(value??'').replace(/[\u0629\u06c0]/g,'ه').replace(/\u064a/g,'ی').replace(/\u0643/g,'ک'):window.BAMCO_I18N?.text(value)||value,esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=(v,d=1)=>v===null||v===undefined||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString(lang()==='fa'?'fa-IR':lang()==='zh'?'zh-CN':'en-US',{maximumFractionDigits:d});
const stateKey=()=>window.BAMCO_CASES?.current()?.id||'local';
const empty=(key='empty')=>'<p class="report-empty">'+esc(t(key))+'</p>';
const button=(label,attr,cls='secondary',disabled=false)=>'<button type="button" class="'+cls+'" '+attr+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
const option=(value,label,current)=>'<option value="'+esc(value)+'"'+(String(value)===String(current)?' selected':'')+'>'+esc(label)+'</option>';
function selector(id,label,items,value){return '<div class="field"><label for="'+id+'">'+esc(label)+'</label><select id="'+id+'">'+items.map(([v,l])=>option(v,l,value)).join('')+'</select></div>'}
const metric=(label,value,detail='')=>'<article class="report-metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</article>';
const table=(headers,rows,cls='',stack=false)=>'<div class="report-table-scroll"><table class="result-table '+cls+'"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((cell,i)=>'<td'+(stack?' data-label="'+esc(headers[i])+'"':'')+'>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function title(){return window.BAMCO_CASES?.current()?.title||$('assessmentName')?.textContent||t('current')}
function settings(){return api.mission('results:general')}
function saveSettings(patch,action='reportChange'){
 if(api.isReadOnly())return;
 const current=settings(),history=[...(current.history||[]),{at:new Date().toISOString(),action}].slice(-300);
 api.setMission('results:general',{...current,...patch,history});
}
const chartOptions=label=>({label,n,tx,dir:lang()==='fa'?'rtl':'ltr'});
function chartFrame(svg,kind){return '<div class="reference-chart-scroll" data-chart-container="'+kind+'">'+svg+'</div>'}
function gradeLabels(){return Array.from({length:10},(_,i)=>t('grade'+(i+1)))}
function bars(rows){return chartFrame(Charts.columns(rows,chartOptions(t('performance'))),'weighted-columns')}
function histogram(){
 const rows=Charts.qualityRows(model.histogram,gradeLabels());
 return `<div class="rd-quality" data-chart-container="quality-frequency" data-report-chart="quality-frequency" role="list" aria-label="${esc(t('distribution'))}">
  ${rows.map(({name,count,ratio,color},i)=>`<div role="listitem">
    <span dir="auto">${esc(name)}</span>
    <button type="button" class="rd-quality-track" data-quality-grade="${i+1}" aria-haspopup="dialog" aria-label="${esc(name+' · '+t('records')+' · '+n(count))}"><i aria-hidden="true" style="width:${ratio*100}%;background:${color}"></i></button>
    <b>${n(count)}</b>
  </div>`).join('')}
 </div>`;
}
function radar(rows,compare=false,titleText='',color){return chartFrame(Charts.radar(R.criteria,[{title:titleText,rows,color}],{...chartOptions(t('radar')),compare}),compare?'comparison-radar-separate':'weighted-radar')}

const meterColors={
 red:['#bc394f','#e55e69','#9e3046','#ffedf0'],
 yellow:['#dfa60b','#f7d052','#775509','#fff5d5'],
 green:['#16805d','#48be89','#106548','#e1f6eb']
};
function answerProgress({answered,total}){
 const fraction=total?Math.min(1,Math.max(0,answered/total)):0;
 const value=fraction===0?0:fraction===1?100:Math.max(.01,Math.min(99.99,Math.round(fraction*10000)/100));
 const tone=value<50?'red':value<80?'yellow':'green';
 return {value,tone,colors:meterColors[tone],percent:n(value,2)+pct(),count:ratio(answered,total)};
}
function completionMeter(item,variant='main',name=''){
 const {value,tone,colors,percent}=answerProgress(item),[base,light,ink,tint]=colors;
 const label=[t('completion'),name].filter(Boolean).join(' · ');
 return `<div class="rd-meter rd-meter-${variant}${variant==='main'?' rd-progress':''}" data-tone="${tone}" style="--meter:${base};--meter-light:${light};--meter-ink:${ink};--meter-tint:${tint}">
  <div class="rd-meter-label">${variant==='main'?'<strong>'+icon('tasks')+esc(t('completion'))+'</strong>':''}<bdi dir="ltr">${n(item.answered)} / ${n(item.total)}</bdi><b><span dir="ltr">${percent}</span></b></div>
  <div class="${variant==='main'?'rd-track':'report-mini-bar'}" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}" aria-valuetext="${percent}"><i style="width:${value}%"></i></div>
 </div>`;
}
function summaryTable(m){return table([t('criterion'),t('average')+' / 10',t('weight'),t('contribution'),t('completion')],m.rows.map(r=>[button(tx(r.name),'data-report-detail="'+r.id+'"','report-text-button'),n(r.avg),n(r.weight*100,3)+pct(),n(r.contribution),completionMeter(r,'summary',tx(r.name))]))}
function safeImage(src){return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/.test(String(src))?src:''}
function formatDate(value){if(!value)return '';const date=new Date(value);return Number.isNaN(date.valueOf())?value:date.toLocaleDateString(lang()==='fa'?'fa-IR':lang()==='zh'?'zh-CN':'en-US',{timeZone:'Asia/Tehran'})}
function details(){
 const choices=[['',t('allCriteria')],...model.rows.map(row=>[row.id,tx(row.name)])];
 const picker='<div class="rd-detail-filter">'+selector('reportDetailCriterion',t('criterion'),choices,view.detail)+'</div>';
 const rows=model.rows.filter(row=>!view.detail||row.id===view.detail);
 const body=rows.map(row=>{
  const groups=[...new Set(row.units.map(u=>u.test.sub))].map(sub=>{
   const units=row.units.filter(u=>u.test.sub===sub);
   return '<section class="report-sub"><h3>'+esc(tx(sub))+'</h3>'+table(
    [t('section'),t('test'),t('average'),t('scored'),t('scheduled'),t('trends')],
    units.map(u=>[t(u.tab),'<span class="'+(/^(CUSTOM|custom)/.test(u.test.id)?'report-user-text':'')+'">'+esc(testName(u.test))+'</span>',
     n(u.avg),n(u.answered),n(u.total),button(t('records'),'data-report-trend="'+esc(u.key)+'"','report-text-button')])
   )+'</section>';
  }).join('');
  return '<section class="report-criterion" data-criterion-id="'+row.id+'" aria-label="'+esc(tx(row.name))+'">'+groups+'</section>';
 }).join('');
 return card(t('details'),picker+body);
}

let view,model,caseKey,journeys,notes,sequence=0,activePromptRow,lastLanguage=lang();
const tabs=['overview','summaryNav','details','trends','pointSummary','feedback','technical','compare','fuel','routes'];
const icons={
 info:'M12 2a10 10 0 1 1-.01 0M12 11v6M12 7v.5',
 pass:'M12 2a10 10 0 1 1-.01 0M7 12l3.5 3.5L17 9',
 conditional:'M12 2a10 10 0 1 1-.01 0M12 7v5l3 2',
 revise:'M20 6v5h-5M4 18v-5h5M20 11a8 8 0 0 0-14-4M4 13a8 8 0 0 0 14 4',
 reject:'M12 2a10 10 0 1 1-.01 0M8.5 8.5l7 7M15.5 8.5l-7 7',
 unrated:'M12 2a10 10 0 1 1-.01 0M8 12h8',
 balance:'M12 3v17M6 21h12M3 7l18-2M6 7l-4 8h8L6 7M18 6l-4 8h8l-4-8',
 category:'M12 3l10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
 engine:'M6 5h8M10 5v3M5 8h11v3h3l2-2h1v9h-3l-2-2v3H9l-3-3H4V9M2 11v4',
 gearbox:'M6 5v13M12 5v13M18 5v7H6M4 4h4M10 4h4M16 4h4M4 19h4M10 19h4',
 axle:'M5 6h14M5 18h14M12 6v12M2 3h4v6H2zM18 3h4v6h-4zM2 15h4v6H2zM18 15h4v6h-4z',
 diff:'M2 12h5m10 0h5M3 7v10M21 7v10M12 7a5 5 0 1 1-.01 0M12 2v5m0 10v5',
 down:'M6 9l6 6 6-6',search:'M10 3a7 7 0 1 1-.01 0M15 15l6 6',
 overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 summaryNav:'M4 3h16v18H4z M4 9h16 M4 15h16 M11 9v12',
 details:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l4 2',
 trends:'M3 4v16h18 M6 15l4-5 4 3 6-8 M16 5h4v4',
 pointSummary:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
 dailyNotes:'M7 5H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M7 2h10v6H7zM8 13h8M8 17h5',
 testNotes:'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M9 11l2 2 4-4',
 feedback:'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-6 4V5a1 1 0 0 1 1-1 M7 9h10 M7 13h6',
 technical:'M10 4q0 8 8 8-8 0-8 9 0-9-8-9 8 0 8-8Z M19 2v6 M16 5h6 M19 16v5 M16.5 18.5h5',
 compare:'M4 5h15l-4-3 M19 5l-4 3 M20 19H5l4 3 M5 19l4-3 M3 12h18',
 fuel:'M3 21h13 M5 21V4q0-1 1-1h7q1 0 1 1v17 M5 10h9 M14 12h1q2 0 2 2v3a2 2 0 0 0 4 0V8l-4-4 M18 6v3h3',
 tasks:'M9 5h12M9 12h12M9 19h12M2 5l1.5 1.5L6 3.5M2 12l1.5 1.5L6 10.5M2 19l1.5 1.5L6 17.5',
 mileage:'M3 19 8 4h8l5 15H3ZM12 6v2M12 11v2M12 16v2',
 drop:'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13ZM8.5 15a3.5 3.5 0 0 0 3.5 3.5',
 efficiency:'M4 19a10 10 0 1 1 16 0H4ZM12 6v2M5.5 11l1.8.8M18.5 11l-1.8.8M12 15l4-7M10.5 15a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0',
 urban:'M2 21h20M4 21V8h6v13m0-14V3h8v9M14 21v-9h6v9M7 11v1m0 3v1m7-10v1m3 8v1',
 nonUrban:'M2 19l7-13 4 7 3-5 6 11ZM6.5 11l2.5 2 2.5-2M16 3a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
 mixed:'M4 20v-3q0-5 5-5h6q5 0 5-5V3m-4 4 4-4 3 4M4 4v3q0 2 2 3m12 4q2 1 2 4v3m-4-4 4 4 3-4',
 unassigned:'M12 2a10 10 0 1 0 .1 0M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14M12 17v.3',
 total:'M4 5h16M4 12h16M4 19h16',
 fuelLog:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
 routes:'M6 3a3 3 0 1 0 .01 0 M18 15a3 3 0 1 0 .01 0 M9 6h9a3 3 0 0 1 0 6H6a3 3 0 0 0 0 6h9',
 pdf:'M6 3h9l4 4v14H5V3h1 M14 3v5h5 M12 10v7m-3-3 3 3 3-3',
 camera:'M3 7h4l2-3h6l2 3h4v13H3z M12 10a3.5 3.5 0 1 0 .01 0',
 car:'M3 17v-6l3-6h12l3 6v6z M3 11h18 M6 14h2 M16 14h2 M5 17v3h2v-3 M17 17v3h2v-3',
 radar:'M12 2 22 9 18 21H6L2 9Z M12 7l5 4-2 6H9l-2-6Z M12 2v10L2 9 M12 12l10-3 M6 21l6-9 6 9',
 distribution:'M3 20V4 M7 6h8v3H7z M7 12h14v3H7z M7 18h5v2H7z',
 performance:'M4 20V10h3v10z M11 20V4h3v16z M18 20v-7h3v7z'
};
const icon=key=>`<svg class="rd-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[key]||icons[view.tab]}"/></svg>`;
const card=(label,body,hint='',cls='',symbol)=>`<section class="report-card ${cls}"><header>${icon(symbol)}<h2>${esc(label)}</h2></header>${body}</section>`;
const pct=()=>lang()==='fa'?'٪':'%';
const signed=value=>value==null?'—':(value>0?'+':'')+n(value,2);
const user=s=>'<span class="report-user-text" dir="auto">'+esc(s||'—')+'</span>';
const dayKey=e=>e.phase?'p'+e.phase:e.day?String(e.day):'general';
const roadNames=e=>(e.kinds||[e.routeId]).filter(k=>k!=='mixed'||e.kinds.length===1).map(k=>t(k)).join(' / ');
const resetFilters=()=>({category:'',day:'',road:'',test:'',search:'',page:0});
function reset(){
 sequence++;caseKey=stateKey();
 view={session:api.editSession(),mode:api.reportMode()||'all',tab:'overview',detail:'',filters:resetFilters(),selected:[],caseList:null,comparisons:[],compareStatus:'',radarMode:'overlap',aiStatus:'',saveStatus:'',prompt:null};
}
const current=v=>v===view&&stateKey()===caseKey&&api.editSession()===v.session;
async function refreshWeights(v){
 const policy=window.BAMCO_WEIGHTING_POLICY;
 if(!current(v)||!policy?.request||!window.BAMCO_PORTAL?.user?.id)return;
 try{
  const result=await policy.request((name,args)=>window.BAMCO_PORTAL.rpc(name,args));
  if(!current(v)||!result.effective||JSON.stringify(policy.active)===JSON.stringify(result.effective))return;
  policy.active=result.effective;render();
 }catch{/* The case was already opened with a validated policy. */}
}
window.addEventListener('focus',()=>{if(view&&document.body.dataset.view==='results')refreshWeights(view)});
function data(){
 const snap=api.snapshot();
 model=R.build(snap,{mode:view.mode,archived:api.isReadOnly()});
 const ctx=api.reportContext();
 journeys=(view.mode==='all'?['drive','durability']:view.mode==='supplementary'?[]:[view.mode]).map(tab=>R.journey(snap,tab,ctx[tab+'Plan']));
 const dated=journeys.flatMap(j=>j.days);
 for(const e of model.observations){
  const day=dated.find(d=>d.tab===e.tab&&d.day===e.day);
  e.kinds=e.quarter?[e.routeId]:day?.kinds||[e.routeId];
  if(day){
   const form={...day.m,...day.m.dailyFormDraft};
   e.routeLabel=day.label;e.driver=form.driver;e.date=form.date||e.date;e.distance=day.actual;
  }
  if(e.phase)e.kinds=[...new Set((snap.durabilitySchedule||[]).filter(p=>p.phase===e.phase).flatMap(R.routeIds))];
  if(!e.kinds.length)e.kinds=['unknown'];
 }
 notes=model.observations.filter(e=>e.note?.trim()).map(e=>({...e,category:R.categoryId(e.test),subject:testName(e.test)}));
 for(const day of dated){
  const {m}=day,form={...m,...m.dailyFormDraft};
  const add=(subject,note)=>{if(String(note||'').trim())notes.push({...day,category:'daily',date:form.date,driver:form.driver,subject,note})};
  add(t('otherNotes'),form.otherNotes);add(t('fault'),form.breakdownCause);add(t('remedy'),form.correctiveAction);
  add(t('inspectionNotes'),form.preDrive?.note);
  for(const [key,note] of Object.entries(form.preDrive?.comments||{}))add(tx(window.BAMCO_PRE_DRIVE?.find(g=>g.id===key)?.title||t('inspectionNotes')),note);
 }
 notes.sort(order);
}
const order=(a,b)=>(a.phase||a.day||0)-(b.phase||b.day||0)||(a.quarter||0)-(b.quarter||0);
function render(){
 const host=$('assessmentDashboard');if(!host||document.body.dataset.view!=='results')return;
 if(!view||!current(view)||view.mode!==(api.reportMode()||'all')){reset();refreshWeights(view)}
 data();
 const pdf=document.querySelector('[data-dashboard-pdf]');
 if(pdf){pdf.innerHTML=icon('pdf')+t(view.pdf?'pdfWait':'pdf');pdf.disabled=!!view.pdf}
 const previousScroll=host.querySelector('.report-tabs')?.scrollLeft||0;
 const nav=tabs.map(k=>`<button type="button" class="rd-nav-${k}" data-report-tab="${k}" aria-current="${view.tab===k?'page':'false'}">${icon(k)}<span>${t(k)}</span></button>`).join('');
 const pages={overview,summaryNav:()=>card(t('summary'),summaryTable(model)),details:()=>details()+evidence(),trends:trendView,pointSummary:pointsView,feedback:feedbackView,technical,compare:comparison,fuel:()=>roadView(true),routes:()=>roadView(false)};
 host.innerHTML=`<div class="rd-layout"><nav class="report-tabs" aria-label="${t('title')}">${nav}</nav><div class="report-content"><div class="rd-status" role="status">${esc(view.saveStatus||view.error||'')}${view.retry?button(t('retry'),'data-retry-save'):''}</div>${pages[view.tab]()}</div></div>`;
 host.querySelector('.report-tabs').scrollLeft=previousScroll;
 window.BAMCO_DROPDOWNS?.(host);
 if(view.tab==='trends')mountPicker(host.querySelector('.rd-picker'),view.pickerChoices);
 else view.pickerChoices=null;
}
function weightTitle(){
 const mode=model.weighting?.mode;
 return t(mode==='expert'?'expertMode':mode||'equal')+(model.rows.some(r=>r.weightFallback)?' · '+t('weightFallback'):'');
}
function specs(){
 const config=model.snapshot.config||{};
 return ['body','vclass','power','gear','driveType','twoDiff'].map(k=>[t(k),k==='twoDiff'&&config[k]?t(config[k]):tx((lang()==='fa'?({Manual:'دستی',Automatic:'خودکار',Sedan:'سدان',Pickup:'پیکاپ',Crossover:'کراس‌اور','Station Wagon':'استیشن',Hatchback:'هاچ‌بک','Off-road':'آفرود'})[config[k]]:null)||config[k]||'—')]);
}
// Older files retain their original photos. A new cover always takes precedence.
function coverPhoto(photos={}){
 for(const key of ['cover','front','rear','right','left','side','cabin']){
  const src=safeImage(photos?.[key]);if(src)return src;
 }
 return '';
}
function vehiclePhoto(){
 const src=coverPhoto(settings().photos),editable=!api.isReadOnly();
 const photo=src?`<button type="button" class="rd-preview" data-enlarge="cover" aria-label="${t('vehiclePhoto')}"><img src="${src}" alt="${t('vehiclePhoto')}"></button>`:'';
 if(!editable&&!photo)return '';
 const input=editable?`<label class="rd-upload">${icon('camera')}<span>${t(src?'changePhoto':'addPhoto')}</span>
  <input type="file" data-report-photo="cover" accept="image/jpeg,image/png,image/webp" aria-label="${t(src?'changePhoto':'addPhoto')}"></label>`:'';
 const outline=`<svg class="rd-outline" aria-hidden="true" viewBox="0 0 220 92" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M25 67h170M17 76h22m8 0h126m8 0h22" opacity=".24"/>
  <path d="M43 40 56 16Q59 9 69 8Q110 4 151 8Q161 9 164 16L177 40M50 37Q110 29 170 37M36 42L24 36Q21 27 31 27H41l5 8M184 42l12-6q3-9-7-9h-10l-5 8"/>
  <path d="M41 39Q32 44 32 52V70Q32 74 37 74H49Q54 74 54 68H166Q166 74 171 74H183Q188 74 188 70V52Q188 44 179 39M41 48l26 4 5 6-25-3zM179 48l-26 4-5 6 25-3zM84 55h52l-4 6H88zM61 40l17 6h64l17-6"/>
 </svg>`;
 return `<figure class="rd-vehicle-photo ${src?'has-image':'is-empty'}">${photo||outline}${input}</figure>`;
}
const bands=[['rangePass','pass'],['rangeConditional','conditional'],['rangeRevise','revise'],['rangeReject','reject']];
const ratio=(a,b)=>'\u2066'+n(a)+' / '+n(b)+'\u2069';
function classification(){
 const rows=bands.map(([range,k])=>`<li class="${k}" ${model.decision===k?'aria-current="true"':''}>
  <span class="rd-grade-icon">${icon(k)}</span>
  <strong>${t(k)}</strong>
  ${model.decision===k?`<small>${t('currentScore')} · ${n(model.final,2)}</small>`:''}
  <b>${t(range)}</b></li>`).join('');
 popup(t('classification'),'<ul class="rd-grades">'+rows+'</ul>','rd-guide-dialog');
}
function scoreGauge(){
 const score=Math.min(100,Math.max(0,model.final||0));
 const theta=(135+score*2.7)*Math.PI/180;
 const arc='M 30.503 139.497 A 70 70 0 1 1 129.497 139.497';
 const ticks=Array.from({length:21},(_,i)=>`<path transform="rotate(${i*13.5-135} 80 90)" d="M80 31v${i%5?3:6}"/>`).join('');
 return `<div class="reference-score">
  <svg viewBox="0 0 160 160" aria-hidden="true" direction="ltr">
   <path d="${arc}" fill="none" stroke="#e4efea" stroke-width="9" stroke-linecap="round"/>
   <g stroke="#97b1a7" stroke-width="1.5" stroke-linecap="round">${ticks}</g>
   ${score?`<path d="${arc}" pathLength="100" fill="none" stroke="var(--grade)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${score} 100"/>
    <circle cx="${80+70*Math.cos(theta)}" cy="${90+70*Math.sin(theta)}" r="5.6" stroke="white" stroke-width="2.5" fill="var(--grade)"/>`:''}
  </svg>
  <div><strong>${n(model.final,2)}</strong><small>${t('out100')}</small></div>
  <span>${t('final')}</span></div>`;
}
function vehicleSpecs(){
 const values=specs(),keys=['car','category','engine','gearbox','axle','diff'];
 return `<section class="rd-spec-card">
  <h2 id="rdSpecTitle">${t('specs')}</h2>
  <table class="rd-specs" aria-labelledby="rdSpecTitle"><thead><tr>
   ${values.map(([k],i)=>`<th id="rdSpec${i}" scope="col"><span>${icon(keys[i])}${esc(k)}</span></th>`).join('')}
  </tr></thead><tbody><tr>
   ${values.map(([k,v],i)=>`<td headers="rdSpec${i}"><span aria-hidden="true">${icon(keys[i])}${esc(k)}</span><bdi>${esc(v)}</bdi></td>`).join('')}
  </tr></tbody></table></section>`;
}
function overview(){
 const photo=vehiclePhoto();
 const hero=`<section class="rd-hero ${model.decision}">
  <div class="rd-result ${photo?'':'without-photo'}">
   ${scoreGauge()}
   <div class="rd-verdict">
    <h2>${user(title())}</h2>
    <div class="rd-result-line"><strong>${icon(model.decision)}${t(model.decision)}</strong>
    ${model.provisional&&model.final!==null?'<small>'+t('provisional')+'</small>':''}</div>
    <span class="rd-weight">${icon('balance')}${esc(weightTitle())}</span>
    <button class="rd-guide" data-classification type="button" aria-haspopup="dialog">${icon('info')}${t('classification')}</button>
   </div>
   ${photo}
  </div>
  ${completionMeter(model)}
 </section>`;
 return hero+vehicleSpecs()+card(t('performance'),bars(model.rows),'','','performance')+card(t('distribution'),histogram(),'','','distribution')+card(t('radar'),model.rows.some(r=>r.visual>0)?radar(model.rows):empty(),'','','radar');
}

function evidence(){
 const list=[];
 for(const e of model.observations)if((!view.detail||R.categoryId(e.test)===view.detail)&&safeImage(e.photo))list.push([e.photo,testName(e.test)+' · '+period(e)]);
 return list.length?card(t('photos'),'<div class="rd-photos">'+list.map(([src,label])=>`<figure><button data-evidence type="button"><img loading="lazy" src="${src}" alt="${esc(label)}"></button><figcaption>${esc(label)}</figcaption></figure>`).join('')+'</div>'):'';
}
function pointsView(){
 const symbols={strength:'pass',review:'conditional',weakness:'reject'};
 view.pointGroups=[];
 const link=(r,subs,label)=>{const index=view.pointGroups.push({criterion:r.id,subs,label})-1;return button(label,'data-point-group="'+index+'" aria-haspopup="dialog"','rd-point-link')};
 const sections=Object.entries(R.pointSummary(model)).map(([k,rows])=>{
  const count=rows.reduce((sum,r)=>sum+r.subs.length,0);
  const items=rows.map(r=>`<article><b>${link(r,r.subs,tx(r.name))}</b>
    <ul>${r.subs.map(sub=>'<li>'+link(r,[sub],tx(sub))+'</li>').join('')}</ul></article>`).join('');
  return `<section class="${k}" data-point-band="${k}">
   <h3>${icon(symbols[k])}${t(k+'Band')}<span aria-label="${t('sub')}">${n(count)}</span></h3>
   ${items||empty('none')}</section>`;
 });
 return card(t('pointSummary'),'<div class="rd-bands">'+sections.join('')+'</div>');
}

function matches(e,f){
 return (!f.day||f.day===dayKey(e))&&(!f.road||e.kinds.includes(f.road));
}
function criterionFilter(){
 const choices=[['',t('allCriteria')],...R.criteria.map(c=>[c.id,tx(c.name)])];
 return selector('reportCategory',t('criterion'),choices,view.filters.category);
}
function filters(items,includeCriteria=true){
 const f=view.filters,days=new Map(),roads=new Set();
 for(const e of items.slice().sort(order)){
  if(e.day||e.phase)days.set(dayKey(e),period(e));
  e.kinds.forEach(r=>roads.add(r));
 }
 return '<div class="report-filters">'+(includeCriteria?criterionFilter():'')+selector('reportTrendRoute',t('route'),[['',t('allRoutes')],...[...roads].map(k=>[k,t(k)])],f.road)+selector('reportDay',t('day'),[['',t('allDays')],...days],f.day)+'</div>';
}
const searchKey=s=>String(s||'').toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).replace(/[\s\u200c]+/g,' ').trim();
const unitSearch=u=>searchKey([testName(u.test),tx(u.test.sub),u.test.id,t(u.tab)].join(' '));
function trendUnits(f=resetFilters()){
 return model.units.filter(u=>(!f.category||u.categoryId===f.category)&&(!f.test||u.key===f.test)&&(!f.search||unitSearch(u).includes(searchKey(f.search)))).map(u=>{
  const entries=u.entries.filter(e=>matches(e,f)).sort(order);
  const planned=[...u.expected].some(key=>{
   const [,day]=key.split(':');
   const d=journeys.find(j=>j.tab===u.tab)?.days.find(d=>d.day===Number(day));
   const phase=day.startsWith('phase-')?Number(day.slice(6)):null;
   return matches({day:Number(day)||null,phase,kinds:d?.kinds||['unknown']},f);
  });
  return {u,entries,planned};
 }).filter(o=>o.entries.length||o.planned||(!f.day&&!f.road)).sort((a,b)=>Number(!!b.entries.length)-Number(!!a.entries.length));
}
function lineSvg(entries,offset=0){
 const W=Math.max(560,entries.length*64+52),base=169,x=i=>entries.length===1?W/2:44+(W-82)*i/(entries.length-1),y=score=>base-score*14;
 let svg=[0,2,4,6,8,10].map(v=>`<path d="M32 ${y(v)}H${W-10}" stroke="#dceae6" stroke-dasharray="4 4"/><text x="15" y="${y(v)+5}">${n(v)}</text>`).join('');
 if(entries.length>1)svg+=`<polyline points="${entries.map((e,i)=>x(i)+','+y(e.score)).join(' ')}" fill="none" stroke="#287c66" stroke-width="2.6" stroke-linejoin="round"/>`;
 entries.forEach((e,i)=>{
  const label=period(e)||t(e.tab),color=Charts.gradeColors[Math.round(e.score)-1];
  svg+=`<g role="button" class="rd-dot" tabindex="0" data-point="${offset+i}" aria-label="${esc(label+' · '+n(e.score))}" transform="translate(${x(i)} ${y(e.score)})"><circle r="6" fill="${color}" stroke="white" stroke-width="2"/><text y="-12" font-weight="bold">${n(e.score)}</text><circle r="15" fill="transparent"/></g><text direction="${lang()==='fa'?'rtl':'ltr'}" x="${x(i)}" y="191">${esc(label)}</text>`;
  if(e.quarter)svg+=`<text x="${x(i)}" y="208">${n(25*e.quarter)+pct()}</text>`;
 });
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 218" style="min-width:${W}px;direction:ltr" font-size="13" fill="#355b52" text-anchor="middle" data-report-chart="trend">${svg}</svg>`;
}
// Keep long test titles and the search field in a single, bounded menu.
function testPicker(choices){
 const f=view.filters;
 const active=choices.find(({u})=>u.key===f.test);
 const label=active?testName(active.u.test):f.search||t('allTests');
 return `<div class="field rd-picker">
  <label for="reportTrendTest">${t('test')}</label>
  <button type="button" class="rd-trigger" id="reportTrendTest" aria-expanded="false" aria-haspopup="listbox" aria-controls="rdTestList" value="${esc(f.test)}">
   <span>${esc(label)}</span>${icon('down')}</button>
  <div class="rd-menu" hidden>
   <div class="rd-find">${icon('search')}<input type="search" autocomplete="off" id="reportTrendSearch" placeholder="${t('search')}" aria-label="${t('search')}" role="combobox" aria-controls="rdTestList" aria-autocomplete="list" aria-expanded="false"></div>
   <div id="rdTestList" role="listbox" aria-label="${t('test')}"></div>
  </div></div>`;
}
function mountPicker(host,choices){
 const trigger=host.querySelector('#reportTrendTest'),menu=host.querySelector('.rd-menu');
 const input=host.querySelector('#reportTrendSearch'),list=host.querySelector('#rdTestList');
 let cursor=-1;
 const f=view.filters,items=choices.map(({u})=>({key:u.key,label:testName(u.test),scope:t(u.tab),search:unitSearch(u)}));
 function focusItem(i){
  list.children[cursor]?.classList.remove('rd-highlight');
  cursor=i;
  const item=list.children[cursor];
  if(!item){input.removeAttribute('aria-activedescendant');return}
  item.classList.add('rd-highlight');input.setAttribute('aria-activedescendant',item.id);
  if(item.offsetTop<list.scrollTop)list.scrollTop=item.offsetTop;
  else if(item.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=item.offsetTop+item.offsetHeight-list.clientHeight;
 }
 function fill(){
  const q=searchKey(input.value);
  const hits=q?items.filter(item=>item.search.includes(q)):items;
  const options=q?[{key:'',label:t('matchesLabel')+' · '+n(hits.length)},...hits]:[{key:'',label:t('allTests')},...hits];
  list.innerHTML=options.map(({key,label,scope},i)=>`<div role="option" aria-selected="${key===f.test&&(!q||!!key)}" id="rdOpt${i}" data-key="${esc(key)}">
    <span>${esc(label)}</span>${scope?'<small>'+esc(scope)+'</small>':''}</div>`).join('');
  cursor=-1;list.scrollTop=0;focusItem(q?-1:options.findIndex(o=>o.key===f.test));
 }
 function toggle(open,focus=false){
  trigger.setAttribute('aria-expanded',String(open));input.setAttribute('aria-expanded',String(open));
  menu.hidden=!open;
  if(!open){if(focus)trigger.focus({preventScroll:true});return}
  const rect=trigger.getBoundingClientRect(),below=window.innerHeight-rect.bottom-12,above=rect.top-12;
  const up=below<290&&above>below;
  menu.classList.toggle('above',up);
  menu.style.setProperty('--label-height',trigger.offsetTop+'px');
  menu.style.maxHeight=Math.min(354,Math.max(145,up?above:below))+'px';
  input.value=f.search;fill();input.focus({preventScroll:true});input.select();
 }
 function choose(key){
  f.test=key;f.search=key?'':input.value.trim();f.page=0;
  render();$('reportTrendTest')?.focus({preventScroll:true});
 }
 trigger.onclick=()=>toggle(menu.hidden);
 trigger.onkeydown=e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();toggle(true)}
  if(e.key==='Escape')toggle(false,true);
 };
 input.oninput=fill;
 input.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();toggle(false,true)}
  if(e.key==='Enter'){e.preventDefault();choose(list.children[cursor]?.dataset.key||'')}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();
   const length=list.childElementCount;
   focusItem(e.key==='ArrowDown'?(cursor+1)%length:cursor<=0?length-1:cursor-1);
  }
 };
 list.onmousedown=e=>e.preventDefault();
 list.onclick=e=>{const option=e.target.closest('[role=option]');if(option)choose(option.dataset.key)};
 host.onfocusout=e=>{if(!host.contains(e.relatedTarget)&&!menu.hidden)toggle(false)};
}
function trendView(){
 const f=view.filters,choices=trendUnits({...f,test:'',search:''});
 const set=f.test?choices.filter(o=>o.u.key===f.test):f.search?choices.filter(o=>unitSearch(o.u).includes(searchKey(f.search))):choices;
 const size=8,start=f.page*size;
 view.pickerChoices=choices;
 const controls=filters([...model.observations,...journeys.flatMap(j=>j.days)])+testPicker(choices);

 const pages=set.length>size?'<div class="report-actions">'+button(t('prev'),'data-page="-1"','secondary',!start)+'<bdi dir="ltr">'+n(f.page+1)+' / '+n(Math.ceil(set.length/size))+'</bdi>'+button(t('next'),'data-page="1"','secondary',start+size>=set.length)+'</div>':'';
 view.dots=[];
 const charts=set.slice(start,start+size).map(({u,entries})=>{
  const offset=view.dots.length;view.dots.push(...entries);
  const records=entries.length?'<div class="report-line-chart">'+lineSvg(entries,offset)+'</div><section class="rd-records"><h3>'+t('records')+' · '+n(entries.length)+'</h3>'+table([t('day'),t('date'),t('route'),t('score'),t('distance'),t('note')],entries.map((e,i)=>[button(period(e)||t(e.tab),'data-point="'+(i+offset)+'"','report-text-button'),esc(e.date||'—'),esc(roadNames(e)),n(e.score),n(e.distance),user(e.note)]))+'</section>':empty();
  return card(testName(u.test),'<small>'+esc([t(u.tab),tx(u.test.cat),tx(u.test.sub)].join(' · '))+'</small>'+records,'','rd-question');
 }).join('');
 return card(t('trends')+' · '+n(set.length),controls+pages)+(charts||empty('noData'))+pages;
}
function popup(label,body,extra=''){
 const dialog=document.createElement('dialog');dialog.className=('rd-dialog '+extra).trim();dialog.setAttribute('aria-label',label);
 dialog.innerHTML=`<header><h2>${esc(label)}</h2><button class="secondary" aria-label="${t('close')}">×</button></header>${body}`;
 document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 dialog.showModal();
}
function showPoint(e){
 if(!e)return;
 const fields=[[t('criterion'),tx(e.test.cat)],[t('sub'),tx(e.test.sub)],[t('section'),t(e.tab)],[t('day'),period(e)],[t('date'),e.date],[t('driver'),e.driver],[t('route'),roadNames(e)],[t('routeName'),e.routeLabel],[t('checkpoint'),e.quarter?n(e.quarter*25)+pct():''],[t('distance'),n(e.distance)],[t('cumulative'),n(e.cumulative)],[t('score'),n(e.score)],[t('note'),e.note]];
 const more=notes.filter(a=>a.category==='daily'&&a.tab===e.tab&&a.day===e.day);
 for(const a of more)fields.push([a.subject,a.note]);
 popup(testName(e.test),'<dl>'+fields.filter(([,v])=>v&&v!=='—').map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+user(v)+'</dd></div>').join('')+'</dl>'+(safeImage(e.photo)?'<img src="'+e.photo+'" alt="'+t('image')+'">':''));
}
function observationCards(entries){
 return entries.slice().sort(order).map(e=>{
  const context=[t(e.tab),period(e),e.date,roadNames(e),e.routeLabel,e.quarter?n(e.quarter*25)+pct():''].filter(Boolean).join(' · ');
  const daily=notes.filter(note=>note.category==='daily'&&note.tab===e.tab&&note.day===e.day);
  return `<article class="rd-point-record"><header><h3>${esc(testName(e.test))}</h3><b class="rd-point-score ${Contract.band(e.score)||''}">${n(e.score)} / ${n(10)}</b></header>
   <p>${user([tx(e.test.cat),tx(e.test.sub)].filter(Boolean).join(' · '))}</p>
   <p>${user(context)}</p>${e.driver?'<p>'+esc(t('driver'))+' · '+user(e.driver)+'</p>':''}
   ${e.note?'<div class="rd-point-note"><strong>'+t('note')+'</strong>'+user(e.note)+'</div>':''}
   ${daily.length?'<div class="rd-point-note"><strong>'+t('dailyNotes')+'</strong>'+daily.map(a=>'<p>'+user(a.subject+' · '+a.note)+'</p>').join('')+'</div>':''}
   ${safeImage(e.photo)?'<img loading="lazy" src="'+e.photo+'" alt="'+esc(testName(e.test))+'">':''}</article>`;
 }).join('');
}
function showPointGroup(index){
 const group=view.pointGroups?.[index];if(!group)return;
 const result=R.pointDetails(model,group.criterion,group.subs);
 const summary=group.subs.length===1?'<div class="report-metrics">'+metric(t('average'),n(result.average,2)+' / '+n(10))+'</div>':'';
 popup(group.label,summary+observationCards(result.observations),'rd-point-dialog');
}
function showQuality(grade){
 if(!Number.isInteger(grade)||grade<1||grade>10)return;
 const entries=R.qualityEntries(model,grade);
 popup(t('grade'+grade)+' · '+n(entries.length),entries.length?observationCards(entries):empty('noData'),'rd-point-dialog rd-quality-dialog');
}
function qualitySummaryRows(){
 const rows=[];
 for(let grade=1;grade<=10;grade++){
  const groups=new Map();
  for(const entry of R.qualityEntries(model,grade)){
   if(!groups.has(entry.unitKey))groups.set(entry.unitKey,{entry,count:0});
   groups.get(entry.unitKey).count++;
  }
  for(const {entry:e,count} of groups.values())rows.push([t('grade'+grade),t(e.tab),[tx(e.test.cat),tx(e.test.sub)].join('\n'),testName(e.test),n(count)]);
 }
 return rows;
}
// The criterion filter belongs to scored tests. Day and road apply to both sources.
function noteGroups(f={}){
 const daily=[],tests=[];
 for(const entry of notes){
  if(!matches(entry,f))continue;
  if(entry.category==='daily')daily.push(entry);
  else if(!f.category||f.category===entry.category)tests.push(entry);
 }
 return [
  {id:'dailyNotes',name:'Daily notes',items:daily,heads:['subject','note'],widths:[23,17,23,37]},
  {id:'testNotes',name:'Test notes',items:tests,heads:['criterion','test','note'],widths:[19,13,16,24,28]}
 ];
}
function noteDetails(entry){
 const subject=entry.quarter?entry.subject+' · '+n(entry.quarter*25)+pct():entry.subject;
 return [...(entry.test?[tx(entry.test.cat)]:[]),subject,entry.note];
}
function noteContext(entry){
 return [t(entry.tab),period(entry),entry.date,entry.driver].filter(Boolean).join('\n');
}
function feedbackView(){
 const header=card(t('feedback'),filters(notes,false),'','rd-feedback-filters');
 return header+noteGroups(view.filters).map(({id,items,heads})=>{
  const tests=id==='testNotes';
  const controls=tests?'<div class="report-filters">'+criterionFilter()+'</div>':'';
  const body=items.length?table(['day','date','driver','route',...heads].map(t),
   items.map(e=>[user([t(e.tab),period(e)].filter(Boolean).join('\n')),esc(e.date||'—'),user(e.driver),esc(roadNames(e)),...noteDetails(e).map(user)]),'rd-note-table'):empty('noNotes');
  return card(t(id)+' · '+n(items.length),controls+body,'','rd-notes '+id,id);
 }).join('');
}
function roadReports(fuel){
 if(!fuel||journeys.length<2)return journeys;
 const active=journeys.filter(j=>j.sum.count||j.fuel.length);
 if(active.length<2)return active.length?active:journeys;
 return [{tab:'all',tank:R.fuelSummary(active),summaryOnly:true},...active];
}
const fuelPhaseName=phase=>phase?t(phase==='mixed'?'mixedInterval':phase):'—';
function fuelTables(j){
 const {tank}=j;
 const row=(phase,b)=>[fuelPhaseName(phase),phase==='mixed'||phase==='unassigned'&&!b.actual?'—':n(b.actual,2),b.km?n(b.km,2):'—',b.km?n(b.used,2):'—',n(b.rate,2)];
 const phases=Object.keys(tank.phases).filter(k=>['urban','nonUrban'].includes(k)||tank.phases[k].km||tank.phases[k].actual);
 const rows=phases.map(k=>row(k,tank.phases[k]));
 phases.push('total');rows.push(row('total',tank));
 const summary={name:t('fuel')+' · '+t(j.tab),heads:['fuelPhase','totalDistance','fuelDistance','fuelUsed','consumption'].map(t),rows,widths:[19,17,21,19,24],phases};
 if(j.summaryOnly)return [summary];
 const log={name:t('fuelLog')+' · '+t(j.tab),heads:['day','date','fuelType','station','fuelVolume','fuelReading','fuelSpan','intervalPhase','consumption'].map(t),
  rows:j.fuel.map(d=>[n(d.day),d.m.date||'—',tx(d.m.fuelType||d.m.fuel||'—'),d.m.fuelStation||d.m.station||'—',n(d.liters,2),n(d.odo,2),n(d.span,2),d.phase?t(d.phase==='unassigned'?'unknownPhase':d.phase):'—',n(d.rate,2)]),
  widths:[6,12,9,13,9,11,11,12,17]};
 return [summary,log];
}
function roadTables(j,fuel){
 if(fuel)return fuelTables(j);
 const heads=[t('day'),t('plan'),t('actual'),t('remain'),t('coveragePct')];
 const summary=r=>[n(r.days.size),n(r.km),r.unknown?t('unassigned'):r.recorded?n(r.actual):'—',r.unknown?'—':n(Math.max(0,r.km-r.actual)),r.unknown||!r.km?'—':n(100*r.actual/r.km)+pct()];
 return [
  {name:t('tracking')+' '+t(j.tab),heads:[t('route'),...heads],rows:j.types.map(r=>[t(r.kind),...summary(r)])},
  {name:t('program'),heads:[t('routeName'),t('route'),...heads],rows:j.routes.map(r=>[tx(r.label),t(r.kind),...summary(r)])},
  {name:t('byDay'),heads:[t('day'),t('date'),t('routeName'),t('route'),t('plan'),t('actual')],rows:j.days.map(d=>[n(d.day),d.m.date||'—',tx(d.label),roadNames(d),n(d.km),n(d.actual)])}
 ];
}
function roadMetrics({sum:s,tank},fuelView){
 return fuelView?[[t('totalDistance'),n(tank.actual,2)],[t('fills'),n(tank.fills)],[t('fuelTotal'),n(tank.liters,2)],[t('consumption'),n(tank.rate,2)]]:[[t('plan'),n(s.km)],[t('actual'),n(s.actual)],[t('remain'),n(Math.max(0,s.km-s.actual))],[t('coveragePct'),s.km?n(100*s.actual/s.km)+pct():'—'],...(s.unassigned?[[t('unassigned'),n(s.unassigned)]]:[])];
}
function fuelScene(phase){
 const city=phase==='urban';
 const skyline=`<path opacity=".13" d="M0 66h13V45h14v11h16V30h20v36h14V51h20V21h9v-5h7v5h10v45h10V42h17v24h7V54h17v17h14v-7h14v36H0Z"/>
  <path opacity=".45" d="M0 84V60h20V33l18-6v57h5V51h12v-8h14v41h9V16l10-6 10 6v68h9V57h17V37h17v47h7V61h19v23h16v16H0Z"/>
  <path d="M0 100V74h12V52h17v35h6V65h18V36h21v52h9V58h15v33h7V45h22v48h12V72h16v17h9v11Z"/>
  <path fill="none" stroke="#fff" opacity=".8" stroke-width="2.6" stroke-dasharray="3 4" d="M18 57v22m5-22v22m36-37v42m7-42v42m23-22v21m23-32v34m8-34v34"/>
  <path d="M0 86Q65 78 132 85t93 0v15H0Z"/>`;
 const mountains=`<path opacity=".15" d="M0 53 24 30l15 13L69 21l34 26 26-18 46 32 19-9 43 33v15H0Z"/>
  <path opacity=".55" d="M0 55 37 24l23 24L101 9l42 48 14-9 38 31 43 13v8H0Z"/>
  <path fill="#fff" opacity=".9" d="M17 41 37 24l14 15-12-6-4 6-4-4ZM76 33l25-24 23 26-15-9-5 5-7-8-7 9-5-3Z"/>
  <path opacity=".65" d="M0 50Q26 60 43 56T90 62Q132 86 180 67L240 100H0Z"/>
  <path d="M0 69q44-9 93 9 27-19 87 2 32 14 60 14v6H0Z"/>
  <path fill="#f2faff" d="M108 68Q78 75 119 80T92 100H52Q167 86 112 83T108 68Z"/>
  ${[[14,82,1.3],[31,82,.89],[47,83,.67],[149,86,.88],[165,87,1.18],[183,90,.63]].map(([x,y,s])=>`<path transform="translate(${x} ${y}) scale(${s})" d="M-1 0v-7h-9l6-9h-4l6-9h-3l5-11 5 11H2l6 9H4l6 9H1v7Z"/>`).join('')}`;
 return `<svg xmlns="http://www.w3.org/2000/svg" class="rd-fuel-scene" viewBox="0 0 240 100" preserveAspectRatio="xMinYMax meet" aria-hidden="true" fill="currentColor">
  <circle cx="${city?145:64}" cy="27" r="13" fill="#edb955"/><path opacity=".24" d="M4 20h15a5 5 0 0 1 10-1h12v2H4ZM147 39h18a7 7 0 0 1 14 0h12v2h-44Z"/>${city?skyline:mountains}</svg>`.replace(/>\s+</g,'><');
}
const fuelIcons=['mileage','fuel','drop','efficiency'];
function fuelPanel(j){
 const [summary,log]=fuelTables(j);
 const metrics=roadMetrics(j,true).map(([name,value],i)=>`<article class="report-metric rd-fuel-${fuelIcons[i]}">
  <span class="rd-fuel-symbol">${icon(fuelIcons[i])}</span><div><span>${esc(i===3?t('estimatedFuel'):name)}</span>
  <strong>${esc(value)}</strong>${i===3?'<small>'+esc(t('perHundred'))+'</small>':''}</div></article>`).join('');
 const phaseRows=summary.rows.map((row,i)=>{
  const key=summary.phases[i],main=key==='urban'||key==='nonUrban';
  return `<tr data-phase="${key}" class="${main?'rd-phase-panel':'rd-phase-extra'}">
   ${row.map((v,k)=>`<td data-label="${esc(main&&k===4?t('perHundred'):summary.heads[k])}">${k===0?icon(key):main&&k===4?fuelScene(key):''}<bdi>${esc(v)}</bdi></td>`).join('')}
  </tr>`;
 }).join('');
 const phases=`<table class="rd-fuel-phases" aria-label="${esc(t('fuelPhase'))}">
  <thead><tr>${summary.heads.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')}</tr></thead><tbody>${phaseRows}</tbody></table>`;
 const panel=card(summary.name,'<div class="report-metrics">'+metrics+'</div>'+phases,'','rd-fuel','fuel');
 if(!log)return panel;
 const records=log.rows.map((row,i)=>{
  const phase=j.fuel[i].phase;
  return row.map((v,k)=>{
   if(k===0)return '<span class="rd-fuel-day">'+icon('calendar')+esc(v)+'</span>';
   if(k===7&&phase)return `<span class="rd-fuel-tag" data-phase="${phase}">${icon(phase)}${esc(v)}</span>`;
   return k===8&&j.fuel[i].rate!==null?'<b>'+esc(v)+'</b>':esc(v);
  });
 });
 return panel+card(log.name,records.length?table(log.heads,records,'rd-fuel-log',true):empty('noFuel'),'','rd-fuel rd-fuel-history','fuelLog');
}
function roadView(fuel){
 if(fuel)return roadReports(true).map(fuelPanel).join('')||card(t('fuel'),empty('noData'));
 return journeys.map(j=>{
  const metrics='<div class="report-metrics">'+roadMetrics(j,false).map(([k,v])=>metric(k,v)).join('')+'</div>';
  return roadTables(j,false).map(({name,heads,rows},i)=>card(name+' · '+t('km'),(!i?metrics:'')+(rows.length?table(heads,rows.map(row=>row.map(esc)),!i?'route-progress-table':''):empty('noData')))).join('');
 }).join('')||card(t('routes'),empty('noData'));
}

function caseLegend(cases){return '<div class="reference-chart-legend">'+cases.map((c,i)=>'<span><i style="background:'+Charts.seriesColors[i%Charts.seriesColors.length]+'"></i><b class="report-user-text">'+esc(c.title)+'</b></span>').join('')+'</div>'}

function analysisPayload(){
 const grouped=new Map(),photos=[];
 const addPhoto=(src,caption)=>{if(!safeImage(src))return [];const id='photo-'+(photos.length+1);photos.push({id,caption,src});return [id]};
 for(const e of model.observations){
  const cid=R.categoryId(e.test),sid=e.test.sub||'custom';
  if(!grouped.has(cid))grouped.set(cid,{id:cid,title:tx(e.test.cat),subgroups:new Map()});
  const main=grouped.get(cid);if(!main.subgroups.has(sid))main.subgroups.set(sid,{id:sid,title:tx(e.test.sub),items:[]});
  const context=[testName(e.test),t(e.tab),period(e),e.date,roadNames(e),e.routeLabel].filter(Boolean).join(' · ');
  main.subgroups.get(sid).items.push({id:e.recordKey,testId:e.baseId,section:e.tab,day:e.day,phase:e.phase,legacy:e.legacy,route:roadNames(e),routeName:e.routeLabel||'',date:e.date||'',driver:e.driver||'',checkpoint:e.quarter?e.quarter*25:null,title:testName(e.test),instructions:tx(e.test.profile||''),score:e.score,evaluatorNote:e.note,images:addPhoto(e.photo,context)});
 }
 for(const [side,src] of Object.entries(settings().photos||{}))addPhoto(src,t('vehiclePhoto')+(side==='cover'?'':' · '+t(side)));
 const labels={date:'تاریخ',startTime:'ساعت شروع',endTime:'ساعت پایان',startKm:'کیلومتر شروع',endKm:'کیلومتر پایان',distanceKm:'پیمایش روز',driver:'راننده',passengers:'سرنشینان',temperature:'دمای هوا',weather:'آب‌وهوا',refueled:'سوخت‌گیری',fuelType:'نوع سوخت',fuelStation:'جایگاه سوخت',fuelLiters:'حجم سوخت (لیتر)',fuelOdometer:'کیلومتر هنگام سوخت‌گیری',breakdown:'خرابی',breakdownTime:'زمان خرابی',breakdownCause:'علت خرابی ثبت‌شده',correctiveAction:'اقدام اصلاحی ثبت‌شده',otherNotes:'سایر توضیحات',origin:'مبدا',destination:'مقصد'};
 const dailyForms=journeys.flatMap(j=>j.days).map(day=>{
  const form={...day.m.dailyInfo,...day.m,...day.m.dailyFormDraft},fields=[];
  for(const [key,old] of [['fuelType','fuel'],['fuelStation','station'],['fuelLiters','liters']])if(form[key]===undefined&&form[old]!==undefined)form[key]=form[old];
  for(const [key,name] of Object.entries(labels)){
   let value=form[key];if(value===null||value===undefined||value===''||Array.isArray(value)&&!value.length)continue;
   if(typeof value==='boolean')value=value?'بله':'خیر';if(Array.isArray(value))value=value.join(' / ');
   fields.push({name:tx(name),value:String(value)});
  }
  if(day.actual!==null)fields.push({name:t('actual')+' ('+t('km')+')',value:String(day.actual)});
  if(day.km>0)fields.push({name:t('plan')+' ('+t('km')+')',value:String(day.km)});
  const checklist=[];
  for(const group of window.BAMCO_PRE_DRIVE||[]){
   for(const item of group.items)if(Object.hasOwn(form.preDrive?.reviewed||{},item.key))checklist.push({name:tx(item.title),value:form.preDrive.reviewed[item.key]?'بررسی انجام شده؛ نتیجه سلامت ثبت نشده':'بررسی نشده'});
   if(form.preDrive?.comments?.[group.id])checklist.push({name:tx(group.title),value:form.preDrive.comments[group.id]});
  }
  const knownGroups=new Set((window.BAMCO_PRE_DRIVE||[]).map(g=>g.id));
  for(const [key,value] of Object.entries(form.preDrive?.comments||{}))if(!knownGroups.has(key)&&value)checklist.push({name:t('inspectionNotes'),value});
  for(const [i,leg] of (form.legMileage||[]).entries()){
   const route=day.legs.find(l=>(l.roadId||l.route||'')===leg.key);
   const label=route?.route||[route?.origin,route?.destination].filter(Boolean).join(' — ')||t('route')+' '+n(i+1);
   if(leg.km!==''&&leg.km!==null&&leg.km!==undefined)fields.push({name:t('actual')+' · '+label+' ('+t('km')+')',value:String(leg.km)});
  }
  if(form.preDrive?.note)checklist.push({name:t('inspectionNotes'),value:form.preDrive.note});
  return {section:t(day.tab),day:day.day,status:day.m.dailyFormDraft?'draft':Object.keys(day.m).length||day.actual!==null?'recorded':'planned',route:form.roadType?Contract.roadName(form.roadType,lang()):roadNames(day),routeName:form.origin||form.destination?[form.origin,form.destination].filter(Boolean).join(' — '):day.label==='—'?'':day.label,fields,checklist};
 }).filter(d=>d.fields.length||d.checklist.length);
 const specifications=specs().filter(([,v])=>v!=='—').map(([name,value])=>({name,value}));
 return {version:4,source:'BAMCO_FUNCTIONAL_RECORDED',language:lang(),promptId:Contract.promptId,vehicle:{model:title(),specifications},criteria:[...grouped.values()].map(c=>({...c,subgroups:[...c.subgroups.values()]})),dailyForms,photos};
}
function hasEvidence(){return model.observations.length||notes.length||Object.values(settings().photos||{}).some(safeImage)||journeys.some(j=>j.days.some(d=>d.actual!==null||Object.keys(d.m).length))}
function fingerprint(){const value=JSON.stringify(analysisPayload());let hash=2166136261;for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619);return Contract.promptId+'|'+value.length+'|'+(hash>>>0).toString(16)}
function download(sheets,name){api.exportFile(api.buildExcelReport(sheets),name,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
function reportSheets(){const m=model;let sheets=[{name:'Dashboard',rows:[[t('criterion'),t('average'),t('weight'),t('contribution'),t('scored'),t('scheduled')],...m.rows.map(r=>[tx(r.name),r.avg??'',r.weight,r.contribution??'',r.answered,r.total]),[t('final'),m.final??'']],widths:[50,18,18,20,20,20],percentCols:[2]},{name:'Test records',rows:[[t('section'),t('criterion'),t('sub'),t('test'),t('day'),t('route'),t('checkpoint'),t('average'),t('distance'),t('cumulative'),t('note')],...m.entries.map(e=>[t(e.tab),tx(e.test.cat),tx(e.test.sub),testName(e.test),e.day??'',t(e.routeId),e.quarter?e.quarter*25+'%':'',e.score,e.distance??'',e.cumulative??'',e.note])],widths:[25,35,45,70,12,25,16,14,18,22,70]}];
 for(const {id,name,items,heads} of noteGroups()){
  const headers=['section','day','date','driver','route',...heads].map(t);
  const rows=items.map(e=>[t(e.tab),period(e),e.date||'',e.driver||'',roadNames(e),...noteDetails(e)]);
  sheets.push({name,rows:[headers,...rows],widths:[25,14,18,24,24,...(id==='testNotes'?[32]:[]),48,70]});
 }
 const ctx=api.reportContext();for(const [tab,plan] of [['drive',ctx.drivePlan],['durability',ctx.durabilityPlan]]){const actual=ctx.snapshot.mileage[tab]||{},groups=new Map();for(const p of plan){const id=R.routeKind(p);if(!groups.has(id))groups.set(id,{target:0,actual:0,days:0});const g=groups.get(id);g.target+=p.km;g.actual+=Number.isFinite(R.num(actual[p.day]))?R.num(actual[p.day]):0;g.days++}sheets.push({name:tab==='drive'?'Drive routes':'Durability routes',rows:[[t('route'),t('day'),t('scheduled')+' '+t('km'),t('scored')+' '+t('km')],...[...groups].map(([id,g])=>[t(id),g.days,g.target,g.actual])],widths:[35,18,25,25]})}
 if(view.comparisons.length){const cases=[{title:title(),snapshot:api.snapshot()},...view.comparisons],metrics=cases.map(c=>R.build(c.snapshot,{mode:view.mode,category:view.category}));sheets.push({name:'Comparison',rows:[[t('criterion'),...cases.map(c=>c.title)],...R.criteria.map(c=>[tx(c.name),...metrics.map(m=>m.rows.find(r=>r.id===c.id)?.avg??'')])],widths:[40,...cases.map(()=>28)]})}

 const pointRows=Object.entries(R.pointSummary(m)).flatMap(([key,rows])=>
  rows.flatMap(r=>r.subs.map(sub=>[t(key+'Band'),tx(r.name),tx(sub)])));
 sheets.push({name:'Point groups',rows:[[t('pointSummary'),t('criterion'),t('sub')],...pointRows],widths:[35,40,65]});
 if(view.comparisons.length){const cases=[{title:title(),snapshot:api.snapshot()},...view.comparisons],metrics=cases.map(c=>R.build(c.snapshot,{mode:view.mode,category:view.category})),units=new Map();metrics.forEach(m=>m.units.forEach(u=>units.set(u.key,u)));sheets.push({name:'Test comparison',rows:[[t('section'),t('criterion'),t('test'),...cases.map(c=>c.title)],...[...units].map(([key,u])=>[t(u.tab),tx(u.test.cat),testName(u.test),...metrics.map(m=>m.units.find(v=>v.key===key)?.avg??'')])],widths:[25,40,70,...cases.map(()=>28)]})}
 return sheets;}
function exportCharts(includeComparison=true){const charts=[{name:t('performance'),svg:Charts.columns(model.rows,chartOptions(t('performance')))},{name:t('distribution'),svg:Charts.quality(model.histogram,gradeLabels(),chartOptions(t('distribution')))},{name:t('radar'),svg:Charts.radar(R.criteria,[{title:title(),rows:model.rows}],chartOptions(t('radar')))}];if(includeComparison&&view.comparisons.length){const cases=[{title:title(),snapshot:api.snapshot()},...view.comparisons],metrics=cases.map(c=>R.build(c.snapshot,{mode:view.mode,category:view.category}));charts.push({name:t('overlap'),svg:Charts.radar(R.criteria,metrics.map((m,i)=>({title:cases[i].title,rows:m.rows})),{...chartOptions(t('overlap')),compare:true})});charts.push({name:t('criterionComparison'),svg:Charts.grouped(R.criteria.map(c=>({id:c.id,name:tx(c.name)})),metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.rows.map(r=>[r.id,r.avg]))})),chartOptions(t('criterionComparison')))});
 cases.forEach((c,i)=>charts.push({name:t('radar')+' · '+c.title,svg:Charts.radar(R.criteria,[{title:c.title,rows:metrics[i].rows,color:Charts.seriesColors[i%Charts.seriesColors.length]}],{...chartOptions(t('radar')),compare:true})}));
 if(view.detail){const units=new Map();metrics.forEach(m=>m.units.filter(u=>u.categoryId===view.detail&&u.avg!==null).forEach(u=>units.set(u.key,u)));charts.push({name:t('testComparison'),svg:Charts.grouped([...units].map(([key,u])=>({id:key,name:t(u.tab)+' · '+testName(u.test)})),metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.units.map(u=>[u.key,u.avg]))})),{...chartOptions(t('testComparison')),detail:true})})}
 }return charts;}

function validReport(report){return report?.suggestions?.length===5&&report.suggestions.every(s=>['improvementOpportunity','linkedResultsReasoning','diagnosticTest','correctiveActionIfConfirmed'].every(k=>typeof s[k]==='string')&&Array.isArray(s.probableCauses)&&s.probableCauses.every(x=>typeof x==='string'))}
function photo(file){
 if(api.isReadOnly()||!file||!/^image\/(png|jpeg|webp)$/.test(file.type))return;
 const session=api.editSession();
 const task=new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=()=>reject(Error('Image read failed'));
  reader.onload=()=>{
   const image=new Image();image.onerror=()=>reject(Error('Image decode failed'));
   image.onload=()=>{
    try{
     if(session===api.editSession()&&current(view)){
      const scale=Math.min(1,1000/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
      canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
      const context=canvas.getContext('2d');
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      saveSettings({photos:{...settings().photos,cover:canvas.toDataURL('image/jpeg',.82)}});
      render();
     }
     resolve();
    }catch(error){reject(error)}
   };
   image.src=reader.result;
  };
  reader.readAsDataURL(file);
 });

 const v=view;
 api.trackPicture(task).then(()=>{if(current(v))return persist()}).catch(()=>{if(current(v)){v.error=t('photoError');render()}});
}
async function persist(){
 const v=view;
 if(!current(v)||api.isReadOnly())return;
 if(v.busy){v.again=true;return}
 v.busy=true;v.retry=false;v.saveStatus=t('saving');v.error='';
 const status=document.querySelector('.rd-status');if(status)status.textContent=v.saveStatus;
 try{
  do{v.again=false;v.retry=!await api.saveDraft()}while(current(v)&&v.again);
 }catch{v.retry=true}
 finally{
  v.busy=false;v.saveStatus=v.retry?saveMessage(false):'';
  if(current(v))render();
 }
}
async function listCases(){
 const v=view,token=++sequence;v.compareStatus=t('loading');render();
 try{
  const rows=await window.BAMCO_CASES.listCompleted();
  if(!current(v)||sequence!==token)return;
  v.caseList=rows.filter(c=>c.id!==caseKey&&c.status==='completed');
  v.selected=v.selected.filter(id=>v.caseList.some(c=>c.id===id));v.comparisons=[];v.compareStatus='';
 }catch{v.compareStatus=t('connectionError')}
 if(current(v)&&token===sequence)render();
}
async function compareCases(){
 const v=view,ids=v.selected.slice(0,5),token=++sequence;
 if(!ids.length)return;
 v.compareStatus=t('loading');v.comparisons=[];render();
 try{
  const rows=await Promise.all(ids.map(id=>window.BAMCO_CASES.read(id)));
  if(!current(v)||sequence!==token)return;
  v.comparisons=rows.filter((c,i)=>c.status==='completed'&&c.id===ids[i]&&c.snapshot);
  v.compareStatus=v.comparisons.length===ids.length?'':t('connectionError');
 }catch{v.compareStatus=t('connectionError')}
 if(current(v)&&token===sequence)render();
}
function comparisonData(){
 const cases=[{title:title()},...view.comparisons];
 const metrics=[model,...view.comparisons.map(c=>R.build(c.snapshot,{mode:c.assessment_type==='static'?'supplementary':c.assessment_type||view.mode,archived:true}))];
 const series=metrics.map((m,i)=>({title:cases[i].title,rows:m.rows,values:Object.fromEntries(m.rows.map(r=>[r.id,r.avg]))}));
 const items=R.criteria.filter(c=>series.some(s=>s.values[c.id]!=null)).map(c=>({id:c.id,name:tx(c.name)}));
 const deltas=items.map(c=>[c.name,...series.map((s,i)=>{
  const base=series[0].values[c.id],val=s.values[c.id];
  return !i?n(base,2):val==null?'—':n(val,2)+(base==null?'':'  ('+signed(base-val)+')');
 })]);
 return {cases,metrics,series,items,deltas};
}
function comparison(){
 let body=`<div class="rd-compare-toolbar"><b>${t('closed')}</b><div class="report-actions rd-compare-actions">${button(t('refresh'),'data-case-refresh')}${button(t('runCompare'),'data-case-compare','primary',!view.selected.length)}</div></div><p role="status">${esc(view.compareStatus)}</p>`;
 if(view.caseList)body+=view.caseList.length?'<div class="report-case-picker">'+view.caseList.map(c=>{
  const checked=view.selected.includes(c.id);
  return `<label><input type="checkbox" data-compare-id="${esc(c.id)}" ${checked?'checked':view.selected.length>=5?'disabled':''}>${user(c.title)}<small>${esc(formatDate(c.updated_at))}</small></label>`;
 }).join('')+'</div>':empty('noCases');
 if(!view.comparisons.length)return card(t('compare'),body);
 const {cases,metrics,series,items}=comparisonData(),legend=caseLegend(cases);
 body+='<div class="report-compare-cards">'+cases.map((c,i)=>`<article style="--series:${Charts.seriesColors[i]}">${user(c.title)}<strong>${n(metrics[i].final,2)} / ${n(100)}</strong><small>${t('completion')}</small>${completionMeter(metrics[i],'compare',c.title)}</article>`).join('')+'</div>';
 if(view.detail){
  const units=new Map();for(const m of metrics)for(const u of m.units)if(u.categoryId===view.detail&&u.avg!=null)units.set(u.key,u);
  const tests=[...units.values()].map(u=>({id:u.key,name:testName(u.test)}));
  const scores=metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.units.map(u=>[u.key,u.avg]))}));
  return card(t('testComparison'),'<div class="report-actions rd-compare-actions">'+button(t('backCompare'),'data-compare-back')+'</div>'+legend+chartFrame(Charts.grouped(tests,scores,{...chartOptions(t('testComparison')),detail:true}),'comparison-test-columns')+table([t('test'),...cases.map(c=>c.title)],tests.map(q=>[esc(q.name),...scores.map(s=>n(s.values[q.id]))])));
 }
 const toggles='<div class="report-actions rd-compare-actions">'+['overlap','separate'].map(k=>button(t(k),'data-radar-mode="'+k+'"',k===view.radarMode?'primary':'secondary')).join('')+'</div>';
 const charts=view.radarMode==='overlap'?legend+chartFrame(Charts.radar(R.criteria,series,{...chartOptions(t('overlap')),compare:true}),'comparison-radar-overlay'):'<div class="rd-radars">'+series.map((s,i)=>'<article>'+user(s.title)+radar(s.rows,true,s.title,Charts.seriesColors[i])+'</article>').join('')+'</div>';
 const differences=table([t('criterion'),...cases.map(c=>c.title)],items.map(c=>[button(c.name,'data-compare-detail="'+c.id+'"','report-text-button'),...series.map((s,i)=>{
  const base=series[0].values[c.id],val=s.values[c.id],diff=base-val;
  return n(val,2)+(i&&base!=null&&val!=null?`<bdi dir="ltr" class="rd-delta ${diff>0?'plus':diff<0?'minus':''}">${signed(diff)}</bdi>`:'');
 })]));
 return card(t('compare'),body)+card(t('comparisonRadar'),toggles+charts)+card(t('difference')+' · '+t('out10'),differences)+card(t('criterionComparison'),legend+chartFrame(Charts.grouped(items,series,chartOptions(t('criterionComparison'))),'comparison-criterion-columns'));
}
const endpoint='https://cwpfzvcwuiawjtvsnpkq.supabase.co/functions/v1/vehicle-technical-review';
const review=()=>view.transientTechnical||settings().technicalReview;
const getPrompt=()=>view.prompt??activePromptRow?.definition?.content??Contract.prompt(lang());
function suggestions(){
 const list=review()?.report?.suggestions||[];
 return {heads:['opportunity','reasoning','causes','diagnostic','correction','relatedStandards'].map(t),rows:list.map(s=>[s.improvementOpportunity,s.linkedResultsReasoning,s.probableCauses.join(' / '),s.diagnosticTest,s.correctiveActionIfConfirmed,[s.relatedStandards||t('standardUnverified'),...(s.standardSources||[]).map(a=>a.url)].join('\n')])};
}
function technical(){
 const saved=review(),{heads,rows}=suggestions();
 const field=`<label class="field">${t('prompt')}<textarea id="rdPrompt" dir="auto" maxlength="12000" rows="8" ${view.running?'readonly':''}>${esc(getPrompt())}</textarea></label>`;
 const controls=`<div class="report-actions">${button(t('send'),'data-ai-run','primary',view.running||!hasEvidence()||!getPrompt().trim())}</div>`;
 const cells=rows.map((r,i)=>r.map((v,col)=>col===5?user(saved.report.suggestions[i].relatedStandards||t('standardUnverified'))+(saved.report.suggestions[i].standardSources||[]).filter(a=>/^https:\/\//.test(a.url)).map(a=>'<a class="rd-standard-source" target="_blank" rel="noopener noreferrer" href="'+esc(a.url)+'">'+esc(a.title||t('source'))+'</a>').join(''):user(v)));
 const results=rows.length?(saved.fingerprint!==fingerprint()?'<p>'+t('analysisStale')+'</p>':'')+`<p>${t('lastAnalysis')} · ${esc(formatDate(saved.at))}</p>`+(saved.prompt&&saved.prompt!==getPrompt()?'<details><summary>'+t('analysisSaved')+'</summary>'+user(saved.prompt)+'</details>':'')+table(heads,cells,'rd-analysis-table'):'';
 return card(t('technical'),field+controls+'<p role="status">'+esc(view.aiStatus||(!hasEvidence()?t('empty'):''))+'</p>'+results);
}
async function loadPrompt(){
 if(activePromptRow)return;
 const v=view;
 try{
  activePromptRow=await window.BAMCO_BANKS.activePrompt();
  if(!current(v)||v.tab!=='technical')return;
  const field=$('rdPrompt');
  if(field&&v.prompt===null)field.value=getPrompt();
  document.querySelector('[data-ai-run]').disabled=!!v.running||!hasEvidence()||!getPrompt().trim();
 }catch{/* A manually supplied prompt works without a bank entry. */}
}
async function runAI(){
 const v=view,prompt=getPrompt();
 if(v.running||!hasEvidence()||!prompt.trim())return;
 const payload={...analysisPayload(),prompt},stamp=fingerprint(),language=lang();
 if(new TextEncoder().encode(JSON.stringify(payload)).length>10000000||payload.photos.length>300){v.aiStatus=t('analysisLarge');render();return}
 v.running=true;v.prompt=prompt;v.aiStatus=t('analyzing');render();
 try{
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await window.BAMCO_PORTAL.token()},body:JSON.stringify(payload),signal:AbortSignal.timeout(145000)});
  const result=await response.json();
  if(!response.ok||!result.ok||!validReport(result.report))throw Error(result.openaiCode||result.error||'review');
  if(!current(v))return;
  const entry={report:result.report,prompt,fingerprint:stamp,at:new Date().toISOString(),language,model:result.model,promptId:result.promptId||'custom'};
  v.aiStatus='';
  if(api.isReadOnly())v.transientTechnical=entry;
  else{saveSettings({technicalReview:entry});await persist()}
 }catch(error){v.aiStatus=t(error.message==='payload_too_large'?'analysisLarge':error.message==='insufficient_quota'?'apiQuota':error.message==='openai_key_missing'?'apiMissing':(error.name==='TimeoutError'||error.message==='openai_timeout')?'apiTimeout':'analysisFailed')}
 finally{v.running=false;if(current(v))render()}
}

function saveMessage(ok){
 const index={fa:0,en:1,zh:2}[lang()];
 return (ok?['داشبورد ذخیره شد.','Dashboard saved.','仪表板已保存。']:['ذخیره تأیید نشد. دوباره تلاش کنید.','Save failed. Try again.','保存失败，请重试。'])[index];
}

function pdfData(){
 const s=settings(),blocks=[];
 const heading=label=>blocks.push({label});
 const section=(section,label)=>blocks.push({section,label});
 const grid=(heads,rows,widths,options)=>blocks.push({heads,rows:rows.length?rows:[[t('noData')]],widths,...options});
 const chart=(label,svg,height)=>blocks.push({label,svg,height});
 const pictures=[[t('vehiclePhoto'),coverPhoto(s.photos)]];
 const initial=exportCharts(false);
 section('overview',t('overview'));
 chart(initial[0].name,initial[0].svg,473);
 chart(initial[1].name,initial[1].svg,385);
 if(model.rows.some(r=>r.visual>0))chart(initial[2].name,initial[2].svg,550);
 section('summary',t('summary'));
 grid([t('criterion'),t('average'),t('weight'),t('contribution'),t('completion')],model.rows.map(r=>[tx(r.name),n(r.avg,2),n(r.weight*100,3)+pct(),n(r.contribution,2),ratio(r.answered,r.total)]),[31,13,16,17,23],{meters:model.rows.map(answerProgress)});
 section('points',t('pointSummary'));
 for(const [band,groups] of Object.entries(R.pointSummary(model))){
  const count=groups.reduce((sum,g)=>sum+g.subs.length,0);
  const rows=groups.map(g=>[tx(g.name),g.subs.map(tx).join(' • ')]);
  blocks.push({band,heads:[t(band+'Band'),t('sub')+' · '+n(count)],rows:count?rows:[['—','—']],widths:[32,68]});
 }
 section('notes',t('feedback'));
 for(const {id,items,heads,widths} of noteGroups()){
  heading(t(id));
  grid(['day','route',...heads].map(t),items.map(e=>[noteContext(e),roadNames(e),...noteDetails(e)]),widths);
 }
 section('technical',t('technical'));
 if(review()?.report&&review().fingerprint!==fingerprint())grid([t('analysisStale')],[[t('lastAnalysis')+' · '+formatDate(review().at)]]);
 const suggestionsTable=suggestions();grid(suggestionsTable.heads,suggestionsTable.rows);blocks.at(-1).kind='analysis';
 section('compare',t('compare'));
 if(view.comparisons.length){
  const {series,deltas,metrics,cases,items}=comparisonData();
  grid([t('vehicle'),t('final'),t('completion')],cases.map((c,i)=>[c.title,n(metrics[i].final,2),answerProgress(metrics[i]).percent]),[43,24,33],{meters:metrics.map(answerProgress)});
  chart(t('comparisonRadar'),Charts.radar(R.criteria,series,{...chartOptions(t('overlap')),compare:true}),480);
  blocks.push({legend:cases.map((c,i)=>[c.title,Charts.seriesColors[i]])});
  heading(t('difference'));
  grid([t('criterion'),...cases.map(c=>c.title)],deltas,[26,...cases.map(()=>74/cases.length)]);
  for(let offset=0;offset<items.length;offset+=5){
   chart(t('criterionComparison'),Charts.grouped(items.slice(offset,offset+5),series,chartOptions(t('criterionComparison'))),395);
   blocks.push({legend:cases.map((c,i)=>[c.title,Charts.seriesColors[i]])});
  }
  for(const [i,c] of series.entries())if(c.rows.some(r=>r.visual>0))chart(c.title,Charts.radar(R.criteria,[{...c,color:Charts.seriesColors[i]}],{...chartOptions(t('radar')),compare:true}),470);
 }else grid([t('closed')],[]);
 for(const fuel of [true,false]){
  section(fuel?'fuel':'routes',t(fuel?'fuel':'routes'));
  if(!journeys.length){heading(t(fuel?'fuel':'routes'));grid([t(fuel?'fuel':'routes')],[])}
  for(const j of roadReports(fuel)){
   heading(t(fuel?'fuel':'routes')+' · '+t(j.tab)+(fuel?'':' · '+t('km')));
   const top=roadMetrics(j,fuel);
   grid(top.map(x=>x[0]),[top.map(x=>x[1])],undefined,fuel?{kind:'fuelMetrics',symbols:fuelIcons.map(key=>icons[key])}:undefined);
   for(const [i,a] of roadTables(j,fuel).entries()){
    if(!fuel||i)heading(a.name);
    grid(a.heads,a.rows,a.widths,a.phases?{phases:a.phases,symbols:a.phases.map(key=>icons[key])}:undefined);
   }
  }
 }
 section('details',t('details')+' · '+t('trends'));
 for(const r of model.rows){
  heading(tx(r.name));
  grid([t('sub'),t('test'),t('average'),t('completion'),t('trends')],r.units.map(u=>[tx(u.test.sub),testName(u.test),n(u.avg,2),ratio(u.answered,u.total),{values:u.entries.map(e=>e.score)}]),[23,34,11,14,18]);
 }
 section('quality',t('qualityTests'));
 grid(['qualityGrade','section','criterion','test','recordCount'].map(t),qualitySummaryRows(),[18,12,19,43,8]);
 section('records',t('records'));
 grid([t('section'),t('day'),t('date'),t('route'),t('test'),t('score'),t('distance'),t('note')],model.observations.slice().sort(order).map(e=>[t(e.tab),period(e)||'—',e.date||'—',[roadNames(e),e.quarter?n(e.quarter*25)+pct():''].filter(Boolean).join(' · '),testName(e.test),n(e.score),n(e.distance),e.note||'—']),[11,7,11,12,24,7,10,18]);
 const evidence=model.observations.filter(e=>safeImage(e.photo)).map(e=>[testName(e.test)+' · '+period(e),e.photo]);
 if(evidence.length){section('photos',t('photos'));blocks.push({pictures:evidence})}
 const prompt=review()?.prompt||getPrompt();
 if(prompt){section('prompt',t('prompt'));grid([t('prompt')],[[prompt]]);if(review()?.prompt&&getPrompt()!==prompt)grid([t('currentPrompt')],[[getPrompt()]])}
 const summary=R.pointSummary(model),attention=[];
 for(const band of ['weakness','review'])for(const group of summary[band])for(const sub of group.subs)attention.push({criterion:tx(group.name),name:tx(sub),score:R.pointDetails(model,group.id,[sub]).average});
 attention.sort((a,b)=>a.score-b.score);
 const meter=answerProgress(model);
 const executive={meter,metrics:[[t('completion'),meter.percent],[t('recordCount'),n(model.entries.length)],[t('ratedCriteria'),n(model.rows.filter(r=>r.avg!==null).length)]],groups:Object.entries(summary).map(([key,rows])=>({key,label:t(key+'Band'),count:rows.reduce((sum,g)=>sum+g.subs.length,0)})),attention:attention.slice(0,5).map(a=>[a.criterion,a.name,n(a.score,2)]),attentionHeads:[t('criterion'),t('sub'),t('average')+' / '+n(10)]};
 const reportLabels=Object.fromEntries(['contents','executiveSummary','executiveEdition','reportDate','reportPages','backContents','priorityScores','classification','noData','currentPrompt'].map(k=>[k,t(k)]));
 return {executive,reportLabels,lang:lang(),title:title(),font:getComputedStyle(document.body).fontFamily,rtl:lang()==='fa',brand:$('brandName')?.textContent||'BAMCO',subtitle:t('pdf'),rawScore:model.final,decision:model.decision,specTitle:t('specs'),date:s.date||formatDate(new Date()),score:n(model.final,2),result:t(model.decision),final:t('final'),out:t('out100'),weight:weightTitle(),provisional:model.provisional&&model.final!==null?t('provisional'):'',progress:model.completion,answered:t('completion')+'    '+ratio(model.answered,model.total),pct:meter.percent,specs:specs(),bands:bands.map(([range,k])=>[t(range),t(k),k]),pictures,blocks};
}
async function pdf(){
 const v=view;if(v.pdf)return;
 v.pdf=true;v.error='';const btn=document.querySelector('[data-dashboard-pdf]');btn.disabled=true;btn.textContent=t('pdfWait');
 try{
  await api.waitForImages();if(!current(v))return;
  data();const source=pdfData();
  const blob=await window.BAMCO_REPORT_PDF.create(source,()=>current(v));
  if(current(v))api.exportFile(blob,source.subtitle+' - '+source.title.replace(/[\\/:*?"<>|]/g,'-').slice(0,60)+'.pdf','application/pdf');
 }catch(error){if(current(v)){console.error(error);v.error=t('pdfError')}}
 finally{v.pdf=false;if(current(v))render()}
}
function changeTab(tab,extra={}){
 view.tab=tab;view.detail='';view.filters=resetFilters();Object.assign(view,extra);
 render();
 const panel=$('assessmentDashboard');
 if(panel.getBoundingClientRect().top<0)panel.scrollIntoView({block:'start',behavior:'instant'});
 if(tab==='compare'&&view.caseList===null)listCases();
 if(tab==='technical')loadPrompt();
}
document.addEventListener('click',async event=>{
 if(document.body.dataset.view!=='results')return;
 const b=event.target.closest('button,[data-point],svg [data-report-detail],svg [data-compare-detail]');
 if(!b)return;
 const d=b.dataset;
 if(d.dashboardPdf!==undefined)return pdf();
 if(!b.closest('#assessmentDashboard'))return;
 if('classification' in d)return classification();
 if('qualityGrade' in d)return showQuality(Number(d.qualityGrade));
 if(d.reportTab)return changeTab(d.reportTab);
 if('reportDetail' in d)return changeTab('details',{detail:d.reportDetail});
 if(d.reportTrend)return changeTab('trends',{filters:{...resetFilters(),test:d.reportTrend}});
 if('caseRefresh' in d)return listCases();
 if('caseCompare' in d)return compareCases();
 if('compareBack' in d||d.compareDetail)return changeTab('compare',{detail:d.compareDetail||''});
 if(d.radarMode){view.radarMode=d.radarMode;render()}
 if('pointGroup' in d)return showPointGroup(Number(d.pointGroup));
 if('point' in d)return showPoint(view.dots?.[Number(d.point)]);
 if('enlarge' in d||'evidence' in d){const img=b.querySelector('img');return popup(img.alt,img.outerHTML)}
 if(d.page){view.filters.page+=Number(d.page);render();$('assessmentDashboard').scrollIntoView({block:'start'})}
 if('retrySave' in d)return persist();
 if('aiRun' in d)return runAI();
});
document.addEventListener('change',event=>{
 const el=event.target;if(!el.closest('#assessmentDashboard'))return;
 if(el.id==='reportDetailCriterion'){
  view.detail=el.value;render();
  $('reportDetailCriterion')?.closest('.vehicle-dropdown')?.querySelector('.vehicle-dropdown-trigger')?.focus({preventScroll:true});
  return;
 }
 const field={reportTrendTest:'test',reportTrendRoute:'road',reportCategory:'category',reportDay:'day'}[el.id];
 if(field){view.filters[field]=el.value;view.filters.page=0;if(field!=='test')view.filters.test='';render()}
 if(el.dataset.reportPhoto==='cover')photo(el.files?.[0]);
 if(el.dataset.compareId){
  sequence++;view.compareStatus='';const id=el.dataset.compareId;
  if(el.checked&&view.selected.length<5)view.selected.push(id);
  if(!el.checked)view.selected=view.selected.filter(x=>x!==id);
  view.comparisons=[];render();
 }
});
document.addEventListener('keydown',event=>{
 if(!['Enter',' '].includes(event.key))return;
 const target=event.target.closest('#assessmentDashboard svg [role=button]');
 if(target){event.preventDefault();target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}
});
document.addEventListener('input',event=>{
 const field=event.target;
 if(field.id==='rdPrompt'){view.prompt=field.value;document.querySelector('[data-ai-run]').disabled=view.running||!hasEvidence()||!view.prompt.trim()}
});
document.addEventListener('bamco:assessment-close',()=>{view=null;model=null;journeys=notes=null;sequence++;document.querySelector('.rd-dialog')?.remove()});
document.addEventListener('bamco:render',()=>{if(document.body.dataset.view!=='results')document.querySelector('.rd-dialog')?.remove()});
new MutationObserver(()=>{if(lang()!==lastLanguage){lastLanguage=lang();render()}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.BAMCO_DASHBOARD={render,exportCharts,pointBands:()=>model.pointBands,model:()=>model,reportSheets,analysisPayload,validReport,pdfData};
})();
