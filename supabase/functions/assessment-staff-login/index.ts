// Password verification and session creation always go through Supabase Auth.
// The browser never needs a device key or the internal staff identity.
const root = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const publicKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const cors = {
  "Access-Control-Allow-Origin":"https://nazanin-ghaemizadeh.github.io",
  "Access-Control-Allow-Headers":"apikey,content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Cache-Control":"no-store"
};
function reply(status: number, data: object) {
  return Response.json(data, {status,headers:cors});
}
const rejected = () => reply(401, {error:"invalid_credentials"});
const limited = () => reply(429, {error:"rate_limited"});
const unavailable = () => reply(503, {error:"unavailable"});

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers:cors});
  if (req.method !== "POST") return reply(405,{error:"method"});
  const body = await req.json().catch(()=>null);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = body?.password;
  if (!/^[a-z][a-z0-9_]{2,31}$/.test(username) || typeof password !== "string" ||
      password.length < 6 || new TextEncoder().encode(password).length > 72) return rejected();
  try {
    const prepared = await fetch(root+"/rest/v1/rpc/bamco_staff_login_password", {
      method:"POST", headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},
      body:JSON.stringify({staff_username:username,submitted_password:password})
    });
    if (prepared.status === 429) return limited();
    if (!prepared.ok) return unavailable();
    const credential = await prepared.json();
    if (typeof credential !== "string" || !credential) return rejected();
    const email = username+"@staff.bamco.invalid";
    const auth = await fetch(root+"/auth/v1/token?grant_type=password", {
      method:"POST", headers:{apikey:publicKey,"Content-Type":"application/json"},
      body:JSON.stringify({email,password:credential})
    });
    if (auth.status === 429) return limited();
    if (!auth.ok) return auth.status >= 500 ? unavailable() : rejected();
    const {user,access_token,refresh_token,expires_in} = await auth.json();
    const staff = user?.app_metadata?.bamco_functional;
    if (user?.email !== email || staff?.username !== username || staff.admin ||
        typeof access_token !== "string" || !access_token || typeof refresh_token !== "string" ||
        !refresh_token || !Number.isFinite(expires_in) || expires_in <= 0) return rejected();
    return reply(200,{access_token,refresh_token,expires_in});
  } catch {
    return unavailable();
  }
});
