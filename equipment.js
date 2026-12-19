// An absent List ID has no decision. Only explicit choices belong in the report.
(()=>{
'use strict';
const art=window.BAMCO_REPORT_ART;
const language=()=>window.BAMCO_I18N?.language||'fa';
const pick=values=>values[{fa:0,en:1,zh:2}[language()]]?.trim()||values[0];
const n=value=>value.toLocaleString(language()==='fa'?'fa-IR':language());
const safe=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const labels={
 F:['آپشن‌های کارخانه‌ای','Factory options','原厂配置'],
 A:['اکسسوری‌ها','Accessories','附件'],
 all:['همه','All','全部'],
 groups:['همه دسته‌ها','All categories','所有类别'],
 group:['دسته‌بندی','Category','类别'],
 kind:['نوع','Type','类型'],
 name:['نام تجهیز','Item','装备名称'],
 query:['جست‌وجوی آپشن یا اکسسوری','Search equipment','搜索配置或附件'],
 present:['دارد','Present','已配备'],
 optional:['ندارد و الزامی نیست','Absent, not required','未配备且非必需'],
 required:['ندارد و الزامی است','Required but missing','必需但未配备'],
 presentTitle:['تجهیزات موجود','Installed equipment','已配备项目'],
 requiredTitle:['تجهیزات الزامی و ناموجود','Missing required equipment','缺少的必需项目'],
 empty:['موردی ثبت نشده است.','No items recorded.','暂无记录。'],
 noMatch:['موردی پیدا نشد.','No matches.','无匹配项目。'],
 choice:['وضعیت','Status','状态'],
 reset:['پاک کردن فیلترها','Clear filters','清除筛选'],
 archived:['بایگانی‌شده','Archived','已归档'],
};
const t=key=>pick(labels[key]);
function normalize(value){
 return String(value).normalize('NFKC').toLowerCase().replace(/ي|ى/g,'ی').replace(/ك/g,'ک').replace(/[آأإ]/g,'ا')
  .replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[\s\u064b-\u065f\u200c\u200d\-_./()]+/g,'');
}
const states=['present','required','optional'];
const choices=()=>window.BAMCO_ASSESSMENT.mission('equipment:general');
// Read the current catalog at use time. The shared store can load after this script.
function caseGroups(values){
 const store=window.BAMCO_EQUIPMENT_STORE;
 if(!store)return window.BAMCO_EQUIPMENT_CATALOG.map(({title,art,items})=>({
  id:items[0][0],kind:items[0][0][0],title,art,items:items.map(([id,...name])=>({id,name}))
 }));
 const validId=/^[FA]\d{3,10}$/;
 const groups=new Map();
 for(const category of store.categories()){
  if(validId.test(category.id)&&['F','A'].includes(category.kind))groups.set(category.id,{...category,items:[]});
 }
 for(const {id,groupId,name,deleted} of store.items()){
  const group=groups.get(groupId);
  if(!group||!validId.test(id)||(deleted&&!states.includes(values[id])))continue;
  group.items.push({id,name,deleted});
 }
 return [...groups.values()].filter(g=>g.items.length);
}
function selected(){
 const source=choices(),groups=caseGroups(source);
 return states.filter(state=>state!=='optional').map(state=>{
  const sections=[];
  let count=0;
  for(const g of groups){
   const names=g.items.filter(item=>source[item.id]===state).map(item=>pick(item.name));
   if(!names.length)continue;
   count+=names.length;
   sections.push({kind:t(g.kind),category:pick(g.title),art:g.art,names});
  }
  return {state,count,title:t(state+'Title'),sections};
 });
}
const keyIcon=state=>art.image(state==='present'?'C1':'review');
function overview(){
 const data=selected();
 if(!data.some(row=>row.count))return '';
 return `<button type="button" class="eq-preview" data-show-equipment data-no-translate>
  <span>${art.image('equipment')}${safe(pick(window.BAMCO_DASHBOARD_TEXT.equipment))}</span>
  ${data.map(g=>`<span class="eq-${g.state}">${g.title}<b>${n(g.count)}</b></span>`).join('')}
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;
}
function dashboard(){
 return `<div class="eq-results" data-no-translate>${selected().map(g=>`<section class="eq-${g.state}">
  <header>${keyIcon(g.state)}<h3>${g.title}</h3><b>${n(g.count)}</b></header>
  ${g.sections.map(group=>`<article><div>${art.image(group.art)}<div><small>${group.kind}</small><h4>${safe(group.category)}</h4></div></div>
   <ul>${group.names.map(name=>`<li>${safe(name)}</li>`).join('')}</ul></article>`).join('')||`<p class="report-empty">${t('empty')}</p>`}
 </section>`).join('')}</div>`;
}
function report(){
 return selected().filter(g=>g.count).map(g=>({
  state:g.state,label:g.title,title:g.title+' · '+n(g.count),heads:[t('kind'),t('group'),t('name')],
  rows:g.sections.flatMap(group=>group.names.map(name=>[group.kind,group.category,name]))
 }));
}

let session;
function mount(host,generation,locked,commit){
 if(!session||session.generation!==generation)session={generation,kind:'all',group:'',state:'all',query:'',open:new Set()};
 const view=session;
 const matchKind=g=>view.kind==='all'||g.kind===view.kind;
 const by=key=>host.querySelector('[data-eq-'+key+']');
 let groups;
 const itemsById=new Map();
 function render(){
  groups=caseGroups(choices());
  itemsById.clear();
  for(const group of groups)for(const item of group.items){
   item.search=normalize([item.id,...item.name,...group.title].join('|'));
   itemsById.set(item.id,item);
  }
  if(view.group&&!groups.some(g=>g.id===view.group&&matchKind(g)))view.group='';
  const kinds=['all','F','A'],symbols=['equipment','car0','C12'];
  host.innerHTML=`<div class="eq-kinds" role="group" aria-label="${t('kind')}">${kinds.map((kind,i)=>{
   const count=groups.reduce((sum,g)=>sum+(kind==='all'||kind===g.kind?g.items.length:0),0);
   return `<button type="button" data-eq-kind="${kind}" aria-pressed="${kind===view.kind}" style="${art.style(symbols[i])}">
    ${art.image(symbols[i])}<span>${t(kind)}</span><b>${n(count)}</b></button>`;
  }).join('')}</div>
  <div class="eq-filters">
   <div class="eq-tools">
    <label class="eq-search"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5"/></svg>
     <input type="search" data-eq-query aria-label="${t('query')}" placeholder="${t('query')}" autocomplete="off"></label>
    <select data-eq-group aria-label="${t('group')}"><option value="">${t('groups')}</option>
     ${groups.filter(matchKind).map(g=>`<option value="${g.id}"${view.group===g.id?' selected':''}>${safe(pick(g.title))}${view.kind==='all'?' · '+t(g.kind):''}</option>`).join('')}
    </select>
   </div>
   <div class="eq-state-bar"><div role="group" aria-label="${t('choice')}">
     ${['all',...states].map(state=>`<button class="eq-${state}" type="button" data-eq-state="${state}" aria-pressed="${state===view.state}">${t(state)}<b></b></button>`).join('')}
    </div><button type="button" class="eq-reset" data-eq-reset>${t('reset')}</button>
   </div>
  </div>
  <div class="eq-list" data-eq-list></div>`;
  by('query').value=view.query;
  window.BAMCO_DROPDOWNS?.(host);
  list();
 }
 function controls(items,values){
  return items.map(({id,name,deleted})=>`<div class="eq-item" data-eq-item="${id}" role="group" aria-labelledby="eq-${id}">
   <span id="eq-${id}">${safe(pick(name))}${deleted?` <small class="eq-archived">${t('archived')}</small>`:''}</span>
   <div>${states.map(state=>`<label class="eq-${state}">
    <input type="checkbox" value="${state}" data-eq-id="${id}"${values[id]===state?' checked':''}${locked||(deleted&&values[id]!==state)?' disabled':''}>
    <span>${t(state)}</span></label>`).join('')}</div>
  </div>`).join('');
 }
 function matches(){
  const words=view.query.trim().split(/\s+/).map(normalize).filter(Boolean);
  return groups.filter(g=>matchKind(g)&&(!view.group||g.id===view.group)).map(g=>({...g,
   items:g.items.filter(item=>words.every(word=>item.search.includes(word)))})).filter(g=>g.items.length);
 }
 function counts(results,values){
  const total={all:0,present:0,required:0,optional:0};
  for(const group of results)for(const item of group.items){
   total.all++;
   if(states.includes(values[item.id]))total[values[item.id]]++;
  }
  host.querySelectorAll('[data-eq-state]').forEach(button=>{
   button.querySelector('b').textContent=n(total[button.dataset.eqState]);
   button.setAttribute('aria-pressed',String(button.dataset.eqState===view.state));
  });
  by('reset').hidden=!(view.query||view.group||view.kind!=='all'||view.state!=='all');
  return total[view.state];
 }
 function tally(g,values){
  return states.map(state=>`<b class="eq-${state}" title="${t(state)}">${n(g.items.filter(i=>values[i.id]===state).length)}</b>`).join('');
 }
 function list(reset=false){
  const results=matches(),values=choices(),total=counts(results,values);
  if(reset)view.open.clear();
  const shown=results.map(g=>({...g,items:g.items.filter(i=>view.state==='all'||values[i.id]===view.state)})).filter(g=>g.items.length);
  const target=by('list'),defaults=!view.open.size;
  target.innerHTML=shown.map((g,index)=>{
   const opened=view.open.has(g.id)||(defaults&&(index===0||total<=80));
   if(opened)view.open.add(g.id);
   return `<details class="eq-section" data-eq-section="${g.id}" style="${art.style(g.art)}"${opened?' open':''}>
    <summary>${art.image(g.art)}<span><small>${t(g.kind)} · ${n(g.items.length)}</small><strong>${safe(pick(g.title))}</strong></span>
     <span class="eq-totals">${tally(g,values)}</span><i aria-hidden="true"></i></summary>
    <div class="eq-grid">${opened?controls(g.items,values):''}</div></details>`;
  }).join('')||`<p class="eq-empty">${t('noMatch')}</p>`;
  for(const el of target.children){
   if(el.tagName!=='DETAILS')continue;
   el.ontoggle=()=>{
    if(!el.isConnected)return;
    const id=el.dataset.eqSection;
    if(el.open){
     view.open.add(id);
     const grid=el.querySelector('.eq-grid');
     if(!grid.childElementCount)grid.innerHTML=controls(shown.find(g=>g.id===id).items,choices());
    }else view.open.delete(id);
   };
  }
 }
 host.onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  if(button.dataset.eqKind){
   view.kind=button.dataset.eqKind;view.group='';view.open.clear();render();
   host.querySelector('[data-eq-kind="'+view.kind+'"]').focus({preventScroll:true});
  }else if(button.dataset.eqState){
   view.state=button.dataset.eqState;list(true);
  }else if(button.hasAttribute('data-eq-reset')){
   Object.assign(view,{kind:'all',group:'',state:'all',query:''});view.open.clear();render();by('query').focus({preventScroll:true});
  }
 };
 host.oninput=e=>{
  if(e.target.matches('[data-eq-query]')){view.query=e.target.value;list(true)}
 };
 host.onchange=e=>{
  const input=e.target;
  if(input.matches('[data-eq-group]')){view.group=input.value;list(true);return}
  const id=input.dataset.eqId;
  if(!id)return;
  const item=itemsById.get(id),next={...choices()};
  if(locked||!item||!states.includes(input.value)||(item.deleted&&(input.checked||next[id]!==input.value))){list();return}
  if(input.checked)next[id]=input.value;
  else delete next[id];
  if(!commit(next)){list();return}
  if(item.deleted){render();return}
  if(view.state!=='all'){list();return}
  const row=input.closest('.eq-item');
  for(const box of row.querySelectorAll('input'))box.checked=box.value===next[id];
  const results=matches(),section=row.closest('details');
  counts(results,next);
  section.querySelector('.eq-totals').innerHTML=tally(results.find(g=>g.id===section.dataset.eqSection),next);
 };
 view.language=language();view.refresh=render;
 render();
}
new MutationObserver(()=>{
 if(document.body.dataset.view==='equipment'&&session&&session.language!==language()){
  session.language=language();session.refresh();
 }
}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
document.addEventListener('bamco:assessment-close',()=>{session=null});
window.BAMCO_EQUIPMENT={mount,overview,dashboard,report};
})();
