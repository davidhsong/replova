begin;

alter table public.issue_playbooks add column archived_at timestamptz;

-- Archived plans retain their evidence and audit trail, but stale links and
-- previously authorized operations cannot change a retired plan.
create function replova_private.reject_archived_playbook_write()
returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  if old.archived_at is not null then
    raise exception 'This playbook is archived';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function replova_private.reject_archived_playbook_write() from public, anon, authenticated;
create trigger reject_archived_playbook_write
before update or delete on public.issue_playbooks
for each row execute function replova_private.reject_archived_playbook_write();

create function public.dashboard_theme_timeline(p_locations uuid[], p_start date, p_end date, p_theme text)
returns table(day date, n bigint)
language sql stable set search_path = pg_catalog, pg_temp as $$
  select (f.created_at at time zone l.pilot_timezone)::date as day, count(*) as n
  from public.restaurants l
  join public.tap_feedback f on f.location_id=l.id
  where l.id=any(p_locations) and l.active and not f.is_test and f.analysis_status='ready'
    and f.created_at >= p_start::timestamp at time zone l.pilot_timezone
    and f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone
    and exists (
      select 1 from jsonb_array_elements(f.themes || f.praise_themes) t
      where public.tap_category_key(t)=p_theme
    )
  group by 1 order by 1;
$$;
revoke all on function public.dashboard_theme_timeline(uuid[],date,date,text) from public, anon, authenticated;
grant execute on function public.dashboard_theme_timeline(uuid[],date,date,text) to service_role;

create or replace function public.dashboard_feedback(
 p_locations uuid[], p_start date, p_end date, p_device uuid default null,
 p_rating int default null, p_theme text default null, p_polarity text default null,
 p_search text default null, p_written boolean default false, p_review text default null,
 p_sort text default 'newest', p_offset int default 0, p_limit int default 6, p_entry uuid default null
) returns jsonb language sql stable set search_path='' as $$
 with visits as materialized (
  select f.id,f.location_id,f.placard_id,f.rating,f.comment,f.created_at,f.analysis_status,
   f.urgent,f.sentiment,f.reviewed_at,f.general_theme,(f.themes || f.praise_themes) themes,s.name placement,p.device_name,p.product_type,f.source,f.original_review_date,f.partial_transcription,demo.device_name demo_device_name,l.name location,l.pilot_timezone zone
  from public.restaurants l join public.tap_feedback f on f.location_id=l.id
  left join public.tap_placards p on p.id=f.placard_id
  left join public.tap_placements s on s.id=f.placement_id
  left join public.feedback_device_estimates e on f.source='yelp' and e.feedback_id=f.id
  left join public.tap_placards demo on demo.id=e.device_id and demo.location_id=f.location_id and demo.revoked_at is null
  where l.id=any(p_locations) and l.active and not f.is_test
   and (p_start is null or f.created_at >= p_start::timestamp at time zone l.pilot_timezone)
   and f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone
   and (p_device is null or f.placard_id=p_device or demo.id=p_device) and (p_rating is null or f.rating=p_rating)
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

create or replace function public.dashboard_employee_feedback(
 p_locations uuid[], p_start date, p_end date, p_device uuid default null,
 p_rating int default null, p_theme text default null, p_polarity text default null,
 p_search text default null, p_written boolean default false, p_review text default null,
 p_sort text default 'newest', p_offset int default 0, p_limit int default 6, p_entry uuid default null, p_employee uuid default null
) returns jsonb language sql stable set search_path='' as $$
 with people as materialized (
  select p.id,p.workspace_id,p.display_name,
    count(*) over(partition by p.workspace_id,split_part(trim(regexp_replace(lower(p.display_name),'[^[:alnum:]]+',' ','g')),' ',1))=1 as short
  from public.playbook_people p where p_employee is not null and p.active
    and p.workspace_id in (select workspace_id from public.restaurants where id=any(p_locations))
 ), visits as materialized (
  select f.id,f.location_id,f.placard_id,f.rating,f.comment,f.created_at,f.analysis_status,
   f.urgent,f.sentiment,f.reviewed_at,f.general_theme,(f.themes || f.praise_themes) themes,s.name placement,p.device_name,p.product_type,f.source,f.original_review_date,f.partial_transcription,demo.device_name demo_device_name,l.name location,l.pilot_timezone zone
  from public.restaurants l join public.tap_feedback f on f.location_id=l.id
  left join public.tap_placards p on p.id=f.placard_id
  left join public.tap_placements s on s.id=f.placement_id
  left join public.feedback_device_estimates e on f.source='yelp' and e.feedback_id=f.id
  left join public.tap_placards demo on demo.id=e.device_id and demo.location_id=f.location_id and demo.revoked_at is null
  where l.id=any(p_locations) and l.active and not f.is_test
   and (p_start is null or f.created_at >= p_start::timestamp at time zone l.pilot_timezone)
   and f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone
   and (p_device is null or f.placard_id=p_device or demo.id=p_device) and (p_rating is null or f.rating=p_rating)
   and (p_entry is null or f.id=p_entry)
   and (p_employee is null or exists(select 1 from people p where p.id=p_employee and p.workspace_id=l.workspace_id
     and public.dashboard_employee_match(f.comment,p.display_name,p.short)))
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
