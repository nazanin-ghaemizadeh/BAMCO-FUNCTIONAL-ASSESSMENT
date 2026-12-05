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
 const controls={},totals={};
 function showTotal(key){
  const sum=Object.values(controls[key]).reduce((total,route)=>total+numericValue(route.share),0);
  totals[key].textContent=Number.isFinite(sum)?'جمع سهم مسیرها '+number.format(sum)+'٪'+(Math.abs(sum-100)>0.000001?' · جمع باید دقیقاً ۱۰۰٪ باشد.':''):'سهم همه مسیرها را به‌صورت عدد معتبر وارد کنید.';
  totals[key].classList.toggle('is-invalid',!Number.isFinite(sum)||Math.abs(sum-100)>0.000001);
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
   row.insertCell().textContent=route.name;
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
  return {range,profiles};
 });
}
const bankRoute=row=>({
 route:row.name||row.origin+' — '+row.destination, type:planner.routes.find(route=>route.id===row.routeId)?.name||'',
 routeId:row.routeId, roadId:row.id, origin:row.origin,destination:row.destination,km:row.km==null?null:planner.precision(row.km)
});
function driveForm(host,saved,catalog){
 const database=window.BAMCO_DATA;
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
function activityName(item){
 const sections={case:'پرونده',home:'صفحه اصلی',active:'ارزیابی‌های فعال',history:'تاریخچه',observer:'نظارت موقعیت',
  weighting:'وزن‌دهی',questions:'بانک سؤالات',routes:'بانک مسیرها',prompts:'بانک پرامپت‌ها',
  settings:'تنظیمات','settings-drive':titles.drive,'settings-durability':titles.durability,logs:titles.logs,users:'مدیریت کاربران',
  specifications:'مشخصات خودرو',types:'انواع ارزیابی',drive:'قابلیت رانندگی',durability:'دوام',
  comprehensive:'ارزیابی جامع',static:'بررسی استاتیک',results:'نتایج',calendar:'تقویم',form:'فرم',route:'مسیر',
  scores:'امتیازها',phases:'فازها',days:'روزها',saved:'ذخیره تنظیمات'};
 return item.section.split('/').filter(Boolean).map(part=>sections[part]||(/^\d+$/.test(part)?number.format(part):part)).join(' / ');
}
const localTime=value=>new Date(value).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'});
const activityAction={login:'ورود',logout:'خروج',visit:'بازدید'};
async function sessions(args){
 const {data,error}=await portal.rpc('bamco_functional_sessions',args);
 if(error||!data)throw Error('دریافت لاگ‌ها انجام نشد.');
 return data;
}
async function showSession(host,row){
 const dialog=text('dialog','','portal-dialog activity-dialog');
 const title=text('h2','مسیر بازدیدهای '+row.actor_name);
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
   const heading=text('strong',activityAction[event.action]||event.action);
   const time=text('time',localTime(event.occurred_at));time.dateTime=event.occurred_at;
   description.append(heading,time);
   const location=activityName(event);
   if(location)description.append(text('p',location));
   if(event.assessment_id)description.append(text('small','شناسه پرونده '+event.assessment_id));
   item.append(dot,description);list.append(item);
  }
  if(events.length&&!events.some(event=>event.action==='logout'))content.replaceChildren(list,text('p','خروج ثبت نشده است.'));
  else content.replaceChildren(list);
 }catch(error){status.textContent=error.message}
}
let excelLoader;
function excelLibrary(){
 if(window.ExcelJS)return Promise.resolve(window.ExcelJS);
 return excelLoader??=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
  script.onload=()=>window.ExcelJS?resolve(window.ExcelJS):reject(Error('آماده‌سازی اکسل انجام نشد.'));
  script.onerror=()=>reject(Error('آماده‌سازی اکسل انجام نشد.'));
  document.head.append(script);
 }).catch(error=>{excelLoader=null;throw error});
}
async function exportSessions(filters){
 const ExcelJS=await excelLibrary();
 const book=new ExcelJS.Workbook();
 const signIns=book.addWorksheet('ورودها',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 const visits=book.addWorksheet('توالی بازدیدها',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 for(const [sheet,headers,widths] of [[signIns,['شناسه ورود','کاربر','زمان ورود'],[16,30,30]],
  [visits,['شناسه ورود','کاربر','ترتیب','زمان','رویداد','بخش','پرونده'],[16,28,12,30,17,54,38]]]){
  sheet.addRow(headers).font={bold:true,color:{argb:'FFFFFFFF'}};
  sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF216650'}};
  widths.forEach((width,index)=>{sheet.getColumn(index+1).width=width});
 }
 for(let page=1;;page++){
  const result=await sessions({...filters,page_number:page});
  const trails=await Promise.all(result.rows.map(row=>sessions({session_login:row.id})));
  for(const [index,row] of result.rows.entries()){
   signIns.addRow([row.id,row.actor_name,localTime(row.occurred_at)]);
   for(const [position,event] of trails[index].entries())visits.addRow([row.id,row.actor_name,position+1,localTime(event.occurred_at),activityAction[event.action],activityName(event),event.assessment_id]);
  }
  if(page*15>=result.total||!result.rows.length)break;
 }
 for(const sheet of [signIns,visits])sheet.autoFilter={from:'A1',to:{row:1,column:sheet.columnCount}};
 const url=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 const link=text('a','');link.href=url;link.download='BAMCO-session-log.xlsx';document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),10000);
}
async function logs(host){
 const panel=text('section','','functional-settings-form');
 const filters=text('form','','activity-filters');
 const [user,from,to]=['search','date','date'].map(type=>{const input=document.createElement('input');input.type=type;return input});
 user.maxLength=120;
 const submit=text('button','اعمال فیلتر','portal-primary');submit.type='submit';
 const status=text('p','','functional-settings-status');status.setAttribute('role','status');
 const pagination=text('nav','','functional-settings-actions activity-pagination');pagination.setAttribute('aria-label','صفحات لاگ');
 const exportButton=button('دانلود اکسل',async()=>{
  exportButton.disabled=true;
  try{await exportSessions(applied)}catch(error){status.textContent=error.message}
  finally{exportButton.disabled=false}
 });
 filters.append(field('نام کاربر',user),field('از تاریخ',from),field('تا تاریخ',to),submit,
  button('پاک کردن فیلتر',()=>{filters.reset();applied={};load(1)}),exportButton);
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
  exportButton.disabled=true;
  body.replaceChildren();pagination.replaceChildren();
  try{
   const data=await sessions({...applied,page_number:page});
   if(!host.isConnected||request!==generation)return;
   for(const row of data.rows){
    const tr=body.insertRow();
    tr.insertCell().textContent=row.actor_name;
    tr.insertCell().textContent=localTime(row.occurred_at);
    tr.insertCell().append(button('نمایش بازدیدها',()=>showSession(host,row)));
   }
   status.textContent=data.total?number.format(data.total)+' ورود':'ورودی مطابق فیلتر پیدا نشد.';
   exportButton.disabled=!data.total;
   const totalPages=Math.ceil(data.total/15);
   if(totalPages>1){
    const previous=button('قبلی',()=>load(page-1));previous.disabled=page<=1;
    const next=button('بعدی',()=>load(page+1));next.disabled=page>=totalPages;
    pagination.append(previous,text('span','صفحه '+number.format(page)+' از '+number.format(totalPages)),next);
   }
  }catch(error){if(request===generation)status.textContent=error.message}
 }
 await load(1);
}
async function mount(host,screen){
 if(!portal.user?.admin&&!portal.can(screen))return;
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
 if(kind==='drive')driveForm(host,data?.drive,window.BAMCO_DATA.roadCatalog);
 else durabilityForm(host,data?.durability);
}
window.BAMCO_SETTINGS={mount};
})();
