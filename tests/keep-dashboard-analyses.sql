-- Run only against an isolated test database. All fixtures are synthetic and rolled back.
begin;
do $test$
declare
 cid uuid:=gen_random_uuid();
 other_id uuid:=gen_random_uuid();
 tech jsonb:='{"at":"2026-12-21T12:00:00.001Z","report":{"suggestions":[{"improvementOpportunity":"legacy","probableCauses":[]}]}}';
 aligned jsonb:='{"at":"2026-12-21T12:00:00.001Z","tests":[{"title":"Test","citations":[["T1.1",{"score":3}]]}],"report":{"claims":[{"quote":"Opinion","verdict":"aligned","reason":"Test","supports":["T1.1"],"opposes":[]}],"omissions":[{"refs":["T1.1"]}]}}';
 initial jsonb;
 incoming jsonb;
 loaded jsonb;
 newer jsonb;
 gap jsonb;
 completed jsonb;
begin
 if current_setting('bamco.local_mock',true) is distinct from 'on' then raise exception 'Local test harness required';end if;
 aligned:=aligned||jsonb_build_object('caseId',cid);
 initial:=jsonb_build_object('technicalReview',tech,'alignmentReviews',jsonb_build_object('drive:fa:a',aligned,'drive:en:a',aligned,'drive:fa:b',aligned));
 insert into public.bamco_assessments(id,status,title,snapshot) values
 (cid,'active','Local case',jsonb_build_object('missions',jsonb_build_object('results:general',initial))),
 (other_id,'active','Other case','{}');
 update public.bamco_assessments set snapshot='{"records":{"x":{"score":8}}}' where id=cid returning snapshot into loaded;
 if loaded#>'{missions,results:general}' is distinct from initial or loaded#>>'{records,x,score}' is distinct from '8' then raise exception 'Omitted results were lost';end if;
 foreach incoming in array array[
  '{}'::jsonb, 'null'::jsonb, '{"technicalReview":null,"alignmentReviews":[]}'::jsonb,
  '{"technicalReview":{"at":"2026-12-22T00:00:00Z","report":{"suggestions":[{}]}},"alignmentReviews":{"drive:fa:a":false}}'::jsonb,
  jsonb_build_object('technicalReview',tech||'{"at":"2026-02-31T12:00:00Z"}','alignmentReviews',jsonb_build_object('drive:fa:a',aligned||'{"at":"bogus"}')),
  jsonb_build_object('technicalReview',tech||'{"at":"2026-12-21T15:30:00+03:30"}','alignmentReviews',jsonb_build_object('drive:fa:a',aligned||'{"at":"2026-12-21T15:30:00+03:30"}')),
  jsonb_build_object('technicalReview',tech||'{"model":"tied run"}','alignmentReviews',jsonb_build_object('drive:fa:a',aligned||'{"stamp":"tied run"}')),
  jsonb_build_object('technicalReview',tech||jsonb_build_object('caseId',other_id,'at','2026-12-22T00:00:00Z'),'alignmentReviews',jsonb_build_object('drive:fa:a',aligned||jsonb_build_object('caseId',other_id,'at','2026-12-22T00:00:00Z'))),
  jsonb_build_object('alignmentReviews',jsonb_build_object('drive:fa:a',aligned||'{"at":"2026-12-22T00:00:00Z","tests":[]}'))
 ] loop
  update public.bamco_assessments set snapshot=jsonb_build_object('missions',jsonb_build_object('results:general',incoming)) where id=cid returning snapshot into loaded;
  if loaded#>'{missions,results:general}' is distinct from initial then raise exception 'Unexpected loss or overwrite for %',incoming;end if;
 end loop;
 newer:=aligned||'{"at":"2026-12-21T15:30:01+03:30","stamp":"newer"}';
 incoming:=jsonb_build_object('technicalReview',tech||jsonb_build_object('at','2026-12-21T12:00:05.000Z','caseId',cid,'model','newer'),
    'alignmentReviews',jsonb_build_object('drive:fa:a',newer,'drive:fa:c',newer),'photos','{"cover":"new image"}'::jsonb,'history','[]'::jsonb);
 update public.bamco_assessments set snapshot=jsonb_build_object('missions',jsonb_build_object('results:general',incoming,'other','new'),'records','{"x":{"score":9}}'::jsonb)
 where id=cid returning snapshot into loaded;
 if loaded#>'{missions,results:general}' is distinct from jsonb_set(incoming,'{alignmentReviews}',(initial->'alignmentReviews')||(incoming->'alignmentReviews'))
    or loaded#>>'{missions,other}' is distinct from 'new' or loaded#>>'{records,x,score}' is distinct from '9' then raise exception 'New results or unrelated edits lost';end if;
 update public.bamco_assessments set snapshot=loaded where id=other_id returning snapshot into loaded;
 if loaded#>'{missions,results:general,technicalReview}' is not null or loaded#>'{missions,results:general,alignmentReviews}' is not null then raise exception 'Imported case data';end if;
 gap:=jsonb_set(aligned||jsonb_build_object('caseId',other_id),'{report,claims,0,verdict}','"insufficient"');
 completed:=jsonb_set(gap,'{report}',gap->'report'||'{"coverageVersion":2,"proposals":[{"claimIndexes":[0],"questionId":"CR-0001"}]}'::jsonb);
 if private.bamco_analysis_instant(completed,other_id,true) is null
    or private.bamco_analysis_instant(jsonb_set(completed,'{report,proposals}','[]'),other_id,true) is not null
    or private.bamco_analysis_instant(jsonb_set(completed,'{report,proposals,0,claimIndexes}','[1]'),other_id,true) is not null
    then raise exception 'Coverage validation failed';end if;
 update public.bamco_assessments set snapshot=jsonb_build_object('missions',jsonb_build_object('results:general',
   jsonb_build_object('alignmentReviews',jsonb_build_object('old',gap)))) where id=other_id;
 update public.bamco_assessments set snapshot=jsonb_set(snapshot,'{missions,results:general,alignmentReviews,old}',completed) where id=other_id returning snapshot into loaded;
 if loaded#>'{missions,results:general,alignmentReviews,old}' is distinct from gap then raise exception 'Ordinary write overwrote proposal';end if;
 perform set_config('bamco.upgrade_proposals','v2',true);
 update public.bamco_assessments set snapshot=jsonb_set(snapshot,'{missions,results:general,alignmentReviews,old}',jsonb_set(completed,'{report,claims,0,quote}','"wrong"')) where id=other_id returning snapshot into loaded;
 if loaded#>'{missions,results:general,alignmentReviews,old}' is distinct from gap then raise exception 'Changed finding accepted';end if;
 update public.bamco_assessments set snapshot=jsonb_set(snapshot,'{missions,results:general,alignmentReviews,old}',completed) where id=other_id returning snapshot into loaded;
 if loaded#>'{missions,results:general,alignmentReviews,old}' is distinct from completed then raise exception 'Compatible upgrade rejected';end if;
 perform set_config('bamco.upgrade_proposals','',true);
 update public.bamco_assessments set snapshot='{}',status='completed' where id=cid returning snapshot into loaded;
 if loaded#>'{missions,results:general}' is not null then raise exception 'Touched case on closure';end if;
end;
$test$;
select 'PASS: save omissions, partial writes, invalid timestamps, stale runs, ties, citations, new runs, other updates and closed-case isolation' result;
rollback;
