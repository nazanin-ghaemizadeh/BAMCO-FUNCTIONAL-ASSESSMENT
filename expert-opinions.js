(() => {
  'use strict';
  const app = window.BAMCO_ASSESSMENT;
  const current = () => window.BAMCO_CASES?.current?.();
  const language = () => window.BAMCO_I18N?.language || 'fa';
  const plainHeh = text => window.BAMCO_I18N?.plainHeh?.(text) ?? text;
  const words = {
    title:['نظر نهایی خبره','Final expert opinion','专家最终意见'],
    close:['بستن','Close','关闭'],
    placeholder:['نظر خود را درباره این خودرو بنویسید…','Write your opinion about this vehicle…','请填写对该车辆的意见…'],
    add:['افزودن نظر','Add opinion','添加意见'],
    previous:['نظرهای ثبت‌شده','Recorded opinions','已提交的意见'],
    loading:['در حال دریافت نظرها…','Loading opinions…','正在加载意见…'],
    saving:['در حال ثبت…','Saving…','正在保存…'],
    saved:['نظر ثبت شد.','Opinion added.','意见已保存。'],
    empty:['هنوز نظری ثبت نشده است.','No opinions have been added.','暂无意见。'],
    readFailed:['نظرها دریافت نشدند.','Could not load opinions.','无法加载意见。'],
    failed:['ثبت نظر تأیید نشد. دوباره تلاش کنید.','Save not confirmed. Please retry.','未确认保存，请重试。'],
    denied:['اجازه ثبت نظر در این پرونده را ندارید.','You cannot add an opinion to this case.','您无权在此档案中添加意见。'],
    retry:['تلاش دوباره','Retry','重试']
  };
  const t = key => words[key][{fa:0,en:1,zh:2}[language()]] || words[key][0];
  const element = (tag,text='',cls='') => {
    const node=document.createElement(tag);
    if (text) node.textContent=plainHeh(text);
    if (cls) node.className=cls;
    return node;
  };
  const trigger=element('button',t('title'),'secondary');
  trigger.id='expertOpinion';trigger.type='button';trigger.hidden=true;
  trigger.dataset.noTranslate='';
  trigger.setAttribute('aria-haspopup','dialog');
  document.getElementById('caseProgress').after(trigger);
  const writable = id => current()?.id===id && current().status==='active' && !app.isReadOnly() && app.canCheckProgress();
  const meaningful = value => /[^\s\u200c\u200d]/u.test(value);
  let dialog, draft;
  async function request(operation,args) {
    const {data,error}=await window.BAMCO_PORTAL.rpc('bamco_expert_opinions',{operation,args});
    if (error) throw error;
    if (!Array.isArray(data) || data.some(entry=>typeof entry?.id!=='string' || typeof entry.body!=='string' ||
       typeof entry.author!=='string' || !Number.isFinite(Date.parse(entry.created_at)))) throw Error('Invalid opinion list');
    if (operation==='add' && !data.some(entry=>entry.id===args.request_id && entry.body===args.body)) throw Error('Unconfirmed opinion');
    return data;
  }
  function showEntries(host,entries) {
    host.replaceChildren();
    if (!entries.length) {host.append(element('p',t('empty'),'expert-empty'));return}
    const dateFormat=new Intl.DateTimeFormat(language()==='fa'?'fa-IR':language(),{
      year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Tehran'
    });
    for (const entry of entries) {
      const row=element('article'),meta=element('div','','expert-meta');
      row.dataset.expertEntry='';
      const author=element('bdi',entry.author),at=element('time',dateFormat.format(new Date(entry.created_at)));
      at.dateTime=entry.created_at;
      meta.append(author,at);
      // Preserve the author's numbering even when a model code contains Latin letters.
      const note=element('p',entry.body,'expert-body report-user-text');note.dir='auto';
      row.append(meta,note);host.append(row);
    }
    host.scrollTop=0;
  }
  function load(host) {
    const id=current()?.id;
    if (!id || !app.canCheckProgress()) return;
    host.dataset.noTranslate='';
    host.classList.add('expert-entries');
    const loading=element('p',t('loading'),'expert-empty');
    host.replaceChildren(loading);
    // A faster save or a newer request can replace this loading state.
    const active=()=>loading.isConnected && current()?.id===id && app.canCheckProgress();
    request('list',{id}).then(entries=>{
      if (active()) showEntries(host,entries);
    }).catch(()=>{
      if (!active()) return;
      const retry=element('button',t('retry'),'secondary');retry.type='button';
      retry.onclick=()=>load(host);
      host.replaceChildren(element('p',t('readFailed'),'expert-empty'),retry);
    });
  }
  function dismiss() {
    dialog?.remove();dialog=null;
  }
  function showDialog() {
    const vehicle=current();
    if (!vehicle || trigger.hidden || !app.canCheckProgress()) return;
    dismiss();
    const id=vehicle.id;
    const panel=element('dialog');dialog=panel;
    panel.id='expertOpinionDialog';panel.dataset.noTranslate='';
    panel.setAttribute('aria-labelledby','expertOpinionTitle');
    const header=element('header'),title=element('h2',t('title'));
    title.id='expertOpinionTitle';
    const close=element('button','×');
    close.type='button';close.dataset.expertClose='';close.setAttribute('aria-label',t('close'));
    close.onclick=()=>panel.close();header.append(title,close);panel.append(header);
    panel.onclose=()=>{if(dialog===panel)dismiss()};
    const body=element('div','','expert-panel'),vehicleName=element('bdi',vehicle.title,'expert-vehicle');
    const entries=element('div');
    body.append(vehicleName);
    if (writable(id)) {
      if (draft?.id!==id) draft={id,text:'',attempt:null};
      const editor=draft;
      const form=element('form'),input=element('textarea');
      input.placeholder=t('placeholder');input.setAttribute('aria-label',t('title'));
      input.rows=4;input.maxLength=4000;input.required=true;input.autofocus=true;
      input.value=editor.text;
      const actions=element('div','','expert-actions'),submit=element('button',t('add'),'primary');
      submit.type='submit';submit.disabled=!meaningful(input.value);
      const status=element('span');status.dataset.expertStatus='';status.setAttribute('role','status');
      actions.append(status,submit);form.append(input,actions);body.append(form);
      input.oninput=()=>{
        editor.text=input.value;submit.disabled=!meaningful(input.value);status.textContent='';
      };
      panel.oncancel=event=>{if(input.disabled)event.preventDefault()};
      form.onsubmit=async event=>{
        event.preventDefault();
        const text=plainHeh(input.value.trim());
        if (submit.disabled || !meaningful(text) || !writable(id) || panel!==dialog) return;
        // A retry after a lost response must not create a duplicate entry.
        if (editor.attempt?.body!==text) editor.attempt={id,body:text,request_id:crypto.randomUUID()};
        close.disabled=input.disabled=submit.disabled=true;
        status.textContent=t('saving');status.className='';
        try {
          const saved=await request('add',editor.attempt);
          editor.text='';editor.attempt=null;
          if (panel!==dialog || current()?.id!==id) return;
          input.value='';showEntries(entries,saved);status.textContent=t('saved');
        } catch (error) {
          if (panel!==dialog || current()?.id!==id) return;
          status.className='expert-error';status.textContent=t(error?.status===403?'denied':'failed');
        } finally {
          if (panel===dialog) {
            input.disabled=close.disabled=false;submit.disabled=!meaningful(input.value);
            input.focus({preventScroll:true});
          }
        }
      };
    }
    body.append(element('h3',t('previous')),entries);panel.append(body);
    document.body.append(panel);panel.showModal();load(entries);
  }
  trigger.onclick=showDialog;
  function sync() {
    const id=current()?.id;
    trigger.hidden=document.body.dataset.view!=='modules'||!id||!app.canCheckProgress();
    if (trigger.hidden || draft?.id!==id) dismiss();
    if (draft?.id!==id) draft=null;
  }
  function reset(){dismiss();draft=null;trigger.hidden=true}
  document.addEventListener('bamco:render',sync);
  document.addEventListener('bamco:assessment-close',reset);
  document.addEventListener('bamco:session-expired',reset);
  new MutationObserver(()=>{trigger.textContent=t('title')}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  window.BAMCO_EXPERT_OPINIONS={
    title:()=>t('title'),load,
    hasDraft:()=>Boolean(draft && draft.id===current()?.id && meaningful(draft.text))
  };
  sync();
})();
