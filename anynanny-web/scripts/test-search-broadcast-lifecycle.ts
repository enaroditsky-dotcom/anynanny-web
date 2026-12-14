/**
 * Isolated Search Broadcast lifecycle on in-process Postgres.
 * Synthetic accounts only. Does not apply a remote migration, connect to
 * Production, or send a real notification.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const parent = "11111111-1111-4111-8111-111111111111";
const sitterA = "22222222-2222-4222-8222-222222222222";
const sitterB = "33333333-3333-4333-8333-333333333333";
const sitterC = "44444444-4444-4444-8444-444444444444";

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function slice(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`missing SQL slice: ${start}`);
  return source.slice(from, to);
}

const card = read("components/parent/search-broadcast-card.tsx");
const closeDialog = card.slice(card.indexOf("function closeDialog"), card.indexOf("const presentPreviewOutcome"));
assert.match(closeDialog, /setDialog\(null\)/);
assert.doesNotMatch(closeDialog, /fetch\(/);
assert.match(card, /ביטול/);
const incoming = read("components/sitter/search-broadcast-incoming-notice.tsx");
assert.match(incoming, /onClick=\{onDismiss\}/);
assert.doesNotMatch(incoming, /\/api\/sitter\/search-broadcast\/respond/);
const host = read("components/notifications/global-coordination-notifications.tsx");
assert.match(host, /onDismiss=\{\(\) =>\s*dismissPopup/);
assert.doesNotMatch(
  host.slice(host.indexOf("SearchBroadcastIncomingNotice"), host.indexOf("SearchBroadcastIncomingNotice") + 700),
  /search-broadcast\/respond/
);

const phoneAccessSql = slice(
  read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql"),
  "create or replace function public.contact_phone_access_state(p_sitter_id uuid)",
  "create or replace function public.submit_introductory_inquiry"
);
const disclosureSql = slice(
  read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql"),
  "create table if not exists public.phone_disclosure_activation",
  "create or replace function public.set_phone_disclosure_mode"
);
const migration = read("supabase/migrations/20261213153000_search_broadcast.sql").replace(
  "notify pgrst, 'reload schema';",
  ""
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
create table public.test_search_matches (sitter_id uuid primary key);
create table public.test_verified_only (sitter_id uuid primary key);
create table public.test_verified_parents (parent_id uuid primary key);
create table public.test_blocked (sitter_id uuid primary key);
create table public.parent_favorite_sitters (
  parent_id uuid not null,
  sitter_id uuid not null,
  primary key (parent_id, sitter_id)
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
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null,
  title text,
  body text,
  payload jsonb,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index notifications_user_kind_dedupe_uidx
  on public.notifications (user_id, kind, dedupe_key)
  where dedupe_key is not null;

create or replace function public.is_account_suspended(p_user uuid)
returns boolean language sql stable as $$
  select false
$$;
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable as $$
  select exists (select 1 from public.test_blocked blocked where blocked.sitter_id in (p_a, p_b))
$$;
create or replace function public.sitter_accepts_parent_request(p_sitter uuid, p_parent uuid)
returns boolean language sql stable as $$
  select not exists (select 1 from public.test_verified_only only_verified where only_verified.sitter_id = p_sitter)
    or exists (select 1 from public.test_verified_parents verified where verified.parent_id = p_parent)
$$;
create or replace function public.list_public_sitters_search(
  p_search_nanny_id text default null,
  p_start_time timestamptz default null,
  p_end_time timestamptz default null,
  p_min_years_experience int default 0,
  p_min_rating numeric default null,
  p_transport text default 'all',
  p_max_hourly_rate numeric default null,
  p_search_city text default null,
  p_service_type text default null,
  p_verified_only boolean default false
) returns jsonb
language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', match.sitter_id)), '[]'::jsonb)
  from public.test_search_matches match
$$;

insert into public.profiles (id, role, phone) values
  ('${parent}', 'parent', null),
  ('${sitterA}', 'sitter', '0501234567'),
  ('${sitterB}', 'sitter', '0500000000'),
  ('${sitterC}', 'sitter', null);
insert into public.test_search_matches (sitter_id) values ('${sitterA}'), ('${sitterB}'), ('${sitterC}');
insert into public.test_verified_only (sitter_id) values ('${sitterB}');
insert into public.test_blocked (sitter_id) values ('${sitterC}');
`;

type RpcRow = {
  ok?: boolean;
  reason?: string | null;
  recipient_count?: number;
  excluded_verified_parent_count?: number;
  broadcast_id?: string | null;
  decision?: string | null;
};

function asRpc(value: unknown): RpcRow {
  const parsed = typeof value === "string" ? (JSON.parse(value) as RpcRow) : (value as RpcRow);
  if (!parsed || typeof parsed.ok !== "boolean") throw new Error(`unexpected rpc result: ${JSON.stringify(value)}`);
  return parsed;
}

async function main(): Promise<void> {
  const db = new PGlite();
  try {
    await db.exec(fixture);
    await db.exec(disclosureSql);
    await db.exec(phoneAccessSql);
    await db.exec(migration);

    async function asUser(userId: string): Promise<void> {
      await db.exec(`select set_config('request.jwt.claim.sub', '${userId}', false)`);
    }

    async function submit(key: string): Promise<RpcRow> {
      const result = await db.query<{ result: RpcRow | string }>(
        `select public.submit_search_broadcast(
           null,
           now() + interval '30 hours',
           now() + interval '34 hours',
           0, null, 'all', null,
           'חיפה', 'babysitter', false, false,
           '${key}'
         ) as result`
      );
      return asRpc(result.rows[0]?.result);
    }

    async function noticeCount(userId: string, kind: string): Promise<number> {
      const result = await db.query<{ count: string }>(
        `select count(*)::text as count from public.notifications where user_id = '${userId}' and kind = '${kind}'`
      );
      return Number(result.rows[0]?.count ?? 0);
    }

    await asUser(parent);
    const blocked = await submit("gate-off");
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, "disabled");
    const noneYet = await db.query<{ count: string }>(`select count(*)::text as count from public.search_broadcasts`);
    assert.equal(noneYet.rows[0]?.count, "0");
    assert.equal(await noticeCount(sitterA, "search_broadcast"), 0);

    await db.exec(`update public.search_broadcast_activation set enabled = true where id = 1`);

    const first = await submit("key-1");
    assert.equal(first.ok, true);
    assert.equal(first.recipient_count, 1);
    assert.equal(first.excluded_verified_parent_count, 1);
    assert.equal(await noticeCount(sitterA, "search_broadcast"), 1);
    assert.equal(await noticeCount(sitterB, "search_broadcast"), 0);
    assert.equal(await noticeCount(sitterC, "search_broadcast"), 0);
    const firstNotice = await db.query<{ body: string; payload: { city?: string; booking_date?: string; start_time?: string; end_time?: string } | string }>(
      `select body, payload from public.notifications where user_id = '${sitterA}' and kind = 'search_broadcast' and dedupe_key = '${first.broadcast_id}'`
    );
    const payloadValue = firstNotice.rows[0]?.payload;
    const payload = typeof payloadValue === "string" ? JSON.parse(payloadValue) : payloadValue;
    assert.equal(payload?.city, "חיפה");
    assert.match(String(payload?.booking_date ?? ""), /^\d{4}-\d{2}-\d{2}$/);
    assert.match(String(payload?.start_time ?? ""), /^\d{2}:\d{2}$/);
    assert.match(String(payload?.end_time ?? ""), /^\d{2}:\d{2}$/);
    assert.doesNotMatch(JSON.stringify(payload), /רחוב|ילדים/);
    assert.match(String(firstNotice.rows[0]?.body ?? ""), /תואמים לפרופיל/);

    const replay = await submit("key-1");
    assert.equal(replay.reason, "idempotent_replay");
    assert.equal(replay.broadcast_id, first.broadcast_id);
    assert.equal(await noticeCount(sitterA, "search_broadcast"), 1);

    await asUser(sitterA);
    const interested = asRpc(
      (await db.query<{ result: RpcRow | string }>(
        `select public.respond_search_broadcast('${first.broadcast_id}'::uuid, 'interested') as result`
      )).rows[0]?.result
    );
    assert.equal(interested.ok, true);
    assert.equal(await noticeCount(parent, "search_broadcast_response"), 1);
    const parentNotice = await db.query<{ title: string; body: string; payload: { sitter_id?: string; decision?: string } | string }>(
      `select title, body, payload from public.notifications where user_id = '${parent}' and kind = 'search_broadcast_response'`
    );
    assert.equal(parentNotice.rows[0]?.title, "יש בייביסיטרית שמעוניינת!");
    assert.equal(parentNotice.rows[0]?.body, "הבייביסיטרית הגיבה בחיוב לפנייה שלך וציינה שהיא פנויה ומעוניינת.");
    const parentPayload = parentNotice.rows[0]?.payload;
    const parentNoticePayload = typeof parentPayload === "string" ? JSON.parse(parentPayload) : parentPayload;
    assert.equal(parentNoticePayload?.sitter_id, sitterA);
    assert.equal(parentNoticePayload?.decision, "interested");
    const interestedAgain = asRpc(
      (await db.query<{ result: RpcRow | string }>(
        `select public.respond_search_broadcast('${first.broadcast_id}'::uuid, 'interested') as result`
      )).rows[0]?.result
    );
    assert.equal(interestedAgain.reason, "idempotent_replay");
    assert.equal(await noticeCount(parent, "search_broadcast_response"), 1);

    await asUser(sitterB);
    const outsider = asRpc(
      (await db.query<{ result: RpcRow | string }>(
        `select public.respond_search_broadcast('${first.broadcast_id}'::uuid, 'declined') as result`
      )).rows[0]?.result
    );
    assert.equal(outsider.reason, "not_recipient");

    await asUser(parent);
    await db.exec(`insert into public.test_verified_parents (parent_id) values ('${parent}')`);
    const second = await submit("key-2");
    assert.equal(second.ok, true);
    assert.equal(second.recipient_count, 2);
    assert.equal(second.excluded_verified_parent_count, 0);
    assert.equal(await noticeCount(sitterB, "search_broadcast"), 1);

    await asUser(sitterB);
    const declined = asRpc(
      (await db.query<{ result: RpcRow | string }>(
        `select public.respond_search_broadcast('${second.broadcast_id}'::uuid, 'declined') as result`
      )).rows[0]?.result
    );
    assert.equal(declined.ok, true);
    assert.equal(declined.decision, "declined");
    const declinedNotice = await db.query<{ title: string }>(
      `select title from public.notifications
       where user_id = '${parent}' and payload->>'broadcast_id' = '${second.broadcast_id}'`
    );
    assert.equal(declinedNotice.rows[0]?.title, "הפנייה לא רלוונטית");
    const ignored = await db.query<{ count: string }>(
      `select count(*)::text as count from public.search_broadcast_responses
       where broadcast_id = '${second.broadcast_id}' and sitter_id = '${sitterA}'`
    );
    assert.equal(ignored.rows[0]?.count, "0");

    await asUser(parent);
    const cancelled = asRpc(
      (await db.query<{ result: RpcRow | string }>(
        `select public.cancel_search_broadcast('${second.broadcast_id}'::uuid) as result`
      )).rows[0]?.result
    );
    assert.equal(cancelled.ok, true);
    assert.equal(await noticeCount(sitterA, "search_broadcast"), 3);
    await asUser(sitterA);
    const afterCancel = asRpc(
      (await db.query<{ result: RpcRow | string }>(
        `select public.respond_search_broadcast('${second.broadcast_id}'::uuid, 'interested') as result`
      )).rows[0]?.result
    );
    assert.equal(afterCancel.reason, "expired");

    await asUser(parent);
    const third = await submit("key-3");
    assert.equal(third.ok, true);
    const fourth = await submit("key-4");
    assert.equal(fourth.ok, false);
    assert.equal(fourth.reason, "daily_limit");
    const stored = await db.query<{ count: string }>(`select count(*)::text as count from public.search_broadcasts`);
    assert.equal(stored.rows[0]?.count, "3");

    await db.exec(`delete from public.test_verified_parents`);
    await db.exec(`delete from public.test_search_matches where sitter_id <> '${sitterB}'`);
    const verification = await submit("key-verification");
    assert.equal(verification.ok, false);
    assert.equal(verification.reason, "verification_required");
    assert.equal(verification.excluded_verified_parent_count, 1);
    const stillThree = await db.query<{ count: string }>(`select count(*)::text as count from public.search_broadcasts`);
    assert.equal(stillThree.rows[0]?.count, "3");

    await db.exec(`
      insert into public.parent_favorite_sitters (parent_id, sitter_id) values ('${parent}', '${sitterA}');
      insert into public.test_search_matches (sitter_id) values ('${sitterA}')
      on conflict do nothing;
    `);
    const favoritesPreview = asRpc(
      (await db.query<{ result: RpcRow | string }>(
        `select public.preview_search_broadcast(
           null, now() + interval '30 hours', now() + interval '34 hours',
           0, null, 'all', null, 'חיפה', 'babysitter', false, true
         ) as result`
      )).rows[0]?.result
    );
    assert.equal(favoritesPreview.reason, "daily_limit");
    assert.equal(favoritesPreview.recipient_count, 1);

    await db.exec(`update public.search_broadcasts set expires_at = now() - interval '1 minute' where id = '${third.broadcast_id}'`);
    await asUser(sitterA);
    const expired = asRpc(
      (await db.query<{ result: RpcRow | string }>(
        `select public.respond_search_broadcast('${third.broadcast_id}'::uuid, 'declined') as result`
      )).rows[0]?.result
    );
    assert.equal(expired.reason, "expired");

    async function grant(): Promise<{ granted: boolean; reason: string }> {
      await asUser(parent);
      const result = await db.query<{ state: { granted: boolean; reason: string } | string }>(
        `select public.contact_phone_access_state('${sitterA}'::uuid) as state`
      );
      const value = result.rows[0]?.state;
      const parsed = typeof value === "string" ? JSON.parse(value) : value;
      if (!parsed || typeof parsed.granted !== "boolean") throw new Error(`unexpected grant: ${JSON.stringify(value)}`);
      return parsed;
    }

    for (const mode of ["off", "on", "test"] as const) {
      await db.exec(`update public.phone_disclosure_activation set mode = '${mode}' where id = 1`);
      const phone = await grant();
      assert.equal(phone.granted, false);
      assert.equal(phone.reason, "none");
    }
    await db.exec(`
      insert into public.phone_disclosure_test_participants (user_id) values ('${parent}'), ('${sitterA}');
      insert into public.phone_disclosure_synthetic_phones (phone) values ('0501234567');
    `);
    const testGrant = await grant();
    assert.equal(testGrant.granted, false);
    assert.equal(testGrant.reason, "none");

    const bookingsBefore = await db.query<{ count: string }>(`select count(*)::text as count from public.bookings`);
    assert.equal(bookingsBefore.rows[0]?.count, "0");
    await db.exec(`
      insert into public.introductory_inquiries (id, parent_id, sitter_id, status)
      values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '${parent}', '${sitterA}', 'acknowledged');
    `);
    await db.exec(`update public.phone_disclosure_activation set mode = 'off' where id = 1`);
    const inquiryGrant = await grant();
    assert.equal(inquiryGrant.granted, true);
    assert.equal(inquiryGrant.reason, "inquiry");
    await db.exec(`delete from public.introductory_inquiries`);
    await db.exec(`
      insert into public.bookings (id, parent_id, sitter_id, status)
      values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '${parent}', '${sitterA}', 'approved');
    `);
    const bookingGrant = await grant();
    assert.equal(bookingGrant.granted, true);
    assert.equal(bookingGrant.reason, "booking");
    await db.exec(`delete from public.bookings`);
    console.log("search broadcast lifecycle checks passed");
  } finally {
    await Promise.race([
      db.close(),
      new Promise((resolveClose) => setTimeout(resolveClose, 1000))
    ]);
  }
}

void main();
