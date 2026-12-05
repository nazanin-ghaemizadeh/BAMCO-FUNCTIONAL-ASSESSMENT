begin;

create table private.bamco_functional_settings (
  kind text primary key check (kind in ('drive','durability')),
  definition jsonb not null,
  revision integer not null check (revision > 0)
);

create table private.bamco_functional_activity (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  actor_id uuid not null,
  actor_name text not null,
  action text not null,
  section text not null,
  assessment_id uuid
);

alter table private.bamco_functional_settings enable row level security;
alter table private.bamco_functional_activity enable row level security;

create function public.bamco_functional_settings(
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
  if not coalesce((actor->>'admin')::boolean,false) then raise insufficient_privilege; end if;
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

create function public.bamco_functional_activity(
  action text, section text default '', assessment_id uuid default null, before_id bigint default null
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor jsonb := private.bamco_actor();
begin
  if actor is null then raise insufficient_privilege; end if;
  if action = 'list' then
    if not coalesce((actor->>'admin')::boolean,false) then raise insufficient_privilege; end if;
    return (select coalesce(jsonb_agg(to_jsonb(events) order by events.id desc),'[]'::jsonb)
      from (select a.* from private.bamco_functional_activity a
        where before_id is null or a.id < before_id order by a.id desc limit 100) events);
  end if;
  if coalesce(action,'') not in ('login','logout','visit') or section is null or length(section) > 160
    or section !~ '^[a-zA-Z0-9/_-]*$' then raise invalid_parameter_value; end if;
  insert into private.bamco_functional_activity(actor_id,actor_name,action,section,assessment_id)
    values ((actor->>'id')::uuid,coalesce(nullif(actor->>'name',''),actor->>'username',actor->>'email',''),
      action,section,assessment_id);
  return 'true'::jsonb;
end;
$$;

revoke all on function public.bamco_functional_settings(text,text,jsonb,integer),
  public.bamco_functional_activity(text,text,uuid,bigint) from public, anon, authenticated;
grant execute on function public.bamco_functional_settings(text,text,jsonb,integer),
  public.bamco_functional_activity(text,text,uuid,bigint) to authenticated;

-- Allow question assignments for extended drivability plans.
create or replace function public.bamco_question_bank(operation text, args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor jsonb := private.bamco_actor();
  question_id text := args->>'id';
  doc jsonb := args->'definition';
  expected integer := (args->>'revision')::integer;
  result jsonb;
  field text;
begin
  if actor is null then raise insufficient_privilege; end if;
  if operation='list' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'definition',q.definition,
      'revision',q.revision,'updatedAt',q.updated_at) order by q.id),'[]')
      from private.bamco_question_bank q);
  end if;
  if actor->>'admin' is distinct from 'true' and not coalesce(actor->'grants' ? 'setup',false) then
    raise insufficient_privilege;
  end if;
  if operation is distinct from 'save' or question_id is null
    or question_id !~ '^(CR-[0-9]{4}|QB-[0-9a-f-]{36})$'
    or expected is null or expected<0 or jsonb_typeof(doc) is distinct from 'object'
    or octet_length(doc::text)>30000 then
    raise exception 'Invalid question' using errcode='22023';
  end if;
  foreach field in array array['cat','sub','name','profile','measure','route','freq'] loop
    if jsonb_typeof(doc->field) is distinct from 'string' or length(doc->>field)>5000 then
      raise exception 'Invalid question text' using errcode='22023';
    end if;
  end loop;
  if length(btrim(doc->>'name'))=0 or length(btrim(doc->>'cat'))=0 or length(btrim(doc->>'sub'))=0
    or jsonb_typeof(doc->'active') is distinct from 'boolean'
    or jsonb_typeof(doc->'stationary') is distinct from 'boolean'
    or jsonb_typeof(doc->'vehicle') is distinct from 'object' then
    raise exception 'Incomplete question' using errcode='22023';
  end if;
  foreach field in array array['scope','days','routeIds','loadConditions'] loop
    if jsonb_typeof(doc->field) is distinct from 'array' then
      raise exception 'Invalid question list' using errcode='22023';
    end if;
  end loop;
  if exists(select 1 from jsonb_array_elements_text(doc->'scope') v where v not in ('drive','durability','supplementary'))
    or exists(select 1 from jsonb_array_elements_text(doc->'routeIds') v where v not in ('urban','rural','hot','mountain','offroad'))
    or exists(select 1 from jsonb_array_elements(doc->'days') v where jsonb_typeof(v)<>'number' or v::text !~ '^([1-9][0-9]?|[12][0-9]{2}|3[0-5][0-9]|36[0-5])$')
    or exists(select 1 from jsonb_array_elements(doc->'loadConditions') v where jsonb_typeof(v)<>'string' or length(v::text)>120)
    or (doc->'scope' ? 'drive' and jsonb_array_length(doc->'days')=0) then
    raise exception 'Invalid question placement' using errcode='22023';
  end if;
  foreach field in array array['cls','body','power','gear','drive'] loop
    if jsonb_typeof(doc->'vehicle'->field) is distinct from 'array'
      or jsonb_array_length(doc->'vehicle'->field)=0
      or exists(select 1 from jsonb_array_elements(doc->'vehicle'->field) v where jsonb_typeof(v)<>'string' or length(v::text)>100) then
      raise exception 'Invalid vehicle conditions' using errcode='22023';
    end if;
  end loop;
  doc := private.bamco_question_scope(doc) - array['id','sourceId','baseId','checkpoint'];
  if expected=0 then
    insert into private.bamco_question_bank as q(id,definition,updated_by)
      values(question_id,doc,auth.uid()) on conflict (id) do nothing
      returning jsonb_build_object('id',q.id,'definition',q.definition,'revision',q.revision,'updatedAt',q.updated_at) into result;
  else
    update private.bamco_question_bank q set definition=doc,revision=q.revision+1,updated_at=now(),updated_by=auth.uid()
      where q.id=question_id and q.revision=expected
      returning jsonb_build_object('id',q.id,'definition',q.definition,'revision',q.revision,'updatedAt',q.updated_at) into result;
  end if;
  return coalesce(result,'{"conflict":true}'::jsonb);
end;
$$;

commit;
