begin;

alter table public.playbook_people
  add column is_workspace_owner boolean not null default false,
  add column contact_email text not null default '' check (char_length(contact_email)<=254),
  add column contact_phone text not null default '' check (char_length(contact_phone)<=50),
  add column contact_notes text not null default '' check (char_length(contact_notes)<=400),
  add constraint playbook_active_workspace_owner check (not is_workspace_owner or active);
create unique index playbook_one_workspace_owner on public.playbook_people(workspace_id) where is_workspace_owner;

create function public.provision_team_workspace_owner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.playbook_people(workspace_id,display_name,job_title,department,created_by,is_workspace_owner,contact_email)
  select new.id, case when char_length(trim(profile.name))>=2 then left(trim(profile.name),120) else 'Workspace owner' end,
    'Business owner','General Operations',a.auth_user_id,true,left(trim(a.owner_email),254)
  from public.accounts a left join auth.users u on u.id=a.auth_user_id
  cross join lateral (select coalesce(to_jsonb(u)->'raw_user_meta_data'->>'full_name',to_jsonb(u)->'raw_user_meta_data'->>'name') name) profile
  where a.id=new.account_id on conflict do nothing;
  return new;
end;
$$;

insert into public.playbook_people(workspace_id,display_name,job_title,department,created_by,is_workspace_owner,contact_email)
select w.id, case when char_length(trim(profile.name))>=2 then left(trim(profile.name),120) else 'Workspace owner' end,
  'Business owner','General Operations',a.auth_user_id,true,left(trim(a.owner_email),254)
from public.business_workspaces w join public.accounts a on a.id=w.account_id left join auth.users u on u.id=a.auth_user_id
cross join lateral (select coalesce(to_jsonb(u)->'raw_user_meta_data'->>'full_name',to_jsonb(u)->'raw_user_meta_data'->>'name') name) profile
where w.status='active' on conflict do nothing;

create trigger provision_team_workspace_owner after insert or update of status on public.business_workspaces
for each row when (new.status='active') execute function public.provision_team_workspace_owner();

create or replace function public.dashboard_employee_match(p_text text,p_name text,p_short boolean)
returns boolean language sql immutable set search_path='' as $$
 with names as (
   select regexp_replace(lower(p_name),'[^[:alnum:]]+',' ','g') normalized,
          regexp_replace(lower(coalesce(p_text,'')),'[^[:alnum:]]+',' ','g') words
 ), parts as (select trim(normalized) full_name,split_part(trim(normalized),' ',1) first_name,words from names)
 select full_name not in ('','workspace owner') and (
   (strpos(full_name,' ')>0 and strpos(' '||words||' ',' '||full_name||' ')>0)
   or (p_short and char_length(first_name)>=3 and strpos(' '||words||' ',' '||first_name||' ')>0)
 ) from parts
$$;

create function public.save_team_member_contacts(p_workspace uuid,p_actor uuid,p_id uuid,p_name text,p_title text,p_department text,
  p_responsibilities text,p_new_title boolean,p_new_department boolean,p_email text,p_phone text,p_notes text)
returns uuid language plpgsql set search_path='' as $$
declare member_id uuid;
begin
  member_id := public.save_team_member(p_workspace,p_actor,p_id,p_name,p_title,p_department,p_responsibilities,p_new_title,p_new_department);
  update public.playbook_people set contact_email=p_email,contact_phone=p_phone,contact_notes=p_notes
    where workspace_id=p_workspace and id=member_id;
  return member_id;
end;
$$;

revoke all on function public.provision_team_workspace_owner(),
  public.save_team_member_contacts(uuid,uuid,uuid,text,text,text,text,boolean,boolean,text,text,text)
  from anon,authenticated,public;
grant execute on function public.save_team_member_contacts(uuid,uuid,uuid,text,text,text,text,boolean,boolean,text,text,text) to service_role;
notify pgrst, 'reload schema';
commit;
