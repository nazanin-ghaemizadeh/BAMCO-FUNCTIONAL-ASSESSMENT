-- Apply after assessment-expert-opinions.sql. Keep existing API and access checks.
alter table private.bamco_expert_opinions
  add column revision integer not null default 1,
  add column deleted_at timestamptz,
  add column changed_by uuid,
  add constraint bamco_opinion_case_request unique(assessment_id,request_id);

create or replace function private.bamco_expert_opinions_impl(actor jsonb, operation text, args jsonb)
returns jsonb language plpgsql set search_path=''
as $opinion$
declare
  grants jsonb:=coalesce(actor->'grants','[]'::jsonb);
  case_id uuid:=(args->>'id')::uuid;
  person uuid:=(actor->>'id')::uuid;
  is_admin boolean:=coalesce(actor->>'admin'='true',false);
  case_status text;
  kind text;
  entry_id uuid;
  note text;
  expected integer;
  previous private.bamco_expert_opinions;
begin
  if actor is null or person is null then raise insufficient_privilege; end if;
  if operation is null or operation not in ('list','add','update','delete') or case_id is null or jsonb_typeof(args)<>'object'
    then raise invalid_parameter_value; end if;
  select a.status,a.assessment_type into case_status,kind from public.bamco_assessments a
    where a.id=case_id for share;
  if not found or (operation<>'list' and case_status is distinct from 'active') then raise insufficient_privilege; end if;
  if not is_admin then
    if not (grants ? (case when case_status='active' then 'active' else 'history' end)) or
       not (grants ? 'results' or
         case when kind is null then grants ?| array['drive','durability','static','comprehensive'] else grants ? kind end)
       then raise insufficient_privilege; end if;
  end if;
  if operation<>'list' then
    entry_id:=(args->>'request_id')::uuid;
    if entry_id is null then raise invalid_parameter_value; end if;
  end if;
  if operation in ('add','update') then
    note:=btrim(args->>'body',E' \t\r\n');
    if jsonb_typeof(args->'body') is distinct from 'string' or
      char_length(note)>4000 or note !~ '[^[:space:]‌‍]' then raise invalid_parameter_value; end if;
  end if;
  if operation='add' then
    insert into private.bamco_expert_opinions(assessment_id,actor_id,request_id,author,body)
      values(case_id,person,entry_id,coalesce(nullif(btrim(actor->>'name'),''),nullif(actor->>'username',''),'خبره'),note)
      on conflict do nothing;
    if not found and not exists(select 1 from private.bamco_expert_opinions o where
      o.assessment_id=case_id and o.actor_id=person and o.request_id=entry_id and o.body=note and o.deleted_at is null)
      then raise invalid_parameter_value; end if;
  elsif operation in ('update','delete') then
    expected:=(args->>'revision')::integer;
    if expected is null or expected<1 then raise invalid_parameter_value; end if;
    select * into previous from private.bamco_expert_opinions o
      where o.assessment_id=case_id and o.request_id=entry_id for update;
    if not found or not (is_admin or previous.actor_id=person) then raise insufficient_privilege; end if;
    if previous.deleted_at is null and previous.revision=expected then
      update private.bamco_expert_opinions o set
        body=case when operation='update' then note else o.body end,
        deleted_at=case when operation='delete' then clock_timestamp() end,
        revision=o.revision+1, changed_by=person
      where o.assessment_id=case_id and o.request_id=entry_id;
    -- Allow an identical retry after a lost response. Stale writes cannot overwrite another edit.
    elsif previous.revision<>expected+1 or previous.changed_by is distinct from person or
      (operation='delete' and previous.deleted_at is null) or
      (operation='update' and (previous.deleted_at is not null or previous.body is distinct from note)) then
      raise serialization_failure;
    end if;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',o.request_id,'body',o.body,
    'author',o.author,'created_at',o.created_at,'revision',o.revision,
    'can_edit',case_status='active' and (is_admin or o.actor_id=person))
    order by o.created_at desc,o.request_id),'[]'::jsonb)
    from private.bamco_expert_opinions o where o.assessment_id=case_id and o.deleted_at is null);
end;
$opinion$;
revoke all on function private.bamco_expert_opinions_impl(jsonb,text,jsonb) from public,anon,authenticated,service_role;
