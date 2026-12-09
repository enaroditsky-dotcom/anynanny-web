import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inquiryReasonMessage, parseOwnInquiry } from "../lib/inquiries/messages";
import { notificationHrefForKind } from "../lib/notifications/kinds";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function sliceFn(sql: string, name: string, next: string): string {
  const start = sql.indexOf(name);
  const end = sql.indexOf(next, start + name.length);
  assert.ok(start !== -1 && end > start, name);
  return sql.slice(start, end);
}

const sql = read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql");
const executable = sql.replace(/--[^\n]*/g, "");
const prior = read("supabase/migrations/20261202160000_introductory_inquiries_and_contact_events.sql");
const reveal = read("supabase/migrations/20261204140000_introductory_inquiry_inbox_and_phone.sql");

assert.match(sql, /Do not apply this file to Production or Staging/);
assert.match(sql, /Restore public\.contact_phone_access_state/);
assert.match(sql, /bookings_insert_parent/);
assert.doesNotMatch(executable, /create policy/i);
assert.doesNotMatch(executable, /grant select on table public\.introductory_inquiries/i);
assert.doesNotMatch(executable, /drop index.*introductory_inquiries_one_open_pair_uidx/i);
assert.doesNotMatch(executable, /payout_bit_phone|payout_paybox_phone|referee_phone/);
assert.match(prior, /when q\.status = 'acknowledged' then true/);
assert.match(reveal, /pr\.phone/);
assert.doesNotMatch(reveal, /payout_bit_phone|payout_paybox_phone/);

const access = sliceFn(executable, "function public.contact_phone_access_state", "comment on function public.contact_phone_access_state");
assert.match(access, /v_parent uuid := auth\.uid\(\)/);
assert.match(access, /is_blocked_pair/);
assert.match(access, /is_account_suspended/);
assert.match(access, /sitter_accepts_parent_request/);
assert.match(access, /q\.status = 'acknowledged'/);
assert.match(access, /q\.status = 'open'/);
assert.match(access, /q\.expires_at > pg_catalog\.now\(\)/);
assert.match(access, /phone_disclosure_immediate_allowed/);
assert.match(access, /v_immediate/);
assert.match(access, /q\.status = 'open'/);
assert.match(access, /b\.status = 'pending' and v_parent_allowed/);
assert.match(access, /'approved', 'sitter_started', 'parent_started', 'sitter_ended'/);
assert.doesNotMatch(access, /pr\.phone|profile\.phone|payout_bit_phone/);
assert.match(executable, /revoke all on function public\.contact_phone_access_state\(uuid\) from service_role/);
assert.match(executable, /grant execute on function public\.contact_phone_access_state\(uuid\) to authenticated/);
assert.match(sql, /mode text not null default 'off'/);
assert.match(sql, /check \(mode in \('off', 'test', 'on'\)\)/);
assert.match(executable, /revoke all on table public\.phone_disclosure_activation from public, anon, authenticated, service_role/);
assert.match(executable, /revoke all on function public\.set_phone_disclosure_mode\(text\) from public, anon, authenticated/);
assert.match(executable, /grant execute on function public\.set_phone_disclosure_mode\(text\) to service_role/);
assert.doesNotMatch(executable, /grant execute on function public\.set_phone_disclosure_mode\(text\) to authenticated/);
assert.doesNotMatch(executable, /grant execute on function public\.phone_disclosure_immediate_allowed\(uuid, uuid\) to authenticated/);

const activationRoute = read("app/api/admin/phone-disclosure/route.ts");
const adminGate = activationRoute.indexOf("requireAdminApi");
const modeChange = activationRoute.indexOf("set_phone_disclosure_mode");
assert.ok(adminGate !== -1 && modeChange > adminGate);
assert.match(activationRoute, /normalizeIsraeliMobileForStorage/);
assert.doesNotMatch(activationRoute, /profiles\.phone|payout_bit_phone|payout_paybox_phone/);
assert.match(read("lib/legal/privacy-release.ts"), /publicationDateLabel: "8 בדצמבר 2026"/);

const submit = sliceFn(executable, "function public.submit_introductory_inquiry", "comment on function public.submit_introductory_inquiry");
assert.match(submit, /v_parent uuid := auth\.uid\(\)/);
assert.match(submit, /status in \('declined', 'cancelled'\)/);
assert.match(submit, /interval '24 hours'/);
assert.match(submit, /Asia\/Jerusalem/);
assert.match(submit, /\) >= 8 then/);
assert.match(submit, /v_reason := 'cooldown'/);
assert.match(submit, /v_reason := 'daily_limit'/);
assert.match(submit, /v_reason := 'duplicate_open'/);
assert.match(submit, /sitter_accepts_parent_request/);
assert.match(submit, /status = 'expired'/);
assert.match(submit, /expires_at <= pg_catalog\.now\(\)/);
assert.match(executable, /grant execute on function public\.submit_introductory_inquiry\(uuid, text\) to authenticated/);
assert.match(executable, /revoke all on function public\.submit_introductory_inquiry\(uuid, text\) from service_role/);

const cancel = sliceFn(executable, "function public.cancel_introductory_inquiry", "comment on function public.cancel_introductory_inquiry");
assert.match(cancel, /v_actor uuid := auth\.uid\(\)/);
assert.match(cancel, /q\.parent_id = v_actor/);
assert.match(cancel, /status = 'cancelled'/);
assert.match(cancel, /expires_at > pg_catalog\.now\(\)/);
assert.match(cancel, /inquiry_cancelled/);
assert.match(cancel, /p\.role = 'parent'/);
assert.match(executable, /grant execute on function public\.cancel_introductory_inquiry\(uuid\) to authenticated/);
assert.match(executable, /revoke all on function public\.cancel_introductory_inquiry\(uuid\) from service_role/);
assert.match(executable, /revoke all on function public\.introductory_inquiries_notify\(\) from authenticated/);

const notify = sliceFn(executable, "function public.introductory_inquiries_notify", "revoke all on function public.introductory_inquiries_notify");
assert.match(notify, /new\.status = 'cancelled'/);
assert.match(notify, /v_user := new\.sitter_id/);
assert.match(notify, /ההורה ביטל את פניית ההיכרות/);
assert.doesNotMatch(notify, /new\.body/);

const guard = sliceFn(executable, "function public.introductory_inquiries_before_write", "revoke all on function public.introductory_inquiries_before_write");
assert.match(guard, /new\.status = 'cancelled'/);
assert.match(guard, /cannot be cancelled after expiry/);
assert.match(guard, /cannot expire before 72 hours/);

assert.equal(inquiryReasonMessage("cooldown"), "לא ניתן להשלים את הפעולה.");
assert.doesNotMatch(read("lib/inquiries/messages.ts"), /24 שעות/);
assert.match(inquiryReasonMessage("daily_limit"), /8/);

const cooldownRemoval = read("supabase/migrations/20261209100000_remove_introductory_inquiry_cooldown.sql");
assert.match(cooldownRemoval, /lock_parent_daily_contact_requests\(v_parent\)/);
assert.match(cooldownRemoval, /parent_daily_contact_request_count\(v_parent\) >= 8/);
assert.match(cooldownRemoval, /v_reason := 'duplicate_open'/);
assert.match(cooldownRemoval, /is_blocked_pair/);
assert.match(cooldownRemoval, /is_account_suspended/);
assert.match(cooldownRemoval, /grant execute on function public\.submit_introductory_inquiry\(uuid, text\) to authenticated/);
assert.doesNotMatch(cooldownRemoval, /interval '24 hours'|v_reason := 'cooldown'/);
assert.doesNotMatch(cooldownRemoval, /phone_disclosure_mode|set_phone_disclosure_mode|contact_phone_access_state/);
assert.doesNotMatch(cooldownRemoval, /delete from public\.introductory_inquiries|drop policy if exists bookings_insert_parent/);
const cancelled = parseOwnInquiry({
  id: "i1",
  sitter_id: "s1",
  status: "cancelled",
  body: "שלום",
  phone: "0501234567"
});
assert.equal(cancelled?.status, "cancelled");
assert.equal(cancelled?.body, "שלום");
assert.equal(cancelled != null && "phone" in cancelled, false);

const parentMessages = read("app/parent/messages/page.tsx");
const sitterMessages = read("app/sitter/messages/page.tsx");
const bookingInbox = read("components/chat/booking-chat-inbox.tsx");
assert.doesNotMatch(parentMessages, /InquiryMessagesList/);
assert.match(parentMessages, /ParentBookingChatInbox/);
assert.match(parentMessages, /\/parent\/chat\//);
assert.doesNotMatch(sitterMessages, /InquiryMessagesList/);
assert.match(sitterMessages, /SitterBookingChatInbox/);
assert.match(sitterMessages, /\/sitter\/chat\//);
assert.match(bookingInbox, /InquiryConversationCard/);
assert.match(bookingInbox, /שלחו פניית היכרות או בקשת משמרת/);
assert.doesNotMatch(bookingInbox, /InquiryMessagesList|introductory_inquiries/);
assert.match(read("app/sitter/inquiries/page.tsx"), /redirect\("\/sitter\/messages"\)/);
assert.equal(notificationHrefForKind("introductory_inquiry", "sitter", {}), "/sitter/messages");
assert.equal(
  notificationHrefForKind("introductory_inquiry", "sitter", { inquiry_id: "inq-9" }),
  "/sitter/messages?inquiry=inq-9"
);
assert.equal(notificationHrefForKind("introductory_inquiry", "parent", {}), "/parent/messages");

const list = read("components/inquiries/inquiry-conversation-card.tsx");
const cancelButton = read("components/inquiries/inquiry-cancel-button.tsx");
const thread = read("components/inquiries/inquiry-chat-thread.tsx");
assert.match(list, /left-2 top-2/);
assert.match(list, /פניית היכרות/);
assert.match(list, /לא נקרא/);
assert.match(list, /InquiryCancelButton/);
assert.match(cancelButton, /ביטול פניית היכרות/);
assert.match(cancelButton, /האם לבטל את פניית ההיכרות\?/);
assert.match(cancelButton, /ביטול הפנייה/);
assert.match(cancelButton, /חזרה/);
assert.doesNotMatch(cancelButton, /window\.confirm/);
assert.match(cancelButton, /decision: "cancel"/);
assert.match(thread, /מאשרת יצירת קשר/);
assert.match(thread, /דוחה את הפנייה/);
assert.match(thread, /InquiryCancelButton/);
assert.match(read("components/inquiries/inquiry-messages-list.tsx"), /INQUIRY_VIEWED_EVENT/);

const cards = read("components/notifications/global-coordination-notifications.tsx");
assert.match(cards, /INQUIRY_VIEWED_EVENT/);
assert.match(cards, /inquiryId/);
assert.doesNotMatch(cards, /\/sitter\/inquiries/);

const parentRoute = read("app/api/parent/inquiries/route.ts");
assert.match(parentRoute, /decision === "cancel"/);
assert.match(parentRoute, /cancelIntroductoryInquiry/);
assert.doesNotMatch(parentRoute, /row\.body/);
assert.match(read("lib/inquiries/server.ts"), /cancel_introductory_inquiry/);
assert.match(read("lib/notifications/read-state.ts"), /payload->>inquiry_id/);

const profile = read("app/parent/sitter/[sitterId]/page.tsx");
assert.match(profile, /\/api\/parent\/sitter\/\$\{encodeURIComponent\(sitterId\)\}\/contact-phone/);
assert.doesNotMatch(profile, /introductory_inquiries|contact_events|record_contact_event/);
assert.match(read("components/sitter/sitter-personal-area.tsx"), /SITTER_PHONE_DISCLOSURE_COPY/);
const policy = read("components/legal/privacy-policy-document.tsx");
const prepared = read("lib/legal/inquiry-phone-disclosure.ts");
assert.match(prepared, /אין צורך באישור הבייביסיטרית/);
assert.match(prepared, /מספר שכבר הוצג/);
assert.doesNotMatch(policy, /אין צורך באישור הבייביסיטרית/);
assert.match(read("lib/legal/privacy-release.ts"), /PRIVACY_POLICY_V12_VERSION/);
assert.match(read("lib/legal/privacy-release.ts"), /publicationDateLabel: "8 בדצמבר 2026"/);
assert.match(read("app/api/parent/contact-phones/route.ts"), /revealGrantedPhone/);
assert.doesNotMatch(read("app/api/parent/contact-phones/route.ts"), /payout_bit_phone|payout_paybox_phone/);
assert.match(read("app/parent/search/results/page.tsx"), /\/api\/parent\/contact-phones/);
assert.match(read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql"), /dedupe_key = new\.id::text/);
const bookingSql = read("supabase/migrations/20261206200000_submit_booking_request.sql");
assert.match(bookingSql, /Does not drop bookings_insert_parent/);
assert.doesNotMatch(bookingSql, /drop policy if exists bookings_insert_parent/);
assert.doesNotMatch(bookingSql, /revoke insert on table public\.bookings from authenticated/);
const revokeInsertSql = read("supabase/migrations/20261208140000_revoke_direct_booking_insert.sql");
assert.match(revokeInsertSql, /only after/);
assert.match(revokeInsertSql, /drop policy if exists bookings_insert_parent/);
assert.match(revokeInsertSql, /revoke insert on table public\.bookings from authenticated/);
assert.match(bookingSql, /parent_daily_contact_request_count\(v_parent\) >= 8/);
assert.match(bookingSql, /pg_catalog\.pg_advisory_xact_lock/);
assert.match(bookingSql, /anynanny\.parent_daily_contact:/);
assert.match(bookingSql, /revoke all on function public\.lock_parent_daily_contact_requests\(uuid\) from authenticated/);
for (const bounds of [
  ["function public.submit_introductory_inquiry", "comment on function public.submit_introductory_inquiry"],
  ["function public.submit_booking_request", "comment on function public.submit_booking_request"]
] as const) {
  const body = sliceFn(bookingSql, bounds[0], bounds[1]);
  const lockAt = body.indexOf("lock_parent_daily_contact_requests(v_parent)");
  const countAt = body.indexOf("parent_daily_contact_request_count(v_parent)");
  assert.ok(lockAt !== -1 && countAt !== -1 && lockAt < countAt, bounds[0]);
}
assert.match(bookingSql, /sitter_window_is_available/);
assert.match(bookingSql, /sitter_accepts_parent_request/);
assert.match(bookingSql, /is_blocked_pair/);
assert.match(bookingSql, /is_account_suspended/);
assert.match(bookingSql, /parent_has_unresolved_payment_dispute/);
assert.match(bookingSql, /status',\s*'pending'/);
assert.doesNotMatch(bookingSql, /bookings_update_sitter/);
assert.match(read("lib/bookings/create-booking.ts"), /submit_booking_request/);
assert.doesNotMatch(read("lib/bookings/create-booking.ts"), /\.insert\(/);
assert.doesNotMatch(read("lib/bookings/create-booking.ts"), /introductory_inquiries|contact_events|record_contact_event/);

console.log("inquiry messages and phone checks passed");
