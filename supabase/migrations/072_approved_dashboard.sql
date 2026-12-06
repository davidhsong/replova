begin;

create table public.dashboard_preferences (
  workspace_id uuid not null references public.business_workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  setting text not null,
  value jsonb not null,
  primary key (workspace_id,user_id,setting)
);
create table public.dashboard_chat_messages (
  id uuid primary key,
  workspace_id uuid not null references public.business_workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  location_id uuid references public.restaurants on delete cascade,
  message jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.dashboard_chat_messages(workspace_id,user_id,created_at);
create table public.dashboard_connection_states (
  digest text primary key, user_id uuid not null references auth.users on delete cascade,
  workspace_id uuid not null references public.business_workspaces on delete cascade,
  location_id uuid not null references public.restaurants on delete cascade,
  expires_at timestamptz not null
);
create table public.dashboard_slack_sources (
  workspace_id uuid not null references public.business_workspaces on delete cascade,
  location_id uuid primary key references public.restaurants on delete cascade,
  channel_id text not null, channel_name text not null, team_name text not null,
  token text not null, version uuid not null default gen_random_uuid(),
  synced_at timestamptz, sync_error boolean not null default false,
  records jsonb not null default '[]'
);
alter table public.dashboard_connection_states enable row level security;
alter table public.dashboard_slack_sources enable row level security;
revoke all on public.dashboard_connection_states,public.dashboard_slack_sources from public,anon,authenticated;
grant all on public.dashboard_connection_states,public.dashboard_slack_sources to service_role;
create table public.dashboard_purchase_customers (
  account_id uuid primary key references public.accounts on delete cascade,
  customer_id text not null unique
);
alter table public.dashboard_purchase_customers enable row level security;
revoke all on public.dashboard_purchase_customers from public,anon,authenticated;
grant all on public.dashboard_purchase_customers to service_role;

create function public.dashboard_add_location(p_workspace uuid,p_user uuid,p_name text,p_zone text,p_limit int,p_active boolean)
returns uuid language plpgsql set search_path='' as $$
declare email text; loc uuid;
begin
  select a.owner_email into email from public.accounts a join public.business_workspaces w on w.account_id=a.id
  where w.id=p_workspace and w.status='active' and a.auth_user_id=p_user for update of a;
  if not found or length(btrim(p_name)) not between 2 and 60 or not exists(select 1 from pg_timezone_names where name=p_zone) then return null; end if;
  select id into loc from public.restaurants where workspace_id=p_workspace and owner_email=email and lower(name)=lower(btrim(p_name)) limit 1;
  if loc is not null then return loc; end if;
  if (select count(*) from public.restaurants where owner_email=email)>=p_limit then return null; end if;
  insert into public.restaurants(name,owner_email,workspace_id,active,pilot_timezone) values(btrim(p_name),email,p_workspace,p_active,p_zone) returning id into loc;
  insert into public.restaurant_settings(restaurant_id) values(loc) on conflict do nothing;
  return loc;
end $$;
revoke all on function public.dashboard_add_location(uuid,uuid,text,text,int,boolean) from public,anon,authenticated;
grant execute on function public.dashboard_add_location(uuid,uuid,text,text,int,boolean) to service_role;

create table public.dashboard_cancellations (
  subscription_id text primary key,
  account_id uuid not null references public.accounts on delete cascade,
  version text not null,
  terms jsonb not null,
  finished boolean not null default false,
  refund_id text
);
create unique index dashboard_pending_cancellation on public.dashboard_cancellations(account_id) where not finished;
alter table public.dashboard_cancellations enable row level security;
revoke all on public.dashboard_cancellations from public,anon,authenticated;
grant all on public.dashboard_cancellations to service_role;

create table public.dashboard_cases (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.restaurants on delete cascade,
  feedback_id uuid not null unique references public.tap_feedback on delete cascade,
  title text not null,
  instruction text not null default '',
  timing text not null default '',
  stage text not null default 'inspect' check(stage in ('inspect','plan','sent','ack','verified')),
  activity jsonb not null default '[]',
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.dashboard_internal_tasks (
  issue_id uuid primary key references public.dashboard_cases on delete cascade,
  instruction text not null,
  owner_id uuid not null references auth.users,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create table public.dashboard_deliveries (
  issue_id uuid primary key references public.dashboard_internal_tasks(issue_id) on delete cascade,
  destination text not null,
  grant_version uuid not null,
  status text not null default 'ready' check(status in ('ready','sending','uncertain','failed','confirmed')),
  provider_reference text
);
alter table public.dashboard_deliveries enable row level security;
revoke all on public.dashboard_deliveries from public,anon,authenticated;
grant all on public.dashboard_deliveries to service_role;

create function public.dashboard_case_action(p_workspace uuid,p_user uuid,p_location uuid,p_id uuid,
  p_action text,p_version integer,p_text text,p_timing text)
returns uuid language plpgsql set search_path='' as $$
declare
  item public.dashboard_cases;
  feedback public.tap_feedback;
  stamp timestamptz := clock_timestamp();
  kind text;
  label text;
begin
  perform 1 from public.business_workspaces w join public.accounts a on a.id=w.account_id
    join public.restaurants l on l.workspace_id=w.id where a.auth_user_id=p_user and w.id=p_workspace
    and w.status='active' and l.id=p_location and l.active for share of w,a,l;
  if not found then return null; end if;
  if p_action='investigate' then
    select * into feedback from public.tap_feedback where location_id=p_location and id=p_id and not is_test;
    if not found then return null; end if;
    insert into public.dashboard_cases(location_id,feedback_id,title,activity)
    values(p_location,p_id,coalesce(nullif(feedback.themes->0->>'name',''),nullif(left(feedback.comment,90),''),'Customer feedback'),
      jsonb_build_array(jsonb_build_object('at',stamp,'who','Owner','msg','Opened the investigation from customer feedback.')))
    on conflict(feedback_id) do nothing returning * into item;
    if item.id is null then select * into item from public.dashboard_cases where feedback_id=p_id; end if;
    return item.id;
  end if;
  select * into item from public.dashboard_cases where id=p_id and location_id=p_location for update;
  if not found or item.version<>p_version then return null; end if;
  if p_action='plan' and item.stage in ('inspect','plan') and length(btrim(p_text)) between 1 and 2000 then
    kind:='plan'; label:='Saved proposed instruction.';
  elsif p_action in ('approve','approve-send') and item.stage='plan' then
    insert into public.dashboard_internal_tasks(issue_id,instruction,owner_id) values(item.id,item.instruction,p_user);
    kind:='sent'; label:='Approved instruction and assigned the internal task to the workspace owner.';
    if p_action='approve-send' then
      insert into public.dashboard_deliveries(issue_id,destination,grant_version)
        select item.id,s.channel_id,s.version from public.dashboard_slack_sources s
        where s.workspace_id=p_workspace and s.location_id=p_location and s.version::text=p_text and s.synced_at is not null and not s.sync_error;
      if not found then raise exception 'Channel authorization changed'; end if;
      label:='Approved instruction and queued delivery to the authorized Slack channel.';
    end if;
  elsif p_action='complete' and item.stage='sent' then
    if exists(select 1 from public.dashboard_deliveries where issue_id=item.id and status<>'confirmed') then return null; end if;
    update public.dashboard_internal_tasks set completed_at=stamp where issue_id=item.id and completed_at is null;
    if not found then return null; end if;
    kind:='ack'; label:='Owner marked the assigned task complete.';
  elsif p_action='verify' and item.stage='ack' and length(btrim(p_text)) between 1 and 1400 then
    kind:='verified'; label:='Owner verified the outcome: '||btrim(p_text);
  else return null;
  end if;
  update public.dashboard_cases set stage=kind,version=version+1,updated_at=stamp,
    instruction=case when p_action='plan' then btrim(p_text) else instruction end,
    timing=case when p_action='plan' then left(btrim(p_timing),150) else timing end,
    activity=activity||jsonb_build_array(jsonb_build_object('at',stamp,'who','Owner','msg',label))
    where id=item.id;
  return item.id;
end $$;

alter table public.dashboard_preferences enable row level security;
alter table public.dashboard_chat_messages enable row level security;
alter table public.dashboard_cases enable row level security;
alter table public.dashboard_internal_tasks enable row level security;
revoke all on public.dashboard_preferences,public.dashboard_chat_messages,public.dashboard_cases,public.dashboard_internal_tasks from public,anon,authenticated;
grant all on public.dashboard_preferences,public.dashboard_chat_messages,public.dashboard_cases,public.dashboard_internal_tasks to service_role;
revoke all on function public.dashboard_case_action(uuid,uuid,uuid,uuid,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.dashboard_case_action(uuid,uuid,uuid,uuid,text,integer,text,text) to service_role;
commit;
