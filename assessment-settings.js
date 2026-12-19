(() => {
'use strict';

const portal=window.BAMCO_PORTAL;
const planner=window.BAMCO_DURABILITY_PLANNER;

const number=new Intl.NumberFormat('fa-IR');
const titles={drive:'تنظیمات آزمون قابلیت رانندگی',durability:'تنظیمات آزمون دوام',logs:'لاگ‌های سیستمی'};
const text=(tag,value,className)=>{
 const element=document.createElement(tag);
 element.textContent=value;
 if(className)element.className=className;
 return element;
};
function button(label,handler){
 const control=text('button',label,'portal-secondary');
 control.type='button';
 control.onclick=handler;
 return control;
}
const persianDigits='۰۱۲۳۴۵۶۷۸۹';
const localDigits=value=>window.BAMCO_I18N?window.BAMCO_I18N.formatDigits(value,undefined,'mileage'):String(value??'').replace(/[0-9٠-٩]/g,d=>persianDigits['٠١٢٣٤٥٦٧٨٩'.includes(d)?'٠١٢٣٤٥٦٧٨٩'.indexOf(d):Number(d)]).replace(/\./g,'٫');
function numericValue(control){
 const value=control.value.trim().replace(/[۰-۹٠-٩]/g,d=>/[۰-۹]/.test(d)?persianDigits.indexOf(d):'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,]/g,'').replace('٫','.');
 return /^\d+(?:\.\d+)?$/.test(value)?Number(value):NaN;
}
function input(value,min,max,step=1){
 const field=document.createElement('input');
 Object.assign(field,{type:'text',inputMode:Number(step)<1?'decimal':'numeric',value:localDigits(value),required:true,dir:'ltr'});
 field.className='functional-number';
 field.addEventListener('input',()=>{
  const start=field.selectionStart,end=field.selectionEnd;
  field.value=localDigits(field.value);
  field.setSelectionRange(start,end);
  const number=numericValue(field),increments=(number-min)/Number(step);
  field.setCustomValidity(!field.value||number>=min&&number<=max&&Math.abs(increments-Math.round(increments))<0.000001?'':'یک عدد معتبر در بازه '+localDigits(min)+' تا '+localDigits(max)+' وارد کنید.');
 });
 return field;
}
function field(name,control){
 const label=text('label',name,'field');
 label.append(control);
 return label;
}
function formFor(host,kind,saved,values,submitValues){
 const form=text('form','','functional-settings-form');
 const submit=text('button','ذخیره تنظیمات','primary');
 submit.type='submit';
 form.id='functional-settings-form';
 submit.setAttribute('form',form.id);
 const status=text('p','','functional-settings-status');
 status.setAttribute('role','status');
 status.classList.add('functional-settings-submit');
 form.append(values,status);
 host.querySelector('.assessment-page-toolbar').append(submit);
 host.append(form);
 let revision=saved?.revision||0;
 form.onsubmit=async event=>{
  event.preventDefault();
  try{
   const definition=submitValues();
   submit.disabled=true;
   status.textContent='در حال ذخیره…';
   const {data,error}=await portal.rpc('bamco_functional_settings',{operation:'save',kind,definition,expected_revision:revision});
   if(error)throw Error('ذخیره تنظیمات انجام نشد. دوباره تلاش کنید.');
   if(!data)throw Error('تنظیمات در تب یا دستگاه دیگری تغییر کرده است. صفحه را دوباره باز کنید.');
   revision=data.revision;
   status.textContent='ذخیره شد.';
   portal.activity?.('visit','settings-'+kind+'/saved');
  }catch(error){status.textContent=error.message}
  finally{submit.disabled=false}
 };
 return {form,status};
}
function table(container,headers){
 const table=text('table','','result-table');
 const head=table.createTHead().insertRow();
 for(const title of headers){const th=text('th',title);th.scope='col';head.append(th)}
 const body=table.createTBody();
 const scroll=text('div','','route-table-scroll');
 scroll.append(table);
 container.append(scroll);
 return body;
}
function routeBadge(kind,name){
 const badge=text('span','','settings-route-badge');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const symbol=document.createElementNS(svg.namespaceURI,'use');
 const update=(id,label)=>{
  const known=planner.routes.some(route=>route.id===id);
  svg.hidden=!known;
  svg.style.display=known?'':'none';
  symbol.setAttribute('href','./assets/route-types.svg?v=06b7be2620213e0f#'+(known?id:'rural'));
  badge.lastChild.textContent=label||'—';
 };
 svg.setAttribute('viewBox','0 0 96 96');
 svg.setAttribute('aria-hidden','true');
 svg.append(symbol);
 badge.append(svg,text('span',''));
 update(kind,name);
 return {badge,update};
}
function durabilityForm(host,saved){
 const definition=saved?.definition;
 const values=text('div','','functional-settings-values');
 const setup=text('section','','durability-settings-plan');
 const phaseCount=input(planner.phaseCount(definition),1,100);phaseCount.id='durabilityPhaseCount';
 const start=document.createElement('select');start.id='durabilityDefaultOrigin';
 const end=document.createElement('select');end.id='durabilityDefaultDestination';
 function cityEditor(select,kind,label,names,selected){
  const editor=text('div','','durability-city-editor'),list=text('div','','durability-origin-list');
  const newCity=document.createElement('input');newCity.type='text';newCity.maxLength=80;newCity.placeholder='نام شهر';newCity.id='durabilityNew'+kind;
  const status=text('p','','durability-origin-status');status.setAttribute('role','status');
  function render(value){
   select.replaceChildren(...names.map(city=>new Option(city,city)));select.value=value;
   list.replaceChildren(...names.map(city=>text('span',city,'durability-city-chip durability-'+kind.toLowerCase()+'-chip')));
   select._refreshDropdown?.();
  }
  function add(){
   const name=planner.cityName(newCity.value);
   if(!name||name.length>80){status.textContent='نام شهر را بین ۱ تا ۸۰ حرف وارد کنید.';newCity.focus();return;}
   if(names.includes(name)){status.textContent='این '+label+' در فهرست وجود دارد.';return;}
   names.push(name);render(name);newCity.value='';status.textContent='';
  }
  newCity.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();add();}});
  const control=button('+ افزودن '+label,add);control.id='durabilityAdd'+kind;
  const row=text('div','','durability-origin-add');row.append(field(label+' جدید',newCity),control);
  editor.append(row,list,status);render(selected);return {editor,names};
 }
 const origin=cityEditor(start,'Origin','مبدأ',planner.origins(definition),planner.startCity(definition));
 const destination=cityEditor(end,'Destination','مقصد',planner.destinationOptions(definition),planner.endCity(definition));
 const cities=text('div','','durability-city-editors');cities.append(origin.editor,destination.editor);
 setup.append(field('تعداد فازهای آزمون',phaseCount),field('مبدأ پیش‌فرض شروع',start),field('مقصد پیش‌فرض پایان',end),cities);values.append(setup);
 const range=text('div','','formgrid functional-settings-range');
 const [min,max,step]=['min','max','step'].map(key=>input((definition?.range||planner.defaultRange)[key],1,200000));
 range.append(field('حداقل پیمایش (کیلومتر)',min),field('حداکثر پیمایش (کیلومتر)',max),field('گام پیمایش (کیلومتر)',step));
 values.append(range);
 const controls={},totals={};
 function showTotal(key){
  const sum=Object.values(controls[key]).reduce((total,route)=>total+numericValue(route.share),0);
  const valid=Number.isFinite(sum)&&Math.abs(sum-100)<=0.000001;
  totals[key].hidden=valid;
  totals[key].textContent=valid?'':Number.isFinite(sum)?'جمع سهم مسیرها باید ۱۰۰٪ باشد. مقدار فعلی '+number.format(sum)+'٪ است.':'سهم همه مسیرها را به‌صورت عدد معتبر وارد کنید.';
  totals[key].classList.toggle('is-invalid',!valid);
 }
 for(const [index,key] of ['no','yes'].entries()){
  const panel=text('section','','functional-settings-profile');
  panel.append(text('h2',key==='yes'?'خودروی دو دیفرانسیل':'خودروی فاقد دو دیفرانسیل'));
  values.append(panel);
  const body=table(panel,['نوع مسیر','سهم مسیر (درصد)','سقف روزانه (کیلومتر)']);
  controls[key]={};
  for(const route of planner.routes){
   const initial=definition?.profiles[key]?.[route.id];
   const share=input(initial?.share??route.weights[index],0,100,0.001);
   const cap=input(initial?.cap??route.cap,1,200000);
   share.setAttribute('aria-label','سهم '+route.name);
   cap.setAttribute('aria-label','سقف روزانه '+route.name);
   share.readOnly=key==='no'&&route.id==='offroad';
   const row=body.insertRow();
   row.insertCell().append(routeBadge(route.id,route.name).badge);
   row.insertCell().append(share);
   row.insertCell().append(cap);
   controls[key][route.id]={share,cap};
   share.addEventListener('input',()=>showTotal(key));
  }
  totals[key]=text('p','','settings-share-total');totals[key].setAttribute('role','status');panel.append(totals[key]);showTotal(key);
 }
 formFor(host,'durability',saved,values,()=>{
  const range={min:numericValue(min),max:numericValue(max),step:numericValue(step)};
  if(range.max<=range.min||range.step>range.max-range.min||(range.max-range.min)%range.step)
   throw Error('حداکثر باید از حداقل بیشتر باشد و فاصله دو حد بر گام پیمایش بخش‌پذیر باشد.');
  const profiles={};
  for(const key of ['no','yes']){
   const routes=Object.entries(controls[key]).map(([id,{share,cap}])=>[id,{share:numericValue(share),cap:numericValue(cap)}]);
   if(Math.abs(routes.reduce((sum,[,route])=>sum+route.share,0)-100)>0.000001)
    throw Error('جمع سهم مسیرها برای هر نوع خودرو باید ۱۰۰ درصد باشد.');
   profiles[key]=Object.fromEntries(routes);
  }
  const count=numericValue(phaseCount);
  if(!Number.isInteger(count)||count<1||count>100)throw Error('تعداد فازها باید عدد صحیح بین ۱ تا ۱۰۰ باشد.');
  if(!destination.names.includes(end.value))throw Error('مقصد را از فهرست انتخاب کنید.');
  return {range,profiles,phaseCount:count,origins:origin.names.slice(),destinations:destination.names.slice(),startCity:start.value,endCity:end.value};
 });
}
const bankRoute=(row,reverse=false)=>{
 const routeMap=reverse?{...row,origin:row.destination,destination:row.origin,originPoint:row.destinationPoint,destinationPoint:row.originPoint,mapPoints:row.mapPoints?.slice().reverse(),mapStops:row.mapStops?.slice().reverse(),name:row.destination+' — '+row.origin}:{...row};
 return {routeMap,route:routeMap.name||routeMap.origin+' — '+routeMap.destination,type:planner.routes.find(route=>route.id===row.routeId)?.name||'',
  routeId:row.routeId,roadId:row.id+(reverse?':reverse':''),origin:routeMap.origin,destination:routeMap.destination,roadKm:row.km,km:row.km==null?null:planner.precision(row.km)};
};
const routeLabel=value=>String(value||'').replace(/\s*[→←↔⟶⟵ـ–—]\s*/g,' - ');
function driveForm(host,saved,catalogRequest){
 const database=window.BAMCO_DATA;
 const workbook=[...new Map(database.driveDays.flatMap(planner.driveLegs).map(row=>[routeKey(row),row])).values()];
 const routes=new Map(workbook.map(row=>[routeKey(row),row]));
 function routeKey(row){return row.roadId?'bank:'+row.roadId:'workbook:'+row.route}
 const values=text('div','','functional-settings-values');
 const initial=saved?.definition.days||database.driveDays;
 const count=input(initial.length,1,365);
 const days=initial.map(row=>planner.driveDay(row));
 let visibleCount=days.length;
 const summary=text('div','','drive-settings-summary');
 const total=text('strong','','drive-settings-total');total.setAttribute('aria-live','polite');
 const totalBox=text('div','','drive-settings-metric');totalBox.append(text('span','جمع پیمایش برنامه'),total);
 summary.append(field('تعداد روزهای آزمون',count),totalBox);values.append(summary);
 const list=text('div','','drive-day-editors');values.append(list);
 const selects=new Map();
 const validLeg=leg=>Boolean(leg.route)&&Number.isFinite(leg.km)&&leg.km>=1&&leg.km<=200000;
 function updateTotal(){
  const plan=days.slice(0,visibleCount);
  const valid=plan.length===visibleCount&&plan.every(day=>day.legs.every(validLeg));
  total.textContent=(valid?number.format(planner.precision(plan.reduce((sum,day)=>sum+day.km,0))):'—')+' کیلومتر';
 }
 function populate(select,current){
  select.replaceChildren(new Option('انتخاب مسیر',''));
  for(const [key,route] of routes)select.add(new Option(routeLabel(route.route),key));
  if(current.route&&!routes.has(routeKey(current)))select.add(new Option(routeLabel(current.route)+' (ثبت‌شده)','saved'));
  select.value=current.route?(routes.has(routeKey(current))?routeKey(current):'saved'):'';
  select._refreshDropdown?.();
 }
 function renderCard(card,index,focusLeg){
  const day=days[index];card.replaceChildren();
  for(const [select] of selects)if(!select.isConnected)selects.delete(select);
  const heading=text('header','','drive-day-heading');
  const title=text('h2','','drive-day-number');title.id='drive-day-'+index;
  title.append(text('span','روز'),text('strong',number.format(index+1)));
  card.setAttribute('aria-labelledby',title.id);heading.append(title);
  const removeDay=button('×',()=>{
   if(visibleCount<=1)return;
   days.splice(index,1);visibleCount--;
   count.value=localDigits(visibleCount);count.setCustomValidity('');renderDays();
   list.children[Math.min(index,visibleCount-1)]?.querySelector('.drive-remove-day')?.focus();
  });
  removeDay.classList.add('drive-remove-day');
  removeDay.setAttribute('aria-label','حذف روز '+number.format(index+1));
  removeDay.disabled=visibleCount<=1;
  removeDay.title=removeDay.disabled?'حداقل یک روز باید باقی بماند.':removeDay.getAttribute('aria-label');
  const dayDistance=text('span','','drive-day-distance');heading.append(dayDistance);
  const content=text('div','','drive-day-content'),legsHost=text('div','','drive-day-legs');
  const sync=()=>{
   days[index]=planner.driveDay(days[index],day.legs);
   dayDistance.hidden=day.legs.length<2;
   dayDistance.textContent=day.legs.every(validLeg)?number.format(days[index].km)+' کیلومتر':'—';
   updateTotal();
  };
  day.legs.forEach((current,legIndex)=>{
   const row=text('div','','drive-leg-editor');row.dataset.leg=legIndex;
   const select=document.createElement('select');select.required=true;
   const suffix='روز '+number.format(index+1)+'، مسیر '+number.format(legIndex+1);
   select.setAttribute('aria-label','مسیر '+suffix);populate(select,current);
   selects.set(select,{index,legIndex});
   const km=input(current.km??'',1,200000,'0.001');km.setAttribute('aria-label','پیمایش '+suffix);
   const roundTrip=document.createElement('input');roundTrip.type='checkbox';roundTrip.checked=current.roundTrip===true;
   roundTrip.setAttribute('aria-label','رفت‌وبرگشت '+suffix);
   const trip=text('label','','drive-leg-trip');trip.append(roundTrip,text('span','رفت‌وبرگشت'));
   const refreshDistance=()=>{
    const distance=day.legs[legIndex].km;
    km.value=Number.isFinite(distance)?localDigits(distance):'';
    km.setCustomValidity(!km.value||distance>=1&&distance<=200000?'':'پیمایش باید بین ۱ تا ۲۰۰٬۰۰۰ کیلومتر باشد.');
   };
   const category=routeBadge(current.routeId,current.type);
   const badge=text('div','','drive-leg-type');badge.append(category.badge);
   const refreshType=()=>{row.dataset.route=day.legs[legIndex].routeId||'neutral'};refreshType();
   select.onchange=()=>{
    const chosen=routes.get(select.value);
    // Bank distance is one-way; km always stores the editable total for this leg.
    const oneWayKm=chosen?.roadKm??chosen?.km??null;
    if(chosen?.routeMap?.defaultRoundTrip===true)roundTrip.checked=true;
    else if(day.legs[legIndex]?.routeMap?.defaultRoundTrip===true)roundTrip.checked=false;
    day.legs[legIndex]={...chosen,roundTrip:roundTrip.checked,oneWayKm,
     km:oneWayKm===null?null:planner.precision(oneWayKm*(roundTrip.checked?2:1))};
    refreshDistance();
    category.update(chosen?.routeId,chosen?.type);refreshType();sync();
   };
   km.oninput=()=>{
    const leg=day.legs[legIndex];leg.km=numericValue(km);
    leg.oneWayKm=leg.km/(roundTrip.checked?2:1);sync();
   };
   roundTrip.onchange=()=>{
    const leg=day.legs[legIndex];
    // Preserve the base between toggles instead of repeatedly doubling a saved total.
    const base=Number.isFinite(leg.oneWayKm)?leg.oneWayKm:Number.isFinite(leg.km)?leg.km/(leg.roundTrip===true?2:1):null;
    leg.oneWayKm=base;leg.roundTrip=roundTrip.checked;
    leg.km=base===null?null:planner.precision(base*(leg.roundTrip?2:1));
    refreshDistance();sync();
   };
   const remove=button('×',()=>{
    days[index].legs.splice(legIndex,1);days[index]=planner.driveDay(days[index]);
    renderCard(card,index,Math.max(0,legIndex-1));updateTotal();
   });
   remove.classList.add('drive-remove-leg');remove.setAttribute('aria-label','حذف مسیر '+number.format(legIndex+1)+' از روز '+number.format(index+1));
   remove.title=remove.getAttribute('aria-label');remove.hidden=day.legs.length===1;
   row.append(badge,field(day.legs.length>1?'مسیر '+number.format(legIndex+1):'مسیر',select),field('پیمایش (کیلومتر)',km),remove,trip);
   legsHost.append(row);
  });
  const add=button('+ افزودن مسیر',()=>{
   days[index].legs.push({km:null});renderCard(card,index,days[index].legs.length-1);updateTotal();
  });add.classList.add('drive-add-leg');add.setAttribute('aria-label','افزودن مسیر به روز '+number.format(index+1));
  legsHost.lastElementChild.append(add);
  content.append(legsHost);card.append(removeDay,heading,content);sync();
  if(focusLeg!==undefined)card.querySelectorAll('select')[focusLeg]?.focus();
 }
 function renderDays(){
  list.replaceChildren();selects.clear();
  for(let i=0;i<visibleCount;i++){
   days[i]??={day:i+1,legs:[{km:null}]};
   days[i].day=i+1;
   const card=text('article','','drive-day-editor');card.dataset.day=i+1;list.append(card);renderCard(card,i);
  }
  updateTotal();
 }
 count.oninput=()=>{if(count.validity.valid){visibleCount=numericValue(count);renderDays()}};
 renderDays();
 const catalogStatus=text('p','در حال دریافت مسیرهای بانک…','functional-settings-status');
 catalogStatus.setAttribute('role','status');values.append(catalogStatus);
 catalogRequest.then(catalog=>{
  if(!host.isConnected)return;
  for(const entry of catalog)for(const reverse of entry.bidirectional&&entry.origin!==entry.destination?[false,true]:[false]){
   const route=bankRoute(entry,reverse);routes.set(routeKey(route),route);
  }
  for(const [select,{index,legIndex}] of selects)if(select.isConnected)populate(select,days[index].legs[legIndex]);
  catalogStatus.remove();
 }).catch(()=>{catalogStatus.textContent='مسیرهای بانک دریافت نشدند. مسیرهای برنامه پایه در دسترس‌اند.'});
 const currentDefinition=()=>{
  const plan=days.slice(0,visibleCount).map((day,i)=>planner.driveDay({...day,day:i+1}));
  if(plan.some(day=>!day.legs.every(validLeg)||day.km>200000))throw Error('مسیر و پیمایش همه روزها را مشخص کنید؛ پیمایش هر روز حداکثر ۲۰۰٬۰۰۰ کیلومتر است.');
  return {days:plan};
 };
 const {form,status}=formFor(host,'drive',saved,values,currentDefinition);
 const excel=button('',async()=>{
  if(excel.disabled||!form.reportValidity())return;
  try{
   const definition=structuredClone(currentDefinition());
   excel.disabled=true;excel.setAttribute('aria-busy','true');status.textContent='در حال آماده‌سازی اکسل…';
   const tools=await window.BAMCO_BANKS.loadTools();
   await tools.downloadDriveExcel(definition.days);status.textContent='فایل اکسل آماده شد.';
  }catch{status.textContent='خروجی اکسل آماده نشد. دوباره تلاش کنید.';status.scrollIntoView({block:'center'});}
  finally{excel.disabled=false;excel.removeAttribute('aria-busy');}
 });
 excel.classList.add('drive-settings-excel');excel.title='دانلود اکسل برنامه';excel.setAttribute('aria-label',excel.title);
 excel.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10l4 4v14H7zM17 3v5h4M3 8h11v11H3zM6 11l5 5m0-5-5 5"/></svg>';
 host.querySelector('.assessment-page-toolbar').append(excel);
}
function userText(value){
 const span=text('span',value);
 span.dataset.noTranslate='';
 return span;
}
const activitySections={
  case:'پرونده',home:'صفحه اصلی',active:'ارزیابی‌های فعال',history:'تاریخچه',observer:'نظارت موقعیت',
  weighting:'وزن‌دهی',questions:'بانک سؤالات',routes:'بانک مسیرها',prompts:'بانک پرامپت‌ها',
  settings:'تنظیمات','settings-drive':titles.drive,'settings-durability':titles.durability,'settings-weighting':'تنظیمات وزن‌دهی',
  'settings-equipment':'تنظیمات آپشن‌ها و اکسسوری‌ها',
  logs:titles.logs,users:'مدیریت کاربران',saved:'ذخیره تنظیمات',
  specifications:'مشخصات خودرو',equipment:'آپشن‌ها و اکسسوری‌ها',types:'انواع ارزیابی',drive:'قابلیت رانندگی',durability:'دوام',
  comprehensive:'ارزیابی جامع',static:'بررسی استاتیک',supplementary:'بررسی استاتیک',results:'نتایج',dashboard:'داشبورد نتایج',
  start:'شروع ارزیابی',forms:'فرم ارزیابی',routing:'مسیریابی',calendar:'تقویم',form:'فرم',route:'مسیر',
  scores:'امتیازها',phases:'فازها',days:'روزها'
};
function activityName(item){
 return (item.section||'').split('/').filter(Boolean).map(part=>{
  if(/^\d+$/.test(part))return number.format(part);
  return Object.hasOwn(activitySections,part)?activitySections[part]:'بخش نامشخص';
 }).join(' / ');
}
function localTime(value){
 const date=new Date(value);
 return value&&!Number.isNaN(date.getTime())?date.toLocaleString('fa-IR',{timeZone:'Asia/Tehran'}):'زمان نامشخص';
}
const activityAction={login:'ورود',logout:'خروج',visit:'بازدید'};
const logLoadError='دریافت لاگ‌ها انجام نشد.';
async function sessions(args){
 const {data,error}=await portal.rpc('bamco_functional_sessions',args);
 if(error||!data)throw Error(logLoadError);
 return data;
}
async function showSession(host,row){
 const dialog=text('dialog','','portal-dialog activity-dialog');
 const title=text('h2','مسیر بازدیدهای ');
 title.append(userText(row.actor_name));
 const close=button('بستن',()=>dialog.close());
 const header=text('header','','activity-dialog-header');header.append(title,close);
 const content=text('div','','portal-dialog-body');
 const status=text('p','در حال دریافت رویدادها…');status.setAttribute('role','status');
 content.append(status);dialog.append(header,content);host.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.showModal();
 try{
  const events=await sessions({session_login:row.id});
  const list=text('ol','','activity-timeline');
  for(const [index,event] of events.entries()){
   const item=text('li','','activity-event');
   item.dataset.action=event.action;
   const dot=text('span',number.format(index+1),'activity-dot');dot.setAttribute('aria-hidden','true');
   const description=text('div','','activity-event-content');
   const heading=text('strong',Object.hasOwn(activityAction,event.action)?activityAction[event.action]:'رویداد نامشخص');
   const time=text('time',localTime(event.occurred_at));time.dateTime=event.occurred_at;
   description.append(heading,time);
   const location=activityName(event);
   if(location)description.append(text('p',location));
   if(event.assessment_title){const label=text('small','پرونده ');label.append(userText(event.assessment_title));description.append(label);}
   else if(event.assessment_id)description.append(text('small','نام پرونده در دسترس نیست.'));
   item.append(dot,description);list.append(item);
  }
  if(events.length&&!events.some(event=>event.action==='logout'))content.replaceChildren(list,text('p','خروج ثبت نشده است.'));
  else content.replaceChildren(list);
 }catch{status.textContent=logLoadError}
}
const persianPartsFormat=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
const persianDateFormat=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'UTC'});
const tehranDayFormat=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tehran'});
const persianMonths=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const dayMilliseconds=86400000;
function dateParts(format,date){
 return Object.fromEntries(format.formatToParts(date).filter(part=>['year','month','day'].includes(part.type)).map(part=>[part.type,Number(part.value)]));
}
function persianMonthStart(year,month){
 // Match the dates generated by the browser's Persian calendar for this year.
 const start=Date.UTC(year+621,1,20);
 for(let offset=0;offset<410;offset++){
  const date=new Date(start+offset*dayMilliseconds);
  const parts=dateParts(persianPartsFormat,date);
  if(parts.year===year&&parts.month===month&&parts.day===1)return date;
 }
 throw Error('ماه شمسی در دسترس نیست.');
}
function persianDateField(host,title){
 const control=document.createElement('input');
 Object.assign(control,{type:'text',readOnly:true,placeholder:'انتخاب تاریخ شمسی'});
 control.setAttribute('aria-haspopup','dialog');
 let value='';
 function open(){
  const today=dateParts(tehranDayFormat,new Date());
  const seed=value?new Date(value+'T00:00:00Z'):new Date(Date.UTC(today.year,today.month-1,today.day));
  const selected=dateParts(persianPartsFormat,seed);
  let {year,month}=selected;
  const dialog=text('dialog','','portal-dialog activity-calendar');
  dialog.setAttribute('aria-label',title+' · تقویم شمسی');
  const panel=text('div','','activity-calendar-panel');
  dialog.append(panel);host.append(dialog);
  dialog.addEventListener('close',()=>{dialog.remove();control.focus()},{once:true});
  function renderMonth(){
   const first=persianMonthStart(year,month);
   const next=month===12?persianMonthStart(year+1,1):persianMonthStart(year,month+1);
   const heading=text('div','','activity-calendar-heading');
   function move(delta){
    month+=delta;
    if(month===13){year++;month=1}
    if(month===0){year--;month=12}
    renderMonth();
    (delta<0?panel.querySelector('[data-prev-month]'):panel.querySelector('[data-next-month]'))?.focus();
   }
   const previous=button('ماه قبل',()=>move(-1)),following=button('ماه بعد',()=>move(1));
   previous.dataset.prevMonth='';following.dataset.nextMonth='';
   heading.append(previous,text('strong',persianMonths[month-1]+' '+number.format(year)),following);
   const grid=text('div','','activity-calendar-grid');
   const weekdays={en:['Sat','Sun','Mon','Tue','Wed','Thu','Fri'],zh:['六','日','一','二','三','四','五']};
   for(const weekDay of weekdays[document.documentElement.lang]||['ش','ی','د','س','چ','پ','ج'])grid.append(text('span',weekDay));
   for(let spacer=0;spacer<(first.getUTCDay()+1)%7;spacer++)grid.append(text('span',''));
   for(let day=1;day<=(next-first)/dayMilliseconds;day++){
    const date=new Date(first.getTime()+(day-1)*dayMilliseconds);
    const iso=date.toISOString().slice(0,10);
    const choice=button(number.format(day),()=>{
     value=iso;control.value=localDigits(persianDateFormat.format(date));dialog.close();
    });
    choice.setAttribute('aria-label',persianDateFormat.format(date));
    if(iso===value)choice.setAttribute('aria-pressed','true');
    grid.append(choice);
   }
   panel.replaceChildren(heading,grid,button('بستن',()=>dialog.close()));
  }
  renderMonth();dialog.showModal();
 }
 control.onclick=open;
 control.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}};
 return {label:field(title,control),get value(){return value},clear(){value='';control.value=''}};
}
async function logs(host){
 const panel=text('section','','functional-settings-form');
 const filters=text('form','','activity-filters');
 const user=document.createElement('input');user.type='search';
 const from=persianDateField(host,'از تاریخ'),to=persianDateField(host,'تا تاریخ');
 user.maxLength=120;
 const submit=text('button','اعمال فیلتر','portal-primary');submit.type='submit';
 const status=text('p','','functional-settings-status');status.setAttribute('role','status');
 const pagination=text('nav','','functional-settings-actions activity-pagination');pagination.setAttribute('aria-label','صفحات لاگ');
 filters.append(field('نام کاربر',user),from.label,to.label,submit,
  button('پاک کردن فیلتر',()=>{filters.reset();from.clear();to.clear();applied={};load(1)}));
 panel.append(filters,status);
 const body=table(panel,['کاربر','زمان ورود','مسیر بازدیدها']);
 panel.append(pagination);host.append(panel);
 let applied={},generation=0;
 filters.onsubmit=event=>{
  event.preventDefault();
  if(from.value&&to.value&&from.value>to.value){status.textContent='تاریخ شروع باید پیش از تاریخ پایان باشد.';return}
  applied={user_filter:user.value,from_date:from.value||null,to_date:to.value||null};load(1);
 };
 async function load(page){
  const request=++generation;
  status.textContent='در حال دریافت…';
  body.replaceChildren();pagination.replaceChildren();
  try{
   const data=await sessions({...applied,page_number:page});
   if(!host.isConnected||request!==generation)return;
   for(const row of data.rows){
    const tr=body.insertRow();
    tr.insertCell().append(userText(row.actor_name));
    tr.insertCell().textContent=localTime(row.occurred_at);
    tr.insertCell().append(button('نمایش بازدیدها',()=>showSession(host,row)));
   }
   status.textContent=data.total?number.format(data.total)+' ورود':'ورودی مطابق فیلتر پیدا نشد.';
   const totalPages=Math.ceil(data.total/15);
   if(totalPages>1){
    const previous=button('قبلی',()=>load(page-1));previous.disabled=page<=1;
    const next=button('بعدی',()=>load(page+1));next.disabled=page>=totalPages;
    pagination.append(previous,text('span','صفحه '+number.format(page)+' از '+number.format(totalPages)),next);
   }
  }catch{if(request===generation)status.textContent=logLoadError}
 }
 await load(1);
}
async function mount(host,screen,settingsRequest){
 if(!portal.user?.admin&&!portal.can(screen))return;
 if(screen==='logs'){await logs(host);return}
 const kind=screen==='settings-drive'?'drive':'durability';
 const status=text('p','در حال دریافت تنظیمات…');
 status.setAttribute('role','status');
 host.append(status);
 const catalogRequest=kind==='drive'
  ?window.BAMCO_BANKS.loadRoutes().then(()=>window.BAMCO_DATA.roadCatalog):null;
 // Attach the rejection handler while the saved program is loading.
 catalogRequest?.catch(()=>{});
 const {data,error}=await (settingsRequest||portal.rpc('bamco_functional_settings'));
 if(!host.isConnected)return;
 if(error)throw Error('دریافت تنظیمات انجام نشد.');
 status.remove();
 if(kind==='drive')driveForm(host,data?.drive,catalogRequest);
 else durabilityForm(host,data?.durability);
}
window.BAMCO_SETTINGS={mount};
})();
