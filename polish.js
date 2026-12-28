
(function(){
const digits=s=>{
 const value=String(s);
 if(document.documentElement.lang!=='fa')return window.BAMCO_LATIN_DIGITS?.(value)??value.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16));
 if(/[A-Za-z]/.test(value))return value
  .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
 return value.replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
};
const sprite=window.BAMCO_RELEASE?.asset('./assets/assessment-modules.svg')||'./assets/assessment-modules.svg';
const symbols={setup:'editSetup',editSetup:'editSetup',equipment:'equipment',results:'results',
 drive:'drive',durability:'durability',supplementary:'static',comprehensive:'comprehensive',observer:'routes',form:'form',rating:'rating',routes:'routes'};
function illustration(key){
 const symbol=Object.hasOwn(symbols,key)?symbols[key]:'editSetup';
 return '<svg viewBox="0 0 160 128" aria-hidden="true"><use href="'+sprite+'#'+symbol+'"></use></svg>';
}
function decorateCard(card){
 const target=card.querySelector('.gate-illustration');
 if(!target||target.querySelector('svg'))return;
 const daily={forms:'form',scores:'rating',routing:'routes'}[card.dataset.comprehensiveSection];
 target.innerHTML=illustration(daily||card.dataset.gateIcon||card.dataset.open);
}
// These views localize mixed text with the original translation key intact.
const skipDigits='script,style,textarea,input,select,option,code,[contenteditable],[data-report-locale],#assessmentName,.assessment-row-title,.report-user-text,#bamco-day-workflow,#bamco-time-picker,.bamco-day-final,.rd-feedback,#minutesDialog';
function polish(root){if(root.nodeType===3){if(root.parentElement&&!root.parentElement.closest(skipDigits))root.nodeValue=digits(root.nodeValue);return;}if(root.nodeType!==1&&root!==document.body)return;if(root.matches?.('.gate-card'))decorateCard(root);root.querySelectorAll?.('.gate-card').forEach(decorateCard);const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=walk.nextNode())if(!n.parentElement.closest(skipDigits)){const value=digits(n.nodeValue);if(n.nodeValue!==value)n.nodeValue=value;}}
const observer=new MutationObserver(ms=>{observer.disconnect();ms.forEach(m=>{if(m.type==='characterData')polish(m.target);else m.addedNodes.forEach(polish)});observer.observe(document.body,{childList:true,subtree:true,characterData:true});});polish(document.body);
const decorateStartCity=()=>document.querySelectorAll('.start-city-illustration:empty').forEach(el=>{el.innerHTML=illustration('observer')});
decorateStartCity();
document.addEventListener('bamco:render',decorateStartCity);
window.BAMCO_DROPDOWNS?.();
observer.observe(document.body,{childList:true,subtree:true,characterData:true});
})();

