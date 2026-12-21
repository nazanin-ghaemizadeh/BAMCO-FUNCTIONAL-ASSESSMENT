-- Local, isolated PostgreSQL test only. The harness must supply mock auth.uid() and private.bamco_actor().
begin;
do $test$
declare
 claims jsonb;
 created jsonb;
 fixture jsonb:='{"setupComplete":true,"config":{"vclass":"M1","body":"Sedan","gear":"Automatic","power":"ICE","driveType":"FWD"},"records":{"drive:3:CR-0457":{"score":8,"note":"original"}},"missions":{}}';
 case_uuid uuid;
 second_case uuid;
 opinion_uuid uuid:=gen_random_uuid();
 second_opinion uuid:=gen_random_uuid();
 request_uuid uuid:=gen_random_uuid();
 ctx jsonb;
 baseline jsonb;
 draft jsonb;
 request jsonb;
 result jsonb;
 q jsonb;
 bank_row jsonb;
 question_id text;
 rows_before bigint;
 rev integer;
 selected jsonb;
 wrong_day integer;
 assignments jsonb;
 title text:='آزمون جدید '||gen_random_uuid()::text;
begin
 if current_setting('bamco.local_mock',true) is distinct from 'on' then raise exception 'Local test harness required';end if;
 -- Entirely synthetic identity. No credentials or real sessions are read.
 claims:=jsonb_build_object('sub','00000000-0000-4000-8000-000000000001','role','authenticated');
 perform set_config('request.jwt.claims',claims::text,true);
 created:=public.bamco_assessment('create',jsonb_build_object('title','ROLLBACK new question A','assessment_type','drive','snapshot',fixture));
 case_uuid:=(created->>'id')::uuid;
 perform public.bamco_expert_opinions('add',jsonb_build_object('id',case_uuid,'request_id',opinion_uuid,'body','عملکرد پدال ترمز در ترافیک نیاز به بررسی دارد.'));
 select snapshot,revision into baseline,rev from public.bamco_assessments where id=case_uuid;
 select count(*) into rows_before from private.bamco_question_bank;
 ctx:=public.bamco_alignment_context(case_uuid);
 if ctx->>'phaseCount' is distinct from '4' then raise exception 'Missing default phase count';end if;
 insert into private.bamco_functional_settings(kind,definition,revision) values ('durability','{"phaseCount":7}',1);
 if public.bamco_alignment_context(case_uuid)->>'phaseCount' is distinct from '7' then raise exception 'Ignored durability settings';end if;
 if ctx->'vehicle' is distinct from '{"cls":"M1","body":"Sedan","gear":"Automatic","power":"ICE","drive":"FWD"}'::jsonb then raise exception 'Missing vehicle data';end if;
 select jsonb_agg(day order by day) into selected from (
   select (d->>'day')::int as day from jsonb_array_elements(ctx->'days') d where d->'roads' ? 'urban' order by 1 limit 2
 ) chosen;
 select (d->>'day')::int into wrong_day from jsonb_array_elements(ctx->'days') d where not(d->'roads' ? 'urban') limit 1;
 select value into q from jsonb_array_elements(ctx->'bank') where coalesce(value->>'criterion','')<>'' and coalesce(value->>'subcriterion','')<>'' and value->>'alignmentOnly'='false' limit 1;
 if q is null or jsonb_array_length(selected) is distinct from 2 or wrong_day is null then raise exception 'Need a bank category, two urban days and one other road';end if;
 draft:=jsonb_build_object('name',title,'cat',q->>'criterion','sub',q->>'subcriterion',
  'profile','پدال ترمز در توقف شهری بررسی شود.','measure','یکنواختی پاسخ پدال بررسی شود.',
  'routeIds','["urban"]'::jsonb,'stationary',false,'loadConditions','["فقط راننده"]'::jsonb,
  'vehicle','{"cls":["M1"],"body":["Sedan"],"gear":["Automatic"],"power":["ICE"],"drive":["FWD"]}'::jsonb);
 request:=jsonb_build_object('caseId',case_uuid,'revision',rev,'requestId',request_uuid,'opinionId',opinion_uuid,'opinionRevision',1,
                            'newQuestion',draft,'days',selected,'confirmed',true,'proposalSource',opinion_uuid::text||':1789000100199:2');

 -- All of these calls must leave the case, bank and approval log unchanged.
 perform set_config('request.jwt.claims','{}',true);
 begin perform public.bamco_alignment_approve(request);raise exception 'Anonymous approval accepted';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',claims::text,true);
 begin perform public.bamco_alignment_approve(request||'{"confirmed":false}');raise exception 'Unconfirmed draft accepted';exception when invalid_parameter_value then null;end;
 result:=public.bamco_alignment_approve(request||'{"score":7}');
 if result->>'error' is distinct from 'proposal_format_changed' then raise exception 'Score accepted';end if;
 result:=public.bamco_alignment_approve(request||jsonb_build_object('revision',rev+1));
 if result->>'error' is distinct from 'case_changed' then raise exception 'Stale case accepted';end if;
 result:=public.bamco_alignment_approve(request||'{"opinionRevision":99}');
 if result->>'error' is distinct from 'opinion_changed' then raise exception 'Stale opinion accepted';end if;
 result:=public.bamco_alignment_approve(request||jsonb_build_object('proposalSource',second_opinion::text||':1789000100199:2'));
 if result->>'error' is distinct from 'invalid_question' then raise exception 'Other opinion source accepted';end if;
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,measure}','""'));
 if result->>'error' is distinct from 'invalid_question' then raise exception 'Empty measurement accepted';end if;
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,loadConditions}','[]'));
 if result->>'error' is distinct from 'invalid_question' then raise exception 'Empty load conditions accepted';end if;
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,sub}',to_jsonb(title)));
 if result->>'error' is distinct from 'invalid_question' then raise exception 'Unknown subcriterion accepted';end if;
 insert into private.bamco_alignment_catalog(id,definition)
 values('CR-9998',jsonb_build_object('cat',draft->>'cat','sub',title||' ','name','Test '||title));
 if private.bamco_alignment_definition(draft||jsonb_build_object('sub',title),selected)->>'sub' is distinct from title||' '
   then raise exception 'Legacy subcriterion key was lost';end if;
 delete from private.bamco_alignment_catalog where id='CR-9998';
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,routeIds}','["offroad"]'));
 if result->>'error' is distinct from 'invalid_question' then raise exception 'Off-road only FWD accepted';end if;
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,routeIds}','["urban","offroad"]'));
 if result->>'error' is distinct from 'invalid_question' then raise exception 'Mixed off-road FWD accepted';end if;
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,vehicle,body}','["Pickup"]'));
 if result->>'error' is distinct from 'vehicle_mismatch' then raise exception 'Wrong vehicle accepted';end if;
 result:=public.bamco_alignment_approve(request||jsonb_build_object('days',selected||jsonb_build_array(wrong_day)));
 if result->>'error' is distinct from 'slot_unavailable' then raise exception 'Wrong road accepted';end if;
 if exists(select 1 from public.bamco_assessments where id=case_uuid and (revision<>rev or snapshot is distinct from baseline))
  or exists(select 1 from private.bamco_alignment_approvals where request_id=request_uuid)
  or (select count(*) from private.bamco_question_bank)<>rows_before then raise exception 'Partial approval leaked';end if;

 result:=public.bamco_alignment_approve(request);
 if result->>'ok' is distinct from 'true' or result->'addedDays' is distinct from selected then raise exception 'Approval failed: %',result->>'error';end if;
 bank_row:=result->'bankRow';question_id:=bank_row->>'id';
 if question_id is null or question_id !~ '^QB-[0-9a-f-]{36}$' or (bank_row->>'revision')::int is distinct from 1
   or bank_row->>'updatedAt' is null or not (bank_row->'definition') @> draft
   or bank_row#>'{definition,days}' is distinct from selected or not (bank_row#>'{definition,scope}' ? 'drive')
   or not (bank_row->'definition') @> '{"active":true,"approved":false,"alignmentOnly":true,"route":"شهری","freq":"حین حرکت"}'::jsonb
   or not exists(select 1 from private.bamco_question_bank b where b.id=question_id and b.definition=bank_row->'definition')
   then raise exception 'Incorrect bank row';end if;
 assignments:=result#>'{case,snapshot,missions,alignment:general,assignments}';
 if jsonb_array_length(assignments) is distinct from 2 or exists(
  select 1 from jsonb_array_elements(selected) day_number where not assignments @> jsonb_build_array(
    jsonb_build_object('id',question_id,'section','drive','day',day_number,'key','drive:'||day_number::text||':'||question_id,'proposalSource',request->'proposalSource'))
 ) then raise exception 'Assignment mismatch';end if;
 if result#>'{case,snapshot,records}' is distinct from baseline->'records' then raise exception 'Scores or notes changed';end if;
 rev:=(result#>>'{case,revision}')::int;
 result:=public.bamco_alignment_approve(request);
 if result->>'alreadyApplied' is distinct from 'true' or result->'bankRow' is distinct from bank_row
  or (result#>>'{case,revision}')::int is distinct from rev then raise exception 'Replay changed the record';end if;
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,name}',to_jsonb(title||' دوم')));
 if result->>'error' is distinct from 'idempotency_conflict' then raise exception 'Changed replay accepted';end if;
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,name}',to_jsonb(title||' تغییر عنوان'))||jsonb_build_object('requestId',gen_random_uuid(),'revision',rev));
 if result->>'error' is distinct from 'proposal_accepted' then raise exception 'Same proposal with changed title accepted twice';end if;
 result:=public.bamco_alignment_approve(jsonb_set(request-'proposalSource','{newQuestion,name}',to_jsonb(upper(title)||' !'))||jsonb_build_object('requestId',gen_random_uuid(),'revision',rev));
 if result->>'error' is distinct from 'duplicate_question' then raise exception 'Duplicate title accepted';end if;
 ctx:=public.bamco_alignment_context(case_uuid);
 select value into q from jsonb_array_elements(ctx->'bank') where value->>'id'=question_id;
 if q->>'alignmentOnly' is distinct from 'true' or
    (select count(*) from jsonb_array_elements(q->'options') o where o->>'existing'='true')<>2 then raise exception 'Assigned state missing';end if;

 -- A second compatible case may reuse the bank entry but must never inherit days.
 created:=public.bamco_assessment('create',jsonb_build_object('title','ROLLBACK new question B','assessment_type','drive','snapshot',fixture));
 second_case:=(created->>'id')::uuid;
 perform public.bamco_expert_opinions('add',jsonb_build_object('id',second_case,'request_id',second_opinion,'body','پاسخ پدال ترمز نیاز به بررسی دارد.'));
 ctx:=public.bamco_alignment_context(second_case);
 select value into q from jsonb_array_elements(ctx->'bank') where value->>'id'=question_id;
 if q is null or exists(select 1 from jsonb_array_elements(q->'options') o where o->>'existing'='true' or (o->>'day')::int=wrong_day)
  then raise exception 'Bank days leaked to second case';end if;
 result:=public.bamco_alignment_approve(jsonb_build_object('caseId',second_case,'revision',ctx->'revision','requestId',gen_random_uuid(),
   'opinionId',second_opinion,'opinionRevision',1,'questionId',question_id,'questionVersion',q->>'version','days',jsonb_build_array(selected->0),'confirmed',true));
 if result->>'ok' is distinct from 'true' or result->'bankRow' is distinct from bank_row
  or result->'addedDays' is distinct from jsonb_build_array(selected->0) then raise exception 'Existing scoped question reuse failed';end if;

 perform public.bamco_assessment('edit',jsonb_build_object('id',case_uuid,'revision',rev,'status','completed'));
 result:=public.bamco_alignment_approve(jsonb_set(request,'{newQuestion,name}',to_jsonb(title||' سوم'))||jsonb_build_object('requestId',gen_random_uuid(),'revision',rev+1));
 if result->>'error' is distinct from 'case_closed' or (select count(*) from private.bamco_question_bank)<>rows_before+1
  or (select count(*) from private.bamco_alignment_approvals where assessment_id=case_uuid)<>1 then raise exception 'Additional row unexpectedly saved';end if;
end;
$test$;
select 'PASS: bank draft validation, case isolation, explicit approval, atomic rollback, retries, deduplication and closed-case protection' result;
rollback;
