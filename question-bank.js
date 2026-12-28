(() => {
  'use strict';
  const database = window.BAMCO_DATA;
  const originals = database.tests.map(test => structuredClone(test));
  let revisions = new Map();
  let pendingLoad;
  const routeNames = {
    urban: ['شهری', 'Urban', '城市'], rural: ['برون‌شهری', 'Interurban', '城际'],
    hot: ['گرمسیری', 'Hot climate', '高温'], mountain: ['کوهستانی', 'Mountain', '山区'],
    offroad: ['خارج‌جاده / خاکی', 'Off-road', '越野'], stationary: ['ایستا / کارگاهی', 'Stationary / workshop', '静态 / 车间']
  };
  const criterionColors = [
    ['315F9A','EAF1FB'],['9B456A','FBEAF1'],['1B786A','E4F5EF'],
    ['986510','FFF3D8'],['7250A6','F1EAFB'],['AF5934','FFF0E5'],
    ['41813D','EAF5E4'],['965B91','F7EBF5'],['287B91','E4F4F8'],
    ['8B703B','F6F0E0'],['526CB0','EDF0FC'],['AE514B','FCECE9'],
    ['35877D','E5F5F2'],['85546C','F4EAF0'],['657C36','F1F5E4']
  ];
  function criterionTheme(name) {
    const names = [...new Set([...(window.BAMCO_WORKBOOK?.criteria || []).map(c=>c.name), ...database.tests.map(t=>t.cat)])];
    let index = names.indexOf(name);
    if (index < 0) index = Array.from(name || '').reduce((n,c)=>(n+c.charCodeAt(0)) % criterionColors.length,0);
    const [ink, tint] = criterionColors[index % criterionColors.length];
    return {ink,tint};
  }
  const words = {
    title: ['بانک سؤالات', 'Question bank', '题库'], back: ['بازگشت', 'Back', '返回'],
    proposed: ['سؤال جدید', 'New question', '新问题'],
    editProposal: ['ویرایش سؤال پیشنهادی', 'Edit proposed question', '编辑建议问题'],
    apply: ['اعمال تغییرات', 'Apply changes', '应用更改'],
    proposalFields: ['عنوان، شاخص، زیرشاخص، روش اجرا و روش سنجش را کامل کنید.', 'Complete the title, criterion, subcriterion, procedure and measurement method.', '请填写标题、指标、子指标、测试方法及测量方法。'],
    proposalRoad: ['نوع جاده یا حالت ایستا را انتخاب کنید.', 'Select a road type or stationary mode.', '请选择道路类型或静态模式。'],
    proposalLoad: ['حداقل یک حالت بار انتخاب کنید.', 'Select at least one load condition.', '请至少选择一种载荷条件。'],
    proposalVehicle: ['مشخصات خودرو باید شامل خودروی این پرونده باشد.', 'Include the vehicle in this assessment.', '适用车辆必须包括本次评估的车辆。'],
    duplicate: ['این عنوان در بانک سؤالات وجود دارد.', 'This title already exists in the question bank.', '题库中已存在该标题。'],
    unselected: ['انتخاب نشده', 'None selected', '未选择'],
    create: ['تعریف سؤال / آزمون', 'Add question / test', '新增问题 / 测试'],
    edit: ['ویرایش', 'Edit', '编辑'], save: ['ذخیره تغییرات', 'Save changes', '保存更改'],
    cancel: ['انصراف', 'Cancel', '取消'], close: ['بستن', 'Close', '关闭'], search: ['جست‌وجو در همه مشخصات', 'Search all fields', '搜索全部字段'],
    category: ['شاخص', 'Criterion', '指标'], sub: ['زیرشاخص', 'Subcriterion', '子指标'],
    newSub: ['زیرشاخص جدید…', 'New subcriterion…', '新增子指标…'],
    subName: ['نام زیرشاخص جدید', 'New subcriterion name', '新子指标名称'],
    all: ['همه', 'All', '全部'], selectAll: ['انتخاب همه', 'Select all', '全选'], state: ['وضعیت', 'Status', '状态'],
    active: ['فعال', 'Active', '启用'], inactive: ['غیرفعال', 'Inactive', '停用'],
    review: ['وضعیت تأیید', 'Review status', '审核状态'],
    approved: ['تأیید نهایی', 'Approved', '已确认'],
    pending: ['در انتظار تأیید', 'Pending review', '待审核'],
    approve: ['تأیید نهایی سؤال', 'Approve question', '确认问题'],
    revoke: ['بازگرداندن به وضعیت در انتظار تأیید', 'Return to pending review', '恢复待审核状态'],
    reviewReset: ['پس از ذخیره ویرایش، سؤال دوباره در انتظار تأیید قرار می‌گیرد.', 'Saving edits returns this question to pending review.', '保存编辑后，此问题将重新进入待审核状态。'],
    scoreEffect: ['اثر ویرایش بر نمره‌ها', 'Effect on scores', '编辑对评分的影响'],
    changeMeaning: ['مفهوم سؤال تغییر کرده و ارزیابی مجدد لازم است', 'The meaning has changed and the question needs to be assessed again', '问题含义已更改，需要重新评估'],
    changeHint: ['برای اصلاح نگارشی این گزینه را خالی بگذارید. با انتخاب آن، پاسخ‌های قبلی در سوابق می‌مانند و برای این سؤال در پرونده‌های فعال باید نمره جدید ثبت شود.', 'Leave this unchecked for wording corrections. If selected, previous answers stay in the history and active cases require a new score for this question.', '如仅修改措辞，请勿勾选。勾选后，原答复将保留在历史记录中，进行中的评估需要为此问题重新评分。'],
    export: ['خروجی اکسل', 'Export to Excel', '导出 Excel'],
    exporting: ['در حال ساخت فایل اکسل…', 'Preparing workbook…', '正在生成工作簿…'],
    exportError: ['فایل اکسل ساخته نشد. دوباره تلاش کنید.', 'Could not create the workbook. Please retry.', '无法生成工作簿，请重试。'],
    exportHint: ['دانلود همه سؤال‌های مطابق فیلتر در تمام صفحات', 'Download all matching questions across all pages', '下载所有页面中符合筛选条件的问题'],
    enable: ['فعال‌سازی', 'Activate', '启用'], disable: ['غیرفعال‌سازی', 'Deactivate', '停用'],
    name: ['عنوان سؤال / آزمون', 'Question / test title', '问题 / 测试标题'],
    profile: ['شرایط و روش اجرای آزمون', 'Test conditions and procedure', '测试条件和方法'],
    measure: ['روش سنجش', 'Measurement method', '测量方法'],
    placement: ['محل نمایش', 'Placement', '显示位置'],
    distribution: ['دامنه نمایش', 'Availability', '显示范围'],
    alignmentOnly: ['فقط با تخصیص به پرونده', 'Only when assigned to a case', '仅限已指定的评估'],
    releaseHint: ['با برداشتن تیک، سؤال طبق شرایط بانک در همه پرونده‌های فعال مرتبط نمایش داده می‌شود.', 'Uncheck to include the question in all matching active cases under the bank rules.', '取消勾选后，将按题库条件在所有适用的进行中评估中显示此题。'],
    comprehensive: ['ارزیابی جامع', 'Comprehensive assessment', '综合评估'],
    drive: ['قابلیت رانندگی', 'Drivability', '驾驶性能'],
    durability: ['دوام عملکردی', 'Durability', '耐久性'], supplementary: ['استاتیک', 'Static', '静态'],
    comprehensiveHint: ['همه آزمون‌های فعال، متناسب با مشخصات خودرو، در ارزیابی جامع نمایش داده می‌شوند.', 'All active tests appear in comprehensive assessment for applicable vehicles.', '综合评估显示适用于车辆的所有已启用测试。'],
    days: ['روزهای نمایش در قابلیت رانندگی', 'Drivability days', '驾驶性能测试日期'],
    day: ['روز', 'Day', '天'], everyDay: ['انتخاب همه روزها', 'Select all days', '选择全部日期'],
    clearDays: ['پاک کردن انتخاب روزها', 'Clear days', '清除日期'],
    roads: ['نوع جاده', 'Road type', '道路类型'], loads: ['حالت بار', 'Load condition', '载荷状态'],
    allLoads: ['همه حالت‌های بار', 'All load conditions', '全部载荷状态'],
    allRoads: ['همه انواع جاده', 'All road types', '全部道路类型'],
    clearFilters: ['پاک کردن فیلترها', 'Clear filters', '清除筛选'],
    vehicles: ['مشخصات خودروهای مشمول', 'Applicable vehicles', '适用车辆'],
    conditions: ['شرایط و زمان‌بندی آزمون', 'Test conditions and schedule', '测试条件与安排'],
    cls: ['کلاس خودرو', 'Vehicle class', '车辆类别'], body: ['نوع بدنه', 'Body', '车身'],
    power: ['قوای محرکه', 'Powertrain', '动力系统'], gear: ['گیربکس', 'Transmission', '变速箱'],
    vehicleDrive: ['سیستم انتقال قدرت', 'Drive system', '驱动系统'],
    driveDay: ['روز قابلیت رانندگی', 'Drivability day', '驾驶性能测试日'],
    stopped: ['حین توقف', 'At rest', '停车时'],
    moving: ['حین حرکت', 'In motion', '行驶中'],
    outdated: ['سؤال تغییر کرده است. نسخه تازه را بررسی کنید.', 'Question updated elsewhere. Review the latest version.', '问题已被修改，请查看最新版本。'],
    freq: ['تناوب اجرا در دوام', 'Durability frequency', '耐久性测试频率'],
    notApplicable: ['نامرتبط', 'Not applicable', '不适用'],
    error: ['ذخیره انجام نشد. دوباره تلاش کنید.', 'Could not save. Please retry.', '保存失败，请重试。'],
    loadError: ['بانک سؤالات دریافت نشد.', 'Could not load the question bank.', '无法加载题库。'],
    retry: ['تلاش دوباره', 'Retry', '重试'], loading: ['در حال دریافت سؤالات…', 'Loading questions…', '正在加载问题…'],
    saved: ['تغییرات ذخیره شد.', 'Changes saved.', '更改已保存。'],
    conflict: ['این سؤال هم‌زمان ویرایش شده است. فرم را ببندید و نسخه تازه را باز کنید.', 'This question changed in another session. Close and reopen the editor to review the latest version.', '此问题已在其他会话中更改。请关闭并重新打开编辑器。'],
    selectDays: ['حداقل یک روز برای قابلیت رانندگی انتخاب کنید.', 'Choose at least one drivability day.', '请至少选择一个驾驶性能测试日期。'],
    selectRoad: ['برای آزمون دوام، نوع جاده یا حالت ایستا را انتخاب کنید.', 'Choose a road type or stationary mode for durability.', '请为耐久性测试选择道路类型或静态模式。'],
    selectVehicle: ['برای هر مشخصه خودرو حداقل یک گزینه انتخاب کنید.', 'Choose at least one option for each vehicle condition.', '请为每个车辆条件至少选择一个选项。'],
    offroadDrive: ['برای سؤال اختصاصی آفرود فقط AWD یا 4WD یا هر دو را انتخاب کنید.', 'For an off-road question, select AWD, 4WD or both.', '仅适用于越野的问题，请选择 AWD、4WD 或两者。'],
    empty: ['سؤالی مطابق فیلتر پیدا نشد.', 'No matching questions.', '没有匹配的问题。'],
    previous: ['صفحه قبل', 'Previous', '上一页'], next: ['صفحه بعد', 'Next', '下一页'],
    count: ['سؤال', 'questions', '个问题'], page: ['صفحه', 'Page', '页'],
    unspecified: ['تعیین‌نشده', 'Unspecified', '未指定']
  };
  // The stored labels and filter values stay stable across language changes.
  const captions = {
    'وزن خالص خودرو': ['وزن خالص خودرو','Curb weight','整备质量'],
    'سرنشینان کامل': ['سرنشینان کامل','All seats occupied','满员'],
    'فقط راننده': ['فقط راننده','Driver only','仅驾驶员'],
    'بار کامل': ['بار کامل','Full load','满载'],
    'نیمه بار': ['نیمه بار','Half load','半载'],
    'بدون بار صندوق': ['بدون بار صندوق','Empty luggage compartment','行李厢空载'],
    'بار کامل صندوق': ['بار کامل صندوق','Fully loaded luggage compartment','行李厢满载'],
    'بار یدک': ['بار یدک','Towing load','牵引载荷'],
    Sedan: ['سدان','Sedan','轿车'], Pickup: ['پیکاپ','Pickup','皮卡'],
    Station: ['استیشن','Station wagon','旅行车'], Hatchback: ['هاچ‌بک','Hatchback','掀背车'],
    Crossover: ['کراس‌اوور','Crossover','跨界车'], SUV: ['شاسی‌بلند','SUV','运动型多用途车'],
    Manual: ['دستی','Manual','手动'], Automatic: ['اتوماتیک','Automatic','自动']
  };
  const vehicleFields = ['cls','body','power','gear','vehicleDrive'];
  const bodyProfiles = {
    Sedan: 'M2 16V13Q2 11 7 11L13 10L20 5H32L41 10L48 11L49 16H45 M16 10L21 6H31L37 10Z M26 6V10',
    SUV: 'M2 16V10L12 9L18 3H44L48 10V16H45 M15 9L19 4.5H42L44 9Z M26 5V9 M35 5V9 M21 1H40',
    Crossover: 'M2 16L3 11L13 9L20 4H33Q37 4 41 7L47 10L49 16H45 M16 9L21 5.5H33L40 9Z M27 6V9',
    Pickup: 'M2 16V10L11 9L16 3H29L30 10H49V16H45 M14 9L17 4.5H27V9Z M22 5V9 M30 10V16',
    Station: 'M2 16V12L13 10L20 5H43L48 11V16H45 M16 10L21 6.5H42L44 10Z M27 7V10 M35 7V10',
    Hatchback: 'M3 16L4 12L13 10L20 5H37L45 11L46 16H45 M16 10L21 6.5H36L40 10Z M28 7V10'
  };
  const vehicleKey = key => key === 'vehicleDrive' ? 'drive' : key;
  const englishVehicle = (key, language) => language !== 'zh' && ['body','gear'].includes(key);
  const loads = test => test.loadConditions ?? window.BAMCO_WORKBOOK?.tests[test.sourceId]?.loads ?? [];
  const roads = test => [...(test.routeIds || []), ...(test.stationary ? ['stationary'] : [])];
  const offroadOnly = test => window.BAMCO_ASSESSMENT_RULES?.offroadOnly?.(test)
    ?? (test.routeIds.length === 1 && test.routeIds[0] === 'offroad');
  const offroadDrive = drive => drive === 'AWD' || drive === '4WD';
  const matches = (test, load, road) => (!load || loads(test).includes(load)) && (!road || roads(test).includes(road));
  const canEdit = () => window.BAMCO_PORTAL.can('setup');
  const label = key => (words[key] || routeNames[key])[['fa','en','zh'].indexOf(window.BAMCO_I18N?.language || 'fa')];

  // The legacy frequency text contains a mode and fixed checkpoints. Only the
  // mode belongs to the question; derive checkpoints from the current settings.
  function frequencyMode(test) {
    // Bank metadata does not grant placement in another assessment. A stationary
    // check can still require a matching road before the vehicle comes to rest.
    if (test.alignmentOnly) return test.stationary ? 'stopped' : test.routeIds?.length ? 'moving' : null;
    if (!test.scope?.includes('durability')) return null;
    if (/حین\s+توقف/.test(test.freq)) return 'stopped';
    if (/حین\s+حرکت/.test(test.freq)) return 'moving';
    const moving = !!test.routeIds?.length;
    if (moving === !!test.stationary) return 'unspecified';
    return moving ? 'moving' : 'stopped';
  }
  const schedules = new Map();
  function frequencyLabel(mode, count = 4, language = 'fa') {
    if (!mode) return '';
    count = Number(count);
    if (!Number.isInteger(count) || count < 1 || count > 100) count = 4;
    const key = language + '/' + count;
    if (!schedules.has(key)) {
      const percent = new Intl.NumberFormat(language, {style:'percent',maximumFractionDigits:2});
      const points = Array.from({length:count}, (_,i)=>percent.format((i+1)/count));
      const list = language === 'fa' && count > 1
        ? points.slice(0,-1).join('، ') + ' و ' + points.at(-1)
        : new Intl.ListFormat(language).format(points);
      const schedule = language === 'en'
        ? count + (count === 1 ? ' time' : ' times') + ' at ' + list + ' of planned route mileage'
        : language === 'zh'
          ? '共' + count + '次，在计划路线里程的' + list + '处'
          : count.toLocaleString('fa-IR') + ' مرتبه در ' + list + ' پیمایش برنامه‌ریزی‌شده مسیر منتخب';
      schedules.set(key,schedule);
    }
    const schedule = schedules.get(key);
    if (mode === 'unspecified') return schedule;
    if (language === 'en') return schedule + (mode === 'stopped' ? ' while stationary' : ' while moving');
    if (language === 'zh') return schedule + words[mode][2] + '进行';
    return schedule + '، ' + words[mode][0];
  }
  const frequency = (test,phaseCount,language) => frequencyLabel(frequencyMode(test),phaseCount,language);

  // Signed-in bank content stays out of the public dictionaries. Only match a
  // whole field, never a phrase embedded in an evaluator's comments.
  const localizedFields = new Map();
  const translation = (source, language) => localizedFields.get(source)?.[language];
  function applyRows(rows) {
    localizedFields.clear();
    for (const {definition, translations} of rows) {
      if (!translations) continue;
      for (const field of ['name','profile','measure','freq']) {
        const source = definition?.[field], pair = translations[field];
        if (!source || !pair || typeof pair.en !== 'string' || typeof pair.zh !== 'string') continue;
        localizedFields.set((window.BAMCO_PLAIN_HEH?.(source) ?? source).trim(), pair);
      }
    }
    revisions = new Map(rows.map(row => [row.id, row]));
    const bank = originals.map(test => ({...structuredClone(test), ...revisions.get(test.id)?.definition}));
    const existing = new Set(bank.map(test => test.id));
    for (const row of rows) if (!existing.has(row.id)) bank.push({...row.definition, id: row.id});
    database.tests.splice(0, database.tests.length, ...bank.map(test => window.BAMCO_ASSESSMENT_RULES?.apply(test) || test));
  }

  function load() {
    if (!pendingLoad) {
      const before = revisions;
      pendingLoad = window.BAMCO_PORTAL.rpc('bamco_question_bank', {operation: 'list'}).then(({data, error}) => {
        if (error || !Array.isArray(data)) throw error || new Error('Invalid question bank response');
        const rows = new Map(data.map(row=>[row.id,row]));
        // A new question can be approved while this request is in flight.
        if (revisions !== before) for (const [id,row] of revisions) {
          if (before.get(id)!==row && row.revision>(rows.get(id)?.revision||0)) rows.set(id,row);
        }
        applyRows([...rows.values()]);
      }).finally(() => { pendingLoad = null; });
    }
    return pendingLoad;
  }

  function mergeRow(row) {
    if (!row?.id || !row.definition || !Number.isInteger(row.revision)) throw new Error('Invalid bank row');
    if ((revisions.get(row.id)?.revision||0) >= row.revision) return;
    const rows = new Map(revisions);
    const previous = revisions.get(row.id);
    // Save returns the edited definition without the list-only translations.
    // Carry forward only fields whose Persian source is still identical.
    if (!row.translations && previous?.translations) {
      const pairs = Object.entries(previous.translations).filter(([field]) =>
        previous.definition[field] === row.definition[field]);
      row = {...row, translations: Object.fromEntries(pairs)};
    }
    rows.set(row.id, row);
    applyRows([...rows.values()]);
  }

  function refreshAssigned(snapshot) {
    const items = snapshot.missions?.['alignment:general']?.assignments || [];
    if (items.some(a=>a.id?.startsWith('QB-') && !revisions.has(a.id.split('~')[0]))) return load();
  }

  async function save(test, revision) {
    test = window.BAMCO_ASSESSMENT_RULES?.apply(test) || test;
    const {id, sourceId, ...definition} = test;
    const {data, error} = await window.BAMCO_PORTAL.rpc('bamco_question_bank', {
      operation: 'save', args: {id, revision, definition}
    });
    if (error || !data) throw error || new Error('Empty save response');
    if (data.conflict) { await load(); throw Object.assign(new Error('Conflict'), {conflict: true}); }
    if (data.id !== id || !data.definition || !Number.isInteger(data.revision)) throw new Error('Invalid save response');
    if ((data.definition.approved === true) !== (definition.approved === true)) throw new Error('Review status was not saved');
    if (data.definition.meaningVersion !== definition.meaningVersion) throw new Error('Question version was not saved');
    mergeRow(data);
  }

  function complete(test) {
    return {...test, approved: test.approved === true,
      active: test.active !== false, loadConditions: [...loads(test)],
      profile: test.profile || '', measure: test.measure || '', route: test.route || '', freq: test.freq || '',
      days: test.days || [], routeIds: test.routeIds || [], stationary: Boolean(test.stationary)};
  }

  // The bank and the assessment review share the same question layout and labels.
  // Only the bank view wires editing and review actions.
  const missing = '__unspecified__';
  function cardRenderer(language, phaseCount) {
    const languageIndex = ['fa','en','zh'].indexOf(language);
    const text = key => (words[key] || routeNames[key] || [key])[languageIndex] || key;
    const number = value => Number(value).toLocaleString(language === 'fa' ? 'fa-IR' : language);
    const element = (tag, value, className) => {
      const node = document.createElement(tag);
      if (value) node.textContent = value;
      if (className) node.className = className;
      return node;
    };
    const icon = (name, body) => {
      const paths = {
        vehicles: ['M3 10l2-5h14l2 5M3 10h18l1 2v6H2v-6l1-2Z','M5 14h2m10 0h2M4 18v2m16-2v2'],
        conditions: ['M6 3H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10M9 3h6m3 0h1a2 2 0 0 1 2 2v5M6 1v4m12-4v4M2 9h19','M22 17a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM17 14.5V17l2 1'],
        procedure: ['M8 6h13M8 12h13M8 18h13', 'm2 6 1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2'],
        measure: ['M12 3a9 9 0 1 0 9 9', 'M12 7a5 5 0 1 0 5 5', 'm12 12 9-9m-5 0h5v5'],
        edit: ['m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z'],
        disable: ['M8 5v14M16 5v14'],
        enable: ['m8 5 11 7-11 7V5Z'],
        approved: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0','m8 12 3 3 5-6'],
        pending: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0','M12 7v5l3 2'],
        export: ['M4 3h16v18H4zM4 9h16M4 15h16M10 9v12M15 9v12']
      };
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      for (const [key, value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false',class:'qb-icon'})) svg.setAttribute(key, value);
      const strokes = body ? [bodyProfiles[body], 'M3 16H6M14 16H37 M14 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M45 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0'] : paths[name];
      if (body) svg.setAttribute('viewBox','0 0 51 22');
      for (const d of strokes) { const path = document.createElementNS(svg.namespaceURI, 'path'); path.setAttribute('d', d); svg.append(path); }
      return svg;
    };
    const local = value => window.BAMCO_I18N?.text(value) || value;
    function caption(key, value, compact = false) {
      if (value === missing) return text(key === 'freq' ? 'notApplicable' : 'unspecified');
      if (englishVehicle(key, language)) return captions[value]?.[1] || value;
      if (key === 'roads') return text(value);
      if (key === 'days') return language === 'zh' ? '第' + number(value) + '天' : text('day') + ' ' + number(value);
      if (key === 'freq') return compact ? text(value) : frequencyLabel(value,phaseCount,language);
      return captions[value]?.[languageIndex] || local(value);
    }
    const fieldValues = (test,key) => {
      if (key === 'category') return [test.cat];
      if (key === 'state') return [test.active ? 'active' : 'inactive'];
      if (key === 'review') return [test.approved ? 'approved' : 'pending'];
      if (key === 'placement') return test.alignmentOnly ? ['drive'] : ['comprehensive',...test.scope];
      if (key === 'loads') return test.loadConditions;
      if (key === 'roads') return roads(test);
      if (key === 'days') return test.days.map(String);
      if (key === 'freq') {
        const mode = frequencyMode(test);
        return mode ? [mode] : [];
      }
      if (vehicleFields.includes(key)) return test.vehicle[vehicleKey(key)];
      return test[key] == null || test[key] === '' ? [] : [String(test[key])];
    };
    function condition(test,key,draft=false) {
      const fact = element('div','','qb-condition qb-condition-'+key);
      const values = fieldValues(test,key);
      const value = element('dd');
      if (englishVehicle(key, language) && values.length) { value.dataset.noTranslate='';value.classList.add('qb-english-values'); }
      if (!values.length) value.classList.add('qb-missing');
      if (key === 'days' && values.length) value.classList.add('qb-day-list');
      for (const item of values.length ? values : [missing]) {
        const label = draft && key === 'days' && item === missing ? text('unselected') : caption(key,item);
        const chip = element('bdi',key==='days' && item!==missing ? number(item) : label);
        if (key === 'body' && Object.hasOwn(bodyProfiles,item)) chip.prepend(icon('body',item));
        if (key === 'days' && item!==missing) chip.setAttribute('aria-label',label);
        value.append(chip);
      }
      fact.append(element('dt',text(key==='days'?'driveDay':key)),value);
      return fact;
    }

    function questionCard(test,{editable=false,draft=false}={}) {
      const card = element('article', '', 'qb-question'); if (!draft) card.dataset.question = test.id;
      const theme = criterionTheme(test.cat);
      card.style.setProperty('--qb-accent','#'+theme.ink);
      card.style.setProperty('--qb-tint','#'+theme.tint);
      const intro = element('div', '', 'qb-card-intro');
      const heading = element('div', '', 'qb-question-heading');
      const category = element('div', '', 'qb-taxonomy');
      category.append(element('span',test.cat),element('span',test.sub));
      const enabled = draft
        ? element('span',text('proposed'),'qb-badge qb-proposed')
        : element('span',text(test.active ? 'active' : 'inactive'),'qb-badge'+(test.active ? '' : ' inactive'));
      const review = element(editable?'button':'span',text(test.approved?'approved':'pending'),'qb-review');
      review.dataset.review = test.approved?'approved':'pending';
      review.prepend(icon(review.dataset.review));
      heading.append(category,enabled,review);
      intro.append(heading,element('h2',test.name));
      const placements = element('div','','qb-placement');
      if (test.alignmentOnly) placements.append(element('span',text('alignmentOnly'),'qb-chip qb-chip-alignment'));
      for (const key of fieldValues(test,'placement')) placements.append(element('span',text(key),'qb-chip qb-chip-'+key));
      intro.append(placements);
      card.append(intro);
      const details = element('div','','qb-test-details');
      const content = element('div','','qb-detail-content');
      for (const [field,symbol] of [['profile','procedure'],['measure','measure']]) {
        const group = element('section','','qb-'+field);
        const title = element('h3');
        title.append(icon(symbol),element('span',text(field)));
        group.append(title,element('p',test[field]||text('unspecified')));
        content.append(group);
      }
      const facts = element('div','','qb-conditions');
      for (const [section, keys] of [
        ['vehicles',['body','gear','cls','power','vehicleDrive']],
        ['conditions',['loads','roads','freq','days']]
      ]) {
        const group = element('section','','qb-specs');
        const title = element('h3');
        title.append(icon(section), element('span',text(section)));
        const list = element('dl');
        for (const key of keys) list.append(condition(test,key,draft));
        group.append(title,list);
        facts.append(group);
      }
      details.append(content,facts); card.append(details);
      return {card, review, intro};
    }
    return {element, text, number, icon, local, caption, fieldValues, condition, questionCard};
  }

  function preview(test, {language='fa',phaseCount}={}) {
    const {element, condition, questionCard} = cardRenderer(language,phaseCount);
    const draft = complete({...test, approved:false, alignmentOnly:true, scope:['drive']});
    const wrapper = element('div','','qb-bank qb-preview');
    wrapper.dir = language === 'fa' ? 'rtl' : 'ltr';
    const {card} = questionCard(draft,{draft:true});
    wrapper.append(card);
    // Refresh only the calendar chips to preserve the rest of the proposal and its scroll position.
    wrapper.updateDays = days => {
      const selected = [...new Set(days)].sort((a,b)=>a-b);
      card.querySelector('.qb-condition-days').replaceWith(condition({...draft,days:selected},'days',true));
    };
    return wrapper;
  }

  function mount(host, {language = 'fa', home, driveDays = database.driveDays, phaseCount = 4}) {
    const {element, text, number, icon, local, caption, fieldValues, questionCard} = cardRenderer(language,phaseCount);
    const filterKeys = ['category','sub','state','review','placement','days','roads','loads','freq',...vehicleFields];
    const filters = Object.fromEntries(['query',...filterKeys].map(key => [key, '']));
    const searchIndex = new WeakMap();
    let filteredTests = [], exporting = false;
    let page = 0;
    host.classList.add('question-bank','qb-bank');
    const button = (label, action, primary = false) => {
      const node = element('button', text(label), 'assessment-action' + (primary ? ' qb-primary' : ''));
      node.type = 'button'; node.onclick = action; node.dataset.qbAction = label;
      return node;
    };
    const header = element('div', '', 'qb-header');
    const heading = element('h1', text('title'), 'gate-title welcome-title');
    const divider = element('div', '', 'welcome-divider'); divider.setAttribute('aria-hidden', 'true');
    divider.append(element('i'), element('i'), element('i'));
    const navigation = element('div', '', 'assessment-page-toolbar');
    const back = button('back', home); back.classList.add('assessment-back-action'); navigation.append(back);
    const excel = button('export', async () => {
      if (exporting || !filteredTests.length) return;
      exporting = true; excel.disabled = true; status.textContent = text('exporting');
      try {
        await window.BAMCO_QUESTION_EXPORT.download(filteredTests.map(complete), {language,driveDays,phaseCount});
        status.textContent = '';
      } catch {
        status.textContent = text('exportError');
      } finally {
        exporting = false; excel.disabled = !filteredTests.length;
      }
    });
    excel.title = text('exportHint'); excel.disabled = true;
    excel.prepend(icon('export')); navigation.append(excel);
    if (canEdit()) navigation.append(button('create', () => edit(), true));
    header.append(heading, divider, navigation);
    const status = element('p', '', 'qb-status'); status.setAttribute('role', 'status');
    const toolbar = element('div', '', 'qb-filters');
    const results = element('div', '', 'qb-results');
    host.replaceChildren(header, toolbar, status, results);

    function select(key, label, values) {
      const wrapper = element('label', text(label));
      const control = element('select'); control.dataset.filter = key;
      control.append(new Option(text('all'), ''));
      for (const [value, name] of values) control.append(new Option(name, value));
      control.value = filters[key];
      control.onchange = () => {
        filters[key] = control.value; page = 0;
        if (key === 'category') { filters.sub = ''; renderFilters(); }
        renderResults();
      };
      if (englishVehicle(key, language)) {
        const values=element('span','','qb-english-values');values.dataset.noTranslate='';
        values.append(control);wrapper.append(values);
      } else wrapper.append(control);
      toolbar.append(wrapper);
    }
    const normalize = value => String(value).toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک')
      .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/٪/g,'%').replace(/٫/g,'.')
      .replace(/[\s\u200c]+/g,' ').trim();
    const catalog = new WeakMap();
    function currentTests() {
      return database.tests.map(test=>{
        if (!catalog.has(test)) catalog.set(test,complete(test));
        return catalog.get(test);
      });
    }
    function renderFilters() {
      toolbar.replaceChildren();
      const searchLabel = element('label', text('search'));
      const search = element('input'); search.type = 'search'; search.value = filters.query;
      search.dataset.filter = 'query';
      search.oninput = () => { filters.query = search.value; page = 0; renderResults(); };
      searchLabel.append(search); toolbar.append(searchLabel);
      const tests = currentTests();
      const fixed = {
        state:['active','inactive'], review:['pending','approved'],
        placement:['comprehensive','drive','durability','supplementary']
      };
      for (const key of filterKeys) {
        if (fixed[key]) {
          select(key,key,fixed[key].map(value=>[value,text(value)]));
          continue;
        }
        const values = new Set();
        if (key === 'days') driveDays.forEach((_,i)=>values.add(String(i+1)));
        let blank = false;
        for (const test of tests) {
          if (key === 'sub' && filters.category && test.cat !== filters.category) continue;
          const items = fieldValues(test,key);
          if (!items.length) blank = true;
          for (const value of items) values.add(value);
        }
        const list = [...values];
        if (key === 'days') list.sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
        if (blank) list.push(missing);
        if (filters[key] && !list.includes(filters[key])) filters[key] = '';
        select(key, key === 'days' ? 'driveDay' : key, list.map(value=>[value,caption(key,value,true)]));
      }
      window.BAMCO_DROPDOWNS?.(toolbar);
    }
    function searchable(test) {
      if (!searchIndex.has(test)) {
        const values = [test.id,test.sourceId,test.name,test.profile,test.measure,test.route];
        for (const key of filterKeys) {
          if (key === 'freq') {
            values.push(text(frequencyMode(test) || 'notApplicable'),frequency(test,phaseCount,language));
            continue;
          }
          for (const value of fieldValues(test,key)) values.push(value,
            ['state','review','placement'].includes(key) ? text(value) : caption(key,value));
        }
        for (const value of [test.name,test.profile,test.measure]) values.push(local(value));
        searchIndex.set(test,normalize(values.join(' ')));
      }
      return searchIndex.get(test);
    }
    function renderResults() {
      const query = normalize(filters.query);
      const activeFilters = filterKeys.filter(key=>filters[key]);
      filteredTests = currentTests().filter(test =>
        activeFilters.every(key=>{
          const values = fieldValues(test,key);
          return filters[key] === missing ? values.length === 0 : values.includes(filters[key]);
        }) && (!query || searchable(test).includes(query)));
      excel.disabled = exporting || !filteredTests.length;
      const pages = Math.max(1, Math.ceil(filteredTests.length / 12));
      page = Math.min(page, pages - 1);
      const counts = element('div','','qb-result-tools');
      const count = element('p',number(filteredTests.length)+' '+text('count'),'qb-count');
      count.setAttribute('aria-live','polite');
      const approved = filteredTests.filter(test=>test.approved).length;
      const reset = button('clearFilters', () => {
        Object.keys(filters).forEach(key => { filters[key] = ''; });
        page = 0; renderFilters(); renderResults();
      });
      reset.disabled = !query && !activeFilters.length;
      counts.append(count,element('span',number(approved)+' '+text('approved'),'qb-total-approved'),
        element('span',number(filteredTests.length-approved)+' '+text('pending'),'qb-total-pending'),reset);
      results.replaceChildren(counts);
      const cards = element('div', '', 'qb-card-grid'); results.append(cards);
      if (!filteredTests.length) results.append(element('p', text('empty')));
      for (const test of filteredTests.slice(page * 12, (page + 1) * 12)) {
        const revision = revisions.get(test.id)?.revision || 0;
        const editable = canEdit();
        const {card, review, intro} = questionCard(test,{editable});
        const actions = element('div','','qb-actions');
        const errorMessage = element('p','','qb-inline-error');
        errorMessage.setAttribute('role','alert');

        // Use the revision the reviewer actually saw, not a later in-memory copy.
        const update = async (control,patch) => {
          if (!canEdit() || control.disabled) return;
          const controls = [...card.querySelectorAll('button')];
          controls.forEach(item=>{item.disabled=true});
          errorMessage.textContent=''; status.textContent='';
          try {
            await save({...test,...patch},revision);
            status.textContent = text('saved');
            renderResults();
            const updated = [...results.querySelectorAll('[data-question]')].find(item=>item.dataset.question===test.id);
            (updated?.querySelector('[data-qb-action="'+control.dataset.qbAction+'"]') || updated?.querySelector('.qb-review'))?.focus({preventScroll:true});
          } catch (error) {
            if (error.conflict) {
              renderFilters(); renderResults();
              status.textContent = text('outdated');
              status.scrollIntoView({block:'nearest'});
            } else {
              errorMessage.textContent = text('error');
              controls.forEach(item=>{item.disabled=false});
            }
          }
        };
        if (editable) {
          review.type = 'button'; review.dataset.qbAction = 'review';
          review.title = text(test.approved?'revoke':'approve');
          review.setAttribute('aria-label',review.title+' · '+local(test.name));
          review.setAttribute('aria-pressed',String(test.approved));
          review.onclick = () => update(review,{approved:!test.approved});
          const editButton = button('edit',()=>edit(test,revision)); editButton.prepend(icon('edit'));
          const toggle = button(test.active?'disable':'enable',()=>update(toggle,{active:!test.active}));
          toggle.prepend(icon(test.active?'disable':'enable')); actions.append(editButton,toggle);
        }
        if (editable) intro.append(actions);
        intro.after(errorMessage);
        cards.append(card);
      }

      const pager = element('div', '', 'qb-pagination');
      const previous = button('previous', () => { page--; renderResults(); host.scrollIntoView({block: 'start'}); });
      const next = button('next', () => { page++; renderResults(); host.scrollIntoView({block: 'start'}); });
      previous.disabled = page === 0; next.disabled = page === pages - 1;
      pager.append(previous, element('span', text('page') + ' ' + number(page + 1) + ' / ' + number(pages)), next);
      results.append(pager);
    }

    function edit(existing, revision = 0) {
      openEditor(host,existing,{language,driveDays,phaseCount,
        saveBank: next => save(next, revision),
        onSaved() { status.textContent = text('saved'); renderFilters(); renderResults(); },
        onConflict: renderResults
      });
    }

    async function refresh() {
      status.textContent = text('loading');
      try {
        await load(); if (!host.isConnected) return;
        status.textContent = ''; renderFilters(); renderResults();
      } catch {
        if (host.isConnected) { status.textContent = text('loadError'); status.append(' ', button('retry', refresh)); }
      }
    }
    refresh();
  }

  function cleanProposalText(value) {
    const normalized = value.trim().normalize('NFC').replace(/\u064a/g,'ی').replace(/\u0643/g,'ک');
    return window.BAMCO_PLAIN_HEH?.(normalized) ?? normalized.replace(/ه[\u0654\u0655]+|[\u0629\u06be\u06c0]/g,'ه');
  }

  // Match the bank's duplicate-title check without changing the displayed text.
  function titleKey(value) {
    return cleanProposalText(value).toLowerCase().replace(/[\u0660-\u0669۰-۹]/g,c=>String(c.charCodeAt(0)&15))
      .replace(/[\s\p{P}\p{S}\u0640\u064b-\u065f\u200b-\u200f\ufeff]+/gu,'');
  }

  function editProposal(host, draft, {language='fa',phaseCount,vehicle,onApply}) {
    if (!window.BAMCO_PORTAL?.user?.admin || !host.isConnected || !vehicle || typeof onApply !== 'function') return;
    return openEditor(host,draft,{language,phaseCount,caseVehicle:vehicle,onApply});
  }

  function openEditor(host, existing, {language,driveDays,phaseCount,saveBank,onSaved,onConflict,caseVehicle,onApply}) {
    const {element,text,caption,number,icon} = cardRenderer(language,phaseCount);
    const proposal = !!onApply;
    const permitted = () => proposal ? window.BAMCO_PORTAL?.user?.admin : canEdit();
    const classification = proposal ? [...database.tests, existing] : database.tests;
    const vehicleValues = Object.fromEntries(['cls','body','power','gear','drive'].map(key =>
      [key, [...new Set([...originals.flatMap(test => test.vehicle[key]),...(existing?.vehicle?.[key]||[])])]]));
    const test = existing ? complete(existing) : {
      id: 'QB-' + crypto.randomUUID(), active: true, name: '', cat: originals[0].cat, sub: '',
      profile: '', measure: '', scope: [], days: [], routeIds: [], loadConditions: [],
      stationary: false, route: '', freq: '', vehicle: vehicleValues
    };
    const dialog = element('dialog', '', 'qb-dialog portal-dialog');
    if (proposal) {
      dialog.classList.add('qb-proposal-editor');
      dialog.dir = language === 'fa' ? 'rtl' : 'ltr';
    }
    const form = element('form', '', 'portal-dialog-body portal-editor'); const fields = element('fieldset', '', 'portal-section');
    const controls = {};
    const editorTitle = element('h2', text(proposal ? 'editProposal' : existing ? 'edit' : 'create')); editorTitle.id = 'qb-editor-title';
    dialog.setAttribute('aria-labelledby', editorTitle.id);
    const head = element('div', '', 'portal-dialog-head'), heading = element('div', '', 'portal-heading');
    heading.innerHTML = '<svg class="portal-head-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="14" height="16" rx="2"/><rect x="8" y="3" width="8" height="4" rx="1"/><path d="M9 12h6m-6 4h6"/></svg>';
    heading.append(editorTitle);
    const close = element('button', '×', 'portal-dialog-close'); close.type = 'button'; close.setAttribute('aria-label', text('close')); close.onclick = () => dialog.close();
    head.append(heading, close); dialog.append(head); form.append(fields);
    const editorButton = (key, action) => {
      const node = element('button', text(key), 'portal-secondary');
      node.type = 'button'; node.onclick = action; node.dataset.qbAction = key;
      return node;
    };
    function input(key, label, multiline = false) {
      const wrapper = element('label', text(label), ['cat','sub'].includes(key) ? 'qb-field' : 'qb-field qb-wide');
      const control = element(['cat','sub'].includes(key) ? 'select' : multiline ? 'textarea' : 'input');
      if(key === 'cat') for(const value of new Set((proposal ? classification : originals).map(item => item.cat))) control.append(new Option(value, value));
      control.name = key; control.value = test[key] || ''; control.maxLength = multiline ? 5000 : 500;
      control.required = proposal || ['name','cat','sub'].includes(key);
      wrapper.append(control); fields.append(wrapper); controls[key] = control;
      return control;
    }
    if (!proposal && test.approved) fields.append(element('p',text('reviewReset'),'qb-help qb-review-reset'));
    input('cat', 'category');
    const sub = input('sub', 'sub');
    const customSubLabel = element('label', text('subName'), 'qb-field qb-wide');
    const customSub = element('input'); customSub.name = 'subCustom'; customSub.maxLength = 500;
    customSubLabel.append(customSub); if (!proposal) fields.append(customSubLabel);
    const updateCustomSub = () => {
      customSubLabel.hidden = sub.value !== '__new__'; customSub.required = !customSubLabel.hidden;
    };
    const updateSubs = (value = '') => {
      sub.replaceChildren(new Option('—', ''));
      const values = new Set(classification.filter(item => item.cat === controls.cat.value).map(item => item.sub));
      if (value) values.add(value);
      for (const name of values) sub.append(new Option(name, name));
      if (!proposal) sub.append(new Option(text('newSub'), '__new__'));
      sub.value = value;
      updateCustomSub(); sub._refreshDropdown?.();
    };
    updateSubs(test.sub); controls.cat.addEventListener('change', () => updateSubs());
    sub.addEventListener('change', updateCustomSub);
    input('name', 'name'); input('profile', 'profile', true); input('measure', 'measure', true);
    function choices(label, key, options, selected, parent = fields) {
      const group = element('fieldset', '', 'qb-choice-group'); group.append(element('legend', text(label)));
      for (const [value, name] of options) {
        const wrapper = element('label'); const control = element('input');
        control.type = 'checkbox'; control.name = key; control.value = value; control.checked = selected.includes(value);
        const captionNode=element('span',name);
        if (englishVehicle(label, language)) {captionNode.dataset.noTranslate='';captionNode.classList.add('qb-english-values');captionNode.dir='ltr';}
        wrapper.append(control,captionNode); group.append(wrapper);
      }
      parent.append(group); return group;
    }
    // Distribution, activity and assignments are fixed by the approval transaction for drafts.
    if (!proposal) {
      if (existing) {
        const effect = choices('scoreEffect', 'changeMeaning', [['yes',text('changeMeaning')]], []);
        const explanation = element('p', text('changeHint'), 'qb-help');
        explanation.id = 'qb-meaning-hint';
        effect.querySelector('input').setAttribute('aria-describedby', explanation.id);
        effect.append(explanation);
      }
      choices('state', 'active', [['yes', text('active')]], test.active ? ['yes'] : []);
      if (test.alignmentOnly !== undefined) {
        const visibility = choices('distribution','alignmentOnly',[['yes',text('alignmentOnly')]],test.alignmentOnly?['yes']:[]);
        visibility.append(element('p',text('releaseHint'),'qb-help'));
      } else fields.append(element('p', text('comprehensiveHint'), 'qb-help'));
      const placements = choices('placement', 'scope', ['drive','durability','supplementary'].map(key => [key,text(key)]), test.scope);
      // Only days in the current saved driving plan are available for assignment.
      const dayOptions=driveDays.map((row,index)=>{
        const day={...row,day:index+1};
        const type=day.type&&(language==='fa'?day.type:text(day.routeId||'day'));
        return [String(day.day),text('day')+' '+number(day.day)+(type?' · '+type:'')];
      });
      const days = choices('days', 'days', dayOptions, test.days.map(String));
      days.classList.add('qb-days');
      const dayGrid = element('div', '', 'qb-days-grid');
      const dayLabels = [...days.querySelectorAll('label')];
      for (let index = 0; index < dayLabels.length; index += 3) {
        const column = element('div', '', 'qb-day-column');
        column.append(...dayLabels.slice(index, index + 3)); dayGrid.append(column);
      }
      days.append(dayGrid);
      const dayActions = element('div', '', 'qb-actions');
      dayActions.append(editorButton('everyDay', () => days.querySelectorAll('input').forEach(control => { control.checked = true; })),
        editorButton('clearDays', () => days.querySelectorAll('input').forEach(control => { control.checked = false; })));
      days.append(dayActions);
      const updateDays = () => { days.hidden = !placements.querySelector('[value="drive"]').checked; };
      placements.onchange = updateDays; updateDays();
      if (window.BAMCO_ASSESSMENT_RULES) {
        const updatePlacement = () => {
          const scoped=!!fields.querySelector('input[name="alignmentOnly"]:checked');
          const scopes=scoped?[]:window.BAMCO_ASSESSMENT_RULES.scopeFor({cat:controls.cat.value,scope:[]});
          const drive=placements.querySelector('[value="drive"]');
          drive.disabled=scoped;
          if(scoped){drive.checked=true;updateDays()}
          for(const key of ['durability','supplementary']) {const control=placements.querySelector('[value="'+key+'"]');control.checked=scopes.includes(key);control.disabled=true;}
        };
        controls.cat.addEventListener('change',updatePlacement);
        fields.querySelector('input[name="alignmentOnly"]')?.addEventListener('change',updatePlacement);
        updatePlacement();
      }
    }
    const roadGroup = choices('roads', 'roads', Object.keys(routeNames).map(key => [key,text(key)]), roads(test));
    const schedule = element('output');
    if (proposal || test.alignmentOnly) {
      const box = element('div','','qb-frequency-preview');
      const title = element('strong',text('freq'));
      title.prepend(icon('conditions'));
      schedule.setAttribute('aria-label',text('freq'));
      box.append(title,schedule); fields.append(box);
    }
    const loadOptions = proposal
      ? ['وزن خالص خودرو','فقط راننده','سرنشینان کامل','بار کامل','بار کامل صندوق','بدون بار صندوق','نیمه بار','بار یدک']
      : [...new Set([...originals.flatMap(loads), ...database.tests.flatMap(loads)])];
    choices('loads', 'loadConditions', loadOptions.map(value => [value,caption('loads',value)]), loads(test));
    const vehicles = element('details', '', 'qb-vehicle-details'); vehicles.open = true;
    vehicles.append(element('summary', text('vehicles')));
    let updateDriveSelection;
    for (const [key, values] of Object.entries(vehicleValues)) {
      const label = key === 'drive' ? 'vehicleDrive' : key;
      const group = choices(label, 'vehicle-' + key, values.map(value => [value,caption(key,value)]), test.vehicle[key], vehicles);
      if (!proposal) continue;
      const all = element('input'), wrapper = element('label','','qb-select-all');
      all.type = 'checkbox'; all.dataset.selectVehicle = key;
      all.setAttribute('aria-label',text('selectAll')+' · '+text(label));
      const controls = [...group.querySelectorAll('input')];
      const sync = () => {
        const enabled = controls.filter(input=>!input.disabled);
        const checked = enabled.filter(input=>input.checked).length;
        all.disabled = !enabled.length;
        all.checked = checked > 0 && checked === enabled.length;
        all.indeterminate = checked > 0 && checked < enabled.length;
      };
      all.onchange = () => { for (const input of controls) if (!input.disabled) input.checked = all.checked; };
      group.addEventListener('change',sync);
      wrapper.append(all,element('span',text('selectAll')));
      group.querySelector('legend').after(wrapper);
      if (key === 'drive') updateDriveSelection = sync;
      sync();
    }
    const selected = key => [...form.querySelectorAll('input[name="' + key + '"]:checked')].map(control => control.value);
    const routeSelection = () => {
      const values = selected('roads');
      return {routeIds:values.filter(key => key !== 'stationary'), stationary:values.includes('stationary'),
        route:values.map(key => routeNames[key][0]).join(' / ')};
    };
    const driveHint = element('p', '', 'qb-help');
    driveHint.setAttribute('role','status');
    roadGroup.append(driveHint);
    // The suggestion generator limits all off-road proposals to AWD / 4WD.
    // Restore suspended choices if the editor changes the route again.
    const needsOffroadDrive = routing => proposal || test.alignmentOnly ? routing.routeIds.includes('offroad') : offroadOnly(routing);
    const suspended = new Map();
    const updateDrives = () => {
      const routing = routeSelection();
      const restricted = needsOffroadDrive(routing);
      if (schedule.parentNode) schedule.textContent = frequency({...routing,alignmentOnly:true},phaseCount,language) || text('proposalRoad');
      driveHint.hidden = !restricted;
      driveHint.textContent = restricted ? text('offroadDrive') : '';
      for (const input of vehicles.querySelectorAll('input[name="vehicle-drive"]')) {
        if (offroadDrive(input.value)) continue;
        if (restricted && !suspended.has(input)) {
          suspended.set(input,input.checked);
          input.checked = false;
        } else if (!restricted && suspended.has(input)) {
          input.checked = suspended.get(input);
          suspended.delete(input);
        }
        input.disabled = restricted;
      }
      updateDriveSelection?.();
    };
    roadGroup.addEventListener('change',updateDrives);
    updateDrives();
    fields.append(vehicles);
    const errorMessage = element('p', '', 'qb-error'); errorMessage.setAttribute('role', 'alert');
    const actions = element('div', '', 'qb-actions portal-actions');
    const submit = element('button', text(proposal ? 'apply' : 'save'), 'portal-primary'); submit.type = 'submit';
    actions.append(submit, editorButton('cancel', () => dialog.close()));
    if (proposal) {
      actions.prepend(errorMessage);
      form.addEventListener('input', () => { errorMessage.textContent = ''; });
    } else form.append(errorMessage);
    form.append(actions); dialog.append(form); host.append(dialog);
    dialog.onclose = () => dialog.remove();
    window.BAMCO_DROPDOWNS?.(dialog); dialog.showModal();
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled || !permitted() || !dialog.isConnected) return;
      const scopes = selected('scope'), chosenDays = selected('days').map(Number), routing = routeSelection();
      const vehicle = Object.fromEntries(Object.keys(vehicleValues).map(key => [key, selected('vehicle-' + key)]));
      if (scopes.includes('drive') && !chosenDays.length) { errorMessage.textContent = text('selectDays'); return; }
      if (test.alignmentOnly && !routing.routeIds.length && !routing.stationary) { errorMessage.textContent = text('proposalRoad'); return; }
      if (needsOffroadDrive(routing) && (!vehicle.drive.length || !vehicle.drive.every(offroadDrive))) {
        errorMessage.textContent = text('offroadDrive');
        vehicles.open = true;
        vehicles.querySelector('input[name="vehicle-drive"]:enabled')?.focus();
        return;
      }
      const emptyVehicleField = Object.keys(vehicle).find(key=>!vehicle[key].length);
      if (emptyVehicleField) {
        errorMessage.textContent = text('selectVehicle');
        vehicles.open = true;
        vehicles.querySelector('input[name="vehicle-'+emptyVehicleField+'"]:enabled')?.focus();
        return;
      }
      const values = Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.value.trim()]));
      const loadConditions = selected('loadConditions');
      if (proposal) {
        const invalid = (key,control) => {
          errorMessage.textContent = text(key);
          control?.focus();
        };
        for (const key of ['name','profile','measure']) values[key] = cleanProposalText(values[key]);
        for (const [key,value] of Object.entries(values)) {
          if (!titleKey(value)) return invalid('proposalFields',controls[key]);
        }
        const title = titleKey(values.name);
        if (database.tests.some(item=>titleKey(item.name)===title)) return invalid('duplicate',controls.name);
        if (!routing.routeIds.length && !routing.stationary) return invalid('proposalRoad',roadGroup.querySelector('input'));
        if (!loadConditions.length) return invalid('proposalLoad',form.querySelector('[name="loadConditions"]'));
        for (const [key,allowed] of Object.entries(vehicle)) {
          if (allowed.includes(caseVehicle[key])) continue;
          vehicles.open = true;
          return invalid('proposalVehicle', [...vehicles.querySelectorAll('[name="vehicle-'+key+'"]')].find(input=>input.value===caseVehicle[key]));
        }
        // No bank write or extra bank metadata until the separate explicit approval.
        submit.disabled = true;
        dialog.close();
        onApply({...values,vehicle,routeIds:routing.routeIds,stationary:routing.stationary,loadConditions});
        return;
      }
      const next = {...test, ...values,
        sub: sub.value === '__new__' ? customSub.value.trim() : sub.value,
        active: selected('active').length > 0, approved: false, scope: scopes, days: chosenDays, vehicle,
        ...routing, loadConditions};
      if (test.alignmentOnly !== undefined) next.alignmentOnly = selected('alignmentOnly').length > 0;
      if (test.alignmentOnly) next.freq = words[frequencyMode({...routing,alignmentOnly:true})][0];
      if (existing && selected('changeMeaning').length) {
        next.meaningVersion = crypto.randomUUID();
        next.meaningHistory = [...(test.meaningHistory || []), {token:test.meaningVersion || '', name:test.name}];
      }
      fields.disabled = true; submit.disabled = true; errorMessage.textContent = '';
      try {
        await saveBank(next);
        dialog.close(); onSaved();
      } catch (error) {
        fields.disabled = false; submit.disabled = false;
        errorMessage.textContent = text(error.conflict ? 'conflict' : 'error');
        if(error.conflict) onConflict();
      }
    };
    return dialog;
  }

  window.BAMCO_QUESTION_BANK = {load, mergeRow, refreshAssigned, mount, preview, editProposal, loads, roads, matches, routeNames, label, criterionTheme, frequency, translation, words, captions};
})();
