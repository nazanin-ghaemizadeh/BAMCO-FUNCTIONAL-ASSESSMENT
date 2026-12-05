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
function mount(host,options){
 const li=['fa','en','zh'].indexOf(options.language||'fa'),t=(...texts)=>texts[li],fmt=n=>Number(n).toLocaleString(['fa-IR','en-GB','zh-CN'][li]);
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
 const toolbar=host.querySelector('.assessment-page-toolbar'),save=el('button',t('ذخیره','Save','保存'),'assessment-action assessment-create-action');save.type='button';save.disabled=true;toolbar.append(save);
 const panel=el('section',null,'surface bw-policy-panel'),status=el('p',t('در حال دریافت…','Loading…','正在加载…'),'bw-policy-status');status.setAttribute('role','status');host.append(panel);panel.append(status);
 let state;
 async function load(){try{
  state=await request(options.requestRpc);if(!host.isConnected)return;
  panel.replaceChildren();
  const modes=el('div',null,'bw-policy-modes'),expertList=el('div',null,'bw-policy-experts');
  const radios=[],expertRadios=[];
  for(const [value,name,symbol] of [
   ['equal',t('وزن برابر','Equal weights','等权重'),'balance'],
   ['aggregate',t('وزن تجمیعی','Aggregated weights','综合权重'),'layers'],
   ['expert',t('وزن به ازای خبره خاص','Specific expert','指定专家'),'shield']]){
   const box=el('section',null,'bw-policy-option'),label=el('label',null,'bw-policy-choice'),radio=el('input');radio.type='radio';radio.name='weight-mode';radio.value=value;radio.checked=state.definition.mode===value;radio.disabled=!state.canEdit;
   const badge=el('span',null,'bw-policy-icon'),ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');use.setAttribute('href','./assets/weighting-sections.svg#'+symbol);svg.append(use);badge.append(svg);
   label.append(radio,badge,el('strong',name));box.append(label);modes.append(box);radios.push(radio);
   if(value==='expert')box.append(expertList);
   radio.onchange=()=>{expertList.hidden=value!=='expert';save.disabled=!state.canEdit;status.textContent=''};
  }
  for(const expert of state.experts||[]){
   const label=el('label',null,'bw-expert-pick'),radio=el('input');radio.type='radio';radio.name='weight-expert';radio.value=expert.id;radio.checked=state.definition.expertId===expert.id;radio.disabled=!state.canEdit;
   radio.onchange=()=>status.textContent='';label.append(radio,el('span',expert.name));expertList.append(label);expertRadios.push(radio);
  }
  if(!expertRadios.length)expertList.append(el('p',t('هنوز وزنی توسط خبرگان ثبت نشده است.','No expert weights are recorded yet.','尚无专家权重。')));
  expertList.hidden=state.definition.mode!=='expert';
  panel.append(modes,status);status.textContent='';save.disabled=!state.canEdit;
  save.onclick=async()=>{
   const mode=radios.find(r=>r.checked).value,expertId=expertRadios.find(r=>r.checked)?.value;
   if(mode==='expert'&&!expertId){status.textContent=t('ابتدا یک خبره انتخاب کنید.','Select an expert first.','请先选择专家。');return}
   if(mode==='aggregate'&&!(state.experts||[]).length){status.textContent=t('هنوز وزنی توسط خبرگان ثبت نشده است.','No expert weights are recorded yet.','尚无专家权重。');return}
   save.disabled=true;radios.forEach(r=>r.disabled=true);expertRadios.forEach(r=>r.disabled=true);
   try{state=await request(options.requestRpc,{operation:'save',definition:{...state.definition,mode,expertId:mode==='expert'?expertId:null},expected_revision:state.revision});status.textContent=t('ذخیره شد؛ وزن انتخاب‌شده در نتایج پرونده‌ها اعمال می‌شود.','Saved; the selected weights apply to case results.','已保存，所选权重将应用于档案结果。')}
   catch(error){status.textContent=error.code==='conflict'?t('تنظیمات هم‌زمان تغییر کرده است؛ صفحه را دوباره باز کنید.','Settings changed elsewhere; reopen this page.','设置已更改，请重新打开页面。'):t('ذخیره انجام نشد. دوباره تلاش کنید.','Could not save. Please retry.','无法保存，请重试。')}
   finally{save.disabled=false;radios.forEach(r=>r.disabled=false);expertRadios.forEach(r=>r.disabled=false)}
  };
 }catch{status.replaceChildren(document.createTextNode(t('دریافت تنظیمات انجام نشد. ','Could not load settings. ','无法加载设置。')));const retry=el('button',t('تلاش مجدد','Retry','重试'),'assessment-action');retry.type='button';retry.onclick=load;status.append(retry)}}
 load();
}
window.BAMCO_WEIGHTING_POLICY={aggregate,score,number,request,mount,active:null};
})();
