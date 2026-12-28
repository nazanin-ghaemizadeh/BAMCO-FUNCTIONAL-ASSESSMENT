(() => {
'use strict';
const portal=window.BAMCO_PORTAL;
// Keep reviewed bank text separate from the editable record and API payload.
const reviewed=new Map();
const source=value=>(window.BAMCO_PLAIN_HEH?.(value)??String(value??'')).trim();
const translation=(value,language)=>language==='fa'?null:reviewed.get(source(value))?.[language]??null;
const local=(value,language)=>language==='fa'?value:translation(value,language)??window.BAMCO_I18N?.text?.(value,language)??value;
document.addEventListener('bamco:session-expired',()=>reviewed.clear());
const rpc=async(operation,args={})=>{
 const {data,error}=await portal.rpc('bamco_banks',{operation,args});if(error)throw error;
 for(const row of Array.isArray(data)?data:[data]){
  for(const [text,en,zh] of row?.reviewedTexts||[])reviewed.set(source(text),{en,zh});
 }
 return data;
};
const routes={urban:['شهری','Urban','城市'],rural:['برون‌شهری','Interurban','城际'],hot:['گرمسیری','Hot climate','高温'],mountain:['کوهستانی','Mountain','山区'],offroad:['خارج‌جاده / خاکی','Off-road','越野']};
const purposes={improvement:['تحلیل بهبود','Improvement analysis','改进分析'],expert_opinion:['تحلیل نظر خبره','Expert opinion analysis','专家意见分析']};
const purposeOf=row=>row.definition.purpose||'improvement';
const words={routes:['بانک مسیرها','Route bank','路线库'],prompts:['بانک پرامپت‌ها','Prompt bank','提示词库'],back:['بازگشت','Back','返回'],createRoute:['تعریف مسیر جدید','Add route','新增路线'],createPrompt:['تعریف پرامپت جدید','Add prompt','新增提示词'],edit:['ویرایش','Edit','编辑'],save:['ذخیره','Save','保存'],cancel:['انصراف','Cancel','取消'],close:['بستن','Close','关闭'],all:['همه','All','全部'],active:['فعال','Active','启用'],inactive:['غیرفعال','Inactive','停用'],activate:['فعال‌سازی','Activate','启用'],deactivate:['غیرفعال‌سازی','Deactivate','停用'],status:['وضعیت','Status','状态'],search:['جست‌وجو','Search','搜索'],name:['نام مسیر','Route name','路线名称'],title:['عنوان پرامپت','Prompt title','提示词标题'],origin:['مبدأ','Origin','起点'],destination:['مقصد','Destination','终点'],kind:['نوع مسیر','Route type','路线类型'],km:['مسافت مرجع (کیلومتر)','Reference distance (km)','参考距离（公里）'],notes:['مسیر عبوری و توضیحات','Waypoints and notes','途经地点及备注'],bidirectional:['قابل استفاده در هر دو جهت','Available in both directions','可双向使用'],content:['متن پرامپت','Prompt text','提示词内容'],purpose:['نوع پرامپت','Prompt type','提示词类型'],previous:['قبلی','Previous','上一页'],next:['بعدی','Next','下一页'],retry:['تلاش مجدد','Retry','重试'],loading:['در حال دریافت اطلاعات…','Loading…','加载中…'],error:['دریافت یا ذخیره اطلاعات انجام نشد. دوباره تلاش کنید.','Could not load or save. Please retry.','无法加载或保存，请重试。'],conflict:['این مورد هم‌زمان تغییر کرده است. پنجره را ببندید و پس از تازه‌سازی دوباره ویرایش کنید.','This item changed in another session. Close and refresh before editing again.','此项已在其他会话中更改，请关闭并刷新后重试。'],refresh:['تازه‌سازی','Refresh','刷新'],empty:['موردی یافت نشد.','No matching items.','未找到匹配项。'],saved:['تغییرات ذخیره شد.','Changes saved.','更改已保存。'],routeHint:['مسیرهای فعال در برنامه آزمون دوام قابل انتخاب‌اند. برنامه قابلیت رانندگی ثابت است.','Active routes are available for durability planning. The drivability schedule is fixed.','启用的路线可用于耐久性计划；驾驶性能路线固定。'],promptHint:['متن هر تحلیل فقط از پرامپت فعال همان نوع دریافت می‌شود. مدیریت متن از همین بانک انجام می‌شود.','Each analysis uses the active prompt of its type. Manage the text in this bank.','每种分析使用该类型的启用提示词。请在此库管理文本。'],promptRule:['خروجی تحلیل در قالب پنج پیشنهاد فنی سامانه نمایش داده می‌شود.','Analysis is displayed as five structured technical recommendations.','分析将显示为五条结构化技术建议。'],noActive:['پرامپت فعالی انتخاب نشده است. برای تحلیل هوش مصنوعی، یک پرامپت را فعال کنید.','Activate a prompt to enable AI analysis.','请启用一个提示词以使用AI分析。'],read:['مشاهده متن','Read prompt','查看内容'],activeUse:['استفاده برای تحلیل هوش مصنوعی','Use for AI analysis','用于AI分析'],count:['مورد','items','项'],optional:['اختیاری','Optional','可选']};
Object.assign(words,{remove:['حذف','Delete','删除'],removeTitle:['حذف مسیر','Delete route','删除路线'],removeQuestion:['این مسیر از بانک مسیرها حذف شود؟','Delete this route from the route bank?','要从路线库中删除此路线吗？'],removed:['مسیر حذف شد.','Route deleted.','路线已删除。'],showMap:['نمایش نقشه','Show map','显示地图'],hideMap:['بستن نقشه','Hide map','关闭地图'],excel:['دانلود اکسل مسیرها','Download routes Excel','下载路线Excel'],exporting:['در حال آماده‌سازی اکسل…','Preparing Excel…','正在生成Excel…'],exportError:['خروجی اکسل آماده نشد. دوباره تلاش کنید.','Excel export failed. Please retry.','导出失败，请重试。'],mapError:['نقشه بارگیری نشد. دوباره تلاش کنید.','Could not load the map. Please retry.','无法加载地图，请重试。']});
Object.assign(words,{
 calculateKm:['محاسبه مسافت','Calculate distance','计算距离'],calculatingKm:['در حال محاسبه مسافت جاده‌ای…','Calculating road distance…','正在计算道路距离…'],
 calculatedKm:['مسافت جاده‌ای محاسبه شد؛ برای مسیر آزمون قابل اصلاح است.','Road distance calculated; you can adjust it for the test route.','已计算道路距离，可按测试路线调整。'],
 manualKm:['مسافت دستی حفظ می‌شود.','The manually entered distance will be kept.','保留手动输入的距离。'],
 sameCity:['برای مسیر داخل یک شهر، پیمایش را دستی وارد کن.','For a route within one city, enter the mileage manually.','市内路线请手动输入里程。'],
 unknownCity:['شهر پیدا نشد؛ نام دقیق شهر را وارد کن.','City not found; enter the exact city name.','未找到城市，请输入准确名称。'],
 ambiguousCity:['چند مکان هم‌نام پیدا شد؛ نام شهر را همراه استان وارد کن.','Several places share this name; include the province.','存在同名地点，请添加省名。'],
 duplicateRoute:['این مسیر یا جهت برگشت آن قبلا ثبت شده است؛ همان کارت را ویرایش کن.','This route or its reverse already exists; edit its existing card.','该路线或反向路线已存在，请编辑原路线。'],
 distanceUnavailable:['محاسبه مسافت ممکن نشد؛ دوباره محاسبه کن یا مقدار را دستی وارد کن.','Distance could not be calculated; retry or enter it manually.','无法计算距离，请重试或手动输入。'],
 missingCities:['مبدا و مقصد را وارد کن.','Enter the origin and destination.','请输入起点和终点。'],
 invalidKm:['مسافت باید عددی بیشتر از صفر و حداکثر ۲۰۰٬۰۰۰ کیلومتر باشد.','Distance must be greater than zero and at most 200,000 km.','距离必须大于零且不超过200,000公里。']
});
Object.assign(words,{
 promptKicker:['مدیریت متن تحلیل‌ها','Analysis instructions','分析指令管理'],
 promptIntro:['متن هر تحلیل را اینجا تنظیم کنید؛ داشبورد از همین پرامپت‌ها استفاده می‌کند.','Shape each analysis here. The dashboard uses these prompts.','在此调整每种分析的指令，仪表板将使用这些提示词。'],
 promptSearch:['جست‌وجو در عنوان یا متن پرامپت…','Search prompt titles or text…','搜索提示词标题或内容…'],
 activePrompts:['پرامپت فعال','active prompts','个启用提示词'],
 analysisTypes:['نوع تحلیل','analysis types','种分析类型'],
 promptPreview:['نگاهی به متن','Text preview','文本预览'],
 promptEditor:['ویرایش پرامپت','Edit prompt','编辑提示词'],
 promptEditorHint:['متن را همین‌جا تنظیم کنید؛ در تحلیل بعدی استفاده می‌شود.','Edit the text here. It will be used in the next analysis.','在此编辑文本，下次分析时将使用此内容。'],
 promptChars:['نویسه','characters','字符']
});
const purposeDescriptions={
 improvement:['از نتایج آزمون تا پیشنهادهای فنی برای بهبود خودرو.','Turn test findings into technical recommendations.','将测试结果转化为车辆改进建议。'],
 expert_opinion:['تطبیق نظر نهایی خبره با شواهد و نمرات ثبت‌شده.','Compare the expert’s final opinion with recorded evidence.','将专家最终意见与记录的证据和评分进行比较。']
};
function promptArt(purpose){
 const wrap=el('span','','pb-art');wrap.setAttribute('aria-hidden','true');
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
 svg.setAttribute('viewBox','0 0 160 128');svg.setAttribute('focusable','false');
 const path='./assets/weighting-sections.svg';use.setAttribute('href',(window.BAMCO_RELEASE?.asset(path)||path)+'#'+(purpose==='expert_opinion'?'forms':'results'));
 svg.append(use);wrap.append(svg);return wrap;
}
function promptActionIcon(name){
 const span=el('span','','pb-action-icon');span.setAttribute('aria-hidden','true');
 const paths={edit:'M15 5l4 4M4 20l5-1L20 8a3 3 0 0 0-4-4L5 15z',power:'M12 3v9M6 6a9 9 0 1 0 12 0',refresh:'M20 11a8 8 0 1 0-2 7M20 4v7h-7',plus:'M12 5v14M5 12h14',back:'M5 12h14M12 5l7 7-7 7'};
 span.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';return span;
}
const kmNumber=v=>Number(String(v).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[,٬]/g,'').replace('٫','.'));
let toolsLoad;
function loadTools(){if(window.BAMCO_ROUTE_BANK_TOOLS)return Promise.resolve(window.BAMCO_ROUTE_BANK_TOOLS);return toolsLoad??=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=window.BAMCO_RELEASE?.asset('./route-bank-tools.js')||'./route-bank-tools.js';s.onload=()=>resolve(window.BAMCO_ROUTE_BANK_TOOLS);s.onerror=()=>{s.remove();toolsLoad=null;reject(Error('tools'))};document.head.append(s)})}
const el=(tag,text='',className='')=>{const e=document.createElement(tag);e.textContent=text;e.className=className;return e};
const editable=()=>portal.user?.admin||portal.can('setup');
const icon=(kind)=>kind==='routes'?'<path d="m4 5 5-2 6 2 5-2v16l-5 2-6-2-5 2Z"/><path d="M9 3v16m6-14v16"/>':'<rect x="4" y="4" width="16" height="17" rx="3"/><path d="M8 9h8m-8 4h8m-8 4h4M16 1v5m-2-2h4"/>';
const symbol=kind=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icon(kind)+'</svg>';
async function loadRoutes(){const records=await rpc('list',{kind:'routes'});if(!Array.isArray(records))throw Error('routes');window.BAMCO_DATA.roadCatalog=records.filter(r=>r.definition.active).map(r=>({id:r.id,...r.definition}));return records}
async function activePrompt(purpose='improvement'){if(!Object.hasOwn(purposes,purpose))throw Error('invalid_prompt_type');const row=await rpc('active_prompt',{purpose});if(!row?.id||!row?.definition?.content)throw Error('no_active_prompt');return row}
function promptText(row,language='fa'){return window.BAMCO_REVIEW_CONTRACT.composePrompt(row.definition.content,language)}
function routeCard(row,{language='fa',popup=false}={}){
 const li={fa:0,en:1,zh:2}[language]??0,t=k=>words[k]?.[li]||k,number=n=>new Intl.NumberFormat(language==='fa'?'fa-IR':language).format(n);
 const d=row.definition,routeKind=Object.hasOwn(routes,d.routeId)?d.routeId:'rural';
 const card=el('article','','bank-card bank-route-card'+(d.active?'':' is-inactive')),top=el('div','','bank-card-top'),mark=el('span','','bank-route-illustration');
 card.dataset.route=routeKind;mark.setAttribute('aria-hidden','true');
 mark.innerHTML='<svg viewBox="0 0 96 96"><use href="./assets/route-types.svg?v=06b7be2620213e0f#'+routeKind+'"></use></svg>';
 const identity=el('div','','bank-route-identity'),meta=el('div','','bank-route-meta');
 meta.append(el('span',routes[routeKind][li],'bank-type'));
 if(d.km)meta.append(el('span',number(d.km)+' '+(li===0?'کیلومتر':li===1?'km':'公里'),'bank-distance'));
 identity.append(mark,meta);top.append(identity,el('span',t(d.active?'active':'inactive'),'bank-badge'+(d.active?' active':'')));
 card.append(top,el('h2',local(d.name||d.title,language)));
 const journey=el('div','','bank-journey');for(const k of ['origin','destination']){const part=el('div');part.append(el('small',t(k)),el('strong',local(d[k],language)));journey.append(part)}card.append(journey);
 if(d.notes&&!popup){const notes=el('p',translation(d.notes,language)??d.notes,'bank-notes');notes.dataset.translateExact='';card.append(notes);}
 return card;
}
function mount(host,{kind,language='fa',home}){
 const li={fa:0,en:1,zh:2}[language]??0,t=k=>words[k]?.[li]||k,number=n=>new Intl.NumberFormat(language==='fa'?'fa-IR':language).format(n);
 let records=[],query='',type='',status='',page=0,busy=false;
 const mapKinds=new Set(Object.keys(routes));let mapOpen=false,mapDispose=null,mapGeneration=0,mapSignature='',exportBusy=false;
 const mapPanel=el('section','','bank-map-panel');mapPanel.id='bank-route-map';mapPanel.hidden=true;
 const resetFilter=()=>{page=0;draw()};
 host.className='catalog-bank catalog-bank-'+kind;
 const header=el('header','','qb-header'),heading=el('h1',t(kind),'gate-title');header.append(heading);
 const divider=el('div','','welcome-divider');divider.innerHTML='<i></i><i></i><i></i>';divider.setAttribute('aria-hidden','true');header.append(divider);
 const button=(key,fn,primary=false)=>{const b=el('button',t(key),'assessment-action'+(primary?' qb-primary':''));b.type='button';b.onclick=fn;return b};
 const bar=el('div','','assessment-page-toolbar');bar.append(button('back',home));if(editable()){const b=button(kind==='routes'?'createRoute':'createPrompt',()=>edit(),true);b.classList.add('bank-add');bar.append(b)}
 let mapButton,excelButton;
 if(kind==='routes'){
  mapButton=button('showMap',()=>{mapOpen=!mapOpen;draw()});mapButton.setAttribute('aria-controls',mapPanel.id);mapButton.setAttribute('aria-expanded','false');
  excelButton=button('excel',exportRoutes);excelButton.classList.add('bank-excel');excelButton.title=t('excel');excelButton.setAttribute('aria-label',t('excel'));excelButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10l4 4v14H7zM17 3v5h4M3 8h11v11H3zM6 11l5 5m0-5-5 5"/></svg>';bar.append(mapButton,excelButton);
 }header.append(bar);
 let promptActiveCount,purposeNav;
 if(kind==='prompts'){
  header.classList.add('pb-header');bar.classList.add('pb-toolbar');
  bar.firstElementChild.prepend(promptActionIcon('back'));if(bar.querySelector('.bank-add'))bar.querySelector('.bank-add').prepend(promptActionIcon('plus'));
  const hero=el('section','','pb-hero'),copy=el('div','','pb-hero-copy'),art=el('div','','pb-hero-art');
  const stats=el('div','','pb-hero-stats');promptActiveCount=el('strong','—');
  const count=el('span');count.append(promptActiveCount,' '+t('activePrompts'));const types=el('span');types.append(el('strong',number(2)),' '+t('analysisTypes'));stats.append(count,types);
  copy.append(el('span',t('promptKicker'),'pb-eyebrow'),heading,el('p',t('promptIntro'),'pb-intro'),stats);
  art.append(promptArt('improvement'),promptArt('expert_opinion'));hero.append(copy,art);header.replaceChildren(bar,hero);
 }
 const filters=el('div','','bank-filters');
 const field=(label,control)=>{const l=el('label',t(label));l.append(control);return l};
 const search=el('input');search.type='search';search.setAttribute('aria-label',t('search'));search.oninput=()=>{query=search.value.trim().toLocaleLowerCase();resetFilter()};if(kind==='prompts')search.placeholder=t('promptSearch');filters.append(field('search',search));
 function select(label,options,change){const s=el('select');s.append(new Option(t('all'),''));for(const [key,name] of options)s.append(new Option(name,key));s.onchange=()=>{change(s.value);resetFilter()};filters.append(field(label,s));}
 if(kind==='routes')select('kind',Object.entries(routes).map(([k,v])=>[k,v[li]]),v=>type=v);
 else{
  purposeNav=el('div','','pb-purpose-nav');purposeNav.setAttribute('role','group');purposeNav.setAttribute('aria-label',t('purpose'));
  for(const [key,label] of [['',t('all')],...Object.entries(purposes).map(([k,v])=>[k,v[li]])]){
   const tab=el('button','','pb-purpose-tab');tab.type='button';tab.dataset.promptKind=key;
   const count=el('span','','pb-tab-count');tab.append(el('span',label),count);tab.onclick=()=>{type=key;resetFilter()};purposeNav.append(tab);
  }
  filters.prepend(purposeNav);
 }
 select('status',[['active',t('active')],['inactive',t('inactive')]],v=>status=v);
 const refresh=button('refresh',()=>reload());filters.append(refresh);
 if(kind==='prompts'){refresh.classList.add('pb-refresh');refresh.title=t('refresh');refresh.setAttribute('aria-label',t('refresh'));refresh.replaceChildren(promptActionIcon('refresh'));}

 const message=el('p','','qb-status');message.setAttribute('role','status');const results=el('div','','bank-results');
 host.replaceChildren(header,filters,message,...(kind==='routes'?[mapPanel]:[]),results);window.BAMCO_DROPDOWNS?.(host);
 async function reload(note=''){message.textContent=t('loading');try{const data=await rpc('list',{kind});if(!Array.isArray(data))throw Error('invalid');records=data;message.textContent=note;draw()}catch{message.textContent=t('error');results.replaceChildren(button('retry',()=>reload()))}}
 async function toggle(row){if(busy)return;busy=true;try{const saved=await rpc('toggle',{kind,id:row.id,revision:row.revision,active:!row.definition.active});if(saved?.conflict)throw Error('conflict');await reload(t('saved'))}catch(e){message.textContent=t(e.message==='conflict'?'conflict':'error')}finally{busy=false}}
 const searchText=window.BAMCO_I18N?.searchable || (values=>values.join(' '));
 function filtered({mapTypes=true}={}){return records.filter(r=>{const d=r.definition;return (!query||searchText([d.name,d.title,d.origin,d.destination,d.notes,d.content,translation(d.notes,language),translation(d.title,language),translation(d.content,language),...(kind==='prompts'?purposes[purposeOf(r)]||[]:[])]).toLocaleLowerCase().includes(query))&&(!type||type===(kind==='prompts'?purposeOf(r):d.routeId))&&(!status||(status==='active')===d.active)&&(kind!=='routes'||!mapOpen||!mapTypes||mapKinds.has(d.routeId))}).sort((a,b)=>Number(b.definition.active)-Number(a.definition.active)||(a.definition.importOrder??Infinity)-(b.definition.importOrder??Infinity)||String(b.updated_at||'').localeCompare(String(a.updated_at||'')))}
 function chosen(){return filtered()}
 async function exportRoutes(){
  const rows=chosen(),selected=false;if(exportBusy||!rows.length)return;exportBusy=true;excelButton.disabled=true;message.textContent=t('exporting');
  try{const tools=await loadTools();await tools.downloadExcel(rows,{language,selected});message.textContent=''}catch{message.textContent=t('exportError')}finally{exportBusy=false;if(host.isConnected)excelButton.disabled=!chosen().length}
 }
 function refreshMap(){
  if(kind!=='routes')return;mapPanel.hidden=!mapOpen;mapButton.textContent=t(mapOpen?'hideMap':'showMap');mapButton.setAttribute('aria-expanded',String(mapOpen));
  const rows=filtered({mapTypes:false}),signature=mapOpen?JSON.stringify(rows.map(r=>[r.id,r.revision])):'';if(signature===mapSignature)return;mapSignature=signature;const token=++mapGeneration;mapDispose?.();mapDispose=null;
  if(!mapOpen)return;mapPanel.textContent=t('loading');loadTools().then(tools=>{if(token===mapGeneration&&host.isConnected)mapDispose=tools.mountMap(mapPanel,rows,{language,enabledTypes:mapKinds,renderCard:row=>makeCard(row,true),onTypesChange:()=>{page=0;draw()}})}).catch(()=>{if(token===mapGeneration){mapSignature='';mapPanel.replaceChildren(el('p',t('mapError')),button('retry',refreshMap))}});
 }
 const unmount=new MutationObserver(()=>{if(!host.isConnected){mapGeneration++;mapDispose?.();unmount.disconnect()}});unmount.observe(host.parentNode||document.body,{childList:true});
 function draw(){
  const sorted=filtered();
  page=Math.min(page,Math.max(0,Math.ceil(sorted.length/12)-1));
  results.replaceChildren();if(kind==='prompts'){
   promptActiveCount.textContent=number(records.filter(r=>r.definition.active).length);
   for(const tab of purposeNav.children){const key=tab.dataset.promptKind;tab.setAttribute('aria-pressed',String(type===key));tab.querySelector('.pb-tab-count').textContent=number(records.filter(r=>!key||purposeOf(r)===key).length)}
   results.append(el('p',number(sorted.length)+' '+t('count'),'qb-count'));
  }
  if(kind==='routes'){excelButton.disabled=exportBusy||!chosen().length;refreshMap()}
  if(kind==='prompts')for(const [purpose,names] of Object.entries(purposes))if((!type||type===purpose)&&!records.some(r=>r.definition.active&&purposeOf(r)===purpose))results.append(el('p',names[li]+' — '+t('noActive'),'bank-empty'));
  const grid=el('div','','bank-grid');results.append(grid);
  for(const row of sorted.slice(page*12,page*12+12))grid.append(makeCard(row));
  if(!sorted.length)grid.append(el('p',t('empty'),'bank-empty'));
  if(sorted.length>12){const nav=el('nav','','bank-pager'),prev=button('previous',()=>{page--;draw()}),next=button('next',()=>{page++;draw()});prev.disabled=page===0;next.disabled=(page+1)*12>=sorted.length;nav.append(prev,el('span',number(page+1)+' / '+number(Math.ceil(sorted.length/12))),next);results.append(nav)}
 }
 function makeCard(row,popup=false){
   const d=row.definition;let card;
   if(kind==='routes')card=routeCard(row,{language,popup});
   else{
    const purpose=purposeOf(row);card=el('article','','bank-card pb-card'+(d.active?'':' is-inactive'));card.dataset.purpose=purpose;
    const top=el('div','','bank-card-top');top.append(promptArt(purpose),el('span',t(d.active?'active':'inactive'),'bank-badge'+(d.active?' active':'')));
    const identity=el('div','','pb-card-identity');identity.append(el('span',(purposes[purpose]||purposes.improvement)[li],'bank-type bank-prompt-purpose'),el('h2',translation(d.title,language)??d.title),el('p',(purposeDescriptions[purpose]||purposeDescriptions.improvement)[li],'pb-card-description'));
    const preview=el('div','','pb-preview');let excerpt=String(translation(d.content,language)??d.content??'').replace(/\s+/g,' ').trim();if(excerpt.length>210)excerpt=excerpt.slice(0,210)+'…';
    preview.append(el('span',t('promptPreview'),'pb-preview-label'),el('p',excerpt));card.append(top,identity,preview);
   }
   if(popup)return card;
   const footer=el('footer','','bank-actions');if(kind==='routes')footer.append(button('showMap',()=>showRoute(row)));if(editable()){
    const editButton=button('edit',()=>edit(row)),toggleButton=button(d.active?'deactivate':'activate',()=>toggle(row),!d.active);
    if(kind==='prompts'){editButton.classList.add('pb-edit');toggleButton.classList.add('pb-toggle');editButton.prepend(promptActionIcon('edit'));toggleButton.prepend(promptActionIcon('power'));}
    footer.append(editButton,toggleButton);
   }else if(kind==='prompts')footer.append(button('read',()=>readPrompt(row)));if(kind==='routes'&&editable()){const remove=button('remove',()=>removeRoute(row));remove.classList.add('bank-delete');footer.append(remove)}card.append(footer);return card;
 }
 function readPrompt(row){
  const dialog=el('dialog','','portal-dialog bank-dialog pb-dialog pb-reader'),head=el('div','','portal-dialog-head'),heading=el('div','','portal-heading'),title=el('h2',translation(row.definition.title,language)??row.definition.title),close=button('close',()=>dialog.close()),body=el('div','','portal-dialog-body');
  dialog.dataset.purpose=purposeOf(row);title.id='bank-reader-title';dialog.setAttribute('aria-labelledby',title.id);heading.append(promptArt(purposeOf(row)),title);close.className='portal-dialog-close';close.textContent='×';close.setAttribute('aria-label',t('close'));head.append(heading,close);
  body.append(el('div',translation(row.definition.content,language)??row.definition.content,'pb-reader-text'));dialog.append(head,body);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();close.focus();
 }
 function showRoute(row){
  const dialog=el('dialog','','portal-dialog bank-dialog'),head=el('div','','portal-dialog-head'),heading=el('h2',row.definition.name,'portal-heading'),body=el('div','','portal-dialog-body'),close=button('close',()=>dialog.close());heading.id='bank-map-title';dialog.setAttribute('aria-labelledby',heading.id);close.className='portal-dialog-close';close.textContent='×';close.setAttribute('aria-label',t('close'));head.append(heading,close);dialog.append(head,body);document.body.append(dialog);dialog.showModal();let dispose;
  loadTools().then(tools=>{if(dialog.open)dispose=tools.mountRoute(body,row.definition,{language,showDetails:false})}).catch(()=>{body.textContent=t('mapError')});dialog.addEventListener('close',()=>{dispose?.();dialog.remove()},{once:true});
 }
 function removeRoute(row){
  if(!editable()||busy||kind!=='routes')return;
  const dialog=el('dialog','','portal-dialog bank-dialog bank-delete-dialog'),head=el('div','','portal-dialog-head'),heading=el('h2',t('removeTitle')),title=el('div','','portal-heading');heading.id='bank-delete-title';dialog.setAttribute('aria-labelledby',heading.id);title.append(heading);head.append(title);
  const body=el('div','','portal-dialog-body'),question=el('p',t('removeQuestion')),name=el('strong',row.definition.name,'bank-delete-name'),notice=el('p','','qb-status'),actions=el('div','','portal-actions'),cancel=button('cancel',()=>dialog.close()),remove=button('remove',submit);
  cancel.className='portal-secondary';remove.className='portal-secondary bank-delete';notice.setAttribute('role','alert');actions.append(remove,cancel);body.append(question,name,notice,actions);dialog.append(head,body);document.body.append(dialog);
  let removing=false;dialog.oncancel=e=>{if(removing)e.preventDefault()};dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();cancel.focus();
  async function submit(){if(removing||busy)return;removing=busy=true;remove.disabled=cancel.disabled=true;notice.textContent=t('loading');try{const result=await rpc('delete',{kind,id:row.id,revision:row.revision});if(result?.conflict)throw Error('conflict');if(result?.deleted!==true)throw Error('error');dialog.close();if(host.isConnected)await reload(t('removed'))}catch(err){notice.textContent=t(['conflict','duplicateRoute'].includes(err.message)?err.message:'error')}finally{removing=busy=false;remove.disabled=cancel.disabled=false}}
 }
 function edit(existing){
  if(!editable())return;
  const d=existing?.definition||{active:kind==='routes',bidirectional:true,routeId:'urban'},dialog=el('dialog','','portal-dialog bank-dialog'),head=el('div','','portal-dialog-head'),title=el('h2',t(existing?'edit':kind==='routes'?'createRoute':'createPrompt'));title.id='bank-editor-title';dialog.setAttribute('aria-labelledby',title.id);
  const heading=el('div','','portal-heading');heading.innerHTML=symbol(kind);heading.append(title);const close=button('close',()=>dialog.close());close.className='portal-dialog-close';close.textContent='×';close.setAttribute('aria-label',t('close'));head.append(heading,close);
  const form=el('form','','portal-dialog-body'),fields=el('fieldset','','portal-section bank-fields'),controls={};
  if(kind==='prompts'){
   dialog.classList.add('pb-dialog');dialog.dataset.purpose=d.purpose||'improvement';title.textContent=t(existing?'promptEditor':'createPrompt');
   const titleBlock=el('div','','pb-editor-title');titleBlock.append(title,el('p',t('promptEditorHint')));heading.replaceChildren(promptArt(dialog.dataset.purpose),titleBlock);
  }
  function input(key,tag='input',wide=false){const c=el(tag);c.name=key;c.value=d[key]??'';c.maxLength=key==='content'?16000:key==='notes'?3000:160;c.required=!['notes','km'].includes(key);if(tag==='textarea')c.rows=key==='content'?12:3;const l=field(key,c);if(wide)l.classList.add('bank-wide');fields.append(l);controls[key]=c;return c}
  function checkbox(key,label=key){const l=el('label','','bank-check bank-wide'),c=el('input');c.type='checkbox';c.name=key;c.checked=!!d[key];l.append(c,el('span',t(label)));fields.append(l);controls[key]=c;}
  if(kind==='routes'){
   const routeName=input('name','input',true);routeName.readOnly=true;input('origin');input('destination');
   const syncRouteName=()=>{const origin=controls.origin.value.trim(),destination=controls.destination.value.trim();routeName.value=origin&&destination?origin+' — '+destination:''};
   for(const key of ['origin','destination'])for(const event of ['input','change'])controls[key].addEventListener(event,syncRouteName);
   if(!existing)syncRouteName();
   const s=el('select');s.name='routeId';for(const [k,v]of Object.entries(routes))s.append(new Option(v[li],k));s.value=d.routeId;controls.routeId=s;fields.append(field('kind',s));const km=input('km');km.type='text';km.inputMode='decimal';km.classList.add('bank-km-input');km.value=d.km==null?'':number(d.km);km.placeholder=t('optional');input('notes','textarea',true);checkbox('bidirectional');checkbox('active');
  }else{
   const purpose=el('select');purpose.name='purpose';for(const [key,names] of Object.entries(purposes))purpose.append(new Option(names[li],key));purpose.value=d.purpose||'improvement';controls.purpose=purpose;fields.append(field('purpose',purpose));
   input('title');const content=input('content','textarea',true);content.closest('label').classList.add('pb-editor-content');
   const counter=el('small','','pb-editor-count');content.after(counter);const countText=()=>{counter.textContent=number(content.value.length)+' / '+number(16000)+' '+t('promptChars')};content.addEventListener('input',countText);countText();checkbox('active','activeUse');
   const hint=el('p','','bank-wide bank-hint');fields.append(hint);
   const updateHint=()=>{dialog.dataset.purpose=purpose.value;const art=heading.querySelector('.pb-art');if(art)art.replaceWith(promptArt(purpose.value));hint.textContent=purpose.value==='improvement'?t('promptRule'):['نظر نهایی خبره با شواهد و نمرات ثبت‌شده مقایسه می‌شود.','The final expert opinion is compared with recorded evidence and scores.','将专家最终意见与记录的证据和评分进行比较。'][li]};purpose.onchange=updateHint;updateHint();
  }
  const notice=el('p','','qb-status');notice.setAttribute('role','alert');const actions=el('div','','portal-actions'),cancel=button('cancel',()=>dialog.close()),save=button('save',()=>{},true);cancel.className='portal-secondary';save.type='submit';save.className='portal-primary';actions.append(save,cancel);form.append(fields,notice,actions);dialog.append(head,form);document.body.append(dialog);
  let mapPoints=d.mapPoints||[],mapNames=d.mapStops||[],previewDispose,previewTimer,previewGeneration=0,mapValidationFailed=false;
  const preview=el('section','','bank-route-preview');
  if(kind==='routes'){
   form.insertBefore(preview,notice);
   const update=()=>{
    clearTimeout(previewTimer);const generation=++previewGeneration;
    previewTimer=setTimeout(async()=>{
     let tools;try{tools=await loadTools()}catch{preview.textContent=t('mapError');return}if(!dialog.open||generation!==previewGeneration)return;
     const value={...d,origin:controls.origin.value.trim(),destination:controls.destination.value.trim(),notes:controls.notes.value,routeId:controls.routeId.value,km:kmNumber(controls.km.value),mapStops:mapNames,mapPoints};
     if(previewDispose?.update){previewDispose.update(value);return}
     previewDispose?.();previewDispose=tools.mountRoute(preview,value,{language,editable:true,showDetails:false,onPoints:(points,names)=>{mapPoints=points;mapNames=names||[];if(mapValidationFailed){notice.textContent='';mapValidationFailed=false}}});
    },200);
   };
   for(const key of ['origin','destination'])controls[key].addEventListener('input',update);
   for(const key of ['routeId','km','notes'])controls[key].addEventListener('change',update);
   dialog.addEventListener('close',()=>{previewGeneration++;clearTimeout(previewTimer);previewDispose?.()},{once:true});queueMicrotask(update);
  }
  let saving=false,distancePending=false,cancelDistance=()=>{};dialog.oncancel=e=>{if(saving)e.preventDefault()};dialog.addEventListener('close',()=>{cancelDistance();dialog.remove()},{once:true});
  form.onsubmit=async e=>{e.preventDefault();if(saving||distancePending)return;if(controls.km){const amount=kmNumber(controls.km.value);controls.km.setCustomValidity(controls.km.value.trim()&&(!Number.isFinite(amount)||amount<=0||amount>200000)?t('invalidKm'):'')}if(!form.reportValidity())return;if(kind==='routes'&&(mapPoints.length<2||mapPoints.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<44||p[0]>64||p[1]<24||p[1]>40)||mapPoints.every(p=>p.join(',')===mapPoints[0].join(',')))){mapValidationFailed=true;notice.textContent=li===0?'برای ثبت مسیر، دست‌کم دو نقطه متفاوت روی نقشه انتخاب کنید.':'Select at least two distinct points on the map.';preview.scrollIntoView?.({block:'start',behavior:'smooth'});return}cancelDistance();saving=true;preview.inert=true;fields.disabled=true;save.disabled=close.disabled=cancel.disabled=true;notice.textContent=t('loading');const definition={};for(const [k,c]of Object.entries(controls))definition[k]=c.type==='checkbox'?c.checked:k==='km'?(c.value.trim()?kmNumber(c.value):null):c.value.trim();if(kind==='routes'){definition.mapStops=mapPoints.map((_,i)=>i===0?definition.origin:i===mapPoints.length-1?definition.destination:mapNames[i]||'نقطه '+number(i+1));definition.mapPoints=mapPoints.map(p=>[...p]);definition.importOrder=d.importOrder;definition.originPoint=[...mapPoints[0]];definition.destinationPoint=[...mapPoints.at(-1)];}try{const result=await rpc('save',{kind,id:existing?.id||null,revision:existing?.revision||0,definition});if(result?.conflict)throw Error('conflict');if(result?.duplicate)throw Error('duplicateRoute');dialog.close();if(host.isConnected)await reload(t('saved'))}catch(err){notice.textContent=t(['conflict','duplicateRoute'].includes(err.message)?err.message:'error')}finally{saving=false;preview.inert=false;fields.disabled=false;save.disabled=close.disabled=cancel.disabled=false}};
  dialog.showModal();window.BAMCO_DROPDOWNS?.(dialog);
  if(controls.km){
   const km=controls.km,line=el('div','','bank-distance-tools bank-wide'),status=el('span','','bank-distance-status'),calculate=button('calculateKm',()=>calculateDistance());
   status.setAttribute('role','status');status.id='bank-distance-status';km.setAttribute('aria-describedby',status.id);calculate.className='portal-secondary bank-distance-calculate';line.append(status,calculate);fields.insertBefore(line,controls.notes.closest('label'));
   let generation=0,controller=null,timer=null;
   cancelDistance=()=>{clearTimeout(timer);generation++;controller?.abort();controller=null;distancePending=false;calculate.disabled=false;if(!saving)save.disabled=false};
   const changed=()=>{cancelDistance();km.value='';km.setCustomValidity('');status.textContent='';if(controls.origin.value.trim()&&controls.destination.value.trim()){distancePending=true;save.disabled=true;timer=setTimeout(calculateDistance,700)}};
   for(const c of [controls.origin,controls.destination]){c.addEventListener('input',changed);c.addEventListener('change',()=>{if(controls.origin.value.trim()&&controls.destination.value.trim())calculateDistance()})}
   km.addEventListener('input',()=>{cancelDistance();km.setCustomValidity('');if(li===0){const pos=km.selectionStart;km.value=km.value.replace(/[0-9]/g,c=>'۰۱۲۳۴۵۶۷۸۹'[c]).replace(/\./g,'٫');km.setSelectionRange(pos,pos)}status.textContent=t('manualKm')});
   async function calculateDistance(){
    cancelDistance();const token=generation,origin=controls.origin.value.trim(),destination=controls.destination.value.trim();
    if(!origin||!destination){status.textContent=t('missingCities');return}
    controller=new AbortController();const signal=controller.signal;distancePending=true;calculate.disabled=save.disabled=true;status.textContent=t('calculatingKm');
    try{const tools=await loadTools();if(token!==generation||!dialog.open)return;const distance=await tools.roadDistance(origin,destination,{signal});if(token!==generation||!dialog.open)return;km.value=number(distance);km.setCustomValidity('');status.textContent=t('calculatedKm');
     const source=el('a','OSRM / OpenStreetMap','bank-distance-source');source.href='https://www.openstreetmap.org/copyright';source.target='_blank';source.rel='noopener noreferrer';status.append(' ',source);
    }catch(e){if(token===generation&&dialog.open)status.textContent=t(['sameCity','unknownCity','ambiguousCity','missingCities'].includes(e.message)?e.message:'distanceUnavailable')}
    finally{if(token===generation){distancePending=false;calculate.disabled=false;if(!saving)save.disabled=false}}
   }
  }
  if(controls.content){
   const prompt=controls.content;prompt.classList.add('bank-prompt-input');prompt.rows=1;
   const fit=()=>{
    if(!dialog.open)return;
    const scroll=form.scrollTop;prompt.style.height='auto';
    const style=getComputedStyle(prompt),border=parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth);
    prompt.style.height=Math.ceil(prompt.scrollHeight+border)+'px';
    // The dialog scrollbar can narrow the field after it grows; remeasure wrapping.
    for(let pass=0;pass<3&&prompt.scrollHeight>prompt.clientHeight;pass++)prompt.style.height=Math.ceil(prompt.scrollHeight+border)+'px';
    prompt.scrollTop=0;form.scrollTop=scroll;
   };
   prompt.addEventListener('input',fit);fit();
   let width=0;
   const observer=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(prompt.clientWidth!==width){width=prompt.clientWidth;fit()}}):null;
   observer?.observe(prompt);window.addEventListener('resize',fit);
   document.fonts?.ready.then(fit);
   dialog.addEventListener('close',()=>{observer?.disconnect();window.removeEventListener('resize',fit)},{once:true});
  }

 }
 reload();
}
window.BAMCO_BANKS={translation,mount,loadRoutes,activePrompt,promptText,loadTools,routeCard};
})();
