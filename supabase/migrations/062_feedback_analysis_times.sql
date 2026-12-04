begin;
alter table public.tap_feedback add column analysis_started_at timestamptz, add column analysis_finished_at timestamptz;
create function public.record_feedback_analysis_times() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if new.analysis_status='working' and new.lease is distinct from old.lease then
    new.analysis_started_at=clock_timestamp();
    new.analysis_finished_at=null;
  elsif old.analysis_status='working' and new.analysis_status in ('ready','failed') then
    new.analysis_finished_at=clock_timestamp();
  end if;
  return new;
end $$;
create trigger feedback_analysis_times before update of analysis_status,lease on public.tap_feedback
for each row execute function public.record_feedback_analysis_times();
commit;
