-- Inquiry cancellation, submission limits, and immediate phone disclosure.
-- Does not edit earlier migrations and does not delete inquiry or booking rows.
-- Do not apply this file to Production or Staging until the privacy notice is published.
-- Applying it does not change who can retrieve profiles.phone.
-- Immediate disclosure stays off until an administrator sets the mode to test or on.
-- It does not change public search.
--
-- Rollback / disable, without deleting history:
-- 1. Revoke execute on public.cancel_introductory_inquiry(uuid) from authenticated.
-- 2. Restore public.contact_phone_access_state(uuid) from
--    20261202160000_introductory_inquiries_and_contact_events.sql
--    (acknowledged inquiries and approved/active bookings only).
-- 3. Leave cancelled rows in place. They are history.
--
-- Pending booking harvest:
-- A pending booking grants the phone only for auth.uid(), and only while
-- block, suspension, and sitter_accepts_parent_request still pass.
-- bookings_insert_parent still allows a parent to insert a pending row
-- directly. This migration does not change booking policies.
-- 20261206200000_submit_booking_request.sql adds submit_booking_request
-- and keeps bookings_insert_parent so the serving app can still insert.
-- Revoke that direct insert only from
-- 20261208140000_revoke_direct_booking_insert.sql after the old app is gone.

alter table public.introductory_inquiries drop constraint if exists introductory_inquiries_status_check;
alter table public.introductory_inquiries add constraint introductory_inquiries_status_check
  check (status in ('open', 'acknowledged', 'declined', 'cancelled', 'expired'));

alter table public.introductory_inquiries drop constraint if exists introductory_inquiries_acted_at_check;
alter table public.introductory_inquiries add constraint introductory_inquiries_acted_at_check
  check (
    (status = 'open' and sitter_acted_at is null)
    or (status in ('expired', 'cancelled') and sitter_acted_at is null)
    or (status in ('acknowledged', 'declined') and sitter_acted_at is not null)
  );

comment on column public.introductory_inquiries.status is
  'open: waiting. acknowledged: sitter allowed contact. declined: sitter declined. cancelled: parent cancelled while open. expired: unanswered 72 hours after created_at. acknowledged, declined, cancelled, and expired are terminal.';

alter table public.contact_events drop constraint if exists contact_events_event_name_check;
alter table public.contact_events add constraint contact_events_event_name_check
  check (
    event_name in (
      'profile_viewed',
      'inquiry_cta_clicked',
      'inquiry_submitted',
      'inquiry_submit_denied',
      'inquiry_acknowledged',
      'inquiry_declined',
      'inquiry_cancelled',
      'inquiry_expired',
      'booking_cta_clicked',
      'booking_request_denied',
      'phone_mask_clicked',
      'phone_disclosure_succeeded',
      'phone_disclosure_denied',
      'phone_call_clicked',
      'whatsapp_clicked'
    )
  );

alter table public.contact_events drop constraint if exists contact_events_reason_code_check;
alter table public.contact_events add constraint contact_events_reason_code_check
  check (
    reason_code is null
    or reason_code in (
      'blocked',
      'suspended',
      'duplicate_open',
      'not_authorized',
      'not_participant',
      'not_parent',
      'invalid',
      'sitter_not_found',
      'unverified_parent',
      'completion_window_not_approved',
      'cooldown',
      'daily_limit',
      'expired'
    )
  );

create or replace function public.introductory_inquiries_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'open';
    new.sitter_acted_at := null;
    if new.created_at is null then
      new.created_at := pg_catalog.now();
    end if;
    new.updated_at := new.created_at;
    new.expires_at := new.created_at + interval '72 hours';
    new.body := btrim(new.body);
    return new;
  end if;

  if new.parent_id is distinct from old.parent_id
     or new.sitter_id is distinct from old.sitter_id
     or new.body is distinct from old.body
     or new.created_at is distinct from old.created_at
     or new.expires_at is distinct from old.expires_at
     or new.id is distinct from old.id
  then
    raise exception 'introductory inquiry identity columns are immutable'
      using errcode = 'P0001';
  end if;

  if new.status is not distinct from old.status then
    new.updated_at := pg_catalog.now();
    return new;
  end if;

  if old.status is distinct from 'open' then
    raise exception 'introductory inquiry status transition is not allowed'
      using errcode = 'P0001';
  end if;

  if new.status = 'acknowledged' or new.status = 'declined' then
    new.sitter_acted_at := pg_catalog.now();
  elsif new.status = 'expired' then
    if pg_catalog.now() < old.expires_at then
      raise exception 'introductory inquiry cannot expire before 72 hours'
        using errcode = 'P0001';
    end if;
    new.sitter_acted_at := null;
  elsif new.status = 'cancelled' then
    if pg_catalog.now() >= old.expires_at then
      raise exception 'introductory inquiry cannot be cancelled after expiry'
        using errcode = 'P0001';
    end if;
    new.sitter_acted_at := null;
  else
    raise exception 'introductory inquiry status transition is not allowed'
      using errcode = 'P0001';
  end if;

  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.introductory_inquiries_before_write() from public;
revoke all on function public.introductory_inquiries_before_write() from anon;
revoke all on function public.introductory_inquiries_before_write() from authenticated;
revoke all on function public.introductory_inquiries_before_write() from service_role;

-- Immediate phone disclosure activation.
-- off: current Production behavior. test: designated accounts and synthetic
-- numbers only. on: every eligible parent. Default is off.
-- Regular roles cannot read or write these tables. Setters are service_role
-- only, and the admin route must check the administrator session first.

create table if not exists public.phone_disclosure_activation (
  id integer primary key check (id = 1),
  mode text not null default 'off' check (mode in ('off', 'test', 'on')),
  updated_at timestamptz not null default pg_catalog.now()
);

insert into public.phone_disclosure_activation (id, mode)
values (1, 'off')
on conflict (id) do nothing;

create table if not exists public.phone_disclosure_test_participants (
  user_id uuid primary key,
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists public.phone_disclosure_synthetic_phones (
  phone text primary key check (phone ~ '^05[0-9]{8}$'),
  created_at timestamptz not null default pg_catalog.now()
);

alter table public.phone_disclosure_activation enable row level security;
alter table public.phone_disclosure_test_participants enable row level security;
alter table public.phone_disclosure_synthetic_phones enable row level security;

revoke all on table public.phone_disclosure_activation from public, anon, authenticated, service_role;
revoke all on table public.phone_disclosure_test_participants from public, anon, authenticated, service_role;
revoke all on table public.phone_disclosure_synthetic_phones from public, anon, authenticated, service_role;

create or replace function public.phone_disclosure_mode()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select activation.mode from public.phone_disclosure_activation activation where activation.id = 1),
    'off'
  );
$$;

create or replace function public.phone_disclosure_normalize(p_phone text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when digits ~ '^05[0-9]{8}$' then digits
    else null
  end
  from (
    select case
      when raw_digits ~ '^9725[0-9]{8}$' then '0' || substring(raw_digits from 4)
      when raw_digits ~ '^5[0-9]{8}$' then '0' || raw_digits
      else raw_digits
    end as digits
    from (
      select regexp_replace(coalesce(p_phone, ''), '\D', '', 'g') as raw_digits
    ) stripped
  ) normalized;
$$;

create or replace function public.phone_disclosure_immediate_allowed(
  p_parent uuid,
  p_sitter uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_mode text := public.phone_disclosure_mode();
  v_phone text;
begin
  if v_mode = 'on' then
    return true;
  end if;
  if v_mode is distinct from 'test' then
    return false;
  end if;
  if not exists (
    select 1 from public.phone_disclosure_test_participants participant
    where participant.user_id = p_parent
  ) or not exists (
    select 1 from public.phone_disclosure_test_participants participant
    where participant.user_id = p_sitter
  ) then
    return false;
  end if;
  select public.phone_disclosure_normalize(profile.phone)
    into v_phone
  from public.profiles profile
  where profile.id = p_sitter;
  return exists (
    select 1
    from public.phone_disclosure_synthetic_phones synthetic
    where synthetic.phone = v_phone
  );
end;
$$;

create or replace function public.set_phone_disclosure_mode(p_mode text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_mode not in ('off', 'test', 'on') then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  update public.phone_disclosure_activation
     set mode = p_mode,
         updated_at = pg_catalog.now()
   where id = 1;
  if not found then
    insert into public.phone_disclosure_activation (id, mode)
    values (1, p_mode);
  end if;
  return jsonb_build_object('ok', true, 'mode', p_mode);
end;
$$;

create or replace function public.set_phone_disclosure_test_participant(
  p_user_id uuid,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if coalesce(p_enabled, false) then
    insert into public.phone_disclosure_test_participants (user_id)
    values (p_user_id)
    on conflict (user_id) do nothing;
  else
    delete from public.phone_disclosure_test_participants
    where user_id = p_user_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.set_phone_disclosure_synthetic_phone(
  p_phone text,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := public.phone_disclosure_normalize(p_phone);
begin
  if v_phone is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if coalesce(p_enabled, false) then
    insert into public.phone_disclosure_synthetic_phones (phone)
    values (v_phone)
    on conflict (phone) do nothing;
  else
    delete from public.phone_disclosure_synthetic_phones
    where phone = v_phone;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.phone_disclosure_admin_state()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'mode', public.phone_disclosure_mode(),
    'participant_ids', coalesce(
      (select jsonb_agg(participant.user_id) from public.phone_disclosure_test_participants participant),
      '[]'::jsonb
    ),
    'synthetic_phones', coalesce(
      (select jsonb_agg(synthetic.phone) from public.phone_disclosure_synthetic_phones synthetic),
      '[]'::jsonb
    )
  );
$$;

revoke all on function public.phone_disclosure_mode() from public, anon, authenticated, service_role;
revoke all on function public.phone_disclosure_normalize(text) from public, anon, authenticated, service_role;
revoke all on function public.phone_disclosure_immediate_allowed(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.set_phone_disclosure_mode(text) from public, anon, authenticated;
revoke all on function public.set_phone_disclosure_test_participant(uuid, boolean) from public, anon, authenticated;
revoke all on function public.set_phone_disclosure_synthetic_phone(text, boolean) from public, anon, authenticated;
revoke all on function public.phone_disclosure_admin_state() from public, anon, authenticated;
grant execute on function public.set_phone_disclosure_mode(text) to service_role;
grant execute on function public.set_phone_disclosure_test_participant(uuid, boolean) to service_role;
grant execute on function public.set_phone_disclosure_synthetic_phone(text, boolean) to service_role;
grant execute on function public.phone_disclosure_admin_state() to service_role;

create or replace function public.contact_phone_access_state(p_sitter_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_parent uuid := auth.uid();
  v_inquiry uuid;
  v_booking uuid;
  v_parent_allowed boolean;
  v_immediate boolean;
begin
  if v_parent is null or p_sitter_id is null or v_parent = p_sitter_id then
    return jsonb_build_object('granted', false, 'reason', 'not_authorized', 'inquiry_id', null, 'booking_id', null);
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_parent and p.role = 'parent'
  ) then
    return jsonb_build_object('granted', false, 'reason', 'not_parent', 'inquiry_id', null, 'booking_id', null);
  end if;

  if public.is_blocked_pair(v_parent, p_sitter_id) then
    return jsonb_build_object('granted', false, 'reason', 'blocked', 'inquiry_id', null, 'booking_id', null);
  end if;

  if public.is_account_suspended(v_parent) or public.is_account_suspended(p_sitter_id) then
    return jsonb_build_object('granted', false, 'reason', 'suspended', 'inquiry_id', null, 'booking_id', null);
  end if;

  v_parent_allowed := public.sitter_accepts_parent_request(p_sitter_id, v_parent);
  v_immediate := public.phone_disclosure_immediate_allowed(v_parent, p_sitter_id);

  select q.id
    into v_inquiry
  from public.introductory_inquiries q
  where q.parent_id = v_parent
    and q.sitter_id = p_sitter_id
    and (
      q.status = 'acknowledged'
      or (
        v_immediate
        and q.status = 'open'
        and q.expires_at > pg_catalog.now()
        and v_parent_allowed
      )
    )
  order by q.created_at asc
  limit 1;

  if v_inquiry is not null then
    return jsonb_build_object('granted', true, 'reason', 'inquiry', 'inquiry_id', v_inquiry, 'booking_id', null);
  end if;

  select b.id
    into v_booking
  from public.bookings b
  where b.parent_id = v_parent
    and b.sitter_id = p_sitter_id
    and (
      b.status in ('approved', 'sitter_started', 'parent_started', 'sitter_ended')
      or (v_immediate and b.status = 'pending' and v_parent_allowed)
    )
  order by b.created_at asc
  limit 1;

  if v_booking is not null then
    return jsonb_build_object('granted', true, 'reason', 'booking', 'inquiry_id', null, 'booking_id', v_booking);
  end if;

  if exists (
    select 1
    from public.bookings b
    where b.parent_id = v_parent
      and b.sitter_id = p_sitter_id
      and b.status in (
        'completed',
        'awaiting_missed_shift_reason',
        'did_not_occur',
        'happened_unverified',
        'missed_shift_disputed'
      )
  ) then
    return jsonb_build_object(
      'granted', false,
      'reason', 'completion_window_not_approved',
      'inquiry_id', null,
      'booking_id', null
    );
  end if;

  return jsonb_build_object('granted', false, 'reason', 'none', 'inquiry_id', null, 'booking_id', null);
end;
$$;

comment on function public.contact_phone_access_state(uuid) is
  'Parent-only grant for one sitter. Acknowledged inquiries and approved/active bookings grant in every mode. Open inquiries and pending bookings grant only when phone disclosure mode is on, or test for two designated accounts whose stored contact phone is on the synthetic list. Block and suspension deny. Does not read or return a phone number.';

revoke all on function public.contact_phone_access_state(uuid) from public;
revoke all on function public.contact_phone_access_state(uuid) from anon;
revoke all on function public.contact_phone_access_state(uuid) from service_role;
grant execute on function public.contact_phone_access_state(uuid) to authenticated;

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

  if v_reason is null and (
    select count(*)
    from public.introductory_inquiries q
    where q.parent_id = v_parent
      and (q.created_at at time zone 'Asia/Jerusalem')::date = v_today
  ) >= 8 then
    v_reason := 'daily_limit';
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
  'Creates one open inquiry for the signed-in parent. Enforces one live open inquiry per pair, a 24-hour cooldown after decline or cancellation, and eight new inquiries per parent per Asia/Jerusalem day. Direct RPC calls use the same checks.';

revoke all on function public.submit_introductory_inquiry(uuid, text) from public;
revoke all on function public.submit_introductory_inquiry(uuid, text) from anon;
revoke all on function public.submit_introductory_inquiry(uuid, text) from service_role;
grant execute on function public.submit_introductory_inquiry(uuid, text) to authenticated;

create or replace function public.cancel_introductory_inquiry(p_inquiry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.introductory_inquiries%rowtype;
begin
  if v_actor is null or p_inquiry_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_actor and p.role = 'parent'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_parent');
  end if;

  select *
    into v_row
  from public.introductory_inquiries q
  where q.id = p_inquiry_id
    and q.parent_id = v_actor;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_participant');
  end if;

  if v_row.status is distinct from 'open' then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'status', v_row.status);
  end if;

  if v_row.expires_at <= pg_catalog.now() then
    return jsonb_build_object('ok', false, 'reason', 'expired', 'status', 'expired');
  end if;

  update public.introductory_inquiries
     set status = 'cancelled'
   where id = v_row.id
     and parent_id = v_actor
     and status = 'open'
     and expires_at > pg_catalog.now();

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  begin
    perform public.contact_events_write(
      'inquiry_cancelled',
      v_row.parent_id,
      v_row.sitter_id,
      v_actor,
      'parent',
      v_row.id,
      null,
      'succeeded',
      null,
      't:cancelled:' || v_row.id::text
    );
  exception
    when others then
      null;
  end;

  return jsonb_build_object('ok', true, 'reason', null, 'inquiry_id', v_row.id, 'status', 'cancelled');
end;
$$;

comment on function public.cancel_introductory_inquiry(uuid) is
  'Parent-only. Cancels one open inquiry before expires_at. Does not delete the row and does not create a booking.';

revoke all on function public.cancel_introductory_inquiry(uuid) from public;
revoke all on function public.cancel_introductory_inquiry(uuid) from anon;
revoke all on function public.cancel_introductory_inquiry(uuid) from service_role;
grant execute on function public.cancel_introductory_inquiry(uuid) to authenticated;

create or replace function public.introductory_inquiries_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_body text;
  v_key text;
  v_user uuid;
begin
  if to_regprocedure('public.create_canonical_notification(uuid,text,text,text,jsonb,text)') is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_user := new.sitter_id;
    v_title := 'פניית היכרות';
    v_body := 'התקבלה פניית היכרות חדשה.';
    v_key := new.id::text;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status = 'cancelled' then
    v_user := new.sitter_id;
    v_title := 'הפנייה בוטלה';
    v_body := 'ההורה ביטל את פניית ההיכרות.';
    v_key := new.id::text || ':cancelled';
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    v_user := new.parent_id;
    v_key := new.id::text || ':' || new.status;
    v_title := case new.status
      when 'acknowledged' then 'אושר יצירת קשר'
      when 'declined' then 'הפנייה נדחתה'
      when 'expired' then 'הפנייה פגה'
      else 'עדכון לפניית היכרות'
    end;
    v_body := case new.status
      when 'acknowledged' then 'הבייביסיטרית אישרה יצירת קשר.'
      when 'declined' then 'הבייביסיטרית דחתה את הפנייה.'
      when 'expired' then 'הפנייה לא נענתה ופגה אחרי 72 שעות.'
      else 'יש עדכון לפניית ההיכרות.'
    end;
  else
    return new;
  end if;

  begin
    if tg_op = 'UPDATE'
       and old.status = 'open'
       and new.status is distinct from 'open' then
      update public.notifications
         set read_at = pg_catalog.now()
       where kind = 'introductory_inquiry'
         and read_at is null
         and dedupe_key = new.id::text;
    end if;
  exception
    when undefined_table or undefined_column then
      null;
  end;

  perform public.create_canonical_notification(
    v_user,
    'introductory_inquiry',
    v_title,
    v_body,
    jsonb_build_object(
      'inquiry_id', new.id,
      'parent_id', new.parent_id,
      'sitter_id', new.sitter_id,
      'status', case
        when new.status = 'open' and new.expires_at <= pg_catalog.now() then 'expired'
        else new.status
      end
    ),
    v_key
  );
  return new;
end;
$$;

revoke all on function public.introductory_inquiries_notify() from public;
revoke all on function public.introductory_inquiries_notify() from anon;
revoke all on function public.introductory_inquiries_notify() from authenticated;
revoke all on function public.introductory_inquiries_notify() from service_role;

notify pgrst, 'reload schema';
