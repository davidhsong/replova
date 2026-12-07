begin;

alter table public.context_consents drop constraint context_consents_purpose_check,
  add constraint context_consents_purpose_check check (purpose in ('oauth','picker','gmail','case-draft','calendar-oauth'));
create table public.context_calendar_connections (
  workspace_id uuid primary key references public.business_workspaces on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  subject text not null,
  email text not null,
  credential text not null,
  unique (workspace_id,id)
);
create table public.context_calendar_grants (
  workspace_id uuid primary key references public.business_workspaces on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  connection_id uuid not null,
  calendar_id text not null,
  title text not null,
  timezone text not null,
  synced_at timestamptz,
  unique (workspace_id,id),
  foreign key (workspace_id,connection_id) references public.context_calendar_connections(workspace_id,id) on delete cascade
);
alter table public.context_sources drop constraint context_sources_provider_check,
  add constraint context_sources_provider_check check (provider in ('drive','gmail','slack','calendar')),
  add column calendar_grant uuid,
  add constraint context_calendar_grant_fk foreign key (workspace_id,calendar_grant)
    references public.context_calendar_grants(workspace_id,id) on delete cascade,
  add constraint context_calendar_grant_required check ((provider='calendar') = (calendar_grant is not null));
create table public.context_calendar_deliveries (
  issue_id uuid primary key references public.dashboard_internal_tasks(issue_id) on delete cascade,
  grant_id uuid not null,
  calendar_id text not null,
  timezone text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'ready' check (status in ('ready','sending','failed','uncertain','confirmed')),
  provider_link text
);
alter table public.context_calendar_connections enable row level security;
alter table public.context_calendar_grants enable row level security;
alter table public.context_calendar_deliveries enable row level security;
revoke all on public.context_calendar_connections,public.context_calendar_grants,public.context_calendar_deliveries from public,anon,authenticated;
grant select,insert,update,delete on public.context_calendar_connections,public.context_calendar_grants,public.context_calendar_deliveries to service_role;

create function public.context_calendar_connect(w uuid, actor uuid, state_hash text, profile jsonb)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare previous uuid;
begin
  perform 1 from business_workspaces where id=w for update;
  if not context_owner(w,actor) then return false; end if;
  delete from context_consents where digest=state_hash and workspace_id=w and context_consents.actor=context_calendar_connect.actor
    and purpose='calendar-oauth' and expires_at>now() returning (payload->>'connection')::uuid into previous;
  if not found or previous is distinct from (select id from context_calendar_connections where workspace_id=w) then return false; end if;
  delete from context_calendar_connections where workspace_id=w;
  insert into context_calendar_connections(workspace_id,id,subject,email,credential)
    values(w,(profile->>'id')::uuid,profile->>'subject',profile->>'email',profile->>'credential');
  return true;
end $$;

create function public.context_calendar_disconnect(w uuid, actor uuid, expected uuid default null)
returns boolean language plpgsql set search_path=public,pg_temp as $$
begin
  perform 1 from business_workspaces where id=w for update;
  if not context_owner(w,actor) then return false; end if;
  if expected is not null and not exists(select from context_calendar_connections where workspace_id=w and id=expected) then return false; end if;
  delete from context_consents where workspace_id=w and purpose='calendar-oauth';
  delete from context_calendar_connections where workspace_id=w;
  return true;
end $$;

create function public.context_calendar_select(w uuid, actor uuid, connection uuid, selection jsonb)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare result uuid;
begin
  perform 1 from business_workspaces where id=w for update;
  if not context_owner(w,actor) or not exists(select from context_calendar_connections where workspace_id=w and id=connection) then return null; end if;
  select id into result from context_calendar_grants where workspace_id=w and calendar_id=selection->>'id' and timezone=selection->>'timezone';
  if result is not null then return result; end if;
  delete from context_calendar_grants where workspace_id=w;
  if selection is null then return null; end if;
  insert into context_calendar_grants(workspace_id,connection_id,calendar_id,title,timezone)
    values(w,connection,selection->>'id',selection->>'title',selection->>'timezone') returning id into result;
  return result;
end $$;

create function public.context_calendar_sync(w uuid, actor uuid, selected uuid, events jsonb)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare target context_calendar_grants;
begin
  if not context_owner(w,actor) then return false; end if;
  select * into target from context_calendar_grants where workspace_id=w and id=selected for update;
  if not found then return false; end if;
  delete from context_sources where workspace_id=w and calendar_grant=selected and
    (events is null or not exists(select from jsonb_array_elements(events) e where e->>'id'=external_id));
  insert into context_sources(workspace_id,provider,calendar_grant,account_subject,external_id,resource_key,title,origin,
    revision,digest,body,status,synced_at)
    select w,'calendar',selected,selected::text,e->>'id',e->>'link',e->>'title',target.title,
      e->>'digest',e->>'digest',e->>'body','ready',now()
    from jsonb_array_elements(events) e
    on conflict (workspace_id,provider,account_subject,external_id) do update set resource_key=excluded.resource_key,title=excluded.title,
      revision=excluded.revision,digest=excluded.digest,body=excluded.body,synced_at=excluded.synced_at;
  update context_calendar_grants set synced_at=case when events is not null then now() else null end where id=selected;
  return events is not null;
end $$;

create function public.context_calendar_approve(w uuid, actor uuid, site uuid, issue uuid, version int, selected uuid, starts timestamptz, ends timestamptz)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare destination context_calendar_grants; approved uuid;
begin
  if not context_owner(w,actor) or starts<now() or starts>now()+interval '90 days' or ends<=starts or ends>starts+interval '1 day'
  then return false; end if;
  select * into destination from context_calendar_grants where workspace_id=w and id=selected for share;
  if not found then return false; end if;
  approved:=dashboard_case_action(w,actor,site,issue,'approve',version,'','');
  if approved is null then return false; end if;
  if exists(select from dashboard_cases c cross join lateral jsonb_array_elements(c.context_dependencies) r
    join context_sources s on s.id=(r->>'id')::uuid and s.workspace_id=w
    where c.id=approved and s.calendar_grant is distinct from selected)
  then raise exception 'Calendar draft requires an internal task'; end if;
  insert into context_calendar_deliveries(issue_id,grant_id,calendar_id,timezone,start_at,end_at)
    values(approved,destination.id,destination.calendar_id,destination.timezone,starts,ends);
  return true;
end $$;

create function public.context_calendar_claim(w uuid, actor uuid, site uuid, issue uuid)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare refs jsonb; destination context_calendar_deliveries;
begin
  if not context_owner(w,actor) then return false; end if;
  select c.context_dependencies into refs from dashboard_cases c join restaurants l on l.id=c.location_id
    join dashboard_internal_tasks t on t.issue_id=c.id and t.owner_id=actor
    where c.id=issue and c.location_id=site and c.stage='sent' and l.workspace_id=w and l.active for share of c,l;
  if not found then return false; end if;
  select * into destination from context_calendar_deliveries where issue_id=issue and status in ('ready','failed') and start_at>now() for update;
  if not found then return false; end if;
  perform 1 from context_calendar_grants where workspace_id=w and id=destination.grant_id
    and calendar_id=destination.calendar_id and timezone=destination.timezone for share;
  if not found then return false; end if;
  perform context_lock_refs(w,refs);
  update context_calendar_deliveries set status='sending' where issue_id=issue;
  return true;
end $$;

create function public.context_calendar_block_completion() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  if old.stage='sent' and new.stage='ack'
    and exists(select from context_calendar_deliveries where issue_id=new.id and status<>'confirmed')
  then raise exception 'Calendar event is awaiting confirmation'; end if;
  return new;
end $$;
create trigger context_calendar_block_completion before update of stage on public.dashboard_cases
for each row execute function public.context_calendar_block_completion();

revoke all on function public.context_calendar_connect(uuid,uuid,text,jsonb),public.context_calendar_disconnect(uuid,uuid,uuid),
  public.context_calendar_select(uuid,uuid,uuid,jsonb),public.context_calendar_sync(uuid,uuid,uuid,jsonb),
  public.context_calendar_approve(uuid,uuid,uuid,uuid,int,uuid,timestamptz,timestamptz),public.context_calendar_claim(uuid,uuid,uuid,uuid),
  public.context_calendar_block_completion() from public,anon,authenticated;
grant execute on function public.context_calendar_connect(uuid,uuid,text,jsonb),public.context_calendar_disconnect(uuid,uuid,uuid),
  public.context_calendar_select(uuid,uuid,uuid,jsonb),public.context_calendar_sync(uuid,uuid,uuid,jsonb),
  public.context_calendar_approve(uuid,uuid,uuid,uuid,int,uuid,timestamptz,timestamptz),public.context_calendar_claim(uuid,uuid,uuid,uuid)
  to service_role;

-- Disabled connectors must not consume the retrieval limit for enabled sources.
create function public.context_search(w uuid, actor uuid, terms text[], providers text[]) returns setof public.context_sources
language sql stable set search_path=public,pg_temp as $$
  with query as (
    select to_tsquery('simple',string_agg(quote_literal(word),' | ')) as q
    from unnest(terms) word where char_length(word) between 2 and 64
  )
  select s.* from context_sources s cross join query
  where context_owner(w,actor) and s.workspace_id=w and s.provider=any(providers) and s.status='ready' and s.search @@ query.q
    and (s.provider<>'drive' or exists(select from context_drive_connections c where c.workspace_id=w and c.id=s.connection_id and not c.expired))
    and (s.provider<>'slack' or exists(select from dashboard_slack_sources g join restaurants l on l.id=g.location_id
      where g.workspace_id=w and g.version=s.slack_grant and l.workspace_id=w and l.active and not g.sync_error))
  order by ts_rank_cd(s.search,query.q) desc,s.synced_at desc,s.id limit 8
$$;

create or replace function public.context_search(w uuid, actor uuid, terms text[]) returns setof public.context_sources
language sql stable set search_path=public,pg_temp as $$
  select * from context_search(w,actor,terms,array['drive','gmail','slack','calendar'])
$$;

revoke all on function public.context_search(uuid,uuid,text[],text[]) from public,anon,authenticated;
grant execute on function public.context_search(uuid,uuid,text[],text[]) to service_role;

commit;
