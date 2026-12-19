-- Only active dashboards need a subscription. Read snapshots with the existing
-- permission-filtered bamco_assessment('open', ...) RPC, never via Realtime.
create function private.bamco_assessment_revision(case_id uuid)
returns jsonb language sql stable security definer set search_path=''
as $$
  with session_user_data as materialized (select private.bamco_actor() as actor)
  select jsonb_build_object('revision', a.revision, 'status', a.status)
  from public.bamco_assessments a cross join session_user_data s
  where a.id = case_id and a.status = 'active' and s.actor is not null
    and (s.actor->>'admin' = 'true' or (s.actor->'grants') ?& array['active','results']);
$$;
revoke all on function private.bamco_assessment_revision(uuid) from public, anon, authenticated;
grant execute on function private.bamco_assessment_revision(uuid) to authenticated;

create function public.bamco_assessment_revision(case_id uuid)
returns jsonb language sql stable security invoker set search_path=''
as $$ select private.bamco_assessment_revision(case_id) $$;
revoke all on function public.bamco_assessment_revision(uuid) from public, anon, authenticated;
grant execute on function public.bamco_assessment_revision(uuid) to authenticated;

-- Validate the topic before casting it. No client is granted permission to send.
create policy bamco_dashboard_revision_read on realtime.messages
for select to authenticated using (
  extension = 'broadcast' and topic = (select realtime.topic())
  and (select case
    when realtime.topic() ~ '^bamco-case:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then private.bamco_assessment_revision(split_part(realtime.topic(), ':', 2)::uuid) is not null
    else false end)
);

create function private.bamco_broadcast_revision()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  perform realtime.send(jsonb_build_object('revision', new.revision),
    'revision','bamco-case:' || new.id::text, true);
  return new;
exception when others then
  -- A notification outage must not prevent a score from being saved.
  raise warning 'Dashboard notification failed (%)', sqlstate;
  return new;
end;
$$;
revoke all on function private.bamco_broadcast_revision() from public, anon, authenticated;
create trigger bamco_broadcast_revision after update of revision on public.bamco_assessments
for each row when (new.revision is distinct from old.revision and new.status='active')
execute function private.bamco_broadcast_revision();
