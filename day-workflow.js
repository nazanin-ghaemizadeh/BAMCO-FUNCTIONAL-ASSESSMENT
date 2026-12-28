(()=>{'use strict';

const $=id=>document.getElementById(id);
const app=window.BAMCO_ASSESSMENT;
const bank=window.BAMCO_DATA||{tests:[]};
const scoreWords=['','غیرقابل قبول','بحرانی','بسیار ضعیف','ضعیف','حداقل پذیرش','مرزی','قابل قبول','رضایت‌بخش','بسیار عالی','ممتاز'];
const scoreColors=[null,['#f9e6ea','#e7b0ba','#ac2441'],['#fae1e5','#eba2b0','#be304a'],['#fae8e1','#f5b49d','#c84c33'],['#fff0df','#f5c09a','#cf752a'],['#fff4df','#f5ce8f','#cb8a1d'],['#fff7dd','#e9d075','#b79817'],['#eff6df','#bdd889','#619825'],['#e4f4e8','#9fd5ad','#22834e'],['#def1eb','#93ceb6','#167d55'],['#dcefe8','#85c1aa','#0e7451']];
let lastStamp='';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const numberFormats={fa:new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}),en:new Intl.NumberFormat('en-US',{maximumFractionDigits:2})};
const faDigits='۰۱۲۳۴۵۶۷۸۹';
const toLatinDigits=value=>String(value??'').replace(/[۰-۹٠-٩]/g,digit=>String(digit.charCodeAt(0)%16));
const toFaDigits=value=>window.BAMCO_I18N?.formatDigits(value)??toLatinDigits(value).replace(/\d/g,digit=>faDigits[Number(digit)]);
const displayDigits=value=>window.BAMCO_I18N?.displayDigits(value)??toFaDigits(value);
const latinNumber=value=>window.BAMCO_I18N?.formatDigits(value,'en')??toLatinDigits(value).replace(/٫/g,'.').replace(/٬/g,',');
const number=value=>numberFormats[window.BAMCO_I18N?.language==='fa'||!window.BAMCO_I18N?'fa':'en'].format(Number(latinNumber(value||0).replace(/,/g,'')));
const formatMileage=value=>window.BAMCO_I18N?.formatDigits(value,undefined,'mileage')??toFaDigits(value).replace(/\./g,'٫');
const formatLiters=value=>window.BAMCO_I18N?.formatDigits(value,undefined,'decimal')??formatMileage(value).replace(/[٬,]/g,'٫');
const persianTime=value=>toFaDigits(String(value??'').trim().replace(/[٫.]/g,':'));
const dailyText=(fa,en,zh)=>({fa,en,zh}[window.BAMCO_I18N?.language||'fa']);
// Exports are built from the saved source, not a possibly still-translating
// preview. Resolve complete free-text fields before falling back to the same
// translation service used by the form. Never rewrite a person's name in Latin.
app.dayExportText = async (value,language,kind='note') => {
  if(language==='fa'||typeof value!=='string'||!value.trim())return value;
  const service=window.BAMCO_COMMENTS;
  const reviewed=service?.reviewed?.(value,language);
  if(reviewed!=null)return reviewed;
  if(kind==='name'&&!/[\p{Script=Arabic}\p{Script=Han}]/u.test(value))return value;
  const local=window.BAMCO_I18N?.text(value,language)??value;
  const unresolved=language==='zh'?/\p{Script=Arabic}/u:/[\p{Script=Arabic}\p{Script=Han}]/u;
  const exact=Object.hasOwn(window.BAMCO_TRANSLATIONS?.[language]||{},value.trim()) ||
    window.BAMCO_QUESTION_BANK?.translation?.(value.trim(),language);
  if((exact||kind==='route')&&!unresolved.test(local))return local;
  if(!service?.translate)return local;
  return service.translate(value,language);
};
const jalaliFormat=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
const jalaliStarts=new Map();
function jalaliParts(date){
  return Object.fromEntries(jalaliFormat.formatToParts(date).filter(p=>['year','month','day'].includes(p.type)).map(p=>[p.type,Number(p.value)]));
}
function jalaliToday(){
  return Object.fromEntries(new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tehran'}).formatToParts(new Date()).filter(p=>['year','month','day'].includes(p.type)).map(p=>[p.type,Number(p.value)]));
}
function jalaliStart(year){
  if(!Number.isInteger(year)||year<1||year>10000)return null;
  if(!jalaliStarts.has(year)){
    let found=null;
    for(let i=0;i<60;i++){
      const time=Date.UTC(year+621,1,20+i),p=jalaliParts(time);
      if(p.year===year&&p.month===1&&p.day===1){found=time;break}
    }
    jalaliStarts.set(year,found);
  }
  return jalaliStarts.get(year);
}
function jalaliDays(year,month){
  if(month<1||month>12||!Number.isInteger(month)||jalaliStart(year)===null)return 0;
  if(month<=6)return 31;
  if(month<12)return 30;
  const next=jalaliStart(year+1);
  return next===null?0:Math.round((next-jalaliStart(year))/86400000)-336;
}
function parseJalali(value){
  const match=toLatinDigits(value).trim().match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if(!match)return null;
  const [,y,m,d]=match.map(Number);
  return y>=1&&m>=1&&m<=12&&d>=1&&d<=jalaliDays(y,m)?{year:y,month:m,day:d}:null;
}
function openDatePicker(field){
  if(app.isReadOnly()||field.disabled)return;
  $('bamco-date-picker')?.remove();
  const today=jalaliToday,selected=parseJalali(field.value);
  let shown=selected||today();
  const dialog=document.createElement('dialog');dialog.id='bamco-date-picker';dialog.dir='rtl';
  dialog.setAttribute('aria-label',dailyText('انتخاب تاریخ شمسی','Select a Jalali date','选择伊朗历日期'));
  const close=()=>{dialog.close();dialog.remove();field.focus()};
  const choose=parts=>{
    const value=String(parts.year).padStart(4,'0')+'/'+String(parts.month).padStart(2,'0')+'/'+String(parts.day).padStart(2,'0');
    if(!parseJalali(value))return;
    field.value=toFaDigits(value);field.setCustomValidity('');
    field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));close();
  };
  const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  const monthNames=['Farvardin','Ordibehesht','Khordad','Tir','Mordad','Shahrivar','Mehr','Aban','Azar','Dey','Bahman','Esfand'];
  const draw=()=>{
    const first=jalaliStart(shown.year)+((shown.month<=6?(shown.month-1)*31:186+(shown.month-7)*30)*86400000);
    const lead=(new Date(first).getUTCDay()+1)%7,days=jalaliDays(shown.year,shown.month);
    const year=toFaDigits(String(shown.year));
    const title=dailyText(months[shown.month-1]+' '+year,monthNames[shown.month-1]+' '+year,'伊朗历'+year+'年第'+shown.month+'月');
    const weekdays=dailyText(['ش','ی','د','س','چ','پ','ج'],['Sa','Su','Mo','Tu','We','Th','Fr'],['六','日','一','二','三','四','五']);
    dialog.innerHTML='<div class="daily-calendar-head"><button type="button" data-calendar-prev aria-label="'+dailyText('ماه قبل','Previous month','上个月')+'">›</button><strong aria-live="polite">'+title+'</strong><button type="button" data-calendar-next aria-label="'+dailyText('ماه بعد','Next month','下个月')+'">‹</button></div><div class="daily-calendar-grid">'+weekdays.map(x=>'<span>'+x+'</span>').join('')+'<span></span>'.repeat(lead)+Array.from({length:days},(_,i)=>'<button type="button" data-calendar-day="'+(i+1)+'" aria-pressed="'+Boolean(selected&&selected.year===shown.year&&selected.month===shown.month&&selected.day===i+1)+'">'+number(i+1)+'</button>').join('')+'</div><div class="daily-calendar-foot"><button type="button" data-calendar-today>'+dailyText('امروز','Today','今天')+'</button><button type="button" data-calendar-close>'+dailyText('بستن','Close','关闭')+'</button></div>';
    const move=delta=>{const month=shown.month+delta,year=shown.year+(month<1?-1:month>12?1:0);if(year<1||year>9999)return;shown={year,month:month<1?12:month>12?1:month};draw()};
    dialog.querySelector('[data-calendar-prev]').onclick=()=>move(-1);
    dialog.querySelector('[data-calendar-next]').onclick=()=>move(1);
    dialog.querySelectorAll('[data-calendar-day]').forEach(button=>button.onclick=()=>choose({...shown,day:Number(button.dataset.calendarDay)}));
    dialog.querySelector('[data-calendar-today]').onclick=()=>choose(today());
    dialog.querySelector('[data-calendar-close]').onclick=close;
  };
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
  draw();document.body.append(dialog);dialog.showModal();
}
function wireDatePicker(form){
  const field=form.elements.date;field.setAttribute('aria-haspopup','dialog');
  const button=document.createElement('button');button.type='button';button.className='daily-calendar-open';
  button.textContent=dailyText('انتخاب از تقویم','Choose from calendar','从日历选择');
  button.onclick=()=>openDatePicker(field);field.after(button);
  field.addEventListener('click',()=>openDatePicker(field));
  field.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();openDatePicker(field)}});
}

// Keep the source text separate from the localized input. Only the edited
// range changes, so a displayed A۵ keeps its original spelling in the file.
const proseFields='input:is([name=origin],[name=destination],[name=driver],[name^=passenger],[name=fuelStation]),textarea';
const proseSources=new WeakMap();
function sourceText(field){
  const saved=proseSources.get(field),value=field.value;
  if(!saved)return value;
  const {source,display}=saved;
  if(value===display)return source;
  let start=0,end=0;
  while(start<value.length&&value[start]===display[start])start++;
  while(end<Math.min(value.length,display.length)-start&&value.at(-1-end)===display.at(-1-end))end++;
  return source.slice(0,start)+value.slice(start,value.length-end)+source.slice(source.length-end);
}
function setDisplay(field,display){
  if(display===field.value)return;
  const {selectionStart,selectionEnd,selectionDirection}=field;
  field.value=display;
  if(selectionStart!==null)field.setSelectionRange(selectionStart,selectionEnd,selectionDirection);
}
function displayText(field){
  const source=sourceText(field),display=displayDigits(source);
  proseSources.set(field,{source,display});
  setDisplay(field,display);
}
function fieldText(field){
  const source=sourceText(field);
  return source===field.defaultValue?source:source.trim();
}
// Keep the stored HH:mm contract; use explicit controls on mobile instead of a numeric keyboard.
function openTimePicker(field){
  if(app.isReadOnly()||field.disabled)return;
  const old=document.getElementById('bamco-time-picker');if(old)old.remove();
  const match=toLatinDigits(field.value).match(/^(\d{1,2}):([0-5]\d)$/);
  const hours=match?Number(match[1]):null;
  const dialog=document.createElement('dialog');dialog.id='bamco-time-picker';dialog.dir='rtl';
  dialog.style.cssText='border:0;border-radius:18px;padding:24px;width:min(360px,90vw);box-sizing:border-box;color:#153a60;box-shadow:0 16px 70px #153a6055';
  const options=(count,start)=>Array.from({length:count},(_,i)=>{const n=i+start;return '<option value="'+n+'">'+toFaDigits(String(n).padStart(2,'0'))+'</option>'}).join('');
  dialog.innerHTML='<form method="dialog"><h3 id="bamco-time-title" style="margin-top:0">انتخاب ساعت</h3><div style="display:flex;gap:12px;flex-wrap:wrap"><label style="flex:1">ساعت<select name="hour" required style="width:100%;min-height:44px"><option value="">—</option>'+options(12,1)+'</select></label><label style="flex:1">دقیقه<select name="minute" required style="width:100%;min-height:44px"><option value="">—</option>'+options(60,0)+'</select></label><label style="width:100%">بازه زمانی<select name="period" required style="width:100%;min-height:44px"><option value="am">قبل‌ازظهر</option><option value="pm">بعدازظهر</option></select></label></div><div style="display:flex;gap:12px;margin-top:20px"><button class="primary" type="submit">تأیید ساعت</button><button class="secondary" type="button" data-time-cancel>انصراف</button></div></form>';
  dialog.setAttribute('aria-labelledby','bamco-time-title');
  const picker=dialog.querySelector('form');
  picker.elements.hour.value=hours===null?'':String(hours%12||12);
  picker.elements.minute.value=match?String(Number(match[2])):'';
  picker.elements.period.value=hours!==null&&hours>=12?'pm':'am';
  const close=()=>{dialog.close();dialog.remove();field.focus()};
  picker.addEventListener('submit',event=>{
    event.preventDefault();if(!picker.reportValidity())return;
    const hour=Number(picker.elements.hour.value)%12+(picker.elements.period.value==='pm'?12:0);
    field.value=toFaDigits(String(hour).padStart(2,'0')+':'+String(picker.elements.minute.value).padStart(2,'0'));
    field.setCustomValidity('');field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));close();
  });
  dialog.querySelector('[data-time-cancel]').addEventListener('click',close);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
  document.body.append(dialog);dialog.showModal();
  window.BAMCO_DROPDOWNS?.(dialog);
}
function wireTimePickers(form){
  for(const name of ['startTime','endTime','breakdownTime']){
    const field=form.elements[name];field.readOnly=true;field.removeAttribute('inputmode');
    field.placeholder='انتخاب ساعت';field.setAttribute('aria-haspopup','dialog');
    field.style.cursor='pointer';
    field.addEventListener('click',()=>openTimePicker(field));
    field.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();openTimePicker(field)}});
  }
}
function persianDate(value){
  const raw=String(value??'').trim();
  if(!raw)return '';
  if(/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(toLatinDigits(raw)))return toFaDigits(toLatinDigits(raw));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw;
  const date=new Date(raw+'T12:00:00');
  const parts=Object.fromEntries(new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tehran'}).formatToParts(date).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
  return parts.year+'/'+parts.month+'/'+parts.day;
}
function validPersianDate(value){
  return Boolean(parseJalali(value));
}
function validTime(value){return /^([01]?\d|2[0-3]):[0-5]\d$/.test(toLatinDigits(value))}
function applyScriptFont(field){
  if(!field?.matches?.('input:not([type="file"]),textarea'))return;
  const value=field.value||'';
  field.classList.toggle('bamco-font-fa',/[\u0600-\u06ff]/.test(value));
  field.classList.toggle('bamco-font-en',!/[\u0600-\u06ff]/.test(value)&&/[A-Za-z]/.test(value));
}
function wireScriptFonts(root){root.querySelectorAll('input:not([type="file"]),textarea').forEach(applyScriptFont)}

function context(){
 const c=app.dayContext?.();
 return c&&['form','scores'].includes(c.section)?c:null;
}

function hasFill(values){
  return window.BAMCO_REPORT?.dailyFuel?.(values).hasFill ??
    Boolean(values.refueled||values.fuelType||values.fuelStation||values.fuelLiters>0||values.fuelOdometer!=='');
}
function binaryFuel(tab){
  return window.BAMCO_REPORT?.binaryFuelStatus?.(tab,app.mission('readingPolicy:general'));
}
const fuelAnswer=filled=>filled?dailyText('بله','Yes','是'):dailyText('خیر','No','否');
function showFuelAnswer(form,filled){
  const badge=form.querySelector('[data-fuel-answer]');
  if(!badge)return;
  badge.dataset.fuelAnswer=filled?'yes':'no';
  badge.textContent=fuelAnswer(filled);
}
function normalize(meta={}){
  let passengers=[];
  if(Array.isArray(meta.passengers))passengers=meta.passengers;
  else if(meta.passengers)passengers=String(meta.passengers).split(/[،,]/);
  passengers=passengers.map(value=>String(value).trim()).filter(Boolean).slice(0,4);
  const fuel={fuelType:meta.fuelType??meta.fuel??'',fuelStation:meta.fuelStation??meta.station??'',
    fuelLiters:meta.fuelLiters??meta.liters??'',fuelOdometer:meta.fuelOdometer??''};
  const distance=window.BAMCO_REPORT?.dailyDistance?window.BAMCO_REPORT.dailyDistance(meta):meta.distanceKm;
  return {
    ...meta,
    date:persianDate(meta.date),
    startTime:persianTime(meta.startTime),
    endTime:persianTime(meta.endTime),
    startKm:meta.startKm??'',
    endKm:meta.endKm??'',
    distanceKm:distance??'',
    driver:meta.driver||'',
    passengers,
    temperature:meta.temperature??'',
    weather:meta.weather||'',
    ...fuel,refueled:hasFill({...fuel,refueled:meta.refueled}),
    breakdown:Boolean(meta.breakdown||meta.breakdownCause||meta.correctiveAction||meta.breakdownTime),
    breakdownCause:meta.breakdownCause||'',
    correctiveAction:meta.correctiveAction||'',
    breakdownTime:persianTime(meta.breakdownTime),
    otherNotes:meta.otherNotes||''
  };
}

function passengerField(index,value=''){
  const labels=['اول','دوم','سوم','چهارم'];
  return '<label class="bamco-passenger-field">نام و نام خانوادگی سرنشین '+labels[index]+'<input name="passenger'+(index+1)+'" autocomplete="name" value="'+esc(value)+'" placeholder="نام سرنشین"></label>';
}

function temperatureOptions(value){
 const values=Array.from({length:111},(_,i)=>i-50);
 const selected=value===''?NaN:Number(latinNumber(value));
 if(Number.isFinite(selected)&&!values.includes(selected))values.push(selected);
 return values.sort((a,b)=>a-b).map(n=>'<option value="'+n+'" '+(selected===n?'selected':'')+'>'+number(n)+' درجه سانتی‌گراد</option>').join('');
}

function checklistMarkup(check = {}) {
  const groups = window.BAMCO_PRE_DRIVE.map(group => {
    const items = group.items.map(({key,title}) =>
      '<label class="pre-drive-item"><input type="checkbox" data-inspection="'+key+'" '+(check.reviewed?.[key]===true?'checked':'')+'>'+
      '<svg class="pre-drive-mark" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><path class="mark-badge" d="M16 2.5c2.5 0 3.7 1.5 5.6 1.9 3 .6 4.7 1.1 5.4 4.2.6 2.5 3 4.2 2.5 7.4.5 3.2-1.9 4.9-2.5 7.4-.7 3.1-2.4 3.6-5.4 4.2-1.9.4-3.1 1.9-5.6 1.9s-3.7-1.5-5.6-1.9c-3-.6-4.7-1.1-5.4-4.2-.6-2.5-3-4.2-2.5-7.4C2 12.8 4.4 11.1 5 8.6c.7-3.1 2.4-3.6 5.4-4.2 1.9-.4 3.1-1.9 5.6-1.9Z"/><path class="mark-highlight" d="M7.8 11.2c.5-1.6 1.5-2.7 3.2-3"/><path class="mark-cross" d="m12.5 12.5 7 7m0-7-7 7"/><path class="mark-check" d="m9.8 16.2 4.1 4.2 8.4-9"/><g class="mark-blush"><ellipse cx="8.8" cy="20" rx="1.7" ry="1.1"/><ellipse cx="23.2" cy="20" rx="1.7" ry="1.1"/></g></svg><span>'+esc(title)+'</span></label>').join('');
    const headingId='pre-drive-'+group.id;
    return '<section class="pre-drive-group" aria-labelledby="'+headingId+'">'+
      '<div class="pre-drive-category"><svg aria-hidden="true" focusable="false" viewBox="0 0 48 48"><use href="./checklist-icons.svg#'+group.id+'"></use></svg>'+
      '<h4 id="'+headingId+'">'+esc(group.title)+'</h4></div>'+
      '<div class="pre-drive-items">'+items+'</div><details class="pre-drive-comment">'+
      '<summary id="'+headingId+'-comment">توضیحات</summary>'+
      '<textarea rows="2" aria-labelledby="'+headingId+'-comment '+headingId+'" data-inspection-comment="'+group.id+'">'+esc(check.comments?.[group.id])+'</textarea></details></section>';
  }).join('');
  return '<section class="bamco-day-block pre-drive" aria-labelledby="preDriveTitle"><div class="section-heading"><h2 id="preDriveTitle">چک‌لیست پیش از پیمایش</h2></div>'+
    '<div class="pre-drive-grid">'+groups+'</div></section>';
}

function readFuel(form) {
  const fields=form.elements;
  const fuel={fuelType:fieldText(fields.fuelType),fuelStation:fieldText(fields.fuelStation),
    fuelLiters:readReading(fields.fuelLiters),fuelOdometer:readReading(fields.fuelOdometer)};
  return {...fuel,refueled:form.dataset.fuelFlagOnly==='true'||hasFill(fuel)};
}

function formData(form) {
  const fields = form.elements;
  const text = name => fieldText(fields[name]);
  const breakdown = fields.breakdown.checked;
  const fuel=readFuel(form);
  const reviewed = {}, comments = {};
  for (const item of form.querySelectorAll('[data-inspection]:checked')) reviewed[item.dataset.inspection] = true;
  for (const field of form.querySelectorAll('[data-inspection-comment]')) {
    if (field.value.trim()) comments[field.dataset.inspectionComment] = fieldText(field);
  }
  const mileage = updateDistance(form);
  const fieldsByRoute=[...form.querySelectorAll('[data-leg-key]')];
  const legMileage=fieldsByRoute.map(field=>({key:field.dataset.legKey,km:readReading(field)}));
  if(fieldsByRoute.length&&legMileage.some(l=>l.km!=='')){
    if(legMileage.some(l=>l.km==='')||mileage.distanceKm!==''&&Math.abs(legMileage.reduce((s,l)=>s+l.km,0)-mileage.distanceKm)>.01)
      fieldsByRoute[0].setCustomValidity('جمع پیمایش مسیرها باید با پیمایش روز برابر باشد.');
  }else legMileage.length=0;
  return {
    date:toFaDigits(text('date')), startTime:persianTime(text('startTime')), endTime:persianTime(text('endTime')),
    ...mileage,...(fieldsByRoute.length?{legMileage}:{}),
    driver:text('driver'), passengers:[...form.querySelectorAll('[name^="passenger"]')].map(fieldText).filter(Boolean),
    temperature:fields.temperature.value===''?'':Number(fields.temperature.value), weather:text('weather'),
    ...fuel,
    breakdown, breakdownCause:breakdown?text('breakdownCause'):'', correctiveAction:breakdown?text('correctiveAction'):'',
    breakdownTime:breakdown?persianTime(text('breakdownTime')):'', otherNotes:text('otherNotes'),
    ...(fields.origin?{origin:text('origin'),destination:text('destination'),roadType:text('roadType')}:{preDrive:{reviewed, comments}})
  };
}

function syncFormActions() {
  const active = context()?.section === 'form';
  $('dayFormActions').hidden = !active || app.isReadOnly();
  $('dayFormExcel').hidden = !active;
  if (!active) $('bamco-live-state').textContent = '';
}

function formMarkup(c,meta){
  const comprehensive=c.tab==='comprehensive';
  const planned=c.tab==='durability'?window.BAMCO_DURABILITY_PHASES?.dayLegs(app.durabilityPlan().find(day=>day.day===c.day))||[]:[];
  const legs=c.tab==='drive'?app.drivePlan().find(day=>day.day===c.day)?.legs||[]:planned;
  const allocation=legs.length>1?'<div class="bamco-day-block"><h3>پیمایش هر مسیر (کیلومتر، اختیاری)</h3><div class="bamco-day-fields">'+legs.map((leg,i)=>{
    const key=leg.roadId||leg.route||'',saved=meta.legMileage?.[i];
    return '<label>'+number(i+1)+' · '+esc(leg.route)+'<input type="text" inputmode="decimal" dir="ltr" data-numeric="mileage" data-leg-key="'+esc(key)+'" value="'+esc(saved?.key===key?formatMileage(saved.km):'')+'"></label>';
  }).join('')+'</div></div>':'';
  const program=planned.length?'<section class="bamco-day-block phase-daily-summary"><h3>برنامه این روز</h3>'+planned.map((leg,i)=>'<div><span class="chip">'+number(i+1)+'</span><strong>'+esc(leg.route)+'</strong><span>'+esc(leg.loadCondition||'')+'</span><b>'+number(leg.km)+' کیلومتر</b></div>').join('')+'</section>':'';
  const routeFields=comprehensive?'<div class="bamco-day-block"><h3>مسیر پیمایش</h3><div class="bamco-day-fields"><label>مبدا<input name="origin" required maxlength="160" value="'+esc(meta.origin)+'"></label><label>مقصد<input name="destination" required maxlength="160" value="'+esc(meta.destination)+'"></label><label class="bamco-span-2">نوع جاده<select name="roadType" required><option value="">انتخاب کنید</option>'+[['urban','شهری'],['rural','برون‌شهری'],['hot','گرمسیری'],['mountain','کوهستانی'],['offroad','خارج‌جاده / خاکی']].map(([id,label])=>'<option value="'+id+'" '+(meta.roadType===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label></div></div>':'';
  const fuelBadge=binaryFuel(c.tab)?'<span class="daily-fuel-answer" data-fuel-answer data-no-translate role="status"></span>':'';
  const passengerCount=Math.max(1,meta.passengers.length);
  return '<div class="section-heading"><div><h2>گزارش پیمایش روز '+number(c.day)+'</h2><p>اطلاعات پیمایش، شرایط روز و رخدادهای خودرو را ثبت کنید.</p></div><span class="chip">فرم روزانه</span></div>'+
    program+'<form id="bamco-day-form" novalidate><div class="bamco-day-block"><h3>زمان و پیمایش</h3><div class="bamco-day-fields">'+
    '<label>تاریخ شمسی<input name="date" type="text" inputmode="numeric" dir="ltr" required value="'+esc(meta.date)+'" placeholder="'+dailyText('انتخاب تاریخ','Select date','选择日期')+'" aria-label="تاریخ شمسی"></label>'+
    '<label>ساعت شروع پیمایش<input name="startTime" type="text" inputmode="numeric" dir="ltr" required value="'+esc(meta.startTime)+'" placeholder="۰۸:۳۰"></label>'+
    '<label>ساعت پایان پیمایش<input name="endTime" type="text" inputmode="numeric" dir="ltr" required value="'+esc(meta.endTime)+'" placeholder="۱۷:۳۰"></label>'+
    '<label><span>کیلومتر شروع پیمایش</span><input name="startKm" type="text" dir="ltr" data-numeric="mileage" inputmode="decimal" required value="'+esc(formatMileage(meta.startKm))+'"></label>'+
    '<label><span>کیلومتر پایان پیمایش</span><input name="endKm" type="text" dir="ltr" data-numeric="mileage" inputmode="decimal" required value="'+esc(formatMileage(meta.endKm))+'"></label>'+
    '<label class="bamco-distance-field"><span>کیلومتر طی‌شده</span><input name="distanceKm" type="text" dir="ltr" data-numeric="mileage" readonly tabindex="-1" value="'+esc(formatMileage(meta.distanceKm))+'" placeholder="محاسبه خودکار"></label>'+
    '</div></div>'+routeFields+allocation+
    '<div class="bamco-day-block"><div class="bamco-block-heading"><h3>افراد حاضر در خودرو</h3><div class="bamco-inline-actions"><button type="button" class="secondary" data-add-passenger="1">+ افزودن سرنشین</button><button type="button" class="secondary" data-remove-passenger="1">حذف آخرین سرنشین</button></div></div><div class="bamco-day-fields"><label>نام و نام خانوادگی راننده<input name="driver" required autocomplete="name" value="'+esc(meta.driver)+'"></label><div id="bamco-passenger-fields" class="bamco-passenger-grid">'+Array.from({length:passengerCount},(_,index)=>passengerField(index,meta.passengers[index])).join('')+'</div></div></div>'+
    '<div class="bamco-day-block"><h3>شرایط محیطی</h3><div class="bamco-day-fields"><label>دمای هوا (درجه سانتی‌گراد)<select name="temperature" required><option value="">انتخاب دما</option>'+temperatureOptions(meta.temperature)+'</select></label><label>نوع آب‌وهوا<select name="weather" required><option value="">انتخاب کنید</option>'+['آفتابی','نیمه‌ابری','ابری','بارانی','برفی','مه‌آلود','باد شدید','گرد و غبار'].map(item=>'<option '+(meta.weather===item?'selected':'')+'>'+item+'</option>').join('')+'</select></label></div></div>'+
    '<details class="bamco-day-block bamco-optional-section"><summary>سوخت‌گیری'+fuelBadge+'</summary><div class="bamco-day-fields"><label>نوع بنزین<select name="fuelType"><option value="">انتخاب کنید</option>'+['معمولی','سوپر','یورو ۴','یورو ۵','سایر'].map(item=>'<option '+(toLatinDigits(meta.fuelType)===toLatinDigits(item)?'selected':'')+'>'+item+'</option>').join('')+'</select></label><label>جایگاه سوخت<input name="fuelStation" value="'+esc(meta.fuelStation)+'" placeholder="نام یا محل جایگاه"></label><label><span>لیتر بنزین زده‌شده</span><input name="fuelLiters" type="text" inputmode="decimal" dir="ltr" data-numeric="decimal" value="'+esc(formatLiters(meta.fuelLiters))+'"></label><label>کیلومتر خودرو هنگام سوخت‌گیری<input name="fuelOdometer" type="text" inputmode="decimal" dir="ltr" data-numeric="mileage" value="'+esc(formatMileage(meta.fuelOdometer))+'"></label></div></details>'+
    '<details class="bamco-day-block bamco-optional-section"><summary>خرابی خودرو</summary><label class="bamco-switch bamco-switch-alert"><input name="breakdown" type="checkbox" '+(meta.breakdown?'checked':'')+'><span>در این روز خرابی خودرو رخ داده است</span></label><div class="bamco-day-fields bamco-conditional" data-condition="breakdown" '+(meta.breakdown?'':'hidden')+'><label class="bamco-span-2">علت خرابی<textarea name="breakdownCause" rows="3" placeholder="شرح علت یا نشانه خرابی">'+esc(meta.breakdownCause)+'</textarea></label><label class="bamco-span-2">اقدام اصلاحی صورت‌گرفته<textarea name="correctiveAction" rows="3" placeholder="اقدام انجام‌شده یا تصمیم پیگیری">'+esc(meta.correctiveAction)+'</textarea></label><label>ساعت رخداد<input name="breakdownTime" type="text" inputmode="numeric" dir="ltr" value="'+esc(meta.breakdownTime)+'" placeholder="۱۴:۳۰"></label></div></details>'+
    '<div class="bamco-day-block"><label class="bamco-full-label">سایر توضیحات<textarea name="otherNotes" rows="4" placeholder="هر توضیح دیگری که باید در گزارش این روز ثبت شود...">'+esc(meta.otherNotes)+'</textarea></label></div>'+
    (comprehensive?'':checklistMarkup(meta.preDrive))+'</form>';
}

function setConditional(form,name,active){
  const section=form.querySelector('[data-condition="'+name+'"]');
  if(!section)return;
  section.hidden=!active;
  section.querySelectorAll('input,select,textarea').forEach(field=>field.required=active);
}

function readReading(field) {
  const liters=field.name==='fuelLiters', places=liters?2:1;
  const normalized=latinNumber(field.value).trim();
  const text=liters?normalized.replace(/,/g,'.'):normalized;
  const validNumber=/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(text);
  const value=Number(text.replace(/,/g,''));
  // Check the step as text. Valid hundredths such as 0.29 do not always
  // produce an exact integer when multiplied by 100 in floating point.
  const fraction=text.split('.')[1]||'';
  const valid=validNumber&&!/[1-9]/.test(fraction.slice(places))&&value<=Number.MAX_SAFE_INTEGER/(10**places);
  const messages={
    fa:liters?'حجم سوخت را با عدد مثبت یا صفر و حداکثر دو رقم اعشار وارد کنید.':'کیلومتر را با عدد مثبت یا صفر و حداکثر یک رقم اعشار وارد کنید.',
    en:liters?'Enter zero or a positive fuel volume with up to two decimal places.':'Enter zero or a positive distance with up to one decimal place.',
    zh:liters?'请填写非负加油量，最多保留两位小数。':'请填写非负里程，最多保留一位小数。'
  };
  field.setCustomValidity(field.value&&!valid?messages[window.BAMCO_I18N?.language||'fa']:'');
  return valid ? value : '';
}

function previousEnd(c){
  if(c.day<=1||!['drive','durability','comprehensive'].includes(c.tab))return null;
  const saved=app.dailyFormValues(app.mission(c.tab+(c.tab==='comprehensive'?':day-':':')+(c.day-1)));
  const raw=latinNumber(saved.endKm??'').trim();
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d)?$/.test(raw))return null;
  const value=Number(raw.replace(/,/g,''));
  return Number.isFinite(value)&&value>=0?value:null;
}
function updateDistance(form) {
  const {startKm, endKm, distanceKm} = form.elements;
  const start = readReading(startKm), end = readReading(endKm);
  const previous=previousEnd({tab:form.dataset.tab,day:Number(form.dataset.day)});
  if(start!==''&&previous!==null&&start<previous)startKm.setCustomValidity(dailyText('کیلومتر شروع نباید کمتر از پایان روز قبل ('+number(previous)+') باشد.','Starting odometer must be at least the previous day’s ending odometer ('+number(previous)+').','起始里程不能小于前一天的结束里程（'+number(previous)+'）。'));
  let distance = '';
  if (start !== '' && end !== '') {
    if (end < start) endKm.setCustomValidity(dailyText('کیلومتر پایان نمی‌تواند کمتر از کیلومتر شروع باشد.','Ending odometer cannot be below starting odometer.','结束里程不能小于起始里程。'));
    else distance = Math.round((end - start) * 10) / 10;
  }
  const fuelField=form.elements.fuelOdometer,fuel=readReading(fuelField);
  if(fuel!==''){
    if(start===''||end==='')fuelField.setCustomValidity(dailyText('برای بررسی کیلومتر سوخت‌گیری، کیلومتر شروع و پایان را وارد کنید.','Enter starting and ending odometer readings to check the refueling odometer.','请先填写起始和结束里程以核对加油里程。'));
    else if(fuel<start||fuel>end)fuelField.setCustomValidity(dailyText('کیلومتر سوخت‌گیری باید بین '+number(start)+' و '+number(end)+' باشد.','Refueling odometer must be between '+number(start)+' and '+number(end)+'.','加油里程必须在 '+number(start)+' 和 '+number(end)+' 之间。'));
  }
  const feedback=form.querySelector('.daily-reading-feedback');
  if(feedback){
    const errors=[startKm,endKm,fuelField].filter(f=>f.validity.customError).map(f=>f.validationMessage);
    feedback.dataset.error=String(errors.length>0);
    feedback.textContent=errors.join(' ')||(previous!==null?dailyText('کیلومتر پایان روز قبل: '+number(previous),'Previous day’s ending odometer: '+number(previous),'前一天的结束里程：'+number(previous)):'');
    feedback.hidden=!feedback.textContent;
  }
  distanceKm.value = formatMileage(distance);
  return {startKm:start, endKm:end, distanceKm:distance};
}

function readingFlags(meta,values=meta){
  return window.BAMCO_REPORT?.simulatedReadings?.({...values, simulatedReadings:meta.simulatedReadings}) || {};
}

function updateReadings(form){
  updateDistance(form);
  readReading(form.elements.fuelLiters);
}

function missingFields(form){
  return [...form.querySelectorAll('[required]')].filter(field=>!field.value.trim());
}

function showRemaining(form){
  const reminder=form.querySelector('.daily-remaining');
  if(!reminder)return;
  const fields=missingFields(form);
  reminder.hidden=!fields.length;
  const lang=window.BAMCO_I18N?.language||'fa';
  const labels=fields.map(field=>{
    const label=field.closest('label').firstChild.textContent.trim();
    return window.BAMCO_I18N?.text(label)||label;
  });
  const list=new Intl.ListFormat(lang).format(labels);
  reminder.textContent=!list?'':lang==='fa'?'برای تکمیل فرم، '+list+' را وارد کنید.':
    lang==='zh'?'还需填写'+list+'。':'To complete this form, enter '+list+'.';
}

function paint(){
  const c=context();
  if(!c)return;
  if(c.section==='scores'){renderFinal(c);return}
  const host=$('schedulePanel');
  if(!host)return;
  if($('bamco-day-workflow')&&lastStamp===c.key)return;
  lastStamp=c.key;
  document.querySelectorAll('#bamco-day-workflow,.bamco-day-final,.bamco-day-extra').forEach(node=>node.remove());
  const saved=app.mission(c.key);
  const meta=normalize(app.dailyFormValues(saved));
  const previous=previousEnd(c);
  const section=document.createElement('section');
  section.id='bamco-day-workflow';
  section.className='bamco-day-workflow';
  section.innerHTML=formMarkup(c,meta);
  host.insertAdjacentElement('afterbegin',section);
  const form=$('bamco-day-form');
  form.dataset.tab=c.tab;form.dataset.day=String(c.day);
  // A legacy fill can have a flag but no volume, station, fuel type or odometer.
  if(binaryFuel(c.tab)&&meta.refueled&&!hasFill({...meta,refueled:false}))form.dataset.fuelFlagOnly='true';
  showFuelAnswer(form,meta.refueled);
  // Keep suggestions out of the saved values, daily summary and workbooks.
  if(!app.isReadOnly()&&meta.startKm===''&&previous!==null)form.elements.startKm.placeholder=formatMileage(previous);
  const feedback=document.createElement('p');feedback.className='daily-reading-feedback';feedback.setAttribute('role','status');feedback.id='daily-reading-feedback';
  form.querySelector('.bamco-day-block').append(feedback);
  for(const name of ['startKm','endKm','fuelOdometer'])form.elements[name].setAttribute('aria-describedby',feedback.id);
  const changed=event=>{
    form.dataset.progressChanged='1';
    if(form.dataset.saving)form.dataset.changedDuringSave='true';
    const status=$('bamco-live-state');
    if(status.textContent)status.textContent='';
    if(event.target.name==='breakdown')setConditional(form,'breakdown',event.target.checked);
    if(event.target.required||event.target.name==='breakdown')showRemaining(form);
  };
  form.addEventListener('input',changed);
  form.addEventListener('change',changed);
  setConditional(form,'breakdown',meta.breakdown);
  if(c.tab==='drive'){
    form.insertAdjacentHTML('afterbegin','<p class="daily-remaining" data-no-translate hidden></p>');
    if(saved.dailyFormDraft||saved.dailyInfoSavedAt||[...form.querySelectorAll('[required]')].some(field=>field.value.trim()))showRemaining(form);
  }
  updateReadings(form);
  $('bamco-live-state').textContent='';
  $('bamco-day-start').disabled=app.isReadOnly();
  form.addEventListener('submit',event=>{event.preventDefault();begin(c,form)});
  form.querySelectorAll(proseFields).forEach(displayText);
  const localizeEdit=event=>{
    const field=event.target;
    if(event.isComposing)return;
    if(field.matches(proseFields))displayText(field);
    if(field.dataset.numeric)setDisplay(field,field.name==='fuelLiters'?formatLiters(field.value):formatMileage(field.value));
    if(field.name?.startsWith('fuel')&&form.querySelector('[data-fuel-answer]')){
      delete form.dataset.fuelFlagOnly;
      showFuelAnswer(form,readFuel(form).refueled);
      updateDistance(form);
    }else if(field.dataset.numeric){
      if(['startKm','endKm','fuelLiters','fuelOdometer'].includes(field.name))updateReadings(form);
      else readReading(field);
    }
    if(['date','startTime','endTime','breakdownTime'].includes(field.name)){
      setDisplay(field,toFaDigits(field.value));
      field.setCustomValidity('');
    }
  };
  form.addEventListener('input',localizeEdit);
  form.addEventListener('change',localizeEdit);
  form.addEventListener('compositionend',localizeEdit);
  wireTimePickers(form);
  wireDatePicker(form);
  wireScriptFonts(section);
  if(app.isReadOnly())form.querySelectorAll('input,select,textarea,button').forEach(element=>element.disabled=true);
  window.BAMCO_DROPDOWNS?.(section);
  updatePassengerButtons(form);
}

function updatePassengerButtons(form){
  const count=form.querySelectorAll('.bamco-passenger-field').length;
  const add=form.querySelector('[data-add-passenger]'),remove=form.querySelector('[data-remove-passenger]');
  if(add)add.disabled=app.isReadOnly()||count>=4;
  if(remove)remove.disabled=app.isReadOnly()||count<=1;
}

function addPassenger(){
  const form=$('bamco-day-form'),host=$('bamco-passenger-fields');
  if(!form||!host)return;
  const count=host.querySelectorAll('.bamco-passenger-field').length;
  if(count>=4)return;
  host.insertAdjacentHTML('beforeend',passengerField(count));
  updatePassengerButtons(form);
  host.lastElementChild?.querySelector('input')?.focus();
}

function removePassenger(){
  const form=$('bamco-day-form'),host=$('bamco-passenger-fields');
  if(!form||!host)return;
  const fields=host.querySelectorAll('.bamco-passenger-field');
  if(fields.length<=1)return;
  fields[fields.length-1].remove();
  updatePassengerButtons(form);
}

async function begin(c,form){
  if (app.isReadOnly() || form.dataset.saving) return;
  const fields = form.elements;
  const {preDrive, ...values} = formData(form);
  fields.date.setCustomValidity(values.date && !validPersianDate(values.date) ? dailyText('این تاریخ در تقویم شمسی معتبر نیست؛ روز درست را از تقویم انتخاب کنید.','This Jalali date is invalid. Choose a valid day from the calendar.','此波斯历日期无效，请从日历选择有效日期。') : '');
  for (const name of ['startTime','endTime','breakdownTime']) {
    if (values[name] && !validTime(values[name])) {openTimePicker(fields[name]);return}
  }
  // A pre-drive inspection can be saved before end time and final mileage exist.
  // Still reject malformed entries instead of accepting an invalid reading as a draft.
  for (const field of form.querySelectorAll('input,select,textarea')) {
    if (!field.validity.valid && !field.validity.valueMissing) {
      const section=field.closest('details');
      if(section)section.open=true;
      field.reportValidity();return;
    }
  }
  const complete = !missingFields(form).length;
  const previous = app.mission(c.key);
  const priorValues = app.dailyFormValues(previous);
  const auditReadings = c.tab==='drive' && window.BAMCO_REPORT?.databaseOnlyReadings?.(app.mission('readingPolicy:general'));
  for (const name of ['date','startTime','endTime','breakdownTime','fuelType']) {
    if (typeof priorValues[name]==='string' && toLatinDigits(values[name])===toLatinDigits(priorValues[name])) values[name]=priorValues[name];
  }
  const now = new Date().toISOString();
  const mission = {...previous, ...(preDrive?{preDrive:{...previous.preDrive, ...preDrive}}:{}), updatedAt:now};
  if (complete) {
    Object.assign(mission, values, {dailyInfoSavedAt:now, startedAt:previous.startedAt||now});
    delete mission.dailyFormDraft;
    if (!auditReadings && previous.simulatedReadings && window.BAMCO_REPORT?.simulatedReadings) {
      const flags = readingFlags(previous,values);
      const kept = Object.entries(previous.simulatedReadings).filter(([name])=>flags[name]);
      if (kept.length) mission.simulatedReadings = Object.fromEntries(kept);
      else delete mission.simulatedReadings;
    }
  } else {
    mission.dailyFormDraft = values;
  }
  if (auditReadings) {
    // Keep draft provenance separate until the form is completed.
    const target = complete ? mission : mission.dailyFormDraft;
    const markers = window.BAMCO_REPORT.editedReadings(priorValues,values);
    if (!complete || Object.keys(markers).length) target.simulatedReadings = markers;
    else delete target.simulatedReadings;
  }
  const status = $('bamco-live-state'), button = $('bamco-day-start');
  form.dataset.saving = 'true';
  delete form.dataset.changedDuringSave;
  button.disabled = true;
  status.textContent = 'در حال ذخیره…';
  try {
    const ok = await app.saveDailyForm(c,mission,complete ? values.distanceKm : null);
    if (!ok) throw Error('Unconfirmed save');
    if (!form.dataset.changedDuringSave)delete form.dataset.progressChanged;
    if (form.isConnected && !form.dataset.changedDuringSave) {
      status.textContent = complete || c.tab==='drive' ? 'فرم روزانه ذخیره شد.' : 'پیش‌نویس فرم روزانه ذخیره شد.';
      showRemaining(form);
    }
  } catch {
    if (form.isConnected) status.textContent = 'ذخیره تأیید نشد. دوباره ذخیره را بزنید.';
  } finally {
    delete form.dataset.saving;
    if (form.isConnected) {
      button.disabled = false;
      if (previous.simulatedReadings) updateReadings(form);
    }
  }
}

function taxonomy(){
  const map=new Map();
  for(const test of bank.tests||[]){
    if(!map.has(test.cat))map.set(test.cat,new Set());
    if(test.sub)map.get(test.cat).add(test.sub);
  }
  return map;
}

function customTests(meta){return Array.isArray(meta.customTests)?meta.customTests:[]}

const visibleCustom=(meta,key)=>customTests(meta).filter(test=>!app.excluded(key,test.id));
function customCard(test,print=false){
  const colors=scoreColors;
  let html='<article class="question bamco-custom-question" data-custom-card="'+esc(test.id)+'"><div class="question-head"><div><div class="test-hierarchy"><span>شاخص: '+esc(test.cat)+'</span><span>زیرشاخص: '+esc(test.sub)+'</span><span>آزمون تکمیلی روزانه</span></div><h3>'+esc(test.name)+'</h3></div>'+(print?'':app.excludeButton(test))+'</div>';
  html+='<dl class="test-conditions"><div><dt>شرایط آزمون</dt><dd>'+esc(test.profile)+'</dd></div></dl><div class="scores" role="group" aria-label="نمره آزمون از ۱ تا ۱۰">';
  for(let i=1;i<=10;i++){
    const color=colors[i];
    html+='<button type="button" class="score '+(Number(test.score)===i?'selected':'')+'" data-custom-score="'+i+'" data-custom-id="'+esc(test.id)+'" title="'+esc(scoreWords[i])+'" style="--score-bg:'+color[0]+';--score-border:'+color[1]+';--score-text:'+color[2]+'"><strong>'+number(i)+'</strong><small>'+esc(scoreWords[i])+'</small></button>';
  }
  html+='</div><details class="assessment-attachment" '+(test.note||test.photo?'open':'')+'><summary><span class="attachment-plus" aria-hidden="true">+</span>افزودن یادداشت یا تصویر</summary><div class="note-wrap"><div class="note-actions"><label class="label-block" for="custom-note-'+esc(test.id)+'">یادداشت ارزیاب</label><span class="tiny">مشاهده، ایراد یا نکته قابل پیگیری را ثبت کنید.</span></div><textarea id="custom-note-'+esc(test.id)+'" data-custom-note="'+esc(test.id)+'" placeholder="کامنت آزمون تکمیلی...">'+esc(test.note||'')+'</textarea><div class="note-actions"><label class="photo-picker"><input class="photo-input" type="file" accept="image/*" data-custom-photo="'+esc(test.id)+'" aria-label="انتخاب تصویر آزمون"><span class="photo-picker-button">انتخاب تصویر</span><span class="photo-file-name">'+(test.photo?'تصویر ثبت شده است':'تصویری انتخاب نشده است')+'</span></label>'+(test.photo?'<img src="'+test.photo+'" alt="تصویر آزمون تکمیلی">':'')+'</div></div></details></article>';
  return html;
}

const vehicleArt={Sedan:'sedan',SUV:'suv',Crossover:'crossover',Pickup:'pickup','Station Wagon':'wagon',Hatchback:'hatchback','Off-road':'offroad'};
// Rim centres in the approved artwork; rotate the actual rims, without replacing the cars.
const wheelArt={sedan:[474,194,44,115,148,345,148],suv:[474,194,43,115,145,346,145],
 crossover:[474,194,40,130,147,344,147],hatchback:[474,194,39,146,151,346,151],
 wagon:[474,194,48,88,143,359,143],offroad:[474,194,46,109,142,346,142],
 pickup:[237,97,18,41,70,182,71]};
const roadImageCache=new Map();
function prepareRoadImage(url){
 if(!roadImageCache.has(url)){
  const image=new Image();image.decoding='async';image.fetchPriority='high';image.src=url;
  roadImageCache.set(url,image);image.decode?.().catch(()=>{});
 }
 return url;
}
function updateRoadArt(panel,context){
 const appearance=app.progressAppearance?.(context||{})||{};
 const vehicle=vehicleArt[appearance.body]||'sedan';
 const road=['urban','rural','hot','mountain','offroad'].includes(appearance.road)?appearance.road:'neutral';
 const imageUrl=path=>window.BAMCO_RELEASE?.asset(path)||path;
 if(panel.dataset.vehicle!==vehicle){
  panel.dataset.vehicle=vehicle;
  const path=vehicle==='pickup'?'./assets/rely-r8-trail.webp':`./assets/progress-car-${vehicle}.webp`;
  const url=prepareRoadImage(imageUrl(path));
  panel.querySelector('.day-road-vehicle').src=url;
  const [width,height,size,frontX,frontY,rearX,rearY]=wheelArt[vehicle];
  for(const [name,x,y] of [['front',frontX,frontY],['rear',rearX,rearY]]){
   const wheel=panel.querySelector('.day-road-wheel.'+name),left=x-size/2,top=y-size/2;
   Object.assign(wheel.style,{width:size/width*100+'%',left:left/width*100+'%',top:top/height*100+'%',
    backgroundImage:'url("'+url+'")',backgroundSize:width/size*100+'% '+height/size*100+'%',
    backgroundPosition:left/(width-size)*100+'% '+top/(height-size)*100+'%'});
  }
 }
 if(panel.dataset.road!==road){
  panel.dataset.road=road;
  panel.querySelector('.day-road-scene').src=prepareRoadImage(imageUrl(`./assets/progress-road-${road}.webp`));
 }
}

function renderRoad(c, scheduled) {
  const panel = $('dayProgressRoad');
  if (!panel) return;
  panel.hidden = c?.section !== 'scores';
  // Warm the selected vehicle and road on the day menu/form, before opening its questions.
  updateRoadArt(panel,c);
  if (panel.hidden) return;
  const progress = scheduled || app.dayProgress();
  const extra = c.day ? visibleCustom(app.mission(c.key),c.key) : [];
  const total = progress.total + extra.length;
  const answered = progress.scored + extra.filter(t => Number(t.score) >= 1 && Number(t.score) <= 10).length;
  const fraction = total ? 100 * answered / total : 0;
  const percent = answered < total ? Math.min(99, Math.round(fraction)) : Math.round(fraction);
  const locale = window.BAMCO_I18N?.language || 'fa';
  const a = number(answered), n = number(total);
  const title = !c.day?{fa:'پیشرفت امتیازدهی',en:'Scoring progress',zh:'评分进度'}[locale]:{fa:'پیشرفت امتیازدهی روز', en:'Daily scoring progress', zh:'当日评分进度'}[locale];
  const count = {fa:a+' از '+n+' سؤال پاسخ داده شده', en:a+' of '+n+' questions answered', zh:'已回答 '+a+' / '+n+' 道题'}[locale];
  for (const [id, value] of [['dayProgressTitle',title], ['dayProgressCount',count], ['dayProgressPercent',number(percent)+(locale==='fa'?'٪':'%')]]) {
    if ($(id).textContent !== value) $(id).textContent = value;
  }
  panel.style.setProperty('--road-progress', fraction+'%');
  const meter = panel.querySelector('[role="progressbar"]');
  meter.setAttribute('aria-valuenow', String(percent));
  meter.setAttribute('aria-valuetext', count);
}

function summaryMarkup(meta){
  const language=window.BAMCO_I18N?.language||'fa';
  const display=value=>esc(displayDigits(value));
  const local=value=>language==='fa'?display(value):esc(window.BAMCO_I18N?.text(value,language)??value);
  // Keep the original field boundaries so reviewed names, stations and notes
  // match even when a summary line also contains units or multiple passengers.
  function entered(value,name=false){
    if(!value)return '';
    const checked=window.BAMCO_COMMENTS?.reviewed?.(value,language);
    if(checked!=null)return esc(checked);
    if(language==='fa'||(name&&!/[\p{Script=Arabic}\p{Script=Han}]/u.test(value)))return display(value);
    return '<bdi data-local-comment class="report-user-text">'+display(value)+'</bdi>';
  }
  const timeRange=[meta.startTime||'—',meta.endTime||'—'].map(local).join(dailyText(' تا ',' to ',' 至 '));
  const passengers=meta.passengers.length?meta.passengers.map(name=>entered(name,true)).join(dailyText('، ',', ','、')):
    dailyText('بدون سرنشین','No passengers','无乘客');
  const items=[
    [local('تاریخ'),local(meta.date)],[dailyText('ساعت پیمایش','Trip times','行驶时段'),timeRange],
    [local('کیلومتر شروع'),display(language==='fa'?meta.startKm:latinNumber(meta.startKm))],
    [local('کیلومتر پایان'),display(language==='fa'?meta.endKm:latinNumber(meta.endKm))],
    [local('مسافت طی‌شده'),meta.distanceKm!==''?number(meta.distanceKm)+dailyText(' کیلومتر',' km',' 公里'):''],
    [local('راننده'),entered(meta.driver,true)],[local('سرنشینان'),passengers],
    [local('دمای هوا'),meta.temperature!==''?number(meta.temperature)+dailyText(' درجه سانتی‌گراد',' °C',' °C'):''],
    [local('نوع آب‌وهوا'),local(meta.weather)]
  ];
  const binary=binaryFuel(context()?.tab);
  if(binary||meta.refueled){
    const fuel=[
      binary?fuelAnswer(meta.refueled):'',local(meta.fuelType),entered(meta.fuelStation,true),
      meta.fuelLiters!==''?number(meta.fuelLiters)+dailyText(' لیتر',' L',' 升'):'',
      meta.fuelOdometer!==''?dailyText('در کیلومتر ','Odometer (km) ','里程表读数（公里） ')+number(meta.fuelOdometer):''
    ];
    items.push([local('سوخت‌گیری'),fuel.filter(Boolean).join(' · ')]);
  }
  if(meta.breakdown)items.push([dailyText('خرابی','Breakdown','车辆故障'),[entered(meta.breakdownCause),entered(meta.correctiveAction),
    meta.breakdownTime?dailyText('ساعت ','Time ','时间 ')+local(meta.breakdownTime):''].filter(Boolean).join(' · ')]);
  if(meta.otherNotes)items.push([local('سایر توضیحات'),entered(meta.otherNotes)]);
  return items.filter(([,value])=>value!=='').map(([label,value])=>
    '<div class="bamco-summary-item" data-no-translate><span>'+label+'</span><strong data-i18n-static="true">'+value+'</strong></div>').join('');
}

function dayHeadings(day,progress){
  const n=number(day),section=document.querySelector('.bamco-final-heading');
  if(section&&progress?.complete){
    const count=number(progress.total);
    section.querySelector('h2').textContent=dailyText('جمع‌بندی روز '+n,'Day '+n+' summary','第'+n+'天总结');
    section.querySelector('p').textContent=dailyText('تمام '+count+' آزمون برنامه این روز پاسخ داده شده‌اند.',
      'All '+count+' scheduled tests for this day have been answered.','当日计划的'+count+'项测试均已作答。');
    section.querySelector('.chip').textContent=dailyText('تکمیل آزمون‌ها','Tests complete','测试已完成');
  }
  const extra=document.querySelector('.bamco-extra-intro h2');
  if(extra)extra.textContent=dailyText('آزمون تکمیلی روز '+n,'Additional test for day '+n,'第'+n+'天补充测试');
}

function renderFinal(c){
  document.querySelectorAll('.bamco-day-final,.bamco-day-extra').forEach(node=>node.remove());
  if(c.section!=='scores')return;
  const progress=app.dayProgress?.();
  renderRoad(c, progress);
  const meta=normalize(app.dailyFormValues(app.mission(c.key)));
  const map=taxonomy(),categories=[...map.keys()].sort((a,b)=>a.localeCompare(b,'fa'));
  const tests=visibleCustom(meta,c.key);
  const questions=$('questionsPanel');
  if(!questions)return;
  let anchor=questions;
  if(progress?.complete){
    const finalPanel=document.createElement('section');
    finalPanel.className='surface panel bamco-day-final';
    finalPanel.innerHTML='<div class="bamco-final-heading" data-no-translate><div><span class="bamco-final-check">✓</span><div><h2></h2><p></p></div></div><span class="chip"></span></div><div class="bamco-summary-grid">'+summaryMarkup(meta)+'</div>';
    questions.insertAdjacentElement('afterend',finalPanel);
    anchor=finalPanel;
  }
  const panel=document.createElement('section');
  panel.className='surface panel bamco-day-extra';
  panel.innerHTML='<div class="bamco-extra-intro"><div><h2 data-no-translate></h2><p>این بخش مستقل است؛ حتی اگر همه آزمون‌های برنامه پاسخ داده نشده باشند، می‌توانید آزمون جدید اضافه کنید.</p></div><span class="chip">افزودن آزمون جدید</span></div>'+
    '<form id="bamco-custom-builder" class="bamco-custom-builder"><label>موضوع مربوط به چه شاخصی است؟<select name="category" required><option value="">انتخاب شاخص</option>'+categories.map(cat=>'<option value="'+esc(cat)+'">'+esc(cat)+'</option>').join('')+'</select></label><label>زیرشاخص<select name="subcategory" required disabled><option value="">ابتدا شاخص را انتخاب کنید</option></select></label><label class="bamco-span-2">عنوان آزمون<input name="name" required placeholder="عنوان آزمون تکمیلی را وارد کنید"></label><label class="bamco-span-2">شرایط آزمون<textarea name="profile" required rows="3" placeholder="شرایط و روش اجرای آزمون را بنویسید"></textarea></label><div class="bamco-builder-action"><button type="submit" class="primary">+ افزودن آزمون تکمیلی</button></div></form>'+
    '<div class="bamco-custom-list">'+(tests.length?tests.map(test=>customCard(test)).join(''):'<div class="empty bamco-no-custom">آزمون تکمیلی دیگری برای این روز ثبت نشده است.</div>')+'</div>';
  anchor.insertAdjacentElement('afterend',panel);
  dayHeadings(c.day,progress);
  const builder=$('bamco-custom-builder');
  builder?.elements.category.addEventListener('change',()=>fillSubcategories(builder,map));
  builder?.addEventListener('submit',event=>{event.preventDefault();addCustom(c,builder)});
  wireScriptFonts(panel);
  if(app.isReadOnly())panel.querySelectorAll('input,select,textarea,button').forEach(element=>element.disabled=true);
}

function fillSubcategories(form,map){
  const select=form.elements.subcategory,values=[...(map.get(form.elements.category.value)||[])].sort((a,b)=>a.localeCompare(b,'fa'));
  select.innerHTML='<option value="">انتخاب زیرشاخص</option>'+values.map(value=>'<option value="'+esc(value)+'">'+esc(value)+'</option>').join('');
  select.disabled=!values.length||app.isReadOnly();
}

function addCustom(c,form){
  if(app.isReadOnly()||!form.reportValidity())return;
  const meta=app.mission(c.key),tests=customTests(meta).slice();
  tests.push({
    id:'custom-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),
    cat:form.elements.category.value,
    sub:form.elements.subcategory.value,
    name:form.elements.name.value.trim(),
    profile:form.elements.profile.value.trim(),
    score:null,note:'',photo:'',createdAt:new Date().toISOString()
  });
  app.setMission(c.key,{...meta,customTests:tests,updatedAt:new Date().toISOString()});
  renderFinal(c);
  document.querySelector('.bamco-day-extra .bamco-custom-list .question:last-child')?.scrollIntoView({behavior:'smooth',block:'center'});
}

function updateCustom(c,id,patch){
  if(Object.hasOwn(patch,"score"))patch.band=window.BAMCO_REVIEW_CONTRACT.band(patch.score);
  const meta=app.mission(c.key),tests=customTests(meta).map(test=>test.id===id?{...test,...patch,updatedAt:new Date().toISOString()}:test);
  app.setMission(c.key,{...meta,customTests:tests,updatedAt:new Date().toISOString()});
}

function uploadPicture(c,id,file){
 if(!file||!file.type.startsWith('image/'))return;
 const session=app.editSession();
 const task=new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=()=>reject(Error('Image read failed'));
  reader.onload=()=>{const image=new Image();image.onerror=()=>reject(Error('Image decode failed'));image.onload=()=>{try{
   if(session!==app.editSession()||context()?.key!==c.key){resolve();return}
   const canvas=document.createElement('canvas'),max=850,ratio=Math.min(1,max/Math.max(image.width,image.height));canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);updateCustom(c,id,{photo:canvas.toDataURL('image/jpeg',.55)});renderFinal(c);resolve();
  }catch(error){reject(error)}};image.src=reader.result};reader.readAsDataURL(file);
 });
 app.trackPicture(task).catch(()=>window.alert('ثبت تصویر انجام نشد؛ دوباره تصویر را انتخاب کنید.'));
}

function roadContext() {
  return (app.scoreContext || app.dayContext)();
}

document.addEventListener('bamco:render', () => {
  syncFormActions();
  const c = roadContext();
  if (!c?.day || c.section !== 'scores') renderRoad(c);
});
document.addEventListener('bamco:language',()=>{
  const form=$('bamco-day-form');
  if(form){
    if(form.querySelector('.daily-remaining:not([hidden])'))queueMicrotask(()=>showRemaining(form));
    form.querySelectorAll(proseFields).forEach(displayText);
    wireScriptFonts(form);
    const badge=form.querySelector('[data-fuel-answer]');
    if(badge)showFuelAnswer(form,badge.dataset.fuelAnswer==='yes');
  }
  const grid=document.querySelector('.bamco-day-final .bamco-summary-grid'),c=context();
  if(c?.section==='scores'){
    if(grid)grid.innerHTML=summaryMarkup(normalize(app.dailyFormValues(app.mission(c.key))));
    dayHeadings(c.day,app.dayProgress?.());
  }
});
new MutationObserver(() => {
  renderRoad(roadContext());
}).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
document.addEventListener('bamco:assessment-close',()=>{lastStamp='';document.querySelectorAll('.bamco-day-final,.bamco-day-extra,#bamco-date-picker,#bamco-time-picker').forEach(node=>node.remove())});
document.addEventListener('bamco:day-render',()=>{lastStamp='';document.querySelectorAll('#bamco-date-picker,#bamco-time-picker').forEach(node=>node.remove());paint()});
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.dataset.addPassenger){addPassenger();return}
  if(button.dataset.removePassenger){removePassenger();return}
  if(button.dataset.customScore){
    if(app.isReadOnly())return;
    const c=context();if(!c)return;
    const meta=app.mission(c.key),test=customTests(meta).find(item=>item.id===button.dataset.customId);if(!test)return;
    const score=Number(button.dataset.customScore),next=Number(test.score)===score?null:score;
    if(!app.saveLiveScore?.(test,next,true))updateCustom(c,test.id,{score:next});
    renderFinal(c);return;
  }
  if(button.dataset.day||button.dataset.tab){lastStamp='';setTimeout(paint,0)}
});

document.addEventListener('change',event=>{
  const field=event.target;
  if(field.dataset.customNote&&!app.isReadOnly()){
    const c=context();if(c)updateCustom(c,field.dataset.customNote,{note:field.value.trim()});
  }
  if(field.dataset.customPhoto&&!app.isReadOnly()){
    const c=context();if(c)uploadPicture(c,field.dataset.customPhoto,field.files?.[0]);
  }
});
document.addEventListener('input',event=>{applyScriptFont(event.target);const field=event.target;if(field.dataset.customNote&&!app.isReadOnly()){const c=context();if(c)updateCustom(c,field.dataset.customNote,{note:field.value})}});

const observer=new MutationObserver(()=>{
  const c=context();
  if(!c){lastStamp='';document.querySelectorAll('.bamco-day-final,.bamco-day-extra').forEach(node=>node.remove());return}
  if(c.section==='form'&&!$('bamco-day-workflow')){lastStamp='';paint()}
});
observer.observe($('schedulePanel'),{childList:true});
app.currentDayForm = () => {
  const c = context(), form = $('bamco-day-form');
  if (c?.section !== 'form' || !form) return null;
  const values=formData(form);
  const fillStatus=values.refueled||binaryFuel(c.tab)||!missingFields(form).length ? values.refueled : null;
  return {context:{...c}, values, fillStatus, simulated:readingFlags(app.mission(c.key),values), title:window.BAMCO_CASES?.current()?.title || $('assessmentName')?.textContent || 'BAMCO'};
};
app.customQuestionCards=()=>{const c=context();return c?.section==='scores'?visibleCustom(normalize(app.mission(c.key)),c.key).map(t=>({id:t.id,html:customCard(t,true)})):[]};
window.BAMCO_DAILY_CALENDAR={valid:validPersianDate,days:jalaliDays};
paint();
})();

