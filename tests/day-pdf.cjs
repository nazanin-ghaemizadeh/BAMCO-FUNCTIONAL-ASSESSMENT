const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('fs'),assert=require('assert');
(async()=>{
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));const w=new JSDOM(fs.readFileSync('case.html','utf8'),{url:'https://example.test',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}).window,d=w.document;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.structuredClone=structuredClone;w.fetch=async()=>{throw Error('offline')};
for(const name of ['translations-en.js','translations-zh.js','planning-translations.js','dashboard-translations.js','pre-drive-checklist.js','i18n.js','data.js','durability-planner.js','legacy-planner.js','route-map.js','review-contract.js','workbook-metadata.js','report-model.js','app.js','dropdowns.js','polish.js','day-workflow.js','day-pdf.js'])w.eval(fs.readFileSync(name,'utf8'));
const cssLoader=setInterval(()=>d.querySelectorAll('.day-pdf-frame').forEach(f=>f.contentDocument.querySelectorAll('link').forEach(l=>l.dispatchEvent(new w.Event('load')))),5);
let writes=0;const api=w.BAMCO_ASSESSMENT,click=s=>{require('./navigation.cjs')(d,s);if(s==='[data-open="results"]'&&d.getElementById('assessmentDashboard'))return;assert(d.querySelector(s),s);d.querySelector(s).click()};api.open({setupComplete:true},()=>writes++,false);click('[data-open="drive"]');click('[data-day="1"]');assert(!d.getElementById('dayQuestionsPdf'));click('[data-daysection="scores"]');assert(d.getElementById('dayQuestionsPdf'));const all=api.currentTests();assert(all.length>12);const mission=api.mission('drive:1');api.setMission('drive:1',{...mission,customTests:[{id:'custom-pdf',cat:all[0].cat,sub:all[0].sub,name:'USER TITLE',profile:'USER METHOD',score:7,note:'USER NOTE'}]});writes=0;const before=JSON.stringify(api.snapshot());const first=api.dayQuestionCards();assert.equal(first.length,all.length);click('[data-category]:not([data-category="همه"])');d.getElementById('questionSearch').value='not found';d.getElementById('questionSearch').dispatchEvent(new w.Event('input',{bubbles:true}));
const data=w.BAMCO_DAY_PDF.collect();assert.equal(data.cards.length,all.length+1);assert.equal(data.cards.at(-1).id,'custom-pdf');assert.equal(new Set(data.cards.map(c=>c.id)).size,data.cards.length);
const captured=[];class FakePDF{constructor(){this.pages=1;this.images=[]}setProperties(p){this.props=p}addImage(...args){this.images.push(args)}addPage(){this.pages++}setPage(){}setFont(){}setFontSize(){}setTextColor(){}text(){}output(){assert.equal(this.images.length,data.cards.length+this.pages);assert(this.pages>1);return new w.Blob(['PDF'])}}
await w.BAMCO_DAY_PDF.create(data,{PDF:FakePDF,capture:async(node,options)=>{if(node.dataset.pdfTest)captured.push({id:node.dataset.pdfTest,text:node.textContent});assert.equal(options.useCORS,true);return {width:1120,height:node.matches('header')?210:540,toDataURL:()=>"data:image/jpeg;base64,QA"}}});assert.equal(captured.length,data.cards.length);assert(captured.at(-1).text.includes('USER NOTE'));assert(!d.querySelector('.day-pdf-stage'));assert.equal(writes,0);assert.equal(JSON.stringify(api.snapshot()),before);
for(const lang of ['en','zh']){
 const zh=lang==='zh',texts=[],calls=[];
 const translated={ 'نمونه عنوان':zh?'自定义标题':'Custom title','نمونه یادداشت':zh?'已审核的备注':'Reviewed note' };
 const mixed='۰١۲٣۴٥۶٧۸٩ · ۹٫۵٪';
 const latin='0123456789 · 9.5%';
 translated['R8']=translated['نمونه یادداشت']+' '+mixed;
 translated['نمونه یادداشت']+=' '+mixed;
 w.BAMCO_COMMENTS={reviewed:(value,l)=>translated[value]??null,translate:async(value,l)=>{calls.push(value);return zh?'自定义方法':'Custom method'}};
 const cards=data.cards.map(c=>({...c,html:c.html.replace('USER TITLE','نمونه عنوان').replace('USER METHOD','روش تازه کاربر').replace('USER NOTE','نمونه یادداشت')}));
 const fixture={...data,cards,lang,route:'شهری',title:'R8'};
 class LocalizedPDF extends FakePDF{
  setProperties(p){assert(p.title.includes(latin));assert(!/[۰-۹٠-٩]/.test(JSON.stringify(p)));super.setProperties(p)}
 }
 await w.BAMCO_DAY_PDF.create(fixture,{PDF:LocalizedPDF,capture:async node=>{
  texts.push(node.textContent);
  assert.equal(node.ownerDocument.documentElement.dir,'ltr');
  return {width:1120,height:node.matches('header')?210:540,toDataURL:()=>'data:image/jpeg;base64,QA'};
 }});
 assert.deepEqual(calls,['روش تازه کاربر']);
 assert(texts[0].includes(zh?'第1天':'Day 1'));
 assert(texts[0].includes(latin));
 assert(texts.at(-1).includes(translated['نمونه یادداشت'].replace(mixed,latin)));
 assert(texts.at(-1).includes(translated['نمونه عنوان']));
 assert(texts.at(-1).includes(zh?'自定义方法':'Custom method'));
 for(const text of texts)assert(!/\p{Script=Arabic}/u.test(text),text.slice(0,350));
 assert.equal(JSON.stringify(api.snapshot()),before);
 delete w.BAMCO_COMMENTS;
}
const downloads=[];api.exportFile=(blob,name)=>downloads.push(name);w.html2canvas=async()=>{await new Promise(r=>setTimeout(r,2));return {width:1120,height:600,toDataURL:()=>"data:image/jpeg;base64,QA"}};w.jspdf={jsPDF:FakePDF};click('#dayQuestionsPdf');for(let i=0;i<200&&!downloads.length;i++)await new Promise(r=>setTimeout(r,10));assert.equal(downloads.length,1);assert(!d.getElementById('dayQuestionsPdfStatus'));assert(!d.getElementById('dayQuestionsPdf').disabled);
click('#assessmentTabActions button');assert(!d.getElementById('dayQuestionsPdf'));click('[data-daysection="form"]');assert(!d.getElementById('dayQuestionsPdf'));
api.open({setupComplete:true},()=>{throw Error('readonly')},true);click('[data-open="durability"]');click('[data-day="1"]');click('[data-daysection="scores"]');assert(!d.getElementById('dayQuestionsPdf').disabled);assert.equal(w.BAMCO_DAY_PDF.collect().context.tab,'durability');for(const lang of ['en','zh']){w.BAMCO_I18N.setLanguage(lang);await new Promise(r=>setTimeout(r,10));assert(!/[\u0600-\u06ff]/.test(d.getElementById('dayQuestionsPdf').getAttribute('aria-label')))}clearInterval(cssLoader);assert.deepEqual(errors,[]);w.close();console.log('PASS day PDF: all pages and categories, daily custom tests, notes, multipage packing, cleanup, read-only, no assessment changes, both modules and translated controls.');
})().catch(e=>{console.error(e);process.exit(1)});
