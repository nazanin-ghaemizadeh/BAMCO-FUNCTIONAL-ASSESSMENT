(function(){
'use strict';
const Art=window.BAMCO_REPORT_ART,art=Art.image;
const Charts=window.BAMCO_REPORT_CHARTS,Contract=window.BAMCO_REVIEW_CONTRACT;
const R=window.BAMCO_REPORT,api=window.BAMCO_ASSESSMENT,$=id=>document.getElementById(id);
const lang=()=>window.BAMCO_I18N?.language||'fa',t=key=>window.BAMCO_DASHBOARD_TEXT?.[key]?.[lang()==='fa'?0:lang()==='zh'?2:1]||key;
const databaseOnlyReadings=()=>R.databaseOnlyReadings(model?.snapshot?.missions?.['readingPolicy:general']);
const markedText=(value,simulated,mode=view?.mode)=>simulated&&!databaseOnlyReadings()?value+' ('+R.simulationLabel(lang(),mode)+')':value;
const dayLabel=day=>lang()==='zh'?'第'+n(day)+'天':t('day')+' '+n(day);
const period=e=>e.phase?(lang()==='zh'?'第'+n(e.phase)+'阶段':(lang()==='fa'?'فاز ':'Phase ')+n(e.phase)):e.day?dayLabel(e.day):'';
const displayDigits=value=>window.BAMCO_I18N?.displayDigits?.(value)??value;
const printDigits=(value,locale)=>locale==='fa'?value:window.BAMCO_LATIN_DIGITS?.(value)??String(value??'').replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16).replace(/٫/g,'.').replace(/٬/g,',').replace(/٪/g,'%');
const dateDigits=value=>value?window.BAMCO_I18N?.formatDigits(value)??value:value;
const testName=test=>/^(CUSTOM-|custom-)/.test(test.id)?(window.BAMCO_COMMENTS?.reviewed?.(test.name,lang())??test.name):tx(test.name);
const plainHeh=value=>window.BAMCO_I18N?.plainHeh?.(value)??String(value??'').replace(/[\u0629\u06c0]/g,'ه');
const tx=value=>lang()==='fa'?plainHeh(value).replace(/\u064a/g,'ی').replace(/\u0643/g,'ک'):window.BAMCO_I18N?.text(value)||value,esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
function bars(rows){
 const label=t('performance'),screenWidth=Math.max(298,24+rows.length*(lang()==='en'?144:120));
 return `<div class="rd-columns" dir="ltr">
  ${Charts.columnAxis(n)}
  <div class="reference-chart-scroll" data-chart-container="weighted-columns" role="region" aria-label="${esc(label)}" tabindex="0" dir="ltr" style="--column-width:${screenWidth}px">
   ${Charts.columns(rows,{...chartOptions(label),screenWidth})}
  </div>
 </div>`;
}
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
const radarCriteria=()=>model.rows.filter(r=>r.visual>0);
function radarRows(axes,subcriteria=false){
 const locale={fa:0,en:1,zh:2}[lang()];
 return axes.map((r,i)=>{
  const name=subcriteria&&r.labels?.[locale]||tx(r.name);
  const ink=Charts.radarColors[(subcriteria?i:Number(r.id.slice(1))-1)%Charts.radarColors.length];
  const hint=[name,t('average')+' '+n(r.avg,2)+' / '+n(10),t('weight')+' '+n(r.weight*100,2)+pct(),t('radarValue')+' '+n(r.visual,2)+' / '+n(100)].join(' · ');
  return {id:r.id,name,visual:r.visual,ink,hint};
 });
}
// A report always shows all scored criteria, even when the dashboard is drilled into one.
function mainRadar(rows=radarRows(radarCriteria())){
 return Charts.subRadar(rows,{...chartOptions(t('radar')),overview:true});
}
function radarContent(){
 const main=radarCriteria(),selected=main.find(c=>c.id===view.radarCriterion);
 view.pointGroups=[];
 if(!selected)view.radarCriterion='';
 if(!main.length)return empty();
 const axes=selected?R.radarSubcriteria(model,selected.id):main;
 const rows=radarRows(axes,!!selected);
 if(selected)view.pointGroups=axes.map((r,i)=>({id:JSON.stringify(['radar',selected.id,r.name]),criterion:selected.id,subs:[r.name],label:rows[i].name,radar:r}));
 const heading=selected?t('subRadar')+' · '+tx(selected.name):t('allCriteria');
 const all=icon('overview')+esc(t('allCriteria'));
 const steps=main.length>1?`<div class="rd-radar-steps">
  <button type="button" data-radar-step="-1">${icon('down')}${esc(t('radarPrev'))}</button>
  <button type="button" data-radar-step="1">${esc(t('radarNext'))}${icon('down')}</button>
 </div>`:'';
 const nav=selected?`<button type="button" data-radar-criterion="">${all}</button>
   <strong aria-live="polite">${icon(selected.id)}${esc(tx(selected.name))}</strong>${steps}`:
  `<strong>${all}</strong><span>${esc(t('radarExplore'))}</span>`;
 const header='<div class="rd-radar-nav">'+nav+'</div>';
 if(!rows.length)return header+empty('radarEmpty');
 const key=rows.map((r,i)=>{
  const attr=selected?'data-point-group="'+i+'" aria-haspopup="dialog"':'data-radar-criterion="'+esc(r.id)+'"';
  return `<li style="--axis:${r.ink}"><button type="button" ${attr} title="${esc(r.hint)}">
   <b>${n(i+1)}</b><span>${esc(r.name)}<small>${esc(t('average'))} <bdi>${n(axes[i].avg,2)} / ${n(10)}</bdi> · ${esc(t('weight'))} <bdi>${n(axes[i].weight*100,2)}${pct()}</bdi></small></span>
   <strong>${n(r.visual,1)}</strong>
   ${rows.length<3?'<i aria-hidden="true" style="--value:'+r.visual+'%"></i>':''}</button></li>`;
 }).join('');
 const svg=selected?Charts.subRadar(rows,chartOptions(heading)):mainRadar(rows);
 return header+`<figure class="rd-radar-figure${rows.length<3?' is-sparse':''}">
   <div class="rd-radar-stage">${svg}</div>
   <ol class="rd-axis-key" aria-label="${esc(heading)}">${key}</ol>
   ${selected?'<figcaption>'+esc(t('radarInspect'))+'</figcaption>':''}
  </figure>`;
}
function navigateRadar(data,keyboard){
 const host=$('reportRadarContent'),prior=view.radarCriterion;
 if(!host)return;
 if('radarStep' in data){
  const main=radarCriteria(),index=main.findIndex(c=>c.id===prior);
  if(index<0)return;
  view.radarCriterion=main[(index+Number(data.radarStep)+main.length)%main.length].id;
 }else view.radarCriterion=data.radarCriterion;
 host.innerHTML=radarContent();
 if(keyboard){
  const selector=data.radarStep?'[data-radar-step="'+data.radarStep+'"]':
   view.radarCriterion?'button[data-radar-criterion=""]':'[data-radar-criterion="'+prior+'"]';
  const targets=Array.from(host.querySelectorAll(selector));
  (targets.find(el=>el.getClientRects().length)||targets[0])?.focus({preventScroll:true});
 }
 if(host.getBoundingClientRect().top<0)host.scrollIntoView({block:'start',behavior:'instant'});
}
function overviewRadar(){
 return card(t('radar'),'<div id="reportRadarContent">'+radarContent()+'</div>','','rd-radar-card','radar');
}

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
function criterionArt(id){
 const {ink,wash}=Art.get(id);
 return {id,path:icons[id]||icons.category,ink,wash};
}
function criterionLabel(id,label,action){
 return `<span class="rd-criterion-label">${art(id)}${action?button(label,action+'="'+esc(id)+'"','report-text-button'):esc(label)}</span>`;
}
function highlights(rows){
 const rated=rows.filter(r=>r.weight>0&&r.avg!=null);
 if(rated.length<2)return [];
 const list=[];
 for(const [label,key,symbol,dir] of [['highestAverage','avg','award',1],['lowestAverage','avg','focus',-1],['largestContribution','contribution','share',1]]){
  const best=Math.max(...rated.map(r=>dir*r[key]))*dir;
  const same=rated.filter(r=>n(r[key],2)===n(best,2));
  if(same.length===rated.length)continue;
  const {ink,wash}=Art.get(symbol);
  list.push({label:t(label),symbol,path:icons[symbol],ink,wash,value:n(best,2),scale:n(key==='avg'?10:100),items:same.map(r=>({name:tx(r.name),id:r.id}))});
 }
 return list;
}
function summaryTable(m){
 const top=highlights(m.rows);
 const callouts=top.map(a=>`<article style="${Art.style(a.symbol)}">
  ${art(a.symbol)}<div><span>${esc(a.label)}</span>
  <bdi dir="ltr">${a.value}<small> / ${a.scale}</small></bdi>
  <footer>${a.items.map(r=>button(r.name,'data-report-detail="'+esc(r.id)+'"','report-text-button')).join(' · ')}</footer></div></article>`);
 const tiles=m.rows.map(r=>`<article class="rd-criterion-tile" style="${Art.style(r.id)}">
  ${art(r.id)}<div><h3>${button(tx(r.name),'data-report-detail="'+esc(r.id)+'"','report-text-button')}</h3>
  <dl><div><dt>${t('average')} <bdi dir="ltr">/ ${n(10)}</bdi></dt><dd>${scoreCell(r.avg)}</dd></div>
  <div><dt>${t('weight')}</dt><dd><bdi dir="ltr">${n(r.weight*100,3)}${pct()}</bdi></dd></div>
  <div><dt>${t('contribution')}</dt><dd>${n(r.contribution,2)}</dd></div></dl></div>
  ${completionMeter(r,'summary',tx(r.name))}</article>`);
 return (top.length?'<div class="rd-leaders">'+callouts.join('')+'</div>':'')+'<div class="rd-criterion-grid">'+tiles.join('')+'</div>';
}
function scoreCell(value){
 return value==null?'—':`<bdi class="rd-point-score ${Contract.band(value)||''}">${n(value,2)}</bdi>`;
}
function safeImage(src){return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/.test(String(src))?src:''}
function formatDate(value){if(!value)return '';const date=new Date(value);return Number.isNaN(date.valueOf())?value:date.toLocaleDateString(lang()==='fa'?'fa-IR':lang()==='zh'?'zh-CN':'en-US',{timeZone:'Asia/Tehran'})}
function details(){
 const choices=[['',t('allCriteria')],...model.rows.map(row=>[row.id,tx(row.name)])];
 const picker='<div class="rd-detail-filter">'+selector('reportDetailCriterion',t('criterion'),choices,view.detail)+'</div>';
 const rows=model.rows.filter(row=>!view.detail||row.id===view.detail);
 const body=rows.map(row=>{
  const groups=[...new Set(row.units.map(u=>u.test.sub))].map(sub=>{
   const units=row.units.filter(u=>u.test.sub===sub);
   return `<section class="report-sub" style="${Art.style(row.id)}">
    <div class="rd-subject">${art(row.id)}<div>${!view.detail?'<small>'+esc(tx(row.name))+'</small>':''}<h3>${esc(tx(sub))}</h3></div></div>
    <div class="rd-test-grid">${units.map(u=>`<article>
     <div><small>${esc(t(u.tab))}</small><h4 class="${/^(CUSTOM|custom)/.test(u.test.id)?'report-user-text':''}">${esc(testName(u.test))}</h4></div>
     <dl><div><dt>${t('average')}</dt><dd>${scoreCell(u.avg)}</dd></div>
     <div><dt>${t('scored')}</dt><dd>${n(u.answered)}</dd></div>
     <div><dt>${t('scheduled')}</dt><dd>${n(u.total)}</dd></div></dl>
     <button type="button" class="report-text-button" data-report-trend="${esc(u.key)}">${icon('trends')}${t('records')}</button>
    </article>`).join('')}</div></section>`;
  }).join('');
  return '<section class="report-criterion" data-criterion-id="'+row.id+'" aria-label="'+esc(tx(row.name))+'">'+groups+'</section>';
 }).join('');
 return card(t('details'),picker+body);
}

let view,analysisSession,model,caseKey,journeys,notes,sequence=0,lastLanguage=lang();
const tabs=['overview','opinions','alignment','equipment','bed','summaryNav','details','trends','pointSummary','feedback','technical','compare','fuel','routes'];
const icons={
 alignment:'M9 3h6v4H9zM9 5H5v16h14V5h-4M8 11l2 2 5-4M8 17h8',
 opinions:'M5 3h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-9l-6 3v-3H3V5a2 2 0 0 1 2-2ZM8 11l3 3 6-7',
 bed:'M3 16 16 3l5 5L8 21zM7 12l3 3m0-6 2 2m1-5 3 3',
 equipment:'M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M2 12h20m-12-1v3h4v-3',
 driver:'M12 3a4 4 0 1 1-.01 0M4 21v-2a8 6 0 0 1 16 0v2Z',
 quote:'M10 6q-7 0-7 8v4h7v-7H6q1-2 4-2ZM21 6q-7 0-7 8v4h7v-7h-4q1-2 4-2Z',
 target:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l8-8M16 8V4l4-3v4h3l-3 3z',
 finish:'M5 22V3m0 1Q8 1 13 4t8 0v10q-3 3-8 0t-8 0M9 4v9M13 5v9M17 6v9M5 9q4-3 8 0t8 0',
 award:'M7 3h10v5q0 7-5 7T7 8zM7 5H3q0 7 5 6M17 5h4q0 7-5 6M12 15v5M7 21h10',
 focus:'M9 3H4v5m11-5h5v5M9 21H4v-5m11 5h5v-5M12 7a5 5 0 1 0 .1 0M12 11v2',
 share:'M10 3a9 9 0 1 0 11 11H10ZM14 2v8h8a9 9 0 0 0-8-8Z',
 C1:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
 C2:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 C3:'M4 3l2 11q0 2 3 2h10M8 5a2 2 0 1 1 4 0 2 2 0 0 1-4 0M9 9l2 4h6l4 7M7 20h8',
 C4:'M3 8h10a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2.5-2.5M4 16h10a3 3 0 1 1-3 3',
 C5:'M12 2a10 10 0 1 0 .1 0M3 10h18M12 21v-6m-9-4q7 1 9 6 2-5 9-6M10 7h4',
 C6:'M14 2 4 14h7l-1 8 10-13h-7z',
 C7:'M4 17Q1 8 12 6q6-1 8-4 3 21-12 17M3 22l12-11',
 C8:'M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4',
 C9:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3',
 C10:'M8 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0M11 10v7m6-11h4m-4 4h3',
 C11:'M12 3v17M6 21h12M4 6h16M6 6l-4 9q4 4 8 0ZM18 6l-4 9q4 4 8 0Z',
 C12:'M3 21V10l7-4v5l6-4v4l4-2v12zM7 16h1m3 0h1m3 0h1M17 8V3h3v6',
 C13:'M20 8A9 9 0 1 0 21 15M20 3v5h-5M8 12l3 3 5-6',
 C14:'M3 21l5-12 11-5 2 2-5 11ZM4 20l7-7M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 C15:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
 info:'M12 2a10 10 0 1 1-.01 0M12 11v6M12 7v.5',
 approval:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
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
 workbook:'M4 3h16v18H4z M4 9h16 M4 15h16 M10 9v12 M15 9v12',
 pdf:'M6 3h9l4 4v14H5V3h1 M14 3v5h5 M12 10v7m-3-3 3 3 3-3',
 camera:'M3 7h4l2-3h6l2 3h4v13H3z M12 10a3.5 3.5 0 1 0 .01 0',
 car:'M3 17v-6l3-6h12l3 6v6z M3 11h18 M6 14h2 M16 14h2 M5 17v3h2v-3 M17 17v3h2v-3',
 radar:'M12 2 22 9 18 21H6L2 9Z M12 7l5 4-2 6H9l-2-6Z M12 2v10L2 9 M12 12l10-3 M6 21l6-9 6 9',
 distribution:'M3 20V4 M7 6h8v3H7z M7 12h14v3H7z M7 18h5v2H7z',
 performance:'M4 20V10h3v10z M11 20V4h3v16z M18 20v-7h3v7z'
};
const icon=key=>`<svg class="rd-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[key]||icons[view.tab]}"/></svg>`;
const card=(label,body,illustration='',cls='',symbol)=>{
 const key=illustration||symbol||view.tab;
 const heading=view.tab==='routes'?`<header>${Art.navigation(symbol||key)}<h2>${esc(label)}</h2></header>`:
  `<header class="rd-banner" style="${Art.style(key)}">${key==='technical'?'':art(key)}<h2>${esc(label)}</h2></header>`;
 return `<section class="report-card ${cls}">${heading}${body}</section>`;
};
const pct=()=>lang()==='fa'?'٪':'%';
const signed=value=>value==null?'—':(value>0?'+':'')+n(value,2);
const comment=s=>s?'<span class="report-user-text" data-local-comment dir="auto">'+esc(plainHeh(s))+'</span>':'—';
const user=s=>/[آ-غف-يهپچژکگ\u06c0ی]/.test(plainHeh(s))?comment(s):'<span class="report-user-text" dir="auto">'+esc(s||'—')+'</span>';
const dayKey=e=>e.phase?'p'+e.phase:e.day?String(e.day):'general';
const roadKeys=e=>(e.kinds||[e.routeId]).filter(k=>k&& (k!=='mixed'||e.kinds?.length===1));
const roadLabel=k=>['static','alignment'].includes(k)?window.BAMCO_DRIVE_QUESTIONS?.label(k)||t(k):t(k);
const roadNames=e=>roadKeys(e).map(roadLabel).join(' / ');
// The same five characters as the day planner, in individual landscape vignettes.
// Keep the artwork self-contained so that it also renders in a downloaded PDF.
const routeThemes={
 urban:   ['#205d90','#e8f5ff','#338dd3','#85caff','#b4e7e5'],
 rural:   ['#12684f','#e3f8f1','#20a783','#70d7bd','#c9edaa'],
 mountain:['#654197','#f3edff','#9065ce','#c6a9f3','#f4cbe7'],
 hot:     ['#945213','#fff4da','#e48b22','#ffc36e','#ffe391'],
 offroad: ['#9a4939','#fff0e7','#db7354','#ffab86','#f8ce91']
};
function roadScene(key,art,accent,sky,ground){
 const skyline=key==='urban'?Array.from({length:8},(_,i)=>{
  const x=18+22*i,h=[51,76,45,56,85,40,67,84][i];
  return `<rect x="${x}" y="${150-h}" width="19" height="${h}" rx="3"/><path d="M${x+6} ${158-h}v${h-11}m7 0v-${h-11}" stroke="white" stroke-width="3" stroke-dasharray="4 5"/>`;
 }).join(''):key==='mountain'?'<path d="M8 145 41 82l38 52 24-37 13 10 43-57 36 83v23Z"/><path d="m140 75 19-25 13 30-10-10-6 7-5-8z" fill="#fff"/>':
 key==='offroad'?'<path d="M16 141 37 95h22l14 29 62 2 14-50 13-7h23l11 67z"/>':
 '<path d="M14 147Q45 57 112 108Q141 74 190 96V159Z"/>';
 const tree=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})">
   <path d="M0 0v-18" fill="none" stroke="#718a72" stroke-width="3" stroke-linecap="round"/>
   ${key==='hot'||key==='offroad'?'<path d="M0-3v-33m0 22q-12 0-12-11m12 6q9 0 9-12" stroke="#7ab393" stroke-linecap="round" fill="none" stroke-width="6"/>':
     key==='mountain'?'<path fill="#649e91" stroke="#649e91" stroke-linejoin="round" stroke-width="3" d="M0-39 9-21H5l8 13h-26l8-13h-4z"/>':
     '<ellipse cy="-23" rx="12" ry="17" fill="#79c6a4"/><path d="M0-6v-17m0 10 5-6" fill="none" stroke="#559e88" stroke-width="2" stroke-linecap="round"/>'}
  </g>`;
 const star=(x,y,r,color)=>`<path fill="${color}" transform="translate(${x} ${y}) scale(${r})" d="M0-7Q.9-.9 6 0 .9.9 0 7-.9.9-6 0-1-.9 0-7Z"/>`;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="416" viewBox="0 0 180 208" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
  <path fill="${sky}" opacity=".28" d="M180 0C11 1 62 80 22 127 4 147 5 186 32 208H180Z"/>
  <circle cx="102" cy="89" r="68" fill="white" opacity=".54"/>
  <g fill="#fff"><path d="M13 57q1-8 9-8a11 11 0 0 1 21-1q12-1 13 9Z"/><path d="M136 39q0-5 7-5a9 9 0 0 1 17 0q8 0 9 5Z"/></g>
  <g fill="${accent}" opacity=".23">${skyline}</g>
  <path fill="${sky}" d="M10 150Q50 96 114 139q30-27 66-29v98H46Q8 193 10 150Z"/>
  <path fill="${ground}" d="M4 175Q35 118 114 142q39-20 66-17v83H42Q10 202 4 175Z"/>
  <path fill="${accent}" opacity=".21" d="M8 186q50-36 107-20 31-22 65-19v61H39Q15 202 8 186Z"/>
  <path fill="#fff" opacity=".93" d="M101 139c-74 25 89 21-52 69h51c89-60-64-48 12-69Z"/>
  <path d="M105 139c-76 25 90 19-30 70" fill="none" stroke="${sky}" stroke-dasharray="5 6" stroke-width="2" stroke-linecap="round"/>
  ${tree(27,156,.72)}${tree(168,144,1)}${tree(151,151,.59)}
  <g fill="#fff" opacity=".82"><circle cx="48" cy="169" r="3"/><circle cx="57" cy="164" r="1.7"/><circle cx="154" cy="182" r="2"/><circle cx="145" cy="189" r="3"/></g>
  <g transform="translate(22 9) scale(1.57)">${art}</g>
  ${star(46,27,1.35,'#f4af4e')}${star(27,92,1,accent)}${star(160,66,1.3,'#fff')}${star(125,17,.8,accent)}
 </svg>`;
}
const roads=Object.fromEntries(Object.entries(routeThemes).map(([key,[ink,wash,accent,sky,ground]])=>{
 const icon=api.phaseIllustration({routeId:key}).icon;
 const svg=icon.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" ');
 const scene=roadScene(key,icon.slice(icon.indexOf('>')+1,-6),accent,sky,ground);
 return [key,{ink,wash,accent,sky,svg,scene}];
}));
const roadArt=k=>Object.hasOwn(roads,k)?roads[k]:{ink:'#526866',wash:'#eef3f1',accent:'#68958b',sky:'#bdddd7',svg:''};
function roadTags(keys){
 return keys.map(k=>{
  const {ink,wash,svg}=roadArt(k);
  return `<span class="rd-road-tag" style="color:${ink};background:${wash}">${svg||icon('routes')}${esc(roadLabel(k))}</span>`;
 }).join(' ')||'—';
}
const resetFilters=()=>({category:'',day:'',road:'',test:'',search:'',page:0});
function reset(){
 sequence++;caseKey=stateKey();
 const generation=api.caseSession(),mode=api.reportMode()||'all';
 if(analysisSession?.generation!==generation||analysisSession.caseId!==caseKey)
  analysisSession={generation,caseId:caseKey,alignment:new Map()};
 if(!analysisSession.alignment.has(mode))analysisSession.alignment.set(mode,{});
 view={analysis:analysisSession,session:api.editSession(),mode,tab:'overview',pointBasis:'scores',detail:'',filters:resetFilters(),selected:[],caseList:null,comparisons:[],compareStatus:'',radarMode:'overlap',aiStatus:'',saveStatus:'',prompts:{},promptErrors:{}};
}
const current=v=>!!v&&v===view&&stateKey()===caseKey&&api.editSession()===v.session&&sameCase(v.analysis);
function sameCase(session){
 return session===analysisSession&&api.caseSession()===session.generation&&stateKey()===session.caseId;
}
async function commitAnalysis(session,key,entry){
 if(!sameCase(session)||api.isReadOnly())return;
 const write=session.write={};
 let ok=false;
 try{ok=await api.saveAnalysis(session.generation,key,entry)}catch{}
 if(!sameCase(session)||session.write!==write)return;
 session.unsaved=!ok;
 if(current(view)){
  view.retry=!ok;view.saveStatus=ok?'':saveMessage(false);
  render();
 }
}
async function refreshWeights(v){
 const policy=window.BAMCO_WEIGHTING_POLICY;
 if(!current(v)||api.isReadOnly()||!policy?.request||!window.BAMCO_PORTAL?.user?.id)return;
 try{
  const result=await policy.request((name,args)=>window.BAMCO_PORTAL.rpc(name,args));
  if(!current(v)||api.isReadOnly()||!result.effective||JSON.stringify(policy.active)===JSON.stringify(result.effective))return;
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
  e.kinds=model.driveSlots.get(e.key)?.kinds||(e.quarter?[e.routeId]:day?.kinds||[e.routeId]);
  if(day){
   const form={...day.m,...day.m.dailyFormDraft};
   e.routeLabel=tx(day.label);e.driver=form.driver;e.date=form.date||e.date;e.distance=day.actual;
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
 const sameView=view&&current(view)&&view.mode===(api.reportMode()||'all');
 const columns=()=>host.querySelector('[data-chart-container="weighted-columns"]');
 const columnScroll=sameView?columns()?.scrollLeft:0;
 if(!sameView){
  reset();
  if(view.analysis.unsaved){view.retry=true;view.saveStatus=saveMessage(false)}
  refreshWeights(view);
 }
 data();
 view.refreshPreview?.();
 const pdf=document.querySelector('[data-dashboard-pdf]');
 if(pdf){pdf.setAttribute('aria-haspopup','dialog');pdf.innerHTML=icon('pdf')+t(view.pdf?'pdfWait':'pdf');pdf.disabled=!!view.pdf}
 excelButton();
 const previousScroll=host.querySelector('.report-tabs')?.scrollLeft||0;
 const visibleTabs=visibleReportTabs();
 if(!visibleTabs.includes(view.tab))view.tab='overview';
 const nav=visibleTabs.map(k=>`<button type="button" class="rd-nav-${k}" data-report-tab="${k}" aria-current="${view.tab===k?'page':'false'}">${Art.navigation(k)}<span>${t(k)}</span></button>`).join('');
 const pages={overview,opinions:expertOpinions,
  alignment:alignmentPanel,
  bed:bedPanel,equipment:()=>card(t('equipment'),window.BAMCO_EQUIPMENT.dashboard()),summaryNav:()=>card(t('summary'),summaryTable(model)),details:()=>details()+evidence(),trends:trendView,pointSummary:pointsView,feedback:feedbackView,technical,compare:comparison,fuel:()=>roadView(true),routes:()=>roadView(false)};
 host.innerHTML=`<div class="rd-layout"><nav class="report-tabs" aria-label="${t('title')}">${nav}</nav><div class="report-content${view.tab==='feedback'?' rd-feedback':''}"><div class="rd-status" role="status">${esc(view.saveStatus||view.error||'')}${view.retry?button(t('retry'),'data-retry-save'):''}</div>${pages[view.tab]()}</div></div>`;
 host.querySelector('.report-tabs').scrollLeft=previousScroll;
 refreshPointDialog();
 if(columnScroll&&view.tab==='overview')columns().scrollLeft=columnScroll;
 const opinions=host.querySelector('[data-expert-opinions]');
 if(opinions)window.BAMCO_EXPERT_OPINIONS.load(opinions);
 const technicalResult=host.querySelector('[data-technical-result]');
 if(technicalResult)technicalResult.append(reviewCaption('technical',review(),{
  stale:technicalResult.dataset.technicalResult==='stale'?t('analysisStale'):''
 }));
 const alignment=host.querySelector('[data-alignment-panel]');
 if(alignment){
  const active=view;
  const sameSession=()=>sameCase(active.analysis)&&hasExpertOpinions()&&window.BAMCO_PORTAL?.can('results');
  window.BAMCO_ALIGNMENT.mount(alignment,{view:active.analysis.alignment.get(active.mode),caseId:caseKey,model,language:lang(),t,n,tx,reviewCaption,bankPrompt:view.prompts.expert_opinion,onPromptChanged:()=>loadPrompt('expert_opinion'),
   active:()=>sameSession()&&current(active)&&active.tab==='alignment'&&document.body.dataset.view==='results',sameSession,readOnly:api.isReadOnly(),
   reviews:()=>settings().alignmentReviews||{},
   async saveReview(key,entry){
    if(!sameSession()||api.isReadOnly())return;
    await commitAnalysis(active.analysis,key,entry);
   }});

 }
 window.BAMCO_DROPDOWNS?.(host);
 if(view.tab==='bed'){
  const panel=host.querySelector('.bed-report');
  const select=e=>{
   const target=e.target.closest('[data-bed-row],[data-bed-pair],[data-bed-pin]');
   if(target)api.highlightBed(panel,target.dataset.bedRow||target.dataset.bedPair||target.dataset.bedPin);
  };
  panel.addEventListener('focusin',select);
  panel.addEventListener('click',select);
 }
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
 return `<figure class="rd-vehicle-photo ${src?'has-image':'is-empty'}">${photo||art('car0')}${input}</figure>`;
}
const bands=R.grades;
const decisionLabel=k=>[bands.find(([,key])=>key===k)?.[2],t(k)].filter(Boolean).join(' · ');
const ratio=(a,b)=>'\u2066'+n(a)+' / '+n(b)+'\u2069';
function classification(){
 const rows=bands.map(([range,k,level])=>`<li class="${k}" ${model.decision===k?'aria-current="true"':''}>
  <span class="rd-grade-icon" dir="ltr">${level}</span>
  <strong>${t(k)}</strong>
  ${model.decision===k?`<small>${t('currentScore')} · ${n(model.final,2)}</small>`:''}
  <b>${t(range)}</b></li>`).join('');
 popup(t('classification'),'<ul class="rd-grades">'+rows+'</ul>','rd-guide-dialog','award');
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
const specIcons=['car','category','engine','gearbox','axle','diff'];
function vehicleSpecs(){
 const values=specs(),keys=specIcons;
 return `<section class="rd-spec-card">
  <h2 id="rdSpecTitle">${t('specs')}</h2>
  <table class="rd-specs" aria-labelledby="rdSpecTitle"><thead><tr>
   ${values.map(([k],i)=>`<th id="rdSpec${i}" scope="col"><span>${icon(keys[i])}${esc(k)}</span></th>`).join('')}
  </tr></thead><tbody><tr>
   ${values.map(([k,v],i)=>`<td headers="rdSpec${i}"><span aria-hidden="true">${icon(keys[i])}${esc(k)}</span><bdi>${esc(v)}</bdi></td>`).join('')}
  </tr></tbody></table></section>`;
}
function hasExpertOpinions(){
 return Boolean(window.BAMCO_EXPERT_OPINIONS && window.BAMCO_CASES?.current?.()?.id && api.canCheckProgress());
}
function expertOpinions(){
 if(!hasExpertOpinions())return '';
 return card(t('opinions'),'<div data-expert-opinions data-no-translate></div>','expertOwl',
  'rd-expert-opinions'+(view.tab==='opinions'?' rd-all-opinions':''));
}
function overview(){
 const photo=vehiclePhoto();
 const hero=`<section class="rd-hero ${model.decision}">
  <div class="rd-result ${photo?'':'without-photo'}">
   ${scoreGauge()}
   <div class="rd-verdict">
    <h2>${user(title())}</h2>
    <div class="rd-result-line"><strong>${icon(model.decision)}${decisionLabel(model.decision)}</strong>
    ${model.provisional&&model.final!==null?'<small>'+t('provisional')+'</small>':''}</div>
    <span class="rd-weight">${icon('balance')}${esc(weightTitle())}</span>
    <button class="rd-guide" data-classification type="button" aria-haspopup="dialog">${icon('info')}${t('classification')}</button>
   </div>
   ${photo}
  </div>
  ${completionMeter(model)}
 </section>`;
 return hero+vehicleSpecs()+window.BAMCO_EQUIPMENT.overview()+card(t('performance'),bars(model.rows),'','','performance')+card(t('distribution'),histogram(),'','','distribution')+overviewRadar();
}

function evidence(){
 const list=[];
 for(const e of model.observations)if((!view.detail||R.categoryId(e.test)===view.detail)&&safeImage(e.photo))list.push([e.photo,testName(e.test)+' · '+period(e)]);
 return list.length?card(t('photos'),'<div class="rd-photos">'+list.map(([src,label])=>`<figure><button data-evidence type="button"><img loading="lazy" src="${src}" alt="${esc(label)}"></button><figcaption>${esc(label)}</figcaption></figure>`).join('')+'</div>','camera'):'';
}
function bandCounts(distribution){
 const palette={strength:['#218361','pass'],review:['#d69931','conditional'],weakness:['#c44c62','reject']};
 return distribution.groups.map(({key,count})=>({key,label:t(key+'Band'),count,color:palette[key][0],path:icons[palette[key][1]]}));
}
const pointRange=key=>t(key==='strength'?'strengthRange':key==='review'?'reviewInterval':'weaknessInterval');
const pointLabel=()=>t(view.pointBasis==='scores'?'scoreTotals':'scoredSubs');
const pointUnit=count=>view.pointBasis==='scores'?(lang()==='en'&&count===1?'Score':t('scoreUnit')):(lang()==='en'&&count!==1?'Subcriteria':t('sub'));
const subName=name=>name?tx(name):t('missingSub');
function bandChart(groups){
 const total=groups.reduce((a,g)=>a+g.count,0);
 if(!total)return '';
 let offset=0;
 const arcs=groups.map(g=>{
  const value=100*g.count/total,from=offset;offset+=value;
  return value?`<circle cx="70" cy="70" r="58" fill="none" stroke="${g.color}" stroke-width="15" pathLength="100" stroke-dasharray="${value} 100" stroke-dashoffset="-${from}"/>`:'';
 }).join('');
 const rows=groups.map(g=>`<div style="--band:${g.color};--coverage:${100*g.count/total}%"><i style="background:${g.color}"></i><span>${g.label} <small>${pointRange(g.key)}</small></span><b>${n(g.count)}</b><bdi dir="ltr">${n(100*g.count/total,1)}${pct()}</bdi></div>`).join('');
 return `<div class="rd-band-chart"><div class="rd-ring"><svg aria-hidden="true" viewBox="0 0 140 140">${arcs}</svg><strong>${n(total)}</strong></div><div><h3>${pointLabel()}</h3>${rows}</div></div>`;
}
function pointsView(){
 view.pointGroups=[];
 const distribution=R.pointDistribution(model,view.pointBasis),scores=distribution.basis==='scores';
 const choices=[['scores','pointScores'],['subcriteria','pointMeans']].map(([value,label])=>
  button(t(label),'data-point-basis="'+value+'" aria-pressed="'+(value===distribution.basis)+'"','rd-basis-choice')).join('');
 const controls=`<div class="rd-basis"><div role="group" aria-label="${esc(t('pointBasis'))}">${choices}</div><small>${t(scores?'countNote':'meanNote')}</small></div>`;
 const sections=distribution.groups.map(({key,rows,count})=>{
  function link(row,item){
   const label=item?subName(item.name):tx(row.name);
   const id=JSON.stringify([distribution.basis,key,row.id,item?.name??null]);
   const items=item?[item]:row.items,entries=items.flatMap(i=>i.entries);
   const index=view.pointGroups.push({id,label,band:key,entries,average:item?.average})-1;
   const badge=scores||!item?n(item?.count??row.count):n(item.average,2);
   const hint=scores?t('scoreCount'):item?t('average'):t('scoredSubs');
   return `<button type="button" class="rd-point-link" data-point-group="${index}" aria-haspopup="dialog"><span>${esc(label)}</span><bdi aria-label="${esc(hint)} ${badge}">${badge}</bdi></button>`;
  }
  const items=rows.map(row=>`<article><b>${art(row.id)}${link(row)}</b>
    <ul>${row.items.map(item=>'<li>'+link(row,item)+'</li>').join('')}</ul></article>`).join('');
  return `<section class="${key}" data-point-band="${key}">
   <h3>${art(key)}${t(key+'Band')}<span>${n(count)} ${pointUnit(count)}</span></h3>
   ${items||empty('none')}</section>`;
 });
 return card(t('pointSummary'),controls+bandChart(bandCounts(distribution))+'<div class="rd-bands">'+sections.join('')+'</div>');
}

function matches(e,f){
 return (!f.day||f.day===dayKey(e))&&(!f.road||e.kinds.includes(f.road));
}
function criterionFilter(){
 const choices=[['',t('allCriteria')],...R.criteria.map(c=>[c.id,tx(c.name)])];
 return selector('reportCategory',t('criterion'),choices,view.filters.category);
}
function filters(items,includeCriteria=true,planned=[]){
 const f=view.filters,days=new Map(),roads=new Set();
 for(const e of items.slice().sort(order)){
  if(e.day||e.phase)days.set(dayKey(e),period(e));
  e.kinds.forEach(r=>roads.add(r));
 }
 for(const slot of planned)slot.kinds.forEach(r=>roads.add(r));
 return '<div class="report-filters">'+(includeCriteria?criterionFilter():'')+selector('reportTrendRoute',t('route'),[['',t('allRoutes')],...[...roads].map(k=>[k,roadLabel(k)])],f.road)+selector('reportDay',t('day'),[['',t('allDays')],...days],f.day)+'</div>';
}
const searchKey=s=>String(s||'').toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹٠-٩]/g,c=>c.charCodeAt(0)%16).replace(/[\s\u200c]+/g,' ').trim();
const unitSearch=u=>searchKey([testName(u.test),tx(u.test.sub),u.test.id,t(u.tab)].join(' '));
function trendUnits(f=resetFilters()){
 return model.units.filter(u=>(!f.category||u.categoryId===f.category)&&(!f.test||u.key===f.test)&&(!f.search||unitSearch(u).includes(searchKey(f.search)))).map(u=>{
  const entries=u.entries.filter(e=>matches(e,f)).sort(order);
  const planned=[...u.expected].some(key=>{
   const slot=model.driveSlots.get(key);
   if(slot)return matches(slot,f);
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
 if(entries.length>1){
  const line=entries.map((e,i)=>x(i)+','+y(e.score)).join(' ');
  svg+=`<defs><linearGradient id="rd-fill-${offset}" x2="0" y2="1"><stop stop-color="#56c6a9" stop-opacity=".25"/><stop offset="1" stop-color="#bff7df" stop-opacity=".04"/></linearGradient></defs>
   <polygon points="${x(0)},${base} ${line} ${x(entries.length-1)},${base}" fill="url(#rd-fill-${offset})"/>
   <polyline points="${line}" fill="none" stroke="#287c66" stroke-width="3" stroke-linejoin="round"/>`;
 }
 entries.forEach((e,i)=>{
  const label=period(e)||t(e.tab),color=Charts.gradeColors[R.qualityGrade(e.score)-1];
  svg+=`<g role="button" class="rd-dot" tabindex="0" data-point="${offset+i}" aria-label="${esc(label+' · '+n(e.score))}" transform="translate(${x(i)} ${y(e.score)})"><circle r="10" opacity=".16" fill="${color}"/><circle r="6" fill="${color}" stroke="white" stroke-width="2"/><text y="-12" font-weight="bold">${n(e.score)}</text><circle r="15" fill="transparent"/></g><text direction="${lang()==='fa'?'rtl':'ltr'}" x="${x(i)}" y="191">${esc(label)}</text>`;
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
 const controls=filters([...model.observations,...journeys.flatMap(j=>j.days)],true,model.driveSlots.values())+testPicker(choices);

 const pages=set.length>size?'<div class="report-actions">'+button(t('prev'),'data-page="-1"','secondary',!start)+'<bdi dir="ltr">'+n(f.page+1)+' / '+n(Math.ceil(set.length/size))+'</bdi>'+button(t('next'),'data-page="1"','secondary',start+size>=set.length)+'</div>':'';
 view.dots=[];
 const charts=set.slice(start,start+size).map(({u,entries})=>{
  const offset=view.dots.length;view.dots.push(...entries);
  const records=entries.length?'<div class="report-line-chart">'+lineSvg(entries,offset)+'</div><section class="rd-records"><h3>'+t('records')+' · '+n(entries.length)+'</h3>'+table([t('day'),t('date'),t('route'),t('score'),t('distance'),t('note')],entries.map((e,i)=>[button(period(e)||t(e.tab),'data-point="'+(i+offset)+'"','report-text-button'),esc(e.date||'—'),roadTags(roadKeys(e)),scoreCell(e.score),n(e.distance),comment(displayDigits(e.note))]),'rd-history-grid',true)+'</section>':empty();
  return card(testName(u.test),'<small>'+esc([t(u.tab),tx(u.test.cat),tx(u.test.sub)].join(' · '))+'</small>'+records,u.categoryId,'rd-question');
 }).join('');
 return card(t('trends')+' · '+n(set.length),controls+pages)+(charts||empty('noData'))+pages;
}
function popup(label,body,extra='',symbol='trends'){
 const dialog=document.createElement('dialog');dialog.className=('rd-dialog '+extra).trim();dialog.setAttribute('aria-label',label);
 dialog.innerHTML=`<header>${art(symbol)}<h2>${esc(label)}</h2><button type="button" class="secondary" aria-label="${t('close')}">×</button></header><div class="rd-dialog-body">${body}</div>`;
 document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 dialog.showModal();return dialog;
}
function showPoint(e){
 if(!e)return;
 const fields=[[t('criterion'),tx(e.test.cat)],[t('sub'),tx(e.test.sub)],[t('section'),t(e.tab)],[t('day'),period(e)],[t('date'),dateDigits(e.date)],[t('driver'),tx(e.driver)],[t('route'),roadNames(e)],[t('routeName'),e.routeLabel],[t('checkpoint'),e.quarter?n(e.quarter*25)+pct():''],[t('distance'),n(e.distance)],[t('cumulative'),n(e.cumulative)],[t('score'),n(e.score)],[t('note'),e.note]];
 const more=notes.filter(a=>a.category==='daily'&&a.tab===e.tab&&a.day===e.day);
 for(const a of more)fields.push([a.subject,a.note]);
 popup(testName(e.test),'<dl>'+fields.filter(([,v])=>v&&v!=='—').map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+(k===t('route')?roadTags(roadKeys(e)):k===t('note')||more.some(a=>a.subject===k)?comment(displayDigits(v)):user(v))+'</dd></div>').join('')+'</dl>'+(safeImage(e.photo)?'<img src="'+e.photo+'" alt="'+t('image')+'">':''));
}
function observationCards(entries){
 return entries.slice().sort(order).map(e=>{
  const context=[t(e.tab),period(e),dateDigits(e.date),e.routeLabel,e.quarter?n(e.quarter*25)+pct():''].filter(Boolean).join(' · ');
  const daily=notes.filter(note=>note.category==='daily'&&note.tab===e.tab&&note.day===e.day);
  return `<article class="rd-point-record"><header><h3>${esc(testName(e.test))}</h3><b class="rd-point-score ${Contract.band(e.score)||''}">${n(e.score)} / ${n(10)}</b></header>
   <p>${user([tx(e.test.cat),tx(e.test.sub)].filter(Boolean).join(' · '))}</p>
   <p>${roadTags(roadKeys(e))} ${user(context)}</p>${e.driver?'<p>'+esc(t('driver'))+' · '+user(displayDigits(tx(e.driver)))+'</p>':''}
   ${e.note?'<div class="rd-point-note"><strong>'+t('note')+'</strong>'+comment(displayDigits(e.note))+'</div>':''}
   ${daily.length?'<div class="rd-point-note"><strong>'+t('dailyNotes')+'</strong>'+daily.map(a=>'<p>'+esc(displayDigits(a.subject))+' · '+comment(displayDigits(a.note))+'</p>').join('')+'</div>':''}
   ${safeImage(e.photo)?'<img loading="lazy" src="'+e.photo+'" alt="'+esc(testName(e.test))+'">':''}</article>`;
 }).join('');
}
function pointEvidence(group){
 if(group.grade)return group.entries.length?observationCards(group.entries):empty('noData');
 if(group.radar){
  const {radar,criterion,subs}=group;
  const summary=metric(t('average'),n(radar.avg,2)+' / '+n(10))+metric(t('weight'),n(radar.weight*100,2)+pct())+metric(t('radarValue'),n(radar.visual,2)+' / '+n(100));
  return '<div class="report-metrics">'+summary+'</div>'+observationCards(R.pointDetails(model,criterion,subs).observations);
 }
 const average=Number.isFinite(group.average)?metric(t(view.pointBasis==='scores'?'bandMean':'average'),n(group.average,2)+' / '+n(10)):'';
 return '<div class="report-metrics">'+metric(t('scoreCount'),n(group.entries.length))+average+'</div>'+observationCards(group.entries);
}
function qualityGroup(grade){
 const entries=R.qualityEntries(model,grade);
 return {id:'grade-'+grade,grade,entries,label:t('grade'+grade)+' · '+n(entries.length)};
}
function openPointDialog(group){
 const dialog=popup(group.label,pointEvidence(group),group.grade?'rd-point-dialog rd-quality-dialog':'rd-point-dialog',group.grade?'performance':group.band||'focus');
 dialog.dataset.pointIdentity=group.id;
 dialog.pointGrade=group.grade;
 dialog.pointSession=view;
 dialog.pointTab=view.tab;
}
// A live revision may move a score to another band. Resolve by identity, not
// screen position, so a dialog cannot retain old evidence or show another row.
function refreshPointDialog(){
 const dialog=document.querySelector('.rd-point-dialog[data-point-identity][open]');
 if(!dialog)return;
 if(dialog.pointSession!==view||dialog.pointTab!==view.tab){dialog.close();return}
 const group=dialog.pointGrade?qualityGroup(dialog.pointGrade):view.pointGroups?.find(g=>g.id===dialog.dataset.pointIdentity);
 if(!group||group.entries?.length===0){dialog.close();return}
 const body=dialog.querySelector('.rd-dialog-body'),scroll=body.scrollTop;
 body.innerHTML=pointEvidence(group);
 body.scrollTop=scroll;
 dialog.querySelector('h2').textContent=group.label;
 dialog.setAttribute('aria-label',group.label);
}
function showPointGroup(index){
 const group=view.pointGroups?.[index];
 if(group)openPointDialog(group);
}
function showQuality(grade){
 if(!Number.isInteger(grade)||grade<1||grade>10)return;
 openPointDialog(qualityGroup(grade));
}
function qualitySummaryRows(accept=()=>true){
 const rows=[];
 for(let grade=1;grade<=10;grade++){
  const groups=new Map();
  if(!accept(grade))continue;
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
 return [...(entry.test?[tx(entry.test.cat)]:[]),subject,entry.note].map(displayDigits);
}
function noteContext(entry){
 return [t(entry.tab),period(entry),dateDigits(entry.date),displayDigits(entry.driver)].filter(Boolean).join('\n');
}
function noteMeta(e){
 const category=e.test?R.categoryId(e.test):'dailyNotes';
 return {category,art:criterionArt(category),
  score:Contract.band(e.score)?n(e.score,2)+' / '+n(10):'',band:Contract.band(e.score)};
}
function feedbackView(){
 const header=card(t('feedback'),filters(notes,false),'','rd-feedback-filters');
 return header+noteGroups(view.filters).map(({id,items})=>{
  const controls=id==='testNotes'?'<div class="report-filters">'+criterionFilter()+'</div>':'';
  const cards=items.map(e=>{
   const {category,score,band}=noteMeta(e);
   const fields=noteDetails(e),subject=fields.at(-2);
   return `<article class="rd-comment" style="${Art.style(category)}">
    <div class="rd-comment-title">${art(category)}<div>${e.test?'<small>'+esc(fields[0])+'</small>':''}<h3>${esc(subject)}</h3></div>
    ${score?`<bdi dir="ltr" class="rd-point-score ${band}">${score}</bdi>`:''}</div>
    <div class="rd-comment-meta"><span>${icon('calendar')}${esc([t(e.tab),period(e),dateDigits(e.date)].filter(Boolean).join(' · '))}</span>
    ${e.driver?'<span>'+icon('driver')+user(displayDigits(tx(e.driver)))+'</span>':''}${roadTags(roadKeys(e))}</div>
    <blockquote>${icon('quote')}${comment(fields.at(-1))}</blockquote>
   </article>`;
  });
  const body=cards.length?'<div class="rd-comments">'+cards.join('')+'</div>':empty('noNotes');
  return card(t(id)+' · '+n(items.length),controls+body,'','rd-notes '+id,id);
 }).join('');
}
function roadReports(fuel){
 if(!fuel||journeys.length<2)return journeys;
 const active=journeys.filter(j=>j.tank.ranges.length);
 if(active.length===1)return active;
 return [{tab:'all',tank:R.fuelSummary(active),fuel:active.flatMap(j=>j.fuel)}];
}
function fuelReadings(j){
 return j.tank.ranges.map(r=>{
  const label=(key,day)=>[j.tab==='all'?t(r.tab):'',t(key),dayLabel(day)].filter(Boolean).join(' · ');
  return [[label('startReading',r.first),n(r.start,2),r.simulatedStart],[label('endReading',r.last),n(r.end,2),r.simulatedEnd]];
 });
}
function fuelLog(j,print=false){
 return {name:t('fuelLog'),heads:['day','date','fuelType','station','fuelVolume','fuelReading'].map(t),
  rows:j.fuel.map(d=>[(j.tab==='all'?t(d.tab)+' · ':'')+dayLabel(d.day),dateDigits(d.m.date)||'—',tx(d.m.fuelType||d.m.fuel||'—'),tx(d.m.fuelStation||d.m.station||'—'),markedText(n(d.liters,2),print&&d.simulated),n(d.odo,2)]),
  widths:[15,16,15,20,15,19]};
}
function roadTables(j,print=false){
 const heads=[t('day'),t('plan'),t('actual'),t('remain'),t('coveragePct')];
 const summary=r=>[n(r.days.size),n(r.km),r.unknown?t('unassigned'):r.recorded?markedText(n(r.actual),print&&r.simulated):'—',r.unknown?'—':n(Math.max(0,r.km-r.actual)),r.unknown||!r.km?'—':n(100*r.actual/r.km)+pct()];
 return [
  {name:t('tracking')+' · '+t(j.tab),heads:[t('route'),...heads],rows:j.types.map(r=>[t(r.kind),...summary(r)])},
  {name:t('program'),heads:[t('routeName'),t('route'),...heads],rows:j.routes.map(r=>[tx(r.label),t(r.kind),...summary(r)])},
  {name:t('byDay'),heads:[t('day'),t('date'),t('routeName'),t('route'),t('plan'),t('actual')],rows:j.days.map(d=>[n(d.day),window.BAMCO_I18N?.formatDigits(d.m.date||'—')||d.m.date||'—',tx(d.label),roadNames(d),n(d.km),markedText(n(d.actual),print&&d.simulated.distanceKm)])}
 ];
}
function roadMetrics({sum:s,tank},fuelView){
 if(fuelView)return [
  [t('totalDistance'),n(tank.actual,2),tank.simulatedDistance],
  [t('fills'),n(tank.fills)],
  [t('fuelTotal'),n(tank.liters,2),tank.simulatedLiters],
  [t('consumption'),n(tank.rate,2),tank.rate!==null&&(tank.simulatedDistance||tank.simulatedLiters)]
 ];
 return [
  [t('plan'),n(s.km)],[t('actual'),n(s.actual),s.simulated],
  [t('remain'),n(Math.max(0,s.km-s.actual)),s.simulated],
  [t('coveragePct'),s.km?n(100*s.actual/s.km)+pct():'—',s.km&&s.simulated],
  ...(s.unassigned?[[t('unassigned'),n(s.unassigned),s.simulatedUnassigned]]:[])
 ];
}
function fuelScene(city){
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
const fuelArt=['car1','fuel','drop','C5'];
function bedReport(){
 const result=api.bedAnalysis(model.snapshot.config||{});
 const {rows,pairs}=result,prior=rows.some(r=>Number.isFinite(r.legacy));
 const ordered=rows;
 const heads=[t('bedPoint'),t('bedBefore'),t('bedAfter'),t('bedMm'),t('bedDelta'),t('bedQuality'),...(prior?[t('bedPrior')]:[])];
 const values=ordered.map(r=>[n(r.id)+' · '+tx(r.label),api.bedValue(r.before),api.bedValue(r.after),api.bedValue(r.delta,true),api.bedPercent(r.change),api.bedRating(r.level),...(prior?[api.bedValue(r.legacy)]:[])]);
 const pairHeads=[t('bedAsymmetry'),t('bedDiffBefore'),t('bedDiffAfter'),t('bedAsymmetryMm'),t('bedQuality')];
 const pairValues=pairs.map(p=>[n(p.right)+' ↔ '+n(p.left),api.bedValue(p.before),api.bedValue(p.after),api.bedValue(p.delta),api.bedRating(p.level)]);
 return {result,ordered,heads,values,prior,pairHeads,pairValues};
}
function bedGuide(){
 return `<div class="rd-bed-guide-link"><button type="button" class="rd-guide" data-bed-guide aria-haspopup="dialog">${icon('info')}${esc(t('bedThresholds'))}</button></div>`;
}
function bedClassification(){
 const bands=[0,...api.bedLimits].map((low,i)=>{
  const high=api.bedLimits[i];
  const range=[i?t('bedOver'):'',n(low),high?t('bedThrough'):'',high?n(high):''].filter(Boolean).join(' ');
  return `<li data-bed-level="${i}"><span class="rd-grade-icon" data-no-translate>${n(i+1,0)}</span><strong>${esc(api.bedRating(i))}</strong><b>${esc(range)}</b></li>`;
 }).join('');
 popup(t('bedThresholds'),`<ul class="rd-grades">${bands}</ul><p class="rd-bed-method">${esc(t('bedMethod'))}</p>`,'rd-guide-dialog rd-bed-guide-dialog','award');
}
function bedPanel(){
 const result=api.bedAnalysis(model.snapshot.config||{});
 const {rows,pairs,level,peak,worst}=result;
 const count=list=>n(list.filter(r=>r.level!==null).length)+' / '+n(list.length);
 const metric=(title,value)=>`<div><span>${esc(title)}</span><strong><bdi data-no-translate dir="ltr">${esc(value)}</bdi></strong></div>`;
 const largest=peak===null?'—':api.bedValue(peak)+' '+t('bedUnit');
 const warnings=[...rows,...pairs].filter(r=>r.level>=2).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
 const alerts=warnings.length?`<div class="bed-alerts" role="alert">
   <strong>${esc(t('bedAlerts'))}</strong>
   ${warnings.map(r=>{
    const ref=r.id||r.right+'-'+r.left,nums=r.id?n(r.id):n(r.right)+' ↔ '+n(r.left);
    const title=r.id?t('bedAlertPoint'):t('bedAsymmetry');
    const hint=[title,nums,api.bedValue(r.delta,!!r.id),t('bedUnit'),api.bedRating(r.level)].join(' ');
    return `<button type="button" data-bed-target="${ref}" aria-controls="rd-bed-${ref}" data-bed-level="${r.level}" title="${esc(hint)}" aria-label="${esc(hint)}">
      ${esc(title)} <bdi dir="ltr">${nums}</bdi> · <bdi dir="ltr">${api.bedValue(r.delta,!!r.id)}</bdi> ${esc(t('bedUnit'))}
     </button>`;
   }).join('')}
  </div>`:'';
 const summary=`<div class="bed-summary" role="status" aria-atomic="true">
   <div data-bed-final data-bed-level="${level??''}"><span>${esc(t('bedFinal'))}</span><strong>${esc(api.bedRating(level))}</strong></div>
   <div data-bed-level="${worst??''}"><span>${esc(t('bedWorst'))}</span><strong>${esc(largest)}</strong></div>
   ${metric(t('bedCount'),count(rows))}${metric(t('bedPairsDone'),count(pairs))}
  </div>`;
 const details=`<div class="bed-layout"><div class="bed-views">${api.bedDiagram('rd-bed-')}</div>
  <div class="bed-fields">${api.bedFields(result,true)}</div></div>`;
 return card(t('bedTitle')+' · '+t('bedUnit'),summary+alerts+bedGuide()+details,'pickup','bed-report');
}
function documentedFuel(){
 const doc=model.snapshot.config?.documentFuel;
 return ['urban','nonUrban','mixed'].map((key,i)=>[t(key),n(doc?.[i===2?'combined':key],3)]);
}
function documentPanel(){
 return `<section class="spec-fuel"><h3>${esc(t('docFuel'))}</h3><div>${documentedFuel().map(([name,value],i)=>`<article>${api.fuelIcon(['urban','nonUrban','combined'][i])}<span>${esc(name)}</span><strong>${esc(value)}</strong></article>`).join('')}</div></section>`;
}
function fuelPanel(j){
 const log=fuelLog(j);
 const metrics=roadMetrics(j,true).map(([name,value],i)=>`<article class="report-metric rd-fuel-${fuelIcons[i]}">
  <span class="rd-fuel-symbol">${art(fuelArt[i])}</span><div><span>${esc(i===3?t('combinedFuel'):name)}</span>
  <strong>${esc(value)}</strong>${i===3?'<small>'+esc(t('perHundred'))+'</small>':''}</div></article>`).join('');
 const reading=([label,value])=>`<div><span>${esc(label)}</span><strong><bdi dir="ltr">${esc(value)}</bdi></strong></div>`;
 const meter=fuelReadings(j).map(([first,last])=>`<div class="rd-fuel-range">
  ${fuelScene(true)}${reading(first)}<span class="rd-fuel-track">${art('car1')}</span>${reading(last)}${fuelScene(false)}
 </div>`).join('');
 const panel=card(t('fuel')+' · '+t(j.tab),'<div class="report-metrics">'+metrics+'</div>'+meter+documentPanel(),'','rd-fuel','fuel');
 const records=log.rows.map(row=>row.map((v,k)=>k===0?'<span class="rd-fuel-day">'+art('fuel')+esc(v)+'</span>':esc(v)));
 return panel+card(log.name,records.length?table(log.heads,records,'rd-fuel-log',true):empty('noFuel'),'','rd-fuel rd-fuel-history','fuelLog');
}
const journeySymbols=['target','mileage','finish','efficiency','unassigned'];
// All views share the same mileage, formatted labels and order as the export.
function roadPanels(j,group){
 return j[group].map(r=>{
  if(group==='days'){
   const keys=roadKeys(r);
   return {kind:keys.length===1?keys[0]:'mixed',keys,day:r.day,tab:j.tab,dayLabel:dayLabel(r.day)};
  }
  const unit=lang()==='en'?(r.days.size===1?'day':'days'):t('day');
  const coverage=!r.unknown&&r.recorded&&r.km?Math.min(1,r.actual/r.km):null;
  return {kind:r.kind,dayLabel:n(r.days.size)+' '+unit,coverage};
 });
}
const distanceIcons=['target','mileage','finish'];
function routeTile(panel,row,heads,group){
 const daily=group==='days',program=group==='routes';
 const {kind,dayLabel,coverage}=panel,{ink,wash,accent,sky,scene}=roadArt(kind);
 const art=scene||(panel.keys?.length?panel.keys.map(k=>roadArt(k).svg).join(''):'')||icon('routes');
 const name=row[daily?2:0],type=daily?row[3]:program?row[1]:'';
 const first=daily?4:program?3:2;
 const metrics=distanceIcons.slice(0,daily?2:3).map((symbol,i)=>`<div><dt>${icon(symbol)}${esc(heads[first+i])}</dt><dd${row[first+i]===t('unassigned')?' class="rd-unallocated"':''}><bdi>${esc(row[first+i])}</bdi></dd></div>`).join('');
 const progressColumn=first+3;
 const bar=daily?'':`<div class="rd-trip-progress">
   <span>${esc(heads[progressColumn])}</span><bdi>${coverage===1?icon('pass'):''}${esc(row[progressColumn])}</bdi>
   <div aria-hidden="true"><i style="width:${100*(coverage||0)}%"></i></div></div>`;
 const title=`<h3>${esc(name)}</h3>`;
 const label=`<span class="rd-day-badge">${icon('calendar')}<bdi>${esc(dayLabel)}</bdi></span>`;
 const date=daily&&row[1]!=='—'?`<bdi class="rd-trip-date">${esc(row[1])}</bdi>`:'';
 const open=daily?`<button type="button" class="rd-trip-open" data-mileage="${esc(panel.tab)}" data-trip="${panel.day}" aria-haspopup="dialog" aria-label="${esc(dayLabel+' · '+name)}"></button>`:'';
 return `<article class="rd-trip rd-trip-${group}" style="--trip-ink:${ink};--trip-wash:${wash};--trip-color:${accent};--trip-sky:${sky}">
  <div class="rd-trip-art${scene?'':' rd-trip-mixed'}" aria-hidden="true">${art}</div>
  <div class="rd-trip-name">${daily?label+date+title:title+(type?`<span class="rd-trip-type">${esc(type)}</span>`:'')+label}
   ${daily?`<span class="rd-trip-road">${esc(type)}</span>`:''}</div>
  <dl>${metrics}</dl>${bar}${open}
 </article>`;
}
function routeGrid(j,table,group){
 if(!table.rows.length)return empty('noData');
 const panels=roadPanels(j,group);
 return `<div class="rd-trip-grid rd-grid-${group}">${table.rows.map((row,i)=>routeTile(panels[i],row,table.heads,group)).join('')}</div>`;
}
function journeyPanel(j,summary){
 const metrics=roadMetrics(j,false).map(([name,value],i)=>`<article class="report-metric rd-fuel-${fuelIcons[i]||'drop'}"><span class="rd-fuel-symbol">${icon(journeySymbols[i])}</span><div><span>${esc(name)}</span><strong>${esc(value)}</strong></div></article>`);
 return `<div class="report-metrics">${metrics.join('')}</div>`+routeGrid(j,summary,'types');
}
// Each point uses the recorded mileage for that day. A missing record stays distinct from a recorded zero.
function mileageCharts(j,interactive=false){
 if(!j.days.some(d=>d.km>0||d.actual!=null))return [];
 const charts=[],step=Math.max(1,Math.ceil(Math.max(...j.days.map(d=>Math.max(d.km,d.actual||0)))/4/10)*10);
 const base=248,scale=46/step,teal='#22846e',gold='#ba741a',light='#e8f1ed';
 for(let offset=0;offset<j.days.length;offset+=28){
  const days=j.days.slice(offset,offset+28),pitch=Math.min(105,832/days.length),bw=Math.min(39,pitch*.58);
  const title=t('mileageChart')+' · '+t('km');
  const markPrintedDays=!interactive&&!databaseOnlyReadings()&&days.some(day=>day.simulated.distanceKm);
  const legend=[['actual',teal],['plan',gold],['missingMileage','#c7d7d0']].map(([key,color],i)=>{
   const x=175+i*279;
   return `<rect x="${x+(lang()==='fa'?114:-128)}" y="${i===1?20:15}" width="15" height="${i===1?4:14}" rx="2" fill="${color}"/><text x="${x}" y="28">${esc(t(key)+(i===0&&markPrintedDays?'  (* '+R.simulationLabel(lang(),view.mode)+')':''))}</text>`;
  }).join('');
  const grid=Array.from({length:5},(_,i)=>`<path d="M56 ${base-46*i}H893" stroke="#dbe7e2" stroke-dasharray="4 5"/><text x="26" y="${base-46*i+5}">${n(i*step)}</text>`).join('');
  const columns=days.map((day,i)=>{
   const x=475+(i-(days.length-1)/2)*pitch,h=scale*day.km,a=day.actual==null?0:scale*day.actual;
   const label=[dayLabel(day.day),roadNames(day),t('plan')+' '+n(day.km),day.actual==null?t('missingMileage'):t('actual')+' '+n(day.actual)].join(' · ');
   const attrs=interactive?`role="button" tabindex="0" aria-haspopup="dialog" data-mileage="${esc(j.tab)}" data-trip="${day.day}" aria-label="${esc(label)}"`:'';
   return `<g ${attrs}>
    <rect x="${x-pitch/2}" y="49" width="${pitch}" height="231" rx="8" fill="transparent"/>
    <rect x="${x-bw/2}" y="${base-h}" width="${bw}" height="${h}" rx="4" fill="${light}"/>
    ${day.actual==null?`<circle cx="${x}" cy="${base-5}" r="4" fill="#c7d7d0"/>`:`<rect x="${x-bw/2}" y="${base-Math.max(2,a)}" width="${bw}" height="${Math.max(2,a)}" rx="4" fill="${teal}"/>`}
    ${h?`<rect x="${x-bw/2-3}" y="${base-h-2}" width="${bw+6}" height="4" rx="2" fill="${gold}"/>`:''}
    <text x="${x}" y="272">${n(day.day)}${markPrintedDays&&day.simulated.distanceKm?'*':''}</text></g>`;
  }).join('');
  charts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 910 304" role="${interactive?'group':'img'}" aria-label="${esc(title)}" fill="#3e5e56" text-anchor="middle" font-size="16"><g font-size="17">${legend}</g>${grid}${columns}<text x="475" y="298" font-weight="bold">${esc(t('day'))}</text></svg>`);
 }
 return charts;
}
function showMileage(tab,day){
 const entry=journeys.find(j=>j.tab===tab)?.days.find(d=>d.day===Number(day));
 if(!entry)return;
 const details=[['date',dateDigits(entry.m.date)],['routeName',tx(entry.label)],['plan',n(entry.km)+' '+t('km')],['actual',entry.actual==null?t('missingMileage'):n(entry.actual)+' '+t('km')]];
 popup(dayLabel(entry.day),roadTags(roadKeys(entry))+'<dl>'+details.filter(([,v])=>v).map(([k,v])=>`<div><dt>${t(k)}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>','','car1');
}
function roadView(fuel){
 if(fuel)return roadReports(true).map(fuelPanel).join('')||card(t('fuel'),documentPanel());
 return journeys.map(j=>{
  const [summary,...rest]=roadTables(j),charts=mileageCharts(j,true);
  const cards=[card(summary.name+' · '+t('km'),journeyPanel(j,summary),'','rd-journey','routes')];
  if(charts.length)cards.push(card(t('mileageChart')+' · '+t('km'),charts.map(svg=>chartFrame(svg,'mileage')).join(''),'','','performance'));
  rest.forEach((section,i)=>{
   cards.push(card(section.name+' · '+t('km'),routeGrid(j,section,i?'days':'routes'),'','rd-route-list',i?'calendar':'mileage'));
  });
  return cards.join('');
 }).join('')||card(t('routes'),empty('noData'));
}
function caseLegend(cases){return '<div class="reference-chart-legend">'+cases.map((c,i)=>'<span><i style="background:'+Charts.seriesColors[i%Charts.seriesColors.length]+'"></i><b class="report-user-text">'+esc(c.title)+'</b></span>').join('')+'</div>'}

function analysisPayload(){
 // Keep the original payload labels so display-only changes cannot invalidate saved analyses.
 const fieldName=(name,simulated)=>markedText(name,simulated,'analysis');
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
   fields.push({name:fieldName(tx(name),day.simulated[key]),value:String(value)});
  }
  if(day.actual!==null)fields.push({name:fieldName(t('actual')+' ('+t('km')+')',day.simulated.distanceKm),value:String(day.actual)});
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
   if(leg.km!==''&&leg.km!==null&&leg.km!==undefined)fields.push({name:fieldName(t('actual')+' · '+label+' ('+t('km')+')',day.simulated.distanceKm),value:String(leg.km)});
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
function reportSheets(){const m=model;let sheets=[{name:'Dashboard',rows:[[t('criterion'),t('average'),t('weight'),t('contribution'),t('scored'),t('scheduled')],...m.rows.map(r=>[tx(r.name),r.avg??'',r.weight,r.contribution??'',r.answered,r.total]),[t('final'),m.final??'']],widths:[50,18,18,20,20,20],percentCols:[2]},{name:'Test records',rows:[[t('section'),t('criterion'),t('sub'),t('test'),t('day'),t('route'),t('checkpoint'),t('average'),t('distance'),t('cumulative'),t('note')],...m.entries.map(e=>[t(e.tab),tx(e.test.cat),tx(e.test.sub),testName(e.test),e.day??'',t(e.routeId),e.quarter?e.quarter*25+'%':'',e.score,e.distance??'',e.cumulative??'',e.note])],widths:[25,35,45,70,12,25,16,14,18,22,70],distanceCols:[8,9]}];
 for(const {id,name,items,heads} of noteGroups()){
  const headers=['section','day','date','driver','route',...heads].map(t);
  const rows=items.map(e=>[t(e.tab),period(e),dateDigits(e.date)||'',displayDigits(e.driver)||'',roadNames(e),...noteDetails(e)]);
  sheets.push({name,rows:[headers,...rows],font:lang()==='fa'?'B Nazanin':undefined,widths:[25,14,18,24,24,...(id==='testNotes'?[32]:[]),48,70]});
 }
 const ctx=api.reportContext();for(const [tab,plan] of [['drive',ctx.drivePlan],['durability',ctx.durabilityPlan]]){const groups=R.journey(ctx.snapshot,tab,plan).types;sheets.push({name:tab==='drive'?'Drive routes':'Durability routes',rows:[[t('route'),t('day'),t('scheduled')+' '+t('km'),t('scored')+' '+t('km')],...groups.map(g=>[t(g.kind),g.days.size,g.km,g.recorded?g.actual:''])],widths:[35,18,25,25],distanceCols:[3]})}
 const comparison=view.comparisons.length?comparisonData():null;
 if(comparison){const {cases,metrics}=comparison;sheets.push({name:'Comparison',rows:[[t('criterion'),...cases.map(c=>c.title)],...R.criteria.map(c=>[tx(c.name),...metrics.map(m=>m.rows.find(r=>r.id===c.id)?.avg??'')])],widths:[40,...cases.map(()=>28)]})}

 const distribution=R.pointDistribution(m,view.pointBasis);
 const pointRows=distribution.groups.flatMap(({key,rows})=>rows.flatMap(row=>
  row.items.map(item=>[t(key+'Band'),tx(row.name),subName(item.name),item.average,item.entries.length])));
 sheets.push({name:'Point groups',rows:[[pointLabel(),t('criterion'),t('sub'),t(view.pointBasis==='scores'?'bandMean':'average'),t('scoreCount')],...pointRows],widths:[35,40,65,28,18]});
 if(comparison){const {cases,metrics}=comparison,units=new Map();metrics.forEach(m=>m.units.forEach(u=>units.set(u.key,u)));sheets.push({name:'Test comparison',rows:[[t('section'),t('criterion'),t('test'),...cases.map(c=>c.title)],...[...units].map(([key,u])=>[t(u.tab),tx(u.test.cat),testName(u.test),...metrics.map(m=>m.units.find(v=>v.key===key)?.avg??'')])],widths:[25,40,70,...cases.map(()=>28)]})}
 const equipment=window.BAMCO_EQUIPMENT.report();
 if(equipment.length)sheets.push({name:t('equipment'),rows:[[t('equipmentStatus'),...equipment[0].heads],...equipment.flatMap(group=>group.rows.map(row=>[group.label,...row]))],widths:[34,28,30,55]});
 return sheets;}
function exportCharts(includeComparison=true){const charts=[{name:t('performance'),svg:Charts.columns(model.rows,chartOptions(t('performance')))},{name:t('distribution'),svg:Charts.quality(model.histogram,gradeLabels(),chartOptions(t('distribution')))},{name:t('radar'),svg:mainRadar()}];if(includeComparison&&view.comparisons.length){const {cases,metrics}=comparisonData();charts.push({name:t('overlap'),svg:Charts.radar(R.criteria,metrics.map((m,i)=>({title:cases[i].title,rows:m.rows})),{...chartOptions(t('overlap')),compare:true})});charts.push({name:t('criterionComparison'),svg:Charts.grouped(R.criteria.map(c=>({id:c.id,name:tx(c.name)})),metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.rows.map(r=>[r.id,r.avg]))})),chartOptions(t('criterionComparison')))});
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
  if(!v.retry)v.analysis.unsaved=false;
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
 const metrics=[model,...view.comparisons.map(c=>R.build(c.snapshot,{mode:c.assessment_type==='static'?'supplementary':c.assessment_type||view.mode,archived:c.status==='completed'}))];
 const series=metrics.map((m,i)=>({title:cases[i].title,rows:m.rows,values:Object.fromEntries(m.rows.map(r=>[r.id,r.avg]))}));
 const items=R.criteria.filter(c=>series.some(s=>s.values[c.id]!=null)).map(c=>({id:c.id,name:tx(c.name)}));
 const deltas=items.map(c=>[c.name,...series.map((s,i)=>{
  const base=series[0].values[c.id],val=s.values[c.id];
  return !i?n(base,2):val==null?'—':n(val,2)+(base==null?'':'  ('+signed(base-val)+')');
 })]);
 return {cases,metrics,series,items,deltas};
}
// Match the selected car to its line color in the radar and comparison charts.
const seriesArt=['car1','car0','car3','car2','car4','car5'];
function comparison(){
 let body=`<div class="rd-compare-toolbar"><b>${t('closed')}</b><div class="report-actions rd-compare-actions">${button(t('refresh'),'data-case-refresh')}${button(t('runCompare'),'data-case-compare','primary',!view.selected.length)}</div></div><p role="status">${esc(view.compareStatus)}</p>`;
 if(view.caseList)body+=view.caseList.length?'<div class="report-case-picker">'+view.caseList.map((c,i)=>{
  const checked=view.selected.includes(c.id);
  const car=seriesArt[checked?1+view.selected.indexOf(c.id):1+i%5];
  return `<label style="${Art.style(car)}"><input type="checkbox" data-compare-id="${esc(c.id)}" ${checked?'checked':view.selected.length>=5?'disabled':''}>${art(car)}<span>${user(c.title)}<small>${esc(formatDate(c.updated_at))}</small></span></label>`;
 }).join('')+'</div>':empty('noCases');
 if(!view.comparisons.length)return card(t('compare'),body);
 const {cases,metrics,series,items}=comparisonData(),legend=caseLegend(cases);
 body+='<div class="report-compare-cards">'+cases.map((c,i)=>`<article style="--series:${Charts.seriesColors[i]};${Art.style(seriesArt[i])}"><div class="rd-car-name">${art(seriesArt[i])}${user(c.title)}</div><strong dir="ltr">${n(metrics[i].final,2)} <small>/ ${n(100)}</small></strong><small>${t('completion')}</small>${completionMeter(metrics[i],'compare',c.title)}</article>`).join('')+'</div>';
 if(view.detail){
  const units=new Map();for(const m of metrics)for(const u of m.units)if(u.categoryId===view.detail&&u.avg!=null)units.set(u.key,u);
  const tests=[...units.values()].map(u=>({id:u.key,name:testName(u.test)}));
  const scores=metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.units.map(u=>[u.key,u.avg]))}));
  return card(t('testComparison'),'<div class="report-actions rd-compare-actions">'+button(t('backCompare'),'data-compare-back')+'</div>'+legend+chartFrame(Charts.grouped(tests,scores,{...chartOptions(t('testComparison')),detail:true}),'comparison-test-columns')+table([t('test'),...cases.map(c=>c.title)],tests.map(q=>[esc(q.name),...scores.map(s=>n(s.values[q.id]))])));
 }
 const toggles='<div class="report-actions rd-compare-actions">'+['overlap','separate'].map(k=>button(t(k),'data-radar-mode="'+k+'"',k===view.radarMode?'primary':'secondary')).join('')+'</div>';
 const charts=view.radarMode==='overlap'?legend+chartFrame(Charts.radar(R.criteria,series,{...chartOptions(t('overlap')),compare:true}),'comparison-radar-overlay'):'<div class="rd-radars">'+series.map((s,i)=>'<article>'+user(s.title)+radar(s.rows,true,s.title,Charts.seriesColors[i])+'</article>').join('')+'</div>';
 const differences=table([t('criterion'),...cases.map(c=>c.title)],items.map(c=>[criterionLabel(c.id,c.name,'data-compare-detail'),...series.map((s,i)=>{
  const base=series[0].values[c.id],val=s.values[c.id],diff=base-val;
  return n(val,2)+(i&&base!=null&&val!=null?`<bdi dir="ltr" class="rd-delta ${diff>0?'plus':diff<0?'minus':''}">${signed(diff)}</bdi>`:'');
 })]));
 return card(t('compare'),body)+card(t('comparisonRadar'),toggles+charts,'radar')+card(t('difference')+' · '+t('out10'),differences,'C11')+card(t('criterionComparison'),legend+chartFrame(Charts.grouped(items,series,chartOptions(t('criterionComparison'))),'comparison-criterion-columns'),'performance');
}
const endpoint='https://cwpfzvcwuiawjtvsnpkq.supabase.co/functions/v1/vehicle-technical-review';
function review(){
 const entry=view.analysis.transientTechnical||settings().technicalReview;
 return entry&&(!entry.caseId||entry.caseId===caseKey)?entry:null;
}
const getPrompt=(purpose='improvement')=>view.prompts[purpose]?.definition?.content||'';
function promptField(purpose,id){
 const text=window.BAMCO_BANKS?.translation?.(getPrompt(purpose),lang())??getPrompt(purpose),error=view.promptErrors[purpose];
 const note=error?t('promptUnavailable'):!text?t('promptLoading'):'';
 const status=note?`<p class="rd-prompt-hint" role="status">${esc(note)} ${error?button(t('retry'),'data-prompt-reload="'+purpose+'"'):''}</p>`:'';
 return `<label class="field">${t('prompt')}<textarea id="${id}" dir="auto" rows="8" readonly>${esc(plainHeh(text))}</textarea></label>${status}`;
}
function suggestions(){
 const list=review()?.report?.suggestions||[];
 const checked=value=>window.BAMCO_COMMENTS?.reviewed?.(value,lang())??value;
 return {heads:['opportunity','reasoning','causes','diagnostic','correction','relatedStandards'].map(t),rows:list.map(s=>[checked(s.improvementOpportunity),checked(s.linkedResultsReasoning),s.probableCauses.map(checked).join(' / '),checked(s.diagnosticTest),checked(s.correctiveActionIfConfirmed),[checked(s.relatedStandards)||t('standardUnverified'),...(s.standardSources||[]).map(a=>a.url)].join('\n')])};
}
// Bind each download to the exact result on screen, even for an archived
// assessment or when a later rerun fails. The workbook never requests inference.
function reviewDownloadIcon(){return '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="5" width="29" height="36" rx="8" fill="#d5ecdf" stroke="#6e9d85" stroke-width="1.7"/><path d="M28 5v8a3 3 0 0 0 3 3h6" fill="#f5fbf7" stroke="#6e9d85" stroke-width="1.7"/><path d="M15 20h15M15 25h8M15 30h6" stroke="#8bb29c" stroke-width="2" stroke-linecap="round"/><circle cx="34" cy="35" r="11" fill="#f0e5f7" stroke="#b69bca" stroke-width="1.5"/><path d="M34 29v11m-4-4 4 4 4-4" fill="none" stroke="#806098" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>'}
function reviewCaption(kind,entry,details){
 const v=view,language=lang(),name=title(),section=t(v.mode);
 const header=document.createElement('div');
 header.className='rd-review-caption'+(kind==='alignment'?' ea-reviewed-at':'');
 const date=new Date(entry.at);
 const at=Number.isFinite(date.valueOf())?new Intl.DateTimeFormat(
  language==='fa'?'fa-IR':language,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'}
 ).format(date):'';
 header.innerHTML='<strong>'+esc(t('lastAnalysis'))+'</strong><time>'+esc(at)+'</time>'+
  '<button type="button" class="rd-review-download" data-review-excel="'+kind+'" aria-label="'+esc(t('reviewExcel'))+'" title="'+esc(t('reviewExcel'))+'">'+reviewDownloadIcon()+'</button>'+
  '<span role="status"></span>';
 if(at)header.querySelector('time').dateTime=date.toISOString();
 const btn=header.querySelector('button'),status=header.lastElementChild;
 const active=()=>btn.isConnected&&current(v)&&v.tab===kind&&v.mode===(api.reportMode()||'all')&&
  lang()===language&&document.body.dataset.view==='results';
 btn.onclick=async()=>{
  if(btn.disabled||!active())return;
  btn.disabled=true;btn.setAttribute('aria-busy','true');btn.setAttribute('aria-label',t('scoreExcelWait'));status.textContent='';
  try{
   const Excel=await window.BAMCO_EXCEL.load();
   if(!active())return;
   const book=window.BAMCO_REVIEW_WORKBOOK.build(Excel,{
    kind,language,title:name,section,at,tx,t,report:entry.report,tests:entry.tests,provisional:entry.provisional,...details
   });
   const buffer=await book.xlsx.writeBuffer();
   if(!active())return;
   const filename=[name,t(kind),details.author].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]/g,'-').slice(0,160);
   api.exportFile(buffer,filename+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }catch{
   if(active())status.textContent=t('scoreExcelFailed');
  }finally{
   btn.disabled=false;btn.removeAttribute('aria-busy');btn.setAttribute('aria-label',t('reviewExcel'));
  }
 };
 return header;
}
function reviewStudio(illustration,field,controls){
 const facts=[[t('recordCount'),model.entries.length],[t('ratedCriteria'),model.rows.filter(r=>r.avg!=null).length],[t('feedback'),notes.length]];
 return `<div class="rd-studio"><aside>${art(illustration)}<dl>${facts.map(([name,value])=>`<div><dt>${esc(name)}</dt><dd>${n(value)}</dd></div>`).join('')}</dl></aside><div>${field}${controls}</div></div>`;
}
function alignmentPanel(){
 const field=promptField('expert_opinion','rdAlignmentPrompt');
 const controls=`<div class="report-actions">${button(t('send'),'data-alignment-run','primary',true)}</div>`;
 const panel=reviewStudio('technical',field,controls);
 return card(t('alignment'),`<div data-alignment-panel data-no-translate>${panel}<div data-alignment-output></div></div>`,'technical','rd-analysis rd-alignment');
}
function technical(){
 const saved=review(),{heads,rows}=suggestions();
 const field=promptField('improvement','rdPrompt');
 const controls=`<div class="report-actions">${button(rows.length?t('rerunAnalysis'):t('send'),'data-ai-run','primary',view.analysis.running||!hasEvidence()||!getPrompt().trim())}</div>`;
 const cells=rows.map((r,i)=>r.map((v,col)=>col===5?comment(saved.report.suggestions[i].relatedStandards||t('standardUnverified'))+(saved.report.suggestions[i].standardSources||[]).filter(a=>/^https:\/\//.test(a.url)).map(a=>'<a class="rd-standard-source" target="_blank" rel="noopener noreferrer" href="'+esc(a.url)+'">'+(a.title?comment(a.title):esc(t('source')))+'</a>').join(''):comment(v)));
 const stale=rows.length&&saved.fingerprint!==fingerprint();
 const results=rows.length?`<div data-technical-result="${stale?'stale':''}"></div>`+(stale?'<p>'+t('analysisStale')+'</p>':'')+(saved.prompt&&saved.prompt!==getPrompt()?'<details><summary>'+t('analysisSaved')+'</summary>'+comment(saved.prompt)+'</details>':'')+table(heads,cells,'rd-analysis-table',true):'';
 const panel=reviewStudio('technical',field,controls);
 return card(t('technical'),panel+'<p role="status">'+esc(view.analysis.running?t('analyzing'):view.aiStatus||(!rows.length&&!hasEvidence()?t('empty'):''))+'</p>'+results,'technical','rd-analysis');
}
async function loadPrompt(purpose='improvement'){
 const v=view,tab=purpose==='improvement'?'technical':'alignment';
 const request={};v.promptLoads??={};v.promptLoads[purpose]=request;
 v.prompts[purpose]=null;v.promptErrors[purpose]=false;
 if(current(v)&&v.tab===tab)render();
 try{
  const row=await window.BAMCO_BANKS.activePrompt(purpose);
  if(!current(v)||v.promptLoads[purpose]!==request)return;
  v.prompts[purpose]=row;
 }catch{
  if(!current(v)||v.promptLoads[purpose]!==request)return;
  v.promptErrors[purpose]=true;
 }
 if(current(v)&&v.tab===tab)render();
}
async function runAI(){
 const v=view,session=v.analysis,prompt=getPrompt();
 if(session.running||!hasEvidence()||!prompt.trim())return;
 const payload={...analysisPayload(),bankPromptId:v.prompts.improvement.id},stamp=fingerprint(),language=lang();
 if(new TextEncoder().encode(JSON.stringify(payload)).length>10000000||payload.photos.length>300){v.aiStatus=t('analysisLarge');render();return}
 session.running=true;v.aiStatus='';render();
 try{
  const response=await fetch(window.BAMCO_PORTAL.functionURL?.(endpoint)||endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await window.BAMCO_PORTAL.token()},body:JSON.stringify(payload),signal:AbortSignal.timeout(145000)});
  const result=await response.json();
  if(!response.ok||!result.ok||!validReport(result.report))throw Error(result.openaiCode||result.error||'review');
  if(!sameCase(session))return;
  const entry={caseId:session.caseId,report:result.report,prompt,fingerprint:stamp,at:new Date().toISOString(),language,model:result.model,promptId:result.promptId||'custom'};
  v.aiStatus='';
  if(api.isReadOnly())session.transientTechnical=entry;
  else await commitAnalysis(session,null,entry);
 }catch(error){if(current(v)&&['prompt_changed','no_active_prompt','prompt_bank_unavailable'].includes(error.message)){await loadPrompt('improvement');v.aiStatus=t('promptChanged')}else v.aiStatus=t(error.message==='payload_too_large'?'analysisLarge':error.message==='insufficient_quota'?'apiQuota':error.message==='openai_key_missing'?'apiMissing':(error.name==='TimeoutError'||error.message==='openai_timeout')?'apiTimeout':'analysisFailed')}
 finally{session.running=false;if(sameCase(session)&&current(view))render()}
}

function saveMessage(ok){
 const index={fa:0,en:1,zh:2}[lang()];
 return (ok?['داشبورد ذخیره شد.','Dashboard saved.','仪表板已保存。']:['ذخیره تأیید نشد. دوباره تلاش کنید.','Save failed. Try again.','保存失败，请重试。'])[index];
}

// The same tab order and case permissions drive the dashboard and its export.
function visibleReportTabs(){
 return tabs.filter(k=>(k!=='bed'||api.hasBed(model.snapshot.config||{}))&&(k!=='opinions'||hasExpertOpinions())&&
   (k!=='alignment'||(hasExpertOpinions()&&window.BAMCO_ALIGNMENT&&window.BAMCO_PORTAL?.can('results'))));
}
const chapterKey=tab=>({summaryNav:'summary',pointSummary:'points',feedback:'notes'})[tab]||tab;
const chapterOrder=tabs.map(chapterKey);
function bedPrintViews(){
 const template=document.createElement('template');
 template.innerHTML=api.bedDiagram('print-bed-',true);
 const labels=[['نمای بالا','Top view','俯视图'],['نمای سمت چپ','Left side','左视图'],['نمای سمت راست','Right side','右视图']];
 return Array.from(template.content.querySelectorAll('.bed-sketch'),(pane,index)=>{
  const svg=pane.querySelector('svg'),[,,width,height]=svg.getAttribute('viewBox').split(' ').map(Number);
  for(const truck of svg.querySelectorAll('.bed-truck'))truck.style.mixBlendMode='multiply';
  for(const pin of pane.querySelectorAll('[data-bed-pin]')){
   const x=parseFloat(pin.style.left)*width/100,y=parseFloat(pin.style.top)*height/100;
   const badge=document.createElementNS(svg.namespaceURI,'g');
   badge.setAttribute('transform','translate('+x+' '+y+')');
   badge.innerHTML='<circle r="15" fill="'+api.bedInk[pin.dataset.bedGroup]+'" stroke="white" stroke-width="2"/><text y="5.5" text-anchor="middle" fill="white" font-size="18" font-weight="bold">'+n(Number(pin.dataset.bedPin))+'</text>';
   svg.append(badge);
  }
  return {label:labels[index][lang()==='fa'?0:lang()==='zh'?2:1],svg:new XMLSerializer().serializeToString(svg),height:Math.round(height*1.1)};
 });
}
function appendTrends({heading,grid,blocks,show}){
 const units=trendUnits(),missing=[];
 for(const {u,entries} of units){
  if(!entries.length){missing.push([tx(u.test.cat),tx(u.test.sub),testName(u.test),n(u.total)]);continue}
  const name=[tx(u.test.cat),tx(u.test.sub),testName(u.test)].filter(Boolean).join(' · ');
  // Split long series so individual day labels and scores remain legible on A4.
  for(let i=0;i<entries.length;i+=11){
   const part=entries.slice(i,i+11);
   const range=entries.length>11?' · '+n(i+1)+'–'+n(i+part.length)+' / '+n(entries.length):'';
   if(show('chart'))blocks.push({label:name+range,svg:lineSvg(part,i),height:212});
   else if(show('table'))heading(name+range);
   if(!show('table'))continue;
   grid(['day','date','route','score','distance','note'].map(t),part.map(e=>[
    [period(e),e.quarter?n(e.quarter*25)+pct():''].filter(Boolean).join(' · ')||'—',dateDigits(e.date)||'—',
    [roadNames(e),e.routeLabel].filter(Boolean).join('\n')||'—',n(e.score),markedText(n(e.distance),e.simulatedDistance),e.note||'—'
   ]),[12,14,22,10,12,30],{grades:part.map(e=>Contract.band(e.score)),gradeColumn:3,proseColumn:5});
  }
 }
 if(show('missing')&&(missing.length||!units.length)){
  heading(t('noData'));
  grid(['criterion','sub','test','scheduled'].map(t),missing,[21,24,42,13]);
 }
}

function pdfData({sections,opinions,stale,alignmentPrompt,parts={}}={}){
 // The preset initializes the checkboxes. Both preview and export use the selected chapters.
 const gradeGuide=sections?.has('gradeGuide')??false;
 const part=(chapter,key)=>!parts[chapter]||parts[chapter].has(key);
 const scoreGroup=score=>Contract.band(score)||'unrated';
 const allowed=visibleReportTabs();
 const date=value=>new Intl.DateTimeFormat(lang()==='fa'?'fa-IR':lang(),{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'}).format(new Date(value));
 const include=key=>!sections||sections.has(key);
 const s=settings(),blocks=[];
 const heading=(label,part)=>blocks.push({label,part});
 const section=(section,label)=>blocks.push({section,label});
 const grid=(heads,rows,widths,options)=>blocks.push({heads,rows:rows.length?rows:[[t('noData')]],widths,...options});
 const chart=(label,svg,height,part)=>blocks.push({label,svg,height,part});
 const pictures=include('vehiclePhoto')?[[t('vehiclePhoto'),coverPhoto(s.photos)]]:[];
 if(include('overview')){
  section('overview',t('overview'));
  if(part('overview','performance'))chart(t('performance'),Charts.columns(model.rows,chartOptions(t('performance'))),473,'performance');
  if(part('overview','distribution'))chart(t('distribution'),Charts.quality(model.histogram,gradeLabels(),chartOptions(t('distribution'))),385,'distribution');
  if(part('overview','radar')&&radarCriteria().length)chart(t('radar'),mainRadar(),550,'radar');
  if(part('overview','subRadar')||part('overview','axes'))for(const r of radarCriteria()){
   const locale=lang()==='fa'?0:lang()==='zh'?2:1;
   const axes=R.radarSubcriteria(model,r.id).map(a=>({...a,name:a.labels?.[locale]||tx(a.name)}));
   if(!axes.length)continue;
   const label=t('subRadar')+' · '+tx(r.name);
   if(part('overview','subRadar'))chart(label,Charts.subRadar(axes,chartOptions(label)),490,'subRadar');
   if(part('overview','axes'))grid([t('sub'),t('average')+' / '+n(10),t('weight'),t('radarValue')+' / '+n(100)],
    axes.map(a=>[a.name,n(a.avg,2),n(a.weight*100,2)+pct(),n(a.visual,2)]),[49,16,16,19],{part:'axes',grades:axes.map(a=>Contract.band(a.avg)),gradeColumn:1});
  }
 }
 if(include('alignment')&&allowed.includes('alignment')&&opinions){
  section('alignment',t('alignment'));
  window.BAMCO_ALIGNMENT.appendReport({showPart:key=>part('alignment',key),opinions,model,caseId:stateKey(),saved:s.alignmentReviews||{},
   view:view.analysis.alignment.get(view.mode),language:lang(),readOnly:api.isReadOnly(),t,n,tx,heading,grid,date,prompt:alignmentPrompt});
 }
 if(include('equipment')){
  const equipment=window.BAMCO_EQUIPMENT.report().filter(g=>part('equipment',g.state));
  section('equipment',t('equipment'));
  if(!equipment.length)grid([t('equipment')],[]);
  for(const group of equipment){
   heading(group.title);
   grid([...group.heads.slice(0,2),group.label],group.rows,[22,27,51],{equipmentState:group.state});
  }
 }
 if(include('bed')&&api.hasBed(model.snapshot.config||{})){
  const {result,ordered,heads,values,prior,pairHeads,pairValues}=bedReport();
  section('bed',t('bed'));
  const paired=list=>ratio(list.filter(r=>r.level!==null).length,list.length);
  grid([t('bedCount'),t('bedPairsDone'),t('bedWorst')+' · '+t('bedUnit'),t('bedFinal')],
    [[paired(result.rows),paired(result.pairs),api.bedValue(result.peak),api.bedRating(result.level)]],[22,22,28,28],{bedLevels:[result.level],bedColumn:3});
  if(part('bed','views'))blocks.push(...bedPrintViews());
  const alerts=[...ordered,...result.pairs].filter(r=>r.level>=2).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
  if(part('bed','alerts')&&alerts.length)grid([t('bedAlerts'),t('bedMm'),t('bedQuality')],alerts.map(r=>[
   r.id?n(r.id)+' · '+tx(r.label):n(r.right)+' ↔ '+n(r.left),api.bedValue(r.delta,!!r.id),api.bedRating(r.level)
  ]),[50,25,25],{bedLevels:alerts.map(r=>r.level),bedColumn:2});
  if(part('bed','measurements')){
  heading(t('bedTitle')+' · '+t('bedUnit'),'measurements');
  grid(heads,values,prior?[24,11,11,11,10,20,13]:[28,12,12,12,12,24],{bedLevels:ordered.map(r=>r.level),bedColumn:5});
  heading(t('bedPairTitle')+' · '+t('bedUnit'));
  grid(pairHeads,pairValues,[16,17,17,20,30],{bedLevels:result.pairs.map(r=>r.level),bedColumn:4});
  }
  if(part('bed','limits')){
  grid([t('bedThresholds'),t('bedQuality')],[0,...api.bedLimits].map((low,i)=>{
   const high=api.bedLimits[i];
   return [[i?t('bedOver'):'',n(low),high?t('bedThrough'):'',high?n(high):''].filter(Boolean).join(' '),api.bedRating(i)];
  }),[65,35],{bedLevels:[0,1,2,3,4],bedColumn:1});
  grid([t('bedTitle')],[[t('bedMethod')]]);
  }
 }
 if(include('summary')){
  section('summary',t('summary'));
  const leaders=highlights(model.rows);
  if(part('summary','leaders')&&leaders.length)blocks.push({kind:'highlights',items:leaders});
  if(part('summary','table'))grid([t('criterion'),t('average'),t('weight'),t('contribution'),t('completion')],model.rows.map(r=>[tx(r.name),n(r.avg,2),n(r.weight*100,3)+pct(),n(r.contribution,2),ratio(r.answered,r.total)]),[31,13,16,17,23],{kind:'criteria',meters:model.rows.map(answerProgress),criteria:model.rows.map(r=>criterionArt(r.id)),grades:model.rows.map(r=>Contract.band(r.avg)),gradeColumn:1});
 }
 if(include('points')){
  const distribution=R.pointDistribution(model,view.pointBasis),groupsByBand=bandCounts(distribution);
  section('points',t('pointSummary'));
  if(part('points','bandChart')&&distribution.total)blocks.push({kind:'bandChart',groups:groupsByBand});
  for(const {key:band,rows:groups,count} of distribution.groups){
   if(!part('points',band))continue;
   const rows=[],criteria=[];
   for(const g of groups)for(const item of g.items){
    rows.push([tx(g.name),subName(item.name),n(item.average,2),n(item.entries.length)]);
    criteria.push(criterionArt(g.id));
   }
   grid([t(band+'Band'),t('sub')+' · '+n(count)+' '+pointUnit(count),t(view.pointBasis==='scores'?'bandMean':'average'),t('scoreCount')],rows,[30,37,18,15],{band,criteria,part:band});
   if(part('points','evidence'))for(const g of groups){
    const observations=g.items.flatMap(item=>item.entries).sort(order);
    if(!observations.length)continue;
    heading(t(band+'Band')+' · '+tx(g.name));
    grid(['sub','test','day','score','note'].map(t),observations.map(e=>[
     subName(e.test.sub),testName(e.test),[noteContext(e),roadNames(e),e.routeLabel].filter(Boolean).join('\n'),n(e.score),e.note||'—'
    ]),[18,28,20,10,24],{band,grades:observations.map(e=>Contract.band(e.score)),gradeColumn:3,proseColumn:4,part:band});
   }
  }
 }
 if(include('opinions')&&opinions&&allowed.includes('opinions')){
  section('opinions',t('opinions'));
  const format=new Intl.DateTimeFormat(lang()==='fa'?'fa-IR':lang(),{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'});
  blocks.push({kind:'opinions',items:(part('opinions','all')?opinions:opinions.slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).slice(0,1)).map(({author,body,created_at})=>({author,body,date:format.format(new Date(created_at))}))});
 }
 if(include('notes')){
  section('notes',t('feedback'));
  for(const {id,items,heads,widths} of noteGroups()){
   if(!part('notes',id))continue;
   heading(t(id),id);
   grid(['day','route',...heads].map(t),items.map(e=>[noteContext(e),roadNames(e),...noteDetails(e)]),widths,{kind:'notes',notes:items.map(noteMeta),roadColumn:{index:1,keys:items.map(roadKeys)}});
  }
 }
 if(include('technical')){
  section('technical',t('technical'));
  if(review()?.at)grid([t('lastAnalysis')],[[date(review().at)]]);
  if(stale??(review()?.report&&review().fingerprint!==fingerprint()))grid([t('analysisStale')],[[t('lastAnalysis')+' · '+formatDate(review().at)]]);
  const analysis=suggestions(),columns=['opportunity','reasoning','causes','diagnostic','correction','relatedStandards'];
  const selected=row=>row.filter((_,i)=>!i||part('technical',columns[i]));
  grid(selected(analysis.heads),analysis.rows.map(selected));
  if(blocks.at(-1).heads.length>1)blocks.at(-1).kind='analysis';
 }
 if(include('compare')){
  section('compare',t('compare'));
  if(view.comparisons.length){
   const {series,deltas,metrics,cases,items}=comparisonData();
   grid([t('vehicle'),t('final'),t('completion')],cases.map((c,i)=>[c.title,n(metrics[i].final,2),answerProgress(metrics[i]).percent]),[43,24,33],{meters:metrics.map(answerProgress)});
   if(part('compare','radar')){
   chart(t('comparisonRadar'),Charts.radar(R.criteria,series,{...chartOptions(t('overlap')),compare:true}),480,'radar');
   blocks.push({legend:cases.map((c,i)=>[c.title,Charts.seriesColors[i]])});
   }
   if(part('compare','difference')){
   heading(t('difference'));
   grid([t('criterion'),...cases.map(c=>c.title)],deltas,[26,...cases.map(()=>74/cases.length)],{criteria:items.map(c=>criterionArt(c.id))});
   }
   if(part('compare','criterionComparison'))for(let offset=0;offset<items.length;offset+=5){
    chart(t('criterionComparison'),Charts.grouped(items.slice(offset,offset+5),series,chartOptions(t('criterionComparison'))),395,'criterionComparison');
    blocks.push({legend:cases.map((c,i)=>[c.title,Charts.seriesColors[i]])});
   }
   if(part('compare','vehicles'))for(const [i,c] of series.entries())if(c.rows.some(r=>r.visual>0))chart(c.title,Charts.radar(R.criteria,[{...c,color:Charts.seriesColors[i]}],{...chartOptions(t('radar')),compare:true}),470);
  }else grid([t('closed')],[]);
 }
 for(const fuel of [true,false]){
  if(!include(fuel?'fuel':'routes'))continue;
  section(fuel?'fuel':'routes',t(fuel?'fuel':'routes'));
  const showDocument=()=>{
   if(!part('fuel','docFuel'))return;
   const pairs=documentedFuel();
   heading(t('docFuel'),'docFuel');grid(pairs.map(p=>p[0]),[pairs.map(p=>p[1])],undefined,{kind:'metrics',images:['car1','car3','fuel'],symbols:[icons.urban,icons.nonUrban,icons.fuel]});
  };
  if(fuel&&!journeys.length){showDocument();continue}
  if(!journeys.length){heading(t(fuel?'fuel':'routes'));grid([t(fuel?'fuel':'routes')],[])}
  for(const j of roadReports(fuel)){
   heading(t(fuel?'fuel':'routes')+' · '+t(j.tab)+(fuel?'':' · '+t('km')));
   const top=roadMetrics(j,fuel);
   grid(top.map(([name,,simulated])=>markedText(name,simulated)),[top.map(x=>x[1])],undefined,{kind:'metrics',images:fuel?fuelArt:null,symbols:(fuel?fuelIcons:journeySymbols).map(key=>icons[key])});
   if(fuel){
    if(part('fuel','range'))for(const ends of fuelReadings(j))grid(ends.map(([name,,simulated])=>markedText(name,simulated)),[ends.map(x=>x[1])],undefined,{kind:'fuelRange'});
    showDocument();
    if(!part('fuel','log'))continue;
    const log=fuelLog(j,true);
    heading(log.name,'log');grid(log.heads,log.rows,log.widths);
    continue;
   }
   for(const [i,a] of roadTables(j,true).entries()){
    const caption=a.name+' · '+t('km'),group=['types','routes','days'][i];
    if(part('routes',group)){
    heading(caption,group);
    grid(a.heads,a.rows,a.widths,{kind:'roadPanels',group,caption,panels:roadPanels(j,group),symbols:distanceIcons.map(k=>icons[k])});
    }
    if(i!==0||!part('routes','mileageChart'))continue;
    const charts=mileageCharts(j);
    charts.forEach((svg,index)=>chart(t('mileageChart')+' · '+t('km')+(charts.length>1?' · '+ratio(index+1,charts.length) :''),svg,280,'mileageChart'));
   }
  }
 }
 if(include('details')){
  section('details',t('details'));
  if(!model.rows.length)grid([t('details')],[]);
  for(const r of model.rows){
   const units=r.units.filter(u=>part('details',scoreGroup(u.avg)));
   if(!units.length&&parts.details)continue;
   blocks.push({label:tx(r.name),art:criterionArt(r.id)});
   grid([t('sub'),t('test'),t('average'),t('completion'),t('trends')],units.map(u=>[tx(u.test.sub),testName(u.test),n(u.avg,2),ratio(u.answered,u.total),{values:u.entries.map(e=>e.score)}]),[23,34,11,14,18],{grades:units.map(u=>Contract.band(u.avg)),gradeColumn:2});
  }
 }
 if(include('trends')){
  section('trends',t('trends'));
  appendTrends({heading,grid,blocks,show:key=>part('trends',key)});
 }
 if(include('quality')){
  section('quality',t('qualityTests'));
  grid(['qualityGrade','section','criterion','test','recordCount'].map(t),qualitySummaryRows(grade=>part('quality',scoreGroup(grade))),[18,12,19,43,8]);
 }
 if(include('records')){
  section('records',t('records'));
  const records=model.observations.filter(e=>part('records',scoreGroup(e.score))).sort(order);
  grid([t('section'),t('day'),t('date'),t('route'),t('test'),t('score'),t('distance'),t('note')],records.map(e=>[t(e.tab),period(e)||'—',dateDigits(e.date)||'—',[roadNames(e),e.quarter?n(e.quarter*25)+pct():''].filter(Boolean).join(' · '),testName(e.test),n(e.score),markedText(n(e.distance),e.simulatedDistance),e.note||'—']),[11,7,11,12,24,7,10,18],{roadColumn:{index:3,keys:records.map(roadKeys)},commentColumn:7,grades:records.map(e=>Contract.band(e.score)),gradeColumn:5});
 }
 if(include('photos')){
  const evidence=model.observations.filter(e=>safeImage(e.photo)&&part('photos',scoreGroup(e.score))).map(e=>[testName(e.test)+' · '+period(e),e.photo]);
  if(evidence.length){section('photos',t('photos'));blocks.push({pictures:evidence})}
 }
 // Keep each heading, chart and table with its chapter, including appendices.
 const chapters=new Map();
 let group;
 for(const block of blocks){
  if(block.section){group=[];chapters.set(block.section,group)}
  group.push(block);
 }
 for(const group of chapters.values())if(group.length===1)group.push({heads:[group[0].label],rows:[[t('noData')]]});
 blocks.length=0;
 for(const key of [...chapterOrder,'quality','records','photos'])if(chapters.has(key))blocks.push(...chapters.get(key));
 const meter=answerProgress(model);
 const reportLabels=Object.fromEntries(['contents','completion','executiveEdition','reportDate','reportPages','backContents','priorityScores','classification','noData','scoredSubs'].map(k=>[k,t(k)]));
 const coverTitle={
  drive:['گزارش ارزیابی قابلیت رانندگی','Drivability assessment report','驾驶性能评估报告'],
  durability:['گزارش آزمون دوام','Durability test report','耐久试验报告'],
  supplementary:['گزارش بررسی استاتیک','Static inspection report','静态检查报告'],
  comprehensive:['گزارش ارزیابی جامع خودرو','Comprehensive vehicle assessment report','车辆综合评估报告']
 }[view.mode];
 if(coverTitle)reportLabels.executiveEdition=coverTitle[lang()==='fa'?0:lang()==='zh'?2:1];
 reportLabels.completion={fa:'درصد پاسخ‌گویی به پرسش‌ها',en:'Questions answered',zh:'问题作答率'}[lang()];
 reportLabels.scoredSubs=pointLabel();
 const chapterIcons={opinions:'feedback',summary:'summaryNav',points:'pointSummary',notes:'feedback',records:'dailyNotes',quality:'distribution',photos:'camera'};
 const chapterArt=Object.fromEntries(blocks.filter(b=>b.section).map(b=>b.section).map(key=>{
  const {ink,wash}=Art.get(key==='opinions'?'feedback':key);
  return [key,{ink,wash,path:icons[chapterIcons[key]||key]}];
 }));
 const artKeys=new Set([...Object.keys(chapterArt),...R.criteria.map(r=>r.id),...fuelArt,'car3','award','focus','share','strength','review','weakness','dailyNotes']);
 const artwork=Object.fromEntries([...artKeys].map(key=>[key,Art.svg(key==='opinions'?'feedback':key)]));
 if(gradeGuide){
  const {ink,wash}=Art.get('award');
  chapterArt.gradeGuide={ink,wash,path:icons.award};
  artwork.gradeGuide=artwork.award;
 }
 const brand={fa:'خودروسازان بم',en:'Bam Automobile Company',zh:'巴姆汽车公司'}[lang()];
 const font=window.BAMCO_TYPE?.family(lang())||getComputedStyle(document.body).fontFamily||'serif';
 return {gradeGuide,meter,reportLabels,chapterArt,artwork,roads,specIcons:specIcons.map(k=>icons[k]),quoteIcon:icons.quote,lang:lang(),title:title(),font,rtl:lang()==='fa',brand,subtitle:t('pdf'),rawScore:model.final,decision:model.decision,specTitle:t('specs'),date:dateDigits(s.date)||formatDate(new Date()),score:n(model.final,2),result:decisionLabel(model.decision),final:t('final'),out:t('out100'),weight:weightTitle(),provisional:model.provisional&&model.final!==null?t('provisional'):'',progress:model.completion,answered:t('completion')+'    '+ratio(model.answered,model.total),pct:meter.percent,specs:include('specs')?specs():[],bands:bands.map(([range,k,code])=>[t(range),decisionLabel(k),k,code,t(k)]),pictures,blocks};
}
const coverKeys=new Set(['specs','vehiclePhoto']);
const reportRevision=()=>window.BAMCO_CASES?.current?.()?.revision;
function syncError(){
 return {syncMessage:{fa:'آخرین اطلاعات پرونده تأیید نشد. وضعیت ذخیره و اتصال را بررسی و دوباره تلاش کنید.',en:'Could not verify the latest case data. Check your save and connection, then retry.',zh:'无法确认最新数据，请检查保存状态和网络后重试。'}[lang()]};
}
async function verifyExport(){
 if(window.BAMCO_CASES?.verifyReport&&!await window.BAMCO_CASES.verifyReport())throw syncError();
 return reportRevision();
}
function reportOptions(){
 const v=view;
 if(!v||v.pdf||!current(v)||document.querySelector('.rd-report-options'))return;
 const choices=[
  ['vehiclePhoto','vehiclePhoto',!!coverPhoto(settings().photos)],['specs','specs'],
  ['gradeGuide','gradeGuide'],
  ...visibleReportTabs().map(tab=>[chapterKey(tab),tab]),
  ['quality','qualityTests'],['records','records'],['photos','photos',model.observations.some(e=>safeImage(e.photo))]
 ].filter(([, ,available=true])=>available);
 const locale=v.pdfLocale||lang();
 const languages={fa:'فارسی',en:'English',zh:'中文'};
 const codes=Object.keys(languages);
 const targets=new Set(v.pdfLocales||[locale]);
 const local=(fa,en,zh)=>[fa,en,zh][lang()==='fa'?0:lang()==='zh'?2:1];
 const needLanguage=local('حداقل یک زبان انتخاب کنید.','Select at least one language.','请至少选择一种语言。');
 const allLanguages=local('هر سه زبان','All languages','全部语言');
 const previewLanguage=local('زبان پیش‌نمایش','Preview language','预览语言');
 const bands=['weakness','review','strength'];
 const labels={
  axes:local('جدول وزن و امتیاز زیرشاخص‌ها','Subcriterion weights and scores','子指标权重与得分'),
  all:local('همه نظرها','All opinions','全部意见'),
  claims:local('بندهای نظر و نتیجه تطبیق','Claims and verdicts','逐条核对结果'),
  evidence:local('شواهد و نمرات روزانه','Daily scores and evidence','每日得分与依据'),
  omitted:local('موارد جامانده','Omissions','遗漏项'),proposals:local('سؤال‌های پیشنهادی','Suggested questions','建议问题'),
  present:local('امکانات موجود','Installed equipment','已有配置'),required:local('موارد الزامی ناموجود','Missing required items','缺失的必备配置'),
  views:local('نقشه‌های اندازه‌گیری','Measurement diagrams','测量示意图'),alerts:t('bedAlerts'),
  measurements:local('اندازه‌ها و عدم تقارن','Dimensions and asymmetry','尺寸与不对称性'),limits:t('bedThresholds'),
  leaders:local('شاخص‌های برتر و ضعیف‌تر','Highest and lowest scores','最高与最低分指标'),
  table:local('جدول نمرات','Score table','评分表'),chart:local('نمودار هر آزمون','Chart per test','各测试趋势图'),
  missing:local('آزمون‌های بی‌پاسخ','Unanswered tests','未作答测试'),unrated:local('بدون نمره','Unrated','未评分'),
  bandChart:pointLabel(),
  vehicles:local('رادار هر خودرو','Radar per vehicle','各车型雷达图'),
  range:local('کیلومتر شروع و پایان','Odometer range','起止里程'),log:local('ریز سوخت‌گیری‌ها','Refuelling log','加油明细'),
  types:local('تفکیک نوع جاده','By road type','按道路类型'),routes:local('تفکیک مسیر','By route','按路线'),days:local('ریز روزانه','Day by day','每日明细')
 };
 bands.forEach(k=>labels[k]=t(k+'Band'));
 const options={
  overview:['performance','distribution','radar','subRadar','axes'],opinions:['all'],
  alignment:['claims','evidence','omitted','proposals'],equipment:['present','required'],
  bed:['views','alerts','measurements','limits'],summary:['leaders','table'],details:[...bands,'unrated'],
  trends:['chart','table','missing'],points:['bandChart',...bands,'evidence'],notes:['dailyNotes','testNotes'],
  technical:['reasoning','causes','diagnostic','correction','relatedStandards'],
  compare:['radar','difference','criterionComparison','vehicles'],fuel:['range','docFuel','log'],
  routes:['types','routes','days','mileageChart'],quality:bands,records:[...bands,'unrated'],photos:[...bands,'unrated']
 };
 const base=new Set(['opinions','alignment','bed','technical','compare','fuel','routes']);
 const presets=[
  ['standard','performance',local('استاندارد','Standard','标准'),local('راهنمای رده‌بندی، نمای کلی، نظر نهایی، تجهیزات، ابعاد اتاق بار، شاخص‌ها، نتایج، سوخت و مسیرها','Grading guide, overview, final opinions, equipment, cargo bed dimensions, criteria, results, fuel and routes','评级说明、总览、最终意见、配置、货箱尺寸、指标、评估结果、油耗及路线')],
  ['full','dailyNotes',local('کامل','Complete','完整'),local('تمام جزئیات و پیوست‌ها','All details and appendices','所有明细和附录')]
 ];
 const standard={
  specs:[],vehiclePhoto:[],gradeGuide:[],overview:options.overview,opinions:options.opinions,
  equipment:options.equipment,bed:options.bed,summary:options.summary,details:options.details,
  points:['bandChart',...bands],fuel:options.fuel,routes:['types','mileageChart','days']
 };
 const profiles={standard,full:null};
 let activeProfile='';
 const previewLabel=local('پیش‌نمایش گزارش','Report preview','报告预览');
 const fields=cover=>choices.filter(([key])=>coverKeys.has(key)===cover).map(([key,label])=>
  `<div class="rds-card" data-chapter="${key}">
   <input type="checkbox" data-pdf-section aria-label="${esc(t(label))}" value="${key}" checked>
   <button type="button" aria-expanded="false" aria-controls="rds-${key}">${art(key==='gradeGuide'?'award':label)}<strong>${esc(t(label))}</strong></button>
  </div>`).join('');
 const panels=choices.map(([key,label])=>{
  const sub=(options[key]||[]).map(k=>
   `<label><input type="checkbox" data-part="${k}" checked><span>${esc(labels[k]||t(k))}</span></label>`
  ).join('');
  return `<section class="rds-parts" id="rds-${key}" aria-label="${esc(t(label))}" hidden>${sub}</section>`;
 }).join('');
 const glyphs={
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink:'M10 4v6H4m16 0h-6V4M4 14h6v6m4 0v-6h6',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7'
 };
 const glyph=k=>`<svg class="rp-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${glyphs[k]}"/></svg>`;
 const searchLabel=local('جست‌وجوی بخش یا جزئیات','Search sections or details','搜索章节或明细');
 const zoomTitle=local('بزرگ‌نمایی','Enlarge','放大'),fitTitle=local('بازگشت به اندازه عادی','Normal size','恢复默认大小');
 const body=`<form id="rdReportForm" data-no-translate>
  <div class="rp-controls">
   <div class="rp-options">
    <div class="rp-language" role="group" aria-label="${t('reportLanguage')}">
     <div class="rp-language-heading">
      <strong>${local('زبان‌های گزارش','Report languages','报告语言')}</strong>
      <button type="button" data-pdf-all-languages>${allLanguages}</button>
     </div>
     <div class="rp-languages">${codes.map(k=>`<button type="button" lang="${k}" data-rdx-lang="${k}" data-report-locale="${k}"><svg class="rp-icon" viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="4"/><path d="m6 10 3 3 5-6"/></svg>${languages[k]}</button>`).join('')}</div>
    </div>
   </div>
   <div class="rp-custom">
    <div class="rds-presets">
     ${presets.map(([k,,title,hint])=>`<button type="button" data-profile="${k}" aria-pressed="false" title="${esc(hint)}">${title}</button>`).join('')}
     <button type="button" data-clear>${local('پاک کردن انتخاب‌ها','Clear all','清空选择')}</button>
    </div>
    <label class="rp-search">${glyph('search')}<input type="search" data-section-search autocomplete="off" placeholder="${searchLabel}" aria-label="${searchLabel}"></label>
   </div>
   <div class="rds-nav">
    <div class="rp-group">
     <div role="group" aria-label="${esc(t('reportCover'))}">${fields(true)}</div></div>
    <div class="rp-group">
     <div role="group" aria-label="${esc(t('reportSections'))}">${fields(false)}</div></div>
    <p data-no-match hidden>${local('بخشی پیدا نشد.','No matching sections.','没有匹配的章节。')}</p>
   </div>
   <div hidden data-panels>${panels}</div>
  </div>
  <section class="rds-preview" aria-label="${previewLabel}">
   <div class="rds-preview-top">
    <strong data-page-title>${previewLabel}</strong>
    <div class="rp-preview-languages" role="group" aria-label="${previewLanguage}" hidden>
     ${codes.map(k=>`<button type="button" data-preview-lang="${k}" lang="${k}" data-report-locale="${k}" title="${previewLanguage} · ${languages[k]}">${languages[k]}</button>`).join('')}
    </div>
    <input type="hidden" id="rdReportLanguage" value="${locale}">
    <button type="button" data-expand aria-pressed="false" title="${zoomTitle}" aria-label="${zoomTitle}">${glyph('expand')}</button>
   </div>
   <div class="rds-sheet"><div data-page-image></div><div data-page-message aria-live="polite"></div></div>
   <div class="rds-pages" dir="ltr">
    <button type="button" data-prev disabled aria-label="${local('صفحه قبل','Previous page','上一页')}">${glyph('prev')}</button>
    <span data-page-position>—</span>
    <button type="button" data-next disabled aria-label="${local('صفحه بعد','Next page','下一页')}">${glyph('next')}</button>
   </div>
  </section>
 </form>`;
 const dialog=popup(t('reportOptions'),body,'rd-report-options','summaryNav');
 dialog.dataset.noTranslate='';
 const header=dialog.querySelector('header');
 header.querySelector('.rd-art').outerHTML=`<svg class="rp-pdf" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
  <path d="M12 2h13l10 10v22a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z" fill="#fff5f4" stroke="#e16a61" stroke-width="1.5"/>
  <path d="M25 2v7a3 3 0 0 0 3 3h7" fill="#ffcdc7" stroke="#e16a61" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M13 9h6m-6 4h9" stroke="#eb9c94" stroke-width="1.6" stroke-linecap="round"/>
  <rect x="2" y="17" width="31" height="17" rx="4" fill="#d6323f"/>
  <path d="M8 29v-7h3a2 2 0 0 1 0 4H8m8-4v7h2a3.5 3.5 0 0 0 0-7Zm9 7v-7h4m-4 3.5h3" stroke="#fff" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
 </svg>`;
 const vehicle=document.createElement('bdi');
 vehicle.textContent=title();vehicle.title=title();header.querySelector('h2').after(vehicle);
 const footer=document.createElement('footer');
 const downloadLabel=glyph('download')+t('createPDF');
 footer.innerHTML='<div class="rp-info"><strong aria-live="polite">'+t('reportPages')+' <span data-page-total>…</span></strong><span role="status" aria-live="polite"></span></div>'+button(t('reportCancel'),'data-pdf-cancel')+
   '<button type="submit" form="rdReportForm" class="primary" data-pdf-create>'+downloadLabel+'</button>';
 const downloads=document.createElement('div');
 downloads.className='rp-downloads';downloads.hidden=true;
 dialog.append(downloads,footer);
 function clearDownloads(){
  downloads.hidden=true;downloads.replaceChildren();
  footer.querySelector('[data-pdf-cancel]').textContent=t('reportCancel');
 }
 const form=dialog.querySelector('form'),fieldsList=[...form.querySelectorAll('[data-pdf-section]')];
 const create=footer.querySelector('[data-pdf-create]'),status=footer.querySelector('[role=status]');
 const selected=()=>new Set(fieldsList.filter(field=>field.checked).map(field=>field.value));
 const cards=fieldsList.map(field=>{
  const card=field.closest('[data-chapter]'),key=field.value;
  const pane=form.querySelector('#rds-'+key);
  card.after(pane);
  if(!pane.children.length){
   const toggle=card.querySelector('button');
   toggle.removeAttribute('aria-controls');
   toggle.removeAttribute('aria-expanded');
  }
  return {key,field,pane,items:[...pane.querySelectorAll('[data-part]')],toggle:card.querySelector('button')};
 });
 form.querySelector('[data-panels]').remove();
 const engine=window.BAMCO_REPORT_PDF;
 const active=()=>current(v)&&dialog.isConnected&&dialog.open&&document.body.dataset.view==='results';
 const total=footer.querySelector('[data-page-total]'),position=form.querySelector('[data-page-position]');
 const previous=form.querySelector('[data-prev]'),next=form.querySelector('[data-next]');
 const image=form.querySelector('[data-page-image]'),message=form.querySelector('[data-page-message]');
 const titleNode=form.querySelector('[data-page-title]'),language=form.querySelector('#rdReportLanguage');
 const previewNumber=value=>Number(value).toLocaleString(language.value==='fa'?'fa-IR':language.value==='zh'?'zh-CN':'en-US');
 const expand=form.querySelector('[data-expand]');
 const sheet=form.querySelector('.rds-sheet');
 function zoom(large){
  dialog.classList.toggle('rds-expanded',large);
  expand.setAttribute('aria-pressed',String(large));
  expand.title=large?fitTitle:zoomTitle;
  expand.setAttribute('aria-label',expand.title);
  expand.innerHTML=glyph(large?'shrink':'expand');
  sheet.scrollTop=0;
 }
 expand.onclick=()=>zoom(!dialog.classList.contains('rds-expanded'));
 image.onclick=()=>{if(!v.pdf&&image.firstElementChild)expand.click()};
 dialog.addEventListener('cancel',e=>{
  if(dialog.classList.contains('rds-expanded')&&!v.pdf){e.preventDefault();expand.click()}
 });
 const langButtons=[...form.querySelectorAll('[data-rdx-lang]')];
 const selectAll=form.querySelector('[data-pdf-all-languages]');
 const previewLanguages=form.querySelector('.rp-preview-languages');
 const previewButtons=[...previewLanguages.querySelectorAll('button')];
 const markLanguage=()=>{
  const preview=language.value||locale;
  langButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(targets.has(btn.dataset.rdxLang))));
  selectAll.setAttribute('aria-pressed',String(targets.size===codes.length));
  previewLanguages.hidden=targets.size<2;
  for(const button of previewButtons){
   button.hidden=!targets.has(button.dataset.previewLang);
   button.setAttribute('aria-pressed',String(button.dataset.previewLang===preview));
  }
  // Keep the preview locale separate from the dashboard and the other downloads.
  for(const node of [total,position,image,titleNode]){
   node.dataset.reportLocale=preview;
   node.lang=preview;
  }
 };
 markLanguage();
 for(const button of previewButtons)button.onclick=()=>{
  if(button.dataset.previewLang===language.value)return;
  language.value=button.dataset.previewLang;
  markLanguage();schedule();
 };
 function changeLanguages(preview){
  language.value=targets.has(preview)?preview:([...targets].at(-1)||locale);
  markLanguage();
  sync(activeProfile);
 }
 for(const btn of langButtons)btn.onclick=()=>{
  const code=btn.dataset.rdxLang;
  if(targets.delete(code))changeLanguages(language.value);
  else {targets.add(code);changeLanguages(code)}
 };
 selectAll.onclick=()=>{
  if(targets.size===codes.length)targets.clear();
  else codes.forEach(code=>targets.add(code));
  changeLanguages(language.value);
 };
 const waiting=local('در حال صفحه‌بندی…','Paginating…','正在分页…');
 let focused=cards[0],ticket=0,paintId=0,timer,ready=null,page=1;
 function clearPage(note){
  image.replaceChildren();message.textContent=note;
  previous.disabled=next.disabled=true;position.textContent='—';titleNode.textContent=previewLabel;
 }
 async function showPage(number){
  if(!ready||!active()||v.pdf)return;
  const {source,layout}=ready;
  const serial=++paintId,valid=()=>serial===paintId&&active()&&!v.pdf;
  page=Math.max(1,Math.min(number,layout.total));
  const chapter=layout.chapters.findLast(c=>c.page<=page);
  const previewText=key=>window.BAMCO_DASHBOARD_TEXT?.[key]?.[source.lang==='fa'?0:source.lang==='zh'?2:1]||t(key);
  titleNode.textContent=printDigits(page===1?previewText('reportCover'):page===2?previewText('contents'):chapter?.title||previewLabel,source.lang);
  previous.disabled=page<=1;next.disabled=page>=layout.total;
  position.textContent='\u2066'+previewNumber(page)+' / '+previewNumber(layout.total)+'\u2069';sheet.scrollTop=0;
  image.replaceChildren();message.textContent=local('در حال ترسیم…','Rendering…','绘制中…');
  try{
   const canvas=await engine.preview(source,layout,page,valid);
   if(!valid())return;
   canvas.setAttribute('aria-label',titleNode.textContent+' '+position.textContent);
   image.replaceChildren(canvas);message.textContent='';
  }catch{
   if(valid())message.textContent=local('نمایش این صفحه ممکن نشد.','Page preview unavailable.','无法预览本页。');
  }
 }
 previous.onclick=()=>showPage(page-1);
 next.onclick=()=>showPage(page+1);
 function showFocused(){
  const target=ready?.layout.chapters.find(c=>c.id===focused.key);
  if(!ready)return;
  if(!target&&!coverKeys.has(focused.key)){showPage(2);return}
  const key=focused.part;
  const anchor=({leaders:'highlights',range:'fuelRange',table:'criteria'})[key]||key;
  showPage(ready.layout.anchors?.[focused.key+'.'+anchor]||target?.page||1);
 }
 function focusCard(card){
  focused=card;focused.part=null;
  for(const c of cards){
   c.pane.hidden=c!==card||!c.items.length;
   if(c.items.length)c.toggle.setAttribute('aria-expanded',String(c===card));
  }

 }
 for(const card of cards)card.toggle.onclick=()=>{
  if(card.key==='gradeGuide'&&card.field.checked){focusCard(card);showFocused();return}
  if(!card.items.length){card.field.click();return}
  const close=!card.pane.hidden;
  focusCard(card);
  if(close){card.pane.hidden=true;card.toggle.setAttribute('aria-expanded','false')}
  else card.toggle.scrollIntoView({block:'nearest'});
  showFocused();
 };
 focusCard(focused);
 function invalidate(){
  clearTimeout(timer);ticket++;paintId++;ready=null;
 }
 let previewRevision=reportRevision();
 v.refreshPreview=()=>{
  if(active()&&!v.pdf&&previewRevision!==reportRevision()){clearDownloads();schedule()}
 };
 dialog.addEventListener('close',()=>{invalidate();clearDownloads();delete v.refreshPreview},{once:true});
 function schedule(){
  invalidate();
  previewRevision=reportRevision();
  const id=ticket,valid=()=>id===ticket&&active()&&!v.pdf;
  if(create.disabled){total.textContent=previewNumber(0);clearPage(targets.size?t('selectOneChapter'):needLanguage);return}
  total.textContent='…';clearPage(waiting);
  timer=setTimeout(async()=>{
   if(!valid())return;
   try{
    const source=await preparePDF(language.value,selected(),valid,readParts());
    if(!valid())return;
    const layout=await engine.paginate(source,valid);
    if(!valid())return;
    ready={source,layout,revision:previewRevision};total.textContent=previewNumber(layout.total);
    showFocused();
   }catch(error){
    if(valid()){
     total.textContent='—';
     clearPage(error.reportMessage?t(error.reportMessage):local('محاسبه صفحات ممکن نشد.','Page count unavailable.','无法计算页数。'));
    }
   }
  },300);
 }
 const readParts=()=>Object.fromEntries(cards.filter(c=>c.field.checked&&c.items.length).map(c=>[
  c.key,new Set(c.items.filter(el=>el.checked).map(el=>el.dataset.part))
 ]));
 const search=form.querySelector('[data-section-search]'),nav=form.querySelector('.rds-nav');
 const clean=value=>searchKey(value).replace(/\s/g,'');
 const index=cards.map(({toggle,pane,field})=>({
  card:field.closest('[data-chapter]'),toggle,pane,
  name:clean(toggle.querySelector('strong').textContent),
  details:clean([...pane.querySelectorAll('label')].map(el=>el.textContent).join(' '))
 }));
 function filterSections(){
  const q=clean(search.value);
  for(const entry of index){
   const {card,pane,toggle,name,details}=entry;
   card.hidden=!!q&&!name.includes(q)&&!details.includes(q);
   const reveal=!card.hidden&&!!q&&details.includes(q);
   pane.hidden=!reveal;if(pane.children.length)toggle.setAttribute('aria-expanded',String(reveal));
  }
  for(const group of nav.querySelectorAll('.rp-group'))group.hidden=!group.querySelector('[data-chapter]:not([hidden])');
  nav.querySelector('[data-no-match]').hidden=index.some(row=>!row.card.hidden);
  nav.scrollTop=0;
 }
 search.oninput=filterSections;
 search.onkeydown=event=>{
  if(event.key==='Enter')event.preventDefault();
  if(event.key==='Escape'&&search.value){
   event.preventDefault();event.stopPropagation();search.value='';filterSections();
  }
 };
 const profileButtons=[...form.querySelectorAll('.rds-presets [data-profile]')];
 const sync=(profile='')=>{
  activeProfile=profile;
  const keys=selected(),count=[...keys].filter(key=>!coverKeys.has(key)).length;
  clearDownloads();
  create.disabled=!count||!targets.size;
  status.classList.toggle('rds-valid',!create.disabled);
  const amount=count.toLocaleString(lang()==='fa'?'fa-IR':'en-US');
  status.textContent=!targets.size?needLanguage:!count?t('selectOneChapter'):local(amount+' بخش انتخاب شده',amount+' sections selected','已选择 '+amount+' 个章节');
  profileButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.profile===profile)));
  schedule();
 };
 const apply=profile=>{
  search.value='';filterSections();
  const map=profiles[profile];
  for(const {field,key,items} of cards){
   field.checked=profile==='full'?key!=='gradeGuide':!!map?.[key];
   for(const el of items)el.checked=profile==='full'||!!map?.[key]?.includes(el.dataset.part);
  }
  // Keep the preview on the first selected chapter even though cover controls come first.
  focusCard(cards.find(c=>c.field.checked&&!coverKeys.has(c.key))||cards[0]);
  focused.pane.hidden=true;if(focused.items.length)focused.toggle.setAttribute('aria-expanded','false');
  sync(profile);
 };
 for(const btn of profileButtons)btn.onclick=()=>apply(btn.dataset.profile);
 form.querySelector('[data-clear]').onclick=()=>apply('');
 footer.querySelector('[data-pdf-cancel]').onclick=()=>dialog.close();
 form.onchange=({target})=>{
  const card=cards.find(c=>c.field===target||c.items.includes(target));
  if(!card)return;
  if(card!==focused){
   focusCard(card);
   if(target===card.field){
    card.pane.hidden=true;
    if(card.items.length)card.toggle.setAttribute('aria-expanded','false');
   }
  }
  const {field,items,key}=card;
  card.part=target.checked?target.dataset.part:null;
  if(field===target)items.forEach(el=>el.checked=field.checked);
  else{
   field.checked=base.has(key)||items.some(el=>el.checked);
   if(key==='points'||key==='alignment'){
    const owners=key==='points'?bands:['claims','omitted'];
    const evidence=items.find(i=>i.dataset.part==='evidence');
    if(!items.some(i=>owners.includes(i.dataset.part)&&i.checked)){
     if(target===evidence&&target.checked)items.filter(i=>owners.includes(i.dataset.part)).forEach(i=>i.checked=true);
     else evidence.checked=false;
    }
    field.checked=base.has(key)||items.some(el=>el.checked);
   }
  }
  sync();
 };
 apply('standard');
 function savePDF(file){
  window.BAMCO_I18N.withLanguage(file.code,()=>api.exportFile(file.blob,file.name,'application/pdf'));
 }
 function showDownloads(files,revision){
  // Browsers may accept only the first automatic download. Keep each PDF available on click.
  const hint=document.createElement('span');
  hint.setAttribute('role','status');hint.className='rds-valid';
  hint.textContent=local('فایل‌ها آماده‌اند. اگر فایلی دانلود نشد، زبان آن را انتخاب کنید.','PDFs ready. Select a language if its download was blocked.','PDF 已生成。如有文件未下载，请点击对应语言。');
  const buttons=document.createElement('div');
  for(const file of files){
   const btn=document.createElement('button');
   btn.type='button';btn.lang=file.code;btn.dataset.pdfFile=btn.dataset.reportLocale=file.code;
   btn.title=file.name;btn.innerHTML=glyph('download')+languages[file.code];
   btn.onclick=()=>{
    if(!active()||v.pdf)return;
    if(revision!==reportRevision()){clearDownloads();schedule();return}
    savePDF(file);
   };
   buttons.append(btn);
  }
  downloads.replaceChildren(hint,buttons);downloads.hidden=false;
  footer.querySelector('[data-pdf-cancel]').textContent=t('close');
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!active()||create.disabled||v.pdf)return;
  const locales=codes.filter(code=>targets.has(code)),sections=selected(),parts=readParts();
  v.pdfLocale=language.value;v.pdfLocales=locales;
  const prepared=ready,batch=locales.length>1;
  invalidate();clearDownloads();
  const controls=[...form.elements].filter(c=>!c.disabled);
  controls.forEach(c=>c.disabled=true);
  v.pdf=true;v.error='';create.textContent=t('pdfWait');status.textContent='';status.classList.add('rds-valid');
  const btn=document.querySelector('[data-dashboard-pdf]');
  if(btn)btn.disabled=true;
  let generating;
  try{
   const revision=await verifyExport();
   if(!active())return;
   const files=[],inputs={};
   // Render serially to limit canvas memory. Release only files from the same verified revision.
   for(const code of locales){
    if(reportRevision()!==revision)throw syncError();
    generating=code;
    if(batch)status.textContent=languages[code]+' · '+(files.length+1)+' / '+locales.length;
    const reuse=!batch&&prepared?.source.lang===code&&prepared.source.gradeGuide===sections.has('gradeGuide')&&prepared.revision===revision;
    const source=reuse?prepared.source:await preparePDF(code,sections,active,parts,inputs);
    if(!active())return;
    const blob=await engine.create(source,active);
    if(!active())return;
    const name=source.subtitle+' - '+source.title.replace(/[\\/:*?"<>|]/g,'-').slice(0,60)+(batch?' - '+code.toUpperCase():'')+'.pdf';
    files.push({blob,name,code});
   }
   generating=null;
   if(await verifyExport()!==revision)throw syncError();
   if(!active())return;
   if(batch){
    status.textContent='';
    showDownloads(files,revision);
   }
   for(const file of files)savePDF(file);
   if(!batch)dialog.close();
  }catch(error){
   if(active()){
    status.classList.remove('rds-valid');
    status.textContent=error.syncMessage||((batch&&generating?languages[generating]+' · ':'')+t(error.reportMessage||'pdfError'));
   }
  }finally{
   v.pdf=false;
   if(active()){
    controls.forEach(c=>c.disabled=false);
    create.innerHTML=downloadLabel;schedule();
   }
   if(current(v)){
    const launch=document.querySelector('[data-dashboard-pdf]');
    if(launch){launch.disabled=false;launch.innerHTML=icon('pdf')+t('pdf')}
   }
  }
 };
}
async function preparePDF(locale,sections,active,parts,inputs={}){
 const id=stateKey();
 await Promise.all([api.waitForImages(),window.BAMCO_CASES?.prepareReportLanguage?.(locale)]);
 if(!active())return;
 const allowed=visibleReportTabs(),alignment=sections.has('alignment')&&allowed.includes('alignment');
 if((sections.has('opinions')&&allowed.includes('opinions'))||alignment){
  try{inputs.opinions??=await window.BAMCO_EXPERT_OPINIONS.forReport(id,{withRevision:alignment})}
  catch{throw {reportMessage:'reportOpinionsFailed'}}
  if(!active())return;
 }
 if(alignment&&inputs.opinions.length&&!('alignmentPrompt' in inputs)){
  inputs.alignmentPrompt=null;
  try{inputs.alignmentPrompt=(await window.BAMCO_BANKS.activePrompt('expert_opinion'))?.definition?.content}
  catch{/* Mark the review as unverified if the prompt is unavailable. */}
  if(!active())return;
 }
 const previous={model,journeys,notes};
 const stale=!!(sections.has('technical')&&review()?.report&&review().fingerprint!==fingerprint());
 // Build the export in isolation. No language event or dashboard update is triggered.
 const source=window.BAMCO_I18N.withLanguage(locale,()=>{
  try{data();return pdfData({sections,...inputs,stale,parts})}
  finally{({model,journeys,notes}=previous)}
 });
 if(!source.blocks.length&&!source.gradeGuide)throw {reportMessage:'selectOneChapter'};
 try{await window.BAMCO_COMMENTS.translateReport(source)}
 catch{throw {reportMessage:'reportTranslationFailed'}}
 if(!active())return;
 // File names and preview labels also use the target language after review.
 for(const field of ['title','subtitle','date'])source[field]=printDigits(source[field],locale);
 return source;
}
function excelButton(){
 const btn=document.querySelector('[data-dashboard-excel]');
 if(btn){btn.disabled=!!view.excel;btn.innerHTML=icon('summaryNav')+t(view.excel?'scoreExcelWait':'scoreExcel')}
}
async function exportScores(){
 const v=view,locale=lang();
 const active=()=>current(v)&&document.body.dataset.view==='results'&&v.mode===(api.reportMode()||'all')&&lang()===locale;
 if(!v||v.excel||!active())return;
 v.excel=true;excelButton();
 const status=()=>document.querySelector('#assessmentDashboard .rd-status');
 if([t('scoreExcelFailed'),syncError().syncMessage].includes(status()?.textContent))status().textContent='';
 try{
  const Excel=await window.BAMCO_EXCEL.load();
  if(!active())return;
  const revision=await verifyExport();
  if(!active())return;
  const name=title(),book=window.BAMCO_DASHBOARD_EXPORT.build(Excel,model,{title:name,language:locale});
  const buffer=await book.xlsx.writeBuffer();
  if(!active())return;
  if(await verifyExport()!==revision)throw syncError();
  if(active())api.exportFile(buffer,name.replace(/[\\/:*?"<>|]/g,'-').slice(0,100)+' - '+t('scoreExcelTitle')+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 }catch(error){
  if(active()&&status())status().textContent=error.syncMessage||t('scoreExcelFailed');
 }finally{
  v.excel=false;
  if(current(v))excelButton();
 }
}
function changeTab(tab,extra={}){
 view.tab=tab;view.detail='';view.filters=resetFilters();Object.assign(view,extra);
 if(tab==='technical'||tab==='alignment')loadPrompt(tab==='technical'?'improvement':'expert_opinion');else render();
 const panel=$('assessmentDashboard');
 if(panel.getBoundingClientRect().top<0)panel.scrollIntoView({block:'start',behavior:'instant'});
 if(tab==='compare'&&view.caseList===null)listCases();
}

document.addEventListener('click',async event=>{
 if(document.body.dataset.view!=='results')return;
 const b=event.target.closest('button,[data-point],svg [data-point-group],svg [data-radar-criterion],svg [data-report-detail],svg [data-compare-detail],svg [data-mileage]');
 if(!b)return;
 const d=b.dataset;
 if(d.promptReload)return loadPrompt(d.promptReload);
 if(d.dashboardPdf!==undefined)return reportOptions();
 if(d.dashboardExcel!==undefined)return exportScores();
 if(!b.closest('#assessmentDashboard'))return;
 if('radarCriterion' in d||'radarStep' in d)return navigateRadar(d,!event.detail);
 if(d.bedPin||d.bedTarget){
  const target=$('rd-bed-'+(d.bedPin||d.bedTarget));
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'center',behavior:'instant'});
  return;
 }
 if(d.mileage)return showMileage(d.mileage,d.trip);
 if('classification' in d)return classification();
 if('bedGuide' in d)return bedClassification();
 if('qualityGrade' in d)return showQuality(Number(d.qualityGrade));
 if('showEquipment' in d)return changeTab('equipment');
 if(d.reportTab)return changeTab(d.reportTab);
 if('reportDetail' in d)return changeTab('details',{detail:d.reportDetail});
 if(d.reportTrend)return changeTab('trends',{filters:{...resetFilters(),test:d.reportTrend}});
 if('caseRefresh' in d)return listCases();
 if('caseCompare' in d)return compareCases();
 if('compareBack' in d||d.compareDetail)return changeTab('compare',{detail:d.compareDetail||''});
 if(d.radarMode){view.radarMode=d.radarMode;render()}
 if(['scores','subcriteria'].includes(d.pointBasis)){
  if(view.pointBasis===d.pointBasis)return;
  view.pointBasis=d.pointBasis;
  render();
  $('assessmentDashboard').querySelector('[data-point-basis="'+d.pointBasis+'"]')?.focus({preventScroll:true});
  return;
 }
 if('pointGroup' in d)return showPointGroup(Number(d.pointGroup));
 if('point' in d)return showPoint(view.dots?.[Number(d.point)]);
 if('enlarge' in d||'evidence' in d){const img=b.querySelector('img');return popup(img.alt,img.outerHTML,'rd-photo-dialog','camera')}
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
  const top=el.closest('.report-case-picker').scrollTop;
  sequence++;view.compareStatus='';const id=el.dataset.compareId;
  if(el.checked&&view.selected.length<5)view.selected.push(id);
  if(!el.checked)view.selected=view.selected.filter(x=>x!==id);
  view.comparisons=[];render();
  const picker=$('assessmentDashboard').querySelector('.report-case-picker');
  if(picker){
   picker.scrollTop=top;
   [...picker.querySelectorAll('input')].find(input=>input.dataset.compareId===id)?.focus({preventScroll:true});
  }
 }
});
document.addEventListener('keydown',event=>{
 if(!['Enter',' '].includes(event.key))return;
 const target=event.target.closest('#assessmentDashboard svg [role=button]');
 if(target){event.preventDefault();target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}
});
document.addEventListener('bamco:assessment-close',()=>{view=null;analysisSession=null;model=null;journeys=notes=null;sequence++;document.querySelector('.rd-dialog')?.remove()});
document.addEventListener('bamco:render',()=>{if(document.body.dataset.view!=='results')document.querySelector('.rd-dialog')?.remove()});
new MutationObserver(()=>{if(lang()!==lastLanguage){lastLanguage=lang();render()}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.BAMCO_DASHBOARD={render,exportCharts,pointBands:()=>model.pointBands,model:()=>model,reportSheets,analysisPayload,validReport,pdfData};
})();
