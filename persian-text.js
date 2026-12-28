// Display old Persian text consistently. Never rewrite a saved record, option ID or draft.
(function(root) {
 'use strict';
 function plainHeh(value) {
  return String(value??'').replace(/ه[\u0654\u0655]+|[\u0629\u06be\u06c0-\u06c3\u06d5\u06ff\ufba4-\ufbad\ufe93\ufe94\ufee9-\ufeec][\u0654\u0655]*/g,'ه');
 }
 // Display conversion only. Never coerce numeric cells or edit a stored value.
 function latinDigits(value){
  return String(value??'').replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16))
   .replace(/٫/g,'.').replace(/٬/g,',').replace(/٪/g,'%').replace(/\u061c/g,'');
 }
 if(typeof module==='object'&&module.exports){module.exports=plainHeh;module.exports.latinDigits=latinDigits;return}
 root.BAMCO_PLAIN_HEH=plainHeh;
 root.BAMCO_LATIN_DIGITS=latinDigits;
 // Case screens use the same function in i18n.js. The hub, invitation and manager
 // pages can operate without the translation engine and also show dynamic text.
 function start(){
  if(root.BAMCO_I18N&&document.getElementById('caseView'))return;
  const skip='script,style,textarea,input,code,[contenteditable],[data-report-locale]';
  const attributes=['placeholder','title','aria-label','alt','data-label','aria-description','aria-valuetext'];
  const originals=new WeakMap(),originalAttrs=new WeakMap();
  function display(value){
   const text=plainHeh(value);
   return /^(zh|en)(-|$)/i.test(document.documentElement.lang)?latinDigits(text):text;
  }
  function normalizeText(node){
   if(!node.parentElement||node.parentElement.closest(skip))return;
   const prev=originals.get(node);
   if(!prev&&!/[۰-۹٠-٩٫٬٪\u061c]/.test(node.data)&&plainHeh(node.data)===node.data)return;
   const source=prev?.last===node.data?prev.source:node.data;
   const next=display(source);
   if(next===node.data)return;
   originals.set(node,{source,last:next});
   const option=node.parentElement.closest('option');
   if(option&&!option.hasAttribute('value'))option.setAttribute('value',option.value);
   node.data=next;
  }
  function normalizeAttribute(element,name){
   if(element.closest('[data-report-locale]'))return;
   const value=element.getAttribute(name);
   if(!value)return;
   const saved=originalAttrs.get(element)||{},prev=saved[name];
   const source=prev?.last===value?prev.source:value;
   const next=display(source);
   if(value===next)return;
   saved[name]={source,last:next};originalAttrs.set(element,saved);
   element.setAttribute(name,next);
  }
  const selector=attributes.map(name=>'['+name+']').join(',');
  function scan(node){
   if(node.nodeType===3){normalizeText(node);return}
   if(node.nodeType!==1||node.matches('script,style,code'))return;
   const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
   while(walker.nextNode())normalizeText(walker.currentNode);
   for(const el of [node,...node.querySelectorAll(selector)])
    for(const name of attributes)if(el.hasAttribute(name))normalizeAttribute(el,name);
  }
  scan(document.body);
  new MutationObserver(()=>scan(document.body)).observe(document.documentElement,{attributeFilter:['lang']});
  new MutationObserver(changes=>{
   for(const change of changes){
    if(change.type==='characterData')normalizeText(change.target);
    else if(change.type==='attributes')normalizeAttribute(change.target,change.attributeName);
    else for(const node of change.addedNodes)if(node.isConnected)scan(node);
   }
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:attributes});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
 else start();
})(typeof window==='object'?window:globalThis);
