(()=>{'use strict';
const O=window.BAMCO_DURABILITY_OPTIMIZER,P=window.BAMCO_DURABILITY_PHASES;
const n=x=>Number(x||0).toLocaleString('fa-IR',{maximumFractionDigits:3});
const number=x=>Number(String(x).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬]/g,'').replace('٫','.'));
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e;};
const btn=(text,action,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b;};
const asset=path=>window.BAMCO_RELEASE?.asset('./'+path)||new URL('./'+path,location.href).href;
function mount(host,ctx){
 const section=el('section','','phase-optimizer surface panel'),head=el('div','','phase-heading'),heading=el('div');
 heading.append(el('h2','پیشنهاد برنامه آزمون'),el('p','تکمیل پیمایش · پوشش حالت‌های بار · کمترین تعداد روز','phase-optimizer-subtitle'));
 const art=el('span','','phase-optimizer-art');art.innerHTML='<svg viewBox="0 0 80 80" aria-hidden="true"><rect x="12" y="10" width="56" height="60" rx="13" fill="#eff7f1" stroke="#92b6a4" stroke-width="2"/><path d="M26 51h14V30h15" fill="none" stroke="#ac94bf" stroke-width="4" stroke-linecap="round" stroke-dasharray="5 5"/><circle cx="26" cy="51" r="7" fill="#a4d3bf"/><circle cx="55" cy="30" r="8" fill="#edda9e"/><path d="m52 29 3 3 5-6" fill="none" stroke="#9b8753" stroke-width="2"/></svg>';head.append(art,heading);section.append(head);
 const controls=el('div','','phase-optimizer-controls'),output=el('div','','phase-optimizer-result');output.setAttribute('aria-live','polite');
 const defaults=()=>O.prepare(ctx.input({}));let base=defaults();
 const input=(label,key,initial)=>{const box=el('label',label),field=el('input');field.type='text';field.inputMode='decimal';field.value=n(initial);field.dataset.optimizerInput=key;field.setAttribute('aria-label',label);field.oninput=()=>{field.value=field.value.replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);};box.append(field);return {box,field};};
 const curb=input('پیمایش شهری وزن خالص (کیلومتر)','curbKm',ctx.saved?.curbKm??base.curbKm),days=input('حد جستجوی روزهای باقی‌مانده','maxDays',ctx.saved?.maxDays??base.maxDays);
 controls.append(curb.box,days.box);section.append(controls);
 const advanced=el('details','','phase-optimizer-options');advanced.append(el('summary','گزینه‌های محاسبه'));
 const options=el('div','','phase-optimizer-controls');const minimum=input('حداقل پیمایش هر بار و جاده (کیلومتر)','minimum',ctx.saved?.minimum||1),tolerance=input('تلورانس سهم هر جاده (کیلومتر)','tolerance',ctx.saved?.tolerance||0),seconds=input('زمان جستجو (ثانیه)','seconds',30);
 options.append(minimum.box,tolerance.box,seconds.box);advanced.append(options);
 const flexLabel=el('label','','phase-optimizer-check'),flex=el('input');flex.type='checkbox';flex.checked=ctx.saved?.urbanFlexible===true;flex.dataset.optimizerFlexible='';flexLabel.append(flex,el('span','اجازهٔ تغییر پیمایش چرخهٔ شهری داخل همان شهر'));advanced.append(flexLabel);
 const model=el('a','مدل ریاضی و فرضیات');model.href=asset('docs/durability-optimization.html');model.target='_blank';model.rel='noopener';advanced.append(model);section.append(advanced);
 let worker=null,disposed=false;
 const run=btn('پیشنهاد برنامه',solve,'primary'),cancel=btn('توقف محاسبه',stop);run.dataset.phaseOptimize='';cancel.hidden=true;const actions=el('div','','phase-optimizer-actions');actions.append(run,cancel);section.append(actions,output);host.append(section);run.disabled=ctx.disabled;
 function stop(){worker?.terminate();worker=null;run.disabled=ctx.disabled;cancel.hidden=true;controls.inert=false;advanced.inert=false;ctx.busy(false);}
 function messages(list,cls){const ul=el('ul','',cls);for(const text of list)ul.append(el('li',text));output.append(ul);}
 function solve(){
  if(disposed||ctx.disabled||worker)return;
  const config={curbKm:number(curb.field.value),maxDays:number(days.field.value),minimum:number(minimum.field.value),tolerance:number(tolerance.field.value),urbanFlexible:flex.checked};
  const input=ctx.input(config),prepared=O.prepare(input),duration=number(seconds.field.value);output.replaceChildren();
  if(prepared.errors.length){messages(prepared.errors,'phase-optimizer-errors');return;}
  if(!Number.isFinite(duration)||duration<1||duration>180){messages(['زمان جستجو باید بین ۱ تا ۱۸۰ ثانیه باشد.'],'phase-optimizer-errors');return;}
  if(!window.Worker){messages(['مرورگر از محاسبهٔ پس‌زمینه پشتیبانی نمی‌کند.'],'phase-optimizer-errors');return;}
  run.disabled=true;cancel.hidden=false;controls.inert=true;advanced.inert=true;ctx.busy(true);
  const progress=el('p','در حال آماده‌سازی محاسبه…','phase-optimizer-progress');output.append(progress);
  try{
   worker=new Worker(asset('durability-optimizer-worker.js'));
   worker.onerror=()=>{stop();output.replaceChildren();messages(['بارگذاری حل‌گر انجام نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید.'],'phase-optimizer-errors');};
   worker.onmessage=({data})=>{
    if(disposed)return;
    if(data.type==='progress'){progress.textContent=data.message;return;}
    stop();output.replaceChildren();
    if(data.type==='error'){messages([data.message],'phase-optimizer-errors');return;}
    const result=data.result;if(result.errors){messages(result.errors,'phase-optimizer-errors');}
    else{
     const metrics=el('div','','phase-optimizer-metrics');for(const [a,b]of [[n(result.dayCount)+' روز','کل برنامهٔ فاز'],[n(result.km)+' کیلومتر','پیمایش کامل'],[n(prepared.loads.length),'حالت بار']]){const box=el('div');box.append(el('strong',a),el('span',b));metrics.append(box);}output.append(metrics);
     output.append(el('p',result.optimal?'کمترین تعداد روز برای همین قیود پیدا شد.':'برنامهٔ معتبر پیدا شد؛ کمینه‌بودن تعداد روز هنوز اثبات نشده است.','phase-optimizer-verdict'));
     const table=el('div','','phase-optimizer-loads');for(const load of prepared.loads){const all=[...prepared.prefix.map(d=>({load:d.legs?.[0]?.loadCondition,legs:d.legs})),...result.days].filter(d=>d.load===load),line=el('div');line.append(el('strong',load),el('span',n(all.length)+' روز'),el('span',n(all.reduce((s,d)=>s+(d.legs||[]).reduce((a,l)=>a+l.km,0),0))+' کیلومتر'));table.append(line);}output.append(table);
     const apply=btn('قرار دادن در برنامه فاز',()=>{
      if(ctx.input(config).origin!==input.origin){output.replaceChildren();messages(['مبدأ تغییر کرده است؛ برنامه را دوباره محاسبه کنید.'],'phase-optimizer-errors');return;}
      const fixed=prepared.prefix.map(d=>({id:d.planDayId||'fixed-'+prepared.phase+'-'+d.day,lockedDay:d.day,load:d.legs?.[0]?.loadCondition||d.loadCondition,legs:structuredClone(P.dayLegs(d))}));
      const token=crypto.randomUUID();const newDays=result.days.map((d,i)=>({...d,id:token+'-day-'+i,legs:d.legs.map((l,j)=>({...l,id:token+'-leg-'+i+'-'+j}))}));
      ctx.apply({version:5,phase:prepared.phase,startCity:prepared.origin,groups:[],days:[...fixed,...newDays],optimizer:{...result.options,loads:prepared.loads,required:prepared.required},solution:{status:result.status,optimal:result.optimal,generatedAt:new Date().toISOString()}});apply.disabled=true;
     },'primary');apply.dataset.optimizerApply='';output.append(apply);
    }
    if(result.warnings?.length){const details=el('details','','phase-optimizer-warnings');details.append(el('summary','مسیرهای نیازمند بررسی ('+n(result.warnings.length)+')'));const list=el('ul');for(const w of result.warnings)list.append(el('li',w));details.append(list);output.append(details);}
   };
   worker.postMessage({input,seconds:duration,modelUrl:asset('durability-optimizer.js'),solverUrl:asset('vendor/highs/highs.js'),wasmUrl:asset('vendor/highs/highs.wasm')});
  }catch(error){stop();output.replaceChildren();messages([error.message],'phase-optimizer-errors');}
 }
 return ()=>{disposed=true;worker?.terminate();worker=null;};
}
function renderDays(host,ctx){
 const {draft,preview,locked,readOnly,catalog,rows,changed,icon,remove,map}=ctx;
 for(const load of [...new Set(draft.days.map(d=>d.load))]){
  const group=draft.days.filter(d=>d.load===load),card=el('article','','cr-load-card phase-optimized-load'),head=el('header','','cr-load-head'),heading=el('div','','cr-load-heading');
  card.dataset.optimizedLoad=load;heading.append(el('h2',load),el('p',n(group.length)+' روز · '+n(group.reduce((s,d)=>s+d.legs.reduce((a,l)=>a+l.km,0),0))+' کیلومتر'));head.append(window.BAMCO_COMPREHENSIVE_ROUTING.loadIcon(load),heading);card.append(head);
  for(const day of group){
   const index=draft.days.indexOf(day),saved=preview.find(d=>d.planDayId===day.id||day.lockedDay===d.day),frozen=readOnly||Boolean(saved&&saved.day<=locked),box=el('details','','phase-optimized-day'),summary=el('summary','','phase-optimized-day-head');box.dataset.optimizedDay=day.id;
   const types=[...new Set(day.legs.map(l=>l.routeId))],arts=el('div','','phase-optimized-icons');types.forEach(r=>arts.append(icon(r)));
   summary.append(el('strong','روز '+n(saved?.day||index+1),'phase-optimized-number'),arts,el('span',(day.legs[0]?.origin||draft.startCity)+' — '+(day.legs.at(-1)?.destination||''),'phase-optimized-endpoints'),el('b',n(day.legs.reduce((s,l)=>s+l.km,0))+' کیلومتر'));box.append(summary);
   const body=el('div','','phase-optimized-body'),chain=el('div','','phase-optimized-chain');
   if(day.legs.length)chain.append(el('span',day.legs[0].origin));for(const l of day.legs){chain.append(el('i','—'),el('span',l.destination));}body.append(chain);
   day.legs.forEach((leg,j)=>{
    const row=el('div','','phase-optimized-leg'),from=j?day.legs[j-1].destination:index?draft.days[index-1].legs.at(-1)?.destination:draft.startCity,select=el('select');select.setAttribute('aria-label','مسیر روز '+n(saved?.day||index+1)+' بخش '+n(j+1));
    const choices=P.optionsFrom(catalog,from);for(const edge of choices)select.append(new Option((edge.name||edge.origin+' — '+edge.destination)+' · '+O.names[edge.routeId],edge.id));if(!choices.some(e=>e.id===leg.roadId))select.append(new Option(leg.route,leg.roadId));select.value=leg.roadId;select.disabled=frozen;
    select.onchange=()=>{const edge=choices.find(e=>e.id===select.value);if(!edge)return;day.legs[j]={...P.leg(edge,edge.km,draft.phase),id:leg.id,loadCondition:day.load};changed();};
    row.append(icon(leg.routeId),select,el('b',n(leg.km)+' کیلومتر'));
    if(!frozen){const del=remove('حذف بخش '+n(j+1),()=>{day.legs.splice(j,1);changed();});row.append(del);}body.append(row);
   });
   if(!frozen){const controls=el('div','','phase-optimizer-actions'),choices=P.optionsFrom(catalog,day.legs.at(-1)?.destination||draft.startCity),select=el('select');select.setAttribute('aria-label','افزودن مسیر به روز '+n(saved?.day||index+1));select.append(new Option('افزودن مسیر یا تکرار مسیر متصل',''));for(const edge of choices)select.append(new Option((edge.name||edge.origin+' — '+edge.destination)+' · '+n(edge.km)+' کیلومتر',edge.id));select.onchange=()=>{const edge=choices.find(e=>e.id===select.value);if(edge){day.legs.push({...P.leg(edge,edge.km,draft.phase),id:crypto.randomUUID(),loadCondition:day.load});changed();}};controls.append(select,btn('حذف روز',()=>{draft.days.splice(index,1);changed();},'phase-optimizer-delete'));body.append(controls);}
   map(body,day);box.append(body);card.append(box);
  }
  host.append(card);
 }
 window.BAMCO_DROPDOWNS?.(host);
}
window.BAMCO_OPTIMIZER_UI={mount,renderDays};
})();
