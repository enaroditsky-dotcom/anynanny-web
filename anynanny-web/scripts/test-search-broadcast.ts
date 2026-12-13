import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  SEARCH_BROADCAST_DECLINE_LABEL,
  SEARCH_BROADCAST_DESCRIPTION,
  SEARCH_BROADCAST_HELP,
  SEARCH_BROADCAST_INTERESTED_LABEL,
  SEARCH_BROADCAST_SUBMIT_RPC,
  SEARCH_BROADCAST_TITLE,
  searchBroadcastButtonLabel,
  searchBroadcastReasonMessage,
  searchBroadcastRpcArgs
} from "../lib/broadcast/search-broadcast";
import {
  SEARCH_BROADCAST_ANALYTICS_AVAILABLE,
  SEARCH_BROADCAST_ANALYTICS_LIMITATION
} from "../lib/broadcast/search-broadcast-analytics";
import {
  SEARCH_BROADCAST_DAILY_LIMIT,
  SEARCH_BROADCAST_VERIFICATION_FOLLOWUP,
  SEARCH_BROADCAST_VERIFICATION_TITLE,
  SEARCH_BROADCAST_VERIFY_CTA,
  SEARCH_BROADCAST_BACK_CTA,
  broadcastSubmissionDecision,
  isSearchBroadcastIdempotencyKey,
  searchBroadcastPhoneExpiresAt,
  searchBroadcastPhoneGrantActive,
  searchBroadcastReturnPath,
  searchBroadcastSentMessage,
  searchBroadcastVerificationBody,
  searchBroadcastVerificationHref
} from "../lib/broadcast/search-broadcast-rules";
import { parentSearchResultsPath } from "../lib/sitter/parent-search-filters";
import { resolveIdentityVerificationNext } from "../lib/identity/verification-next";
import { parentIdentityVerificationHref } from "../lib/trust/request-recipient-filters";
import { PRIVACY_POLICY_V13_RELEASE } from "../lib/legal/privacy-release";
import { ANYNANNY_NOW_USER_FACING_ENABLED } from "../lib/broadcast/now-user-facing";
import { notificationDedupeKey, notificationHrefForKind } from "../lib/notifications/kinds";
import { normalizeParentSearchFilters } from "../lib/sitter/parent-search-filters";
import { privacySafeBodyForKind } from "../lib/push/payload";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

assert.equal(ANYNANNY_NOW_USER_FACING_ENABLED, false);
assert.equal(SEARCH_BROADCAST_TITLE, "שלח לכולם");
assert.equal(
  SEARCH_BROADCAST_DESCRIPTION,
  "באפשרותך לפנות לכל הבייביסיטריות שעונות לתנאי החיפוש שהזנת."
);
assert.match(SEARCH_BROADCAST_HELP, /במקביל/);
assert.equal(searchBroadcastButtonLabel(4), "שלח ל-4 בייביסיטריות");

const filters = normalizeParentSearchFilters({
  selectedCity: "חיפה",
  searchDate: "2026-12-20",
  searchEndDate: "2026-12-20",
  searchStartHour: "18",
  searchStartMinute: "00",
  searchEndHour: "22",
  searchEndMinute: "00",
  minYearsExperience: 3,
  minRating: "4",
  maxHourlyRate: 80,
  verifiedOnly: true,
  favoritesOnly: true,
  serviceType: "babysitter"
});
const args = searchBroadcastRpcArgs(filters);
assert.equal(args.p_search_city, "חיפה");
assert.equal(args.p_min_years_experience, 3);
assert.equal(args.p_min_rating, 4);
assert.equal(args.p_max_hourly_rate, 80);
assert.equal(args.p_verified_only, true);
assert.equal(args.p_favorites_only, true);
assert.equal(args.p_service_type, "babysitter");
assert.equal(args.p_transport, "all");
assert.ok(args.p_start_time);
assert.ok(args.p_end_time);

const serial = searchBroadcastRpcArgs(
  normalizeParentSearchFilters({
    ...filters,
    searchSitterSerial: "AN-1001"
  })
);
assert.equal(serial.p_search_nanny_id, "AN-1001");
assert.equal(serial.p_search_city, null);
assert.equal(serial.p_min_years_experience, 0);
assert.equal(serial.p_max_hourly_rate, null);

const results = read("app/parent/search/results/page.tsx");
const cardAt = results.indexOf("<SearchBroadcastCard");
const sitterAt = results.indexOf("<PublicSitterSearchCardLink");
assert.ok(cardAt > 0 && sitterAt > cardAt);
assert.match(results, /parentSearchResultsPath\(broadcastFilters\)/);
assert.match(results, /\/api\/parent\/contact-phones/);
assert.doesNotMatch(results, /from\("broadcast_alerts"\)/);
assert.doesNotMatch(results, /grantedPhone:\s*json/);

const card = read("components/parent/search-broadcast-card.tsx");
assert.match(card, /Megaphone/);
assert.match(card, /CircleHelp/);
assert.match(card, /SEARCH_BROADCAST_HELP/);
assert.match(card, /\/api\/parent\/search-broadcast\/preview/);
assert.match(card, /\/api\/parent\/search-broadcast"/);
assert.match(card, /searchBroadcastSentMessage/);
assert.equal(searchBroadcastSentMessage(4, 0), "הפנייה נשלחה ל-4 בייביסיטריות.");
assert.equal(
  searchBroadcastSentMessage(4, 2),
  "הפנייה נשלחה ל-4 בייביסיטריות. מספרי הטלפון הזמינים מוצגים בכרטיסים."
);
assert.doesNotMatch(card, /sitterIds|broadcast_alerts|grantedPhone/);

const submitRoute = read("app/api/parent/search-broadcast/route.ts");
const previewRoute = read("app/api/parent/search-broadcast/preview/route.ts");
const broadcastLib = read("lib/broadcast/search-broadcast.ts");
assert.equal(SEARCH_BROADCAST_SUBMIT_RPC, "submit_search_broadcast");
assert.match(broadcastLib, /preview_search_broadcast/);
assert.match(submitRoute, /SEARCH_BROADCAST_SUBMIT_RPC/);
assert.match(previewRoute, /SEARCH_BROADCAST_PREVIEW_RPC/);
assert.match(submitRoute, /readSearchBroadcastFilters/);
assert.doesNotMatch(submitRoute, /sitterIds|phones|broadcast_alerts/);
assert.doesNotMatch(previewRoute, /sitterIds|phones|broadcast_alerts/);

const migration = read("supabase/migrations/20261213153000_search_broadcast.sql");
assert.match(migration, /list_public_sitters_search/);
assert.match(migration, /p_min_years_experience/);
assert.match(migration, /p_min_rating/);
assert.match(migration, /p_max_hourly_rate/);
assert.match(migration, /p_start_time/);
assert.match(migration, /p_end_time/);
assert.match(migration, /p_verified_only/);
assert.match(migration, /p_favorites_only/);
assert.match(migration, /parent_favorite_sitters/);
assert.match(migration, /sitter_accepts_parent_request/);
assert.match(migration, /is_blocked_pair/);
assert.match(migration, /is_account_suspended/);
assert.match(migration, /reason', 'search_broadcast'/);
assert.match(migration, /dedupe_key/);
assert.match(migration, /v_id::text/);
assert.match(migration, /same criteria creates another broadcast/);
assert.doesNotMatch(migration, /insert into public\.broadcast_alerts/i);
assert.match(migration, /p_start_time <= pg_catalog\.now\(\)/);
assert.doesNotMatch(migration, /unique \(parent_id, criteria\)/i);
assert.doesNotMatch(migration, /location_label/);
assert.match(read("supabase/migrations/20261209140000_deactivate_anynanny_now_user_facing.sql"), /broadcast_alerts_reject_while_now_deactivated/);

assert.equal(notificationDedupeKey("search_broadcast", { broadcastId: "b-1" }), "b-1");
assert.equal(notificationDedupeKey("search_broadcast", { broadcastId: "b-2" }), "b-2");
assert.equal(notificationHrefForKind("search_broadcast", "sitter", {}), "/sitter/dashboard");
assert.equal(
  notificationDedupeKey("search_broadcast_response", {
    broadcastId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    sitterId: "22222222-2222-4222-8222-222222222222"
  }),
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb:22222222-2222-4222-8222-222222222222"
);
assert.equal(
  notificationHrefForKind("search_broadcast_response", "parent", {
    sitter_id: "22222222-2222-4222-8222-222222222222"
  }),
  "/parent/sitter/22222222-2222-4222-8222-222222222222"
);
assert.equal(privacySafeBodyForKind("search_broadcast_response"), "יש עדכון על פנייה מחיפוש");
assert.doesNotMatch(privacySafeBodyForKind("search_broadcast_response"), /רחוב|ילדים|AnyNanny Now/);
assert.equal(privacySafeBodyForKind("search_broadcast"), "יש פנייה חדשה ממשפחה שחיפשה בייביסיטר");
assert.doesNotMatch(privacySafeBodyForKind("search_broadcast"), /AnyNanny Now|רחוב/);
assert.match(read("lib/legal/inquiry-phone-disclosure.ts"), /נכללה בפועל בנמענות/);
assert.match(read("lib/broadcast/now-user-facing.ts"), /ANYNANNY_NOW_USER_FACING_ENABLED = false/);

assert.equal(SEARCH_BROADCAST_DAILY_LIMIT, 3);
assert.match(migration, /v_today >= 3/);
assert.match(migration, /anynanny\.search_broadcast:/);
assert.match(migration, /pg_advisory_xact_lock/);
assert.doesNotMatch(migration, /lock_parent_daily_contact_requests|parent_daily_contact_request_count/);
assert.match(migration, /Asia\/Jerusalem/);
assert.match(migration, /search_broadcasts_parent_idempotency_uidx/);
assert.match(migration, /least\(p_start_time, v_created \+ interval '72 hours'\)/);
assert.match(migration, /broadcast\.expires_at > pg_catalog\.now\(\)/);
assert.match(migration, /excluded_verified_parent_count/);
assert.match(migration, /verification_required/);
assert.match(migration, /not public\.sitter_accepts_parent_request\(candidate\.sitter_id, p_parent\)/);
assert.match(migration, /recipient\.parent_id = v_parent/);
assert.match(migration, /recipient\.sitter_id = p_sitter_id/);
assert.doesNotMatch(migration, /profiles\.phone|pr\.phone/);

const submitStart = migration.indexOf("create or replace function public.submit_search_broadcast");
const submitEnd = migration.indexOf("comment on function public.submit_search_broadcast");
const submitSql = migration.slice(submitStart, submitEnd);
const lockAt = submitSql.indexOf("pg_advisory_xact_lock");
const replayAt = submitSql.indexOf("'idempotent_replay'");
const verificationAt = submitSql.indexOf("'verification_required'");
const noneAt = submitSql.indexOf("'no_recipients'");
const limitAt = submitSql.indexOf("'daily_limit'");
const insertAt = submitSql.indexOf("insert into public.search_broadcasts");
const notifyAt = submitSql.indexOf("insert into public.notifications");
assert.ok(lockAt >= 0 && lockAt < replayAt);
assert.ok(replayAt < verificationAt);
assert.ok(verificationAt < noneAt);
assert.ok(noneAt < limitAt);
assert.ok(limitAt < insertAt);
assert.ok(insertAt < notifyAt);
assert.doesNotMatch(submitSql, /introductory_inquiries|from public\.bookings/);

const phoneSql = migration.slice(migration.indexOf("create or replace function public.contact_phone_access_state"));
const blockedAt = phoneSql.indexOf("'reason', 'blocked'");
const inquiryGrantAt = phoneSql.indexOf("'reason', 'inquiry'");
const bookingGrantAt = phoneSql.indexOf("'reason', 'booking'");
const completionAt = phoneSql.indexOf("'reason', 'completion_window_not_approved'");
const broadcastGrantAt = phoneSql.indexOf("'reason', 'search_broadcast'");
const broadcastConditionAt = phoneSql.indexOf("if v_immediate and v_parent_allowed and exists (");
assert.ok(blockedAt >= 0 && blockedAt < inquiryGrantAt);
assert.ok(inquiryGrantAt < bookingGrantAt);
assert.ok(bookingGrantAt < completionAt);
assert.ok(completionAt < broadcastConditionAt);
assert.ok(broadcastConditionAt < broadcastGrantAt);
assert.ok(phoneSql.indexOf("broadcast.expires_at > pg_catalog.now()") < broadcastGrantAt);
assert.match(phoneSql, /v_immediate := public\.phone_disclosure_immediate_allowed\(v_parent, p_sitter_id\)/);
assert.doesNotMatch(submitSql, /phone_disclosure/);
assert.doesNotMatch(submitSql, /insert into public\.bookings|introductory_inquiries|broadcast_responses/);

const respondStart = migration.indexOf("create or replace function public.respond_search_broadcast");
const respondEnd = migration.indexOf("comment on function public.respond_search_broadcast");
const respondSql = migration.slice(respondStart, respondEnd);
assert.match(respondSql, /not_recipient/);
assert.match(respondSql, /idempotent_replay/);
assert.match(respondSql, /expired/);
assert.match(respondSql, /is_blocked_pair/);
assert.match(respondSql, /is_account_suspended/);
assert.match(respondSql, /search_broadcast_response/);
assert.doesNotMatch(respondSql, /insert into public\.bookings|insert into public\.introductory_inquiries|insert into public\.broadcast_alerts|insert into public\.broadcast_responses/);
assert.match(migration, /cancel_search_broadcast/);
assert.match(card, /data-search-broadcast-confirm/);
assert.match(respondSql, /respond_search_broadcast\(\s*p_broadcast_id uuid,\s*p_decision text\s*\)/);
assert.doesNotMatch(respondSql, /arrival_range|within_15_min|p_arrival_range/);
assert.match(read("components/sitter/search-broadcast-response-actions.tsx"), /SEARCH_BROADCAST_INTERESTED_LABEL/);
assert.match(read("components/sitter/search-broadcast-response-actions.tsx"), /SEARCH_BROADCAST_DECLINE_LABEL/);
assert.equal(SEARCH_BROADCAST_INTERESTED_LABEL, "אני פנויה, הציגו אותי להורה!");
assert.equal(SEARCH_BROADCAST_DECLINE_LABEL, "לא רלוונטי עבורי");
assert.doesNotMatch(read("components/sitter/search-broadcast-response-actions.tsx"), /now-request-details|within_15_min/);
assert.match(SEARCH_BROADCAST_HELP, /להרשאות החשיפה/);

assert.equal(
  broadcastSubmissionDecision({
    idempotentReplay: false,
    recipientCount: 4,
    excludedVerifiedParentCount: 2,
    successfulBroadcastsToday: 0
  }),
  "insert"
);
assert.equal(
  broadcastSubmissionDecision({
    idempotentReplay: false,
    recipientCount: 0,
    excludedVerifiedParentCount: 3,
    successfulBroadcastsToday: 0
  }),
  "verification_required"
);
assert.equal(
  broadcastSubmissionDecision({
    idempotentReplay: false,
    recipientCount: 0,
    excludedVerifiedParentCount: 0,
    successfulBroadcastsToday: 1
  }),
  "no_recipients"
);
assert.equal(
  broadcastSubmissionDecision({
    idempotentReplay: false,
    recipientCount: 2,
    excludedVerifiedParentCount: 0,
    successfulBroadcastsToday: 3
  }),
  "daily_limit"
);
assert.equal(
  broadcastSubmissionDecision({
    idempotentReplay: true,
    recipientCount: 2,
    excludedVerifiedParentCount: 1,
    successfulBroadcastsToday: 3
  }),
  "replay"
);

let quota = 2;
const concurrent: string[] = [];
const release = createSyncLock();
release(() => {
  concurrent.push(takeQuotaSlot(false));
});
release(() => {
  concurrent.push(takeQuotaSlot(false));
});
assert.deepEqual(concurrent.slice().sort(), ["daily_limit", "insert"]);
assert.equal(quota, 3);
let replay = "";
release(() => {
  replay = takeQuotaSlot(true);
});
assert.equal(replay, "replay");
assert.equal(quota, 3);

let repeats = 0;
const repeatDecisions = [false, false].map((replayFlag) => {
  const decision = broadcastSubmissionDecision({
    idempotentReplay: replayFlag,
    recipientCount: 1,
    excludedVerifiedParentCount: 2,
    successfulBroadcastsToday: repeats
  });
  if (decision === "insert") repeats += 1;
  return decision;
});
assert.deepEqual(repeatDecisions, ["insert", "insert"]);
assert.equal(repeats, 2);

const createdAt = new Date("2026-12-13T10:00:00.000Z");
const soon = new Date("2026-12-13T12:00:00.000Z");
const later = new Date("2026-12-20T10:00:00.000Z");
assert.equal(searchBroadcastPhoneExpiresAt(soon, createdAt).toISOString(), soon.toISOString());
assert.equal(
  searchBroadcastPhoneExpiresAt(later, createdAt).toISOString(),
  new Date(createdAt.getTime() + 72 * 60 * 60 * 1000).toISOString()
);
const expires = searchBroadcastPhoneExpiresAt(soon, createdAt);
assert.equal(searchBroadcastPhoneGrantActive(expires, new Date(expires.getTime() - 1)), true);
assert.equal(searchBroadcastPhoneGrantActive(expires, expires), false);
assert.equal(searchBroadcastPhoneGrantActive(expires, new Date(expires.getTime() + 1)), false);

assert.equal(isSearchBroadcastIdempotencyKey("3f1c2a7e-6b14-4d2e-9c0a-1b2c3d4e5f60"), true);
assert.equal(isSearchBroadcastIdempotencyKey("not a key"), false);
assert.equal(isSearchBroadcastIdempotencyKey(""), false);

const resultsPath = parentSearchResultsPath(filters);
assert.equal(searchBroadcastReturnPath(resultsPath), resultsPath);
assert.equal(searchBroadcastReturnPath("https://evil.example/parent/search/results"), null);
assert.equal(searchBroadcastReturnPath("//evil.example"), null);
assert.equal(searchBroadcastReturnPath("/parent/search/results?next=https://evil.example"), null);
assert.equal(parentIdentityVerificationHref(), "/parent/profile?verifyIdentity=1");
const verifyHref = searchBroadcastVerificationHref(resultsPath);
assert.match(verifyHref, /^\/parent\/profile\?/);
assert.match(verifyHref, /verifyIdentity=1/);
assert.match(verifyHref, /next=/);
assert.equal(resolveIdentityVerificationNext("parent", resultsPath), resultsPath);
assert.equal(resolveIdentityVerificationNext("parent", "https://evil.example"), "/parent/profile");
assert.equal(resolveIdentityVerificationNext("sitter", resultsPath), "/sitter/profile");

assert.equal(SEARCH_BROADCAST_VERIFICATION_TITLE, "אימות זהות פותח יותר אפשרויות");
assert.equal(
  searchBroadcastVerificationBody(4),
  "4 בייביסיטריות נוספות שעונות לתנאי החיפוש שלך בחרו לקבל פניות רק מהורים בעלי זהות מאומתת."
);
assert.equal(
  SEARCH_BROADCAST_VERIFICATION_FOLLOWUP,
  "באמצעות אימות הזהות שלך ניתן להגדיל את הסיכוי למצוא בייביסיטרית מתאימה."
);
assert.equal(SEARCH_BROADCAST_VERIFY_CTA, "לאימות הזהות שלי");
assert.equal(SEARCH_BROADCAST_BACK_CTA, "חזרה לתוצאות החיפוש");
assert.match(card, /SEARCH_BROADCAST_VERIFICATION_TITLE/);
assert.match(card, /searchBroadcastVerificationHref/);
assert.match(card, /data-search-broadcast-summary/);
assert.doesNotMatch(card.slice(card.indexOf("useEffect"), card.indexOf("async function send")), /\/api\/parent\/search-broadcast"/);
assert.doesNotMatch(read("components/identity/identity-personal-section.tsx"), /\/api\/parent\/search-broadcast/);
assert.match(results, /SEARCH_BROADCAST_RESULTS_ANCHOR/);
assert.match(searchBroadcastReasonMessage("daily_limit"), /3/);
assert.match(read("lib/legal/inquiry-phone-disclosure.ts"), /72 שעות/);
assert.match(read("lib/legal/inquiry-phone-disclosure.ts"), /תחילת המשמרת/);
assert.equal(PRIVACY_POLICY_V13_RELEASE.published, true);
assert.match(read("lib/legal/privacy-release.ts"), /PRIVACY_POLICY_V14_RELEASE/);
assert.match(read("lib/legal/privacy-release.ts"), /published: false/);
assert.equal(SEARCH_BROADCAST_ANALYTICS_AVAILABLE, false);
assert.match(SEARCH_BROADCAST_ANALYTICS_LIMITATION, /contact_events/);
assert.doesNotMatch(read("lib/broadcast/search-broadcast-analytics.ts"), /posthog|gtag|plausible/);
assert.doesNotMatch(read("app/api/parent/search-broadcast/route.ts"), /phone|sitterIds/);

function takeQuotaSlot(replayFlag: boolean) {
  const decision = broadcastSubmissionDecision({
    idempotentReplay: replayFlag,
    recipientCount: 2,
    excludedVerifiedParentCount: 1,
    successfulBroadcastsToday: quota
  });
  if (decision === "insert") quota += 1;
  return decision;
}

function createSyncLock() {
  let held = false;
  const waiting: Array<() => void> = [];
  return function run(task: () => void) {
    if (held) {
      waiting.push(task);
      return;
    }
    held = true;
    task();
    held = false;
    const next = waiting.shift();
    if (next) run(next);
  };
}

console.log("search broadcast checks passed");
