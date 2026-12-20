(() => {
 'use strict';
 const endpoint='https://cwpfzvcwuiawjtvsnpkq.supabase.co/functions/v1/expert-alignment';
 const states=new WeakMap();
 const verdicts=['conflict','partial','insufficient','aligned'];
 const words={
  scope:['مبنای بررسی، نمرات فعلی همین پرونده است. هویت ثبت‌کنندهٔ هر نمره مشخص نیست.','This check uses the current case scores. Individual scorers are not identified.','核对当前档案中的评分，无法确认各项评分人的身份。'],
  choose:['انتخاب نظر نهایی','Select a final opinion','选择最终意见'],
  empty:['هنوز نظر نهایی خبره برای این پرونده ثبت نشده است.','This case has no final expert opinion yet.','当前档案暂无专家最终意见。'],
  noScore:['هنوز نمره‌ای برای تطبیق در این بخش ثبت نشده است.','This section has no recorded scores to compare.','当前模块尚无可供核对的评分。'],
  provisional:['ارزیابی هنوز کامل نشده است.','Assessment in progress.','评估尚未完成。'],
  failure:['دریافت نظر خبره ممکن نشد.','Could not load the expert opinion.','无法加载专家意见。'],
  changed:['نظر یا نمرات تغییر کرده است. بررسی را دوباره اجرا کنید.','The opinion or scores changed. Run a new check.','意见或评分有更新，请重新核对。'],
  failedCheck:['امکان تأیید شواهد پاسخ نبود. بررسی را دوباره اجرا کنید.','The evidence in the response could not be verified. Please retry.','无法核实答复中的证据，请重试。'],
  loading:['در حال دریافت نظرها…','Loading opinions…','正在加载意见…'],
  start:['شروع تطبیق با هوش مصنوعی','Check with AI','开始智能核对'],
  repeat:['تطبیق دوباره','Run again','重新核对'],
  busy:['در حال بررسی بندهای نظر و نمرات مرتبط…','Checking each claim against the scores…','正在逐条核对意见与评分…'],
  scored:['نمرهٔ ثبت‌شده','recorded scores','条评分'],
  tests:['آزمون نمره‌دار','scored tests','项已评分测试'],
  info:['با شروع بررسی، متن نظر انتخابی، نمرات، مشخصات آزمون‌ها و یادداشت‌های آن‌ها برای تحلیل به OpenAI ارسال می‌شود. نتیجه فقط در همین نشست نمایش داده می‌شود.','Starting the check sends this opinion, scores, test details and notes to OpenAI. Results are shown only in this session.','开始后，会将所选意见、评分、测试信息及备注发送至 OpenAI。核对结果仅在本次会话中显示。'],
  prompt:['مشاهدهٔ پرامپت تطبیق','View alignment prompt (Persian)','查看核对提示词（波斯语）'],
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
  follow:['پرسش از خبره','Ask the expert','向专家提问'],
  omitted:['ضعف‌های ذکرنشده در این نظر','Weaknesses not mentioned in this opinion','该意见未提及的弱项'],
  omittedHelp:['ذکر نشدن یک ضعف به‌تنهایی مغایرت محسوب نمی‌شود.','Omissions do not count as contradictions.','未提及的弱项不计入冲突。'],
  phase:['فاز','Phase','阶段'],day:['روز','Day','天'],note:['بدون نمره','Unrated','未评分'],
  score:['نمره','Score','评分'],avg:['میانگین آزمون','Test mean','测试平均分'],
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
 const opinionKey=op=>JSON.stringify([op.created_at,op.author,op.body]);
 function references(evidence){
  const lookup=new Map();
  for(const test of evidence.tests)test.observations.forEach((obs,i)=>lookup.set(test.id+'.'+(i+1),{test,obs}));
  return lookup;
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
 function results(report,refs,{w,n,tx,t}){
  const area=el('section',null,'ea-results');
  const counts=Object.fromEntries(verdicts.map(v=>[v,report.claims.filter(c=>c.verdict===v).length]));
  const overall=counts.conflict?'conflicts':counts.partial?'mixed':counts.insufficient?(counts.aligned?'unconfirmed':'none'):'agrees';
  const summary=el('div',null,'ea-counts');
  for(const v of verdicts){
   const cell=el('div',null,'ea-'+v);
   cell.append(el('strong',n(counts[v])),el('span',w(v))); summary.append(cell);
  }
  area.append(el('h3',w(overall)),summary);
  function proof(card,ids,key){
   if(!ids.length)return;
   const box=el('div',null,'ea-proof ea-'+key);
   if(key)box.append(el('b',w(key)));
   const groups=new Map();
   for(const id of ids){
    const {test,obs}=refs.get(id);
    if(!groups.has(test))groups.set(test,[]);
    groups.get(test).push(obs);
   }
   for(const [test,observations] of groups){
    const item=el('div',null,'ea-test');
    item.append(el('small',[t(test.section),tx(test.criterion),tx(test.subcriterion)].filter(Boolean).join(' · ')),
     el('strong',tx(test.title)));
    const scores=el('div',null,'ea-scores');
    for(const obs of observations){
     const label=[obs.day&&w('day')+' '+n(obs.day),obs.phase&&w('phase')+' '+n(obs.phase),
       obs.checkpoint&&n(obs.checkpoint)+'%',obs.road&&tx(obs.road),
       obs.score==null?w('note'):w('score')+' '+n(obs.score,2)].filter(Boolean).join(' · ');
     const line=el('div');line.append(el('bdi',label));
     if(obs.note)line.append(el('span',obs.note,'report-user-text'));
     scores.append(line);
    }
    item.append(scores);
    if(test.observations.filter(o=>Number.isFinite(o.score)).length>1)
     item.append(el('small',w('avg')+' '+n(test.mean,2)));
    box.append(item);
   }
   card.append(box);
  }
  for(const v of verdicts)for(const claim of report.claims.filter(c=>c.verdict===v)){
   const card=el('article',null,'ea-claim ea-'+v);
   card.dataset.verdict=v;
   const header=el('div',null,'ea-heading');
   header.append(el('span',w(v),'ea-verdict'),el('bdi','«'+claim.quote+'»','report-user-text'));
   card.append(header,el('p',claim.reason));
   if(v==='conflict')proof(card,claim.opposes,'no');
   proof(card,claim.supports,'yes');
   if(v!=='conflict')proof(card,claim.opposes,'no');
   if(claim.question){
    const q=el('div',null,'ea-question');
    q.append(el('b',w('follow')),el('span',claim.question));card.append(q);
   }
   area.append(card);
  }
  if(report.omissions.length){
   const other=el('details',null,'ea-other');
   other.append(el('summary',w('omitted')+' ('+n(report.omissions.length)+')'),el('p',w('omittedHelp')));
   for(const o of report.omissions){
    const item=el('article',null,'ea-claim');item.append(el('p',o.reason));proof(item,o.refs,'');other.append(item);
   }
   area.append(other);
  }
  return area;
 }
 async function mount(host,ctx){
  const {view,caseId,language,active,t,n}=ctx;
  const w=k=>words[k][language==='fa'?0:language==='zh'?2:1];
  const live=()=>host.isConnected&&active();
  const status=el('p',w('loading'),'ea-status');status.setAttribute('role','status');
  const prompt=el('details',null,'ea-prompt');
  const copy=el('div',document.getElementById('expertAlignmentPrompt')?.content.textContent,'report-user-text');
  copy.dir='rtl';copy.lang='fa';prompt.append(el('summary',w('prompt')),copy);
  host.replaceChildren(status,prompt);
  const get=()=>window.BAMCO_EXPERT_OPINIONS.forReport(caseId);
  let entries;
  try{entries=await get()}catch{
   if(live()){status.textContent=w('failure');status.after(action(w('retry'),()=>mount(host,ctx)))}
   return;
  }
  if(!live())return;
  if(!entries.length){states.delete(view);status.textContent=w('empty');return}
  const evidence=window.BAMCO_ALIGNMENT_EVIDENCE.build(ctx.model);
  const stamp=JSON.stringify([language,evidence]);
  let state=states.get(view);
  if(!state||state.stamp!==stamp){
   state={stamp,results:new Map(),selected:state?.selected,message:state?'changed':''};
   states.set(view,state);
  }
  const keys=entries.map(opinionKey);
  for(const key of state.results.keys())if(!keys.includes(key))state.results.delete(key);
  if(!keys.includes(state.selected))state.selected=keys[0];
  const refs=references(evidence),scores=[...refs.values()].filter(r=>r.obs.score!=null);
  const tests=new Set(scores.map(r=>r.test)).size;
  const details=el('div',null,'ea-input');
  const select=el('select'); select.setAttribute('aria-label',w('choose'));
  const date=new Intl.DateTimeFormat(language==='fa'?'fa-IR':language,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'});
  entries.forEach((op,i)=>{
   const label=op.author+' · '+date.format(new Date(op.created_at));
   const opt=el('option',label);opt.value=String(i);select.append(opt);
  });
  const body=el('div',null,'ea-body report-user-text');body.dir='auto';
  const meta=el('div',null,'ea-meta');
  const context=[t(evidence.mode),n(tests)+' '+w('tests'),n(scores.length)+' '+w('scored')];
  if(evidence.provisional)context.push(w('provisional'));
  meta.append(el('span',context.join('  ·  ')));
  details.append(entries.length===1?el('strong',select.options[0].textContent):select,body);
  const run=action(w('start'),start,'primary');run.dataset.alignmentRun='';
  const commands=el('div',null,'ea-actions');
  commands.append(run,meta);
  const output=el('div');
  host.replaceChildren(el('p',w('scope'),'ea-scope'),details,commands,status,el('small',w('info'),'ea-info'),prompt,output);
  select.onchange=()=>{state.selected=keys[select.selectedIndex];state.message='';paint()};
  function paint(){
   if(!live()||states.get(view)!==state)return;
   const index=keys.indexOf(state.selected);
   if(index<0)return;
   select.selectedIndex=index;select.disabled=!!state.pending;
   body.textContent=entries[index].body;
   const report=state.results.get(state.selected);
   run.disabled=!!state.pending||!scores.length;
   run.textContent=w(state.pending?'busy':report?'repeat':'start');
   status.textContent=!scores.length?w('noScore'):state.message?(words[state.message]?w(state.message):t(state.message)):'';
   output.replaceChildren();
   if(report)output.append(results(report,refs,{...ctx,w}));
  }
  state.repaint=paint;
  async function start(){
   if(!live()||state.pending||!scores.length||states.get(view)!==state)return;
   const selected=state.selected,opinion=entries[keys.indexOf(selected)].body;
   const payload=JSON.stringify({caseId,opinion,language,evidence});
   if(new Blob([payload]).size>1500000){state.message='analysisLarge';paint();return}
   state.pending=true;state.message='';state.results.delete(selected);paint();
   try{
    const token=await window.BAMCO_PORTAL.token();
    if(!active()||states.get(view)!==state)return;
    const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
     body:payload,signal:AbortSignal.timeout(155000)});
    const data=await response.json();
    if(!response.ok||!data.ok)throw Error(data.openaiCode||data.error||'analysisFailed');
    if(!valid(data.report,refs))throw Error('invalid_model_response');
    if(!active()||states.get(view)!==state)return;
    const updated=await get();
    if(!updated.some(op=>opinionKey(op)===selected))throw Error('opinion_changed');
    if(active()&&states.get(view)===state)state.results.set(selected,data.report);
   }catch(error){
    const code=error.name==='TimeoutError'?'openai_timeout':error.message;
    state.message=({payload_too_large:'analysisLarge',insufficient_quota:'apiQuota',openai_key_missing:'apiMissing',
     openai_timeout:'apiTimeout',opinion_changed:'changed',invalid_model_response:'failedCheck'})[code]||'analysisFailed';
    if(code==='opinion_changed'&&live())return mount(host,ctx);
   }finally{
    state.pending=false;state.repaint();
   }
  }
  paint();
 }
 window.BAMCO_ALIGNMENT={mount};
})();
