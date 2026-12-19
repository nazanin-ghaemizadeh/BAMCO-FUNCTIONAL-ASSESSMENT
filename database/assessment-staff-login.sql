-- Apply as a single migration. Login attempts are counted without storing
-- passwords, tokens or user IDs. The Auth endpoint still enforces its own limits.
create table if not exists private.bamco_login_limits (
  handle text primary key,
  window_start timestamptz not null,
  attempts integer not null
);
alter table private.bamco_login_limits enable row level security;
revoke all on private.bamco_login_limits from public, anon, authenticated, service_role;
create index if not exists bamco_login_limits_start on private.bamco_login_limits(window_start);

-- Only the sign-in function may prepare the credential expected by Auth.
-- Use the same derivation as bamco_prepare_staff_password, with the password
-- submitted at sign-in. Existing accounts require no change or password reset.
create or replace function public.bamco_staff_login_password(staff_username text, submitted_password text)
returns text language plpgsql security definer set search_path = ''
as $login$
declare
  device_key text;
  attempts_used integer;
begin
  if staff_username is null or staff_username !~ '^[a-z][a-z0-9_]{2,31}$'
     or submitted_password is null or length(submitted_password)<6 or octet_length(submitted_password)>72
     then return null; end if;
  delete from private.bamco_login_limits where window_start<now()-interval '10 minutes';
  insert into private.bamco_login_limits as limits (handle,window_start,attempts)
    values(staff_username,now(),1)
    on conflict(handle) do update set
      window_start=case when limits.window_start<=now()-interval '1 minute' then now() else limits.window_start end,
      attempts=case when limits.window_start<=now()-interval '1 minute' then 1 else limits.attempts+1 end
    returning attempts into attempts_used;
  if attempts_used>10 then raise sqlstate 'PT429' using message='Too many attempts'; end if;

  select s.decrypted_secret::jsonb->>'key' into device_key
    from auth.users u join vault.decrypted_secrets s on s.id=(u.raw_app_meta_data->>'bamco_staff_ref')::uuid
    where u.email=staff_username||'@staff.bamco.invalid'
      and u.raw_app_meta_data#>>'{bamco_functional,username}'=staff_username
      and u.raw_app_meta_data#>>'{bamco_functional,admin}'='false'
      and u.deleted_at is null and s.description='bamco-functional/staff-login/v1';
  -- Unknown and removed handles follow the same Auth exchange.
  device_key:=coalesce(device_key,encode(extensions.gen_random_bytes(24),'hex'));
  return encode(extensions.digest(convert_to(device_key||':'||submitted_password,'UTF8'),'sha256'),'hex');
end;
$login$;
revoke all on function public.bamco_staff_login_password(text,text) from public, anon, authenticated;
grant execute on function public.bamco_staff_login_password(text,text) to service_role;

-- Preserve the existing admin-only editor without returning a sign-in key.
CREATE OR REPLACE FUNCTION public.bamco_staff_credential(staff_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
  if not coalesce((private.bamco_actor()->>'admin')::boolean,false) then raise insufficient_privilege; end if;
  select s.decrypted_secret::jsonb into strict result
    from auth.users u join vault.decrypted_secrets s on s.id=(u.raw_app_meta_data->>'bamco_staff_ref')::uuid
    where u.id=staff_id and (u.raw_app_meta_data->'bamco_functional'->>'admin')::boolean=false
      and u.raw_app_meta_data->'bamco_functional'->>'username' is not null
      and s.description='bamco-functional/staff-login/v1'
      and extensions.crypt(encode(extensions.digest(convert_to((s.decrypted_secret::jsonb->>'key')||':'||
        (s.decrypted_secret::jsonb->>'password'),'UTF8'),'sha256'),'hex'),u.encrypted_password)=u.encrypted_password;
  return jsonb_build_object('password',result->>'password');
end; $function$;
