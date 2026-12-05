(() => {
'use strict';

const portal=window.BAMCO_PORTAL;
const planner=window.BAMCO_DURABILITY_PLANNER;
const database=window.BAMCO_DATA;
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
const localDigits=value=>String(value??'').replace(/[0-9٠-٩]/g,d=>persianDigits['٠١٢٣٤٥٦٧٨٩'.includes(d)?'٠١٢٣٤٥٦٧٨٩'.indexOf(d):Number(d)]).replace(/\./g,'٫');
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
 const status=text('p','','functional-settings-status');
 status.setAttribute('role','status');
 const actions=text('div','','functional-settings-submit');
 actions.append(submit,status);
 form.append(values,actions);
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
function durabilityForm(host,saved){
 const definition=saved?.definition;
 const values=text('div','','functional-settings-values');
 const range=text('div','','formgrid functional-settings-range');
 const [min,max,step]=['min','max','step'].map(key=>input((definition?.range||planner.defaultRange)[key],1,200000));
 range.append(field('حداقل پیمایش (کیلومتر)',min),field('حداکثر پیمایش (کیلومتر)',max),field('گام پیمایش (کیلومتر)',step));
 values.append(range);
 const controls={};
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
   row.insertCell().textContent=route.name;
   row.insertCell().append(share);
   row.insertCell().append(cap);
   controls[key][route.id]={share,cap};
  }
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
  return {range,profiles};
 });
}
const bankRoute=row=>({
 route:row.name||row.origin+' — '+row.destination, type:planner.routes.find(route=>route.id===row.routeId)?.name||'',
 routeId:row.routeId, roadId:row.id, origin:row.origin,destination:row.destination,km:row.km==null?null:planner.precision(row.km)
});
function driveForm(host,saved,catalog){
 const workbook=[...new Map(database.driveDays.map(row=>[row.route,row])).values()];
 const routes=new Map([
  ...workbook.map(row=>['workbook:'+row.route,row]),
  ...catalog.map(row=>['bank:'+row.id,bankRoute(row)])
 ]);
 function routeKey(row){return row.roadId?'bank:'+row.roadId:'workbook:'+row.route}
 const values=text('div','','functional-settings-values');
 const count=input((saved?.definition.days||database.driveDays).length,1,365);
 const days=(saved?.definition.days||database.driveDays).map(row=>({...row}));
 let visibleCount=days.length;
 values.append(field('تعداد روزهای آزمون',count),text('p','برنامه برای پرونده‌های جدید اعمال می‌شود. سؤالات زمان‌بندی‌شده بر اساس شماره روز بانک سؤالات نمایش داده می‌شوند.'));
 const body=table(values,['روز','مسیر','پیمایش برنامه (کیلومتر)']);
 function renderDays(){
  body.replaceChildren();
  for(let i=0;i<visibleCount;i++){
   const current=days[i],row=body.insertRow(),select=document.createElement('select');
   select.required=true;
   select.setAttribute('aria-label','مسیر روز '+number.format(i+1));
   const placeholder=new Option('انتخاب مسیر','');
   placeholder.disabled=true;
   select.add(placeholder);
   for(const [key,route] of routes)select.add(new Option(route.route+' · '+route.type,key));
   if(current&&!routes.has(routeKey(current)))select.add(new Option(current.route+' (ثبت‌شده)','saved'));
   select.value=current?(routes.has(routeKey(current))?routeKey(current):'saved'):'';
   const km=input(current?.km??'',1,200000,'0.001');
   km.setAttribute('aria-label','پیمایش روز '+number.format(i+1));
   select.onchange=()=>{
    const chosen=routes.get(select.value);
    if(!chosen)return;
    const standard=database.driveDays[i];
    const original=standard?.route===chosen.route&&!chosen.roadId;
    days[i]={...chosen,day:i+1,stage:standard?.stage||1,stageDay:standard?.stageDay||i+1,km:original?standard.km:chosen.km};
    km.value=localDigits(days[i].km);
    km.setCustomValidity('');
   };
   km.oninput=()=>{if(days[i])days[i].km=numericValue(km)};
   row.insertCell().textContent=number.format(i+1);
   row.insertCell().append(select);
   row.insertCell().append(km);
  }
 }
 count.oninput=()=>{
  if(!count.validity.valid)return;
  visibleCount=numericValue(count);
  renderDays();
 };
 renderDays();
 formFor(host,'drive',saved,values,()=>{
  const plan=Array.from({length:visibleCount},(_,i)=>days[i]);
  if(plan.some(day=>!day||!Number.isFinite(day.km)))throw Error('مسیر و پیمایش همه روزها را مشخص کنید.');
  return {days:plan};
 });
}
async function logs(host){
 const status=text('p','');
 status.setAttribute('role','status');
 const description=text('p','خروج‌هایی که با دکمه خروج انجام می‌شوند در این جدول ثبت می‌شوند.');
 const actions=text('div','','functional-settings-actions');
 host.append(description,status,actions);
 const body=table(host,['زمان','کاربر','رویداد','بخش','پرونده']);
 const names={login:'ورود',logout:'خروج',visit:'ورود به بخش'};
 const sections={case:'پرونده',home:'صفحه اصلی',active:'ارزیابی‌های فعال',history:'تاریخچه',observer:'نظارت موقعیت',
  weighting:'وزن‌دهی',questions:'بانک سؤالات',routes:'بانک مسیرها',prompts:'بانک پرامپت‌ها',
  settings:'تنظیمات','settings-drive':titles.drive,'settings-durability':titles.durability,logs:titles.logs,users:'مدیریت کاربران',
  specifications:'مشخصات خودرو',types:'انواع ارزیابی',drive:'قابلیت رانندگی',durability:'دوام',
  comprehensive:'ارزیابی جامع',static:'ارزیابی استاتیک',results:'نتایج',calendar:'تقویم',form:'فرم',route:'مسیر',
  scores:'امتیازها',phases:'فازها',days:'روزها',saved:'ذخیره تنظیمات'};
 let cursor=null;
 const more=button('رویدادهای قدیمی‌تر',()=>load(false));
 const refresh=button('به‌روزرسانی',()=>load(true));
 actions.append(refresh,more);
 more.hidden=true;
 async function load(reset){
  more.disabled=refresh.disabled=true;
  status.textContent='در حال دریافت…';
  const {data,error}=await portal.rpc('bamco_functional_activity',{action:'list',before_id:reset?null:cursor});
  if(!host.isConnected)return;
  more.disabled=refresh.disabled=false;
  if(error||!Array.isArray(data)){status.textContent='دریافت لاگ‌ها انجام نشد. دوباره تلاش کنید.';return}
  if(reset){body.replaceChildren();cursor=null}
  for(const item of data){
   const row=body.insertRow();
   const section=item.section.split('/').map(part=>sections[part]||( /^\d+$/.test(part)?number.format(part):part)).join(' / ');
   for(const value of [new Date(item.occurred_at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'}),item.actor_name,names[item.action]||item.action,section,item.assessment_id||'—']){
    row.insertCell().textContent=value;
   }
  }
  cursor=data.at(-1)?.id??cursor;
  more.hidden=data.length<100;
  status.textContent=body.rows.length?'':'هنوز رویدادی ثبت نشده است.';
 }
 await load(true);
}
async function mount(host,screen){
 if(!portal.user?.admin)return;
 if(screen==='logs'){await logs(host);return}
 const kind=screen==='settings-drive'?'drive':'durability';
 const status=text('p','در حال دریافت تنظیمات…');
 status.setAttribute('role','status');
 host.append(status);
 const [{data,error}]=await Promise.all([
  portal.rpc('bamco_functional_settings'),
  kind==='drive'&&window.BAMCO_BANKS?window.BAMCO_BANKS.loadRoutes():null
 ]);
 if(!host.isConnected)return;
 if(error)throw Error('دریافت تنظیمات انجام نشد.');
 status.remove();
 if(kind==='drive')driveForm(host,data?.drive,database.roadCatalog);
 else durabilityForm(host,data?.durability);
}
window.BAMCO_SETTINGS={mount};
})();
