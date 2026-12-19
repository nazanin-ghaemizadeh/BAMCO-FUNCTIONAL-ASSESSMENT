(()=>{
'use strict';
const endpoint='https://cwpfzvcwuiawjtvsnpkq.supabase.co/functions/v1/assessment-comment-translation';
const language=()=>window.BAMCO_I18N?.language||document.documentElement.lang;
const pending=[],cache=new Map(),sources=new WeakMap(),previews=new WeakMap();
const dailyFields='#bamco-day-form input:is([name=driver],[name^=passenger],[name=origin],[name=destination])';
const fields=dailyFields+',#rdPrompt,textarea[data-fr-note],textarea[data-note],textarea[data-custom-note],textarea[data-inspection-comment],textarea[name="otherNotes"],textarea[name="breakdownCause"],textarea[name="correctiveAction"]';
const labels={en:['Translating…','Translation unavailable · Retry','Edit original'],zh:['翻译中…','翻译失败，点击重试','编辑原文']};
const needs=(value,lang)=>!!labels[lang]&&(/[\u0600-\u06ff]/.test(value)||(lang==='zh'?/^(?!.*[\u3400-\u9fff]).*[a-z]{3}/is:/[\u3400-\u9fff]/).test(value));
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
   const res=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({lang,texts:batch.map(i=>i.text)}),signal:AbortSignal.timeout(65000)});
   if(!res.ok)throw Error();
   const {translations}=await res.json();
   if(!Array.isArray(translations)||translations.length!==batch.length||translations.some(s=>typeof s!=='string'||!s.trim()||/[\u0600-\u06ff]/.test(s)))throw Error();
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
 if(!value||!needs(value,lang))return value;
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
// Work on the export copy only. Keep citations, scores and the stored report intact.
async function translateReport(source){
 const lang=source.lang;
 if(lang==='fa')return;
 const jobs=[];
 const localize=(row,index,freeText=false)=>{
  const raw=row[index];
  if(typeof raw!=='string'||(!freeText&&!/[\u0600-\u06ff]/.test(raw)))return;
  const lines=raw.split('\n');
  jobs.push(Promise.all(lines.map(async s=>{
   const prefix=s.match(/^\s*•\s*/)?.[0]||'',value=s.slice(prefix.length);
   if(/^https?:\/\//i.test(value.trim())||!value.trim())return s;
   return prefix+await translate(value,lang);
  })).then(parts=>{row[index]=parts.join('\n')}));
 };
 localize(source,'title');
 for(const pair of source.specs||[])localize(pair,1);
 for(const row of source.executive?.attention||[]){localize(row,0);localize(row,1)}
 for(const block of source.blocks){
  if(block.kind==='opinions')for(const entry of block.items){
   localize(entry,'author');localize(entry,'body',true);
  }
  for(const row of block.rows||[]){
   if(!Array.isArray(row))continue;
   row.forEach((_,i)=>localize(row,i,row.length>1&&(block.kind==='analysis'||i===block.commentColumn||(block.kind==='notes'&&i===row.length-1))));
  }
  for(const picture of block.pictures||[])localize(picture,0);
 }
 await Promise.all(jobs);
}
window.BAMCO_COMMENTS={translate,preview,translateReport};
scan(document);
})();
