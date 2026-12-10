import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const container = "anynanny-inquiry-sql-test";

function docker(args: string[], input?: string, timeoutMs?: number): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn("docker", args, { cwd: root, windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = timeoutMs
      ? setTimeout(() => {
          child.kill();
          reject(new Error(`docker ${args.join(" ")} timed out`));
        }, timeoutMs)
      : null;
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      if (code === 0) resolvePromise(`${stdout}${stderr}`);
      else reject(new Error(`docker ${args.join(" ")} failed (${code}): ${stderr || stdout}`));
    });
    child.stdin.end(input ?? "");
  });
}

type SqlSession = {
  query(sql: string): Promise<string>;
  denied(sql: string): Promise<string>;
};

let sqlSession: SqlSession | null = null;

function psql(sql: string, args: string[] = []): Promise<string> {
  if (sqlSession) return sqlSession.query(sql);
  return docker(
    ["exec", "-e", "PGCONNECT_TIMEOUT=5", "-i", container, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", ...args],
    sql
  );
}

function deniedSql(sql: string): Promise<string> {
  if (sqlSession) return sqlSession.denied(sql);
  return docker(
    ["exec", "-i", container, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1"],
    sql
  ).then(
    () => "allowed",
    (error: Error) => error.message
  );
}

function formatSqlCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  if (value instanceof Date) return value.toISOString();
  return JSON.stringify(value);
}

function formatSqlResults(results: unknown): string {
  const list = Array.isArray(results) ? results : [results];
  const lines: string[] = [];
  for (const result of list) {
    if (!result || typeof result !== "object") continue;
    const rows = (result as { rows?: unknown[] }).rows;
    const fields = (result as { fields?: { name: string }[] }).fields;
    if (!Array.isArray(rows) || !Array.isArray(fields)) continue;
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const record = row as Record<string, unknown>;
      lines.push(fields.map((field) => formatSqlCell(record[field.name])).join("|"));
    }
  }
  return lines.join("\n");
}

function pgliteSession(db: PGlite): SqlSession {
  return {
    async query(sql: string) {
      await db.exec("reset role");
      return formatSqlResults(await db.exec(sql));
    },
    async denied(sql: string) {
      try {
        await db.exec("reset role");
        await db.exec(sql);
        return "allowed";
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    }
  };
}

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

const fixture = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create or replace function auth.role() returns text language sql stable as $$
  select current_user::text
$$;
grant usage on schema auth to public;
grant execute on all functions in schema auth to public;

do $$ begin
  create role authenticated;
exception when duplicate_object then null;
end $$;
do $$ begin
  create role anon;
exception when duplicate_object then null;
end $$;
do $$ begin
  create role service_role;
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id),
  role text,
  phone text,
  first_name text,
  parent_serial text,
  public_id text,
  suspended_at timestamptz
);
create table if not exists public.sitter_profiles (
  id uuid primary key references auth.users (id),
  is_public boolean,
  onboarding_completed_at timestamptz,
  is_paused boolean,
  first_name text,
  nanny_serial text
);
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references auth.users (id),
  sitter_id uuid not null references auth.users (id),
  booking_date date not null,
  start_time timestamptz not null,
  end_time timestamptz not null,
  status text not null default 'pending',
  booking_source text not null default 'direct',
  hourly_rate_nis numeric,
  payment_status text not null default 'unpaid',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_end_after_start check (end_time > start_time),
  constraint bookings_parent_sitter_distinct check (parent_id <> sitter_id)
);
alter table public.bookings enable row level security;
drop policy if exists bookings_insert_parent on public.bookings;
create policy bookings_insert_parent on public.bookings
  for insert to authenticated
  with check (parent_id = auth.uid());
grant usage on schema public to authenticated, anon, service_role;
grant insert on table public.bookings to authenticated;

create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.is_account_suspended(p_user uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.sitter_accepts_parent_request(p_sitter uuid, p_parent uuid)
returns boolean language sql stable as $$ select true $$;
create or replace function public.is_public_sitter(p_sitter uuid)
returns boolean language sql stable as $$
  select exists (
    select 1 from public.sitter_profiles sp
    where sp.id = p_sitter and coalesce(sp.is_public, false) = true
  )
$$;
create or replace function public.parent_has_unresolved_payment_dispute(p_parent uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.sitter_window_is_available(p_sitter uuid, p_start timestamptz, p_end timestamptz)
returns boolean language sql stable as $$
  select p_end > p_start
$$;
`;

const checks = `
create table public.test_blocks (a uuid, b uuid);
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable as $$
  select exists (
    select 1 from public.test_blocks t
    where (t.a = p_a and t.b = p_b) or (t.a = p_b and t.b = p_a)
  )
$$;

insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222'),
  ('33333333-3333-4333-8333-333333333333'),
  ('44444444-4444-4444-8444-444444444444');
insert into public.profiles (id, role, phone, first_name) values
  ('11111111-1111-4111-8111-111111111111', 'parent', null, 'Parent'),
  ('22222222-2222-4222-8222-222222222222', 'sitter', '0501234567', 'Sitter'),
  ('33333333-3333-4333-8333-333333333333', 'parent', null, 'Other'),
  ('44444444-4444-4444-8444-444444444444', 'parent', null, 'Booker');
insert into public.sitter_profiles (id, is_public, onboarding_completed_at, is_paused, first_name)
values ('22222222-2222-4222-8222-222222222222', true, now(), false, 'Sitter');

do $$
begin
  if public.phone_disclosure_mode() is distinct from 'off' then
    raise exception 'default phone disclosure mode is not off';
  end if;
  if (public.set_phone_disclosure_mode('on')->>'mode') is distinct from 'on' then
    raise exception 'could not set phone disclosure mode on for the existing grant checks';
  end if;
end $$;

do $$
declare
  i integer;
  sid uuid;
  parent uuid := '44444444-4444-4444-8444-444444444444';
begin
  for i in 1..9 loop
    sid := ('55555555-5555-4555-8555-5555555555' || lpad(i::text, 2, '0'))::uuid;
    insert into auth.users (id) values (sid);
    insert into public.profiles (id, role, phone, first_name) values (sid, 'sitter', '0501234567', 'S' || i);
    insert into public.sitter_profiles (id, is_public, onboarding_completed_at, is_paused, first_name)
    values (sid, true, now(), false, 'S' || i);
  end loop;
end $$;

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
do $$
declare
  v jsonb;
  phone jsonb;
  kept integer;
begin
  v := public.submit_introductory_inquiry('22222222-2222-4222-8222-222222222222', 'שלום');
  if coalesce((v->>'ok')::boolean, false) is not true then
    raise exception 'inquiry submit failed: %', v;
  end if;
  phone := public.reveal_granted_contact_phone('22222222-2222-4222-8222-222222222222');
  if phone->>'phone' is distinct from '0501234567' then
    raise exception 'open inquiry did not reveal phone: %', phone;
  end if;

  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
  phone := public.reveal_granted_contact_phone('22222222-2222-4222-8222-222222222222');
  if phone->>'phone' is not null then
    raise exception 'other parent received a phone: %', phone;
  end if;

  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
  v := public.cancel_introductory_inquiry((v->>'inquiry_id')::uuid);
  if v->>'status' is distinct from 'cancelled' then
    raise exception 'cancel failed: %', v;
  end if;
  phone := public.reveal_granted_contact_phone('22222222-2222-4222-8222-222222222222');
  if phone->>'phone' is not null then
    raise exception 'cancelled inquiry still revealed a phone: %', phone;
  end if;
  v := public.submit_introductory_inquiry('22222222-2222-4222-8222-222222222222', 'שוב');
  if coalesce((v->>'ok')::boolean, false) is not true then
    raise exception 'cancelled inquiry blocked a new inquiry: %', v;
  end if;
  if v->>'reason' = 'cooldown' then
    raise exception 'cooldown still blocked a new inquiry: %', v;
  end if;

  select count(*) into kept from public.introductory_inquiries
  where parent_id = '11111111-1111-4111-8111-111111111111'
    and sitter_id = '22222222-2222-4222-8222-222222222222'
    and status = 'cancelled';
  if kept <> 1 then
    raise exception 'cancelled inquiry was deleted, count %', kept;
  end if;
end $$;

select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', false);
do $$
declare
  i integer;
  sid uuid;
  v jsonb;
begin
  for i in 1..8 loop
    sid := ('55555555-5555-4555-8555-5555555555' || lpad(i::text, 2, '0'))::uuid;
    v := public.submit_introductory_inquiry(sid, 'פנייה ' || i);
    if coalesce((v->>'ok')::boolean, false) is not true then
      raise exception 'inquiry % failed: %', i, v;
    end if;
  end loop;
  sid := '55555555-5555-4555-8555-555555555509'::uuid;
  v := public.submit_introductory_inquiry(sid, 'יותר מדי');
  if v->>'reason' is distinct from 'daily_limit' then
    raise exception 'expected inquiry daily_limit, got %', v;
  end if;
  v := public.submit_booking_request(
    '22222222-2222-4222-8222-222222222222',
    current_date,
    now() + interval '2 days',
    now() + interval '2 days 3 hours',
    80,
    'direct'
  );
  if v->>'reason' is distinct from 'daily_limit' then
    raise exception 'expected booking daily_limit, got %', v;
  end if;
end $$;

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
do $$
declare
  v jsonb;
begin
  v := public.submit_booking_request(
    '22222222-2222-4222-8222-222222222222',
    current_date,
    now() + interval '3 days',
    now() + interval '3 days 2 hours',
    90,
    'direct'
  );
  if v->>'status' is distinct from 'pending' then
    raise exception 'booking request failed: %', v;
  end if;
  if (public.reveal_granted_contact_phone('22222222-2222-4222-8222-222222222222')->>'phone')
     is distinct from '0501234567' then
    raise exception 'pending booking did not reveal the phone';
  end if;
  insert into public.test_blocks (a, b) values
    ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
  if (public.reveal_granted_contact_phone('22222222-2222-4222-8222-222222222222')->>'phone') is not null then
    raise exception 'blocked pair still revealed a phone';
  end if;
  v := public.submit_booking_request(
    '22222222-2222-4222-8222-222222222222',
    current_date,
    now() + interval '4 days',
    now() + interval '4 days 2 hours',
    90,
    'direct'
  );
  if v->>'reason' is distinct from 'blocked' then
    raise exception 'blocked pair still created a booking: %', v;
  end if;
end $$;

select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);

create or replace function public.sitter_window_is_available(p_sitter uuid, p_start timestamptz, p_end timestamptz)
returns boolean language sql stable as $$ select false $$;
do $$
declare
  v jsonb;
begin
  v := public.submit_booking_request(
    '22222222-2222-4222-8222-222222222222', current_date,
    now() + interval '5 days', now() + interval '5 days 2 hours', 80, 'direct'
  );
  if v->>'reason' is distinct from 'unavailable' then
    raise exception 'unavailable window was accepted: %', v;
  end if;
end $$;

create or replace function public.sitter_window_is_available(p_sitter uuid, p_start timestamptz, p_end timestamptz)
returns boolean language sql stable as $$ select p_end > p_start $$;
create or replace function public.sitter_accepts_parent_request(p_sitter uuid, p_parent uuid)
returns boolean language sql stable as $$ select false $$;
do $$
declare
  v jsonb;
begin
  v := public.submit_booking_request(
    '22222222-2222-4222-8222-222222222222', current_date,
    now() + interval '5 days', now() + interval '5 days 2 hours', 80, 'direct'
  );
  if v->>'reason' is distinct from 'unverified_parent' then
    raise exception 'verified-parent preference was bypassed: %', v;
  end if;
end $$;

create or replace function public.sitter_accepts_parent_request(p_sitter uuid, p_parent uuid)
returns boolean language sql stable as $$ select true $$;
create or replace function public.is_account_suspended(p_user uuid)
returns boolean language sql stable as $$
  select p_user = '22222222-2222-4222-8222-222222222222'::uuid
$$;
do $$
declare
  v jsonb;
begin
  v := public.submit_booking_request(
    '22222222-2222-4222-8222-222222222222', current_date,
    now() + interval '5 days', now() + interval '5 days 2 hours', 80, 'direct'
  );
  if v->>'reason' is distinct from 'suspended' then
    raise exception 'suspended sitter was accepted: %', v;
  end if;
end $$;

create or replace function public.is_account_suspended(p_user uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.parent_has_unresolved_payment_dispute(p_parent uuid)
returns boolean language sql stable as $$ select true $$;
do $$
declare
  v jsonb;
begin
  v := public.submit_booking_request(
    '22222222-2222-4222-8222-222222222222', current_date,
    now() + interval '5 days', now() + interval '5 days 2 hours', 80, 'direct'
  );
  if v->>'reason' is distinct from 'payment_dispute' then
    raise exception 'payment dispute was bypassed: %', v;
  end if;
  v := public.submit_booking_request(
    '22222222-2222-4222-8222-222222222222', current_date,
    now() + interval '5 days', now() + interval '5 days 2 hours', 80, 'approved'
  );
  if v->>'reason' is distinct from 'invalid' then
    raise exception 'non-request source was accepted: %', v;
  end if;
end $$;

insert into auth.users (id) values
  ('16161616-1616-4161-8161-161616161616'),
  ('17171717-1717-4171-8171-171717171717'),
  ('18181818-1818-4181-8181-181818181818'),
  ('19191919-1919-4191-8191-191919191919'),
  ('1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a');
insert into public.profiles (id, role, phone, first_name) values
  ('16161616-1616-4161-8161-161616161616', 'parent', null, 'ModeParent'),
  ('17171717-1717-4171-8171-171717171717', 'sitter', '0500000011', 'ModeSitter'),
  ('18181818-1818-4181-8181-181818181818', 'parent', null, 'BookParent'),
  ('19191919-1919-4191-8191-191919191919', 'sitter', '0500000022', 'BookSitter'),
  ('1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a', 'parent', null, 'Outsider');
insert into public.sitter_profiles (id, is_public, onboarding_completed_at, is_paused, first_name) values
  ('17171717-1717-4171-8171-171717171717', true, now(), false, 'ModeSitter'),
  ('19191919-1919-4191-8191-191919191919', true, now(), false, 'BookSitter');

do $$
declare
  parent uuid := '16161616-1616-4161-8161-161616161616';
  sitter uuid := '17171717-1717-4171-8171-171717171717';
  book_parent uuid := '18181818-1818-4181-8181-181818181818';
  book_sitter uuid := '19191919-1919-4191-8191-191919191919';
  outsider uuid := '1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a';
  v jsonb;
  phone jsonb;
  inquiry_id uuid;
begin
  if (public.set_phone_disclosure_mode('off')->>'mode') is distinct from 'off' then
    raise exception 'could not set phone disclosure mode off';
  end if;

  perform set_config('request.jwt.claim.sub', parent::text, false);
  v := public.submit_introductory_inquiry(sitter, 'בדיקת מצב');
  if coalesce((v->>'ok')::boolean, false) is not true then
    raise exception 'mode inquiry failed: %', v;
  end if;
  inquiry_id := (v->>'inquiry_id')::uuid;
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is not null then
    raise exception 'off mode revealed an open inquiry phone: %', phone;
  end if;

  perform public.set_phone_disclosure_mode('test');
  perform public.set_phone_disclosure_test_participant(parent, true);
  perform public.set_phone_disclosure_test_participant(sitter, true);
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is not null then
    raise exception 'test mode revealed a phone that is not on the synthetic list: %', phone;
  end if;

  if (public.set_phone_disclosure_synthetic_phone('050-000-0011', true)->>'ok')::boolean is not true then
    raise exception 'synthetic phone registration failed';
  end if;
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is distinct from '0500000011' then
    raise exception 'test mode did not reveal the synthetic phone: %', phone;
  end if;

  perform public.set_phone_disclosure_test_participant(parent, false);
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is not null then
    raise exception 'test mode revealed a phone without a designated parent: %', phone;
  end if;
  perform public.set_phone_disclosure_test_participant(parent, true);

  update public.profiles set phone = '0501234567' where id = sitter;
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is not null then
    raise exception 'test mode revealed a stored phone that is not synthetic: %', phone;
  end if;

  perform set_config('request.jwt.claim.sub', outsider::text, false);
  v := public.submit_introductory_inquiry(sitter, 'חשבון שאינו בבדיקה');
  if coalesce((v->>'ok')::boolean, false) is not true then
    raise exception 'outsider inquiry failed: %', v;
  end if;
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is not null then
    raise exception 'test mode revealed a phone to an undesignated parent: %', phone;
  end if;

  perform public.set_phone_disclosure_mode('on');
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is distinct from '0501234567' then
    raise exception 'on mode did not reveal the stored phone: %', phone;
  end if;

  perform public.set_phone_disclosure_mode('off');
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is not null then
    raise exception 'off mode still revealed an open inquiry: %', phone;
  end if;

  update public.introductory_inquiries
     set status = 'acknowledged'
   where id = inquiry_id;
  perform set_config('request.jwt.claim.sub', parent::text, false);
  phone := public.reveal_granted_contact_phone(sitter);
  if phone->>'phone' is distinct from '0501234567' then
    raise exception 'off mode did not keep the acknowledged inquiry grant: %', phone;
  end if;

  insert into public.bookings (
    parent_id, sitter_id, booking_date, start_time, end_time, status, hourly_rate_nis
  ) values (
    book_parent, book_sitter, current_date,
    now() + interval '6 days', now() + interval '6 days 2 hours',
    'pending', 80
  );
  perform set_config('request.jwt.claim.sub', book_parent::text, false);
  phone := public.reveal_granted_contact_phone(book_sitter);
  if phone->>'phone' is not null then
    raise exception 'off mode revealed a pending booking phone: %', phone;
  end if;

  perform public.set_phone_disclosure_mode('on');
  phone := public.reveal_granted_contact_phone(book_sitter);
  if phone->>'phone' is distinct from '0500000022' then
    raise exception 'on mode did not reveal a pending booking phone: %', phone;
  end if;

  perform public.set_phone_disclosure_mode('off');
  update public.bookings
     set status = 'approved'
   where parent_id = book_parent
     and sitter_id = book_sitter
     and status = 'pending';
  phone := public.reveal_granted_contact_phone(book_sitter);
  if phone->>'phone' is distinct from '0500000022' then
    raise exception 'off mode did not keep the approved booking grant: %', phone;
  end if;

  if (public.set_phone_disclosure_mode('everyone')->>'ok')::boolean is not false then
    raise exception 'an invalid phone disclosure mode was accepted';
  end if;
  if public.phone_disclosure_mode() is distinct from 'off' then
    raise exception 'an invalid mode changed the phone disclosure setting';
  end if;
end $$;

do $$
begin
  if has_function_privilege('authenticated', 'public.set_phone_disclosure_mode(text)', 'execute')
     or has_function_privilege('anon', 'public.set_phone_disclosure_mode(text)', 'execute')
     or has_function_privilege('authenticated', 'public.set_phone_disclosure_test_participant(uuid,boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.set_phone_disclosure_synthetic_phone(text,boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.phone_disclosure_immediate_allowed(uuid,uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.phone_disclosure_admin_state()', 'execute')
     or has_table_privilege('authenticated', 'public.phone_disclosure_activation', 'select')
     or has_table_privilege('authenticated', 'public.phone_disclosure_activation', 'update')
     or has_table_privilege('authenticated', 'public.phone_disclosure_test_participants', 'insert')
     or has_table_privilege('authenticated', 'public.phone_disclosure_synthetic_phones', 'insert')
     or has_table_privilege('anon', 'public.phone_disclosure_activation', 'select')
     or has_table_privilege('service_role', 'public.phone_disclosure_activation', 'update')
  then
    raise exception 'a regular role can read or change phone disclosure activation';
  end if;
  if has_function_privilege('service_role', 'public.set_phone_disclosure_mode(text)', 'execute') is not true
     or has_function_privilege('service_role', 'public.phone_disclosure_admin_state()', 'execute') is not true
  then
    raise exception 'the admin service role cannot operate the phone disclosure mode';
  end if;

  execute 'set local role authenticated';
  begin
    perform public.set_phone_disclosure_mode('on');
    raise exception 'authenticated changed the phone disclosure mode';
  exception
    when insufficient_privilege then
      null;
  end;
  begin
    update public.phone_disclosure_activation set mode = 'on' where id = 1;
  exception
    when insufficient_privilege then
      null;
  end;
  begin
    insert into public.phone_disclosure_test_participants (user_id)
    values ('1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a');
  exception
    when insufficient_privilege then
      null;
  end;
end $$;

do $$
begin
  if public.phone_disclosure_mode() is distinct from 'off' then
    raise exception 'a regular user changed the phone disclosure mode';
  end if;
  if exists (
    select 1 from public.phone_disclosure_test_participants
    where user_id = '1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a'
  ) then
    raise exception 'a regular user designated a test account';
  end if;
end $$;

select 'phone disclosure activation modes passed';
`;

function jsonLine(output: string): Record<string, unknown> {
  const line = output
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter((item) => item.startsWith("{"))
    .at(-1);
  if (!line) throw new Error(`missing json result: ${output}`);
  return JSON.parse(line) as Record<string, unknown>;
}

async function waitForSql(
  query: string,
  accept: (value: string) => boolean,
  label: string
): Promise<string> {
  const deadline = Date.now() + 20000;
  let last = "";
  while (Date.now() < deadline) {
    last = (await psql(query, ["-t", "-A"])).trim();
    if (accept(last)) return last;
    await new Promise((resolveWait) => setTimeout(resolveWait, 200));
  }
  throw new Error(`${label}: ${last}`);
}

async function assertDailyCapConcurrency(): Promise<void> {
  const raceParent = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11";
  const otherParent = "cccccccc-cccc-4ccc-8ccc-cccccccccc11";
  const holdParent = "dddddddd-dddd-4ddd-8ddd-dddddddddd11";
  const otherSitter = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee11";
  const holdSitter = "ffffffff-ffff-4fff-8fff-ffffffffff11";
  const raceSitters = Array.from({ length: 16 }, (_, index) => {
    return `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb${String(index + 1).padStart(2, "0")}`;
  });
  const sitters = [otherSitter, holdSitter, ...raceSitters];
  const users = [raceParent, otherParent, holdParent, ...sitters];

  await psql(`
    insert into auth.users (id) values ${users.map((id) => `('${id}')`).join(",")};
    insert into public.profiles (id, role, phone, first_name) values
      ('${raceParent}', 'parent', null, 'Race'),
      ('${otherParent}', 'parent', null, 'Other'),
      ('${holdParent}', 'parent', null, 'Hold'),
      ${sitters.map((id) => `('${id}', 'sitter', '0501234567', 'S')`).join(",\n")};
    insert into public.sitter_profiles (id, is_public, onboarding_completed_at, is_paused, first_name) values
      ${sitters.map((id) => `('${id}', true, now(), false, 'S')`).join(",\n")};
    create or replace function public.sitter_window_is_available(p_sitter uuid, p_start timestamptz, p_end timestamptz)
    returns boolean language sql stable as $$ select p_end > p_start $$;
    create or replace function public.sitter_accepts_parent_request(p_sitter uuid, p_parent uuid)
    returns boolean language sql stable as $$ select true $$;
    create or replace function public.is_account_suspended(p_user uuid)
    returns boolean language sql stable as $$ select false $$;
    create or replace function public.parent_has_unresolved_payment_dispute(p_parent uuid)
    returns boolean language sql stable as $$ select false $$;
  `);

  const order = await psql(
    `
    select (
      position('lock_parent_daily_contact_requests(v_parent)' in pg_get_functiondef('public.submit_introductory_inquiry(uuid,text)'::regprocedure))
      < position('parent_daily_contact_request_count(v_parent)' in pg_get_functiondef('public.submit_introductory_inquiry(uuid,text)'::regprocedure))
      and position('lock_parent_daily_contact_requests(v_parent)' in pg_get_functiondef('public.submit_booking_request(uuid,date,timestamptz,timestamptz,numeric,text)'::regprocedure))
      < position('parent_daily_contact_request_count(v_parent)' in pg_get_functiondef('public.submit_booking_request(uuid,date,timestamptz,timestamptz,numeric,text)'::regprocedure))
    )::text;
    `,
    ["-t", "-A"]
  );
  assert.equal(order.trim(), "true");

  const attempts = await Promise.all(
    raceSitters.map((sitterId, index) => {
      const call =
        index < 8
          ? `select public.submit_introductory_inquiry('${sitterId}', 'race ${index + 1}');`
          : `select public.submit_booking_request(
               '${sitterId}', current_date,
               now() + interval '${index + 1} days',
               now() + interval '${index + 1} days 2 hours',
               80, 'direct'
             );`;
      return psql(
        `select set_config('request.jwt.claim.sub', '${raceParent}', false);\n${call}`,
        ["-t", "-A"]
      );
    })
  );
  let succeeded = 0;
  let limited = 0;
  for (const output of attempts) {
    const row = jsonLine(output);
    if (row.ok === true) succeeded += 1;
    else if (row.reason === "daily_limit") limited += 1;
    else throw new Error(`unexpected concurrent result: ${JSON.stringify(row)}`);
  }
  assert.equal(succeeded, 8);
  assert.equal(limited, 8);
  const stored = await psql(
    `
    select (
      (select count(*) from public.introductory_inquiries where parent_id = '${raceParent}')
      + (select count(*) from public.bookings where parent_id = '${raceParent}')
    )::text;
    `,
    ["-t", "-A"]
  );
  assert.equal(stored.trim(), "8");

  const hold = psql(`
    begin;
    select public.lock_parent_daily_contact_requests('${holdParent}'::uuid);
    select pg_sleep(45);
    rollback;
  `).then(
    () => "released",
    (error: Error) => error.message
  );
  await waitForSql(
    "select count(*)::text from pg_locks where locktype = 'advisory' and granted;",
    (value) => Number(value) >= 1,
    "parent lock was not acquired"
  );

  let blockedDone = false;
  const blocked = psql(
    `
    select set_config('request.jwt.claim.sub', '${holdParent}', false);
    select public.submit_booking_request(
      '${holdSitter}', current_date,
      now() + interval '2 days', now() + interval '2 days 2 hours', 80, 'direct'
    );
    `,
    ["-t", "-A"]
  ).then((output) => {
    blockedDone = true;
    return output;
  });
  await waitForSql(
    "select count(*)::text from pg_locks where locktype = 'advisory' and not granted;",
    (value) => Number(value) >= 1,
    "competing submission did not wait on the parent lock"
  );
  const duringHold = await psql(
    `
    select (
      (select count(*) from public.introductory_inquiries where parent_id = '${holdParent}')
      + (select count(*) from public.bookings where parent_id = '${holdParent}')
    )::text;
    `,
    ["-t", "-A"]
  );
  assert.equal(duringHold.trim(), "0");
  const other = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${otherParent}', false);
      select public.submit_introductory_inquiry('${otherSitter}', 'other parent');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(other.ok, true);
  assert.equal(blockedDone, false);
  const stillWaiting = await psql(
    "select count(*)::text from pg_locks where locktype = 'advisory' and not granted;",
    ["-t", "-A"]
  );
  assert.equal(stillWaiting.trim(), "1");

  await psql(`
    select pg_cancel_backend(pid)
    from pg_locks
    where locktype = 'advisory' and granted;
  `);
  const blockedRow = jsonLine(await blocked);
  assert.equal(blockedRow.ok, true);
  assert.equal(blockedRow.status, "pending");
  await hold;
  const afterRelease = await psql(
    `
    select (
      (select count(*) from public.bookings where parent_id = '${holdParent}')
    )::text;
    `,
    ["-t", "-A"]
  );
  assert.equal(afterRelease.trim(), "1");
}

async function assertInquiryMessageAuthorization(): Promise<void> {
  const parent = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const sitter = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const outsider = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const expirySitter = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const acknowledgedSitter = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

  await psql(`
    create table if not exists public.notifications (
      id uuid primary key default gen_random_uuid(),
      user_id uuid,
      kind text not null,
      title text not null,
      body text not null,
      payload jsonb not null default '{}'::jsonb,
      dedupe_key text,
      read_at timestamptz,
      created_at timestamptz not null default now()
    );
    create unique index if not exists notifications_dedupe_uidx
      on public.notifications (user_id, kind, dedupe_key)
      where dedupe_key is not null;
    create or replace function public.create_canonical_notification(
      p_user_id uuid, p_kind text, p_title text, p_body text, p_payload jsonb, p_dedupe_key text
    ) returns uuid language plpgsql security definer set search_path = public as $fn$
    declare v_id uuid;
    begin
      insert into public.notifications (user_id, kind, title, body, payload, dedupe_key)
      values (p_user_id, p_kind, p_title, p_body, coalesce(p_payload, '{}'::jsonb), nullif(btrim(coalesce(p_dedupe_key, '')), ''))
      on conflict (user_id, kind, dedupe_key) where dedupe_key is not null do nothing
      returning id into v_id;
      return v_id;
    end $fn$;
    create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
    returns boolean language sql stable security definer set search_path = public as $$
      select exists (
        select 1 from public.test_blocks t
        where (t.a = p_a and t.b = p_b) or (t.a = p_b and t.b = p_a)
      )
    $$;
    create or replace function public.is_account_suspended(p_user uuid)
    returns boolean language sql stable security definer set search_path = public as $$
      select exists (
        select 1 from public.profiles p
        where p.id = p_user and p.suspended_at is not null
      )
    $$;
    grant execute on function public.is_blocked_pair(uuid, uuid) to authenticated;
    grant execute on function public.is_account_suspended(uuid) to authenticated;
    insert into auth.users (id) values
      ('${parent}'), ('${sitter}'), ('${outsider}'), ('${expirySitter}'), ('${acknowledgedSitter}')
    on conflict do nothing;
    insert into public.profiles (id, role, phone, first_name) values
      ('${parent}', 'parent', null, 'ThreadParent'),
      ('${sitter}', 'sitter', '0501234567', 'ThreadSitter'),
      ('${outsider}', 'parent', null, 'Outsider'),
      ('${expirySitter}', 'sitter', '0501234567', 'Expiry'),
      ('${acknowledgedSitter}', 'sitter', '0501234567', 'Ack')
    on conflict do nothing;
    insert into public.sitter_profiles (id, is_public, onboarding_completed_at, is_paused, first_name) values
      ('${sitter}', true, now(), false, 'ThreadSitter'),
      ('${expirySitter}', true, now(), false, 'Expiry'),
      ('${acknowledgedSitter}', true, now(), false, 'Ack')
    on conflict do nothing;
  `);

  const privileges = await psql(
    `
    select has_table_privilege('authenticated', 'public.inquiry_messages', 'select')::text
      || ',' || has_table_privilege('authenticated', 'public.inquiry_messages', 'insert')::text
      || ',' || has_function_privilege('authenticated', 'public.send_inquiry_message(uuid,text)', 'execute')::text
      || ',' || has_function_privilege('anon', 'public.send_inquiry_message(uuid,text)', 'execute')::text
      || ',' || has_function_privilege('authenticated', 'public.inquiry_participant_state(uuid)', 'execute')::text;
    `,
    ["-t", "-A"]
  );
  assert.equal(privileges.trim(), "true,false,true,false,false");

  const opened = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.submit_introductory_inquiry('${sitter}', 'שלום היכרות');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(opened.ok, true);
  const inquiryId = String(opened.inquiry_id);
  const seed = await psql(
    `
    select id::text || ',' || sender_id::text || ',' || content || ',' || count(*)::text
    from public.inquiry_messages
    where inquiry_id = '${inquiryId}'
    group by id, sender_id, content;
    `,
    ["-t", "-A"]
  );
  assert.equal(seed.trim(), `${inquiryId},${parent},שלום היכרות,1`);

  const duplicate = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.submit_introductory_inquiry('${sitter}', 'שלום היכרות');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.reason, "duplicate_open");
  const stillOne = await psql(
    `select count(*)::text from public.inquiry_messages where inquiry_id = '${inquiryId}';`,
    ["-t", "-A"]
  );
  assert.equal(stillOne.trim(), "1");

  const deniedInsert = await deniedSql(
    `set role authenticated;
     select set_config('request.jwt.claim.sub', '${parent}', false);
     insert into public.inquiry_messages (inquiry_id, sender_id, content)
     values ('${inquiryId}', '${parent}', 'direct');`
  );
  assert.match(deniedInsert, /permission denied|row-level security/i);

  const lastLine = (value: string) => value.trim().split(/\r?\n/).filter(Boolean).at(-1) ?? "";
  const parentVisible = await psql(
    `
    select set_config('request.jwt.claim.sub', '${parent}', false);
    set role authenticated;
    select count(*)::text from public.inquiry_messages where inquiry_id = '${inquiryId}';
    `,
    ["-t", "-A"]
  );
  assert.equal(lastLine(parentVisible), "1");
  const outsiderVisible = await psql(
    `
    select set_config('request.jwt.claim.sub', '${outsider}', false);
    set role authenticated;
    select count(*)::text from public.inquiry_messages where inquiry_id = '${inquiryId}';
    `,
    ["-t", "-A"]
  );
  assert.equal(lastLine(outsiderVisible), "0");

  const outsiderSend = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${outsider}', false);
      select public.send_inquiry_message('${inquiryId}', 'לא שלי');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(outsiderSend.ok, false);
  assert.equal(outsiderSend.reason, "not_participant");

  const sitterReply = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${sitter}', false);
      select public.send_inquiry_message('${inquiryId}', 'נעים להכיר');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(sitterReply.ok, true);
  const parentReply = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.send_inquiry_message('${inquiryId}', 'תודה');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(parentReply.ok, true);
  const afterReplies = await psql(
    `select count(*)::text from public.inquiry_messages where inquiry_id = '${inquiryId}';`,
    ["-t", "-A"]
  );
  assert.equal(afterReplies.trim(), "3");
  const seedNotes = await psql(
    `select count(*)::text from public.notifications where dedupe_key like 'm:%' and payload->>'message_id' = '${inquiryId}';`,
    ["-t", "-A"]
  );
  assert.equal(seedNotes.trim(), "0");
  const replyNotes = await psql(
    `
    select count(*)::text from public.notifications
    where user_id = '${parent}' and kind = 'introductory_inquiry' and dedupe_key = 'm:${String(sitterReply.message_id)}';
    `,
    ["-t", "-A"]
  );
  assert.equal(replyNotes.trim(), "1");

  await psql(`insert into public.test_blocks (a, b) values ('${parent}', '${sitter}');`);
  const blocked = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.send_inquiry_message('${inquiryId}', 'אחרי חסימה');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, "blocked");
  const blockedRead = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${sitter}', false);
      select public.list_inquiry_messages('${inquiryId}');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(blockedRead.ok, false);
  assert.equal(blockedRead.reason, "blocked");
  assert.equal(Array.isArray(blockedRead.messages) ? blockedRead.messages.length : -1, 0);
  await psql(`delete from public.test_blocks where a = '${parent}' and b = '${sitter}';`);

  await psql(`update public.profiles set suspended_at = now() where id = '${sitter}';`);
  const suspended = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.send_inquiry_message('${inquiryId}', 'אחרי השעיה');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(suspended.ok, false);
  assert.equal(suspended.reason, "suspended");
  await psql(`update public.profiles set suspended_at = null where id = '${sitter}';`);
  const unchanged = await psql(
    `select count(*)::text from public.inquiry_messages where inquiry_id = '${inquiryId}';`,
    ["-t", "-A"]
  );
  assert.equal(unchanged.trim(), "3");

  const declined = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${sitter}', false);
      select public.respond_introductory_inquiry('${inquiryId}', 'decline');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(declined.ok, true);
  const afterDecline = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.send_inquiry_message('${inquiryId}', 'אחרי דחייה');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(afterDecline.ok, false);
  assert.equal(afterDecline.reason, "declined");
  const history = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.list_inquiry_messages('${inquiryId}');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(history.ok, true);
  assert.equal(history.writable, false);
  assert.equal(history.status, "declined");
  assert.equal(Array.isArray(history.messages) ? history.messages.length : 0, 3);

  const expiredOpen = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.submit_introductory_inquiry('${expirySitter}', 'לפני פקיעה');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(expiredOpen.ok, true);
  const expiredId = String(expiredOpen.inquiry_id);
  await psql(`
    alter table public.introductory_inquiries disable trigger introductory_inquiries_before_write;
    update public.introductory_inquiries
       set created_at = now() - interval '2 minutes',
           expires_at = now() - interval '1 minute'
     where id = '${expiredId}';
    alter table public.introductory_inquiries enable trigger introductory_inquiries_before_write;
  `);
  const expiredSend = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.send_inquiry_message('${expiredId}', 'אחרי פקיעה');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(expiredSend.ok, false);
  assert.equal(expiredSend.reason, "expired");
  const expiredStored = await psql(
    `select status from public.introductory_inquiries where id = '${expiredId}';`,
    ["-t", "-A"]
  );
  assert.equal(expiredStored.trim(), "open");

  const acknowledgedOpen = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${parent}', false);
      select public.submit_introductory_inquiry('${acknowledgedSitter}', 'לפני אישור');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(acknowledgedOpen.ok, true);
  const acknowledgedId = String(acknowledgedOpen.inquiry_id);
  const acknowledged = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${acknowledgedSitter}', false);
      select public.respond_introductory_inquiry('${acknowledgedId}', 'acknowledge');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(acknowledged.ok, true);
  await psql(`
    alter table public.introductory_inquiries disable trigger introductory_inquiries_before_write;
    update public.introductory_inquiries
       set created_at = now() - interval '2 minutes',
           expires_at = now() - interval '1 minute'
     where id = '${acknowledgedId}';
    alter table public.introductory_inquiries enable trigger introductory_inquiries_before_write;
  `);
  const acknowledgedReply = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${acknowledgedSitter}', false);
      select public.send_inquiry_message('${acknowledgedId}', 'אחרי מועד הפקיעה');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(acknowledgedReply.ok, true);
  const acknowledgedStatus = await psql(
    `select status from public.introductory_inquiries where id = '${acknowledgedId}';`,
    ["-t", "-A"]
  );
  assert.equal(acknowledgedStatus.trim(), "acknowledged");

  const cancelledOpen = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${outsider}', false);
      select public.submit_introductory_inquiry('${expirySitter}', 'לביטול');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(cancelledOpen.ok, true);
  const cancelledId = String(cancelledOpen.inquiry_id);
  const cancelled = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${outsider}', false);
      select public.cancel_introductory_inquiry('${cancelledId}');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(cancelled.status, "cancelled");
  const afterCancel = jsonLine(
    await psql(
      `
      select set_config('request.jwt.claim.sub', '${expirySitter}', false);
      select public.send_inquiry_message('${cancelledId}', 'אחרי ביטול');
      `,
      ["-t", "-A"]
    )
  );
  assert.equal(afterCancel.ok, false);
  assert.equal(afterCancel.reason, "cancelled");
}

async function runPgliteDatabaseTests(): Promise<void> {
  const db = new PGlite();
  sqlSession = pgliteSession(db);
  console.log(
    "DATABASE TEST (in-process Postgres via PGlite, not Staging or Production, not Docker): starting"
  );
  try {
    await psql(fixture);
    await psql(read("supabase/migrations/20261202160000_introductory_inquiries_and_contact_events.sql"));
    await psql(read("supabase/migrations/20261204140000_introductory_inquiry_inbox_and_phone.sql"));
    await psql(read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql"));
    await psql(read("supabase/migrations/20261206200000_submit_booking_request.sql"));
    await psql(read("supabase/migrations/20261207120000_inquiry_messages.sql"));
    await psql(read("supabase/migrations/20261209100000_remove_introductory_inquiry_cooldown.sql"));
    await psql(read("supabase/migrations/20261208140000_revoke_direct_booking_insert.sql"));
    await psql(checks);

    const denied = await deniedSql(
      `set role authenticated;
       select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
       insert into public.bookings (
         parent_id, sitter_id, booking_date, start_time, end_time, status, hourly_rate_nis
       ) values (
         '33333333-3333-4333-8333-333333333333',
         '22222222-2222-4222-8222-222222222222',
         current_date,
         now(),
         now() + interval '1 hour',
         'pending',
         50
       );`
    );
    assert.match(denied, /permission denied|row-level security/i);
    console.log("inquiry phone SQL checks passed");
    await assertInquiryMessageAuthorization();
    console.log(
      "DATABASE TEST (local in-process Postgres via PGlite, not Staging or Production): inquiry message authorization passed"
    );
    console.log(
      "NOT RUN on this database: advisory-lock concurrency. That check needs concurrent Postgres sessions and is covered only when Docker postgres:16 is available."
    );
  } finally {
    sqlSession = null;
    await db.close();
  }
}

const nativeBin = process.env.ANYNANNY_PG17_BIN?.trim() ?? "";
const nativePort = process.env.ANYNANNY_PG_PORT?.trim() ?? "";
const nativeHost = (process.env.ANYNANNY_PG_HOST?.trim() || "127.0.0.1").toLowerCase();

function nativePsql(sql: string): Promise<string> {
  if (nativeHost !== "127.0.0.1" && nativeHost !== "localhost") {
    return Promise.reject(new Error("Refusing non-local PostgreSQL host"));
  }
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      nativeBin,
      [
        "-h",
        nativeHost,
        "-p",
        nativePort,
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-X",
        "-t",
        "-A"
      ],
      {
        cwd: root,
        windowsHide: true,
        env: { ...process.env, PGCLIENTENCODING: "UTF8" }
      }
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolvePromise(stdout);
      else reject(new Error(stderr || stdout || `psql exited ${code}`));
    });
    child.stdin.end(sql);
  });
}

async function runNativeDatabaseTests(): Promise<void> {
  sqlSession = {
    query: nativePsql,
    async denied(sql: string) {
      try {
        await nativePsql(sql);
        return "allowed";
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    }
  };
  console.log(
    `DATABASE TEST (local PostgreSQL 17 at ${nativeHost}:${nativePort}, not Staging or Production, not Docker): starting`
  );
  try {
    await psql(fixture);
    await psql(read("supabase/migrations/20261202160000_introductory_inquiries_and_contact_events.sql"));
    await psql(read("supabase/migrations/20261204140000_introductory_inquiry_inbox_and_phone.sql"));
    await psql(read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql"));
    await psql(read("supabase/migrations/20261206200000_submit_booking_request.sql"));
    await psql(read("supabase/migrations/20261207120000_inquiry_messages.sql"));
    await psql(read("supabase/migrations/20261209100000_remove_introductory_inquiry_cooldown.sql"));
    await psql(read("supabase/migrations/20261208140000_revoke_direct_booking_insert.sql"));
    await psql(checks);

    const denied = await deniedSql(
      `set role authenticated;
       select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
       insert into public.bookings (
         parent_id, sitter_id, booking_date, start_time, end_time, status, hourly_rate_nis
       ) values (
         '33333333-3333-4333-8333-333333333333',
         '22222222-2222-4222-8222-222222222222',
         current_date,
         now(),
         now() + interval '1 hour',
         'pending',
         50
       );`
    );
    assert.match(denied, /permission denied|row-level security/i);
    console.log("inquiry phone SQL checks passed");
    await assertInquiryMessageAuthorization();
    console.log(
      "DATABASE TEST (local PostgreSQL 17, not Staging or Production): inquiry message authorization passed"
    );
    await assertDailyCapConcurrency();
    console.log("daily cap concurrency checks passed");
  } finally {
    sqlSession = null;
  }
}

async function main(): Promise<void> {
  if (nativeBin && nativePort) {
    await runNativeDatabaseTests();
    return;
  }

  try {
    await docker(["version", "--format", "{{.Server.Version}}"], undefined, 12000);
  } catch {
    await runPgliteDatabaseTests();
    return;
  }

  await docker(["rm", "-f", container]).catch(() => undefined);
  await docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "postgres:16"
  ]);

  try {
    const deadline = Date.now() + 180000;
    let ready = false;
    let lastError = "no attempt";
    while (Date.now() < deadline) {
      try {
        await psql("select 1");
        ready = true;
        break;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
      }
    }
    if (!ready) {
      const logs = await docker(["logs", container]).catch((error: Error) => error.message);
      throw new Error(`Postgres did not become ready: ${lastError}\n${logs}`);
    }

    await psql(fixture);
    await psql(read("supabase/migrations/20261202160000_introductory_inquiries_and_contact_events.sql"));
    await psql(read("supabase/migrations/20261204140000_introductory_inquiry_inbox_and_phone.sql"));
    await psql(read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql"));
    await psql(read("supabase/migrations/20261206200000_submit_booking_request.sql"));
    await psql(read("supabase/migrations/20261207120000_inquiry_messages.sql"));
    await psql(read("supabase/migrations/20261209100000_remove_introductory_inquiry_cooldown.sql"));
    await psql(read("supabase/migrations/20261208140000_revoke_direct_booking_insert.sql"));
    await psql(checks);

    const denied = await deniedSql(
      `set role authenticated;
       select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
       insert into public.bookings (
         parent_id, sitter_id, booking_date, start_time, end_time, status, hourly_rate_nis
       ) values (
         '33333333-3333-4333-8333-333333333333',
         '22222222-2222-4222-8222-222222222222',
         current_date,
         now(),
         now() + interval '1 hour',
         'pending',
         50
       );`
    );
    assert.match(denied, /permission denied|row-level security/i);
    console.log("inquiry phone SQL checks passed");
    await assertInquiryMessageAuthorization();
    console.log("DATABASE TEST (local throwaway Postgres, not Staging or Production): inquiry message authorization passed");
    await assertDailyCapConcurrency();
    console.log("daily cap concurrency checks passed");
  } finally {
    await docker(["rm", "-f", container]).catch(() => undefined);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
