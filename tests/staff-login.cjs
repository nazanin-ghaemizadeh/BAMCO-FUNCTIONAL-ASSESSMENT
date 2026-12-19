const assert = require('node:assert/strict');
const fs = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const {test} = require('node:test');
const vm = require('node:vm');

const filename = 'supabase/functions/assessment-staff-login/index.ts';
const script = new vm.Script(stripTypeScriptTypes(fs.readFileSync(filename, 'utf8')), {filename});
const origin = 'https://nazanin-ghaemizadeh.github.io';
const env = {
  SUPABASE_URL: 'https://project.invalid',
  SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-key',
  SUPABASE_ANON_KEY: 'synthetic-anon-key',
};
const credentials = {username: 'name', password: 'synthetic-staff-password'};
const derived = 'synthetic-auth-password';
const session = {access_token: 'synthetic-access', refresh_token: 'synthetic-refresh', expires_in: 3600};
const auth = {...session, token_type: 'bearer', user: {
  email: 'name@staff.bamco.invalid',
  app_metadata: {bamco_functional: {username: credentials.username}},
}};

// Each run gets a fresh Deno handler. Even unexpected requests stay in the VM's mock.
async function login(input, ...replies) {
  let handler;
  const calls = [];
  script.runInNewContext({
    Deno: {env: {get: key => env[key]}, serve: fn => {handler = fn;}},
    Request, Response, Headers, URL, AbortSignal, TextEncoder, crypto,
    fetch: async (url, options) => {
      const request = new Request(url, options);
      const reply = replies[calls.length];
      calls.push(request);
      if (reply instanceof Error) throw reply;
      return reply;
    },
  });
  const response = await handler(new Request(env.SUPABASE_URL + '/functions/v1/assessment-staff-login', {
    method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'},
    body: typeof input === 'string' ? input : JSON.stringify(input),
  }));
  assert.equal(calls.length, replies.length, 'Unexpected number of upstream calls');
  const expected = [
    ['/rest/v1/rpc/bamco_staff_login_password', {staff_username: input.username, submitted_password: input.password}],
    ['/auth/v1/token?grant_type=password', {email: auth.user.email, password: derived}],
  ];
  for (const [i, request] of calls.entries()) {
    assert.equal(request.method, 'POST');
    assert.equal(request.url, env.SUPABASE_URL + expected[i][0]);
    assert.deepEqual(await request.json(), expected[i][1]);
  }
  const body = await response.text();
  const exposed = body + JSON.stringify([...response.headers]);
  const privateValues = [env.SUPABASE_SERVICE_ROLE_KEY, credentials.password, derived, auth.user.email];
  if (!response.ok) privateValues.push(session.access_token, session.refresh_token);
  for (const value of privateValues) assert.ok(!exposed.includes(value), 'Private data in login response');
  return {status: response.status, headers: response.headers, body};
}

test('username and password alone return just the session fields', async () => {
  const result = await login(credentials, Response.json(derived), Response.json(auth));
  assert.equal(result.status, 200);
  assert.ok([origin, '*'].includes(result.headers.get('access-control-allow-origin')));
  assert.deepEqual(JSON.parse(result.body), session);
});

test('malformed and incomplete submissions never reach the database', async () => {
  for (const input of ['{', {}, {username: 'name'}, {password: credentials.password}]) {
    const result = await login(input);
    assert.ok(result.status >= 400 && result.status < 500);
  }
});

test('rejected credentials do not trigger a token request', async () => {
  const result = await login(credentials, Response.json(null));
  assert.equal(result.status, 401);
});

test('Auth rate limits reach the client without upstream details', async () => {
  const error = Response.json({message: derived}, {status: 429});
  const result = await login(credentials, Response.json(derived), error);
  assert.equal(result.status, 429);
});

test('unverified or incomplete sessions cannot be issued', async () => {
  for (const reply of [
    {...auth, user: {app_metadata: {bamco_functional: {username: 'someone-else'}}}},
    {...auth, user: {}}, {...auth, access_token: ''}, {...auth, refresh_token: ''}, {...auth, expires_in: undefined},
  ]) {
    const result = await login(credentials, Response.json(derived), Response.json(reply));
    assert.ok(result.status >= 400);
  }
});

test('upstream failures do not expose credentials or service errors', async () => {
  const error = Response.json({message: env.SUPABASE_SERVICE_ROLE_KEY}, {status: 500});
  assert.ok((await login(credentials, error)).status >= 400);
  assert.ok((await login(credentials, Response.json(derived), new Error(derived))).status >= 400);
});

test('the per-handle throttle stops the request before Auth', async () => {
  const result = await login(credentials, Response.json({message:'limited'}, {status:429}));
  assert.equal(result.status, 429);
});

const adminFile = 'supabase/functions/assessment-user-admin/index.ts';
const adminScript = new vm.Script(stripTypeScriptTypes(fs.readFileSync(adminFile,'utf8')), {filename:adminFile});
async function edit(admin, grants) {
  let handler, written;
  const id = '00000000-0000-0000-0000-000000000001';
  adminScript.runInNewContext({
    Deno: {env:{get:key=>env[key]},serve:fn=>{handler=fn;}},
    Request,Response,Headers,TextEncoder,
    fetch: async (url,options)=>{
      const req = new Request(url,options);
      if (url.endsWith('/rpc/bamco_access_profile')) {
        assert.equal(req.headers.get('authorization'),'Bearer mock');
        return Response.json({admin});
      }
      assert.equal(admin,true);
      assert.equal(url,env.SUPABASE_URL+'/auth/v1/admin/users/'+id);
      if (req.method==='GET') return Response.json({app_metadata:{bamco_functional:{
        username:'name',admin:false,grants:['active','results','equipment-custom']
      }}});
      assert.equal(req.method,'PUT');
      written = await req.json();
      return Response.json({});
    }
  });
  const result = await handler(new Request(env.SUPABASE_URL+'/functions/v1/assessment-user-admin',{
    method:'POST',headers:{Authorization:'Bearer mock','Content-Type':'application/json'},
    body:JSON.stringify({name:'Tester',username:'name',id,grants})
  }));
  return {status:result.status,written};
}
test('only an administrator can edit grants and the update does not reset a password',async()=>{
  const all = ['active','history','weighting','observer','setup','drive','durability','static',
    'comprehensive','results','equipment','equipment-custom','questions','routes','prompts',
    'settings-drive','settings-durability','settings-weighting','settings-equipment','logs','settings-custom'];
  assert.equal((await edit(false,all)).status,403);
  assert.equal((await edit(true,['admin'])).status,400);
  const updated=await edit(true,all);
  assert.equal(updated.status,200);
  assert.deepEqual(updated.written.app_metadata.bamco_functional.grants,all);
  assert(!('password' in updated.written));
  const stale=await edit(true,['active','results']);
  assert.deepEqual(stale.written.app_metadata.bamco_functional.grants,['active','results','equipment-custom']);
  const bankOnly=['settings-equipment','settings-custom','equipment-custom'];
  const bank=await edit(true,bankOnly);
  assert.equal(bank.status,200);
  assert.deepEqual(bank.written.app_metadata.bamco_functional.grants,bankOnly);
});
