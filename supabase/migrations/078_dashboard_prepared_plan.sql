begin;

alter table public.dashboard_cases add column prepared_plan jsonb
  check (prepared_plan is null or (jsonb_typeof(prepared_plan)='object' and prepared_plan->>'kind' in ('task','monitor','slack')));

-- The generated plan uses the same versioned transition as a manually written plan.
-- Source locks and the plan write commit together. This function cannot approve or send.
create function public.dashboard_save_prepared_plan(w uuid, actor uuid, site uuid, issue uuid,
  revision int, draft text, timing text, plan jsonb, refs jsonb)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare saved uuid;
begin
  if not context_owner(w,actor) then return null; end if;
  saved:=dashboard_case_action(w,actor,site,issue,'plan',revision,draft,timing);
  if saved is null then return null; end if;
  perform context_lock_refs(w,refs);
  update dashboard_cases set prepared_plan=plan,context_dependencies=refs where id=saved;
  return saved;
end $$;

create function public.dashboard_prepared_plan_guard() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare destination uuid;
begin
  if new.stage='plan' and new.version<>old.version then
    -- Legacy edit paths replace the prepared draft. The prepared-plan RPC sets new metadata after the transition.
    new.prepared_plan:=null;
  elsif new.stage='sent' and old.stage='plan' and old.prepared_plan is not null then
    select grant_version into destination from dashboard_deliveries where issue_id=new.id;
    if (old.prepared_plan->>'kind'='slack' and destination is distinct from (old.prepared_plan->>'grant')::uuid)
       or (old.prepared_plan->>'kind'<>'slack' and destination is not null) then
      raise exception 'Prepared destination changed';
    end if;
    update dashboard_internal_tasks set instruction=case when destination is not null
      then 'After Slack delivery to '||(old.prepared_plan->>'channel')||': '||(old.prepared_plan->>'followUp')
      else old.instruction||E'\n\nCompletion check: '||(old.prepared_plan->>'followUp') end
      where issue_id=new.id;
  end if;
  return new;
end $$;
create trigger dashboard_prepared_plan_guard before update on public.dashboard_cases
for each row execute function public.dashboard_prepared_plan_guard();

-- Keep the exact approved message separate from the owner?s workspace follow-up task.
create or replace function public.context_slack_claim(w uuid, actor uuid, site uuid, issue uuid)
returns table(token text,channel text,instruction text)
language plpgsql set search_path=public,pg_temp as $$
declare run dashboard_deliveries; selected dashboard_slack_sources; refs jsonb; approved_message text;
begin
  if not context_owner(w,actor) then return; end if;
  select c.context_dependencies,case when c.prepared_plan->>'kind'='slack' then c.instruction end
    into refs,approved_message from dashboard_cases c join restaurants l on l.id=c.location_id
    where c.id=issue and c.location_id=site and c.stage='sent' and l.workspace_id=w and l.active for share of c,l;
  if not found then return; end if;
  if not exists(select from dashboard_internal_tasks t where t.issue_id=issue and t.owner_id=actor) then return; end if;
  select * into run from dashboard_deliveries where issue_id=issue and status in ('ready','failed') for update;
  if not found then return; end if;
  select * into selected from dashboard_slack_sources where workspace_id=w and location_id=site
    and version=run.grant_version and channel_id=run.destination and not sync_error for share;
  if not found then return; end if;
  perform context_lock_refs(w,refs);
  update dashboard_deliveries set status='sending',attempted_at=clock_timestamp() where issue_id=issue;
  return query select selected.token,selected.channel_id,coalesce(approved_message,t.instruction) from dashboard_internal_tasks t
    where t.issue_id=issue and t.owner_id=actor;
end $$;

revoke all on function public.dashboard_save_prepared_plan(uuid,uuid,uuid,uuid,int,text,text,jsonb,jsonb),
  public.dashboard_prepared_plan_guard() from public,anon,authenticated;
grant execute on function public.dashboard_save_prepared_plan(uuid,uuid,uuid,uuid,int,text,text,jsonb,jsonb) to service_role;

commit;
