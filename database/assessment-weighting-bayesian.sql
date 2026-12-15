-- Apply after assessment-access, assessment-weighting-admin and assessment-weighting-policy.
-- Existing sets stay in place. A panel becomes shareable only via an explicit invitation.
create table if not exists private.bamco_weighting_invites (
  panel_id uuid primary key references private.bamco_weighting_panels(id),
  owner_id uuid not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table private.bamco_weighting_invites enable row level security;
revoke all on private.bamco_weighting_invites from public,anon,authenticated;
create index if not exists bamco_weighting_invites_owner on private.bamco_weighting_invites(owner_id);

-- Only this narrowly scoped RPC is open to guests. Neither their profile nor any
-- existing response can be looked up with just an invitation, even by the same browser.
create or replace function public.bamco_weighting_guest(operation text, args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  target uuid := (args->>'panel')::uuid;
  answer_id uuid;
  edit_key text := args->>'key';
  profile_data jsonb;
  rec jsonb;
begin
  if operation is null or operation not in ('check','create','open','profile','save','save_subcriteria')
    or jsonb_typeof(args) is distinct from 'object' or octet_length(args::text)>40000
    or coalesce(args->>'invite','') !~ '^[0-9a-f]{64}$' then raise insufficient_privilege; end if;
  perform 1 from private.bamco_weighting_invites i
    join private.bamco_weighting_panels p on p.id=i.panel_id
    join auth.users u on u.id=i.owner_id
    where p.id=target and i.revoked_at is null and (u.banned_until is null or u.banned_until<=now())
      and (u.raw_app_meta_data->'bamco_functional'->>'admin'='true'
           or (u.raw_app_meta_data->'bamco_functional'->'grants') ? 'weighting')
      and p.invite_hash=sha256(convert_to(args->>'invite','UTF8'))
    for share of i;
  if not found then raise insufficient_privilege; end if;
  if operation='check' then return '{"active":true}'::jsonb;end if;
  answer_id := (args->>'id')::uuid;
  if answer_id is null or edit_key is null or edit_key !~ '^[0-9a-f]{64}$'
    or edit_key=args->>'invite' then raise insufficient_privilege;end if;
  if operation in ('profile','create') then
    profile_data:=args->'profile';
    if jsonb_typeof(profile_data) is distinct from 'object' or
      (profile_data-array['name','org','position','experience','specialty','other','familiarity']) <> '{}'::jsonb or
      exists (select 1 from jsonb_each(profile_data-'specialty') f where jsonb_typeof(f.value)<>'string')
      or jsonb_typeof(coalesce(profile_data->'specialty','[]'))<>'array'
      or coalesce(profile_data->>'name','') !~ '[^[:space:]]' then raise invalid_parameter_value;end if;
    if exists(select from jsonb_array_elements(profile_data->'specialty') t where t.value::text !~ '^[0-9]$')
      then raise invalid_parameter_value;end if;
  end if;
  if operation='create' then
    -- Serialise new registrations per invitation; repeated requests for the same
    -- id and key are safe to retry after an interrupted HTTP response.
    perform 1 from private.bamco_weighting_panels p where p.id=target for update;
    if not exists(select from private.bamco_weighting_sets s where s.panel_id=target and s.id=answer_id)
      and (select count(*) from private.bamco_weighting_sets s where s.panel_id=target and
        s.created_at > clock_timestamp()-interval '1 minute')>=60 then
      raise exception 'Please retry later' using errcode='P0001';
    end if;
  else
    perform 1 from private.bamco_weighting_sets s where s.id=answer_id and s.panel_id=target
      and s.edit_hash=sha256(convert_to(edit_key,'UTF8')) for update;
    if not found then raise insufficient_privilege;end if;
  end if;
  rec:=private.bamco_weighting_impl(case when operation='save_subcriteria' then 'save' else operation end,
    args - 'manager');
  if rec->>'panel' is distinct from target::text then raise insufficient_privilege;end if;
  return rec-'analyses';
end;
$$;
revoke all on function public.bamco_weighting_guest(text,jsonb) from public,anon,authenticated;
grant execute on function public.bamco_weighting_guest(text,jsonb) to anon,authenticated;

create or replace function public.bamco_weighting(operation text,args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  a jsonb:=private.bamco_actor();
  admin_role boolean:=coalesce(a->>'admin'='true',false);
  actor_id uuid:=(a->>'id')::uuid;
  target uuid;
  rec private.bamco_weighting_sets;
begin
  if actor_id is null or not (admin_role or coalesce((a->'grants') ? 'weighting',false)) then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(args) is distinct from 'object' or octet_length(args::text)>120000 then raise invalid_parameter_value;end if;
  if operation='issue_invite' then
    target:=(args->>'panel')::uuid;
    if target is null or coalesce(args->>'invite','') !~ '^[0-9a-f]{64}$' then raise invalid_parameter_value;end if;
    insert into private.bamco_weighting_panels(id,manager_hash,invite_hash)
      values(target,sha256(convert_to(gen_random_uuid()::text,'UTF8')),sha256(convert_to(args->>'invite','UTF8')))
      on conflict do nothing;
    if found then
      insert into private.bamco_weighting_invites(panel_id,owner_id) values(target,actor_id);
    elsif not exists(select from private.bamco_weighting_invites i join private.bamco_weighting_panels p on p.id=i.panel_id
      where i.owner_id=actor_id and i.panel_id=target and i.revoked_at is null
        and p.invite_hash=sha256(convert_to(args->>'invite','UTF8'))) then raise insufficient_privilege;end if;
    return jsonb_build_object('panel',target);
  elsif operation='list_invites' then
    return (select coalesce(jsonb_agg(jsonb_build_object('panel',i.panel_id,'createdAt',i.created_at,
      'responses',(select count(*) from private.bamco_weighting_sets s where s.panel_id=i.panel_id))
      order by i.created_at desc),'[]'::jsonb) from private.bamco_weighting_invites i
      where i.owner_id=actor_id and i.revoked_at is null);
  elsif operation='revoke_invite' then
    target:=(args->>'panel')::uuid;
    update private.bamco_weighting_invites set revoked_at=now()
      where panel_id=target and owner_id=actor_id;
    if not found then raise insufficient_privilege;end if;
    update private.bamco_weighting_panels set invite_hash=sha256(convert_to(gen_random_uuid()::text,'UTF8')) where id=target;
    return '{"revoked":true}'::jsonb;
  elsif operation='list_subcriteria' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'respondent',s.respondent,'name',s.profile->>'name',
        'created_at',s.created_at,'revision',md5(jsonb_build_array(s.profile,s.forms)::text),
        'completed',(select count(*) from jsonb_object_keys(s.weights)),
        'invited',i.panel_id is not null,'readOnly',not admin_role and i.owner_id=actor_id)
        order by (select count(*) from jsonb_object_keys(s.weights)) desc,s.respondent desc),'[]'::jsonb)
      from private.bamco_weighting_sets s left join private.bamco_weighting_invites i on i.panel_id=s.panel_id
      where not s.is_example and (admin_role or i.owner_id=actor_id
        or s.edit_hash=sha256(convert_to(args->'keys'->>(s.id::text),'UTF8'))));
  elsif operation='open' and not admin_role then
    select s.* into rec from private.bamco_weighting_sets s join private.bamco_weighting_invites i on i.panel_id=s.panel_id
      where i.owner_id=actor_id and s.id=(args->>'id')::uuid and not s.is_example;
    if found then return jsonb_build_object('id',rec.id,'profile',rec.profile,'respondent',rec.respondent,
      'forms',rec.forms,'weights',rec.weights,'readOnly',true);end if;
  elsif operation='bayes_inputs' then
    -- Send only complete comparisons for each section, never the other profile fields.
    return (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.profile->>'name','respondent',s.respondent,
      'forms',usable.forms) order by s.profile->>'name',s.respondent),'[]'::jsonb)
      from private.bamco_weighting_sets s
      left join private.bamco_weighting_invites i on i.panel_id=s.panel_id
      cross join lateral (select jsonb_object_agg(f.key,f.value) forms from jsonb_each(s.forms) f where s.weights ? f.key) usable
      where not s.is_example and usable.forms is not null and (admin_role or i.owner_id=actor_id
        or s.edit_hash=sha256(convert_to(args->'keys'->>(s.id::text),'UTF8'))
        or exists (select 1 from private.bamco_weighting_panels p
          where p.id=s.panel_id and p.manager_hash=sha256(convert_to(args->'managers'->>(p.id::text),'UTF8')))));
  elsif operation='respondent_results' then
    return (select coalesce(jsonb_agg(jsonb_build_object(
        'id',s.id,'name',s.profile->>'name','weights',s.weights-'0'
      ) order by s.profile->>'name',s.respondent),'[]'::jsonb)
      from private.bamco_weighting_sets s
      where not s.is_example and (s.weights-'0') <> '{}'::jsonb
        and (admin_role or exists(select from private.bamco_weighting_invites i where i.panel_id=s.panel_id and i.owner_id=actor_id)
          or s.edit_hash=sha256(convert_to(args->'keys'->>(s.id::text),'UTF8'))
          or exists (select 1 from private.bamco_weighting_panels p
            where p.id=s.panel_id and p.manager_hash=sha256(convert_to(args->'managers'->>(p.id::text),'UTF8')))));
  elsif operation='create' and exists (select from private.bamco_weighting_invites where panel_id=(args->>'panel')::uuid) then
    raise insufficient_privilege;
  end if;
  if operation in ('results_subcriteria','save_subcriteria','delete') then return private.bamco_weighting_subcriteria(operation,args);end if;
  return private.bamco_weighting_impl(operation,args);
end;
$$;
revoke all on function public.bamco_weighting(text,jsonb) from public,anon;
grant execute on function public.bamco_weighting(text,jsonb) to authenticated;
notify pgrst,'reload schema';
