(()=>{'use strict';
const app=window.BAMCO_ASSESSMENT,P=window.BAMCO_DURABILITY_PHASES;
const palette={urban:['#378870','#edf8f2'],rural:['#557fa9','#eef4fc'],hot:['#b67a30','#fff5e5'],offroad:['#94734f','#f7f0e7'],mountain:['#8d70aa','#f4eef9']};
const el=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node};
const n=v=>Number(v||0).toLocaleString('fa-IR',{maximumFractionDigits:3});
const value=v=>Number(String(v).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬]/g,'').replace('٫','.'));
const button=(text,action,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b};
function theme(node,id){const colors=palette[id]||['#77968a','#f5f9f7'];node.style.setProperty('--phase-route-color',colors[0]);node.style.setProperty('--phase-route-bg',colors[1]);}
function icon(id){const mark=el('span','','phase-route-icon');mark.innerHTML=app.phaseIllustration({routeId:id}).icon;return mark}
function mapDefinition(leg){const d={...(leg.routeMap||leg)};if(d.origin!==leg.origin&&d.destination===leg.origin){[d.originPoint,d.destinationPoint]=[d.destinationPoint,d.originPoint];}return {...d,name:leg.route,origin:leg.origin,destination:leg.destination,routeId:leg.routeId,km:leg.roadKm||leg.km,active:true}}
let disposers=[],pendingActions=null,disposeOptimizer=null;
function disposeMaps(){for(const dispose of disposers)dispose?.();disposers=[]}
function unmount(){disposeMaps();disposeOptimizer?.();disposeOptimizer=null;pendingActions=null}
function render(host,screen,phase){
 unmount();
 const {rows,tests,snapshot,readOnly,catalog,plan:source}=app.phaseState(),plan=P.normalize(source),allocations=P.targets(rows);
 const renderKey={};host.phaseRenderKey=renderKey;host.replaceChildren();host.classList.add('durability-phases');
 if(screen==='phases'){
  const grid=el('div','','phase-grid');
  for(let p=1;p<=4;p++){
   const days=plan.filter(day=>day.phase===p&&(P.dayLegs(day).length||day.day<=P.protectedDay(snapshot))),chosen=days.filter(P.assigned).length,totals=P.coverage(plan,p,allocations[p-1],snapshot.mileage?.durability),good=chosen===days.length&&totals.every(r=>r.status==='ready'),answered=tests.filter(t=>Number(snapshot.records?.['durability:phase-'+p+':'+t.id]?.score)>0).length;
   const card=button('',()=>app.openPhase(p),'phase-card');card.dataset.phase=p;
   const top=el('span','','phase-card-top');top.append(el('span','فاز '+n(p),'phase-card-title'),el('span',!chosen?'آماده برنامه‌ریزی':good?'برنامه تکمیل است':'در حال برنامه‌ریزی','phase-status '+(good?'ready':'')));
   const art=el('span','','phase-card-art');for(const id of P.ids)art.append(icon(id));
   const metrics=el('span','','phase-card-metrics');metrics.append(el('strong',n(totals.reduce((s,r)=>s+r.target,0))+' کیلومتر'),el('b',n(days.length)+' روز'),el('span',n(chosen)+' روز برنامه‌ریزی‌شده'));
   card.append(top,art,metrics,el('span',n(answered)+' از '+n(tests.length)+' سؤال پاسخ داده شده','phase-question-progress'));grid.append(card);
  }
  host.append(grid);return;
 }
 const programs=P.circuitPrograms({...snapshot,durabilitySchedule:plan}),draft=programs[phase-1],last=P.protectedDay(snapshot),generation=app.phaseState().generation;
 const lockedRows=plan.filter(d=>d.day<=last),lockedIds=new Set(lockedRows.map(d=>d.planLegId).filter(Boolean)),legacy=lockedRows.filter(d=>d.phase===phase&&!d.planLegId);
 const phaseLocked=readOnly||phase<(lockedRows.at(-1)?.phase||0),originLocked=phaseLocked||lockedRows.some(d=>d.phase===phase);
 const loadOptions=[...new Set([...tests.flatMap(t=>window.BAMCO_QUESTION_BANK?.loads(t)||t.loadConditions||window.BAMCO_WORKBOOK?.tests[t.sourceId]?.loads||[]),...draft.groups.map(g=>g.load).filter(Boolean)])];
 let dirty=false,busy=false,preview=[];
 const current=()=>{const state=app.phaseState();return host.isConnected&&host.phaseRenderKey===renderKey&&state.generation===generation&&state.active&&state.phase===phase;};
 const hero=el('section','','phase-program surface panel'),head=el('div','','phase-heading'),summary=el('span','','phase-total');head.append(el('h2','برنامه فاز '+n(phase)),summary);
 const chart=el('div','','phase-coverage');chart.setAttribute('aria-label','پیمایش انتخاب‌شده و هدف هر نوع جاده');hero.append(head,chart);host.append(hero);
 const editor=el('section','','phase-load-editor'),editorHead=el('div','','phase-heading surface panel'),status=el('span','','phase-total');
 const startLabel=el('label','شهر شروع و پایان مسیرها','phase-start-label'),start=el('select');start.id='phaseStartCity';
 for(const city of [...new Set(['تهران','کرمان',draft.startCity])])start.append(new Option(city,city));start.value=draft.startCity;start.disabled=originLocked;startLabel.append(start);editorHead.append(startLabel,status);
 const notice=el('p','','phase-save-status');notice.setAttribute('role','status');const cards=el('div','','cr-load-cards phase-circuit-cards');editor.append(editorHead,notice,cards);host.append(editor);
 const save=button('ذخیره برنامه فاز',savePlan,'primary'),calendar=button('تقویم روزانه',()=>openSaved('days')),scores=button('امتیازدهی فاز',()=>openSaved('phaseScores'));
 save.dataset.phaseSave='';calendar.dataset.phaseCalendar='';scores.dataset.phaseScores='';pendingActions=[save,calendar,scores];
 const groupFor=load=>{let group=draft.groups.find(g=>g.load===load);if(!group){group={load,itineraries:[]};draft.groups.push(group)}return group;};
 const remove=(label,action)=>{const b=button('',action,'cr-remove');b.setAttribute('aria-label',label);b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';return b};
 const changed=()=>{dirty=true;notice.textContent='تغییرات برنامه فاز ذخیره نشده است.';paint();};
 const optimizerInput=options=>({...options,phase,origin:draft.startCity,loads:loadOptions,required:rows.filter(r=>r.km>0).map(r=>r.id),targets:allocations[phase-1],caps:Object.fromEntries(rows.map(r=>[r.id,r.cap])),catalog,prefix:lockedRows.filter(d=>d.phase===phase)});
 if(window.BAMCO_OPTIMIZER_UI){
  const optimizerHost=el('div');hero.before(optimizerHost);
  disposeOptimizer=window.BAMCO_OPTIMIZER_UI.mount(optimizerHost,{input:optimizerInput,saved:draft.optimizer,disabled:phaseLocked,busy(value){busy=value;if(current())paint();},apply(program){Object.keys(draft).forEach(k=>delete draft[k]);Object.assign(draft,program);changed();},});
 }
 function addLeg(trip,edge){trip.legs.push({...P.leg(edge,edge.km||rows.find(r=>r.id===edge.routeId)?.cap||1,phase),id:crypto.randomUUID()});changed();}
 function paint(){
  disposeMaps();preview=P.circuitSchedule({...snapshot,durabilitySchedule:plan},programs,rows,catalog);cards.replaceChildren();chart.replaceChildren();cards.inert=busy;start.disabled=originLocked||busy;save.disabled=phaseLocked||busy;
  const days=preview.filter(d=>d.phase===phase),trips=P.circuitTrips(draft),closed=trips.filter(({group,trip})=>!P.circuitIssues(draft,group,trip,rows,catalog,lockedIds).length).length;
  summary.textContent=n(days.length)+' روز · '+n(days.reduce((sum,d)=>sum+d.km,0))+' کیلومتر';status.textContent=draft.version===5?'برنامهٔ روزانهٔ پیشنهادی':n(closed)+' از '+n(trips.length)+' مسیر حلقه‌ای کامل';
  for(const info of P.coverage(preview,phase,allocations[phase-1],snapshot.mileage?.durability)){
   const row=rows.find(r=>r.id===info.id),box=el('div','','phase-bar-row '+info.status);theme(box,info.id);box.dataset.phaseCoverage=info.id;
   const label=el('div','','phase-bar-label');label.append(icon(info.id),el('strong',row.name));
   const numbers=el('div','','phase-bar-numbers');numbers.append(el('strong',n(info.selected)+' از '+n(info.target)+' کیلومتر'),el('span',info.delta>0?n(info.delta)+' کیلومتر بیشتر':n(-info.delta)+' کیلومتر باقی‌مانده'));
   const track=el('div','','phase-bar-track'),fill=el('i');fill.style.width=Math.max(0,Math.min(100,info.target?info.selected/info.target*100:0))+'%';track.append(fill);box.append(label,numbers,track);chart.append(box);
  }
  if(draft.version===5){
   window.BAMCO_OPTIMIZER_UI?.renderDays(cards,{draft,preview,locked:last,readOnly:phaseLocked,catalog,rows,changed,icon,remove,map(body,day){
    if(!day.legs.length)return;
    const map=el('div','','cr-map phase-day-map');map.hidden=true;let dispose;
    const toggle=button('نمایش نقشه',()=>{map.hidden=!map.hidden;toggle.textContent=map.hidden?'نمایش نقشه':'بستن نقشه';if(map.hidden){dispose?.();map.replaceChildren();}else{dispose=window.BAMCO_ROUTE_BANK_TOOLS.mountMap(map,day.legs.map((leg,i)=>({id:day.id+'-'+i,definition:mapDefinition(leg)})),{language:'fa',fitRoutes:true,renderCard:row=>window.BAMCO_BANKS.routeCard(row,{language:'fa',popup:true})});disposers.push(dispose);}});body.append(toggle,map);
   }});
   if(window.BAMCO_DURABILITY_OPTIMIZER){const O=window.BAMCO_DURABILITY_OPTIMIZER,input=O.prepare(optimizerInput(draft.optimizer||{})),fixed=lockedRows.filter(d=>d.phase===phase),issues=[...input.errors,...O.validate(input,draft.days.filter(d=>!fixed.some(p=>d.lockedDay===p.day||d.id===p.planDayId)))];if(issues.length){const warning=el('ul','','phase-optimizer-errors');for(const issue of [...new Set(issues)])warning.append(el('li',issue));cards.prepend(warning);}}
   return;
  }
  if(legacy.length){const history=el('details','','phase-circuit-history surface panel');history.append(el('summary',n(legacy.length)+' روز ثبت‌شدهٔ قبلی'));for(const day of legacy)history.append(el('p','روز '+n(day.day)+' · '+day.route+' · '+n(day.km)+' کیلومتر'));cards.append(history);}
  const shown=[...new Set([...loadOptions,...draft.groups.map(g=>g.load)])];
  if(!shown.length)cards.append(el('p','برای سؤال‌های این خودرو، حالت بار تعریف نشده است.','cr-empty'));
  for(const load of shown){
   const group=draft.groups.find(g=>g.load===load)||{load,itineraries:[]},card=el('article','','cr-load-card');card.dataset.phaseLoadCard=load;
   const header=el('header','','cr-load-head'),heading=el('div','','cr-load-heading');heading.append(el('h2',load||'تعیین حالت بار'),el('p',n(group.itineraries.length)+' مسیر حلقه‌ای · '+n(group.itineraries.reduce((sum,t)=>sum+t.legs.filter(l=>l?.roadId).length,0))+' روز'));
   header.append(window.BAMCO_COMPREHENSIVE_ROUTING.loadIcon(load),heading);
   if(!phaseLocked&&load){const add=button('+ افزودن مسیر حلقه‌ای',()=>{groupFor(load).itineraries.push({id:crypto.randomUUID(),order:Math.max(0,...P.circuitTrips(draft).map(({trip})=>trip.order||0))+1,legs:[null]});changed();});add.dataset.phaseAddCircuit=load;header.append(add);}
   card.append(header);
   if(!load&&!phaseLocked){const select=el('select');select.setAttribute('aria-label','حالت بار مسیرهای قبلی');select.append(new Option('انتخاب حالت بار',''));for(const name of loadOptions)select.append(new Option(name,name));select.onchange=()=>{const target=groupFor(select.value);target.itineraries.push(...group.itineraries);draft.groups=draft.groups.filter(g=>g!==group);changed();};card.append(select);}
   if(!group.itineraries.length)card.append(el('p','هنوز مسیری انتخاب نشده است.','cr-empty'));
   group.itineraries.forEach((trip,index)=>card.append(tripCard(group,trip,index)));cards.append(card);
  }
  window.BAMCO_DROPDOWNS?.(host);
 }
 function tripCard(group,trip,index){
  const card=el('section','','cr-trip phase-circuit');card.dataset.phaseCircuit=trip.id;
  const issues=P.circuitIssues(draft,group,trip,rows,catalog,lockedIds),selected=trip.legs.filter(l=>l?.roadId),closed=!issues.length;
  const header=el('div','','cr-trip-head');header.append(el('h3','مسیر حلقه‌ای '+n(index+1)),el('span',closed?'حلقه کامل':'در حال تکمیل','phase-loop-status '+(closed?'is-closed':'')),el('span',n(selected.reduce((sum,l)=>sum+(Number(l.km)||0),0))+' کیلومتر','cr-trip-km'));
  if(!phaseLocked){const del=remove('حذف مسیر حلقه‌ای '+n(index+1)+' برای '+group.load,()=>{group.itineraries=group.itineraries.filter(t=>t!==trip);changed();});del.disabled=trip.legs.some(l=>lockedIds.has(l?.id));header.append(del)}card.append(header);
  const graph=el('div','','phase-circuit-graph');graph.setAttribute('aria-label','گراف مسیر حلقه‌ای '+n(index+1));
  const node=(name,end=false)=>{const item=el('span','','phase-graph-node'+(end?' is-return':''));item.append(el('i'),el('strong',name));return item;};graph.append(node(draft.startCity));
  selected.forEach((leg,i)=>{
   const day=preview.find(d=>d.planLegId===leg.id),edge=button('',()=>card.querySelector('[data-circuit-leg-id="'+leg.id+'"]')?.scrollIntoView({block:'center',behavior:'smooth'}),'phase-graph-edge');
   edge.append(el('span','روز '+n(day?.day||i+1)),icon(leg.routeId),el('small',n(leg.km)+' کیلومتر'));edge.setAttribute('aria-label','مشاهده روز '+n(day?.day||i+1)+'، '+leg.route);graph.append(edge,node(leg.destination,i===selected.length-1&&P.circuitIssues(draft,group,trip,[],catalog,lockedIds).every(issue=>!issue.includes('مسیر باز'))&&leg.destination===draft.startCity));
  });card.append(graph);
  const list=el('div','','cr-legs');trip.legs.forEach((leg,i)=>{
   const row=el('div','','phase-circuit-leg');row.dataset.circuitLegId=leg?.id||'';row.dataset.circuitLegIndex=i;
   const frozen=phaseLocked||lockedIds.has(leg?.id),from=i?trip.legs[i-1]?.destination:draft.startCity,choices=P.optionsFrom(catalog,from),day=preview.find(d=>d.planLegId===leg?.id);
   const badge=el('div','','phase-circuit-day');badge.append(icon(leg?.routeId||'rural'),el('strong',day?'روز '+n(day.day):'بخش '+n(i+1)));row.append(badge);
   const label=el('label','مسیر'),route=el('select');route.dataset.circuitRoute='';route.setAttribute('aria-label','مسیر بخش '+n(i+1)+' برای '+group.load);
   route.append(new Option(from?'انتخاب مسیر از '+from:'ابتدا بخش قبل را انتخاب کنید',''));for(const edge of choices)route.append(new Option((edge.name||edge.origin+' — '+edge.destination)+' · '+rows.find(r=>r.id===edge.routeId)?.name,edge.id));
   if(leg?.roadId&&!choices.some(e=>e.id===leg.roadId))route.append(new Option(leg.route,leg.roadId));route.value=leg?.roadId||'';route.disabled=frozen||!from;
   route.onchange=()=>{const edge=choices.find(e=>e.id===route.value);trip.legs[i]=edge?{...P.leg(edge,edge.km||rows.find(r=>r.id===edge.routeId)?.cap||1,phase),id:leg?.id||crypto.randomUUID()}:null;changed();};label.append(route);row.append(label);
   const distance=el('label','پیمایش (کیلومتر)'),km=el('input');km.dataset.circuitDistance='';km.setAttribute('aria-label','پیمایش بخش '+n(i+1)+' برای '+group.load);km.type='text';km.inputMode='decimal';km.autocomplete='off';km.value=leg?.km?n(leg.km):'';km.disabled=frozen||!leg;
   km.oninput=()=>{const pos=km.selectionStart;km.value=km.value.replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]).replace(/[٠-٩]/g,d=>'۰۱۲۳۴۵۶۷۸۹'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]).replace(/\./g,'٫');km.setSelectionRange(pos,pos);};km.onchange=()=>{leg.km=value(km.value);changed();};distance.append(km);row.append(distance);
   if(!phaseLocked){const del=remove('حذف بخش '+n(i+1)+' از مسیر '+n(index+1),()=>{trip.legs.splice(i,1);if(!trip.legs.length)trip.legs.push(null);changed();});del.disabled=frozen;row.append(del)}
   if(leg){const detail=el('small',rows.find(r=>r.id===leg.routeId)?.name+' · سقف روزانه '+n(rows.find(r=>r.id===leg.routeId)?.cap)+' کیلومتر'+(leg.roadKm?' · مسافت بانک '+n(leg.roadKm)+' کیلومتر':''),'phase-circuit-detail');row.append(detail)}
   list.append(row);
  });card.append(list);
  for(const issue of issues)card.append(el('p',issue,'cr-trip-warning'));
  const actions=el('div','','cr-trip-actions');
  if(!phaseLocked){
   const add=button('+ افزودن بخش مسیر',()=>{trip.legs.push(null);changed();});add.dataset.circuitAddLeg=trip.id;add.disabled=!trip.legs.at(-1)?.roadId;actions.append(add);
   const end=trip.legs.at(-1)?.destination,returns=P.optionsFrom(catalog,end).filter(r=>r.destination===draft.startCity);
   if(end&&end!==draft.startCity&&returns.length===1){const back=button('افزودن مسیر برگشت',()=>addLeg(trip,returns[0]));back.dataset.circuitReturn=trip.id;actions.append(back)}
   else if(end&&end!==draft.startCity&&returns.length>1){const back=el('select');back.dataset.circuitReturnChoice=trip.id;back.setAttribute('aria-label','انتخاب مسیر برگشت');back.append(new Option('انتخاب مسیر برگشت',''));for(const edge of returns)back.append(new Option(edge.name+' · '+rows.find(r=>r.id===edge.routeId)?.name,edge.id));back.onchange=()=>{const edge=returns.find(r=>r.id===back.value);if(edge)addLeg(trip,edge)};actions.append(back)}
  }
  if(selected.length){const map=el('div','','cr-map phase-day-map');map.hidden=true;let dispose;const toggle=button('نمایش نقشه',()=>{map.hidden=!map.hidden;toggle.textContent=map.hidden?'نمایش نقشه':'بستن نقشه';if(map.hidden){dispose?.();map.replaceChildren()}else{dispose=window.BAMCO_ROUTE_BANK_TOOLS.mountMap(map,selected.map((leg,i)=>({id:trip.id+'-'+i,definition:mapDefinition(leg)})),{language:'fa',fitRoutes:true,renderCard:row=>window.BAMCO_BANKS.routeCard(row,{language:'fa',popup:true})});disposers.push(dispose)}});actions.append(toggle);card.append(actions,map)}else card.append(actions);
  return card;
 }
 start.onchange=()=>{draft.startCity=start.value;changed();};
 async function openSaved(section){if(busy||!current())return;if(dirty&&!await savePlan())return;const state=app.phaseState();if(state.generation===generation&&state.active&&state.phase===phase)app.openPhase(phase,section)}
 async function savePlan(){if(busy||phaseLocked||!current())return false;try{
  P.circuitSchedule({...snapshot,durabilitySchedule:plan},programs,rows,catalog,phase);busy=true;paint();notice.textContent='در حال ذخیره برنامه…';
  if(!await app.savePhaseCircuit(draft))throw Error('ذخیره تأیید نشد؛ دوباره تلاش کنید.');dirty=false;if(!current())return true;render(host,'phase',phase);window.BAMCO_PHASE_UI.actions(document.getElementById('assessmentTabActions'));host.querySelector('.phase-save-status').textContent='برنامه فاز ذخیره شد.';return true;
 }catch(error){if(current())notice.textContent=error.message;return false}finally{busy=false;if(current())paint();save.disabled=phaseLocked}}
 paint();
}
window.BAMCO_PHASE_UI={render,unmount,actions(host){if(pendingActions&&host){host.querySelectorAll('[data-phase-save],[data-phase-calendar],[data-phase-scores]').forEach(n=>n.remove());host.append(...pendingActions);}}};
})();
