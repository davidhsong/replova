begin;
alter table public.tap_feedback add column analysis_summary text, add column topics_corrected_at timestamptz;
alter table public.assistant_conversations add column feedback_id uuid references public.tap_feedback(id) on delete set null;

-- Count each response once per operational category, even when several passages mention it.
create function public.feedback_inbox_topics(p_locations uuid[], p_start date, p_end date)
returns table(location_id uuid, category text, names text[], concerns bigint)
language sql stable set search_path='' as $$
 select f.location_id,public.tap_category_key(t),array_agg(distinct t->>'name' order by t->>'name'),
   count(distinct f.id) filter(where public.dashboard_mention(t)='concern')
 from public.restaurants l join public.tap_feedback f on f.location_id=l.id
 cross join lateral jsonb_array_elements(f.themes || f.praise_themes) t
 where l.id=any(p_locations) and l.active and not f.is_test and f.analysis_status='ready'
 and (p_start is null or f.created_at >= p_start::timestamp at time zone l.pilot_timezone)
 and f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone
 group by f.location_id,public.tap_category_key(t)
$$;

create function public.feedback_inbox_page(
 p_locations uuid[], p_start date, p_end date, p_device uuid default null,
 p_rating int default null, p_theme text default null, p_polarity text default null,
 p_search text default null, p_written boolean default false, p_review text default null,
 p_sort text default 'newest', p_offset int default 0, p_limit int default 6, p_entry uuid default null, p_employee uuid default null,
 p_processing text default null, p_sentiment text default null, p_topic text default null, p_issue text default null,
 p_include_mixed_mentions boolean default false
) returns jsonb language sql stable set search_path='' as $$
 with recurring_locations as materialized (
   select facet.location_id from public.feedback_inbox_topics(p_locations,p_start,p_end) facet
   where p_issue is not null and facet.category=p_issue and facet.concerns>1
 ), people as materialized (
  select p.id,p.workspace_id,p.display_name,
    count(*) over(partition by p.workspace_id,split_part(trim(regexp_replace(lower(p.display_name),'[^[:alnum:]]+',' ','g')),' ',1))=1 as short
  from public.playbook_people p where p_employee is not null and p.active
    and p.workspace_id in (select workspace_id from public.restaurants where id=any(p_locations))
 ), visits as materialized (
  select f.id,f.location_id,f.placard_id,f.rating,f.comment,f.created_at,f.analysis_status,
   f.topics_corrected_at,f.analysis_started_at,f.analysis_finished_at,f.analysis_summary,f.attempts,
   f.urgent,f.sentiment,f.reviewed_at,f.general_theme,(f.themes || f.praise_themes) themes,s.name placement,p.device_name,p.product_type,f.source,f.original_review_date,f.imported_at,f.partial_transcription,demo.device_name demo_device_name,l.name location,l.pilot_timezone zone
  from public.restaurants l join public.tap_feedback f on f.location_id=l.id
  left join public.tap_placards p on p.id=f.placard_id and p.location_id=f.location_id
  left join public.tap_placements s on s.id=f.placement_id and s.location_id=f.location_id
  left join public.feedback_device_estimates e on f.source='yelp' and e.feedback_id=f.id
  left join public.tap_placards demo on demo.id=e.device_id and demo.location_id=f.location_id and demo.revoked_at is null
  where l.id=any(p_locations) and l.active and not f.is_test
   and (p_start is null or f.created_at >= p_start::timestamp at time zone l.pilot_timezone)
   and f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone
   and (p_device is null or f.placard_id=p_device or demo.id=p_device) and (p_rating is null or f.rating=p_rating)
   and (p_processing is null or f.analysis_status=p_processing)
   and (p_sentiment is null or (f.analysis_status='ready' and f.sentiment=p_sentiment))
   and (p_topic is null or exists(select from jsonb_array_elements(f.themes || f.praise_themes) t where t->>'name'=p_topic))
   and (p_issue is null or exists(select from jsonb_array_elements(f.themes) t
     where public.tap_category_key(t)=p_issue and public.dashboard_mention(t)='concern')
     and l.id in (select location_id from recurring_locations))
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
      and (p_include_mixed_mentions or p_polarity is distinct from 'praise' or not exists (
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
  'rows',coalesce((select jsonb_agg((to_jsonb(page)-'row_number') || jsonb_build_object('themes',
    coalesce((select jsonb_agg(t || jsonb_build_object('key',public.tap_category_key(t)) order by ord)
      from jsonb_array_elements(page.themes) with ordinality as mentions(t,ord)), '[]'::jsonb)) order by row_number) from page),'[]'))
$$;

revoke all on function public.feedback_inbox_topics(uuid[],date,date), public.feedback_inbox_page(uuid[],date,date,uuid,int,text,text,text,boolean,text,text,int,int,uuid,uuid,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.feedback_inbox_topics(uuid[],date,date), public.feedback_inbox_page(uuid[],date,date,uuid,int,text,text,text,boolean,text,text,int,int,uuid,uuid,text,text,text,text,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
