/**
 * Executes the search-broadcast phone grant against in-process Postgres.
 * Does not apply migrations to a remote database and does not touch Production.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const parent = "11111111-1111-4111-8111-111111111111";
const sitter = "22222222-2222-4222-8222-222222222222";
const broadcast = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const inquiry = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const booking = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function slice(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`missing SQL slice: ${start}`);
  return source.slice(from, to);
}

const disclosureSql = slice(
  read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql"),
  "create table if not exists public.phone_disclosure_activation",
  "create or replace function public.set_phone_disclosure_mode"
);

const grantSql = slice(
  read("supabase/migrations/20261213153000_search_broadcast.sql"),
  "create or replace function public.contact_phone_access_state",
  "comment on function public.contact_phone_access_state"
);

const fixture = `
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;

create table public.profiles (
  id uuid primary key,
  role text not null,
  phone text
);
create table public.introductory_inquiries (
  id uuid primary key,
  parent_id uuid not null,
  sitter_id uuid not null,
  status text not null,
  expires_at timestamptz not null default now() + interval '1 day',
  created_at timestamptz not null default now()
);
create table public.bookings (
  id uuid primary key,
  parent_id uuid not null,
  sitter_id uuid not null,
  status text not null,
  created_at timestamptz not null default now()
);
create table public.search_broadcasts (
  id uuid primary key,
  parent_id uuid not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.search_broadcast_recipients (
  broadcast_id uuid not null,
  parent_id uuid not null,
  sitter_id uuid not null
);
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.is_account_suspended(p_user uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.sitter_accepts_parent_request(p_sitter uuid, p_parent uuid)
returns boolean language sql stable as $$ select true $$;

insert into public.profiles (id, role, phone) values
  ('${parent}', 'parent', null),
  ('${sitter}', 'sitter', '0501234567');
`;

type GrantState = { granted: boolean; reason: string };

async function main(): Promise<void> {
  const db = new PGlite();
  try {
    await db.exec(fixture);
    await db.exec(disclosureSql);
    await db.exec(grantSql);
    await db.exec(`select set_config('request.jwt.claim.sub', '${parent}', false)`);

    async function state(): Promise<GrantState> {
      const result = await db.query<{ state: GrantState | string }>(
        `select public.contact_phone_access_state('${sitter}'::uuid) as state`
      );
      const value = result.rows[0]?.state;
      const parsed = typeof value === "string" ? (JSON.parse(value) as GrantState) : value;
      if (!parsed || typeof parsed.granted !== "boolean" || typeof parsed.reason !== "string") {
        throw new Error(`unexpected grant state: ${JSON.stringify(value)}`);
      }
      return parsed;
    }

    async function setMode(mode: "off" | "test" | "on"): Promise<void> {
      await db.exec(`update public.phone_disclosure_activation set mode = '${mode}' where id = 1`);
    }

    async function clearGrants(): Promise<void> {
      await db.exec(`
        delete from public.introductory_inquiries;
        delete from public.bookings;
        delete from public.search_broadcast_recipients;
        delete from public.search_broadcasts;
        delete from public.phone_disclosure_test_participants;
        delete from public.phone_disclosure_synthetic_phones;
      `);
    }

    async function addBroadcast(expiresSql: string): Promise<void> {
      await db.exec(`
        insert into public.search_broadcasts (id, parent_id, expires_at)
        values ('${broadcast}', '${parent}', ${expiresSql});
        insert into public.search_broadcast_recipients (broadcast_id, parent_id, sitter_id)
        values ('${broadcast}', '${parent}', '${sitter}');
      `);
    }

    await clearGrants();
    await setMode("on");
    await addBroadcast("now() + interval '2 hours'");
    let current = await state();
    assert.equal(current.granted, true);
    assert.equal(current.reason, "search_broadcast");

    await setMode("off");
    current = await state();
    assert.equal(current.granted, false);
    assert.equal(current.reason, "none");

    await setMode("on");
    current = await state();
    assert.equal(current.reason, "search_broadcast");

    await db.exec(
      `update public.search_broadcasts set expires_at = now() - interval '1 minute' where id = '${broadcast}'`
    );
    current = await state();
    assert.equal(current.granted, false);
    assert.equal(current.reason, "none");

    await clearGrants();
    await setMode("test");
    await addBroadcast("now() + interval '2 hours'");
    current = await state();
    assert.equal(current.granted, false);
    assert.equal(current.reason, "none");

    await db.exec(`
      insert into public.phone_disclosure_test_participants (user_id) values ('${parent}'), ('${sitter}');
    `);
    current = await state();
    assert.equal(current.reason, "none");

    await db.exec(`insert into public.phone_disclosure_synthetic_phones (phone) values ('0501234567')`);
    current = await state();
    assert.equal(current.granted, true);
    assert.equal(current.reason, "search_broadcast");

    await db.exec(`delete from public.phone_disclosure_test_participants where user_id = '${sitter}'`);
    current = await state();
    assert.equal(current.reason, "none");

    await clearGrants();
    await setMode("off");
    await addBroadcast("now() + interval '2 hours'");
    await db.exec(`
      insert into public.introductory_inquiries (id, parent_id, sitter_id, status)
      values ('${inquiry}', '${parent}', '${sitter}', 'acknowledged');
    `);
    current = await state();
    assert.equal(current.granted, true);
    assert.equal(current.reason, "inquiry");

    await db.exec(`delete from public.introductory_inquiries`);
    await db.exec(`
      insert into public.bookings (id, parent_id, sitter_id, status)
      values ('${booking}', '${parent}', '${sitter}', 'approved');
    `);
    current = await state();
    assert.equal(current.granted, true);
    assert.equal(current.reason, "booking");

    await db.exec(`update public.bookings set status = 'completed' where id = '${booking}'`);
    await setMode("on");
    current = await state();
    assert.equal(current.granted, false);
    assert.equal(current.reason, "completion_window_not_approved");

    await db.exec(`
      insert into public.introductory_inquiries (id, parent_id, sitter_id, status)
      values ('${inquiry}', '${parent}', '${sitter}', 'acknowledged');
    `);
    current = await state();
    assert.equal(current.granted, true);
    assert.equal(current.reason, "inquiry");

    await db.exec(`delete from public.introductory_inquiries`);
    await db.exec(`update public.bookings set status = 'approved' where id = '${booking}'`);
    await db.exec(`
      insert into public.bookings (id, parent_id, sitter_id, status)
      values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '${parent}', '${sitter}', 'completed');
    `);
    current = await state();
    assert.equal(current.granted, true);
    assert.equal(current.reason, "booking");

    const submit = read("supabase/migrations/20261213153000_search_broadcast.sql");
    const submitSql = submit.slice(
      submit.indexOf("create or replace function public.submit_search_broadcast"),
      submit.indexOf("comment on function public.submit_search_broadcast")
    );
    assert.match(submitSql, /insert into public\.notifications/);
    assert.doesNotMatch(submitSql, /phone_disclosure/);

    console.log("search broadcast phone grant checks passed");
  } finally {
    await db.close();
  }
}

void main();
