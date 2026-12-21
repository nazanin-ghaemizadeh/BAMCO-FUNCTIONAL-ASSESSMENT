// Display old Persian text consistently. Never rewrite a saved record, option ID or draft.
(function(root) {
 'use strict';
 function plainHeh(value) {
  return String(value??'').replace(/ه[\u0654\u0655]+|[\u0629\u06be\u06c0-\u06c3\u06d5\u06ff\ufba4-\ufbad\ufe93\ufe94\ufee9-\ufeec][\u0654\u0655]*/g,'ه');
 }
 if(typeof module==='object'&&module.exports){module.exports=plainHeh;return}
 root.BAMCO_PLAIN_HEH=plainHeh;
 // Case screens use the same function in i18n.js. The hub, invitation and manager
 // pages can operate without the translation engine and also show dynamic text.
 function start(){
  if(root.BAMCO_I18N&&document.getElementById('caseView'))return;
  const skip='script,style,textarea,input,code,[contenteditable]';
  const attributes=['placeholder','title','aria-label','alt','data-label','aria-description','aria-valuetext'];
  function normalizeText(node){
   const next=plainHeh(node.data);
   if(next===node.data||!node.parentElement||node.parentElement.closest(skip))return;
   const option=node.parentElement.closest('option');
   if(option&&!option.hasAttribute('value'))option.setAttribute('value',option.value);
   node.data=next;
  }
  function normalizeAttribute(element,name){
   const value=element.getAttribute(name);
   if(!value)return;
   const display=plainHeh(value);
   if(value!==display)element.setAttribute(name,display);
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
