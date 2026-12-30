(() => {
'use strict';

const $ = id => document.getElementById(id);
const hub = $('assessmentHub');
const editor = $('assessmentEditorBar');
// Keep the initial home artwork and its cached copies on the same release as settings.
if (hub && window.BAMCO_RELEASE?.asset) {
  for (const use of hub.querySelectorAll('.gate-illustration use[href]')) {
    use.setAttribute('href',window.BAMCO_RELEASE.asset(use.getAttribute('href')));
  }
}
const welcome = hub?.firstElementChild ? [...hub.children].map(el=>el.cloneNode(true)) : [];
let app = window.BAMCO_ASSESSMENT;
const portal=window.BAMCO_PORTAL;
const settingsScreens=['settings-drive','settings-durability','settings-weighting','users','logs'];
const settingCards=['questions','settings-equipment','routes','prompts',...settingsScreens];
const settingsIcons={'questions':'questions','settings-equipment':'equipment','routes':'routes','prompts':'prompts','settings-drive':'drive','settings-durability':'durability','settings-weighting':'weighting','users':'users','logs':'logs'};
const can=permission=>{
 if(permission==='settings')return settingCards.some(can);
 if(permission==='users')return Boolean(portal.user?.admin);
 if(['questions','routes','prompts'].includes(permission)&&portal.user&&!portal.user.grants?.includes('settings-custom'))return true;
 return portal.can(permission);
};
const requestRpc=(name,args={},signal)=>portal.rpc(name,args,signal);
const types=['drive','durability','static','comprehensive'];
const canCreate=()=>can('active')&&can('setup');
const canTrack=type=>(!type||type==='drive'||type==='durability')&&(type?can(type):can('drive')||can('durability'));
const equipmentOnly=()=>can('equipment')&&!can('setup')&&!can('results')&&!types.some(can);
const canOpenCase=type=>can('setup')||can('results')||(type?can(type):types.some(can))||equipmentOnly();
const listCache=new Map(),listRequests=new Map();
let listEpoch=0;
const externalScripts=new Map();
function loadExternal(url){
 url=window.BAMCO_RELEASE?.asset(url)||url;
 if(externalScripts.has(url))return externalScripts.get(url);
 const pending=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url;script.async=true;script.onload=resolve;script.onerror=()=>reject(new Error('Could not load service'));document.head.append(script)}).catch(error=>{externalScripts.delete(url);throw error});
 externalScripts.set(url,pending);return pending;
}
function weightingScripts(){
  return Promise.all([loadExternal('./weighting-catalog.js'),loadExternal('./weighting-policy.js'),
    loadExternal('./weighting-content.js?v=subcriteria-1'),loadExternal('./weighting-results.js'),
    loadExternal('./weighting.js'),loadExternal('./weighting-consistency.js'),loadExternal('./weighting-review.js'),
    loadExternal('./weighting-board.js'),loadExternal('./weighting-agreement-engine.js'),
    loadExternal('./weighting-agreement.js'),loadStyles('weighting')]);
}
function settingsScripts(drive){
 return Promise.all([
  loadExternal('./durability-planner.js'),
  ...(drive?[loadExternal('./data.js'),loadExternal('./catalog-banks.js')]:[])
 ]).then(()=>loadExternal('./assessment-settings.js'));
}
const styleLoads = new Map();
function loadStyles(group) {
  return Promise.all([...document.querySelectorAll('link[data-style="'+group+'"]')].map(link=>{
    if (styleLoads.has(link)) return styleLoads.get(link);
    const pending = new Promise((resolve,reject)=>{
      link.onload = resolve;
      link.onerror = () => reject(new Error('Stylesheet unavailable'));
      link.rel = 'stylesheet';
      link.href = window.BAMCO_RELEASE?.asset(link.dataset.href)||link.dataset.href;
    }).catch(error=>{
      link.removeAttribute('href');
      link.removeAttribute('rel');
      styleLoads.delete(link);
      throw error;
    });
    styleLoads.set(link,pending);
    return pending;
  }));
}

let editorLoad;
function loadEditor() {
  if (app) return Promise.resolve(app);
  if (!editorLoad) {
    window.BAMCO_TRANSLATIONS ??= {en:{},zh:{}};
    const scripts = [...$('caseAssets').content.querySelectorAll('script[src]')];
    // Fetch in parallel while preserving initialization order and retrying only failed files.
    const hints = scripts.map(source=>{
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'script';
      link.href = window.BAMCO_RELEASE?.asset(source.getAttribute('src'))||source.getAttribute('src');
      document.head.append(link);
      return link;
    });
    const initialize = async () => {
      for (const source of scripts) {
        if (source.getAttribute('src').startsWith('./app.js')) {
          await window.BAMCO_QUESTION_BANK.load();
          if(!window.BAMCO_BANKS) await loadExternal('./catalog-banks.js');
        }
        await loadExternal(source.getAttribute('src'));
      }
      if (!window.BAMCO_ASSESSMENT) throw new Error('Editor unavailable');
    };
    editorLoad = Promise.all([initialize(),loadStyles('case'),loadStyles('map')])
      .then(()=>app=window.BAMCO_ASSESSMENT)
      .catch(error=>{editorLoad=null;throw error})
      .finally(()=>hints.forEach(link=>link.remove()));
  }
  return editorLoad;
}

function loadDictionary(lang) {
  if (lang==='fa') return Promise.resolve();
  if (hub) return loadExternal('./translations-'+lang+'.js');
  const source = $('caseDictionaries').content.querySelector('[data-locale="'+lang+'"]');
  return source ? loadExternal(source.getAttribute('src')) : Promise.resolve();
}
// The landing page stays lightweight. Only panels with Persian source labels
// and built-in catalog entries need the case dictionaries.
async function localizePanel(host, locale=language) {
  host.dataset.localize='';
  if (locale==='fa') return;
  window.BAMCO_TRANSLATIONS ??= {en:{},zh:{}};
  await Promise.all([loadDictionary(locale),loadExternal('./planning-translations.js'),loadExternal('./dashboard-translations.js')]);
  if (!host.isConnected) return;
  await loadExternal('./i18n.js');
  if (host.isConnected && language===locale && window.BAMCO_I18N.language!==language) window.BAMCO_I18N.setLanguage(language);
}
const labels = {
  settings:['تنظیمات','Settings','设置'],
  settingsCta:['بانک‌ها و تنظیمات آزمون‌ها','Banks and test settings','数据与试验设置'],
  'settings-drive':['تنظیمات آزمون قابلیت رانندگی','Drivability settings','驾驶性能设置'],
  'settings-durability':['تنظیمات آزمون دوام','Durability settings','耐久试验设置'],
  'settings-weighting':['تنظیمات وزن‌دهی','Weighting settings','权重设置'],
  logs:['لاگ‌های سیستمی','System logs','系统日志'],
  users:['مدیریت کاربران','User management','用户管理'],
  opening:['در حال باز کردن پرونده…','Opening vehicle case…','正在打开车辆档案…'],
  caseError:['پرونده باز نشد. دوباره تلاش کنید.','Could not open this case. Please try again.','无法打开此档案，请重试。'],
  brandName:['خودروسازان بم','Bam Automobile Company','巴姆汽车公司'],
  brandTitle:['ارزیابی عملکرد و دوام خودرو','Vehicle Performance and Durability Assessment','整车性能与耐久性评估'],
  brandAlt:['نشان خودروسازان بم','Bam Automobile Company logo','巴姆汽车公司标志'],
  language:['انتخاب زبان','Choose language','选择语言'],
  welcomeBefore:['کیفیت از ','Quality starts with ','品质源于'],
  welcomeAccent:['ارزیابی دقیق','precise assessment','精准评估'],
  welcomeAfter:[' آغاز می‌شود.','.','。'],
  routes:['بانک مسیرها','Route bank','路线库'],
  routesCta:['مدیریت مسیرها، نقشه و نوع جاده','Manage routes, maps and road types','管理路线、地图和道路类型'],
  'settings-driveCta':['سهم مسیرها، محدودیت‌ها و تخصیص سوالات','Road shares, limits and questions','路线占比、限制与问题分配'],
  'settings-durabilityCta':['تنظیم پیمایش و سهم انواع جاده','Mileage and road-type allocation','里程与道路类型分配'],
  'settings-weightingCta':['انتخاب روش وزن‌دهی و خبرگان','Choose weighting methods and experts','选择权重方法与专家'],
  usersCta:['تعریف کاربران و دسترسی بخش‌ها','Manage users and section access','管理用户及模块权限'],
  logsCta:['مشاهده ورودها و مسیر فعالیت کاربران','Review sign-ins and user activity','查看登录与用户活动'],
  prompts:['بانک پرامپت‌ها','Prompt bank','提示词库'],
  promptsCta:['مدیریت دستورهای تحلیل هوش مصنوعی','Manage AI analysis instructions','管理AI分析指令'],
  activeCta:['ورود به ارزیابی‌ها','View active assessments','查看进行中的评估'],
  historyCta:['مشاهده نتایج ثبت‌شده','Browse completed assessments','查看已完成的评估'],
  evaluatorCta:['ثبت و مدیریت ارزیابی','Record and manage assessments','记录和管理评估'],
  observerCta:['مشاهده موقعیت خودرو','View vehicle location','查看车辆位置'],
  weighting:['وزن‌دهی','Weighting','权重设置'],
  weightingCta:['وزن‌دهی شاخص‌ها و زیرشاخص‌ها','Criterion and subcriterion weights','主指标和子指标权重'],
  'settings-equipment':['آپشن‌ها و اکسسوری‌ها','Options & accessories','选装配置与附件'],
  'settings-equipmentCta':['افزودن و ویرایش تجهیزات خودرو','Manage vehicle equipment','管理车辆配置'],
  questions:['بانک سؤالات','Question bank','题库'],
  questionsCta:['مشاهده، ویرایش و زمان‌بندی آزمون‌ها','View, edit and schedule tests','查看、编辑和安排测试'],
  newAssessmentCta:['ایجاد پرونده و انتخاب نوع ارزیابی','Create a case and choose assessment type','创建档案并选择评估类型'],
  active:['ارزیابی‌های فعال','Active assessments','进行中的评估'],
  history:['تاریخچه ارزیابی‌ها','Assessment history','评估历史'],
  evaluator:['ارزیاب','Evaluator','评估员'],
  observer:['نظارت بر موقعیت مکانی','Location Monitoring','位置监控'],
  back:['بازگشت','Back','返回'],
  create:['ایجاد آزمون','Create test','创建试验'],
  name:['عنوان ارزیابی','Assessment title','评估名称'],
  open:['باز کردن','Open','打开'],
  rename:['ویرایش نام','Rename','重命名'],
  finish:['مختومه کردن','Close assessment','办结评估'],
  confirmFinish:['پرونده به تاریخچه ارزیابی‌ها منتقل شود؟','Move this case to assessment history?','确认将此档案移至评估历史？'],
  reopen:['بازگشایی','Reopen','重新开启'],
  remove:['حذف ارزیابی','Delete assessment','删除评估'],
  confirm:['ارزیابی و داده‌های آن برای همیشه حذف شوند؟','Permanently delete the assessment and its data?','永久删除此评估及其数据？'],
  empty:['ارزیابی‌ای در این بخش وجود ندارد.','There are no assessments here.','此处暂无评估。'],
  load:['در حال اتصال…','Connecting…','正在连接…'],
  error:['ارتباط با سامانه برقرار نشد.','Could not connect to the service.','无法连接到服务。'],
  retry:['تلاش دوباره','Retry','重试'],
  saving:['در حال ذخیره…','Saving…','正在保存…'],
  saved:['','',''],
  boardOffline:['ارتباط با پرونده برقرار نشد. ممکن است نمره‌ها به‌روز نباشند.','Could not sync this case. Scores may be out of date.','未能同步车辆档案，评分可能不是最新的。'],
  unsaved:['تغییرات ذخیره نشد. دوباره تلاش کنید.','Changes could not be saved. Export a backup or retry.','更改未保存。请导出备份或重试。'],
  conflict:['این ارزیابی در جای دیگری تغییر کرده است. دوباره آن را باز کنید.','This assessment changed elsewhere. Export a backup and reopen it.','此评估已在其他位置更改。请导出备份后重新打开。'],
  driveConflict:['برنامه مسیر یا اطلاعات روزانه در جای دیگری تغییر کرده است. تغییرات این صفحه ذخیره نشد. پرونده را دوباره باز کنید.','The itinerary or daily records changed elsewhere. These changes were not saved. Reopen the case.','路线或每日记录已在其他位置更改。本页修改未保存，请重新打开档案。'],
  overlap:['همین اطلاعات در دو نسخه ویرایش شده‌اند. برای موارد زیر نسخه دلخواه را انتخاب کنید.','These fields changed in both copies. Choose which values to save.','这些字段已同时修改。请选择要保存的值。'],
  confirmed:['تغییرات انتخاب‌شده ذخیره شدند.','Selected changes saved.','所选更改已保存。'],
  mine:['ثبت مقادیر من','Save my values','保存我的值'],
  theirs:['پذیرش مقادیر سرور','Use server values','使用服务器值'],
  unavailable:['این ارزیابی دیگر برای ویرایش در دسترس نیست.','This assessment is no longer editable.','此评估已不可编辑。'],
  leave:['با وجود تغییرات ذخیره‌نشده خارج می‌شوید؟','Leave with unsaved changes?','仍要离开并放弃未保存的更改？'],
  share:['اشتراک موقعیت مکانی','Share location','共享位置'],
  stop:['توقف موقعیت مکانی','Stop sharing','停止共享'],
  gpsWait:['در حال حاضر هیچ پرونده‌ای موقعیت مکانی خود را به اشتراک نگذاشته است.','No cases are currently sharing a location.','目前没有共享位置的档案。'],
  gpsError:['GPS در دسترس نیست. مجوز موقعیت و اتصال را بررسی کنید.','GPS is unavailable. Check location permissions and your connection.','定位不可用。请检查定位权限和网络。'],
  position:['آخرین موقعیت','Latest location','最新位置'],
  zoomIn:['بزرگ‌نمایی','Zoom in','放大'],
  zoomOut:['کوچک‌نمایی','Zoom out','缩小'],
  backup:['دریافت نسخه پشتیبان','Download backup','下载备份']
};

const interfaceText = [
  ['#pageTitle','بخش‌های ارزیابی','Assessment modules','评估模块'],
  ['#pageTitle','تنظیم مشخصات خودرو و برنامه آزمون','Vehicle and test plan setup','车辆与试验计划设置'],
  ['#pageTitle','آزمون قابلیت رانندگی','Drivability testing','驾驶性能试验'],
  ['#pageTitle','آزمون دوام عملکردی','Functional durability testing','功能耐久试验'],
  ['#pageTitle','بررسی استاتیک','Static inspection','静态检查'],
  ['#pageTitle','نتایج و میانگین‌ها','Results and averages','结果与平均值'],
  ['#pageSub','اطلاعات خودرو و طول برنامه، مبنای فیلتر و زمان‌بندی هستند.','Vehicle details and program length determine test selection and scheduling.','车辆信息及计划周期决定试验筛选和排程。'],
  ['#pageSub','برنامه ۲۶ روزه با شاخص‌ها و مسیرهای قابل‌اجرا','26-day program with test criteria and routes','26 天试验计划，含指标及路线'],
  ['#pageSub','پایش روزانه و مقایسه عملکرد تا پایان کیلومتر هدف','Daily monitoring through the target mileage','每日监测直至达到目标里程'],
  ['#pageSub','ارزیابی‌های مستقل از برنامه کیلومتری','Assessments outside the mileage schedule','独立于里程计划的评估'],
  ['#pageSub','خلاصه نمره هر شاخص و هر حوزه ارزیابی','Score summary by criterion and category','各指标及类别的评分汇总'],
  ['#moduleLanding [data-open="drive"] strong','قابلیت رانندگی','Drivability','驾驶性能'],
  ['#moduleLanding [data-open="durability"] strong','آزمون دوام','Durability testing','耐久试验'],
  ['#moduleLanding [data-open="supplementary"] strong','بررسی استاتیک','Static inspection','静态检查'],
  ['#moduleLanding [data-open="results"] strong','گزارش و نتایج','Reports and results','报告与结果'],
  ['#moduleLanding [data-module-dashboard] strong','داشبورد نتایج','Results dashboard','结果看板'],
  ['#moduleLanding [data-gate-icon="editSetup"] strong','مشخصات','Specifications','车辆信息'],
  ['#moduleLanding .gate-cta','ورود به بخش ←','Open module →','进入模块 →'],
  ['#moduleLanding [data-open="setup"] strong','ویرایش مشخصات','Edit specifications','编辑车辆信息'],
  ['label[for="vclass"]','رده خودرو','Vehicle class','车辆类别'],
  ['label[for="body"]','نوع بدنه','Body type','车身类型'],
  ['label[for="power"]','قوای محرکه','Powertrain','动力总成'],
  ['label[for="gear"]','گیربکس','Transmission','变速箱'],
  ['label[for="driveType"]','سیستم محرک','Drivetrain','驱动形式'],
  ['label[for="driveKm"]','قابلیت رانندگی (کیلومتر)','Drivability distance (km)','驾驶性能目标里程（公里）'],
  ['label[for="durKm"]','هدف پیمایش دوام (کیلومتر)','Durability distance target (km)','耐久目标里程（公里）'],
  ['label[for="durDays"]','تعداد روزهای دوام (محاسبه خودکار)','Durability days (calculated)','耐久天数（自动计算）'],
  ['#vehicleForm button[type="submit"]','ذخیره مشخصات','Save specifications','保存车辆信息'],
  ['#vehicleForm .toolbar .tiny','مقادیر و نمره‌ها در دیتابیس این ارزیابی ذخیره می‌شوند.','Values and scores are stored with this assessment.','数值及评分保存在本评估的数据库中。'],
  ['#workPanel .sidebar h3','شاخص‌های ارزیابی','Assessment criteria','评估指标']
];

function translateInterface() {
  if (!current) return;
  const index = ['fa','en','zh'].indexOf(language) + 1;
  for (const [selector,...values] of interfaceText) {
    for (const element of document.querySelectorAll(selector)) {
      if (values.includes(element.textContent)) element.textContent = values[index-1];
    }
  }
  $('backModulesBtn').textContent = ['بازگشت','Back','返回'][index-1];
  const setupInfo = $('setupInfo');
  const average = setupInfo.dataset.average;
  if (average) {
    const km = Number(average).toLocaleString(language === 'fa' ? 'fa-IR' : language);
    setupInfo.textContent = [
      'میانگین لازم: '+km+' کیلومتر در روز. مسافت هدف هر نوع مسیر و روزهای کنترل، بعد از شروع برنامه محاسبه می‌شوند.',
      'Required average: '+km+' km/day. Route targets and inspection days are calculated when the program starts.',
      '每日平均需行驶 '+km+' 公里。启动计划后将计算各类路线的目标里程和检查日期。'
    ][index-1];
  }

}
document.addEventListener('bamco:render',translateInterface);

let language = 'fa';
try {
  const stored = localStorage.getItem('bamco-assessment-language');
  if (['fa','en','zh'].includes(stored)) language = stored;
} catch {}
const tr = key => labels[key][['fa','en','zh'].indexOf(language)] || labels[key][0];
const languageButtons = [...$('assessmentLanguages').querySelectorAll('[data-language]')];

labels.locationShareTitle=['اشتراک موقعیت مکانی ارزیاب','Evaluator location sharing','评估员位置共享'];
labels.locationRequest=['در حال دریافت اجازه موقعیت…','Requesting location permission…','正在请求位置权限…'];
labels.created=['ایجاد','Created','创建时间'];
labels.liveCount=['پرونده با موقعیت فعال','active locations','个活跃位置'];
labels.locationInterval=['به‌روزرسانی هر ۱۰ ثانیه','Updates every 10 seconds','每 10 秒更新'];
labels.locationStale=['به‌روزرسانی انجام نشد. نقشه‌ها آخرین موقعیت دریافتی را نشان می‌دهند.','Update failed. Maps show the last received locations.','更新失败，地图显示上次收到的位置。'];
labels.accuracy=['دقت','Accuracy','精度'];
labels.metres=['متر','m','米'];
labels.keepOpen=['موقعیت در تب «نظارت بر موقعیت مکانی» نمایش داده می‌شود. صفحه را باز و گوشی را روشن نگه دارید.','Your location is visible in Location Monitoring. Keep this page open and the phone awake.','您的位置已显示在“位置监控”中。请保持页面开启及手机亮屏。'];
labels.closeDialog=['بستن','Close','关闭'];
labels.newAssessmentTitle=['تعریف آزمون جدید','Define a new test','新建试验'];
labels.chooseType=['نوع آزمون','Test type','试验类型'];
labels.drive=['قابلیت رانندگی','Drivability','驾驶性能'];
labels.durability=['آزمون دوام','Durability testing','耐久试验'];
labels.static=['بررسی استاتیک','Static inspection','静态检查'];
labels.comprehensive=['ارزیابی جامع','Comprehensive assessment','综合评估'];
labels.oldCases=['پرونده‌های قبلی بدون نوع مشخص','Previous cases without an assigned type','未指定类型的旧档案'];
labels.activeListTitle=['ارزیابی‌های در حال اجرا','Assessments in progress','进行中的评估'];
labels.historyListTitle=['ارزیابی‌های خاتمه‌یافته','Completed assessments','已完成的评估'];
labels.activeStatus=['در حال ارزیابی','In progress','进行中'];
labels.completedStatus=['خاتمه‌یافته','Completed','已完成'];
labels.assessmentCount=['ارزیابی','assessment','项评估'];

let gpsStatus = '';
let category = null;
let screen = 'home', rows = [], current, notice = '', pending = null, saving, syncState = '', syncGeneration = 0;
let locationView = null;
let watch = null, heartbeat = null, locationSession = '', gpsGeneration = 0, gpsWrite = Promise.resolve();

function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function ownerRequest(operation,args = {},signal) {
 const result=await requestRpc('bamco_assessment',{operation,args},signal);
 if(['create','edit','delete'].includes(operation)&&!result.error&&result.data){
  listEpoch++;listCache.clear();listRequests.clear();
 }
 return result;
}

function loadList(status,fresh=false){
 if(listRequests.has(status))return listRequests.get(status);
 const cached=listCache.get(status);
 if(!fresh&&cached&&Date.now()-cached.at<15000)return Promise.resolve({data:cached.rows,error:null});
 const epoch=listEpoch;
 const request=ownerRequest('list',{status}).then(result=>{
  if(!result.error&&Array.isArray(result.data)&&epoch===listEpoch)listCache.set(status,{rows:result.data,at:Date.now()});
  return result;
 }).finally(()=>{if(listRequests.get(status)===request)listRequests.delete(status)});
 listRequests.set(status,request);
 return request;
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(key, action, className = 'assessment-action') {
  const control = node('button', tr(key), className);
  control.type = 'button';
  control.onclick = action;
  return control;
}

function field(type, key, value = '') {
  const input = node('input');
  input.type = type;
  input.placeholder = tr(key);
  input.setAttribute('aria-label', tr(key));
  input.required = true;
  input.value = value;
  return input;
}

function renderWelcome() {
  if (!hub.querySelector('[data-boot-screen]')) hub.replaceChildren(...welcome.map(el=>el.cloneNode(true)));
  if (hub.dataset.language === language && hub.dataset.welcome === 'true') return;
  const title = hub.querySelector('h1');
  title.replaceChildren(tr('welcomeBefore'),node('span',tr('welcomeAccent')),tr('welcomeAfter'));
  const add=hub.querySelector('[data-create-test]');
  add.hidden=!canCreate();add.querySelector('strong').textContent=tr('newAssessmentTitle');
  for (const card of hub.querySelectorAll('.gate-card')) {
    if(card.hasAttribute('data-create-test')) {
      card.hidden=!canCreate();
      card.querySelector('strong').textContent=tr('newAssessmentTitle');
      card.querySelector('.gate-cta').textContent=tr('newAssessmentCta');
      continue;
    }
    const key = card.dataset.bootScreen || 'weighting';
    card.hidden=!can(key);
    card.setAttribute('aria-label',tr(key));
    card.querySelector('strong').textContent = tr(key);
    card.querySelector('.gate-cta').textContent = tr(key+'Cta');
    card.removeAttribute('aria-busy');
  }
  if(![...hub.querySelectorAll('.gate-card')].some(card=>!card.hidden)){let message=hub.querySelector('.portal-empty');if(!message){message=node('p','','portal-empty');hub.append(message)}message.textContent=portal.text('empty')}
  hub.dataset.language = language;
  hub.dataset.welcome = 'true';
}
hub?.addEventListener('click', event=>{
  if(event.target.closest('[data-create-test]')&&canCreate()){openCreate();return}
  const target = event.target.closest('[data-boot-screen]');
  if (target && can(target.dataset.bootScreen)) navigate(target.dataset.bootScreen);
});

function report(error) {
  console.error(error);
  notice = 'error';
  render();
}

function locale() {
  return language === 'fa' ? 'fa-IR' : language === 'zh' ? 'zh-CN' : 'en-GB';
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : date.toLocaleString(locale(),{dateStyle:'medium',timeStyle:'short'});
}

function render(keepPanel=null) {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
  if (window.BAMCO_I18N && window.BAMCO_I18N.language!==language) window.BAMCO_I18N.setLanguage(language);
  if (current) translateInterface();
  $('assessmentLanguages').setAttribute('aria-label',tr('language'));
  for (const control of languageButtons) control.setAttribute('aria-pressed',String(control.dataset.language === language));
  $('brandName').textContent = tr('brandName');
  $('brandTitle').textContent = tr('brandTitle');
  document.querySelector('.brand-logo').alt = tr('brandAlt');
  document.title = tr('brandName')+' | '+tr('brandTitle');
  portal.applyLanguage(language);
  if(!portal.user)return;
  if (editor) {
    $('assessmentGpsStatus').textContent = gpsStatus ? tr(gpsStatus) : '';
    $('assessmentGpsLabel').textContent = tr('locationShareTitle');
    $('assessmentBack').textContent = tr('back');
    $('assessmentShare').textContent = tr('share');
    $('assessmentStop').textContent = tr('stop');
    for(const id of ['assessmentShare','assessmentStop'])$(id).hidden=!current||current.status!=='active'||!canTrack(current?.assessment_type);
    if (!current) {
      $('caseReturn').textContent=tr('back');
      $('caseRetry').textContent=tr('retry');
      $('caseMessage').textContent=tr(notice || 'opening');
      return;
    }
    $('assessmentSync').textContent = (syncState&&tr(syncState))||(liveBoard?.failed?tr('boardOffline'):'');
    if (syncState === 'overlap' && overlapReview) showOverlaps($('assessmentSync'));
    if (pending && !saving && syncState === 'unsaved') $('assessmentSync').append(' ',button('retry',flush));
    return;
  }

  closeLocationView();
  hub.className = screen === 'home' ? '' : 'assessment-list-page assessment-list-page-'+screen;
  if (screen === 'home') { renderWelcome(); return }
  if (screen==='settings'||settingsScreens.includes(screen)) {
    if (keepPanel?.isConnected && keepPanel.parentElement===hub) {
      keepPanel.querySelector('.gate-title').textContent=tr(screen);
      keepPanel.querySelector('.functional-settings-back').textContent=tr('back');
      return;
    }
    delete hub.dataset.welcome;
    const host=node('section','','functional-settings');
    hub.replaceChildren(host);
    const heading=node('h1',tr(screen),'gate-title welcome-title');
    const divider=node('div','','welcome-divider');
    divider.setAttribute('aria-hidden','true');
    divider.append(node('i'),node('i'),node('i'));
    const toolbar=node('div','','assessment-page-toolbar');
    toolbar.append(button('back',()=>navigate(screen==='settings'?'home':'settings'),'assessment-action functional-settings-back'));
    host.append(heading,divider,toolbar);
    if(screen==='settings'){
      const grid=node('div','','gate-grid settings-grid');
      host.append(grid);
      if(can('settings-drive'))settingsScripts(true).catch(()=>{});
      for(const key of settingCards.filter(can)){
        const control=button(key,()=>navigate(key),'gate-card');
        const icon=node('span','','gate-illustration');
        icon.setAttribute('aria-hidden','true');
        icon.append(typeIcon(settingsIcons[key],'./assets/settings-icons.svg'));
        control.replaceChildren(icon,node('strong',tr(key)),node('span',tr(key+'Cta'),'gate-cta'));
        grid.append(control);
      }
    } else if(screen==='settings-weighting'){
      host.classList.add('weighting-workspace');
      weightingScripts().then(()=>{
        if(host.isConnected)window.BAMCO_WEIGHTING.mount(host,{language,requestRpc,settings:true});
      }).catch(()=>{if(host.isConnected)host.append(node('p',tr('error')),button('retry',render))});
    } else if(screen==='users'){
      const panel=node('section','','functional-settings-form portal-user-page');
      host.append(panel);
      portal.openUsers(undefined,panel);
    } else {
      const currentScreen=screen;
      const settingsRequest=currentScreen==='logs'?null:requestRpc('bamco_functional_settings');
      const loading=node('p',tr('load'));loading.setAttribute('role','status');host.append(loading);
      Promise.all([settingsScripts(currentScreen==='settings-drive'),localizePanel(host)]).then(async()=>{
        loading.remove();
        if(host.isConnected)await window.BAMCO_SETTINGS.mount(host,currentScreen,settingsRequest);
      }).catch(()=>{
        if(host.isConnected){loading.remove();host.append(node('p',tr('error')),button('retry',render));}
      });
    }
    return;
  }
  if (['routes','prompts'].includes(screen)) {
    delete hub.dataset.welcome;
    const kind=screen,host=node('section','','catalog-bank');hub.replaceChildren(host);host.textContent=tr('load');
    Promise.all([loadStyles('banks'),loadExternal('./catalog-banks.js'),kind==='routes'&&localizePanel(host)]).then(()=>{
      if(host.isConnected)window.BAMCO_BANKS.mount(host,{kind,language,home:()=>navigate('settings')});
    }).catch(()=>{if(host.isConnected)host.replaceChildren(node('p',tr('error')),button('retry',render),button('back',()=>navigate('home')))});
    return;
  }
  if (screen === 'settings-equipment') {
    delete hub.dataset.welcome;
    const host=node('section','','question-bank equipment-bank');
    host.dataset.noTranslate='';
    hub.replaceChildren(host);
    host.textContent=tr('load');
    const open=async()=>{
      await loadExternal('./equipment-catalog.js');
      await loadExternal('./equipment-store.js');
      if(host.isConnected)await window.BAMCO_EQUIPMENT_STORE.load();
    };
    Promise.all([loadStyles('questions'),open(),loadExternal('./report-art.js'),loadExternal('./equipment-bank.js')]).then(()=>{
      if(host.isConnected)window.BAMCO_EQUIPMENT_BANK.mount(host,{language,home:()=>navigate('settings')});
    }).catch(()=>{
      if(host.isConnected)host.replaceChildren(node('p',tr('error')),button('retry',()=>render()),button('back',()=>navigate('settings')));
    });
    return;
  }
  if (screen === 'questions') {
    delete hub.dataset.welcome;
    const host = node('section','','question-bank');
    hub.replaceChildren(host);
    const settings=requestRpc('bamco_functional_settings');
    const open = async () => {
      const {data,error}=await settings;
      if(error)throw error;
      if(host.isConnected) window.BAMCO_QUESTION_BANK.mount(host,{
        language,
        phaseCount:window.BAMCO_DURABILITY_PLANNER.phaseCount(data?.durability?.definition),
        home:()=>navigate('settings')
      });
    };
    host.textContent=tr('load');
    Promise.all([
      loadStyles('questions'),localizePanel(host),loadExternal('./durability-planner.js'),
      loadExternal('./excel-loader.js'),loadExternal('./question-export.js'),
      (async()=>{
        if(!window.BAMCO_DATA) await loadExternal('./data.js?v=20261111-final-1');
        if(!window.BAMCO_WORKBOOK) await loadExternal('./workbook-metadata.js?v=20261111-dashboard-1');
        if(!window.BAMCO_ASSESSMENT_RULES) await loadExternal('./assessment-rules.js');
        if(!window.BAMCO_QUESTION_BANK) await loadExternal('./question-bank.js?v=5');
      })()
    ]).then(open).catch(()=>{
      if(host.isConnected) host.replaceChildren(node('p',tr('error')),button('retry',render),button('back',()=>navigate('home')));
    });
    return;
  }
  if (screen === 'weighting') {
    delete hub.dataset.welcome;
    const host = node('section','','weighting-workspace');
    hub.replaceChildren(host);
    const open = () => {
      if (host.isConnected) window.BAMCO_WEIGHTING.mount(host,{
        language,requestRpc,home:()=>navigate('home'),
        loadExport:()=>loadExternal('./weighting-export.js')
      });
    };
    if (window.BAMCO_WEIGHTING && window.BAMCO_BAYES_RESULTS && window.BAMCO_WEIGHTING_CATALOG && window.BAMCO_WEIGHTING_COPY && window.BAMCO_WEIGHTING_POLICY &&
        window.BAMCO_WEIGHTING_CONSISTENCY && window.BAMCO_WEIGHTING_REVIEW && window.BAMCO_WEIGHTING_BOARD &&
        window.BAMCO_AGREEMENT_ENGINE && window.BAMCO_WEIGHTING_AGREEMENT) open();
    else {
      host.textContent=tr('load');
      weightingScripts().then(open).catch(()=>{
          if(host.isConnected) host.replaceChildren(node('p',tr('error')),button('retry',render));
        });
    }
    return;
  }
  delete hub.dataset.welcome;
  const title = node('h1',tr(category||screen),'gate-title welcome-title');
  const divider = node('div','','welcome-divider');
  divider.setAttribute('aria-hidden','true');
  divider.append(node('i'),node('i'),node('i'));
  hub.replaceChildren(title,divider);
  if (notice) {
    const status = node('p',tr(notice));
    status.setAttribute('role','status');
    hub.append(status);
  }
  if (screen !== 'home') {
    const toolbar = node('div','','assessment-page-toolbar');
    const backButton = button('back',()=>navigate(category?'active':'home'),'assessment-action assessment-back-action');
    backButton.setAttribute('aria-label',tr('back'));
    toolbar.append(backButton);
    divider.after(toolbar);
  }
  if(screen==='active'&&!category){
    renderCategories();
    const legacy=rows.filter(row=>!row.assessment_type);
    if(legacy.length){
      const details=node('details','','assessment-legacy');
      details.append(node('summary',tr('oldCases')+' ('+legacy.length.toLocaleString(locale())+')'));
      renderRows(legacy,details,'oldCases');hub.append(details);
    }
  }else if(screen==='active'||screen==='history'){
    renderRows(category?rows.filter(row=>row.assessment_type===category):rows,hub,screen==='active'?'activeListTitle':'historyListTitle');
  }
  if (screen === 'observer') {
    openLocationView();
  }
}

function listScreen() {
  const query=new URLSearchParams(location.search);
  const value=query.has('observer')?'observer':query.get('view');
  return ['active','history','observer','weighting','settings',...settingCards].includes(value)?value:'home';
}
function caseURL(id) {
  const url=new URL('./case.html',location.href);
  url.searchParams.set('id',id);
  if(screen==='history')url.searchParams.set('from','history');
  if(category)url.searchParams.set('type',category);
  return url.href;
}
function urlCategory(){
 const type=new URLSearchParams(location.search).get('type');
 return types.includes(type)?type:null;
}
async function navigate(next,writeURL=true,type=null) {
  if(next!=='home'&&!can(next)){next='home';writeURL=true}
  const nextType=next==='active'&&types.includes(type)?type:null;
  if(writeURL && (next!==listScreen()||nextType!==urlCategory())){
    const url=new URL(location.href);
    url.searchParams.delete('observer');
    if(nextType)url.searchParams.set('type',nextType);else url.searchParams.delete('type');
    url.hash='';
    if(next==='home')url.searchParams.delete('view');else url.searchParams.set('view',next);
    history.pushState(null,'',url);
  }
  const generation = ++syncGeneration;
  screen = next;category=nextType;
  portal.visit?.(nextType?next+'/'+nextType:next);
  const status=next==='history'?'completed':'active';
  rows = ['active','history'].includes(next)?listCache.get(status)?.rows||[]:[];
  notice = '';
  if (['active','history'].includes(next)&&!listCache.has(status)) notice = 'load';
  render();
  if(next==='home'){
   if(can('active'))loadList('active');
   if(can('history'))loadList('completed');
  }
  if (!['active','history'].includes(next)) return;
  const {data,error} = await loadList(status,true);
  if (generation !== syncGeneration) return;
  if (error) {report(error);return}
  rows = Array.isArray(data) ? data : [];
  notice = '';
  render();
}

function typeIcon(key,source='./assets/assessment-modules.svg'){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  svg.setAttribute('viewBox','0 0 160 128');svg.setAttribute('aria-hidden','true');
  const url=window.BAMCO_RELEASE?.asset(source)||source;
  use.setAttribute('href',url+'#'+key);svg.append(use);return svg;
}
function renderCategories(){
  const grid=node('div','','gate-grid four assessment-type-grid');
  for(const type of types){
    const card=node('button','','gate-card assessment-type-card');card.type='button';card.dataset.type=type;
    const count=rows.filter(row=>row.assessment_type===type).length;
    const illustration=node('span','','gate-illustration');illustration.setAttribute('aria-hidden','true');illustration.append(typeIcon(type));
    card.append(illustration,node('strong',tr(type)),node('span',count.toLocaleString(locale())+' '+tr('assessmentCount'),'gate-cta'));
    card.onclick=()=>navigate('active',true,type);grid.append(card);
  }
  hub.append(grid);
}
function openCreate(){
  if(!canCreate()||hub.querySelector('dialog[open]'))return;
  const dialog=node('dialog','','assessment-create-panel portal-dialog'),form=node('form','','assessment-create-form portal-dialog-body portal-editor');
  const heading=node('h2',tr('newAssessmentTitle'));heading.id='createTestTitle';
  dialog.setAttribute('aria-labelledby',heading.id);
  const head=node('div','','portal-dialog-head'),caption=node('div','','portal-heading');
  caption.innerHTML='<svg class="portal-head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="14" height="16" rx="2"/><rect x="8" y="3" width="8" height="4" rx="1"/><path d="M9 14h6m-3-3v6"/></svg>';
  caption.append(heading);
  const close=node('button','×','portal-dialog-close');close.type='button';close.setAttribute('aria-label',tr('closeDialog'));close.onclick=()=>dialog.close();
  head.append(caption,close);
  const title=field('text','name');title.maxLength=120;
  const label=node('label',tr('name'));label.append(title);
  const choices=node('fieldset','','assessment-type-picker');choices.append(node('legend',tr('chooseType')));
  async function loadPlanSettings(){
    const result=await requestRpc('bamco_functional_settings');
    if(!result.error)await loadExternal('./durability-planner.js');
    return result;
  }
  for(const type of types){
    const option=node('label'),radio=node('input');radio.type='radio';radio.name='assessmentType';radio.value=type;radio.required=true;
    option.append(radio,typeIcon(type),node('span',tr(type)));choices.append(option);
  }
  const actions=node('div','','assessment-create-actions portal-actions'),submit=node('button',tr('create'),'portal-primary assessment-create-action');
  submit.type='submit';
  const status=node('p');status.setAttribute('role','status');
  const back=button('back',()=>dialog.close());back.className='portal-secondary';
  const section=node('div','','portal-section assessment-create-section');section.append(label,choices);
  actions.append(submit,back);form.append(section,status,actions);
  dialog.append(head,form);hub.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  form.onsubmit=async event=>{
    event.preventDefault();const type=form.elements.assessmentType.value,name=title.value.trim();
    if(!types.includes(type)||!name||submit.disabled)return;
    submit.disabled=true;status.textContent=tr('saving');
    const settings=type==='drive'||type==='durability'?await loadPlanSettings().catch(()=>({error:true})):{};
    if(!dialog.isConnected||!dialog.open)return;
    if(settings.error){submit.disabled=false;status.textContent=tr('error');return}
    const definition=settings.data?.[type]?.definition;
    const planner=window.BAMCO_DURABILITY_PLANNER;
    const driveSettings=type==='drive'?planner.driveSettings(settings.data||{}):null;
    const config=type==='drive'?{drivePlanVersion:2,driveSettings,driveTarget:planner.driveTarget(driveSettings),driveDays:[],driveKm:0}
      :definition?{durabilitySettings:definition}:null;
    const {data,error}=await ownerRequest('create',{title:name,assessment_type:type,...(config?{snapshot:{config}}:{})});
    if(!dialog.isConnected||!dialog.open)return;
    submit.disabled=false;
    if(error||!data){status.textContent=tr('error');return}
    dialog.close();await navigate('active',true,type);
  };
  dialog.showModal();title.focus();
}
function renderRows(visibleRows,host,headingKey){
  const list = node('section','','assessment-list-section');
  const listHeading = node('div','','assessment-list-heading');
  listHeading.append(
    node('h2',tr(headingKey)),
    node('span',visibleRows.length.toLocaleString(locale())+' '+tr('assessmentCount'),'assessment-count')
  );
  list.append(listHeading);
  const grid = node('div','','assessment-card-grid');
  if (visibleRows.length === 1) grid.classList.add('is-single');
  list.append(grid);
  if (!visibleRows.length && !notice) {
    const empty = node('div','','assessment-empty-state');
    empty.append(node('span','✓','assessment-empty-icon'),node('p',tr('empty')));
    grid.append(empty);
  }
  for (const row of visibleRows) {
    const item = node('article','','surface assessment-row');
    const top = node('div','','assessment-row-top');
    const active = row.status === 'active';
    top.append(
      node('span',tr(active ? 'activeStatus' : 'completedStatus'),'assessment-status '+(active ? 'is-active' : 'is-completed')),
      node('small',tr('created')+': '+formatDate(row.created_at),'assessment-row-meta')
    );
    const heading = node('div','','assessment-row-heading');
    heading.append(node('bdi',row.title,'assessment-row-title'));
    const actions = node('div','','assessment-row-actions');
    const open=node('a',tr('open'),'assessment-action assessment-open-action');
    open.href=caseURL(row.id);
    if(canOpenCase(row.assessment_type)) actions.append(open);
    if(can('setup')) actions.append(button('rename',()=>{
      const title = prompt(tr('name'),row.title)?.trim();
      if (title && title.length <= 120 && title !== row.title) mutate(row,{title});
    },'assessment-action assessment-secondary-action'));
    if(can('setup')&&can('active')&&can('history')){
      const finish=button(active?'finish':'reopen',async()=>{
        if(active&&!confirm(row.title+'\n'+tr('confirmFinish')))return;
        finish.disabled=true;
        try{await mutate(row,{status:active?'completed':'active'})}finally{finish.disabled=false}
      },'assessment-action '+(active?'assessment-finish':'assessment-secondary-action'));
      actions.append(finish);
    }
    if(portal.user.admin) actions.append(button('remove',()=>{if(confirm(tr('confirm')))mutate(row,null)},'assessment-action assessment-delete-action'));
    item.append(heading,top,actions);
    grid.append(item);
  }
  host.append(list);
}

async function mutate(row,values) {
  const generation = syncGeneration;
  const {data,error} = await ownerRequest(values ? 'edit' : 'delete',{id:row.id,revision:row.revision,...values});
  if (generation !== syncGeneration) return;
  if (error || !data) {report(error || tr('conflict'));return}
  if(values?.status==='completed')await navigate('history');
  else await navigate(screen,true,category);
}

async function openAssessment(id) {
  const retry=$('caseRetry');
  const caseView=$('caseView');
  const entry=$('caseEntry');
  retry.hidden=true;
  notice='';
  render();
  try {
    if(!id)throw new Error('Missing case ID');
    const [result]=await Promise.all([ownerRequest('open',{id}),loadEditor(),loadDictionary(language)]);
    if(result.error || result.data?.id!==id)throw result.error || new Error('Case unavailable');
    const data=result.data;
    const optionsOnly=equipmentOnly();
    // Read the same catalog as Settings before displaying or exporting this case.
    if(can('equipment')||!can('equipment-custom'))await window.BAMCO_EQUIPMENT_STORE.load();
    if(!optionsOnly&&(!data.assessment_type||['drive','durability'].includes(data.assessment_type)))await window.BAMCO_BANKS.loadRoutes();
    if(!data.snapshot || typeof data.snapshot!=='object' || Array.isArray(data.snapshot))throw new Error('Invalid case snapshot');
    if(data.status==='active')await window.BAMCO_QUESTION_BANK.refreshAssigned?.(data.snapshot);
    let requested;
    do {requested=language;await loadDictionary(requested)} while(requested!==language);
    current={...data,snapshot:structuredClone(data.snapshot)};
    window.BAMCO_COMMENTS?.installCase?.(current.id,data.reviewedTexts);
    delete current.reviewedTexts;
    syncState='';
    $('assessmentName').textContent=data.title;
    $('assessmentName').classList.toggle('assessment-name-latin',!/[\u0600-\u06ff]/.test(data.title));
    $('assessmentShare').disabled=false;
    $('assessmentStop').disabled=true;
    $('assessmentGps').classList.toggle('hidden',data.status!=='active'||!canTrack(current?.assessment_type));
    window.BAMCO_I18N?.setLanguage(language);
    app.setDriveSettings(null);
    app.setDurabilitySettings(null);
    if(!optionsOnly&&['drive','durability'].includes(data.assessment_type)&&data.status==='active'){
      const {data:settings,error}=await requestRpc('bamco_functional_settings');
      if(error)throw error;
      if(data.assessment_type==='drive')app.setDriveSettings(settings?.drive?.definition||null);
      else app.setDurabilitySettings(settings?.durability?.definition||null);
    }
    if(!optionsOnly){
      const frozen=data.status==='completed'&&data.snapshot.assessmentFreeze;
      window.BAMCO_WEIGHTING_POLICY.active=frozen?frozen.policy:(await window.BAMCO_WEIGHTING_POLICY.request(requestRpc)).effective;
    }
    app.open(data.snapshot,queueSave,data.status!=='active',can,data.assessment_type,{liveScores:true});
    render();
    editor.classList.remove('hidden');
    entry.hidden=true;
    caseView.hidden=false;
    window.scrollTo({top:0,behavior:'instant'});
  } catch(error) {
    console.error(error);
    current=null;
    editor.classList.add('hidden');
    caseView.hidden=true;
    entry.hidden=false;
    notice='caseError';
    retry.hidden=!id;
    render();
  }
}

function queueSave(snapshot) {
  recovery=null;pending = structuredClone(snapshot);
  if(syncState!=='overlap' && syncState!=='unavailable') flush();
}

let overlapReview=null,recovery=null;

function showOverlaps(host) {
  const review=overlapReview;
  const fieldNames={score:['نمره','Score','评分'],note:['یادداشت','Note','备注'],photo:['تصویر','Photo','图片']};
  const valueText=value=>{
    if(typeof value==='string' && value.startsWith('data:image/'))return '📷';
    if(value && typeof value==='object')return Array.isArray(value) ? '('+value.length+')' : Object.keys(value).join('، ');
    return value===undefined ? '—' : String(value);
  };
  for(const {path,mine,theirs} of review.conflicts){
    const line=document.createElement('div');
    line.dir='auto';
    const testId=path[0]==='records'?path[1].split(':').slice(2).join(':'):null;
    const test=testId && app.currentTests?.().find(t=>t.id===testId);
    const field=fieldNames[path.at(-1)]?.[['fa','en','zh'].indexOf(language)] || path.at(-1);
    line.textContent=[test?.name || path.slice(0,-1).join(' / '),field].join(' · ')+' · '+tr('mine')+' («'+valueText(mine)+'») · '+tr('theirs')+' («'+valueText(theirs)+'»)';
    host.append(line);
  }
  for(const choice of ['mine','theirs'])host.append(button(choice,async()=>{
    if(current!==review.row || saving)return;
    await flush({...review,choice});
    if(current===review.row && syncState==='saved'){
      const status=$('dayScoresSave')?.querySelector('[role=status]') || $('assessmentSync');
      status.textContent=tr('confirmed');
    }
  }));
}

async function flush(decision) {
  if(saving)return saving;
  if(!current || !pending || syncState==='unavailable' || syncState==='driveConflict')return;
  if(syncState==='overlap' && !decision?.choice)return;
  const row=current;
  saving=(async()=>{
    let retries=0;
    while(current===row && pending){
      const snapshot=pending;
      pending=null;
      syncState='saving';
      render();
      const {data,error}=await ownerRequest('save',{id:row.id,revision:row.revision,snapshot});
      if(current!==row)return;
      if(!error && Number.isInteger(data?.revision)){
        row.snapshot=snapshot;
        row.revision=data.revision;
        row.updated_at=data.updated_at||row.updated_at;
        announceRevision(row);
        if(!pending&&recovery?.row===row)app.applyReconciledSnapshot(structuredClone(snapshot),recovery.submitted);
        recovery=null;
        overlapReview=null;
        syncState='saved';
        retries=0;
        continue;
      }
      pending??=snapshot;
      if(recovery?.row!==row)recovery={row,submitted:pending};
      if(error || ++retries>3){syncState='unsaved';return}
      const latest=await ownerRequest('open',{id:row.id});
      if(current!==row)return;
      if(latest.error){syncState='unsaved';return}
      const server=latest.data;
      if(!server || server.id!==row.id || server.status!=='active' || !server.snapshot || !Number.isInteger(server.revision)){
        syncState='unavailable';return;
      }
      const submitted=pending;
      if(row.assessment_type==='drive' && window.BAMCO_RECONCILE.driveConflict(row.snapshot,submitted,server.snapshot)){
        // A field-by-field choice could silently move answers to a different
        // road. Keep this editor on its original revision until it reopens.
        overlapReview=null;
        syncState='driveConflict';
        return;
      }
      const merged=window.BAMCO_RECONCILE(row.snapshot||{},submitted,server.snapshot,decision?.choice==='theirs',row.id);
      if(merged.conflicts.length){
        const approved=decision?.choice && decision.row===row && decision.revision===server.revision &&
          JSON.stringify(decision.conflicts)===JSON.stringify(merged.conflicts);
        if(!approved){
          overlapReview={row,revision:server.revision,conflicts:merged.conflicts};
          syncState='overlap';return;
        }
      }
      decision=null;
      overlapReview=null;
      row.snapshot=server.snapshot;
      row.revision=server.revision;
      pending=structuredClone(merged.snapshot);
      // The next checkbox click must start from the merged list, even during the retry.
      if(document.body.dataset.view==='equipment'){
        app.applyReconciledSnapshot(structuredClone(pending),submitted);
        recovery=null;
      }
    }
  })();
  try{await saving}finally{saving=null;render()}
}

if(editor) $('assessmentBack').onclick = async () => {
  const row = current;
  if(saving)await saving;
  if (!row || current !== row) return;
  if (pending && !confirm(tr('leave'))) return;
  if (watch !== null || locationSession) await stopGps();
  if (current !== row) return;
  const next = current.status === 'active' ? 'active' : 'history';
  pending = null;
  const listURL=new URL('./?view='+next,location.href);
  if(next==='active'&&row.assessment_type)listURL.searchParams.set('type',row.assessment_type);
  const source=document.referrer?new URL(document.referrer):null;
  if(!history.state?.from&&source?.origin===listURL.origin&&source.pathname===listURL.pathname&&source.searchParams.get('view')===next&&history.length>1)history.back();
  else location.replace(listURL.href);
};

function setGpsStatus(key) {
  gpsStatus = key;
  $('assessmentGpsStatus').textContent = key ? tr(key) : '';
}

function gpsUpdate(operation,values = {}) {
  const id = current?.id;
  const session = locationSession;
  if (!id || !session) return Promise.resolve(false);
  gpsWrite = gpsWrite.then(async () => {
    const {data,error} = await ownerRequest(operation,{id,session,...values});
    return !error && Boolean(data);
  }).catch(()=>false);
  return gpsWrite;
}

function firstPosition(options) {
  return new Promise((resolve,reject)=>{
    if (!navigator.geolocation) {reject(new Error('Geolocation unavailable'));return}
    navigator.geolocation.getCurrentPosition(resolve,reject,options);
  });
}

if(editor) $('assessmentGps').onsubmit = async event => {
  event.preventDefault();
  if (document.body.dataset.view!=='modules'||!current||current.status!=='active'||!canTrack(current.assessment_type)||watch!==null||locationSession)return;
  if (!navigator.geolocation) {setGpsStatus('gpsError');return}
  const row = current;
  const generation = ++gpsGeneration;
  const options = {enableHighAccuracy:true,maximumAge:5000,timeout:20000};
  $('assessmentBack').disabled = true;
  $('assessmentShare').disabled = true;
  setGpsStatus('locationRequest');
  let first;
  try {
    first = await firstPosition(options);
  } catch (error) {
    console.error(error);
    $('assessmentBack').disabled = false;
    $('assessmentShare').disabled = false;
    setGpsStatus('gpsError');
    return;
  }
  if (current !== row || generation !== gpsGeneration) return;
  const session = randomKey();
  const start = await ownerRequest('gps_start',{id:row.id,session});
  $('assessmentBack').disabled = false;
  if (start.error || !start.data) {
    $('assessmentShare').disabled = false;
    setGpsStatus('error');
    return;
  }
  locationSession = session;
  $('assessmentStop').disabled = false;
  setGpsStatus('keepOpen');
  let last = 0;
  let writing = false;
  const publish = async position => {
    if (generation !== gpsGeneration || writing || Date.now()-last < 4000) return;
    writing = true;
    last = Date.now();
    const coords = position.coords;
    const ok = await gpsUpdate('gps_point',{
      latitude:coords.latitude,
      longitude:coords.longitude,
      accuracy:Math.max(0,coords.accuracy||0)
    });
    writing = false;
    if (generation === gpsGeneration) setGpsStatus(ok?'keepOpen':'gpsError');
  };
  await publish(first);
  const onLocationError = error => {
    console.error(error);
    if (generation === gpsGeneration) setGpsStatus('gpsError');
  };
  watch = navigator.geolocation.watchPosition(publish,onLocationError,options);
  heartbeat = setInterval(()=>navigator.geolocation.getCurrentPosition(publish,onLocationError,options),30000);
};

async function stopGps() {
  ++gpsGeneration;
  clearInterval(heartbeat);
  heartbeat = null;
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  const session = locationSession;
  if (!session) {
    $('assessmentShare').disabled = false;
    $('assessmentStop').disabled = true;
    setGpsStatus('');
    return true;
  }
  const ok = await gpsUpdate('gps_stop');
  locationSession = '';
  $('assessmentShare').disabled = false;
  $('assessmentStop').disabled = true;
  setGpsStatus(ok ? '' : 'error');
  return ok;
}
if(editor) $('assessmentStop').onclick = stopGps;

function closeLocationView() {
  if (!locationView) return;
  clearInterval(locationView.timer);
  for (const card of locationView.cards.values()) card.dispose();
  locationView = null;
}

function openLocationView() {
  const grid = node('div','','location-grid');
  const summary = node('div','','location-summary');
  const status = node('span',tr('load'));
  status.setAttribute('role','status');
  summary.append(status,node('span',tr('locationInterval'),'location-interval'));
  hub.append(summary,grid);
  const view = {grid,status,cards:new Map(),busy:false,timer:null};
  locationView = view;
  view.timer = setInterval(()=>refreshLocations(view),10000);
  refreshLocations(view);
}

function addLocationCard(view,point,coords) {
  const figure = node('figure','','location-card');
  const panel = node('div','','location-map');
  const caption = node('figcaption');
  const title = node('strong');
  title.dir = 'auto';
  title.id = 'location-title-'+point.assessment_id;
  panel.setAttribute('role','region');
  panel.setAttribute('aria-labelledby',title.id);
  const time = node('time');
  caption.append(title,time);
  figure.append(panel,caption);
  view.grid.append(figure);

  const map = L.map(panel,{zoomControl:false}).setView(coords,15);
  L.control.zoom({zoomInTitle:tr('zoomIn'),zoomOutTitle:tr('zoomOut')}).addTo(map);
  map.on('popupopen',()=>panel.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label',tr('closeDialog')));
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  const icon = L.divIcon({className:'location-pin',iconSize:[22,22],iconAnchor:[11,11]});
  const marker = L.marker(coords,{icon}).addTo(map);
  const resize = window.ResizeObserver && new ResizeObserver(()=>map.invalidateSize({animate:false}));
  resize?.observe(panel);
  const card = {figure,title,time,map,marker,dispose(){
    resize?.disconnect();
    map.remove();
    figure.remove();
  }};
  view.cards.set(point.assessment_id,card);
  return card;
}

function updateLocationCards(view,points) {
  const active = new Set();
  for (const point of points) {
    if (!point.assessment_id || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) continue;
    const id = point.assessment_id;
    active.add(id);
    const coords = [point.latitude,point.longitude];
    const card = view.cards.get(id) || addLocationCard(view,point,coords);
    if (!card.marker.getLatLng().equals(coords)) {
      card.marker.setLatLng(coords);
      if (!card.map.getBounds().contains(coords)) card.map.panTo(coords,{animate:false});
    }
    card.title.textContent = point.title;
    card.marker.getElement().setAttribute('aria-label',point.title);
    card.time.dateTime = point.recorded_at || '';
    const updated = formatDate(point.recorded_at);
    card.time.textContent = updated ? tr('position')+' · '+updated : '';
    const popup = node('div','','assessment-map-popup');
    popup.dir = document.documentElement.dir;
    popup.append(node('strong',point.title),node('span',updated));
    if (Number.isFinite(point.accuracy_m)) {
      popup.append(node('span',tr('accuracy')+' · '+Math.round(point.accuracy_m).toLocaleString(locale())+' '+tr('metres')));
    }
    if (card.marker.getPopup()) card.marker.setPopupContent(popup);
    else card.marker.bindPopup(popup);
  }
  for (const [id,card] of view.cards) {
    if (active.has(id)) continue;
    card.dispose();
    view.cards.delete(id);
  }
  view.status.textContent = active.size ? active.size.toLocaleString(locale())+' '+tr('liveCount') : tr('gpsWait');
}

async function refreshLocations(view) {
  if (view.busy || locationView !== view) return;
  view.busy = true;
  try {
    const [result] = await Promise.all([
      requestRpc('bamco_live_locations'),
      loadStyles('map'),
      window.L ? Promise.resolve() : loadExternal('./vendor/leaflet-1.9.4.js')
    ]);
    if (locationView !== view) return;
    if (result.error) {
      if ([401,403].includes(result.error.status)) updateLocationCards(view,[]);
      throw result.error;
    }
    if (!Array.isArray(result.data)) throw Error('Invalid location response');
    updateLocationCards(view,result.data);
  } catch {
    if (locationView === view) view.status.textContent = tr(view.cards.size ? 'locationStale' : 'error');
  } finally {
    view.busy = false;
  }
}

let languageRequest=0;
for (const control of languageButtons) control.onclick = async () => {
  const next = control.dataset.language;
  const request = ++languageRequest;
  // Do not discard unsaved mileage or route edits on a language change.
  const panel=hub?.querySelector('#functional-settings-form')?.closest('[data-localize]');
  if (current || panel || (hub && window.BAMCO_I18N)) {
    try { await (panel?localizePanel(panel,next):loadDictionary(next)) }
    catch { if(request===languageRequest) alert(tr('error')); return }
  }
  if (request!==languageRequest) return;
  language = next;
  try {localStorage.setItem('bamco-assessment-language',language)} catch {}
  render(panel);
};
let sessionEnded=false;
// Notify other dashboard tabs only after the server has committed a change.
// Neither the browser channel nor Realtime carries assessment contents.
let liveBoard=null,paused=false;
function localChannel(row){
  try{return new BroadcastChannel('bamco-case:'+row.id)}catch{return null}
}
function announceRevision(row){
  const bus=localChannel(row);
  try{bus?.postMessage({revision:row.revision})}catch{}finally{bus?.close()}
}
function stopBoard(){
  const live=liveBoard;
  liveBoard=null;
  if(!live)return;
  clearTimeout(live.timer);
  live.bus?.close();
  live.disconnect?.();
  live.controller?.abort();
  if(live.failed&&$('assessmentSync')?.textContent===tr('boardOffline'))$('assessmentSync').textContent='';
}
function boardActive(live){
  return liveBoard===live && live.row===current && live.page===app.editSession() &&
    !sessionEnded&&!paused&&!document.hidden&&document.body.dataset.view==='results';
}
function boardBusy(live){
  const page=live.page;
  return pending||saving||overlapReview||app.hasPendingImages()||
    Object.keys(page.records).length||Object.keys(page.missions).length||
    document.activeElement?.matches('#assessmentDashboard :is(input[type=text],textarea)');
}
function scheduleBoard(live,delay){
  clearTimeout(live.timer);
  if(boardActive(live))live.timer=setTimeout(()=>checkBoard(live),delay??(live.online?15000:3000));
}
function syncWarning(live,failed){
  if(!boardActive(live)||live.failed===failed)return;
  live.failed=failed;
  render();
}
function checkBoard(live){
  if(!boardActive(live))return;
  if(live.request){live.again=true;return live.request}
  clearTimeout(live.timer);
  if(boardBusy(live)){scheduleBoard(live,900);return}
  const row=live.row,revision=row.revision;
  const fresh=()=>{
    if(!boardActive(live))return false;
    if(row.revision===revision&&!boardBusy(live))return true;
    live.again=true;return false;
  };
  const controller=live.controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),20000);
  live.request=(async()=>{
    const check=await requestRpc('bamco_assessment_revision',{case_id:row.id},controller.signal);
    if(!fresh())return;
    if(check.error||!Number.isInteger(check.data?.revision)||check.data.status!==row.status){
      syncWarning(live,true);return;
    }
    syncWarning(live,false);
    if(check.data.revision<=revision)return check.data.revision===revision;
    const {data,error}=await ownerRequest('open',{id:row.id},controller.signal);
    if(!fresh())return;
    if(error||data?.id!==row.id||data.status!==row.status||!Number.isInteger(data.revision)||
       data.revision<check.data.revision||!data.snapshot||typeof data.snapshot!=='object'||Array.isArray(data.snapshot)){
      syncWarning(live,true);return;
    }
    // Reuse the current edit session: keep the dashboard tab, filters and chart selection.
    const snapshot=structuredClone(data.snapshot);
    await window.BAMCO_QUESTION_BANK.refreshAssigned?.(snapshot);
    if(!fresh())return;
    Object.assign(row,data);
    $('assessmentName').textContent=row.title;
    $('assessmentName').classList.toggle('assessment-name-latin',!/[\u0600-\u06ff]/.test(row.title));
    app.applyReconciledSnapshot(snapshot);
    return true;
  })().catch(()=>syncWarning(live,true)).finally(()=>{
    clearTimeout(timeout);live.controller=null;live.request=null;
    const immediate=live.again;
    live.again=false;
    scheduleBoard(live,immediate?0:live.failed?4500:undefined);
  });
  return live.request;
}
function watchBoard(force=false){
  if(!current||current.status!=='active'||paused||sessionEnded||document.hidden||
     document.body.dataset.view!=='results'||!app.editSession?.()||!can('results')){
    stopBoard();return;
  }
  if(liveBoard&&boardActive(liveBoard)){
    if(force)checkBoard(liveBoard);
    return;
  }
  stopBoard();
  const live=liveBoard={row:current,page:app.editSession(),bus:localChannel(current),failed:false};
  const notify=revision=>{
    if(boardActive(live)&&Number.isInteger(revision)&&revision>live.row.revision)checkBoard(live);
  };
  if(live.bus)live.bus.onmessage=event=>notify(event.data?.revision);
  checkBoard(live);
  live.disconnect=portal.watchAssessment?.(current.id,notify,online=>{
    if(!boardActive(live))return;
    live.online=online;
    // Check once after joining to cover the interval before the subscription started.
    if(online)checkBoard(live);else scheduleBoard(live,1500);
  });
}
if(editor){
  document.addEventListener('bamco:render',()=>watchBoard());
  document.addEventListener('bamco:assessment-close',stopBoard);
  document.addEventListener('visibilitychange',()=>watchBoard(true));
  window.addEventListener('focus',()=>watchBoard(true));
  window.addEventListener('online',()=>watchBoard(true));
  window.addEventListener('pagehide',()=>{paused=true;stopBoard()});
  window.addEventListener('pageshow',()=>{paused=false;watchBoard(true)});
}

document.addEventListener('bamco:session-expired',()=>{
  sessionEnded=true;stopBoard();
  ++gpsGeneration;clearInterval(heartbeat);
  if(watch!==null)navigator.geolocation?.clearWatch(watch);
  watch=null;closeLocationView();
});
window.addEventListener('beforeunload',event => {
  if(sessionEnded)return;
  if (pending || saving || watch !== null || window.BAMCO_EXPERT_OPINIONS?.hasDraft()) {event.preventDefault();event.returnValue = ''}
});

window.BAMCO_CASES={
 async verifyReport(){
  if(current?.status!=='active')return true;
  const live=liveBoard;
  if(!live||!boardActive(live))return false;
  // A poll started before the export may have missed a just-completed save.
  if(live.request)await live.request;
  if(saving)await saving;
  if(!boardActive(live)||boardBusy(live))return false;
  return !!await checkBoard(live)&&boardActive(live)&&!boardBusy(live);
 },
 async approveSuggestion(args){
  const row=current;
  if(!row||row.id!==args.caseId||row.status!=='active'||app.isReadOnly()||portal.user?.admin!==true)throw Error('case_closed');
  const submitted=app.snapshot();
  if(!await this.saveNow(submitted))throw Error('case_changed');
  if(current!==row||pending||saving)throw Error('case_changed');
  const revision=row.revision;
  const {data,error}=await requestRpc('bamco_alignment_approve',{args:{...args,revision}});
  if(error||!data?.ok)throw Error(data?.error||'approval_failed');
  if(data.bankRow)window.BAMCO_QUESTION_BANK.mergeRow(data.bankRow);
  if(current===row&&row.revision===revision&&!pending&&!saving){
   Object.assign(row,data.case);syncState='saved';announceRevision(row);
   app.applyReconciledSnapshot(structuredClone(row.snapshot),submitted);
  }else if(current===row){watchBoard(true)}
  return data;
 },
 async prepareReportLanguage(locale){
  if(!['fa','en','zh'].includes(locale))throw Error('Unsupported report language');
  await Promise.all([loadDictionary(locale),window.BAMCO_TYPE?.ready(locale)]);
 },
 hasUnsaved(){return Boolean(pending||saving||window.BAMCO_EXPERT_OPINIONS?.hasDraft())},
 async confirmSave(){
  const row=current;
  if(!row||row.status!=='active'||app.isReadOnly())return false;
  // Drain the existing autosave queue, including retries, without replacing conflict data.
  if(pending||saving)await flush();
  if(current!==row||pending||saving||(syncState&&syncState!=='saved'))return false;
  // A revision can advance even when the server filters a field out of a save.
  const key='equipment:general', expected=app.mission(key), revision=row.revision;
  const {data,error}=await ownerRequest('open',{id:row.id});
  if(error||current!==row||pending||saving||row.revision!==revision||data?.id!==row.id||
     data.status!=='active'||!Number.isInteger(data.revision)||data.revision<revision)return false;
  const stored=data.snapshot?.missions?.[key];
  if(stored&&Object.keys(stored).length===Object.keys(expected).length&&
     Object.keys(expected).every(id=>stored[id]===expected[id]))return true;
  // Keep the user's choices available for a retry without overwriting a newer revision.
  if(data.revision===revision){
    pending=structuredClone(row.snapshot);
    pending.missions={...pending.missions,[key]:structuredClone(expected)};
    syncState='unsaved';
    render();
  }
  return false;
 },
 async saveNow(snapshot){
  if(!current||current.status!=='active'||app.isReadOnly()||syncState==='driveConflict')return false;
  const row=current;
  const replan=row.assessment_type==='drive' && row.snapshot?.config?.driveApproved &&
    window.BAMCO_RECONCILE.drivePlanChanged(row.snapshot,snapshot);
  // The setup editor rolls back an unconfirmed plan. Do not mix that
  // transaction with a queued score or let Retry restore a rejected plan.
  if(replan&&(pending||saving))return false;
  const proposal=structuredClone(snapshot);
  recovery=null;pending=proposal;
  if(syncState==='overlap')syncState='unsaved';
  try{await flush()}
  finally{
   if(replan&&current===row&&pending){
    if(pending!==proposal||syncState==='overlap')syncState='driveConflict';
    if(pending===proposal)pending=null;
    overlapReview=null;recovery=null;
    render();
   }
  }
  return current===row&&!pending&&syncState==='saved';
 },
 saveStatus(){return syncState},
 current(){return current?{id:current.id,title:current.title,status:current.status,createdAt:current.created_at,updatedAt:current.updated_at,revision:current.revision}:null},
 async listCompleted(){
  const {data,error}=await loadList('completed',true);
  if(error)throw error;
  return Array.isArray(data)?data.filter(row=>row.status==='completed'):[];
 },
 async listActive(){const {data,error}=await loadList('active',true);if(error)throw error;return Array.isArray(data)?data:[]},
 async read(id){const {data,error}=await ownerRequest('open',{id});if(error||!data)throw error||new Error('پرونده در دسترس نیست.');return data}
};
window.BAMCO_WORKSPACE_READY=true;
$('brandIcon').href=document.querySelector('.brand-logo').src;
render();
portal.configureSections?.(Object.fromEntries(settingCards.filter(key=>key!=='users').map(key=>[key,labels[key]])));
portal.start(()=>{
if (hub) {
  window.addEventListener('popstate',()=>navigate(listScreen(),false,urlCategory()));
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  navigate(listScreen(),true,urlCategory());
} else if (editor) {
  const query=new URLSearchParams(location.search);
  const id=query.get('id');
  $('brandIcon').href=document.querySelector('.brand-logo').src;
  $('caseReturn').href=query.get('from')==='history'?'./?view=history':'./?view=active'+(urlCategory()?'&type='+urlCategory():'');
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
  $('caseRetry').onclick=()=>openAssessment(id);
  openAssessment(id);
}
},language);
})();

