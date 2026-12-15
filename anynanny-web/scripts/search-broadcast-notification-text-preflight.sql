-- Read-only Production preflight for
-- supabase/migrations/20261215161500_search_broadcast_notification_text.sql
--
-- Paste into the Supabase SQL editor. Every statement is a SELECT.
-- Do not apply the migration from this file.
-- Do not reapply 20261215120000_search_broadcast_actionable.sql.
-- It is already applied and registered in Production.

-- 1. Function signatures, security, and privileges.
select
  proc.proname as function_name,
  pg_get_function_identity_arguments(proc.oid) as arguments,
  pg_get_function_result(proc.oid) as result,
  proc.prosecdef as security_definer,
  proc.provolatile as volatility,
  proc.proconfig as config,
  proc.proacl as privileges
from pg_proc as proc
join pg_namespace as nsp on nsp.oid = proc.pronamespace
where nsp.nspname = 'public'
  and proc.proname in (
    'submit_search_broadcast',
    'respond_search_broadcast',
    'cancel_search_broadcast'
  )
order by proc.proname, arguments;

-- 2. Current function definitions. Compare the Hebrew literals with the
-- repair file before applying it. Definitions can be long.
select
  proc.proname as function_name,
  pg_get_function_identity_arguments(proc.oid) as arguments,
  pg_get_functiondef(proc.oid) as definition
from pg_proc as proc
join pg_namespace as nsp on nsp.oid = proc.pronamespace
where nsp.nspname = 'public'
  and proc.proname in (
    'submit_search_broadcast',
    'respond_search_broadcast',
    'cancel_search_broadcast'
  )
order by proc.proname, arguments;

-- 3. Notification rows whose title or body differs from the canonical
-- Hebrew for a known kind and payload. Unknown statuses and decisions
-- are counted separately and are not repaired.
with classified as (
  select
    note.kind,
    coalesce(note.payload->>'status', '') as status,
    note.payload->>'decision' as decision,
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
    end as expected_title,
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
    end as expected_body,
    note.title,
    note.body
  from public.notifications as note
  where note.kind in ('search_broadcast', 'search_broadcast_response')
)
select
  kind,
  status,
  decision,
  count(*) filter (where expected_title is null) as unknown_left_unchanged,
  count(*) filter (
    where expected_title is not null
      and (
        title is distinct from expected_title
        or body is distinct from expected_body
      )
  ) as rows_requiring_repair,
  count(*) filter (
    where expected_title is not null
      and title is not distinct from expected_title
      and body is not distinct from expected_body
  ) as already_canonical
from classified
group by kind, status, decision
order by kind, status, decision;

-- 4. Triggers on public.notifications, including UPDATE.
-- fires_on_update and function_mentions_delivery together mean a text
-- repair can start another push dispatch. An INSERT-only webhook does not
-- run for this UPDATE.
select
  tg.tgname as trigger_name,
  (tg.tgtype::integer & 4) <> 0 as fires_on_insert,
  (tg.tgtype::integer & 16) <> 0 as fires_on_update,
  (tg.tgtype::integer & 8) <> 0 as fires_on_delete,
  (tg.tgtype::integer & 2) <> 0 as fires_before,
  pg_get_triggerdef(tg.oid) as trigger_definition,
  fn_nsp.nspname as function_schema,
  fn.proname as function_name,
  pg_get_functiondef(fn.oid) ~* 'http_request|http_post|pg_net|webhook|push' as function_mentions_delivery
from pg_trigger as tg
join pg_class as tbl on tbl.oid = tg.tgrelid
join pg_namespace as tbl_nsp on tbl_nsp.oid = tbl.relnamespace
join pg_proc as fn on fn.oid = tg.tgfoid
join pg_namespace as fn_nsp on fn_nsp.oid = fn.pronamespace
where not tg.tgisinternal
  and tbl_nsp.nspname = 'public'
  and tbl.relname = 'notifications'
order by tg.tgname;

-- 5. Dashboard webhook storage, when this project exposes it.
-- An empty result does not prove there is no webhook. The trigger query
-- above is the database-side check. This only looks for the hooks table.
select
  nsp.nspname as schema_name,
  cls.relname as table_name
from pg_class as cls
join pg_namespace as nsp on nsp.oid = cls.relnamespace
where cls.relname = 'hooks'
  and nsp.nspname in ('supabase_functions', 'net');
