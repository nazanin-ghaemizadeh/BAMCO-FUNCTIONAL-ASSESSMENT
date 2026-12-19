const assert = require('node:assert/strict');
const fs = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const {test} = require('node:test');
const vm = require('node:vm');

const filename = 'supabase/functions/assessment-comment-translation/index.ts';
const script = new vm.Script(stripTypeScriptTypes(fs.readFileSync(filename, 'utf8')), {filename});
const origin = 'https://nazanin-ghaemizadeh.github.io';

// Run the real handler with synthetic authorization and model responses only.
function fixture() {
  const calls = {profiles:[], models:[]};
  const state = {
    profile:{admin:false,grants:['results']},
    env:{SUPABASE_URL:'https://mock.invalid', SUPABASE_ANON_KEY:'test-public', OPENAI_API_KEY:'test-model'},
    translations:['Brakes']
  };
  let handle;
  script.runInNewContext({
    Request, Response, Headers, AbortSignal,
    Deno:{serve(fn){handle=fn},env:{get:key=>state.env[key]}},
    fetch:async (url, options)=>{
      if (url==='https://mock.invalid/rest/v1/rpc/bamco_access_profile') {
        calls.profiles.push(new Headers(options.headers));
        return state.profile ? Response.json(state.profile) : new Response(null,{status:401});
      }
      assert.equal(url,'https://api.openai.com/v1/responses');
      calls.models.push(JSON.parse(options.body));
      if (state.modelError) return new Response(null,{status:503});
      return Response.json({output:[{content:[
        {type:'output_text',text:JSON.stringify({translations:state.translations})}
      ]}]});
    }
  });
  const post = (body, extra={})=>handle(new Request('https://mock.invalid/translate',{
    method:'POST',headers:{origin,authorization:'Bearer test-user','content-type':'application/json',...extra},
    body:JSON.stringify(body)
  }));
  return {calls,state,post};
}

test('Translation checks access before sharing observations with the model',async()=>{
  const {post,calls,state}=fixture(), body={lang:'en',texts:['ترمز']};
  assert.equal((await post(body,{origin:'https://other.invalid'})).status,403);
  assert.equal((await post(body,{authorization:''})).status,401);
  assert.equal(calls.profiles.length,0);
  state.profile=null;
  assert.equal((await post(body)).status,403);
  state.profile={admin:false,grants:['settings']};
  assert.equal((await post(body)).status,403);
  assert.equal(calls.models.length,0);
  assert.equal(calls.profiles.length,2);
  assert(calls.profiles.every(headers=>headers.get('authorization')==='Bearer test-user'));
  state.profile={admin:true,grants:[]};
  assert.equal((await post(body)).status,200);
});

test('All report languages preserve item order and isolate untrusted content',async()=>{
  const {post,calls,state}=fixture();
  const marker='UNTRUSTED_TEST_INPUT_42';
  const directions=new Set();
  for (const [lang,source,output,language] of [
    ['en','فرمان نرم است','The steering is light',/English/i],
    ['zh','The steering is light','转向轻便',/Chinese/i],
    ['fa','转向轻便','فرمان نرم است',/Persian|Farsi/i]
  ]) {
    const texts=[source,marker+' • '+source];
    state.translations=[output,marker+' • '+output];
    const response=await post({lang,texts});
    assert.equal(response.status,200,lang);
    assert.deepEqual((await response.json()).translations,state.translations);
    assert.equal(response.headers.get('cache-control'),'no-store');
    const request=calls.models.at(-1);
    assert.equal(request.store,false);
    assert.equal(request.text.format.strict,true);
    assert.deepEqual(JSON.parse(request.input),texts);
    assert(!request.instructions.includes(marker));
    assert.match(request.instructions,language);
    directions.add(request.instructions);
  }
  assert.equal(directions.size,3);
  assert.equal(calls.models.length,3);
});

test('Reject empty, malformed and oversized input before contacting the model',async()=>{
  const {post,calls,state}=fixture();
  const body={lang:'en',texts:['ترمز']};
  assert.equal((await post(body,{'content-length':'40001'})).status,413);
  assert.equal((await post({...body,lang:'other'})).status,400);
  for (const texts of [null,[],['  '],['ترمز',123],Array(26).fill('ترمز'),['a'.repeat(6000),'b']]) {
    assert.equal((await post({...body,texts})).status,400);
  }
  assert.equal(calls.models.length,0);
  const texts=Array(25).fill('a'.repeat(240));
  state.translations=Array(25).fill('Brakes');
  assert.equal((await post({...body,texts})).status,200);
});

test('A missing, partial or wrong-script response fails the whole translation batch',async()=>{
  const {post,state}=fixture();
  for (const [lang,source,output,wrong] of [
    ['en','ترمز','Brakes','ترمز'],
    ['zh','ترمز','制动','ترمز'],
    ['fa','制动','ترمز','制动']
  ]) {
    for(const translations of [undefined,[],[output],[output,'  '],[output,null],[output,wrong]]) {
      state.translations=translations;
      const response=await post({lang,texts:[source,source]});
      assert.equal(response.status,502,lang+' '+JSON.stringify(translations));
      assert(!('translations' in await response.json()));
    }
  }
  for(const lang of ['fa','zh']){
    state.translations=['The steering feels heavy'];
    assert.equal((await post({lang,texts:['The steering feels heavy']})).status,502);
  }
  state.modelError=true;
  assert.equal((await post({lang:'en',texts:['ترمز']})).status,502);
});
