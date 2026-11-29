begin;

create table public.tap_placements (
 id uuid primary key default gen_random_uuid(),
 location_id uuid not null references public.restaurants(id) on delete cascade,
 name text not null check (name=btrim(name) and length(name) between 1 and 100),
 unique(location_id,id)
);
create unique index tap_placement_name on public.tap_placements(location_id, lower(name));

alter table public.tap_placards
 add column device_name text check (length(btrim(device_name)) between 1 and 100),
 add column product_type text check (product_type in ('Dot','Tap')),
 add column placement_id uuid,
 add foreign key(location_id,placement_id) references public.tap_placements(location_id,id);
alter table public.tap_encounters add column placement_id uuid references public.tap_placements(id);
alter table public.tap_feedback add column placement_id uuid,
 add foreign key(location_id,placement_id) references public.tap_placements(location_id,id);

-- A legacy label describes the current spot only. Existing open forms and responses
-- have no reliable assignment timestamp and keep their unknown historical placement.
insert into public.tap_placements(location_id,name)
 select location_id,min(btrim(placement)) from public.tap_placards
 where revoked_at is null and btrim(placement)<>'' group by location_id,lower(btrim(placement));
update public.tap_placards p set placement_id=s.id from public.tap_placements s
 where p.revoked_at is null and p.location_id=s.location_id and lower(btrim(p.placement))=lower(s.name);

create table public.tap_deployments (
 id bigint generated always as identity primary key,
 placard_id uuid not null references public.tap_placards(id) on delete cascade,
 placement_id uuid references public.tap_placements(id),
 started_at timestamptz not null,
 ended_at timestamptz
);
create unique index tap_one_current_deployment on public.tap_deployments(placard_id) where ended_at is null;
create index tap_deployment_history on public.tap_deployments(placard_id,started_at);
insert into public.tap_deployments(placard_id,placement_id,started_at)
 select id,placement_id,now() from public.tap_placards where revoked_at is null;
create function public.tap_track_deployment() returns trigger language plpgsql set search_path='' as $$
declare boundary timestamptz := clock_timestamp();
begin
 if tg_op='UPDATE' then
  if old.placement_id is not distinct from new.placement_id and old.revoked_at is not distinct from new.revoked_at then return new; end if;
  update public.tap_deployments set ended_at=boundary where placard_id=new.id and ended_at is null;
 end if;
 if new.revoked_at is null then
  insert into public.tap_deployments(placard_id,placement_id,started_at) values(new.id,new.placement_id,boundary);
 end if;
 return new;
end $$;
create trigger tap_deployment_change after insert or update of placement_id,revoked_at on public.tap_placards
 for each row execute function public.tap_track_deployment();

create function public.tap_assign_device(p_location uuid,p_unit uuid,p_name text,p_product text,p_spot text,p_zone text)
returns uuid language plpgsql set search_path='' as $$
declare spot uuid; unit uuid;
begin
 if not exists(select 1 from public.restaurants where id=p_location and active) then raise exception 'Location unavailable'; end if;
 if p_unit is not null then
  perform 1 from public.tap_placards where id=p_unit and location_id=p_location and revoked_at is null for update;
  if not found then raise exception 'Device unavailable'; end if;
 elsif nullif(btrim(p_name),'') is null or p_product is null or p_product not in ('Dot','Tap') then
  raise exception 'Choose a product and name the unit';
 end if;
 insert into public.tap_placements(location_id,name) values(p_location,btrim(p_spot))
 on conflict(location_id,lower(name)) do update set name=tap_placements.name returning id into spot;
 if p_unit is null then
  update public.restaurants set pilot_timezone=p_zone where id=p_location;
  insert into public.tap_placards(location_id,device_name,product_type,placement_id,placement)
  values(p_location,btrim(p_name),p_product,spot,btrim(p_spot)) returning id into unit;
 else
  update public.tap_placards set placement_id=spot,placement=btrim(p_spot) where id=p_unit and location_id=p_location;
  unit:=p_unit;
 end if;
 return unit;
end $$;

create or replace function public.tap_open(p_placard uuid,p_test boolean)
returns table(encounter uuid,business text) language plpgsql set search_path='' as $$
declare ticket uuid; spot uuid;
begin
 select p.placement_id into spot from public.tap_placards p join public.restaurants l on l.id=p.location_id
 where p.id=p_placard and p.revoked_at is null and l.active for share of p,l;
 if not found then return; end if;
 insert into public.tap_encounters(placard_id,is_test,placement_id) values(p_placard,p_test,spot) returning id into ticket;
 return query select ticket,public.tap_label(p_placard);
end $$;

create or replace function public.tap_submit(p_placard uuid,p_encounter uuid,p_rating int,p_comment text) returns text
language plpgsql set search_path='' as $$
declare loc uuid; e public.tap_encounters;
begin
 select l.id into loc from public.tap_placards p join public.restaurants l on l.id=p.location_id
 where p.id=p_placard and p.revoked_at is null and l.active for share of p,l;
 if not found then return 'closed'; end if;
 select * into e from public.tap_encounters where id=p_encounter and placard_id=p_placard for update;
 if not found then return 'expired'; end if;
 if e.consumed then return 'received'; end if;
 if e.expires_at<=clock_timestamp() then return 'expired'; end if;
 if p_rating is null or p_rating not between 1 and 5 or p_comment is null or length(p_comment)>2000 then return 'invalid'; end if;
 insert into public.tap_feedback(id,location_id,placard_id,placement_id,rating,comment,is_test,analysis_status)
 values(e.id,loc,p_placard,e.placement_id,p_rating,trim(p_comment),e.is_test,case when trim(p_comment)='' then 'ready' else 'pending' end);
 update public.tap_encounters set consumed=true where id=e.id;
 return 'received';
end $$;

create or replace function public.tap_visits(p_location uuid,p_start date,p_end date,p_source uuid,p_rating int,p_test boolean)
returns table(id uuid,rating smallint,comment text,placement text,created_at timestamptz,urgent boolean,themes jsonb,analysis_status text,sentiment text,placard_id uuid)
language sql stable set search_path='' as $$
 select f.id,f.rating,f.comment,s.name,f.created_at,f.urgent,f.themes,f.analysis_status,f.sentiment,f.placard_id
 from public.restaurants l join public.tap_feedback f on f.location_id=l.id
 left join public.tap_placements s on s.id=f.placement_id
 where l.id=p_location and l.active and f.is_test=p_test
 and (p_start is null or f.created_at >= p_start::timestamp at time zone l.pilot_timezone)
 and (p_end is null or f.created_at < (p_end+1)::timestamp at time zone l.pilot_timezone)
 and (p_source is null or p_source=f.placard_id) and (p_rating is null or p_rating=f.rating)
$$;

create index tap_live_placement_period on public.tap_feedback(location_id,created_at) include(placard_id,placement_id) where not is_test;
create function public.tap_placement_report(p_location uuid,p_start date,p_end date)
returns jsonb language sql stable set search_path='' as $$
 with bounds as (
  select id,coalesce(p_start::timestamp at time zone pilot_timezone,'-infinity') lo,
   coalesce((p_end+1)::timestamp at time zone pilot_timezone,'infinity') hi
  from public.restaurants where id=p_location and active
 ), contributions as (
  select f.placard_id,f.placement_id,count(*) n,false deployed
  from bounds b join public.tap_feedback f on f.location_id=b.id
  where not f.is_test and f.created_at>=b.lo and f.created_at<b.hi group by 1,2
  union all
  select p.id,d.placement_id,0,true from bounds b join public.tap_placards p on p.location_id=b.id
  join public.tap_deployments d on d.placard_id=p.id
  where d.started_at<b.hi and (d.ended_at is null or d.ended_at>b.lo)
 ), grouped as (
  select s.id spot,s.name placement,case when p.device_name is not null then p.id end device,
   p.device_name name,p.product_type product,sum(c.n)::bigint n,bool_or(c.deployed) deployed
  from contributions c join public.tap_placards p on p.id=c.placard_id
  left join public.tap_placements s on s.id=c.placement_id group by 1,2,3,4,5
 )
 select coalesce(jsonb_agg(to_jsonb(g)),'[]'::jsonb) from grouped g
$$;

alter table public.tap_placements enable row level security;
alter table public.tap_deployments enable row level security;
revoke all on public.tap_placements,public.tap_deployments from public,anon,authenticated;
grant all on public.tap_placements,public.tap_deployments to service_role;
grant usage,select on sequence public.tap_deployments_id_seq to service_role;
revoke all on function public.tap_assign_device(uuid,uuid,text,text,text,text),public.tap_placement_report(uuid,date,date),public.tap_track_deployment() from public,anon,authenticated;
grant execute on function public.tap_assign_device(uuid,uuid,text,text,text,text),public.tap_placement_report(uuid,date,date),public.tap_track_deployment() to service_role;
notify pgrst,'reload schema';
commit;
