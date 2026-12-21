-- A dashboard run is indivisible: its cited observations belong to that run.
-- Validate the stored format before comparing instants, including legacy technical
-- runs from before the optional explicit case identifier was recorded.
create or replace function private.bamco_analysis_instant(entry jsonb, case_id uuid, alignment boolean)
returns timestamptz language plpgsql stable strict set search_path='' as $$
declare
 report jsonb:=entry->'report';
 item jsonb;
 pair jsonb;
 refs jsonb:='{}';
begin
 if jsonb_typeof(entry->'at') is distinct from 'string'
   or entry->>'at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
   or ((alignment or entry ? 'caseId') and entry->>'caseId' is distinct from case_id::text)
   then return null;end if;
 if alignment then
  if jsonb_typeof(report->'claims') is distinct from 'array' or report->'claims'='[]'::jsonb
    or jsonb_typeof(report->'omissions') is distinct from 'array'
    or jsonb_typeof(entry->'tests') is distinct from 'array' then return null;end if;
  for item in select value from jsonb_array_elements(entry->'tests') loop
   if jsonb_typeof(item->'title') is distinct from 'string' or jsonb_typeof(item->'citations') is distinct from 'array' then return null;end if;
   for pair in select value from jsonb_array_elements(item->'citations') loop
    if jsonb_typeof(pair) is distinct from 'array' or jsonb_typeof(pair->0) is distinct from 'string'
       or refs ? (pair->>0) or (pair#>'{1,score}' is distinct from 'null'::jsonb and
         (jsonb_typeof(pair#>'{1,score}') is distinct from 'number' or (pair#>>'{1,score}')::numeric not between 1 and 10)) then return null;end if;
    refs:=refs||jsonb_build_object(pair->>0,pair#>'{1,score}');
   end loop;
  end loop;
  for item in select value from jsonb_array_elements(report->'claims') loop
   if jsonb_typeof(item->'quote') is distinct from 'string' or item->>'quote' !~ '[^[:space:]]'
      or jsonb_typeof(item->'reason') is distinct from 'string'
      or coalesce(item->>'verdict','') not in ('aligned','partial','conflict','insufficient')
      or jsonb_typeof(item->'supports') is distinct from 'array' or jsonb_typeof(item->'opposes') is distinct from 'array'
      then return null;end if;
   if exists(select 1 from jsonb_array_elements((item->'supports')||(item->'opposes')) r
             where jsonb_typeof(r)<>'string' or not refs ? (r#>>'{}')) then return null;end if;
   if item->>'verdict'<>'insufficient' and not exists(
     select 1 from jsonb_array_elements_text(case item->>'verdict' when 'aligned' then item->'supports'
      when 'conflict' then item->'opposes' else (item->'supports')||(item->'opposes') end) r where refs->>r is not null
   ) then return null;end if;
  end loop;
  for item in select value from jsonb_array_elements(report->'omissions') loop
   if jsonb_typeof(item->'refs') is distinct from 'array' then return null;end if;
   if exists(select 1 from jsonb_array_elements(item->'refs') r where jsonb_typeof(r)<>'string' or not refs ? (r#>>'{}'))
     or not exists(select 1 from jsonb_array_elements_text(item->'refs') r where (refs->>r)::numeric < 4) then return null;end if;
  end loop;
  -- Version 2 uses the original zero-based claim positions. Multiple claims
  -- may reference one test, but every gap must have a concrete proposal.
  if report->>'coverageVersion'='2' then
   if jsonb_typeof(report->'proposals') is distinct from 'array'
     or coalesce(report->'missingQuestions','[]')<>'[]'::jsonb then return null;end if;
   refs:='{}';
   for item in select value from jsonb_array_elements(report->'proposals') loop
    if jsonb_typeof(item->'claimIndexes') is distinct from 'array' or item->'claimIndexes'='[]'::jsonb
       or (nullif(item->>'questionId','') is null and nullif(item#>>'{newQuestion,name}','') is null)
       then return null;end if;
    for pair in select value from jsonb_array_elements(item->'claimIndexes') loop
     if jsonb_typeof(pair)<>'number' or pair::text !~ '^(0|[1-9][0-9]*)$' or pair::int>=jsonb_array_length(report->'claims') then return null;end if;
     refs:=refs||jsonb_build_object(pair::text,true);
    end loop;
   end loop;
   if exists(select 1 from jsonb_array_elements(report->'claims') with ordinality as c(claim,pos)
     where claim->>'verdict'='insufficient' and not (refs ? ((pos-1)::text))) then return null;end if;
  end if;
 else
  if jsonb_typeof(report->'suggestions') is distinct from 'array' or report->'suggestions'='[]'::jsonb then return null;end if;
  for item in select value from jsonb_array_elements(report->'suggestions') loop
   if jsonb_typeof(item->'improvementOpportunity') is distinct from 'string' or item->>'improvementOpportunity' !~ '[^[:space:]]'
    or jsonb_typeof(item->'probableCauses') is distinct from 'array' then return null;end if;
   if exists(select 1 from jsonb_array_elements(item->'probableCauses') c where jsonb_typeof(c)<>'string') then return null;end if;
  end loop;
 end if;
 return (entry->>'at')::timestamptz;
exception when data_exception then
 -- A malformed date or observation must not block an unrelated save.
 return null;
end;
$$;
revoke all on function private.bamco_analysis_instant(jsonb,uuid,boolean) from public,anon,authenticated;

create or replace function private.bamco_retain_analyses()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 prior jsonb:=old.snapshot#>'{missions,results:general}';
 incoming jsonb:=new.snapshot#>'{missions,results:general}';
 dashboard jsonb;
 missions jsonb;
 item jsonb;
 accepted jsonb:='{}';
 bucket jsonb;
 key_id text;
begin
 if prior->'technicalReview' is not distinct from incoming->'technicalReview'
  and prior->'alignmentReviews' is not distinct from incoming->'alignmentReviews' then return new;end if;
 dashboard:=case when jsonb_typeof(incoming)='object' then incoming else '{}'::jsonb end;
 item:=prior->'technicalReview';
 if coalesce(private.bamco_analysis_instant(item,new.id,false),'-infinity'::timestamptz)
    >=coalesce(private.bamco_analysis_instant(incoming->'technicalReview',new.id,false),'-infinity'::timestamptz) then
  -- Keep opaque older technical formats already stored on this row, never a foreign result.
  if jsonb_typeof(item)='object' and (not item ? 'caseId' or item->>'caseId'=new.id::text) then
   dashboard:=jsonb_set(dashboard,'{technicalReview}',item);
  else dashboard:=dashboard-'technicalReview';end if;
 end if;
 -- Preserve older saved formats too. Only inspect new or changed entries.
 bucket:=prior->'alignmentReviews';
 if jsonb_typeof(bucket)='object' then accepted:=bucket;end if;
 bucket:=incoming->'alignmentReviews';
 if jsonb_typeof(bucket)='object' then
  for key_id,item in select key,value from jsonb_each(bucket) loop
   if item is not distinct from accepted->key_id then continue;end if;
   -- A targeted data migration can attach verified suggestions once without
   -- changing the analysis time, observations, opinion or any verdict.
   if current_setting('bamco.upgrade_proposals',true)='v2'
    and jsonb_typeof(accepted->key_id->'report')='object'
    and (accepted->key_id->'report'->>'coverageVersion') is null
    and item#>>'{report,coverageVersion}'='2' then
    if (item-'report')=((accepted->key_id)-'report')
       and ((item->'report')-array['proposals','missingQuestions','phaseCount','coverageVersion'])=
           ((accepted->key_id->'report')-array['proposals','missingQuestions','phaseCount','coverageVersion'])
       and private.bamco_analysis_instant(item,new.id,true) is not null then
     accepted:=accepted||jsonb_build_object(key_id,item);
     continue;
    end if;
   end if;
   if private.bamco_analysis_instant(item,new.id,true) >
      coalesce(private.bamco_analysis_instant(accepted->key_id,new.id,true),'-infinity'::timestamptz)
   then accepted:=accepted||jsonb_build_object(key_id,item);end if;
  end loop;
 end if;
 if accepted<>'{}'::jsonb then dashboard:=jsonb_set(dashboard,'{alignmentReviews}',accepted);
 elsif dashboard ? 'alignmentReviews' then dashboard:=dashboard-'alignmentReviews';end if;
 if dashboard is not distinct from incoming or (dashboard='{}' and incoming is null) then return new;end if;
 missions:=case when jsonb_typeof(new.snapshot->'missions')='object' then new.snapshot->'missions' else '{}'::jsonb end;
 new.snapshot:=jsonb_set(new.snapshot,'{missions}',jsonb_set(missions,'{results:general}',dashboard));
 return new;
end;
$$;
revoke all on function private.bamco_retain_analyses() from public,anon,authenticated;
create or replace trigger bamco_retain_analyses before update of snapshot on public.bamco_assessments
 for each row when (old.status='active' and new.status='active' and old.id=new.id)
 execute function private.bamco_retain_analyses();
