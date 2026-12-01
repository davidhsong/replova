begin;

create table public.team_directory_options (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
  kind text not null check (kind in ('department', 'title')),
  name text not null check (char_length(name) between 2 and 120 and (kind <> 'department' or char_length(name) <= 100))
);
create unique index team_directory_options_unique on public.team_directory_options (workspace_id, kind, lower(name));
alter table public.team_directory_options enable row level security;
revoke all on public.team_directory_options from anon, authenticated, public;
grant select, insert, update, delete on public.team_directory_options to service_role;

insert into public.team_directory_options(workspace_id, kind, name)
select p.workspace_id, value.kind, trim(value.name)
from public.playbook_people p
cross join lateral (values ('department', p.department), ('title', p.job_title)) value(kind,name)
where p.active
order by p.created_at, p.id
on conflict do nothing;

-- Keep the catalog available to people created through the existing Playbook interface.
create function public.sync_team_directory_options() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.active then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.workspace_id::text, 151));
    insert into public.team_directory_options(workspace_id,kind,name)
    values (new.workspace_id,'department',trim(new.department)), (new.workspace_id,'title',trim(new.job_title))
    on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger sync_team_directory_options
before insert or update of department, job_title, active on public.playbook_people
for each row execute function public.sync_team_directory_options();

create function public.manage_team_directory_option(p_workspace uuid,p_kind text,p_id uuid,p_name text,p_replacement uuid)
returns uuid language plpgsql set search_path = '' as $$
declare
  option_id uuid;
  existing_name text;
  replacement_name text;
  assigned boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_workspace::text, 151));
  if p_id is null then
    insert into public.team_directory_options(workspace_id,kind,name) values (p_workspace,p_kind,trim(p_name))
    returning id into option_id;
    return option_id;
  end if;

  select name into strict existing_name from public.team_directory_options
    where workspace_id=p_workspace and kind=p_kind and id=p_id;
  if p_name is not null then
    replacement_name := trim(p_name);
    update public.team_directory_options set name=replacement_name where id=p_id;
  else
    select exists(select 1 from public.playbook_people
      where workspace_id=p_workspace and active and lower(trim(case when p_kind='title' then job_title else department end))=lower(existing_name))
    into assigned;
    if assigned then
      select name into replacement_name from public.team_directory_options
        where workspace_id=p_workspace and kind=p_kind and id=p_replacement and id<>p_id;
      if replacement_name is null then
        raise exception 'Choose a replacement before deleting an option in use.' using errcode='P0001';
      end if;
    end if;
  end if;

  if replacement_name is not null and p_kind='department' then
    update public.playbook_people set department=replacement_name, updated_at=now()
    where workspace_id=p_workspace and active and lower(trim(department))=lower(existing_name);
  elsif replacement_name is not null then
    update public.playbook_people set job_title=replacement_name, updated_at=now()
    where workspace_id=p_workspace and active and lower(trim(job_title))=lower(existing_name);
  end if;
  if p_name is null then delete from public.team_directory_options where id=p_id; end if;
  return p_id;
end;
$$;

create function public.save_team_member(p_workspace uuid,p_actor uuid,p_id uuid,p_name text,p_title text,p_department text,p_responsibilities text,
  p_new_title boolean,p_new_department boolean)
returns uuid language plpgsql set search_path = '' as $$
declare
  title_name text;
  department_name text;
  member_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_workspace::text, 151));
  select name into title_name from public.team_directory_options
    where workspace_id=p_workspace and kind='title' and lower(name)=lower(trim(p_title));
  select name into department_name from public.team_directory_options
    where workspace_id=p_workspace and kind='department' and lower(name)=lower(trim(p_department));
  if (title_name is null and not p_new_title) or (department_name is null and not p_new_department) then
    raise exception 'A selected job title or department has changed.' using errcode='P0001';
  end if;
  title_name := coalesce(title_name,trim(p_title));
  department_name := coalesce(department_name,trim(p_department));
  if p_id is null then
    insert into public.playbook_people(workspace_id,created_by,display_name,job_title,department,responsibilities)
    values(p_workspace,p_actor,p_name,title_name,department_name,p_responsibilities) returning id into member_id;
  else
    update public.playbook_people set display_name=p_name,job_title=title_name,department=department_name,
      responsibilities=p_responsibilities,updated_at=now()
    where workspace_id=p_workspace and id=p_id and active returning id into member_id;
  end if;
  return member_id;
end;
$$;

revoke all on function public.sync_team_directory_options(),
  public.manage_team_directory_option(uuid,text,uuid,text,uuid),
  public.save_team_member(uuid,uuid,uuid,text,text,text,text,boolean,boolean) from anon,authenticated,public;
grant execute on function public.manage_team_directory_option(uuid,text,uuid,text,uuid),
  public.save_team_member(uuid,uuid,uuid,text,text,text,text,boolean,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
