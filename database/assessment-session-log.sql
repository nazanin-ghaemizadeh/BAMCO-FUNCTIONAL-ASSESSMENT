begin;

alter table private.bamco_functional_activity add column auth_session_id uuid
  default null;
alter table private.bamco_functional_activity alter column auth_session_id
  set default (nullif(auth.jwt()->>'session_id','')::uuid);
create index bamco_functional_activity_session_idx on private.bamco_functional_activity (auth_session_id,id);
create index bamco_functional_activity_actor_idx on private.bamco_functional_activity (actor_id,id);
create index bamco_functional_activity_login_idx on private.bamco_functional_activity (id desc) where action='login';

create function public.bamco_functional_sessions(
  page_number integer default 1, user_filter text default '',
  from_date date default null, to_date date default null, session_login bigint default null
)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  actor jsonb := private.bamco_actor();
  entry private.bamco_functional_activity;
  next_login bigint;
begin
  if actor is null or (not coalesce((actor->>'admin')::boolean,false) and
    not coalesce((actor->'grants') ? 'logs',false)) then raise insufficient_privilege; end if;
  if session_login is not null then
    select * into entry from private.bamco_functional_activity a where a.id=session_login and a.action='login';
    if not found then return '[]'::jsonb; end if;
    if entry.auth_session_id is null then
      select min(id) into next_login from private.bamco_functional_activity
      where action='login' and actor_id=entry.actor_id and id>entry.id;
    end if;
    return (select coalesce(jsonb_agg(jsonb_build_object('occurred_at',a.occurred_at,'action',a.action,
      'section',a.section,'assessment_id',a.assessment_id) order by a.id),'[]'::jsonb)
      from private.bamco_functional_activity a where a.actor_id=entry.actor_id and a.id>=entry.id and
        (a.auth_session_id=entry.auth_session_id or
        (entry.auth_session_id is null and a.auth_session_id is null and (next_login is null or a.id<next_login))));
  end if;
  if page_number is null or page_number not between 1 and 1000000 or length(user_filter)>120 or
    (from_date is not null and to_date is not null and from_date>to_date) then raise invalid_parameter_value; end if;
  return (with matching as (
    select a.id,a.actor_name,a.occurred_at from private.bamco_functional_activity a
    where a.action='login' and position(lower(trim(coalesce(user_filter,''))) in lower(a.actor_name))>0
      and (from_date is null or a.occurred_at >= (from_date::timestamp at time zone 'Asia/Tehran'))
      and (to_date is null or a.occurred_at < ((to_date+1)::timestamp at time zone 'Asia/Tehran'))
    ), page as (
      select * from matching order by id desc limit 15 offset ((page_number-1)*15)
    )
    select jsonb_build_object('total',(select count(*) from matching),'rows',
      coalesce((select jsonb_agg(to_jsonb(p) order by p.id desc) from page p),'[]'::jsonb)));
end;
$$;
revoke all on function public.bamco_functional_sessions(integer,text,date,date,bigint) from public,anon,authenticated;
grant execute on function public.bamco_functional_sessions(integer,text,date,date,bigint) to authenticated;

create or replace function public.bamco_functional_settings(
  operation text default 'read', kind text default null,
  definition jsonb default null, expected_revision integer default null
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor jsonb := private.bamco_actor();
  result jsonb;
  profile jsonb;
  route jsonb;
  route_id text;
  share_total numeric;
  low_km integer;
  high_km integer;
  step_km integer;
  day_number integer := 0;
begin
  if actor is null then raise insufficient_privilege; end if;
  if operation = 'read' then
    select coalesce(jsonb_object_agg(s.kind,jsonb_build_object('definition',s.definition,'revision',s.revision)), '{}'::jsonb)
      into result from private.bamco_functional_settings s;
    return result;
  end if;
  if not coalesce((actor->>'admin')::boolean,false)
    and not coalesce((actor->'grants') ? ('settings-'||kind),false) then raise insufficient_privilege; end if;
  if operation is distinct from 'save' or expected_revision is null or expected_revision < 0
    or coalesce(kind,'') not in ('drive','durability') or jsonb_typeof(definition) is distinct from 'object'
    or octet_length(definition::text) > 250000 then
    raise invalid_parameter_value;
  end if;
  if kind = 'drive' then
    if jsonb_typeof(definition->'days') is distinct from 'array' then raise invalid_parameter_value; end if;
    if jsonb_array_length(definition->'days') not between 1 and 365 then raise invalid_parameter_value; end if;
    for route in select value from jsonb_array_elements(definition->'days') loop
      day_number := day_number + 1;
      if jsonb_typeof(route->'day') is distinct from 'number'
        or (route->>'day')::integer <> day_number
        or jsonb_typeof(route->'route') is distinct from 'string'
        or length(trim(coalesce(route->>'route',''))) not between 1 and 180
        or length(coalesce(route->>'type','')) > 120
        or jsonb_typeof(route->'km') is distinct from 'number'
        or (route->>'km')::numeric not between 1 and 200000 then
        raise invalid_parameter_value;
      end if;
    end loop;
  else
    low_km := (definition->'range'->>'min')::integer;
    high_km := (definition->'range'->>'max')::integer;
    step_km := (definition->'range'->>'step')::integer;
    if low_km is null or high_km is null or step_km is null
      or low_km < 1 or high_km > 200000 or high_km <= low_km
      or step_km < 1 or step_km > high_km-low_km then
      raise invalid_parameter_value;
    end if;
    if mod(high_km-low_km,step_km) <> 0 then raise invalid_parameter_value; end if;
    foreach profile in array array[definition->'profiles'->'no',definition->'profiles'->'yes'] loop
      share_total := 0;
      foreach route_id in array array['urban','rural','hot','offroad','mountain'] loop
        route := profile->route_id;
        if jsonb_typeof(route->'share') is distinct from 'number'
          or (route->>'share')::numeric not between 0 and 100
          or jsonb_typeof(route->'cap') is distinct from 'number'
          or (route->>'cap')::integer not between 1 and 200000 then
          raise invalid_parameter_value;
        end if;
        share_total := share_total + (route->>'share')::numeric;
      end loop;
      if abs(share_total-100) > 0.000001 then raise invalid_parameter_value; end if;
    end loop;
    if (definition->'profiles'->'no'->'offroad'->>'share')::numeric <> 0 then raise invalid_parameter_value; end if;
  end if;
  if expected_revision = 0 then
    insert into private.bamco_functional_settings as s values (kind,definition,1)
      on conflict on constraint bamco_functional_settings_pkey do nothing returning to_jsonb(s) into result;
  else
    update private.bamco_functional_settings s
      set definition=bamco_functional_settings.definition, revision=s.revision+1
      where s.kind=bamco_functional_settings.kind and s.revision=expected_revision
      returning to_jsonb(s) into result;
  end if;
  return result;
end;
$$;

commit;
