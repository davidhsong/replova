begin;

-- Keep operational rules in the same immutable snapshot as the approved steps.
create function public.playbook_keep_operating_rules() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare previous jsonb; snap jsonb; rules jsonb; site uuid;
begin
 if tg_table_name='playbook_versions' then
   snap:=new.snapshot;
   select snapshot into previous from playbook_versions where procedure_id=new.procedure_id and version_number=new.version_number-1;
 else
   snap:=new.proposed_snapshot;
   if tg_op='UPDATE' then previous:=old.proposed_snapshot; end if;
 end if;
 if not snap ? 'operating' and previous ? 'operating' then snap:=snap||jsonb_build_object('operating',previous->'operating'); end if;
 if previous ? 'basis' then snap:=snap||jsonb_build_object('basis',previous->'basis'); end if;
 rules:=snap->'operating';
 if rules is not null then
   site:=nullif(rules->>'site','')::uuid;
   if jsonb_typeof(rules)<>'object' or length(rules::text)>6000 or
      coalesce(rules->>'method','') not in ('Any supported method','Recommendation','Human task','Create internal task') or
      (site is not null and not exists(select from restaurants where id=site and workspace_id=new.workspace_id)) then raise exception 'Invalid operating rules'; end if;
 end if;
 if tg_table_name='playbook_versions' then new.snapshot:=snap; else new.proposed_snapshot:=snap; end if;
 return new;
end $$;
create trigger playbook_version_operating before insert on public.playbook_versions for each row execute function public.playbook_keep_operating_rules();
create trigger playbook_proposal_operating before insert or update of proposed_snapshot on public.playbook_change_proposals for each row execute function public.playbook_keep_operating_rules();

create view public.playbook_library with(security_invoker=true) as
 select p.*,v.approved_by,v.snapshot->'operating' operating,v.snapshot->'basis' basis,
 nullif(v.snapshot->'operating'->>'site','')::uuid site,
 v.snapshot->'operating'->>'trigger' trigger_text,
 coalesce(person.display_name,role.name,'Workspace owner') owner_name,role.name role_name
 from public.playbook_procedures p join public.playbook_versions v on v.procedure_id=p.id and v.version_number=p.current_version
 left join public.playbook_people person on person.id=p.assigned_person_id and person.workspace_id=p.workspace_id
 left join public.playbook_roles role on role.id=p.responsible_role_id and role.workspace_id=p.workspace_id;
revoke all on public.playbook_library from public,anon,authenticated;
grant select on public.playbook_library to service_role;

create function public.playbook_check_action_method() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.stage in ('Approved','In progress') and old.stage is distinct from new.stage and exists(
   select from jsonb_array_elements(new.sources) s left join playbook_library p
    on p.id::text=s->>'sourceId' and p.workspace_id=(select workspace_id from restaurants where id=new.location_id)
   where s->>'kind'='Procedure' and (p.id is null or p.status<>'active' or p.approved_by is null or
    p.current_version is distinct from (s->>'version')::int or (p.site is not null and p.site<>new.location_id)
    or nullif(trim(p.operating->>'conflict'),'') is not null or
    coalesce(p.operating->>'method','Any supported method') not in ('Any supported method',new.proposal->>'method'))
 ) then raise exception 'Playbook review required'; end if;
 return new;
end $$;
create trigger corrective_playbook_method before update of stage on public.corrective_actions for each row execute function public.playbook_check_action_method();
revoke all on function public.playbook_keep_operating_rules(),public.playbook_check_action_method() from public,anon,authenticated;

create function public.playbook_usage(p_workspace uuid,p_actor uuid,p_procedure uuid)
returns table(kind text,record_id uuid,title text,version int,used_at timestamptz,detail text,href text)
language sql stable set search_path='' as $$
 with owner as (select w.id from public.business_workspaces w join public.accounts a on a.id=w.account_id
   where w.id=p_workspace and w.status='active' and a.auth_user_id=p_actor),
 sites as (select l.id from public.restaurants l join owner on l.workspace_id=owner.id where l.active),
 needle as (select jsonb_build_array(jsonb_build_object('kind','Procedure','sourceId',p_procedure::text)) ref)
 select 'Corrective action',a.id,a.proposal->>'title',(s->>'version')::int,e.at,
   concat_ws(' · ',a.origin->>'label',a.stage,latest.note),'/dashboard/corrective-actions?id='||a.id||'&location='||a.location_id
 from public.corrective_actions a join sites on sites.id=a.location_id cross join needle
 join lateral jsonb_array_elements(a.sources) s on s->>'kind'='Procedure' and s->>'sourceId'=p_procedure::text
 join public.corrective_action_events e on e.action_id=a.id and e.revision=1
 join public.corrective_action_events latest on latest.action_id=a.id and latest.revision=a.revision where a.sources @> needle.ref
 union all
 select 'Investigation',t.id,c.title,(s->>'version')::int,t.created_at,
   coalesce(c.issue_title,t.question)||' · '||t.status,'/dashboard/assistant?conversation='||c.id
 from public.assistant_turns t join public.assistant_conversations c on c.id=t.conversation_id join owner on c.workspace_id=owner.id
 cross join needle join lateral jsonb_array_elements(t.evidence->'sources') s on s->>'kind'='Procedure' and s->>'sourceId'=p_procedure::text
 where c.user_id=p_actor and not c.archived and c.location_ids <@ array(select id from sites) and t.evidence->'sources' @> needle.ref
 union all
 select 'Workflow',b.id,b.theme,(s->>'version')::int,coalesce((b.dashboard_plan->>'knowledgeCapturedAt')::timestamptz,b.created_at),
   coalesce(b.state->>'nextAction',b.state->>'stage','Open activity record'),'/dashboard/playbooks/'||b.id
 from public.issue_playbooks b join sites on sites.id=b.location_id cross join needle
 join lateral jsonb_array_elements(b.dashboard_plan->'knowledge') s on s->>'kind'='Procedure' and s->>'sourceId'=p_procedure::text
 where not b.is_test and b.archived_at is null and b.dashboard_plan->'knowledge' @> needle.ref;
$$;
revoke all on function public.playbook_usage(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.playbook_usage(uuid,uuid,uuid) to service_role;
commit;
