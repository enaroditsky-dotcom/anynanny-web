import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  SEARCH_BROADCAST_DECLINE_LABEL,
  SEARCH_BROADCAST_DESCRIPTION,
  SEARCH_BROADCAST_BOOKING_ACTION,
  SEARCH_BROADCAST_HELP,
  SEARCH_BROADCAST_INQUIRY_ACTION,
  SEARCH_BROADCAST_SENT_TITLE,
  SEARCH_BROADCAST_INTEREST_BODY,
  SEARCH_BROADCAST_INTEREST_TITLE,
  SEARCH_BROADCAST_INTERESTED_LABEL,
  SEARCH_BROADCAST_PROFILE_ACTION,
  SEARCH_BROADCAST_SUBMIT_RPC,
  SEARCH_BROADCAST_TITLE,
  searchBroadcastButtonLabel,
  searchBroadcastNoticeDetails,
  searchBroadcastReasonMessage,
  searchBroadcastResponseAvailabilityCurrent,
  searchBroadcastResponseBookingHref,
  searchBroadcastResponseInquiryHref,
  searchBroadcastResponseProfileHref,
  searchBroadcastResponseSchedule,
  searchBroadcastResponseSitterId,
  searchBroadcastRpcArgs
} from "../lib/broadcast/search-broadcast";
import {
  parentSearchBroadcastFacts,
  summarizeParentSearchBroadcastResponses
} from "../lib/broadcast/parent-active-search-broadcast";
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
  searchBroadcastReturnPath,
  searchBroadcastSentMessage,
  searchBroadcastVerificationBody,
  searchBroadcastVerificationHref
} from "../lib/broadcast/search-broadcast-rules";
import { parentSearchResultsPath } from "../lib/sitter/parent-search-filters";
import { resolveIdentityVerificationNext } from "../lib/identity/verification-next";
import { parentIdentityVerificationHref } from "../lib/trust/request-recipient-filters";
import { INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT } from "../lib/legal/inquiry-phone-disclosure";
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
assert.equal(
  SEARCH_BROADCAST_HELP,
  "בייביסיטריות פנויות ומעוניינות יוכלו להשיב לפנייה שלך, ותוכל לבחור למי לפנות באופן אישי."
);
assert.doesNotMatch(SEARCH_BROADCAST_HELP, /טלפון|חשיפ/);
assert.equal(searchBroadcastButtonLabel(4), "שלח ל-4 בייביסיטריות");
assert.deepEqual(
  searchBroadcastNoticeDetails({
    city: "חיפה",
    booking_date: "2026-12-20",
    start_time: "18:00",
    end_time: "22:00"
  }),
  { city: "חיפה", date: "20.12.2026", start: "18:00", end: "22:00" }
);
assert.deepEqual(
  searchBroadcastNoticeDetails({
    city: "רחוב הרצל 12",
    booking_date: "מחר",
    start_time: "שמונה",
    end_time: "עשר"
  }),
  { city: null, date: null, start: null, end: null }
);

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
assert.doesNotMatch(results, /fixture=/);
assert.doesNotMatch(results, /grantedPhone:\s*json/);

const card = read("components/parent/search-broadcast-card.tsx");
assert.match(card, /Megaphone/);
assert.match(card, /CircleHelp/);
assert.match(card, /SEARCH_BROADCAST_HELP/);
assert.match(card, /\/api\/parent\/search-broadcast\/preview/);
assert.match(card, /\/api\/parent\/search-broadcast"/);
assert.match(card, /searchBroadcastSentMessage/);
assert.equal(searchBroadcastSentMessage(4), "הפנייה נשלחה ל-4 בייביסיטריות.");
assert.doesNotMatch(searchBroadcastSentMessage(4), /טלפון/);
assert.doesNotMatch(card, /onSent|loadGrantedPhones|מספרי הטלפון/);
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
assert.doesNotMatch(migration, /contact_phone_access_state\s*\(/);
assert.doesNotMatch(migration, /'reason', 'search_broadcast'/);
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
assert.match(read("lib/legal/inquiry-phone-disclosure.ts"), /אינה מוסרת מספר טלפון/);
assert.doesNotMatch(INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT, /לכל הבייביסיטריות/);
assert.match(read("lib/broadcast/now-user-facing.ts"), /ANYNANNY_NOW_USER_FACING_ENABLED = false/);

assert.equal(searchBroadcastReasonMessage("disabled"), "הפנייה לכולם עדיין אינה פעילה.");
assert.match(migration, /search_broadcast_activation/);
assert.match(migration, /enabled boolean not null default false/);
assert.match(migration, /values \(1, false\)/);
assert.doesNotMatch(migration, /grant (update|select|insert) on table public\.search_broadcast_activation/i);
assert.doesNotMatch(migration, /grant execute on function public\.search_broadcast_enabled/i);
assert.equal(SEARCH_BROADCAST_DAILY_LIMIT, 3);
assert.match(migration, /v_today >= 3/);
assert.match(migration, /anynanny\.search_broadcast:/);
assert.match(migration, /pg_advisory_xact_lock/);
assert.doesNotMatch(migration, /lock_parent_daily_contact_requests|parent_daily_contact_request_count/);
assert.match(migration, /Asia\/Jerusalem/);
assert.match(migration, /search_broadcasts_parent_idempotency_uidx/);
assert.match(migration, /least\(p_start_time, v_created \+ interval '72 hours'\)/);
assert.match(migration, /v_expires <= pg_catalog\.now\(\)/);
assert.match(migration, /excluded_verified_parent_count/);
assert.match(migration, /verification_required/);
assert.match(migration, /not public\.sitter_accepts_parent_request\(candidate\.sitter_id, p_parent\)/);
assert.match(migration, /recipient\.parent_id = v_parent/);
assert.match(migration, /recipient\.sitter_id = v_sitter/);
assert.doesNotMatch(migration, /profiles\.phone|pr\.phone/);

const submitStart = migration.indexOf("create or replace function public.submit_search_broadcast");
const submitEnd = migration.indexOf("comment on function public.submit_search_broadcast");
const submitSql = migration.slice(submitStart, submitEnd);
const disabledAt = submitSql.indexOf("not public.search_broadcast_enabled()");
const lockAt = submitSql.indexOf("pg_advisory_xact_lock");
const replayAt = submitSql.indexOf("'idempotent_replay'", lockAt);
const verificationAt = submitSql.indexOf("'verification_required'");
const noneAt = submitSql.indexOf("'no_recipients'");
const limitAt = submitSql.indexOf("'daily_limit'");
const insertAt = submitSql.indexOf("insert into public.search_broadcasts");
const notifyAt = submitSql.indexOf("insert into public.notifications");
assert.ok(disabledAt >= 0 && disabledAt < lockAt);
assert.ok(lockAt >= 0 && lockAt < replayAt);
assert.ok(replayAt < verificationAt);
assert.ok(verificationAt < noneAt);
assert.ok(noneAt < limitAt);
assert.ok(limitAt < insertAt);
assert.ok(insertAt < notifyAt);
assert.doesNotMatch(submitSql, /introductory_inquiries|from public\.bookings/);
assert.doesNotMatch(submitSql, /phone_disclosure|contact_phone_access_state/);
assert.match(submitSql, /הורה באזור שלך מחפש בייביסיטר/);
assert.match(submitSql, /'booking_date'/);
assert.match(submitSql, /'start_time'/);
assert.match(submitSql, /'end_time'/);
assert.doesNotMatch(submitSql, /רחוב|ילדים|מספר בית/);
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
assert.match(respondSql, /יש בייביסיטרית שמעוניינת!/);
assert.match(respondSql, /הבייביסיטרית הגיבה בחיוב לפנייה שלך וציינה שהיא פנויה ומעוניינת/);
assert.match(respondSql, /הפנייה לא רלוונטית/);
assert.match(respondSql, /'sitter_id', v_sitter/);
assert.doesNotMatch(respondSql, /phone_disclosure|contact_phone_access_state|profiles\.phone/);
const interestNotice = read("components/parent/search-broadcast-interest-notice.tsx");
assert.match(interestNotice, /SEARCH_BROADCAST_INTEREST_TITLE/);
assert.match(interestNotice, /SEARCH_BROADCAST_INQUIRY_ACTION/);
assert.match(interestNotice, /SEARCH_BROADCAST_BOOKING_ACTION/);
assert.match(interestNotice, /SEARCH_BROADCAST_PROFILE_ACTION/);
assert.match(interestNotice, /bg-emerald-50/);
assert.match(interestNotice, /bg-\[#001F3F\]/);
assert.doesNotMatch(interestNotice, /\/api\/parent\/inquiries|createBooking|contact-phone/);
const sitterForNotice = "22222222-2222-4222-8222-222222222222";
const openSchedule = searchBroadcastResponseSchedule({
  booking_date: "2026-12-20",
  end_booking_date: "2026-12-20",
  start_time: "18:00",
  end_time: "22:00"
});
assert.equal(searchBroadcastResponseSitterId({ sitter_id: sitterForNotice }), sitterForNotice);
assert.equal(searchBroadcastResponseSitterId({ sitter_id: "not-a-sitter" }), null);
assert.equal(SEARCH_BROADCAST_INTEREST_TITLE, "יש בייביסיטרית שמעוניינת!");
assert.equal(SEARCH_BROADCAST_INTEREST_BODY, "הבייביסיטרית הגיבה בחיוב לפנייה שלך וציינה שהיא פנויה ומעוניינת.");
assert.equal(SEARCH_BROADCAST_INQUIRY_ACTION, "שליחת פנייה");
assert.equal(SEARCH_BROADCAST_BOOKING_ACTION, "הזמנת משמרת");
assert.equal(SEARCH_BROADCAST_PROFILE_ACTION, "פרופיל וחוות דעת");
assert.equal(searchBroadcastResponseInquiryHref(sitterForNotice), `/parent/sitter/${sitterForNotice}?intent=inquiry`);
assert.equal(searchBroadcastResponseProfileHref(sitterForNotice), `/parent/sitter/${sitterForNotice}`);
assert.match(
  searchBroadcastResponseBookingHref(sitterForNotice, openSchedule, true),
  new RegExp(`^/parent/sitter/${sitterForNotice}\\?intent=book&draft=1&date=2026-12-20&startTime=18%3A00&endTime=22%3A00$`)
);
assert.equal(
  searchBroadcastResponseBookingHref(sitterForNotice, openSchedule, false),
  `/parent/sitter/${sitterForNotice}?intent=book`
);
assert.equal(searchBroadcastResponseAvailabilityCurrent("2020-01-01T00:00:00.000Z", new Date("2026-12-14T12:00:00.000Z")), false);
assert.equal(searchBroadcastResponseAvailabilityCurrent("2026-12-20T16:00:00.000Z", new Date("2026-12-14T12:00:00.000Z")), true);
const profilePage = read("app/parent/sitter/[sitterId]/page.tsx");
assert.match(profilePage, /startWithInquiry/);
assert.match(profilePage, /draftShift=\{draftShift\}/);
assert.match(profilePage, /requestedShift=\{requestedShift\}/);
assert.match(profilePage, /intent"\) === "book" && searchParams.get\("draft"\) === "1"/);
assert.doesNotMatch(profilePage, /createBooking|submit_booking_request/);
const bookingModal = read("components/parent/book-shift-modal.tsx");
assert.match(bookingModal, /draftShift\?: RequestedShiftWindow \| null/);
assert.match(bookingModal, /lockedShift \? lockedShift\.startIso : validated\.startIso/);
assert.match(migration, /cancel_search_broadcast/);
assert.match(card, /data-search-broadcast-confirm/);
assert.match(card, /role="dialog"/);
assert.match(card, /bg-\[#001F3F\]/);
assert.doesNotMatch(card, /data-search-broadcast-card/);
assert.doesNotMatch(card, /searchBroadcastButtonLabel/);
assert.match(card, /setDialog\(\{ type: "help" \}\)/);
assert.match(card, /function closeDialog/);
assert.doesNotMatch(card.slice(card.indexOf("function closeDialog"), card.indexOf("function closeDialog") + 280), /fetch\(/);
const incomingNotice = read("components/sitter/search-broadcast-incoming-notice.tsx");
assert.match(incomingNotice, /onClick=\{onDismiss\}/);
assert.doesNotMatch(incomingNotice, /search-broadcast\/respond/);
const previewPage = read("app/dev/search-results-preview/page.tsx");
assert.match(previewPage, /process\.env\.NODE_ENV === "development"/);
assert.match(previewPage, /notFound\(\)/);
assert.ok(previewPage.indexOf("require(\"./preview\")") > previewPage.indexOf('process.env.NODE_ENV === "development"'));
assert.doesNotMatch(previewPage.split("export default")[0] ?? "", /preview-sitter|0500000000/);
assert.doesNotMatch(card, /w-full items-center justify-center rounded-xl bg-\[#00A86B\]/);
const incoming = read("components/sitter/search-broadcast-incoming-notice.tsx");
assert.match(incoming, /SEARCH_BROADCAST_INCOMING_TITLE/);
assert.match(incoming, /SEARCH_BROADCAST_INCOMING_BODY/);
assert.match(incoming, /SEARCH_BROADCAST_INTEREST_NOTE/);
assert.match(incoming, /MapPin/);
assert.match(incoming, /Calendar/);
assert.match(incoming, /Clock/);
assert.doesNotMatch(incoming, /within_15_min|arrival_range|רחוב|ילדים/);
assert.match(respondSql, /respond_search_broadcast\(\s*p_broadcast_id uuid,\s*p_decision text\s*\)/);
assert.doesNotMatch(respondSql, /arrival_range|within_15_min|p_arrival_range/);
assert.match(read("components/sitter/search-broadcast-response-actions.tsx"), /SEARCH_BROADCAST_INTERESTED_LABEL/);
assert.match(read("components/sitter/search-broadcast-response-actions.tsx"), /SEARCH_BROADCAST_DECLINE_LABEL/);
assert.equal(SEARCH_BROADCAST_INTERESTED_LABEL, "אני פנויה, הציגו אותי להורה!");
assert.equal(SEARCH_BROADCAST_DECLINE_LABEL, "לא רלוונטי עבורי");
assert.doesNotMatch(read("components/sitter/search-broadcast-response-actions.tsx"), /now-request-details|within_15_min/);
assert.doesNotMatch(SEARCH_BROADCAST_HELP, /להרשאות החשיפה/);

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
assert.match(read("lib/legal/inquiry-phone-disclosure.ts"), /אינה מוסרת מספר טלפון/);
assert.doesNotMatch(read("lib/legal/inquiry-phone-disclosure.ts"), /72 שעות/);
assert.equal(PRIVACY_POLICY_V13_RELEASE.published, true);
assert.match(read("lib/legal/privacy-release.ts"), /PRIVACY_POLICY_V14_RELEASE/);
assert.match(read("lib/legal/privacy-release.ts"), /publicationDateLabel: "14 בדצמבר 2026"/);
assert.equal(SEARCH_BROADCAST_ANALYTICS_AVAILABLE, false);
assert.match(SEARCH_BROADCAST_ANALYTICS_LIMITATION, /contact_events/);
assert.doesNotMatch(read("lib/broadcast/search-broadcast-analytics.ts"), /posthog|gtag|plausible/);
assert.doesNotMatch(read("app/api/parent/search-broadcast/route.ts"), /phone|sitterIds/);

const actionableSql = read("supabase/migrations/20261215120000_search_broadcast_actionable.sql");
assert.match(actionableSql, /list_my_actionable_search_broadcasts/);
assert.match(actionableSql, /auth\.uid\(\)/);
assert.match(actionableSql, /expires_at > pg_catalog\.now\(\)/);
assert.match(actionableSql, /search_broadcast_responses/);
assert.match(actionableSql, /search_broadcast_recipients/);
assert.match(actionableSql, /is_blocked_pair/);
assert.match(actionableSql, /is_account_suspended/);
assert.match(actionableSql, /sitter_accepts_parent_request/);
assert.match(actionableSql, /revoke all on function public\.list_my_actionable_search_broadcasts\(\) from public, anon, authenticated, service_role/);
assert.match(actionableSql, /grant execute on function public\.list_my_actionable_search_broadcasts\(\) to authenticated/);
assert.doesNotMatch(actionableSql, /contact_phone_access_state|insert into public\.notifications|read_at/);

const parentCards = read("components/parent/parent-active-search-broadcasts.tsx");
assert.match(parentCards, /פנייה פעילה לבייביסיטריות/);
assert.match(parentCards, /צפייה בתגובות/);
assert.match(parentCards, /ביטול הפנייה/);
assert.match(parentCards, /\/api\/parent\/search-broadcast\/cancel/);
assert.match(parentCards, /fetchParentActiveSearchBroadcasts/);
assert.match(read("lib/broadcast/parent-active-search-broadcast.ts"), /summarizeParentSearchBroadcastResponses/);
assert.doesNotMatch(parentCards, /ParentActiveNowDock|broadcast_alerts|tel:|\/api\/profile\/phone/);
assert.match(read("components/parent/parent-dashboard-client.tsx"), /ParentActiveSearchBroadcasts/);

const facts = parentSearchBroadcastFacts({
  search_city: "חיפה",
  start_time: "2026-12-20T16:00:00+00",
  end_time: "2026-12-20T20:00:00+00"
});
assert.equal(facts.city, "חיפה");
assert.equal(facts.dateLabel, "20.12.2026");
assert.equal(facts.hoursLabel, "18:00–22:00");
const counts = summarizeParentSearchBroadcastResponses({
  recipientIds: ["s1", "s2", "s3", "s1"],
  responses: [
    { sitterId: "s1", decision: "interested" },
    { sitterId: "s2", decision: "declined" },
    { sitterId: "outsider", decision: "interested" }
  ]
});
assert.equal(counts.recipientCount, 3);
assert.equal(counts.interestedCount, 1);
assert.equal(counts.declinedCount, 1);
assert.equal(counts.awaitingCount, 1);
assert.deepEqual(counts.interestedSitterIds, ["s1"]);

const routes = read("lib/notifications/operational-card-routes.ts");
assert.match(routes, /isSearchBroadcastExemptFromOperationalCardSuppression/);
assert.match(routes, /SUPPRESSED_OPERATIONAL_CARD_ROUTES = \["\/parent\/dashboard", "\/sitter\/dashboard"\]/);
const coordination = read("lib/notifications/coordination.ts");
assert.match(coordination, /fetchActionableSearchBroadcasts/);
assert.match(coordination, /list_my_actionable_search_broadcasts/);
assert.doesNotMatch(coordination, /markNotificationsReadBestEffort/);
const host = read("components/notifications/global-coordination-notifications.tsx");
assert.match(host, /fetchActionableSearchBroadcasts/);
assert.match(host, /data-search-broadcast-parked/);
assert.match(host, /פניות חיפוש פתוחות/);
assert.doesNotMatch(host, /respond_search_broadcast\([^)]*declined/);
assert.doesNotMatch(host, /fetchUnreadCoordinationNotifications/);
const repair = read("supabase/migrations/20261215161500_search_broadcast_notification_text.sql");
const deployed = read("supabase/migrations/20261213153000_search_broadcast.sql");
function functionBody(source: string, name: string): string {
  const start = source.indexOf(`create or replace function public.${name}`);
  const end = source.indexOf("$$;", start);
  assert.ok(start >= 0 && end > start, name);
  return source.slice(start, end + 3).replace(/\r\n/g, "\n");
}
assert.equal(functionBody(repair, "submit_search_broadcast"), functionBody(deployed, "submit_search_broadcast"));
assert.equal(functionBody(repair, "cancel_search_broadcast"), functionBody(deployed, "cancel_search_broadcast"));
assert.equal(
  functionBody(repair, "respond_search_broadcast")
    .replace("עדכון לגבי הפנייה שלך", "הפנייה לא רלוונטית")
    .replace(
      "הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה.",
      "בייביסיטרית עדכנה שהפנייה אינה רלוונטית עבורה. אין משמרת חדשה."
    ),
  functionBody(deployed, "respond_search_broadcast")
);
assert.match(repair, /^begin;/m);
assert.match(repair, /^commit;/m);
assert.doesNotMatch(repair, /^\s*create table/im);
assert.doesNotMatch(repair, /^\s*drop column/im);
assert.doesNotMatch(repair, /^\s*drop policy/im);
assert.doesNotMatch(repair, /^\s*drop function/im);
assert.doesNotMatch(repair, /^\s*grant select on table/im);
assert.doesNotMatch(repair, /arrival_range/);
assert.match(repair, /עדכון לגבי הפנייה שלך/);
assert.match(repair, /הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה\./);
assert.match(repair, /update public\.notifications/);
assert.doesNotMatch(repair, /title !~ '\[א-ת\]'/);
assert.equal(repair.slice(repair.indexOf("update public.notifications")).includes("insert into public.notifications"), false);
assert.equal(SEARCH_BROADCAST_SENT_TITLE, "הפנייה נשלחה בהצלחה!");
assert.match(read("components/parent/search-broadcast-card.tsx"), /SEARCH_BROADCAST_SENT_TITLE/);
assert.match(read("components/parent/search-broadcast-card.tsx"), /ניהול הפניות הפעילות/);
assert.match(read("components/parent/search-broadcast-card.tsx"), /פניות פעילות \(/);
assert.match(read("components/parent/search-broadcast-card.tsx"), /fetchParentActiveSearchBroadcasts/);
const repairBytes = readFileSync(resolve(root, "supabase/migrations/20261215161500_search_broadcast_notification_text.sql"));
assert.ok(repairBytes.includes(Buffer.from("עדכון לגבי הפנייה שלך", "utf8")));
assert.notEqual(repairBytes[0], 0xff);
assert.notEqual(repairBytes[1], 0xfe);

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
