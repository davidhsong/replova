begin;

-- A pattern is a concern about a particular experience within a category.
-- Unrecognized wording only matches another copy of the normalized passage.
create function public.recurring_experience(category text, passage text)
returns text language sql immutable strict set search_path='' as $$
 with s as (select trim(regexp_replace(lower(passage),'[^[:alnum:]]+',' ','g')) words)
 select case
 when category='wait-times' and words ~ '(wait|delay|slow|queue|took|late|line|ages)'
 then case when words ~ '(pick ?up|collect)' then 'Pickup delays'
           when words ~ '(reception|front desk|check in)' then 'Delays at reception'
           when words ~ '(checkout|check out|cashier|register)' then 'Checkout delays'
           when words ~ '(delivery|delivered)' then 'Late deliveries'
           when words ~ '(someone.*help|assistance|to be helped)' then 'Delays getting assistance'
           else null end
 when category='billing' and words ~ '(charged|billed|charge|payment)' and words ~ '(twice|duplicate|double)' then 'Duplicate charges'
 when category='billing' and words ~ 'refund' and words ~ '(still waiting|never arrived|overdue|delayed|not received|never received)' then 'Delayed refunds'
 when category='cleanliness' and words ~ '(bathroom|restroom|toilet)' and words ~ '(dirty|unclean|filthy)' then 'Restroom cleanliness'
 when category='accessibility' and words ~ '(door|entrance)' and words ~ '(blocked|obstructed)' then 'Obstructed entrance'
 when category='communication' and words ~ '(call|voicemail)' and words ~ '(never returned|no call back|never called back|unreturned)' then 'Unreturned calls'
 when category='accuracy' and words ~ '(wrong item|incorrect item|wrong product|different item)' then 'Incorrect item received'
 when category='availability' and words ~ '(appointment|booking)' and words ~ '(cancelled|canceled)' then 'Canceled appointments'
 end from s
$$;

create function public.recurring_observations(p_locations uuid[],p_start date,p_end date)
returns table(location_id uuid,pattern text,title text,category text,id uuid,at timestamptz,day date,
 rating smallint,urgent boolean,comment text,passage text)
language sql stable set search_path='' as $$
 select distinct on (l.id,k.pattern,f.id) l.id,k.pattern,k.title,c.category,f.id,f.created_at,
   (f.created_at at time zone l.pilot_timezone)::date,f.rating,f.urgent,f.comment,t->>'excerpt'
 from public.restaurants l join public.tap_feedback f on f.location_id=l.id
 cross join lateral jsonb_array_elements(f.themes) t
 cross join lateral (select public.tap_category_key(t) category) c
 cross join lateral (select public.recurring_experience(c.category,t->>'excerpt') canonical,
   trim(regexp_replace(lower(t->>'excerpt'),'[^[:alnum:]]+',' ','g')) normalized) x
 cross join lateral (select md5(c.category||'/'||coalesce('canonical/'||x.canonical,'passage/'||x.normalized)) pattern,
   coalesce(x.canonical,left(trim(t->>'excerpt'),110)) title) k
 where l.active and l.id=any(p_locations) and not f.is_test and f.analysis_status='ready'
   and f.source='nfc' and public.dashboard_mention(t)='concern'
   and length(x.normalized)>=5 and strpos(f.comment,t->>'excerpt')>0
   and (p_start is null or f.created_at>=p_start::timestamp at time zone l.pilot_timezone)
   and f.created_at<(p_end+1)::timestamp at time zone l.pilot_timezone
 order by l.id,k.pattern,f.id,t->>'excerpt'
$$;

create function public.recurring_issue_days(p_locations uuid[],p_start date,p_end date)
returns table(location_id uuid,day date,pattern text,title text,category text,n bigint,urgent bigint)
language sql stable set search_path='' as $$
 select o.location_id,o.day,o.pattern,min(o.title),o.category,count(*),count(*) filter(where o.urgent)
 from public.recurring_observations(p_locations,p_start,p_end) o group by o.location_id,o.day,o.pattern,o.category
 union all
 select l.id,(f.created_at at time zone l.pilot_timezone)::date,'','','',count(*),0::bigint
 from public.restaurants l join public.tap_feedback f on f.location_id=l.id
 where l.active and l.id=any(p_locations) and not f.is_test and f.source='nfc'
 and f.created_at>=p_start::timestamp at time zone l.pilot_timezone
 and f.created_at<(p_end+1)::timestamp at time zone l.pilot_timezone group by 1,2
$$;

alter table public.assistant_conversations add column issue_pattern text check(length(issue_pattern)=32),
 add column issue_title text, add column issue_category text;
create index assistant_issue_history on public.assistant_conversations(location_id,issue_pattern,updated_at desc) where issue_pattern is not null;
create table public.recurring_issue_events (
 id bigint generated always as identity primary key, location_id uuid not null references public.restaurants on delete cascade,
 pattern text not null, title text not null, category text not null, stage text not null
 check(stage in ('Action in progress','Monitoring','Resolved','Reopened')), at timestamptz not null default now(),
 actor uuid not null, plan_id uuid references public.issue_playbooks on delete set null,
 evidence jsonb not null, total bigint not null, note text not null,start_day date not null,end_day date not null
);
create index recurring_issue_history on public.recurring_issue_events(location_id,pattern,id desc);
alter table public.recurring_issue_events enable row level security;
revoke all on public.recurring_issue_events from public,anon,authenticated,service_role;
grant select on public.recurring_issue_events to service_role;

create function public.record_recurring_transition(p_location uuid,p_pattern text,p_start date,p_end date,
 p_actor uuid,p_stage text,p_plan uuid,p_note text,p_previous bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare last_event public.recurring_issue_events;
 cohort jsonb; n bigint; pending bigint; label text; cat text; z text; cutoff timestamptz;
begin
 select l.pilot_timezone into strict z from public.restaurants l join public.business_workspaces w on w.id=l.workspace_id
 join public.accounts a on a.id=w.account_id where l.id=p_location and l.active and a.auth_user_id=p_actor;
 if p_pattern is null or length(p_pattern)<>32 or p_start is null or p_end is null or p_start>p_end
   or p_stage not in ('Action in progress','Monitoring','Resolved','Reopened') or length(trim(p_note))>800 then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_location::text||p_pattern,0));
 select * into last_event from public.recurring_issue_events where location_id=p_location and pattern=p_pattern order by id desc limit 1;
 if coalesce(last_event.id,0)<>p_previous then return false; end if;
 if p_stage='Action in progress' and coalesce(last_event.stage,'Detected') not in ('Detected','Reopened') then return false; end if;
 if p_stage='Monitoring' and coalesce(last_event.stage,'Detected') not in ('Detected','Reopened','Action in progress','Monitoring') then return false; end if;
 if p_stage='Resolved' and (last_event.stage is distinct from 'Monitoring' or length(trim(p_note))<3
     or now()-last_event.at<interval '7 days') then return false; end if;
 if p_stage='Reopened' and last_event.stage is distinct from 'Resolved' then return false; end if;
 if p_stage in ('Reopened','Resolved') then
   cutoff:=last_event.at; p_start:=(cutoff at time zone z)::date; p_end:=(now() at time zone z)::date;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'at',o.at,'passage',o.passage) order by o.at,o.id),'[]'),
 min(o.title),min(o.category) into cohort,label,cat from public.recurring_observations(array[p_location],p_start,p_end) o
 where o.pattern=p_pattern and (cutoff is null or o.at>cutoff) and o.at<=now();
 select count(*),count(*) filter(where f.comment<>'' and f.analysis_status<>'ready') into n,pending from public.tap_feedback f
 where f.location_id=p_location and not f.is_test and f.source='nfc' and f.created_at<=now()
 and (cutoff is null or f.created_at>cutoff) and f.created_at>=p_start::timestamp at time zone z
 and f.created_at<(p_end+1)::timestamp at time zone z;
 if p_stage<>'Resolved' and jsonb_array_length(cohort)<2 then return false; end if;
 if p_stage='Resolved' and (n<20 or last_event.total<20 or pending>0 or
    jsonb_array_length(cohort)*last_event.total>=jsonb_array_length(last_event.evidence)*n) then return false; end if;
 if p_stage='Action in progress' then
   if p_plan is null then
     p_plan:=public.tap_create_issue(p_location,p_start,p_end,null,null,false,cat);
   end if;
   if not exists(select from public.issue_playbooks where id=p_plan and location_id=p_location and category_id=cat and archived_at is null and not is_test) then return false; end if;
 else p_plan:=last_event.plan_id; end if;
 insert into public.recurring_issue_events(location_id,pattern,title,category,stage,actor,plan_id,evidence,total,note,start_day,end_day)
 values(p_location,p_pattern,coalesce(label,last_event.title),coalesce(cat,last_event.category),p_stage,p_actor,p_plan,cohort,n,trim(p_note),p_start,p_end);
 return true;
end $$;
revoke all on function public.recurring_experience(text,text),public.recurring_observations(uuid[],date,date),
 public.recurring_issue_days(uuid[],date,date),public.record_recurring_transition(uuid,text,date,date,uuid,text,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.recurring_experience(text,text),public.recurring_observations(uuid[],date,date),
 public.recurring_issue_days(uuid[],date,date),public.record_recurring_transition(uuid,text,date,date,uuid,text,uuid,text,bigint) to service_role;
create or replace function public.feedback_inbox_page(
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
 ), pattern_visits as materialized (
   select o.id,count(*) over(partition by o.location_id) reports
   from public.recurring_observations(p_locations,p_start,p_end) o
   where starts_with(p_issue,'pattern/') and o.pattern=substr(p_issue,9)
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
   and (p_issue is null or (starts_with(p_issue,'pattern/') and f.id in (select id from pattern_visits where reports>=2)) or exists(select from jsonb_array_elements(f.themes) t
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

create function public.recurring_followup(p_location uuid,p_pattern text,p_event bigint)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('baseline',jsonb_array_length(e.evidence),'baselineTotal',e.total,
 'total',v.n,'pending',v.pending,'matches',o.n,'days',extract(day from now()-e.at)::int)
 from public.recurring_issue_events e join public.restaurants l on l.id=e.location_id
 cross join lateral (select count(*) n,count(*) filter(where comment<>'' and analysis_status<>'ready') pending
 from public.tap_feedback f where f.location_id=e.location_id and f.source='nfc' and not f.is_test and f.created_at>e.at and f.created_at<=now()) v
 cross join lateral (select count(*) n from public.recurring_observations(array[e.location_id],
 (e.at at time zone l.pilot_timezone)::date,(now() at time zone l.pilot_timezone)::date) o
 where o.pattern=e.pattern and o.at>e.at and o.at<=now()) o
 where e.location_id=p_location and e.pattern=p_pattern and e.id=p_event
$$;
create function public.recurring_saved_evidence(p_location uuid,p_pattern text,p_event bigint)
returns table(id uuid,at timestamptz,passage text) language sql stable set search_path='' as $$
 select r.id,r.at,r.passage from public.recurring_issue_events e
 cross join lateral jsonb_to_recordset(e.evidence) as r(id uuid,at timestamptz,passage text)
 where e.location_id=p_location and e.pattern=p_pattern and e.id=p_event
$$;
revoke all on function public.recurring_followup(uuid,text,bigint),public.recurring_saved_evidence(uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.recurring_followup(uuid,text,bigint),public.recurring_saved_evidence(uuid,text,bigint) to service_role;
notify pgrst,'reload schema';
commit;
