(() => {
'use strict';
const number=v=>String(v??'').trim()===''?NaN:Number(String(v).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬]/g,'').replace('٫','.'));
function aggregate(experts,coefficients={}){
 const groups={};
 for(const expert of experts){
  const factor=Object.hasOwn(coefficients,expert.id)?number(coefficients[expert.id]):1;
  if(!Number.isFinite(factor)||factor<=0)continue;
  for(const [key,weights] of Object.entries(expert.weights||{})){
   if(key==='0'||!Array.isArray(weights)||!weights.length||weights.some(w=>!Number.isFinite(w)||w<0))continue;
   const total=weights.reduce((a,b)=>a+b,0);if(!total)continue;
   const group=groups[key]??={sum:Array(weights.length).fill(0),factors:0,count:0};
   if(group.sum.length!==weights.length)continue;
   weights.forEach((w,i)=>group.sum[i]+=w/total*factor);group.factors+=factor;group.count++;
  }
 }
 return Object.fromEntries(Object.entries(groups).map(([key,g])=>[key,g.sum.map(w=>w/g.factors)]));
}
function score(entries,group){
 const active=window.BAMCO_WEIGHTING_POLICY.active;
 if(!active)return {avg:entries.length?entries.reduce((sum,e)=>sum+e.value,0)/entries.length:null,fallback:false};
 const canonical=s=>String(s||'').replace(/ي/g,'ی').replace(/ك/g,'ک').trim();
 const catalog=window.BAMCO_WEIGHTING_CATALOG?.[group-1],weights=active.mode==='equal'?null:active.weights?.[group];
 const subgroups=new Map();let fallback=active.mode!=='equal'&&!weights;
 for(const entry of entries){
  const index=catalog?.items.findIndex(item=>canonical(item[0])===canonical(entry.sub))??-1;
  const key=index>=0?String(index):'custom:'+canonical(entry.sub);
  if(!subgroups.has(key))subgroups.set(key,{sum:0,count:0,weight:weights&&index>=0?weights[index]:1/(catalog?.items.length||1)});
  if(weights&&index<0)fallback=true;
  const row=subgroups.get(key);row.sum+=entry.value;row.count++;
 }
 const groups=[...subgroups.values()],sum=groups.reduce((total,row)=>total+row.weight,0);
 return {avg:sum?groups.reduce((total,row)=>total+row.sum/row.count*row.weight,0)/sum:null,fallback};
}
async function request(rpc,args={}){const {data,error}=await rpc('bamco_weighting_policy',args);if(error)throw error;if(!data)throw Object.assign(new Error('Conflict'),{code:'conflict'});return data}

// A results selection is a preview in this tab. Only an explicit save changes case scores.
const selectionKey=()=>'bamco-weighting-preview:'+window.BAMCO_PORTAL?.user?.id;
function remember(value,revision){
  if(!window.BAMCO_PORTAL?.user?.id)return;
  try{
    if(value) sessionStorage.setItem(selectionKey(),JSON.stringify({...value,revision}));
    else sessionStorage.removeItem(selectionKey());
  }catch{}
}
function selection(policy){
  if(window.BAMCO_PORTAL?.user?.id)try{
    const preview=JSON.parse(sessionStorage.getItem(selectionKey()));
    if(preview && preview.revision===policy?.revision && ['single','group'].includes(preview.mode) &&
      Number.isInteger(preview.group) && Array.isArray(preview.ids))return preview;
  }catch{}
  const saved=policy?.definition;
  if(saved?.method==='bayesian-bwm' && saved.mode!=='equal' && saved.ids?.length){
    return {group:saved.group,mode:saved.mode==='expert'?'single':'group',ids:saved.ids};
  }
}
function mount(host,{language,requestRpc,credentials,groupTitle,items,weightChart,workerUrl}){
  const li=['fa','en','zh'].indexOf(language),t=(...texts)=>texts[li],fmt=n=>n.toLocaleString(['fa-IR','en-GB','zh-CN'][li]);
  const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
  const button=(label,cls)=>{const b=el('button',label,'assessment-action '+cls);b.type='button';return b};
  const api=window.BAMCO_BAYES_RESULTS;
  const toolbar=host.querySelector('.assessment-page-toolbar');
  const save=button(t('ذخیره','Save','保存'),'assessment-create-action bw-policy-save');
  save.disabled=true;toolbar.append(save);
  const panel=el('section',null,'surface bw-card bw-bayes-controls bw-policy-panel');
  const output=el('div',null,'bw-bayes-output');
  const status=el('div',null,'bw-policy-status');status.setAttribute('role','status');
  host.append(panel,output);
  const groups=Array.from({length:items(0).length+1},(_,g)=>({
    names:items(g),title:g?t('زیرشاخص‌های ','Subcriteria · ','子指标 · ')+groupTitle(g):groupTitle(0)
  }));
  function error(message,retry){
    status.classList.add('is-error');
    status.replaceChildren(document.createTextNode(message+' '));
    if(retry){
      const again=button(t('تلاش مجدد','Retry','重试'),'bw-policy-retry');
      again.onclick=retry;status.append(again);
    }
  }
  async function load(){
    panel.replaceChildren(status);output.replaceChildren();save.disabled=true;
    status.classList.remove('is-error');
    status.textContent=t('در حال دریافت…','Loading…','正在加载…');
    try{
      const data=await request(requestRpc,{operation:'editor',definition:credentials});
      if(!host.isConnected)return;
      if(!data.canEdit)return error(t('اجازهٔ تغییر تنظیمات را ندارید.','You cannot edit these settings.','您无权更改此设置。'));
      editor(data);
    }catch{error(t('دریافت تنظیمات انجام نشد.','Could not load settings.','无法加载设置。'),load)}
  }
  function editor(state){
    const choices=[
      ['equal',t('وزن برابر','Equal weights','等权重'),'balance'],
      ['expert',t('وزن‌دهی انفرادی','Individual','个人赋权'),'person'],
      ['aggregate',t('وزن‌دهی گروهی','Group','群组赋权'),'layers']
    ];
    const people=(state.experts||[]).filter(r=>groups.some((g,i)=>api.complete(r.forms?.[i],g.names.length)));
    const fromResults=selection(state);
    const valid=fromResults?.ids.length && fromResults.ids.every(id=>people.some(r=>r.id===id));
    const picks={expert:new Set(),aggregate:new Set()};
    let mode=valid?(fromResults.mode==='single'?'expert':'aggregate'):'equal';
    if(valid)picks[mode]=new Set(fromResults.ids);
    let group=valid?fromResults.group:state.definition.group;
    if(!groups[group])group=Math.max(0,groups.findIndex((g,i)=>people.some(r=>api.complete(r.forms[i],g.names.length))));
    const row=el('div',null,'bw-bayes-row bw-policy-head');
    const active=el('span',null,'bw-policy-saved');
    function showSaved(){
      const saved=choices.find(c=>c[0]===state.definition.mode);
      active.textContent=t('روش ذخیره‌شده · ','Saved mode · ','已保存 · ')+(saved||choices[0])[1];
    }
    showSaved();
    const jump=button(t('مشاهدهٔ نمودار','View chart','查看图表'),'bw-bayes-jump');
    jump.onclick=()=>output.querySelector('.bw-results-chart')?.scrollIntoView({block:'start'});
    row.append(el('h2',t('روش وزن‌دهی','Weighting method','赋权方式')),active,jump);
    const modes=el('div',null,'bw-policy-modes');
    modes.setAttribute('role','radiogroup');modes.setAttribute('aria-label',row.firstChild.textContent);
    for(const [key,name,symbol] of choices){
      const item=el('label',null,'bw-policy-choice'),radio=el('input');
      radio.type='radio';radio.name='weight-mode';radio.value=key;radio.checked=mode===key;
      const badge=el('span',null,'bw-policy-icon'),ns='http://www.w3.org/2000/svg';
      const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
      svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
      use.setAttribute('href','./assets/weighting-sections.svg#'+symbol);svg.append(use);badge.append(svg);
      item.append(radio,badge,el('strong',name));modes.append(item);
      radio.onchange=()=>{
        mode=key;
        if(mode!=='equal' && !picks[mode].size){
          const n=mode==='expert'?1:2;
          const eligible=g=>people.filter(r=>api.complete(r.forms[g],groups[g].names.length));
          if(eligible(group).length<n){
            const next=groups.findIndex((_,g)=>eligible(g).length>=n);
            if(next>=0)group=next;
          }
          const available=eligible(group);
          const initial=available.length>=n?available:people;
          for(const person of mode==='expert'?initial.slice(0,1):initial)picks[mode].add(person.id);
        }
        renderPeople();preview(true);
      };
    }
    const picker=el('div',null,'bw-policy-people');
    const heading=el('div',null,'bw-bayes-row');
    const toggle=button('','bw-bayes-all');
    heading.append(el('strong',t('انتخاب خبرگان','Select experts','选择专家')),toggle);
    const experts=el('div',null,'bw-policy-experts bw-bayes-people');picker.append(heading,experts);
    const foot=el('div',null,'bw-policy-foot'),field=el('label',t('سطح و شاخص','Criterion level','指标层级'),'bw-bayes-field');
    const select=el('select');select.name='bw-group';field.append(select);
    groups.forEach((g,i)=>select.append(new Option(g.title,String(i))));
    select.onchange=()=>{group=Number(select.value);preview(false)};
    foot.append(field,status);panel.replaceChildren(row,modes,picker,foot);
    const cohort=()=>people.filter(r=>picks[mode]?.has(r.id));
    const covered=rows=>groups.map((_,g)=>g).filter(g=>rows.length&&rows.every(r=>api.complete(r.forms[g],groups[g].names.length)));
    toggle.onclick=()=>{
      picks.aggregate=cohort().length===people.length?new Set():new Set(people.map(r=>r.id));
      renderPeople();preview(true);
    };
    function renderPeople(){
      picker.hidden=mode==='equal'||!people.length;
      toggle.hidden=mode!=='aggregate'||people.length<2;
      experts.replaceChildren();
      if(mode==='equal')return;
      for(const person of people){
        const label=el('label',null,'bw-bayes-person'),box=el('input');
        box.type=mode==='aggregate'?'checkbox':'radio';box.name='weight-expert';box.value=person.id;
        box.checked=picks[mode].has(person.id);
        box.onchange=()=>{
          if(mode==='expert')picks.expert.clear();
          if(box.checked)picks[mode].add(person.id);else picks[mode].delete(person.id);
          preview(true);
        };
        label.append(box,el('bdi',person.name));experts.append(label);
      }
    }

    // One background fit per completed section. Reuse its exact means on save.
    let stopChart,task,seq=0,saving=false;
    const cache=new Map();
    function cancel(){
      if(!task)return;
      task.worker.terminate();task.reject(new Error('Cancelled'));task=null;
    }
    const observer=new MutationObserver(()=>{
      if(!host.isConnected || !modes.isConnected){observer.disconnect();seq++;cancel();stopChart?.()}
    });
    observer.observe(document.body,{childList:true,subtree:true});
    function fit(rows,g){
      const judgments=api.judgments(rows,g),key=JSON.stringify(judgments);
      if(cache.has(key))return Promise.resolve(cache.get(key));
      return new Promise((resolve,reject)=>{
        const worker=new Worker(workerUrl);
        task={worker,reject};
        const finish=result=>{
          if(worker!==task?.worker)return;
          worker.terminate();task=null;
          if(!result)return reject(new Error('Calculation failed'));
          if(cache.size>=20)cache.delete(cache.keys().next().value);
          cache.set(key,result);resolve(result);
        };
        worker.onmessage=({data})=>finish(data.result);
        worker.onerror=worker.onmessageerror=()=>finish();
        worker.postMessage({id:g,judgments});
      });
    }
    async function preview(move){
      const current=++seq;
      cancel();stopChart?.();stopChart=null;output.replaceChildren();
      status.classList.remove('is-error');save.disabled=true;jump.disabled=true;
      const rows=cohort(),shared=covered(rows);
      toggle.textContent=rows.length===people.length?t('لغو انتخاب همه','Clear all','取消全选'):t('انتخاب همه','Select all','全选');
      if(move && shared.length && !shared.includes(group))group=shared[0];
      select.value=String(group);select._refreshDropdown?.();
      if(mode!=='equal' && (!rows.length||mode==='aggregate'&&rows.length<2)){
        status.textContent=!people.length?t('هنوز پاسخ کاملی ثبت نشده است.','No complete sections yet.','暂无完整答卷。'):
          mode==='aggregate'?t('حداقل دو خبره را انتخاب کنید.','Select at least two experts.','请至少选择两位专家。'):t('یک خبره را انتخاب کنید.','Select an expert.','请选择一位专家。');
        return;
      }
      if(mode!=='equal'&&!shared.length){
        status.textContent=t('این افراد بخش مشترکی را کامل نکرده‌اند. انتخاب خبرگان را تغییر دهید.','No section was completed by all selected experts. Adjust your selection.','所选专家没有共同完成的部分，请调整选择。');
        return;
      }
      const {title,names}=groups[group];
      const equal=mode==='equal'||!shared.includes(group);
      status.textContent=t('در حال محاسبهٔ وزن‌ها…','Calculating weights…','正在计算权重…');
      try{
        const result=equal?{weights:names.map(()=>1/names.length)}:await fit(rows,group);
        if(seq!==current||!host.isConnected)return;
        stopChart=api.renderReport(output,{li,group,title,names,weightChart,result});
        status.textContent=mode==='equal'?t('در هر بخش، همهٔ گزینه‌ها وزن یکسان دارند.','All items within each section have equal weight.','各部分内的指标权重相同。'):
          equal?t('این بخش را همهٔ افراد منتخب تکمیل نکرده‌اند. وزن برابر اعمال می‌شود.','This section is incomplete for the selected panel. Equal weights apply.','所选人员未全部完成本部分，使用等权重。'):
          shared.length===groups.length?t('وزن بیزی برای تمام بخش‌ها محاسبه می‌شود.','Bayesian weights apply to every section.','所有部分均采用贝叶斯权重。'):
          t('وزن بیزی برای '+fmt(shared.length)+' بخش از '+fmt(groups.length)+' بخش محاسبه می‌شود. سایر بخش‌ها وزن برابر دارند.',
            'Bayesian weights apply to '+fmt(shared.length)+' of '+fmt(groups.length)+' sections. Other sections use equal weights.',
            '共 '+fmt(groups.length)+' 部分，'+fmt(shared.length)+' 部分采用贝叶斯权重，其余采用等权重。');
        save.disabled=false;jump.disabled=false;
      }catch{if(seq===current)error(t('محاسبه انجام نشد.','Could not calculate weights.','计算失败。'),()=>preview(false))}
    }
    save.onclick=async()=>{
      if(saving||save.disabled)return;
      saving=true;save.disabled=true;panel.inert=true;
      const rows=cohort(),shared=covered(rows);
      const weights={};
      const draft={method:'bayesian-bwm',mode,group,ids:rows.map(r=>r.id),versions:Object.fromEntries(rows.map(r=>[r.id,r.version])),weights};
      const current=seq;
      let conflict=false;
      try{
        for(const [i,g] of shared.entries()){
          status.textContent=t('محاسبهٔ بخش '+fmt(i+1)+' از '+fmt(shared.length),'Calculating section '+fmt(i+1)+' of '+fmt(shared.length),'正在计算第 '+fmt(i+1)+' / '+fmt(shared.length)+' 个部分');
          const result=await fit(rows,g);
          if(current!==seq||!host.isConnected)return;
          weights[g]=result.weights;
        }
        status.textContent=t('در حال ذخیره…','Saving…','正在保存…');
        const next=await request(requestRpc,{operation:'save_bayes',definition:draft,expected_revision:state.revision});
        state=next;window.BAMCO_WEIGHTING_POLICY.active=next.effective;
        remember(null);showSaved();
        status.classList.remove('is-error');
        status.textContent=t('ذخیره شد. وزن‌ها هنگام باز کردن پرونده‌ها اعمال می‌شوند.','Saved. Weights apply when cases open.','已保存，打开档案时将应用新权重。');
      }catch(e){
        if(current!==seq)return;
        conflict=e.code==='conflict';
        if(conflict)error(t('پاسخ‌ها یا تنظیمات تغییر کرده‌اند. داده‌ها را دوباره دریافت کنید.','Responses or settings changed. Reload them before saving.','答卷或设置已变更，请重新加载。'),load);
        else error(t('ذخیره انجام نشد. دوباره تلاش کنید.','Could not save. Please retry.','保存失败，请重试。'));
      }finally{saving=false;panel.inert=false;save.disabled=conflict}
    };
    renderPeople();preview(true);
    window.BAMCO_DROPDOWNS?.(panel);
  }
  load();
}
window.BAMCO_WEIGHTING_POLICY={aggregate,score,number,request,mount,selection,remember,active:null};
})();
