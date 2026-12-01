begin;
set local lock_timeout = '5s';

create schema replova_private;
revoke all on schema replova_private from public, anon, authenticated;
grant usage on schema replova_private to authenticated, service_role;

-- Existing policy dependencies follow the functions into their new schema.
alter function public.owns_restaurant(uuid) set schema replova_private;
alter function public.owns_youtube_connection(uuid) set schema replova_private;
alter function public.current_user_owns_replova_account(uuid) set schema replova_private;
alter function public.current_user_owns_replova_workspace(uuid) set schema replova_private;

create or replace function replova_private.current_user_owns_replova_workspace(p_workspace_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1 from public.business_workspaces as workspace
    where workspace.id = p_workspace_id
      and replova_private.current_user_owns_replova_account(workspace.account_id)
  );
$$;

revoke all on all functions in schema replova_private from public, anon;

-- These legacy tables are written by verified server handlers and jobs.
-- Keep the existing authenticated read policies and service-role access.
revoke all on table
  public.career_admins, public.career_applications, public.competitor_snapshots,
  public.competitors, public.digest_deliveries, public.reply_queue,
  public.reputation_scores, public.restaurant_settings, public.restaurants,
  public.review_requests, public.reviews, public.waitlist,
  public.youtube_auto_publish_daily_usage, public.youtube_automation_logs,
  public.youtube_automation_settings, public.youtube_comment_queue, public.youtube_connections
from public, anon;
revoke insert, update, delete, truncate, references, trigger on table
  public.career_admins, public.career_applications, public.competitor_snapshots,
  public.competitors, public.digest_deliveries, public.reply_queue,
  public.reputation_scores, public.restaurant_settings, public.restaurants,
  public.review_requests, public.reviews, public.waitlist,
  public.youtube_auto_publish_daily_usage, public.youtube_automation_logs,
  public.youtube_automation_settings, public.youtube_comment_queue, public.youtube_connections
from authenticated;

-- Some hosted Supabase projects install an event-trigger helper here.
-- The event trigger continues to run, while Data API roles lose execution.
do $$
begin
  if pg_catalog.to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
notify pgrst, 'reload schema';
commit;
