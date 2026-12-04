begin;

alter table public.corrective_action_events add column executor text not null default 'owner'
 check(executor in ('owner','workflow'));
alter table public.corrective_action_events alter column executor set default
 case when current_setting('replova.workflow_execution',true)='on' then 'workflow' else 'owner' end;
alter table public.corrective_action_events alter column at set default clock_timestamp();

-- Scheduling state is mutable. Grants, trigger receipts and decisions are append-only.
create table public.workflow_rules (
 id uuid primary key, location_id uuid not null references public.restaurants on delete cascade,
 pattern text not null check(pattern ~ '^[0-9a-f]{32}$'), issue_title text not null,
 version int not null, enabled boolean not null, due_at timestamptz, checked_at timestamptz,
 result text not null default 'Ready to check', failures int not null default 0,
 unique(location_id,pattern)
);
create index workflow_due on public.workflow_rules(due_at,id) where enabled and due_at is not null;
create table public.workflow_versions (
 rule_id uuid references public.workflow_rules on delete cascade, version int not null,
 actor uuid not null, at timestamptz not null default clock_timestamp(),
 enabled boolean not null, procedure_id uuid not null, procedure_version int not null,
 minimum int not null check(minimum between 2 and 20),
 approval text not null check(approval in ('Each run','Standing grant')), proposal jsonb not null,
 primary key(rule_id,version)
);
create table public.workflow_runs (
 id uuid primary key references public.corrective_actions on delete cascade,
 rule_id uuid not null, version int not null, at timestamptz not null default clock_timestamp(),
 start_day date not null, end_day date not null, policies jsonb not null,
 foreign key(rule_id,version) references public.workflow_versions on delete cascade,
 unique(rule_id,id)
);
create index workflow_run_history on public.workflow_runs(rule_id,at desc);
create table public.workflow_inputs (
 rule_id uuid not null, feedback_id uuid not null, run_id uuid not null,
 primary key(rule_id,feedback_id), foreign key(rule_id,run_id) references public.workflow_runs(rule_id,id) on delete cascade
);
create index workflow_run_inputs on public.workflow_inputs(run_id);
create table public.workflow_events (
 id bigint generated always as identity primary key, rule_id uuid not null, version int not null,
 run_id uuid references public.workflow_runs on delete cascade, at timestamptz not null default clock_timestamp(),
 step text not null, detail text not null, foreign key(rule_id,version) references public.workflow_versions on delete cascade
);
create index workflow_event_history on public.workflow_events(rule_id,id desc);
alter table public.workflow_rules enable row level security;
alter table public.workflow_versions enable row level security;
alter table public.workflow_runs enable row level security;
alter table public.workflow_inputs enable row level security;
alter table public.workflow_events enable row level security;
revoke all on public.workflow_rules,public.workflow_versions,public.workflow_runs,public.workflow_inputs,public.workflow_events from public,anon,authenticated,service_role;
grant select on public.workflow_rules,public.workflow_versions,public.workflow_runs,public.workflow_inputs,public.workflow_events to service_role;

create function replova_private.workflow_owner(p_site uuid,p_actor uuid) returns uuid
language plpgsql set search_path='' as $$
declare w uuid;
begin
 select l.workspace_id into w from public.restaurants l join public.business_workspaces b on b.id=l.workspace_id
 join public.accounts a on a.id=b.account_id and a.owner_email=l.owner_email
 where l.id=p_site and l.active and b.status='active' and a.auth_user_id=p_actor for share of l,b,a;
 if not found then raise exception 'Workspace access unavailable'; end if;
 return w;
end $$;

-- Lock the same records edited by the playbook and team editors before deriving a tool input.
create function replova_private.workflow_template(w uuid,site uuid,book uuid,ver int,pattern text)
returns jsonb language plpgsql set search_path='' as $$
declare p public.playbook_library; assignee uuid; instructions text;
begin
 perform 1 from public.playbook_procedures where workspace_id=w and id=book for share;
 select * into p from public.playbook_library where workspace_id=w and id=book and current_version=ver and status='active'
 and approved_by is not null and (playbook_library.site is null or playbook_library.site=$2)
 and (basis is null or (basis->>'pattern'=$5 and basis->>'site'=$2::text))
 and operating->>'method'='Create internal task' and nullif(trim(operating->>'conflict'),'') is null
 and operating - array['site','trigger','requirements','method','restrictions','conflict'] = '{}'::jsonb
 and not exists(select from jsonb_each(operating) field where jsonb_typeof(field.value) not in ('string','null'));
 if not found then raise exception 'Approved playbook requires review'; end if;
 select id into assignee from public.playbook_people where workspace_id=w and active and
 (id=p.assigned_person_id or (p.assigned_person_id is null and is_workspace_owner)) for share;
 if not found then raise exception 'Task assignee unavailable'; end if;
 select string_agg(value,E'\n' order by n) into instructions from jsonb_array_elements_text(p.steps) with ordinality s(value,n);
 if coalesce(length(trim(instructions)),0) not between 5 and 2000 or length(trim(p.title)) not between 3 and 180
    or (nullif(trim(p.objective),'') is not null and length(trim(p.objective)) not between 3 and 800)
 then raise exception 'Task instructions exceed supported limits'; end if;
 return jsonb_build_object('title',p.title,'steps',instructions,'method','Create internal task','person',assignee,
 'priority','Normal','due','','days',14,'success','Compare the share of submissions reporting this issue in the monitoring window.',
 'impact',coalesce(nullif(trim(p.objective),''),'Carry out the approved procedure and monitor repeat reports.'));
end $$;

-- Policy text is untrusted. Any current policy or free-text condition requires individual review.
create function replova_private.workflow_policies(w uuid,site uuid,day date) returns jsonb
language sql stable set search_path='' as $$
 with eligible as materialized (select * from public.operating_knowledge_current where workspace_id=w
 and (location_id is null or location_id=site) and status='Approved' and effective<=day and (expires is null or expires>=day)
 and category in ('Policy','Operational guardrail'))
 select coalesce(jsonb_agg(jsonb_build_object('kind','Knowledge','sourceId',k.source_id,'version',k.version,'label',k.title,
 'detail','','href','/dashboard/knowledge/'||k.source_id||'?version='||k.version,'conflict',exists(
 select from eligible x where x.source_id<>k.source_id and x.topic=k.topic and x.body<>k.body)) order by k.source_id),'[]')
 from eligible k
$$;

create function public.configure_workflow(p_id uuid,p_site uuid,p_actor uuid,p_expected int,p_operation text,
 p_pattern text,p_book uuid,p_book_version int,p_minimum int,p_approval text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare w uuid; r workflow_rules; v workflow_versions; proposal jsonb; label text; today date; pending corrective_actions;
begin
 w:=replova_private.workflow_owner(p_site,p_actor);
 select (now() at time zone pilot_timezone)::date into today from restaurants where id=p_site;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,1));
 select * into r from workflow_rules where id=p_id and location_id=p_site for update;
 if coalesce(r.version,0) is distinct from p_expected or p_id is null then raise exception 'Workflow revision changed'; end if;
 if r.id is not null then
   for pending in select a.* from workflow_runs b join corrective_actions a on a.id=b.id where b.rule_id=r.id and
      a.started_at is null and a.stage in ('Draft','Changes requested','Awaiting approval','Approved','Blocked')
   loop
     perform corrective_change(pending.id,p_site,p_actor,pending.revision,'cancel','{}','{}','[]','Owner replaced or paused the workflow grant.');
   end loop;
 end if;
 if p_operation='pause' and r.enabled then
   select * into strict v from workflow_versions where rule_id=p_id and version=r.version;
   insert into workflow_versions(rule_id,version,actor,enabled,procedure_id,procedure_version,minimum,approval,proposal)
   values(p_id,r.version+1,p_actor,false,v.procedure_id,v.procedure_version,v.minimum,v.approval,v.proposal);
   update workflow_rules set version=version+1,enabled=false,due_at=null,result='Paused by owner' where id=p_id;
   return p_id;
 end if;
 if p_operation is distinct from 'activate' or p_minimum is null or p_minimum not between 2 and 20 or
    p_approval is null or p_approval not in ('Each run','Standing grant') or
    p_pattern is null or p_pattern !~ '^[0-9a-f]{32}$' or (r.id is not null and r.pattern<>p_pattern) then raise exception 'Invalid workflow definition'; end if;
 proposal:=replova_private.workflow_template(w,p_site,p_book,p_book_version,p_pattern);
 if p_approval='Standing grant' and (replova_private.workflow_policies(w,p_site,today)<>'[]'::jsonb or exists(
    select from playbook_library where id=p_book and concat_ws('',operating->>'trigger',operating->>'restrictions',operating->>'requirements')<>'')) then
    raise exception 'Individual approval required by operating context'; end if;
 if r.id is null then
   select coalesce(min(public.recurring_experience(o.category,o.passage)),initcap(replace(min(o.category),'-',' '))||' reports') into label
   from recurring_observations(array[p_site],today-13,today) o where o.pattern=p_pattern having count(*)>=2;
   if label is null then raise exception 'Recurring issue unavailable'; end if;
   insert into workflow_rules(id,location_id,pattern,issue_title,version,enabled,due_at) values(p_id,p_site,p_pattern,label,1,true,now());
 else
   update workflow_rules set version=version+1,enabled=true,due_at=now(),failures=0,result='Ready to check' where id=p_id;
 end if;
 insert into workflow_versions(rule_id,version,actor,enabled,procedure_id,procedure_version,minimum,approval,proposal)
 values(p_id,p_expected+1,p_actor,true,p_book,p_book_version,p_minimum,p_approval,proposal);
 return p_id;
end $$;

-- Also runs when a user uses the ordinary corrective-action approval or start control.
create function replova_private.validate_workflow_action() returns trigger language plpgsql
security definer set search_path=public,pg_temp as $$
declare run workflow_runs; r workflow_rules; v workflow_versions; w uuid; day date; policies jsonb; template jsonb;
begin
 if new.stage not in ('Approved','In progress') or new.stage=old.stage or old.started_at is not null then return new; end if;
 select * into run from workflow_runs where id=new.id;
 if not found then return new; end if;
 select * into strict r from workflow_rules where id=run.rule_id for share;
 select * into strict v from workflow_versions where rule_id=r.id and version=run.version;
 if not r.enabled or r.version<>run.version or new.location_id<>r.location_id then raise exception 'Workflow grant changed'; end if;
 w:=replova_private.workflow_owner(r.location_id,v.actor);
 template:=replova_private.workflow_template(w,r.location_id,v.procedure_id,v.procedure_version,r.pattern);
 if template<>v.proposal or not new.proposal @> (template||jsonb_build_object('problem',r.issue_title))
 then raise exception 'Workflow task differs from grant'; end if;
 lock table operating_knowledge_versions in share mode;
 select (now() at time zone pilot_timezone)::date into day from restaurants where id=r.location_id;
 policies:=replova_private.workflow_policies(w,r.location_id,day);
 if run.policies<>policies or exists(select from jsonb_array_elements(policies) s where (s->>'conflict')::boolean)
    or (v.approval='Standing grant' and policies<>'[]'::jsonb) then raise exception 'Workflow policy review required'; end if;
 perform f.id from tap_feedback f join workflow_inputs i on i.feedback_id=f.id where i.run_id=run.id for share of f;
 if (select count(*) from recurring_observations(array[r.location_id],run.start_day,run.end_day) o
    join workflow_inputs i on i.feedback_id=o.id and i.run_id=run.id where o.pattern=r.pattern)<v.minimum then raise exception 'Workflow evidence changed'; end if;
 return new;
end $$;
create trigger validate_workflow_authority before update of stage on public.corrective_actions
for each row execute function replova_private.validate_workflow_action();

-- A single bounded tick uses the existing corrective transition function as the only internal write tool.
create function public.advance_workflow(p_rule uuid default null,p_actor uuid default null,p_expected int default null)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare r workflow_rules; v workflow_versions; a corrective_actions; w uuid; day date; inputs uuid[];
 run uuid; template jsonb; sources jsonb; policies jsonb; msg text; outcome text; transient boolean:=false;
 matched_at timestamptz; context_at timestamptz;
begin
 if p_rule is null and p_actor is null and p_expected is null then
   select * into r from workflow_rules where enabled and due_at<=now() order by due_at,id limit 1 for update skip locked;
   if not found then return 'Idle'; end if;
 elsif p_rule is not null and p_actor is not null then
   select * into r from workflow_rules where id=p_rule for update;
   if not found then raise exception 'Workflow unavailable'; end if;
   perform replova_private.workflow_owner(r.location_id,p_actor);
   if not r.enabled or r.version is distinct from p_expected then raise exception 'Workflow grant changed'; end if;
   if r.due_at is null then raise exception 'Review workflow before retry'; end if;
   if r.failures>0 and r.due_at>now() then return 'Retry scheduled'; end if;
 else raise exception 'Invalid workflow trigger'; end if;
 select * into strict v from workflow_versions where rule_id=r.id and version=r.version;
 begin
   perform set_config('replova.workflow_execution','on',true);
   w:=replova_private.workflow_owner(r.location_id,v.actor);
   template:=replova_private.workflow_template(w,r.location_id,v.procedure_id,v.procedure_version,r.pattern);
   if template<>v.proposal then raise exception 'Workflow task differs from grant'; end if;
   select (now() at time zone pilot_timezone)::date into day from restaurants where id=r.location_id;
   select ca.* into a from workflow_runs b join corrective_actions ca on ca.id=b.id where b.rule_id=r.id
     and ca.stage not in ('Canceled','Completed','Rejected') order by b.at limit 1;
   if a.id is not null then
     if a.stage='Approved' then
       perform corrective_change(a.id,r.location_id,v.actor,a.revision,'start','{}','{}','[]','Scheduler executed the approved task request.');
       select stage into outcome from corrective_actions where id=a.id;
     else outcome:=a.stage; end if;
   else
     select array_agg(t.id order by t.at,t.id) into inputs from (select o.id,o.at from recurring_observations(array[r.location_id],day-13,day) o
       where o.pattern=r.pattern and not exists(select from workflow_inputs i where i.rule_id=r.id and i.feedback_id=o.id)
       order by o.at,o.id limit v.minimum) t;
     if coalesce(cardinality(inputs),0)<v.minimum then outcome:='Waiting for matching feedback';
     else
       matched_at:=clock_timestamp();
       policies:=replova_private.workflow_policies(w,r.location_id,day);
       if exists(select from jsonb_array_elements(policies) s where (s->>'conflict')::boolean) or
         (v.approval='Standing grant' and policies<>'[]'::jsonb) then raise exception 'Workflow policy review required'; end if;
       select jsonb_agg(jsonb_build_object('kind','Feedback','sourceId',f,'label','Original submission','detail','',
         'href','/dashboard/feedback?location='||r.location_id||'&entry='||f)) into sources from unnest(inputs) f;
       sources:=sources||policies||jsonb_build_array(jsonb_build_object('kind','Procedure','sourceId',v.procedure_id,'version',v.procedure_version,
          'label',template->>'title','detail','','href','/dashboard/knowledge/procedure?procedure='||v.procedure_id||'&version='||v.procedure_version));
       context_at:=clock_timestamp();
       run:=gen_random_uuid();
       perform corrective_change(run,r.location_id,v.actor,0,'create',template||jsonb_build_object('problem',r.issue_title),
         jsonb_build_object('kind','Recurring issue','workflow',r.id,'workflowVersion',v.version,'label',r.issue_title,'pattern',r.pattern,
           'procedure',v.procedure_id,'start',day-13,'end',day,'href','/dashboard/workflows?location='||r.location_id||'&run='||run),sources,
           'Workflow prepared a proposal from verified observations and an approved playbook.');
       insert into workflow_runs(id,rule_id,version,start_day,end_day,policies) values(run,r.id,r.version,day-13,day,policies);
       insert into workflow_inputs select r.id,f,run from unnest(inputs) f;
       insert into workflow_events(rule_id,version,run_id,at,step,detail) values(r.id,r.version,run,matched_at,'Threshold verified',
          cardinality(inputs)||' distinct first-party submissions matched the configured experience.'),
         (r.id,r.version,run,context_at,'Context retrieved','Checked current procedure, applicable policies, location and responsible person.');
       perform corrective_change(run,r.location_id,v.actor,1,'submit','{}','{}','[]','Submitted by workflow.');
       outcome:='Awaiting approval';
       if v.approval='Standing grant' then
         perform corrective_change(run,r.location_id,v.actor,2,'approve','{}','{}','[]','Authorized by standing workflow grant v'||v.version||'.');
         perform corrective_change(run,r.location_id,v.actor,3,'start','{}','{}','[]','Scheduler executed the standing grant.');
         select stage into outcome from corrective_actions where id=run;
       end if;
     end if;
   end if;
   perform set_config('replova.workflow_execution','off',true);
 exception when query_canceled or others then
   get stacked diagnostics msg=message_text;
   transient:=msg='Proposal changed' or sqlstate in ('40001','40P01','55P03','57014','53300','08006');
   if msg not in ('Approved playbook requires review','Task assignee unavailable','Task instructions exceed supported limits',
      'Workflow task differs from grant','Workspace access unavailable','Workflow grant changed','Workflow policy review required',
      'Workflow evidence changed','Playbook review required','Proposal changed') then msg:='Workflow step could not be committed'; end if;
   insert into workflow_events(rule_id,version,run_id,step,detail) values(r.id,r.version,a.id,
      case when transient and r.failures<2 then 'Retry scheduled' else 'Blocked' end,msg);
 end;
 update workflow_rules set checked_at=clock_timestamp(),result=coalesce(msg,outcome),
   failures=case when msg is null then 0 else r.failures+1 end,
   due_at=case when msg is null then now()+interval '5 minutes' when transient and r.failures<2 then now()+(r.failures+1)*interval '2 minutes' end
 where id=r.id;
 return coalesce(msg,outcome);
end $$;

create view public.workflow_directory with(security_invoker=true) as
 select r.*,v.actor,v.procedure_id,v.procedure_version,v.minimum,v.approval,v.proposal->>'title' title,
   h.id last_run,h.at last_run_at,h.stage last_stage
 from public.workflow_rules r join public.workflow_versions v on v.rule_id=r.id and v.version=r.version
 left join lateral (select b.id,b.at,a.stage from public.workflow_runs b join public.corrective_actions a on a.id=b.id
   where b.rule_id=r.id order by b.at desc limit 1) h on true;
revoke all on public.workflow_directory from public,anon,authenticated;
grant select on public.workflow_directory to service_role;
revoke all on function replova_private.workflow_owner(uuid,uuid),replova_private.workflow_template(uuid,uuid,uuid,int,text),
 replova_private.workflow_policies(uuid,uuid,date),replova_private.validate_workflow_action() from public,anon,authenticated;
revoke all on function public.configure_workflow(uuid,uuid,uuid,int,text,text,uuid,int,int,text),public.advance_workflow(uuid,uuid,int) from public,anon,authenticated;
grant execute on function public.configure_workflow(uuid,uuid,uuid,int,text,text,uuid,int,int,text),public.advance_workflow(uuid,uuid,int) to service_role;
notify pgrst,'reload schema';
commit;
