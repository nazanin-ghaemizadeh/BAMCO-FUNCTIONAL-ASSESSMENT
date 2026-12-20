(() => {
  'use strict';
  // Only page-header actions beside Back should be text-only.
  // Every other button retains its original content and appearance.
  const selector=':is(#assessmentPageActions,.assessment-page-toolbar) button:not(:is(#assessmentBack,#backModulesBtn,.functional-settings-back,.assessment-back-action,[data-review-excel]))';
  const skip='[data-review-excel],.rd-preview,[data-evidence],.vehicleGalleryThumb,.rd-quality-track,.leaflet-marker-icon,.leaflet-control-zoom-in,.leaflet-control-zoom-out';
  const decoration='svg,img,.gate-illustration,.assessment-day-icon,.day-route-icon,.vehicle-dropdown-arrow,.roleIcon,.criterionIcon,.bank-map-type-icon,.phase-optimizer-art,.phase-card-icon,.btn-icon,.button-icon,.icon,.rd-icon,.rd-art,[data-button-decoration]';
  const pictograph=/(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic})(?:[\uFE0E\uFE0F]|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:[\uFE0E\uFE0F]|\p{Emoji_Modifier})?)*/gu;
  const edge=/^[\s]*[+＋×✕✖✓✔☑✗✘↻⟳←→‹›«»⌄⌃▼▲▦◇◆●○•▪►◀▶]+\s+|\s+[+＋×✕✖✓✔☑✗✘↻⟳←→‹›«»⌄⌃▼▲▦◇◆●○•▪►◀▶]+\s*$/gu;
  const symbol=/^[\s+＋×✕✖✓✔☑✗✘↻⟳←→‹›«»⌄⌃▼▲▦◇◆●○•▪►◀▶]+$/u;
  const words={
    fa:{close:'بستن',remove:'حذف',download:'دانلود',show:'نمایش',hide:'پنهان',refresh:'تازه‌سازی',add:'افزودن',previous:'قبلی',next:'بعدی',confirm:'تأیید',expand:'باز کردن',collapse:'بستن',action:'انتخاب'},
    en:{close:'Close',remove:'Remove',download:'Download',show:'Show',hide:'Hide',refresh:'Refresh',add:'Add',previous:'Previous',next:'Next',confirm:'Confirm',expand:'Expand',collapse:'Collapse',action:'Select'},
    zh:{close:'关闭',remove:'删除',download:'下载',show:'显示',hide:'隐藏',refresh:'刷新',add:'添加',previous:'上一项',next:'下一项',confirm:'确认',expand:'展开',collapse:'收起',action:'选择'}
  };
  const remembered=new WeakMap();
  const word=key=>(words[document.documentElement.lang]||words.fa)[key];
  function fallback(button,glyph){
    if(button.matches('#portalReveal'))return word(button.getAttribute('aria-pressed')==='true'?'hide':'show');
    if(button.matches('#portalClose,.portal-dialog-close,.cc-close'))return word('close');
    if(button.matches('[data-minutes-download]'))return word('download');
    if(button.matches('[data-minutes-remove],.mn-clear-day,.question-exclude,.drive-remove-day,.drive-remove-leg,.cr-remove,[data-remove-attachment]'))return word('remove');
    const label=(button.getAttribute('aria-label')||button.title||'').trim();
    if(label)return label;
    if(button.matches('#bamcoCaptchaRefresh')||/[↻⟳]/u.test(glyph))return word('refresh');
    if(/[+＋]/u.test(glyph))return word('add');
    if(/[×✕✖✗✘]/u.test(glyph))return word('close');
    if(/[✓✔☑]/u.test(glyph))return word('confirm');
    if(/[‹←«]/u.test(glyph))return word(document.documentElement.dir==='rtl'?'next':'previous');
    if(/[›→»]/u.test(glyph))return word(document.documentElement.dir==='rtl'?'previous':'next');
    if(button.hasAttribute('aria-expanded'))return word(button.getAttribute('aria-expanded')==='true'?'collapse':'expand');
    return word('action');
  }
  function clean(button){
    if(!button?.isConnected||!button.matches(selector)||button.matches(skip))return;
    for(const icon of button.querySelectorAll('svg,img')){
      let parent=icon.parentElement;
      while(parent&&parent!==button&&!parent.textContent.trim()){
        parent.setAttribute('data-button-decoration','');
        parent=parent.parentElement;
      }
    }
    let generated=button.querySelector(':scope > [data-text-button-generated]');
    let hasText=false, glyph=remembered.get(button)||'', hadDecoration=!!button.querySelector(decoration);
    const walker=document.createTreeWalker(button,NodeFilter.SHOW_TEXT);
    const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
    for(const node of nodes){
      if(node.parentElement?.closest(decoration)||generated?.contains(node))continue;
      const before=node.data, trimmed=before.trim();
      if(!trimmed)continue;
      let after=before.replace(pictograph,'').replace(edge,'');
      if(symbol.test(after.trim()))after='';
      if(after!==before){glyph=trimmed;remembered.set(button,glyph);node.data=after;}
      if(after.trim())hasText=true;
    }
    if(hasText){
      if(generated)generated.remove();
      button.removeAttribute('data-text-button-only-label');
      return;
    }
    if(!generated&&!hadDecoration&&!glyph)return;
    const label=fallback(button,glyph);
    if(!generated){
      generated=document.createElement('span');
      generated.className='text-button-label';generated.setAttribute('data-text-button-generated','');
      generated.setAttribute('data-no-translate','');
      button.append(generated);
    }
    if(generated.textContent!==label)generated.textContent=label;
    button.setAttribute('data-text-button-only-label','');

  }
  function scan(root,queue){
    if(root.nodeType!==1&&root.nodeType!==9)return;
    if(root.matches?.(selector))queue.add(root);
    root.querySelectorAll?.(selector).forEach(b=>queue.add(b));
  }
  function start(){
    const initial=new Set();scan(document,initial);initial.forEach(clean);
    const observer=new MutationObserver(changes=>{
      const queue=new Set();
      for(const change of changes){
        const el=change.target.nodeType===1?change.target:change.target.parentElement;
        if(change.type==='attributes'&&el===document.documentElement&&change.attributeName==='lang'){
          scan(document,queue);continue;
        }
        const button=el?.closest(selector);if(button)queue.add(button);
        for(const node of change.addedNodes||[])scan(node,queue);
      }
      queue.forEach(clean);
    });
    observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','aria-pressed','aria-expanded','lang']});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
