(() => {
'use strict';
// Liang, Brunelli & Rezaei (2020), Omega 96, 102175, equations (6)–(7).
// The normalized input ratio assumes comparisons in [1, aBW]. Violations
// of that assumption are reported separately, never clipped or called zero.
function analyze(form,n){
  if(!window.BAMCO_BAYES_RESULTS.complete(form,n))return {complete:false,ratio:null,local:[],bounds:[],order:[]};
  const {bo,ow,best,worst}=form,bw=bo[worst];
  const bounds=bo.flatMap((v,j)=>v>bw||ow[j]>bw?[j]:[]);
  const local=bo.map((v,j)=>bounds.length?null:bw===1?0:Math.abs(v*ow[j]-bw)/(bw*(bw-1)));
  const order=[];
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    // Both vectors must imply the same ranking, including ties.
    if(Math.sign(bo[i]-bo[j])!==-Math.sign(ow[i]-ow[j]))order.push([i,j]);
  }
  return {complete:true,bw,best,worst,bo,ow,bounds,order,local,ratio:bounds.length?null:Math.max(...local)};
}
// Product ranking policy, separate from the published CR formula: compare the
// same complete sections, with equal section weights and normalized error rates.
// Invalid CRs stay unavailable; omitting them must not improve an expert's mean.
function rankExperts(experts,indices){
  const mean=values=>values.reduce((sum,value)=>sum+value,0)/values.length;
  const metric=value=>value===null?Infinity:Number(value.toFixed(12));
  const rows=experts.filter(expert=>!expert.is_example).map(expert=>{
    const sections=indices.map(g=>expert.sections[g]);
    const completed=sections.filter(s=>s?.complete).length,eligible=indices.length>0&&completed===indices.length;
    const boundRate=eligible?mean(sections.map(s=>s.bounds.length/s.bo.length)):null;
    const orderRate=eligible?mean(sections.map(s=>s.order.length/Math.max(1,s.bo.length*(s.bo.length-1)/2))):null;
    const ratio=eligible&&sections.every(s=>Number.isFinite(s.ratio))?mean(sections.map(s=>s.ratio)):null;
    return {...expert,completed,total:indices.length,eligible,boundRate,orderRate,ratio,rank:null,
      key:eligible?[boundRate,orderRate,ratio].map(metric):null};
  });
  const compare=(a,b)=>{for(let i=0;i<3;i++){if(a.key[i]<b.key[i])return -1;if(a.key[i]>b.key[i])return 1}return 0};
  const ranked=rows.filter(row=>row.eligible).sort(compare);
  ranked.forEach((row,i)=>{row.rank=i&&compare(row,ranked[i-1])===0?ranked[i-1].rank:i+1});
  return [...ranked,...rows.filter(row=>!row.eligible).sort((a,b)=>b.completed-a.completed)];
}
function mountRanking(host,{experts,groups,t,num,el,button,table,onReview}){
  const section=el('section',null,'surface bw-card bw-ranking');
  section.append(el('h2',t('مدال‌های سازگاری خبرگان','Expert consistency medals','专家一致性奖牌')),
    el('p',t('ببینید چه کسی در شاخص‌های اصلی، هر گروه زیرشاخص و مجموع پرسش‌نامه سازگارتر پاسخ داده است.','See whose comparisons are more consistent for main criteria, each subcriterion group and the whole questionnaire.','比较主指标、各子指标组和整份问卷中谁的判断更一致。')),
    el('p',t('اولویت رتبه: خطای حدود کمتر، سپس تناقض ترتیب کمتر، سپس CRᴵ کمتر. هر ملاک فقط تساوی مرحله قبل را می‌شکند.','Ranking priority: fewer bound errors, then fewer rank conflicts, then lower CRᴵ. Each measure only breaks ties in the previous ones.','排名优先级：界限错误更少，其次排序冲突更少，最后 CRᴵ 更低。各指标仅用于打破前面指标的平局。'),'bw-ranking-priority'));
  const all=groups.map((_,g)=>g),sub=all.slice(1);
  const scopes=[{id:'all',label:t('مقایسه کلی','Overall','总体'),indices:all},{id:'main',label:t('شاخص‌های اصلی','Main criteria','主指标'),indices:[0]},{id:'sub',label:t('زیرشاخص‌ها','Subcriteria','子指标'),indices:sub}];
  let active='all';
  const tabs=el('div',null,'bw-ranking-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label',t('دامنه رتبه‌بندی','Ranking scope','排名范围'));
  const groupField=el('label',t('گروه زیرشاخص','Subcriterion group','子指标组'),'bw-ranking-group');
  const groupSelect=el('select');groupSelect.dataset.rankGroup='';groupSelect.setAttribute('aria-label',t('گروه زیرشاخص برای رتبه‌بندی','Subcriterion group to rank','选择排名子指标组'));
  const every=el('option',t('مجموع همه زیرشاخص‌ها','All subcriterion groups','所有子指标组'));every.value='all';groupSelect.append(every);
  sub.forEach(g=>{const option=el('option',groups[g].title);option.value=String(g);groupSelect.append(option)});groupField.append(groupSelect);
  const output=el('div',null,'bw-ranking-output'),heading=el('h3'),status=el('p',null,'bw-ranking-status'),podium=el('div',null,'bw-medal-grid'),results=el('div');
  status.setAttribute('role','status');output.append(heading,status,podium,results);
  const names=winners=>winners.map(row=>row.name||t('بدون نام','Unnamed','未命名')).join(t('، ','; ','、'));
  const medalLabels=[t('طلا','Gold','金牌'),t('نقره','Silver','银牌'),t('برنز','Bronze','铜牌')],medalIcons=['🥇','🥈','🥉'];
  const rate=value=>value===null?'—':num(value*100)+t('٪','%','%');
  const count=(a,b)=>t(num(a)+' از '+num(b),num(a)+' of '+num(b),num(a)+' / '+num(b));
  const rankLabel=row=>row.rank===null?t('بدون رتبه','Unranked','未排名'):(row.rank<=3?medalIcons[row.rank-1]+' ':'')+num(row.rank);
  function draw(){
    const scope=scopes.find(s=>s.id===active),specific=active==='sub'&&groupSelect.value!=='all';
    const indices=specific?[Number(groupSelect.value)]:scope.indices,rows=rankExperts(experts,indices),ranked=rows.filter(row=>row.eligible);
    groupField.hidden=active!=='sub';tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.rankScope===active)));
    heading.textContent=specific?groups[Number(groupSelect.value)].title:scope.label;
    status.textContent=t('واجد شرایط: ','Eligible: ','符合条件：')+count(ranked.length,rows.length)+' · '+t('بخش‌های لازم: ','Required sections: ','所需部分：')+num(indices.length);
    podium.replaceChildren();results.replaceChildren();
    for(let rank=1;rank<=3;rank++){
      const winners=ranked.filter(row=>row.rank===rank),card=el('article',null,'bw-medal-card');card.dataset.medal=['gold','silver','bronze'][rank-1];
      const icon=el('span',medalIcons[rank-1],'bw-medal-icon');icon.setAttribute('aria-hidden','true');
      card.append(icon,el('h4',medalLabels[rank-1]),el('p',winners.length?names(winners):t('رتبه‌ای در این جایگاه نیست','No rank in this position','此名次暂无人选'),'bw-medal-name'));
      if(winners.length>1)card.append(el('span',t('مدال مشترک','Shared medal','并列奖牌'),'bw-medal-shared'));
      if(winners.length){const winner=winners[0];card.append(el('small',t('خطای حدود: ','Bound errors: ','界限错误：')+rate(winner.boundRate)+' · '+t('تناقض ترتیب: ','Rank conflicts: ','排序冲突：')+rate(winner.orderRate)),el('small',(indices.length===1?'CRᴵ: ':t('میانگین CRᴵ: ','Mean CRᴵ: ','平均 CRᴵ：'))+(winner.ratio===null?'—':num(winner.ratio))));if(winner.boundRate>0||winner.orderRate>0||winner.ratio>0)card.append(el('small',t('رتبه نسبی؛ پاسخ‌ها هنوز اختلاف دارند','Relative rank; discrepancies remain','相对排名；仍有不一致之处'),'bw-medal-caveat'))}
      podium.append(card);
    }
    if(!ranked.length)results.append(el('p',t('هنوز هیچ خبره‌ای تمام بخش‌های لازم برای این رتبه‌بندی را تکمیل نکرده است.','No expert has completed all sections required for this ranking yet.','尚无专家完成此排名所需的全部部分。'),'bw-status'));
    const label=indices.length===1?'CRᴵ':t('میانگین CRᴵ','Mean CRᴵ','平均 CRᴵ');
    results.append(table([t('رتبه','Rank','名次'),t('خبره','Expert','专家'),t('تکمیل بخش‌ها','Sections completed','完成部分'),t('نرخ خطای حدود','Bound error rate','界限错误率'),t('نرخ تناقض ترتیب','Rank conflict rate','排序冲突率'),label,t('جزئیات','Details','详情')],rows.map(row=>[
      rankLabel(row),row.name||t('بدون نام','Unnamed','未命名'),count(row.completed,row.total),rate(row.boundRate),rate(row.orderRate),row.ratio===null?'—':num(row.ratio),button(t('بررسی پاسخ‌ها','Review responses','查看答卷'),()=>onReview(row.id,indices.length===1?indices[0]:undefined))
    ])));
  }
  scopes.forEach(scope=>{const b=button(scope.label,()=>{active=scope.id;draw()});b.dataset.rankScope=scope.id;tabs.append(b)});groupSelect.onchange=draw;
  section.append(tabs,groupField,output);
  const method=el('details',null,'bw-ranking-method');method.append(el('summary',t('مدال‌ها بر چه اساسی داده می‌شوند؟','How are medals awarded?','奖牌如何确定？')));
  const rules=[
    t('فقط خبره‌ای رتبه می‌گیرد که همه بخش‌های دامنه انتخاب‌شده را کامل کرده باشد. داده ناقص صفر محسوب نمی‌شود.','Only experts who completed every section in the selected scope are ranked. Missing data is not treated as zero.','仅对完成所选范围全部部分的专家排名，缺失数据不按零处理。'),
    t('ترتیب مقایسه: ۱) نرخ کمتر خطاهای حدود بهترین/بدترین؛ ۲) نرخ کمتر زوج‌های دارای تناقض ترتیب؛ ۳) CRᴵ کمتر. مرحله بعد فقط برای شکستن تساوی مرحله قبل به کار می‌رود.','Compare, in order: 1) lower best/worst bound error rate; 2) lower conflicting-pair rate; 3) lower CRᴵ. Each later measure only breaks a tie in earlier measures.','依次比较：1）最优/最差界限错误率越低越好；2）排序冲突对比例越低越好；3）CRᴵ 越低越好。后续指标仅用于打破前面指标的平局。'),
    t('در هر بخش، خطای حدود بر تعداد شاخص‌ها و تناقض ترتیب بر تعداد همه زوج‌های ممکن تقسیم می‌شود. در مقایسه چندبخشی، میانگین ساده نرخ‌ها و CRᴵ ملاک است؛ هر بخش وزن برابر دارد. در مقایسه کلی، بخش شاخص‌های اصلی و همه گروه‌های زیرشاخص وارد می‌شوند.','Within each section, bound errors are divided by criterion count, and rank conflicts by all possible criterion pairs. Multi-section comparisons use simple means of rates and CRᴵ, with equal weight per section. Overall includes main criteria and all subcriterion groups.','每部分的界限错误除以指标数，排序冲突除以所有可能指标对数。多部分比较使用错误率与 CRᴵ 的简单平均，各部分等权；总体包含主指标和全部子指标组。'),
    t('اگر در هر بخش خطای حدود وجود داشته باشد، میانگین CRᴵ آن دامنه محاسبه نمی‌شود؛ رتبه با دو ملاک اول تعیین می‌شود. تساوی واقعی مدال مشترک دارد؛ برای مثال رتبه‌ها می‌توانند ۱، ۱، ۳ باشند.','If any section has bound errors, its scope has no mean CRᴵ; the first two measures determine rank. Exact ties share medals; ranks can be 1, 1, 3.','若任一部分存在界限错误，该范围不计算平均 CRᴵ，由前两个指标确定排名。完全平局共享奖牌，例如名次为 1、1、3。'),
    t('این ترتیب رتبه‌بندی، قاعده شفاف سامانه است. مقاله مرجع، فرمول CRᴵ را ارائه می‌کند؛ مدال‌دهی و تجمیع بخش‌ها از آن مقاله نقل نشده‌اند. مدال به معنی تأیید علمی یا درستی قضاوت فنی نیست و وزن خبره را تغییر نمی‌دهد.','This ranking order is the application’s stated policy. The cited paper supplies CRᴵ, not this medal or aggregation policy. A medal is not scientific approval or proof of technical correctness, and does not change expert weights.','此排名顺序是系统公开规则。引用文献提供 CRᴵ 公式，并未提出此奖牌或汇总规则。奖牌不代表科学认可或技术判断正确，也不改变专家权重。')
  ];rules.forEach(rule=>method.append(el('p',rule)));section.append(method);
  const breakdown=el('details',null,'bw-ranking-breakdown');breakdown.append(el('summary',t('مدال‌های همه بخش‌ها در یک نگاه','All section medals at a glance','各部分奖牌一览')));
  breakdown.append(table([t('بخش','Section','部分'),...medalLabels.map((label,i)=>medalIcons[i]+' '+label),t('رتبه‌بندی کامل','Full ranking','完整排名')],groups.map((group,g)=>{
    const rows=rankExperts(experts,[g]);
    return [group.title,...[1,2,3].map(rank=>names(rows.filter(row=>row.rank===rank))||'—'),button(t('مشاهده','View','查看'),()=>{active=g?'sub':'main';if(g)groupSelect.value=String(g);draw();section.scrollIntoView({block:'start',behavior:'smooth'})})];
  })));section.append(breakdown);host.append(section);draw();
}
function mount(host,{rows,li,groupTitle,items}){
  const t=(fa,en,zh)=>[fa,en,zh][li],locale=['fa-IR','en-GB','zh-CN'][li];
  const num=n=>Number(n).toLocaleString(locale,{maximumFractionDigits:4});
  const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node};
  const button=(label,fn)=>{const node=el('button',label,'assessment-action');node.type='button';node.onclick=fn;return node};
  const groups=Array.from({length:items(0).length+1},(_,g)=>({names:items(g),title:groupTitle(g)}));
  const experts=rows.filter(row=>!row.is_example).map(row=>({...row,sections:groups.map((group,g)=>analyze(row.forms?.[g],group.names.length))}));
  const table=(head,rows)=>{
    const scroll=el('div',null,'bw-table'),table=el('table'),h=table.createTHead().insertRow();
    head.forEach(label=>{const cell=el('th',label);cell.scope='col';h.append(cell)});
    const body=table.createTBody();rows.forEach(values=>{const row=body.insertRow();values.forEach(value=>{const cell=row.insertCell();if(value instanceof Node)cell.append(value);else cell.textContent=value})});
    scroll.append(table);return scroll;
  };
  host.replaceChildren();host.classList.add('bw-consistency');
  const intro=el('section',null,'surface bw-card');
  intro.append(el('h2',t('سازگاری مقایسه‌های هر خبره','Consistency of each expert’s comparisons','各专家比较的一致性')),
    el('p',t('عدد ناسازگاری ورودی (CRᴵ) هر بخش از پاسخ‌های همان خبره محاسبه می‌شود؛ صفر یعنی سازگاری کامل و عدد کمتر بهتر است. تناقض ترتیب اهمیت نیز جداگانه بررسی می‌شود.','Each section’s input inconsistency ratio (CRᴵ) uses that expert’s comparisons. Zero means full consistency; lower is better. Conflicting importance rankings are checked separately.','各部分的输入不一致性比率（CRᴵ）根据该专家的比较计算。零表示完全一致，数值越低越好。同时检查重要性排序冲突。')),
    el('p',t('این بررسی، توافق بین خبرگان یا همگرایی محاسبات بیزی را نمی‌سنجد و باعث تغییر وزن‌ها یا حذف خبره نمی‌شود. برای بخش‌های ناقص عددی نمایش داده نمی‌شود.','This checks neither agreement between experts nor Bayesian convergence. It does not change weights or exclude experts. Incomplete sections have no ratio.','此检查不衡量专家间共识或贝叶斯计算收敛性，不修改权重或排除专家。未完成部分不显示比率。')));
  const method=el('details',null,'bw-consistency-method');method.append(el('summary',t('روش محاسبه و مرجع','Calculation and reference','计算方法与参考文献')));
  const formula=el('p','CRᴵ = maxⱼ |aBj × ajW − aBW| / [aBW × (aBW − 1)]');formula.dir='ltr';method.append(formula);
  method.append(el('p',t('B مهم‌ترین و W کم‌اهمیت‌ترین شاخص است. اگر نسبت B به W برابر ۱ باشد، همه مقایسه‌ها باید ۱ باشند. مقایسه بزرگ‌تر از نسبت B به W ابتدا نیازمند بازبینی انتخاب بهترین و بدترین است. پذیرش و رد خودکار اعمال نمی‌شود.','B is best and W is worst. If B/W equals 1, all comparisons must equal 1. Comparisons exceeding B/W require review of the best/worst choices before interpreting the ratio. No automatic acceptance or rejection is applied.','B 为最重要指标，W 为最不重要指标。若 B/W 为 1，所有比较必须为 1。比较值超过 B/W 时，需先复核最优/最差选择，再解释比率。不进行自动接受或拒绝。')));
  const source=el('a','Liang, Brunelli & Rezaei (2020) · Omega 96, 102175');source.href='https://doi.org/10.1016/j.omega.2019.102175';source.target='_blank';source.rel='noopener noreferrer';method.append(source);intro.append(method);host.append(intro);
  if(!experts.length){host.append(el('p',t('هنوز پرسش‌نامه‌ای برای بررسی موجود نیست.','No questionnaires are available for review.','暂无可检查问卷。'),'bw-status'));return}
  const overview=el('section',null,'surface bw-card'),detail=el('section',null,'surface bw-card');
  overview.append(el('h2',t('نمای کلی خبرگان','Expert overview','专家概览')));
  const pick=el('select');pick.dataset.consistencyExpert='';pick.setAttribute('aria-label',t('خبره','Expert','专家'));
  experts.forEach((expert,i)=>{const option=el('option',expert.name||t('بدون نام','Unnamed','未命名'));option.value=String(i);pick.append(option)});
  const groupPick=el('select');groupPick.dataset.consistencyGroup='';groupPick.setAttribute('aria-label',t('بخش پرسش‌نامه','Questionnaire section','问卷部分'));
  groups.forEach((group,g)=>{const option=el('option',group.title);option.value=String(g);groupPick.append(option)});
  const controls=el('div',null,'bw-consistency-controls');
  for(const [label,select] of [[t('خبره','Expert','专家'),pick],[t('بخش پرسش‌نامه','Questionnaire section','问卷部分'),groupPick]]){const field=el('label',label);field.append(select);controls.append(field)}
  const summary=el('div'),comparison=el('div');detail.append(el('h2',t('جزئیات بررسی','Review details','检查详情')),controls,summary,comparison);
  function show(){
    const expert=experts[Number(pick.value)],g=Number(groupPick.value),result=expert.sections[g],names=groups[g].names;
    summary.replaceChildren();comparison.replaceChildren();
    summary.append(table([t('بخش','Section','部分'),'CRᴵ',t('زوج‌های دارای تناقض ترتیب','Conflicting rank pairs','排序冲突对数'),t('خارج از حدود بهترین/بدترین','Beyond best/worst bounds','超出最优/最差界限'),t('جزئیات','Details','详情')],expert.sections.map((s,i)=>[groups[i].title,s.ratio===null?'—':num(s.ratio),s.complete?num(s.order.length):'—',s.complete?num(s.bounds.length):'—',button(t('مشاهده','View','查看'),()=>{groupPick.value=String(i);show()})])));
    comparison.append(el('h3',groups[g].title));
    if(!result.complete){comparison.append(el('p',t('این بخش تکمیل نشده یا مقایسه‌های آن معتبر نیست؛ امکان محاسبه سازگاری وجود ندارد.','This section is incomplete or has invalid comparisons; consistency cannot be calculated.','此部分未完成或比较数据无效，无法计算一致性。'),'bw-status'));return}
    comparison.append(el('p',t('مهم‌ترین: ','Best: ','最重要：')+names[result.best]+' · '+t('کم‌اهمیت‌ترین: ','Worst: ','最不重要：')+names[result.worst]));
    const note=result.bounds.length?t('برخی مقایسه‌ها از نسبت مهم‌ترین به کم‌اهمیت‌ترین بیشترند. ابتدا موارد مشخص‌شده را بازبینی کنید؛ CRᴵ گزارش نمی‌شود.','Some comparisons exceed the best-to-worst ratio. Review the marked entries first; CRᴵ is not reported.','部分比较超过最优/最差比率，请先复核标注项，暂不报告 CRᴵ。'):result.ratio===0?t('مقایسه‌های این بخش کاملاً سازگارند.','This section’s comparisons are fully consistent.','此部分比较完全一致。'):t('اختلاف عددی در مقایسه‌ها وجود دارد؛ مقدار CRᴵ: ','Numerical discrepancies exist; CRᴵ: ','比较存在数值偏差；CRᴵ：')+num(result.ratio);
    comparison.append(el('p',note,'bw-consistency-note'));
    const localRows=names.map((name,j)=>[name,num(result.bo[j]),num(result.ow[j]),num(result.bo[j]*result.ow[j]),num(result.bw),result.local[j]===null?'—':num(result.local[j]),result.bounds.includes(j)?t('بازبینی حدود','Review bounds','复核界限'):'—']);
    comparison.append(table([t('شاخص','Criterion','指标'),'B → j','j → W',t('حاصل‌ضرب','Product','乘积'),'B → W','CRᴵⱼ',t('وضعیت','Status','状态')],localRows));
    if(result.order.length){
      const conflicts=el('details');conflicts.append(el('summary',t('زوج‌های دارای تناقض در ترتیب اهمیت','Pairs with conflicting importance rankings','重要性排序冲突对')),
        el('p',t('در دو ستون مقایسه، رتبه‌بندی شاخص‌ها باید معکوس باشد؛ مساوی بودن نیز باید در هر دو ستون برقرار باشد.','The two comparison columns must rank criteria in opposite directions, with ties in both columns.','两个比较列的指标排序应相反，且并列关系应保持一致。')),
        table([t('شاخص اول','First criterion','第一指标'),t('شاخص دوم','Second criterion','第二指标'),'B → i / B → j','i → W / j → W'],result.order.map(([i,j])=>[names[i],names[j],num(result.bo[i])+' / '+num(result.bo[j]),num(result.ow[i])+' / '+num(result.ow[j])])));comparison.append(conflicts);
    }
  }
  overview.append(table([t('خبره','Expert','专家'),t('بخش‌های کامل','Complete sections','已完成部分'),t('بیشترین CRᴵ معتبر','Highest valid CRᴵ','最高有效 CRᴵ'),t('بخش‌های دارای تناقض ترتیب','Sections with rank conflicts','排序冲突部分'),t('بخش‌های خارج از حدود','Sections outside bounds','超出界限部分'),t('جزئیات','Details','详情')],experts.map((expert,i)=>{
    const complete=expert.sections.filter(s=>s.complete),ratios=complete.filter(s=>s.ratio!==null).map(s=>s.ratio);
    return [expert.name||t('بدون نام','Unnamed','未命名'),num(complete.length)+' / '+num(groups.length),ratios.length?num(Math.max(...ratios)):'—',num(complete.filter(s=>s.order.length).length),num(complete.filter(s=>s.bounds.length).length),button(t('بررسی','Review','检查'),()=>{pick.value=String(i);show();detail.scrollIntoView({block:'start',behavior:'smooth'})})];
  })));
  overview.append(el('p',t('بیشترین CRᴵ فقط از بخش‌های کامل و دارای حدود معتبر محاسبه می‌شود؛ برای مقایسه خبرگان، تعداد بخش‌های کامل و موارد خارج از حدود را هم در نظر بگیرید.','The highest CRᴵ uses only complete sections within valid bounds. When comparing experts, also consider completion and out-of-bounds sections.','最高 CRᴵ 仅使用已完成且界限有效的部分。比较专家时，还应考虑完成情况和超出界限部分。')));
  mountRanking(host,{experts,groups,t,num,el,button,table,onReview(id,g){pick.value=String(experts.findIndex(expert=>expert.id===id));if(g!==undefined)groupPick.value=String(g);show();detail.scrollIntoView({block:'start',behavior:'smooth'})}});
  host.append(overview,detail);pick.onchange=show;groupPick.onchange=show;show();
}
window.BAMCO_WEIGHTING_CONSISTENCY={analyze,rankExperts,mount};
})();
