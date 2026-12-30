const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM,VirtualConsole}=require('jsdom');
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
async function until(check){
  for(let i=0;i<100;i++){if(check())return;await tick()}
  assert.fail('Timed out waiting for navigation');
}

function visit(path,url,reply,options={}){
  const dom=new JSDOM(fs.readFileSync(path,'utf8'),{url,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new VirtualConsole()});
  const w=dom.window,d=w.document,fetched=[];
  if(!w.HTMLDialogElement.prototype.showModal){
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  }
  w.structuredClone=structuredClone;
  w.scrollTo=()=>{};
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async(url,request)=>({ok:true,json:()=>String(url).includes('/release.json?') ? JSON.parse(fs.readFileSync('release.json','utf8')) : reply(JSON.parse(request.body))});
  const append=d.head.append.bind(d.head);
  d.head.append=(...nodes)=>{
    append(...nodes);
    for(const el of nodes)if(el.tagName==='SCRIPT'){
      const file=new URL(el.src).pathname.slice(1);
      fetched.push(file);
      queueMicrotask(()=>{
        if(file===options.failOnce){options.failOnce=null;el.onerror();return}
        w.eval(fs.readFileSync(file,'utf8'));el.onload();
      });
    }
  };
  new w.MutationObserver(changes=>{
    for(const {target} of changes)if(target.matches('link[data-style][href]'))target.onload();
  }).observe(d.head,{subtree:true,attributes:true,attributeFilter:['href']});
  require('./portal-fixture.cjs')(w,options.grants??null);
  options.beforeStart?.(w);
  for(const script of [...d.scripts])if(script.id!=='portal-runtime')w.eval(script.textContent);
  return {w,d,fetched,close:()=>w.close()};
}
function caseActions(doc,visible){
  const cards=[
    ['caseProgress','کنترل پیشرفت','caseProgressDialog'],
    ['caseReview','بررسی نهایی سوالات','frReview'],
    ['expertOpinion','نظر نهایی ارزیاب','expertOpinionDialog'],
    ['caseMinutes','صورت‌جلسه‌ها','minutesDialog']
  ];
  assert.deepEqual([...doc.querySelectorAll('#caseTools button')].map(el=>el.id),cards.map(([id])=>id));
  assert(!doc.querySelector('#assessmentPageActions :is(#caseProgress,#caseReview,#expertOpinion,#caseMinutes)'));
  assert(!doc.querySelector('#finalReview'));
  assert(!doc.querySelector('#assessmentPageActions button:not(#backModulesBtn):is([data-open="caseProgress"],[data-open="caseReview"],[data-open="caseMinutes"])'));
  for(const [id,title,dialog] of cards){
    const button=doc.getElementById(id);
    assert.equal(button.hidden,!visible,id+' in '+doc.body.dataset.view);
    if(visible){
      assert.equal(button.dataset.open,id);assert(!button.hasAttribute('aria-haspopup'));
      assert(button.querySelector('svg'));
      assert.equal(button.querySelector('strong').textContent.trim(),title);
      assert(button.querySelector('small').textContent.trim());
      assert.doesNotMatch(button.textContent,/ه[\u0654\u0655]|[\u0629\u06be\u06c0-\u06c3\u06d5\u06ff\ufba4-\ufbad\ufe93\ufe94\ufee9-\ufeec]/u);
    }else{
      button.click();
      assert(!doc.getElementById(dialog));
    }
  }
}
(async()=>{
  const row={id:'vehicle',title:'QA',status:'active',revision:5};
  const operations=[];
  let snapshot={setupComplete:true};
  const reply=({operation,args})=>{
    operations.push(operation);
    if(operation==='list')return args.status==='active'?[row]:[];
    assert.equal(operation,'open');assert.equal(args.id,row.id);
    return {...row,snapshot};
  };
  const landing=visit('index.html','https://example.test/',reply);
  const l=landing.d;
  assert.equal(l.querySelectorAll('script[src]').length,0);
  assert.equal(l.querySelectorAll('link[rel="stylesheet"]:not([media="print"])').length,0);
  assert.equal(l.querySelectorAll('#assessmentHub .gate-card svg').length,6);
  assert(l.querySelector('.gate-card[data-create-test]'));
  assert(l.querySelector('.gate-card[data-boot-screen="settings"]'));
  l.querySelector('[data-language="en"]').click();
  assert.match(l.querySelector('[data-boot-screen="active"]').textContent,/Active assessments/);
  l.querySelector('[data-boot-screen="active"]').click();
  await until(()=>l.querySelector('.assessment-open-action'));
  const url=l.querySelector('.assessment-open-action').href;
  assert.equal(new URL(url).pathname,'/case.html');
  assert.equal(new URL(landing.w.location).searchParams.get('view'),'active');
  assert.deepEqual(landing.fetched,[]);
  assert(!l.querySelector('#caseView'));
  landing.close();

  // Being able to record options in a case must not open the shared bank through a direct URL.
  const caseOnly=visit('index.html','https://example.test/?view=settings-equipment',()=>[],{
    grants:['active','drive','equipment','equipment-custom','settings-custom']
  });
  assert.equal(new URL(caseOnly.w.location).searchParams.get('view'),null);
  assert(caseOnly.d.querySelector('[data-boot-screen="settings"]').hidden);
  assert(!caseOnly.d.querySelector('.functional-settings'));
  caseOnly.close();

  const bankRoads=[
    {id:'city',definition:{active:true,routeId:'urban',origin:'تهران',destination:'تهران',km:300}},
    {id:'road',definition:{active:true,routeId:'rural',origin:'تهران',destination:'بم',km:600,bidirectional:true}},
    {id:'return',definition:{active:true,routeId:'rural',origin:'بم',destination:'تهران',km:600}},
    {id:'archived',definition:{active:false,routeId:'urban',origin:'شیراز',destination:'شیراز',km:300}}
  ];
  // The settings form must switch both ways without losing the current edits.
  const driver=visit('index.html','https://example.test/?view=settings-drive',()=>[],{
    beforeStart(w){
      const rpc=w.BAMCO_PORTAL.rpc;
      w.BAMCO_PORTAL.rpc=async(name,args)=>name==='bamco_banks'&&args?.args?.kind==='routes'
        ?{data:bankRoads}:rpc(name,args);
    }
  });
  await until(()=>driver.d.querySelector('#drive-yes-urban-share'));
  const share=driver.d.getElementById('drive-yes-urban-share'),rural=driver.d.getElementById('drive-yes-rural-share');
  share.value='۲۴٫۵';share.dispatchEvent(new driver.w.Event('input'));
  rural.value='۴۰٫۵';rural.dispatchEvent(new driver.w.Event('input'));
  for(const lang of ['zh','en','fa']){
    driver.d.querySelector('[data-language="'+lang+'"]').click();
    await until(()=>driver.w.BAMCO_I18N?.language===lang);
    await tick();
    assert(share.isConnected);assert.equal(share.value,lang==='fa'?'۲۴٫۵':'24.5');
    const settings=driver.d.querySelector('.functional-settings');
    assert.equal(settings.querySelector('button[form]').textContent,{fa:'ذخیره تنظیمات',zh:'保存设置',en:'Save settings'}[lang]);
    if(lang!=='fa'){
      const labels=[settings.textContent,...Array.from(settings.querySelectorAll('[aria-label]'),el=>el.getAttribute('aria-label'))];
      for(const label of labels)assert.doesNotMatch(label,/[آ-غف-يهپچژکگۀی]/);
    }
  }
  driver.close();
  const bank=visit('index.html','https://example.test/?view=questions',()=>[],{
    beforeStart(w){
      w.localStorage.setItem('bamco-assessment-language','zh');
      const rpc=w.BAMCO_PORTAL.rpc;
      w.BAMCO_PORTAL.rpc=async(name,args)=>name==='bamco_functional_settings'
        ? {data:{durability:{definition:{phaseCount:5}}}} : rpc(name,args);
    }
  });
  await until(()=>bank.d.querySelector('.qb-question h2'));await tick();
  const firstQuestion=bank.d.querySelector('.qb-question'),title=firstQuestion.querySelector('h2').textContent;
  assert.match(title,/[\u4e00-\u9fff]/);
  assert.match(firstQuestion.querySelector('.qb-condition-freq dd').textContent,/共5次，.*20%、40%、60%、80%和100%/);
  const search=bank.d.querySelector('[data-filter="query"]');
  search.value=title;search.dispatchEvent(new bank.w.Event('input'));await tick();
  assert.equal(bank.d.querySelector('.qb-question')?.dataset.question,firstQuestion.dataset.question);
  bank.close();

  // Use a non-default historical program to catch accidental replacement of its days.
  const remainingDay={day:1,stage:1,stageDay:1,route:'تهران',type:'شهری',routeId:'urban',km:180};
  let savedSettings={drive:{revision:3,definition:{days:[structuredClone(remainingDay)]}}};
  const loggedVisits=[
    ['settings-weighting','تنظیمات وزن‌دهی'],
    ['settings-equipment','تنظیمات آپشن‌ها و اکسسوری‌ها'],
    ['types/supplementary/dashboard','انواع ارزیابی / بررسی استاتیک / داشبورد نتایج'],
    ['types/comprehensive/start','انواع ارزیابی / ارزیابی جامع / شروع ارزیابی'],
    ['types/comprehensive/forms/12','انواع ارزیابی / ارزیابی جامع / فرم ارزیابی / ۱۲'],
    ['types/comprehensive/routing','انواع ارزیابی / ارزیابی جامع / مسیریابی'],
    ['case/unknown-section','پرونده / بخش نامشخص'],
    ['equipment','آپشن‌ها و اکسسوری‌ها']
  ];
  const settingsPage=visit('index.html','https://example.test/?view=settings',()=>[],{
    beforeStart(w){
      const rpc=w.BAMCO_PORTAL.rpc;
      w.BAMCO_PORTAL.rpc=async(name,args)=>{
        if(name==='bamco_banks'&&args?.args?.kind==='routes')return {data:bankRoads};
        if(name==='bamco_functional_sessions'){
          const occurred_at='2026-12-05T07:00:00Z';
          if(args.session_login)return {data:[
            {occurred_at,action:'login',section:''},{occurred_at,action:'visit',section:'settings/routes',assessment_id:'fixture-id',assessment_title:'پرونده آزمایشی'},
            ...loggedVisits.map(([section])=>({occurred_at,action:'visit',section})),
            {occurred_at,action:'logout',section:'equipment',assessment_title:'A5 PRO'}
          ]};
          return {data:{total:16,rows:[{id:args.page_number,occurred_at,actor_name:args.user_filter||'کاربر آزمایشی'}]}};
        }
        if(name!=='bamco_functional_settings')return rpc(name,args);
        if(args?.operation!=='save')return {data:savedSettings};
        const {kind,definition,expected_revision}=args;
        assert.equal(expected_revision,savedSettings[kind]?.revision||0);
        const data={definition:structuredClone(definition),revision:expected_revision+1};
        savedSettings={...savedSettings,[kind]:data};
        return {data};
      };
    }
  });
  const clickSetting=label=>[...settingsPage.d.querySelectorAll('.settings-grid button')].find(button=>button.querySelector('strong')?.textContent===label).click();
  clickSetting('تنظیمات آزمون دوام');
  await until(()=>settingsPage.d.querySelector('.functional-settings form'));

  settingsPage.d.querySelector('.functional-settings-back').click();
  clickSetting('تنظیمات آزمون قابلیت رانندگی');
  await until(()=>settingsPage.d.querySelector('.functional-settings form'));
  let settingsForm=settingsPage.d.querySelector('.functional-settings form');
  const control=id=>settingsForm.querySelector('#'+id);
  const edit=(id,value)=>{
    const el=control(id);assert(el,id);el.value=value;
    el.dispatchEvent(new settingsPage.w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
  };
  assert(settingsForm.querySelector('.drive-policy'));
  assert.equal(settingsForm.querySelectorAll('.functional-settings-profile table').length,2);
  assert(!settingsForm.querySelector('.drive-day-editor'));
  assert.doesNotMatch(settingsForm.textContent,/ه[\u0654\u0655]|[\u0629\u06be\u06c0-\u06c3\u06d5\u06ff\ufba4-\ufbad\ufe93\ufe94\ufee9-\ufeec]/u);
  const drivePlanner=require('../durability-planner.js'),routes=drivePlanner.routes;
  const seed={durability:{definition:{profiles:{yes:{mountain:{share:18,cap:412}}}}}};
  const seeded=drivePlanner.driveSettings(seed);
  assert.equal(seeded.profiles.yes.mountain.cap,412);
  seeded.profiles.yes.mountain.cap=450;
  assert.equal(seed.durability.definition.profiles.yes.mountain.cap,412,'Drive settings are an independent copy');
  assert.equal(drivePlanner.driveSettings({...seed,drive:{definition:seeded}}).profiles.yes.mountain.cap,450);
  assert.equal(settingsForm.querySelectorAll('.drive-policy .dp-section').length,4);
  for(const [index,profile] of ['no','yes'].entries()){
    const table=settingsForm.querySelector('.functional-settings-profile[data-profile="'+profile+'"] table');
    assert.equal(table.querySelectorAll('tbody tr').length,5);
    for(const route of routes){
      const id='drive-'+profile+'-'+route.id;
      const shareInput=control(id+'-share'),cap=control(id+'-cap');
      assert(table.contains(shareInput)&&table.contains(cap));
      assert.equal(shareInput.readOnly,profile==='no'&&route.id==='offroad');
      assert.equal(shareInput.value,route.weights[index].toLocaleString('fa-IR'));
      assert.equal(cap.value,route.cap.toLocaleString('fa-IR'));
    }
  }
  const cityChoices=id=>[...control(id).querySelectorAll('input[type=checkbox]')];
  const checkedCities=id=>cityChoices(id).filter(c=>c.checked).map(c=>c.value);
  const toggleCity=(id,name)=>cityChoices(id).find(c=>c.value===name).click();
  for(const id of ['driveStartCity','driveEndCity']){
    assert.equal(control(id).tagName,'FIELDSET');
    assert.deepEqual(cityChoices(id).map(c=>c.value),['تهران','بم']);
    assert.deepEqual(checkedCities(id),['تهران','بم']);
  }
  for(const [key,value] of Object.entries(drivePlanner.driveRange()))
    assert.equal(control('drive-'+key).value,value.toLocaleString('fa-IR',{useGrouping:false}));
  assert.equal(settingsPage.d.querySelector('.assessment-page-toolbar button[type=submit]').form,settingsForm);
  const invalid=async()=>{
    settingsForm.requestSubmit();await tick();
    assert.equal(savedSettings.drive.revision,3,'Invalid settings must not be sent to the server');
  };
  edit('drive-min','0');await invalid();
  edit('drive-min','۲۰۰۰');edit('drive-max','2000');await invalid();
  edit('drive-max','۱۶۰۰۰');edit('drive-step','3000');await invalid();
  edit('drive-step','0');await invalid();
  edit('drive-step','۱۰۰۰');
  toggleCity('driveStartCity','تهران');
  toggleCity('driveStartCity','بم');
  assert(control('driveStartCity').classList.contains('has-error'));
  assert.deepEqual(checkedCities('driveEndCity'),['تهران','بم']);
  await invalid();
  toggleCity('driveStartCity','بم');
  assert(!control('driveStartCity').classList.contains('has-error'));
  toggleCity('driveEndCity','بم');
  toggleCity('driveEndCity','تهران');
  assert(control('driveEndCity').classList.contains('has-error'));
  await invalid();
  toggleCity('driveEndCity','تهران');
  assert(!control('driveEndCity').classList.contains('has-error'));
  assert.deepEqual(checkedCities('driveStartCity'),['بم']);
  assert.deepEqual(checkedCities('driveEndCity'),['تهران']);
  for(const key of ['no','yes']){
    const total=settingsForm.querySelector('[data-profile="'+key+'"] output');
    assert.equal(total.textContent,'۱۰۰٪');
    edit('drive-'+key+'-urban-share','24.5');
    assert.equal(total.textContent,'۹۹٫۵٪');
    await invalid();
    edit('drive-'+key+'-rural-share','۴۰٫۵');
    assert.equal(total.textContent,'۱۰۰٪');
  }
  edit('drive-yes-offroad-cap','۰');await invalid();
  edit('drive-yes-offroad-cap','۱۷۵');
  edit('drive-maxPasses','0');await invalid();
  edit('drive-maxPasses','۶');
  edit('drive-maxTypes','6');await invalid();
  edit('drive-maxTypes','۲');
  control('drive-mix').click();assert(control('drive-maxTypes').disabled);
  control('drive-mix').click();assert(!control('drive-maxTypes').disabled);
  edit('drive-minUrban','301');await invalid();edit('drive-minUrban','100');
  edit('drive-maxOverrun','۳٫۵');
  assert(control('drive-continuous').checked);
  assert.equal(control('drive-roadFrequency').value,'daily');
  assert.equal(control('drive-multiRoad').value,'separate');
  edit('drive-roadFrequency','once');
  edit('drive-multiRoad','shared');
  settingsForm.requestSubmit();
  await until(()=>savedSettings.drive.revision===4);
  const policy=savedSettings.drive.definition;
  assert.equal(policy.version,2);
  assert.deepEqual(policy.range,{min:2000,max:16000,step:1000});
  assert.deepEqual(policy.origins,['بم']);
  assert.deepEqual(policy.destinations,['تهران']);
  assert.deepEqual(policy.days,[remainingDay]);
  assert.equal(policy.startCity,'بم');assert.equal(policy.endCity,'تهران');
  assert.equal(policy.profiles.no.offroad.share,0);
  assert.equal(policy.profiles.yes.offroad.cap,175);
  assert.equal(policy.profiles.no.offroad.cap,200);
  for(const profile of Object.values(policy.profiles)){
    assert.equal(profile.urban.share,24.5);
    assert.equal(Object.values(profile).reduce((sum,r)=>sum+r.share,0),100);
  }
  assert.equal(policy.limits.maxPasses,6);assert.equal(policy.limits.maxTypes,2);
  assert.equal(policy.limits.continuous,true);
  assert.equal(policy.limits.maxOverrun,3.5);
  assert.equal(policy.limits.allowShortfall,false);
  assert.equal(policy.limits.combined,true);
  assert.equal(policy.allocation.roadFrequency,'once');
  assert.equal(policy.allocation.multiRoad,'shared');
  assert.equal(policy.allocation.balanceStatic,true);
  assert.equal(policy.allocation.groupByRoad,true);
  assert.equal(savedSettings.durability,undefined,'The drive settings must not update durability');
  settingsPage.d.querySelector('.functional-settings-back').click();
  assert.equal(settingsPage.d.querySelectorAll('.settings-grid .gate-cta').length,9);
  assert([...settingsPage.d.querySelectorAll('.settings-grid button strong')].some(e=>e.textContent==='آپشن‌ها و اکسسوری‌ها'));
  clickSetting('تنظیمات آزمون قابلیت رانندگی');
  await until(()=>settingsPage.d.querySelector('.functional-settings form'));
  settingsForm=settingsPage.d.querySelector('.functional-settings form');
  assert.deepEqual(checkedCities('driveStartCity'),['بم']);
  assert.deepEqual(checkedCities('driveEndCity'),['تهران']);
  for(const [key,value] of Object.entries(policy.range))
    assert.equal(control('drive-'+key).value,value.toLocaleString('fa-IR',{useGrouping:false}));
  assert.equal(control('drive-yes-offroad-cap').value,'۱۷۵');
  assert.equal(control('drive-maxPasses').value,'۶');
  assert.equal(control('drive-roadFrequency').value,'once');
  assert.equal(control('drive-multiRoad').value,'shared');
  control('drive-continuous').click();
  settingsForm.requestSubmit();
  await until(()=>savedSettings.drive.revision===5);
  assert.equal(savedSettings.drive.definition.limits.continuous,false);
  assert.deepEqual(savedSettings.drive.definition.days,[remainingDay]);

  settingsPage.d.querySelector('.functional-settings-back').click();
  clickSetting('بانک سؤالات');
  await until(()=>settingsPage.d.querySelector('.qb-question'));
  settingsPage.d.querySelector('[data-qb-action=create]').click();
  assert.equal(settingsPage.d.querySelectorAll('.qb-days input').length,1);
  settingsPage.d.querySelector('.qb-dialog [data-qb-action=cancel]').click();
  settingsPage.d.querySelector('[data-qb-action=back]').click();
  savedSettings.drive.definition.days=Array.from({length:31},(_,i)=>({...remainingDay,day:i+1}));
  clickSetting('بانک سؤالات');
  await until(()=>settingsPage.d.querySelector('.qb-question'));
  settingsPage.d.querySelector('[data-qb-action=create]').click();
  assert.equal(settingsPage.d.querySelectorAll('.qb-days input').length,31);
  assert(settingsPage.d.querySelector('.qb-days input[value="31"]'));
  assert(!settingsPage.d.querySelector('.qb-days input[value="32"]'));
  settingsPage.d.querySelector('[data-qb-action=everyDay]').click();
  assert.equal(settingsPage.d.querySelectorAll('.qb-days input:checked').length,31);
  settingsPage.d.querySelector('.qb-dialog [data-qb-action=cancel]').click();
  settingsPage.d.querySelector('[data-qb-action=back]').click();
  clickSetting('تنظیمات آزمون دوام');
  await until(()=>settingsPage.d.querySelector('.functional-settings form'));
  settingsForm=settingsPage.d.querySelector('.functional-settings form');
  const [minimum,maximum,step]=settingsForm.querySelectorAll('.formgrid input');
  minimum.value='۱۲۰۰۰';maximum.value='۴۸۰۰۰';step.value='۶۰۰۰';
  settingsForm.requestSubmit();
  await until(()=>savedSettings.durability);
  assert.deepEqual(savedSettings.durability.definition.range,{min:12000,max:48000,step:6000});
  assert.equal(savedSettings.durability.definition.profiles.no.offroad.share,0);
  assert.equal(savedSettings.durability.definition.profiles.yes.offroad.share,2);
  settingsPage.d.querySelector('.functional-settings-back').click();
  clickSetting('لاگ‌های سیستمی');
  await until(()=>settingsPage.d.querySelector('.functional-settings tbody button'));
  const logPage=settingsPage.d;
  logPage.querySelector('.functional-settings tbody button').click();
  await until(()=>logPage.querySelectorAll('.activity-timeline li').length===loggedVisits.length+3);
  assert.deepEqual([...logPage.querySelectorAll('.activity-event strong')].map(e=>e.textContent),
    ['ورود','بازدید',...loggedVisits.map(()=>'بازدید'),'خروج']);
  assert.deepEqual([...logPage.querySelectorAll('.activity-event p')].map(e=>e.textContent),
    ['تنظیمات / بانک مسیرها',...loggedVisits.map(([,label])=>label),'آپشن‌ها و اکسسوری‌ها']);
  assert.equal(logPage.querySelector('.activity-event[data-action="logout"] small').textContent,'پرونده A5 PRO');
  assert.match(logPage.querySelector('.activity-timeline').textContent,/پرونده آزمایشی/);
  assert(!logPage.querySelector('.activity-timeline').textContent.includes('fixture-id'));
  logPage.querySelector('.activity-dialog button').click();
  [...logPage.querySelectorAll('.activity-pagination button')].find(e=>e.textContent==='بعدی').click();
  await until(()=>logPage.querySelector('.activity-pagination span')?.textContent.includes('۲ از ۲'));
  assert.deepEqual([...logPage.querySelectorAll('.activity-filters button')].map(e=>e.textContent),['اعمال فیلتر','پاک کردن فیلتر']);
  const dateField=logPage.querySelector('.activity-filters input[aria-haspopup=dialog]');
  dateField.click();
  const calendar=logPage.querySelector('.activity-calendar');
  calendar.querySelector('[data-prev-month]').click();
  calendar.querySelector('.activity-calendar-grid button').click();
  assert.match(dateField.value,/^[۰-۹]{4}[/][۰-۹]{2}[/]۰۱$/);
  logPage.querySelector('.activity-filters input[type=search]').value='نازنین';
  logPage.querySelector('.activity-filters').requestSubmit();
  await until(()=>logPage.querySelector('.functional-settings tbody td')?.textContent==='نازنین');
  assert.match(logPage.querySelector('.activity-pagination span').textContent,/۱ از ۲/);
  assert(![...logPage.querySelectorAll('button')].some(button=>button.textContent.includes('اکسل')));
  settingsPage.close();

  // Case creation copies the chosen policy, without attaching the previous fixed-day plan.
  let created;
  const driveHome=visit('index.html','https://example.test/',({operation,args})=>{
    if(operation==='list')return [];
    assert.equal(operation,'create');created=structuredClone(args);return {id:row.id};
  },{beforeStart(w){
    const rpc=w.BAMCO_PORTAL.rpc;
    w.BAMCO_PORTAL.rpc=async(name,args)=>name==='bamco_functional_settings'?{data:savedSettings}:rpc(name,args);
  }});
  driveHome.d.querySelector('[data-create-test]').click();
  const driveForm=driveHome.d.querySelector('.assessment-create-panel form');
  driveForm.querySelector('input[type=text]').value='New drive';
  driveForm.querySelector('input[value=drive]').click();
  await tick();
  assert(!driveForm.querySelector('.drive-create-summary'));
  assert(!driveForm.textContent.includes('برنامه بر اساس سیستم محرک و هدف پیمایش تنظیم می‌شود'));
  driveForm.requestSubmit();
  await until(()=>created&&!driveForm.isConnected);
  assert.equal(created.assessment_type,'drive');
  const driveConfig=created.snapshot.config;
  assert.equal(driveConfig.drivePlanVersion,2);
  assert.deepEqual(driveConfig.driveSettings.range,policy.range);
  assert.deepEqual(driveConfig.driveSettings.origins,policy.origins);
  assert.deepEqual(driveConfig.driveSettings.destinations,policy.destinations);
  assert.equal(driveConfig.driveTarget,5000);
  assert.equal(driveConfig.driveSettings.startCity,'بم');
  assert.equal(driveConfig.driveSettings.endCity,'تهران');
  assert.deepEqual(driveConfig.driveSettings.profiles,policy.profiles);
  assert.deepEqual(driveConfig.driveSettings.limits,savedSettings.drive.definition.limits);
  assert.deepEqual(driveConfig.driveSettings.allocation,policy.allocation);
  assert.equal(driveConfig.driveSettings.days,undefined);
  assert(!driveConfig.driveDays?.length);
  driveHome.close();

  const newRows=[1,2,3].map(i=>({...row,id:'previous-'+i,title:'Vehicle '+i,assessment_type:'drive'}));
  const typedHome=visit('index.html','https://example.test/',({operation,args})=>{
    if(operation==='list')return newRows.filter(r=>r.status===args.status);
    if(operation==='edit'){const target=newRows.find(r=>r.id===args.id);target.status=args.status;return {id:target.id}}
    assert.equal(operation,'create');
    newRows.push({...row,title:args.title,assessment_type:args.assessment_type});return {id:row.id};
  });
  const ui=typedHome.d;
  ui.querySelector('[data-create-test]').click();
  const dialog=ui.querySelector('.assessment-create-panel'),form=dialog.querySelector('form');
  assert(dialog.open);assert.equal(form.checkValidity(),false);
  form.querySelector('input[type=text]').value='Typed fixture';assert.equal(form.checkValidity(),false);
  form.querySelector('[value=durability]').click();form.requestSubmit();
  await until(()=>ui.querySelector('.assessment-row-title')?.textContent==='Typed fixture');
  assert.equal(new URL(typedHome.w.location.href).searchParams.get('type'),'durability');
  ui.querySelector('.assessment-back-action').click();
  assert.equal(ui.querySelectorAll('.assessment-type-card').length,4);
  const sprite=new JSDOM(fs.readFileSync('assets/assessment-modules.svg','utf8'),{contentType:'image/svg+xml'});
  for(const card of ui.querySelectorAll('.assessment-type-card')){
    const type=card.dataset.type;
    assert.equal(card.querySelector('use').getAttribute('href'),typedHome.w.BAMCO_RELEASE.asset('./assets/assessment-modules.svg')+'#'+type);
    assert(sprite.window.document.getElementById(type));
  }
  sprite.window.close();
  assert.equal(ui.querySelector('[data-type=drive] .gate-cta').textContent,'۳ ارزیابی');
  assert.equal(ui.querySelector('details'),null);
  ui.querySelector('[data-type=drive]').click();
  await until(()=>ui.querySelectorAll('.assessment-row-title').length===3);
  ui.querySelector('.assessment-back-action').click();
  ui.querySelector('[data-type=static]').click();
  await until(()=>ui.querySelector('.assessment-empty-state'));assert.equal(ui.querySelector('.assessment-row'),null);
  ui.querySelector('.assessment-back-action').click();
  ui.querySelector('[data-type=drive]').click();await until(()=>ui.querySelector('.assessment-finish'));
  typedHome.w.confirm=()=>false;ui.querySelector('.assessment-finish').click();assert.equal(newRows[0].status,'active');
  typedHome.w.confirm=()=>true;ui.querySelector('.assessment-finish').click();
  await until(()=>new URL(typedHome.w.location.href).searchParams.get('view')==='history'&&ui.querySelector('.assessment-row-title')?.textContent==='Vehicle 1');
  assert.equal(newRows[0].status,'completed');
  typedHome.close();

  const point=(id,title,latitude)=>({assessment_id:id,title,latitude,longitude:51,recorded_at:'2026-10-01T08:00:00Z',accuracy_m:12});
  let points=[point('a','Case A',35),point('b','Case B',36)],calls=0,poll,replyToPoll;
  const maps=[];
  const observer=visit('index.html','https://example.test/?view=observer',()=>{
    calls++;
    return points;
  },{beforeStart(w){
    w.eval(fs.readFileSync('vendor/leaflet-1.9.4.js','utf8'));
    w.L.Map.addInitHook(function(){maps.push(this)});
    w.setInterval=(fn,ms)=>{if(ms===60000)return 52;assert.equal(ms,10000);poll=fn;return 51};
    w.clearInterval=id=>{assert.equal(id,51);poll=null};
  }});
  const captions=()=>[...observer.d.querySelectorAll('.location-card figcaption strong')].map(el=>el.textContent);
  await until(()=>captions().length===2);
  assert.deepEqual(captions(),['Case A','Case B']);
  const first=observer.d.querySelector('.location-map'),marker=first.querySelector('.location-pin');
  assert(marker);assert.equal(first.nextElementSibling.tagName,'FIGCAPTION');
  assert(maps[0].scrollWheelZoom.enabled());
  assert(maps[0].dragging.enabled());
  // Leaflet may finish the zoom on a later animation frame.
  const zoomed=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Map zoom did not finish')),2000);
    maps[0].once('zoomend',()=>{clearTimeout(timer);resolve()});
  });
  first.querySelector('.leaflet-control-zoom-in').click();
  await zoomed;
  assert.equal(maps[0].getZoom(),16);
  assert.equal(maps[1].getZoom(),15);
  points=[point('c','Case C',33),point('a','Case A renamed',34)];
  await poll();
  assert.deepEqual(captions(),['Case A renamed','Case C']);
  assert.equal(observer.d.querySelector('.location-map'),first);
  assert.equal(first.querySelector('.location-pin'),marker);
  assert.equal(maps[0].getZoom(),16,'Updates preserve zoom on the existing map');
  points=Promise.reject(new Error('offline'));await poll();
  assert.equal(captions().length,2);assert(observer.d.querySelector('.location-summary').textContent.includes('آخرین موقعیت دریافتی'));
  points=[];await poll();assert.deepEqual(captions(),[]);
  assert(observer.d.querySelector('.location-summary').textContent.includes('هیچ پرونده'));
  points=new Promise(resolve=>replyToPoll=resolve);
  const expectedCalls=calls+1,pendingPoll=poll();
  await until(()=>calls===expectedCalls);
  await poll();assert.equal(calls,expectedCalls);
  observer.d.querySelector('.assessment-back-action').click();assert.equal(poll,null);
  replyToPoll([point('late','Late reply',32)]);await pendingPoll;
  assert.equal(observer.d.querySelector('.location-card'),null);
  observer.close();

  for(const [kind,mode] of [['drive','drive'],['durability','durability'],['static','supplementary'],['comprehensive','comprehensive']]){
    const planner=require('../durability-planner.js');
    const profiles=Object.fromEntries(['no','yes'].map((key,index)=>[key,Object.fromEntries(planner.routes.map(route=>[route.id,{share:route.weights[index],cap:key==='yes'&&route.id==='mountain'?400:route.cap}]))]));
    const driveDays=[{day:1,stage:1,stageDay:1,route:'تهران ـ شهری',routeId:'urban',type:'شهری',km:123}];
    let stored={config:kind==='durability'?{durabilitySettings:{range:{min:9000,max:51000,step:2000},profiles}}:kind==='drive'?{driveDays}:{}};
    const typed=visit('case.html',url+'#types/'+(kind==='drive'?'supplementary':'drive')+'/scores',({operation,args})=>{
      if(operation==='open')return {...row,assessment_type:kind,snapshot:stored};
      assert.equal(operation,'save');stored=structuredClone(args.snapshot);return {revision:6};
    });
    const doc=typed.d;
    await until(()=>!doc.getElementById('caseView').hidden);
    assert.equal(typed.w.location.hash,'');
    caseActions(doc,true);
    assert(doc.getElementById('caseReview').disabled);
    doc.getElementById('caseReview').click();
    assert(!doc.getElementById('frReview'));
    const progress=()=>{
      assert.equal(doc.querySelectorAll('#caseTools #caseProgress').length,1);
      doc.getElementById('caseProgress').click();
      const dlg=doc.querySelector('#caseToolPage > section#caseProgressDialog');assert(dlg,kind);
      assert.equal(typed.w.location.hash,'#progress');assert(!doc.querySelector('dialog[open]'));
      assert.equal(dlg.querySelectorAll('section[data-progress-tab]').length,1);
      assert.equal(dlg.querySelector('section').dataset.progressTab,mode);
      if(kind==='drive')assert.equal(dlg.querySelectorAll('article[data-day-progress]').length,1);
      if(kind==='durability')assert.equal(dlg.querySelectorAll('.cp-groups article').length,4);
      doc.getElementById('backModulesBtn').click();
    };
    progress();
    await until(()=>!typed.w.location.hash);
    const gates=[...doc.querySelectorAll('#moduleLanding button')];
    assert.deepEqual(gates.map(b=>b.dataset.open),['setup','equipment',mode,undefined]);assert.equal(gates[3].dataset.moduleDashboard,mode);
    assert.deepEqual(gates.map(b=>b.querySelector('.gate-cta').textContent),['ثبت و ویرایش مشخصات خودرو','ثبت تجهیزات موجود و الزامی','تکمیل فرم‌ها و امتیازدهی','تحلیل نمرات و دریافت گزارش']);
    assert.equal(doc.querySelector('#caseMinutes .gate-cta').textContent,'فرم خام، بارگذاری و دریافت');
    gates[2].click();assert.equal(doc.body.dataset.view,'setup');
    caseActions(doc,false);
    assert.equal(doc.querySelectorAll('#vehicleForm > .formgrid > .field:not([hidden])').length,kind==='drive'||kind==='durability'?6:5);
    assert.equal(doc.getElementById('driveKm').closest('.field').hidden,kind!=='drive');
    assert.equal(doc.querySelector('.durability-planner-setup').hidden,kind!=='durability');
    if(kind==='durability'){
      const target=doc.getElementById('durKm');assert.equal(target.type,'range');
      assert.deepEqual([target.min,target.max,target.step,target.value],['9000','51000','2000','35000']);
      const update=el=>el.dispatchEvent(new typed.w.Event('input',{bubbles:true}));
      const days=()=>doc.getElementById('durDays').value;
      const cities=doc.querySelectorAll('#durabilityCaps .durability-city');
      assert.equal(cities.length,2);
      assert(cities[0].querySelector('#startCity')&&cities[1].querySelector('#endCity'));
      const cards=[...doc.querySelectorAll('#durabilityCaps .durability-routes > .durability-route')];
      assert.deepEqual(cards.map(card=>card.dataset.route),planner.routes.map(r=>r.id));
      for(const card of cards){
        const id=card.dataset.route;
        assert(card.querySelector('svg')&&card.querySelector('#cap-'+id)&&card.querySelector('#share-'+id));
      }
      const meters=()=>cards.map(card=>card.querySelector('meter').value);
      assert.equal(days(),'۸۴');assert.deepEqual([...doc.getElementById('startCity').options].map(o=>o.value),['تهران','بم']);
      assert.equal(doc.getElementById('startCity').value,'تهران');doc.getElementById('startCity').value='بم';update(doc.getElementById('startCity'));
      assert.equal(doc.getElementById('endCity').value,'تهران');
      const shares=[...doc.querySelectorAll('[id^=share-]')];
      assert(shares.every(el=>el.readOnly));
      assert.deepEqual(shares.map(el=>el.value),['۲۵','۴۰','۲۵','۰','۱۰']);
      assert.deepEqual(meters(),[25,40,25,0,10]);
      doc.getElementById('driveType').value='AWD';doc.getElementById('driveType').dispatchEvent(new typed.w.Event('change',{bubbles:true}));
      assert.deepEqual(shares.map(el=>el.value),['۲۵','۴۰','۱۵','۲','۱۸']);
      assert.deepEqual(meters(),[25,40,15,2,18]);
      assert.equal(doc.getElementById('cap-mountain').value,'۴۰۰');
      for(const value of ['9000','51000','35000']){target.value=value;update(target);assert.equal(target.value,value)}
      const cap=doc.getElementById('cap-urban');cap.value='150';update(cap);assert.equal(days(),'۱۱۲');
      cap.value='300';update(cap);assert.equal(days(),'۸۴');
    }
    const fuel=doc.querySelectorAll('[data-doc-fuel]');
    assert.equal(fuel.length,3);assert([...fuel].every(el=>el.required));
    fuel.forEach((el,i)=>el.value=String(9-i));
    doc.getElementById('vehicleForm').requestSubmit();
    await until(()=>doc.body.dataset.view===mode);
    if(kind==='durability')assert.equal(stored.config.startCity,'بم');
    if(kind==='drive'){
      assert.equal(stored.config.driveKm,123);
      assert.equal(typed.w.BAMCO_ASSESSMENT.drivePlan().length,1);
    }
    assert.deepEqual(stored.config.documentFuel,{urban:9,nonUrban:8,combined:7});
    assert(stored.setupComplete);caseActions(doc,false);
    if(kind==='durability'){assert.equal(stored.durabilitySchedule.length,84);assert.equal(doc.querySelectorAll('.phase-card').length,4)}
    else assert.equal(stored.durabilitySchedule,undefined);
    assert.equal(doc.getElementById('backModulesBtn').dataset.open,'modules');
    doc.getElementById('backModulesBtn').click();
    caseActions(doc,true);
    assert(!doc.getElementById('caseReview').disabled);
    doc.getElementById('caseReview').click();
    assert(doc.querySelector('#caseToolPage > section#frReview'),kind);
    assert.equal(typed.w.location.hash,'#review');assert(!doc.querySelector('dialog[open]'));
    assert(!doc.querySelector('#frReview [data-fr-filter=section]'),'Typed reviews must stay in their own section');
    doc.querySelector('#backModulesBtn').click();
    await until(()=>!doc.querySelector('#frReview')&&!typed.w.location.hash);
    typed.close();
  }

  const session=visit('case.html',url,reply,{failOnce:'data.js'});
  const {w,d,fetched}=session;
  assert(!d.getElementById('assessmentHub'),'the vehicle list cannot appear in the case document');
  assert(d.getElementById('caseView').hidden);
  await until(()=>!d.getElementById('caseRetry').hidden);
  assert.equal(w.BAMCO_CASES.current(),null);
  d.getElementById('caseRetry').click();
  await until(()=>!d.getElementById('caseView').hidden);
  assert.equal(w.BAMCO_CASES.current().revision,5);
  assert(d.getElementById('caseEntry').hidden);
  const choices=()=>[...d.querySelectorAll('#moduleLanding button')].map(b=>b.dataset.open||b.dataset.moduleDashboard);
  assert.deepEqual(choices(),['setup','equipment','assessmentTypes','results']);
  const click=s=>d.querySelector(s).click();
  caseActions(d,true);
  click('#caseReview');
  assert(d.querySelector('#caseToolPage section#frReview [data-fr-filter=section]'),'Legacy case must expose the section filter');
  click('#backModulesBtn');
  await until(()=>!d.querySelector('#frReview')&&!w.location.hash);
  click('[data-open="equipment"]');
  assert.equal(d.body.dataset.view,'equipment');caseActions(d,false);
  w.history.back();await until(()=>d.body.dataset.view==='modules');
  caseActions(d,true);
  click('[data-open="assessmentTypes"]');
  caseActions(d,false);
  assert.deepEqual(choices(),['driveMenu','durabilityMenu','supplementaryMenu','comprehensiveMenu']);
  for(const mode of ['drive','durability','supplementary','comprehensive']){
    click('[data-open="'+mode+'Menu"]');
    assert.equal(d.querySelectorAll('#moduleLanding button').length,2);
    assert(d.querySelector('[data-open="'+mode+'"]'));
    click('[data-module-dashboard="'+mode+'"]');
    assert.equal(w.location.hash,'#types/'+mode+'/dashboard');
    caseActions(d,false);
    if(mode==='comprehensive'){
      assert(!d.getElementById('resultsPanel').classList.contains('hidden'));
      assert.equal(w.BAMCO_ASSESSMENT.reportMode(),'comprehensive');
      assert.equal(d.querySelectorAll('[data-report-tab]').length,13);
      assert(d.querySelector('[data-report-tab="alignment"]'));
      assert(d.querySelector('[data-report-tab="opinions"]'));
      assert(d.getElementById('workPanel').classList.contains('hidden'));
      assert.equal(w.BAMCO_ASSESSMENT.scoreContext(),null);
    }
    w.history.back();await until(()=>w.location.hash==='#types/'+mode&&choices().length===2);
    assert(d.getElementById('comprehensiveDashboard').hidden);
    caseActions(d,false);
    click('#backModulesBtn');await until(()=>w.location.hash==='#types');
  }
  click('[data-open="comprehensiveMenu"]');
  click('[data-open="comprehensive"]');
  assert.equal(w.location.hash,'#types/comprehensive/start');
  click('[data-comprehensive-section="scores"]');
  assert.equal(w.location.hash,'#types/comprehensive/scores');
  assert(!d.querySelector('#assessmentPageActions [data-module-dashboard]'));
  assert.equal(fetched.filter(x=>x==='i18n.js').length,1);
  assert(!fetched.some(x=>/^translations-(en|zh)/.test(x)));
  for(const lang of ['zh','en','zh','fa']){
    click('[data-language="'+lang+'"]');await until(()=>w.BAMCO_I18N.language===lang);
    if(lang!=='fa')assert.notEqual(w.BAMCO_I18N.text('شاخص‌های ارزیابی'),'شاخص‌های ارزیابی');
  }
  assert.deepEqual(fetched.filter(x=>/^translations-/.test(x)),['translations-zh.js','translations-en.js']);
  session.close();
  const deep=visit('case.html',url+'#types/drive/calendar/1/menu',reply);
  await until(()=>!deep.d.getElementById('caseView').hidden);
  assert.equal(deep.w.location.hash,'','unknown route returns to the case home');
  deep.close();
  const deepScore=visit('case.html',url+'#types/drive/calendar/1/scores',reply);
  await until(()=>!deepScore.d.getElementById('caseView').hidden);
  assert.equal(deepScore.w.BAMCO_ASSESSMENT.dayContext().section,'scores');
  assert.equal(deepScore.w.BAMCO_ASSESSMENT.dayContext().day,1);
  caseActions(deepScore.d,false);
  deepScore.close();
  snapshot={};
  const draft=visit('case.html',url,reply);
  await until(()=>!draft.d.getElementById('caseView').hidden);
  assert(draft.d.querySelector('[data-open="setup"]')&&draft.d.querySelector('[data-open="assessmentTypes"]'));
  draft.d.querySelector('[data-open="assessmentTypes"]').click();
  draft.d.querySelector('[data-open="driveMenu"]').click();
  draft.d.querySelector('[data-open="drive"]').click();
  assert.equal(draft.d.body.dataset.view,'setup');
  draft.close();
  assert(!operations.includes('save'));
  let saved={setupComplete:true},writes=0,fail=false,hold;
  const manual=visit('case.html',url+'#types/supplementary',async({operation,args})=>{
    if(operation==='open')return {...row,snapshot:structuredClone(saved)};
    assert.equal(operation,'save');writes++;
    if(fail)throw Error('offline');
    if(hold)await hold;
    saved=structuredClone(args.snapshot);return {revision:row.revision+writes};
  });
  const page=manual.d,win=manual.w;
  await until(()=>!page.getElementById('caseView').hidden);
  const enter=()=>page.querySelector('[data-open="supplementary"]').click();
  const leave=async()=>{win.history.back();await until(()=>page.body.dataset.view==='supplementaryMenu')};
  const rate=n=>page.querySelector('#questionsPanel [data-score="'+n+'"]').click();
  const note=value=>{
    const field=page.querySelector('#questionsPanel [data-note]');
    field.value=value;field.dispatchEvent(new win.Event('input',{bubbles:true}));
  };
  const selected=()=>page.querySelector('#questionsPanel .question [data-score].selected')?.dataset.score;
  enter();assert(!page.querySelector('#kpis,.kpis .kpi'));rate(8);note('discard');
  const id=page.querySelector('#questionsPanel [data-score]').dataset.test,key='supplementary:general:'+id;
  page.querySelector('[data-pagejump="1"]').click();page.querySelector('[data-pagejump="0"]').click();
  assert.equal(selected(),'8');assert.equal(page.querySelector('[data-note]').value,'discard');
  // The score is committed immediately. A private note stays a draft until Save.
  await until(()=>win.BAMCO_CASES.saveStatus()==='saved');
  assert.equal(saved.records[key].score,8);assert(!saved.records[key].note);
  await leave();enter();assert.equal(selected(),'8');assert.equal(page.querySelector('[data-note]').value,'');assert.equal(writes,1);
  rate(7);await until(()=>writes===2&&win.BAMCO_CASES.saveStatus()==='saved');
  let release;hold=new Promise(resolve=>{release=resolve});
  note('confirmed');page.querySelector('#dayScoresSave button').click();await until(()=>writes===3);
  rate(9);note('entered after clicking Save');hold=null;release();
  await until(()=>!page.querySelector('#dayScoresSave button').disabled);
  assert.equal(saved.records[key].score,9);assert.equal(saved.records[key].note,'confirmed');
  assert.equal(saved.missions['audit:general'].entries.length,3);
  await leave();enter();assert.equal(selected(),'9');assert.equal(page.querySelector('[data-note]').value,'confirmed');
  fail=true;rate(6);
  await until(()=>win.BAMCO_CASES.saveStatus()==='unsaved');
  assert.equal(selected(),'6');assert.equal(saved.records[key].score,9);assert.equal(writes,5);
  assert(win.BAMCO_CASES.hasUnsaved());
  fail=false;page.querySelector('#assessmentSync button').click();
  await until(()=>win.BAMCO_CASES.saveStatus()==='saved');
  assert.equal(saved.records[key].score,6);assert.equal(writes,6);
  rate(6);await until(()=>writes===7&&win.BAMCO_CASES.saveStatus()==='saved');
  assert.equal(saved.records[key].score,null);
  assert.equal(saved.records[key].note,'confirmed');
  manual.close();
  console.log('PASS independent case document, exclusive views, fresh read, retry, all menu branches, browser Back, language loading and unconfigured cases.');
})().catch(error=>{console.error(error);process.exit(1)});
