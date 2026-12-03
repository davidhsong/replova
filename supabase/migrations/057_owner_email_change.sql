begin;
set local lock_timeout = '5s';

create table public.owner_email_change_requests (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  new_email text not null,
  expires_at timestamptz not null default (now() + interval '1 hour')
);
alter table public.owner_email_change_requests enable row level security;
revoke all on public.owner_email_change_requests from public, anon, authenticated;
grant select, insert, update, delete on public.owner_email_change_requests to service_role;

create function public.prepare_owner_email_change(p_user uuid, p_email text)
returns boolean language plpgsql
set search_path = pg_catalog, pg_temp as $$
begin
  insert into public.owner_email_change_requests as request(auth_user_id, new_email)
    values(p_user, p_email)
    on conflict(auth_user_id) do update
      set new_email = excluded.new_email, expires_at = excluded.expires_at
      where request.expires_at <= now() + interval '59 minutes';
  return found;
end;
$$;
revoke all on function public.prepare_owner_email_change(uuid,text) from public, anon, authenticated;
grant execute on function public.prepare_owner_email_change(uuid,text) to service_role;

-- GoTrue changes auth.users.email only after its confirmation flow. Update
-- legacy ownership aliases in that same transaction, keeping all IDs stable.
create function replova_private.sync_confirmed_owner_email()
returns trigger language plpgsql security definer
set search_path = pg_catalog, pg_temp as $$
declare
  owner_account uuid;
  recorded_email text;
  prior_email text := lower(btrim(old.email));
  confirmed_email text := lower(btrim(new.email));
begin
  select id, lower(btrim(owner_email)) into owner_account, recorded_email
    from public.accounts where auth_user_id = new.id for update;
  if not found then return new; end if;

  if confirmed_email is null or confirmed_email = '' or new.email_confirmed_at is null then
    raise exception 'owner_email_must_be_verified';
  end if;
  if confirmed_email = prior_email then return new; end if;
  if recorded_email is distinct from prior_email then
    raise exception 'owner_email_does_not_match';
  end if;
  if old.email_change_confirm_status is distinct from 1 then
    raise exception 'owner_email_requires_both_confirmations';
  end if;
  delete from public.owner_email_change_requests
    where auth_user_id = new.id and new_email = confirmed_email and expires_at > now();
  if not found then raise exception 'owner_email_change_not_authorized'; end if;
  if exists (select 1 from public.restaurants where lower(btrim(owner_email)) = confirmed_email) then
    raise exception 'owner_email_already_associated';
  end if;

  update public.accounts set owner_email = confirmed_email where id = owner_account;
  update public.restaurants l set owner_email = confirmed_email
    where lower(btrim(l.owner_email)) = prior_email and (
      l.workspace_id is null or exists (
        select 1 from public.business_workspaces w
        where w.id = l.workspace_id and w.account_id = owner_account
      )
    );
  return new;
end;
$$;
revoke all on function replova_private.sync_confirmed_owner_email() from public, anon, authenticated, service_role;
create trigger replova_sync_confirmed_owner_email
after update of email on auth.users for each row
when (old.email is distinct from new.email)
execute function replova_private.sync_confirmed_owner_email();

-- Old access tokens can still contain the prior address after a change.
-- Resolve legacy email comparisons against the live Auth identity instead.
create or replace function replova_private.owns_restaurant(rid uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, pg_temp as $$
  select exists (
    select 1 from public.restaurants r
    join auth.users u on u.id = auth.uid() and u.email = r.owner_email
    where r.id = rid
  );
$$;

create or replace function replova_private.current_user_owns_replova_account(p_account_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, pg_temp as $$
  select exists (
    select 1 from public.accounts a where a.id = p_account_id and (
      a.auth_user_id = auth.uid() or (a.auth_user_id is null and exists (
        select 1 from auth.users u where u.id = auth.uid()
          and lower(btrim(u.email)) = lower(btrim(a.owner_email))
      ))
    )
  );
$$;

notify pgrst, 'reload schema';
commit;
