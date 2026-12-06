begin;
-- One-time reset requested by the user. Future edits remain explicit saved targets.
do $sync$
declare
  settings private.bamco_functional_settings%rowtype;
  bank private.bamco_banks%rowtype;
  expected_bank jsonb := $bank${"0b75baf7-7bae-5372-8ced-e95c4a71ac66":{"revision":1,"km":115},"1522f336-1e84-5f1a-bcb4-e58d7f57e44c":{"revision":2,"km":120},"2bb1e911-2f09-42ec-8568-3720c49f16a7":{"revision":2,"km":985},"326b90ce-7086-5c7a-9aab-c4e4a204b79b":{"revision":1,"km":323},"42e5d2f0-4772-4c93-9ec8-0c6d3bac659c":{"revision":2,"km":551},"5570b1f3-b4f7-5a1f-add9-839a5becd98e":{"revision":1,"km":624},"57dd619d-2fec-5e46-ab1f-05a6989d5aaa":{"revision":1,"km":190},"66724c4d-0250-5e63-818e-ffac35df7232":{"revision":3,"km":271},"7ca728d1-1d3d-4c72-8479-ef9d59e5c609":{"revision":3,"km":69},"928857f3-a4af-540b-8744-4dc16d5ee1f8":{"revision":1,"km":100},"b510c647-56e1-5c42-b185-08c9699f3956":{"revision":1,"km":300},"c4709194-c46e-484c-96f6-ec240b7b3e07":{"revision":2,"km":272},"c6171210-2692-5199-875d-01abff1da187":{"revision":1,"km":150},"c6ee98ca-f02a-57f7-83b7-b52421af08d4":{"revision":1,"km":145},"ed5b682b-0f49-51cb-9a56-7793d2176dd0":{"revision":1,"km":300}}$bank$::jsonb;
  day jsonb;
  leg jsonb;
  legs jsonb;
  updated_legs jsonb;
  updated_days jsonb := '[]'::jsonb;
  day_km numeric;
  total_km numeric := 0;
  route_id text;
  assessment record;
  updated_snapshot jsonb;
begin
  select * into strict settings from private.bamco_functional_settings where kind='drive' for update;
  if settings.revision <> 1 then
    raise exception 'Driving settings changed; re-read before updating distances';
  end if;
  for day in select value from jsonb_array_elements(settings.definition->'days') loop
    legs := coalesce(day->'legs',jsonb_build_array(day));
    updated_legs := '[]'::jsonb;
    day_km := 0;
    for leg in select value from jsonb_array_elements(legs) loop
      route_id := regexp_replace(leg->>'roadId',':reverse$','');
      select * into strict bank from private.bamco_banks where kind='routes' and id=route_id for share;
      if not expected_bank ? route_id
        or bank.revision <> (expected_bank->route_id->>'revision')::integer
        or bank.definition->'km' is distinct from expected_bank->route_id->'km'
        or bank.definition->>'active' is distinct from 'true'
        or (bank.definition->>'km')::numeric not between 1 and 200000 then
        raise exception 'Route bank changed or distance unavailable: %',route_id;
      end if;
      leg := jsonb_set(jsonb_set(leg,'{km}',bank.definition->'km'),'{roadKm}',bank.definition->'km');
      if jsonb_typeof(leg->'routeMap')='object' then
        leg := jsonb_set(leg,'{routeMap,km}',bank.definition->'km');
      end if;
      updated_legs := updated_legs || jsonb_build_array(leg);
      day_km := day_km+(leg->>'km')::numeric;
    end loop;
    if day ? 'legs' then
      day := jsonb_set(jsonb_set(day,'{legs}',updated_legs),'{km}',to_jsonb(day_km));
      if jsonb_array_length(updated_legs)=1 then
        day := jsonb_set(day,'{roadKm}',updated_legs->0->'roadKm');
        if jsonb_typeof(day->'routeMap')='object' then
          day := jsonb_set(day,'{routeMap,km}',to_jsonb(day_km));
        end if;
      end if;
    else
      day := updated_legs->0;
    end if;
    updated_days := updated_days || jsonb_build_array(day);
    total_km := total_km+day_km;
  end loop;
  if jsonb_array_length(updated_days) <> 26 or total_km <> 6895 then
    raise exception 'Unexpected driving plan; inspect the current settings';
  end if;
  update private.bamco_functional_settings
    set definition=jsonb_set(settings.definition,'{days}',updated_days),revision=revision+1 where kind='drive';
  -- Refresh only plan targets in active driving cases; preserve assessment evidence and all other configuration.
  for assessment in select id,snapshot from public.bamco_assessments
    where status='active' and assessment_type='drive' for update loop
    update public.bamco_assessments
      set snapshot=jsonb_set(assessment.snapshot,'{config}',coalesce(assessment.snapshot->'config','{}'::jsonb)
        || jsonb_build_object('driveDays',updated_days,'driveKm',total_km)),revision=revision+1
      where id=assessment.id returning snapshot into updated_snapshot;
    if (updated_snapshot-'config') is distinct from (assessment.snapshot-'config')
      or ((updated_snapshot->'config')-array['driveDays','driveKm'])
        is distinct from ((assessment.snapshot->'config')-array['driveDays','driveKm']) then
      raise exception 'Unexpected change outside driving targets';
    end if;
  end loop;
end;
$sync$;
select 'settings' as item,revision,jsonb_array_length(definition->'days') as days,
  (select sum((d->>'km')::numeric) from jsonb_array_elements(definition->'days') d) as total_km
  from private.bamco_functional_settings where kind='drive'
union all
select 'active case',revision,jsonb_array_length(snapshot->'config'->'driveDays'),(snapshot->'config'->>'driveKm')::numeric
  from public.bamco_assessments where status='active' and assessment_type='drive';
commit;
