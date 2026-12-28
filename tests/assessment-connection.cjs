const assert = require('node:assert/strict');
const fs = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const {test} = require('node:test');
const vm = require('node:vm');

const filename = 'supabase/functions/assessment-connection/index.ts';
const script = new vm.Script(stripTypeScriptTypes(fs.readFileSync(filename, 'utf8')), {filename});
const origin = 'https://nazanin-ghaemizadeh.github.io';
const project = 'https://project.invalid';
const bearer = 'Bearer synthetic-user';
const session = {access_token:'synthetic-access', refresh_token:'synthetic-refresh', expires_in:3600};
const credentials = {email:'fixture@example.invalid', password:'synthetic-password'};
const rpc = [
  'bamco_access_profile','bamco_functional_activity','bamco_assessment','bamco_assessment_revision',
  'bamco_functional_settings','bamco_live_locations','bamco_functional_sessions','bamco_question_bank',
  'bamco_banks','bamco_equipment_bank','bamco_expert_opinions','bamco_minutes','bamco_weighting',
  'bamco_weighting_policy','bamco_alignment_context','bamco_alignment_proposals','bamco_alignment_approve',
  'bamco_access_users','bamco_remove_access','bamco_staff_credential'
];

// Only the VM mock receives these requests. A missing path means no upstream call is allowed.
async function run(op, status, {method='POST', data={}, headers={}, file, path, reply}={}) {
  const calls=[], logs=[];
  let handler;
  script.runInNewContext({
    Request, Response, Headers, URL, AbortSignal, TextEncoder,
    Deno:{serve:fn=>{handler=fn},env:{get:key=>{
      assert.ok(['SUPABASE_URL','SUPABASE_ANON_KEY'].includes(key));
      return key==='SUPABASE_URL'?project:'synthetic-public';
    }}},
    console:new Proxy({},{get:()=> (...args)=>logs.push(args)}),
    fetch:async (url,options)=>{
      calls.push(new Request(url,{...options,duplex:'half'}));
      if(reply instanceof Error)throw reply;
      return reply || Response.json({ok:true});
    }
  });
  const url = new URL('https://project.functions.supabase.co/assessment-connection');
  if(op)url.searchParams.set('op',op);
  if(file)url.searchParams.set('file',file);
  url.searchParams.set('url','https://other.invalid');
  const res=await handler(new Request(url,{method,headers:{
    origin,authorization:bearer,apikey:'ignored','Content-Type':'application/json',...headers
  },body:['GET','OPTIONS'].includes(method)?null:data instanceof Uint8Array?data:JSON.stringify(data)}));
  assert.equal(res.status,status,op);
  assert.equal(res.headers.get('access-control-allow-origin'),origin);
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.equal(res.headers.get('set-cookie'),null);
  assert.equal(res.headers.get('location'),null);
  assert.equal(logs.length,0);
  assert.equal(calls.length,path?1:0,op);
  const [req]=calls;
  if(req){
    assert.equal(req.url,project+path);
    assert.equal(req.method,method);
    assert.equal(req.redirect,'error');
    assert.equal(req.headers.get('apikey'),'synthetic-public');
    assert.equal(req.headers.get('authorization'),['password','refresh'].includes(op)?null:bearer);
  }
  return {res,req};
}

test('health, CORS and method restrictions are local',async()=>{
  assert.deepEqual(await (await run(null,200,{method:'GET'})).res.json(),{ready:true});
  const {res}=await run('password',204,{method:'OPTIONS'});
  assert.match(res.headers.get('access-control-allow-headers'),/authorization/i);
  await run('password',403,{headers:{origin:'https://other.invalid'},data:credentials});
  for(const op of ['password','refresh','logout','bamco_assessment'])await run(op,400,{method:'GET'});
  for(const op of ['unknown','bamco_weighting_guest','password-change'])await run(op,400);
  await run('bamco_access_profile',401,{headers:{authorization:''}});
  await run('password',400,{data:{...credentials,email:'fixture@staff.bamco.invalid'}});
  await run('refresh',400);
});

test('native exchanges forward only the required fields and return only session data',async()=>{
  for(const [op,body,grant] of [['password',credentials,'password'],['refresh',{refresh_token:session.refresh_token},'refresh_token']]){
    const {res,req}=await run(op,200,{path:'/auth/v1/token?grant_type='+grant,
      data:{...body,unused:true},reply:Response.json({...session,user:{email:credentials.email}},
        {headers:{'Set-Cookie':'ignored','Location':'https://other.invalid'}})});
    assert.deepEqual(await req.json(),body);
    assert.deepEqual(await res.json(),session);
  }
});

test('auth failures preserve HTTP status without exposing downstream messages or credentials',async()=>{
  const options={path:'/auth/v1/token?grant_type=password',data:credentials};
  for(const status of [400,401,403,429,503]){
    const {res}=await run('password',status,{...options,reply:Response.json({...credentials,...session},{status})});
    assert.deepEqual(await res.json(),{error:status===429?'rate_limited':status>=500?'unavailable':'invalid_credentials'});
  }
  for(const reply of [new Error(session.access_token),Response.json({}),Response.json({...session,access_token:42}),Response.json({...session,expires_in:0})]){
    const {res}=await run('password',503,{...options,reply});
    assert.deepEqual(await res.json(),{error:'unavailable'});
  }
});

test('authenticated RPCs preserve the caller, request body and conflict responses',async()=>{
  const data={operation:'save',args:{revision:7}};
  for(const op of rpc){
    const {req,res}=await run(op,409,{path:'/rest/v1/rpc/'+op,data,reply:Response.json({code:'conflict'},{status:409})});
    assert.deepEqual(await req.json(),data);
    assert.deepEqual(await res.json(),{code:'conflict'});
  }
  const password={current_password:'synthetic-old',password:'synthetic-new'};
  const change=await run('password-change',200,{method:'PUT',path:'/auth/v1/user',data:{...password,email:'ignored'}});
  assert.deepEqual(await change.req.json(),password);
  const logout=await run('logout',204,{path:'/auth/v1/logout?scope=local',reply:new Response(null,{status:204})});
  assert.deepEqual(await logout.req.json(),{});
});

test('minutes use a fixed private bucket, binary contents and one deletion target',async()=>{
  const file='case/drive/1/2026-12-28/subfolder/report.pdf';
  const base='/storage/v1/object/',bucket='bamco-assessment-minutes';
  const data=Uint8Array.of(0,127,255);
  const upload=await run('minutes',200,{file,path:base+bucket+'/'+file,data,headers:{'Content-Type':'application/pdf','x-upsert':'true'}});
  assert.equal(upload.req.headers.get('x-upsert'),'false');
  assert.equal(upload.req.headers.get('content-type'),'application/pdf');
  assert.deepEqual(new Uint8Array(await upload.req.arrayBuffer()),data);
  const download=await run('minutes',200,{file,method:'GET',path:base+'authenticated/'+bucket+'/'+file,reply:new Response(data)});
  assert.deepEqual(new Uint8Array(await download.res.arrayBuffer()),data);
  const remove=await run('minutes',200,{file,method:'DELETE',path:base+bucket,data:{prefixes:['ignored']}});
  assert.deepEqual(await remove.req.json(),{prefixes:[file]});
  for(const bad of ['','report.html','./report.pdf','/report.pdf'])await run('minutes',400,{file:bad});
});
