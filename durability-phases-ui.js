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
let disposers=[],pendingActions=null;
function disposeMaps(){for(const dispose of disposers)dispose?.();disposers=[]}
function unmount(){disposeMaps();pendingActions=null}
function render(host,screen,phase){
 unmount();
 const {rows,tests,snapshot,readOnly,catalog,plan:source}=app.phaseState(),plan=P.normalize(source),allocations=P.targets(rows);
 const renderKey={};host.phaseRenderKey=renderKey;host.replaceChildren();host.classList.add('durability-phases');
 if(screen==='phases'){
  const grid=el('div','','phase-grid');
  for(let p=1;p<=4;p++){
   const days=plan.filter(day=>day.phase===p),chosen=days.filter(P.assigned).length,totals=P.coverage(plan,p,allocations[p-1],snapshot.mileage?.durability),good=chosen===days.length&&totals.every(r=>r.status==='ready'),answered=tests.filter(t=>Number(snapshot.records?.['durability:phase-'+p+':'+t.id]?.score)>0).length;
   const card=button('',()=>app.openPhase(p),'phase-card');card.dataset.phase=p;
   const top=el('span','','phase-card-top');top.append(el('span','فاز '+n(p),'phase-card-title'),el('span',!chosen?'آماده برنامه‌ریزی':good?'برنامه تکمیل است':'در حال برنامه‌ریزی','phase-status '+(good?'ready':'')));
   const art=el('span','','phase-card-art');for(const id of P.ids)art.append(icon(id));
   const metrics=el('span','','phase-card-metrics');metrics.append(el('strong',n(totals.reduce((s,r)=>s+r.target,0))+' کیلومتر'),el('b',n(days.length)+' روز'),el('span',n(chosen)+' روز برنامه‌ریزی‌شده'));
   card.append(top,art,metrics,el('span',n(answered)+' از '+n(tests.length)+' سؤال پاسخ داده شده','phase-question-progress'));grid.append(card);
  }
  host.append(grid);return;
 }
 let draft=structuredClone(plan),dirty=false,busy=false,startCity=P.phaseStart(snapshot,plan,phase);
 const generation=app.phaseState().generation,last=P.protectedDay(snapshot),days=()=>draft.filter(p=>p.phase===phase),firstDay=days()[0]?.day;
 const loadOptions=[...new Set([...tests.flatMap(t=>window.BAMCO_QUESTION_BANK?.loads(t)||t.loadConditions||window.BAMCO_WORKBOOK?.tests[t.sourceId]?.loads||[]),...plan.flatMap(P.dayLegs).map(p=>p.loadCondition).filter(Boolean)])];
 const originSnapshot=()=>({...snapshot,config:{...snapshot.config,durabilityPhaseVersion:3},missions:{...snapshot.missions,['durability:phase-plan-'+phase]:{...snapshot.missions?.['durability:phase-plan-'+phase],startCity}}});
 const current=()=>{const state=app.phaseState();return host.isConnected&&host.phaseRenderKey===renderKey&&state.generation===generation&&state.active&&state.phase===phase;};
 const hero=el('section','','phase-program surface panel'),head=el('div','','phase-heading');
 head.append(el('h2','برنامه فاز '+n(phase)),el('span',n(days().length)+' روز · '+n(Object.values(allocations[phase-1]).reduce((a,b)=>a+b,0))+' کیلومتر','phase-total'));
 const chart=el('div','','phase-coverage');chart.setAttribute('aria-label','پیمایش انتخاب‌شده و هدف هر نوع جاده');hero.append(head,chart);host.append(hero);
 const editor=el('section','','phase-load-editor'),editorHead=el('div','','phase-heading surface panel'),progress=el('span','','phase-total');
 const startLabel=el('label','مبدأ فاز','phase-start-label'),start=el('select');start.id='phaseStartCity';
 for(const city of [...new Set(['تهران','کرمان',startCity])])start.append(new Option(city,city));start.value=startCity;start.disabled=readOnly||firstDay<=last;startLabel.append(start);
 editorHead.append(startLabel,progress);
 const list=el('div','','phase-load-days'),notice=el('p','','phase-save-status');notice.setAttribute('role','status');
 const save=button('ذخیره برنامه فاز',savePlan,'primary'),calendar=button('تقویم روزانه',()=>openSaved('days')),scores=button('امتیازدهی فاز',()=>openSaved('phaseScores'));
 save.dataset.phaseSave='';calendar.dataset.phaseCalendar='';scores.dataset.phaseScores='';pendingActions=[save,calendar,scores];
 editor.append(editorHead,notice,list);host.append(editor);
 function updateDay(day,legs){draft[day.day-1]=P.buildDay(day.day,phase,legs);dirty=true;notice.textContent='تغییرات برنامه فاز ذخیره نشده است.';paintCoverage();}
 function paintCoverage(){
  chart.replaceChildren();for(const info of P.coverage(draft,phase,allocations[phase-1],snapshot.mileage?.durability)){
   const row=rows.find(r=>r.id===info.id),box=el('div','','phase-bar-row '+info.status);theme(box,info.id);box.dataset.phaseCoverage=info.id;
   const label=el('div','','phase-bar-label');label.append(icon(info.id),el('strong',row.name));
   const numbers=el('div','','phase-bar-numbers');numbers.append(el('strong',n(info.selected)+' از '+n(info.target)+' کیلومتر'));
   const track=el('div','','phase-bar-track');track.setAttribute('role','meter');track.setAttribute('aria-label',row.name);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax',String(Math.max(info.target,info.selected,1)));track.setAttribute('aria-valuenow',String(info.selected));const fill=el('i');fill.style.width=Math.max(0,Math.min(100,info.target?info.selected/info.target*100:0))+'%';track.append(fill);
   box.append(label,numbers,track);if(info.delta>0)box.append(el('p',n(info.delta)+' کیلومتر بیشتر از هدف','phase-bar-status'));chart.append(box);
  }
  save.disabled=readOnly||busy;progress.textContent=n(days().filter(P.assigned).length)+' از '+n(days().length)+' روز مشخص شده';
 }
 function paintDays(){disposeMaps();list.replaceChildren();for(const day of days())list.append(dayCard(day));window.BAMCO_DROPDOWNS?.(host);}
 function dayCard(day){
  const frozen=readOnly||day.day<=last,origin=P.dayOrigin(originSnapshot(),draft,day.day),stored=P.dayLegs(day),legs=stored.length?structuredClone(stored):[{loadCondition:'',km:0}];
  const card=el('article','','phase-load-day');card.dataset.phaseDay=day.day;theme(card,day.routeId);
  const header=el('div','','phase-load-day-head'),dayBadge=el('div','','phase-day-badge');dayBadge.append(el('small','روز'),el('strong',n(day.day-firstDay+1)));
  const heading=el('div','','phase-load-day-title');heading.append(el('h3','برنامه روز '+n(day.day-firstDay+1)),el('span','روز '+n(day.day)+' آزمون'+(frozen?' · ثبت‌شده':origin?' · شروع از '+origin:'')));
  const total=el('strong',n(day.km)+' کیلومتر','phase-total');header.append(dayBadge,heading,total);card.append(header);
  const body=el('div','','phase-leg-list');
  legs.forEach((leg,index)=>{
   const row=el('div','','phase-load-leg');row.dataset.phaseLeg=index;
   const art=window.BAMCO_COMPREHENSIVE_ROUTING?.loadIcon(leg.loadCondition||'حالت بار')||el('span','','cr-load-icon');row.append(art);
   const fields=el('div','','phase-leg-fields');
   const routeLabel=el('label','مسیر'),route=el('select');route.dataset.phaseRoute='';route.setAttribute('aria-label','مسیر بخش '+n(index+1)+' روز '+n(day.day));
   const from=index?legs[index-1].destination:origin,choices=P.optionsFrom(catalog,from);
   route.append(new Option(from?'انتخاب مسیر از '+from:'ابتدا مسیر روز قبل را مشخص کنید',''));
   for(const edge of choices)route.append(new Option((edge.name||edge.origin+' — '+edge.destination)+' · '+(rows.find(r=>r.id===edge.routeId)?.name||''),edge.id));
   if(leg.roadId&&!choices.some(r=>r.id===leg.roadId))route.append(new Option(leg.route||leg.name,leg.roadId));route.value=leg.roadId||'';route.disabled=frozen||!from;
   routeLabel.append(route);
   const loadLabel=el('label','حالت بار'),load=el('select');load.dataset.phaseLoad='';load.setAttribute('aria-label','حالت بار بخش '+n(index+1)+' روز '+n(day.day));load.append(new Option('انتخاب حالت بار',''));for(const name of loadOptions)load.append(new Option(name,name));load.value=leg.loadCondition||'';load.disabled=frozen;loadLabel.append(load);
   const distanceLabel=el('label','پیمایش (کیلومتر)'),km=el('input');km.dataset.phaseDistance='';km.setAttribute('aria-label','پیمایش بخش '+n(index+1)+' روز '+n(day.day));km.type='text';km.inputMode='decimal';km.autocomplete='off';km.value=leg.km?n(leg.km):'';km.disabled=frozen;distanceLabel.append(km);
   fields.append(routeLabel,loadLabel,distanceLabel);row.append(fields);
   const detail=el('div','','phase-leg-road');if(leg.routeId){detail.append(icon(leg.routeId),el('span',(rows.find(r=>r.id===leg.routeId)?.name||'')+' · سقف روزانه '+n(rows.find(r=>r.id===leg.routeId)?.cap)+' کیلومتر'));if(leg.roadKm)detail.append(el('span','مسافت بانک: '+n(leg.roadKm)+' کیلومتر'));}fields.append(detail);
   route.onchange=()=>{const edge=choices.find(e=>e.id===route.value);legs[index]=edge?{...P.leg(edge,edge.km||rows.find(r=>r.id===edge.routeId)?.cap||1,phase),loadCondition:leg.loadCondition||''}:{loadCondition:leg.loadCondition||'',km:0};updateDay(day,legs);paintDays();};
   load.onchange=()=>{legs[index].loadCondition=load.value;updateDay(day,legs);paintDays();};
   km.oninput=()=>{const pos=km.selectionStart;km.value=km.value.replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]).replace(/[٠-٩]/g,d=>'۰۱۲۳۴۵۶۷۸۹'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]).replace(/\./g,'٫');km.setSelectionRange(pos,pos);};
   km.onchange=()=>{legs[index].km=value(km.value);updateDay(day,legs);paintDays();};
   if(!frozen){const remove=button('',()=>{legs.splice(index,1);updateDay(day,legs);paintDays();},'phase-leg-remove');remove.setAttribute('aria-label','حذف بخش '+n(index+1)+' روز '+n(day.day));remove.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';row.append(remove);}
   body.append(row);
  });card.append(body);
  if(!frozen&&stored.length)for(const issue of P.dayIssues(originSnapshot(),draft,day,rows))card.append(el('p',issue,'phase-day-warning'));
  const actions=el('div','','phase-day-actions'),add=button('+ افزودن مسیر',()=>{legs.push({loadCondition:legs.at(-1)?.loadCondition||'',km:0});updateDay(day,legs);paintDays();});add.dataset.phaseAddRoute=day.day;add.disabled=frozen||!legs.at(-1)?.roadId||!origin;if(!frozen)actions.append(add);
  if(legs.some(p=>p.roadId)){
   const map=el('div','','cr-map phase-day-map');map.hidden=true;let dispose;
   const toggle=button('نمایش نقشه',()=>{map.hidden=!map.hidden;toggle.textContent=map.hidden?'نمایش نقشه':'بستن نقشه';if(map.hidden){dispose?.();map.replaceChildren();}else{const records=legs.filter(l=>l.roadId).map((l,i)=>({id:day.day+'-'+i,definition:mapDefinition(l)}));dispose=window.BAMCO_ROUTE_BANK_TOOLS.mountMap(map,records,{language:'fa',fitRoutes:true,renderCard:row=>window.BAMCO_BANKS.routeCard(row,{language:'fa',popup:true})});disposers.push(dispose);}});actions.append(toggle);card.append(actions,map);
  }else card.append(actions);
  return card;
 }
 start.onchange=()=>{startCity=start.value;dirty=true;notice.textContent='تغییر مبدأ ذخیره نشده است.';paintDays();};
 async function openSaved(section){if(busy||!current())return;if(dirty&&!await savePlan())return;const state=app.phaseState();if(state.generation===generation&&state.active&&state.phase===phase)app.openPhase(phase,section)}
 async function savePlan(){if(busy||readOnly||!current())return false;try{
  const next=P.validatePlan({...originSnapshot(),durabilitySchedule:plan},draft,rows);busy=true;save.disabled=true;list.inert=true;start.disabled=true;notice.textContent='در حال ذخیره برنامه…';
  if(!await app.savePhasePlan(next,allocations,{phase,startCity}))throw Error('ذخیره تأیید نشد؛ دوباره تلاش کنید.');dirty=false;if(!current())return true;render(host,'phase',phase);window.BAMCO_PHASE_UI.actions(document.getElementById('assessmentTabActions'));host.querySelector('.phase-save-status').textContent='برنامه فاز ذخیره شد.';return true;
 }catch(error){if(current())notice.textContent=error.message;return false}finally{busy=false;save.disabled=readOnly;list.inert=false;start.disabled=readOnly||firstDay<=last}}
 paintDays();paintCoverage();
}
window.BAMCO_PHASE_UI={render,unmount,actions(host){if(pendingActions){host.querySelectorAll('[data-phase-save],[data-phase-calendar],[data-phase-scores]').forEach(n=>n.remove());host.append(...pendingActions);}}};
})();
