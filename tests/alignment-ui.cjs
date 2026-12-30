const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = file => fs.readFileSync(file, 'utf8');
const caseId = '11111111-1111-4111-a111-111111111111';
const opinion = 'تعویض دنده بسیار نرم بود <em>آزمایشی</em>';
const reason = 'ناسازگاری با نمره ثبت شده <strong id="unsafe">نمونه</strong>';
const entry = {id:'33333333-3333-4333-a333-333333333333',revision:1,author:'PRIVATE-AUTHOR',body:opinion,created_at:'2026-09-10T12:00:00Z'};
const other = {...entry,id:'other',body:'نظر دیگر',author:'PRIVATE-OTHER'};
const technicalReview = {at:entry.created_at,language:'fa',prompt:'Saved prompt',report:{suggestions:[]}};
const settings = snapshot => snapshot.missions['results:general'];
const panel = '[data-alignment-panel]';
const run = '[data-alignment-run]';
const exportReview = '[data-review-excel=alignment]';
const finding = panel+' [data-verdict=conflict]';
const tick = () => new Promise(resolve => setTimeout(resolve,5));
async function until(test) {
  for (let i=0;i<300;i++) {
    if (test()) return;
    await tick();
  }
  assert.fail('Timed out waiting for '+test);
}

async function open({score=3,opinions=[entry],ref='T1.1',multi=false,snapshot,history=false,failSave=false,proposals,bankRows=[],admin=false,approvalError,phaseCount=4,proposalReady}={}) {
  const w = new JSDOM(read('case.html'), {
    url:'https://example.test/case.html?id='+caseId+(history?'&from=history':''),runScripts:'outside-only',
    pretendToBeVisual:true,virtualConsole:new VirtualConsole()
  }).window;
  const d=w.document, find=s=>d.querySelector(s), calls=[],saves=[],approvals=[],unexpected=[];
  const row = {id:caseId,title:'PRIVATE-CASE',assessment_type:'drive',status:history?'completed':'active',revision:1,
    snapshot:snapshot?structuredClone(snapshot):{setupComplete:true,missions:{'drive:7':{driver:'PRIVATE-DRIVER'},'results:general':{technicalReview}},
      records:{'drive:7:CR-0457':{score,photo:'data:image/jpeg;base64,QQ==',note:'ثبت آزمون'}}}};
  if(multi)Object.assign(row.snapshot.records,{
    'drive:1:CR-0457':{score:9},'drive:4:CR-0457':{score:5},'drive:3:CR-0447':{score:6},
    'drive:3:CR-0444':{score:1} // A manual-only observation must not reach this automatic case's evidence.
  });
  Object.assign(w,{structuredClone,TextEncoder,AbortSignal,scrollTo(){}});
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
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
  let respond;
  w.fetch=async(url,request)=>{
    if(String(url).includes('release.json'))return Response.json(JSON.parse(read('release.json')));
    if(!String(url).endsWith('/functions/v1/expert-alignment')){
      unexpected.push(String(url));return Response.json({},{status:404});
    }
    calls.push(request);
    const status=await new Promise(resolve=>{respond=resolve});
    if(typeof status==='object')return Response.json(status,{status:status.ok?200:502});
    if(status===502)return Response.json({error:'invalid_model_response',reason:'citation'},{status});
    if(status!==200)return Response.json({ok:false,error:'analysis_failed'},{status});
    if(multi){
      const ids=JSON.parse(request.body).evidence.tests;
      const main=ids.find(t=>t.observations.length===3).id;
      const other=ids.find(t=>t.id!==main).id;
      return Response.json({ok:true,report:{claims:[
        {quote:'تعویض دنده',verdict:'partial',reason,question:'کدام دنده؟',
         supports:[main+'.1'],opposes:[main+'.3',other+'.1']},
        {quote:'آزمایشی',verdict:'insufficient',reason:'نیاز به آزمون',question:'کدام روز؟',supports:[],opposes:[]}
      ],omissions:[]}});
    }
    return Response.json({ok:true,report:{claims:[{
      quote:JSON.parse(request.body).opinion,verdict:'conflict',reason,question:'این ارزیابی به کدام شرایط مربوط است؟',
      supports:[],opposes:[ref]
    }],omissions:[],...(proposals?{proposals,missingQuestions:[]}: {})}});
  };
  require('./portal-fixture.cjs')(w,[history?'history':'active','results']);
  if(admin)w.BAMCO_PORTAL.user.admin=true;
  const rpc=w.BAMCO_PORTAL.rpc;
  w.BAMCO_PORTAL.token=async()=>'synthetic-jwt';
  let reads=0;
  w.BAMCO_PORTAL.rpc=async(name,payload)=>{
    if(name==='bamco_question_bank'){
      if(payload.operation!=='list')unexpected.push('A proposal cannot write directly to the bank');
      return {data:structuredClone(bankRows)};
    }
    if(name==='bamco_assessment'&&payload.operation==='open')return {data:structuredClone(row)};
    if(name==='bamco_assessment'&&payload.operation==='save'){
      const {id,revision,snapshot}=payload.args;
      if(history||id!==caseId||revision!==row.revision)unexpected.push('Invalid case save');
      if(failSave){failSave=false;return {error:{message:'Offline'}}}
      row.snapshot=structuredClone(snapshot);
      saves.push(row.snapshot);
      return {data:{revision:++row.revision,updated_at:new Date().toISOString()}};
    }
    if(name==='bamco_alignment_proposals'){
      if(proposalReady)await proposalReady;
      const bank=(proposals||[]).filter(p=>p.questionId).map(p=>({id:p.questionId,version:p.questionVersion,...p}));
      for(const {id,definition:d} of bankRows)if(payload.question_ids.includes(id)){
        bank.push({id,title:d.name,criterion:d.cat,subcriterion:d.sub,roadIds:d.routeIds,version:'current',
          options:d.days.map(day=>({day,existing:true}))});
      }
      return {data:{active:!history,canApprove:admin&&!history,section:'drive',phaseCount,vehicle:{cls:'M1',body:'Sedan',power:'ICE',gear:'Automatic',drive:'FWD'},days:proposals?.[0]?.days||[],bank}};
    }
    if(name==='bamco_alignment_approve'){
      approvals.push(structuredClone(payload.args));
      if(approvalError){const error=approvalError;approvalError=null;return {data:{error}}}
      const a=payload.args;assert.equal(a.revision,row.revision);assert.equal(a.confirmed,true);
      if(a.newQuestion){
        assert(!a.questionId);assert(!a.questionVersion);
        const id='QB-'+w.crypto.randomUUID();
        const bankRow={id,revision:1,definition:{...a.newQuestion,scope:['drive'],freq:'حین حرکت',days:a.days,active:true,approved:false,alignmentOnly:true}};
        bankRows.push(structuredClone(bankRow));
        const alignment=row.snapshot.missions['alignment:general']??={assignments:[]};
        alignment.assignments.push(...a.days.map(day=>({id,day,section:'drive',proposalSource:a.proposalSource})));row.revision++;
        return {data:{ok:true,case:structuredClone(row),bankRow}};
      }
      assert.equal(a.questionId,'CR-0002');
      for(const field of ['day','score','comment','performed'])assert(!Object.hasOwn(a,field));
      const alignment=row.snapshot.missions['alignment:general']??={assignments:[]};
      alignment.assignments.push(...a.days.map(day=>({id:a.questionId,day,section:'drive',key:'drive:'+day+':'+a.questionId})));row.revision++;
      return {data:{ok:true,case:structuredClone(row)}};
    }
    if(name==='bamco_assessment_revision')return {data:{revision:row.revision,status:row.status}};
    if(name==='bamco_expert_opinions'&&payload.operation==='list'&&payload.args.id===caseId){
      reads++;return {data:structuredClone(opinions)};
    }
    if(['bamco_assessment','bamco_expert_opinions'].includes(name))unexpected.push(payload.operation);
    return rpc(name,payload);
  };
  for(const script of [...d.scripts])if(script.id!=='portal-runtime')w.eval(script.textContent);
  await until(()=>!find('#caseView').hidden);
  find('[data-module-dashboard]').click();
  const tab=key=>find('[data-report-tab="'+key+'"]').click();
  await until(()=>find('[data-report-tab=alignment]'));
  tab('alignment');
  await until(()=>find(panel)&&reads>0);
  await tick();
  assert.equal(calls.length,0,'Opening the dashboard or tab must not send data to AI');
  assert.equal(saves.length,0,'Opening the dashboard must not save the case');
  function choose(index){
    const select=find(panel+' select');
    select.selectedIndex=index;
    select.dispatchEvent(new w.Event('change',{bubbles:true}));
  }
  return {find,calls,saves,approvals,tab,choose,w,row,respond:(status=200)=>respond(status),close(){
    w.close();assert.deepEqual(unexpected,[],'Unexpected request or case mutation');
  }};
}

(async()=>{
  let first,both;
  const qa=await open();
  try{
    const {find,calls,tab}=qa;
    await until(()=>find(run)&&!find(run).disabled);
    assert(!find(panel).textContent.includes(opinion));
    const prompt=read('supabase/functions/expert-alignment/prompt.ts').split('`')[1];
    const preview=find(panel+' .rd-studio textarea');
    assert(preview.readOnly);
    assert.equal(preview.value,prompt);
    assert.match(preview.value,/«نظر نهایی ارزیاب»/);
    assert(find('[data-report-tab=alignment]').textContent.includes('تطبیق نظر ارزیاب با نمرات'));
    assert(!find(panel+' .rd-prompt-hint'));
    assert(find(panel+' .rd-studio use[href="#rd-art-technical"]'));
    assert.equal(find(panel+' .rd-studio dl').children.length,3);
    assert.equal(find(panel+' [data-alignment-run]').textContent,'تحلیل');
    assert(!find(panel+' .ea-scope'));
    assert(!find(panel+' .ea-preview')&&!find(panel+' .ea-input'));
    assert(!find(panel).textContent.includes('مشاهده نظر ارزیاب'));
    assert.equal(find(panel+' .report-actions').querySelectorAll('button').length,1);
    assert(!find(panel+' em'));
    assert(!find(exportReview));
    find(run).click();
    await until(()=>calls.length===1);
    find(run)?.click();
    await tick();
    assert.equal(calls.length,1,'Duplicate requests during pending review');
    const req=calls[0], body=JSON.parse(req.body);
    assert.equal(req.method,'POST');
    assert.equal(new Headers(req.headers).get('authorization'),'Bearer synthetic-jwt');
    assert.equal(body.caseId,caseId);
    assert.equal(body.language,'fa');
    assert.equal(body.opinion,opinion);
    assert.equal(body.evidence.mode,'drive');
    assert.equal(body.evidence.tests.length,1);
    assert.equal(body.evidence.tests[0].observations[0].day,7);
    assert.equal(body.evidence.tests[0].observations[0].score,3);
    assert.doesNotMatch(req.body,/PRIVATE-|CR-0457|data:image|fixture@example|synthetic-jwt|"prompt"/);
    qa.respond();
    const result=()=>find(finding);
    await until(()=>qa.saves.length&&result()?.textContent.includes(reason)&&!find(run).disabled);
    assert.equal(qa.saves.length,1);
    first=qa.saves[0];
    assert.deepEqual(settings(first).technicalReview,technicalReview);
    assert.equal(Object.keys(settings(first).alignmentReviews).length,1);
    assert(find('.ea-reviewed-at')?.textContent.trim());
    assert.equal(find(exportReview).textContent,'');assert.equal(find(exportReview).getAttribute('aria-label'),'خروجی اکسل');assert(find(exportReview+' svg'));
    assert(!find('.ea-stale'));
    assert(!find('#unsafe'),'Model output may not inject markup');
    assert.match(result().textContent,/[۷7]/);
    assert.match(result().textContent,/[۳3]/);
    assert(!result().textContent.includes('T1.1'));
    // PDF export must follow the sidebar, without triggering a new model call.
    const options={opinions:[entry,other],alignmentPrompt:prompt};
    const sections=['overview','opinions','alignment','equipment','summary','details','trends','points','notes','technical','compare','fuel','routes'];
    find('[data-dashboard-pdf]').click();
    find('[data-profile=full]').click();
    const fields=[...qa.w.document.querySelectorAll('[data-pdf-section]')].filter(e=>e.checked).map(e=>e.value);
    assert.deepEqual(fields.slice(0,sections.length+1),['specs',...sections]);
    find('[data-pdf-cancel]').click();
    for(const locale of ['fa','en','zh']){
     const data=qa.w.BAMCO_I18N.withLanguage(locale,()=>qa.w.BAMCO_DASHBOARD.pdfData(options));
     assert.deepEqual(Array.from(data.blocks.filter(b=>b.section),b=>b.section).slice(0,sections.length),sections);
     assert(data.blocks.some(b=>b.svg?.includes('data-report-chart="trend"')));
     assert(data.blocks.some(b=>b.svg?.includes('weighted-subcriteria-')));
     const alignment=qa.w.BAMCO_DASHBOARD.pdfData({...options,sections:new Set(['alignment'])});
     assert.equal(alignment.blocks.filter(b=>b.section).length,1);
     const contents=JSON.stringify(alignment.blocks);
     assert(contents.includes(reason.split('=')[0])&&contents.includes(other.author));
     assert(!contents.includes('T1.1')&&!contents.includes(entry.id)&&!contents.includes('synthetic-jwt'));
    }
    const limited=qa.w.BAMCO_DASHBOARD.pdfData({...options,sections:new Set(['details'])});
    assert(!JSON.stringify(limited.blocks).includes(reason.split('=')[0]));
    assert(!limited.blocks.some(b=>b.svg));
    assert.equal(calls.length,1);
    tab('technical');
    assert(!find(panel));
    tab('alignment');
    await until(()=>find(run)&&!find(run).disabled);
    assert(result()?.textContent.includes(reason));
    assert.equal(calls.length,1,'Navigating between sections must not start another review');
    assert.equal(qa.saves.length,1);
  }finally{qa.close()}

  // Only the confirmed case snapshot crosses into each new browser session.
  const second=await open({snapshot:first,opinions:[entry,other]});
  try{
    const {find,calls,saves}=second;
    await until(()=>find(finding)&&!find(run).disabled);
    assert(find(finding).textContent.includes(opinion));
    assert(find(exportReview));
    assert(!find('#unsafe')&&!find(finding+' em'));
    assert(!find('.ea-stale'));
    assert.equal(calls.length,0);
    second.choose(1);
    assert(!find(exportReview));
    assert(!find(finding),'The other opinion has not been analysed yet');
    assert.equal(saves.length,0);
    find(run).click();
    await until(()=>calls.length===1);
    assert.equal(JSON.parse(calls[0].body).opinion,other.body);
    second.respond();
    await until(()=>saves.length&&find(finding)?.textContent.includes(other.body)&&!find(run).disabled);
    assert.equal(saves.length,1);
    both=saves[0];
    assert.deepEqual(settings(both).technicalReview,technicalReview);
    assert.equal(Object.keys(settings(both).alignmentReviews).length,2);
  }finally{second.close()}

  const reopened=await open({snapshot:both,opinions:[entry,other]});
  try{
    const {find,calls,saves}=reopened;
    await until(()=>find(finding)&&!find(run).disabled);
    assert.equal(find(panel+' select').selectedIndex,1,'Default to the most recently reviewed opinion');
    assert(find(finding).textContent.includes(other.body));
    reopened.choose(0);
    assert(find(finding).textContent.includes(opinion));
    assert(find(exportReview));
    assert.equal(calls.length,0);
    assert.equal(saves.length,0);
    find(run).click();
    await until(()=>calls.length===1);
    reopened.respond(503);
    await until(()=>!find(run).disabled);
    assert(find(finding)?.textContent.includes(opinion),'A failed rerun must preserve the previous review');
    assert.equal(saves.length,0);
  }finally{reopened.close()}

  // Retrieving saved work must not depend on the current interface language.
  const languageCopy=structuredClone(first);
  const known=settings(languageCopy).alignmentReviews;
  const key=Object.keys(known)[0];
  known[key.replace(':fa:',':en:')]=known[key];delete known[key];
  const localized=await open({snapshot:languageCopy});
  try{
    await until(()=>localized.find(finding));
    assert(localized.find(exportReview));
    localized.tab('technical');localized.tab('alignment');
    assert(localized.find(finding),'Render the verified result before the prompt reload finishes');
    assert.equal(localized.calls.length,0);
  }finally{localized.close()}

  const background=await open();
  try{
    await until(()=>background.find(run)&&!background.find(run).disabled);
    background.find(run).click();await until(()=>background.calls.length===1);
    background.tab('technical');
    background.respond();await until(()=>background.saves.length===1);
    assert(settings(background.saves[0]).alignmentReviews);
    background.tab('alignment');await until(()=>background.find(finding));
    assert.equal(background.calls.length,1);
  }finally{background.close()}

  // Claims stay compact until opened; each evidence heading remains linked and readable.
  const longer=structuredClone(first);
  const report=Object.values(settings(longer).alignmentReviews)[0].report;
  const claim=report.claims[0];
  report.claims=Array.from({length:5},(_,i)=>({...claim,quote:'گزاره '+(i+1)}));
  const expanded=await open({snapshot:longer});
  try{
    const {find,calls,saves}=expanded;
    await until(()=>find('.ea-list')?.children.length===5);
    const list=find('.ea-list');
    const proofs=list.querySelectorAll('section.ea-proof');
    assert.equal(proofs.length,5);
    assert.equal(list.querySelectorAll('details.ea-claim').length,5);
    assert.equal(list.querySelectorAll('details[open]').length,0);
    list.querySelector('details').open=true;
    assert(list.querySelector('details').open);
    assert.equal(new Set([...proofs].map(p=>p.getAttribute('aria-labelledby'))).size,5);
    for(const proof of proofs){
      const heading=proof.querySelector('h4.ea-proof-title');
      assert.equal(heading.id,proof.getAttribute('aria-labelledby'));
      assert.match(heading.textContent,/شواهد آزمون‌ها/);
      heading.click();
      assert(!proof.querySelector('.ea-chip').closest('[hidden]'));
    }
    find('.ea-counts .ea-conflict').click();
    find('.ea-reset').click();
    for(const proof of proofs)assert(!proof.querySelector('.ea-chip').closest('[hidden]'));
    assert.equal(calls.length+saves.length,0);
  }finally{expanded.close()}

  const edited=await open({snapshot:first,opinions:[{...entry,body:'نظر ویرایش شده'}]});
  try{
    await until(()=>edited.find(run)&&!edited.find(run).disabled);
    assert(edited.find('.ea-results'),'Keep the last verified result after an edit');
    assert(edited.find('.ea-stale').textContent.includes('متن قبلی'));
    assert(edited.find(finding).textContent.includes(opinion));
    assert(!edited.find('[data-proposal-approve]'));
    assert.equal(edited.calls.length,0);
    assert.equal(edited.saves.length,0);
  }finally{edited.close()}

  // Read a previously saved analysis with raw IDs, without calling the model
  // or rewriting the opinion, its linked observations or the saved review.
  const legacy=structuredClone(first);
  const old=Object.values(settings(legacy).alignmentReviews)[0];
  const oldTest=old.tests[0];
  oldTest.title='سرمایش کابین';
  oldTest.citations[0][1].note='روز 7، سرعت 50، تست T1.1';
  const original=old.report.claims[0];
  original.quote='سرمایش در ۳ روز و 2 مسیر';
  original.reason='میانگین T1 برابر 7.9444 است.';
  original.question='دمای T۱٫۱ در روز ٧ زیر 30 بود؟';
  old.report.omissions=[{reason:'آزمون T1 با نمره 3',refs:['T1.1']}];
  old.report.proposals=[];
  old.report.missingQuestions=[{quote:'بند قدیمی'}];
  const restored=await open({snapshot:legacy});
  try{
    await until(()=>restored.find(finding)&&!restored.find(run).disabled);
    const {find,calls,saves}=restored;
    assert.equal(find('.ea-reason').textContent,'میانگین «سرمایش کابین» برابر ۷٫۹۴۴۴ است.');
    assert.match(find('.ea-question').textContent,/روز ۷ زیر ۳۰/);
    assert.match(find('.ea-notes').textContent,/سرعت ۵۰/);
    assert.match(find('.ea-omission').textContent,/نمره ۳/);
    assert(!find('.ea-unmatched'));
    assert.doesNotMatch(find('.ea-proposals').textContent,/نیاز به تحلیل مجدد|بند قدیمی/);
    assert.match(find('.ea-heading').textContent,/۲ مسیر/);
    assert.doesNotMatch(find('[data-alignment-output]').textContent,/[0-9٠-٩]|CR-|T[۰-۹]/u);
    assert(!find('.ea-stale'));
    assert.equal(calls.length+saves.length,0);
  }finally{restored.close()}

  const subset=structuredClone(first);
  const review=Object.values(settings(subset).alignmentReviews)[0];
  const savedClaim=review.report.claims[0];
  savedClaim.verdict='aligned';savedClaim.supports=savedClaim.opposes;savedClaim.opposes=[];
  review.report.issues={claims:true,omissions:true};
  const partial=await open({snapshot:subset});
  try{
    await until(()=>partial.find(exportReview)&&!partial.find(run).disabled);
    assert.match(partial.find('.ea-verification').textContent,/شواهد.*ضعف/);
    assert(!partial.find('.ea-results').textContent.includes('همهٔ موارد با نمرات منطبق‌اند'));
    partial.find(run).click();
    await until(()=>partial.calls.length===1);
    partial.respond(502);
    await until(()=>!partial.find(run).disabled);
    assert.match(partial.find('.ea-status').textContent,/ارجاع/);
    assert(partial.find(exportReview),'failed analysis must not remove last valid download');
    assert.equal(partial.saves.length,0);
  }finally{partial.close()}

  const rescored=structuredClone(first);
  rescored.records['drive:7:CR-0457'].score=9;
  const stale=await open({snapshot:rescored});
  try{
    await until(()=>stale.find(finding)&&!stale.find(run).disabled);
    assert(stale.find('.ea-stale')?.textContent.trim());
    assert.match(stale.find(finding+' .ea-chip b').textContent,/^[۳3]$/,'Keep the score originally cited');
    assert.equal(stale.calls.length,0);
    assert.equal(stale.saves.length,0);
  }finally{stale.close()}

  const archived=await open({snapshot:rescored,history:true});
  try{
    const {find,calls,saves}=archived;
    await until(()=>find(finding)&&!find(run).disabled);
    assert.equal(calls.length,0);
    find(run).click();
    await until(()=>calls.length===1);
    archived.respond();
    await until(()=>!find(run).disabled);
    assert.match(find(finding+' .ea-chip b').textContent,/^[۹9]$/);
    assert.equal(saves.length,0,'Read-only history may review in memory only');
  }finally{archived.close()}

  const many=await open({multi:true,failSave:true});
  try{
    const {find,calls}=many;
    await until(()=>find(run)&&!find(run).disabled);
    find(run).click();
    await until(()=>calls.length===1);
    const evidence=JSON.parse(calls[0].body).evidence.tests;
    assert.equal(evidence.length,2);
    assert.deepEqual(evidence.flatMap(t=>t.observations.map(o=>o.score)).sort(),[3,5,6,9]);
    many.respond();
    await until(()=>find('[data-retry-save]')&&find('[data-verdict=partial]'));
    assert.equal(many.saves.length,0);
    find('[data-retry-save]').click();
    await until(()=>many.saves.length&&find('[data-verdict=partial]')&&!find('[data-retry-save]'));
    assert.equal(Object.keys(settings(many.saves[0]).alignmentReviews).length,1);
    assert.equal(calls.length,1,'Retry saving a review without calling AI again');
    const card=find('[data-verdict=partial]');
    assert.equal(card.querySelectorAll('.ea-test').length,2);
    assert.equal(card.querySelector('.ea-proof-title span').textContent,'۲ آزمون');
    assert(!find('[data-verdict=insufficient] .ea-proof'),'Do not show an empty evidence box');
    assert.equal(card.querySelectorAll('.ea-line').length,3);
    const metrics=card.querySelector('.ea-stats');
    assert.match(metrics.textContent,/میانگین ۶/,'Only the two cited scores 3 and 9 belong to this claim');
    assert.equal(card.querySelectorAll('.ea-chip').length,3);
    const filter=find('.ea-counts .ea-insufficient');
    filter.click();
    assert(card.hidden&&!find('[data-verdict=insufficient]').hidden);
    assert.equal(filter.getAttribute('aria-pressed'),'true');
    find('.ea-reset').click();
    assert(!card.hidden);
    assert.equal(filter.getAttribute('aria-pressed'),'false');
    assert.equal(calls.length,1);
  }finally{many.close()}

  const bad=await open({ref:'T9.80'});
  try{
    await until(()=>bad.find(run)&&!bad.find(run).disabled);
    bad.find(run).click();
    await until(()=>bad.calls.length===1);
    bad.respond();
    await until(()=>bad.find(run)&&!bad.find(run).disabled);
    assert(!bad.find(panel).textContent.includes(reason),'An invalid citation must not appear as a finding');
    assert.equal(bad.saves.length,0);
  }finally{bad.close()}

  const entries=[entry,other];
  const changed=await open({opinions:entries});
  try{
    await until(()=>changed.find(panel+' select')&&!changed.find(run).disabled);
    assert.equal(changed.find(panel+' select').options.length,2);
    changed.choose(1);
    assert(!changed.find(panel).textContent.includes(other.body));
    assert(!changed.find(panel+' .ea-preview'));
    assert.equal(changed.calls.length,0);
    changed.find(run).click();
    await until(()=>changed.calls.length===1);
    const payload=JSON.parse(changed.calls[0].body);
    assert.equal(payload.opinion,other.body);
    assert(!changed.calls[0].body.includes(opinion));
    entries[1]={...other,body:'نظر ویرایش شده'};
    changed.respond();
    await until(()=>changed.find(run)&&!changed.find(run).disabled);
    assert(!changed.find(panel).textContent.includes(reason),'Superseded opinion must not receive a result');
    assert(!changed.find(panel).textContent.includes(other.body));
    assert.equal(changed.saves.length,0);
  }finally{changed.close()}

  for(const input of [{opinions:[]}]){
    const empty=await open(input);
    try{
      assert(!empty.find(run)||empty.find(run).disabled);
      empty.find(run)?.click();
      await tick();
      assert.equal(empty.calls.length,0);
    }finally{empty.close()}
  }
  const unrated=await open({score:null});
  try{
    await until(()=>unrated.find(run)&&!unrated.find(run).disabled);
    unrated.find(run).click();await until(()=>unrated.calls.length===1);
    assert.equal(JSON.parse(unrated.calls[0].body).completion,true,'Unrated opinions may request bank suggestions');
  }finally{unrated.close()}
  const proposals=[{questionId:'CR-0002',questionVersion:'fresh',title:'قرار داشتن سطح مایع ترمز در محدوده مجاز',criterion:'ایمنی',subcriterion:'مدار هیدرولیک ترمز',
   quote:'سطح مایع ترمز پایین است.',profile:'خودرو روی سطح صاف و خاموش باشد. سطح مایع در مخزن بررسی شود.',method:'سطح مایع نسبت به نشانه‌های حداقل و حداکثر.',roadIds:['urban'],
   // Legacy AI fields must not be shown, submitted or exported.
   score:3,comment:'LEGACY AI COMMENT',reason:'LEGACY AI REASON',dayReason:'LEGACY DAY REASON',
   options:[{day:1,existing:false},{day:2,existing:false},{day:3,existing:true}],days:[{day:1,route:'داخل تهران'},{day:2,route:'داخل تهران'},{day:3,route:'داخل تهران'}]}];
  const draft={cat:'ایمنی',sub:'سلامت مدار هیدرولیک ترمز',name:'کنترل برگشت پدال در ترافیک',profile:'حرکت در پیست',measure:'بررسی گیر کردن',vehicle:{cls:['M1'],gear:['Automatic'],power:['ICE'],body:['Sedan'],drive:['FWD']},routeIds:['urban'],stationary:false,loadConditions:['فقط راننده']};
  const newProposals=[{newQuestion:draft,title:draft.name,criterion:draft.cat,subcriterion:draft.sub,roadIds:draft.routeIds,
    days:[{day:1,route:'تهران',roads:['urban']},{day:2,route:'تهران - دیزین',roads:['urban','mountain']},{day:3,route:'کرمان',roads:['hot']}]}];

  // Two findings can legitimately share one bank question. The new proposal sorts
  // first on screen, even though its position in the stored review is second.
  const quotes=['سطح مایع ترمز پایین است.','بازگشت پدال کند است.','مایع ترمز به حداقل نزدیک است.'];
  const claims=quotes.map(quote=>({quote,verdict:'insufficient',reason:'شاهد کافی نیست.',question:'کدام روز؟',supports:[],opposes:[]}));
  const linked=[
    {...proposals[0],claimIndexes:[0,2],quotes:[quotes[0],quotes[2]],days:newProposals[0].days},
    {...newProposals[0],quote:quotes[1],quotes:[quotes[1]],claimIndexes:[1]}
  ];
  const completeReport={coverageVersion:2,claims,omissions:[],proposals:linked,phaseCount:3};
  let releaseDays;
  const proposalReady=new Promise(resolve=>{releaseDays=resolve});
  const linkedOpinions=[{...entry,body:quotes.join('\n')}];
  const covered=await open({admin:true,proposals:linked,opinions:linkedOpinions,phaseCount:5,proposalReady});
  try{
    const {w,find:q,calls,saves,approvals,row}=covered;
    const link=i=>q('[data-claim-index="'+i+'"] [data-proposal-link]');
    const jump=i=>{const target=link(i);target.closest('details').open=true;target.click()};
    const bankCard=()=>q('details[data-proposal="1"]');
    const draftCard=()=>q('.ea-new-proposal[data-proposal="0"]');
    await until(()=>q(run)&&!q(run).disabled);
    q(run).click();await until(()=>calls.length===1);
    covered.respond({ok:true,report:completeReport});
    await until(()=>saves.length===1&&!q(run).disabled&&link(0));
    for (const i of [0,1,2]) {
      assert.equal(link(i).dataset.proposalLink,i===1?'0':'1');
      assert(link(i).textContent.includes(linked[i===1?1:0].title));
      assert(!link(i).closest('details').querySelector('.ea-question'),'No redundant follow-up on linked claims');
    }
    assert(!q('[data-proposal]'),'The bank and day schedule are still loading');
    jump(0);
    releaseDays();
    await until(()=>bankCard()?.open&&w.document.activeElement===bankCard());
    assert(!q('.ea-proposals').hidden&&q('.ea-results').hidden);
    assert.equal(q('.ea-proposals').querySelectorAll('[data-proposal]').length,2);
    assert.equal(bankCard().querySelectorAll('[data-proposal-claim]').length,2);
    for(const i of [0,2])assert(bankCard().querySelector('[data-proposal-claim="'+i+'"]').textContent.includes(quotes[i]));
    assert(draftCard().querySelector('[data-proposal-claim="1"]').textContent.includes(quotes[1]));
    assert.match(draftCard().querySelector('.qb-condition-freq dd').textContent,/۵ مرتبه در ۲۰٪، ۴۰٪، ۶۰٪، ۸۰٪ و ۱۰۰٪ .*حین حرکت/);
    bankCard().open=false;
    q('[data-alignment-pane="findings"]').click();jump(2);
    await until(()=>bankCard().open&&w.document.activeElement===bankCard());
    q('[data-alignment-pane="findings"]').click();jump(1);
    await until(()=>w.document.activeElement===draftCard());
    assert(!q('.ea-unmatched'));assert.equal(approvals.length,0);
    const saved=structuredClone(settings(row.snapshot).alignmentReviews);
    // Neither an incomplete success payload nor a server-rejected repair may
    // replace the last complete report, even though the citations are valid.
    const invalidDraft={...linked[1],newQuestion:{...draft,vehicle:{...draft.vehicle,gear:[]}}};
    for(const result of [{ok:true,report:{...completeReport,proposals:[linked[0]]}},
                         {ok:true,report:{...completeReport,proposals:[linked[0],invalidDraft]}},
                         {error:'invalid_model_response',reason:'coverage'}]){
      const before=calls.length;
      q(run).click();await until(()=>calls.length===before+1);
      covered.respond(result);
      await until(()=>!q(run).disabled&&link(1));
      assert.match(q('.ea-status').textContent,/سؤال/);
      assert.deepEqual(settings(row.snapshot).alignmentReviews,saved);
      assert.equal(saves.length,1);assert.equal(approvals.length,0);
    }
  }finally{releaseDays();covered.close()}

  const frozen=await open({history:true,opinions:linkedOpinions,snapshot:covered.row.snapshot});
  try{
    await until(()=>frozen.find('.ea-new-proposal .qb-condition-freq dd'));
    assert.match(frozen.find('.ea-new-proposal .qb-condition-freq dd').textContent,/^۳ مرتبه/);
    assert.equal(frozen.w.document.querySelectorAll('[data-proposal-link]').length,3);
    assert(!frozen.find('[data-proposal-edit],[data-proposal-approve]'));
    assert.equal(frozen.calls.length+frozen.saves.length,0);
  }finally{frozen.close()}

  const proposed=await open({admin:true,proposals:newProposals});
  let savedProposal;
  try{
   const q=s=>proposed.find(s);
   q(run).click();await until(()=>proposed.calls.length);proposed.respond();await until(()=>q('[data-proposal-approve]'));
   q('[data-alignment-pane="questions"]').click();
   assert(q('.ea-new-proposal .qb-condition-roads [data-road=urban] svg'));assert(q('.ea-day-choice [data-road=mountain] svg'));
   assert(!q('[data-proposal-day="3"]'));assert(!q('.ea-question-info'));assert(q('.ea-new-proposal .qb-question').textContent.includes(draft.measure));
   assert(q('.qb-preview .qb-profile').textContent.includes(draft.profile));assert(q('.qb-preview .qb-proposed'));
   assert(!q('.qb-preview button:not([data-proposal-edit])'));assert(!q('.ea-new-proposal').closest('details'));
   assert(!q('.qb-preview .qb-condition-days dd').textContent.includes('۲'));
   assert(!q('[data-proposal-day="2"]').checked);assert(q('[data-proposal-approve]').disabled);
   assert.equal(proposed.approvals.length,0);
   savedProposal=structuredClone(proposed.saves[0]);
   if(process.env.BAMCO_DRAFT_PREVIEW)fs.writeFileSync(process.env.BAMCO_DRAFT_PREVIEW,q('.ea-proposals').outerHTML);
   q('[data-proposal-day="2"]').click();
   assert(q('.qb-preview .qb-condition-days dd').textContent.includes('۲'));q('[data-proposal-approve]').click();
   await until(()=>proposed.approvals.length===1);
   const request=proposed.approvals[0];assert.deepEqual(request.days,[2]);assert.deepEqual(request.newQuestion,draft);
   assert(!request.comment&&!request.score);assert.equal(request.confirmed,true);
   await until(()=>proposed.w.BAMCO_DATA.tests.some(test=>test.name===draft.name));
   await until(()=>q('.ea-proposals .ea-empty'));
   assert(!q('[data-proposal]')&&!q('.ea-proposals').hidden);
   assert.equal(q('[data-alignment-pane="questions"] b').textContent,'۰');
   assert.deepEqual([...proposed.w.BAMCO_ASSESSMENT.eligibleTests('drive').find(t=>t.name===draft.name).days],[2]);
  }finally{proposed.close()}

  const failed=await open({admin:true,proposals:newProposals,snapshot:savedProposal,approvalError:'slot_unavailable'});
  try{
   const {find:q}=failed;
   await until(()=>q('[data-proposal-approve]'));
   q('[data-alignment-pane="questions"]').click();
   q('[data-proposal-day="2"]').click();q('[data-proposal-approve]').click();
   await until(()=>failed.approvals.length&&!q('[data-proposal-approve]').disabled);
   assert(q('[data-proposal-day="2"]').checked&&q('[data-proposal-edit]'));
   assert.match(q('.ea-proposal-status').textContent,/برنامه/);
   assert(!failed.row.snapshot.missions['alignment:general']);
  }finally{failed.close()}

  async function exportedQuestions({w,find}){
   let download;
   w.BAMCO_EXCEL.load=async()=>({});
   w.BAMCO_REVIEW_WORKBOOK.build=(_,data)=>{download=data.report;return {xlsx:{writeBuffer:async()=>new ArrayBuffer(0)}}};
   w.BAMCO_ASSESSMENT.exportFile=()=>{};
   find(exportReview).click();await until(()=>download);
   return Array.from(download.proposals,p=>p.newQuestion?.name||p.questionId);
  }

  // The stored bank suggestion sorts last. Removing the first draft must not
  // reassign the second draft's approval key or discard its selected days.
  const next={...linked[1],newQuestion:{...draft,name:'آزمون دوم پدال ترمز'},claimIndexes:[2]};
  const mixedItems=[linked[0],linked[1],next,{...linked[1]}];
  const mixed=await open({admin:true,proposals:mixedItems,opinions:linkedOpinions});
  try{
   const {find:q,row,approvals}=mixed;
   q(run).click();await until(()=>mixed.calls.length);
   mixed.respond({ok:true,report:{...completeReport,proposals:mixedItems}});
   await until(()=>q('[data-proposal="1"] [data-proposal-day="2"]'));
   const saved=structuredClone(settings(row.snapshot).alignmentReviews);
   q('[data-alignment-pane="questions"]').click();
   q('[data-proposal="1"] [data-proposal-day="2"]').click();
   q('[data-proposal="0"] [data-proposal-day="1"]').click();
   q('[data-proposal="0"] [data-proposal-approve]').click();
   await until(()=>approvals.length&&q('details[data-proposal="1"]'));
   assert(approvals[0].proposalSource.endsWith(':1'));
   assert.equal(q('[data-alignment-pane="questions"] b').textContent,'۲');
   assert(!q('[data-claim-index="1"] [data-proposal-link]'));
   assert.equal(q('[data-claim-index="0"] [data-proposal-link]').dataset.proposalLink,'1');
   assert(q('[data-proposal="0"] [data-proposal-day="2"]').checked);
   assert(!q('.ea-proposals').textContent.includes(draft.name));
   assert.deepEqual(settings(row.snapshot).alignmentReviews,saved);
   assert.deepEqual(await exportedQuestions(mixed),['CR-0002',next.newQuestion.name]);
   q('[data-proposal="0"] [data-proposal-approve]').click();
   await until(()=>approvals.length===2&&q('details[data-proposal="0"]'));
   assert(approvals[1].proposalSource.endsWith(':2'));
   assert.deepEqual(approvals[1].days,[2]);
   assert.equal(q('[data-alignment-pane="questions"] b').textContent,'۱');
   assert(!q('.ea-new-proposal'));
   assert.deepEqual(settings(row.snapshot).alignmentReviews,saved);
  }finally{mixed.close()}

  // Edit a proposal from the last saved analysis, without a new model call or a bank write.
  const bankRows=[];
  const editing=await open({admin:true,proposals:newProposals,snapshot:savedProposal,bankRows});
  try{
   const {find:q,w,approvals,row}=editing;
   const edit='button[data-proposal-edit]',approve='button[data-proposal-approve]';
   const field=(name,value)=>q('dialog [name="'+name+'"]'+(value?'[value="'+value+'"]':''));
   const day=n=>q('[data-proposal-day="'+n+'"]');
   const revised={...draft,cat:'دینامیک خودرو',sub:'عملکرد ترمزگیری ملایم و متوسط',
    name:'بررسی برگشت پدال ترمز در شیب',profile:'حرکت در شیب با سرعت ثابت',measure:'زمان برگشت کامل پدال',
    routeIds:['hot','mountain'],loadConditions:['بار کامل'],vehicle:{...draft.vehicle,gear:['Manual','Automatic']}};
   await until(()=>q(edit));
   q('[data-alignment-pane="questions"]').click();
   day(1).click();day(2).click();q(edit).click();
   for(const name of ['cat','sub','name','profile','measure'])assert.equal(field(name).value,draft[name]);
   assert(field('roads','urban').checked&&field('loadConditions','فقط راننده').checked);
   for(const name of ['scope','days','alignmentOnly','changeMeaning','active'])assert(!field(name));
   field('name').value='انصراف از تغییر';
   q('dialog [data-qb-action="cancel"]').click();
   assert(!q('dialog[open]'));assert(q('.qb-preview').textContent.includes(draft.name));
   assert(day(1).checked&&day(2).checked);
   assert.equal(approvals.length+editing.saves.length,0);
   q(edit).click();assert.equal(field('name').value,draft.name);
   field('cat').value=revised.cat;field('cat').dispatchEvent(new w.Event('change',{bubbles:true}));
   for(const name of ['sub','name','profile','measure'])field(name).value=revised[name];
   for(const road of ['urban','hot','mountain'])field('roads',road).click();
   field('loadConditions','فقط راننده').click();
   field('vehicle-gear','Manual').click();
   q('dialog form').requestSubmit();
   assert(q('dialog[open] .qb-error').textContent.trim(),'Load conditions are required');
   field('loadConditions','بار کامل').click();
   field('vehicle-gear','Automatic').click();
   q('dialog form').requestSubmit();
   assert(q('dialog[open]'),'Vehicle filters must still include the current vehicle');
   field('vehicle-gear','Automatic').click();
   field('name').value=w.BAMCO_DATA.tests[0].name+' !';
   q('dialog form').requestSubmit();
   assert(q('dialog[open]'),'Punctuation does not make an existing question new');
   field('name').value=revised.name;
   q('dialog form').requestSubmit();
   await until(()=>!q('dialog[open]')&&day(3));
   for(const name of ['cat','sub','name','profile','measure'])assert(q('.qb-preview').textContent.includes(revised[name]));
   assert(q('.qb-condition-roads [data-road=mountain]'));assert(!q('.qb-condition-roads [data-road=urban]'));
   assert(!day(1)&&day(2).checked&&!day(3).checked,'Only compatible selected days survive an edit');
   assert.equal(approvals.length+editing.saves.length+bankRows.length,0);
   assert(!w.BAMCO_DATA.tests.some(test=>test.name===revised.name));
   assert(!row.snapshot.missions['alignment:general']);
   const review=Object.values(settings(row.snapshot).alignmentReviews)[0];
   assert.deepEqual(review.report.proposals[0].newQuestion,draft);
   editing.tab('technical');editing.tab('alignment');
   await until(()=>q(edit)&&day(3));
   assert(day(2).checked&&q('.qb-preview').textContent.includes(revised.name));
   day(3).click();
   q(approve).click();q(approve)?.click();
   await until(()=>w.BAMCO_DATA.tests.some(test=>test.name===revised.name));
   assert.equal(approvals.length,1);assert.deepEqual(approvals[0].days,[2,3]);assert.equal(approvals[0].confirmed,true);
   assert.deepEqual(approvals[0].newQuestion,revised);
   assert.equal(approvals[0].proposalSource,[entry.id,Date.parse(review.at),0].join(':'));
   assert.deepEqual([...w.BAMCO_ASSESSMENT.eligibleTests('drive').find(t=>t.name===revised.name).days],[2,3]);
   assert.deepEqual(row.snapshot.records,savedProposal.records);
   await until(()=>q('.ea-proposals .ea-empty'));
   assert(!q(edit)&&!q('[data-proposal]'));
   assert.equal(editing.calls.length,0);
  }finally{editing.close()}

  const approved=await open({admin:true,proposals:newProposals,snapshot:editing.row.snapshot,bankRows});
  try{
   await until(()=>approved.find('.ea-proposals .ea-empty'));
   assert(!approved.find('[data-proposal],[data-proposal-link]'),'Approved drafts stay out of the list after reopening, even when renamed');
   assert.equal(approved.find('[data-alignment-pane="questions"] b').textContent,'۰');
   assert(approved.w.BAMCO_DATA.tests.some(t=>t.name===bankRows[0].definition.name));
   assert.equal(approved.calls.length+approved.approvals.length,0);
  }finally{approved.close()}

  // The old proposal offers days 1, 2 and 3. Day 1 is frozen, day 3 does
  // not exist and the only remaining day already contains this workshop test.
  const automatic={setupComplete:true,missions:{},records:{'drive:1:CR-0457':{score:3}},
    config:{drivePlanVersion:2,driveApproved:true,driveSettings:{allocation:{}},
      driveQuestionLock:{count:1,days:[[0]],slots:[['CR-0457','static']]},
      driveDays:[1,2].map(day=>({day,origin:'A',destination:'B',km:80,routeId:'urban',route:'A - B'}))}};
  for(const items of [proposals,newProposals]){
   const active=await open({proposals:items,admin:true,snapshot:automatic});
   try{
    await until(()=>active.find(run)&&!active.find(run).disabled);
    active.find(run).click();await until(()=>active.calls.length);active.respond();
    await until(()=>active.find('[data-proposal-day="2"]'));
    assert(!active.find('[data-proposal-day="1"],[data-proposal-day="3"]'));
    assert.equal(active.find('[data-proposal-day="2"]').disabled,items===proposals);
    assert.equal(active.approvals.length,0);
   }finally{active.close()}
  }

  const completion=await open({proposals,admin:true});
  try{
   completion.find(run).click();await until(()=>completion.calls.length);completion.respond();
   await until(()=>completion.find('[data-proposal-approve]'));
   const q=s=>completion.find(s);
   assert(!q('[data-proposal-edit]'),'An existing bank question cannot be edited from a proposal');
   assert.equal(completion.approvals.length,0);assert(q('[data-proposal-approve]').disabled);assert(!q('.ea-question-info'));assert(!q('.ea-proposals').textContent.includes(proposals[0].profile));
   assert.equal(completion.row.snapshot.records['drive:1:CR-0002'],undefined);
   assert.equal(q('[data-proposal-score]'),null);assert.equal(q('[data-proposal-comment]'),null);assert.doesNotMatch(q('.ea-proposals').textContent,/LEGACY|نمره پیشنهادی|کامنت/);
   assert.equal(q('[data-proposal-day="3"]').disabled,true);assert(!q('[data-proposal-day="1"]').checked);
   assert.equal(q('.ea-proposals').hidden,true);assert.equal(q('.ea-claim').open,false);
   q('[data-alignment-pane="questions"]').click();assert.equal(q('.ea-proposals').hidden,false);assert.equal(q('.ea-results').hidden,true);
   if(process.env.BAMCO_COMPLETION_PREVIEW){
    const html=()=> '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><link rel="stylesheet" href="/src/style.css"><link rel="stylesheet" href="/src/report-ui.css"><link rel="stylesheet" href="/src/dropdowns.css"><link rel="stylesheet" href="/src/text-buttons.css"><body style="background:#fafcfb;padding:24px"><main id="assessmentDashboard" style="max-width:1100px;margin:auto"><section class="rd-alignment">'+q(panel).outerHTML+'</section></main></body></html>';
    fs.writeFileSync(process.env.BAMCO_COMPLETION_PREVIEW,html());q('[data-alignment-pane="findings"]').click();fs.writeFileSync(process.env.BAMCO_COMPLETION_PREVIEW.replace('.html','-findings.html'),html());q('[data-alignment-pane="questions"]').click();
   }
   for(const day of [1,2]){const input=q('[data-proposal-day="'+day+'"]');input.checked=true;input.dispatchEvent(new completion.w.Event('change',{bubbles:true}))}
   assert(!q('[data-proposal-approve]').disabled);const before=structuredClone(completion.row.snapshot.records);
   q('[data-proposal-approve]').click();q('[data-proposal-approve]')?.click();
   await until(()=>completion.approvals.length===1);
   assert.deepEqual(completion.approvals[0].days,[1,2]);
   await until(()=>completion.w.BAMCO_ASSESSMENT.snapshot().missions['alignment:general']?.assignments.length===2);
   await until(()=>q('.ea-proposals .ea-empty'));
   assert.equal(q('[data-alignment-pane="questions"] b').textContent,'۰');
   assert.deepEqual(completion.row.snapshot.records,before);
   const added=completion.w.BAMCO_ASSESSMENT.eligibleTests('drive').find(t=>t.id==='CR-0002');assert(added.days.includes(1)&&added.days.includes(2));
   assert.equal(completion.row.snapshot.records['drive:1:CR-0002'],undefined,'New questions remain unanswered');
  }finally{completion.close()}

  // A default existing day does not count as a case approval. Once one chosen
  // day is saved, the whole bank suggestion is handled even with day 2 free.
  const bankCase={admin:true,proposals:linked,opinions:linkedOpinions};
  const bankRetry=await open({...bankCase,snapshot:covered.row.snapshot,approvalError:'slot_unavailable'});
  try{
   const {find:q,row,approvals}=bankRetry;
   const bank=selector=>q('details[data-proposal] '+selector);
   await until(()=>bank('[data-proposal-approve]'));
   q('[data-alignment-pane="questions"]').click();
   assert(bank('[data-proposal-day="3"]').disabled);
   assert(!bank('[data-proposal-day="2"]').disabled);
   bank('[data-proposal-day="1"]').click();
   bank('[data-proposal-approve]').click();
   await until(()=>approvals.length===1&&!bank('[data-proposal-approve]').disabled);
   assert(bank('[data-proposal-day="1"]').checked);
   assert.match(bank('.ea-proposal-status').textContent,/برنامه/);
   assert(!row.snapshot.missions['alignment:general']);
   bank('[data-proposal-approve]').click();
   await until(()=>approvals.length===2&&q('.ea-new-proposal')&&!q('details[data-proposal]'));
   assert.deepEqual(approvals[1].days,[1]);
   assert.equal(q('[data-alignment-pane="questions"] b').textContent,'۱');
   assert(!q('[data-claim-index="0"] [data-proposal-link],[data-claim-index="2"] [data-proposal-link]'));
   assert.equal(q('[data-claim-index="1"] [data-proposal-link]').dataset.proposalLink,'0');
   assert.deepEqual(await exportedQuestions(bankRetry),[draft.name]);
   assert.deepEqual(settings(row.snapshot).alignmentReviews,settings(covered.row.snapshot).alignmentReviews);
  }finally{bankRetry.close()}
  const bankReopened=await open({...bankCase,snapshot:bankRetry.row.snapshot});
  try{
   const {find:q}=bankReopened;
   await until(()=>q('.ea-new-proposal'));
   assert(!q('details[data-proposal]'));
   assert.equal(q('[data-alignment-pane="questions"] b').textContent,'۱');
   const printed=bankReopened.w.BAMCO_DASHBOARD.pdfData({sections:new Set(['alignment']),opinions:linkedOpinions});
   const printable=JSON.stringify(printed.blocks);
   assert(printable.includes(draft.name)&&!printable.includes(proposals[0].title));
   assert.equal(bankReopened.calls.length+bankReopened.approvals.length,0);
  }finally{bankReopened.close()}
  for(const options of [{admin:false},{admin:true,history:true}]){
   const viewer=await open({proposals:[...proposals,...newProposals],...options});
   try{viewer.find(run).click();await until(()=>viewer.calls.length);viewer.respond();await until(()=>viewer.find('.ea-proposal'));
    assert(viewer.find('.ea-new-proposal'));assert(!viewer.find('[data-proposal-edit]'));
    assert(!viewer.find('[data-proposal-approve]'));assert(viewer.find('[data-proposal-day]').disabled);assert.equal(viewer.approvals.length,0);
   }finally{viewer.close()}
  }
  console.log('PASS expert alignment UI: explicit requests, safe evidence, case persistence, opinion selection, stale scores, failed rerun, read-only history, proposal edits and explicit approval.');
})().catch(error=>{console.error(error);process.exit(1)});
