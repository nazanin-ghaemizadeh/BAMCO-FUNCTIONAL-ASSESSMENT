-- New questions can enter the bank only together with confirmed case assignments.
-- Their bank days are metadata, not defaults for other cases.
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
   select coalesce(jsonb_agg(jsonb_build_object('day',substring(key from '[0-9]+$')::int,'route',coalesce(nullif(value->>'route',''),concat_ws(' — ',nullif(value->>'origin',''),nullif(value->>'destination',''))),'routeId',coalesce(value->>'roadType',value->>'routeId','')) order by key),'[]') into days
   from jsonb_each(coalesce(a.snapshot->'missions','{}')) where key ~ '^comprehensive:day-[1-9][0-9]*$';
 else days:='[{"day":null,"route":"","routeId":"stationary"}]';end if;
 select coalesce(jsonb_agg(jsonb_build_object('day',value->'day','phase',value->'phase','route',coalesce(value->>'route',''),'road',coalesce(value->>'type',''),
  'roads',(select coalesce(jsonb_agg(distinct r),'[]') from (select value->>'routeId' r union all select l->>'routeId' from jsonb_array_elements(coalesce(value->'legs','[]')) l) x where r in ('urban','rural','hot','mountain','offroad','stationary')))),'[]') into days from jsonb_array_elements(days);
 with source as (
   select coalesce(b.id,s.id) bank_id,coalesce(s.definition,'{}')||coalesce(b.definition,'{}')||jsonb_build_object('equipment',coalesce('{"CR-0263":["F494"],"QB-1283c690-bb70-449a-a79c-b75167528502":["F494"],"QB-12bad925-d36a-438c-975a-1b812bc1b273":["F494"],"CR-0264":["F495","F496","F497"],"CR-0270":["F495","F496","F497"],"CR-0265":["F447"],"CR-0268":["F447"],"QB-0b667300-8549-4e53-848b-2d73512f67f2":["F447"],"CR-0598":["F498"],"QB-a9fd07da-0839-4cb0-9ece-b2b5678b49f6":["F498"],"QB-adc92511-a957-43bf-9ed5-21765c90df6c":["F498"],"QB-ae5e6e0e-e8f4-4b34-80fd-93e22b907c30":["F498"],"QB-aee0ce0d-dc67-4946-a1cd-3c5fb70a61a1":["F498"],"QB-134662f9-a475-4366-9824-e340809e82cf":["F495"],"QB-135edb05-bb3a-41ef-b840-3bbc3e31f61c":["F497"],"QB-17272018-4b61-487f-bbaa-de70b003f5a0":["F496"],"QB-1b623db1-6916-44e7-ba66-ef72a7b7a51d":["F449"],"QB-082926fb-d432-49ad-8a69-d3bd69f10d9d":["F503"],"QB-929d409c-2f40-4a46-aea0-8d26577744f0":["F499"],"QB-fb149545-507e-478c-9149-71048097f2a3":["F505"]}'::jsonb->coalesce(b.id,s.id),'[]'::jsonb)) as d
   from private.bamco_alignment_catalog s full join private.bamco_question_bank b on b.id=s.id
 ), eligible as (
   select bank_id,d,bank_id||case when d->>'meaningVersion' is not null then '~'||(d->>'meaningVersion') else '' end as id
   from source where coalesce(d->>'active','true')<>'false'
    and (section='drive' or d->>'alignmentOnly' is distinct from 'true')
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
    case when section='drive' then (d->>'alignmentOnly' is distinct from 'true' and d->'scope' ? 'drive' and d->'days' @> jsonb_build_array(p->'day')) or
      coalesce(a.snapshot->'missions'->'alignment:general'->'assignments','[]') @> jsonb_build_array(jsonb_build_object('id',id,'day',p->'day','section','drive')) else true end as present
   from eligible e cross join jsonb_array_elements(days) p
   where section='supplementary' or jsonb_array_length(coalesce(d->'routeIds','[]'))=0 or exists(select 1 from jsonb_array_elements_text(p->'roads') r where d->'routeIds' ? r)
 ), options as (
   select * from slots where coalesce(a.snapshot->'missions'->'excluded:general'->>key,'false')<>'true'
 ), grouped_options as (
   select id,jsonb_agg(jsonb_build_object('day',p->'day','key',key,'existing',present,'answered',coalesce(a.snapshot->'records'->key->>'score','') not in ('','0')) order by (p->>'day')::int) as items from options group by id
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'bankId',e.bank_id,'title',e.d->>'name','criterion',e.d->>'cat','subcriterion',e.d->>'sub',
   'alignmentOnly',coalesce(e.d->'alignmentOnly','false'),'profile',e.d->>'profile','method',e.d->>'measure','roadIds',coalesce(e.d->'routeIds','[]'),'stationary',coalesce(e.d->'stationary','false'),'version',encode(sha256(convert_to(e.d::text,'UTF8')),'hex'),
   'options',coalesce(o.items,'[]')) order by e.id),'[]') into bank from eligible e left join grouped_options o on o.id=e.id;
 -- Follow the same phase count and four-phase default as the question bank.
 return jsonb_build_object('active',true,'canApprove',actor->>'admin'='true','section',section,
  'phaseCount',coalesce((select (definition->>'phaseCount')::int from private.bamco_functional_settings
    where kind='durability' and definition->>'phaseCount' ~ '^([1-9][0-9]?|100)$'),4),
  'vehicle',jsonb_build_object('cls',coalesce(cfg->>'vclass','M1'),'body',body,'power',coalesce(cfg->>'power','ICE'),'gear',gear,'drive',drive),
  'revision',a.revision,'bank',bank,'days',days);
end;
$$;

-- Ignore orthographic variants, punctuation and spacing, retaining letters and digits.
create or replace function private.bamco_alignment_title_key(title text)
returns text language sql immutable strict set search_path='' as $$
 select regexp_replace(lower(translate(title,U&'\064A\0643\0629\06C0\06BE۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','یکههه01234567890123456789')),
   U&'[[:space:][:punct:]\0640\064B-\065F\200B-\200F\FEFF]+','','g');
$$;
revoke all on function private.bamco_alignment_title_key(text) from public,anon,authenticated;

-- Only pass validated bank fields to the ordinary bank save function. The caller
-- controls the selected days, never the ID, score, approval status or scope.
create or replace function private.bamco_alignment_definition(d jsonb, selected_days jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare
 field text;
 choices jsonb;
 allowed jsonb;
 route_label text;
 classification jsonb;
begin
 if jsonb_typeof(d) is distinct from 'object' or octet_length(d::text)>26000 then return null;end if;
 if d - array['name','cat','sub','profile','measure','stationary','routeIds','loadConditions','vehicle'] <> '{}'::jsonb
    or jsonb_typeof(d->'stationary') is distinct from 'boolean'
    or jsonb_typeof(d->'vehicle') is distinct from 'object' then return null;end if;
 if (d->'vehicle') - array['cls','body','power','gear','drive'] <> '{}'::jsonb then return null;end if;
 foreach field in array array['name','cat','sub','profile','measure'] loop
  if jsonb_typeof(d->field) is distinct from 'string' or length(d->>field)>5000
     or private.bamco_alignment_title_key(d->>field)='' then return null;end if;
  d:=jsonb_set(d,array[field],to_jsonb(btrim(d->>field)));
 end loop;
 -- Preserve canonical criterion keys and normalize generated free text.
 foreach field in array array['name','profile','measure'] loop
  d:=jsonb_set(d,array[field],to_jsonb(regexp_replace(translate(d->>field,U&'\064A\0643\0629\06C0\06BE','یکههه'),U&'ه[\0654\0655]+','ه','g')));
 end loop;
 -- Some legacy labels contain trailing spaces. Align with the exact existing
 -- criterion pair so the new item stays in the same filter and score group.
 select jsonb_build_object('cat',cat,'sub',sub) into classification from (
  select coalesce(b.definition->>'cat',c.definition->>'cat') cat,
         coalesce(b.definition->>'sub',c.definition->>'sub') sub
  from private.bamco_alignment_catalog c full join private.bamco_question_bank b on c.id=b.id
 ) pairs where btrim(cat)=d->>'cat' and btrim(sub)=d->>'sub'
 order by length(cat)+length(sub),cat,sub limit 1;
 if not found then return null;end if;
 d:=d||classification;
 for field,allowed in select * from jsonb_each('{
   "cls":["M1","N1"],"body":["Sedan","SUV","Crossover","Pickup","Station","Hatchback"],
   "power":["ICE","HEV","PHEV","BEV","EREV"],"gear":["Manual","Automatic"],
   "drive":["FWD","RWD","AWD","4WD"],"routeIds":["urban","rural","hot","mountain","offroad"],
   "loadConditions":["وزن خالص خودرو","فقط راننده","سرنشینان کامل","بار کامل","بار کامل صندوق","بدون بار صندوق","نیمه بار","بار یدک"]
 }'::jsonb) loop
  choices:=case when field in ('routeIds','loadConditions') then d->field else d->'vehicle'->field end;
  if jsonb_typeof(choices) is distinct from 'array' then return null;end if;
  if (choices='[]' and (field<>'routeIds' or d->>'stationary'<>'true'))
     or not (choices <@ allowed)
     or exists(select 1 from jsonb_array_elements(choices) v where jsonb_typeof(v)<>'string')
     or jsonb_array_length(choices)<>(select count(distinct value) from jsonb_array_elements(choices)) then return null;end if;
 end loop;
 if d->'routeIds' ? 'offroad' and not ((d#>'{vehicle,drive}') <@ '["4WD","AWD"]'::jsonb) then return null;end if;
 select string_agg(case road
  when 'urban' then 'شهری' when 'rural' then 'برون‌شهری' when 'mountain' then 'کوهستانی'
  when 'hot' then 'گرمسیری' when 'offroad' then 'خارج‌جاده / خاکی' end,' / ' order by pos)
  into route_label from jsonb_array_elements_text(d->'routeIds') with ordinality as r(road,pos);
 return d||jsonb_build_object('active',true,'approved',false,'alignmentOnly',true,
   'scope',jsonb_build_array('drive'),'days',selected_days,
   'route',concat_ws(' / ',route_label,case when d->>'stationary'='true' then 'ایستا / کارگاهی' end),
   'freq',case when d->>'stationary'='true' then 'حین توقف' else 'حین حرکت' end);
end;
$$;
revoke all on function private.bamco_alignment_definition(jsonb,jsonb) from public,anon,authenticated;

create or replace function public.bamco_alignment_approve(args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor jsonb:=private.bamco_actor();
 a public.bamco_assessments;
 op private.bamco_expert_opinions;
 previous private.bamco_alignment_approvals;
 request_uuid uuid:=(args->>'requestId')::uuid;
 creating boolean:=args ? 'newQuestion';
 proposal_source text:=args->>'proposalSource';
 question_key text:=args->>'questionId';
 bank_row jsonb;
 definition_doc jsonb;
 title_key text;
 context jsonb;
 q jsonb;
 slot jsonb;
 selected_day jsonb;
 assignments jsonb;
 doc jsonb;
 added jsonb:='[]';
begin
 if actor is null or actor->>'admin' is distinct from 'true' then raise insufficient_privilege;end if;
 if args ?| array['day','score','comment','performed'] then return '{"error":"proposal_format_changed"}';end if;
 if args->'confirmed' is distinct from 'true'::jsonb or request_uuid is null or jsonb_typeof(args->'days') is distinct from 'array' then raise invalid_parameter_value;end if;
 if jsonb_array_length(args->'days') not between 1 and 365 then raise invalid_parameter_value;end if;
 if exists(select 1 from jsonb_array_elements(args->'days') d where jsonb_typeof(d)<>'number' or d::text !~ '^[1-9][0-9]{0,2}$' or d::text::int>365)
 or (select count(distinct value) from jsonb_array_elements(args->'days'))<>jsonb_array_length(args->'days') then raise invalid_parameter_value;end if;
 select * into a from public.bamco_assessments where id=(args->>'caseId')::uuid for update;
 if not found or a.status<>'active' then return '{"error":"case_closed"}';end if;
 select * into previous from private.bamco_alignment_approvals where request_id=request_uuid;
 if found then
  if previous.assessment_id<>a.id or previous.request_payload is distinct from (args-'revision') then return '{"error":"idempotency_conflict"}';end if;
  select jsonb_build_object('id',b.id,'definition',b.definition,'revision',b.revision,'updatedAt',b.updated_at)
   into bank_row from private.bamco_question_bank b where b.id=split_part(previous.question_id,'~',1)
   and (creating or b.definition->>'alignmentOnly'='true');
  return jsonb_build_object('ok',true,'alreadyApplied',true,'bankRow',bank_row,'case',private.bamco_assessment_impl('open',jsonb_build_object('id',a.id)));
 end if;
 if a.revision is distinct from (args->>'revision')::int then return '{"error":"case_changed"}';end if;
 select * into op from private.bamco_expert_opinions where request_id=(args->>'opinionId')::uuid and assessment_id=a.id and deleted_at is null for share;
 if not found or op.revision is distinct from (args->>'opinionRevision')::int then return '{"error":"opinion_changed"}';end if;
 if a.assessment_type='drive' then perform 1 from private.bamco_functional_settings where kind='drive' for share;end if;
 if creating then
  if a.assessment_type<>'drive' or args ?| array['questionId','questionVersion'] then return '{"error":"invalid_question"}';end if;
  -- The originating review and position outlive edits to the proposed name.
  -- No draft content or opinion text is copied to the day assignments.
  if args ? 'proposalSource' then
   if jsonb_typeof(args->'proposalSource') is distinct from 'string'
      or proposal_source !~ ('^'||op.request_id::text||':[0-9]{1,15}:[0-9]{1,5}$') then return '{"error":"invalid_question"}';end if;
   if a.snapshot#>'{missions,alignment:general,assignments}' @> jsonb_build_array(jsonb_build_object('proposalSource',proposal_source))
      then return '{"error":"proposal_accepted"}';end if;
  end if;
  definition_doc:=private.bamco_alignment_definition(args->'newQuestion',args->'days');
  if definition_doc is null then return '{"error":"invalid_question"}';end if;
  title_key:=private.bamco_alignment_title_key(definition_doc->>'name');
  -- Serialize simultaneous approvals of the same new question across cases.
  perform pg_advisory_xact_lock(hashtextextended('bamco-alignment-question:'||title_key,0));
  if exists (
   select 1 from private.bamco_alignment_catalog c full join private.bamco_question_bank b on b.id=c.id
   where private.bamco_alignment_title_key(coalesce(b.definition->>'name',c.definition->>'name'))=title_key
  ) then return '{"error":"duplicate_question"}';end if;
  question_key:='QB-'||gen_random_uuid()::text;
  bank_row:=public.bamco_question_bank('save',jsonb_build_object('id',question_key,'revision',0,'definition',definition_doc));
  if bank_row->>'id' is distinct from question_key then raise sqlstate 'BA001' using message='question_changed';end if;
 else
  perform 1 from private.bamco_question_bank b where b.id=split_part(question_key,'~',1) for share;
 end if;

 -- Re-read eligibility from the saved bank definition, current vehicle and current road plan.
 -- After the insert, every validation failure must abort the subtransaction.
 context:=public.bamco_alignment_context(a.id);
 select value into q from jsonb_array_elements(context->'bank') where value->>'id'=question_key;
 if creating and q is null then raise sqlstate 'BA001' using message='vehicle_mismatch';end if;
 if q is null or (not creating and q->>'version' is distinct from args->>'questionVersion') then
  raise sqlstate 'BA001' using message='question_changed';
 end if;
 if not creating and q->>'alignmentOnly'='true' then
  select jsonb_build_object('id',b.id,'definition',b.definition,'revision',b.revision,'updatedAt',b.updated_at)
   into bank_row from private.bamco_question_bank b where b.id=q->>'bankId';
 end if;
 doc:=a.snapshot;
 assignments:=coalesce(doc->'missions'->'alignment:general'->'assignments','[]');
 for selected_day in select value from jsonb_array_elements(args->'days') loop
  select value into slot from jsonb_array_elements(q->'options') where value->'day'=selected_day;
  if slot is null then raise sqlstate 'BA001' using message='slot_unavailable';end if;
  if slot->>'existing'='true' then continue;end if;
  if slot->>'answered'='true' then raise sqlstate 'BA001' using message='already_answered';end if;
  if not assignments @> jsonb_build_array(jsonb_build_object('id',q->>'id','day',selected_day,'section',context->>'section')) then
   assignments:=assignments||jsonb_build_array(jsonb_build_object('id',q->>'id','day',selected_day,'section',context->>'section','key',slot->>'key')
     ||case when creating and proposal_source is not null then jsonb_build_object('proposalSource',proposal_source) else '{}'::jsonb end);
   added:=added||jsonb_build_array(selected_day);
  end if;
 end loop;
 if creating and jsonb_array_length(added)<>jsonb_array_length(args->'days') then raise sqlstate 'BA001' using message='slot_unavailable';end if;
 insert into private.bamco_alignment_approvals(request_id,assessment_id,actor_id,opinion_id,opinion_revision,question_id,record_key,day,score,comment,request_payload)
 values(request_uuid,a.id,(actor->>'id')::uuid,op.request_id,op.revision,q->>'id','schedule:'||(q->>'id'),null,null,'',args-'revision');
 if jsonb_array_length(added)>0 then
  doc:=jsonb_set(doc,'{missions}',coalesce(doc->'missions','{}')||jsonb_build_object('alignment:general',jsonb_build_object('assignments',assignments)));
  perform set_config('bamco.alignment_approval','on',true);
  update public.bamco_assessments set snapshot=doc,revision=revision+1,updated_at=now() where id=a.id;
  perform set_config('bamco.alignment_approval','off',true);
 end if;
 return jsonb_build_object('ok',true,'addedDays',added,'bankRow',bank_row,'case',private.bamco_assessment_impl('open',jsonb_build_object('id',a.id)));
exception when sqlstate 'BA001' then
 -- A caught exception rolls back every write in this function, including the bank insert.
 return jsonb_build_object('error',sqlerrm);
end;
$$;
revoke all on function public.bamco_alignment_approve(jsonb),public.bamco_alignment_context(uuid) from public,anon;
grant execute on function public.bamco_alignment_approve(jsonb),public.bamco_alignment_context(uuid) to authenticated;
