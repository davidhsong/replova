-- The job key hashes the server-selected tenant, logical input, prompt and model.
-- A missing receipt after dispatch is ambiguous. Never expire that claim into another send.
create table public.model_jobs (
  job_key text primary key,
  feature text not null,
  created_at timestamptz not null default now(),
  result text not null default 'prepared',
  lease uuid,
  lease_until timestamptz,
  attempts integer not null default 0,
  reserved_usd double precision not null default 0,
  output_text text,
  delivery jsonb,
  usage_id uuid unique references public.api_usage_log(id)
);
alter table public.model_jobs enable row level security;
revoke all on public.model_jobs from public, anon, authenticated;
grant all on public.model_jobs to service_role;
create index model_jobs_outstanding on public.model_jobs (reserved_usd) where reserved_usd > 0;

alter table public.api_usage_log
  alter column input_tokens drop not null,
  alter column output_tokens drop not null,
  alter column cost_usd drop not null,
  add column service text,
  add column job_key text,
  add column request_id text,
  add column result text,
  add column duration_ms integer;

-- A worker which dies before the dispatch boundary holds only a short preparation lease.
create function public.model_prepare(p_job text, p_feature text, p_lease uuid)
returns text language plpgsql set search_path = public, pg_temp as $$
declare state text;
begin
  insert into model_jobs(job_key,feature,lease,lease_until)
    values(p_job,p_feature,p_lease,now()+interval '20 seconds')
    on conflict(job_key) do update set result='prepared',lease=p_lease,lease_until=excluded.lease_until
    where (model_jobs.result='prepared' or (model_jobs.result='rate_limited' and model_jobs.attempts < 2))
      and model_jobs.lease_until <= now();
  if found then return 'prepared_here'; end if;
  select result into strict state from model_jobs where job_key=p_job;
  return state;
end $$;

create function public.model_claim(p_job text, p_lease uuid, p_model text, p_operation text,
  p_reserve double precision, p_limit integer, p_window_seconds integer)
returns text language plpgsql set search_path = public, pg_temp as $$
declare
  budget api_budget_state%rowtype;
  job model_jobs%rowtype;
  new_usage uuid;
begin
  select * into strict budget from api_budget_state where id='default' for update;
  select * into strict job from model_jobs where job_key=p_job for update;
  if job.result <> 'prepared' or job.lease is distinct from p_lease or job.lease_until <= now() then return 'busy'; end if;
  if p_reserve <= 0 or budget.spent_usd + p_reserve +
    (select coalesce(sum(reserved_usd),0) from model_jobs where reserved_usd > 0) > budget.budget_usd
    then return 'budget'; end if;
  if p_limit is not null and (select count(*) from api_usage_log where operation=p_operation
    and created_at >= now()-make_interval(secs => p_window_seconds)) >= p_limit then return 'limit'; end if;
  insert into api_usage_log(model,operation,input_tokens,output_tokens,service,job_key,result)
    values (p_model,p_operation,null,null,'openai',p_job,'unknown') returning id into new_usage;
  update model_jobs set result='unknown', created_at=now(), attempts=attempts+1, reserved_usd=p_reserve,
    usage_id=new_usage where job_key=p_job;
  return 'dispatch';
end $$;

create function public.model_finish(p_job text,p_lease uuid,p_result text,p_text text,p_request text,p_model text,
  p_input integer,p_output integer,p_cost double precision,p_ms integer)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  job model_jobs%rowtype;
  alerts jsonb;
begin
  perform 1 from api_budget_state where id='default' for update;
  select * into strict job from model_jobs where job_key=p_job for update;
  if job.result <> 'unknown' or job.lease is distinct from p_lease then return null; end if;
  update model_jobs set result=p_result, output_text=p_text,
    lease_until=now()+interval '2 minutes',
    reserved_usd=case when p_cost is null and p_result not in ('rejected','rate_limited') then reserved_usd else 0 end where job_key=p_job;
  update api_usage_log set model=p_model, input_tokens=p_input,output_tokens=p_output,
    cost_usd=p_cost,result=p_result,request_id=p_request,duration_ms=p_ms where id=job.usage_id;
  if p_cost is not null then
    select to_jsonb(t) into alerts from increment_api_spend(p_cost) t;
  end if;
  return alerts;
end $$;

-- Browser remounts may repeat the initial setup request even when Places found no matches.
create table public.competitor_discovery_setup (
  restaurant_id uuid references public.restaurants on delete cascade,
  place_id text not null,
  primary key (restaurant_id, place_id)
);
alter table public.competitor_discovery_setup enable row level security;
revoke all on public.competitor_discovery_setup from public,anon,authenticated;
grant all on public.competitor_discovery_setup to service_role;

-- Serialize all application paths which can create a draft for one review, including sync.
create function public.save_review_queue(p_review uuid,p_restaurant uuid,p_reply text,p_scheduled timestamptz)
returns uuid language plpgsql set search_path = public, pg_temp as $$
declare queue_id uuid;
begin
  perform 1 from reviews where id=p_review and restaurant_id=p_restaurant for update;
  if not found then raise exception 'Review unavailable'; end if;
  select id into queue_id from reply_queue where review_id=p_review order by created_at desc limit 1;
  if not found then
    insert into reply_queue(review_id,restaurant_id,generated_reply,scheduled_send_at,sent,approved)
      values(p_review,p_restaurant,p_reply,p_scheduled,false,null) returning id into queue_id;
  end if;
  return queue_id;
end $$;
-- Retrying delivery of saved suggestions must return the same proposal IDs.
create function public.model_save_proposals(p_job text,p_workspace_id uuid,p_actor_id uuid,p_model text,p_proposals jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare ids jsonb;
begin
  select delivery into strict ids from model_jobs where job_key=p_job
    and result='complete' and feature='playbook_improvement_proposals' for update;
  if ids is null then
    ids := playbook_create_ai_proposals(p_workspace_id,p_actor_id,p_model,p_proposals);
    update model_jobs set delivery=ids where job_key=p_job;
  end if;
  return ids;
end $$;

revoke all on function public.model_prepare(text,text,uuid), public.model_claim(text,uuid,text,text,double precision,integer,integer),
  public.model_finish(text,uuid,text,text,text,text,integer,integer,double precision,integer),
  public.model_save_proposals(text,uuid,uuid,text,jsonb),public.save_review_queue(uuid,uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.model_prepare(text,text,uuid), public.model_claim(text,uuid,text,text,double precision,integer,integer),
  public.model_finish(text,uuid,text,text,text,text,integer,integer,double precision,integer),
  public.model_save_proposals(text,uuid,uuid,text,jsonb),public.save_review_queue(uuid,uuid,text,timestamptz) to service_role;
