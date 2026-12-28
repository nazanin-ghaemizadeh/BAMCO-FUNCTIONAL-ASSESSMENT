(() => {
  'use strict';
  const app = window.BAMCO_ASSESSMENT;
  const current = () => window.BAMCO_CASES?.current?.();
  const language = () => window.BAMCO_I18N?.language || 'fa';
  const plainHeh = text => window.BAMCO_I18N?.plainHeh?.(text) ?? text;
  const words = {
    title:['نظر نهایی ارزیاب','Final evaluator opinion','评估员最终意见'],
    placeholder:['نظر خود را درباره این خودرو بنویسید…','Write your opinion about this vehicle…','请填写对该车辆的意见…'],
    add:['افزودن نظر','Add opinion','添加意见'],
    previous:['نظرهای ثبت‌شده','Recorded opinions','已提交的意见'],
    loading:['در حال دریافت نظرها…','Loading opinions…','正在加载意见…'],
    saving:['در حال ثبت…','Saving…','正在保存…'],
    saved:['نظر ثبت شد.','Opinion added.','意见已保存。'],
    empty:['هنوز نظری ثبت نشده است.','No opinions have been added.','暂无意见。'],
    readFailed:['نظرها دریافت نشدند.','Could not load opinions.','无法加载意见。'],
    failed:['ثبت نظر تأیید نشد. دوباره تلاش کنید.','Save not confirmed. Please retry.','未确认保存，请重试。'],
    denied:['اجازه تغییر نظر را ندارید.','You cannot change this opinion.','您无权更改此意见。'],
    edit:['ویرایش','Edit','编辑'],
    remove:['حذف','Delete','删除'],
    save:['ذخیره تغییرات','Save changes','保存更改'],
    cancel:['انصراف','Cancel','取消'],
    confirm:['این نظر حذف شود؟','Delete this opinion?','删除此意见？'],
    confirmList:['کل این پیام و همه موارد آن حذف شوند؟ برای حذف یک مورد، «ویرایش» را بزنید و همان سطر را حذف کنید.','Delete this message and all its items? To remove one item, choose Edit and remove that line.','确定删除整条消息及所有条目吗？如需删除单项，请点击编辑并删除对应行。'],
    discard:['تغییرات ذخیره نشده را کنار می‌گذارید؟','Discard unsaved changes?','放弃未保存的更改？'],
    conflict:['این نظر تغییر کرده یا حذف شده است. متن ویرایش شما هنوز اینجاست. پیش از بارگذاری دوباره صفحه، متن را کپی کنید.','This opinion changed or was deleted. Copy your draft before reloading the page.','意见已更改或删除。请先复制草稿，再重新加载页面。'],
    edited:['تغییرات ذخیره شد.','Changes saved.','更改已保存。'],
    deleted:['نظر حذف شد.','Opinion deleted.','意见已删除。'],
    editList:['برای ویرایش یا حذف هر مورد، سطر آن را تغییر دهید یا پاک کنید.','Edit or remove a line to change or delete an item.','编辑或删除对应行即可更改或删除条目。'],
    retry:['تلاش دوباره','Retry','重试']
  };
  const t = key => words[key][{fa:0,en:1,zh:2}[language()]] || words[key][0];
  const element = (tag,text='',cls='') => {
    const node=document.createElement(tag);
    if (text) node.textContent=plainHeh(text);
    if (cls) node.className=cls;
    return node;
  };
  function label(node,key) {
    node.dataset.expertLabel=key;
    node.textContent=key?t(key):'';
    return node;
  }
  const timestamp=()=>new Intl.DateTimeFormat(language()==='fa'?'fa-IR':language(),{
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Tehran'
  });
  const trigger=document.getElementById('expertOpinion');
  const writable = id => current()?.id===id && current().status==='active' && !app.isReadOnly() && app.canCheckProgress();
  const meaningful = value => /[^\s\u200c\u200d]/u.test(value);
  const onCasePage = () => document.body.dataset.view==='modules' &&
    !document.getElementById('moduleLanding')?.classList.contains('hidden');
  let page, draft;
  async function request(operation,args) {
    const {data,error}=await window.BAMCO_PORTAL.rpc('bamco_expert_opinions',{operation,args});
    if (error) throw error;
    if (!Array.isArray(data) || data.some(entry=>typeof entry?.id!=='string' || typeof entry.body!=='string' ||
       typeof entry.author!=='string' || !Number.isFinite(Date.parse(entry.created_at)))) throw Error('Invalid opinion list');
    if (['add','update'].includes(operation) && !data.some(entry=>entry.id===args.request_id && entry.body===args.body)) throw Error('Unconfirmed opinion');
    if (operation==='delete' && data.some(entry=>entry.id===args.request_id)) throw Error('Unconfirmed deletion');
    if(current()?.id===args.id&&data.every(row=>'reviewedTexts' in row)){
      window.BAMCO_COMMENTS?.installOpinions?.(args.id,data.flatMap(row=>row.reviewedTexts||[]));
    }
    return data;
  }
  function noteBody(value) {
    const note=element('div','','expert-body report-user-text');
    note.dir='auto';
    if (!/^\s*•\s+\S/m.test(value)) {note.textContent=plainHeh(value);return note}
    let list;
    for (const line of value.split(/\r?\n/)) {
      const item=line.match(/^\s*•\s+(.+)$/);
      if (item) {
        if (!list) {list=element('ul');note.append(list)}
        list.append(element('li',item[1]));
      } else if (line.trim()) {
        list=null;note.append(element('strong',line));
      }
    }
    return note;
  }
  // Only one mutation can replace the list at a time. Never discard an edit
  // because the add form or another row was submitted in the meantime.
  function manageRow(host,row,note,entry,panel) {
    const id=current().id;
    const controls=element('div','','expert-row-actions');
    const status=element('span');status.setAttribute('role','status');
    const button=(key,tag,style='secondary')=>{
      const b=label(element('button','',style),key);b.type='button';b.setAttribute('data-expert-'+tag,'');return b;
    };
    const edit=button('edit','edit'),remove=button('remove','delete');
    const active=()=>panel===page && row.isConnected && writable(id);
    function lock(locked) {
      panel.querySelectorAll('form button,[data-expert-edit],[data-expert-delete]').forEach(b=>b.disabled=locked);
      const input=panel.querySelector('form textarea');
      input.disabled=locked;
      if (!locked) panel.querySelector('form button').disabled=!meaningful(input.value);
    }
    function standard() {
      controls.replaceChildren(status,edit,remove);
      label(status,'');note.hidden=false;delete panel.dataset.editing;
    }
    async function change(operation,body) {
      if (!active() || panel.dataset.busy) return;
      const message=panel.querySelector('[data-expert-status]');
      label(message,'');message.className='';
      panel.dataset.busy='1';lock(true);
      row.querySelectorAll('textarea,button').forEach(el=>el.disabled=true);
      label(status,'saving');status.className='';
      try {
        const saved=await request(operation,{id,request_id:entry.id,revision:entry.revision,body});
        if (!active()) return;
        delete panel.dataset.editing;
        showEntries(host,saved);
        label(message,operation==='delete'?'deleted':'edited');
      } catch(error) {
        if (!active()) return;
        const conflict=error.code==='40001'||error.status===409;
        status.className='expert-error';
        label(status,conflict?'conflict':error.code==='42501'||error.status===403?'denied':'failed');
      } finally {
        if (panel===page) {
          delete panel.dataset.busy;
          if (!panel.dataset.editing) lock(false);
          else row.querySelectorAll('textarea,button').forEach(el=>el.disabled=false);
        }
      }
    }
    edit.onclick=()=>{
      if (!active() || panel.dataset.editing) return;
      lock(true);panel.dataset.editing='1';
      const input=element('textarea');input.value=plainHeh(entry.body);input.maxLength=4000;
      input.rows=Math.min(12,Math.max(4,input.value.split('\n').length+2));
      input.setAttribute('aria-label',t('edit')+' · '+t('title'));
      const save=button('save','save','primary'),cancel=button('cancel','cancel');
      save.onclick=()=>{const value=plainHeh(input.value.trim());if(meaningful(value))change('update',value)};
      input.oninput=()=>{save.disabled=!meaningful(input.value)};
      cancel.onclick=()=>{standard();lock(false);edit.focus()};
      status.className='';label(status,'');
      controls.replaceChildren();
      if (note.querySelector('li')) controls.append(label(element('small'),'editList'));
      controls.append(input,status,save,cancel);
      note.hidden=true;input.focus();
    };
    remove.onclick=()=>{
      if (active() && confirm(t(note.querySelector('li')?'confirmList':'confirm'))) change('delete');
    };
    standard();row.append(controls);
  }
  // Keep the source and its revision separate from the displayed opinion.
  const cards=new WeakMap();
  function localizeCard(row){
    const card=cards.get(row);
    if(!card)return;
    const {entry,author,note,display}=card,lang=language(),service=window.BAMCO_COMMENTS;
    const token=card.token={};
    const set=(node,original,isBody)=>{
      const put=value=>{
        if(card.token!==token)return;
        if(!isBody)node.textContent=plainHeh(value);
        else node.replaceChildren(...noteBody(value).childNodes);
      };
      const checked=service?.reviewed?.(original,lang);
      if(checked!=null){put(checked);return}
      if(lang==='fa'||!service?.translate||(!isBody&&!/[\u0600-\u06ff]/.test(original))){
        put(display?.(original)??original);return;
      }
      put(t('loading'));
      service.translate(original,lang).then(put,()=>{
        if(card.token!==token)return;
        const retry=element('button',t('retry'),'secondary');retry.type='button';
        retry.onclick=()=>localizeCard(row);
        node.replaceChildren(retry);
      });
    };
    set(author,entry.author,false);set(note,entry.body,true);
  }
  function showEntries(host,entries) {
    host.replaceChildren();
    if (!entries.length) {host.append(label(element('p','','expert-empty'),'empty'));return}
    const dateFormat=timestamp();
    const display=host.closest('.rd-feedback')?window.BAMCO_I18N?.displayDigits:null;
    for (const entry of entries) {
      const row=element('article'),meta=element('div','','expert-meta');
      row.dataset.expertEntry='';
      const author=element('bdi'),at=element('time',dateFormat.format(new Date(entry.created_at)));
      at.dateTime=entry.created_at;
      meta.append(author,at);
      // A localized feedback card must never change the editable opinion.
      const note=noteBody('');
      cards.set(row,{entry,author,note,display});
      localizeCard(row);
      row.append(meta,note);host.append(row);
      if (page?.contains(host) && entry.can_edit===true && writable(current().id)) manageRow(host,row,note,entry,page);
    }
    host.scrollTop=0;
  }
  function load(host) {
    const id=current()?.id;
    if (!id || !app.canCheckProgress()) return;
    host.dataset.noTranslate='';
    host.classList.add('expert-entries');
    const loading=label(element('p','','expert-empty'),'loading');
    host.replaceChildren(loading);
    // A faster save or a newer request can replace this loading state.
    const active=()=>loading.isConnected && current()?.id===id && app.canCheckProgress();
    request('list',{id}).then(entries=>{
      if (active()) showEntries(host,entries);
    }).catch(()=>{
      if (!active()) return;
      const retry=label(element('button','','secondary'),'retry');retry.type='button';
      retry.onclick=()=>load(host);
      host.replaceChildren(label(element('p','','expert-empty'),'readFailed'),retry);
    });
  }
  function dismiss() {
    page?.remove();page=null;
  }
  function mount(host,id) {
    const panel=element('section');page=panel;
    panel.id='expertOpinionDialog';panel.dataset.noTranslate='';
    panel.dataset.caseId=id;
    panel.setAttribute('aria-labelledby','pageTitle');
    const body=element('div','','expert-panel'),entries=element('div');
    if (writable(id)) {
      if (draft?.id!==id) draft={id,text:'',attempt:null};
      const editor=draft;
      const form=element('form'),input=element('textarea');
      input.placeholder=t('placeholder');input.setAttribute('aria-label',t('title'));
      input.rows=4;input.maxLength=4000;input.required=true;
      input.value=editor.text;
      const actions=element('div','','expert-actions'),submit=label(element('button','','primary'),'add');
      submit.type='submit';submit.disabled=!meaningful(input.value);
      const status=element('span');status.dataset.expertStatus='';status.setAttribute('role','status');
      actions.append(status,submit);form.append(input,actions);body.append(form);
      input.oninput=()=>{
        editor.text=input.value;submit.disabled=!meaningful(input.value);label(status,'');
      };
      form.onsubmit=async event=>{
        event.preventDefault();
        const text=plainHeh(input.value.trim());
        if (submit.disabled || !meaningful(text) || !writable(id) || panel!==page || panel.dataset.editing || panel.dataset.busy) return;
        // A retry after a lost response must not create a duplicate entry.
        if (editor.attempt?.body!==text) editor.attempt={id,body:text,request_id:crypto.randomUUID()};
        input.disabled=submit.disabled=true;panel.dataset.busy='1';
        entries.inert=true;
        label(status,'saving');status.className='';
        try {
          const saved=await request('add',editor.attempt);
          editor.text='';editor.attempt=null;
          if (panel!==page || current()?.id!==id) return;
          input.value='';showEntries(entries,saved);label(status,'saved');
        } catch (error) {
          if (panel!==page || current()?.id!==id) return;
          status.className='expert-error';label(status,error?.status===403?'denied':'failed');
        } finally {
          if (panel===page) {
            delete panel.dataset.busy;entries.inert=false;
            input.disabled=false;submit.disabled=!meaningful(input.value);
            input.focus({preventScroll:true});
          }
        }
      };
    }
    body.append(label(element('h3'),'previous'),entries);panel.append(body);
    host.append(panel);load(entries);
  }
  function sync() {
    const id=current()?.id,allowed=Boolean(id && app.canCheckProgress());
    trigger.hidden=!onCasePage()||!allowed;
    if (draft && (draft.id!==id || !allowed || !writable(id))) draft=null;
    const host=document.getElementById('caseToolPage');
    if (!host || !allowed || document.body.dataset.view!=='expertOpinion') return dismiss();
    if (page?.parentElement===host && page.dataset.caseId===id && Boolean(page.querySelector('form'))===writable(id)) return;
    dismiss();mount(host,id);
  }
  document.addEventListener('bamco:before-tool-leave',event=>{
    if (page?.dataset.busy || (page?.dataset.editing && !confirm(t('discard')))) event.preventDefault();
  });
  document.addEventListener('bamco:language',()=>{
    document.querySelectorAll('[data-expert-entry]').forEach(localizeCard);
    if (!page) return;
    // Keep unsaved inputs and in-flight requests intact while relabeling the page.
    const add=page.querySelector('form textarea');
    if (add) {
      add.placeholder=t('placeholder');add.setAttribute('aria-label',t('title'));
    }
    const edit=page.querySelector('.expert-row-actions textarea');
    if (edit) edit.setAttribute('aria-label',t('edit')+' · '+t('title'));
    page.querySelectorAll('[data-expert-label]').forEach(node=>label(node,node.dataset.expertLabel));
    const format=timestamp();
    page.querySelectorAll('time').forEach(at=>at.textContent=format.format(new Date(at.dateTime)));
  });
  function reset(){dismiss();draft=null;trigger.hidden=true}
  document.addEventListener('bamco:render',sync);
  document.addEventListener('bamco:assessment-close',reset);
  document.addEventListener('bamco:session-expired',reset);
  window.BAMCO_EXPERT_OPINIONS={
    title:()=>t('title'),load,
    async forReport(id,{withRevision=false}={}) {
      if (!id || id!==current()?.id || !app.canCheckProgress()) throw Error('Unavailable case');
      const entries=await request('list',{id});
      if (id!==current()?.id || !app.canCheckProgress()) throw Error('Case changed');
      return entries.map(({id,revision,author,body,created_at})=>({
        ...(withRevision?{id,revision}:{}),author:plainHeh(author),body:plainHeh(body),created_at
      }));
    },
    hasDraft:()=>Boolean(page?.dataset.busy || page?.dataset.editing || (draft && draft.id===current()?.id && meaningful(draft.text)))
  };
  sync();
})();
