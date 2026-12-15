/**
 * Executes the search-broadcast response lifecycle in in-process Postgres.
 * Does not apply a remote migration and does not touch Production.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { mapCoordinationNotificationRow } from "../lib/notifications/coordination";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const parent = "11111111-1111-4111-8111-111111111111";
const sitter = "22222222-2222-4222-8222-222222222222";
const outsider = "33333333-3333-4333-8333-333333333333";
const broadcast = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const second = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function slice(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`missing SQL slice: ${start}`);
  return source.slice(from, to);
}

const lifecycleSql = slice(
  read("supabase/migrations/20261213153000_search_broadcast.sql"),
  "create table if not exists public.search_broadcast_responses",
  "notify pgrst, 'reload schema'"
);

async function main(): Promise<void> {
  const db = new PGlite();
  try {
    await db.exec(`
      create schema if not exists auth;
      do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
      do $$ begin create role anon; exception when duplicate_object then null; end $$;
      do $$ begin create role service_role; exception when duplicate_object then null; end $$;
      create or replace function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create table public.profiles (id uuid primary key, role text not null);
      create table public.search_broadcasts (
        id uuid primary key,
        parent_id uuid not null,
        expires_at timestamptz not null,
        criteria jsonb,
        created_at timestamptz not null default now()
      );
      create table public.search_broadcast_recipients (
        broadcast_id uuid not null,
        parent_id uuid not null,
        sitter_id uuid not null
      );
      create table public.notifications (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null,
        kind text not null,
        title text not null,
        body text,
        payload jsonb not null default '{}'::jsonb,
        dedupe_key text,
        read_at timestamptz,
        created_at timestamptz not null default now()
      );
      create unique index notifications_user_kind_dedupe_uidx
        on public.notifications (user_id, kind, dedupe_key)
        where dedupe_key is not null;
      create table public.test_blocks (a uuid, b uuid);
      create table public.test_suspended (user_id uuid primary key);
      create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
      returns boolean language sql stable as $$
        select exists (
          select 1 from public.test_blocks block
          where (block.a = p_a and block.b = p_b) or (block.a = p_b and block.b = p_a)
        )
      $$;
      create or replace function public.is_account_suspended(p_user uuid)
      returns boolean language sql stable as $$
        select exists (select 1 from public.test_suspended suspended where suspended.user_id = p_user)
      $$;
      create or replace function public.sitter_accepts_parent_request(p_sitter uuid, p_parent uuid)
      returns boolean language sql stable as $$ select true $$;
      insert into public.profiles (id, role) values
        ('${parent}', 'parent'),
        ('${sitter}', 'sitter'),
        ('${outsider}', 'sitter');
      insert into public.search_broadcasts (id, parent_id, expires_at, criteria) values
        (
          '${broadcast}',
          '${parent}',
          now() + interval '2 hours',
          '{"start_time":"2026-12-20T16:00:00+00","end_time":"2026-12-20T20:00:00+00"}'::jsonb
        ),
        ('${second}', '${parent}', now() + interval '2 hours', null);
      insert into public.search_broadcast_recipients (broadcast_id, parent_id, sitter_id) values
        ('${broadcast}', '${parent}', '${sitter}'),
        ('${second}', '${parent}', '${sitter}');
    `);
    await db.exec(lifecycleSql);

    async function asUser<T>(userId: string, sql: string): Promise<T> {
      await db.exec(`select set_config('request.jwt.claim.sub', '${userId}', false)`);
      const result = await db.query<{ result: T | string }>(sql);
      const value = result.rows[0]?.result;
      return (typeof value === "string" ? JSON.parse(value) : value) as T;
    }

    const interested = await asUser<{ ok: boolean; reason: string | null; decision: string }>(
      sitter,
      `select public.respond_search_broadcast('${broadcast}'::uuid, 'interested') as result`
    );
    assert.equal(interested.ok, true);
    assert.equal(interested.decision, "interested");
    assert.equal(interested.reason, null);

    const notices = await db.query<{
      kind: string;
      title: string;
      body: string;
      payload: { sitter_id?: string; decision?: string; booking_date?: string; start_time?: string; end_time?: string } | string;
    }>(
      `select kind, title, body, payload from public.notifications where user_id = '${parent}'`
    );
    assert.equal(notices.rows.length, 1);
    assert.equal(notices.rows[0]?.kind, "search_broadcast_response");
    assert.equal(notices.rows[0]?.title, "יש בייביסיטרית שמעוניינת!");
    assert.equal(notices.rows[0]?.body, "הבייביסיטרית הגיבה בחיוב לפנייה שלך וציינה שהיא פנויה ומעוניינת.");
    const interestedPayload = notices.rows[0]?.payload;
    const interestedNotice = typeof interestedPayload === "string" ? JSON.parse(interestedPayload) : interestedPayload;
    assert.equal(interestedNotice?.sitter_id, sitter);
    assert.equal(interestedNotice?.decision, "interested");
    assert.equal(interestedNotice?.booking_date, "2026-12-20");
    assert.equal(interestedNotice?.start_time, "18:00");
    assert.equal(interestedNotice?.end_time, "22:00");
    assert.doesNotMatch(JSON.stringify(interestedNotice), /phone|רחוב|ילדים/);

    const replay = await asUser<{ ok: boolean; reason: string }>(
      sitter,
      `select public.respond_search_broadcast('${broadcast}'::uuid, 'declined') as result`
    );
    assert.equal(replay.ok, true);
    assert.equal(replay.reason, "idempotent_replay");
    const noticeCount = await db.query<{ count: string }>(
      `select count(*)::text as count from public.notifications where user_id = '${parent}' and kind = 'search_broadcast_response'`
    );
    assert.equal(noticeCount.rows[0]?.count, "1");

    const outsiderResult = await asUser<{ ok: boolean; reason: string }>(
      outsider,
      `select public.respond_search_broadcast('${second}'::uuid, 'interested') as result`
    );
    assert.equal(outsiderResult.ok, false);
    assert.equal(outsiderResult.reason, "not_recipient");

    await db.exec(`update public.search_broadcasts set expires_at = now() - interval '1 minute' where id = '${second}'`);
    const expired = await asUser<{ ok: boolean; reason: string }>(
      sitter,
      `select public.respond_search_broadcast('${second}'::uuid, 'declined') as result`
    );
    assert.equal(expired.ok, false);
    assert.equal(expired.reason, "expired");

    const third = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    await db.exec(`
      insert into public.search_broadcasts (id, parent_id, expires_at)
      values ('${third}', '${parent}', now() + interval '2 hours');
      insert into public.search_broadcast_recipients (broadcast_id, parent_id, sitter_id)
      values ('${third}', '${parent}', '${sitter}');
      insert into public.test_blocks (a, b) values ('${parent}', '${sitter}');
    `);
    const blocked = await asUser<{ ok: boolean; reason: string }>(
      sitter,
      `select public.respond_search_broadcast('${third}'::uuid, 'interested') as result`
    );
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, "blocked");

    await db.exec(`
      delete from public.test_blocks;
      insert into public.test_suspended (user_id) values ('${sitter}');
    `);
    const suspended = await asUser<{ ok: boolean; reason: string }>(
      sitter,
      `select public.respond_search_broadcast('${third}'::uuid, 'declined') as result`
    );
    assert.equal(suspended.ok, false);
    assert.equal(suspended.reason, "suspended");

    await db.exec(`delete from public.test_suspended`);
    const declined = await asUser<{ ok: boolean; decision: string }>(
      sitter,
      `select public.respond_search_broadcast('${third}'::uuid, 'declined') as result`
    );
    assert.equal(declined.ok, true);
    assert.equal(declined.decision, "declined");
    const declinedNotice = await db.query<{ title: string }>(
      `select title from public.notifications where user_id = '${parent}' and payload->>'decision' = 'declined'`
    );
    assert.equal(declinedNotice.rows.length, 1);
    assert.notEqual(declinedNotice.rows[0]?.title, "יש בייביסיטרית שמעוניינת!");

    const fourth = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    await db.exec(`
      insert into public.search_broadcasts (id, parent_id, expires_at)
      values ('${fourth}', '${parent}', now() + interval '2 hours');
      insert into public.search_broadcast_recipients (broadcast_id, parent_id, sitter_id)
      values ('${fourth}', '${parent}', '${sitter}');
    `);
    const cancelled = await asUser<{ ok: boolean; reason: string | null }>(
      parent,
      `select public.cancel_search_broadcast('${fourth}'::uuid) as result`
    );
    assert.equal(cancelled.ok, true);
    assert.equal(cancelled.reason, null);
    const afterCancel = await asUser<{ ok: boolean; reason: string }>(
      sitter,
      `select public.respond_search_broadcast('${fourth}'::uuid, 'interested') as result`
    );
    assert.equal(afterCancel.ok, false);
    assert.equal(afterCancel.reason, "expired");

    const actionableSql = read("supabase/migrations/20261215120000_search_broadcast_actionable.sql").replace(
      "notify pgrst, 'reload schema';",
      ""
    );
    const openOne = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const openTwo = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    const noticeId = "99999999-9999-4999-8999-999999999999";
    await db.exec(`
      insert into public.search_broadcasts (id, parent_id, expires_at, criteria) values
        ('${openOne}', '${parent}', now() + interval '3 hours', '{"search_city":"חיפה","start_time":"2026-12-20T16:00:00+00","end_time":"2026-12-20T20:00:00+00"}'::jsonb),
        ('${openTwo}', '${parent}', now() + interval '4 hours', '{"search_city":"תל אביב","start_time":"2026-12-21T16:00:00+00","end_time":"2026-12-21T20:00:00+00"}'::jsonb);
      insert into public.search_broadcast_recipients (broadcast_id, parent_id, sitter_id) values
        ('${openOne}', '${parent}', '${sitter}'),
        ('${openTwo}', '${parent}', '${sitter}');
      insert into public.notifications (id, user_id, kind, title, body, payload, dedupe_key, read_at)
      values (
        '${noticeId}',
        '${sitter}',
        'search_broadcast',
        'הורה באזור שלך מחפש בייביסיטר!',
        'body',
        '{"broadcast_id":"${openOne}"}'::jsonb,
        '${openOne}',
        now()
      );
    `);
    await db.exec(actionableSql);
    const actionable = await asUser<Array<{ broadcast_id: string; notification_id: string | null; city: string | null; booking_date: string | null; start_time: string | null }>>(
      sitter,
      `select public.list_my_actionable_search_broadcasts() as result`
    );
    const actionableIds = actionable.map((row) => row.broadcast_id).sort();
    assert.deepEqual(actionableIds, [openOne, openTwo].sort());
    const readRow = actionable.find((row) => row.broadcast_id === openOne);
    assert.equal(readRow?.notification_id, noticeId);
    assert.equal(readRow?.city, "חיפה");
    assert.equal(readRow?.booking_date, "2026-12-20");
    assert.equal(readRow?.start_time, "18:00");
    assert.equal(JSON.stringify(actionable).includes("phone"), false);

    const blockedId = "12121212-1212-4121-8121-121212121212";
    await db.exec(`
      insert into public.search_broadcasts (id, parent_id, expires_at, criteria)
      values ('${blockedId}', '${parent}', now() + interval '2 hours', '{"search_city":"חיפה","start_time":"2026-12-20T16:00:00+00","end_time":"2026-12-20T20:00:00+00"}'::jsonb);
      insert into public.search_broadcast_recipients (broadcast_id, parent_id, sitter_id)
      values ('${blockedId}', '${parent}', '${sitter}');
      insert into public.test_blocks (a, b) values ('${parent}', '${sitter}');
    `);
    const whileBlocked = await asUser<Array<{ broadcast_id: string }>>(
      sitter,
      `select public.list_my_actionable_search_broadcasts() as result`
    );
    assert.equal(whileBlocked.some((row) => row.broadcast_id === blockedId), false);
    assert.equal(whileBlocked.length, 0);
    await db.exec(`delete from public.test_blocks`);
    const afterUnblock = await asUser<Array<{ broadcast_id: string }>>(
      sitter,
      `select public.list_my_actionable_search_broadcasts() as result`
    );
    assert.equal(afterUnblock.length, 3);
    await db.exec(`delete from public.search_broadcasts where id = '${blockedId}'`);

    const parentList = await asUser<unknown[]>(
      parent,
      `select public.list_my_actionable_search_broadcasts() as result`
    );
    assert.deepEqual(parentList, []);
    const outsiderList = await asUser<unknown[]>(
      outsider,
      `select public.list_my_actionable_search_broadcasts() as result`
    );
    assert.deepEqual(outsiderList, []);

    await db.exec(`update public.search_broadcasts set expires_at = now() - interval '1 minute' where id = '${openTwo}'`);
    const afterExpiry = await asUser<Array<{ broadcast_id: string }>>(
      sitter,
      `select public.list_my_actionable_search_broadcasts() as result`
    );
    assert.deepEqual(afterExpiry.map((row) => row.broadcast_id), [openOne]);

    await asUser(sitter, `select public.respond_search_broadcast('${openOne}'::uuid, 'interested') as result`);
    const afterReply = await asUser<unknown[]>(
      sitter,
      `select public.list_my_actionable_search_broadcasts() as result`
    );
    assert.deepEqual(afterReply, []);

    await db.exec(`
      insert into public.notifications (user_id, kind, title, body, payload, dedupe_key, read_at)
      values
        (
          '${parent}', 'search_broadcast_response', '????', '????',
          '{"decision":"declined","broadcast_id":"${broadcast}","sitter_id":"${sitter}"}'::jsonb,
          'garbled:declined', now()
        ),
        (
          '${parent}', 'search_broadcast_response', 'הפנייה לא רלוונטית',
          'בייביסיטרית עדכנה שהפנייה אינה רלוונטית עבורה. אין משמרת חדשה.',
          '{"decision":"declined","broadcast_id":"${broadcast}"}'::jsonb,
          'old-hebrew:declined', null
        ),
        (
          '${parent}', 'search_broadcast_response', 'עדכון לגבי הפנייה שלך', '????',
          '{"decision":"declined","broadcast_id":"${broadcast}"}'::jsonb,
          'body-only:declined', null
        ),
        (
          '${parent}', 'search_broadcast_response', 'יש בייביסיטרית שמעוניינת!',
          'הבייביסיטרית הגיבה בחיוב לפנייה שלך וציינה שהיא פנויה ומעוניינת.',
          '{"decision":"interested","broadcast_id":"${broadcast}","sitter_id":"${sitter}"}'::jsonb,
          'canonical:interested', null
        ),
        (
          '${parent}', 'search_broadcast', 'הורה באזור שלך מחפש בייביסיטר!', '????',
          '{"broadcast_id":"${broadcast}"}'::jsonb,
          'body-only:incoming', null
        ),
        (
          '${parent}', 'search_broadcast', '????', 'הפנייה מחיפוש בוטלה. אין צורך להגיב.',
          '{"broadcast_id":"${broadcast}","status":"cancelled"}'::jsonb,
          'title-only:cancelled', null
        ),
        (
          '${parent}', 'search_broadcast', 'keep-title', 'keep-body',
          '{"broadcast_id":"${broadcast}","status":"other"}'::jsonb,
          'unknown:status', null
        ),
        (
          '${parent}', 'search_broadcast_response', 'keep-title', 'keep-body',
          '{"decision":"maybe","broadcast_id":"${broadcast}"}'::jsonb,
          'unknown:decision', null
        ),
        (
          '${parent}', 'introductory_inquiry', '????', '????',
          '{}'::jsonb,
          'unknown:kind', null
        );
      create table public.repair_trigger_log (event text, id uuid);
      create or replace function public.repair_trigger_log()
      returns trigger language plpgsql as $fn$
      begin
        insert into public.repair_trigger_log (event, id) values (tg_op, new.id);
        return new;
      end;
      $fn$;
      create trigger repair_log_update
        before update on public.notifications
        for each row execute function public.repair_trigger_log();
      create trigger repair_log_insert
        before insert on public.notifications
        for each row execute function public.repair_trigger_log();
    `);
    const beforeRepair = await db.query<{
      id: string;
      dedupe_key: string;
      title: string;
      body: string;
      payload: string;
      read_at: string | null;
      created_at: string;
    }>(`
      select id::text, dedupe_key, title, body, payload::text, read_at::text, created_at::text
      from public.notifications
      where dedupe_key in (
        'garbled:declined', 'old-hebrew:declined', 'body-only:declined',
        'canonical:interested', 'body-only:incoming', 'title-only:cancelled',
        'unknown:status', 'unknown:decision', 'unknown:kind'
      )
    `);
    const repairFile = read("supabase/migrations/20261215161500_search_broadcast_notification_text.sql");
    const repairSql = repairFile
      .slice(repairFile.indexOf("create or replace function public.respond_search_broadcast"))
      .replace("notify pgrst, 'reload schema';", "")
      .replace(/^\s*commit;\s*$/gim, "");
    await db.exec(repairSql);
    const afterRepair = await db.query<{
      id: string;
      dedupe_key: string;
      title: string;
      body: string;
      payload: string;
      read_at: string | null;
      created_at: string;
    }>(`
      select id::text, dedupe_key, title, body, payload::text, read_at::text, created_at::text
      from public.notifications
      where dedupe_key in (
        'garbled:declined', 'old-hebrew:declined', 'body-only:declined',
        'canonical:interested', 'body-only:incoming', 'title-only:cancelled',
        'unknown:status', 'unknown:decision', 'unknown:kind'
      )
    `);
    const beforeByKey = new Map(beforeRepair.rows.map((row) => [row.dedupe_key, row]));
    const afterByKey = new Map(afterRepair.rows.map((row) => [row.dedupe_key, row]));
    for (const [key, before] of beforeByKey) {
      const after = afterByKey.get(key);
      assert.ok(after, key);
      assert.equal(after.id, before.id, key);
      assert.equal(after.payload, before.payload, key);
      assert.equal(after.read_at, before.read_at, key);
      assert.equal(after.created_at, before.created_at, key);
      assert.equal(after.dedupe_key, before.dedupe_key, key);
    }
    assert.equal(afterByKey.get("garbled:declined")?.title, "עדכון לגבי הפנייה שלך");
    assert.equal(afterByKey.get("garbled:declined")?.body, "הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה.");
    assert.equal(afterByKey.get("old-hebrew:declined")?.title, "עדכון לגבי הפנייה שלך");
    assert.equal(afterByKey.get("old-hebrew:declined")?.body, "הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה.");
    assert.equal(afterByKey.get("body-only:declined")?.title, "עדכון לגבי הפנייה שלך");
    assert.equal(afterByKey.get("body-only:declined")?.body, "הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה.");
    assert.equal(afterByKey.get("canonical:interested")?.title, beforeByKey.get("canonical:interested")?.title);
    assert.equal(afterByKey.get("canonical:interested")?.body, beforeByKey.get("canonical:interested")?.body);
    assert.equal(afterByKey.get("body-only:incoming")?.title, "הורה באזור שלך מחפש בייביסיטר!");
    assert.equal(
      afterByKey.get("body-only:incoming")?.body,
      "התקבלה פנייה מהורה שתנאי החיפוש שלו תואמים לפרופיל ולזמינות שלך."
    );
    assert.equal(afterByKey.get("title-only:cancelled")?.title, "הפנייה בוטלה");
    assert.equal(afterByKey.get("title-only:cancelled")?.body, "הפנייה מחיפוש בוטלה. אין צורך להגיב.");
    assert.equal(afterByKey.get("unknown:status")?.title, "keep-title");
    assert.equal(afterByKey.get("unknown:status")?.body, "keep-body");
    assert.equal(afterByKey.get("unknown:decision")?.title, "keep-title");
    assert.equal(afterByKey.get("unknown:kind")?.title, "????");
    assert.equal(afterByKey.get("unknown:kind")?.body, "????");
    const triggerLog = await db.query<{ event: string; count: string }>(
      `select event, count(*)::text as count from public.repair_trigger_log group by event`
    );
    const triggerCounts = new Map(triggerLog.rows.map((row) => [row.event, Number(row.count)]));
    assert.equal(triggerCounts.get("INSERT") ?? 0, 0);
    assert.ok((triggerCounts.get("UPDATE") ?? 0) >= 5);
    const secondPass = await db.query<{ count: string }>(
      `select count(*)::text as count from public.repair_trigger_log`
    );
    const loggedBeforeSecondPass = Number(secondPass.rows[0]?.count ?? 0);
    const repairAgain = repairFile
      .slice(repairFile.indexOf("update public.notifications"))
      .replace("notify pgrst, 'reload schema';", "")
      .replace(/^\s*commit;\s*$/gim, "");
    await db.exec(repairAgain);
    const afterSecondPass = await db.query<{ count: string }>(
      `select count(*)::text as count from public.repair_trigger_log`
    );
    assert.equal(Number(afterSecondPass.rows[0]?.count ?? 0), loggedBeforeSecondPass);

    const fresh = "abababab-abab-4aba-8aba-abababababab";
    await db.exec(`
      insert into public.search_broadcasts (id, parent_id, expires_at, criteria)
      values ('${fresh}', '${parent}', now() + interval '2 hours', '{"start_time":"2026-12-20T16:00:00+00","end_time":"2026-12-20T20:00:00+00"}'::jsonb);
      insert into public.search_broadcast_recipients (broadcast_id, parent_id, sitter_id)
      values ('${fresh}', '${parent}', '${sitter}');
    `);
    const declinedFresh = await asUser<{ ok: boolean; decision: string }>(
      sitter,
      `select public.respond_search_broadcast('${fresh}'::uuid, 'declined') as result`
    );
    assert.equal(declinedFresh.ok, true);
    assert.equal(declinedFresh.decision, "declined");
    const stored = await db.query<{ title: string; body: string; payload: { decision?: string } | string }>(
      `select title, body, payload from public.notifications where dedupe_key = '${fresh}:${sitter}'`
    );
    assert.equal(stored.rows[0]?.title, "עדכון לגבי הפנייה שלך");
    assert.equal(stored.rows[0]?.body, "הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה.");
    const storedPayload = stored.rows[0]?.payload;
    const payload = typeof storedPayload === "string" ? JSON.parse(storedPayload) : storedPayload;
    const rendered = mapCoordinationNotificationRow({
      id: "rendered-decline",
      kind: "search_broadcast_response",
      title: stored.rows[0]?.title,
      body: stored.rows[0]?.body,
      payload,
      created_at: new Date().toISOString(),
      read_at: null
    });
    assert.equal(rendered?.title, stored.rows[0]?.title);
    assert.equal(rendered?.body, stored.rows[0]?.body);
    assert.equal(rendered?.title, "עדכון לגבי הפנייה שלך");

    const bookingTable = await db.query<{ name: string | null }>(
      `select to_regclass('public.bookings')::text as name`
    );
    assert.equal(bookingTable.rows[0]?.name, null);
    const legacy = await db.query<{ name: string | null }>(
      `select to_regclass('public.broadcast_alerts')::text as name`
    );
    assert.equal(legacy.rows[0]?.name, null);

    console.log("search broadcast response checks passed");
  } finally {
    await db.close();
  }
}

void main();
