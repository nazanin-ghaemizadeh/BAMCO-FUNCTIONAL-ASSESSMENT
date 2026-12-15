-- Run after assessment-weighting-bayesian.sql. Keep existing answers and settings intact.
-- The editor receives only completed comparisons in its own questionnaire scope.
-- Case readers receive the saved posterior means, never individual comparisons.
create or replace function public.bamco_weighting_policy(
  operation text default 'read', definition jsonb default null, expected_revision integer default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor jsonb:=private.bamco_actor();
  allowed boolean:=coalesce(actor->>'admin'='true' or (actor->'grants')?'settings-weighting',false);
  sizes constant integer[]:=array[15,8,4,11,3,22,22,3,12,13,5,2,7,7,3,9];
  choice jsonb;
  rev integer;
  people jsonb;
  effective jsonb;
  count_ids integer;
  snapshot jsonb;
  updates integer;
  g integer;
  common boolean;
  vector jsonb;
  section_count integer:=0;
begin
  if actor is null then raise insufficient_privilege;end if;
  if operation in ('editor','save_bayes') and not allowed then raise insufficient_privilege;end if;
  if operation='editor' then
    select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.profile->>'name',
      'forms',usable.forms,'version',encode(sha256(s.edit_hash||convert_to(jsonb_build_array(actor->>'id',s.id,usable.forms)::text,'UTF8')),'hex')) order by s.profile->>'name',s.respondent),'[]'::jsonb)
    into people
    from private.bamco_weighting_sets s
    left join private.bamco_weighting_invites i on i.panel_id=s.panel_id
    cross join lateral (select jsonb_object_agg(f.key,f.value) forms from jsonb_each(s.forms) f where s.weights ? f.key) usable
    where not s.is_example and usable.forms is not null and
      (actor->>'admin'='true' or i.owner_id=(actor->>'id')::uuid
       or s.edit_hash=sha256(convert_to(definition->'keys'->>(s.id::text),'UTF8'))
       or exists(select from private.bamco_weighting_panels p where p.id=s.panel_id
         and p.manager_hash=sha256(convert_to(definition->'managers'->>(p.id::text),'UTF8'))));
  elsif operation='save_bayes' then
    if expected_revision is null or expected_revision<0 or jsonb_typeof(definition) is distinct from 'object'
      or octet_length(definition::text)>100000 or definition->>'method' is distinct from 'bayesian-bwm'
      or coalesce(definition->>'mode','') not in ('equal','expert','aggregate')
      or jsonb_typeof(definition->'ids') is distinct from 'array'
      or jsonb_typeof(definition->'versions') is distinct from 'object'
      or jsonb_typeof(definition->'weights') is distinct from 'object'
      or jsonb_typeof(definition->'group') is distinct from 'number'
      or definition->>'group' !~ '^(0|[1-9]|1[0-5])$'
      or definition-array['method','mode','ids','versions','weights','group']<>'{}'::jsonb then
      raise invalid_parameter_value;
    end if;
    count_ids:=jsonb_array_length(definition->'ids');
    if (definition->>'mode'='equal' and count_ids<>0) or (definition->>'mode'='expert' and count_ids<>1)
      or (definition->>'mode'='aggregate' and count_ids<2)
      or (select count(distinct value) from jsonb_array_elements_text(definition->'ids'))<>count_ids
      or (select count(*) from jsonb_object_keys(definition->'versions'))<>count_ids then
      raise invalid_parameter_value;
    end if;
    -- Serialize concurrent edits of selected questionnaires until the snapshot is saved.
    perform s.id from private.bamco_weighting_sets s where not s.is_example
      and definition->'ids' ? s.id::text order by s.id for share;
    get diagnostics updates=row_count;
    if updates<>count_ids or exists(
      select from private.bamco_weighting_sets s
      cross join lateral (select jsonb_object_agg(f.key,f.value) forms from jsonb_each(s.forms) f where s.weights ? f.key) usable
      where definition->'ids' ? s.id::text and (usable.forms is null or
        encode(sha256(s.edit_hash||convert_to(jsonb_build_array(actor->>'id',s.id,usable.forms)::text,'UTF8')),'hex') is distinct from definition->'versions'->>(s.id::text))
    ) then return null;end if;
    for g in 0..15 loop
      common:=count_ids>0 and not exists(select from private.bamco_weighting_sets s
        where definition->'ids' ? s.id::text and not (s.weights ? g::text));
      if common is distinct from (definition->'weights' ? g::text) then raise invalid_parameter_value;end if;
      if not common then continue;end if;
      section_count:=section_count+1;
      vector:=definition->'weights'->g::text;
      if jsonb_typeof(vector) is distinct from 'array' or jsonb_array_length(vector)<>sizes[g+1]
        or exists(select from jsonb_array_elements(vector) v where jsonb_typeof(v)<>'number'
          or v::text::numeric<=0 or v::text::numeric>1)
        or abs((select sum(value::numeric) from jsonb_array_elements_text(vector))-1)>0.000000001
        then raise invalid_parameter_value;end if;
    end loop;
    if (count_ids>0 and section_count=0)
      or section_count<>(select count(*) from jsonb_object_keys(definition->'weights')) then raise invalid_parameter_value;end if;
    -- The revision token is scoped to the viewer and the completed forms. Never persist it.
    snapshot:=(definition-'versions')||jsonb_build_object('savedBy',actor->>'id');
    if expected_revision=0 then
      insert into private.bamco_weighting_policy(singleton,definition,revision)
        values(true,snapshot,1) on conflict do nothing;
    else
      update private.bamco_weighting_policy s set definition=snapshot,revision=s.revision+1
        where s.singleton and s.revision=expected_revision;
    end if;
    if not found then return null;end if;
  elsif operation is distinct from 'read' then raise invalid_parameter_value;
  end if;
  select s.definition,s.revision into choice,rev from private.bamco_weighting_policy s where s.singleton;
  choice:=coalesce(choice,'{"mode":"equal","ids":[]}'::jsonb);
  rev:=coalesce(rev,0);
  -- Retain any pre-migration case policy until its owner explicitly saves a new one.
  effective:=case when choice->>'method'='bayesian-bwm' then choice->'weights'
    when choice->>'mode'='aggregate' then private.bamco_blend_weights(choice->'expertWeights')
    when choice->>'mode'='expert' then private.bamco_blend_weights('{}'::jsonb,choice->>'expertId')
    else '{}'::jsonb end;
  return jsonb_build_object('revision',rev,'canEdit',allowed,'experts',people,
    'definition',case when allowed and (actor->>'admin'='true' or choice->>'savedBy'=actor->>'id')
      then choice-'weights'-'savedBy' else jsonb_build_object('mode',choice->>'mode') end,
    'effective',jsonb_build_object('mode',choice->>'mode','weights',effective,'method',choice->>'method','revision',rev));
end;
$$;
revoke all on function public.bamco_weighting_policy(text,jsonb,integer) from public,anon;
grant execute on function public.bamco_weighting_policy(text,jsonb,integer) to authenticated;
notify pgrst,'reload schema';
