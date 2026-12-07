begin;

-- Keep public signup open while preserving any business review already started.
create or replace function public.provision_replova_account_workspace(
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
  if exists (
    select 1 from public.business_access_applications b
    where b.applicant_id = p_auth_user_id and b.state <> 'active'
  ) and not exists (
    select 1 from public.accounts a
    where a.auth_user_id = p_auth_user_id
      or (a.auth_user_id is null and lower(btrim(a.owner_email)) = lower(btrim(p_verified_email)))
  ) then
    return;
  end if;
  return query select p.account_id, p.workspace_id, p.account_created, p.workspace_created
    from public.provision_replova_account_workspace_internal(p_auth_user_id, p_verified_email, p_workspace_name, p_plan) p;
end;
$$;

notify pgrst, 'reload schema';
commit;
