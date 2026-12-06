-- Preserve section permissions and legacy plans; validate new per-day route legs.
CREATE OR REPLACE FUNCTION public.bamco_functional_settings(operation text DEFAULT 'read'::text, kind text DEFAULT NULL::text, definition jsonb DEFAULT NULL::jsonb, expected_revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor jsonb := private.bamco_actor();
  result jsonb;
  profile jsonb;
  route jsonb;
  leg jsonb;
  leg_total numeric;
  route_id text;
  share_total numeric;
  low_km integer;
  high_km integer;
  step_km integer;
  day_number integer := 0;
begin
  if actor is null then raise insufficient_privilege; end if;
  if operation = 'read' then
    select coalesce(jsonb_object_agg(s.kind,jsonb_build_object('definition',s.definition,'revision',s.revision)), '{}'::jsonb)
      into result from private.bamco_functional_settings s;
    return result;
  end if;
  if not coalesce((actor->>'admin')::boolean,false)
    and not coalesce((actor->'grants') ? ('settings-'||kind),false) then raise insufficient_privilege; end if;
  if operation is distinct from 'save' or expected_revision is null or expected_revision < 0
    or coalesce(kind,'') not in ('drive','durability') or jsonb_typeof(definition) is distinct from 'object'
    or octet_length(definition::text) > 250000 then
    raise invalid_parameter_value;
  end if;
  if kind = 'drive' then
    if jsonb_typeof(definition->'days') is distinct from 'array' then raise invalid_parameter_value; end if;
    if jsonb_array_length(definition->'days') not between 1 and 365 then raise invalid_parameter_value; end if;
    for route in select value from jsonb_array_elements(definition->'days') loop
      day_number := day_number + 1;
      if jsonb_typeof(route->'day') is distinct from 'number'
        or (route->>'day')::integer <> day_number
        or jsonb_typeof(route->'route') is distinct from 'string'
        or length(trim(coalesce(route->>'route',''))) not between 1 and 180
        or length(coalesce(route->>'type','')) > 120
        or jsonb_typeof(route->'km') is distinct from 'number'
        or (route->>'km')::numeric not between 1 and 200000 then
        raise invalid_parameter_value;
      end if;
      if route ? 'legs' then
        if jsonb_typeof(route->'legs') is distinct from 'array' then raise invalid_parameter_value; end if;
        if jsonb_array_length(route->'legs') < 1 then raise invalid_parameter_value; end if;
        leg_total := 0;
        for leg in select value from jsonb_array_elements(route->'legs') loop
          if jsonb_typeof(leg->'route') is distinct from 'string'
            or length(trim(coalesce(leg->>'route',''))) not between 1 and 180
            or length(coalesce(leg->>'type','')) > 120
            or jsonb_typeof(leg->'km') is distinct from 'number'
            or (leg->>'km')::numeric not between 1 and 200000 then
            raise invalid_parameter_value;
          end if;
          leg_total := leg_total + (leg->>'km')::numeric;
        end loop;
        if abs(leg_total-(route->>'km')::numeric) > 0.000001 then raise invalid_parameter_value; end if;
      end if;
    end loop;
  else
    low_km := (definition->'range'->>'min')::integer;
    high_km := (definition->'range'->>'max')::integer;
    step_km := (definition->'range'->>'step')::integer;
    if low_km is null or high_km is null or step_km is null
      or low_km < 1 or high_km > 200000 or high_km <= low_km
      or step_km < 1 or step_km > high_km-low_km then
      raise invalid_parameter_value;
    end if;
    if mod(high_km-low_km,step_km) <> 0 then raise invalid_parameter_value; end if;
    foreach profile in array array[definition->'profiles'->'no',definition->'profiles'->'yes'] loop
      share_total := 0;
      foreach route_id in array array['urban','rural','hot','offroad','mountain'] loop
        route := profile->route_id;
        if jsonb_typeof(route->'share') is distinct from 'number'
          or (route->>'share')::numeric not between 0 and 100
          or jsonb_typeof(route->'cap') is distinct from 'number'
          or (route->>'cap')::integer not between 1 and 200000 then
          raise invalid_parameter_value;
        end if;
        share_total := share_total + (route->>'share')::numeric;
      end loop;
      if abs(share_total-100) > 0.000001 then raise invalid_parameter_value; end if;
    end loop;
    if (definition->'profiles'->'no'->'offroad'->>'share')::numeric <> 0 then raise invalid_parameter_value; end if;
  end if;
  if expected_revision = 0 then
    insert into private.bamco_functional_settings as s values (kind,definition,1)
      on conflict on constraint bamco_functional_settings_pkey do nothing returning to_jsonb(s) into result;
  else
    update private.bamco_functional_settings s
      set definition=bamco_functional_settings.definition, revision=s.revision+1
      where s.kind=bamco_functional_settings.kind and s.revision=expected_revision
      returning to_jsonb(s) into result;
  end if;
  return result;
end;
$function$
;

