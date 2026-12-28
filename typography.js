// Exports may use a language other than the one currently on the screen.
// Resolve the same CSS stack without changing the open assessment.
(() => {
 'use strict';
 const latinStack='"Times New Roman","Assessment Latin","Ma Shan Zheng",KaiTi,STKaiti,"Noto Sans CJK SC",serif';
 function family(lang,doc=document){
  const key=['en','zh'].includes(lang)?lang:'fa';
  const css=doc.defaultView.getComputedStyle(doc.documentElement);
  const stack=css.getPropertyValue('--assessment-'+key).trim();
  // Installed B Nazanin also draws ASCII digits with Persian glyphs. Exported
  // SVG images have their own font list and can ignore the page's unicode-range.
  if(key!=='fa')return /^["']?Times New Roman["']?\s*,/i.test(stack)?stack:latinStack;
  return stack||'"B Nazanin",'+latinStack;
 }
 async function ready(lang,doc=document,sample=''){
  if(!doc.fonts?.load)return;
  const stack=family(lang,doc);
  const text='BAMCO 0123 '+(lang==='zh'?'车辆评估':lang==='fa'?'ارزیابی خودرو':'')+sample;
  await Promise.all([400,700].map(weight=>doc.fonts.load(weight+' 18px '+stack,text).catch(()=>{})));
  await doc.fonts.ready;
 }
 // SVG images have an isolated font set. Reuse the site's own face rules,
 // embedding only files needed for the characters actually drawn in this chart.
 const files=new Map(),sets=new WeakMap();
 function covers(rule,points){
  if(!sets.has(rule)){
   const codes=new Set();
   for(const [,start,end] of rule.style.getPropertyValue('unicode-range').matchAll(/U\+([0-9a-f]+)(?:-([0-9a-f]+))?/gi)){
    for(let n=parseInt(start,16),last=parseInt(end||start,16);n<=last;n++)codes.add(n);
   }
   sets.set(rule,codes);
  }
  const codes=sets.get(rule);
  return points.some(cp=>codes.has(cp));
 }
 function asData(url){
  if(!files.has(url)){
   const pending=fetch(url).then(async response=>{
    if(!response.ok)throw Error('Chart font unavailable');
    const blob=await response.blob();
    return new Promise((resolve,reject)=>{
     const reader=new FileReader();
     reader.onload=()=>resolve(reader.result);
     reader.onerror=()=>reject(reader.error);
     reader.readAsDataURL(blob);
    });
   }).catch(()=>{files.delete(url);return null});
   files.set(url,pending);
  }
  return files.get(url);
 }
 async function embedChart(svg,stack,lang){
  if(lang==='zh'||lang==='en'||(!lang&&!/B Nazanin/i.test(stack))){
   if(!stack||/B Nazanin/i.test(stack))stack=latinStack;
   for(const node of svg.querySelectorAll('text,tspan')){
    node.style.fontFamily=stack;
    for(const child of node.childNodes){
     if(child.nodeType===3&&window.BAMCO_LATIN_DIGITS)child.data=window.BAMCO_LATIN_DIGITS(child.data);
    }
   }
  }
  const text=Array.from(svg.querySelectorAll('text'),node=>node.textContent).join('');
  if(!text)return;
  const points=[...new Set(text)].map(c=>c.codePointAt(0));
  const jobs=new Map();
  for(const sheet of document.styleSheets){
   if(!sheet.href||!/(?:^|\/)(?:style|chinese-fonts)\.css(?:\?|$)/.test(sheet.href))continue;
   let rules;
   try{rules=sheet.cssRules}catch{continue}
   for(const rule of rules){
    if(rule.type!==5||!covers(rule,points))continue;
    const match=rule.style.getPropertyValue('src').match(/url\(["']?([^)"']+)["']?\)/);
    if(!match)continue;
    const url=new URL(match[1],sheet.href);
    if(url.origin!==location.origin||!url.pathname.endsWith('.woff2'))continue;
    const def=rule.cssText;
    jobs.set(url.href,asData(url.href).then(data=>data?def.replace(match[1],data):''));
   }
  }
  const css=(await Promise.all(jobs.values())).join('\n');
  if(css){
   const style=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','style');
   style.textContent=css;
   svg.prepend(style);
  }
  svg.style.fontFamily=stack;
 }
 window.BAMCO_TYPE={family,ready,embedChart};
})();
