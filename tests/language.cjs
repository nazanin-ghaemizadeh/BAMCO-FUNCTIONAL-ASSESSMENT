const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('fs'),assert=require('assert');
(async()=>{const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>errors.push(e.message));const w=new JSDOM(fs.readFileSync('./case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}).window,d=w.document;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.confirm=()=>true;w.fetch=async()=>{throw Error('دریافت مسیر ممکن نشد.')};
for(const f of ['translations-en.js','translations-zh.js','planning-translations.js','dashboard-translations.js','pre-drive-checklist.js','persian-text.js','i18n.js','data.js','durability-planner.js','legacy-planner.js','route-bank-tools.js','route-map.js','review-contract.js','report-charts.js','workbook-metadata.js','report-model.js','app.js','dropdowns.js','polish.js','day-workflow.js','report-art.js','equipment-catalog.js','equipment.js','report-ui.js'])w.eval(fs.readFileSync('./'+f,'utf8'));
d.getElementById('portalGate').hidden=true;d.getElementById('workspaceMain').hidden=false;d.getElementById('caseEntry').hidden=true;d.getElementById('caseView').hidden=false;const api=w.BAMCO_ASSESSMENT,tick=()=>new Promise(r=>setTimeout(r,10)),click=s=>{require('./navigation.cjs')(d,s);if(s==='[data-open="results"]'&&d.getElementById('assessmentDashboard'))return;assert(d.querySelector(s),s);d.querySelector(s).click()},residuals=[];
function check(screen){w.BAMCO_I18N.apply();const walker=d.createTreeWalker(d.body,4);let n;while(n=walker.nextNode())if(n.parentElement&&!n.parentElement.closest('.hidden,script,style,textarea,input,[hidden]')&&/[\u0621-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]/.test(n.nodeValue))residuals.push({screen,text:n.nodeValue});}
const expected={
 fa:['مشخصات','آپشن‌ها و اکسسوری‌ها','شروع ارزیابی','داشبورد نتایج'],
 en:['Specifications','Options & accessories','Start assessment','Results dashboard'],
 zh:['车辆信息','选装配置与附件','开始评估','结果看板']
};
for(const mode of ['drive','durability','static','comprehensive']){
 api.open({setupComplete:true},()=>{},false,()=>true,mode);
 for(const lang of ['zh','en','fa']){
  w.BAMCO_I18N.setLanguage(lang);await tick();
  assert.deepEqual([...d.querySelectorAll('#moduleLanding .gate-card strong')].map(e=>e.textContent),expected[lang],mode+' '+lang);
  const captions=[...d.querySelectorAll('#moduleLanding .gate-cta')].map(e=>e.textContent);
  assert.equal(new Set(captions).size,4);
  assert(captions.every(c=>c.trim()&&!/[←→]/.test(c)&&(/[آ-ی]/.test(c)===(lang==='fa'))));
  assert.equal(d.documentElement.dir,lang==='fa'?'rtl':'ltr');
 }
}
const persian=/[آ-غف-يهپچژکگ\u06c0ی]/;
const legacy='پرونده\u0654 خودرو',plain='پرونده خودرو';
assert.equal(w.BAMCO_I18N.plainHeh('\u06c0 \u0629 \u06be \u06c1 ه\u0654 تأیید سؤال'), 'ه ه ه ه ه تأیید سؤال');
assert.equal(w.BAMCO_I18N.text(legacy,'fa'),plain);
const raw=d.createElement('span');raw.dataset.noTranslate='';raw.title=raw.textContent=legacy;
d.body.append(raw);w.BAMCO_I18N.apply(raw);
assert.equal(raw.title,plain);assert.equal(raw.textContent,plain);raw.remove();
const exact=d.createElement('span'),custom=d.createElement('span'),draft=d.createElement('textarea');
exact.dataset.translateExact=custom.dataset.translateExact='';
exact.textContent=draft.value=legacy;
custom.textContent=legacy+' آزمایشی';
d.body.append(exact,custom,draft);
for(const lang of ['en','zh','fa']){
 w.BAMCO_I18N.setLanguage(lang);
 assert.equal(exact.textContent,lang==='fa'?plain:w.BAMCO_TRANSLATIONS[lang][plain]);
 assert.equal(custom.textContent,plain+' آزمایشی','Do not partially translate a free-form route note');
 assert.equal(draft.value,legacy,'Do not rewrite an in-progress draft');
}
exact.remove();custom.remove();draft.remove();
{
 const raw='R8 ۴۰۲۷۰۴ | ٦٬٢٨٥ | ۹٫۵ | ٩٤٪ | ۱۴۰۵/۰۸/۰۱';
 const expected='R8 402704 | 6,285 | 9.5 | 94% | 1405/08/01';
 const note=d.createElement('span'),preview=d.createElement('span');
 note.className='report-user-text';note.textContent=note.title=raw;
 preview.dataset.reportLocale='zh';preview.textContent='第 123 页';
 d.body.append(note,preview);
 for(const lang of ['zh','en','fa']){
  w.BAMCO_I18N.setLanguage(lang);await tick();
  assert.equal(note.textContent,lang==='fa'?raw:expected);
  assert.equal(note.title,lang==='fa'?raw:expected);
  assert.equal(w.BAMCO_I18N.withLanguage('zh',()=>w.BAMCO_I18N.displayDigits(raw)),expected);
  assert.equal(preview.textContent,'第 123 页');
 }
 note.remove();preview.remove();
}
const fuel=d.getElementById('docFuel-urban');
w.BAMCO_I18N.setLanguage('fa');
for(const raw of ['9.5','۹٫۵','٩,٥']){
 fuel.value=raw;fuel.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.equal(fuel.value,'۹٫۵');
}
for(const locale of ['en','zh','fa']){
 w.BAMCO_I18N.setLanguage(locale);
 assert.equal(fuel.value,locale==='fa'?'۹٫۵':'9.5');
}
for(const lang of ['en','zh']){
 const audit=value=>{
   if(typeof value==='string')assert(!persian.test(w.BAMCO_I18N.text(value,lang)),lang+' '+value);
   else if(value && typeof value==='object')Object.values(value).forEach(audit);
 };
 audit(w.BAMCO_DATA.tests);
 audit(w.BAMCO_DATA.driveDays);
 audit(w.BAMCO_DATA.roadCatalog);
 audit(w.BAMCO_WORKBOOK);
 audit(['برنامه فاز ۲','۳ از ۱۴ سؤال پاسخ داده شده','صفحه ۱ از ۲۴','افزودن مسیر به روز ۵','پیمایش روز ۲، مسیر ۱']);

api.open({setupComplete:false},()=>{},false);d.querySelector('[data-open="setup"]').click();w.BAMCO_I18N.setLanguage(lang);await tick();check(lang+' setup');d.querySelectorAll('[data-doc-fuel]').forEach(field=>field.value='8.5');d.getElementById('vehicleForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
for(const tab of ['drive','durability']){click('[data-open="'+tab+'"]');await tick();check(lang+' calendar');click('[data-day="1"]');click('[data-daysection="route"]');await tick();check(lang+' route');api.open(api.snapshot(),()=>{},false);}
click('[data-open="supplementary"]');await tick();check(lang+' supplementary');assert.equal(d.documentElement.dir,'ltr');
}
// Exercise the real dashboard cascade, including switches after the tabs mount.
for(const link of d.querySelectorAll('link[data-shell-style],link[data-style="case"]')){
 const sheet=d.createElement('style');
 sheet.textContent=fs.readFileSync((link.dataset.href||link.getAttribute('href')).split('?')[0],'utf8');
 d.head.append(sheet);
}
api.open({setupComplete:true},()=>{},false,()=>true,'drive');
api.openDashboard('drive');
for(const lang of ['fa','zh','en','zh']){
 w.BAMCO_I18N.setLanguage(lang);await tick();
 const family=w.getComputedStyle(d.querySelector('#assessmentDashboard .report-content')).fontFamily;
 assert(family,lang+' dashboard font');
 for(const state of ['page','false']){
  const label=d.querySelector('#assessmentDashboard .report-tabs button[aria-current="'+state+'"] > span');
  assert(label,lang+' dashboard tab '+state);
  assert.equal(w.getComputedStyle(label).fontFamily,family,lang+' dashboard tab font '+state);
 }
}
assert.deepEqual(residuals,[]);console.log('PASS English and Chinese interface, dashboard fonts, route controls, static tests and LTR.');assert.deepEqual(errors,[]);w.close();})();
