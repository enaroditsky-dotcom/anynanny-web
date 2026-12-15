-- migrate: disable-transaction
-- Repair Search Broadcast notification Hebrew and the declined parent copy.
--
-- One transaction. The CLI comment above stops a second wrapper transaction.
-- Paste this whole file into the Supabase SQL editor, which is UTF-8.
-- From PowerShell, with a connection you already have (no password in the
-- command; use pgpass or the SQL editor):
--   $env:PGCLIENTENCODING = 'UTF8'
--   psql -v ON_ERROR_STOP=1 --set=client_encoding=UTF8 -f supabase/migrations/20261215161500_search_broadcast_notification_text.sql
-- Do not pipe Get-Content into psql.
--
-- Replaces submit_search_broadcast, respond_search_broadcast, and
-- cancel_search_broadcast. The only text change from
-- 20261213153000_search_broadcast.sql is the declined parent title and body.
-- Security definer, search_path, and the existing execute grants stay.
-- Does not create tables, drop columns, recreate policies, change table
-- privileges, or drop function overloads.
--
-- 20261215120000_search_broadcast_actionable.sql is already applied in
-- Production. Do not reapply it.
--
-- Then rewrites title and body on known search_broadcast and
-- search_broadcast_response rows when either field differs from the
-- canonical Hebrew for that kind and payload. Unknown kinds, unknown
-- statuses, and unknown decisions are left unchanged. Ids, payloads,
-- timestamps, read status, and dedupe keys are not written.
-- The statement is an UPDATE, not an INSERT, so an INSERT-only push
-- webhook does not run. Confirm that with the read-only preflight before
-- applying this file.
--
-- Not applied to Production by this change.
-- Does not change phone access or the activation gate.

begin;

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

  if not public.search_broadcast_enabled() then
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
    return public.search_broadcast_result(false, 'disabled', 0, 0, null);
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
    'הורה באזור שלך מחפש בייביסיטר!',
    'התקבלה פנייה מהורה שתנאי החיפוש שלו תואמים לפרופיל ולזמינות שלך.',
    jsonb_strip_nulls(jsonb_build_object(
      'broadcast_id', v_id,
      'city', nullif(btrim(coalesce(p_search_city, '')), ''),
      'booking_date', to_char((p_start_time at time zone 'Asia/Jerusalem'), 'YYYY-MM-DD'),
      'start_time', to_char((p_start_time at time zone 'Asia/Jerusalem'), 'HH24:MI'),
      'end_time', to_char((p_end_time at time zone 'Asia/Jerusalem'), 'HH24:MI')
    )),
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
  v_criteria jsonb;
  v_start timestamptz;
  v_end timestamptz;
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

  select broadcast.parent_id, broadcast.expires_at, broadcast.criteria
    into v_parent, v_expires, v_criteria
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

  v_start := nullif(v_criteria->>'start_time', '')::timestamptz;
  v_end := nullif(v_criteria->>'end_time', '')::timestamptz;

  insert into public.notifications (
    user_id, kind, title, body, payload, dedupe_key
  ) values (
    v_parent,
    'search_broadcast_response',
    case when v_decision = 'interested' then 'יש בייביסיטרית שמעוניינת!' else 'עדכון לגבי הפנייה שלך' end,
    case
      when v_decision = 'interested'
        then 'הבייביסיטרית הגיבה בחיוב לפנייה שלך וציינה שהיא פנויה ומעוניינת.'
      else 'הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה.'
    end,
    jsonb_strip_nulls(jsonb_build_object(
      'broadcast_id', p_broadcast_id,
      'sitter_id', v_sitter,
      'decision', v_decision,
      'booking_date', case
        when v_decision = 'interested' and v_start is not null
          then to_char((v_start at time zone 'Asia/Jerusalem'), 'YYYY-MM-DD')
      end,
      'end_booking_date', case
        when v_decision = 'interested' and v_end is not null
          then to_char((v_end at time zone 'Asia/Jerusalem'), 'YYYY-MM-DD')
      end,
      'start_time', case
        when v_decision = 'interested' and v_start is not null
          then to_char((v_start at time zone 'Asia/Jerusalem'), 'HH24:MI')
      end,
      'end_time', case
        when v_decision = 'interested' and v_end is not null
          then to_char((v_end at time zone 'Asia/Jerusalem'), 'HH24:MI')
      end,
      'expires_at', case when v_decision = 'interested' then v_expires end
    )),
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
  'Authorized recipient only. One interested or declined reply. No arrival time. Notifies the parent with the responding sitter id. Does not create a booking, inquiry, or broadcast_alerts row, and does not grant phone access.';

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


update public.notifications as notice
set
  title = expected.title,
  body = expected.body
from (
  select
    note.id,
    case
      when note.kind = 'search_broadcast'
        and coalesce(note.payload->>'status', '') = 'cancelled'
        then 'הפנייה בוטלה'
      when note.kind = 'search_broadcast'
        and coalesce(note.payload->>'status', '') = ''
        then 'הורה באזור שלך מחפש בייביסיטר!'
      when note.kind = 'search_broadcast_response'
        and note.payload->>'decision' = 'declined'
        then 'עדכון לגבי הפנייה שלך'
      when note.kind = 'search_broadcast_response'
        and note.payload->>'decision' = 'interested'
        then 'יש בייביסיטרית שמעוניינת!'
    end as title,
    case
      when note.kind = 'search_broadcast'
        and coalesce(note.payload->>'status', '') = 'cancelled'
        then 'הפנייה מחיפוש בוטלה. אין צורך להגיב.'
      when note.kind = 'search_broadcast'
        and coalesce(note.payload->>'status', '') = ''
        then 'התקבלה פנייה מהורה שתנאי החיפוש שלו תואמים לפרופיל ולזמינות שלך.'
      when note.kind = 'search_broadcast_response'
        and note.payload->>'decision' = 'declined'
        then 'הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה.'
      when note.kind = 'search_broadcast_response'
        and note.payload->>'decision' = 'interested'
        then 'הבייביסיטרית הגיבה בחיוב לפנייה שלך וציינה שהיא פנויה ומעוניינת.'
    end as body
  from public.notifications as note
  where note.kind in ('search_broadcast', 'search_broadcast_response')
) as expected
where notice.id = expected.id
  and expected.title is not null
  and expected.body is not null
  and (
    notice.title is distinct from expected.title
    or notice.body is distinct from expected.body
  );

notify pgrst, 'reload schema';

commit;
