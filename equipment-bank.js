(() => {
  'use strict';
  const words = {
    title: ['آپشن‌ها و اکسسوری‌ها', 'Options & accessories', '选装配置与附件'],
    back: ['بازگشت', 'Back', '返回'],
    create: ['افزودن آپشن یا اکسسوری', 'Add option or accessory', '添加选装配置或附件'],
    edit: ['ویرایش', 'Edit', '编辑'], delete: ['حذف', 'Delete', '删除'], restore: ['بازیابی', 'Restore', '恢复'],
    save: ['ذخیره', 'Save', '保存'], cancel: ['انصراف', 'Cancel', '取消'], close: ['بستن', 'Close', '关闭'],
    query: ['جست‌وجو با نام، شناسه یا دسته‌بندی', 'Search by name, ID or category', '搜索名称、编号或类别'],
    kind: ['نوع', 'Type', '类型'], group: ['دسته‌بندی', 'Category', '类别'],
    F: ['آپشن‌های کارخانه‌ای', 'Factory options', '原厂配置'], A: ['اکسسوری‌ها', 'Accessories', '附件'],
    state: ['وضعیت', 'Status', '状态'], all: ['همه', 'All', '全部'],
    active: ['فعال', 'Active', '启用'], deleted: ['حذف‌شده', 'Deleted', '已删除'],
    clearFilters: ['پاک کردن فیلترها', 'Clear filters', '清除筛选'],
    empty: ['موردی با این مشخصات پیدا نشد.', 'No matching items.', '没有匹配的项目。'],
    count: ['تعداد موارد', 'Items', '项目总数'], page: ['صفحه', 'Page', '页'],
    previous: ['صفحه قبل', 'Previous', '上一页'], next: ['صفحه بعد', 'Next', '下一页'],
    fa: ['نام فارسی (الزامی)', 'Persian name (required)', '波斯语名称（必填）'],
    en: ['نام انگلیسی', 'English name', '英语名称'], zh: ['نام چینی', 'Chinese name', '中文名称'],
    fallback: ['اگر نام انگلیسی یا چینی را خالی بگذارید، نام فارسی نمایش داده می‌شود.', 'Leave a translation blank to display the Persian name in that language.', '如未填写英文或中文名称，将显示波斯语名称。'],
    required: ['نام فارسی را وارد کنید.', 'Enter a Persian name.', '请填写波斯语名称。'],
    deleteHint: ['این مورد از فهرست انتخاب حذف می‌شود. انتخاب‌های قبلی در پرونده‌ها حفظ می‌شوند و می‌توانید این مورد را بازیابی کنید.', 'This item will be removed from the list of choices. Existing case selections will be preserved. You can restore the item later.', '该项目将从可选列表中移除。已有档案中的选择会保留，之后可以恢复此项目。'],
    restoreHint: ['این مورد دوباره در فهرست انتخاب نمایش داده می‌شود.', 'This item will be available for selection again.', '该项目将重新出现在可选列表中。'],
    saved: ['تغییرات ذخیره شد.', 'Changes saved.', '更改已保存。'],
    saving: ['در حال ذخیره…', 'Saving…', '正在保存…'],
    denied: ['به این بخش دسترسی ندارید.', 'You do not have access to this section.', '您无权访问此页面。'],
    error: ['ذخیره انجام نشد. دوباره تلاش کنید.', 'Could not save. Please retry.', '保存失败，请重试。'],
    duplicate: ['این نام قبلاً ثبت شده است. نام دیگری وارد کنید یا مورد قبلی را بررسی کنید.', 'This name already exists. Choose a different name or review the existing item.', '该名称已存在。请使用其他名称或检查已有项目。'],
    conflict: ['این مورد هم‌زمان تغییر کرده است. با دریافت نسخه جدید، تغییرات ذخیره‌نشده این فرم کنار گذاشته می‌شوند.', 'Someone else changed this item. Loading the latest version will discard unsaved changes in this form.', '此项目已被修改。加载最新版本将放弃此表单中尚未保存的更改。'],
    reload: ['دریافت نسخه جدید', 'Load latest version', '加载最新版本'],
    loadError: ['نسخه جدید دریافت نشد. دوباره تلاش کنید.', 'Could not load the latest version. Please retry.', '无法加载最新版本，请重试。'],
    refreshed: ['فهرست به‌روز شد. وضعیت فعلی را بررسی کنید.', 'List updated. Review the current status.', '列表已更新，请检查当前状态。']
  };
  const allowed = () => window.BAMCO_PORTAL?.can('settings-equipment');
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[۰-۹٠-٩]/g, digit => digit.charCodeAt(0) & 15).replace(/[\s\u200c\u200d]+/g, ' ').trim();

  function element(tag, value = '', className = '') {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function mount(host, {language = 'fa', home}) {
    const languages = ['fa', 'en', 'zh'];
    const index = Math.max(0, languages.indexOf(language));
    const local = values => values[index]?.trim() || values[0];
    const text = key => local(words[key]);
    const number = value => value.toLocaleString(index ? language : 'fa-IR');
    const button = (key, action, className = 'assessment-action') => {
      const node = element('button', text(key), className);
      node.type = 'button'; node.dataset.ebAction = key; node.onclick = action;
      return node;
    };
    host.classList.add('question-bank', 'equipment-bank');
    host.lang = languages[index]; host.dir = index ? 'ltr' : 'rtl'; host.dataset.noTranslate = '';
    const back = button('back', home);
    back.classList.add('assessment-back-action');
    if (!allowed()) { host.replaceChildren(element('p', text('denied')), back); return; }

    const store = window.BAMCO_EQUIPMENT_STORE;
    const groups = new Map(store.categories().map(group => [String(group.id), group]));
    const header = element('div', '', 'qb-header');
    const divider = element('div', '', 'welcome-divider');
    divider.setAttribute('aria-hidden', 'true');
    divider.append(element('i'), element('i'), element('i'));
    const navigation = element('div', '', 'assessment-page-toolbar');
    navigation.append(back, button('create', () => openDialog('create'), 'assessment-action qb-primary portal-add'));
    header.append(element('h1', text('title'), 'gate-title welcome-title'), divider, navigation);
    const toolbar = element('div', '', 'qb-filters');
    const status = element('p', '', 'qb-status'); status.setAttribute('role', 'status');
    const results = element('div', '', 'qb-results');
    const count = element('p', '', 'qb-count'); count.tabIndex = -1; count.setAttribute('aria-live', 'polite');
    host.replaceChildren(header, toolbar, status, results);
    const pageSize = 12;
    let page = 0;

    function choices(control, keys, all) {
      if (all) control.append(new Option(text('all'), ''));
      for (const key of keys) control.append(new Option(text(key), key));
    }

    function setGroups(control, kind, value, all = false) {
      control.replaceChildren();
      if (all) control.append(new Option(text('all'), ''));
      for (const [id, group] of groups) {
        if (!kind || kind === group.kind) control.append(new Option(local(group.title), id));
      }
      if (value && groups.get(value)?.kind === kind) control.value = value;
      control._refreshDropdown?.();
    }

    function filter(key) {
      const label = element('label', text(key));
      const control = element(key === 'query' ? 'input' : 'select');
      control.dataset.filter = key;
      if (key === 'query') { control.type = 'search'; control.oninput = refilter; }
      else control.onchange = refilter;
      label.append(control); toolbar.append(label);
      return control;
    }
    const query = filter('query'), kind = filter('kind'), group = filter('group'), state = filter('state');
    choices(kind, ['F', 'A'], true); choices(state, ['active', 'deleted'], true); state.value = 'active';
    setGroups(group, '', '', true);
    kind.onchange = () => { setGroups(group, kind.value, '', true); refilter(); };
    toolbar.append(button('clearFilters', () => {
      query.value = kind.value = ''; state.value = 'active';
      setGroups(group, '', '', true); kind._refreshDropdown?.(); state._refreshDropdown?.();
      refilter(); query.focus();
    }));
    window.BAMCO_DROPDOWNS?.(toolbar);

    function refilter() { page = 0; status.textContent = ''; renderResults(); }

    function card(item) {
      const category = groups.get(String(item.groupId));
      const article = element('article', '', 'qb-question'); article.dataset.equipmentId = item.id;
      const intro = element('div', '', 'qb-card-intro');
      const heading = element('div', '', 'qb-question-heading');
      if (window.BAMCO_REPORT_ART?.image && category?.art) {
        const symbol = element('span', '', 'qb-card-symbol');
        symbol.innerHTML = window.BAMCO_REPORT_ART.image(category.art);
        heading.append(symbol);
      }
      const taxonomy = element('div', '', 'qb-taxonomy');
      if (category) taxonomy.append(element('span', text(category.kind)), element('span', local(category.title)));
      const badge = element('span', text(item.deleted ? 'deleted' : 'active'), 'qb-badge' + (item.deleted ? ' inactive' : ''));
      heading.append(taxonomy, badge);
      const name = element('h2'); name.append(element('bdi', local(item.name)));
      intro.append(heading, name);
      const actions = element('div', '', 'qb-actions');
      const id = element('bdi', item.id, 'eb-id'); id.dir = 'ltr'; actions.append(id);
      for (const action of item.deleted ? ['restore'] : ['edit', 'delete']) {
        const control = button(action, () => openDialog(action, item));
        control.setAttribute('aria-label', text(action) + ' ' + local(item.name));
        if (action === 'edit') control.classList.add('qb-primary');
        actions.append(control);
      }
      article.append(intro, actions);
      return article;
    }

    function renderResults() {
      const terms = normalize(query.value).split(' ').filter(Boolean);
      const items = store.items().filter(item => {
        const category = groups.get(String(item.groupId));
        if (kind.value && category?.kind !== kind.value) return false;
        if (group.value && String(item.groupId) !== group.value) return false;
        if (state.value && Boolean(item.deleted) !== (state.value === 'deleted')) return false;
        if (!terms.length) return true;
        const haystack = normalize([item.id, ...item.name, ...(category?.title || [])].join(' '));
        return terms.every(term => haystack.includes(term));
      });
      // Put new entries first without changing the order of the original catalog.
      const sequence = item => item.id.length > 4 ? Number(item.id.slice(1)) : 0;
      items.sort((a,b)=>sequence(b)-sequence(a));
      const pages = Math.max(1, Math.ceil(items.length / pageSize));
      page = Math.min(page, pages - 1);
      count.textContent = text('count') + ' · ' + number(items.length);
      results.replaceChildren(count);
      if (!items.length) { results.append(element('p', text('empty'), 'eb-empty')); return; }
      const cards = element('div', '', 'qb-card-grid');
      for (const item of items.slice(page * pageSize, (page + 1) * pageSize)) cards.append(card(item));
      results.append(cards);
      if (pages < 2) return;
      const move = delta => { page += delta; renderResults(); count.focus(); count.scrollIntoView?.({block: 'start'}); };
      const pager = element('div', '', 'qb-pagination');
      const previous = button('previous', () => move(-1)), next = button('next', () => move(1));
      previous.disabled = page === 0; next.disabled = page === pages - 1;
      pager.append(previous, element('span', text('page') + ' ' + number(page + 1) + ' / ' + number(pages)), next);
      results.append(pager);
    }

    function openDialog(action, item) {
      if (!allowed()) { status.textContent = text('denied'); return; }
      const editing = action === 'edit' || action === 'create';
      const dialog = element('dialog', '', 'eb-dialog qb-dialog portal-dialog');
      const head = element('div', '', 'portal-dialog-head'), heading = element('div', '', 'portal-heading');
      const title = element('h2', text(action)); title.id = 'eb-dialog-title';
      dialog.setAttribute('aria-labelledby', title.id);
      const close = button('close', () => dialog.close(), 'portal-dialog-close');
      close.setAttribute('aria-label', text('close')); close.textContent = '×';
      heading.append(title); head.append(heading, close);
      const form = element('form', '', 'portal-dialog-body portal-editor');
      const fields = element('fieldset', '', 'portal-section');
      const controls = {};
      function field(key, tag = 'input') {
        const label = element('label', text(key), 'qb-field' + (key === 'fa' ? ' qb-wide' : ''));
        const control = element(tag); control.name = key; controls[key] = control;
        label.append(control); fields.append(label);
        return control;
      }
      if (editing) {
        const type = field('kind', 'select'), category = field('group', 'select');
        category.name = 'groupId'; type.required = category.required = true;
        choices(type, ['F', 'A']);
        const selected = item ? String(item.groupId) : group.value;
        type.value = groups.get(selected)?.kind || kind.value || 'F';
        setGroups(category, type.value, selected);
        type.onchange = () => setGroups(category, type.value);
        languages.forEach((code, i) => {
          const input = field(code); input.value = item?.name[i] || '';
          input.maxLength = 180; input.lang = code; input.dir = i ? 'ltr' : 'rtl';
          input.required = input.autofocus = i === 0;
        });
        fields.append(element('p', text('fallback'), 'qb-help'));
      } else {
        const name = element('strong', '', 'qb-wide'); name.append(element('bdi', local(item.name)));
        fields.append(name, element('p', text(action + 'Hint'), 'qb-help'));
      }
      const message = element('p', '', 'qb-error'); message.setAttribute('role', 'alert');
      const actions = element('div', '', 'qb-actions portal-actions');
      const submit = button(editing ? 'save' : action, null, 'portal-primary'); submit.type = 'submit';
      if (!editing) submit.dataset.ebAction = 'confirm';
      if (action === 'delete') submit.classList.add('eb-destructive');
      const cancel = button('cancel', () => dialog.close(), 'portal-secondary'); cancel.autofocus = !editing;
      const reload = button('reload', refresh, 'portal-primary'); reload.hidden = true;
      actions.append(submit, reload, cancel); form.append(fields, message, actions);
      dialog.append(head, form); host.append(dialog);
      dialog.onclose = () => dialog.remove();
      dialog.oncancel = event => { if (fields.disabled) event.preventDefault(); };
      window.BAMCO_DROPDOWNS?.(dialog); dialog.showModal();

      function busy(value) {
        fields.disabled = submit.disabled = cancel.disabled = close.disabled = reload.disabled = value;
        form.setAttribute('aria-busy', String(value));
      }
      async function refresh() {
        if (!allowed()) { message.textContent = text('denied'); return; }
        busy(true);
        try {
          await store.load();
          if (!dialog.isConnected) return;
          const latest = store.items().find(row => row.id === item?.id);
          dialog.close(); renderResults();
          if (latest && item.deleted === latest.deleted) openDialog(action, latest);
          else { status.textContent = text('refreshed'); count.focus(); }
        } catch {
          busy(false); message.textContent = text('loadError');
        }
      }
      form.onsubmit = async event => {
        event.preventDefault();
        if (submit.disabled || submit.hidden) return;
        if (!allowed()) { message.textContent = text('denied'); return; }
        const name = editing ? languages.map(code => controls[code].value.trim()) : item.name;
        if (editing && !name[0]) { message.textContent = text('required'); controls.fa.focus(); return; }
        const groupId = editing ? groups.get(controls.group.value).id : item.groupId;
        const payload = {id: item?.id ?? null, groupId, name, revision: item?.revision ?? 0, deleted: action === 'delete'};
        const label = submit.textContent;
        busy(true); message.textContent = ''; submit.textContent = text('saving');
        try {
          const saved = await store.save(payload);
          if (!dialog.isConnected) return;
          if (action === 'create') {
            query.value = '';
            state.value = 'active';
            const selectedKind = groups.get(saved.groupId).kind;
            if (kind.value) kind.value = selectedKind;
            setGroups(group, kind.value, group.value ? saved.groupId : '', true);
            kind._refreshDropdown?.(); state._refreshDropdown?.();
            page = 0;
          }
          dialog.close(); renderResults();
          status.replaceChildren(text('saved') + ' ', element('bdi', local(saved.name)));
          count.focus({preventScroll: true});
        } catch (error) {
          busy(false); submit.textContent = label;
          message.textContent = text(error?.conflict ? 'conflict' : error?.duplicate ? 'duplicate' : 'error');
          if (error?.conflict) { submit.hidden = true; reload.hidden = false; reload.focus(); }
          else if (error?.duplicate && editing) controls.fa.focus();
        }
      };
    }
    renderResults();
  }
  window.BAMCO_EQUIPMENT_BANK = {mount};
})();
