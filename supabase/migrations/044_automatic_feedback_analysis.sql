begin;

alter table public.tap_analysis_locations add column enabled boolean not null default true;
grant update (enabled) on public.tap_analysis_locations to service_role;

-- An owner can pause analysis without resetting a pilot cutoff or replenishing its budget.
create view public.tap_enabled_analysis_locations with (security_invoker = true) as
  select location_id, enabled_from, remaining_claims from public.tap_analysis_locations where enabled;
revoke all on public.tap_enabled_analysis_locations from public, anon, authenticated, service_role;
grant select on public.tap_enabled_analysis_locations to service_role;
-- PostgreSQL requires UPDATE privileges for the worker's row locks.
grant update (remaining_claims) on public.tap_enabled_analysis_locations to service_role;

create function public.tap_default_location_analysis() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.tap_analysis_locations(location_id, enabled_from)
  values (new.id, new.created_at) on conflict (location_id) do nothing;
  return new;
end $$;
revoke all on function public.tap_default_location_analysis() from public, anon, authenticated, service_role;
create trigger tap_default_location_analysis after insert or update of active, workspace_id on public.restaurants
  for each row when (new.active and new.workspace_id is not null)
  execute function public.tap_default_location_analysis();

-- Newly eligible locations include their already-saved comments. Keep existing operator limits.
insert into public.tap_analysis_locations(location_id, enabled_from)
select id, created_at from public.restaurants where active and workspace_id is not null
on conflict (location_id) do nothing;

create or replace function public.tap_claim_scoped_analysis() returns setof public.tap_feedback
language plpgsql set search_path='' as $$
declare site public.tap_analysis_locations; job uuid;
begin
  select a.* into site from public.tap_enabled_analysis_locations a
  join public.restaurants l on l.id=a.location_id and l.active
  cross join lateral (
    select f.next_attempt from public.tap_feedback f
    where f.location_id=a.location_id and f.created_at>=a.enabled_from
      and f.analysis_status<>'ready' and f.attempts<6 and f.next_attempt<=now()
    order by f.next_attempt,f.id limit 1
  ) due
  where a.remaining_claims is distinct from 0
  order by l.tap_last_claimed_at nulls first,due.next_attempt,l.id
  limit 1 for update of a skip locked;
  if not found then return; end if;

  select f.id into job from public.tap_feedback f
  where f.location_id=site.location_id and f.created_at>=site.enabled_from
    and f.analysis_status<>'ready' and f.attempts<6 and f.next_attempt<=now()
  order by f.next_attempt,f.id limit 1 for update skip locked;
  if not found then return; end if;

  if site.remaining_claims is not null then
    update public.tap_analysis_locations set remaining_claims=remaining_claims-1 where location_id=site.location_id;
  end if;
  update public.restaurants set tap_last_claimed_at=clock_timestamp() where id=site.location_id;
  return query update public.tap_feedback set lease=gen_random_uuid(),analysis_status='working',
    attempts=attempts+1,next_attempt=now()+interval '3 minutes' where id=job returning *;
end $$;

-- This is the dispatch authorization boundary. A reserved last claim can start at zero balance.
create or replace function public.tap_analysis_can_start(p_id uuid,p_lease uuid) returns boolean
language sql set search_path='' as $$
  select exists(select 1 from public.tap_enabled_analysis_locations a
    join public.restaurants l on l.id=a.location_id and l.active
    join public.tap_feedback f on f.location_id=a.location_id and f.created_at>=a.enabled_from
    where f.id=p_id and f.lease=p_lease and f.analysis_status='working' and f.next_attempt>now()
    for share of a,l,f)
$$;

create or replace function public.tap_retry_analysis(p_location uuid,p_id uuid) returns void
language sql set search_path='' as $$
  update public.tap_feedback f set analysis_status='pending',attempts=0,lease=null,next_attempt=now()
  from public.tap_enabled_analysis_locations a join public.restaurants l on l.id=a.location_id and l.active
  where a.location_id=p_location and f.location_id=a.location_id and f.id=p_id
    and f.analysis_status='failed' and f.created_at>=a.enabled_from and a.remaining_claims is distinct from 0
$$;

create or replace function public.tap_flow_period(p_location uuid,p_start date,p_end date,p_source uuid,p_rating int,p_test boolean,p_theme text,p_page int,p_entry uuid,p_flow text)
returns jsonb language sql stable set search_path='' as $$
 with visits as materialized (select * from public.tap_visits(p_location,p_start,p_end,p_source,p_rating,p_test)),
 mentions as materialized (
  select distinct v.id,v.urgent, public.tap_category_key(t) category from visits v cross join lateral jsonb_array_elements(v.themes) t
 ), counts as (
  select m.category,coalesce(c.label,'Other · '||substr(m.category,7)) theme,count(*) n,count(*) filter(where m.urgent) urgent
  from mentions m left join public.tap_categories c on c.id=m.category group by m.category,c.label
 ), selected as (select public.tap_category_key(jsonb_build_object('name',p_theme)) category),
 scoped as (select v.*, case
   when nullif(trim(v.comment),'') is null then 'rating'
   when v.analysis_status='working' then 'pending'
   when v.analysis_status='failed' then 'unavailable'
   when v.analysis_status<>'ready' then case when exists(select 1 from public.tap_enabled_analysis_locations a where a.location_id=p_location and v.created_at>=a.enabled_from and a.remaining_claims is distinct from 0) then 'pending' else 'unavailable' end
   when v.urgent then 'urgent'
   when jsonb_array_length(v.themes)>0 then 'other'
   else 'clear' end as leaf from visits v where (p_entry is null or v.id=p_entry) and
 (p_theme is null or v.id in (select m.id from mentions m,selected s where m.category=s.category))),
 leaves as (select leaf,count(*) n from scoped group by leaf),
 filtered as (select * from scoped where p_flow is null or p_flow='total' or leaf=p_flow or (p_flow='written' and leaf<>'rating') or (p_flow='issue' and leaf in ('urgent','other'))),
 page_rows as (select * from filtered order by created_at desc,id limit 25 offset greatest(0,least(p_page,100000))*25)
 select jsonb_build_object('total',(select count(*) from visits),'matches',(select count(*) from filtered),
 'leaves',coalesce((select jsonb_object_agg(leaf,n) from leaves),'{}'),
 'ranked',coalesce((select jsonb_agg(to_jsonb(c) order by n desc,theme) from counts c),'[]'),
 'rows',coalesce((select jsonb_agg(to_jsonb(r) order by created_at desc,id) from page_rows r),'[]'),
 'category',(select category from selected),
 'related',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'theme',b.theme,'quarter',b.quarter_start,'category',b.category_id) order by b.created_at desc)
 from public.issue_playbooks b,selected s where b.location_id=p_location and b.is_test=p_test and
 coalesce(b.category_id,public.tap_category_key(jsonb_build_object('name',b.theme)))=s.category),'[]'))
$$;

notify pgrst, 'reload schema';
commit;
