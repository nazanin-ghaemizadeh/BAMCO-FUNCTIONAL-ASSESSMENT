/* Read-only diagnostics for the independent, single-respondent estimates. */
(() => {
'use strict';
function el(tag, cls, label) {
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(label!=null)node.textContent=label;
  return node;
}
function action(label,fn,cls='ag-action') {
  const button=el('button',cls,label);
  button.type='button';
  button.onclick=fn;
  return button;
}
function fold(title) {
  const box=el('details','ag-panel ag-fold');
  box.append(el('summary',null,title));
  return box;
}
function scale(value,cls='ag-scale') {
  const bar=el('span',cls);
  bar.setAttribute('aria-hidden','true');
  bar.style.setProperty('--ag-fill',(100*(value||0))+'%');
  return bar;
}
function mount(host,options) {
  const {rows,li,items,groupTitle,workerUrl,review,canReview}=options;
  const frame=window.BAMCO_WEIGHTING_BOARD.create(host,options,'agreement');
  const body=frame.body;
  body.classList.add('ag-dashboard');
  const t=(fa,en,zh)=>[fa,en,zh][li],locale=['fa-IR','en-GB','zh-CN'][li];
  const format=digits=>new Intl.NumberFormat(locale,{maximumFractionDigits:digits}).format;
  const num=format(2),precise=format(4);
  const pct=v=>v==null?'—':num(v*100)+t('٪','%','%');
  const wText=w=>w==null?'—':precise(w);
  const name=row=>row.name||t('بدون نام','Unnamed','未命名');
  const count=(a,b)=>t(num(a)+' از '+num(b),num(a)+' of '+num(b),num(a)+' / '+num(b));
  const rankWord=t('رتبه','Rank','排名');
  const similarity=t('شباهت وزن‌ها','Weight similarity','权重相似度');
  const spreadWord=t('واحد درصد','pp','百分点');
  const distText=v=>num(v*100)+' '+spreadWord;
  const canEdit=row=>review&&canReview?.(row.id);
  const population=rows.filter(r=>!r.is_example).length;
  let controller,disposed=false;

  function guide() {
    const box=fold(t('روش محاسبه','How it works','计算方法'));
    for(const [title,copy] of [
      [t('توافق رتبه‌ها','Rank agreement','排序一致性'),t('وزن‌های انفرادی هر بخش به رتبه تبدیل می‌شوند. ضریب کندال بین صفر و یک است. یک یعنی ترتیب‌ها یکسان‌اند. رتبه‌های مساوی با تصحیح تساوی محاسبه می‌شوند.','Kendall’s W compares rankings of individual weights, with a correction for ties. It ranges from 0 to 1. One indicates identical rankings.','按个人权重排名后计算肯德尔协调系数 W，校正并列排名。范围为 0 至 1，1 表示排名完全相同。')],
      [similarity,t('برای هر دو خبره، وزن کمتر هر شاخص را با هم جمع می‌کنیم. میانگین شباهت همه زوج‌ها امتیاز گروه است. رتبه هر فرد بر اساس میانگین شباهت او به سایرین تعیین می‌شود.','For each expert pair, add the smaller weight for each criterion. Average over pairs for the group, or over peers to rank one expert.','两位专家每项权重的较小值之和即为相似度。所有专家对的均值为总体相似度，个人与其他专家的平均相似度决定排名。')],
      [t('دامنه مقایسه','Comparison scope','比较范围'),t('فقط پاسخ‌های کامل و دارای همگرایی در همه بخش‌های انتخابی مقایسه می‌شوند. هر بخش سهم برابر دارد. اگر همه رتبه‌های یک بخش برابر باشند، آن بخش از میانگین کندال کنار می‌رود.','The same experts with complete, converged estimates are compared across all selected sections. Sections count equally. Sections with all ranks tied are omitted from mean W.','仅比较所有选定部分均完整且收敛的同一组专家。各部分等权。所有排名均相同的部分不计入平均 W。')],
      [t('تفسیر','Interpretation','解读'),t('اختلاف نظر به معنی اشتباه نیست. رتبه‌های نزدیک می‌توانند با تغییر جزئی وزن جابه‌جا شوند. این تحلیل وزن‌های ذخیره‌شده را تغییر نمی‌دهد.','Disagreement is not an error. Small differences in weight can affect close rankings. This analysis leaves saved weights unchanged.','意见不同不代表错误。微小的权重变化可能改变接近的排名。本分析不会更改已保存的权重。')]
    ]){
      const p=el('p');p.append(el('strong',null,title),el('span',null,copy));box.append(p);
    }
    return box;
  }

  function showOmissions(report,scope) {
    const {excluded,issues}=report;
    if(!excluded.length&&!issues.length)return;
    const total=new Set([...excluded,...issues].map(row=>row.id)).size;
    const box=fold(t('خارج از محاسبه','Outside this comparison','未纳入计算')+' · '+num(total));
    const entries=el('div','ag-exceptions');
    box.append(entries);
    if(issues.length||report.score==null)box.open=true;
    const append=(row,g,label)=>{
      const item=el('div','ag-exception');
      item.append(el('strong',null,name(row)),el('span',null,label));
      if(g!=null&&canEdit(row))item.append(action(t('بازبینی','Review','查看'),()=>review(row.id,g,[])));
      entries.append(item);
    };
    for(const issue of issues)append(issue,issue.g,groupTitle(issue.g)+' · '+(issue.reason==='convergence'?
      t('همگرایی تأیید نشد','Convergence not confirmed','未确认收敛'):t('خطای محاسبه','Calculation failed','计算失败')));
    for(const row of excluded)append(row,row.incomplete?.[0],count(row.completed,row.total)+' '+t('بخش کامل','sections complete','部分已完成'));
    if(issues.length)box.append(action(t('محاسبه دوباره','Recalculate','重新计算'),()=>load(scope)));
    body.append(box);
  }

  function metrics(report){
    const cards=el('div','ag-metrics');
    const k=report.sections.filter(s=>s.w!=null).length;
    const n=report.sections.length;
    const wNote=!k?t('همه رتبه‌ها برابرند','All ranks tied','所有名次并列'):n===1?t('ضریب کندال','Kendall’s W','肯德尔 W'):
      t('میانگین کندال در '+num(k)+' بخش','Mean W · '+num(k)+' sections','平均 W · '+num(k)+' 个部分');
    for(const [label,value,fraction,note] of [
      [t('توافق رتبه‌ها','Rank agreement','排序一致性'),wText(report.w),report.w,wNote],
      [similarity,pct(report.score),report.score,t('میانگین همه زوج‌ها','Mean across pairs','所有专家对均值')],
      [t('خبرگان حاضر','Experts included','参与专家'),count(report.experts.length,population),report.experts.length/population,
        num(n)+' '+t('بخش مشترک','shared sections','个共同部分')]
    ]){
      const card=el('div','ag-metric'),text=el('div');
      text.append(el('span',null,label),el('strong',null,value),el('small',null,note));
      card.append(text,scale(fraction,'ag-ring'));
      cards.append(card);
    }
    return cards;
  }

  // Sort before paging. Search applies to the whole scope, including the parent criterion.
  function listing(title,fields,render,size=6){
    const area=el('div','ag-listing'),head=el('div','ag-head'),list=el('div','ag-list');
    const nav=el('div','ag-nav'),position=el('span');
    const search=el('input','ag-query');
    search.type='search';search.placeholder=t('جست‌وجوی شاخص','Find a criterion','查找指标');
    search.setAttribute('aria-label',search.placeholder);
    head.append(el('h3',null,title));
    if(fields.length>size)head.append(search);
    let offset=0;
    function turn(start){
      page(start);
      const dialog=area.closest('dialog');
      if(dialog)dialog.scrollTop=0;
      else if(area.getBoundingClientRect().top<0)area.scrollIntoView?.({block:'start'});
    }
    const prev=action(t('قبلی','Previous','上一页'),()=>turn(offset-size));
    const next=action(t('بعدی','Next','下一页'),()=>turn(offset+size));
    position.setAttribute('role','status');
    nav.append(prev,position,next);
    area.append(head,list,nav);
    function normalize(value){return value.toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,'')}
    function page(start){
      offset=Math.max(start,0);
      const term=normalize(search.value);
      const matches=term?fields.filter(field=>normalize(groupTitle(field.g)+field.name).includes(term)):fields;
      list.replaceChildren(...matches.slice(offset,offset+size).map(render));
      if(!matches.length)list.append(el('p','ag-note',t('موردی پیدا نشد.','No matches.','无匹配项。')));
      nav.hidden=matches.length<=size;
      prev.disabled=!offset;
      next.disabled=offset+size>=matches.length;
      position.textContent=matches.length?num(offset+1)+' – '+count(Math.min(matches.length,offset+size),matches.length):'';
    }
    search.oninput=()=>page(0);
    page(0);
    return area;
  }

  function draw(report,scope) {
    body.removeAttribute('aria-busy');
    body.replaceChildren();
    const {experts,matrix,sections}=report;
    const n=experts.length;
    frame.meta.textContent=t('وزن‌های انفرادی','Individual weights','个人权重');
    if(report.score==null||n<2){
      const empty=el('div','ag-panel ag-empty');
      empty.append(el('strong',null,count(n,population)+' '+t('خبره آماده مقایسه','experts ready','位专家符合条件')),
        el('span',null,t('برای مقایسه، وزن‌های انفرادی دست‌کم دو خبره در همه بخش‌های انتخابی لازم است.','All selected sections need individual weights from at least two experts.','所有选定部分均需至少两位专家的个人权重。')));
      body.append(empty);
      showOmissions(report,scope);
      body.append(guide());
      return;
    }
    const fields=sections.flatMap(s=>s.items);
    const dialog=el('dialog','ag-dialog');
    const close=()=>dialog.close();
    const open=(title,subtitle)=>{
      const heading=el('div','ag-dialog-head');
      const labels=el('div');
      labels.append(el('small',null,subtitle),el('h2',null,title));
      heading.append(labels,action(t('بستن','Close','关闭'),close));
      dialog.replaceChildren(heading);
      dialog.setAttribute('aria-label',title);
      dialog.showModal();
      dialog.scrollTop=0;
    };
    dialog.onclick=e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
    };
    function reviewButton(person,field,label){
      return action(label,()=>{close();review(person.id,field.g,[field.j])});
    }
    function fieldName(field){
      const info=el('span','ag-name');
      if(sections.length>1)info.append(el('small',null,groupTitle(field.g)));
      info.append(el('strong',null,field.name));
      return info;
    }
    function itemDetails(field){
      open(field.name,groupTitle(field.g)+' · '+t('دامنه اختلاف','Spread','极差')+' '+distText(field.spread));
      const list=el('div','ag-values');
      const order=experts.map((_,i)=>i).sort((a,b)=>field.weights[b]-field.weights[a]);
      for(const i of order){
        const person=experts[i],row=el('div','ag-value');
        row.append(el('strong',null,name(person)),el('span','ag-muted',rankWord+' '+num(field.ranks[i])),
          scale(field.weights[i]/(field.max||1)),el('bdi',null,pct(field.weights[i])));
        if(canEdit(person))row.append(reviewButton(person,field,t('بازبینی پاسخ','Review answer','查看回答')));
        list.append(row);
      }
      dialog.append(list);
    }
    function comparisons(a,b){
      const pair=b!==undefined,one=experts[a],two=experts[b];
      const other=pair?name(two):t('میانگین سایرین','Peer mean','其他专家均值');
      const against=f=>pair?f.weights[b]:f.peers[a];
      const gap=f=>Math.abs(f.weights[a]-against(f));
      open(pair?name(one)+' · '+name(two):name(one),
        (pair?similarity:t('میانگین شباهت به سایرین','Mean similarity to peers','与其他专家的平均相似度'))+' '+pct(pair?matrix[a][b]:one.score));
      const sorted=[...fields].sort((x,y)=>gap(y)-gap(x));
      dialog.append(listing(t('اختلاف وزن‌ها','Weight differences','权重差异'),sorted,field=>{
        const row=el('div','ag-compare');
        const title=el('div','ag-head');
        title.append(fieldName(field),el('bdi','ag-spread',distText(gap(field))));
        row.append(title);
        for(const [label,i,value] of [[name(one),a,field.weights[a]],[other,b,against(field)]]){
          const line=el('div','ag-reading');
          line.append(el('span',null,label),el('strong',null,pct(value)));
          if(i!==undefined){
            line.append(el('span','ag-muted',rankWord+' '+num(field.ranks[i])));
            if(canEdit(experts[i]))line.append(reviewButton(experts[i],field,t('بازبینی پاسخ','Review answer','查看回答')));
          }
          row.append(line);
        }
        return row;
      },4));
    }
    function disputed(field){
      const row=action(null,()=>itemDetails(field),'ag-dispute');
      const interval=el('span','ag-interval'),bar=el('span','ag-range');
      interval.dir='ltr';
      bar.style.setProperty('--ag-min',(100*field.min)+'%');
      bar.style.setProperty('--ag-span',(100*field.spread)+'%');
      interval.append(el('bdi',null,pct(field.min)),bar,el('bdi',null,pct(field.max)));
      row.append(fieldName(field),interval,el('bdi','ag-spread',distText(field.spread)));
      return row;
    }
    const cards=metrics(report);
    body.append(cards);
    showOmissions(report,scope);
    const people=experts.map(p=>({...p,name:name(p),caption:pct(p.score)+' '+t('شباهت','similarity','相似度')}));
    body.append(frame.podium(people,p=>comparisons(experts.findIndex(e=>e.id===p.id))));
    const grid=el('div','ag-pair-grid');
    if(n<=5)grid.classList.add('ag-compact');
    grid.append(heatmap(experts,matrix,comparisons),rankings(experts,comparisons));
    const spread=el('section','ag-panel');
    spread.append(listing(t('شاخص‌ها به ترتیب اختلاف وزن','Criteria by weight spread','按权重极差排序'),
      [...fields].sort((a,b)=>b.spread-a.spread),disputed));
    body.append(grid,spread);
    if(sections.length>1)body.append(breakdown(sections));
    body.append(guide(),dialog);
  }
  function heatmap(experts,matrix,inspect) {
    const title=t('ماتریس توافق خبرگان','Expert agreement matrix','专家共识热力图');
    const card=el('section','ag-panel ag-heatmap');
    const wrap=el('div','ag-scroll'),table=el('table','ag-table');
    table.setAttribute('aria-label',title);
    const top=table.createTHead().insertRow();
    const tbody=table.createTBody();
    const label=(row,value,scope)=>{
      const th=el('th',null,value);th.scope=scope;row.append(th);
    };
    label(top,t('خبره','Expert','专家'),'col');
    for(const expert of experts)label(top,name(expert),'col');
    experts.forEach((expert,i)=>{
      const row=tbody.insertRow();
      label(row,name(expert),'row');
      matrix[i].forEach((value,k)=>{
        const cell=row.insertCell();
        if(i===k){cell.append(el('span','ag-self',pct(value)));return}
        const b=action(pct(value),()=>inspect(i,k),'ag-heat');
        b.title=name(expert)+' · '+name(experts[k])+' · '+pct(value);
        b.setAttribute('aria-label',b.title);
        b.style.setProperty('--ag-color',heatColor(value));
        cell.append(b);
      });
    });
    const legend=el('div','ag-legend');
    legend.append(el('bdi',null,pct(0)),el('i'),el('bdi',null,pct(1)));
    legend.dir='ltr';
    wrap.append(table);
    const header=el('div','ag-head');
    header.append(el('h3',null,title),legend);
    card.append(header,wrap,el('small','ag-muted',t('برای مقایسه دو نفر، خانه مشترک آن‌ها را انتخاب کنید.','Select a cell to compare two experts.','选择单元格以比较两位专家。')));
    return card;
  }
  // Continuous colour ramp, without arbitrary pass/fail cutoffs.
  function heatColor(value){
    const low=[250,163,132],mid=[255,240,207],high=[83,193,166];
    const [a,b,x]=value<0.7?[low,mid,value/0.7]:[mid,high,(value-0.7)/0.3];
    return 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*x)).join(',')+')';
  }
  function rankings(experts,inspect) {
    const card=el('section','ag-panel ag-ranking');
    card.append(el('h3',null,t('رتبه بر اساس شباهت به سایرین','Mean similarity to peers','与其他专家的平均相似度排名')));
    const list=el('div','ag-ranks');
    experts.forEach((expert,i)=>{
      const item=action(null,()=>inspect(i),'ag-person');
      const badge=el('span','ag-rank',num(expert.rank));
      badge.dataset.rank=String(expert.rank);
      item.append(badge,el('strong',null,name(expert)),scale(expert.score),el('bdi',null,pct(expert.score)));
      list.append(item);
    });
    card.append(list);
    return card;
  }
  function breakdown(sections) {
    const box=fold(t('توافق همین گروه به تفکیک بخش','Agreement by section for this group','本组专家的各部分共识'));
    const header=el('div','ag-segment ag-muted');
    header.append(el('span',null,t('بخش','Section','部分')),el('span',null,t('کندال','Kendall’s W','肯德尔 W')),el('span',null,similarity));
    box.append(header);
    for(const section of sections){
      const row=action(null,()=>frame.select(section.g?String(section.g):'main',true),'ag-segment');
      row.title=t('بررسی مستقل این بخش','Analyze this section separately','单独分析该部分');
      for(const [text,ratio] of [[groupTitle(section.g),undefined],[wText(section.w),section.w],[pct(section.score),section.score]]){
        const cell=el('span',null,text);
        if(ratio!=null)cell.append(scale(ratio));
        row.append(cell);
      }
      box.append(row);
    }
    return box;
  }
  async function load(scope){
    controller?.abort();
    if(disposed)return;
    controller=new AbortController();
    const {signal}=controller;
    frame.meta.textContent='';
    const status=el('div','ag-panel ag-loading'),bar=el('progress');
    const waitLabel=t('در حال محاسبه وزن‌های انفرادی','Calculating individual weights','正在计算个人权重');
    const counter=el('bdi');
    status.setAttribute('role','status');
    bar.setAttribute('aria-label',waitLabel);
    status.append(el('strong',null,waitLabel),counter,bar);
    body.replaceChildren(status);
    body.setAttribute('aria-busy','true');
    const onProgress=({done,total})=>{
      if(signal.aborted||!total)return;
      bar.max=total;bar.value=done;
      counter.textContent=count(done,total);
    };
    try{
      const data=await window.BAMCO_AGREEMENT_ENGINE.run({rows,indices:scope.indices,items,workerUrl,onProgress,signal});
      if(!signal.aborted)draw(data,scope);
    }catch(error){
      if(signal.aborted)return;
      body.removeAttribute('aria-busy');
      const fail=el('div','ag-panel ag-empty');
      fail.setAttribute('role','alert');
      fail.append(el('strong',null,t('محاسبه توافق انجام نشد.','Agreement calculation failed.','共识计算失败。')),
        action(t('تلاش مجدد','Retry','重试'),()=>load(scope)));
      body.replaceChildren(fail);
    }
  }
  frame.onScope(load);
  return ()=>{disposed=true;controller?.abort()};
}
window.BAMCO_WEIGHTING_AGREEMENT={mount};
})();
