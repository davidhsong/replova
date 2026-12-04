begin;

-- Resolve canonical records under the verified owner's current scope. Nothing is copied or persisted.
create function public.inspect_evidence(p_workspace uuid, p_actor uuid, p_refs jsonb)
returns table(slot int, title text, body text, site uuid, stamp timestamptz, metadata jsonb, original text)
language plpgsql stable set search_path=public,pg_temp as $$
declare
  sites uuid[]; owner_email_address text; owner_plan text; item jsonb; k text; ident text; ver int; n int:=0;
  uid uuid; loc uuid; first_day date; last_day date; totals jsonb;
begin
  select a.owner_email,a.plan into owner_email_address,owner_plan from business_workspaces w join accounts a on a.id=w.account_id
    where w.id=p_workspace and w.status='active' and a.auth_user_id=p_actor;
  if not found or jsonb_typeof(p_refs)<>'array' or jsonb_array_length(p_refs)>100 then return; end if;
  select coalesce(array_agg(l.id),'{}') into sites from restaurants l where l.workspace_id=p_workspace and l.active and l.owner_email=owner_email_address;
  for item in select value from jsonb_array_elements(p_refs) loop
    n:=n+1; k:=item->>'type'; ident:=item->>'id'; ver:=null; loc:=null;
    if k not in ('issue','metric','issue-event') then
      begin uid:=ident::uuid; exception when invalid_text_representation then continue; end;
    end if;
    if item ? 'workspace' and item->>'workspace' is distinct from p_workspace::text then continue; end if;
    if item ? 'version' then
      if item->>'version' !~ '^[0-9]{1,9}$' then continue; end if;
      ver:=(item->>'version')::int;
    end if;
    if item ? 'location' and item->>'location'<>'all' then
      select x into loc from unnest(sites) x where x::text=item->>'location';
      if loc is null then continue; end if;
    end if;
    if k='feedback' then
      return query select n,'Customer feedback'::text,f.comment,f.location_id,f.created_at,
        jsonb_build_object('Rating',f.rating||'/5','Source',case when f.source='yelp' then 'Imported review' else 'First-party submission' end,'Submission date',coalesce(f.original_review_date::text,f.created_at::text)),
        '/dashboard/feedback?range=all&entry='||f.id||'&location='||f.location_id
        from tap_feedback f where f.id=uid and f.location_id=any(sites) and (loc is null or loc=f.location_id) and not f.is_test;
    elsif k='review' then
      return query select n,'Customer review'::text,coalesce(r.review_text,''),r.restaurant_id,to_timestamp(r.review_timestamp/1000.0),
        jsonb_build_object('Rating',r.rating||'/5','Source','Review center'),'/dashboard/reviews/'||r.id from reviews r
        where r.id=uid and r.restaurant_id=any(sites) and (loc is null or loc=r.restaurant_id);
    elsif k='knowledge' then
      return query select n,v.title,v.body,v.location_id,v.updated_at,
        jsonb_build_object('Version',v.version,'Approval',v.status,'Effective date',v.effective,'Current version',c.version,'Current approval',c.status,
        'Expires',v.expires,'Conflicting current guidance',exists(select from operating_knowledge_current x where x.workspace_id=p_workspace and x.status='Approved' and c.status='Approved' and x.topic=c.topic and x.body<>c.body and x.source_id<>c.source_id and x.effective<=current_date and (x.expires is null or x.expires>=current_date) and (x.location_id is null or (x.location_id=any(sites) and (c.location_id is null or x.location_id=c.location_id))))),
        '/dashboard/knowledge/'||v.source_id||'?version='||v.version
        from operating_knowledge_versions v join operating_knowledge_current c using(workspace_id,source_id)
        where v.workspace_id=p_workspace and v.source_id=uid and v.version=ver and (v.location_id is null or v.location_id=any(sites)) and (c.location_id is null or c.location_id=any(sites))
        and (loc is null or v.location_id is null or loc=v.location_id);
    elsif k='procedure' then
      return query select n,v.snapshot->>'title',concat_ws(E'\n',v.snapshot->>'description',v.snapshot->>'objective',
        (select string_agg(value,E'\n' order by ord) from jsonb_array_elements_text(v.snapshot->'steps') with ordinality s(value,ord)),
        v.snapshot#>>'{operating,requirements}',v.snapshot#>>'{operating,restrictions}'),nullif(v.snapshot#>>'{operating,site}','')::uuid,v.created_at,
        jsonb_build_object('Version',v.version_number,'Status at citation',v.snapshot->>'status','Approved',v.approved_by is not null and v.snapshot->>'status'='active','Current version',c.current_version,'Current status',c.status,'Policy hold',nullif(v.snapshot#>>'{operating,conflict}','')),
        '/dashboard/playbooks?book='||c.id||'&version='||v.version_number from playbook_versions v join playbook_library c on c.id=v.procedure_id and c.workspace_id=v.workspace_id
        where v.workspace_id=p_workspace and c.id=uid and v.version_number=ver and (c.site is null or c.site=any(sites))
        and (nullif(v.snapshot#>>'{operating,site}','') is null or (v.snapshot#>>'{operating,site}')::uuid=any(sites))
        and (loc is null or nullif(v.snapshot#>>'{operating,site}','') is null or v.snapshot#>>'{operating,site}'=loc::text);
    elsif k='action' then
      return query select n,e.proposal->>'title',concat_ws(E'\n',e.proposal->>'steps',nullif(e.note,'')),a.location_id,e.at,
        jsonb_build_object('Revision',e.revision,'Stage',e.stage,'Event',e.operation),'/dashboard/corrective-actions?location='||a.location_id||'&id='||a.id
        from corrective_actions a join corrective_action_events e on e.action_id=a.id and e.revision=coalesce(ver,a.revision)
        where a.id=uid and a.location_id=any(sites) and (loc is null or loc=a.location_id);
    elsif k='workflow' then
      return query select n,b.theme,coalesce(e.detail->>'status',b.state->>'stage','Saved workflow'),b.location_id,coalesce(e.created_at,b.created_at),
        jsonb_build_object('Revision',coalesce(e.revision,b.revision),'Recorded result',nullif(e.detail->>'reason',''),'Provider receipt',nullif(e.detail#>>'{receipt,reference}',''),'Confirmed appointment date',case when ver is null then b.state#>>'{appointment,date}' end,'Record',case when e.id is null then 'Workflow' else 'Execution event' end),'/dashboard/playbooks/'||b.id
        from issue_playbooks b left join issue_activity e on e.run_id=b.id and e.revision=ver
        where b.id=uid and b.location_id=any(sites) and (loc is null or loc=b.location_id) and not b.is_test and b.archived_at is null and (ver is null or e.id is not null);
    elsif k='investigation' or k='turn-metrics' then
      return query select n,c.title,case when k='turn-metrics' then (select string_agg((m->>'label')||' · selected '||coalesce(m->>'current','—')||' · preceding '||coalesce(m->>'previous','—'),E'\n') from jsonb_array_elements(t.evidence->'metrics') m)
        else 'Saved investigation · '||t.status end,c.location_id,t.created_at,
        jsonb_build_object('From',c.start_day,'Through',c.end_day,'Locations',(select string_agg(l.name,', ' order by l.name) from restaurants l where l.id=any(c.location_ids)),
        'Filter',coalesce(c.issue_title,'All feedback in scope'),'Calculation',case when k='turn-metrics' then 'Counts from the saved retrieval window, compared with the preceding window of equal length. Average rating is total rating points divided by responses.' end),
        '/dashboard/assistant?conversation='||c.id||'#turn-'||t.id from assistant_conversations c join lateral (select a.* from assistant_turns a where a.conversation_id=c.id and (a.id=uid or c.id=uid) order by a.created_at desc limit 1) t on true
        where c.workspace_id=p_workspace and c.user_id=p_actor and owner_plan in ('growth','agency') and not c.archived and c.location_ids<@sites and (loc is null or loc=any(c.location_ids)) and (k<>'turn-metrics' or jsonb_array_length(t.evidence->'metrics')>0);
    elsif k='issue-event' then
      return query select n,e.title,e.stage,e.location_id,e.at,jsonb_build_object('Supporting submissions',jsonb_array_length(e.evidence),'Eligible submissions',e.total,'From',e.start_day,'Through',e.end_day),
        '/dashboard/themes?location='||e.location_id||'&pattern='||e.pattern||'&snapshot='||e.id||'&start='||e.start_day||'&end='||e.end_day from recurring_issue_events e where e.id::text=ident and e.location_id=any(sites) and (loc is null or loc=e.location_id);
    elsif k='person' then
      return query select n,p.display_name,p.responsibilities,null::uuid,p.updated_at,jsonb_build_object('Role',p.job_title,'Department',p.department),'/dashboard/team?member='||p.id from playbook_people p where p.id=uid and p.workspace_id=p_workspace and p.active;
    elsif k='role' then
      return query select n,r.name,r.responsibilities,null::uuid,r.updated_at,jsonb_build_object('Department',r.department),'/dashboard/knowledge/role?role='||r.id from playbook_roles r where r.id=uid and r.workspace_id=p_workspace and r.active;
    elsif k='directory' and ident=p_workspace::text then
      return query select n,'Team directory'::text,count(*)||' active team members',null::uuid,max(p.updated_at),'{}'::jsonb,'/dashboard/team'::text from playbook_people p where p.workspace_id=p_workspace and p.active;
    elsif k in ('metric','issue') then
      if item->>'start' is null or item->>'end' is null then continue; end if;
      begin first_day:=(item->>'start')::date; last_day:=(item->>'end')::date; exception when invalid_datetime_format or datetime_field_overflow then continue; end;
      if last_day<first_day or not isfinite(first_day) or not isfinite(last_day) then continue; end if;
      if k='metric' and ident='ratings' then
        totals:=public.dashboard_summary(case when loc is null then sites else array[loc] end,first_day,last_day,null,null,null,false);
        return query select n,'Feedback ratings'::text,
          coalesce(sum((d->>'n')::bigint),0)||' responses · '||coalesce(sum((d->>'high')::bigint),0)||' rated 4–5 · '||coalesce(sum((d->>'low')::bigint),0)||' rated 1–2 · average '||coalesce(round(sum((d->>'points')::numeric)/nullif(sum((d->>'n')::numeric),0),2)::text,'unavailable'),
          loc,statement_timestamp(),jsonb_build_object('From',first_day,'Through',last_day,'Filters','Non-test submissions at selected active locations, using each local calendar day.','Calculation','Average = sum of rating points / responses. Counts are recalculated at inspection.'),
          '/dashboard/feedback?location='||coalesce(loc::text,'all')||'&start='||first_day||'&end='||last_day from jsonb_array_elements(totals->'days') d where (d->>'day')::date between first_day and last_day;
      elsif k='issue' and loc is not null then
        return query select n,min(o.title),count(*)||' distinct supporting submissions',loc,max(o.at),jsonb_build_object('From',first_day,'Through',last_day,'Calculation','One observation per matching experience per non-test first-party submission at this location.'),
          '/dashboard/themes?location='||loc||'&pattern='||ident||'&start='||first_day||'&end='||last_day from recurring_observations(array[loc],first_day,last_day) o where o.pattern=ident having count(*)>=2;
      end if;
    end if;
  end loop;
end $$;
revoke all on function public.inspect_evidence(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.inspect_evidence(uuid,uuid,jsonb) to service_role;
-- Historical snapshots can contain excerpts from other records. Their authenticated server reader
-- resolves each source before returning it. Ordinary owner reads retain their original RLS policies.
create policy "inspect version evidence through workspace" on public.playbook_versions as restrictive for select to authenticated using (not (snapshot ? 'basis'));
create policy "inspect proposal evidence through workspace" on public.playbook_change_proposals as restrictive for select to authenticated using (not (proposed_snapshot ? 'basis'));
notify pgrst,'reload schema';
commit;
