const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = file=>fs.readFileSync(file,'utf8');
const until = async check=>{
  for(let i=0;i<180;i++){
    if(check())return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.fail('Timed out waiting for '+check);
};

(async()=>{
  const id='11111111-1111-4111-8111-111111111111';
  const userNote='نقاط قوت\n• فرمان نرم\n• ترمز مناسب';
  const opinion={id:'example',body:userNote,author:'کارشناس',created_at:'2026-03-16T08:30:00Z',can_edit:true,revision:1};
  const row={id,title:'Demo truck',assessment_type:'drive',status:'active',revision:4,
    snapshot:{setupComplete:true,records:{},missions:{'equipment:general':{F001:'present'},
      'drive:1':{customTests:[{id:'custom-qa',cat:'ایمنی',sub:'ترمز',name:'آزمون اختصاصی',note:'Brake vibration',score:4}],
        date:'۱۴۰۵/۰۱/۱۲',otherNotes:'行驶异响',startKm:100,endKm:130}},
      config:{body:'Pickup',driveType:'4WD',twoDiff:'yes',bedReadingsMm:{before:{cabLeft:14},after:{cabLeft:15}}}}};
  const errors=[],sources=[],files=[],translations=[],requests=[];
  const vc=new VirtualConsole().on('jsdomError',e=>errors.push(e.message));
  const w=new JSDOM(read('case.html'),{url:'https://example.test/case.html?id='+id,
    runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc}).window;
  const d=w.document,get=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
  const click=s=>{const el=get(s);assert(el,s);el.click()};
  w.structuredClone=structuredClone;
  w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  w.AbortSignal=AbortSignal;
  let failTranslation=false;
  w.fetch=async(url,options)=>{
    if(String(url).includes('assessment-comment-translation')){
      const {lang,texts}=JSON.parse(options.body);
      translations.push(...texts);
      if(failTranslation)return {ok:false};
      return {ok:true,json:async()=>({translations:texts.map((s,i)=>lang==='en'?'Translation '+i:lang==='fa'?'ترجمه '+i:'模拟翻译')})};
    }
    return {ok:true,json:async()=>JSON.parse(read('release.json'))};
  };
  const append=d.head.append.bind(d.head);
  d.head.append=(...nodes)=>{
    append(...nodes);
    for(const node of nodes)if(node.tagName==='SCRIPT')queueMicrotask(()=>{
      w.eval(read(new URL(node.src).pathname.slice(1)));node.onload();
    });
  };
  new w.MutationObserver(changes=>{
    for(const {target} of changes)if(target.matches('link[data-style][href]'))target.onload();
  }).observe(d.head,{subtree:true,attributes:true,attributeFilter:['href']});
  require('./portal-fixture.cjs')(w,['active','results','drive','equipment']);
  w.BAMCO_PORTAL.token=async()=>'fixture';
  const rpc=w.BAMCO_PORTAL.rpc;
  let unavailable=false,offline=false;
  w.BAMCO_PORTAL.rpc=async(name,args)=>{
    if(name==='bamco_assessment_revision')return offline?{error:{code:'network'}}:{data:{revision:row.revision,status:row.status}};
    if(name==='bamco_assessment'){
      requests.push(args.operation);
      return {data:structuredClone(row)};
    }
    if(name==='bamco_expert_opinions'){
      assert.equal(args.operation,'list');assert.equal(args.args.id,id);
      requests.push('opinions');
      return unavailable?{error:{code:'network'}}:{data:[structuredClone(opinion)]};
    }
    return rpc(name,args);
  };
  for(const script of [...d.scripts])if(script.id!=='portal-runtime')w.eval(script.textContent);
  await until(()=>!get('#caseView').hidden);
  w.BAMCO_REPORT_PDF.create=async source=>{
    assert.equal(w.BAMCO_I18N.language,'fa');
    assert.equal(d.documentElement.lang,'fa');
    sources.push(source);
    return new w.Blob(['PDF']);
  };
  const api=w.BAMCO_ASSESSMENT;
  api.exportFile=(blob,name,mime)=>files.push({blob,name,mime});
  const baseline=JSON.stringify(api.snapshot());
  click('[data-module-dashboard]');
  await until(()=>get('[data-report-tab=opinions]'));
  assert(!get('[data-expert-entry] li'),'Opinions appear only on the dedicated tab');
  click('[data-report-tab=opinions]');
  await until(()=>get('[data-expert-entry] li'));
  assert.equal(all('[data-expert-entry] li').length,2);
  assert(!get('#assessmentDashboard [data-expert-edit]'));
  assert(get('#expertOpinion').hidden&&get('#caseProgress').hidden);
  click('[data-report-tab=summaryNav]');

  const dialog='.rd-report-options[open]',locale='#rdReportLanguage',create='[data-pdf-create]';
  const open=()=>{
    click('[data-dashboard-pdf]');assert(get(dialog));
    assert(!get('[data-pdf-toggle]'));
    assert(!get('[data-profile=brief],[data-profile=custom],[data-chapter=executive],.rp-brief'));
    assert.equal(get('[data-profile=standard]').getAttribute('aria-pressed'),'true');
    assert(get(dialog+' header h2 + bdi'));
    assert(!get(dialog+' header h2 bdi'));
    click('[data-profile=full]');
  };
  const chooseLanguages=(...langs)=>{
    for(const el of all('[data-rdx-lang]')){
      if((el.getAttribute('aria-pressed')==='true')!==langs.includes(el.dataset.rdxLang))el.click();
    }
  };
  const choose=(lang,sections)=>{
    chooseLanguages(lang);
    for(const el of all('[data-pdf-section]'))if(!el.disabled&&el.checked!==sections.includes(el.value))el.click();
    assert(!get(create).disabled);
  };
  const submit=async()=>{
    const count=files.length;
    click(create);
    await until(()=>files.length>count&&!get('[data-dashboard-pdf]').disabled);
    assert.equal(files.length,count+1);
    assert.equal(files.at(-1).mime,'application/pdf');
    assert.equal(d.documentElement.dir,'rtl');
    assert.equal(w.BAMCO_I18N.language,'fa');
    assert(get('[data-report-tab=summaryNav][aria-current=page]'));
    return sources.at(-1);
  };
  const chapters=source=>Array.from(source.blocks.filter(b=>b.section),b=>b.section).sort();
  open();
  assert.equal(get(locale).value,'fa');
  assert.equal(get('[data-rdx-lang=zh]').textContent,'中文');
  assert(get('.rd-report-options header svg.rp-pdf'));
  assert(!get('.rp-paper'));
  assert.deepEqual(all('[data-rdx-lang]').map(el=>el.dataset.rdxLang).sort(),['en','fa','zh']);
  for(const key of ['bed','opinions','alignment','notes','summary','details','trends','records'])
    assert(get('[data-pdf-section][value="'+key+'"]').checked,key);
  const filter=value=>{
    const input=get('[data-section-search]');input.value=value;
    input.dispatchEvent(new w.Event('input',{bubbles:true}));
  };
  assert(!get('.rds-nav :is(.rds-scope,h3,b,.rds-parts p,.rds-card span,.rp-group>strong)'));
  assert(all('.rds-parts > *').every(el=>el.matches('label')&&el.querySelector('input[type=checkbox]')));
  const specs=get('[data-pdf-section][value=specs]');
  click('[data-chapter=specs] button');assert(!specs.checked);
  click('[data-chapter=specs] button');assert(specs.checked);
  assert(get('#rds-specs').hidden);
  filter('سوخت');
  assert(!get('[data-chapter=fuel]').hidden);
  assert(get('[data-chapter=summary]').hidden);
  assert(!get('#rds-fuel').hidden);
  filter('xyz-not-found');assert(!get('[data-no-match]').hidden);
  filter('');assert(get('[data-no-match]').hidden);
  const guideField='[data-pdf-section][value=gradeGuide]';
  assert(!get(guideField).checked);
  assert(all('[data-pdf-section]:not([value=gradeGuide])').every(field=>field.checked));
  click('[data-expand]');assert(get(dialog).classList.contains('rds-expanded'));
  click('[data-expand]');assert(!get(dialog).classList.contains('rds-expanded'));
  for(const field of all('[data-pdf-section]:checked'))field.click();
  assert(get(create).disabled);click(create);
  assert.equal(sources.length,0);
  click('[data-pdf-section][value="specs"]');
  assert(get(create).disabled,'Cover fields alone are not report chapters');
  click('[data-pdf-section][value="summary"]');assert(!get(create).disabled);
  click('[data-pdf-cancel]');assert(!get(dialog));assert.equal(sources.length,0);

  open();choose('en',['opinions','bed']);
  const english=await submit();
  assert.equal(english.lang,'en');assert.equal(english.rtl,false);
  assert.equal(english.specs.length,0);assert.equal(english.pictures.length,0);
  assert(!('executive' in english));
  assert.equal(english.brand,'Bam Automobile Company');
  assert.deepEqual(chapters(english),['bed','opinions']);
  const item=english.blocks.find(b=>b.kind==='opinions').items[0];
  assert.equal(item.body.match(/^• /gm)?.length,2);
  assert(!/[\u0600-\u06ff]/.test(item.body));
  assert(translations.length>0);
  assert.equal(english.blocks.find(b=>b.section==='bed').label,'Cargo bed dimensions');

  const count=requests.length;
  open();
  assert.equal(get(locale).value,'en');
  choose('zh',['summary']);
  const chinese=await submit();
  assert.equal(chinese.lang,'zh');assert.equal(chinese.brand,'巴姆汽车公司');
  assert.deepEqual(chapters(chinese),['summary']);
  assert.equal(requests.length,count,'Skipped opinions should not trigger a read');
  open();choose('fa',['opinions']);
  const persian=await submit();
  assert.equal(persian.rtl,true);assert(!persian.executive);
  assert.deepEqual(chapters(persian),['opinions']);
  assert.equal(persian.blocks.find(b=>b.kind==='opinions').items[0].body,userNote);

  // Closing the dialog while images are pending must not trigger a late export.
  const waitForImages=api.waitForImages;
  let release;
  api.waitForImages=()=>new Promise(resolve=>{release=resolve});
  open();choose('fa',['summary']);click(create);
  assert(get(create).disabled);
  await until(()=>release);
  click('[data-pdf-cancel]');release();
  await until(()=>!get('[data-dashboard-pdf]').disabled);
  assert.equal(files.length,3);assert.equal(sources.length,3);
  api.waitForImages=waitForImages;

  unavailable=true;
  open();choose('fa',['opinions']);click(create);
  await until(()=>!get('[data-dashboard-pdf]').disabled);
  assert(get(dialog));assert(!get(create).disabled);
  assert.match(get(dialog+' [role=status]').textContent,/نظر/);
  assert.equal(files.length,3,'A failed selected section must not export an incomplete report');
  assert.equal(sources.length,3);
  unavailable=false;
  const retry=await submit();
  assert.deepEqual(chapters(retry),['opinions']);

  // An interrupted translation cannot silently produce a partly translated PDF.
  failTranslation=true;
  const before=files.length;
  open();choose('fa',['notes','records']);click(create);
  await until(()=>!get('[data-dashboard-pdf]').disabled);
  assert(get(dialog));assert(!get(create).disabled);
  assert.match(get(dialog+' [role=status]').textContent,/ترجمه/);
  assert.equal(files.length,before);
  failTranslation=false;click('[data-pdf-cancel]');

  for(const lang of ['fa','zh','en']){
    open();
    const available=all('[data-pdf-section]:not([value=gradeGuide])').map(el=>el.value);
    choose(lang,available);
    const report=await submit();
    assert.equal(report.lang,lang);
    assert.equal(report.gradeGuide,false);
    assert.equal(report.reportLabels.executiveEdition,{
      fa:'گزارش ارزیابی قابلیت رانندگی',en:'Drivability assessment report',zh:'驾驶性能评估报告'
    }[lang]);
    assert(report.specs.length&&!report.executive);
    assert.deepEqual(chapters(report),available.filter(k=>!['specs','vehiclePhoto'].includes(k)).sort());
    const forbidden={fa:/\p{Script=Han}/u,zh:/\p{Script=Arabic}/u,en:/[\p{Script=Arabic}\p{Script=Han}]/u}[lang];
    assert(!forbidden.test(JSON.stringify(report)),'Wrong script in '+lang+' report');
    const text=JSON.stringify(report.blocks);
    assert.equal(text.includes('Brake vibration'),lang==='en');
    assert.equal(text.includes('行驶异响'),lang==='zh');
    assert.equal(text.includes('آزمون اختصاصی'),lang==='fa');
    assert.equal(report.blocks.find(b=>b.kind==='opinions').items[0].body.match(/^• /gm)?.length,2);
    assert(!translations.includes('4WD'));
  }
  // The standard report follows the same chapter order and detail levels in every language.
  const standardChapters=['overview','opinions','equipment','bed','summary','details','points','fuel','routes'];
  const standardParts={
    overview:['performance','distribution','radar','subRadar','axes'],opinions:['all'],
    equipment:['present','required'],bed:['views','alerts','measurements','limits'],
    summary:['leaders','table'],details:['weakness','review','strength','unrated'],
    points:['bandChart','weakness','review','strength'],fuel:['range','docFuel','log'],
    routes:['types','days','mileageChart']
  };
  const checkStandard=()=>{
    assert.equal(get('[data-profile=standard]').getAttribute('aria-pressed'),'true');
    assert.deepEqual(all('[data-pdf-section]:checked').map(i=>i.value),['specs','gradeGuide',...standardChapters]);
    for(const [key,parts] of Object.entries(standardParts)){
      assert.deepEqual(all('#rds-'+key+' [data-part]:checked').map(i=>i.dataset.part),parts,key);
    }
  };
  for(const lang of ['fa','en','zh']){
    click('[data-dashboard-pdf]');
    chooseLanguages(lang);
    checkStandard();
    assert.equal(get('[data-rdx-lang='+lang+']').getAttribute('aria-pressed'),'true');
    assert.equal(get(locale).value,lang);
    const selectedReport=await submit();
    assert.equal(selectedReport.lang,lang);
    assert.equal(selectedReport.gradeGuide,true);
    assert(selectedReport.chapterArt.gradeGuide&&selectedReport.artwork.gradeGuide);
    assert.deepEqual(Array.from(selectedReport.bands,b=>b[3]),['A','B','C','D','E']);
    assert.equal(selectedReport.bands[2][4],{fa:'عبور مشروط',en:'Conditional Pass',zh:'有条件通过'}[lang]);
    assert(!selectedReport.onePage&&!selectedReport.executive);
    assert.deepEqual(Array.from(selectedReport.blocks.filter(b=>b.section),b=>b.section),standardChapters);
    assert(selectedReport.specs.length);
  }
  open();click('[data-profile=standard]');
  checkStandard();
  const standard=await submit();
  assert.equal(standard.gradeGuide,true);
  assert.deepEqual(chapters(standard),standardChapters.slice().sort());
  assert(standard.blocks.some(b=>b.kind==='fuelRange'));
  assert(standard.blocks.some(b=>b.part==='log'));
  assert(standard.blocks.some(b=>b.group==='days'));
  assert(!standard.blocks.some(b=>b.group==='routes'));
  assert(!standard.reportLabels.executiveSummary);
  // An edited preset must keep its guide even when submitted before the new preview is ready.
  click('[data-dashboard-pdf]');
  assert.equal(get(guideField).getAttribute('aria-label'),'رده‌بندی و تفسیر نتیجه');
  click('[data-chapter=specs] button');click('[data-chapter=specs] button');
  click('#rds-routes [data-part=days]');
  click('[data-pdf-section][value=notes]');
  assert(get(guideField).checked);
  const edited=await submit();
  assert(edited.gradeGuide&&edited.specs.length&&chapters(edited).includes('notes'));
  assert(!edited.blocks.some(b=>b.group==='days'));
  click('[data-dashboard-pdf]');click(guideField);
  assert.equal((await submit()).gradeGuide,false);
  open();click('[data-clear]');click(guideField);
  const onlyGuide=await submit();
  assert(onlyGuide.gradeGuide);assert.deepEqual(chapters(onlyGuide),[]);
  open();click('[data-clear]');
  assert(get(create).disabled);
  click('[aria-controls=rds-overview]');
  assert(!get('#rds-overview').hidden);
  click('#rds-overview [data-part=distribution]');
  click('#rds-notes [data-part=dailyNotes]');
  click('#rds-records [data-part=weakness]');
  const custom=await submit();
  assert.equal(custom.gradeGuide,false);
  assert.deepEqual(chapters(custom),['notes','overview','records']);
  assert.equal(custom.blocks.filter(b=>b.svg).length,1);
  assert.equal(custom.blocks.filter(b=>b.kind==='notes').length,1);
  assert(!JSON.stringify(custom.blocks).includes('Brake vibration'));
  open();click('[data-clear]');click('[data-profile=full]');
  assert(all('[data-part]').every(i=>i.checked));
  click('[data-pdf-cancel]');
  // Delay one layout to ensure an obsolete result cannot replace the new page count.
  const engine=w.BAMCO_REPORT_PDF;
  const originalLayout=engine.paginate,originalPreview=engine.preview;
  let lag,previewSource;
  engine.paginate=source=>{
    const entries=source.blocks.filter(b=>b.section);
    if(source.gradeGuide)entries.unshift({section:'gradeGuide',label:'Grade guide'});
    const chapters=entries.map((b,i)=>({id:b.section,index:i+1,page:i+3,title:b.label}));
    const layout={total:chapters.length+2,chapters};
    if(!lag)return new Promise(resolve=>{lag=()=>resolve(layout)});
    return Promise.resolve(layout);
  };
  engine.preview=async(source,layout,page)=>{
    previewSource=source;
    const c=d.createElement('canvas');c.dataset.previewPage=page;return c;
  };
  const pageNumber=()=>Number(get('[data-page-image] canvas')?.dataset.previewPage);
  open();click('[data-clear]');
  assert.equal(get(locale).value,'zh');
  assert.equal(get('[data-page-total]').textContent,'0');
  click('[data-pdf-section][value=summary]');
  await until(()=>lag);
  click('[data-pdf-section][value=fuel]');
  await until(()=>pageNumber()===4);
  lag();await new Promise(r=>setTimeout(r,20));
  assert.equal(get('[data-page-total]').textContent,'4');
  assert(get('[data-page-position]').textContent.includes('4 / 4'));
  assert(get('[data-next]').disabled);
  click('[data-prev]');await until(()=>pageNumber()===3);
  click('[aria-controls=rds-fuel]');await until(()=>pageNumber()===4);
  assert(!get('#rds-fuel').hidden&&get('#rds-summary').hidden);
  click('#rds-fuel [data-part=log]');
  chooseLanguages('zh');
  await until(()=>pageNumber()===4&&previewSource.lang==='zh');
  assert.strictEqual(await submit(),previewSource);
  assert.equal(previewSource.gradeGuide,false);
  click('[data-dashboard-pdf]');
  await until(()=>pageNumber()===3&&previewSource.gradeGuide);
  click('[data-pdf-section][value=notes]');
  click('[data-chapter=gradeGuide] button');
  await until(()=>pageNumber()===3&&chapters(previewSource).includes('notes'));
  assert(get(guideField).checked);
  assert.strictEqual(await submit(),previewSource);
  assert.equal(previewSource.gradeGuide,true);
  // Preview navigation and output selection are independent. All files share one set of options.
  const targetButton='[data-pdf-all-languages]',outputs='[data-pdf-file]';
  click('[data-dashboard-pdf]');
  assert(!get('.rp-language small'));
  assert.equal(get(create).textContent,'دریافت خروجی');
  assert(get('.rp-preview-languages').hidden);
  click(targetButton);checkStandard();
  assert.equal(get(create).textContent,'دریافت خروجی');
  assert(!get('.rp-preview-languages').hidden);
  assert.equal(get(targetButton).getAttribute('aria-pressed'),'true');
  click(targetButton);
  assert(get(create).disabled);
  assert.match(get('footer [role=status]').textContent,/زبان/);
  click(targetButton);click('[data-preview-lang=en]');
  await until(()=>previewSource.lang==='en');
  assert.equal(previewSource.gradeGuide,true);
  assert.equal(get(locale).value,'en');
  assert.equal(all('[data-rdx-lang][aria-pressed=true]').length,3);
  click('[data-chapter=specs] button');
  const countBefore=files.length,opinionReads=requests.length;
  click(create);
  await until(()=>!get('[data-dashboard-pdf]').disabled);
  assert.equal(requests.length,opinionReads+1,'One opinion read per batch');
  assert.equal(files.length,countBefore+3);
  assert.deepEqual(sources.slice(-3).map(s=>s.lang),['fa','en','zh']);
  assert.deepEqual(sources.slice(-3).map(s=>s.gradeGuide),[true,true,true]);
  assert(sources.slice(-3).every(s=>!s.specs.length));
  assert.deepEqual(files.slice(-3).map(f=>f.name.slice(-6)),['FA.pdf','EN.pdf','ZH.pdf']);
  for(const s of sources.slice(-3))assert.deepEqual(chapters(s),standardChapters.slice().sort());
  assert.equal(w.BAMCO_I18N.language,'fa');
  assert.equal(all(outputs).length,3);
  assert.equal(get(create).textContent,'دریافت خروجی');
  const created=sources.length;
  click('[data-preview-lang=fa]');
  click('[data-pdf-file=en]');
  assert.equal(sources.length,created);
  assert.strictEqual(files.at(-1).blob,files[countBefore+1].blob);
  chooseLanguages('en','zh');
  assert.equal(get(create).textContent,'دریافت خروجی');
  assert(!get(outputs));
  assert(get('[data-preview-lang=fa]').hidden);
  click('[data-clear]');click('[data-pdf-section][value=fuel]');
  click(create);
  await until(()=>!get('[data-dashboard-pdf]').disabled);
  assert.equal(files.length,countBefore+6);
  assert.deepEqual(sources.slice(-2).map(s=>s.lang),['en','zh']);
  assert.deepEqual(sources.slice(-2).map(s=>s.gradeGuide),[false,false]);
  for(const s of sources.slice(-2))assert.deepEqual(chapters(s),['fuel']);
  click('[data-pdf-section][value=summary]');
  assert(!get(outputs));
  // Failure or cancellation while rendering a later file must not release a partial batch.
  const render=engine.create,priorBatch=files.length;
  engine.create=async source=>{
    if(source.lang==='zh')throw new Error('test failure');
    return render(source);
  };
  click(create);
  await until(()=>!get('[data-dashboard-pdf]').disabled);
  assert(!get(create).disabled&&!get(outputs));
  assert.equal(files.length,priorBatch);
  assert.match(get('footer [role=status]').textContent,/中文/);
  let resume;
  engine.create=async source=>{
    if(source.lang==='zh')await new Promise(resolve=>{resume=resolve});
    return render(source);
  };
  click(create);await until(()=>resume);
  click('[data-pdf-cancel]');resume();
  await until(()=>!get('[data-dashboard-pdf]').disabled);
  assert.equal(files.length,priorBatch);
  engine.create=render;
  engine.paginate=originalLayout;engine.preview=originalPreview;
  const link='https://example.test/standards/R13',photo='data:image/png;base64,abc';
  const mixed={lang:'en',title:'A5 PRO',pictures:[['پشت',photo]],blocks:[
    {section:'compare',label:'مقایسه',legend:[['خودرو','#ff0000']],rows:[['A5 PRO','۴٫۵']]},
    {svg:'<svg xmlns="http://www.w3.org/2000/svg" aria-label="نمودار"><text>خودرو</text></svg>'},
    {section:'technical',rows:[['آزمایش دوباره\n'+link]]}
  ]};
  const comments=w.BAMCO_COMMENTS,requestsBefore=translations.length;
  comments.installCase(id,[['صدای موتور در دنده ۲','Engine noise in second gear','二挡发动机噪声']]);
  comments.installOpinions(id,[['نظر نمونه','Sample opinion','示例意见']]);
  const localized={lang:'zh',blocks:[{kind:'opinions',items:[{body:'نظر نمونه'}]},
    {rows:[['صدای موتور در دنده 2']]}]};
  await comments.translateReport(localized);
  assert.equal(localized.blocks[0].items[0].body,'示例意见');
  assert.equal(localized.blocks[1].rows[0][0],'二挡发动机噪声');
  assert.equal(comments.reviewed('صدای موتور در دنده ۳','en'),null);
  const bilingual='显示屏信号（Display Signal）';
  comments.installCase(id,[['سیگنال نمایشگر','Display signal',bilingual]]);
  const reviewedReport={lang:'zh',blocks:[{rows:[[bilingual,'12 · '+bilingual,'• '+bilingual]]}]};
  await comments.translateReport(reviewedReport);
  assert.deepEqual(reviewedReport.blocks[0].rows[0],[bilingual,'12 · '+bilingual,'• '+bilingual]);
  assert.equal(translations.length,requestsBefore);
  comments.installCase('different-case',[]);
  assert.equal(comments.reviewed('نظر نمونه','zh'),null);
  await comments.translateReport({lang:'zh',blocks:[{rows:[[bilingual]]}]});
  assert(translations.slice(requestsBefore).includes(bilingual));
  comments.installCase(id,[]);
  assert.equal(comments.reviewed('صدای موتور در دنده ۲','en'),null);
  await w.BAMCO_COMMENTS.translateReport(mixed);
  assert(!/[\p{Script=Arabic}\p{Script=Han}]/u.test(JSON.stringify(mixed)));
  assert.equal(mixed.pictures[0][1],photo);
  assert.equal(mixed.title,'A5 PRO');
  assert.deepEqual(mixed.blocks[0].rows[0],['A5 PRO','4.5']);
  assert(mixed.blocks[2].rows[0][0].endsWith(link));
  assert(!translations.some(s=>s.includes('<svg')||s.includes(link)||s.includes(photo)));
  assert.equal(JSON.stringify(api.snapshot()),baseline);
  const Excel=require('exceljs');
  Object.assign(w,{TextEncoder,TextDecoder});
  const previousFiles=files.length;
  click('[data-dashboard-excel]');
  assert(get('[data-dashboard-excel]').disabled);
  for(let n=0;n<600&&get('[data-dashboard-excel]').disabled;n++)await new Promise(r=>setTimeout(r,25));
  assert(!get('[data-dashboard-excel]').disabled);
  assert.equal(files.length,previousFiles+1);
  const xlsx=files.at(-1),book=new Excel.Workbook();
  assert.match(xlsx.name,/گزارش|نمرات/);
  assert.match(xlsx.name,/\.xlsx$/);
  assert.match(xlsx.mime,/spreadsheetml.sheet/);
  await book.xlsx.load(Buffer.from(xlsx.blob));
  assert.equal(book.worksheets.length,5);
  assert.equal(book.worksheets[4].getCell('C3').result,1);
  assert.equal(book.worksheets[4].getCell('C4').result,0);
  assert.equal(book.worksheets[0].lastRow.getCell('J').value,w.BAMCO_DASHBOARD.model().final);
  assert.equal(book.worksheets[0].getCell('A1').value,'شاخص');
  assert.equal(book.worksheets[2].getCell('C1').value,'آزمون');
  assert.equal(JSON.stringify(api.snapshot()),baseline);
  // The evaluator saves after the preview has been paginated.
  engine.paginate=async()=>({total:1,chapters:[]});
  engine.preview=async source=>{previewSource=source;return d.createElement('canvas')};
  previewSource=null;
  open();choose('fa',['points','fuel','records']);
  await until(()=>previewSource);
  const old=previewSource,day=row.snapshot.missions['drive:1'];
  row.snapshot.missions['results:general']={photos:{cover:photo}};
  day.customTests[0].score=3;
  day.endKm=180;day.fuelLiters=8;day.refueled=true;
  row.revision++;
  const fresh=await submit();
  assert(fresh!==old);
  assert.equal(fresh.rawScore,30);
  assert.equal(w.BAMCO_DASHBOARD.model().final,30);
  assert.equal(w.BAMCO_DASHBOARD.pointBands().weakness.length,1);
  assert(fresh.blocks.some(b=>b.band==='weakness'&&b.criteria&&b.rows.some(r=>r[2]==='۳'&&r[3]==='۱')));
  assert.equal(fresh.blocks.find(b=>b.kind==='bandChart').groups.find(g=>g.key==='weakness').count,1);
  assert(fresh.blocks.some(b=>b.kind==='metrics'&&b.rows[0].join('|')==='۸۰|۱|۸|۱۰'));
  assert(fresh.blocks.some(b=>b.rows?.some(r=>r[5]==='۳'&&r[6]==='۸۰')));
  // The cover group leads the list, but is not part of the chapter order.
  click('[data-dashboard-pdf]');
  assert.deepEqual(all('.rds-nav [data-chapter]').slice(0,4).map(el=>el.dataset.chapter),
    ['vehiclePhoto','specs','gradeGuide','overview']);
  const withCover=await submit();
  assert.equal(withCover.pictures[0][1],photo);
  assert(withCover.specs.length&&withCover.gradeGuide);
  assert.equal(withCover.blocks.find(b=>b.section).section,'overview');
  day.customTests[0].score=7;row.revision++;
  const beforeExcel=files.length;
  click('[data-dashboard-excel]');
  await until(()=>files.length>beforeExcel);
  const newerBook=new Excel.Workbook();
  await newerBook.xlsx.load(Buffer.from(files.at(-1).blob));
  assert.equal(newerBook.worksheets[0].lastRow.getCell('J').value,70);
  assert.equal(newerBook.worksheets[4].getCell('C3').result,1);
  assert.equal(newerBook.worksheets[4].getCell('C4').result,0);
  assert.equal(w.BAMCO_DASHBOARD.pointBands().weakness.length,0);
  // A new save while the PDF is being rendered must never release the old file.
  const generated=engine.create,prior=files.length;
  engine.create=async source=>{
    const pdf=await generated(source);
    day.customTests[0].score=8;row.revision++;
    return pdf;
  };
  open();choose('fa',['summary']);click(create);
  await until(()=>!get(create)?.disabled);
  assert(get(dialog));assert.equal(files.length,prior);
  assert.equal(w.BAMCO_DASHBOARD.model().final,80);
  engine.create=generated;
  offline=true;click(create);
  await until(()=>!get(create)?.disabled);
  assert(get(dialog));assert.equal(files.length,prior);
  offline=false;
  assert.equal((await submit()).rawScore,80);
  // A new revision during the last render invalidates the entire batch.
  const beforeChange=files.length;
  open();choose('fa',['summary']);click(targetButton);
  engine.create=async source=>{
    const pdf=await generated(source);
    if(source.lang==='zh')row.revision++;
    return pdf;
  };
  click(create);
  await until(()=>!get('[data-dashboard-pdf]').disabled);
  assert.equal(files.length,beforeChange);
  assert(get(dialog)&&!get(outputs));
  assert.match(get('footer [role=status]').textContent,/پرونده/);
  click('[data-pdf-cancel]');
  engine.create=generated;
  assert(requests.every(action=>['open','opinions'].includes(action)));
  assert.deepEqual(errors,[]);
  w.close();
  console.log('PASS report options: expert tab, selection, cancellation, all chapters in three languages, bullet translation, failed reads and translation retries and unchanged case.');
})().catch(error=>{console.error(error);process.exit(1)});
