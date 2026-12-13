-- Parent search broadcast ("שלח לכולם").
--
-- Recipients are recomputed with list_public_sitters_search, then favorites,
-- block, suspension, and the verified-parent preference. The client does not
-- supply sitter ids. Sitters removed only by only_verified_parents are counted
-- separately and are not recipients.
--
-- The same search may be sent again when the client supplies a new
-- idempotency key. A retry of the same key returns the original row and does
-- not notify, grant a phone, or consume another daily slot.
-- A parent may create at most 3 broadcasts on one Asia/Jerusalem day.
-- The cap is taken under a parent advisory lock so concurrent submits cannot
-- pass it. Introductory inquiries and bookings are not part of this count.
--
-- Phone grant expiration is stored on the broadcast:
--   least(requested shift start, created_at + 72 hours)
-- contact_phone_access_state honors that timestamp.
--
-- Does not insert broadcast_alerts and does not reopen AnyNanny NOW.
-- Does not store a street address or a phone number.
--
-- Not applied to Production by this change.

create table if not exists public.search_broadcasts (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  criteria jsonb not null,
  recipient_count integer not null,
  excluded_verified_parent_count integer not null default 0,
  idempotency_key text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint search_broadcasts_recipient_count_positive check (recipient_count > 0),
  constraint search_broadcasts_excluded_count_nonnegative check (excluded_verified_parent_count >= 0),
  constraint search_broadcasts_idempotency_key_chk check (
    char_length(idempotency_key) between 1 and 80
    and idempotency_key ~ '^[A-Za-z0-9:_-]+$'
  )
);

comment on table public.search_broadcasts is
  'One parent send-to-all from search results. The same criteria may be stored again under a new idempotency key. Does not replace broadcast_alerts.';

comment on column public.search_broadcasts.criteria is
  'Search arguments used to recompute recipients. Not a uniqueness key.';

comment on column public.search_broadcasts.idempotency_key is
  'Client key for one submission attempt. A repeat of this key is not a new broadcast. A new key is an intentional send.';

comment on column public.search_broadcasts.excluded_verified_parent_count is
  'Sitters who matched the search and were otherwise eligible, excluded only because they accept requests from identity-verified parents and this parent is not verified.';

comment on column public.search_broadcasts.expires_at is
  'Broadcast phone grant ends at the earlier of the requested shift start and created_at plus 72 hours.';

alter table public.search_broadcasts
  add column if not exists excluded_verified_parent_count integer not null default 0;

alter table public.search_broadcasts
  add column if not exists idempotency_key text;

alter table public.search_broadcasts
  add column if not exists expires_at timestamptz;

update public.search_broadcasts
   set idempotency_key = gen_random_uuid()::text
 where idempotency_key is null;

update public.search_broadcasts
   set expires_at = least(
     coalesce((criteria->>'start_time')::timestamptz, created_at),
     created_at + interval '72 hours'
   )
 where expires_at is null;

alter table public.search_broadcasts
  alter column idempotency_key set not null;

alter table public.search_broadcasts
  alter column expires_at set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'search_broadcasts_idempotency_key_chk'
  ) then
    alter table public.search_broadcasts
      add constraint search_broadcasts_idempotency_key_chk
      check (
        char_length(idempotency_key) between 1 and 80
        and idempotency_key ~ '^[A-Za-z0-9:_-]+$'
      );
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'search_broadcasts_excluded_count_nonnegative'
  ) then
    alter table public.search_broadcasts
      add constraint search_broadcasts_excluded_count_nonnegative
      check (excluded_verified_parent_count >= 0);
  end if;
end $$;

create index if not exists search_broadcasts_parent_created_idx
  on public.search_broadcasts (parent_id, created_at desc);

create unique index if not exists search_broadcasts_parent_idempotency_uidx
  on public.search_broadcasts (parent_id, idempotency_key);

create table if not exists public.search_broadcast_recipients (
  broadcast_id uuid not null references public.search_broadcasts (id) on delete cascade,
  sitter_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (broadcast_id, sitter_id)
);

comment on table public.search_broadcast_recipients is
  'Sitters who were eligible for one search broadcast. The parent phone grant reads this table together with search_broadcasts.expires_at. It does not store phone numbers.';

create index if not exists search_broadcast_recipients_parent_sitter_idx
  on public.search_broadcast_recipients (parent_id, sitter_id);

alter table public.search_broadcasts enable row level security;
alter table public.search_broadcast_recipients enable row level security;

drop policy if exists search_broadcasts_select_own on public.search_broadcasts;
create policy search_broadcasts_select_own
  on public.search_broadcasts
  for select
  to authenticated
  using ((select auth.uid()) = parent_id);

drop policy if exists search_broadcast_recipients_select_own on public.search_broadcast_recipients;
create policy search_broadcast_recipients_select_own
  on public.search_broadcast_recipients
  for select
  to authenticated
  using ((select auth.uid()) = parent_id);

revoke all on table public.search_broadcasts from public, anon, authenticated, service_role;
revoke all on table public.search_broadcast_recipients from public, anon, authenticated, service_role;
grant select on table public.search_broadcasts to authenticated;
grant select on table public.search_broadcast_recipients to authenticated;

drop function if exists public.search_broadcast_match_sitter_ids(
  uuid, text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean
);

drop function if exists public.submit_search_broadcast(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean
);

-- ---------------------------------------------------------------------------
-- Matching. Not granted to clients.
-- Blocked, suspended, self, and non-favorites are removed before the
-- verification exclusion count. sitter_accepts_parent_request is false only
-- when the sitter requires a verified parent and this parent is not verified.
-- ---------------------------------------------------------------------------
create or replace function public.search_broadcast_match(
  p_parent uuid,
  p_search_nanny_id text,
  p_start_time timestamptz,
  p_end_time timestamptz,
  p_min_years_experience int,
  p_min_rating numeric,
  p_transport text,
  p_max_hourly_rate numeric,
  p_search_city text,
  p_service_type text,
  p_verified_only boolean,
  p_favorites_only boolean
) returns table (
  recipient_ids uuid[],
  excluded_verified_parent_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_parent is null
     or p_start_time is null
     or p_end_time is null
     or p_end_time <= p_start_time
     or p_start_time <= pg_catalog.now()
     or p_end_time <= pg_catalog.now() then
    return query select '{}'::uuid[], 0;
    return;
  end if;

  if nullif(btrim(coalesce(p_search_city, '')), '') is null
     and nullif(btrim(coalesce(p_search_nanny_id, '')), '') is null then
    return query select '{}'::uuid[], 0;
    return;
  end if;

  return query
  select
    coalesce(
      array_agg(distinct candidate.sitter_id) filter (
        where public.sitter_accepts_parent_request(candidate.sitter_id, p_parent)
      ),
      '{}'::uuid[]
    ),
    count(*) filter (
      where not public.sitter_accepts_parent_request(candidate.sitter_id, p_parent)
    )::integer
  from (
    select distinct matched.sitter_id
    from (
      select (nullif(btrim(item->>'id'), ''))::uuid as sitter_id
      from jsonb_array_elements(
        public.list_public_sitters_search(
          nullif(btrim(p_search_nanny_id), ''),
          p_start_time,
          p_end_time,
          greatest(coalesce(p_min_years_experience, 0), 0),
          p_min_rating,
          coalesce(nullif(btrim(p_transport), ''), 'all'),
          p_max_hourly_rate,
          nullif(btrim(p_search_city), ''),
          nullif(btrim(p_service_type), ''),
          coalesce(p_verified_only, false)
        )
      ) as item
    ) as matched
    where matched.sitter_id is not null
      and matched.sitter_id is distinct from p_parent
      and not public.is_account_suspended(matched.sitter_id)
      and not public.is_blocked_pair(p_parent, matched.sitter_id)
      and (
        not coalesce(p_favorites_only, false)
        or exists (
          select 1
          from public.parent_favorite_sitters fav
          where fav.parent_id = p_parent
            and fav.sitter_id = matched.sitter_id
        )
      )
  ) as candidate;
end;
$$;

comment on function public.search_broadcast_match(
  uuid, text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean
) is
  'Recipients, plus the count excluded only by only_verified_parents. Blocked and suspended sitters are not in that count. Not a client API.';

revoke all on function public.search_broadcast_match(
  uuid, text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean
) from public, anon, authenticated, service_role;

create or replace function public.search_broadcast_result(
  p_ok boolean,
  p_reason text,
  p_recipient_count integer,
  p_excluded_verified_parent_count integer,
  p_broadcast_id uuid
) returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'ok', p_ok,
    'reason', p_reason,
    'recipient_count', coalesce(p_recipient_count, 0),
    'excluded_verified_parent_count', coalesce(p_excluded_verified_parent_count, 0),
    'broadcast_id', p_broadcast_id
  );
$$;

revoke all on function public.search_broadcast_result(boolean, text, integer, integer, uuid)
  from public, anon, authenticated, service_role;

create or replace function public.preview_search_broadcast(
  p_search_nanny_id text default null,
  p_start_time timestamptz default null,
  p_end_time timestamptz default null,
  p_min_years_experience int default 0,
  p_min_rating numeric default null,
  p_transport text default 'all',
  p_max_hourly_rate numeric default null,
  p_search_city text default null,
  p_service_type text default null,
  p_verified_only boolean default false,
  p_favorites_only boolean default false
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_parent uuid := auth.uid();
  v_ids uuid[];
  v_excluded integer := 0;
  v_today integer := 0;
begin
  if v_parent is null then
    return public.search_broadcast_result(false, 'not_authorized', 0, 0, null);
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_parent and p.role = 'parent'
  ) then
    return public.search_broadcast_result(false, 'not_parent', 0, 0, null);
  end if;

  if public.is_account_suspended(v_parent) then
    return public.search_broadcast_result(false, 'suspended', 0, 0, null);
  end if;

  if p_start_time is null
     or p_end_time is null
     or p_end_time <= p_start_time
     or p_start_time <= pg_catalog.now()
     or p_end_time <= pg_catalog.now()
     or (
       nullif(btrim(coalesce(p_search_city, '')), '') is null
       and nullif(btrim(coalesce(p_search_nanny_id, '')), '') is null
     ) then
    return public.search_broadcast_result(false, 'invalid', 0, 0, null);
  end if;

  select match.recipient_ids, match.excluded_verified_parent_count
    into v_ids, v_excluded
  from public.search_broadcast_match(
    v_parent,
    p_search_nanny_id,
    p_start_time,
    p_end_time,
    p_min_years_experience,
    p_min_rating,
    p_transport,
    p_max_hourly_rate,
    p_search_city,
    p_service_type,
    p_verified_only,
    p_favorites_only
  ) as match;

  select count(*)::integer
    into v_today
  from public.search_broadcasts broadcast
  where broadcast.parent_id = v_parent
    and (broadcast.created_at at time zone 'Asia/Jerusalem')::date
      = (pg_catalog.now() at time zone 'Asia/Jerusalem')::date;

  if v_today >= 3 then
    return public.search_broadcast_result(
      false,
      'daily_limit',
      coalesce(cardinality(v_ids), 0),
      coalesce(v_excluded, 0),
      null
    );
  end if;

  return public.search_broadcast_result(
    true,
    null,
    coalesce(cardinality(v_ids), 0),
    coalesce(v_excluded, 0),
    null
  );
end;
$$;

comment on function public.preview_search_broadcast(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean
) is
  'Recipient count and verified-parent exclusion count. Does not notify, insert, or return sitter ids or phone numbers.';

revoke all on function public.preview_search_broadcast(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean
) from public, anon, authenticated, service_role;
grant execute on function public.preview_search_broadcast(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean
) to authenticated;

create or replace function public.submit_search_broadcast(
  p_search_nanny_id text default null,
  p_start_time timestamptz default null,
  p_end_time timestamptz default null,
  p_min_years_experience int default 0,
  p_min_rating numeric default null,
  p_transport text default 'all',
  p_max_hourly_rate numeric default null,
  p_search_city text default null,
  p_service_type text default null,
  p_verified_only boolean default false,
  p_favorites_only boolean default false,
  p_idempotency_key text default null
) returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_parent uuid := auth.uid();
  v_key text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_ids uuid[];
  v_excluded integer := 0;
  v_recipient_count integer := 0;
  v_today integer := 0;
  v_id uuid;
  v_created timestamptz;
  v_expires timestamptz;
  v_existing public.search_broadcasts%rowtype;
begin
  if v_parent is null then
    return public.search_broadcast_result(false, 'not_authorized', 0, 0, null);
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_parent and p.role = 'parent'
  ) then
    return public.search_broadcast_result(false, 'not_parent', 0, 0, null);
  end if;

  if public.is_account_suspended(v_parent) then
    return public.search_broadcast_result(false, 'suspended', 0, 0, null);
  end if;

  if v_key is null or v_key !~ '^[A-Za-z0-9:_-]{1,80}$' then
    return public.search_broadcast_result(false, 'invalid', 0, 0, null);
  end if;

  if p_start_time is null
     or p_end_time is null
     or p_end_time <= p_start_time
     or p_start_time <= pg_catalog.now()
     or p_end_time <= pg_catalog.now()
     or (
       nullif(btrim(coalesce(p_search_city, '')), '') is null
       and nullif(btrim(coalesce(p_search_nanny_id, '')), '') is null
     ) then
    return public.search_broadcast_result(false, 'invalid', 0, 0, null);
  end if;

  -- One parent at a time. Released on commit or rollback. Other parents are not locked.
  -- Inquiries and bookings use a different advisory key.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('anynanny.search_broadcast:' || v_parent::text, 0)
  );

  select broadcast.*
    into v_existing
  from public.search_broadcasts broadcast
  where broadcast.parent_id = v_parent
    and broadcast.idempotency_key = v_key;

  if found then
    return public.search_broadcast_result(
      true,
      'idempotent_replay',
      v_existing.recipient_count,
      v_existing.excluded_verified_parent_count,
      v_existing.id
    );
  end if;

  select match.recipient_ids, match.excluded_verified_parent_count
    into v_ids, v_excluded
  from public.search_broadcast_match(
    v_parent,
    p_search_nanny_id,
    p_start_time,
    p_end_time,
    p_min_years_experience,
    p_min_rating,
    p_transport,
    p_max_hourly_rate,
    p_search_city,
    p_service_type,
    p_verified_only,
    p_favorites_only
  ) as match;

  v_recipient_count := coalesce(cardinality(v_ids), 0);
  v_excluded := coalesce(v_excluded, 0);

  if v_recipient_count = 0 and v_excluded > 0 then
    return public.search_broadcast_result(false, 'verification_required', 0, v_excluded, null);
  end if;

  if v_recipient_count = 0 then
    return public.search_broadcast_result(false, 'no_recipients', 0, 0, null);
  end if;

  select count(*)::integer
    into v_today
  from public.search_broadcasts broadcast
  where broadcast.parent_id = v_parent
    and (broadcast.created_at at time zone 'Asia/Jerusalem')::date
      = (pg_catalog.now() at time zone 'Asia/Jerusalem')::date;

  if v_today >= 3 then
    return public.search_broadcast_result(false, 'daily_limit', v_recipient_count, v_excluded, null);
  end if;

  v_created := pg_catalog.now();
  v_expires := least(p_start_time, v_created + interval '72 hours');

  begin
    insert into public.search_broadcasts (
      parent_id,
      criteria,
      recipient_count,
      excluded_verified_parent_count,
      idempotency_key,
      expires_at,
      created_at
    )
    values (
      v_parent,
      jsonb_strip_nulls(jsonb_build_object(
        'search_nanny_id', nullif(btrim(p_search_nanny_id), ''),
        'start_time', p_start_time,
        'end_time', p_end_time,
        'min_years_experience', greatest(coalesce(p_min_years_experience, 0), 0),
        'min_rating', p_min_rating,
        'transport', coalesce(nullif(btrim(p_transport), ''), 'all'),
        'max_hourly_rate', p_max_hourly_rate,
        'search_city', nullif(btrim(p_search_city), ''),
        'service_type', nullif(btrim(p_service_type), ''),
        'verified_only', coalesce(p_verified_only, false),
        'favorites_only', coalesce(p_favorites_only, false)
      )),
      v_recipient_count,
      v_excluded,
      v_key,
      v_expires,
      v_created
    )
    returning id into v_id;
  exception
    when unique_violation then
      select broadcast.*
        into v_existing
      from public.search_broadcasts broadcast
      where broadcast.parent_id = v_parent
        and broadcast.idempotency_key = v_key;
      if not found then
        return public.search_broadcast_result(false, 'invalid', 0, 0, null);
      end if;
      return public.search_broadcast_result(
        true,
        'idempotent_replay',
        v_existing.recipient_count,
        v_existing.excluded_verified_parent_count,
        v_existing.id
      );
  end;

  insert into public.search_broadcast_recipients (broadcast_id, parent_id, sitter_id)
  select v_id, v_parent, sitter_id
  from unnest(v_ids) as sitter_id;

  insert into public.notifications (
    user_id,
    kind,
    title,
    body,
    payload,
    dedupe_key
  )
  select
    sitter_id,
    'search_broadcast',
    'פנייה מחיפוש',
    'משפחה פנתה אליך יחד עם בייביסיטריות שמתאימות לחיפוש שלה.',
    jsonb_build_object('broadcast_id', v_id),
    v_id::text
  from unnest(v_ids) as sitter_id
  on conflict (user_id, kind, dedupe_key) where dedupe_key is not null
  do nothing;

  return public.search_broadcast_result(true, null, v_recipient_count, v_excluded, v_id);
end;
$$;

comment on function public.submit_search_broadcast(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean, text
) is
  'Sends one search broadcast. Recomputes recipients. A later call with the same criteria creates another broadcast and notifies again when the idempotency key is new. The same key does not. Does not write broadcast_alerts or phone numbers.';

revoke all on function public.submit_search_broadcast(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean, text
) from public, anon, authenticated, service_role;
grant execute on function public.submit_search_broadcast(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean, boolean, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- Phone grant. Inquiry and booking grants stay ahead of every later check.
-- A finished shift still denies before a broadcast can grant, so a broadcast
-- does not reopen completion_window_not_approved. A broadcast grant also
-- requires phone_disclosure_immediate_allowed at reveal time (off, test, or
-- on). Submission still notifies recipients without reading that switch.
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

  if v_immediate and v_parent_allowed and exists (
    select 1
    from public.search_broadcast_recipients recipient
    join public.search_broadcasts broadcast
      on broadcast.id = recipient.broadcast_id
     and broadcast.parent_id = recipient.parent_id
    where recipient.parent_id = v_parent
      and recipient.sitter_id = p_sitter_id
      and broadcast.expires_at > pg_catalog.now()
  ) then
    return jsonb_build_object(
      'granted', true,
      'reason', 'search_broadcast',
      'inquiry_id', null,
      'booking_id', null
    );
  end if;

  return jsonb_build_object('granted', false, 'reason', 'none', 'inquiry_id', null, 'booking_id', null);
end;
$$;

comment on function public.contact_phone_access_state(uuid) is
  'Parent-only grant for one sitter. Acknowledged inquiries and approved or active bookings grant in every mode. A finished shift denies before a search-broadcast grant, so the broadcast does not reopen that denial. A search-broadcast recipient row grants only when phone_disclosure_immediate_allowed is true at this call and expires_at is still in the future. Open inquiries and pending bookings use that same switch. Block, suspension, and only_verified_parents deny. Does not read or return a phone number.';

revoke all on function public.contact_phone_access_state(uuid) from public;
revoke all on function public.contact_phone_access_state(uuid) from anon;
revoke all on function public.contact_phone_access_state(uuid) from service_role;
grant execute on function public.contact_phone_access_state(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Response lifecycle adapted from AnyNanny NOW.
-- Responses live on search_broadcast_responses, not broadcast_responses,
-- because the NOW deactivation trigger rejects new legacy response rows.
-- A response does not create a booking, an inquiry, or a broadcast_alerts row.
-- ---------------------------------------------------------------------------
create table if not exists public.search_broadcast_responses (
  broadcast_id uuid not null references public.search_broadcasts (id) on delete cascade,
  sitter_id uuid not null,
  parent_id uuid not null,
  decision text not null,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (broadcast_id, sitter_id),
  constraint search_broadcast_responses_decision_chk
    check (decision in ('interested', 'declined'))
);

alter table public.search_broadcast_responses
  drop column if exists arrival_range;

comment on table public.search_broadcast_responses is
  'Non-binding sitter reply to one search broadcast. Interested or declined. Does not reserve a shift.';

alter table public.search_broadcast_responses enable row level security;

drop policy if exists search_broadcast_responses_select_participant on public.search_broadcast_responses;
create policy search_broadcast_responses_select_participant
  on public.search_broadcast_responses
  for select
  to authenticated
  using ((select auth.uid()) = parent_id or (select auth.uid()) = sitter_id);

revoke all on table public.search_broadcast_responses from public, anon, authenticated, service_role;
grant select on table public.search_broadcast_responses to authenticated;

drop function if exists public.respond_search_broadcast(uuid, text, text);

create or replace function public.respond_search_broadcast(
  p_broadcast_id uuid,
  p_decision text
) returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_sitter uuid := auth.uid();
  v_parent uuid;
  v_expires timestamptz;
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_existing_decision text;
begin
  if v_sitter is null or p_broadcast_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authorized');
  end if;

  if not exists (
    select 1 from public.profiles profile
    where profile.id = v_sitter and profile.role = 'sitter'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_sitter');
  end if;

  if v_decision not in ('interested', 'declined') then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  if public.is_account_suspended(v_sitter) then
    return jsonb_build_object('ok', false, 'reason', 'suspended');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('anynanny.search_broadcast_response:' || p_broadcast_id::text || ':' || v_sitter::text, 0)
  );

  select response.decision
    into v_existing_decision
  from public.search_broadcast_responses response
  where response.broadcast_id = p_broadcast_id
    and response.sitter_id = v_sitter;

  if found then
    return jsonb_build_object(
      'ok', true,
      'reason', 'idempotent_replay',
      'decision', v_existing_decision
    );
  end if;

  select broadcast.parent_id, broadcast.expires_at
    into v_parent, v_expires
  from public.search_broadcasts broadcast
  where broadcast.id = p_broadcast_id;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_expires <= pg_catalog.now() then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  if not exists (
    select 1
    from public.search_broadcast_recipients recipient
    where recipient.broadcast_id = p_broadcast_id
      and recipient.sitter_id = v_sitter
      and recipient.parent_id = v_parent
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_recipient');
  end if;

  if public.is_account_suspended(v_parent) then
    return jsonb_build_object('ok', false, 'reason', 'suspended');
  end if;

  if public.is_blocked_pair(v_parent, v_sitter) then
    return jsonb_build_object('ok', false, 'reason', 'blocked');
  end if;

  if not public.sitter_accepts_parent_request(v_sitter, v_parent) then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;

  insert into public.search_broadcast_responses (
    broadcast_id, sitter_id, parent_id, decision
  ) values (
    p_broadcast_id, v_sitter, v_parent, v_decision
  );

  insert into public.notifications (
    user_id, kind, title, body, payload, dedupe_key
  ) values (
    v_parent,
    'search_broadcast_response',
    case when v_decision = 'interested' then 'בייביסיטרית מעוניינת' else 'הפנייה לא רלוונטית' end,
    case
      when v_decision = 'interested'
        then 'בייביסיטרית עדכנה שהיא מעוניינת. אפשר להמשיך בפנייה אישית או בבקשת משמרת. אין התחייבות ואין משמרת חדשה.'
      else 'בייביסיטרית עדכנה שהפנייה אינה רלוונטית עבורה. אין משמרת חדשה.'
    end,
    jsonb_build_object(
      'broadcast_id', p_broadcast_id,
      'sitter_id', v_sitter,
      'decision', v_decision
    ),
    p_broadcast_id::text || ':' || v_sitter::text
  );

  return jsonb_build_object(
    'ok', true,
    'reason', null,
    'decision', v_decision
  );
end;
$$;

comment on function public.respond_search_broadcast(uuid, text) is
  'Authorized recipient only. One interested or declined reply. No arrival time. Notifies the parent. Does not create a booking, inquiry, or broadcast_alerts row, and does not reveal an address.';

revoke all on function public.respond_search_broadcast(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.respond_search_broadcast(uuid, text) to authenticated;

create or replace function public.cancel_search_broadcast(p_broadcast_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_parent uuid := auth.uid();
  v_expires timestamptz;
begin
  if v_parent is null or p_broadcast_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authorized');
  end if;

  if not exists (
    select 1 from public.profiles profile
    where profile.id = v_parent and profile.role = 'parent'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_parent');
  end if;

  select broadcast.expires_at
    into v_expires
  from public.search_broadcasts broadcast
  where broadcast.id = p_broadcast_id
    and broadcast.parent_id = v_parent;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_expires <= pg_catalog.now() then
    return jsonb_build_object('ok', true, 'reason', 'already_closed');
  end if;

  update public.search_broadcasts
     set expires_at = pg_catalog.now()
   where id = p_broadcast_id
     and parent_id = v_parent;

  insert into public.notifications (
    user_id, kind, title, body, payload, dedupe_key
  )
  select
    recipient.sitter_id,
    'search_broadcast',
    'הפנייה בוטלה',
    'הפנייה מחיפוש בוטלה. אין צורך להגיב.',
    jsonb_build_object('broadcast_id', p_broadcast_id, 'status', 'cancelled'),
    'cancel:' || p_broadcast_id::text
  from public.search_broadcast_recipients recipient
  where recipient.broadcast_id = p_broadcast_id
    and recipient.parent_id = v_parent
  on conflict (user_id, kind, dedupe_key) where dedupe_key is not null
  do nothing;

  return jsonb_build_object('ok', true, 'reason', null);
end;
$$;

comment on function public.cancel_search_broadcast(uuid) is
  'Parent closes one own broadcast by expiring it. Stops later phone grants and responses. Does not delete history or write broadcast_alerts.';

revoke all on function public.cancel_search_broadcast(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.cancel_search_broadcast(uuid) to authenticated;

notify pgrst, 'reload schema';
