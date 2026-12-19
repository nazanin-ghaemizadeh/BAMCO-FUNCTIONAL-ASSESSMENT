-- Append-only case opinions are kept apart from the editable assessment snapshot.
-- A stale score or equipment save must never overwrite another person's opinion.
create table private.bamco_expert_opinions (
  assessment_id uuid not null references public.bamco_assessments(id) on delete cascade,
  actor_id uuid not null,
  request_id uuid not null,
  author text not null,
  body text not null check (char_length(body) between 1 and 4000 and body ~ '[^[:space:]‌‍]'),
  created_at timestamptz not null default clock_timestamp(),
  primary key (assessment_id,actor_id,request_id)
);
create index bamco_expert_opinions_by_case on private.bamco_expert_opinions(assessment_id,created_at desc,request_id);
alter table private.bamco_expert_opinions enable row level security;
revoke all on private.bamco_expert_opinions from public,anon,authenticated;
create policy no_direct_opinion_access on private.bamco_expert_opinions
  as restrictive for all to anon,authenticated using(false) with check(false);

-- Only the session wrapper can supply actor. Mirror the progress button's
-- case-type and active/history restrictions, including legacy mixed cases.
create function private.bamco_expert_opinions_impl(actor jsonb, operation text, args jsonb)
returns jsonb language plpgsql set search_path=''
as $opinion$
declare
  grants jsonb:=coalesce(actor->'grants','[]'::jsonb);
  case_id uuid:=(args->>'id')::uuid;
  person uuid:=(actor->>'id')::uuid;
  case_status text;
  kind text;
  entry_id uuid;
  note text;
begin
  if actor is null or person is null then raise insufficient_privilege; end if;
  if operation is null or operation not in ('list','add') or case_id is null or jsonb_typeof(args)<>'object'
    then raise invalid_parameter_value; end if;
  -- Serialize with archive/delete, but permit concurrent authors.
  select a.status,a.assessment_type into case_status,kind from public.bamco_assessments a
    where a.id=case_id for share;
  if not found or (operation='add' and case_status<>'active') then raise insufficient_privilege; end if;
  if actor->>'admin' is distinct from 'true' then
    if not (grants ? (case when case_status='active' then 'active' else 'history' end)) or
       not (grants ? 'results' or
         case when kind is null then grants ?| array['drive','durability','static','comprehensive'] else grants ? kind end)
       then raise insufficient_privilege; end if;
  end if;
  if operation='add' then
    entry_id:=(args->>'request_id')::uuid;
    note:=btrim(args->>'body',E' \t\r\n');
    if entry_id is null or jsonb_typeof(args->'body') is distinct from 'string' or
      char_length(note)>4000 or note !~ '[^[:space:]‌‍]' then raise invalid_parameter_value; end if;
    insert into private.bamco_expert_opinions(assessment_id,actor_id,request_id,author,body)
      values(case_id,person,entry_id,coalesce(nullif(btrim(actor->>'name'),''),nullif(actor->>'username',''),'خبره'),note)
      on conflict (assessment_id,actor_id,request_id) do nothing;
    if not found and not exists(select 1 from private.bamco_expert_opinions o where
      o.assessment_id=case_id and o.actor_id=person and o.request_id=entry_id and o.body=note)
      then raise invalid_parameter_value; end if;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',o.request_id,'body',o.body,
    'author',o.author,'created_at',o.created_at) order by o.created_at desc,o.request_id),'[]'::jsonb)
    from private.bamco_expert_opinions o where o.assessment_id=case_id);
end;
$opinion$;
revoke all on function private.bamco_expert_opinions_impl(jsonb,text,jsonb) from public,anon,authenticated,service_role;

-- The authenticated role already has USAGE on private. Only this function
-- may cross the session boundary, and it accepts no user-supplied identity.
create function private.bamco_session_expert_opinions(operation text,args jsonb)
returns jsonb language sql security definer set search_path=''
as $session$
  select private.bamco_expert_opinions_impl(private.bamco_actor(),operation,args);
$session$;
revoke all on function private.bamco_session_expert_opinions(text,jsonb) from public,anon,service_role;
grant execute on function private.bamco_session_expert_opinions(text,jsonb) to authenticated;

create function public.bamco_expert_opinions(operation text,args jsonb)
returns jsonb language sql security invoker set search_path=''
as $rpc$
  select private.bamco_session_expert_opinions(operation,args);
$rpc$;
revoke all on function public.bamco_expert_opinions(text,jsonb) from public,anon,service_role;
grant execute on function public.bamco_expert_opinions(text,jsonb) to authenticated;
