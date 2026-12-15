(function(){
'use strict';
const Charts=window.BAMCO_REPORT_CHARTS,Contract=window.BAMCO_REVIEW_CONTRACT;
const R=window.BAMCO_REPORT,api=window.BAMCO_ASSESSMENT,$=id=>document.getElementById(id);
const colors=['#69ad94','#ae91c5','#d9b36c','#81a9c7','#d9909d','#91b683','#b4937f','#869bd0','#c2a367','#78b1af','#b49bc5','#ca9c86','#7da395','#bd97ac','#8eaaa5'];
const lang=()=>window.BAMCO_I18N?.language||'fa',t=key=>window.BAMCO_DASHBOARD_TEXT[key]?.[lang()==='fa'?0:lang()==='zh'?2:1]||key;
const phaseLabel=()=>({fa:'فاز',en:'Phase',zh:'阶段'}[lang()]);
const period=e=>e.phase?phaseLabel()+' '+n(e.phase):e.day?t('day')+' '+n(e.day):'';
const testName=test=>/^(CUSTOM-|custom-)/.test(test.id)?test.name:tx(test.name);
const tx=value=>window.BAMCO_I18N?.text(value)||value,esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=(v,d=1)=>v===null||v===undefined||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString(lang()==='fa'?'fa-IR':lang()==='zh'?'zh-CN':'en-US',{maximumFractionDigits:d});
const stateKey=()=>window.BAMCO_CASES?.current()?.id||'local';
let lastScope=null,lastSession=null;
let view,caseKey='',model,sequence=0,aiRunning=false,lastLanguage=lang(),service=null,servicePending=false,activePromptRow=null,promptError=false;
function reset(){view={detailsEdited:false,tab:'overview',mode:'all',category:'',trend:'',trendRoute:'all',detail:'',search:'',caseList:null,selected:[],comparisons:[],compareStatus:'',pendingWeights:null,weightStatus:'',aiStatus:'',transientTechnical:null,radarMode:'separate',exportStatus:''};sequence++;}
reset();
const card=(title,body,hint='',cls='')=>'<section class="report-card '+cls+'"><header><h2>'+esc(title)+'</h2>'+(hint?'<p>'+esc(hint)+'</p>':'')+'</header>'+body+'</section>';
const empty=(key='empty')=>'<p class="report-empty">'+esc(t(key))+'</p>';
const button=(label,attr,cls='secondary',disabled=false)=>'<button type="button" class="'+cls+'" '+attr+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
const option=(value,label,current)=>'<option value="'+esc(value)+'"'+(String(value)===String(current)?' selected':'')+'>'+esc(label)+'</option>';
function selector(id,label,items,value){return '<div class="field"><label for="'+id+'">'+esc(label)+'</label><select id="'+id+'">'+items.map(([v,l])=>option(v,l,value)).join('')+'</select></div>'}
const metric=(label,value,detail='')=>'<article class="report-metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</article>';
const table=(headers,rows,cls='')=>'<div class="report-table-scroll"><table class="result-table '+cls+'"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function title(){return window.BAMCO_CASES?.current()?.title||$('assessmentName')?.textContent||t('current')}
function settings(){return api.mission('results:general')}
function saveSettings(patch,action='reportChange'){
 if(api.isReadOnly())return;
 const current=settings(),history=[...(current.history||[]),{at:new Date().toISOString(),action}].slice(-300);
 api.setMission('results:general',{...current,...patch,history});
}
function render(){
 const host=$('assessmentDashboard');if(!host||document.body.dataset.view!=='results')return;
 const session=api.editSession();
 const toolbarSave=$('resultsPanel').querySelector('[data-report-save]')||document.querySelector('[data-report-save]');
 if(toolbarSave)toolbarSave.textContent=t('save');
 const scope=api.reportMode?.()||null;
 if(lastSession!==session||caseKey!==stateKey()||lastScope!==scope){lastSession=session;caseKey=stateKey();lastScope=scope;reset();view.mode=scope||'all';}
 model=R.build(api.snapshot(),{mode:view.mode,category:view.category});
 const modeSelect=scope?'':selector('reportMode',t('section'),['all','drive','durability','supplementary'].map(k=>[k,t(k)]),view.mode);
 const catSelect=selector('reportCategory',t('criterion'),[['',t('allCriteria')],...R.criteria.map(c=>[c.id,tx(c.name)])],view.category);
 const nav=['overview','details','trends','compare','technical'].map(k=>button(t(k),'data-report-tab="'+k+'" aria-selected="'+(view.tab===k)+'" role="tab"',view.tab===k?'primary':'secondary')).join('');
 const content=view.tab==='overview'?overview():view.tab==='details'?details():view.tab==='trends'?trendView():view.tab==='compare'?comparison():technical();
 const weighting=model.weighting,weightLabel=weighting?({equal:['وزن برابر','Equal weights','等权重'],aggregate:['وزن‌دهی گروهی','Group weighting','群组赋权'],expert:['وزن‌دهی انفرادی','Individual weighting','个人赋权']}[weighting.mode]||[])[lang()==='fa'?0:lang()==='zh'?2:1]:'';
 const weightingNote=weightLabel?'<p class="report-caption">'+esc(weightLabel)+(model.rows.some(r=>r.weightFallback)?' · '+({fa:'برای زیرشاخص‌های فاقد وزن، سهم برابر در نظر گرفته شده است.',en:'Unweighted subcriteria use equal shares.',zh:'未加权子指标使用等份。'}[lang()]):'')+'</p>':'';
 host.innerHTML=weightingNote+'<p class="report-export-status" role="status">'+esc(view.exportStatus)+'</p><div class="report-filters">'+modeSelect+catSelect+'</div><nav class="report-tabs" role="tablist">'+nav+'</nav><div class="report-content" role="tabpanel">'+content+'</div>';
 window.BAMCO_DROPDOWNS?.(host);
 if(!service&&!servicePending)checkService();
}
function overview(){
 const s=settings(),current=window.BAMCO_CASES?.current();
 const meta='<div class="report-identity"><div><span>'+t('vehicle')+'</span><strong class="report-user-text">'+esc(title())+'</strong></div><div><span>'+t('evaluator')+'</span><strong class="report-user-text">'+esc(s.evaluatorName||'—')+'</strong></div><div><span>'+t('expert')+'</span><strong class="report-user-text">'+esc(s.expertName||'—')+'</strong></div><div><span>'+t('date')+'</span><strong>'+esc(s.date||formatDate(current?.createdAt)||'—')+'</strong></div></div>';
 const hero='<section class="report-card report-hero reference-hero">'+meta+'<div class="reference-score"><span>'+t('final')+'</span><strong>'+n(model.final)+'</strong><small>'+t('out100')+'</small><span class="report-decision '+model.decision+'">'+t(model.decision)+'</span>'+(model.provisional&&model.final!==null?'<small>'+t('provisional')+'</small>':'')+'</div></section>';
 const progress='<div class="reference-kpis">'+card(t('completion'),'<div class="reference-progress-head"><strong dir="ltr">'+n(model.answered)+' / '+n(model.total)+'</strong><b>'+n(model.completion*100,2)+'%</b></div><div class="report-completion"><div style="width:'+Math.min(100,model.completion*100)+'%"></div></div>',t('completionHint'))+card(t('coverage'),'<div class="reference-progress-head"><strong dir="ltr">'+n(model.units.filter(u=>u.avg!==null).length)+' / '+n(model.units.length)+'</strong><span>'+t('observations')+': '+n(model.entries.length)+'</span></div>',t('method'))+'</div>';
 let html=hero+photosView()+progress+weightsView();
 html+=card(t('compare'),'<div class="report-actions">'+button(t('compare'),'data-report-tab="compare"','primary')+button(t('trends'),'data-report-tab="trends"')+'</div>',t('compareHint'),'reference-entry');
 html+='<div class="reference-analytics">'+card(t('performance'),bars(model.rows),t('performanceHint'),'reference-column-card')+card(t('distribution'),histogram(),t('distributionHint'),'reference-quality-card')+card(t('radar'),radar(model.rows),t('performanceHint'),'reference-radar-card')+'</div>';
 html+=card(t('classification'),'<div class="reference-classification">'+[['85–100','pass'],['75–<85','conditional'],['65–<75','revise'],['<65','reject']].map(([range,key])=>'<article class="'+key+'"><b dir="ltr">'+range+'</b><strong>'+t(key)+'</strong><p>'+t(key+'Hint')+'</p></article>').join('')+'</div>');
 html+=card(t('summary'),summaryTable(model),t('detailsHint'))+pointBandsView()+commentsView()+historyView()+technical();return html;
}
const chartOptions=label=>({label,n,tx,dir:lang()==='fa'?'rtl':'ltr'});
function chartFrame(svg,kind){return '<div class="reference-chart-scroll" data-chart-container="'+kind+'">'+svg+'</div>'}
function gradeLabels(){return Array.from({length:10},(_,i)=>t('grade'+(i+1)))}
function pointBandsView(){const bands=model.pointBands;return card(t('pointSummary'),'<div class="reference-point-bands">'+['strength','review','weakness'].map(band=>{const entries=bands[band],groups=model.rows.map(c=>({...c,entries:entries.filter(e=>R.categoryId(e.test)===c.id)})).filter(g=>g.entries.length);return '<section class="reference-point-band '+band+'" data-point-band="'+band+'"><h3>'+t(band+'Band')+'</h3><div class="reference-band-count">'+n(entries.length)+' '+t('recordedPoints')+'</div><p>'+t(band+'Range')+'</p>'+groups.map(g=>'<details class="reference-point-group"><summary><strong>'+esc(tx(g.name))+'</strong><span>'+n(g.entries.length)+'</span></summary>'+g.entries.map(e=>'<article data-point-key="'+esc(e.recordKey)+'"><strong class="'+(/^(custom-|CUSTOM-)/.test(e.test.id)?'report-user-text':'')+'">'+esc(testName(e.test))+'</strong><b>'+n(e.score)+' '+t('out10')+'</b><small>'+t(e.tab)+(period(e)?' · '+period(e):'')+(e.routeId!=='unknown'?' · '+t(e.routeId):'')+(e.quarter?' · '+n(e.quarter*25)+'%':'')+'</small><small>'+esc(tx(e.test.sub))+'</small>'+(e.note?'<p class="report-user-text">'+esc(e.note)+'</p>':'')+button(t('records'),'data-report-trend="'+esc(e.unitKey)+'"','report-text-button')+'</article>').join('')+'</details>').join('')+(!entries.length?empty('none'):'')+'</section>'}).join('')+'</div>',t('pointHint'))}

function bars(rows){return chartFrame(Charts.columns(rows,chartOptions(t('performance'))),'weighted-columns')}
function histogram(){return chartFrame(Charts.quality(model.histogram,gradeLabels(),chartOptions(t('distribution'))),'quality-frequency')}
function radar(rows,compare=false,titleText='',color){return chartFrame(Charts.radar(R.criteria,[{title:titleText,rows,color}],{...chartOptions(t('radar')),compare}),compare?'comparison-radar-separate':'weighted-radar')}

function summaryTable(m){return table([t('criterion'),t('average')+' / 10',t('weight'),t('contribution'),t('completion')],m.rows.map(r=>[button(tx(r.name),'data-report-detail="'+r.id+'"','report-text-button'),n(r.avg),n(r.weight*100)+'%',n(r.contribution),'<bdi dir="ltr">'+n(r.answered)+' / '+n(r.total)+'</bdi><div class="report-mini-bar"><i style="width:'+Math.min(100,(r.total?r.answered/r.total:0)*100)+'%"></i></div>']))}
function points(rows){return rows.length?'<div class="report-points">'+rows.map(r=>'<button type="button" data-report-detail="'+r.id+'"><span>'+esc(tx(r.name))+'</span><strong>'+n(r.avg)+' / 10</strong></button>').join('')+'</div>':empty('none')}
function weightsView(){
 const s=settings(),pending=view.pendingWeights;
 const source=model.hasMainDefaults?({fa:'تنظیمات وزن‌دهی شاخص‌های اصلی',en:'Main criterion weighting settings',zh:'主指标权重设置'})[lang()]:t('equal');
 const reset=model.hasMainDefaults?({fa:'بازگشت به تنظیمات وزن‌دهی',en:'Restore weighting settings',zh:'恢复权重设置'})[lang()]:t('reset');
 return card(t('weights'),'<p class="report-caption">'+esc(s.weightSource||source)+'</p><div class="report-actions">'+button(t('template'),'data-weight-template')+'<label class="secondary report-file-button">'+t('weightFile')+'<input id="reportWeightFile" type="file" accept=".xlsx" '+(api.isReadOnly()?'disabled':'')+'></label>'+button(reset,'data-weight-reset','secondary',api.isReadOnly())+'</div><p role="status">'+esc(view.weightStatus)+'</p>'+(pending?table([t('criterion'),t('weight')],R.criteria.map(c=>[esc(tx(c.name)),n(pending.weights[c.id],4)]))+button(t('apply'),'data-weight-apply','primary',api.isReadOnly()):''),t('weightHint'))}
function commentsView(){const s=settings(),disabled=api.isReadOnly()?' disabled':'';return card(t('comments'),'<details class="report-editor"><summary>'+t('reportInfo')+'</summary><form id="reportDetailsForm"><fieldset'+disabled+'><div class="report-filters"><label>'+t('evaluator')+'<input name="evaluatorName" value="'+esc(s.evaluatorName||'')+'" maxlength="120"></label><label>'+t('expert')+'<input name="expertName" value="'+esc(s.expertName||'')+'" maxlength="120"></label><label>'+t('date')+'<input name="date" value="'+esc(s.date||'')+'" maxlength="30"></label></div>'+['evaluator','expert','manager'].map(role=>'<label>'+t(role+'Comment')+'<textarea name="'+role+'Comment" maxlength="5000">'+esc(s[role+'Comment']||'')+'</textarea></label>').join('')+'<button class="primary" type="submit">'+t('save')+'</button></fieldset></form></details><div class="report-comments">'+['evaluator','expert','manager'].map(role=>'<article><h3>'+t(role+'Comment')+'</h3><p class="report-user-text">'+esc(s[role+'Comment']||'—')+'</p></article>').join('')+'</div>')}
function safeImage(src){return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/.test(String(src))?src:''}
function photosView(){const s=settings();let html='<div class="report-photos">'+['front','rear','side','cabin'].map(k=>'<figure>'+(safeImage(s.photos?.[k])?'<img src="'+safeImage(s.photos[k])+'" alt="'+t(k)+'" loading="lazy">':'<div class="report-photo-placeholder" aria-hidden="true">▧</div>')+'<figcaption>'+t(k)+'</figcaption><label class="secondary report-file-button">'+t('choosePhoto')+'<input type="file" accept="image/png,image/jpeg,image/webp" data-report-photo="'+k+'" '+(api.isReadOnly()?'disabled':'')+'></label></figure>').join('')+'</div>';
 const photos=model.entries.filter(e=>safeImage(e.photo));if(photos.length)html+='<details><summary>'+t('records')+' · '+n(photos.length)+'</summary><div class="report-photos">'+photos.map(e=>'<figure><img loading="lazy" src="'+safeImage(e.photo)+'" alt="'+esc(testName(e.test))+'"><figcaption>'+esc(testName(e.test))+' · '+t(e.tab)+' '+period(e)+'</figcaption></figure>').join('')+'</div></details>';return card(t('photos'),html)}
function formatDate(value){if(!value)return '';const date=new Date(value);return Number.isNaN(date.valueOf())?value:date.toLocaleDateString(lang()==='fa'?'fa-IR':lang()==='zh'?'zh-CN':'en-US',{timeZone:'Asia/Tehran'})}
function historyView(){const changes=[...(settings().history||[]),...(api.mission('audit:general').entries||[])].sort((a,b)=>String(b.at).localeCompare(String(a.at)));return card(t('history'),changes.length?table([t('time'),t('action'),t('test'),t('change')],changes.slice(0,100).map(c=>[esc(formatDate(c.at)+' '+new Date(c.at).toLocaleTimeString(lang()==='fa'?'fa-IR':'en-GB',{timeZone:'Asia/Tehran',hour:'2-digit',minute:'2-digit'})),esc(t(c.action)),esc(c.testId||'—'),c.from!==undefined?n(c.from)+' → '+n(c.to):'—'])):empty('historyEmpty'))}
function details(){let rows=model.rows;if(view.detail)rows=rows.filter(r=>r.id===view.detail);return card(t('details'),(view.detail?button(t('allCriteria'),'data-report-detail=""'):'')+rows.map(row=>'<details class="report-criterion" '+(view.detail?'open':'')+'><summary><span>'+esc(tx(row.name))+'</span><b>'+n(row.avg)+' / 10</b><small>'+n(row.answered)+' / '+n(row.total)+'</small></summary>'+[...new Set(row.units.map(u=>u.test.sub))].map(sub=>{const units=row.units.filter(u=>u.test.sub===sub);return '<section class="report-sub"><h3>'+esc(tx(sub))+'</h3>'+table([t('section'),t('test'),t('average'),t('scored'),t('scheduled'),t('trends')],units.map(u=>[t(u.tab),'<span class="'+(u.test.id.startsWith('CUSTOM')||u.test.id.startsWith('custom')?'report-user-text':'')+'">'+esc(testName(u.test))+'</span>',n(u.avg),n(u.answered),n(u.total),button(t('records'),'data-report-trend="'+esc(u.key)+'"','report-text-button',!u.entries.length)]))+'</section>'}).join('')+'</details>').join(''),t('detailsHint'))}
function trendView(){
 const scored=model.units.filter(u=>u.entries.length),choices=scored.filter(u=>!view.search||canonical(testName(u.test)+' '+u.test.sourceId+' '+u.test.cat).includes(canonical(view.search)));
 if(!choices.some(u=>u.key===view.trend)){view.trend=choices[0]?.key||'';view.trendRoute='all'};
 const trend=R.trends(model,view.trend,view.trendRoute),routes=[...new Set(model.units.find(u=>u.key===view.trend)?.entries.map(e=>e.routeId)||[])];
 const controls='<div class="report-filters">'+selector('reportTrendTest',t('test'),choices.map(u=>[u.key,t(u.tab)+' · '+testName(u.test)]),view.trend)+selector('reportTrendRoute',t('route'),[['all',t('allRoutes')],...routes.map(r=>[r,t(r)])],view.trendRoute)+'</div>';
 const search='<label class="report-search">'+t('search')+'<input id="reportTrendSearch" value="'+esc(view.search)+'"></label>';
 if(!scored.length)return card(t('trends'),empty());
 const metrics='<div class="report-metrics">'+metric(t('first'),n(trend.first))+metric(t('last'),n(trend.last))+metric(t('change'),trend.delta===null?'—':(trend.delta>0?'+':'')+n(trend.delta))+metric(t('repeat'),n(trend.entries.length))+'</div>';
 const records=table([t('day'),t('date'),t('route'),t('checkpoint'),t('average'),t('distance'),t('cumulative'),t('note'),t('image')],trend.entries.map(e=>[e.phase?phaseLabel()+' '+n(e.phase):e.day?n(e.day):t('static'),esc(e.date||'—'),t(e.routeId),e.quarter?n(e.quarter*25)+'%':'—',n(e.score),n(e.distance),n(e.cumulative),'<span class="report-user-text">'+esc(e.note||'—')+'</span>',safeImage(e.photo)?'<a href="'+safeImage(e.photo)+'" target="_blank" rel="noopener"><img class="report-thumbnail" src="'+safeImage(e.photo)+'" alt="'+t('image')+'"></a>':'—']));
 return card(t('trends'),search+controls+metrics+lineChart(trend)+records,t('trendHint'));
}
const canonical=s=>String(s||'').toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').trim();
function lineChart(trend){if(!trend.days.length)return empty();if(trend.days.length<2||trend.days[0].day===null)return '<p class="report-caption">'+t('noRepeat')+'</p>';const days=trend.days,max=Math.max(...days.map(d=>d.day)),min=Math.min(...days.map(d=>d.day)),x=d=>65+(d-min)/(max-min||1)*720,y=v=>295-v/10*250;const grid=[0,2,4,6,8,10].map(v=>'<path d="M65 '+y(v)+' H800" stroke="#e0e9e4"/><text x="45" y="'+y(v)+'" text-anchor="middle">'+n(v)+'</text>').join('');return '<div class="report-line-chart"><svg viewBox="0 0 850 355" role="img" aria-label="'+t('trends')+'">'+grid+'<polyline fill="none" stroke="#9c7fb8" stroke-width="3" points="'+days.map(d=>x(d.day)+','+y(d.avg)).join(' ')+'"/>'+days.map(d=>'<circle cx="'+x(d.day)+'" cy="'+y(d.avg)+'" r="5" fill="#60a78f" tabindex="0"><title>'+(d.phase?phaseLabel():t('day'))+' '+n(d.day)+' · '+n(d.avg)+' / 10</title></circle>').join('')+[min,max].map(d=>'<text x="'+x(d)+'" y="330" text-anchor="middle">'+(days.every(p=>p.phase)?phaseLabel():t('day'))+' '+n(d)+'</text>').join('')+'</svg></div>'}
function comparison(){
 const current=window.BAMCO_CASES?.current();let body='<div class="report-actions">'+button(t('backDashboard'),'data-report-tab="overview"')+button(t('refresh'),'data-case-refresh')+button(t('runCompare'),'data-case-compare','primary',!view.selected.length)+'</div><p role="status">'+esc(view.compareStatus)+'</p>';
 if(view.caseList===null)body+='<p>'+t('chooseCases')+'</p>';else{const cases=view.caseList.filter(c=>c.id!==current?.id);body+=cases.length?'<div class="report-case-picker">'+cases.map(c=>'<label><input type="checkbox" data-compare-id="'+esc(c.id)+'" '+(view.selected.includes(c.id)?'checked':'')+'><span class="report-user-text">'+esc(c.title)+'</span></label>').join('')+'</div>':empty('noCases')}
 if(view.comparisons.length){const cases=[{title:title(),snapshot:api.snapshot()},...view.comparisons],metrics=cases.map(c=>R.build(c.snapshot,{mode:view.mode,category:view.category})),legend=caseLegend(cases);
 body+='<div class="report-compare-cards">'+cases.map((c,i)=>'<article style="--case-color:'+Charts.seriesColors[i%Charts.seriesColors.length]+'"><span>'+t(i===0?'current':'compare')+'</span><h3 class="report-user-text">'+esc(c.title)+'</h3><strong>'+n(metrics[i].final)+' / 100</strong><p>'+t('completion')+': '+n(metrics[i].completion*100,2)+'%</p><p><bdi dir="ltr">'+n(metrics[i].answered)+' / '+n(metrics[i].total)+'</bdi></p>'+(i?'<small>'+t('diff')+': '+(metrics[i].final!==null&&metrics[0].final!==null?n(metrics[i].final-metrics[0].final):'—')+'</small>':'')+'</article>').join('')+'</div>';
 if(view.detail){const criterion=R.criteria.find(c=>c.id===view.detail),units=new Map();metrics.forEach(m=>m.units.filter(u=>u.categoryId===view.detail&&u.avg!==null).forEach(u=>units.set(u.key,u)));const items=[...units].map(([key,u])=>({id:key,name:t(u.tab)+' · '+testName(u.test)})),series=metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.units.map(u=>[u.key,u.avg]))}));body+=card(tx(criterion?.name||''),'<div class="report-actions">'+button(t('backCompare'),'data-compare-back')+'</div>'+legend+chartFrame(Charts.grouped(items,series,{...chartOptions(t('testComparison')),detail:true}),'comparison-test-columns')+table([t('test'),...cases.map(c=>c.title)],[...units].map(([key,u])=>[esc(t(u.tab)+' · '+testName(u.test)),...metrics.map((m,i)=>{const avg=m.units.find(v=>v.key===key)?.avg,base=metrics[0].units.find(v=>v.key===key)?.avg;return '<b>'+n(avg)+'</b>'+(i&&avg!==null&&avg!==undefined&&base!==null&&base!==undefined?'<small class="reference-delta" dir="ltr">Δ '+n(avg-base)+'</small>':'')})])),t('testComparisonHint'));}
 else{const items=R.criteria.map(c=>({id:c.id,name:tx(c.name)})),series=metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.rows.map(r=>[r.id,r.avg]))}));body+=card(t('criterionComparison'),legend+chartFrame(Charts.grouped(items,series,chartOptions(t('criterionComparison'))),'comparison-criterion-columns'),t('drillHint'));
 const toggles='<div class="report-actions">'+['separate','overlap'].map(mode=>button(t(mode),'data-radar-mode="'+mode+'" aria-pressed="'+(view.radarMode===mode)+'"',view.radarMode===mode?'primary':'secondary')).join('')+'</div>';
 const radarBody=view.radarMode==='overlap'?legend+chartFrame(Charts.radar(R.criteria,metrics.map((m,i)=>({title:cases[i].title,rows:m.rows})),{...chartOptions(t('overlap')),compare:true}),'comparison-radar-overlay'):'<div class="reference-radar-grid">'+cases.map((c,i)=>'<article><h3 class="report-user-text">'+esc(c.title)+'</h3>'+radar(metrics[i].rows,true,c.title,Charts.seriesColors[i%Charts.seriesColors.length])+'</article>').join('')+'</div>';
 body+=card(t('comparisonRadar'),toggles+radarBody,t('drillHint'));
 body+=table([t('criterion'),...cases.map(c=>c.title)],R.criteria.filter(c=>metrics.some(m=>m.rows.some(r=>r.id===c.id))).map(c=>[button(tx(c.name),'data-compare-detail="'+c.id+'"','report-text-button'),...metrics.map(m=>n(m.rows.find(r=>r.id===c.id)?.avg)+' / 10')]));
 const common=metrics[0].units.filter(u=>u.avg!==null&&metrics.every(m=>m.units.some(v=>v.key===u.key&&v.avg!==null))).map(u=>u.key);body+=card(t('common'),'<p>'+n(common.length)+' '+t('test')+'</p>'+table(cases.map(c=>c.title),[metrics.map(m=>n(R.mean(m.units.filter(u=>common.includes(u.key)).map(u=>u.avg)))+' / 10')]),t('commonHint'));}
 }
 return card(t('compare'),body,t('compareMethod'));
}
function caseLegend(cases){return '<div class="reference-chart-legend">'+cases.map((c,i)=>'<span><i style="background:'+Charts.seriesColors[i%Charts.seriesColors.length]+'"></i><b class="report-user-text">'+esc(c.title)+'</b></span>').join('')+'</div>'}

function analysisPayload(){
 const grouped=new Map();
 // Keep every scored occurrence: days, routes and quarter checkpoints are evidence.
 for(const e of model.entries){const cid=R.categoryId(e.test),sid=window.BAMCO_WORKBOOK.tests[e.sourceId]?.subId||'custom';if(!grouped.has(cid))grouped.set(cid,{id:cid,title:e.test.cat,subgroups:new Map()});const main=grouped.get(cid);if(!main.subgroups.has(sid))main.subgroups.set(sid,{id:sid,title:e.test.sub,items:[]});main.subgroups.get(sid).items.push({id:e.recordKey,testId:e.sourceId,section:e.tab,day:e.day,phase:e.phase,route:e.routeId,checkpoint:e.quarter?e.quarter*25:null,band:Contract.band(e.score),title:e.test.name,instructions:[t(e.tab),period(e),t(e.routeId),e.quarter?e.quarter*25+'%':'',e.test.profile||''].filter(Boolean).join(' · ').slice(0,900),score:e.score,evaluatorNote:e.note.slice(0,1800)});}
 return {version:4,source:'BAMCO_FUNCTIONAL_RECORDED',language:lang(),promptId:Contract.promptId,vehicle:{brand:'',model:title(),odometer:''},evaluatorFinalComment:settings().evaluatorComment||'',criteria:[...grouped.values()].map(c=>({...c,subgroups:[...c.subgroups.values()]}))};
}
function fingerprint(){return JSON.stringify(model.entries.map(e=>[e.recordKey,e.score,e.note]))+'|'+view.mode+'|'+view.category+'|'+(settings().evaluatorComment||'')+'|'+lang()}
function technical(){const saved=view.transientTechnical||settings().technicalReview,report=saved?.report;
 const status=service?.configured?t('apiReady')+' · '+service.model:service?.configured===false?t('apiMissing'):service?t('apiUnavailable'):t('apiChecking');
 let body='<div class="reference-ai-intro"><div class="reference-ai-icon" aria-hidden="true"><svg viewBox="0 0 90 90"><path d="M24 29h42a9 9 0 0 1 9 9v28a9 9 0 0 1-9 9H24a9 9 0 0 1-9-9V38a9 9 0 0 1 9-9Z" fill="#e3f1ee" stroke="#438c80" stroke-width="3"/><path d="M45 29V17M8 45v15m74-15v15" stroke="#438c80" stroke-width="4" stroke-linecap="round"/><circle cx="45" cy="13" r="5" fill="#b6a3d6"/><circle cx="32" cy="47" r="5" fill="#547f98"/><circle cx="58" cy="47" r="5" fill="#547f98"/><path d="M31 62q14 11 28 0" fill="none" stroke="#438c80" stroke-width="3"/></svg></div><div><h3>'+t('apiTitle')+'</h3><p>'+t('apiHint')+'</p><span class="reference-api-status '+(service?.configured?'ready':'')+'">'+esc(status)+'</span></div></div>';
 body+='<div class="report-actions">'+button(t('technicalStart'),'data-ai-run','primary',aiRunning||!model.entries.length||servicePending||service?.configured===false)+button(t('copyPrompt'),'data-ai-copy','secondary',!model.entries.length)+'<a class="secondary" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">'+t('chatgpt')+'</a>'+button(t('downloadData'),'data-ai-data','secondary',!model.entries.length)+'</div><details class="reference-fixed-prompt"><summary>'+({fa:'پرامپت فعال',en:'Active prompt',zh:'当前提示词'}[lang()])+'</summary><p class="report-user-text" lang="'+lang()+'" dir="'+(lang()==='fa'?'rtl':'ltr')+'">'+esc(activePromptRow?window.BAMCO_BANKS.promptText(activePromptRow,lang()):promptBankMessage())+'</p><small>'+esc(activePromptRow?.definition.title||'')+'</small></details><p class="report-caption">'+t('analysisStored')+'</p><p class="reference-ai-status" role="status">'+esc(view.aiStatus)+'</p>';
 if(report?.suggestions?.length){if(saved.fingerprint!==fingerprint())body+='<p class="report-notice">'+t('analysisStale')+'</p>';body+='<p class="report-caption">'+t('lastAnalysis')+': '+esc(formatDate(saved.at))+' · '+esc(saved.model||service?.model||'')+'</p><div class="report-user-text" lang="'+esc(saved.language||'fa')+'" dir="'+((saved.language||'fa')==='fa'?'rtl':'ltr')+'">'+table([t('opportunity'),t('reasoning'),t('causes'),t('diagnostic'),t('correction')],report.suggestions.map(s=>[esc(s.improvementOpportunity),esc(s.linkedResultsReasoning),esc(s.probableCauses.join(' / ')),esc(s.diagnosticTest),esc(s.correctiveActionIfConfirmed)]))+'</div>'+button(t('exportAI'),'data-ai-export');}
 return card(t('technical'),body,t('technicalHint'),'reference-technical');
}
function promptBankMessage(){return ({fa:'پرامپت فعال در دسترس نیست؛ بانک پرامپت‌ها را بررسی و یک پرامپت را فعال کنید.',en:'Active prompt unavailable. Open the prompt bank and activate a prompt.',zh:'无法获取启用的提示词，请在提示词库中启用一个。'}[lang()])}
async function refreshActivePrompt(){try{activePromptRow=await window.BAMCO_BANKS.activePrompt();promptError=false;return activePromptRow}catch(error){activePromptRow=null;promptError=true;throw error}}
async function checkService(){servicePending=true;try{const response=await fetch('https://cwpfzvcwuiawjtvsnpkq.supabase.co/functions/v1/vehicle-technical-review');const data=await response.json();service=response.ok&&data.ok?data:{configured:null};}catch{service={configured:null};}try{await refreshActivePrompt()}catch{}finally{servicePending=false;if($('assessmentDashboard'))render()}}

async function listCases(){const token=++sequence;view.compareStatus=t('loading');render();try{const rows=await window.BAMCO_CASES.listActive();if(token!==sequence)return;view.caseList=rows;view.selected=view.selected.filter(id=>rows.some(r=>r.id===id));view.compareStatus='';}catch{if(token===sequence)view.compareStatus=t('connectionError')}if(token===sequence)render()}
async function compareCases(){const ids=[...view.selected],token=++sequence;if(!ids.length)return;view.compareStatus=t('loading');view.comparisons=[];render();try{const rows=await Promise.all(ids.map(id=>window.BAMCO_CASES.read(id)));if(token!==sequence)return;view.comparisons=rows.filter(r=>r.status==='active');view.compareStatus='';}catch{if(token===sequence)view.compareStatus=t('connectionError')}if(token===sequence)render()}
async function excelLibrary(){if(window.ExcelJS)return window.ExcelJS;await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';s.onload=resolve;s.onerror=reject;document.head.append(s)});return window.ExcelJS}
async function readWeights(file){if(!file||api.isReadOnly())return;const session=api.editSession(),key=caseKey;view.pendingWeights=null;try{if(file.size>5*1024*1024)throw Error('size');const Excel=await excelLibrary(),book=new Excel.Workbook();await book.xlsx.load(await file.arrayBuffer());const sheet=book.worksheets.find(s=>s.name==='Weights')||book.worksheets.find(s=>s.actualRowCount>=15)||book.worksheets[0],rows=[],cell=v=>v&&typeof v==='object'?(v.result??v.text??v.richText?.map(x=>x.text).join('')??''):v;sheet.eachRow(row=>rows.push(row.values.slice(1).map(cell)));const aliases=Object.fromEntries(R.criteria.map(c=>[c.id,[window.BAMCO_TRANSLATIONS.en[c.name],window.BAMCO_TRANSLATIONS.zh[c.name]].filter(Boolean)])),check=R.parseWeightRows(rows,aliases);if(session!==api.editSession()||key!==caseKey)return;if(!check.valid){view.weightStatus=t('weightInvalid');}else{view.pendingWeights={weights:check.weights,name:file.name};view.weightStatus=t('fileReady')}}catch{if(session===api.editSession()&&key===caseKey)view.weightStatus=t('fileError')}if(key===caseKey)render()}
function download(sheets,name){api.exportFile(api.buildExcelReport(sheets),name,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
function weightTemplate(){download([{name:'Weights',rows:[['ID',t('criterion'),'Weight'],...R.criteria.map(c=>[c.id,tx(c.name),1])],widths:[16,60,20]}],'BAMCO-weights-template.xlsx')}
function reportSheets(){const m=model;let sheets=[{name:'Dashboard',rows:[[t('criterion'),t('average'),t('weight'),t('contribution'),t('scored'),t('scheduled')],...m.rows.map(r=>[tx(r.name),r.avg??'',r.weight,r.contribution??'',r.answered,r.total]),[t('final'),m.final??'']],widths:[50,18,18,20,20,20],percentCols:[2]},{name:'Test records',rows:[[t('section'),t('criterion'),t('sub'),t('test'),t('day'),t('route'),t('checkpoint'),t('average'),t('distance'),t('cumulative'),t('note')],...m.entries.map(e=>[t(e.tab),tx(e.test.cat),tx(e.test.sub),testName(e.test),e.day??'',t(e.routeId),e.quarter?e.quarter*25+'%':'',e.score,e.distance??'',e.cumulative??'',e.note])],widths:[25,35,45,70,12,25,16,14,18,22,70]},{name:'Comments',rows:[[t('action'),t('note')],...['evaluator','expert','manager'].map(k=>[t(k+'Comment'),settings()[k+'Comment']||''])],widths:[30,100]}];
 const ctx=api.reportContext();for(const [tab,plan] of [['drive',ctx.drivePlan],['durability',ctx.durabilityPlan]]){const actual=ctx.snapshot.mileage[tab]||{},groups=new Map();for(const p of plan){const id=R.routeKind(p);if(!groups.has(id))groups.set(id,{target:0,actual:0,days:0});const g=groups.get(id);g.target+=p.km;g.actual+=Number.isFinite(R.num(actual[p.day]))?R.num(actual[p.day]):0;g.days++}sheets.push({name:tab==='drive'?'Drive routes':'Durability routes',rows:[[t('route'),t('day'),t('scheduled')+' '+t('km'),t('scored')+' '+t('km')],...[...groups].map(([id,g])=>[t(id),g.days,g.target,g.actual])],widths:[35,18,25,25]})}
 if(view.comparisons.length){const cases=[{title:title(),snapshot:api.snapshot()},...view.comparisons],metrics=cases.map(c=>R.build(c.snapshot,{mode:view.mode,category:view.category}));sheets.push({name:'Comparison',rows:[[t('criterion'),...cases.map(c=>c.title)],...R.criteria.map(c=>[tx(c.name),...metrics.map(m=>m.rows.find(r=>r.id===c.id)?.avg??'')])],widths:[40,...cases.map(()=>28)]})}

 sheets.push({name:'Point groups',rows:[[t('pointSummary'),t('section'),t('criterion'),t('test'),t('day'),t('route'),t('checkpoint'),t('average'),t('note')],...Object.entries(m.pointBands).flatMap(([band,entries])=>entries.map(e=>[t(band+'Band'),t(e.tab),tx(e.test.cat),testName(e.test),e.day??'',t(e.routeId),e.quarter?e.quarter*25+'%':'',e.score,e.note]))],widths:[35,25,35,70,12,25,18,16,70]});
 const changes=[...(settings().history||[]),...(api.mission('audit:general').entries||[])];sheets.push({name:'Change log',rows:[[t('time'),t('action'),t('test'),t('from'),t('to')],...changes.map(c=>[c.at,t(c.action),c.testId||'',c.from??'',c.to??''])],widths:[30,30,28,18,18]});
 if(view.trend){const trend=R.trends(m,view.trend,view.trendRoute);sheets.push({name:'Daily trend',rows:[[t('test'),t('day'),t('average')],...trend.days.map(d=>[testName(m.units.find(u=>u.key===view.trend).test),d.day??t('static'),d.avg])],widths:[75,18,20]})}
 if(view.comparisons.length){const cases=[{title:title(),snapshot:api.snapshot()},...view.comparisons],metrics=cases.map(c=>R.build(c.snapshot,{mode:view.mode,category:view.category})),units=new Map();metrics.forEach(m=>m.units.forEach(u=>units.set(u.key,u)));sheets.push({name:'Test comparison',rows:[[t('section'),t('criterion'),t('test'),...cases.map(c=>c.title)],...[...units].map(([key,u])=>[t(u.tab),tx(u.test.cat),testName(u.test),...metrics.map(m=>m.units.find(v=>v.key===key)?.avg??'')])],widths:[25,40,70,...cases.map(()=>28)]})}
 return sheets;}
function exportCharts(){const charts=[{name:t('performance'),svg:Charts.columns(model.rows,chartOptions(t('performance')))},{name:t('distribution'),svg:Charts.quality(model.histogram,gradeLabels(),chartOptions(t('distribution')))},{name:t('radar'),svg:Charts.radar(R.criteria,[{title:title(),rows:model.rows}],chartOptions(t('radar')))}];if(view.comparisons.length){const cases=[{title:title(),snapshot:api.snapshot()},...view.comparisons],metrics=cases.map(c=>R.build(c.snapshot,{mode:view.mode,category:view.category}));charts.push({name:t('overlap'),svg:Charts.radar(R.criteria,metrics.map((m,i)=>({title:cases[i].title,rows:m.rows})),{...chartOptions(t('overlap')),compare:true})});charts.push({name:t('criterionComparison'),svg:Charts.grouped(R.criteria.map(c=>({id:c.id,name:tx(c.name)})),metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.rows.map(r=>[r.id,r.avg]))})),chartOptions(t('criterionComparison')))});
 cases.forEach((c,i)=>charts.push({name:t('radar')+' · '+c.title,svg:Charts.radar(R.criteria,[{title:c.title,rows:metrics[i].rows,color:Charts.seriesColors[i%Charts.seriesColors.length]}],{...chartOptions(t('radar')),compare:true})}));
 if(view.detail){const units=new Map();metrics.forEach(m=>m.units.filter(u=>u.categoryId===view.detail&&u.avg!==null).forEach(u=>units.set(u.key,u)));charts.push({name:t('testComparison'),svg:Charts.grouped([...units].map(([key,u])=>({id:key,name:t(u.tab)+' · '+testName(u.test)})),metrics.map((m,i)=>({title:cases[i].title,values:Object.fromEntries(m.units.map(u=>[u.key,u.avg]))})),{...chartOptions(t('testComparison')),detail:true})})}
 }if(view.trend){const html=lineChart(R.trends(model,view.trend,view.trendRoute)),svg=html.match(/<svg[\s\S]*<\/svg>/)?.[0];if(svg)charts.push({name:t('trends'),svg:svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ')})}return charts;}
async function exportDashboard(){const key=caseKey,sheets=reportSheets(),charts=exportCharts();view.exportStatus=t('exporting');render();try{const Excel=await excelLibrary(),blob=await window.BAMCO_REPORT_EXPORT.build(Excel,sheets,charts,{rtl:lang()==='fa',font:getComputedStyle($('assessmentDashboard')).fontFamily});api.exportFile(blob,'BAMCO-dashboard.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');if(key===caseKey)view.exportStatus=t('exported')}catch(error){console.error('Dashboard export failed',error?.message||'Chart export error');if(key===caseKey)view.exportStatus=t('exportFailed')}if(key===caseKey)render()}
function exportAnalysis(){const report=(view.transientTechnical||settings().technicalReview)?.report;if(!report)return;download([{name:'Technical review',rows:[[t('opportunity'),t('reasoning'),t('causes'),t('diagnostic'),t('correction')],...report.suggestions.map(s=>[s.improvementOpportunity,s.linkedResultsReasoning,s.probableCauses.join(' / '),s.diagnosticTest,s.correctiveActionIfConfirmed])],widths:[40,70,50,70,70]}],'BAMCO-technical-review.xlsx')}
async function runAI(){if(aiRunning||!model.entries.length)return;const payload=analysisPayload(),body=JSON.stringify(payload);if(new TextEncoder().encode(body).length>215000){view.aiStatus=t('analysisLarge');render();return}const session=api.editSession(),modeAtStart=api.reportMode?.(),key=caseKey,stamp=fingerprint(),analysisLanguage=lang(),pointGroups=Object.fromEntries(Object.entries(model.pointBands).map(([key,entries])=>[key,entries.map(e=>({recordKey:e.recordKey,section:e.tab,day:e.day,phase:e.phase,route:e.routeId,checkpoint:e.quarter?e.quarter*25:null,score:e.score}))]));aiRunning=true;view.aiStatus=t('analyzing');render();try{const active=await refreshActivePrompt();payload.bankPromptId=active.id;const response=await fetch('https://cwpfzvcwuiawjtvsnpkq.supabase.co/functions/v1/vehicle-technical-review',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await window.BAMCO_PORTAL.token()},body:JSON.stringify(payload),signal:AbortSignal.timeout(100000)}),data=await response.json();if(!response.ok||!data.ok||!validReport(data.report))throw Error(data.openaiCode||data.error||'review');if(session!==api.editSession()||key!==caseKey||modeAtStart!==api.reportMode?.())return;const review={report:data.report,fingerprint:stamp,at:new Date().toISOString(),language:data.language||analysisLanguage,promptId:data.promptId||Contract.promptId,promptRevision:data.promptRevision,promptTitle:data.promptTitle,model:data.model,pointGroups};if(api.isReadOnly())view.transientTechnical=review;else saveSettings({technicalReview:review},'reportChange');view.aiStatus='';}catch(error){if(key===caseKey)view.aiStatus=(promptError||['prompt_changed','no_active_prompt','prompt_bank_unavailable'].includes(error.message))?promptBankMessage():t(error.message==='insufficient_quota'?'apiQuota':error.message==='openai_key_missing'?'apiMissing':(error.message==='openai_timeout'||error.name==='TimeoutError')?'apiTimeout':'analysisFailed')}finally{aiRunning=false;if(key===caseKey)render()}}
function validReport(report){return report?.suggestions?.length===5&&report.suggestions.every(s=>['improvementOpportunity','linkedResultsReasoning','diagnosticTest','correctiveActionIfConfirmed'].every(k=>typeof s[k]==='string')&&Array.isArray(s.probableCauses)&&s.probableCauses.every(x=>typeof x==='string'))}
async function copyPrompt(){try{const active=await refreshActivePrompt(),instruction=window.BAMCO_BANKS.promptText(active,lang());await navigator.clipboard.writeText(instruction+'\n\n'+JSON.stringify(analysisPayload(),null,2));view.aiStatus=t('copied')}catch{view.aiStatus=promptError?promptBankMessage():t('copyError')}render()}
function photo(file,slot){
 if(api.isReadOnly()||!file||!/^image\/(png|jpeg|webp)$/.test(file.type))return;
 const session=api.editSession();
 const task=new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=()=>reject(Error('Image read failed'));
  reader.onload=()=>{
   const image=new Image();image.onerror=()=>reject(Error('Image decode failed'));
   image.onload=()=>{
    try{
     if(session===api.editSession()){
      const scale=Math.min(1,1000/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
      canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      saveSettings({photos:{...settings().photos,[slot]:canvas.toDataURL('image/jpeg',.6)}});
      render();
     }
     resolve();
    }catch(error){reject(error)}
   };
   image.src=reader.result;
  };
  reader.readAsDataURL(file);
 });
 api.trackPicture(task).catch(()=>{if(session===api.editSession()){view.exportStatus=t('fileError');render()}});
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-compare-back')){view.detail='';render();}
 if(b.dataset.radarMode){view.radarMode=b.dataset.radarMode;render();}
 if(b.dataset.reportTab){view.tab=b.dataset.reportTab;view.detail='';render();if(view.tab==='compare'&&view.caseList===null)listCases();}
 if(b.hasAttribute('data-report-detail')){view.detail=b.dataset.reportDetail;view.tab='details';render();}
 if(b.dataset.reportTrend){view.trend=b.dataset.reportTrend;view.trendRoute='all';view.tab='trends';render();}
 if(b.dataset.compareDetail){view.detail=b.dataset.compareDetail;render();}
 if(b.hasAttribute('data-case-refresh'))listCases();if(b.hasAttribute('data-case-compare'))compareCases();
 if(b.hasAttribute('data-weight-template'))weightTemplate();
 if(b.hasAttribute('data-weight-apply')&&view.pendingWeights){saveSettings({weights:view.pendingWeights.weights,weightSource:view.pendingWeights.name},'weightsChange');view.pendingWeights=null;view.weightStatus='';render();}
 if(b.hasAttribute('data-weight-reset')){saveSettings({weights:null,weightSource:''},'weightsChange');view.pendingWeights=null;view.weightStatus='';render();}
 if(b.hasAttribute('data-dashboard-export')){if(!model)render();exportDashboard();}
 if(b.hasAttribute('data-dashboard-print')){view.tab='overview';render();window.print();}
 if(b.hasAttribute('data-ai-run'))runAI();if(b.hasAttribute('data-ai-copy'))copyPrompt();if(b.hasAttribute('data-ai-export'))exportAnalysis();
 if(b.hasAttribute('data-ai-data'))api.exportFile(JSON.stringify(analysisPayload(),null,2),'BAMCO-review-data.json','application/json');
});
document.addEventListener('change',e=>{const el=e.target;
 if(el.id==='reportMode'){view.mode=el.value;view.detail='';render()}
 if(el.id==='reportCategory'){view.category=el.value;view.detail='';render()}
 if(el.id==='reportTrendTest'){view.trend=el.value;view.trendRoute='all';render()}
 if(el.id==='reportTrendRoute'){view.trendRoute=el.value;render()}
 if(el.id==='reportTrendSearch'){view.search=el.value;render()}
 if(el.dataset.compareId){sequence++;view.selected=el.checked?[...view.selected,el.dataset.compareId]:view.selected.filter(x=>x!==el.dataset.compareId);view.comparisons=[];render()}
 if(el.id==='reportWeightFile')readWeights(el.files?.[0]);if(el.dataset.reportPhoto)photo(el.files?.[0],el.dataset.reportPhoto);
});
document.addEventListener('click',e=>{const target=e.target.closest('svg [data-report-detail],svg [data-compare-detail]');if(!target)return;e.preventDefault();view.detail=target.dataset.compareDetail||target.dataset.reportDetail;view.tab=target.hasAttribute('data-compare-detail')?'compare':'details';render()});
document.addEventListener('keydown',e=>{if(!['Enter',' '].includes(e.key))return;const target=e.target.closest('svg [role=button]');if(target){e.preventDefault();target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
function stageDetails(form){
 const values=Object.fromEntries(new FormData(form));
 const previous=settings();
 if(Object.entries(values).some(([key,value])=>value!==(previous[key]||''))){
  view.detailsEdited=true;
  api.setMission('results:general',{...previous,...values});
 }
}
async function saveReport(){
 const session=api.editSession(),button=document.querySelector('[data-report-save]'),status=document.querySelector('[data-report-save-status]');
 if(!session||!button||button.disabled||api.isReadOnly())return;
 const form=$('reportDetailsForm');
 if(form)stageDetails(form);
 button.disabled=true;
 try{
  if(api.hasPendingImages()){
   const content=$('assessmentDashboard');
   content.inert=true;
   try{await api.waitForImages()}finally{content.inert=false}
   if(session!==api.editSession())return;
  }
  if(view.detailsEdited){saveSettings({});view.detailsEdited=false}
  const version=session.version;
  const ok=await api.saveDraft();
  if(status?.isConnected&&api.editSession()===session&&session.version===version)status.textContent=saveMessage(ok);
 }catch{if(status?.isConnected)status.textContent=saveMessage(false)}
 finally{button.disabled=false}
}
function saveMessage(ok){
 const index={fa:0,en:1,zh:2}[lang()];
 return (ok?['داشبورد ذخیره شد.','Dashboard saved.','仪表板已保存。']:['ذخیره تأیید نشد. دوباره تلاش کنید.','Save failed. Try again.','保存失败，请重试。'])[index];
}
document.addEventListener('bamco:draft-change',()=>{
 const status=document.querySelector('[data-report-save-status]');
 if(status?.textContent)status.textContent='';
});
document.addEventListener('input',event=>{if(event.target.form?.id==='reportDetailsForm'&&!api.isReadOnly())stageDetails(event.target.form)});
document.addEventListener('click',event=>{if(event.target.closest('[data-report-save]'))saveReport()});
document.addEventListener('submit',event=>{if(event.target.id==='reportDetailsForm'){event.preventDefault();saveReport()}});
document.addEventListener('bamco:assessment-close',()=>{caseKey='';reset()});
new MutationObserver(()=>{if(lang()!==lastLanguage){lastLanguage=lang();render()}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.BAMCO_DASHBOARD={render,exportCharts,pointBands:()=>model.pointBands,model:()=>model,reportSheets,analysisPayload,validReport};
})();
