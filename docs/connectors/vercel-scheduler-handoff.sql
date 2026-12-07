-- Run after the staged Vercel deployment is promoted and Vercel lists zero
-- Cron Jobs. The existing Supabase pilot, quarter and YouTube jobs stay active.
begin;

do $handoff$
declare
  job record;
  endpoint text;
  dispatch text;
begin
  perform pg_advisory_xact_lock(hashtext('replova-vercel-scheduler-handoff'));
  if (select count(*) from vault.decrypted_secrets where name = 'replova_pilot_cron') <> 1 then
    raise exception 'Expected exactly one existing scheduler credential';
  end if;

  for job in
    select * from (values
      ('analyze-sentiment', '0 2 * * *'),
      ('update-scores', '0 3 * * *'),
      ('sync-competitors', '0 4 * * *'),
      ('sync-all-reviews', '0 */6 * * *'),
      ('process-reply-queue', '*/15 * * * *'),
      ('weekly-digest', '0 9 * * 1')
    ) as jobs(slug, cadence)
  loop
    endpoint := 'https://www.replova.app/api/cron/' || job.slug;
    dispatch := 'replova-web-' || job.slug;
    if exists (select from cron.job where active and strpos(command, '/api/cron/' || job.slug) > 0
               and jobname is distinct from dispatch) then
      raise exception 'Another dispatcher already targets %', job.slug;
    end if;
    perform cron.schedule(dispatch, job.cadence, format($command$
      select net.http_get(
        url := %L,
        headers := jsonb_build_object('Authorization', 'Bearer ' ||
          (select decrypted_secret from vault.decrypted_secrets where name = 'replova_pilot_cron')),
        timeout_milliseconds := 120000
      );
    $command$, endpoint));
  end loop;
end;
$handoff$;

commit;

-- If rolling back to a Vercel release with native cron, unschedule the six
-- replova-web-* jobs before re-enabling the previous Vercel schedules.
