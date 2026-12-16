-- Limit the functional assessment application only. Other applications can
-- use the same authentication project and retain their own session rules.
CREATE OR REPLACE FUNCTION private.bamco_actor()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id',u.id,'email',u.email) || (u.raw_app_meta_data->'bamco_functional')
  from auth.users u join auth.sessions s on s.user_id=u.id
  where u.id=(select auth.uid()) and s.id::text=(select auth.jwt()->>'session_id')
    and s.created_at > now() - interval '3 hours'
    and (u.banned_until is null or u.banned_until <= now())
    and jsonb_typeof(u.raw_app_meta_data->'bamco_functional')='object'
    and (not (u.raw_app_meta_data ? 'bamco_functional_since')
      or s.created_at >= (u.raw_app_meta_data->>'bamco_functional_since')::timestamptz);
$function$;

CREATE OR REPLACE FUNCTION public.bamco_access_profile()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  -- The browser uses a duration so differing wall clocks do not extend a session.
  select private.bamco_actor() || jsonb_build_object('sessionRemainingMs',
    floor(extract(epoch from (s.created_at + interval '3 hours' - now())) * 1000))
  from auth.sessions s
  where s.user_id=(select auth.uid()) and s.id::text=(select auth.jwt()->>'session_id');
$function$;

revoke all on function private.bamco_actor() from public, anon, authenticated;
revoke all on function public.bamco_access_profile() from public, anon;
grant execute on function public.bamco_access_profile() to authenticated;
