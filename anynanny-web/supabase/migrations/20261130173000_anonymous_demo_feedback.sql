-- Anonymous interactive-demo questionnaire.
-- Do not apply until the product owner authorizes database deployment.
-- No user, profile, booking, payment, device, location, or IP column.
-- submission_id identifies one questionnaire attempt. It is not an account id.
--
-- This migration creates demo_feedback_private. It does not create, alter,
-- or revoke privileges on any existing schema, including private.
--
-- Scheduled retention is prepared in
-- 20261130184500_anonymous_demo_feedback_retention.sql and is not applied here.
-- Address digests older than one day are also deleted on the first hit of a new rate window.

create schema if not exists demo_feedback_private;

revoke all on schema demo_feedback_private from public;
revoke all on schema demo_feedback_private from anon;
revoke all on schema demo_feedback_private from authenticated;
revoke all on schema demo_feedback_private from service_role;

create table if not exists demo_feedback_private.demo_feedback_rate (
  bucket_hash text not null,
  window_start timestamptz not null,
  hits integer not null,
  constraint demo_feedback_rate_hits_check check (hits >= 0),
  constraint demo_feedback_rate_hash_check check (bucket_hash ~ '^[0-9a-f]{64}$'),
  primary key (bucket_hash, window_start)
);

comment on table demo_feedback_private.demo_feedback_rate is
  'Short-lived submit counters. bucket_hash is a server pepper digest, not an IP address, account, or device id.';

revoke all on table demo_feedback_private.demo_feedback_rate from public;
revoke all on table demo_feedback_private.demo_feedback_rate from anon;
revoke all on table demo_feedback_private.demo_feedback_rate from authenticated;
revoke all on table demo_feedback_private.demo_feedback_rate from service_role;

alter table demo_feedback_private.demo_feedback_rate enable row level security;

create table if not exists public.demo_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default pg_catalog.now(),
  demo_role text not null,
  entry_source text not null,
  clarity_rating integer not null,
  simplicity_rating integer not null,
  supports_sitter_rating boolean not null,
  supports_parent_rating boolean not null,
  questionnaire_version integer not null,
  submission_id uuid not null,
  constraint demo_feedback_role_check check (demo_role in ('parent', 'sitter')),
  constraint demo_feedback_source_check check (entry_source in ('app', 'marketing', 'direct')),
  constraint demo_feedback_clarity_check check (clarity_rating between 1 and 5),
  constraint demo_feedback_simplicity_check check (simplicity_rating between 1 and 5),
  constraint demo_feedback_version_check check (questionnaire_version = 1),
  constraint demo_feedback_submission_id_unique unique (submission_id)
);

comment on table public.demo_feedback is
  'Anonymous interactive-demo questionnaire. No account or booking link. Proposed retention is 24 months.';

create index if not exists demo_feedback_created_at_idx
  on public.demo_feedback (created_at);

create index if not exists demo_feedback_role_created_idx
  on public.demo_feedback (demo_role, created_at);

create index if not exists demo_feedback_source_created_idx
  on public.demo_feedback (entry_source, created_at);

alter table public.demo_feedback enable row level security;

revoke all on table public.demo_feedback from public;
revoke all on table public.demo_feedback from anon;
revoke all on table public.demo_feedback from authenticated;
revoke all on table public.demo_feedback from service_role;

-- No policies. anon, authenticated, and service_role have no table privileges.
-- Inserts happen only inside the security-definer function below.

create or replace function public.submit_demo_feedback(
  p_bucket_hash text,
  p_demo_role text,
  p_entry_source text,
  p_clarity_rating integer,
  p_simplicity_rating integer,
  p_supports_sitter_rating boolean,
  p_supports_parent_rating boolean,
  p_questionnaire_version integer,
  p_submission_id uuid
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing public.demo_feedback%rowtype;
  rate_window timestamptz;
  current_hits integer;
begin
  if auth.role() is distinct from 'service_role' then
    return 'forbidden';
  end if;

  if p_bucket_hash is null
     or p_demo_role is null
     or p_entry_source is null
     or p_bucket_hash !~ '^[0-9a-f]{64}$'
     or p_demo_role not in ('parent', 'sitter')
     or p_entry_source not in ('app', 'marketing', 'direct')
     or p_clarity_rating is null
     or p_clarity_rating < 1
     or p_clarity_rating > 5
     or p_simplicity_rating is null
     or p_simplicity_rating < 1
     or p_simplicity_rating > 5
     or p_supports_sitter_rating is null
     or p_supports_parent_rating is null
     or p_questionnaire_version is distinct from 1
     or p_submission_id is null
  then
    return 'invalid';
  end if;

  -- Serialize identical submission ids so the second request sees the first row
  -- and does not take another rate-limit slot.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_submission_id::text, 0));

  select * into existing
  from public.demo_feedback
  where public.demo_feedback.submission_id = p_submission_id;

  if found then
    if existing.demo_role = p_demo_role
       and existing.entry_source = p_entry_source
       and existing.clarity_rating = p_clarity_rating
       and existing.simplicity_rating = p_simplicity_rating
       and existing.supports_sitter_rating = p_supports_sitter_rating
       and existing.supports_parent_rating = p_supports_parent_rating
       and existing.questionnaire_version = p_questionnaire_version
    then
      return 'accepted';
    end if;
    return 'conflict';
  end if;

  rate_window := pg_catalog.to_timestamp(pg_catalog.floor(pg_catalog.date_part('epoch', pg_catalog.now()) / 600) * 600);
  insert into demo_feedback_private.demo_feedback_rate as rate (bucket_hash, window_start, hits)
  values (p_bucket_hash, rate_window, 1)
  on conflict (bucket_hash, window_start)
  do update set hits = rate.hits + 1
  returning hits into current_hits;

  if current_hits = 1 then
    delete from demo_feedback_private.demo_feedback_rate
    where demo_feedback_private.demo_feedback_rate.window_start < pg_catalog.now() - interval '1 day';
  end if;

  if current_hits > 5 then
    return 'rate_limited';
  end if;

  begin
    insert into public.demo_feedback (
      demo_role,
      entry_source,
      clarity_rating,
      simplicity_rating,
      supports_sitter_rating,
      supports_parent_rating,
      questionnaire_version,
      submission_id
    ) values (
      p_demo_role,
      p_entry_source,
      p_clarity_rating,
      p_simplicity_rating,
      p_supports_sitter_rating,
      p_supports_parent_rating,
      p_questionnaire_version,
      p_submission_id
    );
  exception
    when unique_violation then
      update demo_feedback_private.demo_feedback_rate
      set hits = demo_feedback_private.demo_feedback_rate.hits - 1
      where demo_feedback_private.demo_feedback_rate.bucket_hash = p_bucket_hash
        and demo_feedback_private.demo_feedback_rate.window_start = rate_window
        and demo_feedback_private.demo_feedback_rate.hits > 0;

      select * into existing
      from public.demo_feedback
      where public.demo_feedback.submission_id = p_submission_id;
      if found
         and existing.demo_role = p_demo_role
         and existing.entry_source = p_entry_source
         and existing.clarity_rating = p_clarity_rating
         and existing.simplicity_rating = p_simplicity_rating
         and existing.supports_sitter_rating = p_supports_sitter_rating
         and existing.supports_parent_rating = p_supports_parent_rating
         and existing.questionnaire_version = p_questionnaire_version
      then
        return 'accepted';
      end if;
      return 'conflict';
  end;

  return 'accepted';
end;
$$;

comment on function public.submit_demo_feedback(text, text, text, integer, integer, boolean, boolean, integer, uuid) is
  'Insert one anonymous demo questionnaire. Identical submission_id retries return accepted, do not update the row, and do not take another rate-limit slot.';

revoke all on function public.submit_demo_feedback(text, text, text, integer, integer, boolean, boolean, integer, uuid) from public;
revoke all on function public.submit_demo_feedback(text, text, text, integer, integer, boolean, boolean, integer, uuid) from anon;
revoke all on function public.submit_demo_feedback(text, text, text, integer, integer, boolean, boolean, integer, uuid) from authenticated;
grant execute on function public.submit_demo_feedback(text, text, text, integer, integer, boolean, boolean, integer, uuid) to service_role;

notify pgrst, 'reload schema';

-- Read-only reporting for an authorized SQL editor session. Do not run from the demo.
-- select count(*) as total_responses from public.demo_feedback;
-- select demo_role, count(*) as responses from public.demo_feedback group by demo_role order by demo_role;
-- select entry_source, count(*) as responses from public.demo_feedback group by entry_source order by entry_source;
-- select round(avg(clarity_rating)::numeric, 2) as average_clarity, round(avg(simplicity_rating)::numeric, 2) as average_simplicity from public.demo_feedback;
-- select clarity_rating, count(*) as responses from public.demo_feedback group by clarity_rating order by clarity_rating;
-- select simplicity_rating, count(*) as responses from public.demo_feedback group by simplicity_rating order by simplicity_rating;
-- select round(100.0 * avg(supports_sitter_rating::int), 1) as supports_sitter_rating_percent from public.demo_feedback;
-- select round(100.0 * avg(supports_parent_rating::int), 1) as supports_parent_rating_percent from public.demo_feedback;
-- select date_trunc('day', created_at at time zone 'Asia/Jerusalem') as day, count(*) as responses from public.demo_feedback group by 1 order by 1;
