begin;

create table public.dashboard_deleted_chats (
  workspace_id uuid not null references public.business_workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  location_key text not null,
  thread text not null,
  primary key (workspace_id, user_id, location_key, thread)
);
alter table public.dashboard_deleted_chats enable row level security;
revoke all on public.dashboard_deleted_chats from public, anon, authenticated;
grant select, insert on public.dashboard_deleted_chats to service_role;

create function public.dashboard_reject_deleted_chat() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare
  scope_key text := coalesce(new.location_id::text,'all');
  thread_key text := lower(coalesce(nullif(new.message->>'thread',''),'original'));
begin
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':',new.workspace_id,new.user_id,scope_key,thread_key),0));
  if exists(select 1 from dashboard_deleted_chats d where d.workspace_id=new.workspace_id
    and d.user_id=new.user_id and d.location_key=scope_key and d.thread=thread_key) then
    raise exception 'This chat was deleted.' using errcode='23514';
  end if;
  return new;
end $$;

create trigger dashboard_reject_deleted_chat before insert on public.dashboard_chat_messages
for each row execute function public.dashboard_reject_deleted_chat();

create function public.dashboard_delete_chat(w uuid,actor uuid,site uuid,chat text) returns boolean
language plpgsql set search_path=public,pg_temp as $$
declare
  scope_key text := coalesce(site::text,'all');
  thread_key text := lower(chat);
begin
  if not context_owner(w,actor) or chat is null or
    (thread_key <> 'original' and thread_key !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') or
    (site is not null and not exists(select 1 from restaurants r where r.id=site and r.workspace_id=w and r.active))
  then return false; end if;

  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':',w,actor,scope_key,thread_key),0));
  insert into dashboard_deleted_chats values(w,actor,scope_key,thread_key) on conflict do nothing;
  delete from dashboard_chat_messages m where m.workspace_id=w and m.user_id=actor
    and m.location_id is not distinct from site
    and lower(coalesce(nullif(m.message->>'thread',''),'original'))=thread_key;
  if thread_key <> 'original' then
    delete from assistant_conversations c where c.workspace_id=w and c.user_id=actor
      and c.location_id is not distinct from site and c.id=thread_key::uuid;
  end if;
  return true;
end $$;

revoke all on function public.dashboard_reject_deleted_chat(),public.dashboard_delete_chat(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.dashboard_reject_deleted_chat(),public.dashboard_delete_chat(uuid,uuid,uuid,text) to service_role;

commit;
