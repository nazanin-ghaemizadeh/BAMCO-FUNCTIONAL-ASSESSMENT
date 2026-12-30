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
 if(kind==='drive'){form.classList.add('drive-policy-form');host.querySelector('.assessment-page-toolbar').insertBefore(status,submit);}
 let revision=saved?.revision||0;
 form.onsubmit=async event=>{
  event.preventDefault();
  try{
   const definition=submitValues();
   status.classList.remove('has-error');
   submit.disabled=true;
   status.textContent='در حال ذخیره…';
   const {data,error}=await portal.rpc('bamco_functional_settings',{operation:'save',kind,definition,expected_revision:revision});
   if(error)throw Error('ذخیره تنظیمات انجام نشد. دوباره تلاش کنید.');
   if(!data)throw Error('تنظیمات در تب یا دستگاه دیگری تغییر کرده است. صفحه را دوباره باز کنید.');
   revision=data.revision;
   status.textContent='ذخیره شد.';
   if(kind==='drive')status.scrollIntoView?.({block:'nearest'});
   portal.activity?.('visit','settings-'+kind+'/saved');
  }catch(error){status.classList.add('has-error');status.textContent=error.message;status.scrollIntoView?.({block:'nearest'});}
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
 const readProfiles=profileFields(values,definition);
 formFor(host,'durability',saved,values,()=>{
  const range={min:numericValue(min),max:numericValue(max),step:numericValue(step)};
  if(range.max<=range.min||range.step>range.max-range.min||(range.max-range.min)%range.step)
   throw Error('حداکثر باید از حداقل بیشتر باشد و فاصله دو حد بر گام پیمایش بخش‌پذیر باشد.');
  const profiles=readProfiles();
  const count=numericValue(phaseCount);
  if(!Number.isInteger(count)||count<1||count>100)throw Error('تعداد فازها باید عدد صحیح بین ۱ تا ۱۰۰ باشد.');
  if(!destination.names.includes(end.value))throw Error('مقصد را از فهرست انتخاب کنید.');
  return {range,profiles,phaseCount:count,origins:origin.names.slice(),destinations:destination.names.slice(),startCity:start.value,endCity:end.value};
 });
}
function profileFields(values,definition,drive=false){
 const controls={},totals={};
 function showTotal(key){
  const sum=Object.values(controls[key]).reduce((total,route)=>total+numericValue(route.share),0);
  const valid=Number.isFinite(sum)&&Math.abs(sum-100)<=0.000001;
  totals[key].closest('section').classList.toggle('has-error',!valid);
  if(drive){
   const output=totals[key].parentElement.querySelector('output');
   output.textContent=Number.isFinite(sum)?number.format(sum)+'٪':'—';
   output.classList.toggle('is-invalid',!valid);
  }
  totals[key].hidden=valid;
  totals[key].textContent=valid?'':Number.isFinite(sum)?'جمع سهم مسیرها باید ۱۰۰٪ باشد. مقدار فعلی '+number.format(sum)+'٪ است.':'سهم همه مسیرها را به‌صورت عدد معتبر وارد کنید.';
  totals[key].classList.toggle('is-invalid',!valid);
 }
 for(const [index,key] of ['no','yes'].entries()){
  const panel=text('section','','functional-settings-profile');
  panel.append(text('h2',key==='yes'?'خودروی دو دیفرانسیل':'خودروی فاقد دو دیفرانسیل'));
  if(drive){
   panel.dataset.profile=key;
   const h=panel.querySelector('h2');
   h.prepend(policyIcon(key==='yes'?'four':'two'));
   h.append(text('output','','drive-share-total'));
  }
  values.append(panel);
  const body=table(panel,['نوع مسیر','سهم مسیر (درصد)','سقف روزانه (کیلومتر)']);
  controls[key]={};
  for(const route of planner.routes){
   const initial=definition?.profiles?.[key]?.[route.id];
   const share=input(initial?.share??route.weights[index],0,100,0.001);
   const cap=input(initial?.cap??route.cap,1,200000);
   share.setAttribute('aria-label','سهم '+route.name);
   cap.setAttribute('aria-label','سقف روزانه '+route.name);
   share.readOnly=key==='no'&&route.id==='offroad';
   if(drive){
    share.id='drive-'+key+'-'+route.id+'-share';cap.id='drive-'+key+'-'+route.id+'-cap';
    if(share.readOnly)share.setAttribute('aria-readonly','true');
   }
   const row=body.insertRow();
   row.insertCell().append(routeBadge(route.id,route.name).badge);
   row.insertCell().append(share);
   row.insertCell().append(cap);
   controls[key][route.id]={share,cap};
   share.addEventListener('input',()=>showTotal(key));
  }
  totals[key]=text('p','','settings-share-total');totals[key].setAttribute('role','status');panel.append(totals[key]);showTotal(key);
 }
 return ()=>{
  const profiles={};
  for(const key of ['no','yes']){
   const routes=Object.entries(controls[key]).map(([id,{share,cap}])=>[id,{share:numericValue(share),cap:numericValue(cap)}]);
   if(routes.some(([id,r])=>!Number.isFinite(r.share)||r.share<0||r.share>100||!Number.isInteger(r.cap)||r.cap<1||r.cap>200000||(key==='no'&&id==='offroad'&&r.share!==0)))throw Error('سهم و سقف روزانه مسیرها را بررسی کنید.');
   if(Math.abs(routes.reduce((sum,[,route])=>sum+route.share,0)-100)>0.000001)
    throw Error('جمع سهم مسیرها برای هر نوع خودرو باید ۱۰۰ درصد باشد.');
   profiles[key]=Object.fromEntries(routes);
  }
  return profiles;
 };
}
function policyIcon(name){
 const wheel='<rect x="4" y="3" width="4" height="6" rx="1"/><rect x="16" y="3" width="4" height="6" rx="1"/><rect x="4" y="15" width="4" height="6" rx="1"/><rect x="16" y="15" width="4" height="6" rx="1"/><path d="M8 6h8M8 18h8"/>';
 const artwork={
  two:wheel+'<path stroke-width="3.5" d="M10 6h4"/>',
  four:wheel+'<path d="M12 6v12"/><path stroke-width="3.5" d="M10 6h4M10 18h4"/>',
  map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6-14v16"/>',
  limits:'<path d="M3 6h7m4 0h7M3 12h12m4 0h2M3 18h2m4 0h12"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="12" r="2"/><circle cx="7" cy="18" r="2"/>',
  questions:'<rect x="4" y="4" width="16" height="18" rx="3"/><rect x="9" y="2" width="6" height="4" rx="1" fill="white"/><path d="m8 11 1 1 2-2m2 1h3m-8 5 1 1 2-2m2 1h3"/>',
  route:'<circle cx="5" cy="17" r="2.5"/><circle cx="19" cy="7" r="2.5"/><path d="M7.5 17H16a2.5 2.5 0 0 0 0-5H8a2.5 2.5 0 0 1 0-5h8.5"/>',
  pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  flag:'<path d="M5 22V4c6-5 8 4 15-1v11c-7 5-9-4-15 1"/>'
 };
 const icon=text('span','','dp-icon');
 icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+artwork[name]+'</svg>';
 return icon;
}
function driveForm(host,data){
 const saved=data.drive,policy=planner.driveSettings(data);
 const values=text('div','','functional-settings-values drive-policy');
 const controls={};
 function section(icon,title){
  const card=text('section','','dp-section dp-'+icon);
  const h=text('h2',title,'dp-heading');h.prepend(policyIcon(icon));card.append(h);values.append(card);
  return card;
 }
 const distance=section('route','پیمایش و شهرهای مجاز');
 const rangeBox=text('div','','dp-distance-range');
 const [min,max,step]=['min','max','step'].map(key=>{
  const control=input(policy.range[key],1,200000);control.id='drive-'+key;return control;
 });
 rangeBox.append(field('حداقل پیمایش (کیلومتر)',min),field('حداکثر پیمایش (کیلومتر)',max),field('گام پیمایش (کیلومتر)',step));
 const cities=text('div','','dp-city-options');
 distance.append(rangeBox,cities);
 function cityGroup(key,title,icon,names){
  const group=text('fieldset','','dp-city-group');
  group.id=key;
  const legend=text('legend',title);legend.prepend(policyIcon(icon));group.append(legend);
  const items=planner.driveCityNames.map(city=>{
   const label=text('label','','dp-city-pill'),check=document.createElement('input');
   check.type='checkbox';check.name=key;check.value=city;check.checked=names.includes(city);
   label.append(check,text('span',city));group.append(label);return check;
  });
  const selected=()=>items.filter(el=>el.checked).map(el=>el.value);
  for(const item of items)item.onchange=()=>group.classList.toggle('has-error',!selected().length);
  cities.append(group);return selected;
 }
 const origins=cityGroup('driveStartCity','شهرهای مجاز شروع','pin',policy.origins);
 const destinations=cityGroup('driveEndCity','شهرهای مجاز پایان','flag',policy.destinations);
 const roads=section('map','سهم مسیرها و سقف پیمایش روزانه');
 const profiles=text('div','','dp-profiles');roads.append(profiles);
 const readProfiles=profileFields(profiles,policy,true);
 const limits=section('limits','محدودیت‌های برنامه‌ریزی مسیر');
 const numbers=text('div','','dp-metrics');limits.append(numbers);
 const specs=[
  ['maxOverrun','حداکثر اضافه‌پیمایش','درصد',0,100,0.001],
  ['maxPasses','حداکثر عبور از هر مسیر','بار در کل آزمون',1,365,1],
  ['maxTypes','حداکثر نوع جاده در روز','نوع جاده',1,5,1],
  ['minUrban','حداقل پیمایش روز شهری','کیلومتر',0,200000,1]
 ];
 for(const [key,label,unit,min,max,step] of specs){
  const control=input(policy.limits[key],min,max,step);control.id='drive-'+key;controls[key]=control;
  const outer=text('label',label,'dp-number'),line=text('span','','dp-measure');
  line.append(control,text('span',unit));outer.append(line);numbers.append(outer);
 }
 function toggle(group,key,label,initial){
  const row=text('label','','dp-switch'),control=document.createElement('input');
  control.type='checkbox';control.setAttribute('role','switch');control.id='drive-'+key;control.checked=initial;controls[key]=control;
  row.append(text('span',label),control);group.append(row);
 }
 const switches=text('div','','dp-switches');limits.append(switches);
 for(const [key,label] of [
  ['mix','ترکیب چند مسیر در یک روز'],['continuous','پیوستگی مسیرها بین روزها'],
  ['reverse','استفاده از مسیر برگشت در جاده دوطرفه'],['combined','رعایت ظرفیت ترکیبی روزانه'],
  ['splitUrban','تقسیم مسیر شهری'],['splitOther','تقسیم مسیرهای غیرشهری'],
  ['allowShortfall','اجازه پیمایش کمتر از سهم هر نوع جاده']
 ])toggle(switches,key,label,policy.limits[key]);

 const syncMix=()=>{controls.maxTypes.disabled=!controls.mix.checked};
 controls.mix.onchange=syncMix;syncMix();
 const questions=section('questions','تخصیص سوالات');
 const choices=text('div','','dp-choices');questions.append(choices);
 function choice(key,label,options){
  const select=document.createElement('select');select.id='drive-'+key;
  for(const [value,name] of options)select.add(new Option(name,value));
  select.value=policy.allocation[key];controls[key]=select;choices.append(field(label,select));
 }
 choice('roadFrequency','تکرار سوالات هر نوع جاده',[['daily','یک بار در هر روز مرتبط'],['once','یک بار برای هر نوع جاده در کل آزمون']]);
 choice('multiRoad','سوال مشترک بین چند نوع جاده در یک روز',[['separate','پاسخ جدا برای هر نوع جاده'],['shared','یک پاسخ مشترک در روز']]);
 questions.append(text('p','تکرار یک نوع جاده در همان روز، سوالاتش را تکرار نمی‌کند. مثلا دو مسیر کوهستانی در یک روز فقط یک مجموعه سوال کوهستانی دارند.','dp-note'));
 const options=text('div','','dp-switches');questions.append(options);
 toggle(options,'groupByRoad','نمایش جداگانه سوالات هر نوع جاده',policy.allocation.groupByRoad);
 toggle(options,'balanceStatic','توزیع متعادل سوالات ایستا و کارگاهی',policy.allocation.balanceStatic);
 questions.append(text('p','سوالات ایستا و کارگاهی فقط یک بار در کل آزمون تخصیص می‌یابند. نمره هر سوال تکراری میانگین پاسخ‌های آن است.','dp-note'));
 formFor(host,'drive',saved,values,()=>{
  const profiles=readProfiles();
  const range={min:numericValue(min),max:numericValue(max),step:numericValue(step)};
  if(!planner.validDriveRange(range))throw Error('حداکثر باید از حداقل بیشتر باشد و فاصله دو حد بر گام پیمایش بخش‌پذیر باشد.');
  const starts=origins(),ends=destinations();
  if(!starts.length||!ends.length)throw Error('برای شروع و پایان، هر کدام دست‌کم یک شهر انتخاب کنید.');
  const limits={},allocation={};
  for(const [key,, ,min,max,step] of specs){
   const value=numericValue(controls[key]);
   if(!Number.isFinite(value)||value<min||value>max||step===1&&!Number.isInteger(value))throw Error('محدودیت‌های پیمایش را بررسی کنید.');
   limits[key]=value;
  }
  for(const key of Object.keys(policy.limits))if(controls[key]?.type==='checkbox')limits[key]=controls[key].checked;
  if(limits.minUrban>Math.min(...Object.values(profiles).filter(p=>p.urban.share>0).map(p=>p.urban.cap)))throw Error('حداقل پیمایش شهری از سقف روزانه بیشتر است.');
  for(const key of ['roadFrequency','multiRoad'])allocation[key]=controls[key].value;
  for(const key of ['groupByRoad','balanceStatic'])allocation[key]=controls[key].checked;
  // Never repurpose the old global schedule. Older cases still read it.
  return {version:2,profiles,range,origins:starts,destinations:ends,startCity:starts[0],endCity:ends[0],limits,allocation,days:saved?.definition?.days||window.BAMCO_DATA.driveDays};
 });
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
 const {data,error}=await (settingsRequest||portal.rpc('bamco_functional_settings'));
 if(!host.isConnected)return;
 if(error)throw Error('دریافت تنظیمات انجام نشد.');
 status.remove();
 if(kind==='drive')driveForm(host,data||{});
 else durabilityForm(host,data?.durability);
}
window.BAMCO_SETTINGS={mount};
})();
