begin;

-- Existing reservations still occupy their original slots. New bookings keep
-- the same unique slot index and attach a provider event and operation history.
create table public.demo_managed_bookings (
  id uuid primary key,
  name text not null,
  email text not null,
  company text not null,
  starts_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled')),
  revision integer not null default 0 check (revision >= 0),
  action text check (action in ('create', 'reschedule', 'cancel')),
  target_start timestamptz,
  hold_id uuid,
  last_action text,
  last_target timestamptz,
  notice text not null default 'pending' check (notice in ('pending', 'sending', 'accepted', 'failed', 'unconfirmed')),
  lease_id uuid,
  lease_until timestamptz
);
alter table public.demo_managed_bookings enable row level security;
revoke all on public.demo_managed_bookings from public, anon, authenticated;
grant select, update on public.demo_managed_bookings to service_role;

create function public.demo_create_booking(p_id uuid, p_start timestamptz, p_name text, p_email text, p_company text)
returns text language plpgsql security definer set search_path = ''
as $$
declare booking public.demo_managed_bookings%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text, 0));
  select * into booking from public.demo_managed_bookings where id = p_id;
  if found then
    if booking.email <> p_email or booking.name <> p_name or booking.company <> p_company
      or (booking.revision = 0 and booking.starts_at <> p_start)
      or (booking.revision = 1 and booking.last_target is distinct from p_start)
      or booking.revision > 1 then return 'conflict'; end if;
    return case when booking.revision = 0 then 'ready' else 'existing' end;
  end if;
  if p_start <= now() then return 'conflict'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('replova_demo_slot', 0));
  if exists (select 1 from public.demo_reservations where starts_at < p_start + interval '45 minutes'
    and starts_at > p_start - interval '45 minutes') then return 'conflict'; end if;
  insert into public.demo_reservations(starts_at, request_id) values (p_start, p_id) on conflict do nothing;
  if not found then return 'conflict'; end if;
  insert into public.demo_managed_bookings(id, name, email, company, starts_at, action, target_start)
    values (p_id, p_name, p_email, p_company, p_start, 'create', p_start);
  return 'ready';
end;
$$;

create function public.demo_begin_change(p_id uuid, p_revision integer, p_action text, p_start timestamptz)
returns text language plpgsql security definer set search_path = ''
as $$
declare booking public.demo_managed_bookings%rowtype;
declare hold uuid := pg_catalog.gen_random_uuid();
begin
  select * into booking from public.demo_managed_bookings where id = p_id for update;
  if not found then return 'missing'; end if;
  if p_action not in ('reschedule', 'cancel') then return 'conflict'; end if;
  if booking.revision = p_revision + 1 and booking.last_action = p_action
    and booking.last_target is not distinct from p_start then return 'existing'; end if;
  if booking.status <> 'confirmed' or booking.starts_at <= now() or booking.revision <> p_revision then return 'conflict'; end if;
  if booking.action is not null then
    if booking.action = p_action and booking.target_start is not distinct from p_start then return 'ready'; end if;
    return 'busy';
  end if;
  if booking.notice in ('pending', 'sending') then return 'busy'; end if;
  if p_action = 'reschedule' then
    if p_start is null or p_start <= now() or p_start = booking.starts_at then return 'conflict'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('replova_demo_slot', 0));
    if exists (select 1 from public.demo_reservations where starts_at < p_start + interval '45 minutes'
      and starts_at > p_start - interval '45 minutes' and request_id <> p_id) then return 'conflict'; end if;
    insert into public.demo_reservations(starts_at, request_id) values (p_start, hold) on conflict do nothing;
    if not found then return 'conflict'; end if;
  end if;
  update public.demo_managed_bookings set action = p_action, target_start = p_start,
    hold_id = case when p_action = 'reschedule' then hold else null end,
    lease_id = null, lease_until = null where id = p_id;
  return 'ready';
end;
$$;

create function public.demo_claim_booking(p_id uuid, p_lease uuid, p_revision integer)
returns setof public.demo_managed_bookings
language sql security definer set search_path = ''
as $$
  update public.demo_managed_bookings set lease_id = p_lease, lease_until = now() + interval '2 minutes'
    where id = p_id and revision = p_revision
      and (action is not null or notice in ('pending', 'failed', 'sending'))
      and (lease_until is null or lease_until < now())
    returning *;
$$;

create function public.demo_finish_calendar(p_id uuid, p_lease uuid, p_slot_taken boolean)
returns text language plpgsql security definer set search_path = ''
as $$
declare booking public.demo_managed_bookings%rowtype;
begin
  select * into booking from public.demo_managed_bookings
    where id = p_id and lease_id = p_lease and action is not null for update;
  if not found then return 'busy'; end if;
  if p_slot_taken then
    if booking.action = 'create' then
      delete from public.demo_managed_bookings where id = p_id;
      delete from public.demo_reservations where request_id = p_id;
    else
      delete from public.demo_reservations where request_id = booking.hold_id;
      update public.demo_managed_bookings set action = null, target_start = null, hold_id = null,
        lease_id = null, lease_until = null where id = p_id;
    end if;
    return 'conflict';
  end if;
  if booking.action in ('reschedule', 'cancel') then
    delete from public.demo_reservations where request_id = p_id;
    if booking.action = 'reschedule' then
      update public.demo_reservations set request_id = p_id where request_id = booking.hold_id;
      if not found then raise exception 'demo_slot_hold_missing'; end if;
    end if;
  end if;
  update public.demo_managed_bookings set starts_at = coalesce(booking.target_start, booking.starts_at),
    status = case when booking.action = 'cancel' then 'cancelled' else 'confirmed' end,
    revision = booking.revision + 1, last_action = booking.action, last_target = booking.target_start,
    action = null, target_start = null, hold_id = null, notice = 'pending'
    where id = p_id;
  return 'ready';
end;
$$;

revoke all on function public.demo_create_booking(uuid, timestamptz, text, text, text),
  public.demo_begin_change(uuid, integer, text, timestamptz), public.demo_claim_booking(uuid, uuid, integer),
  public.demo_finish_calendar(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.demo_create_booking(uuid, timestamptz, text, text, text),
  public.demo_begin_change(uuid, integer, text, timestamptz), public.demo_claim_booking(uuid, uuid, integer),
  public.demo_finish_calendar(uuid, uuid, boolean) to service_role;

notify pgrst, 'reload schema';
commit;
