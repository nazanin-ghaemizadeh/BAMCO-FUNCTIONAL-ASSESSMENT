(()=>{'use strict';
const app=window.BAMCO_ASSESSMENT,$=id=>document.getElementById(id);
const copy={save:['ذخیره امتیازها','Save scores','保存评分'],saving:['در حال ذخیره…','Saving…','正在保存…'],saved:['امتیازها و یادداشت‌ها در سرور ذخیره شدند.','Scores and notes saved to server.','评分和备注已保存到服务器。'],local:['اطلاعات در این مرورگر ذخیره شد.','Saved in this browser.','已保存在此浏览器。'],failed:['ذخیره تأیید نشد. از صفحه خارج نشوید و دوباره ذخیره را بزنید.','Save was not confirmed. Stay on this page and retry.','保存未确认，请留在此页并重试。'],excel:['دانلود اکسل امتیازهای این روز','Download this day’s scores as Excel','下载当天评分Excel'],exportFailed:['ساخت اکسل انجام نشد؛ دوباره تلاش کنید.','Excel export failed. Please retry.','Excel导出失败，请重试。']};
const lang=()=>window.BAMCO_I18N?.language||'fa',tr=k=>copy[k][lang()==='fa'?0:lang()==='zh'?2:1];
let saving=false,exporting=false,library;
function collect(){const c=(app.scoreContext||app.dayContext)?.();if(c?.section!=='scores')return null;const snap=app.snapshot(),meta=snap.missions?.[c.key]||{},items=app.currentTests().map(t=>({...t,...snap.records?.[c.key+':'+t.id],custom:false}));for(const t of (c.day?meta.customTests:[])||[])if(!app.excluded?.(c.key,t.id))items.push({...t,custom:true});return {context:{...c},title:window.BAMCO_CASES?.current()?.title||$('assessmentName')?.textContent||'BAMCO',date:app.dailyFormValues(meta).date||'',items:structuredClone(items)}}
function sync(){const c=(app.scoreContext||app.dayContext)?.(),active=c?.section==='scores',bar=$('assessmentPageActions');let icon=$('dayScoresExcel');if(!active){icon?.remove();$('dayScoresSave')?.remove();return}
 if(c.tab==='supplementary'){icon?.remove();icon=null}
 if(c.tab!=='supplementary'&&bar&&!icon){icon=document.createElement('button');icon.id='dayScoresExcel';icon.type='button';icon.className='secondary';icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10l4 4v14H7zM17 3v5h4M3 8h11v11H3zM6 11l5 5m0-5-5 5"/></svg>';icon.onclick=download;const pdf=$('dayQuestionsPdf');if(pdf)pdf.insertAdjacentElement('afterend',icon);else bar.append(icon)}
 if(icon){const label=c.phase?({fa:'دانلود اکسل امتیازهای فاز',en:'Download phase scores as Excel',zh:'下载阶段评分Excel'}[lang()]):c.tab==='comprehensive'?({fa:'دانلود اکسل ارزیابی جامع خودرو',en:'Download comprehensive assessment Excel',zh:'下载综合评估Excel'}[lang()]):tr('excel');icon.title=label;icon.setAttribute('aria-label',label);icon.disabled=exporting;icon.setAttribute('aria-busy',String(exporting))}
 let controls=$('dayScoresSave');
 if(app.isReadOnly()){controls?.remove();return}
 if(bar&&!controls){
   controls=document.createElement('div');
   controls.id='dayScoresSave';
   const button=document.createElement('button');button.type='button';button.className='primary';button.onclick=save;
   const status=document.createElement('span');status.setAttribute('role','status');
   controls.append(button,status);
   bar.insertBefore(controls,$('dayQuestionsPdf')||icon||null);
 }
 if(!controls)return;
 const saveButton=controls.firstElementChild;
 const label=tr(saving?'saving':'save');
 if(saveButton.textContent!==label)saveButton.textContent=label;
 saveButton.disabled=saving;
 saveButton.setAttribute('aria-busy',String(saving));
}
document.addEventListener('bamco:draft-change',()=>{
 const status=$('dayScoresSave')?.lastElementChild;
 if(status?.textContent)status.textContent='';
});
async function save(){
 const page=app.editSession();
 if(saving||!page||app.isReadOnly())return;
 saving=true;sync();
 const status=$('dayScoresSave')?.lastElementChild,panel=$('workPanel');
 if(status)status.textContent=tr('saving');
 try{
  if(app.hasPendingImages()){
   panel.inert=true;
   try{await app.waitForImages()}finally{panel.inert=false}
  }
  if(app.editSession()!==page)return;
  const version=page.version;
  if(!await app.saveDraft())throw Error('Save not confirmed');
  if(app.editSession()===page&&version===page.version&&status?.isConnected)status.textContent=tr(window.BAMCO_CASES?.saveNow?'saved':'local');
 }catch(error){
  if(app.editSession()===page&&status?.isConnected)status.textContent=['overlap','unavailable'].includes(window.BAMCO_CASES?.saveStatus?.())?'':tr('failed');
 }finally{saving=false;sync()}
}
async function excelLibrary(){if(window.ExcelJS)return window.ExcelJS;if(!library)library=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';s.onload=()=>resolve(window.ExcelJS);s.onerror=()=>{library=null;s.remove();reject(Error('Excel unavailable'))};document.head.append(s)});return library}
const palette=['FFE5F2EB','FFE6EFF9','FFF7EBD9','FFEFE7F7','FFF9E4E8','FFE1F2F3','FFF0F1DA','FFE8E9F7','FFF5E7DC','FFDDEEE3','FFE3EDF2','FFF3E3F1','FFDFE8E0','FFF4EFDC','FFE3E3E3'];
const headerGreen = 'FF216C56';
const headerRow = 2;
const firstDataRow = headerRow + 1;

// Labels specific to the exported workbook. Use the same dictionaries as the
// day form for shared fields, checklist items and the question bank.
const workbookLabels = {
  'امتیازها':['Scores','评分'], 'توضیحات و تصاویر':['Notes and photos','备注与照片'],
  'ردیف':['No.','序号'], 'نمره از ۱۰':['Score out of 10','评分（满分10分）'],
  'تصویر':['Photo','照片'], 'تصویر پیوست':['Attached photo','随附照片'],
  'بخش':['Section','部分'], 'عنوان':['Field','项目'], 'مقدار':['Value','数值或内容'],
  'دسته':['Group','类别'], 'مورد بازرسی':['Inspection item','检查项目'],
  'وضعیت بررسی':['Review status','检查状态'], 'توضیحات دسته':['Group comments','本组备注'],
  '✓ بررسی شده':['✓ Checked','✓ 已检查'], '× بررسی نشده':['× Not checked','× 未检查'],
  'نامشخص':['Unknown','未知'], 'سوخت‌گیری ثبت شده':['Refueling recorded','是否记录加油'],
  'خرابی ثبت شده':['Breakdown recorded','是否记录故障'],
  'افراد حاضر در خودرو':['Vehicle occupants','车内人员'],
  'نام و نام خانوادگی راننده':['Driver’s full name','驾驶员姓名'],
  'جایگاه سوخت':['Fuel station','加油站'],
  'کیلومتر خودرو هنگام سوخت‌گیری':['Odometer at refueling (km)','加油时里程表读数（公里）']
};
function workbookText(value,language) {
  if(language==='fa'||typeof value!=='string'||!value)return value;
  return workbookLabels[value]?.[language==='zh'?1:0] ?? window.BAMCO_I18N.text(value,language);
}

function reportDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const latin = raw.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(latin);
  if (iso && Number(iso[1]) >= 1700) {
    const date = new Date(latin + 'T12:00:00Z');
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
        year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC'
      }).format(date);
    }
  }
  return latin.replace(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/,
    (_,year,month,day) => [year,month.padStart(2,'0'),day.padStart(2,'0')].join('/'))
    .replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit]);
}

function groupByCategory(items) {
  const categories = new Map();
  for (const test of items) {
    if (!categories.has(test.cat)) categories.set(test.cat, new Map());
    const subcategories = categories.get(test.cat);
    if (!subcategories.has(test.sub)) subcategories.set(test.sub, []);
    subcategories.get(test.sub).push(test);
  }
  return Array.from(categories.values()).flatMap(subcategories => Array.from(subcategories.values()).flat());
}

function exportName(data,kind,language) {
  const title = [...String(data.title || '')].map(c =>
    c.charCodeAt(0) < 32 || '/\\:*?"<>|'.includes(c) ? '-' : c
  ).join('').trim() || 'BAMCO';
  if(language==='zh'){
    const {tab,phase,day}=data.context;
    return [title,{drive:'驾驶性能',durability:'耐久性',comprehensive:'综合评估'}[tab],
      phase?'第'+phase+'阶段':day?'第'+day+'天':'',kind==='scores'?'评分':'每日表单']
      .filter(Boolean).join('-')+'.xlsx';
  }
  if(data.context.phase)return title+'-durability-phase-'+data.context.phase+'-'+kind+'.xlsx';
  if(data.context.tab==='comprehensive')return title+'-comprehensive-'+(data.context.day?'day-'+data.context.day+'-':'')+kind+'.xlsx';
  const module = data.context.tab === 'drive' ? 'driveability' : 'durability';
  return title + '-' + module + '-day-' + data.context.day + '-' + kind + '.xlsx';
}

function reportTitle(data,date,language) {
  if(language!=='fa'){
    const zh=language==='zh', {tab,phase,day}=data.context;
    const mode=tab==='drive'?(zh?'驾驶性能':'Drivability'):tab==='comprehensive'?(zh?'车辆综合评估':'Comprehensive vehicle assessment'):(zh?'耐久性':'Durability');
    const section=phase?(zh?'第'+phase+'阶段':'Phase '+phase):day?(zh?'第'+day+'天':'Day '+day):'';
    const when=date?(zh?'伊朗历':'Solar Hijri ')+workbookText(reportDate(date),language):'';
    return [data.title,mode,section,when].filter(Boolean).join(' | ');
  }
  if(data.context.phase)return [data.title,'دوام','فاز '+data.context.phase,reportDate(date)].filter(Boolean).join(' | ');
  if(data.context.tab==='comprehensive')return [data.title,'ارزیابی جامع خودرو',data.context.day?'روز '+data.context.day:'',reportDate(date)].filter(Boolean).join(' | ');
  const moduleName = data.context.tab === 'drive' ? 'قابلیت رانندگی' : 'دوام';
  return [data.title, moduleName, 'روز ' + data.context.day, reportDate(date)].filter(Boolean).join(' | ');
}

function addDailyTable(book, language, name, tableName, headers, widths, rows, colors, redRows) {
  const rtl = language==='fa';
  headers = headers.map(value=>workbookText(value,language));
  const edge = {style:'thin', color:{argb:'FFD2E2DA'}};
  const border = {top:edge, bottom:edge, left:edge, right:edge};
  const fill = color => ({type:'pattern', pattern:'solid', fgColor:{argb:color}});
  const middle = {vertical:'middle', wrapText:true, ...(!rtl && {readingOrder:'ltr'})};
  const centered = {...middle, horizontal:'center'};
  const aligned = {...middle, horizontal:rtl?'right':'left'};

  colors ??= new Map([...new Set(rows.map(row => row[1]))].map((cat,i) => [cat,palette[i % palette.length]]));

  const primary = tableName !== 'DayEvidence';
  const face = {fa:'B Nazanin',en:'Times New Roman',zh:'Microsoft YaHei'}[language];
  const headingFont = size => ({name:face, size, bold:true, color:{argb:'FFFFFFFF'}});
  const ws = book.addWorksheet(workbookText(name,language), {
    views:[{rightToLeft:rtl, state:'frozen', ySplit:headerRow}],
    properties:{defaultRowHeight:34.05}
  });
  ws.columns = widths.map(width => ({width, style:{font:{name:face, size:11}}}));
  ws.mergeCells(1, 1, 1, headers.length);
  const banner = ws.getCell('A1');
  banner.value = book.title;
  banner.font = headingFont(primary ? 14 : 11);
  banner.fill = fill(headerGreen);
  banner.alignment = centered;
  banner.border = primary ? {left:edge, right:edge, top:edge} : border;
  ws.getRow(1).height = 36;

  ws.addTable({
    name:tableName, ref:'A'+headerRow, headerRow:true,
    style:{theme:null, showRowStripes:false}, columns:headers.map(name => ({name, filterButton:true})), rows
  });
  const headings = ws.getRow(headerRow);
  headings.height = rtl ? 31.95 : 44;
  headings.eachCell(cell => {
    cell.font = headingFont(11);
    cell.fill = fill(headerGreen);
    cell.alignment = primary ? centered : aligned;
    cell.border = border;
  });
  rows.forEach((values,i) => {
    const row = ws.getRow(firstDataRow+i);
    const lines = Math.max(...values.map((v,col) => String(v ?? '').split('\n')
      .reduce((n,line) => n + Math.max(1, Math.ceil((rtl?line:line.replace(/\p{Script=Han}/gu,'xx')).length / widths[col])), 0)));
    row.height = Math.min(409, Math.max(54, lines*(rtl?15:19)+6));
    headers.forEach((_,col) => {
      const cell = row.getCell(col+1);
      cell.font = {name:face, size:primary ? 12 : 11, color:{argb:redRows?.[i] ? 'FFFF0000' : 'FF214439'}};
      cell.fill = fill(colors.get(values[1]));
      cell.alignment = primary ? (col === 0 || (tableName === 'DayScores' && col === 4) || (tableName === 'PreDriveChecklist' && col === 3) ? centered : middle) : aligned;
      cell.border = border;
    });
  });
  ws.pageSetup = {orientation:'landscape', paperSize:9, fitToPage:true, fitToWidth:1, fitToHeight:0, printTitlesRow:'1:'+headerRow};
  return ws;
}

async function build(Excel, data, language=lang()) {
  const book = new Excel.Workbook();
  const text = value=>workbookText(value,language);
  const title = await app.dayExportText(data.title,language,'name');
  book.creator = 'BAMCO';
  book.title = reportTitle({...data,title},data.date,language);
  // Group by original keys before rendering localized display values.
  const items = await Promise.all(groupByCategory(data.items).map(async item=>{
    const [name,note]=await Promise.all([
      item.custom||item.id?.startsWith('CUSTOM-')?app.dayExportText(item.name,language):text(item.name),
      app.dayExportText(item.note,language)
    ]);
    return {...item,name,note,cat:text(item.cat),sub:text(item.sub)};
  }));
  const colors = new Map([...new Set(items.map(t => t.cat))].map((cat,i) => [cat,palette[i % palette.length]]));
  const rows = (tests,values) => tests.map((t,i) => [i+1,t.cat || '',t.sub || '',t.name || '',...values(t)]);
  addDailyTable(book, language, 'امتیازها', 'DayScores', ['ردیف','شاخص','زیرشاخص','آزمون','نمره از ۱۰'], [8.88671875,32,38,80,16],
    rows(items,t => [Number(t.score)>=1 && Number(t.score)<=10 ? Number(t.score) : null]), colors, items.map(t=>t.custom));
  const evidence = items.filter(t => t.note || t.photo);
  const attachments = addDailyTable(book, language, 'توضیحات و تصاویر', 'DayEvidence', ['ردیف','شاخص','زیرشاخص','آزمون','یادداشت ارزیاب','تصویر'],
    [8.88671875,32,38,65,80,36], rows(evidence,t => [t.note || '', t.photo ? text('تصویر پیوست') : '']), colors, evidence.map(t=>t.custom));
  evidence.forEach((test,i) => {
    if (!test.photo) return;
    const match = test.photo.match(/^data:image\/(png|jpe?g);base64,/i);
    if (!match) throw Error('Unsupported evidence image');
    const image = book.addImage({base64:test.photo, extension:match[1].toLowerCase()==='png' ? 'png' : 'jpeg'});
    const row = attachments.getRow(firstDataRow+i);
    row.height = Math.max(112.05, row.height);
    attachments.addImage(image, {
      tl:{nativeCol:5, nativeColOff:28800, nativeRow:row.number-1, nativeRowOff:89600},
      // Two-cell anchors support editAs and keep the 200 × 135 px image attached to this row.
      br:{nativeCol:5, nativeColOff:28800+200*9525, nativeRow:row.number-1, nativeRowOff:89600+135*9525},
      editAs:'oneCell'
    });
  });
  window.BAMCO_EXCEL_FONTS.apply(book,language);
  return new Blob([await book.xlsx.writeBuffer()], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function addFormSheets(book, language, source, fillStatus = source.refueled) {
  const text = value=>workbookText(value,language);
  const values = {...source};
  const comments = {...source.preDrive?.comments};
  const fieldsToTranslate = ['driver','fuelStation','breakdownCause','correctiveAction','otherNotes'];
  if(Object.hasOwn(source,'origin'))fieldsToTranslate.push('origin','destination');
  await Promise.all([
    ...fieldsToTranslate.map(async key=>{
      const kind=['driver','fuelStation','origin','destination'].includes(key)?'name':'note';
      values[key]=await app.dayExportText(source[key],language,kind);
    }),
    ...Object.keys(comments).map(async key=>{comments[key]=await app.dayExportText(comments[key],language)})
  ]);
  const passengers = await Promise.all(source.passengers.map(name=>app.dayExportText(name,language,'name')));
  const rows = [];
  const fuelAnswer = text(fillStatus == null ? 'نامشخص' : fillStatus ? 'بله' : 'خیر');
  const fields = [
    ['زمان و پیمایش',[['تاریخ شمسی',text(reportDate(values.date))],['ساعت شروع پیمایش',text(values.startTime)],['ساعت پایان پیمایش',text(values.endTime)],['کیلومتر شروع پیمایش',values.startKm],['کیلومتر پایان پیمایش',values.endKm],['کیلومتر طی‌شده',values.distanceKm]]],
    ...(Object.hasOwn(values,'origin')?[['مسیر پیمایش',[['مبدا',values.origin],['مقصد',values.destination],['نوع جاده',text(({urban:'شهری',rural:'برون‌شهری',hot:'گرمسیری',mountain:'کوهستانی',offroad:'خارج‌جاده / خاکی'})[values.roadType]||'')]]]]:[]),
    ['افراد حاضر در خودرو',[['نام و نام خانوادگی راننده',values.driver],['سرنشینان',passengers.join({fa:'، ',en:', ',zh:'、'}[language])]]],
    ['شرایط محیطی',[['دمای هوا (درجه سانتی‌گراد)',values.temperature],['نوع آب‌وهوا',text(values.weather)]]],
    ['سوخت‌گیری',[['سوخت‌گیری ثبت شده',fuelAnswer],['نوع بنزین',text(values.fuelType)],['جایگاه سوخت',values.fuelStation],['لیتر بنزین زده‌شده',values.fuelLiters],['کیلومتر خودرو هنگام سوخت‌گیری',values.fuelOdometer]]],
    ['خرابی خودرو',[['خرابی ثبت شده',text(values.breakdown?'بله':'خیر')],['علت خرابی',values.breakdownCause],['اقدام اصلاحی صورت‌گرفته',values.correctiveAction],['ساعت رخداد',text(values.breakdownTime)]]],
    ['توضیحات',[['سایر توضیحات',values.otherNotes]]]
  ];
  for (const [category,entries] of fields) for (const [field,value] of entries) {
    rows.push([rows.length+1,text(category),text(field),value ?? '']);
  }
  const checklist = [];
  for (const group of values.preDrive?window.BAMCO_PRE_DRIVE:[]) {
    group.items.forEach((item,i) => {
      const checked = values.preDrive.reviewed[item.key] === true;
      checklist.push([checklist.length+1,text(group.title),text(item.title),text(checked ? '✓ بررسی شده' : '× بررسی نشده'),!i ? comments[group.id] || '' : '']);
    });
  }
  addDailyTable(book, language, 'فرم روزانه', 'DailyForm', ['ردیف','بخش','عنوان','مقدار'], [8.88671875,32,48,70], rows);
  if(values.preDrive)addDailyTable(book, language, 'چک‌لیست پیش از پیمایش', 'PreDriveChecklist', ['ردیف','دسته','مورد بازرسی','وضعیت بررسی','توضیحات دسته'], [8.88671875,44,80,22,54], checklist);
}

async function downloadForm() {
  const language = lang();
  const data = app.currentDayForm?.();
  if (!data || this.disabled) return;
  this.disabled = true;
  try {
    const Excel = await excelLibrary();
    const book = new Excel.Workbook();
    const title = await app.dayExportText(data.title,language,'name');
    book.creator = 'BAMCO';
    book.title = reportTitle({...data,title},data.values.date,language);
    await addFormSheets(book,language,data.values,data.fillStatus);
    window.BAMCO_EXCEL_FONTS.apply(book,language);
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const blob = new Blob([await book.xlsx.writeBuffer()], {type:mime});
    app.exportFile(blob, exportName({...data,title},'daily-form',language), mime);
  } catch(error) {
    console.error('Daily form Excel failed', error?.message);
    window.alert(tr('exportFailed'));
  } finally {
    this.disabled = false;
  }
}

async function download(){
  if(exporting)return;
  const data=collect(),language=lang();
  if(!data)return;
  exporting=true;sync();
  try{
    await app.waitForImages?.();
    const latest=collect();
    if(latest?.context.key!==data.context.key)throw Error('Page changed');
    const Excel=await excelLibrary();
    const blob=await build(Excel,latest,language);
    const filename=exportName(latest,'scores',language);
    app.exportFile(blob,filename,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }catch(error){
    console.error('Day Excel failed',error?.message);
    window.alert(tr('exportFailed'));
  }finally{exporting=false;sync()}
}
$('dayFormExcel').addEventListener('click',downloadForm);
document.addEventListener('bamco:render',sync);new MutationObserver(sync).observe($('questionsPanel'),{childList:true});new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});window.BAMCO_DAY_SCORES={collect,build,save};sync();
})();
