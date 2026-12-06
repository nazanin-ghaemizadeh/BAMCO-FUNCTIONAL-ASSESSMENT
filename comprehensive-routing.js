(function(root){
'use strict';
const roadNames={urban:'شهری',rural:'برون‌شهری',hot:'گرمسیری',mountain:'کوهستانی',offroad:'خاکی / خارج‌جاده'};
const normalize=value=>String(value||'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ').trim().toLowerCase();
const round=value=>Math.round(value*1000)/1000;
function requirements(tests,filters={},bank={}){
 const loads=bank.loads||((t)=>t.loadConditions||[]),roads=bank.roads||((t)=>[...(t.routeIds||[]),...(t.stationary?['stationary']:[])]);
 const selected=tests.filter(t=>(!filters.category||filters.category==='همه'||t.cat===filters.category)&&(!filters.query||normalize([t.id,t.cat,t.sub,t.name].join(' ')).includes(normalize(filters.query)))&&(!filters.load||loads(t).includes(filters.load))&&(!filters.road||roads(t).includes(filters.road)));
 const groups=new Map(),unclassified=[];let stationary=0;
 for(const test of selected){
  const allRoads=roads(test),moving=[...new Set(allRoads.filter(id=>roadNames[id]&&(!filters.road||id===filters.road)))];
  if(allRoads.includes('stationary'))stationary++;
  if(!moving.length){if(!allRoads.length)unclassified.push({id:test.id,name:test.name,reason:'نوع جاده تعیین نشده'});continue;}
  const conditions=[...new Set(loads(test).filter(value=>typeof value==='string'&&value.trim()&&(!filters.load||value===filters.load)))];
  if(!conditions.length){unclassified.push({id:test.id,name:test.name,reason:'حالت بار تعیین نشده'});continue;}
  for(const load of conditions){
   if(!groups.has(load))groups.set(load,{load,roads:new Map(),questions:new Set()});
   const group=groups.get(load);group.questions.add(test.id);
   for(const road of moving){if(!group.roads.has(road))group.roads.set(road,new Set());group.roads.get(road).add(test.id);}
  }
 }
 return {questionCount:selected.length,stationary,unclassified,groups:[...groups.values()].map(g=>({load:g.load,questionCount:g.questions.size,roads:Object.keys(roadNames).filter(id=>g.roads.has(id)).map(id=>({id,count:g.roads.get(id).size}))}))};
}
function edges(catalog=[]){
 return catalog.filter(r=>r.active!==false&&r.origin&&r.destination).flatMap(r=>{
  const forward={...r,id:r.id,roadId:r.id,name:r.name||r.origin+' — '+r.destination};
  return r.bidirectional===true&&normalize(r.origin)!==normalize(r.destination)?[forward,{...forward,id:r.id+':reverse',roadId:r.id+':reverse',origin:r.destination,destination:r.origin,originPoint:r.destinationPoint,destinationPoint:r.originPoint,name:r.destination+' — '+r.origin}]:[forward];
 });
}
function options(catalog,previous){return edges(catalog).filter(edge=>!previous||normalize(edge.origin)===normalize(previous.destination));}
function snapshotLeg(edge){return edge?Object.fromEntries(['roadId','name','origin','destination','routeId','km','originPoint','destinationPoint','notes'].filter(key=>edge[key]!==undefined).map(key=>[key,edge[key]])):null;}
function inspectTrip(trip,catalog,{archived=false}={}){
 const legs=trip.legs||[],issues=[],available=new Map(edges(catalog).map(edge=>[edge.roadId,edge]));
 if(!legs.length)issues.push({index:0,kind:'missing'});
 legs.forEach((leg,index)=>{
  if(!leg?.roadId||!leg.origin||!leg.destination||!roadNames[leg.routeId]){issues.push({index,kind:'missing'});return;}
  if(!Number.isFinite(leg.km)||leg.km<=0)issues.push({index,kind:'distance'});
  if(!archived){
   const current=available.get(leg.roadId);
   if(!current)issues.push({index,kind:'unavailable'});
   else if(['origin','destination','routeId'].some(key=>normalize(current[key])!==normalize(leg[key]))||current.km!==leg.km)issues.push({index,kind:'changed'});
  }
  if(index&&legs[index-1]&&normalize(legs[index-1].destination)!==normalize(leg.origin))issues.push({index,kind:'disconnected'});
 });
 const complete=issues.length===0;
 return {complete,issues,km:round(legs.reduce((sum,leg)=>sum+(Number.isFinite(leg?.km)?leg.km:0),0)),roads:complete?[...new Set(legs.map(leg=>leg.routeId))]:[]};
}
function coverage(required,groups,catalog,opts){
 let total=0,covered=0;
 const result=required.groups.map(group=>{
  const trips=(groups.find(item=>item.load===group.load)?.itineraries||[]).map(trip=>inspectTrip(trip,catalog,opts));
  const selected=new Set(trips.flatMap(trip=>trip.roads));
  const roads=group.roads.map(road=>({...road,covered:selected.has(road.id)}));
  total+=roads.length;covered+=roads.filter(road=>road.covered).length;
  return {...group,roads,trips};
 });
 return {groups:result,total,covered,complete:total>0&&total===covered&&!required.unclassified.length};
}
const api={requirements,edges,options,snapshotLeg,inspectTrip,coverage,roadNames,normalize};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
const n=value=>Number(value).toLocaleString('fa-IR',{maximumFractionDigits:3});
const el=(tag,value='',className='')=>{const node=document.createElement(tag);node.textContent=value;if(className)node.className=className;return node;};
const button=(label,handler,className='secondary')=>{const node=el('button',label,className);node.type='button';node.onclick=handler;return node;};
const clone=value=>structuredClone(value);
function loadIcon(load){
 const visual=el('span','','cr-load-icon');
 const person=(x,y)=>'<circle cx="'+x+'" cy="'+y+'" r="6" fill="#d5c3e6" stroke="#9b83b2" stroke-width="2"/><path d="M'+(x-8)+' '+(y+22)+'v-8q8-10 16 0v8" fill="#e6dcef" stroke="#9b83b2" stroke-width="2"/>';
 const box=(x,y)=>'<rect x="'+x+'" y="'+y+'" width="19" height="18" rx="4" fill="#f2dcad" stroke="#c5a574" stroke-width="2"/><path d="M'+(x+9)+' '+y+'v7" stroke="#c5a574" stroke-width="2"/>';
 let detail='';
 if(/راننده/.test(load))detail=person(59,34);
 else if(/سرنشین/.test(load))detail=person(43,31)+person(64,27)+person(85,31);
 else if(/یدک/.test(load))detail='<path d="M102 80h8" stroke="#779f90" stroke-width="3"/><rect x="109" y="53" width="34" height="28" rx="6" fill="#e6dcef" stroke="#9b83b2" stroke-width="2"/><circle cx="131" cy="85" r="7" fill="#668c7d"/>'+box(117,32);
 else if(!/خالص|بدون/.test(load))detail=box(46,37)+(/نیمه/.test(load)?'':box(69,37)+box(58,16));
 else detail='<path d="m54 44 7 7 14-16" fill="none" stroke="#96bda9" stroke-width="4" stroke-linecap="round"/>';
 visual.innerHTML='<svg viewBox="0 0 160 110" aria-hidden="true"><ellipse cx="79" cy="97" rx="58" ry="6" fill="#cfe2d9" opacity=".4"/><path d="m25 66 8-11h59l12 11" fill="#e8f4ef" stroke="#80ad9a" stroke-width="2"/><rect x="20" y="62" width="85" height="27" rx="11" fill="#c8e6d9" stroke="#80ad9a" stroke-width="2"/><circle cx="38" cy="88" r="9" fill="#618d7c"/><circle cx="87" cy="88" r="9" fill="#618d7c"/><circle cx="38" cy="88" r="4" fill="#e8f3ee"/><circle cx="87" cy="88" r="4" fill="#e8f3ee"/><path d="M26 74h9m57 0h8M56 77q7 6 14 0" fill="none" stroke="#6e9c88" stroke-width="2" stroke-linecap="round"/>'+detail+'<path d="M119 20v10m-5-5h10M17 37v8m-4-4h8" stroke="#c1acd4" stroke-width="2" stroke-linecap="round"/></svg>';
 return visual;
}
let session=null,disposeMaps=[],viewGeneration=0;
function clearMaps(){for(const dispose of disposeMaps)dispose?.();disposeMaps=[];}
function unmount(){clearMaps();viewGeneration++;}
function mount(host,actions){
 const app=root.BAMCO_ASSESSMENT,context=app.routingContext();
 if(!context.active){unmount();return;}
 unmount();host.replaceChildren();
 const external=JSON.stringify(context.filters);
 if(!session||session.generation!==context.generation){
  const saved=context.saved||{};
  session={generation:context.generation,groups:clone(saved.groups||[]),filters:clone(Object.values(context.filters).some(value=>value&&value!=='همه')?context.filters:saved.filters||context.filters),dirty:false,catalog:null,loading:false,error:false};
 }else if(session.external!==external){session.filters=clone(context.filters);}
 const current=session,view=++viewGeneration;app.setRoutingFilters(current.filters);current.external=JSON.stringify(current.filters);
 const readOnly=context.readOnly,bank=root.BAMCO_QUESTION_BANK||{},tests=context.tests;
 const save=button('ذخیره برنامه مسیر',savePlan,'primary');save.id='saveComprehensiveRoutes';if(!readOnly)actions.append(save);
 const notice=el('p','','cr-save-status');notice.setAttribute('role','status');
 const filters=el('section','','cr-filters'),overview=el('section','','cr-overview'),catalogNotice=el('div','','cr-catalog-notice'),cards=el('div','','cr-load-cards'),warnings=el('section','','cr-warnings');
 host.append(filters,notice,overview,catalogNotice,cards,warnings);
 const field=(title,control)=>{const label=el('label',title);label.append(control);return label;};
 function selectFilter(key,title,values){
  const select=el('select');select.setAttribute('aria-label',title);select.dataset.routingFilter=key;select.append(new Option('همه',''));
  for(const [value,name] of values)select.append(new Option(name,value));
  if(current.filters[key]&&!values.some(([value])=>value===current.filters[key]))select.append(new Option(current.filters[key],current.filters[key]));
  select.value=current.filters[key]||'';select.onchange=()=>{current.filters[key]=select.value;filterChanged();};filters.append(field(title,select));
 }
 selectFilter('category','شاخص',[...new Set(tests.map(t=>t.cat))].map(value=>[value,value]));
 selectFilter('load','حالت بار',[...new Set(tests.flatMap(bank.loads||((t)=>t.loadConditions||[])))].map(value=>[value,value]));
 selectFilter('road','نوع جاده',Object.entries({...roadNames,stationary:'ایستا / کارگاهی'}));
 const search=el('input');search.type='search';search.value=current.filters.query||'';search.placeholder='عنوان یا کد سؤال';search.setAttribute('aria-label','جست‌وجوی سؤال');search.oninput=()=>{current.filters.query=search.value;filterChanged();};filters.append(field('جست‌وجوی سؤال',search));
 filters.append(button('پاک کردن فیلترها',()=>{current.filters={category:'',load:'',road:'',query:''};for(const select of filters.querySelectorAll('select')){select.value='';select._refreshDropdown?.();}search.value='';filterChanged();}));
 function active(){return view===viewGeneration&&host.isConnected&&session===current&&app.routingContext().active&&app.routingContext().generation===current.generation;}
 current.refresh=()=>{if(active())paint();};
 function filterChanged(){app.setRoutingFilters(current.filters);current.external=JSON.stringify(current.filters);current.dirty=true;current.status='';paint();}
 function changed(){current.dirty=true;current.status='';paint();}
 function groupFor(load){let group=current.groups.find(g=>g.load===load);if(!group){group={load,itineraries:[]};current.groups.push(group);}return group;}
 function paint(){
  clearMaps();overview.replaceChildren();cards.replaceChildren();warnings.replaceChildren();catalogNotice.replaceChildren();cards.inert=Boolean(current.busy);filters.inert=Boolean(current.busy);
  notice.textContent=current.status||(current.dirty?'تغییرات ذخیره نشده است.':'');
  const required=requirements(tests,current.filters,bank),result=coverage(required,current.groups,current.catalog||[],{archived:readOnly});
  for(const [title,value] of [['سؤال پس از فیلتر',required.questionCount],['حالت بار',required.groups.length],['ترکیب موردنیاز',result.total],['ترکیب دارای مسیر',result.covered]]){const metric=el('div','','cr-metric');metric.append(el('span',title),el('strong',n(value)));overview.append(metric);}
  if(!current.catalog&&!readOnly){catalogNotice.append(el('span',current.error?'بانک مسیرها دریافت نشد.':'در حال دریافت بانک مسیرها…'));if(current.error)catalogNotice.append(button('تلاش مجدد',loadCatalog));}
  const shown=[...required.groups.map(g=>g.load),...current.groups.filter(g=>g.itineraries.length&&!required.groups.some(r=>r.load===g.load)).map(g=>g.load)];
  if(!shown.length)cards.append(el('p',required.questionCount?'برای این سؤال‌ها مسیر جاده‌ای با حالت بار مشخص تعریف نشده است.':'سؤالی مطابق فیلترها وجود ندارد.','cr-empty'));
  for(const load of shown){
   const info=result.groups.find(g=>g.load===load),group=current.groups.find(g=>g.load===load)||{load,itineraries:[]};
   const card=el('article','','cr-load-card');card.dataset.routingLoad=load;
   const head=el('header','','cr-load-head'),heading=el('div','','cr-load-heading');
   heading.append(el('h2',load),el('p',n(group.itineraries.length)+' مسیر پیوسته · '+n(group.itineraries.reduce((sum,trip)=>sum+trip.legs.filter(Boolean).length,0))+' بخش مسیر'));
   head.append(loadIcon(load),heading);
   if(!readOnly){const add=button('+ افزودن مسیر پیوسته',()=>{groupFor(load).itineraries.push({id:crypto.randomUUID(),legs:[null]});changed();});add.dataset.addItinerary=load;add.disabled=!current.catalog||current.busy;head.append(add);}
   const chips=el('div','','cr-coverage-chips');
   for(const road of info?.roads||[]){const chip=el('span','','cr-coverage-chip '+(road.covered?'is-covered':'is-missing'));chip.dataset.coverageRoad=road.id;chip.dataset.covered=String(road.covered);chip.title=n(road.count)+' سؤال';const icon=el('span','','cr-road-icon');icon.innerHTML='<svg viewBox="0 0 96 96" aria-hidden="true"><use href="./assets/route-types.svg#'+road.id+'"></use></svg>';chip.append(icon,el('span',roadNames[road.id]),el('b',road.covered?'✓':'!'));chips.append(chip);}
   if(!info)chips.append(el('span','این حالت بار در فیلتر فعلی موردنیاز نیست.'));
   card.append(head,chips);
   if(!group.itineraries.length)card.append(el('p','هنوز مسیری برای این حالت بار انتخاب نشده است.','cr-empty'));
   group.itineraries.forEach((trip,index)=>card.append(tripCard(load,trip,index)));
   cards.append(card);
  }
  warnings.hidden=!required.questionCount;
  const missing=result.groups.filter(g=>g.roads.some(r=>!r.covered));
  warnings.classList.toggle('is-complete',result.complete);
  warnings.append(el('h2',result.complete?'تمام ترکیب‌های موردنیاز مسیر دارند':'بررسی پوشش مسیرها'));
  for(const group of missing)warnings.append(el('p',group.load+': برای '+group.roads.filter(r=>!r.covered).map(r=>roadNames[r.id]).join('، ')+' هنوز مسیر پیوستهٔ کامل انتخاب نشده است.'));
  if(required.stationary)warnings.append(el('p',n(required.stationary)+' سؤال دارای حالت ایستا / کارگاهی است؛ این حالت مسیر جاده‌ای نمی‌خواهد.','cr-static-note'));
  if(required.unclassified.length){const details=el('details');details.append(el('summary',n(required.unclassified.length)+' سؤال نیازمند تعیین نوع جاده یا حالت بار در بانک سؤالات است.'));const list=el('ul');for(const issue of required.unclassified)list.append(el('li',issue.id+' · '+issue.name+' — '+issue.reason));details.append(list);warnings.append(details);}
  save.disabled=readOnly||current.busy||!current.catalog;
  root.BAMCO_DROPDOWNS?.(host);
 }
 function tripCard(load,trip,index){
  const card=el('section','','cr-trip');card.dataset.itinerary=trip.id;
  const info=inspectTrip(trip,current.catalog||[],{archived:readOnly});
  const header=el('div','','cr-trip-head');header.append(el('h3','مسیر پیوسته '+n(index+1)),el('span',n(info.km)+' کیلومتر','cr-trip-km'));
  if(!readOnly){const remove=button('×',()=>{const group=groupFor(load);group.itineraries=group.itineraries.filter(item=>item.id!==trip.id);changed();},'cr-remove');remove.setAttribute('aria-label','حذف مسیر پیوسته '+n(index+1)+' برای '+load);header.append(remove);}
  card.append(header);
  const chain=el('div','','cr-chain');
  trip.legs.forEach((leg,i)=>{if(!leg)return;if(!i||normalize(trip.legs[i-1]?.destination)!==normalize(leg.origin)){if(i)chain.append(el('b',' / ','cr-chain-break'));chain.append(el('span',leg.origin));}chain.append(el('i','—'),el('span',leg.destination));});
  if(chain.childNodes.length)card.append(chain);
  const list=el('div','','cr-legs');
  trip.legs.forEach((leg,i)=>{
   const row=el('div','','cr-leg');row.dataset.legIndex=i;
   const step=el('span',n(i+1),'cr-step');row.append(step);
   const select=el('select');select.setAttribute('aria-label','بخش '+n(i+1)+' مسیر '+n(index+1)+' برای '+load);select.dataset.routeLeg='';
   const previous=i?trip.legs[i-1]:null,available=i&&!previous?[]:options(current.catalog||[],previous);
   select.append(new Option(i&&previous?'انتخاب مسیر از '+previous.destination:'انتخاب مسیر از بانک',''));
   for(const edge of available)select.append(new Option(edge.name+' · '+roadNames[edge.routeId],edge.roadId));
   if(leg&&!available.some(edge=>edge.roadId===leg.roadId))select.append(new Option(leg.name+(readOnly?'':' (نیازمند بررسی اتصال یا بانک)'),leg.roadId));
   select.value=leg?.roadId||'';select.disabled=readOnly||current.busy||!current.catalog||Boolean(i&&!previous);
   select.onchange=()=>{trip.legs[i]=snapshotLeg(available.find(edge=>edge.roadId===select.value));changed();};
   const control=el('div','','cr-leg-choice');control.append(select,el('small',leg?roadNames[leg.routeId]+' · '+n(leg.km)+' کیلومتر':i&&previous?'ادامه از '+previous.destination:'مسیر را مشخص کنید'));row.append(control);
   if(!readOnly){const remove=button('×',()=>{trip.legs.splice(i,1);if(!trip.legs.length)trip.legs.push(null);changed();},'cr-remove');remove.setAttribute('aria-label','حذف بخش '+n(i+1)+' از مسیر '+n(index+1));row.append(remove);}
   list.append(row);
  });card.append(list);
  if(current.catalog||readOnly)for(const issue of info.issues){const leg=trip.legs[issue.index],prior=trip.legs[issue.index-1];const messages={missing:'بخش '+n(issue.index+1)+' هنوز انتخاب نشده است.',distance:'مسافت بخش '+n(issue.index+1)+' در بانک مشخص نیست.',unavailable:'بخش '+n(issue.index+1)+' دیگر در مسیرهای فعال بانک موجود نیست.',changed:'مشخصات بخش '+n(issue.index+1)+' در بانک تغییر کرده؛ دوباره انتخابش کنید.',disconnected:'اتصال قطع است: پایان بخش قبل «'+(prior?.destination||'')+'» و شروع این بخش «'+(leg?.origin||'')+'» است.'};card.append(el('p',messages[issue.kind],'cr-trip-warning'));}
  const footer=el('div','','cr-trip-actions');
  if(!readOnly){const add=button('+ افزودن بخش مسیر',()=>{trip.legs.push(null);changed();});add.disabled=!trip.legs.at(-1)||current.busy||!current.catalog;add.dataset.addLeg=trip.id;footer.append(add);}
  const selected=trip.legs.filter(Boolean);
  if(selected.length){const map=el('div','','cr-map');map.hidden=true;let dispose;const toggle=button('نمایش نقشه',()=>{map.hidden=!map.hidden;toggle.textContent=map.hidden?'نمایش نقشه':'بستن نقشه';if(map.hidden){dispose?.();map.replaceChildren();}else{dispose=root.BAMCO_ROUTE_BANK_TOOLS.mountMap(map,selected.map((leg,i)=>({id:trip.id+'-'+i,definition:{...leg,id:leg.roadId,active:true}})),{language:'fa',fitRoutes:true,renderCard:row=>el('p',row.definition.name)});disposeMaps.push(dispose);}});footer.append(toggle);card.append(footer,map);}else card.append(footer);
  return card;
 }
 async function loadCatalog(){
  if(current.loading)return;current.loading=true;current.error=false;paint();
  try{await root.BAMCO_BANKS.loadRoutes();current.catalog=clone(root.BAMCO_DATA.roadCatalog);}catch{current.error=true;}finally{current.loading=false;current.refresh?.();}
 }
 async function savePlan(){
  if(readOnly||current.busy||!current.catalog)return;
  current.busy=true;current.status='در حال ذخیره برنامه…';paint();
  try{
   const plan={version:1,groups:clone(current.groups),filters:clone(current.filters)};
   if(!await app.saveRoutingPlan(plan))throw Error('ذخیره تأیید نشد؛ دوباره تلاش کنید.');
   current.dirty=false;current.status='برنامه مسیرها ذخیره شد.';
  }catch(error){current.status=error.message;}finally{current.busy=false;current.refresh?.();}
 }
 if(readOnly&&!current.catalog)current.catalog=[];
 if(current.dirty)notice.textContent='تغییرات ذخیره نشده است.';
 paint();if(!current.catalog&&!current.loading)loadCatalog();
}
api.mount=mount;api.unmount=unmount;root.BAMCO_COMPREHENSIVE_ROUTING=api;
})(typeof window==='object'?window:globalThis);
