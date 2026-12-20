begin;
do $test$
declare claims jsonb; created jsonb; case_uuid uuid; opinion_uuid uuid:=gen_random_uuid(); request_uuid uuid:=gen_random_uuid();
 ctx jsonb; q jsonb; result jsonb; request jsonb; row_doc jsonb; rev int; assignments jsonb; records_before jsonb; mountain jsonb; bad_day int;
begin
 select jsonb_build_object('sub',u.id,'session_id',s.id,'role','authenticated') into claims
 from auth.users u join auth.sessions s on s.user_id=u.id where u.raw_app_meta_data->'bamco_functional'->>'admin'='true'
 and s.created_at>now()-interval '3 hours' order by s.created_at desc limit 1;
 if claims is null then raise exception 'No active manager test context';end if;
 perform set_config('request.jwt.claims',claims::text,true);
 created:=public.bamco_assessment('create',jsonb_build_object('title','ROLLBACK scheduling test','assessment_type','drive','snapshot',
 '{"setupComplete":true,"config":{"vclass":"M1","body":"Sedan","gear":"Automatic","power":"ICE","driveType":"FWD"},"records":{"drive:3:CR-0457":{"score":8,"note":"original"}},"missions":{}}'::jsonb));case_uuid:=(created->>'id')::uuid;
 perform public.bamco_expert_opinions('add',jsonb_build_object('id',case_uuid,'request_id',opinion_uuid,'body','سطح روغن ترمز پایین است.'));
 ctx:=public.bamco_alignment_context(case_uuid);
 select value into q from jsonb_array_elements(ctx->'bank') where value->>'id'='CR-0002';
 if jsonb_array_length(q->'options')<2 then raise exception 'All compatible days missing';end if;
 if exists(select 1 from jsonb_array_elements(ctx->'bank') candidate where candidate->>'id'='CR-0267') then raise exception 'Off-road question leaked into FWD';end if;
 select snapshot->'records',revision into records_before,rev from public.bamco_assessments where id=case_uuid;
 request:=jsonb_build_object('caseId',case_uuid,'revision',rev,'requestId',request_uuid,'opinionId',opinion_uuid,'opinionRevision',1,
 'questionId',q->>'id','questionVersion',q->>'version','days','[1,2]'::jsonb,'confirmed',true);
 result:=public.bamco_alignment_approve(request||'{"score":3,"comment":"should never save"}');
 if result->>'error'<>'proposal_format_changed' then raise exception 'Old scoring request accepted';end if;
 result:=public.bamco_alignment_approve(request||'{"days":[1,365]}');
 if result->>'error'<>'slot_unavailable' then raise exception 'Invalid day accepted';end if;
 if exists(select 1 from public.bamco_assessments where id=case_uuid and snapshot->'missions' ? 'alignment:general') then raise exception 'Partial assignment leaked';end if;
 begin perform public.bamco_alignment_approve(request||'{"days":[1,1]}');raise exception 'Duplicate days accepted';exception when invalid_parameter_value then null;end;
 begin perform public.bamco_alignment_approve(request||'{"days":[]}');raise exception 'Empty days accepted';exception when invalid_parameter_value then null;end;
 begin perform public.bamco_alignment_approve(request||'{"confirmed":false}');raise exception 'Missing approval accepted';exception when invalid_parameter_value then null;end;
 -- A road-specific question must never offer a day of an unrelated road, even at rest.
 select value into mountain from jsonb_array_elements(ctx->'bank') where value->'roadIds'='["mountain"]'::jsonb limit 1;
 if mountain is null then raise exception 'Missing mountain fixture';end if;
 select (value->>'day')::int into bad_day from jsonb_array_elements(ctx->'days') where not(value->'roads' ? 'mountain') limit 1;
 if exists(select 1 from jsonb_array_elements(mountain->'options') o where (o->>'day')::int=bad_day) then raise exception 'Wrong road offered';end if;
 result:=public.bamco_alignment_approve(request||jsonb_build_object('questionId',mountain->>'id','questionVersion',mountain->>'version','days',jsonb_build_array(bad_day)));
 if result->>'error'<>'slot_unavailable' then raise exception 'Wrong road approved';end if;
 result:=public.bamco_alignment_approve(request);
 if result->>'ok'<>'true' then raise exception 'Approval failed: %',result;end if;
 row_doc:=result#>'{case,snapshot}';rev:=(result#>>'{case,revision}')::int;
 if row_doc->'records'<>records_before then raise exception 'Scores or comments changed';end if;
 assignments:=row_doc#>'{missions,alignment:general,assignments}';
 if jsonb_array_length(assignments)<>2 or not assignments @> '[{"id":"CR-0002","day":1},{"id":"CR-0002","day":2}]'::jsonb then raise exception 'Multi-day assignment missing';end if;
 result:=public.bamco_alignment_approve(request);
 if result->>'alreadyApplied'<>'true' or (result#>>'{case,revision}')::int<>rev then raise exception 'Retry not idempotent';end if;
 result:=public.bamco_alignment_approve(request||'{"days":[3]}');
 if result->>'error'<>'idempotency_conflict' then raise exception 'Changed retry accepted';end if;
 result:=public.bamco_alignment_approve(request||jsonb_build_object('requestId',gen_random_uuid(),'revision',rev));
 if result->>'ok'<>'true' or (result#>>'{case,revision}')::int<>rev or jsonb_array_length(result#>'{case,snapshot,missions,alignment:general,assignments}')<>2 then raise exception 'Duplicate assignment created';end if;
 -- A different colleague may view proposals, but cannot approve them.
 perform set_config('request.jwt.claims','{}',true);
 begin perform public.bamco_alignment_approve(request);raise exception 'Anonymous approval accepted';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',claims::text,true);
 perform public.bamco_assessment('edit',jsonb_build_object('id',case_uuid,'revision',rev,'status','completed'));
 result:=public.bamco_alignment_approve(request||jsonb_build_object('revision',rev+1,'requestId',gen_random_uuid()));
 if result->>'error'<>'case_closed' then raise exception 'Closed case accepted';end if;
 -- Comprehensive day forms store the road type and endpoints, not routeId.
 created:=public.bamco_assessment('create',jsonb_build_object('title','ROLLBACK scheduling test comprehensive','assessment_type','comprehensive','snapshot',
 '{"setupComplete":true,"config":{"vclass":"M1","body":"Sedan","gear":"Automatic","power":"ICE","driveType":"FWD"},"records":{},"missions":{"comprehensive:day-1":{"roadType":"urban","origin":"شهر","destination":"شهر"},"comprehensive:day-2":{"roadType":"mountain","origin":"شهر","destination":"گردنه"}}}'::jsonb));
 ctx:=public.bamco_alignment_context((created->>'id')::uuid);
 select value into q from jsonb_array_elements(ctx->'bank') where value->>'id'=mountain->>'id';
 if jsonb_array_length(q->'options')<>1 or q#>>'{options,0,day}'<>'2' then raise exception 'Comprehensive road mismatch';end if;
 if not exists(select 1 from jsonb_array_elements(ctx->'days') d where d->>'day'='2' and d->>'route'='شهر — گردنه') then raise exception 'Comprehensive endpoints missing';end if;

end;$test$;
select 'PASS: multiple road-compatible days, no scores/comments, atomic validation, old-client block, duplicates, explicit approval and closed-case protection' result;
rollback;
