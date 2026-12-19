-- Run in a transaction with the initial migration and roll it back.
-- Synthetic actors and documents only. No user or case is created.
do $test$
declare
  editor jsonb:='{"grants":["settings-equipment"]}';
  member jsonb:='{"grants":["active","equipment","equipment-custom"]}';
  administrator jsonb:='{"admin":true}';
  create_args jsonb:='{"groupId":"A001","name":["نمونهٔ تست تجهیزات","",""],"revision":0,"deleted":false}';
  row_data jsonb; moved jsonb; removed jsonb; restored jsonb; doc jsonb; original jsonb; subject jsonb;
begin
  if (select count(*) from private.bamco_equipment_bank where revision=0)<>766
    or (select count(distinct group_id) from private.bamco_equipment_bank)<>55
    or has_function_privilege('anon','public.bamco_equipment_bank(text,jsonb)','execute')
    or not has_function_privilege('authenticated','public.bamco_equipment_bank(text,jsonb)','execute')
    or has_function_privilege('authenticated','private.bamco_equipment_bank_impl(jsonb,text,jsonb)','execute')
    or has_table_privilege('authenticated','private.bamco_equipment_bank','UPDATE')
    then raise exception 'Unexpected seed or privileges'; end if;
  for subject in select value from jsonb_array_elements('[{},{"grants":["active","setup","equipment","questions"]},{"grants":["equipment","equipment-custom"]}]') loop
    begin
      perform private.bamco_equipment_bank_impl(subject,'save',create_args);
      raise exception 'Missing bank permission';
    exception when insufficient_privilege then null;
    end;
  end loop;
  begin
    perform private.bamco_equipment_bank_impl('{"grants":["active","drive","equipment-custom"]}','list','{}');
    raise exception 'Explicit equipment denial ignored';
  exception when insufficient_privilege then null;
  end;
  if private.bamco_equipment_bank_impl(member,'list','{}')<>'[]'::jsonb then raise exception 'Unexpected updates'; end if;
  row_data:=private.bamco_equipment_bank_impl(editor,'save',create_args);
  if row_data->>'id' !~ '^A[0-9]{4,10}$' or row_data->>'revision' is distinct from '1' then raise exception 'Creation failed'; end if;
  if private.bamco_equipment_bank_impl(administrator,'save',create_args)->>'duplicate' is distinct from 'true' then raise exception 'Missing duplicate check'; end if;
  moved:=private.bamco_equipment_bank_impl(administrator,'save',row_data||'{"groupId":"F001","name":["نمونهٔ ویرایش","Updated",""]}');
  if moved->>'id' is distinct from row_data->>'id' or moved->>'groupId' is distinct from 'F001'
     or private.bamco_equipment_bank_impl(member,'list','{}') is distinct from jsonb_build_array(moved)
     or private.bamco_equipment_bank_impl(editor,'save',row_data)->>'conflict' is distinct from 'true' then raise exception 'Update or conflict failed'; end if;
  doc:=jsonb_build_object('missions',jsonb_build_object('equipment:general',jsonb_build_object(moved->>'id','present')));
  original:=private.bamco_merge_snapshot('{}',doc,member->'grants');
  if original is distinct from doc then raise exception 'New ID did not persist'; end if;
  removed:=private.bamco_equipment_bank_impl(editor,'save',moved||'{"deleted":true}');
  if removed->>'deleted' is distinct from 'true' or private.bamco_merge_snapshot(original,doc,member->'grants') is distinct from original
    then raise exception 'Lost prior answer'; end if;
  begin
    perform private.bamco_merge_snapshot('{}',doc,member->'grants');
    raise exception 'New answer on deleted option';
  exception when invalid_parameter_value then null;
  end;
  restored:=private.bamco_equipment_bank_impl(editor,'save',removed||'{"deleted":false}');
  if restored->>'id' is distinct from moved->>'id' or restored->>'deleted' is distinct from 'false'
    or private.bamco_merge_snapshot('{}',doc,member->'grants') is distinct from doc then raise exception 'Restore failed'; end if;
  foreach subject in array array['{"name":["  ","",""]}'::jsonb,'{"name":["bad",null,1]}','{"groupId":"X888"}','{"groupId":"A999"}','{"deleted":true}'] loop
    begin
      perform private.bamco_equipment_bank_impl(editor,'save',create_args||subject);
      raise exception 'Invalid input accepted';
    exception when invalid_parameter_value then null;
    end;
  end loop;
end
$test$;
