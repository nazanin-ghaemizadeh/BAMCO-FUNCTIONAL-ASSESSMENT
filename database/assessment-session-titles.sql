begin;

create or replace function public.bamco_functional_sessions(
  page_number integer default 1, user_filter text default '',
  from_date date default null, to_date date default null, session_login bigint default null
)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  actor jsonb := private.bamco_actor();
  entry private.bamco_functional_activity;
  next_login bigint;
begin
  if actor is null or (not coalesce((actor->>'admin')::boolean,false) and
    not coalesce((actor->'grants') ? 'logs',false)) then raise insufficient_privilege; end if;
  if session_login is not null then
    select * into entry from private.bamco_functional_activity a where a.id=session_login and a.action='login';
    if not found then return '[]'::jsonb; end if;
    if entry.auth_session_id is null then
      select min(id) into next_login from private.bamco_functional_activity
      where action='login' and actor_id=entry.actor_id and id>entry.id;
    end if;
    return (select coalesce(jsonb_agg(jsonb_build_object('occurred_at',a.occurred_at,'action',a.action,
      'section',a.section,'assessment_id',a.assessment_id,'assessment_title',assessment.title) order by a.id),'[]'::jsonb)
      from private.bamco_functional_activity a
      left join public.bamco_assessments assessment on assessment.id=a.assessment_id
      where a.actor_id=entry.actor_id and a.id>=entry.id and
        (a.auth_session_id=entry.auth_session_id or
        (entry.auth_session_id is null and a.auth_session_id is null and (next_login is null or a.id<next_login))));
  end if;
  if page_number is null or page_number not between 1 and 1000000 or length(user_filter)>120 or
    (from_date is not null and to_date is not null and from_date>to_date) then raise invalid_parameter_value; end if;
  return (with matching as (
    select a.id,a.actor_name,a.occurred_at from private.bamco_functional_activity a
    where a.action='login' and position(lower(trim(coalesce(user_filter,''))) in lower(a.actor_name))>0
      and (from_date is null or a.occurred_at >= (from_date::timestamp at time zone 'Asia/Tehran'))
      and (to_date is null or a.occurred_at < ((to_date+1)::timestamp at time zone 'Asia/Tehran'))
    ), page as (
      select * from matching order by id desc limit 15 offset ((page_number-1)*15)
    )
    select jsonb_build_object('total',(select count(*) from matching),'rows',
      coalesce((select jsonb_agg(to_jsonb(p) order by p.id desc) from page p),'[]'::jsonb)));
end;
$$;

commit;
