begin;

create table public.workspace_chat_interests (
  workspace_id uuid primary key references public.business_workspaces(id) on delete cascade,
  observations jsonb not null default '[]'::jsonb
    check (jsonb_typeof(observations)='array' and jsonb_array_length(observations)<=64)
);
alter table public.workspace_chat_interests enable row level security;
revoke all on public.workspace_chat_interests from public,anon,authenticated;
grant select,delete on public.workspace_chat_interests to service_role;

create function public.record_workspace_chat_interest(p_workspace uuid,p_account uuid,p_turn uuid,p_topic text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if p_turn is null or p_topic is null or p_topic not in ('themes','changes','praise','recovery','playbooks','team','devices','measurement','reviews','growth') then return null; end if;
  insert into public.workspace_chat_interests as interests(workspace_id,observations)
    select w.id,jsonb_build_array(jsonb_build_object('turn',p_turn,'topic',p_topic,'at',now()))
    from public.business_workspaces w where w.id=p_workspace and w.account_id=p_account and w.status='active'
    on conflict(workspace_id) do update set observations=(
      select coalesce(jsonb_agg(entry order by (entry->>'at')::timestamptz desc),'[]'::jsonb)
      from (
        select entry from jsonb_array_elements(interests.observations ||
          case when interests.observations @> jsonb_build_array(jsonb_build_object('turn',p_turn)) then '[]'::jsonb
            else excluded.observations end) as observations(entry)
        where (entry->>'at')::timestamptz >= now()-interval '90 days'
        order by (entry->>'at')::timestamptz desc limit 64
      ) as retained
    )
    returning observations into result;
  return result;
end;
$$;

revoke all on function public.record_workspace_chat_interest(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.record_workspace_chat_interest(uuid,uuid,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
