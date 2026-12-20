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
  const pick=el('select');pick.setAttribute('aria-label',t('خبره','Expert','专家'));
  experts.forEach((expert,i)=>{const option=el('option',expert.name||t('بدون نام','Unnamed','未命名'));option.value=String(i);pick.append(option)});
  const groupPick=el('select');groupPick.setAttribute('aria-label',t('بخش پرسش‌نامه','Questionnaire section','问卷部分'));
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
  host.append(overview,detail);pick.onchange=show;groupPick.onchange=show;show();
}
window.BAMCO_WEIGHTING_CONSISTENCY={analyze,mount};
})();
