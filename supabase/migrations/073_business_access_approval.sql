begin;

create table public.business_access_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null,
  business_name text not null check (length(business_name) between 2 and 200),
  business_url text not null check (business_url ~ '^https?://' and length(business_url) <= 500),
  connection text not null check (length(connection) between 10 and 1000),
  state text not null default 'pending' check (state in ('pending', 'declined', 'approved', 'active')),
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  reviewer_id uuid references auth.users(id) on delete set null,
  decision_note text check (length(decision_note) <= 1000),
  invite_hash text unique,
  invite_expires_at timestamptz,
  invite_sent_at timestamptz,
  activated_at timestamptz,
  workspace_id uuid references public.business_workspaces(id) on delete set null
);
alter table public.business_access_applications enable row level security;
revoke all on public.business_access_applications from public, anon, authenticated;
grant select, insert, update on public.business_access_applications to service_role;

-- Preserve existing accounts, including legacy email-only accounts. Creation
-- is restricted to the activation transaction below.
alter function public.provision_replova_account_workspace(uuid, text, text, text)
  rename to provision_replova_account_workspace_internal;
revoke all on function public.provision_replova_account_workspace_internal(uuid, text, text, text)
  from public, anon, authenticated, service_role;

create function public.provision_replova_account_workspace(
  p_auth_user_id uuid,
  p_verified_email text,
  p_workspace_name text,
  p_plan text default 'growth'
)
returns table(account_id uuid, workspace_id uuid, account_created boolean, workspace_created boolean)
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('replova_account_onboarding:' || lower(btrim(p_verified_email)), 0)
  );
  perform 1 from public.accounts a
    where a.auth_user_id = p_auth_user_id
       or (a.auth_user_id is null and lower(btrim(a.owner_email)) = lower(btrim(p_verified_email)))
  for update;
  if not found then return; end if;
  return query select p.account_id, p.workspace_id, p.account_created, p.workspace_created
    from public.provision_replova_account_workspace_internal(p_auth_user_id, p_verified_email, p_workspace_name, p_plan) p;
end;
$$;

create function public.activate_business_access(p_user uuid, p_invite_hash text, p_plan text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  application public.business_access_applications%rowtype;
  activation record;
begin
  select * into application from public.business_access_applications a
    where a.applicant_id = p_user and a.invite_hash = p_invite_hash for update;
  if not found or not exists (
    select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null
      and lower(btrim(u.email)) = application.email
  ) then return null; end if;
  if application.state = 'active' then return application.workspace_id; end if;
  if application.state <> 'approved' or application.invite_expires_at is null
    or application.invite_expires_at <= now() then return null; end if;

  select * into strict activation from public.provision_replova_account_workspace_internal(
    p_user, application.email, application.business_name, p_plan
  );
  update public.business_access_applications set state = 'active', activated_at = now(),
    workspace_id = activation.workspace_id where id = application.id;
  return activation.workspace_id;
end;
$$;

revoke all on function public.provision_replova_account_workspace(uuid, text, text, text),
  public.activate_business_access(uuid, text, text) from public, anon, authenticated;
grant execute on function public.provision_replova_account_workspace(uuid, text, text, text),
  public.activate_business_access(uuid, text, text) to service_role;

-- Some compatibility policies check the email on a legacy location directly.
-- Apply the authorization prerequisite in Postgres as well as in the app.
create function replova_private.has_approved_business_account()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u join public.accounts a on
      a.auth_user_id = u.id or (a.auth_user_id is null and lower(btrim(a.owner_email)) = lower(btrim(u.email))
        and (select count(*) from auth.users candidate where lower(btrim(candidate.email)) = lower(btrim(u.email))) = 1)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;
revoke all on function replova_private.has_approved_business_account() from public, anon;
grant execute on function replova_private.has_approved_business_account() to authenticated;

do $$
declare relation text;
begin
  foreach relation in array array[
    'restaurants', 'reviews', 'restaurant_settings', 'competitors', 'competitor_snapshots',
    'reputation_scores', 'reply_queue', 'review_requests', 'digest_deliveries',
    'youtube_connections', 'youtube_comment_queue', 'youtube_automation_settings',
    'youtube_automation_logs', 'youtube_auto_publish_daily_usage'
  ] loop
    execute format('create policy approved_business_account on public.%I as restrictive for all to authenticated
      using ((select replova_private.has_approved_business_account()))
      with check ((select replova_private.has_approved_business_account()))', relation);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
commit;
