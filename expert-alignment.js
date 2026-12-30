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
  failedCoverage:['برای همه بندهای دارای شواهد ناکافی، سؤال معتبر پیشنهاد نشد. نتیجه جدید ذخیره نشد.','Some claims with insufficient evidence lacked a valid question. The new result was not saved.','部分证据不足的陈述没有对应的有效问题，未保存本次结果。'],
  suggested:['سؤال پیشنهادی','Suggested question','建议问题'],
  loading:['در حال دریافت نظرها…','Loading opinions…','正在加载意见…'],
  busy:['در حال بررسی بندهای نظر و نمرات مرتبط…','Checking each claim against the scores…','正在逐条核对意见与评分…'],
  info:['با شروع بررسی، نظر انتخابی، نمرات، مشخصات آزمون‌ها، بانک سؤالات مرتبط و برنامه روزها به OpenAI ارسال می‌شود. تحلیل ذخیره می‌شود؛ پیشنهادها فقط با تأیید شما وارد پرونده می‌شوند.','Starting the review sends the selected opinion, scores, test details and notes to OpenAI. Results are saved in the active case.','开始后，会将所选意见、评分、测试信息及备注发送至 OpenAI。核对结果保存在活动档案中。'],
  stale:['داده‌ها یا پرامپت از زمان این تحلیل تغییر کرده‌اند. نمرات زیر مربوط به زمان تحلیل هستند.','The data or prompt have changed. The scores below are from the time of this review.','数据或提示词已更新。下方评分为核对时的记录。'],
  edited:['این نتیجه برای متن قبلی همین نظر است. برای تأیید سؤال، تحلیل را دوباره اجرا کنید.','This result is for the prior wording of this opinion. Run again before approving questions.','此结果基于该意见的旧文本，请重新分析后再确认问题。'],
  temporary:['پرونده فقط خواندنی است. نتیجه جدید ذخیره نمی‌شود.','This case is read-only. New results will not be saved.','此档案为只读，新结果不会保存。'],
  repeat:['تحلیل مجدد','Run again','重新分析'],
  conflict:['مغایر','Contradicted','不一致'],
  partial:['تا حدی منطبق','Partly aligned','部分一致'],
  insufficient:['شواهد ناکافی','Insufficient evidence','证据不足'],
  aligned:['منطبق','Aligned','一致'],
  agrees:['همه موارد با نمرات منطبق‌اند.','All claims align with the scores.','所有陈述均与评分一致。'],
  conflicts:['بین نظر و نمرات مغایرت وجود دارد.','Some statements contradict the scores.','意见与评分存在冲突。'],
  mixed:['نظر تا حدی با نمرات منطبق است.','The opinion partly aligns with the scores.','意见与评分部分一致。'],
  unconfirmed:['برای تأیید همه موارد شواهد کافی نیست.','Some claims cannot be verified.','部分陈述缺乏足够的核实依据。'],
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
 // Only explicit claim positions satisfy the new contract. Older saved reports
 // can still be navigated by their verbatim quotes, without fuzzy associations.
 function proposalClaims(item,claims){
  if(Array.isArray(item.claimIndexes))return [...new Set(item.claimIndexes.filter(i=>Number.isInteger(i)&&i>=0&&i<claims.length))];
  const normalize=s=>s.normalize('NFC').replace(/[\s\u200c]+/gu,'').replace(/ي/g,'ی').replace(/ك/g,'ک');
  const quotes=new Set([item.quote,...(Array.isArray(item.quotes)?item.quotes:[])].filter(q=>typeof q==='string').map(normalize));
  return claims.flatMap((c,i)=>quotes.has(normalize(c.quote))?[i]:[]);
 }
 function completeCoverage(report){
  const covered=new Set();
  const filled=value=>typeof value==='string'&&value.trim();
  for(const p of Array.isArray(report.proposals)?report.proposals:[]){
   if(!Array.isArray(p?.claimIndexes))continue;
   const d=p.newQuestion;
   if(d){
    if(![d.name,d.cat,d.sub,d.profile,d.measure].every(filled)||
     !Array.isArray(d.routeIds)||(!d.routeIds.length&&!d.stationary)||!Array.isArray(d.loadConditions)||!d.loadConditions.length||
     !['cls','body','power','gear','drive'].every(k=>Array.isArray(d.vehicle?.[k])&&d.vehicle[k].length))continue;
   }else if(!filled(p.questionId)||!filled(p.title))continue;
   for(const i of proposalClaims(p,report.claims))covered.add(i);
  }
  return report.claims.every((c,i)=>c.verdict!=='insufficient'||covered.has(i));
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
 function testEvidence(test,rows,{w,n,tx,t,display,language}){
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
   const time=[obs.day&&(language==='zh'?'第'+n(obs.day)+'天':w('day')+' '+n(obs.day)),obs.phase&&(language==='zh'?'第'+n(obs.phase)+'阶段':w('phase')+' '+n(obs.phase)),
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
  const title=el('div',null,'ea-title');
  title.append(el('span',n(report.claims.length)+' '+w('total')));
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
   cell.append(el('span',w(v)),el('strong',n(counts[v])));
   buttons.set(v,cell);summary.append(cell);
  }
  area.append(title,summary,listing);
  const claims=report.claims.map((claim,i)=>({claim,index:i+1}));
  for(const v of verdicts)for(const {claim,index} of claims.filter(row=>row.claim.verdict===v)){
   const card=el('details',null,'ea-claim ea-'+v);
   card.dataset.verdict=v;
   card.dataset.claimIndex=String(index-1);
   const header=el('summary',null,'ea-heading');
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
   const matches=ctx.suggestions.byClaim.get(index-1);
   if(matches?.length){
    const links=el('div',null,'ea-claim-links');
    for(const {item,position} of matches){
     const link=action('',()=>ctx.openProposal(position),'ea-claim-link');
     link.dataset.proposalLink=String(position);
     link.setAttribute('aria-controls','ea-proposal-'+position);
     const title=el('bdi',display(ctx.tx(item.newQuestion?.name||item.title)));
     link.append(el('span',w('suggested')),title);
     item.labels.push(title);
     links.append(link);
    }
    card.append(links);
   }
   if(claim.question&&!(matches?.length&&v==='insufficient')){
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


 const bankDraftKey=(op,entry,id)=>op.id+':'+entry.at+':'+id;
 // Project the saved review for the list, claim links and workbook. The original
 // positions remain the approval keys even after editing, sorting or filtering.
 function pendingReview(entry,op,ctx,state){
  if(!Array.isArray(entry.report.proposals))return entry;
  const assignments=ctx.model.snapshot?.missions?.['alignment:general']?.assignments||[];
  const accepted=new Set(assignments.map(a=>a.proposalSource).filter(Boolean));
  // An explicit placement completes the suggestion even if other days are free.
  // Normal bank defaults on a day do not constitute an approval for this case.
  const assigned=new Set(assignments.filter(a=>a.section==='drive'&&Number.isInteger(a.day)).map(a=>a.id));
  const scheduled=id=>assigned.has(id)||state.proposalDrafts?.get(bankDraftKey(op,entry,id))?.done;
  const catalog=ctx.model.snapshot?.assessmentFreeze
   ?window.BAMCO_ASSESSMENT_RULES.context(ctx.model.snapshot).tests
   :window.BAMCO_DATA?.tests||[];
  const prefix=op.id+':'+Date.parse(entry.at)+':';
  const completed=new Set();
  const items=entry.report.proposals.map((item,position)=>{
   if(item?.questionId)return scheduled(item.questionId)?null:item;
   const d=item?.newQuestion;
   if(!d?.name||!d.vehicle||!Array.isArray(d.routeIds)||!Array.isArray(d.loadConditions))return null;
   const proposalSource=prefix+position;
   if(accepted.has(proposalSource)||state.proposalDrafts?.get(proposalSource)?.done)
    completed.add(item.newQuestion.name);
   const known=!ctx.readOnly&&catalog.find(t=>t.active!==false&&t.name===d.name&&t.cat===d.cat&&t.sub===d.sub);
   if(known){
    const id=known.meaningVersion?known.id+'~'+known.meaningVersion:known.id;
    if(scheduled(id)||completed.has(d.name))return null;
    return {...item,title:known.name,criterion:known.cat,subcriterion:known.sub,roadIds:known.routeIds,
     stationary:known.stationary,newQuestion:null,proposalSource:null,questionId:id};
   }
   return {...item,proposalSource};
  });
  // Legacy runs can contain several copies of the same draft, shown as one card.
  const proposals=items.filter(p=>p&&(p.questionId||!completed.has(p.newQuestion?.name)));
  return {...entry,report:{...entry.report,proposals}};
 }
 function proposalCards(entry,op,ctx,state){
  const fa=ctx.language==='fa',zh=ctx.language==='zh',l=(f,e,z)=>fa?f:zh?z:e,n=ctx.n;
  const display=window.BAMCO_ALIGNMENT_EVIDENCE.displayText(ctx.language,entry.tests,ctx.tx);
  const root=el('section',null,'ea-proposals');
  const proposalMap=new Map();
  function collect(key,item){
   const current=proposalMap.get(key);
   const indices=proposalClaims(item,entry.report.claims);
   if(current){
    current.claimIndexes=[...new Set([...current.claimIndexes,...indices])];
   }else proposalMap.set(key,{...item,claimIndexes:indices,labels:[]});
  }
  const saved=Array.isArray(entry.report.proposals)?entry.report.proposals:[];
  for(const item of saved){
   collect(item.questionId||'draft:'+item.newQuestion.name,item);
  }
  const proposals=[...proposalMap.values()].sort((a,b)=>Number(!!b.newQuestion)-Number(!!a.newQuestion));
  const byClaim=new Map();
  for(const [position,item] of proposals.entries()){
   for(const i of item.claimIndexes.sort((a,b)=>a-b)){
    if(!byClaim.has(i))byClaim.set(i,[]);
    byClaim.get(i).push({item,position});
   }
  }
  function claimTags(item){
   const tags=el('div',null,'ea-claim-tags');
   for(const i of item.claimIndexes){
    const tag=el('div',null,'ea-claim-tag');
    tag.dataset.proposalClaim=String(i);
    tag.append(el('span',l('بند ','Claim ','第 ')+n(i+1)+(zh?' 条':'')),
     el('bdi',display(entry.report.claims[i].quote),'report-user-text'));
    tags.append(tag);
   }
   return tags;
  }
  state.proposalDrafts??=new Map();
  const roadLabels={urban:l('شهری','Urban','城市'),rural:l('برون‌شهری','Interurban','城际'),hot:l('گرمسیری','Hot climate','高温'),mountain:l('کوهستانی','Mountain','山区'),offroad:l('خاکی / آفرود','Off-road','越野')};
  const roadIcons={
   urban:'M2 21h20M4 21V8h7v13M11 21V3h8v18M7 12h1m-1 4h1m6-9h2m-2 4h2m-2 4h2m-2 6v-2h2v2',
   rural:'M9 3 3 21M15 3l6 18M12 4v2m0 4v3m0 5v3M5 8h14',
   mountain:'M2 20 11 4l9 16H2ZM8 10l2 2 2-2 3 2M15 11l2-4 5 10',
   hot:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19',
   offroad:'M2 17l4-7h4l3-6 4 7h3l2 5M3 21c3-4 6-1 8-5s5-2 6-5M10 21c3-3 6-1 7-4l2-2M5 14h.1M8 16h.1M20 20h.1',
   stationary:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM10 17V7h3a3 3 0 1 1 0 6h-3',
   all:'M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM21 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM9 6h8a3 3 0 1 1 0 6H7a3 3 0 1 0 0 6h8',
   unknown:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.5 9.5a2.5 2.5 0 1 1 4 2Q12 12 12 14M12 17h.01'
  };
  function roadTags(ids,stationary=false,day=false,fallback=''){
   const tags=el('div',null,'ea-road-tags'),ns='http://www.w3.org/2000/svg';
   const labels={...roadLabels,stationary:l('ایستا','Stationary','静态'),all:l('همه مسیرها','All routes','所有路线'),unknown:l('نامشخص','Unknown','未指定')};
   const roads=new Set((Array.isArray(ids)?ids:[]).filter(id=>Object.hasOwn(labels,id)));
   if(stationary)roads.add('stationary');
   if(!roads.size&&day&&fallback){
    const type=String(fallback).trim();
    const aliases={'شهری':'urban','برون‌شهری':'rural','برون شهری':'rural','گرمسیری':'hot','کوهستانی':'mountain','خاکی':'offroad','آفرود':'offroad','خاکی / آفرود':'offroad','ایستا':'stationary'};
    if(Object.hasOwn(labels,type))roads.add(type);
    else if(Object.hasOwn(aliases,type))roads.add(aliases[type]);
    else labels.unknown=display(type)||labels.unknown;
   }
   if(!roads.size)roads.add(day?'unknown':'all');
   for(const id of roads){
    const tag=el('span'),icon=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    tag.dataset.road=id;
    icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
    path.setAttribute('d',roadIcons[id]);icon.append(path);
    tag.append(icon,el('bdi',labels[id]));tags.append(tag);
   }
   return tags;
  }
  function dayChoice(planned,option,checked){
   const label=el('label',null,'ea-day-choice'),input=el('input');
   input.type='checkbox';input.value=String(option.day);input.dataset.proposalDay=String(option.day);input.checked=checked;
   const occupied=!!(option.existing||option.answered),heading=el('span',null,'ea-day-heading');
   heading.append(input,el('b',l('روز ','Day ','第 ')+n(option.day)+(zh?' 天':'')));
   if(occupied){label.classList.add('is-existing');heading.append(el('em',l('موجود','Existing','已有')))}
   label.append(heading);
   if(planned.route)label.append(el('small',display(ctx.tx(planned.route))));
   label.append(roadTags(planned.roads||[planned.routeId],false,true,planned.road||planned.type));
   return {label,input,occupied};
  }
  const status=el('p',l('دریافت روزها…','Loading days…','正在加载日期…'),'ea-status');status.setAttribute('role','status');root.append(status);
  const live=()=>root.isConnected&&ctx.sameSession();
  // The reviewer can follow a link while the road programme is loading.
  // Carry that single navigation across a remount of this same review.
  function reveal(position){
   if(!live()||root.hidden)return;
   const card=root.querySelector('[data-proposal="'+position+'"]');
   if(!card){
    const item=proposals[position];
    state.jump={opinion:op.id,at:entry.at,key:item.proposalSource||item.questionId};
    status.tabIndex=-1;status.focus();
    return;
   }
   state.jump=null;
   if(card.matches('details'))card.open=true;
   card.focus({preventScroll:true});
   card.scrollIntoView({block:'start'});
  }
  async function load(){
   if(!proposals.length){paint([]);return}
   if(ctx.readOnly){paint(proposals.map(p=>({id:p.questionId,...p})));return}
   try{
    const ids=proposals.map(p=>p.questionId).filter(Boolean);
    const {data,error}=await window.BAMCO_PORTAL.rpc(ids.length>30?'bamco_alignment_context':'bamco_alignment_proposals',
     ids.length>30?{case_id:ctx.caseId}:{case_id:ctx.caseId,question_ids:ids});
    if(error||!Array.isArray(data?.bank))throw Error('load');
    if(live())paint(data.bank,data.days||[],data.canApprove===true&&data.active===true,data.section,data.vehicle,false,data.phaseCount);
   }catch{if(live()){
    // A programme lookup failure must not discard the saved proposal cards.
    paint(proposals.map(p=>({id:p.questionId,...p})),[],false,null,null,true);
    root.prepend(status);
    status.textContent=l('روزها دریافت نشد.','Could not load days.','无法加载日期。');root.append(action(l('تلاش دوباره','Retry','重试'),()=>{root.replaceChildren(status);load()}))}}
  }
  function paint(bank,days=[],canApprove=false,section,vehicle,offline=false,phaseCount=entry.report.phaseCount){
   root.replaceChildren();
   const config=ctx.model.snapshot?.config;
   const auto=section==='drive'&&config?.drivePlanVersion===2&&config.driveSettings&&!offline&&!ctx.readOnly;
   const planDays=new Set(auto&&config.driveApproved?(config.driveDays||[]).map(d=>d.day):[]);
   const availableDay=day=>Number.isInteger(day)&&(!auto||(planDays.has(day)&&day>(config.driveQuestionLock?.count||0)));
   // Use actual occurrences, including road-qualified IDs, instead of the
   // legacy bank's fixed-day list for automatically scheduled questions.
   const occupied=new Set();
   if(auto){
    for(const unit of ctx.model.units||[])if(unit.tab==='drive'){
     for(const key of unit.expected)occupied.add(key.split('@')[0]);
    }
    for(const [key,omitted] of Object.entries(ctx.model.snapshot.missions?.['excluded:general']||{})){
     if(omitted===true)occupied.add(key.split('@')[0]);
    }
   }
   for(const [index,p] of proposals.entries())root.append(renderCard(index,p));
   if(state.jump?.opinion===op.id&&state.jump.at===entry.at){
    const target=proposals.findIndex(p=>(p.proposalSource||p.questionId)===state.jump.key);
    state.jump=null;
    if(target>=0)reveal(target);
   }
   function renderCard(index,p){
    const key=p.proposalSource||bankDraftKey(op,entry,p.questionId);
    if(!state.proposalDrafts.has(key))state.proposalDrafts.set(key,{days:new Set(),requestId:crypto.randomUUID()});
    const draft=state.proposalDrafts.get(key),d=draft.edited||p.newQuestion;
    const validDraft=!!d&&section==='drive'&&vehicle&&['cls','body','power','gear','drive'].every(k=>d.vehicle[k]?.includes(vehicle[k]));
    const q=d&&!ctx.readOnly&&!offline?(validDraft?{...p,options:days.filter(day=>Number.isInteger(day.day)&&
     (!d.routeIds.length?d.stationary:day.roads?.some(r=>d.routeIds.includes(r)))).map(({day})=>({day}))}:null):
     ctx.readOnly||offline?p:bank.find(q=>q.id===p.questionId);
    const card=el(d?'section':'details',null,'ea-proposal');
    card.dataset.proposal=String(index);
    card.id='ea-proposal-'+index;card.tabIndex=-1;
    for(const label of p.labels)label.textContent=display(ctx.tx(d?.name||q?.title||p.title));
    const types=roadTags(d?.routeIds||q?.roadIds||p.roadIds,d?.stationary??q?.stationary??p.stationary);
    let preview,edit;
    if(d){
     card.classList.add('ea-new-proposal');
     preview=window.BAMCO_QUESTION_BANK.preview({...d,days:[...draft.days]},{language:ctx.language,phaseCount});
     preview.querySelector('.qb-condition-roads dd').replaceChildren(types);
     if(p.claimIndexes.length)preview.querySelector('.qb-card-intro h2').after(claimTags(p));
     // Only driving assessments have a day-assignment workflow for new tests.
     if((section||ctx.model.filter?.mode||'drive')!=='drive'){
      preview.querySelectorAll('.qb-placement,.qb-condition-days,.qb-review').forEach(node=>node.remove());
      card.append(preview);
      return card;
     }
     if(canApprove&&section==='drive'&&vehicle){
      edit=action(l('ویرایش سؤال','Edit question','编辑问题'),()=>{
       if(!live()||!card.isConnected||draft.pending||draft.done)return;
       window.BAMCO_QUESTION_BANK.editProposal(card,d,{language:ctx.language,vehicle,phaseCount,onApply(next){
        if(!live()||!card.isConnected||draft.pending||draft.done)return;
        // Keep corrections separate from the model output and the shared bank.
        // Remount this card only, intersecting its selection with the new roads.
        draft.edited=next;draft.requestId=crypto.randomUUID();draft.error='';
        const replacement=renderCard(index,p);
        card.replaceWith(replacement);
        replacement.querySelector('[data-proposal-edit]')?.focus({preventScroll:true});
       }});
      },'ea-edit-question');
      edit.dataset.proposalEdit='';
      preview.querySelector('.qb-card-intro').append(edit);
     }
     if(draft.edited)preview.querySelector('.qb-proposed').textContent=l('سؤال جدید · ویرایش‌شده','New question · Edited','新问题 · 已编辑');
     card.append(preview);
    }else{
     card.open=draft.expanded??(index===0);
     card.addEventListener('toggle',()=>{if(card.isConnected)draft.expanded=card.open});
     const head=el('summary',null,'ea-proposal-head'),names=el('div');
     names.append(el('small',[q?.criterion||p.criterion,q?.subcriterion||p.subcriterion].filter(Boolean).map(display).join(' / ')),
      el('h4',display(ctx.tx(q?.title||p.title))));
     if(p.claimIndexes.length)names.append(claimTags(p));
     names.append(types);
     head.append(el('span',n(index+1),'ea-proposal-number'),names);card.append(head);
    }
    const options=(q?.options||[]).filter(o=>availableDay(o.day)).map(o=>
     auto&&!d&&occupied.has('drive:'+o.day+':'+q.id)?{...o,existing:true}:o);
    const available=options.filter(o=>!o.existing&&!o.answered),allowed=new Set(available.map(o=>o.day));
    if(!offline&&!ctx.readOnly)for(const day of draft.days)if(!allowed.has(day))draft.days.delete(day);
    const fields=el('fieldset',null,'ea-day-picker');fields.append(el('legend',l('روزهای نمایش سؤال','Question days','显示日期')));
    const grid=el('div',null,'ea-day-grid'),inputs=[];
    for(const option of options){
     const planned=days.find(d=>d.day===option.day)||p.days?.find(d=>d.day===option.day)||{};
     const {label,input,occupied}=dayChoice(planned,option,draft.days.has(option.day));
     input.onchange=()=>{if(input.checked)draft.days.add(option.day);else draft.days.delete(option.day);draft.requestId=crypto.randomUUID();draft.error='';update()};
     grid.append(label);inputs.push({input,occupied});
    }
    fields.append(grid);card.append(fields);
    const footer=el('div',null,'ea-proposal-footer'),count=el('span',null,'ea-selected-days');
    const selectAll=action(l('انتخاب همه','Select all','全选'),()=>{available.forEach(o=>draft.days.add(o.day));draft.requestId=crypto.randomUUID();update()},'ea-select-days');
    const button=action(d?l('تأیید و ثبت در بانک و روزها','Add to bank and days','添加至题库及日期'):l('تأیید و افزودن','Confirm and add','确认添加'),submit,'primary');button.dataset.proposalApprove='';
    const message=el('p',null,'ea-proposal-status');message.setAttribute('role','status');
    footer.append(count);if(canApprove&&available.length)footer.append(selectAll,button);
    card.append(footer,message);update();
    return card;
    function update(){
     if(edit)edit.disabled=!!(draft.pending||draft.done);
     for(const {input,occupied} of inputs){input.disabled=!canApprove||occupied||draft.pending||draft.done;input.checked=draft.days.has(Number(input.value))}
     preview?.updateDays(draft.days);
     count.textContent=draft.days.size?n(draft.days.size)+' '+l('روز انتخاب‌شده','days selected','个已选日期'):'';
     button.disabled=!canApprove||draft.pending||draft.done||!draft.days.size;selectAll.disabled=!!(draft.pending||draft.done);
     message.textContent=draft.done?l('به فهرست سؤالات اضافه شد.','Added to the question list.','已添加至问题列表。'):draft.pending?l('در حال ثبت…','Saving…','正在保存…'):draft.error||(!q?l('سؤال تغییر کرده؛ تحلیل مجدد.','Question changed; run again.','问题已更改，请重新分析。'):!options.length?l('روز سازگار وجود ندارد.','No matching day.','无匹配日期。'):'');
    }
    async function submit(){
     if(button.disabled||!live()||!card.isConnected||draft.pending||draft.done)return;
     draft.pending=true;draft.error='';update();
     try{
      await window.BAMCO_CASES.approveSuggestion({caseId:ctx.caseId,requestId:draft.requestId,opinionId:op.id,opinionRevision:op.revision,
       ...(d?{newQuestion:d,proposalSource:p.proposalSource}:{questionId:q.id,questionVersion:q.version||q.questionVersion}),days:[...draft.days].sort((a,b)=>a-b),confirmed:true});
      draft.done=true;
     }catch(error){draft.error=({
       duplicate_question:l('این عنوان در بانک موجود است. عنوان را بررسی کنید.','This title is already in the bank. Check the title.','题库中已有此标题，请检查。'),
       proposal_accepted:l('این پیشنهاد قبلا ثبت شده است.','This suggestion was already approved.','此建议已确认。'),
       invalid_question:l('مشخصات سؤال کامل نیست.','Incomplete question.','问题信息不完整。'),
       vehicle_mismatch:l('مشخصات خودرو تغییر کرده است.','Vehicle details changed.','车辆信息已更改。'),
       slot_unavailable:l('برنامه روزها تغییر کرده است.','Day schedule changed.','日期安排已更改。')
      })[error.message]||l('ثبت نشد. روزها را تازه‌سازی کنید.','Not saved; refresh the days.','未保存，请刷新日期。')}
     finally{
      draft.pending=false;
      if(draft.done&&ctx.sameSession()&&state.selectedId===op.id)state.repaint?.();
      else if(card.isConnected)update();
      else if(ctx.sameSession()&&state.pane==='questions')state.repaint?.();
     }
    }
   }
   if(!proposals.length)root.append(el('p',l('پیشنهادی وجود ندارد.','No suggestions.','暂无建议。'),'ea-empty'));
  }
  queueMicrotask(load);return {root,byClaim,reveal,count:proposals.length};
 }
 // Resolve a review by opinion and assessment scope, independently of the active tab.
 function latestReview(op,mode,caseId,saved,temporary){
  const candidates=['fa','en','zh'].flatMap(locale=>{
   const key=[mode,locale,op.id].join(':');
   return [temporary.get(key),saved[key]];
  }).filter(item=>item&&item.caseId===caseId);
  candidates.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  for(const item of candidates){
   const value=restore(item);
   if(value)return {...value,edited:item.opinionVersion!==opinionVersion(op),temporary:temporary.get([mode,item.language,op.id].join(':'))===item};
  }
  return null;
 }
 function reviewStamp(language,prompt,evidence){
  const rules=prompt.split(/\n\nشیوه[\u0654]? نمایش نتیجه\n/)[0].replace(/ ارزیاب(?=»| درباره یک ضعف| بنویس)/g,' خبره');
  return fingerprint([language,rules,evidence]);
 }
 function appendReport(ctx){
  const showPart=ctx.showPart||(()=>true);
  const {language,model,view,opinions,saved,caseId,heading,grid,t,tx,n,date,prompt}=ctx;
  const locale=language==='fa'?0:language==='zh'?2:1;
  const l=(...a)=>a[locale],w=k=>words[k][locale],join=a=>a.filter(Boolean).join(' · ');
  const state=states.get(view)||{temporary:new Map()};
  const evidence=window.BAMCO_ALIGNMENT_EVIDENCE.build(model);
  const statement=l('گزاره ارزیاب','Evaluator statement','评估员陈述');
  const facts=(label,rows)=>grid([label,l('شرح','Details','详情')],rows,[25,75],{proseColumn:1});
  if(!opinions.length)grid([t('opinions')],[[w('empty')]]);
  for(const [index,op] of opinions.entries()){
   heading(join([n(index+1),tx(op.author),date(op.created_at)]));
   const previous=latestReview(op,evidence.mode,caseId,saved,state.temporary);
   if(!previous){
    grid([w('heading')],[[l('برای این نظر نتیجه معتبر تطبیق در دسترس نیست.','No verified review is available for this opinion.','此意见暂无有效核对结果。')]]);
    continue;
   }
   const {refs,edited,temporary}=previous;
   const entry=pendingReview(previous.entry,op,ctx,state),report=entry.report;
   const show=window.BAMCO_ALIGNMENT_EVIDENCE.displayText(language,entry.tests,tx);
   const stale=prompt?entry.stamp!==reviewStamp(entry.language,prompt,evidence):null;
   const warnings=[edited&&w('edited'),stale&&w('stale'),stale===null&&l('به‌روز بودن تحلیل تأیید نشد.','Review freshness could not be verified.','无法确认核对结果是否为最新。'),
    entry.provisional&&w('provisional'),temporary&&w('temporary'),report.issues?.claims&&w('verification'),report.issues?.omissions&&w('skippedWeakness')].filter(Boolean);
   grid([t('lastAnalysis')],[[join([date(entry.at),entry.source])],...warnings.map(s=>[s])]);
   grid([w('total'),...verdicts.map(w)],[[n(report.claims.length),...verdicts.map(v=>n(report.claims.filter(c=>c.verdict===v).length))]]);
   function citations(sides){
    if(!showPart('evidence'))return;
    for(const [test,rows] of evidenceGroups(refs,sides)){
     const values=rows.map(({obs})=>obs.score).filter(Number.isFinite);
     const stats=values.length>1?join([w('mean')+' '+n(values.reduce((a,b)=>a+b,0)/values.length,2),w('min')+' '+n(Math.min(...values)),w('max')+' '+n(Math.max(...values))]):'';
     grid([t('criterion'),t('test')],[[join([t(test.section),tx(test.criterion),tx(test.subcriterion)]),[tx(test.title),stats].filter(Boolean).join('\n')]],[33,67]);
     grid([w('evidence'),w('day')+' / '+w('phase'),w('score'),w('noteTitle')],rows.map(({obs,side})=>[
      w(side),join([obs.day&&(language==='zh'?'第'+n(obs.day)+'天':w('day')+' '+n(obs.day)),obs.phase&&(language==='zh'?'第'+n(obs.phase)+'阶段':w('phase')+' '+n(obs.phase)),obs.checkpoint&&show(n(obs.checkpoint)+'%'),obs.road&&tx(obs.road)])||'—',
      obs.score==null?w('note'):n(obs.score),obs.note?show(obs.note):'—'
     ]),[20,23,12,45],{proseColumn:3});
    }
   }
   if(showPart('claims'))report.claims.forEach((claim,i)=>{
    const rows=[[statement,show(claim.quote)],[t('reasoning'),show(claim.reason)]];
    if(claim.question)rows.push([w('follow'),show(claim.question)]);
    facts(n(i+1)+' · '+w(claim.verdict),rows);
    citations([['yes',claim.supports],['no',claim.opposes]]);
   });
   if(showPart('omitted')){
   heading(w('omitted')+' · '+n(report.omissions.length));
   grid([w('omittedHelp')],report.omissions.length?report.omissions.map((o,i)=>[n(i+1)+' · '+show(o.reason)]):[[t('none')]]);
   report.omissions.forEach((o,i)=>{if(o.refs.length){heading(w('evidence')+' · '+n(i+1));citations([['evidence',o.refs]])}});
   }
   if(!showPart('proposals'))continue;
   const proposals=report.proposals||[],bank=window.BAMCO_QUESTION_BANK;
   heading(w('suggested')+' · '+n(proposals.length));
   if(!proposals.length)grid([w('suggested')],[[t('none')]]);
   proposals.forEach((p,i)=>{
    const d=p.newQuestion,idx=proposalClaims(p,report.claims);
    const roads=[...(d?.routeIds||p.roadIds||[])];
    if(d?.stationary||p.stationary)roads.push('stationary');
    const days=(p.options?.length?p.options:p.days||[]).filter(o=>!o.answered&&!o.existing&&Number.isInteger(o.day));
    const rows=[[w('suggested'),tx(d?.name||p.title)],[statement,idx.length?idx.map(j=>n(j+1)+' · '+show(report.claims[j].quote)).join('\n'):show(p.quote)],
     [t('criterion'),join([tx(d?.cat||p.criterion),tx(d?.sub||p.subcriterion)])],
     [l('روش آزمون','Test procedure','测试方法'),tx(d?.profile||p.profile)],[l('روش سنجش','Measurement','测量方法'),tx(d?.measure||p.method)],
     [t('route'),join(roads.map(r=>bank?.routeNames?.[r]?.[locale]||r))],
     [l('روزهای قابل انتخاب در زمان تحلیل','Available days at review','核对时可选日期'),join(days.map(o=>n(o.day)))||'—']];
    if(d){
     rows.push([l('حالت بار','Load','载荷'),join((d.loadConditions||[]).map(tx))]);
     const labels=[['رده','Class','车辆类别'],['بدنه','Body','车身'],['قوای محرکه','Powertrain','动力系统'],['گیربکس','Transmission','变速箱'],['سیستم محرک','Drive system','驱动系统']];
     ['cls','body','power','gear','drive'].forEach((key,j)=>rows.push([l(...labels[j]),join((d.vehicle[key]||[]).map(v=>language==='zh'?(bank?.captions?.[v]?.[2]||tx(v)):v))]));
     rows.push([l('تناوب در دوام','Durability frequency','耐久测试频率'),bank?.frequency?.({...d,alignmentOnly:true},report.phaseCount,language)]);
    }
    facts(n(i+1)+' · '+(d?l('سؤال جدید','New question','新问题'):l('بانک سؤالات','Question bank','题库')),rows.filter(r=>r[1]));
   });
  }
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
  let state=states.get(view);
  if(!state){
   state={temporary:new Map(),pane:'findings',message:''};
   states.set(view,state);
  }
  // Prompt loading, switching dashboard tabs and live updates can remount this
  // panel. Reuse an in-flight list read and paint the last verified list now.
  let entries=ctx.verifiedEntries||state.entries;
  if(!ctx.verifiedEntries){
   const loading=state.loading??=get().finally(()=>{state.loading=null});
   if(!entries){
    try{entries=await loading}catch{
     if(live()){status.textContent=w('failure');status.after(action(w('retry'),()=>mount(host,ctx)))}
     return;
    }
   }else{
    loading.then(fresh=>{
     if(live()&&JSON.stringify(fresh)!==JSON.stringify(entries))mount(host,{...ctx,verifiedEntries:fresh});
    },()=>{
     if(live()){
      run.disabled=true;
      status.textContent=w('failure');
      status.after(action(w('retry'),()=>mount(host,ctx)));
     }
    });
   }
  }
  if(!live())return;
  if(!entries.length){states.delete(view);status.textContent=w('empty');return}
  state.entries=entries;
  const evidence=window.BAMCO_ALIGNMENT_EVIDENCE.build(ctx.model);
  const stamp=ctx.bankPrompt?reviewStamp(language,host.querySelector('#rdAlignmentPrompt').value,evidence):state.stamp||'';
  if(ctx.bankPrompt)state.stamp=stamp;
  const keys=entries.map(opinionKey);
  const storageKey=op=>[evidence.mode,language,op.id].join(':');
  const reviewFor=op=>latestReview(op,evidence.mode,caseId,ctx.reviews(),state.temporary);
  if(state.selectedId&&entries.some(o=>o.id===state.selectedId))state.selected=keys[entries.findIndex(o=>o.id===state.selectedId)];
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
  state.selectedId=entries[keys.indexOf(state.selected)].id;
  const refs=references(evidence),scores=[...refs.values()].filter(r=>r.obs.score!=null);

  const select=el('select'); select.setAttribute('aria-label',w('choose'));
  const date=new Intl.DateTimeFormat(language==='fa'?'fa-IR':language,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'});
  entries.forEach((op,i)=>{
   const label=ctx.tx(op.author)+' · '+date.format(new Date(op.created_at));
   const opt=el('option',label);opt.value=String(i);select.append(opt);
  });
  if(entries.length>1)commands.insertBefore(select,run);
  run.onclick=start;run.title=w('info')+(readOnly?' '+w('temporary'):'');run.setAttribute('aria-describedby','ea-info');
  const info=el('span',run.title);info.id='ea-info';info.hidden=true;
  const output=el('div');
  footer.replaceChildren(info,status,output);
  select.onchange=()=>{state.selected=keys[select.selectedIndex];state.selectedId=entries[select.selectedIndex].id;state.message='';paint()};
  function paint(){
   if(!live()||states.get(view)!==state)return;
   const index=keys.indexOf(state.selected);
   if(index<0)return;
   select.selectedIndex=index;select.disabled=!!state.pending;
   const previous=reviewFor(entries[index]);
   run.textContent=previous?w('repeat'):t('send');
   run.disabled=!!state.pending||!ctx.bankPrompt;
   run.setAttribute('aria-busy',String(!!state.pending));
   status.textContent=state.pending?w('busy'):state.message?(words[state.message]?w(state.message):t(state.message)):!scores.length?w('noScore'):'';
   output.replaceChildren();
   if(previous){
    const entry=pendingReview(previous.entry,entries[index],ctx,state),savedRefs=previous.refs;
    const op=entries[index],stale=previous.edited?w('edited'):ctx.bankPrompt&&entry.stamp!==stamp?w('stale'):'';
    const issues=entry.report.issues;
    const notice=[issues?.claims&&w('verification'),issues?.omissions&&w('skippedWeakness')].filter(Boolean).join(' ');
    output.append(ctx.reviewCaption('alignment',entry,{
     stale,notice,author:ctx.tx(op.author),opinionAt:date.format(new Date(op.created_at))
    }));
    if(stale)output.append(el('p',stale,'ea-stale'));
    if(notice)output.append(el('p',notice,'ea-stale ea-verification'));
    if(readOnly&&previous.temporary)output.append(el('p',w('temporary'),'ea-stale'));
    const display=window.BAMCO_ALIGNMENT_EVIDENCE.displayText(language,entry.tests,ctx.tx);
    const tabs=el('div',null,'ea-view-tabs');tabs.setAttribute('role','tablist');
    const panes=el('div',null,'ea-view-panes');
    const suggestions=proposalCards(entry,op,previous.edited?{...ctx,readOnly:true}:ctx,state);
    const findings=results(entry.report,savedRefs,{...ctx,w,display,tx:value=>display(ctx.tx(value)),provisional:entry.provisional,
     suggestions,openProposal(position){switchPane('questions');suggestions.reveal(position)}});
    const names=language==='fa'?['تطبیق نظر','سؤال‌های پیشنهادی']:language==='zh'?['意见核对','建议问题']:['Opinion review','Suggested questions'];
    const list=[['findings',findings,names[0],entry.report.claims.length],['questions',suggestions.root,names[1],suggestions.count]];
    const controls=[];
    function switchPane(key){
     state.pane=key;
     if(key!=='questions'||state.jump?.opinion!==op.id||state.jump?.at!==entry.at)state.jump=null;
     for(const [id,panel] of list)panel.hidden=id!==key;
     for(const b of controls){b.setAttribute('aria-selected',String(b.dataset.alignmentPane===key));b.tabIndex=b.dataset.alignmentPane===key?0:-1}
    }
    for(const [key,panel,label,count] of list){const b=action('',()=>switchPane(key),'ea-view-tab');b.dataset.alignmentPane=key;b.id='ea-tab-'+key;b.setAttribute('role','tab');b.setAttribute('aria-controls','ea-pane-'+key);b.append(el('span',label),el('b',ctx.n(count)));controls.push(b);tabs.append(b);panel.id='ea-pane-'+key;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',b.id);panes.append(panel)}
    tabs.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const index=e.key==='Home'?0:e.key==='End'?1:state.pane==='findings'?1:0;switchPane(list[index][0]);controls[index].focus()};
    switchPane(state.pane);output.append(tabs,panes);
   }
  }
  state.repaint=paint;
  async function start(){
   if(!live()||state.pending||!ctx.bankPrompt||states.get(view)!==state||run.disabled)return;
   const selected=state.selected,op=entries[keys.indexOf(selected)],opinion=op.body;
   const payload=JSON.stringify({caseId,opinion,language,evidence,completion:true,bankPromptId:ctx.bankPrompt?.id});
   if(new Blob([payload]).size>1500000){state.message='analysisLarge';paint();return}
   state.pending=true;state.message='';paint();
   try{
    const token=await window.BAMCO_PORTAL.token();
    if(!sameSession()||states.get(view)!==state)return;
    const response=await fetch(window.BAMCO_PORTAL.functionURL?.(endpoint)||endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
     body:payload,signal:AbortSignal.timeout(155000)});
    const data=await response.json();
    if(data.error==='invalid_model_response'){
     if(data.reason==='coverage')throw Error('coverage');
     if(data.reason==='quote')throw Error('quote_mismatch');
     if(data.reason==='citation'||data.reason==='unscored')throw Error('citation_mismatch');
    }
    if(!response.ok||!data.ok)throw Error(data.openaiCode||data.error||'analysisFailed');
    if(!valid(data.report,refs))throw Error('invalid_model_response');
    if(data.report.coverageVersion===2&&!completeCoverage(data.report))throw Error('coverage');
    if(!sameSession()||states.get(view)!==state)return;
    const updated=await get();
    if(!updated.some(op=>opinionKey(op)===selected))throw Error('opinion_changed');
    if(!sameSession()||states.get(view)!==state)return;
    const key=storageKey(op);
    const entry={caseId,language,opinionVersion:opinionVersion(op),stamp,at:new Date().toISOString(),
     provisional:evidence.provisional,report:data.report,tests:citedTests(data.report,refs)};
    if(readOnly)state.temporary.set(key,entry);
    else await ctx.saveReview(key,entry);
   }catch(error){
    const code=error.name==='TimeoutError'?'openai_timeout':error.message;
    state.message=({payload_too_large:'analysisLarge',insufficient_quota:'apiQuota',openai_key_missing:'apiMissing',
     openai_timeout:'apiTimeout',opinion_changed:'changed',incomplete_response:'incomplete',
     coverage:'failedCoverage',quote_mismatch:'failedQuote',citation_mismatch:'failedEvidence',invalid_model_response:'failedCheck'})[code]||'analysisFailed';
    if(['prompt_changed','no_active_prompt','prompt_bank_unavailable'].includes(code)&&live()){state.message='promptChanged';await ctx.onPromptChanged?.();return}
    if(code==='opinion_changed'&&live()){state.entries=null;return mount(host,{...ctx,verifiedEntries:null})}
   }finally{
    state.pending=false;state.repaint();
   }
  }
  paint();
 }
 window.BAMCO_ALIGNMENT={mount,appendReport};
})();
