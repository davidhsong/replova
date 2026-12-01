begin;

alter table public.tap_feedback add column reviewed_at timestamptz,
 add column praise_themes jsonb not null default '[]';
alter table public.issue_playbooks add column dashboard_plan jsonb not null default '{}';

-- Historical operational themes are concerns. New praise stays separate so
-- existing issue detection and automation continue to read complaint evidence.
create function public.dashboard_mention(p_theme jsonb)
returns text language sql immutable set search_path='' as $$
 select case when p_theme->>'polarity'='praise' then 'praise' else 'concern' end
$$;

create function public.dashboard_feedback(
 p_locations uuid[], p_start date, p_end date, p_device uuid default null,
 p_rating int default null, p_theme text default null, p_polarity text default null,
 p_search text default null, p_written boolean default false, p_review text default null,
 p_sort text default 'newest', p_offset int default 0, p_limit int default 6, p_entry uuid default null
) returns jsonb language sql stable set search_path='' as $$
 with visits as materialized (
  select f.id,f.location_id,f.placard_id,f.rating,f.comment,f.created_at,f.analysis_status,
   f.urgent,f.sentiment,f.reviewed_at,(f.themes || f.praise_themes) themes,s.name placement,p.device_name,p.product_type,l.name location,l.pilot_timezone zone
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

create function public.dashboard_summary(p_locations uuid[],p_start date,p_end date,p_device uuid default null,
 p_type text default null,p_activity text default null,p_devices boolean default false)
returns jsonb language sql stable set search_path='' as $$
 with bounds as (
  select id,name,pilot_timezone zone,p_start-(p_end-p_start+1) prior
  from public.restaurants where id=any(p_locations) and active
 ), device_list as materialized (
  select p.id,p.location_id,p.device_name name,p.product_type type,s.name placement,b.name location,b.zone,
   h.last_at,coalesce(h.n,0) n,coalesce(h.prior,0) prior
  from bounds b join public.tap_placards p on p.location_id=b.id
  left join public.tap_placements s on s.id=p.placement_id
  left join lateral (
   select (select f.created_at from public.tap_feedback f where f.placard_id=p.id and not f.is_test order by f.created_at desc limit 1) last_at,
    count(*) filter(where f.created_at>=p_start::timestamp at time zone b.zone) n,
    count(*) filter(where f.created_at<p_start::timestamp at time zone b.zone) prior
   from public.tap_feedback f where f.placard_id=p.id and not f.is_test
    and f.created_at>=b.prior::timestamp at time zone b.zone
    and f.created_at<(p_end+1)::timestamp at time zone b.zone
  ) h on true
  where p_devices and p.revoked_at is null and (p_device is null or p.id=p_device) and (p_type is null or p.product_type=p_type)
  and (p_activity is null or (h.n>0)=(p_activity='active'))
 ), visits as materialized (
  select f.id,f.rating,(f.themes || f.praise_themes) themes,f.urgent,f.placard_id,f.created_at,
   (f.created_at at time zone b.zone)::date as day
  from bounds b join public.tap_feedback f on f.location_id=b.id
  where not f.is_test and f.created_at>=b.prior::timestamp at time zone b.zone
   and f.created_at<(p_end+1)::timestamp at time zone b.zone
   and ((p_device is null and p_type is null and p_activity is null) or f.placard_id in (select id from device_list))
 ), days as (
  select day,count(*) n,count(*) filter(where rating>=4) high,count(*) filter(where rating=3) mid,
   count(*) filter(where rating<=2) low, sum(rating) points from visits group by day
 ), mentions as (
  select distinct on (v.id,public.tap_category_key(t)) v.id,public.tap_category_key(t) key,t->>'name' name,v.day,
   public.dashboard_mention(t) polarity
  from visits v cross join lateral jsonb_array_elements(v.themes) with ordinality j(t,ord)
  where nullif(trim(t->>'name'),'') is not null
  order by v.id,public.tap_category_key(t),
   (public.dashboard_mention(t)='concern') desc,ord
 ), topics as (
  select m.key,case when count(distinct lower(m.name))=1 then min(m.name)
   else coalesce(c.label,min(m.name)) end name,
   count(*) filter(where day>=p_start and polarity='praise') praise,
   count(*) filter(where day>=p_start and polarity='concern') concern,
   count(*) filter(where day<p_start and polarity='concern') prior
  from mentions m left join public.tap_categories c on c.id=m.key
  group by m.key,c.label
 ), series as (
  select placard_id,day,count(*) n from visits where p_devices and day>=p_start group by placard_id,day
 )
 select jsonb_build_object(
  'days',coalesce((select jsonb_agg(d order by day) from days d),'[]'),
  'topics',coalesce((select jsonb_agg(t order by praise+concern desc,name) from topics t),'[]'),
  'devices',coalesce((select jsonb_agg(d order by n desc,name,id) from device_list d),'[]'),
  'series',coalesce((select jsonb_agg(s) from series s),'[]'),
  'urgent',coalesce((select jsonb_agg(u) from (select v.id,v.day from visits v where urgent and day>=p_start order by created_at desc limit 3) u),'[]'))
$$;

create index dashboard_feedback_device_time on public.tap_feedback(placard_id,created_at desc) where not is_test;

revoke all on function public.dashboard_feedback(uuid[],date,date,uuid,int,text,text,text,boolean,text,text,int,int,uuid),
 public.dashboard_summary(uuid[],date,date,uuid,text,text,boolean), public.dashboard_mention(jsonb) from public,anon,authenticated;
grant execute on function public.dashboard_feedback(uuid[],date,date,uuid,int,text,text,text,boolean,text,text,int,int,uuid),
 public.dashboard_summary(uuid[],date,date,uuid,text,text,boolean), public.dashboard_mention(jsonb) to service_role;
notify pgrst,'reload schema';
commit;
