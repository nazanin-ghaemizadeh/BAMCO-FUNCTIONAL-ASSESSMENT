-- Case-specific proposals. No existing assessment is changed by this migration.
create table if not exists private.bamco_alignment_catalog (
 id text primary key, definition jsonb not null
);
create table if not exists private.bamco_alignment_approvals (
 request_id uuid primary key, assessment_id uuid not null references public.bamco_assessments(id) on delete cascade,
 actor_id uuid not null, opinion_id uuid not null, opinion_revision integer not null,
 question_id text not null, record_key text not null, day integer, score numeric, comment text not null,
 request_payload jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table private.bamco_alignment_catalog enable row level security;
alter table private.bamco_alignment_approvals enable row level security;
revoke all on private.bamco_alignment_catalog,private.bamco_alignment_approvals from public,anon,authenticated;
create index if not exists bamco_alignment_approvals_case on private.bamco_alignment_approvals(assessment_id);

create or replace function private.bamco_alignment_allowed(rule jsonb, value text)
returns boolean language sql immutable set search_path='' as $$
 select case when rule is null or rule='"All"' then true
 when jsonb_typeof(rule)='array' then rule ? value
 when rule='"None"' then false
 else value=any(regexp_split_to_array(rule#>>'{}','\s*[/|]\s*')) end;
$$;

create or replace function public.bamco_alignment_context(case_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor jsonb:=private.bamco_actor(); a public.bamco_assessments; cfg jsonb; bank jsonb; days jsonb; gear text; drive text; body text; section text;
begin
 if actor is null or (actor->>'admin' is distinct from 'true' and not coalesce(actor->'grants' ? 'results',false)) then raise insufficient_privilege;end if;
 -- Use the ordinary case gate, including active/history permissions.
 perform public.bamco_assessment('open',jsonb_build_object('id',case_id));
 select * into a from public.bamco_assessments where id=case_id;
 if not found then raise insufficient_privilege;end if;
 if a.status<>'active' then return jsonb_build_object('active',false,'canApprove',false,'bank','[]'::jsonb,'days','[]'::jsonb);end if;
 cfg:=coalesce(a.snapshot->'config','{}');section:=case when a.assessment_type='static' then 'supplementary' else a.assessment_type end;
 gear:=coalesce(cfg->>'gear','Automatic');if gear ~* '^(AT|CVT|DCT|AMT|E-?CVT|[0-9]+AT|[0-9]+DCT)$' then gear:='Automatic';end if;
 drive:=coalesce(cfg->>'driveType',case when cfg->>'twoDiff'='yes' then '4WD' else 'FWD' end);
 body:=coalesce(cfg->>'body','Sedan');if body='Station Wagon' then body:='Station';end if;
 if section='drive' then
   select definition->'days' into days from private.bamco_functional_settings where kind='drive';
   days:=coalesce(days,cfg->'driveDays','[]');
 elsif section='durability' then days:=coalesce(a.snapshot->'durabilitySchedule','[]');
 elsif section='comprehensive' then
   select coalesce(jsonb_agg(jsonb_build_object('day',substring(key from '[0-9]+$')::int,'route',coalesce(value->>'route',''),'routeId',coalesce(value->>'routeId','')) order by key),'[]') into days
   from jsonb_each(coalesce(a.snapshot->'missions','{}')) where key ~ '^comprehensive:day-[1-9][0-9]*$';
 else days:='[{"day":null,"route":"","routeId":"stationary"}]';end if;
 select coalesce(jsonb_agg(jsonb_build_object('day',value->'day','phase',value->'phase','route',coalesce(value->>'route',''),'road',coalesce(value->>'type',''),
  'roads',(select coalesce(jsonb_agg(distinct r),'[]') from (select value->>'routeId' r union all select l->>'routeId' from jsonb_array_elements(coalesce(value->'legs','[]')) l) x where r is not null))),'[]') into days from jsonb_array_elements(days);
 with source as (
   select coalesce(b.id,s.id) bank_id,coalesce(s.definition,'{}')||coalesce(b.definition,'{}')||jsonb_build_object('equipment',coalesce('{"CR-0263":["F494"],"QB-1283c690-bb70-449a-a79c-b75167528502":["F494"],"QB-12bad925-d36a-438c-975a-1b812bc1b273":["F494"],"CR-0264":["F495","F496","F497"],"CR-0270":["F495","F496","F497"],"CR-0265":["F447"],"CR-0268":["F447"],"QB-0b667300-8549-4e53-848b-2d73512f67f2":["F447"],"CR-0598":["F498"],"QB-a9fd07da-0839-4cb0-9ece-b2b5678b49f6":["F498"],"QB-adc92511-a957-43bf-9ed5-21765c90df6c":["F498"],"QB-ae5e6e0e-e8f4-4b34-80fd-93e22b907c30":["F498"],"QB-aee0ce0d-dc67-4946-a1cd-3c5fb70a61a1":["F498"],"QB-134662f9-a475-4366-9824-e340809e82cf":["F495"],"QB-135edb05-bb3a-41ef-b840-3bbc3e31f61c":["F497"],"QB-17272018-4b61-487f-bbaa-de70b003f5a0":["F496"],"QB-1b623db1-6916-44e7-ba66-ef72a7b7a51d":["F449"],"QB-082926fb-d432-49ad-8a69-d3bd69f10d9d":["F503"],"QB-929d409c-2f40-4a46-aea0-8d26577744f0":["F499"],"QB-fb149545-507e-478c-9149-71048097f2a3":["F505"]}'::jsonb->coalesce(b.id,s.id),'[]'::jsonb)) as d
   from private.bamco_alignment_catalog s full join private.bamco_question_bank b on b.id=s.id
 ), eligible as (
   select bank_id,d,bank_id||case when d->>'meaningVersion' is not null then '~'||(d->>'meaningVersion') else '' end as id
   from source where coalesce(d->>'active','true')<>'false'
    and private.bamco_alignment_allowed(d#>'{vehicle,cls}',coalesce(cfg->>'vclass','M1'))
    and private.bamco_alignment_allowed(d#>'{vehicle,body}',body)
    and private.bamco_alignment_allowed(d#>'{vehicle,power}',coalesce(cfg->>'power','ICE'))
    and private.bamco_alignment_allowed(d#>'{vehicle,gear}',gear)
    and private.bamco_alignment_allowed(d#>'{vehicle,drive}',drive)
    and (d->'routeIds'<>'["offroad"]'::jsonb or drive in ('AWD','4WD') or d->'routeIds' is null)
    and (d ? 'meaningVersion' or jsonb_array_length(coalesce(d->'equipment','[]'))=0 or exists (
      select 1 from jsonb_array_elements_text(d->'equipment') e where coalesce(a.snapshot->'missions'->'equipment:general'->>e,'') not in ('required','optional')))
    and (section not in ('supplementary','durability') or private.bamco_question_scope(d)->'scope' ? section)
 ), slots as (
   select e.*,p,
    section||':'||case when section in ('supplementary','comprehensive') then 'general'
      when section='durability' and cfg ? 'durabilityPhaseVersion' then 'phase-'||coalesce(p->>'phase','1') else p->>'day' end||':'||id as key,
    case when section='drive' then (d->'scope' ? 'drive' and d->'days' @> jsonb_build_array(p->'day')) or
      coalesce(a.snapshot->'missions'->'alignment:general'->'assignments','[]') @> jsonb_build_array(jsonb_build_object('id',id,'day',p->'day','section','drive')) else true end as present
   from eligible e cross join jsonb_array_elements(days) p
   where section in ('supplementary','comprehensive') or coalesce((d->>'stationary')::boolean,false)
    or jsonb_array_length(coalesce(d->'routeIds','[]'))=0 or exists(select 1 from jsonb_array_elements_text(p->'roads') r where d->'routeIds' ? r)
 ), marked_slots as (
   select *,bool_or(present) over(partition by id) as scheduled from slots
 ), options as (
   select * from marked_slots where coalesce(a.snapshot->'missions'->'excluded:general'->>key,'false')<>'true'
    and coalesce(a.snapshot->'records'->key->>'score','') in ('','0')
    and (present or not scheduled)
 ), grouped_options as (
   select id,jsonb_agg(jsonb_build_object('day',p->'day','key',key,'existing',present) order by (p->>'day')::int) as items from options group by id
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'bankId',e.bank_id,'title',e.d->>'name','criterion',e.d->>'cat','subcriterion',e.d->>'sub',
   'profile',e.d->>'profile','method',e.d->>'measure','version',encode(sha256(convert_to(e.d::text,'UTF8')),'hex'),
   'options',coalesce(o.items,'[]')) order by e.id),'[]') into bank from eligible e left join grouped_options o on o.id=e.id where o.id is not null or jsonb_array_length(days)=0;
 return jsonb_build_object('active',true,'canApprove',actor->>'admin'='true','section',section,'revision',a.revision,'bank',bank,'days',days);
end;
$$;
revoke all on function public.bamco_alignment_context(uuid) from public,anon;
grant execute on function public.bamco_alignment_context(uuid) to authenticated;

-- Preserve approved assignments even when an older client saves its snapshot.
create or replace function private.bamco_guard_alignment_assignments()
returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(current_setting('bamco.alignment_approval',true),'')<>'on' then
   new.snapshot:=jsonb_set(new.snapshot,'{missions}',coalesce(new.snapshot->'missions','{}')-'alignment:general');
   if tg_op='UPDATE' and old.snapshot->'missions' ? 'alignment:general' then
    new.snapshot:=jsonb_set(new.snapshot,'{missions,alignment:general}',old.snapshot->'missions'->'alignment:general');
   end if;
 end if;
 return new;
end;
$$;
drop trigger if exists bamco_guard_alignment_assignments on public.bamco_assessments;
create trigger bamco_guard_alignment_assignments before insert or update of snapshot on public.bamco_assessments
for each row execute function private.bamco_guard_alignment_assignments();

create or replace function public.bamco_alignment_approve(args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor jsonb:=private.bamco_actor(); a public.bamco_assessments; context jsonb; q jsonb; slot jsonb; op private.bamco_expert_opinions;
 request_uuid uuid:=(args->>'requestId')::uuid; day_value integer:=(args->>'day')::integer; score_value numeric:=(args->>'score')::numeric;
 record_key text; doc jsonb; rec jsonb; assignments jsonb; comment_value text:=coalesce(args->>'comment','');
begin
 if actor is null or actor->>'admin' is distinct from 'true' then raise insufficient_privilege;end if;
 if args->'confirmed' is distinct from 'true'::jsonb or request_uuid is null or length(comment_value)>12000 or
   (score_value is not null and (score_value<1 or score_value>10 or score_value<>trunc(score_value) or args->'performed' is distinct from 'true'::jsonb)) then raise invalid_parameter_value;end if;
 select * into a from public.bamco_assessments where id=(args->>'caseId')::uuid for update;
 if not found or a.status<>'active' then return '{"error":"case_closed"}';end if;
 if exists(select 1 from private.bamco_alignment_approvals where request_id=request_uuid and assessment_id=a.id) then
   if exists(select 1 from private.bamco_alignment_approvals where request_id=request_uuid and request_payload is distinct from (args-'revision')) then return '{"error":"idempotency_conflict"}';end if;
   return jsonb_build_object('ok',true,'alreadyApplied',true,'case',private.bamco_assessment_impl('open',jsonb_build_object('id',a.id)));end if;
 if a.revision is distinct from (args->>'revision')::int then return '{"error":"case_changed"}';end if;
 select * into op from private.bamco_expert_opinions where request_id=(args->>'opinionId')::uuid and assessment_id=a.id and deleted_at is null;
 if not found or op.revision is distinct from (args->>'opinionRevision')::int then return '{"error":"opinion_changed"}';end if;
 context:=public.bamco_alignment_context(a.id);
 select value into q from jsonb_array_elements(context->'bank') where value->>'id'=args->>'questionId';
 if q is null or q->>'version' is distinct from args->>'questionVersion' then return '{"error":"question_changed"}';end if;
 select value into slot from jsonb_array_elements(q->'options') where (value->>'day')::int is not distinct from day_value;
 if slot is null then return '{"error":"slot_unavailable"}';end if;
 record_key:=slot->>'key';doc:=a.snapshot;
 rec:=coalesce(doc->'records'->record_key,'{}');
 if coalesce(rec->>'score','') not in ('','0') then return '{"error":"already_answered"}';end if;
 if coalesce(rec->>'note','')<>'' and comment_value<>'' then comment_value:=(rec->>'note')||E'\n'||comment_value;
 elsif comment_value='' then comment_value:=coalesce(rec->>'note','');end if;
 rec:=rec||jsonb_build_object('note',comment_value,'updatedAt',now());
 if score_value is not null then rec:=rec||jsonb_build_object('score',score_value);end if;
 doc:=jsonb_set(doc,'{records}',coalesce(doc->'records','{}')||jsonb_build_object(record_key,rec));
 assignments:=coalesce(doc->'missions'->'alignment:general'->'assignments','[]');
 if not assignments @> jsonb_build_array(jsonb_build_object('id',q->>'id','day',day_value,'section',context->>'section')) then
  assignments:=assignments||jsonb_build_array(jsonb_build_object('id',q->>'id','day',day_value,'section',context->>'section','key',record_key));end if;
 doc:=jsonb_set(doc,'{missions}',coalesce(doc->'missions','{}')||jsonb_build_object('alignment:general',jsonb_build_object('assignments',assignments)));
 insert into private.bamco_alignment_approvals(request_id,assessment_id,actor_id,opinion_id,opinion_revision,question_id,record_key,day,score,comment,request_payload)
 values(request_uuid,a.id,(actor->>'id')::uuid,op.request_id,op.revision,q->>'id',record_key,day_value,score_value,comment_value,args-'revision');
 perform set_config('bamco.alignment_approval','on',true);
 update public.bamco_assessments set snapshot=doc,revision=revision+1,updated_at=now() where id=a.id;
 perform set_config('bamco.alignment_approval','off',true);
 return jsonb_build_object('ok',true,'case',private.bamco_assessment_impl('open',jsonb_build_object('id',a.id)));
end;
$$;
revoke all on function public.bamco_alignment_approve(jsonb) from public,anon;
grant execute on function public.bamco_alignment_approve(jsonb) to authenticated;
revoke all on function private.bamco_alignment_allowed(jsonb,text),private.bamco_guard_alignment_assignments() from public,anon,authenticated;
