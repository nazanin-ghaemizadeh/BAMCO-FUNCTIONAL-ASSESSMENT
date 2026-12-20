const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const read = file => fs.readFileSync(file, 'utf8');
const caseId = '11111111-1111-4111-a111-111111111111';
const opinion = 'تعویض دنده بسیار نرم بود <em>آزمایشی</em>';
const reason = 'ناسازگاری با نمره ثبت شده <strong id="unsafe">نمونه</strong>';
const entry = {id:'seed',author:'PRIVATE-AUTHOR',body:opinion,created_at:'2026-09-10T12:00:00Z'};
const panel = '[data-alignment-panel]';
const run = '[data-alignment-run]';
const tick = () => new Promise(resolve => setTimeout(resolve,5));
async function until(test) {
  for (let i=0;i<300;i++) {
    if (test()) return;
    await tick();
  }
  assert.fail('Timed out waiting for '+test);
}

async function open({score=3,opinions=[entry],ref='T1.1'}={}) {
  const w = new JSDOM(read('case.html'), {
    url:'https://example.test/case.html?id='+caseId,runScripts:'outside-only',
    pretendToBeVisual:true,virtualConsole:new VirtualConsole()
  }).window;
  const d=w.document, find=s=>d.querySelector(s), calls=[],unexpected=[];
  const row = {id:caseId,title:'PRIVATE-CASE',assessment_type:'drive',status:'active',revision:1,
    snapshot:{setupComplete:true,missions:{'drive:7':{driver:'PRIVATE-DRIVER'}},
      records:{'drive:7:CR-0457':{score,photo:'data:image/jpeg;base64,QQ==',note:'ثبت آزمون'}}}};
  Object.assign(w,{structuredClone,TextEncoder,AbortSignal,scrollTo(){}});
  w.HTMLElement.prototype.scrollIntoView=()=>{};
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
    await new Promise(resolve=>{respond=resolve});
    return Response.json({ok:true,report:{claims:[{
      quote:JSON.parse(request.body).opinion,verdict:'conflict',reason,question:'این ارزیابی به کدام شرایط مربوط است؟',
      supports:[],opposes:[ref]
    }],omissions:[]}});
  };
  require('./portal-fixture.cjs')(w,['active','results']);
  const rpc=w.BAMCO_PORTAL.rpc;
  w.BAMCO_PORTAL.token=async()=>'synthetic-jwt';
  let reads=0;
  w.BAMCO_PORTAL.rpc=async(name,payload)=>{
    if(name==='bamco_assessment'&&payload.operation==='open')return {data:structuredClone(row)};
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
  return {find,calls,tab,respond:()=>respond(),close(){
    w.close();assert.deepEqual(unexpected,[],'Unexpected request or case mutation');
  }};
}

(async()=>{
  const qa=await open();
  try{
    const {find,calls,tab}=qa;
    await until(()=>find(run)&&!find(run).disabled);
    assert(find(panel).textContent.includes(opinion));
    const prompt=read('supabase/functions/expert-alignment/prompt.ts').split('`')[1];
    assert.equal(find(panel+' .ea-prompt>div').textContent,prompt.replace(/هٔ/g,'ه'));
    assert(!find(panel+' em'));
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
    const result=()=>find(panel+' [data-verdict=conflict]');
    await until(()=>result()?.textContent.includes(reason));
    assert(!find('#unsafe'),'Model output may not inject markup');
    assert.match(result().textContent,/[۷7]/);
    assert.match(result().textContent,/[۳3]/);
    assert(!result().textContent.includes('T1.1'));
    tab('technical');
    assert(!find(panel));
    tab('alignment');
    await until(()=>find(run)&&!find(run).disabled);
    assert.equal(calls.length,1,'Navigating between sections must not start another review');
  }finally{qa.close()}

  const bad=await open({ref:'T9.80'});
  try{
    await until(()=>bad.find(run)&&!bad.find(run).disabled);
    bad.find(run).click();
    await until(()=>bad.calls.length===1);
    bad.respond();
    await until(()=>bad.find(run)&&!bad.find(run).disabled);
    assert(!bad.find(panel).textContent.includes(reason),'An invalid citation must not appear as a finding');
  }finally{bad.close()}

  const other={...entry,id:'other',body:'نظر دیگر',author:'PRIVATE-OTHER'};
  const entries=[entry,other];
  const changed=await open({opinions:entries});
  try{
    await until(()=>changed.find(panel+' select')&&!changed.find(run).disabled);
    const select=changed.find(panel+' select');
    assert.equal(select.options.length,2);
    select.selectedIndex=1;
    select.dispatchEvent(new select.ownerDocument.defaultView.Event('change',{bubbles:true}));
    assert(changed.find(panel).textContent.includes(other.body));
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
  }finally{changed.close()}

  for(const input of [{score:null},{opinions:[]}]){
    const empty=await open(input);
    try{
      assert(!empty.find(run)||empty.find(run).disabled);
      empty.find(run)?.click();
      await tick();
      assert.equal(empty.calls.length,0);
    }finally{empty.close()}
  }
  console.log('PASS expert alignment UI: authenticated explicit request, real evidence, safe text, invalid refs, navigation, changed opinions and empty states.');
})().catch(error=>{console.error(error);process.exit(1)});
