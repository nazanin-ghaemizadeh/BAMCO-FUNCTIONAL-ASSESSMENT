(function(){
'use strict';
const catalogs=window.BAMCO_TRANSLATIONS||{en:{},zh:{}};
const nodeSources=new WeakMap(),attributeSources=new WeakMap(),reverse=new Map();
const indexes=new Map();
let language='fa';try{const saved=localStorage.getItem('bamco-assessment-language');if(['en','zh'].includes(saved))language=saved}catch{}
const digits=s=>String(s).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const latinDigits=window.BAMCO_LATIN_DIGITS||(value=>digits(value??'').replace(/٫/g,'.').replace(/٬/g,',').replace(/٪/g,'%').replace(/\u061c/g,''));
// Match older route descriptions before looking up their translations.
// Only remove combining hamza attached to heh, never other Persian letters.
const plainHeh=window.BAMCO_PLAIN_HEH||(value=>String(value??'').replace(/ه[\u0654\u0655]+|[\u0629\u06be\u06c0-\u06c3\u06d5\u06ff\ufba4-\ufbad\ufe93\ufe94\ufee9-\ufeec][\u0654\u0655]*/g,'ه'));
const canonical=s=>reverse.get(s.trim())||s;
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function indexFor(lang){
 const table=catalogs[lang];
 const existing=indexes.get(lang);
 if(existing?.table===table)return existing;
 for(const [source,target] of Object.entries(table))if(target)reverse.set(target.trim(),source);
 const keys=Object.keys(table).filter(k=>k.length>1&&/[\u0621-\u06ff]/.test(k)).sort((a,b)=>b.length-a.length);
 const fragments=new RegExp(keys.map(k=>(/^[\u0621-\u06ff]+$/.test(k)?'(?<![\\u0621-\\u06ff])'+escape(k)+'(?![\\u0621-\\u06ff])':escape(k))).join('|')||'(?!)','g');
 const index={table,fragments};
 indexes.set(lang,index);
 return index;
}
// Keep numbers in their grammatical position, especially for Chinese counts.
function message(source,lang){
 const zh=lang==='zh';
 return source
  .replace(/مسیر و سوالات تا پایان روز ([۰-۹0-9]+) محفوظ است\./g,zh?'保留至第$1天的路线与问题。':'Routes and questions are locked through day $1.')
  .replace(/تا پایان روز ([۰-۹0-9]+)، مسیرها، سوالات و پاسخ‌ها بدون تغییر می‌مانند\./g,zh?'保留至第$1天的路线、问题与回答。':'Routes, questions and answers through day $1 will stay unchanged.')
  .replace(/شروع روز ([۰-۹0-9]+) از (.+?) · ([۰-۹0-9٬,.]+) کیلومتر از برنامه ثابت می‌ماند\./g,zh?'第$1天从$2出发，保留 $3 公里的计划路线。':'Day $1 starts in $2 · $3 planned km locked.')
  .replace(/^([۰-۹0-9]+) شهر$/g,zh?'$1 个城市':(_,n)=>n+(latinDigits(n)==='1'?' city':' cities'))
  .replace(/برنامه فاز ([۰-۹0-9]+)/g,zh?'第$1阶段计划':'Phase $1 plan')
  .replace(/افزودن مسیر به روز ([۰-۹0-9]+)/g,zh?'为第$1天添加路线':'Add route to day $1')
  .replace(/حذف مسیر ([۰-۹0-9]+) از روز ([۰-۹0-9]+)/g,zh?'删除第$2天的路线 $1':'Remove route $1 from day $2')
  .replace(/(پیمایش|مسیر|رفت‌وبرگشت) روز ([۰-۹0-9]+)، مسیر ([۰-۹0-9]+)/g,(_,label,day,route)=>{
    const kind={'پیمایش':['Distance','里程'],'مسیر':['Route','路线'],'رفت‌وبرگشت':['Round trip','往返']}[label];
    return zh?'第'+day+'天 · 路线 '+route+' · '+kind[1]:'Day '+day+' · Route '+route+' · '+kind[0];
  })
  .replace(/([۰-۹0-9٬,]+) از ([۰-۹0-9٬,]+) سؤال پاسخ داده شده/g,zh?'已回答 $1 / $2 道题':'$1 of $2 questions answered')
  .replace(/([۰-۹0-9٬,]+) از ([۰-۹0-9٬,]+) مسیر کامل/g,zh?'已完成 $1 / $2 条路线':'$1 of $2 routes complete')
  .replace(/([۰-۹0-9٬,]+) مسیر پیوسته · ([۰-۹0-9٬,]+) بخش مسیر/g,zh?'连续路线 $1 条 · 路段 $2 个':'Continuous routes: $1 · Route segments: $2')
  .replace(/صفحه ([۰-۹0-9٬,]+) از ([۰-۹0-9٬,]+)/g,zh?'第 $1 页，共 $2 页':'Page $1 of $2')
  .replace(/یک عدد معتبر در بازه (.+?) تا (.+?) وارد کنید\./g,zh?'请输入 $1 至 $2 之间的有效数字。':'Enter a valid number between $1 and $2.')
  .replace(/هدف پیمایش باید بین (.+?) و (.+?) کیلومتر و منطبق با گام (.+?) باشد\./g,zh?'目标里程应在 $1 至 $2 公里之间，步长为 $3 公里。':'Enter a target between $1 and $2 km in increments of $3 km.')
  .replace(/برنامه شامل ([۰-۹0-9]+) فاز است؛ برنامه هر فاز در بخش شروع ارزیابی تنظیم می‌شود\./g,zh?'计划包含 $1 个阶段。请在“开始评估”中设置各阶段的计划。':'Plan phases: $1. Set up each phase under Start assessment.')
  .replace(/روز\s+([0-9۰-۹]+)/g,zh?'第$1天':'Day $1')
  .replace(/فاز\s+([0-9۰-۹]+)/g,zh?'第$1阶段':'Phase $1');
}
function text(value,lang=language){
 const source=plainHeh(value);if(lang==='fa')return source;
 const {table,fragments}=indexFor(lang),trim=source.trim();
 if(!/[\u0600-\u06ff←]/.test(source)&&!Object.hasOwn(table,trim))return source;
 const exact=window.BAMCO_QUESTION_BANK?.translation?.(trim,lang) ?? (Object.hasOwn(table,trim)?table[trim]:null);
 const checked=window.BAMCO_BANKS?.translation?.(trim,lang)??exact??window.BAMCO_COMMENTS?.reviewed?.(trim,lang);
 const translated=checked!=null?source.replace(trim,()=>checked):
   message(source,lang).replace(fragments,match=>table[match]||match);
 return latinDigits(translated).replace(/،/g,lang==='zh'?'，':',').replace(/؛/g,lang==='zh'?'；':';').replace(/←/g,'→').replace(/。\./g,'。');
}
const attributes=['placeholder','title','aria-label','alt','data-label','aria-description','aria-valuetext'];
const attributeSelector=attributes.map(name=>'['+name+']').join(',');
const panelOnly=!!document.getElementById('assessmentHub');
const excluded='[data-no-translate],.report-user-text,script,style,textarea,input,code,#assessmentName,.assessment-row-title,.assessment-map-popup strong,.bamco-summary-item strong:not([data-i18n-static]),.bamco-custom-question h3,.bamco-custom-question .test-conditions dd,.user-authored h3,.user-authored .test-conditions dd';
function formatDigits(value,lang=language,kind){
 const latin=digits(value).replace(/٫/g,'.').replace(/٬/g,',');
 if(kind==='decimal'&&lang!=='fa')return latin.replace(/,/g,'.');
 if(lang!=='fa')return latin;
 const localized=latin.replace(/[0-9]/g,n=>'۰۱۲۳۴۵۶۷۸۹'[Number(n)]);
 if(kind==='decimal')return localized.replace(/[.,]/g,'٫');
 return kind==='mileage'?localized.replace(/\./g,'٫').replace(/,/g,'٬'):localized;
}
// Prose can contain model names, dates and existing Persian punctuation.
// Only change the displayed digits and decimal points between digits.
function displayDigits(value,lang=language){
 const source=String(value??'');
 const locale=['fa','en','zh'].includes(lang)?lang:language;
 return locale!=='fa'?latinDigits(source):
  source.replace(/[0-9٠-٩]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d.charCodeAt(0)%16]).replace(/([۰-۹])\.(?=[۰-۹])/g,'$1٫');
}
const localizedDigitScope='#bamco-day-workflow,#bamco-time-picker,.bamco-day-final,.rd-feedback';
function localizeNumericInputs(){
 if(panelOnly&&!document.querySelector('#functional-settings-form'))return;
 document.querySelectorAll('input[data-numeric],input.functional-number,#durDays,#bamco-day-form input[name="date"],#bamco-day-form input[name="startTime"],#bamco-day-form input[name="endTime"],#bamco-day-form input[name="breakdownTime"]').forEach(input=>{
  const next=formatDigits(input.value,language,input.classList.contains('functional-number')?'mileage':input.dataset.numeric);if(next===input.value)return;
  const focused=document.activeElement===input,start=input.selectionStart,end=input.selectionEnd;
  input.value=next;
  if(focused&&start!==null)input.setSelectionRange(start,end);
 });
}
// Keep unresolved case text linked to its original node across language changes.
function localizeRemaining(node,state,result){
 const lang=language,service=window.BAMCO_COMMENTS;
 if(lang==='fa'||!service||!/[آ-غف-يهپچژکگ\u06c0ی]/.test(result)||!node.parentElement.closest('#assessmentDashboard,#workPanel,#frReview,.bamco-summary-grid,.report-dialog,#equipmentPanel,#vehicleForm'))return result;
 // The dashboard redraws chart labels on a language switch. Split text
 // fragments from the previous SVG are not independent translation requests.
 if(node.parentElement.closest('[data-report-chart]'))return result;
 if(state.remote?.lang===lang)return state.remote.value;
 const request=state.remote={lang,value:lang==='zh'?'翻译中…':'Translating…'};
 service.translate(state.source,lang).catch(()=>lang==='zh'?'翻译暂不可用':'Translation unavailable').then(value=>{
  request.value=latinDigits(value);
  if(node.isConnected&&language===lang&&nodeSources.get(node)===state&&node.nodeValue===state.last&&state.remote===request){
   state.last=request.value;node.nodeValue=request.value;
  }
 });
 return request.value;
}
const watch={subtree:true,childList:true,characterData:true,attributeFilter:attributes};
let observer;
function apply(rootNode=document.body){
 if(!rootNode?.isConnected)return;
 if(panelOnly&&!rootNode.closest('[data-localize]')){
  rootNode.querySelectorAll('[data-localize]').forEach(apply);
  return;
 }
 if(language!=='fa')indexFor(language);
 const select=selector=>[...(rootNode.matches?.(selector)?[rootNode]:[]),...rootNode.querySelectorAll(selector)];
 observer?.disconnect();
 const root=document.documentElement;
 const direction=language==='fa'?'rtl':'ltr';
 if(root.lang!==language)root.lang=language;
 if(root.dir!==direction)root.dir=direction;
 select('select option').forEach(o=>{if(!o.hasAttribute('value'))o.setAttribute('value',canonical(o.textContent))});
 const walker=document.createTreeWalker(rootNode,NodeFilter.SHOW_TEXT);let node;
 while(node=walker.nextNode()){
  if(node.parentElement?.closest('[data-report-locale],[contenteditable]'))continue;
  if(node.parentElement?.closest(excluded)){
   if(node.parentElement.closest('script,style,textarea,input,code,[contenteditable]'))continue;
   const prev=nodeSources.get(node);
   const source=prev?.last===node.nodeValue?prev.source:plainHeh(node.nodeValue);
   const display=language==='fa'?source:latinDigits(source);
   nodeSources.set(node,{source,last:display});
   if(display!==node.nodeValue)node.nodeValue=display;
   continue;
  }
  let state=nodeSources.get(node);if(!state||node.nodeValue!==state.last)state={source:plainHeh(canonical(node.nodeValue)),last:null};
  // Only localize built-in descriptions. Never replace fragments of a free-form route note.
  const exact=node.parentElement?.hasAttribute('data-translate-exact');
  const local=exact&&!Object.hasOwn(catalogs[language]||{},state.source.trim())&&
   !window.BAMCO_QUESTION_BANK?.translation?.(state.source.trim(),language)&&
   !window.BAMCO_BANKS?.translation?.(state.source,language)?state.source:text(state.source);
  const result=language==='fa'&&/[0-9٠-٩]/.test(local)&&node.parentElement.closest(localizedDigitScope)?
   displayDigits(local):localizeRemaining(node,state,language==='fa'?local:latinDigits(local));
  if(node.nodeValue!==result)node.nodeValue=result;state.last=result;nodeSources.set(node,state);
 }
 localizeNumericInputs();
 select('iframe.map-frame').forEach(frame=>{const url=new URL(frame.src);const target=language==='zh'?'zh-CN':language;if(url.searchParams.get('hl')!==target){url.searchParams.set('hl',target);frame.src=url.href}});
 select(attributeSelector).forEach(el=>{
  if(el.closest('script,style,[data-report-locale]'))return;
  if(el.closest('#assessmentName,.assessment-row-title,[data-no-translate],.report-user-text')){
   const saved=attributeSources.get(el)||{};
   for(const name of attributes)if(el.hasAttribute(name)){
    const value=el.getAttribute(name),prev=saved[name];
    const source=prev?.last===value?prev.source:plainHeh(value);
    const display=language==='fa'?source:latinDigits(source);
    saved[name]={source,last:display};
    if(value!==display)el.setAttribute(name,display);
   }
   attributeSources.set(el,saved);
   return;
  }
  let states=attributeSources.get(el)||{};
  for(const name of attributes)if(el.hasAttribute(name)){
   const value=el.getAttribute(name);let state=states[name];if(!state||value!==state.last)state={source:canonical(value)};
   state.last=text(state.source);if(value!==state.last)el.setAttribute(name,state.last);states[name]=state;
  }attributeSources.set(el,states);
 });
 observer?.observe(document.body,watch);
}
for(const type of [HTMLInputElement,HTMLSelectElement,HTMLTextAreaElement]){
 const original=type.prototype.setCustomValidity;
 type.prototype.setCustomValidity=function(message){return original.call(this,text(message))};
}
const originalConfirm=window.confirm.bind(window),originalPrompt=window.prompt.bind(window),originalAlert=window.alert.bind(window);
window.confirm=message=>originalConfirm(text(message));window.prompt=(message,value)=>originalPrompt(text(message),value);window.alert=message=>originalAlert(text(message));
document.addEventListener('input',localizeNumericInputs);document.addEventListener('change',localizeNumericInputs);
function searchable(values){
 const raw=values.join(' ');
 return language==='fa'?raw:raw+' '+values.map(value=>text(value)).join(' ');
}
// Build a localized export synchronously, without changing the open page or its preferences.
function withLanguage(locale,build){
 if(!['fa','en','zh'].includes(locale))throw Error('Unsupported language');
 const previous=language;
 try{language=locale;return build()}finally{language=previous}
}
window.BAMCO_I18N={text,plainHeh,apply,formatDigits,displayDigits,searchable,withLanguage,get language(){return language},setLanguage(value){
 const next=['fa','en','zh'].includes(value)?value:'fa';
 if(next!==language){
  language=next;
  document.dispatchEvent(new CustomEvent('bamco:language',{detail:{language}}));
 }
 apply();
}};
observer=new MutationObserver(records=>{
 const roots=new Set();
 for(const record of records){
  if(record.type==='attributes')roots.add(record.target);
  else if(record.type==='characterData'){if(record.target.parentElement)roots.add(record.target.parentElement)}
  else for(const node of record.addedNodes){const root=node.nodeType===Node.ELEMENT_NODE?node:node.parentElement;if(root)roots.add(root)}
 }
 for(const root of roots)if(root.isConnected&&![...roots].some(other=>other!==root&&other.contains(root)))apply(root);
});
observer.observe(document.body,watch);
apply();
})();
