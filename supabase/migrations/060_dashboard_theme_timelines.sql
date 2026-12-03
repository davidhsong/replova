begin;

create function public.dashboard_theme_timelines(p_locations uuid[], p_start date, p_end date, p_themes text[])
returns jsonb
language sql stable set search_path = pg_catalog, pg_temp as $$
  with daily as (
    select matches.theme, (f.created_at at time zone l.pilot_timezone)::date as day, count(*) as n
    from public.restaurants l
    join public.tap_feedback f on f.location_id=l.id
    cross join lateral (
      select distinct public.tap_category_key(t) as theme
      from jsonb_array_elements(f.themes || f.praise_themes) t
      where public.tap_category_key(t)=any(p_themes)
    ) matches
    where l.id=any(p_locations) and l.active and not f.is_test and f.analysis_status='ready'
      and f.created_at >= p_start::timestamp at time zone l.pilot_timezone
      and f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone
    group by 1,2
  )
  select coalesce(jsonb_agg(to_jsonb(daily) order by theme, day), '[]'::jsonb) from daily;
$$;

revoke all on function public.dashboard_theme_timelines(uuid[],date,date,text[]) from public, anon, authenticated;
grant execute on function public.dashboard_theme_timelines(uuid[],date,date,text[]) to service_role;
notify pgrst, 'reload schema';
commit;
