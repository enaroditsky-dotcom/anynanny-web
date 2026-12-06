import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

const migrationPath = "supabase/migrations/20261202160000_introductory_inquiries_and_contact_events.sql";
const sql = read(migrationPath);
const executable = sql.replace(/--[^\n]*/g, "");

assert.match(sql, /create table if not exists public\.introductory_inquiries/);
assert.match(sql, /create table if not exists public\.contact_events/);
assert.match(sql, /parent_id uuid not null references auth\.users \(id\) on delete cascade/);
assert.match(sql, /sitter_id uuid not null references auth\.users \(id\) on delete cascade/);
assert.match(sql, /introductory_inquiries_one_open_pair_uidx/);
assert.match(sql, /where status = 'open'/);
assert.match(sql, /interval '72 hours'/);
assert.match(sql, /status in \('open', 'acknowledged', 'declined', 'expired'\)/);
assert.match(sql, /introductory inquiry cannot expire before 72 hours/);
assert.match(sql, /introductory inquiry status transition is not allowed/);
assert.match(sql, /introductory inquiry identity columns are immutable/);
assert.match(sql, /char_length\(btrim\(body\)\) between 1 and 1000/);
assert.match(executable, /timestamptz/);

assert.match(sql, /'profile_viewed'/);
assert.match(sql, /'inquiry_cta_clicked'/);
assert.match(sql, /'inquiry_submitted'/);
assert.match(sql, /'inquiry_submit_denied'/);
assert.match(sql, /'inquiry_acknowledged'/);
assert.match(sql, /'inquiry_declined'/);
assert.match(sql, /'inquiry_expired'/);
assert.match(sql, /'booking_cta_clicked'/);
assert.match(sql, /'booking_request_denied'/);
assert.match(sql, /'phone_mask_clicked'/);
assert.match(sql, /'phone_disclosure_succeeded'/);
assert.match(sql, /'phone_disclosure_denied'/);
assert.match(sql, /'phone_call_clicked'/);
assert.match(sql, /'whatsapp_clicked'/);
assert.match(sql, /result in \('attempted', 'succeeded', 'denied'\)/);
assert.doesNotMatch(sql, /booking_request_submitted/);
assert.doesNotMatch(sql, /booking_approved/);
assert.doesNotMatch(sql, /booking_rejected/);
assert.doesNotMatch(sql, /booking_withdrawn/);
assert.doesNotMatch(sql, /booking_completed/);

assert.match(sql, /contact_events_dedupe_uidx/);
assert.match(sql, /contact_events_pair_time_idx/);
assert.match(sql, /d:YYYY-MM-DD/);
assert.match(sql, /Asia\/Jerusalem/);
assert.match(executable, /on conflict \(parent_id, sitter_id, event_name, dedupe_key\) where dedupe_key is not null/);

assert.match(sql, /alter table public\.introductory_inquiries enable row level security/);
assert.match(sql, /alter table public\.contact_events enable row level security/);
assert.match(sql, /revoke all on table public\.introductory_inquiries from authenticated/);
assert.match(sql, /revoke all on table public\.contact_events from authenticated/);
assert.match(sql, /revoke all on table public\.introductory_inquiries from anon/);
assert.match(sql, /revoke all on table public\.contact_events from service_role/);
assert.doesNotMatch(executable, /create policy/i);
assert.doesNotMatch(executable, /grant select on table public\.introductory_inquiries/i);
assert.doesNotMatch(executable, /grant select on table public\.contact_events/i);
assert.match(
  executable,
  /revoke all on function public\.contact_events_write\(text, uuid, uuid, uuid, text, uuid, uuid, text, text, text\) from authenticated/
);
assert.match(executable, /grant execute on function public\.submit_introductory_inquiry\(uuid, text\) to authenticated/);
assert.match(executable, /grant execute on function public\.respond_introductory_inquiry\(uuid, text\) to authenticated/);
assert.match(executable, /grant execute on function public\.record_contact_event\(text, uuid, uuid\) to authenticated/);
assert.doesNotMatch(executable, /record_phone_disclosure_outcome/);
assert.match(executable, /phone disclosure events are not writable until a server disclosure path exists/);
assert.match(executable, /p_event_name in \('phone_disclosure_succeeded', 'phone_disclosure_denied'\)/);
assert.match(executable, /sitter_accepts_parent_request\(p_sitter_id, v_parent\)/);
assert.match(sql, /'unverified_parent'/);
assert.doesNotMatch(executable, /identity_verification_status/);
assert.match(executable, /revoke all on function public\.expire_introductory_inquiries\(\) from authenticated/);
assert.match(executable, /revoke all on function public\.list_contact_funnel_for_admin\(text, text, integer\) from authenticated/);
assert.match(sql, /auth\.role\(\), ''\) is distinct from 'service_role'/);
assert.match(sql, /profiles\.parent_serial/);
assert.match(sql, /profiles\.nanny_serial/);
assert.match(sql, /normalize_parent_public_id/);
assert.match(sql, /normalize_sitter_public_id/);
assert.doesNotMatch(sql, /create sequence/i);
assert.doesNotMatch(sql, /nextval/i);

assert.match(sql, /'approved'/);
assert.match(sql, /'sitter_started'/);
assert.match(sql, /'parent_started'/);
assert.match(sql, /'sitter_ended'/);
assert.match(sql, /'completed'/);
assert.match(sql, /completion_window_not_approved/);
assert.match(sql, /is_blocked_pair/);
assert.match(sql, /is_account_suspended/);

const accessStart = executable.indexOf("function public.contact_phone_access_state");
const accessEnd = executable.indexOf("comment on function public.contact_phone_access_state", accessStart);
assert.ok(accessStart !== -1 && accessEnd > accessStart);
const access = executable.slice(accessStart, accessEnd);
assert.match(access, /when q\.status = 'acknowledged' then true/);
assert.match(access, /when q\.status = 'open' and q\.expires_at <= pg_catalog\.now\(\) then false/);
assert.doesNotMatch(access, /status in \('open', 'acknowledged'\)/);
assert.doesNotMatch(access, /'pending'/);
assert.doesNotMatch(access, /'declined'/);
assert.doesNotMatch(access, /'expired'/);
assert.match(
  access,
  /b\.status in \(\s*'approved',\s*'sitter_started',\s*'parent_started',\s*'sitter_ended'\s*\)/
);

const submitStart = executable.indexOf("function public.submit_introductory_inquiry");
const submitEnd = executable.indexOf("comment on function public.submit_introductory_inquiry", submitStart);
assert.ok(submitStart !== -1 && submitEnd > submitStart);
const submit = executable.slice(submitStart, submitEnd);
assert.match(submit, /p\.role = 'parent'/);
assert.match(submit, /coalesce\(sp\.is_public, false\) = true/);
assert.match(submit, /sp\.onboarding_completed_at is not null/);
assert.match(submit, /coalesce\(sp\.is_paused, false\) = false/);
assert.match(submit, /sitter\.suspended_at is null/);
assert.match(submit, /not public\.is_account_suspended\(p_sitter_id\)/);
assert.match(submit, /v_reason := 'sitter_not_found'/);
assert.match(submit, /sitter_accepts_parent_request\(p_sitter_id, v_parent\)/);
assert.doesNotMatch(executable, /interval '24 hours'/);
assert.doesNotMatch(executable, /interval '7 days'/);

assert.doesNotMatch(executable, /payout_bit_phone|payout_paybox_phone|referee_phone|wa\.me|profiles\.phone|\.phone\b/i);
assert.doesNotMatch(executable, /update\s+public\.bookings/i);
assert.doesNotMatch(executable, /insert\s+into\s+public\.bookings/i);
assert.doesNotMatch(executable, /create\s+(or replace\s+)?trigger[\s\S]*on\s+public\.bookings/i);
assert.doesNotMatch(sql, /whatsapp-handoff|isWhatsAppHandoffStatus|notify_booking_insert|expire_pending_bookings/);
assert.match(sql, /anynanny-expire-introductory-inquiries/);
assert.doesNotMatch(sql, /anynanny-pending-booking-lifecycle/);

assert.match(sql, /acknowledge = מאשרת יצירת קשר/);
assert.match(sql, /decline = דוחה את הפנייה/);
assert.match(executable, /select q\.id, q\.status, q\.body/);
const adminSql = executable.slice(executable.indexOf("function public.list_contact_funnel_for_admin"));
assert.ok(adminSql.length > 0);
assert.doesNotMatch(adminSql, /\.body\b/);
assert.match(sql, /on delete cascade/);
assert.match(sql, /booking_id uuid references public\.bookings \(id\) on delete set null/);

const untouched = [
  "lib/bookings/create-booking.ts",
  "lib/chat/whatsapp-handoff-server.ts",
  "components/parent/book-shift-modal.tsx",
  "app/parent/sitter/[sitterId]/page.tsx"
];
for (const file of untouched) {
  const src = read(file);
  assert.doesNotMatch(src, /introductory_inquiries|contact_events|record_contact_event/);
}

console.log("contact funnel foundation checks passed.");
