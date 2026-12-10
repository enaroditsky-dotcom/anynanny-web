import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migration = readFileSync(
  resolve(root, "supabase/migrations/20261209100000_remove_introductory_inquiry_cooldown.sql"),
  "utf8"
);

const parent = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa21";
const sitter = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb21";

const fixture = `
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table public.profiles (
  id uuid primary key references auth.users (id),
  role text,
  suspended_at timestamptz
);
create table public.sitter_profiles (
  id uuid primary key references auth.users (id),
  is_public boolean,
  onboarding_completed_at timestamptz,
  is_paused boolean
);
create table public.introductory_inquiries (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null,
  sitter_id uuid not null,
  body text not null,
  status text not null default 'open',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  expires_at timestamptz not null default (pg_catalog.now() + interval '72 hours'),
  sitter_acted_at timestamptz,
  constraint introductory_inquiries_status_check check (
    status in ('open', 'acknowledged', 'declined', 'cancelled', 'expired')
  ),
  constraint introductory_inquiries_expiry_after_create check (expires_at > created_at)
);
create unique index introductory_inquiries_one_open_pair_uidx
  on public.introductory_inquiries (parent_id, sitter_id)
  where status = 'open';

create or replace function public.contact_events_write(
  p_event text, p_parent uuid, p_sitter uuid, p_actor uuid, p_actor_role text,
  p_inquiry uuid, p_booking uuid, p_outcome text, p_reason text, p_key text
) returns void language sql as $$ select null::void $$;
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.is_account_suspended(p_user uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function public.sitter_accepts_parent_request(p_sitter uuid, p_parent uuid)
returns boolean language sql stable as $$ select true $$;
create or replace function public.lock_parent_daily_contact_requests(p_parent uuid)
returns void language sql as $$ select null::void $$;
create or replace function public.parent_daily_contact_request_count(p_parent uuid)
returns integer language sql stable as $$ select 0 $$;

insert into auth.users (id) values ('${parent}'), ('${sitter}');
insert into public.profiles (id, role) values
  ('${parent}', 'parent'),
  ('${sitter}', 'sitter');
insert into public.sitter_profiles (id, is_public, onboarding_completed_at, is_paused)
values ('${sitter}', true, now(), false);
`;

function one(result: unknown): Record<string, unknown> {
  const list = Array.isArray(result) ? result : [result];
  for (const item of list) {
    const rows = (item as { rows?: Record<string, unknown>[] })?.rows;
    if (rows?.length) return rows[0];
  }
  throw new Error("missing sql row");
}

async function main(): Promise<void> {
  const db = new PGlite();
  await db.exec(fixture);
  await db.exec(migration);
  await db.exec(`select set_config('request.jwt.claim.sub', '${parent}', false);`);

  const declined = one(await db.exec(`
    insert into public.introductory_inquiries (
      parent_id, sitter_id, body, status, sitter_acted_at, updated_at, created_at, expires_at
    ) values (
      '${parent}', '${sitter}', 'נדחתה', 'declined', now(), now(),
      now() - interval '2 hours', now() + interval '70 hours'
    )
    returning id::text;
  `));
  const afterDecline = one(await db.exec(
    `select public.submit_introductory_inquiry('${sitter}', 'אחרי דחייה') as result;`
  )).result as { ok?: boolean; reason?: string; inquiry_id?: string };
  assert.equal(afterDecline.ok, true, JSON.stringify(afterDecline));
  assert.notEqual(afterDecline.inquiry_id, declined.id);
  const declinedKept = one(await db.exec(
    `select status from public.introductory_inquiries where id = '${declined.id}';`
  ));
  assert.equal(declinedKept.status, "declined");

  await db.exec(`
    update public.introductory_inquiries
       set status = 'cancelled', sitter_acted_at = null, updated_at = now()
     where id = '${afterDecline.inquiry_id}';
  `);
  const afterCancel = one(await db.exec(
    `select public.submit_introductory_inquiry('${sitter}', 'אחרי ביטול') as result;`
  )).result as { ok?: boolean; inquiry_id?: string };
  assert.equal(afterCancel.ok, true, JSON.stringify(afterCancel));
  const cancelledKept = one(await db.exec(
    `select status from public.introductory_inquiries where id = '${afterDecline.inquiry_id}';`
  ));
  assert.equal(cancelledKept.status, "cancelled");

  await db.exec(`
    update public.introductory_inquiries
       set created_at = now() - interval '80 hours',
           expires_at = now() - interval '8 hours'
     where id = '${afterCancel.inquiry_id}';
  `);
  const afterExpiry = one(await db.exec(
    `select public.submit_introductory_inquiry('${sitter}', 'אחרי פקיעה') as result;`
  )).result as { ok?: boolean; inquiry_id?: string };
  assert.equal(afterExpiry.ok, true, JSON.stringify(afterExpiry));
  const expiredKept = one(await db.exec(
    `select status from public.introductory_inquiries where id = '${afterCancel.inquiry_id}';`
  ));
  assert.equal(expiredKept.status, "expired");

  const duplicate = one(await db.exec(
    `select public.submit_introductory_inquiry('${sitter}', 'כפולה') as result;`
  )).result as { ok?: boolean; reason?: string };
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.reason, "duplicate_open");
  const openCount = one(await db.exec(`
    select count(*)::integer as count
    from public.introductory_inquiries
    where parent_id = '${parent}' and sitter_id = '${sitter}' and status = 'open';
  `));
  assert.equal(openCount.count, 1);

  await db.exec(`
    create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
    returns boolean language sql stable as $$ select true $$;
  `);
  const blocked = one(await db.exec(
    `select public.submit_introductory_inquiry('${sitter}', 'חסומה') as result;`
  )).result as { ok?: boolean; reason?: string };
  assert.equal(blocked.reason, "blocked");
  await db.exec(`
    create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
    returns boolean language sql stable as $$ select false $$;
    create or replace function public.is_account_suspended(p_user uuid)
    returns boolean language sql stable as $$ select true $$;
  `);
  const suspended = one(await db.exec(
    `select public.submit_introductory_inquiry('${sitter}', 'מושעית') as result;`
  )).result as { reason?: string };
  assert.equal(suspended.reason, "suspended");
  await db.exec(`
    create or replace function public.is_account_suspended(p_user uuid)
    returns boolean language sql stable as $$ select false $$;
    update public.introductory_inquiries
       set status = 'cancelled', sitter_acted_at = null
     where parent_id = '${parent}' and sitter_id = '${sitter}' and status = 'open';
    create or replace function public.parent_daily_contact_request_count(p_parent uuid)
    returns integer language sql stable as $$ select 8 $$;
  `);
  const limited = one(await db.exec(
    `select public.submit_introductory_inquiry('${sitter}', 'מעל המכסה') as result;`
  )).result as { ok?: boolean; reason?: string };
  assert.equal(limited.ok, false);
  assert.equal(limited.reason, "daily_limit");

  const history = one(await db.exec(`
    select count(*)::integer as count
    from public.introductory_inquiries
    where id in ('${declined.id}', '${afterDecline.inquiry_id}', '${afterCancel.inquiry_id}');
  `));
  assert.equal(history.count, 3);
  await db.close();
  console.log("inquiry cooldown removal checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
