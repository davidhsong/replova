begin;

alter table public.context_sources drop constraint context_sources_provider_check,
  add constraint context_sources_provider_check check (provider in ('drive','gmail','slack','calendar','upload'));

create function public.context_save_upload(w uuid, actor uuid, file_title text, file_text text, file_digest text)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare saved uuid;
begin
  if not context_owner(w,actor) then return null; end if;
  perform 1 from business_workspaces where id=w and status='active' for update;
  if not found or not context_owner(w,actor) then return null; end if;
  if file_title is null or length(btrim(file_title)) not between 1 and 200 or
     file_text is null or length(btrim(file_text)) not between 1 and 180000 or
     file_digest is null or file_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid workspace document';
  end if;
  select id into saved from context_sources where workspace_id=w and provider='upload'
    and account_subject=actor::text and external_id=file_digest;
  if found then return saved; end if;
  if (select count(*) from context_sources where workspace_id=w and provider='upload')>=40 then
    raise exception 'Workspace document limit reached';
  end if;
  insert into context_sources(workspace_id,provider,account_subject,external_id,title,body,revision,digest,status,synced_at)
    values(w,'upload',actor::text,file_digest,file_title,file_text,'1',file_digest,'ready',now())
    returning id into saved;
  return saved;
end $$;

revoke all on function public.context_save_upload(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.context_save_upload(uuid,uuid,text,text,text) to service_role;

commit;
