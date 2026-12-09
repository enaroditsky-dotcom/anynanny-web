-- Temporarily deactivate user-facing AnyNanny Now.
--
-- Live searches are closed. Rows and responses stay. Shift records are not updated.
-- status active and paused become cancelled, which is the existing
-- terminal state used when a parent stops a search. filled, cancelled,
-- and expired rows are left as they are. No table, policy, or component
-- is dropped.
--
-- New alerts cannot be inserted, and a closed alert cannot be set back
-- to active, including through the Data API. New responses are rejected
-- the same way. The notify trigger only writes when the new status is
-- active, so this close does not send new AnyNanny Now notifications.
--
-- Not applied in this change. Apply on Production only when releasing
-- the deactivation, in one transaction, then record
-- schema_migrations version 20261209140000
-- name deactivate_anynanny_now_user_facing.
--
-- Rollback: drop the two triggers and functions below. Do not guess
-- which cancelled rows were closed by this file; those searches should
-- stay closed unless a parent starts a new one after the feature returns.

do $$
begin
  if to_regclass('public.broadcast_alerts') is null then
    return;
  end if;

  update public.broadcast_alerts
  set status = 'cancelled'
  where status in ('active', 'paused');
end
$$;

create or replace function public.broadcast_alerts_reject_while_now_deactivated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    raise exception 'anynanny_now_deactivated'
      using errcode = 'P0001',
            hint = 'AnyNanny Now is not accepting new broadcasts.';
  end if;

  if tg_op = 'UPDATE'
     and lower(coalesce(new.status, '')) = 'active'
     and lower(coalesce(old.status, '')) is distinct from 'active' then
    raise exception 'anynanny_now_deactivated'
      using errcode = 'P0001',
            hint = 'AnyNanny Now cannot be reactivated.';
  end if;

  return new;
end;
$$;

revoke all on function public.broadcast_alerts_reject_while_now_deactivated() from public;
revoke all on function public.broadcast_alerts_reject_while_now_deactivated() from anon;
revoke all on function public.broadcast_alerts_reject_while_now_deactivated() from authenticated;

drop trigger if exists broadcast_alerts_reject_while_now_deactivated on public.broadcast_alerts;
create trigger broadcast_alerts_reject_while_now_deactivated
  before insert or update of status on public.broadcast_alerts
  for each row
  execute function public.broadcast_alerts_reject_while_now_deactivated();

create or replace function public.broadcast_responses_reject_while_now_deactivated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    raise exception 'anynanny_now_deactivated'
      using errcode = 'P0001',
            hint = 'AnyNanny Now is not accepting responses.';
  end if;
  return new;
end;
$$;

revoke all on function public.broadcast_responses_reject_while_now_deactivated() from public;
revoke all on function public.broadcast_responses_reject_while_now_deactivated() from anon;
revoke all on function public.broadcast_responses_reject_while_now_deactivated() from authenticated;

drop trigger if exists broadcast_responses_reject_while_now_deactivated on public.broadcast_responses;
create trigger broadcast_responses_reject_while_now_deactivated
  before insert on public.broadcast_responses
  for each row
  execute function public.broadcast_responses_reject_while_now_deactivated();

notify pgrst, 'reload schema';
