-- Server-side booking requests and a shared daily contact cap.
-- Does not change booking approval, payment updates, or existing booking rows.
-- Does not drop bookings_insert_parent and does not revoke INSERT.
-- The current Production app inserts a pending booking directly.
-- This file adds submit_booking_request for the new app and leaves that
-- direct insert in place, so both app versions can create bookings.
-- service_role is unchanged so maintenance jobs keep their existing grants.
--
-- The direct-insert revocation is a separate later file:
-- 20261208140000_revoke_direct_booking_insert.sql
-- Apply that file only after no serving deployment still inserts into bookings.
--
-- Rollback of this file, while direct insert is still granted:
-- 1. Revoke execute on public.submit_booking_request from authenticated.
-- 2. Restore public.submit_introductory_inquiry from
--    20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql
--    so the daily cap counts inquiries only.
-- 3. Drop public.lock_parent_daily_contact_requests(uuid). The restored
--    function does not call it.
-- Do not apply this file to Production or Staging until privacy version 1.3 is published.

create or replace function public.parent_daily_contact_request_count(p_parent uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select count(*)::integer
    from public.introductory_inquiries q
    where q.parent_id = p_parent
      and (q.created_at at time zone 'Asia/Jerusalem')::date
        = (pg_catalog.now() at time zone 'Asia/Jerusalem')::date
  ), 0)
  + coalesce((
    select count(*)::integer
    from public.bookings b
    where b.parent_id = p_parent
      and (b.created_at at time zone 'Asia/Jerusalem')::date
        = (pg_catalog.now() at time zone 'Asia/Jerusalem')::date
  ), 0);
$$;

comment on function public.parent_daily_contact_request_count(uuid) is
  'Introductory inquiries plus booking rows created by one parent on the current Asia/Jerusalem date. Does not return phone numbers or row ids.';

revoke all on function public.parent_daily_contact_request_count(uuid) from public;
revoke all on function public.parent_daily_contact_request_count(uuid) from anon;
revoke all on function public.parent_daily_contact_request_count(uuid) from authenticated;
revoke all on function public.parent_daily_contact_request_count(uuid) from service_role;

-- One transaction-scoped key per parent. Released on commit or rollback.
-- A different parent hashes to a different key, so unrelated submissions proceed.
create or replace function public.lock_parent_daily_contact_requests(p_parent uuid)
returns void
language plpgsql
volatile
set search_path = public
as $$
begin
  if p_parent is null then
    raise exception 'parent daily contact lock requires a parent';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('anynanny.parent_daily_contact:' || p_parent::text, 0)
  );
end;
$$;

comment on function public.lock_parent_daily_contact_requests(uuid) is
  'Transaction-scoped advisory lock for one parent. Held until commit or rollback. Does not lock other parents.';

revoke all on function public.lock_parent_daily_contact_requests(uuid) from public;
revoke all on function public.lock_parent_daily_contact_requests(uuid) from anon;
revoke all on function public.lock_parent_daily_contact_requests(uuid) from authenticated;
revoke all on function public.lock_parent_daily_contact_requests(uuid) from service_role;

create or replace function public.submit_introductory_inquiry(
  p_sitter_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_existing uuid;
  v_stale uuid;
  v_id uuid;
  v_reason text;
  v_today date := (pg_catalog.now() at time zone 'Asia/Jerusalem')::date;
begin
  if v_parent is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authorized', 'inquiry_id', null);
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_parent and p.role = 'parent'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_parent', 'inquiry_id', null);
  end if;

  if p_sitter_id is null or p_sitter_id = v_parent or char_length(v_body) < 1 or char_length(v_body) > 1000 then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'inquiry_id', null);
  end if;

  update public.introductory_inquiries
     set status = 'expired'
   where parent_id = v_parent
     and sitter_id = p_sitter_id
     and status = 'open'
     and expires_at <= pg_catalog.now()
  returning id into v_stale;

  if v_stale is not null then
    begin
      perform public.contact_events_write(
        'inquiry_expired',
        v_parent,
        p_sitter_id,
        null,
        'system',
        v_stale,
        null,
        'succeeded',
        null,
        't:expired:' || v_stale::text
      );
    exception
      when others then
        null;
    end;
  end if;

  if public.is_blocked_pair(v_parent, p_sitter_id) then
    v_reason := 'blocked';
  elsif public.is_account_suspended(v_parent) or public.is_account_suspended(p_sitter_id) then
    v_reason := 'suspended';
  elsif not exists (
    select 1
    from public.sitter_profiles sp
    join public.profiles sitter on sitter.id = sp.id
    where sp.id = p_sitter_id
      and coalesce(sp.is_public, false) = true
      and sp.onboarding_completed_at is not null
      and coalesce(sp.is_paused, false) = false
      and sitter.suspended_at is null
      and not public.is_account_suspended(p_sitter_id)
  ) then
    v_reason := 'sitter_not_found';
  elsif not public.sitter_accepts_parent_request(p_sitter_id, v_parent) then
    v_reason := 'unverified_parent';
  end if;

  select q.id
    into v_existing
  from public.introductory_inquiries q
  where q.parent_id = v_parent
    and q.sitter_id = p_sitter_id
    and q.status = 'open'
    and q.expires_at > pg_catalog.now();

  if v_reason is null and v_existing is not null then
    v_reason := 'duplicate_open';
  end if;

  if v_reason is null and exists (
    select 1
    from public.introductory_inquiries q
    where q.parent_id = v_parent
      and q.sitter_id = p_sitter_id
      and q.status in ('declined', 'cancelled')
      and q.updated_at > pg_catalog.now() - interval '24 hours'
  ) then
    v_reason := 'cooldown';
  end if;

  if v_reason is null then
    perform public.lock_parent_daily_contact_requests(v_parent);
    if public.parent_daily_contact_request_count(v_parent) >= 8 then
      v_reason := 'daily_limit';
    end if;
  end if;

  if v_reason is not null then
    begin
      perform public.contact_events_write(
        'inquiry_submit_denied',
        v_parent,
        p_sitter_id,
        v_parent,
        'parent',
        v_existing,
        null,
        'denied',
        v_reason,
        case
          when v_reason = 'duplicate_open' and v_existing is not null then 't:duplicate_open:' || v_existing::text
          when v_reason = 'daily_limit' then 'd:' || to_char(v_today, 'YYYY-MM-DD')
          else 'd:' || to_char(pg_catalog.now() at time zone 'Asia/Jerusalem', 'YYYY-MM-DD')
        end
      );
    exception
      when others then
        null;
    end;
    return jsonb_build_object('ok', false, 'reason', v_reason, 'inquiry_id', v_existing);
  end if;

  begin
    insert into public.introductory_inquiries (parent_id, sitter_id, body)
    values (v_parent, p_sitter_id, v_body)
    returning id into v_id;
  exception
    when unique_violation then
      select q.id
        into v_existing
      from public.introductory_inquiries q
      where q.parent_id = v_parent
        and q.sitter_id = p_sitter_id
        and q.status = 'open';
      begin
        perform public.contact_events_write(
          'inquiry_submit_denied',
          v_parent,
          p_sitter_id,
          v_parent,
          'parent',
          v_existing,
          null,
          'denied',
          'duplicate_open',
          case
            when v_existing is not null then 't:duplicate_open:' || v_existing::text
            else null
          end
        );
      exception
        when others then
          null;
      end;
      return jsonb_build_object('ok', false, 'reason', 'duplicate_open', 'inquiry_id', v_existing);
  end;

  begin
    perform public.contact_events_write(
      'inquiry_submitted',
      v_parent,
      p_sitter_id,
      v_parent,
      'parent',
      v_id,
      null,
      'succeeded',
      null,
      'i:' || v_id::text
    );
  exception
    when others then
      null;
  end;

  return jsonb_build_object('ok', true, 'reason', null, 'inquiry_id', v_id, 'status', 'open');
end;
$$;

comment on function public.submit_introductory_inquiry(uuid, text) is
  'Creates one open inquiry for the signed-in parent. The daily cap is shared with new booking requests.';

revoke all on function public.submit_introductory_inquiry(uuid, text) from public;
revoke all on function public.submit_introductory_inquiry(uuid, text) from anon;
revoke all on function public.submit_introductory_inquiry(uuid, text) from service_role;
grant execute on function public.submit_introductory_inquiry(uuid, text) to authenticated;

create or replace function public.submit_booking_request(
  p_sitter_id uuid,
  p_booking_date date,
  p_start_time timestamptz,
  p_end_time timestamptz,
  p_hourly_rate_nis numeric,
  p_booking_source text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent uuid := auth.uid();
  v_id uuid;
  v_created timestamptz;
  v_updated timestamptz;
begin
  if v_parent is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authorized');
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_parent and p.role = 'parent'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_parent');
  end if;

  if p_sitter_id is null
     or p_sitter_id = v_parent
     or p_booking_date is null
     or p_start_time is null
     or p_end_time is null
     or p_end_time <= p_start_time
     or p_booking_source not in ('direct', 'broadcast_now')
     or p_hourly_rate_nis is null
     or p_hourly_rate_nis <= 0
  then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  if public.is_blocked_pair(v_parent, p_sitter_id) then
    return jsonb_build_object('ok', false, 'reason', 'blocked');
  end if;

  if public.is_account_suspended(v_parent) or public.is_account_suspended(p_sitter_id) then
    return jsonb_build_object('ok', false, 'reason', 'suspended');
  end if;

  if not public.is_public_sitter(p_sitter_id) then
    return jsonb_build_object('ok', false, 'reason', 'sitter_not_found');
  end if;

  if not public.sitter_accepts_parent_request(p_sitter_id, v_parent) then
    return jsonb_build_object('ok', false, 'reason', 'unverified_parent');
  end if;

  if public.parent_has_unresolved_payment_dispute(v_parent) then
    return jsonb_build_object('ok', false, 'reason', 'payment_dispute');
  end if;

  if public.sitter_window_is_available(p_sitter_id, p_start_time, p_end_time) is not true then
    return jsonb_build_object('ok', false, 'reason', 'unavailable');
  end if;

  perform public.lock_parent_daily_contact_requests(v_parent);
  if public.parent_daily_contact_request_count(v_parent) >= 8 then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit');
  end if;

  insert into public.bookings (
    parent_id,
    sitter_id,
    booking_date,
    start_time,
    end_time,
    status,
    booking_source,
    hourly_rate_nis
  )
  values (
    v_parent,
    p_sitter_id,
    p_booking_date,
    p_start_time,
    p_end_time,
    'pending',
    p_booking_source,
    p_hourly_rate_nis
  )
  returning id, created_at, updated_at into v_id, v_created, v_updated;

  return jsonb_build_object(
    'ok', true,
    'reason', null,
    'id', v_id,
    'parent_id', v_parent,
    'sitter_id', p_sitter_id,
    'booking_date', p_booking_date,
    'start_time', p_start_time,
    'end_time', p_end_time,
    'status', 'pending',
    'booking_source', p_booking_source,
    'hourly_rate_nis', p_hourly_rate_nis,
    'created_at', v_created,
    'updated_at', v_updated
  );
end;
$$;

comment on function public.submit_booking_request(uuid, date, timestamptz, timestamptz, numeric, text) is
  'Parent-only pending booking. Uses auth.uid(). Checks block, suspension, public sitter, verified-parent preference, payment dispute, availability, and the shared daily cap. Does not approve the booking.';

revoke all on function public.submit_booking_request(uuid, date, timestamptz, timestamptz, numeric, text) from public;
revoke all on function public.submit_booking_request(uuid, date, timestamptz, timestamptz, numeric, text) from anon;
revoke all on function public.submit_booking_request(uuid, date, timestamptz, timestamptz, numeric, text) from service_role;
grant execute on function public.submit_booking_request(uuid, date, timestamptz, timestamptz, numeric, text) to authenticated;

-- bookings_insert_parent stays. Direct INSERT remains valid for the app
-- version that is already serving. Revoke it only from
-- 20261208140000_revoke_direct_booking_insert.sql after that version is gone.

notify pgrst, 'reload schema';
