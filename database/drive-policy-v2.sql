-- Drivability v2. No case or setting is rewritten during deployment.
-- Prevent an older open tab from overwriting a saved policy with just a calendar.
create or replace function private.bamco_validate_drive_settings()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  cfg jsonb := new.definition;
  lim jsonb := cfg->'limits';
  alloc jsonb := cfg->'allocation';
  profile jsonb;
  road jsonb;
  k text;
  total numeric;
begin
  if new.kind <> 'drive' then return new; end if;
  if not (cfg ? 'version') then
    if tg_op='UPDATE' and old.definition->>'version'='2' then raise invalid_parameter_value; end if;
    return new;
  end if;
  if cfg->'version' is distinct from '2'::jsonb or jsonb_typeof(lim) is distinct from 'object'
    or jsonb_typeof(alloc) is distinct from 'object' then raise invalid_parameter_value; end if;
  if tg_op='UPDATE' and cfg->'days' is distinct from old.definition->'days' then raise invalid_parameter_value; end if;
  foreach k in array array['startCity','endCity'] loop
    if jsonb_typeof(cfg->k) is distinct from 'string' or length(btrim(cfg->>k)) not between 1 and 80 then
      raise invalid_parameter_value;
    end if;
  end loop;
  foreach k in array array['maxOverrun','maxPasses','maxTypes','minUrban'] loop
    if jsonb_typeof(lim->k) is distinct from 'number' or (k<>'maxOverrun' and trunc((lim->>k)::numeric)<>(lim->>k)::numeric) then
      raise invalid_parameter_value;
    end if;
  end loop;
  if (lim->>'maxOverrun')::numeric not between 0 and 100 or (lim->>'maxPasses')::numeric not between 1 and 365
    or (lim->>'maxTypes')::numeric not between 1 and 5 or (lim->>'minUrban')::numeric not between 0 and 200000 then
    raise invalid_parameter_value;
  end if;
  foreach k in array array['mix','continuous','reverse','combined','allowShortfall','splitUrban','splitOther'] loop
    if jsonb_typeof(lim->k) is distinct from 'boolean' then raise invalid_parameter_value; end if;
  end loop;
  if coalesce(alloc->>'roadFrequency','') not in ('daily','once') or coalesce(alloc->>'multiRoad','') not in ('separate','shared')
    or jsonb_typeof(alloc->'balanceStatic') is distinct from 'boolean'
    or jsonb_typeof(alloc->'groupByRoad') is distinct from 'boolean' then raise invalid_parameter_value; end if;
  foreach profile in array array[cfg#>'{profiles,no}',cfg#>'{profiles,yes}'] loop
    total:=0;
    foreach k in array array['urban','rural','hot','offroad','mountain'] loop
      road:=profile->k;
      if jsonb_typeof(road->'share') is distinct from 'number' or (road->>'share')::numeric not between 0 and 100
        or jsonb_typeof(road->'cap') is distinct from 'number' or (road->>'cap')::numeric not between 1 and 200000
        or trunc((road->>'cap')::numeric)<>(road->>'cap')::numeric then raise invalid_parameter_value; end if;
      total:=total+(road->>'share')::numeric;
    end loop;
    if abs(total-100)>0.000001 or ((profile#>>'{urban,share}')::numeric>0 and
      (profile#>>'{urban,cap}')::numeric<(lim->>'minUrban')::numeric) then raise invalid_parameter_value; end if;
  end loop;
  if (cfg#>>'{profiles,no,offroad,share}')::numeric<>0 then raise invalid_parameter_value; end if;
  return new;
end;
$$;
revoke all on function private.bamco_validate_drive_settings() from public, anon, authenticated;
create trigger bamco_validate_drive_settings before insert or update of definition
on private.bamco_functional_settings for each row when (new.kind='drive')
execute function private.bamco_validate_drive_settings();

-- An archive for a versioned case must use the exact days assigned to that vehicle.
CREATE OR REPLACE FUNCTION private.bamco_freeze_assessment()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    if new.snapshot#>>'{config,drivePlanVersion}'='2' and jsonb_typeof(new.snapshot#>'{config,driveDays}')='array' then
      programme:=new.snapshot#>'{config,driveDays}';
    else
      select definition->'days' into programme from private.bamco_functional_settings where kind='drive';
    end if;
  end if;
  new.snapshot:=jsonb_set(new.snapshot - 'blockedEquipment','{assessmentFreeze}',
    jsonb_build_object('base','fa-v1','overrides',bank,'policy',coalesce(policy,'{"mode":"equal","weights":{}}'::jsonb))
    || case when programme is null then '{}'::jsonb else jsonb_build_object('driveDays',programme) end);
  return new;
end;
$function$;
