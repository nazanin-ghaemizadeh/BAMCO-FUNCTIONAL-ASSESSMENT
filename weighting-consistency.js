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
function mount(host,options){
  const {rows,li,groupTitle,items,review:edit,canReview}=options;
  const t=(fa,en,zh)=>[fa,en,zh][li],locale=['fa-IR','en-GB','zh-CN'][li];
  const num=n=>Number(n).toLocaleString(locale,{maximumFractionDigits:4});
  const rate=n=>n===null?'—':Number(n*100).toLocaleString(locale,{maximumFractionDigits:2})+t('٪','%','%');
  const count=(a,b)=>t(num(a)+' از '+num(b),num(a)+' of '+num(b),num(a)+' / '+num(b));
  const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node};
  const button=(label,fn,cls='cc-button')=>{const node=el('button',label,cls);node.type='button';node.onclick=fn;return node};
  const fold=(label,cls='cc-fold')=>{const node=el('details',null,cls);node.append(el('summary',label));return node};
  const names=row=>row.name||t('بدون نام','Unnamed','未命名');
  const groups=Array.from({length:items(0).length+1},(_,g)=>({names:items(g),title:groupTitle(g)}));
  const experts=rows.filter(row=>!row.is_example).map(row=>({...row,sections:groups.map((group,g)=>analyze(row.forms?.[g],group.names.length))}));
  const tones=['gold','silver','bronze'],medals=['🥇','🥈','🥉'];
  let currentIndices=[],currentRows=[],scopeTitle='',returnFocus=null;
  const table=(head,rows)=>{
    const scroll=el('div',null,'bw-table'),table=el('table'),h=table.createTHead().insertRow();
    head.forEach(label=>{const cell=el('th',label);cell.scope='col';h.append(cell)});
    const body=table.createTBody();rows.forEach(values=>{const row=body.insertRow();values.forEach(value=>{const cell=row.insertCell();if(value instanceof Node)cell.append(value);else cell.textContent=value})});
    scroll.append(table);return scroll;
  };
  const statusFor=row=>!row.eligible?{tone:'muted',text:row.completed?t('هنوز کامل نشده','Still in progress','尚未完成'):t('شروع نشده','Not started','尚未开始')}:
    row.boundRate>0?{tone:'peach',text:t('انتخاب‌ها نیاز به بازبینی دارند','Choices need review','选择需复核')}:
    row.orderRate>0||row.ratio>0?{tone:'lilac',text:t('اختلاف در پاسخ‌ها','Some discrepancies','存在差异')}:
    {tone:'mint',text:t('پاسخ‌های کاملاً سازگار','Fully consistent responses','答卷完全一致')};
  const avatar=(name,i)=>{const a=el('span',String(name).trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]||'').join(' '),'cc-avatar');a.dataset.tone=['lilac','mint','peach','blue'][i%4];a.setAttribute('aria-hidden','true');return a};
  const badge=rank=>{const node=el('span',rank===null?'—':num(rank),'cc-rank-badge');if(rank&&rank<=3)node.dataset.medal=tones[rank-1];node.setAttribute('aria-label',rank===null?t('بدون رتبه','Unranked','未排名'):t('رتبه ','Rank ','名次 ')+num(rank));return node};
  host.replaceChildren();host.classList.add('bw-consistency','cc-workspace');

  const frame=window.BAMCO_WEIGHTING_BOARD.create(host,options,'consistency');
  const ranking=el('section',null,'bw-ranking');
  const listSection=el('section',null,'cc-panel cc-people-section'),peopleHeader=el('div',null,'cc-section-heading'),people=el('div',null,'cc-people');
  const complete=experts.filter(e=>e.sections.every(s=>s.complete)).length;
  peopleHeader.append(el('h3',t('همه خبرگان','All experts','所有专家')),el('span',count(complete,experts.length)+t(' پرسش‌نامه کامل',' complete questionnaires',' 份完整问卷')));
  listSection.append(peopleHeader,people);
  frame.body.append(ranking,listSection);
  const dialog=el('dialog',null,'cc-dialog');dialog.setAttribute('aria-labelledby','cc-dialog-title');
  const dialogHead=el('div',null,'cc-dialog-head'),dialogTitle=el('h2');dialogTitle.id='cc-dialog-title';
  const close=()=>{dialog.close();returnFocus?.focus?.()};
  const closeButton=button('×',close,'cc-close');closeButton.setAttribute('aria-label',t('بستن جزئیات','Close details','关闭详情'));
  dialogHead.append(dialogTitle,closeButton);
  const explanation=el('div',null,'cc-explanation'),metrics=el('div',null,'cc-metrics'),controls=el('div',null,'cc-detail-controls');
  const pick=el('select');pick.dataset.consistencyExpert='';experts.forEach((e,i)=>{const option=el('option',names(e));option.value=String(i);pick.append(option)});
  const groupPick=el('select');groupPick.dataset.consistencyGroup='';groups.forEach((g,i)=>{const option=el('option',g.title);option.value=String(i);groupPick.append(option)});
  for(const [label,select] of [[t('خبره','Expert','专家'),pick],[t('بررسی یک بخش','Inspect a section','查看一个部分'),groupPick]]){const field=el('label',label);select.setAttribute('aria-label',label);field.append(select);controls.append(field)}
  const sectionMap=fold(t('وضعیت همه بخش‌های این خبره','All sections for this expert','此专家的所有部分'),'cc-fold cc-section-map'),mapContent=el('div',null,'cc-section-grid');sectionMap.append(mapContent);
  const comparison=el('div',null,'cc-comparison');
  dialog.append(dialogHead,explanation,metrics,controls,sectionMap,comparison);host.append(dialog);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close()}});
  function review(id,g){
    const index=experts.findIndex(e=>e.id===id);
    const section=firstIssue(experts[index]);
    returnFocus=document.activeElement;pick.value=String(index);groupPick.value=String(g??section);sectionMap.open=false;show();
    if(!dialog.open)dialog.showModal();dialog.scrollTop=0;closeButton.focus();
  }
  function firstIssue(expert){
    // Find a concrete comparison explaining the first nonzero ranking measure.
    for(const test of [s=>!s.complete,s=>s.bounds.length,s=>s.order.length,s=>s.ratio>0]){
      const group=currentIndices.find(i=>test(expert.sections[i]));
      if(group!=null)return group;
    }
    return currentIndices[0];
  }
  function show(){
    window.BAMCO_DROPDOWNS?.(controls);
    const expert=experts[Number(pick.value)],g=Number(groupPick.value),s=expert.sections[g],group=groups[g];
    const row=currentRows.find(r=>r.id===expert.id),position=currentRows.indexOf(row),previous=currentRows.slice(0,position).reverse().find(r=>r.rank!==row.rank&&r.eligible);
    dialogTitle.textContent=names(expert);explanation.replaceChildren();metrics.replaceChildren();mapContent.replaceChildren();comparison.replaceChildren();
    const title=el('div',null,'cc-reason-title');title.append(badge(row.rank),el('strong',row.rank===null?t('برای این مقایسه هنوز رتبه ندارد','Not ranked in this comparison yet','此比较中尚未排名'):t('رتبه '+num(row.rank)+' در ', 'Rank '+num(row.rank)+' · ','名次 '+num(row.rank)+' · ')+scopeTitle));explanation.append(title);
    let why;
    if(!row.eligible)why=t('برای رتبه گرفتن در این دامنه، همه بخش‌های آن باید کامل باشند. اکنون '+count(row.completed,row.total)+' بخش کامل است.','All sections in this scope must be complete to rank. Currently '+count(row.completed,row.total)+' are complete.','排名需要完成此范围的全部部分，目前已完成 '+count(row.completed,row.total)+'。');
    else if(previous){
      const dimension=row.key.findIndex((value,i)=>value!==previous.key[i]);
      const reason=[t('انتخاب مهم‌ترین و کم‌اهمیت‌ترین شاخص','best/worst choices','最优/最差选择'),t('ترتیب اهمیت شاخص‌ها','importance ordering','重要性排序'),t('عددهای مقایسه','comparison values','比较数值')][dimension];
      why=t('رتبه بالاتر در «'+reason+'» ناسازگاری کمتری دارد.','The preceding rank has fewer inconsistencies in '+reason+'.','前一名在'+reason+'方面的不一致更少。各指标按顺序比较，仅用于打破前面指标的平局。');
    }else why=t('کمترین ناسازگاری در این گروه را دارد. رتبه اول لزوماً به معنی سازگاری کامل نیست.','This expert has the lowest inconsistency under the ranking priorities for this comparison. The medal does not imply flawless answers.','按此比较的排名优先级，这位专家的不一致程度最低。奖牌并不表示所有回答毫无问题。');
    explanation.append(el('p',why));
    const metricRows=[['①',t('انتخاب‌های ناسازگار','Inconsistent choices','选择不一致'),rate(row.boundRate),t('مقایسه‌های خارج از حدود','Comparisons beyond the best/worst bounds','超出最优/最差界限的比较')],['②',t('ترتیب‌های متناقض','Conflicting rankings','排序冲突'),rate(row.orderRate),t('زوج‌های با رتبه متناقض','Pairs that imply different importance orders','两种比较隐含不同的重要性顺序')],['③',t('اختلاف عددی','Numerical inconsistency','数值不一致'),row.ratio===null?'—':num(row.ratio),t('CRᴵ کمتر، سازگاری بیشتر','CRᴵ; lower means more consistent','CRᴵ 越低表示越一致')]];
    metricRows.forEach(([icon,label,value,hint],i)=>{const card=el('div',null,'cc-metric');card.dataset.tone=['peach','lilac','mint'][i];card.append(el('span',icon),el('span',label),el('strong',value),el('small',hint));metrics.append(card)});
    if(row.ratio===null)metrics.append(el('p',t('برای محاسبه CRᴵ، پاسخ‌های ناقص یا خارج از محدوده را بازبینی کنید.','“—” means unavailable. Incomplete responses or out-of-bounds choices must be reviewed first.','“—”表示无法计算，需先复核未完成回答或超出界限的选择。'),'cc-metric-note'));
    expert.sections.forEach((result,i)=>{
      const issues=result.complete?result.bounds.length+result.order.length:null,card=button('',()=>{groupPick.value=String(i);show()},'cc-section-chip');
      card.dataset.state=!result.complete?'pending':issues||result.ratio>0?'review':'clear';card.setAttribute('aria-pressed',String(i===g));
      card.append(el('strong',groups[i].title),el('small',!result.complete?t('تکمیل نشده','Incomplete','未完成'):issues?t('نیاز به بازبینی','Needs review','需复核'):result.ratio>0?t('اختلاف عددی','Numerical discrepancy','数值差异'):t('کاملاً سازگار','Fully consistent','完全一致')));mapContent.append(card);
    });
    const sectionHead=el('div',null,'cc-inspect-heading');
    const editable=canReview?.(expert.id) && edit;
    const jump=indices=>{close();edit(expert.id,g,indices)};
    const focus=s.bounds.length?[s.bounds[0]]:s.order[0]||(s.ratio>0?[s.local.indexOf(s.ratio)]:[]);
    sectionHead.append(el('h3',group.title));
    if(editable)sectionHead.append(button(s.complete?t('ویرایش پاسخ‌ها','Edit answers','编辑答卷'):t('تکمیل پاسخ‌ها','Complete section','补全答卷'),()=>jump(focus),'cc-edit'));
    comparison.append(sectionHead);
    if(!s.complete){comparison.append(el('p',t('این بخش هنوز پاسخ کامل و معتبر ندارد. پس از تکمیل، جزئیات سازگاری نمایش داده می‌شود.','This section does not yet have complete, valid responses. Consistency details will appear when it is complete.','此部分尚无完整有效的回答，完成后将显示一致性详情。'),'bw-status'));return}
    const chosen=el('div',null,'cc-chosen');for(const [label,index] of [[t('مهم‌ترین انتخاب','Most important','最重要'),s.best],[t('کم‌اهمیت‌ترین انتخاب','Least important','最不重要'),s.worst]]){const item=el('div');item.append(el('small',label),el('strong',group.names[index]));chosen.append(item)}comparison.append(chosen);
    const message=s.bounds.length?t('چند انتخاب با مهم‌ترین و کم‌اهمیت‌ترین شاخص هماهنگ نیست.','Some choices conflict with the best/worst selections.','部分选择与最优/最差选择不一致。'):s.order.length?t('بعضی مقایسه‌ها ترتیب اهمیت متفاوتی می‌دهند.','Some comparisons imply different importance orders.','部分比较隐含不同的重要性顺序。'):s.ratio>0?t('ترتیب اهمیت هماهنگ است؛ عددهای بعضی مقایسه‌ها با هم جور نیستند.','The importance order agrees; some comparison values do not match.','重要性顺序一致，但部分比较数值不匹配。'):t('پاسخ‌های این بخش کاملاً با هم سازگارند.','All comparisons in this section are consistent.','此部分的所有比较完全一致。');
    const note=el('p',message,'bw-consistency-note cc-section-note');note.dataset.clear=String(s.ratio===0);comparison.append(note);
    const issues=el('div',null,'cc-issue-list');
    function issueCard(title,body,tone,indices){
      const card=el('article',null,'cc-issue');card.dataset.tone=tone;
      card.append(el('strong',title),el('p',body));
      if(editable)card.append(button(t('رفتن به مقایسه','Go to comparison','前往比较'),()=>jump(indices),'cc-jump'));
      return card;
    }
    for(const j of s.bounds.slice(0,3))issues.append(issueCard(group.names[j],t('نسبت مهم‌ترین به کم‌اهمیت‌ترین '+num(s.bw)+' است؛ اما برای این شاخص عدد '+num(Math.max(s.bo[j],s.ow[j]))+' ثبت شده که از آن بزرگ‌تر است.','The best-to-worst ratio is '+num(s.bw)+', but this criterion has a comparison of '+num(Math.max(s.bo[j],s.ow[j]))+', which exceeds it.','最优与最差的比率为 '+num(s.bw)+'，但此指标的比较值为 '+num(Math.max(s.bo[j],s.ow[j]))+'，超出了该比率。'),'peach',[j]));
    const priority=d=>d===0?t('برابر','Equal','相同'):d>0?t('اولی مهم‌تر','First higher','第一项更重要'):t('دومی مهم‌تر','Second higher','第二项更重要');
    for(const [i,j] of s.order.slice(0,3))issues.append(issueCard(group.names[i]+' ↔ '+group.names[j],
      t('نسبت به بهترین','Against best','与最优比较')+' · '+priority(s.bo[j]-s.bo[i])+'   |   '+
      t('نسبت به بدترین','Against worst','与最差比较')+' · '+priority(s.ow[i]-s.ow[j]),'lilac',[i,j]));
    if(!s.bounds.length&&!s.order.length&&s.ratio>0){const j=s.local.indexOf(s.ratio);issues.append(issueCard(group.names[j],t('حاصل دو مقایسه '+num(s.bo[j])+' × '+num(s.ow[j])+' برابر '+num(s.bo[j]*s.ow[j])+' است؛ در حالی که مقایسه مستقیم مهم‌ترین با کم‌اهمیت‌ترین '+num(s.bw)+' ثبت شده است.','The two comparisons '+num(s.bo[j])+' × '+num(s.ow[j])+' give '+num(s.bo[j]*s.ow[j])+', while the direct best-to-worst comparison is '+num(s.bw)+'.','两个比较 '+num(s.bo[j])+' × '+num(s.ow[j])+' 的乘积为 '+num(s.bo[j]*s.ow[j])+'，而直接的最优/最差比较为 '+num(s.bw)+'。'),'blue',[j]))}
    if(issues.childElementCount){comparison.append(issues);if(s.bounds.length>3||s.order.length>3)comparison.append(el('p',t('چند نمونه نشان داده شده؛ همه موارد در جدول‌های زیر هستند.','Examples shown; all entries are in the tables below.','此处显示部分示例，完整内容见下表。'),'cc-muted'))}
    const field=(label,indices)=>editable?button(label,()=>jump(indices),'cc-text-link'):label;
    const numbers=fold(t('جدول کامل عددهای مقایسه','All comparison values','完整比较数值表'),'cc-fold cc-numbers');
    numbers.append(el('p',t('B مهم‌ترین و W کم‌اهمیت‌ترین شاخص انتخاب‌شده است.','B is the selected best criterion; W is the selected worst.','B 为所选最优指标，W 为所选最差指标。')),
      table([t('شاخص','Criterion','指标'),'B → j','j → W',t('حاصل‌ضرب','Product','乘积'),'B → W','CRᴵⱼ',t('بازبینی حدود','Bounds review','界限复核')],group.names.map((name,j)=>[s.bounds.includes(j)||s.local[j]>0?field(name,[j]):name,num(s.bo[j]),num(s.ow[j]),num(s.bo[j]*s.ow[j]),num(s.bw),s.local[j]===null?'—':num(s.local[j]),s.bounds.includes(j)?t('لازم است','Needed','需要'):'—'])));
    if(s.order.length)numbers.append(el('h4',t('همه زوج‌های دارای تناقض ترتیب','All conflicting rank pairs','全部排序冲突对')),table([t('شاخص اول','First criterion','第一指标'),t('شاخص دوم','Second criterion','第二指标'),'B → i / B → j','i → W / j → W'],s.order.map(([i,j])=>[field(group.names[i],[i,j]),field(group.names[j],[j,i]),num(s.bo[i])+' / '+num(s.bo[j]),num(s.ow[i])+' / '+num(s.ow[j])])));
    comparison.append(numbers);
  }
  pick.onchange=()=>{groupPick.value=String(firstIssue(experts[Number(pick.value)]));show()};
  groupPick.onchange=show;
  function draw(scope){
    currentIndices=scope.indices;scopeTitle=scope.title;
    currentRows=rankExperts(experts,currentIndices);
    const ranked=currentRows.filter(r=>r.eligible);
    frame.meta.textContent=count(ranked.length,currentRows.length)+t(' خبره در رتبه‌بندی',' experts ranked',' 位专家参与排名')+' · '+num(currentIndices.length)+t(' بخش',' sections',' 个部分');
    ranking.replaceChildren(frame.podium(ranked,row=>review(row.id)));
    if(!ranked.length)ranking.append(el('p',experts.length?
      t('هنوز هیچ‌کس همه بخش‌های این دامنه را کامل نکرده است.','No complete responses in this scope yet.','此范围暂无完整答卷。'):
      t('هنوز پرسش‌نامه‌ای ثبت نشده است.','No responses yet.','暂无问卷。'),'bw-status'));
    listSection.hidden=!experts.length;
    people.replaceChildren();
    currentRows.forEach((row,i)=>{
      const item=el('article',null,'cc-person-row'),identity=el('div',null,'cc-person-identity'),info=el('div');
      identity.append(avatar(names(row),i));info.append(el('strong',names(row)));const state=statusFor(row),pill=el('span',state.text,'cc-state');pill.dataset.tone=state.tone;info.append(pill);identity.append(info);
      const progress=el('div',null,'cc-completion');progress.append(el('span',count(row.completed,row.total)+t(' بخش کامل',' sections complete',' 个部分已完成')));const meter=el('progress');meter.value=row.completed;meter.max=row.total;meter.setAttribute('aria-label',t('تکمیل پاسخ‌ها','Response completion','回答完成情况'));progress.append(meter);
      item.append(badge(row.rank),identity,progress,button(t('جزئیات','Details','详情'),()=>review(row.id),'cc-detail-link'));people.append(item);
    });
  }

  const breakdown=fold(t('مدال‌های هر بخش','Medals by section','各部分奖牌'),'cc-panel cc-fold bw-ranking-breakdown');
  const breakdownGrid=el('div',null,'cc-section-winners');
  groups.forEach((group,g)=>{
    const ranked=rankExperts(experts,[g]),card=el('article',null,'cc-section-winner');card.dataset.tone=['lilac','mint','peach','blue'][g%4];
    card.append(el('h4',group.title));
    for(let rank=1;rank<=3;rank++){const line=el('p'),winners=ranked.filter(r=>r.rank===rank);line.append(el('span',medals[rank-1]),el('span',winners.length?winners.map(names).join(t('، ','; ','、')):'—'));card.append(line)}
    card.append(button(t('دیدن رتبه‌بندی','See ranking','查看排名'),()=>frame.select(g?String(g):'main',true),'cc-text-link'));breakdownGrid.append(card);
  });breakdown.append(breakdownGrid);frame.body.append(breakdown);

  const help=fold(t('راهنمای ساده و روش محاسبه','Simple guide and calculation method','简明指南与计算方法'),'cc-panel cc-fold cc-help');
  const steps=el('div',null,'cc-help-steps');
  for(const [i,label,body] of [[1,t('انتخاب‌ها با هم جورند؟','Do the choices agree?','选择是否一致？'),t('اول خطاهای مربوط به مهم‌ترین و کم‌اهمیت‌ترین شاخص بررسی می‌شوند.','First compare best/worst bound errors.','先比较最优/最差界限错误。')],[2,t('ترتیب اهمیت یکسان است؟','Is the importance order the same?','重要性顺序是否一致？'),t('اگر ملاک اول مساوی بود، تناقض‌های ترتیب اهمیت مقایسه می‌شوند.','If tied, compare conflicts in importance ordering.','若并列，再比较重要性排序冲突。')],[3,t('عددها چقدر هماهنگ‌اند؟','How well do the numbers agree?','数值有多一致？'),t('در تساوی دو ملاک قبل، CRᴵ کمتر رتبه بهتر می‌گیرد.','If both earlier measures tie, lower CRᴵ ranks higher.','前两个指标均并列时，CRᴵ 较低者排名更高。')]]){const step=el('article');step.append(badge(i),el('strong',label),el('p',body));steps.append(step)}help.append(steps);
  help.append(el('p',t('نرخ‌ها با اندازه هر بخش نرمال می‌شوند و در مقایسه کلی، همه بخش‌ها وزن برابر دارند. پاسخ ناقص رتبه نمی‌گیرد. تساوی واقعی مدال مشترک دارد؛ مانند رتبه‌های ۱، ۱، ۳.','Rates are normalized by section size; sections have equal weight overall. Incomplete scopes are unranked. Exact ties share medals, for example ranks 1, 1, 3.','错误率按部分规模标准化，总体比较中各部分等权。未完成范围不参与排名，完全并列共享奖牌，例如名次为 1、1、3。')),
    el('p',t('مدال‌ها سازگاری پاسخ‌ها را نشان می‌دهند. درست بودن قضاوت فنی، توافق خبرگان و همگرایی مدل بیزی موضوع‌های جداگانه‌اند. مشاهده این صفحه وزن‌ها را تغییر نمی‌دهد.','Medals reflect consistency. Technical correctness, agreement between experts and Bayesian convergence are separate questions. Viewing this page does not change weights.','奖牌反映一致性，技术正确性、专家共识与贝叶斯收敛性是不同问题。查看此页不会改变权重。')));
  const technical=fold(t('فرمول و مرجع علمی','Formula and reference','公式与参考文献'),'cc-fold bw-consistency-method');
  const formula=el('p','CRᴵ = maxⱼ |aBj × ajW − aBW| / [aBW × (aBW − 1)]','cc-formula');formula.dir='ltr';technical.append(formula);
  technical.append(el('p',t('برای B/W برابر ۱، همه مقایسه‌ها باید ۱ باشند. مقایسه بزرگ‌تر از B/W باعث می‌شود CRᴵ گزارش نشود؛ ابتدا انتخاب‌ها باید بازبینی شوند. میانگین CRᴵ فقط وقتی محاسبه می‌شود که همه بخش‌های انتخاب‌شده معتبر و کامل باشند.','For B/W = 1, all comparisons must be 1. Comparisons exceeding B/W make CRᴵ unavailable until reviewed. Mean CRᴵ requires every selected section to be complete and within valid bounds.','B/W 为 1 时，所有比较必须为 1。比较值超过 B/W 时，需复核后才能报告 CRᴵ。平均 CRᴵ 要求所选全部部分完整且界限有效。')),
    el('p',t('در هر بخش، خطای حدود بر تعداد شاخص‌ها و تناقض ترتیب بر تعداد همه زوج‌ها تقسیم می‌شود. رتبه‌بندی و مدال‌دهی قاعده سامانه است؛ مقاله، مرجع فرمول CRᴵ است.','Within each section, bound errors are divided by criterion count, and rank conflicts by all possible pairs. Ranking and medals are application policy; the paper supplies the CRᴵ formula.','每部分的界限错误除以指标数，排序冲突除以所有可能指标对数。排名与奖牌是系统规则，文献提供 CRᴵ 公式。')));
  const source=el('a','Liang, Brunelli & Rezaei (2020) · Omega 96, 102175');source.href='https://doi.org/10.1016/j.omega.2019.102175';source.target='_blank';source.rel='noopener noreferrer';technical.append(source);help.append(technical);frame.body.append(help);frame.onScope(draw);
}
window.BAMCO_WEIGHTING_CONSISTENCY={analyze,rankExperts,mount};
})();
