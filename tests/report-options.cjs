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
    snapshot:{setupComplete:true,records:{},missions:{'equipment:general':{F001:'present'}},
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
  w.fetch=async(url,options)=>{
    if(String(url).includes('assessment-comment-translation')){
      const {lang,texts}=JSON.parse(options.body);
      translations.push(...texts);
      return {ok:true,json:async()=>({translations:texts.map((s,i)=>lang==='en'?'Translation '+i:'模拟翻译')})};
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
  let unavailable=false;
  w.BAMCO_PORTAL.rpc=async(name,args)=>{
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
  await until(()=>get('[data-expert-entry] li'));
  click('[data-report-tab=opinions]');
  await until(()=>get('[data-expert-entry] li'));
  assert.equal(all('[data-expert-entry] li').length,2);
  assert(!get('#assessmentDashboard [data-expert-edit]'));
  assert(get('#expertOpinion').hidden&&get('#caseProgress').hidden);
  click('[data-report-tab=summaryNav]');

  const dialog='.rd-report-options[open]',locale='#rdReportLanguage',create='[data-pdf-create]';
  const open=()=>{click('[data-dashboard-pdf]');assert(get(dialog))};
  const choose=(lang,sections)=>{
    get(locale).value=lang;get(locale).dispatchEvent(new w.Event('change',{bubbles:true}));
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
  assert.deepEqual(all(locale+' option').map(el=>el.value).sort(),['en','fa','zh']);
  for(const key of ['executive','bed','opinions','notes','summary','records'])
    assert(get('[data-pdf-section][value="'+key+'"]').checked,key);
  click('[data-pdf-toggle]');
  assert(get(create).disabled);click(create);
  assert.equal(sources.length,0);
  click('[data-pdf-section][value="specs"]');
  assert(get(create).disabled,'Cover fields alone are not report chapters');
  click('[data-pdf-toggle]');assert(!get(create).disabled);
  click('[data-pdf-cancel]');assert(!get(dialog));assert.equal(sources.length,0);

  open();choose('en',['opinions','bed']);
  const english=await submit();
  assert.equal(english.lang,'en');assert.equal(english.rtl,false);
  assert.equal(english.specs.length,0);assert.equal(english.pictures.length,0);
  assert.equal(english.executive,null);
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
  assert.deepEqual(all('[data-pdf-section]:checked').map(el=>el.value).sort(),['bed','opinions']);
  choose('zh',['summary']);
  const chinese=await submit();
  assert.equal(chinese.lang,'zh');assert.equal(chinese.brand,'巴姆汽车公司');
  assert.deepEqual(chapters(chinese),['summary']);
  assert.equal(requests.length,count,'Skipped opinions should not trigger a read');
  open();choose('fa',['opinions','executive']);
  const persian=await submit();
  assert.equal(persian.rtl,true);assert(persian.executive);
  assert.deepEqual(chapters(persian),['opinions']);
  assert.equal(persian.blocks.find(b=>b.kind==='opinions').items[0].body,userNote);

  // Closing the dialog while images are pending must not trigger a late export.
  const waitForImages=api.waitForImages;
  let release;
  api.waitForImages=()=>new Promise(resolve=>{release=resolve});
  open();choose('fa',['summary']);click(create);
  assert(get(create).disabled);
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
  assert.equal(JSON.stringify(api.snapshot()),baseline);
  assert(requests.every(action=>['open','opinions'].includes(action)));
  assert.deepEqual(errors,[]);
  w.close();
  console.log('PASS report options: expert tab, selection, cancellation, independent languages, bullet translation, failed reads and unchanged case.');
})().catch(error=>{console.error(error);process.exit(1)});
