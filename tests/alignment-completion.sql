begin;
do $test$
declare claims jsonb; actor jsonb; created jsonb; case_uuid uuid; opinion_uuid uuid:=gen_random_uuid(); request_uuid uuid:=gen_random_uuid();
 ctx jsonb; q jsonb; result jsonb; request jsonb; row_doc jsonb; rev int; assignments jsonb;
begin
 select jsonb_build_object('sub',u.id,'session_id',s.id,'role','authenticated') into claims
 from auth.users u join auth.sessions s on s.user_id=u.id where u.raw_app_meta_data->'bamco_functional'->>'admin'='true'
 and s.created_at>now()-interval '3 hours' order by s.created_at desc limit 1;
 if claims is null then raise exception 'No active manager test context';end if;
 perform set_config('request.jwt.claims',claims::text,true);
 created:=public.bamco_assessment('create',jsonb_build_object('title','ROLLBACK completion test','assessment_type','drive','snapshot',
 '{"setupComplete":true,"config":{"vclass":"M1","body":"Sedan","gear":"Automatic","power":"ICE","driveType":"FWD"},"records":{},"missions":{}}'::jsonb));case_uuid:=(created->>'id')::uuid;
 perform public.bamco_expert_opinions('add',jsonb_build_object('id',case_uuid,'request_id',opinion_uuid,'body','سطح روغن ترمز پایین است.'));
 ctx:=public.bamco_alignment_context(case_uuid);
 select value into q from jsonb_array_elements(ctx->'bank') where value->>'id'='CR-0002';
 if q is null or jsonb_array_length(q->'options')<1 then raise exception 'Missing applicable bank question';end if;
 if exists(select 1 from jsonb_array_elements(ctx->'bank') candidate where candidate->>'id'='CR-0267') then raise exception 'Off-road question leaked into FWD';end if;
 select revision into rev from public.bamco_assessments where id=case_uuid;
 request:=jsonb_build_object('caseId',case_uuid,'revision',rev,'requestId',request_uuid,'opinionId',opinion_uuid,'opinionRevision',1,
 'questionId',q->>'id','questionVersion',q->>'version','day',1,'score',3,'comment','Synthetic approved comment','performed',true,'confirmed',true);
 result:=public.bamco_alignment_approve(request||'{"day":999}');
 if result->>'error'<>'slot_unavailable' then raise exception 'Invalid day accepted: %',result;end if;
 result:=public.bamco_alignment_approve(request||'{"questionVersion":"outdated"}');
 if result->>'error'<>'question_changed' then raise exception 'Stale question accepted';end if;
 begin perform public.bamco_alignment_approve(request||'{"performed":false}');raise exception 'Missing execution confirmation accepted';exception when invalid_parameter_value then null;end;
 begin perform public.bamco_alignment_approve(request||'{"confirmed":false}');raise exception 'Missing approval accepted';exception when invalid_parameter_value then null;end;
 result:=public.bamco_alignment_approve(request);
 if result->>'ok'<>'true' then raise exception 'Approval failed: %',result;end if;
 row_doc:=result#>'{case,snapshot}';rev:=(result#>>'{case,revision}')::int;
 if row_doc#>>'{records,drive:1:CR-0002,score}'<>'3' or row_doc#>>'{records,drive:1:CR-0002,note}'<>'Synthetic approved comment' then raise exception 'Wrong saved answer';end if;
 assignments:=row_doc#>'{missions,alignment:general,assignments}';
 if jsonb_array_length(assignments)<>1 then raise exception 'Missing assignment';end if;
 result:=public.bamco_alignment_approve(request);
 if result->>'alreadyApplied'<>'true' or (result#>>'{case,revision}')::int<>rev then raise exception 'Retry not idempotent';end if;
 result:=public.bamco_alignment_approve(request||'{"score":8}');
 if result->>'error'<>'idempotency_conflict' then raise exception 'Changed retry accepted';end if;
 result:=public.bamco_alignment_approve(request||jsonb_build_object('requestId',gen_random_uuid(),'revision',rev));
 if result->>'error' not in ('slot_unavailable','question_changed') then raise exception 'Existing answer overwritten: %',result;end if;
 -- A stale client cannot erase approved assignments or mint an extra one.
 perform public.bamco_assessment('save',jsonb_build_object('id',case_uuid,'revision',rev,'snapshot',jsonb_set(row_doc,'{missions,alignment:general,assignments}','[]')));
 select snapshot,revision into row_doc,rev from public.bamco_assessments where id=case_uuid;
 if row_doc#>'{missions,alignment:general,assignments}'<>assignments then raise exception 'Assignment guard failed';end if;
 perform public.bamco_assessment('edit',jsonb_build_object('id',case_uuid,'revision',rev,'status','completed'));
 result:=public.bamco_alignment_approve(request||jsonb_build_object('revision',rev+1,'requestId',gen_random_uuid()));
 if result->>'error'<>'case_closed' then raise exception 'Closed case accepted';end if;
 perform set_config('request.jwt.claims','{}',true);
 begin perform public.bamco_alignment_approve(request);raise exception 'Anonymous approval accepted';exception when insufficient_privilege then null;end;
end;$test$;
select 'PASS: eligibility, day validation, stale bank, explicit approval, performed check, persistence, duplicate retry, no overwrite, assignment protection, closed case and authentication' result;
rollback;
