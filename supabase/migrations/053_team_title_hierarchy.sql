begin;

alter table public.team_directory_options add column authority_rank integer check (authority_rank is null or (authority_rank>0 and kind='title'));
alter table public.business_workspaces
  add column team_hierarchy_manual boolean not null default false,
  add column team_hierarchy_version integer not null default 0;

create function public.invalidate_automatic_title_rank() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.kind='title' and new.name<>old.name and not exists (
    select 1 from public.business_workspaces where id=new.workspace_id and team_hierarchy_manual
  ) then new.authority_rank:=null; end if;
  return new;
end;
$$;
create trigger invalidate_automatic_title_rank before update of name on public.team_directory_options
for each row execute function public.invalidate_automatic_title_rank();

create function public.save_team_title_hierarchy(p_workspace uuid,p_version integer,p_titles jsonb,p_order uuid[],p_manual boolean,p_explicit boolean)
returns boolean language plpgsql set search_path='' as $$
declare
  catalog jsonb;
  current_version integer;
  manual boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_workspace::text,151));
  select team_hierarchy_version,team_hierarchy_manual into current_version,manual
    from public.business_workspaces where id=p_workspace for update;
  if not found or current_version<>p_version or (manual and not p_explicit) then return false; end if;
  select coalesce(jsonb_agg(jsonb_build_array(id,name) order by id),'[]'::jsonb) into catalog
    from public.team_directory_options where workspace_id=p_workspace and kind='title';
  if p_titles is distinct from catalog or cardinality(p_order)<>jsonb_array_length(catalog) or
    (select count(distinct id) from unnest(p_order) as ids(id))<>jsonb_array_length(catalog) or exists (
      select 1 from unnest(p_order) as ordered(id) where not exists (
        select 1 from public.team_directory_options where id=ordered.id and workspace_id=p_workspace and kind='title'
      )
    ) then return false; end if;
  update public.team_directory_options as options set authority_rank=ordered.rank
    from unnest(p_order) with ordinality as ordered(id,rank)
    where options.id=ordered.id and options.workspace_id=p_workspace and options.kind='title';
  update public.business_workspaces set team_hierarchy_version=team_hierarchy_version+case when p_explicit then 1 else 0 end,team_hierarchy_manual=p_manual
    where id=p_workspace;
  return true;
end;
$$;

revoke all on function public.invalidate_automatic_title_rank(),
  public.save_team_title_hierarchy(uuid,integer,jsonb,uuid[],boolean,boolean) from public,anon,authenticated;
grant execute on function public.save_team_title_hierarchy(uuid,integer,jsonb,uuid[],boolean,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
