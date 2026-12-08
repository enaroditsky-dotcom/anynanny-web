import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inquiryConversationHref, inquiryThreadWritable } from "../lib/inquiries/messages";
import { appendInquiryMessage, normalizeInquiryMessageRow } from "../lib/inquiries/thread";
import { isPrivacyPolicyV13InForce } from "../lib/legal/privacy-release";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

console.log("SOURCE AND LOGIC TEST: no database connection");

const now = Date.parse("2026-12-07T12:00:00.000Z");
const future = "2026-12-08T12:00:00.000Z";
const past = "2026-12-06T12:00:00.000Z";
assert.equal(inquiryThreadWritable("open", future, now), true);
assert.equal(inquiryThreadWritable("open", past, now), false);
assert.equal(inquiryThreadWritable("acknowledged", past, now), true);
assert.equal(inquiryThreadWritable("acknowledged", future, now), true);
assert.equal(inquiryThreadWritable("declined", future, now), false);
assert.equal(inquiryThreadWritable("cancelled", future, now), false);
assert.equal(inquiryThreadWritable("expired", future, now), false);
assert.equal(inquiryConversationHref("sitter", "inq-1"), "/sitter/messages?inquiry=inq-1");
assert.equal(inquiryConversationHref("parent", ""), "/parent/messages");

const first = normalizeInquiryMessageRow({
  id: "inq-1",
  inquiry_id: "inq-1",
  sender_id: "parent-1",
  content: "שלום",
  created_at: past
});
assert.ok(first);
const again = appendInquiryMessage([first], first, "inq-1");
assert.equal(again.length, 1);
const otherThread = appendInquiryMessage([first], { ...first, id: "m-2", inquiry_id: "other" }, "inq-1");
assert.equal(otherThread.length, 1);

const sql = read("supabase/migrations/20261207120000_inquiry_messages.sql");
const executable = sql.replace(/--[^\n]*/g, "");
assert.match(sql, /Do not apply this file to Production or Staging/);
assert.doesNotMatch(executable, /alter table public\.messages/i);
assert.doesNotMatch(executable, /payout_bit_phone|payout_paybox_phone|profiles\.phone/);
assert.match(executable, /grant select on table public\.inquiry_messages to authenticated/);
assert.match(executable, /inquiry_message_row_visible\(inquiry_id\)/);
assert.match(executable, /grant execute on function public\.inquiry_message_row_visible\(uuid\) to authenticated/);
assert.doesNotMatch(executable, /grant select on table public\.introductory_inquiries/i);
assert.doesNotMatch(executable, /grant insert on table public\.inquiry_messages/i);
assert.doesNotMatch(executable, /for insert/i);
assert.match(executable, /revoke all on function public\.send_inquiry_message\(uuid, text\) from anon/);
assert.match(executable, /revoke all on function public\.inquiry_participant_state\(uuid\) from authenticated/);
assert.match(executable, /grant execute on function public\.send_inquiry_message\(uuid, text\) to authenticated/);
assert.match(executable, /is_blocked_pair/);
assert.match(executable, /is_account_suspended/);
assert.match(executable, /v_status in \('open', 'acknowledged'\)/);
assert.match(executable, /new\.id = new\.inquiry_id/);
assert.match(executable, /on conflict \(id\) do nothing/);
assert.match(sql, /Acknowledged inquiries stay writable after expires_at/);
assert.match(read("components/inquiries/inquiry-chat-thread.tsx"), /ChatThreadSurface/);
assert.match(read("components/chat/ChatInterface.tsx"), /ChatThreadSurface/);
assert.match(read("components/chat/ChatInterface.tsx"), /sendBookingMessage/);
assert.doesNotMatch(read("components/inquiries/inquiry-chat-thread.tsx"), /sendBookingMessage|booking_id/);
assert.match(read("components/notifications/global-coordination-notifications.tsx"), /data-inquiry-notice-flow="below-header"/);
assert.equal(isPrivacyPolicyV13InForce(), true);
assert.match(read("lib/legal/inquiry-phone-disclosure.ts"), /גם בלי הזמנה/);
assert.doesNotMatch(read("components/legal/privacy-policy-document.tsx"), /גם בלי הזמנה/);
assert.match(read("lib/legal/privacy-release.ts"), /published: true/);
assert.match(read("lib/legal/privacy-release.ts"), /8 בדצמבר 2026/);

console.log("inquiry thread source and logic checks passed");
console.log("database tests: not run by this file");
console.log("end-to-end tests: not run by this file");
