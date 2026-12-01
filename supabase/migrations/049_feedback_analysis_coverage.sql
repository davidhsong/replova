begin;

-- Store the fallback independently so a rating or a generic comment cannot
-- become evidence for an operational issue or suppress an evidence-based theme.
alter table public.tap_feedback add column general_theme text;

create function public.tap_set_general_theme() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  new.general_theme := case
    when new.analysis_status <> 'ready'
      or jsonb_array_length(new.themes) + jsonb_array_length(new.praise_themes) > 0 then null
    when new.is_test or not exists (
      select 1 from public.tap_enabled_analysis_locations a
      join public.restaurants l on l.id=a.location_id and l.active
      where a.location_id=new.location_id
    ) then new.general_theme
    when new.comment <> '' then 'General feedback'
    when new.rating >= 4 then 'Positive rating'
    when new.rating <= 2 then 'Low rating'
    else 'Neutral rating'
  end;
  return new;
end $$;
revoke all on function public.tap_set_general_theme() from public, anon, authenticated, service_role;
create trigger tap_set_general_theme before insert or update of analysis_status, themes, praise_themes on public.tap_feedback
  for each row execute function public.tap_set_general_theme();

create function public.tap_backfill_general_themes() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.tap_feedback set analysis_status=analysis_status
    where location_id=new.location_id and analysis_status='ready' and not is_test and general_theme is null
      and themes='[]'::jsonb and praise_themes='[]'::jsonb;
  return new;
end $$;
revoke all on function public.tap_backfill_general_themes() from public, anon, authenticated, service_role;
create trigger tap_backfill_general_themes after update of enabled on public.tap_analysis_locations
  for each row when (new.enabled and not old.enabled)
  execute function public.tap_backfill_general_themes();

update public.tap_feedback f set analysis_status=f.analysis_status
  from public.tap_enabled_analysis_locations a
  where f.location_id=a.location_id and f.analysis_status='ready' and not f.is_test
    and f.themes='[]'::jsonb and f.praise_themes='[]'::jsonb;

-- Normal workspace analysis includes earlier saved comments and keeps retrying
-- transient model failures. Explicitly capped pilot locations keep their cutoff
-- and claim budget.
update public.tap_feedback f set next_attempt=now()
  from public.tap_analysis_locations a
  where a.location_id=f.location_id and a.remaining_claims is null
    and f.analysis_status='failed' and not f.is_test and f.comment<>'' and f.next_attempt='infinity';


create or replace function public.tap_claim_scoped_analysis() returns setof public.tap_feedback
language plpgsql set search_path='' as $$
declare site public.tap_analysis_locations; job uuid;
begin
  select a.* into site from public.tap_enabled_analysis_locations a
  join public.restaurants l on l.id=a.location_id and l.active
  cross join lateral (
    select f.next_attempt from public.tap_feedback f
    where f.location_id=a.location_id and (a.remaining_claims is null or f.created_at>=a.enabled_from)
      and f.analysis_status<>'ready' and (f.attempts<6 or a.remaining_claims is null and not f.is_test) and f.next_attempt<=now()
    order by f.next_attempt,f.id limit 1
  ) due
  where a.remaining_claims is distinct from 0
  order by l.tap_last_claimed_at nulls first,due.next_attempt,l.id
  limit 1 for update of a skip locked;
  if not found then return; end if;

  select f.id into job from public.tap_feedback f
  where f.location_id=site.location_id and (site.remaining_claims is null or f.created_at>=site.enabled_from)
    and f.analysis_status<>'ready' and (f.attempts<6 or site.remaining_claims is null and not f.is_test) and f.next_attempt<=now()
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
    join public.tap_feedback f on f.location_id=a.location_id and (a.remaining_claims is null or f.created_at>=a.enabled_from)
    where f.id=p_id and f.lease=p_lease and f.analysis_status='working' and f.next_attempt>now()
    for share of a,l,f)
$$;

create or replace function public.tap_retry_analysis(p_location uuid,p_id uuid) returns void
language sql set search_path='' as $$
  update public.tap_feedback f set analysis_status='pending',attempts=0,lease=null,next_attempt=now()
  from public.tap_enabled_analysis_locations a join public.restaurants l on l.id=a.location_id and l.active
  where a.location_id=p_location and f.location_id=a.location_id and f.id=p_id
    and f.analysis_status='failed' and (a.remaining_claims is null or f.created_at>=a.enabled_from) and a.remaining_claims is distinct from 0
$$;


create or replace function public.dashboard_feedback(
 p_locations uuid[], p_start date, p_end date, p_device uuid default null,
 p_rating int default null, p_theme text default null, p_polarity text default null,
 p_search text default null, p_written boolean default false, p_review text default null,
 p_sort text default 'newest', p_offset int default 0, p_limit int default 6, p_entry uuid default null
) returns jsonb language sql stable set search_path='' as $$
 with visits as materialized (
  select f.id,f.location_id,f.placard_id,f.rating,f.comment,f.created_at,f.analysis_status,
   f.urgent,f.sentiment,f.reviewed_at,f.general_theme,(f.themes || f.praise_themes) themes,s.name placement,p.device_name,p.product_type,l.name location,l.pilot_timezone zone
  from public.restaurants l join public.tap_feedback f on f.location_id=l.id
  join public.tap_placards p on p.id=f.placard_id
  left join public.tap_placements s on s.id=f.placement_id
  where l.id=any(p_locations) and l.active and not f.is_test
   and (p_start is null or f.created_at >= p_start::timestamp at time zone l.pilot_timezone)
   and f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone
   and (p_device is null or f.placard_id=p_device) and (p_rating is null or f.rating=p_rating)
   and (p_entry is null or f.id=p_entry)
   and (p_search is null or strpos(lower(f.comment),lower(p_search))>0 or strpos(lower(s.name),lower(p_search))>0)
   and (not p_written or f.comment<>'')
   and (p_review is null or (f.reviewed_at is not null)= (p_review='reviewed'))
   and ((p_theme is null and p_polarity is null) or exists (
      select 1 from jsonb_array_elements(f.themes || f.praise_themes) t
      where (p_theme is null or public.tap_category_key(t)=p_theme)
      and (p_polarity is null or public.dashboard_mention(t)=p_polarity)
      and (p_polarity is distinct from 'praise' or not exists (
        select 1 from jsonb_array_elements(f.themes || f.praise_themes) other
        where public.tap_category_key(other)=public.tap_category_key(t)
          and public.dashboard_mention(other)='concern'
      ))
   ))
 ), ordered as (
  select row_number() over (order by case when p_sort='highest' then rating end desc,
   case when p_sort='lowest' then rating end, case when p_sort='oldest' then created_at end,
   created_at desc,id) row_number,v.*
  from visits v
 ), page as (
  select * from ordered order by row_number offset greatest(0,p_offset) limit greatest(1,least(500,p_limit))
 )
 select jsonb_build_object('total',(select count(*) from visits),
  'written',(select count(*) from visits where comment<>''),
  'rows',coalesce((select jsonb_agg(to_jsonb(page)-'row_number' order by row_number) from page),'[]'))
$$;


notify pgrst, 'reload schema';
commit;
