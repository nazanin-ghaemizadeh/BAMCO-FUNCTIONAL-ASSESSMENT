(() => {
  'use strict';
  const endpoint = 'https://cwpfzvcwuiawjtvsnpkq.supabase.co/rest/v1/rpc/bamco_weighting_guest';
  const publishableKey = 'sb_publishable_EWHLDNy9MiO26ZqdRYvSxQ_UU9pe3GM';
  const host = document.getElementById('expertForm');
  const hint = document.getElementById('expertHint');
  const languages = ['fa','en','zh'];
  const labels = {
    brand: ['خودروسازان بم','Bam Automobile Company','巴姆汽车公司'],
    title: ['پرسش‌نامه‌ی وزن‌دهی شاخص‌های خودرو','Vehicle criteria weighting questionnaire','车辆指标权重调查问卷'],
    language: ['انتخاب زبان','Choose language','选择语言'],
    loading: ['در حال باز کردن پرسش‌نامه…','Opening the questionnaire…','正在打开问卷…'],
    denied: ['این لینک معتبر نیست یا غیرفعال شده است. لطفاً لینک جدید را از فرستنده دریافت کنید.','This link is invalid or inactive. Please ask the sender for a new link.','该链接无效或已停用。请向发送者索取新链接。'],
    failed: ['پرسش‌نامه باز نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.','Could not open the questionnaire. Check your connection and try again.','无法打开问卷。请检查网络连接并重试。'],
    retry: ['تلاش دوباره','Try again','重试'],
    note: ['پس از پاسخ به هر بخش، «ذخیره» را بزنید. برای ادامه، همین لینک را در همین مرورگر باز کنید.','Save each section before leaving. To continue, open this link in the same browser.','完成每个部分后请点击“保存”。如需继续，请在同一浏览器中打开此链接。']
  };
  const id = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
  const pattern = new RegExp('^#invite/('+id+')/([0-9a-f]{64})(?:/(?:forms|new|e/'+id+'(?:/profile|/g/(?:[0-9]|1[0-5]))?))?/?$');
  let active, verified = false, generation = 0, language;
  const text = key => labels[key][languages.indexOf(language)];

  function localize() {
    const lang = new URL(location.href).searchParams.get('lang');
    language = languages.includes(lang) ? lang : 'fa';
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
    document.title = text('title')+' | '+text('brand');
    document.getElementById('brandName').textContent = text('brand');
    document.getElementById('brandTitle').textContent = text('title');
    document.querySelector('.brand-logo').alt = '';
    document.getElementById('assessmentLanguages').setAttribute('aria-label',text('language'));
    for (const btn of document.querySelectorAll('[data-language]')) {
      btn.setAttribute('aria-pressed',String(btn.dataset.language === language));
      btn.onclick = () => {
        if (btn.dataset.language === language) return;
        const url = new URL(location.href);
        url.searchParams.set('lang',btn.dataset.language);
        history.replaceState(history.state,'',url);
        boot();
      };
    }
    hint.textContent = text('note');
  }

  // This page sends only the invitation and this browser's own edit key.
  // Never attach a portal session or allow the caller to choose an RPC endpoint.
  function rpcFor(guest) {
    return async (_name,{operation,args={}}) => {
      const controller = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),30000);
      try {
        const response = await fetch(endpoint,{
          method:'POST', credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer',
          headers:{apikey:publishableKey, 'Content-Type':'application/json'},
          body:JSON.stringify({operation,args:{...args,...guest}}),
          signal:controller.signal
        });
        const data = await response.json();
        if (!response.ok) return {data:null,error:{code:data?.code || String(response.status)}};
        if (!data) throw new Error('Empty response');
        return {data,error:null};
      } catch {
        return {data:null,error:{code:'network'}};
      } finally {
        clearTimeout(timeout);
      }
    };
  }

  function showState(key,retry) {
    hint.hidden = true;
    const block = document.createElement('section');
    block.className = 'surface bw-card guest-state';
    const message = document.createElement('p');
    message.setAttribute('role', key === 'loading' ? 'status' : 'alert');
    message.textContent = text(key);
    block.append(message);
    if (retry) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'assessment-action assessment-create-action';
      button.textContent = text('retry');
      button.onclick = retry;
      block.append(button);
    }
    host.replaceChildren(block);
  }

  async function boot() {
    const current = ++generation;
    localize();
    const match = pattern.exec(location.hash);
    if (!match) { showState('denied'); return; }
    if (location.hash.endsWith('/')) history.replaceState(history.state,'',location.hash.slice(0,-1));
    const guest = {panel:match[1],invite:match[2]};
    if (active && (active.panel !== guest.panel || active.invite !== guest.invite)) {
      // Reset all in-memory drafts before switching invitation contexts.
      location.reload();
      return;
    }
    active = guest;
    if (!window.BAMCO_WEIGHTING?.mount || !window.BAMCO_WEIGHTING_CATALOG || !window.BAMCO_WEIGHTING_COPY) {
      showState('failed',()=>location.reload());
      return;
    }
    const requestRpc = rpcFor(guest);
    // A denied response can mean a revoked link or an obsolete browser edit key.
    // Recheck the invitation itself before offering a fresh form.
    async function checkInvite(stillCurrent) {
      verified = false;
      showState('loading');
      const {data,error} = await requestRpc(null,{operation:'check'});
      if (current !== generation || !stillCurrent()) return false;
      if (error?.code === '42501' || data?.active === false) { showState('denied'); return false; }
      if (data?.active !== true) { showState('failed',boot); return false; }
      verified = true;
      hint.hidden = false;
      return true;
    }
    if (!verified && !await checkInvite(()=>true)) return;
    hint.hidden = false;
    window.BAMCO_WEIGHTING.mount(host,{language,guest,requestRpc,home:boot,checkInvite});
  }

  window.addEventListener('popstate',boot);
  window.addEventListener('pageshow',event=>{if(event.persisted){verified=false;boot()}});
  boot();
})();
