begin;

create table public.corrective_actions (
 id uuid primary key, location_id uuid not null references public.restaurants on delete cascade,
 origin jsonb not null, sources jsonb not null, pattern text, proposal jsonb not null,
 stage text not null default 'Draft' check(stage in ('Draft','Awaiting approval','Changes requested','Rejected','Canceled','Approved','In progress','Blocked','Monitoring','Completed')),
 revision integer not null default 1, task_id uuid references public.playbook_tasks on delete set null,
 started_at timestamptz, completed_at timestamptz, baseline jsonb, outcome jsonb,
 updated_at timestamptz not null default now()
);
create index corrective_location_queue on public.corrective_actions(location_id,stage,updated_at desc);
create table public.corrective_action_events (
 action_id uuid not null references public.corrective_actions on delete cascade, revision integer not null,
 actor uuid not null, operation text not null, stage text not null, note text not null,
 proposal jsonb not null, at timestamptz not null default now(), primary key(action_id,revision)
);
alter table public.corrective_actions enable row level security;
alter table public.corrective_action_events enable row level security;
revoke all on public.corrective_actions,public.corrective_action_events from public,anon,authenticated,service_role;
grant select on public.corrective_actions,public.corrective_action_events to service_role;

create function public.corrective_sample(p_location uuid,p_pattern text,p_start date,p_end date)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('start',p_start,'end',p_end,'matches',coalesce(sum(n) filter(where pattern=p_pattern),0),
 'total',coalesce(sum(n) filter(where pattern=''),0),'pending',coalesce(sum(pending) filter(where pattern=''),0))
 from public.recurring_issue_days(array[p_location],p_start,p_end)
$$;

create function public.corrective_change(p_id uuid,p_location uuid,p_actor uuid,p_expected integer,p_op text,
 p_proposal jsonb default '{}',p_origin jsonb default '{}',p_sources jsonb default '[]',p_note text default '')
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare a corrective_actions; w uuid; z text; s text; pr jsonb; note text:=trim(coalesce(p_note,''));
 person uuid; assignment text; days integer; today date; first_day date; task uuid; result jsonb;
begin
 select l.workspace_id,l.pilot_timezone into strict w,z from restaurants l join business_workspaces b on b.id=l.workspace_id
 join accounts u on u.id=b.account_id where l.id=p_location and l.active and b.status='active' and u.auth_user_id=p_actor;
 today:=(now() at time zone z)::date;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into a from corrective_actions where id=p_id and location_id=p_location for update;
 if p_op='create' and a.id is not null and exists(select 1 from corrective_action_events where action_id=a.id and revision=1 and actor=p_actor) then return a.id; end if;
 if p_op='create' then
   if p_expected<>0 or coalesce(p_origin->>'kind','') not in ('Manual','Recurring issue','Conversation','Investigation','Playbook','Procedure')
    or jsonb_typeof(p_sources)<>'array' then raise exception 'Invalid origin'; end if;
   a.origin:=p_origin; a.sources:=p_sources; a.pattern:=p_origin->>'pattern';
   if a.pattern is not null and a.pattern !~ '^[a-f0-9]{32}$' then raise exception 'Invalid issue'; end if;
 elsif a.id is null or a.revision is distinct from p_expected then raise exception 'Proposal changed'; end if;
 pr:=case when p_op in ('create','edit') then p_proposal else a.proposal end;
 if coalesce(length(trim(pr->>'title')),0) not between 3 and 180 or coalesce(length(trim(pr->>'problem')),0) not between 3 and 1600
 or coalesce(length(trim(pr->>'steps')),0) not between 5 and 2000 or coalesce(length(trim(pr->>'success')),0) not between 3 and 800
 or coalesce(length(trim(pr->>'impact')),0) not between 3 and 800 or coalesce(pr->>'method','') not in ('Human task','Create internal task','Recommendation')
 or coalesce(pr->>'priority','') not in ('Low','Normal','High') or coalesce(pr->>'days','') !~ '^[0-9]{1,2}$'
 or (pr->>'days')::integer not between 7 and 90 or length(note)>1200 then raise exception 'Invalid proposal'; end if;
 days:=(pr->>'days')::integer;
 person:=nullif(pr->>'person','')::uuid;
 if person is null and p_op in ('create','edit','start') then
   select id into person from playbook_people where workspace_id=w and is_workspace_owner and active;
 end if;
 if nullif(pr->>'due','') is not null then perform (pr->>'due')::date; end if;
 if p_op in ('create','edit','approve','start') and person is not null then
   select display_name into assignment from playbook_people where id=person and workspace_id=w and active;
   if assignment is null then
     if p_op='start' then note:='The assigned person is no longer active. Revise the assignment.'; s:='Blocked';
     else raise exception 'Assignee unavailable'; end if;
   end if;
 end if;
 if p_op in ('create','edit') then pr:=pr||jsonb_build_object('assignee',coalesce(assignment,'Workspace owner'),'person',coalesce(person::text,'')); end if;
 if p_op='create' then
   insert into corrective_actions(id,location_id,origin,sources,pattern,proposal) values(p_id,p_location,a.origin,a.sources,a.pattern,pr);
   s:='Draft';
 elsif p_op='edit' and a.started_at is null and a.stage in ('Draft','Changes requested','Awaiting approval','Approved','Blocked') then s:='Draft';
 elsif p_op='submit' and a.stage in ('Draft','Changes requested') then s:='Awaiting approval';
 elsif p_op='approve' and a.stage='Awaiting approval' then s:='Approved';
 elsif p_op in ('reject','request changes') and a.stage='Awaiting approval' and length(note)>=3 then
   s:=case p_op when 'reject' then 'Rejected' else 'Changes requested' end;
 elsif p_op='cancel' and a.started_at is null and a.stage in ('Draft','Changes requested','Awaiting approval','Approved','Blocked') then s:='Canceled';
 elsif p_op='start' and a.stage='Approved' then
   if person is null and pr->>'method'='Create internal task' then
     s:='Blocked'; note:='Choose an active directory assignee before creating the task.';
   end if;
   if s is null and exists(select 1 from jsonb_array_elements(a.sources) k where
     coalesce((k->>'conflict')::boolean,false) or
     (k->>'kind'='Procedure' and not exists(select from playbook_procedures p where p.id=(k->>'sourceId')::uuid and p.workspace_id=w and p.status='active' and p.current_version=(k->>'version')::int)) or
     (k->>'kind'='Knowledge' and not exists(select from operating_knowledge_current k2 where k2.source_id=(k->>'sourceId')::uuid and k2.workspace_id=w and (k2.location_id is null or k2.location_id=p_location) and k2.version=(k->>'version')::int and k2.status='Approved' and k2.effective<=today and (k2.expires is null or k2.expires>=today)) )) then
     s:='Blocked'; note:='Source guidance changed or conflicts. Create a revised proposal from current sources.';
   end if;
   if s is null then
     s:='In progress';
     if pr->>'method'='Create internal task' then
      begin
       insert into playbook_tasks(workspace_id,title,description,person_id,priority,due_date,created_by,updated_by)
        values(w,pr->>'title',pr->>'steps',person,case pr->>'priority' when 'High' then 'high' when 'Low' then 'low' else 'medium' end,
        nullif(pr->>'due','')::date,p_actor,p_actor) returning id into task;
       note:='Internal task created. Human completion is pending.';
      exception when integrity_constraint_violation then
       s:='Blocked'; note:='The task directory rejected this assignment. Review the proposal before trying again.';
      end;
     end if;
     if s='In progress' then
       a.started_at:=now();
       if a.pattern is not null then a.baseline:=corrective_sample(p_location,a.pattern,today-days,today-1); end if;
     end if;
   end if;
 elsif p_op='block' and a.stage='In progress' and length(note)>=3 then s:='Blocked';
 elsif p_op='resume' and a.stage='Blocked' and a.started_at is not null and length(note)>=3 then s:='In progress';
 elsif p_op='complete' and a.stage='In progress' and length(note)>=3 then
   if pr->>'method'='Create internal task' and not exists(select from playbook_tasks where id=a.task_id and workspace_id=w and status='done') then raise exception 'Task still open'; end if;
   if pr->>'method'='Create internal task' and not exists(select from playbook_tasks t where t.id=a.task_id
     and t.title=pr->>'title' and t.description=pr->>'steps' and t.person_id is not distinct from person
     and t.due_date is not distinct from nullif(pr->>'due','')::date
     and t.priority=case pr->>'priority' when 'High' then 'high' when 'Low' then 'low' else 'medium' end) then
     s:='Blocked'; note:='The task differs from its approved assignment. Restore the approved task or review a replacement proposal.';
   else
     a.completed_at:=now(); s:=case when a.pattern is null then 'Completed' else 'Monitoring' end;
   end if;
 elsif p_op='review outcome' and a.stage='Monitoring' and length(note)>=3 then
   first_day:=(a.completed_at at time zone z)::date+1;
   if today<first_day+days then raise exception 'Monitoring window open'; end if;
   result:=corrective_sample(p_location,a.pattern,first_day,first_day+days-1); s:='Completed';
 else raise exception 'Change unavailable'; end if;

 if p_op<>'create' then
  update corrective_actions set stage=s,revision=revision+1,proposal=pr,task_id=coalesce(task,task_id),
   started_at=a.started_at,completed_at=a.completed_at,baseline=a.baseline,outcome=coalesce(result,outcome),updated_at=now() where id=p_id;
 end if;
 insert into corrective_action_events(action_id,revision,actor,operation,stage,note,proposal)
 values(p_id,coalesce(a.revision,0)+1,p_actor,p_op,s,note,pr);
 return p_id;
end $$;
revoke all on function public.corrective_change(uuid,uuid,uuid,integer,text,jsonb,jsonb,jsonb,text),public.corrective_sample(uuid,text,date,date) from public,anon,authenticated;
grant execute on function public.corrective_change(uuid,uuid,uuid,integer,text,jsonb,jsonb,jsonb,text),public.corrective_sample(uuid,text,date,date) to service_role;
commit;
