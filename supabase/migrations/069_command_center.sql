begin;

-- Return bounded drill-downs and full event counts under the same owner and local-day boundaries.
create function public.command_center_operations(p_workspace uuid, p_actor uuid, p_location uuid, p_start date, p_end date)
returns jsonb language sql stable set search_path='' as $$
with owner as (
  select a.owner_email, a.plan from public.accounts a join public.business_workspaces w on w.account_id=a.id
  where w.id=p_workspace and w.status='active' and a.auth_user_id=p_actor
), sites as materialized (
  select l.id, l.pilot_timezone zone, p_start::timestamp at time zone l.pilot_timezone since,
    (p_end+1)::timestamp at time zone l.pilot_timezone until
  from public.restaurants l join owner on owner.owner_email=l.owner_email
  where l.workspace_id=p_workspace and l.active and (p_location is null or l.id=p_location)
), action_events as materialized (
  select e.action_id id,e.revision,e.operation,e.stage,e.proposal,e.at,a.location_id site,
    (s.since is null or e.at>=s.since) in_period,
    least(p_end,(now() at time zone s.zone)::date) as_of, a.origin->>'kind' origin
  from sites s join public.corrective_actions a on a.location_id=s.id
  join public.corrective_action_events e on e.action_id=a.id and e.at<s.until
), latest_actions as (
  select distinct on(id) * from action_events order by id,revision desc
), queue as (
  select id,site,revision,proposal->>'title' title,at,
    case when stage='Blocked' then 'Blocked action' when stage='Awaiting approval' then 'Awaiting approval'
      else 'Overdue task' end label
  from latest_actions where stage in ('Blocked','Awaiting approval') or
    (stage='In progress' and proposal->>'method' in ('Human task','Create internal task') and nullif(proposal->>'due','')::date<as_of)
), observations as (
  select location_id site,pattern,min(title) title,count(*) reports
  from public.recurring_observations(array(select id from sites),p_start,p_end)
  group by location_id,pattern having count(*)>=2
), patterns as (
  select o.*,coalesce(e.stage,'Detected') stage from observations o
  left join lateral (select e.stage from public.recurring_issue_events e join sites s on s.id=e.location_id
    where e.location_id=o.site and e.pattern=o.pattern and e.at<s.until order by e.at desc,e.id desc limit 1) e on true
), activity as (
  select 'action' kind,e.id,e.site,e.revision,e.at,e.proposal->>'title' title,
    case when e.operation='create' and e.origin in ('Investigation','Conversation') then 'Assistant proposals'
      when e.operation='submit' then 'Approval requests'
      when e.stage='Blocked' then 'Blocked actions'
      when e.operation='complete' then 'Actions completed' end label
  from action_events e where e.in_period
  union all
  select 'workflow',b.id,b.location_id,e.revision,e.created_at,b.theme,
    case when e.detail->>'status'='Provider result recorded' and e.detail ? 'receipt' then 'Provider steps executed'
      when e.detail->>'action'='verify' and e.detail->>'status'='Owner verified the fix' then 'Workflows verified'
      when e.detail->>'status' like any(array['Provider work stopped%','Provider outcome unresolved%','Provider confirmed no external action%','Provider integration needs%','Provider read failed%','Provider research is missing%','Written quote missing%','Configure the provider gateway%','Enable the verified provider%']) then 'Provider exceptions' end
  from sites s join public.issue_playbooks b on b.location_id=s.id and not b.is_test and b.archived_at is null
  join public.issue_activity e on e.run_id=b.id and e.created_at<s.until and (s.since is null or e.created_at>=s.since)
  union all
  select 'investigation',t.id,c.location_id,null,t.updated_at,c.title,
    case when t.status='complete' then 'Investigations completed' else 'Investigations failed' end
  from public.assistant_conversations c join public.assistant_turns t on t.conversation_id=c.id
  left join sites s on s.id=c.location_id
  where c.workspace_id=p_workspace and c.user_id=p_actor and not c.archived and (select plan from owner) in ('agency','growth')
    and cardinality(c.location_ids)>0 and c.location_ids<@array(select id from sites)
    and t.status in ('complete','failed') and (p_start is null or t.updated_at>=p_start::timestamp at time zone coalesce(s.zone,'UTC'))
    and t.updated_at<(p_end+1)::timestamp at time zone coalesce(s.zone,'UTC')
), activity_groups as (
  select distinct on(label) *,count(*) over(partition by label) n from activity where label is not null
  order by label,at desc,id,revision desc
), impacts as (
  select e.id,e.site,e.revision,e.at,e.proposal->>'title' title,a.baseline,a.outcome
  from action_events e join public.corrective_actions a on a.id=e.id
  where e.in_period and e.operation='review outcome' and a.outcome is not null
  order by e.at desc,e.id limit 3
)
select jsonb_build_object(
  'queueCount',(select count(*) from queue),'approvals',(select count(*) from queue where label='Awaiting approval'),
  'queue',coalesce((select jsonb_agg(q) from (select * from queue order by (label='Blocked action') desc,at,id limit 4) q),'[]'),
  'patterns',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('hasGuidance',
    case when p_end >= (now() at time zone s.zone)::date then exists(select from public.operating_knowledge_current k
      where k.workspace_id=p_workspace and (k.location_id is null or k.location_id=p.site) and k.status='Approved'
        and k.effective<=(now() at time zone s.zone)::date and (k.expires is null or k.expires>=(now() at time zone s.zone)::date)) end)
    order by (p.stage='Resolved'),p.reports desc,p.title,p.site)
    from (select * from patterns order by (stage='Resolved'),reports desc,title,site limit 4) p join sites s on s.id=p.site),'[]'),
  'activity',coalesce((select jsonb_agg(g order by at desc,label) from activity_groups g),'[]'),
  'impacts',coalesce((select jsonb_agg(i order by at desc,id) from impacts i),'[]'))
$$;
revoke all on function public.command_center_operations(uuid,uuid,uuid,date,date) from public,anon,authenticated;
grant execute on function public.command_center_operations(uuid,uuid,uuid,date,date) to service_role;
notify pgrst, 'reload schema';
commit;
