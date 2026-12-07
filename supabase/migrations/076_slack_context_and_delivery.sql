begin;

alter table public.dashboard_slack_sources add unique (workspace_id, version), add column team_id text;
alter table public.context_sources drop constraint context_sources_provider_check,
  add constraint context_sources_provider_check check (provider in ('drive','gmail','slack')),
  add column slack_grant uuid,
  add constraint context_slack_grant_fk foreign key (workspace_id,slack_grant)
    references public.dashboard_slack_sources(workspace_id,version) on delete cascade,
  add constraint context_slack_grant_required check ((provider='slack') = (slack_grant is not null));

-- A grant version is never transferred to a different channel.
create function public.context_slack_replace_grant() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  if new.version<>old.version then
    delete from context_sources where workspace_id=old.workspace_id and slack_grant=old.version;
  end if;
  return new;
end $$;
create trigger context_slack_replace_grant before update of version on public.dashboard_slack_sources
for each row execute function public.context_slack_replace_grant();

create function public.context_slack_sync(w uuid, actor uuid, site uuid, grant_id uuid, messages jsonb)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare selected dashboard_slack_sources;
begin
  if not context_owner(w,actor) then return false; end if;
  select s.* into selected from dashboard_slack_sources s join restaurants l on l.id=s.location_id
    where s.workspace_id=w and s.location_id=site and s.version=grant_id and l.workspace_id=w and l.active
    for update of s;
  if not found then return false; end if;
  update dashboard_slack_sources set sync_error=messages is null, synced_at=now(), records=coalesce((select jsonb_agg(jsonb_build_object('at',(m->>'ts')::numeric*1000,'body',m->>'body')) from jsonb_array_elements(messages) m),'[]')
    where workspace_id=w and location_id=site;
  delete from context_sources where workspace_id=w and slack_grant=grant_id and
    (messages is null or not exists(select from jsonb_array_elements(messages) m where m->>'ts'=external_id));
  insert into context_sources(workspace_id,provider,slack_grant,account_subject,external_id,resource_key,title,origin,original_date,revision,digest,body,status,synced_at)
    select w,'slack',grant_id,grant_id::text,m->>'ts',selected.channel_id,
      'Slack message · #'||ltrim(selected.channel_name,'#'),selected.team_name,to_timestamp((m->>'ts')::double precision),
      m->>'digest',m->>'digest',m->>'body','ready',now()
    from jsonb_array_elements(messages) m
    on conflict (workspace_id,provider,account_subject,external_id) do update
      set digest=excluded.digest,revision=excluded.revision,body=excluded.body,synced_at=excluded.synced_at;
  return messages is not null;
end $$;

create or replace function public.context_search(w uuid, actor uuid, terms text[]) returns setof public.context_sources
language sql stable set search_path=public,pg_temp as $$
  with query as (
    select to_tsquery('simple',string_agg(quote_literal(word),' | ')) as q
    from unnest(terms) word where char_length(word) between 2 and 64
  )
  select s.* from context_sources s cross join query
  where context_owner(w,actor) and s.workspace_id=w and s.status='ready' and s.search @@ query.q
    and (s.provider<>'drive' or exists(select from context_drive_connections c where c.workspace_id=w and c.id=s.connection_id and not c.expired))
    and (s.provider<>'slack' or exists(select from dashboard_slack_sources g join restaurants l on l.id=g.location_id
      where g.workspace_id=w and g.version=s.slack_grant and l.workspace_id=w and l.active and not g.sync_error))
  order by ts_rank_cd(s.search,query.q) desc,s.synced_at desc,s.id limit 8
$$;

create or replace function public.context_case_guard() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare w uuid; grant_id uuid;
begin
  if jsonb_array_length(new.context_dependencies)=0 or new.stage<>'sent' or old.stage=new.stage then return new; end if;
  select workspace_id into w from restaurants where id=new.location_id;
  perform context_lock_refs(w,new.context_dependencies);
  select grant_version into grant_id from dashboard_deliveries where issue_id=new.id;
  if found and exists(
    select from jsonb_array_elements(new.context_dependencies) r
    join context_sources s on s.id=(r->>'id')::uuid and s.workspace_id=w
    where s.slack_grant is distinct from grant_id
  ) then
    raise exception 'Connector draft requires an internal task';
  end if;
  return new;
end $$;

-- Lock the exact grant and cited revisions when claiming an approved delivery.
-- A claim that wins the race with revocation is already in flight.
alter table public.dashboard_deliveries add column attempted_at timestamptz;
create function public.context_slack_claim(w uuid, actor uuid, site uuid, issue uuid)
returns table(token text,channel text,instruction text)
language plpgsql set search_path=public,pg_temp as $$
declare run dashboard_deliveries; selected dashboard_slack_sources; refs jsonb;
begin
  if not context_owner(w,actor) then return; end if;
  select c.context_dependencies into refs from dashboard_cases c join restaurants l on l.id=c.location_id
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
  return query select selected.token,selected.channel_id,t.instruction from dashboard_internal_tasks t
    where t.issue_id=issue and t.owner_id=actor;
end $$;

revoke all on function public.context_slack_replace_grant(),public.context_slack_sync(uuid,uuid,uuid,uuid,jsonb),
  public.context_slack_claim(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.context_slack_sync(uuid,uuid,uuid,uuid,jsonb),
  public.context_slack_claim(uuid,uuid,uuid,uuid) to service_role;

alter table public.dashboard_connection_states add column claimed_at timestamptz;

create function public.context_slack_connect(w uuid, actor uuid, state_hash text, selection jsonb)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare site uuid;
begin
  if not context_owner(w,actor) then return false; end if;
  select l.id into site from restaurants l join dashboard_connection_states s on s.location_id=l.id
    where l.workspace_id=w and l.active and s.digest=state_hash and s.workspace_id=w and s.user_id=actor
    for update of l;
  if not found then return false; end if;
  delete from dashboard_connection_states
    where digest=state_hash and workspace_id=w and user_id=actor and location_id=site
      and expires_at>now() and claimed_at is not null;
  if not found then return false; end if;
  insert into dashboard_slack_sources(workspace_id,location_id,token,channel_id,channel_name,team_id,team_name,version)
    values(w,site,selection->>'token',selection->>'channel',selection->>'name',selection->>'team',selection->>'teamName',(selection->>'version')::uuid)
    on conflict(location_id) do update
      set token=excluded.token,channel_id=excluded.channel_id,channel_name=excluded.channel_name,team_id=excluded.team_id,
        team_name=excluded.team_name,version=excluded.version,synced_at=null,sync_error=false,records='[]'
      where dashboard_slack_sources.workspace_id=w;
  return found;
end $$;

create function public.context_slack_disconnect(w uuid, actor uuid, site uuid)
returns boolean language plpgsql set search_path=public,pg_temp as $$
begin
  if not context_owner(w,actor) then return false; end if;
  perform 1 from restaurants where id=site and workspace_id=w and active for update;
  if not found then return false; end if;
  delete from dashboard_connection_states where workspace_id=w and location_id=site;
  delete from dashboard_slack_sources where workspace_id=w and location_id=site;
  return true;
end $$;

revoke all on function public.context_slack_connect(uuid,uuid,text,jsonb),public.context_slack_disconnect(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.context_slack_connect(uuid,uuid,text,jsonb),public.context_slack_disconnect(uuid,uuid,uuid) to service_role;

commit;
