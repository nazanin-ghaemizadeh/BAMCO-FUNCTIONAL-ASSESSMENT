// Shared navigation and award stage. Only this view's scope is remembered.
(() => {
'use strict';
function create(host,options,kind) {
  const {li,items,groupTitle,initialScope,onScopeChange,groupArt}=options;
  const t=(fa,en,zh)=>[fa,en,zh][li], num=n=>n.toLocaleString(['fa-IR','en-GB','zh-CN'][li]);
  const el=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!=null)e.textContent=value;return e};
  const action=(cls,value,fn)=>{const b=el('button',cls,value);b.type='button';b.onclick=fn;return b};
  const groups=Array.from({length:items(0).length},(_,i)=>i+1);
  const scopes=[
    {key:'all',title:t('کل پرسش‌نامه','Full questionnaire','整份问卷'),indices:[0,...groups],icon:'forms'},
    {key:'main',title:groupTitle(0),indices:[0],icon:'layers'},
    {key:'sub',title:t('همه زیرشاخص‌ها','All subcriteria','全部子指标'),indices:groups,icon:'results'},
    ...groups.map(g=>({key:String(g),title:groupTitle(g),indices:[g],icon:g}))
  ];
  const layout=el('div','wb-layout'),aside=el('aside','surface sidebar wb-rail'),toggle=action('wb-toggle','',()=>setExpanded(!aside.classList.contains('expanded')));
  const label=t('دامنه بررسی','Scope','分析范围');
  const nav=el('nav','wb-nav'),links=el('div','wb-links'),wrap=el('div','wb-main');
  const head=el('div','wb-heading'),title=el('h2','wb-title'),meta=el('span','wb-meta'),body=el('div','wb-body');
  nav.setAttribute('aria-label',label);
  nav.append(el('h3','wb-scope-title',label));
  layout.dataset.board=kind;nav.id='wb-navigation-'+kind;toggle.setAttribute('aria-controls',nav.id);
  function revealSelection(){
    const selected=nav.querySelector('[aria-pressed=true]');
    if(!selected||!nav.clientHeight)return;
    const top=selected.offsetTop,height=selected.offsetHeight;
    if(top<nav.scrollTop||top+height>nav.scrollTop+nav.clientHeight)
      nav.scrollTop=top-(nav.clientHeight-height)/2;
  }
  function setExpanded(open){
    toggle.setAttribute('aria-expanded',String(open));
    aside.classList.toggle('expanded',open);
    if(open)revealSelection();
  }
  setExpanded(false);
  const linkMap=new Map();
  for(const scope of scopes){
    const button=action('cat-item wb-link','',()=>select(scope.key,true));
    button.dataset.rankScope=scope.key;
    if(groupArt) button.append(groupArt(scope.icon));
    button.append(el('span','cat-label',scope.title));
    button.title=scope.title;
    linkMap.set(scope.key,button);
    if(typeof scope.icon==='string')nav.append(button);else links.append(button);
  }
  nav.append(el('strong','wb-nav-title',t('به تفکیک شاخص','By criterion','按主指标')),links);
  aside.append(toggle,nav);
  aside.addEventListener('keydown',e=>{if(e.key==='Escape'&&aside.classList.contains('expanded')){setExpanded(false);toggle.focus()}});
  head.append(title,meta);wrap.append(head,body);layout.append(aside,wrap);host.replaceChildren(layout);
  let current=null,listener;
  function select(key,scroll=false){
    const scope=scopes.find(s=>s.key===String(key))||scopes[0];
    const hadMenu=aside.classList.contains('expanded');
    setExpanded(false);
    if(hadMenu)toggle.focus({preventScroll:true});
    if(current===scope)return;
    current=scope;
    linkMap.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===scope.key)));
    revealSelection();
    toggle.replaceChildren();
    if(groupArt)toggle.append(groupArt(scope.icon));
    toggle.append(el('span','cat-label',label+' · '+scope.title));
    title.textContent=scope.title;
    meta.replaceChildren();
    onScopeChange?.(scope.key);
    listener(scope);
    if(scroll && layout.getBoundingClientRect().top < 0)layout.scrollIntoView?.({block:'start'});
  }
  // The stage and the name rows have separate grid tracks. A shared medal or
  // a long name cannot shift the height of any of the three platforms.
  function podium(ranked,onClick){
    const stage=el('section','wb-stage');
    stage.setAttribute('aria-label',t('سکوی خبرگان','Expert podium','专家领奖台'));
    const confetti=el('div','wb-sparkles');confetti.setAttribute('aria-hidden','true');
    for(let i=0;i<22;i++){
      const dot=el('i');dot.style.cssText='left:'+((i*37+4)%96+2)+'%;top:'+((i*23+4)%70+4)+'%;transform:rotate('+i*43+'deg)';
      confetti.append(dot);
    }
    stage.append(confetti);
    const medals=['gold','silver','bronze'];
    medals.forEach((tone,i)=>{
      const rank=i+1, winners=ranked.filter(r=>r.rank===rank),card=el('article','wb-place bw-medal-card');
      card.dataset.medal=tone;
      const name=[t('طلا','Gold','金奖'),t('نقره','Silver','银奖'),t('برنز','Bronze','铜奖')][i];
      card.setAttribute('aria-label',name);
      const platform=el('div','wb-platform'),figure=el('img','wb-figure');
      const path='./assets/weighting-'+tone+'.webp';
      figure.alt='';figure.src=window.BAMCO_RELEASE?.asset(path)||path;figure.width=148;figure.height=360;
      const block=el('div','wb-block');
      block.append(el('b','wb-numeral',num(rank)));
      platform.append(figure,block);
      const text=el('div','wb-winners'),names=el('div','bw-medal-name');
      if(!winners.length){
        card.classList.add('wb-vacant');
        names.textContent=t('بدون رتبه','Unfilled','暂无排名');
      }
      for(const row of winners){
        const person=action('wb-person',row.name||t('بدون نام','Unnamed','未命名'),()=>onClick(row));
        names.append(person);
      }
      text.append(names);
      if(winners.length>1)text.append(el('span','bw-medal-shared',t('رتبه مشترک','Tied rank','并列')));
      if(winners.length){
        if(winners[0].caption)text.append(el('small','wb-caption',winners[0].caption));
        if(winners.length===1)text.append(action('cc-why wb-why',kind==='agreement'?t('جزئیات','Details','详情'):t('چرا این رتبه؟','Why this rank?','排名原因'),()=>onClick(winners[0])));
      }
      card.append(platform,text);stage.append(card);
    });
    return stage;
  }
  return {body,meta,podium,select,onScope(fn){listener=fn;select(initialScope)}};
}
window.BAMCO_WEIGHTING_BOARD={create};
})();
