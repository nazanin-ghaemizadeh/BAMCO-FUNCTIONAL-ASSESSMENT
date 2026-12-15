-- Safe to run as the database owner. All fixture rows are rolled back.
begin;
do $test$
declare
  panel uuid:=gen_random_uuid();
  creator uuid;
  link jsonb;
  record_id uuid:=gen_random_uuid();
  edit text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  invitation text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  respondent jsonb;
  f jsonb;
  result jsonb;
  sizes int[]:=array[15,8,4,11,3,22,22,3,12,13,5,2,7,7,3,9];
begin
  assert has_function_privilege('anon','public.bamco_weighting_guest(text,jsonb)','execute');
  assert not has_function_privilege('anon','public.bamco_weighting(text,jsonb)','execute');
  assert not has_table_privilege('anon','private.bamco_weighting_invites','select');
  select u.id into strict creator from auth.users u
    where u.raw_app_meta_data->'bamco_functional'->>'admin'='true' and u.banned_until is null limit 1;
  insert into private.bamco_weighting_panels(id,manager_hash,invite_hash)
    values(panel,sha256(convert_to(gen_random_uuid()::text,'UTF8')),sha256(convert_to(invitation,'UTF8')));
  insert into private.bamco_weighting_invites(panel_id,owner_id) values(panel,creator);
  link:=jsonb_build_object('panel',panel,'invite',invitation);
  respondent:=link||jsonb_build_object('key',edit,'id',record_id,'profile',jsonb_build_object('name','Rollback fixture'));
  assert public.bamco_weighting_guest('check',link)='{"active":true}'::jsonb;
  begin
    perform public.bamco_weighting_guest('bayes_inputs',link);
    raise exception 'Guests must not access the panel';
  exception when insufficient_privilege then null;end;
  result:=public.bamco_weighting_guest('create',respondent);
  assert result->>'id'=record_id::text;
  begin
    perform public.bamco_weighting_guest('open',respondent||jsonb_build_object('key',repeat('0',64)));
    raise exception 'Different edit key accepted';
  exception when insufficient_privilege then null;end;
  for i in 1..array_length(sizes,1) loop
    f:=jsonb_build_object('best',0,'worst',1,'bo',array_fill(1,array[sizes[i]]),'ow',array_fill(1,array[sizes[i]]));
    result:=public.bamco_weighting_guest('save',respondent||jsonb_build_object('group',i-1,'form',f,'previous',null));
    assert jsonb_array_length(result->'weights'->(i-1)::text)=sizes[i];
  end loop;
  update private.bamco_weighting_invites set revoked_at=now() where panel_id=panel;
  begin
    perform public.bamco_weighting_guest('open',respondent);
    raise exception 'Revoked invitation was accepted';
  exception when insufficient_privilege then null;end;
  assert (select count(*) from jsonb_object_keys(result->'forms'))=16;
end;
$test$;
rollback;
