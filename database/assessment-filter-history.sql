-- No existing case or approval is rewritten. On closure capture the bank
-- overrides on top of the immutable fa-v1 seed, the effective scoring policy
-- (without expert identities), and the applicable daily programme.
create or replace function private.bamco_freeze_assessment()
returns trigger language plpgsql set search_path to '' as $$
declare bank jsonb; policy jsonb; programme jsonb;
begin
  if new.status='active' then
    new.snapshot:=new.snapshot - 'assessmentFreeze' - 'blockedEquipment';
    return new;
  end if;
  if tg_op='UPDATE' and old.status='completed' then
    -- A metadata edit cannot replace the original archived snapshot.
    new.snapshot:=old.snapshot;
    return new;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'definition',definition) order by id),'[]'::jsonb)
    into bank from private.bamco_question_bank;
  select jsonb_build_object('mode',definition->'mode','method',definition->'method','revision',revision,
    'weights',case when definition->>'method'='bayesian-bwm' then definition->'weights'
       when definition->>'mode'='aggregate' then private.bamco_blend_weights(definition->'expertWeights')
       when definition->>'mode'='expert' then private.bamco_blend_weights('{}'::jsonb,definition->>'expertId')
       else '{}'::jsonb end)
    into policy from private.bamco_weighting_policy where singleton;
  if new.assessment_type='drive' then
    select definition->'days' into programme from private.bamco_functional_settings where kind='drive';
  end if;
  new.snapshot:=jsonb_set(new.snapshot - 'blockedEquipment','{assessmentFreeze}',
    jsonb_build_object('base','fa-v1','overrides',bank,'policy',coalesce(policy,'{"mode":"equal","weights":{}}'::jsonb))
    || case when programme is null then '{}'::jsonb else jsonb_build_object('driveDays',programme) end);
  return new;
end;
$$;
revoke all on function private.bamco_freeze_assessment() from public, anon, authenticated;
drop trigger if exists bamco_freeze_assessment on public.bamco_assessments;
create trigger bamco_freeze_assessment before insert or update of snapshot,status on public.bamco_assessments
  for each row execute function private.bamco_freeze_assessment();

CREATE OR REPLACE FUNCTION private.bamco_view_snapshot(source jsonb, g jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  visible jsonb:=g; out_doc jsonb:='{}'; cfg jsonb; k text; distance jsonb:='{"drive":{},"durability":{}}';
  redact_missions jsonb; report_inputs jsonb;
begin
  if not (g ?| array['setup','drive','durability','static','comprehensive','results']) then
    if not (g ? 'equipment') then return out_doc; end if;
    redact_missions:='{}';
    if source->'missions' ? 'equipment:general' then
      redact_missions:=jsonb_build_object('equipment:general',source#>'{missions,equipment:general}');
    end if;
    return jsonb_build_object('missions',redact_missions);
  end if;
  select coalesce(jsonb_object_agg(key,value),'{}') into cfg from jsonb_each(coalesce(source->'config','{}'))
    where g ? 'setup' or (key='driveDays' and g ?| array['drive','results']) or key=any(array['vclass','body','power','gear','driveType','twoDiff','driveKm','durKm','durDays','startOdo','durabilityPlannerVersion','durabilityPhaseVersion','durabilityPhaseTargets','routeCaps','routeShares','startCity']);
  if g ? 'results' then visible:=g || '["drive","durability","static","comprehensive"]'::jsonb; end if;
  foreach k in array array['drive','durability'] loop
    if visible ? k or (g ? 'setup' and k='durability') then distance:=jsonb_set(distance,array[k],coalesce(source->'mileage'->k,'{}')); end if;
  end loop;
  redact_missions:=private.bamco_scoped_map(source->'missions',g);
  -- Until a manager explicitly sets the new grant, keep existing case access.
  if (g ? 'equipment' or not (g ? 'equipment-custom')) and source->'missions' ? 'equipment:general' then
    redact_missions:=redact_missions || jsonb_build_object('equipment:general',source#>'{missions,equipment:general}');
  end if;
  if g ? 'results' then
    -- Reports require scoring inputs, dates, custom questions and the evaluation log.
    select coalesce(jsonb_object_agg(m.key,(select coalesce(jsonb_object_agg(v.key,v.value),'{}') from jsonb_each(m.value) v
      where v.key in ('date','customTests','updatedAt'))),'{}') into report_inputs
      from jsonb_each(coalesce(source->'missions','{}')) m
      where private.bamco_field_scope(m.key) in ('drive','durability','static','comprehensive')
        and not (g ? private.bamco_field_scope(m.key)) and jsonb_typeof(m.value)='object';
    redact_missions:=report_inputs || redact_missions;
    if source->'missions' ? 'audit:general' then redact_missions:=redact_missions||jsonb_build_object('audit:general',source->'missions'->'audit:general'); end if;
  end if;
  out_doc:=jsonb_build_object('config',cfg,'setupComplete',coalesce(source->'setupComplete','false'),'records',private.bamco_scoped_map(source->'records',visible),
    'missions',redact_missions,'mileage',distance);
  if visible ? 'durability' or g ? 'setup' then
    foreach k in array array['durabilitySchedule','checkpointAssignments'] loop
      if source ? k then out_doc:=out_doc||jsonb_build_object(k,source->k);end if;
    end loop;
  end if;
  if source ? 'assessmentFreeze' then
    out_doc:=out_doc || jsonb_build_object('assessmentFreeze',source->'assessmentFreeze');
  end if;
  if jsonb_typeof(source#>'{missions,excluded:general}')='object' then
    out_doc:=jsonb_set(out_doc,'{missions,excluded:general}',private.bamco_scoped_map(source#>'{missions,excluded:general}',visible));
  end if;
  -- Users without access to the equipment page only receive ineligible question IDs.
  if g ? 'equipment-custom' and not (g ? 'equipment') and visible ?| array['drive','durability','static','comprehensive'] then
    out_doc:=out_doc || jsonb_build_object('blockedEquipment',(
      select coalesce(jsonb_agg(q.key order by q.key),'[]'::jsonb)
      from jsonb_each('{
  "CR-0263": ["F494"],
  "QB-1283c690-bb70-449a-a79c-b75167528502": ["F494"],
  "QB-12bad925-d36a-438c-975a-1b812bc1b273": ["F494"],
  "CR-0264": ["F495",
    "F496",
    "F497"],
  "CR-0270": ["F495",
    "F496",
    "F497"],
  "CR-0265": ["F447"],
  "CR-0268": ["F447"],
  "QB-0b667300-8549-4e53-848b-2d73512f67f2": ["F447"],
  "CR-0598": ["F498"],
  "QB-a9fd07da-0839-4cb0-9ece-b2b5678b49f6": ["F498"],
  "QB-adc92511-a957-43bf-9ed5-21765c90df6c": ["F498"],
  "QB-ae5e6e0e-e8f4-4b34-80fd-93e22b907c30": ["F498"],
  "QB-aee0ce0d-dc67-4946-a1cd-3c5fb70a61a1": ["F498"],
  "QB-134662f9-a475-4366-9824-e340809e82cf": ["F495"],
  "QB-135edb05-bb3a-41ef-b840-3bbc3e31f61c": ["F497"],
  "QB-17272018-4b61-487f-bbaa-de70b003f5a0": ["F496"],
  "QB-1b623db1-6916-44e7-ba66-ef72a7b7a51d": ["F449"],
  "QB-082926fb-d432-49ad-8a69-d3bd69f10d9d": ["F503"],
  "QB-929d409c-2f40-4a46-aea0-8d26577744f0": ["F499"],
  "QB-fb149545-507e-478c-9149-71048097f2a3": ["F505"]
}'::jsonb) q
      where not exists (
        select 1 from jsonb_array_elements_text(q.value) component(id)
        where coalesce(source->'missions'->'equipment:general'->>component.id,'') not in ('required','optional')
      )
    ));
  end if;
  return out_doc;
end;
$function$;

CREATE OR REPLACE FUNCTION private.bamco_merge_snapshot(original jsonb, submitted jsonb, g jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare out_doc jsonb:=original; k text; changed jsonb; writable jsonb; old_fields jsonb; audit jsonb; distance jsonb:=coalesce(original->'mileage','{}');
begin
  if jsonb_typeof(submitted) is distinct from 'object' or octet_length(submitted::text)>12000000 then raise invalid_parameter_value; end if;
  -- An omitted field (older client) must not clear a colleague's selections.
  if g ? 'active' and (g ? 'equipment' or (not (g ? 'equipment-custom') and g ?| array['setup','drive','durability','static','comprehensive','results']))
     and submitted->'missions' ? 'equipment:general' then
    changed:=submitted#>'{missions,equipment:general}';
    if jsonb_typeof(changed) is distinct from 'object' then raise invalid_parameter_value; end if;
    if exists (
      select 1 from jsonb_each(changed) as e
      where e.key !~ '^[FA][0-9]{3,10}$'
         -- Keep existing decisions, but do not add a deleted or unknown item.
         or (e.value is distinct from original->'missions'->'equipment:general'->e.key and
             not exists (select 1 from private.bamco_equipment_bank b where b.id=e.key and not b.deleted))
         or e.value not in ('"present"'::jsonb,'"required"'::jsonb,'"optional"'::jsonb)
    ) then raise invalid_parameter_value; end if;
    out_doc:=jsonb_set(out_doc,'{missions}',coalesce(original->'missions','{}') || jsonb_build_object('equipment:general',changed));
  end if;
  -- Equipment-only editors must leave the entire rest of the snapshot intact.
  if not (g ?| array['setup','drive','durability','static','comprehensive','results']) then return out_doc; end if;
  foreach k in array array['records','missions'] loop
    old_fields:=coalesce(out_doc->k,'{}');
    writable:=private.bamco_scoped_map(old_fields,g);
    changed:=private.bamco_scoped_map(submitted->k,g);
    out_doc:=jsonb_set(out_doc,array[k],(old_fields - array(select jsonb_object_keys(writable))) || changed);
  end loop;
  -- Derive bounded audit entries from the authorized score changes only.
  select jsonb_agg(jsonb_build_object('at',now(),'action','scoreChange','testId',split_part(key,':',3),
    'from',original->'records'->key->'score','to',value->'score')) into audit
  from jsonb_each(private.bamco_scoped_map(submitted->'records',g)) r
    where value->'score' is distinct from original->'records'->key->'score';
  if audit is not null then
    select jsonb_agg(value order by n) into audit from (select value,n from jsonb_array_elements(coalesce(original#>'{missions,audit:general,entries}','[]')||audit)
      with ordinality x(value,n) order by n desc limit 2000) recent;
    out_doc:=jsonb_set(out_doc,array['missions','audit:general'],jsonb_build_object('entries',audit));
  end if;
  if g ? 'setup' then
    foreach k in array array['config','setupComplete'] loop
      if submitted ? k then out_doc:=jsonb_set(out_doc,array[k],submitted->k);end if;
    end loop;
  elsif g ? 'durability' then
    changed:=coalesce(original->'config','{}');
    foreach k in array array['durDays','durabilityPlannerVersion','durabilityPhaseVersion'] loop
      if submitted->'config' ? k then changed:=jsonb_set(changed,array[k],submitted->'config'->k);end if;
    end loop;
    out_doc:=jsonb_set(out_doc,'{config}',changed);
  end if;
  foreach k in array array['drive','durability'] loop
    if g ? k and submitted->'mileage' ? k then distance:=jsonb_set(distance,array[k],submitted->'mileage'->k);end if;
  end loop;
  out_doc:=jsonb_set(out_doc,'{mileage}',distance);
  if g ?| array['setup','durability'] then
    foreach k in array array['durabilitySchedule','checkpointAssignments'] loop
      if submitted ? k then out_doc:=jsonb_set(out_doc,array[k],submitted->k);end if;
    end loop;
  end if;
  -- Only replace exclusion keys in editable assessment types. A missing map
  -- from an older client leaves the existing decisions untouched.
  if g ? 'active' and g ?| array['drive','durability','static','comprehensive']
     and submitted->'missions' ? 'excluded:general' then
    changed:=submitted#>'{missions,excluded:general}';
    if jsonb_typeof(changed) is distinct from 'object' then raise invalid_parameter_value; end if;
    changed:=private.bamco_scoped_map(changed,g);
    if exists (
      select 1 from jsonb_each(changed) e
      where e.value <> 'true'::jsonb or length(e.key)>256 or
        e.key !~ '^(drive:[0-9]+|durability:(phase-)?[0-9]+|supplementary:general|comprehensive:general):[^:]+$'
    ) then raise invalid_parameter_value; end if;
    old_fields:=coalesce(original#>'{missions,excluded:general}','{}'::jsonb);
    writable:=private.bamco_scoped_map(old_fields,g);
    out_doc:=jsonb_set(out_doc,'{missions,excluded:general}',(old_fields - array(select jsonb_object_keys(writable))) || changed);
  end if;
  return out_doc;
end;
$function$;
