-- Run in a transaction. The synthetic rows below are rolled back by the test.
do $checks$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  viewer jsonb:=jsonb_build_object('id',gen_random_uuid(),'name','ارزیاب یک','grants',jsonb_build_array('active','drive'));
  other_person jsonb:=jsonb_build_object('id',gen_random_uuid(),'name','ارزیاب دو','grants',jsonb_build_array('active','history','results'));
  administrator jsonb:=jsonb_build_object('id',gen_random_uuid(),'name','مدیر','admin',true);
  request jsonb:=jsonb_build_object('id',a,'request_id',gen_random_uuid(),'body','  متن اول  ','author','untrusted');
  row_set jsonb; blocked jsonb; wrong jsonb; change_req jsonb; remove_req jsonb; op text;
begin
  if has_function_privilege('anon','public.bamco_expert_opinions(text,jsonb)','execute')
     or has_function_privilege('anon','private.bamco_session_expert_opinions(text,jsonb)','execute')
     or not has_schema_privilege('authenticated','private','usage')
     or not has_function_privilege('authenticated','private.bamco_session_expert_opinions(text,jsonb)','execute')
     or not has_function_privilege('authenticated','public.bamco_expert_opinions(text,jsonb)','execute')
     or has_function_privilege('authenticated','private.bamco_expert_opinions_impl(jsonb,text,jsonb)','execute')
     or has_table_privilege('authenticated','private.bamco_expert_opinions','SELECT,INSERT,UPDATE,DELETE')
     then raise exception 'Unexpected privileges'; end if;
  begin
    insert into public.bamco_assessments(id,title,status,assessment_type,snapshot,revision) values
      (a,'QA opinion A','active','drive','{}',1),(b,'QA opinion B','active','static','{}',1);
    row_set:=private.bamco_expert_opinions_impl(viewer,'add',request);
    if row_set#>>'{0,author}' is distinct from 'ارزیاب یک' or row_set#>>'{0,body}' is distinct from 'متن اول'
       or row_set#>>'{0,created_at}' is null or row_set#>>'{0,id}' is distinct from request->>'request_id'
       or private.bamco_expert_opinions_impl(viewer,'add',request) is distinct from row_set then
       raise exception 'Unexpected authorship or retry'; end if;
    row_set:=private.bamco_expert_opinions_impl(other_person,'add',jsonb_build_object('id',a,'body','متن دوم','request_id',gen_random_uuid()));
    if jsonb_array_length(row_set)<>2 or row_set#>>'{0,body}' is distinct from 'متن دوم' or
       row_set#>>'{0,can_edit}' is distinct from 'true' or row_set#>>'{1,can_edit}' is distinct from 'false' or
       private.bamco_expert_opinions_impl(administrator,'list',jsonb_build_object('id',b))<>'[]'::jsonb
       then raise exception 'Unexpected case access or ordering'; end if;
    foreach wrong in array array['" "'::jsonb,'null','"متن متفاوت"','1',to_jsonb(repeat('x',4001))] loop
      begin
        perform private.bamco_expert_opinions_impl(viewer,'add',request||jsonb_build_object('body',wrong));
        raise exception 'Invalid entry accepted';
      exception when invalid_parameter_value then null;
      end;
    end loop;
    foreach blocked in array array[null::jsonb,viewer||'{"grants":["active","equipment"]}',viewer||'{"grants":["history","drive"]}',viewer||'{"grants":["active","static"]}'] loop
      begin
        perform private.bamco_expert_opinions_impl(blocked,'list',request);
        raise exception 'Restricted case exposed';
      exception when insufficient_privilege then null;
      end;
    end loop;
    change_req:=request||jsonb_build_object('revision',1,'body','متن جدید');
    foreach op in array array['update','delete'] loop
      begin
        perform private.bamco_expert_opinions_impl(other_person,op,change_req);
        raise exception 'Author protection missing';
      exception when insufficient_privilege then null;
      end;
      begin
        perform private.bamco_expert_opinions_impl(administrator,op,change_req||jsonb_build_object('id',b));
        raise exception 'Wrong case updated';
      exception when insufficient_privilege then null;
      end;
    end loop;
    row_set:=private.bamco_expert_opinions_impl(viewer,'update',change_req);
    if row_set#>>'{1,revision}' is distinct from '2' or row_set#>>'{1,body}' is distinct from 'متن جدید' or
       private.bamco_expert_opinions_impl(viewer,'update',change_req) is distinct from row_set then
       raise exception 'Update or retry failed'; end if;
    foreach op in array array['update','delete'] loop
      begin
        perform private.bamco_expert_opinions_impl(administrator,op,change_req||jsonb_build_object('body','stale'));
        raise exception 'Old revision accepted';
      exception when serialization_failure then null;
      end;
    end loop;
    remove_req:=change_req||jsonb_build_object('revision',2);
    row_set:=private.bamco_expert_opinions_impl(administrator,'delete',remove_req);
    if jsonb_array_length(row_set)<>1 or row_set#>>'{0,body}' is distinct from 'متن دوم' or
       private.bamco_expert_opinions_impl(administrator,'delete',remove_req) is distinct from row_set then
       raise exception 'Delete or retry failed'; end if;
    if not exists(select 1 from public.bamco_assessments where id=a and snapshot='{}' and revision=1) then raise exception 'Changed case data'; end if;
    update public.bamco_assessments set status='completed' where id=a;
    if private.bamco_expert_opinions_impl(other_person,'list',request) is distinct from
       jsonb_set(row_set,'{0,can_edit}','false') then raise exception 'History access incorrect'; end if;
    foreach blocked in array array[administrator,other_person] loop
      foreach op in array array['add','update','delete'] loop
        begin
          perform private.bamco_expert_opinions_impl(blocked,op,change_req||jsonb_build_object('request_id',row_set#>>'{0,id}'));
          raise exception 'Archived case accepted an opinion change';
        exception when insufficient_privilege then null;
        end;
      end loop;
    end loop;
    raise sqlstate 'ZX001';
  exception when sqlstate 'ZX001' then null;
  end;
end;
$checks$;
