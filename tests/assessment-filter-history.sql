-- Exercise transitions on a temporary fixture only. No user case is opened or saved.
do $test$
declare doc jsonb; archived jsonb; staff jsonb; merged jsonb; vis jsonb; g jsonb:='["active","drive","equipment-custom"]'::jsonb;
begin
 create temporary table closure_fixture(status text,assessment_type text,snapshot jsonb) on commit drop;
 create trigger closure_fixture_freeze before insert or update of snapshot,status on closure_fixture
   for each row execute function private.bamco_freeze_assessment();
 doc:='{"config":{"driveType":"4WD"},"missions":{"equipment:general":{"F495":"optional","F496":"optional","F497":"required"},"excluded:general":{"drive:1:a":true,"comprehensive:general:b":true}},"records":{"drive:1:a":{"score":8},"comprehensive:general:b":{"score":5}}}';
 insert into closure_fixture values ('active','drive',doc || '{"assessmentFreeze":{"base":"bogus"}}'::jsonb);
 if (select snapshot from closure_fixture) is distinct from doc then raise exception 'untrusted archive';end if;
 update closure_fixture set status='completed' returning snapshot into archived;
 if archived-'assessmentFreeze' is distinct from doc or archived#>>'{assessmentFreeze,base}' is distinct from 'fa-v1'
    or jsonb_array_length(archived#>'{assessmentFreeze,overrides}') is distinct from (select count(*) from private.bamco_question_bank)
    or archived#>'{assessmentFreeze,policy}' ?| array['ids','savedBy']
    or archived#>'{assessmentFreeze,policy,weights}' is distinct from (select definition->'weights' from private.bamco_weighting_policy where singleton and definition->>'method'='bayesian-bwm')
    or archived#>'{assessmentFreeze,driveDays}' is distinct from (select definition->'days' from private.bamco_functional_settings where kind='drive')
    then raise exception 'archive mismatch';end if;
 staff:=private.bamco_view_snapshot(archived,g);
 if staff->'missions' ? 'equipment:general' or staff->'records' ? 'comprehensive:general:b'
    or not (staff->'blockedEquipment' ? 'CR-0264') or staff->'blockedEquipment' ? 'CR-0263'
    or staff->'assessmentFreeze' is distinct from archived->'assessmentFreeze'
    or staff#>'{missions,excluded:general}' is distinct from '{"drive:1:a":true}'::jsonb
    then raise exception 'scope mismatch';end if;
 vis:=private.bamco_view_snapshot(archived,'["results","equipment-custom"]'::jsonb);
 if vis#>'{missions,excluded:general}' is distinct from doc#>'{missions,excluded:general}' then raise exception 'results mismatch';end if;
 update closure_fixture set snapshot='{}';
 if (select snapshot from closure_fixture) is distinct from archived then raise exception 'changed archive';end if;
 update closure_fixture set status='active';
 if (select snapshot from closure_fixture) is distinct from doc then raise exception 'reopen mismatch';end if;
 merged:=private.bamco_merge_snapshot(doc,staff#-'{missions,excluded:general}',g);
 if merged#>'{missions,excluded:general}' is distinct from doc#>'{missions,excluded:general}' then raise exception 'older client cleared exclusions';end if;
 merged:=private.bamco_merge_snapshot(doc,jsonb_set(staff,'{missions,excluded:general}','{"drive:2:q~v":true,"comprehensive:general:c":true}'),g);
 if merged#>'{missions,excluded:general}' is distinct from '{"drive:2:q~v":true,"comprehensive:general:b":true}'::jsonb
    or merged->'records' is distinct from doc->'records' or merged#>'{missions,equipment:general}' is distinct from doc#>'{missions,equipment:general}'
    then raise exception 'unauthorized overwrite';end if;
end
$test$;
