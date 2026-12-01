-- Scheduled deletion for anonymous demo feedback.
-- Do not apply until the product owner authorizes database deployment.
-- This file does not run a delete and does not schedule a job until it is applied.
--
-- Feedback answers older than 24 months are deleted.
-- Rate-limit digests older than 24 hours are deleted.
-- The job does not touch any other table.

create or replace function public.purge_anonymous_demo_feedback()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.demo_feedback
  where public.demo_feedback.created_at < pg_catalog.now() - interval '24 months';

  delete from demo_feedback_private.demo_feedback_rate
  where demo_feedback_private.demo_feedback_rate.window_start < pg_catalog.now() - interval '24 hours';
end;
$$;

comment on function public.purge_anonymous_demo_feedback() is
  'Delete anonymous demo feedback older than 24 months and rate digests older than 24 hours.';

revoke all on function public.purge_anonymous_demo_feedback() from public;
revoke all on function public.purge_anonymous_demo_feedback() from anon;
revoke all on function public.purge_anonymous_demo_feedback() from authenticated;
revoke all on function public.purge_anonymous_demo_feedback() from service_role;

do $$
begin
  execute 'grant execute on function public.purge_anonymous_demo_feedback() to postgres';
exception
  when others then
    null;
end $$;

do $$
begin
  begin
    execute 'create extension if not exists pg_cron with schema pg_catalog';
  exception
    when others then
      raise notice 'pg_cron could not be enabled from this migration (%). Enable it in Dashboard → Integrations → Cron.', SQLERRM;
  end;
end $$;

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron is not installed. Enable Dashboard → Integrations → Cron, then schedule job anynanny-demo-feedback-retention daily as: select public.purge_anonymous_demo_feedback();';
    return;
  end if;

  begin
    execute 'grant usage on schema cron to postgres';
  exception
    when others then
      null;
  end;

  begin
    perform cron.unschedule('anynanny-demo-feedback-retention');
  exception
    when undefined_function then
      null;
    when others then
      null;
  end;

  begin
    perform cron.schedule(
      'anynanny-demo-feedback-retention',
      '15 3 * * *',
      'select public.purge_anonymous_demo_feedback();'
    );
  exception
    when undefined_function then
      raise notice 'cron.schedule is unavailable. Schedule anynanny-demo-feedback-retention daily as: select public.purge_anonymous_demo_feedback();';
    when others then
      raise notice 'Could not schedule anynanny-demo-feedback-retention (%). Schedule select public.purge_anonymous_demo_feedback(); daily in Dashboard → Integrations → Cron.', SQLERRM;
  end;
end $$;
