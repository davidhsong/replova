begin;

create table public.context_drive_connections (
  workspace_id uuid primary key references public.business_workspaces on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  generation uuid not null default gen_random_uuid(),
  google_subject text not null,
  email text not null,
  credential text not null,
  expired boolean not null default false,
  unique (workspace_id,id)
);

create table public.context_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces on delete cascade,
  provider text not null check (provider in ('drive','gmail')),
  connection_id uuid,
  account_subject text not null,
  external_id text not null,
  resource_key text,
  title text not null,
  origin text,
  sender text,
  original_date timestamptz,
  revision text,
  digest text,
  body text,
  search tsvector generated always as (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(body,''))) stored,
  status text not null check (status in ('syncing','ready','unavailable','unsupported','failed')),
  synced_at timestamptz,
  due_at timestamptz,
  lease uuid,
  foreign key (workspace_id,connection_id) references public.context_drive_connections(workspace_id,id) on delete cascade,
  unique (workspace_id,provider,account_subject,external_id),
  check ((provider='drive') = (connection_id is not null)),
  check (status<>'ready' or (body is not null and digest is not null and synced_at is not null))
);
create index context_source_search on public.context_sources using gin(search) where status='ready';
create index context_source_due on public.context_sources (due_at) where provider='drive' and due_at is not null;

create table public.context_consents (
  digest text primary key,
  workspace_id uuid references public.business_workspaces on delete cascade,
  actor uuid not null,
  purpose text not null check (purpose in ('oauth','picker','gmail','case-draft')),
  payload jsonb not null,
  expires_at timestamptz not null default now()+interval '10 minutes'
);
create index context_consents_expiry on public.context_consents(expires_at);

alter table public.context_drive_connections enable row level security;
alter table public.context_sources enable row level security;
alter table public.context_consents enable row level security;
revoke all on public.context_drive_connections,public.context_sources,public.context_consents from public,anon,authenticated;
grant select,insert,update,delete on public.context_drive_connections,public.context_sources,public.context_consents to service_role;

create function public.context_owner(w uuid, actor uuid) returns boolean
language sql stable set search_path=public,pg_temp as $$
  select exists(select from business_workspaces b join accounts a on a.id=b.account_id
    where b.id=w and b.status='active' and a.auth_user_id=actor)
$$;

create function public.context_search(w uuid, actor uuid, terms text[]) returns setof public.context_sources
language sql stable set search_path=public,pg_temp as $$
  with query as (
    select to_tsquery('simple', string_agg(quote_literal(word), ' | ')) as q
    from unnest(terms) word where char_length(word) between 2 and 64
  )
  select s.* from context_sources s cross join query
  where context_owner(w,actor) and s.workspace_id=w and s.status='ready' and s.search @@ query.q
    and (s.provider='gmail' or exists(select from context_drive_connections c where c.workspace_id=w and c.id=s.connection_id and not c.expired))
  order by ts_rank_cd(s.search,query.q) desc,s.synced_at desc,s.id limit 8
$$;

create function public.context_claim(w uuid default null) returns setof public.context_sources
language sql set search_path=public,pg_temp as $$
  with due as (
    select s.id from context_sources s join context_drive_connections c on c.id=s.connection_id
    join business_workspaces b on b.id=s.workspace_id
    where s.provider='drive' and b.status='active' and not c.expired and s.due_at<=now()
      and (w is null or s.workspace_id=w)
    order by s.due_at,s.id limit 10 for update of s skip locked
  )
  update context_sources s set lease=gen_random_uuid(), due_at=now()+interval '3 minutes'
  from due where s.id=due.id returning s.*
$$;

create function public.context_select_drive(w uuid, actor uuid, consent text) returns integer
language plpgsql set search_path=public,pg_temp as $$
declare selection jsonb; conn context_drive_connections; count_added integer;
begin
  perform 1 from business_workspaces where id=w for update;
  if not context_owner(w,actor) then return 0; end if;
  delete from context_consents where digest=consent and workspace_id=w and context_consents.actor=context_select_drive.actor
    and purpose='picker' and expires_at>now() returning payload into selection;
  select * into conn from context_drive_connections where workspace_id=w and id::text=selection->>'connection'
    and generation::text=selection->>'generation' and not expired;
  if not found then return 0; end if;
  insert into context_sources(workspace_id,provider,connection_id,account_subject,external_id,resource_key,title,status,due_at)
  select w,'drive',conn.id,conn.google_subject,f->>'id',f->>'resourceKey',f->>'title','syncing',now()
  from jsonb_array_elements(selection->'files') f
  on conflict (workspace_id,provider,account_subject,external_id) do nothing;
  get diagnostics count_added = row_count;
  if (select count(*) from context_sources where workspace_id=w and provider='drive')>50 then
    raise exception 'Drive selection limit reached';
  end if;
  return count_added;
end $$;

create function public.context_update_drive(w uuid, actor uuid, consent text, subject text, address text, secret text)
returns boolean language plpgsql set search_path=public,pg_temp as $$
declare conn context_drive_connections; grant_data jsonb;
begin
  perform 1 from business_workspaces where id=w for update;
  if not context_owner(w,actor) then return false; end if;
  delete from context_consents where digest=consent and workspace_id=w and context_consents.actor=context_update_drive.actor
    and purpose='oauth' and expires_at>now() returning payload into grant_data;
  if not found then return false; end if;
  select * into conn from context_drive_connections where workspace_id=w for update;
  if conn.id::text is distinct from grant_data->>'connection' or conn.generation::text is distinct from grant_data->>'generation'
    or (conn.id is not null and conn.google_subject<>subject) then return false; end if;
  insert into context_drive_connections(workspace_id,google_subject,email,credential) values(w,subject,address,secret)
  on conflict (workspace_id) do update set credential=excluded.credential,email=excluded.email,
    generation=gen_random_uuid(),expired=false;
  update context_sources set status='syncing', body=null, digest=null, lease=null,due_at=now()
    where workspace_id=w and provider='drive';
  return true;
end $$;

create function public.context_disconnect_drive(w uuid, actor uuid)
returns void language plpgsql set search_path=public,pg_temp as $$
begin
  perform 1 from business_workspaces where id=w for update;
  if not context_owner(w,actor) then return; end if;
  delete from context_consents where workspace_id=w and purpose in ('oauth','picker');
  delete from context_drive_connections where workspace_id=w;
end $$;

create function public.context_expire_drive(w uuid, generation_id uuid)
returns void language plpgsql set search_path=public,pg_temp as $$
begin
  update context_drive_connections set expired=true where workspace_id=w and generation=generation_id;
  if found then
    update context_sources set status='unavailable',body=null,digest=null,lease=null,due_at=null
    where workspace_id=w and provider='drive';
  end if;
end $$;

create function public.context_save_gmail(w uuid, actor uuid, consent text, subject text, item jsonb)
returns boolean language plpgsql set search_path=public,pg_temp as $$
begin
  perform 1 from business_workspaces where id=w for update;
  if not context_owner(w,actor) then return false; end if;
  delete from context_consents where digest=consent and context_consents.actor=context_save_gmail.actor and purpose='gmail'
    and expires_at>now() and payload->>'subject'=subject and payload->>'message'=item->>'eventId';
  if not found then return false; end if;
  insert into context_sources(workspace_id,provider,account_subject,external_id,title,origin,sender,original_date,revision,digest,body,status,synced_at)
  values(w,'gmail',subject,item->>'externalId',item->>'title',item->>'origin',item->>'sender',(item->>'date')::timestamptz,
    item->>'revision',item->>'digest',item->>'body','ready',now())
  on conflict (workspace_id,provider,account_subject,external_id) do nothing;
  if (select count(*) from context_sources where workspace_id=w and provider='gmail')>500 then
    raise exception 'Gmail selection limit reached';
  end if;
  return true;
end $$;

-- A source row stays locked until the action transaction commits. If its removal or
-- revision wins the race, the entire transition rolls back, including any task insert.
create function public.context_lock_refs(w uuid, refs jsonb) returns void
language plpgsql set search_path=public,pg_temp as $$
declare ref jsonb;
begin
  for ref in select value from jsonb_array_elements(refs) order by value->>'id'
  loop
    perform 1 from context_sources s
      where s.workspace_id=w and ref->>'workspace'=w::text and ref->>'type'='connector'
        and s.id=(ref->>'id')::uuid and s.digest=ref->>'digest' and s.status='ready' for share;
    if not found then raise exception 'Connector source changed'; end if;
  end loop;
end $$;

create function public.context_guard_corrective_action() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare w uuid; refs jsonb;
begin
  if tg_op='UPDATE' then
    if new.stage=old.stage or new.stage not in ('Approved','In progress') then return new; end if;
  end if;
  select jsonb_agg(s->'citation') into refs from jsonb_array_elements(new.sources) s where s->'citation'->>'type'='connector';
  if refs is null then return new; end if;
  select workspace_id into w from restaurants where id=new.location_id;
  perform context_lock_refs(w,refs);
  return new;
end $$;
create trigger context_guard_corrective_action before insert or update on public.corrective_actions
for each row execute function public.context_guard_corrective_action();

alter table public.dashboard_cases add column context_dependencies jsonb not null default '[]'
  check (jsonb_typeof(context_dependencies)='array');

create function public.context_case_guard() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare w uuid;
begin
  if jsonb_array_length(new.context_dependencies)=0 or new.stage<>'sent' or old.stage=new.stage then return new; end if;
  if exists(select from dashboard_deliveries where issue_id=new.id) then
    raise exception 'Connector draft requires an internal task';
  end if;
  select workspace_id into w from restaurants where id=new.location_id;
  perform context_lock_refs(w,new.context_dependencies);
  return new;
end $$;
create trigger context_case_guard before update on public.dashboard_cases
for each row execute function public.context_case_guard();

create function public.context_apply_case_draft(w uuid, actor uuid, site uuid, issue uuid, version int, consent text, draft text, timing text)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare saved uuid; refs jsonb;
begin
  if not context_owner(w,actor) then return null; end if;
  delete from context_consents where digest=consent and workspace_id=w and context_consents.actor=context_apply_case_draft.actor
    and purpose='case-draft' and expires_at>now() and payload->>'issue'=issue::text and payload->>'version'=version::text
    returning payload->'refs' into refs;
  if not found then return null; end if;
  saved:=dashboard_case_action(w,actor,site,issue,'plan',version,draft,timing);
  if saved is null then return null; end if;
  perform context_lock_refs(w,refs);
  update dashboard_cases set context_dependencies=refs where id=saved;
  return saved;
end $$;

revoke all on function public.context_owner(uuid,uuid),public.context_search(uuid,uuid,text[]),
  public.context_claim(uuid),public.context_select_drive(uuid,uuid,text),public.context_update_drive(uuid,uuid,text,text,text,text),
  public.context_disconnect_drive(uuid,uuid),public.context_expire_drive(uuid,uuid),public.context_save_gmail(uuid,uuid,text,text,jsonb),
  public.context_lock_refs(uuid,jsonb),public.context_guard_corrective_action(),public.context_case_guard(),
  public.context_apply_case_draft(uuid,uuid,uuid,uuid,int,text,text,text) from public,anon,authenticated;
grant execute on function public.context_owner(uuid,uuid),public.context_search(uuid,uuid,text[]),
  public.context_claim(uuid),public.context_select_drive(uuid,uuid,text),public.context_update_drive(uuid,uuid,text,text,text,text),
  public.context_disconnect_drive(uuid,uuid),public.context_expire_drive(uuid,uuid),public.context_save_gmail(uuid,uuid,text,text,jsonb),
  public.context_lock_refs(uuid,jsonb),public.context_apply_case_draft(uuid,uuid,uuid,uuid,int,text,text,text)
  to service_role;
commit;
