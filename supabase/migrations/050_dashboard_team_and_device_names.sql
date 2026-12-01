begin;

create function public.dashboard_employee_match(p_text text,p_name text,p_short boolean)
returns boolean language sql immutable set search_path='' as $$
 with names as (
   select regexp_replace(lower(p_name),'[^[:alnum:]]+',' ','g') normalized,
          regexp_replace(lower(coalesce(p_text,'')),'[^[:alnum:]]+',' ','g') words
 ), parts as (select trim(normalized) full_name,split_part(trim(normalized),' ',1) first_name,words from names)
 select full_name<>'' and (
   (strpos(full_name,' ')>0 and strpos(' '||words||' ',' '||full_name||' ')>0)
   or (p_short and char_length(first_name)>=3 and strpos(' '||words||' ',' '||first_name||' ')>0)
 ) from parts
$$;

create function public.dashboard_team_stats(p_workspace uuid,p_locations uuid[],p_employee uuid default null)
returns table(id uuid,private_count bigint,public_count bigint)
language sql stable set search_path='' as $$
 with people as materialized (
   select p.id,p.display_name,
     count(*) over(partition by split_part(trim(regexp_replace(lower(p.display_name),'[^[:alnum:]]+',' ','g')),' ',1))=1 as short
   from public.playbook_people p where p.workspace_id=p_workspace and p.active
 ), locations as materialized (
   select l.id from public.restaurants l where l.workspace_id=p_workspace and l.active and l.id=any(p_locations)
 )
 select p.id,
   (select count(*) from locations l join public.tap_feedback f on f.location_id=l.id
    where not f.is_test and public.dashboard_employee_match(f.comment,p.display_name,p.short)),
   (select count(*) from locations l join public.reviews r on r.restaurant_id=l.id
    where exists(select 1 from unnest(r.staff_mentions) name where public.dashboard_employee_match(name,p.display_name,p.short))
      or public.dashboard_employee_match(r.review_text,p.display_name,p.short))
 from people p where p_employee is null or p.id=p_employee
$$;

revoke all on function public.dashboard_employee_match(text,text,boolean),public.dashboard_team_stats(uuid,uuid[],uuid)
 from public,anon,authenticated;
grant execute on function public.dashboard_employee_match(text,text,boolean),public.dashboard_team_stats(uuid,uuid[],uuid)
 to service_role;

create function public.dashboard_employee_reviews(p_workspace uuid,p_locations uuid[],p_employee uuid)
returns table(comment text,rating integer,received_at timestamptz)
language sql stable set search_path='' as $$
 with people as (
   select p.id,p.display_name,
     count(*) over(partition by split_part(trim(regexp_replace(lower(p.display_name),'[^[:alnum:]]+',' ','g')),' ',1))=1 as short
   from public.playbook_people p where p.workspace_id=p_workspace and p.active
 )
 select left(coalesce(r.review_text,''),2000),r.rating::integer,to_timestamp(r.review_timestamp)
 from people p
 join public.restaurants l on l.workspace_id=p_workspace and l.active and l.id=any(p_locations)
 join public.reviews r on r.restaurant_id=l.id
 where p.id=p_employee and (
   exists(select 1 from unnest(r.staff_mentions) name where public.dashboard_employee_match(name,p.display_name,p.short))
   or public.dashboard_employee_match(r.review_text,p.display_name,p.short)
 )
 order by r.review_timestamp desc nulls last,r.id limit 8
$$;
revoke all on function public.dashboard_employee_reviews(uuid,uuid[],uuid) from public,anon,authenticated;
grant execute on function public.dashboard_employee_reviews(uuid,uuid[],uuid) to service_role;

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
   f.urgent,f.sentiment,f.reviewed_at,f.general_theme,(f.themes || f.praise_themes) themes,s.name placement,p.device_name,p.product_type,l.name location,l.pilot_timezone zone
  from public.restaurants l join public.tap_feedback f on f.location_id=l.id
  join public.tap_placards p on p.id=f.placard_id
  left join public.tap_placements s on s.id=f.placement_id
  where l.id=any(p_locations) and l.active and not f.is_test
   and (p_start is null or f.created_at >= p_start::timestamp at time zone l.pilot_timezone)
   and f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone
   and (p_device is null or f.placard_id=p_device) and (p_rating is null or f.rating=p_rating)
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

revoke all on function public.dashboard_employee_feedback(uuid[],date,date,uuid,int,text,text,text,boolean,text,text,int,int,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.dashboard_employee_feedback(uuid[],date,date,uuid,int,text,text,text,boolean,text,text,int,int,uuid,uuid)
 to service_role;

create or replace function public.tap_device_confirm(p_workspace uuid,p_user uuid,p_digest text)
returns uuid language plpgsql set search_path='' as $$
declare d public.tap_device_setups; spot uuid;
begin
 select * into d from public.tap_device_setups
  where workspace_id=p_workspace and test_user=p_user and test_digest=p_digest for update;
 if not found then return null; end if;
 if d.verified_at is not null then return d.id; end if;
 if d.test_expires<=now() or d.observed_at is null then return null; end if;
 perform 1 from public.restaurants l join public.business_workspaces w on w.id=l.workspace_id
  where l.id=d.location_id and l.active and w.id=d.workspace_id and w.status='active' for share of l,w;
 if not found then return null; end if;
 insert into public.tap_placements(location_id,name) values(d.location_id,d.placement)
  on conflict(location_id,lower(name)) do update set name=tap_placements.name returning id into spot;
 insert into public.tap_placards(id,location_id,device_name,product_type,placement_id,placement)
  values(d.id,d.location_id,case when d.claim_digest is null then d.placement else 'Replova ' || d.product end,d.product,spot,d.placement);
 update public.tap_device_setups set verified_at=now(),handoff_digest=null,handoff_expires=null where id=d.id;
 return d.id;
end $$;

notify pgrst, 'reload schema';

commit;
