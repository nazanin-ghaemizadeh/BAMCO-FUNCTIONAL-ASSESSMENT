-- Expert proposal options and approval both call this function. Preserve
-- the legacy day source, role checks and grants. No stored cases are changed.
-- Run as one migration against the existing alignment service.
do $precondition$
begin
 if md5(pg_get_functiondef('public.bamco_alignment_context(uuid)'::regprocedure))
    not in ('73f9ebf933b369d0d89bcb152f8a06f7','f51195b8d4564fb48389cd6152937c99') then
    raise exception 'Alignment context has changed. Review before deploying.';
 end if;
end;
$precondition$;

CREATE OR REPLACE FUNCTION public.bamco_alignment_context(case_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor jsonb:=private.bamco_actor(); a public.bamco_assessments; cfg jsonb; bank jsonb; days jsonb; gear text; drive text; body text; section text; automatic boolean:=false;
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
   automatic:=coalesce(cfg->'drivePlanVersion'='2'::jsonb and jsonb_typeof(cfg->'driveSettings')='object',false);
   if automatic then
     -- Do not offer a legacy date, an unapproved plan or a locked day.
     select coalesce(jsonb_agg(d order by (d->>'day')::int),'[]'::jsonb) into days
     from jsonb_array_elements(coalesce(cfg->'driveDays','[]'::jsonb)) as items(d)
     where cfg->'driveApproved'='true'::jsonb
       and (d->>'day')::int > coalesce((cfg#>>'{driveQuestionLock,count}')::int,0);
   else
     select definition->'days' into days from private.bamco_functional_settings where kind='drive';
     days:=coalesce(days,cfg->'driveDays','[]');
   end if;
 elsif section='durability' then days:=coalesce(a.snapshot->'durabilitySchedule','[]');
 elsif section='comprehensive' then
   select coalesce(jsonb_agg(jsonb_build_object('day',substring(key from '[0-9]+$')::int,'route',coalesce(nullif(value->>'route',''),concat_ws(' — ',nullif(value->>'origin',''),nullif(value->>'destination',''))),'routeId',coalesce(value->>'roadType',value->>'routeId','')) order by key),'[]') into days
   from jsonb_each(coalesce(a.snapshot->'missions','{}')) where key ~ '^comprehensive:day-[1-9][0-9]*$';
 else days:='[{"day":null,"route":"","routeId":"stationary"}]';end if;
 select coalesce(jsonb_agg(jsonb_build_object('day',value->'day','phase',value->'phase','route',coalesce(value->>'route',''),'road',coalesce(value->>'type',''),
  'roads',(select coalesce(jsonb_agg(distinct r),'[]') from (select value->>'routeId' r
     where not automatic or jsonb_array_length(coalesce(value->'legs','[]'))=0
     union all select l->>'routeId' from jsonb_array_elements(coalesce(value->'legs','[]')) l) x where r in ('urban','rural','hot','mountain','offroad','stationary')))),'[]') into days from jsonb_array_elements(days);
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
    and (not automatic or d ? 'meaningVersion' or not coalesce(a.snapshot->'blockedEquipment' ? bank_id,false))
    and (d ? 'meaningVersion' or jsonb_array_length(coalesce(d->'equipment','[]'))=0 or exists (
      select 1 from jsonb_array_elements_text(d->'equipment') e where coalesce(a.snapshot->'missions'->'equipment:general'->>e,'') not in ('required','optional')))
    and (section not in ('supplementary','durability') or private.bamco_question_scope(d)->'scope' ? section)
 ), slots as (
   select e.*,p,
    section||':'||case when section in ('supplementary','comprehensive') then 'general'
      when section='durability' and cfg ? 'durabilityPhaseVersion' then 'phase-'||coalesce(p->>'phase','1') else p->>'day' end||':'||id as key,
    case when section='drive' then (not automatic and d->>'alignmentOnly' is distinct from 'true' and d->'scope' ? 'drive' and d->'days' @> jsonb_build_array(p->'day')) or
      coalesce(a.snapshot->'missions'->'alignment:general'->'assignments','[]') @> jsonb_build_array(jsonb_build_object('id',id,'day',p->'day','section','drive')) else true end as present
   from eligible e cross join jsonb_array_elements(days) p
   where section='supplementary' or jsonb_array_length(coalesce(d->'routeIds','[]'))=0 or exists(select 1 from jsonb_array_elements_text(p->'roads') r where d->'routeIds' ? r)
 ), marked as (
   -- Road slots may carry an @road or @road+road suffix. A manual
   -- assignment uses the base day key, including any meaning version.
   select split_part(k,'@',1) as base_key, bool_or(omitted) as omitted, bool_or(scored) as scored
   from (
     select k,true as omitted,false as scored from jsonb_each(coalesce(a.snapshot#>'{missions,excluded:general}','{}')) ex(k,v)
      where automatic and k like 'drive:%' and v='true'::jsonb
     union all
     select k,false,true from jsonb_each(coalesce(a.snapshot->'records','{}')) rec(k,v)
      where automatic and k like 'drive:%' and coalesce(v->>'score','') not in ('','0')
   ) as evidence group by split_part(k,'@',1)
 ), options as (
   select s.*,coalesce(m.scored,false) or coalesce(a.snapshot->'records'->s.key->>'score','') not in ('','0') as answered
   from slots s left join marked m on m.base_key=s.key
   where not coalesce(m.omitted,false) and coalesce(a.snapshot->'missions'->'excluded:general'->>s.key,'false')<>'true'
 ), grouped_options as (
   select id,jsonb_agg(jsonb_build_object('day',p->'day','key',key,'existing',present,'answered',answered) order by (p->>'day')::int) as items from options group by id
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
$function$
;

do $verify$
begin
 if md5(pg_get_functiondef('public.bamco_alignment_context(uuid)'::regprocedure))
    <> 'f51195b8d4564fb48389cd6152937c99' then
    raise exception 'Unexpected alignment context after deployment';
 end if;
end;
$verify$;
