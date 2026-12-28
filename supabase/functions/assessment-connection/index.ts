// Backup entry on this project's own Functions hostname. Supabase Auth validates
// passwords and refresh tokens. Protected requests always use the caller's JWT.
// No service-role key, custom destinations, redirects, or credential logging.
const project = Deno.env.get('SUPABASE_URL')!;
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const origin = 'https://nazanin-ghaemizadeh.github.io';
const cors = {
  'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers':'authorization,content-type,apikey,x-upsert',
  'Access-Control-Max-Age':'600','Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'
};
const rpc = new Set([
  'bamco_access_profile','bamco_functional_activity','bamco_assessment','bamco_assessment_revision',
  'bamco_functional_settings','bamco_live_locations','bamco_functional_sessions','bamco_question_bank',
  'bamco_banks','bamco_equipment_bank','bamco_expert_opinions','bamco_minutes','bamco_weighting',
  'bamco_weighting_policy','bamco_alignment_context','bamco_alignment_proposals','bamco_alignment_approve',
  'bamco_access_users','bamco_remove_access','bamco_staff_credential'
]);
const bucket = 'bamco-assessment-minutes';
const attachment = /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(pdf|docx?|xlsx?|jpe?g|png|webp|heic|heif)$/;
const reply = (status:number,data:object)=>Response.json(data,{status,headers:cors});
const invalid = ()=>reply(400,{error:'invalid_request'});
const notAllowed = ()=>reply(403,{error:'forbidden'});
const unavailable = ()=>reply(503,{error:'unavailable'});

Deno.serve(async (req:Request)=>{
  if(req.headers.get('origin')!==origin)return notAllowed();
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  const params = new URL(req.url).searchParams;
  const op = params.get('op');
  if(!op&&req.method==='GET')return reply(200,{ready:true});
  if(!op)return invalid();
  const headers = new Headers({'apikey':publicKey,'Content-Type':'application/json'});
  const method=req.method;
  const exchange=op==='password'||op==='refresh';
  let path:string, body:BodyInit|null=req.body;
  if(exchange){
    if(method!=='POST'||Number(req.headers.get('content-length'))>8192)return invalid();
    const data=await req.json().catch(()=>null);
    if(op==='password'){
      const email=data?.email,password=data?.password;
      if(typeof email!=='string'||email.length>254||!email.includes('@')||
        email.toLowerCase().endsWith('@staff.bamco.invalid')||typeof password!=='string'||!password||password.length>4096)return invalid();
      path='/auth/v1/token?grant_type=password';
      body=JSON.stringify({email,password});
    }else{
      const token=data?.refresh_token;
      if(typeof token!=='string'||!token||token.length>4096)return invalid();
      path='/auth/v1/token?grant_type=refresh_token';
      body=JSON.stringify({refresh_token:token});
    }
  }else{
    const auth=req.headers.get('authorization')||'';
    if(!/^Bearer [^\s]+$/i.test(auth))return reply(401,{error:'unauthorized'});
    headers.set('Authorization',auth);
    if(rpc.has(op)&&method==='POST'){
      path='/rest/v1/rpc/'+op;
    }else if(op==='logout'&&method==='POST'){
      path='/auth/v1/logout?scope=local';body='{}';
    }else if(op==='password-change'&&method==='PUT'){
      const input=await req.json().catch(()=>null);
      if(typeof input?.password!=='string')return invalid();
      path='/auth/v1/user';
      body=JSON.stringify({password:input.password,current_password:input.current_password});
    }else if(op==='minutes'&&['POST','GET','DELETE'].includes(method)){
      const file=params.get('file')||'';
      if(!attachment.test(file)||file.length>1024)return invalid();
      path='/storage/v1/object/'+(method==='GET'?'authenticated/':'')+bucket;
      if(method==='DELETE')body=JSON.stringify({prefixes:[file]});
      else path+='/'+file;
      if(method==='POST'){
        headers.set('Content-Type',req.headers.get('Content-Type')||'application/octet-stream');
        headers.set('x-upsert','false');
      }
    }else return invalid();
  }
  try{
    const upstream=await fetch(project+path,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(exchange?13000:60000)});
    if(exchange){
      if(!upstream.ok)return reply(upstream.status,{error:upstream.status===429?'rate_limited':upstream.status>=500?'unavailable':'invalid_credentials'});
      const {access_token,refresh_token,expires_in}=await upstream.json();
      if(typeof access_token!=='string'||!access_token||typeof refresh_token!=='string'||
         !refresh_token||!Number.isFinite(expires_in)||expires_in<=0)return unavailable();
      return reply(200,{access_token,refresh_token,expires_in});
    }
    const type=op==='minutes'&&method==='GET'&&upstream.ok?'application/octet-stream':'application/json';
    return new Response(upstream.body,{status:upstream.status,headers:{...cors,'Content-Type':type}});
  }catch{return unavailable()}
});
