// Results and settings render the same posterior for the same completed comparisons.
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

function mount(host,{rows,li,weightChart,groupTitle,items,workerUrl,initial,onCalculated}) {
  const t=(fa,en,zh)=>[fa,en,zh][li], locale=['fa-IR','en-GB','zh-CN'][li];
  const num=n=>n.toLocaleString(locale,{maximumFractionDigits:2});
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
  const previous=groups[initial?.group];
  if (previous && picks[initial.mode] && Array.isArray(initial.ids)
      && initial.ids.every(id=>previous.experts.some(r=>r.id===id))) {
    group=initial.group;grouped=initial.mode==='group';
    groupPick.select.value=String(group);
    picks[initial.mode]=new Set(initial.ids);
  }
  const chosen=()=>grouped?picks.group:picks.single;
  const selected=()=>groups[group].experts.filter(r=>chosen().has(r.id));
  for (const [value,name] of [['single',t('تک‌نفره','Individual','个人')],['group',t('گروهی','Group','群组')]]) {
    const label=el('label'),input=el('input');
    input.type='radio';input.name='bw-mode';input.value=value;input.checked=grouped?value==='group':value==='single';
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
          stopChart=renderReport(output,{li,group,title:groups[group].title,names:groups[group].names,weightChart,result:data.result});
          onCalculated?.({group,mode:grouped?'group':'single',ids:cohort.map(r=>r.id)});
          status.textContent=data.result.diagnostics?.converged===false
            ?t('نتیجه نیاز به بررسی دارد.','Review these estimates.','请复核估算值。')
            :t('محاسبه برای '+num(cohort.length)+' نفر انجام شد.','Calculated for '+num(cohort.length)+(grouped?' experts.':' expert.'),'已计算 '+num(cohort.length)+' 位专家的结果。');
        } catch {output.replaceChildren();fail()}
      };
      task.onerror=task.onmessageerror=()=>{if(worker===task)fail()};
      task.postMessage({id,judgments:judgments(cohort,group)});
    } catch {fail()}
  }
  renderPeople();
  window.BAMCO_DROPDOWNS?.(panel);
}

function judgments(cohort,group){
  return cohort.map(r=>({best:r.forms[group].bo,worst:r.forms[group].ow}));
}

function renderReport(output,{li,group,title,names,weightChart,result}){
  const t=(fa,en,zh)=>[fa,en,zh][li],locale=['fa-IR','en-GB','zh-CN'][li];
  const pct=n=>n.toLocaleString(locale,{style:'percent',maximumFractionDigits:2});
  const num=n=>n.toLocaleString(locale,{maximumFractionDigits:2});
  const {weights,intervals,diagnostics}=result;
  if (diagnostics?.converged===false) {
    output.append(el('p','bw-status bw-bayes-warning',t('همگرایی محاسبات تأیید نشد. پیش از استفاده از این برآوردها، پاسخ‌ها را بررسی کنید.','Convergence was not confirmed. Review the responses before using these estimates.','未能确认收敛，请在采用估算值前检查答卷。')));
  }
  const card=el('section','surface bw-card bw-results-chart bw-bayes-summary');
  const head=el('div','bw-bayes-row');
  head.append(el('h2','',title));
  const compare=weights.length>1 && result.densities;
  if (compare) head.append(button(t('نمودار هم‌پوشانی','Overlap chart','重叠图'),()=>{
    const section=output.querySelector('.bw-bayes-overlap');
    section.querySelector('.vehicle-dropdown-trigger, select:not(.vehicle-native-hidden)')?.focus({preventScroll:true});
    section.scrollIntoView({block:'start'});
  },'bw-bayes-jump'));
  const donut=weightChart(group,weights);
  const ranked=weights.map((_,i)=>i).sort((a,b)=>weights[b]-weights[a]);
  donut.querySelectorAll('.bw-slice-key').forEach((key,position)=>{
    const value=el('span','bw-bayes-value');
    value.append(key.lastElementChild);
    if(intervals){
      const [lo,hi]=intervals[ranked[position]];
      const interval=el('small','bw-bayes-interval',pct(lo)+t(' تا ',' – ',' 至 ')+pct(hi));
      interval.title=t('بازه معتبر ۹۵٪','95% credible interval','95% 可信区间');
      interval.setAttribute('aria-label',interval.title+' '+interval.textContent);
      value.append(interval);
    }
    key.append(value);
  });
  card.append(head,donut);output.append(card);
  if(compare)return overlapChart(output,{names,group,result,ranked,t,pct,num});
}

function overlapChart(output,{names,group,result,ranked,t,pct,num}) {
  const {densities,overlap,probability,weights}=result;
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
  for (const [index,picker] of [first,second].entries()) {
    picker.select.value=String(ranked[index]);
    const key=el('span','bw-density-key');
    picker.mean=el('bdi');
    picker.mean.dir='ltr';
    const badge=el('span','bw-density-mean',t('میانگین','Mean','均值')+' ');
    badge.append(picker.mean);
    key.append(picker.field.firstChild,badge);
    picker.field.prepend(key);
    pickers.append(picker.field);
  }
  const chart=el('div','bw-bayes-plot');
  const summary=el('div','bw-bayes-measures');
  summary.setAttribute('aria-live','polite');
  const measure=(label,cls)=>{
    const row=el('div',cls),value=el('strong');
    row.append(el('span','',label),value,el('div','bw-density-track'));summary.append(row);
    return fraction=>{
      value.textContent=pct(fraction);
      row.style.setProperty('--fraction',fraction*100+'%');
    };
  };
  const shared=measure(t('ضریب هم‌پوشانی','Overlap coefficient','重叠系数'),'bw-bayes-shared');
  const greater=measure(t('احتمال بیشتر بودن وزن اول از دوم','Probability the first weight exceeds the second','第一项权重高于第二项的概率'),'bw-bayes-greater');
  card.append(title,pickers,chart,summary);output.append(card);

  const id='bw-density-'+(overlapChart.sequence=(overlapChart.sequence||0)+1);
  const svg=(tag,attrs,content)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [attr,value] of Object.entries(attrs)) node.setAttribute(attr,value);
    if (content!=null) node.textContent=content;
    return node;
  };
  function draw() {
    const a=Number(first.select.value),b=Number(second.select.value);
    const width=Math.max(210,chart.clientWidth||620),small=width<500,height=small?264:338;
    const left=small?53:76,right=width-(small?22:34),top=24,base=height-(small?56:64);
    const plot=svg('svg',{viewBox:'0 0 '+width+' '+height,role:'img',class:'bw-density-plot',direction:'ltr'});
    const similarity=a===b?1:overlap[a][b];
    plot.append(svg('title',{},names[a]+' · '+names[b]+' · '+pct(similarity)));
    const defs=svg('defs',{});
    plot.append(defs);
    const fade=(key,start,end)=>{
      const gradient=svg('linearGradient',{id:id+key,x1:0,y1:0,x2:0,y2:1});
      gradient.append(svg('stop',{offset:0,'stop-color':start}),svg('stop',{offset:1,'stop-color':end}));
      defs.append(gradient);
      return 'url(#'+id+key+')';
    };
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
    const quantum=peak<3?1:peak<8?2:4;
    const ymax=Math.max(1,Math.ceil(peak*1.08/quantum))*quantum;
    const x=i=>left+(right-left)*i/count/xmax, y=v=>base-(base-top)*v/ymax;
    const text=(x,y,str,anchor='middle')=>plot.append(svg('text',{x,y,'text-anchor':anchor},str));
    plot.append(svg('text',{class:'bw-density-y-title',transform:'translate('+(small?15:24)+' '+(top+base)/2+') rotate(-90)','text-anchor':'middle'},t('چگالی','Density','密度')));
    plot.append(svg('text',{class:'bw-density-x-title',x:(left+right)/2,y:height-10,'text-anchor':'middle'},t('وزن','Weight','权重')));
    for(let i=0;i<=4;i++) {
      const value=i*ymax/4;
      plot.append(svg('line',{x1:left,x2:right,y1:y(value),y2:y(value),class:i?'bw-bayes-grid':'bw-density-base'}));
      text(left-(small?6:11),y(value)+5,num(value),'end');
    }
    const ticks=width<320?2:width<580?4:width<880?5:10;
    for(let i=0;i<=ticks;i++) {
      const tickX=left+(right-left)*i/ticks;
      plot.append(svg('line',{x1:tickX,x2:tickX,y1:top,y2:base,class:'bw-bayes-grid bw-density-x-grid'}));
      text(tickX,base+22,pct(i*xmax/ticks));
    }
    // Monotone cubic interpolation through the sampled densities. Tangents
    // flatten at turning points to avoid negative values and invented peaks.
    const line=f=>{
      const end=Math.round(count*xmax);
      let path='M'+left+' '+y(f[0]).toFixed(2),slope=0;
      for(let i=1;i<=end;i++){
        const d=f[i]-f[i-1],next=i<end?f[i+1]-f[i]:0;
        const tangent=d*next>0?2*d*next/(d+next):0;
        path+='C'+x(i-2/3).toFixed(2)+' '+y(f[i-1]+slope/3).toFixed(2)+' '+
          x(i-1/3).toFixed(2)+' '+y(f[i]-tangent/3).toFixed(2)+' '+x(i).toFixed(2)+' '+y(f[i]).toFixed(2);
        slope=tangent;
      }
      return path;
    };
    const curve=(i,d,cls)=>{
      const path=svg('path',{d,class:cls,fill:'none'});
      path.append(svg('title',{},names[i]));plot.append(path);
    };
    const one=line(densities[a]),two=line(densities[b]),close='L'+right+' '+base+'H'+left+'Z';
    plot.append(svg('path',{d:one+close,class:'bw-density-first-fill',fill:fade('a','#78d7c5','#ebf9f6')}));
    plot.append(svg('path',{d:two+close,class:'bw-density-second-fill',fill:fade('b','#bea8f3','#f4f0ff')}));
    // Clip the two fills to their true common region, including crossings between samples.
    const clip=svg('clipPath',{id:id+'clip'});
    clip.append(svg('path',{d:one+close}));defs.append(clip);
    plot.append(svg('path',{d:two+close,class:'bw-density-shared','clip-path':'url(#'+id+'clip)',fill:fade('shared','#f0b050','#ffeccb')}));
    if (others.checked) densities.forEach((f,i)=>{if(i!==a && i!==b)curve(i,line(f),'bw-density-other')});
    curve(a,one,'bw-density-first');curve(b,two,'bw-density-second');
    chart.replaceChildren(plot);
    first.mean.textContent=pct(weights[a]);second.mean.textContent=pct(weights[b]);
    shared(similarity);
    // The engine splits ties. A weight is never strictly greater than itself.
    greater(a===b?0:probability[a][b]);
  }
  first.select.onchange=second.select.onchange=others.onchange=draw;
  window.BAMCO_DROPDOWNS?.(pickers);
  draw();
  const resize=window.ResizeObserver && new ResizeObserver(()=>{
    if(chart.isConnected)draw();else resize.disconnect();
  });
  resize?.observe(chart);
  return ()=>resize?.disconnect();
}

window.BAMCO_BAYES_RESULTS={mount,complete,judgments,renderReport};
})();
