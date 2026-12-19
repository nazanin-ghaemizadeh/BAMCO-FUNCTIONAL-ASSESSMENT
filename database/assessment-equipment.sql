-- Run as a single migration after assessment-equipment-bank.sql.
-- CREATE OR REPLACE preserves the existing private and public function ACLs.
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
  return out_doc;
end;
$function$;

CREATE OR REPLACE FUNCTION public.bamco_assessment(operation text, args jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor jsonb:=private.bamco_actor(); g jsonb:=coalesce(actor->'grants','[]'::jsonb); state text; kind text; old_doc jsonb; result jsonb; needed text;
begin
  if actor is null then raise insufficient_privilege;end if;
  if actor->>'admin'='true' then return private.bamco_assessment_impl(operation,args);end if;
  if operation='list' then
    needed:=case args->>'status' when 'active' then 'active' when 'completed' then 'history' end;
    if not coalesce(g ? needed,false) then raise insufficient_privilege;end if;
  elsif operation='create' then
    if not (g ?& array['active','setup']) then raise insufficient_privilege;end if;
    args:=args || jsonb_build_object('snapshot',private.bamco_merge_snapshot('{}',coalesce(args->'snapshot','{}'),g));
  else
    select a.status,a.snapshot,a.assessment_type into state,old_doc,kind from public.bamco_assessments a where a.id=(args->>'id')::uuid for update;
    if state is null then return null;end if;
    needed:=case state when 'active' then 'active' else 'history' end;
    if not coalesce(g ? needed,false) then raise insufficient_privilege;end if;
    if kind is not null then
      -- An equipment-only assignment covers all types. Adding equipment to a
      -- type-specific assignment must not open cases previously out of scope.
      if g ?| array['drive','durability','static','comprehensive'] and not (g ?| array[kind,'setup','results']) then
        g:=g - 'equipment';
      end if;
      g:=g - array(select k from unnest(array['drive','durability','static','comprehensive']) k where k<>kind);
    end if;
    case operation
      when 'open' then
        if kind is not null and not (g ?| array[kind,'setup','results','equipment']) then raise insufficient_privilege;end if;
        result:=private.bamco_assessment_impl(operation,args);
        return jsonb_set(result,'{snapshot}',private.bamco_view_snapshot(old_doc,g));
      when 'save' then
        if state<>'active' or not(g ?| array['setup','drive','durability','static','comprehensive','results','equipment']) then raise insufficient_privilege;end if;
        args:=args || jsonb_build_object('snapshot',private.bamco_merge_snapshot(old_doc,args->'snapshot',g));
      when 'edit' then
        if not(g ? 'setup') or (args ? 'status' and not(g ?& array['active','history'])) then raise insufficient_privilege;end if;
      when 'gps_start','gps_point','gps_stop' then
        if state<>'active' or (kind is not null and kind not in ('drive','durability')) or not(g ?| array['drive','durability']) then raise insufficient_privilege;end if;
      else raise insufficient_privilege;
    end case;
  end if;
  return private.bamco_assessment_impl(operation,args);
end;
$function$;
