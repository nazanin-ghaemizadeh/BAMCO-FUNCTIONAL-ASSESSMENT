-- Private daily minutes. Neither files nor templates are part of assessment snapshots.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('bamco-assessment-minutes', 'bamco-assessment-minutes', false, 20971520,
array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 'image/jpeg','image/png','image/webp','image/heic','image/heif']);

-- Seed controlled template binaries out of band. Never publish them with the static client.
create table private.bamco_minutes_templates (
 name text primary key check (name in ('minutes.pdf','minutes.docx','SOP.pdf','SOP.docx')),
 payload bytea not null check (octet_length(payload) between 1 and 2000000)
);
alter table private.bamco_minutes_templates enable row level security;
revoke all on private.bamco_minutes_templates from public, anon, authenticated;
create policy bamco_minutes_no_direct_templates on private.bamco_minutes_templates as restrictive
for all to anon,authenticated using(false) with check(false);

-- Match the expert opinion grants, including the active/history gates.
-- A NULL kind denotes a legacy case containing more than one assessment.
create function private.bamco_minutes_allowed(actor jsonb, state text, kind text, mode_name text, action text, uploader text)
returns boolean language sql immutable security invoker set search_path = '' as $$
 select coalesce(
  actor->>'id' is not null and state in ('active','completed')
  and action in ('read','write','remove')
  and (action='read' or state='active')
  and (mode_name is null or (mode_name in ('drive','durability','static','comprehensive') and (kind is null or mode_name=kind)))
  and (actor->>'admin'='true' or (
   actor->'grants' ? (case state when 'active' then 'active' else 'history' end)
   and (actor->'grants' ? 'results' or
    case when coalesce(mode_name,kind) is not null then actor->'grants' ? coalesce(mode_name,kind)
    else actor->'grants' ?| array['drive','durability','static','comprehensive'] end)
   and (action<>'remove' or uploader=actor->>'id')
  )),false);
$$;
revoke all on function private.bamco_minutes_allowed(jsonb,text,text,text,text,text) from public, anon, authenticated;

-- Paths are immutable: case / mode / day / captured date / upload UUID / encoded filename.extension
create function private.bamco_minutes_object(path text, action text, uploader text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
 actor jsonb;
 state text;
 kind text;
begin
 if auth.uid() is null or path is null or char_length(path)>900 or
    path !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/(drive|durability|static|comprehensive)/[1-9][0-9]{0,4}/(0|[0-9]{4}-[0-9]{2}-[0-9]{2})/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/[a-zA-Z0-9_-]+[.](pdf|doc|docx|xls|xlsx|jpg|jpeg|png|webp|heic|heif)$'
 then return false; end if;
 actor:=private.bamco_actor();
 if actor is null then return false; end if;
 select a.status,a.assessment_type into state,kind from public.bamco_assessments a
 where a.id=split_part(path,'/',1)::uuid;
 return private.bamco_minutes_allowed(actor,state,kind,split_part(path,'/',2),action,uploader);
end;
$$;
revoke all on function private.bamco_minutes_object(text,text,text) from public, anon;
grant execute on function private.bamco_minutes_object(text,text,text) to authenticated;

create policy bamco_minutes_read on storage.objects for select to authenticated
using (bucket_id='bamco-assessment-minutes' and private.bamco_minutes_object(name,'read',owner_id));
create policy bamco_minutes_insert on storage.objects for insert to authenticated
with check (bucket_id='bamco-assessment-minutes' and private.bamco_minutes_object(name,'write',owner_id));
create policy bamco_minutes_delete on storage.objects for delete to authenticated
using (bucket_id='bamco-assessment-minutes' and private.bamco_minutes_object(name,'remove',owner_id));

create function private.bamco_session_minutes(operation text, args jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
 actor jsonb:=private.bamco_actor();
 case_id uuid:=(args->>'id')::uuid;
 state text;
 kind text;
 result jsonb;
begin
 if auth.uid() is null or actor is null or case_id is null then raise insufficient_privilege; end if;
 select a.status,a.assessment_type into state,kind from public.bamco_assessments a where a.id=case_id;
 if not private.bamco_minutes_allowed(actor,state,kind,null,'read',null) then raise insufficient_privilege; end if;
 if operation='template' then
  select jsonb_build_object('content',replace(encode(t.payload,'base64'),chr(10),'')) into result
    from private.bamco_minutes_templates t where t.name=args->>'template';
  if result is null then raise no_data_found; end if;
  return result;
 elsif operation='list' then
  select coalesce(jsonb_agg(jsonb_build_object(
   'path',o.name,'size',(o.metadata->>'size')::bigint,'created_at',o.created_at,
   'can_delete',private.bamco_minutes_allowed(actor,state,kind,split_part(o.name,'/',2),'remove',o.owner_id)
  ) order by o.created_at desc,o.name),'[]'::jsonb) into result
  from storage.objects o where o.bucket_id='bamco-assessment-minutes'
    and o.name like case_id::text||'/%'
    and o.archived_at is null and not coalesce(o.is_delete_marker,false)
    and private.bamco_minutes_allowed(actor,state,kind,split_part(o.name,'/',2),'read',o.owner_id);
  return jsonb_build_object('status',state,'kind',kind,'files',result);
 end if;
 raise invalid_parameter_value;
end;
$$;
revoke all on function private.bamco_session_minutes(text,jsonb) from public,anon;
grant execute on function private.bamco_session_minutes(text,jsonb) to authenticated;
create function public.bamco_minutes(operation text, args jsonb)
returns jsonb language sql stable security invoker set search_path = '' as $$
 select private.bamco_session_minutes(operation,args);
$$;
revoke all on function public.bamco_minutes(text,jsonb) from public,anon;
grant execute on function public.bamco_minutes(text,jsonb) to authenticated;
