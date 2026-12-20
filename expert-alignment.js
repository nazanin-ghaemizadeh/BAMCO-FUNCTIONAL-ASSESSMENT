(() => {
 'use strict';
 const endpoint='https://cwpfzvcwuiawjtvsnpkq.supabase.co/functions/v1/expert-alignment';
 const states=new WeakMap();
 const verdicts=['conflict','partial','insufficient','aligned'];
 const words={
  heading:['نتیجه تطبیق','Review results','核对结果'],
  evidence:['شواهد آزمون‌ها','Test evidence','测试证据'],
  tests:['آزمون','tests','项测试'],
  total:['گزاره','claims','项陈述'],
  score:['نمره','Score','评分'],
  noteTitle:['یادداشت آزمون','Test note','测试备注'],
  mean:['میانگین','Mean','均分'],
  min:['کمینه','Minimum','最低分'],
  max:['بیشینه','Maximum','最高分'],
  selectAll:['نمایش همه','Show all','显示全部'],
  choose:['انتخاب نظر نهایی','Select a final opinion','选择最终意见'],
  empty:['هنوز نظر نهایی ارزیاب برای این پرونده ثبت نشده است.','This case has no final evaluator opinion yet.','当前档案暂无评估员最终意见。'],
  noScore:['هنوز نمره‌ای برای تطبیق در این بخش ثبت نشده است.','This section has no recorded scores to compare.','当前模块尚无可供核对的评分。'],
  provisional:['ارزیابی هنوز کامل نشده است.','Assessment in progress.','评估尚未完成。'],
  failure:['دریافت نظر ارزیاب ممکن نشد.','Could not load the evaluator opinion.','无法加载评估员意见。'],
  changed:['نظر یا نمرات تغییر کرده است. بررسی را دوباره اجرا کنید.','The opinion or scores changed. Run a new check.','意见或评分有更新，请重新核对。'],
  incomplete:['پاسخ تحلیل کامل دریافت نشد. دوباره تلاش کنید.','The review was incomplete. Please retry.','分析结果不完整，请重试。'],
  verification:['برای بخشی از نظر، نقل‌قول یا شواهد قابل تأیید نبود. از این بخش برای تأیید یا رد نظر استفاده نشده است.','Some statements or citations could not be verified and were not used to confirm or contradict the opinion.','部分引文或证据无法核实，未据此判断意见是否一致。'],
  skippedWeakness:['برخی ضعف‌های پیشنهادی شواهد معتبر نداشتند و در فهرست نیامده‌اند.','Potential omissions without verifiable evidence were excluded.','部分未提及的弱项因证据无法核实而未列出。'],
  failedCheck:['هیچ گزاره‌ای از پاسخ جدید قابل تأیید نبود. این پاسخ ذخیره نشد.','No claim in the new response could be verified. It was not saved.','新回复中没有可核实的陈述，未保存此回复。'],
  failedQuote:['نقل‌قول‌های پاسخ در متن نظر ارزیاب پیدا نشدند. پاسخ جدید ذخیره نشد.','Quotes could not be matched to the opinion. The new response was not saved.','无法在原始意见中找到引文，未保存本次回复。'],
  failedEvidence:['ارجاع‌های پاسخ با نمرات ثبت‌شده قابل تطبیق نبودند. پاسخ جدید ذخیره نشد.','Citations could not be matched to valid scores. The new response was not saved.','引用与记录的有效评分不匹配，未保存本次回复。'],
  loading:['در حال دریافت نظرها…','Loading opinions…','正在加载意见…'],
  busy:['در حال بررسی بندهای نظر و نمرات مرتبط…','Checking each claim against the scores…','正在逐条核对意见与评分…'],
  info:['با شروع بررسی، نظر انتخابی، نمرات، مشخصات آزمون‌ها، بانک سؤالات مرتبط و برنامه روزها به OpenAI ارسال می‌شود. تحلیل ذخیره می‌شود؛ پیشنهادها فقط با تأیید شما وارد پرونده می‌شوند.','Starting the review sends the selected opinion, scores, test details and notes to OpenAI. Results are saved in the active case.','开始后，会将所选意见、评分、测试信息及备注发送至 OpenAI。核对结果保存在活动档案中。'],
  stale:['داده‌ها یا پرامپت از زمان این تحلیل تغییر کرده‌اند. نمرات زیر مربوط به زمان تحلیل هستند.','The data or prompt have changed. The scores below are from the time of this review.','数据或提示词已更新。下方评分为核对时的记录。'],
  temporary:['پرونده فقط خواندنی است. نتیجه جدید ذخیره نمی‌شود.','This case is read-only. New results will not be saved.','此档案为只读，新结果不会保存。'],
  repeat:['تحلیل مجدد','Run again','重新分析'],
  conflict:['مغایر','Contradicted','不一致'],
  partial:['تا حدی منطبق','Partly aligned','部分一致'],
  insufficient:['شواهد ناکافی','Insufficient evidence','证据不足'],
  aligned:['منطبق','Aligned','一致'],
  agrees:['همهٔ موارد با نمرات منطبق‌اند.','All claims align with the scores.','所有陈述均与评分一致。'],
  conflicts:['بین نظر و نمرات مغایرت وجود دارد.','Some statements contradict the scores.','意见与评分存在冲突。'],
  mixed:['نظر تا حدی با نمرات منطبق است.','The opinion partly aligns with the scores.','意见与评分部分一致。'],
  unconfirmed:['برای تأیید همهٔ موارد شواهد کافی نیست.','Some claims cannot be verified.','部分陈述缺乏足够的核实依据。'],
  none:['شواهد برای قضاوت کافی نیست.','There is not enough evidence to decide.','没有足够证据作出判断。'],
  yes:['شواهد موافق','Supporting evidence','支持证据'],
  no:['شواهد مخالف','Contrary evidence','相反证据'],
  follow:['پرسش از ارزیاب','Ask the evaluator','向评估员提问'],
  omitted:['ضعف‌های ذکرنشده در این نظر','Weaknesses not mentioned in this opinion','该意见未提及的弱项'],
  omittedHelp:['ذکر نشدن یک ضعف به‌تنهایی مغایرت محسوب نمی‌شود.','Omissions do not count as contradictions.','未提及的弱项不计入冲突。'],
  phase:['فاز','Phase','阶段'],day:['روز','Day','天'],note:['بدون نمره','Unrated','未评分'],
  retry:['تلاش دوباره','Retry','重试']
 };
 function el(tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
 }
 function action(label,fn,cls='secondary'){
  const b=el('button',label,cls);
  b.type='button'; b.onclick=fn;
  return b;
 }
 // Use a stable opinion ID for storage. Edits invalidate the old text even when
 // the author and creation time have not changed. No opinion text in map keys.
 function fingerprint(value){
  const raw=JSON.stringify(value);
  let hash=2166136261;
  for(let i=0;i<raw.length;i++)hash=Math.imul(hash^raw.charCodeAt(i),16777619);
  return raw.length+'-'+(hash>>>0).toString(16);
 }
 const opinionVersion=op=>fingerprint([op.created_at,op.revision,op.body]);
 const opinionKey=op=>op.id+':'+opinionVersion(op);

 function references(evidence){
  const lookup=new Map();
  for(const test of evidence.tests)test.observations.forEach((obs,i)=>lookup.set(test.id+'.'+(i+1),{test,obs}));
  return lookup;
 }
 // Observation IDs are positional. Freeze the cited rows so a later score
 // change cannot make a saved judgment point at a different day or test.
 function citedTests(report,refs){
  const ids=new Set(report.claims.flatMap(c=>[...c.supports,...c.opposes]));
  for(const item of report.omissions)for(const id of item.refs)ids.add(id);
  const groups=new Map();
  for(const id of ids){
   const {test,obs}=refs.get(id);
   if(!groups.has(test)){
    const {section,criterion,subcriterion,title}=test;
    groups.set(test,{section,criterion,subcriterion,title,citations:[]});
   }
   groups.get(test).citations.push([id,obs]);
  }
  return [...groups.values()];
 }
 function restore(entry){
  if(!entry||!Number.isFinite(Date.parse(entry.at))||!Array.isArray(entry.tests))return;
  const refs=new Map();
  for(const test of entry.tests){
   if(!test||typeof test.title!=='string'||!Array.isArray(test.citations))return;
   for(const pair of test.citations){
    if(!Array.isArray(pair))return;
    const [id,obs]=pair;
    if(typeof id!=='string'||refs.has(id)||!obs||!(obs.score===null||
        (Number.isFinite(obs.score)&&obs.score>=1&&obs.score<=10)))return;
    refs.set(id,{test,obs});
   }
  }
  if(valid(entry.report,refs))return {entry,refs};
 }
 // Resolve each citation against the exact data sent. All numbers shown in
 // evidence rows come from the dashboard, never from AI-supplied values.
 function valid(report,refs){
  const real=ids=>Array.isArray(ids)&&ids.every(id=>refs.has(id));
  const rated=ids=>ids.some(id=>Number.isFinite(refs.get(id).obs.score));
  return Array.isArray(report?.claims)&&report.claims.length>0&&report.claims.every(c=>
    c&&verdicts.includes(c.verdict)&&typeof c.quote==='string'&&c.quote.trim()&&typeof c.reason==='string'&&
    real(c.supports)&&real(c.opposes)&&(c.verdict==='insufficient'||(c.verdict==='aligned'?rated(c.supports):
     c.verdict==='conflict'?rated(c.opposes):rated(c.supports)||rated(c.opposes))))&&
    Array.isArray(report.omissions)&&report.omissions.every(o=>o&&real(o.refs)&&o.refs.some(id=>{
     const x=refs.get(id).obs.score;return Number.isFinite(x)&&x<4;
    }));
 }
 // Only the cited observations belong to the claim. In particular, do not
 // substitute a full-case test mean for the score on one day or one phase.
 function evidenceGroups(refs,sides){
  const groups=new Map();
  for(const [side,ids] of sides)for(const id of ids){
   const {test,obs}=refs.get(id);
   if(!groups.has(test))groups.set(test,[]);
   groups.get(test).push({obs,side});
  }
  for(const rows of groups.values())rows.sort((a,b)=>
   (a.obs.phase||a.obs.day||0)-(b.obs.phase||b.obs.day||0)||(a.obs.checkpoint||0)-(b.obs.checkpoint||0));
  return groups;
 }
 function testEvidence(test,rows,{w,n,tx,t,display}){
  const box=el('section',null,'ea-test');
  const label=el('div',null,'ea-test-label');
  label.append(el('small',[t(test.section),tx(test.criterion),tx(test.subcriterion)].filter(Boolean).join(' · ')),
    el('strong',tx(test.title)));
  box.append(label);
  const values=rows.map(({obs})=>obs.score).filter(Number.isFinite);
  if(values.length>1){
   const stats=el('div',null,'ea-stats');
   for(const [key,value] of [['mean',values.reduce((sum,x)=>sum+x,0)/values.length],['min',Math.min(...values)],['max',Math.max(...values)]]){
    const metric=el('span',w(key)+' ');metric.append(el('b',n(value,2)));stats.append(metric);
   }
   label.append(stats);
  }
  const scores=el('div',null,'ea-scores');
  const notes=el('div',null,'ea-notes');
  const badges=new Map();
  for(const {obs,side} of rows){
   const time=[obs.day&&w('day')+' '+n(obs.day),obs.phase&&w('phase')+' '+n(obs.phase),
    obs.checkpoint&&display(n(obs.checkpoint)+'%'),obs.road&&tx(obs.road)].filter(Boolean).join(' · ');
   if(!badges.has(side)){
    const line=el('div',null,'ea-line ea-'+side);
    if(side){
     const label=el('strong',w(side));
     label.prepend(mark(side==='yes'?'aligned':'conflict'));
     line.append(label);
    }
    const chips=el('div',null,'ea-chips');
    line.append(chips);scores.append(line);badges.set(side,chips);
   }
   const chip=el('span',null,'ea-chip');
   const score=obs.score==null?w('note'):n(obs.score,2);
   chip.title=[time,obs.score==null?score:w('score')+' '+score].filter(Boolean).join(' · ');
   chip.append(el('span',time||w('score')),el('b',score));
   badges.get(side).append(chip);
   if(obs.note){
    const note=el('div');note.append(el('b',time||w('noteTitle')),el('bdi',display(obs.note),'report-user-text'));notes.append(note);
   }
  }
  box.append(scores);
  if(notes.childElementCount)box.append(notes);
  return box;
 }
 const markPaths={
  evidence:'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 17v-2m4 2v-6m4 6v-4',
  aligned:'M5 12l5 5 9-10',partial:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18v18',
  insufficient:'M8 9a4 4 0 1 1 6 3.5q-2 1-2 3M12 19h.01',
  conflict:'M6 6l12 12M6 18 18 6'
 };
 function mark(key){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',markPaths[key]);svg.append(path);return svg;
 }
 function results(report,refs,ctx){
  const {w,n,display}=ctx;
  const area=el('section',null,'ea-results');
  const counts=Object.fromEntries(verdicts.map(v=>[v,report.claims.filter(c=>c.verdict===v).length]));
  const overall=counts.conflict?'conflicts':counts.partial?'mixed':(counts.insufficient||report.issues?.claims)?(counts.aligned?'unconfirmed':'none'):'agrees';
  const title=el('div',null,'ea-title');
  title.append(el('h3',w('heading')),el('span',n(report.claims.length)+' '+w('total')));
  const description=el('p',w(overall)+(ctx.provisional?' '+w('provisional'):''));
  const summary=el('div',null,'ea-counts');
  const listing=el('div',null,'ea-list'),buttons=new Map();
  const reset=action(w('selectAll'),()=>filter(null),'ea-reset');reset.hidden=true;title.append(reset);
  function filter(key){
   for(const [v,b] of buttons)b.setAttribute('aria-pressed',String(key===v));
   for(const card of listing.children)card.hidden=!!key&&card.dataset.verdict!==key;
   reset.hidden=!key;
  }
  for(const v of verdicts){
   const cell=action('',()=>filter(cell.getAttribute('aria-pressed')==='true'?null:v),'ea-'+v);
   cell.setAttribute('aria-pressed','false');cell.disabled=!counts[v];
   cell.append(mark(v),el('span',w(v)),el('strong',n(counts[v])));
   buttons.set(v,cell);summary.append(cell);
  }
  area.append(title,description,summary,listing);
  const claims=report.claims.map((claim,i)=>({claim,index:i+1}));
  for(const v of verdicts)for(const {claim,index} of claims.filter(row=>row.claim.verdict===v)){
   const card=el('article',null,'ea-claim ea-'+v);
   card.dataset.verdict=v;
   const header=el('div',null,'ea-heading');
   const badge=el('span',null,'ea-verdict');badge.append(mark(v),el('b',w(v)));
   header.append(el('span',n(index),'ea-index'),el('bdi','«'+display(claim.quote)+'»','report-user-text'),badge);
   card.append(header,el('p',display(claim.reason),'ea-reason'));
   const groups=evidenceGroups(refs,[['no',claim.opposes],['yes',claim.supports]]);
   if(groups.size){
    const proof=el('section',null,'ea-proof');
    const heading=el('h4',null,'ea-proof-title');
    heading.id='ea-proof-title-'+index;
    proof.setAttribute('aria-labelledby',heading.id);
    const unit=groups.size===1&&ctx.language==='en'?'test':w('tests');
    heading.append(mark('evidence'),w('evidence'),el('span',n(groups.size)+' '+unit));
    proof.append(heading);
    for(const [test,rows] of groups)proof.append(testEvidence(test,rows,ctx));
    card.append(proof);
   }
   if(claim.question){
    const q=el('div',null,'ea-question');
    q.append(el('b',w('follow')),el('span',display(claim.question)));card.append(q);
   }
   listing.append(card);
  }
  if(report.omissions.length){
   const other=el('details',null,'ea-other');
   other.append(el('summary',w('omitted')+' ('+n(report.omissions.length)+')'),el('p',w('omittedHelp')));
   for(const o of report.omissions){
    const item=el('article',null,'ea-omission');item.append(el('strong',display(o.reason)));
    for(const [test,rows] of evidenceGroups(refs,[['',o.refs]]))item.append(testEvidence(test,rows,ctx));
    other.append(item);
   }
   area.append(other);
  }
  return area;
 }

 function proposalCards(entry,op,ctx,state){
  const fa=ctx.language==='fa',zh=ctx.language==='zh',l=(f,e,z)=>fa?f:zh?z:e,n=ctx.n;
  const root=el('section',null,'ea-proposals');
  const proposals=entry.report.proposals;
  if(!Array.isArray(proposals)){
   root.append(el('p',l('برای دریافت پیشنهاد سؤال، تحلیل را دوباره اجرا کنید.','Run a new analysis to receive question suggestions.','请重新分析以获取问题建议。'),'ea-status'));return root;
  }
  root.append(el('h3',l('از نظر ارزیاب تا تکمیل پرونده','From opinion to completed assessment','从意见到完善评估')));
  root.append(el('p',l('سؤال، روز و نمره را بررسی کنید. فقط تأیید شما باعث ثبت در پرونده می‌شود.','Review the question, day and score. Only your approval writes them to the case.','请检查问题、日期和评分。仅在您确认后才会写入档案。'),'ea-proposal-intro'));
  state.proposalDrafts??=new Map();
  for(const [index,p] of proposals.entries()){
   if(!p||typeof p.questionId!=='string'||typeof p.title!=='string'||!Array.isArray(p.options))continue;
   const key=op.id+':'+entry.at+':'+index;
   if(!state.proposalDrafts.has(key))state.proposalDrafts.set(key,{day:p.day,score:p.score,comment:p.comment||'',performed:false,requestId:crypto.randomUUID()});
   const draft=state.proposalDrafts.get(key),card=el('article',null,'ea-proposal');card.dataset.proposal=String(index);
   const head=el('div',null,'ea-proposal-head');
   head.append(el('span',l('پیشنهاد ','Suggestion ','建议 ')+n(index+1),'ea-proposal-number'),el('span',p.existing?l('تکمیل پاسخ موجود','Complete existing question','完善已有问题'):l('افزودن از بانک سؤال','Add from question bank','从题库添加'),'ea-proposal-badge'));
   card.append(head,el('blockquote',ctx.tx(p.quote)),el('small',[p.criterion,p.subcriterion].filter(Boolean).map(ctx.tx).join(' · ')),el('h4',ctx.tx(p.title)),el('p',ctx.tx(p.reason)));
   const grid=el('div',null,'ea-proposal-fields');
   const dayLabel=el('label',l('روز پیشنهادی','Suggested day','建议日期')),day=el('select');day.dataset.proposalDay='';
   for(const option of p.options){const route=p.days?.find(d=>d.day===option.day)?.route||'';const o=el('option',option.day===null?l('بدون روز؛ ارزیابی استاتیک','No day · static assessment','无日期 · 静态评估'):l('روز ','Day ','第 ')+n(option.day)+(route?' · '+ctx.tx(route):''));o.value=option.day===null?'':String(option.day);day.append(o)}
   if(!p.options.length){day.append(el('option',l('ابتدا برنامه روز آزمون را تکمیل کنید','Complete the test-day programme first','请先完善测试日程')));day.disabled=true}
   day.value=draft.day===null?'':String(draft.day);day.onchange=()=>{draft.day=day.value===''?null:Number(day.value);draft.performed=false;performed.checked=false;update()};
   dayLabel.append(day,el('small',ctx.tx(p.dayReason)));grid.append(dayLabel);
   const scoreLabel=el('label',l('نمره پیشنهادی · قابل بازبینی','Suggested score · reviewable','建议评分 · 可修改')),score=el('select');score.dataset.proposalScore='';
   let o=el('option',l('بدون نمره؛ نیازمند ارزیابی','Unrated · needs evaluation','未评分 · 需要评估'));o.value='';score.append(o);
   for(let v=1;v<=10;v++){o=el('option',n(v));o.value=String(v);score.append(o)}
   score.value=draft.score===null?'':String(draft.score);score.onchange=()=>{draft.score=score.value===''?null:Number(score.value);draft.performed=false;performed.checked=false;update()};
   scoreLabel.append(score,el('small',ctx.tx(p.scoreReason)));grid.append(scoreLabel);card.append(grid);
   const label=el('label',l('کامنت شما','Your comment','您的备注'),'ea-proposal-comment'),comment=el('textarea');comment.rows=3;comment.maxLength=12000;comment.value=draft.comment;comment.dataset.proposalComment='';comment.oninput=()=>{draft.comment=comment.value};label.append(comment);card.append(label);
   const performed=el('input');performed.type='checkbox';performed.checked=draft.performed;performed.dataset.proposalPerformed='';
   const check=el('label',null,'ea-proposal-confirm');check.append(performed,el('span',l('تأیید می‌کنم آزمون انجام شده و نمرهٔ انتخابی مورد تأیید من است.','I confirm the test was performed and I approve the selected score.','我确认测试已完成并认可所选评分。')));performed.onchange=()=>{draft.performed=performed.checked;update()};
   const status=el('p',null,'ea-proposal-status');status.setAttribute('role','status');
   const button=action(l('تأیید و ثبت در همین پرونده','Approve and save to this case','确认并保存到此档案'),submit,'primary');button.dataset.proposalApprove='';
   const readonly=ctx.readOnly||window.BAMCO_PORTAL?.user?.admin!==true;
   if(readonly){card.append(el('p',l('ثبت پیشنهاد فقط با تأیید مدیر سامانه و در پروندهٔ فعال امکان‌پذیر است.','Only the administrator can approve proposals in active cases.','仅管理员可在活动档案中确认建议。'),'ea-status'))}
   else card.append(check,button);
   card.append(status);root.append(card);update();
   function update(){
    const done=draft.done;
    check.hidden=draft.score===null;
    for(const field of [day,score,comment,performed])field.disabled=readonly||draft.pending||done||field===day&&!p.options.length;
    button.disabled=readonly||draft.pending||done||!p.options.length||draft.score!==null&&!draft.performed;
    status.textContent=done?l('با تأیید شما در پرونده ثبت شد.','Saved to the case with your approval.','已按您的确认保存至档案。'):draft.pending?l('در حال ثبت…','Saving…','正在保存…'):draft.error||'';
   }
   async function submit(){
    if(button.disabled||!ctx.sameSession())return;
    draft.pending=true;draft.error='';update();
    try{
     await window.BAMCO_CASES.approveSuggestion({caseId:ctx.caseId,requestId:draft.requestId,opinionId:op.id,opinionRevision:op.revision,
      questionId:p.questionId,questionVersion:p.questionVersion,day:draft.day,score:draft.score,comment:draft.comment,performed:draft.performed,confirmed:true});
     draft.done=true;
    }catch(error){
     const specific={case_closed:l('پرونده مختومه است؛ چیزی ثبت نشد.','The case is closed; nothing was saved.','档案已关闭，未保存。'),
      opinion_changed:l('نظر ارزیاب تغییر کرده؛ تحلیل را دوباره اجرا کنید.','The opinion changed; run a new analysis.','意见已更改，请重新分析。'),
      question_changed:l('سؤال بانک تغییر کرده؛ تحلیل را دوباره اجرا کنید.','The bank question changed; run a new analysis.','题库问题已更改，请重新分析。'),
      slot_unavailable:l('روز یا وضعیت پاسخ تغییر کرده؛ تحلیل را دوباره اجرا کنید.','The day or answer changed; run a new analysis.','日期或答复已更改，请重新分析。')};
     draft.error=specific[error.message]||l('ثبت انجام نشد. داده‌های پرونده را تازه‌سازی و دوباره بررسی کنید.','Not saved. Refresh the case and review again.','未保存。请刷新档案并重新检查。');
    }finally{draft.pending=false;update()}
   }
  }
  for(const item of entry.report.missingQuestions||[]){const card=el('article',null,'ea-proposal ea-proposal-missing');card.append(el('strong',l('سؤال مناسب در بانک پیدا نشد','No suitable bank question found','题库中未找到合适的问题')),el('blockquote',ctx.tx(item.quote)),el('p',ctx.tx(item.reason)));root.append(card)}
  if(!proposals.length&&!entry.report.missingQuestions?.length)root.append(el('p',l('پیشنهاد تکمیلی برای این نظر وجود ندارد.','No completion suggestions for this opinion.','此意见暂无补充建议。')));
  return root;
 }
 async function mount(host,ctx){
  const {view,caseId,language,active,sameSession,readOnly,t}=ctx;
  const w=k=>words[k][language==='fa'?0:language==='zh'?2:1];
  const live=()=>host.isConnected&&active();
  const status=el('p',w('loading'),'ea-status');status.setAttribute('role','status');
  const footer=host.querySelector('[data-alignment-output]');
  const run=host.querySelector('[data-alignment-run]');
  const commands=run.parentElement;
  commands.replaceChildren(run);run.disabled=true;
  footer.replaceChildren(status);
  const get=()=>window.BAMCO_EXPERT_OPINIONS.forReport(caseId,{withRevision:true});
  let entries;
  try{entries=await get()}catch{
   if(live()){status.textContent=w('failure');status.after(action(w('retry'),()=>mount(host,ctx)))}
   return;
  }
  if(!live())return;
  if(!entries.length){states.delete(view);status.textContent=w('empty');return}
  const evidence=window.BAMCO_ALIGNMENT_EVIDENCE.build(ctx.model);
  // The formatting footer is applied on read, including to older results.
  // Only edits to the review rules or evidence should mark a review stale.
  const rules=host.querySelector('#rdAlignmentPrompt').value.split('\n\nشیوهٔ نمایش نتیجه\n')[0];
  // The evaluator label changed, but the rules used by saved reviews did not.
  // Keep the original role name only in the fingerprint, never in the prompt or user data.
  const stampRules=rules.replace(/ ارزیاب(?=»| درباره یک ضعف| بنویس)/g,' خبره');
  const stamp=ctx.bankPrompt?fingerprint([language,stampRules,evidence]):states.get(view)?.stamp||'';
  let state=states.get(view);
  if(!state||state.stamp!==stamp){
   state={stamp,temporary:new Map(),selected:state?.selected,proposalDrafts:state?.proposalDrafts,message:''};
   states.set(view,state);
  }
  const keys=entries.map(opinionKey);
  const storageKey=op=>[evidence.mode,language,op.id].join(':');
  function reviewFor(op){
   const key=storageKey(op);
   const item=state.temporary.get(key)||ctx.reviews()[key];
   return item?.caseId===caseId&&item.opinionVersion===opinionVersion(op)?restore(item):null;
  }
  if(!keys.includes(state.selected)){
   // On a fresh visit prefer the most recently reviewed opinion, even when
   // another expert has since added an unreviewed opinion to the top.
   let selected=0,latest=-Infinity;
   entries.forEach((op,i)=>{
    const at=Date.parse(reviewFor(op)?.entry.at);
    if(at>latest){latest=at;selected=i}
   });
   state.selected=keys[selected];
  }
  const refs=references(evidence),scores=[...refs.values()].filter(r=>r.obs.score!=null);

  const select=el('select'); select.setAttribute('aria-label',w('choose'));
  const date=new Intl.DateTimeFormat(language==='fa'?'fa-IR':language,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'});
  entries.forEach((op,i)=>{
   const label=op.author+' · '+date.format(new Date(op.created_at));
   const opt=el('option',label);opt.value=String(i);select.append(opt);
  });
  if(entries.length>1)commands.insertBefore(select,run);
  run.onclick=start;run.title=w('info')+(readOnly?' '+w('temporary'):'');run.setAttribute('aria-describedby','ea-info');
  const info=el('span',run.title);info.id='ea-info';info.hidden=true;
  const output=el('div');
  footer.replaceChildren(info,status,output);
  select.onchange=()=>{state.selected=keys[select.selectedIndex];state.message='';paint()};
  function paint(){
   if(!live()||states.get(view)!==state)return;
   const index=keys.indexOf(state.selected);
   if(index<0)return;
   select.selectedIndex=index;select.disabled=!!state.pending;
   const previous=reviewFor(entries[index]);
   run.textContent=previous?w('repeat'):t('send');
   run.disabled=!!state.pending||!ctx.bankPrompt;
   run.setAttribute('aria-busy',String(!!state.pending));
   status.textContent=state.pending?w('busy'):!scores.length?w('noScore'):state.message?(words[state.message]?w(state.message):t(state.message)):'';
   output.replaceChildren();
   if(previous){
    const {entry,refs:savedRefs}=previous;
    const op=entries[index],stale=ctx.bankPrompt&&entry.stamp!==stamp?w('stale'):'';
    const issues=entry.report.issues;
    const notice=[issues?.claims&&w('verification'),issues?.omissions&&w('skippedWeakness')].filter(Boolean).join(' ');
    output.append(ctx.reviewCaption('alignment',entry,{
     stale,notice,author:op.author,opinionAt:date.format(new Date(op.created_at))
    }));
    if(stale)output.append(el('p',stale,'ea-stale'));
    if(notice)output.append(el('p',notice,'ea-stale ea-verification'));
    if(readOnly&&state.temporary.has(storageKey(entries[index])))output.append(el('p',w('temporary'),'ea-stale'));
    const display=window.BAMCO_ALIGNMENT_EVIDENCE.displayText(language,entry.tests,ctx.tx);
    output.append(results(entry.report,savedRefs,{...ctx,w,display,tx:value=>display(ctx.tx(value)),provisional:entry.provisional}));
    output.append(proposalCards(entry,op,ctx,state));
   }
  }
  state.repaint=paint;
  async function start(){
   if(!live()||state.pending||!ctx.bankPrompt||states.get(view)!==state)return;
   const selected=state.selected,op=entries[keys.indexOf(selected)],opinion=op.body;
   const payload=JSON.stringify({caseId,opinion,language,evidence,completion:true,bankPromptId:ctx.bankPrompt?.id});
   if(new Blob([payload]).size>1500000){state.message='analysisLarge';paint();return}
   state.pending=true;state.message='';paint();
   try{
    const token=await window.BAMCO_PORTAL.token();
    if(!sameSession()||states.get(view)!==state)return;
    const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
     body:payload,signal:AbortSignal.timeout(155000)});
    const data=await response.json();
    if(data.error==='invalid_model_response'){
     if(data.reason==='quote')throw Error('quote_mismatch');
     if(data.reason==='citation'||data.reason==='unscored')throw Error('citation_mismatch');
    }
    if(!response.ok||!data.ok)throw Error(data.openaiCode||data.error||'analysisFailed');
    if(!valid(data.report,refs))throw Error('invalid_model_response');
    if(!sameSession()||states.get(view)!==state)return;
    const updated=await get();
    if(!updated.some(op=>opinionKey(op)===selected))throw Error('opinion_changed');
    if(!sameSession()||states.get(view)!==state)return;
    const key=storageKey(op);
    const entry={caseId,opinionVersion:opinionVersion(op),stamp,at:new Date().toISOString(),
     provisional:evidence.provisional,report:data.report,tests:citedTests(data.report,refs)};
    if(readOnly)state.temporary.set(key,entry);
    else await ctx.saveReview(key,entry);
   }catch(error){
    const code=error.name==='TimeoutError'?'openai_timeout':error.message;
    state.message=({payload_too_large:'analysisLarge',insufficient_quota:'apiQuota',openai_key_missing:'apiMissing',
     openai_timeout:'apiTimeout',opinion_changed:'changed',incomplete_response:'incomplete',
     quote_mismatch:'failedQuote',citation_mismatch:'failedEvidence',invalid_model_response:'failedCheck'})[code]||'analysisFailed';
    if(['prompt_changed','no_active_prompt','prompt_bank_unavailable'].includes(code)&&live()){state.message='promptChanged';await ctx.onPromptChanged?.();return}
    if(code==='opinion_changed'&&live())return mount(host,ctx);
   }finally{
    state.pending=false;state.repaint();
   }
  }
  paint();
 }
 window.BAMCO_ALIGNMENT={mount};
})();
