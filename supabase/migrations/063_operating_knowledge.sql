begin;
create table public.operating_knowledge_versions (
 source_id uuid not null, version integer not null check(version>0),
 workspace_id uuid not null references public.business_workspaces on delete cascade,
 location_id uuid references public.restaurants on delete cascade,
 author_id uuid references auth.users on delete set null,
 title text not null check(length(trim(title)) between 1 and 160),
 topic text not null check(length(trim(topic)) between 2 and 100),
 category text not null check(category in ('Business information','Policy','Training','Approved communication','Operational guardrail')),
 body text not null check(length(trim(body))>0 and octet_length(body)<=32768),
 origin text not null check(origin in ('Manual entry','Text upload')),
 status text not null check(status in ('Draft','Approved','Archived')),
 effective date not null, expires date check(expires>=effective),
 updated_at timestamptz not null default now(), primary key(source_id,version)
);
create index operating_knowledge_workspace on public.operating_knowledge_versions(workspace_id,source_id,version desc);
alter table public.operating_knowledge_versions enable row level security;
revoke all on public.operating_knowledge_versions from public,anon,authenticated,service_role;
grant select,insert on public.operating_knowledge_versions to service_role;
create view public.operating_knowledge_current with(security_invoker=true) as
 select distinct on (workspace_id,source_id) * from public.operating_knowledge_versions order by workspace_id,source_id,version desc;
revoke all on public.operating_knowledge_current from public,anon,authenticated;
grant select on public.operating_knowledge_current to service_role;

create function public.save_operating_knowledge(p_source uuid,p_expected integer,p_workspace uuid,p_user uuid,p_location uuid,p_title text,p_topic text,p_category text,p_body text,p_origin text,p_status text,p_effective date,p_expires date)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare k uuid:=coalesce(p_source,gen_random_uuid()); prior operating_knowledge_versions;
begin
 if not exists(select 1 from business_workspaces w join accounts a on w.account_id=a.id where w.id=p_workspace and a.auth_user_id=p_user and w.status='active') or
 (p_location is not null and not exists(select 1 from restaurants r join accounts a on a.owner_email=r.owner_email where r.workspace_id=p_workspace and r.id=p_location and r.active and a.auth_user_id=p_user)) then raise exception 'Source unavailable'; end if;
 perform pg_advisory_xact_lock(hashtextextended(k::text,0));
 select * into prior from operating_knowledge_versions where source_id=k order by version desc limit 1;
 if (p_source is not null and (prior.workspace_id is distinct from p_workspace or prior.location_id is distinct from p_location or prior.version is distinct from p_expected)) or (p_source is null and p_expected<>0) then raise exception 'Source changed or unavailable'; end if;
 insert into operating_knowledge_versions(source_id,version,workspace_id,author_id,location_id,title,topic,category,body,origin,status,effective,expires)
 values(k,coalesce(prior.version,0)+1,p_workspace,p_user,p_location,trim(p_title),lower(trim(p_topic)),p_category,p_body,p_origin,p_status,p_effective,p_expires);
 return k;
end $$;
revoke all on function public.save_operating_knowledge(uuid,integer,uuid,uuid,uuid,text,text,text,text,text,text,date,date) from public,anon,authenticated;
grant execute on function public.save_operating_knowledge(uuid,integer,uuid,uuid,uuid,text,text,text,text,text,text,date,date) to service_role;

create function public.match_operating_knowledge(p_workspace uuid,p_location uuid,p_words text[])
returns table(source_id uuid,version integer,title text,topic text,category text,passage text,conflict boolean)
language sql stable set search_path=public,pg_temp as $$
 with eligible as materialized (select * from operating_knowledge_current k where k.workspace_id=p_workspace and (k.location_id is null or k.location_id=p_location) and k.status='Approved' and k.effective<=current_date and (k.expires is null or k.expires>=current_date)),
 scored as (select k.*, (select count(*) from unnest(p_words) w where strpos(lower(k.topic||' '||k.title||' '||k.body),lower(w))>0) score from eligible k)
 select k.source_id,k.version,k.title,k.topic,k.category,
 left(coalesce((select line from regexp_split_to_table(k.body,E'\n+') line where exists(select 1 from unnest(p_words) w where strpos(lower(line),lower(w))>0) limit 1),k.body),480),
 exists(select 1 from eligible x where x.topic=k.topic and x.source_id<>k.source_id and x.body<>k.body)
 from scored k where k.score>0 order by score desc,k.updated_at desc,k.source_id limit 5
$$;
revoke all on function public.match_operating_knowledge(uuid,uuid,text[]) from public,anon,authenticated;
grant execute on function public.match_operating_knowledge(uuid,uuid,text[]) to service_role;
create view public.operating_source_directory with(security_invoker=true) as
 select workspace_id,location_id,source_id as id,title,category,
 case when status='Approved' and effective>current_date then 'Scheduled' when status='Approved' and expires<current_date then 'Expired' else status end as status,
 updated_at as date,'/dashboard/knowledge/'||source_id as href from operating_knowledge_current
 union all select workspace_id,null,id,title,'Standard operating procedures',status,updated_at,
 '/dashboard/knowledge/procedure?procedure='||id||'&version='||current_version from playbook_procedures
 union all select workspace_id,null,id,display_name,'People and responsibilities',job_title,updated_at,
 '/dashboard/team?member='||id from playbook_people where active
 union all select r.workspace_id,r.id,b.id,b.theme,'Business Playbooks','Saved plan',
 greatest(b.created_at,(select max(a.created_at) from issue_activity a where a.run_id=b.id)),
 '/dashboard/playbooks/'||b.id from issue_playbooks b join restaurants r on r.id=b.location_id where not b.is_test and b.archived_at is null
 union all select workspace_id,id,id,name,'Locations','Active',null,'/dashboard?location='||id from restaurants where active
 union all select workspace_id,null,id,name,'Employee roles','Active',updated_at,'/dashboard/knowledge/role?role='||id from playbook_roles where active
 union all select id,null,id,name,'Business information','Workspace profile',null,'/dashboard/settings' from business_workspaces where status='active';
revoke all on public.operating_source_directory from public,anon,authenticated;
grant select on public.operating_source_directory to service_role;
commit;
