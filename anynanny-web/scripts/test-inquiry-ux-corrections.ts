import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  introductoryInquiryNotificationBody,
  introductoryInquiryNotificationTitle,
  mapCoordinationNotificationRow
} from "../lib/notifications/coordination";
import {
  clearParentSearchMemory,
  parentSearchMemoryKey,
  parentSearchMemoryWithoutPastPeriod,
  readParentSearchMemory,
  writeParentSearchMemory,
  type ParentSearchMemoryStorage
} from "../lib/sitter/parent-search-memory";
import { defaultParentSearchFilters, normalizeParentSearchFilters } from "../lib/sitter/parent-search-filters";
import { sitterPhoneLockGuidance } from "../lib/sitter/phone-lock-guidance";
import { relevantInquiryStatusForSitter } from "../lib/inquiries/messages";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

const oldNotify = read("supabase/migrations/20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql");
const repair = read("supabase/migrations/20261209120000_repair_introductory_inquiry_notification_text.sql");
const title = "פניית היכרות";
assert.ok(oldNotify.includes(title));
assert.ok(repair.includes(`v_title := '${title}'`));
assert.equal(Buffer.from(title, "utf8").toString("utf8"), title);
assert.equal(repair.includes("\uFFFD"), false);
assert.match(repair, /kind = 'introductory_inquiry'/);
assert.match(repair, /not like 'm:%'/);
assert.match(repair, /n\.title is distinct from repair\.title/);
assert.doesNotMatch(repair, /delete from public\.notifications|phone_disclosure_mode|interval '24 hours'|bookings_insert_parent/);
assert.match(repair, /PGCLIENTENCODING/);

const garbled = mapCoordinationNotificationRow({
  id: "n1",
  kind: "introductory_inquiry",
  title: "????",
  body: "????",
  payload: { status: "open", inquiry_id: "inq-1" },
  created_at: "2026-12-09T08:00:00.000Z",
  dedupe_key: "inq-1"
});
assert.equal(garbled?.title, title);
assert.equal(garbled?.body, "התקבלה פניית היכרות חדשה.");
assert.equal(introductoryInquiryNotificationTitle("הודעה חדשה בפניית היכרות", { message_id: "m1" }), "הודעה חדשה בפניית היכרות");
assert.equal(introductoryInquiryNotificationBody("שלום", { message_id: "m1", status: "open" }), "שלום");
assert.equal(
  mapCoordinationNotificationRow({
    id: "booking",
    kind: "booking_request",
    title: "בקשת תיאום משמרת",
    body: "נשאר",
    payload: { booking_id: "b1" },
    created_at: "2026-12-09T08:00:00.000Z"
  })?.title,
  "בקשת תיאום משמרת"
);

class MemoryStorage implements ParentSearchMemoryStorage {
  values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

const storage = new MemoryStorage();
const parentA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01";
const parentB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01";
const saved = normalizeParentSearchFilters({
  selectedCity: "חיפה",
  searchDate: "2026-12-20",
  searchEndDate: "2026-12-20",
  searchStartHour: "09",
  searchStartMinute: "00",
  searchEndHour: "12",
  searchEndMinute: "30",
  minYearsExperience: 3,
  minRating: "4",
  transport: "self",
  maxHourlyRate: 90,
  serviceType: "babysitter",
  verifiedOnly: true,
  favoritesOnly: true,
  searchSitterSerial: "AN-1004"
});
writeParentSearchMemory(parentA, saved, storage);
const restored = readParentSearchMemory(parentA, new Date("2026-12-09T08:00:00.000Z"), storage);
assert.equal(restored?.selectedCity, "חיפה");
assert.equal(restored?.searchDate, "2026-12-20");
assert.equal(restored?.searchEndDate, "2026-12-20");
assert.equal(restored?.searchStartHour, "09");
assert.equal(restored?.searchEndMinute, "30");
assert.equal(restored?.minYearsExperience, 3);
assert.equal(restored?.minRating, "4");
assert.equal(restored?.transport, "self");
assert.equal(restored?.maxHourlyRate, 90);
assert.equal(restored?.verifiedOnly, true);
assert.equal(restored?.favoritesOnly, true);
assert.equal(restored?.searchSitterSerial, "AN-1004");
assert.equal(readParentSearchMemory(parentB, new Date("2026-12-09T08:00:00.000Z"), storage), null);
assert.notEqual(parentSearchMemoryKey(parentA), parentSearchMemoryKey(parentB));

const past = parentSearchMemoryWithoutPastPeriod(saved, new Date("2026-12-21T10:00:00.000Z"));
assert.equal(past.searchDate, "");
assert.equal(past.searchEndDate, "");
assert.equal(past.searchStartHour, "");
assert.equal(past.selectedCity, "חיפה");
assert.equal(past.searchSitterSerial, "AN-1004");
clearParentSearchMemory(parentA, storage);
assert.equal(readParentSearchMemory(parentA, new Date("2026-12-09T08:00:00.000Z"), storage), null);
assert.deepEqual(defaultParentSearchFilters().selectedCity, "");

const searchPage = read("app/parent/search/page.tsx");
assert.match(searchPage, /נקה את תנאי החיפוש/);
assert.match(searchPage, /clearParentSearchMemory/);
assert.match(searchPage, /readParentSearchMemory/);
assert.doesNotMatch(searchPage, /router\.push\(parentSearchResultsPath\(empty/);
assert.match(searchPage, /validateParentSearchCriteria/);

assert.equal(sitterPhoneLockGuidance().includes("מיד"), false);
assert.match(sitterPhoneLockGuidance(), /אחרי אישור/);
assert.doesNotMatch(sitterPhoneLockGuidance({ inquiryStatus: "open" }), /יש לשלוח תחילה|שלחו פניית היכרות/);
assert.match(sitterPhoneLockGuidance({ inquiryStatus: "open" }), /כבר נשלחה/);
assert.match(sitterPhoneLockGuidance({ hasPendingBooking: true }), /בקשת משמרת כבר נשלחה/);
assert.equal(sitterPhoneLockGuidance({ inquiryStatus: "acknowledged" }).includes("אינו מוצג"), true);
assert.equal(
  relevantInquiryStatusForSitter(
    [
      { sitterId: "s1", status: "declined", createdAt: "2026-12-09T10:00:00.000Z" },
      { sitterId: "s1", status: "open", createdAt: "2026-12-09T09:00:00.000Z" }
    ],
    "s1"
  ),
  "open"
);

const card = read("components/inquiries/inquiry-conversation-card.tsx");
assert.match(card, /left-2 top-2/);
assert.match(card, /text-right/);
assert.doesNotMatch(card, /flex-row-reverse/);
const profile = read("components/parent/parent-sitter-profile-card.tsx");
assert.match(profile, /הפנייה נשלחה וממתינה לתשובה\./);
assert.match(profile, /ניתן לעקוב אחר הפנייה ולבטל אותה באזור ההודעות\./);
assert.match(profile, /מעבר להודעות/);
assert.match(profile, /href="\/parent\/messages"/);
assert.doesNotMatch(profile, /הפנייה ממתינה לתשובה\./);
const thread = read("components/inquiries/inquiry-chat-thread.tsx");
assert.match(thread, /loadState === "error"/);
assert.match(thread, /נסו שוב/);
assert.match(thread, /טוען שיחה/);
const cancel = read("components/inquiries/inquiry-cancel-button.tsx");
assert.match(cancel, /role="dialog"/);
assert.doesNotMatch(cancel, /window\.confirm/);
assert.doesNotMatch(read("components/bookings/pending-withdraw-button.tsx"), /ביטול פניית היכרות/);

console.log("inquiry and search ux checks passed");
