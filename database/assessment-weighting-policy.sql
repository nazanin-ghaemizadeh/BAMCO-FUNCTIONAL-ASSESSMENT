-- Shared, versioned choice of subcriterion weights. Individual BWM responses are unchanged.
create table if not exists private.bamco_weighting_policy (
 singleton boolean primary key default true check(singleton),
 definition jsonb not null,
 revision integer not null check(revision>0)
);
alter table private.bamco_weighting_policy enable row level security;
revoke all on private.bamco_weighting_policy from public,anon,authenticated;

create or replace function private.bamco_blend_weights(coefficients jsonb, expert_id text default null)
returns jsonb language sql stable security definer set search_path='' as $$
 with groups as (
  select s.id,g.key,g.value,coalesce((coefficients->>s.id::text)::numeric,1) factor,
   (select sum(value::numeric) from jsonb_array_elements_text(g.value)) total
  from private.bamco_weighting_sets s cross join lateral jsonb_each(s.weights-'0') g
  where not s.is_example and (expert_id is null or s.id::text=expert_id)
 ), parts as (
  select g.key,part.ordinality, sum(part.value::numeric/g.total*g.factor)/sum(g.factor) weight
  from groups g cross join lateral jsonb_array_elements_text(g.value) with ordinality part
  where g.factor>0 and g.total>0 group by g.key,part.ordinality
 ), blended as (select key,jsonb_agg(weight order by ordinality) weights from parts group by key)
 select coalesce(jsonb_object_agg(key,weights),'{}'::jsonb) from blended;
$$;
revoke all on function private.bamco_blend_weights(jsonb,text) from public,anon,authenticated;

create or replace function public.bamco_weighting_policy(operation text default 'read',definition jsonb default null,expected_revision integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor jsonb:=private.bamco_actor();
 allowed boolean;
 current_definition jsonb;
 current_revision integer;
 coefficient record;
 result jsonb;
 aggregate_weights jsonb;
 effective_weights jsonb;
 experts jsonb;
begin
 if actor is null then raise insufficient_privilege;end if;
 allowed:=coalesce(actor->>'admin'='true' or (actor->'grants')?'settings-weighting',false);
 if operation='save' then
  if not allowed then raise insufficient_privilege;end if;
  if expected_revision is null or expected_revision<0 or jsonb_typeof(definition) is distinct from 'object'
   or octet_length(definition::text)>100000 or coalesce(definition->>'mode','') not in ('equal','aggregate','expert')
   or jsonb_typeof(definition->'expertWeights') is distinct from 'object' then raise invalid_parameter_value;end if;
  for coefficient in select * from jsonb_each(definition->'expertWeights') loop
   if coefficient.key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or jsonb_typeof(coefficient.value) is distinct from 'number' then raise invalid_parameter_value;end if;
   if coefficient.value::text::numeric not between 0 and 1 then raise invalid_parameter_value;end if;
  end loop;
  if definition->>'mode'='expert' and not exists(select 1 from private.bamco_weighting_sets s
   where not s.is_example and s.id::text=definition->>'expertId' and s.weights-'0'<>'{}'::jsonb) then raise invalid_parameter_value;end if;
  if exists(select 1 from private.bamco_weighting_sets where not is_example and weights-'0'<>'{}'::jsonb)
   and (exists(select 1 from private.bamco_weighting_sets s where not s.is_example and s.weights-'0'<>'{}'::jsonb and not (definition->'expertWeights' ? s.id::text))
    or abs((select coalesce(sum((definition->'expertWeights'->>s.id::text)::numeric),0) from private.bamco_weighting_sets s where not s.is_example and s.weights-'0'<>'{}'::jsonb)-1)>0.000000001) then raise invalid_parameter_value;end if;
  if definition->>'mode'='aggregate' and not exists(select 1 from private.bamco_weighting_sets where not is_example and weights-'0'<>'{}'::jsonb) then raise invalid_parameter_value;end if;
  if expected_revision=0 then
   insert into private.bamco_weighting_policy as s values(true,definition,1) on conflict do nothing returning to_jsonb(s) into result;
  else
   update private.bamco_weighting_policy s set definition=bamco_weighting_policy.definition,revision=s.revision+1
    where s.singleton and s.revision=expected_revision returning to_jsonb(s) into result;
  end if;
  if result is null then return null;end if;
 elsif operation is distinct from 'read' then raise invalid_parameter_value;end if;
 select s.definition,s.revision into current_definition,current_revision from private.bamco_weighting_policy s;
 current_definition:=coalesce(current_definition,'{"mode":"equal","expertId":null,"expertWeights":{}}'::jsonb);
 -- Normalize legacy ratios and give new experts zero weight once a policy exists.
 -- With no configured weights, initialize equal shares across completed experts.
 with factors as (
  select s.id::text id,coalesce((current_definition->'expertWeights'->>s.id::text)::numeric,
   case when current_definition->'expertWeights'='{}'::jsonb then 1 else 0 end) factor
  from private.bamco_weighting_sets s where not s.is_example and s.weights-'0'<>'{}'::jsonb
 ), normalized as (
  select id,case when sum(factor) over()>0 then factor/sum(factor) over() else 1::numeric/count(*) over() end share from factors
 ) select jsonb_set(current_definition,'{expertWeights}',coalesce(jsonb_object_agg(id,share),'{}'::jsonb)) into current_definition from normalized;
 current_revision:=coalesce(current_revision,0);
 aggregate_weights:=private.bamco_blend_weights(current_definition->'expertWeights');
 effective_weights:=case current_definition->>'mode' when 'aggregate' then aggregate_weights
  when 'expert' then private.bamco_blend_weights('{}'::jsonb,current_definition->>'expertId') else '{}'::jsonb end;
 if allowed then
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.profile->>'name','weights',s.weights-'0') order by s.profile->>'name',s.respondent),'[]'::jsonb)
   into experts from private.bamco_weighting_sets s where not s.is_example and s.weights-'0'<>'{}'::jsonb;
 end if;
 return jsonb_build_object('definition',current_definition,'revision',current_revision,'canEdit',allowed,'experts',experts,
  'aggregate',aggregate_weights,'effective',jsonb_build_object('mode',current_definition->>'mode','weights',effective_weights,'revision',current_revision));
end;
$$;
revoke all on function public.bamco_weighting_policy(text,jsonb,integer) from public,anon;
grant execute on function public.bamco_weighting_policy(text,jsonb,integer) to authenticated;
