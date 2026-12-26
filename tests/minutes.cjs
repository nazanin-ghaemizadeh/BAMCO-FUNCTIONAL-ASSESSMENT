const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const JSZip = require('node:module').createRequire(require.resolve('exceljs'))('jszip');

const caseA = '11111111-1111-4111-a111-111111111111';
const caseB = '22222222-2222-4222-a222-222222222222';
const pdf = '%PDF-1.6\nTest minutes\n%%EOF';
const file = name => new File([pdf], name, { type: 'application/pdf' });
const tick = () => new Promise(resolve => setTimeout(resolve, 5));
async function until(check) {
  for (let i = 0; i < 250; i++) {
    if (check()) return;
    await tick();
  }
  assert.fail('Timed out waiting for ' + check);
}

// Keep storage separate from the case snapshot, across page reloads.
const storage = new Map();
const draft = { dailyFormDraft: { driver: 'آزمایشی', date: '۱۴۰۵/۰۸/۲۷' } };
const days = [
  { day: 1, report: 'complete', date: '۱۴۰۵/۰۸/۰۱', route: 'تهران' },
  { day: 2, report: 'complete', date: '2026-12-20', route: 'تهران' },
  { day: 27, report: 'draft', date: draft.dailyFormDraft.date, route: 'کرمان' }
];
function page() {
  const errors = [], downloads = [], calls = [];
  const w = new JSDOM(`<html lang="fa" dir="rtl"><body data-view="modules">
    <div id="caseView"><section id="assessmentEditorBar">
      <strong id="assessmentName">پرونده آزمایشی</strong>
      <nav id="assessmentPageActions">
        <button id="assessmentBack"></button><button id="backModulesBtn" data-open="modules"></button><span id="assessmentTabActions"></span>
        <button id="assessmentShare"></button><button id="assessmentStop"></button>
        <span id="dayFormActions" hidden></span><button id="dayFormExcel" hidden></button>
      </nav></section><section id="moduleLanding"></section>
      <div id="caseTools" data-no-translate>
        <button type="button" id="caseProgress" data-open="caseProgress" hidden></button>
        <button type="button" id="caseReview" data-open="caseReview" hidden></button>
        <button type="button" id="expertOpinion" data-open="expertOpinion" hidden></button>
        <button type="button" id="caseMinutes" data-open="caseMinutes" hidden></button>
      </div>
      <h1 id="pageTitle"></h1><section id="caseToolPage" class="hidden"></section>
      <form id="bamco-day-form"><input name="driver" value="ویرایش ذخیره‌نشده"><input name="date" value="۱۴۰۵/۰۸/۲۸"></form>
    </div></body></html>`, {
    url: 'https://example.test/case.html?id=' + caseA,
    runScripts: 'outside-only',
    virtualConsole: new VirtualConsole().on('jsdomError', e => errors.push(e))
  }).window;
  const d = w.document, find = s => d.querySelector(s), all = s => [...d.querySelectorAll(s)];
  const emit = name => d.dispatchEvent(new w.Event('bamco:' + name));
  const visible = s => Boolean(find(s) && !find(s).closest('[hidden],.hidden'));
  const enabled = s => visible(s) && !find(s).disabled;
  const state = { id: caseA, kind: 'drive', status: 'active', allowed: true, day: null, confirm: false };
  const mission = structuredClone(draft);
  Object.assign(w, { File, Blob, TextDecoder, TextEncoder, structuredClone, confirm: () => state.confirm });
  // The minutes page stays inline. Only the destructive action may open a dialog.
  const dialog = w.HTMLDialogElement.prototype;
  dialog.showModal ??= function () {
    assert.equal(this.id,'mnDeleteDialog');
    this.open = true;
    this.querySelector('[autofocus]')?.focus();
  };
  dialog.close ??= function (value) {
    if (!this.open) return;
    if (value !== undefined) this.returnValue = value;
    this.open = false;
    this.dispatchEvent(new w.Event('close'));
  };
  const blobs = new Map();
  w.URL.createObjectURL = blob => {
    const url = 'blob:' + crypto.randomUUID();
    blobs.set(url, blob);
    return url;
  };
  w.URL.revokeObjectURL = url => blobs.delete(url);
  w.HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, blob: blobs.get(this.href) }) };
  w.BAMCO_CASES = {
    current: () => ({ id: state.id, status: state.status, title: 'پرونده آزمایشی', revision: 1 }),
    hasUnsaved: () => true
  };
  w.BAMCO_ASSESSMENT = {
    canCheckProgress: () => state.allowed,
    reviewContext: () => ({ tabs: state.allowed ? [state.kind || 'drive'] : [] }),
    isReadOnly: () => state.status !== 'active',
    dayContext: () => state.day,
    mission: key => key === 'drive:27' ? mission : {},
    progressSections: () => (state.kind ? [state.kind] : ['drive', 'durability', 'comprehensive', 'static'])
      .map(kind => ({ tab: kind === 'static' ? 'supplementary' : kind,
        days: kind === 'drive' ? structuredClone(days) : [], scores: [] }))
  };
  require('./portal-fixture.cjs')(w);
  w.BAMCO_PORTAL.rpc = async (name, { operation, args }) => {
    calls.push({ name, operation, ...args });
    assert.equal(name, 'bamco_minutes');
    assert.equal(args.id, state.id);
    if (operation === 'template') {
      const body = args.template.endsWith('.pdf') ? pdf : 'PK\x03\x04Test form';
      return { data: { content: Buffer.from(body).toString('base64') } };
    }
    assert.equal(operation, 'list');
    if (state.offline) throw Error('offline');
    const files = [...storage].filter(([path]) => path.startsWith(args.id + '/')).map(([path, blob]) => ({
      path, size: blob.size, created_at: '2026-12-01T04:30:00Z', can_delete: state.status === 'active' && path !== state.protectedFile
    }));
    const data = { files, kind: state.kind, status: state.status };
    // Simulate a stale response even if the portal receives an abort signal.
    if (state.hold) await state.hold;
    return { data };
  };
  w.BAMCO_PORTAL.minuteFile = async (path, { method, file }) => {
    calls.push({ method, path });
    assert.equal(path.split('/')[0], state.id);
    if (method === 'GET') {
      if (state.failAt && --state.failAt === 0) throw Error('offline');
      assert(storage.has(path));
      return storage.get(path);
    }
    assert.equal(state.status, 'active');
    if (method === 'DELETE') {
      if (state.failDeleteAt && --state.failDeleteAt === 0) throw Error('offline');
      assert.notEqual(path, state.protectedFile);
      return storage.delete(path);
    }
    assert.equal(method, 'POST');
    assert(!storage.has(path));
    if (state.failUploadAt && --state.failUploadAt === 0) throw Error('offline');
    storage.set(path, file);
    return true;
  };
  for (const script of ['i18n.js', 'case-tools.js', 'minutes-zip.js', 'minutes.js']) w.eval(fs.readFileSync(script, 'utf8'));
  function render(day = null, view = 'modules') {
    state.day = day ? { tab: 'drive', day, key: 'drive:' + day, section: 'form' } : null;
    d.body.dataset.view = day ? 'drive' : view;
    find('#moduleLanding').classList.toggle('hidden', d.body.dataset.view !== 'modules');
    find('#backModulesBtn').hidden = view === 'modules';
    find('#caseToolPage').classList.toggle('hidden', view !== 'caseMinutes');
    find('#dayFormActions').hidden = !day || state.status === 'completed';
    find('#dayFormExcel').hidden = !day;
    emit('render');
  }
  // Simulate app.js router and the cancelable guard for navigation.
  d.addEventListener('click', event => {
    const link = event.target.closest('[data-open]');
    if (!link || link.hidden || !d.dispatchEvent(new w.Event('bamco:before-tool-leave', {cancelable: true}))) return;
    render(null, link.dataset.open);
  });
  async function open() {
    assert(enabled('#caseMinutes'));
    find('#caseMinutes').click();
    await until(() => visible('#caseToolPage > section#minutesDialog'));
    assert.equal(d.body.dataset.view, 'caseMinutes');
    assert(!enabled('#caseMinutes') && enabled('#backModulesBtn'));
    assert(!find('dialog[open],[role=dialog],[data-minutes-close]'));
  }
  function choose(...names) {
    const input = find('[data-minutes-file]');
    assert(input.multiple);
    Object.defineProperty(input, 'files', { value: names.map(file), configurable: true });
    input.dispatchEvent(new w.Event('change', { bubbles: true }));
  }
  function close() {
    assert.deepEqual(errors, []);
    assert.deepEqual(mission, draft);
    assert.equal(find('#bamco-day-form input').value, 'ویرایش ذخیره‌نشده');
    assert.equal(find('#bamco-day-form [name=date]').value, '۱۴۰۵/۰۸/۲۸');
    w.close();
  }
  render();
  return { w, find, all, state, render, open, choose, close, emit, enabled, downloads, calls };
}

async function uploadFromCase() {
  const { w, find, all, enabled, render, emit, open, choose, close, calls, downloads, state } = page();
  const title = () => find('#caseTools #caseMinutes strong').textContent.trim();
  assert.equal(title(), 'صورت‌جلسه‌ها');
  assert(!find('#assessmentPageActions #caseMinutes'));
  for (const [language, pattern] of [['en', /minutes/i], ['zh', /纪要/], ['fa', /صورت/]]) {
    w.BAMCO_I18N.setLanguage(language);
    await until(() => pattern.test(title()));
  }
  render(27);
  assert(!enabled('#caseMinutes'));
  find('#caseMinutes').click();
  assert(!find('#minutesDialog') && !calls.length);
  render();
  await open();
  await until(() => enabled('[data-minutes-day="27"]'));
  assert.deepEqual(all('[data-minutes-day]').map(el=>el.dataset.minutesDay),['1','2','27']);
  assert(!enabled('[data-minutes-pick]'));
  const day = find('[data-minutes-day="27"]');
  assert(day.querySelector('svg') && day.textContent.includes(draft.dailyFormDraft.date));
  assert.equal(day.dataset.filled, 'false');
  assert(!find('[data-minutes-refresh],[data-minutes-extra],[data-minutes-manual],#assessmentTabActions svg'));
  assert.equal(find('#assessmentTabActions > [data-minutes-zip]').textContent,'دانلود همه');
  let picker = 0;
  find('[data-minutes-file]').onclick = () => ++picker;
  day.click();
  assert.equal(picker, 1);
  assert(!enabled('[data-minutes-upload]'));
  find('[data-minutes-file]').dispatchEvent(new w.Event('cancel'));
  assert(enabled('[data-minutes-day="27"]'));
  choose('invalid.exe');
  assert(!calls.some(c=>c.method==='POST'));
  day.click();
  choose('invalid.exe');
  assert(!calls.some(c=>c.method==='POST'));
  assert(enabled('[data-minutes-day="27"]'));
  day.click();
  const names = ['صورت‌جلسه روز ۲۷.pdf', 'پیوست.pdf'];
  state.failUploadAt = 2;
  choose(...names);
  assert(!enabled('[data-minutes-zip]'));
  await until(() => enabled('[data-minutes-upload]'));
  assert.match(find('.mn-detail-title').textContent,/۲۷/);
  assert.equal(find('[data-minutes-date]').value, draft.dailyFormDraft.date);
  assert.notEqual(find('[data-minutes-date]').value, find('#bamco-day-form [name=date]').value);
  const currentPage = find('#minutesDialog');
  const before = calls.length;
  find('#assessmentTabActions').replaceChildren();
  emit('render');
  assert.equal(currentPage, find('#minutesDialog'));
  assert.equal(all('#assessmentTabActions > button').length,1);
  assert.equal(calls.length, before, 'Rendering twice should not remount or refetch the list');
  assert(!w.dispatchEvent(new w.Event('beforeunload', {cancelable:true})));
  find('[data-minutes-back]').click();
  assert(enabled('[data-minutes-upload]'), 'Refusing to leave this day keeps the queue');
  find('#backModulesBtn').click();
  assert.equal(currentPage, find('#minutesDialog'), 'Cancel leaving keeps selected files');
  w.BAMCO_I18N.setLanguage('en');
  assert.equal(find('[data-minutes-upload]').textContent,'Upload');
  assert.equal(find('[data-minutes-zip]').textContent,'Download all');
  assert(!find('[data-minutes-extra]'));
  assert.match(find('.mn-detail-title').textContent,/Day 27/);
  assert.equal(find('[data-minutes-date]').value, '1405/08/27');
  w.BAMCO_I18N.setLanguage('fa');
  assert.equal(find('[data-minutes-date]').value, draft.dailyFormDraft.date);
  assert(enabled('[data-minutes-upload]'));
  assert.equal(all('[data-minutes-download]').length,1);
  find('[data-minutes-upload]').click();
  await until(() => enabled('[data-minutes-day="27"][data-filled=true]'));
  assert(w.dispatchEvent(new w.Event('beforeunload', {cancelable:true})));
  assert.match(find('[data-minutes-day="27"] .mn-badge').textContent,/۲ فایل/);
  assert(enabled('[data-minutes-remove-day="27"]'));
  assert(!find('[data-minutes-remove-day="2"]'));
  find('[data-minutes-day="27"]').click();
  await until(() => downloads.length === 1);
  const daily = await JSZip.loadAsync(await downloads.pop().blob.arrayBuffer(), { checkCRC32: true });
  assert.equal(Object.keys(daily.files).length,2);
  assert.equal(daily.file(/^drive\/Day-27\//).length,2);
  assert(enabled('[data-minutes-zip]'));
  const posts = calls.filter(c => c.method === 'POST');
  assert.equal(posts.length, 3);
  assert.equal(posts[1].path, posts[2].path, 'Retry only the outstanding file with its original path');
  assert.deepEqual([...storage].map(([path]) => {
    const [id, mode, day, date, uuid, filename] = path.split('/');
    assert.deepEqual([id, mode, day], [caseA, 'drive', '27']);
    assert.equal(date, '1405-08-27');
    assert.match(uuid, /^[0-9a-f-]{36}$/i);
    assert.match(filename, /^[\w-]+\.pdf$/);
    return Buffer.from(filename.slice(0, -4), 'base64url').toString();
  }).sort(), names.sort());
  assert.equal(all('.mn-template').length,1);
  assert.deepEqual(all('.mn-template [data-minutes-template]').map(b=>b.dataset.minutesTemplate).sort(),['SOP.docx','SOP.pdf']);
  for (const template of ['SOP.pdf', 'SOP.docx']) {
    const s = '[data-minutes-template="' + template + '"]', count = downloads.length;
    await until(() => enabled(s));
    find(s).click();
    await until(() => downloads.length > count);
    assert.equal(calls.find(c => c.template === template)?.operation, 'template');
    assert(downloads.at(-1).name.endsWith('.' + template.split('.').pop()));
    assert.equal(await downloads.at(-1).blob.text(), template.endsWith('.pdf') ? pdf : 'PK\x03\x04Test form');
  }
  close();
}

async function verifyArchive() {
  const hostile = 'آزمون<img src=x>.pdf';
  storage.set([caseA, 'drive', 1, '0', crypto.randomUUID(), Buffer.from(hostile).toString('base64url') + '.pdf'].join('/'), file(hostile));
  const { state, find, all, open, render, close, enabled, downloads, calls } = page();
  state.status = 'completed';
  render(27);
  assert(!enabled('#caseMinutes'));
  render();
  await open();
  await until(() => enabled('[data-minutes-day="1"]'));
  assert(!find('[data-minutes-extra]'));
  assert(!enabled('[data-minutes-day="2"]'));
  assert(!enabled('[data-minutes-upload]') && !enabled('[data-minutes-pick]') && !find('[data-minutes-remove-day]'));
  assert(!find('#minutesDialog img[src="x"]'));
  assert.match(find('[data-minutes-day="1"]').title, /آزمون/);
  find('[data-minutes-day="1"]').click();
  await until(() => downloads.length === 1);
  assert.equal(await downloads.pop().blob.text(), pdf);
  const zip = '[data-minutes-zip]';
  await until(() => enabled(zip));
  state.failAt = 2;
  find(zip).click();
  await until(() => state.failAt === 0 && enabled(zip));
  assert.equal(downloads.length, 0, 'A partial archive must not be downloaded');
  find(zip).click();
  await until(() => downloads.length === 1);
  const { name, blob } = downloads.pop();
  assert.match(name, /\.zip$/i);
  const archive = await JSZip.loadAsync(await blob.arrayBuffer(), { checkCRC32: true });
  assert.equal(Object.keys(archive.files).length, 3);
  assert.equal(await archive.file('drive/Day-27/صورت‌جلسه روز ۲۷.pdf').async('string'), pdf);
  assert.equal(archive.file(/^drive\/Day-01\//).length, 1);
  assert(!calls.some(c => ['POST', 'DELETE'].includes(c.method)));
  close();
}

async function verifyIsolation() {
  const { w, state, find, all, emit, open, choose, render, close, enabled, calls } = page();
  await open();
  await until(() => enabled('[data-minutes-day="1"]'));
  const remove='[data-minutes-remove-day="1"]';
  const warning='dialog#mnDeleteDialog[open][role="alertdialog"]';
  find(remove).click();
  await until(() => find(warning));
  assert.equal(w.document.activeElement,find('[data-mn-cancel]'));
  assert.match(find(warning).textContent,/آزمون/);
  assert.match(find(warning).textContent,/روز ۱/);
  assert(!find(warning+' img[src="x"]'));
  assert(!calls.some(c=>c.method==='DELETE'));
  find('[data-mn-cancel]').click();
  await until(() => !find(warning) && enabled(remove));
  find(remove).click();
  const dialog=find(warning);
  // Escape requests cancellation. A browser closes it unless a handler prevents this.
  if (dialog.dispatchEvent(new w.Event('cancel',{cancelable:true}))) dialog.close();
  await until(() => !find(warning) && enabled(remove));
  assert.equal(storage.size, 3);
  assert(!calls.some(c=>c.method==='GET'), 'The separate remove control must never download');
  assert(!calls.some(c=>c.method==='DELETE'));
  find(remove).click();
  find('[data-mn-confirm]').click();
  await until(() => storage.size === 2 && enabled('[data-minutes-day="1"][data-filled=false]'));
  assert(!find(warning));
  assert.equal(calls.filter(c => c.method === 'DELETE').length, 1);
  find('#backModulesBtn').click();
  assert(!find('#minutesDialog') && enabled('#caseMinutes'));
  assert(!find('[data-minutes-extra],[data-minutes-zip]'));
  let release;
  state.hold = new Promise(resolve => { release = resolve });
  const before = calls.length;
  await open();
  await until(() => calls.length > before);
  emit('assessment-close');
  assert(!find('#minutesDialog'));
  Object.assign(state, { id: caseB, kind: null, hold: null });
  render();
  await open();
  await until(() => enabled('[data-minutes-day="1"]'));
  release();
  await tick();
  assert.equal(all('[data-minutes-download]').length, 0);
  assert(!enabled('[data-minutes-zip]'));
  assert.doesNotMatch(find('#minutesDialog').textContent, /آزمون<img|روز ۲۷.pdf|پیوست.pdf/);
  const mode = find('[data-minutes-mode]');
  assert.deepEqual([...mode.options].map(o => o.value), ['drive', 'durability', 'comprehensive', 'static']);
  for (const [day,date] of [[1,'1405-08-01'],[2,'1405-09-29']]) {
    find('[data-minutes-day="'+day+'"]').click();
    choose('day.pdf');
    await until(() => enabled('[data-minutes-day="'+day+'"][data-filled=true]'));
    assert(calls.some(c=>c.method==='POST' && c.path.startsWith(caseB+'/drive/'+day+'/'+date+'/')));
  }
  mode.value = 'static';
  mode.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert(!find('[data-minutes-extra],[data-minutes-manual]'));
  assert.equal(all('[data-minutes-day]').length,1);
  find('[data-minutes-day="1"]').click();
  choose('بازدید.pdf');
  await until(() => enabled('[data-minutes-day="1"][data-filled=true]'));
  assert(calls.some(c => c.method === 'POST' && c.path.startsWith(caseB + '/static/1/0/')));
  assert.equal(all('[data-minutes-day]').length,1);
  assert.match(find('[data-minutes-day="1"]').title,/بازدید/);
  find(remove).click();
  const staleConfirm=find('[data-mn-confirm]');
  assert(find(warning) && staleConfirm);
  emit('session-expired');
  assert(!find('#minutesDialog') && !find(warning) && !enabled('#caseMinutes'));
  staleConfirm.click();
  await tick();
  assert.equal(calls.filter(c=>c.method==='DELETE').length,1,'A dismissed dialog cannot delete files after logout');
  state.allowed = false;
  render();
  assert(!enabled('#caseMinutes'));
  const count = calls.length;
  render(null,'caseMinutes');
  assert(!find('#minutesDialog') && calls.length === count, 'Direct page access requires permission');
  close();
}

async function verifySwitch() {
  const { state, find, all, render, choose, close, enabled, calls } = page();
  render(null,'caseMinutes');
  await until(() => enabled('[data-minutes-day="2"]'));
  find('[data-minutes-day="2"]').click();
  state.failUploadAt = 1;
  choose('pending.pdf');
  await until(() => enabled('[data-minutes-upload]'));
  state.confirm = true;
  find('#backModulesBtn').click();
  assert(!find('#minutesDialog') && enabled('#caseMinutes'));
  render(null,'caseMinutes');
  await until(() => enabled('[data-minutes-day="2"]'));
  find('[data-minutes-day="2"]').click();
  assert(!enabled('[data-minutes-upload]'));
  const previous = find('#minutesDialog');
  // Files on previously added days remain accessible after removing manual day entry.
  for(const path of storage.keys())if(path.startsWith(caseB+'/'))storage.delete(path);
  const legacy=[caseB,'static','3','0',crypto.randomUUID(),Buffer.from('legacy.pdf').toString('base64url')+'.pdf'].join('/');
  storage.set(legacy,file('legacy.pdf'));
  Object.assign(state,{id:caseB, kind:'static'});
  render(null,'caseMinutes');
  await until(() => enabled('[data-minutes-day="3"][data-filled=true]'));
  assert.match(find('[data-minutes-day="3"]').title,/legacy\.pdf/);
  assert(!previous.isConnected);
  assert.equal(all('#minutesDialog').length,1);
  assert.equal(calls.at(-1).id,caseB);
  assert.deepEqual(all('#minutesDialog [data-minutes-mode] option').map(x=>x.value),['static']);
  close();
}

async function verifyDayRemoval() {
  const { state, find, render, close, enabled, calls } = page();
  state.offline = true;
  render(null,'caseMinutes');
  await until(() => enabled('[data-minutes-retry]'));
  state.offline = false;
  find('[data-minutes-retry]').click();
  const clear = '[data-minutes-remove-day="27"]';
  await until(() => enabled(clear));
  const others = [...storage.keys()].filter(k=>k.startsWith(caseB));
  state.failDeleteAt = 2;
  find(clear).click();
  for (const file of ['صورت‌جلسه روز ۲۷.pdf','پیوست.pdf']) assert(find('#mnDeleteDialog').textContent.includes(file));
  find('[data-mn-confirm]').click();
  await until(() => enabled(clear) && find('.mn-status.mn-error'));
  assert.match(find('[data-minutes-day="27"] .mn-badge').textContent,/۱ فایل/);
  find(clear).click();
  find('[data-mn-confirm]').click();
  await until(() => enabled('[data-minutes-day="27"][data-filled=false]'));
  assert(!find(clear) && !enabled('[data-minutes-zip]'));
  assert.deepEqual([...storage.keys()],others);
  assert(!calls.some(c=>c.method==='GET'));
  close();
}

async function verifyMixedPermissions() {
  const { state, find, render, close, enabled, calls } = page();
  for (const key of ['mine','protected']) {
    const path = [caseA,'drive','1','0',crypto.randomUUID(),Buffer.from(key+'.pdf').toString('base64url')+'.pdf'].join('/');
    storage.set(path,file(key+'.pdf'));
    if(key==='protected') state.protectedFile = path;
  }
  render(null,'caseMinutes');
  const clear = '[data-minutes-remove-day="1"]';
  await until(() => enabled(clear));
  find(clear).click();
  assert.match(find('#mnDeleteDialog').textContent,/mine\.pdf/);
  assert.doesNotMatch(find('#mnDeleteDialog').textContent,/protected\.pdf/);
  find('[data-mn-confirm]').click();
  await until(() => enabled('[data-minutes-day="1"][data-filled=true]') && !find(clear));
  assert(storage.has(state.protectedFile));
  assert.equal(calls.filter(c=>c.method==='DELETE').length,1);
  close();
}

(async () => {
  await uploadFromCase();
  await verifyArchive();
  await verifyIsolation();
  await verifySwitch();
  await verifyDayRemoval();
  await verifyMixedPermissions();
  console.log('PASS daily minutes page: day cards, per-day archives, navigation guards, uploads, drafts, templates, history, ZIP retry, deletion dialog and case isolation');
})().catch(error => { console.error(error); process.exitCode = 1 });
