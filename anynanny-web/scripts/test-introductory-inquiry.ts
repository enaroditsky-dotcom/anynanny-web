import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inquiryBodyError, inquiryReasonMessage, parseOwnInquiry } from "../lib/inquiries/messages";
import { notificationDedupeKey, notificationHrefForKind } from "../lib/notifications/kinds";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

assert.equal(inquiryBodyError("   "), "יש לכתוב הודעה באורך של עד 1000 תווים.");
assert.equal(inquiryBodyError("א".repeat(1001)), "יש לכתוב הודעה באורך של עד 1000 תווים.");
assert.equal(inquiryBodyError("שלום"), null);
assert.match(inquiryReasonMessage("duplicate_open"), /ממתינה/);
assert.match(inquiryReasonMessage("expired"), /פגה/);
assert.match(inquiryReasonMessage("blocked"), /לא ניתן/);
assert.equal(
  parseOwnInquiry({ id: "i1", sitter_id: "s1", status: "open", body: "שלום", phone: "0501234567" })?.body,
  "שלום"
);
assert.equal(parseOwnInquiry({ id: "i1", sitter_id: "s1", status: "secret" }), null);
assert.equal("phone" in (parseOwnInquiry({
  id: "i1",
  sitter_id: "s1",
  status: "acknowledged",
  body: "שלום"
}) ?? {}), false);

const sql = read("supabase/migrations/20261204140000_introductory_inquiry_inbox_and_phone.sql");
const respond = sql.slice(sql.indexOf("function public.respond_introductory_inquiry"), sql.indexOf("function public.list_my_inquiries"));
assert.match(respond, /expires_at <= pg_catalog\.now\(\)/);
assert.match(respond, /expires_at > pg_catalog\.now\(\)/);
assert.match(respond, /מאשרת יצירת קשר/);
assert.match(respond, /דוחה את הפנייה/);

const reveal = sql.slice(sql.indexOf("function public.reveal_granted_contact_phone"), sql.indexOf("function public.introductory_inquiries_notify"));
assert.match(reveal, /contact_phone_access_state/);
assert.match(reveal, /pr\.phone/);
assert.doesNotMatch(reveal, /payout_bit_phone|payout_paybox_phone/);
assert.match(reveal, /revoke all on function public\.reveal_granted_contact_phone\(uuid\) from service_role/);
assert.match(reveal, /grant execute on function public\.reveal_granted_contact_phone\(uuid\) to authenticated/);

const list = sql.slice(sql.indexOf("function public.list_my_inquiries"), sql.indexOf("function public.reveal_granted_contact_phone"));
assert.match(list, /'expired'/);
assert.doesNotMatch(list, /pr\.phone|payout_bit_phone|payout_paybox_phone/);
assert.match(list, /is_blocked_pair/);
assert.match(list, /is_account_suspended/);

const notify = sql.slice(sql.indexOf("function public.introductory_inquiries_notify"));
assert.match(notify, /introductory_inquiry/);
assert.match(notify, /התקבלה פניית היכרות חדשה/);
assert.doesNotMatch(notify, /new\.body/);
assert.match(notify, /revoke all on function public\.introductory_inquiries_notify\(\) from authenticated/);

const parentRoute = read("app/api/parent/inquiries/route.ts");
const sitterRoute = read("app/api/sitter/inquiries/route.ts");
const phoneRoute = read("app/api/parent/sitter/[id]/contact-phone/route.ts");
assert.match(parentRoute, /requireInquiryRole\("parent"\)/);
assert.match(parentRoute, /submitIntroductoryInquiry/);
assert.doesNotMatch(parentRoute, /row\.body/);
assert.match(sitterRoute, /requireInquiryRole\("sitter"\)/);
assert.match(sitterRoute, /respondToInquiry/);
assert.match(phoneRoute, /requireInquiryRole\("parent"\)/);
assert.match(phoneRoute, /revealGrantedPhone/);
assert.match(phoneRoute, /phone: null/);
assert.doesNotMatch(phoneRoute, /payout_bit_phone|payout_paybox_phone/);

const inbox = read("components/inquiries/inquiry-messages-list.tsx");
assert.match(inbox, /מאשרת יצירת קשר/);
assert.match(inbox, /דוחה את הפנייה/);
assert.match(inbox, /ביטול הפנייה/);
assert.match(inbox, /row\.status === "open"/);

const server = read("lib/inquiries/server.ts");
assert.match(server, /profile\.role !== role/);
assert.match(server, /normalizeIsraeliMobileForStorage/);
assert.match(server, /submit_introductory_inquiry/);
assert.match(server, /respond_introductory_inquiry/);
assert.match(server, /reveal_granted_contact_phone/);
assert.doesNotMatch(server, /payout_bit_phone|payout_paybox_phone/);

assert.equal(notificationHrefForKind("introductory_inquiry", "sitter", {}), "/sitter/messages");
assert.equal(
  notificationHrefForKind("introductory_inquiry", "sitter", { inquiry_id: "inq-1" }),
  "/sitter/messages?inquiry=inq-1"
);
assert.equal(notificationHrefForKind("introductory_inquiry", "parent", { sitter_id: "sitter-1" }), "/parent/messages");
assert.equal(
  notificationHrefForKind("introductory_inquiry", "parent", { inquiry_id: "inq-1" }),
  "/parent/messages?inquiry=inq-1"
);
assert.equal(notificationDedupeKey("introductory_inquiry", { inquiryId: "inq-1" }), "inq-1");

console.log("introductory inquiry checks passed");
