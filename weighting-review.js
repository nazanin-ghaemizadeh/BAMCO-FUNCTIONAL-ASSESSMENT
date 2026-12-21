(() => {
'use strict';
// Read the questionnaire's own draft. Only its existing Save action writes data.
const node=(tag,cls,label)=>{
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(label!=null)e.textContent=label;
  return e;
};
function button(label,fn,cls=''){
  const b=node('button',cls,label);
  b.type='button';b.onclick=fn;
  return b;
}
function copy(li){
  const t=(fa,en,zh)=>[fa,en,zh][li];
  const format=new Intl.NumberFormat(['fa-IR','en-GB','zh-CN'][li],{maximumFractionDigits:4});
  const num=n=>n==null?'—':format.format(n);
  const labels={
    bounds:t('خارج از محدوده','Out of bounds','超出范围'),
    order:t('تناقض در ترتیب','Conflicting order','排序冲突'),
    local:t('اختلاف عددی','Numerical differences','数值偏差')
  };
  return {t,num,labels};
}
function issues(s){
  // The same limits, tie rules and CR as the consistency dashboard.
  const numbers=s.local.map((value,i)=>i).filter(i=>s.local[i]>0).sort((a,b)=>s.local[b]-s.local[a]);
  return {bounds:s.bounds.map(i=>[i]),order:s.order,local:numbers.map(i=>[i])};
}
function summary({host,rec,li,items,groupTitle,open}){
  const {t,num,labels}=copy(li);
  const sections=node('div','wr-sections');
  for(let g=0;g<=items(0).length;g++){
    const s=window.BAMCO_WEIGHTING_CONSISTENCY.analyze(rec.forms?.[g],items(g).length);
    if(!s.complete)continue;
    const groups=Object.entries(issues(s)).filter(([,pairs])=>pairs.length);
    if(!groups.length)continue;
    const b=button('',()=>open(g,groups[0][1][0]),'wr-section');
    b.append(node('strong',null,groupTitle(g)));
    for(const [type,entries] of groups)b.append(node('span','wr-chip wr-'+type,labels[type]+' · '+num(entries.length)));
    sections.append(b);
  }
  host.replaceChildren();
  if(!sections.childElementCount)return;
  const details=node('details','wr-panel wr-summary');
  const title=node('summary',null,t('بخش‌های نیازمند بازبینی','Sections to review','待复核部分'));
  title.append(node('b','wr-chip wr-bounds',num(sections.childElementCount)));
  details.append(title,sections);host.append(details);
}
function attach({host,form,comparisons,data,names,li,focusItems,readOnly}){
  const {t,num,labels}=copy(li);
  const n=names.length;
  const detail=node('details','wr-panel'),top=node('summary'),list=node('div','wr-list');
  const rail=node('div','wr-rail'),status=node('span'),links=node('div','wr-links');
  status.setAttribute('role','status');
  detail.append(top,list);host.replaceChildren(detail);
  let picked=[],current='',openedType='',result,groups,firstMissing,liveState='';
  const code=(key,j)=>key.toUpperCase()+num(j+1);
  const scroll=e=>{
    e.focus({preventScroll:true});
    e.scrollIntoView?.({block:'center',behavior:'instant'});
  };
  const lookup=(key,j)=>comparisons.querySelector('input[name="'+key+'-'+j+'"]')?.closest('.bw-comparison');
  function difference(type,i){
    const {bo,ow,bw}=result;
    const math=node('bdi');math.dir='ltr';
    math.textContent=type==='bounds'?num(Math.max(bo[i],ow[i]))+' > '+num(bw)
      :num(bo[i])+' × '+num(ow[i])+' = '+num(bo[i]*ow[i])+' ≠ '+num(bw);
    return math;
  }
  // Do not lead a respondent to a fixed self-comparison.
  function targets(indices){
    const out=[];
    for(const j of indices){
      if(j!==data.best)out.push(['bo',j]);
      if(j!==data.worst)out.push(['ow',j]);
    }
    return out;
  }
  function mark(){
    for(const f of comparisons.querySelectorAll('.wr-mark'))f.classList.remove('wr-mark','wr-target');
    for(const [key,j] of targets(picked)){
      const f=lookup(key,j);if(!f)continue;
      f.classList.add('wr-mark');
      f.classList.toggle('wr-target',current===code(key,j));
    }
  }
  function jump(indices,key,j){
    const field=lookup(key,j);
    if(!field)return;
    picked=indices;current=code(key,j);
    mark();actions();
    field.tabIndex=-1;scroll(field);
  }
  function fieldLink(indices,key,j){
    const id=code(key,j),b=button(id+' = '+num(data[key][j]),()=>jump(indices,key,j),'wr-ref');
    b.dir='ltr';b.dataset.side=key;
    b.title=t('مشاهده پاسخ','View comparison','查看比较')+' · '+names[j];
    b.setAttribute('aria-label',b.title+' · '+b.textContent);
    return b;
  }
  function row(type,indices){
    const {bo,ow,bw,worst}=result,[i,j]=indices;
    const card=node('article','wr-issue'),description=node('div');
    const heading=node('strong',null,indices.map(k=>names[k]).join(' ↔ '));
    description.append(heading);
    const line=node('div','wr-explain');
    if(type==='order'){
      // In BO a lower number is preferred. In OW a higher number is preferred.
      const relation=d=>d===0?t('برابر','Equal','相同'):d>0?t('اولی مهم‌تر','First higher','第一项更重要'):t('دومی مهم‌تر','Second higher','第二项更重要');
      line.append(node('span',null,t('نسبت به بهترین','Against best','与最优比较')+' · '+relation(bo[j]-bo[i])),
        node('span',null,t('نسبت به بدترین','Against worst','与最差比较')+' · '+relation(ow[i]-ow[j])));
    }else{
      line.append(node('span',null,t('بهترین به بدترین','Best to worst','最优与最差')+' · '+num(bw)));
      line.append(difference(type,i));
    }
    const choices=node('div','wr-links');
    const refs=targets(indices);
    if(type!=='order')refs.push(['bo',worst]);
    for(const [key,k] of refs){
      const b=fieldLink(indices.includes(k)?indices:[...indices,k],key,k);
      if(type==='bounds'&&data[key][k]>bw)b.classList.add('wr-over');
      choices.append(b);
    }
    description.append(line);card.append(description,choices);
    return card;
  }
  function paintList(){
    list.replaceChildren();
    if(!detail.open||!groups)return;
    const available=Object.keys(groups).filter(type=>groups[type].length);
    if(!available.includes(openedType))openedType=available[0];
    const tabs=node('div','wr-links wr-tabs'),rows=node('div','wr-rows');
    for(const type of available){
      const b=button(labels[type]+' · '+num(groups[type].length),()=>{
        openedType=type;paintList();list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      },'wr-chip wr-'+type);
      b.setAttribute('aria-pressed',String(type===openedType));tabs.append(b);
    }
    if(!openedType)return;
    for(const indices of groups[openedType])rows.append(row(openedType,indices));
    list.append(tabs,rows);
  }
  detail.ontoggle=paintList;
  function showList(){
    detail.open=true;paintList();scroll(top);
  }
  function explainTarget(){
    if(!groups||!picked.length)return false;
    const {bounds,order,local}=result;
    const bound=bounds.find(j=>picked.includes(j));
    const pair=order.find(indices=>indices.every(j=>picked.includes(j)));
    const j=picked.find(i=>local[i]>0);
    if(bound!=null){
      status.textContent=labels.bounds+' · ';
      status.append(difference('bounds',bound));
    }else if(pair)status.textContent=labels.order;
    else if(j!=null){
      status.textContent=labels.local+' · ';
      status.append(difference('local',j));
    }else return false;
    return true;
  }
  function actions(){
    links.replaceChildren();
    if(!explainTarget())status.textContent=liveState;
    for(const [key,j] of targets(picked)){
      const b=fieldLink(picked,key,j);
      b.setAttribute('aria-pressed',String(code(key,j)===current));links.append(b);
    }
    if(groups)links.append(button(t('بررسی موارد','Review issues','查看问题'),showList,'wr-open'));
    if(firstMissing){
      const [key,j]=firstMissing;
      links.append(button(t('اولین مورد','First unanswered','首个未答项'),()=>jump([j],key,j),'wr-open'));
    }
    rail.replaceChildren(status,links);
    if(rail.parentElement!==comparisons)comparisons.append(rail);
  }
  function render(){
    result=window.BAMCO_WEIGHTING_CONSISTENCY.analyze(data,n);
    groups=null;firstMissing=null;
    detail.hidden=rail.hidden=true;
    top.replaceChildren();list.replaceChildren();
    if(!result.complete){
      if(data.best==null||data.worst==null)return;
      // Follow form order. Count the mirrored best-to-worst response once.
      const missing=['bo','ow'].flatMap(key=>data[key].flatMap((value,j)=>
        value==null&&!(key==='ow'&&j===data.best)?[[key,j]]:[]));
      const count=missing.length;
      if(count<1)return;
      rail.hidden=false;rail.dataset.state='draft';
      liveState=t(num(count)+' مقایسه بی‌پاسخ',num(count)+' unanswered','未回答 '+num(count)+' 项');
      firstMissing=missing[0];
      actions();
      return;
    }
    const total=result.bounds.length+result.order.length+result.local.filter(x=>x>0).length;
    if(total)groups=issues(result);
    rail.hidden=false;
    liveState=total?t(num(total)+' مورد برای بازبینی',num(total)+' to review','待复核 '+num(total)+' 项'):
      t('پاسخ‌ها سازگارند','Consistent responses','判断一致');
    rail.dataset.state=total?'review':'clear';
    if(groups){
      detail.hidden=false;
      top.append(node('strong',null,liveState),node('bdi','wr-chip wr-local','CRᴵ = '+num(result.ratio)));
      top.lastElementChild.dir='ltr';
      paintList();
    }
    actions();
  }
  form.addEventListener('change',e=>{
    if(readOnly||!e.target.matches('input[type=radio]'))return;
    const [key,index]=e.target.name.split('-');
    if(index==null||!picked.includes(Number(index))){picked=[];current=''}
    else current=code(key,Number(index));
    mark();
    render();
  });
  render();
  const indices=[...new Set((Array.isArray(focusItems)?focusItems:[]).filter(j=>Number.isInteger(j)&&j>=0&&j<n))].slice(0,2);
  if(indices.length){
    const refs=targets(indices);
    const target=refs.find(([key,j])=>data[key][j]>result.bw)||refs[0];
    const reveal=()=>{if(form.isConnected)jump(indices,...target)};
    if(target){
      if(window.requestAnimationFrame)window.requestAnimationFrame(reveal);
      else window.setTimeout(reveal,0);
    }
  }
}
window.BAMCO_WEIGHTING_REVIEW={attach,summary};
})();
