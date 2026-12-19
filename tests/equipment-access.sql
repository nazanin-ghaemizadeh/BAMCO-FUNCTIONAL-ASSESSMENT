-- These checks use synthetic documents only. No assessment rows are modified.
do $checks$
declare
  role_key text; g jsonb; out_doc jsonb; choices jsonb; bad jsonb;
  sample jsonb:='{"config":{"name":"original"},"records":{"drive:1:a":{"score":8}},"missions":{"drive:1":{"privateNote":"preserve"},"equipment:general":{"F010":"optional"}}}';
  proposed jsonb:='{"missions":{"equipment:general":{"F001":"present","F002":"required","A001":"optional"}}}';
begin
  choices:=proposed#>'{missions,equipment:general}';
  foreach role_key in array array['setup','drive','durability','static','comprehensive','results'] loop
    g:=jsonb_build_array('active',role_key);
    out_doc:=private.bamco_merge_snapshot('{}',proposed,g);
    if out_doc#>'{missions,equipment:general}' is distinct from choices
       or private.bamco_view_snapshot(out_doc,g)#>'{missions,equipment:general}' is distinct from choices then
      raise exception 'Equipment failed to round-trip for %',role_key;
    end if;
    if private.bamco_merge_snapshot(out_doc,'{"missions":{}}',g)#>'{missions,equipment:general}' is distinct from choices then
      raise exception 'Omitted equipment cleared for %',role_key;
    end if;
    if private.bamco_merge_snapshot(out_doc,'{"missions":{"equipment:general":{}}}',g)#>'{missions,equipment:general}' is distinct from '{}'::jsonb then
      raise exception 'Explicit removal failed for %',role_key;
    end if;
  end loop;
  g:='["active","results"]';
  out_doc:=private.bamco_merge_snapshot(sample,proposed || '{"config":{"name":"changed"},"records":{"drive:1:a":{"score":2}}}'::jsonb,g);
  if out_doc->'records' is distinct from sample->'records' or out_doc->'config' is distinct from sample->'config'
     or out_doc#>'{missions,drive:1}' is distinct from sample#>'{missions,drive:1}'
     or private.bamco_view_snapshot(sample,g)#>'{missions,drive:1,privateNote}' is not null then
    raise exception 'Equipment access must not change other permissions';
  end if;
  if private.bamco_view_snapshot(sample,'["active"]')#>'{missions,equipment:general}' is not null
     or private.bamco_merge_snapshot(sample,proposed,'["active"]')#>'{missions,equipment:general}' is distinct from sample#>'{missions,equipment:general}'
     or private.bamco_merge_snapshot(sample,proposed,'["history","drive"]')#>'{missions,equipment:general}' is distinct from sample#>'{missions,equipment:general}' then
    raise exception 'Ineligible equipment access';
  end if;
  for bad in select value from jsonb_array_elements('[null,[],{"F001":"other"},{"other":"optional"},{"F001":null}]') loop
    begin
      perform private.bamco_merge_snapshot(sample,jsonb_set(proposed,'{missions,equipment:general}',bad),g);
      raise exception 'Invalid equipment accepted';
    exception when invalid_parameter_value then null;
    end;
  end loop;

  -- An explicit opt-out overrides the legacy equipment access of results users.
  g:='["active","results","equipment-custom"]';
  if private.bamco_view_snapshot(sample,g)#>'{missions,equipment:general}' is not null
     or private.bamco_merge_snapshot(sample,proposed,g)#>'{missions,equipment:general}' is distinct from sample#>'{missions,equipment:general}' then
    raise exception 'Disabled equipment was visible or writable';
  end if;

  g:='["active","drive","equipment","equipment-custom"]';
  out_doc:=private.bamco_merge_snapshot('{}',proposed,g);
  if private.bamco_view_snapshot(out_doc,g)#>'{missions,equipment:general}' is distinct from choices then
    raise exception 'Explicit equipment grant failed to round-trip';
  end if;

  -- A user with equipment alone cannot read or replace unrelated case data.
  g:='["active","equipment","equipment-custom"]';
  sample:=sample || '{"setupComplete":true,"mileage":{"drive":{"1":42}},"durabilitySchedule":[{"day":1}]}'::jsonb;
  out_doc:=private.bamco_merge_snapshot(sample,proposed || '{
    "config":{"name":"changed"},"records":{"drive:1:a":{"score":1}},"setupComplete":false,
    "mileage":{"drive":{"1":99}},"durabilitySchedule":[]
  }'::jsonb,g);
  if out_doc is distinct from jsonb_set(sample,'{missions,equipment:general}',choices)
     or private.bamco_view_snapshot(out_doc,g) is distinct from proposed then
    raise exception 'Equipment-only access must isolate all other fields';
  end if;

  g:='["history","equipment","equipment-custom"]';
  if private.bamco_view_snapshot(out_doc,g) is distinct from proposed
     or private.bamco_merge_snapshot(out_doc,'{"missions":{"equipment:general":{}}}',g) is distinct from out_doc then
    raise exception 'Equipment history must remain read-only';
  end if;
end
$checks$;
