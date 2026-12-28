(()=>{
'use strict';
const endpoint='https://cwpfzvcwuiawjtvsnpkq.supabase.co/functions/v1/assessment-comment-translation';
const language=()=>window.BAMCO_I18N?.language||document.documentElement.lang;
const pending=[],cache=new Map(),sources=new WeakMap(),previews=new WeakMap();
const dailyFields='#bamco-day-form input:is([name=driver],[name^=passenger],[name=origin],[name=destination],[name=fuelStation])';
const fields=dailyFields+',#rdPrompt,textarea[data-fr-note],textarea[data-note],textarea[data-custom-note],textarea[data-inspection-comment],textarea[name="otherNotes"],textarea[name="breakdownCause"],textarea[name="correctiveAction"]';
const labels={en:['Translating…','Translation unavailable · Retry','Edit original'],zh:['翻译中…','翻译失败，点击重试','编辑原文']};
const invalidScript={fa:/\p{Script=Han}/u,en:/[\p{Script=Arabic}\p{Script=Han}]/u,zh:/\p{Script=Arabic}/u};
const needs=(value,lang)=>!!labels[lang]&&(/[\u0600-\u06ff]/.test(value)||(lang==='zh'?/^(?!.*[\u3400-\u9fff]).*[a-z]{3}/is:/[\u3400-\u9fff]/).test(value));
// Reviewed text belongs to one open case. Exact lookup precedes online translation.
// These maps never enter snapshots, form values, shared dictionaries or local storage.
let caseId=null;
const saved=new Map(),opinions=new Map();
const keyOf=value=>(window.BAMCO_PLAIN_HEH?.(value)??String(value??'')).trim()
 .replace(/\r\n?/g,'\n').replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15))
 .replace(/٫/g,'.').replace(/٬/g,',');
function put(target,rows){
 for(const row of rows||[]){
  if(!Array.isArray(row)||row.length!==3||!row.every(x=>typeof x==='string'&&x.trim()))continue;
  const [original,en,zh]=row;
  if(invalidScript.en.test(en)||invalidScript.zh.test(zh))continue;
  target.set(keyOf(original),{en,zh});
 }
}
function reset(){caseId=null;saved.clear();opinions.clear();cache.clear()}
function installCase(id,rows){
 reset();caseId=id;
 put(saved,rows);
}
function installOpinions(id,rows){
 if(!id||caseId!==id)return;
 opinions.clear();put(opinions,rows);
}
function reviewed(value,lang=language()){
 if(!caseId||caseId!==window.BAMCO_CASES?.current?.()?.id||!labels[lang]||typeof value!=='string')return null;
 const key=keyOf(value);
 return opinions.get(key)?.[lang]??saved.get(key)?.[lang]??window.BAMCO_BANKS?.translation?.(value,lang)??null;
}
document.addEventListener('bamco:assessment-close',reset);
document.addEventListener('bamco:session-expired',reset);
let running=false;
async function drain(){
 if(running)return;
 running=true;
 while(pending.length){
  const batch=[],lang=pending[0].lang;
  let length=0;
  while(pending.length&&pending[0].lang===lang&&batch.length<25&&length+pending[0].text.length<=6000){
   const item=pending.shift();batch.push(item);length+=item.text.length;
  }
  try{
   const token=await window.BAMCO_PORTAL.token();
   if(!token)throw Error();
   const res=await fetch(window.BAMCO_PORTAL.functionURL?.(endpoint)||endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({lang,texts:batch.map(i=>i.text)}),signal:AbortSignal.timeout(65000)});
   if(!res.ok)throw Error();
   const {translations}=await res.json();
   if(!Array.isArray(translations)||translations.length!==batch.length||translations.some(s=>typeof s!=='string'||!s.trim()||invalidScript[lang].test(s)))throw Error();
   batch.forEach((item,i)=>item.resolve(translations[i]));
  }catch{for(const item of batch){cache.delete(item.key);item.reject(new Error('Comment translation failed'))}}
 }
 running=false;
}
function part(text,lang){
 const key=lang+'\n'+text;
 if(!cache.has(key)){
  cache.set(key,new Promise((resolve,reject)=>pending.push({key,text,lang,resolve,reject})));
  if(pending.length===1)queueMicrotask(drain);
 }
 return cache.get(key);
}
async function translate(value,lang=language()){
 const checked=reviewed(value,lang);
 if(checked!=null)return checked;
 if(!value||!needs(value,lang))return value;
 return translateText(value,lang);
}
async function translateText(value,lang){
 const pieces=[];
 while(value.length>3000){
  const cut=Math.max(value.lastIndexOf(' ',3000),value.lastIndexOf('\n',3000));
  const end=cut>1500?cut:3000;
  pieces.push(value.slice(0,end));value=value.slice(end).trimStart();
 }
 if(value.trim())pieces.push(value);
 return (await Promise.all(pieces.map(s=>s.trim()?part(s,lang):s))).join(' ');
}
function show(node,original,lang){
 const last=sources.get(node);
 if(last?.lang===lang&&last.original===original)return;
 const state={original,lang};sources.set(node,state);
 const checked=reviewed(original,lang);
 if(checked!=null){node.textContent=checked;return}
 if(!needs(original,lang)){node.textContent=original;return}
 node.textContent=labels[lang][0];
 translate(original,lang).then(text=>{
  if(sources.get(node)===state)node.textContent=text;
 },()=>{
  if(sources.get(node)!==state)return;
  const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent=labels[lang][1];
  retry.onclick=()=>{sources.delete(node);show(node,original,lang)};
  node.replaceChildren(retry);
 });
}
// Keep the actual form control unchanged. Only a deliberate edit opens the source.
function preview(field,lang){
 const old=previews.get(field),original=field.value;
 if(old?.lang===lang&&old.original===original&&old.node.isConnected)return;
 old?.node.remove();previews.delete(field);field.removeAttribute('data-comment-source');
 if(!needs(original,lang)||field===document.activeElement)return;
 if(field.matches(dailyFields)&&!/[\u0600-\u06ff]/.test(original))return;
 const node=document.createElement('span'),body=document.createElement('span');
 node.className='comment-preview report-user-text';node.dir='ltr';node.append(body);
 if(!field.disabled&&!field.readOnly){
  const edit=document.createElement('button');edit.type='button';edit.className='secondary';edit.textContent=labels[lang][2];
  edit.onclick=e=>{e.preventDefault();node.remove();field.removeAttribute('data-comment-source');field.focus()};
  node.append(edit);
 }
 field.setAttribute('data-comment-source','');field.after(node);previews.set(field,{node,original,lang});show(body,original,lang);
}
function translateCustom(node,lang){
 if(node.childElementCount&&!sources.has(node))return;
 const original=sources.get(node)?.original??node.textContent;
 if(!/[\u0600-\u06ff]/.test(original))return;
 show(node,original,lang);
}
function scan(root){
 const lang=language();
 for(const node of root.querySelectorAll('[data-local-comment]'))show(node,sources.get(node)?.original??node.textContent,lang);
 for(const node of root.querySelectorAll('.day-route-label.report-user-text,h4.report-user-text,b.report-user-text,.bamco-summary-item strong:not([data-i18n-static],[data-local-comment]),.bamco-custom-question h3,.bamco-custom-question dd,.user-authored h3,.user-authored dd'))translateCustom(node,lang);
 for(const field of root.querySelectorAll(fields))preview(field,lang);
}
const observer=new MutationObserver(records=>{
 for(const record of records){
  if(record.type==='attributes'){scan(document);return}
  for(const node of record.addedNodes)if(node.nodeType===1&&node.isConnected&&!node.closest('.comment-preview')){
   if(node.matches(fields+', [data-local-comment]'))scan(node.parentElement);else scan(node);
  }
 }
});
observer.observe(document.body,{subtree:true,childList:true});
observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
document.addEventListener('focusout',e=>{if(e.target.matches(fields))queueMicrotask(()=>{if(e.target.isConnected)preview(e.target,language())})});
// The report is built in its own locale. Only unresolved display text belongs in translation
// requests, never chart markup, links, photos, scores, case IDs or the original assessment.
function reportText(value,lang){
 const plain=window.BAMCO_I18N?.plainHeh?.(value)??value;
 if(lang==='fa')return plain.replace(/ك/g,'ک').replace(/ي/g,'ی');
 return plain.replace(/[۰-۹]/g,d=>d.charCodeAt(0)-1776).replace(/[٠-٩]/g,d=>d.charCodeAt(0)-1632)
  .replace(/٫/g,'.').replace(/٬/g,',').replace(/٪/g,'%').replace(/،/g,lang==='zh'?'，':',').replace(/؛/g,lang==='zh'?'；':';');
}
function needsReport(value,lang,identifier=false){
 if(invalidScript[lang].test(value))return true;
 if(lang==='en'||identifier)return false;
 // Keep model identifiers, units and technical abbreviations like A5 PRO, TCU and 4L.
 let prose=value.replace(/\b(?:mm|cm|km|kmh|kph|rpm|bar|kPa|MPa|Nm|kW|kWh|dB|kg|mL|L|Hz|mph|psi|VIN|ECU|CAN|USB|Type-C|eCall|Apple CarPlay|Android Auto|Wi-Fi)\b/g,'');
 // Localized test names include the original drive mode or term for reference.
 if(/[\p{Script=Han}\p{Script=Arabic}]/u.test(value)){
  // Keep the original technical terms in Persian assessment labels and opinions.
  if(lang==='fa')prose=prose.replace(/\((?:Low Range|Crawl Ratio|Cross-Axle|Wheel Travel|Column Shifter|Water-to-Air)\)|\bSqueak\/Rattle\/Buzz\b/g,'');
  prose=prose.replace(/（(?:Low Range|Crawl Ratio|Wheel Travel)）/g,'').replace(/\b(?:Auto Hold|Eco|Normal \/ Comfort|Sport(?:\/Manual)?|Snow \/ Slippery|Terrain)\b/g,'')
   .replace(/\((?:Takeover Request|Intermittent|Coast-down|Start–Stop|Tip-in|Tip-out|Gear Hunting|Downhill Gear Holding|Thermal Derating|Squeak\/Rattle\/Buzz|Whine)\)/g,'');
 }
 return /\b[a-zA-Z]*[a-z][a-zA-Z]{2,}\b/.test(prose)||/\b[A-Z][a-z]+\b/.test(prose)||/\b[A-Z]{5,}\s+[A-Z]{4,}\b/.test(prose);
}
async function translateReport(source){
 const lang=source.lang,jobs=[],charts=[];
 // Some report cells already contain the reviewed target, including an
 // English diagnostic label in Chinese prose. Match complete lines only.
 const translatedLines=new Set();
 if(labels[lang]&&caseId&&caseId===window.BAMCO_CASES?.current?.()?.id){
  for(const rows of [saved,opinions])for(const entry of rows.values()){
   for(const line of entry[lang].split('\n')){
    const text=line.replace(/^\s*•\s*/,'').trim();
    if(text)translatedLines.add(text);
   }
  }
 }
 const translateLine=async(line,identifier)=>{
  if(!line.trim())return line;
  const content=line.replace(/^\s*(?:•\s*|[0-9]+\s*·\s*)?/,'').trim();
  if(translatedLines.has(content))return line;
  const parts=line.split(/(https?:\/\/\S+)/i);
  if(parts.length>1)return (await Promise.all(parts.map((s,i)=>i%2?s:translateLine(s,identifier)))).join('');
  const prefix=line.match(/^\s*•\s*/)?.[0]||'';
  const checked=reviewed(line.slice(prefix.length),lang);
  if(checked!=null)return prefix+checked;
  const value=reportText(line.slice(prefix.length),lang);
  if(!needsReport(value,lang,identifier))return prefix+value;
  const translated=reportText(await translateText(value.trim(),lang),lang).trim();
  if(invalidScript[lang].test(translated))throw Error('Incorrect report language');
  return prefix+value.replace(/\S[\s\S]*\S|\S/,()=>translated);
 };
 function localize(obj,key,identifier=false){
  const value=obj?.[key];
  if(typeof value!=='string'||!value.trim())return;
  const checked=reviewed(value,lang);
  if(checked!=null){obj[key]=checked;return}
  const normalized=reportText(value,lang);
  if(!needsReport(normalized,lang,identifier)&&!value.includes('://')){obj[key]=normalized;return}
  jobs.push(Promise.all(value.split('\n').map(line=>translateLine(line,identifier)))
    .then(lines=>{obj[key]=lines.join('\n')}));
 }
 const cells=(row,identifiers=false)=>row?.forEach((_,i)=>localize(row,i,identifiers));
 const pictures=list=>list?.forEach(entry=>localize(entry,0));
 for(const key of ['brand','subtitle','specTitle','date','weight','result','provisional','final','out','answered'])localize(source,key);
 localize(source,'title',true);
 for(const key of Object.keys(source.reportLabels||{}))localize(source.reportLabels,key);
 for(const pair of source.specs||[])cells(pair);
 for(const band of source.bands||[]){localize(band,0);localize(band,1)}
 pictures(source.pictures);
 const executive=source.executive;
 if(executive){
  for(const field of ['metrics','attention','strengths'])for(const row of executive[field]||[])cells(row);
  cells(executive.attentionHeads);
  for(const group of executive.groups||[])localize(group,'label');
 }
 let chapter;
 for(const block of source.blocks){
  if(block.section)chapter=block.section;
  localize(block,'label',chapter==='compare');
  localize(block,'caption');
  cells(block.heads,chapter==='compare');
  for(const pair of block.legend||[])localize(pair,0,true);
  for(const panel of block.panels||[])localize(panel,'dayLabel');
  for(const group of block.groups||[])localize(group,'label');
  if(block.kind==='highlights')for(const highlight of block.items){
   localize(highlight,'label');
   for(const item of highlight.items)localize(item,'name');
  }
  if(block.kind==='opinions')for(const item of block.items){
   localize(item,'author',true);localize(item,'body');localize(item,'date');
  }
  for(const row of block.rows||[])if(Array.isArray(row))cells(row,chapter==='compare');
  pictures(block.pictures);
  if(block.svg&&invalidScript[lang].test(block.svg)){
   const doc=new DOMParser().parseFromString(block.svg,'image/svg+xml');
   if(doc.querySelector('parsererror'))throw Error('Invalid report chart');
   for(const node of doc.querySelectorAll('text,tspan,title,desc')){
    if(node.childElementCount)continue;
    localize(node,'textContent',true);
   }
   for(const node of doc.querySelectorAll('[aria-label]')){
    const value=node.getAttribute('aria-label');
    jobs.push(translateLine(value,true).then(s=>node.setAttribute('aria-label',s)));
   }
   charts.push([block,doc]);
  }
 }
 await Promise.all(jobs);
 for(const [block,doc] of charts)block.svg=new XMLSerializer().serializeToString(doc.documentElement);
}
window.BAMCO_COMMENTS={translate,preview,translateReport,reviewed,installCase,installOpinions};
scan(document);
})();
