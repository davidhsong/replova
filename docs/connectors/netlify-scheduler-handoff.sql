-- Run only on the verified production project after approval and after the
-- equivalent Vercel jobs are disabled. The three existing jobs stay untouched.
begin;

do $setup$
declare
  job record;
begin
  if (select count(*) from vault.decrypted_secrets where name = 'replova_pilot_cron') <> 1 then
    raise exception 'Expected one existing production scheduler credential';
  end if;

  for job in
    select * from (values
      ('analyze-sentiment', '0 2 * * *'),
      ('update-scores', '0 3 * * *'),
      ('sync-competitors', '0 4 * * *'),
      ('sync-all-reviews', '0 5 * * *'),
      ('process-reply-queue', '0 6 * * *'),
      ('weekly-digest', '0 9 * * 1')
    ) as release_job(endpoint, cadence)
  loop
    perform cron.schedule(
      'replova-netlify-' || job.endpoint,
      job.cadence,
      format($command$
        select net.http_get(
          url := %L,
          headers := jsonb_build_object('Authorization', 'Bearer ' ||
            (select decrypted_secret from vault.decrypted_secrets where name = 'replova_pilot_cron')),
          timeout_milliseconds := 55000
        );
      $command$, 'https://www.replova.app/api/cron/' || job.endpoint)
    );
  end loop;
end;
$setup$;

commit;

-- Rollback, run before restoring the six Vercel schedules:
-- select cron.unschedule(jobname) from cron.job
-- where jobname in (
--   'replova-netlify-analyze-sentiment', 'replova-netlify-update-scores',
--   'replova-netlify-sync-competitors', 'replova-netlify-sync-all-reviews',
--   'replova-netlify-process-reply-queue', 'replova-netlify-weekly-digest'
-- );
