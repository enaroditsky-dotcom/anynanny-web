-- Introductory inquiries and contact-funnel events.
-- Does not change bookings, payments, notifications, or WhatsApp authorization.
-- Does not store or return phone numbers.
-- Do not apply until the product owner authorizes database deployment.
--
-- Timestamps are timestamptz (UTC). The 72-hour inquiry window is an absolute
-- interval, not a local calendar day.
--
-- Booking approved / rejected / withdrawn / expired / completed stay on
-- public.bookings. This migration does not copy that business state into
-- contact_events and does not add triggers on public.bookings.
--
-- Phone access after shift completion is intentionally not decided here.
-- contact_phone_access_state() does not grant on completed or post-shift
-- statuses and does not invent a retention window.

-- ---------------------------------------------------------------------------
-- 1. Introductory inquiries
-- ---------------------------------------------------------------------------
create table if not exists public.introductory_inquiries (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references auth.users (id) on delete cascade,
  sitter_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  status text not null default 'open',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  expires_at timestamptz not null default (pg_catalog.now() + interval '72 hours'),
  sitter_acted_at timestamptz,
  constraint introductory_inquiries_distinct_pair check (parent_id <> sitter_id),
  constraint introductory_inquiries_status_check check (
    status in ('open', 'acknowledged', 'declined', 'expired')
  ),
  constraint introductory_inquiries_body_check check (
    char_length(btrim(body)) between 1 and 1000
  ),
  constraint introductory_inquiries_expiry_after_create check (expires_at > created_at),
  constraint introductory_inquiries_acted_at_check check (
    (status = 'open' and sitter_acted_at is null)
    or (status = 'expired' and sitter_acted_at is null)
    or (status in ('acknowledged', 'declined') and sitter_acted_at is not null)
  )
);

comment on table public.introductory_inquiries is
  'Parent-to-sitter introductory inquiry. Not a booking. No shift date or reservation. body is the only message text and is never copied to contact_events.';

comment on column public.introductory_inquiries.status is
  'open: waiting. acknowledged: sitter chose מאשרת יצירת קשר. declined: sitter chose דוחה את הפנייה. expired: still open 72 hours after created_at. acknowledged and declined are terminal. expired is terminal.';

comment on column public.introductory_inquiries.expires_at is
  'UTC timestamp created_at + 72 hours. Set by trigger. Unanswered open rows move to expired only at or after this time.';

create unique index if not exists introductory_inquiries_one_open_pair_uidx
  on public.introductory_inquiries (parent_id, sitter_id)
  where status = 'open';

create index if not exists introductory_inquiries_parent_created_idx
  on public.introductory_inquiries (parent_id, created_at desc);

create index if not exists introductory_inquiries_sitter_status_idx
  on public.introductory_inquiries (sitter_id, status, created_at desc);

create index if not exists introductory_inquiries_open_expires_idx
  on public.introductory_inquiries (expires_at)
  where status = 'open';

-- ---------------------------------------------------------------------------
-- 2. Contact events
-- ---------------------------------------------------------------------------
create table if not exists public.contact_events (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default pg_catalog.now(),
  event_name text not null,
  parent_id uuid not null references auth.users (id) on delete cascade,
  sitter_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  actor_role text not null,
  inquiry_id uuid references public.introductory_inquiries (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  result text not null,
  reason_code text,
  dedupe_key text,
  constraint contact_events_distinct_pair check (parent_id <> sitter_id),
  constraint contact_events_actor_role_check check (actor_role in ('parent', 'sitter', 'system')),
  constraint contact_events_result_check check (result in ('attempted', 'succeeded', 'denied')),
  constraint contact_events_event_name_check check (
    event_name in (
      'profile_viewed',
      'inquiry_cta_clicked',
      'inquiry_submitted',
      'inquiry_submit_denied',
      'inquiry_acknowledged',
      'inquiry_declined',
      'inquiry_expired',
      'booking_cta_clicked',
      'booking_request_denied',
      'phone_mask_clicked',
      'phone_disclosure_succeeded',
      'phone_disclosure_denied',
      'phone_call_clicked',
      'whatsapp_clicked'
    )
  ),
  constraint contact_events_reason_code_check check (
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
      'completion_window_not_approved'
    )
  ),
  constraint contact_events_denied_has_reason check (
    result <> 'denied' or reason_code is not null
  ),
  constraint contact_events_dedupe_key_check check (
    dedupe_key is null
    or dedupe_key ~ '^(d:[0-9]{4}-[0-9]{2}-[0-9]{2}|u:[0-9a-f-]{36}|i:[0-9a-f-]{36}|t:[a-z_]+:[0-9a-f-]{36})$'
  )
);

comment on table public.contact_events is
  'Append-only contact funnel log. No phone digits, emails, names, WhatsApp URLs, inquiry text, or free-form metadata. Booking outcomes are read from public.bookings, not stored again here.';

comment on column public.contact_events.booking_id is
  'Optional link to an existing booking. ON DELETE SET NULL keeps the funnel row if that booking row is removed. This column does not copy booking status.';

comment on column public.contact_events.dedupe_key is
  'Server-shaped key only: d:YYYY-MM-DD, u:<uuid>, i:<uuid>, or t:<label>:<uuid>. Not a phone number or message.';

create unique index if not exists contact_events_dedupe_uidx
  on public.contact_events (parent_id, sitter_id, event_name, dedupe_key)
  where dedupe_key is not null;

create index if not exists contact_events_pair_time_idx
  on public.contact_events (parent_id, sitter_id, occurred_at desc);

create index if not exists contact_events_sitter_time_idx
  on public.contact_events (sitter_id, occurred_at desc);

create index if not exists contact_events_name_time_idx
  on public.contact_events (event_name, occurred_at desc);

create index if not exists contact_events_inquiry_idx
  on public.contact_events (inquiry_id)
  where inquiry_id is not null;

create index if not exists contact_events_booking_idx
  on public.contact_events (booking_id)
  where booking_id is not null;

create index if not exists contact_events_actor_idx
  on public.contact_events (actor_id)
  where actor_id is not null;

-- ---------------------------------------------------------------------------
-- 3. Privileges and RLS. No client policies. No broad SELECT.
-- ---------------------------------------------------------------------------
alter table public.introductory_inquiries enable row level security;
alter table public.contact_events enable row level security;

revoke all on table public.introductory_inquiries from public;
revoke all on table public.introductory_inquiries from anon;
revoke all on table public.introductory_inquiries from authenticated;
revoke all on table public.introductory_inquiries from service_role;

revoke all on table public.contact_events from public;
revoke all on table public.contact_events from anon;
revoke all on table public.contact_events from authenticated;
revoke all on table public.contact_events from service_role;

-- ---------------------------------------------------------------------------
-- 4. Inquiry row protection
-- ---------------------------------------------------------------------------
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
  else
    raise exception 'introductory inquiry status transition is not allowed'
      using errcode = 'P0001';
  end if;

  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists introductory_inquiries_before_write on public.introductory_inquiries;
create trigger introductory_inquiries_before_write
  before insert or update on public.introductory_inquiries
  for each row
  execute function public.introductory_inquiries_before_write();

revoke all on function public.introductory_inquiries_before_write() from public;
revoke all on function public.introductory_inquiries_before_write() from anon;
revoke all on function public.introductory_inquiries_before_write() from authenticated;
revoke all on function public.introductory_inquiries_before_write() from service_role;

-- ---------------------------------------------------------------------------
-- 5. Internal event writer. Not granted to client roles.
--    Sensitive authorization results are written only by the functions below.
-- ---------------------------------------------------------------------------
create or replace function public.contact_events_write(
  p_event_name text,
  p_parent_id uuid,
  p_sitter_id uuid,
  p_actor_id uuid,
  p_actor_role text,
  p_inquiry_id uuid,
  p_booking_id uuid,
  p_result text,
  p_reason_code text,
  p_dedupe_key text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  -- A parent JWT and the service role must not insert these. The later
  -- disclosure route has to replace this guard and write the event itself
  -- only after it has authorized that same request.
  if p_event_name in ('phone_disclosure_succeeded', 'phone_disclosure_denied') then
    raise exception 'phone disclosure events are not writable until a server disclosure path exists'
      using errcode = '42501';
  end if;

  insert into public.contact_events (
    event_name,
    parent_id,
    sitter_id,
    actor_id,
    actor_role,
    inquiry_id,
    booking_id,
    result,
    reason_code,
    dedupe_key
  )
  values (
    p_event_name,
    p_parent_id,
    p_sitter_id,
    p_actor_id,
    p_actor_role,
    p_inquiry_id,
    p_booking_id,
    p_result,
    p_reason_code,
    p_dedupe_key
  )
  on conflict (parent_id, sitter_id, event_name, dedupe_key) where dedupe_key is not null
  do nothing
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.contact_events_write(text, uuid, uuid, uuid, text, uuid, uuid, text, text, text) is
  'Internal funnel insert. Clients cannot execute it. Refuses phone_disclosure_succeeded and phone_disclosure_denied until a server disclosure path exists. Does not accept message text or phone numbers.';

revoke all on function public.contact_events_write(text, uuid, uuid, uuid, text, uuid, uuid, text, text, text) from public;
revoke all on function public.contact_events_write(text, uuid, uuid, uuid, text, uuid, uuid, text, text, text) from anon;
revoke all on function public.contact_events_write(text, uuid, uuid, uuid, text, uuid, uuid, text, text, text) from authenticated;
revoke all on function public.contact_events_write(text, uuid, uuid, uuid, text, uuid, uuid, text, text, text) from service_role;

-- ---------------------------------------------------------------------------
-- 6. Phone-access decision. Returns no phone number.
--    Inquiry grant: acknowledged only. open, declined, and expired do not grant.
--    An open row whose expires_at has passed does not grant before the expiry
--    job changes its status.
--    Booking grant matches WhatsApp handoff: approved, sitter_started,
--    parent_started, sitter_ended. pending, completed, rejected, and cancelled
--    do not grant.
--    Block and suspension deny access even when a grant row exists.
--    completed and post-shift statuses are not a grant. No after-completion
--    window is implemented.
-- ---------------------------------------------------------------------------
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
begin
  if v_parent is null or p_sitter_id is null or v_parent = p_sitter_id then
    return jsonb_build_object(
      'granted', false,
      'reason', 'not_authorized',
      'inquiry_id', null,
      'booking_id', null
    );
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_parent
      and p.role = 'parent'
  ) then
    return jsonb_build_object(
      'granted', false,
      'reason', 'not_parent',
      'inquiry_id', null,
      'booking_id', null
    );
  end if;

  if public.is_blocked_pair(v_parent, p_sitter_id) then
    return jsonb_build_object(
      'granted', false,
      'reason', 'blocked',
      'inquiry_id', null,
      'booking_id', null
    );
  end if;

  if public.is_account_suspended(v_parent) or public.is_account_suspended(p_sitter_id) then
    return jsonb_build_object(
      'granted', false,
      'reason', 'suspended',
      'inquiry_id', null,
      'booking_id', null
    );
  end if;

  select q.id
    into v_inquiry
  from public.introductory_inquiries q
  where q.parent_id = v_parent
    and q.sitter_id = p_sitter_id
    and case
      when q.status = 'open' and q.expires_at <= pg_catalog.now() then false
      when q.status = 'acknowledged' then true
      else false
    end
  order by q.created_at asc
  limit 1;

  if v_inquiry is not null then
    return jsonb_build_object(
      'granted', true,
      'reason', 'inquiry',
      'inquiry_id', v_inquiry,
      'booking_id', null
    );
  end if;

  select b.id
    into v_booking
  from public.bookings b
  where b.parent_id = v_parent
    and b.sitter_id = p_sitter_id
    and b.status in (
      'approved',
      'sitter_started',
      'parent_started',
      'sitter_ended'
    )
  order by b.created_at asc
  limit 1;

  if v_booking is not null then
    return jsonb_build_object(
      'granted', true,
      'reason', 'booking',
      'inquiry_id', null,
      'booking_id', v_booking
    );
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

  return jsonb_build_object(
    'granted', false,
    'reason', 'none',
    'inquiry_id', null,
    'booking_id', null
  );
end;
$$;

comment on function public.contact_phone_access_state(uuid) is
  'Parent-only phone grant decision for one sitter. Acknowledged inquiries and WhatsApp handoff booking statuses grant. Open, declined, expired, pending, rejected, cancelled, and completed do not. An open inquiry past expires_at does not grant before the expiry job runs. Does not read or return a phone number. completion_window_not_approved means a finished shift exists and no approved post-completion rule is implemented.';

revoke all on function public.contact_phone_access_state(uuid) from public;
revoke all on function public.contact_phone_access_state(uuid) from anon;
revoke all on function public.contact_phone_access_state(uuid) from service_role;
grant execute on function public.contact_phone_access_state(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Inquiry commands
-- ---------------------------------------------------------------------------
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
  v_id uuid;
  v_reason text;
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
    and q.status = 'open';

  if v_reason is null and v_existing is not null then
    v_reason := 'duplicate_open';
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
  'Creates one open inquiry for the signed-in parent. Requires a public, onboarded, unpaused, unsuspended sitter, then sitter_accepts_parent_request for only_verified_parents. Does not create a booking. A second open inquiry for the same pair is rejected.';

revoke all on function public.submit_introductory_inquiry(uuid, text) from public;
revoke all on function public.submit_introductory_inquiry(uuid, text) from anon;
revoke all on function public.submit_introductory_inquiry(uuid, text) from service_role;
grant execute on function public.submit_introductory_inquiry(uuid, text) to authenticated;

create or replace function public.respond_introductory_inquiry(
  p_inquiry_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.introductory_inquiries%rowtype;
  v_status text;
  v_event text;
begin
  if v_actor is null or p_inquiry_id is null or p_decision not in ('acknowledge', 'decline') then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select *
    into v_row
  from public.introductory_inquiries q
  where q.id = p_inquiry_id
    and q.sitter_id = v_actor;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_participant');
  end if;

  if v_row.status is distinct from 'open' then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'status', v_row.status);
  end if;

  v_status := case p_decision when 'acknowledge' then 'acknowledged' else 'declined' end;
  v_event := case p_decision when 'acknowledge' then 'inquiry_acknowledged' else 'inquiry_declined' end;

  update public.introductory_inquiries
     set status = v_status
   where id = v_row.id
     and status = 'open';

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  begin
    perform public.contact_events_write(
      v_event,
      v_row.parent_id,
      v_row.sitter_id,
      v_actor,
      'sitter',
      v_row.id,
      null,
      'succeeded',
      null,
      't:' || p_decision || ':' || v_row.id::text
    );
  exception
    when others then
      null;
  end;

  return jsonb_build_object('ok', true, 'reason', null, 'inquiry_id', v_row.id, 'status', v_status);
end;
$$;

comment on function public.respond_introductory_inquiry(uuid, text) is
  'Sitter-only. acknowledge = מאשרת יצירת קשר. decline = דוחה את הפנייה. Only from open. Does not create a booking.';

revoke all on function public.respond_introductory_inquiry(uuid, text) from public;
revoke all on function public.respond_introductory_inquiry(uuid, text) from anon;
revoke all on function public.respond_introductory_inquiry(uuid, text) from service_role;
grant execute on function public.respond_introductory_inquiry(uuid, text) to authenticated;

create or replace function public.read_own_introductory_inquiry(p_inquiry_id uuid)
returns table (
  id uuid,
  status text,
  body text,
  created_at timestamptz,
  expires_at timestamptz,
  sitter_acted_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select q.id, q.status, q.body, q.created_at, q.expires_at, q.sitter_acted_at
  from public.introductory_inquiries q
  where q.id = p_inquiry_id
    and auth.uid() is not null
    and (q.parent_id = auth.uid() or q.sitter_id = auth.uid());
$$;

comment on function public.read_own_introductory_inquiry(uuid) is
  'Returns one inquiry, including body, only to that inquiry''s parent or sitter. Not a table grant.';

revoke all on function public.read_own_introductory_inquiry(uuid) from public;
revoke all on function public.read_own_introductory_inquiry(uuid) from anon;
revoke all on function public.read_own_introductory_inquiry(uuid) from service_role;
grant execute on function public.read_own_introductory_inquiry(uuid) to authenticated;

create or replace function public.expire_introductory_inquiries()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_parent uuid;
  v_sitter uuid;
  v_count integer := 0;
begin
  for v_id, v_parent, v_sitter in
    update public.introductory_inquiries
       set status = 'expired'
     where status = 'open'
       and expires_at <= pg_catalog.now()
    returning id, parent_id, sitter_id
  loop
    v_count := v_count + 1;
    begin
      perform public.contact_events_write(
        'inquiry_expired',
        v_parent,
        v_sitter,
        null,
        'system',
        v_id,
        null,
        'succeeded',
        null,
        't:expired:' || v_id::text
      );
    exception
      when others then
        null;
    end;
  end loop;

  return v_count;
end;
$$;

comment on function public.expire_introductory_inquiries() is
  'Moves open inquiries to expired at or after expires_at. Not granted to authenticated. A failed event insert does not undo the status change.';

revoke all on function public.expire_introductory_inquiries() from public;
revoke all on function public.expire_introductory_inquiries() from anon;
revoke all on function public.expire_introductory_inquiries() from authenticated;
revoke all on function public.expire_introductory_inquiries() from service_role;

-- ---------------------------------------------------------------------------
-- 8. Client-safe click ingestion. Result for call/WhatsApp is computed here.
--    Clients cannot name a disclosure-success event.
-- ---------------------------------------------------------------------------
create or replace function public.record_contact_event(
  p_event_name text,
  p_sitter_id uuid,
  p_click_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent uuid := auth.uid();
  v_result text;
  v_reason text;
  v_inquiry uuid;
  v_booking uuid;
  v_state jsonb;
  v_dedupe text;
  v_known boolean;
begin
  if v_parent is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authorized');
  end if;

  if p_event_name not in (
    'profile_viewed',
    'inquiry_cta_clicked',
    'booking_cta_clicked',
    'phone_mask_clicked',
    'phone_call_clicked',
    'whatsapp_clicked'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_parent and p.role = 'parent'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_parent');
  end if;

  if p_sitter_id is null or p_sitter_id = v_parent then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  v_known := public.is_public_sitter(p_sitter_id)
    or exists (
      select 1
      from public.introductory_inquiries q
      where q.parent_id = v_parent
        and q.sitter_id = p_sitter_id
    )
    or exists (
      select 1
      from public.bookings b
      where b.parent_id = v_parent
        and b.sitter_id = p_sitter_id
    );

  if not v_known then
    return jsonb_build_object('ok', false, 'reason', 'sitter_not_found');
  end if;

  if p_event_name = 'profile_viewed' then
    v_dedupe := 'd:' || to_char(pg_catalog.now() at time zone 'Asia/Jerusalem', 'YYYY-MM-DD');
    v_result := 'succeeded';
    v_reason := null;
  elsif p_event_name in ('phone_call_clicked', 'whatsapp_clicked') then
    v_state := public.contact_phone_access_state(p_sitter_id);
    v_inquiry := nullif(v_state->>'inquiry_id', '')::uuid;
    v_booking := nullif(v_state->>'booking_id', '')::uuid;
    if coalesce((v_state->>'granted')::boolean, false) then
      v_result := 'succeeded';
      v_reason := null;
    else
      v_result := 'denied';
      v_reason := case v_state->>'reason'
        when 'blocked' then 'blocked'
        when 'suspended' then 'suspended'
        when 'completion_window_not_approved' then 'completion_window_not_approved'
        else 'not_authorized'
      end;
    end if;
    if p_click_id is not null then
      v_dedupe := 'u:' || p_click_id::text;
    end if;
  else
    v_result := 'attempted';
    v_reason := null;
    if p_click_id is not null then
      v_dedupe := 'u:' || p_click_id::text;
    end if;
  end if;

  begin
    perform public.contact_events_write(
      p_event_name,
      v_parent,
      p_sitter_id,
      v_parent,
      'parent',
      v_inquiry,
      v_booking,
      v_result,
      v_reason,
      v_dedupe
    );
  exception
    when others then
      return jsonb_build_object('ok', false, 'reason', 'invalid');
  end;

  return jsonb_build_object('ok', true, 'result', v_result, 'reason', v_reason);
end;
$$;

comment on function public.record_contact_event(text, uuid, uuid) is
  'Parent click and profile-view log. Rejects disclosure and inquiry outcome names. profile_viewed dedupes once per parent, sitter, and Asia/Jerusalem day. Call and WhatsApp clicks are not phone disclosure events and do not return a phone number.';

revoke all on function public.record_contact_event(text, uuid, uuid) from public;
revoke all on function public.record_contact_event(text, uuid, uuid) from anon;
revoke all on function public.record_contact_event(text, uuid, uuid) from service_role;
grant execute on function public.record_contact_event(text, uuid, uuid) to authenticated;

-- Phone disclosure events are intentionally not writable yet.
-- A signed-in parent uses the same JWT in the browser and on the server, so
-- granting any current role EXECUTE would let that parent record
-- phone_disclosure_succeeded without the server returning a number.
-- The later disclosure route must authorize the session, call
-- contact_phone_access_state, and only then insert the outcome from code
-- that a parent JWT cannot execute. No disclosure API is created here.

-- ---------------------------------------------------------------------------
-- 9. Admin report. Canonical public ids only. No inquiry body. No phone.
--    Legacy P- / AN- / CONS- values are returned unchanged.
-- ---------------------------------------------------------------------------
create or replace function public.list_contact_funnel_for_admin(
  p_parent_serial text default null,
  p_nanny_serial text default null,
  p_limit integer default 500
)
returns table (
  occurred_at timestamptz,
  event_name text,
  result text,
  reason_code text,
  parent_serial text,
  nanny_serial text,
  inquiry_id uuid,
  inquiry_status text,
  booking_id uuid
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_parent text := public.normalize_parent_public_id(p_parent_serial);
  v_sitter text := public.normalize_sitter_public_id(p_nanny_serial);
  v_limit integer := least(greatest(coalesce(p_limit, 500), 1), 1000);
begin
  if coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_parent_serial is not null and btrim(p_parent_serial) <> '' and v_parent is null then
    return;
  end if;
  if p_nanny_serial is not null and btrim(p_nanny_serial) <> '' and v_sitter is null then
    return;
  end if;

  return query
  select
    e.occurred_at,
    e.event_name,
    e.result,
    e.reason_code,
    public.normalize_parent_public_id(pp.parent_serial),
    public.normalize_sitter_public_id(sp.nanny_serial),
    e.inquiry_id,
    q.status,
    e.booking_id
  from public.contact_events e
  join public.profiles pp on pp.id = e.parent_id
  join public.profiles sp on sp.id = e.sitter_id
  left join public.introductory_inquiries q on q.id = e.inquiry_id
  where (v_parent is null or public.normalize_parent_public_id(pp.parent_serial) = v_parent)
    and (v_sitter is null or public.normalize_sitter_public_id(sp.nanny_serial) = v_sitter)
  order by e.occurred_at desc
  limit v_limit;
end;
$$;

comment on function public.list_contact_funnel_for_admin(text, text, integer) is
  'Service-role report. Labels are profiles.parent_serial and profiles.nanny_serial (RP-/RAN- or legacy P-/AN-/CONS-). No new id sequence. No message body or phone.';

revoke all on function public.list_contact_funnel_for_admin(text, text, integer) from public;
revoke all on function public.list_contact_funnel_for_admin(text, text, integer) from anon;
revoke all on function public.list_contact_funnel_for_admin(text, text, integer) from authenticated;

create or replace function public.list_introductory_inquiries_for_admin(
  p_parent_serial text default null,
  p_nanny_serial text default null,
  p_limit integer default 500
)
returns table (
  inquiry_id uuid,
  status text,
  created_at timestamptz,
  expires_at timestamptz,
  sitter_acted_at timestamptz,
  parent_serial text,
  nanny_serial text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_parent text := public.normalize_parent_public_id(p_parent_serial);
  v_sitter text := public.normalize_sitter_public_id(p_nanny_serial);
  v_limit integer := least(greatest(coalesce(p_limit, 500), 1), 1000);
begin
  if coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_parent_serial is not null and btrim(p_parent_serial) <> '' and v_parent is null then
    return;
  end if;
  if p_nanny_serial is not null and btrim(p_nanny_serial) <> '' and v_sitter is null then
    return;
  end if;

  return query
  select
    q.id,
    q.status,
    q.created_at,
    q.expires_at,
    q.sitter_acted_at,
    public.normalize_parent_public_id(pp.parent_serial),
    public.normalize_sitter_public_id(sp.nanny_serial)
  from public.introductory_inquiries q
  join public.profiles pp on pp.id = q.parent_id
  join public.profiles sp on sp.id = q.sitter_id
  where (v_parent is null or public.normalize_parent_public_id(pp.parent_serial) = v_parent)
    and (v_sitter is null or public.normalize_sitter_public_id(sp.nanny_serial) = v_sitter)
  order by q.created_at desc
  limit v_limit;
end;
$$;

comment on function public.list_introductory_inquiries_for_admin(text, text, integer) is
  'Service-role inquiry status report. Omits body. Public ids come from profiles.parent_serial and profiles.nanny_serial.';

revoke all on function public.list_introductory_inquiries_for_admin(text, text, integer) from public;
revoke all on function public.list_introductory_inquiries_for_admin(text, text, integer) from anon;
revoke all on function public.list_introductory_inquiries_for_admin(text, text, integer) from authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.expire_introductory_inquiries() to service_role';
    execute 'grant execute on function public.list_contact_funnel_for_admin(text, text, integer) to service_role';
    execute 'grant execute on function public.list_introductory_inquiries_for_admin(text, text, integer) to service_role';
  end if;
end $$;

-- Hourly expiry. 72 hours is enforced by expires_at; this job may run up to
-- one hour late. It does not touch bookings.
do $$
begin
  begin
    perform cron.unschedule('anynanny-expire-introductory-inquiries');
  exception
    when undefined_function then
      null;
    when others then
      null;
  end;

  begin
    perform cron.schedule(
      'anynanny-expire-introductory-inquiries',
      '17 * * * *',
      'select public.expire_introductory_inquiries();'
    );
  exception
    when undefined_function then
      raise notice 'cron.schedule is unavailable. Schedule select public.expire_introductory_inquiries(); hourly.';
    when others then
      raise notice 'Could not schedule anynanny-expire-introductory-inquiries (%).', sqlerrm;
  end;
end $$;

notify pgrst, 'reload schema';
