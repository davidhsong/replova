begin;

-- Private demo planning data. The actual feedback's device and source stay unchanged.
create table public.feedback_device_estimates (
  feedback_id uuid primary key references public.tap_feedback(id) on delete cascade,
  device_id uuid not null references public.tap_placards(id) on delete cascade,
  basis text not null check (basis in ('ordering', 'seating', 'mixed', 'traffic_assumption'))
);
create index feedback_device_estimates_device on public.feedback_device_estimates(device_id);
alter table public.feedback_device_estimates enable row level security;
revoke all on public.feedback_device_estimates from public, anon, authenticated;
grant select, insert, update, delete on public.feedback_device_estimates to service_role;

create function public.dashboard_device_estimates(p_locations uuid[])
returns table (
  feedback_id uuid, location_id uuid, device_id uuid, device_name text,
  review_date date, rating smallint, basis text
)
language sql stable set search_path = pg_catalog, pg_temp as $$
  select f.id, f.location_id, d.id, d.device_name, f.original_review_date, f.rating, e.basis
  from public.feedback_device_estimates e
  join public.tap_feedback f on f.id = e.feedback_id and f.source = 'yelp'
  join public.tap_placards d on d.id = e.device_id and d.location_id = f.location_id and d.revoked_at is null
  where f.location_id = any(p_locations)
  order by d.device_name, f.original_review_date desc, f.id;
$$;
revoke all on function public.dashboard_device_estimates(uuid[]) from public, anon, authenticated;
grant execute on function public.dashboard_device_estimates(uuid[]) to service_role;

notify pgrst, 'reload schema';
commit;
