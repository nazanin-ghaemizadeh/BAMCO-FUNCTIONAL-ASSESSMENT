// Posterior weights are computed from completed comparisons. The classic scoring policy is independent.
(() => {
'use strict';
const el = (tag, cls, value) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value != null) node.textContent = value;
  return node;
};
function button(label, fn, cls='') {
  const node=el('button','assessment-action '+cls,label);
  node.type='button';
  node.onclick=fn;
  return node;
}
function dropdown(name, title, labels) {
  const select=el('select');
  select.name=name;
  select.setAttribute('aria-label',title);
  labels.forEach((s,i)=>select.append(new Option(s,String(i))));
  const field=el('label','bw-bayes-field',title);
  field.append(select);
  return {field,select};
}
function complete(form,n) {
  const valid=i=>Number.isInteger(i)&&i>=0&&i<n;
  return form && valid(form.best) && valid(form.worst) && (n===1 || form.best!==form.worst)
    && [form.bo,form.ow].every(a=>Array.isArray(a)&&a.length===n&&a.every(v=>Number.isInteger(v)&&v>=1&&v<=9))
    && form.bo[form.best]===1 && form.ow[form.worst]===1 && form.bo[form.worst]===form.ow[form.best];
}

function mount(host,{rows,li,weightChart,groupTitle,items,workerUrl,classic}) {
  const t=(fa,en,zh)=>[fa,en,zh][li], locale=['fa-IR','en-GB','zh-CN'][li];
  const num=n=>n.toLocaleString(locale,{maximumFractionDigits:2});
  const pct=n=>n.toLocaleString(locale,{style:'percent',maximumFractionDigits:2});
  const nl=items(0).length;
  const groups=Array.from({length:nl+1},(_,g)=>({
    names:items(g),
    title:g?t('زیرشاخص‌های ','Subcriteria · ','子指标 · ')+groupTitle(g):groupTitle(0)
  }));
  for (const [g,group] of groups.entries()) {
    group.experts=rows.filter(row=>complete(row.forms?.[g],group.names.length));
  }

  const panel=el('section','surface bw-card bw-bayes-controls');
  const top=el('div','bw-bayes-row');
  top.append(el('h2','',t('روش بهترین و بدترین بیزی','Bayesian best–worst method','贝叶斯最优最劣法')));
  if (classic) top.append(button(t('نتایج روش کلاسیک','Classic results','经典结果'),()=>{reset();classic()},'bw-bayes-classic'));
  panel.append(top);
  const fields=el('div','bw-bayes-fields');
  const groupPick=dropdown('bw-group',t('سطح و شاخص','Criterion level','指标层级'),groups.map(g=>g.title));
  const mode=el('div','bw-bayes-field',t('نوع محاسبه','Calculation mode','计算模式'));
  const radios=el('div','bw-bayes-modes');
  radios.setAttribute('role','radiogroup');
  radios.setAttribute('aria-label',mode.textContent);
  mode.append(radios);
  fields.append(groupPick.field,mode);
  const heading=el('div','bw-bayes-row bw-bayes-respondents');
  const expertTitle=el('strong'),all=button('',toggleAll,'bw-bayes-all');
  heading.append(expertTitle,all);
  const experts=el('div','bw-bayes-people');
  experts.setAttribute('role','group');
  const footer=el('div','bw-bayes-row bw-bayes-footer');
  const status=el('span','bw-bayes-status');
  status.setAttribute('role','status');
  const run=button(t('محاسبه وزن‌ها','Calculate weights','计算权重'),calculate,'assessment-create-action bw-bayes-run');
  footer.append(run,status);
  panel.append(fields,heading,experts,footer);
  const output=el('div','bw-bayes-output');
  host.replaceChildren(panel,output);

  let group=groups.findIndex(g=>g.experts.length);
  group=Math.max(group,0);
  groupPick.select.value=String(group);
  let grouped=false, worker, detach, job=0, stopChart;
  const picks={single:new Set(), group:new Set()};
  const chosen=()=>grouped?picks.group:picks.single;
  const selected=()=>groups[group].experts.filter(r=>chosen().has(r.id));
  for (const [value,name] of [['single',t('تک‌نفره','Individual','个人')],['group',t('گروهی','Group','群组')]]) {
    const label=el('label'),input=el('input');
    input.type='radio';input.name='bw-mode';input.value=value;input.checked=value==='single';
    input.onchange=()=>{grouped=value==='group';renderPeople()};
    label.append(input,el('span','',name));radios.append(label);
  }
  groupPick.select.onchange=()=>{group=Number(groupPick.select.value);renderPeople()};

  function cancel() {
    detach?.disconnect();detach=null;
    worker?.terminate();worker=null;
    output.removeAttribute('aria-busy');
  }
  function reset() {
    cancel();
    stopChart?.();stopChart=null;
    output.replaceChildren();
    status.classList.remove('is-error');
    status.textContent='';
  }
  function selectionChanged() {
    reset();
    const available=groups[group].experts.length;
    const count=selected().length;
    run.disabled=grouped?count<2:count!==1;
    all.hidden=!grouped || available<2;
    all.textContent=count===available?t('لغو انتخاب همه','Clear all','取消全选'):t('انتخاب همه','Select all','全选');
    if (!available) {
      status.textContent=t('هنوز کسی این بخش را کامل نکرده است.','No completed answers for this section yet.','此部分暂无完整答卷。');
    } else if (grouped && available<2) {
      status.textContent=t('فقط یک پاسخ کامل موجود است. حالت تک‌نفره را انتخاب کنید.','Only one complete response is available. Choose Individual.','仅一份完整答卷，请选择个人模式。');
    } else if (run.disabled) {
      status.textContent=grouped?t('حداقل دو خبره را انتخاب کنید.','Select at least two experts.','请至少选择两位专家。'):t('یک خبره را انتخاب کنید.','Select one expert.','请选择一位专家。');
    } else {
      status.textContent=t('تعداد افراد انتخاب‌شده '+num(count),num(count)+' selected','已选 '+num(count)+' 人');
    }
  }
  function toggleAll() {
    const eligible=groups[group].experts;
    const value=selected().length!==eligible.length;
    for (const r of eligible) {
      if (value) picks.group.add(r.id); else picks.group.delete(r.id);
    }
    for (const box of experts.querySelectorAll('input')) box.checked=value;
    selectionChanged();
  }
  function renderPeople() {
    experts.replaceChildren();
    const eligible=groups[group].experts;
    heading.hidden=experts.hidden=!eligible.length;
    expertTitle.textContent=t('خبرگانی که این بخش را تکمیل کرده‌اند','Experts who completed this section','已完成此部分的专家')+' ('+num(eligible.length)+')';
    experts.setAttribute('aria-label',expertTitle.textContent);
    if (!grouped && eligible.length===1 && !picks.single.size) picks.single.add(eligible[0].id);
    for (const row of eligible) {
      const field=el('label','bw-bayes-person'),input=el('input');
      input.type=grouped?'checkbox':'radio';input.name='bw-expert';input.value=row.id;input.checked=chosen().has(row.id);
      input.onchange=()=>{
        if (!grouped) picks.single.clear();
        if (input.checked) chosen().add(row.id); else chosen().delete(row.id);
        selectionChanged();
      };
      field.append(input,el('bdi','',row.name));
      if (row.respondent!=null) field.append(el('bdi','bw-bayes-id',num(row.respondent)));
      experts.append(field);
    }
    selectionChanged();
  }
  function calculate() {
    const cohort=selected();
    if (run.disabled || (grouped?cohort.length<2:cohort.length!==1)) return;
    reset();
    const id=++job;
    run.disabled=true;
    output.setAttribute('aria-busy','true');
    status.textContent=t('در حال محاسبه توزیع وزن‌ها…','Estimating weight distributions…','正在估计权重分布…');
    const fail=()=>{
      cancel();
      run.disabled=false;
      status.classList.add('is-error');
      status.textContent=t('محاسبه انجام نشد. دوباره تلاش کنید.','Calculation failed. Please retry.','计算失败，请重试。');
    };
    try {
      const task=new Worker(workerUrl);
      worker=task;
      detach=new MutationObserver(()=>{if(!panel.isConnected) cancel()});
      detach.observe(document.body,{childList:true,subtree:true});
      task.onmessage=({data})=>{
        if (worker!==task || data.id!==id) return;
        cancel();
        if (!panel.isConnected) return;
        if (data.error || !data.result) return fail();
        try {
          renderReport(data.result);
          status.textContent=data.result.diagnostics?.converged===false
            ?t('نتیجه نیاز به بررسی دارد.','Review these estimates.','请复核估算值。')
            :t('محاسبه برای '+num(cohort.length)+' نفر انجام شد.','Calculated for '+num(cohort.length)+(grouped?' experts.':' expert.'),'已计算 '+num(cohort.length)+' 位专家的结果。');
        } catch {output.replaceChildren();fail()}
      };
      task.onerror=task.onmessageerror=()=>{if(worker===task)fail()};
      const answers=g=>cohort.map(r=>({best:r.forms[g].bo,worst:r.forms[g].ow}));
      const canCombine=group>0 && cohort.every(r=>complete(r.forms[0],nl));
      task.postMessage({id,judgments:answers(group),main:canCombine?answers(0):null,parentIndex:group-1});
    } catch {fail()}
  }
  function renderReport(result) {
    const {weights,intervals,diagnostics}=result;
    if (diagnostics?.converged===false || result.parentConverged===false) {
      status.classList.add('is-error');
      output.append(el('p','bw-status bw-bayes-warning',t('همگرایی محاسبات تأیید نشد. پیش از استفاده از این برآوردها، پاسخ‌ها را بررسی کنید.','Convergence was not confirmed. Review the responses before using these estimates.','未能确认收敛，请在采用估算值前检查答卷。')));
    }
    const card=el('section','surface bw-card bw-results-chart bw-bayes-summary');
    const title=el('div','bw-bayes-row');
    title.append(el('h2','',groups[group].title),el('span','bw-bayes-caption',t('میانگین وزن و بازه‌ی معتبر ۹۵٪','Posterior mean and 95% credible interval','后验均值与 95% 可信区间')));
    if (weights.length>1) title.append(button(t('نمودار هم‌پوشانی','Overlap chart','重叠图'),()=>{
      const section=output.querySelector('.bw-bayes-overlap');
      section.querySelector('.vehicle-dropdown-trigger, select:not(.vehicle-native-hidden)')?.focus({preventScroll:true});
      section.scrollIntoView({block:'start'});
    },'bw-bayes-jump'));
    const donut=weightChart(group,weights);
    const ranked=weights.map((_,i)=>i).sort((a,b)=>weights[b]-weights[a]);
    donut.querySelectorAll('.bw-slice-key').forEach((key,position)=>{
      const [lo,hi]=intervals[ranked[position]];
      const interval=el('small','bw-bayes-interval',pct(lo)+t(' تا ',' – ',' 至 ')+pct(hi));
      key.children[1].append(interval);
    });
    card.append(title,donut);
    if(group>0){
      const combined=el('details','bw-bayes-global');
      combined.append(el('summary','',t('سهم زیرشاخص‌ها از وزن کل','Global subcriterion weights','子指标全局权重')));
      if(result.globalWeights){
        combined.append(el('p','',t(
          'وزن شاخص «'+groupTitle(group)+'» برای همین افراد '+pct(result.parentWeight)+' است. سهم کل هر زیرشاخص با فرض استقلال دو سطح از ضرب وزن شاخص اصلی در وزن محلی به دست می‌آید.',
          groupTitle(group)+' accounts for '+pct(result.parentWeight)+' for these respondents. Global means multiply the parent and local means, assuming independent levels.',
          '所选专家给出的主指标权重为 '+pct(result.parentWeight)+'。假设两级独立，全局均值为主指标与局部均值的乘积。')));
        const wrap=el('div','bw-table'),table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
        for(const name of [t('زیرشاخص','Subcriterion','子指标'),t('وزن محلی','Local weight','局部权重'),t('سهم از کل','Global weight','全局权重')]){
          const column=el('th','',name);column.scope='col';head.append(column);
        }
        for(const i of ranked){
          const row=body.insertRow();
          for(const cell of [groups[group].names[i],pct(weights[i]),pct(result.globalWeights[i])])row.insertCell().textContent=cell;
        }
        wrap.append(table);combined.append(wrap);
      }else combined.append(el('p','',t(
        'برای محاسبه‌ی سهم از کل، همه‌ی افراد انتخاب‌شده باید بخش شاخص‌های اصلی را هم تکمیل کرده باشند.',
        'Global weights require completed main comparisons from every selected expert.',
        '计算全局权重需要所有选定专家完成主指标比较。')));
      card.append(combined);
    }
    output.append(card);
    if (weights.length>1) {
      stopChart=overlapChart(output,{names:groups[group].names,group,result,ranked,t,pct,num});
    }
  }
  renderPeople();
  window.BAMCO_DROPDOWNS?.(panel);
}

function overlapChart(output,{names,group,result,ranked,t,pct,num}) {
  const {densities,overlap,probability}=result;
  const card=el('section','surface bw-card bw-bayes-overlap');
  const title=el('div','bw-bayes-row');
  title.append(el('h2','',t('هم‌پوشانی توزیع وزن‌ها','Overlap of weight distributions','权重分布重叠')));
  const others=el('input');
  others.type='checkbox';others.name='bw-others';
  if (names.length>2) {
    const label=el('label','bw-bayes-others');
    label.append(others,document.createTextNode(t('نمایش سایر منحنی‌ها','Show other curves','显示其他曲线')));title.append(label);
  }
  const pickers=el('div','bw-bayes-fields');
  const first=dropdown('bw-first',group?t('زیرشاخص اول','First subcriterion','第一项子指标'):t('شاخص اول','First criterion','第一项指标'),names);
  const second=dropdown('bw-second',group?t('زیرشاخص دوم','Second subcriterion','第二项子指标'):t('شاخص دوم','Second criterion','第二项指标'),names);
  let a=ranked[0], b=ranked[1];
  first.select.value=String(a);second.select.value=String(b);
  pickers.append(first.field,second.field);
  const chart=el('div','bw-bayes-plot');
  const summary=el('div','bw-bayes-measures');
  summary.setAttribute('aria-live','polite');
  const measure=(label,cls)=>{
    const row=el('div',cls),value=el('strong');
    row.append(el('span','',label),value);summary.append(row);return value;
  };
  const shared=measure(t('ضریب هم‌پوشانی','Overlap coefficient','重叠系数'),'bw-bayes-shared');
  const greater=measure(t('احتمال بیشتر بودن وزن اول از دوم','Probability the first weight exceeds the second','第一项权重高于第二项的概率'),'bw-bayes-greater');
  card.append(title,pickers,chart,summary);output.append(card);

  function draw() {
    const svg=(tag,attrs,content)=>{
      const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for (const [attr,value] of Object.entries(attrs)) node.setAttribute(attr,value);
      if (content!=null) node.textContent=content;
      return node;
    };
    const width=Math.max(210,chart.clientWidth||620),height=width<500?254:290;
    const left=width<500?38:54,right=width-24,top=32,base=height-52;
    const plot=svg('svg',{viewBox:'0 0 '+width+' '+height,role:'img',class:'bw-density-plot',direction:'ltr'});
    plot.append(svg('title',{},names[a]+' · '+names[b]+' · '+pct(overlap[a][b])));
    const curves=others.checked?densities:[densities[a],densities[b]];
    const count=densities[0].length-1;
    // Keep the entire visible mass in view, even for narrow 22-criterion distributions.
    let maxIndex=0, peak=0;
    for (const f of curves) {
      const high=Math.max(...f);
      peak=Math.max(peak,high);
      for (let i=count;i>=0;i--) if (f[i]>=high*.001) {maxIndex=Math.max(maxIndex,i);break}
    }
    const xmax=Math.max(.1,Math.min(1,Math.ceil((maxIndex/count+.01)*10)/10));
    const ymax=Math.ceil(peak*1.04);
    const x=i=>left+(right-left)*i/count/xmax, y=v=>base-(base-top)*v/ymax;
    const text=(x,y,str,anchor='middle')=>plot.append(svg('text',{x,y,'text-anchor':anchor},str));
    text(left,17,t('چگالی','Density','密度'),'start');
    text((left+right)/2,height-5,t('وزن','Weight','权重'));
    for(let i=0;i<=4;i++) {
      const value=i*ymax/4;
      plot.append(svg('line',{x1:left,x2:right,y1:y(value),y2:y(value),class:'bw-bayes-grid'}));
      text(left-7,y(value)+4,num(value),'end');
    }
    const ticks=width<460?2:width<760?4:5;
    for(let i=0;i<=ticks;i++) text(left+(right-left)*i/ticks,base+21,pct(i*xmax/ticks));
    const line=f=>f.slice(0,Math.round(count*xmax)+1).map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2)).join('');
    const fill=(f,cls)=>plot.append(svg('path',{d:line(f)+'L'+right+' '+base+'H'+left+'Z',class:cls}));
    const curve=(i,cls)=>{
      const path=svg('path',{d:line(densities[i]),class:cls,fill:'none'});
      path.append(svg('title',{},names[i]));plot.append(path);
    };
    fill(densities[a],'bw-density-first-fill');
    fill(densities[b],'bw-density-second-fill');
    fill(densities[a].map((v,i)=>Math.min(v,densities[b][i])),'bw-density-shared');
    if (others.checked) densities.forEach((_,i)=>{if(i!==a && i!==b)curve(i,'bw-density-other')});
    curve(a,'bw-density-first');curve(b,'bw-density-second');
    chart.replaceChildren(plot);
    shared.textContent=pct(overlap[a][b]);greater.textContent=pct(probability[a][b]);
  }
  function swap(which) {
    const next=Number(which.value);
    if (which===first.select) { if(next===b)b=a; a=next }
    else { if(next===a)a=b; b=next }
    first.select.value=String(a);second.select.value=String(b);
    first.select._refreshDropdown?.();second.select._refreshDropdown?.();
    draw();
  }
  first.select.onchange=()=>swap(first.select);
  second.select.onchange=()=>swap(second.select);
  others.onchange=draw;
  window.BAMCO_DROPDOWNS?.(pickers);
  draw();
  const resize=window.ResizeObserver && new ResizeObserver(()=>{
    if(chart.isConnected)draw();else resize.disconnect();
  });
  resize?.observe(chart);
  return ()=>resize?.disconnect();
}

window.BAMCO_BAYES_RESULTS={mount};
})();
